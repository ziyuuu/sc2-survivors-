import type {World} from '../world';
import type {Body,Entity} from '../types';
import type {FamilyId} from '../../data/races';
import {evoBody,rank,type EvolutionState} from './evolution-state';
import {movementIntent} from './tactics/intent';
import {observeRecovery} from '../observation';
import {evolutionCue,type EvolutionCue} from './evolution-presentation';
import {restoreLife} from './evolution-combat';
export function trait(s:EvolutionState,family:FamilyId){
 const row=s.digestion.find(d=>d.family===family);if(!row)return;
 const r=rank(s,row.source==='N04'?'N04':'N01');if(!r)return;
 const scale=row.source==='N04'?[1.5,1.75,2][r-1]:1;
 return {r,scale};
}
export function traitValue(s:EvolutionState,family:FamilyId,a:number,b:number,c:number){const t=trait(s,family);return t?[a,b,c][t.r-1]*t.scale:0;}
const dist=(a:Body,b:Body)=>Math.hypot(a.x-b.x,a.z-b.z);
function foes(w:World,u:Entity,center:Body,r:number,ground=false){
 const out:Body[]=[];w.hash.query(center,r+2,t=>{if(t.owner!==u.owner&&t.hp>0&&'unitType'in t&&(!ground||!t.flying)&&dist(t,center)<=r+t.unitRadius&&w.visibleTo(t,u.owner))out.push(t);});
 return out.sort((a,b)=>dist(center,a)-dist(center,b)||a.id-b.id);
}
function ready(w:World,u:Entity,key:string,cd:number){const b=evoBody(u),k='trait:'+key;if(w.time<(b.cooldowns[k]??0))return false;b.cooldowns[k]=w.time+cd;return true;}
function hit(w:World,u:Entity,t:Body,n:number,cue:EvolutionCue){if(t.hp<=0)return;w.hit(t,n,[],1,u.owner,.5,0,u.id,false,false,0,false,false,false,{derived:true});evolutionCue(w,cue,u,t);}
function child(w:World,u:Entity,t:Body,locust:boolean,r:number,scale:number){
 const kind=locust?'locust':'broodling';let count=0;
 for(const e of w.entities.values())if(e.hp>0&&e.evolutionChild&&e.zergSix?.temp?.kind===kind){if(e.zergSix.temp.parent===u.id)return;count++;}
 if(count>=6||!ready(w,u,kind,(locust?22:7)-(locust?2:1)*r))return;
 const type=locust?'zerg_locust':'zerg_broodling',p=w.freePosition(type as FamilyId,u,.6,3);if(!p)return;
 const e=w.addUnit(type,u.owner,p.x,p.z);e.temporary=true;e.evolutionChild=true;e.zergSix={...e.zergSix,temp:{kind,parent:u.id,until:w.time+(locust?8:6),target:t.id}};
 e.hp=e.maxHp=.1*u.maxHp*scale;e.weaponDamage=u.weaponDamage*((locust?.2:.15)+.1*r)*scale;e.attackTarget=t.id;e.thinkAt=w.time;e.rewardOwnerId=u.id;
}
export function traitShot(w:World,u:Entity,t:Body){
 const s=w.expedition.evolution;if(!s||u.unitType==='evolution_queen'||!s.digestion.length)return;const dx=t.x-u.x,dz=t.z-u.z,len=Math.max(.001,dist(u,t));
 for(const d of s.digestion){
  const k=d.family,v=trait(s,k);if(!v)continue;const {r,scale}=v,A=u.weaponDamage*scale;
  if(k==='baneling'&&ready(w,u,k,8))for(const q of foes(w,u,t,2,true))hit(w,u,q,A*(.1+.1*r),'acidSplash');
  if(k==='hydralisk'&&ready(w,u,k,5-r)){
   const q=foes(w,u,t,6).find(q=>q.id!==t.id&&q.flying===t.flying&&(q.x-t.x)*dx+(q.z-t.z)*dz>0&&Math.abs((q.x-t.x)*dz-(q.z-t.z)*dx)/len<q.unitRadius+.4);if(q)hit(w,u,q,A*(.2+.1*r),'pierce');
  }
  if(k==='lurker'&&(u.shotSequence??0)%(7-r)===0)for(const q of foes(w,u,u,3+r,true)){if((q.x-u.x)*dx+(q.z-u.z)*dz>0&&Math.abs((q.x-u.x)*dz-(q.z-u.z)*dx)/len<q.unitRadius+.45)hit(w,u,q,A*(.25+.15*r),'spikeContact');}
  if(k==='mutalisk'&&ready(w,u,k,7-r)){const q=foes(w,u,t,3).find(q=>q.id!==t.id);if(q)hit(w,u,q,A*(.15+.1*r),'split');}
  if(k==='devourer'&&t.flying)w.statuses.apply(t.id,u.id,'acidArmor',(.04+.04*r)*scale,4,w.time);
  if(k==='infestor'&&ready(w,u,k,9-r)){const effect=w.statuses.apply(t.id,u.id,'corruption',0,3,w.time);effect.periodic={owner:u.owner,damage:A*(.05+.05*r),interval:1,nextTick:w.time+1};}
  if(k==='brood_lord')child(w,u,t,false,r,scale);
 }
}
export function tickTraits(w:World,u:Entity){
 const s=w.expedition.evolution;if(!s||u.unitType==='evolution_queen'||!s.digestion.length||movementIntent(w,u))return;
 for(const d of s.digestion){
  const k=d.family,v=trait(s,k);if(!v)continue;const {r,scale}=v;if(w.time<(evoBody(u).cooldowns['trait:'+k]??0))continue;
  if(k==='queen'){
   const patient=w.allies().filter(p=>p.hp<p.maxHp&&dist(u,p)<=6).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];if(patient&&ready(w,u,k,12)){restoreLife(w,patient,u.maxHp*(.04+.02*r)*scale,u);evolutionCue(w,'siphon',u,patient);}
  }
  if(k==='ravager'||k==='swarm_host'||k==='viper'){
   const target=foes(w,u,u,8,k==='ravager')[0];if(!target)continue;
   if(k==='ravager'&&ready(w,u,k,11-r)){(s.biles??=[]).push({source:u.id,x:target.x,z:target.z,at:w.time+.5,damage:u.weaponDamage*(.5+.3*r)*scale});}
   if(k==='swarm_host')child(w,u,target,true,r,scale);
   if(k==='viper'&&ready(w,u,k,13-r))for(const q of foes(w,u,target,1.5+.5*r)){
    const e=w.entities.get(q.id)!;e.slowUntil=w.time+2;e.slowFactor=Math.min(['boss','lord'].includes(e.enemyTier??'')?.2:1,(.05+.05*r)*scale);
   }
  }
 }
}
export function tickTraitBiles(w:World){
 const s=w.expedition.evolution;if(!s?.biles?.length)return;
 const remaining=[];for(const bile of s.biles){if(bile.at>w.time){remaining.push(bile);continue;}
  const owner=w.entities.get(bile.source);if(owner)evolutionCue(w,'bileLanding',owner,bile);
  w.hash.query(bile,4,t=>{if(t.owner==='zerg'&&!t.flying&&t.hp>0&&Math.hypot(t.x-bile.x,t.z-bile.z)<=2.5+t.unitRadius)w.hit(t,bile.damage,[],1,'terran',.5,0,bile.source,false,false,0,false,false,false,{derived:true});});}
 s.biles=remaining;
}
