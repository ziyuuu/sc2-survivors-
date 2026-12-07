import type {TestContext} from 'node:test';
import * as THREE from 'three';
import {configurePlatformAssetUrl} from '../../src/assets/manifest';
import {BattleRenderer} from '../../src/render/scene/battle-renderer';
import {FlatTerrain} from '../../src/simulation/movement/flat-terrain';
import {World} from '../../src/simulation/world';

export function challengeWorld() {
  const world = new World({
    difficulty: 'hard', seed: 529, sandbox: true, waves: false, terrain: new FlatTerrain(), obstacles: [],
    initial: ['marine', 'marauder', 'reaper', 'hellion'],
  });
  world.start();
  world.stage = 4;
  world.prepareStage();
  world.pods = [];
  world.missions.enabled = false;
  world.encounters.enabled = false;
  return world;
}

export function challengeMapView(t: TestContext, world: World) {
  const flag = '__SC2_PACKED_GRAPHICS__';
  const previous = Object.getOwnPropertyDescriptor(globalThis, flag);
  Object.defineProperty(globalThis, flag, {value: false, configurable: true});
  configurePlatformAssetUrl(id => 'https://runtime-audit.invalid/' + id);
  t.after(() => {
    configurePlatformAssetUrl(null);
    if (previous) Object.defineProperty(globalThis, flag, previous);
    else Reflect.deleteProperty(globalThis, flag);
  });

  const original = {setVisible() {}, update() {}};
  const gpu = new Map();
  return Object.assign(Object.create(BattleRenderer.prototype), {
    world, scene: new THREE.Scene(), cameraTarget: new THREE.Vector3(), filterTextures() {},
    mapViews: new Map([[world.terrain, original]]), mapTerrain: world.terrain, mapView: original,
    mapSwitching: false, assetsPending: 0, modelErrors: [], initialAssetsLoaded: true, gpu,
    ensureUnitVariant: async (key: string) => { gpu.set(key, true); return true; },
  });
}
