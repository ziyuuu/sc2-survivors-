import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {World} from '../src/simulation/world';

export const archiveHash = 'ba9e3c121e63201c79c76f11936494546bc65deb8a3d6ceb7e0dd2c9d759e055';
export const startTick = 2016;
export const digest = (data: string) => createHash('sha256').update(data).digest('hex');
export const archiveOf = (world: World) => writeArchive({profile: world.permanentProfile.exportJSON(), run: world.captureRun(),
 equipment: world.starship.account}, 1796280822357);

export function heavyArchive(atShop = false) {
 const seed = 17, race = 'zerg', difficulty = 'normal', map = chooseCampaignMap(seed);
 const world = new World({seed, race, difficulty, terrain: campaignTerrain(map)});
 world.starship.enabled = true;
 if (world.starship.account.tutorial) world.starship.account.tutorial.status = 'completed';
 const session = new RunSession(world, null, {run: null, savedAt: 0, notice: '', memoryOnly: true});
 const ticket = session.prepareNewRun(race, difficulty, world.permanentProfile.activePresetFor(race), null, map);
 const descriptor = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
 Object.defineProperty(crypto, 'randomUUID', {configurable: true, value: () => '55335f17-cccd-40a9-934d-e0dec89b3301'});
 try { assert.ok(session.commitNewRun(ticket.id, 'qa', 'qa'), session.message); }
 finally {
  if (descriptor) Object.defineProperty(crypto, 'randomUUID', descriptor);
  else Reflect.deleteProperty(crypto, 'randomUUID');
 }
 world.missions.enabled = world.encounters.enabled = false;
 world.expedition.ledger = [];
 world.pods = [];
 world.entities.clear();
 world.expedition.zerglingPairs = [];
 for (const group of world.expedition.building!.groups) group.enabled = false;
 world.expedition.familySlots = ['hydralisk', 'aberration', 'devourer', 'viper', 'brood_lord'];
 for (const [index, type] of world.expedition.familySlots.entries()) {
  world.expedition.tech['unlock.' + type] = 1;
  for (const dz of [-3, -1, 1, 3])
   world.addFamilyMember(type, world.freePosition(type, {x: world.anchor.x + (index - 2) * 2, z: world.anchor.z + dz}, 0, 4) ?? world.anchor, 5);
 }
 world.stage = 11;
 world.endStage();
 assert.ok(world.skipReward());
 if (atShop) return archiveOf(world);
 assert.ok(world.finishIntermission());
 while (world.phase === 'battle' && world.stageElapsed < 39 && (world.expedition.zergEncounters?.counters.mother.entered ?? 0) === 0) world.step();
 const raw = archiveOf(world);
 assert.equal(digest(raw), archiveHash);
 return raw;
}

export function restoreDenseArchive(raw: string) {
 const bundle = readArchive(raw).bundle, snapshot = bundle.run!;
 const world = new World({race: 'zerg', seed: snapshot.config.seed, difficulty: snapshot.state.difficulty,
  terrain: campaignTerrain(snapshot.config.campaignMap!), equipmentAccount: bundle.equipment});
 world.starship.enabled = true;
 world.permanentProfile.importJSON(bundle.profile);
 world.restoreRun(snapshot);
 assert.equal(world.stage, 12);
 assert.equal(world.tick, startTick);
 assert.equal(world.entities.size, 62);
 world.paused = false;
 return world;
}
