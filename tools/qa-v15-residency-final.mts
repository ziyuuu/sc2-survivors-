import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {chromium, type Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive';
import {startQaReleaseServer} from './qa-release-server.mjs';

const buildId = '2f3f5819d403814759086fd82072f175e0e6ad781573a6090f9dbac0a9fb3f19';
const execute = promisify(execFile);
export const action = (page: Page, name: string) => page.locator(`[data-action="${name}"]:visible:enabled`).first();
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const now = () => performance.now();
const wscript = (script: string) => execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {windowsHide: true});

async function runCampaign(root: string, edition: string, out: string) {
 // The established formal campaign runs unchanged in its own process.
 const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('SC2_V15_')));
 env.SC2_V15_QA_OUTPUT = out;
 await new Promise<void>((resolve, reject) => {
  const child = spawn(process.execPath, ['--import', 'tsx', 'tools/qa-v15-formal-baseline.mts', root, edition, 'residency-campaign'], {env, stdio: 'inherit'});
  child.once('error', reject);
  child.once('exit', (code, signal) => code === 0 ? resolve() : reject(Error(`Formal campaign exited with ${code ?? signal}`)));
 });
}

export async function waitForExit(pids: number[]) {
 assert.ok(pids.length && pids.every(Number.isSafeInteger));
 const script = '@(Get-Process -Id ' + pids.join(',') + ' -ErrorAction SilentlyContinue).Count; exit 0';
 for (let i = 0; i < 20; i++) {
  if (Number((await wscript(script)).stdout.trim()) === 0) return;
  await delay(300);
 }
 throw Error('The previous isolated Chrome process group is still present: ' + pids.join(','));
}

export async function bindRelease(page: Page) {
 const cdp = await page.context().newCDPSession(page);
 const objects = 'v15-restart-bind';
 const props = (objectId: string) => cdp.send('Runtime.getProperties', {objectId, ownProperties: true});
 try {
  const fn = (await cdp.send('Runtime.evaluate', {expression: 'window.__SC2_REPORT__', objectGroup: objects})).result.objectId;
  assert.ok(fn);
  const list = (await props(fn)).internalProperties?.find(row => row.name === '[[Scopes]]')?.value?.objectId;
  assert.ok(list);
  const code = await page.evaluate(() => (window as any).__SC2_REPORT__.toString());
  const names = new Map([['qaWorld', code.match(/,phase:([\w$]+)\.phase,/)?.[1]],
   ['qaView', code.match(/\.\.\.([\w$]+)\.report\(\)/)?.[1]], ['qaReady', code.match(/readiness:([\w$]+)\.state/)?.[1]]]);
  for (const scope of (await props(list)).result) {
   if (!scope.value?.objectId || scope.value.description === 'Global') continue;
   const fields = (await props(scope.value.objectId)).result;
   for (const [key, name] of names) {
    const id = fields.find(row => row.name === name)?.value?.objectId;
    if (!id) continue;
    const assigned = await cdp.send('Runtime.callFunctionOn', {objectId: id, arguments: [{value: key}],
     functionDeclaration: 'function(key){window[key]=this}'});
    assert.ok(!assigned.exceptionDetails, key);
    names.delete(key);
   }
   if (!names.size) break;
  }
  assert.equal(names.size, 0, [...names.keys()].join(', '));
 } finally {await cdp.send('Runtime.releaseObjectGroup', {objectGroup: objects}); await cdp.detach();}
}

export async function systemMemory(page: Page) {
 const browser = page.context().browser();
 assert.ok(browser);
 const cdp = await browser.newBrowserCDPSession();
 try {
  const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
  const roles = new Map(processInfo.map(row => [row.id, row.type]));
  const script = '$rows=@(Get-Process -Id ' + [...roles.keys()].join(',') + ' -ErrorAction SilentlyContinue | ' +
   'Select-Object Id,WorkingSet64,PrivateMemorySize64); ConvertTo-Json -InputObject $rows -Compress; exit 0';
  const rows: {Id: number; WorkingSet64: number; PrivateMemorySize64: number}[] = JSON.parse((await wscript(script)).stdout);
  const byType: Record<string, {count: number; privateBytes: number; workingSet: number}> = {};
  for (const row of rows) {
   const item = byType[roles.get(row.Id) ?? 'unknown'] ??= {count: 0, privateBytes: 0, workingSet: 0};
   item.count++; item.privateBytes += row.PrivateMemorySize64; item.workingSet += row.WorkingSet64;
  }
  return {expectedProcesses: roles.size, processes: rows.length, pids: [...roles.keys()], byType,
   privateBytes: rows.reduce((n, r) => n + r.PrivateMemorySize64, 0), workingSet: rows.reduce((n, r) => n + r.WorkingSet64, 0)};
 } finally {await cdp.detach();}
}

async function readCurrent(page: Page) {
 return await page.evaluate(() => new Promise<string>((resolve, reject) => {
  const request = indexedDB.open('sc2-survivors-saves');
  request.onupgradeneeded = () => request.transaction?.abort();
  request.onerror = () => reject(request.error);
  request.onsuccess = () => {
   const db = request.result;
   const tx = db.transaction('snapshots', 'readonly');
   const slot = tx.objectStore('snapshots').get('current');
   tx.oncomplete = () => {db.close(); typeof slot.result === 'string' ? resolve(slot.result) : reject(Error('No current checkpoint'));};
   tx.onabort = tx.onerror = () => {db.close(); reject(tx.error);};
  };
 }));
}

type Release = {appBuildId: string; packedWorker?: string};
type LiveCheckpoint = {phase: string; stage: number; round: number; tick: number; time: number; endlessSeconds: number};

async function restore(root: string, edition: string, out: string, release: Release) {
 const campaign = JSON.parse(await fs.readFile(path.join(out, edition + '-residency-campaign.json'), 'utf8'));
 assert.equal(campaign.release.appBuildId, buildId);
 const final = campaign.summaries.findLast((row: any) => row.label === 'final-title');
 const long = campaign.summaries.findLast((row: any) => row.label === 'campaign-end');
 const title = campaign.summaries.find((row: any) => row.label === 'residency-campaign-title');
 assert.ok(title?.browserPid && final?.system?.pids?.length && long);
 const profiles = (await fs.readdir(out, {withFileTypes: true})).filter(d => d.isDirectory() && new RegExp(`^${edition}-residency-campaign-\\d+$`).test(d.name));
 assert.equal(profiles.length, 1, 'Expected exactly one isolated campaign Chrome profile');
 const pids: number[] = [...new Set<number>([title.browserPid,
  ...campaign.summaries.flatMap((row: any) => row.system?.pids ?? [])])];
 await reopenCheckpoint({root, out, edition, release, profile: path.join(out, profiles[0].name),
  source: title.source, renderer: title.gpu?.renderer, seed: 529, pids, long});
}

export async function reopenCheckpoint({root, assetRoot, out, edition, release, profile, source, renderer, seed, pids, long}: {
 root: string; assetRoot?: string; out: string; edition: string; release: Release; profile: string; source: string;
 renderer: string; seed: number; pids: number[]; long: LiveCheckpoint;
}) {
 const appBuild = release.appBuildId;
 const resultName = edition + '-restart';
 const firstResult = path.join(out, resultName + '.json');
 const resultPath = await fs.stat(firstResult).then(
  () => path.join(out, resultName + '-retry-' + Date.now() + '.json'), () => firstResult);
 const rows: Record<string, unknown>[] = [];
 const record = async (row: Record<string, unknown>) => {
  rows.push(row); await fs.writeFile(resultPath, JSON.stringify({edition, buildId: appBuild, rows}, null, 2));
  console.log(JSON.stringify({label: row.label, tick: row.tick, stage: row.stage, round: row.round, phase: row.phase, ms: row.ms}));
 };
 assert.ok(renderer && !/swiftshader|llvmpipe|software rasterizer/i.test(renderer));
 await waitForExit(pids);
 const origin = new URL(source);
 assert.equal(origin.hostname, '127.0.0.1');
 assert.ok(origin.port);
 await record({label: 'previous-chrome-exited', checkedPids: pids, origin: origin.origin,
  campaignReached300: long.endlessSeconds >= 300, lastLive: {phase: long.phase, stage: long.stage, round: long.round, tick: long.tick, time: long.time}});
 if (long.phase === 'lost' || long.phase === 'finished') {
  await record({label: 'real-campaign-terminal', phase: long.phase, stage: long.stage, round: long.round, tick: long.tick});
  return;
 }

 const server = await startQaReleaseServer(root, Number(origin.port),assetRoot);
 assert.equal(new URL(server.url).origin, origin.origin);
 let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
 const newPids = new Set<number>();
 try {
  const started = now();
  context = await chromium.launchPersistentContext(profile, {channel: 'chrome', viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
   args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
  context.setDefaultTimeout(90000);
  const page = context.pages()[0] ?? await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.addInitScript({content: 'globalThis.__name=(value)=>value;'});
  await page.goto(server.url, {waitUntil: 'domcontentloaded'});
  await action(page, 'menu-new').click({trial: true, timeout: 260000});
  const titleMs = now() - started;
  assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'), appBuild);
  const gpu = await page.evaluate(() => {
   const gl = document.querySelector<HTMLCanvasElement>('#battle')!.getContext('webgl2')!;
   const ext = gl.getExtension('WEBGL_debug_renderer_info');
   return {name: String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)), worker: navigator.serviceWorker?.controller?.scriptURL ?? null};
  });
  assert.equal(gpu.name, renderer);
  if (release.packedWorker) assert.ok(gpu.worker?.endsWith('/' + release.packedWorker));
  await bindRelease(page);
  const counters = await context.newCDPSession(page);
  const sample = async (label: string, extra = {}) => {
   const live = await page.evaluate(() => {
    const g = window as any, w = g.qaWorld, view = g.qaView, r = g.__SC2_REPORT__();
    const backing = new Map<object, number>();
    for (const batch of view.gpu.values()) batch.retainedResources(backing);
    return {phase: w.phase, stage: w.stage, round: w.endless?.round ?? 0, tick: w.tick, time: w.time,
     shots: w.stats.shots, units: w.entities.size, paused: w.paused, pending: view.assetsPending,
     tracked: r.resourceMemory, embedded: r.embeddedAssets, background: r.background, graphics: r.graphics,
     gl: {...view.renderer.info.memory, programs: view.renderer.info.programs.length},
     models: {unitBatches: view.gpu.size, atlasBytes: view.animationAtlasBytes,
      unitBackingEstimate: [...backing.values()].reduce((total, bytes) => total + bytes, 0),
      detachedCommon: [...view.commonWarmed].filter((m: any) => {
      let root = m; while (root.parent) root = root.parent; return root !== view.scene;
     }).length, retained: view.retainedRequired.size, requiredKeys: [...view.retainedRequired].sort()},
     audio: {pcmBytes: r.audio.pcmBytes, peakPcmBytes: r.audio.peakPcmBytes, decoded: r.audio.decoded.length,
      decode: r.audio.decode, errors: r.audio.errors, contextState: r.audio.contextState}, save: r.save, errors: r.errors};
   });
   assert.deepEqual(live.errors, []);
   if (edition === 'compact') assert.equal(live.graphics?.texture, 'low');
   const system = await systemMemory(page);
   for (const pid of system.pids) newPids.add(pid);
   assert.ok(system.processes > 0);
   await record({label, ...live, ...extra, heap: await counters.send('Runtime.getHeapUsage'), system});
  };
  try {
   await sample('restarted-title', {ms: Math.round(titleMs), gpu});
   const raw = await readCurrent(page);
   const saved = readArchive(raw).bundle.run;
   assert.ok(saved?.state.endless && saved.config.seed === seed, 'Durable save did not contain the long Endless run');
   const state = saved.state;
   const expected = {phase: state.phase, stage: state.stage, tick: state.tick, round: state.endless?.round ?? 0, time: state.time,
    runId: state.runId, shots: state.stats.shots,
    units: [...state.entities.values()].sort((a, b) => a.id - b.id).map(u => [u.id, u.unitType, u.hp, u.x, u.z])};
  await record({label: 'durable-checkpoint', phase: state.phase, stage: state.stage, tick: state.tick, time: state.time,
    round: state.endless?.round, archiveSha256: digest(raw), stateHash: digest(JSON.stringify(expected)), ticksBehindLive: long.tick - state.tick});
   const resumeAt = now();
   await action(page, 'save-continue').click();
   const entry = await page.waitForFunction(() => {
    const g = window as any, phase = g.qaReady.state.phase;
    return ['ready', 'error'].includes(phase) ? phase : !g.qaReady.state.kind && g.qaWorld.phase !== 'menu' ? 'restored' : false;
   }, null, {timeout: 510000, polling: 100});
   const readiness = await entry.jsonValue(); await entry.dispose();
   assert.notEqual(readiness, 'error', JSON.stringify(await page.evaluate(() => (window as any).qaReady.state)));
   if (readiness === 'ready') await action(page, 'flow-continue').click();
   await page.waitForFunction(() => !(window as any).qaReady.state.kind && (window as any).qaWorld.phase !== 'menu');
   const restored = await page.evaluate(() => {
    const w = (window as any).qaWorld;
    return {phase: w.phase, stage: w.stage, tick: w.tick, round: w.endless?.round ?? 0, time: w.time, runId: w.runId, shots: w.stats.shots,
     units: [...w.entities.values()].sort((a: any, b: any) => a.id - b.id).map((u: any) => [u.id, u.unitType, u.hp, u.x, u.z])};
   });
   assert.deepEqual(restored, expected);
   await sample('durable-checkpoint-restored', {ms: Math.round(now() - resumeAt), stateHash: digest(JSON.stringify(restored))});
   for (let i = 0; i < 10; i++) {
    const current = await page.evaluate(() => ({phase: (window as any).qaWorld.phase, loading: (window as any).qaReady.state.phase}));
    assert.notEqual(current.loading, 'error');
    if (current.phase === 'battle') break;
    const node = action(page, 'armed-node');
    const later = action(page, 'armed-node-later');
    const next = action(page, 'skip');
    const button = await node.isVisible() ? node : await later.isVisible() ? later : next;
    await button.click();
    // Reinforcement commits itself on ready. The transient confirmation can
    // disappear before Playwright sends a click, even when the next wave starts.
    await page.waitForFunction(() => {
     const s = (window as any).qaReady.state;
     return !s.kind || s.phase === 'error';
    }, null, {timeout: 510000});
   }
   const pause = page.locator('.pause-actions [data-action=pause]:visible').first();
   if (await pause.isVisible()) await pause.click();
   await page.waitForFunction(tick => {
    const w = (window as any).qaWorld;
    return w.phase === 'battle' && w.tick >= tick + 60;
   }, expected.tick, {timeout: 30000});
   await sample('restarted-live', {ms: Math.round(now() - resumeAt)});
   assert.deepEqual(errors, []);
  } finally {await counters.detach();}
 } catch (error) {
  const page = context?.pages()[0];
  if (page && !newPids.size) {
   const system = await systemMemory(page).catch(() => null);
   for (const pid of system?.pids ?? []) newPids.add(pid);
  }
  await record({label: 'restart-error', error: String(error)});
  throw error;
 } finally {
  try {await context?.close();} finally {await server.close();}
  const checkedPids = [...newPids];
  if (checkedPids.length) {await waitForExit(checkedPids); await record({label: 'restarted-chrome-exited', checkedPids});}
 }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
 const [dir, edition, mode = 'run'] = process.argv.slice(2);
 assert.ok(dir && ['main', 'compact'].includes(edition) && ['run', 'resume', 'verify'].includes(mode),
  'Usage: qa-v15-residency-final.mts <formal-directory> <main|compact> [resume|verify]');
 const root = path.resolve(dir);
 const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
 assert.equal(release.appBuildId, buildId);
 assert.equal(release.runSchema, 32);
 assert.equal(Boolean(release.packedWorker), edition === 'compact');
 if (mode === 'verify') console.log(JSON.stringify({edition, root, buildId, resource: release.release}));
 else {
  const out = path.resolve('reports/local/v15-final-residency-20261207', edition);
  if (mode === 'run') {
   await fs.mkdir(path.dirname(out), {recursive: true});
   await fs.mkdir(out);
   await runCampaign(root, edition, out);
  }
  await restore(root, edition, out, release);
 }
}
