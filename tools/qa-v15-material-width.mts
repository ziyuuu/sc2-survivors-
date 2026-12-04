import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {BrowserContext, Page} from '@playwright/test';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {World} from '../src/simulation/world';
import {installMaterialGrowthObserver} from './qa-v15-material-growth-probe.mjs';
import {sampleMaterialWidths} from './qa-v15-material-width-probe.mjs';

const candidate = 'C:/Users/zyuu/.codex/worktrees/v14-main-integration/星际/dist/v15-20261204-material';
const candidateApp = '3f75dc5ed81da0a1fda6d8baf1d820292cd9d5fdaaa79d433545d33ddaa2a181';
const controlApp = '003dc7a91e682d2ae79dac602d9cb8cf609a4fb59270f7cf774170368c5b48c9';
const expectedRelease = '2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8';
const expectedArchive = 'ba9e3c121e63201c79c76f11936494546bc65deb8a3d6ceb7e0dd2c9d759e055';
const startTick = 2016, tick = 2338, blocks = 32;
const [mode, ...args] = process.argv.slice(2);
const followGrowth = args.includes('--follow-growth');
const growthOnly = mode === '--growth-only' || args.includes('--growth-only');
const paths = args.filter(arg => arg !== '--follow-growth' && arg !== '--growth-only');
assert.ok(['--check', '--run', '--growth-only'].includes(mode) && !(growthOnly && followGrowth) &&
 paths.length <= 1 && paths.every(arg => !arg.startsWith('--')),
 'Use --check [root] [--growth-only], --run [candidate-root] [--follow-growth], or --growth-only [root].');
const [rootArg = candidate] = paths;
const root = path.resolve(rootArg);
const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
const expectGrowth = release.appBuildId === candidateApp;
const expectedApp = growthOnly && !expectGrowth ? controlApp : candidateApp;
assert.equal(release.appBuildId, expectedApp);
assert.equal(release.release, expectedRelease);
assert.equal(release.runSchema, 32);
assert.ok(!release.packedWorker && html.includes(expectedApp) && html.includes(release.manifest));
const modulePath = /<script type="module"[^>]+src="\.\/(assets\/index-[\w-]+\.js)"/.exec(html)?.[1];
assert.ok(modulePath && (await fs.stat(path.join(root, modulePath))).isFile(), 'Frozen original-quality entry module missing');
const manifest = JSON.parse(await fs.readFile(path.join(root, release.manifest), 'utf8'));
assert.equal(manifest.release, expectedRelease);

function heavyArchive() {
 // Same single-archive fixture as the formal baseline and the coverage QA.
 const seed = 17, race = 'zerg', difficulty = 'normal', map = chooseCampaignMap(seed);
 const world = new World({seed, race, difficulty, terrain: campaignTerrain(map)});
 world.starship.enabled = true;
 if (world.starship.account.tutorial) world.starship.account.tutorial.status = 'completed';
 const session = new RunSession(world, null, {run: null, savedAt: 0, notice: '', memoryOnly: true});
 const ticket = session.prepareNewRun(race, difficulty, world.permanentProfile.activePresetFor(race), null, map);
 const descriptor = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
 Object.defineProperty(crypto, 'randomUUID', {configurable: true, value: () => '55335f17-cccd-40a9-934d-e0dec89b3301'});
 try { assert.ok(session.commitNewRun(ticket.id, 'qa', 'qa'), session.message); }
 finally {
  if (descriptor) Object.defineProperty(crypto, 'randomUUID', descriptor);
  else Reflect.deleteProperty(crypto, 'randomUUID');
 }
 world.missions.enabled = world.encounters.enabled = false;
 world.expedition.ledger = [];
 world.pods = [];
 world.entities.clear();
 world.expedition.zerglingPairs = [];
 for (const group of world.expedition.building!.groups) group.enabled = false;
 world.expedition.familySlots = ['hydralisk', 'aberration', 'devourer', 'viper', 'brood_lord'];
 for (const [index, type] of world.expedition.familySlots.entries()) {
  world.expedition.tech['unlock.' + type] = 1;
  for (const dz of [-3, -1, 1, 3])
   world.addFamilyMember(type, world.freePosition(type, {x: world.anchor.x + (index - 2) * 2, z: world.anchor.z + dz}, 0, 4) ?? world.anchor, 5);
 }
 world.stage = 11;
 world.endStage();
 assert.ok(world.skipReward());
 assert.ok(world.finishIntermission());
 while (world.phase === 'battle' && world.stageElapsed < 39 && (world.expedition.zergEncounters?.counters.mother.entered ?? 0) === 0) world.step();
 assert.equal(world.phase, 'battle');
 const raw = Buffer.from(writeArchive({profile: world.permanentProfile.exportJSON(), run: world.captureRun(),
  equipment: world.starship.account}, 1796280822357));
 assert.equal(createHash('sha256').update(raw).digest('hex'), expectedArchive);
 return raw;
}
const raw = heavyArchive();
const run = readArchive(raw.toString()).bundle.run!;
assert.equal(run.state.stage, 12);
assert.equal(run.state.tick, startTick);
assert.equal(run.state.entities.size, 62);

async function bindRelease(page: Page) {
 const cdp = await page.context().newCDPSession(page);
 try {
  const names = await page.evaluate(() => {
   const report = (window as any).__SC2_REPORT__.toString();
   return [report.match(/\.\.\.([\w$]+)\.report\(\)/)?.[1],
    report.match(/,phase:([\w$]+)\.phase,/)?.[1], report.match(/readiness:([\w$]+)\.state/)?.[1]];
  });
  assert.ok(names.every(Boolean), 'Frozen reporter identifiers unavailable');
  const aliases = ['qaView', 'qaWorld', 'qaReady'];
  const get = (objectId: string) => cdp.send('Runtime.getProperties', {objectId, ownProperties: true});
  const report = (await cdp.send('Runtime.evaluate', {expression: 'window.__SC2_REPORT__'})).result.objectId!;
  const scopeList = (await get(report)).internalProperties?.find(value => value.name === '[[Scopes]]')?.value?.objectId;
  assert.ok(scopeList, 'Frozen reporter closure is unavailable');
  const unresolved = new Map(names.map((name, index) => [name!, aliases[index]]));
  for (const scope of (await get(scopeList)).result) {
   if (!scope.value?.objectId || scope.value.description === 'Global') continue;
   for (const {name, value} of (await get(scope.value.objectId)).result) {
    const alias = unresolved.get(name);
    if (!alias || !value?.objectId) continue;
    const bound = await cdp.send('Runtime.callFunctionOn', {objectId: value.objectId,
     functionDeclaration: 'function (name) { window[name] = this; }', arguments: [{value: alias}]});
    assert.ok(!bound.exceptionDetails, bound.exceptionDetails?.text);
    unresolved.delete(name);
   }
  }
  assert.equal(unresolved.size, 0);
 } finally { await cdp.detach(); }
}

const names = ['1024-a', '1024-b', '128', '32'] as const;
type Sample = {block: number; name: string; ms: number; segments: number};
const percentile = (values: number[], p: number) => values.length
 ? values.slice().sort((a, b) => a - b)[Math.ceil(values.length * p) - 1] : null;
function summarize(reading: Exclude<Awaited<ReturnType<typeof sampleMaterialWidths>>, boolean>) {
 const valid = (reading.samples as Sample[]).filter(sample => Number.isFinite(sample.ms) && sample.ms > 0);
 const pairs = [];
 for (let block = 0; block < reading.blocks; block++) {
  const rows = valid.filter(sample => sample.block === block);
  if (rows.length !== names.length) continue;
  const byName = new Map(rows.map(sample => [sample.name, sample.ms]));
  if (!names.every(name => byName.has(name))) continue;
  const [a, b, medium, small] = names.map(name => byName.get(name)!);
  pairs.push({aa: Math.abs(a - b), medium: medium - (a + b) / 2, small: small - (a + b) / 2});
 }
 const noise = percentile(pairs.map(pair => pair.aa), .95);
 const pixelMatch = reading.pixels.length >= 9 && reading.pixels.every(picture => picture.mismatchPixels === 0);
 const reliable = pixelMatch && reading.disjoint === 0 && reading.outstanding === 0 && pairs.length >= Math.ceil(reading.blocks * .8);
 const effects = (['medium', 'small'] as const).map(size => {
  const delta = percentile(pairs.map(pair => pair[size]), .5);
  const slower = pairs.filter(pair => pair[size] > 0).length, faster = pairs.filter(pair => pair[size] < 0).length;
  const consistent = Math.max(slower, faster) >= Math.ceil(pairs.length * .75);
  const signal = !reliable || delta === null || noise === null ? 'inconclusive'
   : Math.abs(delta) > noise && consistent ? (delta > 0 ? 'slower' : 'faster') : 'within-repeat-variation';
  return {size, deltaMs: delta, slower, faster, signal};
 });
 return {tick: reading.tick, counts: reading.counts, boundDraws: reading.boundDraws,
  tables: reading.inventory.length, maxSlots: Math.max(...reading.inventory.map(table => table.used)),
  columnVariants: names.filter(name => name !== '1024-b').map(name => ({name,
   widths: [...new Set(reading.inventory.map(table => table.widths[name]))].sort((a, b) => a - b),
   bytes: reading.inventory.reduce((sum, table) => sum + table.widths[name] * table.height * 16, 0)})),
  cases: names.map(name => {
   const times = valid.filter(sample => sample.name === name).map(sample => sample.ms);
   return {name, valid: times.length, p50: percentile(times, .5), p95: percentile(times, .95)};
  }),
  completeBlocks: pairs.length, aaP95Ms: noise, effects, validQueries: valid.reduce((sum, sample) => sum + sample.segments, 0),
  disjoint: reading.disjoint, dropped: reading.dropped, outstanding: reading.outstanding, pixelMatch};
}

type GrowthFrame = {id: number; tick: number; intoFrameMs: number; afterFrameMs: number | null;
 assetsPending: boolean; readiness: string | null; backgroundBusy: boolean};
type GrowthEvent = {tick: number; frame: number | null; upload: {tick: number; frame: number | null} | null;
 superseded: unknown; fromWidth: number; toWidth: number};
type UploadCounters = {bytes: number; calls: number; full: number; partial: number};
type GrowthReading = {reason: string; fromTick: number; toTick: number; simulatedSeconds: number; frames: GrowthFrame[]; events: GrowthEvent[];
 firstStep: {beforeTick: number; afterTick: number; stage: number; paused: boolean} | null;
 materialUploads: {start: UploadCounters | null; end: UploadCounters | null; delta: UploadCounters | null}};
function summarizeGrowth(reading: GrowthReading) {
 const frameIds = (ids: (number | null | undefined)[]) => new Set(ids.filter(id => typeof id === 'number'));
 const growthFrames = frameIds(reading.events.map(event => event.frame));
 const uploadFrames = frameIds(reading.events.map(event => event.upload?.frame));
 const intervals = reading.frames.flatMap(frame => frame.afterFrameMs === null ? [] : [frame.afterFrameMs]);
 const longerThan = (threshold: number) => {
  const rows = reading.frames.filter(frame => frame.afterFrameMs !== null && frame.afterFrameMs > threshold);
  return {threshold, total: rows.length, afterGrowth: rows.filter(frame => growthFrames.has(frame.id)).length,
   afterFirstUpload: rows.filter(frame => uploadFrames.has(frame.id)).length,
   afterEither: rows.filter(frame => growthFrames.has(frame.id) || uploadFrames.has(frame.id)).length};
 };
 return {reason: reading.reason, fromTick: reading.fromTick, toTick: reading.toTick, simulatedSeconds: reading.simulatedSeconds,
  firstStep: reading.firstStep, materialUploads: reading.materialUploads,
  frames: reading.frames.length, measuredFollowingIntervals: intervals.length,
  afterFrameMs: {p95: percentile(intervals, .95), p99: percentile(intervals, .99), max: intervals.length ? Math.max(...intervals) : null},
  events: reading.events.length, firstUploads: reading.events.filter(event => event.upload).length,
  supersededBeforeFirstUpload: reading.events.filter(event => event.superseded).length,
  eventsOutsideRender: reading.events.filter(event => event.frame === null).length,
  firstUploadsOutsideRender: reading.events.filter(event => event.upload?.frame === null).length,
  growthFrames: growthFrames.size, uploadFrames: uploadFrames.size,
  longFrames: [50, 100].map(longerThan)};
}

async function observeGrowth(page: Page, step: number, verifyFirstStep = false): Promise<GrowthReading> {
 await page.evaluate(installMaterialGrowthObserver, {tick: step, expectGrowth, verifyFirstStep, captureUploads: verifyFirstStep});
 try {
  await page.locator('.pause-actions [data-action=pause]:visible').first().click({timeout: 8000});
  return await page.evaluate(() => (window as any).qaMaterialGrowth.result);
 } catch (error) {
  await page.evaluate(() => (window as any).qaMaterialGrowth?.stop('observation aborted')).catch(() => {});
  throw error;
 }
}

async function runBrowser() {
 const {chromium} = await import('@playwright/test');
 const {startQaReleaseServer} = await import('./qa-release-server.mjs');
 const out = path.resolve('reports/local', 'v15-material-width-' + Date.now());
 await fs.mkdir(path.dirname(out), {recursive: true});
 await fs.mkdir(out);
 const server = await startQaReleaseServer(root);
 let context: BrowserContext | undefined, page: Page | undefined;
 let result: Exclude<Awaited<ReturnType<typeof sampleMaterialWidths>>, boolean> | undefined;
 let growth: GrowthReading | undefined, growthFailure: string | undefined;
 let pausedFixture: {stage: number; tick: number; entities: number; quality: string; combatDetail: string} | undefined;
 let gpu: unknown, failure: unknown, phase = 'chrome launch';
 const pageErrors: string[] = [];
 const phaseAt: Record<string, number> = {};
 const start = performance.now();
 const mark = (label: string) => { phase = label; phaseAt[label] = Math.round(performance.now() - start); console.log(label); };
 try {
  context = await chromium.launchPersistentContext(path.join(out, 'chrome-profile'), {
   channel: 'chrome', viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
   args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  page = context.pages()[0] ?? await context.newPage();
  page.on('pageerror', error => pageErrors.push(String(error)));
  await page.addInitScript({content: 'globalThis.__name = value => value;'});
  const action = (name: string) => page!.locator(`[data-action="${name}"]:visible:enabled`).first();
  mark('frozen release menu');
  await page.goto(server.url, {waitUntil: 'domcontentloaded'});
  await action('menu-new').click({trial: true, timeout: 260000});
  assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'), expectedApp);
  await bindRelease(page);
  gpu = await page.evaluate(() => {
   const gl = (window as any).qaView.renderer.getContext();
   const debug = gl.getExtension('WEBGL_debug_renderer_info');
   return {renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    vendor: gl.getParameter(debug?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR), userAgent: navigator.userAgent, visibility: document.visibilityState};
  });
  mark('fixture import');
  await action('settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]').click();
  const file = page.waitForEvent('filechooser');
  await action('menu-load-file').click();
  await (await file).setFiles({name: 'baseline.json', mimeType: 'application/json', buffer: raw});
  await page.waitForFunction(() => ['ready', 'error'].includes((window as any).qaReady.state.phase), null, {timeout: 180000, polling: 150});
  const loaded = await page.evaluate(() => (window as any).qaReady.state);
  assert.equal(loaded.phase, 'ready', JSON.stringify(loaded));
  await action('flow-continue').click();
  const pausedAt = (step: number) => page!.waitForFunction(value => {
   const {qaWorld: world, qaReady: ready, qaView: view} = window as any;
   return world.phase === 'battle' && world.stage === 12 && world.tick === value && world.paused && !ready.state.kind &&
    !view.assetsPending && !view.backgroundBusy && !view.entryPreparation;
  }, step, {timeout: 45000, polling: 120});
  await pausedAt(startTick);
  if (growthOnly) {
   pausedFixture = await page.evaluate(() => {
    const world = (window as any).qaWorld, report = (window as any).__SC2_REPORT__();
    return {stage: world.stage, tick: world.tick, entities: world.entities.size,
     quality: report.resolution.quality, combatDetail: report.combatDetail};
   });
   assert.deepEqual(pausedFixture, {stage: 12, tick: startTick, entities: run.state.entities.size, quality: 'native', combatDetail: 'full'});
   mark('observe growth from fixture resume');
   growth = await observeGrowth(page, startTick, true);
   console.log(JSON.stringify(summarizeGrowth(growth)));
   assert.deepEqual(growth.firstStep, {beforeTick: startTick, afterTick: startTick + 1, stage: 12, paused: false});
   if (!expectGrowth) assert.equal(growth.events.length, 0);
   mark('complete');
   assert.deepEqual(pageErrors, []);
   return;
  }
  mark('advance to fixed step');
  await page.evaluate(stopAt => {
   const world = (window as any).qaWorld, step = world.step;
   world.step = function (...args: unknown[]) {
    const value = step.apply(this, args);
    if (this.tick === stopAt) {
     world.step = step;
     this.paused = true;
     this.changed();
    }
    return value;
   };
  }, tick);
  await page.locator('.pause-actions [data-action=pause]:visible').first().click();
  await pausedAt(tick);
  mark('prove and time material widths');
  const sampled = await page.evaluate(sampleMaterialWidths, {tick, blocks});
  assert.ok(sampled !== true && sampled.render?.quality === 'native');
  result = sampled;
  const fixed = summarize(result);
  console.log(JSON.stringify(fixed));
  if (followGrowth && fixed.pixelMatch && pageErrors.length === 0) {
   mark('observe growth after native binding restore');
   try {
    growth = await observeGrowth(page, tick);
    console.log(JSON.stringify(summarizeGrowth(growth)));
   } catch (error) {
    growthFailure = String(error);
    console.log(JSON.stringify({growthFailure}));
   }
  } else if (followGrowth) growthFailure = 'Skipped after fixed-frame pixel or page error';
  mark('complete');
  assert.deepEqual(pageErrors, []);
 } catch (error) {
  const state = await page?.evaluate(() => {
   const {qaWorld, qaReady} = window as any;
   return {world: qaWorld && {phase: qaWorld.phase, stage: qaWorld.stage, tick: qaWorld.tick}, ready: qaReady?.state,
    visible: document.body?.innerText.slice(0, 400)};
  }).catch(() => null);
  failure = {phase, error: String(error), state};
  throw error;
 } finally {
  try {
   await fs.writeFile(path.join(out, 'main-material-width.json'), JSON.stringify({root, release, fixture: expectedArchive,
    growthOnly, expectGrowth, pausedFixture, gpu, phaseAt, result, summary: result && summarize(result), growth, growthSummary: growth && summarizeGrowth(growth),
    growthFailure, pageErrors, failure}, null, 2));
  } finally {
   try { await context?.close(); }
   finally { await server.close(); }
  }
 }
}

if (mode !== '--check') await runBrowser();
else {
 if (!growthOnly) assert.equal(await sampleMaterialWidths({tick, checkCopy: true}), true);
 console.log(JSON.stringify({root, entry: modulePath, app: expectedApp, release: expectedRelease, fixture: expectedArchive,
  startTick, fixtureEntities: run.state.entities.size, growthOnly, expectGrowth, verified: growthOnly ? 'frozen entry and fixture'
   : 'frozen entry, fixture, bitwise row copy at 32/128/1024 and undersized-width rejection',
  ...(!growthOnly && {tick, blocks})}));
}
