import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';
import * as THREE from 'three';
import { WebGLAttributes } from '../node_modules/three/src/renderers/webgl/WebGLAttributes.js';
import { WebGLBindingStates } from '../node_modules/three/src/renderers/webgl/WebGLBindingStates.js';
import { WebGLGeometries } from '../node_modules/three/src/renderers/webgl/WebGLGeometries.js';
import { WebGLObjects } from '../node_modules/three/src/renderers/webgl/WebGLObjects.js';
import { SourceDrawBatch, type SourceQuad } from '../src/render/effects/source/draw-batch';
import { DISPLACEMENT_LAYER, type DisplacementResource } from '../src/render/effects/source/displacement';
import type { SourceMaterialResource } from '../src/render/effects/source/materials';
import { SOURCE_EFFECTS, SourceEffectPlayer } from '../src/render/effects/source/player';
import type { SourcePhase } from '../src/render/effects/source/types';
import * as originalUploads from '../src/render/units/instance-updates';
import { installSourceStreamWindow } from './qa-v15-source-interleaved-page.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const batchFile = 'src/render/effects/source/draw-batch.ts';
const uploadsFile = 'src/render/units/instance-updates.ts';
const patchFile = resolve(root, 'tools/fixtures/v15-source-draw-interleaved.patch');

function tsModule(source: string, imports: Record<string, string> = {}) {
  const js = transformSync(source, { loader: 'ts', format: 'esm' }).code
    .replace(/from "([^"]+)"/g, (line, name) => imports[name] ? `from ${JSON.stringify(imports[name])}` : line);
  return `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
}

function compileCandidate() {
  // Apply the exact reviewable diff in a fresh scratch directory outside both source trees.
  using scratch = mkdtempDisposableSync(join(tmpdir(), 'source-interleaved-'));
  for (const relative of [batchFile, uploadsFile]) {
    const target = join(scratch.path, relative);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(resolve(root, relative), 'utf8').replace(/\r\n/g, '\n'));
  }
  execFileSync('git', ['apply', '--no-index', patchFile], { cwd: scratch.path });
  const uploads = tsModule(readFileSync(join(scratch.path, uploadsFile), 'utf8'));
  const actualSourceModule = (name: string) => pathToFileURL(resolve(root, dirname(batchFile), `${name}.ts`)).href;
  const batch = tsModule(readFileSync(join(scratch.path, batchFile), 'utf8'), {
    three: import.meta.resolve('three'),
    '../../units/instance-updates': uploads,
    './materials': actualSourceModule('materials'),
    './displacement': actualSourceModule('displacement'),
  });
  return { batch, uploads };
}

const files = compileCandidate();
const { SourceDrawBatch: InterleavedBatch }: { SourceDrawBatch: typeof SourceDrawBatch } = await import(files.batch);
const interleavedUploads: typeof originalUploads = await import(files.uploads);

const fields = [
  ['sourceColor', 4, 0], ['sourceUv', 4, 4], ['sourceTint', 3, 8],
  ['sourceSegmentedUv', 1, 11], ['sourceMaterialSlot', 1, 12],
] as const;

function byteView(value: ArrayBufferView) {
  return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
}

function recordingWebGL() {
  const allocations = new Map<object, Buffer>();
  const requests: { mode: 'allocate' | 'update'; bytes: number; handle: object }[] = [];
  const pointers = new Map<number, { handle: object; size: number; type: number; normalized: boolean; stride: number; offset: number }>();
  const divisors = new Map<number, number>();
  let arrayBuffer: object, elementBuffer: object;
  const gl = {
    ARRAY_BUFFER: 34962, ELEMENT_ARRAY_BUFFER: 34963, MAX_VERTEX_ATTRIBS: 34921,
    FLOAT: 5126, UNSIGNED_SHORT: 5123, UNSIGNED_INT: 5125, INT: 5124,
    getParameter(key: number) { assert.equal(key, this.MAX_VERTEX_ATTRIBS); return 16; },
    createBuffer: () => ({}),
    bindBuffer(target: number, handle: object) {
      if (target === this.ARRAY_BUFFER) arrayBuffer = handle;
      else { assert.equal(target, this.ELEMENT_ARRAY_BUFFER); elementBuffer = handle; }
    },
    bufferData(target: number, array: ArrayBufferView) {
      const handle = target === this.ARRAY_BUFFER ? arrayBuffer : elementBuffer;
      allocations.set(handle, Buffer.from(byteView(array)));
      requests.push({ mode: 'allocate', bytes: array.byteLength, handle });
    },
    bufferSubData(target: number, offset: number, array: Float32Array, start = 0, length = array.length) {
      assert.equal(target, this.ARRAY_BUFFER);
      const dst = allocations.get(arrayBuffer)!;
      const payload = byteView(array.subarray(start, start + length));
      assert.equal(payload.copy(dst, offset), payload.length);
      requests.push({ mode: 'update', bytes: payload.length, handle: arrayBuffer });
    },
    deleteBuffer(handle: object) { assert(allocations.delete(handle), 'duplicate/unknown buffer release'); },
    createVertexArray: () => ({}), bindVertexArray() {}, deleteVertexArray() {},
    enableVertexAttribArray() {}, disableVertexAttribArray() {},
    vertexAttribDivisor(location: number, divisor: number) { divisors.set(location, divisor); },
    vertexAttribPointer(location: number, size: number, type: number, normalized: boolean, stride: number, offset: number) {
      pointers.set(location, { handle: arrayBuffer, size, type, normalized, stride, offset });
    },
  };
  const info = { memory: { geometries: 0 }, render: { frame: 0 } };
  const attributes = WebGLAttributes(gl);
  const bindings = WebGLBindingStates(gl, attributes);
  const geometry = WebGLGeometries(gl, attributes, info, bindings);
  const objects = WebGLObjects(gl, geometry, attributes, bindings, info);
  return { gl, info, requests, attributes, bindings, objects, allocations, pointers, divisors };
}

function scenarioEffects() {
  const native = SOURCE_EFFECTS.LurkerAttackSpikeEx2;
  const dragoon = SOURCE_EFFECTS.DragoonWeapon;
  const displaced = SOURCE_EFFECTS.BanelingDeath?.displacementMaterials.length
    ? SOURCE_EFFECTS.BanelingDeath : Object.values(SOURCE_EFFECTS).find(def => def.displacementMaterials.length)!;
  return [
    { definition: native, kind: 'native', resource: materialResource(native, 0) },
    { definition: dragoon, kind: 'core', resource: materialResource(dragoon, 0, 'core') },
    { definition: dragoon, kind: 'ring', resource: materialResource(dragoon, 1, 'ring') },
    { definition: displaced, kind: 'displacement', resource: { definition: displaced, source: displaced.displacementMaterials[0], textures: {} } satisfies DisplacementResource },
  ];
}

function materialResource(definition: typeof SOURCE_EFFECTS[string], index: number, phaseLayer?: 'core' | 'ring'): SourceMaterialResource {
  const { materialProfile: profile } = definition;
  const source = profile.materials[index];
  assert(source);
  const base = source.flags & 16 ? new THREE.MeshBasicMaterial() : new THREE.MeshStandardMaterial();
  base.name = `${source.name}#${source.index}`;
  return { base, prepared: { profile, source, textures: {} }, phaseLayer };
}

function quads(phase0: SourcePhase, count: number, unique: boolean, salt: number): SourceQuad[] {
  const repeated = { ...phase0 };
  const nextPhase = { ...phase0, seconds: phase0.seconds + 0.125 };
  return Array.from({ length: count }, (_, i) => ({
    matrix: new THREE.Matrix4().makeRotationY((i + salt) / 6).setPosition(i + salt, -0, i / 9),
    color: [-0, (i + salt) / 17, 1e-40, i === 0 ? 0 : 0.75],
    uv: [(i % 3) * 0.25, i / 71, i % 2 ? -0.5 : 1, 0.75],
    tint: i % 3 ? [-0, -0.1 * i, 0.2] : undefined,
    segmentedUv: i % 2 === 0,
    phase: unique ? { ...phase0, seconds: phase0.seconds + i / 128 } : [phase0, repeated, nextPhase][i % 3],
  }));
}

function bits(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, k: number) {
  const index = 'data' in at ? i * at.data.stride + at.offset + k : i * at.itemSize + k;
  return new DataView(at.array.buffer, at.array.byteOffset, at.array.byteLength).getUint32(index * 4, true);
}

function shaders(batch: SourceDrawBatch) {
  const material = batch.surface.material;
  if (material instanceof THREE.ShaderMaterial) return [material.vertexShader, material.fragmentShader];
  const base = material instanceof THREE.MeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.standard;
  const shader = { vertexShader: base.vertexShader, fragmentShader: base.fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return [material.customProgramCacheKey(), shader.vertexShader, shader.fragmentShader];
}

const results = [];
for (const { definition, kind, resource } of scenarioEffects()) {
  const phase0 = { clip: definition.materialProfile.clips[0], seconds: 0, cycle: 0, offset: 0 };
  assert(phase0.clip);
  const activeFields = kind === 'displacement' ? fields.filter(([name]) => name !== 'sourceTint')
    : kind === 'core' || kind === 'ring' ? fields.filter(([name]) => name !== 'sourceTint' && name !== 'sourceMaterialSlot' && name !== 'sourceSegmentedUv')
    : fields;
  // Program with only the attributes consumed by this shader branch. No link, GPU or pixel claim.
  const attributeMap = Object.fromEntries(activeFields.map(([name], location) => [name, { location, locationSize: 1 }]));
  const program = { id: 1, getAttributes: () => ({ ...attributeMap, instanceMatrix: { location: 8, locationSize: 4 } }) };

  function create(Implementation: typeof SourceDrawBatch, uploadStats: typeof originalUploads) {
    const scene = new THREE.Scene();
    const player = new SourceEffectPlayer(scene, new THREE.PerspectiveCamera());
    const batch = new Implementation(scene, resource);
    const pools = player as unknown as {
      resources: Map<string, { definition: typeof definition; materials: SourceMaterialResource[] }>;
      batches: Map<string, SourceDrawBatch>;
    };
    const key = `${definition.id}:qa`;
    pools.resources.set(definition.id, { definition, materials: [] });
    pools.batches.set(key, batch);
    return { scene, player, pools, key, batch, uploadStats, ...recordingWebGL(), last: undefined as THREE.InstancedMesh | undefined };
  }

  const pair = [create(SourceDrawBatch, originalUploads), create(InterleavedBatch, interleavedUploads)];
  const rows = [];
  const rounds = [
    { label: 'empty-initial', n: 0 }, { label: 'first-live', n: 31 }, { label: 'hot', n: 31 },
    { label: 'grow-instances-only', n: 65 }, { label: 'grow-palette-only', n: 65, unique: true },
    { label: 'grow-both', n: 129, unique: true }, { label: 'shrink-prefix', n: 3 },
    { label: 'reset-before-reuse', n: 0, reset: true }, { label: 'still-empty', n: 0, reset: true },
    { label: 'reappear', n: 33 },
  ];
  for (const [step, { label, n, unique, reset }] of rounds.entries()) {
    const input = quads(phase0, n, !!unique, step);
    const traffic = pair.map(side => {
      side.uploadStats.resetUploadStats();
      side.requests.length = 0;
      const previousSurface = side.batch.surface;
      const previousVersion = side.batch.surface.texture.version;
      if (reset) side.player.reset();
      else {
        side.player.begin(step);
        for (const q of input) side.batch.add(q);
        side.player.end();
      }
      assert.equal(side.pools.batches.get(side.key), side.batch);
      if (label === 'grow-instances-only') assert.equal(side.batch.surface, previousSurface);
      if (label === 'grow-palette-only' || label === 'grow-both') assert.notEqual(side.batch.surface, previousSurface);
      if (label === 'still-empty') assert.equal(side.batch.surface.texture.version, previousVersion);
      const { mesh } = side.batch;
      assert.equal(mesh.visible, n > 0);
      assert.equal(mesh.count, n);
      assert.equal(mesh.layers.mask >>> 0, kind === 'displacement' ? 2 ** DISPLACEMENT_LAYER : 1);
      assert.equal(side.uploadStats.requestedUploadBytes, n * (13 + 16) * 4);
      if (mesh.visible) {
        side.info.render.frame++;
        const geom = side.objects.update(mesh);
        const beforeRepeat = side.requests.length;
        side.objects.update(mesh);
        assert.equal(side.requests.length, beforeRepeat, 'same renderer frame should not re-upload');
        side.bindings.setup(mesh, mesh.material, program, geom, geom.index);
      }
      const handles = new Set(fields.map(([name]) => side.attributes.get(mesh.geometry.getAttribute(name))?.buffer));
      const uploads = side.requests.filter(event => handles.has(event.handle));
      if (mesh.visible) {
        const expectedCount = side === pair[0] ? 5 : 1;
        assert.equal(handles.size, expectedCount);
        assert.equal(uploads.length, expectedCount);
        const capacity = side.batch.report().capacity;
        assert.equal(uploads.reduce((sum, event) => sum + event.bytes, 0), (side.last === mesh ? n : capacity) * 52);
        side.last = mesh;
      } else assert.equal(uploads.length, 0);
      return { count: uploads.length, bytes: uploads.reduce((sum, event) => sum + event.bytes, 0), mode: uploads[0]?.mode };
    });

    const [a, b] = pair.map(side => side.batch);
    assert.deepEqual(b.report(), a.report());
    assert.equal(b.surface.texture.version, a.surface.texture.version);
    assert(byteView(b.surface.texture.image.data).equals(byteView(a.surface.texture.image.data)));
    assert(byteView(b.mesh.instanceMatrix.array).equals(byteView(a.mesh.instanceMatrix.array)));
    for (const [name, width] of fields) {
      const aa = a.mesh.geometry.getAttribute(name), ba = b.mesh.geometry.getAttribute(name);
      assert.equal(aa.count, ba.count);
      for (let i = 0; i < aa.count; i++) for (let k = 0; k < width; k++) assert.equal(bits(aa, i, k), bits(ba, i, k), `${label} ${name}[${i}][${k}]`);
    }
    assert.deepEqual(shaders(b), shaders(a));
    if (n > 0) for (const [location, [name, width, offset]] of activeFields.entries()) {
      const [base, packed] = pair.map(side => side.pointers.get(location)!);
      assert.deepEqual([base.size, base.stride, base.offset], [width, width * 4, 0]);
      assert.deepEqual([packed.size, packed.stride, packed.offset], [width, 52, offset * 4]);
      for (const [index, side] of pair.entries()) {
        assert.equal(side.divisors.get(location), 1);
        const ptr = index === 0 ? base : packed;
        assert.equal(ptr.type, side.gl.FLOAT);
        assert.equal(ptr.normalized, false);
        const gpu = side.allocations.get(ptr.handle)!;
        for (let i = 0; i < n; i++) for (let k = 0; k < width; k++) {
          assert.equal(gpu.readUInt32LE(i * ptr.stride + ptr.offset + k * 4), bits(a.mesh.geometry.getAttribute(name), i, k));
        }
      }
    }
    assert.equal(traffic[0].bytes, traffic[1].bytes);
    rows.push({ label, n, traffic });
  }

  for (const side of pair) {
    assert.deepEqual(side.player.retainTrialSources([]), [definition.id]);
    assert.equal(side.pools.batches.size, 0);
    assert.equal(side.allocations.size, 0);
    assert.equal(side.info.memory.geometries, 0);
    assert.equal(side.scene.children.length, 0);
  }
  results.push({ model: definition.id, kind, linkedFieldModel: activeFields.map(([name]) => name), rows });
}

// Exercise the browser probe's argument positions, typed-array attribution and restoration.
// The formal browser driver will call the real renderer at these same hook points.
async function checkPageProbe(Implementation: typeof SourceDrawBatch, variant: 'A' | 'B') {
  const { resource, definition } = scenarioEffects()[3];
  const batch = new Implementation(new THREE.Scene(), resource);
  const gl = { ARRAY_BUFFER: 34962, TRIANGLES: 4, bufferData() {}, bufferSubData() {}, drawElementsInstanced() {}, drawArraysInstanced() {}, isContextLost: () => false };
  const originals = { ...gl };
  const renderer = { getContext: () => gl, renderBufferDirect(_a, _b, _g, _mat, mesh) { gl.drawElementsInstanced(4, mesh.count ? 6 : 0, 5123, 0, mesh.count); } };
  const refraction = { render() { renderer.renderBufferDirect(null, null, null, null, batch.mesh); } };
  const phase = { clip: definition.materialProfile.clips[0], seconds: 0, offset: 0, cycle: 0 };
  const player = { batches: new Map([['qa:displacement:0', batch]]), end() { batch.end(); } };
  const view = {
    sourceCombatEffects: { player }, renderer, refraction, displayedFrame: {calls: 2, triangles: 6},
    render() {
      batch.begin();
      for (const quad of quads(phase, 3, false, 3)) batch.add(quad);
      player.end();
      const fields = new Set(namesForProbe.map(name => batch.mesh.geometry.getAttribute(name).array));
      for (const array of fields) gl.bufferSubData(34962, 0, array, 0, (array.length / 64) * 3);
      gl.bufferSubData(34962, 0, batch.mesh.instanceMatrix.array, 0, 48);
      gl.bufferSubData(34962, 0, new Float32Array(111), 0, 111);
      refraction.render();
    },
  };
  const namesForProbe = fields.map(([name]) => name);
  const w = { qaView: view, qaReady: {state: {}}, qaWorld: {stage:12, phase:'battle', tick:2017, stageElapsed:33.6, specialStages:{active:false}},
    qaDriver: {lastSteps:1, accumulator:0.002, discardedBacklogSeconds:0} };
  const restoreGlobal = (key: string, value: unknown) => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {value, configurable:true});
    return () => desc ? Object.defineProperty(globalThis, key, desc) : Reflect.deleteProperty(globalThis, key);
  };
  const origRender = view.render;
  const timeline = {currentTime:50};
  const revert = [restoreGlobal('window', w), restoreGlobal('document', {timeline, hidden:false})];
  try {
    installSourceStreamWindow({stage:12, mode:'count', variant});
    view.render();
    timeline.currentTime += 33;
    view.render();
    const report = await (w as typeof w & {qaSourceStream:{finish:()=>Promise<any>}}).qaSourceStream.finish();
    const first = report.rows[0];
    assert.equal(first.intervalMs, 33);
    assert.equal(first.playerEnd, 1);
    assert.equal(first.batches.length, 1);
    const [row] = first.batches;
    assert.deepEqual(row.fields, {allocate:0, update:variant === 'A' ? 5 : 1, bytes:156});
    assert.deepEqual(row.matrix, {allocate:0, update:1, bytes:192});
    assert.deepEqual([row.draws,row.instances,row.triangles,row.passes.refraction], [1,3,6,1]);
    assert.equal(report.rows[1].batches.length, 0);
    assert.equal(view.render, origRender);
    assert.deepEqual(gl, originals);
  } finally {
    for (const undo of revert.reverse()) undo();
    batch.dispose();
  }
}

await checkPageProbe(SourceDrawBatch, 'A');
await checkPageProbe(InterleavedBatch, 'B');
console.log(JSON.stringify({ revision: THREE.REVISION, simulatedGL: true, pageProbeArgumentCheck: true, scenarios: results }, null, 2));
