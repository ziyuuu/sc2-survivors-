import assert from 'node:assert/strict';
import {scenario} from '../preview/protoss-psionic-20261126/scenarios';
import {PROTOSS_SIX} from '../src/data/protoss-six';
import {World} from '../src/simulation/world';
import {tickWeaponFlights,launchWeaponFlight} from '../src/simulation/combat/weapon-flight';
import {clearLine} from '../src/simulation/movement/steering';

for(const family of PROTOSS_SIX){
 const {world:w}=scenario({id:'PSI-W01',rank:0,cargo:'boss'},family),u=w.allies()[0];
 const enemy=[...w.entities.values()].find(e=>e.team==='enemy')!;
 enemy.x=0;enemy.z=family==='dark_templar'?u.unitRadius+enemy.unitRadius+.04:family==='reaver'?7:family==='supplicant'?2.6:5;
 enemy.stoppedUntil=999;u.facing=u.attackFacing=0;
 const ticks:number[]=[];let previous=0;
 for(let i=1;i<=900;i++){w.step();if((u.shotSequence??0)>previous){previous=u.shotSequence!;ticks.push(i);}}
 if(family==='disruptor'){assert.equal(ticks.length,0);assert.equal(w.expedition.psionic!.log.find(e=>e.id==='nova-impact')?.hits,1);continue;}
 const gaps=ticks.slice(1).map((t,i)=>t-ticks[i]),period=Math.ceil(u.attackPeriod*60-1e-8);
 assert.ok(gaps.length>=2);assert.ok(gaps.every(t=>t>=period));assert.ok(gaps.slice(0,2).every(t=>t<=period+1));
 console.log(family,'actual ticks at 60 Hz:',gaps.join(','));
}
{
 const {world:w}=scenario({id:'PSI-W01',rank:0,cargo:'solo'},'dark_templar'),u=w.allies()[0];
 w.advance(14.8);
 const target=w.body(u.attackTarget)!;
 assert.ok(target.hp>0&&target.hp<=u.weaponDamage&&w.edgeDistance(u,target)<.25);
 const steps=u.distanceWalked;
 w.advance(1.4);
 assert.ok(target.hp<=0&&u.distanceWalked-steps<2,'finish the wounded mobile target at hand');
 w.advance(13.8);assert.ok((u.shotSequence??0)>=20);assert.ok(u.distanceWalked<40);
 console.log('dark templar crowd',u.shotSequence,u.distanceWalked);
}

// Rebuild the same contact with normal enemy movement and a second and third pack.
// Native casts and damage receipts show what gets through the front line.
for(const waves of [1,3]){
 const {world:w}=scenario({id:'PSI-W01',rank:0,cargo:'solo'},'disruptor');
 for(const e of [...w.entities.values()])if(e.team==='enemy')w.entities.delete(e.id);
 for(let tick=0;tick<36*60;tick++){
  if(tick%(7*60)===0&&tick/(7*60)<waves){
   for(let i=0;i<8;i++)w.addUnit(i%3===1?'roach':'zergling','zerg',(i%3-1)*.85,6.5+Math.floor(i/3)*.85,1,'special');
  }
  w.step();
 }
 const blasts=w.expedition.psionic!.log.filter(e=>e.id==='nova-impact');
 assert.ok(blasts.some(e=>e.hits!>0));
 console.log('native-speed ground packs',waves,blasts.map(e=>[e.at,e.hits,e.amount]),'survivors',w.allies().length,w.enemyCount());
}
{
 const {world:w}=scenario({id:'PSI-W01',rank:0,cargo:'solo'},'disruptor');w.advance(3);
 const [blast]=w.expedition.psionic!.log.filter(e=>e.id==='nova-impact');
 assert.ok(blast.hits!>=3&&blast.amount>100);assert.ok(w.allies().filter(e=>e.unitType!=='disruptor').every(e=>(e.shotSequence??0)>0));console.log(blast);
}
{
 const w=new World({sandbox:true,waves:false,terrain:false,obstacles:[{x:0,z:3,w:2,h:2}]});w.start();w.entities.clear();
 const u=w.addUnit('reaver','terran',0,0),v=w.addUnit('roach','zerg',0,6);
 w.hash.rebuild([u,v]);const hp=v.hp;launchWeaponFlight(w,u,v,[],0,1);
 let lateral=0;
 for(let i=0;i<130&&w.weaponFlights.length;i++){const p=w.weaponFlights[0],before={...p.point};w.time+=1/60;tickWeaponFlights(w,1/60);assert.ok(clearLine(before,p.point,.12,w.obstacles));lateral=Math.max(lateral,Math.abs(p.point.x));}
 assert.ok(lateral>1&&v.hp<hp);assert.equal(w.weaponFlights.length,0);
 const remote=w.addUnit('roach','zerg',0,25);w.hash.rebuild([u,remote]);launchWeaponFlight(w,u,remote,[],0,1);const original=remote.hp;
 for(let i=0;i<122;i++){w.time+=1/60;tickWeaponFlights(w,1/60);}
 assert.equal(remote.hp,original);assert.equal(w.weaponFlights.length,0);
}
