import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario} from '../preview/protoss-archaeology-20261128/scenarios';
import {World} from '../src/simulation/world';
import {applyArc} from '../src/simulation/progression/archaeology-acquisition';
import {ARC_FORMS,type ArcId} from '../src/data/protoss-archaeology';
import {crowned,energizerRate} from '../src/simulation/combat/archaeology-signatures';
import {drawAncientWeapons} from '../src/render/effects/ancient-weapons';
import {tickWeaponFlights} from '../src/simulation/combat/weapon-flight';
import {AIR_HEIGHT} from '../src/data/terrain';
import type {FamilyId} from '../src/data/races';

const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.00001,a+' ≠ '+b);
const stone=(cargo:string)=>scenario({id:'ARC-G02',rank:1,cargo}).world;
const enemies=(w:World)=>[...w.entities.values()].filter(u=>u.team==='enemy');
const events=(w:World,phase:string)=>w.expedition.archaeology!.log.filter(e=>e.phase===phase);
function trace(w:World){
 const rays:{key:string;side:string;y:number;x:number;z:number}[]=[];let side='';
 drawAncientWeapons(w,(e,s)=>{side=s??'';return {x:e.x,y:e.y+1,z:e.z};},(model,key,age,p)=>{
  if(model==='StoneZealotEyeBeam')rays.push({key,side,...p.end!});
 });return rays;
}
function isolated(id:ArcId,crown=0){
 const family=ARC_FORMS.find(v=>v.card===id)!.family as FamilyId;
 const w=new World({race:'protoss',initial:[],seed:1130,sandbox:true,waves:false,obstacles:[],terrain:false});
 w.start();w.entities.clear();w.pods=[];w.missions.enabled=w.encounters.enabled=false;
 w.expedition.familySlots=[family];for(const g of w.expedition.building!.groups)g.enabled=false;
 const u=w.addFamilyMember(family,{x:0,z:0});applyArc(w,id);for(let i=0;i<crown;i++)applyArc(w,'ARC-N07');
 u.attackFacing=u.facing=0;
 const target=(x:number,z:number,air=false)=>{
  const t=w.addUnit(air?'banshee':'marine','zerg',x,z);t.x=x;t.z=z;t.prev={x,z};t.hp=t.maxHp=20000;t.armor=0;t.shield=t.maxShield=0;t.stoppedUntil=500;w.hash.rebuild(w.entities.values());return t;
 };
 return {w,u,target};
}
test('G02 ground: first cross, two capped side hits, fixed ground endpoints, 72 ticks per round',()=>{
 const w=stone('eye-ground'),[main,left,right,out]=enemies(w);w.advance(.14);
 for(const [t,loss] of [[main,34],[left,13.6],[right,13.6],[out,0]] as const)near(t.maxHp-t.hp,loss);
 const a=trace(w);w.advance(.31);const b=trace(w);assert.deepEqual(a.map(v=>v.side),['EyeLeft','EyeRight']);
 assert.ok((a[0].x-a[1].x)*(b[0].x-b[1].x)<0);for(const v of [...a,...b])near(v.y,(w.terrain?.height(v)??0)+.035);
 w.advance(3.5);const shots=events(w,'eye-ground');assert.ok(shots.length>=4);near(shots[3].at-shots[2].at,1.2);
 assert.equal(events(w,'shock').length,0);
});
test('G02 air: both eyes converge at real flight height beyond four, 70% once every 75 ticks',()=>{
 const w=stone('eye-air'),[t]=enemies(w),u=w.allies()[0];assert.ok(w.edgeDistance(u,t)>4&&w.edgeDistance(u,t)<=7);
 w.advance(.2);near(t.maxHp-t.hp,23.8);const rays=trace(w);assert.equal(rays.length,2);
 for(const r of rays){near(r.x,t.x);near(r.z,t.z);near(r.y,AIR_HEIGHT+.6);}
 w.advance(4);const log=events(w,'eye-air');near(log[3].at-log[2].at,1.25);
 assert.equal(w.expedition.archaeology!.members[u.id].guardianRounds??0,0);
});
test('G02 crown expands actual ground contacts at each stage, even when three candidates intersect',()=>{
 for(const [i,width] of [2.4,3,3.6].entries()){
  const {w,u,target}=isolated('ARC-G02',i+1),t=target(0,3),edge=target(width/2+.12,3),outside=target(width/2+.9,3);
  w.fire(u,t);near(w.expedition.archaeology!.eyes![u.id].width,width);near(edge.maxHp-edge.hp,13.6);near(outside.maxHp-outside.hp,0);
  const l=target(-.65,3),r=target(.65,3),prev=edge.hp;w.fire(u,t);near(l.maxHp-l.hp,13.6);near(r.maxHp-r.hp,13.6);near(edge.hp,prev);
 }
});
test('G02 mixed ranges retain close counter through reload, replace the third close round and share the release clock',()=>{
 const {w,u,target}=isolated('ARC-G02'),close=target(0,1),far=target(0,3.9),air=target(0,6.7,true);
 for(const t of [close,far,air,close])w.fire(u,t);
 assert.equal(events(w,'eye-ground').length,3);assert.equal(events(w,'eye-air').length,1);
 const state=w.captureRun();w.restoreRun(state);w.paused=false;
 const live=w.entities.get(u.id)!,t=w.entities.get(close.id)!;const hp=t.hp;
 w.fire(live,t);near(hp-t.hp,34*(1+.65));assert.equal(events(w,'shock').length,1);
 assert.equal(events(w,'eye-ground').length,0);assert.equal(events(w,'eye-air').length,0);
 const sim=stone('fist');sim.advance(3.7);const log=sim.expedition.archaeology!.log.filter(e=>['eye-ground','shock'].includes(e.phase));
 assert.deepEqual(log.map(e=>e.phase),['eye-ground','eye-ground','shock','eye-ground']);near(log[3].at-log[2].at,1.15);
});
test('G02 releases only within the selected weapon range when a target leaves during windup',()=>{
 const {w,u,target}=isolated('ARC-G02'),t=target(0,1),flyer=target(0,7,true);
 w.fire(u,t);w.fire(u,t);u.activeWeapon='ArcFist';u.pendingTarget=t.id;
 t.z=u.unitRadius+t.unitRadius+.45;
 assert.equal(w.canFireAt(u,t,.5),false);w.fire(u,t);assert.equal(events(w,'shock').length,0);
 assert.equal(w.expedition.archaeology!.members[u.id].guardianRounds,2);
 u.pendingTarget=null;w.fire(u,flyer);assert.equal(events(w,'eye-air').length,1);
 t.z=u.unitRadius+t.unitRadius+4.05;assert.equal(w.canFireAt(u,t,.5),false);
 t.z=1;w.fire(u,t);assert.equal(events(w,'shock').length,1);
});
test('G01 tracks the actual primary and preserves one pending implosion with its pre-armor crit budget',()=>{
 const {w,u,target}=isolated('ARC-G01',2),main=target(0,3),other=target(1,3,true);
 u.stoppedUntil=999;
 w.fire(u,main);w.advance(.48);w.fire(u,main);w.advance(.35);
 const s=w.expedition.archaeology!;assert.equal(events(w,'phase-close').length,1);assert.equal(s.echoes?.length,1);
 near(s.echoes![0].damage,u.weaponDamage*.25);const archive=w.captureRun();
 function impact(){const t=w.entities.get(main.id)!;t.armor=2;const hp=t.hp;w.advance(.3);near(hp-t.hp,u.weaponDamage*.25-2);assert.equal(events(w,'collapse').length,1);}
 impact();w.restoreRun(archive);w.paused=false;impact();assert.ok(w.entities.get(other.id)!.hp<other.maxHp);
 const live=w.entities.get(u.id)!;w.fire(live,w.entities.get(main.id)!);w.advance(.5);w.fire(live,w.entities.get(other.id)!);w.advance(.5);assert.equal(events(w,'phase-close').length,0);
});
test('B02 real three-segment seam and captain extension affect only their own victims',()=>{
 const {w,u,target}=isolated('ARC-B02',1),main=target(0,3),rear=target(0,4.5);u.stoppedUntil=999;
 w.fire(u,main);w.advance(.45);const s=w.expedition.archaeology!;
 assert.equal(events(w,'heat').length,3);assert.equal(events(w,'pierce').length,3);near(rear.maxHp-rear.hp,22*.6*3);
 assert.equal(s.debuffs[main.id].cut,32);assert.equal(s.debuffs[rear.id],undefined);w.advance(3.1);assert.equal(s.debuffs[main.id],undefined);
});
test('B07 two orb contacts refund once; a paid mind blast and saved crown echo refund once together',()=>{
 const {w,u,target}=isolated('ARC-B07',3);target(0,2);target(0,4);u.energy=35;u.stoppedUntil=999;
 w.advance(2.6);const returns=events(w,'reflux');assert.equal(returns.length,1);near(returns[0].amount,5);assert.equal(events(w,'orb-wing').length,2);
 const blast=isolated('ARC-B07',2),boss=blast.target(0,3);boss.enemyTier='elite';blast.u.energy=25;blast.u.stoppedUntil=999;
 blast.w.advance(.12);assert.equal(events(blast.w,'blast').length,1);assert.equal(events(blast.w,'reflux').length,1);
 const snap=blast.w.captureRun(),budget=blast.w.expedition.archaeology!.echoes![0].damage;blast.w.restoreRun(snap);blast.w.paused=false;
 const t=blast.w.entities.get(boss.id)!;t.armor=2;const hp=t.hp;blast.w.advance(.45);near(hp-t.hp,budget-2);assert.equal(events(blast.w,'reflux').length,0);
});
test('G08 one loaded interception bypasses the gun clock; a pure-air follow-up waits the full missile period',()=>{
 const {w,u,target}=isolated('ARC-G08',1);target(0,3);w.advance(.18);assert.ok(w.expedition.archaeology!.members[u.id].interceptLoaded);
 const air=target(0,4,true),second=target(1,4,true);u.thinkAt=0;const deadline=u.nextShotAt;w.advance(.15);
 const flights=w.weaponFlights.filter(f=>f.source.id===u.id&&f.targetFlying);assert.deepEqual(new Set(flights.map(f=>f.target)),new Set([air.id,second.id]));
 assert.ok(u.lastShotAt<deadline);near(u.nextShotAt-u.lastShotAt,1.25);assert.equal(w.expedition.archaeology!.members[u.id].interceptLoaded,false);
 const seq=u.shotSequence;w.advance(.9);assert.equal(u.shotSequence,seq);w.advance(.45);assert.equal(u.shotSequence!,seq!+1);
});
test('B08 carries only elapsed charge from a friendly kill, cannot chain it, and cancels on withdrawal',()=>{
 const {w,u,target}=isolated('ARC-B08',2),first=target(0,3),second=target(0,4),third=target(0,5);
 w.expedition.familySlots.push('stalker');const ally=w.addFamilyMember('stalker',{x:1,z:0});ally.stoppedUntil=99;
 for(const t of [first,second,third])t.enemyTier='elite';w.advance(.22);
 const m=w.expedition.archaeology!.members[u.id];assert.equal(u.pendingTarget,first.id);
 w.hit(first,1e7,[],1,'terran',0,1,ally.id);const saved=m.chargeCarry!;assert.ok(saved>.16&&saved<=.22);
 const snap=w.captureRun();w.advance(.05);assert.equal(u.pendingTarget,second.id);assert.ok(u.windup<.75&&u.windup>.6);assert.equal(m.usedCarry,true);
 w.hit(second,1e7,[],1,'terran',0,1,ally.id);w.advance(.05);assert.equal(u.pendingTarget,third.id);assert.ok(u.windup>.82);
 w.restoreRun(snap);w.paused=false;const live=w.entities.get(u.id)!;assert.ok(w.issueMove({x:0,z:-10}));w.advance(.18);
 assert.equal(live.pendingTarget,null);assert.equal(w.expedition.archaeology!.members[live.id].chargeCarry,undefined);
});
test('B08 captain precharge follows a surviving heavy target; first rank retains exactly .495 s',()=>{
 const {w,u,target}=isolated('ARC-B08',1),boss=target(0,4);boss.enemyTier='boss';w.advance(1.4);
 const m=w.expedition.archaeology!.members[u.id];near(m.precharge!, .45);let old=u.windup;
 for(let i=0;i<150;i++){w.step();if(old===0&&u.windup>0)break;old=u.windup;}
 near(u.windup,.495);
});
test('B08 lands one armored direct hit and two ground splash bands at every card tier',()=>{
 for(const rank of [1,2,3]){
  const {w,u,target}=isolated('ARC-B08');
  for(let i=1;i<rank;i++)applyArc(w,'ARC-B08');
  const main=target(0,4),inner=target(1,4),outer=target(1.75,4),outside=target(1.76,4),air=target(.4,4,true);
  main.attributes=['Armored'];inner.attributes=['Armored'];outer.armor=2;
  const ally=w.addFamilyMember('colossus',{x:0,z:0});ally.x=-.8;ally.z=4;
  w.hash.rebuild(w.entities.values());const hp=ally.hp,shield=ally.shield;
  const damage=u.weaponDamage;
  w.fire(u,main);tickWeaponFlights(w,.02);
  assert.equal(w.weaponFlights.length,1);near(main.hp,main.maxHp);near(inner.hp,inner.maxHp);
  tickWeaponFlights(w,.5);tickWeaponFlights(w,.5);
  near(main.maxHp-main.hp,damage+50);near(inner.maxHp-inner.hp,damage*.25);near(outer.maxHp-outer.hp,damage*.1-2);
  near(outside.hp,outside.maxHp);near(air.hp,air.maxHp);near(ally.hp,hp);assert.equal(ally.shield,shield);
  const impacts=w.visualEvents.filter(e=>e.kind==='projectile-impact'&&e.entityId===u.id);
  assert.equal(impacts.length,1);near(impacts[0].supportRadius!,1.75);
 }
});
test('B08 restores a committed blast, uses the real impact point, and never repeats a main-hit card per neighbor',()=>{
 const {w,u,target}=isolated('ARC-B08'),main=target(0,6),old=target(-1.2,6),nearby=target(2.9,6);
 applyArc(w,'ARC-W03');applyArc(w,'ARC-W04');
 w.fire(u,main);tickWeaponFlights(w,.04);const snap=w.captureRun();
 for(let run=0;run<2;run++){
  if(run)w.restoreRun(snap);
  const t=w.entities.get(main.id)!;t.x=1.1;w.hash.rebuild(w.entities.values());
  tickWeaponFlights(w,1);
  assert.ok(t.hp>0&&t.hp<t.maxHp);near(w.entities.get(old.id)!.hp,old.maxHp);
  near(nearby.maxHp-w.entities.get(nearby.id)!.hp,105*.1);
  assert.equal(w.visualEvents.filter(e=>e.kind==='projectile-impact'&&e.entityId===u.id).length,1);
  const receipts=w.expedition.archaeology!.log.filter(e=>e.card==='W04'&&e.phase==='impact');
  assert.deepEqual(receipts.map(e=>e.target),[main.id]);
 }
 w.restoreRun(snap);
 const dying=w.entities.get(main.id)!;dying.x=1.1;dying.hp=1;w.hash.rebuild(w.entities.values());
 tickWeaponFlights(w,1);assert.ok(dying.hp<=0);near(nearby.maxHp-w.entities.get(nearby.id)!.hp,105*.1);
 w.restoreRun(snap);w.entities.get(main.id)!.hp=0;
 tickWeaponFlights(w,1);near(w.entities.get(old.id)!.hp,old.maxHp);
 assert.equal(w.visualEvents.filter(e=>e.kind==='projectile-impact'&&e.entityId===u.id).length,0);
});
test('one compressed Dragoon and singularity apply their packed shot once to the derived impact',()=>{
 const {w,u,target}=isolated('ARC-G01'),t=target(0,3);u.stoppedUntil=99;
 for(let i=0;i<3;i++)applyArc(w,'ARC-B03');applyArc(w,'ARC-N03');applyArc(w,'ARC-O03');
 assert.equal(w.familyBodies('stalker').length,1);const damage=u.weaponDamage;assert.ok(damage>=38*7*1.28);
 w.fire(u,t);w.advance(.4);w.fire(u,t);w.advance(.3);near(w.expedition.archaeology!.echoes![0].damage,damage*.25);
});
test('N07 assigns the three crown strengths only to the senior living Dragoon in each formation',()=>{
 for(const [index,fraction] of [.6,.75,.9].entries()){
  const {w,u,target}=isolated('ARC-G01',index+1);
  const senior=w.addFamilyMember('stalker',{x:1,z:0});senior.rank=3;w.refreshStats(senior);
  const main=target(0,3),air=target(1,4,true);
  w.fire(u,main);w.fire(senior,main);
  const second=w.weaponFlights.filter(f=>f.target===air.id);
  assert.equal(second.length,1);assert.equal(second[0].source.id,senior.id);near(second[0].source.weaponDamage,senior.weaponDamage*fraction);
  w.expedition.archaeology!.members[senior.id].sealed=w.time+3;const seq=senior.shotSequence;
  w.fire(senior,main);assert.equal(senior.shotSequence,seq);
  senior.hp=0;assert.equal(crowned(w,u),true);w.fire(u,main);
  assert.equal(w.weaponFlights.filter(f=>f.source.id===u.id&&f.target===air.id).length,1);
 }
});
test('G05 one compressed operator supports five genuine shooters; only a transfer leaves one crown afterglow',()=>{
 const {w,u}=isolated('ARC-G05',1);for(let i=0;i<3;i++)applyArc(w,'ARC-B03');applyArc(w,'ARC-N03');
 w.expedition.familySlots.push('stalker','adept');const team=Array.from({length:6},(_,i)=>w.addFamilyMember(i%2?'adept':'stalker',{x:i*.5,z:2}));
 for(const t of team){t.stoppedUntil=999;t.lastShotAt=0;t.shotSequence=1;}team[5].shotSequence=0;
 w.advance(.1);let beams=w.expedition.archaeology!.beams;assert.equal(Object.keys(beams).length,5);near(energizerRate(w,team[5]),1);near(energizerRate(w,team[0]),1.18);
 team[0].x=12;team[5].shotSequence=1;team[5].lastShotAt=w.time;w.advance(.25);
 assert.equal(beams[team[0].id].after,true);assert.equal(Object.values(beams).filter(b=>b.after).length,1);assert.equal(beams[team[5].id].source,u.id);
 assert.ok(crowned(w,u));w.advance(1.6);near(energizerRate(w,team[0]),1);
});
