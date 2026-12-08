import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {createConnection} from 'node:net';
import path from 'node:path';
import {parseArgs,promisify} from 'node:util';
import {chromium, type Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive';
import {action, bindRelease, reopenCheckpoint, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {startQaReleaseServer} from './qa-release-server.mjs';
import {gpuProcessMemory, installStage17Runtime} from './qa-v15-stage17-runtime.mts';
import {createCampaignStage15} from './qa-v15-campaign-stage15.mts';

const {positionals,values}=parseArgs({allowPositionals:true,options:{'asset-root':{type:'string'}}});
const [directory, edition, expectedBuild, seedText = '7', mode = 'run', priorName] = positionals;
const seed = Number(seedText);
assert.ok(directory && ['main', 'compact'].includes(edition) && /^[a-f0-9]{12,64}$/.test(expectedBuild) &&
 positionals.length<=6 && Number.isSafeInteger(seed) && seed > 0 &&
 ['run', 'verify', 'stage17', 'stage17-reopen', 'stage15-control', 'campaign-stage15'].includes(mode),
 'Usage: qa-v15-natural-browser.mts <formal-directory> <main|compact> <expected-app-build> [seed] [verify|stage17|stage17-reopen <run-name>|stage15-control|campaign-stage15 <natural-stage14-archive>] [--asset-root <original-resource-directory>]');
const previous = mode === 'stage17-reopen';
const stage17 = previous || mode === 'stage17';
const stage15 = mode==='stage15-control'||mode==='campaign-stage15';
if(stage15)assert.equal(seed,7);
if(mode==='campaign-stage15')assert.ok(priorName,'Candidate campaign requires the same edition’s natural stage-14 reference archive');
if (previous) assert.ok(priorName && new RegExp(`^${edition}-${seed}-[0-9]+$`).test(priorName));
const root = path.resolve(directory);
const assetRoot=values['asset-root']===undefined?undefined:await fs.realpath(values['asset-root']);
const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
assert.ok(release.appBuildId.startsWith(expectedBuild) && typeof release.release === 'string');
assert.equal(release.runSchema, 32);
assert.equal(Boolean(release.packedWorker), edition === 'compact');
const entry = await fs.readFile(path.join(root, 'index.html'), 'utf8');
assert.ok(entry.includes(release.appBuildId) && entry.includes(release.manifest));
if(assetRoot){
 assert.equal(edition,'main','Independent asset directories are supported for original releases');
 const programManifest=JSON.parse(await fs.readFile(path.join(root,release.manifest),'utf8'));
 assert.equal(programManifest.release,release.release);
 assert.ok((await fs.stat(path.join(assetRoot,'assets'))).isDirectory(),'Resource root must contain assets/');
 const resourceReport=await fs.readFile(path.join(assetRoot,'web-release.json'),'utf8').catch(error=>{
  if(error.code==='ENOENT')return null;
  throw error;
 });
 if(resourceReport){
  const assets=JSON.parse(resourceReport);
  assert.ok(!assets.packedWorker);
  assert.deepEqual([assets.release,assets.manifest],[release.release,release.manifest],'Resource release differs from the program');
  const resourceManifest=JSON.parse(await fs.readFile(path.join(assetRoot,assets.manifest),'utf8'));
  assert.deepEqual(programManifest,resourceManifest,'Program and resource manifests differ');
 }
}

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
 const line = JSON.stringify({edition, build: release.appBuildId, resource: release.release, assetRoot,
  seed, accountHash, slots: expectedGear.length});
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

const out = path.resolve(stage17 ? 'reports/local/v15-stage17-20261208' : stage15
 ? 'reports/local/v15-campaign-stage15-20261208' : 'reports/local/v15-natural-browser-20261207',
 previous ? priorName! : `${edition}-${seed}-${Date.now()}`);
const profile = path.join(out, 'isolated-chrome');
await fs.mkdir(out, {recursive: true});
const stage15Witness=stage15?await createCampaignStage15(out,edition,mode==='campaign-stage15'?priorName:undefined):null;
const historical = previous ? JSON.parse(await fs.readFile(path.join(out,'campaign.json'),'utf8')) : null;
if (historical) {
 assert.strictEqual(historical.edition,edition);
 assert.strictEqual(historical.seed,seed);
 assert.deepEqual(historical.release,release);
 assert.equal(historical.assetRoot,assetRoot);
 assert.ok(historical.rows.some((row:Record<string,unknown>) => row.label==='pair-A-windows'));
}
const rows: Record<string, unknown>[] = historical?.rows ?? [];
const record = async (row: Record<string, unknown>) => {
 rows.push(row);
 const temp=path.join(out,'campaign-next.json');
 await fs.writeFile(temp, JSON.stringify({edition, release, assetRoot, seed, rows}, null, 2));
 await fs.rename(temp,path.join(out,'campaign.json'));
 console.log(JSON.stringify({label: row.label, phase: row.phase, stage: row.stage, tick: row.tick, time: row.time}));
};
const rememberedTitle=rows.find(row=>row.label==='title');
if(previous) assert.ok(typeof rememberedTitle?.origin==='string');
const server = await startQaReleaseServer(root,previous?Number(new URL(String(rememberedTitle?.origin)).port):0,assetRoot);
let browser: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
let page: Page | undefined;
const pids = new Set<number>();
let continuation: Parameters<typeof reopenCheckpoint>[0] | undefined;
let frozen: {raw:string; state:NonNullable<ReturnType<typeof readArchive>['bundle']['run']>} | undefined;
let handoff = previous;
if(previous) {
 const raw=await fs.readFile(path.join(out,'natural-stage16-end.json'),'utf8');
 const state=readArchive(raw).bundle.run;
 assert.ok(state && state.state.stage===16 && state.state.phase==='reward');
 assert.equal(createHash('sha256').update(raw).digest('hex'),rows.find(row=>row.label==='same-checkpoint')?.sha256);
 frozen={raw,state};
}
async function allChromePids() {
 const {stdout}=await execute('powershell.exe',['-NoProfile','-NonInteractive','-Command',
  '@(Get-Process chrome -ErrorAction SilentlyContinue).Id'],{windowsHide:true});
 return stdout.trim().split(/\s+/).filter(Boolean).map(Number);
}
const preexistingChrome = new Set(stage17||stage15 ? await allChromePids() : []);
async function installPairPlayer(target: Page) {
 await target.evaluate(() => {
  const g = window as any, w = g.qaWorld;
  g.qaNatural?.dispose();
  g.qaNatural = undefined;
  g.qaPairPlayer = g.qaInstallNaturalCheckpoint(w, () => !document.hidden && !g.qaReady.state.kind &&
   !g.qaView.assetsPending && !g.qaView.modelErrors.length && (!w.specialStages.active ||
   w.specialStages.active.phase !== 'loading' && g.qaView.specialMapReady));
 });
}
async function pairMemory(target: Page, ids: Set<number>) {
 const application = await target.evaluate(() => (window as any).qaStage17.footprint());
 const system = await systemMemory(target);
 for (const id of system.pids) ids.add(id);
 return {application,system,gpuMemory:await gpuProcessMemory(system.pids)};
}
async function finishPair(target: Page, arm: 'A' | 'B', ids: Set<number>) {
 await target.evaluate(() => (window as any).qaStage17.stop());
 const reading = await target.evaluate(() => {
  const g=window as any, w=g.qaWorld;
  return {stage:w.stage,tick:w.tick,time:w.time,seconds:w.stageElapsed,phase:w.phase,
   special:w.specialStages.active?.phase ?? null, states:g.qaStage17.states, ...g.qaStage17.report()};
 });
 await record({label:`pair-${arm}-windows`, ...reading});
 await record({label:`pair-${arm}-end-memory`, ...await pairMemory(target,ids)});
 await target.screenshot({path:path.join(out,`pair-${arm}-after-window.png`)}).catch(async error => {
  await record({label:`pair-${arm}-screenshot-error`,error:String(error)});
 });
 return reading;
}
async function playStage17(target:Page, arm:'A'|'B', ids:Set<number>, errors:string[]) {
 const identityBind = process.env.SC2_V15_STAGE17_POSE_BIND === '1';
 const deathGeometry = process.env.SC2_V15_STAGE17_DEATH_GEOMETRY === '1';
 assert.ok(!(identityBind && deathGeometry));
 const geometry = identityBind || deathGeometry
  ? await import('./qa-v15-stage17-death-geometry.mjs') : null;
 if (geometry) assert.ok(edition === 'main' && mode === 'stage17-reopen' && !process.env.SC2_V15_STAGE17_SHARE && process.env.SC2_V15_STAGE17_SUBMISSIONS !== '1');
 const geometryWindows = [45, 75];
 await installPairPlayer(target);
 await record({label:`pair-${arm}-start-memory`,...await pairMemory(target,ids)});
 await target.evaluate(() => (window as any).qaStage17.arm());
 await action(target,'skip').click();
 let previous='', changedAt=performance.now();
 const retried=new Set<string>();
 for (;;) {
  assert.deepEqual(errors,[]);
  const state=await target.evaluate(() => {
   const g=window as any,w=g.qaWorld,v=g.qaView,s=w.specialStages.active;
   g.qaPairPlayer.poll();
   return {stage:w.stage,phase:w.phase,seconds:w.stageElapsed,tick:w.tick,readiness:g.qaReady.state,
    special:s?{id:s.id,kind:s.kind,phase:s.phase,error:v.specialLoadError}:null,
    visible:!document.hidden,mapReady:v.specialMapReady,modelErrors:v.modelErrors.length,
    paused:w.paused,decision:w.requiresPlayerDecision,pending:v.assetsPending};
  });
  const signature=[state.stage,state.phase,state.tick,state.readiness.kind,state.readiness.phase,
   state.special?.id,state.special?.phase,state.paused,state.decision,state.pending].join('/');
  if(signature!==previous) {previous=signature;changedAt=performance.now();}
  assert.notEqual(state.readiness.phase,'error',JSON.stringify(state.readiness));
  if(state.phase==='lost'||state.phase==='finished'||state.stage===17&&state.seconds>=90) break;
  if (geometry && geometryWindows.length && state.stage === 17 && state.phase === 'battle' &&
      state.seconds >= geometryWindows[0] && state.visible && !state.paused && !state.decision &&
      !state.special && !state.pending && !state.readiness.kind) {
   const measured = await target.evaluate(({source, identityBind}) => {
    const g = window as any;
    if (g.qaWorld.phase !== 'battle' || g.qaWorld.paused || g.qaWorld.requiresPlayerDecision || g.qaReady.state.kind) return null;
    return new Function('return (' + source + ')')()(g.qaView, g.qaWorld,12,identityBind);
   }, {source:geometry.measureDeathGeometry.toString(), identityBind});
   if (measured) {
    await record({label:`pair-${arm}-${identityBind ? 'pose-bind' : 'death-geometry'}`, requestedSecond:geometryWindows.shift(),
     ...geometry.summarizeDeathGeometry(measured)});
   }
  }
  if(state.special?.error && !retried.has(state.special.id)) {
   retried.add(state.special.id);
   await action(target,'special-retry').click({timeout:10000});
   continue;
  }
  if(state.special?.phase==='loot'&&!state.pending&&!state.readiness.kind&&state.visible&&state.mapReady&&!state.modelErrors) {
   const reward=action(target,'special-claim');
   if(state.special.kind==='crossing'&&await reward.isVisible()) await reward.click();
   await action(target,'special-return').click();
  }
  if(!state.special&&!state.readiness.kind&&!state.pending&&state.phase==='battle'&&state.paused&&!state.decision) {
   const resume=target.locator('.pause-actions [data-action=pause]:visible').first();
   if(await resume.isVisible()) await resume.click();
  }
  assert.ok(performance.now()-changedAt<510000,'No stage-17 progress: '+signature);
  await target.waitForTimeout(400);
 }
 if (geometry) assert.equal(geometryWindows.length,0,'Expected two measurements of the original death models');
 return finishPair(target,arm,ids);
}
async function pairAfterClose(ids: Set<number>, serverClosed = false) {
 if(ids.size) await waitForExit([...ids]);
 const remaining=(await allChromePids()).filter(id=>!preexistingChrome.has(id));
 assert.deepEqual(remaining,[],'Non-preexisting Chrome process remains');
 const port=Number(new URL(server.url).port);
 const listening=await new Promise<boolean>((resolve,reject)=>{
  const socket=createConnection({host:'127.0.0.1',port});
  socket.setTimeout(2500,()=>socket.destroy(Error('Loopback listener check timed out')));
  socket.once('connect',()=>{socket.destroy();resolve(true);});
  socket.once('error',(error:NodeJS.ErrnoException)=>error.code==='ECONNREFUSED'?resolve(false):reject(error));
 });
 assert.equal(listening,!serverClosed);
 await record({label:serverClosed?'pair-closed':'chrome-exited',checkedPids:[...ids],remainingPids:remaining,
  listeningPort:port,listening,origin:server.url});
}
if(!previous) try {
 const opened = performance.now();
 browser = await chromium.launchPersistentContext(profile, {channel: 'chrome',
  viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
  args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
 browser.setDefaultTimeout(90000);
 page = browser.pages()[0] ?? await browser.newPage();
 const errors: string[] = [];
 page.on('pageerror', error => errors.push(String(error)));
 await page.addInitScript(({testSeed, packed, paired}) => {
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
  if(paired) localStorage.setItem('sc2.camera.v2',JSON.stringify({landscape:{zoom:1,pitch:50,mode:'fixed'}}));
 }, {testSeed: seed, packed: edition === 'compact', paired:stage17});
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
 if(stage15Witness)await stage15Witness.bind(page);
 if (stage17) await installStage17Runtime(page);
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
 const imported = await page.evaluate(({text,captureOpenings}) => {
  const g = window as any, w = g.qaWorld, a = w.starship.account;
  const gear = Object.values(a.equipped.terran).map(id => a.items[String(id)]);
  new Function(text)();
  g.qaNatural = g.qaInstallNatural(w, () => !document.hidden && !g.qaReady.state.kind && !g.qaView.assetsPending &&
   !g.qaView.modelErrors.length && (!w.specialStages.active || w.specialStages.active.phase !== 'loading' && g.qaView.specialMapReady));
  g.qaNaturalEnemies = g.qaObserveNaturalEnemies(w);
  g.qaNaturalTiming = g.qaInstallNaturalTiming(w, g.qaReady, g.qaView, captureOpenings);
  return {phase: w.phase, hasRun: Boolean(a.run), gear};
 }, {text:adapter,captureOpenings:stage15});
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
 if (!stage17) {
  await page.evaluate(() => (window as any).qaNaturalTiming.setCapture(true));
  try {await page.screenshot({path: path.join(out, 'first-battle.png')});}
  finally {await page.evaluate(() => (window as any).qaNaturalTiming.setCapture(false));}
 }

 const readBattle = (light=false) => page!.evaluate(lite => {
  const g = window as any, w = g.qaWorld, v = g.qaView;
  const special = w.specialStages.active;
  const current={stage:w.stage,phase:w.phase,tick:w.tick,time:w.time,
   stageSeconds:w.stageElapsed, readiness: g.qaReady.state, paused: w.paused,
   decision: w.requiresPlayerDecision, round: w.endless?.round ?? 0, endlessSeconds: w.endlessElapsed,
   pendingAssets: v.assetsPending,
   special: special ? {id: special.id, kind: special.kind, phase: special.phase, mapReady: v.specialMapReady,
    pendingAssets: v.assetsPending, modelErrors: v.modelErrors.length, visible: !document.hidden, error: v.specialLoadError} : null,
   errors:[...v.modelErrors,...v.fx.errors,...v.pickups.errors]};
  if(lite)return current;
  const r = g.__SC2_REPORT__();
  g.qaNaturalEnemies.sample();
  return {...g.qaNatural?.report(),...current,
   shots: w.stats.shots, tracked: r.resourceMemory, graphics: r.graphics, errors: r.errors,
   models: {retained: v.retainedRequired.size, atlasBytes: v.animationAtlasBytes},
   gl: {...v.renderer.info.memory, programs: v.renderer.info.programs.length},
   audio: {pcmBytes: r.audio.pcmBytes, decoded: r.audio.decoded.length, decode: r.audio.decode}};
 }, light);
 const enemyObservations = () => page!.evaluate(() => (window as any).qaNaturalEnemies.report());
 let last = '', changedAt = performance.now(), nextSample = 0, lastStage = 0, lastRound = 0;
 let endlessFrom: number | undefined;
 let lastSpecial = '';
 let stage14Memory=false;
 const specialRetries = new Set<string>();
 for (;;) {
  assert.deepEqual(errors, []);
  let current = await readBattle(stage15Witness?.active);
  const stage15Reading=await stage15Witness?.sample(page,current);
  if(stage15Reading){
   current=await readBattle();
   await record({label:'natural-stage15-witness',...stage15Reading,...current,system:await system()});
   if(mode==='stage15-control'&&current.phase==='battle'){
    if(!await action(page,'restart').isVisible())await action(page,'pause').click();
    await action(page,'restart').click();
    await action(page,'menu-new').waitFor();
    await record({label:'stage15-control-returned-title',...await readBattle(),system:await system()});
    break;
   }
  }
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
  continuation = {root, assetRoot, out, edition, release, profile, source: server.url,
    renderer: gpu.renderer, seed, pids: [...pids], long: current};
   break;
  }
  if(stage15Witness&&current.stage===14&&current.stageSeconds>=80&&current.phase==='battle'&&!stage14Memory){
   stage14Memory=true;
   await record({label:'stage14-resident-memory',...current,system:await system()});
  }
  if (!stage15Witness?.active&&(current.stage !== lastStage || current.time >= nextSample)) {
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
  const choice = await page.evaluate(() => {
   const g=window as any;
   return g.qaNatural ? g.qaNatural.poll() : g.qaPairPlayer?.poll();
  });
  if (choice === 'skip') {
   if (stage15Witness&&current.stage===14)await stage15Witness.prepare(page);
   if (stage17 && current.stage === 16) {
    const raw=await page.evaluate(() => {
     const g=window as any, w=g.qaWorld;
     if(w.phase!=='reward'||w.stage!==16||w.rewardRound!=='random'||w.requiresPlayerDecision||w.specialStages.active)
      throw Error('Final stage-16 shop is not ready for the formal export');
     return g.qaPairSession.exportJSON() as string;
    });
    const state=readArchive(raw).bundle.run;
    assert.ok(state && state.state.stage===16 && state.state.phase==='reward' && state.state.rewardRound==='random');
    frozen={raw,state};
    await fs.writeFile(path.join(out,'natural-stage16-end.json'),raw);
    await record({label:'same-checkpoint',stage:16,tick:state.state.tick, sha256:createHash('sha256').update(raw).digest('hex'),
     rng:state.state.rngState, branch:state.state.expedition.build?.main,heroCount:state.state.heroes?.size});
    const result=await playStage17(page,'A',pids,errors);
    handoff=true;
    await record({label:'pair-A-terminal',stage:result.stage,tick:result.tick,time:result.time,phase:result.phase,seconds:result.seconds});
    break;
   }
   await action(page, 'skip').click();
  }
  if (!current.readiness.kind && !current.pendingAssets && !special && current.phase === 'battle' && current.paused && !current.decision) {
   const resume = page.locator('.pause-actions [data-action=pause]:visible').first();
   if (await resume.isVisible()) await resume.click();
  }
  await page.waitForTimeout(stage15Witness?.active?150:400);
 }
} catch (error) {
 await stage15Witness?.saveArchive();
 await record({label: 'failure', error: String(error)});
 throw error;
} finally {
 try {
  if (page && !pids.size) for (const pid of (await systemMemory(page).catch(() => null))?.pids ?? []) pids.add(pid);
  await browser?.close();
  if (pids.size) {
   if (handoff||stage15) await pairAfterClose(pids);
   else {await waitForExit([...pids]); await record({label: 'chrome-exited', checkedPids: [...pids]});}
  }
 } catch(error) {
  handoff=false;
  throw error;
 } finally {if (!handoff) await server.close();}
}
if(handoff && frozen) {
 const ids=new Set<number>();
 let reopened: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
 let restoredPage:Page|undefined;
 const failed:string[]=[];
 try {
  reopened=await chromium.launchPersistentContext(profile,{channel:'chrome',viewport:{width:1280,height:800},deviceScaleFactor:1,
   args:['--no-proxy-server','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  reopened.setDefaultTimeout(90000);
  restoredPage=reopened.pages()[0]??await reopened.newPage();
  restoredPage.on('pageerror',error=>failed.push(String(error)));
  await restoredPage.addInitScript(() => { (window as any).__name=(value:unknown)=>value; });
  if (process.env.SC2_V15_STAGE17_POSE_BIND === '1') {
   const {installPoseBindExperiment} = await import('./qa-v15-stage17-pose-bind.mjs');
   await restoredPage.addInitScript({content:'globalThis.__name ??= (value => value); (' + installPoseBindExperiment.toString() + ')()'});
  }
  await restoredPage.goto(server.url,{waitUntil:'domcontentloaded'});
  await action(restoredPage,'menu-new').click({trial:true,timeout:260000});
  assert.equal(await restoredPage.locator('meta[name=sc2-app-build]').getAttribute('content'),release.appBuildId);
  await bindRelease(restoredPage);
  await installStage17Runtime(restoredPage);
  await restoredPage.evaluate(text=>new Function(text)(),adapter);
  const identity=await restoredPage.evaluate(() => {
   const g=window as any, gl=g.qaView.renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
   return {renderer:String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)), detail:g.qaView.combatDetail,
    worker:navigator.serviceWorker?.controller?.scriptURL??null};
  });
  const preA=rows.find(row=>row.label==='title')!.gpu as {renderer:string;worker:string|null};
  assert.equal(identity.renderer,preA.renderer);
  assert.equal(identity.worker,preA.worker);
  await record({label:'pair-B-title',...identity,origin:server.url,...await pairMemory(restoredPage,ids)});
  const startedLoad=performance.now();
  await restoredPage.evaluate(() => (window as any).qaStage17.watchArchive());
  await action(restoredPage,'settings').click();
  await restoredPage.locator('[data-action=settings-tab][data-tab=saves]').click();
  const chooser=restoredPage.waitForEvent('filechooser');
  await action(restoredPage,'menu-load-file').click();
  await (await chooser).setFiles({name:'natural-stage16-end.json',mimeType:'application/json',buffer:Buffer.from(frozen.raw)});
  await continueReady(restoredPage);
  const restoredRaw=await restoredPage.evaluate(() => (window as any).qaPairSession.exportJSON() as string);
  const restoredBundle=readArchive(restoredRaw).bundle;
  const restored=restoredBundle.run;
  assert.ok(restored && restored.state.phase==='reward' && restored.state.stage===16);
  assert.equal(restored.state.tick,frozen.state.state.tick,'checkpoint tick');
  assert.equal(restored.state.runId,frozen.state.state.runId,'run identity');
  const sourceBundle=readArchive(frozen.raw).bundle;
  const stateKeys=['rewardRound','rngState','wallet','rewards','heroes','stats','runConfig','expedition'] as const;
  const fields: [string,unknown,unknown][]=[
   ...stateKeys.map((key):[string,unknown,unknown]=>[key,frozen!.state.state[key],restored.state[key]]),
   ['equipped',sourceBundle.equipment?.equipped,restoredBundle.equipment?.equipped],
   ['equipmentItems',sourceBundle.equipment?.items,restoredBundle.equipment?.items],
   ['shopProgress',sourceBundle.shopProgress,restoredBundle.shopProgress],
  ];
  const comparisons = fields.map(([key,a,b]) => {
   try {assert.deepEqual(a,b,key);return {key,equal:true};}
   catch(error) {return {key,equal:false,reason:String(error).slice(0,1500)};}
  });
  await record({label:'pair-B-legal-import',stage:restored.state.stage,tick:restored.state.tick,
   readMs:performance.now()-startedLoad,comparisons});
  await playStage17(restoredPage,'B',ids,failed);
 } catch(error) {
  await record({label:'pair-B-failure',error:String(error)});
  throw error;
 } finally {
  try {
   if(restoredPage&&!ids.size) for(const id of (await systemMemory(restoredPage).catch(()=>null))?.pids??[]) ids.add(id);
   await reopened?.close();
  } finally {await server.close();}
  await pairAfterClose(new Set([...pids,...ids]),true);
 }
}
if (continuation) await reopenCheckpoint(continuation);
