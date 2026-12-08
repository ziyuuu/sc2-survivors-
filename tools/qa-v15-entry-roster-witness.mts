import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {openingPreloadModels} from '../src/app/battle-preload-plan';
import {modelPreloadAssets} from '../src/app/race-preload';
import {snapshotEquipmentEffects,snapshotIdentityModels} from '../src/app/snapshot-preload-plan';
import type {CombatPreloadPlan} from '../src/app/combat-preload-plan';
import {CAMPAIGN18_STAGES} from '../src/data/campaign18';
import {campaignTerrain} from '../src/data/campaign-map';
import {ENDLESS} from '../src/data/endless';
import {FAMILIES_BY_RACE,type CombatUnitType,type FamilyId} from '../src/data/races';
import {readArchive} from '../src/persistence/archive';
import {displayAssetModelKey} from '../src/render/materials/elite-visual';
import {BattleRenderer} from '../src/render/scene/battle-renderer';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import type {RunSnapshot} from '../src/simulation/persistence/run-snapshot';
import {supplyUnlocked} from '../src/simulation/progression/supply-cards';
import {World} from '../src/simulation/world';
import {coldResumeFixture, digest} from './qa-v15-cold-resume-fixture.mts';

// Hide selected fields from the generic identity walker. Explicit field reads
// still see the original values. The serialized checkpoint is never edited.
function omitFromEnumeration<T extends object>(record: T, keys: readonly (keyof T)[]): T {
 const result = {...record};
 for (const key of keys) {
  if (Object.hasOwn(record, key)) Object.defineProperty(result, key, {value:record[key], enumerable:false});
 }
 return result;
}

function withoutHistoricalScan(snapshot: RunSnapshot): RunSnapshot {
 const state = omitFromEnumeration(snapshot.state,
  ['stats','economyTotals','endlessRoundReceipts','endlessTransitionReceipt']);
 state.expedition = omitFromEnumeration(state.expedition,
  ['draftHistory','bossLootClaimed','bossLootReceipts','eliteRescueCompleted','talentLootReceipts']);
 return {...snapshot,state};
}

async function observe(snapshot:RunSnapshot, world:World, restore:boolean) {
 const models = new Map<string,CombatUnitType>();
 const retained = new Set<string>(), staticAssets = new Set<string>();
 const sources = new Set<string>(), heroes = new Set<string>();
 const gpu = new Map();
 // Run the original two roster planners, including the second endless roster
 // check. Only collection, I/O and graphics allocation are replaced.
 const view = Object.assign(Object.create(BattleRenderer.prototype), {
  world, gpu, syncMap:async()=>{}, prepareRescueAssets:async()=>{}, prepareMissionAssets:async()=>{},
  prepareArmedFortAssets:async()=>{}, prepareEquipmentFortAssets:async()=>{},
  psionicScene:{prepare:async()=>{},prepareArchon:async()=>{}},
  retainRequiredUnits:(keys:Iterable<string>)=>{for(const key of keys) retained.add(key);},
  staticTemplateReady:()=>false,streamEndlessTemplate:async(id:string)=>{staticAssets.add(id);},
  prepareCommonAssets:async(plan:CombatPreloadPlan)=>{
   for(const id of plan.sources)sources.add(id);
   for(const id of plan.heroes)heroes.add(id);
  },
  ensureUnitVariant:async(key:string,type:CombatUnitType)=>{
   models.set(key,type);gpu.set(key,{enableApparitions:()=>{}});return true;
  },
 });
 if(restore)await view.prepareSnapshotAssets(snapshot);
 else await view.prepareCurrentAssets(()=>{},true);
 return {models,retained,staticAssets,sources,heroes};
}

const diff=(a:Iterable<string>,b:Iterable<string>)=>{
 const other=new Set(b);
 return [...new Set(a)].filter(item=>!other.has(item)).sort();
};
function modelFiles(models:Map<string,CombatUnitType>) {
 return modelPreloadAssets([...models].map(([key,type])=>[displayAssetModelKey(key),type] as const));
}

const {values,positionals}=parseArgs({allowPositionals:true,options:{tier:{type:'string',default:'high'}}});
const [formalRoot,archivePath]=positionals;
assert.ok(formalRoot&&positionals.length<=2,'Supply the formal root and optionally a QA checkpoint file.');
const tier=values.tier;
assert.ok(tier==='high'||tier==='medium'||tier==='low','Expected --tier high, medium or low');
const release=JSON.parse(await readFile(path.join(formalRoot,'web-release.json'),'utf8'));
assert.equal(release.appBuildId,'3dc90c9100d6193e1a2bce92d161ec2e882c9d1c6a5603b9441685842a220aa0');
assert.equal(release.runSchema,32);
const manifest=JSON.parse(await readFile(path.join(formalRoot,release.manifest),'utf8'));
assert.equal(manifest.release,release.release);
assert.equal(digest(JSON.stringify(manifest.assets)),release.release);
const raw=archivePath?await readFile(archivePath,'utf8'):(await coldResumeFixture()).raw;
const snapshot=readArchive(raw).bundle.run;
assert.ok(snapshot?.config.campaignMap&&snapshot.state.phase==='reward');
const world=new World({seed:snapshot.config.seed,race:snapshot.config.race,difficulty:snapshot.config.difficulty,
 terrain:campaignTerrain(snapshot.config.campaignMap),endlessTerrain:new FlatTerrain()});
world.restoreRun(snapshot);
const identityBefore=world.captureRun();
const restored=await observe(snapshot,world,true);
const departure=await observe(snapshot,world,false);
const history=await observe(withoutHistoricalScan(snapshot),world,true);
for(const key of history.models.keys())assert.ok(restored.models.has(key));
const historyOnly=diff(restored.models.keys(),history.models.keys());
const fullFiles=modelFiles(restored.models), nextFiles=modelFiles(departure.models);
type FileInfo={sha256:string;bytes:number};
const files=(ids:string[])=>{
 const result=new Map<string,number>();
 for(const id of ids){
  const asset=manifest.assets[id];
  const file:FileInfo=asset?.variants?.[tier]??asset;
  assert.ok(file&&/^[0-9a-f]{64}$/.test(file.sha256)&&Number.isFinite(file.bytes),id);
  if(result.has(file.sha256))assert.equal(result.get(file.sha256),file.bytes,id);
  result.set(file.sha256,file.bytes);
 }
 return result;
};
const full=files(fullFiles),next=files(nextFiles),extra=diff(full.keys(),next.keys());
const restoreOnly=diff(restored.models.keys(),departure.models.keys());
const opening=openingPreloadModels(snapshot.config.race,snapshot.config.frozenTalents.levels);
const ownFamilies=new Set<string>(FAMILIES_BY_RACE[snapshot.config.race]);
// These are positive witnesses at this shop, not an exhaustive predictor of
// future refreshes, equipment, drops, branch cards or production changes.
const openingExtras=restoreOnly.filter(key=>opening.has(key)).map(key=>{
 const family=restored.models.get(key)!;
 const own=ownFamilies.has(family);
 return {key,family,registered:world.expedition.familySlots.includes(family as FamilyId),
  productionAvailable:own&&world.isFamilyAvailable(family as FamilyId),
  supplyResearchAndFacility:own&&supplyUnlocked(world,family as FamilyId,2)};
});
const stage=snapshot.state.battlefield.mode==='endless'?18:Math.min(18,snapshot.state.stage+1);
const mix=CAMPAIGN18_STAGES[stage-1].mix, identities=snapshotIdentityModels(snapshot);
const alive=new Set([...world.entities.values()].filter(u=>u.hp>0).map(u=>u.unitType));
const groups=Object.fromEntries(ENDLESS.bossTypes.map(type=>[type,{
  alive:alive.has(type),identity:identities.has(type),campaignMix:mix[type]>0,
  onRestore:restored.models.has(type),onDeparture:departure.models.has(type),
 }]));
const projectionEffects = snapshotEquipmentEffects(snapshot)
 .filter(effect=>['phantom','phase','recall_phantom'].includes(effect.key))
 .map(effect=>effect.key);
assert.deepEqual(world.captureRun(),identityBefore);
console.log(JSON.stringify({app:release.appBuildId,resource:release.release,tier,archive:digest(raw),stage:snapshot.state.stage,
 round:snapshot.state.endless?.round,phase:snapshot.state.phase,tick:snapshot.state.tick,
 restoreModels:restored.models.size,departureModels:departure.models.size,
 restoreOnly,departureOnly:diff(departure.models.keys(),restored.models.keys()),
 restoreOnlyModelFiles:extra.length,restoreOnlyEncodedModelBytes:extra.reduce((n,id)=>n+full.get(id)!,0),
 historyOnlyModels:historyOnly,historyOnlySources:diff(restored.sources,history.sources),historyOnlyHeroes:diff(restored.heroes,history.heroes),
 commonSources:[restored.sources.size,departure.sources.size],commonHeroes:[...restored.heroes].sort(),
 restoreOnlySources:diff(restored.sources,departure.sources),departureOnlySources:diff(departure.sources,restored.sources),
 restoreStatic:[...restored.staticAssets].sort(),bossFamilies:groups,
 sourceWindow:world.rewardRound,currentSquads:world.expedition.familySlots,openingExtras,
 equippedProjectionEffects:[...new Set(projectionEffects)].sort(),liveProjections:world.starship.projections.size},null,2));
