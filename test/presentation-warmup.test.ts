import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {BattleRenderer} from '../src/render/scene/battle-renderer';

function shaderFixture(t: TestContext, parallel=true) {
 t.mock.timers.enable({apis:['setTimeout']});
 let now=0;
 t.mock.method(performance,'now',()=>now);
 const nextTurn=async(ms:number)=>{now+=ms;t.mock.timers.tick(ms);await Promise.resolve();};
 const prior={},hdr={},scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
 const state={current:prior,flushes:0,polls:0,lost:false,cancelled:false};
 const queried:string[]=[];
 const program=(name:string)=>({program:{name,valid:true},ready:false,isReady(){state.polls++;return this.ready;}});
 const first=program('front'),second=program('back');
 const materials=new Set([{},{}]),variants=new Map([['front',first],['back',second]]);
 const gl={LINK_STATUS:1,isContextLost:()=>state.lost,
  flush(){assert.equal(state.current,prior);state.flushes++;},
  getProgramParameter(handle:typeof first.program,key:number){assert.equal(key,1);queried.push(handle.name);return handle.valid;},
  getProgramInfoLog:()=> 'native driver link error'};
 const renderer={
  getRenderTarget:()=>state.current,setRenderTarget:(target:object)=>{state.current=target;},
  compile(){assert.equal(state.current,hdr);return materials;},getContext:()=>gl,
  extensions:{has:(name:string)=>parallel&&name==='KHR_parallel_shader_compile'},
  properties:{get:()=>({programs:variants,currentProgram:second})}
 };
 const view:any={heroComposer:{readBuffer:hdr},renderer,contextEpoch:0,preparationControl:{cancelled:()=>state.cancelled}};
 const compile=(progress?:(done:number,total:number)=>void)=>BattleRenderer.prototype.compilePresentation.call(view,scene,camera,undefined,progress);
 return {nextTurn,prior,scene,state,queried,first,second,renderer,view,compile};
}

test('HDR compilation submits without drawing, restores the target and awaits the actual linked variants',async t=>{
 const f=shaderFixture(t),work=f.compile();
 assert.equal(f.state.current,f.prior);assert.equal(f.state.flushes,1);assert.deepEqual(f.queried,[]);
 f.first.ready=true;await f.nextTurn(16);assert.deepEqual(f.queried,['front']);
 f.second.ready=true;await f.nextTurn(16);assert.equal(await work,f.scene);assert.deepEqual(f.queried,['front','back']);
 f.renderer.compile=()=>{throw Error('compile failure');};
 assert.throws(f.compile,/compile failure/);assert.equal(f.state.current,f.prior);assert.equal(f.state.flushes,1);
});

test('a stuck KHR flag falls back to one real link per turn and shared variants are verified only once',async t=>{
 const f=shaderFixture(t),work=f.compile();
 await f.nextTurn(1400);assert.deepEqual(f.queried,[]);
 await f.nextTurn(100);assert.deepEqual(f.queried,['front']);
 await f.nextTurn(16);assert.equal(await work,f.scene);assert.deepEqual(f.queried,['front','back']);
 const polls=f.state.polls;assert.equal(await f.compile(),f.scene);assert.equal(f.state.polls,polls);
 assert.deepEqual(f.queried,['front','back']);
});

test('even signalled links yield between native driver checks',async t=>{
 const f=shaderFixture(t);f.first.ready=f.second.ready=true;
 const work=f.compile();
 assert.deepEqual(f.queried,['front']);await f.nextTurn(16);
 assert.equal(await work,f.scene);assert.deepEqual(f.queried,['front','back']);
});

test('a large batch can make verified progress across 60 seconds, even with a stuck parallel flag',async t=>{
 const f=shaderFixture(t),counts:number[][]=[];
 const work=f.compile((done,total)=>counts.push([done,total]));
 await f.nextTurn(45000);assert.deepEqual(f.queried,['front']);
 await f.nextTurn(45000);assert.equal(await work,f.scene);
 assert.deepEqual(counts,[[0,2],[1,2],[2,2]]);
});

test('without KHR, native link results are checked one at a time and retain the driver error',async t=>{
 const f=shaderFixture(t,false);f.second.program.valid=false;
 const failure=assert.rejects(f.compile(),/native driver link error/);
 assert.deepEqual(f.queried,['front']);await f.nextTurn(16);await failure;
 assert.equal(f.state.polls,0);assert.deepEqual(f.queried,['front','back']);
});

test('discarded programs drop out of a wait and replacement handles get their own link check',async t=>{
 const f=shaderFixture(t),work=f.compile();
 Reflect.deleteProperty(f.first,'program');f.second.ready=true;
 await f.nextTurn(16);assert.equal(await work,f.scene);assert.deepEqual(f.queried,['back']);
 f.second.program={name:'replacement',valid:false};
 await assert.rejects(f.compile(),/native driver link error/);
 assert.deepEqual(f.queried,['back','replacement']);
});

for(const mode of ['timeout','cancelled','restored','lost','failed link'] as const)
 test('shader preparation ends polling on '+mode,async t=>{
  const f=shaderFixture(t);
  const message={timeout:/着色器编译等待超时/,cancelled:/已取消/,restored:/已取消/,lost:/上下文丢失/,'failed link':/native driver link error/}[mode];
  const failure=assert.rejects(f.compile(),message);
  if(mode==='cancelled')f.state.cancelled=true;
  if(mode==='restored')f.view.contextEpoch++;
  if(mode==='lost')f.state.lost=true;
  if(mode==='failed link')f.first.program.valid=false;
  await f.nextTurn(mode==='timeout'?60000:1500);await failure;
  const polls=f.state.polls;
  assert.deepEqual(f.queried,mode==='failed link'?['front']:[]);
  f.first.ready=f.second.ready=true;await f.nextTurn(60000);
  assert.equal(f.state.polls,polls);assert.equal(f.state.current,f.prior);
 });

function fixture(fail=false,lost=false){
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(),meshes=Array.from({length:9},(_,i)=>{const geometry=new THREE.BufferGeometry();geometry.setAttribute('unitPose',new THREE.InstancedBufferAttribute(new Float32Array(48),4));const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial(),12);mesh.count=i+1;mesh.visible=i%2===0;mesh.setMatrixAt(0,new THREE.Matrix4().makeTranslation(i,2,3));scene.add(mesh);return mesh;});
 camera.position.set(3,4,5);const target={id:'previous'},drawn:number[][]=[];let current:any=target,completed=0;
 const hdr={id:'actual-half-float-target'};
 const view:any={scene,camera,world:{starship:{enabled:false}},equipmentDrops:{root:new THREE.Group(),meshes:[]},heroComposer:{readBuffer:hdr},preparePresentationSize(){},gpu:new Map(meshes.map((mesh,i)=>[String(i),{meshes:[mesh],allMeshes:[mesh]}])),screenWarmed:new Set(),sceneShadows:{prepare(){}},contact:{prepare(){}},cameraController:{pose(){camera.position.set(0,0,0);}},renderer:{getRenderTarget:()=>current,setRenderTarget:(v:any)=>current=v,getContext:()=>({isContextLost:()=>lost}),
  render(){assert.equal(current,hdr);drawn.push(meshes.flatMap((m,i)=>m.visible?[i]:[]));if(fail&&drawn.length===2)throw Error('pipeline failed');}},warmLightingFrame(){completed++;}};
 return {view,meshes,camera,drawn,target,get current(){return current;},get completed(){return completed;}};
}

test('presentation prewarm exercises every material in the gameplay HDR target, completes output once and restores state',async()=>{
 const before=globalThis.requestAnimationFrame;globalThis.requestAnimationFrame=callback=>{queueMicrotask(()=>callback(0));return 0;};
 try{const f=fixture(),matrices=f.meshes.map(m=>Array.from(m.instanceMatrix.array));
  assert.equal(await BattleRenderer.prototype.warmPresentationBatches.call(f.view),9);
  assert.deepEqual(f.drawn.flat(),[0,1,2,3,4,5,6,7,8]);assert.ok(f.drawn.every(group=>group.length<=8));assert.equal(f.completed,1);assert.equal(f.view.screenWarmed.size,9);
  assert.equal(f.current,f.target);assert.deepEqual(f.camera.position.toArray(),[3,4,5]);
  f.meshes.forEach((m,i)=>{assert.equal(m.count,i+1);assert.equal(m.visible,i%2===0);assert.deepEqual(Array.from(m.instanceMatrix.array),matrices[i]);});
 }finally{globalThis.requestAnimationFrame=before;}
});

test('failed or context-lost prewarming never publishes ready batches and restores the original visibility',async()=>{
 const before=globalThis.requestAnimationFrame;globalThis.requestAnimationFrame=callback=>{queueMicrotask(()=>callback(0));return 0;};
 try{for(const lost of [false,true]){const f=fixture(!lost,lost);await assert.rejects(BattleRenderer.prototype.warmPresentationBatches.call(f.view),lost?/上下文丢失/:/pipeline failed/);assert.equal(f.view.screenWarmed.size,0);assert.equal(f.current,f.target);f.meshes.forEach((m,i)=>assert.equal(m.visible,i%2===0));assert.deepEqual(f.camera.position.toArray(),[3,4,5]);}}
 finally{globalThis.requestAnimationFrame=before;}
});

test('physical unit batches share one full-size contact draw per context and restore their live state',async t=>{
 const previous=globalThis.requestAnimationFrame;globalThis.requestAnimationFrame=callback=>{queueMicrotask(()=>callback(0));return 0;};
 t.after(()=>{globalThis.requestAnimationFrame=previous;});
 for(const fault of ['none','cancel','draw'] as const){
  const f=fixture(),view=f.view,matrices=f.meshes.map(mesh=>mesh.instanceMatrix.array.slice());
  for(const mesh of f.meshes)mesh.material.userData.visualRole='body';
  f.meshes[1].userData.visualRole='effect';
  (f.meshes[2].material as THREE.Material).transparent=true;
  view.contextEpoch=7;view.unitContactEpoch=new WeakMap([[f.meshes[0],7]]);
  view.viewportWidth=800;view.viewportHeight=600;view.renderer.getPixelRatio=()=>0.75;
  view.cameraController.refreshFrustum=()=>{};
  view.preparationControl={cancelled:()=>fault==='cancel'};
  const groups:number[][]=[];
  view.contact.enabled=true;
  view.contact.render=(_scene:THREE.Scene,_camera:THREE.Camera,width:number,height:number)=>{
   assert.deepEqual([width,height],[600,450]);
   groups.push(f.meshes.flatMap((mesh,i)=>mesh.visible&&mesh.count===1?[i]:[]));
   if(fault==='draw')throw Error('depth draw failed');
  };
  const warm=()=>BattleRenderer.prototype.warmPresentationBatches.call(view);
  if(fault==='none'){
   await warm();await warm();assert.deepEqual(groups,[[3,4,5,6,7,8]]);
   view.contextEpoch++;await warm();assert.deepEqual(groups[1],[0,3,4,5,6,7,8]);
   view.contact.enabled=false;view.contextEpoch++;await warm();assert.equal(groups.length,2);
  }else{
   await assert.rejects(warm(),fault==='cancel'?/取消/:/depth draw failed/);
   assert.equal(groups.length,fault==='cancel'?0:1);
   assert.equal(view.unitContactEpoch.has(f.meshes[3]),false);assert.equal(view.screenWarmed.size,0);
  }
  f.meshes.forEach((mesh,i)=>{assert.equal(mesh.visible,i%2===0);assert.equal(mesh.count,i+1);assert.deepEqual(mesh.instanceMatrix.array,matrices[i]);});
  assert.equal(f.current,f.target);assert.deepEqual(f.camera.position.toArray(),[3,4,5]);
 }
});
