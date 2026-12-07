import assert from 'node:assert/strict';
import test, {type TestContext} from 'node:test';
import {ClampToEdgeWrapping, DefaultLoadingManager, ImageBitmapLoader, LoadingManager, RGBAFormat, SRGBColorSpace, Texture, UnsignedByteType} from 'three';
import {WebGLProperties} from 'three/src/renderers/webgl/WebGLProperties.js';
import {WebGLTextures} from 'three/src/renderers/webgl/WebGLTextures.js';
import {GLTFLoader, type GLTFParser} from 'three/addons/loaders/GLTFLoader.js';
import {SharedImageSources} from '../src/render/loaders/shared-image-sources';
import {originalEmbeddedImageSharing} from './fixtures/v15-embedded-image-sharing-20261207';
import {originalEmbeddedBitmapSharing} from '../src/render/loaders/original-embedded-bitmaps';

type Register = ReturnType<typeof originalEmbeddedImageSharing>;
const picture = () => ({width: 16, height: 16, closed: false});
const decoded = () => {
  const texture = new Texture(picture());
  texture.needsUpdate = true;
  return texture;
};
function parser(register: Register, {
  byte = 1, mimeType = 'image/png', name = 'first', imageOrientation = 'none', isImageBitmapLoader = true,
  embedded = true, decode = async () => decoded(),
} = {}) {
  const textureLoader = {isImageBitmapLoader, options: {premultiplyAlpha: 'none', imageOrientation}};
  const fake = {
    json: {images: [{mimeType, extras: {name}, ...(embedded ? {bufferView: 0} : {uri: 'texture.png'})}]},
    textureLoader,
    loadImageSource: decode,
    getDependency: async (kind: string) => {assert.equal(kind, 'bufferView'); return Uint8Array.of(byte).buffer;},
  };
  register(fake as unknown as GLTFParser);
  return () => (fake as unknown as GLTFParser).loadImageSource(0, textureLoader as never);
}

test('concurrent identical bitmaps share a Source without sharing their material wrappers', async () => {
  const sources = new SharedImageSources(), register = originalEmbeddedImageSharing(sources);
  const [a, b] = await Promise.all([parser(register)(), parser(register, {name: 'second'})()]);
  assert.deepEqual(sources.metrics, {decodes: 1, reuses: 1});
  assert.notEqual(a, b);
  assert.equal(a.source, b.source);
  assert.deepEqual(a.userData, {name: 'first', mimeType: 'image/png'});
  assert.deepEqual(b.userData, {name: 'second', mimeType: 'image/png'});
  b.wrapS = ClampToEdgeWrapping;
  b.colorSpace = SRGBColorSpace;
  b.channel = 2;
  b.rotation = Math.PI / 4;
  b.offset.set(.3, .7);
  assert.equal(a.rotation, 0);
  assert.equal(a.channel, 0);
  assert.deepEqual(a.offset.toArray(), [0, 0]);
  assert.notEqual(a.colorSpace, b.colorSpace);
});

test('MIME, bitmap options and bytes must all match; URI and HTML image loaders retain their route', async () => {
  const sources = new SharedImageSources(), register = originalEmbeddedImageSharing(sources);
  const base = await parser(register)();
  for (const options of [{mimeType: 'image/webp'}, {imageOrientation: 'flipY'}, {byte: 2}, {embedded: false}, {isImageBitmapLoader: false}]) {
    const other = await parser(register, options)();
    assert.notEqual(base.source, other.source);
  }
  assert.deepEqual(sources.metrics, {decodes: 4, reuses: 0});
});

test('a failed decode cannot poison a concurrent healthy parser or a new parse', async () => {
  const sources = new SharedImageSources(), register = originalEmbeddedImageSharing(sources);
  const entered = Promise.withResolvers<void>(), failure = Promise.withResolvers<never>();
  const owner = parser(register, {decode: async () => {entered.resolve(); return failure.promise;}})();
  const rejected = assert.rejects(owner, /abort/);
  await entered.promise;
  const healthy = parser(register)();
  for (let i = 0; i < 100 && sources.metrics.reuses === 0; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(sources.metrics.reuses, 1);
  failure.reject(Error('abort'));
  await rejected;
  const recovered = await healthy;
  const a = await parser(register)(), b = await parser(register)();
  assert.notEqual(recovered.source, a.source);
  assert.equal(a.source, b.source);
  assert.deepEqual(sources.metrics, {decodes: 1, reuses: 2});
});

function threeTextureHarness() {
  let allocations = 0, deletions = 0, uploads = 0;
  const gl = {RGBA: 0x1908, UNSIGNED_BYTE: 0x1401, TEXTURE0: 0x84c0, TEXTURE_2D: 0x0de1,
    RGBA8: 0x8058, SRGB8_ALPHA8: 0x8c43, createTexture: () => ({id: ++allocations}),
    deleteTexture: () => {deletions++;}, generateMipmap: () => {}, texParameteri: () => {}, getParameter: () => 0,
  };
  const state = {bindTexture: () => {}, activeTexture: () => {}, pixelStorei: () => {}, texStorage2D: () => {},
    texSubImage2D: () => {uploads++;}};
  const properties = WebGLProperties(), info = {memory: {textures: 0}, render: {frame: 0}};
  const textures = {} as {setTexture2D(texture: Texture, slot: number): void};
  WebGLTextures.call(textures, gl, {has: () => false}, state, properties, {maxTextures: 16, maxTextureSize: 2048},
    {convert: (value: number) => value === RGBAFormat ? gl.RGBA : value === UnsignedByteType ? gl.UNSIGNED_BYTE : value}, info);
  return {use: (texture: Texture) => textures.setTexture2D(texture, 0),
    counts: () => ({allocations, deletions, uploads, live: info.memory.textures})};
}

test('Three keeps matching GPU storage through sibling disposal and re-entry, but can reupload', async () => {
  const register = originalEmbeddedImageSharing();
  const a = await parser(register)(), b = await parser(register)(), c = await parser(register)();
  b.rotation = Math.PI;
  b.channel = 1;
  c.colorSpace = SRGBColorSpace;
  const gl = threeTextureHarness();
  for (const texture of [a, b, c]) gl.use(texture);
  assert.deepEqual(gl.counts(), {allocations: 2, deletions: 0, uploads: 2, live: 2});
  a.dispose();
  assert.equal(gl.counts().live, 2);
  assert.equal(b.image.closed, false);
  const d = await parser(register)();
  gl.use(d);
  // App-level cloning marks the shared Source dirty. Same storage can be written again.
  assert.deepEqual(gl.counts(), {allocations: 2, deletions: 0, uploads: 3, live: 2});
  b.dispose(); d.dispose();
  assert.equal(gl.counts().live, 1);
  c.dispose();
  assert.deepEqual(gl.counts(), {allocations: 2, deletions: 2, uploads: 3, live: 0});
  const reloaded = await parser(register)();
  gl.use(reloaded);
  assert.equal(gl.counts().allocations, 3);
  reloaded.dispose();
  assert.equal(gl.counts().live, 0);
});

test('when the final wrapper becomes unreachable the weak cache permits GC and a fresh decode', {skip: !globalThis.gc}, async () => {
  const sources = new SharedImageSources(), register = originalEmbeddedImageSharing(sources);
  const weak = await (async () => {
    const texture = await parser(register)();
    texture.dispose();
    return new WeakRef(texture.source);
  })();
  let collected = false;
  for (let i = 0; i < 20 && !collected; i++) {
    await new Promise(resolve => setImmediate(resolve));
    globalThis.gc!();
    collected = weak.deref() === undefined;
  }
  assert.ok(collected);
  await parser(register)();
  assert.equal(sources.metrics.decodes, 2);
});

function tinyGlb(byte: number, mimeType: string) {
  const json = Buffer.from(JSON.stringify({asset: {version: '2.0'}, scenes: [{}], scene: 0,
    buffers: [{byteLength: 4}], bufferViews: [{buffer: 0, byteLength: 1}], images: [{bufferView: 0, mimeType, extras: {fixture: true}}],
    samplers: [{wrapS: 33071}], textures: [{source: 0}, {source: 0, sampler: 0}]}));
  const padded = Math.ceil(json.length / 4) * 4;
  const bytes = Buffer.alloc(32 + padded);
  bytes.write('glTF'); bytes.writeUInt32LE(2, 4); bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(padded, 12); bytes.write('JSON', 16);
  bytes.fill(32, 20, 20 + padded); json.copy(bytes, 20);
  bytes.writeUInt32LE(4, padded + 20); bytes.writeUInt32LE(0x004e4942, padded + 24);
  bytes[padded + 28] = byte;
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer;
}

async function textureParser(register?: Register, {byte = 1, mime = 'image/png', manager = DefaultLoadingManager} = {}) {
  const loader = new GLTFLoader(manager);
  if (register) loader.register(register);
  const {parser} = await loader.parseAsync(tinyGlb(byte, mime), '');
  assert.ok(parser.textureLoader instanceof ImageBitmapLoader);
  return {parser: parser as GLTFParser & {sourceCache: Record<number, Promise<Texture>>}, bitmapLoader: parser.textureLoader,
    texture: async (index = 0) => await parser.getDependency('texture', index) as Texture,
    originalImage: () => parser.loadImageSource(0, parser.textureLoader)};
}

function installBitmapStub(t: TestContext, decode: (blob: Blob, options: ImageBitmapOptions) => Promise<unknown>) {
  const descriptors = new Map(['self', 'createImageBitmap'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.defineProperty(globalThis, 'self', {value: globalThis, configurable: true});
  Object.defineProperty(globalThis, 'createImageBitmap', {value: decode, configurable: true});
  t.after(() => {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
}

test('bitmap-only sharing preserves Three parser caches, upload counts, retirement and restoration', async t => {
  let decodes = 0;
  installBitmapStub(t, async () => {decodes++; return picture();});
  async function replay(register?: Register) {
    const before = decodes;
    const first = await textureParser(register), second = await textureParser(register);
    const [a, sampler] = await Promise.all([first.texture(), first.texture(1)]);
    const b = await second.texture();
    const cached = first.parser.sourceCache[0];
    assert.ok(cached && second.parser.sourceCache[0] && cached !== second.parser.sourceCache[0]);
    assert.equal(first.parser.sourceCache[0], cached);
    assert.equal((await cached).source, a.source);
    assert.equal(a.source, sampler.source);
    assert.notEqual(a.wrapS, sampler.wrapS);
    assert.equal(a, await first.texture());
    assert.notEqual(a.source, b.source);
    assert.deepEqual(b.userData, {fixture: true, mimeType: 'image/png'});
    assert.equal(a.image === b.image, !!register);
    const gl = threeTextureHarness();
    for (const texture of [a, sampler, b]) gl.use(texture);
    const initial = gl.counts();
    a.dispose(); sampler.dispose();
    assert.equal(gl.counts().live, 1);
    assert.equal(b.image.closed, false);
    const warm = await (await textureParser(register)).texture();
    assert.notEqual(warm.source, b.source);
    if (register) assert.equal(warm.image, b.image);
    gl.use(warm);
    const reentry = gl.counts();
    const contextRestored = threeTextureHarness();
    contextRestored.use(b);
    const restored = contextRestored.counts();
    b.dispose(); warm.dispose();
    return {decodes: decodes - before, initial, reentry, restored, disposed: gl.counts()};
  }
  const {decodes: baseline, ...baselineGpu} = await replay();
  const {decodes: shared, ...sharedGpu} = await replay(originalEmbeddedBitmapSharing());
  assert.deepEqual([baseline, shared], [3, 1]);
  assert.deepEqual(baselineGpu.initial, {allocations: 3, deletions: 0, uploads: 3, live: 3});
  assert.deepEqual(baselineGpu, sharedGpu);
});

test('bitmap keys respect raw bytes, MIME and effective options and leave foreign managers alone', async t => {
  let decodes = 0;
  installBitmapStub(t, async (_blob, options) => {decodes++; return {...picture(), width: options.resizeWidth ?? 16};});
  const register = originalEmbeddedBitmapSharing();
  const base = await (await textureParser(register)).texture();
  for (const options of [{byte: 2}, {mime: 'image/webp'}, {manager: new LoadingManager()}]) {
    assert.notEqual(base.image, (await (await textureParser(register, options)).texture()).image);
  }
  const resized = await textureParser(register), equal = await textureParser(register);
  resized.bitmapLoader.setOptions({resizeWidth: 8, premultiplyAlpha: 'none'});
  equal.bitmapLoader.setOptions({premultiplyAlpha: 'none', colorSpaceConversion: 'default', resizeWidth: 8});
  const [small, match] = [await resized.texture(), await equal.texture()];
  assert.equal(small.image, match.image);
  assert.notEqual(small.image, base.image);
  assert.equal(small.image.width, 8);
  assert.equal(decodes, 5);
});

test('a failed concurrent decode stays local, and the healthy parser can seed a retry', async t => {
  const entered = Promise.withResolvers<void>(), failure = Promise.withResolvers<never>();
  let decodes = 0;
  installBitmapStub(t, async () => {
    if (++decodes === 1) {entered.resolve(); return failure.promise;}
    return picture();
  });
  t.mock.method(console, 'error', () => {});
  const register = originalEmbeddedBitmapSharing();
  const bad = await textureParser(register), good = await textureParser(register);
  const rejected = assert.rejects(bad.originalImage(), /decoder failure/);
  await entered.promise;
  const healthy = await good.texture();
  failure.reject(Error('decoder failure'));
  await rejected;
  await assert.rejects(bad.originalImage(), /decoder failure/);
  const retry = await (await textureParser(register)).texture();
  assert.equal(retry.image, healthy.image);
  assert.notEqual(retry.source, healthy.source);
  assert.equal(decodes, 2);
});

for (const cancelVia of ['loader', 'manager'] as const) test(`${cancelVia} cancellation during lookup rejects only the caller and revokes its Blob URL`, async t => {
  let decodes = 0;
  installBitmapStub(t, async () => {decodes++; return picture();});
  t.mock.method(console, 'error', () => {});
  const register = originalEmbeddedBitmapSharing();
  const live = await (await textureParser(register)).texture();
  const pending = await textureParser(register);
  const started = Promise.withResolvers<void>(), unblock = Promise.withResolvers<void>();
  const digest = crypto.subtle.digest.bind(crypto.subtle);
  const errors: string[] = [];
  t.mock.method(DefaultLoadingManager, 'itemError', (url: string) => {errors.push(url);});
  t.mock.method(crypto.subtle, 'digest', async (...params: Parameters<SubtleCrypto['digest']>) => {
    started.resolve(); await unblock.promise;
    return digest(...params);
  });
  const failed = assert.rejects(pending.originalImage(), {name: 'AbortError'});
  await started.promise;
  if (cancelVia === 'loader') pending.bitmapLoader.abort();
  else DefaultLoadingManager.abort();
  unblock.resolve();
  await failed;
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^blob:/);
  await assert.rejects(fetch(errors[0]));
  assert.equal(live.image.closed, false);
  assert.equal((await (await textureParser(register)).texture()).image, live.image);
  assert.equal(decodes, 1);
});

test('an unavailable digest falls back to the stock decoder without populating the bitmap cache', async t => {
  let decodes = 0;
  installBitmapStub(t, async () => {decodes++; return picture();});
  const register = originalEmbeddedBitmapSharing();
  const failure = t.mock.method(crypto.subtle, 'digest', () => Promise.reject(Error('digest unavailable')));
  const fallback = await (await textureParser(register)).texture();
  failure.mock.restore();
  const normal = await (await textureParser(register)).texture();
  assert.notEqual(normal.image, fallback.image);
  assert.equal((await (await textureParser(register)).texture()).image, normal.image);
  assert.equal(decodes, 2);
});

test('the weak bitmap entry allows GC after all stock Sources go away', {skip: !globalThis.gc}, async t => {
  let decodes = 0;
  installBitmapStub(t, async () => {decodes++; return picture();});
  const register = originalEmbeddedBitmapSharing();
  const image = await (async () => {
    const texture = await (await textureParser(register)).texture();
    texture.dispose();
    return new WeakRef(texture.image);
  })();
  let retired = false;
  for (let i = 0; i < 20 && !retired; i++) {
    await new Promise(resolve => setImmediate(resolve));
    globalThis.gc!();
    retired = image.deref() === undefined;
  }
  assert.ok(retired);
  await (await textureParser(register)).texture();
  assert.equal(decodes, 2);
});
