import test from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import type {Entity} from '../src/simulation/types';
import {convertEquipmentElite,refreshEquipmentMember} from '../src/simulation/starship/members';
import {beginSpecialStage,finishSpecialStage,markSpecialReady} from '../src/simulation/special-stages/runtime';

function battlefield() {
 const w=new World({race:'zerg',seed:71207,waves:false,sandbox:true,terrain:false,obstacles:[]});
 w.start(); w.entities.clear(); w.hive=null;
 w.missions.enabled=w.encounters.enabled=w.starship.enabled=false;
 for(const group of w.expedition.building!.groups)group.enabled=false;
 w.anchor.x=w.anchor.z=0;
 return w;
}
function enemy(w:World,x:number,z=0,type:Entity['unitType']='roach') {
 const u=w.addUnit(type,'zerg',x,z);
 u.hp=u.maxHp=500;u.stoppedUntil=100;u.weaponDamage=0;
 return u;
}
function steps(w:World,n:number) {for(let i=0;i<n;i++)w.step();}

test('a wounded ordinary roach recovers underground, accepts detection and gives a retreat priority',()=>{
 const w=battlefield(),u=w.addUnit('roach','terran',0,0);
 u.hp=u.maxHp*.25;
 steps(w,100);
 assert.equal(w.visibleTo(u,'zerg'),false,'undetected underground');
 const before=u.hp;
 steps(w,50);
 assert.ok(u.hp>before+1,'burrow healing');
 w.expedition.detectionFields.push({id:w.nextId++,team:'enemy',x:u.x,z:u.z,radius:6,until:w.time+1});
 assert.ok(w.visibleTo(u,'zerg'),'scan reveals the recovering roach');
 w.input={x:1,z:0};const x=u.x;steps(w,25);
 assert.ok(u.x>x+.1,'player movement resumes');
 w.expedition.detectionFields=[];assert.ok(w.visibleTo(u,'zerg'));
});

test('a stationary baneling waits through a flyover, then one ground contact uses its normal blast and recovery',()=>{
 const w=battlefield(),u=w.addUnit('baneling','terran',0,0);
 steps(w,105);assert.equal(w.visibleTo(u,'zerg'),false);
 enemy(w,u.x,u.z,'mutalisk');steps(w,12);assert.equal(u.shotSequence??0,0);
 const victim=enemy(w,u.x+.85,u.z),neighbour=enemy(w,u.x+1.7,u.z);
 const stop=w.tick+30;while(!u.shotSequence&&w.tick<stop)w.step();
 assert.equal(u.shotSequence,1);assert.ok(victim.hp<500&&neighbour.hp<500);
 assert.ok(Math.abs(u.recoveryUntil!-w.time-1.5)<.0001);
 steps(w,50);assert.equal(u.shotSequence,1);
});

test('an infestor tunnels within its normal cast range, surfaces and infects through the original spell',()=>{
 const w=battlefield(),u=w.addUnit('infestor','terran',0,0);
 steps(w,90);
 const enemies=[enemy(w,u.x+10,u.z),enemy(w,u.x+10,u.z+.8),enemy(w,u.x+10,u.z-.8)];
 let tunneled=false, moved=false, castAtRange=false;
 for(let i=0;i<390;i++){
  w.step();if(!w.visibleTo(u,'zerg')){tunneled=true;moved ||= u.action==='move';assert.equal(u.zergSix?.cast,undefined);}
  if(u.zergSix?.cast?.kind==='infection'){
   const aim=u.zergSix.cast.point,target=enemies.find(b=>Math.hypot(b.x-aim.x,b.z-aim.z)<.01);
   castAtRange ||= !!target&&w.edgeDistance(u,target)<=7.00001&&w.visibleTo(u,'zerg');
  }
 }
 assert.ok(tunneled&&moved,'travel underground');assert.ok(castAtRange);
 assert.ok(enemies.some(b=>b.zergSix?.infections?.length));
});

test('a burrowed lurker shifts to a better spine line, attacks, and honours the player family lock',()=>{
 for(const locked of [false,true]){
  const w=battlefield(),u=w.addUnit('lurker','terran',0,0);
  u.nativeMode=u.desiredNativeMode='lurker_burrowed';u.cloaked=true;w.refreshStats(u);
  if(locked)w.expedition.familyModes.lurker='lurker_burrowed';
  enemy(w,2,2);enemy(w,5,2);enemy(w,7.8,2);
  let relocation=false;
  for(let i=0;i<230;i++){w.step();relocation ||= u.burrowTactic?.phase==='relocating'&&u.action==='move';}
  assert.equal(relocation,!locked);assert.ok(u.shotSequence>0);
 }
});

test('an active burrow restores through an ordinary checkpoint; legacy bodies acquire no retroactive burrow',()=>{
 const w=battlefield(),u=w.addUnit('roach','terran',0,0);
 u.hp=u.maxHp*.25;steps(w,105);
 const saved=w.captureRun(),copy=battlefield();copy.restoreRun(saved);copy.paused=false;
 const restored=copy.entities.get(u.id)!;assert.equal(copy.visibleTo(restored,'zerg'),false);
 assert.deepEqual(restored.burrowTactic,u.burrowTactic);assert.equal(restored.burrowReadyAt,u.burrowReadyAt);
 steps(w,40);steps(copy,40);assert.ok(Math.abs(restored.hp-u.hp)<1e-6);assert.deepEqual(restored.burrowTactic,u.burrowTactic);
 const legacy=structuredClone(saved),old=legacy.state.entities.get(u.id)!;
 delete old.burrowTactic;delete old.burrowReadyAt;copy.restoreRun(legacy);
 assert.ok(copy.visibleTo(copy.entities.get(u.id)!,'zerg'));
 const malformed=structuredClone(saved);
 malformed.state.entities.get(u.id)!.burrowTactic!.until=Infinity;
 assert.throws(()=>copy.restoreRun(malformed),/钻地/);assert.ok(copy.visibleTo(copy.entities.get(u.id)!,'zerg'));
});

test('equipment promotion, evolution and death end the ordinary burrow before the next checkpoint or revival',()=>{
 for(const change of ['elite','ravager','death']){
  const w=battlefield(),u=w.addUnit('roach','terran',0,0);
  u.hp=u.maxHp*.25;steps(w,100);assert.equal(u.burrowTactic?.phase,'burrowed');
  if(change==='elite')assert.ok(convertEquipmentElite(w,u,'roach.1',1));
  else if(change==='ravager')refreshEquipmentMember(w,u,()=>{u.unitType='ravager';u.nativeMode=undefined;});
  else w.expireUnit(u);
  assert.equal(u.burrowTactic,undefined,change);
  if(change!=='death'){assert.equal(u.burrowReadyAt,undefined);assert.ok(w.visibleTo(u,'zerg'));}
  const restored=battlefield();restored.restoreRun(w.captureRun());
 }
});

test('equipment captures and temporary copies do not gain the ordinary squad burrow',()=>{
 const w=battlefield();
 const captured=w.addUnit('roach','terran',0,0),copy=w.addUnit('roach','terran',2,0);
 w.starship.members.set(captured.id,{source:'fixture',items:[],independent:true,origin:'capture'});
 copy.temporary=true;
 captured.hp=captured.maxHp*.25;copy.hp=copy.maxHp*.25;
 steps(w,140);
 assert.equal(captured.burrowTactic,undefined);assert.equal(copy.burrowTactic,undefined);
 assert.equal(captured.burrowReadyAt,undefined);assert.equal(copy.burrowReadyAt,undefined);
 w.starship.enabled=true;
 const corrupt=w.captureRun(),body=corrupt.state.entities.get(captured.id)!;
 body.burrowTactic={phase:'burrowed',until:w.time+2};body.burrowReadyAt=w.time+10;
 assert.throws(()=>w.restoreRun(corrupt,true),/钻地/);
});

test('challenge visitors shed scene-local burrows and return according to the normal field clock',()=>{
 for(const kind of ['dodge','resources'] as const){
  const w=battlefield(),u=w.addUnit('roach','terran',0,0);
  w.stage=4;w.difficulty='hard';
  for(const z of [1,2,3])w.addUnit('hydralisk','terran',2,z);
  u.hp=u.maxHp*.25;steps(w,100);assert.equal(u.burrowTactic?.phase,'burrowed');
  const original=structuredClone(u.burrowTactic),readyAt=u.burrowReadyAt!;
  assert.ok(beginSpecialStage(w,kind,'fixture'));assert.ok(markSpecialReady(w));
  const visitor=w.entities.get(u.id)!;
  assert.equal(visitor.burrowTactic,undefined);assert.equal(visitor.burrowReadyAt,readyAt);
  steps(w,15);finishSpecialStage(w,'timeout');
  const returned=w.entities.get(u.id)!;
  if(kind==='dodge'){
   assert.deepEqual(returned.burrowTactic,original);assert.equal(returned.burrowReadyAt,readyAt);
  }else{
   assert.equal(returned.burrowTactic,undefined);assert.ok(Math.abs(returned.burrowReadyAt!-readyAt+.25)<1e-8);
  }
 }
});

test('an enemy in firing range or an active scan keeps an ordinary wounded roach above ground',()=>{
 for(const danger of ['weapon','long-range weapon','scan']){
  const w=battlefield(),u=w.addUnit('roach','terran',0,0);u.hp=u.maxHp*.25;
  if(danger==='scan')w.expedition.detectionFields.push({id:w.nextId++,team:'enemy',x:0,z:0,radius:8,until:4});
  else if(danger==='long-range weapon')enemy(w,15).attackRange=17;
  else enemy(w,2);
  for(let i=0;i<150;i++){w.step();assert.equal(u.burrowTactic,undefined);}
 }
});

test('the same wounded burrowed roach survives an unseen attacker but can be killed under an enemy scan',()=>{
 const initial=battlefield(),roach=initial.addUnit('roach','terran',0,0);
 roach.hp=roach.maxHp*.25;steps(initial,100);
 const saved=initial.captureRun();
 for(const scanned of [false,true]){
  const w=battlefield();w.restoreRun(saved);w.paused=false;
  const target=w.entities.get(roach.id)!;
  assert.equal(target.burrowTactic?.phase,'burrowed');
  const attacker=w.addUnit('roach','zerg',target.x+2,target.z);
  attacker.weaponDamage=target.maxHp*3;
  if(scanned)w.expedition.detectionFields.push({id:w.nextId++,team:'enemy',x:target.x,z:target.z,radius:8,until:w.time+2});
  assert.equal(w.targetAllowed(attacker,target),scanned);
  steps(w,75);
  assert.equal(target.hp>0,!scanned);
 }
});

test('an infestor with an eligible target already in cast range casts without tunnelling to a larger cluster',()=>{
 const w=battlefield(),u=w.addUnit('infestor','terran',0,0);
 steps(w,90);
 for(const z of [-.8,0,.8])enemy(w,u.x+5,u.z+z);
 for(const z of [-1,-.5,0,.5,1])enemy(w,u.x-10,u.z+z);
 let cast=false;
 for(let i=0;i<90;i++){
  w.step();assert.equal(u.burrowTactic,undefined);
  if(u.zergSix?.cast?.kind==='infection')cast=true;
 }
 assert.ok(cast);
});

test('point and directional commands cancel tunnel movement and a wall blocks automatic tunnelling',()=>{
 for(const condition of ['direction','point','wall']){
  const w=battlefield(),u=w.addUnit('infestor','terran',0,0);steps(w,90);
  if(condition==='wall')w.obstacles.push({x:u.x+1.5,z:u.z,w:.7,h:9});
  for(const z of [0,.8,-.8])enemy(w,u.x+10,u.z+z);
  let buried=false;
  for(let i=0;i<100;i++){
   w.step();if(!w.visibleTo(u,'zerg')){buried=true;break;}
  }
  if(condition==='wall'){assert.equal(buried,false);continue;}
  assert.ok(buried);
  if(condition==='point')assert.ok(w.issueMove({x:w.anchor.x-5,z:w.anchor.z}));
  else w.input={x:-1,z:0};
  w.step();
  assert.equal(u.burrowTactic?.phase,'leaving');assert.ok(w.visibleTo(u,'zerg'));
  steps(w,20);assert.equal(u.burrowTactic,undefined);
  assert.equal(u.zergSix?.cast,undefined);
 }
});
