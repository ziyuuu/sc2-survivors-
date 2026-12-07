// Set SC2_QA_PCM_ORIGINAL_ROOT to the original formal web root, then run
// node --import tsx --test tools/qa-v15-original-audio-pcm-alias.test.mjs
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test, {after} from 'node:test';
import {fileURLToPath} from 'node:url';
import {RunSession} from '../src/app/run-session.ts';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map.ts';
import {World} from '../src/simulation/world.ts';
import {SOUND_DATA, SoundVariation} from '../src/render/effects/audio-source-data.ts';
import {configurePlatformAssetUrl} from '../src/assets/manifest.ts';
import {loadHttpAssets, httpStore} from '../src/assets/http-store.ts';

const root = process.env.SC2_QA_PCM_ORIGINAL_ROOT;
assert.ok(root, 'Set SC2_QA_PCM_ORIGINAL_ROOT to the verified original formal web root');
const read = async file => JSON.parse(await fs.readFile(path.join(root, file), 'utf8'));
const release = await read('web-release.json');
const manifest = await read(release.manifest);
assert.equal(manifest.release, release.release);
const names = ['sc2.source.94b1f3b5e495488e61a6253c', 'sc2.source.669b5ea05d1ed4f082feb97d'];
const rows = names.map(id => manifest.assets['audio.' + id]);
assert.equal(rows[0].sha256, rows[1].sha256);
assert.equal(rows[0].url, rows[1].url);
const target = rows[0].url;
assert.match(target, /^assets\/[a-f0-9]{64}\.wav$/);
const wav = await fs.readFile(path.join(root, target));
assert.equal(createHash('sha256').update(wav).digest('hex'), rows[0].sha256);

const before = process.env.SC2_V15_PCM_ALIAS === 'before';
if (!before) {
  const relative = 'src/render/effects/audio.ts', url = new URL('../' + relative, import.meta.url);
  const patch = fileURLToPath(new URL('./v15-original-audio-pcm-alias.patch', import.meta.url));
  const temp = await fs.realpath(os.tmpdir());
  const scratch = await fs.mkdtemp(path.join(temp, 'sc2-v15-pcm-'));
  let candidate;
  try {
    const copy = path.join(scratch, relative);
    await fs.mkdir(path.dirname(copy), {recursive: true});
    await fs.copyFile(url, copy);
    execFileSync('git', ['apply', patch], {cwd: scratch, windowsHide: true});
    candidate = stripTypeScriptTypes(await fs.readFile(copy, 'utf8'), {mode: 'transform'});
  } finally {
    const target = await fs.realpath(scratch);
    assert.equal(path.dirname(target), temp);
    assert.match(path.basename(target), /^sc2-v15-pcm-[a-zA-Z0-9]+$/);
    await fs.rm(target, {recursive: true});
  }
  const hook = registerHooks({load(id, context, next) {
    return id === url.href ? {format: 'module', source: candidate, shortCircuit: true} : next(id, context);
  }});
  after(() => hook.deregister());
}
const {AudioEffects} = await import('../src/render/effects/audio.ts');

function pcm16(bytes) {
  const file = Buffer.from(bytes);
  assert.equal(file.toString('ascii', 0, 4), 'RIFF');
  let channels = 0, width = 0;
  for (let offset = 12; offset + 8 <= file.length;) {
    const chunk = file.toString('ascii', offset, offset + 4), size = file.readUInt32LE(offset + 4), start = offset + 8;
    if (chunk === 'fmt ') {
      assert.equal(file.readUInt16LE(start), 1);
      channels = file.readUInt16LE(start + 2); width = file.readUInt16LE(start + 12);
    }
    if (chunk === 'data') {
      assert.equal(width, channels * 2);
      const pcm = Float32Array.from({length: size / 2}, (_, index) => file.readInt16LE(start + index * 2) / 32768);
      return {length: size / width, numberOfChannels: channels, pcm};
    }
    offset = start + size + (size & 1);
  }
  throw Error('Missing PCM in formal fixture');
}

let generation = 0;
async function fixture(t, {packed = false, manual = false} = {}) {
  const origin = 'https://pcm-alias-' + (++generation) + '.invalid';
  const pending = [], starts = [], saved = new Map(), fetch = globalThis.fetch;
  const set = (key, value) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
  };
  set('__SC2_PACKED_GRAPHICS__', packed);
  set('location', new URL(origin));
  set('document', {querySelector: () => ({content: 'manifest.json'}), getElementById: () => ({querySelector: () => null}), dispatchEvent() {}});
  set('fetch', async (input, init) => {
    const url = new URL(input);
    if (url.protocol === 'blob:') return fetch(url, init);
    assert.equal(url.origin, origin);
    if (url.pathname === '/manifest.json') return Response.json({version: 1, release: release.release,
      assets: Object.fromEntries(names.map((id, index) => ['audio.' + id, rows[index]]))});
    if (url.pathname === '/runtime-config.json') return Response.json({});
    assert.equal(url.pathname, '/' + target);
    return new Response(wav);
  });
  await loadHttpAssets();
  const store = httpStore();
  await store.prepare(names.map(id => 'audio.' + id));
  t.after(() => {
    for (const url of new Set(Object.values(store.urls))) URL.revokeObjectURL(url);
    configurePlatformAssetUrl(null);
    for (const [key, descriptor] of saved) if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  });
  const audio = new AudioEffects();
  let decodes = 0;
  const connect = node => node;
  audio.context = {state: 'running', currentTime: 1,
    decodeAudioData(bytes) {
      decodes++;
      const samples = pcm16(bytes);
      return manual ? new Promise(resolve => pending.push(() => resolve(samples))) : Promise.resolve(samples);
    },
    createBufferSource() {return {playbackRate: {value: 1}, connect, disconnect() {},
      start() {starts.push(this.buffer);}, stop() {this.onended?.();}};},
    createGain: () => ({connect, disconnect() {}, gain: {value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}}}),
  };
  return {audio, pending, starts, get decodes() {return decodes;}};
}

test('verified original aliases decode once and retain one PCM allocation', async t => {
  const f = await fixture(t);
  for (const id of names) await f.audio.ensureDecoded(id);
  assert.equal(f.decodes, 1);
  const [first, second] = names.map(id => f.audio.buffers.get(id));
  assert.equal(first, second);
  assert.deepEqual(first.pcm, pcm16(wav).pcm);
  assert.equal(f.audio.pcmBytes(), first.pcm.byteLength);
});

test('two cold aliases may decode in parallel but publish one resident waveform', async t => {
  const f = await fixture(t, {manual: true});
  const decoding = Promise.all(names.map(id => f.audio.ensureDecoded(id)));
  for (let turn = 0; turn < 20 && f.pending.length < 2; turn++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.pending.length, 2);
  f.pending[1](); f.pending[0]();
  await decoding;
  assert.equal(f.audio.buffers.get(names[0]), f.audio.buffers.get(names[1]));
});

test('same-page continuation retains the prepared sample for its first selected bank', async t => {
  const f = await fixture(t);
  for (const id of names) await f.audio.ensureDecoded(id);
  // The route witness targets one real bank and its fresh first selection.
  const {audio} = f;
  const bank = 'melee:SiegeTank_AttackImpact';
  const primary = new SoundVariation().sample(bank, SOUND_DATA.banks[bank]).asset;
  assert.ok(names.includes(primary));
  audio.native.ensureAsset = undefined; // Keep this focused test to the selected voice, apart from other previews.
  const map = chooseCampaignMap(529);
  const world = new World({seed: 529, race: 'terran', difficulty: 'easy', terrain: campaignTerrain(map)});
  world.starship.enabled = true;
  const session = new RunSession(world, null, {savedAt: 0, notice: '', run: null, memoryOnly: true});
  const ticket = session.prepareNewRun('terran', 'easy', world.permanentProfile.activePresetFor('terran'), null, map);
  assert.ok(session.commitNewRun(ticket.id, 'qa', 'qa'));
  assert.equal(world.phase, 'battle');
  const runId = world.runId;
  session.keepRun(); audio.resumeAt(world);
  assert.ok(session.hasLiveContinuation);
  assert.ok(session.resume()); audio.resumeAt(world);
  assert.equal(world.phase, 'battle');
  assert.equal(world.runId, runId);
  const voice = audio.playBank({bank, priority: 3});
  assert.equal(f.starts.length, 1);
  assert.deepEqual(voice.source.buffer.pcm, pcm16(wav).pcm);
  assert.equal(f.decodes, 1);
  audio.reset();
});

test('compact PCM residency policy and logical bank buffers keep their existing path', async t => {
  const f = await fixture(t, {packed: true});
  for (const id of names) await f.audio.ensureDecoded(id);
  assert.equal(f.decodes, 2);
  assert.notEqual(f.audio.buffers.get(names[0]), f.audio.buffers.get(names[1]));
});
