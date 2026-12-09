import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import type {Profiler} from 'node:inspector';
import {Session} from 'node:inspector/promises';

const [mode = '--profile'] = process.argv.slice(2);
assert.ok(['--profile', '--detail', '--movement', '--time', '--verify', '--compare'].includes(mode), 'Use --profile, --detail, --movement, --time, --verify or --compare (Node only).');
const candidateMode = mode === '--verify' || mode === '--compare';
const unhook = candidateMode && (await import('./fixtures/v15-target-eligibility-20261207.mjs')).installTargetExperiment();
const {archiveHash, startTick, archiveOf, digest, heavyArchive, restoreDenseArchive} = await import('./qa-v15-dense-fixture.mts');
if (unhook) unhook();
type Variant = 'control' | 'candidate' | 'verify';
const experiment = (globalThis as typeof globalThis & {qaDenseTargetExperiment?: {select: (variant: Variant) => void; checked: () => number}}).qaDenseTargetExperiment;
const endTick = startTick + 28 * 60;

function profileRows(profile: Profiler.Profile) {
 const nodes = new Map(profile.nodes.map(node => [node.id, node]));
 const parent = new Map<number, number>();
 for (const node of nodes.values()) for (const child of node.children ?? []) parent.set(child, node.id);
 const self = new Map<string, number>(), byCaller = new Map<string, number>();
 const label = (id: number) => {
  const frame = nodes.get(id)?.callFrame;
  return frame ? (frame.functionName || '(anonymous)') + (frame.url ? '@' + frame.url.split('/').at(-1) + ':' + (frame.lineNumber + 1) : '') : '';
 };
 for (const id of profile.samples ?? []) {
  const name = label(id), caller = parent.get(id);
  const chain = caller === undefined ? name : `${name} ← ${label(caller)}`;
  self.set(name, (self.get(name) ?? 0) + 1);
  byCaller.set(chain, (byCaller.get(chain) ?? 0) + 1);
 }
 const top = (rows: Map<string, number>) => [...rows].sort((left, right) => right[1] - left[1]).slice(0, 24);
 return {samples: profile.samples?.length, self: top(self), byCaller: top(byCaller)};
}

type StepSample = {tick: number; ms: number; entities: number; visits: number; contacts: number; parts?: Record<string, number>};
const quantile = (values: number[], p: number) => values.length ? values.slice().sort((a, b) => a - b)[Math.ceil(values.length * p) - 1] : null;

async function measure(raw: string, mode: string, compareTrace = false) {
 const world = restoreDenseArchive(raw), rows: StepSample[] = [];
 const trace = compareTrace ? createHash('sha256') : undefined;
 let serial = world.visualSerial, events = 0;
 const checkpoints: [number, string][] = [];
 let parts: Record<string, number> = {};
 const calls: Record<string, number> = {};
 const timedMethods = mode === '--detail' || mode === '--movement';
 function watch(owner: any, name: string, label = name) {
  const original = owner?.[name];
  if (typeof original !== 'function') return;
  owner[name] = function (...args: unknown[]) {
   const start = performance.now();
   calls[label] = (calls[label] ?? 0) + 1;
   try { return original.apply(this, args); }
   finally { parts[label] = (parts[label] ?? 0) + (performance.now() - start); }
  };
 }
 if (mode === '--detail') {
  for (const name of ['findTarget', 'updateUnitNative', 'rebuildCombatIndex']) watch(world, name);
  for (const name of ['routeGoal', 'graph', 'path', 'walkLine', 'canStep']) watch(world.terrain, name);
  watch((world as any).contacts, 'resolve');
 }
 if (mode === '--movement') {
  for (const name of ['refreshStats', 'moveGoal', 'squadCombatTarget', 'findTarget', 'walkUnit', 'avoidStationaryBodies', 'separation'])
   watch(world, name);
  watch((world as any).formation, 'plan', 'formation.plan');
  watch((world as any).destinationFormation, 'plan', 'destinationFormation.plan');
 }
 const profiler = mode === '--profile' ? new Session() : undefined;
 if (profiler) {
  profiler.connect();
  await profiler.post('Profiler.enable');
  await profiler.post('Profiler.setSamplingInterval', {interval: 350});
  await profiler.post('Profiler.start');
 }
 try {
  const startedCpu = process.threadCpuUsage();
  while (world.tick < endTick && world.phase === 'battle' && !world.requiresPlayerDecision) {
   const previous = world.tick;
   if (timedMethods) parts = {};
   const start = performance.now();
   world.step();
   const ms = performance.now() - start;
   if (world.tick === previous) break;
   rows.push({tick: world.tick, ms, entities: world.entities.size, visits: world.distancePairs, contacts: world.collisionContacts,
    ...(timedMethods && {parts})});
   if (trace) {
    const emitted = world.visualEvents.filter(event => event.serial > serial);
    events += emitted.length;
    serial = world.visualSerial;
    trace.update(JSON.stringify([world.tick, world.rngState,
     [...world.entities.values()].map(unit => [unit.id, unit.attackTarget, unit.pendingTarget]), emitted]));
    if (world.tick % 60 === 0 || world.tick === 2339 || world.tick === 2399 || world.tick === endTick)
     checkpoints.push([world.tick, digest(archiveOf(world))]);
   }
  }
  const finishedCpu = process.threadCpuUsage(startedCpu);
  const cpu = profiler && profileRows((await profiler.post('Profiler.stop')).profile);
  const times = rows.map(row => row.ms), longest = rows.slice().sort((a, b) => b.ms - a.ms).slice(0, 9);
  const total = times.reduce((sum, ms) => sum + ms, 0);
  const totals: Record<string, number> = {};
  for (const {parts} of rows) for (const [name, ms] of Object.entries(parts ?? {})) totals[name] = (totals[name] ?? 0) + ms;
  return {mode, startTick, targetEndTick: endTick, lastTick: world.tick, phase: world.phase, steps: rows.length, archive: archiveHash,
   state: digest(archiveOf(world)), map: world.terrain?.definition?.id, total,
   threadCpuMs: (finishedCpu.user + finishedCpu.system) / 1000, p50: quantile(times, .5), p95: quantile(times, .95),
   p99: quantile(times, .99), focus: rows.filter(row => [2017, 2338, 2339, 2340, 2399].includes(row.tick)),
   longest, ...(timedMethods && {calls, totals}), cpu,
   ...(trace && {trace: {hash: trace.digest('hex'), events, rng: world.rngState, checkpoints}})};
 } finally { profiler?.disconnect(); }
}

const raw = heavyArchive();
if (!candidateMode) console.log(JSON.stringify(await measure(raw, mode)));
else {
 assert.ok(experiment);
 const sample = async (variant: Variant, verify = false) => {
  experiment.select(variant);
  const result = await measure(raw, '--time', verify);
  assert.equal(result.lastTick, endTick);
  return result;
 };
 if (mode === '--verify') {
  const control = await sample('control', true), candidate = await sample('verify', true);
  assert.equal(candidate.state, control.state);
  assert.deepEqual(candidate.trace, control.trace);
  console.log(JSON.stringify({archive: archiveHash, state: control.state, trace: control.trace?.hash, steps: control.steps,
   checkpoints: control.trace?.checkpoints.length, events: control.trace?.events, rng: control.trace?.rng,
   checkedTargets: experiment.checked()}));
 } else {
  await sample('control');
  await sample('candidate');
  const order = [['control', 'candidate', 'control'], ['candidate', 'control', 'control'], ['control', 'control', 'candidate']];
  const pairs = [];
  for (let round = 0; round < 5; round++) {
   const rows = [];
   for (const variant of order[round % order.length] as Variant[]) {
    const result = await sample(variant);
    rows.push({variant, ...result});
   }
   const controls = rows.filter(result => result.variant === 'control');
   const candidate = rows.find(result => result.variant === 'candidate')!;
   assert.ok(rows.every(result => result.state === candidate.state));
   const summary = rows.map(({variant, total, threadCpuMs, p50, p95, p99, longest, state}) => ({variant, total, threadCpuMs, p50, p95, p99, max: longest[0].ms, state}));
   const comparison = (metric: 'total' | 'threadCpuMs') => {
    const control = (controls[0][metric] + controls[1][metric]) / 2, gain = control - candidate[metric];
    return {gain, percent: gain / control * 100, repeat: Math.abs(controls[0][metric] - controls[1][metric])};
   };
   const pair = {round: round + 1, summary, wall: comparison('total'), threadCpu: comparison('threadCpuMs')};
   pairs.push(pair);
   console.log(JSON.stringify(pair));
  }
  for (const metric of ['wall', 'threadCpu'] as const) console.log(JSON.stringify({metric, pairs: pairs.length,
   faster: pairs.filter(pair => pair[metric].gain > 0).length, gainP50Ms: quantile(pairs.map(pair => pair[metric].gain), .5),
   gainP50Percent: quantile(pairs.map(pair => pair[metric].percent), .5), repeatP50Ms: quantile(pairs.map(pair => pair[metric].repeat), .5),
   repeatP95Ms: quantile(pairs.map(pair => pair[metric].repeat), .95)}));
 }
}
