/** Attach only at the stage-14 departure or before an explicit archive import. */
export function installStage15TransitionProbe(trace, heavy=[]) {
 const {qaWorld:w,qaView:v,qaReady:ready,qaStage15Session:session}=window;
 const undo=[], spans=[], readiness=[], frames=[], events=[], firstUse=new Map();
 const effectObjects=new WeakMap(), sourceRoot=v.sourceCombatEffects?.sourceScene;
 let clickAt, importAt, confirmAt, firstStage, firstStep, firstShot, firstHit, firstDraw, firstHeavy, frameEffect;
 let frameHeavy=[], hasNativeDraw=false;
 let serial=w.visualSerial, previousFrame, deadline, raf;
 const active=()=>firstStage===undefined&&(clickAt!==undefined||importAt!==undefined);
 const live=()=>clickAt!==undefined&&w.stage===15&&w.phase==='battle'&&!w.paused&&!w.interfacePaused&&
  !w.requiresPlayerDecision&&!w.specialStages.active&&!ready.state.kind&&!v.assetsPending&&!document.hidden;
 const round=t=>Math.round(t*1000)/1000;
 const point=()=>({at:performance.now(),tick:w.tick,stageSeconds:w.stageElapsed});
 const relative=(value,origin)=>Number.isFinite(value)&&Number.isFinite(origin)?round(value-origin):null;
 const span=(name,key,call)=>{
  if(!trace||!active())return call();
  const sample={name,key,from:performance.now(),to:undefined,kind:ready.state.kind,phase:ready.state.phase};
  spans.push(sample);
  const end=()=>{sample.to=performance.now();};
  try {
   const result=call();
   if(result&&typeof result.then==='function')result.then(end,end);else end();
   return result;
  }catch(error){end();throw error;}
 };
 function wrap(object,key,handler) {
  if(typeof object?.[key]!=='function')return false;
  const original=object[key],own=Object.getOwnPropertyDescriptor(object,key);
  Object.defineProperty(object,key,{configurable:true,writable:true,value:function(...args){
   return handler.call(this,original,args);
  }});
  undo.push(()=>own?Object.defineProperty(object,key,own):Reflect.deleteProperty(object,key));
  return true;
 }
 const hooks=[];
 function observe(object,method,label=method,key) {
  if(wrap(object,method,function(fn,args){return span(label,key?.(args),()=>fn.apply(this,args));}))hooks.push(label);
 }
 function stablePhase() {
  const {kind,phase,label,done,total,error}=ready.state;
  const group=label?.startsWith('准备实战模型')?'准备实战模型':phase==='audio'&&label!=='准备音效'?'音频工作项':label;
  const last=readiness.at(-1);
  if(!last||last.kind!==kind||last.phase!==phase||last.label!==group){
   readiness.push({at:performance.now(),stage:w.stage,tick:w.tick,kind,phase,label:group,firstLabel:label,done,total,error});
  }
 }
 wrap(ready,'update',function(fn,args){const result=fn.apply(this,args);if(active())stablePhase();return result;});
 if(trace){
  observe(v,'commonTask','commonTask',args=>String(args[0]));
  observe(session,'saveBeforeAdvance','saveBeforeAdvance');
  observe(session,'commitLoad','commitLoad');
  observe(w,'restoreRun','restoreRun',args=>args[1]?'validate-only':'install');
  observe(w,'finishIntermission','finishIntermission');
  wrap(v,'stagePreparationJobs',function(fn,args){
   const jobs=fn.apply(this,args);
   if(!active())return jobs;
   return jobs.map(job=>({...job,run:function(...items){return span('stageJob',job.key,()=>job.run(...items));}}));
  });
 }
 function snapshot(){
  const data=window.__SC2_REPORT__(), a=data.embeddedAssets;
  return {...point(), tracked:data.resourceMemory, embedded:a?Object.fromEntries(
   ['downloadBytes','cachedBytes','files','cacheHits','cacheMisses','warning','release'].map(k=>[k,a[k]])):null,
   models:v.gpu.size,retained:v.retainedRequired.size,geometry:v.renderer.info.memory.geometries,
   textures:v.renderer.info.memory.textures,programs:v.renderer.info.programs.length,pcmBytes:data.audio.pcmBytes,
   graphics:data.graphics,detail:data.combatDetail,resolution:data.resolution,errors:data.errors};
 }
 const track=(object,name)=>{if(object)effectObjects.set(object,name);};
 function findKnownEffects(){
  for(const [name,batch] of v.fx.batches)track(batch.mesh,name);
  for(const [name,objects] of v.fx.projectiles.batches)for(const object of objects)track(object,'projectile:'+name);
  for(const key of ['missiles','needles'])for(const object of v.nonHeroEffects?.[key]??[])track(object,'ordinary:'+key);
  track(v.nonHeroEffects?.flameFans,'ordinary:flameFans');
 }
 function classify(object){
  const named=effectObjects.get(object);if(named)return named;
  if(sourceRoot)for(let p=object.parent;p;p=p.parent)if(p===sourceRoot)return 'native-source';
  return null;
 }
 const combatKinds=new Set(['attack','projectile-impact','skill-launch','skill-impact','weapon-area','strategic-impact',
  'bile-impact','storm-start','enemy-special-impact','bio-response','support-flight','support-impact']);
 const pack=e=>({kind:e.kind,serial:e.serial,unit:e.unitType,source:e.hitSourceId??e.entityId,
  target:e.targetId??(e.kind==='hit'?e.entityId:null),simTime:e.time});
 wrap(w,'step',function(fn,args){
  const before=w.tick,result=fn.apply(this,args);
  if(!live()||w.tick===before||w.stageElapsed>12)return result;
  firstStep??=point();
  for(const e of w.visualEvents) {
   if(e.serial<=serial)continue;
   if(events.length<160&&(combatKinds.has(e.kind)||e.kind==='hit'))events.push({...point(),...pack(e)});
   if(!firstShot&&e.kind==='attack'&&(e.sourceTeam==='player'||w.entities.get(e.entityId)?.team==='player'))
    firstShot={...point(),...pack(e)};
   if(!firstHit&&e.kind==='hit'&&e.hitSourceId!==undefined&&w.entities.get(e.hitSourceId)?.team==='player')
    firstHit={...point(),...pack(e)};
  }
  serial=w.visualSerial;
  return result;
 });
 wrap(v.renderer,'renderBufferDirect',function(fn,args){
  if(live()&&(!firstDraw&&w.stageElapsed<=12&&events.some(e=>combatKinds.has(e.kind))||frameHeavy.length>0&&!hasNativeDraw)) {
   const object=args[4], name=object&&classify(object);
   if(name&&(!object.isInstancedMesh||object.count>0)){
    const before=v.renderer.info.render.calls;
    const value=fn.apply(this,args);
    if(v.renderer.info.render.calls>before){
     frameEffect??={type:name,object:object.name||null,instances:object.count??null};
     if(name==='native-source')hasNativeDraw=true;
    }
    return value;
   }
  }
  return fn.apply(this,args);
 });
 wrap(v,'renderScene',function(fn,args){
  if(args[0]===false||!live()||w.stageElapsed>42||w.stageElapsed>12&&firstHeavy)return fn.apply(this,args);
  const firstStart=firstStage?null:point();
  if(firstStart)findKnownEffects();
  frameEffect=undefined;
  hasNativeDraw=false;
  const player=v.sourceCombatEffects?.player;
  frameHeavy=firstHeavy?[]:heavy.flatMap(model=>{
   const c=player?.modelCounts.get(model);
   return c&&(c.meshes||c.particles||c.ribbons||c.projections)?[[model,{...c}]]:[];
  });
  const result=fn.apply(this,args);
  if(firstStart)firstStage={...point(),submissionStartedAt:firstStart.at};
  if(frameHeavy.length&&hasNativeDraw)firstHeavy={...point(),models:frameHeavy};
  if(frameEffect&&!firstDraw&&w.stageElapsed<=12){
   const counts=[...(player?.modelCounts??[])].filter(([,c])=>c.meshes||c.particles||c.ribbons||c.projections);
   const requests=[...(player?.requests??[])].slice(0,60);
   const linkedEvent=events.find(e=>requests.some(k=>k.startsWith('event:'+e.serial+':')||k==='bio:'+e.serial||k==='six:'+e.serial));
   firstDraw={...point(),...frameEffect,models:counts.slice(0,12),linkedEvent:linkedEvent??null,requests};
  }
  for(const [key,c] of player?.modelCounts??[]){
   if(!firstUse.has(key)&&(c.meshes||c.particles||c.ribbons||c.projections))firstUse.set(key,point());
  }
  return result;
 });
 function frame(stamp){
  if(live()&&w.stageElapsed<=12){
   if(previousFrame!==undefined)frames.push(stamp-previousFrame);
   previousFrame=stamp;
  }else previousFrame=undefined;
  raf=requestAnimationFrame(frame);
 }
 function click(event){
  if(!event.isTrusted)return;
  const action=event.target?.closest?.('button[data-action]')?.dataset.action;
  if(action==='skip'&&w.stage===14&&w.phase==='reward'&&w.rewardRound==='random'&&clickAt===undefined){
   serial=w.visualSerial;clickAt=performance.now();stablePhase();
  }else if(action==='flow-continue'&&ready.state.kind==='load'&&ready.state.phase==='ready')confirmAt=performance.now();
 }
 document.addEventListener('click',click,true);
 raf=requestAnimationFrame(frame);
 function phaseRows(origin,end){
  if(origin===undefined||end===undefined)return [];
  return readiness.filter(s=>s.at>=origin&&s.at<=end).map((s,i,all)=>({...s,startMs:relative(s.at,origin),
   exclusiveWallMs:round((all[i+1]?.at??end)-s.at)}));
 }
 function occupancy(origin,end,selected){
  if(origin===undefined||end===undefined)return {};
  const edges=[[origin,null,0],[end,null,0]];
  for(const {name,from,to} of spans){
   if(!selected.has(name)||!Number.isFinite(to)||to<=origin||from>=end)continue;
   edges.push([Math.max(from,origin),name,1],[Math.min(to,end),name,-1]);
  }
  const totals={},state=new Map();
  edges.sort((a,b)=>a[0]-b[0]);
  let before=origin;
  for(const [at,name,change] of edges){
   if(at>before){const key=[...state].filter(([,n])=>n>0).map(([type])=>type).sort().join('+')||'uncovered';
    totals[key]=(totals[key]??0)+at-before;before=at;}
   if(name)state.set(name,(state.get(name)??0)+change);
  }
  return Object.fromEntries(Object.entries(totals).map(([key,ms])=>[key,round(ms)]));
 }
 const major=new Set(['saveBeforeAdvance','commitLoad','finishIntermission','restoreRun']);
 return {
  snapshot,
  hasHeavy:()=>Boolean(firstHeavy),
  beginImport(){importAt=performance.now();stablePhase();},
  finishImport(){deadline=performance.now();},
  report(){
   const end=firstStage?.at;
   const tally=(record,origin=clickAt)=>record?{...record,afterMs:relative(record.at,origin)}:null;
   const sorted=frames.slice().sort((a,b)=>a-b),pct=p=>sorted.length?round(sorted[Math.ceil(p*sorted.length)-1]):null;
   return {trace,hooks,clickAt,importAt,confirmAt,
    readyAt:relative(readiness.find(s=>s.kind==='reinforcement'&&s.phase==='ready')?.at,clickAt),
    firstStage:tally(firstStage),firstStep:tally(firstStep),firstShot:tally(firstShot),firstHit:tally(firstHit),firstDraw:tally(firstDraw),
    firstHeavy:tally(firstHeavy),heavyObservedThrough:w.stage===15?round(Math.min(w.stageElapsed,42)):null,
    prep:phaseRows(clickAt,end),archiveImport:phaseRows(importAt,deadline),
    occupancy:occupancy(clickAt,end,major),archiveOccupancy:occupancy(importAt,deadline,major),
    spans,sharedKeys:[...new Set(spans.filter(s=>s.key!==undefined).map(s=>s.name+':'+s.key))],
    firstUse:[...firstUse].map(([model,p])=>({model,...tally(p)})),events,
    frames:{n:frames.length,p95:pct(.95),p99:pct(.99),max:sorted.length?round(sorted.at(-1)):null,
     over50:frames.filter(n=>n>50).length,over100:frames.filter(n=>n>100).length}};
  },
  stop(){cancelAnimationFrame(raf);document.removeEventListener('click',click,true);for(const fn of undo.reverse())fn();}
 };
}
