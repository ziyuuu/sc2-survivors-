/** Align GPU service events with the actual view and submit boundaries. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const [directory] = process.argv.slice(2);
assert.ok(directory, 'Pass a completed --gpu-service output directory');
const load = async name => JSON.parse(await fs.readFile(path.join(directory, name), 'utf8'));
const report = await load('frames.json').catch(error=>{if(error.code==='ENOENT')return load('pass-capture.json');throw error;});
const passRows = await load('passes.json').catch(error=>{if(error.code==='ENOENT')return [];throw error;});
assert.ok(report.gpuTrace?.windows, 'GPU trace metadata missing');
const rows = (report.reading?.rows??[]).filter(row => row.playableInterval && Number.isFinite(row.appToNextMs));
const detailName = /decoder|commandbuffer|command_buffer|doCommands|raster|orderingbarrier|flush|swap|submit|sync.?token|skia|angle|gles2|sharedimage/i;
const taskName = 'ThreadControllerImpl::RunTask';
const markerName = /^sc2-v15-late-gpu:/;
const threadKey = event => `${event.pid}/${event.tid}`;
const ms = durationUs => durationUs === undefined ? undefined : Math.round(durationUs) / 1000;
const intersects = (span, from, to) => (span.ts + (span.dur ?? 0)) >= from && span.ts <= to;

function details(args) {
 const values = {...args,...args?.data};
 return Object.fromEntries(Object.entries(values).filter(([key,value]) =>
  /(?:id|offset|sequence|token|route|count|namespace|marker|^src_)/i.test(key) &&
  ['string','number','boolean'].includes(typeof value)).slice(0,16));
}

function spansOnThreads(events, names) {
 const spans = [], stacks = new Map();
 for (const event of events) {
  const lane = threadKey(event);
  if (!names.has(lane)) continue;
  if (event.ph === 'X') spans.push(event);
  if (event.ph === 'B') {
   const stack = stacks.get(lane) ?? [];
   stack.push(event);
   stacks.set(lane, stack);
  }
  if (event.ph === 'E') {
   const start = stacks.get(lane)?.pop();
   if (start) spans.push({...start,dur:event.ts-start.ts,tdur:event.tts===undefined||start.tts===undefined?undefined:event.tts-start.tts});
  }
 }
 return spans;
}

function readFlows(events) {
 const sequences = new Map();
 for (const event of events) {
  const raw = event.id2?.global ?? event.id2?.local ?? event.bind_id ?? event.id;
  if (raw===undefined || !(['s','t','f'].includes(event.ph) || event.flow_in || event.flow_out)) continue;
  const scope = event.id2?.local!==undefined ? `pid:${event.pid}` : (event.scope??'');
  const key = event.bind_id!==undefined ? `bind:${event.bind_id}` : `${event.cat}:${event.name}:${scope}:${raw}`;
  const chain = sequences.get(key) ?? [];
  chain.push(event);
  sequences.set(key,chain);
 }
 return [...sequences.values()];
}

async function inspect(window) {
 if (!window.filename || !window.clock) return {window,status:'capture unavailable'};
 const {traceEvents:events}=await load(window.filename);
 const anchor=events.filter(event=>event.name===`sc2-v15-late-gpu-anchor:${window.index}` && event.cat?.includes('blink.user_timing'));
 if(anchor.length!==1)return {window,eventCount:events.length,status:'unambiguous page clock anchor missing'};
 const renderer=anchor[0], origin=renderer.ts-window.clock.at*1000;
 const at = relative => origin+relative*1000;
 const names=new Map(events.filter(event=>event.ph==='M'&&event.name==='thread_name').map(event=>[threadKey(event),event.args.name]));
 const selectedNames=new Map([...names].filter(([lane,name])=>lane===threadKey(renderer)||/CrGpuMain|VizCompositorThread|^Compositor$/i.test(name)));
 selectedNames.set(threadKey(renderer),'RendererMain');
 const spans=spansOnThreads(events,selectedNames);
 const gpuMain=spans.filter(event=>selectedNames.get(threadKey(event))==='CrGpuMain');
 const markers=new Map(events.filter(event=>threadKey(event)===threadKey(renderer)&&markerName.test(event.name)).map(event=>[event.name,event.ts]));
 const flows=readFlows(events);
 const passMarks=new Map(events.filter(e=>threadKey(e)===threadKey(renderer)&&e.name?.startsWith('sc2-pass-split:')).map(e=>[e.name,e.ts]));
 const passSpans=passRows.map(({id,...row})=>({...row,id,start:passMarks.get('sc2-pass-split:'+id+':start'),
   flush:passMarks.get('sc2-pass-split:'+id+':flush'),end:passMarks.get('sc2-pass-split:'+id+':end')}))
  .filter(p=>p.start<=p.flush && p.flush<=p.end);
 function passTasks() {
  if(!passSpans.length)return [];
  const result=[];
  for(const task of gpuMain.filter(e=>e.name===taskName && e.tdur>=30000)){
   const accepted=[],excluded=[];
   for(const chain of flows){
    const origins=chain.filter(e=>threadKey(e)===threadKey(renderer)&&e.name==='GpuChannel::Flush'&&(e.ph==='s'||e.flow_out));
    if(origins.length!==1)continue;
    const source=origins[0];
    const destination=chain.find(e=>(e.ph==='f'||e.flow_in)&&threadKey(e)===threadKey(task)&&e.ts>=task.ts&&e.ts<=task.ts+task.dur);
    if(!destination)continue;
    const match=passSpans.filter(p=>source.ts>=p.start&&source.ts<p.end);
    if(match.length!==1){excluded.push({id:source.id??source.id2?.global});continue;}
    const p=match[0];
    accepted.push({id:source.id??source.id2?.global,segment:p.id,tick:p.tick,pass:p.label,issuedInExplicitFlush:source.ts>=p.flush,
     calls:p.calls,triangles:p.triangles,arrivalMs:ms(destination.ts-task.ts),...(p.members?{members:p.members}:{})});
   }
   if(accepted.length) result.push({cpuMs:ms(task.tdur),wallMs:ms(task.dur),accepted,excluded:excluded.length});
  }
  return result;
 }
 const compact = (event, root) => ({lane:selectedNames.get(threadKey(event))??threadKey(event),cat:event.cat,name:event.name,
  offsetMs:ms(event.ts-root),wallMs:ms(event.dur),threadMs:ms(event.tdur),args:details(event.args),
  flowId:event.id2?.global??event.bind_id??event.id});
 const markerSpan = (entry, area) => {
  const from=markers.get(`sc2-v15-late-gpu:${entry}:${area}:start`),to=markers.get(`sc2-v15-late-gpu:${entry}:${area}:end`);
  return Number.isFinite(from)&&Number.isFinite(to)&&to>=from?{from,to}:null;
 };
 function summarizeFrame(row) {
  const index=rows.indexOf(row), previous=rows[index-1], next=rows[index+1], frameStart=at(row.appAt);
  const from=at(previous?.appAt??row.appAt),to=at((next?.appAt??row.appAt)+(next?.appToNextMs??row.appToNextMs));
  const adjacent=[previous,row,next].filter(Boolean).map(frame=>({tick:frame.tick,steps:[frame.firstStep,frame.lastStep],rafMs:frame.nextMs,
   appToProbeMs:frame.appToProbeMs,gpuMs:frame.gpuMs,sceneCalls:frame.sceneCalls,
   view:frame.traceView&&markerSpan(frame.traceView,'view'),submits:(frame.traceSubmits??[]).map(id=>markerSpan(id,'submit')).filter(Boolean)}));
  const gpuTasks=gpuMain.filter(event=>event.name===taskName&&intersects(event,frameStart,at(row.appAt+row.appToNextMs)))
   .sort((a,b)=>(b.tdur??b.dur)-(a.tdur??a.dur)).slice(0,4);
  const links=flows.flatMap(chain=>{
   const starts=chain.filter(event=>event.ph==='s'||event.flow_out);
   if(starts.length!==1)return [];
   const [source]=starts;
   if(threadKey(source)!==threadKey(renderer))return [];
   const submit=adjacent.find(frame=>frame.view&&source.ts>=frame.view.from&&source.ts<=frame.view.to);
   if(!submit)return [];
   const destinations=chain.filter(dest=>dest.pid!==source.pid&&dest.ts>=source.ts&&(dest.ph==='f'||dest.flow_in)&&
    gpuTasks.some(task=>threadKey(dest)===threadKey(task)&&intersects(dest,task.ts,task.ts+task.dur)));
   return destinations.map(dest=>({fromTick:submit.tick,insideSceneSubmit:submit.submits.some(span=>source.ts>=span.from&&source.ts<=span.to),
    source:compact(source,frameStart),destination:compact(dest,frameStart)}));
  }).slice(0,16);
  const timeline=spans.filter(event=>intersects(event,from,to)&&detailName.test(event.name));
  return {tick:row.tick,adjacent:adjacent.map(frame=>({...frame,view:frame.view&&[ms(frame.view.from-frameStart),ms(frame.view.to-frameStart)],
   submits:frame.submits.map(span=>[ms(span.from-frameStart),ms(span.to-frameStart)])})),
   tasks:gpuTasks.map(task=>({...compact(task,frameStart),childEvents:gpuMain.filter(event=>event!==task&&event.ts>=task.ts&&event.ts+(event.dur??0)<=task.ts+task.dur)
    .sort((a,b)=>(b.tdur??b.dur)-(a.tdur??a.dur)).slice(0,18).map(event=>compact(event,frameStart))})),
   matchedTraceFlows:links, nearby:timeline.sort((a,b)=>(b.tdur??b.dur)-(a.tdur??a.dur)).slice(0,20).map(event=>compact(event,frameStart))};
 }
 const [low, high]=report.focus[window.index];
 const focus=rows.filter(row=>(row.lastStep??row.tick)>=low&&(row.firstStep??row.tick)<=high).sort((a,b)=>b.nextMs-a.nextMs).slice(0,3);
 const recorded=Object.fromEntries([...new Set(gpuMain.map(event=>event.cat))].map(category=>[category,
  [...new Set(gpuMain.filter(event=>event.cat===category).map(event=>event.name))].slice(0,64)]));
 return {window,eventCount:events.length,pageClock:threadKey(renderer),passSegments:passSpans.length,passTasks:passTasks(),pairedViewMarks:rows.filter(row=>row.traceView&&markerSpan(row.traceView,'view')).map(row=>row.tick),
  gpuMainCategories:recorded,focus:focus.map(summarizeFrame)};
}

const categories=report.gpuTrace.categoryResult;
console.log(JSON.stringify({app:report.app, selectedCategories:report.gpuTrace.categories,
 availableGpuCategories:categories.categories?.filter(category=>/gpu|angle/i.test(category)),categoryError:categories.error,
 summary:report.summary,windows:await Promise.all(report.gpuTrace.windows.map(inspect))},null,2));
