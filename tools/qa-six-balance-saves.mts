/** Export injured pre-tuning runs; import them on a tuned edition through the game's archive API. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {prepare, branches} from './lib/nine-encounter-setup.mts';

const [mode, directory] = process.argv.slice(2);
assert((mode === 'write' || mode === 'verify') && directory, 'Expected write|verify and a QA directory.');
fs.mkdirSync(directory, {recursive: true});

for (const branch of branches.filter(id => id.startsWith('zerg-') || id.startsWith('protoss-'))) {
  const {w: world} = prepare({branch, seed: 17, points: 12, kit: true, alt: false, difficulty: 'normal'});
  const file = path.join(directory, branch + '.json');
  const paid = () => ({
    counts: world.expedition.build?.counts,
    nodes: world.expedition.build?.milestones.map(step => step.claimed),
    wallet: {...world.wallet}
  });
  const members = () => world.allies().filter(unit => !unit.temporary && !unit.summonKind)
    .map(unit => ({id: unit.id, born: unit.bornAt, hp: unit.hp, cap: unit.maxHp, weapon: unit.weaponDamage}))
    .sort((a, b) => a.id - b.id);

  if (mode === 'write') {
    world['scheduledStage'] = world.stage;
    world['eventPlan'].length = 0;
    for (let frame = 0; frame < 7; frame++) world.step();
    const units = world.allies().filter(unit => !unit.temporary && !unit.summonKind);
    for (const unit of units.slice(0, 3)) {
      world.hit(unit, (unit.shield ?? 0) + unit.maxHp * .2, [], 1, 'zerg', .5, 1);
    }
    // Some shared barriers absorb all hits. This archive still needs a pre-existing wound.
    if (!members().some(unit => unit.hp < unit.cap)) units[0].hp = units[0].maxHp * .75;
    const witness = members();
    assert(witness.some(unit => unit.hp < unit.cap));
    const archive = writeArchive({
      profile: world.permanentProfile.exportJSON(), equipment: world.starship.account, run: world.captureRun()
    });
    fs.writeFileSync(file, JSON.stringify({archive, witness, paid: paid()}));
  } else {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    world.restoreRun(readArchive(saved.archive).bundle.run!);
    assert.deepEqual(JSON.parse(JSON.stringify(paid())), saved.paid);
    const old = saved.witness as ReturnType<typeof members>;
    const restored = members(), ids = old.map(unit => unit.id);
    assert.deepEqual(restored.map(unit => unit.id), ids);
    for (const [index, unit] of restored.entries()) {
      assert.equal(unit.born, old[index].born);
      assert.ok(Math.abs(unit.hp / unit.cap - old[index].hp / old[index].cap) < 1e-6, branch + ' injured life fraction');
    }
    world.paused = false;
    for (let frame = 0; frame < 12; frame++) world.step();
    assert.equal(world.phase, 'battle');
    assert.deepEqual(members().map(unit => unit.id), ids);
    assert.deepEqual(world.expedition.build?.milestones.map(step => step.claimed), saved.paid.nodes);
    if (branch === 'zerg-evolution' || branch === 'protoss-archaeology') {
      assert(members().some((unit, i) => unit.weapon > old[i].weapon * 1.01), branch + ' updated the existing roster');
    }
  }
  console.log(mode, branch);
}
