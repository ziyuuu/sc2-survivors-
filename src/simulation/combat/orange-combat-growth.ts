import {combatOrangeTier,ORANGE_MAX_TICKS,ORANGE_TIER_TICKS,type CombatOrangeId} from '../../data/orange-combat-growth';
import {buildCard} from '../progression/build-progress';
import type {Body,Entity} from '../types';
import type {World} from '../world';
import {isExperience} from '../zerg-encounters';

/** Undefined skips all target and damage observation for an unowned or fully mature branch. */
export function initialOrangeContact(w:World):boolean|undefined{
 const clocks=w.expedition.build?.orangeCombatTicks;
 if(!clocks||w.specialStages.active||w.missions.fleet.ceasefire)return;
 for(const key in clocks)if(clocks[key as CombatOrangeId]!<ORANGE_MAX_TICKS)return hasCombatTarget(w);
}

function combatBody(w:World,b:Body){
 return !isExperience(b)&&(w.entities.has(b.id)||b===w.hive||w.expansionHives.has(b.id)||w.fortifications.has(b.id));
}

export function orangeCombatHit(w:World,target:Body,owner:Body['owner'],source:Entity|undefined){
 return owner!==target.owner&&combatBody(w,target)&&(source?!isExperience(source):owner==='terran');
}

function hasCombatTarget(w:World){
 for(const u of w.entities.values()){
  if(u.hp<=0||u.heldBy||isExperience(u))continue;
  const id=u.pendingTarget??u.attackTarget;
  if(id===null)continue;
  const target=w.body(id);
  if(!target||target.hp<=0||target.owner===u.owner||!combatBody(w,target))continue;
  if(w.canFireAt(u,target))return true;
 }
 return false;
}

export function advanceOrangeCombatClocks(w:World){
 const clocks=w.expedition.build!.orangeCombatTicks!;
 let advanced:CombatOrangeId[]|undefined;
 for(const key in clocks){
  const id=key as CombatOrangeId,elapsed=clocks[id]!;
  if(elapsed>=ORANGE_MAX_TICKS)continue;
  const ticks=clocks[id]=elapsed+1;
  if(ticks%ORANGE_TIER_TICKS===0)(advanced??=[]).push(id);
 }
 if(!advanced)return;
 for(const u of w.allies()){
  const jungle=!!u.bio?.seated&&advanced.includes('BIO-O03');
  if(jungle||u.heroId&&(advanced.includes('M-O01')||advanced.includes('BIO-O01'))||
   u.doomsday?.special==='M-O03'&&advanced.includes('M-O03')||advanced.includes('BIO-O02')){
   const fraction=u.hp/u.maxHp;
   w.refreshStats(u);
   if(jungle)u.hp=u.maxHp*fraction;
  }
 }
 w.announce(advanced.map(id=>buildCard(id).name+' 成熟'+(combatOrangeTier(clocks[id])===2?'Ⅱ':'Ⅲ')).join(' · '));
}
