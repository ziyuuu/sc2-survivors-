import type {World} from '../../simulation/world';
import type {Entity,Point} from '../../simulation/types';
import {arcRank} from '../../simulation/combat/archaeology-state';
import {crowned} from '../../simulation/combat/archaeology-signatures';
import {configuredSeats} from '../../simulation/combat/archaeology-forms';
import {mix,plus,type PsiInk,type V} from './psionic-ribbons';
import {AIR_HEIGHT} from '../../data/terrain';

const gold=0xffcb68,blue=0x69d2f3,white=0xffe7ae,ruby=0x9f3e79;
export type ArcMount=(u:Entity,side?:string)=>V|undefined;
export function drawArcBattle(k:PsiInk,w:World,ground:(p:Point)=>number,low:boolean,visible:(p:Point)=>boolean,socket?:ArcMount){
 const s=w.expedition.archaeology;if(!s)return;
 const at=(p:Point,h:number):V=>[p.x,ground(p)+h,p.z];
 const tilt=(u:Entity):V=>[u.x,(u.flying?AIR_HEIGHT:ground(u))+.28+Math.min(.9,u.unitRadius*.68),u.z];
 const beam=(a:V,b:V,size:number,color:number,alpha:number)=>{
  if(!low)k.stroke([a,mix(a,b,.48),b],size*1.85,color,alpha*.29);
  k.stroke([a,mix(a,b,.55),b],size,color,alpha);};
 for(const u of w.combatAllies){
  if(!visible(u)||u.hp<=0||u.temporary)continue;
  const p=tilt(u),m=s.members[u.id],radius=Math.min(1.5,Math.max(.32,u.unitRadius)),theta=u.attackFacing;
  const mark=(side:number,lift:number,reach:number):V=>plus(p,side*Math.cos(theta)+reach*Math.sin(theta),lift,reach*Math.cos(theta)-side*Math.sin(theta));
  if(u.arcForm&&crowned(w,u)){const n=arcRank(w,'N07');for(let i=0;i<n;i++){
   const x=(i-(n-1)/2)*.19;k.stroke([mark(x-.09,.16,.05),mark(x,.44,.04),mark(x+.13,.33,.05)],.062,gold,.93);}}
  if(u.arcForm&&arcRank(w,'B03')){
   const slots=arcRank(w,'B03');for(let i=0;i<slots;i++)for(const side of [-1,1]){
    const x=(.28+i*.09)*side;k.stroke([mark(x,.15,-.06),mark(x+.03*side,.19,.04),mark(x+.08*side,.16,.11)],.042,gold,.75);
   }
  }
  if(u.arcForm&&arcRank(w,'N03')&&configuredSeats(w,u.unitType)===1){
   k.stroke([mark(-.32,.39,.05),mark(-.24,.23,.05),mark(0,.5,.05),mark(.24,.23,.05),mark(.32,.39,.05)],.052,gold,.92);
  }
  if(m&&Math.max(m.slowUntil??0,m.moveSlowUntil??0)>w.time){
   for(const side of [-1,1])k.arc(at(u,.13),radius*.84,theta+side*1.5,1.12,.064,gold,.8);
  }
  if(m?.sealed&&m.sealed>w.time){for(const side of [-1,1])k.stroke([mark(side*.58,-.4,.15),mark(side*.48,.36,.15),mark(side*.12,.55,.15)],.105,gold,.9);}
  if(m?.calibrated||u.windup>0&&arcRank(w,'W03')){
   const rank=m?.calibrated?arcRank(w,'W06'):arcRank(w,'W03');
   for(let n=0;n<rank;n++)k.arc(mark(0,.02,.38),.19+n*.08,theta+.8,1.8,.041,gold,.86);
  }
  if(u.arcForm==='scout'&&m?.interceptLoaded){for(const side of ['Left','Right']){
   const wing=socket?.(u,side);if(wing)k.arc(wing,.12,w.time*2,5,.045,blue,.92);
  }}
  if(u.arcForm==='wrathwalker'&&m?.chargeCarry&&(m.carryUntil??0)>w.time){const gun=socket?.(u,'Head')??p;k.arc(gun,.32,theta,5.1,.065,gold,.82);}
  if(u.arcForm==='dragoon'&&m?.phaseTarget){const e=w.entities.get(m.phaseTarget);if(e?.hp&&e.bornAt===m.phaseBorn&&visible(e))k.arc(tilt(e),.16,theta,3.2,.055,blue,.85);}
  if(m?.shieldAt&&m.shieldAt>w.time)k.arc(p,radius*.55,0,Math.PI*1.6,.065,ruby,.8);
  if(m&&m.evadeUntil>w.time){for(const side of [-1,1])k.stroke([mark(side*.38,-.14,.44),mark(side*.54,.07,0),mark(side*.44,-.08,-.5)],.095,blue,.76);}
  if(s.hot.includes(u.unitType))k.arc(p,radius*.68,w.time,4.4,.09,0xff9833,.86);
  const elapsed=w.time-(u.lastShotAt??-100);
  if(arcRank(w,'W01')&&elapsed>=0&&elapsed<.26){for(let i=0;i<arcRank(w,'W01');i++)
   beam(mark((i-1)*.1,.06,.16),mark((i-1)*.1,.1,.55),.044,gold,1-elapsed/.26);}
  if(arcRank(w,'W05')&&u.maxShield&&(u.shield??0)>0&&w.time-(u.lastDamagedAt??-99)<.5)for(const offset of [0,Math.PI])k.arc(p,radius,theta+offset,.92,.055,blue,.78);
 }
 for(const [id,b] of Object.entries(s.beams)){
  const t=w.entities.get(+id);if(!t?.hp||b.until<w.time||!visible(t))continue;
  const age=w.time-(t.lastShotAt??-10);
  if(b.after||age<.18)k.arc(socket?.(t)??tilt(t),b.after?.24:.16,w.time*3,4.7,b.after?.055*Math.min(1,(b.until-w.time)*2):.055,blue,.85);
 }
 for(const [id,d] of Object.entries(s.debuffs)){
  const t=w.entities.get(+id);if(!t?.hp||d.until<=w.time||!visible(t))continue;
  const p=tilt(t),flash=w.time-(d.flash??-1)<.15;
  k.stroke([plus(p,-.22,.06,0),plus(p,-.08,.2,.03),plus(p,.03,.16,.05),plus(p,.24,.38,0)],flash?.11:.068,flash?white:gold,.89);
 }
 for(const blade of s.blades){const d=Math.hypot(blade.start.x-blade.end.x,blade.start.z-blade.end.z)||1,t=Math.min(2,(w.time-blade.at)*12/d),p=mix(at(blade.start,.52),at(blade.end,.52),1-Math.abs(1-t));
  k.arc(p,.34,w.time*14,2.7,t<1?.105:.064,t<1?white:gold,.95,.12);}
 const carrier=s.independent.carrier,ship=carrier&&w.entities.get(carrier.id);
 if(ship&&carrier?.sweep){const sweep=carrier.sweep,phase=(w.time-sweep.at)/1.25,p=at(sweep.p,.13);
  for(const side of [-1,1])beam(socket?.(ship,side<0?'BayLeft':'BayRight')??tilt(ship),plus(p,sweep.axis.z*(phase-.5)*side,0,-sweep.axis.x*(phase-.5)*side),.16,0xffd372,.98);}
 for(let i=s.log.length-1;i>=0;i--){const e=s.log[i],age=w.time-e.at;if(age>.5)break;if(age<0||!visible(e.to))continue;
  const a=w.entities.get(e.source),target=w.entities.get(e.target),from=a&&e.card==='O01'?(socket?.(a)??tilt(a)):a&&e.phase==='launch'?tilt(a):at(e.from,.48),to:V=[e.to.x,(target?.flying?AIR_HEIGHT:ground(e.to))+.48,e.to.z],t=Math.min(1,age/.38),alpha=1-t;
  if(e.phase==='reflux'&&target){const hand=socket?.(target)??tilt(target),head=mix(from,hand,t);k.spark(mix(from,head,.55),head,.11,ruby,alpha,.07,i);}
  else if(e.phase==='phase-close')k.arc(to,Math.max(.045,.35*(1-t)),w.time*4,5.6,.072,blue,alpha);
  else if(e.phase==='side'||e.card==='O01'&&e.phase==='launch')beam(from,to,e.phase==='side'?.075:.19,gold,alpha);
  else if(['G03','B04','P03'].includes(e.card)&&e.phase==='launch'){const mid=mix(from,to,t);
   beam(mix(from,mid,.72),mid,e.card==='P03'?.14:.068,gold,alpha);}
  else if((e.card==='P04'||e.card==='B09'||e.card==='N05')&&e.phase==='impact')beam(e.card==='N05'?plus(from,.8,1.8,.5):from,to,.11,gold,alpha);
  else if(e.phase==='restore'||e.phase==='shield'||e.phase==='heal'||e.phase==='inherit')for(const a of [0,2.8])k.arc(plus(to,0,t*.37,0),.35+.2*t,a+t,2,.065,e.phase==='heal'?0x8ad8b0:blue,alpha);
  else if(e.card==='W02'){
   const p=to,r=.36+t*.18;
   if(e.phase==='shield-hit'){const edges:V[]=[];for(let j=0;j<=6;j++){const a=j*Math.PI/3;edges.push(plus(p,Math.cos(a)*r,.16+Math.sin(a)*r*.8,0));}k.stroke(edges,.053,blue,alpha);}
   else for(const side of [-1,1])k.stroke([plus(p,.14*side,.15,.05),plus(p,.31*side,.28,-.03),plus(p,.49*side,.21,-.12)],.073,gold,alpha);
  }
  else if(e.card==='W07'&&e.phase==='wedge'){const p=mix(from,to,.8);for(const side of [-1,1])k.stroke([p,plus(to,side*(.09+t*.17),.16,.03),plus(to,side*(.23+t*.2),.25,.08)],.06,gold,alpha);}
  else if(e.card==='W04'&&e.phase==='impact')beam(plus(to,0,-.35+t*.3,0),plus(to,.08,.58,0),.1,white,alpha);
  else if(e.card==='P06'&&e.phase==='cone'){
   const angle=Math.atan2(to[0]-from[0],to[2]-from[2]);
   for(const off of [-.56,0,.56]){const d=3.5*(.25+.75*t),p=plus(from,Math.sin(angle+off)*d,.05,Math.cos(angle+off)*d);k.spark(from,p,.12,0xffb65c,alpha,.13,i);}
  }
  else if(e.card==='P06'&&e.phase==='impact')k.spark(from,to,.16,0xff8f46,alpha,.25,i);
  else if(e.card==='P01')k.spark(from,to,.12,gold,alpha,.17,i);
  else if(e.card==='N09'&&e.phase==='impact')beam(plus(from,0,-.26,0),to,.145,white,alpha);
 }
}
