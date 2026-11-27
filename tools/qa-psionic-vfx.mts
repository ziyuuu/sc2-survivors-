import assert from 'node:assert/strict';
import * as THREE from 'three';
import {scenario} from '../preview/protoss-psionic-20261126/scenarios';
import {PSIONIC_CARDS,type PsionicShort} from '../src/data/protoss-psionic';
import {PsiInk} from '../src/render/effects/psionic-ribbons';
import {drawCardBattle} from '../src/render/effects/psionic-card-art';
import {handPose} from '../src/render/effects/psionic-hand';
import {cues} from '../src/simulation/combat/psionic-presentation';
const ink=new PsiInk(new THREE.Scene()),camera=new THREE.PerspectiveCamera();camera.position.set(0,15,-18);camera.updateMatrixWorld();
const missing:string[]=[];let peak=0;
for(const card of PSIONIC_CARDS){
 const report:number[]=[];
 for(const rank of [0,1,2,3]){
  const {world:w}=scenario({id:card.id,rank,cargo:'solo'},'');let visible=0;
  for(let tick=1;tick<=720;tick++){
   w.step();if(tick===33&&['W08','B08'].includes(card.short))w.issueMove({x:0,z:-13});
   if(tick%6)continue;
   const s=new Set<PsionicShort>();ink.begin(camera);drawCardBattle(ink,w,p=>w.terrain?.height(p)??0,rank===1,()=>true,s);ink.finish();
   if(s.has(card.short))visible++;peak=Math.max(peak,ink.used);assert.ok(!ink.clipped);
  }
  if(!rank)assert.equal(visible,0,card.id+' control');
  else if(!visible)missing.push(card.id+' / '+rank);
  report.push(visible);
 }
 console.log(card.short,report.join('/'));
}
assert.deepEqual(missing,[]);console.log('peak vertices',peak);
for(const rank of [1,2,3]){
 const {world:w}=scenario({id:'PSI-P04',rank,cargo:'air'},'');w.issueMove({x:0,z:-7});w.advance(10);
 const state=JSON.stringify(w.captureRun());ink.begin(camera);const seen=new Set<PsionicShort>();drawCardBattle(ink,w,()=>0,true,()=>true,seen);assert.ok(seen.has('P04'));
 assert.ok(!cues(w).some(e=>e.phase==='cleave'||e.card==='P04'&&e.phase==='hit'));assert.equal(JSON.stringify(w.captureRun()),state);
}
const poses=[.1,.65,1.1].map(t=>handPose([0,0,0],t,0));assert.equal(poses[0].fingers.length,5);assert.notDeepEqual(poses[0].wrist,poses[1].wrist);assert.notDeepEqual(poses[1].palm,poses[2].palm);

{
 const {world:w}=scenario({id:'PSI-O01',rank:1,cargo:'solo'},'');
 w.advance(.15);const roster=()=>w.allies().filter(u=>u.psi?.quantum),q=roster()[0],friend=w.allies().find(u=>!u.temporary)!,enemy=[...w.entities.values()].find(e=>e.team==='enemy')!;
 assert.equal(roster().length,3);const life=()=>q.hp+(q.shield??0),original=life();
 const hit=()=>w.hit(q,10,[],1,'zerg',0,0,enemy.id);hit();assert.equal(life(),original);
 w.expedition.psionic!.active=120;w.step();assert.equal(roster().length,4);w.expedition.psionic!.active=240;w.step();assert.equal(roster().length,5);assert.equal(roster()[0].id,q.id);
 w.expireUnit(friend);hit();assert.ok(life()<original);assert.equal(cues(w).filter(e=>e.phase==='wound').length,1);
 w.addFamilyMember('stalker',{x:0,z:1});const exposed=life();hit();assert.equal(life(),exposed);
 const check=w.captureRun();w.restoreRun(check);assert.equal(cues(w).length,0);assert.equal(roster().length,5);
}
{
 const {world:w}=scenario({id:'PSI-P04',rank:3,cargo:'solo'},'');w.advance(8);
 const events=cues(w).filter(e=>e.card==='P04');const swing=events.find(e=>e.phase==='cleave');assert.ok(swing);
 assert.equal(events.filter(e=>e.phase==='cleave'&&e.at===swing.at).length,1);
 assert.ok(events.filter(e=>e.phase==='hit'&&e.at===swing.at).length>=2);assert.equal(swing.radius,4);
}
{
 const {world:w}=scenario({id:'PSI-N03',rank:3,cargo:'solo'},'');w.advance(.1);const source=[...w.entities.values()].find(e=>e.team==='enemy')!,unit=w.allies()[0];
 w.expedition.psionic!.pool=.1;w.hit(unit,3,[],1,'zerg',0,0,source.id);w.hit(unit,3,[],1,'zerg',0,0,source.id);w.step();
 assert.equal(cues(w).filter(e=>e.card==='N03'&&e.phase==='pulse').length,1);
}
