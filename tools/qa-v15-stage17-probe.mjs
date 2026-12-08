/** Same read-only census in both release pages. Each rAF reads the release's
 * complete displayed-scene counters, without tracing or per-draw wrappers. */
export function installStage17Probe() {
 const {qaWorld: w, qaView: v, qaReady: ready, qaPairDriver: driver} = window;
 const gl = v.renderer.getContext();
 const frames = new Map(), states = [], resources = {}, preparations = [];
 const windows = wStage => wStage === 3 ? [[10, 55, 'early']] : wStage === 17
  ? [[0, 25, 'prelude'], [25, 90, 'combat']] : [];
 let previous, lastRender, lastStage, lastMode, raf, armed = false, watchingArchive = false, firstHit, departure;
 let nextMemorySample = 0;
 const boundaries = new Set([1, 10, 25, 40, 55, 70, 85, 90].map(sec => 60 * sec));
 const r = (n, scale = 1000) => Math.round(n * scale) / scale;
 const isPlayable = () => !document.hidden && w.phase === 'battle' && !w.endless &&
  !w.paused && !w.interfacePaused && !w.requiresPlayerDecision && !w.specialStages.active &&
  !ready.state.kind && !v.assetsPending && !v.modelErrors.length;
 const toJSON = array => ({count: array.length, p50: percentile(array,.5), p95: percentile(array,.95), p99: percentile(array,.99),
  max: array.length ? r(Math.max(...array)) : null});
 function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b);
  return r(sorted[Math.ceil(fraction * sorted.length) - 1]);
 }
 function boundary() {
  const aim = [...w.entities.values()].map(u => [u.id,u.owner,u.unitType,u.hp,u.shield,u.x,u.z,u.facing,
   u.attackTarget,u.pendingTarget,u.lastShotAt,u.shotSequence,u.action,u.mode,u.desiredMode,u.modeTimer]);
  return {stage:w.stage, tick:w.tick, sec:r(w.stageElapsed), shots:w.stats.shots, rng:w.rngState,
   anchor:[w.anchor.x,w.anchor.z], order:w.order ? structuredClone(w.order) : null,
   familySlots:[...w.expedition.familySlots], branch:w.expedition.build?.main,
   heroes:[...w.heroes].map(([id,hero]) => [id,hero.rank]), size:aim.length, aim};
 }
 function footprint() {
  const f = window.__SC2_REPORT__();
  return {tick:w.tick,stage:w.stage, sec:r(w.stageElapsed), tracked:f.resourceMemory, audioPcmBytes:f.audio.pcmBytes,
   atlasBytes:f.animationAtlasBytes, retainedModels:v.retainedRequired.size,
   models:v.gpu.size, graphics:f.graphics, detail:f.combatDetail, preset:f.combatPreset, resolution:f.resolution,
   gl:{...v.renderer.info.memory, programs:v.renderer.info.programs.length},
   http: performance.getEntriesByType('resource').length};
 }
 function noteResource(name) {
  const tag = watchingArchive && ready.state.kind === 'load' ? 'archive-load'
   : armed && w.stage === 16 ? 'stage16-prepare'
   : w.stage === 17 && w.stageElapsed < 25 ? 'stage17-prelude'
   : w.stage === 17 && w.stageElapsed < 90 ? 'stage17-combat'
   : w.stage === 3 && w.stageElapsed < 55 ? 'stage3' : null;
  if (!tag) return;
  const census = resources[tag] ??= {calls:{}, first:{}, last:{}};
  census.calls[name] = (census.calls[name] ?? 0) + 1;
  census.first[name] ??= w.tick;
  census.last[name] = w.tick;
 }
 for (const name of ['linkProgram','texStorage2D','texStorage3D','texImage2D','texImage3D','compressedTexImage2D','compressedTexImage3D']) {
  const fn = gl[name];
  if (typeof fn !== 'function') continue;
  gl[name] = function (...args) {noteResource(name); return fn.apply(this,args);};
 }
 const render = v.renderScene;
 v.renderScene = function (...args) {
  if (args[0] === false || !windows(w.stage).length || !isPlayable()) return render.apply(this,args);
  const at = performance.now();
  const result = render.apply(this,args);
  const info = v.displayedFrame;
  lastRender = {at,ms:performance.now()-at,calls:info.calls,triangles:info.triangles};
  return result;
 };
 const originalStep = w.step;
 w.step = function (...args) {
  const tick = w.tick, serial = w.visualSerial;
  const out = originalStep.apply(this,args);
  if (w.tick === tick || w.stage !== 17) return out;
  if (!firstHit) {
   for (let i=w.visualEvents.length-1;i>=0 && w.visualEvents[i].serial>serial;i--) {
    const e=w.visualEvents[i];
    if (e.kind==='hit' && (e.hitSourceId!==undefined || e.weaponHit)) {
     firstHit={tick:w.tick, sec:r(w.stageElapsed), at:performance.now(), source:e.hitSourceId,target:e.targetId};
    }
   }
  }
  if (boundaries.has(Math.round(w.stageElapsed*60)) && !w.specialStages.active) states.push(boundary());
  return out;
 };
 // The pair controller wraps the current step, so this monitor sees the world
 // after the real step and the pair controller sees it before the real step.
 function frame(stamp) {
  if (w.stage !== lastStage) {lastStage=w.stage; previous=undefined;lastMode=undefined;}
  const mode = document.hidden ? 'hidden' : w.specialStages.active ? 'special'
   : ready.state.kind || v.assetsPending ? 'loading' : w.requiresPlayerDecision ? 'decision'
   : w.paused || w.interfacePaused ? 'paused' : w.phase;
  const elapsed=Math.round(w.stageElapsed*60)/60;
  const win=w.phase==='battle' && windows(w.stage).find(([from,to])=> elapsed>=from && elapsed<to);
  if(win) {
   const [from,to,label]=win;
   let group=frames.get(label);
   if(!group) {
    group={stage:w.stage,from,to,firstTick:w.tick,at:stamp,lastTick:w.tick,lastAt:stamp,rows:[],blockedMs:{},
     firstDiscarded:driver.discardedBacklogSeconds,startShots:w.stats.shots,lastShots:w.stats.shots, cameras:[]};
    frames.set(label,group);
   }
   group.lastTick=w.tick;group.lastAt=stamp;group.lastShots=w.stats.shots;
   group.lastDiscarded=driver.discardedBacklogSeconds;
   const pair=previous?.label===label, dt=pair ? stamp-previous.stamp : 0;
   if(mode==='battle' && isPlayable() && pair && lastMode==='battle' && dt>0) {
    const present=lastRender && lastRender.at>=previous.stamp;
    group.rows.push([dt,driver.accumulator*1000,driver.lastSteps,present?lastRender.calls:null,
     present?lastRender.triangles:null,present?lastRender.ms:null]);
   } else if(pair) group.blockedMs[mode]=(group.blockedMs[mode]??0)+dt;
   previous={label,stamp};
   if (w.tick>=nextMemorySample && w.stage===17 && isPlayable()) {
    nextMemorySample=w.tick+600;
    group.cameras.push({tick:w.tick,seconds:elapsed,position:v.camera.position.toArray().map(x=>r(x,10000)),
     rotation:v.camera.quaternion.toArray().map(x=>r(x,10000)),mode:v.cameraMode,output:v.cameraOutput,
     width:v.canvas.width,height:v.canvas.height});
   }
  } else previous=undefined;
  lastMode=mode;
  if (armed && (w.stage===16||w.stage===17) || watchingArchive && ready.state.kind==='load') {
   const signature=[w.stage,w.phase,ready.state.kind,ready.state.phase,ready.state.label,mode].join('/');
   if (preparations.at(-1)?.signature!==signature) preparations.push({signature,at:performance.now(),tick:w.tick,stage:w.stage});
  }
  lastRender=undefined;
  raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
 const click = event => {
  if(armed && event.isTrusted && event.target?.closest?.('button[data-action="skip"]')) departure ??= performance.now();
 };
 document.addEventListener('click',click,true);

 return {
  arm() {armed=true;watchingArchive=false;},
  watchArchive() {watchingArchive=true;},
  footprint, states,
  report() {
   return {departure, firstHit, preparations, resources,
    windows:[...frames.entries()].map(([label,g])=>{
     const {rows,at,lastAt,firstDiscarded,lastDiscarded,...metadata}=g;
     const col=i=>rows.map(row=>row[i]).filter(value=>value!==null);
     const all=col(0), time=all.reduce((sum,ms)=>sum+ms,0);
     const above=ms=>all.filter(dt=>dt>ms).length;
     const freq=ms=>time>0?r(60000*above(ms)/time):null;
     return {label,...metadata,wallMs:r(lastAt-at),simSeconds:r((g.lastTick-g.firstTick)/60),
      playableMs:r(time), discardedBacklogMs:r((lastDiscarded-firstDiscarded)*1000),
      frameMs:toJSON(all), over50:above(50),over52:above(52),over100:above(100), over50PerMin:freq(50),over100PerMin:freq(100),
      near50:all.filter(ms=>ms>=48 && ms<=52).length, backlogMs:toJSON(col(1)),
      fixedSteps:toJSON(col(2)), draws:toJSON(col(3)), triangles:toJSON(col(4)), submitMs:toJSON(col(5))};
    })};
  },
  stop() {cancelAnimationFrame(raf);document.removeEventListener('click',click,true);},
 };
}
