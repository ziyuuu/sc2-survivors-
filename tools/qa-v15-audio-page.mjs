// Import armFormalAudio in an existing formal Playwright Page before import.
// The optional standalone fault route reads the shared driver without editing it.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

async function bind(page) {
  const fields = await page.evaluate(() => {
    const code = window.__SC2_REPORT__.toString();
    return {
      audio: code.match(/audio:([\w$]+)\.report\(\)/)?.[1],
      world: code.match(/,phase:([\w$]+)\.phase,/)?.[1],
      readiness: code.match(/readiness:([\w$]+)\.state/)?.[1],
    };
  });
  assert.ok(Object.values(fields).every(Boolean), 'Formal report bindings changed');
  const cdp = await page.context().newCDPSession(page);
  const props = id => cdp.send('Runtime.getProperties', {objectId: id, ownProperties: true});
  async function capture(expression, wanted, factory = false) {
    const object = (await cdp.send('Runtime.evaluate', {expression})).result.objectId;
    assert.ok(object, expression);
    const scopes = (await props(object)).internalProperties.find(row => row.name === '[[Scopes]]').value.objectId;
    for (const entry of (await props(scopes)).result) {
      if (!entry.value?.objectId || entry.value.description === 'Global') continue;
      const values = (await props(entry.value.objectId)).result;
      for (const [key, name] of Object.entries(wanted)) {
        const value = values.find(row => row.name === name)?.value;
        if (!value?.objectId) continue;
        const saved = await cdp.send('Runtime.callFunctionOn', {objectId: value.objectId, returnByValue: true,
          functionDeclaration: 'function(key,factory){const value=factory?this():this;if(!value)return false;(window.__v15AudioBindings??={})[key]=value;return true;}',
          arguments: [{value: key}, {value: factory}]});
        assert.equal(saved.result.value, true, key);
        delete wanted[key];
      }
      if (!Object.keys(wanted).length) return;
    }
    throw Error('Missing formal closures: ' + Object.keys(wanted).join(', '));
  }
  try {
    await capture('window.__SC2_REPORT__', fields);
    const name = await page.evaluate(() =>
      window.__v15AudioBindings.readiness.sampleMemory.toString().match(/([\w$]+)\(\)\?\.memoryReport\(/)?.[1]);
    assert.ok(name, 'Formal HTTP store binding changed');
    await capture('window.__v15AudioBindings.readiness.sampleMemory', {store: name}, true);
  } finally { await cdp.detach(); }
}

// This function is also importable by the offline harness. It runs in the page.
export function installFormalAudio({audio, world, readiness, store}, inject404) {
  if (!(audio.buffers instanceof Map) || !(audio.preparedSamples instanceof Set) || !store.urls || !world ||
    typeof readiness.sampleMemory !== 'function') throw Error('Missing formal audio/store objects');
  if (inject404 && (!(store.shared instanceof Map) || !(store.prefetching instanceof Map))) {
    throw Error('Formal request deduplication bindings changed');
  }
  const undo = [], batches = [], clicks = [];
  let fault = null, playback = null, departed = false;
  function wrap(owner, key, bindMethod) {
    const original = owner[key], descriptor = Object.getOwnPropertyDescriptor(owner, key);
    if (typeof original !== 'function') throw Error('Missing formal audio method: ' + key);
    Object.defineProperty(owner, key, {configurable: true, writable: true, value: bindMethod(original)});
    undo.push(() => descriptor ? Object.defineProperty(owner, key, descriptor) : delete owner[key]);
  }
  function onClick(event) {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const action = event.target.closest('button[data-action]')?.dataset.action;
    if (action === 'flow-retry' || action === 'skip') clicks.push({action, at: performance.now()});
  }
  async function proof(id, url = store.urls[id]) {
    const record = store.record(id);
    if (!record || typeof url !== 'string' || !url.startsWith('blob:')) return null;
    const response = await fetch(url);
    if (!response.ok) throw Error('Prepared sound URL could not be read');
    const bytes = await response.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    return {id, bytes: bytes.byteLength, sha256, matchesManifest: bytes.byteLength === record.bytes && sha256 === record.sha256};
  }
  function noteStart(id, bank) {
    if (!departed || playback || world.phase !== 'battle' || world.paused || !id) return;
    const confirmed = clicks.findLast(row => row.action === 'skip');
    if (!confirmed) return;
    const key = 'audio.' + id;
    playback = {key, bank, tick: world.tick, stage: world.stage, confirmToStartMs: performance.now() - confirmed.at,
      clock: audio.context?.currentTime, contextState: audio.context?.state, url: store.urls[key]};
  }
  try {
    if (inject404) wrap(store, 'request', original => function (input, init) {
      const url = new URL(input, store.base);
      if (fault && url.pathname === fault.path && url.origin === fault.origin) {
        if (!fault.delivered) {
          fault.delivered = true;
          fault.injectedAt = performance.now();
          return Promise.resolve(new Response(null, {status: 404}));
        }
        return Promise.resolve(original.call(this, input, init)).then(response => {
          fault.retryNetworkStatus = response.status;
          return response;
        });
      }
      return original.call(this, input, init);
    });
    wrap(store, 'prepare', original => async function (ids, progress) {
      const wanted = Array.from(ids);
      const kind = readiness.state.kind;
      if (wanted.length < 2 || !wanted.every(id => id.startsWith('audio.')) || !kind) {
        return original.call(this, wanted, progress);
      }
      const at = performance.now();
      const row = {kind, requested: wanted.length, total: 0, done: 0, maxQuietMs: 0, last: at, at, error: null};
      batches.push(row);
      if (inject404 && !fault && kind === 'load') {
        const id = wanted.find(key => {
          const record = store.record(key);
          return record && !store.urls[key] && !store.shared.has(record.sha256) && !store.prefetching.has(record.sha256);
        });
        if (id) {
          const url = new URL(store.record(id).url, store.base);
          fault = {id, path: url.pathname, origin: url.origin, delivered: false, retryNetworkStatus: null};
        }
      }
      try {
        return await original.call(this, wanted, (done, total, label) => {
          row.total = total;
          if (done > row.done) {
            const now = performance.now();
            row.maxQuietMs = Math.max(row.maxQuietMs, now - row.last);
            row.last = now;
            row.done = done;
          }
          progress?.(done, total, label);
        });
      } catch (error) {
        row.error = String(error);
        throw error;
      } finally {
        row.ms = performance.now() - at;
        row.maxQuietMs = Math.max(row.maxQuietMs, at + row.ms - row.last);
      }
    });
    wrap(audio.native, 'play', original => function (cue, ...rest) {
      const voice = original.call(this, cue, ...rest);
      if (voice && departed && !playback && world.phase === 'battle' && !world.paused) {
        const id = [...audio.buffers].find(([, buffer]) => buffer === voice.source.buffer)?.[0];
        noteStart(id, cue.bank);
      }
      return voice;
    });
    wrap(audio, 'play', original => function (id, ...rest) {
      const count = this.played.get(id) ?? 0;
      const result = original.call(this, id, ...rest);
      if ((this.played.get(id) ?? 0) > count) noteStart(id, null);
      return result;
    });
  } catch (error) {
    for (const restore of undo.reverse()) restore();
    throw error;
  }
  document.addEventListener('click', onClick, true);
  return {
    state: () => ({kind: readiness.state.kind, phase: readiness.state.phase, error: readiness.state.error,
      generation: readiness.generation, worldPhase: world.phase, stage: world.stage, fault: fault && {...fault, available: !!store.urls[fault.id]},
      retryClicks: clicks.filter(row => row.action === 'flow-retry').length, batches}),
    async readySample() {
      const id = [...audio.buffers.keys()].find(id => audio.preparedSamples.has(id) && store.urls['audio.' + id]);
      return id ? {clip: await proof('audio.' + id), decoded: audio.preparedSamples.size, contextState: audio.context?.state} : null;
    },
    armDeparture() { departed = true; playback = null; },
    get hasPlayback() { return playback !== null; },
    async firstPlayback() {
      if (!playback) return null;
      const {url, ...evidence} = playback;
      return {...evidence, clip: await proof(evidence.key, url)};
    },
    async retrySample() { return fault ? await proof(fault.id) : null; },
    close() {
      document.removeEventListener('click', onClick, true);
      for (const restore of undo.reverse()) restore();
    },
  };
}

const expectedBuild = value => typeof value === 'string' && /^[0-9a-f]{12,64}$/.test(value);
const action = (page, name) => page.locator('button[data-action="' + name + '"]:visible:enabled').first();

export async function armFormalAudio(page, {appBuildId, inject404 = false}) {
  assert.ok(expectedBuild(appBuildId), 'Supply the expected formal application hash or a prefix of at least 12 digits');
  const identity = await page.evaluate(() => ({
    app: document.querySelector('meta[name=sc2-app-build]')?.content,
    manifest: document.querySelector('meta[name=sc2-asset-manifest]')?.content,
    origin: location.origin,
  }));
  assert.ok(identity.app?.startsWith(appBuildId) && identity.manifest, JSON.stringify(identity));
  try {
    await bind(page);
    await page.evaluate(({source, inject404}) => {
      if (window.__v15AudioProbe) throw Error('Formal audio probe already installed');
      window.__v15AudioProbe = new Function('return (' + source + ')')()(window.__v15AudioBindings, inject404);
    }, {source: installFormalAudio.toString(), inject404});
  } finally { await page.evaluate(() => { delete window.__v15AudioBindings; }); }
  const state = () => page.evaluate(() => window.__v15AudioProbe.state());
  return {
    identity, state,
    async verifyShop() {
      const current = await state();
      assert.equal(current.kind, null);
      assert.equal(current.worldPhase, 'reward');
      assert.ok(current.batches.some(batch => batch.kind === 'load' && !batch.error && batch.ms >= 0 &&
        batch.requested > 1 && batch.total === batch.done), 'No successful load audio batch observed');
      const sample = await page.evaluate(() => window.__v15AudioProbe.readySample());
      assert.ok(sample?.clip?.matchesManifest && sample.decoded > 0, JSON.stringify(sample));
      return {label: 'audio-shop-verified', identity, sample, batches: current.batches};
    },
    armDeparture: () => page.evaluate(() => window.__v15AudioProbe.armDeparture()),
    async firstPlayback(timeout = 30_000) {
      await page.waitForFunction(() => window.__v15AudioProbe.hasPlayback, null, {polling: 100, timeout});
      const sample = await page.evaluate(() => window.__v15AudioProbe.firstPlayback());
      assert.ok(sample?.clip?.matchesManifest && sample.tick >= 0 && sample.contextState === 'running', JSON.stringify(sample));
      return {label: 'audio-first-battle-start', identity, sample};
    },
    async retryThroughUI(timeout = 510_000, recordFailure = () => {}) {
      assert.ok(inject404, 'Enable inject404 on a cold page before load');
      await page.waitForFunction(() => ['ready', 'error'].includes(window.__v15AudioProbe.state().phase), null, {polling: 150, timeout});
      const failed = await state();
      assert.equal(failed.kind, 'load');
      assert.equal(failed.phase, 'error', '404 did not reach the load gate');
      assert.ok(failed.fault?.delivered && !failed.fault.available && failed.error?.includes(failed.fault.id) &&
        failed.error.includes('(404)') && failed.batches.some(batch => batch.error?.includes(failed.fault.id)), JSON.stringify(failed));
      assert.equal(await action(page, 'flow-continue').count(), 0);
      await recordFailure({label: 'audio-ui-blocked-before-retry', identity, failed});
      await action(page, 'flow-retry').click();
      await page.waitForFunction(generation => {
        const current = window.__v15AudioProbe.state();
        return current.generation > generation && ['ready', 'error'].includes(current.phase);
      }, failed.generation, {polling: 150, timeout});
      const recovered = await state();
      assert.equal(recovered.phase, 'ready', JSON.stringify(recovered));
      assert.equal(recovered.retryClicks, failed.retryClicks + 1);
      assert.ok(recovered.fault.available && recovered.fault.retryNetworkStatus === 200, JSON.stringify(recovered.fault));
      const clip = await page.evaluate(() => window.__v15AudioProbe.retrySample());
      assert.ok(clip?.matchesManifest, JSON.stringify(clip));
      await action(page, 'flow-continue').click();
      await page.waitForFunction(() => {
        const current = window.__v15AudioProbe.state();
        return current.kind === null && current.worldPhase === 'reward';
      }, null, {polling: 150, timeout});
      return {label: 'audio-ui-retry-recovered', identity, failed, recovered, clip};
    },
    close: () => page.evaluate(() => {
      window.__v15AudioProbe?.close();
      delete window.__v15AudioProbe;
    }),
  };
}

async function runStandalone(args) {
  const [mode, root, edition, appBuildId, ...extra] = args;
  assert.ok((mode === '--check' && !root) || (mode === '--fault' && root && ['main', 'compact'].includes(edition) &&
    expectedBuild(appBuildId) && !extra.length),
  'Usage: node --import tsx tools/qa-v15-audio-page.mjs --check | --fault <formal-root> <main|compact> <app-hash-prefix>');
  const driver = new URL('./qa-v15-formal-baseline.mts?audio-bank-retry', import.meta.url);
  const source = await fs.readFile(driver, 'utf8'), anchor = " if (selection === 'load-detail') {";
  assert.equal(source.split(anchor).length, 2, 'Formal route anchor changed');
  const patched = stripTypeScriptTypes(source.replace(anchor, ` if (selection === 'audio-bank-retry') {
  // Load the probe as a library while the standalone CLI awaits this driver.
  const {armFormalAudio} = await import('./qa-v15-audio-page.mjs?formal-probe');
  const saved = await archive('protoss'), page = await open('audio-bank-retry');
  const probe = await armFormalAudio(page,{appBuildId:${JSON.stringify(appBuildId)},inject404:true});
  try {
   await action(page, 'settings').click();
   await page.locator('[data-action=settings-tab][data-tab=saves]').click();
   const chooser = page.waitForEvent('filechooser');
   await action(page, 'menu-load-file').click();
   await (await chooser).setFiles({name:'baseline.json',mimeType:'application/json',buffer:saved.raw});
   const fixture = saved.sha256;
   await record({fixture,...await probe.retryThroughUI(readyLimit, row=>record({fixture,...row}))});
   await record(await probe.verifyShop());
   await probe.armDeparture();
   await action(page, 'skip').click();
   if ((await probe.state()).worldPhase === 'reward' && !(await probe.state()).kind) await action(page, 'skip').click();
   await record(await probe.firstPlayback());
  } finally { await probe.close(); }
 }
${anchor}`));
  if (mode === '--check') {
    console.log(JSON.stringify({driver: createHash('sha256').update(source).digest('hex'), mode}));
    return;
  }
  const destination = path.resolve('reports/local/v15-audio-bank-retry-' + randomUUID());
  process.env.SC2_V15_QA_OUTPUT = destination;
  process.argv = [...process.argv.slice(0, 2), root, edition, 'audio-bank-retry'];
  const hooks = registerHooks({load(url, context, next) {
    return url === driver.href ? {format: 'module', shortCircuit: true, source: patched} : next(url, context);
  }});
  console.log(destination);
  try { await import(driver.href); }
  finally { hooks.deregister(); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await runStandalone(process.argv.slice(2));
}
