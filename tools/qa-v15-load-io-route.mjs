import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
import {readPackedLoadIO} from './qa-v15-load-io.mjs';
import {armLoadCPU, summarizeLoadCPU} from './qa-v15-load-cpu.mjs';
import {installInitialPrewarmBatches} from './qa-v15-initial-prewarm-batches.mjs';
import {installProductWarmTiming, scoreInitialPair, summarizeInitialArm} from './qa-v15-initial-warm-ab.mjs';
import {installInitialCancellation, installInitialCoverage, installInitialFrameWitness} from './qa-v15-initial-warm-coverage.mjs';

const exec = promisify(execFile);

async function chromePids(page) {
  const browser = page.context().browser();
  assert.ok(browser, 'Expected a persistent Chrome host');
  const cdp = await browser.newBrowserCDPSession();
  try {
    const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
    assert.ok(processInfo.some(p => p.type === 'browser'));
    return processInfo.map(p => p.id).filter(Number.isSafeInteger).sort((a, b) => a - b);
  } finally { await cdp.detach(); }
}

async function waitClosed(pids) {
  const script = `@(Get-Process -Id ${pids.join(',')} -ErrorAction SilentlyContinue).Id; exit 0`;
  for (let i = 0; i < 5; i++) {
    const {stdout} = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {windowsHide: true});
    if (!stdout.trim()) return;
    await delay(300);
  }
  throw Error('Previous isolated Chrome process group did not exit: ' + pids.join(','));
}

const estimate = page => page.evaluate(async () => {
  try {
    const storage = await navigator.storage.estimate();
    return {usage: storage.usage, quota: storage.quota, details: storage.usageDetails ?? null,
      persisted: await navigator.storage.persisted()};
  } catch (error) { return {error: String(error)}; }
});

async function cancelAndWait(page, action, saved) {
  await page.evaluate(source => {
    const install = new Function('return (' + source + ')')();
    window.qaFinishInitialCancellation = install(window.qaView, window.qaReady, window.qaWorld);
  }, installInitialCancellation.toString());
  await action(page, 'settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]').click();
  const chooser = page.waitForEvent('filechooser');
  await action(page, 'menu-load-file').click();
  await (await chooser).setFiles({name: 'baseline.json', mimeType: 'application/json', buffer: saved.raw});
  await page.waitForFunction(() => window.qaInitialCancellation && !window.qaView.entryPreparation, null, {timeout: 260000});
  const result = await page.evaluate(() => window.qaFinishInitialCancellation());
  assert.ok(result.dispatched && result.batches === 1 && /取消/.test(result.failure), JSON.stringify(result));
  for (const [key, value] of Object.entries(result)) {
    if (key === 'sameWorld' || key.startsWith('restored')) assert.equal(value, true, key);
  }
  assert.equal(await page.evaluate(() => window.qaWorld.phase), 'menu');
  if (await action(page, 'settings-back').count()) await action(page, 'settings-back').click();
  return result;
}

export async function runLoadIORoute({open, load, archive, bindAssetStore, beginFrames, frames, action,
  record, close, out, edition, release, profileCPU, initialAB, evidence, productArm}) {
  const saved = await archive('protoss');
  if (initialAB || evidence || productArm) assert.ok(!profileCPU && edition === 'main');
  const role = productArm ?? evidence;
  const arms = [], states = role ? [role] : initialAB ? ['control', 'batches'] : profileCPU ? ['cold'] : ['cold', 'restarted'];
  let coldPids = null, coldOrigin = null;
  for (const state of states) {
    const page = await open(initialAB ? 'protoss-initial-' + state : 'protoss-io');
    const origin = new URL(page.url()).origin;
    const consoleMessages = [];
    page.on('console', message => {
      if (['warning', 'error'].includes(message.type())) consoleMessages.push({type: message.type(),
        text: message.text(), at: Date.now()});
    });
    const pids = await chromePids(page);
    if (coldPids) {
      assert.equal(origin, coldOrigin);
      assert.ok(!pids.some(pid => coldPids.includes(pid)), 'Cold and restart Chrome process IDs overlap');
    } else { coldPids = pids; coldOrigin = origin; }
    const shutdown = async () => {
      const remaining = await chromePids(page);
      await close();
      await waitClosed([...new Set([...pids, ...remaining])]);
      await record({label: 'protoss-' + state + '-chrome-exited', pids, lastPids: remaining});
    };

    if (productArm) await page.evaluate(({source, expectedSource}) => {
      const install = new Function('return (' + source + ')')();
      window.qaFinishProductWarm = install(window.qaView, expectedSource);
    }, {source: installProductWarmTiming.toString(), expectedSource: productArm === 'candidate'});
    else {
      await bindAssetStore(page);
      await page.evaluate(() => window.qaBindLoadIO());
    }
    if (initialAB) await page.evaluate(({source, split}) => {
      const install = new Function('return (' + source + ')')();
      window.qaFinishInitialWarm = install(window.qaView, {split});
    }, {source: installInitialPrewarmBatches.toString(), split: state === 'batches'});
    if (evidence && evidence !== 'cancel') await page.evaluate(({coverage, frame, expectSource}) => {
      if ((typeof window.qaView.prewarmInitialScene === 'function') !== expectSource) {
        throw Error('Unexpected initial source candidate identity');
      }
      const cover = new Function('return (' + coverage + ')')();
      const witness = new Function('return (' + frame + ')')();
      window.qaFinishInitialEvidence = cover(window.qaView);
      window.qaFinishInitialFrame = witness(window.qaView, window.qaWorld);
    }, {coverage: installInitialCoverage.toString(), frame: installInitialFrameWitness.toString(), expectSource: evidence === 'candidate'});
    const capture = () => productArm ? page.evaluate(() => window.qaFinishProductWarm()) :
      page.evaluate(() => window.qaFinishLoadIO?.({intervals: true}));
    const captureInitial = () => initialAB ? page.evaluate(() => window.qaFinishInitialWarm()) : null;
    let io, stopCPU, cpu;
    try {
      if (evidence === 'cancel') {
        const cancellation = await cancelAndWait(page, action, saved);
        await record({label: 'initial-source-cancellation', fixture: saved.sha256, ...cancellation});
      }
      const storageBefore = productArm ? null : await estimate(page);
      const packBefore = productArm ? null : await page.evaluate(readPackedLoadIO);
      const timing = await load(page, saved, 'protoss-' + state + '-load', profileCPU ? async () => {
        stopCPU = await armLoadCPU(page);
      } : undefined);
      if (stopCPU) {
        cpu = await stopCPU('shop-ready');
        io = await capture();
        assert.ok(io?.results.prepareSnapshotAssets?.calls > 0, 'Readiness did not reach the expected probe hook');
        await record({label: 'protoss-cold-cpu', fixture: saved.sha256, origin, timing, io, consoleMessages,
          capture: cpu, summary: summarizeLoadCPU(cpu, io)});
        await shutdown();
        return;
      }
      // Start the read-only Worker sample at the shop boundary. Its response waits outside the play clocks.
      const packAtShop = productArm ? null : page.evaluate(readPackedLoadIO).catch(error => ({error: String(error)}));
      await beginFrames(page);
      await page.evaluate(() => {
        window.qaDepartureClicks = [];
        document.addEventListener('click', event => {
          if (event.target?.closest?.('[data-action="skip"]')) {
            window.qaDepartureClicks.push({at: performance.now(), trusted: event.isTrusted});
          }
        }, {capture: true});
      });
      await action(page, 'skip').click();
      if (await page.evaluate(() => window.qaWorld.phase === 'reward' && !window.qaReady.state.kind)) {
        await action(page, 'skip').click();
      }
      const battle = await frames(page, 'protoss-' + state + '-battle', 10000);
      const played = await page.evaluate(() => {
        const {stage, phase, drawCalls, errors} = window.__SC2_REPORT__();
        return {clicks: window.qaDepartureClicks, stage, phase, drawCalls, errors};
      });
      assert.ok(played.clicks.length && played.clicks.every(click => click.trusted));
      assert.equal(played.stage, 3);
      assert.equal(played.phase, 'battle');
      assert.ok(played.drawCalls > 0 && battle.first !== null && battle.firstHit !== null);
      assert.deepEqual(played.errors, []);
      const clickedAt = played.clicks[0].at;
      const firstFrameAt = battle.start + battle.first, firstHitAt = battle.start + battle.firstHit;
      assert.ok(firstFrameAt >= clickedAt && firstHitAt >= firstFrameAt);
      io = await capture();
      if (productArm) {
        const confirmedAt = played.clicks.at(-1).at;
        assert.ok(firstFrameAt >= confirmedAt);
        const measured = summarizeInitialArm({initial: io, io, battle, timing, clickedAt, confirmedAt, firstFrameAt, firstHitAt});
        await record({label: 'initial-product-timing', role: productArm, fixture: saved.sha256, origin, pids, played,
          firstTick: battle.firstTick, measured, probe: io, consoleMessages});
        await shutdown();
        return;
      }
      assert.ok(io?.results.verified?.calls > 0 && io.results.prepareSnapshotAssets?.calls > 0,
        'Formal read did not reach expected probe hooks: ' + JSON.stringify(io?.missing));
      const packAfter = await packAtShop;
      if (release.packedWorker) {
        assert.ok(packBefore?.controller?.endsWith('/' + release.packedWorker));
        assert.ok(packAfter?.controller === packBefore.controller, JSON.stringify(packAfter));
      }
      const initial = await captureInitial();
      if (initial) arms.push(summarizeInitialArm({initial, io, battle, timing, clickedAt, firstFrameAt, firstHitAt}));
      if (evidence && evidence !== 'cancel') {
        const measured = await page.evaluate(async () => ({coverage: window.qaFinishInitialEvidence(), frame: await window.qaFinishInitialFrame()}));
        await record({label: 'initial-source-evidence', fixture: saved.sha256, ...measured});
      }
      await record({label: 'protoss-' + state + '-io', fixture: saved.sha256, origin, pids, played, io, initial,
        packBefore, packAtShop: packAfter, storageBefore, storageAfterBattle: await estimate(page), consoleMessages,
        loadToShopMs: timing.loadMs, shopToClickMs: clickedAt - timing.shopReadyAt,
        clickToFirstFrameMs: firstFrameAt - clickedAt, clickToFirstHitMs: firstHitAt - clickedAt,
        archiveToFirstFrameMs: timing.loadMs + firstFrameAt - timing.shopReadyAt,
        archiveToFirstHitMs: timing.loadMs + firstHitAt - timing.shopReadyAt});
      // One visual confirmation after sampling. The runner keeps it with temporary QA artifacts.
      await page.screenshot({path: path.join(out, edition + '-' + state + '-battle.png')});
    } catch (error) {
      if (stopCPU && !cpu) cpu = await stopCPU('load-error').catch(reason => ({error: String(reason)}));
      await record({label: 'protoss-' + state + '-io-error', error: String(error),
        io: io ?? await capture().catch(() => null), initial: await Promise.resolve(captureInitial()).catch(() => null),
        consoleMessages, cpu});
      throw error;
    }
    await shutdown();
  }
  if (initialAB) {
    const [control, grouped] = arms;
    const result = {label: 'initial-prewarm-ab', control, grouped, ...scoreInitialPair(control, grouped)};
    await record(result);
    console.log(JSON.stringify(result));
  }
}
