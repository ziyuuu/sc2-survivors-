/** Rebuild a legal late campaign checkpoint using the same seed and account as the natural run. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {World} from '../src/simulation/world';
import {installNaturalDriver} from './qa-v15-natural-player';
import {TERRAN_PATHS} from './qa-terran-budget.mts';

const [mode, destination] = process.argv.slice(2);
assert.ok(mode==='--rebuild'&&destination,'Pass --rebuild <path in reports/local> during an exclusive CPU window');
const root=await fs.realpath('reports/local'), out=path.resolve(destination), name=path.basename(out);
assert.equal(await fs.realpath(path.dirname(out)),root);
assert.match(name,/^v15-late-stage17-[a-z\d-]+\.json$/i);
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const seed=7, account=execFileSync(process.execPath,['--import','tsx','tools/qa-v15-natural-route.mts','account',String(seed)],
 {encoding:'utf8',windowsHide:true,maxBuffer:2*1024*1024,stdio:['ignore','pipe','ignore']});
assert.equal(sha(account),'df76c6fe285b2cd8416531c0134a9a802d86afcf7ed19258e373d862b63e44d8');
const {bundle}=readArchive(account), map=chooseCampaignMap(seed);
assert.ok(!bundle.run&&bundle.equipment);
const world=new World({race:'terran',seed,difficulty:'easy',waves:true,terrain:campaignTerrain(map),endlessTerrain:new FlatTerrain(),obstacles:[],equipmentAccount:bundle.equipment});
world.permanentProfile.importJSON(bundle.profile);
const session=new RunSession(world,null,{run:null,savedAt:0,notice:'',memoryOnly:true});
const ticket=session.prepareNewRun('terran','easy',world.permanentProfile.activePresetFor('terran'),null,map);
const player=installNaturalDriver(world,TERRAN_PATHS.bio,()=>true,seed,true);
const uuid=Object.getOwnPropertyDescriptor(crypto,'randomUUID');
Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=> '8b892d8a-7fbc-45f2-8bda-52f550b40e07'});
try {assert.ok(session.commitNewRun(ticket.id,'qa-natural','qa-natural'),session.message);}
finally {if(uuid)Object.defineProperty(crypto,'randomUUID',uuid);else Reflect.deleteProperty(crypto,'randomUUID');}
let calls=0, idle=0;
try {
 while(calls<160000){
  if(world.phase==='reward'){
   if(world.stage===17)break;
   assert.equal(player.poll(),'skip');assert.ok(world.finishIntermission());
   continue;
  }
  assert.equal(world.phase,'battle');
  const before=world.tick,special=world.specialStages.active;
  world.step();calls++;
  idle=world.tick===before&&!special&&!world.specialStages.active&&world.phase==='battle'?idle+1:0;
  assert.ok(idle<=10,JSON.stringify({stage:world.stage,tick:world.tick,decision:world.requiresPlayerDecision}));
 }
 const run=world.captureRun();
 assert.deepEqual([run.state.stage,run.state.phase,run.config.seed,run.config.contentPlan?.seed],[17,'reward',7,7]);
 const raw=writeArchive({profile:world.permanentProfile.exportJSON(),equipment:world.starship.account,run},1796601600000);
 const verified=readArchive(raw).bundle.run;
 assert.ok(verified&&verified.state.tick===world.tick&&verified.state.entities.size===world.entities.size);
 await fs.writeFile(out,raw,{flag:'wx'});
 console.log(JSON.stringify({out,archiveSha256:sha(raw),accountSha256:sha(account),stage:17,tick:world.tick,
  seconds:world.time,branches:world.expedition.build,allies:world.allies().length,calls,stages:player.report().stages}));
}finally{player.dispose();}
