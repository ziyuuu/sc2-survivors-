import assert from 'node:assert/strict';
import test from 'node:test';
import {compileUnitPose} from '../src/render/units/unit-pose-shader.ts';
import {generatorSource,patchPoseSource,poseMain,textureLayout} from './qa-v15-stage17-shared-pose-gl.mjs';
import {groupTextureLayout,mapRows,splitExactBindings} from './qa-v15-stage17-pose-groups.mjs';

function productionSource(simple){
 const shader={uniforms:{},vertexShader:'#version 300 es\n#include <common>\nvoid main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>\n}'};
 compileUnitPose(shader,{simple,atlas:null,bind:null,asset:null,pivot:null,accent:null});
 return shader.vertexShader;
}

test('capture uses the original skin function and both pose declarations',()=>{
 for(const simple of [false,true]){
  const source=productionSource(simple), generated=generatorSource(source), candidate=patchPoseSource(source);
  assert.ok(poseMain.test(source));
  assert.equal(generated.includes('const vec4 unitBlend'),simple);
  assert.ok(generated.includes('return unitAsset*a*unitBind;'));
  assert.equal(candidate.split('mat4 unitTransform=').length,2);
  assert.ok(candidate.includes('objectNormal=mat3(unitTransform)*objectNormal;'));
  assert.ok(candidate.includes('(unitTransform*vec4(position,1.0)).xyz'));
 }
});

test('RGBA32F rows address complete matrices even when an instance crosses a row',()=>{
 for(const [vertices,instances,max] of [[2,2,16384],[3421,29,4096],[264,19,2048]]){
  const layout=textureLayout(vertices,instances,max);
  for(let i=0;i<vertices*instances;i++){
   const first=4*i;
   assert.ok(first%layout.width+3<layout.width&&Math.floor(first/layout.width)<layout.height);
  }
  assert.ok(layout.bytes>=64*vertices*instances);
 }
});

test('unsupported layouts or shader versions fail before GPU commands',()=>{
 assert.throws(()=>textureLayout(1024,1024,64),RangeError);
 assert.throws(()=>generatorSource(productionSource(false).replace('#version 300 es','#version 100')),/version/);
 assert.equal(patchPoseSource('void main() {}'),'void main() {}');
});

test('grouping preserves ordered weight bytes, signed zero and the skin gate',()=>{
 const weights=new Float32Array([0,.25, 0,.25, -.0,.25, .25,0, 0,.25]);
 const upper=new Uint32Array([1,77, 1,999, 1,77, 1,77, 2,77]);
 const {representatives,indices}=splitExactBindings(5,[
  {bytes:new Uint8Array(weights.buffer),size:8,stride:8},
  {bytes:new Uint8Array(upper.buffer),size:4,stride:8},
 ]);
 assert.deepEqual(representatives,[0,2,3,4]);
 assert.deepEqual([...indices],[0,0,1,2,3]);
});

test('group mapping packs four vertex IDs per texel after the matrix rows',()=>{
 const layout=groupTextureLayout(3,7,128);
 const ids=Uint32Array.from({length:199},(_,i)=>(i*2)%3), mapping=mapRows(layout,ids,128);
 assert.equal(layout.width,12);
 assert.equal(layout.bytes,3*7*64);
 assert.equal(mapping.groupRow,7);
 assert.equal(mapping.height,5);
 for (let vertex=0;vertex<ids.length;vertex++){
  const texel=vertex>>2;
  assert.equal(mapping.data[4*((texel%layout.width)+Math.floor(texel/layout.width)*layout.width)+(vertex&3)],ids[vertex]);
 }
 const groupShader=patchPoseSource(productionSource(false),true);
 assert.ok(groupShader.includes('ivec2 p=ivec2(4*slot,gl_InstanceID)'));
 assert.ok(groupShader.includes('ids[gl_VertexID&3]'));
});
