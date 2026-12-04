import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {campaignTerrain,MAP_THEMES,type CampaignTheme} from '../src/data/campaign-map';
import type {MapDefinition} from '../src/data/map-definition';
import {readArchive} from '../src/persistence/archive';
import {buildMovementGraph} from '../src/simulation/movement/map-terrain';
import {World} from '../src/simulation/world';

const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] as const;
function directedReference({walkWidth: width,walkHeight: height,cellSize}: Pick<MapDefinition,'walkWidth'|'walkHeight'|'cellSize'>,valid: Uint8Array,heights: Float64Array) {
 const edges = new Uint8Array(valid.length), components = new Int32Array(valid.length);
 for (let i = 0; i < valid.length; i++) {
  if (!valid[i]) continue;
  const x = i % width, y = Math.floor(i / width);
  for (const [k, [dx, dy]] of directions.entries()) {
   const nx = x + dx, ny = y + dy, j = ny * width + nx;
   if (nx < 0 || ny < 0 || nx >= width || ny >= height || !valid[j]) continue;
   if (Math.abs(heights[i] - heights[j]) > Math.hypot(dx, dy) * cellSize * 1.15 + .035) continue;
   if (dx && dy && (!valid[y * width + nx] || !valid[ny * width + x])) continue;
   edges[i] |= 1 << k;
  }
 }
 let component = 0;
 const queue = new Int32Array(valid.length);
 for (let i = 0; i < valid.length; i++) {
  if (!valid[i] || components[i]) continue;
  components[i] = ++component;
  queue[0] = i;
  for (let head = 0, tail = 1; head < tail; head++) {
   const cell = queue[head], mask = edges[cell];
   for (const [k, [dx, dy]] of directions.entries()) {
    const j = cell + dy * width + dx;
    if ((mask & (1 << k)) && !components[j]) {
     components[j] = component;
     queue[tail++] = j;
    }
   }
  }
 }
 return {edges,components};
}

// Exhaust the occupancy masks of small grids, including one-cell corridors and
// rectangular corners. Cover slopes at, above and below the traversal cutoff.
let boundaryCases = 0;
for (const [walkWidth, walkHeight] of [[3,3], [1,5], [5,1], [2,3], [3,2]]) {
 for (const cellSize of [.5, 1, 1.7]) {
  const size = walkWidth * walkHeight;
  const grid = {walkWidth, walkHeight, cellSize};
  const cardinal = cellSize * 1.15 + .035;
  const diagonal = Math.hypot(1, 1) * cellSize * 1.15 + .035;
  const heights = [
   new Float64Array(size),
   Float64Array.from({length: size}, (_, i) => (i % 3) * cardinal),
   Float64Array.from({length: size}, (_, i) => Math.floor(i / 3) * (cardinal + 1e-8)),
   Float64Array.from({length: size}, (_, i) => ((i * 3 + 1) % 5) * (diagonal - 1e-8)),
   Float64Array.from({length: size}, (_, i) => (i % 2) * diagonal),
  ];
  for (let mask = 0; mask < 2 ** size; mask++) {
   const valid = Uint8Array.from({length: size}, (_, i) => (mask >> i) & 1);
   for (const field of heights) {
    assert.deepEqual(buildMovementGraph(grid, valid, field), directedReference(grid, valid, field));
    boundaryCases++;
   }
  }
 }
}
console.log(JSON.stringify({boundaryCases}));

let cases = 0;
for (const theme of Object.keys(MAP_THEMES) as CampaignTheme[]) {
 const terrain = campaignTerrain({version: 3, seed: 17, theme}) as any;
 for (const stage of [1, 12, 18]) {
  terrain.setStage(stage);
  for (const radius of [0, .3, .6, .9, 1.65]) {
   const args = [terrain.definition,terrain.valid(radius),terrain.centerHeights()] as const;
   const expected = directedReference(...args), actual = terrain.graph(radius);
   assert.deepEqual(actual,expected,`${theme} stage ${stage} radius ${radius}`);
   assert.equal(actual,terrain.graph(radius));
   assert.deepEqual(buildMovementGraph(...args),expected);
   cases++;
  }
 }
}
console.log(JSON.stringify({cases,expected:'original directed edges and ordered components',walkRasters:Object.keys(MAP_THEMES).length}));

for (const fixture of process.argv.slice(2)) {
 const bundle = readArchive(await fs.readFile(fixture,'utf8')).bundle, snapshot = bundle.run!;
 function restore() {
  const world = new World({race:'zerg',seed:snapshot.config.seed,difficulty:snapshot.state.difficulty,
   terrain:campaignTerrain(snapshot.config.campaignMap!),equipmentAccount:structuredClone(bundle.equipment)});
  world.starship.enabled = true;
  world.permanentProfile.importJSON(bundle.profile);
  world.restoreRun(snapshot);
  world.paused = false;
  return world;
 }
 const before = restore(), after = restore(), terrain = before.terrain as any;
 terrain.graph = function(radius: number) {
  let graph = this.graphs.get(radius);
  if (!graph) {
   graph = directedReference(this.definition,this.valid(radius),this.centerHeights());
   this.graphs.set(radius,graph);
  }
  return graph;
 };
 const checkpoints = [];
 for (let i = 1; i <= 480; i++) {
  before.step();
  after.step();
  if (i % 60 && after.tick !== 2399) continue;
  assert.deepEqual(after.captureRun(),before.captureRun());
  assert.deepEqual(after.visualEvents,before.visualEvents);
  assert.deepEqual(after.heroAttackEvents,before.heroAttackEvents);
  checkpoints.push(after.tick);
 }
 console.log(JSON.stringify({start:snapshot.state.tick,checkpoints,shots:after.stats.shots,visualSerial:after.visualSerial}));
}
