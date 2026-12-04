import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const paths = process.argv.slice(2);
assert.equal(paths.length, 4, 'Pass four residency-disposal JSON files: original before/after, then compact before/after.');
const runs = await Promise.all(paths.map(async path => JSON.parse(await readFile(path, 'utf8'))));
let commonState;
for (const [index, edition] of ['main', 'compact'].entries()) {
 const [baseline, updated] = runs.slice(index * 2, index * 2 + 2);
 assert.equal(baseline.edition, edition);
 assert.equal(updated.edition, edition);
 assert.notEqual(baseline.release.appBuildId, updated.release.appBuildId);
 const [a, b] = [baseline, updated].map(run => {
  assert.equal(run.summaries.some(row => row.label === 'failure'), false, edition);
  const battle = run.summaries.find(row => row.label === 'effect-disposal-battle');
  assert.ok(battle, edition);
  return battle;
 });
 assert.equal(a.fixture, b.fixture);
 assert.deepEqual(a.before, b.before);
 assert.deepEqual(a.after, b.after);
 assert.equal(b.after.tick, b.before.tick + 1200);
 assert.ok(b.after.shots > b.before.shots);
 assert.equal(b.retained, 0);
 if (edition === 'main') {
  assert.ok(a.retained > 0, 'The control must reproduce the retained mesh.');
  assert.ok(Object.values(b.events).some(count => count > 0), 'The updated game must exercise actual disposal.');
 } else {
  assert.deepEqual(b.after, commonState);
  assert.equal(baseline.release.appBuildId, runs[0].release.appBuildId);
  assert.equal(updated.release.appBuildId, runs[1].release.appBuildId);
 }
 commonState = b.after;
 console.log(JSON.stringify({edition, build: updated.release.appBuildId, events: [a.events,b.events],
  retained: [a.retained,b.retained], tick: b.after.tick, entities: b.after.entities, shots: b.after.shots, hash: b.after.hash}));
}
