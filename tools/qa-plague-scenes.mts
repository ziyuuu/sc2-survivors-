import assert from 'node:assert/strict';
import {PLAGUE_CARDS} from '../src/data/zerg-plague';
import {plagueScenario,readScene} from '../preview/zerg-plague-20261124/scenarios';
import {readOption} from '../preview/zerg-plague-20261124/options';
const failures:string[]=[];let tested=0;
for(const c of PLAGUE_CARDS.filter(c=>!process.env.PLAGUE_CARDS||process.env.PLAGUE_CARDS.split(',').includes(c.short))){
 for(const r of (process.env.PLAGUE_RANK?[Number(process.env.PLAGUE_RANK)]:[0,1,2,3])){
  const args=readOption(new URLSearchParams({card:c.id,rank:String(r)})),scene=plagueScenario(args),w=scene.world;
  for(let n=0;n<(r?120:1);n++){w.advance(.5);if((w.expedition.plague?.totals[c.short]??0)>0)break;}
  const reading=readScene(w,scene);const actual=reading.totals[c.short]??0;
  if(r?!actual:actual)failures.push(c.short+'/'+r);else tested++;
  const saved=w.captureRun();try{w.restoreRun(saved);}catch(error){console.error(c.short,r,JSON.stringify(Object.keys(w.expedition.plague?.converted??{}).map(id=>{const u=w.entities.get(+id);return {id,owner:u?.owner,hp:u?.hp,tier:u?.enemyTier,temp:u?.temporary,death:u?.deadAt};})));throw error;}w.paused=false;w.advance(.1);
  if(process.env.PLAGUE_RANK)console.log(c.short,r,actual,reading.time.toFixed(1));
 }
}
console.log(JSON.stringify({tested,failures}));assert.deepEqual(failures,[]);
