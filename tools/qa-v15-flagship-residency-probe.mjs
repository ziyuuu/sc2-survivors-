// QA-only probes for the unchanged formal release. Importing this file opens no browser.
import assert from 'node:assert/strict';
import {retireDecodedNativeAudioInputs} from './fixtures/v15-flagship-decoded-audio-inputs.mjs';

function getterName(code) {
  return code.match(/([\w$]+)\(\)(?:\?\.|\.)memoryReport\(/)?.[1];
}

/** Requires bindRelease(page) from qa-v15-residency-final.mts. */
export async function bindFlagshipStore(page) {
  const expression = 'window.qaReady.sampleMemory';
  const matcher = await page.evaluate(() => window.qaReady.sampleMemory.toString());
  const symbol = getterName(matcher);
  assert.ok(symbol, 'The formal resource store getter is not identifiable');
  const cdp = await page.context().newCDPSession(page);
  const objectGroup = 'flagship-resource-store';
  const props = objectId => cdp.send('Runtime.getProperties', {objectId, ownProperties: true});
  try {
    const fn = (await cdp.send('Runtime.evaluate', {expression, objectGroup})).result.objectId;
    assert.ok(fn, expression);
    const scopes = (await props(fn)).internalProperties?.find(prop => prop.name === '[[Scopes]]')?.value?.objectId;
    assert.ok(scopes, 'Asset readiness scopes');
    for (const prop of (await props(scopes)).result) {
      if (!prop.value?.objectId || prop.value.description === 'Global') continue;
      const getter = (await props(prop.value.objectId)).result.find(field => field.name === symbol)?.value;
      if (getter?.type !== 'function' || !getter.objectId) continue;
      const bound = await cdp.send('Runtime.callFunctionOn', {
        objectId: getter.objectId, returnByValue: true,
        functionDeclaration: 'function(){const store=this(); if(!store?.variantUrls || !store?.shared)return false; window.qaFlagshipStore=store; return true;}',
      });
      assert.equal(bound.result.value, true, 'Missing HTTP asset store');
      return;
    }
    throw Error('Could not bind the verified HTTP asset store');
  } finally {
    await cdp.send('Runtime.releaseObjectGroup', {objectGroup});
    await cdp.detach();
  }
}

export async function flagshipAudioInputs(page, apply = false) {
  const evaluate = async (retire, apply) => {
    const {qaWorld: world, qaView: view, qaReady: readiness, qaFlagshipStore: store} = window;
    const fleet = document.querySelector('#native-starship');
    const settled = () => world.phase === 'menu' && fleet?.hidden === false && fleet.dataset.context === 'menu' &&
      !readiness.state.kind && !view.entryPreparation && !view.backgroundBusy && !view.assetsPending && !view.streamingLoads.size;
    if (!settled()) {
      throw Error('The flagship experiment requires the settled main menu and drained rendering preparation');
    }
    // Confirm presence of the canonical cached response without pulling each
    // sample body back into renderer memory. A global cache warning can be
    // about an unrelated file or an index write.
    const name = 'sc2-resource-bytes-v1', confirmedDiskHashes = new Set();
    if (await caches.has(name)) {
      for (const request of await (await caches.open(name)).keys()) {
        const key = new URL(request.url);
        const hash = key.origin === location.origin && key.pathname.match(/^\/__sc2_resource_cache__\/([a-f0-9]{64})$/)?.[1];
        if (hash) confirmedDiskHashes.add(hash);
      }
    }
    if (!settled()) throw Error('A new asset operation interrupted cache inspection');
    const audio = readiness.audio, before = store.memoryReport(), pcmBefore = audio.pcmBytes();
    const started = performance.now();
    const result = retire(store, audio, {apply, confirmedDiskHashes});
    const operationMs = performance.now() - started;
    const after = store.memoryReport(), pcmAfter = audio.pcmBytes();
    if (pcmBefore !== pcmAfter || before.residentBlobBytes - after.residentBlobBytes !== (apply ? result.bytes : 0)) {
      throw Error('Recorded retirement did not match unchanged PCM and released Blob bytes');
    }
    return {at: performance.now(), operationMs, ...result, before, after, pcmBefore, pcmAfter,
      cacheWarning: store.cache.warning, diskKeys: confirmedDiskHashes.size, jobCount: audio.decodedJobs.size};
  };
  return await page.evaluate(`(${evaluate})(${retireDecodedNativeAudioInputs}, ${Boolean(apply)})`);
}

/** Begin immediately before clicking the real title Continue and battle Resume.
 * Audio measures API submission, with a running/advancing context checked by the caller.
 * Use canvas capture only in a separate fixed-tick witness leg. */
export async function armFlagshipResume(page, capture = false) {
  await page.evaluate(capture => {
    if (window.qaFlagshipResume) throw Error('Resume witness is already armed');
    const {qaWorld: world, qaView: view, qaReady: readiness} = window;
    const audio = readiness.audio;
    const contextBefore = audio.context?.currentTime;
    if (!Number.isFinite(contextBefore)) throw Error('No initialized original AudioContext');
    const baseTick = world.tick, baseShots = world.stats.shots;
    const row = {baseTick, baseShots, runId: world.runId, contextBefore, continueAt: null, unpauseAt: null,
      firstPausedDrawAt: null, firstAdvancingDrawAt: null, firstShotAt: null, firstAudio: null, ticks: [],
      contextAfter: null, frames: []};
    let raf;
    const frame = now => {
      if (row.firstAdvancingDrawAt !== null && row.frames.length < 1600) row.frames.push(now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const click = event => {
      if (!event.isTrusted) return;
      const button = event.target.closest?.('[data-action]');
      const command = button?.dataset.action;
      if (command === 'save-continue' && row.continueAt === null) row.continueAt = performance.now();
      if (command === 'pause' && world.phase === 'battle' && world.paused && row.unpauseAt === null) {
        row.unpauseAt = performance.now();
      }
    };
    document.addEventListener('click', click, true);
    const originalRender = view.renderScene, originalStart = AudioBufferSourceNode.prototype.start;
    const initialContext = audio.context;
    view.renderScene = function(displayed = true) {
      originalRender.call(this, displayed);
      if (!displayed || row.continueAt === null || world.phase !== 'battle' || !view.displayedFrame.calls) return;
      const at = performance.now();
      if (world.runId !== row.runId) throw Error('Continuation replaced the live run');
      if (world.paused && world.tick === baseTick && row.firstPausedDrawAt === null) {
        row.firstPausedDrawAt = at;
        if (capture) row.ticks.push({tick: world.tick, png: view.canvas.toDataURL(),
          camera: [...view.camera.matrixWorld.elements, ...view.camera.projectionMatrix.elements],
          state: JSON.stringify(world.captureRun(), (_key, value) => value instanceof Map ? [...value] : value instanceof Set ? [...value] : value)});
      }
      if (world.tick <= baseTick || row.unpauseAt === null) return;
      row.firstAdvancingDrawAt ??= at;
      if (world.stats.shots > baseShots) row.firstShotAt ??= at;
    };
    AudioBufferSourceNode.prototype.start = function(...args) {
      const result = Reflect.apply(originalStart, this, args);
      if (row.unpauseAt !== null && row.firstAudio === null && world.phase === 'battle' && !world.paused &&
          this.context === initialContext && this.context.state === 'running' && this.buffer) {
        const samples = [...audio.buffers].filter(([, buffer]) => buffer === this.buffer).map(([id]) => id).sort();
        if (samples.length) row.firstAudio = {at: performance.now(), audioTime: this.context.currentTime, tick: world.tick, samples};
      }
      return result;
    };
    window.qaFlagshipResume = {
      row,
      finish() {
        row.contextAfter = audio.context?.currentTime;
        cancelAnimationFrame(raf);
        document.removeEventListener('click', click, true);
        view.renderScene = originalRender;
        AudioBufferSourceNode.prototype.start = originalStart;
        delete window.qaFlagshipResume;
        return row;
      },
    };
  }, capture);
}
