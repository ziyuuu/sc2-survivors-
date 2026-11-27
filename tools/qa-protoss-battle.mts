import assert from 'node:assert/strict';
import {scenario} from '../preview/protoss-psionic-20261126/scenarios';
import {PSIONIC_CARDS} from '../src/data/protoss-psionic';
import {PROTOSS_SIX} from '../src/data/protoss-six';
import {validatePsionic} from '../src/simulation/combat/psionic-state';

for(const unit of PROTOSS_SIX){
 const {world:w}=scenario({id:'PSI-W01',rank:0,cargo:'solo'},unit);
 const t=w.allies()[0];assert.equal(t.unitType,unit);const enemyVital=()=>[...w.entities.values()].filter(e=>e.team==='enemy').reduce((n,v)=>n+v.hp+(v.shield??0),0);const base=enemyVital();
 w.advance(3);const snap=w.captureRun();w.advance(2);
 const end=w.stats.damage;w.restoreRun(snap);w.paused=false;w.advance(2);assert.equal(w.stats.damage,end);
 w.advance(5);assert.ok(enemyVital()<base,unit+' 没有实际伤害');
 assert.ok(w.issueMove({x:0,z:-9}));w.advance(2);assert.ok(w.anchor.z<0);
 console.log(unit,w.stats.shots,w.stats.damage.toFixed(1));
}
for(const c of PSIONIC_CARDS){
 const rows=[];
 for(const rank of [0,1,2,3]){
  const {world:w}=scenario({id:c.id,rank,cargo:'solo'},'');
  if(['W08','B08'].includes(c.short)){w.advance(.55);assert.ok(w.issueMove({x:0,z:-13}));w.advance(11.45);}else w.advance(12);validatePsionic(w.expedition.psionic,'protoss');assert.ok(Number.isFinite(w.stats.damage));
  if(rank)assert.equal(w.expedition.psionic!.ranks[c.id],c.purchase==='orange'?1:rank);
  const hits=w.expedition.psionic!.log.filter(e=>e.id===c.short);
  if(rank)assert.ok(hits.some(e=>e.amount>0),c.id+' '+rank+' 未观察到实际效果');
  else assert.equal(hits.length,0,c.id+' 基础对照触发了未购卡效果');
  rows.push([rank,Math.round(w.stats.damage),hits.length]);
 }
 console.log(c.id,JSON.stringify(rows));
}
