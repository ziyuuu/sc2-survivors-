import {configuredSeats} from './archaeology-forms';
import type {World} from '../world';
import type {Entity} from '../types';
import {ancientMoving,arcEvent,arcMember,arcRank,arcRoll,av} from './archaeology-state';
import {arcDirect} from './archaeology-weapons';
import {trueMember} from './unity-roster';
import {restoreLife} from './evolution-combat';
export function ancientGuard(w:World,u:Entity,source:Entity|undefined,raw:number,direct:boolean,canDodge:boolean){
 const s=w.expedition.archaeology;if(!s||!trueMember(w,u)||raw<=0)return 1;
 const m=arcMember(s,u.id,u.bornAt);if((m.sealed??0)>w.time)return 0;
 if(canDodge&&w.time<m.evadeUntil&&arcRoll(s,'P02')<av(w,'P02','dodgePct')/100){arcEvent(w,'P02','avoid',u,u,raw,u.id);return 0;}
 let factor=1;
 if(direct&&arcRank(w,'P01')&&w.time>=m.reflectReady&&arcRoll(s,'P01')<av(w,'P01','chancePct')/100){
  factor=1-av(w,'P01','absorbPct')/100;m.reflectReady=w.time+av(w,'P01','icd');
  const absorbed=raw*(1-factor);arcEvent(w,'P01','absorb',u,u,absorbed,u.id);if(source&&source.hp>0)arcDirect(w,u,source,absorbed*av(w,'P01','reflectPct')/100,'P01');
 }
 if(m.legacyShield&&w.time<(m.legacyUntil??0)){const paid=Math.min(raw*factor,m.legacyShield);m.legacyShield-=paid;factor-=paid/raw;}
 return Math.max(0,factor);
}
export function ancientDamaged(w:World,u:Entity,hp:number,shield:number,direct:boolean){
 const s=w.expedition.archaeology;if(!s||u.temporary||u.team!=='player'||u.hp>=hp&&(u.shield??0)>=shield)return;
 if(arcRank(w,'W02'))arcEvent(w,'W02',u.hp<hp?'plate':'shield-hit',u,u,Math.max(0,hp-u.hp)+shield-(u.shield??0),u.id);
 const m=arcMember(s,u.id,u.bornAt);m.lastHit=w.time;s.clocks['quiet/'+u.unitType]=w.time+3;
 if(direct&&u.hp>0&&shield>0&&!u.shield&&arcRank(w,'W08')&&w.time>=m.shieldReady){m.shieldAt=w.time+.6;m.shieldReady=w.time+15;arcEvent(w,'W08','break',u,u,0,u.id);}
 if(arcRank(w,'P06')&&shield>(u.shield??0)&&!s.hot.includes(u.unitType)){
  const key='heat/'+u.unitType;s.clocks[key]=(s.clocks[key]??0)+shield-(u.shield??0);
  const max=w.combatAllies.reduce((n,v)=>n+(v.unitType===u.unitType&&trueMember(w,v)?v.maxShield??0:0),0);
  if(max>0&&s.clocks[key]>=max*av(w,'P06','heatPct')/100){s.hot.push(u.unitType);s.clocks[key]=0;arcEvent(w,'P06','charged',u,u,max,u.id);}
 }
}
export function shrineSave(w:World,u:Entity){
 const s=w.expedition.archaeology;if(!s||u.hp>0||!u.arcForm||!arcRank(w,'N08')||s.shrines.includes(u.unitType))return;
 if(w.familyBodies(u.unitType as Parameters<World['familyBodies']>[0]).some(v=>v!==u&&v.hp>0))return;
 s.shrines.push(u.unitType);const m=arcMember(s,u.id,u.bornAt);u.hp=1;u.windup=0;u.pendingTarget=null;u.attackLock=0;u.aimStartedAt=null;delete m.chargeCarry;delete m.precharge;delete m.chargeStart;m.usedCarry=false;m.sealed=w.time+av(w,'N08','seal');u.nextShotAt=Math.max(u.nextShotAt,m.sealed);arcEvent(w,'N08','seal',u,u,1,u.id);
}
export function saveChamber(w:World,dead:Entity,sourceId?:number){
 if(!arcRank(w,'B08')||dead.team!=='enemy'||!sourceId||w.entities.get(sourceId)?.team!=='player'||ancientMoving(w))return;
 for(const u of w.combatAllies){
  if(u.arcForm!=='wrathwalker'||u.hp<=0||u.id===sourceId||u.pendingTarget!==dead.id||u.windup<=0)continue;
  const m=arcMember(w.expedition.archaeology!,u.id,u.bornAt);
  if(!m.usedCarry&&m.chargeStart!==undefined&&(m.sealed??0)<=w.time){
   m.chargeCarry=Math.min(.3,w.time-m.chargeStart);m.carryUntil=w.time+1.5;
   if(m.chargeCarry>0)arcEvent(w,'B08','carry',u,dead,m.chargeCarry,u.id,dead.id);
  }
 }
}
export function ancientDeath(w:World,u:Entity){
 const s=w.expedition.archaeology;if(!s||!arcRank(w,'B05')||u.temporary||u.heroId||u.team!=='player'||u.fun||u.heldBy||u.summonKind)return;
 const old=s.legacy[u.unitType];if(!old||u.rank>old)s.legacy[u.unitType]=u.rank;
}
export function ancientArrival(w:World,u:Entity){
 const s=w.expedition.archaeology;
 if(s&&u.arcForm&&configuredSeats(w,u.unitType)===1&&!s.soloGranted.includes(u.unitType)){
  u.rank++;s.soloGranted.push(u.unitType);w.refreshStats(u);arcEvent(w,'N03','rank',u,u,u.rank,u.id);
 }
 const rank=s?.legacy[u.unitType];if(!s||!rank)return;
 const m=arcMember(s,u.id,u.bornAt);m.legacy=rank*av(w,'B05','perFallenRankPct')/100;m.legacyShield=(u.maxShield??0)*av(w,'B05','shieldPct')/100;m.legacyUntil=w.time+8;delete s.legacy[u.unitType];arcEvent(w,'B05','inherit',u,u,m.legacyShield,u.id);
}
export function tickAncientRecovery(w:World,army:Entity[]){
 const s=w.expedition.archaeology!,injured=new Map<string,Entity>();
 for(const u of army){
  const m=arcMember(s,u.id,u.bornAt);
  if(m.sealed&&w.time>=m.sealed){u.shield=Math.min(u.maxShield??0,(u.shield??0)+(u.maxShield??0)*av(w,'N08','shieldPct')/100);delete m.sealed;arcEvent(w,'N08','unseal',u,u,u.shield,u.id);}
  if(m.shieldAt&&w.time>=m.shieldAt){m.shieldAt=0;const before=u.shield??0;u.shield=Math.min(u.maxShield??0,before+(u.maxShield??0)*av(w,'W08','shieldPct')/100);arcEvent(w,'W08','restore',u,u,u.shield-before,u.id);}
  if(m.legacyUntil&&w.time>=m.legacyUntil){delete m.legacyShield;delete m.legacyUntil;}
  if(arcRank(w,'W09'))for(const key of ['slowUntil','moveSlowUntil'] as const){
   const deadline=u[key];if(!deadline||deadline<=w.time||deadline===m[key])continue;
   u[key]=w.time+(deadline-w.time)*(1-av(w,'W09','slowDurationCutPct')/100);
   m[key]=u[key];arcEvent(w,'W09','shorten',u,u,u[key]-w.time,u.id);
  }
  if(!arcRank(w,'G09')||u.hp>=u.maxHp||w.time<(s.clocks['quiet/'+u.unitType]??3))continue;
  const old=injured.get(u.unitType);if(!old||u.hp/u.maxHp<old.hp/old.maxHp||u.hp/u.maxHp===old.hp/old.maxHp&&u.id<old.id)injured.set(u.unitType,u);
 }
 for(const [key,u] of injured)if(w.time>=(s.clocks['heal/'+key]??0)){const old=u.hp;restoreLife(w,u,u.maxHp*av(w,'G09','healPct')/100,'ARC-G09');arcEvent(w,'G09','heal',u,u,u.hp-old,u.id);s.clocks['heal/'+key]=w.time+1;}
}
