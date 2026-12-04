import {buildMovementGraph} from '../src/simulation/movement/map-terrain';

/** Only a new radius builds a graph. Time that event and its containing rAF interval. */
export function installRouteGraphCheck(useCandidate: boolean) {
 const g = window as any, world = g.qaWorld, terrain = world.terrain;
 const original = terrain.graph, originalStep = world.step;
 const discardedAtStart = g.qaDriver.discardedBacklogSeconds;
 const builds: {radius: number; tick: number; at: number; ms: number; stepMs: number | null; intervalMs: number | null;
  debtMs: number | null; shots: number; entities: number; visualSerial: number}[] = [];
 let active = true, previous = 0, matched = 0;
 terrain.graph = function (radius: number) {
  const hit = this.graphs.get(radius);
  if (hit) return hit;
  const at = performance.now();
  let graph;
  if (useCandidate) {
   graph = buildMovementGraph(this.definition, this.valid(radius), this.centerHeights());
   this.graphs.set(radius, graph);
  } else graph = original.call(this, radius);
  const ms = performance.now() - at;
  builds.push({radius, tick: world.tick, at, ms, stepMs: null, intervalMs: null, debtMs: null,
   shots: world.stats.shots, entities: world.entities.size, visualSerial: world.visualSerial});
  return graph;
 };
 world.step = function () {
  const count = builds.length, start = performance.now();
  try {return originalStep.call(this);}
  finally {
   if (builds.length > count) {
    const ms = performance.now() - start;
    for (let i = count; i < builds.length; i++) builds[i].stepMs = ms;
   }
  }
 };
 function frame(now: number) {
  if (!active) return;
  while (matched < builds.length && builds[matched].at < now) {
   const row = builds[matched++];
   if (previous && row.at >= previous) {
    row.intervalMs = now - previous;
    row.debtMs = g.qaDriver.accumulator * 1000;
   }
  }
  previous = now;
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
 g.qaFinishRouteGraphCheck = () => {
  active = false;
  terrain.graph = original;
  world.step = originalStep;
  return {builds, stage: world.stage, tick: world.tick, entities: world.entities.size, visualSerial: world.visualSerial,
   discardedDuringWindow: g.qaDriver.discardedBacklogSeconds - discardedAtStart};
 };
}
