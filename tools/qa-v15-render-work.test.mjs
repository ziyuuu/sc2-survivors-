import assert from 'node:assert/strict';
import test from 'node:test';
import {allocateSubmission,installRenderWork,submission} from './qa-v15-render-work.mjs';

test('native indexed, strip, fan and line submissions retain real instance arithmetic',()=>{
 assert.deepEqual(submission('drawElementsInstanced',[4,18,5123,0,2]),{elements:18,instances:2,triangles:12});
 assert.deepEqual(submission('drawArraysInstanced',[5,0,5,2]),{elements:5,instances:2,triangles:6});
 assert.deepEqual(submission('drawArrays',[6,4,5]),{elements:5,instances:1,triangles:3});
 assert.equal(submission('drawArrays',[1,0,8]).triangles,0);
 assert.deepEqual(allocateSubmission({instances:3},['unit','death'],'unit'),{drawClass:'mixed',parts:{unit:1,death:1,shared:1}});
});

test('ordinary, simulation, CPU, draw and GPU frames stay distinct',async()=>{
 let pump, current;
 const mock={};
 const ext={TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2};
 const gl={QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,CURRENT_QUERY:5,getExtension:()=>ext,getParameter:()=>false,
  isContextLost:()=>false,getQuery:()=>current,createQuery:()=>({}),getQueryParameter:(_q,item)=>item===3||1000000,deleteQuery(){},
  beginQuery(_target,q){assert.equal(current,undefined);current=q;},endQuery(){assert.ok(current);current=undefined;},
  drawArrays(){},drawElements(){},drawArraysInstanced(){},drawElementsInstanced(){}};
 const mesh={}, material={transparent:false}, surface={write(){},flush(){}};
 const batch={allMeshes:[mesh],materialSurfaces:[surface],count:0,setLod(){},begin(){this.count=0;},add(){surface.write();this.count++;},end(){surface.flush();}};
 const world={tick:91500,stage:17,phase:'battle',stageElapsed:25,entities:new Map(),specialStages:{}};
 const renderer={getContext:()=>gl,renderBufferDirect(){gl.drawElementsInstanced(4,9,5123,0,2);},
  shadowMap:{render(){renderer.renderBufferDirect(null,null,null,material,mesh);}}};
 const view={renderer,gpu:new Map([['roach',batch]]),batches:new Map(),corpses:new Map(),modelErrors:[],effectScene:{visible:true},
  sceneShadows:{enabled:true},refraction:{enabled:false},contact:{enabled:true,render(){renderer.renderBufferDirect(null,null,null,material,mesh);}},
  heroComposer:{passes:[{render(){renderer.shadowMap.render();renderer.renderBufferDirect(null,null,null,material,mesh);}}]},
  displayedFrame:{calls:3,triangles:18},render(){batch.begin();batch.add(0,0,0,0,'move');batch.add(0,0,0,0,'dead');batch.end();this.renderScene();},
  renderScene(){this.contact.render();this.heroComposer.passes[0].render();}};
 const globals={qaWorld:world,qaView:view,qaReady:{state:{}},qaDriver:{lastSteps:2,accumulator:.05},document:{hidden:false},
  requestAnimationFrame(fn){pump=fn;return 1;},cancelAnimationFrame(){}};
 for(const [k,v] of Object.entries(globals)){mock[k]=Object.getOwnPropertyDescriptor(globalThis,k);Object.defineProperty(globalThis,k,{configurable:true,value:v});}
 const original=view.render;
 try{
  installRenderWork(17,[[40,56]]);
  const play=second=>{world.stageElapsed=second;world.tick=90000+Math.round(second*60);view.render();pump(second*1000);};
  for(const second of [25,25.05,40,42,56,56.76,57.51,58.26,58.31,58.36,58.41])play(second);
  const result=await globalThis.qaRenderWork.finish();
  assert.equal(current,undefined);
  assert.equal(view.render,original);
  assert.deepEqual(result.rows.map(row=>row.plan.mode),['cpu','draw','split','whole']);
  assert.deepEqual(result.rows[1].native,{draws:3,empty:0,instances:6,triangles:18});
  assert.equal(result.rows[1].draw.colour['mixed/opaque'].draws,1);
  assert.equal(result.rows[1].draw.colour['death/opaque'].triangles,3);
  assert.equal(result.rows[0].cpu['death.material.write'].calls,1);
  assert.equal(result.rows[0].cpu['shared.material.flush'].calls,1);
  assert.equal(result.rows[2].gpu['directional-shadow'].segments,1);
  assert.equal(result.rows[3].gpu.whole.segments,1);
  assert.deepEqual(result.normal.map(row=>row.second),[25.05,58.36,58.41]);

  delete globalThis.qaRenderWork;
  world.stage=12;world.stageElapsed=36.9;
  const vector={toArray:()=>[0,0,0]};
  const effect={isMesh:true,isInstancedMesh:true,visible:true,count:4,instanceMatrix:{version:0},geometry:{attributes:{}},
   parent:view.effectScene,position:vector,quaternion:vector,scale:vector};
  view.scene={traverse(fn){fn(effect);}};
  const oldScene=view.renderScene;
  view.renderScene=function(){oldScene.call(this);if(world.stageElapsed<37.3)renderer.renderBufferDirect(null,null,null,material,effect);};
  view.render=function(){effect.instanceMatrix.version++;original.call(this);};
  installRenderWork(12);
  for(let i=0;i<21;i++)play(37+i*.025);
  const dense=await globalThis.qaRenderWork.finish();
  const linked=dense.rows.filter(row=>row.plan.mode==='continuity');
  assert.equal(linked.length,18);
  assert.ok(linked.every((row,i)=>row.continuity.frameOrdinal===i+1&&row.continuity.renderOrdinal===i+1));
  assert.deepEqual(linked[0].continuity.drawnPreparedSlots,{unit:1,death:1});
  assert.equal(linked[0].continuity.effectPreparedSubmittedObjects,1);
  assert.equal(linked.at(-1).continuity.effectPreparedObjects,1);
  assert.equal(linked.at(-1).continuity.effectPreparedSubmittedObjects,0);
 }finally{
  delete globalThis.qaRenderWork;
  for(const [k,d] of Object.entries(mock))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
 }
});
