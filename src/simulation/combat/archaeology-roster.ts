import {familyResearchLevel} from '../../data/expedition-buildings';
import type {World} from '../world';
import type {Entity} from '../types';
import type {UnitType} from '../../data/sc2-units';
import {SC2_UNITS} from '../../data/sc2-units';
import {ARC_FORMS} from '../../data/protoss-archaeology';
import {deliveryChanged,deliveryJobs} from '../production-queries';
import {invalidateUnityRoster} from './unity-roster';
import {configuredSeats} from './archaeology-forms';
import {arcEvent,arcRank} from './archaeology-state';
import {expeditionWeaponUpgrade,sourceDetails} from './expedition-combat';

export interface ArcSphere {kind:'red'|'blue'|'purple';level:number;born:number;hp:number;shield:number;armor:number;shieldArmor:number;dps:number;ready:number}
const senior=(a:Entity,b:Entity)=>b.rank-a.rank||a.bornAt-b.bornAt||a.id-b.id;
function dismiss(w:World,u:Entity){
 w.detachMissionOrder(u.id);u.hp=0;w.entities.delete(u.id);w.statuses.removeTarget(u.id);delete w.expedition.archaeology!.members[u.id];
 for(const v of w.entities.values())if(v.attackTarget===u.id)v.attackTarget=null;
 invalidateUnityRoster(w);w.hash.invalidatePlanes();
}
export function reconcileAncientSeats(w:World){
 const s=w.expedition.archaeology;if(!s)return;
 for(const row of ARC_FORMS){
  const f=row.family as UnitType,cap=configuredSeats(w,f);if(!cap)continue;
  const live=w.familyBodies(f).sort(senior);for(const u of live.slice(cap))dismiss(w,u);
  const keeper=live[0];if(cap===1&&keeper&&!s.soloGranted.includes(f)){keeper.rank++;s.soloGranted.push(f);w.refreshStats(keeper);arcEvent(w,'N03','rank',keeper,keeper,keeper.rank,keeper.id);}
  let spare=Math.max(0,cap-live.length);
  for(const j of deliveryJobs(w)){
   if(j.family!==f)continue;
   for(const [i,p] of j.passengers.entries()){
    if(p.status!=='waiting'||p.purpose!=='body')continue;
    if(spare>0){spare--;continue;}
    p.status='refunded';for(const key of ['minerals','gas'] as const){w.wallet[key]+=p.paid[key];w.expedition.refunds[key]+=p.paid[key];}
    const pod=w.pods.find(p=>p.id===j.podId);if(pod?.passengers[i])pod.passengers[i].status='lost';
   }
   if(!j.passengers.some(p=>p.status==='waiting')){
    j.state='settled';const pod=w.pods.find(p=>p.id===j.podId);
    if(pod&&pod.passengers.every(p=>p.status==='lost')){pod.status='rescued';pod.resolvedAt=w.time;}
   }
   deliveryChanged(w,j);
  }
 }
}
export const sphereFactor=(s:ArcSphere)=>1.2**(s.level-1);
function base(w:World,u:Entity){
 const d=SC2_UNITS[u.unitType as keyof typeof SC2_UNITS],v=sourceDetails(u.unitType),rank=w.growth({...u,rank:5});
 const defense=familyResearchLevel(w.expedition.tech,u.unitType,'defense'),weapon=expeditionWeaponUpgrade(w,u);
 return {hp:d.maxHp*rank.health*2*1.12,shield:v.shields*rank.health*2*1.12,armor:d.armor+rank.armor+defense+2,shieldArmor:v.shieldArmor+defense+2,dps:Math.max(60,2*1.15*(d.attackDamage+weapon.damage)*d.attacks*rank.damage/(d.attackPeriod/rank.attackSpeed))};
}
function combine(w:World,u:Entity,v:Entity,kind:ArcSphere['kind']){
 const old=u.arcSphere,other=v.arcSphere,hp=(u.hp+v.hp)/(u.maxHp+v.maxHp),sm=(u.maxShield??0)+(v.maxShield??0),shield=sm?((u.shield??0)+(v.shield??0))/sm:0;
 const panel=base(w,u);
 if(kind==='purple'&&old&&other){panel.hp=Math.max(old.hp,other.hp)*1.2;panel.shield=Math.max(old.shield,other.shield)*1.2;panel.armor=Math.max(old.armor,other.armor);panel.shieldArmor=Math.max(old.shieldArmor,other.shieldArmor);panel.dps=other.dps;}
 u.arcSphere={...panel,kind,level:kind==='purple'?Math.max(old!.level,other!.level):1,born:w.time,ready:Math.max(old?.ready??0,other?.ready??0)};
 u.lastDamagedAt=Math.max(u.lastDamagedAt??0,v.lastDamagedAt??0);u.nextShotAt=Math.max(u.nextShotAt??0,v.nextShotAt??0);
 dismiss(w,v);w.refreshStats(u);u.hp=hp*u.maxHp;u.shield=shield*(u.maxShield??0);
 if(kind!=='blue')arcEvent(w,kind==='purple'?'N01':'B01','fusion',u,v,u.arcSphere.level,u.id,v.id);
}
export function fuseAncients(w:World){
 const s=w.expedition.archaeology;if(!s)return;
 const high=w.familyBodies('high_templar'),dark=w.familyBodies('dark_templar');
 const usable=(u:Entity)=>!u.temporary&&!u.eliteId&&!u.heroId&&!u.heldBy&&!u.fun&&!u.summonKind;
 const oldest=(a:Entity,b:Entity)=>a.arcSphere!.level-b.arcSphere!.level||a.arcSphere!.born-b.arcSphere!.born||a.id-b.id;
 const blues=high.filter(u=>usable(u)&&u.arcSphere?.kind==='blue').sort(oldest),reds=dark.filter(u=>usable(u)&&u.arcSphere?.kind==='red').sort(oldest);
 if(arcRank(w,'N01')&&!dark.some(u=>u.arcSphere?.kind==='purple')&&blues.length&&reds.length)combine(w,reds[0],blues[0],'purple');
 for(const f of ['high_templar','dark_templar'] as const){
  if(f==='dark_templar'&&!arcRank(w,'B01'))continue;
  const bodies=w.familyBodies(f).filter(usable),balls=bodies.filter(u=>u.arcSphere).sort(oldest);
  const materials=bodies.filter(u=>!u.arcSphere&&u.rank>=5).sort((a,b)=>a.bornAt-b.bornAt||a.id-b.id);
  if(balls.length<2&&materials.length>=2)combine(w,materials[0],materials[1],f==='dark_templar'?'red':'blue');
  else if(balls.length===2&&bodies.length>=w.familyMemberCap(f)&&materials.length&&balls[0].arcSphere!.level<5){
   const u=balls[0],h=u.hp/u.maxHp,sh=(u.shield??0)/(u.maxShield||1);dismiss(w,materials[0]);u.arcSphere!.level++;w.refreshStats(u);u.hp=u.maxHp*h;u.shield=(u.maxShield??0)*sh;
  }
 }
}
