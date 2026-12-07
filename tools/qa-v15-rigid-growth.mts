import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {transformSync} from 'esbuild';
import * as THREE from 'three';
import {WebGLLights} from 'three/src/renderers/webgl/WebGLLights.js';
import {WebGLPrograms} from 'three/src/renderers/webgl/WebGLPrograms.js';
import {loadSourceEffect, type SourceEffectResource} from '../src/render/effects/source/materials';
import type {RigidSourceBatch} from '../src/render/effects/source/rigid-batch';
import type {SourceEffectDefinition, SourcePhase} from '../src/render/effects/source/types';
import {sharedMaterialTextures} from '../src/render/materials/shared-textures';
import {SceneLighting} from '../src/render/scene/scene-lighting';
import {combatPreloadPlan} from '../src/app/combat-preload-plan';

const source = new URL('../src/render/effects/source/rigid-batch.ts', import.meta.url);
const repo = new URL('../', import.meta.url);
const baselineCommit = '4a197a409ef251bdcc2c9c24127ff25326ce0cd9';
const args = process.argv.slice(2), useLayout = args[0] === '--layout';
if (useLayout) args.shift();
const [flag, selectedFile, ...extra] = args;
assert.ok(!flag || flag === '--source' && selectedFile && !extra.length, 'Expected --source <rigid-batch.ts>');
const normalize = (data: string) => data.replaceAll('\r\n', '\n');
const frozen = normalize(execFileSync('git', ['show', `${baselineCommit}:src/render/effects/source/rigid-batch.ts`],
 {cwd: repo, encoding: 'utf8', windowsHide: true}));
async function fromPatch(name: string) {
 const patch = await fs.readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
 const lines = normalize(patch).split('\n'), hunk = lines.findIndex(line => line.startsWith('@@ '));
 const match = /^@@ -(\d+),\d+ \+\d+,\d+ @@/.exec(lines[hunk]);
 assert.ok(match && lines.filter(line => line.startsWith('@@ ')).length === 1);
 const body = lines.slice(hunk + 1), apply = (marker: string) => body.filter(line => line.startsWith(' ') || line.startsWith(marker)).map(line => line.slice(1));
 const before = apply('-'), after = apply('+'), offset = Number(match[1]) - 1;
 const patched = frozen.split('\n');
 assert.deepEqual(patched.slice(offset, offset + before.length), before);
 patched.splice(offset, before.length, ...after);
 return patched.join('\n');
}
const retainOnly = await fromPatch('v15-rigid-growth-program-20261207.patch');
const layout = await fromPatch('v15-rigid-growth-instance-layout-20261207.patch');
const current = normalize(await fs.readFile(selectedFile ?? source, 'utf8'));
const preservesLayout = useLayout || current === layout;
const patched = preservesLayout ? layout : retainOnly;
assert.ok(current === frozen || current === patched, 'The selected rigid-batch.ts differs from both exact source versions');
const candidateApplied = current === patched;
type BatchModule = {RigidSourceBatch: typeof RigidSourceBatch};
async function importVersion(name: string, code: string) {
 const target = `${source.href}?qa-rigid-growth-${name}`;
 const hook = registerHooks({load(url, context, nextLoad) {
  if (url !== target) return nextLoad(url, context);
  const result = transformSync(code, {loader: 'ts', format: 'esm', target: 'es2022', sourcefile: `rigid-growth-${name}.ts`});
  return {source: result.code, format: 'module', shortCircuit: true};
 }});
 try {return (await import(target) as BatchModule).RigidSourceBatch;}
 finally {hook.deregister();}
}
const Original = await importVersion('original', frozen);
const Candidate = candidateApplied && !selectedFile
 ? (await import('../src/render/effects/source/rigid-batch') as BatchModule).RigidSourceBatch
 : await importVersion('candidate', candidateApplied ? current : patched);

// The production definition, asset lookup, hash validation, skin and GLB parser
// run here. Node substitutes texture image objects only, with no GPU or pixels.
const definitions = JSON.parse(await fs.readFile('src/render/effects/source/catalog.json', 'utf8')) as Record<string, SourceEffectDefinition>;
const planned = combatPreloadPlan({race: 'zerg', stage: 12, difficulty: 'normal'}).sources;
assert.ok(planned.includes('LurkerAttackSpikeEx2'));
const readAsset = async (url: string) => {
 assert.match(url, /^\.?\/?assets\/[\w\-./]+$/);
 assert.ok(!url.split('/').includes('..'));
 return fs.readFile(`public/${url.replace(/^\.?\//, '')}`);
};
const originalFetch = globalThis.fetch, originalImage = sharedMaterialTextures.image, originalCube = sharedMaterialTextures.cube;
globalThis.fetch = async input => new Response(new Uint8Array(await readAsset(String(input))));
sharedMaterialTextures.image = async url => {
 const data = await readAsset(url);
 assert.ok(data.length > 24);
 return new THREE.Texture({src: url});
};
sharedMaterialTextures.cube = async urls => {
 await Promise.all(urls.map(readAsset));
 return new THREE.CubeTexture();
};
const resources: SourceEffectResource[] = [];
try {
 for (const id of ['LurkerAttackSpikeEx2', 'LurkerMPAttackSpike', 'NeedleSpinesWeapon', 'AcidSpinesWeapon']) {
  assert.ok(definitions[id]);
  resources.push(await loadSourceEffect(definitions[id]));
 }
} finally {
 globalThis.fetch = originalFetch;
 sharedMaterialTextures.image = originalImage;
 sharedMaterialTextures.cube = originalCube;
}

type Part = {mesh: THREE.InstancedMesh; surface: {material: THREE.Material; texture: THREE.DataTexture; data: Float32Array};
 normal: THREE.InstancedBufferAttribute; rawNormal: THREE.InstancedBufferAttribute; retainedMaterial?: THREE.Material};
const parts = (batch: InstanceType<typeof Original>) => (batch as unknown as {parts: Part[]}).parts;
function add(batch: InstanceType<typeof Original>, resource: SourceEffectResource, from: number, end: number) {
 const clip = resource.definition.materialProfile.clips.find(clip => /^Attack/i.test(clip.name)) ?? resource.definition.materialProfile.clips[0];
 assert.ok(clip);
 for (let index = from; index < end; index++) {
  const seconds = Math.min(clip.duration, (index % 11) * .016), phase: SourcePhase = {clip, seconds, cycle: 0, offset: 0};
  batch.add({key: `spike-${index}`, model: resource.definition.id, seed: index, age: seconds,
   placement: {x: index * .2, y: .1, z: index % 9, facing: index / 5}}, phase);
 }
}
const camera = new THREE.PerspectiveCamera();
const hdr = new THREE.WebGLRenderTarget(1280, 800, {type: THREE.HalfFloatType});
const renderer = {getRenderTarget: () => hdr, toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace,
 state: {buffers: {depth: {getReversed: () => false}}}, shadowMap: {enabled: true, type: THREE.PCFShadowMap}} as unknown as THREE.WebGLRenderer;
const programCache = WebGLPrograms(renderer, {get: () => null}, {has: () => false},
 {logarithmicDepthBuffer: false, precision: 'highp', getMaxPrecision: () => 'highp'}, {}, {numPlanes: 0, numIntersection: 0});
function makeScene() {
 const scene = new THREE.Scene(), surface = new THREE.Scene();
 const lighting = new SceneLighting(scene);
 lighting.bind(undefined); // Char profile, matching the frozen stage-12 fixture.
 lighting.key.castShadow = true;
 scene.fog = new THREE.FogExp2(0x2a1410, .002);
 scene.add(surface);
 const lights = WebGLLights({get: () => null});
 lights.setup([lighting.ambient, lighting.key]);
 const key = (mesh: THREE.InstancedMesh, material = mesh.material as THREE.Material) =>
  programCache.getProgramCacheKey(programCache.getParameters(material, lights.state, [lighting.key], scene, mesh, []));
 return {scene, surface, key};
}
function shader(mesh: THREE.InstancedMesh) {
 const material = mesh.material as THREE.Material;
 const source = material.type === 'MeshBasicMaterial' ? THREE.ShaderLib.basic : THREE.ShaderLib.standard;
 const generated = {vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: THREE.UniformsUtils.clone(source.uniforms)};
 material.onBeforeCompile(generated as any, renderer);
 return generated;
}
function afterColour(mesh: THREE.InstancedMesh, scene: THREE.Scene, material = mesh.material as THREE.Material) {
 mesh.onAfterRender(renderer, scene, camera, mesh.geometry, material, {} as THREE.Group);
}
function disposal(resource: {addEventListener: (type: 'dispose', fn: () => void) => unknown}) {
 let calls = 0;
 resource.addEventListener('dispose', () => calls++);
 return () => calls;
}

const tested = [];
for (const resource of resources) {
 const left = makeScene(), right = makeScene();
 const old = Original.create(resource, left.surface), fresh = Candidate.create(resource, right.surface);
 if (!old || !fresh) { assert.equal(old, fresh); continue; }
 const id = resource.definition.id;
 for (const batch of [old, fresh]) { batch.begin(); add(batch, resource, 0, 64); batch.end(); }
 const startParts = parts(fresh).map(part => ({mesh: part.mesh, surface: part.surface, key: right.key(part.mesh), shader: shader(part.mesh),
  materialDisposals: disposal(part.surface.material), textureDisposals: disposal(part.surface.texture),
  geometryDisposals: disposal(part.mesh.geometry), meshDisposals: disposal(part.mesh)}));
 const oldMaterialDisposals = parts(old).map(part => disposal(part.surface.material));
 for (const part of parts(old)) afterColour(part.mesh, left.scene);
 for (const part of parts(fresh)) afterColour(part.mesh, right.scene);

 for (const batch of [old, fresh]) { batch.begin(); add(batch, resource, 0, 65); }
 const intermediate = parts(fresh).map(part => ({mesh: part.mesh, materialDisposals: disposal(part.surface.material),
  textureDisposals: disposal(part.surface.texture)}));
 for (const [i, part] of parts(fresh).entries()) {
  const control = parts(old)[i];
  assert.equal(fresh.report().instances, 65);
  assert.equal(fresh.report().capacity, 128);
  assert.equal(part.retainedMaterial, startParts[i].surface.material);
  assert.equal(right.key(part.mesh), left.key(control.mesh));
  assert.deepEqual(part.mesh.instanceMatrix.array, control.mesh.instanceMatrix.array);
  assert.deepEqual(part.surface.data, control.surface.data);
 }
 for (const batch of [old, fresh]) { add(batch, resource, 65, 129); batch.end(); }
 for (const [i, part] of parts(fresh).entries()) {
  const previous = startParts[i], other = parts(old)[i], middle = intermediate[i];
  assert.equal(oldMaterialDisposals[i](), 1);
  assert.deepEqual([previous.materialDisposals(), previous.textureDisposals(), previous.geometryDisposals(), previous.meshDisposals()], [0, 1, 1, 1]);
  assert.deepEqual([middle.materialDisposals(), middle.textureDisposals()], [1, 1]);
  assert.equal(part.retainedMaterial, previous.surface.material);
  assert.equal(part.mesh.count, 129);
  assert.equal(part.mesh.instanceMatrix.count, 256);
  assert.equal(part.mesh.instanceColor, null);
  for (const name of ['normal', 'rawNormal'] as const) assert.deepEqual(part[name].array, other[name].array);
  assert.deepEqual(part.mesh.instanceMatrix.array, other.mesh.instanceMatrix.array);
  assert.deepEqual(part.surface.data, other.surface.data);
  const next = shader(part.mesh);
  assert.equal(next.vertexShader, previous.shader.vertexShader);
  assert.equal(next.fragmentShader, previous.shader.fragmentShader);
  assert.equal(next.uniforms.umState.value, part.surface.texture);
  assert.equal(previous.shader.uniforms.umState.value, previous.surface.texture);
  assert.equal(right.key(part.mesh), previous.key);
  assert.equal(right.key(part.mesh), left.key(other.mesh));

  const depth = new THREE.MeshDepthMaterial();
  afterColour(middle.mesh, right.scene);
  afterColour(part.mesh, right.scene, depth);
  afterColour(part.mesh, new THREE.Scene());
  const count = part.mesh.count;
  part.mesh.count = 0;
  afterColour(part.mesh, right.scene);
  part.mesh.count = count;
  assert.equal(previous.materialDisposals(), 0);
  afterColour(part.mesh, right.scene);
  afterColour(part.mesh, right.scene);
  assert.equal(previous.materialDisposals(), 1);
  assert.equal(part.retainedMaterial, undefined);
  depth.dispose();
 }
 const activeDisposals = parts(fresh).map(part => disposal(part.surface.material));
 old.dispose();
 fresh.dispose();
 assert.ok(activeDisposals.every(calls => calls() === 1));
 assert.equal(right.surface.children.length, 0);

 const group = makeScene();
 for (let attempt = 0; attempt < 3; attempt++) {
  const one = Candidate.create(resource, group.surface)!, other = Candidate.create(resource, group.surface)!;
  const displaced = parts(one).map(part => disposal(part.surface.material));
  const shared = parts(other).map(part => disposal(part.surface.material));
  one.begin(); add(one, resource, 0, 65); one.end();
  assert.ok(displaced.every(calls => calls() === 0));
  one.dispose(); // The replacement never draws.
  assert.ok(displaced.every(calls => calls() === 1));
  assert.ok(shared.every(calls => calls() === 0));
  assert.equal(group.surface.children.length, parts(other).length);
  other.dispose();
  assert.ok(shared.every(calls => calls() === 1));
  assert.equal(group.surface.children.length, 0);
 }
 tested.push({id, sourceDigest: resource.definition.materialProfile.glbSha256, parts: startParts.length,
  oldTable: startParts.map(({surface}) => ({width: surface.texture.image.width, height: surface.texture.image.height, cpuBytes: surface.data.byteLength})),
  capacity: [64, 128, 256], instances: [64, 65, 129], repeatedSceneReleases: 3});
}
assert.ok(tested.some(row => row.id === 'LurkerAttackSpikeEx2'));
assert.ok(tested.length > 1, 'Expected more than one production rigid effect');
const sharedScene = makeScene();
const together = resources.flatMap(resource => {
 const batch = Candidate.create(resource, sharedScene.surface);
 return batch ? [{resource, batch, old: parts(batch).map(part => disposal(part.surface.material))}] : [];
});
for (const {batch, resource} of together) {batch.begin(); add(batch, resource, 0, 65); batch.end();}
for (const [index, {batch, old}] of together.entries()) {
 for (const part of parts(batch)) afterColour(part.mesh, sharedScene.scene);
 assert.ok(old.every(calls => calls() === 1));
 assert.ok(together.slice(index + 1).every(item => item.old.every(calls => calls() === 0)));
 batch.dispose();
}
assert.equal(sharedScene.surface.children.length, 0);
const spikeResource = resources.find(resource => resource.definition.id === 'LurkerAttackSpikeEx2')!;
const warmProbe = makeScene(), warmed = Candidate.create(spikeResource, warmProbe.surface)!;
const warmMesh = parts(warmed)[0].mesh;
const meshWithoutColour = warmProbe.key(warmMesh);
warmMesh.setColorAt(0, new THREE.Color(1, 1, 1)); // The production prewarmBatches call.
const meshWithColour = warmProbe.key(warmMesh);
assert.ok(warmMesh.instanceColor?.array.every(value => value === 1));
assert.notEqual(meshWithoutColour, meshWithColour);
warmed.begin();
add(warmed, spikeResource, 0, 64);
warmMesh.setColorAt(7, new THREE.Color(.25, .5, .75));
const previousColors = new Float32Array(warmMesh.instanceColor!.array);
add(warmed, spikeResource, 64, 65); warmed.end();
const enlarged = parts(warmed)[0];
if (preservesLayout) {
 const colors = enlarged.mesh.instanceColor;
 assert.ok(colors);
 assert.equal(colors.count, 128);
 assert.deepEqual(colors.array.slice(0, previousColors.length), previousColors);
 assert.ok(colors.array.slice(previousColors.length).every(value => value === 1));
 assert.equal(warmProbe.key(enlarged.mesh), meshWithColour);
 add(warmed, spikeResource, 65, 129); warmed.end();
 const expandedAgain = enlarged.mesh.instanceColor!;
 assert.equal(expandedAgain.count, 256);
 assert.deepEqual(expandedAgain.array.slice(0, previousColors.length), previousColors);
 assert.ok(expandedAgain.array.slice(previousColors.length).every(value => value === 1));
 assert.equal(warmProbe.key(enlarged.mesh), meshWithColour);
} else {
 assert.equal(enlarged.mesh.instanceColor, null);
 assert.equal(warmProbe.key(enlarged.mesh), meshWithoutColour);
}
assert.equal(enlarged.retainedMaterial, warmMesh.material);
warmed.dispose();
hdr.dispose();
console.log(JSON.stringify({mode: 'production resource and Three.js shader/cache-key contracts without a GL context', stage12IncludesSpikes: true,
 baselineCommit, sourceMode: candidateApplied ? 'already-applied' : 'patch-loaded-in-memory', simultaneousSourceModels: together.length,
 warmupInstanceColor: {capacity: 64, allWhite: true, changedProgramKey: true, copiedToGrownMesh: preservesLayout}, tested}));
