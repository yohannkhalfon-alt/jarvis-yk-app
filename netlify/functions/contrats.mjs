// JARVIS Contrats — préparation des contrats de travail depuis l'admin.
//
// La direction choisit un type de contrat, saisit les champs variables,
// photographie ou importe les documents du salarié, et obtient le contrat
// Word généré depuis le gabarit maison (mise en page identique aux contrats
// déjà faits : même fichier, seuls les champs changent).
//
// GET  /api/contrats?list=1      → (admin) demandes enregistrées + types
// GET  /api/contrats?docx=ID     → (admin) le contrat Word généré
// GET  /api/contrats?doc=ID/N    → (admin) un document importé
// POST {action:"creer", ...}     → (admin) enregistrer une demande
// POST {action:"supprimer", id}  → (admin) supprimer une demande
//
// Stockage Netlify Blobs (store "cdd") :
//   contrat/{id}.json    la demande (type, salarié, dates, rémunération, docs)
//   contratdoc/{id}/{n}  documents importés (JPEG compressé côté client ou PDF)
//
// Gabarits : fichiers Word réels du cabinet, anonymisés en jetons {{...}}
// (netlify/functions/gabarits-anto.mjs). Types sans gabarit : la demande est
// enregistrée avec les documents, et le Word est préparé par Jarvis.
import { getStore } from "@netlify/blobs";
import { randomBytes } from "node:crypto";
import { unzipSync, zipSync } from "fflate";
import { GABARIT_CDD_ORTHO_ANTO } from "./gabarits-anto.mjs";

const MAX_DOC = 4 * 1024 * 1024;

const CENTRES = {
  argenteuil: "ARGENTEUIL", sartrouville: "SARTROUVILLE", tremblay: "TREMBLAY",
  antony: "ANTONY", annecy: "ANNECY",
};

// Types proposés dans l'onglet. `gabarit` = génération Word immédiate.
// Les autres : demande + documents enregistrés, Word préparé par Jarvis.
const TYPES = {
  cdd_ortho:      { label: "CDD Orthoptiste (vacation / remplacement)", gabarit: "ortho-anto", centres: ["antony"] },
  cdd_ophta:      { label: "CDD Ophtalmologue (vacation)" },
  cdd_secretaire: { label: "CDD Secrétaire médicale" },
  cdi_secretaire: { label: "CDI Secrétaire médicale" },
  cdi_ortho:      { label: "CDI Orthoptiste" },
  cdi_ophta:      { label: "CDI Ophtalmologue" },
  cdi_admin:      { label: "CDI Direction / administratif" },
  avenant:        { label: "Avenant à un contrat existant" },
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

const adminOk = (req) => {
  const code = process.env.CDD_ADMIN_CODE;
  return !code || req.headers.get("x-cdd-code") === code;
};

const champ = (v, max) => String(v ?? "").trim().slice(0, max);

// ---------- nombres en toutes lettres (euros) ----------
const UNITES = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
  "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const DIZAINES = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

function moins100(n) {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10), u = n % 10;
  if (d === 7 || d === 9) {
    const r = UNITES[10 + u];
    return DIZAINES[d] + (u === 1 && d === 7 ? " et " : "-") + r;
  }
  if (u === 0) return DIZAINES[d] + (d === 8 ? "s" : "");
  if (u === 1 && d < 8) return DIZAINES[d] + " et un";
  return DIZAINES[d] + "-" + UNITES[u];
}
function moins1000(n) {
  const c = Math.floor(n / 100), r = n % 100;
  if (!c) return moins100(r);
  const cent = c === 1 ? "cent" : UNITES[c] + " cent" + (r === 0 ? "s" : "");
  return r ? cent + " " + moins100(r) : cent;
}
function enLettres(n) {
  n = Math.round(n);
  if (n === 0) return "zéro";
  const m = Math.floor(n / 1000), r = n % 1000;
  let s = "";
  if (m) s = (m === 1 ? "mille" : moins1000(m) + " mille");
  if (r) s += (s ? " " : "") + moins1000(r);
  return s;
}
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- dates ----------
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const dateFr = (iso) => { const [a, m, j] = iso.split("-").map(Number); return `${String(j).padStart(2, "0")}/${String(m).padStart(2, "0")}/${a}`; };
const jjmois = (iso) => { const [, m, j] = iso.split("-").map(Number); return `${String(j).padStart(2, "0")} ${MOIS[m - 1]}`; };
const jourSemaine = (iso) => { const [a, m, j] = iso.split("-").map(Number); return JOURS[new Date(Date.UTC(a, m - 1, j)).getUTCDay()]; };

// Répartition façon modèle : « Jeudi : 27 Août ; 03 Septembre » (3 lignes max).
function lignesJours(dates) {
  const parJour = new Map();
  for (const d of [...dates].sort()) {
    const js = jourSemaine(d);
    if (!parJour.has(js)) parJour.set(js, []);
    parJour.get(js).push(jjmois(d));
  }
  const lignes = [...parJour.entries()].map(([js, ds]) => `${js} : ${ds.join(" ; ")}`);
  if (lignes.length > 3) {
    const reste = lignes.slice(2).join(" — ");
    lignes.length = 2; lignes.push(reste);
  }
  while (lignes.length < 3) lignes.push("");
  return lignes;
}

// ---------- génération Word ----------
const echapXml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function genererDocx(gabaritB64, jetons) {
  const zip = unzipSync(Buffer.from(gabaritB64, "base64"));
  let xml = Buffer.from(zip["word/document.xml"]).toString("utf-8");
  for (const [cle, valeur] of Object.entries(jetons))
    xml = xml.split(`{{${cle}}}`).join(echapXml(valeur));
  const restes = xml.match(/\{\{[A-Z_0-9]+\}\}/g);
  if (restes) throw new Error("jetons non remplis : " + [...new Set(restes)].join(", "));
  zip["word/document.xml"] = new Uint8Array(Buffer.from(xml, "utf-8"));
  return Buffer.from(zipSync(zip, { level: 6 }));
}

export function jetonsCddOrtho(d) {
  const fem = d.civilite === "Mme";
  const dates = d.dates;
  const heuresJour = d.hFin - d.hDebut - 1; // 1 h de pause
  const totalHeures = dates.length * heuresJour;
  const net = totalHeures * d.netHoraire;
  const [l1, l2, l3] = lignesJours(dates);
  const remplaceFem = !/^M\.?\s/.test(d.remplace);
  const pos = d.positionnement || "8";
  // Clause de remplacement : absente du contrat si aucun(e) salarié(e) remplacé(e) n'est indiqué(e)
  const clauseMotif = d.remplace
    ? ` pour assurer le remplacement partiel et temporaire de ${d.remplace} habituellement employé${remplaceFem ? "e" : ""} dans le centre en qualité d’Orthoptiste, Positionnement ${pos}, pendant son absence pour ${d.motifAbsence || "congés maladie"}`
    : "";
  const posteOccupe = d.remplace ? ` habituellement occupé par ${d.remplace}` : "";
  return {
    CIV_LONGUE: fem ? "Madame" : "Monsieur",
    REF: `${fem ? "Mme" : "M."} ${d.nom} ${d.prenom}`,
    NOM: d.nom, PRENOM: d.prenom,
    E: fem ? "e" : "",
    NAISSANCE_DATE: d.naissanceDate, NAISSANCE_LIEU: d.naissanceLieu,
    NATIONALITE: d.nationalite || "Française",
    NUM_SECU: d.secu || "[N° DE SECURITE SOCIALE A COMPLETER]",
    ADRESSE: d.adresse || "[ADRESSE A COMPLETER]",
    RPPS_LIGNE: d.rpps ? `Numéro RPPS : ${d.rpps}` : "En attente de RPPS",
    CLAUSE_MOTIF: clauseMotif,
    POSTE_OCCUPE: posteOccupe,
    DATE_DEBUT: dateFr(dates[0]), DATE_FIN: dateFr(dates[dates.length - 1]),
    DATE_CONTRAT: d.dateContrat ? dateFr(d.dateContrat) : dateFr(dates[0]),
    TOTAL_HEURES: String(totalHeures),
    JOURS_L1: l1, JOURS_L2: l2, JOURS_L3: l3,
    HEURES_JOUR: String(heuresJour), H_DEBUT: String(d.hDebut), H_FIN: String(d.hFin),
    BRUT: d.brut || "XXX [à compléter en chiffres et en lettres]",
    NET: String(net),
    NET_LETTRES: majuscule(enLettres(net)) + " euros",
    POSITIONNEMENT: pos,
    LE_SALARIE: fem ? "la Salariée" : "le Salarié",
    DU_SALARIE: fem ? "de la Salariée" : "du Salarié",
    IL_ELLE: fem ? "elle" : "il",
    IL_ELLE_MAJ: fem ? "Elle" : "Il",
    CELUI_CELLE: fem ? "celle-ci" : "celui-ci",
    LE_LA: fem ? "la" : "le",
    LE_SEUL: fem ? "la seule" : "le seul",
  };
}

function validerDemande(body) {
  const type = champ(body.type, 30);
  if (!TYPES[type]) return { error: "type de contrat inconnu" };
  const centre = champ(body.centre, 20).toLowerCase();
  if (!CENTRES[centre]) return { error: "centre inconnu" };
  const d = {
    type, centre,
    civilite: body.civilite === "Mme" ? "Mme" : "M.",
    nom: champ(body.nom, 60).toUpperCase(),
    prenom: champ(body.prenom, 60),
    naissanceDate: champ(body.naissanceDate, 12),
    naissanceLieu: champ(body.naissanceLieu, 80),
    nationalite: champ(body.nationalite, 40),
    secu: champ(body.secu, 25),
    adresse: champ(body.adresse, 160),
    rpps: champ(body.rpps, 15),
    remplace: champ(body.remplace, 80),
    motifAbsence: champ(body.motifAbsence, 60),
    positionnement: champ(body.positionnement, 10),
    dates: Array.isArray(body.dates) ? body.dates.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x))).slice(0, 31) : [],
    hDebut: Math.min(22, Math.max(0, Number(body.hDebut) || 9)),
    hFin: Math.min(23, Math.max(1, Number(body.hFin) || 18)),
    netHoraire: Math.max(0, Number(body.netHoraire) || 0),
    brut: champ(body.brut, 120),
    dateContrat: /^\d{4}-\d{2}-\d{2}$/.test(String(body.dateContrat || "")) ? body.dateContrat : "",
    note: champ(body.note, 400),
  };
  if (!d.nom || !d.prenom) return { error: "nom et prénom obligatoires" };
  const t = TYPES[type];
  if (t.gabarit) {
    if (!d.dates.length) return { error: "au moins une date de travail" };
    if (d.hFin <= d.hDebut + 1) return { error: "horaires invalides" };
    // motif de remplacement facultatif : sans salarié(e) remplacé(e), le contrat omet la clause
    if (!d.netHoraire) return { error: "taux horaire net obligatoire" };
    if (t.centres && !t.centres.includes(centre)) return { error: "gabarit disponible pour : " + t.centres.join(", ") };
  }
  return { d };
}

export default async (req) => {
  const url = new URL(req.url);
  const store = getStore("cdd");
  if (!adminOk(req)) return json({ error: "code admin invalide" }, 401);

  if (req.method === "GET") {
    if (url.searchParams.get("list")) {
      const { blobs } = await store.list({ prefix: "contrat/" });
      const demandes = [];
      for (const b of blobs) {
        const c = await store.get(b.key, { type: "json" });
        if (c) demandes.push(c);
      }
      demandes.sort((a, b) => (b.creeLe || "").localeCompare(a.creeLe || ""));
      const types = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, { label: v.label, gen: Boolean(v.gabarit), centres: v.centres || Object.keys(CENTRES) }]));
      return json({ demandes, types, centres: CENTRES });
    }

    const docxId = url.searchParams.get("docx");
    if (docxId) {
      const c = await store.get(`contrat/${champ(docxId, 40)}.json`, { type: "json" });
      if (!c) return json({ error: "demande introuvable" }, 404);
      const t = TYPES[c.type];
      if (!t?.gabarit) return json({ error: "Pas encore de gabarit automatique pour ce type. La demande et les documents sont enregistrés : Jarvis prépare le Word depuis le modèle maison." }, 400);
      try {
        const buf = genererDocx(GABARIT_CDD_ORTHO_ANTO, jetonsCddOrtho(c));
        const nomFichier = `CDD ${c.nom} ${c.prenom} ${c.dates[0].replace(/-/g, "").slice(6) + c.dates[0].slice(5, 7) + c.dates[0].slice(0, 4)} au ${c.dates[c.dates.length - 1].slice(8) + c.dates[c.dates.length - 1].slice(5, 7) + c.dates[c.dates.length - 1].slice(0, 4)}.docx`;
        return new Response(buf, { headers: {
          "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "content-disposition": `attachment; filename="${nomFichier.replace(/[^\w. -]/g, "_")}"`,
        } });
      } catch (e) {
        return json({ error: "génération impossible : " + e.message }, 500);
      }
    }

    const doc = url.searchParams.get("doc");
    if (doc) {
      const [id, n] = doc.split("/");
      const c = await store.get(`contrat/${champ(id, 40)}.json`, { type: "json" });
      const meta = c?.docs?.[Number(n)];
      const buf = meta && (await store.get(`contratdoc/${c.id}/${Number(n)}`, { type: "arrayBuffer" }));
      if (!buf) return json({ error: "document introuvable" }, 404);
      return new Response(buf, { headers: { "content-type": meta.mime || "application/octet-stream", "content-disposition": `inline; filename="${String(meta.nom || "document").replace(/[^\w. -]/g, "_")}"` } });
    }

    return json({ error: "requête inconnue" }, 400);
  }

  if (req.method !== "POST") return json({ error: "méthode" }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
  const action = champ(body.action, 20);

  if (action === "creer") {
    const { d, error } = validerDemande(body);
    if (error) return json({ error }, 400);
    const id = randomBytes(8).toString("hex");
    const docsIn = Array.isArray(body.docs) ? body.docs.slice(0, 10) : [];
    const docs = [];
    for (let i = 0; i < docsIn.length; i++) {
      const buf = Buffer.from(String(docsIn[i].dataBase64 || ""), "base64");
      if (!buf.length) continue;
      if (buf.length > MAX_DOC) return json({ error: `document ${i + 1} trop lourd (4 Mo max)` }, 413);
      await store.set(`contratdoc/${id}/${docs.length}`, buf);
      docs.push({ nom: champ(docsIn[i].nom, 120) || `document-${docs.length + 1}.jpg`, mime: champ(docsIn[i].mime, 60) || "image/jpeg", size: buf.length });
    }
    const demande = { ...d, id, docs, creeLe: new Date().toISOString() };
    // Vérifie la génération tout de suite pour signaler un souci à la création.
    let genOk = false, genErreur = "";
    if (TYPES[d.type].gabarit) {
      try { genererDocx(GABARIT_CDD_ORTHO_ANTO, jetonsCddOrtho(demande)); genOk = true; }
      catch (e) { genErreur = e.message; }
    }
    await store.setJSON(`contrat/${id}.json`, demande);
    return json({ ok: true, id, genOk, genErreur });
  }

  if (action === "supprimer") {
    const id = champ(body.id, 40);
    const c = await store.get(`contrat/${id}.json`, { type: "json" });
    if (!c) return json({ error: "demande introuvable" }, 404);
    for (let i = 0; i < (c.docs || []).length; i++) await store.delete(`contratdoc/${id}/${i}`);
    await store.delete(`contrat/${id}.json`);
    return json({ ok: true });
  }

  return json({ error: "action inconnue" }, 400);
};

export const config = { path: "/api/contrats" };
