// Diagnostic only. Split a few ordinary display submissions into ordered
// command batches without a readback or a wait for GPU completion.
export function observePassFlush({stage,ranges,signalWindows=false,detail=false}) {
  const {qaWorld:world,qaView:view}=window, renderer=view.renderer, gl=renderer.getContext();
  const passes=view.heroComposer.passes;
  if(passes.length!==4||passes[1]!==view.refraction)throw Error('Unexpected presentation pipeline');
  const undo=[],segments=[];
  let current=null,serial=0,windowIndex=0,tracing=false;
  function signal(edge){
    window.qaLateGpuTraceBoundary({index:windowIndex,edge,tick:world.tick,at:performance.now()}).catch(()=>{});
  }
  function wrap(obj,key,call) {
    const original=obj[key],own=Object.getOwnPropertyDescriptor(obj,key);
    if(typeof original!=='function')throw Error('Missing pass '+key);
    obj[key]=function(...args){return call(original,this,args);};
    undo.push(()=>own?Object.defineProperty(obj,key,own):delete obj[key]);
  }
  function start(label) {
    const id=++serial, info=renderer.info.render;
    current={id,tick:world.tick,label,fromCalls:info.calls,fromTriangles:info.triangles};
    performance.mark('sc2-pass-split:'+id+':start');
  }
  function end() {
    const {id,tick,label,fromCalls,fromTriangles}=current, info=renderer.info.render;
    const calls=Math.max(0,info.calls-fromCalls),triangles=Math.max(0,info.triangles-fromTriangles);
    performance.mark('sc2-pass-split:'+id+':flush');
    gl.flush();
    performance.mark('sc2-pass-split:'+id+':end');
    segments.push({id,tick,label,calls,triangles,...(current.members?{members:current.members}:{})});
    current=null;
  }
  function track(obj,key,label) {
    wrap(obj,key,(fn,self,args)=>{
      if(!current)return fn.apply(self,args);
      const parent=current.label;
      end();start(label);
      try{return fn.apply(self,args);}
      finally{end();start(parent);}
    });
  }
  wrap(view,'renderScene',(fn,self,args)=>{
    if(signalWindows && args[0]!==false && !current && world.stage===stage && world.phase==='battle' && !world.paused){
      while(windowIndex<ranges.length && world.tick>ranges[windowIndex][1]){
        if(tracing)signal('end');
        tracing=false;windowIndex++;
      }
      if(!tracing&&windowIndex<ranges.length&&world.tick>=ranges[windowIndex][0]){signal('start');tracing=true;}
    }
    if(args[0]===false || current || world.stage!==stage || world.phase!=='battle' || world.paused ||
      !ranges.some(([lo,hi])=>world.tick>=lo&&world.tick<=hi))return fn.apply(self,args);
    start('scene');
    try{return fn.apply(self,args);}finally{end();}
  });
  track(view.contact,'render','contact');
  ['color','refraction','bloom','output'].forEach((name,i)=>track(passes[i],'render',name));
  track(renderer.shadowMap,'render','shadow');
  if(detail) {
    const families=new WeakMap();
    const remember=()=>{for(const [family,batch] of view.gpu)for(const obj of batch.meshes)families.set(obj,family);};
    let insideDepth=false,lastRefresh=null;
    wrap(renderer,'render',(fn,self,args)=>{
      if(current?.label!=='contact'||renderer.getRenderTarget()!==view.contact.depthTarget)return fn.apply(self,args);
      if(lastRefresh!==world.tick){remember();lastRefresh=world.tick;}
      end();start('contact-depth/setup');insideDepth=true;
      try{return fn.apply(self,args);}
      finally{insideDepth=false;end();start('contact');}
    });
    wrap(renderer,'renderBufferDirect',(fn,self,args)=>{
      if(!insideDepth||!current?.label.startsWith('contact-depth/'))return fn.apply(self,args);
      const [, ,geometry,material,object,group]=args;
      const category=families.get(object)??(geometry.getAttribute('unitPose')?'posed-other':
        object.isInstancedMesh?'instanced-scenery':'other-scene');
      const label='contact-depth/'+category;
      if(current.label!==label){end();start(label);}
      current.members??=[];
      current.members.push({object:object.name,geometry:geometry.name,geometryId:geometry.id,material:material.name,
        instances:object.isInstancedMesh?object.count:1,indices:geometry.index?.count,group:group?.count});
      return fn.apply(self,args);
    });
    track(view.contact.quad,'render','contact-shade');
  }
  window.qaEndPassFlush=()=>{
    for(const reset of undo.reverse())reset();
    return segments;
  };
}
