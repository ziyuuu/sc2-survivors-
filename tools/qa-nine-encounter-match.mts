/** Replay only the 300s pairs in which the changed unit, equipment or orange also changed a purple. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type {BuildCardId} from '../src/simulation/progression/build-progress';
import {baseCells,prepare,type Cell} from './lib/nine-encounter-setup.mts';
import {encounter} from './lib/nine-encounter-combat.mts';
import {completedKeys,encounterVersion} from './lib/nine-encounter-journal.mts';

const dir=process.env.SC2_ENCOUNTER_OUTPUT??'reports/local/nine-encounter';
const preflight=process.argv.includes('--check-setup');
const byGroup=new Map<string,Cell[]>();
for(const c of baseCells().filter(c=>c.points===12)){
 const id=c.branch+'/'+c.seed;
 if(!byGroup.has(id))byGroup.set(id,[]);
 byGroup.get(id)!.push(c);
}
const version=encounterVersion(['tools/qa-nine-encounter-match.mts']);
const out=path.join(dir,'matched-'+version+'.jsonl');
fs.mkdirSync(dir,{recursive:true});
const done=completedKeys(out);
const key=(c:Cell)=>[c.branch,c.seed,12,c.difficulty,+c.alt,+c.kit,c.orange??0,'mixed',6,0].join('/');
const purple=(c:Cell)=>prepare(c).nodes.slice(0,3) as BuildCardId[];
const same=(a:BuildCardId[],b:BuildCardId[])=>a.length===b.length&&a.every((v,i)=>v===b[i]);
let checked=0,corrections=0;
for(const [group,cells] of byGroup){
 const primary=cells.find(c=>c.difficulty==='normal'&&!c.alt&&c.kit&&!c.orange)!;
 const requested=purple(primary);
 assert.equal(requested.filter(Boolean).length,3);
 for(const c of cells){
  checked++;
  const id=key(c),original=purple(c);
  if(same(original,requested))continue;
  const input={...c,matchedNodes:requested};
  corrections++;
  if(done.has(id)&&!preflight)continue;
  if(preflight){assert.deepEqual(purple(input),requested,group+' '+id);continue;}
  const start=Date.now(),row=encounter(input,'mixed',6);
  assert.deepEqual(row.nodes.slice(0,3),requested,id);
  fs.appendFileSync(out,JSON.stringify({...row,c,key:id,originalNodes:original,ms:Date.now()-start,rssMiB:Math.round(process.memoryUsage.rss()/1048576)})+'\n');
  done.add(id);
 }
 if(!preflight)console.log('matched',group,'reviewed',checked,'replays',corrections);
}
console.log(preflight?'Matched shop preflight':'Matched shop replays',checked,'reviewed,',corrections,'conditioned',version);
