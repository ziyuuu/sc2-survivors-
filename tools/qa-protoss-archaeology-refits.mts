import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {ARC_FORMS,type ArcId} from '../src/data/protoss-archaeology';
import type {FamilyId} from '../src/data/races';
import {applyArc} from '../src/simulation/progression/archaeology-acquisition';

// Each pair gets the same seed, starting positions and target stats. Measure
// losses on the targets so multi-hit weapons, delayed damage and armor count.
const targets=['ground','pack','air'] as const;
type Target=typeof targets[number]|'light-pack';
function fight(family:FamilyId,card:ArcId,rank:number,target:Target,escort=false){
 const w=new World({race:'protoss',seed:1130,waves:false,sandbox:true,initial:[],terrain:false,obstacles:[]});
 w.start();w.entities.clear();w.pods=[];w.expedition.ledger=[];
 w.missions.enabled=w.encounters.enabled=false;
 for(const group of w.expedition.building!.groups)group.enabled=false;
 w.anchor={x:0,z:0,facing:0};w.trail=[{x:0,z:0}];
 w.expedition.familySlots=escort?[family,'stalker']:[family];
 const u=w.addFamilyMember(family,{x:0,z:0});
 for(let i=0;i<rank;i++)assert.ok(applyArc(w,card));
 const ally=escort?w.addFamilyMember('stalker',{x:-1.3,z:0}):undefined;
 const light=target==='light-pack',spacing=light?.7:.95;
 const foes=Array.from({length:target==='ground'?1:light?12:6},(_,i)=>{
  const x=(i%3-1)*spacing,z=3.6+Math.floor(i/3)*spacing;
  const t=w.addUnit(target==='air'?'corruptor':light?'zergling':'roach','zerg',x,z);
  t.x=x;t.z=z;t.prev={x,z};t.hp=t.maxHp=100000;t.maxShield=t.shield=0;
  t.armor=light?0:2;t.stoppedUntil=t.nextShotAt=600;t.specialReady=600;
  return t;
 });
 w.hash.rebuild(w.entities.values());w.advance(30);
 assert.equal(w.tick,1800);assert.equal(u.rank,1);assert.equal(u.hp,u.maxHp);
 assert.ok(foes.every(t=>t.hp>0));
 return {dps:+(foes.reduce((sum,t)=>sum+t.maxHp-t.hp,0)/w.time).toFixed(1),
  vitals:Math.round(u.maxHp+(u.maxShield??0)),allyRounds:ally?.shotSequence??0};
}
const json=process.argv.includes('--json');
for(const form of ARC_FORMS){
 if(process.argv.includes('--wrathwalker')&&form.id!=='wrathwalker')continue;
 const family=form.family as FamilyId,card=form.card as ArcId;
 const rows=targets.map(target=>[0,1,2,3].map(rank=>fight(family,card,rank,target)));
 if(json){
  console.log(JSON.stringify({name:form.name,card,family,ground:rows[0],pack:rows[1],air:rows[2],
   ...(family==='sentry'?{escort:[0,1,2,3].map(r=>fight(family,card,r,'ground',true))}:{}),
   ...(family==='colossus'?{light:[0,1,2,3].map(r=>fight(family,card,r,'light-pack'))}:{})}));
  continue;
 }
 console.log(form.name,rows.map((rs,i)=>targets[i]+' '+rs.map(r=>r.dps).join('/')).join(' | '),
  '| HP+S',rows[0].map(r=>r.vitals).join('/'));
 if(family==='sentry')console.log('哨兵/激励者＋追猎者', [0,1,2,3].map(r=>fight(family,card,r,'ground',true)));
 if(family==='colossus')console.log('巨像/天罚行者，对12只轻甲跳虫', [0,1,2,3].map(r=>fight(family,card,r,'light-pack').dps));
}
