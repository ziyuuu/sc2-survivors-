import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {BrowserContext, CDPSession, Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive';
import {archiveHash, heavyArchive, startTick} from './qa-v15-dense-fixture.mts';
import {action, bindRelease, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {confirmBrowserExit} from './qa-v15-rigid-growth-browser.mjs';
import {installLateFrameProbe} from './qa-v15-late-frame-probe.mjs';
import {bindLateGpuCapture, endLateTrace, lateGpuFocus, lateGpuWindows, saveLateTrace} from './qa-v15-late-gpu-capture.mjs';

const [mode, directory, input, rangesText] = process.argv.slice(2);
assert.ok(['--verify','--dense','--gpu-service','--late'].includes(mode) && directory && (mode !== '--late' || input),
 'Usage: qa-v15-late-frame.mts --verify|--dense <original root> [step-step,...], --gpu-service <original root>, or --late <original root> <stage-17 shop archive> [step-step,...]');
const app = process.env.SC2_V15_LATE_APP ?? '3dc90c9100d6193e1a2bce92d161ec2e882c9d1c6a5603b9441685842a220aa0';
const resources = '2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8';
const root = await fs.realpath(directory), release = JSON.parse(await fs.readFile(path.join(root,'web-release.json'),'utf8'));
assert.match(app,/^[a-f\d]{64}$/);
assert.deepEqual([release.appBuildId,release.release,release.runSchema,!!release.packedWorker],[app,resources,32,false]);
const html=await fs.readFile(path.join(root,'index.html'),'utf8');
const entry=/<script type="module"[^>]+src="\.\/(assets\/index-[\w-]+\.js)"/.exec(html)?.[1];
assert.ok(entry && html.includes(app) && html.includes(release.manifest));
const sha=(bytes: string | Buffer)=>createHash('sha256').update(bytes).digest('hex');
const manifest=JSON.parse(await fs.readFile(path.join(root,release.manifest),'utf8'));
assert.equal(manifest.release,resources);
const program=await fs.readFile(path.join(root,entry),'utf8');
const descriptor=/__SC2_REPORT__\s*=.{0,30000}/.exec(program)?.[0];
assert.ok(descriptor && /simulationBacklogSeconds:([\w$]+)\.accumulator/.test(descriptor) && program.includes('prepareRosterAssets'));
if(mode==='--verify'){
 console.log(JSON.stringify({app,resources,entry,entrySha256:sha(program)}));process.exit(0);
}

const gpuService=mode==='--gpu-service';
assert.ok(!gpuService||!input,'GPU service mode uses the two predefined step windows');
const dense=mode==='--dense'||gpuService, raw=dense?Buffer.from(heavyArchive()):await fs.readFile(input);
const save=readArchive(raw.toString()).bundle.run!;
const from=save.state.tick, stage=dense?12:18;
if(dense){assert.equal(sha(raw),archiveHash);assert.deepEqual([save.state.stage,from,save.state.phase],[12,startTick,'battle']);}
else assert.deepEqual([save.state.stage,save.state.phase,save.config.race,save.config.seed],[17,'reward','terran',7]);
const rangeArg=dense?input:rangesText;
const focus=gpuService?lateGpuFocus:rangeArg?rangeArg.split(',').map(range=>{
 assert.match(range,/^\d+-\d+$/);const [low,high]=range.split('-').map(Number);
 assert.ok(low>=from&&high>=low&&high-low<=300);return [low,high];
}):[];
assert.ok(focus.length<=8);
const traceEnabled=mode==='--dense'&&process.env.SC2_V15_LATE_TRACE==='1';
const splitWork=traceEnabled||focus.length>0;
const gpuEvery=gpuService||process.env.SC2_V15_LATE_SKIP_PERIODIC_GPU==='1'?0:8;

async function bindField(page:Page, expression:string, name:string|undefined, alias:string){
 assert.ok(name,`Missing closure member ${alias}`);
 const cdp=await page.context().newCDPSession(page), tag='v15-late-closure';
 const fields=(objectId:string)=>cdp.send('Runtime.getProperties',{objectId,ownProperties:true});
 try {
  const fn=(await cdp.send('Runtime.evaluate',{expression,objectGroup:tag})).result.objectId!;
  const scopes=(await fields(fn)).internalProperties?.find(row=>row.name==='[[Scopes]]')?.value?.objectId;
  assert.ok(scopes);
  for(const scope of (await fields(scopes)).result){
   if(!scope.value?.objectId||scope.value.description==='Global')continue;
   const id=(await fields(scope.value.objectId)).result.find(row=>row.name===name)?.value?.objectId;
   if(!id)continue;
   const r=await cdp.send('Runtime.callFunctionOn',{objectId:id,arguments:[{value:alias}],functionDeclaration:'function(alias){window[alias]=this}'});
   assert.ok(!r.exceptionDetails);
   return;
  }
  throw Error('Closure member was not found: '+alias);
 }finally{await cdp.send('Runtime.releaseObjectGroup',{objectGroup:tag});await cdp.detach();}
}

async function installPlayer(page:Page){
 const {build}=await import('esbuild');
 const {TERRAN_PATHS}=await import('./qa-terran-budget.mts');
 const adapter=await build({stdin:{sourcefile:'late-player.ts',resolveDir:path.resolve('tools'),contents:`
  import {createNaturalPlayer} from './qa-v15-natural-player';
  const {qaWorld:w,qaReady:r,qaView:v}=window;
  const player=createNaturalPlayer(w,${JSON.stringify(TERRAN_PATHS.bio)},false), original=w.step;
  const ready=()=>!document.hidden&&!r.state.kind&&!v.assetsPending&&!v.modelErrors.length&&
   (!w.specialStages.active||w.specialStages.active.phase!=='loading'&&v.specialMapReady);
  window.qaLatePoll=()=>{if(ready()&&w.phase==='reward'){player.intermission();return 'skip';}
   if(ready()&&w.phase==='battle'&&!w.paused&&w.requiresPlayerDecision)player.decisions();};
  w.step=function(...args){if(ready()&&w.phase==='battle'&&!w.paused)player.beforeStep();return original.apply(this,args);};`},
  bundle:true,minify:true,write:false,format:'iife',platform:'browser',
  define:{'import.meta.env.PROD':'true','import.meta.env.VITE_FUN_LAB':'undefined'}});
 await page.evaluate(code=>new Function(code)(),adapter.outputFiles[0].text);
}

type Row={tick:number;stamp:number;stageTime:number;nextMs?:number;alignmentMs?:number|null;playableInterval?:boolean;gpuMs?:number;
 firstStep:number|null;lastStep:number|null;advanceMs:number;rosterMs:number;viewMs:number;submitMs:number;beautyMs:number;debtMs:number;sceneCalls:number;
 appAt?:number;appToNextMs?:number;appToProbeMs?:number};
type Reading={reason:string;rows:Row[];longTasks:{at:number;ms:number}[];valid:number;disjoint:number;discarded:number;requested:number;outstanding:number};
function summarize(reading:Reading){
 const rows=reading.rows.filter(row=>row.playableInterval&&row.nextMs!==undefined), sorted=rows.map(r=>r.nextMs!).sort((a,b)=>a-b);
 const p=(q:number)=>sorted[Math.ceil(q*sorted.length)-1]??null;
 const largest=rows.slice().sort((a,b)=>b.nextMs!-a.nextMs!).slice(0,12);
 return {reason:reading.reason,samples:rows.length,first:rows[0]?.tick,last:rows.at(-1)?.tick,
  wallMs:reading.rows.length?reading.rows.at(-1)!.stamp-reading.rows[0].stamp:0,
  p95:p(.95),p99:p(.99),over50:sorted.filter(t=>t>50).length,over100:sorted.filter(t=>t>100).length,
  gpu:{valid:reading.valid,disjoint:reading.disjoint,discarded:reading.discarded,requested:reading.requested,outstanding:reading.outstanding},
  alignmentErrors:rows.filter(r=>(r.alignmentMs??0)>.1).length,
  top:largest.map(r=>({...r,uncountedWallMs:r.nextMs!-r.advanceMs-r.rosterMs-r.viewMs,
   longTasks:reading.longTasks.filter(t=>t.at<(r.appAt??r.stamp)+(r.appToNextMs??r.nextMs!) && t.at+t.ms>=(r.appAt??r.stamp))}))};
}

const {chromium}=await import('@playwright/test');
const {startQaReleaseServer}=await import('./qa-release-server.mjs');
const out=await fs.mkdtemp(path.resolve('reports/local','v15-late-frame-'));
const profile=path.join(out,'isolated-chrome'), server=await startQaReleaseServer(root);
console.log(JSON.stringify({mode,out,source:server.url,app}));
let context:BrowserContext|undefined, page:Page|undefined, pageSetup:unknown, phase='launch', failure:unknown, reading:Reading|undefined, cleanup:unknown;
let trace:CDPSession|undefined, traceClock:number|undefined;
let gpuCapture:Awaited<ReturnType<typeof bindLateGpuCapture>>|undefined, gpuTrace:Awaited<ReturnType<NonNullable<typeof gpuCapture>['finish']>>|undefined;
let pids:number[]=[];
const pageErrors:string[]=[];
const persist=()=>fs.writeFile(path.join(out,'frames.json'),JSON.stringify({app,resources,entry,archive:sha(raw),stage,from,focus,pageSetup,
 reading,summary:reading&&summarize(reading),traceClock,gpuTrace,failure,pageErrors,cleanup},null,2));
try {
 context=await chromium.launchPersistentContext(profile,{channel:'chrome',viewport:{width:1280,height:800},deviceScaleFactor:1,
  args:['--no-proxy-server','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 page=context.pages()[0]??await context.newPage();
 page.on('pageerror',error=>pageErrors.push(String(error)));
 await page.addInitScript({content:'globalThis.__name = value => value;'});
 await page.goto(server.url,{waitUntil:'domcontentloaded'});
 await action(page,'menu-new').click({trial:true,timeout:260000});
 pids=(await systemMemory(page)).pids;
 assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'),app);
 await bindRelease(page);
 const depthFirstUse=process.env.SC2_QA_DEPTH_FIRST;
 if(depthFirstUse){
  assert.ok(['1','warm','combined'].includes(depthFirstUse));
  const warm=depthFirstUse==='combined'?'combined':depthFirstUse==='warm';
  await page.evaluate((await import('./qa-v15-depth-first-use.mjs')).installDepthFirstUse,{stage,warm});
 }
 const driver=await page.evaluate(()=>/simulationBacklogSeconds:([\w$]+)\.accumulator/.exec((window as any).__SC2_REPORT__.toString())?.[1]);
 await bindField(page,'window.__SC2_REPORT__',driver,'qaDriver');
 if(splitWork){
  const hud=await page.evaluate(()=>/([\w$]+)\.update\(\)/.exec((window as any).qaReady.onChange.toString())?.[1]);
  await bindField(page,'window.qaReady.onChange',hud,'qaLateHud');
 }
 phase='archive import';
 const loadAt=performance.now();
 await action(page,'settings').click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
 const chooser=page.waitForEvent('filechooser');await action(page,'menu-load-file').click();
 await (await chooser).setFiles({name:'qa-fixed-save.json',mimeType:'application/json',buffer:raw});
 await page.waitForFunction(()=>['ready','error'].includes((window as any).qaReady.state.phase),null,{timeout:510000,polling:150});
 const ready=await page.evaluate(()=>(window as any).qaReady.state);assert.equal(ready.phase,'ready',JSON.stringify(ready));
 await action(page,'flow-continue').click();
 await page.waitForFunction(({tick,dense})=>{
  const {qaWorld:w,qaView:v,qaReady:r}=window as any;
  return w.tick===tick && !r.state.kind && (dense?w.stage===12&&w.paused&&!v.assetsPending&&!v.entryPreparation:w.stage===17&&w.phase==='reward');
 },{tick:from,dense},{timeout:45000,polling:100});
 const current=await page.evaluate(()=>{
  const {qaView:v,__SC2_REPORT__:report}=window as any, data=report(), gl=v.renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {quality:data.resolution,detail:data.combatDetail,renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)};
 });
 assert.deepEqual([current.quality.quality,current.quality.width,current.quality.height,current.detail],['native',1280,800,'full']);
 assert.doesNotMatch(current.renderer,/swiftshader|llvmpipe|software/i);
 pageSetup={...current,loadMs:performance.now()-loadAt};
 if(!dense)await installPlayer(page);
 phase='battle frame census';
 const effects=process.env.SC2_QA_EFFECT_POOL
  ?await (await import('./qa-v15-common-effect-pool.mjs')).attachEffectPoolStudy(page,stage):null;
 if(gpuService)gpuCapture=await bindLateGpuCapture(page,out);
 const splitPasses=process.env.SC2_QA_PASS_FLUSH;
 if(splitPasses) {
  assert.ok(gpuService && ['1','detail'].includes(splitPasses),'Pass boundaries require GPU service trace');
  const {observePassFlush}=await import('./qa-v15-pass-flush.mjs');
  await page.evaluate(observePassFlush,{stage,ranges:lateGpuWindows,detail:splitPasses==='detail'});
 }
 await page.evaluate(installLateFrameProbe,{stage,startTick:from,durationMs:dense?28000:420000,gpuEvery,focus,splitWork,
  traceWindows:gpuService?lateGpuWindows:[]});
 if(traceEnabled){
  trace=await page.context().newCDPSession(page);
  await trace.send('Tracing.start',{transferMode:'ReturnAsStream',traceConfig:{recordMode:'recordUntilFull',
   includedCategories:['toplevel','devtools.timeline','blink.user_timing','v8','disabled-by-default-v8.gc','cc','viz']}});
  traceClock=await page.evaluate(()=>performance.mark('sc2-v15-late-census-start').startTime);
 }
 if(depthFirstUse)await page.evaluate(()=>(window as any).qaStartDepthBattle());
 if(dense) await page.locator('.pause-actions [data-action=pause]:visible').first().click({timeout:8000});
 else {
  while(!(await page.evaluate(()=> (window as any).qaLateFrame.status().finished))){
   const state=await page.evaluate(()=>{
    const {qaWorld:w,qaReady:r,qaView:v}=(window as any), special=w.specialStages.active;
    return {choice:(window as any).qaLatePoll(),phase:w.phase,paused:w.paused,decision:w.requiresPlayerDecision,
     stage:w.stage,assets:v.assetsPending,loading:r.state.kind,special:special?.phase,specialReady:v.specialMapReady};
   });
   if(state.special==='loot'&&state.specialReady&&!state.assets&&!state.loading){
    if(await action(page,'special-claim').isVisible())await action(page,'special-claim').click();
    await action(page,'special-return').click();
   } else if(state.choice==='skip')await action(page,'skip').click();
   else if(state.phase==='battle'&&state.paused&&!state.assets&&!state.loading&&!state.decision&&!state.special){
    const resume=page.locator('.pause-actions [data-action=pause]:visible').first();if(await resume.isVisible())await resume.click();
   }
   await page.waitForTimeout(400);
  }
 }
 reading=await page.evaluate(()=> (window as any).qaLateFrame.result);
 if(splitPasses)await fs.writeFile(path.join(out,'passes.json'),JSON.stringify(await page.evaluate(()=>(window as any).qaEndPassFlush())));
 if(effects)await effects(out);
 if(depthFirstUse)await fs.writeFile(path.join(out,'depth-first.json'),JSON.stringify(await page.evaluate(()=>(window as any).qaEndDepthFirstUse())));
 if(trace){
  const {stream}=await endLateTrace(trace);assert.ok(stream,'Trace stream missing');
  await saveLateTrace(trace,stream,path.join(out,'timeline.json'));await trace.detach();trace=undefined;
 }
 if(gpuCapture){const capture=gpuCapture;gpuCapture=undefined;gpuTrace=await capture.finish();}
 const summary=summarize(reading!);
 assert.ok(summary.samples>0 && summary.alignmentErrors===0 && reading!.reason!=='wall deadline',JSON.stringify(summary));
 assert.deepEqual(pageErrors,[]);
 console.log(JSON.stringify(summary));
}catch(error){
 failure={phase,error:String(error),state:await page?.evaluate(()=>({tick:(window as any).qaWorld?.tick,
  readiness:(window as any).qaReady?.state,body:document.body.innerText.slice(0,280)})).catch(()=>null)};
 throw error;
}finally{
 try {await persist();}
 finally{
  try {if(gpuCapture)gpuTrace=await gpuCapture.finish().catch(()=>undefined);await trace?.detach().catch(()=>{});await context?.close();}
  finally{await server.close();}
  if(pids.length)await waitForExit(pids);
  cleanup=await confirmBrowserExit(profile,Number(new URL(server.url).port),[{system:{processes:pids.map(id=>({id}))}}]);
  await persist();
 }
}
