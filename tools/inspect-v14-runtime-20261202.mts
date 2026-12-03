import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {World} from '../src/simulation/world';
import {branches,prepare} from './lib/nine-encounter-setup.mts';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {prepareArmedField} from '../src/simulation/combat/armed-fields';
import {newArmedSupport} from '../src/simulation/combat/armed-support-state';
import {tickDetection} from '../src/simulation/combat/expedition-combat';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {SaveRepository} from '../src/persistence/save-repository';
import {RunSession} from '../src/app/run-session';

if(process.argv[2]==='pickup-worker'){
 const world=new World({race:'terran',seed:17,terrain:campaignTerrain(chooseCampaignMap(17))});
 assert.ok(world.start());
 const mode=process.argv[3];
 const snapshot=world.captureRun();
 if(mode==='invalid')snapshot.state.fieldEvents.nextPickup=-1e20;
 const archive=writeArchive({profile:world.permanentProfile.exportJSON(),run:snapshot});
 world.restoreRun(readArchive(archive).bundle.run!);
 world.paused=false;
 console.log(mode+' archive restored; stepping');
 world.step();
 console.log(mode+' stepped to tick '+world.tick);
}else if(process.argv[2]==='pickup'){
 for(const mode of ['normal','invalid']){
  const child=spawn(process.execPath,['--import','tsx',process.argv[1],'pickup-worker',mode],{stdio:['ignore','pipe','inherit']});
  let out='',timedOut=false;
  const timer=setTimeout(()=>{timedOut=true;child.kill();},12000);
  child.stdout.setEncoding('utf8').on('data',line=>{out+=line;});
  const [code]=await once(child,'exit');
  clearTimeout(timer);
  console.log(JSON.stringify({mode,code,timedOut,out:out.trim()}));
  assert.match(out,/archive restored; stepping/);
  if(mode==='normal')assert.ok(!timedOut&&out.includes('stepped to tick 1'));
  else assert.ok(timedOut&&!out.includes('stepped to tick'));
 }
}else if(process.argv[2]==='counts'){
 for(const count of [48,96,192]){
  const world=new World({race:'terran',seed:17,waves:false,terrain:false,obstacles:[]});
  assert.ok(world.start());
  const armed=world.expedition.support.armed??=newArmedSupport();
  armed.ranks.P03=1;
  for(let i=0;i<count;i++)world.addUnit('zergling','zerg',Math.sin(i)*9,Math.cos(i*.9)*9);
  const original=Math.hypot;
  let calls=0;
  Math.hypot=(...args)=>{calls++;return original(...args);};
  try{
   const fields=prepareArmedField(world,'P03','probe');
   assert.ok(fields?.length);
   console.log(JSON.stringify({count,casts:fields.length,hypotCalls:calls}));
  }finally{Math.hypot=original;}
 }
 const world=new World({race:'terran',seed:17,waves:false,terrain:false,obstacles:[]});
 assert.ok(world.start());world.stage=4;
 for(let i=0;i<100;i++){
  const detector=world.addUnit('zergling','zerg',0,4);
  detector.detector=true;
  tickDetection(world);
  world.hit(detector,1e9,[],1,'terran');
  world.entities.delete(detector.id);
  world.time+=20;
  tickDetection(world);
 }
 console.log(JSON.stringify({deadDetectorCooldowns:Object.keys(world.expedition.enemyScanReady).length}));
 assert.equal(Object.keys(world.expedition.enemyScanReady).length,100);
}else if(process.argv[2]==='backup'){
 const terrain=campaignTerrain(chooseCampaignMap(17));
 const world=new World({race:'terran',seed:17,terrain});
 assert.ok(world.start());
 const snapshot=world.captureRun();
 const pack=(run:typeof snapshot)=>writeArchive({profile:world.permanentProfile.exportJSON(),run});
 const good=pack(snapshot);
 const bad=pack({...snapshot,map:'mismatched-map'});
 const repository=new SaveRepository({read:async()=>[bad,good,null],commit:async()=>{}});
 const selected=await repository.load();
 assert.equal(selected.raw,bad);
 const recipient=new World({race:'terran',seed:17,terrain});
 const session=new RunSession(recipient,repository,{run:selected.bundle!.run,savedAt:selected.savedAt,notice:selected.notice});
 assert.ok(session.saveFailed&&!session.canResume);
 recipient.restoreRun(readArchive(good).bundle.run!,true);
 console.log(JSON.stringify({goodValid:true,primarySelected:true,canResume:session.canResume,error:session.message}));
}else if(process.argv[2]==='gundam'){
 const {w,deck}=prepare({branch:'doomsday',seed:17,difficulty:'normal',points:12,alt:false,kit:true});
 assert.equal(deck.orange,'M-O02');
 const gundams=()=>w.allies().filter(unit=>unit.temporaryKind==='doomsday-gundam'&&unit.hp>0);
 const [original]=gundams();
 assert.ok(original);
 assert.equal(w.familySeatCount('thor'),0);
 const before={...w.wallet};
 assert.equal(w.expedition.ledger.length,0);
 w.hit(original,1e9,[],1,'zerg');
 assert.equal(gundams().length,0);
 const departed=w.tick;
 w.paused=true;
 for(let i=0;i<30;i++)w.step();
 assert.equal(w.tick,departed);
 w.paused=false;
 w.endStage();
 const archive=writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun(),equipment:w.starship.account});
 w.restoreRun(readArchive(archive).bundle.run!);
 if(w.rewardRound==='building')assert.ok(w.skipDevelopment());
 assert.ok(w.finishIntermission());
 w.paused=false;
 for(let i=0;i<3599;i++)w.step();
 assert.equal(w.tick-departed,3599);
 assert.equal(gundams().length,0);
 w.step();
 assert.equal(w.tick-departed,3600);
 assert.equal(gundams().length,1);
 assert.notEqual(gundams()[0].id,original.id);
 assert.equal(w.familySeatCount('thor'),0);
 assert.equal(w.expedition.ledger.length,0);
 console.log(JSON.stringify({granted:original.id,returned:gundams()[0].id,tick:w.tick,stage:w.stage,fromWallet:before,toWallet:w.wallet,orders:0}));
}else{
 const requested=process.argv[2];
 for(const branch of requested?branches.filter(branch=>branch===requested):branches){
  const {w,deck}=prepare({branch,seed:17,difficulty:'normal',points:12,alt:false,kit:true});
  const target=w.addUnit('ultralisk','zerg',0,5,1,'boss');
  target.hp=target.maxHp=100000;
  target.stoppedUntil=target.nextShotAt=1e6;
  const hp=target.hp;
  for(let i=0;i<240;i++)w.step();
  assert.equal(w.tick,240,branch);
  const stage=w.stage;
  w.endStage();
  assert.equal(w.phase,'reward',branch);
  const archive=writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun(),equipment:w.starship.account});
  w.restoreRun(readArchive(archive).bundle.run!);
  if(w.rewardRound==='building')assert.ok(w.skipDevelopment(),branch);
  assert.ok(w.finishIntermission(),branch);
  w.paused=false;
  assert.equal(w.stage,stage+1,branch);
  for(let i=0;i<30;i++)w.step();
  assert.ok(w.tick>240,branch);
  console.log(JSON.stringify({branch,deck,combatDamage:hp-target.hp,nextStage:w.stage,tick:w.tick,archiveBytes:Buffer.byteLength(archive)}));
 }
}
