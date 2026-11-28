import type {World} from '../../simulation/world';
import type {Point} from '../../simulation/types';
import {AIR_HEIGHT} from '../../data/terrain';
import type {UnityShort} from '../../data/protoss-unity';
import {mix,plus,type PsiInk,type V} from './psionic-ribbons';
import contract from '../../../docs/project/protoss-unity-contract-20261127.json';
import {layerOutput,beamEnds} from '../../simulation/combat/unity-beam';

import {drawMusic,hasMusic} from './unity-motif';
import {projectionRank} from './unity-projection-look';
import {unityRank} from '../../simulation/combat/unity-state';

export const UNITY_LANCE_WIDTH=.265;
const blue=0x4e94df,cyan=0x74dbe4,ice=0xc4e2ef,violet=0x8563be,gold=0xe5bd8b;
type Gesture='share'|'shard'|'salvo'|'step'|'bracket'|'pulse'|'helix'|'veil'|'return'|'fork';
const score:Record<UnityShort,[Gesture,number,number]>={
 W01:['share',cyan,2],W02:['shard',ice,2],W03:['salvo',ice,3],W04:['pulse',violet,3],W05:['step',blue,2],W06:['bracket',gold,2],W07:['pulse',cyan,2],W08:['return',cyan,1],W09:['step',ice,1],
 G01:['veil',blue,4],G02:['step',cyan,3],G03:['helix',cyan,2],G04:['bracket',ice,2],G05:['pulse',violet,2],G06:['pulse',cyan,2],G07:['veil',cyan,1],G08:['fork',gold,2],G09:['return',violet,2],
 B01:['share',violet,3],B02:['veil',blue,2],B03:['helix',violet,3],B04:['helix',ice,2],B05:['pulse',violet,3],B06:['fork',ice,2],B07:['step',violet,2],B08:['return',violet,3],B09:['return',cyan,2],
 P01:['veil',ice,5],P02:['shard',gold,4],P03:['helix',blue,3],P04:['share',gold,3],P05:['pulse',ice,3],P06:['veil',gold,2],
 N01:['shard',cyan,3],N02:['salvo',violet,3],N03:['helix',violet,3],N04:['fork',ice,3],N05:['fork',cyan,3],N06:['salvo',cyan,1],N07:['return',ice,2],N08:['bracket',blue,2],N09:['return',gold,2],
 O01:['veil',gold,3],O02:['pulse',gold,3],O03:['salvo',ice,2]
};
// Short marks are drawn around a confirmed contact. The small facets use
// the same view-facing ribbon batch and lighting as native psionic arcs.
function facet(k:PsiInk,p:V,size:number,c:number,alpha:number,tilt=0){
 const top=plus(p,tilt,size,0),left=plus(p,-size*.56,0,size*.14),bottom=plus(p,-tilt,-size*.8,0),right=plus(p,size*.56,0,-size*.14);
 k.stroke([top,left,bottom,right,top],.031,c,alpha);
}
function fork(k:PsiInk,p:V,span:number,c:number,alpha:number){
 k.stroke([plus(p,-span,.27,0),plus(p,-span,.04,0),p,plus(p,span,.04,0),plus(p,span,.27,0)],.035,c,alpha);
 k.stroke([p,plus(p,0,-.19,0)],.028,c,alpha);
}
export function drawUnity(k:PsiInk,w:World,ground:(p:Point)=>number,low:boolean,visible:(p:Point)=>boolean,seen:Set<UnityShort>,shoulders?:V[],beamTime=w.time){
 const s=w.expedition.unity;seen.clear();if(!s)return;
 function site(p:Point,id:number):V{const u=w.entities.get(id);return [p.x,(u?.flying?AIR_HEIGHT:ground(p))+(u?Math.max(.25,u.unitRadius*1.3):.32),p.z];}
 // Keep multi-recipient heals and simultaneous volley hits on a single musical beat.
 const beats=new Set<string>();
 for(let i=s.log.length-1;i>=0;i--){
  const e=s.log[i],age=w.time-e.at;if(age>=1.05)break;
  if(!hasMusic(e.id)||age<0||!visible(e.from)&&!visible(e.to))continue;
  const atSource=e.id==='N03'||e.id==='G05'||e.id==='B05'||e.id==='O02';
  const key=e.id+'/'+e.at+'/'+(atSource?e.source:e.target);
  if(beats.has(key))continue;beats.add(key);
  const p=atSource?site(e.from,e.source):site(e.to,e.target);
  drawMusic(k,e.id,e.rank,k.onScreen(p,e.id==='O02'?.85:-.73,.26),age,low);
 }
 for(let i=s.log.length-1;i>=0;i--){
  const e=s.log[i],age=w.time-e.at;if(age>.59)break;if(age<0||!visible(e.to)&&!visible(e.from))continue;
  if(e.id==='O03')continue;
  const [style,c,count]=score[e.id],t=age/.6,alpha=Math.min(1,t*12+.28)*(1-t),r=e.rank,tip=site(e.to,e.target),start=site(e.from,e.source);
  const bands=low?1:Math.min(4,count+(r===3?1:0));seen.add(e.id);
  const arcPoint=(a:V,b:V,f:number,rise=.38)=>plus(mix(a,b,f),0,rise*Math.sin(Math.PI*f),0);
  const fade=(1-t)*alpha,phase=Math.min(1,t*1.65),u=w.entities.get(e.source);
  switch(e.id){
   case 'W02': {
    if(!u)continue;const peers=w.combatAllies.filter(v=>v!==u&&v.unitType===u.unitType&&!v.temporary&&!v.summonKind&&v.hp>0);
    for(const v of peers.slice(0,low?1:r+1)){const a=site(v,v.id);for(let j=0;j<(low?1:3);j++)facet(k,arcPoint(a,start,Math.min(1,Math.max(0,phase-j*.15))),.075,ice,fade);}
    continue;
   }
   case 'W03': {const p=plus(start,0,.17,0);for(let j=0;j<3;j++)k.arc(p,.25-t*.11,j*2.094,.95,.036,ice,alpha);continue;}
   case 'W04': for(let j=0;j<r;j++)k.stroke([plus(tip,-.27,.07*j,0),plus(tip,-.12,.07*j+.07,0),plus(tip,.02,.07*j+.07,0)],.039,violet,alpha);continue;
   case 'W05': for(const side of [-1,1])k.arc(plus(start,.20*side,-.22,0),.29,side>0?2.5:-.65,1.25,.032,cyan,alpha);continue;
   case 'W06': k.stroke([plus(tip,-.28,.28,0),tip,plus(tip,.11,-.2,0)],.045,ice,alpha);continue;
   case 'W08': facet(k,arcPoint(start,tip,phase),.13+.02*r,violet,alpha);continue;
   case 'G05': k.arc(tip,.24+t*.48,.25,4.8,.034,violet,alpha);k.spark(tip,plus(tip,.09,.32+t*.48,-.08),.032,ice,fade,.055);continue;
   case 'G06': for(const j of [-1,1])facet(k,plus(tip,j*.13,.16*Math.sin(w.time*6+j*1.57),0),.088,cyan,alpha);continue;
   case 'G07': facet(k,arcPoint(start,tip,phase,.13),.24,cyan,alpha,phase*.07);continue;
   case 'G08': k.arc(tip,.35-.12*t,2.5,2.9,.04,gold,alpha);k.arc(tip,.35-.12*t,-.65,2.8*phase,.031,ice,alpha);continue;
   case 'G09': for(let j=0;j<bands;j++)facet(k,arcPoint(plus(start,.16*j,0,0),tip,Math.min(1,phase+j*.09)),.14*(1-j*.08),violet,alpha,.04);continue;
   case 'B02': facet(k,tip,.27+.05*r,blue,alpha,.06);k.stroke([plus(tip,-.1,.08,0),tip,plus(tip,.08,-.12,0)],.021,ice,alpha);continue;
   case 'B04': for(const side of [-1,1])k.arc(start,.28+.06*r,side*Math.PI+phase,1.9,.039,ice,alpha,.36);continue;
   case 'B05': k.stroke([start,plus(start,-.04,.34,0),plus(start,.03,.7+.3*t,0)],.06*(1-.65*t),violet,alpha);continue;
   case 'B06': for(const side of [-1,1])k.stroke([plus(tip,-.34,.22*side,0),plus(tip,-.025,.02*side,0)],.046,ice,alpha);for(const side of [-1,1])k.stroke([plus(tip,.03,-.02*side,0),plus(tip,.30,-.2*side,0)],.034,violet,alpha);continue;
   case 'B08': k.arc(arcPoint(start,tip,phase),.32,.4,5.2,.043,violet,alpha,.25);continue;
   case 'B09': fork(k,tip,.13,cyan,alpha);k.spark(start,tip,.035,ice,alpha,.035);continue;
   case 'P01': for(let j=0;j<(low?3:5);j++){const a=j*1.256;facet(k,plus(tip,Math.cos(a)*(.53-.19*phase),.04*Math.sin(a),Math.sin(a)*(.53-.19*phase)),.24,ice,alpha,Math.sin(a)*.10);}continue;
   case 'P03': for(const side of [-1,1])k.arc(start,.38-.13*phase,side*1.57+phase,.8+.25*r,.04,blue,alpha,.20);continue;
   case 'P05': k.arc(tip,.18+.85*t,0,Math.PI*2,.049,violet,alpha,.065);k.stroke([plus(tip,-.31,.03,0),tip,plus(tip,.33,.07,-.1)],.04,ice,fade);continue;
   case 'P02': continue;
   case 'N02': {const target=w.entities.get(e.target);
    if(target&&!low){const families=new Set<string>();for(const v of w.combatAllies){if(v.temporary||v.summonKind||v.hp<=0||families.has(v.unitType)||layerOutput(w,v,target.flying,false)<=0)continue;families.add(v.unitType);const a=site(v,v.id);k.spark(arcPoint(a,tip,Math.max(0,phase-.32)),arcPoint(a,tip,phase),.028,ice,fade,.065);}}}
    for(const side of [-1,1])k.arc(plus(tip,side*(1-phase)*.35,0,0),.31,side>0?-1.57:1.57,2.8,.062,violet,alpha,.21);continue;
   case 'N03': {for(const ally of w.combatAllies)if(!ally.temporary&&!ally.summonKind&&ally.hp>0&&visible(ally)){const a=site(ally,ally.id);fork(k,plus(a,0,.32,0),.095,violet,fade);if(!low&&ally.id!==e.source)k.spark(arcPoint(a,start,phase),start,.018,ice,fade*.65,.1);}continue;}
   case 'N04': facet(k,arcPoint(start,tip,.5,.22),.17,ice,alpha,.055);break;
   case 'N06': if(e.phase==='launch')facet(k,start,.34*(1-.65*t),cyan,alpha,.09);else k.arc(tip,.14+t*.14,.6,3.4,.035,ice,fade);continue;
   case 'N08': k.arc(plus(start,0,-.22,0),.6,-.95,1.9,.05,blue,alpha);continue;
   case 'N09': facet(k,arcPoint(start,tip,phase,.58),.21,gold,alpha,.06);continue;
   case 'O01': facet(k,plus(tip,0,.21,0),.23+.03*r,gold,alpha);continue;
   case 'O02': {if(w.entities.get(e.target)?.team==='player'){for(let j=0;j<3;j++){const a=j*2.094;facet(k,plus(tip,.36*Math.cos(a)*(1-.5*t),.1,.36*Math.sin(a)*(1-.5*t)),.15,gold,alpha);}}
    else{k.arc(tip,.20+t*.69,0,5.7,.042,gold,alpha);k.arc(tip,.17+t*.52,.3,4.8,.031,ice,alpha);}continue;}
  }
  if(style==='share'||style==='return'||style==='salvo'||style==='fork'){
   for(let j=0;j<bands;j++){const y=(j-(bands-1)*.5)*.09,from=plus(start,0,y,0),to=plus(tip,0,y*.4,0);
    if(style==='share'){const knot=mix(from,to,Math.min(1,t*2));k.stroke([from,plus(mix(from,knot,.5),0,.18,0),knot,plus(mix(knot,to,.5),0,.18,0),to],.042+.005*r,c,alpha*.86);k.spark(mix(from,to,Math.max(0,t-.13)),knot,.047,ice,alpha,.025);}
    else if(style==='return'){const a=mix(from,to,Math.max(0,t*1.25-.25)),b=mix(from,to,Math.min(1,t*1.25));k.spark(plus(a,0,.24*Math.sin(t*Math.PI),0),b,.055,c,alpha,.08);}
    else k.spark(plus(from,j*.12,y,0),to,.025+.008*r,c,alpha,style==='fork'?.22:.055,e.serial);
   }
   k.arc(tip,.13+t*.23,0,Math.PI*(1+r*.2),.032,c,alpha);
  }else if(style==='step'){
   const p=plus(tip,0,-.22,0);for(let j=0;j<bands;j++){const off=(j-1)*.14;k.stroke([plus(p,off,0,-.6+t*.27),plus(p,off+.07,.02,-.28),plus(p,off,.03,.02)],.035,c,alpha);}
  }else if(style==='veil'||style==='bracket'){
   for(let j=0;j<bands+1;j++){const a=Math.PI*2*j/(bands+1)+.18*t,rad=style==='veil'?.45-.12*t:.68-.33*t;
    k.arc(plus(tip,0,(j%2)*.12,0),rad,a,.85,.045,c,alpha,.13);
    if(r===3)k.arc(tip,rad-.04,a+.12,.35,.023,ice,alpha);
   }
  }else if(style==='shard'||style==='helix'){
   for(let j=0;j<bands;j++){const angle=j*Math.PI*2/bands,rad=.24+.09*r,path:V[]=[];
    for(let h=0;h<=6;h++){const z=h/6,a=angle+(style==='helix'?2.8*z+t*3:.34*z),rr=rad*Math.sin(Math.PI*z);
     path.push(plus(tip,rr*Math.cos(a),z*.92-.2+t*.2,rr*Math.sin(a)));}k.stroke(path,.04,c,alpha);}
  }else{
   for(let j=0;j<bands;j++)k.arc(plus(tip,0,.12*j,0),.16+t*(.6+.17*j),j*2.3,Math.PI*1.65,.036,c,alpha/(1+j*.18),.08);
  }
 }
 if(s.ranks['UNI-P02']){
  const families=new Map<string,{x:number;z:number;n:number}>();
  for(const u of w.combatAllies){if(u.hp<=0||u.heroId||u.temporary||u.summonKind||u.heldBy||u.mission||u.fun)continue;
   const p=families.get(u.unitType)??{x:0,z:0,n:0};p.x+=u.x;p.z+=u.z;p.n++;families.set(u.unitType,p);}
  for(const [family,p] of families){const at={x:p.x/p.n,z:p.z/p.n};if(!visible(at))continue;
   const a=plus(site(at,0),0,.3,0),h=.20,paint=(points:V[])=>k.stroke(points,.035,gold,.80);
   const has=(axis:keyof typeof contract.defaults.familyAura)=>contract.defaults.familyAura[axis].includes(family);
   if(has('attack'))paint([plus(a,-.09,-h,0),plus(a,.16,h,0),plus(a,.04,-.08,0),plus(a,-.09,-h,0)]);
   else if(has('haste'))for(const x of [-.11,.11])paint([plus(a,x-.07,-.07,0),plus(a,x,.13,0),plus(a,x+.07,-.07,0)]);
   else if(has('reduction'))paint([plus(a,-.15,.11,0),plus(a,.15,.11,0),plus(a,.10,-.07,0),plus(a,0,-.18,0),plus(a,-.10,-.07,0),plus(a,-.15,.11,0)]);
   else if(has('maxNativeShield'))paint([plus(a,-.18,.15,0),plus(a,-.13,-.08,0),plus(a,.13,-.08,0),plus(a,.18,.15,0),plus(a,.05,.03,0),plus(a,0,.19,0),plus(a,-.05,.03,0),plus(a,-.18,.15,0)]);
   seen.add('P02');
  }
 }
 // Mirror vanes are attached to each real projection. A forked pair at II and
 // swept, double-edged vanes at III change its silhouette even while stationary.
 function vanes(p:V,bodyRadius:number,yaw:number,stage:number,hero:boolean){
  const scale=Math.max(.49,Math.min(1.25,bodyRadius*1.32));
  const side=(x:number,y:number,z:number)=>plus(p,scale*(x*Math.cos(yaw)+z*Math.sin(yaw)),scale*y,scale*(z*Math.cos(yaw)-x*Math.sin(yaw)));
  const col=hero?gold:stage===3?0xd0a7ff:0x81cffe;
  for(const sign of [-1,1]){
   const a=side(sign*.47,.18,0),tip=side(sign*(stage===3?1.15:.89),stage===3?.83:.55,-.38);
   const root=side(sign*.5,.22,-.58);
   if(stage===1){k.stroke([a,side(sign*.68,.38,-.16)],.055,col,.82);continue;}
   const inner=side(sign*.72,.42,-.31);
   k.fillLoop(inner,[a,tip,root,a],col,.33);
   k.stroke([a,tip,root],.080,col,.91);k.stroke([tip,root],.035,ice,.86);
   if(stage===3){
    const tail=side(sign*1.18,.44,-.94),foot=side(sign*.51,.08,-.70);
    k.fillLoop(mix(root,tail,.44),[root,tail,foot,root],hero?ice:gold,.29);
    k.stroke([root,tail,foot],.068,hero?ice:gold,.86);
   }
  }
 }
 for(const e of s.echoes){const u=w.entities.get(e.id);if(!u||u.hp<=0||!visible(u))continue;
  const p=site(u,u.id),r=projectionRank(w,e.kind);
  vanes(plus(p,0,u.unitRadius*.63,0),u.unitRadius,u.facing,r,e.kind==='hero');
  if(e.kind!=='hero'){
   const plates=unityRank(w,'B02'),split=unityRank(w,'N05');
   for(let j=0;j<plates;j++){
    const y=.24+j*.14,size=(.31-j*.045)*Math.max(.75,u.unitRadius);
    k.stroke([plus(p,-size,y,0),plus(p,0,y-.12,.09),plus(p,size,y,0)],.045,ice,.85);
   }
   if(split)for(const sign of [-1,1]){
    const sx=Math.cos(u.facing)*sign,sz=-Math.sin(u.facing)*sign;
    const base=plus(p,sx*.4,.30,sz*.4),edge=plus(base,sx*.28,.12,sz*.28);
    for(let j=0;j<split;j++)k.stroke([plus(base,0,j*.12,0),plus(edge,0,j*.12,0)],.038,e.kind==='elite'?gold:violet,.9);
   }
  }
  if(e.kind==='hero')facet(k,plus(p,0,.52,0),.22,gold,.83);
  if(e.kind==='elite')facet(k,plus(p,0,.52,0),.20,ice,.85,.06);
 }
 for(const spirit of s.spirits){if(!visible(spirit))continue;
  const y=(spirit.flying?AIR_HEIGHT:ground(spirit))+1.55;
  vanes([spirit.x,y,spirit.z],.65,spirit.heading??w.entities.get(spirit.source)?.facing??0,projectionRank(w,'spirit'),false);
 }
 for(const p of s.legacy){const u=w.entities.get(p.heir);if(u&&u.hp>0&&visible(u))facet(k,plus(site(u,u.id),.19,.17,0),.13,gold,.72,.05);}
 for(const ring of s.rings){const target=w.entities.get(ring.target);if(!target||!visible(target))continue;
  const p=site(target,target.id);for(let j=0;j<(low?2:3);j++){const points:V[]=[];
   for(let i=0;i<=10;i++){const a=w.time*2+j*2+i*.17,rad=.45+(i%2)*.048;points.push(plus(p,rad*Math.cos(a),Math.sin(a)*.17,rad*Math.sin(a)));}k.stroke(points,.041,violet,.84);}seen.add('B03');}
 const b=s.beam;if(!b||!visible(b.center)&&!visible(b.from))return;
 const ends=beamEnds(b,beamTime),windup=beamTime<b.start,rank=unityRank(w,'O03');for(let i=0;i<2;i++){
  const a=shoulders?.[i]??plus(site(b.from,0),b.normal.x*(i?-.46:.46),2.2,b.normal.z*(i?-.46:.46)),end:V=[ends[i].x,b.flying?AIR_HEIGHT+.35:ground(ends[i])+.12,ends[i].z];
  if(windup){
   // Charge is local to the emitter. The first line spanning the field is the actual lance.
   const charge=Math.max(0,1-(b.start-beamTime)/.25);
   const collar=k.onScreen(a,.10+.07*charge,0),crown=k.onScreen(a,0,.12+.08*charge);
   k.stroke([k.onScreen(a,-.14,0),a,collar],.075+.035*charge,cyan,.45+.36*charge);
   k.stroke([k.onScreen(a,0,-.12),a,crown],.053,ice,.45+.35*charge);
   continue;
  }
  const line=[a,mix(a,end,.15),mix(a,end,.82),end];
  k.stroke(line,UNITY_LANCE_WIDTH,rank===3?0xb6a5f2:0x417ab5,.51);
  k.stroke(line,.157,0x7bcde9,.90);k.stroke(line,.064,ice,.98);
  k.arc(end,.24,w.time*2,5.5,.054,rank===3?gold:cyan,.86);
 }seen.add('O03');
}
