import test from 'node:test';
import assert from 'node:assert/strict';
import {ManagedTextureLoader} from '../src/render/loaders/managed-textures';
import {abortSpecialPreparation} from '../src/simulation/special-stages/bridge';
import {beginSpecialStage, finishSpecialStage, markSpecialReady} from '../src/simulation/special-stages/runtime';
import {challengeMapView, challengeWorld} from './helpers/special-map';

test('cancelling a failed map restores the campaign and preserves its ticket for another entry', async t => {
  const world = challengeWorld();
  const normal = world.terrain;
  const entities = world.entities;
  const view = challengeMapView(t, world);
  const texture = t.mock.method(ManagedTextureLoader.prototype, 'loadAsync', async () => {
    throw Error('injected missing terrain texture');
  });
  world.specialStages.ticket = {stage: world.stage, kind: 'resources', claimed: true};
  const ticket = world.specialStages.ticket;
  assert.ok(beginSpecialStage(world, 'resources', 'ticket'));
  const id = world.specialStages.active!.id;
  await view.syncMap();
  assert.match(view.specialLoadError, /missing terrain texture/);
  assert.equal(abortSpecialPreparation(world, id + '-stale'), false);
  assert.ok(abortSpecialPreparation(world, id));
  await view.syncMap();
  assert.equal(view.specialLoadError, null);
  assert.deepEqual(view.modelErrors, []);
  assert.equal(world.terrain, normal);
  assert.equal(world.entities, entities);
  assert.equal(world.specialStages.ticket, ticket);
  assert.equal(world.specialStages.used.size, 0);
  assert.equal(texture.mock.callCount(), 1);
  const tick = world.tick;
  world.step();
  assert.equal(world.tick, tick + 1);
  assert.ok(beginSpecialStage(world, 'resources', 'ticket'));
  assert.notEqual(world.specialStages.active!.id, id);
});

test('normal reset and special returns reuse bounded terrain identities', () => {
  const world = challengeWorld();
  const endless = world.endlessField;
  const seen = new Map<string, Set<object>>();
  for (let run = 0; run < 3; run++) {
    if (run) { world.resetRun(); world.start(); }
    assert.equal(world.endlessField, endless);
    for (const [index, kind] of (['resources', 'arena', 'dodge'] as const).entries()) {
      world.stage = 4 + index * 3;
      world.prepareStage();
      world.pods = [];
      world.missions.enabled = false;
      world.encounters.enabled = false;
      assert.ok(beginSpecialStage(world, kind, 'fixture'));
      assert.ok(markSpecialReady(world));
      const entries = seen.get(kind) ?? new Set();
      entries.add(world.terrain!);
      seen.set(kind, entries);
      assert.ok(finishSpecialStage(world, 'quit'));
    }
  }
  assert.deepEqual([...seen].map(([kind, entries]) => [kind, entries.size]), [['resources', 1], ['arena', 1], ['dodge', 1]]);
});
