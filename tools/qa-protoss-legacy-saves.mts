import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {RUN_SCHEMA} from '../src/simulation/persistence/run-snapshot';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';
import {applyUnity} from '../src/simulation/progression/unity-acquisition';
import {World} from '../src/simulation/world';

const historical=process.argv[2];
assert.ok(historical,'需要可以运行的 schema 29 或 30 历史源码目录');
const load=(file:string)=>import(pathToFileURL(path.resolve(historical,file)).href);
const {World:PriorWorld}=await load('src/simulation/world.ts');
const {writeArchive:priorExport}=await load('src/persistence/archive.ts');
const priorMaps=await load('src/data/campaign-map.ts');
const {applyPlague}=await load('src/simulation/progression/plague-acquisition.ts');
const {RUN_SCHEMA:priorSchema}=await load('src/simulation/persistence/run-snapshot.ts');
assert.ok(priorSchema===29||priorSchema===30);
const priorPsionic=priorSchema===30?await load('src/simulation/progression/psionic-acquisition.ts'):undefined;

for(const race of ['terran','zerg','protoss'] as const){
 const seed=291130;
 const prior=new PriorWorld({race,seed,waves:false,terrain:priorMaps.campaignTerrain(priorMaps.chooseCampaignMap(seed))});
 prior.starship.enabled=true;
 assert.ok(prior.start());
 if(race==='zerg')assert.ok(applyPlague(prior,'ZPL-W02','before-psionic'));
 if(race==='protoss'&&priorPsionic)assert.ok(priorPsionic.applyPsionic(prior,'PSI-W01','old-psionic'));
 prior.advance(.25);
 prior.wallet.minerals=2929;
 prior.wallet.gas=3030;
 const checkpoint=prior.captureRun();
 assert.equal(checkpoint.schema,priorSchema);
 assert.equal('unity' in checkpoint.state.expedition,false);
 if(priorSchema===29)assert.equal('psionic' in checkpoint.state.expedition,false);
 const bytes=priorExport({profile:prior.permanentProfile.exportJSON(),run:checkpoint,equipment:prior.starship.account});
 const restored=readArchive(bytes).bundle.run;
 assert.ok(restored);assert.equal(restored.schema,RUN_SCHEMA);
 const w=new World({race,seed,waves:false,terrain:campaignTerrain(chooseCampaignMap(seed))});
 w.starship.enabled=true;
 assert.ok(w.start());w.restoreRun(restored);
 assert.deepEqual(w.wallet,prior.wallet);assert.equal(w.expedition.race,race);
 assert.deepEqual(w.expedition.build,prior.expedition.build);
 assert.deepEqual(w.expedition.psionic,prior.expedition.psionic);
 assert.equal(w.expedition.unity,undefined);
 w.paused=false;const before=w.time;w.advance(.25);assert.ok(w.time>before);
 if(race==='protoss'){
  if(priorSchema===29)assert.ok(applyPsionic(w,'PSI-W01','after-psionic'));
  else assert.ok(applyUnity(w,'UNI-W01','after-unity'));
 }
 const saved=readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun(),equipment:w.starship.account})).bundle.run;
 assert.ok(saved);assert.equal(saved.schema,RUN_SCHEMA);
 if(race==='protoss')assert.equal(saved.state.expedition.psionic?.ranks['PSI-W01'],1);
 else assert.equal(saved.state.expedition.psionic,undefined);
 if(race==='zerg')assert.equal(saved.state.expedition.plague?.ranks['ZPL-W02'],1);
 if(race==='protoss'&&priorSchema===30)assert.equal(saved.state.expedition.unity?.ranks['UNI-W01'],1);
 else assert.equal(saved.state.expedition.unity,undefined);
 console.log(race,checkpoint.schema,'→',saved.schema,'资源、分支、续战与再次读档通过');
}
