import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {createConnection} from 'node:net';
import path from 'node:path';
import {promisify} from 'node:util';
import {chromium,type BrowserContext,type Page} from '@playwright/test';
import {build} from 'esbuild';
import {readArchive} from '../src/persistence/archive';
import {action,systemMemory,waitForExit} from './qa-v15-residency-final.mts';
import {installStage15TransitionProbe} from './qa-v15-stage15-transition-probe.mjs';
import {installStage15DeathWitness} from './qa-v15-stage15-death-witness.mjs';
import {bindEntryAssetStore,captureEntryWarmCensus,installEntryCriticalProbe,summarizeEntryCritical} from './qa-v15-entry-critical-probe.mjs';
import {bindStage15Session,finishStage15PageProbe,installStage15PageProbe} from './qa-v15-stage15-runtime.mts';
import {startQaReleaseServer} from './qa-release-server.mjs';
import {TERRAN_PATHS} from './qa-terran-budget.mts';

const execute=promisify(execFile), seed=7;
const [directory,edition,expected,mode='pair',fixtureFile,visualReferenceFile]=process.argv.slice(2);
const visual=mode==='visual';
assert.ok(directory&&['main','compact'].includes(edition)&&/^[a-f0-9]{12,64}$/.test(expected)&&
 ['verify','pair','natural','restored','visual'].includes(mode)&&(!(mode==='restored'||visual)||fixtureFile)&&
 (!visualReferenceFile||visual),
 'qa-v15-stage15-transition.mts <formal-root> <main|compact> <app-build> [verify|pair|natural|restored|visual] [stage-14-file] [visual-reference.json]');
const root=path.resolve(directory), packed=edition==='compact';
const release=JSON.parse(await fs.readFile(path.join(root,'web-release.json'),'utf8'));
assert.ok(release.appBuildId.startsWith(expected)&&release.runSchema===32&&Boolean(release.packedWorker)===packed);
const html=await fs.readFile(path.join(root,'index.html'),'utf8');
assert.ok(html.includes(release.appBuildId)&&html.includes(release.manifest));
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const account=(await execute(process.execPath,['--import','tsx','tools/qa-v15-natural-route.mts','account',String(seed)],
 {windowsHide:true,maxBuffer:4*1024*1024})).stdout;
const adapter=(await build({entryPoints:['tools/qa-v15-natural-player.ts'],bundle:true,write:false,platform:'browser',
 format:'iife',globalName:'Stage15Player',define:{'import.meta.env.PROD':'true','import.meta.env.VITE_FUN_LAB':'undefined'}})).outputFiles[0].text;
const installDriver=adapter+`\nglobalThis.qaStage15Natural = Stage15Player;\n`;
const offline=fixtureFile ? await fs.readFile(fixtureFile,'utf8') : undefined;
const visualReference=visualReferenceFile ? JSON.parse(await fs.readFile(visualReferenceFile,'utf8')) : null;
if(visualReference){
 assert.equal(visualReference.edition,edition);
 assert.equal(visualReference.archiveSha256,sha(offline!),'Reuse the exact visual replay input');
 assert.equal(visualReference.witness.observed,true);
}
const archiveState=(raw:string)=>readArchive(raw).bundle.run?.state;
if(offline)assert.equal(archiveState(offline)?.stage,14);
if(mode==='verify'){
 new Function(installDriver);
 new Function('return ('+installStage15TransitionProbe.toString()+')');
 new Function('return ('+installEntryCriticalProbe.toString()+')');
 new Function('return ('+captureEntryWarmCensus.toString()+')');
 new Function('return ('+installStage15DeathWitness.toString()+')');
 console.log(JSON.stringify({build:release.appBuildId,resource:release.release,edition,account:sha(account),
  fixture:offline?sha(offline):null,seed,browserLaunched:false}));
}else await run();

async function readyConfirmation(page:Page){
 await page.waitForFunction(()=>['ready','error'].includes((window as any).qaReady.state.phase),null,{timeout:510000});
 const readiness=await page.evaluate(()=>(window as any).qaReady.state);
 assert.equal(readiness.phase,'ready',JSON.stringify(readiness));
 await action(page,'flow-continue').click();
 await page.waitForFunction(()=>!(window as any).qaReady.state.kind);
}
async function importArchive(page:Page,raw:string,name:string){
 await action(page,'settings').click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
 const chooser=page.waitForEvent('filechooser');
 await action(page,'menu-load-file').click();
 await (await chooser).setFiles({name,mimeType:'application/json',buffer:Buffer.from(raw)});
 await readyConfirmation(page);
}
function statusInPage(){
 const g=window as any,w=g.qaWorld,v=g.qaView,s=w.specialStages.active;
 return {stage:w.stage,tick:w.tick,phase:w.phase,time:w.time,seconds:w.stageElapsed,round:w.rewardRound,
  ready:g.qaReady.state,modelsPending:v.assetsPending,modelErrors:[...v.modelErrors],
  decision:w.requiresPlayerDecision,paused:w.paused,hidden:document.hidden,
  special:s?{id:s.id,kind:s.kind,phase:s.phase,mapReady:v.specialMapReady,error:v.specialLoadError}:null};
}
async function handleNormalUI(page:Page,state:ReturnType<typeof statusInPage>,retried:Set<string>){
 assert.notEqual(state.ready.phase,'error',JSON.stringify(state.ready));
 const special=state.special;
 if(special?.error){
  assert.ok(!retried.has(special.id),JSON.stringify(special));
  await action(page,'special-retry').click();
  retried.add(special.id);
 }else if(special?.phase==='loot'&&special.mapReady&&!state.hidden&&!state.ready.kind&&!state.modelsPending&&!state.modelErrors.length){
  const claim=action(page,'special-claim');
  if(special.kind==='crossing'&&state.time>=600&&await claim.isVisible())await claim.click();
  await action(page,'special-return').click();
 }else if(!special&&!state.ready.kind&&!state.modelsPending&&state.phase==='battle'&&state.paused&&!state.decision){
  const resume=page.locator('.pause-actions [data-action=pause]:visible').first();
  if(await resume.isVisible())await resume.click();
 }
}
async function checkPort(port:number,expectedListening:boolean) {
 const listening=await new Promise<boolean>((resolve,reject)=>{
  const socket=createConnection({host:'127.0.0.1',port});
  socket.setTimeout(2500,()=>socket.destroy(Error('Loopback check timed out')));
  socket.once('connect',()=>{socket.destroy();resolve(true);});
  socket.once('error',(e:NodeJS.ErrnoException)=>e.code==='ECONNREFUSED'?resolve(false):reject(e));
 });
 assert.equal(listening,expectedListening);
}
async function run(){
 const bottom=path.resolve('reports/local/v15-stage15-20261208',`${edition}-${mode}-${Date.now()}`);
 const chromeProfile=path.join(bottom,'chrome-profile'), log=path.join(bottom,'stage15.jsonl');
 await fs.mkdir(bottom,{recursive:true});
 const record=async (label:string,data:Record<string,unknown>)=>{
  await fs.appendFile(log,JSON.stringify({label,...data})+'\n');
  const {stage,tick,phase}=data;console.log(JSON.stringify({label,stage,tick,phase}));
 };
 const server=await startQaReleaseServer(root), port=Number(new URL(server.url).port);
 const existingChrome=await chromePids();
 let gpuIdentity:string|undefined;
 async function chromePids(){
  const {stdout}=await execute('powershell.exe',['-NoProfile','-NonInteractive','-Command',
   '@(Get-Process chrome -ErrorAction SilentlyContinue).Id'],{windowsHide:true});
  return stdout.trim().split(/\s+/).filter(Boolean).map(Number);
 }
 async function runArm(arm:'natural'|'same-profile-reopened'|'standalone-import',input?:string){
  const pids=new Set<number>(), errors:string[]=[];
  let context:BrowserContext|undefined, page:Page|undefined;
  const memory=async(label:string,target:Page)=>{
   const application=await target.evaluate(()=>{
    const g=window as any,w=g.qaWorld,v=g.qaView,r=g.__SC2_REPORT__();
    return {stage:w.stage,tick:w.tick,phase:w.phase,resource:r.resourceMemory,resolution:r.resolution,
     graphics:r.graphics,detail:r.combatDetail,modelKeys:v.gpu.size,retainedKeys:v.retainedRequired.size,
     textures:v.renderer.info.memory.textures,programs:v.renderer.info.programs.length,
     pcmBytes:r.audio.pcmBytes,embedded:r.embeddedAssets};
   });
   const system=await systemMemory(target);
   for(const id of system.pids)pids.add(id);
   await record(label,{arm,application,system});
  };
  const traced=!visual&&process.env.SC2_V15_STAGE15_BOUNDARIES_ONLY!=='1';
  let naturalRaw:string|undefined;
  try{
   const launched=performance.now();
   context=await chromium.launchPersistentContext(chromeProfile,{channel:'chrome',viewport:{width:1280,height:800},
    deviceScaleFactor:1,args:['--no-proxy-server','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
   context.setDefaultTimeout(90000);
   page=context.pages()[0]??await context.newPage();
   page.on('pageerror',err=>errors.push(String(err)));
   await page.addInitScript(({testSeed,low})=>{
    (window as any).__name=(v:unknown)=>v;
    const base=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=value=>{
     if(value instanceof Uint32Array&&value.length===1){value[0]=testSeed;return value;}
     return base(value);
    };
    if(low){localStorage.setItem('sc2.combatDetail','low');localStorage.setItem('sc2.graphics.v1',
     JSON.stringify({version:1,preset:'low',tier:'low',texture:'low'}));}
   },{testSeed:seed,low:packed});
   await page.goto(server.url,{waitUntil:'domcontentloaded'});
   await action(page,'menu-new').click({trial:true,timeout:260000});
   const titleMs=performance.now()-launched;
   assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'),release.appBuildId);
   await bindStage15Session(page);
   const gpu=await page.evaluate(()=>{
    const g=window as any,gl=g.qaView.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {renderer:String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)),
     worker:navigator.serviceWorker?.controller?.scriptURL??null};
   });
   assert.ok(gpu.renderer&&!/swiftshader|llvmpipe|software rasterizer/i.test(gpu.renderer));
   if(packed)assert.ok(gpu.worker?.endsWith('/'+release.packedWorker));
   if(gpuIdentity===undefined)gpuIdentity=gpu.renderer;
   assert.equal(gpu.renderer,gpuIdentity);
   await record('title',{arm,titleMs,origin:server.url,gpu,release,trace:traced,account:sha(account)});
   await memory('title-memory',page);
   await page.evaluate(source=>new Function(source)(),installDriver);
   if(traced)await bindEntryAssetStore(page);
   const installProbe=()=>installStage15PageProbe(page!,traced);
   let checkpoint:string;
   const retried=new Set<string>();
   if(input){
    await installProbe();
    await page.evaluate(()=>(window as any).qaStage15Probe.beginImport());
    await importArchive(page,input,'stage-14-final.json');
    await page.evaluate(()=>(window as any).qaStage15Probe.finishImport());
    const restored=await page.evaluate(()=>(window as any).qaStage15Session.exportJSON() as string);
    const a=archiveState(input),b=archiveState(restored);
    assert.ok(a&&b&&a.stage===14&&b.stage===14);
    for(const key of ['tick','runId','rngState','rewardRound','wallet','rewards','expedition','heroes','stats','runConfig'] as const)
     assert.deepEqual(b[key],a[key],key);
    assert.deepEqual(readArchive(restored).bundle.equipment,readArchive(input).bundle.equipment);
    await record('restore-verified',{arm,stage:b.stage,tick:b.tick,sha256:sha(input)});
    await memory('before-departure-memory',page);
    checkpoint=input;
   }else{
    await importArchive(page,account,'seed7-mature-account.json');
    await page.evaluate(({cards,testSeed})=>{
     const g=window as any,w=g.qaWorld,v=g.qaView;
     g.qaStage15Drive=g.qaStage15Natural.installNaturalDriver(w,cards,()=>!document.hidden&&!g.qaReady.state.kind&&
      !v.assetsPending&&!v.modelErrors.length&&(!w.specialStages.active||
      w.specialStages.active.phase!=='loading'&&v.specialMapReady),testSeed);
    },{cards:TERRAN_PATHS.bio,testSeed:seed});
    await action(page,'menu-new').click();
    await page.locator('[data-action=menu-race][data-race=terran]').click();
    await action(page,'menu-race-next').click();
    await page.locator('[data-action=menu-difficulty][data-difficulty=easy]').click();
    await action(page,'menu-difficulty-next').click();
    await action(page,'menu-start').click();
    const tutorial=page.locator('[data-tutorial=skip]:visible');
    await tutorial.or(action(page,'flow-continue')).first().waitFor({timeout:510000});
    if(await tutorial.isVisible())await tutorial.click();
    await readyConfirmation(page);
    let sampled=false,lastStage=0,lastTick=-1,lastProgress=performance.now(),lastSpecial='';
    for(;;){
     assert.deepEqual(errors,[]);
     const state=await page.evaluate(statusInPage);
     if(state.tick!==lastTick){lastTick=state.tick;lastProgress=performance.now();}
     assert.ok(performance.now()-lastProgress<510000,'Natural route stalled: '+JSON.stringify(state));
     if(state.stage!==lastStage||lastSpecial!==(state.special?.phase??'')){
      await record('natural-route',state);lastStage=state.stage;lastSpecial=state.special?.phase??'';
     }
     if(state.stage===14&&!sampled&&state.phase==='battle'&&state.seconds>=80){
      await memory('natural-stage14-resident-memory',page);sampled=true;
     }
     assert.ok(!['lost','finished','won'].includes(state.phase),JSON.stringify(state));
     await handleNormalUI(page,state,retried);
     if(await page.evaluate(()=>(window as any).qaStage15Drive.poll())==='skip'){
      if(state.stage===14){
       const exported=await page.evaluate(()=>{
        const g=window as any,w=g.qaWorld;
        if(w.phase!=='reward'||w.rewardRound!=='random'||w.requiresPlayerDecision||w.specialStages.active)
         throw Error('The stage-14 shop has not finished');
        g.qaStage15Drive.dispose();
        return {raw:g.qaStage15Session.exportJSON() as string, at:performance.now()};
       });
       checkpoint=exported.raw;
       naturalRaw=checkpoint;
       const s=archiveState(checkpoint)!;
       assert.equal(s.stage,14);
       // Start the recorder and click immediately. Disk persistence is deferred
       // until after the measured player window so the harness does not idle the shop.
       await installProbe();
       await page.evaluate(at=>{(window as any).qaStage15ShopReadyAt=at;},exported.at);
       break;
      }
      await action(page,'skip').click();
     }
     await page.waitForTimeout(400);
    }
   }
   const before=await page.evaluate(({cards})=>{
    const g=window as any,w=g.qaWorld,v=g.qaView, original=w.step;
    const player=g.qaStage15Natural.createNaturalPlayer(w,cards,false);
    const ready=()=>!document.hidden&&!g.qaReady.state.kind&&!v.assetsPending&&!v.modelErrors.length&&
     (!w.specialStages.active||w.specialStages.active.phase!=='loading'&&v.specialMapReady);
    w.step=function(...args:unknown[]){if(w.stage===15&&w.phase==='battle'&&!w.paused&&ready())player.beforeStep();
     return original.apply(this,args);};
    g.qaStage15Decision=()=>{if(w.requiresPlayerDecision&&ready())player.decisions();};
    return g.qaStage15Probe.snapshot();
   },{cards:TERRAN_PATHS.bio});
   if(visual)await page.evaluate(({source,reference})=>{
    (window as any).qaStage15Visual=new Function('return ('+source+')')()(reference);
   },{source:installStage15DeathWitness.toString(),reference:visualReference?.witness??null});
   await action(page,'skip').click();
   let last=-1,changed=performance.now();
   for(;;){
    assert.deepEqual(errors,[]);
    const state=await page.evaluate(statusInPage);
    if(state.tick!==last){last=state.tick;changed=performance.now();}
    assert.ok(performance.now()-changed<510000,JSON.stringify(state));
    if(visual&&await page.evaluate(()=>(window as any).qaStage15Visual.done()))break;
    if(state.stage===15&&(state.seconds>=42||state.phase==='lost'||state.phase==='finished'))break;
    if(!visual&&state.stage===15&&state.seconds>=12&&await page.evaluate(()=>(window as any).qaStage15Probe.hasHeavy()))break;
    await handleNormalUI(page,state,retried);
    await page.evaluate(()=>(window as any).qaStage15Decision());
    await page.waitForTimeout(150);
   }
   if(visual){
    const {witness,png}=await page.evaluate(()=>(window as any).qaStage15Visual.result());
    let image:null|{name:string;sha256:string}=null;
    if(png){
     assert.match(png,/^data:image\/png;base64,/);
     const bytes=Buffer.from(png.slice('data:image/png;base64,'.length),'base64');
     const name='baneling-death.png';
     await fs.writeFile(path.join(bottom,name),bytes);
     image={name,sha256:createHash('sha256').update(bytes).digest('hex')};
    }
    const report={edition,release,archiveSha256:sha(checkpoint),reference:visualReferenceFile??null,witness,image};
    await fs.writeFile(path.join(bottom,'visual-reference.json'),JSON.stringify(report,null,2)+'\n');
    await record('untimed-visual-witness',{arm,output:bottom,...report});
    return checkpoint;
   }
   await record('stage15-window',{arm,before,...await finishStage15PageProbe(page),sha256:sha(checkpoint)});
   await memory('post-first-effects-memory',page);
   if(!input)await fs.writeFile(path.join(bottom,'natural-stage-14-final.json'),checkpoint);
   if(!await action(page,'restart').isVisible())await action(page,'pause').click();
   await action(page,'restart').click();
   await action(page,'menu-new').waitFor();
   await memory('stage15-returned-to-title-memory',page);
   return checkpoint;
  }catch(error){
   if(naturalRaw)await fs.writeFile(path.join(bottom,'natural-stage-14-final.json'),naturalRaw);
   const partial=await page?.evaluate(()=>{
    const g=window as any, local=g.qaStage15Probe, entry=g.qaStage15Entry;
    const measurement=local?.report()??null;
    local?.stop();
    return {measurement,entry:entry?.finish()??null};
   }).catch(()=>null);
   await record('failed',{arm,error:String(error),errors,measurement:partial?.measurement??null,
    entryCritical:partial?.entry?summarizeEntryCritical(partial.entry):null});
   throw error;
  }finally{
   if(page)for(const pid of (await systemMemory(page).catch(()=>null))?.pids??[])pids.add(pid);
   await context?.close();
   if(pids.size)await waitForExit([...pids]);
   const remaining=(await chromePids()).filter(pid=>!existingChrome.includes(pid));
   assert.deepEqual(remaining,[]);
   await checkPort(port,true);
   await record('chrome-exited',{arm,pids:[...pids],remaining,port});
  }
 }
 try{
  if(mode==='restored'||visual)await runArm('standalone-import',offline);
  else{
   const raw=await runArm('natural');
   if(mode==='pair')await runArm('same-profile-reopened',raw);
  }
 }finally{await server.close();await checkPort(port,false);await record('host-closed',{port});}
}
