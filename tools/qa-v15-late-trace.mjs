/** Compare actual frame CPU time with renderer/GPU trace activities on one clock. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const [directory] = process.argv.slice(2);
assert.ok(directory, 'Pass the completed --dense trace output directory');
const report=JSON.parse(await fs.readFile(path.join(directory,'frames.json'),'utf8'));
const {traceEvents:events}=JSON.parse(await fs.readFile(path.join(directory,'timeline.json'),'utf8'));
const marks=events.filter(e=>e.name==='sc2-v15-late-census-start'&&e.cat?.includes('blink.user_timing'));
assert.equal(marks.length,1,'Need one page monotonic clock mark');
assert.ok(Number.isFinite(report.traceClock));
const origin=marks[0].ts/1000-report.traceClock;
const thread=(e)=>`${e.pid}/${e.tid}`;
const names=new Map(events.filter(e=>e.ph==='M'&&e.name==='thread_name').map(e=>[thread(e),e.args.name]));
const main=thread(marks[0]);
const pick=new Map([[main,'renderer-main']]);
for(const [key,name] of names)if(key!==main&&/^(CrGpuMain|VizCompositorThread|Compositor|.*Audio.*Thread)/i.test(name))pick.set(key,name);
const spans=[];
const begins=new Map();
function add(event,duration){if(Number.isFinite(duration)&&duration>0)spans.push({thread:thread(event),name:event.name,cat:event.cat,
 from:event.ts/1000-origin,to:(event.ts+duration)/1000-origin,threadMs:Number.isFinite(event.tdur)?event.tdur/1000:null,
 postedFrom:event.args?.src_file?{file:event.args.src_file,function:event.args.src_func,line:event.args.src_line}:undefined});}
for(const e of events){
 const key=thread(e);
 if(!pick.has(key))continue;
 if(e.ph==='X')add(e,e.dur);
 else if(e.ph==='B'){const stack=begins.get(key)??[];stack.push(e);begins.set(key,stack);}
 else if(e.ph==='E'){const open=begins.get(key)?.pop();if(open)add(open,e.ts-open.ts);}
}
const rows=report.reading.rows.filter(row=>row.playableInterval&&Number.isFinite(row.appToNextMs));
assert.ok(rows.length);
assert.ok(spans.some(e=>e.thread===main&&e.from>=rows[0].appAt&&e.to<=rows.at(-1).appAt),'Main thread unavailable in trace');
const round=(n)=>Math.round(n*1000)/1000;
const clip=(span,a,b)=>[Math.max(a,span.from),Math.min(b,span.to)];
const gc=(event)=>/^(?:V8\.GC|MajorGC|MinorGC|BlinkGC)/i.test(event.name);
function covered(items,a,b){
 let stop=a,total=0;
 for(const [left,right] of items.map(x=>clip(x,a,b)).filter(([l,r])=>r>l).sort((x,y)=>x[0]-y[0])){
  if(right>stop){total+=right-Math.max(stop,left);stop=right;}
 }
 return round(total);
}
function windowOf(a,b,role){
 const relevant=spans.filter(e=>e.thread===role&&e.to>a&&e.from<b);
 return {gcMs:covered(relevant.filter(gc),a,b), tracedWallMs:covered(relevant,a,b),
  events:relevant.map(e=>({name:e.name,cat:e.cat,start:round(e.from-a),duration:round(e.to-e.from),threadMS:e.threadMs,
   postedFrom:e.postedFrom,overlap:round(Math.min(b,e.to)-Math.max(a,e.from))})).sort((x,y)=>y.overlap-x.overlap).slice(0,12)};
}
function summarize(row){
 const from=row.appAt,to=row.appAt+row.appToNextMs,probeEnd=Math.min(to,row.probeAt+row.probeMs);
 const previous=rows[rows.indexOf(row)-1];
 return {tick:row.tick,steps:[row.firstStep,row.lastStep],rafMs:round(row.nextMs),appOffsetFromRafMs:round(row.appAt-row.stamp),
  appMs:round(row.appToProbeMs),appStartToNextMs:round(row.appToNextMs),probeMs:round(row.probeMs),gpuPollMs:round(row.probeGpuPollMs),
  gapAfterProbeMs:round(to-probeEnd),gpuMs:row.gpuMs??null,webgl:row.gl,previous:previous&&{
   tick:previous.tick,webgl:previous.gl,appOffsetFromRafMs:round(previous.appAt-row.stamp)},parts:{roster:row.rosterMs,step:row.stepMs,
   view:row.viewMs,submit:row.submitMs,beauty:row.beautyMs,audio:row.audioMs,hud:row.hudUpdateMs,hudAfter:row.hudAfterMs,
   memory:row.sampleMemoryMs,optional:row.backgroundMs,wake:row.backgroundWakeMs},
  rendererDuringApp:windowOf(from,row.probeAt,main),rendererAfterProbe:windowOf(probeEnd,to,main),
  concurrentInRaf:[...pick].filter(([key])=>key!==main).map(([key,role])=>({role,...windowOf(row.stamp,row.stamp+row.nextMs,key)}))
   .filter(item=>item.events.length)};
}
const focus=report.focus.map(([low,high])=>({range:[low,high],selected:rows.filter(r=>(r.lastStep??r.tick)>=low&&(r.firstStep??r.tick)<=high)
 .sort((a,b)=>b.nextMs-a.nextMs).slice(0,3).map(summarize)}));
console.log(JSON.stringify({app:report.app,events:events.length,clockMark:{renderer:main,thread:names.get(main),offsetMs:origin},
 rows:rows.length,top:rows.slice().sort((a,b)=>b.nextMs-a.nextMs).slice(0,6).map(summarize),focus},null,2));
