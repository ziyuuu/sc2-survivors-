import assert from 'node:assert/strict';
import test from 'node:test';
import {installStage17SubmissionCensus,summarizeStage17Submissions} from './qa-v15-stage17-submissions.mjs';

test('counts actual draws and repeated bindings without changing calls or retaining hooks', () => {
  const calls = [], texture = {}, sampler = {}, camera = {}, target = {}, material = {};
  const geometryFor = first => {
    const pose = {itemSize:4,array:new Float32Array([first,0,0,1])};
    return {getAttribute: key => key==='unitPose' ? pose : undefined};
  };
  const geometry = geometryFor(0), object = {name:'unit', userData:{}, geometry};
  const changedGeometry=geometryFor(0), stableBuffer={}, changingBuffer={};
  const prototype = {};
  for (const name of ['activeTexture','bindTexture','bindSampler','deleteTexture','drawElementsInstanced','texStorage2D',
    'bindBuffer','bufferSubData']) {
    prototype[name] = (...args) => calls.push([name,...args]);
  }
  const gl = Object.create(prototype);
  gl.ARRAY_BUFFER=34962;
  const world = {tick:91500, stage:17, stageElapsed:25, phase:'battle', specialStages:{}};
  const renderer = {
    getContext: () => gl, getRenderTarget: () => target,
    renderBufferDirect: () => gl.drawElementsInstanced(4,12,5123,0,3),
  };
  let fail = false;
  const draw = () => {
    gl.activeTexture(33984);
    gl.bindTexture(3553, texture);
    gl.bindTexture(3553, texture);
    gl.activeTexture(33985);
    gl.bindTexture(3553, texture);
    gl.deleteTexture({});
    gl.bindTexture(3553, texture);
    gl.bindSampler(0, sampler);
    gl.bindSampler(0, sampler);
    for (const [buffer,g] of [[stableBuffer,geometry],[changingBuffer,changedGeometry]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,g.getAttribute('unitPose').array,0,4);
    }
    if (fail) throw Error('synthetic frame failure');
    for (const mat of [material,material,{}]) renderer.renderBufferDirect(camera,{},geometry,mat,object);
    gl.texStorage2D(3553,1,32856,32,32);
  };
  const colour = {render:draw};
  const view = {renderer, renderScene:() => colour.render(), heroComposer:{passes:[colour]},
    gpu:new Map([['terran-family',{count:1, meshes:[object,{geometry:changedGeometry},
      {geometry:geometryFor(-0)}]}]]), displayedFrame:{calls:3,triangles:36}};
  const originalScene = view.renderScene;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis,'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.assign(globalThis,{window:{qaWorld:world,qaView:view,qaReady:{state:{}}},document:{hidden:false}});
  try {
    draw();
    const control = calls.splice(0);
    const census = installStage17SubmissionCensus();
    view.renderScene();
    assert.deepEqual(calls.splice(0),control);
    const {frames,storage,rendered} = census.report();
    assert.deepEqual([frames.length,frames[0].draws,frames[0].engineDraws,frames[0].adjacent],[1,3,3,1]);
    assert.deepEqual([frames[0].materialViews,frames[0].geometryMaterialViews],[2,2]);
    assert.deepEqual(frames[0].bindings.bindTexture,{calls:4,comparable:1,same:1});
    assert.deepEqual(frames[0].bindings.bindSampler,{calls:2,comparable:1,same:1});
    assert.equal(storage[0].count,1);
    assert.deepEqual(rendered,[{pass:'colour',name:'terran-family',draws:3,triangles:36}]);
    assert.deepEqual(frames[0].instanceStreams,{activeBytes:48,repeatedBytes:16,arrays:3,redundantArrays:1});
    const summary = summarizeStage17Submissions({frames,storage,rendered,timer:true,disjoint:0,discarded:1,
      passFrames:[{gpu:[{label:'unit',ms:2},{label:'unit',ms:4}],calls:{'beauty/unit':3},triangles:{'beauty/unit':36}}]});
    assert.equal(summary.mismatchedDrawCounts,0);
    assert.deepEqual(summary.workloadByPass.colour,{draws:3,triangles:36});
    assert.deepEqual(summary.hardwareGPU.passMs.unit,{n:1,p50:6,p95:6});
    assert.equal(summary.hardwareGPU.discarded,1);
    assert.equal(Object.hasOwn(gl,'bindTexture'),false);
    changedGeometry.getAttribute('unitPose').array[0]=1;
    view.renderScene();
    const firstPair=census.report().transferPairs[0];
    assert.deepEqual(firstPair.byStream.unitPose,{calls:2,bytes:32,identical:1,identicalBytes:16});
    assert.equal(frames.length,1);
    assert.equal(storage[0].count,2);
    world.stageElapsed=26;view.renderScene();
    gl.bindBuffer(gl.ARRAY_BUFFER,stableBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(4));
    view.renderScene();
    assert.equal(census.report().transferPairs[1].byStream.unitPose.identical,1);
    world.stageElapsed=27; fail=true;
    assert.throws(() => view.renderScene(), /synthetic frame failure/);
    assert.equal(Object.hasOwn(gl,'drawElementsInstanced'),false);
    assert.equal(Object.hasOwn(gl,'bindTexture'),false);
    census.stop();
    assert.equal(Object.hasOwn(gl,'texStorage2D'),false);
    assert.equal(Object.hasOwn(gl,'bufferSubData'),false);
    assert.equal(view.renderScene,originalScene);
    assert.equal(colour.render,draw);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis,'window',originalWindow); else delete globalThis.window;
    if (originalDocument) Object.defineProperty(globalThis,'document',originalDocument); else delete globalThis.document;
  }
});
