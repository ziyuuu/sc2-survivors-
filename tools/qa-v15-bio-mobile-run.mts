import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { readArchive } from '../src/persistence/archive';
import { action, bindRelease, systemMemory } from './qa-v15-residency-final.mts';
import { confirmBrowserExit, watchFixedGrowthWitness } from './qa-v15-rigid-growth-browser.mjs';
import { startQaReleaseServer } from './qa-release-server.mjs';
import { startSourcePackedServer } from './qa-v15-source-interleaved-packed.mjs';
import { installBioMobileWindow } from './qa-v15-bio-mobile-window.mjs';
import { prepareCombatCpuProfile } from './qa-v15-combat-cpu-profile.mjs';
import { openUsbGame } from './qa-v22-usb-browser.mjs';
import { installPhoneStallProbe, watchDetachedPhoneWindow } from './qa-v22-phone-stall.mjs';

const [mode, rootArg, app, checkpoint, layout, tier = 'auto', secFrom = '2', secTo = '26'] = process.argv.slice(2);
assert.ok(['verify', 'clean', 'split', 'profile', 'visual', 'native'].includes(mode) && rootArg && /^[a-f\d]{64}$/.test(app) && checkpoint,
  'Use verify|clean|split|profile|visual|native <packed root> <app SHA> <isolated stage-17 checkpoint> <usb|WIDTHxHEIGHT@DPR> [auto|low|medium|high] [from second] [to second]');
const root = path.resolve(rootArg);
const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
assert.deepEqual([release.appBuildId, release.runSchema], [app, 32]);
assert.match(release.packedWorker, /^sites-sw\.[a-f\d]{20}\.js$/);
const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
assert.ok(html.includes(app) && html.includes(release.manifest));
const launcherName = /<script type="module"[^>]*src="\.\/(assets\/index-[\w-]+\.js)"/.exec(html)?.[1];
assert.ok(launcherName);
const launcher = await fs.readFile(path.join(root, launcherName), 'utf8');
assert.ok(launcher.includes(release.packedWorker));
const gzip = launcher.match(/sc2-entry\.[a-f\d]{16}\.js\.gz/)?.[0];
assert.ok(gzip);
assert.equal(sha(await fs.readFile(path.join(root, release.packedWorker))), release.packedWorkerSha256);
assert.equal(sha(await fs.readFile(path.join(root, 'assets', gzip))), release.compressedEntrySha256);

const raw = await fs.readFile(checkpoint);
const saved = readArchive(raw.toString()).bundle.run;
assert.ok(saved);
const initial = saved.state, bio = initial.expedition.bio;
assert.deepEqual([initial.stage, initial.phase, initial.rewardRound, saved.config.race], [17, 'reward', 'random', 'terran']);
assert.ok(bio);
const identity = {app, resource: release.release, worker: release.packedWorker,
  stage: initial.stage, tick: initial.tick, bioPoints: initial.expedition.build?.counts.bio};
if (mode === 'verify') {
  console.log(JSON.stringify(identity));
  process.exit(0);
}

const onPhone = layout === 'usb';
if (mode === 'native') assert.ok(onPhone, 'Detached inspection requires a USB device');
const dimensions = /^(\d{3,4})x(\d{3,4})@(\d(?:\.\d+)?)$/.exec(layout ?? '');
assert.ok((onPhone || dimensions) && ['auto', 'low', 'medium', 'high'].includes(tier), 'Supply usb or the simulated mobile CSS viewport and DPR');
const [, width, height, pixelRatio] = dimensions?.map(Number) ?? [];
const from = Number(secFrom), to = Number(secTo);
assert.ok(Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to > from && to <= 100);
if (mode === 'profile') assert.ok(tier === 'medium' && from <= 20 && to >= 26, 'The focused middle-tier profile covers 20–26 seconds');
const fixedTicks = [2, 10, 18, 20, 22, 24, 25].filter(second => second >= from && second < to).map(second => initial.tick + 60 * second);

async function bindFixedStep(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const group = 'bio-mobile-fixed-step';
  const props = (objectId: string) => cdp.send('Runtime.getProperties', {objectId, ownProperties:true});
  try {
    const name = await page.evaluate(() => /simulationBacklogSeconds:([\w$]+)\.accumulator/.exec((window as any).__SC2_REPORT__.toString())?.[1]);
    assert.ok(name);
    const fn = (await cdp.send('Runtime.evaluate', {expression: 'window.__SC2_REPORT__', objectGroup: group})).result.objectId!;
    const scopes = (await props(fn)).internalProperties?.find(p => p.name === '[[Scopes]]')?.value?.objectId;
    assert.ok(scopes);
    for (const {value} of (await props(scopes)).result) {
      if (!value?.objectId || value.description === 'Global') continue;
      const id = (await props(value.objectId)).result.find(p => p.name === name)?.value?.objectId;
      if (!id) continue;
      const assign = await cdp.send('Runtime.callFunctionOn', {objectId: id, functionDeclaration: 'function(){window.qaDriver=this}'});
      assert.ok(!assign.exceptionDetails);
      return;
    }
    throw Error('Fixed stepper is unavailable in the packed production reporter');
  } finally {
    await cdp.send('Runtime.releaseObjectGroup', {objectGroup: group});
    await cdp.detach();
  }
}

async function waitForBattleSecond(page: Page, seconds: number) {
  return page.waitForFunction(seconds => {
    const {qaWorld:w,qaView:v,qaReady:ready} = window as any;
    if (w.stage !== 18 || w.phase !== 'battle' || w.stageElapsed < seconds || ready.state.kind || v.assetsPending || v.backgroundBusy ||
      v.entryPreparation || w.paused || w.interfacePaused || w.requiresPlayerDecision || w.specialStages.active || document.hidden) return false;
    return {tick:w.tick, seconds:w.stageElapsed};
  }, seconds, {timeout:150000,polling:'raf'});
}

async function readBattleClock(page: Page) {
  return page.evaluate(() => {
    const {qaWorld:w} = window as any;
    return {tick:w.tick, seconds:w.stageElapsed};
  });
}

async function claimCheckpointNodes(page: Page) {
  const panel = page.locator('[data-ui-route="armed-node"]:visible');
  const first = action(page, 'skip').or(panel).first();
  await first.waitFor({timeout:30000});
  const claimed: string[] = [];
  for (const id of ['BIO-O01','BIO-O03']) {
    if (!await panel.isVisible()) break;
    const card = panel.locator(`button[data-action="armed-node"][data-node="${id}"]:enabled`);
    await card.click();
    await page.waitForFunction(id => (window as any).qaWorld.expedition.build.extraOrange?.some((m: any) => m.claimed === id), id);
    claimed.push(id);
    if (id === 'BIO-O01') await panel.locator('button[data-node="BIO-O03"]:only-of-type, button[data-node="BIO-O03"][data-milestone$=":18"]').first().waitFor();
  }
  await action(page, 'skip').waitFor();
  return claimed;
}

const work = await fs.mkdtemp(path.resolve(process.env.SC2_QA_RUN_DIR ?? 'reports/local', 'v15-bio-mobile-'));
const profile = path.join(work, 'isolated-chrome');
const server = process.env.SC2_QA_PACKED_ASSETS
  ? await startSourcePackedServer(root, path.resolve(process.env.SC2_QA_PACKED_ASSETS))
  : await startQaReleaseServer(root);
const errors: string[] = [];
const progress: unknown[] = [];
let finishNative: ((result:any)=>void) | undefined;
function bounded<T>(work: Promise<T>, milliseconds: number, label: string): Promise<T> {
  return new Promise((resolve,reject) => {
    const timer = setTimeout(() => reject(new Error(label + ' timed out')), milliseconds);
    work.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}
let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined, pids: number[] = [];
let page: Page | undefined, output: unknown, cleanup: unknown;
let phone: Awaited<ReturnType<typeof openUsbGame>> | undefined;
let healthTimer: ReturnType<typeof setTimeout> | undefined;
let sampler: Awaited<ReturnType<typeof prepareCombatCpuProfile>> | undefined;
console.log(JSON.stringify({work, identity, target:onPhone ? 'USB Android browser' : 'desktop Chrome with mobile viewport', layout, tier}));
try {
  if (onPhone) {
    phone = await openUsbGame(server.url, process.env.SC2_QA_PHONE_BROWSER ?? 'com.android.chrome', event => {
      progress.push(event);
      console.log('phone',JSON.stringify(event));
      if (event[0] === 'native-end') finishNative?.(event[2]);
    });
    page = phone.page;
    if (process.env.SC2_QA_PHONE_MEMORY === '1') {
      progress.push(['android-at-open',Date.now(),await phone.health()]);
    }
  } else {
    context = await chromium.launchPersistentContext(profile, {channel:'chrome', isMobile:true, hasTouch:true,
      viewport:{width,height}, deviceScaleFactor: pixelRatio, args:['--no-proxy-server','--enable-gpu']});
    page = context.pages()[0] ?? await context.newPage();
  }
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => {errors.push(String(e)); console.log('page error',String(e).slice(0,180));});
  page.on('crash', () => {errors.push('renderer crashed'); console.log('renderer crashed');});
  if (phone) {
    page.on('console', message => {
      const msg = message.text();
      if (msg.startsWith('qa-stage18:')) {
        const event = JSON.parse(msg.slice('qa-stage18:'.length));
        progress.push(event);
        console.log('phone',JSON.stringify(event));
      }
    });
    await page.addInitScript(beacon => {
      (window as any).__name ??= (value: unknown) => value;
      const log = (kind:string, info:unknown) => {
        const message = JSON.stringify([kind,Math.round(performance.now()),info]);
        if (!navigator.sendBeacon(beacon,message)) console.info('qa-stage18:' + message);
      };
      log('page',true);
      document.addEventListener('visibilitychange', () => log('visible', !document.hidden));
      window.addEventListener('webglcontextlost', () => log('lost', true), true);
      window.addEventListener('webglcontextrestored', () => log('restored', true), true);
      window.addEventListener('error', event => {
        if (event instanceof ErrorEvent) log('runtime-error',[event.message.slice(0,160),event.lineno,event.colno]);
      });
      window.addEventListener('unhandledrejection', event => log('promise-error',String(event.reason).slice(0,160)));
      window.addEventListener('pagehide', () => log('pagehide',true));
      document.addEventListener('freeze', () => log('frozen',true));
      document.addEventListener('resume', () => log('frozen',false));
      let prev = '', beat = 0;
      setInterval(() => {
        const {qaWorld:w,qaReady:r,qaView:v} = window as any;
        if (!w) return;
        const info = [w.stage,w.phase,Math.floor(w.stageElapsed / 5)*5,r?.state?.kind,r?.state?.phase,v?.assetsPending,document.hidden,w.paused,w.interfacePaused,w.requiresPlayerDecision];
        const key = JSON.stringify(info);
        if (w.stage === 18 && ++beat % 4 === 0) log('heartbeat',[w.tick,document.hidden,r?.state?.phase,w.phase,v.assetsPending]);
        if (key !== prev) {
          prev = key; log('stage',info);
          const end = Number(info[2]);
          const slice = (window as any).qaBioMobileWindow?.recent(end-5,end);
          if (slice) log('slice',slice);
        }
      }, 2500);
    }, phone.beacon);
  }
  await page.addInitScript(tier => {
    (window as any).__name ??= (value: unknown) => value;
    if (tier !== 'auto') localStorage.setItem('sc2.graphics.v1', JSON.stringify({version:1,preset:tier,tier,texture:tier}));
  }, tier);
  const origin = phone?.origin ?? server.url;
  await page.goto(origin, {waitUntil:'domcontentloaded'});
  await action(page, 'menu-new').waitFor({timeout:270000});
  if (!phone) pids = (await systemMemory(page)).pids;
  await bindRelease(page);
  await bindFixedStep(page);
  assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'), app);
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL), new URL(release.packedWorker, origin).href);
  if (phone) {
    await page.evaluate(async () => {
      try { await document.documentElement.requestFullscreen(); await (screen.orientation as any).lock('landscape'); } catch { /* Read actual viewport below. */ }
      try { await navigator.wakeLock.request('screen'); } catch { /* Samples exclude hidden tabs. */ }
    });
  }
  await action(page, 'settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]:visible').click();
  const picker = page.waitForEvent('filechooser');
  await action(page, 'menu-load-file').click();
  await (await picker).setFiles({name:'isolated-bio-checkpoint.json', mimeType:'application/json', buffer:raw});
  await action(page, 'flow-continue').click({timeout:400000});
  await page.waitForFunction(tick => { const {qaWorld:w,qaReady:ready}=window as any;
    return w.stage === 17 && w.phase === 'reward' && w.tick === tick && !ready.state.kind;
  }, identity.tick, {timeout:90000,polling:150});
  const claimed = await claimCheckpointNodes(page);
  const setup = await page.evaluate(collectTables => {
    const r = (window as any).__SC2_REPORT__();
    const v = (window as any).qaView;
    const gl = v.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    let unitMaterialTables, resourceSnapshot;
    if (collectTables) {
      const buffers=new Set<ArrayBufferLike>();
      const widths:Record<number,number>={};
      let surfaces=0, bytes=0, groups=0;
      for (const batch of v.gpu.values()) {
        if (batch.materialSurfaces.length) groups++;
        for (const surface of batch.materialSurfaces) {
          surfaces++;
          const image=surface.texture.image;
          widths[image.width]=(widths[image.width]??0)+1;
          if (!buffers.has(image.data.buffer)) {
            buffers.add(image.data.buffer);
            bytes+=image.data.buffer.byteLength;
          }
        }
      }
      unitMaterialTables={groups,surfaces,buffers:buffers.size,bytes,widths};
      const backing=new Map<object,number>();
      for (const batch of v.gpu.values()) batch.retainedResources(backing);
      const clips=new Set<any>(), keyframeBuffers=new Set<ArrayBufferLike>();
      for (const batch of v.batches.values()) for (const clip of batch.gltf.animations) clips.add(clip);
      for (const batch of v.gpu.values()) for (const clip of Object.values(batch.actions)) if (clip) clips.add(clip);
      for (const clip of clips) for (const track of clip.tracks) {
        for (const a of [track.times,track.values]) if (ArrayBuffer.isView(a)) keyframeBuffers.add(a.buffer);
      }
      resourceSnapshot={playerTracked:r.resourceMemory,animationAtlasBytes:v.animationAtlasBytes,
        modelBackingBytes:[...backing.values()].reduce((sum,n)=>sum+n,0),glObjects:{...v.renderer.info.memory},
        animationClips:clips.size,keyframeBuffers:keyframeBuffers.size,
        keyframeBytes:[...keyframeBuffers].reduce((sum,buf)=>sum+buf.byteLength,0),
        keyframeBytesOutsideModelReport:[...keyframeBuffers].reduce((sum,buf)=>sum+(backing.has(buf)?0:buf.byteLength),0)};
    }
    return {build:r.appBuildId, resolution:r.resolution, graphics:r.graphics, detail:r.combatDetail,unitMaterialTables,resourceSnapshot,
      canvas:[gl.drawingBufferWidth, gl.drawingBufferHeight], renderer:ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
      gpuPasses:{contact:v.contact.enabled,directional:v.sceneShadows.enabled,refraction:v.refraction.enabled,bloom:v.heroComposer.passes[2]?.enabled},
      css:[innerWidth,innerHeight], dpr:devicePixelRatio, coarse:matchMedia('(pointer:coarse)').matches, touch:navigator.maxTouchPoints};
  }, mode==='split' || mode==='native');
  assert.ok(setup.coarse && setup.touch > 0);
  if (!phone) assert.deepEqual([setup.css,setup.dpr],[[width,height],pixelRatio]);
  if (tier !== 'auto') assert.equal(setup.graphics.preset,tier);
  const thermalBefore = await phone?.thermal();
  console.log(JSON.stringify({ready:true, css:setup.css, canvas:setup.canvas, detail:setup.detail, renderer:setup.renderer, dpr:setup.dpr, device:phone?.info, thermalBefore, unitMaterialTables:setup.unitMaterialTables}));
  if (mode === 'native' && phone) {
    progress.push(['ready-resources',Date.now(),setup.resourceSnapshot]);
    if (process.env.SC2_QA_PHONE_GC_TRIAL === '1') {
      const inspector=await page.context().newCDPSession(page);
      try {
        const before=await inspector.send('Runtime.getHeapUsage');
        await inspector.send('HeapProfiler.collectGarbage');
        const after=await inspector.send('Runtime.getHeapUsage');
        progress.push(['pre-departure-diagnostic-gc',Date.now(),{before,after}]);
      } finally { await inspector.detach(); }
    }
    const finished=new Promise<any>(resolve=>{finishNative=resolve;});
    await page.evaluate(watchDetachedPhoneWindow,{beacon:phone.beacon,from,to});
    if (process.env.SC2_QA_TRACE_STALL === '1') {
      await page.evaluate(installPhoneStallProbe,phone.beacon);
    }
    if (process.env.SC2_QA_TRACE_STALL === '1' || process.env.SC2_QA_PHONE_MEMORY === '1') {
      const capture=async () => {
        try { const health=await phone!.health();progress.push(['android',Date.now(),health]); }
        catch { /* The device can be disconnected during the diagnostic. */ }
      };
      await capture();
      healthTimer=setTimeout(()=>void capture(),95000);
    }
    await action(page,'skip').click();
    await phone.disconnectInspector();
    const measurement=await bounded(finished,150000,'detached Android display window');
    assert.ok(measurement.firstHit && measurement.all?.n>20);
    output={setup,claimed,measurement,device:phone.info,thermalBefore,thermalAfter:await phone.thermal()};
  } else if (mode === 'visual') {
    assert.ok(!onPhone && tier === 'medium', 'This visual witness uses the desktop mobile viewport');
    const ticks = [20, 21, 22, 24, 26].map(second => initial.tick + second * 60);
    await page.evaluate(watchFixedGrowthWitness, {stage:18, ticks, inspectSource:true,inspectMaterials:process.env.SC2_QA_MATERIAL_WITNESS==='1'});
    await action(page, 'skip').click();
    const witness = await page.evaluate(() => (window as any).qaGrowthWitness);
    assert.equal(witness.reason, 'complete');
    assert.deepEqual(witness.frames.map(f => f.tick), ticks);
    for (const frame of witness.frames) {
      assert.ok(!frame.contextLost && frame.source.counts.particles > 0 && frame.drawCalls > 0 && frame.rgbaGzip);
      await fs.writeFile(path.join(work, 'tick-' + frame.tick + '.rgba.gz'), Buffer.from(frame.rgbaGzip,'base64'));
      delete frame.rgbaGzip;
    }
    output = {setup, claimed, witness};
  } else {
  if (mode === 'profile') {
    sampler = await prepareCombatCpuProfile(page, {sampleUnits:false,
      additionalMethods:{sourceEffects:'qaView.sourceCombatEffects.constructor.prototype.render',
        sourceRequest:'qaView.sourceCombatEffects.constructor.prototype.request',
        sourcePlay:'qaView.sourceCombatEffects.player.constructor.prototype.play',
        sourcePlayerEnd:'qaView.sourceCombatEffects.player.constructor.prototype.end',
        sourceBatchEnd:'qaView.sourceCombatEffects.player.batches.values().next().value?.constructor.prototype.end',
        bioOrganic:'qaView.nonHeroEffects.bio.constructor.prototype.render',
        hasAttackLine:'qaWorld.constructor.prototype.hasAttackLine',
        attackLineCache:'qaWorld.attackLines.constructor.prototype.clear',
        terrainFireLine:'qaWorld.terrain?.constructor.prototype.lineOfFire',
        refreshStats:'qaWorld.constructor.prototype.refreshStats'},
      focus:['sourceEffects','hasAttackLine']});
  }
  const fixedStepTiming = !onPhone && mode === 'clean' && process.env.SC2_QA_FIXED_STEP_TIMING === '1';
  const gpuPasses = mode === 'split' && process.env.SC2_QA_GPU_PASSES === '1';
  await bounded(page.evaluate(installBioMobileWindow, {mode:mode === 'profile' ? 'clean' : mode,from,to,fixedTicks,fixedStepTiming,gpuPasses}), 15000, 'install measurements');
  if (phone && process.env.SC2_QA_TRACE_STALL === '1') await page.evaluate(installPhoneStallProbe,phone.beacon);
  await action(page, 'skip').click();
  let cpu: unknown;
  if (sampler) {
    const startGate = await waitForBattleSecond(page, 20);
    await sampler.start();
    const justStarted = await readBattleClock(page);
    const endGate = await waitForBattleSecond(page, 26 - 2/60);
    const statistics = await sampler.stop();
    sampler = undefined;
    const justStopped = await readBattleClock(page);
    cpu = {bracket:{startGate:await startGate.jsonValue(),justStarted,endGate:await endGate.jsonValue(),justStopped},statistics};
  }
  const outcome = await page.waitForFunction(() => (window as any).qaBioMobileWindow.done, null, {timeout:150000,polling:250})
    .then(() => 'window done', e => String(e));
  const measurement = await bounded(page.evaluate(() => (window as any).qaBioMobileWindow.finish()), 15000,'return frame measurements');
  measurement.checkpoints = measurement.checkpoints.map(({simulation,...checkpoint})=>({...checkpoint,simulationFingerprint:sha(JSON.stringify(simulation))}));
  if (fixedStepTiming) await page.screenshot({path:path.join(work,'after-window.png'),timeout:8000});
  output = {setup, claimed, outcome, measurement, cpu, device:phone?.info, thermalBefore, thermalAfter:await phone?.thermal()};
  console.log(JSON.stringify({outcome, endedAt:measurement.endedAt, frames:measurement.rows.length, firstFriendlyHit:measurement.firstFriendlyHit}));
  assert.ok(measurement.rows.length > 20 && outcome === 'window done', outcome);
  }
  assert.deepEqual(errors, []);
} finally {
  if (healthTimer) {
    clearTimeout(healthTimer);
    const health=await phone?.health().catch(()=>null);
    if (health) progress.push(['android',Date.now(),health]);
    const tab=await phone?.finalTabState().catch(()=>null);
    if (tab) progress.push(['final-tab-state',Date.now(),tab]);
  }
  await sampler?.dispose().catch(()=>{});
  try { if (phone) await phone.close(); else await context?.close(); } finally { await server.close(); }
  cleanup = onPhone ? {testConnectionClosed:true} : await confirmBrowserExit(profile, Number(new URL(server.url).port), [{system:{processes:pids.map(id=>({id}))}}]);
  await fs.writeFile(path.join(work,'stage18-timing.json'),JSON.stringify({identity,mode,output,errors,cleanup,progress}));
}
