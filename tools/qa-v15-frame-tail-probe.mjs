/** Passive measurements of the application's own rAF, fixed steps and displayed scene. */
export function installFrameTailProbe({startTick = 2016, durationMs = 28000, windowStart = 2320, windowEnd = 2350, routeTick = 2399,
 firstWork = false, growthSample = false, lightGrowth = false, inspectGrowth = false, width = 1280, height = 800, stopAfterTick = null}) {
 const {qaWorld: world, qaView: view, qaReady: ready, qaDriver: driver} = window;
 if (world.phase !== 'battle' || world.stage !== 12 || world.tick !== startTick || !world.paused ||
  view.dynamicResolution || ready.state.kind || view.assetsPending || typeof driver.accumulator !== 'number')
  throw Error('Expected the ready, paused, native frame of the original-quality fixture');
 const renderer = view.renderer, beauty = view.heroComposer.passes[0], gl = renderer.getContext();
 const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const gpu = !!timer && gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) === null;
 const rows = [], pending = [], restore = [];
 const empty = () => ({steps: 0, firstStep: null, lastStep: null, fixedMs: 0, maxStepMs: 0, maxStepTick: null,
  viewMs: 0, submits: 0, submitMs: 0, beautyDraws: 0, beautyMs: 0, calls: 0, triangles: 0,
  intoAppRafMs: null, gpuAttempts: 0, gpuMs: null});
 let frame = empty(), displayed = false, start = null, raf = 0, lastRow = null, resolve, closed = false;
 let requested = 0, available = 0, disjoint = 0, discarded = 0, skipped = 0, renderPass = 'scene';
 const result = new Promise(done => { resolve = done; });
 const hardLimit = setTimeout(() => finish('wall deadline'), durationMs + 14000);
 const active = () => start !== null || world.phase === 'battle' && world.stage === 12 && !world.paused;
 const covers = (row, low, high) => (row.lastStep ?? world.tick) >= low && (row.firstStep ?? world.tick) <= high;
 function wrap(owner, key, observed, restoration = restore) {
  const descriptor = Object.getOwnPropertyDescriptor(owner, key), original = owner[key];
  if (typeof original !== 'function') throw Error('Missing capture function '+key);
  owner[key] = function (...args) { return observed(original, this, args); };
  restoration.push(() => { if (descriptor) Object.defineProperty(owner, key, descriptor); else delete owner[key]; });
 }
 function recordEvents(fromSerial) {
  const stream = world.visualEvents;
  let first = stream.length;
  while (first > 0 && stream[first - 1].serial > fromSerial) first--;
  for (let index = first; index < stream.length; index++) {
   const event = stream[index];
   (frame.events ??= []).push({tick: world.tick, serial: event.serial, kind: event.kind, id: event.entityId,
    unit: event.unitType, model: event.modelKey, target: event.targetId, revealed: event.revealed});
  }
 }
 function firstWorkHooks() {
  const local = [], models = new Map(), draws = [], noteworthy = [], totals = {};
  const assets = Array.from(view.gpu.keys());
  for (const [key, batch] of view.gpu) for (const mesh of [...batch.meshes, ...batch.apparitionMeshes]) models.set(mesh, key);
  const row = {assets, draws, noteworthy, totals, programsBefore: renderer.info.programs.length,
   texturesBefore: renderer.info.memory.textures, geometriesBefore: renderer.info.memory.geometries};
  frame.work = row;
  let draw = null;
  const spike = inspectGrowth ? view.sourceCombatEffects.player.rigid.get('LurkerAttackSpikeEx2')?.parts[0] : null;
  const inspect = material => {
   if (!material || !renderer.properties.has(material)) return material ? {id: material.id, attached: false} : null;
   const {currentProgram, programs} = renderer.properties.get(material);
   const describe = program => ({id: program.id, uses: program.usedTimes, key: program.cacheKey,
    inCache: renderer.info.programs.includes(program)});
   return {id: material.id, attached: true, current: currentProgram ? describe(currentProgram) : null,
    programs: programs ? Array.from(programs.values(), describe) : []};
  };
  const inspectSpike = () => {
   const {mesh, surface, retainedMaterial} = spike;
   const color = mesh.instanceColor;
   return {mesh: mesh.id, count: mesh.count, visible: mesh.visible,
    instanceColor: color ? {count: color.count, size: color.itemSize, allWhite: color.array.every(value => value === 1)} : null,
    material: inspect(surface.material), retained: inspect(retainedMaterial)};
  };
  if (spike) {
   const old = spike.retainedMaterial;
   row.spikeProgram = {beforeScene: inspectSpike(), releases: []};
   if (old) {
    const released = () => row.spikeProgram.releases.push({pass: renderPass, material: old.id, current: inspectSpike()});
    old.addEventListener('dispose', released);
    local.push(() => old.removeEventListener('dispose', released));
   }
  }
  const section = name => (original, receiver, args) => {
   const previous = renderPass;
   renderPass = name;
   try { return original.apply(receiver, args); }
   finally { renderPass = previous; }
  };
  try {
   wrap(view.contact, 'render', section('contact'), local);
   wrap(renderer.shadowMap, 'render', section('shadow'), local);
   wrap(view.refraction, 'render', section('refraction'), local);
   wrap(view.heroComposer.passes[2], 'render', section('bloom'), local);
   wrap(renderer, 'renderBufferDirect', (original, receiver, args) => {
    const [, , geometry, material, object, group] = args;
    if (object.isInstancedMesh && object.count === 0) return original.apply(receiver, args);
    const previous = draw;
    const detail = {id: draws.length, pass: renderPass, object: object.id, geometry: geometry.id, material: material.id,
     model: models.get(object), materialName: material.name, objectName: object.name,
     kind: geometry.hasAttribute('unitPose') ? 'unit' : object.userData.visualRole ?? object.type,
     group: group?.start, count: object.isInstancedMesh ? object.count : 1};
    const from = performance.now();
    draw = detail;
    // Append before entering Three.js so nested work has the correct owner.
    draws.push(detail);
    if (spike && object === spike.mesh) detail.spikeBefore = inspectSpike();
    try { return original.apply(receiver, args); }
    finally {
     detail.ms = performance.now() - from;
     detail.program = renderer.properties.get(material).currentProgram?.id;
     if (spike && object === spike.mesh) detail.spikeAfter = inspectSpike();
     draw = previous;
    }
   }, local);
   for (const key of ['createProgram', 'createShader', 'compileShader', 'linkProgram', 'getProgramParameter', 'getProgramInfoLog',
    'createTexture', 'texStorage2D', 'texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'compressedTexSubImage2D',
    'createBuffer', 'bufferData', 'bufferSubData', 'drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
    wrap(gl, key, (original, receiver, args) => {
     if (key === 'createProgram' && spike && draw?.object === spike.mesh.id)
      (row.spikeProgram.programRequests ??= []).push({pass: renderPass, state: inspectSpike()});
     const from = performance.now();
     try { return original.apply(receiver, args); }
     finally {
      const ms = performance.now() - from, total = totals[key] ??= {calls: 0, ms: 0, maxMs: 0};
      total.calls++;
      total.ms += ms;
      total.maxMs = Math.max(total.maxMs, ms);
      if (ms >= .5 || key.startsWith('create') || key === 'compileShader' || key === 'linkProgram' ||
       key === 'texStorage2D' || key === 'texImage2D' || key === 'compressedTexImage2D' || key === 'bufferData') {
       const numeric = args.slice(0, 8).map(value => typeof value === 'number' ? value : null);
       const transferBytes = args.find(value => ArrayBuffer.isView(value))?.byteLength;
       noteworthy.push({key, ms, pass: renderPass, draw: draw?.id, args: numeric, transferBytes});
      }
     }
    }, local);
   }
  } catch (error) {
   local.reverse().forEach(undo => undo());
   throw error;
  }
  return () => {
   if (spike) row.spikeProgram.afterScene = inspectSpike();
   local.reverse().forEach(undo => undo());
   row.programsAfter = renderer.info.programs.length;
   row.texturesAfter = renderer.info.memory.textures;
   row.geometriesAfter = renderer.info.memory.geometries;
  };
 }
 function discardPending() {
  discarded += pending.length;
  for (const item of pending.splice(0)) gl.deleteQuery(item.query);
 }
 function collect() {
  if (!gpu || !pending.length) return;
  if (gl.getParameter(timer.GPU_DISJOINT_EXT)) { disjoint++; discardPending(); return; }
  while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
   const {query, row} = pending.shift();
   const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
   if (Number.isFinite(ms) && ms > 0) { row.gpuMs = ms; available++; }
   else discarded++;
   gl.deleteQuery(query);
  }
 }

 try {
  wrap(world, 'step', (original, receiver, args) => {
   if (!active()) return original.apply(receiver, args);
   const tick = world.tick, serial = firstWork ? world.visualSerial : 0, start = performance.now();
   try { return original.apply(receiver, args); }
   finally {
    const ms = performance.now() - start;
    frame.fixedMs += ms;
    if (world.tick > tick) {
     frame.steps += world.tick - tick;
     frame.firstStep ??= tick + 1;
     frame.lastStep = world.tick;
     if (ms > frame.maxStepMs) { frame.maxStepMs = ms; frame.maxStepTick = world.tick; }
     if (firstWork && world.tick >= windowStart - 2 && world.tick <= windowEnd) recordEvents(serial);
     if (growthSample && world.tick >= 2334 && world.tick <= 2340) {
      (frame.stepState ??= []).push({tick: world.tick, rng: world.rngState, serial: world.visualSerial, shots: world.stats.shots,
       units: Array.from(world.entities.values(), unit => [unit.id, unit.unitType, unit.hp, unit.shield, unit.x, unit.z, unit.pendingTarget])});
     }
    }
   }
  });
  wrap(view, 'render', (original, receiver, args) => {
   if (!active()) return original.apply(receiver, args);
   const before = performance.now();
   frame.intoAppRafMs = args[0] * 1000;
   displayed = true;
   try { return original.apply(receiver, args); }
   finally { displayed = false; frame.viewMs += performance.now() - before; }
  });
  wrap(view, 'renderScene', (original, receiver, args) => {
   if (!displayed || args[0] === false) return original.apply(receiver, args);
   const spike = lightGrowth && frame.submits === 0 && covers(frame, windowStart, windowEnd) &&
    view.sourceCombatEffects.sourceScene.visible
    ? view.sourceCombatEffects.player.rigid.get('LurkerAttackSpikeEx2')?.parts[0]?.mesh : null;
   const stopWork = firstWork && frame.submits === 0 && covers(frame, windowStart, windowEnd) ? firstWorkHooks() : undefined;
   const sampled = gpu && frame.gpuAttempts === 0 &&
    (covers(frame, windowStart, windowEnd) || covers(frame, routeTick, routeTick));
   let query = null;
   if (sampled) {
    frame.gpuAttempts++;
    if (pending.length < 32) query = gl.createQuery();
    if (query) { requested++; gl.beginQuery(timer.TIME_ELAPSED_EXT, query); }
    else skipped++;
   }
   const before = performance.now();
   try { return original.apply(receiver, args); }
   finally {
    frame.submitMs += performance.now() - before;
    frame.submits++;
    frame.calls += renderer.info.render.calls;
    frame.triangles += renderer.info.render.triangles;
    if (spike?.visible && spike.count > 0) frame.spike = {count: spike.count, object: spike.id,
     material: spike.material.id, program: renderer.properties.has(spike.material) ? renderer.properties.get(spike.material).currentProgram?.id : undefined};
    try { if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); pending.push({query, row: frame}); } }
    finally { stopWork?.(); }
   }
  });
  wrap(beauty, 'render', (original, receiver, args) => {
   if (!displayed) return original.apply(receiver, args);
   const before = performance.now(), previous = renderPass;
   renderPass = 'beauty';
   try { return original.apply(receiver, args); }
   finally {
    renderPass = previous;
    frame.beautyMs += performance.now() - before;
    if (!receiver.renderToScreen && args[2]?.width === width && args[2]?.height === height) frame.beautyDraws++;
   }
  });
 } catch (error) {
  clearTimeout(hardLimit);
  restore.reverse().forEach(undo => undo());
  throw error;
 }

 function frameCallback(at) {
  if (closed) return;
  if (start === null && active()) start = at;
  if (start !== null) {
   collect();
   if (lastRow) {
    lastRow.nextRafMs = at - lastRow.rafAt;
    lastRow.alignmentDeltaMs = frame.intoAppRafMs === null ? null : Math.abs(frame.intoAppRafMs - lastRow.nextRafMs);
   }
   if (stopAfterTick !== null && lastRow && lastRow.tick >= stopAfterTick) { finish('target tick observed'); return; }
   if (at - start >= durationMs) { finish('28-second rAF window'); return; }
   frame.rafAt = at;
   frame.wallMs = at - start;
   frame.tick = world.tick;
   frame.phase = world.phase;
   frame.debtMs = driver.accumulator * 1000;
   frame.assetsPending = view.assetsPending;
   frame.backgroundBusy = !!view.backgroundBusy;
   frame.readiness = ready.state.kind ?? null;
   frame.entities = world.entities.size;
   frame.shots = world.stats.shots;
   rows.push(frame);
   lastRow = frame;
  }
  frame = empty();
  raf = requestAnimationFrame(frameCallback);
 }
 function finish(reason) {
  if (closed) return;
  closed = true;
  clearTimeout(hardLimit);
  cancelAnimationFrame(raf);
  restore.reverse().forEach(undo => undo());
  const until = performance.now() + 3000;
  const drain = () => {
   collect();
   if (pending.length && performance.now() < until) { setTimeout(drain, 25); return; }
   const outstanding = pending.length;
   discardPending();
   resolve({reason, startTick, requestedDurationMs: durationMs, focus: [windowStart, windowEnd], routeTick, gpu,
    requested, available, disjoint, discarded, skipped, outstanding, rows});
  };
  drain();
 }
 raf = requestAnimationFrame(frameCallback);
 window.qaFrameTail = {result, stop: finish};
}
