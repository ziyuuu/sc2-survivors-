import assert from 'node:assert/strict';
import test from 'node:test';
import {BufferAttribute,BufferGeometry,InstancedBufferAttribute,InterleavedBuffer,InterleavedBufferAttribute} from 'three';
import {equivalentIndex} from './qa-v15-equivalent-vertices.mjs';
import {specializeIdentityBind} from './qa-v15-unit-bind-probe.mjs';
import {observeRouteReuse,sampleUnitLogic} from './qa-v15-combat-cpu-profile.mjs';

function unit() {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(new Float32Array([0,0,1, 1,0,1, 0,0,1, 0,0,1]),3));
  geometry.setIndex([2,1,0, 1,3,0]);
  geometry.addGroup(3,3,1);
  return geometry;
}

test('reuses exact vertices including derived rig fields without moving a triangle or touching its draw group',()=>{
  const geometry = unit();
  const stream = new InterleavedBuffer(new Uint8Array([4,1, 0,0, 4,2, 3,3]),2);
  geometry.setAttribute('unitTurret',new InterleavedBufferAttribute(stream,1,0));
  geometry.setAttribute('unitPose',new InstancedBufferAttribute(new Float32Array(4),4));
  const match = equivalentIndex(geometry);
  assert.deepEqual([...match.replacement.array],[0,1,0, 1,3,0]);
  assert.deepEqual([...geometry.index.array],[2,1,0, 1,3,0]);
  assert.deepEqual(geometry.groups,[{start:3,count:3,materialIndex:1}]);
  assert.equal(match.unique,3);
});

test('preserves signed zero, UV seams and individual bone weights',()=>{
  const g = unit();
  g.setAttribute('uv',new BufferAttribute(new Float32Array([0,0, 0,0, -0,0, 0,0]),2));
  g.setAttribute('skinWeight',new BufferAttribute(new Float32Array([1,1,1,.5]),1));
  assert.equal(equivalentIndex(g),null);
});

test('leaves morph-target row lookups and unsupported vertex buffers untouched',()=>{
  const g=unit();
  g.morphAttributes.position=[g.attributes.position.clone()];
  assert.equal(equivalentIndex(g),null);
  delete g.morphAttributes.position;
  g.setAttribute('unexpected',new BufferAttribute(new Uint8Array([1]),1));
  assert.equal(equivalentIndex(g),null);
});

test('elides a bind product only for an exact identity matrix and the known posed shader',()=>{
  const make = () => ({uniforms:{unitBind:{value:{elements:Array.from({length:16},(_,i)=>+(i%5===0))}}},
    vertexShader:'mat4 unitSkin(){return unitAsset*a*unitBind;}'});
  const identity=make();
  assert.equal(specializeIdentityBind(identity),true);
  assert.equal(identity.vertexShader,'mat4 unitSkin(){return unitAsset*a;}');
  for (const index of [0,5,9,12,15]) {
    const shader=make(), original=shader.vertexShader;
    shader.uniforms.unitBind.value.elements[index]+=1e-8;
    assert.equal(specializeIdentityBind(shader),false);
    assert.equal(shader.vertexShader,original);
  }
  assert.equal(specializeIdentityBind({uniforms:{},vertexShader:'void main(){}'}),false);
});

test('samples both teams on the selected fixed step and restores inherited methods',()=>{
  class World {
    stage=17;phase='battle';tick=6;actions=0;
    step() {this.tick++;for(const team of ['player','enemy','enemy'])this.updateUnit({team});}
    updateUnit() {this.actions++;}
  }
  const world=new World(), finish=sampleUnitLogic(world);
  world.step();world.step();world.step();
  const result=finish();
  assert.deepEqual([result.sampledSteps,result.teams.player.calls,result.teams.enemy.calls,world.actions],[1,1,2,9]);
  assert.ok(result.wholeStepMs>=result.teams.player.ms+result.teams.enemy.ms);
  assert.ok(!Object.hasOwn(world,'step') && !Object.hasOwn(world,'updateUnit'));
});

test('counts exactly repeated routes in one step and always uses the real result',()=>{
  let calls=0;
  const terrain=Object.create({walkLine(){return ++calls%2===0;}});
  const world={terrain,tick:4};
  const stop=observeRouteReuse(world,5,7);
  const a={x:0,z:0},b={x:5,z:2};
  terrain.walkLine(a,b,.4);
  world.tick++;
  assert.equal(terrain.walkLine(a,b,.4),true);
  assert.equal(terrain.walkLine(a,b,.4),false);
  terrain.walkLine(b,a,.4);
  terrain.walkLine(a,b,.4);
  world.tick++;
  terrain.walkLine(a,b,.4);
  const result=stop();
  assert.deepEqual([calls,result.calls,result.duplicates,result.consecutive,result.differing],[6,5,2,1,2]);
  assert.equal(Object.hasOwn(terrain,'walkLine'),false);
});
