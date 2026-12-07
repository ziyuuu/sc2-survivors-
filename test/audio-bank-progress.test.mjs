import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';

const {AudioEffects} = await import('../src/render/effects/audio.ts');
const {SOUND_DATA} = await import('../src/render/effects/audio-source-data.ts');
const {httpStore, loadHttpAssets} = await import('../src/assets/http-store.ts');
const {configurePlatformAssetUrl} = await import('../src/assets/manifest.ts');
const {ASSET_REQUEST_TIMEOUT, waitForAssetProgress} = await import('../src/assets/preparation-wait.ts');

const required = ['audio.alert', 'audio.sc2.scv.ready'];
const bank = 'melee:Marine_AttackLaunch', absentBank = 'melee:Marine_AttackImpact';
const soundIds = [...new Set([...required, ...SOUND_DATA.banks[bank].samples.map(sample => 'audio.' + sample.asset)])];
assert.ok(soundIds.length >= 6);
const assets = {}, byPath = new Map();
for (const id of soundIds) {
  const data = Buffer.from(id), sha256 = createHash('sha256').update(data).digest('hex');
  const url = 'assets/' + sha256 + '.mp3';
  assets[id] = {url, bytes: data.length, sha256, mime: 'audio/mpeg'};
  byPath.set('/' + url, {id, data});
}
const manifest = {version: 1, release: 'audio-progress-test', assets};
let fixtureNumber = 0;

const flush = async () => {
  for (let turn = 0; turn < 80; turn++) await Promise.resolve();
};

async function fixture(t) {
  t.mock.timers.enable({apis: ['setTimeout']});
  const origin = 'https://audio-progress-' + (++fixtureNumber) + '.invalid';
  const requested = [], nativeFetch = globalThis.fetch, originals = new Map();
  const set = (key, value) => {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
  };
  set('__SC2_PACKED_GRAPHICS__', false);
  set('location', new URL(origin));
  set('document', {
    querySelector: () => ({content: 'asset-manifest.json'}),
    getElementById: () => ({innerHTML: '', querySelector: () => null}),
    dispatchEvent() {},
  });
  // Hash the real fixture bytes deterministically on the test thread.
  t.mock.method(crypto.subtle, 'digest', async (algorithm, bytes) => {
    assert.equal(algorithm, 'SHA-256');
    return Uint8Array.from(createHash('sha256').update(Buffer.from(bytes)).digest()).buffer;
  });
  set('fetch', async (input, init) => {
    const url = new URL(input);
    if (url.protocol === 'blob:') return nativeFetch(url, init);
    assert.equal(url.origin, origin);
    if (url.pathname === '/asset-manifest.json') return Response.json(manifest);
    if (url.pathname === '/runtime-config.json') return Response.json({});
    const entry = byPath.get(url.pathname);
    assert.ok(entry, url.pathname);
    return new Promise(resolve => requested.push({...entry, signal: init.signal, resolve, responded: false}));
  });
  await loadHttpAssets();
  const store = httpStore();
  assert.equal(store.base, origin + '/');
  t.after(() => {
    for (const url of new Set(Object.values(store.urls))) URL.revokeObjectURL(url);
    configurePlatformAssetUrl(null);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const audio = new AudioEffects(), decoded = [];
  audio.context = {decodeAudioData: async bytes => {
    decoded.push(Buffer.from(bytes).toString());
    return {length: 1, numberOfChannels: 1};
  }};
  async function respond(row, status = 200) {
    assert.ok(row && !row.responded);
    row.responded = true;
    row.resolve(new Response(row.data, {status}));
    await flush();
  }
  return {store, audio, decoded, requested, respond, tick: async ms => {t.mock.timers.tick(ms); await flush();}};
}

const empty = {combat: [], dialogue: []};
const ignoreProgress = () => {};
const notCancelled = () => false;

test('advancing batch verifies every file before decoding, even beyond 60 seconds', async t => {
  const f = await fixture(t);
  const entrance = f.audio.prepareBanks({combat: [bank], dialogue: []}, ignoreProgress, notCancelled, new AbortController().signal);
  void entrance.catch(() => {});
  await flush();
  assert.equal(f.requested.length, 4);
  await f.tick(20_000);
  await f.respond(f.requested[0]); await f.respond(f.requested[1]);
  assert.equal(f.store.metrics.files, 2);
  await f.tick(20_000);
  await f.respond(f.requested[2]); await f.respond(f.requested[3]);
  assert.equal(f.store.metrics.files, 4);
  await f.tick(25_000);
  assert.equal(f.decoded.length, 0);
  for (let index = 4; index < f.requested.length; index++) await f.respond(f.requested[index]);
  assert.equal(f.store.metrics.files, soundIds.length);
  await entrance;
  assert.equal(f.decoded.length, 3);
});

test('manifest absence and a true HTTP 404 fail and remain retryable', async t => {
  const f = await fixture(t);
  await assert.rejects(f.audio.prepareBanks({combat: [absentBank], dialogue: []}), /发行资源缺失/);
  assert.equal(f.requested.length, 0);
  const missing = assert.rejects(f.audio.prepareBanks(empty), /404/);
  await flush();
  await f.respond(f.requested[0]); await f.respond(f.requested[1], 404);
  await missing;
  assert.deepEqual(Object.keys(f.store.urls), [required[0]]);
  assert.deepEqual(f.decoded, []);
  const retry = f.audio.prepareBanks(empty);
  await flush();
  assert.equal(f.requested[2].id, required[1]);
  await f.respond(f.requested[2]);
  await retry;
  assert.deepEqual(f.decoded, required);
});

test('the stalled body keeps its own deadline after a different file advances', async t => {
  const f = await fixture(t);
  const failure = assert.rejects(f.audio.prepareBanks(empty, ignoreProgress, notCancelled, new AbortController().signal), /资源读取等待超时/);
  await flush();
  const stalled = f.requested[1];
  let completeBody;
  stalled.resolve({ok: true, arrayBuffer: () => new Promise(resolve => {completeBody = resolve;})});
  await flush();
  assert.equal(typeof completeBody, 'function');
  await f.tick(30_000);
  await f.respond(f.requested[0]);
  assert.equal(f.store.metrics.files, 1);
  await f.tick(30_000);
  await failure;
  assert.equal(stalled.signal.aborted, true);
  completeBody(Uint8Array.from(stalled.data).buffer);
  await flush();
  assert.deepEqual(f.decoded, []);
  assert.equal(f.store.urls[required[1]], undefined);
  const retry = f.audio.prepareBanks(empty);
  await flush();
  assert.equal(f.requested[2].id, required[1]);
  await f.respond(f.requested[2]);
  await retry;
  assert.deepEqual(f.decoded, required);
});

test('cancellation cannot decode after verified bytes finish late, and immediate retry shares that flight', async t => {
  const f = await fixture(t), control = new AbortController(), oldProgress = [];
  const failure = assert.rejects(f.audio.prepareBanks(empty, (...args) => oldProgress.push(args), notCancelled, control.signal), /已取消/);
  await flush();
  await f.respond(f.requested[0]);
  control.abort();
  await failure;
  assert.deepEqual(f.decoded, []);
  const retry = f.audio.prepareBanks(empty);
  await flush();
  assert.equal(f.requested.length, 2);
  await f.respond(f.requested[1]);
  await retry;
  assert.deepEqual(oldProgress, []);
  assert.deepEqual(f.decoded, required);
});

test('an idle watchdog ignores zero, duplicate and regressive reports, even with late settlement', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  let report, lateFailure;
  const failure = assert.rejects(waitForAssetProgress(callback => {
    report = callback;
    return new Promise((_, reject) => {lateFailure = reject;});
  }, '音效资源'), /音效资源等待超时/);
  t.mock.timers.tick(20_000);
  report(2);
  t.mock.timers.tick(20_000);
  report(0); report(1); report(2);
  t.mock.timers.tick(ASSET_REQUEST_TIMEOUT - 20_000);
  await failure;
  report(3);
  lateFailure(Error('late work rejection'));
  await flush();
  t.mock.timers.tick(ASSET_REQUEST_TIMEOUT);
});

test('a pre-aborted group starts no work, and a group with no reports times out', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const signal = AbortSignal.abort();
  await assert.rejects(waitForAssetProgress(() => assert.fail('started cancelled work'), '音效资源', undefined, signal), /已取消/);
  let complete;
  const work = new Promise(resolve => {complete = resolve;});
  const failure = assert.rejects(waitForAssetProgress(() => work, '音效资源'), /音效资源等待超时/);
  t.mock.timers.tick(ASSET_REQUEST_TIMEOUT);
  await failure;
  complete();
  await flush();
});
