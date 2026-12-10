/** Loaded with page.evaluate after the existing QA release binder. Read-only Stage 18 diagnosis. */
export function installBioMobileWindow({mode = 'clean', from = 2, to = 26, fixedTicks = [], fixedStepTiming = false, gpuPasses = false} = {}) {
  const {qaWorld: w, qaView: v, qaReady: ready} = window;
  const driver = window.qaDriver ?? window.qaPairDriver;
  if (!w || !v || !ready || !driver) throw Error('Bind the release world, view, readiness and fixed stepper first');
  if (mode !== 'clean' && mode !== 'split') throw Error('Invalid bio mobile probe mode');
  if (w.stage !== 17 || w.phase !== 'reward' || !w.expedition.bio) throw Error('Expected the imported Stage 17 bio intermission');

  const gl = v.renderer.getContext(), detailed = mode === 'split';
  const samplePasses = detailed && gpuPasses;
  const passOrder = ['whole', 'renderPass', 'bloom', 'output'];
  const composerPasses = samplePasses ? v.heroComposer?.passes : undefined;
  if (samplePasses && !(composerPasses?.length === 4 && composerPasses[0]?.isRenderPass &&
      composerPasses[1] === v.refraction && composerPasses[2]?.renderTargetBright && composerPasses[3]?.isOutputPass)) {
    throw Error('Unexpected composer layout for Stage 18 GPU pass measurements');
  }
  const timer = detailed && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const restore = [], rows = [], pending = [], phases = [];
  const gpu = {attempts: 0, valid: 0, busy: 0, adaptive: 0, disjoint: 0, incomplete: 0, failed: 0};
  const playable = () => w.stage === 18 && w.phase === 'battle' && !ready.state.kind && !v.assetsPending && !v.backgroundBusy &&
    !v.entryPreparation && !w.specialStages.active && !w.paused && !w.interfacePaused && !w.requiresPlayerDecision && !document.hidden;
  const within = () => playable() && w.stageElapsed >= from && w.stageElapsed < to;
  const resetWork = () => ({steps: 0, stepMs: 0, worstStepMs: 0, firstTick: null, lastTick: null, methods: {}});
  const inputEventSerial = w.visualSerial;
  const batchPrototypes = new Set();
  const remainingTicks = new Set(fixedTicks), checkpoints = [];
  let work = resetWork(), previous, frame = 0, active, fixedMethods, closed = false, lastPhase, firstFriendlyHit;

  function wrap(object, name, observer, optional = false) {
    const original = object?.[name];
    if (typeof original !== 'function') {
      if (optional) return false;
      throw Error('Missing release method ' + name);
    }
    const descriptor = Object.getOwnPropertyDescriptor(object, name);
    object[name] = function(...args) { return observer(original, this, args); };
    restore.push(() => descriptor ? Object.defineProperty(object, name, descriptor) : Reflect.deleteProperty(object, name));
    return true;
  }

  function discardPending(status) {
    gpu.disjoint += pending.length;
    for (const {query, row} of pending.splice(0)) {
      if (row.passGpu) row.passGpu.status = status;
      gl.deleteQuery(query);
    }
  }

  function drain() {
    if (!pending.length) return;
    const lost = gl.isContextLost();
    if (lost || gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      discardPending(lost ? 'contextLost' : 'disjoint');
      return;
    }
    while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
      const {query, row} = pending.shift();
      const ns = gl.getQueryParameter(query, gl.QUERY_RESULT);
      gl.deleteQuery(query);
      if (Number.isFinite(ns) && ns >= 0) {
        const ms = ns / 1e6;
        if (row.passGpu) Object.assign(row.passGpu, {status:'valid', ms});
        if (!row.passGpu || row.passGpu.target === 'whole') row.gpuMs = ms;
        gpu.valid++;
      } else {
        if (row.passGpu) row.passGpu.status = 'failed';
        gpu.failed++;
      }
    }
  }

  function measurePass(row, key, fn, self, args) {
    const observation = row.passGpu;
    let query;
    if (observation.target === key && observation.status === 'scheduled') {
      gpu.attempts++;
      if (!timer) observation.status = 'unsupported';
      else if (v.dynamicResolution) {
        observation.status = 'adaptive'; gpu.adaptive++; row.adaptiveGpu = v.adaptiveQuality;
      } else if (gl.isContextLost()) { observation.status = 'contextLost'; discardPending('contextLost'); }
      else if (pending.length >= 8) { observation.status = 'queueFull'; gpu.busy++; }
      else if (gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) { observation.status = 'existingQuery'; gpu.busy++; }
      else if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
        observation.status = 'disjoint'; gpu.disjoint++; discardPending('disjoint');
      }
      else if ((query = gl.createQuery())) {
        gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
        observation.status = 'pending';
      } else { observation.status = 'failed'; gpu.failed++; }
    }
    const start = performance.now();
    try { return fn.apply(self, args); }
    finally {
      row.passCpuMs[key] = (row.passCpuMs[key] ?? 0) + (performance.now() - start);
      if (query) {
        if (gl.isContextLost()) {
          observation.status = 'contextLost'; gl.deleteQuery(query); discardPending('contextLost');
        } else {
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          pending.push({query,row});
        }
      }
    }
  }

  function timed(object, name, field) {
    return wrap(object, name, (fn, self, args) => {
      if (!active) return fn.apply(self, args);
      const started = performance.now();
      try { return fn.apply(self, args); }
      finally { active[field] = (active[field] ?? 0) + performance.now() - started; }
    }, true);
  }

  function fixedCheckpoint() {
    if (w.stage !== 18 || !remainingTicks.delete(w.tick)) return;
    const entities = [...w.entities.values()].map(u => [u.id, u.unitType, u.owner, u.hp, u.shield, u.x, u.z,
      u.facing, u.weaponCooldown, u.windup, u.attackTarget, u.pendingTarget, u.shotSequence, u.action, u.mode, u.bio?.role]);
    const bio = w.expedition.bio;
    const simulation = {rng: w.rngState, shots: w.stats.shots, damage: w.stats.damage, healed: w.stats.healed, kills: w.stats.kills,
      anchor: [w.anchor.x,w.anchor.z,w.anchor.facing], order: w.order ? structuredClone(w.order) : null, entities,
      bioFields: (bio?.fields ?? []).map(f => [f.kind,f.source,f.x,f.z,f.radius,f.power,f.start,f.next,f.end])};
    const camera = v.cameraController.report();
    checkpoints.push({tick: w.tick, seconds: w.stageElapsed, simulation,
      camera: {projection: camera.projection, orientation: camera.orientation, cameraMode: camera.cameraMode, preferences: camera.preferences,
        requestedPitchDegrees: camera.requestedPitchDegrees, target: camera.target, pitch: camera.pitchDegrees, effectiveZoom: camera.effectiveZoom}});
  }

  const timingHooks = {};
  if (detailed) {
    for (const name of ['allies', 'refreshStats', 'hasAttackLine']) {
      timingHooks[name] = wrap(w, name, (fn, self, args) => {
        if (!fixedMethods) return fn.apply(self, args);
        const started = performance.now();
        try { return fn.apply(self, args); }
        finally {
          const row = fixedMethods[name] ??= {calls: 0, ms: 0};
          row.calls++;
          row.ms += performance.now() - started;
        }
      }, true);
    }
    timingHooks.organic = timed(v.nonHeroEffects?.bio, 'render', 'organicMs');
    timingHooks.nativeFx = timed(v.sourceCombatEffects, 'render', 'nativeFxMs');
    timingHooks.lowDanger = timed(v.lowDanger, 'render', 'lowDangerMs');
    if (samplePasses) {
      let displayed;
      for (const [index, key] of [[0,'renderPass'],[2,'bloom'],[3,'output']]) {
        wrap(composerPasses[index], 'render', (fn,self,args) =>
          displayed ? measurePass(displayed,key,fn,self,args) : fn.apply(self,args));
      }
      wrap(v, 'renderScene', (fn,self,args) => {
        const previous = displayed;
        displayed = args[0] === false ? undefined : active;
        try { return displayed ? measurePass(displayed,'whole',fn,self,args) : fn.apply(self,args); }
        finally {
          if (displayed) displayed.submitMs = displayed.passCpuMs.whole;
          displayed = previous;
        }
      });
    } else wrap(v, 'renderScene', (fn, self, args) => {
      if (!active || args[0] === false) return fn.apply(self, args);
      const started = performance.now();
      let query;
      if (timer && active.query && !gl.isContextLost()) {
        gpu.attempts++;
        if (v.dynamicResolution) {
          gpu.adaptive++;
          active.adaptiveGpu = v.adaptiveQuality;
        } else if (pending.length >= 8 || gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) gpu.busy++;
        else if (gl.getParameter(timer.GPU_DISJOINT_EXT)) gpu.disjoint++;
        else if ((query = gl.createQuery())) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
        else gpu.failed++;
      }
      try { return fn.apply(self, args); }
      finally {
        if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); pending.push({query, row: active}); }
        active.submitMs = performance.now() - started;
      }
    });
  }

  if (detailed || fixedStepTiming || remainingTicks.size) wrap(w, 'step', (fn, self, args) => {
    const measure = (detailed || fixedStepTiming) && within(), before = w.tick;
    const start = measure ? performance.now() : 0;
    if (detailed && measure && frame % 13 === 0) fixedMethods = work.methods;
    try { return fn.apply(self, args); }
    finally {
      fixedMethods = undefined;
      if (w.tick !== before) {
        if (measure) {
          const spent = performance.now() - start;
          work.firstTick ??= before + 1;
          work.lastTick = w.tick;
          work.steps += w.tick - before;
          work.stepMs += spent;
          work.worstStepMs = Math.max(work.worstStepMs, spent);
        }
        fixedCheckpoint();
      }
    }
  });

  function bindBodyProbes() {
    // The source preparation methods are shared by ordinary and biological units.
    // Bio material and returned attachments are counted separately; add() includes both.
    for (const batch of v.gpu.values()) {
      const proto = Object.getPrototypeOf(batch);
      if (batchPrototypes.has(proto)) continue;
      batchPrototypes.add(proto);
      wrap(proto, 'add', (fn, self, args) => {
        if (!active) return fn.apply(self, args);
        const started = performance.now(), count = self.count;
        const mounts = fn.apply(self, args);
        if (self.count > count) {
          const body = active.body ??= {calls: 0, totalMs: 0, bio: 0, bioMs: 0, withMounts: 0};
          const elapsed = performance.now() - started;
          body.calls++;
          body.totalMs += elapsed;
          if (args[15]?.bioSurface !== undefined) { body.bio++; body.bioMs += elapsed; }
          if (mounts?.head || mounts?.shoulder) body.withMounts++;
        }
        return mounts;
      }, true);
    }
  }

  wrap(v, 'render', (fn, self, args) => {
    const signature = `${w.stage}:${w.phase}:${ready.state.kind ?? ''}:${Number(w.paused)}`;
    if (signature !== lastPhase) {
      lastPhase = signature;
      phases.push({stage: w.stage, phase: w.phase, tick: w.tick, at: performance.now(), ready: ready.state.kind, paused: w.paused});
    }
    if (!firstFriendlyHit && playable()) {
      for (const event of w.visualEvents) if (event.serial > inputEventSerial && event.kind === 'hit' &&
        event.hitSourceId !== undefined && w.body(event.hitSourceId)?.owner === 'terran') {
        firstFriendlyHit = {observedTick: w.tick, at: event.time, serial: event.serial, source:event.hitSourceId,target:event.targetId??event.entityId};
        break;
      }
    }
    if (!within()) { previous = undefined; work = resetWork(); return fn.apply(self, args); }
    const stamp = document.timeline.currentTime;
    if (detailed) drain();
    const row = {tick: w.tick, seconds: w.stageElapsed, stamp, steps: driver.lastSteps, debtMs: driver.accumulator * 1000,
      discardedSeconds: driver.discardedBacklogSeconds, ...(detailed || fixedStepTiming) && {fixed: work}};
    work = resetWork();
    if (previous && Number.isFinite(stamp) && stamp > previous.stamp) previous.nextRafMs = stamp - previous.stamp;
    if (detailed && frame % 13 === 0) {
      active = row;
      row.query = samplePasses || frame % 26 === 0;
      if (samplePasses) {
        row.passCpuMs = {whole:null, renderPass:null, bloom:null, output:null};
        row.passGpu = {target:passOrder[(frame / 13) % passOrder.length], status:'scheduled'};
      }
      if (v.gpu) bindBodyProbes();
    }
    const started = detailed ? performance.now() : 0;
    try { return fn.apply(self, args); }
    finally {
      if (detailed) row.viewMs = performance.now() - started;
      row.draws = v.displayedFrame.calls;
      row.triangles = v.displayedFrame.triangles;
      if (active) {
        if (row.passGpu?.status === 'scheduled') {
          const index = {renderPass:0,bloom:2,output:3}[row.passGpu.target];
          row.passGpu.status = composerPasses[index]?.enabled === false ? 'disabled' : 'notCalled';
        }
        row.entities = w.entities.size;
        row.foes = 0;
        for (const entity of w.entities.values()) if (entity.hp > 0 && entity.owner === 'zerg') row.foes++;
        row.shots = w.stats.shots;
        row.fields = w.expedition.bio.fields?.length ?? 0;
        row.visualQueue = w.visualEvents.length;
        row.canvas = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      }
      previous = row;
      rows.push(row);
      active = undefined;
      frame++;
    }
  });

  window.qaBioMobileWindow = {
    get done() { return w.stage > 18 || w.stage === 18 && (w.stageElapsed >= to || w.phase !== 'battle'); },
    recent(start, end) {
      const measured = rows.filter(row => row.seconds >= start && row.seconds < end && row.nextRafMs > 0);
      const frames = measured.map(row => row.nextRafMs).sort((a,b) => a-b);
      if (!frames.length) return null;
      const at = p => frames[Math.ceil(frames.length*p)-1];
      return {start,end,n:frames.length,p50:at(.5),p95:at(.95),p99:at(.99),max:frames.at(-1),
        over52:frames.filter(ms=>ms>52).length,over100:frames.filter(ms=>ms>100).length};
    },
    finish() {
      if (closed) throw Error('Already stopped bio mobile probe');
      closed = true;
      for (const undo of restore.reverse()) undo();
      if (detailed) drain();
      gpu.incomplete = pending.length;
      for (const {query,row} of pending.splice(0)) {
        if (row.passGpu) row.passGpu.status = 'incomplete';
        gl.deleteQuery(query);
      }
      const byTarget = {};
      if (samplePasses) for (const {passGpu} of rows) if (passGpu) {
        const counts = byTarget[passGpu.target] ??= {};
        counts[passGpu.status] = (counts[passGpu.status] ?? 0) + 1;
      }
      return {mode, from, to, rows, phases, timingHooks, firstFriendlyHit, checkpoints, missedCheckpoints: [...remainingTicks],
        ...(samplePasses && {passTiming:{stride:13,order:passOrder,byTarget}}),
        endedAt: {stage: w.stage, phase: w.phase, tick: w.tick, seconds: w.stageElapsed}, timerSupported: !!timer, gpu};
    },
  };
}
