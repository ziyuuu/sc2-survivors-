import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map.ts';
import {readArchive, writeArchive} from '../src/persistence/archive.ts';
import {RUN_SCHEMA} from '../src/simulation/persistence/run-snapshot.ts';
import {applyPlague} from '../src/simulation/progression/plague-acquisition.ts';
import {World} from '../src/simulation/world.ts';

async function makeLegacyArchive(sourceRoot) {
  const load = file => import(pathToFileURL(path.resolve(sourceRoot, file)).href);
  const {RUN_SCHEMA: schema} = await load('src/simulation/persistence/run-snapshot.ts');
  assert.ok([26, 27, 28].includes(schema), 'Expected a schema 26, 27 or 28 source tree');
  const {World: LegacyWorld} = await load('src/simulation/world.ts');
  const maps = await load('src/data/campaign-map.ts');
  const archive = await load('src/persistence/archive.ts');
  const seed = 20261125 + schema;
  const terrain = maps.campaignTerrain(maps.chooseCampaignMap(seed));
  const world = new LegacyWorld({race: 'zerg', seed, waves: false, terrain});
  assert.ok(world.start());
  if (schema >= 27) {
    const {applySwarmCard} = await load('src/simulation/progression/zerg-swarm-acquisition.ts');
    assert.ok(applySwarmCard(world, 'ZSW-W01', 'historical-swarm'));
  }
  if (schema >= 28) {
    const {applyEvolution} = await load('src/simulation/progression/evolution-acquisition.ts');
    assert.ok(applyEvolution(world, 'EVO-W01', 'historical-evolution'));
  }
  world.advance(0.25);
  world.wallet.minerals = 2600 + schema;
  world.wallet.gas = 700 + schema;
  const run = world.captureRun();
  assert.equal(run.schema, schema);
  return {schema, seed, contents: archive.writeArchive({profile: world.permanentProfile.exportJSON(), run})};
}

function checkResume({schema, seed, contents}) {
  const {run} = readArchive(contents).bundle;
  assert.equal(run.schema, RUN_SCHEMA);
  const terrain = campaignTerrain(chooseCampaignMap(seed));
  const world = new World({race: 'zerg', seed, waves: false, terrain});
  assert.ok(world.start());
  world.restoreRun(run);
  assert.equal(world.wallet.minerals, 2600 + schema);
  assert.equal(world.wallet.gas, 700 + schema);
  assert.equal(world.expedition.plague, undefined);
  if (schema >= 27) assert.equal(world.expedition.build.counts['zerg-swarm'], 1);
  if (schema >= 28) assert.equal(world.expedition.evolution.ranks['EVO-W01'], 1);
  assert.ok(applyPlague(world, 'ZPL-W02', 'after-migration'));
  world.paused = false;
  const before = world.time;
  world.advance(0.25);
  assert.ok(world.time > before);
  const exported = writeArchive({profile: world.permanentProfile.exportJSON(), run: world.captureRun()});
  const saved = readArchive(exported).bundle.run;
  assert.equal(saved.schema, RUN_SCHEMA);
  const {build, evolution, plague} = saved.state.expedition;
  assert.equal(plague.ranks['ZPL-W02'], 1);
  assert.equal(build.counts['zerg-plague'], 1);
  if (schema >= 27) assert.equal(build.counts['zerg-swarm'], 1);
  if (schema >= 28) assert.equal(evolution.ranks['EVO-W01'], 1);
  console.log(`存档 ${schema} → ${RUN_SCHEMA}，既有进度、续战、首张瘟疫牌和再次读档通过`);
}

const roots = process.argv.slice(2);
assert.ok(roots.length, '用法：node --import tsx tools/qa-plague-legacy-saves.mjs <历史源码目录> [...]');
for (const root of roots) checkResume(await makeLegacyArchive(root));
