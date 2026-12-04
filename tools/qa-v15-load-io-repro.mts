// node --import tsx --test --test-isolation=none tools/qa-v15-load-io-repro.mts
// Real store code with in-memory browser-storage substitutes. No live requests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test, {type TestContext} from 'node:test';
import {HttpAssetStore} from '../src/assets/http-store';
import {ResourceCache} from '../src/assets/persistent-cache';
import {installLoadIO} from './qa-v15-load-io.mjs';
import {armLoadCPU, summarizeLoadCPU} from './qa-v15-load-cpu.mjs';

const payload = new TextEncoder().encode('required bytes');
const wrong = new TextEncoder().encode('damaged! bytes');
const hash = createHash('sha256').update(payload).digest('hex');
const row = {url: `assets/${hash}.bin`, bytes: payload.length, sha256: hash, mime: 'application/octet-stream'};
const base = 'https://v15-read-io.invalid/';
const cacheKey = `https://sc2.invalid/__sc2_resource_cache__/${hash}`;

function fixture(t: TestContext, {quota = false, failReadOnce = false, blockIndex = false, seed, waitMs = 1000}: {
  quota?: boolean; failReadOnce?: boolean; blockIndex?: boolean; seed?: Uint8Array; waitMs?: number;
} = {}) {
  const bodies = new Map<string, Uint8Array>();
  if (seed) bodies.set(cacheKey, seed);
  let releaseIndex!: () => void;
  const indexStarted = new Promise<void>(resolve => { releaseIndex = resolve; });
  let tx: {oncomplete?: () => void; onabort?: () => void; abort: () => void; objectStore: () => {put: () => void}} | undefined;
  let reads = 0;
  const requests: RequestCache[] = [];
  const set = (name: string, value: unknown) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {configurable: true, value});
    t.after(() => { if (old) Object.defineProperty(globalThis, name, old); else Reflect.deleteProperty(globalThis, name); });
  };
  set('caches', {open: async () => ({
    match: async (key: string) => {
      if (++reads === 1 && failReadOnce) throw new DOMException('in-memory read failure', 'SecurityError');
      return bodies.has(key) ? new Response(bodies.get(key)) : undefined;
    },
    put: async (key: string, response: Response) => {
      if (quota) throw new DOMException('in-memory test quota', 'QuotaExceededError');
      bodies.set(key, new Uint8Array(await response.arrayBuffer()));
    },
    delete: async (key: string) => bodies.delete(key),
  })});
  set('indexedDB', {open() {
    const db = {transaction() {
      const current: NonNullable<typeof tx> = {
        abort: () => current.onabort?.(),
        objectStore: () => ({put() {}}),
      };
      tx = current;
      releaseIndex();
      if (!blockIndex) queueMicrotask(() => current.oncomplete?.());
      return current;
    }};
    const req: {result: typeof db; onsuccess?: () => void} = {result: db};
    queueMicrotask(() => req.onsuccess?.());
    return req;
  }});
  function newStore(network: readonly Uint8Array[] = [payload]) {
    const store = new HttpAssetStore({version: 1, release: 'test', assets: {sample: row, alias: row}}, base,
      async (_, init) => {
        const bytes = network[requests.length];
        requests.push(init?.cache ?? 'default');
        if (!bytes) throw Error('unexpected network fallback');
        return new Response(bytes);
      });
    Object.defineProperty(store, 'cache', {value: new ResourceCache(waitMs)});
    t.after(() => { for (const url of new Set(Object.values(store.urls))) URL.revokeObjectURL(url); });
    return store;
  }
  return {set, bodies, requests, newStore, indexStarted, commitIndex: () => tx?.oncomplete?.()};
}

test('verified disk body is present while the actual store still holds publication for the index', async t => {
  const f = fixture(t, {blockIndex: true});
  const store = f.newStore();
  const pending = store.prepare(['sample', 'alias']);
  await f.indexStarted;
  assert.deepEqual(f.bodies.get(cacheKey), payload);
  assert.equal(store.urls.sample, undefined);
  assert.equal(store.urls.alias, undefined);
  f.commitIndex();
  await pending;
  assert.equal(store.urls.alias, store.urls.sample);
  assert.deepEqual(f.requests, ['default']);
  assert.equal(store.metrics.files, 1);
});

test('index timeout warns even though restart can reuse the verified body without transport', async t => {
  const f = fixture(t, {blockIndex: true, waitMs: 30});
  const first = f.newStore();
  await first.prepare(['sample']);
  assert.match(first.cache.warning ?? '', /未能完整缓存/);
  assert.deepEqual(f.bodies.get(cacheKey), payload);
  const restarted = f.newStore([]);
  await restarted.prepare(['sample']);
  assert.equal(restarted.metrics.cacheHits, 1);
  assert.equal(restarted.cache.warning, null);
  assert.deepEqual(f.requests, ['default']);
});

test('quota rejection produces the same warning, while only the active page has a readable URL', async t => {
  const f = fixture(t, {quota: true});
  const first = f.newStore();
  await first.prepare(['sample']);
  assert.match(first.cache.warning ?? '', /未能完整缓存/);
  assert.equal(f.bodies.size, 0);
  assert.deepEqual(new Uint8Array(await (await fetch(first.urls.sample)).arrayBuffer()), payload);
  const restarted = f.newStore([]);
  await assert.rejects(restarted.prepare(['sample']), /unexpected network fallback/);
  assert.deepEqual(f.requests, ['default', 'default']);
});

test('same-length damage in cache and first response is rejected; only corrected bytes are published', async t => {
  assert.equal(wrong.length, payload.length);
  const f = fixture(t, {seed: wrong});
  const store = f.newStore([wrong, payload]);
  await store.prepare(['sample', 'alias']);
  assert.deepEqual(f.requests, ['default', 'reload']);
  assert.deepEqual(f.bodies.get(cacheKey), payload);
  assert.equal(store.metrics.cacheHits, 0);
  assert.equal(store.urls.alias, store.urls.sample);
});

test('one cache read error activates a store-wide cooldown without deleting the existing body', async t => {
  const f = fixture(t, {seed: payload, failReadOnce: true});
  const store = f.newStore();
  await store.prepare(['sample']);
  assert.match(store.cache.warning ?? '', /未能完整缓存/);
  assert.equal(await store.cache.get(hash), null);
  assert.equal(await store.cache.put(hash, payload.buffer, row.mime, 'test'), false);
  assert.deepEqual(f.bodies.get(cacheKey), payload);
  const restarted = f.newStore([]);
  await restarted.prepare(['sample']);
  assert.equal(restarted.metrics.cacheHits, 1);
  assert.deepEqual(f.requests, ['default']);
});

test('probe preserves behavior, tracks transport and cache outcomes and restores the methods', async t => {
  const f = fixture(t);
  const store = f.newStore(), originalPrepare = store.prepare;
  const storage = class { async open(_name: string) { throw new DOMException('test quota', 'QuotaExceededError'); } };
  const originalOpen = storage.prototype.open;
  f.set('CacheStorage', storage);
  const page = {qaAssetStore: store, qaReady: {state: {kind: 'load'}}, qaView: {}} as any;
  f.set('window', page);
  installLoadIO({fromNavigation: true});
  await assert.rejects(new storage().open('sc2-resource-bytes-v1'), {name: 'QuotaExceededError'});
  await assert.rejects(new storage().open('player-save-cache'), {name: 'QuotaExceededError'});
  page.qaBindLoadIO();
  await store.prepare(['sample', 'alias']);
  page.qaMarkLoadIOShop();
  store.metrics.files++;
  const data = page.qaFinishLoadIO({intervals: true});
  assert.deepEqual(data.startup['CacheStorage.open'].outcomes, {QuotaExceededError: 1});
  assert.deepEqual(data.intervals[0].result, {name: 'QuotaExceededError', message: 'test quota'});
  assert.equal(data.hashes, 1);
  assert.equal(data.uniqueBytes, payload.length);
  assert.equal(data.metrics.files, 1);
  assert.equal(data.metrics.downloadBytes, payload.length);
  assert.deepEqual(data.results['cache.get'].outcomes, {miss: 1});
  assert.deepEqual(data.results['cache.put'].outcomes, {true: 1});
  assert.deepEqual(data.results.assetBody.outcomes, {ok: 1});
  assert.equal(store.prepare, originalPrepare);
  assert.equal(storage.prototype.open, originalOpen);
  assert.equal(Object.hasOwn(page, 'qaFinishLoadIO'), false);
});

test('profile analysis aligns monotonic clocks and chooses the long task just before the first false write', () => {
  const root = {functionName: '(root)', url: '', lineNumber: -1, columnNumber: -1};
  const sample = {functionName: 'compile', url: 'game.js', lineNumber: 2, columnNumber: 7};
  const capture = {anchor: {pageMs: 1000, cdpUs: 5000000, uncertaintyMs: 1}, profile: {
    startTime: 5005000, endTime: 6500000, timeDeltas: [95000, 700000, 700000], samples: [2, 2, 1],
    nodes: [{id: 1, callFrame: root, children: [2]}, {id: 2, callFrame: sample}]}};
  const io = {shopAt: 3000, longTasks: [{start: 1050, end: 1750}, {start: 1800, end: 2490}], intervals: [
    {phase: 'load', label: 'cache.put', result: 'false', start: 1100, end: 1762},
  ]};
  const observed = summarizeLoadCPU(capture, io);
  assert.equal(observed.selectedBy, 'before-first-cache-false');
  assert.deepEqual(observed.task, {start: 1050, end: 1750});
  assert.deepEqual(observed.stacks[0].stack, [{name: 'compile', url: 'game.js', line: 3, column: 8}]);
  assert.equal(observed.stacks[0].sampledWallMs, 700);
  assert.deepEqual(observed.leaves, [{name: 'compile', sampledWallMs: 700, samples: 2}]);
  const wrongClock = {...capture, anchor: {...capture.anchor, cdpUs: 8000000}};
  assert.match(summarizeLoadCPU(wrongClock, io).clockError ?? '', /does not align/);
});

test('readiness CPU sampling starts only when armed and stops once without touching the renderer', async () => {
  const calls: string[] = [];
  const client = {send: async (name: string) => {
    calls.push(name);
    if (name === 'Performance.getMetrics') return {metrics: [{name: 'Timestamp', value: 5}]};
    if (name === 'Profiler.stop') return {profile: {}};
    return {};
  }, detach: async () => {calls.push('detach');}};
  const page = {context: () => ({newCDPSession: async () => client}), evaluate: async (fn: () => unknown) => fn()};
  const stop = await armLoadCPU(page);
  assert.deepEqual(calls, ['Performance.enable', 'Profiler.enable', 'Profiler.setSamplingInterval',
    'Performance.getMetrics', 'Profiler.start']);
  assert.equal((await stop('shop-ready')).reason, 'shop-ready');
  assert.equal((await stop('duplicate')).reason, 'shop-ready');
  assert.deepEqual(calls.slice(-2), ['Profiler.stop', 'detach']);
});
