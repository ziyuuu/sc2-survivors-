import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium, type BrowserContext, type Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive.ts';
import {action, bindRelease, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {startQaReleaseServer} from './qa-release-server.mjs';
import {checkpointIdentity, coldResumeFixture, digest, verifyColdResumeFixture} from './qa-v15-cold-resume-fixture.mts';
import {bindEntryAssetStore, captureEntryWarmCensus, installEntryCriticalProbe, summarizeEntryCritical} from './qa-v15-entry-critical-probe.mjs';
import {installProjectionWarmTrial, projectionTrialBlockers} from './qa-v15-projection-warm-trial.mjs';
import {specialFixture,verifyLateRecall,verifySpecialStage} from './qa-v15-apparition-special.mts';

const args = process.argv.slice(2);
const preflight = args.at(-1)==='--preflight';
if(preflight)args.pop();
const [rootArg, edition = 'original', trial, candidateArg, countArg = '1', firstOrder = 'AB'] = args;
const compact = edition==='compact';
const productTrial = trial === '--projection-product';
const specialTrial = trial === '--projection-special';
const recallTrial = trial === '--projection-recall';
const projectionTrial = trial === '--projection-ab' || productTrial;
const pairs = Number(countArg);
assert.ok(rootArg && ['original', 'compact'].includes(edition) &&
 (!trial || trial==='--projection-ab'&&edition==='original' || productTrial && candidateArg && [1, 2, 3, 4, 5].includes(pairs) && ['AB', 'BA'].includes(firstOrder) ||
  (specialTrial||recallTrial) && edition==='original' && candidateArg),
 'Provide a formal release root and original|compact, optionally --projection-product <candidate> [pairs] [AB|BA], or original diagnostics. Append --preflight to check files and the fixture without opening Chrome.');
const fixture = await coldResumeFixture();
assert.equal(fixture.sha256, '94c9a881b5228ca8511c45cf36860eb871416abeadedc3174d0e0107859e94a8');
const fixedSteps = await verifyColdResumeFixture(fixture.raw, projectionTrial || rootArg === '--check');
assert.equal(fixedSteps.firstHitTick, 124210);
const snapshot = readArchive(fixture.raw).bundle.run!;
if (rootArg === '--check') {
 const ledger = summarizeEntryCritical({spans: [
  {phase: 'load', label: 'snapshot', start: 1, end: 11, syncEnd: 2},
  {phase: 'load', label: 'sound-banks', start: 4, end: 12, syncEnd: 5},
  {phase: 'load', label: 'compile', start: 3, end: 7, syncEnd: 4},
 ], frames: [2, 5, 1], active: []});
 assert.deepEqual(ledger.byGate.load.majorExclusiveAndOverlappingMs, {'snapshot': 3, 'snapshot+sound-banks': 7, 'sound-banks': 1});
 assert.equal(ledger.byGate.load.byMethod.compile.postReturnUpperMs, 3);
 const blockers = projectionTrialBlockers(snapshot.state, snapshot.starship!.runtime);
 assert.deepEqual(blockers, []);
 console.log(JSON.stringify({fixture: fixture.sha256, fixedSteps, frames: ledger.frames, projectionTrialBlockers: blockers}));
} else await run();

async function run() {
 const root = await fs.realpath(rootArg);
 const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
 assert.equal(release.appBuildId, '3dc90c9100d6193e1a2bce92d161ec2e882c9d1c6a5603b9441685842a220aa0');
 assert.equal(release.runSchema, 32);
 assert.equal(Boolean(release.packedWorker), compact);
 const candidate = productTrial||specialTrial||recallTrial ? await fs.realpath(candidateArg!) : null;
 const candidateRelease = candidate ? JSON.parse(await fs.readFile(path.join(candidate, 'web-release.json'), 'utf8')) : null;
 if(candidateRelease){
  assert.notEqual(candidateRelease.appBuildId,release.appBuildId);
  assert.deepEqual([candidateRelease.runSchema,candidateRelease.release,candidateRelease.manifest],
   [release.runSchema,release.release,release.manifest]);
  assert.equal(Boolean(candidateRelease.packedWorker),compact);
 }
 if(compact){
  const controlManifest=await verifyPackedRelease(root,release);
  if(candidateRelease){
   assert.equal(candidateRelease.sourceWebRelease,release.sourceWebRelease);
   assert.equal(await verifyPackedRelease(candidate!,candidateRelease),controlManifest);
  }
 }
 if(preflight){
  const identity=(r:typeof release)=>({app:r.appBuildId,resourceRelease:r.release,schema:r.runSchema,
   worker:r.packedWorker,workerSha256:r.packedWorkerSha256});
  console.log(JSON.stringify({label:'preflight',edition,control:identity(release),candidate:candidateRelease?identity(candidateRelease):null,
   expectedPreset:compact?'low':null,fixture:fixture.sha256,fixedSteps,requestedPairs:projectionTrial?pairs:null}));
  return;
 }
 const local = await fs.realpath('reports/local');
 const scratch = await fs.mkdtemp(path.join(local, 'v15-resume-critical-'));
 const profile = path.join(scratch, 'chrome');
 const port = edition === 'original' ? 45481 : 45482;
 let server = await startQaReleaseServer(root, port);
 let serverRoot = root;
 if(!specialTrial&&!recallTrial)console.log(JSON.stringify({label: 'run-started', edition, app: release.appBuildId, assetRelease: release.release,
  fixture: fixture.sha256, fixedSteps, origin: server.url}));
 try {
  if(specialTrial||recallTrial){
   const special=specialFixture(recallTrial);
   await server.close();
   server=await startQaReleaseServer(candidate!,port,root);
   serverRoot=candidate!;
   console.log(JSON.stringify({label:'projection-qualification-started',mode:trial,app:candidateRelease.appBuildId,
    assetRelease:release.release,fixture:digest(special.raw),origin:server.url,seed:special.seed,stage:special.stage}));
   const result=await isolated('B',profile,async page=>{
    await action(page,'settings').click();
    await page.locator('[data-action=settings-tab][data-tab=saves]').click();
    const picker=page.waitForEvent('filechooser');
    await action(page,'menu-load-file').click();
    await (await picker).setFiles({name:'v15-special.json',mimeType:'application/json',buffer:Buffer.from(special.raw)});
    return recallTrial?verifyLateRecall(page,special.itemId!,scratch,()=>enterShop(page)):
     verifySpecialStage(page,special.runId,scratch,()=>enterShop(page),()=>depart(page));
   });
   console.log(JSON.stringify({label:recallTrial?'projection-recall':'projection-special',seed:special.seed,...result}));
   return;
  }
  const durable = await isolated('seed', profile, async page => {
   if (compact) {
    await action(page, 'settings').click();
    await page.locator('[data-action=settings-tab][data-tab=graphics]').click();
    await page.locator('[data-setting=graphics-preset]:visible').selectOption('low');
    await action(page, 'settings-back').click();
    await verifyCompactLow(page);
   }
   await action(page, 'settings').click();
   await page.locator('[data-action=settings-tab][data-tab=saves]').click();
   const picker = page.waitForEvent('filechooser');
   await action(page, 'menu-load-file').click();
   await (await picker).setFiles({name: 'v15-measurement.json', mimeType: 'application/json', buffer: Buffer.from(fixture.raw)});
   await enterShop(page);
   await page.waitForFunction(() => {
    const save = (window as any).__SC2_REPORT__().save;
    return save.savedAt > 0 && !save.busy;
   });
   const raw = await currentArchive(page);
   assert.deepEqual(checkpointIdentity(readArchive(raw).bundle.run!.state), fixture.state);
   return {sha256: digest(raw), scope: 'formal-import checkpoint before any fighting', memory: await residency(page)};
  });
  console.log(JSON.stringify({label: 'persisted-seed-closed', ...durable}));
  const orders = productTrial ? Array.from({length:pairs},(_,i)=>i%2===0?firstOrder:[...firstOrder].reverse().join(''))
   : projectionTrial ? ['AB'] : ['restart'];
  for(const [index,order] of orders.entries()){
   const samples=new Map<string,{receipt:unknown;hitMs:number;heavyAfterDeparture:number|null;maxFrameMs:number}>();
   for (const tag of projectionTrial ? [...order] : ['restart']) {
   const targetRoot = tag==='B'&&candidate ? candidate : root;
   if(targetRoot!==serverRoot){
    await server.close();
    server=await startQaReleaseServer(targetRoot,port,edition==='original'?root:targetRoot);
    serverRoot=targetRoot;
   }
   const measureProfile = projectionTrial ? path.join(scratch, (index+1)+'-'+tag) : profile;
   if (projectionTrial) await fs.cp(profile, measureProfile, {recursive: true, force: false, errorOnExist: true});
   const receipt = await isolated(tag, measureProfile, async page => {
   const raw = await currentArchive(page);
   assert.equal(digest(raw), durable.sha256);
   if (projectionTrial) {
    const durableRun = readArchive(raw).bundle.run!;
    assert.deepEqual(projectionTrialBlockers(durableRun.state, durableRun.starship!.runtime), []);
   }
   await page.evaluate(({tag, install, blockers, modify, compact}) => {
    if (tag === 'restart') return;
    const g = window as any;
    g.qaProjectionTrial = new Function('return (' + install + ')')()(g.qaView, g.qaReady, g.qaWorld, tag,
     new Function('return (' + blockers + ')')(), modify, compact);
   }, {tag, install: installProjectionWarmTrial.toString(), blockers: projectionTrialBlockers.toString(), modify: !productTrial, compact});
   const title = await residency(page);
   await bindEntryAssetStore(page);
   await page.evaluate(({source, census}) => {
    const g = window as any;
    const install = new Function('return (' + source + ')')();
    g.qaEntryCritical = install(g.qaView, g.qaReady, g.qaWorld, g.qaAssetStore, {
     heavy: ['SiegeTankAttackImpact', 'SiegeTankSiegedAttackImpact', 'GhostNukeExplode'],
     census: census ? new Function('return (' + census + ')')() : undefined,
    });
    g.qaEntryCritical.mark('title', {}, g.qaTitleAt);
    g.qaEntryCritical.mark('begin');
   }, {source: installEntryCriticalProbe.toString(), census: projectionTrial ? captureEntryWarmCensus.toString() : null});
   try {
    await action(page, 'save-continue').click();
    await waitReady(page);
    const armed = await residency(page, false);
    await action(page, 'flow-continue').click();
    await waitShop(page);
    assert.deepEqual(await page.evaluate(() => {
     const w = (window as any).qaWorld;
     return {phase: w.phase, stage: w.stage, tick: w.tick, time: w.time, round: w.endless?.round ?? 0,
      runId: w.runId, shots: w.stats.shots, minerals: w.wallet.minerals, gas: w.wallet.gas,
      units: [...w.entities.values()].sort((a: any, b: any) => a.id - b.id).map((u: any) => [u.id, u.unitType, u.owner, u.hp, u.x, u.z])};
    }), fixture.state);
    await depart(page);
    await page.waitForFunction(() => (window as any).qaEntryCritical.state().marks.tenSeconds, null, {timeout: 60_000, polling: 100});
    const live = await residency(page);
    const probe = await finish(page);
    const compactLive = compact ? await verifyCompactLow(page,true) : null;
    assert.equal(probe.marks.firstStep?.tick, 124201);
    assert.equal(probe.marks.firstShot?.tick, 124203);
    assert.equal(probe.marks.firstHit?.tick, fixedSteps.firstHitTick);
    assert.deepEqual([probe.marks.firstHit?.source, probe.marks.firstHit?.target], [fixedSteps.firstHit.source, fixedSteps.firstHit.target]);
    assert.deepEqual(live.errors, []);
    const projection = await page.evaluate(() => (window as any).qaProjectionTrial?.report());
    if (projectionTrial) {
     assert.deepEqual(projection.ineligible, []);
     assert.equal(projection.liveTransparent, 0);
     assert.equal(projection.activated, !productTrial && tag === 'B');
     assert.ok(projection.groups.length > 0 && projection.groups.some((g: any) => g.ordinary > 0));
     assert.equal(projection.groups.some((g: any) => g.transparent > 0), tag === 'A');
     assert.ok(probe.marks.firstDeath,'First death must occur naturally');
     if(compact){
      assert.equal(probe.marks.firstSourceEffect,undefined);
      assert.equal(probe.heavy.length,0,'The packed low preset does not draw full combat particles');
     }else assert.ok(probe.heavy.length,'Heavy source effect must occur naturally');
     assert.deepEqual([probe.marks.firstDeath.tick, probe.marks.firstDeath.source, probe.marks.firstDeath.unit],
      [fixedSteps.firstDeath?.tick, fixedSteps.firstDeath?.id, fixedSteps.firstDeath?.unit]);
    }
    const summary=summarizeEntryCritical(probe);
    console.log(JSON.stringify({label: 'real-resume-critical', pair:index+1, tag, title, armed, live, compactLow:compactLive, projection, ...summary}));
    await action(page, 'pause').click();
    await action(page, 'restart').click();
    await action(page, 'menu-new').waitFor();
    await action(page, 'starship').click();
    await page.locator('#native-starship').waitFor({state: 'visible'});
    const flagshipEntry = await residency(page);
    await page.waitForFunction(at => performance.now() >= at + 30000, flagshipEntry.at, {timeout: 40000, polling: 250});
    const flagshipSettled = await residency(page);
    const checkpoint = readArchive(await currentArchive(page)).bundle.run!;
    assert.equal(checkpoint.state.runId, fixture.state.runId);
    console.log(JSON.stringify({label: 'flagship-with-live-checkpoint', pair:index+1, tag, flagshipEntry, flagshipSettled,
     stillHasRun: {tick: checkpoint.state.tick, phase: checkpoint.state.phase, round: checkpoint.state.endless?.round, runId: checkpoint.state.runId}}));
    return {receipt:[probe.marks.firstStep.tick, probe.marks.firstShot.tick, probe.marks.firstHit.tick,
     probe.marks.firstDeath?.tick, probe.marks.firstDeath?.source, probe.marks.firstDeath?.revealed,
     probe.heavy[0]?.model??null], hitMs:probe.marks.firstHit.at-probe.marks.continue.at,
     heavyAfterDeparture:probe.heavy[0]?probe.heavy[0].at-probe.marks.depart.at:null,maxFrameMs:summary.frames.max};
   } catch (error) {
    const data = await finish(page);
    if (data) console.log(JSON.stringify({label: 'partial-critical', ...summarizeEntryCritical(data)}));
    throw error;
   } finally {
    await page.evaluate(() => {
     const g = window as any;
     g.qaProjectionTrial?.restore();
     delete g.qaProjectionTrial;
    });
   }
   });
   samples.set(tag,receipt);
   if(projectionTrial){
    const closed=await fs.realpath(measureProfile);
    assert.equal(path.dirname(closed),scratch);
    await fs.rm(closed,{recursive:true,force:true,maxRetries:3,retryDelay:300});
   }
   }
   if(projectionTrial){
    const a=samples.get('A')!,b=samples.get('B')!;
    assert.deepEqual(b.receipt,a.receipt);
    const gain=(a.hitMs-b.hitMs)/a.hitMs;
    console.log(JSON.stringify({label:'projection-pair',productTrial,pair:index+1,order,a,b,gain}));
    if(productTrial&&index===0&&gain<.1)break;
   }
  }
 } finally {
  try {await server.close(); console.log(JSON.stringify({label: 'server-exited', origin: server.url}));}
  finally {
   const physical = await fs.realpath(scratch);
   assert.equal(path.dirname(physical), local);
   assert.match(path.basename(physical), /^v15-resume-critical-[a-zA-Z0-9]+$/);
   await fs.rm(physical, {recursive: true, force: true, maxRetries: 3, retryDelay: 300});
  }
 }

 async function isolated<T>(tag: string, sessionDirectory: string, work: (page: Page) => Promise<T>) {
  let context: BrowserContext | undefined;
  const pids = new Set<number>(), pageErrors: string[] = [];
  try {
   context = await chromium.launchPersistentContext(sessionDirectory, {channel: 'chrome', viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
    args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
   const page = context.pages()[0] ?? await context.newPage();
   page.on('pageerror', error => pageErrors.push(String(error)));
   await page.addInitScript(() => {
    const g = window as any;
    g.__name = (x: unknown) => x;
    document.addEventListener('sc2-opening-finish', () => {g.qaTitleAt = performance.now();}, {once: true});
   });
   for (const pid of (await systemMemory(page)).pids) pids.add(pid);
   await page.goto(server.url, {waitUntil: 'domcontentloaded'});
   await action(page, 'menu-new').click({trial: true, timeout: 260_000});
   const launched=tag==='B'&&candidateRelease?candidateRelease:release;
   assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'),launched.appBuildId);
   const gpu = await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#battle')!.getContext('webgl2')!;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    return {renderer: String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)),
     worker: navigator.serviceWorker.controller?.scriptURL, workerState:navigator.serviceWorker.controller?.state,
     launcherWorker:(window as any).__SC2_PACK_WORKER_FILE__};
   });
   assert.doesNotMatch(gpu.renderer, /swiftshader|llvmpipe|software rasterizer/i);
   if(launched.packedWorker){
    assert.equal(gpu.launcherWorker,launched.packedWorker);
    assert.equal(gpu.worker,new URL(launched.packedWorker,server.url+'/').href);
    assert.equal(gpu.workerState,'activated');
   }
   await bindRelease(page);
   const low=compact&&tag!=='seed'?await verifyCompactLow(page):undefined;
   console.log(JSON.stringify({label: 'title-available', tag, ...gpu, low}));
   const result = await work(page);
   assert.deepEqual(pageErrors, []);
   return result;
  } finally {
   const page = context?.pages()[0];
   if (page) for (const pid of (await systemMemory(page).catch(() => null))?.pids ?? []) pids.add(pid);
   await context?.close();
   if (pids.size) await waitForExit([...pids]);
   console.log(JSON.stringify({label: 'chrome-exited', tag, pids: [...pids]}));
  }
 }
}

async function verifyPackedRelease(root:string,release:{packedWorker:string;packedWorkerSha256:string;packedWorkerProtocol:number;manifest:string;release:string}){
 assert.match(release.packedWorker,/^sites-sw\.[a-f0-9]{20}\.js$/);
 assert.equal(release.packedWorkerProtocol,1);
 assert.equal(release.packedWorker,'sites-sw.'+release.packedWorkerSha256.slice(0,20)+'.js');
 assert.equal(digest(await fs.readFile(path.join(root,release.packedWorker),'utf8')),release.packedWorkerSha256);
 assert.equal(release.manifest,'asset-manifest.'+release.release+'.json');
 await fs.access(path.join(root,'sites-pack-index.js'));
 const manifest=await fs.readFile(path.join(root,release.manifest),'utf8');
 assert.equal(JSON.parse(manifest).release,release.release);
 return digest(manifest);
}

async function verifyCompactLow(page:Page,applied=false){
 const settings=await page.evaluate(()=>{
  const {qaView:view}=window as any;
  return {packed:view.optimizedGraphics,preset:view.graphicsPreset,texture:view.textureQuality,pending:view.textureQualityPending,
   detail:view.combatDetailQuality,resolution:view.quality,animation:view.animationMode,sourceEffects:view.sourceCombatEffects.sourceScene.visible,
   danger:view.lowDanger.report()};
 });
 assert.deepEqual([settings.packed,settings.preset,settings.texture,settings.detail,settings.resolution,settings.animation,
  settings.sourceEffects,settings.danger.enabled,settings.danger.texture],[true,'low','low','low','performance','complete',false,true,'fx.acid.0']);
 if(applied)assert.equal(settings.pending,false);
 return settings;
}

async function currentArchive(page: Page) {
 return page.evaluate(() => new Promise<string>((resolve, reject) => {
  const request = indexedDB.open('sc2-survivors-saves', 1);
  request.onupgradeneeded = () => request.transaction?.abort();
  request.onerror = () => reject(request.error);
  request.onsuccess = () => {
   const db = request.result, tx = db.transaction('snapshots', 'readonly'), slot = tx.objectStore('snapshots').get('current');
   tx.oncomplete = () => {db.close(); typeof slot.result === 'string' ? resolve(slot.result) : reject(Error('No current checkpoint'));};
   tx.onabort = tx.onerror = () => {db.close(); reject(tx.error);};
  };
 }));
}

async function waitReady(page: Page) {
 const handle = await page.waitForFunction(() => {
  const s = (window as any).qaReady.state;
  return ['ready', 'error'].includes(s.phase) ? {...s} : false;
 }, null, {timeout: 510000, polling: 100});
 const state = await handle.jsonValue(); await handle.dispose();
 assert.equal(state.phase, 'ready', JSON.stringify(state));
}

async function waitShop(page: Page) {
 await page.waitForFunction(() => {
  const g = window as any;
  return !g.qaReady.state.kind && g.qaWorld.phase === 'reward';
 }, null, {timeout: 30000});
}

async function enterShop(page: Page) {
 await waitReady(page);
 await action(page, 'flow-continue').click();
 await waitShop(page);
}

async function depart(page: Page) {
 for (let i = 0; i < 8; i++) {
  const phase = await page.evaluate(() => (window as any).qaWorld.phase);
  if (phase === 'battle') return;
  const later = action(page, 'armed-node-later'), armed = action(page, 'armed-node');
  await (await later.isVisible() ? later : await armed.isVisible() ? armed : action(page, 'skip')).click();
  const gate = await page.waitForFunction(() => {
   const s = (window as any).qaReady.state;
   return !s.kind || s.phase === 'error' ? {...s} : false;
  }, null, {timeout: 510000});
  const state = await gate.jsonValue(); await gate.dispose();
  assert.notEqual(state.phase, 'error', JSON.stringify(state));
 }
 throw Error('The shop did not proceed to live battle');
}

async function finish(page: Page) {
 return page.evaluate(() => {
  const g = window as any;
  if (!g.qaEntryCritical) return null;
  const result = g.qaEntryCritical.finish();
  delete g.qaEntryCritical;
  return result;
 });
}

async function residency(page: Page, host = true) {
 const app = await page.evaluate(() => {
  const g = window as any, w = g.qaWorld, view = g.qaView, r = g.__SC2_REPORT__();
  const backing = new Map<object, number>();
  for (const batch of view.gpu.values()) batch.retainedResources(backing);
  return {at: performance.now(), phase: w.phase, stage: w.stage, round: w.endless?.round, tick: w.tick, units: w.entities.size,
   models: view.gpu.size, modelBytes: [...backing.values()].reduce((n, bytes) => n + bytes, 0),
   mapReady: view.mapTerrain === w.endlessField, errors: r.errors, detail: r.combatDetail, readiness: r.readiness,
   tracker: r.resourceMemory, embedded: r.embeddedAssets, audio: {pcm: r.audio.pcmBytes, decode: r.audio.decode,
    rejected: r.audio.nativeRejected, errors: r.audio.errors, active: r.audio.activeVoices}, canContinue: r.save.canResume,
   projection: g.qaProjectionTrial?.census()};
 });
 return host ? {...app, host: await systemMemory(page)} : app;
}
