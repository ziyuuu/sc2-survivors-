import assert from 'node:assert/strict';
import test from 'node:test';
import {installSharedStreamTrial} from './qa-v15-stage17-share.mjs';

for(const mode of ['control','shared'])test(mode+' keeps visible output and measures actual uploads',()=>{
  const streams=['unitPose','unitBlend','unitAimTier','unitApparition'];
  const mesh=()=>{
    const attrs=new Map(streams.map(name=>[name,{itemSize:4,count:1,array:new Float32Array([1,2,3,4])}]));
    return {geometry:{getAttribute:name=>attrs.get(name),setAttribute:(name,attr)=>attrs.set(name,attr)}};
  };
  const meshes=[mesh(),mesh()], old=meshes[1].geometry.getAttribute('unitPose');
  const batch={count:1,meshes};
  const world={stage:17,phase:'battle',stageElapsed:27,tick:91620};
  const gl={ARRAY_BUFFER:34962,RGBA:6408,UNSIGNED_BYTE:5121,drawingBufferWidth:2,drawingBufferHeight:1,
    bufferSubData(){},drawArrays(){},drawElements(){},drawArraysInstanced(){},drawElementsInstanced(){},
    readPixels(x,y,w,h,format,type,data){data.set([1,0,0,255,2,0,0,255]);}};
  function display(){
    const sent=new Set();
    for(const m of meshes)for(const name of streams){
      const a=m.geometry.getAttribute(name).array;
      if(!sent.has(a)){gl.bufferSubData(gl.ARRAY_BUFFER,0,a);sent.add(a);}
    }
    gl.drawElements(4,3,5123,0);gl.drawArrays(4,0,0);
  }
  const view={gpu:new Map([['unit',batch]]),renderer:{getContext:()=>gl,getRenderTarget:()=>null},
    camera:{matrixWorld:{elements:[1,0,0,1]}},displayedFrame:{calls:2,triangles:1},renderScene:display};
  const trial=installSharedStreamTrial(view,world,mode);
  view.renderScene();
  assert.equal(meshes[1].geometry.getAttribute('unitPose')===old,mode==='control');
  const r=trial.finish(), sample=r.frameSamples[0];
  assert.deepEqual([sample.total,sample.apiDraws,sample.emptyDraws],[mode==='control'?8:4,2,1]);
  assert.deepEqual([r.pixels.varied,r.pixels.different,r.pixels.controlDifferent],[1,0,0]);
  assert.equal(old,meshes[1].geometry.getAttribute('unitPose'));
  assert.equal(view.renderScene,display);
});
