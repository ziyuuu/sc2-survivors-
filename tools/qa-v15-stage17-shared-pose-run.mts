import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import fs from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {chromium, type BrowserContext, type Page} from '@playwright/test';
import {build} from 'esbuild';
import {readArchive} from '../src/persistence/archive';
import {action, bindRelease, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {confirmBrowserExit} from './qa-v15-rigid-growth-browser.mjs';
import {startQaReleaseServer} from './qa-release-server.mjs';
import {installStage17Runtime} from './qa-v15-stage17-runtime.mts';
import {glbGroupCounts,groupTextureLayout,mapRows} from './qa-v15-stage17-pose-groups.mjs';
import {textureLayout} from './qa-v15-stage17-shared-pose-gl.mjs';

const [mode, directory, expectedApp, filename] = process.argv.slice(2);
const vertexWindow=mode.endsWith('vertex-window');
const cpuWindow=mode==='--cpu-window';
const routeWindow=mode==='--route-window';
const renderWindow=mode.endsWith('render-window');
const sustainedWindow=vertexWindow||cpuWindow||routeWindow||renderWindow;
const frameWindow=mode.endsWith('frame-window')||sustainedWindow;
assert.ok(['--verify','--run','--verify-groups','--run-groups','--verify-frame-window','--frame-window','--vertex-window','--verify-vertex-window','--cpu-window','--route-window','--verify-render-window','--render-window'].includes(mode) && directory && /^[\da-f]{12,64}$/.test(expectedApp) && (filename||mode.startsWith('--verify')&&!frameWindow),
 'Usage: --verify|--run|--verify-groups|--run-groups|--verify-frame-window|--frame-window|--verify-vertex-window|--vertex-window|--cpu-window|--route-window|--verify-render-window|--render-window <site root> <expected app id> [legal stage-16 reward archive]');
const grouped=mode.endsWith('-groups');
const root=await fs.realpath(directory), release=JSON.parse(await fs.readFile(path.join(root,'web-release.json'),'utf8'));
const html=await fs.readFile(path.join(root,'index.html'),'utf8');
const packed=!!release.packedWorker;
assert.ok(release.appBuildId.startsWith(expectedApp)&&release.runSchema===32&&(!packed||sustainedWindow)&&html.includes(release.appBuildId)&&html.includes(release.manifest));
const moduleEntry=/<script type="module"[^>]+src="\.\/(assets\/index-[\w-]+\.js)"/.exec(html)?.[1];
assert.ok(moduleEntry);
const digest=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
let program=await fs.readFile(path.join(root,moduleEntry));
if(packed){
 assert.ok(program.toString().includes(release.packedWorker));
 assert.equal(digest(await fs.readFile(path.join(root,release.packedWorker))),release.packedWorkerSha256);
 const compressed=program.toString().match(/sc2-entry\.[\da-f]{16}\.js\.gz/)?.[0];
 assert.ok(compressed);
 const gz=await fs.readFile(path.join(root,'assets',compressed));
 assert.equal(digest(gz),release.compressedEntrySha256);
 program=gunzipSync(gz);
}
const app={build:release.appBuildId,resource:release.release,entry:moduleEntry,entryHash:digest(program)};
if(frameWindow){
 const descriptor=/__SC2_REPORT__\s*=.{0,30000}/.exec(program.toString())?.[0]??'';
 for(const contract of [/,phase:[\w$]+\.phase,/,/readiness:[\w$]+\.state/,/simulationBacklogSeconds:[\w$]+\.accumulator/,/,save:[\w$]+\.report\(\)/])
  assert.match(descriptor,contract);
}
let recordedGroups:Record<string,ReturnType<typeof glbGroupCounts>>|undefined, expectedSizes:unknown;
if(grouped){
 const manifest=JSON.parse(await fs.readFile(path.join(root,release.manifest),'utf8'));
 recordedGroups=Object.fromEntries(await Promise.all(['zergling.death','roach.death'].map(async key=>{
  const asset=manifest.assets['model.'+key], bytes=await fs.readFile(path.join(root,asset.url));
  assert.equal(digest(bytes),asset.sha256);
  return [key,glbGroupCounts(bytes)];
 })));
 expectedSizes=[[35,14],[27,7]].map(counts=>Object.entries(recordedGroups!).flatMap(([key,parts],idx)=>parts.map(part=>{
  const layout=groupTextureLayout(part.groups,counts[idx],16384), map=mapRows(layout,new Uint32Array(part.vertices),16384);
  return {key,matrices:part.groups*counts[idx],matrixBytes:layout.bytes,mapBytes:map.data.byteLength,wholeVertexBytes:textureLayout(part.vertices,counts[idx],16384).bytes};
 })).reduce((sum,part)=>({matrices:sum.matrices+part.matrices,matrixBytes:sum.matrixBytes+part.matrixBytes,mapBytes:sum.mapBytes+part.mapBytes,
  wholeVertexBytes:sum.wholeVertexBytes+part.wholeVertexBytes}),{matrices:0,matrixBytes:0,mapBytes:0,wholeVertexBytes:0}));
}
const raw=filename?await fs.readFile(filename):null;
const fixture=raw?readArchive(raw.toString()).bundle:null;
const saved=fixture?.run;
if(raw)assert.ok(saved&&saved.state.stage===16&&saved.state.phase==='reward'&&saved.config.seed===7&&saved.config.race==='terran');
if(frameWindow)assert.equal(digest(raw!),'bf5d9a6841533d36172e76f673fdac6387b5eaaaa8f21962757f3285d1ebdb57');
const browserCode=frameWindow?null:await build({bundle:true,write:false,platform:'browser',format:'iife',globalName:'qaSharedPoseModule',
 entryPoints:['tools/qa-v15-stage17-shared-pose.mjs']});
const source=browserCode?.outputFiles[0].text??'';
if(!frameWindow)new Function(source);
if(mode.startsWith('--verify')){
 console.log(JSON.stringify({app,archive:raw&&digest(raw),bundleBytes:Buffer.byteLength(source),recordedGroups,expectedSizes}));process.exit(0);
}
assert.ok(saved&&raw&&fixture);
assert.equal(Object.keys(fixture.equipment?.equipped.terran??{}).length,12);
assert.ok(!process.env.SC2_V15_STAGE17_SHARE&&process.env.SC2_V15_STAGE17_SUBMISSIONS!=='1');
const {stdout:adapter}=await promisify(execFile)(process.execPath,['--import','tsx','tools/qa-v15-natural-route.mts','adapter','7'],{maxBuffer:4*1024*1024,windowsHide:true});
const out=await fs.mkdtemp(path.resolve('reports/local',frameWindow?'v15-stage17-tail-':'v15-stage17-shared-pose-'));
const profile=path.join(out,'isolated-chrome'), server=await startQaReleaseServer(root);
let browser:BrowserContext|undefined, page:Page|undefined, pids:number[]=[], phase='launch', error:unknown, cleanup:unknown;
let pageIdentity:unknown, battleState:unknown, transfer:unknown;
let stopCpu:(()=>Promise<unknown>)|undefined, cpuProfile:unknown, routeStudy:unknown, routeArmed=false;
let stopNeighbour:(()=>Promise<unknown>)|undefined, renderStudy:Awaited<ReturnType<typeof import('./qa-v15-render-work-runtime.mts')['bindRenderWork']>>|undefined;
const pageErrors:string[]=[], samples:unknown[]=[], skipped:unknown[]=[];
let passCapture:Awaited<ReturnType<typeof import('./qa-v15-late-gpu-capture.mjs')['bindLateGpuCapture']>>|undefined;
const report=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify({mode,app,archive:digest(raw),grouped,recordedGroups,expectedSizes,phase,error,pageIdentity,battleState,transfer,samples,cpuProfile,routeStudy,skipped,pageErrors,cleanup},null,2));
console.log(JSON.stringify({out,app,source:server.url}));
try {
 browser=await chromium.launchPersistentContext(profile,{channel:'chrome',viewport:{width:1280,height:800},deviceScaleFactor:1,
  args:['--no-proxy-server','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 page=browser.pages()[0]??await browser.newPage();
 page.on('pageerror',e=>pageErrors.push(String(e)));
 if(packed)await page.addInitScript(()=>{
  localStorage.setItem('sc2.combatDetail','low');
  localStorage.setItem('sc2.graphics.v1',JSON.stringify({version:1,preset:'low',tier:'low',texture:'low'}));
 });
 await page.addInitScript({content:frameWindow
  ?`globalThis.__name??=value=>value;localStorage.setItem('sc2.camera.v2',JSON.stringify({landscape:{zoom:1,pitch:50,mode:'fixed'}}));`
  :`globalThis.__name??=value=>value;\n${source}\nglobalThis.qaSharedPoseModule=qaSharedPoseModule;\nqaSharedPoseModule.installSharedPose(globalThis,${grouped});`});
 await page.goto(server.url,{waitUntil:'domcontentloaded'});
 await action(page,'menu-new').click({trial:true,timeout:260000});
 pids=(await systemMemory(page)).pids;
 assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'),release.appBuildId);
 await bindRelease(page);
 await installStage17Runtime(page);
 const depthFirstUse=process.env.SC2_QA_DEPTH_FIRST;
 const gateDepth=process.env.SC2_QA_GATE_DEPTH;
 let gateReleased=false;
 if(depthFirstUse||gateDepth){
  assert.ok(!depthFirstUse||!gateDepth);
  if(depthFirstUse)assert.ok(['1','warm','combined'].includes(depthFirstUse));
  if(gateDepth)assert.ok(frameWindow&&['observe','combined'].includes(gateDepth)&&!process.env.SC2_QA_PASS_FLUSH);
  const warm=(depthFirstUse??gateDepth)==='combined'?'combined':depthFirstUse==='warm';
  await page.evaluate((await import('./qa-v15-depth-first-use.mjs')).installDepthFirstUse,{stage:17,warm});
 }
 await page.evaluate(text=>new Function(text)(),adapter);
 pageIdentity=await page.evaluate(({packed,worker})=>{
  const g=window as any,gl=g.qaView.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),r=g.__SC2_REPORT__();
  const gpu=String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER));
  const active=navigator.serviceWorker.controller;
  if(packed&&(active?.scriptURL!==new URL(worker,location.href).href||active.state!=='activated'))throw Error('Expected the packed release Worker');
  if(/swiftshader|llvmpipe|software/i.test(gpu)||r.combatDetail!==(packed?'low':'full')||r.resolution.quality!==(packed?'performance':'native')||r.resolution.width!==(packed?896:1280)||r.resolution.height!==(packed?560:800))
   throw Error('Unexpected hardware renderer or quality for this edition: '+JSON.stringify([gpu,r.resolution,r.combatDetail]));
  return {gpu,resolution:r.resolution,detail:r.combatDetail,worker:active?.scriptURL};
 },{packed,worker:release.packedWorker??''});
 if(!frameWindow){
  phase='minimal native GPU transfer';
  transfer=await page.evaluate(()=>{const g=window as any;return g.qaSharedPoseModule.checkSharedPoseTransfer(g.qaView.renderer.getContext());});
 }
 phase='legal checkpoint import';
 await action(page,'settings').click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
 const chooser=page.waitForEvent('filechooser'); await action(page,'menu-load-file').click();
 await (await chooser).setFiles({name:'natural-stage16-end.json',mimeType:'application/json',buffer:raw});
 await page.waitForFunction(()=>['ready','error'].includes((window as any).qaReady.state.phase),null,{timeout:510000,polling:150});
 const ready=await page.evaluate(()=>(window as any).qaReady.state);
 assert.equal(ready.phase,'ready',JSON.stringify(ready));
 await action(page,'flow-continue').click();
 await page.waitForFunction(()=>!(window as any).qaReady.state.kind);
 const restored=readArchive(await page.evaluate(()=>(window as any).qaPairSession.exportJSON())).bundle;
 const sourceState=structuredClone(saved.state), restoredState=structuredClone(restored.run?.state);
 assert.ok(restoredState);
 for(const key of ['tick','runId','rewardRound','rngState','wallet','rewards','heroes','stats','runConfig','expedition'] as const)
  assert.deepEqual(restoredState[key],sourceState[key],key);
 assert.deepEqual(structuredClone(restored.equipment),structuredClone(fixture.equipment));
 await page.evaluate(()=>{
  const g=window as any,w=g.qaWorld;
  g.qaNatural?.dispose();g.qaNatural=undefined;
  g.qaPairPlayer=g.qaInstallNaturalCheckpoint(w,()=>!document.hidden&&!g.qaReady.state.kind&&!g.qaView.assetsPending&&!g.qaView.modelErrors.length&&
   (!w.specialStages.active||w.specialStages.active.phase!=='loading'&&g.qaView.specialMapReady));
  g.qaStage17.arm();
 });
 const effects=process.env.SC2_QA_EFFECT_POOL
  ?await (await import('./qa-v15-common-effect-pool.mjs')).attachEffectPoolStudy(page,17):null;
 if(renderWindow){
  assert.ok(!effects&&!process.env.SC2_QA_PASS_FLUSH&&!depthFirstUse&&!gateDepth,'Run only the render and isolated neighbour windows');
  const paired=process.env.SC2_QA_RENDER_SIM==='1';
  renderStudy=await (await import('./qa-v15-render-work-runtime.mts')).bindRenderWork(page,17,paired?[[40,56]]:[]);
  if(paired){
   const {installNeighbourTargetWindow}=await import('./qa-v15-neighbour-target-probe.mjs');
   stopNeighbour=await installNeighbourTargetWindow(page,{stage:17,startTick:92400,endTick:93300,stride:13});
  }
 }
 const splitPasses=process.env.SC2_QA_PASS_FLUSH;
 const passWindows=splitPasses==='detail'?[[92936,93011],[94230,94321]]:[[92910,93145],[94180,94330]];
 if(splitPasses){
  assert.ok(frameWindow && ['1','detail'].includes(splitPasses),'GPU pass traces require normal play');
  const {bindLateGpuCapture}=await import('./qa-v15-late-gpu-capture.mjs');
  const {observePassFlush}=await import('./qa-v15-pass-flush.mjs');
  passCapture=await bindLateGpuCapture(page,out,passWindows);
  await page.evaluate(observePassFlush,{stage:17,ranges:passWindows,signalWindows:true,detail:splitPasses==='detail'});
 }
 if(depthFirstUse)await page.evaluate(()=>(window as any).qaStartDepthBattle());
 await action(page,'skip').click();
 const windows=frameWindow?[]:[45,75];
 phase='actual stage 17 run';
 let lastTick=-1, progress=performance.now();
 for(;;){
  assert.deepEqual(pageErrors,[]);
  const state=await page.evaluate(second=>{
   const g=window as any,w=g.qaWorld,v=g.qaView;
   g.qaPairPlayer.poll();
   const special=w.specialStages.active;
   const playable=w.stage===17&&w.phase==='battle'&&!w.paused&&!w.interfacePaused&&!w.requiresPlayerDecision&&!special&&!g.qaReady.state.kind&&!v.assetsPending;
   const capture=second!==null&&playable&&w.stageElapsed>=second;
   const counts=['zergling.death','roach.death'].map(key=>v.gpu.get(key)?.count??0);
   if(capture&&w.stageElapsed-second>3)throw Error('No eligible fixed-frame before the end of the window: '+JSON.stringify({counts,seconds:w.stageElapsed}));
   const record={stage:w.stage,phase:w.phase,tick:w.tick,seconds:w.stageElapsed,decision:w.requiresPlayerDecision,paused:w.paused,pending:v.assetsPending,
    special:special?.phase,ready:g.qaReady.state,mapReady:v.specialMapReady,modelErrors:v.modelErrors};
   if(!capture||counts.some(n=>n===0))return record;
   return g.qaSharedPoseModule.measureSharedPose(v,w,12).then((sample:unknown)=>({...record,sample}),(cause:unknown)=>{
    if(String(cause).includes('No real target draw'))return {...record,skipSample:String(cause)};
    throw cause;
   });
  },windows[0]??null);
  assert.notEqual(state.ready.phase,'error',JSON.stringify(state.ready));
  assert.deepEqual(state.modelErrors,[]);
  if(stopNeighbour&&state.tick>=93300){
   const stop=stopNeighbour;stopNeighbour=undefined;
   await fs.writeFile(path.join(out,'neighbour-target.json'),JSON.stringify(await stop()));
  }
  if(routeWindow && state.stage===17 && state.phase==='battle' && !state.ready.kind && !state.pending){
   if(!routeArmed) {
    assert.ok(state.tick<92400);
    const {observeRouteReuse}=await import('./qa-v15-combat-cpu-profile.mjs');
    await page.evaluate(source=>{const g=window as any;g.qaFinishRoutes=new Function('return ('+source+')')()(g.qaWorld,92400,93300);},observeRouteReuse.toString());
    routeArmed=true;
   }else if(state.tick>=93300){
    routeStudy=await page.evaluate(()=>{const g=window as any;return g.qaFinishRoutes();});
    break;
   }
  }
  if((cpuWindow||vertexWindow&&process.env.SC2_QA_SUSTAIN_CPU==='1') && state.stage===17 && state.phase==='battle' && !state.ready.kind && !state.pending){
   if(!cpuProfile && !stopCpu && state.seconds>=40 && state.seconds<55) {
    stopCpu=await (await import('./qa-v15-combat-cpu-profile.mjs')).startCombatCpuProfile(page);
   } else if(stopCpu && state.seconds>=55) {
    const finish=stopCpu;stopCpu=undefined;cpuProfile=await finish();
   }
  }
  if(gateDepth&&!gateReleased&&state.stage===17&&state.phase==='battle'&&!state.paused&&!state.ready.kind&&!state.pending&&!state.special){
   assert.ok(state.seconds<25,'Combat window began with preparation probes attached');
   const depth=await page.evaluate(()=>(window as any).qaEndDepthFirstUse());
   await fs.writeFile(path.join(out,'gate-depth.json'),JSON.stringify({...depth,releasedAtTick:state.tick}));
   gateReleased=true;
  }
  if(state.skipSample)skipped.push({tick:state.tick,seconds:state.seconds,reason:state.skipSample});
  if(state.sample){samples.push({requestedSecond:windows.shift(),...state.sample});await report();console.log(JSON.stringify({stage:17,tick:state.tick,samples:samples.length}));}
  if((cpuWindow&&cpuProfile)||(state.stage===17&&state.seconds>=90))break;
  assert.ok(!['lost','finished'].includes(state.phase)&&state.stage<=17);
  if(state.special==='loot'&&state.mapReady&&!state.pending&&!state.ready.kind){
   if(await action(page,'special-claim').isVisible())await action(page,'special-claim').click();
   await action(page,'special-return').click();
  }else if(state.phase==='battle'&&state.paused&&!state.decision&&!state.pending&&!state.special&&!state.ready.kind){
   const resume=page.locator('.pause-actions [data-action=pause]:visible').first();if(await resume.isVisible())await resume.click();
  }
  if(state.tick!==lastTick){lastTick=state.tick;progress=performance.now();}
  assert.ok(performance.now()-progress<510000,'Stage 17 stopped progressing');
  await page.waitForTimeout(frameWindow?400:200);
 }
 assert.equal(samples.length,frameWindow?0:2);
 if(cpuWindow)assert.ok(cpuProfile,'The CPU sample did not cover the requested combat interval');
 if(routeWindow)assert.ok(routeStudy && (routeStudy as {calls:number}).calls>0,'No route sample was recorded');
 if(gateDepth)assert.ok(gateReleased,'Preparation probes were not removed before the combat window');
 if(renderStudy){
  await fs.writeFile(path.join(out,'render-work.json'),JSON.stringify(await renderStudy.finish()));
  if(!packed&&process.env.SC2_QA_RENDER_CAMERA==='1'){
   const camera=await renderStudy.camera().catch(cause=>({status:'capture failed',error:String(cause)}));
   await fs.writeFile(path.join(out,'camera-work.json'),JSON.stringify(camera));
  }
 }
 if(passCapture){
  await fs.writeFile(path.join(out,'passes.json'),JSON.stringify(await page.evaluate(()=>(window as any).qaEndPassFlush())));
  const gpuTrace=await passCapture.finish();passCapture=undefined;
  await fs.writeFile(path.join(out,'pass-capture.json'),JSON.stringify({app,focus:passWindows,gpuTrace}));
 }
 if(effects)await effects(out);
 if(depthFirstUse)await fs.writeFile(path.join(out,'depth-first.json'),JSON.stringify(await page.evaluate(()=>(window as any).qaEndDepthFirstUse())));
 battleState=await page.evaluate(frameWindow=>{
  const g=window as any;g.qaStage17.stop();const {firstHit,windows,resources}=g.qaStage17.report();
  if(frameWindow){
   const combat=windows.find((row:{label:string})=>row.label==='combat');
   if(!combat||!(combat.draws.count>=combat.frameMs.count*.85))throw Error('Missing ordinary combat draw observations');
  }
  return {firstHit,states:g.qaStage17.states,...(frameWindow?{windows,resources}:null)};
 },frameWindow);
 if(vertexWindow){
  const {sampleEquivalentVertices}=await import('./qa-v15-equivalent-vertices.mjs');
  const result=await sampleEquivalentVertices(page,process.env.SC2_QA_IDENTITY_BIND==='1'?'bind':'indices');
  assert.equal(result.stage,17);
  samples.push(result);
  await page.screenshot({path:path.join(out,'field.png')});
 }
 phase='finished';
} catch(cause){error={phase,cause:String(cause),state:await page?.evaluate(()=>({tick:(window as any).qaWorld?.tick,ready:(window as any).qaReady?.state})).catch(()=>null)};throw cause;}
finally{
 if(stopCpu)await stopCpu().catch(()=>{});
 if(stopNeighbour)await stopNeighbour().catch(()=>{});
 try{if(passCapture)await passCapture.finish().catch(()=>{});}finally{try{await browser?.close();}finally{await server.close();}}
 if(pids.length)await waitForExit(pids);
 cleanup=await confirmBrowserExit(profile,Number(new URL(server.url).port),[{system:{processes:pids.map(id=>({id}))}}]);
 await report();
}
