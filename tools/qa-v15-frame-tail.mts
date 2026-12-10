import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {BrowserContext, Page} from '@playwright/test';
import {archiveHash, heavyArchive, restoreDenseArchive, startTick} from './qa-v15-dense-fixture.mts';
import {readArchive} from '../src/persistence/archive';
import {compileGraphPair, focusGridHash, focusRadius, samplePausedGraph} from './qa-v15-browser-route-graphs.mjs';
import {installFrameTailProbe} from './qa-v15-frame-tail-probe.mjs';
import {sampleGrowthPixels, watchShopDeparture, watchFixedGrowthWitness, processResidency, confirmBrowserExit} from './qa-v15-rigid-growth-browser.mjs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';

const [mode, rootArg = 'C:/Users/zyuu/.codex/worktrees/v14-main-integration/星际/dist/v15-20261207-control', pinnedApp, tier = 'low'] = process.argv.slice(2);
const renderWork = mode==='--render-work' || mode==='--render-check';
const growthMode = renderWork || ['--growth-check', '--growth-focus', '--growth-light', '--growth-shop', '--growth-witness'].includes(mode);
const shopMode = mode === '--growth-shop';
assert.ok(growthMode || ['--check', '--events', '--run', '--first-work'].includes(mode), 'Choose a check or measurement mode');
const root = path.resolve(rootArg);
const frozenApp = '2f3f5819d403814759086fd82072f175e0e6ad781573a6090f9dbac0a9fb3f19';
const originalResources = '2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8';
const hash = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
const packed = !!release.packedWorker;
const app = growthMode ? pinnedApp : frozenApp;
// Packed republishing may regenerate the asset index but must share the same source closure.
const expectedRelease = packed ? release.release : originalResources;
assert.match(expectedRelease, /^[a-f\d]{64}$/);
assert.match(app ?? '', /^[a-f\d]{64}$/);
assert.deepEqual([release.appBuildId, release.release, release.runSchema], [app, expectedRelease, 32]);
assert.ok(!packed || growthMode && release.sourceWebRelease === originalResources && ['high', 'low'].includes(tier));
const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
assert.ok(html.includes(app) && html.includes(release.manifest));
const entry = /<script type="module"[^>]+src="\.\/(assets\/index-[\w-]+\.js)"/.exec(html)?.[1];
assert.ok(entry && (await fs.stat(path.join(root, entry))).isFile());
assert.equal(JSON.parse(await fs.readFile(path.join(root, release.manifest), 'utf8')).release, expectedRelease);
const launcher = await fs.readFile(path.join(root, entry), 'utf8');
let program = launcher;
if (packed) {
 assert.ok(launcher.includes(JSON.stringify(release.packedWorker)));
 assert.equal(hash(await fs.readFile(path.join(root, release.packedWorker))), release.packedWorkerSha256);
 const packedName = launcher.match(/sc2-entry\.[a-f\d]{16}\.js\.gz/)?.[0];
 assert.ok(packedName);
 const bytes = await fs.readFile(path.join(root, 'assets', packedName));
 assert.equal(hash(bytes), release.compressedEntrySha256);
 program = gunzipSync(bytes).toString();
}
const raw = Buffer.from(heavyArchive(shopMode));
const fixture = readArchive(raw.toString()).bundle.run!;
const fixtureHash = shopMode ? 'ce99808f2a6e270f484a45396f9e7cffd53641db8cb835ab8d1984e5d4b586c6' : archiveHash;
assert.equal(hash(raw), fixtureHash);
assert.deepEqual([fixture.state.stage, fixture.state.tick, fixture.state.phase, fixture.state.entities.size],
 shopMode ? [11, 0, 'reward', 20] : [12, startTick, 'battle', 62]);
const graphPairCode = async () => compileGraphPair(await fs.readFile(new URL('./fixtures/v15-row-traversal-graph-20261207.patch', import.meta.url), 'utf8'));

async function openReleaseServer() {
 const assetRoot = growthMode && !packed ? process.env.SC2_V15_GROWTH_ASSET_ROOT : undefined;
 if (!assetRoot) {
  const {startQaReleaseServer} = await import('./qa-release-server.mjs');
  return startQaReleaseServer(root);
 }
 const assets = path.resolve(assetRoot);
 assert.equal(hash(await fs.readFile(path.join(assets, release.manifest))), hash(await fs.readFile(path.join(root, release.manifest))));
 const {createGameServer} = await import('./coze-web-server.mjs');
 const server = createGameServer({webRoot: root, assetRoot: assets, backendOptions: {config: {enabled: false}, maintenance: false}});
 await new Promise<void>((resolve, reject) => {server.once('error', reject);server.listen(0, '127.0.0.1', resolve);});
 const address = server.address();
 assert.ok(address && typeof address !== 'string');
 return {url: `http://127.0.0.1:${address.port}`, close: () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))};
}

function namesForReport(code: string) {
 return [code.match(/\.\.\.([\w$]+)\.report\(\)/)?.[1], code.match(/,phase:([\w$]+)\.phase,/)?.[1],
  code.match(/readiness:([\w$]+)\.state/)?.[1], code.match(/simulationBacklogSeconds:([\w$]+)\.accumulator/)?.[1]];
}

async function bind(page: Page) {
 const names = namesForReport(await page.evaluate(() => (window as any).__SC2_REPORT__.toString()));
 const aliases = ['qaView', 'qaWorld', 'qaReady', 'qaDriver'];
 assert.ok(names.every(Boolean) && new Set(names).size === aliases.length, 'Frozen reporter fields unavailable');
 const pending = new Map(names.map((name, index) => [name!, aliases[index]]));
 const cdp = await page.context().newCDPSession(page);
 const get = (objectId: string) => cdp.send('Runtime.getProperties', {objectId, ownProperties: true});
 try {
  const fn = (await cdp.send('Runtime.evaluate', {expression: 'window.__SC2_REPORT__'})).result.objectId!;
  const scopes = (await get(fn)).internalProperties?.find(value => value.name === '[[Scopes]]')?.value?.objectId;
  assert.ok(scopes);
  for (const scope of (await get(scopes)).result) {
   if (!scope.value?.objectId || scope.value.description === 'Global') continue;
   for (const {name, value} of (await get(scope.value.objectId)).result) {
    const alias = pending.get(name);
    if (!alias || !value?.objectId) continue;
    const attached = await cdp.send('Runtime.callFunctionOn', {objectId: value.objectId,
     functionDeclaration: 'function (alias) { window[alias] = this; }', arguments: [{value: alias}]});
    assert.ok(!attached.exceptionDetails, attached.exceptionDetails?.text);
    pending.delete(name);
   }
  }
  assert.equal(pending.size, 0);
 } finally { await cdp.detach(); }
}

type Row = {rafAt: number; wallMs: number; tick: number; steps: number; firstStep: number | null; lastStep: number | null;
 fixedMs: number; maxStepMs: number; maxStepTick: number | null; viewMs: number; submits: number; submitMs: number;
 beautyDraws: number; beautyMs: number; calls: number; triangles: number; gpuMs: number | null; debtMs: number;
 nextRafMs?: number; alignmentDeltaMs?: number | null; phase: string; events?: unknown[]; stepState?: unknown[]; work?: WorkTrace;
 spike?: {count: number; object: number; material: number; program?: number}};
type Draw = {id: number; pass: string; object: number; geometry: number; material: number; program?: number;
 model?: string; materialName: string; objectName: string; ms: number; count: number; group?: number};
type WorkTrace = {assets: string[]; draws: Draw[]; noteworthy: {key: string; pass: string; draw?: number; ms: number}[];
 totals: Record<string, {calls: number; ms: number; maxMs: number}>; programsBefore: number; programsAfter: number;
 texturesBefore: number; texturesAfter: number; geometriesBefore: number; geometriesAfter: number};
type Reading = {reason: string; requestedDurationMs: number; focus: [number, number]; routeTick: number; gpu: boolean;
 requested: number; available: number; disjoint: number; discarded: number; skipped: number; outstanding: number; rows: Row[]};
const percentile = (values: number[], p: number) => values.length ? values.slice().sort((a, b) => a - b)[Math.ceil(values.length * p) - 1] : null;

function summarizeFirstWork(focus: Row[]) {
 const traced = focus.filter(row => row.work);
 if (!traced.length) return undefined;
 const spike = 'source-rigid-LurkerAttackSpikeEx2';
 const spikes = traced.flatMap(row => row.work!.draws.filter(draw => draw.pass === 'beauty' && draw.objectName === spike).map(draw => ({row, draw})));
 const grown = spikes.find(({draw}, i) => i > 0 && spikes[i - 1].draw.object !== draw.object && spikes[i - 1].draw.count <= 64 && draw.count > 64);
 const chosen = (mode === '--growth-focus' ? grown?.row : undefined) ?? traced.find(row => row.tick >= 2339 && (row.firstStep ?? row.tick) <= 2339) ??
  traced.reduce((longest, row) => (row.nextRafMs ?? 0) > (longest.nextRafMs ?? 0) ? row : longest);
 const index = traced.indexOf(chosen), ordinary = (row: Row) => (row.nextRafMs ?? Infinity) <= 100;
 const previous = traced.slice(0, index).findLast(ordinary), next = traced.slice(index + 1).find(ordinary);
 const key = (draw: Draw) => [draw.pass, draw.object, draw.geometry, draw.material, draw.group, draw.program].join('/');
 const priorKeys = new Set(previous?.work?.draws.map(key)), nextKeys = new Set(next?.work?.draws.map(key));
 const summarizeRow = (row: Row) => {
  const work = row.work!;
  const mostTime = <T extends {ms: number}>(data: T[], limit: number) => data.slice().sort((a, b) => b.ms - a.ms).slice(0, limit);
  const actions = work.noteworthy.filter(event => event.ms >= .5 || ['createProgram', 'linkProgram', 'compileShader', 'texStorage2D'].includes(event.key));
  return {firstStep: row.firstStep, tick: row.tick, raf: row.nextRafMs, submit: row.submitMs, gpu: row.gpuMs,
   events: row.events, deltas: {programs: work.programsAfter - work.programsBefore, textures: work.texturesAfter - work.texturesBefore,
    geometries: work.geometriesAfter - work.geometriesBefore}, totals: work.totals,
   slowDraws: mostTime(work.draws, 5), slowOrNewGL: mostTime(actions, 10).map(event => ({...event,
    owner: event.draw === undefined ? undefined : work.draws[event.draw]}))};
 };
 return {traced: traced.length, chosen: summarizeRow(chosen), adjacent: [previous, next].flatMap(row => row ? [summarizeRow(row)] : []),
  spikeTransition: grown && {tick: grown.row.tick, firstStep: grown.row.firstStep, count: grown.draw.count,
   draw: grown.draw, cpu: grown.row.submitMs, raf: grown.row.nextRafMs, debt: grown.row.debtMs,
   neighbours: spikes.slice(Math.max(0, spikes.indexOf(grown) - 3), spikes.indexOf(grown) + 4).map(({row, draw}) => ({tick: row.tick,
    raf: row.nextRafMs, debt: row.debtMs, gpu: row.gpuMs, draw,
    ownedGL: row.work!.noteworthy.filter(call => call.draw === draw.id) }))},
  newDraws: chosen.work!.draws.filter(draw => !priorKeys.has(key(draw))).map(draw => ({...draw, persistsNext: nextKeys.has(key(draw))})).slice(0, 35),
  modelKeysAdded: previous ? chosen.work!.assets.filter(asset => !previous.work!.assets.includes(asset)) : []};
}

function summarize({rows, ...reading}: Reading) {
 const intervals = rows.filter(row => row.nextRafMs !== undefined);
 const used = intervals.filter(row => row.phase === 'battle');
 const worstFirst = (a: Row, b: Row) => b.nextRafMs! - a.nextRafMs!;
 const focus = intervals.filter(row => row.tick >= reading.focus[0] && (row.firstStep ?? row.tick) <= reading.focus[1]);
 const exact = (tick: number) => intervals.filter(row => row.tick >= tick && (row.firstStep ?? row.tick) <= tick);
 const largeMs = 150;
 const samples = (scope: Row[]) => ({intervals: scope.length, actualDraw: scope.filter(row => row.beautyDraws && row.calls).length,
  query: scope.filter(row => row.gpuMs !== null).length, over50: scope.filter(row => row.nextRafMs! > 50).length,
  over100: scope.filter(row => row.nextRafMs! > 100).length, maxDebt: Math.max(0, ...scope.map(row => row.debtMs)),
  p95: percentile(scope.map(row => row.nextRafMs!), .95), p99: percentile(scope.map(row => row.nextRafMs!), .99)});
 const frameSummary = (row: Row) => { const {work: _work, events: _events, stepState: _state, ...sample} = row; return sample; };
 const spikeRows = focus.filter(row => row.spike);
 const crossing = spikeRows.findIndex((row, i) => i > 0 && row.spike!.count > 64 && spikeRows[i - 1].spike!.count <= 64 &&
  row.spike!.object !== spikeRows[i - 1].spike!.object);
 return {...reading, firstStep: rows.find(row => row.firstStep !== null)?.firstStep,
  endTick: rows.at(-1)?.tick, coveredMs: intervals.length ? intervals.at(-1)!.wallMs + intervals.at(-1)!.nextRafMs! : 0,
  intervals: samples(intervals), battle: samples(used), focus: samples(focus), route: samples(exact(reading.routeTick)),
  alignmentErrors: intervals.filter(row => (row.alignmentDeltaMs ?? 0) > .1).length,
  largeMs, focusLarge: focus.length ? focus.some(row => row.nextRafMs! >= largeMs) : null,
  tick2339: exact(2339).sort(worstFirst).map(frameSummary), route2399: exact(reading.routeTick).sort(worstFirst).map(frameSummary),
  longestFocus: focus.slice().sort(worstFirst).slice(0, 1).map(frameSummary)[0],
  longest: intervals.slice().sort(worstFirst).slice(0, 5).map(frameSummary), firstWork: summarizeFirstWork(focus),
  lightSpikeTransition: crossing < 0 ? null : spikeRows.slice(Math.max(0, crossing - 1), crossing + 2).map(frameSummary)};
}

async function playOnce() {
 const {chromium} = await import('@playwright/test');
 const out = path.resolve(process.env.SC2_QA_RUN_DIR ?? 'reports/local', 'v15-frame-tail-' + Date.now());
 const profile = path.join(out, 'chrome-profile');
 console.log(JSON.stringify({mode, output: out}));
 await fs.mkdir(path.dirname(out), {recursive: true});
 await fs.mkdir(out);
 const server = await openReleaseServer();
 let context: BrowserContext | undefined, page: Page | undefined, result: Reading | undefined, phase = 'launch';
 let failure: unknown, setup: unknown, cleanup: unknown, screenshotError: string | undefined;
 let loading: {toReadyMs: number; toSceneMs: number} | undefined, shop: {reason: string; stage: number; trusted: boolean} | undefined,
  witness: {reason: string; frames: {tick: number; contextLost: boolean; rgbaGzip?: string; pixels: string}[]} | undefined, pixels: unknown;
 const residency: Record<string, unknown> = {};
 let graphComparison: Awaited<ReturnType<typeof samplePausedGraph>> | undefined, graphNote: string | undefined;
 const pageErrors: string[] = [];
 const mark = (value: string) => { phase = value; console.log(value); };
 const persist = () => fs.writeFile(path.join(out, 'main-frame-tail.json'), JSON.stringify({root, release, fixture: fixtureHash, setup,
  assetRoot: growthMode && !packed ? process.env.SC2_V15_GROWTH_ASSET_ROOT : undefined, result, summary: result && summarize(result),
  loading, shop, witness, pixels, residency, graphComparison, graphNote, screenshotError, failure, pageErrors, cleanup}, null, 2));
 try {
  context = await chromium.launchPersistentContext(profile, {channel: 'chrome',
   viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
   args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
  page = context.pages()[0] ?? await context.newPage();
  page.on('pageerror', error => pageErrors.push(String(error)));
  await page.addInitScript({content: 'globalThis.__name = value => value;'});
  if (packed) await page.addInitScript(tier => {
   localStorage.setItem('sc2.combatDetail', tier === 'high' ? 'full' : 'low');
   localStorage.setItem('sc2.graphics.v1', JSON.stringify({version: 1, preset: tier, tier, texture: tier}));
  }, tier);
  const action = (name: string) => page!.locator(`[data-action="${name}"]:visible:enabled`).first();
  mark('official menu');
  await page.goto(server.url, {waitUntil: 'domcontentloaded'});
  await action('menu-new').click({trial: true, timeout: 260000});
  assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'), app);
  await bind(page);
  const gateDepth=process.env.SC2_QA_GATE_DEPTH;
  if(gateDepth){
   assert.ok(mode==='--growth-light'&&['observe','combined'].includes(gateDepth));
   const warm=gateDepth==='combined'?'combined':false;
   await page.evaluate((await import('./qa-v15-depth-first-use.mjs')).installDepthFirstUse,{stage:12,warm});
  }
  mark('fixture import');
  await action('settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]').click();
  const chooser = page.waitForEvent('filechooser');
  await action('menu-load-file').click();
  const picker = await chooser, loadAt = performance.now();
  await picker.setFiles({name: 'baseline.json', mimeType: 'application/json', buffer: raw});
  await page.waitForFunction(() => ['ready', 'error'].includes((window as any).qaReady.state.phase), null, {timeout: 180000, polling: 150});
  const loaded = await page.evaluate(() => (window as any).qaReady.state);
  assert.equal(loaded.phase, 'ready', JSON.stringify(loaded));
  const toReadyMs = performance.now() - loadAt;
  await action('flow-continue').click();
  await page.waitForFunction(({tick, shopMode}) => {
   const {qaWorld: world, qaView: view, qaReady: ready} = window as any;
   if (shopMode) return world.phase === 'reward' && world.stage === 11 && world.rewardRound === 'random' && !ready.state.kind &&
    [...document.querySelectorAll<HTMLButtonElement>('button[data-action=skip]')].some(button => !button.disabled && button.getClientRects().length);
   return world.phase === 'battle' && world.stage === 12 && world.tick === tick && world.paused && !ready.state.kind &&
    !view.assetsPending && !view.backgroundBusy && !view.entryPreparation;
  }, {tick: startTick, shopMode}, {timeout: 45000, polling: 120});
  loading = {toReadyMs, toSceneMs: performance.now() - loadAt};
  if(gateDepth){
   // Restore all draw and preparation methods before measuring ordinary play.
   const depth=await page.evaluate(()=>(window as any).qaEndDepthFirstUse());
   await fs.writeFile(path.join(out,'gate-depth.json'),JSON.stringify(depth));
  }
  const checked = await page.evaluate(() => {
   const {qaView: view, qaWorld: world, __SC2_REPORT__: report} = window as any;
   const gl = view.renderer.getContext(), debug = gl.getExtension('WEBGL_debug_renderer_info'), game = report();
   return {entities: world.entities.size, resolution: game.resolution, detail: game.combatDetail,
    contact:view.contact.report(),worker:navigator.serviceWorker.controller?.scriptURL,workerState:navigator.serviceWorker.controller?.state,
    hdr: [view.heroComposer.readBuffer.width, view.heroComposer.readBuffer.height],
    renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), userAgent: navigator.userAgent};
  });
  setup = checked;
  assert.deepEqual([checked.entities, checked.resolution.quality, checked.detail],
   [shopMode ? 20 : 62, packed ? tier === 'high' ? 'high' : 'performance' : 'native', packed && tier === 'low' ? 'low' : 'full']);
  if(packed&&growthMode){
   assert.equal(checked.worker,new URL(release.packedWorker,server.url).href);
   assert.equal(checked.workerState,'activated');assert.equal(checked.contact.enabled,tier==='high');
  }
  if (!packed) assert.deepEqual([checked.resolution.width, checked.resolution.height], [1280, 800]);
  if (growthMode) residency.before = await processResidency(page);
  if(renderWork){
   assert.ok(!gateDepth&&!process.env.SC2_QA_EFFECT_POOL&&!process.env.SC2_QA_EQUIVALENT_VERTICES);
   const {bindRenderWork}=await import('./qa-v15-render-work-runtime.mts');
   const probe=await bindRenderWork(page,12);
   mark('normal dense battle with sparse render diagnostics');
   await page.locator('.pause-actions [data-action=pause]:visible').first().click({timeout:8000});
   await page.waitForTimeout(28000);
   await fs.writeFile(path.join(out,'render-work.json'),JSON.stringify(await probe.finish()));
   assert.deepEqual(pageErrors,[]);
   mark('capture finished');return;
  }
  if (shopMode) {
   mark('trusted shop departure, first display, first fixed step and first hit');
   await page.evaluate(watchShopDeparture);
   await action('skip').click();
   shop = await page.evaluate(() => (window as any).qaGrowthShop);
   assert.ok(shop?.trusted && shop.stage === 12 && shop.reason === 'complete', JSON.stringify(shop));
   assert.deepEqual(pageErrors, []);
   residency.after = await processResidency(page);
   console.log(JSON.stringify({loading, shop, residency}));
   return;
  }
  if (mode === '--growth-witness') {
   mark('fixed-step visual witness outside performance samples');
   const depthTicks=process.env.SC2_QA_DEPTH_WITNESS==='1'?[2337,2562,2566,2640,2645]:undefined;
   const targets=process.env.SC2_QA_WEAPON_WITNESS==='1'?{stage:12,ticks:[2280,2337,2339,2410,2500],inspectSource:true,inspectMaterials:process.env.SC2_QA_MATERIAL_WITNESS==='1'}:depthTicks;
   await page.evaluate(watchFixedGrowthWitness,targets);
   await page.locator('.pause-actions [data-action=pause]:visible').first().click({timeout: 8000});
   witness = await page.evaluate(() => (window as any).qaGrowthWitness);
   assert.ok(witness?.reason === 'complete' && witness.frames.length === 5 && witness.frames.every(row => !row.contextLost), JSON.stringify(witness));
   for (const frame of witness.frames) {
    assert.ok(frame.rgbaGzip);
    const bytes = Buffer.from(frame.rgbaGzip, 'base64');
    assert.equal(hash(gunzipSync(bytes)), frame.pixels);
    await fs.writeFile(path.join(out, `tick-${frame.tick}.rgba.gz`), bytes);
    delete frame.rgbaGzip;
   }
   assert.deepEqual(pageErrors, []);
   console.log(JSON.stringify({witness}));
   return;
  }
  const firstWork = mode === '--first-work' || mode === '--growth-focus';
  const effects=process.env.SC2_QA_EFFECT_POOL
   ?await (await import('./qa-v15-common-effect-pool.mjs')).attachEffectPoolStudy(page,12):null;
  if(effects){
   const status=await page.evaluate(()=>({contact:(window as any).qaView.contact.report(),
    worker:navigator.serviceWorker.controller?.scriptURL,workerState:navigator.serviceWorker.controller?.state}));
   if(packed){assert.equal(status.worker,new URL(release.packedWorker,server.url).href);assert.equal(status.workerState,'activated');}
   console.log(JSON.stringify({effectPath:status}));
   setup={...checked,effectPath:status};
  }
  mark(firstWork ? 'normal resume and focused first-work capture' : 'normal resume and 28-second frame capture');
  await page.evaluate(installFrameTailProbe, {startTick, firstWork, growthSample: mode === '--growth-focus',
   lightGrowth: mode === '--growth-light', inspectGrowth: process.env.SC2_V15_INSPECT_GROWTH === '1',
   width: checked.hdr[0], height: checked.hdr[1], stopAfterTick: firstWork ? 2355 : null});
  await page.locator('.pause-actions [data-action=pause]:visible').first().click({timeout: 8000});
  result = await page.evaluate(() => (window as any).qaFrameTail.result) as Reading;
  if(effects)await effects(out);
  const summary = summarize(result);
  console.log(JSON.stringify({...summary, firstWork: summary.firstWork && {...summary.firstWork, adjacent: undefined, newDraws: undefined}}));
  assert.ok(summary.firstStep === startTick + 1 && summary.intervals.actualDraw > 0 &&
   (summary.reason === '28-second rAF window' || firstWork && summary.reason === 'target tick observed'));
  assert.equal(summary.alignmentErrors, 0, 'The captured rAF intervals did not align with the actual app frame channel');
  assert.deepEqual(pageErrors, []);
  mark('capture finished');
  if (growthMode) {
   await persist();
   if (!await page.evaluate(() => (window as any).qaWorld.paused))
    await page.locator('#topbar [data-action=pause]:visible:enabled').click({timeout: 2500});
   await page.waitForFunction(() => (window as any).qaWorld.paused, null, {timeout: 4000, polling: 100});
   residency.after = await processResidency(page);
   if (process.env.SC2_QA_EQUIVALENT_VERTICES === '1' && mode === '--growth-light') {
    const {sampleEquivalentVertices} = await import('./qa-v15-equivalent-vertices.mjs');
    const strategies = process.env.SC2_QA_IDENTITY_BIND === 'both' ? ['indices','bind'] :
     [process.env.SC2_QA_IDENTITY_BIND === '1' ? 'bind' : 'indices'];
    for(const strategy of strategies) {
     const study = await sampleEquivalentVertices(page, strategy);
     assert.equal(study.stage, 12);
     await fs.writeFile(path.join(out, strategy === 'bind' ? 'identity-bind.json' : 'equivalent-vertices.json'), JSON.stringify(study));
    }
   }
   if (mode === '--growth-focus' && checked.detail === 'full') {
    mark('paused real-scene pixel comparison outside measured frames');
    pixels = await page.evaluate(sampleGrowthPixels);
    console.log(JSON.stringify({pixels}));
    const comparison = pixels as Awaited<ReturnType<typeof sampleGrowthPixels>>;
    assert.ok(comparison.blankVsEffect.changed > 0 && !comparison.contextLost, 'Ground spikes made no renderable pixel contribution');
    assert.deepEqual([comparison.grownVsDirect.changed, comparison.directRepeat.changed, comparison.colouredVsUncoloured.changed, comparison.heldAfter], [0, 0, 0, 0]);
   }
   console.log(JSON.stringify({loading, residency, spikeTransition: summarize(result).firstWork?.spikeTransition}));
  } else if (firstWork) {
   // Commit the primary evidence after all its queries and hooks have finished.
   await persist();
   if (summary.firstWork && summary.tick2339.length) {
    try {
     mark('pause for browser graph comparison');
     if (!await page.evaluate(() => (window as any).qaWorld.paused))
      await page.locator('#topbar [data-action=pause]:visible:enabled').click({timeout: 2500});
     await page.waitForFunction(() => {
      const {qaWorld: world, qaView: view, qaReady: ready} = window as any;
      return world.phase === 'battle' && world.stage === 12 && world.paused && !ready.state.kind && !view.assetsPending;
     }, null, {timeout: 2500, polling: 100});
     const code = await graphPairCode();
     graphComparison = await page.evaluate(samplePausedGraph, {code, radius: focusRadius, mapHash: fixture.map, expectedGridHash: focusGridHash, groups: 7});
     console.log(JSON.stringify({pausedGraph: graphComparison}));
    } catch (error) {
     graphNote = String(error);
     console.log(JSON.stringify({graphNote}));
    }
   } else graphNote = 'Skipped after primary capture did not include a detailed frame covering tick 2339';
  }
  // Screenshot outside the timing window. It confirms the rendered scene, not a slow frame.
  try { await page.screenshot({path: path.join(out, 'after-capture.png'), timeout: 4000}); }
  catch (error) { screenshotError = String(error); }
 } catch (error) {
  const state = await page?.evaluate(() => {
   const {qaWorld: world, qaReady: ready} = window as any;
   return {phase: world?.phase, stage: world?.stage, tick: world?.tick, ready: ready?.state,
    visible: document.body?.innerText.slice(0, 350)};
  }).catch(() => null);
  failure = {error: String(error), phase, state};
  throw error;
 } finally {
  try { await persist(); }
  finally {
   try { await context?.close(); } finally { await server.close(); }
   if (growthMode) try { cleanup = await confirmBrowserExit(profile, Number(new URL(server.url).port), Object.values(residency)); }
   catch (error) { cleanup = {error: String(error)}; throw error; }
   finally { await persist(); }
  }
 }
}

if (mode === '--run' || mode === '--first-work' || growthMode && mode !== '--growth-check' && mode!=='--render-check') await playOnce();
else if (mode === '--events') {
 const world = restoreDenseArchive(raw.toString());
 const snapshot = () => new Map([...world.entities].map(([id, unit]) => [id, {id, type: unit.unitType,
  model: unit.modelKey, hp: unit.hp, dead: unit.deadAt, flying: unit.flying, tier: unit.enemyTier}]));
 const rows = [], firstDeaths = new Map();
 const loadedDead = [...snapshot().values()].filter(unit => unit.hp <= 0);
 while (world.tick < 2350 && world.phase === 'battle') {
  const tick = world.tick, serial = world.visualSerial, previous = tick >= 2318 ? snapshot() : undefined;
  world.step();
  assert.equal(world.tick, tick + 1);
  const emitted = world.visualEvents.filter(event => event.serial > serial);
  for (const event of emitted) if (event.kind === 'death' && !firstDeaths.has(event.modelKey ?? event.unitType))
   firstDeaths.set(event.modelKey ?? event.unitType, {tick: world.tick, id: event.entityId, unit: event.unitType, revealed: event.revealed});
  if (!previous) continue;
  const current = snapshot();
  const born = [...current.values()].filter(unit => !previous.has(unit.id));
  const died = [...current.values()].filter(unit => unit.hp <= 0 && (previous.get(unit.id)?.hp ?? 0) > 0);
  const departed = [...previous.values()].filter(unit => !current.has(unit.id));
  const events = emitted.map(event => ({serial: event.serial,
   kind: event.kind, id: event.entityId, unit: event.unitType, model: event.modelKey, target: event.targetId, seen: event.revealed}));
  rows.push({tick: world.tick, born, died, departed, events});
 }
 console.log(JSON.stringify({fixture: archiveHash, from: 2319, through: world.tick, loadedDead, firstDeaths: [...firstDeaths.values()], rows}));
}
else {
 const report = /__SC2_REPORT__\s*=.{0,25000}/.exec(program)?.[0];
 assert.ok(report && namesForReport(report).every(Boolean), 'Missing official entry reporter');
 for (const method of ['renderScene', 'displayedFrame', 'heroComposer', 'simulationBacklogSeconds', 'centerHeights']) assert.ok(program.includes(method));
 const graphCode = growthMode ? undefined : await graphPairCode();
 console.log(JSON.stringify({root, app, resources: expectedRelease, fixture: fixtureHash, entry, programSha256: hash(program), packed, tier: packed ? tier : undefined,
  scene: [12, startTick, 62], viewport: [1280, 800],
  pausedGraph: graphCode && {codeBytes: Buffer.byteLength(graphCode), radius: focusRadius, gridHash: focusGridHash}}));
}
