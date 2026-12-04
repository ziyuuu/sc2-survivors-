import assert from 'node:assert/strict';
import test from 'node:test';
import {campaignWaveModelFamilies,deferredSpecialWaveModels,endlessWaveModelFamilies,pendingWaveModelFamilies} from '../src/app/wave-model-preload';
import {modelPreloadAssets} from '../src/app/race-preload';
import {campaign18Schedule,campaign18StageConfig,CAMPAIGN18_STAGES} from '../src/data/campaign18';
import {endlessWaveTemplate,endlessRoundDuration,initialEndlessPacing} from '../src/data/endless';
import {mixCampaignWaves} from '../src/data/mixed-waves';
import {planZergCampaign} from '../src/data/zerg-six-encounters';
import {BattleRenderer} from '../src/render/scene/battle-renderer';
import {createContentPlan} from '../src/simulation/progression/run-content';
import {World} from '../src/simulation/world';

const seed=112611;
function campaign(){
 const world=new World({seed,race:'protoss'});
 assert.ok(world.start(undefined,createContentPlan(seed,'protoss','normal')));
 world.stage=2;
 world.endStage();
 return world;
}
function renderer(world:World,ensure:(key:string)=>Promise<boolean>){
 return Object.assign(Object.create(BattleRenderer.prototype),{
  world,gpu:new Map(),modelErrors:[],retainRequiredUnits:()=>{},syncMap:()=>{},
  prepareArmedFortAssets:async()=>{},prepareEquipmentFortAssets:async()=>{},
  prepareCommonAssets:async()=>{},prepareRescueAssets:async()=>{},prepareMissionAssets:async()=>{},
  psionicScene:{prepare:async()=>{},prepareArchon:async()=>{}},ensureUnitVariant:ensure,
 }) as BattleRenderer;
}

test('stage three includes the experience roach before the first ordinary wave',()=>{
 const stage=3,config=campaign18StageConfig(stage,'normal');
 const waves=mixCampaignWaves(campaign18Schedule(config,seed).waves,stage,'normal',seed);
 const roach=planZergCampaign(stage,'normal',waves,config.durationSeconds).experience.find(birth=>birth.type==='roach');
 assert.equal(CAMPAIGN18_STAGES[2].mix.roach,0);
 assert.equal(roach?.at,6.025);
 assert.ok(roach.at<waves[0].at);
 const roster=campaignWaveModelFamilies(stage,'normal',seed,true);
 assert.deepEqual(roster,new Set(['zergling','roach','baneling']));
 assert.deepEqual(campaignWaveModelFamilies(1,'normal',seed,true),new Set(['zergling']));
 for(const id of ['model.roach','model.roach.death'])assert.ok(modelPreloadAssets([...roster].map(type=>[type,type] as const)).includes(id));
});

test('campaign preparation covers seeded wave members and experience births on every stage',()=>{
 for(const difficulty of ['easy','normal','hard','hell'] as const)for(let stage=1;stage<=18;stage++){
  const config=campaign18StageConfig(stage,difficulty),plan=campaign18Schedule(config,seed);
  const waves=mixCampaignWaves(plan.waves,stage,difficulty,seed),roster=campaignWaveModelFamilies(stage,difficulty,seed,true);
  const {mothers,experience}=planZergCampaign(stage,difficulty,waves,config.durationSeconds);
  for(const entry of [...waves.flatMap(wave=>wave.members??[]),...mothers,...experience,...plan.specials])
   assert.ok(roster.has(entry.type),`${difficulty}/${stage}/${entry.type}`);
 }
});

test('shop arrival keeps its preparation scope; actual departure waits for the extra model without advancing the run',async()=>{
 const world=campaign(),snapshot=world.captureRun();
 const ready=new Set<string>();
 const view=renderer(world,async key=>{ready.add(key);return true;});
 await view.prepareSnapshotAssets(snapshot);
 assert.ok(ready.has('zealot'));
 assert.deepEqual(world.captureRun(),snapshot);

 let queued!:()=>void,finish!:(ok:boolean)=>void;
 const queuedRoach=new Promise<void>(resolve=>{queued=resolve;});
 const roachReady=new Promise<boolean>(resolve=>{finish=resolve;});
 const depart=renderer(world,key=>{
  if(key==='roach'){queued();return roachReady;}
  return Promise.resolve(true);
 });
 let gatePassed=false;
 const departure=depart.prepareCurrentAssets(undefined,true).then(()=>{gatePassed=true;});
 await queuedRoach;
 assert.equal(gatePassed,false);
 assert.deepEqual(world.captureRun(),snapshot);
 finish(true);
 await departure;

 const control=campaign();
 control.restoreRun(snapshot);
 for(const w of [world,control]){
  while(w.phase==='reward')assert.ok(w.skipReward());
  for(let step=0;step<720;step++)w.step();
 }
 assert.equal(world.stage,3);
 assert.equal(world.tick,720);
 assert.deepEqual(world.captureRun(),control.captureRun());
});

test('a restored battle prepares queued members before returning to combat',async()=>{
 const world=campaign();
 while(world.phase==='reward')assert.ok(world.skipReward());
 const snapshot=world.captureRun(),ready=new Set<string>();
 assert.ok(pendingWaveModelFamilies(snapshot.state).has('roach'));
 await renderer(world,async key=>{ready.add(key);return true;}).prepareSnapshotAssets(snapshot);
 assert.ok(ready.has('roach'));
 assert.deepEqual(world.captureRun(),snapshot);
});

test('special entry prepares delayed spawn families through its existing loading gate',()=>{
 assert.deepEqual(deferredSpecialWaveModels('crossing'),['roach','zergling']);
 assert.deepEqual(deferredSpecialWaveModels('dodge'),['baneling']);
 assert.deepEqual(deferredSpecialWaveModels('arena'),[]);
 assert.deepEqual(deferredSpecialWaveModels('resources'),[]);
 const world=campaign(),requested:string[]=[];
 const view=renderer(world,async key=>{requested.push(key);return true;});
 Object.assign(view,{
  initialAssetsLoaded:true,requiredFamilies:()=>[],rosterTick:-1,
 });
 Object.assign(world.specialStages,{active:{kind:'dodge',phase:'loading'}});
 view.prepareRosterAssets();
 assert.ok(requested.includes('baneling'));
 assert.equal(requested.includes('roach'),false);
});

test('endless roster spans later wave windows without consuming the saved pacing cursor',()=>{
 const round=300;
 const pacing={...initialEndlessPacing('hell'),duration:endlessRoundDuration(round),roundStart:210000,mainBefore:45000,nextWaveIndex:128};
 const before=structuredClone(pacing);
 const models=endlessWaveModelFamilies(round,'hell',pacing);
 for(const start of [0,128,256])for(const wave of endlessWaveTemplate(seed,round,'hell',pacing,start))
  for(const {type} of wave.members??[])assert.ok(models.has(type),type);
 assert.deepEqual(pacing,before);
 assert.equal(models.has('marine'),false);
});
