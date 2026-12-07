import assert from 'node:assert/strict';
import {transformSync} from 'esbuild';

export const focusRadius = 0.30000000000000004;
export const focusGridHash = '717eb12fdf9acf525fbcf5d1a15c1a5eb835e392f89ab93d8b2115a44d953376';

/** Compile the checked patch's exact old and new functions in one pass. */
export function compileGraphPair(patch) {
 const lines = patch.replaceAll('\r\n', '\n').split('\n');
 const hunks = lines.filter(line => line.startsWith('@@ '));
 assert.equal(hunks.length, 1);
 const body = lines.slice(lines.indexOf(hunks[0]) + 1);
 const get = (marker, name) => {
  const source = body.filter(line => line.startsWith(marker)).map(line => line.slice(1)).join('\n');
  assert.equal((source.match(/export function buildMovementGraph\(/g) ?? []).length, 1);
  return source.replace('export function buildMovementGraph(', `function ${name}(`);
 };
 const reference = get('-', 'reference'), candidate = get('+', 'candidate');
 assert.ok(reference.includes('UNDIRECTED_NEIGHBOURS') && candidate.includes('mask &= mask - 1'));
 return transformSync(`
const NEIGHBOURS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const UNDIRECTED_NEIGHBOURS=[[0,1],[2,3],[4,7],[5,6]];
${reference}
${candidate}
export const graphPair={reference,candidate};`, {loader: 'ts', format: 'cjs', target: 'es2022', minify: true}).code;
}

/** Self-contained Playwright page callback. Runs only after primary recording and normal pause. */
export async function samplePausedGraph({code, radius, mapHash, expectedGridHash, groups = 7}) {
 const check = (condition, message) => { if (!condition) throw Error(message); };
 const {qaWorld: world, qaReady: ready} = window;
 const paused = () => world.paused && world.stage === 12 && world.phase === 'battle' && !ready.state.kind;
 check(paused() && Number.isInteger(groups) && groups >= 5 && groups <= 9, 'Expected the normally paused stage-12 battle');
 const tick = world.tick, {terrain} = world, d = terrain.definition, graphCount = terrain.graphs.size;
 check(d.source.sha256 === mapHash && d.walkWidth === 320 && d.walkHeight === 320 && terrain.stage === 12,
  'Unexpected stage-12 terrain identity or dimensions');
 const module = {exports: {}};
 new Function('module', 'exports', code)(module, module.exports);
 const {reference, candidate} = module.exports.graphPair;
 const start = performance.now(), valid = terrain.valid(radius), heights = terrain.centerHeights();
 const prepareMs = performance.now() - start;
 check(valid instanceof Uint8Array && heights instanceof Float64Array && valid.length === 102400 && heights.length === valid.length,
  'Unexpected grid or center height storage');
 const bytes = array => new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
 const unchangedGrid = bytes(valid).slice(), unchangedHeights = bytes(heights).slice();
 function same(a, b, label) {
  check(a.length === b.length, label + ' length');
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) throw Error(label + ' differs at byte ' + i);
 }
 const hash = async array => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(array))),
  value => value.toString(16).padStart(2, '0')).join('');
 const gridHash = await hash(valid), heightHash = await hash(heights);
 check(gridHash === expectedGridHash && valid.reduce((a, b) => a + b, 0) === 26252, 'Stage-12 grid did not match the recorded first cold input');
 check(paused() && world.tick === tick, 'Battle advanced during graph preparation');
 const expected = reference(d, valid, heights);
 const verify = graph => {
  same(bytes(graph.edges), bytes(expected.edges), 'edge bits');
  same(bytes(graph.components), bytes(expected.components), 'component IDs');
 };
 for (let i = 0; i < 2; i++) { verify(reference(d, valid, heights)); verify(candidate(d, valid, heights)); }

 const order = [['a', 'b', 'aa'], ['b', 'aa', 'a'], ['aa', 'a', 'b']];
 const samples = [];
 for (let group = 0; group < groups; group++) {
  const labels = order[group % order.length], row = {group, order: labels};
  for (const label of labels) {
   const build = label === 'b' ? candidate : reference;
   const begin = performance.now();
   const graph = build(d, valid, heights);
   row[label] = performance.now() - begin;
   verify(graph);
  }
  samples.push(row);
 }
 same(bytes(valid), unchangedGrid, 'grid input');
 same(bytes(heights), unchangedHeights, 'height input');
 const outputs = {edges: await hash(expected.edges), components: await hash(expected.components)};
 check(paused() && world.tick === tick && world.terrain === terrain && terrain.graphs.size === graphCount,
  'Battle or its connected graph cache changed during the comparison');
 const percentile = (values, p) => values.slice().sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
 const gains = samples.map(row => (row.a + row.aa) / 2 - row.b);
 const repeat = samples.map(row => Math.abs(row.a - row.aa));
 const comparedBytes = expected.edges.byteLength + expected.components.byteLength;
 return {tick, firstUseTick: 2399, radius, dimensions: [d.walkWidth, d.walkHeight], mapHash, gridHash, heightHash, prepareMs,
  groups, samples, comparedBytesPerGraph: comparedBytes, checkedGraphs: groups * 3 + 4, graphCacheEntries: graphCount,
  referenceP50Ms: percentile(samples.flatMap(row => [row.a, row.aa]), .5), candidateP50Ms: percentile(samples.map(row => row.b), .5),
  pairedGainP50Ms: percentile(gains, .5), repeatP50Ms: percentile(repeat, .5), repeatP95Ms: percentile(repeat, .95),
  fasterGroups: gains.filter(value => value > 0).length, outputs};
}
