import assert from 'node:assert/strict';
import test from 'node:test';
import {BufferGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Scene} from 'three';
import {SourceDrawBatch, type SourceQuad} from '../src/render/effects/source/draw-batch';
import {SOURCE_EFFECTS} from '../src/render/effects/source/player';
import {sourcePhase} from '../src/render/effects/source/timeline';
import {WarmedEffectMeshes} from '../src/render/scene/warmed-effect-meshes';

test('growing an effect batch releases its old warm-up record and preserves the live mesh', () => {
 const warmed = new WarmedEffectMeshes(), scene = new Scene(), staging = new Scene();
 const definition = SOURCE_EFFECTS.ProtossShieldRipple;
 const source = definition.displacementMaterials?.[0];
 assert.ok(source);
 const batch = new SourceDrawBatch(scene, {definition, source, textures: {}});
 const old = batch.mesh;
 warmed.add(old).add(old);
 staging.add(old);
 scene.add(old);
 assert.deepEqual([...warmed], [old]);
 const quad: SourceQuad = {matrix: new Matrix4(), color: [1,1,1,.5], uv: [0,0,1,1], phase: sourcePhase(definition,.1)};
 batch.begin();
 for (let i = 0; i < 65; i++) batch.add(quad);
 batch.end();
 assert.equal(batch.mesh.count, 65);
 assert.notEqual(batch.mesh, old);
 assert.equal(warmed.size, 0);
 warmed.add(batch.mesh);
 batch.dispose();
 assert.equal(warmed.size, 0);
});

test('a trial can forget a detached effect and a context reset permits warming it again', () => {
 const warmed = new WarmedEffectMeshes(), mesh = new InstancedMesh(new BufferGeometry(), new MeshBasicMaterial(), 1);
 warmed.add(mesh);
 assert.equal(warmed.delete(mesh), true);
 assert.equal(warmed.delete(mesh), false);
 warmed.add(mesh);
 warmed.clear();
 assert.equal(warmed.size, 0);
 warmed.add(mesh);
 mesh.dispose();
 assert.equal(warmed.size, 0);
 mesh.geometry.dispose();
 mesh.material.dispose();
});
