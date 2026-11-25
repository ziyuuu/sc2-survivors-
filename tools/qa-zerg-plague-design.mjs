// Check the design handoff against its R2 card table, local source and asset inputs.
// The arithmetic below uses fixed examples. It does not run the proposed game branch.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const json = path => JSON.parse(read(path));
const design = json('docs/project/zerg-plague-design-20261124.json');
const review = read('docs/project/ZERG_PLAGUE_45_REVIEW_20261124.md');
const specPath = 'docs/project/ZERG_PLAGUE_IMPLEMENTATION_SPEC_20261124.md';
const spec = read(specPath);
const cards = new Map(design.cards.map(card => [card.id.slice(design.idPrefix.length), card]));
const params = id => cards.get(id).params;
const slots = design.presentation.onCommit;
const groups = {W: 9, G: 9, B: 9, P: 6, N: 9, O: 3};
const ids = Object.entries(groups).flatMap(([group, count]) =>
  Array.from({length: count}, (_, i) => group + String(i + 1).padStart(2, '0')));
assert.deepEqual(design.cards.map(card => card.id), ids.map(id => design.idPrefix + id));
const reviewRows = [...review.matchAll(/^\| ([WGBPNO]\d{2}) ([^|]+?) \| (.+)$/gm)];
assert.deepEqual(reviewRows.map(row => [row[1], row[2]]), ids.map(id => [id, cards.get(id).name]));

// Every tier-dependent numeric parameter must also occur in that card's reviewed row.
// The queen's equipment identity is recorded in the paragraph immediately below the table.
function tierTriples(text) {
  const out = [];
  for (const match of text.matchAll(/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)(%)?/g)) {
    const values = match.slice(1, 4).map(Number);
    out.push(values.map(value => match[4] ? value / 100 : value));
  }
  return out;
}
const sameNumbers = (a, b) => a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < 1e-9);
// Identify the meaning of each triple in the human-reviewed rows with multiple tier fields.
const reviewColumns = {
  W01: ['chance', 'fastArmorLoss', 'heavyAttackLoss', 'scytheHealingLoss'],
  W02: ['chance', 'fastTickA', 'heavyTickA', 'scytheTickA'],
  W03: ['chance', 'armorLoss'], W04: ['chance', 'moveLoss'], W05: ['chance', 'tickA'],
  W06: ['blastA', 'radius', 'attackLoss'], W08: ['chance', 'extension'], W09: ['chance', 'healingLoss'],
  G03: ['chance', 'targetCd'], G04: ['distinctEnemies', 'mitigation'], G09: ['chance', 'armorLoss'],
  B01: ['chance', 'targets', 'fraction'], B02: ['chance', 'radius', 'fraction'],
  B04: ['radius', 'tickA'], B05: ['chance', 'remainingFraction'], B06: ['chance', 'attackLoss'],
  B07: ['chance', 'fraction'], B09: ['moveLoss', 'fieldDuration'],
  P01: ['chance', 'targetMaxHp'], P02: ['chance', 'lossEach', 'duration'],
  P03: ['chance', 'blastA', 'radius', 'armyCd', 'armyBodies'], P06: ['shieldH', 'cd'],
  N01: ['fog', 'crown'], N02: ['chance', 'step', 'maxDepth'], N03: ['direct', 'dot'], N04: ['borrow', 'cap'],
  N05: ['shareDuration', 'linkDuration'], N06: ['nextRange', 'extraTargets'],
  N07: ['bossHealingLoss', 'duration'], N08: ['tickFraction', 'duration'], N09: ['fraction', 'targets'],
  O01: ['hp', 'attack', 'radius', 'targets', 'fraction', 'period', 'copyShare'],
  O02: ['retain', 'perEntryCap', 'runCap'],
  O03: ['batch', 'capacity', 'hpShare', 'weaponShare', 'tickA', 'armorLoss', 'period', 'spreadChance']
};
const usedFluids = new Set();
let rankFields = 0;
for (const [, id, , rowText] of reviewRows) {
  const card = cards.get(id);
  const triples = tierTriples(rowText);
  if (id === 'W02') {
    assert.deepEqual(triples.pop(), [card.params.fastDuration, card.params.heavyDuration, card.params.scytheDuration]);
  }
  const fields = Object.keys(card.params).filter(k => Array.isArray(card.params[k]) && k !== 'gearHeroRank');
  const columns = fields.length === 1 ? fields : reviewColumns[id];
  assert.deepEqual(new Set(columns), new Set(fields), id + ' tier fields');
  assert.equal(triples.length, columns.length, id + ' tier triples');
  assert.ok(card.hook, id);
  let tiered = false;
  for (const [field, value] of Object.entries(card.params)) {
    if (Array.isArray(value)) {
      assert.equal(value.length, 3, id + '.' + field);
      assert.ok(value.every(Number.isFinite), id + '.' + field);
      if (id === 'O01' && field === 'gearHeroRank') {
        assert.deepEqual(value, [1, 2, 3]);
        assert.ok(review.includes('Ⅰ／Ⅱ／Ⅲ级英雄身份'));
      } else {
        assert.ok(sameNumbers(value, triples[columns.indexOf(field)]), id + '.' + field + ' differs from R2');
      }
      rankFields++;
      tiered = true;
    } else {
      assert.ok(Number.isFinite(value) && value >= 0, id + '.' + field);
    }
  }
  assert.ok(tiered, 'No rank parameters for ' + id);
  for (const key of card.fluids) {
    assert.ok(Object.hasOwn(design.fluids, key), id + '/' + key);
    usedFluids.add(key);
  }
}
assert.equal(usedFluids.size, Object.keys(design.fluids).length);
const layers = new Set(['base', 'form', 'beat', 'carrier', 'feedback']);
for (const [key, fluid] of Object.entries(design.fluids)) {
  assert.ok(fluid.name && fluid.silhouette && layers.has(fluid.layer), key);
  assert.match(fluid.color, /^#[0-9A-F]{6}$/i);
}
const routed = new Set();
for (const [action, route] of Object.entries(slots)) {
  const id = action.slice(0, 3).toUpperCase();
  assert.ok(cards.has(id), action);
  routed.add(id);
  for (const [slot, fluid] of Object.entries(route)) {
    assert.equal(design.fluids[fluid]?.layer, slot === 'accent' ? 'carrier' : slot, action);
  }
}
for (const id of ids.filter(id => /^[PNO]/.test(id))) assert.ok(routed.has(id), id);

let declarations = 0;
for (const [path, symbols] of Object.entries(design.sourceAnchors)) {
  const source = read(path);
  for (const symbol of symbols) {
    assert.match(symbol, /^\w+$/);
    const declared = new RegExp('\\b(?:function|class|interface|type|const|let)\\s+' + symbol + '\\b');
    const method = new RegExp('^\\s*(?:(?:private|public|protected|static|async)\\s+)*' + symbol + '\\s*\\(', 'm');
    assert.ok(declared.test(source) || method.test(source), path + '#' + symbol);
    declarations++;
  }
}
const schema = read('src/simulation/persistence/run-snapshot.ts');
assert.equal(Number(schema.match(/\bRUN_SCHEMA\s*=\s*(\d+)/)[1]), design.runSchema.planned);
assert.equal(design.runSchema.planned, design.runSchema.current + 1);
assert.match(read('src/data/game.ts'), /\bstep:\s*1\s*\/\s*60\b/);
assert.equal(design.limits.fixedHz, 60);
const setBody = read('src/data/zerg-swarm.ts').match(/SWARM_PHYSICAL_WEAPONS\s*=\s*new Set\(\[([^\]]+)\]/)[1];
const physical = design.weapons.filter(w => w.physical).map(w => w.body + '/' + w.weapon);
assert.deepEqual(new Set(physical), new Set([...setBody.matchAll(/'([^']+)'/g)].map(m => m[1])));
assert.deepEqual(design.weapons.filter(w => w.body === 'hydralisk').map(w => [w.variant, w.melee, w.spine]),
  [['ranged', null, true], ['native-close-cycle', 'fast', false]]);

const fxCatalog = json('src/render/effects/source/catalog.json');
const fxKeys = new Set(Object.values(design.sourceFx).flat());
const assetIds = new Set();
function collectAssets(value) {
  if (typeof value === 'string' && value.startsWith('combat-fx.')) assetIds.add(value);
  else if (value && typeof value === 'object') Object.values(value).forEach(collectAssets);
}
for (const key of fxKeys) {
  const fx = fxCatalog[key];
  assert.equal(fx?.id, key);
  assert.ok(fx.glbId || fx.particles?.length || fx.ribbons?.length || fx.projections?.length, key);
  collectAssets(fx);
}
const assetManifest = new Map(json('deploy/runtime/combat-effects.json').records.map(entry => [entry.id, entry]));
for (const id of assetIds) {
  const entry = assetManifest.get(id);
  assert.ok(entry, 'Unregistered FX input ' + id);
  const bytes = readFileSync(new URL(entry.gitPath, root));
  assert.equal(bytes.length, entry.bytes, entry.gitPath);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.packedSha256, entry.gitPath);
}
for (const match of spec.matchAll(/\]\(([^)]+)\)/g)) {
  const file = new URL(match[1], new URL(specPath, root));
  if (file.protocol === 'file:') readFileSync(fileURLToPath(file));
}

const near = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' differs from ' + expected);
const examples = [];
function example(name, check) {
  check();
  examples.push(name);
}
example('five Hydralisks, all ranks and four attack rounds', () => {
  const expected = [[4.25, 11.02, 0.96], [5.75, 12.81, 9.34], [7.25, 13.92, 32.46]];
  for (let rank = 0; rank < 3; rank++) {
    const p = ['W03', 'W04', 'W05'].map(id => params(id).chance[rank]);
    const q = p.map(probability => 1 - (1 - probability) ** 4);
    near(5 * p.reduce((a, b) => a + b), expected[rank][0]);
    near(5 * q.reduce((a, b) => a + b), expected[rank][1], 0.0051);
    near(100 * q.reduce((a, b) => a * b) ** 5, expected[rank][2], 0.0051);
  }
});
example('five sources amplify armor and slow once', () => {
  const combined = amount => 1 - (1 - amount) ** 5;
  const amplify = params('G02').magnitude[2] * (1 + params('B03').perEntry[2] * params('B03').countCap);
  near(combined(params('W03').armorLoss[2]), 0.266096, 0.00001);
  near(combined(params('W04').moveLoss[2]), 0.340918, 0.00001);
  near(combined(params('W03').armorLoss[2] * amplify), 0.409, 0.001);
  near(Math.min(design.limits.normalCaps.move, combined(params('W04').moveLoss[2] * amplify)), 0.5);
});
example('three remaining ticks, armor, and one reopened cycle', () => {
  const raw = 100 * params('W05').tickA[2];
  near(3 * raw, 60);
  near(3 * Math.max(design.limits.ordinaryDotMinimum, raw - 5), 45);
  near(params('N02').chance[0] * params('W05').duration * raw * (1 + params('N02').step[0]), 23);
  near(1 - (1 - params('G03').chance[2]) ** 5, 0.74644746, 1e-7);
});
example('a black-gold beat inside a recurrent wound', () => {
  const a = 100;
  const base = a * params('W05').tickA[2];
  const recurrent = base * (1 + params('N02').step[0]);
  const gold = Math.min(4000 * params('P01').targetMaxHp[2], params('P01').normalCapA * a);
  const leech = params('G01').lifeSteal[2] + params('N03').dot[0];
  near(base * leech, 4);
  near(recurrent, 23);
  near(Math.max(recurrent, gold), 48);
  near(gold * leech, 9.6);
  near(Math.max(recurrent * (1 + params('G08').nextTickBonus[2]), 2000 * params('P01').targetMaxHp[2]), 32.2);
  assert.deepEqual({...slots['n02-reopened'], ...slots['p01-converted'], ...slots['n03-healed']},
    {form: 'recurrent', beat: 'black-gold', feedback: 'leech'});
});
example('a spreading recurrent poison keeps the source and changes the carrier', () => {
  const snapshot = {base: 'blight', ...slots['n02-reopened']};
  const landing = {...snapshot, ...slots['o01-spread'], ...slots['n06-relayed'], ...slots['n05-linked']};
  assert.deepEqual(landing, {base: 'blight', form: 'recurrent', carrier: 'queen-jelly', accent: 'relay', feedback: 'twin'});
  assert.deepEqual(snapshot, {base: 'blight', form: 'recurrent'});
  near(23 * params('O01').fraction[2], 13.8);
});
example('miasma, crown, trail and military equipment', () => {
  const fog = 100 * params('B04').tickA[2] * params('N01').fog[0];
  near(fog * (1 + params('B04').secondSourceShare), 54.375);
  near(fog * params('N08').tickFraction[0], 15.225);
  near(1 - (1 - 0.18) * (1 - params('G04').mitigation[2] * params('N01').crown[0]), 0.4096);
});
example('one cap per recipient in the queen share batch', () => {
  const queen = params('O01');
  near(5 * Math.min(30 * queen.copyShare[2], 1000 * queen.healCapHPerSecond), 40);
});
example('retain across a gear change, then restore its original value', () => {
  const gene = params('O02');
  const share = Math.min(10 / 100 * gene.retain[2], gene.perEntryCap[2]);
  near(share * 100, 1);
  near(share * 250, 2.5);
  near((Math.ceil(gene.runCap[2] / share) - 1) * gene.perAttributeCd, 174);
});
example('larval cohorts and first successful spread windows', () => {
  const larvae = params('O03');
  const active = Math.min(larvae.capacity[2], larvae.batch[2] * larvae.life / larvae.period[2]);
  const dot = 100 * larvae.tickA[2];
  near(active, 8);
  near(active * dot, 80);
  near(active * larvae.spreadChance[2] * larvae.spreadFraction * dot, 20);
});
console.log(JSON.stringify({
  scope: 'Design parameters, reference arithmetic and existing source/assets',
  cards: cards.size, cardRanks: cards.size * 3, matchedRankFields: rankFields,
  fluids: usedFluids.size, committedVisualActions: Object.keys(slots).length,
  sourceFiles: Object.keys(design.sourceAnchors).length, sourceDeclarations: declarations,
  physicalWeaponKeys: new Set(physical).size, originalEffects: fxKeys.size, verifiedAssetHashes: assetIds.size,
  examples: examples.length, runSchema: design.runSchema
}, null, 2));
