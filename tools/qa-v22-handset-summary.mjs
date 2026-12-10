/** Compare completed physical runs with the same game, rendering settings and browser. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const files=process.argv.slice(2);
assert.ok(files.length>=2,'Supply two or more physical stage18-timing.json files');
const runs=await Promise.all(files.map(async file=>JSON.parse(await readFile(file,'utf8'))));
const reference=runs[0];
const round=value=>Number(value.toFixed(2));
function quantile(sorted,p){return sorted[Math.ceil(sorted.length*p)-1];}

function settings(run) {
  const {device,setup:s}=run.output;
  return [device.android,device.browser,device.appPackage,s.css,s.dpr,s.canvas,s.renderer,
    s.detail,s.graphics.preset,s.graphics.tier,s.graphics.texture,s.gpuPasses,run.identity.worker,run.identity.resource];
}
function cameraShape(camera) {
  const {target,...rest}=camera;
  return rest;
}
for(const run of runs){
  const m=run.output.measurement, base=reference.output.measurement;
  assert.equal(run.mode,'clean');
  assert.equal(run.output.outcome,'window done');
  assert.ok(run.cleanup.testConnectionClosed);
  assert.deepEqual(run.errors,[]);
  assert.deepEqual(settings(run),settings(reference));
  assert.deepEqual(run.output.claimed,reference.output.claimed);
  assert.deepEqual(m.missedCheckpoints,[]);
  assert.equal(m.checkpoints.length,7);
  assert.deepEqual([m.firstFriendlyHit.serial,m.firstFriendlyHit.at],[base.firstFriendlyHit.serial,base.firstFriendlyHit.at]);
  for(const [i,s] of m.checkpoints.entries()){
    const a=base.checkpoints[i];
    assert.deepEqual([s.tick,s.simulationFingerprint,cameraShape(s.camera)],[a.tick,a.simulationFingerprint,cameraShape(a.camera)]);
    assert.ok(Math.hypot(...s.camera.target.map((v,j)=>v-a.camera.target[j]))<0.05,'Camera moved between runs');
  }
}

function windowStats(rows,start,end) {
  const sample=rows.filter((row,i)=>row.seconds>=start && rows[i+1]?.seconds<=end && row.nextRafMs>0);
  assert.ok(sample.length);
  const times=sample.map(r=>r.nextRafMs).sort((a,b)=>a-b);
  const wall=times.reduce((sum,ms)=>sum+ms,0)/1000;
  const sorted=fn=>sample.map(fn).sort((a,b)=>a-b);
  const over100=times.filter(x=>x>100).length;
  return {start,end,frames:times.length,wall:round(wall),fps:round(times.length/wall),
    p50:round(quantile(times,.5)),p95:round(quantile(times,.95)),p99:round(quantile(times,.99)),max:round(times.at(-1)),
    over52:times.filter(x=>x>52).length,over100,over100PerMin:round(60*over100/wall),
    drawMedian:quantile(sorted(r=>r.draws),.5),triangleMedian:quantile(sorted(r=>r.triangles),.5),
    debtMaxSeconds:round(Math.max(...sample.map(r=>r.debtMs))/1000),
    discardedSeconds:round(sample.at(-1).discardedSeconds-sample[0].discardedSeconds)};
}
console.log(JSON.stringify(runs.map(run=>({
  app:run.identity.app.slice(0,12),thermal:[run.output.thermalBefore,run.output.thermalAfter],
  windows:[[2,42],[2,20],[20,26],[20,42]].map(([start,end])=>windowStats(run.output.measurement.rows,start,end)),
})),null,2));
