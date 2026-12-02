/** Run one serial suite. Its compact resumable rows are scratch, never release artifacts. */
import fs from 'node:fs';
import path from 'node:path';
import {encounterVersion,completedKeys} from './lib/nine-encounter-journal.mts';
import {baseCells,branches,holdout,seeds,type Cell} from './lib/nine-encounter-setup.mts';
import {encounter,type StudyField} from './lib/nine-encounter-combat.mts';

const suite=process.argv[2]??'pilot',dir=process.env.SC2_ENCOUNTER_OUTPUT??'reports/local/nine-encounter';
const version=encounterVersion(['tools/qa-nine-encounter.mts']);
type Trial={cell:Cell;field:StudyField;stride:number;seconds?:number};
const trials:Trial[]=[];
const common=(branch:Cell['branch'],seed:number):Cell=>({branch,seed,points:12,difficulty:'normal',alt:false,kit:true});
const add=(cell:Cell,field:StudyField='mixed',stride=6,seconds?:number)=>trials.push({cell,field,stride,seconds});
if(suite==='base')for(const cell of baseCells())add(cell);
else if(suite==='pilot')for(const branch of branches)add(common(branch,17));
else if(suite==='precision')for(const branch of branches)for(const stride of [6,3,1])add(common(branch,17),'mixed',stride,45);
else if(suite==='holdout')for(const branch of branches)for(const seed of [seeds[0],...holdout])add(common(branch,seed));
else if(suite==='vitals')for(const branch of ['zerg-swarm','zerg-evolution'] as const)for(const seed of seeds)add(common(branch,seed),'endurance');
else if(suite==='diagnostics')for(const branch of branches)for(const seed of seeds){
 for(const field of ['single','air','ground'] as const)add(common(branch,seed),field,1);
 for(const field of ['pressure','endurance'] as const)add(common(branch,seed),field);
 for(const points of [0,3,6,9])add({...common(branch,seed),points},'single',1);
}
else throw Error('Unknown suite '+suite);
fs.mkdirSync(dir,{recursive:true});
const key=(t:Trial)=>[t.cell.branch,t.cell.seed,t.cell.points,t.cell.difficulty,+t.cell.alt,+t.cell.kit,t.cell.orange??0,t.field,t.stride,t.seconds??0].join('/');
const out=path.join(dir,version+'.jsonl'),done=completedKeys(out);
let ran=0,seen=0;const start=Date.now();
for(const t of trials){
 seen++;const id=key(t);if(done.has(id))continue;
 const began=Date.now(),row=encounter(t.cell,t.field,t.stride,t.seconds);
 if(!Number.isFinite(row.dps)||!Number.isFinite(row.hpTime)||row.formalStart<1)throw Error('Invalid row '+id);
 fs.appendFileSync(out,JSON.stringify({key:id,ms:Date.now()-began,rssMiB:Math.round(process.memoryUsage.rss()/1048576),...row})+'\n');
 done.add(id);ran++;
 if(suite==='pilot'||suite==='precision'||ran%12===0)console.log(suite,seen+'/'+trials.length,id,'elapsed',Math.round((Date.now()-start)/1000)+'s');
}
console.log(suite,'complete',trials.length,'requested,',ran,'new rows,',version);
