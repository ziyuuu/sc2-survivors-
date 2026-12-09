export function observeRouteReuse(world,start,end) {
  const terrain=world.terrain, walkLine=terrain.walkLine, own=Object.hasOwn(terrain,'walkLine');
  const seen=new Map();
  let lastTick, previousKey, calls=0, duplicates=0, consecutive=0, duplicateMs=0, totalMs=0, differing=0;
  const numberKey=n=>Object.is(n,-0)?'-0':String(n);
  terrain.walkLine=function(a,b,r) {
    if(world.tick<start || world.tick>=end || this!==terrain) return walkLine.call(this,a,b,r);
    if(lastTick!==world.tick){seen.clear();previousKey=undefined;lastTick=world.tick;}
    const key=[a.x,a.z,b.x,b.z,r].map(numberKey).join('/');
    const from=performance.now(),result=walkLine.call(this,a,b,r),ms=performance.now()-from;
    calls++;totalMs+=ms;
    if(seen.has(key)){
      duplicates++;duplicateMs+=ms;
      if(result!==seen.get(key))differing++;
      if(key===previousKey)consecutive++;
    }else seen.set(key,result);
    previousKey=key;
    return result;
  };
  return ()=>{
    if(own)terrain.walkLine=walkLine;else delete terrain.walkLine;
    return {start,end,calls,duplicates,consecutive,duplicateMs,totalMs,differing};
  };
}

export function sampleUnitLogic(world) {
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const originalStep=world.step, hadStep=own(world,'step');
  const teams={}, rows=[];
  world.step=function(...args) {
    if(this.stage!==17 || this.phase!=='battle' || this.paused || this.tick%13!==7) return originalStep.apply(this,args);
    const originalUnit=this.updateUnit, hadUnit=own(this,'updateUnit'), beforeTick=this.tick;
    const totals={};
    this.updateUnit=function(unit,...rest) {
      const team=unit.team, from=performance.now();
      try {return originalUnit.call(this,unit,...rest);}
      finally {
        const ms=performance.now()-from;
        const row=totals[team]??={calls:0,ms:0};
        row.calls++;row.ms+=ms;
      }
    };
    const start=performance.now();
    try {return originalStep.apply(this,args);}
    finally {
      const ms=performance.now()-start;
      if(hadUnit)this.updateUnit=originalUnit;else delete this.updateUnit;
      if(this.tick!==beforeTick) {
        rows.push(ms);
        for(const [key,value] of Object.entries(totals)) {
          const row=teams[key]??={calls:0,ms:0};
          row.calls+=value.calls;row.ms+=value.ms;
        }
      }
    }
  };
  return ()=>{
    if(hadStep)world.step=originalStep;else delete world.step;
    return {stride:13,sampledSteps:rows.length,wholeStepMs:rows.reduce((a,b)=>a+b,0),teams};
  };
}

// Resolve method locations ahead of a short profile so CDP setup stays outside
// the requested battle window. The same minified name can label several methods.
export async function prepareCombatCpuProfile(page, {sampleUnits=false, additionalMethods={}, focus=[]}={}) {
  const cdp=await page.context().newCDPSession(page);
  const group='sustained-combat-cpu';
  const keys=new Map();
  const methods={
    simulation:'qaWorld.constructor.prototype.step',presentation:'qaView.constructor.prototype.render',
    submit:'qaView.constructor.prototype.renderScene',
    addUnit:'[...qaView.gpu.values()][0]?.constructor.prototype.add',
    materialWrite:'[...qaView.gpu.values()].find(b=>b.materialSurfaces.length)?.materialSurfaces[0].constructor.prototype.write',
    healthBars:'qaView.healthBars?.constructor.prototype.update',
    labels:'qaView.friendlyLabels?.constructor.prototype.update',
    unitLogic:'qaWorld.constructor.prototype.updateUnit',
    nativeUnitLogic:'qaWorld.constructor.prototype.updateUnitNative',
    contacts:'qaWorld.contacts?.constructor.prototype.resolve',
    targetFilter:'qaWorld.constructor.prototype.targetAllowed',
    sourceEffects:'qaView.sourceCombatEffects?.constructor.prototype.update',
    march:'qaWorld.constructor.prototype.walkUnit',
    walkLine:'qaWorld.terrain?.constructor.prototype.walkLine',
    canOccupy:'qaWorld.terrain?.constructor.prototype.canOccupy',
    neighbours:'qaWorld.hash?.constructor.prototype.queryCells',
    ...additionalMethods,
  };
  const signature=f=>[f.scriptId,f.lineNumber,f.columnNumber].join('/');
  let started=false, installed=false, closed=false;
  async function dispose() {
    if(closed)return;
    closed=true;
    if(installed)await page.evaluate(()=>{window.qaStopSustainedUnits?.();delete window.qaStopSustainedUnits;}).catch(()=>{});
    if(started)await cdp.send('Profiler.disable').catch(()=>{});
    await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group}).catch(()=>{});
    await cdp.detach();
  }
  try {
    for (const [label,expression] of Object.entries(methods)) {
      const {result}=await cdp.send('Runtime.evaluate',{expression,objectGroup:group});
      if(result.type!=='function') continue;
      const {internalProperties}=await cdp.send('Runtime.getProperties',{objectId:result.objectId,ownProperties:true});
      const location=internalProperties?.find(x=>x.name==='[[FunctionLocation]]')?.value?.value;
      if(location?.scriptId) keys.set(signature(location),label);
    }
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval',{interval:2000});
  } catch(error) {
    await dispose();throw error;
  }
  async function start() {
    if(started||closed)throw Error('The combat CPU sampler is not ready to start');
    try {
      if(sampleUnits){
        await page.evaluate(source=>{
          const install=new Function('return ('+source+')')();
          window.qaStopSustainedUnits=install(window.qaWorld);
        },sampleUnitLogic.toString());
        installed=true;
      }
      await cdp.send('Profiler.start');
      started=true;
    } catch(error){await dispose();throw error;}
  }
  async function stop() {
    if(!started||closed)throw Error('The combat CPU sampler is not running');
    try {
      const {profile}=await cdp.send('Profiler.stop');
      const parents=new Map(), nodes=new Map(profile.nodes.map(n=>[n.id,n]));
      for(const n of profile.nodes) for(const child of n.children??[]) parents.set(child,n.id);
      const buckets={},inclusive={},leaves={},simulationLeaves={};
      const focused=Object.fromEntries(focus.map(label=>[label,{samples:0,paths:new Map()}]));
      const add=(object,key,us)=>{object[key]=(object[key]??0)+us;};
      const describe=frame=>({label:keys.get(signature(frame)),name:frame.functionName||'(anonymous)',
        packed:frame.url?.startsWith('blob:')===true,line:frame.lineNumber,column:frame.columnNumber});
      // timeDeltas[0] has no preceding sample. Charge subsequent intervals
      // to their preceding sample and leave the final unsampled tail out.
      for(let i=0;i+1<profile.samples.length;i++) {
        const leaf=nodes.get(profile.samples[i]),us=profile.timeDeltas[i+1],labels=new Set();
        if(!leaf||!Number.isFinite(us))continue;
        const chain=[];
        for(let n=leaf;n;n=nodes.get(parents.get(n.id))){
          const label=keys.get(signature(n.callFrame));
          if(label) labels.add(label);
          if(focus.length)chain.push(n.callFrame);
        }
        for(const label of labels)add(inclusive,label,us);
        for(const label of focus){
          if(!labels.has(label))continue;
          const ix=chain.findIndex(frame=>keys.get(signature(frame))===label);
          const frames=chain.slice(Math.max(0,ix-8),ix+8).reverse().map(describe);
          const key=JSON.stringify(frames), summary=focused[label];
          const row=summary.paths.get(key)??{frames,samples:0,us:0};
          summary.samples++;
          row.samples++;
          row.us+=us;
          summary.paths.set(key,row);
        }
        const name=leaf.callFrame.functionName||'(anonymous)';
        const bucket=labels.has('submit')?'sceneSubmission':labels.has('presentation')?'presentationOutsideSubmission':
          labels.has('simulation')?'fixedSimulation':name==='(idle)'?'idle':'other';
        add(buckets,bucket,us);
        if(bucket==='presentationOutsideSubmission')add(leaves,name,us);
        if(bucket==='fixedSimulation')add(simulationLeaves,name,us);
      }
      const top=values=>Object.fromEntries(Object.entries(values).sort((a,b)=>b[1]-a[1]).slice(0,12));
      const unitLogic=installed?await page.evaluate(()=>{const result=window.qaStopSustainedUnits();delete window.qaStopSustainedUnits;return result;}):undefined;
      installed=false;
      const stacks=Object.fromEntries(Object.entries(focused).map(([label,{samples,paths}])=>[label,{samples,
        paths:[...paths.values()].sort((a,b)=>b.us-a.us).slice(0,10)}]));
      return {samples:profile.samples.length,intervalUs:2000,matched:[...keys.values()],bucketsUs:buckets,inclusiveUs:inclusive,unitLogic,
        presentationLeavesUs:top(leaves),simulationLeavesUs:top(simulationLeaves),...(focus.length?{stacks}:null)};
    } finally {await dispose();}
  }
  return {start,stop,dispose};
}

// Original Stage 17 entry, including its every-thirteenth-step unit sample.
export async function startCombatCpuProfile(page) {
  const sampler=await prepareCombatCpuProfile(page,{sampleUnits:true});
  await sampler.start();
  return sampler.stop;
}
