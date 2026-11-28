import assert from 'node:assert/strict';
import {closeSync, existsSync, fstatSync, openSync, readFileSync, readSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const docDir = 'docs/project';
const read = file => readFileSync(path.join(root, file), 'utf8');
const readDoc = file => read(path.join(docDir, file)).replaceAll('\r\n', '\n');
const contract = JSON.parse(readDoc('protoss-unity-contract-20261127.json'));
const draft = readDoc('PROTOSS_UNITY_45_DRAFT_20261127.md');
const art = readDoc('PROTOSS_UNITY_BATTLE_VFX_20261127.md');
const spec = readDoc('PROTOSS_UNITY_IMPLEMENTATION_SPEC_20261127.md');
const get = id => contract.cards.find(card => card.id === 'UNI-' + id).params;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b);
const unique = values => assert.equal(new Set(values).size, values.length);
const gradeCounts = {W:9, G:9, B:9, P:6, N:9, O:3};

function verifyCards() {
  const draftRows = [...draft.matchAll(/^\| ([WGBPNO]\d{2}) ([^|]+?) \| (原案|补案) \| ([^|]+) \| [^|]+ \|$/gm)];
  const artRows = [...art.matchAll(/^\| ([WGBPNO]\d{2}) ([^|]+?) · ([^|]+?) \| ([^|]+?) \| ([^|]+?) \| ([^|]+?) \|$/gm)];
  assert.equal(contract.branch, 'protoss-unity');
  assert.equal(contract.cards.length, 45);
  assert.equal(draftRows.length, 45);
  assert.equal(artRows.length, 45);
  assert.equal(contract.cards.filter(c => c.origin === '原案').length, 27);
  unique(contract.cards.map(c => c.handler));
  unique(contract.cards.map(c => c.visual));
  unique(contract.cards.flatMap(c => [c.accept.positive, c.accept.negative]));
  const known = new Map(contract.cards.map(c => [c.id, c]));
  assert.equal(known.size, 45);
  for (const [grade, count] of Object.entries(gradeCounts)) {
    const ids = Array.from({length:count}, (_, i) => 'UNI-' + grade + String(i + 1).padStart(2, '0'));
    assert.deepEqual(contract.cards.filter(c => c.id.startsWith('UNI-' + grade)).map(c => c.id), ids);
  }
  const slotTable = [...draft.matchAll(/^\| [0123] \| [^|]+ \| ([\d.]+)% \| ([\d.]+)% \| ([\d.]+)% \|$/gm)].map(m => m.slice(1).map(Number));
  assert.deepEqual(slotTable, [get('G03').firstPct, get('G03').secondPct, get('G03').thirdPct, [0,0,0]]);
  const songDetail = draft.split('**四首乐曲。**')[1].split('\n\n')[0];
  const eventUse = new Set();
  for (const [i, card] of contract.cards.entries()) {
    const [,id,name,origin,original] = draftRows[i];
    const [,artId,artName,motif,...shots] = artRows[i];
    assert.deepEqual([card.id,card.name,card.origin], ['UNI-' + id,name,origin]);
    assert.deepEqual([artId,artName,motif], [id,name,card.visual]);
    assert.ok(shots.every(s => s.trim().length >= 12), id + ' 分镜');
    assert.ok(card.accept.positive.length >= 12 && card.accept.negative.length >= 12, id + ' 验收');
    assert.ok(Object.hasOwn(contract.audio, card.audio), id + ' 音路');
    for (const route of Object.values(card.audioByPhase ?? {})) assert.ok(Object.hasOwn(contract.audio, route), id + ' 分段音路');
    if (card.requires) assert.ok(known.has(card.requires) && card.requires !== card.id, id + ' 前置');
    for (const event of card.events) {
      assert.ok(contract.proposedEvents[event], id + ' 未定义事件 ' + event);
      eventUse.add(event);
    }
    const text = original + (id === 'O02' ? songDetail : '');
    const triples = [...text.matchAll(/(\d+(?:\.\d+)?)[／/](\d+(?:\.\d+)?)[／/](\d+(?:\.\d+)?)/g)].map(m => m.slice(1).map(Number));
    if (id === 'G03') triples.push(...slotTable.slice(1, 3));
    const axes = Object.values(card.params).filter(Array.isArray);
    assert.ok(axes.length > 0, id + ' 三档');
    for (const axis of axes) {
      assert.equal(axis.length, 3, id);
      assert.ok(triples.some(triple => triple.every((n, i) => n === axis[i])), id + ' 与原稿不符 ' + axis.join('/'));
    }
    assert.ok(Object.values(card.params).flat().every(x => Number.isFinite(x) && x >= 0), id + ' 参数');
  }
  assert.deepEqual([...eventUse].sort(), Object.keys(contract.proposedEvents).sort());
  assert.deepEqual(contract.progress.orangeMaturityS, [0,120,240]);
  return artRows.length;
}

function verifyBindings() {
  const symbols = new Set();
  const sourceFiles = new Set();
  for (const point of Object.values(contract.sourceAnchors)) {
    const source = read(point.file);
    sourceFiles.add(point.file);
    for (const symbol of point.symbols ?? []) {
      const [name, member] = symbol.split('.');
      const declaration = new RegExp('\\b(?:class|function|const|interface|type|enum)\\s+' + name + '\\b');
      const boundary = declaration.exec(source);
      assert.ok(boundary, point.file + ' / ' + name);
      if (member) {
        const next = source.slice(boundary.index).split(/\n(?:export\s+)?(?:abstract\s+)?class\s+/)[0];
        const method = new RegExp('^\\s*(?:(?:private|public|protected|static|override|async|readonly)\\s+)*' + member + '\\s*\\(', 'm');
        assert.ok(method.test(next), point.file + ' / ' + symbol);
      }
      symbols.add(point.file + '#' + symbol);
    }
    for (const token of point.tokens ?? []) assert.ok(source.includes(token), point.file + ' / ' + token);
  }
  for (const [event, e] of Object.entries(contract.proposedEvents)) {
    assert.ok(e.anchors.length && e.when, event);
    for (const where of e.anchors) assert.ok(contract.sourceAnchors[where], event + ' 缺接入点 ' + where);
  }
  const schema = Number(read(contract.sourceAnchors.save.file).match(/RUN_SCHEMA\s*=\s*(\d+)/)[1]);
  assert.ok(schema >= contract.simulationSchema.observed, '源码存档版本早于交接基线');
  assert.deepEqual(contract.simulationSchema.read, [26,27,28,29,30,31]);
  assert.ok(read(contract.sourceAnchors.mark.file).includes("'protoss-unity'"));
  for (const doc of [draft, spec, art]) {
    for (const match of doc.matchAll(/\[[^\]\n]+\]\(([^()\n]+)\)/g)) {
      if (/^https?:/.test(match[1])) continue;
      const target = match[1].split('#')[0];
      if (target) assert.ok(existsSync(path.resolve(root, docDir, target)), '失效文件链接 ' + target);
    }
  }
  return {sourceFiles:sourceFiles.size, declarations:symbols.size, eventContracts:Object.keys(contract.proposedEvents).length, schema};
}

function readGlb(file) {
  const fd = openSync(path.join(root, file), 'r');
  try {
    const h = Buffer.alloc(20);
    assert.equal(readSync(fd, h, 0, 20, 0), 20, file);
    assert.equal(h.toString('ascii', 0, 4), 'glTF', file);
    assert.equal(h.readUInt32LE(4), 2, file);
    assert.equal(h.readUInt32LE(8), fstatSync(fd).size, file);
    assert.equal(h.toString('ascii', 16, 20), 'JSON', file);
    const json = Buffer.alloc(h.readUInt32LE(12));
    assert.equal(readSync(fd, json, 0, json.length, 20), json.length, file);
    return JSON.parse(json.toString('utf8'));
  } finally {
    closeSync(fd);
  }
}

function verifyAssets() {
  const families = Object.values(contract.defaults.familyAura).flat();
  unique(families);
  const races = read('src/data/races.ts').match(/protoss:\[([^\]]+\.\.\.PROTOSS_SIX)/)[1];
  const six = read('src/data/protoss-six.ts').match(/PROTOSS_SIX=\[([^\]]+)\]/)[1];
  const familyIds = [...(races + six).matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.deepEqual([...families].sort(), familyIds.sort());
  const heroTable = read('src/data/heroes.ts');
  const modelKeys = new Set(families);
  for (const [hero, skill] of Object.entries(contract.heroCopies)) {
    const line = heroTable.split('\n').find(line => line.trimStart().startsWith(hero + ":define('protoss'"));
    assert.ok(line && line.includes("'" + skill + "'"), hero + ' / ' + skill);
    modelKeys.add(line.match(/model:'([^']+)'/)[1]);
  }
  const eliteIds = [...read('src/data/protoss-elites.ts').matchAll(/^\s*"(\w+\.\d+)":\s*\{/gm)].map(m => m[1]);
  const assignments = [...read('src/data/elites.ts').matchAll(/^\s*"([^"]+)":\["([^"]+)","([^"]+)"/gm)];
  for (const id of eliteIds) {
    const match = assignments.find(m => m[1] === id);
    assert.ok(match && families.includes(match[2]), id + ' 精英资产');
    modelKeys.add(match[3]);
  }
  assert.ok(eliteIds.length >= 30);
  for (const key of modelKeys) {
    const candidates = ['animated','optimized'].map(folder => path.join('public/assets',folder,'model.' + key + '.glb'));
    const file = candidates.find(candidate => existsSync(path.join(root,candidate)));
    assert.ok(file, '缺模型 ' + key);
    const glb = readGlb(file);
    assert.ok(glb.meshes?.length && glb.animations?.length, key + ' 模型/动画');
    if (key === 'colossus') {
      const mounts = glb.nodes.map(n => n.name);
      for (const expected of ['Ref_Weapon 02','Ref_Weapon 03']) assert.ok(mounts.includes(expected), expected);
    }
  }
  const routes = JSON.parse(read('src/data/combat-fx-routes.json'));
  const sweep = routes.find(r => r.key === 'colossus');
  assert.ok(sweep.models.beam.includes('ColossusAttackBeam') && sweep.models.impact.includes('ColossusAttackBeamImpact'));
  const audio = JSON.parse(read('src/data/combat-audio.json')).banks;
  const raw = read('src/assets/combat-audio.ts');
  const list = JSON.parse(raw.slice(raw.indexOf('[{'), raw.lastIndexOf(']') + 1));
  const files = new Map(list.map(x => [x.id, x.url]));
  const banks = new Set(Object.values(contract.audio).flatMap(a => a.banks));
  const samples = new Set();
  for (const id of banks) {
    assert.ok(audio[id]?.samples.length, id);
    for (const sample of audio[id].samples) {
      const file = files.get('audio.' + sample.asset);
      assert.ok(file && existsSync(path.join(root, 'public', file)), id + ' ' + sample.asset);
      samples.add(file);
    }
  }
  return {families:families.length, eliteIdentities:eliteIds.length, heroCopies:Object.keys(contract.heroCopies).length, distinctModels:modelKeys.size, banks:banks.size, samples:samples.size};
}

function verifyExamples() {
  const blue = get('B01'), spirit = get('N01');
  const afterBlue = 100 * (1 - blue.reducePct[0] / 100);
  const erased = afterBlue * spirit.erasePct[0] / 100;
  const residue = afterBlue - erased;
  const pool = residue * blue.sharePct[0] / 100;
  const real = pool / (1 + blue.bloodEchoWeight), echo = pool - real;
  assert.deepEqual([100-afterBlue,erased,residue-pool,real,echo], [20,8,36,12,24]);
  close(residue - pool + echo - 1, 59);
  const own = get('W01').sharePct[0] / 100;
  assert.deepEqual([80*(1-own),80*own/2,80*own/2], [60,10,10]);
  const guard = get('P04'), hero = guard.heroSharePct[1];
  close(hero * (1-guard.heroDiscountPct[1]/100), 24);
  const g = get('G03');
  for (let rank = 0; rank < 3; rank++) {
    assert.ok(g.firstPct[rank] > g.secondPct[rank] && g.secondPct[rank] > g.thirdPct[rank]);
  }
  assert.equal(get('N05').bloodSlotCap, 3);
  assert.equal(spirit.slotsPerSquad, 1);
  assert.equal(get('O01').armyCap, 1);
  assert.deepEqual(get('W05').radiusCutPct, [12,20,28]);
  assert.ok(spec.includes('无生命/盾、碰撞或受击目标资格') && spec.includes('独自入场也立即生效'));
  assert.equal(Number((100*(1-(1-g.thirdPct[1]/100)**5)).toFixed(2)), 7.28);
  const giant = get('O03'), army = 4 + 3 + 1;
  close(giant.baseWidth + army * giant.widthPerBody, 3.96);
  close(1000 * giant.powerSeconds[1], 850);
  close(get('G04').roundPct[1]*(1+get('N04').mainBenefitPct[1]/100), 75);
  close(1+army*get('N03').perVoicePct[1]/100, 1.48);
}

const cards = verifyCards();
const bindings = verifyBindings();
const assets = verifyAssets();
verifyExamples();
console.log(JSON.stringify({cards, rankCases:cards*3, authoredCombatChecks:cards*2, ...bindings, ...assets}));
