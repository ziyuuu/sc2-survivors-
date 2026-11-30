import assert from 'node:assert/strict';
import test from 'node:test';
import {World} from '../src/simulation/world';
import {applyArc} from '../src/simulation/progression/archaeology-acquisition';
import {inscribe,arcArmor} from '../src/simulation/combat/archaeology-fields';
import {arcRank,av} from '../src/simulation/combat/archaeology-state';
import {configuredSeats,seatPower} from '../src/simulation/combat/archaeology-forms';
import {scenario} from '../preview/protoss-archaeology-20261128/scenarios';
class LongBattle extends World {override get duration(){return Infinity;}}
function arena(){
 const w=new LongBattle({race:'protoss',seed:228,waves:false,obstacles:[],terrain:false,sandbox:true});w.start();w.entities.clear();w.pods=[];
 w.encounters.enabled=w.missions.enabled=false;w.anchor={x:0,z:0,facing:0};w.trail=[{x:0,z:0}];
 for(const g of w.expedition.building!.groups)g.enabled=false;
 w.expedition.familySlots=['high_templar','dark_templar','stalker','zealot'];
 return w;
}

test('recruited and spirit heroes keep their hero identity after a squad refit',()=>{
 const w=arena();
 assert.ok(applyArc(w,'ARC-G02'));assert.ok(w.acquireHero('artanis'));assert.ok(applyArc(w,'ARC-O02'));
 const spirit=w.expedition.archaeology!.spirit!;
 for(const id of ['artanis',spirit] as const){
  const u=w.heroEntity(id)!;assert.ok(u);assert.equal(u.arcForm,undefined,id);
 }
 w.restoreRun(w.captureRun());assert.ok(w.heroEntity(spirit));
});

test('schema 32 restores the old matching squad tag on a real hero without accepting a foreign refit',()=>{
 const w=arena();assert.ok(applyArc(w,'ARC-G02'));assert.ok(w.acquireHero('artanis'));
 const hero=w.heroEntity('artanis')!,saved=w.captureRun(),old=saved.state.entities.get(hero.id)!;
 old.arcForm='stone-guardian';w.restoreRun(saved);
 assert.equal(w.heroEntity('artanis')?.arcForm,undefined);assert.equal(w.heroEntity('artanis')?.modelKey,'hero.artanis');
 old.arcForm='dragoon';assert.throws(()=>w.restoreRun(saved),/古兵家族与军籍不符/);
});
test('melee in the ten-enemy screen keeps landing swings with both original and refitted weapons',()=>{
 for(const rank of [0,1]){
  const w=scenario({id:'ARC-G02',rank,cargo:'solo'}).world;
  const blades=w.familyBodies('zealot');
  w.advance(3.6);
  for(const u of blades)assert.ok((u.shotSequence??0)>=3,'melee member '+u.id+' rank '+rank);
  const attacks=w.visualEvents.filter(e=>e.kind==='hit'&&blades.some(u=>e.hitSourceId===u.id));
  assert.ok(attacks.some(e=>w.entities.get(e.entityId)!.hp<1000));
 }
});
test('stone guardian shock follows its own third swing and survives a checkpoint between swings',()=>{
 const w=arena(),u=w.addFamilyMember('zealot',{x:0,z:0});
 const near=w.addUnit('roach','zerg',0,1.1),behind=w.addUnit('roach','zerg',0,2.6),air=w.addUnit('mutalisk','zerg',0,1);
 for(const e of [near,behind,air]){e.armor=0;e.hp=e.maxHp=2000;e.stoppedUntil=500;}
 w.hash.rebuild(w.entities.values());
 w.fire(u,near);
 applyArc(w,'ARC-G02');
 assert.equal(w.canFireAt(u,air),true);
 w.fire(u,near);w.fire(u,near);
 assert.equal(behind.hp,2000);
 const archive=w.captureRun();
 const finish=()=>{
  const guardian=w.entities.get(u.id)!,primary=w.entities.get(near.id)!,flank=w.entities.get(behind.id)!;
  w.hash.rebuild(w.entities.values());const hp=primary.hp;
  w.fire(guardian,primary);
  assert.ok(hp-primary.hp>guardian.weaponDamage);
  assert.ok(flank.hp<2000);assert.equal(w.entities.get(air.id)!.hp,2000);
  const shock=w.expedition.archaeology!.log.filter(e=>e.phase==='shock');
  assert.equal(shock.length,1);assert.equal(shock[0].target,primary.id);assert.equal(shock[0].amount,2.2);
  return [primary.hp,flank.hp];
 };
 const after=finish();
 w.restoreRun(archive);assert.deepEqual(finish(),after);
});
test('unbought V templars fuse only the eligible family and never cloak as an archon',()=>{
 const w=arena();
 for(const f of ['high_templar','dark_templar'] as const)for(const x of [-1,1]){
  const u=w.addFamilyMember(f,{x,z:0});u.rank=5;w.refreshStats(u,true);
 }
 w.advance(.2);assert.equal(w.familyBodies('high_templar').length,1);assert.equal(w.familyBodies('high_templar')[0].arcSphere?.kind,'blue');
 assert.equal(w.familyBodies('dark_templar').length,2);applyArc(w,'ARC-B01');w.advance(.2);
 const red=w.familyBodies('dark_templar')[0];assert.equal(red.arcSphere?.kind,'red');assert.equal(red.weaponDamage,0);assert.equal(red.cloaked,false);
});
test('overlapping sphere damage is a single highest pulse, with independent armor membership and stable replay',()=>{
 const w=scenario({id:'ARC-N01',rank:3,cargo:'empty'}).world;w.advance(.5);
 const s=w.expedition.archaeology!,ring=s.fields.find(f=>f.card==='N01')!,u=w.entities.get(ring.source)!;
 u.nextShotAt=100;u.stoppedUntil=100;
 inscribe(w,'B01',u,ring.center,ring.axis,4,0,0,6,60);
 const t=w.addUnit('roach','zerg',ring.center.x,ring.center.z);t.hp=t.maxHp=5000;t.armor=200;t.stoppedUntil=100;
 const snap=w.captureRun();const observe=()=>{w.advance(.55);const hits=w.expedition.archaeology!.log.filter(e=>e.target===t.id&&e.phase==='impact');assert.equal(hits.length,1);assert.equal(hits[0].amount,av(w,'B01','truePerTick')*av(w,'N01','innerFactor'));return w.entities.get(t.id)!.hp;};
 const paid=observe();w.restoreRun(snap);w.paused=false;assert.equal(observe(),paid);
 assert.ok(arcArmor(w,ring.center)<.2);assert.equal(arcArmor(w,{x:40,z:40}),1);
});
test('a sealed last ancient cancels aim, ignores enemy true damage and can die after reopening',()=>{
 for(const n of [1,2,3]){
  const w=scenario({id:'ARC-N08',rank:n,cargo:'empty'}).world;w.advance(.1);
  const u=w.allies().find(e=>e.arcForm)!,e=w.addUnit('roach','zerg',u.x+2,u.z);
  e.nextShotAt=e.stoppedUntil=100;u.windup=.3;u.pendingTarget=e.id;
  const hit=()=>w.hit(u,1e6,[],1,'zerg',0,1,e.id,false,false,0,false,false,false,{trueDamage:true});
  hit();assert.equal(u.hp,1);assert.equal(u.windup,0);assert.equal(u.pendingTarget,null);
  hit();assert.equal(u.hp,1);const before=u.shotSequence;w.fire(u,e);assert.equal(u.shotSequence,before);
  w.advance(av(w,'N08','seal')+.08);assert.ok(u.shield!>0);hit();assert.equal(u.hp,0);
 }
});
test('two-family seat cuts refund exact waiting body shares only once across a restore',()=>{
 const w=arena();
 for(const [f,id] of [['stalker','ARC-G01'],['zealot','ARC-G02']] as const){
  applyArc(w,id);
  for(let i=0;i<2;i++)w.addFamilyMember(f,{x:i,z:0});
  const paid=[31,32,32];w.expedition.ledger.push({id:w.nextJob++,family:f,line:'gateway',facilityIds:[1],remaining:9,state:'training',podId:null,passengers:paid.map((n,i)=>({purpose:'body',status:'waiting',paid:{minerals:n,gas:i},entityId:null}))});
 }
 const wallet={...w.wallet};applyArc(w,'ARC-B03');applyArc(w,'ARC-B03');
 assert.equal(w.wallet.minerals-wallet.minerals,128);assert.equal(w.wallet.gas-wallet.gas,6);
 for(const j of w.expedition.ledger)assert.deepEqual(j.passengers.map(p=>p.status),['waiting','refunded','refunded']);
 w.restoreRun(w.captureRun());assert.equal(w.wallet.minerals-wallet.minerals,128);applyArc(w,'ARC-W01');assert.equal(w.wallet.minerals-wallet.minerals,128);
 applyArc(w,'ARC-B03');assert.equal(configuredSeats(w,'stalker'),2);
 for(let n=1;n<=3;n++){applyArc(w,'ARC-N03');const u=w.familyBodies('stalker')[0];assert.equal(u.rank,2);assert.equal(seatPower(w,u),7*(1+n*15/100));}
});
test('Glory cuts one seat once, scales the true formation and preserves paid orders on a repeat pick',()=>{
 for(const [blue,perRank] of [6,9,12,15].entries()){
  const w=arena(),u=w.addFamilyMember('stalker',{x:0,z:0});applyArc(w,'ARC-G01');
  for(let i=0;i<blue;i++)applyArc(w,'ARC-B03');
  const cap=4-blue,base=[0,7,3.2,1.95,1.35][cap];
  for(const rank of [1,2,3]){
   const paid=w.wallet.minerals;applyArc(w,'ARC-N03');
   assert.equal(configuredSeats(w,'stalker'),cap);assert.equal(u.rank,cap===1?2:1);
   const factor=base*(1+perRank*rank/100);
   assert.equal(seatPower(w,u),factor);
   assert.ok(Math.abs(u.weaponDamage-38*w.growth(u).damage*factor)<1e-6);
   assert.equal(w.wallet.minerals,paid);
  }
 }
 const w=arena();applyArc(w,'ARC-G01');
 for(let i=0;i<3;i++)w.addFamilyMember('stalker',{x:i,z:0});
 applyArc(w,'ARC-N03');
 const j=w.expedition.ledger; j.push({id:w.nextJob++,family:'stalker',line:'gateway',facilityIds:[1],remaining:7,state:'training',podId:null,
  passengers:[{purpose:'body',status:'waiting',paid:{minerals:75,gas:25},entityId:null}]});
 const wallet={...w.wallet};applyArc(w,'ARC-N03');applyArc(w,'ARC-N03');
 assert.equal(j.at(-1)!.passengers[0].status,'waiting');assert.deepEqual(w.wallet,wallet);
});
test('an old Glory save reopens capacity and recalculates survivors once, keeping wounds and promotion receipts',()=>{
 const w=arena(),u=w.addFamilyMember('stalker',{x:0,z:0});applyArc(w,'ARC-G01');applyArc(w,'ARC-B03');
 for(let i=0;i<3;i++)applyArc(w,'ARC-N03');
 const snap=w.captureRun(),arc=snap.state.expedition.archaeology!,old=snap.state.entities.get(u.id)!;
 delete arc.gloryRule;arc.soloGranted.push('stalker');old.rank=2;old.weaponDamage=800;old.maxHp=1800;old.hp=900;old.maxShield=800;old.shield=200;old.nextShotAt=4;
 w.restoreRun(snap);const restored=w.entities.get(u.id)!;
 assert.equal(configuredSeats(w,'stalker'),3);assert.equal(restored.rank,2);
 assert.equal(restored.hp/restored.maxHp,.5);assert.equal(restored.shield!/restored.maxShield!,.25);
 assert.ok(restored.weaponDamage<800);assert.equal(restored.nextShotAt,4);assert.equal(w.familyBodies('stalker').length,1);
 const again=w.captureRun();w.restoreRun(again);assert.deepEqual(w.entities.get(u.id),restored);
});
test('three ranks shorten each native slow once, including a resumed move-only slow',()=>{
 for(const n of [1,2,3]){
  const w=arena(),u=w.addFamilyMember('zealot',{x:0,z:0});for(let i=0;i<n;i++)applyArc(w,'ARC-W09');
  u.moveSlowUntil=4;u.moveSlowFactor=.4;w.advance(1/60);
  const expires=u.moveSlowUntil;assert.ok(Math.abs(expires-[0,3,2.4,1.8][n])<.017);
  w.issueMove({x:0,z:10});w.restoreRun(w.captureRun());w.paused=false;w.advance(.2);assert.equal(w.entities.get(u.id)!.moveSlowUntil,expires);
 }
});
test('maturity requires 120 live battle seconds per stage and persists at the boundary',()=>{
 const w=arena(),u=w.addFamilyMember('stalker',{x:0,z:0});u.stoppedUntil=u.nextShotAt=400;
 applyArc(w,'ARC-O03');w.advance(5);assert.equal(w.expedition.archaeology!.active,0);
 const e=w.addUnit('roach','zerg',0,3);e.hp=e.maxHp=1e8;e.stoppedUntil=e.nextShotAt=400;e.enemyTier='boss';const p={x:e.x,z:e.z};
 w.advance(119.95);assert.equal(arcRank(w,'O03'),1);const mid=w.captureRun();w.restoreRun(mid);w.paused=false;w.advance(.12);assert.equal(arcRank(w,'O03'),2);
 w.advance(120);assert.equal(arcRank(w,'O03'),3);const target=w.entities.get(e.id)!;assert.deepEqual({x:target.x,z:target.z},p);
});
test('the purchased gate and its slow share one spatial field before and after restore',()=>{
 const w=arena(),u=w.addFamilyMember('stalker',{x:0,z:0});u.nextShotAt=100;
 applyArc(w,'ARC-G04');applyArc(w,'ARC-N04');w.advance(.6);
 assert.deepEqual(w.expedition.archaeology!.fields.map(f=>f.card),['N04']);
 const s=w.captureRun();w.restoreRun(s);assert.equal(w.expedition.archaeology!.fields.length,1);
});

test('the four mothership beams share one W04 receipt for the whole submitted round',()=>{
 for(const n of [1,2,3]){
  const w=arena();w.expedition.familySlots=['mothership'];
  const u=w.addFamilyMember('mothership',{x:0,z:0}),t=w.addUnit('zergling','zerg',0,2);
  t.hp=t.maxHp=9000;t.armor=0;t.stoppedUntil=100;
  for(let i=0;i<n;i++)applyArc(w,'ARC-W04');
  u.nextShotAt=100;const budget=u.weaponDamage*4;
  w.fire(u,t);assert.equal(w.weaponFlights.filter(p=>p.protossBeam).length,3);
  w.advance(.45);
  const events=w.expedition.archaeology!.log.filter(e=>e.card==='W04'&&e.phase==='impact');
  assert.equal(events.length,1);assert.ok(Math.abs(events[0].amount-budget*av(w,'W04','truePct')/100)<1e-6);
 }
});

test('a refitted elite scout keeps its identity without launching the replaced phoenix lift',()=>{
 for(const refit of [false,true]){
  const w=arena();w.expedition.familySlots=['phoenix'];
  const u=w.addFamilyMember('phoenix',{x:0,z:0});u.eliteId='phoenix.2';w.refreshStats(u,true);
  if(refit)applyArc(w,'ARC-G08');
  const t=w.addUnit('roach','zerg',.5,2);t.hp=t.maxHp=1000;t.stoppedUntil=100;
  w.advance(.35);assert.equal(u.eliteId,'phoenix.2');assert.equal(t.protossLiftedBy===u.id,!refit);
 }
});
