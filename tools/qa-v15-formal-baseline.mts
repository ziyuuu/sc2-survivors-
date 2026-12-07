import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Session as CpuProfiler} from 'node:inspector/promises';
import fs from 'node:fs/promises';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {chromium, type BrowserContext, type Page} from '@playwright/test';
import {build} from 'esbuild';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';
import {World} from '../src/simulation/world';
import {startQaReleaseServer} from './qa-release-server.mjs';
import {installReleaseLoadTiming} from './qa-v15-load-timing.mjs';
import {installScreenWarmProbe} from './qa-v15-screen-warm.mjs';

const [rootArg, edition, selection = 'all'] = process.argv.slice(2);
assert.ok(rootArg && ['main', 'compact'].includes(edition));
const root = path.resolve(rootArg);
const out = path.resolve(process.env.SC2_V15_QA_OUTPUT ?? 'reports/local/v15-formal-20261203');
const readyLimit = Number(process.env.SC2_V15_QA_READY_MS ?? 510000);
assert.ok(Number.isSafeInteger(readyLimit) && readyLimit >= 1000 && readyLimit <= 510000);
const screenWarm = process.env.SC2_V15_SCREEN_WARM;
assert.ok(!screenWarm || ['control', 'detail', 'scissor', 'linked-uniforms', 'link-first-detail', 'link-only-detail', 'source-detail', 'preupload'].includes(screenWarm));
const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const execute = promisify(execFile);
const combatRoutes = JSON.parse(await fs.readFile('src/data/combat-fx-routes.json', 'utf8'));
const stormRoute = combatRoutes.find((row: {key: string}) => row.key === 'storm');
assert.ok(stormRoute?.models.field?.length && stormRoute.models.impact?.length);
const stormModels: string[] = [...stormRoute.models.field, ...stormRoute.models.impact];
const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
const manifest = JSON.parse(await fs.readFile(path.join(root, release.manifest), 'utf8'));
const index = await fs.readFile(path.join(root, 'index.html'), 'utf8');
assert.equal(manifest.release, release.release);
assert.ok(index.includes(release.appBuildId) && index.includes(release.manifest));
assert.equal(Boolean(release.packedWorker), edition === 'compact');
if (release.packedWorker) {
 const worker = await fs.readFile(path.join(root, release.packedWorker));
 assert.equal(sha(worker), release.packedWorkerSha256);
}
await fs.mkdir(out, {recursive: true});

// The archive timestamp and campaign ID are normally generated afresh. Keep
// the original synthetic identities so the deleted QA saves rebuild byte for byte.
const fixtureIdentity: Record<string, [string, number, string]> = {
 protoss: ['55918bb4-8681-41c8-ac28-32355263c828', 1796279508048, 'e68d2a448a06dc289674b0980c06f4f2a5740bfb25e6b0405698c00e1abe3be2'],
 storm: ['7ff5d34b-75ad-469a-8499-2fbdb97bd72e', 1796281252679, 'c9c82f743eb6a7c38b1418f7a3f3ed8b50fe0c3e99ef2a95efe84063f6961958'],
 light: ['bceaa460-a92d-464a-98ff-2e1f01a5d3d6', 1796280659652, '43cdfc1a6b2250c89c6426a4492fde982c379cdbec7d266235a0e1f937d01a50'],
 heavy: ['55335f17-cccd-40a9-934d-e0dec89b3301', 1796280822357, 'ba9e3c121e63201c79c76f11936494546bc65deb8a3d6ceb7e0dd2c9d759e055'],
 terran: ['33e5c4a7-2055-437c-b852-341a322c4cd5', 1796280918888, 'dbaecc6ea661cd914e3c15ef0065756b0eec58c2152e515356d1efc7089c0e1c'],
 endless: ['7dfdf7a9-e55b-4feb-b584-477880c57587', 1796283141280, '51ca98d3110564f344cf7aa871ec73b725edb308ae4a040143d1941f2389ac4c'],
 'endless-paired': ['7dfdf7a9-e55b-4feb-b584-477880c57588', 1796283141281, '32c952a7012240736dc98c3e161f0b226c77d705783d00793d760fb3b09dacb7'],
};

function fixtureWorld(kind: string, seed: number, race: 'protoss' | 'zerg' | 'terran', difficulty: 'normal' | 'easy' = 'normal') {
 const map = chooseCampaignMap(seed);
 const world = new World({seed, race, terrain: campaignTerrain(map), difficulty});
 world.starship.enabled = true;
 if (world.starship.account.tutorial) world.starship.account.tutorial.status = 'completed';
 const session = new RunSession(world, null, {run: null, savedAt: 0, notice: '', memoryOnly: true});
 const ticket = session.prepareNewRun(race, difficulty, world.permanentProfile.activePresetFor(race), null, map);
 // The synchronous commit also passes the new ID to the equipment account.
 const descriptor = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
 Object.defineProperty(crypto, 'randomUUID', {configurable: true, value: () => fixtureIdentity[kind][0]});
 try {assert.ok(session.commitNewRun(ticket.id, 'qa', 'qa'), session.message);}
 finally {
  if (descriptor) Object.defineProperty(crypto, 'randomUUID', descriptor);
  else Reflect.deleteProperty(crypto, 'randomUUID');
 }
 world.missions.enabled = world.encounters.enabled = false;
 return world;
}

function fixture(kind: string) {
 if (kind === 'protoss' || kind === 'storm') {
  const w = fixtureWorld(kind, 112611, 'protoss');
  w.expedition.tech['unlock.high_templar'] = 1;
  w.expedition.tech.storm = 1;
  if (!w.expedition.familySlots.includes('high_templar')) w.expedition.familySlots.push('high_templar');
  const caster = w.addFamilyMember('high_templar', w.anchor, 3);
  if (kind === 'storm') caster.energy = 80;
  for (const dz of [-3, 3]) w.addFamilyMember('zealot', w.freePosition('zealot', {x: w.anchor.x, z: w.anchor.z + dz}, 0, 4) ?? w.anchor, 3);
  assert.ok(applyPsionic(w, 'PSI-W09'));
  w.stage = 2;
  w.endStage();
  return w;
 }
 if (kind === 'terran' || kind === 'endless') {
  const w = fixtureWorld(kind, 529, 'terran', 'easy');
  w.wallet.minerals = w.wallet.gas = 10000;
  for (const x of ['marine', 'marauder', 'hellion', 'tank', 'medivac'] as const) {
   if (!w.expedition.familySlots.includes(x)) w.expedition.familySlots.push(x);
   w.expedition.tech['unlock.' + x] = 1;
   for (const dz of [-3, 0, 3]) w.addFamilyMember(x, w.freePosition(x, {x: w.anchor.x, z: w.anchor.z + dz}, 0, 4) ?? w.anchor, 5);
  }
  w.stage = kind === 'endless' ? 17 : 14;
  w.endStage();
  return w;
 }
 if (kind === 'endless-paired') {
  const w = fixtureWorld(kind, 529, 'terran', 'easy');
  w.wallet.minerals = w.wallet.gas = 10000;
  for (const family of ['marine', 'marauder', 'hellion', 'tank', 'medivac'] as const) {
   if (!w.expedition.familySlots.includes(family)) w.expedition.familySlots.push(family);
   w.expedition.tech['unlock.' + family] = 1;
   while (w.familySeatCount(family) < w.familyMemberCap(family)) {
    const position = w.freePosition(family, w.anchor, .8, 10);
    assert.ok(position, 'No legal position for ' + family);
    w.addFamilyMember(family, position, w.soldierCap(family));
   }
  }
  for (const hero of ['raynor', 'tychus', 'swann'] as const) {
   while (w.canAcquireHero(hero)) assert.ok(w.acquireHero(hero));
   assert.equal(w.heroEntity(hero)?.rank, 5);
  }
  assert.equal(w.expedition.familySlots.length, w.squadCap());
  assert.equal(w.allies().length, w.totalRosterCap);
  w.stage = 17;
  w.endStage();
  return w;
 }
 const w = fixtureWorld(kind, 17, 'zerg');
 w.expedition.ledger = [];
 w.pods = [];
 w.entities.clear();
 w.expedition.zerglingPairs = [];
 for (const g of w.expedition.building!.groups) g.enabled = false;
 w.expedition.familySlots = ['hydralisk', 'aberration', 'devourer', 'viper', 'brood_lord'];
 for (const [i, type] of w.expedition.familySlots.entries()) {
  w.expedition.tech['unlock.' + type] = 1;
  for (const dz of [-3, -1, 1, 3]) w.addFamilyMember(type, w.freePosition(type, {x: w.anchor.x + (i - 2) * 2, z: w.anchor.z + dz}, 0, 4) ?? w.anchor, 5);
 }
 w.stage = 11;
 w.endStage();
 assert.ok(w.skipReward());
 assert.ok(w.finishIntermission());
 while (w.phase === 'battle' && w.stageElapsed < (kind === 'heavy' ? 39 : 2) && (kind !== 'heavy' || (w.expedition.zergEncounters?.counters.mother.entered ?? 0) === 0)) w.step();
 assert.equal(w.phase, 'battle');
 return w;
}

function rebuildFixture(kind: string) {
 const w = fixture(kind);
 const bytes = Buffer.from(writeArchive({profile: w.permanentProfile.exportJSON(), run: w.captureRun(),
  equipment: w.starship.account}, fixtureIdentity[kind][1]));
 assert.equal(sha(bytes), fixtureIdentity[kind][2], 'Rebuilt archive differs from the recorded ' + kind + ' baseline');
 return bytes;
}

async function archive(kind: string) {
 const file = path.join(out, 'fixture-' + kind + '.json');
 let raw = await fs.readFile(file).catch((e: NodeJS.ErrnoException) => { if (e.code !== 'ENOENT') throw e; });
 if (!raw) {
  raw = rebuildFixture(kind);
  await fs.writeFile(file, raw, {flag: 'wx'});
 }
 const digest = sha(raw);
 assert.equal(digest, fixtureIdentity[kind][2], 'On-disk archive differs from the recorded ' + kind + ' baseline');
 const saved = readArchive(raw.toString()).bundle.run!;
 assert.ok(saved.config && saved.state);
 return {raw, sha256: digest, stage: saved.state.stage, tick: saved.state.tick, phase: saved.state.phase, parties: saved.state.entities.size};
}

const elapsed = (start: number) => Math.round(performance.now() - start);
const action = (page: Page, name: string) => page.locator('[data-action="' + name + '"]:visible:enabled').first();
const summaries: unknown[] = [];
const runStamp = Date.now();
function record(row: Record<string, unknown>, consoleRow = row) {
 summaries.push(row);
 console.log(JSON.stringify(consoleRow));
 return fs.writeFile(path.join(out, edition + '-' + selection + '.json'), JSON.stringify({edition, release, summaries}, null, 2));
}

async function bind(page: Page) {
 const client = await page.context().newCDPSession(page);
 const get = (objectId: string) => client.send('Runtime.getProperties', {objectId, ownProperties: true});
 try {
  const fn = (await client.send('Runtime.evaluate', {expression: 'window.__SC2_REPORT__'})).result.objectId!;
  const scopes = (await get(fn)).internalProperties!.find(x => x.name === '[[Scopes]]')!.value!.objectId!;
  const code = await page.evaluate(() => (window as any).__SC2_REPORT__.toString());
  const fields = new Map([
   ['qaView', code.match(/\.\.\.([\w$]+)\.report\(\)/)?.[1]],
   ['qaWorld', code.match(/,phase:([\w$]+)\.phase,/)?.[1]],
   ['qaDriver', code.match(/simulationBacklogSeconds:([\w$]+)\.accumulator/)?.[1]],
   ['qaReady', code.match(/readiness:([\w$]+)\.state/)?.[1]],
  ]);
  for (const scope of (await get(scopes)).result) {
   if (!scope.value?.objectId || scope.value.description === 'Global') continue;
   const values = (await get(scope.value.objectId)).result;
   for (const [key, name] of fields) {
    const value = values.find(x => x.name === name)?.value;
    if (value?.objectId) {
     const result = await client.send('Runtime.callFunctionOn', {objectId: value.objectId,
      functionDeclaration: 'function(key){window[key]=this}', arguments: [{value: key}]});
     assert.ok(!result.exceptionDetails, result.exceptionDetails?.text);
     fields.delete(key);
    }
   }
  }
  assert.ok(await page.evaluate(() => {
   const w = window as any;
   return w.qaWorld?.phase === 'menu' && typeof w.qaDriver?.accumulator === 'number' && !!w.qaReady?.state && !!w.qaView?.renderer;
  }), 'Release reporter scopes not found');
 } finally {await client.detach();}
}

async function watchStages(page: Page) {
 await page.evaluate(print => {
  const g = window as any;
  g.qaStages = [];
  let key = '';
  const start = performance.now();
  const sample = () => {
   const s = g.qaReady.state;
   const label = s.phase === 'gpu' && s.label.startsWith('准备实战模型') ? '准备实战模型' : s.label;
   const next = s.kind + ':' + s.phase + (s.phase === 'gpu' ? ':' + label : '');
   if (next !== key) {
    key = next;
    const stage = {ms: Math.round(performance.now() - start), kind: s.kind, phase: s.phase, label};
    g.qaStages.push(stage);
    if (print) console.info('v15-load-phase ' + JSON.stringify(stage));
   }
   g.qaStageTimer = requestAnimationFrame(sample);
  };
  cancelAnimationFrame(g.qaStageTimer);
  sample();
 }, process.env.SC2_V15_TRACE_LOAD === '1');
}

async function ready(page: Page, confirm: boolean, beforeConfirm?: () => Promise<void>) {
 await page.waitForFunction(() => ['ready', 'error'].includes((window as any).qaReady.state.phase), null, {timeout: readyLimit, polling: 150});
 const s = await page.evaluate(() => (window as any).qaReady.state);
 assert.notEqual(s.phase, 'error', JSON.stringify(s));
 if (confirm) {
  if (beforeConfirm) await beforeConfirm();
  await action(page, 'flow-continue').click();
 }
}

async function load(page: Page, f: Awaited<ReturnType<typeof archive>>, label: string, beforeConfirm?: () => Promise<void>) {
 await action(page, 'settings').click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
 const chooser = page.waitForEvent('filechooser');
 await action(page, 'menu-load-file').click();
 const picker = await chooser;
 await watchStages(page);
 const start = performance.now();
 await picker.setFiles({name: 'baseline.json', mimeType: 'application/json', buffer: f.raw});
 await ready(page, true, beforeConfirm);
 await page.waitForFunction(phase => (window as any).qaWorld.phase === phase && !(window as any).qaReady.state.kind, f.phase);
 const loadMs = elapsed(start);
 const shop = await page.evaluate(() => ({at:performance.now(),stages:(window as any).qaStages.slice()}));
 await record({label, stage: f.stage, tick: f.tick, phase: f.phase, fixture: f.sha256, entities: f.parties,
  loadMs, stages:shop.stages});
 return {loadMs,shopReadyAt:shop.at};
}

async function beginFrames(page: Page) {
 await page.evaluate(models => {
  const g = window as any, w = g.qaWorld, driver = g.qaDriver;
  const capture = g.qaFrames = {frames: [] as number[][], start: performance.now(), active: true,
   first: null as null | number, firstHit: null as null | number, firstShot: null as null | number,
   firstEffect: null as null | {ms: number; kind: string; tick: number; serial: number},
   firstStormDraw: null as null | {ms: number; model: string; tick: number; draws: number; serial: number; caster: number},
   firstTick: null as null | number, end: 0};
  let prev = 0, baseShot = w.stats.shots, initialTick = w.tick, startSerial = w.visualSerial;
  g.qaObserveStorm = () => {
   const event = w.visualEvents.find((e: any) => e.serial > startSerial && e.kind === 'storm-start');
   if (!event) return null;
   const counts = g.qaView.sourceCombatEffects?.player?.modelCounts;
   for (const model of models) {
    const row = counts?.get(model);
    if (!row) continue;
    const draws = row.meshes + row.particles + row.ribbons + row.projections;
    if (draws) return {model, tick: w.tick, draws, serial: event.serial, caster: event.entityId, ms: performance.now() - capture.start};
   }
   return null;
  };
  requestAnimationFrame(function loop(now) {
   if (!capture.active) return;
   if (w.phase !== 'battle') {baseShot = w.stats.shots; initialTick = w.tick; startSerial = w.visualSerial; prev = 0;}
   else if (w.tick > initialTick && !w.paused && !g.qaReady.state.kind) {
    const ms = now - capture.start;
    capture.end = ms;
    if (capture.first === null) {capture.first = ms;capture.firstTick = w.tick;}
    if (prev) capture.frames.push([now - prev, driver.accumulator * 1000, w.tick, w.entities.size, w.stats.shots]);
    if (capture.firstShot === null && w.stats.shots > baseShot) capture.firstShot = ms;
    const recent = w.visualEvents?.slice(-16);
    if (capture.firstHit === null && recent?.some((x: any) => x.kind === 'hit' && x.serial > startSerial)) capture.firstHit = ms;
    const e = capture.firstEffect === null && recent?.find((x: any) => x.serial > startSerial && ['storm-start', 'bile', 'nuke'].includes(x.kind));
    if (e) capture.firstEffect = {kind: e.kind, tick: w.tick, serial: e.serial, ms};
    if (!capture.firstStormDraw && w.expedition.race === 'protoss') capture.firstStormDraw = g.qaObserveStorm();
    prev = now;
   } else prev = 0;
   requestAnimationFrame(loop);
  });
 }, stormModels);
}

async function frames(page: Page, label: string, battleMs: number) {
 await page.waitForFunction(() => (window as any).qaWorld.phase === 'battle' || (window as any).qaReady.state.phase === 'error', null, {timeout: 510000, polling: 150});
 const readyState = await page.evaluate(() => (window as any).qaReady.state);
 assert.notEqual(readyState.phase, 'error', JSON.stringify(readyState));
 const pause = page.locator('.pause-actions [data-action=pause]:visible').first();
 if (await pause.count()) await pause.click();
 await page.waitForFunction(() => (window as any).qaFrames.first !== null, null, {timeout: 50000, polling: 150});
 await page.waitForTimeout(battleMs);
 const field = await page.evaluate(() => {
  const g = window as any;
  g.qaFrames.active = false;
  const r = g.__SC2_REPORT__();
  return {capture: g.qaFrames, phase: r.phase, stage: r.stage, combatDetail: r.combatDetail, shots: r.stats.shots, models: r.models, calls: r.drawCalls, triangles: r.triangles, errors: r.errors, memory: r.resourceMemory, discarded: r.discardedSimulationBacklogSeconds, resolution: r.resolution, stages: g.qaStages};
 });
 assert.deepEqual(field.errors, []);
 const {frames: raw, ...first} = field.capture;
 const full = summarizeFrames(raw, first.end - first.first);
 let cumulative = 0;
 const prefix = label.startsWith('zerg-') ? raw.filter((row: number[]) => (cumulative += row[0]) <= 28000) : [];
 const equal28 = full.observedBattleMs >= 28000 && prefix.length ? summarizeFrames(prefix, 28000) : null;
 const slowIntervals = label.startsWith('zerg-graph-') ? raw.slice().sort((a: number[], b: number[]) => b[0] - a[0]).slice(0, 6)
  .map(([ms, debt, tick, entities, shots]: number[]) => ({ms, debt, tick, entities, shots})) : undefined;
 await record({label, ...field, capture: first, ...full, equal28, slowIntervals});
 return first;
}

async function denseBattleInput(page: Page, tick: number) {
 await page.locator('.pause-actions [data-action=pause]:visible').first().click();
 await page.waitForFunction(tick => (window as any).qaWorld.tick >= tick + 180, tick, {timeout: 25000, polling: 80});
 const point = await page.evaluate(() => {
  const g = window as any, w = g.qaWorld, view = g.qaView, rect = view.canvas.getBoundingClientRect();
  for (const [dx, dz] of [[0, -3], [-3, 0], [3, 0], [0, 3]]) {
   const target = {x: w.anchor.x + dx, z: w.anchor.z + dz};
   if (!w.terrain?.walkLine(w.anchor, target, .8)) continue;
   const screen = view.screen(target), x = rect.left + screen.x, y = rect.top + screen.y;
   if (document.elementFromPoint(x, y) !== view.canvas) continue;
   const picked = view.pickMove(x, y)?.point;
   if (picked && Math.hypot(picked.x - target.x, picked.z - target.z) < .25) return {x, y, target};
  }
  return null;
 });
 assert.ok(point, 'No visible walkable movement point');
 await page.evaluate(() => window.addEventListener('pointerdown', event => {
  const g = window as any, w = g.qaWorld, view = g.qaView, camera = view.cameraController.target.clone();
  const order = w.order, start = event.timeStamp, probe = g.qaDenseInput = {point: order?.point, tick: w.tick,
   markerMs: null as number | null, cameraMs: null as number | null, trusted: event.isTrusted};
  if (order?.kind !== 'move') return;
  const dx = order.point.x - camera.x, dz = order.point.z - camera.z, length = Math.hypot(dx, dz);
  function poll() {
   const now = performance.now(), target = view.cameraController.target;
   if (probe.markerMs === null && view.destinationMarker.visible) probe.markerMs = now - start;
   if (probe.cameraMs === null && ((target.x - camera.x) * dx + (target.z - camera.z) * dz) / length > .06) probe.cameraMs = now - start;
   if ((probe.markerMs === null || probe.cameraMs === null) && now - start < 10000) requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);
 }, {once: true}));
 await page.mouse.click(point.x, point.y, {button: 'right'});
 await page.waitForFunction(() => {
  const probe = (window as any).qaDenseInput;
  return Number.isFinite(probe?.markerMs) && Number.isFinite(probe?.cameraMs);
 }, null, {timeout: 12000});
 const result = await page.evaluate(() => (window as any).qaDenseInput);
 assert.ok(result.trusted && Math.hypot(point.target.x - result.point.x, point.target.z - result.point.z) < .25);
 await record({label: 'zerg-dense-input', ...result});
}

function summarizeFrames(frames: number[][], observedBattleMs: number) {
 const sorted = frames.map(v => v[0]).sort((a, b) => a - b);
 const q = (p: number) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? null;
 const long50 = sorted.filter(ms => ms > 50).length, long100 = sorted.filter(ms => ms > 100).length;
 return {observedBattleMs, samples: sorted.length, p50: q(.5), p95: q(.95), p99: q(.99), slowest: sorted.at(-1),
  long50, long100, long50PerMinute: observedBattleMs > 0 ? long50 * 60000 / observedBattleMs : null,
  long100PerMinute: observedBattleMs > 0 ? long100 * 60000 / observedBattleMs : null,
  debtMax: Math.max(0, ...frames.map(v => v[1])), tickDelta: (frames.at(-1)?.[2] ?? 0) - (frames[0]?.[2] ?? 0),
  entitiesPeak: Math.max(0, ...frames.map(v => v[3]))};
}

async function title(page: Page) {
 const buildId = await page.locator('meta[name=sc2-app-build]').getAttribute('content');
 assert.equal(buildId, release.appBuildId);
 const gpu = await page.evaluate(() => {
  const gl = (document.querySelector('#battle') as HTMLCanvasElement).getContext('webgl2')!;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer: gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
   vendor: gl.getParameter(ext?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR),
   version: gl.getParameter(gl.VERSION), controller: navigator.serviceWorker?.controller?.scriptURL,
   ua: navigator.userAgent, visibility: document.visibilityState};
 });
 if (release.packedWorker) assert.ok(gpu.controller?.endsWith('/' + release.packedWorker));
 await bind(page);
 return gpu;
}

async function verifyModel(page: Page) {
 const record = manifest.assets['model.zealot'];
 const selected = release.packedWorker ? record.variants?.low ?? record : record;
 const bytes = await page.evaluate(async (url: string) => {
  const g = window as any, u = new URL(url, location.href), index = g.__SC2_PACK_INDEX_FILE__;
  if (index) u.searchParams.set('sc2-index', index);
  const r = await fetch(u);
  if (!r.ok) throw Error('Resource HTTP ' + r.status);
  const b = await r.arrayBuffer();
  return {bytes: b.byteLength, sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('')};
 }, selected.url);
 assert.deepEqual(bytes, {bytes: selected.bytes, sha256: selected.sha256});
 return bytes;
}

const resume = selection === 'terran-resume' ? process.env.SC2_V15_RESUME_PROFILE : undefined;
const resumePort = Number(process.env.SC2_V15_RESUME_PORT ?? 0);
if (selection === 'terran-resume') {
 assert.ok(resume && /^main-terran-\d+$|^compact-terran-\d+$/.test(resume) && resume.startsWith(edition + '-'));
 assert.ok(Number.isSafeInteger(resumePort) && resumePort > 0 && resumePort < 65536);
}
const server = ['fixed', 'fixed-profile', 'fixed-route-detail', 'fixed-route-cold', 'fixtures', 'burrow-fixture', 'a12-fixture'].includes(selection) ? undefined : await startQaReleaseServer(root, resume ? resumePort : 0);
let context: BrowserContext | undefined;
const failure: string[] = [];
async function open(profile: string) {
 assert.ok(server);
 const start = performance.now();
 context = await chromium.launchPersistentContext(path.join(out, resume ?? edition + '-' + profile + '-' + runStamp), {
  channel: 'chrome', viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
  args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
 });
 context.setDefaultTimeout(90000);
 const page = context.pages()[0] ?? await context.newPage();
 page.on('pageerror', e => failure.push(String(e)));
 if (process.env.SC2_V15_TRACE_LOAD === '1') page.on('console', event => {
  if (event.text().startsWith('v15-load-phase ')) console.log(event.text());
 });
 await page.addInitScript({content: 'globalThis.__name=(value)=>value;'});
 if (selection === 'natural' || selection === 'natural-long') await page.addInitScript(seed => {
  const next = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = array => {
   if (array instanceof Uint32Array && array.length === 1) {array[0] = seed; return array;}
   return next(array);
  };
 }, 529);
 if (edition === 'compact') await page.addInitScript(high => {
  const tier = high ? 'high' : 'low';
  localStorage.setItem('sc2.combatDetail', high ? 'full' : 'low');
  localStorage.setItem('sc2.graphics.v1', JSON.stringify({version: 1, preset: tier, tier, texture: tier}));
 }, selection === 'storm' || selection === 'zerg-atlas-check' && process.env.SC2_V15_ATLAS_COMPACT_HIGH === '1'
  || selection === 'residency-disposal' && process.env.SC2_V15_DISPOSAL_COMPACT_HIGH === '1');
 await page.goto(server.url, {waitUntil: 'domcontentloaded'});
 await action(page, 'menu-new').click({trial: true, timeout: 260000});
 const titleMs = elapsed(start);
 const gpu = await title(page);
 const browser = context.browser();
 let browserPid;
 if (browser) {
  const cdp = await browser.newBrowserCDPSession();
  try {browserPid = (await cdp.send('SystemInfo.getProcessInfo')).processInfo.find(p => p.type === 'browser')?.id;}
  finally {await cdp.detach();}
 }
 await record({label: profile + '-title', titleMs, setupMs: elapsed(start) - titleMs, browserPid, gpu, source: server.url, resource: release.release});
 if (screenWarm) await page.evaluate(installScreenWarmProbe, screenWarm);
 return page;
}

async function recordScreenWarm(page: Page, label: string) {
 if (!screenWarm) return;
 const data = await page.evaluate(() => (window as any).qaReadScreenWarmProbe());
 assert.ok(data.passes.length > 0, `${label} did not run synchronous entry warm-up`);
 type Draw = {kind: string; from: number; to: number; calls: number; triangles: number; programsCreated: number;
  native?: Record<string, {calls: number; ms: number; max: number}>};
 const batches = (data.draws as Draw[]).filter(draw => draw.kind === 'batch');
 if (screenWarm === 'scissor') assert.equal(data.scissorBatches, batches.length);
 const sum = (rows: Draw[], key: 'calls' | 'triangles' | 'programsCreated') => rows.reduce((n, row) => n + row[key], 0);
 const drawMs = (rows: Draw[]) => Math.round(rows.reduce((ms, row) => ms + row.to - row.from, 0));
 const methods: Record<string, {calls: number; ms: number; max: number}> = {};
 for (const batch of batches) for (const [name, sample] of Object.entries(batch.native ?? {})) {
  const totals = methods[name] ??= {calls: 0, ms: 0, max: 0};
  totals.calls += sample.calls;
  totals.ms += sample.ms;
  totals.max = Math.max(totals.max, sample.max);
 }
 const summary = {label, mode: screenWarm, batches: batches.length, meshes: data.passes.map((p: any) => p.meshes),
  linkedUniformsInitialized: data.linkedUniformsInitialized, avoidedSuccessfulProgramLogs: data.avoidedSuccessfulProgramLogs,
  avoidedSuccessfulShaderLogs: data.avoidedSuccessfulShaderLogs, sources: data.sources,
  preuploadMs: Math.round(data.passes.reduce((ms: number, p: any) => ms + p.preuploadMs, 0)),
  preuploadBatches: data.passes.reduce((count: number, p: any) => count + p.preuploadBatches, 0),
  warmMs: Math.round(data.passes.reduce((ms: number, p: any) => ms + p.to - p.from, 0)),
  batchDrawMs: drawMs(batches), lightingDrawMs: drawMs(data.draws.filter((draw: Draw) => draw.kind === 'lighting')),
  drawCalls: sum(batches, 'calls'), triangles: sum(batches, 'triangles'), programsCreated: sum(batches, 'programsCreated'),
  maxBatchMs: Math.round(Math.max(0, ...batches.map(draw => draw.to - draw.from))),
  warmLongTasks: data.longTasks.length, maxWarmLongTaskMs: Math.max(0, ...data.longTasks.map((task: {ms: number}) => task.ms)), methods};
 await record({...data, ...summary}, summary);
}

async function returnToTitle(page: Page) {
 const restart = action(page, 'restart');
 if (!await restart.count()) await action(page, 'pause').click();
 await restart.click();
 await action(page, 'menu-new').waitFor();
}

async function fixedSteps() {
 const cold = selection === 'fixed-route-cold';
 let oldGraph: ((radius: number) => unknown) | undefined;
 if (cold && process.env.SC2_V15_ORIGINAL_GRAPH_SOURCE) {
  const source = await fs.readFile(process.env.SC2_V15_ORIGINAL_GRAPH_SOURCE, 'utf8');
  const match = /private graph\(r:number\)\{([\s\S]+?)\r?\n \}\r?\n private path/.exec(source);
  assert.ok(match?.[1], 'Original graph method not found');
  const code = (await build({stdin:{contents:'export default function(r:number){'+match[1]+'}',loader:'ts'},
   write:false,bundle:true,platform:'node',format:'iife',globalName:'ReferenceGraph'})).outputFiles[0].text;
  oldGraph = new Function('NEIGHBOURS', code+';return ReferenceGraph.default')([[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]);
 }
 for (const tag of cold ? ['heavy'] : ['light', 'heavy']) {
  const f = await archive(tag);
  const bundle = readArchive(f.raw.toString()).bundle;
  const snapshot = bundle.run!;
  const diagnostic = new World({race: 'zerg', seed: snapshot.config.seed,
   difficulty: snapshot.state.difficulty, terrain: campaignTerrain(snapshot.config.campaignMap!), equipmentAccount: bundle.equipment});
  diagnostic.starship.enabled = true;
  diagnostic.permanentProfile.importJSON(bundle.profile);
  diagnostic.restoreRun(snapshot);
  diagnostic.paused = false;
  const times: number[] = [];
  const profiler = selection === 'fixed-profile' ? new CpuProfiler() : undefined;
  const routeDetail = cold || selection === 'fixed-route-detail';
  const longest: {tick: number; ms: number; parts: Record<string, number>}[] = [];
  let focus: typeof longest[number] | undefined;
  let parts: Record<string, number> = {};
  function watch(owner: any, name: string) {
   const call = owner[name];
   owner[name] = function (...args: unknown[]) {
    const from = performance.now();
    try {return call.apply(this, args);}
    finally {parts[name] = (parts[name] ?? 0) + performance.now() - from;}
   };
  }
  if (routeDetail) {
   const terrain = diagnostic.terrain as any;
   if (oldGraph) terrain.graph = oldGraph;
   for (const name of ['routeGoal', 'graph', 'path']) watch(terrain, name);
   for (const name of ['findTarget', 'updateUnitNative', 'rebuildCombatIndex']) watch(diagnostic, name);
   watch((diagnostic as any).contacts, 'resolve');
  }
  let profileTop: {name: string; samples: number}[] | undefined;
  try {
   if (profiler) {
    profiler.connect();
    await profiler.post('Profiler.enable');
    await profiler.post('Profiler.setSamplingInterval', {interval: 1000});
    await profiler.post('Profiler.start');
   }
   for (let i = 0; i < 480 && diagnostic.phase === 'battle'; i++) {
    if (routeDetail) parts = {};
    const start = performance.now(), tick = diagnostic.tick;
    diagnostic.step();
    if (diagnostic.tick === tick) continue;
    const ms = performance.now() - start;
    times.push(ms);
    if (routeDetail && diagnostic.tick === 2399) focus = {tick: diagnostic.tick,ms,parts};
    if (routeDetail && (longest.length < 6 || ms > longest.at(-1)!.ms)) {
     longest.push({tick: diagnostic.tick, ms, parts});
     longest.sort((a, b) => b.ms - a.ms);
     longest.splice(6);
    }
   }
   if (profiler) {
    const {profile} = await profiler.post('Profiler.stop');
    const counts = new Map<string, number>();
    for (const {callFrame, hitCount} of profile.nodes) {
     if (!hitCount) continue;
     const url = callFrame.url.split('/').at(-1);
     const name = url ? (callFrame.functionName || '(anonymous)') + ' ' + url + ':' + (callFrame.lineNumber + 1) : callFrame.functionName;
     counts.set(name, (counts.get(name) ?? 0) + hitCount);
    }
    profileTop = [...counts].map(([name, samples]) => ({name, samples})).sort((a, b) => b.samples - a.samples).slice(0, 18);
   }
  } finally {profiler?.disconnect();}
  times.sort((a, b) => a - b);
  const deterministic = cold ? sha(JSON.stringify([diagnostic.captureRun(), diagnostic.visualEvents],
   (_key, value) => value instanceof Map ? [...value] : value instanceof Set ? [...value] : value)) : undefined;
  await record({label: 'zerg-' + tag + '-fixed-step-node', steps: times.length,
   p95: times[Math.ceil(times.length * .95) - 1], total: times.reduce((a, b) => a + b, 0), fixture: f.sha256, profileTop, focus, deterministic,
   longest: routeDetail && !cold ? longest : undefined});
 }
}

async function processMemory(page: Page) {
 const browser = page.context().browser();
 if (!browser) return {processes: null, note: 'No browser CDP session'};
 const cdp = await browser.newBrowserCDPSession();
 try {
  const processes = (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const types = new Map(processes.map(p => [p.id, p.type]));
  const ids = [...types.keys()].filter(Number.isSafeInteger);
  const script = '$rows = @(Get-Process -Id ' + ids.join(',') + ' -ErrorAction SilentlyContinue | ' +
   'Select-Object Id,WorkingSet64,PrivateMemorySize64); ConvertTo-Json -InputObject $rows -Compress; exit 0';
  const {stdout} = await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {windowsHide: true});
  const rows = stdout.trim() ? [JSON.parse(stdout)].flat() : [];
  const byType: Record<string, {count: number; privateBytes: number; workingSet: number}> = {};
  for (const row of rows) {
   const type = types.get(row.Id) ?? 'unknown';
   const group = byType[type] ??= {count: 0, privateBytes: 0, workingSet: 0};
   group.count++;
   group.privateBytes += row.PrivateMemorySize64;
   group.workingSet += row.WorkingSet64;
  }
  return {processes: rows.length, expectedProcesses: ids.length, byType, pids: rows.map(row => row.Id),
   privateBytes: rows.length ? rows.reduce((n, row) => n + row.PrivateMemorySize64, 0) : null,
   workingSet: rows.length ? rows.reduce((n, row) => n + row.WorkingSet64, 0) : null};
 } catch (error) {return {processes: null, note: String(error)};}
 finally {await cdp.detach();}
}

async function memory(page: Page, label: string) {
 const state = await page.evaluate(() => {
  const g = window as any, w = g.qaWorld, r = g.__SC2_REPORT__();
  return {phase: w.phase, stage: w.stage, elapsed: w.stageElapsed, time: w.time, units: w.entities.size,
   tracked: r.resourceMemory, retirement: r.lastStageRetirement, atlas: r.animationAtlasBytes,
   drawCalls: r.drawCalls, models: r.models, shots: r.stats.shots, errors: r.errors,
   fleet: Boolean(document.querySelector('[aria-label="旗舰配装"][aria-modal=true]')?.getClientRects().length)};
 });
 assert.deepEqual(state.errors, []);
 await record({label, ...state, system: await processMemory(page)});
}

async function bindAssetStore(page: Page) {
 const client = await page.context().newCDPSession(page);
 const get = (objectId: string) => client.send('Runtime.getProperties', {objectId, ownProperties: true});
 try {
  const name = await page.evaluate(() => (window as any).qaReady.sampleMemory.toString().match(/([\w$]+)\(\)\?\.memoryReport\(/)?.[1]);
  assert.ok(name, 'Resource store was not found in the release sampler');
  const method = (await client.send('Runtime.evaluate', {expression: 'window.qaReady.sampleMemory'})).result.objectId!;
  const scopes = (await get(method)).internalProperties!.find(x => x.name === '[[Scopes]]')!.value!.objectId!;
  for (const scope of (await get(scopes)).result) {
   if (!scope.value?.objectId || scope.value.description === 'Global') continue;
   const value = (await get(scope.value.objectId)).result.find(x => x.name === name)?.value;
   if (!value?.objectId) continue;
   const bound = await client.send('Runtime.callFunctionOn', {objectId: value.objectId, returnByValue: true,
    functionDeclaration: 'function(){const store=this();if(typeof store?.trimModelCache!=="function")return false;window.qaAssetStore=store;return true;}'});
   if (!bound.exceptionDetails && bound.result.value === true) return;
  }
  throw Error('Unable to bind the release resource store');
 } finally {await client.detach();}
}

async function cachePilot(page: Page, trim: boolean) {
 await page.evaluate(() => {(window as any).qaPlay = false;});
 await returnToTitle(page);
 await bindAssetStore(page);
 await page.evaluate(() => (window as any).qaReady.trimIdleResources());
 await page.waitForTimeout(2500);
 await memory(page, 'terran-cache-pilot-before');
 const budget = 48 * 1024 ** 2;
 const result = await page.evaluate(async ({maxBytes, trim}) => {
  const g = window as any, ready = g.qaReady, store = g.qaAssetStore;
  const leave = await ready.background.enter();
  try {
   await g.qaView.waitForPendingAssets();
   if (g.qaWorld.phase !== 'menu' || ready.state.kind || g.qaView.assetsPending) throw Error('Pilot requires a drained menu');
   const before = store.memoryReport(), readsBefore = {...store.metrics};
   const release = trim ? store.trimModelCache(maxBytes) : null;
   g.qaPilotReads = readsBefore;
   return {before, after: store.memoryReport(), release};
  } finally {leave();}
 }, {maxBytes: budget, trim});
 await record({label: 'terran-cache-pilot-encoded-models', budget, trim, ...result});
 await page.waitForTimeout(30000);
 await memory(page, 'terran-cache-pilot-after-30s');
 await beginFrames(page);
 await action(page, 'save-continue').click();
 await page.evaluate(() => {(window as any).qaPlay = true;});
 await frames(page, 'terran-cache-pilot-reentry', 10000);
 await record({label: 'terran-cache-pilot-resource-reads', metrics: await page.evaluate(() => {
  const g = window as any, store = g.qaAssetStore;
  return Object.fromEntries(Object.entries(store.metrics).map(([key, value]) => [key, Number(value) - g.qaPilotReads[key]]));
 })});
 await page.screenshot({path: path.join(out, edition + '-' + selection + '.png')});
}

async function newTerran(page: Page) {
 await action(page, 'menu-new').click();
 await page.locator('[data-action=menu-race][data-race=terran]').click();
 await action(page, 'menu-race-next').click();
 await page.locator('[data-action=menu-difficulty][data-difficulty=easy]').click();
 await action(page, 'menu-difficulty-next').click();
 await action(page, 'menu-start').click();
 const skip = page.locator('[data-tutorial=skip]:visible');
 const confirm = action(page, 'flow-continue');
 await skip.or(confirm).first().waitFor({timeout: 260000});
 if (await skip.isVisible()) await skip.click();
 await ready(page, true);
 await page.waitForFunction(() => (window as any).qaWorld.phase === 'battle');
 const seed = await page.evaluate(() => (window as any).qaWorld.runConfig.seed);
 assert.equal(seed, 529);
}

async function highCampaign(page: Page, observe?: {endlessSeconds: number; sample: (label: string) => Promise<void>}) {
 const paired = selection === 'endless-paired' || Boolean(observe);
 const highEndless = paired || selection === 'endless';
 const natural = selection === 'natural' || selection === 'natural-long';
 if (natural) await newTerran(page);
 else if (resume) {
  await action(page, 'save-continue').click();
  await ready(page, true);
  const point = await page.evaluate(() => {
   const w = (window as any).qaWorld;
   return {phase: w.phase, stage: w.stage, seed: w.runConfig.seed};
  });
  assert.equal(point.seed, 529);
  await record({label: 'terran-official-checkpoint-resume', ...point});
 }
 else await load(page, await archive(paired ? 'endless-paired' : highEndless ? 'endless' : 'terran'), 'terran-high-checkpoint-load');
 const bot = (await build({entryPoints: ['tools/qa-armed-memory-player.ts'], bundle: true, format: 'iife',
  globalName: 'PlayerController', platform: 'browser', write: false, minify: true,
  define: {'import.meta.env.PROD': 'true'}})).outputFiles[0].text;
 await page.evaluate(({text, fresh, paired}) => {
  const g = window as any, w = g.qaWorld;
  const makePlayer = new Function(text + ';return PlayerController.createMemoryRunPlayer;')();
  const player = makePlayer(w);
  if (fresh) player.initialize();
  g.qaBot = player;
  g.qaPlay = true;
  function command() {
   if (!g.qaPlay || w.phase !== 'battle' || g.qaReady.state.kind || w.paused) return;
   try {player.decisions(); if (!w.requiresPlayerDecision) player.think();}
   catch (error) {g.qaBotError = String(error); clearInterval(g.qaBotTimer);}
  }
  if (paired) {
   const step = w.step;
   const state = g.qaPairedStates = [];
   let lastInput = -1;
   w.step = function (...args: unknown[]) {
    if (w.phase === 'battle' && !w.paused && !g.qaReady.state.kind && w.tick % 15 === 0 && w.tick !== lastInput) {
     lastInput = w.tick;
     if (w.tick % 1200 === 0) state.push({tick: w.tick, round: w.endless?.round ?? 0, shots: w.stats.shots,
      units: [...w.entities.values()].map((u: any) => [u.id, u.unitType, u.hp, u.x, u.z])});
     command();
    }
    return step.apply(this, args);
   };
   // A mandatory choice freezes the normal stepper. Resolve it at that same
   // simulation tick through the player's ordinary decision path.
   g.qaBotTimer = setInterval(() => {if (w.requiresPlayerDecision) command();}, 100);
  } else g.qaBotTimer = setInterval(command, 250);
 }, {text: bot, fresh: natural, paired});
 let shop = 0, last = '', lastProgress = performance.now(), lastPrint = lastProgress, nextMemory = 0;
 let returned = Boolean(resume), naturalLightRecorded = false;
 let endlessEntryStarted: number | undefined;
 let observedRound = -1;
 await memory(page, natural ? 'terran-natural-open' : 'terran-start-shop');
 for (;;) {
  const s = await page.evaluate(() => {
   const g = window as any, w = g.qaWorld;
   return {phase: w.phase, stage: w.stage, time: w.time, elapsed: w.stageElapsed, wave: w.endless?.round,
    endlessElapsed: w.endlessElapsed,
    rewardRound: w.rewardRound, decision: w.requiresPlayerDecision,
    readiness: g.qaReady.state, botError: g.qaBotError, paused: w.paused};
  });
  assert.ok(!s.botError, s.botError);
  assert.notEqual(s.readiness.phase, 'error', JSON.stringify(s.readiness));
  const progress = [s.phase, s.stage, s.time, s.rewardRound, s.decision, s.readiness.phase, s.readiness.label].join('/');
  if (progress !== last) {last = progress; lastProgress = performance.now();}
  assert.ok(elapsed(lastProgress) < 300000, 'High campaign made no progress: ' + progress);
  if (elapsed(lastPrint) >= 60000) {
   console.log('Campaign checkpoint', progress);
   lastPrint = performance.now();
  }
  if (s.phase === 'lost' || s.phase === 'finished') {
   if (observe) await observe.sample('campaign-' + s.phase);
   await memory(page, 'terran-high-' + s.phase);
   if (!returned && !natural && !highEndless) {await returnToTitle(page); await fleet(page);}
   break;
  }
  const specialClaim = action(page, 'special-claim');
  if (await specialClaim.isVisible()) await specialClaim.click();
  const specialReturn = action(page, 'special-return');
  if (await specialReturn.isVisible()) await specialReturn.click();
  if (s.phase === 'won' && await action(page, 'endless').isVisible()) {
   if (observe) await observe.sample('campaign-won');
   await memory(page, 'terran-won-before-endless');
   endlessEntryStarted = performance.now();
   await action(page, 'endless').click();
  }
  if (s.phase === 'endless-ready') {
   if (s.readiness.phase === 'idle' && await action(page, 'endless-prepare').isVisible()) await action(page, 'endless-prepare').click();
   if (s.readiness.phase === 'ready' && await action(page, 'flow-continue').isVisible()) await action(page, 'flow-continue').click();
  }
  if (s.phase === 'reward' && s.readiness.phase === 'idle') {
   if (shop !== s.stage) {
    shop = s.stage;
    await memory(page, 'terran-shop-' + s.stage);
    await page.evaluate(() => (window as any).qaBot.intermission());
   }
   await page.evaluate(() => (window as any).qaBot.decisions());
   const node = action(page, 'armed-node');
   if (await node.isVisible()) {
    const id = await node.getAttribute('data-node');
    await node.click();
    await record({label: 'terran-node-input', stage: s.stage, id});
   }
   const defer = action(page, 'armed-node-later');
   if (await defer.isVisible()) await defer.click();
   const skip = action(page, 'skip');
   if (await skip.isVisible()) await skip.click();
  }
  if (s.phase === 'battle' && !s.readiness.kind) {
   if (observe && (s.wave ?? 0) !== observedRound) {
    observedRound = s.wave ?? 0;
    await observe.sample('campaign-' + s.stage + '-round-' + observedRound);
   }
   if (s.paused) {
    const resume = page.locator('.pause-actions [data-action=pause]:visible').first();
    if (await resume.isVisible()) await resume.click();
   }
   if (s.time >= nextMemory) {
    nextMemory = Math.floor(s.time / 20) * 20 + 20;
    await memory(page, 'terran-live-' + s.stage + '-' + Math.floor(s.elapsed));
   }
   if (paired && s.wave && endlessEntryStarted !== undefined) {
    await record({label: 'terran-endless-paired-entry', observedMs: elapsed(endlessEntryStarted),
     round: s.wave, endlessSeconds: s.endlessElapsed});
    endlessEntryStarted = undefined;
   }
   if (natural && !naturalLightRecorded && s.stage >= 2 && s.elapsed >= 10) {
    naturalLightRecorded = true;
    await memory(page, 'terran-natural-next-battle');
    if (selection === 'natural') break;
   }
   const endlessTarget = s.endlessElapsed >= (observe?.endlessSeconds ?? (paired ? 180 : 30));
   if ((selection === 'natural-long' || highEndless) && s.wave && endlessTarget) {
    await memory(page, paired ? 'terran-endless-paired-end' : 'terran-endless-first-30s');
    if (paired) await record({label: 'terran-endless-paired-boundary', round: s.wave, endlessSeconds: s.endlessElapsed});
    await page.screenshot({path: path.join(out, edition + '-' + selection + '.png')});
    break;
   }
   if (['terran-control', 'terran-pilot'].includes(selection) && s.stage >= 15 && s.elapsed >= 15) {
    await cachePilot(page, selection === 'terran-pilot');
    break;
   }
   if (!natural && !highEndless && !returned && s.stage >= 15 && s.elapsed >= 15) {
    returned = true;
    await page.evaluate(() => {(window as any).qaPlay = false;});
    await returnToTitle(page);
    await memory(page, 'terran-return-title');
    await fleet(page);
    await beginFrames(page);
    await action(page, 'save-continue').click();
    const confirm = action(page, 'flow-continue');
    if (await confirm.isVisible()) await confirm.click();
    await page.evaluate(() => {(window as any).qaPlay = true;});
    await frames(page, 'terran-reentry-first-shot', 10000);
    await memory(page, 'terran-reentry-memory');
   }
   if (!natural && !highEndless && s.stage >= 17 && s.elapsed >= 20) {
    await memory(page, 'terran-high-end');
    await page.screenshot({path: path.join(out, edition + '-terran-high.png')});
    break;
   }
  }
  await page.waitForTimeout(550);
 }
 if (paired) {
  const pinned = await page.evaluate(() => (window as any).qaPairedStates);
  await record({label: 'terran-fixed-input-state', checkpoints: pinned.map(({units, ...point}: any) => ({...point, entities: units.length, state: sha(JSON.stringify(units))}))});
 }
}

async function fleet(page: Page) {
 const fleetButton = action(page, 'starship');
 await fleetButton.click();
 await page.locator('[aria-label="旗舰配装"][aria-modal=true]').waitFor({timeout: 20000});
 await memory(page, 'terran-fleet-enter');
 await page.waitForTimeout(30000);
 await memory(page, 'terran-fleet-30s');
 await page.locator('#native-starship [data-act=close]:visible').first().click();
 await page.locator('#native-starship').waitFor({state: 'hidden'});
 await action(page, 'menu-new').waitFor();
}

try {
 let desktopPage:Page|undefined;
 if (selection === 'desktop-gameplay' || selection === 'burrow-play' || selection === 'burrow-fixture') {
  const {burrowFixture,watchBurrowClips}=await import('./qa-v15-burrow-play.mts');
  const world=fixtureWorld('light',17,'zerg'),f=burrowFixture(world);
  assert.equal(f.sha256,'931ffefaefdca7c6698dc961cdaf517b4bf689a7c063fcc023dd86c1c1a75250');
  if(selection==='burrow-fixture'){
   let undergroundMove=false,cast=false,ambush=false,relocated=false,lurkerShot=false,healed=false;
   let priorHealth=world.allies().find(u=>u.unitType==='roach')!.hp,shotsBeforeMove:number|undefined;
   for(let i=0;i<450;i++){
    world.step();const allies=world.allies(),u=allies.find(e=>e.unitType==='infestor')!;
    const b=allies.find(e=>e.unitType==='baneling')!,l=allies.find(e=>e.unitType==='lurker')!,r=allies.find(e=>e.unitType==='roach')!;
    ambush ||= b.shotSequence>0&&(b.recoveryUntil??0)>world.time;
    if(l.burrowTactic?.phase==='relocating'&&l.action==='move'){
     relocated=true;shotsBeforeMove??=l.shotSequence;
    }
    lurkerShot ||= shotsBeforeMove!==undefined&&l.shotSequence>shotsBeforeMove;
    healed ||= r.burrowTactic?.phase==='burrowed'&&r.hp>priorHealth;priorHealth=r.hp;
    undergroundMove ||= u.burrowTactic?.phase==='burrowed'&&u.action==='move';
    cast ||= u.zergSix?.cast?.kind==='infection';
   }
   const actions={undergroundMove,cast,ambush,relocated,lurkerShot,healed};
   await record({label:selection,fixture:f.sha256,tick:f.tick,actions});
   assert.ok(Object.values(actions).every(Boolean),JSON.stringify(actions));
  }else{
   const page=await open(selection);
   await load(page,f,'burrow-checkpoint',()=>watchBurrowClips(page));
   await beginFrames(page);
   await Promise.all([frames(page,'burrow-battle',9000),
    page.waitForFunction(()=>(window as any).qaBurrowBattle.actions.undergroundMove,null,{timeout:45000,polling:'raf'})
     .then(()=>page.screenshot({path:path.join(out,edition+'-burrow.png')}))]);
   await page.waitForFunction(()=>Object.keys((window as any).qaBurrowBattle.actions).length===6||
    (window as any).qaWorld.time>=18,null,{timeout:45000,polling:100});
   const {clips,actions,undergroundIdle}=await page.evaluate(()=>(window as any).qaBurrowBattle);
   await record({label:'burrow-clips',clips,actions,undergroundIdle,app:release.appBuildId,fixture:f.sha256});
   for(const action of ['healed','ambush','undergroundMove','cast','relocated','lurkerShot'])assert.ok(actions[action],action);
   for(const family of ['roach','baneling'])assert.ok(clips[family]?.includes('Stand Burrow'),family);
   assert.ok(undergroundIdle.roach?.loop&&undergroundIdle.roach.last>undergroundIdle.roach.first,'roach native underground idle advances');
   assert.ok(clips.infestor?.includes('Walk Burrow'),'infestor underground travel');
   if(selection==='desktop-gameplay'){await returnToTitle(page);desktopPage=page;}
  }
 }
 if (selection === 'desktop-gameplay' || selection === 'a12-play' || selection === 'a12-fixture') {
  const {a12Fixture, runA12Desktop} = await import('./qa-v15-a12-desktop.mts');
  const world = fixtureWorld('light', 17, 'zerg');
  if (selection === 'a12-fixture') {
   const {save, expected} = a12Fixture(world);
   await record({label: selection, fixture: save.sha256, ...expected});
  } else {
   const page = desktopPage ?? await open(selection);
   await runA12Desktop(page, world, {load, returnToTitle, record,
    capture: page => page.screenshot({path: path.join(out, edition + '-a12.png')})});
  }
 }
 if (['residency', 'residency-cycles', 'residency-campaign', 'residency-check', 'residency-disposal', 'residency-fleet'].includes(selection)) {
  const {runResidency} = await import('./qa-v15-residency.mts');
  const page = await open(selection);
  await runResidency(page, {releaseApp: release.appBuildId, archive, load, returnToTitle, processMemory, record, highCampaign, beginFrames, frames}, selection);
 }
 if (selection === 'fixtures') {
  for (const kind of Object.keys(fixtureIdentity)) console.log(kind, sha(rebuildFixture(kind)));
 }
 if (selection === 'graph-delivery') {
  const page = await open(selection);
  await record({label: 'delivery-model', model: await verifyModel(page)});
 }
 if (['fixed', 'fixed-profile', 'fixed-route-detail', 'fixed-route-cold'].includes(selection)) await fixedSteps();
 if (selection === 'zerg-atlas-check') {
  const code = (await build({entryPoints: ['tools/qa-v15-atlas-check.mts'], bundle: true, write: false,
   format: 'iife', platform: 'browser', globalName: 'AtlasCheck'})).outputFiles[0].text;
  const page = await open(selection);
  await page.evaluate(({code, material}) => new Function('material', code + ';AtlasCheck.installAtlasCheck(material)')(material),
   {code, material: process.env.SC2_V15_MATERIAL_TABLES === '1'});
  const saved = await archive('heavy');
  await load(page, saved, selection + '-load');
  assert.equal(await page.evaluate(() => (window as any).qaWorld.tick), saved.tick);
  // Import leaves the world paused. Use a fixed camera anchor for the isolated screenshot comparison.
  const state = await page.evaluate(() => {
   const w = window as any, view = w.qaView, world = w.qaWorld;
   view.cameraController.target.set(world.anchor.x, view.ground(world.anchor), world.anchor.z);
   for (let n = 0; n < 24; n++) view.render(1 / 60, 1);
   w.qaStopAtlasCheck();
   return w.qaAtlasViewCheck(true);
  });
  assert.deepEqual(state.errors, []);
  assert.ok(state.atlas.gpuBytes > 0, 'No tracked RGBA16F atlas uploads');
  if (process.env.SC2_V15_MATERIAL_TABLES === '1') {
   assert.ok(state.materialTables?.allocatedBytes > 0, 'No verified unit material allocations');
   const scene = await page.evaluate(() => (window as any).qaMaterialSceneRelocation());
   await record({label:'material-table-active-render',...scene});
   const growth = await page.evaluate(() => (window as any).qaMaterialGpuGrowth());
   await record({label: 'material-table-gpu-readback', ...growth});
  }
  const {image, ...details} = state;
  assert.match(image, /^data:image\/png;base64,/);
  await fs.writeFile(path.join(out, edition + '-atlas-playfield.png'), Buffer.from(image.split(',')[1], 'base64'));
  await record({label: selection, fixture: saved.sha256, ...details, system: await processMemory(page)},
   {label: selection, tick: state.tick, atlasBytes: state.atlas.atlas, cpuBytes: state.atlas.cpuBytes, gpuBytes: state.atlas.gpuBytes,
    tracks: state.sockets, pixels: state.pixels, state: state.world});
  if (process.env.SC2_V15_ATLAS_SCREEN === '1') {
   for (const tag of ['heavy', 'light']) {
    await returnToTitle(page);
    await load(page, await archive(tag), 'atlas-screen-' + tag + '-load');
    await beginFrames(page);
    await frames(page, 'zerg-atlas-screen-' + tag, 29000);
   }
  }
  if (process.env.SC2_V15_ATLAS_INPUT === '1') {
   await returnToTitle(page);
   await load(page, saved, 'zerg-dense-input-load');
   await denseBattleInput(page, saved.tick);
   await page.screenshot({path: path.join(out, edition + '-atlas-input.png')});
  }
 }
 if (selection === 'zerg-graph-pairs' || selection === 'zerg-graph-final' || selection === 'desktop-gameplay') {
  const code = (await build({entryPoints: ['tools/qa-v15-route-graph.mts'], bundle: true, write: false,
   format: 'iife', platform: 'browser', globalName: 'GraphCheck'})).outputFiles[0].text;
  const page = desktopPage??await open(selection);
  await page.evaluate(code => {
   (window as any).qaInstallGraph = new Function(code + ';return GraphCheck.installRouteGraphCheck')();
  },code);
  const cases = selection === 'zerg-graph-pairs'
   ? [['warm-a', 'heavy'], ['warm-b', 'heavy'], ['1-a', 'heavy'], ['1-b', 'heavy'], ['2-b', 'heavy'], ['2-a', 'heavy'],
    ['3-a', 'heavy'], ['3-b', 'heavy'], ['4-b', 'heavy'], ['4-a', 'heavy'], ['5-a', 'heavy'], ['5-b', 'heavy'],
    ['light-a', 'light'], ['light-b', 'light']]
   : [['final-b', 'heavy']];
  for (const [label, tag] of cases) {
   const saved = await archive(tag);
   await load(page, saved, 'graph-' + label + '-load');
   await page.evaluate(useCandidate => (window as any).qaInstallGraph(useCandidate),
    selection === 'zerg-graph-pairs' && label.endsWith('-b'));
   await beginFrames(page);
   await frames(page, 'zerg-graph-' + label, 29000);
   const result = await page.evaluate(() => (window as any).qaFinishRouteGraphCheck());
   await record({label: 'graph-' + label, fixture: saved.sha256, ...result});
   if (label !== cases.at(-1)![0]) await returnToTitle(page);
  }
  if (process.env.SC2_V15_GRAPH_INPUT === '1') {
   const saved = await archive('heavy');
   await returnToTitle(page);
   await load(page, saved, 'graph-input-load');
   await denseBattleInput(page, saved.tick);
   await page.screenshot({path: path.join(out, edition + '-graph-input.png')});
  }
 }
 if (selection === 'zerg-static-uv-pilot') {
  const code = (await build({entryPoints:['tools/qa-v15-unit-static-uv.mts'],bundle:true,write:false,
   format:'iife',platform:'browser',globalName:'StaticUv'})).outputFiles[0].text;
  const page = await open(selection);
  const saved = await archive('heavy');
  await load(page,saved,selection+'-load');
  await page.evaluate(code=>{
   const {qaWorld:world,qaView:view} = window as any;
   view.cameraController.target.set(world.anchor.x,view.ground(world.anchor),world.anchor.z);
   new Function(code+';StaticUv.installStaticUvPilot()')();
  },code);
  for (const tag of ['warm-a','warm-b','1-a','1-b','2-b','2-a','3-a','3-b']) {
   const enabled = tag.endsWith('-b'), picture = tag.startsWith('1-');
   const result = await page.evaluate(async ({enabled,picture,tag})=>{
    const g = window as any;
    g.qaToggleStaticUvPilot(enabled);
    await g.qaSampleStaticUvPilot(5,false);
    return g.qaSampleStaticUvPilot(tag.startsWith('warm')?8:30,picture);
   },{enabled,picture,tag});
   assert.deepEqual(result.errors,[]);
   const {image,pixelHash,...metrics} = result;
   if (picture) await fs.writeFile(path.join(out,edition+'-static-uv-'+tag+'.png'),Buffer.from(image.split(',')[1],'base64'));
   await record({label:selection+'-'+tag,fixture:saved.sha256,...metrics,
    pixelHash:pixelHash?Buffer.from(pixelHash).toString('hex'):null},
    {label:selection+'-'+tag,enabled,changes:result.changes,count:result.times.length,pixelHash:pixelHash?Buffer.from(pixelHash).toString('hex'):null});
  }
 }
 if (['zerg-gpu-passes','zerg-gpu-light','protoss-gpu-entrance','protoss-gpu-first'].includes(selection)) {
  const cold = selection.startsWith('protoss-'), first = selection.endsWith('-first') || selection === 'zerg-gpu-light';
  const code = (await build({entryPoints: ['tools/qa-v15-gpu-passes.mts'], bundle:true, write:false,
   format:'iife', platform:'browser', globalName:'PassProbe'})).outputFiles[0].text;
  const saved = await archive(cold ? 'protoss' : selection === 'zerg-gpu-light' ? 'light' : 'heavy');
  const page = await open(selection);
  await load(page,saved,selection+'-load');
  await page.evaluate(({code,cold,first}) => new Function('cold','first',code+';PassProbe.installGpuPassProbe(cold ? 3 : 12,cold,first)')(cold,first),{code,cold,first});
  await beginFrames(page);
  if (cold) {
   await action(page,'skip').click();
   if (await page.evaluate(() => (window as any).qaWorld.phase === 'reward' && !(window as any).qaReady.state.kind)) await action(page,'skip').click();
  }
  await frames(page,selection+'-battle',cold ? 18000 : 29000);
  const detail = await page.evaluate(() => (window as any).qaFinishGpuPassProbe());
  assert.ok(detail.timer && detail.rows.some((row:any) => row.gpu.length));
  await record({label:selection,fixture:saved.sha256,...detail},
   {label:selection,frames:detail.rows.length,disjoint:detail.disjoint,discardedQueries:detail.discardedQueries});
  await page.screenshot({path:path.join(out,edition+'-'+selection+'.png')});
 }
 if (selection === 'protoss-wave-readiness') {
  const code = (await build({entryPoints:['tools/qa-v15-wave-readiness.mts'],bundle:true,write:false,
   format:'iife',platform:'browser',globalName:'WaveReadiness'})).outputFiles[0].text;
  const saved = await archive('protoss'), page = await open(selection);
  const timing = await load(page,saved,selection+'-load');
  const shop = await page.evaluate(() => {
   const g = window as any, view = g.qaView;
   return {roach:view.gpu.has('roach'),death:view.gpu.has('roach.death'),atlas:view.animationAtlasBytes,
    resources:g.qaReady.memory};
  });
  if (process.env.SC2_V15_WAVE_MEMORY === '1') await memory(page,selection+'-shop-memory');
  await page.evaluate(code=>new Function(code+';WaveReadiness.installWaveReadinessProbe()')(),code);
  await beginFrames(page);
  await action(page,'skip').click();
  if (await page.evaluate(() => (window as any).qaWorld.phase==='reward'&&!(window as any).qaReady.state.kind))
   await action(page,'skip').click();
  const result = await frames(page,selection+'-battle',18000);
  const detail = await page.evaluate(() => (window as any).qaWaveFinish());
  assert.ok(detail.prepared.roach&&detail.waveFrames.length&&detail.clicks.every((click:any)=>click.trusted));
  assert.deepEqual(detail.errors,[]);
  const relativeToClick = (ms:number|null)=>ms===null?null:result.start+ms-detail.clickAt;
  const totals = {loadToShop:timing.loadMs,departureToFirstFrame:detail.renderedAt-detail.clickAt,
   archiveToFirstFrame:timing.loadMs+detail.renderedAt-timing.shopReadyAt,
   departureToFirstFixedStep:relativeToClick(result.first),departureToFirstShot:relativeToClick(result.firstShot),
   departureToFirstHit:relativeToClick(result.firstHit),
   archiveToFirstHit:result.firstHit===null?null:timing.loadMs+result.start+result.firstHit-timing.shopReadyAt,
   departureToStorm:relativeToClick(result.firstEffect?.ms??null),
   departureToStormDraw:relativeToClick(result.firstStormDraw?.ms??null)};
  const system = await processMemory(page);
  const retirement = await page.evaluate(() => (window as any).qaView.lastStageRetirement);
  await record({label:selection,...totals,...detail,shop,retirement,system},
   {label:selection,...totals,jobs:detail.jobs,freezes:detail.freezes,shopRoach:shop.roach,evictedRoach:retirement?.evicted?.includes('roach'),systemPrivate:system.privateBytes});
 }
 if (selection === 'zerg-breakdown') {
  const code = (await build({entryPoints: ['tools/qa-v15-battle-breakdown.mts'], bundle: true, write: false,
   format: 'iife', platform: 'browser', globalName: 'BattleBreakdown'})).outputFiles[0].text;
  const page = await open(selection);
  for (const tag of ['light', 'heavy']) {
   const saved = await archive(tag);
   await load(page, saved, selection + '-' + tag + '-load');
   await page.evaluate(code => new Function(code + ';BattleBreakdown.installBattleBreakdown()')(), code);
   await beginFrames(page);
   await frames(page, selection + '-' + tag + '-battle', 29000);
   const detail = await page.evaluate(() => (window as any).qaFinishBattleBreakdown());
   assert.ok(detail.cpu.raf.n > 0 && detail.cpu.fixedStep.max > 0);
   await record({label: selection + '-' + tag, fixture: saved.sha256, ...detail});
   if (tag === 'light') await returnToTitle(page);
  }
 }
 if (selection === 'zerg-detail' || selection === 'zerg-contact') {
  const contactOnly = selection === 'zerg-contact';
  const script = (await build({entryPoints: ['tools/qa-v15-dense-detail.mts'], bundle: true, write: false,
   format: 'iife', platform: 'browser', globalName: 'DenseDiagnostics'})).outputFiles[0].text;
  const saved = await archive('heavy');
  const page = await open(selection);
  await load(page, saved, selection + '-heavy-load');
  await page.evaluate(({code, contactOnly}) => {
   const loadDiagnostics = new Function(code + ';return DenseDiagnostics;');
   const diagnostics = loadDiagnostics();
   if (contactOnly) diagnostics.installContactDiagnostics();
   else diagnostics.installDenseDiagnostics();
  }, {code: script, contactOnly});
  await beginFrames(page);
  await frames(page, selection + '-heavy-battle', 29000);
  if (contactOnly) {
   const detail = await page.evaluate(() => (window as any).qaFinishContactDiagnostics());
   assert.ok(!detail.enabled || detail.samples.wall.n > 0);
   await record({label: 'zerg-contact-cost', fixture: saved.sha256, ...detail});
  } else {
   const detail = await page.evaluate(() => (window as any).qaFinishDenseDiagnostics());
   assert.ok(detail.perIntervalMs.raf.n > 0 && detail.perIntervalMs.fixedStep.max > 0);
   await record({label: 'zerg-dense-cpu-gpu', fixture: saved.sha256, ...detail});
  }
 }
 if (selection === 'load-detail') {
  const saved = await archive('protoss');
  const page = await open('load-detail');
  await page.evaluate(installReleaseLoadTiming);
  await load(page, saved, 'protoss-detail-cold-load');
  const detail = await page.evaluate(() => (window as any).qaFinishLoadTiming());
  await record({label: 'protoss-load-methods', fixture: saved.sha256, ...detail});
  assert.ok(detail.methods.warmPresentationBatches?.calls > 0 && detail.methods.threeRender?.calls > 0,
   'The formal load did not exercise the measured screen warm-up and drawing methods');
 }
 if (selection === 'screen-warm-pilot') {
  assert.ok(screenWarm);
  const saved = await archive('protoss');
  const page = await open('screen-warm-pilot');
  await load(page, saved, 'protoss-screen-warm-pilot-load');
  await recordScreenWarm(page, 'protoss-screen-warm-pilot');
  await memory(page, 'protoss-screen-warm-pilot-memory');
 }
 if (selection === 'storm') {
  const f = await archive('storm');
  const page = await open('storm');
  await load(page, f, 'storm-controlled-load');
  if (screenWarm) await recordScreenWarm(page, 'storm-controlled-screen-warm');
  await watchStages(page);
  await beginFrames(page);
  await action(page, 'skip').click();
  if (await page.evaluate(() => !(window as any).qaReady.state.kind)) await action(page, 'skip').click();
  await page.waitForFunction(() => {
   const g = window as any;
   return g.qaFrames.firstStormDraw || g.qaReady.state.phase === 'error';
  }, null, {timeout: 290000, polling: 100});
  const observation = await page.evaluate(() => {
   const g = window as any, r = g.__SC2_REPORT__();
   g.qaFrames.active = false;
   return {simulation: g.qaFrames.firstEffect, draw: g.qaFrames.firstStormDraw, first: g.qaFrames.first,
    detail: r.combatDetail, stage: r.stage, publishCalls: r.drawCalls, readiness: r.readiness, errors: r.errors};
  });
  assert.ok(observation.draw, JSON.stringify(observation));
  await record({label: 'storm-controlled-field', ...observation});
  await page.screenshot({path: path.join(out, edition + '-storm-controlled.png')});
  await context!.close();
  context = undefined;
 }
 if (selection === 'all' || selection === 'protoss') {
  const f = await archive('protoss');
  let page = await open('protoss');
  for (const label of ['cold', 'same-page', 'restarted']) {
   if (label === 'restarted') {await context!.close(); context = undefined; page = await open('protoss');}
   await load(page, f, 'protoss-' + label + '-load');
   if (screenWarm) {
    await recordScreenWarm(page, 'protoss-' + label + '-screen-warm');
   }
   await watchStages(page);
   await beginFrames(page);
   await action(page, 'skip').click();
   const stillShopping = await page.evaluate(() => {
    const w = window as any;
    return w.qaWorld.phase === 'reward' && !w.qaReady.state.kind;
   });
   if (stillShopping) await action(page, 'skip').click();
   const first = await frames(page, 'protoss-' + label + '-battle', 10000);
   if (!first.firstStormDraw && edition !== 'compact') {
    const observed = await page.waitForFunction(() => (window as any).qaObserveStorm(), null, {timeout: 28000, polling: 125}).then(async handle => {
     try {return await handle.jsonValue();} finally {await handle.dispose();}
    }).catch(error => {if (error.name === 'TimeoutError') return null; throw error;});
    await record({label: 'protoss-' + label + '-storm-followup', observed});
    if (observed) await page.screenshot({path: path.join(out, edition + '-protoss-' + label + '-storm.png')});
   }
   if (screenWarm) await memory(page, 'protoss-' + label + '-battle-memory');
   if (label === 'cold') {
    await page.screenshot({path: path.join(out, edition + '-protoss.png')});
    await returnToTitle(page);
   }
  }
  await record({label: 'protoss-resource-check', model: await verifyModel(page)});
  await context!.close();
  context = undefined;
 }
 if (selection === 'all' || selection === 'zerg' || selection === 'zerg-window') {
  const page = await open('zerg');
  for (const tag of ['light', 'heavy']) {
   const f = await archive(tag);
   await load(page, f, 'zerg-' + tag + '-load');
   await beginFrames(page);
   await frames(page, 'zerg-' + tag + '-battle', selection === 'zerg-window' ? 29000 : 60000);
   await page.screenshot({path: path.join(out, edition + '-zerg-' + tag + '.png')});
   if (tag === 'light') await returnToTitle(page);
  }
  await context!.close();
  context = undefined;
  await fixedSteps();
 }
 if (['all', 'terran', 'terran-resume', 'terran-control', 'terran-pilot', 'natural', 'natural-long', 'endless', 'endless-paired'].includes(selection)) {
  const page = await open('terran');
  await highCampaign(page);
 }
 assert.deepEqual(failure, []);
} catch (error) {
 const page = context?.pages()[0];
 const state = page && await Promise.race([page.evaluate(() => {
  const w = window as any;
  return {phase: w.qaWorld?.phase, stage: w.qaWorld?.stage, readiness: w.qaReady?.state, stages: w.qaStages,
   modelErrors: w.qaView?.modelErrors, visible: document.body.innerText.slice(-450)};
 }).catch(() => undefined), new Promise(resolve => setTimeout(resolve, 5000).unref())]);
 await record({label: 'failure', error: String(error), state, pageErrors: failure});
 throw error;
} finally {await context?.close(); await server?.close();}
