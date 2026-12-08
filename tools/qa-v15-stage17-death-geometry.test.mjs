import test from 'node:test';
import assert from 'node:assert/strict';
import {measureDeathGeometry, summarizeDeathGeometry} from './qa-v15-stage17-death-geometry.mjs';
import {installPoseBindExperiment} from './qa-v15-stage17-pose-bind.mjs';

function scene() {
  const corpse={}, body={}, rows=[], deleted=[];
  let active, shown=0;
  const gl={CURRENT_QUERY:1,QUERY_RESULT_AVAILABLE:2,QUERY_RESULT:3,RGBA:4,UNSIGNED_BYTE:5,
    drawingBufferWidth:2,drawingBufferHeight:1,getExtension:()=>({TIME_ELAPSED_EXT:6,GPU_DISJOINT_EXT:7}),
    getQuery:()=>active,createQuery:()=>({}),beginQuery(_,q){assert.equal(active,undefined);active=q;},
    endQuery(){active.ms=shown;active=undefined;},deleteQuery:q=>deleted.push(q),flush(){},
    isContextLost:()=>false,getParameter:()=>false,getQueryParameter:(q,p)=>p===2?true:q.ms*1e6,
    readPixels(x,y,w,h,fmt,type,out){out.set([shown,0,0,255,0,0,0,255]);}};
  const draw=()=>{shown++;};
  const renderer={getContext:()=>gl,getRenderTarget:()=>null,renderBufferDirect:draw};
  const view={renderer,camera:{matrixWorld:{elements:[1]}},gpu:new Map([['roach.death',{count:1,allMeshes:[corpse]}]]),
    displayedFrame:{},renderScene(){shown=0;for(const object of [body,corpse])renderer.renderBufferDirect(null,null,null,null,object);
      this.displayedFrame={calls:shown,triangles:shown*3};rows.push(shown);}};
  return {view,gl,rows,deleted,draw,world:{tick:42,stageElapsed:45}};
}
test('fixed-state GPU diagnostic restores the visible frame and reports paired work',async()=>{
  const s=scene(), result=summarizeDeathGeometry(await measureDeathGeometry(s.view,s.world,6));
  assert.equal(result.queries,18);assert.equal(s.deleted.length,18);assert.equal(result.changedPixels,1);
  assert.equal(result.restoredPixels,0);assert.equal(result.pairedSavingMs,1);assert.equal(result.repeatNoiseP95Ms,0);
  assert.deepEqual(result.visibleParts,[{key:'roach.death',index:0,changedPixels:1,removedDraws:1,removedTriangles:3}]);
  assert.deepEqual([result.fullTriangles,result.omittedTriangles],[6,3]);assert.equal(s.rows.at(-1),2);
  assert.equal(s.view.renderer.renderBufferDirect,s.draw);
});
test('disjoint readings release the queries and restore the renderer',async()=>{
  const s=scene();s.gl.getParameter=()=>true;
  await assert.rejects(measureDeathGeometry(s.view,s.world,3),/disjoint/);
  assert.equal(s.deleted.length,9);assert.equal(s.view.renderer.renderBufferDirect,s.draw);
});

test('bind switch checks the current matrix on each real draw and preserves a general transform',()=>{
  class Gl {
    CURRENT_PROGRAM=1;
    current=null;
    shaderSource(shader,source){shader.text=source;}
    getUniformLocation(program,name){return program.locations[name] ??= {program,name};}
    useProgram(program){this.current=program;}
    getParameter(){return this.current;}
    uniform1i(location,value){location.program.values[location.name]=value;}
    uniformMatrix4fv(location,transpose,values,offset=0){location.program.values[location.name]=values.slice(offset,offset+16);}
    getUniform(program,location){return program.values[location.name];}
    drawArrays(){} drawElements(){} drawArraysInstanced(){} drawElementsInstanced(){} deleteProgram(){}
  }
  const host={WebGL2RenderingContext:Gl}, old=Gl.prototype.shaderSource;
  installPoseBindExperiment(host);
  const gl=new Gl(), shader={}, program={locations:{},values:{}};
  const identity=Float32Array.from({length:16},(_,i)=>i%5===0?1:0);
  const general=identity.slice();general[12]=2;
  const condition='uniform mat4 unitBind; return unitAsset*a*unitBind;';
  gl.shaderSource(shader,condition);assert.match(shader.text,/if \(qaStage17IdentityBind\)/);
  gl.useProgram(program);const matrix=gl.getUniformLocation(program,'unitBind');
  gl.uniformMatrix4fv(matrix,false,identity);
  const api=host.qaStage17PoseBind;
  assert.equal(api.audit(gl,()=>gl.drawArrays()).identityDraws,1);
  api.set(gl,true);
  const coverage=api.audit(gl,()=>{
    gl.drawElements();gl.uniformMatrix4fv(matrix,false,general);gl.drawElementsInstanced();
    gl.uniformMatrix4fv(matrix,false,new Float32Array([5,...identity]),1);gl.drawArrays();
  });
  assert.deepEqual([coverage.identityDraws,coverage.generalDraws,coverage.simplifiedDraws],[2,1,2]);
  api.set(gl,false);assert.equal(api.audit(gl,()=>gl.drawArrays()).simplifiedDraws,0);
  gl.deleteProgram(program);assert.equal(api.audit(gl,()=>gl.drawArrays()).programs,0);
  api.dispose();assert.equal(Gl.prototype.shaderSource,old);
});

test('paired shader test keeps the same work and compares the visible canvas',async()=>{
  const s=scene();
  let enabled=false;
  globalThis.qaStage17PoseBind={set(gl,value){enabled=value;},audit(gl,draw){
    draw();return {identityDraws:2,simplifiedDraws:enabled?2:0};
  }};
  try {
    const measured=summarizeDeathGeometry(await measureDeathGeometry(s.view,s.world,3,true));
    assert.equal(measured.fullTriangles,measured.simplifiedTriangles);
    assert.equal(measured.fullDraws,measured.simplifiedDraws);
    assert.equal(measured.changedPixels,0);assert.equal(measured.restoredPixels,0);assert.equal(enabled,false);
  } finally {delete globalThis.qaStage17PoseBind;}
});
