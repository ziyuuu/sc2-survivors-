/** Formal Page QA. Put native call hooks on diagnostic/witness samples only. */
export function installSourceStreamWindow({stage, mode, variant, ticks = [2280, 2337, 2339, 2410, 2500], fixedStepTiming = false}) {
  const {qaView: view, qaWorld: world, qaReady: ready} = window;
  const driver = window.qaDriver ?? window.qaPairDriver;
  const player = view.sourceCombatEffects.player, renderer = view.renderer, gl = renderer.getContext();
  const names = ['sourceColor', 'sourceUv', 'sourceTint', 'sourceSegmentedUv', 'sourceMaterialSlot'];
  const rows = [], witnesses = [], restore = [];
  let frame, owner, pass = 'color', sequence = 0, previous, readyAt, closed = false;

  function wrap(obj, name, around, undo) {
    const own = Object.getOwnPropertyDescriptor(obj, name), original = obj[name];
    if (typeof original !== 'function') throw Error('Missing method ' + name);
    obj[name] = function(...args) { return around(original, this, args); };
    undo.push(() => own ? Object.defineProperty(obj, name, own) : delete obj[name]);
  }

  const playable = () => world.stage === stage && world.phase === 'battle' && !ready.state.kind &&
    !document.hidden && !world.paused && !world.interfacePaused && !world.requiresPlayerDecision &&
    !world.specialStages.active && !view.assetsPending && !view.entryPreparation;
  const within = () => stage === 12 || world.stageElapsed >= 25 && world.stageElapsed < 90;

  const gameplay = [], checkpointTicks = new Set([2028,2100,2210,2339,2399,2460]);
  let firstHit, stepMs = 0, steps = 0;
  if (fixedStepTiming) {
    wrap(world,'step',(fn,self,args) => {
      if (!playable()) return fn.apply(self,args);
      const before=world.tick, serial=world.visualSerial, start=performance.now();
      const result=fn.apply(self,args);
      stepMs+=performance.now()-start;steps+=world.tick-before;
      if (!firstHit && world.visualSerial>serial) {
        const event=world.visualEvents.find(e=>e.serial>serial && e.kind==='hit' && world.body(e.hitSourceId)?.owner==='terran');
        if (event) firstHit={tick:world.tick,serial:event.serial,source:event.hitSourceId,target:event.targetId??event.entityId};
      }
      if (checkpointTicks.delete(world.tick)) {
        const camera=view.cameraController.report();
        gameplay.push({tick:world.tick,rng:world.rngState,shots:world.stats.shots,kills:world.stats.kills,healed:world.stats.healed,
          units:[...world.entities.values()].map(u=>[u.id,u.hp,u.shield,u.x,u.z,u.facing,u.attackTarget,u.pendingTarget,u.shotSequence,u.action]),
          camera:[camera.projection,camera.cameraMode,camera.orientation,camera.requestedPitchDegrees,camera.pitchDegrees,camera.effectiveZoom,camera.target]});
      }
      return result;
    },restore);
  }

  function register() {
    for (const [key, batch] of player.batches) {
      const {mesh} = batch;
      if (!mesh.visible || mesh.count <= 0) continue;
      const fields = new Set(names.map(name => mesh.geometry.getAttribute(name).array));
      if (fields.size !== (variant === 'B' ? 1 : 5)) throw Error('Unexpected active layout: ' + key);
      const batchRow = {key, layer: mesh.userData.displacement ? 'refraction' : 'color', prepared: mesh.count,
        capacity: mesh.instanceMatrix.count, fields: {allocate: 0, update: 0, bytes: 0},
        matrix: {allocate: 0, update: 0, bytes: 0}, draws: 0, instances: 0, triangles: 0, passes: {}};
      frame.meshes.set(mesh, batchRow);
      for (const array of fields) frame.arrays.set(array, batchRow.fields);
      frame.arrays.set(mesh.instanceMatrix.array, batchRow.matrix);
      frame.row.batches.push(batchRow);
    }
  }

  function hooks(undo) {
    wrap(player, 'end', (fn, self, args) => {
      const result = fn.apply(self, args);
      frame.row.playerEnd++;
      register();
      return result;
    }, undo);
    wrap(view.refraction, 'render', (fn, self, args) => {
      const before = pass;
      pass = 'refraction';
      try { return fn.apply(self, args); }
      finally { pass = before; }
    }, undo);
    wrap(renderer, 'renderBufferDirect', (fn, self, args) => {
      owner = frame.meshes.get(args[4]);
      try { return fn.apply(self, args); }
      finally { owner = undefined; }
    }, undo);
    for (const [name, type] of [['bufferData', 'allocate'], ['bufferSubData', 'update']]) {
      wrap(gl, name, (fn, self, args) => {
        const result = fn.apply(self, args);
        const src = args[type === 'allocate' ? 1 : 2], dst = frame.arrays.get(src);
        if (dst && args[0] === gl.ARRAY_BUFFER) {
          const start = args[3] ?? 0;
          const length = args[4] || (src.length - start);
          dst[type]++;
          dst.bytes += length * src.BYTES_PER_ELEMENT;
        }
        return result;
      }, undo);
    }
    for (const [name, instanceIndex] of [['drawElementsInstanced', 4], ['drawArraysInstanced', 3]]) {
      wrap(gl, name, (fn, self, args) => {
        const result = fn.apply(self, args);
        const instances = args[instanceIndex];
        if (owner && instances > 0) {
          if (args[0] !== gl.TRIANGLES) throw Error('Unexpected source-quad topology');
          const elements = args[name === 'drawElementsInstanced' ? 1 : 2];
          owner.draws++;
          owner.instances += instances;
          owner.triangles += elements / 3 * instances;
          owner.passes[pass] = (owner.passes[pass] ?? 0) + 1;
        }
        return result;
      }, undo);
    }
  }

  const encode = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  function witness(row) {
    const {width, height} = renderer.domElement, pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    if (gl.isContextLost()) throw Error('Context lost at pixel witness');
    const raw = JSON.stringify(world.captureRun(), (_, value) => value instanceof Map ? {$map: [...value]}
      : value instanceof Set ? {$set: [...value]} : value);
    const camera = [...view.camera.position.toArray(), ...view.camera.quaternion.toArray(), ...view.camera.projectionMatrix.toArray()];
    witnesses.push(Promise.all([encode(pixels), encode(new TextEncoder().encode(raw))])
      .then(([pixels, snapshot]) => ({row, pixels, snapshot, camera, width, height})));
  }

  if (mode === 'witness') {
    wrap(driver, 'advance', (fn, self, args) => fn.call(self, playable() ? self.dt : args[0]), restore);
  }
  wrap(view, 'render', (fn, self, args) => {
    if (!playable() || !within()) { previous = undefined; return fn.apply(self, args); }
    const tick = world.tick, stamp = document.timeline.currentTime;
    if (mode === 'witness') args = [driver.dt, 1];
    if (!Number.isFinite(stamp)) throw Error('Missing document frame stamp');
    readyAt ??= stamp;
    if (stage === 12 && mode !== 'witness' && stamp - readyAt > 28000) return fn.apply(self, args);
    const sample = mode === 'witness' ? tick === ticks[0] : mode === 'count' && sequence % 13 === 0;
    const row = {tick, seconds: world.stageElapsed, stamp, steps: driver.lastSteps,
      debtMs: driver.accumulator * 1000, droppedSeconds: driver.discardedBacklogSeconds, sample,
      batches: [], playerEnd: 0};
    if (fixedStepTiming) {row.fixed={stepMs,steps};stepMs=0;steps=0;}
    if (previous && stamp > previous.stamp) previous.intervalMs = stamp - previous.stamp;
    const undo = [];
    if (sample) {
      frame = {row, arrays: new Map(), meshes: new Map()};
      hooks(undo);
    }
    try {
      const from = performance.now(), result = fn.apply(self, args);
      row.viewMs = performance.now() - from;
      row.draws = view.displayedFrame.calls;
      row.triangles = view.displayedFrame.triangles;
      if (mode === 'witness') {
        if (tick > ticks[0]) throw Error('Missed exact witness simulation step ' + ticks[0]);
        if (sample) { ticks.shift(); witness(row); }
      } else { rows.push(row); previous = row; }
      sequence++;
      return result;
    } finally {
      for (const revert of undo.reverse()) revert();
      frame = undefined;
    }
  }, restore);

  window.qaSourceStream = {
    get done() { return !ticks.length; },
    async finish() {
      if (closed) throw Error('Already finished SourceDrawBatch diagnostic');
      closed = true;
      for (const revert of restore.reverse()) revert();
      return {stage, mode, variant, rows, witnesses: await Promise.all(witnesses), contextLost: gl.isContextLost(),
        ...(fixedStepTiming ? {gameplay,firstHit} : {})};
    },
  };
}
