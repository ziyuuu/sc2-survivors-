import assert from 'node:assert/strict';
import test from 'node:test';
import {BufferGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, OrthographicCamera, Scene} from 'three';
import {observeEffectPools,summarizeEffectPools} from './qa-v15-common-effect-pool.mjs';
import {observePassFlush} from './qa-v15-pass-flush.mjs';
import {installDepthFirstUse,summarizeDepthCoverage} from './qa-v15-depth-first-use.mjs';

function exercise(mode) {
  const gl={getParameter:()=>0,activeTexture(){},bindTexture(){},texStorage2D(){},
    createTexture:()=>({}),deleteTexture(){},TEXTURE_2D:3553,ACTIVE_TEXTURE:34016};
  const properties=new Map(), world={stage:17,phase:'battle',tick:100,stageElapsed:30,specialStages:{}};
  const make=()=>({lastUsed:0,used:false,root:{visible:false,traverse(){}},surfaces:[{texture:{}}]});
  const first=make(), pools=new Map([['Effect',[first]]]);
  const player={meshPools:pools,clock:0,makeMesh:make,
    releaseMesh(m){const h=properties.get(m.surfaces[0].texture);if(h)gl.deleteTexture(h.__webglTexture);},
    end(){const keep=pools.get('Effect').filter((m,i)=>{
      if(!i||m.used||this.clock-m.lastUsed<2)return true;
      this.releaseMesh(m);return false;
    });pools.set('Effect',keep);}};
  const view={sourceCombatEffects:{player},renderer:{getContext:()=>gl,properties},displayedFrame:{calls:45,triangles:100},
    render(){
      if(world.tick===100){
        const extra=player.makeMesh({definition:{id:'Effect'}});
        pools.get('Effect').push(extra);
        const h=gl.createTexture();gl.activeTexture(1);gl.bindTexture(3553,h);gl.activeTexture(3);gl.bindTexture(3553,{});
        gl.activeTexture(1);gl.texStorage2D(3553,1,34836,1,40);properties.set(extra.surfaces[0].texture,{__webglTexture:h});
      }
      player.end();
    }};
  const original=view.render;
  globalThis.window={qaWorld:world,qaView:view,qaReady:{state:{}}};
  globalThis.document={hidden:false,timeline:{currentTime:0}};
  try {
    observeEffectPools({stage:17,mode});
    view.render();
    player.clock=3;world.tick++;document.timeline.currentTime=50;view.render();
    const lengthAt3=pools.get('Effect').length;
    assert.ok(pools.get('Effect').every(m=>!m.used&&!m.root.visible));
    world.paused=true;document.timeline.currentTime=400;view.render();
    world.paused=false;player.clock=15;world.tick++;document.timeline.currentTime=450;view.render();
    document.timeline.currentTime=470;view.render();
    const raw=window.qaFinishEffectPools();assert.equal(view.render,original);
    const summary=summarizeEffectPools(raw);
    assert.deepEqual(raw.frames.map(f=>f.nextMs),[50,undefined,20,undefined]);
    assert.equal(summary.owners['Effect/material'],1);assert.equal(summary.nativeCreated,1);
    assert.equal(pools.get('Effect').length,1);
    return {raw,summary,lengthAt3};
  } finally {delete globalThis.window;delete globalThis.document;}
}
test('observe real underlying handles, deletion and playable frame boundaries',()=>{
  const {summary,lengthAt3}=exercise('observe');
  assert.equal(summary.shapes['34836/1x40'],1);assert.equal(summary.nativeRetired['Effect/material'],1);
  assert.equal(lengthAt3,1);
});
test('pass tracing preserves draw order and restores nested calls, including on a drawing error',()=>{
  const world={tick:3,stage:17,phase:'battle'}, order=[];
  let flushed=0,fail=false;
  const info={calls:0,triangles:0},draw=name=>{order.push(name);info.calls++;info.triangles+=2;};
  const renderer={info:{render:info},getContext:()=>({flush(){flushed++;}}),
    shadowMap:{render(){draw('shadow');}}};
  const pass0={render(){renderer.shadowMap.render();draw('color');}}, refraction={render(){draw('refraction');}};
  const passes=[pass0,refraction,{render(){draw('bloom');if(fail)throw Error('control');}},{render(){draw('output');}}];
  const view={renderer,refraction,heroComposer:{passes},contact:{render(){draw('contact');}},
    renderScene(){view.contact.render();for(const p of passes)p.render();}};
  const original=view.renderScene;
  globalThis.window={qaWorld:world,qaView:view};
  try {
    observePassFlush({stage:17,ranges:[[5,8]]});
    view.renderScene();assert.equal(flushed,0);
    order.length=0;world.tick=5;view.renderScene();
    assert.deepEqual(order,['contact','shadow','color','refraction','bloom','output']);
    fail=true;assert.throws(()=>view.renderScene(),/control/);
    const segments=window.qaEndPassFlush();
    assert.equal(view.renderScene,original);assert.equal(segments.length,flushed);
    assert.deepEqual(segments.filter(s=>s.calls).map(s=>s.label),
      ['contact','shadow','color','refraction','bloom','output','contact','shadow','color','refraction','bloom']);
  }finally{delete globalThis.window;}
});
test('first-use coverage distinguishes a prepared color draw, a skipped depth draw, and a real depth draw',()=>{
  const death={id:2,count:1},geo={id:4},mat={id:6}, depth={width:16,height:16}, color={};
  let target=color, draws=true;
  const w={stage:12,tick:2016,phase:'battle',paused:true};
  const renderer={getRenderTarget:()=>target,properties:new Map([[mat,{currentProgram:{id:9}}]]),
    info:{render:{calls:0}},renderBufferDirect(){if(draws)renderer.info.render.calls++;}};
  const original=renderer.renderBufferDirect;
  const v={renderer,contact:{depthTarget:depth},heroComposer:{readBuffer:color},gpu:new Map()};
  globalThis.window={qaView:v,qaWorld:w,qaReady:{state:{kind:'load'}}};globalThis.document={hidden:false};
  try{
    installDepthFirstUse({stage:12});
    v.gpu.set('family.death',{meshes:[death]});
    renderer.renderBufferDirect(null,null,geo,mat,death,null);
    target=depth;draws=false;renderer.renderBufferDirect(null,null,geo,mat,death,null);
    globalThis.window.qaStartDepthBattle();globalThis.window.qaReady.state.kind=null;w.paused=false;w.tick++;draws=true;
    renderer.renderBufferDirect(null,null,geo,mat,death,null);
    const result=window.qaEndDepthFirstUse();
    assert.deepEqual(result.initial,[]);assert.equal(renderer.renderBufferDirect,original);
    assert.deepEqual(result.rows.map(r=>[r.section,r.pass,r.program,r.firstTick]),
      [['before-battle','composer',9,2016],['battle','contact-depth',9,2017]]);
  }finally{delete globalThis.window;delete globalThis.document;}
});
test('a visible newly warmed batch exercises real depth once per context, with normal renders untouched',async()=>{
  const unit={id:11,count:1,userData:{}},geometry={id:12},mat={id:13},depthMat={id:14};
  const depth={width:1280,height:800},hdr={},scene={};let target=hdr,depthCalls=0;
  const renderer={getRenderTarget:()=>target,getPixelRatio:()=>1,properties:new Map(),info:{render:{calls:0}},
    renderBufferDirect(){renderer.info.render.calls++;},
    render(){renderer.renderBufferDirect(null,null,geometry,target===depth?depthMat:mat,unit,null);}};
  const world={stage:12,phase:'battle',paused:true,tick:2016},view={
    scene,camera:{},contextEpoch:0,viewportSize:{width:1280,height:800},renderer,gpu:new Map([['sample',{meshes:[unit]}]]),
    heroComposer:{readBuffer:hdr},renderScene(){renderer.render(scene);},warmPresentationBatches(){renderer.render(scene);},
    contact:{depthTarget:depth,enabled:true,render(){depthCalls++;target=depth;try{renderer.render(scene);}finally{target=hdr;}}}};
  const oldWarm=view.warmPresentationBatches;
  globalThis.window={qaView:view,qaWorld:world,qaReady:{state:{kind:'load'}}};globalThis.document={hidden:false};
  try{
    installDepthFirstUse({stage:12,warm:true});renderer.render(scene);assert.equal(depthCalls,0);
    await view.warmPresentationBatches();await view.warmPresentationBatches();assert.equal(depthCalls,1);
    view.contextEpoch++;await view.warmPresentationBatches();assert.equal(depthCalls,2);
    view.contact.enabled=false;view.contextEpoch++;await view.warmPresentationBatches();assert.equal(depthCalls,2);
    const report=window.qaEndDepthFirstUse();assert.equal(view.warmPresentationBatches,oldWarm);
    assert.equal(report.cost.groups,2);assert.equal(report.cost.depthDraws,2);assert.deepEqual(report.cost.fullResolution,[1280,800]);
  }finally{delete globalThis.window;delete globalThis.document;}
});

test('combined preparation draws missing meshes once and restores the scene and instances after success or failure',async()=>{
  const scene=new Scene(),camera=new OrthographicCamera();
  camera.position.set(4,3,2);camera.updateMatrixWorld();
  const beforePosition=camera.position.clone(),beforeRotation=camera.quaternion.clone();
  const make=()=>new InstancedMesh(new BufferGeometry(),new MeshBasicMaterial(),3);
  const first=make(),second=make(),other=make();
  first.setMatrixAt(0,new Matrix4().makeTranslation(8,1,2));
  second.setMatrixAt(0,new Matrix4().makeTranslation(2,3,6));
  first.visible=false;first.count=0;second.count=2;scene.add(first,second,other);
  const original=[first,second].map(mesh=>[...mesh.instanceMatrix.array]);
  let target,fail=false,passes=0,refreshes=0;
  const hdr={},depth={},depthMat={},renderer={getRenderTarget:()=>target,getPixelRatio:()=>1,
    properties:new Map(),info:{render:{calls:0}},
    renderBufferDirect(){renderer.info.render.calls++;},
    render(){for(const mesh of scene.children)if(mesh.visible&&mesh.count){
      renderer.renderBufferDirect(camera,scene,mesh.geometry,target===depth?depthMat:mesh.material,mesh);
    }}};
  const view={scene,camera,renderer,contextEpoch:1,gpu:new Map([['one',{meshes:[first]}],['two',{meshes:[second]}]]),
    cameraController:{pose(p){camera.position.copy(p);camera.updateMatrixWorld();},refreshFrustum(){refreshes++;}},
    viewportSize:{width:1280,height:800},heroComposer:{readBuffer:hdr},renderScene(){},warmLightingFrame(){},waitForGpu(){},
    warmPresentationBatches(){
      for(const mesh of [first,second]){
        const count=mesh.count,visible=mesh.visible;target=hdr;
        try{mesh.visible=true;mesh.count=1;renderer.render(scene,camera);}
        finally{mesh.count=count;mesh.visible=visible;}
      }
      this.warmLightingFrame();
    },
    contact:{enabled:true,depthTarget:depth,render(){
      passes++;target=depth;
      try{
        assert.equal(other.visible,false);
        assert.deepEqual([first.count,second.count],[1,1]);
        if(fail)throw Error('instrumented failure');
        renderer.render(scene,camera);
      }finally{target=hdr;}
    }}};
  globalThis.window={qaView:view,qaWorld:{tick:0},qaReady:{state:{}}};globalThis.document={hidden:false};
  try{
    installDepthFirstUse({stage:12,warm:'combined'});
    await view.warmPresentationBatches();await view.warmPresentationBatches();assert.equal(passes,1);
    fail=true;view.contextEpoch++;await assert.rejects(view.warmPresentationBatches(),/instrumented failure/);
    assert.equal(refreshes,2);
    assert.deepEqual([first.visible,first.count,second.visible,second.count,other.visible],[false,0,true,2,true]);
    assert.deepEqual([first,second].map(mesh=>[...mesh.instanceMatrix.array]),original);
    assert.ok(camera.position.equals(beforePosition)&&camera.quaternion.equals(beforeRotation));
    assert.equal(window.qaEndDepthFirstUse().cost.depthDraws,2);
  }finally{delete globalThis.window;delete globalThis.document;}
});

test('coverage counts combat-used depth identities and distinguishes previously attached families',()=>{
  const row={family:'old',object:1,geometry:2,material:3,program:4,section:'before-battle',pass:'contact-depth',draws:3};
  const combat={...row,section:'battle'};
  const result=summarizeDepthCoverage({initial:['old'],rows:[
    row,combat,combat,{...combat,program:5},{...row,family:'new',pass:'composer'},
    {...combat,family:'new'},{...row,family:'unused'},{...combat,program:null},
  ]});
  assert.deepEqual(result.all,{families:2,used:3,prepared:1});
  assert.deepEqual(result.added,{families:1,used:1,prepared:0});
});
