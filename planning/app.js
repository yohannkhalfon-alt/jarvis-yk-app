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
})();

// ---------- Espace salariées : « Ma semaine », agenda, message direction, anniversaires ----------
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
function dureeH(h){
  const m = String(h||"").match(/^(\d{1,2})H?(\d{2})?-(\d{1,2})H?(\d{2})?$/i);
  if(!m) return 0;
  return (parseInt(m[3],10)+(m[4]?parseInt(m[4],10)/60:0)) - (parseInt(m[1],10)+(m[2]?parseInt(m[2],10)/60:0));
}
function telechargerIcs(p, d){
  const lignes=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//JARVIS//Planning//FR"];
  for(const iso of d.semaine.jours){
    const h=p.jours[iso]; if(!h) continue;
    const m=String(h).match(/^(\d{1,2})H?(\d{2})?-(\d{1,2})H?(\d{2})?$/i); if(!m) continue;
    const d8=iso.replace(/-/g,"");
    const f=(hh,mn)=>String(hh).padStart(2,"0")+(mn||"00")+"00";
    lignes.push("BEGIN:VEVENT","UID:"+iso+"-"+CENTRE+"@jarvis-yk-app","DTSTART:"+d8+"T"+f(m[1],m[2]),"DTEND:"+d8+"T"+f(m[3],m[4]),"SUMMARY:Travail \u2014 "+CENTRE.toUpperCase(),"END:VEVENT");
  }
  lignes.push("END:VCALENDAR");
  const blob=new Blob([lignes.join("\r\n")],{type:"text/calendar;charset=utf-8"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download="ma-semaine-"+d.semaine.jours[0]+".ics";
  document.body.appendChild(a); a.click(); a.remove();
}
function extras(d){
  for(const id of ["anniv","dirMsg","maSem","choixMoi"]){ const el=document.getElementById(id); if(el) el.remove(); }
  for(const tr of document.querySelectorAll("tr.moi")) tr.classList.remove("moi");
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
  // ---- Ma semaine (salariées : orthos, secrétaires, stagiaires — pas les médecins ni le renfort) ----
  const CLE="planning_moi_"+CENTRE;
  let moi=null; try{ moi=localStorage.getItem(CLE); }catch(e){}
  const eligibles=(d.roles||[]).filter(r=>r.role!=="ophta"&&r.role!=="renfort").flatMap(r=>r.personnes);
  const p = moi ? eligibles.find(x=>x.nom===moi) : null;
  if(p){
    const prn=joliNom(p.nom).split(" ").pop();
    const parts=[]; let tot=0;
    for(const iso of d.semaine.jours){const h=p.jours[iso]; if(h){const x=dJour(iso); parts.push("<b>"+cap(JOURS[x.wd])+" "+String(x.j).padStart(2,"0")+"</b> "+joliH(h)); tot+=dureeH(h);}}
    const z=document.createElement("div"); z.id="maSem";
    z.innerHTML="\uD83D\uDC64 <b>Ta semaine, "+prn+"</b><a class=\"chg\">changer</a><div class=\"js\">"+(parts.join(" \u00B7 ")||"Repos toute la semaine \uD83C\uDF89")+"</div><div class=\"tot\">Total : "+String(Math.round(tot*10)/10).replace(".",",")+" h</div><button class=\"ics\">\uD83D\uDCC5 Ajouter \u00E0 mon agenda</button>";
    ins(z);
    z.querySelector(".chg").onclick=()=>{ try{localStorage.removeItem(CLE);}catch(e){} extras(d); };
    z.querySelector(".ics").onclick=()=>telechargerIcs(p,d);
    const cible=joliNom(p.nom);
    for(const td of document.querySelectorAll("td.nom")) if(td.textContent===cible) td.parentElement.classList.add("moi");
  } else if(eligibles.length){
    const z=document.createElement("div"); z.id="choixMoi";
    z.innerHTML="<b>\uD83D\uDC64 C'est ton planning ?</b><span>Touche ton pr\u00E9nom : ta ligne sera mise en avant et tu verras ta semaine en un coup d'\u0153il (m\u00E9moris\u00E9 sur ton t\u00E9l\u00E9phone).</span><div class=\"chips\"></div>";
    const bac=z.querySelector(".chips");
    for(const q of eligibles){
      const mots=joliNom(q.nom).split(" ");
      const c=document.createElement("span"); c.className="chip"; c.textContent=mots[mots.length-1];
      c.onclick=()=>{ try{localStorage.setItem(CLE,q.nom);}catch(e){} extras(d); };
      bac.appendChild(c);
    }
    ins(z);
  }
  // ---- Message de la direction ----
  const md=MESSAGES_DIRECTION[CENTRE];
  if(md){ const dm=document.createElement("div"); dm.id="dirMsg"; dm.innerHTML="\uD83D\uDCE3 <b>Direction :</b> "+md; ins(dm); }
  // ---- Anniversaire du jour ----
  const fetes=((ANNIVERSAIRES[CENTRE]||{})[today.slice(5)])||[];
  if(fetes.length){ const an=document.createElement("div"); an.id="anniv"; an.innerHTML="\uD83C\uDF82 Joyeux anniversaire <b>"+fetes.join("</b> et <b>")+"</b> ! \uD83C\uDF89 Toute l'\u00E9quipe te souhaite une tr\u00E8s belle journ\u00E9e"; ins(an); }
}
