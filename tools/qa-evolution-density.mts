import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import type {World} from '../src/simulation/world';

async function engine(root:string){
 const file=(relative:string)=>pathToFileURL(path.resolve(root,'src/simulation',relative)).href;
 const {World}=await import(file('world.ts')) as typeof import('../src/simulation/world');
 const {evolutionState}=await import(file('combat/evolution-state.ts')) as typeof import('../src/simulation/combat/evolution-state');
 const {tickEvolution}=await import(file('combat/evolution-combat.ts')) as typeof import('../src/simulation/combat/evolution-combat');
 return {World,evolutionState,tickEvolution};
}
type Engine=Awaited<ReturnType<typeof engine>>;

// Reuse a real volley to measure the branch update while its projectiles are in flight.
// The separate full-simulation timing includes targeting, impacts, deaths and movement.
function battlefield({World,evolutionState}:Engine){
 const w=new World({race:'zerg',seed:241123,sandbox:true,terrain:false,waves:false,obstacles:[]});
 w.start();
 w.entities.clear();
 w.missions.enabled=false;
 w.encounters.enabled=false;
 for(const group of w.expedition.building!.groups)group.enabled=false;
 w.expedition.familySlots=['hydralisk'];
 const s=evolutionState();
 w.expedition.evolution=s;
 s.ranks={'EVO-B06':3,'EVO-W02':2,'EVO-G01':1};
 const shooters=Array.from({length:36},(_,i)=>w.addUnit('hydralisk','terran',-3-i%3*.5,Math.floor(i/3)-5));
 const enemies=Array.from({length:96},(_,i)=>w.addUnit('roach','zerg',2+i%8*.8,Math.floor(i/8)-5));
 w.hash.rebuild(w.entities.values());
 for(const u of shooters)for(let round=0;round<2;round++)w.fire(u,enemies[u.id%enemies.length]);
 assert.equal(s.arcs?.length,shooters.length*2);
 assert.equal(w.weaponFlights.length,s.arcs.length);
 return w;
}

function fingerprint(w:World){
 const living=[...w.entities.values()].map(u=>[u.id,u.hp,u.x,u.z,u.evolution?.clock??0]);
 return createHash('sha256').update(JSON.stringify([w.tick,w.stats,living,w.expedition.evolution,w.weaponFlights.map(f=>[f.id,f.target,f.arc])])).digest('hex');
}

function sample(runtime:Engine){
 const pending=battlefield(runtime);
 pending.tick=12;
 const iterations=2000;
 const begin=performance.now();
 for(let i=0;i<iterations;i++)runtime.tickEvolution(pending);
 const updateUs=(performance.now()-begin)*1000/iterations;
 const w=battlefield(runtime),start=performance.now();
 w.advance(2);
 const battleMs=performance.now()-start;
 assert.ok(w.tick>=120&&w.stats.damage>0);
 return {updateUs,battleMs,digest:fingerprint(w),updateDigest:fingerprint(pending)};
}
const cases=[{name:'current',runtime:await engine('.')}];
if(process.argv[2])cases.unshift({name:'baseline',runtime:await engine(process.argv[2])});
const samples=new Map<string,ReturnType<typeof sample>[]>();
let reference:ReturnType<typeof sample>|undefined;
for(let run=0;run<10;run++){
 for(const entry of run%2?[...cases].reverse():cases){
  const result=sample(entry.runtime);
  reference??=result;
  assert.equal(result.digest,reference.digest);assert.equal(result.updateDigest,reference.updateDigest);
  if(!run)continue;
  const rows=samples.get(entry.name)??[];rows.push(result);samples.set(entry.name,rows);
 }
}
function median(a:number[]){return Number(a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(2));}
for(const [name,rows] of samples)console.log(JSON.stringify({name,allies:36,enemies:96,pendingRounds:72,samples:rows.length,
 updateUs:median(rows.map(r=>r.updateUs)),battleMs:median(rows.map(r=>r.battleMs)),battleSeconds:2,
 digest:rows[0].digest,updateDigest:rows[0].updateDigest}));
