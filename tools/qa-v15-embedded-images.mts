// Browser-free replay of the official Protoss archive's required GLB texture requests.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {open, readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {gunzipSync} from 'node:zlib';
import * as THREE from 'three';
import {RunSession} from '../src/app/run-session';
import {battleScenePreload, type BattleSceneScope} from '../src/app/battle-scene-preload';
import {HttpAssetStore, httpStore, loadHttpAssets, type HttpAssetManifest, type HttpAssetRecord} from '../src/assets/http-store';
import {configurePlatformAssetUrl} from '../src/assets/manifest';
import {campaignTerrain, chooseCampaignMap, MAP_THEMES} from '../src/data/campaign-map';
import {RESCUE_PRESENTATION} from '../src/data/economy';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {saveGraphics} from '../src/platform/graphics-profile';
import {ManagedGLTFLoader} from '../src/render/loaders/managed-textures';
import {restoreSc2Materials} from '../src/render/loaders/sc2-materials';
import {gltfImageIdentities} from '../src/render/loaders/gltf-image-identities';
import {displayAssetModelKey, displayLoadModelKey} from '../src/render/materials/elite-visual';
import {UNIT_MATERIAL_CATALOG} from '../src/render/materials/unit-material-catalog';
import {loadUnitMaterialGltf, preparedUnitMaterial} from '../src/render/materials/unit-material-loader';
import {createUnitMaterialSurface} from '../src/render/materials/unit-material-batch';
import {sharedMaterialTextures} from '../src/render/materials/shared-textures';
import {BattleRenderer} from '../src/render/scene/battle-renderer';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';
import {World} from '../src/simulation/world';
import type {CombatUnitType as UnitType, Race} from '../src/data/races';
import {originalEmbeddedImageSharing} from './fixtures/v15-embedded-image-sharing-20261207';
import {originalEmbeddedBitmapSharing} from '../src/render/loaders/original-embedded-bitmaps';

const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const [directory, edition, ...flags] = process.argv.slice(2);
const sample = flags.includes('--sample');
const [variant, ...extra] = flags.filter(flag => flag !== '--sample');
assert.ok(!extra.length && new Set(flags).size === flags.length);
assert.ok(directory && (edition === 'main' || edition === 'compact'));
const packed = edition === 'compact';
assert.ok(variant === undefined || edition === 'main' && ['--candidate', '--bitmaps'].includes(variant));
const sharing = variant === '--candidate' ? originalEmbeddedImageSharing() : variant === '--bitmaps' ? originalEmbeddedBitmapSharing() : undefined;
const read = (name: string) => readFile(path.join(directory, name));
const release = JSON.parse((await read('web-release.json')).toString());
assert.equal(release.appBuildId, '2f3f5819d403814759086fd82072f175e0e6ad781573a6090f9dbac0a9fb3f19');
assert.equal(release.runSchema, 32);
assert.equal(Boolean(release.packedWorker), packed);
const manifest: HttpAssetManifest = JSON.parse((await read(release.manifest)).toString());
assert.equal(manifest.release, release.release);
assert.ok((await read('index.html')).toString().includes(release.manifest));

type PackIndex = Record<string, [string, number, number, string, boolean]>;
const packIndex: PackIndex = {};
if (packed) {
  const html = (await read('index.html')).toString();
  const script = html.match(/<script type="module"[^>]*src="\.\/([^" ]+\.js)"/)?.[1];
  assert.ok(script);
  const index = (await read(script)).toString().match(/sites-pack-index\.[a-f0-9]{20}\.js/)?.[0];
  assert.ok(index);
  const self = {} as {SC2_PACK_INDEX: PackIndex};
  runInNewContext((await read(index)).toString(), {self});
  Object.assign(packIndex, self.SC2_PACK_INDEX);
  const entry = 'assets/sc2-entry.' + release.compressedEntrySha256.slice(0, 16) + '.js.gz';
  const packedEntry = await read(entry);
  assert.equal(sha(packedEntry), release.compressedEntrySha256);
  const program = gunzipSync(packedEntry).toString();
  const compiledProfiles = new Set([...program.matchAll(/glbSha256:[`"']([a-f0-9]{64})[`"']/g)].map(match => match[1]));
  const proof = JSON.parse((await read('compressed-resource-provenance.json')).toString());
  assert.equal(proof.packedRelease, release.release);
  assert.equal(proof.sourceRelease, release.sourceWebRelease);
  for (const [key, profile] of Object.entries(UNIT_MATERIAL_CATALOG)) {
    const id = 'model.' + key, row = manifest.assets[id];
    if (!row || row.sha256 === profile.glbSha256) continue;
    assert.equal(proof.sources[id]?.sha256, profile.glbSha256, id);
    assert.ok(compiledProfiles.has(row.sha256), 'No corresponding compiled packed profile: ' + id);
    profile.glbSha256 = row.sha256;
  }
}

async function readModel(row: HttpAssetRecord) {
  const name = row.url.replace(/^\.\//, '');
  const entry = packIndex[name];
  let bytes: Buffer;
  if (entry) {
    const [bundle, start, length] = entry;
    const handle = await open(path.join(directory, 'assets', bundle), 'r');
    try {
      bytes = Buffer.alloc(length);
      assert.equal((await handle.read(bytes, 0, length, start)).bytesRead, length);
    } finally {
      await handle.close();
    }
    if (bytes[0] === 31 && bytes[1] === 139) bytes = gunzipSync(bytes);
  } else bytes = await read(name);
  assert.equal(bytes.length, row.bytes);
  assert.equal(sha(bytes), row.sha256);
  return bytes;
}

// Use the exact saved archive, without launching the shared driver or writing a fixture.
const driver = await readFile(new URL('./qa-v15-formal-baseline.mts', import.meta.url), 'utf8');
const fixtureSource = driver.slice(driver.indexOf('const fixtureIdentity:'), driver.indexOf('async function archive('));
assert.ok(fixtureSource.includes('function rebuildFixture'));
const fixture = new Function('assert', 'RunSession', 'campaignTerrain', 'chooseCampaignMap', 'writeArchive',
  'applyPsionic', 'World', 'sha', stripTypeScriptTypes(fixtureSource) + '\nreturn rebuildFixture("protoss");')(
  assert, RunSession, campaignTerrain, chooseCampaignMap, writeArchive, applyPsionic, World, sha) as Buffer;
const snapshot = readArchive(fixture.toString()).bundle.run!;
assert.equal(snapshot.state.phase, 'reward');
assert.equal(snapshot.state.stage, 2);
assert.ok(snapshot.config.campaignMap);
const mapRecipe = snapshot.config.campaignMap;
const placements = new Set(campaignTerrain(mapRecipe).definition.placements.map(place => place.assetId));
const mapModels = MAP_THEMES[mapRecipe.theme].props.filter(id => placements.has(id));
let externalMapImages = 0;
for (const id of mapModels) {
  const row = manifest.assets[id];
  assert.ok(row);
  const bytes = await readModel((packed ? row.variants?.low : undefined) ?? row);
  const scene = JSON.parse(bytes.toString());
  for (const image of scene.images ?? []) {
    assert.ok(image.bufferView === undefined && image.uri.startsWith('sc2asset:'), id);
    externalMapImages++;
  }
}

type Route = 'unit' | 'sc2' | 'plain';
const models: {id: string; route: Route; batched: boolean; phase: string}[] = [];
const gpu = new Map<string, object>();
let phase = 'initial';
const add = (key: string, route: Route, batched = false) => {
  const id = 'model.' + key;
  assert.ok(manifest.assets[id], id);
  models.push({id, route, batched, phase});
};
const rescue = (race: Race) => {
  const {workerModel, carrierModel, carrierDeathModel, carrierBirthModel} = RESCUE_PRESENTATION[race];
  if (rescueReady) return;
  rescueReady = true;
  for (const key of [workerModel, workerModel + '.death']) { add(key, 'unit'); gpu.set(key, {}); }
  for (const key of [carrierModel, carrierDeathModel, carrierBirthModel]) if (key) add(key, 'sc2');
};
let rescueReady = false;
const view = {
  gpu,
  prepareArmedFortAssets: async (_: unknown, keys: Set<string>) => assert.equal(keys.size, 0),
  prepareRescueAssets: rescue,
  prepareMissionAssets: async (scope: BattleSceneScope) => {
    const plan = battleScenePreload(scope);
    if (plan.hive) { add('hatchery.death', 'sc2'); add('hive', 'plain'); }
    add('fun-props', 'plain');
    for (const key of [...plan.workers, ...plan.buildings, ...plan.deaths.map(key => key + '.death')]) {
      if (!gpu.has(key)) {add(key, 'unit'); gpu.set(key, {});}
    }
  },
  psionicScene: {prepare: async () => {}, prepareArchon: async () => {}},
  retainRequiredUnits: () => {},
  prepareCommonAssets: async (plan: {sources: string[]; heroes: string[]}) => { common = plan; },
  ensureUnitVariant: async (key: string, type: UnitType) => {
    key = displayLoadModelKey(key, type);
    if (gpu.has(key)) return true;
    if (key.startsWith('elite.')) await view.ensureUnitVariant(type, type);
    if (key.startsWith('elite.') && key.endsWith('.assault')) await view.ensureUnitVariant('viking.assault', 'viking');
    const asset = displayAssetModelKey(key);
    for (const suffix of ['', '.death', ...(type === 'tank' && !key.startsWith('hero.') ? ['.siege', '.morph'] : [])]) {
      if (manifest.assets['model.' + asset + suffix]) add(asset + suffix, 'unit', true);
    }
    gpu.set(key, {});
    return true;
  },
};
let common: {sources: string[]; heroes: string[]} | undefined;
rescue('protoss');
for (const type of ['zealot', 'zergling'] as const) await view.ensureUnitVariant(type, type);
for (const key of ['projectile.marauder', 'projectile.hydralisk', 'baneling']) add(key, 'sc2');
for (const key of ['loot.mineral', 'loot.gas', 'loot.large']) add(key, 'sc2');
for (const key of ['drone', 'egg', 'drone.death']) {add(key, 'unit'); gpu.set(key, {});}
phase = 'snapshot';
await BattleRenderer.prototype.prepareSnapshotAssets.call(view as unknown as BattleRenderer, snapshot);

function dimensions(bytes: Buffer, mime: string): [number, number] {
  if (mime === 'image/png') {
    assert.equal(bytes.toString('ascii', 12, 16), 'IHDR');
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  }
  assert.equal(mime, 'image/webp');
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  for (let at = 12; at + 8 < bytes.length;) {
    const kind = bytes.toString('ascii', at, at + 4), start = at + 8;
    if (kind === 'VP8X') return [1 + bytes.readUIntLE(start + 4, 3), 1 + bytes.readUIntLE(start + 7, 3)];
    if (kind === 'VP8L') {
      assert.equal(bytes[start], 0x2f);
      const frame = bytes.readUInt32LE(start + 1);
      return [1 + (frame & 0x3fff), 1 + ((frame >>> 14) & 0x3fff)];
    }
    if (kind === 'VP8 ') {
      assert.equal(bytes.readUIntBE(start + 3, 3), 0x9d012a);
      return [bytes.readUInt16LE(start + 6) & 0x3fff, bytes.readUInt16LE(start + 8) & 0x3fff];
    }
    const length = bytes.readUInt32LE(at + 4);
    at = start + length + length % 2;
  }
  throw Error('Unknown WebP frame');
}

type Image = {id: string; width: number; height: number; bytes: number; hash: string; key: string};
const decodes: Image[] = [];
const nativeSample = process.env.SC2_EMBEDDED_PNG_SAMPLE === '1' && edition === 'main' && !sharing;
const decodeSample: {key: string; data: string}[] = [];
const baselineBindings = new Map<string, number>();
const sharedBindings = new Map<string, number>();
const resident = new Set<Image>();
const liveWrappers = new Set<THREE.Texture>();
const semanticSignatures = [];
// Three r186 WebGLTextures.getTextureCacheKey. UV/rotation are per wrapper uniforms.
function cacheKey(t: THREE.Texture, anisotropy: number) {
  return [t.wrapS, t.wrapT, (t as THREE.Data3DTexture).wrapR ?? 0, t.magFilter, t.minFilter, anisotropy, t.internalFormat, t.format,
    t.type, t.generateMipmaps, t.premultiplyAlpha, t.flipY, t.unpackAlignment, t.colorSpace].join();
}
function estimate(t: THREE.Texture, im: Image) {
  let w = im.width, h = im.height, pixels = w * h;
  while (t.generateMipmaps && (w > 1 || h > 1)) {
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); pixels += w * h;
  }
  return pixels * 4;
}
function recordBinding(active: Set<THREE.Texture>, id: string, material: THREE.Material, role: string, texture: THREE.Texture) {
  active.add(texture);
  const im = texture.image as Image;
  if (!im?.key) return;
  semanticSignatures.push(JSON.stringify([id, material.name, role, im.key, cacheKey(texture, packed ? 1 : 8),
    texture.name, texture.channel, texture.rotation, texture.offset.toArray(), texture.repeat.toArray(),
    texture.center.toArray(), texture.matrixAutoUpdate, texture.matrix.toArray(), texture.userData]));
}

const origin = 'https://v15-embedded.invalid/';
const rowFor = (id: string) => httpStore()!.record(id);
const originalFetch = globalThis.fetch;
let loading = '';
Object.assign(globalThis, {
  self: globalThis,
  location: new URL(origin),
  document: {querySelector: () => ({content: release.manifest}), getElementById: () => ({querySelector: () => null}), dispatchEvent: () => {}},
  __SC2_PACKED_GRAPHICS__: packed,
  ProgressEvent: class ProgressEvent extends Event {},
  async createImageBitmap(blob: Blob, options: ImageBitmapOptions) {
    const bytes = Buffer.from(await blob.arrayBuffer()), mime = blob.type;
    const [width, height] = dimensions(bytes, mime), hash = sha(bytes);
    const image = {id: loading, width, height, bytes: bytes.length, hash, key: JSON.stringify([hash, mime, options])};
    if (nativeSample && (loading === 'model.adept' || loading === 'model.adept.death')) {
      decodeSample.push({key: image.key, data: bytes.toString('base64')});
    }
    decodes.push(image);
    return image;
  },
  async fetch(input: string | URL | Request, init?: RequestInit) {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.protocol === 'blob:') return originalFetch(input, init);
    assert.equal(url.origin + '/', origin);
    const id = url.pathname.slice(1);
    if (id === release.manifest) return Response.json(manifest);
    if (id === 'runtime-config.json') return Response.json({});
    const row = rowFor(id);
    assert.ok(row && id === loading, id);
    return new Response(new Blob([new Uint8Array(await readModel(row))], {type: row.mime}));
  },
});
// Skip menu I/O and external textures. Model bytes and every requested embedded Blob
// pass through the real parsers; these placeholders never substitute an embedded map.
HttpAssetStore.prototype.prepare = async () => {};
HttpAssetStore.prototype.idForUrl = url => url.startsWith(origin) ? url.slice(origin.length) : undefined;
if (packed) saveGraphics({tier: 'low', texture: 'low'});
await loadHttpAssets();
configurePlatformAssetUrl(id => manifest.assets[id] ? origin + id : null);
const external = new Map<string, THREE.Texture>();
sharedMaterialTextures.image = async url => {
  if (!external.has(url)) external.set(url, new THREE.Texture());
  return external.get(url)!.clone();
};
sharedMaterialTextures.cube = async () => new THREE.CubeTexture();

const route = [];
const skipped = [];
const sampleModels = new Set(['model.zealot', 'model.zealot.death', 'model.adept', 'model.adept.death']);
const replay = sample ? models.filter(model => sampleModels.has(model.id)) : models;
if (sample) assert.equal(replay.length, sampleModels.size);
for (const model of replay) {
  const {id, batched} = model;
  const before = decodes.length;
  loading = id;
  const row = rowFor(id);
  const loader = new ManagedGLTFLoader();
  if (sharing) loader.register(sharing);
  const gltf = model.route === 'unit' ? await loadUnitMaterialGltf(loader, origin + id, id.slice(6), batched) :
    model.route === 'sc2' ? await restoreSc2Materials(await loader.loadAsync(origin + id)) : await loader.loadAsync(origin + id);
  const active = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  gltf.scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) materials.add(m);
  });
  for (const material of materials) {
    if (!material.visible) continue;
    const surface = model.route === 'unit' && preparedUnitMaterial(material) ? createUnitMaterialSurface(material, 1) : undefined;
    const draw = surface?.material ?? material;
    for (const [role, texture] of Object.entries(draw)) if (texture instanceof THREE.Texture) recordBinding(active, id, material, role, texture);
    const prepared = preparedUnitMaterial(draw);
    if (prepared) {
      for (const [role, texture] of Object.entries(prepared.textures)) recordBinding(active, id, material, 'custom:' + role, texture);
      if (prepared.teamTexture) recordBinding(active, id, material, 'team', prepared.teamTexture);
    }
    surface?.texture.dispose();
  }
  // Non-native SC2 alpha/emissive layers live in shader closures rather than fields.
  if (!materials.size) skipped.push(id);
  if (model.route !== 'plain') for (const material of materials) {
    if (!material.visible || preparedUnitMaterial(material)) continue;
    for (const layer of material.userData.sc2?.layers ?? []) {
      if (layer.index === undefined) continue;
      const texture = await gltf.parser.getDependency('texture', layer.index);
      if (texture) recordBinding(active, id, material, 'layer:' + layer.role, texture);
    }
  }
  for (const texture of active) {
    const im = texture.image as Image;
    if (!im?.key) continue;
    resident.add(im);
    liveWrappers.add(texture);
    const key = cacheKey(texture, packed ? 1 : 8), byteSize = estimate(texture, im);
    baselineBindings.set(texture.source.uuid + ':' + key, byteSize);
    sharedBindings.set(im.key + ':' + key, byteSize);
  }
  const identities = gltfImageIdentities(manifest, row.sha256);
  route.push({...model, images: gltf.parser.json.images?.length ?? 0,
    baselineBitmapRequests: decodes.length - before, imageIdentities: identities?.filter(Boolean).length ?? 0});
}

const sum = <T,>(rows: Iterable<T>, size: (row: T) => number) => [...rows].reduce((n, row) => n + size(row), 0);
const rgba = (im: Image) => im.width * im.height * 4;
const unique = (rows: Iterable<Image>) => new Map([...rows].map(im => [im.key, im])).values();
const redundant = decodes.filter((im, i) => decodes.findIndex(other => im.key === other.key) !== i);
const packedSidecars = decodes.filter(im => manifest.gpuTextures?.[im.hash]);
const pngSample = nativeSample ? JSON.parse(execFileSync('python', ['-c', `
import base64, hashlib, io, json, statistics, sys, time
from PIL import Image
rows = [(row['key'], base64.b64decode(row['data'])) for row in json.load(sys.stdin)]
def sample(shared):
    started = time.perf_counter()
    cache, pixels = {}, []
    for key, blob in rows:
        if not shared or key not in cache:
            with Image.open(io.BytesIO(blob)) as image:
                cache[key] = image.convert('RGBA').tobytes()
        pixels.append(cache[key])
    elapsed = (time.perf_counter() - started) * 1000
    return elapsed, [hashlib.sha256(pixel).hexdigest() for pixel in pixels]
samples = [[], []]
for order in [(0, 1), (1, 0), (0, 1), (1, 0)]:
    pair = {}
    for shared in order:
        elapsed, hashes = sample(shared)
        samples[shared].append(elapsed)
        pair[shared] = hashes
    assert pair[0] == pair[1]
print(json.dumps({'requests': len(rows), 'unique': len(set(key for key, _ in rows)),
  'rgbaIdentical': True, 'controlMedianMs': statistics.median(samples[0]), 'sharedMedianMs': statistics.median(samples[1])}))
`], {input: JSON.stringify(decodeSample), encoding: 'utf8', windowsHide: true})) : undefined;
console.log(JSON.stringify({edition, variant: variant ?? 'control', sample, fixture: sha(fixture), release: release.release, map: snapshot.config.campaignMap,
  modelParses: route.length, distinctModels: new Set(route.map(r => r.id)).size,
  glbImagesDeclared: sum(route, r => r.images), initialized: route.filter(r => r.phase === 'initial').length,
  externalMapModels: mapModels.length, externalMapImages,
  packedRecognizedImages: sum(route, r => r.imageIdentities), packedSidecarFallbackBitmaps: packedSidecars.length,
  commonSourceEffects: common?.sources.length, skipped,
  materialSignature: sha(Buffer.from(semanticSignatures.sort().join('\n'))), independentWrappers: liveWrappers.size,
  pngSample,
  decodeOptions: [...new Set(decodes.map(im => JSON.parse(im.key)[2]).map(options => JSON.stringify(options)))],
  decoded: {actualBitmapRequests: decodes.length, unique: [...unique(decodes)].length, encodedBytes: sum(decodes, im => im.bytes),
    redundantEncodedBytes: sum(redundant, im => im.bytes), rgbaBytes: sum(decodes, rgba), uniqueRgbaBytes: sum(unique(decodes), rgba)},
  resident: {images: resident.size, unique: [...unique(resident)].length, rgbaBytes: sum(resident, rgba),
    uniqueRgbaBytes: sum(unique(resident), rgba), rendererAllocations: baselineBindings.size,
    sharedRendererAllocations: sharedBindings.size, potentialGpuBytes: sum(baselineBindings.values(), n => n),
    sharedPotentialGpuBytes: sum(sharedBindings.values(), n => n)},
  largestRedundant: redundant.sort((a,b) => rgba(b)-rgba(a)).slice(0, 5).map(({id, width, height, hash}) =>
    ({id, width, height, hash: hash.slice(0,12), same: [...new Set(decodes.filter(im=>im.hash===hash).map(im=>im.id))]})),
  route: process.env.SC2_EMBEDDED_VERBOSE === '1' ? route : undefined}, null, 2));
