import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as THREE from 'three';
import {UNIT_MATERIAL_PROFILES} from '../src/render/materials/unit-material-profiles';
import {UNIT_MATERIAL_CATALOG} from '../src/render/materials/unit-material-catalog';

const [oldRoot, newRoot, widthArg = '32'] = process.argv.slice(2);
assert.ok(oldRoot && newRoot, 'Expected two project roots');
const initialColumns = Number(widthArg);
assert.ok(initialColumns === 32 || initialColumns === 128);
const moduleAt = (root: string) => import(pathToFileURL(path.resolve(root, 'src/render/materials/unit-material-batch.ts')).href);
const fixed = await moduleAt(oldRoot), grow = await moduleAt(newRoot);
const geometry = new THREE.BufferGeometry();
const slots = [0, 31, 1, 32, 21, 63, 64, 127, 128, 129, 33, 255, 256, 511, 512, 1023, 0];
let cases = 0, steps = 0, reallocations = 0, changedNativeTracks = 0;
function shader() {
 return {uniforms: {} as Record<string, {value: unknown}>, vertexShader: '#include <common>\n#include <project_vertex>',
  fragmentShader: ['common','map_fragment','alphamap_fragment','emissivemap_fragment','normal_fragment_maps',
   'lights_physical_fragment','lights_fragment_end','aomap_fragment','opaque_fragment'].map(key => '#include <' + key + '>').join('\n')};
}
const profiles = new Set(Object.values(UNIT_MATERIAL_PROFILES));
for (const family of ['marine','zergling','hydralisk','roach','high_templar','colossus']) profiles.add(UNIT_MATERIAL_CATALOG[family]);
if (initialColumns === 128) for (const key of ['zergling.death','roach.death','hydralisk.death','marine.death']) profiles.add(UNIT_MATERIAL_CATALOG[key]);
for (const profile of profiles) {
 for (const source of profile.materials) {
  const material = new THREE.MeshStandardMaterial();
  const prepared = {profile, source, textures: {}};
  const a = new fixed.UnitMaterialSurface(prepared, material, 1024);
  const b = new grow.UnitMaterialSurface(prepared, material, 1024, initialColumns);
  try {
   assert.equal(b.texture.image.width, initialColumns);
   const keyAtBirth = b.programKey(geometry, true);
   const bindings = [false, true].map(depth => {
    const old = shader(), fresh = shader();
    a.compile(old, geometry, true, depth); b.compile(fresh, geometry, true, depth);
    assert.equal(fresh.vertexShader, old.vertexShader); assert.equal(fresh.fragmentShader, old.fragmentShader);
    return fresh.uniforms.umState;
   });
   let gpu = new Float32Array(b.data.length);
   for (const [i, slot] of slots.entries()) {
    const previous = b.texture;
    let disposed = 0;
    const onDispose = () => {disposed++;};
    previous.addEventListener('dispose', onDispose);
    const pose = {clip: profile.clips[0]?.name ?? '', seconds: i * .037};
    const context = {runId: 'table-growth', entityId: slot + 1, time: i * .037,
     teamColor: [i % 3 / 3, .27, .6] as const, barrier: {phase: 'start' as const, seconds: i * .037},
     apparition: i % 2 ? {tint: [.1,.6,.9] as const, opacity: i / 20} : undefined,
     refit: i % 3 ? [1,i / 20,1,2] as const : undefined, activity: i % 2, venom: i / 20};
    if (slot === initialColumns) {
     // A pending update belongs to the old stride and must move before first upload.
     a.write(7,pose,context); b.write(7,pose,context);
    }
    a.write(slot, pose, context); b.write(slot, pose, context);
    if (i === 3) {
     // A second write before upload must survive relocation of earlier dirty rows.
     a.write(3, pose, context); b.write(3, pose, context);
    }
    if (i === 9) {
     fixed.restoreMaterialUploads(); grow.restoreMaterialUploads();
     gpu.fill(0);
    }
    a.flush(); b.flush();
    const width = b.texture.image.width, height = b.texture.image.height;
    if (previous !== b.texture) {
     assert.equal(disposed, 1);
     assert.notEqual(previous.source,b.texture.source);
     assert.notEqual(previous.image.data.buffer,b.data.buffer);
     assert.equal(b.programKey(geometry, true),keyAtBirth);
     assert.equal(b.texture.updateRanges.length, 0);
     gpu = new Float32Array(b.data.length);
     reallocations++;
    } else assert.equal(disposed, 0);
    previous.removeEventListener('dispose', onDispose);
    for (const uniform of bindings) assert.equal(uniform.value, b.texture);
    if (b.texture.updateRanges.length) for (const range of b.texture.updateRanges) {
     assert.equal(Math.floor(range.start / (4 * width)), Math.floor((range.start + range.count - 1) / (4 * width)));
     gpu.set(b.data.subarray(range.start, range.start + range.count), range.start);
    } else gpu.set(b.data);
    for (let y = 0; y < height; y++) {
     const expected = a.data.subarray(y * 1024 * 4, (y * 1024 + width) * 4);
     assert.deepEqual(gpu.subarray(y * width * 4, (y + 1) * width * 4), expected);
    }
    a.texture.onUpdate(a.texture); b.texture.onUpdate(b.texture);
    steps++;
   }
   assert.equal(b.texture.image.width, 1024);
   assert.throws(() => b.write(1024, {clip: '', seconds: 0}));
   if (initialColumns === 128) {
    const refs = new Set<number>();
    function collect(value:unknown) {
     if (!value || typeof value !== 'object') return;
     if ('id' in value && 'default' in value) refs.add(Number(value.id));
     for (const item of Object.values(value)) collect(item);
    }
    collect(source.layers);
    for (const composite of profile.composites) for (const part of composite.parts)
     if (part.material.type===1 && part.material.index===source.index) collect(part.alpha);
    // Same slot and all other inputs fixed: require an original track to change a stored texel.
    let changed=false;
    for (const clip of profile.clips) {
     if (changed) break;
     for (const track of clip.tracks) {
      if (!refs.has(track.id)) continue;
      const next=track.values.findIndex((v,index)=>index>0 && JSON.stringify(v)!==JSON.stringify(track.values[index-1]));
      if (next<1) continue;
      const snapshots=[];
      for (const t of [track.frames[next-1],track.frames[next]]) {
       const pose={clip:profile.clips[0]?.name??'',seconds:0,attackClip:clip.name,attackSeconds:t};
       a.write(15,pose); b.write(15,pose);
       const slot=(table:Float32Array)=>Array.from({length:40},(_,y)=>Array.from(table.subarray(4*(y*1024+15),4*(y*1024+16))));
       const old=slot(a.data); assert.deepEqual(slot(b.data),old); snapshots.push(old);
      }
      if (JSON.stringify(snapshots[0])!==JSON.stringify(snapshots[1])) {changed=true;changedNativeTracks++;break;}
     }
    }
   }
   cases++;
  } finally {a.texture.dispose(); b.texture.dispose(); a.material.dispose(); b.material.dispose(); material.dispose();}
 }
}
geometry.dispose();
assert.ok(cases > 0 && reallocations >= cases);
if (initialColumns === 128) assert.ok(changedNativeTracks > 0);
console.log(JSON.stringify({profiles: profiles.size, cases, steps, reallocations, changedNativeTracks, initialColumns, largestSlot: 1023}));
