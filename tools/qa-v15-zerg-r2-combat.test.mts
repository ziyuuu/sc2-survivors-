import test from 'node:test';
import assert from 'node:assert/strict';
import {familyLine, lineResearch} from '../src/data/expedition-buildings.ts';
import {TUNING} from '../src/data/game.ts';
import type {TerrainQuery} from '../src/data/map-definition.ts';
import {PLAYER_COMBAT_FACTOR} from '../src/data/player-unit-adaptations.ts';
import {ZERG_SIX, ZERG_SIX_UNITS, ZERG_SIX_WEAPON_RESEARCH} from '../src/data/zerg-six.ts';
import {readArchive, writeArchive} from '../src/persistence/archive.ts';
import {restoreLife} from '../src/simulation/combat/evolution-combat.ts';
import {unitData} from '../src/simulation/combat/expedition-combat.ts';
import {launchWeaponFlight} from '../src/simulation/combat/weapon-flight.ts';
import {snapshotInfestorDamage, tickZergSixEffects} from '../src/simulation/combat/zerg-six.ts';
import {releaseMissionQueue, spawnMission} from '../src/simulation/missions/runtime.ts';
import {grantEquipment} from '../src/simulation/starship/inventory.ts';
import {equipmentUnitTotals} from '../src/simulation/starship/runtime.ts';
import type {Entity} from '../src/simulation/types.ts';
import {World} from '../src/simulation/world.ts';
import {applyEnemySixBody, applyExperienceBody} from '../src/simulation/zerg-encounters.ts';

const dt = TUNING.step;
const protection = {stage: 4, progress: 0, density: 1} as const;
type Difficulty = World['difficulty'];

function close(actual: number, expected: number, label?: string) {
  assert.ok(Math.abs(actual - expected) < 1e-7, [label, actual, expected].filter(x => x !== undefined).join(' '));
}

function battle(difficulty: Difficulty = 'normal', equipment = false, terrain: TerrainQuery | false = false,
  race: 'zerg' | 'protoss' = 'zerg') {
  const w = new World({race, seed: 529, waves: false, sandbox: true, terrain, obstacles: [], difficulty});
  w.starship.enabled = equipment;
  if (equipment) {
    if (w.starship.account.tutorial) w.starship.account.tutorial.status = 'completed';
    const item = grantEquipment(w.starship.account,
      {template: 'attribute.3', race: 'zerg', slot: 'offense1'}, 'r2-combat:offense', {kind: 'warehouse'});
    assert.ok(item.ok);
    item.value.allocation = 2;
    item.value.affixes = ['attack', 'range', 'critDamage'].map(key => ({key, score: 200})) as typeof item.value.affixes;
    assert.ok(w.equipItem(item.value.id, 'offense1').ok);
  }
  assert.ok(w.start());
  w.entities.clear();
  w.pods = [];
  w.hive = null;
  w.missions.enabled = w.encounters.enabled = false;
  for (const group of w.expedition.building!.groups) group.enabled = false;
  w.anchor.x = w.anchor.z = 0;
  return w;
}

function timed(w: World, seconds: number) {
  w.tick = Math.round(seconds / dt);
  w.time = w.tick * dt;
  w.stageElapsed = w.time - w.stageStartedAt;
}

function steps(w: World, count: number, done: () => boolean = () => false) {
  for (let i = 0; i < count && !done(); i++) w.step();
}

function stop(u: Entity) {
  u.moveSpeed = 0;
  u.weaponCooldown = u.nextShotAt = u.stoppedUntil = 100;
  return u;
}

function dummy(w: World, type: Entity['unitType'] = 'roach', x = 0, z = 3, owner: Entity['owner'] = 'zerg') {
  const u = stop(w.addUnit(type, owner, x, z));
  u.hp = u.maxHp = 1_000;
  u.armor = 0;
  return u;
}

function note(w: World, source: Entity, target: Entity, damage: number) {
  (target.zergSix ??= {}).infections ??= [];
  target.zergSix.infections.push({
    source: source.id, generation: source.bornAt, owner: 'terran',
    damage, applied: w.time - 1, next: w.time + dt, until: w.time + 5,
  });
}

function controlled(w: World, original?: Entity) {
  return [...w.entities.values()].filter(u => u.hp > 0 && u.zergSix?.temp?.kind === 'converted' &&
    (!original || u.zergSix.temp.original === original.id));
}

function receipts(w: World) {
  return {
    kills: w.stats.kills, wallet: {...w.wallet}, collected: {...w.economyTotals.drops},
    pickups: w.pickups.map(({id, x, z, minerals, gas}) => ({id, x, z, minerals, gas})),
    // A ground object's allocation serial is local to that arm. Keep the offer
    // identity and durable receipt, and collect using each arm's actual ID.
    rewards: w.rewardDrops.map(({x, z, reward, bossLootReceipt, bossLootVariant, talentLoot}) =>
      ({x, z, reward: structuredClone(reward), bossLootReceipt, bossLootVariant, talentLoot})),
    bossLootReceipts: [...w.expedition.bossLootReceipts], bossLootClaimed: [...w.expedition.bossLootClaimed],
    lootAttempts: structuredClone(w.expedition.mapLootStats),
    delivered: {
      heroes: [...w.heroes.values()].map(({id, rank}) => ({id, rank})),
      elites: w.allies().filter(u => u.eliteId).map(({eliteId, rank}) => ({eliteId, rank})),
      supplies: w.expedition.ledger.map(({family, state, passengers}) =>
        ({family, state, passengers: passengers.map(({purpose, paid}) => ({purpose, paid: {...paid}}))})),
      credits: structuredClone(w.expedition.credits),
    },
    mission: w.missions.active && {
      completed: w.missions.active.completed, alive: w.missions.active.enemyIds.filter(id => (w.entities.get(id)?.hp ?? 0) > 0),
    },
    missionReceipts: [...w.missions.receipts],
  };
}

test('A06 shielding, healing and self damage do not charge an Aberration, and lethal damage cannot create a shell', () => {
  const w = battle(), a = stop(w.addUnit('aberration', 'terran', 0, 0)), enemy = dummy(w);
  a.shield = a.maxShield = 40;
  a.shieldArmor = a.armor = 0;
  w.hit(a, 30, [], 1, 'zerg', 0, 0, enemy.id);
  assert.equal(a.hp, 320);
  assert.equal(a.shield, 10);
  assert.equal(a.zergSix?.strain ?? 0, 0);
  w.hit(a, 24, [], 2, 'zerg', 0, 0, enemy.id);
  assert.equal(a.hp, 282);
  assert.equal(a.zergSix?.strain, 38);
  assert.equal(restoreLife(w, a, 12, 'r2-heal'), 12);
  w.hit(a, 16, [], 1, 'terran', 0, 0, a.id);
  assert.equal(a.hp, 278);
  assert.equal(a.zergSix?.strain, 38);
  assert.equal(a.zergSix?.shellUntil, undefined);

  a.hp = 120;
  w.hit(a, 125, [], 1, 'zerg', 0, 0, enemy.id);
  assert.equal(a.hp, 0);
  assert.notEqual(a.deadAt, null);
  assert.equal(a.zergSix?.strain, 38);
  assert.equal(a.zergSix?.shellUntil, undefined);
  assert.equal(w.visualEvents.some(event => event.entityId === a.id && event.zergCue === 'shell'), false);
});

test('A06 an Aberration can bank at most one new counter during cooldown', () => {
  const w = battle(), a = stop(w.addUnit('aberration', 'terran', 0, 0));
  const enemy = dummy(w, 'roach', 0, 1.5);
  const counters = () => w.visualEvents.filter(event => event.entityId === a.id && event.zergCue === 'counter');
  a.action = 'idle';
  w.hit(a, 64, [], 1, 'zerg', 0, 1, enemy.id);
  steps(w, 55, () => counters().length === 1);
  assert.equal(counters().length, 1);
  const ready = a.zergSix!.ready!;
  close(ready - counters()[0].time, 4);
  assert.equal(restoreLife(w, a, 64, 'r2-heal') > 0, true);
  w.hit(a, 64, [], 2, 'zerg', 0, 1, enemy.id);
  assert.equal(a.zergSix?.strain, 64);
  timed(w, ready - 2 * dt);
  w.step();
  assert.equal(counters().length, 1);
  steps(w, 40, () => counters().length === 2);
  assert.equal(counters().length, 2);
  assert.ok(counters()[1].time >= ready);
  assert.equal(a.zergSix?.strain, 0);
});

test('A07 real corrosive hits cap at all four enemy difficulties and leave shield armor intact', () => {
  for (const [difficulty, cap] of [['easy', .5], ['normal', .5], ['hard', .75], ['hell', 1]] as const) {
    const w = battle(difficulty, false, false, 'protoss');
    w.expedition.tech[lineResearch(familyLine('zealot'), 'defense')] = 3;
    // Use native pools that World may rebuild on any fixed step.
    const victim = stop(w.addUnit('zealot', 'terran', 0, 0, 5));
    const armor = victim.armor, shieldArmor = victim.shieldArmor!, life = victim.hp;
    close(armor, 6 * PLAYER_COMBAT_FACTOR, difficulty);
    close(shieldArmor, 3 * PLAYER_COMBAT_FACTOR, difficulty);
    assert.ok((victim.shield ?? 0) > 100);
    const devourers = Array.from({length: 5}, (_, n) => {
      const u = stop(w.addUnit('devourer', 'zerg', n * .03, 3));
      applyEnemySixBody(w, u, protection);
      return stop(u);
    });
    w.hash.rebuild(w.entities.values());
    for (const u of devourers) assert.ok(launchWeaponFlight(w, u, victim, [], 0, 1));
    steps(w, 100, () => w.weaponFlights.length === 0);
    assert.equal(w.weaponFlights.length, 0);
    close(w.effectiveArmor(victim), armor - cap, difficulty);
    assert.equal(victim.hp, life, difficulty);
    assert.equal(victim.shieldArmor, shieldArmor, difficulty);
    const shield = victim.shield;
    w.hit(victim, 10, [], 1, 'zerg', .5, 0);
    close(shield - (victim.shield ?? 0), 10 - shieldArmor, difficulty);
    timed(w, victim.zergSix!.corrosion!.until + dt);
    w.step();
    assert.equal(w.effectiveArmor(victim), armor, difficulty);
  }
});

test('A07 player corrosion caps at one on Boss and lord, and effective armor floors at zero', () => {
  for (const tier of ['boss', 'lord', undefined] as const) {
    const w = battle(), v = dummy(w, 'roach', 0, 3);
    v.armor = tier ? 4 : 0;
    v.enemyTier = tier;
    for (let n = 0; n < 5; n++) {
      const attacker = stop(w.addUnit('devourer', 'terran', n * .1, 0));
      assert.ok(launchWeaponFlight(w, attacker, v, [], 0, 1));
    }
    steps(w, 100, () => w.weaponFlights.length === 0);
    assert.equal(w.weaponFlights.length, 0);
    assert.equal(v.zergSix?.corrosion?.layers, tier ? 2 : 4);
    assert.equal(w.effectiveArmor(v), tier ? 3 : 0);
  }
});

function missionGuard(elite: boolean) {
  const w = battle('hard');
  w.stage = 4;
  w.prepareStage();
  assert.ok(spawnMission(w, 'hives'));
  const m = w.missions.active!;
  const id = m.bodyIds[0];
  const body = w.missions.bodies.get(id)!;
  m.queue.push({taskId: m.id, sourceId: id, type: 'roach', elite, stamp: protection,
    point: {x: body.x + 5, z: body.z}});
  releaseMissionQueue(w);
  const guard = w.entities.get(m.enemyIds[0])!;
  assert.ok(guard?.guardOrigin && guard.mission?.taskId === m.id);
  assert.equal(guard.enemyTier === 'elite', elite);
  guard.armor = 0;
  guard.hp = 2;
  const parent = stop(w.addUnit('infestor', 'terran', 0, 0));
  return {w, guard, parent};
}

function compareDeath(w: World, victim: Entity, source: Entity, label: string) {
  assert.ok(launchWeaponFlight(w, source, victim, [], 0, 1));
  const flight = w.weaponFlights.at(-1)!;
  // Both arms reserve the same projectile identity. One arm receives its
  // ordinary impact on the same fixed step as the other's lethal infection.
  flight.point = {x: victim.x, z: victim.z};
  flight.damage = 20;
  const bytes = battleArchive(w);
  const fork = () => {
    const arm = openBattleArchive(bytes);
    return {w: arm, victim: arm.entities.get(victim.id)!, parent: arm.entities.get(source.id)!};
  };
  const dot = fork(), direct = fork();
  assert.equal(dot.w.runId, direct.w.runId);
  dot.w.weaponFlights = dot.w.weaponFlights.filter(packet => packet.id !== flight.id);
  note(dot.w, dot.parent, dot.victim, 10);
  dot.w.step();
  direct.w.step();
  assert.equal(dot.w.tick, w.tick + 1, label);
  assert.equal(direct.w.tick, dot.w.tick, label);
  assert.equal(dot.victim.deadAt, dot.w.time, label);
  assert.equal(direct.victim.deadAt, direct.w.time, label);
  assert.equal(dot.victim.deadAt, direct.victim.deadAt, label);
  assert.deepEqual(receipts(dot.w), receipts(direct.w), label);
  return {dot, direct};
}

function collectDeathRewards(w: World) {
  const before = {...w.economyTotals.drops};
  const expected = {minerals: 0, gas: 0};
  for (const {id, x, z, minerals, gas} of w.pickups.slice()) {
    expected.minerals += minerals;
    expected.gas += gas;
    Object.assign(w.anchor, {x, z});
    w.step();
    assert.ok(!w.pickups.some(p => p.id === id));
  }
  close(w.economyTotals.drops.minerals - before.minerals, expected.minerals);
  close(w.economyTotals.drops.gas - before.gas, expected.gas);
  for (const {id, bossLootReceipt} of w.rewardDrops.slice()) {
    assert.ok(w.collectRewardDrop(id), 'The original reward should settle through the normal pickup entry');
    if (bossLootReceipt) assert.ok(w.expedition.bossLootClaimed.includes(bossLootReceipt));
    assert.equal(w.collectRewardDrop(id), false);
  }
}

test('A09 an ordinary and elite mission guard yield the same original payout and progress on lethal DOT or a direct hit', () => {
  for (const elite of [false, true]) {
    const {w, guard, parent} = missionGuard(elite);
    const {dot, direct} = compareDeath(w, guard, parent, elite ? 'elite guard' : 'ordinary guard');
    assert.equal(dot.w.stats.kills, 1);
    assert.ok(dot.w.pickups.length > 0);
    const [body] = controlled(dot.w, dot.victim);
    assert.ok(body && body.id !== dot.victim.id);
    assert.equal(body.mission, undefined);
    close(body.zergSix!.temp!.until - dot.w.time, elite ? 5 : 8);
    assert.equal(controlled(direct.w).length, 0);
    for (const arm of [dot, direct]) collectDeathRewards(arm.w);
    assert.deepEqual(receipts(dot.w), receipts(direct.w));
    timed(dot.w, body.zergSix!.temp!.until);
    tickZergSixEffects(dot.w);
    assert.equal(body.hp, 0);
    assert.deepEqual(receipts(dot.w), receipts(direct.w), 'expiry cannot grant a second reward or progress');
  }
});

test('A09 Boss, lord and an actual R2 summoned body preserve their original payout without ever converting', () => {
  for (const kind of ['boss', 'lord', 'locust'] as const) {
    function fixture() {
      const w = battle(), parent = stop(w.addUnit('infestor', 'terran', 0, 0));
      let victim: Entity;
      if (kind === 'locust') {
        const host = w.addUnit('swarm_host', 'zerg', 0, 6);
        applyEnemySixBody(w, host, protection);
        host.moveSpeed = 0;
        host.zergSix!.ready = 0;
        // Use the real summon transaction with an enabled R2 encounter budget.
        w.expedition.zergEncounters = {
          version: 1, mothers: [], experience: [], nextMinute: 0, typeCursor: 0,
          counters: {
            mother: {planned: 0, entered: 0, skipped: 0},
            experience: {planned: 0, entered: 0, skipped: 0},
            children: 0, experienceKills: 0, cleared: 0,
          },
        };
        // A real cast is preselected only to isolate the receipt test from spawn/position timing.
        host.zergSix!.cast = {kind: 'locusts', at: dt, point: {x: 0, z: 0}, target: parent.id, damage: 0};
        w.step();
        const locust = [...w.entities.values()].find(u => u.zergSix?.temp?.kind === 'locust');
        assert.ok(locust);
        victim = locust;
      } else {
        const special = w.spawnSpecial('roach', kind, {x: 0, z: 4});
        assert.ok(special);
        victim = special;
      }
      stop(victim).hp = 1;
      return {w, parent, victim};
    }
    const {w, victim, parent} = fixture();
    const {dot, direct} = compareDeath(w, victim, parent, kind);
    assert.equal(controlled(dot.w, dot.victim).length, 0, kind);
    assert.equal(dot.w.stats.kills, kind === 'locust' ? 0 : 1, kind);
    assert.equal(dot.w.pickups.length > 0, kind !== 'locust', kind);
    assert.equal(dot.w.rewardDrops.length, kind === 'locust' ? 0 : 1, kind);
    assert.equal(direct.w.rewardDrops.length, dot.w.rewardDrops.length, kind);
    for (const arm of [dot, direct]) collectDeathRewards(arm.w);
    assert.deepEqual(receipts(dot.w), receipts(direct.w), kind);
  }
});

test('A10 the first lethal DOT on a shared tick has sole credit, and a dead source yields payout without control', () => {
  for (const firstSourceDies of [false, true]) {
    const w = battle(), first = stop(w.addUnit('infestor', 'terran', 0, 0));
    const second = stop(w.addUnit('infestor', 'terran', 1, 0)), v = dummy(w);
    v.hp = 2;
    note(w, first, v, 4);
    note(w, second, v, 50);
    if (firstSourceDies) w.hit(first, 1e6, [], 1, 'zerg', 0, 1);
    w.step();
    assert.notEqual(v.deadAt, null);
    assert.equal(w.stats.kills, 1);
    assert.ok(w.pickups.length > 0);
    assert.deepEqual(controlled(w, v).map(u => u.zergSix!.temp!.parent), firstSourceDies ? [] : [first.id]);
    assert.equal(w.visualEvents.filter(e => e.kind === 'death' && e.entityId === v.id).length, 1);
  }
});

test('A10 a different DOT can win on the prior step, and does not duplicate same-step lethal infection', () => {
  for (const cloudFirst of [true, false]) {
    const w = battle(), first = stop(w.addUnit('infestor', 'terran', 0, 0));
    const viper = stop(w.addUnit('viper', 'terran', 1, 0)), v = dummy(w);
    v.hp = 1;
    note(w, first, v, 4);
    if (cloudFirst) v.zergSix!.infections![0].next += dt;
    w.expedition.zergSixClouds = [{source: viper.id, point: {x: v.x, z: v.z},
      damage: 20, next: dt, remaining: 1}];
    steps(w, 2);
    assert.notEqual(v.deadAt, null);
    assert.equal(w.stats.kills, 1);
    assert.equal(controlled(w, v).length, cloudFirst ? 0 : 1);
  }
});

test('A11 elite control replaces the oldest relevant ordinary at the 3 and 12 caps, and never exceeds 2 elites', () => {
  const w = battle(), parents = Array.from({length: 5}, (_, n) => stop(w.addUnit('infestor', 'terran', n * .3, 0)));
  function kill(source: Entity, elite = false) {
    const v = dummy(w, 'roach', 0, 3);
    if (elite) v.enemyTier = 'elite';
    v.hp = 1;
    note(w, source, v, 2);
    w.step();
    return controlled(w, v)[0];
  }
  const originals = parents.slice(0, 4).flatMap(parent => [kill(parent), kill(parent), kill(parent)]);
  assert.equal(controlled(w).length, 12);
  assert.equal(kill(parents[0]), undefined);
  assert.ok(kill(parents[1], true));
  assert.equal(originals[3].hp, 0);
  assert.equal(originals[0].hp, 1);
  assert.equal(controlled(w).length, 12);
  assert.ok(kill(parents[4], true));
  assert.equal(originals[0].hp, 0);
  assert.equal(controlled(w).length, 12);
  assert.equal(kill(parents[4], true), undefined);
  assert.equal(controlled(w).filter(u => u.zergSix?.temp?.elite).length, 2);
  assert.equal(w.stats.kills, 16);
});

function convertForShot(type: Entity['unitType'], options: {z?: number; damage?: number; elite?: boolean} = {}) {
  const w = battle(), parent = stop(w.addUnit('infestor', 'terran', 0, 0));
  const original = type === 'lurker' ? w.spawnSpecial('lurker', 'elite', {x: 0, z: options.z ?? 1}) :
    w.addUnit(type, 'zerg', 0, options.z ?? 1);
  assert.ok(original);
  if (type === 'swarm_host') applyEnemySixBody(w, original, protection);
  if (options.elite) original.enemyTier = 'elite';
  original.hp = 1;
  if (options.damage !== undefined) original.weaponDamage = options.damage;
  note(w, parent, original, 20);
  w.step();
  const [body] = controlled(w, original);
  assert.ok(body, 'the original DOT death must first create a controlled body');
  return {w, parent, original, body};
}

test('A12 controlled Swarm Host uses its 8 / 1.2s ground spine and never breeds', () => {
  const {w, body} = convertForShot('swarm_host');
  const ground = dummy(w, 'roach', 0, 4), air = dummy(w, 'mutalisk', 1, 3);
  assert.equal(body.attackRange, 5);
  assert.ok(w.canFireAt(body, ground), 'controlled spine cannot acquire legal ground target');
  assert.equal(w.canFireAt(body, air), false);
  steps(w, 90, () => ground.hp < ground.maxHp);
  assert.ok(ground.hp < ground.maxHp);
  assert.equal(air.hp, air.maxHp);
  assert.equal([...w.entities.values()].some(u => u.zergSix?.temp?.kind === 'locust'), false);
});

test('A12 controlled Swarm Host must have the dedicated 8 damage and 1.2 second cadence', () => {
  const {body} = convertForShot('swarm_host');
  assert.deepEqual({damage: body.weaponDamage, period: body.attackPeriod}, {damage: 8, period: 1.2});
});

function battleArchive(w: World, edit?: (run: ReturnType<World['captureRun']>) => void) {
  const run = w.captureRun();
  edit?.(run);
  return writeArchive({profile: w.permanentProfile.exportJSON(), run});
}

function openBattleArchive(raw: string) {
  const archive = readArchive(raw);
  const copy = battle();
  assert.ok(copy.permanentProfile.importJSON(archive.bundle.profile));
  copy.restoreRun(archive.bundle.run!);
  copy.paused = false;
  return copy;
}

function restoreBattle(w: World, edit?: (run: ReturnType<World['captureRun']>) => void) {
  return openBattleArchive(battleArchive(w, edit));
}

test('A12 restoring a legacy controlled Swarm Host preserves its pending time before firing with the dedicated weapon', () => {
  for (const elite of [false, true]) {
    const {w, body} = convertForShot('swarm_host', {elite});
    const ground = dummy(w, 'roach', 0, 4);
    assert.equal(body.zergSix!.temp!.elite, elite);
    close(body.zergSix!.temp!.until - w.time, elite ? 5 : 8);
    body.attackPeriod = body.shotInterval = .98;
    body.weaponDamage = 8 / 1.2 * .98;
    const nextShot = body.nextShotAt = w.time + .6;
    body.weaponCooldown = .6;
    const resumed = restoreBattle(w), restored = resumed.entities.get(body.id)!;
    resumed.step();
    assert.equal(restored.nextShotAt, nextShot);
    assert.deepEqual({damage: restored.weaponDamage, period: restored.attackPeriod}, {damage: 8, period: 1.2});
    assert.ok(resumed.canFireAt(restored, resumed.entities.get(ground.id)!));
  }
});

test('A12 the ordinary Swarm Host has no direct weapon on either side', () => {
  const w = battle(), ally = w.addUnit('swarm_host', 'terran', 0, 0);
  const enemy = w.addUnit('swarm_host', 'zerg', 0, 4);
  applyEnemySixBody(w, enemy, protection);
  assert.deepEqual([ally.weaponDamage, ally.attackRange, enemy.weaponDamage, enemy.attackRange], [0, 0, 0, 0]);
  assert.equal(w.canFireAt(ally, enemy), false);
  assert.equal(w.canFireAt(enemy, ally), false);
});

test('A12 controlled Lurker uses a directional piercing attack, with a four-target cap', () => {
  const {w, body} = convertForShot('lurker', {z: 0, damage: 30});
  const targets = [2, 3, 4, 5, 6].map(z => dummy(w, 'roach', 0, z));
  const out = dummy(w, 'roach', 2, 3);
  w.hash.rebuild(w.entities.values());
  assert.ok(w.canFireAt(body, targets[0]));
  w.fire(body, targets[0]);
  body.stoppedUntil = 100;
  steps(w, 40);
  const impacted = targets.filter(u => u.hp < u.maxHp);
  assert.equal(impacted.length, 4, 'one spine should pierce four of five aligned ground enemies');
  assert.equal(out.hp, out.maxHp);
});

test('A12 a saved controlled spine resumes its remaining segments without a duplicate or fifth hit', () => {
  const {w, parent, body} = convertForShot('lurker', {z: 0, damage: 30});
  const ground = [2, 3, 4, 5, 6].map(z => dummy(w, 'roach', 0, z));
  const air = dummy(w, 'mutalisk', 0, 3);
  const targets = new Set([...ground, air].map(u => u.id));
  function watchDamage(arm: World) {
    const original = arm.recordCombatDamage.bind(arm);
    const hits: {tick: number; target: number; source: number | undefined; actual: number}[] = [];
    arm.recordCombatDamage = (...args: Parameters<World['recordCombatDamage']>) => {
      original(...args);
      const [target, owner, source, life] = args;
      if (owner === 'terran' && life > 0 && targets.has(target.id))
        hits.push({tick: arm.tick, target: target.id, source, actual: life});
    };
    return hits;
  }
  const hits = watchDamage(w);
  w.rebuildCombatIndex();
  assert.ok(w.canFireAt(body, ground[0]));
  w.fire(body, ground[0]);
  body.stoppedUntil = 100;
  steps(w, 20, () => ground.some(u => u.hp < u.maxHp));
  const area = w.expedition.weaponAreas.find(active => active.source === body.id);
  assert.ok(area && area.hits.length > 0 && area.hits.length < 4);
  const beforeSave = hits.length;
  assert.equal(beforeSave, area.hits.length);
  const resumed = restoreBattle(w);
  const replayed = watchDamage(resumed);
  for (const arm of [w, resumed]) steps(arm, 60);
  const expectedHits = ground.filter(u => u.hp < u.maxHp);
  assert.equal(expectedHits.length, 4);
  assert.equal(air.hp, air.maxHp);
  for (const u of ground) assert.equal(resumed.entities.get(u.id)!.hp, u.hp);
  assert.equal(hits.length, 4);
  assert.equal(new Set(hits.map(hit => hit.target)).size, 4);
  for (const hit of hits) {
    assert.equal(hit.source, parent.id);
    assert.notEqual(hit.target, air.id);
    close(hit.actual, body.weaponDamage);
  }
  assert.deepEqual(replayed, hits.slice(beforeSave), 'restore must settle precisely the remaining damage and source receipts');
});

test('A12 rescue protection survives a committed spine on the expiry tick and an accepted archive missing its source', () => {
  const w = battle();
  w.stage = 12;
  w.prepareStage();
  assert.ok(spawnMission(w, 'rescue'));
  const {x, z} = w.missions.active!.rescue!.center;
  const parent = stop(w.addUnit('infestor', 'terran', 0, 0));
  const original = w.spawnSpecial('lurker', 'elite', {x, z})!;
  assert.ok(original);
  original.hp = 1;
  note(w, parent, original, 20);
  w.step();
  const [body] = controlled(w, original);
  assert.ok(body);
  const bystander = dummy(w, 'roach', x + 1.7, z), target = dummy(w, 'roach', x + 4, z);
  applyExperienceBody(w, bystander, .2, 'r2');
  stop(bystander);
  w.rebuildCombatIndex();
  assert.equal(w.targetAllowed(body, bystander), false);
  assert.equal(w.targetAllowed(parent, bystander), true, 'credit source alone does not enforce this protection');
  assert.ok(w.canFireAt(body, target));
  body.zergSix!.temp!.until = w.time + dt;
  w.fire(body, target);
  assert.ok(w.expedition.weaponAreas.some(area => area.source === body.id));

  // Construct one capsule the archive reader currently accepts despite its missing shooter.
  const orphan = restoreBattle(w, run => { assert.ok(run.state.entities.delete(body.id)); });
  assert.equal(orphan.entities.has(body.id), false);
  assert.ok(orphan.expedition.weaponAreas.some(area => area.source === body.id));
  const hp = bystander.hp, targetHp = target.hp;
  steps(w, 50);
  assert.equal(body.hp, 0);
  assert.ok(target.hp < targetHp, 'an ordinary committed hit survives normal expiration');
  assert.equal(bystander.hp, hp);
  steps(orphan, 50);
  assert.equal(orphan.entities.get(bystander.id)!.hp, hp, 'a missing body must never skip the protection');
  assert.equal(orphan.entities.get(target.id)!.hp, targetHp, 'an orphaned spine cannot verify legal targets');
});

test('A12 a controlled elite Lurker can follow the squad away from combat', () => {
  const {w, original, body} = convertForShot('lurker', {z: 2});
  assert.equal(original.nativeMode, 'lurker_burrowed');
  assert.equal(original.moveSpeed, 0);
  assert.equal(body.moveSpeed, unitData(body).movementSpeed);
  const start = {x: body.x, z: body.z};
  assert.ok(w.issueMove({x: 0, z: -8}));
  steps(w, 100);
  assert.ok(w.anchor.z < -4);
  assert.equal(body.hp, 1);
  assert.equal(body.flying, false);
  assert.ok(body.z < start.z - .5, 'controlled Lurker must be able to follow the retreat');
});

test('A12 a legacy controlled Lurker resumes movement without dropping stun, displacement or an existing positive speed', () => {
  const {w, original, body} = convertForShot('lurker', {z: 2});
  assert.equal(original.nativeMode, 'lurker_burrowed');
  assert.equal(original.moveSpeed, 0);
  const resumed = restoreBattle(w, run => {
    const legacy = run.state.entities.get(body.id)!;
    legacy.moveSpeed = 0;
    legacy.stoppedUntil = run.state.time + 2 * dt;
  });
  const copy = resumed.entities.get(body.id)!;
  const initial = {x: copy.x, z: copy.z};
  assert.ok(resumed.issueMove({x: 0, z: -8}));
  resumed.step();
  assert.deepEqual({x: copy.x, z: copy.z, speed: copy.moveSpeed}, {...initial, speed: 0});
  const destination = {x: initial.x + .5, z: initial.z};
  copy.zergSix!.displacement = {start: resumed.time, until: resumed.time + 2 * dt, from: initial, to: destination};
  resumed.step();
  assert.ok(copy.x > initial.x && copy.x < destination.x);
  assert.equal(copy.moveSpeed, 0);
  resumed.step();
  close(copy.x, destination.x);
  resumed.step();
  assert.equal(copy.moveSpeed, unitData(copy).movementSpeed);
  steps(resumed, 75);
  assert.ok(resumed.anchor.z < -4 && copy.z < initial.z - .5);
  copy.moveSpeed = 1.5;
  resumed.step();
  assert.equal(copy.moveSpeed, 1.5);
});

test('A12 an ordinary enemy Lurker keeps its native underground mobility and weapon mode', () => {
  const w = battle(), parent = stop(w.addUnit('infestor', 'terran', 0, 0));
  const enemy = w.spawnSpecial('lurker', 'elite', {x: 0, z: 2})!;
  assert.ok(enemy && w.visibleTo(parent, 'zerg'));
  w.step();
  assert.equal(enemy.nativeMode, 'lurker_burrowed');
  assert.equal(enemy.moveSpeed, 0);
  assert.equal(enemy.zergSix?.temp, undefined);
});
test('A12 controlled toxin bomb, Infestor, Viper and Brood Lord spend only their ordinary weapon budgets', () => {
  for (const type of ['baneling', 'infestor', 'viper', 'brood_lord'] as const) {
    const {w, body, parent} = convertForShot(type, {z: 0, damage: 120});
    const target = dummy(w, 'roach', 0, type === 'baneling' ? .5 : 2.5);
    const air = dummy(w, 'mutalisk', 0, 1.3);
    const splash = [.6, .8, 1, 1.2].map(z => dummy(w, 'roach', .2, z));
    w.hash.rebuild(w.entities.values());
    assert.ok(w.canFireAt(body, target), type);
    assert.equal(w.canFireAt(body, air), type === 'infestor' || type === 'viper', type);
    assert.ok(body.weaponDamage / body.attackPeriod <= 3 * parent.weaponDamage / parent.attackPeriod + 1e-7, type);
    if (type === 'baneling') assert.ok(body.attackPeriod >= 2);
    w.fire(body, target);
    steps(w, 50);
    assert.ok(target.hp < target.maxHp, type);
    assert.equal(body.hp, 1, type);
    assert.equal(body.zergSix?.cast, undefined, type);
    assert.equal(w.expedition.zergSixClouds?.length ?? 0, 0, type);
    assert.equal([...w.entities.values()].some(u => u.zergSix?.temp?.kind === 'broodling'), false, type);
    assert.equal([target, ...splash].some(u => u.zergSix?.infections?.length), false, type);
    if (type === 'baneling') assert.equal(splash.filter(u => u.hp < u.maxHp).length, 3);
  }
});

test('A13 a live enemy missile keeps its side after the caster dies, while the new body attacks for the player', () => {
  const w = battle(), parent = stop(w.addUnit('infestor', 'terran', 0, 0));
  const original = stop(w.addUnit('roach', 'zerg', 0, 5));
  const friend = dummy(w, 'aberration', 0, 0, 'terran'), enemy = dummy(w, 'roach', 0, 7);
  original.weaponDamage = 16;
  assert.ok(launchWeaponFlight(w, original, friend, [], 0, 1));
  assert.equal(w.weaponFlights.at(-1)!.source.owner, 'zerg');
  original.hp = 1;
  note(w, parent, original, 20);
  w.step();
  const [body] = controlled(w, original);
  assert.ok(body && body.owner === 'terran');
  assert.equal(w.weaponFlights.find(p => p.source.id === original.id)?.source.owner, 'zerg');
  assert.ok(w.canFireAt(body, enemy));
  w.fire(body, enemy);
  steps(w, 90, () => w.weaponFlights.length === 0);
  assert.ok(friend.hp < friend.maxHp, 'old shot must still land on a player body');
  assert.ok(enemy.hp < enemy.maxHp, 'new shot must hit an opposing body');
  assert.equal(w.visualEvents.filter(e => e.kind === 'death' && e.entityId === original.id).length, 1);
  assert.equal(w.stats.kills, 1);
});

test('A03 six bare bodies follow the level 1–5 and research 0–3 formulas', () => {
  const w = battle();
  for (const type of ZERG_SIX) {
    const base = ZERG_SIX_UNITS[type];
    for (const rank of [1, 2, 3, 4, 5]) for (const research of [0, 1, 2, 3]) {
      w.expedition.tech[lineResearch(familyLine(type), 'weapon')] = research;
      w.expedition.tech[lineResearch(familyLine(type), 'defense')] = research;
      const u = w.addUnit(type, 'terran', 0, 0, rank);
      const rate = 1 + .15 * (rank - 1), label = [type, rank, research].join('/');
      close(u.maxHp, base.maxHp * (1 + .8 * (rank - 1)), label);
      close(u.armor, base.armor + .5 * (rank - 1) + research, label);
      close(u.attackPeriod, base.attackPeriod / rate, label);
      close(u.weaponDamage, type === 'swarm_host' ? 0 :
        (base.attackDamage + ZERG_SIX_WEAPON_RESEARCH[type] * research) * rank / rate, label);
      if (type === 'infestor') close(snapshotInfestorDamage(w, u), 4 * rank * (8 + research) / 8, label);
      w.entities.delete(u.id);
    }
  }
});

test('A03 real locusts and infestation snapshot use rank 5/research 3, with and without offensive equipment', () => {
  for (const equipment of [false, true]) {
    const sample = battle('normal', equipment);
    for (const type of ['infestor', 'swarm_host'] as const) {
      sample.expedition.tech[lineResearch(familyLine(type), 'weapon')] = 3;
    }
    const infestor = stop(sample.addUnit('infestor', 'terran', -1, 0, 5));
    const host = sample.addUnit('swarm_host', 'terran', 0, 0, 5);
    const g = equipmentUnitTotals(sample, host);
    const rankSpeed = 1.6;
    if (equipment) assert.ok(g.attack > 0 && g.attackSpeed > 0);
    close(snapshotInfestorDamage(sample, infestor), 4 * 5 * 11 / 8 * (1 + g.attack) * (1 + g.native));
    dummy(sample, 'roach', 0, 8);
    steps(sample, 150, () => [...sample.entities.values()].some(u => u.zergSix?.temp?.kind === 'locust'));
    const children = [...sample.entities.values()].filter(u => u.zergSix?.temp?.parent === host.id);
    assert.equal(children.length, 4);
    for (const u of children) {
      close(u.weaponDamage, 9 * 5 / rankSpeed * (1 + g.attack) * (1 + g.native));
      close(u.attackPeriod, .9 / (rankSpeed * (1 + g.attackSpeed)));
      assert.equal(u.rank, 5);
    }
  }
});

test('A03 a real Brood Lord projectile produces just one child and snapshots damage and cadence once', () => {
  for (const equipment of [false, true]) {
    const w = battle('normal', equipment), family = 'brood_lord';
    w.expedition.tech[lineResearch(familyLine(family), 'weapon')] = 3;
    const brood = stop(w.addUnit(family, 'terran', 0, 0, 5));
    const target = dummy(w, 'roach', 0, 5), secondary = dummy(w, 'roach', 1, 5);
    const g = equipmentUnitTotals(w, brood), cadence = 1.6;
    w.rebuildCombatIndex();
    assert.ok(w.canFireAt(brood, target));
    w.fire(brood, target);
    steps(w, 100, () => w.weaponFlights.length === 0);
    assert.ok(target.hp < target.maxHp && secondary.hp < secondary.maxHp);
    const children = [...w.entities.values()].filter(u => u.zergSix?.temp?.parent === brood.id);
    assert.equal(children.length, 1);
    close(children[0].weaponDamage, 5.5 * 5 / cadence * (1 + g.attack) * (1 + g.native));
    close(children[0].attackPeriod, 1 / (cadence * (1 + g.attackSpeed)));
  }
});

function wallCorner(): TerrainQuery {
  const clear = (a: {x: number; z: number}, b: {x: number; z: number}, radius = 0) => {
    if (a.x === b.x || (a.x < 1) === (b.x < 1)) return true;
    return a.z + (b.z - a.z) * (1 - a.x) / (b.x - a.x) > 1.5 + radius;
  };
  return {
    height: () => 0, flatHeight: () => 0, region: p => Number(p.x >= 1),
    canOccupy: (p, radius) => Math.abs(p.x - 1) > radius || p.z > 1.5 + radius,
    canStep: clear, walkLine: clear, sameContactLayer: () => true,
    lineOfFire: (a, b, airA, airB) => !!(airA || airB) || clear(a, b),
    bodyHeight: () => 0, routeGoal: (a, b, r) => clear(a, b, r) ? b : a,
  };
}

test('A04 real target/attack gates respect edge distance, plane, the wall corner, and a dead target', () => {
  const w = battle('normal', false, wallCorner()), caster = stop(w.addUnit('infestor', 'terran', 0, 0));
  const wall = dummy(w, 'roach', 4, 0), corner = dummy(w, 'roach', 1.5, 2.5);
  assert.equal(w.canFireAt(caster, wall), false);
  assert.ok(w.canFireAt(caster, corner));
  const ground = dummy(w, 'roach', 0, 0);
  const edge = caster.attackRange + caster.unitRadius + ground.unitRadius;
  ground.z = edge - .001;
  assert.ok(w.canFireAt(caster, ground));
  ground.z = edge + .001;
  assert.equal(w.canFireAt(caster, ground), false);
  const air = dummy(w, 'mutalisk', 1.5, 0);
  assert.ok(w.canFireAt(caster, air));
  const brood = stop(w.addUnit('brood_lord', 'terran', 0, .5));
  assert.equal(w.canFireAt(brood, air), false);
  corner.hp = 0;
  assert.equal(w.canFireAt(caster, corner), false);
});

test('A04 group infection cuts at eight legal targets and a wall prevents Host spawning', () => {
  const w = battle('normal', false, wallCorner());
  const infestor = stop(w.addUnit('infestor', 'terran', 0, 0));
  const exposed = Array.from({length: 9}, (_, i) => {
    const angle = i * Math.PI * 2 / 9;
    return dummy(w, i % 2 ? 'roach' : 'mutalisk', -1 + Math.cos(angle), Math.sin(angle));
  });
  const behind = dummy(w, 'roach', 1.6, 0);
  infestor.zergSix = {cast: {kind: 'infection', at: dt, point: {x: 0, z: 0}, damage: 4}};
  w.step();
  assert.equal(exposed.filter(u => u.zergSix?.infections?.length).length, 8);
  assert.equal(behind.zergSix?.infections, undefined);

  const isolated = battle('normal', false, wallCorner());
  const host = isolated.addUnit('swarm_host', 'terran', 0, 0);
  const guarded = dummy(isolated, 'roach', 4, 0);
  assert.equal(isolated.hasAttackLine(host, guarded), false);
  steps(isolated, 150);
  assert.equal(host.zergSix?.cast, undefined);
  assert.equal([...isolated.entities.values()].some(u => u.zergSix?.temp?.parent === host.id), false);
});
