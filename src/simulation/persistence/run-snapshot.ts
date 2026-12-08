import {MVP_RULES} from '../../data/races';
import {HEROES} from '../../data/heroes';
import {ARC_FORMS,type ArcId} from '../../data/protoss-archaeology';
import type {CampaignMapRecipe} from '../../data/campaign-map';
import type {RunData} from './run-fields';
import type {CombatStatus} from '../combat/statuses';
import type {EnemySpecialsSnapshot} from '../combat/enemy-specials';
import type {Race} from '../../data/races';
import type {Difficulty} from '../../data/stages';
import type {FrozenTalentAllocation} from '../progression/permanent-profile';
export const RUN_SCHEMA=32;
export const PREVIOUS_RUN_SCHEMA=31;
export const RUN_RULES=MVP_RULES;
export interface RunConfig {
 contentPlan?:import('../progression/run-content').RunContentPlan;
 rulesId:typeof RUN_RULES;race:Race;difficulty:Difficulty;campaignId:'campaign-18';
 seed:number;mapId:'campaign-kairos-v1'|'campaign-five-v3';campaignMap?:CampaignMapRecipe;mapHash:string;frozenTalents:FrozenTalentAllocation;
}
export interface RunSnapshot {
 starship?:import('./starship-snapshot').StarshipSnapshot;
 schema:typeof RUN_SCHEMA;rules:typeof RUN_RULES;config:RunConfig;map:string;seed:number;autoWaves:boolean;sandbox:boolean;
 state:RunData;statuses:{serial:number;entries:CombatStatus[]};specials:EnemySpecialsSnapshot;
}

// Preparation can keep the full legacy closure without changing archived data.
const migratedRuns=new WeakSet<object>();
export function wasMigratedRun(snapshot:Readonly<RunSnapshot>){return migratedRuns.has(snapshot);}

function restoreRefittedHeroes(snapshot:RunSnapshot):RunSnapshot{
 const state=snapshot.state,arc=state?.expedition?.archaeology;
 if(!arc||!(state.entities instanceof Map)||!(state.heroes instanceof Map)||!state.heroes.size)return snapshot;
 let entities:RunData['entities']|undefined;
 for(const [id,u] of state.entities){
  if(!u?.arcForm||!u.heroId)continue;
  const definition=HEROES[u.heroId],record=state.heroes.get(u.heroId),form=ARC_FORMS.find(f=>f.id===u.arcForm);
  // Early schema 32 constructed heroes from refitted family bodies before assigning their hero identity.
  if(!record||record.id!==u.heroId||!definition||definition.race!=='protoss'||u.modelKey!==definition.model||
   u.unitType!==definition.baseFamily||u.team!=='player'||u.owner!=='terran'||u.temporary||u.arcIndependent||u.arcSphere||u.summonKind||
   u.id!==id||record.entityId!==id&&!(u.hp<=0&&u.deadAt!=null)||!form||form.family!==u.unitType||!arc.ranks?.[form.card as ArcId])continue;
  const hero={...u};delete hero.arcForm;delete hero.arcShot;
  (entities??=new Map(state.entities)).set(id,hero);
 }
 return entities?{...snapshot,state:{...state,entities}}:snapshot;
}

export function migrateRun(snapshot:RunSnapshot):RunSnapshot{
 const version=Number(snapshot?.schema);
 if(version===RUN_SCHEMA){const result=restoreRefittedHeroes(snapshot);if(migratedRuns.has(snapshot))migratedRuns.add(result);return result;}
 if(![26,27,28,29,30,31].includes(version))return snapshot;
 const exp=snapshot.state?.expedition;
 if(version===26&&exp?.zergSwarm)throw Error('旧续局版本含无效增殖状态');
 if(version<=27&&exp?.evolution)throw Error('旧续局版本含无效进化状态');
 if(exp&&(Object.hasOwn(exp,'archaeology')||Object.hasOwn(exp.build?.counts??{},'protoss-archaeology')))throw Error('旧续局版本含无效古代状态');
 if([...(snapshot.state?.entities?.values()??[])].some(u=>u.arcSphere||u.arcForm||u.arcIndependent||u.arcShot)||snapshot.state.weaponFlights?.some(f=>f.source.arcForm||f.source.arcShot||f.source.arcSphere))throw Error('旧续局版本含无效古代成员');
 if(version<31&&(exp?.unity||exp?.build?.counts?.['protoss-unity']!==undefined))throw Error('旧续局版本含无效合一状态');
 if(version<30&&(exp?.psionic||exp?.build?.counts?.['protoss-psionic']!==undefined))throw Error('旧续局版本含无效灵能状态');
 if(version<29&&(exp?.plague||exp?.build?.counts?.['zerg-plague']!==undefined||snapshot.state?.weaponFlights?.some(p=>p.source.plagueOrigin)))throw Error('旧续局版本含无效瘟疫状态');
 const result:RunSnapshot={...snapshot,schema:RUN_SCHEMA};migratedRuns.add(result);return result;
}
