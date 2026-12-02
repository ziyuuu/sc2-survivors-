/** Count applications, payments and transfers for short-lived packs and armored targets. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {prepare} from './lib/nine-encounter-setup.mts';
import {encounterSpawnPoint, encounterWaves} from './lib/nine-encounter-combat.mts';
import type {Entity} from '../src/simulation/types';

const label = process.argv[2] ?? 'current';
assert(/^[\w-]+$/.test(label));
const fields = ['ground', 'air', 'armored'] as const;
const results = [];
for (const seed of [17, 113, 43, 227]) {
  for (const field of fields) {
    const {w: world} = prepare({branch: 'zerg-plague', seed, points: 12, difficulty: 'normal', kit: true, alt: false});
    world['scheduledStage'] = world.stage;
    world['eventPlan'].length = 0;
    world.visual = () => {};
    world.endStage = () => {};
    const waves = encounterWaves(world, field === 'armored' ? 'single' : field);
    let state = seed >>> 0;
    const draw = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
    const units = new Map<number, Entity>();
    const applied = new Map<number, number>(), died = new Map<number, number>();
    const paid = new Set<number>(), spread = new Set<number>(), natural = new Set<number>();
    const plague = world.expedition.plague!;
    const transfersAtStart = plague.totals.B01 ?? 0;
    let cursor = plague.serial, allTransfers = 0, transfers = 0, damagePaid = 0;
    for (let frame = 0; frame < 3600 && world.phase === 'battle'; frame++) {
      if (field === 'armored' && frame % 900 === 0) {
        const types = ['ultralisk', 'roach', 'hydralisk', 'ravager'] as const;
        for (const [index, type] of types.entries()) {
          const point = {x: (index % 2) * 3 - 1.5, z: 9 + Math.floor(index / 2) * 2};
          const unit = world.spawnSpecial(type, index === 0 ? 'boss' : 'elite', point, {stage: 18, progress: 1, density: 1});
          assert(unit);
          units.set(unit.id, unit);
        }
      } else if (field !== 'armored') {
        for (const type of waves.get(frame) ?? []) {
          const point = encounterSpawnPoint(frame, field, draw);
          const unit = world.addUnit(type, 'zerg', point.x, point.z);
          units.set(unit.id, unit);
        }
      }
      world.step();
      if (plague.serial > cursor) {
        for (const receipt of plague.receipts) {
          if (receipt.id <= cursor) continue;
          if (receipt.card === 'B01' && receipt.type === 'spread') allTransfers++;
          if (!units.has(receipt.target)) continue;
          if (receipt.type === 'apply' && (receipt.card === 'W02' || receipt.card === 'W05') && !applied.has(receipt.target)) {
            applied.set(receipt.target, frame);
          }
          if (receipt.type === 'spread' && receipt.card === 'B01') {
            transfers++;
            spread.add(receipt.target);
          }
          if (receipt.value > 0 && (receipt.type === 'tick' || (receipt.type === 'burst' && receipt.card === 'G03'))) {
            paid.add(receipt.target);
            damagePaid += receipt.value;
            if (receipt.type === 'tick') natural.add(receipt.target);
          }
        }
        cursor = plague.serial;
      }
      for (const [id, unit] of units) if (unit.hp <= 0 && !died.has(id)) died.set(id, frame);
    }
    assert.equal(allTransfers, (plague.totals.B01 ?? 0) - transfersAtStart, 'A transfer receipt was lost');
    const delays = [...applied].filter(([id]) => died.has(id)).map(([id, frame]) => died.get(id)! - frame);
    results.push({
      seed, field, enemies: units.size, dead: died.size, applied: applied.size,
      deadBeforeSecond: delays.filter(frames => frames < 60).length,
      diedBeforeQuarter: delays.filter(frames => frames < 15).length,
      diedBeforeHalf: delays.filter(frames => frames < 30).length,
      naturalTargets: natural.size, paidTargets: paid.size, spreadTargets: spread.size, transfers,
      damagePaid: Math.round(damagePaid)
    });
  }
}
const directory = 'reports/local/six-balance';
fs.mkdirSync(directory, {recursive: true});
fs.writeFileSync(directory + '/plague-' + label + '.json', JSON.stringify(results));
for (const field of fields) {
  const totals: Record<string, number> = {};
  for (const row of results.filter(row => row.field === field)) {
    for (const [key, value] of Object.entries(row)) {
      if (key !== 'seed' && typeof value === 'number') totals[key] = (totals[key] ?? 0) + value;
    }
  }
  console.log(label, field, JSON.stringify(totals));
}
