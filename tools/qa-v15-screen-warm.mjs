// Runs in an isolated QA page against the unmodified release bundles.
export function installScreenWarmProbe(mode) {
  const view = window.qaView;
  const renderer = view.renderer;
  const gl = renderer.getContext();
  const undo = [];
  const initializeLinkedUniforms = mode === 'linked-uniforms';
  const skipSuccessfulShaderLogs = mode === 'link-only-detail';
  const checkLinkBeforeLog = mode === 'link-first-detail' || skipSuccessfulShaderLogs;
  const traceSource = mode === 'source-detail';
  const preloadBatchTextures = mode === 'preupload';
  const traceNative = mode === 'detail' || checkLinkBeforeLog || traceSource;
  const passes = [];
  const draws = [];
  const longTasks = [];
  let current = null;
  let lighting = false;
  let batchDrawing = false;
  let native = null;
  let calls = 0;
  let initialized = 0;
  let avoidedLogs = 0;
  let avoidedShaderLogs = 0;
  let shaderLogsToSkip = 0;
  const linked = new WeakSet();
  const initializedPrograms = new WeakSet();
  const sourceIds = new Map();
  const shaderSourceIds = new WeakMap();
  const attachments = new WeakMap();
  const attributeBindings = new WeakMap();
  const linkedSources = new WeakMap();
  const nativeLinks = [];
  const firstUseSources = [];

  const observer = new PerformanceObserver(list => longTasks.push(...list.getEntries()));
  observer.observe({type: 'longtask'});

  function wrap(owner, name, callback) {
    const original = owner[name];
    if (typeof original !== 'function') throw Error('Warm-up probe method missing: ' + name);
    const descriptor = Object.getOwnPropertyDescriptor(owner, name);
    Object.defineProperty(owner, name, {configurable: true, writable: true, value: function (...args) {
      return callback(this, original, args);
    }});
    undo.push(() => {
      if (descriptor) Object.defineProperty(owner, name, descriptor);
      else delete owner[name];
    });
  }

  wrap(view, 'warmPresentationBatches', async (self, original, args) => {
    // Ignore speculative background work in the same page.
    if (args[1]) return original.apply(self, args);
    const pass = {from: performance.now(), to: 0, meshes: null, preuploadMs: 0, preuploadBatches: 0};
    current = pass;
    try {
      if (preloadBatchTextures) {
        const meshes = [...view.gpu.values()].flatMap(batch => batch.allMeshes);
        if (view.world.starship.enabled) meshes.push(...view.equipmentDrops.meshes);
        const pending = meshes.filter(mesh => !view.screenWarmed.has(mesh));
        const start = performance.now();
        for (let offset = 0; offset < pending.length; offset += 8) {
          const group = pending.slice(offset, offset + 8);
          await view.preloadTextures({traverse: visit => group.forEach(visit)});
          pass.preuploadBatches++;
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
        pass.preuploadMs = performance.now() - start;
      }
      return pass.meshes = await original.apply(self, args);
    }
    finally {pass.to = performance.now(); passes.push(pass); current = null;}
  });

  wrap(view, 'warmLightingFrame', (self, original, args) => {
    lighting = true;
    try {return original.apply(self, args);}
    finally {lighting = false;}
  });

  wrap(renderer, 'render', (self, original, args) => {
    if (!current) return original.apply(self, args);
    const target = renderer.getRenderTarget();
    const batch = !lighting && args[0] === view.scene && target === view.heroComposer.readBuffer;
    const scissor = mode === 'scissor' && batch ? target.scissor.clone() : null;
    const scissorTest = target?.scissorTest;
    const programsBefore = renderer.info.programs.length;
    const row = {kind: batch ? 'batch' : 'lighting', width: target?.width, height: target?.height,
      from: performance.now(), to: 0, programsCreated: 0, calls: 0, triangles: 0, pixels: undefined};
    native = traceNative ? Object.create(null) : null;
    batchDrawing = batch;
    try {
      if (initializeLinkedUniforms && batch) {
        const checkShaderErrors = renderer.debug.checkShaderErrors;
        try {
          renderer.debug.checkShaderErrors = false;
          for (const program of renderer.info.programs) {
            if (!program.program || !linked.has(program.program) || initializedPrograms.has(program)) continue;
            program.getUniforms();
            initializedPrograms.add(program);
            initialized++;
          }
        } finally {renderer.debug.checkShaderErrors = checkShaderErrors;}
      }
      if (scissor) {
        const width = Math.min(128, target.width), height = Math.min(128, target.height);
        target.scissor.set(Math.floor((target.width - width) / 2), Math.floor((target.height - height) / 2), width, height);
        target.scissorTest = true;
        // Match both the current framebuffer and Three's internal restoration
        // when a nested shadow pass returns to the HDR framebuffer.
        renderer.state.scissor(target.scissor);
        renderer.state.setScissorTest(true);
        row.pixels = width * height;
        calls++;
      }
      return original.apply(self, args);
    } finally {
      row.to = performance.now();
      row.programsCreated = renderer.info.programs.length - programsBefore;
      row.calls = renderer.info.render.calls;
      row.triangles = renderer.info.render.triangles;
      if (native) row.native = native;
      native = null;
      batchDrawing = false;
      shaderLogsToSkip = 0;
      draws.push(row);
      if (scissor) {
        target.scissor.copy(scissor);
        target.scissorTest = scissorTest;
        renderer.state.scissor(scissor);
        renderer.state.setScissorTest(scissorTest);
      }
    }
  });

  if (initializeLinkedUniforms || traceNative) wrap(gl, 'getProgramParameter', (self, original, args) => {
    const result = original.apply(self, args);
    if (args[1] === gl.LINK_STATUS && result === true) linked.add(args[0]);
    return result;
  });

  if (traceSource) {
    wrap(gl, 'shaderSource', (self, original, args) => {
      const [shader, source] = args;
      if (!sourceIds.has(source)) sourceIds.set(source, sourceIds.size + 1);
      shaderSourceIds.set(shader, sourceIds.get(source));
      return original.apply(self, args);
    });
    wrap(gl, 'attachShader', (self, original, args) => {
      const [program, shader] = args;
      if (!attachments.has(program)) attachments.set(program, []);
      attachments.get(program).push(shaderSourceIds.get(shader));
      return original.apply(self, args);
    });
    wrap(gl, 'bindAttribLocation', (self, original, args) => {
      const [program, index, name] = args;
      if (!attributeBindings.has(program)) attributeBindings.set(program, new Map());
      attributeBindings.get(program).set(name, index);
      return original.apply(self, args);
    });
    wrap(gl, 'linkProgram', (self, original, args) => {
      const [program] = args;
      const shaders = attachments.get(program);
      const key = shaders?.length === 2 && shaders.every(Boolean)
        ? JSON.stringify([shaders, [...(attributeBindings.get(program) ?? [])].sort()]) : null;
      if (key) linkedSources.set(program, key);
      nativeLinks.push(key);
      return original.apply(self, args);
    });
  }

  if (traceNative) {
    const names = ['getProgramInfoLog', 'getShaderInfoLog', 'getProgramParameter', 'linkProgram',
      'useProgram', 'getUniformLocation', 'getActiveUniform', 'getActiveAttrib', 'getAttribLocation',
      'bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texStorage2D',
      'texImage3D', 'texSubImage3D', 'texStorage3D', 'compressedTexImage2D', 'compressedTexSubImage2D',
      'generateMipmap', 'drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear'];
    for (const name of names) wrap(gl, name, (self, original, args) => {
      if (!native) return original.apply(self, args);
      if (traceSource && batchDrawing && name === 'getProgramInfoLog') firstUseSources.push(linkedSources.get(args[0]) ?? null);
      if (checkLinkBeforeLog && batchDrawing && name === 'getProgramInfoLog') {
        shaderLogsToSkip = 0;
        if (linked.has(args[0]) || self.getProgramParameter(args[0], self.LINK_STATUS)) {
          avoidedLogs++;
          // Three r186 reads the vertex and fragment logs immediately after
          // the program log. Keep those reads on the genuine failure path.
          shaderLogsToSkip = skipSuccessfulShaderLogs ? 2 : 0;
          return '';
        }
      }
      if (name === 'getShaderInfoLog' && shaderLogsToSkip > 0) {
        shaderLogsToSkip--;
        avoidedShaderLogs++;
        return '';
      }
      const start = performance.now();
      try {return original.apply(self, args);}
      finally {
        const label = name === 'getProgramParameter' && args[1] === gl.LINK_STATUS ? 'getLinkStatus'
          : name === 'getProgramInfoLog' ? (linked.has(args[0]) ? 'getVerifiedProgramInfoLog' : 'getUnverifiedProgramInfoLog') : name;
        const sample = native[label] ??= {calls: 0, ms: 0, max: 0};
        const duration = performance.now() - start;
        sample.calls++;
        sample.ms += duration;
        sample.max = Math.max(sample.max, duration);
      }
    });
  }

  window.qaReadScreenWarmProbe = () => {
    longTasks.push(...observer.takeRecords());
    const active = longTasks.filter(task => passes.some(pass =>
      task.startTime + task.duration > pass.from && task.startTime < pass.to));
    const sourceCounts = values => ({total: values.length, identified: values.filter(Boolean).length,
      distinct: new Set(values.filter(Boolean)).size});
    const sources = traceSource ? {links: sourceCounts(nativeLinks.splice(0)), batchFirstUses: sourceCounts(firstUseSources.splice(0))} : null;
    const result = {mode, passes: passes.splice(0), draws: draws.splice(0), scissorBatches: calls, linkedUniformsInitialized: initialized,
      avoidedSuccessfulProgramLogs: avoidedLogs, avoidedSuccessfulShaderLogs: avoidedShaderLogs,
      longTasks: active.map(task => ({from: task.startTime, ms: task.duration})), sources};
    calls = 0;
    initialized = 0;
    avoidedLogs = 0;
    avoidedShaderLogs = 0;
    longTasks.length = 0;
    return result;
  };
  window.qaStopScreenWarmProbe = () => {
    observer.disconnect();
    for (const restore of undo.reverse()) restore();
    delete window.qaReadScreenWarmProbe;
    delete window.qaStopScreenWarmProbe;
  };
}
