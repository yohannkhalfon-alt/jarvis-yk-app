// Planning employés — une page par centre, épinglée dans le groupe WhatsApp.
// Lit la vue "equipe" de /api/majvac (grilles Excel Dropbox, mise en cache
// 10 min côté serveur). Navigation semaine par semaine.
const CENTRE = document.body.dataset.centre;
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const JOURS = ["dim","lun","mar","mer","jeu","ven","sam"];
const JOURS_LONG = ["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];
const auj = () => new Date(new Date().toLocaleString("en-US",{timeZone:"Europe/Paris"})).toLocaleDateString("fr-CA");
let ancre = auj();
// Semaine transmise par une autre page centre (?s=AAAA-MM-JJ) : on arrive
// directement sur la même semaine au lieu de repartir d'aujourd'hui.
const semUrl = new URLSearchParams(location.search).get("s");
if (semUrl && /^\d{4}-\d{2}-\d{2}$/.test(semUrl)) ancre = semUrl;

// Maison en haut à gauche : retour à l'écran principal (façade /vac/).
(function(){
  const header = document.querySelector("header");
  if(!header || document.getElementById("home")) return;
  const a = document.createElement("a");
  a.id = "home"; a.href = "/vac/"; a.setAttribute("aria-label","Accueil");
  a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/></svg>';
  header.insertBefore(a, header.firstChild);
})();

// Barre des centres : depuis n'importe quel planning, basculer vers un autre
// centre en restant sur la semaine affichée.
const CENTRES_NAV = { argenteuil:"Argenteuil", annecy:"Annecy", tremblay:"Tremblay", sartrouville:"Sartrouville", antony:"Antony" };
function majNavCentres(){
  let nav = document.getElementById("nav-centres");
  if(!nav){
    nav = document.createElement("nav"); nav.id = "nav-centres";
    const sem = document.querySelector(".sem");
    sem.parentNode.insertBefore(nav, sem);
  }
  nav.innerHTML = Object.entries(CENTRES_NAV).map(([id,l]) =>
    id === CENTRE ? `<span class="nc on">${l}</span>` : `<a class="nc" href="${id}.html?s=${ancre}">${l}</a>`
  ).join("");
}

// Orthographes à corriger à l'affichage (les grilles Excel ont parfois des
// coquilles qu'on ne peut pas éditer d'ici) : ABDELATIF → ABDELLATIF (Antony).
const CORRECTIONS = [[/\bABDELATIF\b/i, "ABDELLATIF"], [/\bCHERMERZELIN\b/i, "CHEMERZELIN"]];
const corrige = b => CORRECTIONS.reduce((x,[re,ok]) => x.replace(re, ok), b);
const joliNom = b => corrige(b).replace(/^dr\.?\s+/i,"").trim().toLowerCase().replace(/(^|[\s-])([a-zà-ÿ])/g,(m,s,c)=>s+c.toUpperCase());
function joliH(h){
  if(!h) return null;
  const m = h.match(/^(\d{1,2})H?(\d{2})?-(\d{1,2})H?(\d{2})?$/i);
  if(!m) return h;
  const f=(hh,mn)=>parseInt(hh,10)+"h"+(mn&&mn!=="00"?mn:"");
  return f(m[1],m[2])+"-"+f(m[3],m[4]);
}
// Horaire "spécial" = fin avant 19h (ex. 18h30) ou demi-journée → en orange.
const special = h => { const m=(h||"").match(/-(\d{1,2})H?(\d{2})?$/i); return m && (parseInt(m[1],10)<19); };
const decale = (iso,n) => { const d=new Date(iso+"T12:00:00Z"); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const dJour = iso => { const d=new Date(iso+"T12:00:00Z"); return {wd:d.getUTCDay(), j:d.getUTCDate(), m:d.getUTCMonth()}; };

async function lireSemaine(a){
  const r = await fetch(`../api/majvac?centre=${CENTRE}&vue=equipe&semaine=${a}`);
  return r.json();
}
function titreSemaine(jours){
  const d1=dJour(jours[0]), d2=dJour(jours[5]);
  return "Semaine du "+d1.j+(d1.m!==d2.m?" "+MOIS[d1.m]:"")+" au "+d2.j+" "+MOIS[d2.m];
}
function rendre(d){
  document.getElementById("titre-sem").textContent = titreSemaine(d.semaine.jours);
  const zone = document.getElementById("zone");
  const today = auj();
  const blocs = (d.roles||[]).filter(r=>r.personnes.length).map(r=>{
    const tetes = d.semaine.jours.map(iso=>{const x=dJour(iso);return `<th${iso===today?' class="auj"':''}>${JOURS[x.wd].charAt(0).toUpperCase()+JOURS[x.wd].slice(1)} ${String(x.j).padStart(2,"0")}</th>`;}).join("");
    const lignes = r.personnes.map(p=>{
      const cells = d.semaine.jours.map(iso=>{
        const h = joliH(p.jours[iso]);
        const cls = [iso===today?"auj":"", h?(special(p.jours[iso])?"hspec":""):"off"].filter(Boolean).join(" ");
        return `<td${cls?` class="${cls}"`:""}>${h||"—"}</td>`;
      }).join("");
      let nom = (r.role==="ophta"?"Dr ":"")+joliNom(p.nom);
      if(r.role==="renfort" && /arous/i.test(p.nom)) nom = "Raph";
      return `<tr><td class="nom${r.role==="renfort"?" rouge":""}">${nom}</td>${cells}</tr>`;
    }).join("");
    return `<div class="bloc${r.role==="renfort"?" renfort":""}"><div class="btitre">${r.label.toUpperCase()}</div><div class="scroll"><table><tr><th></th>${tetes}</tr>${lignes}</table></div></div>`;
  }).join("");
  zone.innerHTML = blocs || '<div class="etat">Planning de cette semaine pas encore disponible.</div>';
}
function rendreDemain(d, demainIso){
  const el = document.getElementById("demain");
  if(!d || !d.semaine.jours.includes(demainIso)){ el.style.display="none"; return; }
  const x = dJour(demainIso);
  const gens = [];
  for(const r of d.roles||[]) for(const p of r.personnes){
    const h = p.jours[demainIso];
    if(h) gens.push((r.role==="ophta"?"Dr ":"")+joliNom(p.nom)+" "+joliH(h));
  }
  if(!gens.length){ el.style.display="none"; return; }
  el.style.display="";
  el.innerHTML = "🔔 <b>Demain "+JOURS_LONG[x.wd]+" "+x.j+" "+MOIS[x.m]+" :</b> "+gens.join(" · ");
}
async function charger(){
  majNavCentres();
  const zone = document.getElementById("zone");
  zone.innerHTML = '<div class="etat"><span class="spin"></span> Lecture du planning…</div>';
  try{
    const d = await lireSemaine(ancre);
    if(d.error) throw new Error(d.error);
    rendre(d);
    try{ extras(d); }catch(e){ console.error(e); }
    // Bandeau "demain" : uniquement sur la semaine en cours (dimanche → lundi suivant).
    let demainIso = decale(auj(),1);
    if(dJour(demainIso).wd===0) demainIso = decale(demainIso,1);
    if(ancre===auj()){
      if(d.semaine.jours.includes(demainIso)) rendreDemain(d, demainIso);
      else lireSemaine(demainIso).then(d2=>rendreDemain(d2.error?null:d2, demainIso)).catch(()=>rendreDemain(null,demainIso));
    } else document.getElementById("demain").style.display="none";
  }catch(e){
    zone.innerHTML = '<div class="etat">Impossible de lire le planning pour le moment.<br>Réessaie dans une minute.<br><span style="font-size:11px">'+String(e.message||e)+'</span></div>';
  }
}
document.getElementById("prec").onclick = ()=>{ ancre = decale(ancre,-7); charger(); };
document.getElementById("suiv").onclick = ()=>{ ancre = decale(ancre,7); charger(); };
charger();

// ---- Thème de Noël : bandeau défilant + flocons (du 1er décembre au 4 janvier) ----
// Message par défaut pour tous les centres ; surcharger un centre dans NOEL_PAR_CENTRE.
const NOEL_MESSAGE = "🎄 Toute la direction vous souhaite de très belles fêtes ✨ Joyeuses fêtes à toute l'équipe ❄";
const NOEL_PAR_CENTRE = { tremblay: "🎄 Au secrétariat, vos blouses svp ! ❄ Toute la direction vous souhaite de très belles fêtes ✨" };
const TRAINEAU_SVG = `<svg viewBox="0 0 650 175" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="caisse" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#D93B32"/><stop offset="1" stop-color="#A31F1F"/>
    </linearGradient>
  </defs>
  <!-- ======== RENNE (x3) ======== -->
  <g class="renne r1" transform="translate(10,38)">
    <g class="trot">
      <rect class="patte pA" x="30" y="62" width="5.5" height="28" rx="2.7" fill="#6B3F1D"/>
      <rect class="patte pB" x="64" y="62" width="5.5" height="28" rx="2.7" fill="#6B3F1D"/>
      <ellipse cx="48" cy="54" rx="31" ry="16" fill="#8B5A2B"/>
      <ellipse cx="52" cy="61" rx="18" ry="7" fill="#A9743E" opacity=".75"/>
      <path d="M77,46 q9,-7 7,2 q-2,7 -9,5" fill="#8B5A2B"/>
      <path d="M24,46 Q16,38 13,26 L30,30 Q31,44 36,50 Z" fill="#8B5A2B"/>
      <circle cx="15" cy="24" r="10" fill="#8B5A2B"/>
      <ellipse cx="4" cy="28" rx="7" ry="5" fill="#A9743E"/>
      <circle class="nez" cx="-2" cy="27" r="3.6" fill="#FF3B30"/>
      <circle cx="13" cy="20" r="1.8" fill="#241508"/>
      <path d="M21,16 q7,-3 9,3 q-5,4 -9,1 Z" fill="#7A4A22"/>
      <path d="M12,15 C10,7 4,5 2,0 M9,9 L3,8 M12,11 C16,4 22,4 25,0 M15,7 L21,5" stroke="#E8D9B0" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <rect class="patte pC" x="21" y="62" width="5.5" height="28" rx="2.7" fill="#7A4A22"/>
      <rect class="patte pD" x="55" y="62" width="5.5" height="28" rx="2.7" fill="#7A4A22"/>
      <path d="M22,38 q7,9 14,11" stroke="#C62828" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="33" cy="48" r="2.8" fill="#F2C94C"/>
    </g>
  </g>
  <g class="renne r2" transform="translate(128,34)">
    <g class="trot">
      <rect class="patte pA" x="30" y="62" width="5.5" height="28" rx="2.7" fill="#6B3F1D"/>
      <rect class="patte pB" x="64" y="62" width="5.5" height="28" rx="2.7" fill="#6B3F1D"/>
      <ellipse cx="48" cy="54" rx="31" ry="16" fill="#926130"/>
      <ellipse cx="52" cy="61" rx="18" ry="7" fill="#B07A42" opacity=".75"/>
      <path d="M77,46 q9,-7 7,2 q-2,7 -9,5" fill="#926130"/>
      <path d="M24,46 Q16,38 13,26 L30,30 Q31,44 36,50 Z" fill="#926130"/>
      <circle cx="15" cy="24" r="10" fill="#926130"/>
      <ellipse cx="4" cy="28" rx="7" ry="5" fill="#B07A42"/>
      <circle cx="-1" cy="27" r="3" fill="#4A2E14"/>
      <circle cx="13" cy="20" r="1.8" fill="#241508"/>
      <path d="M21,16 q7,-3 9,3 q-5,4 -9,1 Z" fill="#7A4A22"/>
      <path d="M12,15 C10,7 4,5 2,0 M9,9 L3,8 M12,11 C16,4 22,4 25,0 M15,7 L21,5" stroke="#E8D9B0" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <rect class="patte pC" x="21" y="62" width="5.5" height="28" rx="2.7" fill="#7A4A22"/>
      <rect class="patte pD" x="55" y="62" width="5.5" height="28" rx="2.7" fill="#7A4A22"/>
      <path d="M22,38 q7,9 14,11" stroke="#C62828" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="33" cy="48" r="2.8" fill="#F2C94C"/>
    </g>
  </g>
  <g class="renne r3" transform="translate(246,38)">
    <g class="trot">
      <rect class="patte pA" x="30" y="62" width="5.5" height="28" rx="2.7" fill="#6B3F1D"/>
      <rect class="patte pB" x="64" y="62" width="5.5" height="28" rx="2.7" fill="#6B3F1D"/>
      <ellipse cx="48" cy="54" rx="31" ry="16" fill="#8B5A2B"/>
      <ellipse cx="52" cy="61" rx="18" ry="7" fill="#A9743E" opacity=".75"/>
      <path d="M77,46 q9,-7 7,2 q-2,7 -9,5" fill="#8B5A2B"/>
      <path d="M24,46 Q16,38 13,26 L30,30 Q31,44 36,50 Z" fill="#8B5A2B"/>
      <circle cx="15" cy="24" r="10" fill="#8B5A2B"/>
      <ellipse cx="4" cy="28" rx="7" ry="5" fill="#A9743E"/>
      <circle cx="-1" cy="27" r="3" fill="#4A2E14"/>
      <circle cx="13" cy="20" r="1.8" fill="#241508"/>
      <path d="M21,16 q7,-3 9,3 q-5,4 -9,1 Z" fill="#7A4A22"/>
      <path d="M12,15 C10,7 4,5 2,0 M9,9 L3,8 M12,11 C16,4 22,4 25,0 M15,7 L21,5" stroke="#E8D9B0" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <rect class="patte pC" x="21" y="62" width="5.5" height="28" rx="2.7" fill="#7A4A22"/>
      <rect class="patte pD" x="55" y="62" width="5.5" height="28" rx="2.7" fill="#7A4A22"/>
      <path d="M22,38 q7,9 14,11" stroke="#C62828" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="33" cy="48" r="2.8" fill="#F2C94C"/>
    </g>
  </g>
  <!-- rênes -->
  <path d="M44,86 C 90,70 150,88 172,82 C 208,74 268,88 290,82 C 330,72 372,88 408,96" stroke="#8E2B23" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".9"/>
  <!-- ======== TRAÎNEAU ======== -->
  <g transform="translate(386,28)">
    <path d="M-16,86 Q-28,72 -12,66 L-9,71 Q-20,74 -12,80 L158,80 Q176,78 182,60" fill="none" stroke="#F2C94C" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M-2,70 L-2,76 M60,70 L60,80 M130,70 L130,80" stroke="#F2C94C" stroke-width="3.5"/>
    <path d="M-4,70 Q-12,38 22,36 L138,36 Q154,36 158,20 L166,23 Q164,46 144,50 L142,70 Z" fill="url(#caisse)" stroke="#7E1515" stroke-width="1.5"/>
    <path d="M-2,54 L141,54" stroke="#F2C94C" stroke-width="2.6"/>
    <!-- hotte -->
    <path d="M96,38 Q90,4 118,6 Q148,8 138,38 Z" fill="#C89158" stroke="#9A6B38" stroke-width="1.5"/>
    <rect x="103" y="10" width="12" height="12" rx="2" fill="#2E7D52" transform="rotate(-14 109 16)"/>
    <rect x="119" y="7" width="10" height="10" rx="2" fill="#3F6FB5" transform="rotate(16 124 12)"/>
    <!-- Père Noël -->
    <g transform="translate(34,6)">
      <path d="M2,32 Q2,12 18,12 Q34,12 34,32 Z" fill="#D93B32"/>
      <rect x="2" y="26" width="32" height="5.5" rx="2" fill="#3A2A1A"/>
      <rect x="15" y="25.5" width="7" height="6.5" rx="1.5" fill="#F2C94C"/>
      <circle cx="18" cy="4" r="8.5" fill="#F4C9A3"/>
      <path d="M9.5,6 Q11,20 18,20 Q25,20 26.5,6 Q22,11 18,10 Q14,11 9.5,6 Z" fill="#FFF"/>
      <path d="M12,12.5 q6,4 12,0 q-6,2 -12,0Z" fill="#E8B88E"/>
      <path d="M9,1 Q11,-10 24,-7 L28,-1 Z" fill="#D93B32"/>
      <rect x="7.5" y="-2" width="21" height="4.5" rx="2.2" fill="#FFF"/>
      <circle cx="27" cy="-7" r="3.2" fill="#FFF"/>
      <g transform="translate(4,18)"><g class="bras">
        <rect x="-15" y="-3" width="17" height="6.5" rx="3.2" fill="#D93B32"/>
        <circle cx="-16" cy="0" r="4" fill="#2E7D52"/>
      </g></g>
    </g>
  </g>
  <!-- trainée d'étoiles -->
  <g fill="#FFE9A8">
    <path class="tw"     transform="translate(584,60)"  d="M0,-5.5 L1.3,-1.3 L5.5,0 L1.3,1.3 L0,5.5 L-1.3,1.3 L-5.5,0 L-1.3,-1.3 Z"/>
    <path class="tw tw2" transform="translate(612,86)"  d="M0,-4 L1,-1 L4,0 L1,1 L0,4 L-1,1 L-4,0 L-1,-1 Z"/>
    <path class="tw tw3" transform="translate(600,116)" d="M0,-4.6 L1.1,-1.1 L4.6,0 L1.1,1.1 L0,4.6 L-1.1,1.1 L-4.6,0 L-1.1,-1.1 Z"/>
    <circle class="tw tw4" cx="632" cy="70" r="2.2"/>
    <circle class="tw tw5" cx="622" cy="104" r="1.8"/>
    <circle class="tw tw6" cx="640" cy="92" r="1.5"/>
  </g>
  <!-- cadeau qui tombe -->
  <g class="cadeau">
    <rect x="-7" y="-7" width="14" height="14" rx="2.5" fill="#2E7D52"/>
    <path d="M-7,0 L7,0 M0,-7 L0,7" stroke="#F2C94C" stroke-width="2.4"/>
    <circle cx="0" cy="-7" r="2.2" fill="#F2C94C"/>
  </g>
</svg>`;
(function noel(){
  const p = new Date(new Date().toLocaleString("en-US",{timeZone:"Europe/Paris"}));
  const m = p.getMonth(), j = p.getDate();
  if(!(m===11 || (m===0 && j<=4))) return; // décembre → 4 janvier
  // Bandeau défilant de droite à gauche
  const msg = NOEL_PAR_CENTRE[CENTRE] || NOEL_MESSAGE;
  const bande = document.createElement("div");
  bande.id = "noelBande";
  const span = document.createElement("span");
  span.className = "defile";
  span.textContent = msg + "\u2003\u2003\u2756\u2003\u2003" + msg + "\u2003\u2003\u2756\u2003\u2003";
  bande.appendChild(span);
  const sem = document.querySelector(".sem");
  sem.parentNode.insertBefore(bande, sem.nextSibling);
  // Flocons (légers, aléatoires)
  if(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const N = 16, syms = ["\u2744","\u2745","\u2746","\u2022"];
  for(let i=0;i<N;i++){
    const f = document.createElement("span");
    f.className = "flocon";
    f.textContent = syms[i % syms.length];
    const taille = 8 + Math.random()*10;
    f.style.left = (Math.random()*100) + "vw";
    f.style.fontSize = taille.toFixed(0) + "px";
    f.style.opacity = (0.35 + Math.random()*0.5).toFixed(2);
    f.style.setProperty("--derive", ((Math.random()*80-40).toFixed(0)) + "px");
    f.style.animationDuration = (7 + Math.random()*9).toFixed(1) + "s";
    f.style.animationDelay = (-Math.random()*16).toFixed(1) + "s";
    document.body.appendChild(f);
  }
  // Traîneau du Père Noël — éphémère : visible jusqu'au 26/12 à 17H (demande Yohann du 24/12).
  if(p < new Date("2026-12-26T17:00:00")){
    const t = document.createElement("div");
    t.id = "traineau";
    t.innerHTML = '<span class="bob">' + TRAINEAU_SVG + "</span>";
    document.body.appendChild(t);
    const hauteur = () => { t.style.top = (4 + Math.random()*60).toFixed(0) + "vh"; };
    hauteur();
    t.addEventListener("animationiteration", e => { if(e.animationName === "traineauVol") hauteur(); });
  }
})();

// ---------- Espace salariées : message direction, anniversaires ----------
// Message affiché en haut de la page du centre (géré par Yohann via Claude ; vide = pas de bandeau).
const MESSAGES_DIRECTION = {};
// Anniversaires par centre : { "MM-JJ": ["Prénom", ...] } — jour/mois seulement, jamais l'année.
const ANNIVERSAIRES = {
  argenteuil: { "01-02":["Flavie"], "02-05":["Shirel"], "06-18":["Ilian"], "07-01":["Naïm"], "07-11":["Amandine"], "07-17":["Thérèse"], "09-12":["Prescillia"], "11-21":["Angélique"], "12-26":["Manel"] },
  tremblay: { "02-12":["Hannah","Salima"], "03-04":["Marc"], "06-01":["Priya"], "06-19":["Vanaja"], "06-27":["Basma"], "07-20":["Sarah"], "07-23":["Myriam"], "08-17":["Faïza"], "10-19":["Asma"], "11-24":["Léana"], "12-03":["Maïssa"] },
  sartrouville: { "01-02":["Flavie"], "01-18":["Kaouthar"], "02-18":["Raphaël"], "02-27":["Saadia"], "03-14":["Sirine"], "05-29":["Lycia"], "06-02":["Mounia"], "06-22":["Karine"], "07-23":["Salma"], "09-12":["Leïla"], "11-07":["Sarra"], "12-08":["Amele"] },
  antony: { "03-14":["Dianaba"], "03-25":["Benamar"], "04-07":["Ghislaine"], "04-08":["Stéphanie"], "05-09":["Anissa"], "05-20":["Caroline"], "06-21":["Kamila"], "07-02":["Baptiste"], "07-15":["Gaëlle"], "08-06":["Delphine"], "09-19":["Célia"], "10-13":["Haydée"], "11-12":["Clément"], "11-27":["Kenza"], "12-10":["Léna"] },
  annecy: { "02-04":["Pauline"], "02-19":["Alyson"], "02-20":["Isabelle"], "06-03":["Clotilde"], "07-15":["Amandine"], "08-05":["Célia"], "08-15":["Raphaël"], "08-16":["Awatif"], "09-01":["Elena"], "09-27":["Wendy"], "12-02":["Ambre"], "12-04":["Inès"], "12-21":["Lucie"] },
};
function extras(d){
  for(const id of ["anniv","dirMsg"]){ const el=document.getElementById(id); if(el) el.remove(); }
  const sem = document.querySelector(".sem");
  const ins = el => sem.parentNode.insertBefore(el, sem.nextSibling);
  const today = auj();
  const cap = s => s.charAt(0).toUpperCase()+s.slice(1);
  // ---- Aujourd'hui au centre (si la semaine affichée contient le jour) ----
  if(d.semaine.jours.includes(today)){
    const old=document.getElementById("aujBande"); if(old) old.remove();
    const gens=[]; for(const r of d.roles||[]) for(const p of r.personnes){const h=p.jours[today]; if(h) gens.push((r.role==="ophta"?"Dr ":"")+joliNom(p.nom)+" "+joliH(h));}
    if(gens.length){ const ab=document.createElement("div"); ab.id="aujBande"; ab.innerHTML="\u2600\uFE0F <b>Aujourd'hui au centre :</b> "+gens.join(" \u00B7 "); ins(ab); }
  }
  // ---- Message de la direction ----
  const md=MESSAGES_DIRECTION[CENTRE];
  if(md){ const dm=document.createElement("div"); dm.id="dirMsg"; dm.innerHTML="\uD83D\uDCE3 <b>Direction :</b> "+md; ins(dm); }
  // ---- Anniversaire du jour ----
  const fetes=((ANNIVERSAIRES[CENTRE]||{})[today.slice(5)])||[];
  if(fetes.length){ const an=document.createElement("div"); an.id="anniv"; an.innerHTML="\uD83C\uDF82 Joyeux anniversaire <b>"+fetes.join("</b> et <b>")+"</b> ! \uD83C\uDF89 Toute l'\u00E9quipe te souhaite une tr\u00E8s belle journ\u00E9e"; ins(an); }
}
