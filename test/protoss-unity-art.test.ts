import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario} from '../preview/protoss-unity-20261127/scenarios';
import {sweepUnity} from '../src/simulation/combat/unity-beam';
import {ColossusAnimation,followColossus} from '../src/render/scene/unity-colossus';
import {projectionLook} from '../src/render/effects/unity-projection-look';
import {UnityAudio} from '../src/render/effects/unity-audio';
import type {UnityReceipt} from '../src/simulation/combat/unity-state';

test('unity audio reads only new receipts and consumes pause, expiry, trimming and restore in order',()=>{
 const w=scenario({id:'UNI-O03',rank:1,cargo:'solo'}).world,s=w.expedition.unity!;
 const audio=new UnityAudio(),played:string[]=[];
 const receipt=(serial:number,phase:'launch'|'impact',at:number):UnityReceipt=>({
  id:'O03',serial,at,phase,rank:1,from:{x:0,z:0},to:{x:1,z:0},source:1,target:2,amount:1
 });
 let reads=0;
 s.log=new Proxy(Array.from({length:128},(_,i)=>receipt(i+1,'launch',0)),{
  get(array,key){if(typeof key==='string'&&/^\d+$/.test(key))reads++;return Reflect.get(array,key);}
 });
 s.serial=128;w.time=2;w.paused=false;audio.resume(w);
 const update=()=>audio.update(w,cue=>played.push(cue.bank));
 for(let i=0;i<600;i++)update();
 assert.equal(reads,0);assert.deepEqual(played,[]);
 s.log.splice(0,32);s.log.push(receipt(++s.serial,'impact',0),receipt(++s.serial,'launch',2),receipt(++s.serial,'impact',2),receipt(++s.serial,'impact',2));
 reads=0;update();assert.ok(reads<=10);assert.equal(played.length,2);assert.notEqual(played[0],played[1]);
 w.time=3;w.paused=true;s.log.push(receipt(++s.serial,'launch',3));update();
 w.paused=false;update();assert.equal(played.length,2);
 s.log.push(receipt(++s.serial,'impact',3));update();assert.equal(played[2],played[1]);
 s.log=Array.from(s.log);
 const snapshot=w.captureRun();w.restoreRun(snapshot);audio.resume(w);w.paused=false;update();assert.equal(played.length,3);
});

test('a giant loses its beam immediately when the last formal body falls between samples',()=>{
 const w=scenario({id:'UNI-O03',rank:1,cargo:'solo'}).world;
 w.entities.clear();
 const ally=w.addFamilyMember('stalker',{x:0,z:0});
 const enemy=w.addUnit('roach','zerg',0,3);
 w.hash.rebuild([ally,enemy]);sweepUnity(w);assert.ok(w.expedition.unity!.beam);
 w.time=.08;ally.hp=0;sweepUnity(w);assert.equal(w.expedition.unity!.beam,undefined);
});

test('O03 fires every 150 ticks, hits a standing target once per sweep and resumes mid-sweep',()=>{
 for(const [index,damage] of [650,850,1050].entries()){
  const w=scenario({id:'UNI-O03',rank:index+1,cargo:'solo'}).world;w.entities.clear();
  for(let i=0;i<8;i++){
   const u=w.addFamilyMember('stalker',{x:i*.08,z:0});u.weaponDamage=125;u.attackPeriod=1;
   u.stoppedUntil=99;u.nextShotAt=99;
  }
  const target=w.addUnit('roach','zerg',0,4);target.maxHp=target.hp=20000;target.armor=0;target.stoppedUntil=99;
  w.hash.rebuild([...w.entities.values()]);sweepUnity(w);w.advance(.6);
  const snapshot=w.captureRun();
  const trace=()=>{
   w.paused=false;w.advance(6);
   const events=w.expedition.unity!.log.filter(e=>e.id==='O03');
   return {launch:events.filter(e=>e.phase==='launch').map(e=>Math.round(60*e.at)),
    damage:events.filter(e=>e.phase==='impact'&&e.target===target.id).map(e=>e.amount)};
  };
  const a=trace();assert.deepEqual(a.launch,[0,150,300]);assert.equal(a.damage.length,3);assert.equal(a.damage[0],damage);
  // The next fixed step reapplies the native roster panel. Later rounds sample that real DPS.
  const nativeBudget=w.allies().reduce((n,u)=>n+u.weaponDamage/u.attackPeriod,0)*damage/1000;
  for(const amount of a.damage.slice(1))assert.ok(Math.abs(amount-nativeBudget)<1e-7);
  w.restoreRun(snapshot);const after=trace();assert.deepEqual(after.launch,a.launch.filter(t=>t>36));assert.deepEqual(after.damage,a.damage);
 }
});
test('giant holds heading between rounds and turns across angle wrap by the shortest path',()=>{
 const origin={x:0,z:0},rear={x:.01,z:-3};
 let p=followColossus(undefined,origin,rear,0,1);
 const waiting=followColossus(p,origin,undefined,0,1+1/60);assert.equal(waiting.yaw,p.yaw);
 p=followColossus(waiting,origin,{x:-.01,z:-3},0,1+2/60);assert.ok(Math.abs(p.yaw-waiting.yaw)<.01);
 const next=followColossus(p,{x:1,z:0},undefined,0,1+3/60);assert.ok(next.x>0&&next.x<.2);
 assert.deepEqual(followColossus(next,{x:1,z:0},undefined,0,next.time),next);
});
test('blood, elite, hero and permanent projections have distinct materials at all stages',()=>{
 for(const k of ['blood','elite','hero','spirit'] as const){
  const a=[1,2,3].map(r=>projectionLook(k,r));assert.equal(new Set(a.map(p=>p.tint.join('/'))).size,3);
  assert.ok(a[0].opacity<a[1].opacity&&a[1].opacity<a[2].opacity&&a[2].opacity<1);
 }
});

test('giant keeps its last interpolated pose on resume and crossfades firing, recovery and walking',()=>{
 const origin={x:0,z:0},p=followColossus(undefined,origin,undefined,0,1);
 assert.strictEqual(followColossus(p,{x:3,z:3},undefined,0,1-1/60),p);
 const motion=new ColossusAnimation(),clips=()=>({duration:2}),beam={start:1.25,duration:1};
 let state=motion.update(1,p,beam,clips);
 assert.equal(state.action,'attack');
 for(let i=1;i<=75;i++){
  state=motion.update(1+i/60,p,beam,clips);
  if(i===15){assert.equal(state.action,'attackChannel');assert.equal(state.from?.action,'attack');assert.equal(state.fromWeight,1);}
  if(i===25)assert.equal(state.fromWeight,0);
 }
 const mobile={...p,walking:true,speed:1.1};
 for(let i=1;i<=60;i++){
  state=motion.update(2.25+i/60,mobile,undefined,clips);
  if(i===1){assert.equal(state.action,'attackEnd');assert.equal(state.from?.action,'attackChannel');assert.ok(state.seconds<.06);}
  if(i===41){assert.equal(state.action,'move');assert.equal(state.from?.action,'attackEnd');assert.equal(state.fromWeight,1);}
 }
 assert.equal(state.fromWeight,0);
 motion.reset();assert.equal(motion.update(0,p,undefined,clips).action,'idle');
});

test('a second attack during a gait transition keeps the current blended pose',()=>{
 const p=followColossus(undefined,{x:0,z:0},undefined,0,0);
 const motion=new ColossusAnimation(),clip=()=>({duration:2});
 motion.update(0,p,undefined,clip);
 const moved={...p,walking:true,speed:1};
 motion.update(.02,moved,undefined,clip);
 const beam={start:.30,duration:1};
 let s=motion.update(.05,moved,beam,clip);
 assert.equal(s.action,'move');assert.equal(s.from?.action,'idle');assert.ok(s.fromWeight>.8);
 for(let i=4;i<=10;i++)s=motion.update(i/60,moved,beam,clip);
 assert.equal(s.action,'attack');assert.equal(s.from?.action,'move');assert.equal(s.fromWeight,1);
});
