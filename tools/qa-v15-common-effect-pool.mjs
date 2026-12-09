import path from 'node:path';
import {writeFile} from 'node:fs/promises';

// Install after checkpoint restore. Each sample covers one playable presentation.
export function observeEffectPools({stage,mode}) {
  const {qaView:view,qaReady:ready,qaWorld:world} = window;
  const player = view.sourceCombatEffects.player;
  const renderer = view.renderer, gl = renderer.getContext(), undo = [];
  const frames = [], boundTextures = new Map(), skeletons = new WeakMap(), nativeOwners=new WeakMap();
  let frame, previous, activeUnit = gl.getParameter(gl.ACTIVE_TEXTURE);
  function wrap(obj, name, call) {
    const own = Object.getOwnPropertyDescriptor(obj,name), original = obj[name];
    if (typeof original !== 'function') throw Error('Missing hook '+name);
    obj[name] = function(...args) { return call(original,this,args); };
    undo.push(() => own ? Object.defineProperty(obj,name,own) : delete obj[name]);
  }
  const count = (bag,key) => { bag[key]=(bag[key]??0)+1; };
  const playing = () => !document.hidden && !ready.state.kind && world.stage === stage &&
    world.phase === 'battle' && !world.paused && !world.interfacePaused && !world.requiresPlayerDecision &&
    !world.specialStages.active && !view.assetsPending && !view.entryPreparation;
  const measured = () => playing() && (stage !== 17 || world.stageElapsed >= 25 && world.stageElapsed <= 90);
  const byInstance = new WeakMap();
  for (const [key,pool] of player.meshPools) for (const instance of pool) byInstance.set(instance,key);
  wrap(player,'makeMesh',(fn,self,args) => {
    const instance = fn.apply(self,args), key=args[0].definition.id+(args[1]?':displacement':'');
    byInstance.set(instance,key);
    if (frame) count(frame.created,key);
    return instance;
  });
  wrap(player,'releaseMesh',(fn,self,args) => {
    if (frame) {
      const key=byInstance.get(args[0])??'unknown';
      count(frame.retired,key);
      visitTextures(args[0],key,(handle,owner)=>nativeOwners.set(handle,owner));
    }
    return fn.apply(self,args);
  });
  wrap(gl,'activeTexture',(fn,self,args) => { activeUnit=args[0];return fn.apply(self,args); });
  wrap(gl,'bindTexture',(fn,self,args) => {
    if (args[0]===gl.TEXTURE_2D) boundTextures.set(activeUnit,args[1]);
    return fn.apply(self,args);
  });
  wrap(gl,'texStorage2D',(fn,self,args) => {
    if (frame && args[0]===gl.TEXTURE_2D)
      frame.alloc.push({handle:boundTextures.get(activeUnit),shape:args[2]+'/'+args[3]+'x'+args[4],owner:null});
    return fn.apply(self,args);
  });
  wrap(gl,'createTexture',(fn,self,args)=>{
    const result=fn.apply(self,args);
    if(frame && result) frame.nativeCreated++;
    return result;
  });
  wrap(gl,'deleteTexture',(fn,self,args)=>{
    if(frame && args[0]) count(frame.nativeRetired,nativeOwners.get(args[0])??'unattributed');
    return fn.apply(self,args);
  });
  function visitTextures(instance,key,visit) {
    function inspect(texture,suffix) {
      if(!texture || !renderer.properties.has(texture))return;
      const handle=renderer.properties.get(texture).__webglTexture;
      if(handle) visit(handle,key+suffix);
    }
    for (const surface of instance.surfaces) inspect(surface.texture,'/material');
    let bones=skeletons.get(instance);
    if (!bones) {
      bones=new Set();
      instance.root.traverse(node=>{if(node.isSkinnedMesh) bones.add(node.skeleton);});
      skeletons.set(instance,bones);
    }
    for (const skeleton of bones) inspect(skeleton.boneTexture,'/bones');
  }
  function identify(list) {
    const waiting = new Map(list.filter(a=>a.handle).map(a=>[a.handle,a]));
    function match(handle,key) {
      const entry=waiting.get(handle);
      if (entry) { entry.owner=key;nativeOwners.set(handle,key);waiting.delete(handle); }
    }
    for (const [key,pool] of player.meshPools) {
      if (!waiting.size) break;
      for (const instance of pool) visitTextures(instance,key,match);
    }
    for (const a of list) delete a.handle;
  }
  wrap(view,'render',(fn,self,args) => {
    if (!measured()) {previous=null;return fn.apply(self,args);}
    const at=document.timeline.currentTime, started=performance.now();
    if (!Number.isFinite(at)) throw Error('Document frame clock unavailable');
    if (previous && at>previous.at) previous.nextMs=at-previous.at;
    else if (previous) return fn.apply(self,args);
    frame={at,tick:world.tick,seconds:world.stageElapsed,created:{},retired:{},alloc:[],
      nativeCreated:0,nativeRetired:{}};
    try { return fn.apply(self,args); }
    finally {
      const after=performance.now();
      frame.viewMs=after-started;frame.draws=self.displayedFrame.calls;frame.triangles=self.displayedFrame.triangles;
      if (frame.alloc.length) identify(frame.alloc);
      frame.observeAfterMs=performance.now()-after;
      frames.push(frame);previous=frame;frame=null;
    }
  });
  window.qaFinishEffectPools=()=>{
    for (const restore of undo.reverse()) restore();
    boundTextures.clear();
    return {stage,mode,frames};
  };
}

export async function attachEffectPoolStudy(page,stage) {
  const mode=process.env.SC2_QA_EFFECT_POOL;
  if (!mode) return null;
  if (mode!=='observe') throw Error('Unknown effect pool probe');
  await page.evaluate(observeEffectPools,{stage,mode});
  return async out=>{
    const study=await page.evaluate(()=>window.qaFinishEffectPools());
    const summary=summarizeEffectPools(study);
    await writeFile(path.join(out,'effect-pool.json'),JSON.stringify({summary,...study}));
    console.log(JSON.stringify({effectPool:summary}));
  };
}

export function summarizeEffectPools({frames,stage,mode}) {
  const measured=frames.filter(f=>f.nextMs>0), shapes={}, owners={}, created={}, retired={}, nativeRetired={};
  for (const f of frames) {
    for (const a of f.alloc) {
      shapes[a.shape]=(shapes[a.shape]??0)+1;
      const key=a.owner??'unattributed';owners[key]=(owners[key]??0)+1;
    }
    for (const [key,n] of Object.entries(f.created)) created[key]=(created[key]??0)+n;
    for (const [key,n] of Object.entries(f.retired)) retired[key]=(retired[key]??0)+n;
    for (const [key,n] of Object.entries(f.nativeRetired)) nativeRetired[key]=(nativeRetired[key]??0)+n;
  }
  const quantile=(rows,key,q)=>{
    const data=rows.map(f=>f[key]).sort((a,b)=>a-b);
    return data[Math.ceil(q*data.length)-1]??null;
  };
  // A service-side stall may present on the following interval. Treat only
  // neighbouring samples of a continuous playable window as associated.
  const near=measured.filter((f,i)=>[measured[i-1],f,measured[i+1]].some(n=>n && (n.alloc.length || n.nativeCreated || Object.keys(n.nativeRetired).length) &&
    (n===f||Math.abs(n.at-f.at-f.nextMs)<.2||Math.abs(f.at-n.at-n.nextMs)<.2)));
  const brief=rows=>({n:rows.length,p95:quantile(rows,'nextMs',.95),p99:quantile(rows,'nextMs',.99),
    longest:quantile(rows,'nextMs',1),over52:rows.filter(f=>f.nextMs>52).length,over100:rows.filter(f=>f.nextMs>100).length,
    drawsP50:quantile(rows,'draws',.5),trianglesP50:quantile(rows,'triangles',.5)});
  return {stage,mode,window:brief(measured),nearAllocation:brief(near),tick:[measured[0]?.tick,measured.at(-1)?.tick],
    shapes,owners,created,retired,nativeCreated:frames.reduce((n,f)=>n+f.nativeCreated,0),nativeRetired,
    observerAfterMs:frames.reduce((n,f)=>n+f.observeAfterMs,0)};
}
