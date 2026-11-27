import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {scenario} from '../preview/protoss-psionic-20261126/scenarios';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';

// Durable opponents keep the same units in contact for a comparison of real combat clocks.
for(const formation of ['boss','ground','elite','mixed'] as const){
 const {world:w}=scenario({id:'PSI-G01',rank:1,cargo:formation==='boss'?'boss':'solo'},'');
 for(const card of ['PSI-N01','PSI-G02','PSI-N08','PSI-P06','PSI-O03'] as const)assert.ok(applyPsionic(w,card));
 for(const [i,unit] of (['supplicant','disruptor','reaver','tempest','mothership'] as const).entries())w.addFamilyMember(unit,{x:(i-2)*1.2,z:-1});
 if(formation==='mixed')for(let i=0;i<4;i++)w.addUnit('mutalisk','zerg',i-2,6);
 const enemies=[...w.entities.values()].filter(v=>v.team==='enemy');
 for(const e of enemies){e.hp=e.maxHp=90000;e.weaponDamage=1;}
 if(formation==='elite')enemies[0].enemyTier='elite';
 const remaining=()=>enemies.reduce((n,v)=>n+v.hp+(v.shield??0),0);
 const initial=remaining(),start=performance.now();let blood=0,shield=0,revives=0,seen=0;
 for(let second=0;second<120;second++){
  const since=w.time;w.advance(1);
  for(const r of w.expedition.psionic!.log.filter(r=>r.at>since)){
   if(r.id==='G02')blood+=r.amount;
   if(r.id==='N01')shield+=r.amount;
   if(r.id==='N05')revives++;
   if(r.id==='O03')seen++;
  }
 }
 assert.ok(initial>remaining()&&w.time>=119.99&&seen>0);
 console.log(JSON.stringify({formation,seconds:w.time,damage:Number((initial-remaining()).toFixed(1)),blood:Number(blood.toFixed(1)),n01Shield:Number(shield.toFixed(1)),revives,activeSeconds:Number(w.expedition.psionic!.active.toFixed(2)),cpuElapsedMs:Math.round(performance.now()-start)}));
}
