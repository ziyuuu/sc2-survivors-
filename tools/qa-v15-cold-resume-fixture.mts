import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {RunSession} from '../src/app/run-session.ts';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map.ts';
import {campaign18Schedule, type Campaign18Special} from '../src/data/campaign18.ts';
import {endlessSpawnStamp} from '../src/data/endless.ts';
import {TUNING} from '../src/data/game.ts';
import {readArchive, writeArchive} from '../src/persistence/archive.ts';
import {SaveRepository, type SaveBackend} from '../src/persistence/save-repository.ts';
import type {RunSnapshot} from '../src/simulation/persistence/run-snapshot.ts';
import type {Entity} from '../src/simulation/types.ts';
import {World} from '../src/simulation/world.ts';

const seed = 7;
const map = chooseCampaignMap(seed);
const fixtureId = 'fd1bd461-6c3e-4a0f-ae34-24471dfa5d07';
const timestamp = 1796601600000;
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

class FixtureSlots implements SaveBackend {
 private slots: (string | null)[] = [null, null, null];
 async read() { return this.slots.slice(); }
 async commit(raw: string, expected?: unknown) {
  assert.equal(expected, this.slots[0]);
  this.slots = [raw, this.slots[0], this.slots[1]];
 }
}

function makeWorld(account?: string) {
 const world = new World({seed, race: 'terran', difficulty: 'easy', terrain: campaignTerrain(map)});
 world.starship.enabled = true;
 if (account) {
  const bundle = readArchive(account).bundle;
  assert.ok(bundle.equipment && !bundle.run && !bundle.equipment.run, 'Supply a standalone, unused QA equipment account');
  assert.ok(world.permanentProfile.importJSON(bundle.profile));
  world.starship.account = structuredClone(bundle.equipment);
 }
 if (world.starship.account.tutorial) world.starship.account.tutorial.status = 'completed';
 return world;
}

function atEnd(world: World) {
 world.time = world.stageStartedAt + world.duration;
 world.tick = Math.round(world.time / TUNING.step);
 world.stageElapsed = world.duration;
}

function completeShop(world: World) {
 for (let panel = 0; world.phase === 'reward' && panel < 4; panel++) assert.ok(world.skipReward());
 assert.notEqual(world.phase, 'reward');
}

export function checkpointIdentity(state: Pick<RunSnapshot['state'], 'phase' | 'stage' | 'tick' | 'time' | 'endless' | 'runId' | 'stats' | 'wallet' | 'entities'>) {
 return {
  phase: state.phase, stage: state.stage, tick: state.tick, time: state.time,
  round: state.endless?.round ?? 0, runId: state.runId, shots: state.stats.shots,
  minerals: state.wallet.minerals, gas: state.wallet.gas,
  units: [...state.entities.values()].sort((a, b) => a.id - b.id).map(u => [u.id, u.unitType, u.owner, u.hp, u.x, u.z]),
 };
}

export async function coldResumeFixture(account?: string) {
 const world = makeWorld(account);
 const newRun = new RunSession(world, null, {run: null, savedAt: 0, notice: '', memoryOnly: true});
 const ticket = newRun.prepareNewRun('terran', 'easy', world.permanentProfile.activePresetFor('terran'), null, map);
 const uuid = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
 Object.defineProperty(crypto, 'randomUUID', {configurable: true, value: () => fixtureId});
 try { assert.ok(newRun.commitNewRun(ticket.id, 'fixture', 'fixture'), newRun.message); }
 finally {
  if (uuid) Object.defineProperty(crypto, 'randomUUID', uuid);
  else Reflect.deleteProperty(crypto, 'randomUUID');
 }

 world.wallet.minerals = world.wallet.gas = 10_000;
 for (const family of ['marine', 'marauder', 'hellion', 'tank', 'medivac'] as const) {
  if (!world.expedition.familySlots.includes(family)) world.expedition.familySlots.push(family);
  world.expedition.tech['unlock.' + family] = 1;
  while (world.familySeatCount(family) < world.familyMemberCap(family)) {
   const point = world.freePosition(family, world.anchor, .8, 10);
   assert.ok(point, 'No fixture position for ' + family);
   world.addFamilyMember(family, point, world.soldierCap(family));
  }
 }
 for (const hero of ['raynor', 'tychus', 'swann'] as const) {
  while (world.canAcquireHero(hero)) assert.ok(world.acquireHero(hero));
  assert.ok(world.heroEntity(hero), hero);
 }

 world.stage = 18;
 world.prepareStage();
 assert.ok(world.hive);
 world.hive.hp = 0;
 const event = campaign18Schedule(world.config, seed).specials.find(row => row.tier === 'boss');
 assert.ok(event);
 const spawn = world as unknown as {spawnCampaignSpecial(event: Campaign18Special): Entity | undefined};
 const boss = spawn.spawnCampaignSpecial(event);
 assert.ok(boss);
 world.hit(boss, 1e10, [], 1, 'terran');
 world.stageStartedAt = 1800 - world.duration;
 atEnd(world);
 world.endStage();
 assert.equal(world.phase, 'won');
 assert.ok(world.chooseCampaignExit('endless'));
 completeShop(world);
 const entry = world.previewEndlessTransition();
 assert.ok(entry);
 const ready = `${entry.requestId}:${entry.expectedRevision}:${entry.mapHash}`;
 assert.ok(world.registerEndlessReadyToken(ready));
 assert.ok(world.commitEndlessTransition(entry.requestId, entry.expectedRevision, ready));

 for (const round of [1, 2, 3, 4]) {
  assert.equal(world.endless!.round, round);
  atEnd(world);
  if (round === 4) {
   // Provide previously engaged opponents for a short receipt. Full waves and their natural economy are outside this fixture.
   const stamp = endlessSpawnStamp(world.endless!, world.endlessElapsed - 1);
   for (const [type, dx, dz] of [['roach', -1, 5], ['hydralisk', 1, 6]] as const) {
    const point = world.freePosition(type, {x: world.anchor.x + dx, z: world.anchor.z + dz}, 0, 3);
    assert.ok(point, 'No fixture position for ' + type);
    world.addUnit(type, 'zerg', point.x, point.z, 1, 'regular', world.stage, stamp);
   }
  }
  world.endStage();
  assert.equal(world.phase, 'reward');
  if (round < 4) completeShop(world);
 }
 assert.deepEqual([world.tick, world.endlessElapsed, world.endless?.round], [124200, 270, 4]);
 const slots = new FixtureSlots();
 const repository = new SaveRepository(slots);
 await new RunSession(world, repository, {run: null, notice: '', savedAt: 0}).saveNow();
 const saved = await new SaveRepository(slots).load();
 assert.ok(saved.bundle?.run);
 assert.deepEqual(checkpointIdentity(saved.bundle.run.state), checkpointIdentity(world));
 const raw = writeArchive(saved.bundle, timestamp);
 return {raw, sha256: digest(raw), state: checkpointIdentity(saved.bundle.run.state)};
}

export async function verifyColdResumeFixture(raw: string, includeDeath = false) {
 const slots = new FixtureSlots();
 await new SaveRepository(slots).commit(raw);
 const persistent = new SaveRepository(slots);
 const saved = await persistent.load();
 assert.ok(saved.bundle?.run);
 const world = makeWorld();
 assert.ok(world.permanentProfile.importJSON(saved.bundle.profile));
 const session = new RunSession(world, persistent, {run: saved.bundle.run, notice: saved.notice, savedAt: saved.savedAt,
  progress: saved.bundle.shopProgress, management: saved.bundle.management});
 const ticket = session.prepareLoad();
 assert.ok(session.commitLoad(ticket.id, 'fixture', 'fixture'), session.message);
 assert.deepEqual(checkpointIdentity(world), checkpointIdentity(saved.bundle.run.state));
 const startingTick = world.tick;
 const actors = new Set(world.allies().map(u => u.id));
 completeShop(world);
 assert.deepEqual([world.endless?.round, world.phase, world.paused], [5, 'battle', false]);
 let hit;
 while (!hit && world.tick < startingTick + 8 / TUNING.step) {
  world.step();
  hit = world.visualEvents.find(event => event.kind === 'hit' && event.weaponHit && event.hitSourceId !== undefined && actors.has(event.hitSourceId));
 }
 assert.ok(hit, 'No player weapon hit in eight seconds of fixed steps');
 const first = {startingTick, firstHitTick: world.tick, firstHit: {source: hit.hitSourceId, target: hit.entityId}, shots: world.stats.shots};
 if (!includeDeath) return first;
 let death = world.visualEvents.find(event => event.kind === 'death');
 while (!death && world.tick < startingTick + 10 / TUNING.step) {
  world.step();
  death = world.visualEvents.find(event => event.kind === 'death');
 }
 assert.ok(death, 'No natural death during the first ten seconds of this fixture');
 return {...first, firstDeath: {tick: Math.round(death.time / TUNING.step), id: death.entityId,
  unit: death.unitType, revealed: death.revealed}};
}
