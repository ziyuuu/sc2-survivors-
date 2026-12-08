/** Single-factor QA trial on the published renderer. Leave the existing writers,
 * materials, matrices, active slots, and draw order intact in both arms. */
export function installSharedStreamTrial(view, world, mode) {
  const streams=['unitPose','unitBlend','unitAimTier','unitApparition'];
  const originals=new Map(), gl=view.renderer.getContext();
  const frameSamples=[];
  let tableCount=0, byteChecks=0, nextSample=26, switchCount=0;

  function setLayout(shared) {
    for (const parts of originals.values()) for (const part of parts)
      part.geometry.setAttribute(part.name,shared ? part.first : part.own);
  }
  function register() {
    const live=new Set(view.gpu.values());
    for (const [batch,parts] of originals) if(!live.has(batch)) {
      if(mode==='shared')for(const part of parts)part.geometry.setAttribute(part.name,part.own);
      originals.delete(batch);
    }
    for (const batch of live) {
      if (originals.has(batch) || batch.meshes.length<2) continue;
      const parts=[];
      for (const mesh of batch.meshes.slice(1)) for (const name of streams) {
        const first=batch.meshes[0].geometry.getAttribute(name), own=mesh.geometry.getAttribute(name);
        if (!first || !own || first===own) continue;
        if (first.itemSize!==own.itemSize || first.count!==own.count) throw Error('Incompatible instance stream '+name);
        parts.push({name,geometry:mesh.geometry,first,own});
        if(mode==='shared') mesh.geometry.setAttribute(name,first);
      }
      originals.set(batch,parts);
      tableCount+=parts.length;
    }
  }
  function verifyActive() {
    for(const [batch,parts] of originals) for (const {name,first,own} of parts) {
      if (!batch.count) continue;
      const size=batch.count*first.itemSize*first.array.BYTES_PER_ELEMENT;
      const a=new Uint8Array(first.array.buffer,first.array.byteOffset,size);
      const b=new Uint8Array(own.array.buffer,own.array.byteOffset,size);
      if (a.some((byte,i)=>byte!==b[i])) throw Error('Different active '+name+' at tick '+world.tick);
      byteChecks+=size;
    }
  }
  const original=view.renderScene;
  function render(...args) {
    if(world.stage!==17 || world.phase!=='battle' || args[0]===false) return original.apply(this,args);
    register();
    const sec=world.stageElapsed;
    if(sec<nextSample || sec>=90) return original.apply(this,args);
    nextSample=Math.floor(sec)+4;
    verifyActive();
    const tracked=new Set();
    for (const batch of view.gpu.values()) for(const mesh of batch.meshes)
      for(const name of streams) {const attr=mesh.geometry.getAttribute(name);if(attr)tracked.add(attr.array);}
    const row={tick:world.tick,total:0,streams:0,bytes:0,draws:0,triangles:0,apiDraws:0,emptyDraws:0};
    const descriptor=Object.getOwnPropertyDescriptor(gl,'bufferSubData'), sub=gl.bufferSubData;
    const restores=[];
    for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const old=gl[name], own=Object.getOwnPropertyDescriptor(gl,name);
      gl[name]=function(...args){
        row.apiDraws++;
        const indexed=name.startsWith('drawElements');
        if(!args[indexed?1:2] || name.endsWith('Instanced')&&!args[indexed?4:3])row.emptyDraws++;
        return old.apply(this,args);
      };
      restores.push(()=>{if(own)Object.defineProperty(gl,name,own);else delete gl[name];});
    }
    gl.bufferSubData=function(target,offset,data,start=0,count=0){
      if (target===gl.ARRAY_BUFFER) {
        row.total++;
        if (tracked.has(data)) {row.streams++;row.bytes+=(count || data.length-start)*data.BYTES_PER_ELEMENT;}
      }
      return sub.apply(this,arguments);
    };
    try {
      const value=original.apply(this,args);
      row.draws=view.displayedFrame.calls;row.triangles=view.displayedFrame.triangles;
      frameSamples.push(row);return value;
    } finally {
      restores.reverse().forEach(restore=>restore());
      if(descriptor)Object.defineProperty(gl,'bufferSubData',descriptor);else delete gl.bufferSubData;
    }
  }
  view.renderScene=render;
  return {
    finish() {
      view.renderScene=original;
      register();verifyActive();
      const tick=world.tick, camera=[...view.camera.matrixWorld.elements], width=gl.drawingBufferWidth,height=gl.drawingBufferHeight;
      function pixels(shared) {
        setLayout(shared);switchCount++;
        original.call(view,true);
        if(view.renderer.getRenderTarget()!==null)throw Error('Expected the visible canvas after presentation');
        const data=new Uint8Array(width*height*4);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
        return {data,draws:view.displayedFrame.calls,triangles:view.displayedFrame.triangles};
      }
      try {
        const a=pixels(false), b=pixels(true), repeat=pixels(false);
        let different=0,controlDifferent=0,varied=0;
        for(let i=0;i<a.data.length;i+=4) {
          if(a.data[i]!==a.data[0]||a.data[i+1]!==a.data[1]||a.data[i+2]!==a.data[2])varied++;
          if(a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]||a.data[i+3]!==b.data[i+3])different++;
          if(a.data[i]!==repeat.data[i]||a.data[i+1]!==repeat.data[i+1]||a.data[i+2]!==repeat.data[i+2]||a.data[i+3]!==repeat.data[i+3])controlDifferent++;
        }
        if(world.tick!==tick||camera.some((n,i)=>n!==view.camera.matrixWorld.elements[i]))throw Error('Moved during pixel comparison');
        return {mode,tableCount,byteChecks,switchCount,frameSamples,pixels:{tick,width,height,varied,different,controlDifferent,
          draws:[a.draws,b.draws,repeat.draws],triangles:[a.triangles,b.triangles,repeat.triangles]}};
      } finally {setLayout(false); originals.clear();}
    }
  };
}
