import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const [root = 'reports/local/nine-branches-1130', parityRoot] = process.argv.slice(2);
const seeds = [7, 271, 89241];
const branches = {
  armed: '武装支援',
  doomsday: '末日兵器',
  bio: '生化协同',
  'zerg-swarm': '虫群增殖',
  'zerg-evolution': '基因进化',
  'zerg-plague': '瘟疫侵蚀',
  'protoss-psionic': '灵能掌控',
  'protoss-unity': '意念合一',
  'protoss-archaeology': '辉煌神灵',
};

function read(directory, branch, seed, tag) {
  const file = [branch, seed, tag].join('_') + '.json';
  return JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
}

function cases(branch, tag) {
  return seeds.map(seed => {
    const row = read(root, branch, seed, tag);
    assert.equal(row.b, branch);
    assert.equal(row.seed, seed);
    if (tag === 'campaign' || tag === 'final') {
      assert.equal(row.field, tag);
      assert.ok(row.capped ? row.phase === 'battle' : ['won', 'lost'].includes(row.phase));
      assert.equal(row.won, row.phase === 'won');
      if (tag === 'final') assert.ok(row.locked && row.orange);
      if (row.won) {
        assert.equal(row.stage, 18);
        assert.equal(row.bossKilled, true);
      }
    } else {
      assert.equal(row.field + row.points, tag);
      const budgets = {0: [0, 0], 3: [190, 20], 12: [1235, 320]};
      assert.deepEqual([row.minerals, row.gas], budgets[row.points]);
      assert.ok(row.seconds > 0 && row.seconds <= 120.02);
      if (!row.wiped) assert.equal(row.seconds, 120);
      for (const key of ['dps', 'tailDps', 'hpTimePct']) {
        assert.ok(Number.isFinite(row[key]) && row[key] >= 0, tag + ' ' + key);
      }
    }
    return row;
  });
}

function middle(values) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

function median(rows, key) {
  return middle(rows.map(row => row[key]));
}

function range(rows, key) {
  const values = rows.map(row => row[key]);
  return [Math.min(...values), Math.max(...values)];
}

function pairedGain(rows, baseline) {
  const ratios = rows.map((row, i) => row.dps / baseline[i].dps);
  return Math.round(100 * (middle(ratios) - 1));
}

const result = {};
for (const [branch, name] of Object.entries(branches)) {
  const reference = branch.startsWith('zerg-') ? 'zerg-swarm'
    : branch.startsWith('protoss-') ? 'protoss-psionic' : 'armed';
  const singleBase = cases(reference, 'single0');
  const crowdBase = cases(reference, 'crowd0');
  const opening = cases(branch, 'single3');
  const single = cases(branch, 'single12');
  const ground = cases(branch, 'crowd12');
  const air = cases(branch, 'air12');
  const pressure = cases(branch, 'pressure12');
  const natural = cases(branch, 'campaign');
  const late = cases(branch, 'final');
  if (parityRoot) {
    assert.deepEqual(pressure[0], read(parityRoot, branch, seeds[0], 'pressure12'), branch + ' paired edition');
  }

  result[branch] = {
    name,
    opening: median(opening, 'dps'),
    single: median(single, 'dps'),
    ground: median(ground, 'dps'),
    air: median(air, 'dps'),
    singleRange: range(single, 'dps'),
    groundRange: range(ground, 'dps'),
    singleGain: pairedGain(single, singleBase),
    groundGain: pairedGain(ground, crowdBase),
    groundTail: median(ground, 'tailDps'),
    pressureTail: median(pressure, 'tailDps'),
    survival: pressure.filter(row => !row.wiped).length,
    survivalSeconds: median(pressure, 'seconds'),
    defenseIntegral: median(pressure, 'hpTimePct'),
    naturalStages: natural.map(row => row.stage),
    naturalLocks: natural.filter(row => row.locked).length,
    naturalWins: natural.filter(row => row.won).length,
    naturalCapped: natural.filter(row => row.capped).length,
    lateStages: late.map(row => row.stage),
    lateWins: late.filter(row => row.won).length,
    lateCapped: late.filter(row => row.capped).length,
    lateBosses: late.filter(row => row.bossKilled).length,
    lateSeconds: median(late, 'seconds'),
    ultimates: single.map(row => row.orange),
  };
}
console.log(JSON.stringify(result, null, 2));
