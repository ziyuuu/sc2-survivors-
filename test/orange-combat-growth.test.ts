import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareArmedFleet} from '../src/simulation/combat/armed-fleet-dispatch';
import {productionQuote,updateExpeditionProduction} from '../src/simulation/expedition-production';
import {ARMED_CARD_BY_ID} from '../src/data/terran-armed-support';
import {armedCounterLoss,tickArmedCounterattack} from '../src/simulation/combat/armed-counterattack';
import {tickArmedPlanetary} from '../src/simulation/combat/armed-planetary';
import {armedStageKey,reserveArmedDispatch} from '../src/simulation/combat/armed-support';
import {absorbHeroArmor} from '../src/simulation/combat/doomsday-orange';
import {recordGundamDeath,reconcileGundam} from '../src/simulation/combat/doomsday-gundam';
import {captureSwarmAttack,onSwarmResolvedHit,applySwarmSpore} from '../src/simulation/combat/zerg-swarm-spores';
import {tickSwarmHero} from '../src/simulation/combat/zerg-swarm-heroes';
import {compositeHeroBuff} from '../src/simulation/combat/team-auras';
import {advanceOrangeCombatClocks,initialOrangeContact} from '../src/simulation/combat/orange-combat-growth';
import {createPair} from '../src/simulation/zerg-brood';
import {applyBioPurchase} from '../src/simulation/combat/bio-acquisition';
import {bioJungleGrowth} from '../src/simulation/combat/bio-life';
import {rankStats} from '../src/data/ranks';
import {catalogueCards,IntermissionNavigation,renderIntermission} from '../src/ui/presentation/intermission';
import {armedNodeViews} from '../src/ui/presentation/armed-cards';
import {renderEnhancements} from '../src/ui/presentation/base-panels';
import {cardPresentation} from '../src/ui/intermission-skin/presentation';
import {ORANGE_COMBAT_GROWTH,type CombatOrangeId} from '../src/data/orange-combat-growth';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {World} from '../src/simulation/world';
import {pendingBuildChoice,prepareArmedChoices} from '../src/simulation/combat/armed-support';
import {addBuildProgress,type BuildBranch,type BuildCardId} from '../src/simulation/progression/build-progress';

function shop(race:'terran'|'zerg'='terran'){
 const w=new World({race,waves:false,sandbox:true,terrain:false,obstacles:[],seed:819});
 w.start();w.endStage();return w;
}
function next(w:World,branch:BuildBranch,pick?:BuildCardId){
 addBuildProgress(w.expedition,branch,3);prepareArmedChoices(w);
 const choice=pendingBuildChoice(w);assert.ok(choice);
 assert.ok(w.claimBuildChoice(choice.id,w.expedition.shopRevision,pick??choice.offers[0]));
}
function first(w:World,branch:BuildBranch,pick:BuildCardId){
 for(let i=0;i<3;i++)next(w,branch);
 next(w,branch,pick);
}
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
function restore(w:World){
 const run=readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()})).bundle.run!;
 w.restoreRun(run);
}
function clock(w:World,id:CombatOrangeId,ticks:number){
 w.expedition.build!.orangeCombatTicks![id]=ticks;
}
function battle(w:World){
 while(w.phase==='reward')assert.ok(w.skipReward());
 w.missions.enabled=w.encounters.enabled=false;
 w.starship.enabled=false;w.paused=false;
}
function contact(w:World){
 const a=w.addUnit('marine','terran',w.anchor.x,w.anchor.z);
 const enemy=w.addUnit('roach','zerg',a.x+2,a.z);enemy.maxHp=enemy.hp=10000;
 a.attackTarget=enemy.id;enemy.attackTarget=a.id;return {a,enemy};
}
test('each new orange starts at zero and a legacy checkpoint starts its owned cards together without replaying claims',()=>{
 const w=shop();first(w,'armed','O02');
 const b=w.expedition.build!;
 assert.deepEqual(b.orangeCombatTicks,{O02:0});
 b.orangeCombatTicks!.O02=7213;
 next(w,'armed','O01');next(w,'armed','O03');
 assert.deepEqual(b.orangeCombatTicks,{O02:7213,O01:0,O03:0});
 const saved=w.captureRun(),legacy=structuredClone(saved);
 delete legacy.state.expedition.build!.orangeCombatTicks;
 w.restoreRun(legacy);
 assert.deepEqual(w.expedition.build!.orangeCombatTicks,{O02:0,O01:0,O03:0});
 assert.deepEqual(w.expedition.build!.extraOrange,legacy.state.expedition.build!.extraOrange);
 w.restoreRun(saved);
 assert.deepEqual(w.expedition.build!.orangeCombatTicks,{O02:7213,O01:0,O03:0});
 const partial=structuredClone(saved);
 partial.state.expedition.build!.orangeCombatTicks={O02:7213};
 w.restoreRun(partial);
 assert.deepEqual(w.expedition.build!.orangeCombatTicks,{O02:7213,O01:0,O03:0});
 assert.deepEqual(w.expedition.build!.extraOrange,saved.state.expedition.build!.extraOrange);
 for(const clocks of [{O02:7213,'M-O01':0},{O02:null},{O02:-1},{O02:3.5},{O02:14401},{O02:7213,O03:1}]){
  const invalid=structuredClone(partial);
  Object.assign(invalid.state.expedition.build!,{orangeCombatTicks:clocks});
  assert.throws(()=>w.restoreRun(invalid),/橙卡交战计时/);
 }
});

test('one normal engagement tick advances all owned clocks across both boundaries, and the last valid opponent controls freezing',()=>{
 const w=shop();first(w,'armed','O01');next(w,'armed','O03');next(w,'armed','O02');
 const ticks=w.expedition.build!.orangeCombatTicks!;
 Object.assign(ticks,{O01:14399,O03:7199,O02:0});
 w.step();assert.equal(ticks.O01,14399,'intermission');
 battle(w);w.entities.clear();
 const {a,enemy}=contact(w);const original={...ticks};
 w.paused=true;w.step();assert.deepEqual(ticks,original);w.paused=false;
 enemy.experience={encounterClass:'experience',rewardProfile:'none',rescueNeutral:true,origin:'legacy',health:.05};
 w.step();assert.deepEqual(ticks,original);
 delete enemy.experience;
 a.attackTarget=enemy.id;enemy.attackTarget=a.id;w.step();
 assert.deepEqual(ticks,{O01:14400,O03:7200,O02:1});
 assert.match(w.notice,/绝境反攻.*Ⅲ/);assert.match(w.notice,/行星要塞.*Ⅱ/);
 a.attackTarget=null;enemy.attackTarget=null;enemy.x=a.x+45;w.step();
 assert.deepEqual(ticks,{O01:14400,O03:7200,O02:1});
 restore(w);assert.deepEqual({...w.expedition.build!.orangeCombatTicks},ticks);
 const bad=w.captureRun();bad.state.expedition.build!.orangeCombatTicks!.O02=7201;
 assert.throws(()=>w.restoreRun(bad),/橙卡交战计时/);
});

test('one fixed step observes at most one target scan for three unfinished cards and skips unowned or mature cards',()=>{
 const w=shop();
 const observe=()=>{
  let scans=0;
  const values=w.entities.values;
  w.entities.values=function(){scans++;return values.call(this);};
  try{return [initialOrangeContact(w),scans];}finally{delete (w.entities as Partial<typeof w.entities>).values;}
 };
 assert.deepEqual(observe(),[undefined,0]);
 first(w,'armed','O01');next(w,'armed','O02');next(w,'armed','O03');battle(w);w.entities.clear();
 assert.deepEqual(observe(),[false,1]);
 const {a,enemy}=contact(w);assert.deepEqual(observe(),[true,1]);
 w.missions.fleet.ceasefire=true;assert.deepEqual(observe(),[undefined,0]);w.missions.fleet.ceasefire=false;
 a.attackTarget=enemy.attackTarget=null;
 for(const id of ['O01','O02','O03'] as const)clock(w,id,14400);
 assert.deepEqual(observe(),[undefined,0]);
});

test('damage from a committed attack earns its actual step after disengagement and multiple hits cannot multiply it',()=>{
 const w=shop();first(w,'armed','O01');next(w,'armed','O02');battle(w);w.entities.clear();
 const {a,enemy}=contact(w);a.attackTarget=enemy.attackTarget=null;enemy.x=a.x+23;enemy.armor=0;
 const clocks=w.expedition.build!.orangeCombatTicks!;
 w.updateUnit=(u)=>{
  if(u===a)for(let i=0;i<3;i++)w.hitOverTime(enemy,3,[],1,'terran',0,1,a.id);
 };
 const before=enemy.hp;w.step();assert.ok(enemy.hp<before);
 assert.deepEqual(clocks,{O01:1,O02:1});
 enemy.experience={encounterClass:'experience',rewardProfile:'none',rescueNeutral:true,origin:'legacy',health:.05};
 w.step();assert.deepEqual(clocks,{O01:1,O02:1});
 const release=w.acquireInterfacePause();w.step();release();assert.deepEqual(clocks,{O01:1,O02:1});
 restore(w);w.step();assert.deepEqual(w.expedition.build!.orangeCombatTicks,clocks,'restored battle awaits a real resume');
});

test('counterattack grants stage-specific shield lives to the army and its temporary hero, never extending a shield on maturation alone',()=>{
 for(const [stage,seconds] of [12,13,14].entries()){
  const w=shop();first(w,'armed','O01');battle(w);clock(w,'O01',stage*7200);
  const a=w.expedition.support.armed!,marine=w.allies()[0];
  w.random=()=>0;
  for(let i=0;i<10;i++)armedCounterLoss(w,{entityId:10000+i,generation:0,family:'marine',rank:1,tick:w.tick});
  const counter=a.counter!;assert.equal(counter.invulnerableUntil-w.tick,180);
  w.tick+=ARMED_CARD_BY_ID.O01.params.finishTick;tickArmedCounterattack(w);
  const shield=(id:number)=>a.unitStatus[id].cardShields!.find(s=>s.source==='O01')!;
  assert.equal(shield(marine.id).untilTick,w.tick+seconds*60);assert.ok(shield(marine.id).amount>=1500);
  assert.equal(shield(counter.temporaryHero!.entityId!).untilTick,shield(marine.id).untilTick);
  clock(w,'O01',14400);tickArmedCounterattack(w);
  assert.equal(shield(marine.id).untilTick,w.tick+seconds*60);
 }
});

test('planetary regular shells use current maturity while the charged beam keeps its fixed payload',()=>{
 const w=shop();first(w,'armed','O03');battle(w);
 const enemy=w.addUnit('roach','zerg',w.anchor.x,w.anchor.z+5);enemy.maxHp=enemy.hp=100000;enemy.armor=0;
 w.tick=120;w.time=2;const a=w.expedition.support.armed!;
 a.hold={point:{x:w.anchor.x,z:w.anchor.z},sinceTick:0,stageKey:armedStageKey(w)};
 assert.ok(reserveArmedDispatch(w,'O03'));w.advance(.4);
 const d=a.deployments.find(d=>d.cardId==='O03')!,fort=w.fortifications.get(d.id)!;enemy.x=fort.x;enemy.z=fort.z+4;enemy.armor=0;
 d.charges=1;
 for(const [stage,damage] of [90,99,108].entries()){
  clock(w,'O03',stage*7200);fort.nextActionAt=0;
  const before=enemy.hp;tickArmedPlanetary(w);close(before-enemy.hp,damage);
  close(d.sweep!.damage,ARMED_CARD_BY_ID.O03.params.pierceDamage);
  assert.equal(d.passengers.length,3);
 }
});

test('driver shield adds only the new percentage at each maturity and preserves spent armor across re-entry and archive',()=>{
 const w=shop();first(w,'doomsday','M-O01');battle(w);assert.ok(w.acquireHero('raynor'));
 let hero=w.heroEntity('raynor')!;
 const initial=hero.maxHp;close(hero.doomsday!.heroArmor!.max,.25*initial);
 absorbHeroArmor(w,hero,.20*initial);
 for(const [i,pct] of [.275,.30].entries()){
  clock(w,'M-O01',(i+1)*7200);w.refreshStats(hero);
  close(hero.doomsday!.heroArmor!.remaining,(pct-.20)*initial);
  w.refreshStats(hero);restore(w);hero=w.heroEntity('raynor')!;w.refreshStats(hero);
  close(hero.doomsday!.heroArmor!.max,pct*initial);close(hero.doomsday!.heroArmor!.remaining,(pct-.20)*initial);
 }
});

test('a Gundam return stays booked after maturity and restores exactly one body at the original due time',()=>{
 const w=shop();first(w,'doomsday','M-O02');battle(w);
 for(const [i,seconds] of [60,55,50].entries()){
  const body=reconcileGundam(w)!;clock(w,'M-O02',i*7200);
  body.hp=0;body.deadAt=w.time;recordGundamDeath(w,body);
  const due=w.time+seconds;assert.equal(w.expedition.doomsday!.gundam!.returnAt,due);
  clock(w,'M-O02',Math.min(i+1,2)*7200);restore(w);w.paused=false;
  w.time=due-1/60;reconcileGundam(w);assert.equal(w.expedition.doomsday!.gundam!.returnAt,due);
  w.time=due;w.tick=Math.round(w.time*60);const returned=reconcileGundam(w)!;
  assert.ok(returned&&returned.id!==body.id);assert.equal(reconcileGundam(w)!.id,returned.id);
  assert.equal(w.allies().filter(a=>a.doomsday?.special==='M-O02').length,1);
 }
});

test('deeply wounded fortress keeps its absolute wound through stat refresh, new max life and saved refit',()=>{
 const w=shop();const tank=w.addUnit('tank','terran',0,0);first(w,'doomsday','M-O03');
 assert.equal(tank.doomsday?.special,'M-O03');w.refreshStats(tank,true);
 const baseline=tank.maxHp,damage=tank.weaponDamage,period=tank.attackPeriod,lost=baseline*.9; tank.hp=baseline-lost;
 for(const [i,factor] of [2.5,2.625,2.75].entries()){
  clock(w,'M-O03',7200*i);const current=w.entities.get(tank.id)!;w.refreshStats(current);
  close(current.maxHp,baseline*factor/2.5);close(current.maxHp-current.hp,lost);
  close(current.weaponDamage,damage);close(current.attackPeriod,period);
  restore(w);assert.equal(w.expedition.doomsday!.blueprints!['M-O03']!.host!.entityId,tank.id);
 }
});

test('only newly prepared fleet volleys gain damage and every dispatch still carries six ranked units',()=>{
 const w=shop();first(w,'armed','O02');w.addUnit('roach','zerg',3,0);
 const snapshots=[0,7200,14400].map(ticks=>{
  w.expedition.build!.orangeCombatTicks={O02:ticks};
  const wave=prepareArmedFleet(w,'O02','test',p=>p);assert.ok(wave);
  assert.deepEqual(wave.deployments.map(d=>d.passengers[0].rank),[5,5,5,5,5,5]);
  return wave;
 });
 assert.deepEqual(snapshots.map(wave=>wave.shots.map(s=>s.damage)),[70,77,84].map(n=>Array(4).fill(n)));
});
test('sixth family discount applies to new body quotes alone at each maturity',()=>{
 const w=shop('zerg');first(w,'zerg-swarm','ZSW-O02');
 w.expedition.familySlots=['zergling','roach','baneling','ravager','mutalisk','hydralisk'];
 const baseline=productionQuote(w,'hydralisk');
 for(const [i,factor] of [1,.95,.90].entries()){
  w.expedition.build!.orangeCombatTicks={'ZSW-O02':7200*i};
  assert.deepEqual(productionQuote(w,'hydralisk'),{...baseline,seconds:baseline.seconds*factor});
  assert.equal(productionQuote(w,'hydralisk','rankTraining').seconds,baseline.seconds);
 }
});

test('Terran hero maximum life matures only the positive bio increment and preserves its injured fraction',()=>{
 const w=shop();assert.ok(w.acquireHero('raynor'));first(w,'bio','BIO-O01');battle(w);
 const raynor=w.heroEntity('raynor')!,base=raynor.maxHp;
 assert.ok(applyBioPurchase(w,'BIO-P01','test-bio-vitals'));
 const original={damage:raynor.weaponDamage,armor:raynor.armor,period:raynor.attackPeriod};
 for(const [stage,factor] of [1.75,1.82,1.90].entries()){
  clock(w,'BIO-O01',stage*7200);raynor.hp=raynor.maxHp*.38;w.refreshStats(raynor);
  close(raynor.maxHp,base*(1+.4*factor));close(raynor.hp/raynor.maxHp,.38);
  assert.deepEqual({damage:raynor.weaponDamage,armor:raynor.armor,period:raynor.attackPeriod},original);
 }
});

test('queen and follower get the approved full and half attack auras while her other stats, body, rank and skill receipt survive',()=>{
 const w=shop();first(w,'bio','BIO-O02');battle(w);
 const queen=w.heroEntity('kerrigan')!,marine=w.addUnit('marine','terran',queen.x+.5,queen.z);
 const follower=w.addUnit('zergling','terran',queen.x+1,queen.z);
 follower.temporary=true;follower.bio={role:'hound',host:marine.id,followDamage:10,followHp:150};
 const queenRecord=structuredClone(w.heroes.get('kerrigan')!);
 const initial=compositeHeroBuff(w,marine),initialFollower=compositeHeroBuff(w,follower);
 for(const [stage,attack] of [.75,.78,.80].entries()){
  clock(w,'BIO-O02',7200*stage);
  assert.deepEqual(compositeHeroBuff(w,marine),{...initial,damage:attack});
  assert.deepEqual(compositeHeroBuff(w,follower),{...initialFollower,damage:attack*.5});
  w.refreshStats(follower);close(follower.weaponDamage,10*(1+attack*.5));
  assert.deepEqual(w.heroes.get('kerrigan'),queenRecord);
  assert.equal(w.allies().filter(u=>u.heroId==='kerrigan').length,1);
 }
});

test('jungle changes the rank health increment once while a seated, injured body keeps its fraction, rank and firepower',()=>{
 const w=shop();first(w,'bio','BIO-O03');battle(w);contact(w);
 const member=w.allies().find(u=>u.bio?.seated)!;assert.ok(member);
 const rank=member.rank,base=rankStats(rank),one=rankStats(1);
 const identity=w.allies().map(u=>u.id),damage=member.weaponDamage,period=member.attackPeriod,armor=member.armor;
 for(const [stage,factor] of [1.50,1.55,1.60].entries()){
  if(stage){
   member.hp=member.maxHp*.27;clock(w,'BIO-O03',stage*7200-1);
   assert.equal(initialOrangeContact(w),true);advanceOrangeCombatClocks(w);
   close(member.hp/member.maxHp,.27);
  }
  close(bioJungleGrowth(w,member)!.health,one.health+(base.health-one.health)*factor);
  close(member.weaponDamage,damage);close(member.attackPeriod,period);close(member.armor,armor);
  assert.equal(member.rank,rank);assert.deepEqual(w.allies().map(u=>u.id),identity);
 }
});

test('swarm single-body recovery takes exactly 60 seconds and uses the maturity at recovery, without healing the survivor',()=>{
 const w=shop('zerg');assert.ok(w.acquireHero('zagara'));first(w,'zerg-swarm','ZSW-O01');battle(w);
 const baseId=w.heroEntity('zagara')!.id,skill=w.heroes.get('zagara')!.skillReady;
 for(const [stage,pct] of [.5,.55,.6].entries()){
  const base=w.entities.get(baseId)!;base.hp=base.maxHp*.37;
  tickSwarmHero(w);const twin=w.expedition.zergSwarm!.twin!,child=w.entities.get(twin.body!)!;
  assert.ok(child.hp>0);w.hit(child,1e7,[],1,'zerg');
  const due=w.time+60;assert.equal(twin.next,due);
  clock(w,'ZSW-O01',stage*7200);restore(w);w.paused=false;
  w.time=due-1/60;tickSwarmHero(w);assert.equal(w.allies().filter(u=>u.heroId==='zagara').length,1);
  w.time=due;w.tick=Math.round(due*60);tickSwarmHero(w);
  const revived=w.entities.get(w.expedition.zergSwarm!.twin!.body!)!;
  close(revived.hp/revived.maxHp,pct);close(w.entities.get(baseId)!.hp/w.entities.get(baseId)!.maxHp,.37);
  assert.equal(w.heroes.get('zagara')!.skillReady,skill);assert.equal(w.allies().filter(u=>u.heroId==='zagara').length,2);
 }
});

test('sixth family work in the ledger is priced once at order creation and survives load with its remaining work',()=>{
 const w=shop('zerg');first(w,'zerg-swarm','ZSW-O02');battle(w);
 w.expedition.familySlots=['roach','baneling','queen','ravager','mutalisk','zergling'];
 w.wallet={minerals:5000,gas:1000};w.expedition.ledger=[];
 const price=productionQuote(w,'zergling'),caps=w.expedition.familySlots.map(f=>w.familyMemberCap(f));
 clock(w,'ZSW-O02',7200);updateExpeditionProduction(w,0,true);
 const job=w.expedition.ledger.find(j=>j.family==='zergling')!;
 assert.equal(job.passengers.length,2);assert.ok(job.passengers.every(p=>p.purpose==='body'));
 assert.equal(job.remaining,price.seconds*.95);
 const passengers=structuredClone(job.passengers);clock(w,'ZSW-O02',14400);
 updateExpeditionProduction(w,.5,false);restore(w);
 const restored=w.expedition.ledger.find(j=>j.id===job.id)!;
 close(restored.remaining,price.seconds*.95-.5);assert.deepEqual(restored.passengers,passengers);
 assert.deepEqual(w.expedition.familySlots.map(f=>w.familyMemberCap(f)),caps);
 close(productionQuote(w,'zergling').seconds,price.seconds*.90);
});

test('two normal hatcheries independently book a sixth-family body and a promotion in the same production cycle',()=>{
 const w=shop('zerg');first(w,'zerg-swarm','ZSW-O02');
 w.expedition.familySlots=['roach','baneling','queen','ravager','mutalisk','zergling'];
 assert.ok(w.grantFacility('hatchery'));battle(w);w.expedition.ledger=[];
 for(let i=w.familySeatCount('zergling');i<w.familyMemberCap('zergling')-1;i++)createPair(w,{x:i*2,z:0});
 w.wallet={minerals:5000,gas:1000};clock(w,'ZSW-O02',14400);
 const body=productionQuote(w,'zergling'),rank=productionQuote(w,'zergling','rankTraining');
 updateExpeditionProduction(w,0,true);
 const orders=w.expedition.ledger.filter(job=>job.family==='zergling'&&job.state==='training');
 assert.equal(orders.length,2);
 const durations=Object.fromEntries(orders.map(j=>[j.passengers[0].purpose,j.remaining]));
 assert.deepEqual(durations,{body:body.seconds,rankTraining:rank.seconds});
 assert.deepEqual(orders.flatMap(j=>j.passengers.map(p=>p.paid)),orders.flatMap(j=>j.passengers.map(()=>({minerals:body.minerals,gas:body.gas}))));
});

test('swarm spread crosses each probability boundary with one physical roll and requires B03 and an existing mark',()=>{
 const seedFor=(sample:number)=>Math.round((sample*4294967296-1013904223)/1664525);
 for(const [stage,threshold] of [.35,.38,.41].entries()){
  for(const [sample,shouldSpread] of [[threshold-.002,true],[threshold+.002,false]] as const){
   const w=shop('zerg');first(w,'zerg-swarm','ZSW-O03');battle(w);clock(w,'ZSW-O03',stage*7200);
   const src=w.allies().find(u=>u.unitType==='zergling')!;
   const host=w.addUnit('roach','zerg',src.x+1,src.z),adj=w.addUnit('roach','zerg',src.x+2,src.z);
   const s=w.expedition.zergSwarm!;applySwarmSpore(w,host);
   captureSwarmAttack(w,src,host,1);const hit=src.swarmAttack!;
   const seed=seedFor(sample);s.rng.spores=seed;
   onSwarmResolvedHit(w,host,hit);assert.equal(s.rng.spores,seed);assert.equal(s.spores[adj.id],undefined);
   s.ranks['ZSW-B03']=1;onSwarmResolvedHit(w,host,hit);
   const rolled=(Math.imul(seed,1664525)+1013904223)>>>0;
   assert.equal(s.rng.spores,rolled);assert.equal(!!s.spores[adj.id],shouldSpread);
   onSwarmResolvedHit(w,host,hit);assert.equal(s.rng.spores,rolled);
  }
 }
});

test('all twelve orange card faces show growth and the normal enhancements panel lists each owned card and its next threshold',()=>{
 const w=shop();
 assert.doesNotMatch(renderEnhancements(w,'sources'),/已领取橙卡/);
 for(const key of Object.keys(ORANGE_COMBAT_GROWTH) as CombatOrangeId[]){
  const card=catalogueCards(w).find(c=>(c.armedId??c.doomsdayId??c.bioId??c.zergSwarmId)===key)!;
  assert.match(card.stat,/Ⅲ档/);assert.match(card.detail,/120秒.*240秒/);
  assert.ok(card.detail.includes(ORANGE_COMBAT_GROWTH[key].label));
 }
 for(let i=0;i<3;i++)next(w,'armed');addBuildProgress(w.expedition,'armed',3);prepareArmedChoices(w);
 for(const c of armedNodeViews(w)){assert.match(c.stat,/Ⅲ档/);assert.match(c.detailAttrs!,/120秒.*240秒/);}
 const pending=pendingBuildChoice(w)!;assert.ok(w.claimBuildChoice(pending.id,w.expedition.shopRevision,'O02'));clock(w,'O02',7200+300);
 const c=catalogueCards(w).find(c=>c.armedId==='O02')!,face=cardPresentation(w,c);
 assert.equal(face.current,'Ⅱ档');assert.match(face.simple,/每发开路炮基础伤害 77/);assert.match(face.detail,/125／240 秒/);
 next(w,'armed','O01');next(w,'armed','O03');
 assert.match(renderIntermission(w,'',new IntermissionNavigation()),/data-action="battle-progress"/);
 const panel=renderEnhancements(w,'sources');
 assert.match(panel,/data-action="battle-progress-tab"[^>]*data-tab="sources"/);
 assert.match(panel,/已领取橙卡/);
 assert.match(panel,/轨道远征军<\/b><br>当前Ⅱ档，每发开路炮基础伤害 77。有效交战 125／240 秒/);
 assert.match(panel,/绝境反攻<\/b><br>当前Ⅰ档，新发救援盾持续时间 12秒。有效交战 0／120 秒/);
 assert.match(panel,/行星要塞空投<\/b><br>当前Ⅰ档，要塞常规炮基础伤害 90。有效交战 0／120 秒/);
 clock(w,'O02',14400);assert.match(renderEnhancements(w,'sources'),/84。\s*本卡已达Ⅲ档/);
});
