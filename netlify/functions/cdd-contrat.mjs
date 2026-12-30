// Générateur de contrat CDD « REMPLA OPHTA 1 JOUR » — les 5 associations
// du groupe (identités juridiques dans ASSOS ci-dessous).
// Texte repris mot pour mot du modèle validé par l'avocate
// (Dropbox : CONTRAT TYPE TOUTES SOCIETES/CONTRATS AVOCATE/CDS OPHTALMO
// ARGENTEUIL/OPHTA/CDD/CDD REMPLA OPHTA 1 JOUR CDSOA, versions homme/femme),
// avec les accords de genre appliqués selon la civilité du praticien.
// Rendu PDF via pdf-lib (déjà utilisé par JARVIS SIGN). Le tampon du centre
// (image uploadée dans l'admin, stockée en Blobs privés) est apposé en
// signature employeur uniquement (les paraphes de page restent manuscrits).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

// Identité juridique de chaque association employeur (relevée dans les CDD
// signés / modèles Dropbox de chaque centre, novembre 2026).
// nomCourt : désignation utilisée dans tout le corps du contrat.
// paraphes : initiales du représentant légal, pré-remplies sur chaque page.
export const ASSOS = {
  argenteuil: {
    entete: "L’Association CDS OPHTALMO ARGENTEUIL\nSiret : 934 579 913 00013\nAssociation régie par la loi du 1er juillet 1901,\nAyant son siège social au 2, Rue Antonin Georges Belin – 95100 Argenteuil\nAgissant par l’intermédiaire de Monsieur SITRUK Thierry, dont les cotisations de sécurité sociale sont versées à l’URSSAF de Montreuil.",
    nomCourt: "Centre de santé Ophtalmo Argenteuil",
    urssafDe: "de Montreuil",
    lieu: "au 2 Rue Antonin Georges Belin, 95100 Argenteuil",
    emailRgpd: "ophta95100@gmail.com",
    ville: "Argenteuil",
    prevoyance: "Swiss life prévoyance",
    paraphes: "TS",
  },
  sartrouville: {
    entete: "L’Association Cds Général de Gaulle (CGG)\nSiret : 917 453 532 00017\nAssociation régie par la loi du 1er juillet 1901,\nAyant son siège social au 153, av. du Général de Gaulle – 78500 Sartrouville\nAgissant par l’intermédiaire de Madame Delphine SITRUK, en sa qualité de Présidente, dont les cotisations de sécurité sociale sont versées à l’URSSAF de Montreuil.",
    nomCourt: "Centre CGG",
    urssafDe: "de Montreuil",
    lieu: "au 153, av. du Général de Gaulle – 78500 Sartrouville",
    emailRgpd: "direction.ophta78@gmail.com",
    ville: "Sartrouville",
    prevoyance: "Humanis prévoyance",
    paraphes: "DS",
  },
  tremblay: {
    entete: "L’Association Cds Gilbert Berger\nSiret : 901 176 297 00017\nAssociation régie par la loi du 1er juillet 1901,\nAyant son siège social au 149, Avenue Gilbert Berger – 93290 Tremblay-en-France\nAgissant par l’intermédiaire de Madame SARFATI Alexia, dont les cotisations de sécurité sociale sont versées à l’URSSAF de Montreuil.",
    nomCourt: "Centre Cds Gilbert Berger",
    urssafDe: "de Montreuil",
    lieu: "au 149, Avenue Gilbert Berger – 93290 Tremblay-en-France",
    emailRgpd: "direction.tremblayophta93@gmail.com",
    ville: "Tremblay-en-France",
    prevoyance: "Humanis prévoyance",
    paraphes: "AS",
  },
  antony: {
    entete: "L’Association Centre de santé des Hauts de Seine\nSiret : 924 426 638 00012\nAssociation régie par la loi du 1er juillet 1901,\nAyant son siège social au 22-24 Rue Maurice Labrousse – 92160 Antony\nAgissant par l’intermédiaire de Monsieur Jean-Philippe REGIN, en sa qualité de Président, dont les cotisations de sécurité sociale sont versées à l’URSSAF de Montreuil.",
    nomCourt: "Centre de santé des Hauts de Seine",
    urssafDe: "de Montreuil",
    lieu: "au 22-24 Rue Maurice Labrousse, 92160 Antony",
    emailRgpd: "direction.antony92@gmail.com",
    ville: "Antony",
    prevoyance: "AG2R",
    paraphes: "JPR",
  },
  annecy: {
    entete: "L’Association CDSA\nSiret : 921 746 368 00015\nAssociation régie par la loi du 1er juillet 1901,\nAyant son siège social au 6, Avenue d’Aléry – 74000 Annecy\nAgissant par l’intermédiaire de Madame SARFATI Alexia, dont les cotisations de sécurité sociale sont versées à l’URSSAF d’Annecy.",
    nomCourt: "Centre CDSA",
    urssafDe: "d’Annecy",
    lieu: "au 6, Avenue d’Aléry – 74000 Annecy",
    emailRgpd: "direction.annecyophta@gmail.com",
    ville: "Annecy",
    prevoyance: "Humanis prévoyance",
    paraphes: "AS",
  },
};

const PAGE_L = 595.28, PAGE_H = 841.89;       // A4 portrait (points)
const MARGE = 62, BAS = 70;

// Dates au format court 13/03/2027 dans le corps du contrat (demande Laura
// du 28/12, alignée sur ses contrats Word).
const dateCourte = (iso) => { const [a, m, j] = String(iso || "").split("-"); return j && m && a ? `${j}/${m}/${a}` : "____________"; };

const dateLongue = (iso, sansJourSemaine = false) => {
  const [a, m, j] = iso.split("-").map(Number);
  const opts = { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" };
  if (!sansJourSemaine) opts.weekday = "long";
  return new Date(Date.UTC(a, m - 1, j)).toLocaleDateString("fr-FR", opts);
};

// Le praticien : formes accordées selon la civilité ("M" ou "Mme"). Le
// paragraphe d'identité (« Et : ») garde toujours « Monsieur » ou « Madame » ;
// partout ailleurs le praticien est nommé « Docteur » (Yohann, 30/12).
function formes(resa) {
  const f = (resa.civilite || "M") === "Mme";
  const nom = `${(resa.nom || "").toUpperCase()} ${resa.prenom || ""}`.trim();
  return {
    f,
    civLong: f ? "Madame" : "Monsieur",
    nom,
    mNom: `Docteur ${nom}`,
    e: f ? "e" : "",
    ilElle: f ? "Elle" : "Il",
    designe: f ? "désignée" : "désigné",
  };
}

// Article devant « Docteur NOM » : « le », « Le » en début de phrase, et
// contractions « du » et « au ».
function avecArticle(texte, mNom) {
  const morceaux = texte.replaceAll(`de ${mNom}`, `du ${mNom}`).replaceAll(`à ${mNom}`, `au ${mNom}`).split(mNom);
  return morceaux.map((seg, i) => {
    if (i === morceaux.length - 1 || /(^|\s)(du|au) $/.test(seg)) return seg;
    const debutPhrase = seg === "" ? i === 0 : /[.!?\n]\s*$/.test(seg);
    return seg + (debutPhrase ? "Le " : "le ");
  }).join(mNom);
}

// Construit les blocs du contrat : {t:"titre"|"h"|"p"|"li"|"note", x:texte}
export function blocsContrat(resa, slot, cfg) {
  const P = formes(resa);
  const A = ASSOS[slot.centre] || ASSOS.argenteuil;
  // Dates travaillées : une ou plusieurs (CDD multi-dates, demande Yohann du
  // 28/12 : « on met un CDD et on met les dates »). Triées : la première fixe
  // la prise d'effet, la dernière le terme précis du contrat.
  const dates = [...new Set(slot.dates && slot.dates.length ? slot.dates : [slot.date])].sort();
  const dateVac = dateCourte(dates[0]);
  const dateFin = dateCourte(dates[dates.length - 1]);
  const enJours = ["", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"][dates.length] || String(dates.length);
  const listeDates = dates.map((d) => dateCourte(d));
  const enumDates = listeDates.length > 1 ? listeDates.slice(0, -1).join(", ") + " et " + listeDates[listeDates.length - 1] : listeDates[0];
  // Praticien remplacé : le titulaire CDI du jour de la semaine, d'après les
  // plannings (même logique que les CDD signés : Rosati mercredi Sartrouville
  // → Dr Addala, Ionita samedi → Dr Slimane, tous les CDD Argenteuil →
  // Dr Papapostolou). Priorité : config admin par jour > défauts plannings >
  // config admin par centre. Sans titulaire (ex. samedis Antony), le contrat
  // bascule sur le motif « dans l'attente de l'entrée en service d'un salarié
  // recruté par CDI », comme les CDD Antony signés.
  const CDI_PAR_JOUR = {  // 1 = lundi … 6 = samedi (titulaires CDI des plannings, nov. 2026)
    argenteuil: { 1: "Dr PAPAPOSTOLOU Antonios", 2: "Dr PAPAPOSTOLOU Antonios", 3: "Dr PAPAPOSTOLOU Antonios", 4: "Dr PAPAPOSTOLOU Antonios", 5: "Dr PAPAPOSTOLOU Antonios", 6: "Dr PAPAPOSTOLOU Antonios" },
    sartrouville: { 1: "Dr PAPAPOSTOLOU Antonios", 2: "Dr SAADE", 3: "Dr ADDALA Yakine", 4: "Dr CHAHINE", 5: "Dr PAPAPOSTOLOU Antonios", 6: "Dr SLIMANE BOUASBANA Hadj" },
    // Antony : samedi sans titulaire → motif « attente CDI » (comme les CDD signés).
    antony: { 1: "Dr MESKINI Rania", 2: "Dr MESKINI Rania", 3: "Dr SCONAMIGLIO Alessandro", 4: "Dr SCONAMIGLIO Alessandro", 5: "Dr MESKINI Rania" },
    tremblay: { 1: "Dr ADDALA Yakine", 2: "Dr ADDALA Yakine", 3: "Dr SLIMANE Hadj", 4: "Dr ADDALA Yakine", 5: "Dr ADDALA Yakine", 6: "Dr ADDALA Yakine" },
    // Annecy : alternance hebdomadaire Spinean/Lahmar — défaut Spinean, à
    // ajuster via remplaceByCentreJour si la semaine concernée est à Lahmar.
    annecy: { 1: "Dr SPINEAN Adina", 2: "Dr SPINEAN Adina", 3: "Dr SPINEAN Adina", 4: "Dr SPINEAN Adina", 6: "Dr SPINEAN Adina" },
  };
  const titulaireDe = (d) => {
    const js = d ? new Date(d + "T12:00:00Z").getUTCDay() : 0;
    return ((cfg.remplaceByCentreJour || {})[slot.centre] || {})[js]
      || (CDI_PAR_JOUR[slot.centre] || {})[js]
      || (cfg.remplaceByCentre || {})[slot.centre]
      || "";
  };
  // Multi-dates : si les journées ne remplacent pas toutes le même titulaire,
  // le contrat bascule sur le motif « attente CDI » plutôt qu'un remplacement
  // nominatif ambigu.
  // Fin de contrat du Dr Papapostolou le 31/12/2026 (grille décembre 78,
  // retour Laura du 28/12) : sur une date 2027 ou après, il n'est plus
  // remplaçable, le contrat bascule sur le motif « attente CDI ».
  // Succession 2027 (Yohann et Laura, 28/12) : à Argenteuil le poste CDI est
  // repris par le Dr DIAFA Aspasia (en grille à partir du 19/01/2027) ; à
  // Sartrouville les lundis et vendredis reviennent au Dr LOZANO SATORRES
  // Alberto (CDI à compter du 22/01/2027). Entre le 01/01 et ces prises de
  // poste, motif « attente CDI ».
  const apresPapapostolou = (d) => {
    if (slot.centre === "argenteuil") {
      // Samedi : le Dr Charakidas n'est en CDI qu'un samedi sur deux, donc
      // un samedi vacant n'est pas une absence à remplacer : motif
      // « attente CDI », jamais son nom (Yohann, 28/12). En semaine, le
      // Dr Diafa à partir de sa prise de poste en grille.
      if (new Date(d + "T00:00:00Z").getUTCDay() === 6) return "";
      return d >= "2027-01-19" ? "Dr DIAFA Aspasia" : "";
    }
    if (slot.centre === "sartrouville") return d >= "2027-01-22" ? "Dr LOZANO SATORRES Alberto" : "";
    return "";
  };
  const titulaires = [...new Set(dates.map((d) => {
    const t = titulaireDe(d);
    return /PAPAPOSTOLOU/i.test(t) && d >= "2027-01-01" ? apresPapapostolou(d) : t;
  }).filter(Boolean))];
  const remplace = titulaires.length === 1 ? titulaires[0] : "";
  // Accord au féminin pour les praticiennes remplacées.
  const eRemp = /DIAFA|MESKINI|SPINEAN|IONITA|POUSOULIDI/i.test(remplace) ? "e" : "";
  const neLe = resa.dateNaissance ? dateCourte(resa.dateNaissance) : "____________";
  const lieuN = resa.lieuNaissance || "____________";
  const natio = resa.nationalite || "____________";
  // Convention des CDD du groupe (vérifiée sur les contrats signés nov. 2026,
  // ex. Kokkinos 30/01, Ionita, Rosati, Amade) : le montant annoncé au médecin
  // (« X € net la journée ») INCLUT la prime de précarité. Le contrat écrit
  // base = total/1,10 et précarité = total − base.
  const PAQUETS = {
    1300: { base: "1182 (Mille cent quatre-vingt-deux euros)", prime: "118 (Cent dix-huit euros)" },
    1400: { base: "1273 (Mille deux cent soixante-treize euros)", prime: "127 (Cent vingt-sept euros)" },
    1500: { base: "1364 (Mille trois cent soixante-quatre euros)", prime: "136 (Cent trente-six euros)" },
  };
  const paquet = PAQUETS[Number(resa.tarif || slot.tarif)] || PAQUETS[1300];
  const remu = paquet.base;
  const prime = paquet.prime;

  const adresseSansRetour = String(resa.adresse || "____________").replace(/\s*\n\s*/g, ", ");
  const enteteLignes = A.entete.split("\n");
  const blocs = [
    { t: "titre", x: "CONTRAT DE TRAVAIL A DUREE DETERMINEE\nA TERME PRECIS" },
    { t: "bande", x: "Entre les soussignés :" },
    { t: "p", x: `**${enteteLignes[0]}**\n` + enteteLignes.slice(1).join("\n"), brut: true },
    { t: "p", x: `(ci-après désignée « le ${A.nomCourt} » ou « l’employeur » ou « l’Association »)` },
    { t: "droite", x: "d'une part," },
    { t: "bande", x: "Et :" },
    // La mention sécurité sociale n'apparaît que si le numéro est connu :
    // le contrat doit partir imprimable, sans blancs (Yohann, 28/12).
    { t: "p", x: `**${P.civLong} ${P.nom}**, né${P.e} le **${neLe}** à **${lieuN}**, de nationalité **${natio}**${resa.secu ? `, inscrit${P.e} à la sécurité sociale sous le numéro **${resa.secu}**` : ""}, demeurant **${adresseSansRetour}**.`, brut: true },
    { t: "p", x: `N° RPPS : ${resa.rpps || "____________"}` },
    { t: "p", x: `(ci-après ${P.designe} « **le Salarié** » ou « **Dr ${P.nom}** » ou « **le Praticien** » )`, brut: true },
    { t: "droite", x: "d'autre part," },
    { t: "p", x: "Ci-après ensemble dénommé(e)s les « Parties »." },
    { t: "p", x: "Il a été convenu et arrêté ce qui suit :" },
    { t: "bande", x: "Il a été convenu ce qui suit :" },

    { t: "h", x: "Préambule" },
    { t: "p", x: `La déclaration préalable à l'embauche de ${P.mNom} a été effectuée à l'Urssaf ${A.urssafDe} auprès de laquelle le Centre de santé Ophtalmo Argenteuil est immatriculé. ${P.ilElle} pourra exercer auprès de cet organisme son droit d'accès et de rectification conformément à la loi n° 78-17 du 6 janvier 1978.` },
    { t: "p", x: "Le présent contrat est conclu en conformité avec les dispositions législatives et réglementaires en vigueur, notamment celles contenues dans le Code du travail, le Code de la Santé publique et le Code de déontologie médicale (figurant aux articles R4127-1 à R 4127-112 du Code de la Santé Publique portant Code de Déontologie Médicale), dont le Praticien reconnait avoir pris connaissance." },
    { t: "p", x: `A titre d'information, la convention collective nationale actuellement applicable au Centre de santé Ophtalmo Argenteuil est la Convention Collective des Cabinets Médicaux (IDCC 1147). La Convention Collective est tenue à la disposition de ${P.mNom} qui peut la consulter dans le bureau de la Direction et en demander la communication.` },
    { t: "p", x: "Les Parties reconnaissent que cette référence ne constitue pas un élément essentiel du contrat de travail." },

    { t: "h", x: "Article 1. Engagement – Objet et durée du contrat" },
    { t: "p", x: remplace
      ? `Le Centre de santé Ophtalmo Argenteuil engage ${P.mNom} à compter du ${dateVac} en qualité d’Ophtalmologue, pour une durée déterminée pour assurer le remplacement temporaire de ${remplace} habituellement employé${eRemp} dans le centre en qualité d’Ophtalmologue Statut Cadre, Positionnement 15, pendant son absence pour congés.`
      : `Le Centre de santé Ophtalmo Argenteuil engage ${P.mNom} à compter du ${dateVac} en qualité d’Ophtalmologue, pour une durée déterminée, pour assurer le remplacement temporaire dans l’attente de l’entrée en service d’un salarié recruté par CDI.` },
    { t: "p", x: dates.length === 1
      ? `**Le présent contrat à durée déterminée est conclu pour une durée d’une journée. Il prend effet le ${dateVac} à 9 heures et se terminera le ${dateVac} au soir.**`
      : `**Le présent contrat à durée déterminée est conclu pour ${enJours} journées de travail, les ${enumDates}. Il prend effet le ${dateVac} à 9 heures et se terminera le ${dateFin} au soir.**`, brut: true },
    { t: "p", x: `${P.mNom}, qui accepte cet engagement, déclare formellement ne faire l'objet d'aucune restriction pouvant affecter la signature du présent contrat et/ou l'accomplissement de ses fonctions au sein du Centre de santé Ophtalmo Argenteuil.` },
    { t: "p", x: `${P.mNom} déclare au jour de la signature des présentes n’être tenu${P.e} à aucune clause de non-concurrence envers son ancien employeur ou ses autres employeurs éventuels.` },
    { t: "p", x: `${P.mNom} s’engage sur la véracité de l’ensemble des documents et renseignements remis lors de son embauche, ayant trait à sa situation propre. ${P.ilElle} est informé${P.e} que ces documents pourront être vérifiés, et ce conformément aux obligations incombant à l’employeur.` },
    { t: "p", x: "Dans l’hypothèse où les documents fournis auraient été falsifiés ou ne seraient plus valables, le Centre de santé Ophtalmo Argenteuil serait forcé d’envisager les mesures qui s’imposent." },
    { t: "p", x: `${P.mNom} s’engage à informer spontanément et immédiatement le Centre de santé Ophtalmo Argenteuil de toute modification postérieure à son engagement qui pourrait intervenir dans son état civil, sa situation familiale, ou son adresse.` },

    { t: "h", x: "Article 2. Fonctions" },
    { t: "p", x: `${P.mNom} est engagé${P.e} en qualité d’Ophtalmologue Statut Cadre, Positionnement 15 selon la Convention Collective applicable${remplace ? `, au poste habituellement occupé par ${remplace}` : ""}.` },
    { t: "p", x: `${P.mNom}, en sa qualité d’Ophtalmologue, recevra tous les patients que le Centre de santé Ophtalmo Argenteuil lui confiera et leur donnera ses soins consciencieux et attentifs, conformément aux dispositions de l’article R.4127-7 du Code de la santé publique.` },
    { t: "p", x: `${P.mNom} exercera ses fonctions dans le respect des procédures en place dans le Centre de santé Ophtalmo Argenteuil et rendra compte de ses fonctions à son supérieur hiérarchique et se conformera à ses instructions et directives administratives, ainsi qu’aux règles établies par la Direction du Centre.` },
    { t: "p", x: `En effet, ${P.mNom} n’est soumis${P.e} à un lien de subordination à l’égard de son employeur, que pour la détermination de ses conditions de travail sur le plan administratif, ${P.f ? "elle" : "il"} exerce donc ses fonctions en toute indépendance professionnelle en tant que praticien.` },

    { t: "h", x: "Article 3. Période d'essai" },
    { t: "p", x: "Le présent contrat n’est pas soumis à une période d’essai." },

    { t: "h", x: "Article 4. Lieu de travail" },
    { t: "p", x: `A titre d’information et sans que cette précision n’ait valeur contractuelle, il est précisé que ${P.mNom} exercera ses fonctions dans le ${A.nomCourt} ${A.lieu}.` },

    { t: "h", x: "Article 5. Durée de travail" },
    { t: "p", x: `${P.mNom} exerce ses fonctions selon une durée journalière de travail de 9 heures, selon les horaires suivants : de 9 heures à 19 heures, avec 1 heure de pause.` },

    { t: "h", x: "Article 6. Rémunération" },
    { t: "p", x: "La rémunération fixée ci-après correspond à la durée du travail fixée à l’article 5 du présent contrat." },
    { t: "p", x: `En contrepartie de l’accomplissement de ses fonctions, ${P.mNom} percevra pour ${dates.length === 1 ? "la" : "chaque"} journée travaillée une rémunération nette de ${remu} congés payés inclus, avant déduction des prélèvements sociaux (et étant précisé qu’un jour de travail équivaut à 9 heures).` },
    { t: "p", x: `Il est précisé qu’à cette rémunération, s’ajoutera, si elle est due conformément aux conditions légales en vigueur, une prime de précarité à hauteur de ${prime} (équivalant à environ 10% de la rémunération nette de base) le cas échéant.` },
    { t: "p", x: `La rémunération de ${P.mNom} est payée en fin de mois.` },
    { t: "p", x: `${P.mNom} se fera rembourser 50 % de son titre de transport sous réserve d’un justificatif selon les dispositifs légaux et conventionnels en vigueur.` },

    { t: "h", x: "Article 7. Absences" },
    { t: "p", x: "En cas d'incapacité de travail résultant de maladie ou d'accident, l'exécution du présent contrat sera suspendue dans les conditions déterminées par les dispositions légales, conventionnelles et réglementaires applicables." },
    { t: "p", x: `${P.mNom} est tenu${P.e} de prévenir immédiatement le Centre de santé Ophtalmo Argenteuil de son absence (initiale ou prolongée) et de lui faire parvenir dans les quarante-huit (48) heures un certificat médical pour justifier son absence et de la prolongation éventuelle de son indisponibilité.` },

    { t: "h", x: "Article 8. Retraite et prévoyance" },
    { t: "p", x: `${P.mNom} bénéficiera des avantages sociaux, consentis au personnel de sa catégorie, notamment en ce qui concerne le régime de retraite complémentaire et de prévoyance.` },
    { t: "li", x: "L’organisme de retraite complémentaire est le suivant : Malakoff AGIRC - ARCCO : 21, Rue Laffitte – 75317 Paris cedex 09" },
    { t: "li", x: `Le régime de prévoyance est le suivant : ${A.prevoyance}` },

    { t: "h", x: "Article 9. Exécution du contrat" },
    { t: "p", x: `${P.mNom} s’engage pendant toute la durée du présent contrat, à observer les prescriptions du Code de la santé publique qu’${P.f ? "elle" : "il"} déclare bien connaître et les règles et usages de la profession médicale, ainsi que le règlement intérieur du Centre de santé Ophtalmo Argenteuil.` },

    { t: "h", x: "Article 10. Loyauté" },
    { t: "p", x: `${P.mNom} s’engage à exercer ses fonctions avec toute la loyauté, la compétence et la diligence requises, dans le respect des lois applicables, des procédures du Centre de santé Ophtalmo Argenteuil, et à agir à tout moment au mieux des intérêts du Centre de santé Ophtalmo Argenteuil.` },
    { t: "p", x: `Ainsi, ${P.mNom} s’engage à ne dénigrer en aucune manière le Centre de santé Ophtalmo Argenteuil, à ne rien faire pouvant nuire à son image et/ou à sa réputation, à la situation financière, économique, commerciale ou administrative du Centre de santé Ophtalmo Argenteuil ou à celle de ses dirigeants ou pouvant lui porter préjudice.` },
    { t: "p", x: `Ces obligations perdureront sans limitation de durée après la cessation des fonctions de ${P.mNom} au sein du Centre de santé Ophtalmo Argenteuil.` },

    { t: "h", x: "Article 11. Moyens mis à disposition du Praticien" },
    { t: "h2", x: "Article 11-A : Equipements" },
    { t: "p", x: "Le Centre met à la disposition du Praticien pour toute la durée du contrat, l’ensemble de ses équipements et de ses installations techniques, qu’il s’engage à entretenir, modifier ou compléter, le cas échéant, de telle sorte qu’à tout moment lesdits équipements et installations techniques satisfassent aux conditions techniques de fonctionnement normatives, ainsi qu’aux impératifs réglementaires concernant la sécurité des malades." },
    { t: "p", x: "Le renouvellement du matériel nécessaire à l’exercice du Praticien et qui appartient à l’établissement, sera assuré en fonction des possibilités de ce dernier, et, dans la mesure du possible, après consultation du Praticien." },
    { t: "h2", x: "Article 11-B : Personnel" },
    { t: "p", x: "Le Centre assure de façon permanente au Praticien le concours d’un personnel quantitativement et qualitativement qualifié conformément aux normes imposées par les conditions techniques d’agrément, que ce personnel soit affecté aux services techniques ou aux services administratifs." },
    { t: "h2", x: "Article 11-C : Secret professionnel" },
    { t: "p", x: "Le Praticien est tenu au secret professionnel prévu par la loi et le Code de Déontologie qui lui est applicable." },
    { t: "p", x: "Le Centre s’engage à prendre toutes les mesures nécessaires pour assurer le respect du secret médical notamment en ce qui concerne l’accès et la configuration des locaux de consultations, le personnel mis à disposition du Praticien ou encore la tenue et la conservation des documents médicaux réglementaires." },
    { t: "p", x: "Parallèlement, le Centre s’oblige à prendre toutes dispositions pour que le courrier adressé personnellement au Praticien ne puisse être décacheté que par lui, ou par toute personne expressément habilitée par lui, et elle-même astreinte au secret médical." },

    { t: "h", x: "Article 12. Obligations du Praticien et indépendance" },
    { t: "h2", x: "Article 12.A : Droits des patients" },
    { t: "p", x: "Il est rappelé qu’en vertu de son statut, le Centre doit garantir l’accès égal à toute personne dont l’état requiert ses services." },
    { t: "p", x: "Par voie de conséquence, le Praticien s’engage à délivrer les consultations ou les actes de sa spécialité sans discrimination aux patients accueillis dans le Centre." },
    { t: "p", x: "En outre, le Praticien doit, dans toutes circonstances, respecter les droits fondamentaux du patient dont, notamment :" },
    { t: "li", x: "le libre choix," },
    { t: "li", x: "le libre consentement," },
    { t: "li", x: "le droit à l’information," },
    { t: "li", x: "le droit à la dignité," },
    { t: "li", x: "le droit à la confidentialité des informations." },
    { t: "h2", x: "Article 12.B : Qualité des soins" },
    { t: "p", x: "Le Praticien s’engage, conformément aux dispositions législatives, réglementaires et déontologiques en vigueur, à pratiquer son art dans le respect des règles de sécurité et eu égard aux données acquises de la science ; il s’oblige pour ce faire à entretenir de manière permanente ses compétences par tout moyen à sa convenance et notamment à participer aux séances de formation organisées par l’entité juridique à laquelle le Centre est affilié." },
    { t: "p", x: "En tout état de cause, le Praticien doit délivrer des soins consciencieux, éclairés et prudents, dans la plus stricte économie compatible avec l’efficacité des soins." },
    { t: "h2", x: "Article 12.C : Collaboration professionnelle" },
    { t: "p", x: "Le Praticien s’engage à collaborer avec les autres médecins et auxiliaires exerçant dans le Centre et/ou au sein de l’entité juridique à laquelle le Centre est affilié, en application des dispositions de l’article R. 4127-5 du Code de santé Publique portant Code de déontologie qui instituent son indépendance professionnelle." },
    { t: "p", x: "D’autre part dans ses rapports avec le personnel mis à sa disposition par le Centre, et en vertu des nouvelles dispositions légales, toute forme de harcèlement avéré du personnel, sanctionné par la loi, constituera une faute susceptible d’entraîner une sanction allant jusqu’au licenciement pour faute grave." },
    { t: "h2", x: "Article 12.D : Responsabilité professionnelle" },
    { t: "p", x: "Le Praticien exerce dans le Centre en toute indépendance technique, notamment en termes de prescriptions et de rythme des consultations pour un patient donné, et sous sa propre responsabilité." },
    { t: "p", x: "Conformément aux dispositions de la loi du 4 Mars 2002, le Centre a souscrit une assurance en ce qui concerne la Responsabilité Civile Professionnelle des Praticiens qu’il emploie." },
    { t: "p", x: "Pour autant, il est conseillé au Praticien de souscrire, à titre personnel, une assurance en responsabilité civile professionnelle. Le Praticien pourra également à tire personnel souscrire une assurance complémentaire en protection juridique pour le couvrir de toute faute éventuelle détachable de son service." },
    { t: "h2", x: "Article 12.E : Documents médicaux et administratifs" },
    { t: "p", x: "Le Praticien s’engage, selon les circonstances :" },
    { t: "li", x: "à tenir sous sa responsabilité les documents médicaux règlementaires imposés au Centre et dont celui-ci est dépositaire et qui relèvent de la compétence et du rôle propres du Praticien, tels que le dossier médical, les prescriptions, etc ;" },
    { t: "li", x: "à remplir ou à fournir au Centre dans des délais compatibles avec les impératifs de ce dernier, tous les imprimés, documents ou informations nécessaires au Centre pour respecter ses obligations envers tous ces créanciers et débiteurs et vis-à-vis des autorités de tutelle. Sont ainsi concernés l’ensemble des données d’activité nécessaires à l’établissement de la facturation et des statistiques d’activité." },
    { t: "p", x: "Pour satisfaire aux obligations immédiatement précitées, le Praticien s’oblige notamment à utiliser de manière exclusive les supports techniques de toute natures employés dans le Centre et qui sont la propriété de ce dernier (dossiers médicaux manuels et/ou informatisés, registres, cahiers, systèmes informatiques, etc)." },
    { t: "p", x: "Ces dispositions ne font pas obstacle à ce que le Praticien constitue en tant que de besoin et en sus, ses propres dossiers ou documents en utilisant des supports qui lui sont personnels." },
    { t: "p", x: "Le Praticien s’engage par ailleurs à apporter son concours actif au Centre pour la mise en place, le traitement et/ou le suivi en son sein :" },
    { t: "li", x: "d’enquêtes médico-administratives diligentées par les autorités de tutelle" },
    { t: "li", x: "de structures et procédures internes de contrôle ou d’amélioration de la qualité, prévues dans les éventuelles procédures de certification ou d’accréditation." },
    { t: "h2", x: "Article 12.F : Fonctionnement de l’établissement" },
    { t: "p", x: "Le Praticien s’engage à respecter l’ensemble des règlements et usages dans le Centre notamment :" },
    { t: "li", x: "les termes des conventions de coopération conclues ou à conclure entre le Centre et différents établissement ou professionnels de santé" },
    { t: "li", x: "les horaires et conditions de travail du personnel du Centre," },
    { t: "li", x: "l’organisation de l’accès aux locaux techniques du Centre." },
    { t: "li", x: "Le règlement intérieur du Centre" },
    { t: "p", x: "Dont il reconnaît avoir été mis au courant à la date de signature du présent contrat." },
    { t: "h2", x: "Article 12.G : Indépendance" },
    { t: "p", x: "Le Praticien exercera son art en toute indépendance." },
    { t: "p", x: "L’Association s'engage notamment à ne faire aucune pression d'aucune sorte sur lui en ce qui concerne les prescriptions d’examens complémentaires, et de traitements." },
    { t: "p", x: "Le Praticien sera néanmoins tenu, en application de l'article 258 du Code de la Sécurité Sociale et, de manière générale, dans le cadre de la législation et de la réglementation en vigueur, d'observer, dans ses prescriptions, la plus stricte économie compatible avec l'efficacité du traitement." },
    { t: "p", x: "Le Praticien ne sera tenu à aucune norme de productivité, de rendement horaire ni à toute autre disposition qui aurait pour conséquence une limitation et/ou l'abandon de son indépendance." },
    { t: "p", x: "Le Praticien s’engage scrupuleusement à respecter :" },
    { t: "li", x: "Les dispositions de la nomenclature générales des actes professionnels et les tarifs fixés par le service conformément à la réglementation en vigueur." },
    { t: "li", x: "Les dispositions des conventions liant le Centre médical social aux organismes d'assurance maladie." },
    { t: "li", x: "A constituer et à tenir à jour pour chaque patient un dossier médical conforme aux dispositions réglementaires." },
    { t: "li", x: "A ne pas dispenser des soins à un nombre de patient incompatible avec la pratique consciencieuse de son art" },

    { t: "h", x: "Article 13. Traitement automatisé des données" },
    { t: "p", x: "Pour satisfaire à ses obligations notamment vis-à-vis de la sécurité sociale, le Centre recourt au traitement automatisé d’informations nominatives." },
    { t: "p", x: "Ce traitement s’effectue dans le cadre des dispositions de la loi relative à l’informatique, aux fichiers et aux libertés." },
    { t: "p", x: "Le droit d’accès à ces traitements automatisé, tant des patients que des tiers ou des Praticiens qui ont contribué à compiler ou à traiter les données, s’exerce dans les conditions définies par les dispositions règlementaires applicables à chaque type de traitement." },

    { t: "h", x: "Article 14. Conseil de l’ordre nationale des Médecins" },
    { t: "p", x: "Le Praticien communiquera un exemplaire du présent contrat établi conformément à l’article L4113-9 du code de la santé publique à son conseil départemental de l'ordre." },
    { t: "p", x: "Il en sera de même pour tout avenant ou modification ultérieurs éventuels." },

    { t: "h", x: "Article 15. Déclarations et engagements divers" },
    { t: "p", x: `${P.mNom} s'engage à se conformer :` },
    { t: "li", x: "aux dispositions légales, réglementaires, conventionnelles et contractuelles ;" },
    { t: "li", x: "aux dispositions prévues par les règlements, politiques et chartes, notamment en ce qui concerne l’hygiène et la sécurité ; Incluant le port obligatoire de la blouse et du badge ;" },
    { t: "li", x: "aux règles générales et permanentes de discipline et de vie en entreprise, en vigueur au sein du Centre de santé Ophtalmo Argenteuil ;" },
    { t: "li", x: "à toutes les instructions et consignes particulières de travail qui lui seront données." },
    { t: "p", x: "Les stipulations du contrat de travail annulent et remplacent de plein droit celles contenues dans tout document, correspondance ou communication écrite ou orale, échangés entre les Parties avant la signature du présent contrat de travail et relatives à l'objet de ce dernier." },
    { t: "p", x: `${P.mNom} reconnaît avoir pris connaissance du présent contrat, en accepte les modalités et s'engage expressément à les respecter.` },

    { t: "h", x: "Article 16. Fin du contrat, renouvellement et rupture" },
    { t: "p", x: `Le présent contrat prendra fin de plein droit et sans formalité à l'échéance de son terme, soit à la date du ${dateFin}.` },
    { t: "p", x: "Chacune des deux Parties se réserve mutuellement le droit de mettre fin au contrat immédiatement en cas de faute grave de l'autre Partie (dans ce cas, sans indemnité) ou de force majeure." },

    { t: "h", x: "Article 17. Indemnités de précarité d’emploi" },
    { t: "p", x: `Au terme de son contrat, ${P.mNom} percevra une indemnité de fin de contrat aux conditions légales en vigueur.` },

    { t: "h", x: "Article 18. Vidéosurveillance" },
    { t: "h2", x: "18.1 Objet du traitement, données et catégorie de personnes concernées" },
    { t: "p", x: `Afin de mieux assurer la sécurité des personnes et des biens, notamment compte tenu de l’activité de l’Association, le Centre de santé Ophtalmo Argenteuil a installé des caméras dans ses locaux, ce dont ${P.mNom} reconnait être parfaitement informé${P.e} par le présent article, conformément aux dispositions de la Loi du 6 janvier 1978 relative à l'informatique, aux fichiers et aux libertés, modifiée par la Loi relative à la protection des personnes physiques à l'égard des traitements de données à caractère personnel du 6 août 2004.` },
    { t: "p", x: "Les salariés de l’Association sont filmés par le dispositif mis en place. Les visiteurs occasionnels des locaux et patients du Centre de santé Ophtalmo Argenteuil sont également susceptibles d’être filmés." },
    { t: "p", x: "Les images enregistrées dans ce dispositif ne sont pas utilisées à des fins de surveillance du personnel ni de contrôle des horaires." },
    { t: "p", x: "Ces images n’ont aucun caractère ni objectif commercial ou publicitaire." },
    { t: "h2", x: "18.2 Visionnage" },
    { t: "p", x: "Les images peuvent être visionnées de manière sécurisée, en cas d’incident, par la Direction du Centre. La Direction du Centre en charge de la maintenance du matériel peut également accéder aux images, à cette seule fin." },
    { t: "p", x: "La base légale du traitement est l’intérêt légitime (cf. article 6.1.f) du Règlement européen sur la protection des données." },
    { t: "h2", x: "18.3 Durée de conservation" },
    { t: "p", x: "Les images sont conservées 1 mois." },
    { t: "p", x: "En cas d’incident lié à la sécurité des personnes et des biens, les images de vidéosurveillance peuvent néanmoins être extraites du dispositif. Elles sont alors conservées sur un autre support le temps du règlement des procédures liées à cet incident et accessibles aux seules personnes habilitées dans ce cadre." },
    { t: "h2", x: "18.4 Droits Informatiques et Libertés" },
    { t: "li", x: `Droit d’accès : ${P.mNom} peut accéder aux données le concernant ou demander leur effacement.` },
    { t: "li", x: `Droit d’opposition et limitation du traitement des données : ${P.mNom} dispose également d'un droit d’opposition et d’un droit à la limitation du traitement de ses données (cf. cnil.fr pour plus d’informations sur vos droits).` },
    { t: "p", x: `Pour exercer ces droits Informatiques et Libertés ou pour toute question sur le traitement de ses données dans ce dispositif, ${P.mNom} peut contacter la Direction du Centre à l’adresse e-mail suivante : ${A.emailRgpd}` },
    { t: "p", x: `Si ${P.mNom} estime, après avoir contacté la Direction du Centre, que ses droits Informatique et Libertés ne sont pas respectés ou que le dispositif vidéo n’est pas conforme aux règles de protection des données, ${P.f ? "elle" : "il"} peut adresser une réclamation en ligne à la CNIL (Commission nationale de l’informatique et des libertés) sur cnil.fr/plaintes.` },

    { t: "h", x: "Article 19. Dispositions finales" },
    { t: "p", x: "Toutes les contestations qui pourraient s’élever entre les Parties sur la validité, l’interprétation, l’exécution ou la résolution de leur présente convention pourront, avant toute action en justice, être soumises à une tentative de conciliation devant le président du conseil départemental de l’ordre conformément aux dispositions de l’article R.4127-56 du code de la santé publique." },
    { t: "p", x: "En cas de désaccord sur l’interprétation, l’exécution ou la résiliation du présent contrat, les parties s’engagent, préalablement à toute action contentieuse, à soumettre leur différend à deux conciliateurs, l’un étant désigné parmi les membres du Conseil de l’Ordre." },
    { t: "p", x: "Ceux-ci s’efforceront de trouver une solution amiable, dans un délai maximum de trois mois à compter de la désignation du premier des conciliateurs." },
    { t: "etoiles", x: "***" },
  ];
  // Gras automatique (calque du modèle Word de l'avocate) : noms du praticien,
  // du remplacé, dates et montants. Les blocs marqués `brut` gèrent déjà leur gras.
  const cibles = [P.mNom, `Dr ${P.nom}`, remplace, ...listeDates, remu, prime].filter(Boolean)
    .sort((a, b) => b.length - a.length);
  return blocs.map((b) => {
    let x = b.x.replaceAll("Centre de santé Ophtalmo Argenteuil", A.nomCourt);
    if (!b.brut) x = avecArticle(x, P.mNom);
    if (!b.brut && (b.t === "p" || b.t === "li"))
      for (const c of cibles) x = x.split(`**${c}**`).join(c).replaceAll(c, `**${c}**`);
    return { ...b, x };
  });
}

// Coupe une ligne en morceaux tenant dans `largeur` points (utilisée aussi
// par chat.mjs pour les attestations).
export function couper(texte, font, taille, largeur) {
  const lignes = [];
  for (const brute of texte.split("\n")) {
    const mots = brute.split(/\s+/).filter(Boolean);
    let ligne = "";
    for (const mot of mots) {
      const essai = ligne ? ligne + " " + mot : mot;
      if (font.widthOfTextAtSize(essai, taille) > largeur && ligne) { lignes.push(ligne); ligne = mot; }
      else ligne = essai;
    }
    lignes.push(ligne);
  }
  return lignes;
}

// ---------- Rendu riche (calque de la mise en page Word de l'avocate) ----------
// Un texte peut contenir des segments **gras**. On le découpe en mots typés,
// on compose des lignes, et on les dessine justifiées (sauf dernière ligne).
function motsTypes(texte) {
  const mots = [];
  for (const seg of texte.split(/(\*\*[^*]+\*\*)/)) {
    if (!seg) continue;
    const gras = seg.startsWith("**");
    let propre = seg.replace(/\*\*/g, "");
    // Une ponctuation qui suit immédiatement un segment gras (« **nom**, »)
    // se rattache au mot précédent au lieu de flotter seule.
    const ponct = !gras && mots.length ? propre.match(/^([,.;:)»]+)/) : null;
    if (ponct) { mots[mots.length - 1].m += ponct[1]; propre = propre.slice(ponct[1].length); }
    for (const m of propre.split(/\s+/)) if (m) mots.push({ m, gras });
  }
  return mots;
}

// Largeur d'un mot SANS crénage : widthOfTextAtSize applique les paires de
// kerning alors que drawText avance glyphe par glyphe — mesurer caractère par
// caractère reproduit exactement l'avance réelle du rendu.
function largeurMot(f, texte, taille) {
  let w = 0;
  for (const c of texte) w += f.widthOfTextAtSize(c, taille);
  return w;
}

function composerLignes(mots, polices, taille, largeur) {
  const esp = polices.normale.widthOfTextAtSize(" ", taille);
  const lignes = []; let ligne = []; let w = 0;
  for (const mot of mots) {
    const f = mot.gras ? polices.grasse : polices.normale;
    const wm = largeurMot(f, mot.m, taille);
    if (ligne.length && w + esp + wm > largeur) { lignes.push({ mots: ligne, w }); ligne = []; w = 0; }
    w += (ligne.length ? esp : 0) + wm;
    ligne.push({ ...mot, wm });
  }
  if (ligne.length) lignes.push({ mots: ligne, w });
  return lignes;
}

export async function genererContratPdf(resa, slot, cfg, tamponBytes, tamponMime) {
  const doc = await PDFDocument.create();
  const police = await doc.embedFont(StandardFonts.TimesRoman);
  const gras = await doc.embedFont(StandardFonts.TimesRomanBold);
  const italique = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const script = await doc.embedFont(StandardFonts.TimesRomanBoldItalic);
  const polices = { normale: police, grasse: gras };
  let tampon = null;
  if (tamponBytes) {
    try {
      tampon = (tamponMime || "").includes("png")
        ? await doc.embedPng(tamponBytes)
        : await doc.embedJpg(tamponBytes);
    } catch { tampon = null; }
  }

  const largeur = PAGE_L - 2 * MARGE;
  const ENCRE = rgb(0.05, 0.05, 0.08);
  let page = doc.addPage([PAGE_L, PAGE_H]);
  let y = PAGE_H - MARGE;
  const nouvellePage = () => { page = doc.addPage([PAGE_L, PAGE_H]); y = PAGE_H - MARGE; };
  const assurer = (h) => { if (y - h < BAS) nouvellePage(); };

  const TAILLE = 10.5, INTER = 13.4;

  // Paragraphe justifié avec runs gras. retrait = indentation gauche.
  const paragraphe = (texte, { taille = TAILLE, retrait = 0, apres = 7, justifie = true, forceGras = false } = {}) => {
    const esp = police.widthOfTextAtSize(" ", taille);
    const segsParLigne = texte.split("\n");
    for (let si = 0; si < segsParLigne.length; si++) {
      const lignes = composerLignes(motsTypes(segsParLigne[si]).map((m) => (forceGras ? { ...m, gras: true } : m)), polices, taille, largeur - retrait);
      for (let i = 0; i < lignes.length; i++) {
        assurer(INTER);
        const l = lignes[i];
        const derniere = i === lignes.length - 1;
        const extra = justifie && !derniere && l.mots.length > 1 ? (largeur - retrait - l.w) / (l.mots.length - 1) : 0;
        let x = MARGE + retrait;
        for (const mot of l.mots) {
          const f = mot.gras ? gras : police;
          page.drawText(mot.m, { x, y: y - taille, size: taille, font: f, color: ENCRE });
          x += mot.wm + esp + extra;
        }
        y -= INTER;
      }
    }
    y -= apres;
  };

  // Ligne alignée à droite, en gras (« d'une part, » / « d'autre part, »).
  const droite = (texte) => {
    assurer(INTER + 14);
    y -= 6;
    const w = gras.widthOfTextAtSize(texte, TAILLE);
    page.drawText(texte, { x: MARGE + largeur - w, y: y - TAILLE, size: TAILLE, font: gras, color: ENCRE });
    y -= INTER + 8;
  };

  // Bandeau gris pleine largeur (« Entre les soussignés : », « Et : », …).
  const bande = (texte) => {
    assurer(26);
    y -= 4;
    page.drawRectangle({ x: MARGE - 2, y: y - TAILLE - 5, width: largeur + 4, height: TAILLE + 8, color: rgb(0.855, 0.855, 0.855) });
    page.drawText(texte, { x: MARGE + 2, y: y - TAILLE, size: TAILLE, font: gras, color: ENCRE });
    y -= INTER + 10;
  };

  // Titre d'article : indenté, « Article N. » gras + intitulé gras souligné.
  const article = (texte, { retrait = 24, taille = TAILLE } = {}) => {
    assurer(70); // le titre reste avec les premières lignes de son texte
    y -= 9;
    const m = texte.match(/^(Article [^ ]+ ?[.:]?)\s+(.*)$/);
    const avantT = m ? m[1] : "";
    const titreT = m ? m[2] : texte;
    let x = MARGE + retrait;
    if (avantT) {
      page.drawText(avantT, { x, y: y - taille, size: taille, font: gras, color: ENCRE });
      x += gras.widthOfTextAtSize(avantT, taille) + 10;
    }
    page.drawText(titreT, { x, y: y - taille, size: taille, font: gras, color: ENCRE });
    const wT = gras.widthOfTextAtSize(titreT, taille);
    page.drawLine({ start: { x, y: y - taille - 1.8 }, end: { x: x + wT, y: y - taille - 1.8 }, thickness: 0.8, color: ENCRE });
    y -= INTER + 7;
  };

  // Sous-article (11-A, 12.B, 18.1…) : gras souligné, aligné à gauche.
  const sousArticle = (texte) => {
    assurer(50);
    y -= 5;
    page.drawText(texte, { x: MARGE, y: y - TAILLE, size: TAILLE, font: gras, color: ENCRE });
    const w = gras.widthOfTextAtSize(texte, TAILLE);
    page.drawLine({ start: { x: MARGE, y: y - TAILLE - 1.8 }, end: { x: MARGE + w, y: y - TAILLE - 1.8 }, thickness: 0.8, color: ENCRE });
    y -= INTER + 5;
  };

  const P = formes(resa);
  const A = ASSOS[slot.centre] || ASSOS.argenteuil;

  for (const b of blocsContrat(resa, slot, cfg)) {
    if (b.t === "titre") {
      for (const l of b.x.split("\n")) {
        const w = gras.widthOfTextAtSize(l, 12.5);
        assurer(20);
        page.drawText(l, { x: (PAGE_L - w) / 2, y: y - 12.5, size: 12.5, font: gras, color: ENCRE });
        y -= 19;
      }
      y -= 10;
    }
    else if (b.t === "bande") bande(b.x);
    else if (b.t === "droite") droite(b.x);
    else if (b.t === "etoiles") {
      assurer(24);
      const w = police.widthOfTextAtSize("***", TAILLE);
      page.drawText("***", { x: (PAGE_L - w) / 2, y: y - TAILLE - 8, size: TAILLE, font: police, color: ENCRE });
      y -= 34;
    }
    else if (b.t === "h") {
      if (/^Article /.test(b.x)) article(b.x);
      else { assurer(24); y -= 8; page.drawText(b.x, { x: MARGE, y: y - 11.5, size: 11.5, font: gras, color: ENCRE }); y -= INTER + 6; }
    }
    else if (b.t === "h2") sousArticle(b.x);
    else if (b.t === "li") {
      // puce ronde + texte justifié en retrait
      assurer(INTER);
      page.drawText("•", { x: MARGE + 14, y: y - TAILLE, size: TAILLE, font: police, color: ENCRE });
      paragraphe(b.x, { retrait: 30, apres: 4 });
    }
    else paragraphe(b.x);
  }

  // ---------- « Fait à … » + tableau de signatures encadré ----------
  assurer(240);
  const dateJour = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  paragraphe(`Fait à **${A.ville}** en trois exemplaires originaux\nLe **${dateJour}**`, { justifie: false, apres: 10 });

  const hTab = 170;
  assurer(hTab + 20);
  const yHaut = y;
  const col2 = PAGE_L / 2;
  page.drawRectangle({ x: MARGE, y: yHaut - hTab, width: largeur, height: hTab, borderColor: ENCRE, borderWidth: 1 });
  // En-têtes centrés par colonne (le nom du centre peut tenir sur 2 lignes)
  const centrerCol = (texte, xDebut, xFin, yTexte, f = gras, taille = TAILLE) => {
    const dispo = xFin - xDebut - 16;
    const lignes = composerLignes(motsTypes(texte).map((m) => ({ ...m, gras: true })), polices, taille, dispo);
    let yy = yTexte;
    for (const l of lignes) {
      let x = xDebut + (xFin - xDebut - l.w) / 2;
      for (const mot of l.mots) {
        page.drawText(mot.m, { x, y: yy, size: taille, font: f, color: ENCRE });
        x += mot.wm + police.widthOfTextAtSize(" ", taille);
      }
      yy -= INTER;
    }
    return yy;
  };
  centrerCol(`Pour le ${A.nomCourt}*`, MARGE, col2, yHaut - 22);
  centrerCol("Pour le Praticien*", col2, PAGE_L - MARGE, yHaut - 22);
  page.drawText(`Date de signature : le ${dateJour}`, { x: MARGE + 12, y: yHaut - 64, size: TAILLE, font: police, color: ENCRE });
  page.drawText("Date de signature :", { x: col2 + 12, y: yHaut - 64, size: TAILLE, font: police, color: ENCRE });
  page.drawText("Signature* :", { x: MARGE + 12, y: yHaut - 110, size: TAILLE, font: police, color: ENCRE });
  page.drawText("Signature* :", { x: col2 + 12, y: yHaut - 110, size: TAILLE, font: police, color: ENCRE });
  if (tampon) {
    // Entre la date de signature et le bas du cadre, sans toucher ni l'un ni l'autre.
    const dims = tampon.scale(Math.min(150 / tampon.width, 70 / tampon.height));
    page.drawImage(tampon, { x: MARGE + 78, y: yHaut - 80 - dims.height, width: dims.width, height: dims.height });
  }
  y = yHaut - hTab - 18;

  // Note en italique sous le tableau (comme le modèle).
  const noteTexte = "*Les signatures seront précédées de la mention manuscrite \"Lu et approuvé\". Chacune des pages autres que la dernière doit être paraphée par chacune des Parties.";
  for (const l of (function dec(t) { const out = []; const ms = t.split(/\s+/); let lg = ""; for (const m of ms) { const e = lg ? lg + " " + m : m; if (italique.widthOfTextAtSize(e, 9.5) > largeur && lg) { out.push(lg); lg = m; } else lg = e; } out.push(lg); return out; })(noteTexte)) {
    assurer(12);
    page.drawText(l, { x: MARGE, y: y - 9.5, size: 9.5, font: italique, color: ENCRE });
    y -= 12.5;
  }

  // ---------- Pied de page : numéro simple + paraphe script à droite ----------
  const pages = doc.getPages();
  pages.forEach((pg, i) => {
    const num = String(i + 1);
    pg.drawText(num, { x: PAGE_L - MARGE - 8 - police.widthOfTextAtSize(num, 9), y: 42, size: 9, font: police, color: ENCRE });
    pg.drawText(A.paraphes, { x: PAGE_L - MARGE - 24, y: 18, size: 16, font: script, color: rgb(0.08, 0.08, 0.15) });
  });

  return doc.save();
}

