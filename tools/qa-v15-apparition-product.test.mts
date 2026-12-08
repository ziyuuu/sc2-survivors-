import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as THREE from 'three';
import type {World as GameWorld} from '../src/simulation/world';
import type {EquipmentSlot} from '../src/simulation/starship/types';

assert.ok(process.env.SC2_V15_PROJECTION_SOURCE,'Point SC2_V15_PROJECTION_SOURCE at the isolated patched source directory');
const source=pathToFileURL(path.resolve(process.env.SC2_V15_PROJECTION_SOURCE)+path.sep);
const from=(file:string)=>import(new URL('src/'+file+'.ts',source).href);
const [
 {World},{RunSession},{campaignTerrain,chooseCampaignMap},plan,inventory,{ATTRIBUTE_SLOTS},migration,
 {tickEquipmentRecall},{equipmentApparition},{applyUnity},{tickProjections},{AnimatedBatch},{BattleRenderer},
] = await Promise.all(['simulation/world','app/run-session','data/campaign-map','app/unit-apparition-plan',
 'simulation/starship/inventory','simulation/starship/types','simulation/persistence/run-snapshot','simulation/starship/recall',
 'render/units/equipment-apparition','simulation/progression/unity-acquisition','simulation/combat/unity-projections',
 'render/units/animated-batch','render/scene/battle-renderer'].map(from));

function outfit(w:GameWorld,template:string,slot:EquipmentSlot,polluted=false){
 const a=w.starship.account,location=a.run&&!a.run.ended?{kind:'backpack',run:a.run.id}:{kind:'warehouse'};
 const g=inventory.grantEquipment(a,{template,race:w.expedition.race,slot,polluted},'projection-qa:'+a.serial,location);
 assert.ok(g.ok);
 if(template==='set.advanced.phantom.4')g.value.affixes=g.value.affixes.map((a:any,i:number)=>({...a,key:['critDamage','range','attack'][i]}));
 if(polluted){a.dust=100_000;assert.ok(inventory.cleanseEquipment(a,g.value.id).ok);}
 const result=w.equipItem(g.value.id,slot);
 assert.ok(result.ok,result.ok?'':result.error);
}
function setup(race:'terran'|'protoss'='terran',equip?:(w:GameWorld)=>void){
 const seed=7,map=chooseCampaignMap(seed),w=new World({seed,race,difficulty:'easy',terrain:campaignTerrain(map)}) as GameWorld;
 w.starship.enabled=true;
 if(w.starship.account.tutorial)w.starship.account.tutorial.status='completed';
 equip?.(w);
 const s=new RunSession(w,null,{run:null,savedAt:0,notice:'',memoryOnly:true});
 const ticket=s.prepareNewRun(race,'easy',w.permanentProfile.activePresetFor(race),null,map);
 assert.ok(s.commitNewRun(ticket.id,'qa','qa'));
 return w;
}
const alpha=(w:GameWorld,kind:string)=>[...w.starship.projections].filter(([,p])=>p.kind===kind)
 .map(([id])=>equipmentApparition(w,id)?.opacity);

test('new and restored Terran with ordinary gear can omit alpha; older, unknown and diagnostic runs retain it',()=>{
 const w=setup('terran',w=>outfit(w,'module.supply.3','logistics'));
 assert.equal(plan.newRunNeedsUnitApparitions(w,'terran',true),false);
 assert.equal(plan.newRunNeedsUnitApparitions(w,'terran',false),true);
 assert.equal(plan.worldNeedsUnitApparitions(w),false);
 const snapshot=w.captureRun();
 assert.equal(plan.snapshotNeedsUnitApparitions(snapshot),false);
 const legacy=migration.migrateRun({...snapshot,schema:31});
 assert.equal(legacy.schema,32);
 assert.equal(plan.snapshotNeedsUnitApparitions(legacy),true);
 assert.equal(plan.snapshotNeedsUnitApparitions({...snapshot,autoWaves:false}),true);
 assert.equal(plan.snapshotNeedsUnitApparitions({...snapshot,config:{...snapshot.config,contentPlan:undefined}}),true);
});

test('real four-piece phantom weapon produces two alpha bodies',()=>{
 const w=setup('terran',w=>{for(const slot of ATTRIBUTE_SLOTS.slice(0,4))outfit(w,'set.advanced.phantom.4',slot);});
 assert.equal(plan.snapshotNeedsUnitApparitions(w.captureRun()),true);
 const u=w.allies()[0],p=w.freePosition('zergling',{x:u.x,z:u.z+2},0,2);
 assert.ok(p);
 const e=w.addUnit('zergling','zerg',p.x,p.z);
 e.hp=e.maxHp=1e6;e.armor=0;
 assert.ok(w.hasAttackLine(u,e));
 u.shotInterval=u.attackPeriod;w.starship.account.rng=1;
 w.fire(u,e);
 assert.ok(e.hp<e.maxHp,'Native weapon must land before observing phantom');
 assert.deepEqual(alpha(w,'phantom'),[.7,.7]);
});

test('real phase death, saved recovery and both restored alpha bodies retain the pass',()=>{
 const w=setup('terran',w=>outfit(w,'module.phase.5','control',true)),u=w.allies()[0];
 w.hit(u,1e12,[],1,'zerg',0,1);
 assert.equal(w.starship.life.pending.get(u.id)?.source,'phase');
 const snapshot=w.captureRun();
 assert.equal(plan.snapshotNeedsUnitApparitions(snapshot),true);
 const copy=setup();copy.restoreRun(snapshot);
 assert.deepEqual(alpha(copy,'phase'),[.7,.7]);
 assert.equal(plan.worldNeedsUnitApparitions(copy),true);
});

test('the same run enables alpha after legal intermission equip and actual lagged recall',()=>{
 const w=setup();
 assert.equal(plan.worldNeedsUnitApparitions(w),false);
 w.endStage();assert.equal(w.phase,'reward');
 outfit(w,'special.recall.4','defense3');
 assert.equal(plan.worldNeedsUnitApparitions(w),true);
 for(let i=0;i<4&&w.phase==='reward';i++)assert.ok(w.skipReward());
 assert.equal(w.phase,'battle');
 const u=w.allies()[0],p=Array.from({length:16},(_,i)=>i*Math.PI/8)
  .map(a=>w.freePosition(u.unitType,{x:w.anchor.x+18*Math.cos(a),z:w.anchor.z+18*Math.sin(a)},0,2))
  .find(p=>p&&Math.hypot(p.x-w.anchor.x,p.z-w.anchor.z)>16);
 assert.ok(p);
 Object.assign(u,p,{prev:{...p}});
 tickEquipmentRecall(w);w.time+=2.1;tickEquipmentRecall(w);
 assert.deepEqual(alpha(w,'recall'),[.7]);
 assert.ok(Math.hypot(u.x-w.anchor.x,u.z-w.anchor.z)<=4);
});

test('Protoss active unity spirit never enters the Terran opt-out',()=>{
 const w=setup('protoss');
 assert.ok(w.addFamilyMember('stalker',w.anchor,1));
 assert.ok(applyUnity(w,'UNI-N01'));tickProjections(w);
 assert.ok(w.expedition.unity?.spirits.length);
 assert.equal(plan.worldNeedsUnitApparitions(w),true);
 assert.equal(plan.snapshotNeedsUnitApparitions(w.captureRun()),true);
});

test('retained transparent clone keeps its render sort inputs, shared buffer and pending state through retries',()=>{
 const scene=new THREE.Scene(), ordinary=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial(),2);
 scene.add(ordinary);
 const batch=Object.assign(Object.create(AnimatedBatch.prototype),{meshes:[ordinary],apparitionMeshes:[],apparitionsAttached:false});
 const view=Object.assign(Object.create(BattleRenderer.prototype),{scene,gpu:new Map([['marine',batch]]),
  world:{starship:{enabled:true}},screenWarmed:new Set(),unitApparitionsEnabled:false,unitApparitionsUnprepared:false});
 view.setUnitApparitionDemand(true);
 const [mesh]=batch.apparitionMeshes;
 const ordering=[mesh.id,mesh.renderOrder,mesh.position.z];
 assert.equal(mesh.parent,scene);assert.equal(mesh.instanceMatrix,ordinary.instanceMatrix);
 assert.equal(mesh.material.transparent,true);assert.equal(ordinary.material.transparent,false);
 assert.equal(view.unitApparitionsMissing,true);
 view.setUnitApparitionDemand(false);
 assert.deepEqual(batch.allMeshes,[ordinary]);assert.equal(mesh.parent,null);
 view.setUnitApparitionDemand(true);
 assert.deepEqual([mesh.id,mesh.renderOrder,mesh.position.z],ordering);
 assert.equal(batch.apparitionMeshes[0],mesh);
 assert.equal(view.unitApparitionsMissing,true,'An interrupted first warm cannot mark the reattached clone ready');
 view.screenWarmed.add(mesh);
 view.confirmUnitApparitionPreparation();
 assert.equal(view.unitApparitionsMissing,false);
 view.setUnitApparitionDemand(false);
 view.setUnitApparitionDemand(true);
 assert.equal(view.unitApparitionsMissing,false,'The same confirmed GPU object can be reused');
});
