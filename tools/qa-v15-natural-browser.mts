import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {chromium, type Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive';
import {action, bindRelease, reopenCheckpoint, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {startQaReleaseServer} from './qa-release-server.mjs';

const [directory, edition, expectedBuild, seedText = '7', mode = 'run'] = process.argv.slice(2);
const seed = Number(seedText);
assert.ok(directory && ['main', 'compact'].includes(edition) && /^[a-f0-9]{12,64}$/.test(expectedBuild) &&
 Number.isSafeInteger(seed) && seed > 0 && ['run', 'verify'].includes(mode),
 'Usage: qa-v15-natural-browser.mts <formal-directory> <main|compact> <expected-app-build> [seed] [verify]');
const root = path.resolve(directory);
const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
assert.ok(release.appBuildId.startsWith(expectedBuild) && typeof release.release === 'string');
assert.equal(release.runSchema, 32);
assert.equal(Boolean(release.packedWorker), edition === 'compact');
const entry = await fs.readFile(path.join(root, 'index.html'), 'utf8');
assert.ok(entry.includes(release.appBuildId) && entry.includes(release.manifest));

const execute = promisify(execFile);
const runInputTool = async (mode: string) => (await execute(process.execPath,
 ['--import', 'tsx', 'tools/qa-v15-natural-route.mts', mode, seedText], {maxBuffer: 4 * 1024 * 1024, windowsHide: true})).stdout;
const account = await runInputTool('account');
const {bundle} = readArchive(account);
assert.equal(bundle.run, null);
// The archive decoder uses null-prototype records. Playwright returns plain
// records from the page, so compare the complete gear data with matching prototypes.
const expectedGear = structuredClone(Object.values(bundle.equipment!.equipped.terran).map(id => bundle.equipment!.items[id!]));
assert.equal(expectedGear.length, 12);
const adapter = await runInputTool('adapter');
const accountHash = createHash('sha256').update(account).digest('hex');
if (mode === 'verify') {
 new Function(adapter);
 const line = JSON.stringify({edition, build: release.appBuildId, resource: release.release, seed, accountHash, slots: expectedGear.length});
 await new Promise<void>((resolve, reject) => process.stdout.write(line + '\n', error => error ? reject(error) : resolve()));
 process.exit(0);
}

async function continueReady(page: Page) {
 await page.waitForFunction(() => ['ready', 'error'].includes((window as any).qaReady.state.phase), null, {timeout: 510000});
 const readiness = await page.evaluate(() => (window as any).qaReady.state);
 assert.equal(readiness.phase, 'ready', JSON.stringify(readiness));
 await action(page, 'flow-continue').click();
 await page.waitForFunction(() => !(window as any).qaReady.state.kind);
}

const out = path.resolve('reports/local/v15-natural-browser-20261207', `${edition}-${seed}-${Date.now()}`);
const profile = path.join(out, 'isolated-chrome');
await fs.mkdir(out, {recursive: true});
const rows: Record<string, unknown>[] = [];
const record = async (row: Record<string, unknown>) => {
 rows.push(row);
 await fs.writeFile(path.join(out, 'campaign.json'), JSON.stringify({edition, release, seed, rows}, null, 2));
 console.log(JSON.stringify({label: row.label, phase: row.phase, stage: row.stage, tick: row.tick, time: row.time}));
};
const server = await startQaReleaseServer(root);
let browser: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
let page: Page | undefined;
const pids = new Set<number>();
let continuation: Parameters<typeof reopenCheckpoint>[0] | undefined;
try {
 const opened = performance.now();
 browser = await chromium.launchPersistentContext(profile, {channel: 'chrome',
  viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
  args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
 browser.setDefaultTimeout(90000);
 page = browser.pages()[0] ?? await browser.newPage();
 const errors: string[] = [];
 page.on('pageerror', error => errors.push(String(error)));
 await page.addInitScript(({testSeed, packed}) => {
  const globals = window as any;
  globals.__name = (value: unknown) => value;
  const next = crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues = array => {
   if (array instanceof Uint32Array && array.length === 1) {array[0] = testSeed; return array;}
   return next(array);
  };
  if (packed) {
   localStorage.setItem('sc2.combatDetail', 'low');
   localStorage.setItem('sc2.graphics.v1', JSON.stringify({version: 1, preset: 'low', tier: 'low', texture: 'low'}));
  }
 }, {testSeed: seed, packed: edition === 'compact'});
 await page.goto(server.url, {waitUntil: 'domcontentloaded'});
 await action(page, 'menu-new').click({trial: true, timeout: 260000});
 const titleMs = Math.round(performance.now() - opened);
 assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'), release.appBuildId);
 const gpu = await page.evaluate(() => {
  const gl = document.querySelector<HTMLCanvasElement>('#battle')!.getContext('webgl2')!;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer: String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)),
   worker: navigator.serviceWorker?.controller?.scriptURL ?? null};
 });
 assert.ok(gpu.renderer && !/swiftshader|llvmpipe|software rasterizer/i.test(gpu.renderer));
 if (release.packedWorker) assert.ok(gpu.worker?.endsWith('/' + release.packedWorker));
 await bindRelease(page);
 const system = async () => {
  const memory = await systemMemory(page!);
  for (const pid of memory.pids) pids.add(pid);
  assert.ok(memory.processes > 0);
  return memory;
 };
 await record({label: 'title', gpu, titleMs, origin: server.url, system: await system()});

 await action(page, 'settings').click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
 const chooser = page.waitForEvent('filechooser');
 await action(page, 'menu-load-file').click();
 await (await chooser).setFiles({name: 'mature-account.json', mimeType: 'application/json', buffer: Buffer.from(account)});
 await continueReady(page);
 const imported = await page.evaluate(text => {
  const g = window as any, w = g.qaWorld, a = w.starship.account;
  const gear = Object.values(a.equipped.terran).map(id => a.items[String(id)]);
  new Function(text)();
  g.qaNatural = g.qaInstallNatural(w, () => !document.hidden && !g.qaReady.state.kind && !g.qaView.assetsPending &&
   !g.qaView.modelErrors.length && (!w.specialStages.active || w.specialStages.active.phase !== 'loading' && g.qaView.specialMapReady));
  g.qaNaturalEnemies = g.qaObserveNaturalEnemies(w);
  g.qaNaturalTiming = g.qaInstallNaturalTiming(w, g.qaReady, g.qaView);
  return {phase: w.phase, hasRun: Boolean(a.run), gear};
 }, adapter);
 assert.equal(imported.phase, 'menu');
 assert.equal(imported.hasRun, false);
 assert.deepEqual(imported.gear, expectedGear);
 await record({label: 'account-imported', sha256: accountHash, gear: expectedGear});
 const readTiming = (stop = false) => page!.evaluate(finish => {
  const timing = (window as any).qaNaturalTiming;
  if (finish) timing.stop();
  return timing.report();
 }, stop);

 const departed = performance.now();
 await action(page, 'menu-new').click();
 await page.locator('[data-action=menu-race][data-race=terran]').click();
 await action(page, 'menu-race-next').click();
 await page.locator('[data-action=menu-difficulty][data-difficulty=easy]').click();
 await action(page, 'menu-difficulty-next').click();
 await action(page, 'menu-start').click();
 const tutorial = page.locator('[data-tutorial=skip]:visible');
 await tutorial.or(action(page, 'flow-continue')).first().waitFor({timeout: 510000});
 if (await tutorial.isVisible()) await tutorial.click();
 await continueReady(page);
 const started = await page.evaluate(() => {
  const w = (window as any).qaWorld;
  return {phase: w.phase, stage: w.stage, seed: w.runConfig.seed, contentPlan: w.runConfig.contentPlan?.seed,
   talents: Object.keys(w.runConfig.frozenTalents.levels).length};
 });
 assert.deepEqual(started, {phase: 'battle', stage: 1, seed, contentPlan: seed, talents: 0});
 await record({label: 'first-battle', ...started, readyMs: Math.round(performance.now() - departed), timing: await readTiming()});
 await page.evaluate(() => (window as any).qaNaturalTiming.setCapture(true));
 try {await page.screenshot({path: path.join(out, 'first-battle.png')});}
 finally {await page.evaluate(() => (window as any).qaNaturalTiming.setCapture(false));}

 const readBattle = () => page!.evaluate(() => {
  const g = window as any, w = g.qaWorld, r = g.__SC2_REPORT__(), v = g.qaView;
  g.qaNaturalEnemies.sample();
  const special = w.specialStages.active;
  return {...g.qaNatural.report(), readiness: g.qaReady.state, paused: w.paused,
   decision: w.requiresPlayerDecision, round: w.endless?.round ?? 0, endlessSeconds: w.endlessElapsed,
   pendingAssets: v.assetsPending,
   special: special ? {id: special.id, kind: special.kind, phase: special.phase, mapReady: v.specialMapReady,
    pendingAssets: v.assetsPending, modelErrors: v.modelErrors.length, visible: !document.hidden, error: v.specialLoadError} : null,
   shots: w.stats.shots, tracked: r.resourceMemory, graphics: r.graphics, errors: r.errors,
   models: {retained: v.retainedRequired.size, atlasBytes: v.animationAtlasBytes},
   gl: {...v.renderer.info.memory, programs: v.renderer.info.programs.length},
   audio: {pcmBytes: r.audio.pcmBytes, decoded: r.audio.decoded.length, decode: r.audio.decode}};
 });
 const enemyObservations = () => page!.evaluate(() => (window as any).qaNaturalEnemies.report());
 let last = '', changedAt = performance.now(), nextSample = 0, lastStage = 0, lastRound = 0;
 let endlessFrom: number | undefined;
 let lastSpecial = '';
 const specialRetries = new Set<string>();
 for (;;) {
  assert.deepEqual(errors, []);
  const current = await readBattle();
  const special = current.special;
  const specialKey = special ? special.id + '/' + special.phase : '';
  if (specialKey !== lastSpecial) {
   await record({label: 'special-state', stage: current.stage, tick: current.tick, time: current.time, special});
   lastSpecial = specialKey;
  }
  if (special?.error && !specialRetries.has(special.id)) {
   specialRetries.add(special.id);
   await record({label: 'special-retry', stage: current.stage, tick: current.tick, special});
   await action(page, 'special-retry').click({timeout: 10000});
   continue;
  }
  if (!(special?.phase === 'loading' && current.pendingAssets)) assert.deepEqual(current.errors, []);
  assert.notEqual(current.readiness.phase, 'error', JSON.stringify(current.readiness));
  const signature = [current.phase, current.tick, current.readiness.phase, current.readiness.label,
   current.decision, specialKey, current.pendingAssets].join('/');
  if (signature !== last) {last = signature; changedAt = performance.now();}
  assert.ok(performance.now() - changedAt < 510000, 'No progress: ' + last);
  if (current.phase === 'won' && endlessFrom === undefined) {
   assert.equal(current.stage, 18);
   assert.equal(current.bossKilled, true);
   assert.equal(current.hiveHP, 0);
   assert.deepEqual(current.stages.map((s: {stage: number}) => s.stage), Array.from({length: current.stage}, (_, i) => i + 1));
   await record({label: 'campaign-won', ...current, timing: await readTiming(), enemyObservations: await enemyObservations(), system: await system()});
   await page.screenshot({path: path.join(out, 'campaign-won.png')});
   endlessFrom = performance.now();
   await action(page, 'endless').click();
   continue;
  }
  if (current.phase === 'lost' || current.phase === 'finished') {
   await record({label: 'terminal', ...current, timing: await readTiming(true), enemyObservations: await enemyObservations(), system: await system()});
   await page.screenshot({path: path.join(out, 'terminal.png')});
   break;
  }
  if (current.phase === 'endless-ready' && !current.readiness.kind) {
   await action(page, 'endless-prepare').click();
   await continueReady(page);
  }
  if (current.phase === 'battle' && current.round !== lastRound) {
   if (lastRound === 0) {
    await record({label: 'endless-first', ...current, entryMs: Math.round(performance.now() - endlessFrom!), system: await system()});
   } else await record({label: 'endless-round', ...current, system: await system()});
   lastRound = current.round;
  }
  if (current.phase === 'battle' && current.round && current.endlessSeconds >= 300) {
   await record({label: 'endless-300', ...current, timing: await readTiming(true), enemyObservations: await enemyObservations(), system: await system()});
   await page.screenshot({path: path.join(out, 'endless-300.png')});
   const back = action(page, 'restart');
   if (!await back.isVisible()) await action(page, 'pause').click();
   await back.click();
   await action(page, 'menu-new').waitFor();
   await action(page, 'starship').click();
   await page.locator('[aria-label="旗舰配装"][aria-modal=true]').waitFor();
   const fleetOpened = performance.now();
   for (const seconds of [5, 30]) {
    await page.waitForTimeout(Math.max(0, seconds * 1000 - (performance.now() - fleetOpened)));
    await record({label: 'fleet-' + seconds, ...await readBattle(), system: await system()});
   }
   await page.locator('#native-starship [data-act=close]:visible').first().click();
   await action(page, 'menu-new').waitFor();
   await record({label: 'final-title', ...await readBattle(), system: await system()});
   continuation = {root, out, edition, release, profile, source: server.url,
    renderer: gpu.renderer, seed, pids: [...pids], long: current};
   break;
  }
  if (current.stage !== lastStage || current.time >= nextSample) {
   const observations = await enemyObservations();
   await record({label: 'stage-sample', ...current, timing: await readTiming(), enemyWindow: observations.at(-1),
    previousEnemyWindow: current.stage !== lastStage ? observations.at(-2) : undefined, system: await system()});
   lastStage = current.stage;
   nextSample = (Math.floor(current.time / 60) + 1) * 60;
  }
  if (special?.phase === 'loot' && !current.readiness.kind && !current.pendingAssets && special.visible && special.mapReady) {
   const reward = action(page, 'special-claim');
   if (special.kind === 'crossing' && current.time >= 600 && await reward.isVisible()) await reward.click();
   await action(page, 'special-return').click();
   continue;
  }
  const choice = await page.evaluate(() => (window as any).qaNatural.poll());
  if (choice === 'skip') await action(page, 'skip').click();
  if (!current.readiness.kind && !current.pendingAssets && !special && current.phase === 'battle' && current.paused && !current.decision) {
   const resume = page.locator('.pause-actions [data-action=pause]:visible').first();
   if (await resume.isVisible()) await resume.click();
  }
  await page.waitForTimeout(400);
 }
} catch (error) {
 await record({label: 'failure', error: String(error)});
 throw error;
} finally {
 try {
  if (page && !pids.size) for (const pid of (await systemMemory(page).catch(() => null))?.pids ?? []) pids.add(pid);
  await browser?.close();
 } finally {await server.close();}
 if (pids.size) {await waitForExit([...pids]); await record({label: 'chrome-exited', checkedPids: [...pids]});}
}
if (continuation) await reopenCheckpoint(continuation);
