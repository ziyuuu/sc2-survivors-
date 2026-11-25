import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {PlagueOrangeArt} from '../src/render/effects/plague-orange-art';
import type {AnimatedBatch} from '../src/render/units/animated-batch';
import {plagueScenario} from '../preview/zerg-plague-20261124/scenarios';

test('larval colour and refraction enclose the thorax while moving, striking and at rest',()=>{
 const scene=new THREE.Scene(),art=new PlagueOrangeArt(scene),texture=new THREE.Texture();
 const {world}=plagueScenario({id:'ZPL-O03',rank:3,cargo:'orange-art'});world.advance(4.55);
 const larva=[...world.entities.values()].find(u=>u.plagueLarva)!;assert.ok(larva);
 const clip=new THREE.AnimationClip('Run',1,[]);
 // Symmetric source joints make the thorax midpoint known in world coordinates.
 const model={actions:{move:clip},weaponTracks:new Map([['Run:MistLeft',[]],['Run:MistRight',[]]]),
  weaponAt:(_action:unknown,_t:number,k:string)=>new THREE.Vector3(k==='MistLeft'?-.2:.2,.25,0),
  bodyRadius:1,bodyHeight:.55} as unknown as AnimatedBatch;
 const body=new THREE.Vector3(8,1,9),camera=new THREE.PerspectiveCamera(),matrix=new THREE.Matrix4();
 for(const yaw of [0,.9,2.6])for(const speed of [0,4]){
  larva.velocity={x:speed*Math.sin(yaw),z:speed*Math.cos(yaw)};
  larva.lastShotAt=speed?-100:world.time;
  art.begin(world.time,camera,texture,texture,texture,true);
  art.larva(larva,model,'move',.4,false,body,yaw,1);art.finish();
  const beauty=scene.getObjectByName('plague-orange-fluid') as THREE.InstancedMesh;
  const field=scene.getObjectByName('plague-larval-refraction') as THREE.InstancedMesh;
  assert.equal(beauty.count,4);assert.equal(field.count,4);
  const positions=Array.from({length:4},(_,i)=>{
   beauty.getMatrixAt(i,matrix);const m=matrix.clone();field.getMatrixAt(i,matrix);
   assert.deepEqual(matrix.elements,m.elements);return new THREE.Vector3().setFromMatrixPosition(m).sub(body);
  });
  for(const axis of [new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)),new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw))]){
   const samples=positions.map(p=>p.dot(axis));
   assert.ok(Math.min(...samples)<-.30&&Math.max(...samples)>.30);
   assert.ok(Math.abs(samples.reduce((a,b)=>a+b)/4)<.001);
  }
 }
 art.reset();assert.equal((scene.getObjectByName('plague-larval-refraction') as THREE.InstancedMesh).count,0);
});
