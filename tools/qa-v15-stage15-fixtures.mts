import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {encodeGraph} from '../src/persistence/graph-codec';
import {SaveRepository, type SaveBackend} from '../src/persistence/save-repository';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {newEquipmentAccount} from '../src/simulation/starship/inventory';
import {World} from '../src/simulation/world';
import {installNaturalDriver} from './qa-v15-natural-player';
import {TERRAN_PATHS} from './qa-terran-budget.mts';

const execute = promisify(execFile);
const out = path.resolve(process.argv[2] ?? 'reports/local/v15-stage15-20261208/fixtures');
const seed = 7, map = chooseCampaignMap(seed);
const runId = '2113bdbb-74ed-4b07-b8a3-57cd08de470a';
const archivedAt = 1796688000000;
const sha = (raw: string) => createHash('sha256').update(raw).digest('hex');
const graphSha = (value:unknown) => sha(JSON.stringify(encodeGraph(value)));
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);

class MemorySlots implements SaveBackend {
 private slots: (string|null)[] = [null,null,null];
 async read() {return this.slots.slice();}
 async commit(raw:string, expected?:unknown) {
  assert.equal(expected,this.slots[0]);
  this.slots=[raw,this.slots[0],this.slots[1]];
 }
}
function makeWorld() {
 return new World({race:'terran',seed,difficulty:'easy',waves:true,terrain:campaignTerrain(map),
  endlessTerrain:new FlatTerrain(),obstacles:[],equipmentAccount:newEquipmentAccount(seed)});
}
const accountRaw = (await execute(process.execPath,['--import','tsx','tools/qa-v15-natural-route.mts','account',String(seed)],
 {maxBuffer:4*1024*1024,windowsHide:true})).stdout;
const account = readArchive(accountRaw).bundle;
assert.ok(account.equipment && !account.run && !account.equipment.run);
const world = makeWorld();
world.starship.account=structuredClone(account.equipment);
assert.ok(world.starship.enabled && world.permanentProfile.importJSON(account.profile));
const initial = {run:null,savedAt:0,notice:''} as const;
const session = new RunSession(world,new SaveRepository(new MemorySlots()),initial);
const player = installNaturalDriver(world,TERRAN_PATHS.bio,()=>true,seed,true);
const ticket = session.prepareNewRun('terran','easy',world.permanentProfile.activePresetFor('terran'),null,map);
const uuid = Object.getOwnPropertyDescriptor(crypto,'randomUUID');
Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>runId});
try {assert.ok(session.commitNewRun(ticket.id,'scenario-ready','scenario-ready'),session.message);}
finally {if(uuid) Object.defineProperty(crypto,'randomUUID',uuid); else Reflect.deleteProperty(crypto,'randomUUID');}
assert.equal(world.runConfig?.contentPlan?.seed,seed);

const files = [];
const stages = [];
const specialTransitions = [];
let previousSpecial = '', idle = 0, iterations = 0;
await fs.mkdir(out,{recursive:true});
while (world.stage<=16 && iterations++<130000) {
 const special=world.specialStages.active;
 const signature=special ? special.kind+'/'+special.phase : '';
 if(signature!==previousSpecial) {
  specialTransitions.push({stage:world.stage,tick:world.tick,phase:signature||null});
  previousSpecial=signature;
 }
 if(world.phase==='reward') {
  assert.equal(player.poll(),'skip');
  assert.equal(world.rewardRound,'random');
  assert.ok(!world.requiresPlayerDecision && !world.specialStages.active);
  const {stage,tick}=world;
  stages.push({stage,tick,shots:world.stats.shots,rng:world.rngState,fighters:player.report().fighters,
   heroes:[...world.heroes].map(([id,h])=>[id,h.rank]),branch:world.expedition.build?.main});
  console.log(JSON.stringify(stages.at(-1)));
  if(stage===14 || stage===16) {
   const {bundle} = readArchive(session.exportJSON());
   assert.ok(bundle.run && bundle.equipment);
   assert.equal(bundle.run.state.runId,runId);
   assert.equal(bundle.run.state.tick,tick);
   assert.equal(bundle.run.state.rngState,world.rngState);
   const raw=writeArchive(bundle,archivedAt);
   const target = makeWorld();
   const restore = new RunSession(target,new SaveRepository(new MemorySlots()),initial);
   const inspection = restore.inspectSave(raw);
   const preview=restore.prepareLoad(raw);
   assert.equal(preview.source,'import');
   assert.ok(restore.commitLoad(preview.id,'restore-ready','restore-ready'),restore.message);
   const restored=readArchive(restore.exportJSON()).bundle;
   assert.deepEqual(restored.equipment,bundle.equipment);
   assert.deepEqual(restored.shopProgress,bundle.shopProgress);
   assert.ok(restored.run && inspection.bundle.run);
   const fields=['stage','tick','rngState','rewardRound','rewards','wallet','expedition','heroes','stats','entities','runConfig'] as const;
   const fieldMatches=Object.fromEntries(fields.map(key=>[key,graphSha(restored.run!.state[key])===graphSha(bundle.run!.state[key])]));
   assert.ok(Object.values(fieldMatches).every(Boolean),JSON.stringify(fieldMatches));
   assert.ok(target.finishIntermission());
   assert.equal(target.stage,stage+1);
   assert.equal(target.phase,'battle');
   const filename=path.join(out,`stage-${stage}-final.json`);
   await fs.writeFile(filename,raw,{flag:'wx'});
   files.push({filename,stage,tick,sha256:sha(raw),fullStateSha256:graphSha(bundle.run.state),
    archivedAt,bytes:Buffer.byteLength(raw),fieldMatches});
   if(stage===16) break;
  }
  assert.ok(world.finishIntermission());
  continue;
 }
 assert.equal(world.phase,'battle');
 const before=world.tick;
 world.step();
 idle=world.tick===before && !special && !world.specialStages.active && world.phase==='battle' ? idle+1:0;
 assert.ok(idle<=10,JSON.stringify({stage:world.stage,tick:world.tick,decision:world.requiresPlayerDecision}));
}
player.dispose();
assert.deepEqual(stages.map(x=>x.stage),Array.from({length:16},(_,i)=>i+1));
assert.deepEqual(files.map(f=>f.stage),[14,16]);
const sourceHead=(await execute('git',['rev-parse','HEAD'],{windowsHide:true})).stdout.trim();
const sourceChanges=(await execute('git',['status','--short','--','src'],{windowsHide:true})).stdout.trim();
const result={sourceHead,sourceChanges,seed,runId,accountSha256:sha(accountRaw),files,stages,specialTransitions,
 browserMeasured:false};
await fs.writeFile(path.join(out,'fixture-manifest.json'),JSON.stringify(result,null,2),{flag:'wx'});
console.log(JSON.stringify(result));
