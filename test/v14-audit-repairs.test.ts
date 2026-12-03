import {test} from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {BattleRenderer} from '../src/render/scene/battle-renderer';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {tickFieldPickups} from '../src/simulation/field-events/pickups';
import {beginSpecialStage,enterSpecialTicket,markSpecialReady,tickSpecialEntrance} from '../src/simulation/special-stages/runtime';
import {abortSpecialPreparation} from '../src/simulation/special-stages/bridge';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {SaveRepository} from '../src/persistence/save-repository';
import {tickDetection} from '../src/simulation/combat/expedition-combat';
import {prepareArmedField} from '../src/simulation/combat/armed-fields';
import {newArmedSupport} from '../src/simulation/combat/armed-support-state';
import {ARMED_CARD_BY_ID} from '../src/data/terran-armed-support';

function field(){
 const w=new World({seed:17,terrain:new FlatTerrain(),obstacles:[],difficulty:'hard'});
 assert.ok(w.start());w.stage=4;w.prepareStage();return w;
}

test('pickup clocks reject broken checkpoints, retain legitimate beats and recover without retroactive rolls',()=>{
 const w=field(),snapshot=w.captureRun();
 for(const next of [-1e20,-20,0,21,100]){
  snapshot.state.fieldEvents.nextPickup=next;
  assert.throws(()=>readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:snapshot})),/拾取物时钟/);
 }
 let rolls=0;w.random=()=>{rolls++;return .99;};
 w.fieldEvents.nextPickup=-1e20;w.stageElapsed=40;tickFieldPickups(w);
 assert.equal(rolls,0);assert.equal(w.fieldEvents.nextPickup,60);
 w.stageElapsed=100;tickFieldPickups(w);assert.equal(rolls,3);assert.equal(w.fieldEvents.nextPickup,120);
 w.stageElapsed=320;tickFieldPickups(w);
 assert.equal(rolls,11);assert.equal(w.fieldEvents.nextPickup,280);
 tickFieldPickups(w);assert.equal(rolls,14);assert.equal(w.fieldEvents.nextPickup,340);
 const good=readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()}));
 w.restoreRun(good.bundle.run!);w.paused=false;w.step();assert.equal(w.tick,1);
});

test('fallback selects a fully restorable map before adopting profile, and preserves primary for write CAS',async()=>{
 const w=field(),snapshot=w.captureRun(),profile=w.permanentProfile.exportJSON();
 const good=writeArchive({profile,run:snapshot}),bad=writeArchive({profile,run:{...snapshot,map:'obsolete-map'}});
 const repo=new SaveRepository({read:async()=>[bad,good,null],commit:async(_raw,expected,options)=>{
  assert.equal(expected,bad);assert.equal(options?.recovering,true);
 }});
 const loaded=await repo.load(b=>{if(b.run)w.checkArchivedRun(b.run);});
 assert.equal(loaded.raw,good);assert.match(loaded.notice,/备份/);
 await repo.commit(good);
});

test('map preparation rollback restores frozen normal world and entrance, consumes only on readiness',()=>{
 for(const source of ['ticket','portal'] as const){
  const w=field(),s=w.specialStages,entities=w.entities,terrain=w.terrain,account=w.starship.account,clock=w.time;
  if(source==='ticket')s.ticket={kind:'crossing',claimed:true,stage:w.stage};
  else s.portal={kind:'crossing',point:{...w.anchor},until:w.time+30};
  const enter=()=>source==='ticket'?enterSpecialTicket(w):beginSpecialStage(w,'crossing','portal');
  assert.ok(enter());const first=s.active!.id;
  assert.equal(s.used.size,0);
  assert.equal(abortSpecialPreparation(w,first+'-stale'),false);
  assert.ok(abortSpecialPreparation(w,first));
  assert.equal(w.entities,entities);assert.equal(w.terrain,terrain);assert.equal(w.starship.account,account);
  assert.equal(w.time,clock);assert.equal(w.paused,false);assert.equal(s.used.size,0);
  tickSpecialEntrance(w);assert.equal(s.active,null);
  assert.ok(enter());assert.notEqual(s.active!.id,first);assert.ok(markSpecialReady(w));
  assert.deepEqual([...s.used],[w.stage]);assert.equal(s.ticket,null);assert.equal(s.portal,null);
  assert.equal(markSpecialReady(w),false);assert.equal(abortSpecialPreparation(w,s.active!.id),false);
 }
});

test('detection prunes removed generations and preserves a live scanner cooldown, including restore',()=>{
 const w=field(),unit=w.addUnit('zergling','zerg',0,4);unit.detector=true;tickDetection(w);
 const ready=w.expedition.enemyScanReady[unit.id];assert.ok(ready>0);
 w.expedition.enemyScanReady[999999]=99;
 w.restoreRun(w.captureRun());assert.equal(w.expedition.enemyScanReady[999999],undefined);assert.equal(w.expedition.enemyScanReady[unit.id],ready);
 w.entities.delete(unit.id);tickDetection(w);assert.equal(w.expedition.enemyScanReady[unit.id],undefined);
 const retired:number[]=[];
 for(let generation=0;generation<100;generation++){
  const detector=w.addUnit('zergling','zerg',0,4);retired.push(detector.id);detector.detector=true;tickDetection(w);
  assert.ok(w.expedition.enemyScanReady[detector.id]>w.time);
  w.hit(detector,1e9,[],1,'terran');w.entities.delete(detector.id);w.time+=20;tickDetection(w);
 }
 assert.deepEqual(retired.filter(id=>id in w.expedition.enemyScanReady),[]);
});

test('idle roster checks reuse a settled frame and recheck on simulation, roster or GPU changes',()=>{
 const w=field(),view=Object.create(BattleRenderer.prototype);let scans=0,maps=0;
 Object.assign(view,{initialAssetsLoaded:true,world:w,modelErrors:[],gpu:new Map(),cacheEpoch:0,contextEpoch:0,
  syncMap:()=>{maps++;},requiredFamilies:()=>{scans++;return [];},ensureUnitVariant:()=>{}});
 for(let i=0;i<20;i++)view.prepareRosterAssets();
 assert.equal(scans,1);assert.equal(maps,20);
 w.tick++;view.prepareRosterAssets();w.changed();view.prepareRosterAssets();view.cacheEpoch++;view.prepareRosterAssets();view.contextEpoch++;view.prepareRosterAssets();
 assert.equal(scans,5);
});

test('P03 target ordering matches original density, weapon DPS and ID, with at most one check per pair',()=>{
 for(const n of [48,96,192]){
  const w=new World({seed:17,race:'terran',waves:false,terrain:false,obstacles:[]});assert.ok(w.start());
  (w.expedition.support.armed??=newArmedSupport()).ranks.P03=1;
  const units=Array.from({length:n},(_,i)=>w.addUnit('zergling','zerg',Math.sin(i)*9,Math.cos(i*.9)*9));
  const {radius,count}=ARMED_CARD_BY_ID.P03.params,dist=(a:typeof units[number],b:typeof a)=>Math.hypot(a.x-b.x,a.z-b.z);
  const density=(a:typeof units[number])=>units.filter(b=>dist(a,b)<=2*radius).length;
  const center=units.slice().sort((a,b)=>density(b)-density(a)||b.weaponDamage/b.attackPeriod-a.weaponDamage/a.attackPeriod||a.id-b.id)[0];
  const expected=units.filter(u=>dist(u,center)<=2*radius).sort((a,b)=>dist(a,center)-dist(b,center)||a.id-b.id).slice(0,count).map(u=>u.id);
  const hypot=Math.hypot;let calls=0;
  try{Math.hypot=(...v)=>{calls++;return hypot(...v);};assert.deepEqual(prepareArmedField(w,'P03','audit')?.map(f=>f.target?.id),expected);}
  finally{Math.hypot=hypot;}
  assert.ok(calls<=n*(n-1)/2+3*n);console.log('P03 '+n+' enemies: '+calls+' distance calls');
 }
});

test('archive-only startup checks the real map and special state without copying the decoded run',t=>{
 const w=field(),snapshot=w.captureRun(),profile=w.permanentProfile.exportJSON();
 const run=readArchive(writeArchive({profile,run:snapshot})).bundle.run!;
 const clone=t.mock.method(globalThis,'structuredClone');
 w.checkArchivedRun(run);assert.ok(clone.mock.calls.every(call=>call.arguments[0]!==run));
 assert.throws(()=>w.checkArchivedRun({...run,map:'old-map'}),/地图/);
 assert.throws(()=>w.checkArchivedRun({...run,specials:{...run.specials,serial:.5}}),/技能/);
 assert.equal(w.tick,0);
});

test('render counters include contact and all postprocessing passes, retaining the last displayed frame during warmup',()=>{
 const stats={calls:0,triangles:0};
 const info={autoReset:true,render:stats,reset(){stats.calls=0;stats.triangles=0;}};
 function draw(faces:number){if(info.autoReset)info.reset();stats.calls++;stats.triangles+=faces;}
 const view={renderer:{info,getPixelRatio:()=>1},displayedFrame:{calls:0,triangles:0},world:{},sceneShadows:{prepare(){}},preparePresentationSize(){},
  contact:{render(){draw(10);}},heroComposer:{render(){draw(20);draw(2);}}};
 const render=(BattleRenderer.prototype as any).renderScene.bind(view);
 render();assert.deepEqual(view.displayedFrame,{calls:3,triangles:32});assert.equal(info.autoReset,true);
 view.heroComposer.render=()=>draw(1);
 render(false);assert.deepEqual(view.displayedFrame,{calls:3,triangles:32});
 render();assert.deepEqual(view.displayedFrame,{calls:2,triangles:11});
 view.heroComposer.render=()=>{throw Error('frame aborted');};
 assert.throws(()=>render(),/frame aborted/);assert.equal(info.autoReset,true);assert.deepEqual(view.displayedFrame,{calls:2,triangles:11});
});

test('corrupt periodic time is rejected by the archive reader before selecting a healthy backup',async()=>{
 const w=field(),a=w.allies()[0],status=w.statuses.apply(a.id,a.id,'corruption',.2,4,w.time);
 status.periodic={damage:2,owner:'zerg',interval:1,nextTick:w.time+1};
 const run=w.captureRun(),profile=w.permanentProfile.exportJSON(),good=writeArchive({run,profile});
 const periodic=run.statuses.entries[0];
 periodic.startsAt+=8;periodic.until+=8;periodic.periodic!.nextTick+=8;
 const bad=writeArchive({run,profile});
 assert.throws(()=>readArchive(bad),/持续腐蚀/);
 const repo=new SaveRepository({read:async()=>[bad,good,null],commit:async()=>{}});
 const result=await repo.load(bundle=>{if(bundle.run)w.checkArchivedRun(bundle.run);});
 assert.equal(result.raw,good);assert.match(result.notice,/备份/);
});
