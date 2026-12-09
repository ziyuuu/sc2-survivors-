import test from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {SC2_UNITS} from '../src/data/sc2-units';
import {ELITES} from '../src/data/elites';
import {ZERG_ELITE_IDS} from '../src/data/zerg-elites';
import {EVOLUTION_CARDS} from '../src/data/zerg-evolution';
import {deposit,sealBirth,mergeGenes,geneTotals,type GeneProfile} from '../src/simulation/combat/evolution-genes';
import {eligible,receiveGenes} from '../src/simulation/combat/evolution-members';
import {applyEvolution,consumeFeed,fuseFamily,selectEvolutionDonor} from '../src/simulation/progression/evolution-acquisition';
import {evolutionState} from '../src/simulation/combat/evolution-state';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {combatFxProfile,flightWeaponIdentity} from '../src/render/effects/combat-fx-profile';
import {tickWeaponFlights} from '../src/simulation/combat/weapon-flight';
import {fireEquipmentExtra} from '../src/simulation/starship/combat';
import {RUN_SCHEMA} from '../src/simulation/persistence/run-snapshot';
function world(){
 const w=new World({race:'zerg',seed:231123,sandbox:true,terrain:false,waves:false,obstacles:[]});w.start();
 w.entities.clear();w.expedition.zerglingPairs=[];w.expedition.familySlots=['roach','hydralisk','zergling'];w.expedition.evolution=evolutionState();
 for(const g of w.expedition.building!.groups)g.enabled=false;w.missions.enabled=w.encounters.enabled=false;return w;
}
test('R1 source coverage remains monotone across partial intervals and amplified returns',()=>{
 const x:GeneProfile={},back:GeneProfile={},old:GeneProfile={};
 deposit(x,'body:1','attack',100);deposit(x,'gear:1','armor',6);
 mergeGenes(back,x,.8);mergeGenes(old,x,1);assert.equal(mergeGenes(old,back,.6).attack,0);
 mergeGenes(old,x,1,1.2);assert.equal(geneTotals(old).attack,120);mergeGenes(old,old,1,1.2);assert.equal(geneTotals(old).attack,120);
 deposit(x,'body:1','attack',140);assert.equal(mergeGenes(old,x,.5).attack,20);assert.equal(old['body:1/attack'].length,2);
 assert.equal(mergeGenes(old,x,1,1.4).attack,56);assert.equal(geneTotals(old).attack,196);
});
test('45 cards expose 135 tiers and each orange unlock is applied once',()=>{
 assert.equal(EVOLUTION_CARDS.length,45);assert.equal(EVOLUTION_CARDS.flatMap(c=>c.tiers).length,135);
 const w=world();assert.ok(applyEvolution(w,'EVO-O01'));assert.equal(applyEvolution(w,'EVO-O01'),false);assert.ok(applyEvolution(w,'EVO-O03'));
});
test('each of 30 true elite bodies receives role-specific external points without changing its weapon identity',()=>{
 const w=world(),genes:GeneProfile={};deposit(genes,'test','attack',100);deposit(genes,'test','health',1000);deposit(genes,'test','armor',5);
 for(const id of ZERG_ELITE_IDS)for(const grade of [1,3,5]){
  const f=ELITES[id].family;w.expedition.familySlots=[f];const u=w.addUnit(f,'terran',0,0,grade);u.eliteId=id;u.modelKey=ELITES[id].model;w.refreshStats(u,true);
  const atk=u.weaponDamage,hp=u.maxHp,armor=u.armor;receiveGenes(w,u,genes,1);w.refreshStats(u);
  assert.ok(u.weaponDamage>=atk+149.99,id);assert.ok(u.maxHp>=hp+1699.99,id);assert.ok(u.armor>armor+5,id);
  const after=[u.weaponDamage,u.maxHp,u.armor];receiveGenes(w,u,genes,.8);w.refreshStats(u);
  assert.deepEqual([u.weaponDamage,u.maxHp,u.armor],after,id);assert.equal(u.modelKey,ELITES[id].model);w.entities.delete(u.id);
 }
});
test('automatic fusion consumes one complete twin seat and preserves elite bodies',()=>{
 const w=world();for(let i=0;i<4;i++)w.addFamilyMember('zergling',{x:i,z:0});const elite=w.familyBodies('zergling')[0];
 elite.eliteId='zergling.1';w.refreshStats(elite);assert.ok(applyEvolution(w,'EVO-G02'));
 assert.ok(fuseFamily(w,'zergling'));assert.equal(w.familySeatCount('zergling'),3);assert.equal(w.familyBodies('zergling').length,6);assert.ok(w.entities.has(elite.id));
 assert.equal(fuseFamily(w,'zergling'),false);
});
test('a confirmed representative digests across reload, retires orders and refunds once',()=>{
 const w=world(),target=w.addFamilyMember('roach',{x:0,z:0}),receiver=w.addFamilyMember('hydralisk',{x:2,z:0});
 w.expedition.ledger.push({id:w.nextJob++,family:'roach',line:'zerg.basic',facilityIds:[],remaining:5,state:'training',podId:null,passengers:[{status:'waiting',entityId:null,purpose:'body',paid:{minerals:17,gas:6}}]});
 const minerals=w.wallet.minerals;assert.equal(applyEvolution(w,'EVO-B02'),false);assert.ok(selectEvolutionDonor(w,'EVO-B02','roach',target.id));assert.ok(applyEvolution(w,'EVO-B02'));
 assert.equal(w.wallet.minerals,minerals+17);assert.equal(w.isFamilyAvailable('roach'),false);assert.equal(w.expedition.ledger[0].passengers[0].status,'refunded');
 const enemy=w.addUnit('roach','zerg',receiver.x,receiver.z+2);w.hit(enemy,1,[],1,'terran',1,1,receiver.id);
 w.advance(1.2);assert.ok(w.expedition.evolution!.digestion[0].elapsed>0);const snap=w.captureRun();
 w.restoreRun(snap);assert.equal(w.paused,true);w.paused=false;assert.equal(w.wallet.minerals,minerals+17);w.advance(.3);assert.ok(w.expedition.evolution!.digestion[0].elapsed>snap.state.expedition.evolution!.digestion[0].elapsed);
});
test('schema 26 and 27 remain readable, and an old archive cannot smuggle a newer evolution state',()=>{
 const w=world();delete w.expedition.evolution;const snap=w.captureRun();
 const archive=()=>writeArchive({profile:w.permanentProfile.exportJSON(),run:snap});
 for(const schema of [26,27]){Object.assign(snap,{schema});assert.equal(readArchive(archive()).bundle.run!.schema,RUN_SCHEMA);}
 snap.state.expedition.evolution=evolutionState();assert.throws(()=>readArchive(archive()),/进化/);
});

test('ten thousand sequential same-family donors retain disjoint births with bounded ledger and no historical backfill',()=>{
 const all:GeneProfile={},late:GeneProfile={},issued:Record<string,number>={};
 for(let i=0;i<10000;i++){const one:GeneProfile={};deposit(one,'receipt','attack',100);sealBirth(one,'receipt','feed:roach',issued);mergeGenes(all,one,.6);if(i>=9990)mergeGenes(late,one,.6);}
 assert.equal(geneTotals(all).attack,600000);assert.equal(geneTotals(late).attack,600);assert.ok(JSON.stringify(all).length<100);assert.ok(JSON.stringify(late).length<170);
 assert.equal(mergeGenes(all,late,.8).attack,0);
});

import {restoreLife,evolutionShot} from '../src/simulation/combat/evolution-combat';
import {matureLarvae,poolBalances,spawnAlien} from '../src/simulation/combat/evolution-orange';
import {evoBody} from '../src/simulation/combat/evolution-state';
import {evolutionScenario} from '../preview/zerg-evolution-20261123/scenarios';
import {readOption} from '../preview/zerg-evolution-20261123/options';
function close(actual:number,expected:number){assert.ok(Math.abs(expected-actual)<1e-6,actual+' versus '+expected);}
test('one hit consumes pooled reserve first and one heal records its full actual amount once',()=>{
 const w=world(),a=w.addFamilyMember('roach',{x:0,z:0}),b=w.addFamilyMember('hydralisk',{x:1,z:0});
 const s=w.expedition.evolution!;s.hero='niadra';s.ranks['EVO-O02']=1;s.ranks['EVO-G09']=3;
 const before=a.hp+b.hp,enemy=w.addUnit('roach','zerg',2,1);a.armor=0;b.armor=0;evoBody(b).reserve=19;
 const damage=w.stats.damage;w.hit(a,60,[],1,'zerg',0,1,enemy.id);close(b.evolution!.reserve,0);close(before-a.hp-b.hp,41);close(w.stats.damage-damage,41);
 const h=w.stats.healed;close(restoreLife(w,b,32,a),32);close(w.stats.healed-h,32);close(a.hp+b.hp,before-9);close(a.hp/a.maxHp,b.hp/b.maxHp);
 const record=w.captureRun();w.restoreRun(record);w.paused=false;const restored=w.familyBodies('roach')[0];close(restoreLife(w,restored,300,a),9);
 w.hit(restored,10000000,[],1,'zerg',0,1,enemy.id);assert.equal(w.allies().length,0);
});
test('shared life immediately includes a revived body with the same identity in the same tick',()=>{
 const w=world(),a=w.addFamilyMember('roach',{x:0,z:0}),b=w.addFamilyMember('hydralisk',{x:1,z:0});
 const s=w.expedition.evolution!;s.hero='niadra';s.ranks['EVO-O02']=1;
 assert.deepEqual(poolBalances(w).members,[a,b]);
 const revived=structuredClone(b);
 revived.hp=revived.maxHp/2;
 w.entities.set(revived.id,revived);
 const hp=a.hp+revived.hp;
 close(restoreLife(w,a,10,a),10);
 close(a.hp+revived.hp,hp+10);
 close(a.hp/a.maxHp,revived.hp/revived.maxHp);
 assert.equal(b.hp,b.maxHp);
});
test('repairing self or friendly damage grants no battle clock, blood blade or forge progress',()=>{
 const w=world(),u=w.addFamilyMember('roach',{x:0,z:0}),ally=w.addFamilyMember('hydralisk',{x:1,z:0});
 const s=w.expedition.evolution!;s.ranks={'EVO-B09':1,'EVO-N07':1};u.armor=0;
 const b=evoBody(u),enemy=w.addUnit('roach','zerg',2,1);
 for(const source of [u,ally]){
  w.hit(u,12,[],1,'terran',0,1,source.id);
  assert.ok(u.hp<u.maxHp);
  assert.equal(b.wound,0);
  assert.ok(restoreLife(w,u,100,ally)>0);
  assert.deepEqual([b.repaired,b.bladeRecovery,evoBody(ally).repaired,s.active],[0,0,0,0]);
  assert.equal(b.cooldowns.active,undefined);
 }
 w.hit(u,12,[],1,'zerg',0,1,enemy.id);
 assert.ok(b.wound>0);
 const lost=b.wound;
 close(restoreLife(w,u,100,ally),lost);
 close(b.repaired,lost);close(b.bladeRecovery,lost);close(evoBody(ally).repaired,lost);
});
test('alien larvae keep their panels across a multi-orange save and capped candidates retain their lineage',()=>{
 const w=world();assert.ok(applyEvolution(w,'EVO-O03'));assert.ok(applyEvolution(w,'EVO-O01'));
 w.expedition.familySlots.push('evolution_xenomorph');
 const mother=w.addFamilyMember('evolution_xenomorph',{x:0,z:0});
 function hatch(){const e=w.addUnit('roach','zerg',2,1);e.alienMark={parent:mother.id,line:mother.id,until:w.time+8};const prior=w.allies().filter(v=>v.alienLarva).map(v=>v.id);spawnAlien(w,e);e.hp=0;return w.allies().find(v=>!!v.alienLarva&&!prior.includes(v.id));}
 const first=hatch()!;assert.ok(first.temporary);const hp=first.maxHp;w.refreshStats(first);close(first.maxHp,hp);close(first.attackRange,4);
 for(let i=1;i<8;i++)assert.ok(hatch());assert.equal(hatch(),undefined);
 const snap=w.captureRun();w.restoreRun(snap);w.expedition.evolution!.active=60;w.paused=false;matureLarvae(w);
 assert.equal(w.familySeatCount('evolution_xenomorph'),5);const children=w.allies().filter(u=>u.alienLarva);assert.equal(children.length,4);assert.ok(children.every(u=>u.alienLarva!.pending));
 const adult=w.entities.get(first.id)!;assert.equal(adult.alienLine,mother.id);assert.equal(adult.temporary,false);assert.equal(adult.attackRange,7);assert.ok(adult.maxHp>hp*2);
});
test('W09 and G04 reduce a real periodic damage tick multiplicatively at each rank and survive reload',()=>{
 for(const r of [1,2,3]){const w=world(),a=w.addFamilyMember('roach',{x:0,z:0}),foe=w.addUnit('roach','zerg',30,25);for(let i=0;i<r;i++){applyEvolution(w,'EVO-W09');applyEvolution(w,'EVO-G04');}
  const dot=w.statuses.apply(a.id,foe.id,'corruption',0,3,w.time);dot.periodic={owner:'zerg',damage:50,interval:1,nextTick:1};
  const snap=w.captureRun();w.restoreRun(snap);w.paused=false;const restored=w.entities.get(a.id)!;
  w.statuses.tick(1,(effect,n,owner)=>w.hit(restored,n,[],1,owner,0,1,effect.source,false,false,0,false,false,false,{dot:true}));close(a.hp-restored.hp,50*(1-[.15,.22,.3][r-1])*(1-[.08,.12,.16][r-1]));
 }
});
test('G03 samples a legal family projectile and settles the same frozen leaf once after reload',()=>{
 const w=world(),a=w.addFamilyMember('hydralisk',{x:0,z:0}),foe=w.addUnit('roach','zerg',2,1);foe.hp=foe.maxHp=3000;
 assert.ok(applyEvolution(w,'EVO-G03'));w.expedition.evolution!.rng=1972;a.shotSequence=3;evolutionShot(w,a,foe,false);
 const flight=w.weaponFlights.find(v=>v.evolutionAmmo);assert.ok(flight,'seed must issue one mixed projectile');assert.ok(['hydralisk','roach'].includes(flight.evolutionAmmo!));assert.equal(foe.hp,3000);
 const snap=w.captureRun();w.restoreRun(snap);w.paused=false;assert.equal(w.weaponFlights.filter(p=>p.evolutionAmmo).length,1);
 const live=w.entities.get(foe.id)!;w.advance(.2);assert.ok(live.hp<3000);assert.equal(w.weaponFlights.filter(p=>p.id===flight.id).length,0);
});
test('three orange stages use the real active clock, preserve damage and do not sell additional copies',()=>{
 const scene=evolutionScenario(readOption(new URLSearchParams('card=EVO-O01&rank=1&cargo=clock'))),w=scene.world,s=w.expedition.evolution!;
 // Persist the enemy and the test battery for the duration. Actual hits and World steps drive all 14,400 ticks.
 const queen=w.entities.get(scene.leadId)!,foe=[...w.entities.values()].find(u=>u.owner==='zerg')!;
 foe.hp=foe.maxHp=1e9;foe.weaponDamage=0;foe.nextShotAt=10000;queen.hp=queen.maxHp*.8;
 const stages=new Set<number>();for(let i=0;i<242;i++){if(i%4===0)w.hit(foe,1,[],1,'terran',1,1,queen.id);w.advance(1);stages.add(queen.weaponDamage);}
 assert.equal(s.ranks['EVO-O01'],1);assert.ok(s.orangeClock>=240,'effective seconds '+s.orangeClock);assert.ok(stages.has(1440)&&stages.has(1800)&&stages.has(2160),String([...stages]));
});

import {productionQuote} from '../src/simulation/expedition-production';
test('orange orders use the real hatchery, take a seat and keep a running order duration after maturation',()=>{
 for(const [id,f,seconds] of [['O01','evolution_queen',90],['O03','evolution_xenomorph',60]] as const){
  const scene=evolutionScenario(readOption(new URLSearchParams('card=EVO-'+id+'&rank=1&cargo=train'))),w=scene.world,s=w.expedition.evolution!;
  assert.equal(w.familySeatCount(f),0);assert.equal(w.isFamilyAvailable(f),true);
  w.advance(.5);const order=w.expedition.ledger.find(j=>j.family===f&&j.state==='training');assert.ok(order,f);
  assert.equal(order.passengers.length,1);assert.deepEqual(order.passengers[0].paid,{minerals:0,gas:0});const left=order.remaining;
  s.orangeClock=240;assert.equal(productionQuote(w,f).seconds,seconds-20);w.advance(.25);close(order.remaining,left-.25);
 }
});
test('full twin family uses a single two-passenger feed receipt, optional stop and pending elite priority',()=>{
 const scene=evolutionScenario(readOption(new URLSearchParams('card=EVO-N02&rank=1&cargo=clock'))),w=scene.world,s=w.expedition.evolution!,f='zergling';
 assert.equal(w.familySeatCount(f),3);s.feedOff[f]=true;w.advance(.5);
 assert.ok(!w.expedition.ledger.some(j=>j.passengers[0]?.purpose==='evolution-feed'));
 s.feedOff[f]=false;w.pendingElites.push('zergling.1');w.advance(.5);
 assert.ok(!w.expedition.ledger.some(j=>j.passengers[0]?.purpose==='evolution-feed'));
 w.pendingElites=[];w.advance(.5);const feed=w.expedition.ledger.find(j=>j.family===f&&j.passengers[0]?.purpose==='evolution-feed');assert.ok(feed);
 assert.equal(feed.passengers.length,2);s.feedTime[f]=45;feed.remaining=.01;w.advance(.1);assert.equal(feed.state,'settled');assert.equal(w.familySeatCount(f),3);assert.equal(s.receipts!['生产供体消耗'],1);assert.equal(consumeFeed(w,f,feed.id),false);
});

import {chaseTemplate} from '../src/simulation/combat/evolution-genes';
test('active template pursuit only restarts the deficit that actually changed',()=>{
 const base:GeneProfile={},member:GeneProfile={},plan={};deposit(base,'a','attack',100);
 mergeGenes(member,chaseTemplate(member,base,plan,.7,30,5,5),1);close(geneTotals(member).attack,70/6);
 deposit(base,'b','attack',100);mergeGenes(member,chaseTemplate(member,base,plan,.7,30,10,5),1);close(geneTotals(member).attack,35);
 mergeGenes(member,chaseTemplate(member,base,plan,.7,30,30,20),1);close(geneTotals(member).attack,70+70*25/30);
 mergeGenes(member,chaseTemplate(member,base,plan,.7,30,35,5),1);close(geneTotals(member).attack,140);
});
test('G03 with no foreign ammunition consumes neither its independent roll nor cooldown',()=>{
 const w=world();w.expedition.familySlots=['hydralisk','swarm_host','brood_lord'];const u=w.addFamilyMember('hydralisk',{x:0,z:0}),t=w.addUnit('roach','zerg',2,1);applyEvolution(w,'EVO-G03');
 const seed=w.expedition.evolution!.rng;u.shotSequence=1;evolutionShot(w,u,t,false);assert.equal(w.expedition.evolution!.rng,seed);assert.equal(evoBody(u).cooldowns.G03,undefined);
});

import {zergEliteBile,zergEliteQueenAbility,zergEliteModeCompleted,zergEliteAfterHit} from '../src/simulation/combat/zerg-elite-runtime';
test('transferred points reach native elite bile, healing, burrow shield and leech without adding casts',()=>{
 function exercise(gain:number){
  const w=world();w.expedition.tech.bile=1;w.expedition.familySlots=['ravager','queen','lurker','mutalisk','roach'];
  const enemy=w.addUnit('roach','zerg',3,1);enemy.hp=1e7;enemy.maxHp=1e7;
  const pts:GeneProfile={};deposit(pts,'challenge','attack',gain);deposit(pts,'challenge','health',gain*8);
  const elite=(family:'queen'|'ravager'|'mutalisk'|'lurker',n:1|2|3)=>{const u=w.addFamilyMember(family,{x:0,z:0});u.eliteId=(family+'.'+n) as typeof ZERG_ELITE_IDS[number];receiveGenes(w,u,pts,1);w.refreshStats(u,true);return u;};
  const caster=elite('ravager',2),healer=elite('queen',2),guard=elite('lurker',3),flier=elite('mutalisk',3);
  const ally=w.addFamilyMember('roach',{x:1,z:0});ally.hp=1;w.hash.rebuild(w.entities.values());
  caster.bileCooldown=0;zergEliteBile(w,caster,.1);healer.energy=100;zergEliteQueenAbility(w,healer);
  guard.nativeMode='lurker_burrowed';zergEliteModeCompleted(w,guard,'lurker');flier.hp*=.2;const hp=flier.hp;
  zergEliteAfterHit(w,flier,enemy,true,flier.weaponDamage);
  return {bile:w.zergElites.biles[0].damage,n:w.zergElites.biles.length,heal:w.zergElites.heals[0].amount,hits:w.zergElites.heals.length,shield:guard.zergEliteCombat!.barrier,leech:flier.hp-hp};
 }
 const baseline=exercise(0),early=exercise(80),late=exercise(400);
 for(const k of ['bile','heal','shield','leech'] as const)assert.ok(late[k]>early[k]&&early[k]>baseline[k],k);
 assert.equal(baseline.n,late.n);assert.equal(baseline.hits,late.hits);
});
test('actual feed receipts coalesce in a serialized World and a restored settled receipt cannot pay again',()=>{
 const w=world();for(let i=0;i<3;i++)w.addFamilyMember('roach',{x:i,z:0},5);applyEvolution(w,'EVO-N02');
 const size=()=>Buffer.byteLength(JSON.stringify(w.captureRun()));const bytesAtStart=size();
 for(let i=1;i<=1000;i++)assert.ok(consumeFeed(w,'roach',i));
 const bytesAtEnd=size();assert.ok(bytesAtEnd-bytesAtStart<20000,String({bytesAtStart,bytesAtEnd}));const snap=w.captureRun();
 w.restoreRun(snap);assert.equal(consumeFeed(w,'roach',1000),false);assert.ok(consumeFeed(w,'roach',1001));
});

import {grantEquipment,equip,unequip} from '../src/simulation/starship/inventory';
import {ownGenes} from '../src/simulation/combat/evolution-members';
test('equipping the same instance suppresses its inherited points again, including across archive restore',()=>{
 const w=world(),u=w.addFamilyMember('roach',{x:0,z:0});w.starship.enabled=true;
 const a=w.starship.account,g=grantEquipment(a,{template:'attribute.2',race:'zerg',slot:'offense1'},'gear-origin',{kind:'backpack',run:a.run!.id});assert.ok(g.ok);
 const item=g.value;assert.ok(equip(a,'zerg',item.id,'offense1').ok);w.refreshStats(u);
 const wearable=ownGenes(w,u,false),equipped=u.weaponDamage;assert.ok(geneTotals(wearable).attack>0);
 assert.equal(receiveGenes(w,u,wearable,1).attack,0);w.refreshStats(u);close(u.weaponDamage,equipped);
 assert.ok(unequip(a,'zerg','offense1').ok);w.refreshStats(u);assert.ok(evoBody(u).totals.attack>0);
 const snap=w.captureRun();w.restoreRun(snap);const back=w.entities.get(u.id)!;
 assert.ok(equip(w.starship.account,'zerg',item.id,'offense1').ok);w.refreshStats(back);close(evoBody(back).totals.attack,0);close(back.weaponDamage,equipped);
});

function spineWorld(){
 const w=world();assert.ok(applyEvolution(w,'EVO-O03'));w.expedition.evolution!.orangeClock=240;
 w.expedition.familySlots.push('evolution_xenomorph');
 const adult=w.addFamilyMember('evolution_xenomorph',{x:0,z:0});
 const enemy=(x:number,air=false)=>{
  const t=w.addUnit(air?'mutalisk':'roach','zerg',x,0);t.hp=t.maxHp=12000;return t;
 };
 const flightStep=(n:number)=>{for(let i=0;i<n;i++){w.time+=1/60;tickWeaponFlights(w,1/60);}};
 return {w,adult,enemy,flightStep};
}
for(const air of [false,true])test('adult spine travels before one same-layer payload, including archive restore, air='+air,()=>{
 const {w,adult,enemy,flightStep}=spineWorld();
 const target=enemy(6,air),near=enemy(6.4,air),otherLayer=enemy(6.5,!air);
 w.hash.rebuild(w.entities.values());w.expedition.evolution!.rng=1972;
 w.fire(adult,target);const f=w.weaponFlights[0];assert.equal(f.speed,56);
 assert.deepEqual(combatFxProfile(flightWeaponIdentity(f))?.models.flight,['NeedleSpinesWeapon']);
 assert.deepEqual(combatFxProfile(flightWeaponIdentity({...f,evolutionAmmo:'roach'}))?.models.flight,combatFxProfile({unitType:'roach'})?.models.flight);
 flightStep(3);assert.ok(f.point.x>0&&f.point.x<target.x);
 assert.equal(target.hp,12000);assert.equal(near.hp,12000);assert.equal(target.alienMark,undefined);
 assert.equal(w.statuses.list(target.id,w.time).length,0);
 const archive=writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()});
 w.restoreRun(readArchive(archive).bundle.run!);w.paused=false;w.hash.rebuild(w.entities.values());
 assert.deepEqual(w.weaponFlights[0].point,f.point);flightStep(8);
 const hit=w.entities.get(target.id)!,side=w.entities.get(near.id)!,caster=w.entities.get(adult.id)!;
 assert.ok(hit.hp<12000&&side.hp<12000);assert.equal(w.entities.get(otherLayer.id)!.hp,12000);
 for(const u of [hit,side])assert.equal(w.statuses.list(u.id,w.time).filter(v=>v.kind==='corruption').length,1);
 assert.equal(hit.alienMark?.parent,adult.id);assert.ok(caster.evolution!.cooldowns.parasite!>w.time);
 assert.equal(w.visualEvents.filter(e=>e.kind==='projectile-impact'&&e.castId===f.id).length,1);
 const hp=hit.hp;flightStep(10);assert.equal(hit.hp,hp);
 w.expedition.evolution!.rng=1972;w.fire(caster,side);flightStep(10);
 assert.equal(side.alienMark,undefined);assert.equal(w.expedition.evolution!.rng,1972);
});
test('larval and equipment spines stay single-target, while target loss cancels the packet',()=>{
 const {w,adult,enemy,flightStep}=spineWorld();const host=enemy(0);
 host.alienMark={line:adult.id,parent:adult.id,until:w.time+8};spawnAlien(w,host);w.entities.delete(host.id);
 const larva=w.allies().find(u=>u.alienLarva)!;
 const target=enemy(3.5),near=enemy(4);w.hash.rebuild(w.entities.values());
 for(const [u,extra] of [[larva,false],[adult,true]] as const){
  const hp=target.hp;if(extra)fireEquipmentExtra(w,u,target);else w.fire(u,target);
  assert.equal(target.hp,hp);assert.equal(w.weaponFlights.length,1);
  assert.deepEqual(combatFxProfile(flightWeaponIdentity(w.weaponFlights[0]))?.models.flight,['NeedleSpinesWeapon']);
  flightStep(8);assert.ok(target.hp<hp);assert.equal(near.hp,12000);assert.equal(target.alienMark,undefined);
  assert.equal(w.statuses.list(target.id,w.time).filter(v=>v.kind==='corruption').length,0);
 }
 w.fire(adult,target);const packet=w.weaponFlights[0];w.entities.delete(target.id);flightStep(8);
 assert.equal(w.weaponFlights.length,0);assert.equal(near.hp,12000);
 assert.ok(!w.visualEvents.some(e=>e.kind==='projectile-impact'&&e.castId===packet.id));
});
test('spines keep their payload after shooter loss and share one posthumous parasite cooldown',()=>{
 const {w,adult,enemy,flightStep}=spineWorld(),a=enemy(4),b=enemy(6.5);
 w.hash.rebuild(w.entities.values());w.fire(adult,a);w.fire(adult,b);w.entities.delete(adult.id);
 w.expedition.evolution!.rng=1972;flightStep(5);assert.equal(a.alienMark?.parent,adult.id);
 w.expedition.evolution!.rng=1972;flightStep(5);assert.ok(b.hp<12000);
 assert.equal(b.alienMark,undefined);assert.equal(w.expedition.evolution!.rng,1972);
});
