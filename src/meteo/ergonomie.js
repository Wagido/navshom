// Panneau Météo simplifié : choix de la couche et du lieu en tête, lecture des heures, réglages repliés
import { OVT, ov, setOverlay } from "./calques.js";
import { loadTable, tbl } from "./tableau.js";
import { setHour, fixTl } from "./tableau.js";
import { R } from "../carte/carte.js";
import { $ } from "../utils.js";

let playT=null;
function stopPlay(){ clearInterval(playT); playT=null; $("tPlay").textContent="▶"; $("tPlay").classList.remove("on"); }
export function wxHeadRefresh(){
  const t=ov.type&&OVT[ov.type]; if(t) $("tLyr").textContent=t.name+" ▾";
  $("tPlaceT").textContent = tbl.force ? (tbl.placeName||"Point choisi") : (R()?"Ma position":"Centre carte");
}
function closeMenus(){ $("tChips").classList.remove("open"); $("tbar").classList.remove("menu"); }
export function initErgoMeteo(){
  $("tLyr").onclick=()=>{ const o=!$("tChips").classList.contains("open"); closeMenus(); $("tChips").classList.toggle("open",o); $("tbar").classList.toggle("menu",o); };
  $("tChips").addEventListener("click", e=>{ if(e.target.closest("button[data-t]")) setTimeout(()=>{ closeMenus(); wxHeadRefresh(); },0); });
  // lecture des heures : ▶ fait défiler les 48 prochaines heures, un toucher sur la frise l'arrête
  $("tPlay").onclick=()=>{ if(playT) return stopPlay(); if(!ov.data) return; const n=ov.data[0].time.length; let i=ov.idx;
    $("tPlay").textContent="❚❚"; $("tPlay").classList.add("on"); playT=setInterval(()=>{ i=(i+1)%Math.min(n,ov.now+48); if(i<ov.now) i=ov.now; setHour(i); }, 700); };
  $("tSlider").addEventListener("pointerdown", stopPlay);
  // réglages (modèle, chiffres, animation) repliés derrière ⚙ ; Pluie à venir et 7 jours restent visibles
  const act=document.querySelector("#tbar .tact"); act.prepend($("tRadar"), $("tFcst")); act.after(document.querySelector("#tbar .trow"));
  $("tGear").onclick=()=>$("tbar").classList.toggle("gear");
  new MutationObserver(()=>{ if($("tbar").hidden){ stopPlay(); closeMenus(); } else wxHeadRefresh(); }).observe($("tbar"),{attributes:true,attributeFilter:["hidden"]});
  // les boutons flottants (MOB…) suivent la hauteur du panneau, quelle que soit la cause du changement
  if(window.ResizeObserver) new ResizeObserver(()=>fixTl()).observe($("tbar"));
  wxHeadRefresh();
}
