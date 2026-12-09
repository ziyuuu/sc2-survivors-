/** Read-only, opt-in windows. A/B optimisation switches do not belong here. */
export const renderWorkWindows={17:[[56,65],[66,75],[76,85]],12:[[34,37],[42,45],[45,47]]};
export const continuityWindow={start:37,end:42,frames:18};
export const categories=['unit','death','effect','shared'];
const primitives=['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced'];
const positive=(value)=>Number.isFinite(value)&&value>0;

export function submission(name,args){
 const indexed=name.startsWith('drawElements'), instanced=name.endsWith('Instanced');
 const elements=args[indexed?1:2], instances=instanced?args[indexed?4:3]:1;
 const triangles=args[0]===4?Math.floor(elements/3):args[0]===5||args[0]===6?Math.max(0,elements-2):0;
 return {elements,instances,triangles:triangles*instances};
}

// Mixed batches carry one actual draw, with exact submitted instances and
// triangles attributed by original slot. The draw itself remains shared.
export function allocateSubmission(counts,slotClasses,base){
 if(!slotClasses)return {drawClass:base,parts:{[base]:counts.instances}};
 const parts={};
 for(let i=0;i<counts.instances;i++){
  const type=slotClasses[i]??'shared';parts[type]=(parts[type]??0)+1;
 }
 const names=Object.keys(parts);
 return {drawClass:names.length>1?'mixed':names[0]??base,parts};
}

export function installRenderWork(stage, externalWindows=[]){
 const g=globalThis,w=g.qaWorld,v=g.qaView,ready=g.qaReady,driver=g.qaPairDriver??g.qaDriver;
 const renderer=v.renderer,gl=renderer.getContext(),timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const windows=renderWorkWindows[stage];
 if(!windows||!driver)throw Error('Missing render QA stage or fixed-step driver');
 if(g.qaRenderWork)throw Error('Render QA already installed');
 const shots=windows.flatMap(([from,to],window)=>Array.from({length:stage===12?8:12},(_,i)=>({window,
  second:from+i*(to-from)/(stage===12?8:12),mode:['cpu','draw','split','whole'][i%4]})));
 const rows=[],normal=[],pending=[],installs=[], missing=new Set(), exclusions=[...externalWindows];
 let cursor=0, previous=null, diag=false, raf, closed=false, disjoint=0, discarded=0, busy=0, observedUntil=0;
 let renderOrdinal=0, frameOrdinal=0, continuityCount=0, activeContinuity;
 const originalRender=v.render;
 const normalRange=stage===17?[25,90]:[w.stageElapsed,w.stageElapsed+100];
 const eligible=()=>w.stage===stage&&w.phase==='battle'&&!w.endless&&!document.hidden&&!w.paused&&!w.interfacePaused&&
  !w.requiresPlayerDecision&&!w.specialStages.active&&!ready.state.kind&&!v.assetsPending&&!v.backgroundBusy&&!v.entryPreparation&&!v.modelErrors.length;
 const hook=(owner,name,wrap,restores,needed=false)=>{
  if(typeof owner?.[name]!=='function'){if(needed)missing.add(name);return;}
  const before=Object.getOwnPropertyDescriptor(owner,name), original=owner[name];owner[name]=wrap(original);
  restores.push(()=>before?Object.defineProperty(owner,name,before):Reflect.deleteProperty(owner,name));
 };
 const add=(target,key,ms)=>{const x=target[key]??={ms:0,calls:0};x.calls++;x.ms+=ms;};
 function collect(){
  if(!pending.length)return;
  if(gl.isContextLost()||gl.getParameter(timer.GPU_DISJOINT_EXT)){
   disjoint++;for(const x of pending.splice(0)){x.row.invalidGpu=true;deleteQuery(x);}return;
  }
  while(pending.length&&gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
   const x=pending.shift(),ms=gl.getQueryParameter(x.query,gl.QUERY_RESULT)/1e6;
   if(Number.isFinite(ms)&&ms>=0){const t=x.row.gpu[x.label]??={ms:0,segments:0};t.ms+=ms;t.segments++;}
   else {discarded++;x.row.invalidGpu=true;}
   deleteQuery(x);
  }
 }
 function deleteQuery({query,row}){gl.deleteQuery(query);row.pending--;}

 function capture(plan,invoke){
  const row={tick:w.tick,second:w.stageElapsed,plan,viewMs:0,submitMs:0,cpu:{},passes:{},draw:{},
   fixedSteps:driver.lastSteps,debtMs:driver.accumulator*1000,native:{draws:0,empty:0,instances:0,triangles:0},gpu:{},pending:0};
  const hooks=[], meshBatches=new WeakMap(), owners=new WeakMap();
  const continuity=plan.mode==='continuity', countDraw=continuity||plan.mode==='draw';
  const submittedSlots=new Map(), submittedEffectObjects=new Set();
  let priorEffects, changedEffects;
  let pass='shared-submit', owner, currentBatchRole, cpuParent, activeQuery=null;
  const started=performance.now();
  const count=(target,key,draws,instances,triangles)=>{
   const x=target[key]??={draws:0,instances:0,triangles:0};x.draws+=draws;x.instances+=instances;x.triangles+=triangles;
  };
  const namedBatch=key=>key.endsWith('.death')?'death':key==='psionic.time-field'?'effect':'unit';
  const originals=()=>{
   for(const [name,batch] of v.gpu){const type=namedBatch(name);
    for(const mesh of batch.allMeshes??batch.meshes??[])meshBatches.set(mesh,{batch,type,name});
   }
   for(const [name,batch] of v.batches)for(const mesh of batch.meshes??[])meshBatches.set(mesh,{type:'unit',name});
   const root=(n,type)=>{if(n)owners.set(n,type);};
   for(const [map,type] of [[v.missionDeaths,'death'],[v.hiveDeaths,'death'],[v.fortDeathViews,'death'],[v.podViews,'unit'],[v.missionViews,'unit'],[v.fortViews,'unit'],[v.expansionViews,'unit'],[v.armedFields?.views,'effect']])
    for(const x of map?.values()??[]){root(x.root??x.group??x,type);root(x.deathModel,'death');}
   for(const n of [v.effectScene,v.sourceCombatEffects?.sourceScene,v.lowDanger?.root])root(n,'effect');
   for(const n of [...(v.psionicScene?.planes??[]),...(v.psionicScene?.shells??[])])root(n,'effect');
   for(const n of [v.hiveView,...(v.fortViews?.values()??[])])root(n,'unit');

   // Keep effect ownership for auxiliary renderables attached outside the
   // combat-effect scene only where their actual adapter identifies them.
   for(const n of [v.psionicScene?.ink?.root,v.evolutionViews?.root,v.plagueViews?.root,v.equipmentDrops?.root])root(n,'effect');
  };
  const slotMaps=new Map();
  const roleOf=(key,args)=>namedBatch(key)==='death'||args[4]==='dead'||args[15]?.deathAt!==undefined?'death':namedBatch(key);
  function objectRole(object,material){
   for(let n=object;n;n=n.parent){
    const type=owners.get(n)??(n.userData?.visualRole==='effect'||n.userData?.combatEffect||n.userData?.displacement?'effect':null);
    if(type)return type;
   }
   return material?.userData?.visualRole==='effect'?'effect':'shared';
  }
  // Scope this witness to known effect drawables with directly observable
  // buffers or transform/visibility changes. Do not infer an update from use
  // of an unchanged mesh, or treat an unchanged snapshot as no simulation.
  function effectSnapshot(){
   const observed=new Map();
   v.scene?.traverse(object=>{
    if(!object.isMesh&&!object.isSprite&&!object.isPoints&&!object.isLine)return;
    if(meshBatches.has(object)||objectRole(object,object.material)!=='effect')return;
    const streams=Object.values(object.geometry?.attributes??{}).map(attr=>attr.version??attr.data?.version??0);
    const count=object.isInstancedMesh?object.count:1;
    if(count>0&&object.visible)observed.set(object,{count,key:[count,object.instanceMatrix?.version??0,...streams,
     ...object.position.toArray(),...object.quaternion.toArray(),...object.scale.toArray()].join('/')});
   });
   return observed;
  }
  function cpu(label,operation){
   if(plan.mode!=='cpu')return operation();
   const outer=cpuParent, child={nested:0}, start=performance.now();cpuParent=child;
   try{return operation();}finally{
    const ms=performance.now()-start;cpuParent=outer;if(outer)outer.nested+=ms;
    add(row.cpu,label,Math.max(0,ms-child.nested));
   }
  }
  const method=(object,name,label,required=false)=>hook(object,name,old=>function(...args){
   return cpu(typeof label==='function'?label():label,()=>old.apply(this,args));
  },hooks,required);
  function setupPreparation(){
   for(const [key,batch] of v.gpu){
    const base=namedBatch(key);
    if(plan.mode==='cpu'){
     const finalRole=()=>{const slots=slotMaps.get(batch);return slots?.some(role=>role!==base)?'shared':base;};
     for(const name of ['begin','setLod'])method(batch,name,base+'.batch.'+name);
     method(batch,'end',()=>finalRole()+'.batch.end');
     for(const surface of batch.materialSurfaces??[]){
      method(surface,'write',()=>(currentBatchRole??base)+'.material.write');
      method(surface,'flush',()=>finalRole()+'.material.flush');
     }
    }
    hook(batch,'add',old=>function(...args){
     const slot=this.count,type=roleOf(key,args),prior=currentBatchRole;
     currentBatchRole=type;
     try{return cpu(type+'.pose-instance',()=>old.apply(this,args));}finally{
      currentBatchRole=prior;
      if(this.count>slot){let slots=slotMaps.get(this);if(!slots){slots=[];slotMaps.set(this,slots);}slots[slot]=type;}
     }
    },hooks,true);
   }
   if(plan.mode!=='cpu')return;
   for(const [field,names,type] of [
    ['sourceCombatEffects',['render','renderAncientLow'],'effect'],['fx',['render'],'effect'],['nonHeroEffects',['render'],'effect'],
    ['psionicScene',['render'],'effect'],['lowDanger',['render'],'effect'],['armedFields',['update'],'effect'],
    ['doomsdayViews',['update'],'effect'],['evolutionViews',['update','begin','observe','weaponHit'],'effect'],
    ['plagueViews',['begin','finish'],'effect'],['protossEliteEffects',['render'],'effect'],['zergEliteEffects',['render'],'effect'],
    ['terranEliteEffects',['render'],'effect'],['eliteSupportEffects',['render'],'effect'],['confirmedHeroes',['render'],'effect'],
    ['protossHeroes',['render','beginFrame'],'effect'],['zergHeroes',['render'],'effect'],['distress',['update'],'effect'],
    ['armedCarriers',['update'],'shared'],['barrierMaterials',['begin','observe','finish'],'shared'],
    ['healthBars',['begin','add','end'],'shared'],['pickups',['render'],'shared'],['mapView',['updateEnvironment'],'effect']])
    for(const name of names)method(v[field],name,type+'.'+field+'.'+name);
   for(const name of ['playMissionDeath','playFortDeath','playHiveDeath'])method(v,name,'death.'+name);
   for(const x of v.podViews?.values()??[])method(x,'update','shared.pod.update');
   for(const map of [v.missionDeaths,v.hiveDeaths,v.fortDeathViews])for(const x of map?.values()??[])method(x.mixer,'setTime','death.mixer');
  }
  function gpuStop(){
   if(!activeQuery)return;
   gl.endQuery(timer.TIME_ELAPSED_EXT);pending.push(activeQuery);activeQuery=null;
  }
  function gpuStart(label){
   if(!timer||v.dynamicResolution||row.invalidGpu)return;
   if(pending.length>=96){busy++;row.invalidGpu=true;return;}
   const query=gl.createQuery();if(!query){busy++;row.invalidGpu=true;return;}
   gl.beginQuery(timer.TIME_ELAPSED_EXT,query);activeQuery={row,label,query};row.pending++;
  }
  let insideSubmit=false;
  function usePass(label,operation){
   const before=pass, start=performance.now();pass=label;
   if(plan.mode==='split'&&insideSubmit){gpuStop();gpuStart(label);}
   try{return cpu('pass.'+label,operation);}finally{
    add(row.passes,label,performance.now()-start);
    if(plan.mode==='split'&&insideSubmit){gpuStop();gpuStart(before);}
    pass=before;
   }
  }
  const passHook=(object,name,label,needed=false,enabled=()=>true)=>hook(object,name,old=>function(...args){
   return enabled()?usePass(label,()=>old.apply(this,args)):old.apply(this,args);
  },hooks,needed);
  function setupPasses(){
   passHook(v.contact,'render','contact-depth',true,()=>v.contact.enabled);
   passHook(v.contact?.quad,'render','contact-fullscreen');
   passHook(v.renderer.shadowMap,'render','directional-shadow',true,()=>v.sceneShadows.enabled&&!pass.startsWith('contact'));
   for(const [index,p] of v.heroComposer.passes.entries())passHook(p,'render',['colour','refraction-field','bloom','output'][index]??'composer-other',true);
   passHook(v.refraction?.quad,'render','refraction-fullscreen');
   hook(v,'renderScene',(old)=>function(...args){
    if(args[0]===false)return old.apply(this,args);
    if(countDraw)originals();
    if(continuity)changedEffects=[...effectSnapshot()].filter(([object,value])=>value.key!==priorEffects.get(object)?.key);
    insideSubmit=true;const at=performance.now();
    if((plan.mode==='whole'||plan.mode==='split')&&timer&&!v.dynamicResolution){
     if(gl.getQuery(timer.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){busy++;row.invalidGpu=true;}
     else gpuStart(plan.mode==='whole'?'whole':pass);
    }
    try{return old.apply(this,args);}finally{gpuStop();insideSubmit=false;row.submitMs+=performance.now()-at;}
   },hooks,true);
  }
  function setupDraws(){
   hook(renderer,'renderBufferDirect',old=>function(...args){
    const previous=owner;owner={material:args[3],object:args[4]};
    try{return old.apply(this,args);}finally{owner=previous;}
   },hooks,true);
   for(const name of primitives)hook(gl,name,old=>function(...args){
    const counts=submission(name,args);
    row.native.draws++;
    if(!positive(counts.elements)||!positive(counts.instances)){row.native.empty++;return old.apply(this,args);}
    row.native.instances+=counts.instances;row.native.triangles+=counts.triangles;
    const batch=meshBatches.get(owner?.object), full=/fullscreen|^bloom$|^output$/.test(pass);
    const base=full?'shared':batch?.type??objectRole(owner?.object,owner?.material);
    const slotClasses=batch?.batch&&slotMaps.get(batch.batch);
    if(continuity&&slotClasses)submittedSlots.set(batch.batch,Math.max(submittedSlots.get(batch.batch)??0,counts.instances));
    if(continuity&&base==='effect'&&!batch&&owner?.object)submittedEffectObjects.add(owner.object);
    const {drawClass,parts}=allocateSubmission(counts,slotClasses,base);
    const layer=full?'fullscreen':owner?.material?.transparent?'transparent':positive(owner?.material?.transmission)?'transmissive':'opaque';
    const path=row.draw[pass]??={};
    count(path,drawClass+'/'+layer,1,0,0);
    for(const [type,instances] of Object.entries(parts))count(path,type+'/'+layer,0,instances,counts.triangles/counts.instances*instances);
    if(base==='shared'&&!full&&pass==='colour'){
     const named=owner?.object?.name||owner?.material?.name||owner?.object?.type||'(unbound)';
     const unknown=row.sharedNames??={};count(unknown,named,1,counts.instances,counts.triangles);
    }
    return old.apply(this,args);
   },hooks,true);
  }
  try{
   if(continuity){originals();priorEffects=effectSnapshot();}
   if(countDraw||plan.mode==='cpu')setupPreparation();
   setupPasses();
   if(countDraw)setupDraws();
   row.setupMs=performance.now()-started;
   const at=performance.now();
   try{return invoke();}finally{row.viewMs=performance.now()-at;}
  }finally{
   gpuStop();for(const restore of hooks.reverse())restore();
   row.three={calls:v.displayedFrame.calls,triangles:v.displayedFrame.triangles};
   row.preparedSlots={};
   for(const slots of slotMaps.values())for(const type of slots)if(type)row.preparedSlots[type]=(row.preparedSlots[type]??0)+1;
   if(continuity){
    const drawnPreparedSlots={};
    for(const [batch,slots] of slotMaps)for(const type of slots.slice(0,submittedSlots.get(batch)??0))if(type)
     drawnPreparedSlots[type]=(drawnPreparedSlots[type]??0)+1;
    const effects=changedEffects??[], submitted=effects.filter(([object])=>submittedEffectObjects.has(object));
    row.continuity={renderOrdinal,drawnPreparedSlots,effectPreparedObjects:effects.length,
     effectPreparedInstances:effects.reduce((sum,[,x])=>sum+x.count,0),effectPreparedSubmittedObjects:submitted.length,
     effectPreparedSubmittedInstances:submitted.reduce((sum,[,x])=>sum+x.count,0)};
    activeContinuity=row;
   }
   row.counts={entities:w.entities.size,corpses:v.corpses.size,detail:v.combatDetail,contact:v.contact.enabled,
    directional:v.sceneShadows.enabled,refraction:v.refraction.enabled,refractionSurfaces:v.refraction.active,bloom:v.heroComposer.passes[2]?.enabled,
    ordinaryEffects:v.effectScene.visible,restrictedEffects:v.lowDanger?.root.visible};
   rows.push(row);
  }
 }

 hook(v,'render',old=>function(...args){
  renderOrdinal++;
  if(!eligible())return old.apply(this,args);
  observedUntil=w.stageElapsed;
  if(stage===12&&continuityCount<continuityWindow.frames&&w.stageElapsed>=continuityWindow.start&&w.stageElapsed<continuityWindow.end){
   continuityCount++;diag=true;
   return capture({mode:'continuity',point:continuityCount},()=>old.apply(this,args));
  }
  while(cursor<shots.length&&w.stageElapsed>=windows[shots[cursor].window][1])cursor++;
  const shot=shots[cursor];
  if(!shot||w.stageElapsed<shot.second||exclusions.some(([low,high])=>w.stageElapsed>=low&&w.stageElapsed<high))return old.apply(this,args);
  cursor++;diag=true;
  return capture(shot,()=>old.apply(this,args));
 },installs,true);
 function frame(stamp){
  frameOrdinal++;
  if(activeContinuity){
   activeContinuity.continuity.frameOrdinal=frameOrdinal;
   activeContinuity.continuity.stamp=stamp;
   activeContinuity=undefined;
  }
  const draining=pending.length>0;
  collect();
  const exclude=diag||draining||exclusions.some(([low,high])=>w.stageElapsed>=low&&w.stageElapsed<high);
  const stable=eligible()&&w.stageElapsed>=normalRange[0]&&w.stageElapsed<normalRange[1];
  if(stable&&previous?.stable&&!exclude&&!previous.exclude&&stamp>previous.stamp)normal.push({
   tick:w.tick,second:w.stageElapsed,ms:stamp-previous.stamp,debt:driver.accumulator*1000,fixedSteps:driver.lastSteps,
   draws:v.displayedFrame.calls,triangles:v.displayedFrame.triangles});
  previous={stamp,stable,exclude};diag=false;
  if(!closed)raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
 function cameraCheck(){
  if(!closed||v.combatDetail!=='full'||!eligible()||!w.terrain.definition)return {status:'normal static-camera witness unavailable'};
  const controller=v.cameraController, target=controller.target.clone(), location=target.clone(), updates=[];
  const definition=w.terrain.definition, bodies=[...w.entities.values()].filter(u=>u.hp>0);
  const px=gl.drawingBufferWidth,py=gl.drawingBufferHeight, alpha=Math.min(1,driver.accumulator/driver.dt);
  const snapshot=()=>JSON.stringify(w.captureRun(),(_key,x)=>x instanceof Map||x instanceof Set?[...x]:x);
  const referenceState=snapshot();
  const choices=[];
  for(const x of [.18,.34,.5,.66,.82])for(const z of [.18,.34,.5,.66,.82]){
   const point={x:definition.width*x-definition.origin[0],z:definition.origin[1]-definition.height*z};
   if(w.terrain.isOpen?.(point)&&Math.hypot(point.x-target.x,point.z-target.z)>18)choices.push(point);
  }
  const area=point=>{
   controller.pose(location.set(point.x,v.ground(point),point.z));
   return bodies.filter(u=>controller.visible(u,v.ground(u))).length;
  };
  let chosen, first, off, after;
  const snap=(name,point)=>{
   controller.pose(location.copy(point));
   capture({mode:'draw',cameraWitness:name},()=>originalRender.call(v,0,alpha));
   if(renderer.getRenderTarget()!==null)throw Error('Camera QA did not draw the final canvas');
   const pixels=new Uint8Array(px*py*4);gl.readPixels(0,0,px,py,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   return {row:rows.pop(),pixels};
  };
  const diff=(a,b)=>{let changed=0;for(let i=0;i<a.length;i+=4)
   if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])changed++;
   return changed;};
  try{
   const active=area(target);
   const candidates=choices.map(point=>({point,visible:area(point)})).sort((a,b)=>a.visible-b.visible);
   if(!candidates.length||candidates[0].visible>=active*.65)return {status:'no sufficiently quiet point',baselinePrismHit:active};
   chosen=candidates[0];
   hook(controller,'update',()=>()=>controller.pose(location),updates,true);
   first=snap('combat',target);
   off=snap('quiet',location.clone().set(chosen.point.x,v.ground(chosen.point),chosen.point.z));
   after=snap('restored',target);
   const restoredPixels=diff(first.pixels,after.pixels),changedPixels=diff(first.pixels,off.pixels),sameState=snapshot()===referenceState;
   return {status:!restoredPixels&&changedPixels&&sameState?'verified':'verification failed',sameState,restoredPixels,changedPixels,
    baselinePrismHit:active,quietPrismHit:chosen.visible,quietPoint:chosen.point,display:[first.row,off.row,after.row]};
  }finally{
   for(const restore of updates.reverse())restore();
   controller.pose(target);v.sceneShadows.update(v.camera,w.terrain);
  }
 }
 g.qaRenderWork={cameraCheck,async finish(){
  closed=true;cancelAnimationFrame(raf);for(const restore of installs.reverse())restore();
  const until=performance.now()+3500;
  while(pending.length&&performance.now()<until){collect();if(pending.length)await new Promise(resolve=>setTimeout(resolve,30));}
  const outstanding=pending.length;
  for(const x of pending.splice(0)){x.row.invalidGpu=true;deleteQuery(x);}
  return {stage,windows,externalWindows,observedUntil,rows,normal,missing:[...missing],timer:!!timer,disjoint,discarded,busy,outstanding};
 }};
}
