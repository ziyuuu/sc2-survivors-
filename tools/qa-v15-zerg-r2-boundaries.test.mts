// Run in a quiet CPU slot: node --import tsx --test tools/qa-v15-zerg-r2-boundaries.test.mts
import test from 'node:test';
import assert from 'node:assert/strict';
import {RunSession} from '../src/app/run-session.ts';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map.ts';
import {campaign18Schedule, type Campaign18Special} from '../src/data/campaign18.ts';
import {TUNING} from '../src/data/game.ts';
import {planZergCampaign} from '../src/data/zerg-six-encounters.ts';
import {SaveRepository, type SaveBackend} from '../src/persistence/save-repository.ts';
import {readArchive} from '../src/persistence/archive.ts';
import {World} from '../src/simulation/world.ts';
import type {Entity} from '../src/simulation/types.ts';
import {admitZergEncounters, applyEnemySixBody, applyExperienceBody, isExperience} from '../src/simulation/zerg-encounters.ts';

const seed = 17, recipe = chooseCampaignMap(seed), dt = TUNING.step;
const stamp = {stage: 12, progress: 0, density: 1} as const;

class MemorySlots implements SaveBackend {
  private slots: (string | null)[] = [null, null, null];
  async read() { return this.slots.slice(); }
  async commit(raw: string, expected?: unknown) {
    assert.equal(expected, this.slots[0]);
    this.slots = [raw, this.slots[0], this.slots[1]];
  }
}

function world(equipment = false) {
  const w = new World({seed, race: 'zerg', difficulty: 'normal', terrain: campaignTerrain(recipe), obstacles: []});
  w.starship.enabled = equipment;
  if (w.starship.account.tutorial) w.starship.account.tutorial.status = 'completed';
  return w;
}

function battle(equipment = false) {
  const w = world(equipment);
  assert.ok(w.start());
  assert.equal(w.extraZergWavesEnabled, true);
  // Suppress incidental economic/mission queues in these capacity fixtures.
  w.missions.enabled = w.encounters.enabled = false;
  w.pods = [];
  for (const group of w.expedition.building!.groups) group.enabled = false;
  return w;
}

function quietWaveInputs(w: World) {
  w.nextWave = w.stageStartedAt + w.duration + 1;
  w.nextEvent = w.eventPlan.length;
  w.specialPlan = [];
  w.nextSpecial = 0;
  w.nextExpansionAt = w.nextWave;
  w.missions.enabled = w.encounters.enabled = false;
}

function campaign() {
  const w = battle();
  w.stage = 12;
  w.prepareStage();
  quietWaveInputs(w);
  return w;
}

function atTime(w: World, time: number) {
  w.time = time;
  w.tick = Math.round(time / dt);
  w.stageElapsed = time - w.stageStartedAt;
}

function beforeStep(w: World, time: number) {
  atTime(w, time - dt);
  w.step();
}

function inert(u: Entity, hp = 100) {
  u.hp = u.maxHp = hp;
  u.weaponDamage = u.moveSpeed = 0;
  u.weaponCooldown = u.nextShotAt = u.stoppedUntil = 10_000;
  return u;
}

function fill(w: World, total: number) {
  const padding: Entity[] = [];
  for (let n = w.enemyCount(); n < total; n++) {
    const x = w.anchor.x + 20 + (n % 19) * 1.1, z = w.anchor.z + 18 + Math.floor(n / 19) * 1.1;
    padding.push(inert(w.addUnit('zergling', 'zerg', x, z, 1, 'regular', w.stage)));
  }
  assert.equal(w.enemyCount(), total);
  return padding;
}

function encounter(w: World) {
  const state = w.expedition.zergEncounters;
  assert.ok(state);
  return state;
}

function queueCampaign(w: World, at: number, motherCount: number, experienceCount: number) {
  const s = encounter(w), planned = planZergCampaign(w.stage, w.difficulty, w.waves, w.duration);
  // Use generated recipes and stamps; align their clocks to one controlled pressure tick.
  s.mothers = planned.mothers.slice(0, motherCount)
    .map(birth => ({...birth, at})).sort((a, b) => a.id.localeCompare(b.id));
  s.experience = planned.experience.slice(0, experienceCount).map(birth => ({...birth, at}))
    .sort((a, b) => a.id.localeCompare(b.id));
  assert.equal(s.mothers.length, motherCount);
  assert.equal(s.experience.length, experienceCount);
  s.counters.mother = {planned: motherCount, entered: 0, skipped: 0};
  s.counters.experience = {planned: experienceCount, entered: 0, skipped: 0};
  return s;
}

function queueOrdinary(w: World, at: number) {
  const wave = w.waves.find(wave => wave.members?.some(member => member.stamp.density === 1));
  const member = wave?.members?.find(member => member.stamp.density === 1);
  assert.ok(wave && member);
  w.ambientBacklog.push({at, type: member.type, bearing: wave.bearing, campaignStage: w.stage, lane: member.lane,
    stamp: {...member.stamp}, resources: {...member.resources}});
}

test('A19 at 230 bodies, normal wave precedes mothers, with eight extra births and at most four experience', () => {
  const due = 10, w = campaign();
  const s = queueCampaign(w, due, 6, 8);
  queueOrdinary(w, due);
  const before = w.stats.ambientSpawned;
  fill(w, 230);
  const firstNew = w.nextId;
  beforeStep(w, due);
  assert.equal(w.stats.ambientSpawned, before + 1);
  const first = [...w.entities.values()].find(u => u.id >= firstNew && u.owner === 'zerg');
  assert.ok(first?.enemyResources && !first.enemySix && !isExperience(first));
  assert.deepEqual([s.counters.mother.entered, s.counters.experience.entered], [6, 2]);
  assert.equal(w.enemyCount(), 239);
  w.step();
  assert.equal(s.counters.experience.entered, 6);
});

test('A19 at 259 and 260 bodies, a real enemy host cast observes the child cap before experience admission', () => {
  for (const total of [259, 260]) {
    const due = 10, w = campaign(), s = queueCampaign(w, due, 0, 4);
    const ally = w.allies().find(unit => unit.hp > 0)!;
    const mother = inert(w.addUnit('swarm_host', 'zerg', ally.x + 4, ally.z, 1, 'regular', w.stage, stamp));
    applyEnemySixBody(w, mother, stamp);
    mother.zergSix!.cast = {kind: 'locusts', at: due, point: {x: ally.x, z: ally.z}, damage: 0, target: ally.id};
    fill(w, total);
    beforeStep(w, due);
    assert.equal(s.counters.children, 260 - total);
    assert.equal(s.counters.experience.entered, 4);
    assert.equal(w.enemyCount(), 264);
  }
});

test('A19 at 270 bodies ordinary can still enter, and both blocked extra queues expire at their own TTL', () => {
  const due = 10, w = campaign(), s = queueCampaign(w, due, 1, 1);
  queueOrdinary(w, due);
  fill(w, 270);
  beforeStep(w, due);
  assert.equal(w.ambientBacklog.length, 0);
  assert.equal(w.enemyCount(), 271);
  assert.equal(s.counters.mother.entered + s.counters.experience.entered, 0);
  beforeStep(w, due + 6);
  assert.equal(s.experience.length, 1);
  w.step();
  assert.deepEqual(s.counters.experience, {planned: 1, entered: 0, skipped: 1});
  beforeStep(w, due + 15);
  assert.equal(s.mothers.length, 1);
  w.step();
  assert.deepEqual(s.counters.mother, {planned: 1, entered: 0, skipped: 1});
});

test('A19 at 300 bodies, Boss cannot remove normal bodies but takes a vacated experience slot without a kill', () => {
  const w = campaign(), s = encounter(w);
  const padding = fill(w, 300);
  const point = w.terrain!.connectedLocations?.(w.anchor, 2, 2)?.find(p => Math.hypot(p.x - w.anchor.x, p.z - w.anchor.z) > 8);
  assert.ok(point);
  const before = {wallet: {...w.wallet}, kills: w.stats.kills, drops: w.pickups.length};
  assert.equal(w.spawnSpecial('roach', 'boss', point), undefined);
  const weak = padding.at(-1)!;
  applyExperienceBody(w, weak, .05, 'r2');
  assert.ok(w.spawnSpecial('roach', 'boss', point));
  assert.ok(weak.hp <= 0 && isExperience(weak));
  assert.ok(padding.slice(0, -1).every(u => u.hp > 0));
  assert.equal(w.enemyCount(), 300);
  assert.equal(s.counters.cleared, 1);
  assert.equal(s.counters.experienceKills, 0);
  assert.deepEqual({wallet: w.wallet, kills: w.stats.kills, drops: w.pickups.length}, before);
});

function enterEndless() {
  const w = battle(true);
  w.stage = 18;
  w.prepareStage();
  w.hive!.hp = 0;
  const event = campaign18Schedule(w.config, seed).specials.find(e => e.tier === 'boss');
  assert.ok(event);
  const spawn = w as unknown as {spawnCampaignSpecial(event: Campaign18Special): Entity | undefined};
  const finalBoss = spawn.spawnCampaignSpecial(event);
  assert.ok(finalBoss);
  w.hit(finalBoss, 1e10, [], 1, 'terran');
  atTime(w, w.stageStartedAt + w.duration);
  w.endStage();
  assert.equal(w.phase, 'won');
  assert.ok(w.chooseCampaignExit('endless'));
  advanceShop(w);
  const plan = w.previewEndlessTransition();
  assert.ok(plan);
  const token = `${plan.requestId}:${plan.expectedRevision}:${plan.mapHash}`;
  assert.ok(w.registerEndlessReadyToken(token));
  assert.ok(w.commitEndlessTransition(plan.requestId, plan.expectedRevision, token));
  return w;
}

function advanceShop(w: World) {
  for (let panel = 0; w.phase === 'reward' && panel < 4; panel++) assert.ok(w.skipReward());
  assert.notEqual(w.phase, 'reward');
}

function saveSession(w: World, slots = new MemorySlots()) {
  const repository = new SaveRepository(slots);
  const session = new RunSession(w, repository, {run: null, savedAt: 0, notice: ''});
  return {session, repository, slots};
}

async function importSave(raw: string, equipment: boolean, current = false) {
  const copy = world(equipment);
  const stored = readArchive(raw);
  const slots = new MemorySlots();
  await slots.commit(raw, null);
  const repository = new SaveRepository(slots);
  const loaded = await repository.load();
  assert.equal(loaded.raw, raw);
  if (current) assert.ok(copy.permanentProfile.importJSON(loaded.bundle!.profile));
  const session = new RunSession(copy, repository, {run: current ? loaded.bundle!.run : null, savedAt: loaded.savedAt,
    notice: '', management: loaded.bundle!.management, progress: loaded.bundle!.shopProgress});
  const preview = session.prepareLoad(current ? undefined : raw);
  assert.ok(session.commitLoad(preview.id, 'qa-ready', 'qa-ready'), session.message);
  assert.equal(copy.runId, stored.bundle.run!.state.runId);
  return copy;
}

function projection(w: World) {
  return structuredClone({tick: w.tick, time: w.time, stage: w.stage, phase: w.phase,
    enemies: [...w.entities.values()].map(u => ({id: u.id, x: u.x, z: u.z, hp: u.hp, ready: u.zergSix?.ready,
      motion: u.zergSix?.displacement, immunity: u.zergSix?.immuneUntil, stamp: u.enemySpawn, experience: u.experience,
      resources: u.enemyResources, nextShotAt: u.nextShotAt})), ambient: w.ambientBacklog,
    encounters: encounter(w), rng: w.rngState, wallet: w.wallet, stats: w.stats,
    clouds: w.expedition.zergSixClouds, drops: w.pickups});
}

test('A21 D05 keeps both R2 queues over round 4 to 5 inside the same 60-second window', async () => {
  const w = enterEndless(), s = encounter(w);
  const origin = w.endless!.startedAt;
  // Advance clocks at explicit encounter window boundaries, keeping the production planner and shop transitions.
  for (const rounds of [1, 2, 3, 4]) {
    assert.equal(w.endless!.round, rounds);
    const start = w.stageStartedAt, end = start + w.duration;
    for (let minute = Math.ceil((start - origin - 1e-8) / 60); origin + minute * 60 < end - dt; minute++) {
      atTime(w, origin + minute * 60);
      admitZergEncounters(w, 'mother', 0);
    }
    if (rounds === 4) break;
    atTime(w, end);
    w.endStage();
    advanceShop(w);
  }
  const boundary = w.stageStartedAt + w.duration;
  assert.equal(boundary - origin, 270);
  quietWaveInputs(w);
  w.ambientBacklog = [];
  fill(w, 270);
  beforeStep(w, boundary);
  assert.equal(w.phase, 'reward');
  assert.equal(s.nextMinute, 5);
  const pending = {
    mother: s.mothers.find(b => b.at <= boundary && b.at + 15 > boundary + dt),
    experience: s.experience.find(b => b.at <= boundary && b.at + 6 > boundary + dt),
  };
  assert.ok(pending.mother && pending.experience);
  const planned = {mother: s.counters.mother.planned, experience: s.counters.experience.planned};
  const {session, repository} = saveSession(w);
  await session.saveNow();
  const persisted = await repository.load();
  assert.equal(persisted.bundle?.run?.state.phase, 'reward');
  assert.deepEqual(structuredClone(persisted.bundle!.run!.state.expedition.zergEncounters), structuredClone(s));
  const restored = await importSave(persisted.raw!, true, true);
  assert.deepEqual(structuredClone(encounter(restored)), structuredClone(s));
  for (const arm of [w, restored]) {
    // The shop must not consume fixed-step time or the pending TTL.
    const time = arm.time;
    arm.step();
    assert.equal(arm.time, time);
    advanceShop(arm);
    assert.equal(arm.endless!.round, 5);
    assert.equal(arm.endless!.pacing!.roundStart, 270);
    assert.equal(encounter(arm).nextMinute, 5);
    for (const enemy of arm.entities.values()) if (enemy.owner === 'zerg') arm.entities.delete(enemy.id);
    quietWaveInputs(arm);
    arm.ambientBacklog = [];
    arm.paused = false;
    arm.step();
    const next = encounter(arm);
    assert.equal(next.counters.mother.planned, planned.mother);
    assert.equal(next.counters.experience.planned, planned.experience);
    assert.ok(!next.mothers.some(b => b.id === pending.mother!.id));
    assert.ok(!next.experience.some(b => b.id === pending.experience!.id));
    assert.ok([...arm.entities.values()].some(u => u.enemySix && u.unitType === pending.mother!.type &&
      u.enemySpawn?.endlessSeconds === pending.mother!.stamp.endlessSeconds));
  }
  assert.deepEqual(projection(restored), projection(w));
});

test('A22 a full battle export and import preserves both independent queues and their continued admission', async () => {
  const w = campaign(), due = 10;
  const s = queueCampaign(w, due, 3, 4), padding = fill(w, 300).map(u => u.id);
  beforeStep(w, due);
  assert.deepEqual([s.mothers.length, s.experience.length], [3, 4]);
  const {session} = saveSession(w);
  const restored = await importSave(session.exportJSON(), false);
  assert.deepEqual(projection(restored), projection(w));
  for (const arm of [w, restored]) {
    arm.paused = false;
    arm.step();
    assert.equal(arm.enemyCount(), 300);
    for (const id of padding.slice(0, 38)) arm.entities.delete(id);
    arm.step();
    assert.deepEqual([encounter(arm).counters.mother.entered, encounter(arm).counters.experience.entered], [3, 4]);
  }
  assert.deepEqual(projection(restored), projection(w));
});

test('A22 a real Viper pull and its cloud continue from an in-flight export', async () => {
  const w = campaign();
  queueCampaign(w, 100, 0, 0);
  const {x, z} = w.anchor;
  const caster = w.addUnit('viper', 'terran', x, z);
  const targets = [[-.5, 5], [1.3, 5.5], [-1.1, 5.4]].map(([dx, dz]) =>
    inert(w.addUnit('mutalisk', 'zerg', x + dx, z + dz), 150));
  for (let step = 0; step < 150 && !targets.some(u => u.zergSix?.displacement && w.time > u.zergSix.displacement.start + dt); step++) {
    w.step();
  }
  const moving = targets.find(u => u.zergSix?.displacement && w.time > u.zergSix.displacement.start + dt);
  assert.ok(moving, 'No real pull captured after cast and before its end');
  const motion = moving.zergSix!.displacement!;
  assert.ok(w.time < motion.until && Math.hypot(moving.x - motion.from.x, moving.z - motion.from.z) > 0);
  assert.ok(w.expedition.zergSixClouds?.some(row => row.source === caster.id));
  const {session} = saveSession(w);
  const restored = await importSave(session.exportJSON(), false);
  assert.deepEqual(projection(restored), projection(w));
  restored.paused = false;
  for (let step = 0; step < 55; step++) {
    w.step();
    restored.step();
    assert.deepEqual(projection(restored), projection(w), `same fixed step ${w.tick}`);
  }
  assert.equal(moving.zergSix?.displacement, undefined);
  assert.ok(moving.hp < 150);
});
