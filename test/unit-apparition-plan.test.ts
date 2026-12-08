import assert from 'node:assert/strict';
import test from 'node:test';
import {
  newRunNeedsUnitApparitions,
  snapshotNeedsUnitApparitions,
  worldNeedsUnitApparitions,
} from '../src/app/unit-apparition-plan';
import type {Race} from '../src/data/races';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {PREVIOUS_RUN_SCHEMA, RUN_SCHEMA} from '../src/simulation/persistence/run-snapshot';
import {createContentPlan} from '../src/simulation/progression/run-content';
import {grantEquipment, newEquipmentAccount} from '../src/simulation/starship/inventory';
import {createEquipmentProjections} from '../src/simulation/starship/projections';
import {World} from '../src/simulation/world';

const seed = 7;

function menu(race: Race) {
  return new World({race, seed, difficulty: 'easy', equipmentAccount: newEquipmentAccount(seed)});
}

function start(world: World, race: Race) {
  assert.ok(world.start(undefined, createContentPlan(seed, race, 'easy')));
}

test('a current unequipped Terran run skips the extra pass at new game, save import and deployment', () => {
  const world = menu('terran');
  assert.equal(newRunNeedsUnitApparitions(world, 'terran', true), false);
  start(world, 'terran');
  const save = world.captureRun();
  const archive = writeArchive({profile: world.permanentProfile.exportJSON(), equipment: save.starship!.runtime.account, run: save});
  const restored = readArchive(archive).bundle.run;
  assert.ok(restored);
  assert.equal(snapshotNeedsUnitApparitions(restored), false);
  assert.equal(worldNeedsUnitApparitions(world), false);
  assert.deepEqual(world.captureRun(), save);
});

test('equipped purple recall prepares its first projection before one exists', () => {
  const world = menu('terran');
  const item = grantEquipment(world.starship.account, {template: 'special.recall.4', race: 'terran', slot: 'defense3'}, 'preload-recall', {kind: 'warehouse'});
  assert.ok(item.ok);
  assert.equal(newRunNeedsUnitApparitions(world, 'terran', true), false);
  assert.ok(world.equipItem(item.value.id, 'defense3').ok);
  assert.equal(newRunNeedsUnitApparitions(world, 'terran', true), true);
  start(world, 'terran');
  assert.equal(world.starship.projections.size, 0);
  assert.equal(worldNeedsUnitApparitions(world), true);
  assert.equal(snapshotNeedsUnitApparitions(world.captureRun()), true);
});

test('an in-flight run with a materialized projection prepares it even with empty equipment slots', () => {
  const world = menu('terran');
  start(world, 'terran');
  assert.equal(worldNeedsUnitApparitions(world), false);
  const copies = createEquipmentProjections(world, world.allies()[0], 1, 'recall', 8, 0.5, 0.5);
  assert.equal(copies.length, 1);
  assert.equal(worldNeedsUnitApparitions(world), true);
  assert.equal(snapshotNeedsUnitApparitions(world.captureRun()), true);
});

test('a previous-version archive keeps the complete preload on its first restore', () => {
  const world = menu('terran');
  start(world, 'terran');
  const save = world.captureRun();
  Object.assign(save, {schema: PREVIOUS_RUN_SCHEMA});
  const archive = writeArchive({profile: world.permanentProfile.exportJSON(), equipment: save.starship!.runtime.account, run: save});
  const restored = readArchive(archive).bundle.run;
  assert.ok(restored);
  assert.equal(restored.schema, RUN_SCHEMA);
  assert.equal(snapshotNeedsUnitApparitions(restored), true);
});

for (const race of ['protoss', 'zerg'] as const) {
  test(`${race} keeps the full preload at new game and on reading its own save`, () => {
    const world = menu(race);
    assert.equal(newRunNeedsUnitApparitions(world, race, true), true);
    start(world, race);
    assert.equal(worldNeedsUnitApparitions(world), true);
    assert.equal(snapshotNeedsUnitApparitions(world.captureRun()), true);
  });
}
