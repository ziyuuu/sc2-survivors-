import type {World} from '../world';
import type {Body,Entity,Point} from '../types';
import {eligible,dist} from './psionic-effects';
import {arcMember,arcEvent,av} from './archaeology-state';

export interface GuardianSweep {at:number; origin:Point; center:Point; width:number; air:boolean; target:number; sequence:number}
export function guardianWeapon(w:World,u:Entity,t:Body){
 if(t.flying)return 'ArcEyeAir';
 const m=w.expedition.archaeology?.members[u.id];
 return w.edgeDistance(u,t)<=.35&&(m?.guardianRounds??0)%3===2?'ArcFist':'ArcEyeGround';
}
export function guardianFireRange(w:World,u:Entity,t:Body){
 if(u.pendingTarget===t.id&&u.activeWeapon==='ArcFist')return .35;
 return (t.flying?7:4)+av(w,'W03','range');
}
export function eyePoint(s:GuardianSweep,side:number,fraction:number):Point{
 const dx=s.center.x-s.origin.x,dz=s.center.z-s.origin.z,length=Math.hypot(dx,dz)||1;
 const across=side*(1-2*fraction)*s.width*.5, along=(fraction-.5)*.36;
 return {x:s.center.x+(dz*across+dx*along)/length,z:s.center.z+(-dx*across+dz*along)/length};
}
function intersects(t:Entity,s:GuardianSweep,side:number){
 const a=eyePoint(s,side,0),b=eyePoint(s,side,1),dx=b.x-a.x,dz=b.z-a.z;
 const f=Math.max(0,Math.min(1,((t.x-a.x)*dx+(t.z-a.z)*dz)/(dx*dx+dz*dz)));
 return Math.hypot(t.x-a.x-f*dx,t.z-a.z-f*dz)<=t.unitRadius+.06;
}
export function fireGuardian(w:World,u:Entity,t:Body,crit:number,crown:number){
 const s=w.expedition.archaeology!,m=arcMember(s,u.id,u.bornAt);
 if(!t.flying&&w.edgeDistance(u,t)<=.35)m.guardianRounds=((m.guardianRounds??0)+1)%3;
 const hit=(v:Body,share:number,primary=false)=>w.attackHit(u,v,u.weaponDamage*share,[],1,0,primary,crit);
 if(u.activeWeapon==='ArcFist'){
  hit(t,1,true);const angle=Math.atan2(t.x-u.x,t.z-u.z);
  w.hash.query(u,1.8,b=>{
   const e=w.entities.get(b.id);if(!e||e.id===t.id||e.flying||!eligible(w,e)||dist(e,u)>1.8)return;
   const dot=Math.cos(Math.atan2(e.x-u.x,e.z-u.z)-angle);
   if(dot>=Math.SQRT1_2)hit(e,1);else if(crown&&dot>=-1e-8)hit(e,[.8,1,1.2][crown-1]);
  });
  const radius=av(w,'G02','shockRadius');
  w.visual('stone-strike',u,t,undefined,undefined,{supportRadius:radius});
  arcEvent(w,'G02','shock',u,t,radius,u.id,t.id);
  w.hash.query(t,radius,b=>{const e=w.entities.get(b.id);if(e&&!e.flying&&eligible(w,e)&&dist(e,t)<=radius)
   w.hit(e,.65*u.weaponDamage*(u.arcShot?.factor??1)*crit,[],1,'terran',.5,0,u.id,false,false,0,false,false,false,{derived:true});});
  return;
 }
 const sweep:GuardianSweep={at:w.time,origin:{x:u.x,z:u.z},center:{x:t.x,z:t.z},width:[2,2.4,3,3.6][crown],air:t.flying,target:t.id,sequence:u.shotSequence??0};
 (s.eyes??={})[u.id]=sweep;
 arcEvent(w,'G02',t.flying?'eye-air':'eye-ground',u,t,sweep.width,u.id,t.id);
 hit(t,t.flying?.7:1,true);
 if(t.flying)return;
 const swept:Entity[]=[];
 w.hash.query(t,sweep.width/2+3,b=>{const e=w.entities.get(b.id);if(e&&e.id!==t.id&&!e.flying&&eligible(w,e)&&w.hasAttackLine(u,e)&&(intersects(e,sweep,1)||intersects(e,sweep,-1)))swept.push(e);});
 for(const e of swept.sort((a,b)=>dist(a,t)-dist(b,t)||a.id-b.id).slice(0,2))hit(e,.4);
}
