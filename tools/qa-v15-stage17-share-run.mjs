import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const [rootArg,edition,sourceName,order]=process.argv.slice(2);
assert.ok(['main','compact'].includes(edition) && ['AB','BA'].includes(order));
assert.match(sourceName,new RegExp('^'+edition+'-7-[0-9]+$'));
const base=await fs.realpath('reports/local/v15-stage17-20261208'),source=await fs.realpath(path.join(base,sourceName));
assert.equal(path.dirname(source),base);
const release=JSON.parse(await fs.readFile(path.join(rootArg,'web-release.json'),'utf8'));
const history=JSON.parse(await fs.readFile(path.join(source,'campaign.json'),'utf8'));
assert.deepEqual(release,history.release);assert.equal(history.seed,7);assert.equal(history.edition,edition);
const input=await fs.readFile(path.join(source,'natural-stage16-end.json'));
const digest=createHash('sha256').update(input).digest('hex');
const rows=['title','same-checkpoint','pair-A-windows'].map(label=>{
  const row=history.rows.find(r=>r.label===label);assert.ok(row,label);return row;
});
assert.equal(digest,rows[1].sha256);
const pair=[];
for(const arm of order) {
  const mode=arm==='A'?'control':'shared',name=edition+'-7-'+Date.now(),work=path.join(base,name);
  await fs.mkdir(work);
  await fs.writeFile(path.join(work,'campaign.json'),JSON.stringify({edition,seed:7,release,rows}));
  await fs.writeFile(path.join(work,'natural-stage16-end.json'),input);
  console.log(JSON.stringify({role:mode,caseName:name,input:digest}));
  const child=spawn(process.execPath,['--import','tsx','tools/qa-v15-natural-browser.mts',rootArg,edition,release.appBuildId,'7','stage17-reopen',name],
    {stdio:'inherit',windowsHide:true,env:{...process.env,SC2_V15_STAGE17_SUBMISSIONS:'0',SC2_V15_STAGE17_SHARE:mode}});
  await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(Error('Trial exited '+code)));});
  const game=JSON.parse(await fs.readFile(path.join(work,'campaign.json'),'utf8'));
  const find=label=>{const r=game.rows.findLast(x=>x.label===label);assert.ok(r,label);return r;};
  const current=find('pair-B-windows'),trial=current.streamTrial, win=current.windows.find(w=>w.label==='combat');
  assert.equal(game.rows.at(-1).label,'pair-closed');
  assert.deepEqual(current.states,rows[2].states);
  assert.deepEqual([current.firstHit.tick,current.firstHit.source,current.firstHit.target],[90387,4295,20343]);
  assert.equal(trial.mode,mode);assert.ok(trial.byteChecks>0 && trial.tableCount>0 && trial.frameSamples.length>=12);
  const pix=trial.pixels;assert.ok(pix.varied>1000);assert.equal(pix.controlDifferent,0);
  assert.equal(pix.different,0);assert.equal(new Set(pix.draws).size,1);assert.equal(new Set(pix.triangles).size,1);
  const sums={};for(const key of ['total','streams','bytes','draws','apiDraws','emptyDraws'])
    sums[key]=trial.frameSamples.reduce((s,r)=>s+r[key],0);
  const row={arm,mode,name,readMs:find('pair-B-legal-import').readMs,samples:trial.frameSamples.length,sums,
    frame:win.frameMs,wall:win.wallMs,seconds:win.simSeconds,over50:win.over50,over52:win.over52,over100:win.over100,
    near50:win.near50,debt:win.backlogMs,discard:win.discardedBacklogMs,draw:win.draws,triangles:win.triangles,
    submit:win.submitMs,states:current.states.length,byteChecks:trial.byteChecks,pix};
  pair.push(row);console.log(JSON.stringify({result:row}));
}
console.log(JSON.stringify({order,edition,pair}));
