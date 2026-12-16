// JARVIS CDD — passe quotidienne de relances (demandes Yohann 16/12) :
//  1. Réservation en attente de validation depuis plus de 72 h : rappel à la
//     direction (adresses d'alerte + boîte du centre), renvoyé toutes les 72 h
//     tant que personne ne valide ni ne refuse.
//  2. Réservation sans aucune pièce à J+2 (48 h) : relance du praticien par
//     mail (il peut répondre au mail avec ses pièces, ou l'admin les importe).
//     Une réservation sans pièce n'est pas validable (contrôle dans cdd.mjs).
// Jamais bloquant : chaque envoi est consigné sur la réservation
// (relanceDocsAt / rappelValidationAt) pour ne pas arroser les boîtes.
import { getStore } from "@netlify/blobs";

const CENTRES = {
  argenteuil:   "ARGENTEUIL",
  sartrouville: "SARTROUVILLE",
  tremblay:     "TREMBLAY",
  antony:       "ANTONY",
  annecy:       "ANNECY",
};
const DEST_DEFAUT = "gestionpro.lk@gmail.com";

const echapHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dateFr = (iso) => {
  const [a, m, j] = String(iso || "").split("-").map(Number);
  if (!a) return String(iso || "");
  const d = new Date(Date.UTC(a, m - 1, j));
  const s = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

async function cleBrevo(store) {
  return process.env.BREVO_API_KEY || (await store.get("secret/brevo")) || "";
}
async function lireConfig(store) {
  const c = (await store.get("config.json", { type: "json" })) || {};
  return { to: c.to || DEST_DEFAUT, fromByCentre: c.fromByCentre || {}, notif: c.notif || "" };
}

function envoyerBrevo(key, payload) {
  return fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

// Seuils en heures. Le rappel direction repart toutes les 72 h tant que la
// réservation reste en attente ; la relance praticien ne part qu'une fois.
const SEUIL_DIRECTION_H = 72;
const SEUIL_DOCS_H = 48;

export async function passeRelances(origin) {
  const store = getStore("cdd");
  const site = origin || process.env.URL || "https://jarvis-yk-app.netlify.app";
  const bilan = { examinees: 0, rappelsDirection: [], relancesPraticien: [], erreurs: [] };
  const key = await cleBrevo(store);
  if (!key) return { ...bilan, erreurs: ["clé Brevo absente : aucun mail ne peut partir"] };
  const cfg = await lireConfig(store);
  const maintenant = Date.now();

  const slots = (await store.get("slots.json", { type: "json" })) || [];
  const cdis = (await store.get("cdi.json", { type: "json" })) || [];

  for (const porteur of [...slots, ...cdis]) {
    if (porteur.status !== "en_attente" || !porteur.resaId) continue;
    let resa;
    try {
      resa = await store.get(`resa/${porteur.resaId}.json`, { type: "json" });
      if (!resa || resa.status !== "en_attente") continue;
      bilan.examinees++;
      const ageH = (maintenant - Date.parse(resa.createdAt || 0)) / 3_600_000;
      if (!Number.isFinite(ageH) || ageH < 0) continue;
      const centreLabel = CENTRES[resa.centre] || resa.centre || "";
      const quand = resa.type === "CDI" ? (resa.jours || "") : dateFr(resa.date);
      const expediteur = cfg.fromByCentre[resa.centre] || process.env.BREVO_FROM;
      if (!expediteur) continue;
      const sansPiece = !(resa.docs || []).length && !resa.dejaDocs;
      let modifie = false;

      // 2. Relance du praticien sans aucune pièce, à J+2, une seule fois.
      if (sansPiece && resa.email && ageH >= SEUIL_DOCS_H && !resa.relanceDocsAt) {
        const r = await envoyerBrevo(key, {
          sender: { name: `Direction ${centreLabel}`, email: expediteur },
          replyTo: { email: cfg.fromByCentre[resa.centre] || expediteur },
          to: [{ email: resa.email, name: `Dr ${resa.prenom} ${resa.nom}` }],
          subject: `Vos documents pour la vacation du ${quand} (${centreLabel})`,
          htmlContent:
            `<p>Bonjour Docteur ${echapHtml(resa.nom)},</p>` +
            `<p>Votre réservation du <b>${echapHtml(quand)}</b> au centre de <b>${echapHtml(centreLabel)}</b> est bien enregistrée, ` +
            `mais nous n'avons encore reçu aucun de vos documents (pièce d'identité, diplôme, attestation d'inscription à l'Ordre, RIB).</p>` +
            `<p><b>Sans au moins une pièce, la direction ne peut pas valider votre vacation ni préparer votre contrat.</b></p>` +
            `<p>Le plus simple : répondez directement à ce mail avec vos documents en photo ou en PDF, nous nous occupons du reste.</p>` +
            `<p>Bien cordialement,<br>La direction, ${echapHtml(centreLabel)}</p>`,
        });
        if (r.ok) {
          resa.relanceDocsAt = new Date().toISOString();
          modifie = true;
          bilan.relancesPraticien.push(`${resa.nom} ${quand} (${resa.centre})`);
        } else bilan.erreurs.push(`relance ${resa.nom} : Brevo ${r.status}`);
      }

      // 1. Rappel direction : en attente depuis plus de 72 h, repart toutes les 72 h.
      const dernierRappel = resa.rappelValidationAt ? Date.parse(resa.rappelValidationAt) : 0;
      if (ageH >= SEUIL_DIRECTION_H && maintenant - dernierRappel >= SEUIL_DIRECTION_H * 3_600_000) {
        const dests = new Set(String(cfg.notif || "").split(/[,;\s]+/).filter((x) => x.includes("@")));
        if (cfg.fromByCentre[resa.centre]) dests.add(cfg.fromByCentre[resa.centre]);
        if (dests.size) {
          const jours = Math.floor(ageH / 24);
          const r = await envoyerBrevo(key, {
            sender: { name: "JARVIS CDD", email: expediteur },
            to: [...dests].map((email) => ({ email })),
            subject: `⏰ En attente depuis ${jours} jours : Dr ${resa.prenom} ${resa.nom}, ${quand} (${centreLabel})`,
            htmlContent:
              `<p>La réservation de <b>Dr ${echapHtml(resa.prenom)} ${echapHtml(resa.nom)}</b> pour ` +
              `<b>${echapHtml(quand)}</b> au centre de <b>${echapHtml(centreLabel)}</b> attend toujours une décision ` +
              `depuis le ${new Date(resa.createdAt).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}.</p>` +
              (sansPiece
                ? `<p>⚠️ Aucune pièce du praticien au dossier : la réservation n'est pas validable en l'état${resa.relanceDocsAt ? ` (praticien relancé le ${new Date(resa.relanceDocsAt).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })})` : ""}.</p>`
                : `<p>Pièces au dossier : ${(resa.docs || []).length || "reprises du dossier existant"}.</p>`) +
              `<p><a href="${site}/cdd/admin.html" style="background:#1B6FD8;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700;">Valider ou refuser →</a></p>` +
              `<p style="color:#888;font-size:12px;">Rappel automatique JARVIS CDD : renvoyé toutes les 72 h tant que la réservation reste en attente.</p>`,
          });
          if (r.ok) {
            resa.rappelValidationAt = new Date().toISOString();
            modifie = true;
            bilan.rappelsDirection.push(`${resa.nom} ${quand} (${resa.centre})`);
          } else bilan.erreurs.push(`rappel ${resa.nom} : Brevo ${r.status}`);
        }
      }

      if (modifie) await store.setJSON(`resa/${resa.id}.json`, resa);
    } catch (e) {
      bilan.erreurs.push(`${porteur.resaId} : ${String(e.message || e).slice(0, 120)}`);
    }
  }
  return bilan;
}

export default async () => {
  const bilan = await passeRelances();
  console.log("cdd-cron :", JSON.stringify(bilan));
  return new Response(JSON.stringify(bilan), { headers: { "content-type": "application/json" } });
};

// Tous les jours à 9h07 heure de Paris l'hiver (8h07 UTC).
export const config = { schedule: "7 8 * * *" };
