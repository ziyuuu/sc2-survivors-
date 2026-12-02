/** Compare keyed encounter journals produced by qa-six-balance.mts. Separate files with a comma. */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const [beforeFiles, afterFiles, portFile] = process.argv.slice(2);
assert(beforeFiles && afterFiles, 'Expected before journal(s), after journal(s), and optionally a port verification journal.');
function read(files) {
 const records = new Map();
 for (const filename of files.split(',')) {
  for (const line of fs.readFileSync(filename, 'utf8').trim().split('\n').filter(Boolean)) {
   const row = JSON.parse(line);
   assert(!records.has(row.key), 'Duplicate encounter ' + row.key);
   assert(Number.isFinite(row.dps) && row.dps >= 0 && row.survived >= 0 && row.survived <= row.size, row.key);
   records.set(row.key, row);
  }
 }
 return records;
}
const before = read(beforeFiles), after = read(afterFiles);
function previous(row) {
 const old = before.get(row.key);
 assert(old, 'No matching reference for ' + row.key);
 assert.deepEqual(old.nodes, row.nodes, 'Changed card choices ' + row.key);
 assert.equal(old.size, row.size, 'Changed opening roster ' + row.key);
 return old;
}
for (const row of after.values()) previous(row);
if (portFile) {
 const port = read(portFile);
 for (const [key, row] of port) {
  const expected = after.get(key);
  assert(expected, 'Untested main encounter ' + key);
  const {revision: _portRevision, ...actual} = row;
  const {revision: _mainRevision, ...reference} = expected;
  assert.deepEqual(actual, reference, 'Edition mismatch ' + key);
 }
 console.log('Identical cross-edition results:', port.size);
}
function median(numbers) {
 const sorted = [...numbers].sort((a,b) => a-b);
 const mid = Math.floor(sorted.length/2);
 return (sorted[mid] + sorted[Math.floor((sorted.length-1)/2)])/2;
}
const original = [17,113,509,1601];
const groups = new Map();
for (const row of after.values()) {
 const [branch, seed, points, difficulty, alt, graduate, ...tail] = row.key.split('/');
 const field = tail.at(-1);
 let group;
 if (tail.length === 2) group = tail[0];
 else if (field === 'early') group = 'funded-' + points;
 else if (field === 'endurance' || field === 'native-flanks') group = field;
 else if (field === 'chain' && difficulty !== 'normal') group = difficulty + (graduate === '1' ? '-graduated' : '-entry');
 else group = (original.includes(Number(seed)) ? 'primary' : alt === '1' ? 'holdout-alt' : 'holdout-primary') + '-' + field;
 const key = branch + '/' + group;
 if (!groups.has(key)) groups.set(key, []);
 groups.get(key).push(row);
}
for (const [key, rows] of [...groups].sort(([a],[b]) => a.localeCompare(b))) {
 const stages = [rows.map(previous), rows].map(group => ({
  dps: Math.round(median(group.map(r => r.dps))),
  wins: group.filter(r => r.won).length,
  originalPct: Math.round(median(group.map(r => 100*r.survived/r.size))),
  seconds: Number(median(group.map(r => r.seconds)).toFixed(1))
 }));
 console.log(key, 'n=' + rows.length, JSON.stringify(stages));
}
