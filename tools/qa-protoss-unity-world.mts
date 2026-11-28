import assert from 'node:assert/strict';
import {UNITY_CARDS} from '../src/data/protoss-unity';
import {scenario,prepareSoak} from '../preview/protoss-unity-20261127/scenarios';
const ranks=process.argv.includes('--ranks')?[0,1,2,3]:[1];
let missed=0;
for(const c of process.argv.includes('--soak')?[]:UNITY_CARDS){
 if(process.argv.includes('--card')&&c.short!==process.argv[process.argv.indexOf('--card')+1])continue;
 for(const rank of ranks){
  const w=scenario({id:c.id,rank,cargo:'solo'}).world,seen=new Set<number>();let first=-1,life=0;
  for(let tick=0;tick<36*60&&w.phase==='battle';tick++){
   if(tick===2*60&&c.short==='N08')w.issueMove({x:0,z:-9});
   w.step();const s=w.expedition.unity!;
   for(let i=s.log.length-1;i>=0;i--){const e=s.log[i];if(e.at<w.time-.001)break;if(e.id===c.short&&!seen.has(e.serial)){seen.add(e.serial);life+=e.amount;if(first<0)first=e.at;}}
   if(rank&&seen.size>=3&&tick>3*60)break;
  }
  console.log(c.id,rank,seen.size,first.toFixed(2),life.toFixed(2));
  if(rank?!seen.size:seen.size>0)missed++;
 }
}
console.log('missing or unexpected receipts',missed);
if(missed)process.exitCode=1;


if(process.argv.includes('--soak'))for(const label of ['single','ground-pack','five-families']){
 const w=scenario({id:'UNI-O03',rank:2,cargo:label==='single'?'boss':'solo'}).world;
 prepareSoak(w,label);
 const enemies=[...w.entities.values()].filter(u=>u.team==='enemy'),sum=()=>enemies.reduce((n,u)=>n+Math.max(0,u.hp)+(u.shield??0),0);
 const shieldStart=w.allies().length*100000;
 const start=sum(),times:number[]=[],life=new Map<number,number>();
 let peakEcho=0,peakSpirits=0,peakCues=0,peakFlights=0,paid=0,serial=0;
 for(let tick=0;tick<7200;tick++){
  const at=performance.now();w.step();times.push(performance.now()-at);
  const s=w.expedition.unity!;peakEcho=Math.max(peakEcho,s.echoes.length);peakSpirits=Math.max(peakSpirits,s.spirits.length);
  for(const p of s.echoes)life.set(p.id,(life.get(p.id)??0)+1/60);
  peakCues=Math.max(peakCues,s.serial-serial);peakFlights=Math.max(peakFlights,w.weaponFlights.length);
  for(let i=s.log.length-1;i>=0&&s.log[i].serial>serial;i--)if(s.log[i].id==='W01'||s.log[i].id==='B01')paid+=s.log[i].amount;
  serial=s.serial;
 }
 assert.ok(Math.abs(w.time-120)<1e-5,label+' ended at '+w.time+' '+w.phase+' '+w.paused);
 const saved=w.captureRun(),bytes=Buffer.byteLength(JSON.stringify(saved.state.expedition.unity)),shots=w.stats.shots;
 assert.ok(start>sum()&&shots>0);assert.ok(peakEcho<=15&&peakSpirits<=5);
 times.sort((a,b)=>a-b);console.log(JSON.stringify({scenario:label,ticks:7200,dps:+((start-sum())/120).toFixed(2),shots,paidToOtherMembers:+paid.toFixed(1),peakEcho,peakSpirits,shadowSeconds:[...life.values()].map(n=>+n.toFixed(1)),spentFixtureBarrier:+(shieldStart-[...w.starship.barriers.values()].flat().filter(b=>b.source==='soak').reduce((n,b)=>n+b.amount,0)).toFixed(1),peakCuesPerTick:peakCues,peakFlights,unityStateBytes:bytes,p95SimulationMs:+times[6840].toFixed(3)}));
}
