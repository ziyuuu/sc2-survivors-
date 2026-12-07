import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium, type BrowserContext, type Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive.ts';
import {action, bindRelease, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {createGameServer} from './coze-web-server.mjs';
import {startQaReleaseServer} from './qa-release-server.mjs';
import {checkpointIdentity, coldResumeFixture, digest, verifyColdResumeFixture} from './qa-v15-cold-resume-fixture.mts';

const [mode, ...args] = process.argv.slice(2);
const baselineApp = '3dc90c9100d6193e1a2bce92d161ec2e882c9d1c6a5603b9441685842a220aa0';
const timeout = 510_000;

if (mode === '--fixture-only') {
 assert.ok(args.length <= 1, 'Usage: --fixture-only [synthetic-account-archive]');
 const account = args[0] && await fs.readFile(args[0], 'utf8');
 const fixture = await coldResumeFixture(account);
 console.log(JSON.stringify({sha256: fixture.sha256, phase: fixture.state.phase, tick: fixture.state.tick,
  round: fixture.state.round, entities: fixture.state.units.length, ...await verifyColdResumeFixture(fixture.raw)}));
} else {
 assert.equal(mode, '--pair');
 await pair();
}

async function pair() {
 const [edition, aArg, bArg, order = 'AB', accountArg] = args;
 assert.ok(['original', 'compact'].includes(edition) && aArg && bArg && ['AB', 'BA'].includes(order),
  'Usage: --pair original|compact <control> <candidate> [AB|BA] [synthetic-account-archive]');
 const editionIsCompact = edition === 'compact';
 const roots = {A: await fs.realpath(aArg), B: await fs.realpath(bArg)};
 assert.notEqual(roots.A, roots.B);
 const [a, b] = await Promise.all(Object.values(roots).map(readRelease));
 assert.equal(a.appBuildId, baselineApp);
 assert.notEqual(b.appBuildId, a.appBuildId);
 assert.deepEqual([b.runSchema, b.release, b.manifest, !!b.packedWorker], [32, a.release, a.manifest, editionIsCompact]);
 assert.equal(Boolean(a.packedWorker), editionIsCompact);
 if (editionIsCompact) assert.equal(b.packedWorker, a.packedWorker);
 const release = {A: a, B: b};
 const fixture = await coldResumeFixture(accountArg ? await fs.readFile(accountArg, 'utf8') : undefined);
 const fixedSteps = await verifyColdResumeFixture(fixture.raw);
 console.log(JSON.stringify({edition, order, fixture: fixture.sha256, fixedSteps, a: a.appBuildId, b: b.appBuildId}));

 const local = await fs.realpath('reports/local');
 const scratch = await fs.mkdtemp(path.join(local, 'v15-cold-resume-'));
 const clockedPort = editionIsCompact ? 45482 : 45481;
 const baseProfile = path.join(scratch, 'seed');
 try {
  const base = await usingPage('A', baseProfile, async page => {
   if (editionIsCompact) {
    await action(page, 'settings').click();
    await page.locator('[data-action=settings-tab][data-tab=graphics]').click();
    await page.locator('[data-setting=graphics-preset]:visible').selectOption('low');
    await action(page, 'settings-back').click();
   }
   await action(page, 'settings').click();
   await page.locator('[data-action=settings-tab][data-tab=saves]').click();
   const chooser = page.waitForEvent('filechooser');
   await action(page, 'menu-load-file').click();
   await (await chooser).setFiles({name: 'synthetic-endless.json', mimeType: 'application/json', buffer: Buffer.from(fixture.raw)});
   await waitReady(page);
   await action(page, 'flow-continue').click();
   await waitShop(page);
   await page.waitForFunction(() => {
    const save = (window as any).__SC2_REPORT__().save;
    return save.savedAt > 0 && !save.busy;
   });
   const current = await currentArchive(page);
   assert.deepEqual(checkpointIdentity(readArchive(current).bundle.run!.state), fixture.state);
   return {archive: digest(current), ...await readyState(page)};
  });
  console.log(JSON.stringify({label: 'durable-seed-closed', ...base}));
  let receiptA: unknown;
  for (const letter of order as Iterable<'A' | 'B'>) {
   const profile = path.join(scratch, letter);
   await fs.cp(baseProfile, profile, {recursive: true, force: false, errorOnExist: true});
   const sample = await usingPage(letter, profile, async page => {
    assert.equal(digest(await currentArchive(page)), base.archive, 'Measured copies must enter with one persisted checkpoint');
    const title = await readyState(page);
    assert.equal(title.combatDetail, base.combatDetail);
    await watch(page, fixture.state.tick);
    await action(page, 'save-continue').click();
    await waitReady(page);
    const armed = await readyState(page);
    await action(page, 'flow-continue').click();
    await waitShop(page);
    const restored = await page.evaluate(() => {
     const w = (window as any).qaWorld;
     return {phase: w.phase, stage: w.stage, tick: w.tick, time: w.time, runId: w.runId, shots: w.stats.shots,
      round: w.endless?.round ?? 0, minerals: w.wallet.minerals, gas: w.wallet.gas,
      units: [...w.entities.values()].sort((a: any, b: any) => a.id - b.id).map((u: any) => [u.id, u.unitType, u.owner, u.hp, u.x, u.z])};
    });
    assert.deepEqual(restored, fixture.state);
    await departShop(page);
    await page.waitForFunction(() => (window as any).coldResume.result.done, null, {timeout: 50_000, polling: 100});
    const observed = await page.evaluate(() => (window as any).coldResume.result);
    assert.ok(observed.title && observed.resume && observed.confirm && observed.shop && observed.depart &&
     observed.advance && observed.firstAttack && observed.firstHit, JSON.stringify(observed));
    const live = await readyState(page);
    const memory = await systemMemory(page);
    assert.equal(live.map, 'FlatTerrain');
    assert.equal(live.pending, 0);
    assert.deepEqual(live.errors, []);
    assert.equal(observed.firstHit.target, fixedSteps.firstHit.target);
    const receipt = [observed.advance.tick, observed.firstAttack.tick, observed.firstAttack.id,
     observed.firstHit.tick, observed.firstHit.id, observed.firstHit.target, live.map];
    const summary = {label: 'measured-restart', edition, arm: letter, copy: base.archive, receipt,
     entry: {title, armed, live}, observed, memory};
    console.log(JSON.stringify(summary));
    return summary;
   });
   if (receiptA) assert.deepEqual(sample.receipt, receiptA, 'The first allied shot/hit fixed steps must match');
   else receiptA = sample.receipt;
  }
 } finally {
  assert.equal(path.dirname(await fs.realpath(scratch)), local);
  assert.match(path.basename(scratch), /^v15-cold-resume-[a-zA-Z0-9]+$/);
  await fs.rm(scratch, {recursive: true, force: true, maxRetries: 3, retryDelay: 300});
 }

 async function usingPage<T>(letter: 'A' | 'B', profile: string, work: (page: Page) => Promise<T>): Promise<T> {
  const selectedRoot = roots[letter];
  const server = editionIsCompact ? await startQaReleaseServer(selectedRoot, clockedPort)
   : await startOriginal(selectedRoot, roots.A, clockedPort);
  const pids = new Set<number>();
  const errors: string[] = [];
  let context: BrowserContext | undefined;
  try {
   context = await chromium.launchPersistentContext(profile, {channel: 'chrome', viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
    args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
   const page = context.pages()[0] ?? await context.newPage();
   page.on('pageerror', error => errors.push(String(error)));
   await page.addInitScript(() => {
    const g = window as any;
    g.__name = (value: unknown) => value;
    document.addEventListener('sc2-opening-finish', () => {g.coldTitleAt = performance.now();}, {once: true});
   });
   for (const pid of (await systemMemory(page)).pids) pids.add(pid);
   await page.goto(server.url, {waitUntil: 'domcontentloaded'});
   await action(page, 'menu-new').click({trial: true, timeout: 260_000});
   assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'), release[letter].appBuildId);
   const gpu = await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#battle')!.getContext('webgl2')!;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    return {renderer: String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)), worker: navigator.serviceWorker.controller?.scriptURL};
   });
   assert.doesNotMatch(gpu.renderer, /swiftshader|llvmpipe|software rasterizer/i);
   if (release[letter].packedWorker) assert.ok(gpu.worker?.endsWith('/' + release[letter].packedWorker));
   await bindRelease(page);
   const result = await work(page);
   assert.deepEqual(errors, []);
   return result;
  } finally {
   try {
    const page = context?.pages()[0];
    if (page) for (const pid of (await systemMemory(page).catch(() => null))?.pids ?? []) pids.add(pid);
    await context?.close();
    if (pids.size) await waitForExit([...pids]);
    console.log(JSON.stringify({label: 'chrome-exited', arm: letter, processes: [...pids]}));
   } finally {
    await server.close();
    console.log(JSON.stringify({label: 'server-exited', arm: letter, origin: server.url}));
   }
  }
 }
}

type Release = {appBuildId: string; release: string; manifest: string; runSchema: number; packedWorker?: string};
async function readRelease(root: string): Promise<Release> {
 return JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
}

async function startOriginal(root: string, sharedAssets: string, port: number) {
 const server = createGameServer({webRoot: root, assetRoot: sharedAssets, backendOptions: {config: {enabled: false}, maintenance: false}});
 await new Promise<void>((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', resolve);
 });
 return {url: 'http://127.0.0.1:' + port,
  close: () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))};
}

async function currentArchive(page: Page) {
 return page.evaluate(() => new Promise<string>((resolve, reject) => {
  const req = indexedDB.open('sc2-survivors-saves', 1);
  req.onupgradeneeded = () => req.transaction?.abort();
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
   const db = req.result;
   const tx = db.transaction('snapshots', 'readonly');
   const value = tx.objectStore('snapshots').get('current');
   tx.oncomplete = () => {db.close(); typeof value.result === 'string' ? resolve(value.result) : reject(Error('No persistent checkpoint'));};
   tx.onabort = tx.onerror = () => {db.close(); reject(tx.error);};
  };
 }));
}

async function waitReady(page: Page) {
 const terminal = await page.waitForFunction(() => {
  const s = (window as any).qaReady.state;
  return ['ready', 'error'].includes(s.phase) ? {...s} : false;
 }, null, {timeout, polling: 100});
 const state = await terminal.jsonValue();
 await terminal.dispose();
 assert.equal(state.phase, 'ready', JSON.stringify(state));
}

async function waitShop(page: Page) {
 await page.waitForFunction(() => {
  const {qaReady, qaWorld} = window as any;
  return !qaReady.state.kind && qaWorld.phase === 'reward';
 }, null, {timeout});
}

async function departShop(page: Page) {
 for (let i = 0; i < 8; i++) {
  const state = await page.evaluate(() => {
   const {qaReady, qaWorld} = window as any;
   return {phase: qaWorld.phase, gate: qaReady.state};
  });
  assert.notEqual(state.gate.phase, 'error', JSON.stringify(state.gate));
  if (state.phase === 'battle') return;
  const later = action(page, 'armed-node-later');
  const armed = action(page, 'armed-node');
  await (await later.isVisible() ? later : await armed.isVisible() ? armed : action(page, 'skip')).click();
  await page.waitForFunction(() => {
   const s = (window as any).qaReady.state;
   return !s.kind || s.phase === 'error';
  }, null, {timeout});
 }
 throw Error('Fixture could not advance from the shop via the normal controls');
}

async function readyState(page: Page) {
 return page.evaluate(() => {
  const g = window as any, view = g.qaView, r = g.__SC2_REPORT__();
  const world = g.qaWorld;
  return {at: performance.now(), map: view.mapTerrain === world.endlessField ? 'FlatTerrain' : view.mapTerrain?.definition?.source.sha256 ?? null,
   storedMaps: [...view.mapViews.keys()].map((t: any) => ({endless: t === world.endlessField, hash: t.definition?.source.sha256 ?? null})),
   optionalMaps: r.background.events.filter((row: any) => /:map:/.test(row.key)), backgroundBusy: r.background.busy,
   combatDetail: r.combatDetail, pending: r.assetsPending, errors: r.errors, cache: r.embeddedAssets};
 });
}

async function watch(page: Page, startingTick: number) {
 await page.evaluate(tick => {
  const g = window as any, {qaWorld: world, qaView: view, qaReady: ready} = g;
  const result: any = {title: g.coldTitleAt, maps: [], shopClicks: [], gates: [], longestOpeningCombatFrame: 0};
  const call = view.prepareCampaignAssets;
  view.prepareCampaignAssets = async function (...args: any[]) {
   const row: any = {start: performance.now(), kind: ready.state.kind, theme: args[0]?.theme,
    existing: [...this.mapViews.keys()].map((t: any) => t.definition?.source.sha256).filter(Boolean)};
   result.maps.push(row);
   try { return await call.apply(this, args); }
   catch (error) { row.error = String(error); throw error; }
   finally { row.end = performance.now(); }
  };
  let actors = new Set<number>();
  document.addEventListener('click', event => {
   if (!event.isTrusted || !(event.target instanceof Element)) return;
   const action = event.target.closest<HTMLElement>('[data-action]')?.dataset.action;
   if (action === 'save-continue') result.resume = event.timeStamp;
   if (action === 'flow-continue' && world.phase === 'menu') result.confirm = event.timeStamp;
   if (world.phase === 'reward' && ['skip', 'armed-node-later', 'armed-node'].includes(action ?? '')) {
    result.depart = event.timeStamp;
    result.shopClicks.push({action, at: event.timeStamp});
    actors = new Set(world.allies().map((unit: any) => unit.id));
   }
  }, {capture: true});
  const long = new PerformanceObserver(list => {
   for (const entry of list.getEntries()) {
    if (result.resume && entry.startTime >= result.resume && (!result.longestTask || entry.duration > result.longestTask.ms)) {
     result.longestTask = {at: entry.startTime, ms: entry.duration};
    }
   }
  });
  long.observe({type: 'longtask'});
  let previous = 0, gate = '';
  const eventReceipt = (event: any, at: number) => ({tick: Math.round(event.time * 60), at, id: event.hitSourceId ?? event.entityId,
   target: event.targetId ?? event.entityId, serial: event.serial, type: event.unitType});
  const frame = (now: number) => {
   const phase = ready.state.phase;
   if (result.resume && phase !== gate) { result.gates.push({phase, at: now, kind: ready.state.kind}); gate = phase; }
   if (result.confirm && !result.shop && world.phase === 'reward' && !ready.state.kind) result.shop = now;
   if (result.depart && world.phase === 'battle' && world.tick > tick) {
    result.advance ??= {at: now, tick: world.tick};
    const attack = world.visualEvents.find((e: any) => e.time > tick / 60 && e.kind === 'attack' && actors.has(e.entityId));
    const hit = world.visualEvents.find((e: any) => e.time > tick / 60 && e.kind === 'hit' && e.weaponHit && actors.has(e.hitSourceId));
    if (!result.firstAttack && attack) result.firstAttack = eventReceipt(attack, now);
    if (!result.firstHit && hit) result.firstHit = eventReceipt(hit, now);
    // A real full/medium effect registers a non-empty drawn model count after render.
    if (!result.firstSourceDraw && attack && view.sourceCombatEffects.sourceScene.visible) {
     const player = view.sourceCombatEffects.player;
     const drawn = [...player.modelCounts.entries()].filter(([, row]: [string, any]) => row.meshes || row.particles || row.ribbons || row.projections);
     if (drawn.length) result.firstSourceDraw = {at: now, tick: world.tick, models: drawn.map(([key]) => key)};
    }
    if (previous >= result.depart && now - result.advance.at <= 10_000) {
     result.longestOpeningCombatFrame = Math.max(result.longestOpeningCombatFrame, now - previous);
    }
    if (now - result.advance.at >= 10_000) { long.disconnect(); result.done = true; return; }
   }
   previous = now;
   requestAnimationFrame(frame);
  };
  g.coldResume = {result};
  requestAnimationFrame(frame);
 }, startingTick);
}
