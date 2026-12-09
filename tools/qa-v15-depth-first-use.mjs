// Observation uses Three's native draw counter. Optional interventions run
// solely in the already scheduled presentation preparation of this QA page.
/** @param {{stage:number, warm?:boolean|'combined'}} options */
export function installDepthFirstUse({stage,warm=false}) {
  const {qaWorld:world,qaView:view,qaReady:ready}=window, renderer=view.renderer;
  const meshes=new WeakMap(), rows=new Map(), initial=[...view.gpu.keys()], warmed=new WeakMap();
  const oldMethods=[], cost={groups:0,ms:0,depthDraws:0,fullResolution:[]};
  const original=renderer.renderBufferDirect, own=Object.getOwnPropertyDescriptor(renderer,'renderBufferDirect');
  const active=()=>world.stage===stage && world.phase==='battle'&&!world.paused&&!world.interfacePaused&&
    !world.requiresPlayerDecision&&!ready.state.kind&&!view.assetsPending&&!view.entryPreparation&&!document.hidden;
  let started=false,known=-1,warmCalls=0,inScene=0,inExtra=false,currentGroup,combined;
  const foreign=new WeakSet();
  function replace(obj,key,build){
    const own=Object.getOwnPropertyDescriptor(obj,key),old=obj[key];
    obj[key]=build(old);
    oldMethods.push(()=>own?Object.defineProperty(obj,key,own):delete obj[key]);
  }
  function drawContact(){
    const before=performance.now(),ratio=renderer.getPixelRatio(),size=view.viewportSize;
    inExtra=true;
    try{
      view.contact.render(view.scene,view.camera,size.width*ratio,size.height*ratio);
      if(!view.contact.enabled)throw Error('Contact pass disabled during trial');
      cost.groups++;
      cost.fullResolution=[Math.floor(size.width*ratio),Math.floor(size.height*ratio)];
    }finally{cost.ms+=performance.now()-before;inExtra=false;}
  }
  // Compare one pass for all missing unit meshes against the separate pass
  // after every color group. Keep the real target, shader, viewport and AO.
  function drawCombined(){
    if(!combined?.size||!view.contact.enabled)return;
    const pending=new Set([...combined].filter(mesh=>warmed.get(mesh)!==view.contextEpoch));
    combined.clear();
    if(!pending.size)return;
    const camera=view.camera,position=camera.position.clone(),rotation=camera.quaternion.clone();
    const visibility=[],instances=[];
    try{
      view.scene.traverse(node=>{
        if(!node.isMesh&&!node.isLine&&!node.isSprite&&!node.isPoints)return;
        visibility.push([node,node.visible]);
        node.visible=pending.has(node);
      });
      for(const mesh of pending){
        if(mesh.parent!==view.scene)throw Error('Unit batch left the presentation scene');
        instances.push([mesh,mesh.count,mesh.instanceMatrix.array.slice(0,16)]);
        mesh.count=1;
        mesh.setMatrixAt(0,mesh.matrix.clone().identity());
        mesh.instanceMatrix.needsUpdate=true;
      }
      view.cameraController.pose(position.clone().set(0,0,0));
      drawContact();
    }finally{
      for(const [mesh,count,matrix] of instances){
        mesh.count=count;
        mesh.instanceMatrix.array.set(matrix,0);
        mesh.instanceMatrix.needsUpdate=true;
      }
      for(const [node,visible] of visibility)node.visible=visible;
      camera.position.copy(position);
      camera.quaternion.copy(rotation);
      camera.updateMatrixWorld();
      view.cameraController.refreshFrustum();
    }
  }
  if(warm){
    replace(view,'warmPresentationBatches',old=>async function(...args){
      if(warm==='combined' && warmCalls)throw Error('Concurrent preparations are outside the combined trial');
      if(warm==='combined')combined=new Set();
      warmCalls++;
      try{
        const result=await old.apply(this,args);
        if(combined?.size)throw Error('Preparation completed without its original lighting or GPU gate');
        return result;
      }finally{warmCalls--;combined=undefined;}
    });
    if(warm==='combined')for(const key of ['warmLightingFrame','waitForGpu']){
      replace(view,key,old=>function(...args){drawCombined();return old.apply(this,args);});
    }
    replace(view,'renderScene',old=>function(...args){
      inScene++;try{return old.apply(this,args);}finally{inScene--;}
    });
    replace(renderer,'render',old=>function(...args){
      if(!warmCalls||inExtra||inScene||currentGroup||!view.contact.enabled||
        args[0]!==view.scene||renderer.getRenderTarget()!==view.heroComposer.readBuffer)return old.apply(this,args);
      const group=new Set();
      currentGroup=group;
      let result;
      try{result=old.apply(this,args);}finally{currentGroup=null;}
      if(combined)for(const mesh of group)combined.add(mesh);
      else if(group.size)drawContact();
      return result;
    });
  }
  renderer.renderBufferDirect=function(...args) {
    const obj=args[4];
    if(known!==view.gpu.size||!meshes.has(obj)&&!foreign.has(obj)&&obj.geometry?.hasAttribute('unitPose')){
      for(const [key,batch] of view.gpu)for(const mesh of batch.meshes)meshes.set(mesh,key);
      known=view.gpu.size;
      if(!meshes.has(obj))foreign.add(obj);
    }
    const family=meshes.get(obj);
    if(!family || !obj.count)return original.apply(this,args);
    const material=args[3], target=renderer.getRenderTarget(), info=renderer.info.render;
    // This is the same target for the gate's miniature depth scene and the
    // actual full-size contact prepass. Other targets can include shadow draws.
    const pass=target===view.contact.depthTarget?'contact-depth':
      target===view.heroComposer.readBuffer||target===view.heroComposer.writeBuffer?'composer':'other';
    const section=started&&active()?'battle':'before-battle', before=info.calls;
    const result=original.apply(this,args);
    if(info.calls>before){
      const program=renderer.properties.has(material)?renderer.properties.get(material).currentProgram?.id:null;
      const key=JSON.stringify([section,pass,family,obj.id,args[2].id,material.id,program]);
      if(pass==='contact-depth'){
        warmed.set(obj,view.contextEpoch);
        if(inExtra)cost.depthDraws+=info.calls-before;
      }else if(currentGroup && pass==='composer' && obj.userData?.visualRole!=='effect' && warmed.get(obj)!==view.contextEpoch){
        currentGroup.add(obj);
      }
      const row=rows.get(key);
      if(row){row.draws+=info.calls-before;row.lastTick=world.tick;}
      else rows.set(key,{section,pass,family,object:obj.id,geometry:args[2].id,material:material.id,program,
        width:target?.width,height:target?.height,firstTick:world.tick,lastTick:world.tick,draws:info.calls-before});
    }
    return result;
  };
  window.qaStartDepthBattle=()=>{started=true;};
  window.qaEndDepthFirstUse=()=>{
    if(own)Object.defineProperty(renderer,'renderBufferDirect',own);else delete renderer.renderBufferDirect;
    for(const reset of oldMethods.reverse())reset();
    return {initial,rows:[...rows.values()],warm,cost};
  };
}

// Identity numbers are local to one renderer and can be compared only inside
// the same run. Families already present on attachment can have earlier draws.
export function summarizeDepthCoverage({initial,rows}){
  const existing=new Set(initial),families=new Map();
  const entry=family=>{
    if(!families.has(family))families.set(family,{prepared:new Set(),used:new Set()});
    return families.get(family);
  };
  for(const row of rows){
    if(row.pass!=='contact-depth'||!Number.isInteger(row.program)||row.draws<=0)continue;
    const group=entry(row.family),key=JSON.stringify([row.object,row.geometry,row.material,row.program]);
    (row.section==='before-battle'?group.prepared:group.used).add(key);
  }
  const observed=[...families].filter(([,group])=>group.used.size).map(([family,group])=>({
    family,addedAfterAttachment:!existing.has(family),used:group.used.size,
    prepared:[...group.used].filter(key=>group.prepared.has(key)).length,
  }));
  const total=groups=>({
    families:groups.length,used:groups.reduce((n,g)=>n+g.used,0),
    prepared:groups.reduce((n,g)=>n+g.prepared,0),
  });
  return {all:total(observed),added:total(observed.filter(g=>g.addedAfterAttachment)),families:observed};
}
