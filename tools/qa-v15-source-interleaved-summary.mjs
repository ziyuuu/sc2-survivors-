import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const reports = await Promise.all(process.argv.slice(2).map(async file => JSON.parse(await readFile(file, 'utf8'))));
assert(reports.length > 0);
const sum = values => values.reduce((total, value) => total + value, 0);
function distribution(values) {
  const rows = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!rows.length) return {n: 0};
  const q = p => Number(rows[Math.ceil(rows.length * p) - 1].toFixed(3));
  return {n: rows.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1)};
}

const summaries = reports.map((report, i) => {
  const {mode, stage, variant, rows, witnesses, contextLost} = report;
  assert(!contextLost);
  if (mode === 'witness') return {file: process.argv[i + 2], mode, stage, variant,
    witnesses: witnesses.map(({row, ...rest}) => ({tick: row.tick, draws: row.draws, triangles: row.triangles,
      batchDraws: sum(row.batches.map(batch => batch.draws)), ...rest}))};
  const measured = rows.filter(row => row.sample);
  const batches = measured.flatMap(row => row.batches);
  const buffersPerBatch = variant === 'A' ? 5 : 1;
  for (const batch of batches) {
    const transferred = batch.capacity * batch.matrix.allocate + batch.prepared * batch.matrix.update;
    assert.equal(batch.fields.allocate, buffersPerBatch * batch.matrix.allocate, `${batch.key} field allocation calls`);
    assert.equal(batch.fields.update, buffersPerBatch * batch.matrix.update, `${batch.key} field update calls`);
    assert.equal(batch.fields.bytes, transferred * 52, `${batch.key} field bytes`);
    assert.equal(batch.matrix.bytes, transferred * 64, `${batch.key} matrix bytes`);
  }
  const traffic = kind => ({allocate: sum(batches.map(batch => batch[kind].allocate)),
    update: sum(batches.map(batch => batch[kind].update)), bytes: sum(batches.map(batch => batch[kind].bytes))});
  const allIntervals = rows.map(row => row.intervalMs);
  const sampled = row => row.sample;
  const passDraws = pass => sum(batches.map(batch => batch.passes[pass] ?? 0));
  return {file: process.argv[i + 2], mode, stage, variant, ticks: [rows[0].tick, rows.at(-1).tick],
    observedFrames: rows.length, diagnosticFrames: measured.length, withRealSourceDraw: measured.filter(row => row.batches.some(batch => batch.draws > 0)).length,
    diagnosticPassDraws: {color: passDraws('color'), refraction: passDraws('refraction')},
    validatedBatchFrames: batches.length, diagnosticPreparedButNoDraw: batches.filter(batch => !batch.draws).length,
    diagnosticPreparedBatches: distribution(measured.map(row => row.batches.length)),
    diagnosticDraws: distribution(measured.map(row => sum(row.batches.map(batch => batch.draws)))),
    diagnosticInstances: distribution(measured.map(row => sum(row.batches.map(batch => batch.instances)))),
    diagnosticFieldCalls: distribution(measured.map(row => sum(row.batches.map(batch => batch.fields.allocate + batch.fields.update)))),
    diagnosticFieldBytes: distribution(measured.map(row => sum(row.batches.map(batch => batch.fields.bytes)))),
    fields: traffic('fields'), matrix: traffic('matrix'),
    display: distribution(allIntervals), above50: allIntervals.filter(ms => ms > 50).length,
    above100: allIntervals.filter(ms => ms > 100).length, simulationSteps: distribution(rows.map(row => row.steps)),
    matrixOrFieldHookFrames: rows.filter(sampled).length, viewMs: distribution(rows.map(row => row.viewMs)),
    debtMs: distribution(rows.map(row => row.debtMs)), droppedSeconds: rows.at(-1).droppedSeconds - rows[0].droppedSeconds};
});

if (reports.length === 2 && reports.every(report => report.mode === 'witness')) {
  const [a, b] = reports;
  assert.equal(a.stage, b.stage);
  assert.notEqual(a.variant, b.variant);
  const output = witness => {
    const {row, ...rest} = witness;
    const batches = row.batches.map(({key, layer, prepared, draws, instances, triangles, passes}) => ({key, layer, prepared, draws, instances, triangles, passes}));
    return {tick: row.tick, draws: row.draws, triangles: row.triangles, batches, ...rest};
  };
  assert(a.witnesses.some(({row}) => row.batches.some(batch => batch.draws > 0)), 'Pixel witness never exercised source particles');
  for (const [i, row] of a.witnesses.entries()) assert.deepEqual(output(row), output(b.witnesses[i]), `Exact frame mismatch at tick ${row.row.tick}`);
  assert.equal(a.witnesses.length, b.witnesses.length);
  console.log(JSON.stringify({exactOutputWitness: true, frames: a.witnesses.length}));
}

console.log(JSON.stringify(summaries, null, 2));
