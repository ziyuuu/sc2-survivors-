import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {archiveOf, archiveHash, digest, heavyArchive, restoreDenseArchive, startTick} from './qa-v15-dense-fixture.mts';
import {buildMovementGraph} from '../src/simulation/movement/map-terrain';
import {buildRowTraversalGraph} from './fixtures/v15-row-traversal-graph-20261207.mts';
import type {MapDefinition} from '../src/data/map-definition';

type Graph = {edges: Uint8Array; components: Int32Array};
type Raster = Pick<MapDefinition, 'walkWidth' | 'walkHeight' | 'cellSize'>;
type Terrain = {stage: number; definition: Raster; grids: Map<number, Uint8Array>; graphs: Map<number, Graph>;
 valid(r: number): Uint8Array; graph(r: number): Graph; centerHeights(): Float64Array};
type Build = typeof buildMovementGraph;
type Cold = {tick: number; stage: number; radius: number; gridCached: boolean; graphMs: number;
 grid: Uint8Array; heights: Float64Array; graph: Graph};
const finishTick = startTick + 28 * 60;
const [mode = '--census'] = process.argv.slice(2);
assert.ok(['--census', '--compare', '--cold-first'].includes(mode));
const raw = heavyArchive();
const binary = (value: Uint8Array | Int32Array) => Buffer.from(value.buffer, value.byteOffset, value.byteLength);
function assertGraph(actual: Graph, expected: Graph) {
 assert.ok(binary(actual.edges).equals(binary(expected.edges)), 'Graph edge bits differ');
 assert.ok(binary(actual.components).equals(binary(expected.components)), 'Graph component IDs differ');
}
function replay(candidate = false, verify = false) {
 const world = restoreDenseArchive(raw), terrain = world.terrain as unknown as Terrain;
 assert.ok(terrain?.definition && terrain.grids instanceof Map && terrain.graphs instanceof Map);
 const originalGraph = terrain.graph;
 const cold: Cold[] = [], steps = new Map<number, number>(), snapshots: string[] = [];
 const trace = createHash('sha256');
 let serial = world.visualSerial, events = 0;
 terrain.graph = function (radius) {
  const cached = this.graphs.get(radius);
  if (cached) return cached;
  const gridCached = this.grids.has(radius), begin = performance.now();
  let graph: Graph;
  if (candidate) {
   graph = buildRowTraversalGraph(this.definition, this.valid(radius), this.centerHeights());
   this.graphs.set(radius, graph);
  } else graph = originalGraph.call(this, radius);
  const graphMs = performance.now() - begin;
  cold.push({tick: world.tick, stage: this.stage, radius, gridCached, graphMs, grid: this.grids.get(radius)!,
   heights: this.centerHeights(), graph});
  return graph;
 };
 try {
  while (world.tick < finishTick && world.phase === 'battle' && !world.requiresPlayerDecision) {
   const before = world.tick, begin = performance.now();
   world.step();
   steps.set(world.tick, performance.now() - begin);
   assert.equal(world.tick, before + 1);
   if (verify) {
    const emitted = world.visualEvents.filter(event => event.serial > serial);
    events += emitted.length;
    serial = world.visualSerial;
    trace.update(JSON.stringify([world.tick, world.rngState,
     [...world.entities.values()].map(unit => [unit.id, unit.attackTarget, unit.pendingTarget]), emitted]));
    if (world.tick % 60 === 0 || cold.at(-1)?.tick === world.tick || world.tick === finishTick) snapshots.push(digest(archiveOf(world)));
   }
  }
 } finally { delete (terrain as Partial<Terrain>).graph; }
 assert.equal(world.tick, finishTick);
 return {raster: terrain.definition, cold, steps, state: digest(archiveOf(world)), trace: trace.digest('hex'), snapshots, events, rng: world.rngState};
}

const control = replay(false, mode === '--compare');
const unique: Cold[] = [];
const rows = control.cold.map(({grid, heights, graph, ...record}) => {
 const bytes = binary(grid), signature = createHash('sha256').update(bytes).digest('hex');
 const identical = unique.find(entry => entry.stage === record.stage && binary(entry.grid).equals(bytes));
 if (identical) assertGraph(graph, identical.graph);
 else unique.push({grid, heights, graph, ...record});
 return {...record, cells: grid.length, validCells: grid.reduce((count, value) => count + value, 0), gridHash: signature.slice(0, 16),
  identicalTo: identical?.radius ?? null};
});
console.log(JSON.stringify({archive: archiveHash, state: control.state, from: startTick, to: finishTick,
 dimensions: [control.raster.walkWidth, control.raster.walkHeight], cold: rows.length, distinct: unique.length,
 equalRadiusPairs: rows.filter(row => row.identicalTo !== null).length, rows}));
const percentile = (values: number[], p: number) => values.slice().sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];

if (mode === '--cold-first') {
 const first = control.cold[0];
 assert.equal(first.tick, 2399);
 // Fresh V8 isolate in both lanes. Worker startup, cloning and reporting stay
 // outside timing. Both the arrays and the graph function run in the same realm.
 const workerSource = `
  const {parentPort,workerData}=require('node:worker_threads');
  const NEIGHBOURS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  const UNDIRECTED_NEIGHBOURS=[[0,1],[2,3],[4,7],[5,6]];
  const {raster,grid,heights,source}=workerData;
  const fn=eval('('+source+')');
  const begin=performance.now();
  const graph=fn(raster,grid,heights);
  const ms=performance.now()-begin;
  parentPort.postMessage({graph,ms},[graph.edges.buffer,graph.components.buffer]);`;
 const {walkWidth, walkHeight, cellSize} = control.raster;
 const timeFirst = (build: Build) => new Promise<number>((resolve, reject) => {
  const worker = new Worker(workerSource, {eval: true, execArgv: [], workerData: {
   raster: {walkWidth, walkHeight, cellSize}, grid: first.grid, heights: first.heights, source: String(build)}});
  let result: {graph: Graph; ms: number} | undefined;
  worker.once('message', value => { result = value; });
  worker.once('error', reject);
  worker.once('exit', code => {
   try {
    assert.equal(code, 0);
    assert.ok(result);
    assertGraph(result.graph, first.graph);
    resolve(result.ms);
   } catch (error) { reject(error); }
  });
 });
 const samples = [];
 for (let pair = 0; pair < 9; pair++) {
  const old = await timeFirst(buildMovementGraph);
  if (pair % 2 === 0) samples.push({old, candidate: await timeFirst(buildRowTraversalGraph), repeat: await timeFirst(buildMovementGraph)});
  else {
   const repeat = await timeFirst(buildMovementGraph);
   samples.push({old, repeat, candidate: await timeFirst(buildRowTraversalGraph)});
  }
 }
 const gains = samples.map(row => (row.old + row.repeat) / 2 - row.candidate);
 const noise = samples.map(row => Math.abs(row.old - row.repeat));
 console.log(JSON.stringify({tick: first.tick, tested: 'first call in fresh Node worker isolates', samples,
  oldP50Ms: percentile(samples.flatMap(row => [row.old, row.repeat]), .5), candidateP50Ms: percentile(samples.map(row => row.candidate), .5),
  faster: gains.filter(value => value > 0).length, pairedGainP50Ms: percentile(gains, .5), repeatP95Ms: percentile(noise, .95)}));
}

if (mode === '--compare') {
 const candidate = replay(true, true);
 assert.equal(candidate.state, control.state);
 assert.equal(candidate.trace, control.trace);
 assert.deepEqual(candidate.snapshots, control.snapshots);
 assert.deepEqual(candidate.cold.map(row => [row.tick, row.radius]), control.cold.map(row => [row.tick, row.radius]));
 for (const [index, row] of control.cold.entries()) {
  assert.ok(binary(row.grid).equals(binary(candidate.cold[index].grid)));
  assertGraph(candidate.cold[index].graph, row.graph);
 }
 let boundaries = 0;
 for (const [walkWidth, walkHeight] of [[1, 1], [1, 5], [5, 1], [2, 3], [3, 2], [3, 3]]) {
  const size = walkWidth * walkHeight;
  for (const cellSize of [.5, 1, 1.7]) {
   const grid = {walkWidth, walkHeight, cellSize};
   const flat = cellSize * 1.15 + .035, diag = Math.hypot(1, 1) * cellSize * 1.15 + .035;
   const heights = [new Float64Array(size), Float64Array.from({length: size}, (_, i) => (i % 3) * flat),
    Float64Array.from({length: size}, (_, i) => (i % 2) * (diag + 1e-8)),
    Float64Array.from({length: size}, (_, i) => (i % 4) * (diag - 1e-8)),
    Float64Array.from({length: size}, (_, i) => i % 2 ? Number.NaN : 0)];
   for (let mask = 0; mask < 2 ** size; mask++) {
    const valid = Uint8Array.from({length: size}, (_, i) => (mask >> i) & 1);
    for (const field of heights) {
     assertGraph(buildRowTraversalGraph(grid, valid, field), buildMovementGraph(grid, valid, field));
     boundaries++;
    }
   }
  }
 }

 const measure = (build: Build) => control.cold.map(row => {
  const begin = performance.now();
  const graph = build(control.raster, row.grid, row.heights);
  const ms = performance.now() - begin;
  assertGraph(graph, row.graph);
  return ms;
 });
 const pairs: {control: number[]; repeat: number[]; candidate: number[]}[] = [];
 measure(buildMovementGraph);
 measure(buildRowTraversalGraph);
 for (let pair = 0; pair < 9; pair++) {
  if (pair % 3 === 0) pairs.push({control: measure(buildMovementGraph), candidate: measure(buildRowTraversalGraph), repeat: measure(buildMovementGraph)});
  else if (pair % 3 === 1) pairs.push({candidate: measure(buildRowTraversalGraph), control: measure(buildMovementGraph), repeat: measure(buildMovementGraph)});
  else pairs.push({control: measure(buildMovementGraph), repeat: measure(buildMovementGraph), candidate: measure(buildRowTraversalGraph)});
 }
 const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
 const deltas = pairs.map(({control, repeat, candidate}) => (sum(control) + sum(repeat)) / 2 - sum(candidate));
 const repeat = pairs.map(pair => Math.abs(sum(pair.control) - sum(pair.repeat)));
 console.log(JSON.stringify({boundaries, snapshots: candidate.snapshots.length, events: candidate.events, rng: candidate.rng,
  trace: candidate.trace, deltas, repeat, pairedGainP50Ms: percentile(deltas, .5), repeatP95Ms: percentile(repeat, .95),
  rows: control.cold.map((row, index) => ({tick: row.tick, radius: row.radius, fixedA: control.steps.get(row.tick),
   fixedB: candidate.steps.get(row.tick), liveGraphA: row.graphMs, liveGraphB: candidate.cold[index].graphMs,
   sampledA: percentile(pairs.flatMap(pair => [pair.control[index], pair.repeat[index]]), .5),
   sampledB: percentile(pairs.map(pair => pair.candidate[index]), .5)}))}));
}
