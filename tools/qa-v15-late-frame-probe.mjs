/** Low-overhead frame census for the release's own driver. No per-draw hook. */
export function installLateFrameProbe({stage, startTick, durationMs, gpuEvery = 8, focus = [], splitWork = false, traceWindows = []}) {
 const {qaWorld: world, qaView: view, qaReady: readiness, qaDriver: driver, qaLateHud: hud} = window;
 const renderer = view.renderer, gl = renderer.getContext(), beauty = view.heroComposer.passes[0];
 const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const gpu = !!timer && gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) === null;
 const rows = [], restore = [], pending = [], externalGL = [], longTasks = [], transitions = [];
 const firstOperations = ['createProgram','linkProgram','getProgramInfoLog','texStorage2D','texStorage3D','bufferData'];
 const eventKinds = new Set(['death','enemy-special-impact','weapon-area','strategic-impact','skill-launch','skill-impact','pod-land']);
 const empty = () => ({steps:0, stepMs:0, longestStepMs:0, firstStep:null, lastStep:null, worstStep:null, advanceMs:0,
  rosterMs:0, viewMs:0, inAppInterval:null, submitMs:0, beautyMs:0, sceneCalls:0, gl:null, cues:null});
 let frame = empty(), raf = 0, begin = null, previous, present = false, context = 'outside', finished = false, complete;
 let valid = 0, requested = 0, discarded = 0, disjoint = 0, busy = 0, readinessKey = '', lastModels = view.gpu.size;
 let traceIndex=0, traceActive=false, traceSerial=0;
 const result = new Promise(resolve => { complete = resolve; });
 const observer = PerformanceObserver.supportedEntryTypes?.includes('longtask') ? new PerformanceObserver(list => {
  for (const task of list.getEntries()) longTasks.push({at:task.startTime, ms:task.duration, name:task.name});
 }) : null;
 observer?.observe({type:'longtask'});
 const eligible = () => world.stage === stage && world.phase === 'battle' && world.tick >= startTick;
 const active = () => eligible() && !world.paused && !document.hidden;
 const hardDeadline = setTimeout(() => finish('wall deadline'), durationMs + 40000);

 function traceBoundary(edge) {
  window.qaLateGpuTraceBoundary({index:traceIndex,edge,tick:world.tick,at:performance.now()}).catch(()=>{});
 }
 function traceMark(area, edge, entry) {
  performance.mark(`sc2-v15-late-gpu:${entry}:${area}:${edge}`);
 }

 function wrap(owner, name, intercept) {
  const old = owner[name], own = Object.getOwnPropertyDescriptor(owner, name);
  if (typeof old !== 'function') throw Error('Cannot observe ' + name);
  owner[name] = function (...args) {return intercept(old,this,args);};
  restore.push(() => own ? Object.defineProperty(owner,name,own) : Reflect.deleteProperty(owner,name));
 }
 function withContext(label, operation) {
  const prior = context;context = label;
  try {return operation();} finally {context = prior;}
 }
 function timed(owner, method, key, label) {
  wrap(owner,method,(fn,obj,args) => {
   if (!active()) return fn.apply(obj,args);
   const from = performance.now();
   if(label==='roster')frame.appAt??=from;
   try {return withContext(label,()=>fn.apply(obj,args));}
   finally {
    const ms=performance.now()-from;frame[key]=(frame[key]??0)+ms;
    if(splitWork&&ms>=2&&(label==='audio'||label.startsWith('hud-')||label==='memory'||label.startsWith('background')))
     (frame.slowOther??=[]).push({label,at:from,ms});
   }
  });
 }
 function noteCues(serial) {
  for (let i = world.visualEvents.length-1; i >= 0; i--) {
   const e = world.visualEvents[i];
   if (e.serial <= serial) break;
   if (!eventKinds.has(e.kind)) continue;
   const cues = frame.cues ??= [];
   if (cues.length >= 32) break;
   cues.push({tick:world.tick,serial:e.serial,kind:e.kind,unit:e.unitType,model:e.modelKey,id:e.entityId});
  }
 }
 function collect() {
  if (!gpu || !pending.length) return;
  if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
   disjoint++;
   for (const {query} of pending.splice(0)) {gl.deleteQuery(query);discarded++;}
   return;
  }
  while (pending.length && gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)) {
   const {query,row} = pending.shift(), ms = gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
   if (Number.isFinite(ms) && ms > 0) {row.gpuMs=ms;valid++;} else discarded++;
   gl.deleteQuery(query);
  }
 }

 try {
  timed(driver,'advance','advanceMs','advance');
  timed(view,'prepareRosterAssets','rosterMs','roster');
  if(splitWork){
   timed(readiness.audio,'update','audioMs','audio');
   timed(hud,'afterRender','hudAfterMs','hud-after');
   timed(hud,'update','hudUpdateMs','hud-update');
   timed(readiness,'sampleMemory','sampleMemoryMs','memory');
   timed(readiness.background,'tick','backgroundMs','background');
   timed(readiness.background,'frame','backgroundWakeMs','background-wake');
  }
  wrap(world,'step',(fn,obj,args)=>{
   if (!active()) return fn.apply(obj,args);
   const tick=world.tick, serial=world.visualSerial, before=performance.now();
   try {return fn.apply(obj,args);}
   finally {
    const ms=performance.now()-before;
    frame.stepMs+=ms;
    if(world.tick>tick){
     frame.steps+=world.tick-tick;frame.firstStep??=tick+1;frame.lastStep=world.tick;
     if(ms>frame.longestStepMs){frame.longestStepMs=ms;frame.worstStep=world.tick;}
     if(world.visualSerial!==serial){
      if(splitWork){const probeAt=performance.now();noteCues(serial);frame.cueProbeMs=(frame.cueProbeMs??0)+performance.now()-probeAt;}
      else noteCues(serial);
     }
    }
   }
  });
  wrap(view,'render',(fn,obj,args)=>{
   if (!active()) return fn.apply(obj,args);
   const from=performance.now();
   frame.inAppInterval=args[0]*1000;present=true;
   if(traceActive){frame.traceView=`${traceIndex}:${world.tick}:${++traceSerial}`;traceMark('view','start',frame.traceView);}
   try{return withContext('view',()=>fn.apply(obj,args));}
   finally{
    if(frame.traceView)traceMark('view','end',frame.traceView);
    present=false;frame.viewMs+=performance.now()-from;
   }
  });
  wrap(view,'renderScene',(fn,obj,args)=>{
   if(!present||args[0]===false)return fn.apply(obj,args);
   const adjacent=focus.some(([low,high])=> (frame.lastStep??world.tick)>=low && (frame.firstStep??world.tick)<=high);
   let query=null;
   if(gpu&&frame.sceneCalls===0&&(adjacent||gpuEvery>0&&rows.length%gpuEvery===0)){
    const probeAt=performance.now();
    if(pending.length<12&&gl.getQuery(timer.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)===null){
     query=gl.createQuery();
     if(query){gl.beginQuery(timer.TIME_ELAPSED_EXT,query);requested++;}
    }else busy++;
    frame.queryArmMs=performance.now()-probeAt;
   }
   const from=performance.now();
   const traceSubmit=frame.traceView&&`${frame.traceView}:${frame.sceneCalls}`;
   if(traceSubmit){(frame.traceSubmits??=[]).push(traceSubmit);traceMark('submit','start',traceSubmit);}
   try{return withContext('submit',()=>fn.apply(obj,args));}
   finally{
    if(traceSubmit)traceMark('submit','end',traceSubmit);
    frame.submitMs+=performance.now()-from;frame.sceneCalls++;
    if(query){const probeAt=performance.now();gl.endQuery(timer.TIME_ELAPSED_EXT);pending.push({query,row:frame});frame.queryEndMs=performance.now()-probeAt;}
   }
  });
  timed(beauty,'render','beautyMs','beauty');
  for (const key of firstOperations) wrap(gl,key,(fn,obj,args)=>{
   if (!eligible()) return fn.apply(obj,args);
   const old = key === 'getProgramInfoLog' || key === 'linkProgram' ? performance.now() : null;
   try {return fn.apply(obj,args);}
   finally {
    const delta=old===null?null:performance.now()-old;
    const scope = frame.gl ??= {};
    const entry=scope[context]??={};
    const row=entry[key]??={count:0,ms:0,maxMs:0};row.count++;
    if(delta!==null){row.ms+=delta;row.maxMs=Math.max(row.maxMs,delta);}
    if(context==='outside'&&(key==='createProgram'||key==='getProgramInfoLog')&&externalGL.length<256)
     externalGL.push({at:performance.now(),tick:world.tick,key,ms:delta});
   }
  });
 }catch(error){clearTimeout(hardDeadline);observer?.disconnect();restore.reverse().forEach(putBack=>putBack());throw error;}

 function sample(stamp) {
  if (finished) return;
  const probeAt=performance.now();
  collect();
  const gpuPollMs=performance.now()-probeAt;
  if (begin===null&&active()) begin=stamp;
  if (begin!==null) {
   const traceRange=traceWindows[traceIndex];
   if(traceRange&&active()){
    if(!traceActive&&world.tick>=traceRange[0]&&world.tick<traceRange[1]){traceActive=true;traceBoundary('start');}
    if(world.tick>=traceRange[1]){
     if(traceActive)traceBoundary('end');
     traceActive=false;traceIndex++;
    }
   }
   const state = readiness.state, special=world.specialStages.active;
   const ready = !document.hidden && !world.paused && !world.interfacePaused && !world.requiresPlayerDecision &&
    !state.kind && !view.assetsPending && !special && eligible();
   const optionalBusy=!!readiness.background?.busy;
   const mark = [state.kind,state.phase,state.label,view.assetsPending,!!view.backgroundBusy,optionalBusy,special?.kind,special?.phase].join('/');
   if(mark!==readinessKey){readinessKey=mark;transitions.push({at:stamp,tick:world.tick,mark});}
   if(previous){
    previous.nextMs=stamp-previous.stamp;
    previous.playableInterval=previous.playable && ready && frame.inAppInterval!==null;
    previous.alignmentMs=frame.inAppInterval===null?null:Math.abs(previous.nextMs-frame.inAppInterval);
    if(previous.appAt!==undefined&&frame.appAt!==undefined){
     previous.appToNextMs=frame.appAt-previous.appAt;
     previous.gapAfterAppMs=frame.appAt-previous.probeAt;
    }
   }
   if (!eligible() || stamp-begin >= durationMs) {finish(eligible()?'duration':'stage exited');return;}
   frame.stamp=stamp;frame.probeAt=probeAt;frame.tick=world.tick;frame.stageTime=world.stageElapsed;frame.playable=ready;
   if(frame.appAt!==undefined){frame.offsetFromStampMs=frame.appAt-stamp;frame.appToProbeMs=probeAt-frame.appAt;}
   frame.block={loading:state.kind??null,pending:view.assetsPending,background:!!view.backgroundBusy,optionalBusy,special:special?.kind??null};
   frame.debtMs=driver.accumulator*1000;frame.objects=world.entities.size;
   if(view.gpu.size!==lastModels){lastModels=view.gpu.size;frame.modelKeys=[...view.gpu.keys()];}
   frame.probeGpuPollMs=gpuPollMs;rows.push(frame);previous=frame;
   frame.probeMs=performance.now()-probeAt;
  }
  frame=empty();raf=requestAnimationFrame(sample);
 }
 function finish(reason) {
  if (finished) return;
  finished=true;cancelAnimationFrame(raf);clearTimeout(hardDeadline);
  for(const task of observer?.takeRecords()??[])longTasks.push({at:task.startTime,ms:task.duration,name:task.name});
  observer?.disconnect();
  restore.reverse().forEach(putBack=>putBack());
  const until=performance.now()+2500;
  function drain(){
   collect();
   if (pending.length && performance.now()<until){setTimeout(drain,25);return;}
   const outstanding=pending.length;
   for(const {query} of pending.splice(0))gl.deleteQuery(query);
   const optionalJobs=readiness.background?.report?.().events?.filter(job=>job.end>=(begin??Infinity))??[];
   complete({reason,gpu,requested,valid,disjoint,discarded,busy,outstanding,rows,externalGL,longTasks,transitions,initialModels,optionalJobs});
  }
  drain();
 }
 const initialModels=[...view.gpu.keys()];
 window.qaLateFrame={result,finish,status:()=>({stage:world.stage,tick:world.tick,rows:rows.length,finished})};
 raf=requestAnimationFrame(sample);
}
