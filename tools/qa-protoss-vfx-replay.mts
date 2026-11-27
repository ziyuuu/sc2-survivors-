import assert from 'node:assert/strict';
import * as THREE from 'three';
import {scenario} from '../preview/protoss-psionic-20261126/scenarios';
import {PSIONIC_CARDS,type PsionicShort} from '../src/data/protoss-psionic';
import {drawCardBattle} from '../src/render/effects/psionic-card-art';
import {PsiInk} from '../src/render/effects/psionic-ribbons';
import {PsionicScene} from '../src/render/effects/psionic-scene';
import {psiDodge} from '../src/simulation/combat/psionic-defense';
import {cues} from '../src/simulation/combat/psionic-presentation';
import type {World} from '../src/simulation/world';

const ink=new PsiInk(new THREE.Scene());
const camera=new THREE.PerspectiveCamera();
camera.position.set(0,15,-18);
camera.updateMatrixWorld();
function draw(w:World,low:boolean){
 const cards=new Set<PsionicShort>();
 ink.begin(camera);
 drawCardBattle(ink,w,p=>w.terrain?.height(p)??0,low,()=>true,cards);
 ink.finish();
 assert.equal(ink.clipped,false);
 return cards;
}
function digest(w:World){
 return {
  time:w.time, shots:w.stats.shots, kills:w.stats.kills, damage:w.stats.damage,
  units:[...w.entities.values()].map(e=>[e.id,e.hp,e.shield,e.energy,e.x,e.z,e.attackTarget]),
  branch:w.captureRun().state.expedition.psionic
 };
}
for(const card of PSIONIC_CARDS){
 const {world:w}=scenario({id:card.id,rank:2,cargo:'solo'},'');
 w.advance(1);
 const checkpoint=w.captureRun();
 // Compare continuous combat, a clean resume, and drawing during the same resume.
 w.advance(1.5);
 const uninterrupted=digest(w);
 w.restoreRun(checkpoint);
 w.paused=false;
 w.advance(1.5);
 const expected=digest(w);
 assert.deepEqual(expected,uninterrupted,card.id+' 读档改变了后续战果');
 w.restoreRun(checkpoint);
 assert.equal(cues(w).length,0,card.id+' 读档重播了旧瞬发');
 w.paused=false;
 const beforeDraw=w.captureRun();
 draw(w,false);
 draw(w,true);
 assert.deepEqual(w.captureRun(),beforeDraw,card.id+' 静态绘制写入了存档');
 for(let i=0;i<90;i++){
  w.step();
  if(i%6===0)draw(w,i%12===0);
 }
 assert.deepEqual(digest(w),expected,card.id+' 绘制改变了同一读档的后续战果');
}
console.log('45 张牌连续战斗、读档续战、高低档交替绘制三组结果相同');

for(const [rank,expectedSize] of [[1,3],[2,4],[3,5]]){
 const {world:w}=scenario({id:'PSI-O01',rank,cargo:'solo'},'');
 w.advance(.65);
 const evidence=new PsionicScene(new THREE.Scene());
 const unitIds=()=>w.allies().filter(u=>u.psi?.quantum).map(u=>u.id);
 const ids=unitIds();
 assert.equal(new Set(ids).size,expectedSize);
 const checkpoint=w.captureRun();
 const q=w.entities.get(ids[0])!;
 const allies=w.allies().filter(u=>!u.temporary);
 assert.ok(allies.length>0);
 assert.equal(psiDodge(w,q,true),true);
 assert.equal(evidence.quantumProtection(w),1);
 for(const u of allies)w.expireUnit(u);
 assert.equal(psiDodge(w,q,true),false);
 w.advance(.09);
 const halfway=evidence.quantumProtection(w);
 assert.ok(halfway>0&&halfway<1,'解庇护的相位过渡');
 w.advance(.13);
 assert.equal(evidence.quantumProtection(w),0);
 w.restoreRun(checkpoint);
 assert.deepEqual(unitIds(),ids);
 assert.equal(evidence.quantumProtection(w),1);
 assert.equal(psiDodge(w,w.entities.get(ids[0])!,true),true);
 assert.equal(cues(w).length,0);
}
console.log('量子 3／4／5 人、真免伤、暴露过渡、读档恢复身份与庇护通过');
