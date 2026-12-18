// MAJ VAC — détection des jours sans ophtalmologue depuis les plannings Excel Dropbox.
//
// GET /api/majvac                    → état de la configuration + liste des centres + période analysée
// GET /api/majvac?centre=argenteuil  → analyse d'un centre (mois en cours + mois suivant)
//
// Les DATES et l'ALIGNEMENT DES COLONNES sont calculés par le code (déterministe,
// fiable). L'IA ne sert plus qu'à une chose : identifier quels NOMS sont des
// ophtalmologues — plus aucun calcul de dates ni de colonnes par le modèle.
import * as XLSX from "xlsx";
import { getStore } from "@netlify/blobs";

const CENTRES = {
  // "folders" : dossiers planning du centre, pour une recherche Dropbox scopée.
  // La recherche globale "MOIS ANNEE" plafonne à 100 résultats sur toute la
  // Dropbox : les fichiers Antony/Sartrouville n'y remontaient pas toujours et
  // l'app affichait à tort "planning pas encore déposé" + "aucun jour sans ophta".
  argenteuil:   { label: "ARGENTEUIL",   match: ["argenteuil", "cdsoa"],
                  folders: ["/CDS Argenteuil/ASSOCIATION CDSOA/PLANNING ARGENTEUIL"] },
  annecy:       { label: "ANNECY",       match: ["annecy", "alery"],
                  folders: ["/Centre ophta Annecy/ASSO CDS ALERY/PLANNING ANNECY"] },
  tremblay:     { label: "TREMBLAY",     match: ["tremblay", "gilbert berger"],
                  folders: ["/Tremblay ophta/ASSO CDS GILBERT BERGER/PLANNING TREMBLAY"] },
  sartrouville: { label: "SARTROUVILLE", match: ["sartrouville", "general de gaulle", "cgg"],
                  folders: ["/Centre ophta Sartrouville/ASSOCIATION CGG./ASSOCIATION CGG/PLANNING SARTROUVILLE"] },
  antony:       { label: "ANTONY",       match: ["antony", "haut de seine", "hauts de seine"],
                  folders: ["/yk-brain et CDS 92/CDS des Hauts De Seine/ASSOCIATION/PLANNING ANTONY", "/PLANNING ANTONY"] },
};

const MOIS = ["JANVIER", "FEVRIER", "MARS", "AVRIL", "MAI", "JUIN", "JUILLET", "AOUT", "SEPTEMBRE", "OCTOBRE", "NOVEMBRE", "DECEMBRE"];
const EXCLURE_FICHIERS = ["PAIE", "REUNION", "RETRO", "FACTURE", "CAISSE", "COMPTA"];

const stripAccents = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const norm = (s) => stripAccents(String(s)).toUpperCase().replace(/\s+/g, " ").trim();

function moisAnalyses(count) {
  // Date "aujourd'hui" en heure de Paris
  const paris = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" }));
  const out = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(paris.getFullYear(), paris.getMonth() + i, 1);
    out.push({ mois: d.getMonth() + 1, annee: d.getFullYear(), nom: MOIS[d.getMonth()] });
  }
  return out;
}

// ---------- Dropbox ----------
// Identifiants : variables d'environnement Netlify OU stockage Blobs
// (renseigné en 2 clics via /api/majvac-oauth).
async function getCreds() {
  let key = process.env.DROPBOX_APP_KEY;
  let secret = process.env.DROPBOX_APP_SECRET;
  let refresh = process.env.DROPBOX_REFRESH_TOKEN;
  if (key && secret && refresh) return { key, secret, refresh };
  try {
    const store = getStore("majvac");
    key = key || (await store.get("app_key"));
    secret = secret || (await store.get("app_secret"));
    refresh = refresh || (await store.get("refresh_token"));
    if (key && secret && refresh) return { key, secret, refresh };
  } catch (e) {}
  return null;
}

let tokenCache = { value: null, exp: 0 };

// Lit une réponse HTTP en tolérant les erreurs texte brut de Dropbox
// ("Error in call to API function …") au lieu de planter sur res.json().
async function lireJson(res, contexte) {
  const txt = await res.text();
  if (!res.ok) throw new Error(`${contexte} (${res.status}) : ${txt.slice(0, 180)}`);
  try {
    return JSON.parse(txt);
  } catch (e) {
    throw new Error(`${contexte} : réponse inattendue : ${txt.slice(0, 180)}`);
  }
}

async function dropboxToken(creds) {
  if (tokenCache.value && Date.now() < tokenCache.exp - 60_000) return tokenCache.value;
  const res = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: creds.refresh,
      client_id: creds.key,
      client_secret: creds.secret,
    }),
  });
  const data = await lireJson(res, "Token Dropbox");
  tokenCache = { value: data.access_token, exp: Date.now() + (data.expires_in || 14400) * 1000 };
  return data.access_token;
}

async function dropboxSearch(token, query, path) {
  const options = { filename_only: true, file_extensions: ["xlsx"], file_status: "active", max_results: 100 };
  if (path) options.path = path;
  const res = await fetch("https://api.dropboxapi.com/2/files/search_v2", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ query, options }),
  });
  const data = await lireJson(res, "Recherche Dropbox");
  return (data.matches || [])
    .map((m) => m.metadata && m.metadata.metadata)
    .filter((md) => md && md[".tag"] === "file");
}

async function dropboxDownload(token, fileId) {
  const res = await fetch("https://content.dropboxapi.com/2/files/download", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "Dropbox-API-Arg": JSON.stringify({ path: fileId }) },
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Téléchargement Dropbox (${res.status}) : ${txt.slice(0, 180)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

// Trouve le fichier planning d'un centre pour un mois donné
async function trouverPlanning(token, centre, { nom, annee }) {
  const candidats = new Map();
  // 1) Recherche scopée aux dossiers planning du centre (précise, peu de résultats).
  for (const dossier of centre.folders || []) {
    try {
      for (const f of await dropboxSearch(token, `${nom} ${annee}`, dossier)) candidats.set(f.id, f);
    } catch (e) {} // chemin déplacé/renommé → on retombe sur la recherche globale
  }
  // 2) Recherche globale en complément (fichiers rangés hors des dossiers connus).
  if (!candidats.size)
    for (const f of await dropboxSearch(token, `${nom} ${annee}`)) candidats.set(f.id, f);

  const bons = [...candidats.values()].filter((f) => {
    const nomF = norm(f.name);
    const chemin = norm(f.path_display || f.path_lower || "");
    if (nomF.startsWith("~$")) return false;
    if (!centre.match.some((m) => chemin.includes(norm(m)))) return false;
    if (!(nomF.includes(nom) && nomF.includes(String(annee)))) return false;
    if (EXCLURE_FICHIERS.some((x) => nomF.includes(x))) return false;
    return true;
  });

  bons.sort((a, b) => {
    const score = (f) => {
      let s = 0;
      if (norm(f.name).includes("PLANNING")) s += 4;
      if (norm(f.path_display || "").includes("PLANNING")) s += 2;
      return s;
    };
    return score(b) - score(a) || new Date(b.server_modified) - new Date(a.server_modified);
  });
  return bons[0] || null;
}

// ---------- Lecture du classeur ----------
function xlsxVersLignes(buffer) {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const lignes = [];
  for (const n of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" });
    for (const r of rows) lignes.push(r.map((c) => String(c == null ? "" : c).trim()));
  }
  return lignes;
}

// Conservé pour compatibilité (diagnostic) : dump texte du classeur.
function xlsxVersTexte(buffer) {
  const wb = XLSX.read(buffer, { type: "buffer" });
  return wb.SheetNames.map((n) => {
    const csv = XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: "\t", blankrows: true });
    return `--- Feuille: ${n} ---\n${csv}`;
  }).join("\n").slice(0, 60_000);
}

// ---------- Analyse déterministe de la grille ----------
// Structure attendue : lignes d'en-têtes "LUNDI 06/07  MARDI 07/07 …" (JJ/MM),
// puis des blocs de lignes-personnes séparés par des lignes vides.
// Jours en français OU en anglais : certains fichiers (Annecy sept/oct 2026)
// mélangent "lundi 31/08" et "Monday 07/09" — sans l'anglais, les semaines
// suivantes s'écrasaient sur les colonnes de la 1ère semaine (faux jours sans ophta).
const RE_ENTETE = /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\.?\s+(\d{1,2})[\/.](\d{1,2})(?!\d)/i;
// Formats longs avec nom de mois et année (Annecy nov 2026) : « Monday, November 02, 2026 »
// et « samedi 14 Novembre 2026 » — sans eux, aucune colonne du mois n'est reconnue.
const MOIS_NOMS = {
  janvier: 1, january: 1, fevrier: 2, february: 2, mars: 3, march: 3, avril: 4, april: 4,
  mai: 5, may: 5, juin: 6, june: 6, juillet: 7, july: 7, aout: 8, august: 8,
  septembre: 9, september: 9, octobre: 10, october: 10, novembre: 11, november: 11,
  decembre: 12, december: 12,
};
const JOURS_RE = "lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const RE_ENTETE_LONG_EN = new RegExp(`^(${JOURS_RE}),?\\s+([a-z]+)\\s+(\\d{1,2}),?\\s+(\\d{4})`, "i");
const RE_ENTETE_LONG_FR = new RegExp(`^(${JOURS_RE}),?\\s+(\\d{1,2})\\s+([a-z]+)\\s+(\\d{4})`, "i");
const JOUR_EN_FR = { monday: "lundi", tuesday: "mardi", wednesday: "mercredi", thursday: "jeudi", friday: "vendredi", saturday: "samedi", sunday: "dimanche" };

// Une cellule d'en-tête → { jour, jj, mm, an } (an null pour le format court JJ/MM).
function lireEnTete(texte) {
  const brut = String(texte || "");
  let m = brut.match(RE_ENTETE);
  if (m) return { jour: m[1].toLowerCase(), jj: parseInt(m[2], 10), mm: parseInt(m[3], 10), an: null };
  const t = stripAccents(brut).trim();
  m = t.match(RE_ENTETE_LONG_EN);
  if (m && MOIS_NOMS[m[2].toLowerCase()])
    return { jour: m[1].toLowerCase(), jj: parseInt(m[3], 10), mm: MOIS_NOMS[m[2].toLowerCase()], an: parseInt(m[4], 10) };
  m = t.match(RE_ENTETE_LONG_FR);
  if (m && MOIS_NOMS[m[3].toLowerCase()])
    return { jour: m[1].toLowerCase(), jj: parseInt(m[2], 10), mm: MOIS_NOMS[m[3].toLowerCase()], an: parseInt(m[4], 10) };
  return null;
}

// Cellule numérique = date Excel brute (numéro de série, ex. « 46328 ») : arrive
// quand la lib xlsx ne sait pas rendre le format de date du fichier. Acceptée
// uniquement dans une ligne « NOMS » pour ne pas confondre avec un nombre quelconque.
const RE_SERIE_EXCEL = /^4[4-8]\d{3}(\.0+)?$/; // ≈ années 2020-2033

function serieVersEnTete(texte) {
  const t = String(texte || "").trim();
  if (!RE_SERIE_EXCEL.test(t)) return null;
  const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(parseFloat(t)) * 86400000);
  return { jour: JOURS_FR[dt.getUTCDay()], jj: dt.getUTCDate(), mm: dt.getUTCMonth() + 1, an: dt.getUTCFullYear() };
}
// Mots (sans accents) qui signifient "absent / ne travaille pas", même si la cellule contient des heures.
const RE_ABSENT = /(^|[^a-z])(off|abs|absente?|cp|rtt|ssolde|sans\s+solde|arret|conge|formation|ferme|feries?|ferie|preavis|malade|maladie)($|[^a-z])/;
const RE_FERME = /(^|[^a-z])(ferme|feries?|ferie)($|[^a-z])/;
// « FERIE » est une propriété du JOUR (jour férié → centre fermé), contrairement à
// « Fermé » qui peut viser une seule personne (vendredis/samedis individuels d'Annecy).
const RE_FERIE = /(^|[^a-z])feries?($|[^a-z])/;
const JOURS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

function anneePourMois(mm, moisFichier, anneeFichier) {
  if (moisFichier === 1 && mm === 12) return anneeFichier - 1;
  if (moisFichier === 12 && mm === 1) return anneeFichier + 1;
  return anneeFichier;
}

// Une cellule → { travail, debut, fin } (heures décimales). "09H 19H" → 9→19.
function lireCellule(texte) {
  const brut = String(texte || "").trim();
  if (!brut) return { travail: false };
  const t = stripAccents(brut).toLowerCase();
  if (RE_ABSENT.test(t)) return { travail: false };
  const heures = [];
  // Espaces retirés pour fiabiliser ("09H 19H", "9h13h30", "12H40"…). Les minutes
  // ne sont acceptées que collées au h et non suivies d'un autre h ("12h40" oui,
  // "9h13h30" → 9h puis 13h30).
  const compact = t.replace(/\s+/g, "");
  const re = /(\d{1,2})h(\d{2}(?!h))?/g;
  let m;
  while ((m = re.exec(compact))) {
    const h = parseInt(m[1], 10) + (m[2] ? parseInt(m[2], 10) / 60 : 0);
    if (h >= 7 && h <= 22) heures.push(h); // ignore "+1h", "+6H", "-3H30" (récups/décomptes)
  }
  if (!heures.length) return { travail: false };
  return { travail: true, debut: Math.min(...heures), fin: Math.max(...heures) };
}

const fmtH = (v) => {
  const h = Math.floor(v);
  const mn = Math.round((v - h) * 60);
  return String(h).padStart(2, "0") + "H" + (mn ? String(mn).padStart(2, "0") : "");
};

// Parcourt les lignes et reconstruit : personnes (nom, bloc, cellules par date ISO)
// + dates rencontrées. Le bloc retenu est le bloc MAJORITAIRE sur le mois
// (robuste aux lignes de commentaire qui cassent parfois la séparation).
function parseGrille(lignes, moisFichier, anneeFichier) {
  const personnes = new Map(); // clé norm(nom) → { nom, blocs: {n: occurrences}, cellules: Map(iso → texte) }
  const dates = new Map(); // iso → { enTete }
  let colonnes = null; // Map colIdx → iso
  let blocCourant = 1;
  let enBlanc = false;

  for (const cells of lignes) {
    const vide = cells.every((c) => !c);
    const aNoms = cells.some((c) => norm(c) === "NOMS");
    const headerCols = [];
    cells.forEach((c, i) => {
      const m = lireEnTete(c) || (aNoms ? serieVersEnTete(c) : null);
      if (m) headerCols.push([i, m]);
    });

    // Ligne d'en-tête : ≥2 dates, ou 1 date accompagnée de la cellule "NOMS"
    // (semaines à un seul jour, ex. "SAMEDI 01/08" ou "LUNDI 31/08").
    const estEnTete = headerCols.length >= 2 || (headerCols.length === 1 && aNoms);
    // Une ligne "NOMS" SANS date ouvre une section hors planning (ex. le tableau
    // « INFOS SALARIES » ajouté en pied de fichier à Tremblay en oct. 2026 :
    // "NOMS | PLANNINGS | VARIABLES"). Sans ce garde-fou, ses lignes étaient
    // rattachées aux colonnes de la dernière semaine et écrasaient les vraies
    // cases (ex. ADALLA Yakine "09H 19H" du lun 26/10 remplacé par son gabarit
    // "lundi+mardi+…" → faux jour sans ophta).
    // Variante Antony (06/10) : en-tête "SALARIES | PLANNINGS | VARIABLES" et
    // titre "INFOS SALARIES" — mêmes sections annexes, autres libellés.
    const aSection = cells.some((c) => /^(INFOS(\s+SALARIES)?|SALARIES|PLANNINGS)$/.test(norm(c)));
    if ((aNoms && !estEnTete) || aSection) {
      colonnes = null;
      continue;
    }
    if (estEnTete) {
      colonnes = new Map();
      for (const [i, m] of headerCols) {
        const { jj, mm } = m;
        if (jj < 1 || jj > 31 || mm < 1 || mm > 12) continue;
        const an = m.an || anneePourMois(mm, moisFichier, anneeFichier);
        const iso = `${an}-${String(mm).padStart(2, "0")}-${String(jj).padStart(2, "0")}`;
        colonnes.set(i, iso);
        if (!dates.has(iso)) dates.set(iso, { enTete: JOUR_EN_FR[m.jour] || m.jour });
      }
      blocCourant = 1; // premier bloc sous chaque en-tête = ophtalmologues (convention)
      enBlanc = false;
      continue;
    }

    if (!colonnes) continue;
    // Une ligne sans AUCUNE cellule dans les colonnes de dates est un séparateur :
    // commentaire en marge (« Amandine B : 1er et 2ème samedi mois » chez Annecy)
    // ou semaine non renseignée. La compter comme personne créait des fantômes et,
    // pire, masquait la ligne vide entre deux blocs — les secrétaires remontaient
    // alors d'un bloc et étaient affichées comme orthoptistes dans la vue Équipe.
    const aDesDates = [...colonnes.keys()].some((i) => cells[i]);
    if (vide || !aDesDates) {
      enBlanc = true;
      continue;
    }
    if (enBlanc) {
      blocCourant += 1;
      enBlanc = false;
    }

    const idxNom = cells.findIndex((c) => c);
    const nomBrut = cells[idxNom];
    if (!nomBrut || lireEnTete(nomBrut) || norm(nomBrut) === "NOMS") continue;
    // Lignes « fantômes » : un créneau à pourvoir n'est pas une personne.
    // À Sartrouville (janv. 2027), la ligne « A REMPLACER 09H 19H » du bloc
    // ophtas (succession Papapostolou) était comptée comme un ophta en travail
    // → l'app affichait « 0 tout couvert » au lieu des 14 jours sans ophta.
    if (/^(A REMPLACER|A POURVOIR|REMPLACANT( A TROUVER)?)$/.test(norm(nomBrut))) continue;

    const cle = norm(nomBrut);
    if (!personnes.has(cle)) personnes.set(cle, { nom: nomBrut.trim(), blocs: {}, cellules: new Map() });
    const p = personnes.get(cle);
    p.blocs[blocCourant] = (p.blocs[blocCourant] || 0) + 1;
    for (const [i, iso] of colonnes) {
      const v = cells[i];
      // Première valeur gagnante : une date n'appartient qu'à une semaine, donc
      // toute "réécriture" vient d'une ligne parasite (section annexe, doublon).
      if (v && !p.cellules.has(iso)) p.cellules.set(iso, v);
    }
  }

  // Bloc majoritaire par personne
  for (const p of personnes.values()) {
    let meilleur = 1;
    let n = -1;
    for (const [b, c] of Object.entries(p.blocs)) {
      if (c > n || (c === n && +b < meilleur)) {
        meilleur = +b;
        n = c;
      }
    }
    p.bloc = meilleur;
  }
  return { personnes, dates };
}

// Jours sans ophta (status "none") ou couverture partielle (status "partial"),
// calculés déterministement. Exclut dimanches, jours fériés/fermés, et jours
// où personne ne travaille (centre fermé ou semaine non renseignée).
function calculerJours(grille, ophtasSet) {
  const jours = [];
  for (const [iso, meta] of grille.dates) {
    const dt = new Date(iso + "T12:00:00Z");
    if (isNaN(dt)) continue;
    const wd = dt.getUTCDay();
    if (wd === 0) continue; // dimanche

    const intervalles = [];
    const ophtasPresents = [];
    let autresTravaillent = false;
    let cellules = 0;
    let fermees = 0;
    let feriees = 0;

    for (const p of grille.personnes.values()) {
      const cell = p.cellules.get(iso);
      if (!cell) continue;
      cellules += 1;
      const cellNorm = stripAccents(cell).toLowerCase();
      if (RE_FERME.test(cellNorm)) fermees += 1;
      if (RE_FERIE.test(cellNorm)) feriees += 1;
      const c = lireCellule(cell);
      if (!c.travail) continue;
      if (ophtasSet.has(norm(p.nom))) {
        intervalles.push([c.debut, c.fin]);
        ophtasPresents.push(p.nom);
      } else {
        autresTravaillent = true;
      }
    }

    if (cellules === 0) continue; // colonne vide (semaine non renseignée)
    if (feriees > 0) continue; // « FERIE » dans la colonne → jour férié, centre fermé (règle YK 14/09)
    if (fermees >= cellules) continue; // tout le monde "Fermé" → centre fermé
    if (!autresTravaillent && intervalles.length === 0) continue; // personne ne travaille

    const weekday = JOURS_FR[wd];
    const alerte =
      meta.enTete && stripAccents(meta.enTete).toLowerCase() !== stripAccents(weekday)
        ? ` (⚠️ en-tête planning : ${meta.enTete})`
        : "";

    if (intervalles.length === 0) {
      jours.push({ date: iso, weekday, status: "none", hours: null, ophtas_presents: [], note: "aucun ophtalmologue planifié" + alerte });
    } else {
      const debut = Math.min(...intervalles.map((i) => i[0]));
      const fin = Math.max(...intervalles.map((i) => i[1]));
      if (fin < 17 || debut > 12) {
        jours.push({
          date: iso,
          weekday,
          status: "partial",
          hours: `${fmtH(debut)}-${fmtH(fin)}`,
          ophtas_presents: ophtasPresents,
          note: "couverture partielle" + alerte,
        });
      }
    }
  }
  jours.sort((a, b) => a.date.localeCompare(b.date));
  return jours;
}

// ---------- Vue « Équipe » (qui travaille, par rôle) ----------
const ROLE_LABEL = { ophta: "Ophtalmologue", ortho: "Orthoptistes", secretaire: "Secrétaires", stagiaire: "Stagiaires", renfort: "Renfort" };
// Stagiaires suivis HORS grille Excel : planning à part transmis par Yohann (08/12).
// Révisions / partiels / vacances = pas de présence au centre (jour vide).
// Fins de stage : Belinay mi-février, Oumaya le 25/02 — rien après, la table s'éteint seule.
const STAGIAIRES_FIXES = {
  argenteuil: {
    "OUMAYA": {
      "2026-12-01": "9H-17H", "2026-12-02": "9H-13H", "2026-12-03": "9H-13H",
      "2027-01-04": "9H-17H", "2027-01-05": "14H-17H", "2027-01-06": "14H-17H",
      "2027-01-11": "9H-17H", "2027-01-12": "14H-17H", "2027-01-13": "14H-17H",
      "2027-01-18": "14H30-17H30", "2027-01-19": "14H-17H", "2027-01-20": "9H-17H",
      "2027-01-26": "14H-17H", "2027-01-27": "9H-17H", "2027-01-28": "14H-17H",
      "2027-02-01": "9H-17H", "2027-02-02": "14H-17H", "2027-02-04": "14H-17H",
      "2027-02-09": "9H-17H", "2027-02-10": "9H-17H",
      "2027-02-17": "14H-17H", "2027-02-19": "9H-17H",
      "2027-02-22": "9H-13H", "2027-02-23": "9H-17H", "2027-02-25": "9H-13H",
    },
    "BELINAY": {
      "2026-12-01": "14H-18H30", "2026-12-03": "9H-17H", "2026-12-04": "9H-17H",
      "2026-12-07": "9H-18H30", "2026-12-08": "9H-18H30", "2026-12-11": "9H-13H",
      "2026-12-14": "9H-18H30", "2026-12-15": "9H-17H",
      "2027-01-13": "14H-18H30", "2027-01-14": "9H-18H30", "2027-01-22": "9H-12H",
      "2027-01-25": "9H-12H", "2027-01-28": "9H-18H30", "2027-01-29": "9H-17H",
      "2027-02-02": "14H-17H", "2027-02-03": "9H-11H30", "2027-02-04": "9H-17H", "2027-02-05": "9H-11H30",
      "2027-02-08": "14H-17H", "2027-02-10": "14H-17H", "2027-02-11": "14H-17H", "2027-02-12": "9H-11H",
    },
  },
  // Sartrouville (captures Yohann 08/12) : matin = 9H-13H, après-midi = 14H-17H (horaires fixés par mail).
  // Ibrahim : révisions puis partiels, stage le ven 18/12, vacances jusqu'au 04/01 (doc s'arrête là).
  // Fatma (Sellami) : en stage 07-09/12, partiels, stage le ven 18/12, vacances ensuite.
  sartrouville: {
    "FATMA": {
      "2026-12-07": "9H-17H", "2026-12-08": "9H-17H", "2026-12-09": "9H-13H",
      "2026-12-18": "9H-17H",
    },
    "IBRAHIM": {
      "2026-11-30": "9H-13H", "2026-12-01": "14H-17H", "2026-12-03": "9H-17H",
      "2026-12-18": "9H-17H",
    },
  },
};
// Responsables itinérants (ni ophta, ni ortho, ni secrétaire) : ligne à part
// « Renfort » affichée dans le centre où ils sont posés au planning.
const RENFORTS = new Set(["AROUS"]);
const estRenfort = (nom) => norm(nom).replace(/^DR\.?\s+/, "").split(/[\s,'-]+/).some((t) => RENFORTS.has(t));

// Médecins en CDI dans la structure (tous centres) : seuls les VACATAIRES
// (CDD, non signataires d'un CDI) sont listés dans la vue "cdd" et reçoivent
// un mail de confirmation. Appariement par JETON du nom ("HADJ SLIMANE",
// "SLIMANE" et "Dr Slimane" matchent tous SLIMANE) — la liste de l'admin
// JARVIS CDD (config.medecinsCdi) complète cette liste sans redéploiement.
const CDI_TOKENS = new Set([
  "SLIMANE", "PAPAPOSTOLOU", "HAJAR", "HAJJAR", "BACHAR",
  "ADDALA", "ADALLA", "SAADE", "CHAHINE",
  "MESKINI", "SCONAMIGLIO",
  "SPINEAN", "ADINA", "POULLOT", "EMA",
  "CHARAKIDAS", "SEBE", "NIZARD",
]);
const tokensNom = (nom) => norm(nom).replace(/^DR\.?\s+/, "").split(/[\s,'-]+/).filter(Boolean);
const estCdi = (nom, extra) =>
  tokensNom(nom).some((t) => CDI_TOKENS.has(t) || (extra && extra.has(t)));

// Noms de famille des vacataires orthoptistes enregistrés dans l'app (demandes
// cdd_ortho du centre) : un gestionnaire pose souvent la ligne d'un vacataire en
// bas de la grille, hors du bloc orthoptistes — la fiche de l'app fait alors foi
// pour le rôle (ex. BILAL HAMADA à Antony, posé sous les secrétaires).
async function orthosVacataires(centreId) {
  const toks = new Set();
  try {
    const storeCdd = getStore("cdd");
    const { blobs } = await storeCdd.list({ prefix: "contrat/" });
    for (const b of blobs) {
      const c = await storeCdd.get(b.key, { type: "json" }).catch(() => null);
      if (c && c.type === "cdd_ortho" && c.centre === centreId)
        for (const t of tokensNom(c.nom)) toks.add(t);
    }
  } catch {}
  return toks;
}

// Rôle d'une personne : ophta si classée comme telle, sinon d'après le bloc
// (bloc 2 = orthoptistes, bloc 3+ = secrétaires ; bloc 1 par défaut = ophta).
function roleDe(nom, bloc, ophtasSet, orthoToks) {
  if (estRenfort(nom)) return "renfort";
  if (ophtasSet.has(norm(nom))) return "ophta";
  if (orthoToks && orthoToks.size && tokensNom(nom).some((t) => orthoToks.has(t))) return "ortho";
  if (bloc === 2) return "ortho";
  // Un bloc de prénoms seuls sous les orthoptistes = stagiaires (ex. stagiaires
  // orthos d'Antony : SOFIA, BRIGITTE, RAVEENA, INÈS — conventions de stage).
  if (bloc >= 3 && !/\s/.test(nom.trim())) return "stagiaire";
  if (bloc >= 3) return "secretaire";
  return "ophta";
}

// Semaine ISO (lundi → samedi) contenant la date d'ancrage (YYYY-MM-DD).
// Sans ancre : semaine en cours, heure de Paris.
function semaineDe(ancreIso) {
  let y, mo, day;
  if (ancreIso && /^\d{4}-\d{2}-\d{2}$/.test(ancreIso)) {
    [y, mo, day] = ancreIso.split("-").map(Number);
  } else {
    const p = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" }));
    y = p.getFullYear(); mo = p.getMonth() + 1; day = p.getDate();
  }
  const dt = new Date(Date.UTC(y, mo - 1, day, 12));
  const wd = dt.getUTCDay(); // 0 = dimanche … 6 = samedi
  dt.setUTCDate(dt.getUTCDate() + (wd === 0 ? -6 : 1 - wd)); // recule au lundi
  const jours = [];
  for (let i = 0; i < 6; i++) {
    const x = new Date(dt);
    x.setUTCDate(dt.getUTCDate() + i);
    jours.push(x.toISOString().slice(0, 10)); // lundi → samedi
  }
  return jours;
}

// À partir des grilles déjà lues, construit le roster par rôle pour les jours donnés.
// Chaque personne : { nom, jours: { iso: "09H-19H" | null } }.
function construireEquipe(grilles, joursSemaine, ophtasSet, orthoToks) {
  const gens = new Map();
  for (const g of grilles) {
    for (const p of g.personnes.values()) {
      const cle = norm(p.nom);
      if (!gens.has(cle)) gens.set(cle, { nom: p.nom, bloc: p.bloc, cellules: new Map() });
      const gg = gens.get(cle);
      gg.bloc = Math.min(gg.bloc, p.bloc);
      for (const [iso, v] of p.cellules) gg.cellules.set(iso, v);
    }
  }
  const roles = { ophta: [], ortho: [], secretaire: [], stagiaire: [], renfort: [] };
  for (const p of gens.values()) {
    // On ignore les personnes qui n'apparaissent aucun jour de la semaine visée.
    if (![...p.cellules.keys()].some((k) => joursSemaine.includes(k))) continue;
    const jours = {};
    for (const iso of joursSemaine) {
      const cell = p.cellules.get(iso);
      const c = cell ? lireCellule(cell) : { travail: false };
      jours[iso] = c.travail ? `${fmtH(c.debut)}-${fmtH(c.fin)}` : null;
    }
    roles[roleDe(p.nom, p.bloc, ophtasSet, orthoToks)].push({ nom: p.nom, jours });
  }
  return [
    { role: "ophta", label: ROLE_LABEL.ophta, personnes: roles.ophta },
    { role: "ortho", label: ROLE_LABEL.ortho, personnes: roles.ortho },
    { role: "secretaire", label: ROLE_LABEL.secretaire, personnes: roles.secretaire },
    { role: "stagiaire", label: ROLE_LABEL.stagiaire, personnes: roles.stagiaire },
    { role: "renfort", label: ROLE_LABEL.renfort, personnes: roles.renfort },
  ];
}

// ---------- Identification des ophtalmologues ----------
// 1) Variable d'environnement MAJVAC_OPHTAS_<CENTRE> ("SLIMANE,PAPAPOSTOLOU,…") si définie.
// 2) Sinon, classification par Claude (noms + bloc + exemples de cellules — pas de dates).
// 3) En dernier recours : bloc 1 + tout nom commençant par "Dr".
function heuristiqueOphtas(fiches) {
  return new Set(
    fiches.filter((p) => p.bloc === 1 || /^dr\b/i.test(stripAccents(p.nom))).map((p) => norm(p.nom))
  );
}

async function classifierOphtas(grilles, centreId, label) {
  const surcharge = process.env["MAJVAC_OPHTAS_" + centreId.toUpperCase()];
  if (surcharge) {
    return new Set(surcharge.split(",").map((s) => norm(s)).filter(Boolean));
  }

  const parNom = new Map();
  for (const g of grilles) {
    for (const p of g.personnes.values()) {
      const cle = norm(p.nom);
      if (!parNom.has(cle)) parNom.set(cle, { nom: p.nom, bloc: p.bloc, exemples: [] });
      const f = parNom.get(cle);
      f.bloc = Math.min(f.bloc, p.bloc);
      for (const v of p.cellules.values()) {
        if (f.exemples.length < 3 && !f.exemples.includes(v)) f.exemples.push(v);
      }
    }
  }
  const fiches = [...parNom.values()];
  if (!fiches.length) return new Set();
  return heuristiqueOphtas(fiches);

  const desc = fiches
    .map((p) => `- ${p.nom} [bloc ${p.bloc}] ex: ${p.exemples.join(" | ").slice(0, 90)}`)
    .join("\n");
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.MAJVAC_MODEL || "claude-haiku-4-5-20251001",
        max_tokens: 500,
        temperature: 0,
        system: `Tu identifies les OPHTALMOLOGUES (médecins) dans la liste du personnel d'un planning de centre de santé ophtalmologique français.
Indices : "bloc" = position du groupe de lignes dans le planning — le bloc 1 regroupe normalement les ophtalmologues, puis viennent orthoptistes/optométristes puis secrétaires (certains fichiers mélangent les blocs, utilise alors les autres indices). Un nom commençant par "Dr" est toujours un médecin. Les lignes qui ressemblent à des commentaires ("X : 2ème samedi du mois"…) ne sont personne.
Réponds UNIQUEMENT avec un JSON valide : {"ophtalmologues":["NOM", …]} — les noms EXACTEMENT comme fournis, rien d'autre.`,
        messages: [{ role: "user", content: `Centre : ${label}. Personnel du planning :\n${desc}` }],
      }),
    });
    const data = await lireJson(res, "Classification Claude");
    const texte = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
    const json = texte.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
    const parsed = JSON.parse(json);
    const noms = Array.isArray(parsed.ophtalmologues) ? parsed.ophtalmologues.map(norm).filter(Boolean) : [];
    return noms.length ? new Set(noms) : heuristiqueOphtas(fiches);
  } catch (e) {
    return heuristiqueOphtas(fiches);
  }
}

// ---------- Handler ----------
export default async (req) => {
  const reponse = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

  try {
    const creds = await getCreds();
    const manquantes = [];
    if (!creds) manquantes.push("ACCES_DROPBOX (à configurer via /api/majvac-oauth)");
    if (!process.env.ANTHROPIC_API_KEY) manquantes.push("ANTHROPIC_API_KEY");

    const url = new URL(req.url);
    const centreId = url.searchParams.get("centre");
    const vue = url.searchParams.get("vue"); // "equipe" → roster par rôle ; sinon jours sans ophta
    const semaineParam = url.searchParams.get("semaine"); // YYYY-MM-DD (jour dans la semaine voulue)
    const nbMois = Math.min(Math.max(parseInt(url.searchParams.get("months") || "4", 10) || 4, 1), 6);
    // Un mois précis peut être demandé (scan découpé pour rester sous la limite de temps Netlify)
    const moisParam = parseInt(url.searchParams.get("mois") || "0", 10);
    const anneeParam = parseInt(url.searchParams.get("annee") || "0", 10);
    const periode =
      moisParam >= 1 && moisParam <= 12 && anneeParam >= 2024
        ? [{ mois: moisParam, annee: anneeParam, nom: MOIS[moisParam - 1] }]
        : moisAnalyses(nbMois);

    if (!centreId) {
      return reponse({
        ok: manquantes.length === 0,
        manquantes,
        centres: Object.entries(CENTRES).map(([id, c]) => ({ id, label: c.label })),
        periode,
      });
    }

    const centre = CENTRES[centreId];
    if (!centre) return reponse({ error: `Centre inconnu : ${centreId}` }, 400);
    if (!creds) return reponse({ error: "Configuration incomplète", manquantes }, 503);

    try {
      const token = await dropboxToken(creds);

      // ----- Vue « Équipe » : qui travaille par rôle sur une semaine -----
      if (vue === "equipe") {
        const joursSemaine = semaineDe(semaineParam); // lundi → samedi
        // Cache 10 min (pages planning employés épinglées sur WhatsApp : la
        // lecture Dropbox + classification prend plusieurs secondes).
        const cacheStore = getStore("majvac");
        const cacheCle = `cache/equipe2-${centreId}-${joursSemaine[0]}`;
        try {
          const hit = await cacheStore.get(cacheCle, { type: "json" });
          if (hit && Date.now() - hit.ts < 10 * 60 * 1000) return reponse(hit.data);
        } catch {}
        // Mois à charger = mois distincts couverts par la semaine (déborde parfois).
        const moisNeeded = [...new Set(joursSemaine.map((iso) => iso.slice(0, 7)))].map((ym) => {
          const [a, mm] = ym.split("-").map(Number);
          return { mois: mm, annee: a, nom: MOIS[mm - 1] };
        });
        const grillesE = [];
        const fichiersE = [];
        const erreursE = [];
        for (const m of moisNeeded) {
          const f = await trouverPlanning(token, centre, m);
          if (!f) {
            erreursE.push(`Planning ${m.nom} ${m.annee} introuvable`);
            continue;
          }
          const buffer = await dropboxDownload(token, f.id);
          grillesE.push(parseGrille(xlsxVersLignes(buffer), m.mois, m.annee));
          fichiersE.push({ name: f.name, mois: m.mois, annee: m.annee });
        }
        const ophtasSetE = grillesE.length ? await classifierOphtas(grillesE, centreId, centre.label) : new Set();
        const orthoToks = await orthosVacataires(centreId);
        const roles = construireEquipe(grillesE, joursSemaine, ophtasSetE, orthoToks);
        // Ajoute les stagiaires suivis hors grille (ex. Argenteuil : Oumaya et Belinay)
        const fixes = STAGIAIRES_FIXES[centreId] || {};
        const rStag = roles.find((r) => r.role === "stagiaire");
        for (const [nomS, cal] of Object.entries(fixes)) {
          const joursS = {};
          let present = false;
          for (const iso of joursSemaine) { joursS[iso] = cal[iso] || null; if (joursS[iso]) present = true; }
          if (present && rStag) rStag.personnes.push({ nom: nomS, jours: joursS });
        }
        const payload = {
          centre: centreId,
          label: centre.label,
          vue: "equipe",
          semaine: { debut: joursSemaine[0], fin: joursSemaine[5], jours: joursSemaine },
          roles,
          ophtalmologues: [...ophtasSetE],
          fichiers: fichiersE,
          erreurs: erreursE,
        };
        if (grillesE.length) { try { await cacheStore.setJSON(cacheCle, { ts: Date.now(), data: payload }); } catch {} }
        return reponse(payload);
      }

      // ----- Vue « CDD » : vacations des remplaçants sur les 14 prochains jours -----
      if (vue === "cdd") {
        const p = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" }));
        const joursCibles = [];
        for (let i = 0; i < 14; i++) {
          const x = new Date(Date.UTC(p.getFullYear(), p.getMonth(), p.getDate() + i, 12));
          if (x.getUTCDay() !== 0) joursCibles.push(x.toISOString().slice(0, 10)); // pas le dimanche
        }
        const moisNeeded = [...new Set(joursCibles.map((iso) => iso.slice(0, 7)))].map((ym) => {
          const [a, mm] = ym.split("-").map(Number);
          return { mois: mm, annee: a, nom: MOIS[mm - 1] };
        });
        const grillesC = [];
        const erreursC = [];
        for (const m of moisNeeded) {
          const f = await trouverPlanning(token, centre, m);
          if (!f) {
            erreursC.push(`Planning ${m.nom} ${m.annee} introuvable`);
            continue;
          }
          const buffer = await dropboxDownload(token, f.id);
          grillesC.push(parseGrille(xlsxVersLignes(buffer), m.mois, m.annee));
        }
        const ophtasSetC = grillesC.length ? await classifierOphtas(grillesC, centreId, centre.label) : new Set();
        // Config JARVIS CDD : CDI déclarés dans l'admin + annuaire des emails + journal des mails envoyés
        let cfgCdd = {}, journalRappels = {};
        try {
          const storeCdd = getStore("cdd");
          cfgCdd = (await storeCdd.get("config.json", { type: "json" })) || {};
          journalRappels = (await storeCdd.get("rappels/journal.json", { type: "json" })) || {};
        } catch {}
        const extraCdi = new Set();
        for (const nomCdi of Object.values(cfgCdd.medecinsCdi || {}))
          for (const t of tokensNom(nomCdi)) if (t.length >= 3) extraCdi.add(t);
        const annuaireEmails = {};
        for (const [k, v] of Object.entries(cfgCdd.medecinsEmails || {}))
          if (v && String(v).includes("@")) annuaireEmails[norm(k)] = true;
        const jetonsAlphika = new Set();
        for (const n of (Array.isArray(cfgCdd.medecinsAlphika) ? cfgCdd.medecinsAlphika : []))
          for (const t of tokensNom(n)) if (t.length >= 3) jetonsAlphika.add(t);
        const vacations = [];
        const vus = new Set();
        for (const g of grillesC) {
          for (const pers of g.personnes.values()) {
            if (roleDe(pers.nom, pers.bloc, ophtasSetC) !== "ophta") continue;
            if (estCdi(pers.nom, extraCdi)) continue;
            for (const [iso, cell] of pers.cellules) {
              if (!joursCibles.includes(iso)) continue;
              const c = lireCellule(cell);
              if (!c.travail) continue;
              const cle = `${iso}|${norm(pers.nom)}`;
              if (vus.has(cle)) continue;
              vus.add(cle);
              const envoi = journalRappels[`${centreId}|${iso}|${norm(pers.nom)}`] || null;
              const envoiJ7 = journalRappels[`${centreId}|${iso}|${norm(pers.nom)}|J7`] || null;
              vacations.push({
                date: iso,
                weekday: JOURS_FR[new Date(iso + "T12:00:00Z").getUTCDay()],
                nom: pers.nom.trim(),
                heures: `${fmtH(c.debut)}-${fmtH(c.fin)}`,
                // Jamais d'adresse email dans la réponse (page publique) :
                // uniquement "connue ou non" + trace d'envoi.
                emailConnu: tokensNom(pers.nom).some((t) => annuaireEmails[t]),
                viaAlphika: tokensNom(pers.nom).some((t) => jetonsAlphika.has(t)),
                envoye: envoi ? { quand: envoi.quand, mode: envoi.mode } : null,
                envoyeSemaine: envoiJ7 ? { quand: envoiJ7.quand, mode: envoiJ7.mode } : null,
              });
            }
          }
        }
        vacations.sort((a, b) => a.date.localeCompare(b.date) || a.nom.localeCompare(b.nom));
        return reponse({ centre: centreId, label: centre.label, vue: "cdd", vacations, erreurs: erreursC });
      }

      const fichiers = [];
      const grilles = [];
      const erreurs = [];

      for (const m of periode) {
        const f = await trouverPlanning(token, centre, m);
        if (!f) {
          erreurs.push(`Planning ${m.nom} ${m.annee} pas encore déposé dans Dropbox`);
          continue;
        }
        const buffer = await dropboxDownload(token, f.id);
        const grille = parseGrille(xlsxVersLignes(buffer), m.mois, m.annee);
        if (!grille.dates.size) erreurs.push(`${f.name} : aucune ligne d'en-tête de dates reconnue`);
        fichiers.push({ name: f.name, path: f.path_display, mois: m.mois, annee: m.annee });
        grilles.push(grille);
      }

      // Seules les dates des mois demandés sont retournées (évite les doublons
      // quand une semaine déborde sur le mois voisin dans le fichier).
      const moisDemandes = new Set(periode.map((m) => `${m.annee}-${String(m.mois).padStart(2, "0")}`));
      const ophtasSet = grilles.length ? await classifierOphtas(grilles, centreId, centre.label) : new Set();

      const parDate = new Map();
      for (const grille of grilles) {
        for (const d of calculerJours(grille, ophtasSet)) {
          if (!moisDemandes.has(d.date.slice(0, 7))) continue;
          if (!parDate.has(d.date)) parDate.set(d.date, d);
        }
      }
      const days = [...parDate.values()].sort((a, b) => a.date.localeCompare(b.date));

      // Présences par personne (jours travaillés) : sert au contrôle des doublons
      // inter-centres côté client (même nom en travail le même jour sur 2 centres).
      const presences = {};
      for (const grille of grilles) {
        for (const pers of grille.personnes.values()) {
          for (const [iso, cell] of pers.cellules) {
            if (!moisDemandes.has(iso.slice(0, 7))) continue;
            if (!lireCellule(cell).travail) continue;
            const nom = norm(pers.nom);
            if (!presences[nom]) presences[nom] = [];
            if (!presences[nom].includes(iso)) presences[nom].push(iso);
          }
        }
      }

      return reponse({
        centre: centreId,
        label: centre.label,
        periode,
        fichiers,
        ophtalmologues: [...ophtasSet],
        days,
        presences,
        erreurs,
      });
    } catch (e) {
      return reponse({ centre: centreId, label: centre.label, error: String(e.message || e) }, 502);
    }
  } catch (e) {
    return reponse({ error: String((e && e.message) || e) }, 500);
  }
};

export const config = { path: "/api/majvac" };

// Exports internes pour les tests
export { getCreds, dropboxToken, dropboxDownload, moisAnalyses, trouverPlanning, xlsxVersTexte, xlsxVersLignes, parseGrille, lireCellule, calculerJours, classifierOphtas, semaineDe, roleDe, construireEquipe };
