import {AdaptiveGpuTimer} from '../src/render/settings/adaptive-quality';
import {observeBattleFrames} from './qa-battle-frame-probe.mjs';

type Span = {start: number; end: number; label: string};

// A call may enclose other observed calls, or cross an rAF boundary.
export function coveredMs(spans: Span[], start: number, stop: number) {
 let last = start, total = 0;
 for (const span of spans.slice().sort((a, b) => a.start - b.start)) {
  const end = Math.min(span.end, stop), from = Math.max(span.start, last);
  if (end > from) {total += end - from; last = end;}
 }
 return total;
}

function distribution(samples: number[]) {
 const sorted = samples.slice().sort((a, b) => a - b);
 const q = (p: number) => sorted[Math.ceil(p * sorted.length) - 1] ?? null;
 return {n: sorted.length, p50: q(.50), p95: q(.95), p99: q(.99), max: q(1)};
}

export function installDenseDiagnostics() {
 const g = window as any, view = g.qaView, world = g.qaWorld;
 const cpu: Record<string, number[]> = {raf: [], fixedStep: [], viewRender: [], threeRender: [], outsideObserved: []};
 const gpu: number[] = [];
 let active = true, frame = 0, disjoint = 0;
 observeBattleFrames.call(view, (start: number, end: number, previous: Span[], current: Span[]) => {
  if (!active || world.stage !== 12) return;
  const spans = [...previous, ...current].filter(s => s.end > start && s.start < end);
  const ms = end - start;
  cpu.raf.push(ms);
  cpu.fixedStep.push(coveredMs(spans.filter(s => s.label === 'fixedStep'), start, end));
  cpu.viewRender.push(coveredMs(spans.filter(s => s.label === 'view.render'), start, end));
  cpu.threeRender.push(coveredMs(spans.filter(s => s.label === 'three.render'), start, end));
  cpu.outsideObserved.push(Math.max(0, ms - coveredMs(spans, start, end)));
 });
 const timer = new AdaptiveGpuTimer(view.renderer.getContext());
 const mode = view.dynamicResolution ? 'game-adaptive-timer' : timer.supported ? 'sampled' : 'extension-unavailable';
 const render = view.render;
 if (mode === 'sampled') view.render = function (...args: unknown[]) {
  if (!active || view.dynamicResolution || world.phase !== 'battle' || world.paused || g.qaReady.state.kind || ++frame % 8 !== 0) {
   return render.apply(this, args);
  }
  timer.begin(ms => {if (ms > 0 && Number.isFinite(ms)) gpu.push(ms);}, () => {disjoint++;});
  try {return render.apply(this, args);} finally {timer.end();}
 };
 g.qaFinishDenseDiagnostics = () => {
  active = false;
  view.render = render;
  timer.clear();
  const stats = g.qaBattleFrames().stages[12];
  const slowest = (stats?.longest ?? []).map((s: any) => ({ms: s.ms, step: s.step, entities: s.entities,
   fixedMs: coveredMs(s.spans.filter((x: Span) => x.label === 'fixedStep'), s.start, s.stop),
   viewMs: coveredMs(s.spans.filter((x: Span) => x.label === 'view.render'), s.start, s.stop),
   outsideMs: Math.max(0, s.ms - coveredMs(s.spans, s.start, s.stop))}));
  return {perIntervalMs: Object.fromEntries(Object.entries(cpu).map(([key, values]) => [key, distribution(values)])),
   gpuDrawMs: distribution(gpu), gpuTimer: mode, disjoint, slowest};
 };
}

export function installContactDiagnostics() {
 const g = window as any, view = g.qaView, world = g.qaWorld;
 const contact = view.contact, renderer = view.renderer;
 const samples: Record<string, number[]> = {wall: [], outsideSubpasses: [], prepare: [], depthFor: [], depthRequests: [], hiddenOrEmpty: [], visibleNonempty: []};
 const restores: (() => void)[] = [];
 let frame = 0;
 let scope: {nested: Span[]; depthRequests: number; hiddenOrEmpty: number} | undefined;
 function observe(owner: any, name: string, label: string, onCall?: (node: any) => void) {
  const original = owner[name];
  if (typeof original !== 'function') throw Error('Missing contact probe method: ' + label);
  owner[name] = function (...args: any[]) {
   const current = scope;
   if (!current) return original.apply(this, args);
   onCall?.(args[0]);
   const start = performance.now();
   try {return original.apply(this, args);}
   finally {current.nested.push({label, start, end: performance.now()});}
  };
  restores.push(() => {owner[name] = original;});
 }
 observe(contact, 'prepare', 'prepare');
 observe(contact.registry, 'depthFor', 'depthFor', node => {
  scope!.depthRequests++;
  let hidden = node.isInstancedMesh && node.count === 0;
  for (let current = node; current && !hidden; current = current.parent) hidden = !current.visible;
  if (hidden) scope!.hiddenOrEmpty++;
 });
 observe(renderer, 'clear', 'clear');
 observe(renderer, 'render', 'draw');
 observe(contact.quad, 'render', 'quad');
 const original = contact.render;
 contact.render = function (...args: any[]) {
  if (!contact.enabled || world.stage !== 12 || world.phase !== 'battle' || world.paused || g.qaReady.state.kind || ++frame % 8) {
   return original.apply(this, args);
  }
  const current = scope = {nested: [], depthRequests: 0, hiddenOrEmpty: 0};
  const start = performance.now();
  try {return original.apply(this, args);}
  finally {
   const stop = performance.now();
   scope = undefined;
   const excluded = current.nested.filter(span => span.label !== 'depthFor');
   samples.wall.push(stop - start);
   samples.outsideSubpasses.push(Math.max(0, stop - start - coveredMs(excluded, start, stop)));
   for (const key of ['prepare', 'depthFor']) samples[key].push(coveredMs(current.nested.filter(span => span.label === key), start, stop));
   samples.depthRequests.push(current.depthRequests);
   samples.hiddenOrEmpty.push(current.hiddenOrEmpty);
   samples.visibleNonempty.push(current.depthRequests - current.hiddenOrEmpty);
  }
 };
 g.qaFinishContactDiagnostics = () => {
  contact.render = original;
  for (const undo of restores.reverse()) undo();
  return {enabled: contact.enabled, frames: frame, samples: Object.fromEntries(Object.entries(samples).map(([key, values]) => [key, distribution(values)]))};
 };
}
