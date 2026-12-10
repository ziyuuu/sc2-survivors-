import {combatOrangeValue} from '../../data/orange-combat-growth';
import type {World} from '../world';
import type {Entity} from '../types';
import {DOOMSDAY_CARD_BY_ID} from '../../data/terran-doomsday';
import {doomsdayCombat} from './doomsday-combat';
import {sameMechanicalMember} from './doomsday-roster';
import type {DoomsdayState} from './doomsday-state';

const card = 'M-O02';
const returnSeconds = DOOMSDAY_CARD_BY_ID[card].params.returnSeconds;

function deploy(w:World, state:DoomsdayState) {
 const point = w.freePosition('thor',w.anchor) ?? w.anchor;
 const unit = w.addUnit('thor','terran',point.x,point.z,1,undefined,undefined,undefined,'doomsday-gundam');
 doomsdayCombat(unit).special = card;
 state.gundam = {member:{entityId:unit.id,bornAt:unit.bornAt}};
 w.refreshStats(unit,true);
 w.hash.invalidatePlanes();
 return unit;
}

/** Preserve each already launched attack and its first-hit/extra-shot receipts across a legacy refit. */
function transferLegacyWeapons(w:World, state:DoomsdayState, host:Entity, unit:Entity) {
 const prior=host.doomsday!, current=doomsdayCombat(unit);
 unit.shotSequence=host.shotSequence; unit.nextShotAt=host.nextShotAt;
 unit.weaponCooldown=host.weaponCooldown; unit.lastShotAt=host.lastShotAt;
 unit.shotInterval=host.shotInterval; unit.attackFacing=host.attackFacing;
 unit.windup=host.windup; unit.pendingTarget=host.pendingTarget; unit.attackTarget=host.attackTarget;
 unit.aimStartedAt=host.aimStartedAt; unit.attackLock=host.attackLock;
 host.windup=0; host.pendingTarget=null; host.aimStartedAt=null;
 current.giant=prior.giant; current.round=prior.round; current.ready=prior.ready;
 current.serial=prior.serial; current.walked=prior.walked; current.settled=prior.settled;
 prior.ready=false; prior.walked=0; prior.settled=0;
 const keys=new Map<string,string>();
 function transferRound(sequence:number|undefined) {
  if(sequence!==undefined)keys.set(`${host.id}:${host.bornAt}:${sequence}`,`${unit.id}:${unit.bornAt}:${sequence}`);
 }
 transferRound(prior.round?.sequence);
 for(const packet of [...w.weaponFlights,...state.areas??[],...state.slashes??[],...state.dots??[]]){
  const source=packet.source;
  if(source.id!==host.id||source.bornAt!==host.bornAt||source.doomsday?.special!==card)continue;
  transferRound(source.shotSequence);
  source.id=unit.id; source.bornAt=unit.bornAt; source.temporary=true; source.temporaryKind='doomsday-gundam';
 }
 function rekey<T>(ledger:Record<string,T>|undefined){
  if(ledger)for(const [from,to] of keys)if(Object.hasOwn(ledger,from)){ledger[to]=ledger[from];delete ledger[from];}
 }
 rekey(state.hitRounds); rekey(state.furyRounds); rekey(state.splitHits); rekey(state.splitSpent);
 for(const flight of w.weaponFlights){
  const r=flight.doomsdayDerived;
  if(r?.round)r.round=keys.get(r.round)??r.round;
 }
 for(const area of state.areas??[])if(area.round)area.round=keys.get(area.round)??area.round;
 for(const mark of Object.values(state.crossfire??{}))if(keys.has(mark.round)){
  mark.source={entityId:unit.id,bornAt:unit.bornAt}; mark.round=keys.get(mark.round)!;
 }
 for(const salvo of state.salvos??[])for(const member of salvo.members)if(sameMechanicalMember(member,host)){
  member.entityId=unit.id; member.bornAt=unit.bornAt;
 }
 delete prior.giant; delete prior.round;
}

export function recordGundamDeath(w:World, unit:Entity) {
 const grant = w.expedition.doomsday?.gundam;
 if (!grant?.member || !sameMechanicalMember(grant.member,unit)) return;
 w.expedition.doomsday!.gundam = {returnAt:(unit.deadAt ?? w.time) + combatOrangeValue(w.expedition.build,'M-O02')};
}

/** The first grant and subsequent lives share one durable receipt, outside production. */
export function reconcileGundam(w:World) {
 const state = w.expedition.doomsday;
 if (!state?.ranks[card] || w.specialStages.active) return;
 if (!state.gundam) {
  const old = state.blueprints?.[card];
  if (!old) return deploy(w,state);
  const body = old.host && w.entities.get(old.host.entityId);
  const host = body && old.host && sameMechanicalMember(old.host,body) ? body : undefined;
  delete state.blueprints![card];
  // These passengerless orders only reserved a workshop for an onsite refit.
  // Ordinary paid Thor passengers keep their original ledger, receipt and clock.
  w.expedition.ledger = w.expedition.ledger.filter(job=>job.refit?.cardId!==card);
  if (host && host.hp>0 && host.doomsday?.special===card) {
   const healthFraction = host.hp/host.maxHp;
   const giant = deploy(w,state);
   giant.x=host.x; giant.z=host.z; giant.prev={...host.prev};
   giant.facing=host.facing;
   transferLegacyWeapons(w,state,host,giant);
   giant.hp=giant.maxHp*healthFraction;
   delete host.doomsday.special; delete host.doomsday.visualScale;
   w.refreshStats(host,true); host.hp=host.maxHp*healthFraction;
   return giant;
  }
  if (!old.initialized && !old.losses) return deploy(w,state);
  state.gundam={returnAt:(host?.deadAt ?? w.time)+returnSeconds};
 }
 const grant=state.gundam;
 if (grant.member) {
  const unit=w.entities.get(grant.member.entityId);
  if (unit && sameMechanicalMember(grant.member,unit)) {
   if (unit.hp>0) return unit;
   recordGundamDeath(w,unit);
  }
  return;
 }
 if (w.phase==='battle' && w.time+1e-8>=grant.returnAt) return deploy(w,state);
}
