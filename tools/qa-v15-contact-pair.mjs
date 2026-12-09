import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const percentile=(xs,p)=>xs.toSorted((a,b)=>a-b)[Math.ceil(xs.length*p)-1];
function frameStats(rows){
 const intervals=rows.map(r=>r.nextRafMs);
 const wall=intervals.reduce((sum,ms)=>sum+ms,0);
 const over100=intervals.filter(ms=>ms>100).length;
 return {count:rows.length,wall,p95:percentile(intervals,.95),p99:percentile(intervals,.99),
  max:Math.max(...intervals),over52:intervals.filter(ms=>ms>52).length,over100,
  over105:intervals.filter(ms=>ms>105).length,perMinute:over100*60000/wall};
}
function verifyClosed(q){
 assert.deepEqual(q.cleanup.remainingPids,[]);assert.equal(q.cleanup.listeners,0);
 assert.deepEqual(q.pageErrors,[]);assert.ok(!q.failure&&!q.error);
}
/** In the time-limited dense fixture, restrict both arms to the same simulated work. */
export function compareBattlePair(stage,a,b){
 for(const q of [a,b])verifyClosed(q);
 if(stage===12){
  assert.equal(a.fixture,b.fixture);assert.equal(a.release.release,b.release.release);
  assert.deepEqual(a.setup.hdr,b.setup.hdr);assert.equal(a.setup.detail,b.setup.detail);
  assert.equal(a.setup.renderer,b.setup.renderer);
  const arrays=[a,b].map(q=>q.result.rows.filter(r=>r.phase==='battle'&&r.nextRafMs>0));
  const start=Math.max(...arrays.map(rows=>rows[0].tick)),end=Math.min(...arrays.map(rows=>rows.at(-1).tick));
  assert.ok(start>=2016&&end>2650);
  const arms=arrays.map((rows,i)=>{
   const q=[a,b][i],same=rows.filter(r=>r.tick>=start&&r.tick<=end);
   const focus=(from,to)=>Math.max(...rows.filter(r=>r.tick>=from&&(r.firstStep??r.tick)<=to).map(r=>r.nextRafMs));
   return {app:q.release.appBuildId,load:q.loading.toSceneMs,firstTick:rows[0].tick,lastTick:rows.at(-1).tick,
    common:frameStats(same),full:frameStats(rows),focus:[focus(2563,2569),focus(2639,2646)]};
  });
  return {stage,start,end,arms};
 }
 assert.equal(stage,17);assert.equal(a.archive,b.archive);assert.equal(a.app.resource,b.app.resource);
 assert.equal(a.battleState.states.length,8);assert.deepEqual(a.battleState.states,b.battleState.states);
 const hit=q=>{const {tick,source,target}=q.battleState.firstHit;return {tick,source,target};};
 assert.deepEqual(hit(a),hit(b));
 const arms=[a,b].map(q=>{
  const w=q.battleState.windows.find(v=>v.label==='combat');
  assert.ok(w.draws.count>=w.frameMs.count*.85&&w.simSeconds>64.7);
  return {app:q.app.build,firstHit:q.battleState.firstHit.at,range:[w.firstTick,w.lastTick],
   shots:w.lastShots-w.startShots,draws:w.draws.p50,triangles:w.triangles.p50,discarded:w.discardedBacklogMs,
   common:{count:w.frameMs.count,wall:w.playableMs,p95:w.frameMs.p95,p99:w.frameMs.p99,max:w.frameMs.max,
    over52:w.over52,over100:w.over100,perMinute:w.over100PerMin},backlog:w.backlogMs.p95};
 });
 const camera=q=>q.battleState.windows.find(w=>w.label==='combat').cameras.map(c=>({width:c.width,height:c.height,mode:c.mode}));
 const cameras=[camera(a),camera(b)];
 assert.ok(cameras.every(list=>list.length>=5));
 for(const list of cameras)for(const c of list)assert.deepEqual(c,cameras[0][0]);
 return {stage,hit:hit(a),arms};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const [stageText,left,right]=process.argv.slice(2),stage=Number(stageText);
 assert.ok([12,17].includes(stage)&&left&&right,'Usage: 12|17 <control run directory> <candidate run directory>');
 const file=stage===12?'main-frame-tail.json':'result.json';
 const args=await Promise.all([left,right].map(async dir=>JSON.parse(await fs.readFile(path.join(dir,file),'utf8'))));
 console.log(JSON.stringify(compareBattlePair(stage,...args)));
}
