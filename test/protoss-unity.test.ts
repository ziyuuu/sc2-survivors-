import {scenario} from '../preview/protoss-unity-20261127/scenarios';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';
import {aura,strength,trueMember} from '../src/simulation/combat/unity-roster';
import {freezeUnityRound,prepareUnityContact,haste,unityCast,finishPhrases,unityImpact} from '../src/simulation/combat/unity-music';
import {unityTick} from '../src/simulation/combat/unity-runtime';

import {echoHitRoll,tickProjections} from '../src/simulation/combat/unity-projections';
import {sweepUnity} from '../src/simulation/combat/unity-beam';

import {applyUnity} from '../src/simulation/progression/unity-acquisition';
import {unitySpacing,naturalBudget,moveUnity,memberArrived} from '../src/simulation/combat/unity-roster';

import test from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {pendingBuildChoice} from '../src/simulation/combat/armed-support';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {UNITY_CARDS} from '../src/data/protoss-unity';
import type {ExpeditionReward} from '../src/simulation/progression/expedition-drafts';

function world(){
 const w=new World({race:'protoss',seed:2711,waves:false,sandbox:true,terrain:false,obstacles:[]});
 assert.ok(w.start());w.missions.enabled=w.encounters.enabled=false;return w;
}
test('UNI uses independent formal offers, frozen node choices, archived receipts and a single mature orange',()=>{
 const w=world();w.wallet.minerals=w.wallet.gas=50000;w.endStage();w.rewardRound='random';w.expedition.developmentBought=true;
 const nodes:number[]=[];
 for(let round=0;round<300&&nodes.length<4;round++){
  const offer=(w.rewards as ExpeditionReward[]).find(r=>!r.sold&&r.expeditionEffect.kind==='unity'&&w.canChooseReward(r));
  if(offer){assert.ok(w.claimReinforcement(w.draftWindowKey,offer.offerId));assert.ok(!w.claimReinforcement(w.draftWindowKey,offer.offerId));}
  const m=pendingBuildChoice(w);
  if(m){
   const wallet={...w.wallet},ids=[...m.offers];
   assert.equal(ids.length,3);assert.ok(!w.finishIntermission());
   w.restoreRun(readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()})).bundle.run!);
   assert.deepEqual(pendingBuildChoice(w)?.offers,ids);
   const revision=w.expedition.shopRevision;assert.ok(w.claimBuildChoice(m.id,revision,ids[0]));
   assert.ok(!w.claimBuildChoice(m.id,revision,ids[0]));assert.deepEqual(w.wallet,wallet);
   assert.match(ids[0],nodes.length===3?/^UNI-O/:/^UNI-N/);nodes.push(m.at);
  }
  if(nodes.length<4){w.expedition.bonusRefreshRemaining=1;assert.ok(w.refreshOffers());}
 }
 assert.deepEqual(nodes,[3,6,9,12]);assert.equal(w.expedition.build?.main,'protoss-unity');
 assert.equal(UNITY_CARDS.length,45);assert.equal(UNITY_CARDS.flatMap(c=>c.tiers).length,135);
 assert.ok(w.finishIntermission());w.paused=false;w.advance(.5);
});

function squad(){
 const w=world();w.entities.clear();
 const allies=[-1,0,1].map(x=>w.addFamilyMember('stalker',{x,z:0}));
 for(const u of allies){u.hp=u.maxHp=200;u.shield=0;u.armor=0;u.shieldArmor=0;}
 const enemy=w.addUnit('roach','zerg',0,4);
 const hit=(amount:number,dot=false)=>w.hit(allies[0],amount,[],1,'zerg',0,1,enemy.id,false,false,0,false,false,false,{dot});
 return {w,allies,enemy,hit};
}
test('W01 real direct and DOT packets spend 60/10/10 at rank I, all three ranks conserve damage',()=>{
 for(const [i,pct] of [25,35,45].entries()){
  const {w,allies,hit}=squad();
  for(let j=0;j<=i;j++)applyUnity(w,'UNI-W01');
  for(const dot of [false,true]){allies.forEach(u=>u.hp=200);hit(80,dot);
   assert.deepEqual(allies.map(v=>200-v.hp),[80*(1-pct/100),80*pct/200,80*pct/200].map(Math.round));}
 }
});
test('B01 checks personal shield at impact, excludes DOT and does not spend public shield twice',()=>{
 for(const dot of [false,true]){
  const {w,allies,hit}=squad();applyUnity(w,'UNI-B01');allies[0].shield=100;
  hit(100,dot);assert.deepEqual(allies.map(v=>v.hp),dot?[200,200,200]:[200,180,180]);assert.equal(allies[0].shield,dot?0:60);
 }
 const {w,allies,hit}=squad();applyUnity(w,'UNI-B01');hit(80);assert.deepEqual(allies.map(v=>v.hp),[120,200,200]);
});
test('W05 contracts only allied formal movement spacing at all three ranks',()=>{
 const {w,allies,enemy}=squad(),u=allies[0],radius=u.unitRadius;
 for(const pct of [12,20,28]){applyUnity(w,'UNI-W05');assert.equal(unitySpacing(w,u),1-pct/100);assert.equal(unitySpacing(w,enemy),1);assert.equal(u.unitRadius,radius);}
 u.temporary=true;assert.equal(unitySpacing(w,u),1);
});

test('blood, permanent spirit and native shield settle the 100-point split, including a one-HP shadow',()=>{
 for(const fragile of [false,true]){
  const {w,allies:[u,v,removed],hit}=squad();w.entities.delete(removed.id);
  for(const id of ['UNI-G03','UNI-N01','UNI-B01'] as const)assert.ok(applyUnity(w,id));
  const s=w.expedition.unity!;s.rng=0;tickProjections(w);echoHitRoll(w,u);assert.equal(s.echoes.length,1);
  const e=w.entities.get(s.echoes[0].id)!;e.hp=e.maxHp=fragile?1:100;assert.equal(e.shield,0);
  u.shield=100;hit(100);
  assert.equal(s.spirits.length,1);assert.ok(!w.entities.has(s.spirits[0].id));
  assert.deepEqual([100-u.shield,200-v.hp,(fragile?1:100)-e.hp],fragile?[59,12,1]:[36,12,24]);
 }
});
test('P04 II nominates one real hero, removes 36 points and charges 24 for a 60-point share',()=>{
 const {w,allies:[u,v],hit}=squad();applyUnity(w,'UNI-P04');applyUnity(w,'UNI-P04');
 v.heroId='artanis';v.shield=50;hit(100);assert.equal(u.hp,160);assert.equal(v.shield,26);assert.equal(v.hp,200);
});
test('O03 freezes its sweep across a save with all three oranges and never repeats a spent target',()=>{
 const {w,allies,enemy}=squad();
 for(const id of ['UNI-O03','UNI-O01','UNI-O02'] as const)assert.ok(applyUnity(w,id));
 enemy.hp=enemy.maxHp=30000;
 for(const v of [...allies,enemy]){v.stoppedUntil=999;v.nextShotAt=999;v.thinkAt=999;}
 w.advance(.5);assert.ok(w.expedition.unity!.beam);const save=w.captureRun();
 const trace=()=>{w.advance(1.5);return {hp:w.entities.get(enemy.id)!.hp,ends:w.expedition.unity!.beam?.sample};};
 const first=trace();assert.ok(first.hp<30000);w.restoreRun(save);w.paused=false;assert.deepEqual(trace(),first);
});

test('per-family echo slots use decreasing rolls and reject full or cooling families before drawing RNG',()=>{
 const {w,allies:[u]}=squad();applyUnity(w,'UNI-G03');applyUnity(w,'UNI-N05');const s=w.expedition.unity!;
 // Invert the LCG to choose the exact next uniform sample at the edge of each seat.
 const seedFor=(p:number)=>Number(BigInt.asUintN(32,(BigInt(Math.floor(p*4294967296))-1013904223n)*4276115653n));
 for(const [i,pct] of [.24,.08,.01].entries()){
  w.time=i*5;s.rng=seedFor(pct+.001);echoHitRoll(w,u);assert.equal(s.echoes.length,i);
  const after=s.rng;echoHitRoll(w,u);assert.equal(s.rng,after);
  w.time+=2.1;s.rng=seedFor(pct-.001);echoHitRoll(w,u);assert.equal(s.echoes.length,i+1);
 }
 w.time+=5;const last=s.rng;echoHitRoll(w,u);assert.equal(s.rng,last);
 applyUnity(w,'UNI-N01');tickProjections(w);assert.equal(s.spirits.length,1);assert.equal(s.echoes.length,3);
 for(const v of w.familyUnits('stalker'))w.expireUnit(v);assert.equal(s.spirits.length,0);assert.equal(s.echoes.length,3);
 const next=w.addFamilyMember('stalker',{x:0,z:1});w.step();assert.equal(s.spirits[0].source,next.id);
 const before=w.captureRun();const bad=structuredClone(before);bad.state.expedition.unity!.echoes[0].generation+=1;
 assert.throws(()=>w.restoreRun(bad));assert.equal(w.expedition.unity,s);w.restoreRun(before);
});
test('native natural regeneration and public PSI shield keep their separate spending rules',()=>{
 const {w,allies,hit}=squad();applyUnity(w,'UNI-B01');applyPsionic(w,'PSI-N03');
 w.expedition.psionic!.pool=20;hit(80);assert.deepEqual(allies.map(u=>u.hp),[140,200,200]);assert.equal(w.expedition.psionic!.pool,0);
});
test('a schema 30 psionic checkpoint remains legal, old UNI state and illegal future data are rejected before replacement',()=>{
 const {w}=squad();applyPsionic(w,'PSI-W02','legit');const old=w.captureRun();Object.assign(old,{schema:30});w.restoreRun(old);assert.equal(w.expedition.psionic?.ranks['PSI-W02'],1);assert.equal(w.expedition.unity,undefined);
 applyUnity(w,'UNI-W02','independent');const bad=w.captureRun();Object.assign(bad,{schema:30});assert.throws(()=>w.restoreRun(bad));assert.equal(w.expedition.unity!.ranks['UNI-W02'],1);
 const earlier=structuredClone(old);Object.assign(earlier,{schema:29});assert.throws(()=>w.restoreRun(earlier));
});
test('true roster powers and family auras ignore additional shadows and children',()=>{
 const {w,allies:[u],enemy}=squad();const slow=w.addFamilyMember('adept',{x:2,z:0});applyUnity(w,'UNI-W03');applyUnity(w,'UNI-P02');applyUnity(w,'UNI-P02');
 const initial=strength(w,u);assert.ok(Math.abs(aura(w,'haste')-.345)<1e-8);
 const d=w.addUnit('stalker','terran',0,0,8);d.temporary=true;
 assert.ok(!trueMember(w,d));assert.equal(strength(w,u),initial);assert.ok(Math.abs(aura(w,'haste')-.345)<1e-8);assert.equal(w.targetAllowed(u,enemy),true);
 slow.hp=0;assert.ok(Math.abs(aura(w,'haste')-.23)<1e-8);assert.ok(strength(w,u)<initial);
});
test('burn host transfer keeps the expiry, next pulse and bounded chain after restore',()=>{
 const {w,allies:[u],enemy}=squad();applyUnity(w,'UNI-B03');applyUnity(w,'UNI-B08');const s=w.expedition.unity!;
 const next=w.addUnit('roach','zerg',enemy.x+1,enemy.z);s.rng=1980;unityImpact(w,u,enemy,50,25,'test-round');assert.equal(s.rings.length,1);
 const saved=w.captureRun();function trace(){const state=w.expedition.unity!,old=w.entities.get(enemy.id)!;w.expireUnit(old);unityTick(w);return {...state.rings[0]};}
 const expected=trace();assert.equal(expected.target,next.id);assert.deepEqual([expected.until,expected.at],[4,1]);w.restoreRun(saved);assert.deepEqual(trace(),expected);
});

test('a qualified direct hit spends the aid mark once, and haste belongs only to the other weapons',()=>{
 const {w,allies:[a,b,c],enemy,hit}=squad();applyUnity(w,'UNI-W04');applyUnity(w,'UNI-W06');
 hit(5);freezeUnityRound(w,a,enemy);freezeUnityRound(w,b,enemy);freezeUnityRound(w,c,enemy);
 assert.equal(prepareUnityContact(w,a,enemy),1);assert.equal(prepareUnityContact(w,b,enemy),1.2);
 unityImpact(w,b,enemy,12,12,'b:round');assert.equal(prepareUnityContact(w,c,enemy),1);
 assert.deepEqual([haste(w,a),haste(w,b),haste(w,c)],[1.05,1,1.05]);unityImpact(w,b,enemy,12,12,'b:round');
 assert.equal(haste(w,a),1.05);w.time=2.01;assert.equal(haste(w,a),1);
});
test('real shield recovery synchronizes only two eligible wounded shields and never sends overflow twice',()=>{
 const {w,allies:[a,b,c]}=squad();w.time=50;for(const u of [a,b,c]){u.maxShield=100;u.lastDamagedAt=0;u.shieldDelay=3;}
 applyUnity(w,'UNI-G06');applyUnity(w,'UNI-G06');a.shield=b.shield=5;c.shield=100;
 assert.equal(naturalBudget(w,a,10),13);b.lastDamagedAt=w.time;assert.equal(naturalBudget(w,a,10),10);
 b.lastDamagedAt=0;applyUnity(w,'UNI-N07');applyUnity(w,'UNI-N07');a.shield=100;assert.equal(naturalBudget(w,a,10),4);assert.equal(b.shield,11);
 b.shield=99;assert.equal(naturalBudget(w,a,10),9);assert.equal(b.shield,100);
});
test('four real peers grant density damage and spell strength, without contributions from echoes',()=>{
 const {w,allies:[a],enemy}=squad();w.addFamilyMember('stalker',{x:1,z:1});w.addFamilyMember('stalker',{x:1,z:-1});
 applyUnity(w,'UNI-W02');assert.ok(Math.abs(strength(w,a)-1.675)<1e-8);
 applyUnity(w,'UNI-B04');applyUnity(w,'UNI-B04');assert.ok(Math.abs(unityCast(w,a,enemy,'storm',100,0)-167.5*1.32)<1e-8);
 assert.equal(unityCast(w,a,a,'guardian',100,0),100);const fake=w.addUnit('stalker','terran',0,0);fake.temporary=true;assert.ok(Math.abs(strength(w,a)-1.675)<1e-8);
});
test('paid energy, real delivery and catch-up respect the recipient and source',()=>{
 const {w,allies:[a,b,c],enemy}=squad();applyUnity(w,'UNI-W08');applyUnity(w,'UNI-W08');
 a.maxEnergy=b.maxEnergy=c.maxEnergy=100;a.energy=c.energy=100;b.energy=0;
 unityCast(w,a,enemy,'storm',40,50);assert.equal(b.energy,9);unityCast(w,a,enemy,'nova',40,0);assert.equal(b.energy,9);
 for(const u of [a,b,c])u.maxShield=100;b.shield=1;c.shield=10;a.shield=0;applyUnity(w,'UNI-W07');memberArrived(w,a);assert.deepEqual([a.shield,b.shield,c.shield],[6,7,10]);
 applyUnity(w,'UNI-W09');a.x=-10;assert.ok(moveUnity(w,a,2,{x:3,z:0})>2);assert.equal(moveUnity(w,a,2,{x:-20,z:0}),2);
 applyUnity(w,'UNI-G02');applyUnity(w,'UNI-G02');b.moveSpeed=c.moveSpeed=4;a.moveSpeed=2;assert.equal(moveUnity(w,a,2,{x:-20,z:0}),3);
});
test('area defense requires two direct recipients from one root and is spent on the next area only',()=>{
 const {w,allies:[a,b],enemy}=squad();applyUnity(w,'UNI-B07');const hit=(u:typeof a,root:string)=>w.hit(u,10,[],1,'zerg',0,1,enemy.id,false,false,0,false,false,false,{areaRoot:root});
 hit(a,'first');hit(b,'different');unityTick(w);assert.equal(w.expedition.unity!.log.length,0);
 hit(b,'first');unityTick(w);assert.ok(w.expedition.unity!.log.some(e=>e.id==='B07'));
 const hp=a.hp;hit(a,'new');assert.ok(Math.abs(hp-a.hp-8.8)<1e-7);const after=a.hp;hit(a,'another');assert.equal(after-a.hp,10);
});
test('only the original family vacancy releases the inherited attack and shield ceiling',()=>{
 const {w,allies:[a,b,c]}=squad();applyUnity(w,'UNI-N09');const original=b.weaponDamage;
 w.expireUnit(c);unityTick(w);const s=w.expedition.unity!;assert.equal(s.legacy[0].slot,c.slot);assert.ok(a.weaponDamage>original);
 memberArrived(w,b);assert.equal(s.legacy.length,1);const arrival=w.addFamilyMember('stalker',{x:0,z:1});assert.equal(arrival.slot,c.slot);
 memberArrived(w,arrival);unityTick(w);assert.equal(s.legacy.length,0);assert.equal(a.weaponDamage,original);
});
test('G04 waits for the real missile and O02 closes once after the last flight, including after restore',()=>{
 const {w,allies,enemy}=squad();
 for(const u of allies){u.weaponDamage=20;u.attackRange=10;u.stoppedUntil=0;}
 enemy.maxHp=enemy.hp=2000;const neighbor=w.addUnit('roach','zerg',enemy.x+.5,enemy.z);neighbor.maxHp=neighbor.hp=2000;
 applyUnity(w,'UNI-G04');applyUnity(w,'UNI-O02');const s=w.expedition.unity!;s.rng=1980;w.hash.rebuild([...w.entities.values()]);
 const old=allies.map(v=>v.nextShotAt);unityImpact(w,allies[0],enemy,20,20,'one');assert.deepEqual(allies.map(v=>v.nextShotAt),old);
 assert.ok(w.weaponFlights.length>=2);assert.equal(enemy.hp,2000);assert.equal(s.phrases.length,1);finishPhrases(w);assert.equal(s.phrases.length,1);
 const checkpoint=w.captureRun();function trace(){for(let i=0;i<40;i++)w.step();const live=w.expedition.unity!;assert.equal(live.phrases.length,0,JSON.stringify({time:w.time,flights:w.weaponFlights.map(p=>[p.point,p.expires,p.source.unityShot]),phase:w.phase}));return live.log.filter(e=>e.id==='O02').map(e=>[e.source,e.target,e.amount]);}
 const expected=trace();assert.ok(expected.some(row=>row[1]===neighbor.id));assert.ok(!expected.some(row=>row[1]===enemy.id));w.restoreRun(checkpoint);w.paused=false;assert.deepEqual(trace(),expected);
});

test('symphony uses one layer budget, suite scales the cast once, and paid control is not lengthened',()=>{
 const {w,allies,enemy}=squad();w.hash.rebuild([...w.entities.values()]);
 applyUnity(w,'UNI-N02');applyUnity(w,'UNI-N02');enemy.hp=enemy.maxHp=1000;enemy.armor=0;
 const s=w.expedition.unity!;s.rng=1980;for(const u of allies)u.weaponDamage=1000/3;
 // Three eligible weapons contribute 1,000 in total. A rank-II symphony pays 420 exactly once.
 unityImpact(w,allies[0],enemy,100,10,'normal');assert.ok(Math.abs(580-enemy.hp)<1e-6);
 unityImpact(w,allies[0],enemy,100,10,'normal');assert.ok(Math.abs(580-enemy.hp)<1e-6);
 applyUnity(w,'UNI-N03');applyUnity(w,'UNI-N03');for(let i=0;i<5;i++)w.addFamilyMember('zealot',{x:i,z:2});
 s.rng=1980;assert.ok(Math.abs(unityCast(w,allies[0],enemy,'storm',100,0)-148)<1e-6);
 s.rng=1980;assert.equal(unityCast(w,allies[0],enemy,'field',100,0),100);assert.equal(s.rng,1980);
});
test('nocturne rewards effective healing only and full recipients cannot acquire an orange tail barrier',()=>{
 const {w,allies,enemy}=squad();applyUnity(w,'UNI-G05');applyUnity(w,'UNI-G05');applyUnity(w,'UNI-O02');
 const s=w.expedition.unity!;s.rng=1980;unityImpact(w,allies[0],enemy,10,10,'allFull');assert.equal(s.layers.length,0);assert.equal(s.rng,1980);
 allies[0].hp=199;allies[1].hp=150;s.rng=1980;unityImpact(w,allies[0],enemy,10,10,'wounded');
 assert.deepEqual(allies.map(u=>u.hp),[200,162,200]);assert.deepEqual(s.layers.map(l=>[l.target,+l.amount.toFixed(2)]),[[allies[0].id,.05],[allies[1].id,.6]]);
});
test('G09 returns to a wounded member once; B02 rank preserves living blood fraction and N08 cannot extend its lifetime',()=>{
 const {w,allies:[a,b,c]}=squad();for(const u of [a,b,c])u.shield=u.maxShield=100;b.shield=40;
 applyUnity(w,'UNI-G03');applyUnity(w,'UNI-G09');applyUnity(w,'UNI-N08');const s=w.expedition.unity!;s.rng=1980;echoHitRoll(w,a);
 const e=s.echoes[0],u=w.entities.get(e.id)!,base=u.maxHp,expiry=e.until;u.hp=base*.5;
 applyUnity(w,'UNI-B02');applyUnity(w,'UNI-B02');assert.ok(Math.abs(u.maxHp-base*2)<1e-6);assert.ok(Math.abs(u.hp-base)<1e-6);
 u.lastShotAt=w.time;w.issueMove({x:0,z:-9});tickProjections(w);const until=e.holdUntil;assert.equal(until,w.time+2);w.time+=.2;tickProjections(w);assert.equal(e.holdUntil,until);assert.equal(e.until,expiry);
 w.expireUnit(u);assert.equal(b.shield,48);assert.equal(s.echoes.length,0);tickProjections(w);assert.equal(b.shield,48);
});
test('P05 requires two different families and two complementary hit types, P06 opens only after four seconds',()=>{
 const {w,allies:[a,b],enemy}=squad();w.hash.rebuild([...w.entities.values()]);enemy.hp=enemy.maxHp=1000;enemy.armor=0;
 applyUnity(w,'UNI-P05');unityImpact(w,a,enemy,30,10,'gun');unityImpact(w,b,enemy,50,10,'spell',true);assert.equal(enemy.hp,1000);
 const caster=w.addFamilyMember('high_templar',{x:1,z:0});unityImpact(w,caster,enemy,50,10,'different',true);assert.ok(enemy.hp<1000);
 const first=enemy.hp;unityImpact(w,caster,enemy,50,10,'sameRoot',true);assert.equal(enemy.hp,first);
 applyUnity(w,'UNI-P06');w.time=3.99;unityImpact(w,a,enemy,20,10,'early');assert.equal(w.expedition.unity!.layers.length,0);
 w.time=7.99;unityImpact(w,a,enemy,20,10,'afterSilence');assert.equal(w.expedition.unity!.layers.length,1);
});
test('G07 chooses the closest shield donor, B09 permits a different real weapon to return shield once',()=>{
 const {w,allies:[a,b,c],enemy,hit}=squad();for(const u of [a,b,c])u.maxShield=100;a.shield=1;b.x=4;c.x=-.5;
 applyUnity(w,'UNI-G07');hit(7);const s=w.expedition.unity!;assert.equal(s.layers.length,1);assert.equal(s.log.find(e=>e.id==='G07')!.source,c.id);
 applyUnity(w,'UNI-B09');applyUnity(w,'UNI-B09');unityCast(w,a,enemy,'storm',60,12);unityImpact(w,a,enemy,12,12,'self');assert.equal(a.shield,0);
 unityImpact(w,b,enemy,12,12,'other');assert.equal(a.shield,12);unityImpact(w,c,enemy,12,12,'spent');assert.equal(a.shield,12);
});
test('mature hero shadow has its own health and cannot occupy more than the single hero slot',()=>{
 const {w,allies:[a,b]}=squad();a.heroId='artanis';b.heroId='zeratul';applyUnity(w,'UNI-O01');const s=w.expedition.unity!;
 s.active=120;s.rng=1980;echoHitRoll(w,a);assert.equal(s.echoes.length,1);const e=s.echoes[0],body=w.entities.get(e.id)!;assert.equal(e.kind,'hero');assert.equal(body.heroId,undefined);assert.ok(Math.abs(body.hp-a.maxHp*.55)<1e-6);
 const before=s.rng;echoHitRoll(w,b);assert.equal(s.rng,before);assert.equal(s.echoes.length,1);assert.ok(!trueMember(w,body));w.expireUnit(body);assert.equal(s.echoes.length,0);
});

test('four real peers reduce 100 to 90; N04 admits a different family to the same damage pool',()=>{
 const {w,allies:[a],hit}=squad();w.addFamilyMember('stalker',{x:1,z:1});w.addFamilyMember('stalker',{x:1,z:2});applyUnity(w,'UNI-G01');hit(100);assert.equal(a.hp,110);
 const second=squad(),v=second.allies[1];v.unitType='adept';second.allies[2].hp=0;applyUnity(second.w,'UNI-W01');second.hit(80);assert.equal(v.hp,200);
 applyUnity(second.w,'UNI-N04');second.w.tick++;second.hit(80);assert.equal(v.hp,177);assert.equal(second.allies[0].hp,63);
});
test('only a real kill relays to a legal next target, the relay cannot be reused',()=>{
 const {w,allies:[a,b],enemy}=squad();const nearest=w.addUnit('roach','zerg',.4,4),air=w.addUnit('mutalisk','zerg',0,4);
 applyUnity(w,'UNI-G08');applyUnity(w,'UNI-G08');w.hit(enemy,enemy.hp+500,[],1,'terran',0,1,a.id);
 assert.equal(b.attackTarget,nearest.id);freezeUnityRound(w,b,air);assert.equal(prepareUnityContact(w,b,air),1);
 freezeUnityRound(w,b,nearest);assert.equal(prepareUnityContact(w,b,nearest),1.45);unityImpact(w,b,nearest,10,10,'relay');
 freezeUnityRound(w,b,nearest);assert.equal(prepareUnityContact(w,b,nearest),1);
});
test('zero native shield can reset from a direct wound; a lethal or shared wound cannot reroll',()=>{
 const {w,allies:[a],hit}=squad();applyUnity(w,'UNI-P01');applyUnity(w,'UNI-P01');const s=w.expedition.unity!;s.rng=1980;a.maxShield=100;
 hit(1);assert.equal(a.shield,100);assert.equal(a.hp,199);const rolled=s.rng;a.shield=0;hit(1);assert.equal(a.shield,0);assert.equal(s.rng,rolled);
 w.time=13;w.hit(a,2,[],1,'zerg',0,1,undefined,false,true);assert.equal(s.rng,rolled);hit(500);assert.equal(a.hp,0);assert.equal(s.rng,rolled);
});
test('paired mirror strikes require the same mother, generation and victim',()=>{
 const {w,allies:[a,b],enemy}=squad();enemy.hp=enemy.maxHp=1000;enemy.armor=0;applyUnity(w,'UNI-G03');applyUnity(w,'UNI-B06');
 const s=w.expedition.unity!;s.rng=1980;echoHitRoll(w,a);const shadow=w.entities.get(s.echoes[0].id)!;
 unityImpact(w,b,enemy,40,10,'b');unityImpact(w,shadow,enemy,20,10,'child');assert.equal(enemy.hp,1000);
 unityImpact(w,a,enemy,40,10,'a');const result=enemy.hp;assert.ok(result<1000);
 unityImpact(w,shadow,enemy,20,10,'other child round');assert.equal(enemy.hp,result);
});
test('death haste refreshes only for a living squad loss, and projection return never starts it',()=>{
 const {w,allies:[a,b,c],enemy}=squad();applyUnity(w,'UNI-B05');applyUnity(w,'UNI-G03');const s=w.expedition.unity!;s.rng=1980;echoHitRoll(w,a);w.expireUnit(w.entities.get(s.echoes[0].id)!);
 assert.equal(haste(w,a),1);w.expireUnit(b);assert.ok(Math.abs(haste(w,a)-1.14)<1e-8);freezeUnityRound(w,a,enemy);assert.ok(Math.abs(a.unityShot!.factor-1.14)<1e-8);
 w.time=4;w.expireUnit(c);assert.equal(s.clocks.grief,9);assert.ok(Math.abs(haste(w,a)-1.14)<1e-8);w.time=9.01;assert.equal(haste(w,a),1);
});
test('unarmed and off-plane fighters cannot contribute a free concerto salvo or consume its cooldown',()=>{
 const {w,allies:[a,b,c],enemy}=squad();b.unitType='reaver';c.unitType='zealot';c.x=50;enemy.flying=true;
 applyUnity(w,'UNI-G04');const s=w.expedition.unity!;s.rng=1980;unityImpact(w,a,enemy,20,12,'air');assert.equal(s.rng,1980);assert.equal(w.weaponFlights.length,0);
});

test('the flagship projects its native child volley and one active without founding another hangar',()=>{
 const w=scenario({id:'UNI-O01',rank:2,cargo:'hero.purifier_flagship'}).world;
 let copy:number|undefined;for(let i=0;i<240&&!copy;i++){w.step();copy=w.expedition.unity!.echoes.find(e=>e.copied)?.id;}
 assert.ok(copy);const s=w.expedition.unity!,ghost=s.echoes.find(e=>e.id===copy)!;assert.ok(ghost.hangar?.count);
 assert.equal([...w.entities.values()].filter(u=>u.summonOwnerId===copy).length,0);
 const saved=w.captureRun();const trace=()=>{w.paused=false;w.advance(.7);const p=w.expedition.unity!.echoes.find(e=>e.id===copy)!;return [p.hangar!.ready,!!p.copied,w.heroCasts.filter(c=>c.source===copy).length,w.entities.get(copy!)!.hp];};
 const expected=trace();w.restoreRun(saved);assert.deepEqual(trace(),expected);
});
test('the split trial rolls a third living blood seat plus elite in actual battle',()=>{
 const w=scenario({id:'UNI-N05',rank:2,cargo:'split'}).world;
 for(let i=0;i<600&&w.expedition.unity!.echoes.length<3;i++)w.step();
 const echoes=w.expedition.unity!.echoes;assert.equal(echoes.length,3);assert.ok(echoes.some(e=>e.kind==='elite'));assert.ok(echoes.some(e=>e.kind==='blood'));
});
