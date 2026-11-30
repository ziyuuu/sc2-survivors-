import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {AnimationClip} from 'three';
import {mapAnimations} from '../src/render/loaders/animations';
import assets from '../deploy/runtime/protoss-archaeology-assets.json';

function model(id:string){
 const asset=assets.find(a=>a.id===id);
 assert.ok(asset);
 const bytes=readFileSync(asset.gitPath);
 return JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
}
test('Dragoon body retains its diffuse armor, blue emission and inverted team light mask',()=>{
 const glb=model('model.arc.dragoon');
 const skin=glb.materials.find((m:{name:string})=>m.name==='Dragoon2#0');
 const layer=skin.extras.sc2.layers.find((l:{role:string})=>l.role==='emissive2');
 assert.notEqual(skin.pbrMetallicRoughness.baseColorTexture.index,skin.emissiveTexture.index);
 assert.equal(layer.invert,true);
 assert.notEqual(layer.index,skin.emissiveTexture.index);
 const [r,g,b]=layer.teamEmission;
 assert.ok(b>g&&g>r&&r>0);
});
test('the guardian takes its two-handed strike from its own original skeleton',()=>{
 const glb=model('model.arc.stone-guardian');
 const actions=mapAnimations(glb.animations.map((a:{name:string})=>new AnimationClip(a.name,2,[])),'arc.stone-guardian');
 assert.equal(actions.attack?.name,'Spell');
 const strike=glb.animations.find((a:{name:string})=>a.name===actions.attack?.name);
 const joints=strike.channels.map((c:{target:{node:number}})=>glb.nodes[c.target.node].name);
 for(const name of ['Bicep_Left','Bicep_Right','Forearm_Left','Forearm_Right'])assert.ok(joints.includes(name));
});
