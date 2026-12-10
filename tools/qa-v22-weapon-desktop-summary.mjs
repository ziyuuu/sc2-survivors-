/** Summarize closed desktop runs. Keep archives and per-frame data outside this report. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const [mode, ...files] = process.argv.slice(2);
assert.ok(['compact','original','pixels'].includes(mode) && files.length >= 2);
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const runs = files.map(json);
const rounded = number => Math.round(number * 100) / 100;
const percentile = (values, fraction) => [...values].sort((a,b) => a-b)[Math.ceil(values.length*fraction)-1];

function stats(rows, field) {
  const data = rows.filter(row => row[field] > 0);
  assert.ok(data.length);
  const frames = data.map(r => r[field]);
  const duration = frames.reduce((a,b) => a+b, 0);
  const debts = data.map(r => r.debtMs);
  const dropped = data.map(r => r.discardedSeconds ?? r.droppedSeconds);
  const fixed=data.filter(r=>r.fixed?.steps>0);
  const measuredSteps=fixed.reduce((sum,r)=>sum+r.fixed.steps,0);
  return {n:frames.length, seconds:rounded(duration/1000), fps:rounded(frames.length * 1000 / duration),
    median:rounded(percentile(frames,.5)), p95:rounded(percentile(frames,.95)), p99:rounded(percentile(frames,.99)),
    max:rounded(Math.max(...frames)), over50:frames.filter(v => v>50).length, over52:frames.filter(v => v>52).length,
    over100:frames.filter(v => v>100).length, debt95:rounded(percentile(debts,.95)), maxDebt:rounded(Math.max(...debts)),
    dropped:rounded(dropped.at(-1)-dropped[0]), draw50:percentile(data.map(r => r.draws),.5),
    triangles50:percentile(data.map(r => r.triangles),.5), firstTick:data[0].tick,lastTick:data.at(-1).tick,
    over52PerMinute:rounded(frames.filter(ms=>ms>52).length*60000/duration),
    over100PerMinute:rounded(frames.filter(ms=>ms>100).length*60000/duration),
    ...(measuredSteps?{measuredSteps,msPerStep:rounded(fixed.reduce((sum,r)=>sum+r.fixed.stepMs,0)/measuredSteps),
      fixedPerDisplayP95:rounded(percentile(data.map(r=>r.fixed?.stepMs??0),.95))}:{})};
}
const same = values => values.every(value => JSON.stringify(value) === JSON.stringify(values[0]));
function closed(report) {
  assert.deepEqual(report.cleanup.remainingPids,[]);
  assert.equal(report.cleanup.listeners,0);
  assert.ok(report.cleanup.trackedPids.length);
  assert.deepEqual(report.errors ?? report.pageErrors,[]);
  assert.ok(!report.failure);
}

if (mode === 'compact') {
  const setups = runs.map(r => r.output.setup);
  const measurements = runs.map(r => r.output.measurement);
  for (const r of runs) {
    assert.equal(r.output.outcome, 'window done');
    assert.deepEqual(r.output.claimed,['BIO-O01','BIO-O03']);
    assert.deepEqual(r.output.measurement.missedCheckpoints,[]);
    assert.equal(r.output.measurement.checkpoints.length,7);
    closed(r);
  }
  const settings = setups.map(s => [s.detail,s.graphics.preset,s.graphics.tier,s.graphics.texture,s.canvas,s.css,s.dpr,s.renderer,s.gpuPasses]);
  assert.ok(same(settings), 'Different desktop settings');
  assert.ok(same(runs.map(r => [r.identity.worker,r.identity.resource])), 'Different Worker or asset family');
  assert.ok(same(measurements.map(m => m.checkpoints.map(c => [c.tick,c.simulationFingerprint]))), 'Different exact-step gameplay');
  const camera = measurements.map(m => m.checkpoints.map(c => c.camera));
  const dimensions = a => a.map(({target,...other}) => other);
  assert.ok(same(camera.map(dimensions)), 'Different camera modes');
  const cameraDistance = Math.max(...camera.flatMap(c => c.map(({target},i) => Math.hypot(...target.map((v,j) => v-camera[0][i].target[j])))));
  assert.ok(same(measurements.map(m => [m.firstFriendlyHit?.at,m.firstFriendlyHit?.serial])), 'Different first hit');
  if (measurements.every(m=>m.firstFriendlyHit?.source!==undefined && m.firstFriendlyHit?.target!==undefined)) {
    assert.ok(same(measurements.map(m=>[m.firstFriendlyHit.source,m.firstFriendlyHit.target])), 'Different hit source or target');
  }
  console.log(JSON.stringify({settings:settings[0],maxCameraDistance:cameraDistance,
    runs:runs.map((r,i) => ({app:r.identity.app.slice(0,12), firstHit:r.output.measurement.firstFriendlyHit.observedTick,
      registeredProcesses:r.cleanup.trackedPids.length, window:[[2,42],[2,20],[20,26],[20,42]].map(([start,end]) => ({
        start,end,...stats(measurements[i].rows.filter(row => row.seconds >= start && row.seconds < end),'nextRafMs')}))}))},null,2));
} else if (mode === 'original') {
  const meta = files.map(file => json(join(dirname(file),'main-frame-tail.json')));
  meta.forEach(closed);
  assert.ok(same(meta.map(r => [r.fixture,r.release.release,r.setup.resolution.quality,r.setup.detail,r.setup.hdr,r.setup.renderer])));
  const first=Math.max(...runs.map(r => r.rows[0].tick)), last=Math.min(...runs.map(r => r.rows.at(-1).tick));
  assert.ok(first<last);
  if(runs.some(r=>r.gameplay)){
    assert.ok(runs[0].gameplay.length>=4 && runs[0].firstHit);
    const commonTicks=runs[0].gameplay.map(c=>c.tick).filter(t=>runs.every(r=>r.gameplay.some(c=>c.tick===t)));
    assert.ok(commonTicks.length>=4);
    const matched=runs.map(r=>commonTicks.map(t=>r.gameplay.find(c=>c.tick===t)));
    assert.ok(same(matched.map(list=>list.map(({camera,...state})=>state))),'Different stage 12 fixed-step state');
    assert.ok(same(matched.map(list=>list.map(c=>c.camera.slice(0,-1)))),'Different stage 12 camera config');
    assert.ok(same(runs.map(r=>r.firstHit)),'Different stage 12 first hit');
    const distance=Math.max(...matched.flatMap(list=>list.map((c,i)=>Math.hypot(...c.camera.at(-1).map((x,j)=>x-matched[0][i].camera.at(-1)[j])))));
    console.log(JSON.stringify({commonTicks,firstHit:runs[0].firstHit,maxCameraDistance:distance}));
  }
  console.log(JSON.stringify({runs:runs.map(r => ({complete:stats(r.rows,'intervalMs'),
    common:stats(r.rows.filter((row,i) => row.tick>=first && r.rows[i+1]?.tick<=last),'intervalMs')}))},null,2));
} else {
  assert.equal(runs.length,2);
  runs.forEach(closed);
  const [a,b]=runs.map(r => (r.output?.witness ?? r.witness).frames);
  assert.equal(a.length,b.length);
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  const data = a.map((x,i) => {
    const y=b[i];
    for (const k of ['tick','width','height']) assert.equal(y[k],x[k],k+' at '+x.tick);
    const checks = Object.fromEntries(['drawCalls','triangles','camera','snapshot','source'].map(k => [k,same([x[k],y[k]])]));
    assert.ok(x.source.counts.particles>0 && y.source.counts.particles>0 && !x.contextLost && !y.contextLost);
    const [l,r]=files.map(file => gunzipSync(readFileSync(join(dirname(file),'tick-'+x.tick+'.rgba.gz'))));
    assert.equal(l.length,x.width*x.height*4);assert.equal(r.length,l.length);
    assert.equal(sha(l),x.pixels);assert.equal(sha(r),y.pixels);
    let changed=0, maxDelta=0, left=x.width, right=0, top=x.height, bottom=0;
    for(let p=0;p<l.length;p+=4) {
      const delta=Math.max(Math.abs(l[p]-r[p]),Math.abs(l[p+1]-r[p+1]),Math.abs(l[p+2]-r[p+2]),Math.abs(l[p+3]-r[p+3]));
      if(delta){
        changed++;maxDelta=Math.max(maxDelta,delta);
        const column=(p/4)%x.width, row=x.height-1-Math.floor(p/4/x.width);
        left=Math.min(left,column);right=Math.max(right,column);top=Math.min(top,row);bottom=Math.max(bottom,row);
      }
    }
    const materialTables = x.materialTables && y.materialTables ? [x.materialTables, y.materialTables] : undefined;
    if (materialTables) {
      checks.activeMaterialSlots = ['activeTables','activeSlots','maxUsedSlots'].every(
        key => x.materialTables[key] === y.materialTables[key]
      );
    }
    return {tick:x.tick,width:x.width,height:x.height,changed,maxDelta,bounds:changed?[left,top,right,bottom]:null,materialTables,
      checks,draws:x.drawCalls,triangles:x.triangles,...x.source.counts};
  });
  console.log(JSON.stringify(data,null,2));
  if(data.some(row => row.changed || !Object.values(row.checks).every(Boolean)))process.exitCode=1;
}
