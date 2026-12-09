import {scenario} from '../preview/protoss-archaeology-20261128/scenarios';
import {pendingBuildChoice} from '../src/simulation/combat/armed-support';
import {readArchive,writeArchive} from '../src/persistence/archive';
import type {ExpeditionReward} from '../src/simulation/progression/expedition-drafts';
import {arcRank} from '../src/simulation/combat/archaeology-state';
import test from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {ARC_CARDS,type ArcId} from '../src/data/protoss-archaeology';
import {applyUnity} from '../src/simulation/progression/unity-acquisition';
import {applyArc} from '../src/simulation/progression/archaeology-acquisition';
import {arcArmor,tickArc} from '../src/simulation/combat/archaeology-fields';
import {migrateRun} from '../src/simulation/persistence/run-snapshot';
function arena(){
 const w=new World({race:'protoss',initial:[],waves:false,obstacles:[],sandbox:true});w.start();w.entities.clear();w.pods=[];
 w.encounters.enabled=w.missions.enabled=false;w.anchor={x:0,z:0,facing:0};w.trail=[{x:0,z:0}];
 w.expedition.familySlots=['stalker','zealot','high_templar','dark_templar'];for(const g of w.expedition.building!.groups)g.enabled=false;
 return w;
}
test('ARC contract exposes 45 priced cards and 135 resolved player descriptions',()=>{
 assert.equal(new Set(ARC_CARDS.map(x=>x.id)).size,45);for(const c of ARC_CARDS){assert.equal(c.tiers.length,3);assert.ok(c.tiers.every(x=>!x.includes('{')&&!x.includes('undefined')));}
});
test('zero-hit inscription stays on the ground across a move and a mid-ink save',()=>{
 const w=arena();w.addFamilyMember('stalker',{x:0,z:0});assert.ok(applyArc(w,'ARC-G06'));
 w.advance(.2);assert.equal(w.stats.shots,0);let s=w.expedition.archaeology!,f=s.fields[0];assert.equal(f.card,'G06');const point={...f.center};
 assert.equal(arcArmor(w,point),1);const snap=w.captureRun();
 w.issueMove({x:-3,z:-3});w.advance(1);assert.deepEqual(f.center,point);assert.equal(arcArmor(w,point),.75);
 w.restoreRun(snap);w.paused=false;w.advance(1);s=w.expedition.archaeology!;f=s.fields[0];assert.deepEqual(f.center,point);assert.equal(arcArmor(w,point),.75);
 assert.equal(w.stats.shots,0);w.advance(6);assert.equal(arcArmor(w,point),1);
});
test('empty battlefield batteries pay three real hits after a target arrives',()=>{
 const w=arena(),u=w.addFamilyMember('stalker',{x:0,z:0});u.nextShotAt=u.stoppedUntil=99;
 assert.ok(applyArc(w,'ARC-N05'));w.advance(.5);const f=w.expedition.archaeology!.fields[0];
 const enemy=w.addUnit('roach','zerg',f.center.x,f.center.z);enemy.hp=enemy.maxHp=2000;enemy.armor=0;enemy.stoppedUntil=99;
 w.advance(3.1);const hits=w.expedition.archaeology!.log.filter(e=>e.card==='N05'&&e.phase==='impact'&&e.target===enemy.id);
 assert.equal(hits.length,3);assert.deepEqual(hits.map(e=>e.amount),[75,75,75]);
});
test('seven refits keep identity and cohort and also apply to a future arrival',()=>{
 for(const [family,id] of [['stalker','G01'],['zealot','G02'],['sentry','G05'],['phoenix','G08'],['immortal','B02'],['supplicant','B07'],['colossus','B08']] as const){
  const w=arena();w.expedition.familySlots=[family];const u=w.addFamilyMember(family,{x:0,z:0}),ref=u.id,born=u.bornAt;u.hp=u.maxHp*.5;
  assert.ok(applyArc(w,('ARC-'+id) as ArcId));assert.ok(u.arcForm,family);assert.equal(u.id,ref);assert.equal(u.bornAt,born);assert.equal(u.unitType,family);
  assert.ok(Math.abs(u.hp/u.maxHp-.5)<1e-7);
  const v=w.addFamilyMember(family,{x:0,z:-2});assert.equal(v.arcForm,u.arcForm);const hp=v.maxHp;w.refreshStats(v);assert.equal(v.maxHp,hp);
 }
});
test('schema 31 upgrades with intact UNI state and rejects injected ARC state',()=>{
 const w=arena();assert.ok(applyUnity(w,'UNI-W01'));const snap=w.captureRun();
 const old={...snap,schema:31} as unknown as typeof snap;
 const updated=migrateRun(old);assert.equal(updated.schema,32);assert.equal(updated.state.expedition.unity?.ranks['UNI-W01'],1);
 assert.ok(applyArc(w,'ARC-W01'));old.state.expedition.archaeology=w.expedition.archaeology;
 assert.throws(()=>migrateRun(old),/古代/);
});

test('ARC uses independent formal offers, frozen node choices, archived receipts and a single mature orange',()=>{
 const w=new World({race:'protoss',seed:2811,waves:false,sandbox:true,terrain:false});w.start();w.wallet.minerals=w.wallet.gas=50000;w.endStage();w.rewardRound='random';w.expedition.developmentBought=true;
 const nodes:number[]=[];
 for(let round=0;round<300&&nodes.length<4;round++){
  const offer=(w.rewards as ExpeditionReward[]).find(r=>!r.sold&&r.expeditionEffect.kind==='archaeology'&&w.canChooseReward(r));
  if(offer){assert.ok(w.claimReinforcement(w.draftWindowKey,offer.offerId));assert.ok(!w.claimReinforcement(w.draftWindowKey,offer.offerId));}
  const m=pendingBuildChoice(w);
  if(m){
   const wallet={...w.wallet},ids=[...m.offers];
   assert.equal(ids.length,3);assert.ok(!w.finishIntermission());
   w.restoreRun(readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()})).bundle.run!);
   assert.deepEqual(pendingBuildChoice(w)?.offers,ids);
   const revision=w.expedition.shopRevision;assert.ok(w.claimBuildChoice(m.id,revision,ids[0]));
   assert.ok(!w.claimBuildChoice(m.id,revision,ids[0]));assert.deepEqual(w.wallet,wallet);
   assert.match(ids[0],nodes.length===3?/^ARC-O/:/^ARC-N/);nodes.push(m.at);
  }
  if(nodes.length<4){w.expedition.bonusRefreshRemaining=1;assert.ok(w.refreshOffers());}
 }
 assert.deepEqual(nodes,[3,6,9,12]);assert.equal(w.expedition.build?.main,'protoss-archaeology');
 assert.equal(ARC_CARDS.length,45);assert.equal(ARC_CARDS.flatMap(c=>c.tiers).length,135);
 assert.ok(w.finishIntermission());w.paused=false;w.advance(.5);
});

test('all 180 trial settings enter a live World, survive a checkpoint and retain the selected rank',()=>{
 for(const card of ARC_CARDS)for(const rank of [0,1,2,3]){
  const w=scenario({id:card.id,rank,cargo:'solo'}).world;w.advance(.8);
  assert.equal(arcRank(w,card.short),rank,card.id+' '+rank);const snap=w.captureRun();w.restoreRun(snap);w.paused=false;w.advance(.15);
  assert.equal(arcRank(w,card.short),rank);assert.ok(w.time>.9||w.phase==='lost',card.id+' rank '+rank+' time '+w.time+' '+w.phase);
  for(const u of w.entities.values())assert.ok(Number.isFinite(u.hp)&&Number.isFinite(u.x)&&Number.isFinite(u.weaponDamage),card.id+' '+u.unitType);
 }
});
test('carrier rebuilds its fighters, while a destroyed fort waits for the next stage with all three oranges',()=>{
 for(const id of ['ARC-N02','ARC-O01'] as const){
  const w=scenario({id,rank:1,cargo:'empty'}).world;w.advance(.2);
  const kind=id==='ARC-O01'?'fort':'carrier',s=w.expedition.archaeology!,job=s.independent[kind]!,u=w.entities.get(job.id)!;assert.equal(u.arcIndependent,kind);
  if(kind==='carrier'){
   const fighters=()=>[...w.entities.values()].filter(t=>t.summonOwnerId===u.id&&t.hp>0);
   assert.equal(fighters().length,4);assert.equal(fighters()[0].hp,60);const minerals=w.wallet.minerals;
   fighters()[0].hp=0;w.advance(3.8);assert.equal(fighters().length,3);
   const snap=w.captureRun();w.restoreRun(snap);w.paused=false;w.advance(.35);assert.equal(fighters().length,4);assert.equal(w.wallet.minerals,minerals);
  }else{
   assert.ok(applyArc(w,'ARC-O02'));assert.ok(applyArc(w,'ARC-O03'));
   w.expireUnit(u);w.restoreRun(w.captureRun());w.paused=false;
   tickArc(w);
   assert.equal(w.expedition.archaeology!.independent.fort?.id,u.id);
   assert.equal(w.allies().filter(v=>v.arcIndependent==='fort'&&v.hp>0).length,0);
   w.stage++;tickArc(w);
   assert.notEqual(w.expedition.archaeology!.independent.fort?.id,u.id);
   assert.equal(w.allies().filter(v=>v.arcIndependent==='fort'&&v.hp>0).length,1);
  }
 }
});
