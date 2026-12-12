// Cron des périodes d'essai (demande Yohann du 12/12/2026).
//
// Chaque matin, lit vac/essais.json (tenu à jour par Claude à chaque embauche,
// même source que l'affichage façade). Pour chaque échéance à 7 jours ou
// moins :
//  - période RENOUVELABLE : génère la lettre de renouvellement au modèle du
//    groupe (pdf-lib), tamponnée du centre, crée la demande JARVIS SIGN
//    (signataire : la salariée, mention « Lu et approuvé, bon pour accord »)
//    et envoie le tout à la boîte DIRECTION DU CENTRE uniquement — jamais
//    d'autre destinataire — avec deux options : faire signer sur place la
//    pièce jointe imprimée, ou partager le lien de signature en ligne.
//  - période DÉJÀ RENOUVELÉE (renouvelable:false) : simple email de rappel à
//    la direction, décision définitive avant l'échéance.
// Le journal essais-envois.json (store cdd) garantit un seul envoi par
// échéance, même si le cron tourne plusieurs fois.

import { getStore } from "@netlify/blobs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ASSOS } from "./cdd-contrat.mjs";

const ENTETES = {
  argenteuil: ["ASSOCIATION CDS OPHTALMO ARGENTEUIL", "2 rue Antonin Georges Belin", "95100 ARGENTEUIL"],
  sartrouville: ["ASSOCIATION CDS GÉNÉRAL DE GAULLE", "153 avenue du Général de Gaulle", "78500 SARTROUVILLE"],
  tremblay: ["ASSOCIATION CDS GILBERT BERGER", "149 avenue Gilbert Berger", "93290 TREMBLAY-EN-FRANCE"],
  antony: ["ASSOCIATION CDS DES HAUTS DE SEINE", "22-24 rue Maurice Labrousse", "92160 ANTONY"],
  annecy: ["ASSOCIATION CDSA", "6 avenue d'Aléry", "74000 ANNECY"],
};

const frDate = (iso) => { const d = new Date(iso + "T12:00:00"); return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }); };

// ---------- Lettre de renouvellement au modèle du groupe ----------
export async function lettreRenouvellement(e, tampon) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const M = 70, W = 595.28 - 2 * M;
  let y = 780;
  const ligne = (txt, f, size, x) => { page.drawText(txt, { x, y, size, font: f, color: rgb(0.08, 0.1, 0.14) }); y -= size * 1.45; };
  const droite = (txt, f, size) => ligne(txt, f, size, 595.28 - M - f.widthOfTextAtSize(txt, size));
  const para = (txt, f = font, size = 11.5, apres = 10) => {
    const mots = txt.split(" ");
    let cur = "";
    for (const m of mots) {
      const essai = cur ? cur + " " + m : m;
      if (f.widthOfTextAtSize(essai, size) > W) { ligne(cur, f, size, M); cur = m; }
      else cur = essai;
    }
    if (cur) ligne(cur, f, size, M);
    y -= apres;
  };

  const ent = ENTETES[e.centre] || ENTETES.antony;
  ligne(ent[0], bold, 11.5, M); ligne(ent[1], font, 11.5, M); ligne(ent[2], font, 11.5, M);
  y -= 16;
  droite(`${e.civilite} ${e.nom}`, font, 11.5);
  for (const l of String(e.adresse || "").split(",").map(s => s.trim()).filter(Boolean)) droite(l, font, 11.5);
  y -= 14;
  const ville = (ASSOS[e.centre] && ASSOS[e.centre].ville) || "";
  const aujFr = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" })).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
  droite(`A ${ville}, le ${aujFr}`, font, 11.5);
  y -= 16;
  para("Lettre recommandée avec AR ou remise en main propre contre décharge", bold, 11.5, 8);
  para("Objet : Renouvellement de votre période d'essai", bold, 11.5, 10);
  const civ = e.civilite === "Monsieur" ? "Monsieur" : "Madame";
  para(civ + ",", font, 11.5, 6);
  para(`Comme nous avons déjà eu l'occasion de vous le préciser de vive voix, la période d'essai de 2 mois, prévue par votre contrat de travail, qui va venir à expiration le ${frDate(e.fin)}, ne nous a pas permis de conclure avec certitude à votre aptitude à remplir les fonctions envisagées.`);
  para(`En conséquence, nous vous confirmons que nous avons décidé de renouveler votre période d'essai pour une nouvelle durée de 2 mois, soit jusqu'au ${frDate(e.nouvelleFin)}.`);
  para("Ce renouvellement interviendra aux conditions prévues pour l'essai initial.");
  para("Pour l'application de ce renouvellement, nous vous prions de nous donner votre accord sur la présente lettre en y portant, en bas de page, la mention manuscrite « lu et approuvé, bon pour accord » suivie de votre signature, ou en signant la version électronique qui vous sera partagée.");
  para(`Veuillez agréer, ${civ}, nos sincères salutations.`, font, 11.5, 24);
  droite("LA DIRECTION", bold, 11.5);
  if (tampon && tampon.b64) {
    try {
      const bytes = Buffer.from(tampon.b64, "base64");
      const img = /png/i.test(tampon.mime || "") ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const w = 110, h = (img.height / img.width) * 110;
      page.drawImage(img, { x: 595.28 - M - w, y: Math.max(y - h, 150), width: w, height: h, opacity: 0.95 });
      y -= h + 10;
    } catch {}
  }
  page.drawText("Mention « lu et approuvé, bon pour accord » et signature de la salariée :", { x: M, y: 110, size: 10, font, color: rgb(0.3, 0.34, 0.4) });
  return await doc.save();
}

export default async () => {
  const site = process.env.URL || "https://jarvis-yk-app.netlify.app";
  const store = getStore("cdd");
  const cfg = (await store.get("config.json", { type: "json" })) || {};
  const key = process.env.BREVO_API_KEY || (await store.get("secret/brevo")) || "";
  const envois = (await store.get("essais-envois.json", { type: "json" })) || {};
  const bilan = [];
  let data = { entries: [] };
  try { data = await (await fetch(site + "/vac/essais.json")).json(); } catch (e) { bilan.push({ error: "essais.json illisible : " + String(e.message || e) }); }

  const auj = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" })).toLocaleDateString("fr-CA");
  for (const e of data.entries || []) {
    if (!e.fin || !e.centre || e.fin < auj) continue;
    const jours = Math.round((Date.parse(e.fin) - Date.parse(auj)) / 86400000);
    if (jours > 7) continue;
    const idE = (e.nom + "|" + e.fin).toLowerCase();
    if (envois[idE]) continue;
    const dest = (cfg.fromByCentre || {})[e.centre] || (ASSOS[e.centre] || {}).emailRgpd;
    if (!key || !dest) { bilan.push({ e: idE, skipped: "clé Brevo ou boîte direction absente" }); continue; }
    try {
      let sujet, html, attachment = null;
      if (e.renouvelable) {
        const tampon = await store.get(`asset/tampon-${e.centre}`, { type: "json" });
        const pdf = await lettreRenouvellement(e, tampon);
        const b64 = Buffer.from(pdf).toString("base64");
        // Demande JARVIS SIGN : signataire unique, la salariée, mention obligatoire.
        let lien = null;
        try {
          const sr = await fetch(site + "/api/sign", {
            method: "POST",
            headers: { "content-type": "application/json", "x-sign-code": process.env.SIGN_ADMIN_CODE || "" },
            body: JSON.stringify({
              action: "create",
              title: `Renouvellement période d'essai ${e.nom}`,
              pdfBase64: b64,
              fromEmail: dest,
              mentions: ["Lu et approuvé, bon pour accord"],
              paraphe: false,
              signers: [{ name: `${e.civilite} ${e.nom}`, email: "" }],
            }),
          });
          const sd = await sr.json();
          if (sd.envelope) lien = `${site}/sign/signer.html?id=${sd.envelope.id}&token=${sd.envelope.signers[0].token}`;
        } catch {}
        sujet = `✍️ À faire signer avant le ${frDate(e.fin)} : renouvellement période d'essai ${e.nom}`;
        html =
          `<p>La période d'essai de <b>${e.civilite} ${e.nom}</b> arrive à expiration le <b>${frDate(e.fin)}</b>.</p>` +
          `<p>La lettre de renouvellement (jusqu'au <b>${frDate(e.nouvelleFin)}</b>), tamponnée, est en pièce jointe. <b>Elle doit être signée par la salariée AVANT le ${frDate(e.fin)}</b>, avec la mention manuscrite « lu et approuvé, bon pour accord » — sans cette signature datée avant l'échéance, le renouvellement n'est pas valable et le CDI devient définitif.</p>` +
          `<p>Deux façons de faire, au choix :</p>` +
          `<p>1. Imprimer la pièce jointe et la faire signer sur place (mention manuscrite + signature + date), puis la classer au dossier.</p>` +
          (lien ? `<p>2. Ou partager ce lien de signature en ligne JARVIS SIGN avec ${e.civilite === "Monsieur" ? "le salarié" : "la salariée"} :<br><a href="${lien}">${lien}</a></p>` : "") +
          `<p style="color:#888;font-size:12px">Email automatique JARVIS — envoyé une seule fois par échéance, 7 jours avant.</p>`;
        attachment = { name: `Renouvellement période d'essai ${e.nom}.pdf`, content: b64 };
      } else {
        sujet = `⏳ Décision avant le ${frDate(e.fin)} : fin de période d'essai de ${e.nom} (déjà renouvelée)`;
        html =
          `<p>La période d'essai de <b>${e.civilite} ${e.nom}</b>, déjà renouvelée une fois, expire le <b>${frDate(e.fin)}</b>.</p>` +
          `<p><b>Plus aucun renouvellement n'est possible.</b> Sans décision avant cette date, le CDI devient définitif automatiquement. En cas de rupture, le délai de prévenance s'applique.</p>` +
          `<p style="color:#888;font-size:12px">Email automatique JARVIS — envoyé une seule fois par échéance, 7 jours avant.</p>`;
      }
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": key, "content-type": "application/json" },
        body: JSON.stringify({
          sender: { name: "JARVIS RH", email: dest },
          to: [{ email: dest }],
          subject: sujet,
          htmlContent: html,
          attachment: attachment ? [attachment] : undefined,
        }),
      });
      if (!r.ok) throw new Error("Brevo " + r.status);
      envois[idE] = new Date().toISOString();
      bilan.push({ e: idE, sent: dest });
    } catch (err) {
      bilan.push({ e: idE, error: String(err.message || err).slice(0, 140) });
    }
  }
  await store.setJSON("essais-envois.json", envois);
  console.log("essais-cron :", JSON.stringify(bilan));
  return new Response(JSON.stringify({ bilan }), { headers: { "content-type": "application/json" } });
};

export const config = { schedule: "41 5 * * *" };
