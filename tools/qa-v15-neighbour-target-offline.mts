import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {archiveOf,archiveHash,digest,heavyArchive,restoreDenseArchive,startTick} from './qa-v15-dense-fixture.mts';
import {observeNeighbourTargets} from './qa-v15-neighbour-target-probe.mjs';

const ticks=Number(process.argv[2]??300);
assert.ok(Number.isInteger(ticks)&&ticks>=65&&ticks<=1680);
const endTick=startTick+ticks;
const archive=heavyArchive();
assert.equal(digest(archive),archiveHash);
function run(observe:boolean){
 const world=restoreDenseArchive(archive),trace=createHash('sha256');
 const stop=observe?observeNeighbourTargets(world,{stage:12,startTick,endTick,stride:13}):null;
 while(world.tick<endTick&&world.phase==='battle'){
  const before=world.tick;world.step();assert.equal(world.tick,before+1);
  trace.update(JSON.stringify([world.tick,world.rngState,world.starship.account.rng,
   [...world.entities.values()].map(u=>[u.id,u.attackTarget,u.pendingTarget,u.hp,u.x,u.z,u.velocity.x,u.velocity.z]),
   world.visualEvents.at(-1)?.serial]));
 }
 assert.equal(world.tick,endTick);
 return {fullState:digest(archiveOf(world)),trace:trace.digest('hex'),result:stop?.()};
}
const base=run(false),observed=run(true);
assert.deepEqual([observed.fullState,observed.trace],[base.fullState,base.trace]);
for(const [key,entry] of Object.entries(observed.result!.totals) as [string,{counts:Record<string,number>}][]){
 const r=entry.counts;
 assert.ok(r.spatialVisits>=r.insideRadius&&r.insideRadius>=r.candidates,key);
 const filters=key.startsWith('separation')?['selfRejected','capStop','specialUnclassified','outsideContact','otherContactLayer','contactContribution']:
  ['preEligibilityRejected','eligibilityRejected','defenseEconomicRejected','rangeOrSiegeRejected','enteredRanking'];
 assert.equal(filters.reduce((sum,filter)=>sum+(r[filter]??0),0),r.candidates,key);
}
console.log(JSON.stringify({archive:archiveHash,startTick,endTick,state:base.fullState,trace:base.trace,result:observed.result}));
