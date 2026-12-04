// node --import tsx --test --test-isolation=none tools/qa-v15-initial-warm-check.mts
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {WebGLPrograms} from 'three/src/renderers/webgl/WebGLPrograms.js';
import {PosedDepthRegistry} from '../src/render/materials/posed-depth';
import {SceneContact} from '../src/render/scene/scene-contact';
import {installInitialPrewarmBatches} from './qa-v15-initial-prewarm-batches.mjs';
import {installProductWarmTiming, scoreInitialPair, summarizeInitialArm} from './qa-v15-initial-warm-ab.mjs';
import {prewarmInitialSceneBatches} from './qa-v15-initial-warm-source';
import {compareInitialCoverage, installInitialCancellation, installInitialCoverage, installInitialFrameWitness} from './qa-v15-initial-warm-coverage.mjs';

test('ordinary offscreen formats share a Three program key; canvas and depth inputs can differ', () => {
  const dummy = new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false});
  const composer = new EffectComposer({getPixelRatio: () => 1, getSize: (out: THREE.Vector2) => out.set(1280, 800)} as never);
  const hdr = composer.readBuffer;
  hdr.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  assert.equal(dummy.texture.type, THREE.UnsignedByteType);
  assert.equal(hdr.texture.type, THREE.HalfFloatType);
  assert.equal(dummy.depthBuffer, false);
  assert.equal(hdr.depthBuffer, true);
  let target: THREE.WebGLRenderTarget|null = hdr;
  const renderer = {getRenderTarget: () => target, outputColorSpace: THREE.SRGBColorSpace, toneMapping: THREE.ACESFilmicToneMapping,
    state: {buffers: {depth: {getReversed: () => false}}}, shadowMap: {enabled: true, type: THREE.PCFShadowMap}};
  const programs = WebGLPrograms(renderer, {get: () => null}, {has: () => true}, {precision: 'highp'}, {}, {});
  const lights = {...Object.fromEntries(['sun', 'directional', 'point', 'spot', 'spotLightMap', 'rectArea', 'hemi',
    'sunShadowMap', 'directionalShadowMap', 'pointShadowMap', 'spotShadowMap'].map(key => [key, []])),
    numSpotLightShadowsWithMaps: 0, numLightProbes: 0};
  lights.directional.push({});
  lights.directionalShadowMap.push({});
  const scene = new THREE.Scene(), material = new THREE.MeshStandardMaterial();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, 1);
  const depth = new PosedDepthRegistry();
  scene.add(mesh);
  depth.configure(scene);
  new SceneContact({} as never, depth).prepare(scene);
  const key = (m: THREE.Material) => {
    const params = programs.getParameters(m, lights, [{}], scene, mesh, []);
    return {id: programs.getProgramCacheKey(params), color: params.outputColorSpace, toneMapping: params.toneMapping};
  };
  const hdrColor = key(material);
  target = dummy;
  assert.deepEqual(key(material), hdrColor);
  assert.equal(hdrColor.color, THREE.LinearSRGBColorSpace);
  assert.equal(hdrColor.toneMapping, THREE.NoToneMapping);
  target = null;
  assert.notEqual(key(material).id, hdrColor.id);
  assert.equal(key(material).color, THREE.SRGBColorSpace);
  assert.equal(key(material).toneMapping, THREE.ACESFilmicToneMapping);
  target = dummy;
  const contact = depth.depthFor(mesh) as THREE.MeshDepthMaterial;
  const shadow = mesh.customDepthMaterial!;
  assert.notEqual(key(contact).id, hdrColor.id);
  assert.notEqual(contact, shadow);
  // PCF substitutes the opposite face for this representative front-sided source.
  shadow.side = THREE.BackSide;
  assert.notEqual(key(shadow).id, key(contact).id);
  dummy.dispose();
  composer.dispose();
});

test('the actual contact pass draws its depth and composite targets before restoring the 1×1 target', () => {
  const dummy = new THREE.WebGLRenderTarget(1, 1, {depthBuffer: false});
  let target = dummy, clear = new THREE.Color(0x112233), alpha = .7;
  const draws: unknown[] = [];
  const body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const renderer = {
    getContext: () => ({isContextLost: () => false}), shadowMap: {autoUpdate: true, needsUpdate: true},
    getClearColor: (out: THREE.Color) => out.copy(clear), getClearAlpha: () => alpha,
    setClearColor: (color: THREE.ColorRepresentation, nextAlpha: number) => {clear = new THREE.Color(color);alpha = nextAlpha;},
    setRenderTarget: (value: THREE.WebGLRenderTarget) => {target = value;}, getRenderTarget: () => target,
    clear() {}, render: () => {draws.push({name: target.texture.name, type: target.texture.type, depth: target.depthBuffer,
      hasDepthTexture: !!target.depthTexture, width: target.width, bodyUsesDepth: (body.material as THREE.Material).type === 'MeshDepthMaterial',
      shadowUpdate: renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate});},
  };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const baseMaterial = body.material;
  scene.add(body);
  const contact = new SceneContact(renderer as never, new PosedDepthRegistry());
  contact.render(scene, camera, 2, 2);
  assert.deepEqual(draws, [
    {name: 'posed-contact-depth-colour-unused', type: THREE.UnsignedByteType, depth: true, hasDepthTexture: true,
      width: 2, bodyUsesDepth: true, shadowUpdate: false},
    {name: 'ambient-contact-and-depth', type: THREE.HalfFloatType, depth: false, hasDepthTexture: false,
      width: 1, bodyUsesDepth: true, shadowUpdate: false},
  ]);
  assert.equal(body.material, baseMaterial);
  assert.equal(target, dummy);
  assert.deepEqual(renderer.shadowMap, {autoUpdate: true, needsUpdate: true});
  assert.equal(contact.report().ready, true);
  dummy.dispose();
  contact.restore();
});

function fixture(count = 3) {
  const calls: string[][] = [];
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial();
  const mesh = (name: string) => Object.assign(new THREE.InstancedMesh(geometry, material, 1), {name, count: 0});
  const names = ['first', 'second', 'third', ...Array.from({length: count - 3}, (_, i) => 'extra-' + i)];
  const scene = new THREE.Scene(), meshes = names.map(mesh);
  const unaffected = new THREE.Group();
  scene.add(meshes[0], unaffected, ...meshes.slice(1));
  const template = Object.assign(new THREE.Group(), {name: 'template'});
  template.add(Object.assign(new THREE.Mesh(geometry, material), {name: 'body'}));
  const view = {entryPreparation: true, initialAssetsLoaded: false, contextEpoch: 0,
    preparationControl: {cancelled: () => false}, renderer: {getContext: () => ({isContextLost: () => false})},
    podTemplates: new Map([['sample', {scene: template}]]), podBirthTemplates: new Map(), podDeathTemplates: new Map(),
    async prewarmBatches(meshes: THREE.InstancedMesh[], all: boolean, roots: THREE.Object3D[] = []) {
      calls.push([...meshes, ...roots].map(m => m.name).concat(all ? ['all-templates'] : []));
      const warm = new THREE.Scene(), parents = meshes.map(m => m.parent);
      warm.add(...meshes, ...roots);
      try {
        for (const mesh of meshes) {
          mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(12, 0, 0));
          mesh.setColorAt(0, new THREE.Color(0xffffff));
        }
        await Promise.resolve();
      }
      finally { meshes.forEach((m, i) => parents[i]?.add(m)); roots.forEach(root => root.removeFromParent()); }
    },
  };
  return {view, calls, meshes, scene, template, unaffected};
}

test('isolated grouping keeps order and complete inputs, restores before yield and leaves other calls alone', async () => {
  const {view, calls, meshes, scene, template, unaffected} = fixture(), original = view.prewarmBatches;
  const originalOrder = [...scene.children];
  let yields = 0;
  const finish = installInitialPrewarmBatches(view, {budget: 2, yieldFrame: async () => {
    assert.ok(meshes.every(m => m.parent === scene));
    assert.deepEqual(scene.children, originalOrder);
    assert.equal(template.parent, null);
    yields++;
  }});
  await view.prewarmBatches(meshes, true);
  await view.prewarmBatches([], false, [template]);
  assert.deepEqual(calls, [['first', 'second'], ['third', 'template'], ['template']]);
  assert.deepEqual(scene.children, [unaffected, ...meshes]);
  assert.equal(yields, 1);
  const trace = finish();
  assert.equal(trace.windows.length, 1);
  assert.deepEqual(trace.batches.map(batch => batch.weight), [2, 2]);
  assert.equal(view.prewarmBatches, original);
});

test('cancellation and context replacement during an inter-batch yield stop the next draw', async () => {
  for (const loseContext of [false, true]) {
    const {view, calls, meshes, scene, template} = fixture();
    meshes[0].setColorAt(0, new THREE.Color(0x443322));
    const originalOrder = [...scene.children];
    const original = meshes.map(mesh => ({matrix: [...mesh.instanceMatrix.array],
      colors: mesh.instanceColor ? [...mesh.instanceColor.array] : null}));
    let cancelled = false;
    view.preparationControl.cancelled = () => cancelled;
    const finish = installInitialPrewarmBatches(view, {budget: 2, yieldFrame: async () => {
      if (loseContext) view.contextEpoch++;
      else cancelled = true;
    }});
    await assert.rejects(view.prewarmBatches(meshes, true), loseContext ? /失效/ : /取消/);
    assert.deepEqual(calls, [['first', 'second']]);
    assert.ok(meshes.every(m => m.parent === scene));
    assert.deepEqual(scene.children, originalOrder);
    assert.deepEqual(meshes.map(mesh => ({matrix: [...mesh.instanceMatrix.array],
      colors: mesh.instanceColor ? [...mesh.instanceColor.array] : null})), original);
    assert.equal(template.parent, null);
    assert.equal(finish().batches.length, 1);
  }
});

test('overlapping input ancestry uses the stock full traversal', async () => {
  const {view, calls, meshes} = fixture();
  meshes[0].add(meshes[2]);
  const finish = installInitialPrewarmBatches(view, {budget: 1, yieldFrame: async () => {assert.fail('unexpected yield');}});
  await view.prewarmBatches(meshes, true);
  assert.deepEqual(calls, [['first', 'second', 'third', 'all-templates']]);
  assert.deepEqual(finish().batches, [{fallback: 'overlapping-inputs'}]);
});

test('serialized control times the one formal warm-up without changing the stock submission', async () => {
  const {view, calls, meshes, scene, unaffected} = fixture();
  const install = new Function('return (' + installInitialPrewarmBatches.toString() + ')')();
  const finish = install(view, {split: false});
  await view.prewarmBatches(meshes, true);
  const trace = finish();
  assert.deepEqual(calls, [['first', 'second', 'third', 'all-templates']]);
  assert.deepEqual(scene.children, [unaffected, ...meshes]);
  assert.equal(trace.windows.length, 1);
  assert.ok(trace.windows[0].end >= trace.windows[0].start);
  assert.deepEqual(trace.batches, []);
});

test('first-pair screen requires a reproduced control, halved task, end-to-end guard and no relocated stall', () => {
  const arm = summarizeInitialArm({
    initial: {windows: [{start: 2000, end: 17000}], batches: []},
    io: {longTasks: [{start: 2250, end: 16250}, {start: 17500, end: 19000}, {start: 22500, end: 23000}]},
    timing: {loadMs: 20000, shopReadyAt: 21000},
    battle: {start: 22000, end: 13000}, clickedAt: 22100, confirmedAt: 22400, firstFrameAt: 23500, firstHitAt: 32000,
  });
  assert.equal(arm.initialLongestMs, 14000);
  assert.equal(arm.otherLoadLongestMs, 1500);
  assert.equal(arm.departureLongestMs, 500);
  assert.equal(arm.confirmedToFirstHitMs, 9600);
  assert.equal(arm.archiveToFirstHitMs, 31000);
  const candidate = {...arm, initialLongestMs: 6500, batches: 10};
  assert.equal(scoreInitialPair(arm, candidate).verdict, 'advance-to-coverage');
  assert.equal(scoreInitialPair({...arm, initialLongestMs: 4000}, candidate).verdict, 'inconclusive');
  assert.equal(scoreInitialPair(arm, {...candidate, fallback: 'overlapping-inputs'}).verdict, 'inconclusive');
  assert.equal(scoreInitialPair(arm, {...candidate, otherLoadLongestMs: 7500}).verdict, 'stop-after-pair');
  assert.equal(scoreInitialPair(arm, {...candidate, archiveToFirstHitMs: 35000}).verdict, 'stop-after-pair');
  assert.equal(scoreInitialPair(arm, {...candidate, confirmedToFirstHitMs: 11000}).verdict, 'stop-after-pair');
});

test('typed source candidate restores before yielding, cancels, and retries with the whole roster', async () => {
  const {view, calls, meshes, scene, template, unaffected} = fixture(10);
  const order = [...scene.children], matrices = meshes.map(mesh => [...mesh.instanceMatrix.array]);
  let cancelled = false, fail = true;
  const run = {
    draw: (batch: THREE.InstancedMesh[], roots: THREE.Object3D[]) => view.prewarmBatches(batch, false, roots),
    check: () => {if (cancelled) throw Error('cancelled');},
    yieldFrame: async () => {
      assert.deepEqual(scene.children, order);
      assert.equal(template.parent, null);
      cancelled = fail;
    },
  };
  await assert.rejects(prewarmInitialSceneBatches(meshes, [template], run), /cancelled/);
  assert.deepEqual(calls, [meshes.slice(0, 8).map(mesh => mesh.name)]);
  assert.deepEqual(scene.children, order);
  assert.deepEqual(meshes.map(mesh => [...mesh.instanceMatrix.array]), matrices);
  assert.ok(meshes.every(mesh => mesh.instanceColor === null));
  fail = cancelled = false;
  calls.length = 0;
  assert.equal(await prewarmInitialSceneBatches(meshes, [template], run), true);
  assert.deepEqual(calls.flat(), [...meshes.map(mesh => mesh.name), 'template']);
  assert.deepEqual(scene.children, [unaffected, ...meshes]);
});

test('coverage matches nonzero native draw identity and flags a missing pass or repeated object work', async () => {
  async function sample(shadow: boolean, repeatColor = false) {
    const {view, meshes, scene} = fixture();
    let target = {texture: {name: ''}, width: 1, height: 1, depthBuffer: false};
    const gl = {drawArrays() {}, drawElements() {}, drawArraysInstanced() {}, drawElementsInstanced() {}, linkProgram() {}};
    const renderer = {getContext: () => gl, getRenderTarget: () => target, initTexture() {},
      renderBufferDirect: (..._args: unknown[]) => {
        Reflect.apply(gl.drawArraysInstanced, gl, [4, 0, 12, 1]);
        Reflect.apply(gl.drawArraysInstanced, gl, [4, 0, 12, 0]);
      }};
    Object.assign(view, {renderer, prewarmBatches: async function (_meshes: THREE.InstancedMesh[], _all: boolean) {
      const draw = (s: THREE.Scene | null) => renderer.renderBufferDirect(null, s, null, null, meshes[0], null);
      target = {texture: {name: 'posed-contact-depth-colour-unused'}, width: 2, height: 2, depthBuffer: true};
      draw(scene);
      target = {texture: {name: ''}, width: 1, height: 1, depthBuffer: false};
      if (shadow) draw(null);
      draw(scene);
      if (repeatColor) draw(scene);
      gl.linkProgram();
    }});
    const finish = installInitialCoverage(view);
    await view.prewarmBatches(meshes, true);
    return finish();
  }
  const control = await sample(true);
  assert.deepEqual(control.coverage['mesh/0|contact-depth|whole'], {calls: 1, elements: 12});
  assert.equal(compareInitialCoverage(control, await sample(true)).complete, true);
  const diff = compareInitialCoverage(control, await sample(false, true));
  assert.equal(diff.complete, false);
  assert.deepEqual(diff.onlyControl, ['mesh/0|projected-shadow|whole']);
  assert.deepEqual(diff.changed, ['mesh/0|color|whole']);
});

function fakeGlobal(t: {after: (fn: () => void) => void}, key: string, value: unknown) {
  const old = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {configurable: true, value});
  t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else Reflect.deleteProperty(globalThis, key); });
}

test('browser cancellation witness dispatches the original action between batches and checks restoration', async t => {
  const {view, meshes, template} = fixture(10);
  const ready = {state: {kind: 'load' as string | null}}, world = {phase: 'menu', stage: 1, tick: 0, rng: 7};
  const frames: (() => void)[] = [];
  fakeGlobal(t, 'window', {});
  fakeGlobal(t, 'requestAnimationFrame', (fn: () => void) => frames.push(fn));
  fakeGlobal(t, 'document', {querySelectorAll: () => [{disabled: false, getClientRects: () => [1], click: () => {ready.state.kind = null;}}]});
  const game = Object.assign(view, {
    camera: new THREE.PerspectiveCamera(), renderer: {...view.renderer, getRenderTarget: () => null},
    initialWarmRoots: () => [template],
    prewarmInitialScene: (units: THREE.InstancedMesh[]) => prewarmInitialSceneBatches(units, [template], {
      draw: (batch, roots) => view.prewarmBatches(batch, false, roots),
      check: () => {if (!ready.state.kind) throw Error('战场准备已取消');},
      yieldFrame: async () => {frames.shift()?.();},
    }),
  });
  const finish = installInitialCancellation(game, ready, world);
  await assert.rejects(game.prewarmInitialScene(meshes), /取消/);
  assert.deepEqual(finish(), {dispatched: true, batches: 1, failure: 'Error: 战场准备已取消', sameWorld: true,
    restoredMeshStates: true, restoredOrder: true, restoredRoots: true, restoredTarget: true, restoredCamera: true});
});

test('image and world witness records only the real render at the specified step', async t => {
  let copies = 0, renders = 0;
  const pixels = new Uint8ClampedArray([3, 2, 1, 255]);
  fakeGlobal(t, 'document', {createElement: () => ({toDataURL: () => 'data:image/png;base64,fixture',
    getContext: () => ({drawImage: () => {copies++;}, getImageData: () => ({data: pixels})})})});
  const view = {canvas: {width: 1, height: 1}, render: (_dt: number, _alpha: number) => ++renders};
  const world = {phase: 'battle', stage: 3, tick: 0, paused: false, captureRun: () => new Map([['tick', world.tick]])};
  const finish = installInitialFrameWitness(view, world, [1, 2]);
  view.render(0, 1);
  world.tick = 1;
  assert.equal(view.render(0, .5), 2);
  world.tick = 3;
  view.render(0, 1);
  const result = await finish();
  assert.equal(copies, 1);
  assert.deepEqual(result.missed, [2]);
  assert.equal(result.captures[0].alpha, .5);
  assert.match(result.captures[0].pixels, /^[0-9a-f]{64}$/);
  assert.match(result.captures[0].world, /^[0-9a-f]{64}$/);
});

test('compiled timing probe observes stock, split and fallback without driving any of them', async t => {
  const observers: {disconnected: boolean}[] = [];
  fakeGlobal(t, 'PerformanceObserver', class {
    static supportedEntryTypes = ['longtask'];
    disconnected = false;
    constructor() { observers.push(this); }
    observe() {}
    takeRecords() { return [{startTime: 100, duration: 120}]; }
    disconnect() { this.disconnected = true; }
  });
  const plain = fixture();
  assert.throws(() => installProductWarmTiming(plain.view, true), /identity/);
  const stock = installProductWarmTiming(plain.view, false);
  await plain.view.prewarmBatches(plain.meshes, true);
  assert.equal(stock().batchCount, 0);
  assert.deepEqual(plain.calls, [['first', 'second', 'third', 'all-templates']]);

  for (const fallback of [false, true]) {
    const {view, meshes, calls} = fixture();
    const candidate = Object.assign(view, {async prewarmInitialScene() {
      if (fallback) await this.prewarmBatches(meshes, true);
      else {
        await this.prewarmBatches(meshes.slice(0, 2), false);
        await this.prewarmBatches(meshes.slice(2), false);
      }
    }});
    const original = candidate.prewarmInitialScene;
    // Exercise the same source serialization used by the isolated browser route.
    const install = new Function('return (' + installProductWarmTiming.toString() + ')')();
    const finish = install(candidate, true);
    await candidate.prewarmBatches([meshes[0]], false);
    await candidate.prewarmInitialScene();
    const measured = finish();
    assert.equal(candidate.prewarmInitialScene, original);
    assert.equal(measured.windows.length, 1);
    assert.equal(measured.batchCount, fallback ? 0 : 2);
    assert.equal(measured.fallback, fallback ? 'compiled-stock-fallback' : null);
    assert.deepEqual(measured.longTasks, [{start: 100, end: 220}]);
    assert.equal(calls.length, fallback ? 2 : 3);
  }
  assert.ok(observers.every(observer => observer.disconnected));
});
