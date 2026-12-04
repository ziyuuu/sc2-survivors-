import {coveredMs} from './qa-v15-dense-detail.mts';

export function installBattleBreakdown() {
 const g = window as any, view = g.qaView, world = g.qaWorld, renderer = view.renderer;
 const gl: WebGL2RenderingContext = renderer.getContext();
 const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const restore: (() => void)[] = [];
 const cpu: Record<string, number[]> = {}, gpu: Record<string, number[]> = {};
 const counts: Record<string, number[]> = {};
 type Span = {label: string; start: number; end: number};
 let spans: Span[] = [], previous: Span[] = [], start = 0, frame = 0, disjoint = 0, active = true;
 let selected: string | undefined, renderPass: string | undefined;
 const pending: {query: WebGLQuery; label: string}[] = [];
 const longest: {step: number; ms: number; cpu: Record<string, number>}[] = [];
 const ready = () => world.phase === 'battle' && world.stage === 12 && !world.paused && !g.qaReady.state.kind;
 const add = (bucket: Record<string, number[]>, key: string, value: number) => (bucket[key] ??= []).push(value);
 const passes = view.heroComposer.passes;
 const stages = [
  [view.contact, 'render', 'contact'],
  [view.contact.quad, 'render', 'contactQuad'],
  [passes[0], 'render', 'beauty'],
  [renderer.shadowMap, 'render', 'beautyShadow'],
  [view.refraction, 'render', 'refraction'],
  [passes[2], 'render', 'bloom'],
  [passes[3], 'render', 'output'],
 ] as const;
 const eligible = ['frame', 'ground', ...stages.filter(([owner]) => owner.enabled !== false).map(([, , label]) => label)]
  .filter(label => label !== 'contactQuad' || view.contact.enabled);
 function drain() {
  if (!ext) return;
  if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
   disjoint++;
   for (const {query} of pending.splice(0)) gl.deleteQuery(query);
  }
  while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
   const {query, label} = pending.shift()!;
   add(gpu, label, gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
   gl.deleteQuery(query);
  }
 }
 function wrap(owner: any, key: string, label: string) {
  const original = owner[key];
  if (typeof original !== 'function') throw Error('Missing stage ' + label);
  owner[key] = function (...args: unknown[]) {
   if (!ready()) return original.apply(this, args);
   if (label === 'frame') {
    selected = undefined;
    if (++frame % 3 === 0 && ext && !view.dynamicResolution) {
     drain();
     selected = eligible[(frame / 3 - 1) % eligible.length];
    }
   }
   if (label === 'beautyShadow' && renderPass !== 'beauty') return original.apply(this, args);
   const priorPass = renderPass;
   if (label === 'beauty' || label === 'beautyShadow') renderPass = label;
   let query: WebGLQuery | null = null;
   if (ext && selected === label && pending.length < 8) {
    selected = undefined;
    query = gl.createQuery();
    if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
   }
   const before = performance.now();
   try {return original.apply(this, args);}
   finally {
    renderPass = priorPass;
    spans.push({label, start: before, end: performance.now()});
    if (ext && query) {
     gl.endQuery(ext.TIME_ELAPSED_EXT);
     pending.push({query, label});
    }
    if (label === 'frame' && frame % 3 === 0) {
     const draws = view.displayedFrame;
     add(counts, 'draws', draws.calls);
     add(counts, 'triangles', draws.triangles);
     add(counts, 'refractionSurfaces', view.refraction.active);
     add(counts, 'visualSerial', world.visualSerial);
    }
   }
  };
  restore.push(() => {owner[key] = original;});
 }
 wrap(world, 'step', 'fixedStep');
 wrap(view, 'render', 'frame');
 wrap(view, 'renderScene', 'submission');
 for (const [owner, key, label] of stages) wrap(owner, key, label);
 const draw = renderer.renderBufferDirect;
 const geometryGroups: Record<string, {calls: number; triangles: number}> = {};
 renderer.renderBufferDirect = function (...args: any[]) {
  if (renderPass !== 'beauty' || frame % 3 !== 0) return draw.apply(this, args);
  const [, , geometry, material, object, group] = args;
  const kind = material.name.startsWith('original-ground:') ? 'ground'
   : geometry.hasAttribute('unitPose') ? 'posedUnits'
   : object.userData.visualRole === 'effect' || material.transparent ? 'effectsOrTransparent' : 'other';
  const tally = geometryGroups[kind] ??= {calls: 0, triangles: 0};
  tally.calls++;
  if (object.isMesh) {
   const first = Math.max(group?.start ?? 0, geometry.drawRange.start);
   const end = Math.min((group?.start ?? 0) + (group?.count ?? Infinity), geometry.drawRange.start + geometry.drawRange.count,
    geometry.index?.count ?? geometry.attributes.position.count);
   tally.triangles += Math.max(0, end - first) * (object.isInstancedMesh ? object.count : 1) / 3;
  }
  if (!ext || selected !== 'ground' || kind !== 'ground' || pending.length >= 8) return draw.apply(this, args);
  selected = undefined;
  const query = gl.createQuery();
  if (!query) return draw.apply(this, args);
  gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
  try {return draw.apply(this, args);}
  finally {gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push({query, label: 'ground'});}
 };
 restore.push(() => {renderer.renderBufferDirect = draw;});
 function interval(now: number) {
  if (!active) return;
  if (start && ready()) {
   const all = previous.concat(spans);
   const labels = ['fixedStep', 'frame', 'submission', ...stages.map(([, , label]) => label)];
   const times: Record<string, number> = {};
   for (const label of labels) {
    const value = coveredMs(all.filter(s => s.label === label), start, now);
    times[label] = value;
    add(cpu, label, value);
   }
   add(cpu, 'presentationBeforeSubmission', Math.max(0, cpu.frame.at(-1)! - cpu.submission.at(-1)!));
   add(cpu, 'outsideStepAndPresentation', Math.max(0, now - start - coveredMs(all.filter(s => s.label === 'fixedStep' || s.label === 'frame'), start, now)));
   add(cpu, 'raf', now - start);
   if (longest.length < 6 || now - start > longest.at(-1)!.ms) {
    longest.push({step: world.tick, ms: now - start, cpu: times});
    longest.sort((a, b) => b.ms - a.ms);
    longest.splice(6);
   }
  }
  start = ready() ? now : 0;
  previous = spans; spans = [];
  requestAnimationFrame(interval);
 }
 requestAnimationFrame(interval);
 const summarize = (bucket: Record<string, number[]>) => Object.fromEntries(Object.entries(bucket).map(([label, values]) => {
  values.sort((a, b) => a - b);
  const q = (p: number) => values[Math.ceil(values.length * p) - 1] ?? null;
  return [label, {n: values.length, p50: q(.5), p95: q(.95), p99: q(.99), max: q(1)}];
 }));
 g.qaFinishBattleBreakdown = () => {
  active = false;
  restore.reverse().forEach(undo => undo());
  if (ext) drain();
  for (const {query} of pending.splice(0)) gl.deleteQuery(query);
  return {cpu: summarize(cpu), gpu: summarize(gpu), counts: summarize(counts), geometryGroups, longest, disjoint,
   timer: !ext ? 'unavailable' : view.dynamicResolution ? 'adaptive' : 'async-one-per-sampled-frame'};
 };
}
