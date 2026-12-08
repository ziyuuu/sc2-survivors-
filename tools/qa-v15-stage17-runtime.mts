import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import type {Page} from '@playwright/test';
import {installStage17Probe} from './qa-v15-stage17-probe.mjs';

const execute = promisify(execFile);
export async function installStage17Runtime(page: Page) {
 const cdp = await page.context().newCDPSession(page);
 const group = 'v15-stage17-pair';
 const props = (objectId: string) => cdp.send('Runtime.getProperties', {objectId, ownProperties:true});
 try {
  const target = (await cdp.send('Runtime.evaluate', {expression:'window.__SC2_REPORT__', objectGroup:group})).result.objectId;
  assert.ok(target);
  const source = await page.evaluate(() => (window as any).__SC2_REPORT__.toString());
  const names = new Map([['qaPairDriver',source.match(/simulationBacklogSeconds:([\w$]+)\.accumulator/)?.[1]],
   ['qaPairSession',source.match(/,save:([\w$]+)\.report\(\)/)?.[1]]]);
  for (const [key,name] of names) assert.ok(name, key);
  const scopes = (await props(target)).internalProperties?.find(p=>p.name==='[[Scopes]]')?.value?.objectId;
  assert.ok(scopes);
  for (const {value} of (await props(scopes)).result) {
   if (!value?.objectId || value.description==='Global') continue;
   const fields = (await props(value.objectId)).result;
   for (const [key,name] of names) {
    const id = fields.find(f=>f.name===name)?.value?.objectId;
    if (!id) continue;
    const put = await cdp.send('Runtime.callFunctionOn', {objectId:id, arguments:[{value:key}],
     functionDeclaration:'function(key){window[key]=this}'});
    assert.ok(!put.exceptionDetails, key);
    names.delete(key);
   }
   if (!names.size) break;
  }
  assert.equal(names.size,0,[...names.keys()].join(', '));
 } finally {await cdp.send('Runtime.releaseObjectGroup',{objectGroup:group});await cdp.detach();}
 await page.evaluate(source => { (window as any).qaStage17 = new Function('return ('+source+')()')(); }, installStage17Probe.toString());
 const share = process.env.SC2_V15_STAGE17_SHARE;
 if (share) {
  assert.ok(['control','shared'].includes(share) && process.env.SC2_V15_STAGE17_SUBMISSIONS!=='1');
  const {installSharedStreamTrial}=await import('./qa-v15-stage17-share.mjs');
  await page.evaluate(([mode,source])=>{
   const g=window as any, probe=g.qaStage17, arm=probe.arm.bind(probe), stop=probe.stop.bind(probe), report=probe.report.bind(probe);
   let trial:any, result:unknown;
   probe.arm=()=>{arm();trial=new Function('return ('+source+')')()(g.qaView,g.qaWorld,mode);};
   probe.stop=()=>{stop();if(trial){result=trial.finish();trial=undefined;}};
   probe.report=()=>({...report(),streamTrial:result});
  },[share,installSharedStreamTrial.toString()]);
 }
 if (process.env.SC2_V15_STAGE17_SUBMISSIONS === '1') {
  const {installGpuPassProbe} = await import('./qa-v15-gpu-passes.mts');
  const {installStage17SubmissionCensus} = await import('./qa-v15-stage17-submissions.mjs');
  await page.evaluate(([gpuSource, censusSource]) => {
   const g = window as any, probe = g.qaStage17, previousDriver = g.qaDriver;
   g.qaDriver = g.qaPairDriver;
   new Function('return (' + gpuSource + ')')()(17, false, false);
   const census = new Function('return (' + censusSource + ')')()();
   const stop = probe.stop.bind(probe), report = probe.report.bind(probe);
   let study: Record<string,unknown> | undefined;
   probe.stop = () => {
    if (study) return;
    stop();
    census.stop();
    const {frames, storage, rendered, transferPairs} = census.report();
    const gpu = g.qaFinishGpuPassProbe();
    const firstTick = frames[0]?.tick, lastTick = frames.at(-1)?.tick;
    study = {frames, storage, rendered, transferPairs, timer:gpu.timer, disjoint:gpu.disjoint, discarded:gpu.discardedQueries,
     passFrames:gpu.rows.filter((frame:{tick:number;gpu:unknown[];pending:number}) =>
      frame.tick >= firstTick && frame.tick <= lastTick && frame.gpu.length && !frame.pending)};
    if (previousDriver === undefined) delete g.qaDriver; else g.qaDriver = previousDriver;
   };
   probe.report = () => ({...report(), submissionStudy:study});
  }, [installGpuPassProbe.toString(), installStage17SubmissionCensus.toString()]);
 }
}

export async function gpuProcessMemory(pids: readonly number[]) {
 assert.ok(pids.length > 0 && pids.every(id=>Number.isSafeInteger(id)&&id>0));
 const script = `$ErrorActionPreference='Stop'
 $pids=@(${pids.join(',')})
 $values=@(Get-Counter -Counter '\\GPU Process Memory(*)\\Dedicated Usage','\\GPU Process Memory(*)\\Shared Usage' -MaxSamples 1)
 $rows=@(foreach($sample in $values.CounterSamples) {
  if($sample.InstanceName -match '^pid_(\\d+)_') {
   $owner=[int]$Matches[1]
   if($pids -contains $owner) {[pscustomobject]@{pid=$owner;instance=$sample.InstanceName;path=$sample.Path;bytes=$sample.CookedValue;status=$sample.Status}}
  }
 })
 ConvertTo-Json -InputObject $rows -Compress`;
 try {
  const {stdout} = await execute('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
   {windowsHide:true,timeout:7000,maxBuffer:1024*1024});
  const rows = JSON.parse(stdout.trim());
  if (!rows.length) return {rows:null, reason:'No GPU Process Memory entries matched the Chrome group'};
  return {rows, scope:'Windows per-process/adapter counters. Allocations shared across Chrome processes may overlap.'};
 } catch (error) {
  return {rows:null,reason:String(error).slice(0,1200)};
 }
}
