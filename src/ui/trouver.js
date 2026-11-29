// Recherche de lieu depuis l'écran principal (IGN) : « on me parle d'une rando près de Chamonix »
import { AREA, R, map } from "../carte/carte.js";
import { setFollow } from "../gps/gps.js";
import { getJSON } from "../meteo/calques.js";
import { setMode } from "../rando/rando.js";
import { meteoHere } from "../carte/point.js";
import { closeSheets, markTmp } from "./panneaux.js";
import { $, store } from "../utils.js";

const ICON=[[/commune|administratif/,"🏘️"],[/sommet|pic|col|crête|détail orographique/,"⛰️"],[/lac|plan d'eau|étang|cours d'eau|hydro/,"💧"],[/refuge|abri|chalet/,"🛖"],[/port|mouillage|cale/,"⚓"],[/glacier/,"🧊"],[/gare|arrêt|parking|transport/,"🚡"],[/forêt|bois/,"🌲"],[/plage|cap|île|pointe/,"🏖️"]];
const iconOf=c=>{ for(const [r,i] of ICON) if(r.test(c)) return i; return "📍"; };
const dep=pc=>!pc?"":(pc.startsWith("97")?pc.slice(0,3):pc.slice(0,2));
const zoomOf=it=>it.kind==="commune"?13:it.kind==="adresse"?17:15;
let qT=null, seq=0, items=[];

async function search(q){
  const n=++seq, el=$("fRes"); el.innerHTML='<p class="fnote">Recherche…</p>';
  const u=(x)=>`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}${x}`;
  const [a,b]=await Promise.all([getJSON(u("&index=poi&limit=10")).catch(()=>null), getJSON(u("&limit=5")).catch(()=>null)]);
  if(n!==seq) return;
  if(!a&&!b){ el.innerHTML='<p class="fnote">Recherche indisponible (pas de réseau ?)</p>'; return; }
  const out=[], seen=new Set(), town={};
  // centre du village (base adresse) plutôt que centre géométrique de la commune
  ((b&&b.features)||[]).forEach(f=>{ if(f.properties.type==="municipality") town[(f.properties.name||"").toLowerCase()]=f.geometry.coordinates; });
  const add=it=>{ const k=(it.name+"|"+it.place).toLowerCase(); if(seen.has(k)) return; seen.add(k); out.push(it); };
  ((a&&a.features)||[]).forEach(f=>{ const p=f.properties, cats=[].concat(p.category||[]), c=cats.join(" "), pc=[].concat(p.postcode||[])[0]||"";
    const isCom=/commune/.test(c)&&/administratif/.test(c), city=[].concat(p.city||[])[0]||"";
    add({name:[].concat(p.name||p.toponym||"")[0], kind:isCom?"commune":"poi", what:isCom?"Commune":(cats[0]||"").replace(/^./,m=>m.toUpperCase()),
         place:[isCom?"":city, dep(pc)&&"("+dep(pc)+")"].filter(Boolean).join(" "), icon:iconOf(c), c:(isCom&&town[String([].concat(p.name||"")[0]).toLowerCase()])||f.geometry.coordinates}); });
  ((b&&b.features)||[]).forEach(f=>{ const p=f.properties; if(p.type==="municipality") return;
    add({name:p.name||p.label, kind:"adresse", what:p.type==="street"||p.type==="housenumber"?"Adresse":"Lieu-dit", place:[p.city, dep(p.postcode)&&"("+dep(p.postcode)+")"].filter(Boolean).join(" "), icon:p.type==="locality"?"📍":"🏠", c:f.geometry.coordinates}); });
  const rank=it=>it.kind==="commune"?0:it.kind==="poi"?1:2;
  items=out.filter(x=>x.name).map((x,i)=>({...x,i})).sort((x,y)=>rank(x)-rank(y)||x.i-y.i).slice(0,12);
  render(items, false);
}
function render(list, recent){
  const el=$("fRes"); el.innerHTML="";
  if(recent&&list.length){ const h=document.createElement("p"); h.className="fnote"; h.textContent="Recherches récentes"; el.append(h); }
  if(!recent&&!list.length){ el.innerHTML='<p class="fnote">Aucun lieu trouvé. Essayez un autre nom (commune, sommet, lac…)</p>'; return; }
  list.forEach(it=>{ const b=document.createElement("button"); b.className="frow";
    b.innerHTML='<span class="fi"></span><span class="ft"><b></b><small></small></span>';
    b.querySelector(".fi").textContent=it.icon; b.querySelector("b").textContent=it.name; b.querySelector("small").textContent=[it.what,it.place].filter(Boolean).join(" · ");
    b.onclick=()=>go(it); el.append(b); });
}
// En mode Mer, un lieu à l'intérieur des terres (sommet, lac, village de montagne…) s'affiche sur la carte IGN Rando
const SEA=/port|plage|cap|île|ile|pointe|phare|baie|anse|mouillage|cale|digue|marin|littoral|presqu/i;
async function switchIfInland(it, ll){
  if(SEA.test(it.what+" "+it.name)) return;
  if(!AREA().contains(ll) || /⛰️|💧|🛖|🧊|🌲/.test(it.icon)) return setMode("rando",true);
  try{ const j=await Promise.race([getJSON(`https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${ll.lng.toFixed(5)}&lat=${ll.lat.toFixed(5)}&resource=ign_rge_alti_wld&zonly=true`), new Promise((_,r)=>setTimeout(r,2500))]);
    const z=j&&j.elevations&&j.elevations[0]; if(z>40 && !R()) setMode("rando",true); }catch(e){}
}
function go(it){
  const ll=L.latLng(it.c[1],it.c[0]);
  store.set("recentPlaces",[it,...store.get("recentPlaces",[]).filter(x=>x.name!==it.name||x.place!==it.place)].slice(0,6));
  closeFind(); closeSheets();
  setFollow(false);
  if(!R()) switchIfInland(it, ll); map.setView(ll, Math.max(zoomOf(it), it.kind==="commune"?0:map.getZoom())); markTmp(ll);
  const box=document.createElement("div"); box.className="fpop";
  box.innerHTML='<b></b><small></small><button>☁ Météo ici</button>';
  box.querySelector("b").textContent=it.name; box.querySelector("small").textContent=[it.what,it.place].filter(Boolean).join(" · ");
  box.querySelector("button").onclick=()=>{ map.closePopup(); meteoHere(ll, it.name); };
  L.popup({offset:[0,-6],autoPan:true,closeButton:true}).setLatLng(ll).setContent(box).openOn(map);
}
export function openFind(){ $("find").hidden=false; document.body.classList.add("finding"); $("fq").value=""; $("fqClr").hidden=true; render(store.get("recentPlaces",[]), true); setTimeout(()=>$("fq").focus(),60); }
function closeFind(){ $("find").hidden=true; document.body.classList.remove("finding"); $("fq").blur(); }
export function initTrouver(){
  $("bFind").onclick=openFind; $("findX").onclick=closeFind;
  $("fqClr").onclick=()=>{ $("fq").value=""; $("fqClr").hidden=true; render(store.get("recentPlaces",[]),true); $("fq").focus(); };
  $("fq").addEventListener("input",()=>{ clearTimeout(qT); const q=$("fq").value.trim(); $("fqClr").hidden=!q;
    if(q.length<2){ seq++; render(store.get("recentPlaces",[]),true); return; } qT=setTimeout(()=>search(q),300); });
  $("fq").addEventListener("keydown",e=>{ if(e.key==="Enter"){ clearTimeout(qT); const q=$("fq").value.trim(); if(items.length&&!$("fRes").querySelector(".fnote")) go(items[0]); else if(q.length>=2) search(q); } if(e.key==="Escape") closeFind(); });
}
