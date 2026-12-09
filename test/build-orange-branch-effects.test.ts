import assert from 'node:assert/strict';
import test from 'node:test';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {canProduce} from '../src/simulation/building/rules';
import {World} from '../src/simulation/world';
import {productionQuote} from '../src/simulation/expedition-production';
import {arcRank,validateArc} from '../src/simulation/combat/archaeology-state';
import {pendingBuildChoice,prepareArmedChoices} from '../src/simulation/combat/armed-support';
import {bioEligible} from '../src/simulation/combat/bio-runtime';
import {armoredDriver} from '../src/simulation/combat/doomsday-orange';
import {acquireExpeditionHero} from '../src/simulation/combat/expedition-heroes';
import {maturity,validateEvolution} from '../src/simulation/combat/evolution-state';
import {rank as plagueRank,validatePlague} from '../src/simulation/combat/plague-state';
import {rank as psiRank,validatePsionic} from '../src/simulation/combat/psionic-state';
import {unityRank,validateUnity} from '../src/simulation/combat/unity-state';
import {swarmSlots,validateZergSwarmState} from '../src/simulation/combat/zerg-swarm-state';
import {applyArc} from '../src/simulation/progression/archaeology-acquisition';
import {applyEvolution} from '../src/simulation/progression/evolution-acquisition';
import {applyPlague} from '../src/simulation/progression/plague-acquisition';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';
import {applyUnity} from '../src/simulation/progression/unity-acquisition';
import {applySwarmCard} from '../src/simulation/progression/zerg-swarm-acquisition';
import {addBuildProgress,buildCardRank,buildOrangeClaims,type BuildBranch,type BuildCardId} from '../src/simulation/progression/build-progress';
import type {OrangeShort} from '../src/simulation/combat/orange-maturation';

const make=(race:'zerg'|'protoss'|'terran')=>new World({race,waves:false,sandbox:true,terrain:false,obstacles:[],seed:819});
const order=['O03','O01','O02'] as const;
const addPointMilestone=(w:World,branch:BuildBranch)=>{
 addBuildProgress(w.expedition,branch,3);prepareArmedChoices(w);
};
const claim=(w:World,id:BuildCardId)=>{
 const choice=pendingBuildChoice(w);
 assert.ok(choice&&choice.offers.includes(id),id);
 assert.ok(w.claimBuildChoice(choice.id,w.expedition.shopRevision,id),id);
};
const roundTrip=(w:World)=>w.restoreRun(readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()})).bundle.run!);

for(const branch of [
 {name:'archaeology',apply:(w:World,id:OrangeShort)=>applyArc(w,'ARC-'+id as `ARC-${OrangeShort}`),
  state:(w:World)=>w.expedition.archaeology!,rank:arcRank,check:(w:World)=>validateArc(w.expedition.archaeology,'protoss')},
 {name:'psionic',apply:(w:World,id:OrangeShort)=>applyPsionic(w,'PSI-'+id as `PSI-${OrangeShort}`),
  state:(w:World)=>w.expedition.psionic!,rank:psiRank,check:(w:World)=>validatePsionic(w.expedition.psionic,'protoss')},
 {name:'unity',apply:(w:World,id:OrangeShort)=>applyUnity(w,'UNI-'+id as `UNI-${OrangeShort}`),
  state:(w:World)=>w.expedition.unity!,rank:unityRank,check:(w:World)=>validateUnity(w.expedition.unity,'protoss')},
]){
 test(branch.name+' keeps the legacy first clock and matures subsequently acquired orange cards independently',()=>{
  const w=make('protoss');
  assert.ok(branch.apply(w,order[0]));
  const s=branch.state(w);
  s.active=120;
  assert.equal(s.orangeStarts,undefined);
  assert.doesNotThrow(()=>branch.check(w));
  assert.equal(branch.rank(w,order[0]),2);
  assert.ok(branch.apply(w,order[1]));
  s.active=240;
  assert.ok(branch.apply(w,order[2]));
  assert.deepEqual(order.map(id=>branch.rank(w,id)),[3,2,1]);
  assert.equal(branch.apply(w,order[0]),false);
  assert.doesNotThrow(()=>branch.check(w));
  s.orangeStarts!.O02=s.active+1;
  assert.throws(()=>branch.check(w));
 });
}

test('plague preserves different maturity stages through save, export and restore',()=>{
 const w=make('zerg');w.start();
 const exportRun=()=>writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()});
 assert.ok(applyPlague(w,'ZPL-O03'));
 w.expedition.plague!.active=7200;
 w.restoreRun(readArchive(exportRun()).bundle.run!);
 assert.equal(plagueRank(w.expedition.plague!,'O03'),2);
 assert.ok(applyPlague(w,'ZPL-O01'));
 w.expedition.plague!.active=14400;
 assert.ok(applyPlague(w,'ZPL-O02'));
 w.restoreRun(readArchive(exportRun()).bundle.run!);
 const saved=w.expedition.plague!;
 assert.deepEqual(order.map(id=>plagueRank(saved,id)),[3,2,1]);
 delete saved.orangeStarts!.O01;
 assert.throws(()=>validatePlague(saved,'zerg'));
});

test('evolution uses individual stages for production and keeps the chosen chief',()=>{
 const w=make('zerg');
 assert.ok(applyEvolution(w,'EVO-O01'));
 const s=w.expedition.evolution!;
 s.orangeClock=s.active=240;
 assert.ok(applyEvolution(w,'EVO-O03'));
 assert.equal(applyEvolution(w,'EVO-O02'),false);
 const chief={id:'niadra' as const,rank:1,entityId:null,skillReady:0,revivePaid:false,awaitingSpawn:true};
 w.heroes.set(chief.id,chief);
 assert.ok(applyEvolution(w,'EVO-O02',undefined,chief.id));
 assert.deepEqual([maturity(s,'O01'),maturity(s,'O02'),maturity(s,'O03')],[3,1,1]);
 assert.equal(productionQuote(w,'evolution_queen').seconds,70);
 assert.equal(productionQuote(w,'evolution_xenomorph').seconds,60);
 const saved=structuredClone(s);
 validateEvolution(saved,'zerg');
 assert.equal(saved.hero,chief.id);
 assert.deepEqual(saved.orangeStarts,{O03:240,O02:240});
});

test('swarm keeps the twin hero and sixth slot when the third orange is applied',()=>{
 const w=make('zerg');
 const hero={id:'niadra' as const,rank:1,entityId:null,skillReady:0,revivePaid:false,awaitingSpawn:true};
 w.heroes.set(hero.id,hero);
 assert.ok(applySwarmCard(w,'ZSW-O01',undefined,hero.id));
 assert.ok(applySwarmCard(w,'ZSW-O02'));
 assert.ok(applySwarmCard(w,'ZSW-O03'));
 const saved=structuredClone(w.expedition.zergSwarm!);
 validateZergSwarmState(saved,'zerg');
 assert.equal(swarmSlots(saved,5),6);
 assert.equal(saved.twin?.hero,hero.id);
 assert.equal(saved.ranks['ZSW-O03'],1);
});

test('a legacy evolution checkpoint at 34 points keeps army, queen and receipts while topping up its oranges',()=>{
 const w=make('zerg');w.start();w.endStage();
 const branch='zerg-evolution';
 for(let i=0;i<3;i++){
  addPointMilestone(w,branch);
  const node=pendingBuildChoice(w)!;
  claim(w,node.offers.find(id=>id!=='EVO-N04')!);
 }
 addPointMilestone(w,branch);claim(w,'EVO-O01');
 const s=w.expedition.evolution!;
 s.active=s.orangeClock=240;
 w.expedition.familySlots.push('evolution_queen');
 const queen=w.addFamilyMember('evolution_queen',w.anchor);
 const members=w.allies().map(u=>u.id);
 const build=w.expedition.build!;
 build.counts[branch]=34;
 const oldReceipts=structuredClone(build.milestones);
 roundTrip(w);
 assert.equal(pendingBuildChoice(w)?.at,15);
 assert.deepEqual(pendingBuildChoice(w)?.offers,['EVO-O02','EVO-O03']);
 const building=w.expedition.building!;
 const hatchery=building.groups.find(g=>g.kind==='hatchery')!;
 const oldOutputs=[...hatchery.outputs];
 assert.deepEqual(oldOutputs,['zergling','evolution_queen']);
 claim(w,'EVO-O03');
 assert.deepEqual(hatchery.outputs,oldOutputs);
 assert.ok(canProduce(building,hatchery,'evolution_xenomorph'));
 assert.equal(pendingBuildChoice(w),undefined);
 roundTrip(w);
 const afterAlien=w.expedition.evolution!;
 afterAlien.active=afterAlien.orangeClock=360;
 const chief={id:'niadra' as const,rank:1,entityId:null,skillReady:0,revivePaid:false,awaitingSpawn:true};
 w.heroes.set(chief.id,chief);
 prepareArmedChoices(w);
 assert.equal(pendingBuildChoice(w)?.at,18);
 assert.deepEqual(pendingBuildChoice(w)?.offers,['EVO-O02']);
 claim(w,'EVO-O02');
 roundTrip(w);
 assert.deepEqual(buildOrangeClaims(w.expedition.build),['EVO-O01','EVO-O03','EVO-O02']);
 assert.deepEqual(w.expedition.build!.milestones,oldReceipts);
 assert.equal(w.expedition.build!.counts[branch],34);
 assert.deepEqual(w.allies().map(u=>u.id),members);
 assert.equal(w.entities.get(queen.id)?.unitType,'evolution_queen');
 assert.equal(w.expedition.evolution!.hero,chief.id);
 assert.deepEqual(order.map(id=>maturity(w.expedition.evolution!,id)),[2,3,1]);
 const invalidClock=w.captureRun();
 invalidClock.state.expedition.evolution!.orangeStarts={O01:240,O02:360};
 assert.throws(()=>w.restoreRun(invalidClock,true),/橙卡计时/);
 invalidClock.state.expedition.evolution!.orangeStarts={O03:360,O02:240};
 assert.throws(()=>w.restoreRun(invalidClock,true),/橙卡计时/);
 const missingClaim=w.captureRun();
 missingClaim.state.expedition.build!.extraOrange!.pop();
 assert.throws(()=>w.restoreRun(missingClaim,true),/橙卡持有/);
});

for(const [branch,ids] of [
 ['armed',['O03','O01','O02']],
 ['doomsday',['M-O03','M-O01','M-O02']],
 ['bio',['BIO-O02','BIO-O03','BIO-O01']],
] as const){
 test(branch+' keeps the three different orange receipts and their identities on restore',()=>{
  const w=make('terran');w.start();w.endStage();
  assert.ok(acquireExpeditionHero(w,'raynor',()=>true));
  if(branch==='doomsday'){
   w.expedition.familySlots.push('tank');
   w.addFamilyMember('tank',w.anchor,3);
  }
  for(let i=0;i<3;i++){
   addPointMilestone(w,branch);claim(w,pendingBuildChoice(w)!.offers[0]);
  }
  for(const id of ids){addPointMilestone(w,branch);claim(w,id);}
  roundTrip(w);
  assert.deepEqual(buildOrangeClaims(w.expedition.build),ids);
  assert.deepEqual(ids.map(id=>buildCardRank(w.expedition,id)),[1,1,1]);
  if(branch==='armed'){
   const state=w.expedition.support.armed!;
   assert.ok(ids.every(id=>!state.nodeReserves[id]));
  }
  if(branch==='doomsday'){
   assert.ok(armoredDriver(w,w.heroEntity('raynor')!));
   assert.equal(w.allies().filter(u=>u.temporaryKind==='doomsday-gundam').length,1);
   assert.equal(w.familyBodies('tank')[0].doomsday?.special,'M-O03');
  }
  if(branch==='bio'){
   assert.ok(bioEligible(w,w.heroEntity('raynor')!));
   assert.equal(w.allies().filter(u=>u.heroId==='kerrigan').length,1);
   assert.equal(w.heroes.get('kerrigan')?.rank,5);
   assert.equal(w.familySeatCount('marine'),1);
   assert.ok(w.familyBodies('marine')[0].rank>=25);
  }
 });
}
