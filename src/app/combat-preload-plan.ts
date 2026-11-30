import {FAMILIES_BY_RACE,SUPPORT_COMBAT_TYPES,type Race} from '../data/races';
import {HEROES,type HeroId} from '../data/heroes';
import type {Difficulty} from '../data/stages';
import {COMBAT_FX_PROFILES} from '../render/effects/combat-fx-profile';
import {evolutionCueModels} from '../render/effects/evolution-cue-art';
import {PLAGUE_SOURCE_FX} from '../data/zerg-plague';
import catalog from '../render/effects/source/catalog.json';

export interface CombatPreloadPlan {sources:string[];heroes:HeroId[]}
export interface CombatPreloadScope {
 race:Race;stage:number;difficulty:Difficulty;
 models?:Iterable<readonly [string,string]>;
 /** Actual/restored identities, deferred orders, casts, receipts and equipment bindings. */
 identities?:unknown;
 plannedHeroes?:Iterable<HeroId>;
 /** Scripted battle with a known roster and no campaign spawns. */
 trialRoster?:boolean;
}
const heroByModel=new Map(Object.entries(HEROES).map(([id,h])=>[h.model,id as HeroId]));
const families=new Set<string>([...Object.values(FAMILIES_BY_RACE).flat(),...Object.keys(SUPPORT_COMBAT_TYPES)]);
const routed=new Set([...COMBAT_FX_PROFILES.values()].flatMap(p=>Object.values(p.models).flat()));
/** Shared lifecycle/gear effects have independent owners. Retain their complete
 * closure, plus all enemy families; scope only unrelated friendly weapon sets.
 * This never predicts a reward or consumes gameplay RNG. */
export function combatPreloadPlan(scope:CombatPreloadScope):CombatPreloadPlan {
 const models=[...(scope.models??[])],keys=new Set(models.map(([key])=>key));
 const trialFamilies=new Set(models.filter(([key])=>!key.startsWith('arc.')).map(([,family])=>family));
 trialFamilies.add('shield');
 const required=new Set<string>(scope.trialRoster?['shield']: [...FAMILIES_BY_RACE[scope.race],...FAMILIES_BY_RACE.zerg,
  'marine','zealot','stalker','shield','sentry']); // infected/corrupted actors, shield hits and escort field
 const heroes=new Set<HeroId>();
 const identity=(value:string)=>{
  if(families.has(value))required.add(value);
  const hero=Object.hasOwn(HEROES,value)?value as HeroId:value==='hero.purifier_flagship'?'purifier_flagship':heroByModel.get(value);
  if(hero){heroes.add(hero);required.add(HEROES[hero].baseFamily);}
 };
 for(const [key,family]of models){identity(key);identity(family);}
 const seen=new WeakSet<object>();
 const visit=(value:unknown):void=>{
  if(typeof value==='string'){identity(value);return;}
  if(!value||typeof value!=='object'||seen.has(value))return;seen.add(value);
  if(value instanceof Map){for(const [key,child]of value){visit(key);visit(child);}}
  else if(value instanceof Set){for(const child of value)visit(child);}
  else if(!ArrayBuffer.isView(value))for(const [key,child] of Object.entries(value))if(key!=='runConfig'&&key!=='contentPlan')visit(child);
 };
 if(!scope.trialRoster)visit(scope.identities);
 // At/after the first boss and mission window, rewards may legally introduce
 // any own-race hero without another pause. Preserve the entire candidate set.
 if(scope.plannedHeroes)for(const id of scope.plannedHeroes)heroes.add(id);
 else if(scope.stage>=3)for(const [id,hero]of Object.entries(HEROES))if(hero.race===scope.race)heroes.add(id as HeroId);
 // Ambient reinforcements, Protoss entrances, shielded hits and defenses may use
 // an effect outside the weapon profile. Campaigns retain their full closure.
 const sources=new Set(scope.trialRoster?
  ['HydraliskGroundAttackImpactShield','WarpTrainModel','BlinkOriginModel','HallucinationBirth','HallucinationDeath','PhotonCannonWeapon','PhotonCannonAttackImpact','DropPodLand']:
  Object.keys(catalog).filter(id=>!routed.has(id)));
 // Equipment healing uses the native Medic layer even without a Medivac.
 sources.add('MedicHealModel');
 if(scope.race==='zerg')for(const id of [...evolutionCueModels,...PLAGUE_SOURCE_FX])sources.add(id);
 for(const profile of COMBAT_FX_PROFILES.values()){
  if(!required.has(profile.family))continue;
  if(profile.key.startsWith('arc.')){
   if(scope.race!=='protoss')continue;
   if(scope.trialRoster&&!keys.has(profile.key)&&!(profile.key==='arc.scout-air'&&keys.has('arc.scout')))continue;
  }else if(scope.trialRoster&&!trialFamilies.has(profile.family))continue;
  // A melee hit with no weapon-specific flesh layer uses the common blood impact.
  if(profile.kind==='melee')sources.add('BloodTargetImpact');
  for(const id of Object.values(profile.models).flat())sources.add(id);
 }
 return {sources:[...sources].sort(),heroes:[...heroes].sort()};
}
export const fullCombatPreloadPlan=():CombatPreloadPlan=>({sources:Object.keys(catalog).sort(),heroes:Object.keys(HEROES) as HeroId[]});
