/** Paired balance trials. Run each revision in a single headless process. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type {BuildBranch, BuildCardId} from '../src/simulation/progression/build-progress';
import type {Entity} from '../src/simulation/types';
import type {World} from '../src/simulation/world';
import {observeWorld} from '../src/simulation/observation';
import {hasCombatPotential} from '../src/simulation/combat/combat-presence';
import {branches, holdout, prepare, seeds, type Cell} from './lib/nine-encounter-setup.mts';
import {encounter, encounterWaves, encounterSpawnPoint} from './lib/nine-encounter-combat.mts';
import {completedKeys, encounterVersion} from './lib/nine-encounter-journal.mts';
import {affordableArmy} from './qa-nine-encounter-economy.mts';

type NativeField = 'chain' | 'ground' | 'air' | 'native-flanks';
type Field = NativeField | 'flanks' | 'early' | 'endurance';
type Trial = {cell: Cell; field: Field; funded?: boolean};

const [suite = 'scout', label = 'current', filter = 'all'] = process.argv.slice(2);
assert(/^[\w-]+$/.test(label), 'Invalid journal name');
const directory = process.env.SC2_BALANCE_OUTPUT ?? 'reports/local/six-balance';
fs.mkdirSync(directory, {recursive: true});
const filename = path.join(directory, label + '.jsonl');
const done = completedKeys(filename);
const revision = encounterVersion(['tools/qa-six-balance.mts', 'tools/qa-nine-encounter-economy.mts']);
if (done.size) {
  const records = fs.readFileSync(filename, 'utf8').trim().split('\n');
  assert(records.every(line => JSON.parse(line).revision === revision),
    'Rules or fixtures changed. Choose a new label for this revision.');
}

function standard(branch: BuildBranch, seed: number): Cell {
  return {branch, seed, points: 12, kit: true, alt: false, difficulty: 'normal'};
}

const targets = branches.filter(branch => filter === 'all' || filter.split(',').includes(branch));
assert(targets.length, 'Unknown branch selection');
const trials: Trial[] = [];
for (const branch of targets) {
  const terran = ['armed', 'doomsday', 'bio'].includes(branch);
  if (suite === 'bounds') {
    for (const seed of [17, 43]) {
      const base = standard(branch, seed);
      for (const points of [3, 6, 9]) trials.push({cell: {...base, points}, field: 'early', funded: true});
      for (const difficulty of ['hard', 'hell'] as const) {
        for (const graduate of [false, true]) trials.push({cell: {...base, difficulty, graduate}, field: 'chain'});
      }
      trials.push({cell: base, field: 'endurance'});
    }
  } else if (suite === 'oranges') {
    if (terran) continue;
    for (const seed of [43, 227]) {
      for (const orange of [1, 2, 3]) trials.push({cell: {...standard(branch, seed), orange}, field: 'chain'});
    }
  } else if (suite === 'native-pressure') {
    for (const seed of [17, 113, 43, 227]) {
      trials.push({cell: {...standard(branch, seed), difficulty: 'hell'}, field: 'native-flanks'});
    }
  } else {
    const selection: Record<string, number[]> = {
      quick: [17], anchors: seeds, scout: [17, 113], holdout: [43, 227], paired: [...seeds, ...holdout]
    };
    assert(Object.hasOwn(selection, suite), 'Unknown encounter suite ' + suite);
    const alternatives = !terran && (suite === 'paired' || suite === 'holdout') ? [false, true] : [false];
    for (const seed of selection[suite]) {
      for (const alt of alternatives) {
        const base = {...standard(branch, seed), alt};
        for (const field of ['chain', 'ground', 'air', 'flanks'] as const) {
          trials.push({cell: field === 'flanks' ? {...base, difficulty: 'hell'} : base, field});
        }
      }
    }
  }
}

function spawnFlank(world: World) {
  const types = ['ultralisk', 'ravager', 'mutalisk', 'hydralisk'] as const;
  const cycle = Math.floor(world.tick / 900);
  for (let index = 0; index < 4; index++) {
    const type = types[(index + cycle) % 4];
    const position = {x: index < 2 ? -7 : 7, z: index % 2 ? -5 : 5};
    assert(world.spawnSpecial(type, type === 'ultralisk' ? 'boss' : 'elite', position, {stage: 18, progress: 1, density: 1}));
  }
}

// Derive legal purple nodes from the baseline roster, then reuse them for every comparable build.
const matched = new Map<string, BuildCardId[]>();
function freezeNodes(cell: Cell): Cell {
  if (cell.points !== 12) return cell;
  const key = cell.branch + '/' + cell.seed;
  if (!matched.has(key)) matched.set(key, prepare(standard(cell.branch, cell.seed)).nodes.slice(0, 3) as BuildCardId[]);
  return {...cell, matchedNodes: matched.get(key)};
}

function sampleNative(cell: Cell, field: NativeField) {
  const {w: world, nodes} = prepare(cell);
  const pressure = field === 'native-flanks', chain = field === 'chain';
  const waveField = field === 'native-flanks' ? 'pressure' : field === 'chain' ? 'single' : field;
  world['scheduledStage'] = world.stage;
  world['eventPlan'].length = 0;
  world.visual = () => {};
  world.endStage = () => {};

  const originals = world.allies().filter(unit => !unit.temporary && !unit.summonKind);
  const waves = encounterWaves(world, waveField), cohorts: Entity[][] = [];
  function spawnBoss() {
    const boss = world.spawnSpecial('ultralisk', 'boss', {x: 0, z: 10}, {stage: 18, progress: 1, density: 1});
    assert(boss);
    return boss;
  }
  let current = chain ? spawnBoss() : undefined;
  let cleared = 0, damage = 0, liveFrames = 0, frames = 0;
  let firstLoss: number | null = null;
  const sources: Record<string, number> = {};
  let randomState = cell.seed >>> 0;
  const draw = () => ((randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0) / 4294967296);

  observeWorld(world, (source, event, amount, target) => {
    if (event !== 'damage' || !target) return;
    if (chain && target.id !== current?.id) return;
    if (!pressure && !chain && !!target.flying !== (field === 'air')) return;
    damage += amount;
    sources[source] = (sources[source] ?? 0) + amount;
  });
  const limit = pressure ? 7200 : 3600;
  while (frames < limit && world.phase === 'battle') {
    if (chain && current!.hp <= 0) current = spawnBoss();
    const batch = waves.get(frames);
    if (batch?.length) {
      cohorts.push(batch.map(type => {
        const point = encounterSpawnPoint(frames, waveField, draw);
        return world.addUnit(type, 'zerg', point.x, point.z);
      }));
    }
    if (pressure && frames % 900 === 0) {
      const type = (['ravager', 'hydralisk', 'ultralisk', 'mutalisk'] as const)[Math.floor(frames / 900) % 4];
      const position = {x: frames % 1800 === 0 ? -4 : 4, z: 9};
      assert(world.spawnSpecial(type, frames % 3600 === 0 ? 'boss' : 'elite', position,
        {stage: world.stage, progress: world.stage / 18, density: 1}));
      spawnFlank(world);
    }
    if (!chain && !pressure && [...world.entities.values()].some(unit =>
      unit.owner === 'zerg' && unit.hp > 0 && !!unit.flying === (field === 'air'))) liveFrames++;
    assert.equal(world.requiresPlayerDecision, false);
    world.step();
    assert.equal(world.tick, ++frames);
    if (chain && current!.hp <= 0) cleared++;
    if (pressure && firstLoss === null && originals.some(unit => unit.hp <= 0)) firstLoss = world.time;
  }
  observeWorld(world, null);
  const survived = originals.filter(original => {
    const body = world.entities.get(original.id);
    return body?.bornAt === original.bornAt && body.hp > 0;
  }).length;
  const secondsExposed = chain ? 60 : pressure ? 120 : Math.max(1, liveFrames) / 60;
  const won = pressure ? frames === limit && world.allies().some(unit => hasCombatPotential(world, unit))
    : chain ? cleared > 0 : cohorts.length === 3 && cohorts.every(group => group.every(unit => unit.hp <= 0));
  return {nodes, damage, dps: damage / secondsExposed, cleared, seconds: frames / 60, won,
    size: originals.length, survived, firstLoss, sources};
}

for (const trial of trials) {
  const cell = freezeNodes(trial.cell), field = trial.field;
  const key = [cell.branch, cell.seed, cell.points, cell.difficulty, +cell.alt, +!!cell.graduate,
    ...(cell.orange ? ['orange' + cell.orange] : []), field].join('/');
  if (done.has(key)) continue;
  const wallet = trial.funded ? affordableArmy(cell) : undefined;
  const input = wallet ? {...cell, army: wallet.army} : cell;
  let result;
  if (field === 'flanks' || field === 'early' || field === 'endurance') {
    const waveField = field === 'early' ? 'mixed' : field === 'endurance' ? 'endurance' : 'pressure';
    const flankProbe = {command(world: World) { if (world.tick % 900 === 0) spawnFlank(world); }};
    const row = encounter(input, waveField, 6, field === 'flanks' ? 120 : undefined,
      field === 'flanks' ? flankProbe : undefined);
    const won = row.end === row.seconds && row.alive > 0 &&
      (field === 'flanks' || row.bossKilled !== null && row.clear.every(time => time !== null));
    result = {nodes: row.nodes, dps: row.dps, seconds: row.end, won, size: row.formalStart,
      survived: row.originalSurvivors, firstLoss: row.firstLoss, bossKilled: row.bossKilled,
      heal: row.heal, shield: row.shield, sources: row.sources};
  } else {
    result = sampleNative(input, field);
  }
  fs.appendFileSync(filename, JSON.stringify({key, revision, ...result}) + '\n');
  done.add(key);
}
console.log(label, suite, filter, 'requested', trials.length, 'journal', done.size);
