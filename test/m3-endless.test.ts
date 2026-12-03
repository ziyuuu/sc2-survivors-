import test from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {ENDLESS_ENTRANCES,endlessConfig,endlessWaveTemplate,endlessRoundDuration} from '../src/data/endless';
import {writeArchive,readArchive} from '../src/persistence/archive';
import {SaveRepository,type SaveBackend} from '../src/persistence/save-repository';
import {campaign18Schedule,campaign18StageConfig} from '../src/data/campaign18';

function victorious(){const w=new World({sandbox:true,waves:false,terrain:false,obstacles:[],seed:41,endlessTerrain:new FlatTerrain()});assert.ok(w.start());w.stage=18;w.prepareStage();w.hive!.hp=0;const event=campaign18Schedule(campaign18StageConfig(18,w.difficulty),41).specials[0],boss=(w as any).spawnCampaignSpecial(event);assert.ok(boss);w.hit(boss,1e9,[],1,'terran');assert.equal(boss.hp,0);w.stageElapsed=w.duration;w.endStage();assert.equal(w.phase,'won');assert.equal(w.expedition.bossLootQueue.length,0);assert.equal(w.requiresPlayerDecision,false);return w;}
function prepared(){const w=victorious();assert.ok(w.chooseCampaignExit('endless'));const first=w.rewards.map(r=>r.offerId);assert.ok(w.backFromEndlessPreparation());assert.ok(w.chooseCampaignExit('endless'));assert.deepEqual(w.rewards.map(r=>r.offerId),first,'returning does not reroll offers');assert.ok(w.skipReward());assert.ok(w.skipReward());assert.equal(w.phase,'endless-ready');const revision=w.endlessEntry!.revision;assert.ok(w.backFromEndlessPreparation());assert.ok(w.chooseCampaignExit('endless'));assert.equal(w.phase,'endless-ready');assert.equal(w.endlessEntry!.revision,revision,'completed preparation is not reopened or rerolled');return w;}
function enter(w:World){const plan=w.previewEndlessTransition()!;assert.ok(plan);const token=`${plan.requestId}:${plan.expectedRevision}:${plan.mapHash}`;assert.ok(w.registerEndlessReadyToken(token));assert.ok(w.commitEndlessTransition(plan.requestId,plan.expectedRevision,token));return plan;}

test('flat field has 160 square footprint, constant height, eight safe entrances and independent 60-second rounds',()=>{
 const flat=new FlatTerrain();assert.equal(flat.height({x:50,z:-35}),0);assert.ok(flat.canOccupy({x:76,z:0},0));assert.equal(flat.canOccupy({x:76.01,z:0},0),false);
 assert.equal(ENDLESS_ENTRANCES.length,8);for(const point of ENDLESS_ENTRANCES)assert.ok(flat.canOccupy(point,2));
 const config=endlessConfig('normal');assert.equal(config.durationSeconds,60);assert.deepEqual(config.reward,[300,250]);assert.equal(config.width,160);const waves=endlessWaveTemplate(41,1,'normal');assert.equal(waves.length,4);assert.equal(waves[0].at,0);assert.equal(waves.at(-1)?.at,45);
});
test('stale or absent readiness never switches map; committed transition preserves bodies and paid pods',()=>{
 const w=prepared(),before=w.captureRun(),body=w.allies()[0],health=body.hp;const pod=w.spawnPod('marine',{x:8,z:0});const originalWallet={...w.wallet};
 const plan=w.previewEndlessTransition()!;assert.ok(plan);assert.equal(w.commitEndlessTransition(plan.requestId,plan.expectedRevision,'missing'),false);assert.equal(w.terrain instanceof FlatTerrain,false);assert.equal(w.battlefield.mode,'campaign');assert.deepEqual(w.wallet,originalWallet);
 enter(w);assert.ok(w.terrain instanceof FlatTerrain);assert.equal(w.battlefield.mapId,'endless-flat-v1');assert.equal(w.duration,60);assert.equal(w.entities.get(body.id)?.hp,health);assert.ok(w.pods.some(p=>p.id===pod.id));assert.equal(w.endlessTransitionReceipt,plan.requestId);assert.equal(w.commitEndlessTransition(plan.requestId,plan.expectedRevision,`${plan.requestId}:${plan.expectedRevision}:${plan.mapHash}`),false);
 assert.equal(before.state.battlefield.mode,'campaign');assert.equal(w.fortifications.size,5);
 const copy=new World({sandbox:true,waves:false,terrain:false,obstacles:[],seed:41,endlessTerrain:new FlatTerrain()});copy.restoreRun(w.captureRun());assert.ok(copy.terrain instanceof FlatTerrain);assert.equal(copy.difficulty,w.difficulty);assert.equal(copy.paused,true);
});
test('multiple unresolved pods and their guards receive distinct legal flat-map positions',()=>{
 const w=prepared(),podA=w.spawnPod('marine',{x:8,z:0}),podB=w.spawnPod('marine',{x:-8,z:0}),podC=w.spawnPod('marine',{x:0,z:8});
 podA.status='active';podB.status='opening';const guard=w.addUnit('zergling','zerg',9,0);podA.guardianIds.add(guard.id);
 const plan=w.previewEndlessTransition()!;assert.ok(plan);assert.equal(plan.pods.size,3);assert.ok(plan.guards.has(guard.id));
 enter(w);const flat=w.terrain as FlatTerrain,positions=[...w.pods.map(p=>({x:p.x,z:p.z})),{x:guard.x,z:guard.z}];
 assert.equal(w.pods.length,3);assert.equal(w.entities.get(guard.id)?.hp,guard.hp);
 for(const point of positions)assert.ok(flat.canOccupy(point,1));
 for(let i=0;i<positions.length;i++)for(let j=i+1;j<positions.length;j++)assert.ok(Math.hypot(positions[i].x-positions[j].x,positions[i].z-positions[j].z)>2);
});
test('grouped round windows, actual minute awards and fourth-round development pay only once',()=>{
 const w=prepared();enter(w);const principal=w.permanentProfile.balance;
 for(let round=1;round<=5;round++){
  const duration=endlessRoundDuration(round),start=w.time;w.tick=Math.round((start+duration-.1)*60);w.time=w.tick/60;w.stageElapsed=duration-.1;
  for(let i=0;i<5;i++)w.step();assert.equal(w.phase,'battle');w.step();assert.equal(w.phase,'reward');
  assert.equal(w.permanentProfile.balance,principal+Math.floor(w.endlessElapsed/60));assert.equal(w.endlessRoundReceipts.length,round);assert.equal(w.clearReceipt?.minerals,300*duration/60);assert.equal(w.clearReceipt?.gas,250*duration/60);
  const wallet={...w.wallet};w.endStage();assert.deepEqual(w.wallet,wallet);
  assert.equal(w.rewardRound,round%4===0?'building':'random');if(round%4===0)assert.ok(w.skipReward());
  assert.ok(w.skipReward());assert.equal(w.endless?.round,round+1);assert.equal(w.duration,endlessRoundDuration(round+1));assert.equal(w.stageElapsed,0);
 }
});

test('unsupported endless snapshots are rejected without remapping',async()=>{
 const w=prepared();enter(w);const run=w.captureRun() as any;run.schema=3;delete run.state.battlefield;delete run.state.endlessEntry;delete run.state.endlessTransitionReceipt;delete run.state.endlessRoundReceipts;
 const raw=writeArchive({profile:w.permanentProfile.exportJSON(),run});assert.throws(()=>readArchive(raw),/版本不兼容/);
 const backend:SaveBackend={read:async()=>[raw,null,null],commit:async()=>{}};const loaded=await new SaveRepository(backend).load();assert.equal(loaded.bundle,null);assert.match(loaded.notice,/当前版本/);
});

test('minute rewards reject invalid cursors and pay a legitimate backlog once across reload',()=>{
 const w=prepared();enter(w);
 const profile=w.permanentProfile.exportJSON(),initial=w.captureRun(),principal=w.permanentProfile.balance;
 for(const cursor of [-1,.5,1]){
  initial.state.endlessAwardedMinutes=cursor;
  assert.throws(()=>readArchive(writeArchive({profile,run:initial})),/无尽分钟奖励/);
  assert.throws(()=>w.restoreRun(initial),/无尽分钟奖励/);
 }
 w.time+=12*60;w.tick=Math.round(w.time*60);w.step();
 assert.equal(w.endlessAwardedMinutes,8);
 assert.equal(w.permanentProfile.balance,principal+8);
 const saved=readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()})).bundle;
 w.restoreRun(saved.run!);w.paused=false;w.step();w.step();
 assert.equal(w.endlessAwardedMinutes,12);assert.equal(w.permanentProfile.balance,principal+12);
 w.endlessAwardedMinutes=-1;w.step();
 assert.equal(w.endlessAwardedMinutes,12);assert.equal(w.permanentProfile.balance,principal+12);
});
