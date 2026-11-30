import fs from 'node:fs';
let mapModels=[];try{mapModels=JSON.parse(fs.readFileSync(new URL('./map-models.json',import.meta.url),'utf8'));}catch{}
// Names resolved from the fixed SC2 ModelData/ActorData profile; no community skins.
export const M3_TOOL_REVISION='ee0eff037e2e40d2aad72f4f856af0710b8a44e5';
export const THREE_RACE_MODELS=JSON.parse(fs.readFileSync(new URL('./three-race-models.json',import.meta.url),'utf8'));
export const THREE_RACE_ELITE_MODELS=JSON.parse(fs.readFileSync(new URL('./three-race-elite-models.json',import.meta.url),'utf8'));
export const M4_AIR_MODELS=JSON.parse(fs.readFileSync(new URL('./m4-air-models.json',import.meta.url),'utf8'));
export const COMBAT_DEATH_MODELS=JSON.parse(fs.readFileSync(new URL('./combat-death-models.json',import.meta.url),'utf8'));
export const EXPANSION_MODELS=[...JSON.parse(fs.readFileSync(new URL('./expansion-models.json',import.meta.url),'utf8')),...THREE_RACE_MODELS,...THREE_RACE_ELITE_MODELS,...M4_AIR_MODELS];
export const M3_FORT_MODELS=JSON.parse(fs.readFileSync(new URL('./m3-fort-models.json',import.meta.url),'utf8'));
export const STARSHIP_FORT_MODELS=JSON.parse(fs.readFileSync(new URL('./starship-fort-models.json',import.meta.url),'utf8'));
export const ARMED_SUPPORT_MODELS=JSON.parse(fs.readFileSync(new URL('./armed-support-models.json',import.meta.url),'utf8'));
export const ARMED_SUPPORT_PROPS=JSON.parse(fs.readFileSync(new URL('./armed-support-props.json',import.meta.url),'utf8'));
export const F05_RESCUE_MODELS=JSON.parse(fs.readFileSync(new URL('./f05-rescue-models.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
export const TERRAN_SIX_MODELS=JSON.parse(fs.readFileSync(new URL('./terran-six-models.json',import.meta.url),'utf8'));
export const ZERG_SIX_MODELS=JSON.parse(fs.readFileSync(new URL('./zerg-six-models.json',import.meta.url),'utf8'));
export const ARC_MODELS=JSON.parse(fs.readFileSync(new URL('./protoss-archaeology-models.json',import.meta.url),'utf8'));
export const PROTOSS_SIX_MODELS=JSON.parse(fs.readFileSync(new URL('./protoss-six-models.json',import.meta.url),'utf8'));
export const M3_MODELS=[
 ...ARC_MODELS.filter(a=>a.id.startsWith('model.')).map(a=>[a.id,a.name]),
 ...PROTOSS_SIX_MODELS.filter(a=>a.id.startsWith('model.')).map(a=>[a.id,a.name]),
 ...TERRAN_SIX_MODELS.filter(a=>a.id.startsWith('model.')).map(a=>[a.id,a.name]),
 ...ZERG_SIX_MODELS.filter(a=>a.id.startsWith('model.')).map(a=>[a.id,a.name]),
 ...JSON.parse(fs.readFileSync(new URL('./fun-models.json',import.meta.url),'utf8')).map(a=>[a.id,a.name]),
 ...JSON.parse(fs.readFileSync(new URL('./mission-models.json',import.meta.url),'utf8')).map(a=>[a.id,a.name]),
 ['model.support.mine','spidermine'],
 ['model.pylon.birth','pylonwarpin'],
 ['model.pylon.death','pylonex2death'],['model.barracks.death','barracksdeathex1'],['model.hatchery.death','hatcherydeathex1'],
 ...F05_RESCUE_MODELS.map(a=>[a.id,a.name]),
 ...M3_FORT_MODELS.map(a=>[a.id,a.name]),
 ...STARSHIP_FORT_MODELS.map(a=>[a.id,a.name]),
 ...JSON.parse(fs.readFileSync(new URL('./bio-models.json',import.meta.url),'utf8')).filter(a=>a.id.startsWith('model.')).map(a=>[a.id,a.name]),
 ...ARMED_SUPPORT_MODELS.map(a=>[a.id,a.name]),
 ...ARMED_SUPPORT_PROPS.map(a=>[a.id,a.name]),
 ...COMBAT_DEATH_MODELS.map(a=>[a.id,a.name]),
 ['model.projectile.marauder','maraudermissile'],['model.projectile.hydralisk','hydraliskmissile'],
 ...EXPANSION_MODELS.filter(a=>a.id.startsWith('model.elite.')||a.id.startsWith('model.hero.')).map(a=>[a.id,a.name]),
 ...THREE_RACE_MODELS.filter(a=>!a.id.startsWith('model.elite.')&&!a.id.startsWith('model.hero.')).map(a=>[a.id,a.name]),
 ['model.marauder','marauder'],['model.hydralisk','hydralisk'],
 ['model.marauder.death','marauderdeathex1'],['model.hydralisk.death','hydraliskdeathex1'],
 ['model.marine','marine'],['model.hellion','hellionex1'],['model.tank','tankex1'],
 ['model.medivac','medivacex1'],['model.zergling','zergling'],['model.roach','roach'],
 ['model.baneling','banelingex1'],['model.ravager','ravager'],
 ['model.tank.siege','siegetank'],['model.tank.morph','siegetankmorph'],
 ['model.marine.death','marinedeathex1'],['model.hellion.death','helliondeath'],
 ['model.tank.death','siegetankdeathex1'],['model.medivac.death','medivacdeath_00'],
 ['model.zergling.death','zerglingdeathex1'],['model.roach.death','roachdeathex1'],
 ['model.baneling.death','banelingex1deathrupture'],['model.ravager.death','ravager_death_00'],
 ['model.droppod','droppodfalling'],
 ['model.loot.mineral','crystal'],['model.loot.gas','gascanister'],['model.loot.large','spacemineralcluster_00'],
 ['model.scv','scv'],['model.drone','drone'],['model.egg','banelingegg'],
 ...mapModels,
 ['model.terrain.rock','chardunerock_00'],['model.terrain.wreck','barrackswrecked_00'],
];
// Original particle textures. The web renderer implements a documented subset of
// the M3 particle system, not SC2's full material/physics/Actor renderer.
export const M3_EFFECTS=[
 ['fx.psionic.nova','disruptor_purificationnova'],
 ...ZERG_SIX_MODELS.filter(a=>a.id.startsWith('fx.')).map(a=>[a.id,a.name]),
 ['fx.support.nuke','nuke'],
 ...JSON.parse(fs.readFileSync(new URL('./expansion-effects.json',import.meta.url),'utf8')).map(a=>[a.id,a.name]),
 ['fx.muzzle','marineweaponlaunch'],['fx.impact','marineweaponimpact'],
 ['fx.blood','bloodtargetimpact'],['fx.blast','siegetankweaponimpact'],
 ['fx.flame','hellionbeam'],['fx.flameimpact','hellionbeamimpact'],['fx.acid','roachmissileimpactex1'],['fx.bile','ravager_artillery_missile_impact'],
 ['fx.baneling','banelingdeath_low'],['fx.pod','jumplanddust'],
];
