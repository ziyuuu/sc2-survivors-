import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {SpecialTerrain} from '../src/simulation/special-stages/terrain';
import {beginSpecialStage, finishSpecialStage, markSpecialReady} from '../src/simulation/special-stages/runtime';
import {challengeMapView, challengeWorld} from './helpers/special-map';

test('a failed special map waits for player retry and consumes the entrance once the map is ready', async t => {
  const world = challengeWorld();
  const normal = world.terrain;
  const view = challengeMapView(t, world);
  let healthy = false;
  const texture = t.mock.method(THREE.TextureLoader.prototype, 'loadAsync', async () => {
    if (!healthy) throw Error('injected image decoding failure');
    return new THREE.Texture({width: 4, height: 4});
  });

  assert.ok(beginSpecialStage(world, 'resources', 'fixture'));
  const id = world.specialStages.active!.id;
  const terrain = world.terrain;
  assert.ok(terrain instanceof SpecialTerrain);
  await view.syncMap();
  assert.equal(view.assetsPending, 0);
  assert.equal(view.mapSwitching, false);
  assert.equal(view.mapViews.has(terrain), false);
  assert.equal(view.specialMapReady, false);
  assert.match(view.specialLoadError, /injected image decoding failure/);
  assert.equal(world.paused, false);
  const tick = world.tick;
  world.step();
  assert.equal(world.tick, tick);
  assert.equal(world.specialStages.used.size, 0);

  healthy = true;
  assert.equal(view.retrySpecialAssets(id + '-stale'), false);
  for (let i = 0; i < 3; i++) await view.syncMap();
  assert.equal(texture.mock.callCount(), 1);

  assert.equal(view.retrySpecialAssets(id), true);
  await view.mapJob;
  assert.ok(texture.mock.callCount() > 1);
  assert.equal(view.specialMapReady, true);
  assert.equal(view.mapTerrain, terrain);
  assert.deepEqual(view.modelErrors, []);
  assert.ok(markSpecialReady(world));
  assert.equal(markSpecialReady(world), false);
  assert.deepEqual([...world.specialStages.used], [world.stage]);
  const activeTick = world.tick;
  world.step();
  assert.equal(world.tick, activeTick + 1);
  assert.ok(finishSpecialStage(world, 'quit'));
  await view.syncMap();
  assert.equal(view.mapTerrain, normal);
  assert.deepEqual(view.modelErrors, []);
});
