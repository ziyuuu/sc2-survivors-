import {campaign18Runtime,campaign18Schedule,campaign18StageConfig,type Campaign18Wave} from '../data/campaign18';
import {ENDLESS,endlessConfig,type EndlessPacing} from '../data/endless';
import {mixCampaignWaves} from '../data/mixed-waves';
import type {CombatUnitType} from '../data/races';
import type {Difficulty} from '../data/stages';
import {planZergCampaign,ZERG_EXPERIENCE,type ExperienceType} from '../data/zerg-six-encounters';
import type {RunData} from '../simulation/persistence/run-fields';
import {CROSSING_WAVE} from '../simulation/special-stages/crossing-layout';
import {DODGE_BULLET_UNIT} from '../simulation/special-stages/dodge-patterns';
import type {SpecialStageKind} from '../simulation/special-stages/state';

function addWaveMembers(models:Set<CombatUnitType>,waves:readonly Campaign18Wave[]){
 for(const wave of waves){
  for(const type of wave.types)models.add(type);
  for(const {type} of wave.members??[])models.add(type);
 }
}

/** Read the same seeded schedules used when the formal field starts. */
export function campaignWaveModelFamilies(stage:number,difficulty:Difficulty,seed:number,extraZergWaves:boolean){
 const config=campaign18StageConfig(stage,difficulty),plan=campaign18Schedule(config,seed);
 const waves=mixCampaignWaves(plan.waves,stage,difficulty,seed),models=new Set<CombatUnitType>();
 addWaveMembers(models,waves);
 for(const {type} of plan.specials)models.add(type);
 for(const batch of campaign18Runtime(config,plan).hiveBatches)
  for(const type of batch.types)models.add(type);
 if(extraZergWaves){
  const {mothers,experience}=planZergCampaign(stage,difficulty,waves,config.durationSeconds);
  for(const {type} of mothers)models.add(type);
  for(const {type} of experience)models.add(type);
 }
 return models;
}

export function pendingWaveModelFamilies(state:RunData){
 const models=new Set<CombatUnitType>(),encounters=state.expedition.zergEncounters;
 addWaveMembers(models,state.waves.slice(state.stageWave));
 for(const {type} of state.ambientBacklog)models.add(type);
 for(const {type} of state.specialPlan.slice(state.nextSpecial))models.add(type);
 for(const {type} of encounters?.mothers??[])models.add(type);
 for(const {type} of encounters?.experience??[])models.add(type);
 for(const batch of state.campaign18Runtime?.hiveBatches??[])
  for(const type of batch.types)models.add(type);
 for(const type of state.mainHivePending)models.add(type);
 for(const hive of state.expansionHives.values())
  for(const type of hive.pending)models.add(type);
 return models;
}

export function endlessWaveModelFamilies(round:number,difficulty:Difficulty,pacing:EndlessPacing|undefined){
 // Read the round's aggregate counts. This remains bounded when late rounds
 // generate multiple windows, and never advances the saved pacing cursor.
 const config=endlessConfig(difficulty,round,pacing);
 const models=new Set<CombatUnitType>([...ENDLESS.types,...ENDLESS.bossTypes]);
 for(const type of Object.keys(config.ambient) as (keyof typeof config.ambient)[])
  if(config.ambient[type]>0)models.add(type);
 // Endless companions and the per-minute experience roster can use all three
 // common families, even if a family receives no primary allocation.
 for(const type of ZERG_EXPERIENCE.cycle as readonly ExperienceType[])models.add(type);
 return models;
}

/** Arena bodies already exist at the loading gate. These families spawn later. */
export function deferredSpecialWaveModels(kind:SpecialStageKind):readonly CombatUnitType[]{
 if(kind==='crossing')return [CROSSING_WAVE.frontType,CROSSING_WAVE.rearType];
 if(kind==='dodge')return [DODGE_BULLET_UNIT];
 return [];
}
