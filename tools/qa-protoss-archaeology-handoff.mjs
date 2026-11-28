import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = name => readFileSync(path.join(root, name), 'utf8');
const json = name => JSON.parse(read(name));
const contract = json('docs/project/protoss-archaeology-contract-20261128.json');
const spec = read('docs/project/PROTOSS_ARCHAEOLOGY_IMPLEMENTATION_SPEC_20261128.md');
const draft = read('docs/project/PROTOSS_ARCHAEOLOGY_45_DRAFT_20261128.md');
const draftRows = [...draft.matchAll(/^\| ([WGBPNO]\d{2}) ([^|]+?) \| (原案(?: · 兵种建议)?|补案) \|/gm)];
assert.equal(draftRows.length, 45);
assert.equal(draftRows.filter(m => m[3].startsWith('原案')).length, 19);
const keys = new Set(contract.cards.map(c => c.id));
assert.equal(keys.size, 45);
assert.equal(contract.cards.length, 45);
const card = id => contract.cards.find(v => v.id === 'ARC-' + id);
for (const [i, c] of contract.cards.entries()) {
  assert.equal(c.id, 'ARC-' + draftRows[i][1]);
  assert.equal(c.name, draftRows[i][2]);
  assert.ok(contract.events[c.event], c.id);
  const row = spec.split('\n').find(x => x.startsWith('| ' + c.id + ' ' + c.name + ' |'));
  assert.ok(row && row.includes(c.fx) && row.includes(c.yes) && row.includes(c.no), c.id);
  let ranks = 0;
  for (const [key,value] of Object.entries(c.params)) {
    const values = Array.isArray(value) ? value : [value];
    assert.ok(values.every(x => Number.isFinite(x) && x >= 0), c.id + key);
    if (Array.isArray(value) && key !== 'shots') {assert.equal(values.length,3); ranks++;}
    assert.ok(row.includes(key + '=' + values.join('/')), c.id + key);
  }
  assert.ok(ranks, c.id + ' 三档');
}
const symbols = new Set();
for (const [key, entry] of Object.entries(contract.anchors)) {
  const source = read(entry.file);
  for (const name of entry.symbols) {
    const parts = name.split('.');
    if (parts.length > 1) assert.match(source, new RegExp('\\bclass\\s+' + parts[0] + '\\b'));
    const needle = parts.at(-1);
    const matcher = parts.length > 1
      ? new RegExp('(?:^|\\n)\\s*(?:private\\s+|public\\s+|async\\s+|static\\s+)*' + needle + '\\s*\\(')
      : new RegExp('\\b(?:function|const|class|interface|type|let)\\s+' + needle + '\\b');
    assert.ok(matcher.test(source), key + ' ' + entry.file + ' ' + name);
    symbols.add(entry.file + '#' + name);
  }
}
for (const event of Object.values(contract.events)) {
  for (const anchor of event.anchors) assert.ok(contract.anchors[anchor],anchor);
}
const families = read('src/data/expedition-buildings.ts');
assert.equal(contract.forms.length,7);
assert.equal(new Set(contract.forms.map(f => f.family)).size,7);
for (const f of contract.forms) {
  assert.ok(keys.has(f.card) && !['dark_templar','high_templar'].includes(f.family));
  const line = families.match(new RegExp(f.building + ":\\{race:'protoss',name:'[^']+',families:\\[([^\\]]+)\\]"));
  assert.ok(line && line[1].includes("'" + f.family + "'"), f.family);
  assert.equal(f.body.length,7);
  assert.ok(f.weapon.length && f.crown.length && f.visual.length);
}
assert.equal(contract.forms.filter(x => x.body[6]).length,1);
for (const g of contract.glyphs) {
  assert.ok(g.cards.every(k => keys.has(k)) && g.strokes.includes('M') && g.strokes.includes('L'));
  const coordinates = g.strokes.match(/\d+/g).map(Number);
  assert.ok(coordinates.every(n => n >= 0 && n <= 16) && coordinates.length % 2 === 0,g.key);
}
assert.equal(new Set(contract.glyphs.map(g=>g.key)).size,11);
assert.equal(new Set(contract.glyphs.map(g=>g.strokes)).size,11);
assert.deepEqual(contract.formation.capacity.map((c,i)=>+(c*contract.formation.perMember[i]).toFixed(2)),[5,5.4,5.85,6.4,7]);
for (const [i, seats] of contract.formation.beamSlots.entries()) {
  assert.equal(seats.length,contract.formation.capacity[i]); assert.equal(seats.reduce((a,b)=>a+b,0),5);
}
assert.equal(card('P05').name,'蚀甲长铭');
assert.equal(card('B01').params.shredPct[0],60);
assert.equal(card('N01').params.shredPct[0],75);
assert.equal(card('N01').params.innerFactor[0]*card('B01').params.truePerTick[0],120);
assert.match(read('src/simulation/persistence/run-snapshot.ts'), /RUN_SCHEMA\s*=\s*(31|32)\b/);
const sources = json('tools/protoss-archon-dependencies.json');
for (const asset of sources) {
  const name = path.join(root,asset.installFile);
  assert.ok(existsSync(name),asset.installFile);
  const buffer=readFileSync(name);
  assert.equal(buffer.length,asset.bytes);
  assert.equal(createHash('sha256').update(buffer).digest('hex'),asset.sha256);
}
console.log(JSON.stringify({cards:45,tiers:135,examples:90,forms:7,glyphs:11,events:Object.keys(contract.events).length,paths:new Set(Object.values(contract.anchors).map(a=>a.file)).size,declarations:symbols.size,archonInputs:sources.length}));
