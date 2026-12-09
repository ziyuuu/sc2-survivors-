import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { readArchive } from '../src/persistence/archive';
import { action, bindRelease, systemMemory } from './qa-v15-residency-final.mts';
import { confirmBrowserExit } from './qa-v15-rigid-growth-browser.mjs';
import { startQaReleaseServer } from './qa-release-server.mjs';
import { installBioMobileWindow } from './qa-v15-bio-mobile-window.mjs';
import { prepareCombatCpuProfile } from './qa-v15-combat-cpu-profile.mjs';

const [mode, rootArg, app, checkpoint, layout, tier = 'auto', secFrom = '2', secTo = '26'] = process.argv.slice(2);
assert.ok(['verify', 'clean', 'split', 'profile'].includes(mode) && rootArg && /^[a-f\d]{64}$/.test(app) && checkpoint,
  'Use verify|clean|split|profile <packed root> <app SHA> <isolated stage-17 checkpoint> [WIDTHxHEIGHT@DPR] [auto|low|medium|high] [from second] [to second]');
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

const dimensions = /^(\d{3,4})x(\d{3,4})@(\d(?:\.\d+)?)$/.exec(layout ?? '');
assert.ok(dimensions && ['auto', 'low', 'medium', 'high'].includes(tier), 'Supply the measured mobile CSS viewport and DPR');
const [, width, height, pixelRatio] = dimensions.map(Number);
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

const work = await fs.mkdtemp(path.resolve('reports/local', 'v15-bio-mobile-'));
const profile = path.join(work, 'isolated-chrome'), server = await startQaReleaseServer(root);
const errors: string[] = [];
let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined, pids: number[] = [];
let page: Page | undefined, output: unknown, cleanup: unknown;
let sampler: Awaited<ReturnType<typeof prepareCombatCpuProfile>> | undefined;
console.log(JSON.stringify({work, identity, target:'desktop Chrome with mobile viewport', layout, tier}));
try {
  context = await chromium.launchPersistentContext(profile, {channel:'chrome', isMobile:true, hasTouch:true,
    viewport:{width,height}, deviceScaleFactor: pixelRatio, args:['--no-proxy-server','--enable-gpu']});
  page = context.pages()[0] ?? await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(tier => {
    (window as any).__name ??= (value: unknown) => value;
    if (tier !== 'auto') localStorage.setItem('sc2.graphics.v1', JSON.stringify({version:1,preset:tier,tier,texture:tier}));
  }, tier);
  await page.goto(server.url, {waitUntil:'domcontentloaded'});
  await action(page, 'menu-new').waitFor({timeout:270000});
  pids = (await systemMemory(page)).pids;
  await bindRelease(page);
  await bindFixedStep(page);
  assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'), app);
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL), new URL(release.packedWorker, server.url).href);
  await action(page, 'settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]:visible').click();
  const picker = page.waitForEvent('filechooser');
  await action(page, 'menu-load-file').click();
  await (await picker).setFiles({name:'isolated-bio-checkpoint.json', mimeType:'application/json', buffer:raw});
  await action(page, 'flow-continue').click({timeout:400000});
  await page.waitForFunction(tick => { const {qaWorld:w,qaReady:ready}=window as any;
    return w.stage === 17 && w.phase === 'reward' && w.tick === tick && !ready.state.kind;
  }, identity.tick, {timeout:90000,polling:150});
  const setup = await page.evaluate(() => {
    const r = (window as any).__SC2_REPORT__();
    const v = (window as any).qaView;
    return {build:r.appBuildId, resolution:r.resolution, graphics:r.graphics, detail:r.combatDetail,
      gpuPasses:{contact:v.contact.enabled,directional:v.sceneShadows.enabled,refraction:v.refraction.enabled,bloom:v.heroComposer.passes[2]?.enabled},
      css:[innerWidth,innerHeight], dpr:devicePixelRatio, coarse:matchMedia('(pointer:coarse)').matches, touch:navigator.maxTouchPoints};
  });
  assert.ok(setup.coarse && setup.touch > 0);
  assert.deepEqual([setup.css,setup.dpr],[[width,height],pixelRatio]);
  if (tier !== 'auto') assert.equal(setup.graphics.preset,tier);
  console.log(JSON.stringify({ready:true, css:setup.css, detail:setup.detail, dpr:setup.dpr}));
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
  await page.evaluate(installBioMobileWindow, {mode:mode === 'profile' ? 'clean' : mode,from,to,fixedTicks});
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
  const measurement = await page.evaluate(() => (window as any).qaBioMobileWindow.finish());
  measurement.checkpoints = measurement.checkpoints.map(({simulation,...checkpoint})=>({...checkpoint,simulationFingerprint:sha(JSON.stringify(simulation))}));
  output = {setup, outcome, measurement, cpu};
  console.log(JSON.stringify({outcome, endedAt:measurement.endedAt, frames:measurement.rows.length, firstFriendlyHit:measurement.firstFriendlyHit}));
  assert.ok(measurement.rows.length > 20 && outcome === 'window done', outcome);
  assert.deepEqual(errors, []);
} finally {
  await sampler?.dispose().catch(()=>{});
  try { await context?.close(); } finally { await server.close(); }
  cleanup = await confirmBrowserExit(profile, Number(new URL(server.url).port), [{system:{processes:pids.map(id=>({id}))}}]);
  await fs.writeFile(path.join(work,'stage18-timing.json'),JSON.stringify({identity,mode,output,errors,cleanup}));
}
