import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import {transformSync} from 'esbuild';
import * as THREE from 'three';
import {isRevisedHero} from '../../src/data/terran-heroes';
import {HEROES, type HeroId} from '../../src/data/heroes';
import {AIR_HEIGHT} from '../../src/data/terrain';
import {modelPresentationScale} from '../../src/data/combat-presentation';
import type {BattleRenderer} from '../../src/render/scene/battle-renderer';
import {castLaunchEvent, weaponWorldPoint} from '../../src/render/effects/hero-feedback';
import {ApprovedGunEffects} from '../../src/render/effects/confirmed-hero/approved-gun-effects';
import {AttackEffects, type AttackFrame} from '../../src/render/effects/confirmed-hero/attack-effects';
import {UpgradeMaterials, type UpgradeMaterial} from '../../src/render/effects/confirmed-hero/upgrade-materials';
import {SkillEffects, SKILL_VISUAL_TUNING} from '../../src/render/effects/confirmed-hero/skill-effects';
import {commitInstances, uploadActive} from '../../src/render/units/instance-updates';
import type {Entity, HeroCast, VisualEvent} from '../../src/simulation/types';
import type {World} from '../../src/simulation/world';

// Run the unedited frozen modules. Their runtime imports refer to the original
// fixture location, so resolve only those shared dependencies explicitly.
const dependencies = new Map<string, unknown>([
 ['three', THREE],
 ['../../src/data/terran-heroes', {isRevisedHero}],
 ['../../src/data/heroes', {HEROES}],
 ['../../src/data/terrain', {AIR_HEIGHT}],
 ['../../src/data/combat-presentation', {modelPresentationScale}],
 ['../../src/render/effects/hero-feedback', {castLaunchEvent, weaponWorldPoint}],
 ['../../src/render/units/instance-updates', {commitInstances, uploadActive}],
]);
function frozen<T>(name: string): T {
 const url = new URL(`../fixtures/confirmed-hero-20261005/${name}`, import.meta.url);
 const {code} = transformSync(readFileSync(url, 'utf8'), {loader:'ts', format:'cjs', sourcefile:url.pathname});
 const module = {exports:{}};
 const requireFrozen = (id: string) => {
  assert.ok(dependencies.has(id), `Unexpected frozen dependency ${id}`);
  return dependencies.get(id);
 };
 compileFunction(code, ['require','module','exports'], {filename:url.pathname})(requireFrozen, module, module.exports);
 return module.exports as T;
}
let reference: ReturnType<typeof loadReference> | undefined;
function loadReference() {
 return {
  gun:frozen<{ApprovedGunEffects:typeof ApprovedGunEffects}>('approved-gun-effects.ts').ApprovedGunEffects,
  upgrade:frozen<{UpgradeMaterials:typeof UpgradeMaterials}>('upgrade-materials.ts').UpgradeMaterials,
  skill:frozen<{SkillEffects:typeof SkillEffects; SKILL_VISUAL_TUNING:typeof SKILL_VISUAL_TUNING}>('skill-effects.ts'),
 };
}

function surface(value: THREE.Material) {
 const m = value as THREE.ShaderMaterial & THREE.MeshStandardMaterial;
 const uniform = (v: unknown) => v instanceof THREE.Texture
  ? {asset:v.name, wrapS:v.wrapS, wrapT:v.wrapT, flipY:v.flipY, minFilter:v.minFilter, magFilter:v.magFilter, colorSpace:v.colorSpace}
  : v instanceof THREE.Vector2 ? v.toArray() : v;
 return {type:m.type, color:m.color?.toArray(), metalness:m.metalness, roughness:m.roughness,
  transparent:m.transparent, opacity:m.opacity, alphaTest:m.alphaTest, depthWrite:m.depthWrite, depthTest:m.depthTest, side:m.side,
  blending:m.blending, visible:m.visible, toneMapped:m.toneMapped, forceSinglePass:m.forceSinglePass,
  vertex:m.vertexShader, fragment:m.fragmentShader,
  uniforms:m.uniforms && Object.fromEntries(Object.entries(m.uniforms).map(([key,{value}])=>[key,uniform(value)]))};
}
function geometry(g: THREE.BufferGeometry) {
 const attributes = Object.entries(g.attributes).filter(([,a])=>!(a instanceof THREE.InstancedBufferAttribute));
 const signature = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
  const bytes = a.array;
  return {size:a.itemSize, count:a.count, normalized:a.normalized,
   hash:createHash('sha256').update(Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength)).digest('hex')};
 };
 return {type:g.type, attributes:Object.fromEntries(attributes.map(([key,a])=>[key,signature(a)])), index:g.index && signature(g.index), groups:g.groups, range:g.drawRange};
}
function meshes(scene: THREE.Scene) {
 return scene.children.filter((m):m is THREE.InstancedMesh=>m instanceof THREE.InstancedMesh);
}
function identity(scene: THREE.Scene) {
 return meshes(scene).map(mesh=>({geometry:geometry(mesh.geometry), material:surface(mesh.material as THREE.Material),
  order:mesh.renderOrder, culling:mesh.frustumCulled, capacity:mesh.instanceMatrix.count}));
}
function draws(scene: THREE.Scene) {
 return meshes(scene).map(mesh=>{
  const active = (a: THREE.BufferAttribute | undefined | null) => a?.array.slice(0,mesh.count*a.itemSize);
  return {count:mesh.count, matrices:active(mesh.instanceMatrix), colors:active(mesh.instanceColor),
   params:active(mesh.geometry.getAttribute('upgradeParams') as THREE.BufferAttribute | undefined), material:surface(mesh.material as THREE.Material)};
 });
}
function makeView() {
 const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera();
 camera.position.set(4.2,8.5,-6.8);camera.lookAt(-1,.6,2);camera.updateMatrixWorld(true);
 const emitted:unknown[]=[], textures=new Map<string,THREE.Texture>();
 const fx = {heroQuality:'full', emit:(event:unknown)=>emitted.push(structuredClone(event)), projectiles:{batches:new Map()},
  batches:{get(id:string){
   if(!textures.has(id)){const map=new THREE.Texture();map.name=id;textures.set(id,map);}
   return {mesh:{material:{uniforms:{map:{value:textures.get(id)},grid:{value:new THREE.Vector2(4,3)}}}},cells:12};
  }}};
 const gpu=new Map<string,{bodyHeight?:number;weaponAt?:(pose:string,age:number,side?:string)=>{x:number;y:number;z:number}}>([['tank',{bodyHeight:2.3}]]);
 return {scene,camera,emitted,gpu,view:{scene,camera,fx,gpu} as unknown as BattleRenderer};
}

export function assertApprovedGunOutput(w: World, hero: HeroId, rank: number, advance: ()=>void) {
 const golden=reference??=loadReference();
 function setup(useFrozen: boolean) {
  const stage=makeView();let seen=0;
  const owner=w.heroEntity(hero)!;
  stage.gpu.set(owner.modelKey??owner.unitType,{weaponAt:(_pose,_age,side)=>
   ({x:side==='Left'?-.8:side==='Right'?.8:.17,y:1.2,z:.6})});
  const frame:AttackFrame={get packets(){return w.heroAttacks.packets;},get dots(){return w.heroAttacks.dots;},get lines(){return w.heroAttacks.lines;},
   takeEvents(){const events=w.heroAttackEvents.slice(seen);seen=w.heroAttackEvents.length;return events;}};
  const effects=new AttackEffects(stage.view,w,frame,hero);
  if(useFrozen){
   stage.scene.clear();
   Reflect.set(effects,'guns',new golden.gun(stage.scene,stage.view.fx));
   Reflect.set(effects,'materials',new golden.upgrade(stage.scene,stage.camera,stage.view.fx));
  }
  // Prepare texture/material bindings. The video/model loaders belong to the separate asset QA.
  (Reflect.get(effects,'materials') as UpgradeMaterials).prepare();
  return {...stage,effects};
 }
 const a=setup(true), b=setup(false), label=`${hero} rank ${rank}`;
 assert.deepEqual(identity(b.scene),identity(a.scene),`${label} gun, casing, and overlay geometry/materials`);
 const frame = (phase:string) => {
  for(const stage of [a,b])stage.effects.render();
  assert.deepEqual(b.effects.visualState(),a.effects.visualState(),`${label} ${phase} gun segments and overlays`);
  assert.deepEqual(draws(b.scene),draws(a.scene),`${label} ${phase} transforms, colors, uniforms and shaders`);
  assert.deepEqual(b.emitted,a.emitted,`${label} ${phase} muzzle, impacts and trail emissions`);
 };
 frame('launch');
 const gun=b.effects.visualState().approvedGuns;
 const dimensions={raynor:[.182,1.15],tychus:[.084,.65],nova:[.0945,2.6],swann:[.084,.4],tosh:[.126,.4],yamato_battlecruiser:[.35,1.9]};
 assert.ok(gun.cores.length>0, label);
 assert.ok(b.emitted.length>0,`${label} launches visible effects`);
 for(const core of gun.cores){
  assert.deepEqual([core.hero,core.rank,core.diameter,core.length,core.red],[hero,rank,...dimensions[hero as keyof typeof dimensions],hero==='raynor'&&rank>=3]);
 }
 assert.equal(gun.burningCore,hero==='raynor'&&rank>=3,label);
 if(hero==='yamato_battlecruiser'){
  assert.equal(gun.cores.length,2,label);
  const core=meshes(b.scene)[0], first=new THREE.Matrix4(), second=new THREE.Matrix4();
  core.getMatrixAt(0,first);core.getMatrixAt(1,second);assert.notDeepEqual(first.elements.slice(12,15),second.elements.slice(12,15));
 }
 w.time+=.034;frame('in flight');
 advance();frame('impact and tail');
 for(const stage of [a,b])stage.effects.reset();
 assert.deepEqual(draws(b.scene),draws(a.scene),`${label} reset restores approved core material`);
}

export function assertApprovedOverlayOutput() {
 const golden=reference??=loadReference(), a=makeView(), b=makeView();
 const left=new golden.upgrade(a.scene,a.camera,a.view.fx), right=new UpgradeMaterials(b.scene,b.camera,b.view.fx);
 for(const renderer of [left,right]){
  renderer.prepare();renderer.begin();
  const tail={x:-1.4,y:2.3,z:.71}, head={x:.2,y:3.2,z:2.7};
  for(const [i,key] of (renderer.report().batches.map(item=>item.key) as UpgradeMaterial[]).entries()){
   renderer.ribbon(key,tail,head,.25,0xfae985,.76,-1.4,true,2);
   renderer.sprite(key,head,.13,0x62a1f3,.43,i+3.2,.37,false,1.3);
   renderer.sprite(key,tail,.11,0xff951b,.001,3,.8);
   renderer.ribbon(key,tail,tail,.15,0xfb71a5);
  }
  renderer.end();
 }
 assert.deepEqual(identity(b.scene),identity(a.scene),'overlay texture IDs, geometry, parameters and GLSL');
 assert.deepEqual(right.report(),left.report(),'overlay orientation and submitted counts');
 assert.equal(right.report().ribbonOrientation.count,11);
 assert.ok(right.report().ribbonOrientation.minimumAlignment>.99999);
 assert.ok(meshes(b.scene).every(mesh=>mesh.count===2));
 assert.deepEqual(draws(b.scene),draws(a.scene),'ribbon and sprite matrices, tints, frame clamps and blending inputs');
 for(const time of [0,.43,2.05])assert.deepEqual(surface(right.burningCore(time)),surface(left.burningCore(time)),'burning material and exact time/texture uniforms');
}

export function assertApprovedSkillOutput(w:World, me:Entity, recipient:Entity, hero:HeroId) {
 const golden=reference??=loadReference(), a=makeView(), b=makeView(), start=2;
 const left=new golden.skill.SkillEffects(a.view,w), right=new SkillEffects(b.view,w);
 assert.deepEqual(SKILL_VISUAL_TUNING,golden.skill.SKILL_VISUAL_TUNING);
 assert.deepEqual(identity(b.scene),identity(a.scene),`${hero} legacy geometry and shield shader`);
 const cast:HeroCast={id:17,hero,source:me.id,target:recipient.id,origin:{x:me.x,z:me.z},point:{x:recipient.x,z:recipient.z},at:start,damage:1,
  beganAt:start,frozenTargets:[{id:recipient.id,maxHp:recipient.maxHp}]};
 w.time=start;
 for(const renderer of [left,right])renderer.begin(hero,[cast],me);
 for(const age of [.12,.43,.9,1.15,4.75,5.1]){
  w.time=start+age;
  if(age===.43){
   const event:VisualEvent={kind:'skill-impact',serial:19,time:w.time,castId:cast.id,heroId:hero,unitType:me.unitType,
    entityId:me.id,targetId:recipient.id,x:me.x,y:1.1,z:me.z,end:cast.point,endY:.85,flying:me.flying,facing:me.facing,siege:false};
   for(const renderer of [left,right])renderer.event(event,null);
  }
  for(const renderer of [left,right])renderer.render();
  assert.deepEqual(draws(b.scene),draws(a.scene),`${hero} skill at ${age}s`);
  const grenade = (scene:THREE.Scene) => {
   const group=scene.children.find(child=>child instanceof THREE.Group)!;
   return {visible:group.visible,position:group.position.toArray(),rotation:group.quaternion.toArray(),scale:group.scale.toArray()};
  };
  assert.deepEqual(grenade(b.scene),grenade(a.scene),`${hero} grenade pose at ${age}s`);
  assert.deepEqual(b.emitted,a.emitted,`${hero} skill emissions at ${age}s`);
  const presented=right.visualState();
  if(hero==='swann')assert.equal(presented.shields,age<5?1:0);
  if(hero==='raynor'&&age===.12)assert.deepEqual(presented.beamWidths,[.42,.13]);
  if(hero==='tychus'&&age===.43)assert.deepEqual([presented.grenadeVisible,presented.grenadeScale],[true,1.6]);
  if(hero==='yamato_battlecruiser'&&age===1.15)assert.deepEqual(presented.beamWidths,[.85,.22]);
 }
}
