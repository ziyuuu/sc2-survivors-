import assert from 'node:assert/strict';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {equippedItems, grantEquipment, newEquipmentAccount} from '../src/simulation/starship/inventory';
import {ATTRIBUTE_SLOTS, type EquipmentSlot} from '../src/simulation/starship/types';
import {World} from '../src/simulation/world';
import {campaign} from './qa-nine-branches.mts';
import {installNaturalDriver} from './qa-v15-natural-player';
import {TERRAN_PATHS} from './qa-terran-budget.mts';

const plan = process.argv[2] ?? 'new';
const seed = Number(process.argv[3] ?? 7);
assert.ok(['new', 'mature', 'account', 'planned', 'adapter'].includes(plan) && Number.isSafeInteger(seed) && seed > 0);
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);

let gear: ReturnType<typeof equippedItems> = [];
const stages: {stage: number; tick: number; seconds: number; shots: number; living: number}[] = [];
const slots: readonly [EquipmentSlot, string][] = [
 ['gathering', 'module.loan.4'], ['logistics', 'module.armory.5'],
 ['control', 'module.moving_fire.4'], ['support', 'module.behemoth.5'],
 ['defense1', 'special.shield.4'], ['defense2', 'attribute.4'],
];
const equip = (w: World) => {
 const account = w.starship.account;
 const item = (slot: EquipmentSlot, template: string, heroSet = false) => {
  const granted = grantEquipment(account, {race: 'terran', slot, template,
   ...(heroSet ? {binding: {hero: 'raynor'}} : {})}, 'qa-v15-mature:' + slot, {kind: 'warehouse'});
  assert.ok(granted.ok, JSON.stringify(granted));
  const worn = w.equipItem(granted.value.id, slot);
  assert.ok(worn.ok, JSON.stringify(worn));
 };
 for (const slot of ATTRIBUTE_SLOTS.filter(slot => slot !== 'defense1' && slot !== 'defense2')) item(slot, 'set.orange.hero.5', true);
 for (const [slot, template] of slots) item(slot, template);
 gear = structuredClone(equippedItems(account, 'terran'));
 assert.equal(gear.length, 12);
};
const track = (w: World) => {
 const stage = () => {
  if (w.phase !== 'battle' || stages.at(-1)?.stage === w.stage) return;
  stages.push({stage: w.stage, tick: w.tick, seconds: w.time, shots: w.stats.shots,
   living: w.allies().filter(unit => unit.hp > 0).length});
 };
 w.listeners.add(stage);
 stage();
};

function plannedCampaign(limit: number) {
 const map = chooseCampaignMap(seed);
 const world = new World({race: 'terran', seed, difficulty: 'easy', waves: true, terrain: campaignTerrain(map),
  endlessTerrain: new FlatTerrain(), obstacles: [], equipmentAccount: newEquipmentAccount(seed)});
 equip(world);
 const session = new RunSession(world, null, {run: null, savedAt: 0, notice: '', memoryOnly: true});
 const ticket = session.prepareNewRun('terran', 'easy', world.permanentProfile.activePresetFor('terran'), null, map);
 const player = installNaturalDriver(world, TERRAN_PATHS.bio, () => true, seed, true);
 assert.ok(session.commitNewRun(ticket.id, 'qa-natural', 'qa-natural'), session.message);
 assert.equal(world.runConfig?.contentPlan?.seed, seed);
 assert.equal(Object.keys(world.runConfig?.frozenTalents.levels ?? {}).length, 0);
 let steps = 0, idle = 0;
 let completedStage = 0;
 while (world.phase !== 'won' && world.phase !== 'lost' && steps < limit) {
  if (world.phase === 'reward') {
   if (world.stage !== completedStage) {
    completedStage = world.stage;
    console.error(JSON.stringify({clearedStage: completedStage, tick: world.tick, time: world.time, living: world.allies().length}));
   }
   assert.equal(player.poll(), 'skip');
   assert.ok(world.finishIntermission());
   continue;
  }
  assert.equal(world.phase, 'battle');
  const tick = world.tick, special = world.specialStages.active;
  world.step();
  steps++;
  idle = world.tick === tick && !special && !world.specialStages.active && world.phase === 'battle' ? idle + 1 : 0;
  assert.ok(idle <= 10, JSON.stringify({stage: world.stage, tick, phase: world.phase, decision: world.requiresPlayerDecision}));
 }
 const result = player.report();
 player.dispose();
 assert.deepEqual(result.stages.map(s => s.stage), Array.from({length: world.stage}, (_, stage) => stage + 1));
 return {method: 'source-simulation-with-new-run-content-plan', initialStage: 1, plan, seed,
  ...result, seconds: result.time, stageElapsed: world.stageElapsed, steps, capped: steps >= limit, gear};
}

if (plan === 'account') {
 const w = new World({race: 'terran', seed, difficulty: 'easy', equipmentAccount: newEquipmentAccount(seed)});
 equip(w);
 const raw = writeArchive({profile: w.permanentProfile.exportJSON(), run: null, equipment: w.starship.account}, 1796601600000);
 const {bundle} = readArchive(raw);
 assert.equal(bundle.run, null);
 assert.ok(bundle.equipment && equippedItems(bundle.equipment, 'terran').length === 12);
 console.error('Mature account only, SHA-256 ' + createHash('sha256').update(raw).digest('hex'));
 process.stdout.write(raw);
} else if (plan === 'planned') {
 const limit = Number(process.argv[4] ?? 60 * 3000);
 assert.ok(Number.isSafeInteger(limit) && limit > 0);
 console.log(JSON.stringify(plannedCampaign(limit), null, 2));
} else if (plan === 'adapter') {
 const {build} = await import('esbuild');
 const bundled = await build({entryPoints: ['tools/qa-v15-natural-player.ts'], write: false, bundle: true,
  platform: 'browser', format: 'iife', minify: true, globalName: 'NaturalPlayer',
  define: {'import.meta.env.PROD': 'true', 'import.meta.env.VITE_FUN_LAB': 'undefined'}});
 process.stdout.write(bundled.outputFiles[0].text + '\nglobalThis.qaInstallNatural=(world,isReady)=>' +
  'NaturalPlayer.installNaturalDriver(world,' + JSON.stringify(TERRAN_PATHS.bio) + ',isReady,' + seed + ');\n' +
  'globalThis.qaInstallNaturalCheckpoint=(world,isReady)=>NaturalPlayer.installNaturalCheckpointDriver(world,' +
  JSON.stringify(TERRAN_PATHS.bio) + ',isReady);\n' +
  'globalThis.qaObserveNaturalEnemies=NaturalPlayer.observeNaturalEnemies;\n' +
  'globalThis.qaInstallNaturalTiming=NaturalPlayer.installNaturalTiming;\n');
} else {
 const result = campaign('bio', seed, 0, false, {difficulty: 'easy', detailed: true, equip(w) {
  if (plan === 'mature') equip(w);
  track(w);
 }});
 assert.deepEqual(stages.map(s => s.stage), Array.from({length: result.stage}, (_, stage) => stage + 1));
 console.log(JSON.stringify({method: 'source-simulation', initialStage: 1, plan, ...result, stages, gear}, null, 2));
}
