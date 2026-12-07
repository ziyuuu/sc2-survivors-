import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {HttpAssetStore} from '../src/assets/http-store.ts';
import {NativeSoundPlayer} from '../src/render/effects/native-sound-player.ts';
import {SOUND_DATA} from '../src/render/effects/audio-source-data.ts';
import {retireDecodedNativeAudioInputs} from './fixtures/v15-flagship-decoded-audio-inputs.mjs';

const bank = 'melee:SiegeTank_AttackImpact';
const sample = SOUND_DATA.banks[bank].samples[0];
const id = 'audio.' + sample.asset;
const alias = 'audio.sc2.source.qa-alias';

async function fixture(t, {aliasId = alias, mime = 'audio/wav', prepareAlias = true} = {}) {
  const wave = new Uint8Array([1, 3, 5, 7]);
  const sha256 = createHash('sha256').update(wave).digest('hex');
  const row = {url: 'assets/' + sha256 + '.wav', bytes: wave.length, mime, sha256};
  const store = new HttpAssetStore({
    version: 1, release: 'test', assets: {[id]: row, [aliasId]: row},
  }, 'https://flagship.invalid/', () => {
    throw Error('Unexpected network read');
  });
  store.cache.get = async key => {
    assert.equal(key, sha256);
    return wave.slice().buffer;
  };
  await store.prepare(prepareAlias ? [id, aliasId] : [id]);
  t.after(() => {
    for (const url of new Set(Object.values(store.urls))) URL.revokeObjectURL(url);
  });
  const decoded = id => [id.slice(6), {length: 2, numberOfChannels: 1}];
  const buffers = new Map([decoded(id), decoded(aliasId)]);
  const audio = {buffers, preparedSamples: new Set(buffers.keys()), decodedJobs: new Map()};
  return {store, audio, wave, sha256};
}

test('a fully decoded WAV stays playable after its verified shared input is retired', async t => {
  const {store, audio, wave} = await fixture(t);
  const url = store.urls[id], selected = audio.buffers.get(sample.asset);
  const starts = [], connect = node => node;
  const context = {
    state: 'running', currentTime: 1,
    createBufferSource() {
      return {playbackRate: {}, connect, disconnect() {}, start() {starts.push(this.buffer);}, stop() {}};
    },
    createGain: () => ({gain: {value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}}, connect, disconnect() {}}),
  };
  const player = new NativeSoundPlayer(() => context, () => ({}), audio.buffers);
  Object.assign(player, {ensureAsset: key => {
    assert.ok(audio.buffers.has(key), 'PCM must be resident for immediate playback');
    return Promise.resolve();
  }});
  // Ensure preview variants do not initiate any encoded reads in this first-cue test.
  for (const variant of player.previewAssets(bank)) {
    if (!audio.buffers.has(variant)) audio.buffers.set(variant, selected);
  }
  assert.equal(url, store.urls[alias]);
  const dryRun = retireDecodedNativeAudioInputs(store, audio);
  assert.deepEqual(dryRun, {groups: 1, ids: 2, bytes: wave.length, skipped: null});
  assert.equal(store.memoryReport().residentBlobBytes, wave.length);
  assert.deepEqual(retireDecodedNativeAudioInputs(store, audio, {apply: true}), dryRun);
  assert.equal(store.memoryReport().residentBlobBytes, 0);
  assert.equal(store.urls[id], undefined);
  assert.equal(store.urls[alias], undefined);
  await assert.rejects(fetch(url));
  assert.ok(player.play({bank, priority: 2}, false, sample));
  assert.deepEqual(starts, [selected]);
  await store.prepare([id]);
  assert.notEqual(store.urls[id], url);
  assert.deepEqual(new Uint8Array(await (await fetch(store.urls[id])).arrayBuffer()), wave);
  assert.equal(store.metrics.cacheHits, 2);
});

test('retain a shared wave when an unprepared alias has no resident PCM', async t => {
  const {store, audio} = await fixture(t, {prepareAlias: false});
  audio.buffers.delete(alias.slice(6));
  assert.equal(retireDecodedNativeAudioInputs(store, audio, {apply: true}).bytes, 0);
  assert.ok(store.urls[id]);
});

test('do not revoke an input shared with another consumer or an Ogg asset', async t => {
  const nonAudio = await fixture(t, {aliasId: 'music.qa'});
  const ogg = await fixture(t, {mime: 'audio/ogg'});
  for (const {store, audio} of [nonAudio, ogg]) {
    assert.equal(retireDecodedNativeAudioInputs(store, audio, {apply: true}).bytes, 0);
    assert.ok(store.urls[id]);
  }
});

test('keep inputs during decode, prefetch or a disk-cache warning', async t => {
  const {store, audio, sha256} = await fixture(t);
  const url = store.urls[id];
  audio.decodedJobs.set(sample.asset, {});
  assert.equal(retireDecodedNativeAudioInputs(store, audio, {apply: true}).skipped, 'decoding');
  audio.decodedJobs.clear();
  store.prefetching.set(sha256, Promise.resolve(true));
  assert.equal(retireDecodedNativeAudioInputs(store, audio, {apply: true}).skipped, 'prefetching');
  store.prefetching.clear();
  store.cache.warning = 'disk failure';
  assert.equal(retireDecodedNativeAudioInputs(store, audio, {apply: true}).skipped, 'disk-cache-warning');
  assert.equal(store.urls[id], url);
  assert.equal(retireDecodedNativeAudioInputs(store, audio, {apply: true, confirmedDiskHashes: new Set()}).bytes, 0);
  assert.ok(retireDecodedNativeAudioInputs(store, audio, {apply: true, confirmedDiskHashes: new Set([sha256])}).bytes > 0);
});
