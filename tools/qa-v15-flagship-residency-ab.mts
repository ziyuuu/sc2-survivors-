import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium, type Page} from '@playwright/test';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';
import {World} from '../src/simulation/world';
import {action, bindRelease, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {armFlagshipResume, bindFlagshipStore, flagshipAudioInputs} from './qa-v15-flagship-residency-probe.mjs';
import {startQaReleaseServer} from './qa-release-server.mjs';

const [releaseRoot, order] = process.argv.slice(2);
assert.ok(releaseRoot && ['AB', 'BA'].includes(order) && process.argv.length === 4,
 'Usage: qa-v15-flagship-residency-ab.mts <frozen original web> <AB|BA>');
assert.equal(process.env.SC2_V15_FLAGSHIP_DEVICE_HANDOFF, '1', 'Run only in the exclusive device slot');
const root = await fs.realpath(releaseRoot);
const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
assert.equal(release.appBuildId, '3dc90c9100d6193e1a2bce92d161ec2e882c9d1c6a5603b9441685842a220aa0');
assert.equal(release.release, '2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8');
assert.equal(release.runSchema, 32);
assert.ok(!release.packedWorker);
const entry = await fs.readFile(path.join(root, 'index.html'), 'utf8');
assert.ok(entry.includes(release.appBuildId) && entry.includes(release.manifest));
const sha = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
const formalDriver = await fs.readFile(new URL('./qa-v15-formal-baseline.mts', import.meta.url), 'utf8');
const from = formalDriver.indexOf('const fixtureIdentity:'), end = formalDriver.indexOf('async function archive(kind:');
assert.ok(from >= 0 && end > from);
const saved = new Function('assert', 'RunSession', 'campaignTerrain', 'chooseCampaignMap', 'writeArchive', 'World',
 'applyPsionic', 'sha', stripTypeScriptTypes(formalDriver.slice(from, end)) + '\nreturn rebuildFixture("heavy");')
 (assert, RunSession, campaignTerrain, chooseCampaignMap, writeArchive, World, applyPsionic, sha) as Buffer;
const fixture = sha(saved);
assert.equal(fixture, 'ba9e3c121e63201c79c76f11936494546bc65deb8a3d6ceb7e0dd2c9d759e055');
const input = readArchive(saved.toString()).bundle.run!;
const pause = (page: Page) => page.locator('.pause-actions [data-action=pause]:visible').first();
const fleet = (page: Page) => page.locator('#native-starship[data-context=menu]:visible');
const out = await fs.mkdtemp(path.join(await fs.realpath('reports/local'), 'v15-flagship-wav-'));
const server = await startQaReleaseServer(root, 0);
console.log(JSON.stringify({out, order, source: server.url, app: release.appBuildId, fixture}));

async function load(page: Page) {
 await action(page, 'settings').click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
 const file = page.waitForEvent('filechooser');
 await action(page, 'menu-load-file').click();
 await (await file).setFiles({name: 'qa-stage12.json', mimeType: 'application/json', buffer: saved});
 await page.waitForFunction(() => ['ready', 'error'].includes(window.qaReady.state.phase), null, {timeout: 510000, polling: 100});
 const ready = await page.evaluate(() => window.qaReady.state);
 assert.equal(ready.phase, 'ready', JSON.stringify(ready));
 await action(page, 'flow-continue').click();
 await pause(page).waitFor();
 assert.equal(await page.evaluate(() => window.qaWorld.tick), input.state.tick);
}

const stateAndResources = (page: Page) => page.evaluate(() => {
 const {qaWorld: world, qaReady: readiness, qaFlagshipStore: store, qaView: view} = window;
 const r = window.__SC2_REPORT__();
 return {at: performance.now(), phase: world.phase, paused: world.paused, runId: world.runId, tick: world.tick, shots: world.stats.shots,
  state: JSON.stringify([...world.entities.values()].map(u => [u.id, u.unitType, u.hp, u.x, u.z])),
  assets: store.memoryReport(), transfer: {...store.metrics}, tracked: r.resourceMemory, atlas: view.animationAtlasBytes,
  models: view.gpu.size, textures: view.renderer.info.memory.textures, decoded: r.audio.decoded.length, pcm: r.audio.pcmBytes,
  audio: r.audio.decode, audioClock: readiness.audio.context?.currentTime, audioState: r.audio.contextState,
  soundErrors: r.audio.errors, errors: r.errors};
});

function summarizeFrames(values: number[], first: number) {
 const windows = [[0, 2000], [0, 8000]];
 return windows.map(([start, end]) => {
  const intervals = values.slice(1).map((at, i) => ({end: at - first, gap: at - values[i]}))
   .filter(row => row.end > start && row.end <= end).map(row => row.gap).sort((a, b) => a - b);
  assert.ok(intervals.length > 0);
  return {start, end, intervals: intervals.length, p95: intervals[Math.ceil(intervals.length * .95) - 1],
   p99: intervals[Math.ceil(intervals.length * .99) - 1], worst: intervals.at(-1), over50: intervals.filter(gap => gap > 50).length};
 });
}

async function run(arm: string) {
 const context = await chromium.launchPersistentContext(path.join(out, arm + '-profile'), {
  channel: 'chrome', headless: false, viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
  ignoreDefaultArgs: ['--mute-audio'], args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling',
   '--disable-renderer-backgrounding', '--window-size=1450,950'],
 });
 const page = context.pages()[0] ?? await context.newPage();
 const pids = new Set<number>(), problems: string[] = [], rows: Record<string, unknown>[] = [];
 let failure: unknown;
 page.setDefaultTimeout(90000);
 page.on('pageerror', error => problems.push(String(error)));
 const memory = async () => {
  const result = await systemMemory(page);
  for (const pid of result.pids) pids.add(pid);
  assert.ok(result.processes === result.expectedProcesses && result.processes >= 3);
  return result;
 };
 const sample = async (label: string, anchor?: number) => {
  const info = await stateAndResources(page), system = await memory();
  assert.deepEqual(info.errors, []);
  const row = {label, ...info, state: sha(info.state), system, elapsed: anchor === undefined ? null : performance.now() - anchor};
  rows.push(row);
  console.log(JSON.stringify({arm, label, tick: info.tick, privateBytes: system.privateBytes, encoded: info.assets.residentBlobBytes, pcm: info.pcm}));
  return row;
 };
 try {
  await page.addInitScript({content: 'globalThis.__name=(value)=>value;'});
  await page.goto(server.url, {waitUntil: 'domcontentloaded'});
  await action(page, 'menu-new').click({trial: true, timeout: 260000});
  await memory();
  await bindRelease(page);
  await bindFlagshipStore(page);
  const environment = await page.evaluate(() => {
   const gl = window.qaView.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
   return {renderer: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
    visible: document.visibilityState, width: window.qaView.canvas.width, height: window.qaView.canvas.height, ua: navigator.userAgent};
  });
  assert.match(environment.renderer, /AMD|Radeon/i);
  assert.equal(environment.visible, 'visible');
  rows.push({label: 'environment', ...environment});
  await load(page);
  const stop = input.state.tick + 720;
  await page.evaluate(stop => {
   const world = window.qaWorld, original = world.step;
   world.step = function(...args) {
    const result = original.apply(this, args);
    if (this.tick === stop) {this.step = original; this.paused = true; this.changed();}
    return result;
   };
  }, stop);
  await pause(page).click();
  await page.waitForFunction(stop => window.qaWorld.tick === stop && window.qaWorld.paused, stop, {timeout: 120000, polling: 80});
  const before = await sample('before-return');
  await action(page, 'restart').click();
  await action(page, 'starship').click();
  await fleet(page).waitFor();
  const opened = performance.now();
  await page.waitForFunction(() => {
   const r = window.qaReady, v = window.qaView;
   return !r.state.kind && !r.audio.decodedJobs.size && !v.entryPreparation && !v.backgroundBusy &&
    !v.assetsPending && !v.streamingLoads.size && !window.qaFlagshipStore.prefetching.size;
  }, null, {timeout: 30000, polling: 100});
  await sample('fleet-before-action', opened);
  const intervention = await flagshipAudioInputs(page, arm === 'B');
  rows.push({label: 'intervention', eligible: intervention, intervention});
  console.log(JSON.stringify({arm, label: 'candidate-eligibility', ...intervention}));
  assert.ok(!intervention.skipped && intervention.bytes > 0, JSON.stringify(intervention));
  for (const seconds of [5, 15, 30]) {
   await delay(Math.max(0, seconds * 1000 - (performance.now() - opened)));
   await sample('fleet-' + seconds, opened);
  }
  await page.locator('#native-starship [data-act=close]:visible').first().click();
  await fleet(page).waitFor({state: 'hidden'});
  await armFlagshipResume(page, true);
  await action(page, 'save-continue').click();
  await pause(page).waitFor();
  await page.waitForFunction(() => window.qaFlagshipResume.row.firstPausedDrawAt !== null, null, {timeout: 15000, polling: 50});
  const resumed = await sample('same-page-paused');
  assert.deepEqual([resumed.tick, resumed.runId, resumed.shots, resumed.state], [before.tick, before.runId, before.shots, before.state]);
  await pause(page).click();
  await page.waitForFunction(() => {
   const row = window.qaFlagshipResume.row;
   return row.firstAdvancingDrawAt !== null && performance.now() >= row.firstAdvancingDrawAt + 8200 && row.firstShotAt !== null;
  }, null, {timeout: 45000, polling: 80});
  const witness = await page.evaluate(() => window.qaFlagshipResume.finish());
  assert.ok(witness.ticks.length === 1);
  const [{png, camera, state, tick}] = witness.ticks;
  const image = Buffer.from(png.split(',')[1], 'base64');
  await fs.writeFile(path.join(out, arm + '-paused.png'), image);
  const {continueAt, unpauseAt, firstPausedDrawAt, firstAdvancingDrawAt, firstShotAt, firstAudio,
   contextBefore, contextAfter, frames} = witness;
  assert.ok([continueAt, unpauseAt, firstPausedDrawAt, firstAdvancingDrawAt, firstShotAt].every(Number.isFinite));
  const evidence = {label: 'resume', tick, pixels: sha(image), camera: sha(JSON.stringify(camera)), state: sha(state),
   firstPausedDrawMs: firstPausedDrawAt - continueAt, firstAdvancingDrawMs: firstAdvancingDrawAt - unpauseAt,
   firstShotMs: firstShotAt - unpauseAt,
   firstSoundMs: firstAudio && firstAudio.audioTime > contextBefore ? firstAudio.at - unpauseAt : null,
   firstAudio, audioClockAdvance: contextAfter - contextBefore, frames: summarizeFrames(frames, firstAdvancingDrawAt)};
  rows.push(evidence);
  console.log(JSON.stringify({arm, ...evidence}));
  await sample('same-page-live');
  assert.deepEqual(problems, []);
 } catch(error) {failure = error;}
 finally {
  if (!pids.size) await memory().catch(() => {});
  await context.close();
  if (pids.size) await waitForExit([...pids]);
  await fs.writeFile(path.join(out, arm + '.json'), JSON.stringify({arm, rows, pids: [...pids], problems,
   failure: failure && String(failure)}, null, 2) + '\n', {flag: 'wx'});
 }
 if (failure) throw failure;
 return rows;
}

try {
 const rows: Record<string, Record<string, unknown>[]> = {};
 for (const arm of order) rows[arm] = await run(arm);
 await fs.writeFile(path.join(out, 'paired.json'), JSON.stringify({order, fixture, app: release.appBuildId,
  source: server.url, ...rows}, null, 2), {flag: 'wx'});
} finally {
 await server.close();
}
