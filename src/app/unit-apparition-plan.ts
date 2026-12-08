import type {Race} from '../data/races';
import {RUN_SCHEMA, wasMigratedRun, type RunSnapshot} from '../simulation/persistence/run-snapshot';
import {formalSpecialParentPresentation} from '../simulation/special-stages/bridge';
import {equippedItems} from '../simulation/starship/inventory';
import {selectEquipmentEffects} from '../simulation/starship/selection';
import type {StarshipRuntime} from '../simulation/starship/runtime';
import type {RunData} from '../simulation/persistence/run-fields';
import type {World} from '../simulation/world';

const projectionEffects=new Set(['phantom','phase','recall_phantom']);
type State=Pick<RunData,'entities'|'expedition'|'weaponFlights'>;
type Equipment=Pick<StarshipRuntime,'enabled'|'account'|'effects'|'active'|'projections'|'life'>;

function needsApparitions(race:Race,planned:boolean,equipment:Equipment|undefined,state?:State){
 if(race!=='terran'||!planned||!equipment?.enabled)return true;
 if(equipment.projections.size||equipment.life.pending.size||equipment.active?.effects.some(e=>projectionEffects.has(e.key)))return true;
 if(equipment.effects.some(e=>projectionEffects.has(e.key))||
  selectEquipmentEffects(equippedItems(equipment.account,race)).some(e=>projectionEffects.has(e.key)))return true;
 const expedition=state?.expedition;
 if(!state)return false;
 if(expedition?.race!=='terran'||expedition.psionic||expedition.unity||expedition.archaeology)return true;
 if(state.weaponFlights.some(f=>f.source.psi?.spirit||f.source.temporaryKind==='unity-echo'))return true;
 for(const unit of state.entities.values())if(unit.psi?.spirit||unit.temporaryKind==='unity-echo')return true;
 return false;
}

export function snapshotNeedsUnitApparitions(snapshot:Readonly<RunSnapshot>|undefined){
 if(!snapshot||snapshot.schema!==RUN_SCHEMA||wasMigratedRun(snapshot)||snapshot.sandbox||!snapshot.autoWaves||snapshot.config.campaignMap?.lesson)return true;
 const gear=snapshot.starship?.runtime,run=gear?.account.run;
 if(!run||run.ended||run.id!==snapshot.state.runId||run.race!==snapshot.config.race)return true;
 return needsApparitions(snapshot.config.race,!!snapshot.config.contentPlan,gear,snapshot.state);
}

export function worldNeedsUnitApparitions(world:World){
 const run=world.starship.account.run;
 // Official challenges disable normal waves while keeping the parent's race and equipment.
 const parent=world.specialStages.active?formalSpecialParentPresentation(world):undefined;
 const diagnostic=world.specialStages.active?!parent:world.diagnosticRun;
 if(diagnostic||world.campaignRecipe?.lesson||
  !run||run.ended||run.id!==world.runId||run.race!==world.expedition.race)return true;
 const race=world.expedition.race,planned=!!world.runConfig?.contentPlan;
 return needsApparitions(race,planned,world.starship,world)||
  !!parent&&needsApparitions(race,planned,parent.equipment,parent.state);
}

export function newRunNeedsUnitApparitions(world:World,race:Race|undefined,planned:boolean){
 if(!race||world.diagnosticRun)return true;
 return needsApparitions(race,planned,world.starship);
}
