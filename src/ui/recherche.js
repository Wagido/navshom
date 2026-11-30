// Recherche de lieux (IGN)
import { AREA, MODE, R, map } from "../carte/carte.js";
import { setFollow } from "../gps/gps.js";
import { getJSON } from "../meteo/calques.js";
import { setMode } from "../rando/rando.js";
import { renderRec } from "../rando/traces.js";
import { closeSheets, markTmp } from "./panneaux.js";
import { $ } from "../utils.js";

/* ---- Recherche de lieux (IGN) ---- */
let qT=null, seq=0;
const dep=pc=>!pc?"":(String(pc).startsWith("97")?String(pc).slice(0,3):String(pc).slice(0,2));
// En mode Mer, un lieu à l'intérieur des terres (sommet, lac, village de montagne…) s'affiche sur la carte IGN Rando
const SEA=/port|plage|cap|île|ile|pointe|phare|baie|anse|mouillage|cale|digue|marin|littoral|presqu/i;
const LAND=/sommet|pic|col|crête|orographique|lac|plan d'eau|étang|refuge|abri|glacier|forêt|bois/i;
async function switchIfInland(it, ll){
  if(SEA.test(it.sub+" "+it.name)) return;
  if(!AREA().contains(ll) || LAND.test(it.sub)) return setMode("rando",true);
  try{ const j=await Promise.race([getJSON(`https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${ll.lng.toFixed(5)}&lat=${ll.lat.toFixed(5)}&resource=ign_rge_alti_wld&zonly=true`), new Promise((_,r)=>setTimeout(r,2500))]);
    const z=j&&j.elevations&&j.elevations[0]; if(z>40 && !R()) setMode("rando",true); }catch(e){}
}
async function search(q){
  const n=++seq, el=$("qRes"); el.innerHTML='<p class="note">Recherche…</p>';
  try{
    const [a,b]=await Promise.all([
      getJSON(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&index=poi&limit=10`).catch(()=>({features:[]})),
      getJSON(`https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=5`).catch(()=>({features:[]}))]);
    if(n!==seq) return;
    // une commune : centre du village (base adresse) plutôt que centre géométrique du territoire
    const town={}; b.features.forEach(f=>{ if(f.properties.type==="municipality") town[(f.properties.name||"").toLowerCase()]=f.geometry.coordinates; });
    const items=[], seen=new Set(), add=it=>{ const k=(it.name+"|"+it.city).toLowerCase(); if(it.name && !seen.has(k)){ seen.add(k); items.push(it); } };
    a.features.forEach(f=>{ const p=f.properties, cats=[].concat(p.category||[]), c=cats.join(" "), name=[].concat(p.name||p.toponym||"")[0], d=dep([].concat(p.postcode||[])[0]);
      const com=/commune/.test(c)&&/administratif/.test(c);
      add({name, kind:com?0:1, sub:com?"commune":(cats[0]||""), city:[com?"":[].concat(p.city||[])[0], d&&"("+d+")"].filter(Boolean).join(" "), c:(com&&town[String(name).toLowerCase()])||f.geometry.coordinates}); });
    b.features.forEach(f=>{ const p=f.properties; if(p.type==="municipality") return; const d=dep(p.postcode);
      add({name:p.name||p.label, kind:2, sub:p.type==="locality"?"lieu-dit":"adresse", city:[p.city, d&&"("+d+")"].filter(Boolean).join(" "), c:f.geometry.coordinates}); });
    items.forEach((x,i)=>x.i=i); items.sort((x,y)=>x.kind-y.kind||x.i-y.i);
    el.innerHTML=""; if(!items.length){ el.innerHTML='<p class="note">Aucun résultat</p>'; return; }
    items.slice(0,12).forEach(it=>{ const row=document.createElement("div"), t=document.createElement("span"); t.innerHTML="<b></b><br><small style='color:var(--muted)'></small>";
      t.querySelector("b").textContent=it.name; t.querySelector("small").textContent=[it.sub,it.city].filter(Boolean).join(" · ");
      const go=document.createElement("button"); go.textContent="Voir";
      const act=()=>{ const ll=L.latLng(it.c[1],it.c[0]); setFollow(false); closeSheets();
        map.setView(ll, it.kind===0?13:it.kind===2&&it.sub==="adresse"?17:Math.max(map.getZoom(),15)); markTmp(ll);
        if(!R()) switchIfInland(it, ll); };
      go.onclick=act; t.style.cursor="pointer"; t.onclick=act; row.append(t,go); el.append(row); });
  }catch(e){ el.innerHTML='<p class="note">Recherche indisponible (réseau ?)</p>'; }
}

// Démarrage (appelé par main.js, dans l'ordre d'origine)
export function initRecherche(){
  $("q").addEventListener("input", ()=>{ clearTimeout(qT); const q=$("q").value.trim(); if(q.length<3){ $("qRes").innerHTML=""; return; } qT=setTimeout(()=>search(q),350); });
  setMode(MODE, true);
  renderRec();
}
