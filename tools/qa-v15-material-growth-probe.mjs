/** Observe real growTable calls and the new texture's first upload callback after resume. */
export function installMaterialGrowthObserver({tick, followTicks = 1200, timeoutMs = 75000, expectGrowth = true,
 verifyFirstStep = false, captureUploads = false}) {
 const {qaWorld: world, qaView: view, qaReady: ready} = window;
 if (world.tick !== tick || !world.paused || world.phase !== 'battle' || world.stage !== 12 || ready.state.kind)
  throw Error('Expected the fixed frame, paused with restored production bindings');
 const owners = new Map();
 for (const [model, batch] of view.gpu) for (const [index, surface] of batch.materialSurfaces.entries())
  owners.set(surface, {model, index});
 const surface = owners.keys().next().value;
 const prototype = surface && Object.getPrototypeOf(surface);
 const originalGrow = prototype?.growTable;
 if (!surface || (typeof originalGrow === 'function') !== expectGrowth || [...owners.keys()].some(item =>
  item.growTable !== originalGrow || item.texture.image.data !== item.data ||
  item.texture.image.width !== (expectGrowth ? item.columns : item.capacity)))
  throw Error('Material table implementation or original sampler binding differs from the selected build');
 const originalRender = view.render;
 const renderDescriptor = Object.getOwnPropertyDescriptor(view, 'render');
 const originalStep = world.step, stepDescriptor = Object.getOwnPropertyDescriptor(world, 'step');
 const frames = [], events = [], pending = new Map();
 const initial = inventory();
 const uploadsAtStart = captureUploads ? uploadCounters() : null;
 const startTime = world.time;
 let frame = null, pendingStop = null, stopReason = null, resolve, endTime = startTime, firstStep = null;
 const result = new Promise(done => { resolve = done; });
 const timeout = setTimeout(() => stop('wall deadline'), timeoutMs);
 const round = value => Math.round(value * 1000) / 1000;

 function inventory() {
  const widths = {};
  let bytes = 0;
  for (const batch of view.gpu.values()) for (const item of batch.materialSurfaces) {
   const {width, data} = item.texture.image;
   widths[width] = (widths[width] ?? 0) + 1;
   bytes += data.byteLength;
  }
  return {widths, bytes};
 }
 function uploadCounters() {
  try {
   const counters = window.__SC2_REPORT__?.()?.materialUploads;
   if (!counters) return null;
   const {bytes, calls, full, partial} = counters;
   return [bytes, calls, full, partial].every(value => Number.isFinite(value) && value >= 0)
    ? {bytes, calls, full, partial} : null;
  } catch { return null; }
 }
 function modelOwner(item) {
  if (!owners.has(item)) {
   for (const [model, batch] of view.gpu) {
    const index = batch.materialSurfaces.indexOf(item);
    if (index >= 0) { owners.set(item, {model, index}); break; }
   }
  }
  return owners.get(item) ?? {model: null, index: null};
 }
 function stop(reason) {
  if (stopReason) return;
  stopReason = reason;
  clearTimeout(timeout);
  if (expectGrowth) prototype.growTable = originalGrow;
  restoreStep();
  if (renderDescriptor) Object.defineProperty(view, 'render', renderDescriptor);
  else delete view.render;
  for (const [texture, record] of pending) if (texture.onUpdate === record.wrapper) texture.onUpdate = record.original;
  pending.clear();
  const uploadsAtEnd = captureUploads ? uploadCounters() : null;
  const materialUploads = {start: uploadsAtStart, end: uploadsAtEnd, delta: uploadsAtStart && uploadsAtEnd && {
   bytes: uploadsAtEnd.bytes - uploadsAtStart.bytes, calls: uploadsAtEnd.calls - uploadsAtStart.calls,
   full: uploadsAtEnd.full - uploadsAtStart.full, partial: uploadsAtEnd.partial - uploadsAtStart.partial}};
  resolve({reason, fromTick: tick, toTick: frames.at(-1)?.tick ?? tick, stopTick: world.tick, simulatedSeconds: round(endTime - startTime),
   frameCount: frames.length, frames, events, initial, final: inventory(), firstStep, materialUploads});
 }

 function traceGrowth(index) {
  const old = this.texture, began = performance.now();
  const value = originalGrow.call(this, index);
  const texture = this.texture;
  if (old === texture || old.image.width === texture.image.width) return value;
  const previous = pending.get(old);
  if (previous) {
   previous.event.superseded = {tick: world.tick, frame: frame?.id ?? null, by: texture.id};
   if (old.onUpdate === previous.wrapper) old.onUpdate = previous.original;
   pending.delete(old);
  }
  const event = {...modelOwner(this), tick: world.tick, frame: frame?.id ?? null, column: index,
   oldTextureId: old.id, newTextureId: texture.id, fromWidth: old.image.width, toWidth: texture.image.width,
   rows: texture.image.height, storageBytes: texture.image.data.byteLength, growCpuMs: round(performance.now() - began),
   madeAtMs: round(performance.now()), upload: null, superseded: null};
  events.push(event);
  const original = texture.onUpdate;
  const wrapper = function (...args) {
   texture.onUpdate = original;
   pending.delete(texture);
   event.upload = {tick: world.tick, frame: frame?.id ?? null, atMs: round(performance.now())};
   return original?.apply(this, args);
  };
  pending.set(texture, {event, original, wrapper});
  texture.onUpdate = wrapper;
  return value;
 }
 function restoreStep() {
  if (world.step !== traceFirstStep) return;
  if (stepDescriptor) Object.defineProperty(world, 'step', stepDescriptor);
  else delete world.step;
 }
 function traceFirstStep(...args) {
  restoreStep();
  const beforeTick = this.tick, paused = this.paused;
  const value = originalStep.apply(this, args);
  firstStep = {beforeTick, afterTick: this.tick, stage: this.stage, paused};
  return value;
 }
 if (expectGrowth) prototype.growTable = traceGrowth;
 if (verifyFirstStep) world.step = traceFirstStep;
 view.render = function (elapsed, ...args) {
  if (!frames.length && world.paused) return originalRender.call(this, elapsed, ...args);
  const previous = frames.at(-1);
  const intoFrameMs = round(elapsed * 1000);
  if (previous) previous.afterFrameMs = intoFrameMs;
  if (pendingStop) {
   stop(pendingStop);
   return originalRender.call(this, elapsed, ...args);
  }
  frame = {id: frames.length, tick: world.tick, intoFrameMs, afterFrameMs: null,
   assetsPending: !!view.assetsPending, readiness: ready.state.kind ?? null,
   backgroundBusy: !!view.backgroundBusy};
  frames.push(frame);
  endTime = world.time;
  try { return originalRender.call(this, elapsed, ...args); }
  finally {
   frame = null;
   if (world.phase !== 'battle' || world.stage !== 12) pendingStop = 'left stage';
   else if (world.paused) pendingStop = 'paused during observation';
   else if (world.tick >= tick + followTicks) pendingStop = 'fixed-step span complete';
  }
 };
 window.qaMaterialGrowth = {result, stop};
}
