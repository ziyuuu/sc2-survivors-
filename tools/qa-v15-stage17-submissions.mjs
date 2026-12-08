/** Read-only census of the actual WebGL calls in one displayed frame per game second. */
export function installStage17SubmissionCensus() {
  const {qaWorld: world, qaView: view, qaReady: ready} = window;
  const renderer = view.renderer;
  const gl = renderer.getContext();
  const frames = [], storage = new Map(), rendered = new Map(), transferPairs = [];
  let nextSecond = 25, currentOwner, sampling, pendingPair;

  function hook(owner, key, makeWrapper, restores) {
    const original = owner[key];
    if (typeof original !== 'function') return;
    const descriptor = Object.getOwnPropertyDescriptor(owner, key);
    owner[key] = makeWrapper(original);
    restores.push(() => {
      if (descriptor) Object.defineProperty(owner, key, descriptor);
      else delete owner[key];
    });
  }

  const installed = [];
  function armTransfers() {
    const names = new Map(), saved = new Map(), restores = [];
    for (const batch of view.gpu?.values() ?? []) {
      if (!batch.count) continue;
      for (const mesh of batch.meshes) {
        for (const name of ['instanceMatrix','unitPose','unitBlend','unitAimTier','unitApparition']) {
          const attribute = name==='instanceMatrix' ? mesh.instanceMatrix : mesh.geometry.getAttribute(name);
          if (attribute) names.set(attribute.array,name);
        }
      }
    }
    const result = {firstTick:world.tick,secondTick:null,calls:0,bytes:0,byStream:{}};
    let phase='first', arrayBuffer;
    hook(gl,'bindBuffer', original => function (target, buffer) {
      if (target===gl.ARRAY_BUFFER) arrayBuffer=buffer;
      return original.apply(this,arguments);
    },restores);
    hook(gl,'bufferSubData', original => function (target, offset, source, start=0, length=0) {
      // The original call always goes through. Track the same GL handle and
      // destination bytes, including writes that happen between presentations.
      const value=original.apply(this,arguments);
      if (target!==gl.ARRAY_BUFFER || !arrayBuffer) {saved.clear(); return value;}
      const prior=saved.get(arrayBuffer);
      saved.delete(arrayBuffer);
      if (!ArrayBuffer.isView(source) || !source.BYTES_PER_ELEMENT) return value;
      const count=(length || source.length-start)*source.BYTES_PER_ELEMENT;
      const name=names.get(source);
      if (phase==='second') {result.calls++; result.bytes+=count;}
      if (!name || phase==='between' || count>262144) return value;
      const bytes=new Uint8Array(source.buffer,source.byteOffset+start*source.BYTES_PER_ELEMENT,count);
      if (phase==='first') saved.set(arrayBuffer,{offset,bytes:bytes.slice()});
      else if (phase==='second') {
        const stream=result.byStream[name] ??= {calls:0,bytes:0,identical:0,identicalBytes:0};
        stream.calls++; stream.bytes+=count;
        if (prior && prior.offset===offset && prior.bytes.length>=count &&
            bytes.every((byte,index)=>byte===prior.bytes[index])) {
          stream.identical++; stream.identicalBytes+=count;
        }
      }
      return value;
    },restores);
    hook(gl,'bufferData', original => function (target) {
      if (target===gl.ARRAY_BUFFER && arrayBuffer) saved.delete(arrayBuffer); else saved.clear();
      return original.apply(this,arguments);
    },restores);
    hook(gl,'copyBufferSubData', original => function () {saved.clear();return original.apply(this,arguments);},restores);
    hook(gl,'deleteBuffer', original => function (buffer) {
      saved.delete(buffer); if (buffer===arrayBuffer) arrayBuffer=undefined;
      return original.apply(this,arguments);
    },restores);
    return {
      between(){phase='between';},
      second(){phase='second'; result.secondTick=world.tick;},
      close(complete){restores.reverse().forEach(restore=>restore()); if(complete)transferPairs.push(result);},
    };
  }
  function inWindow() {
    return world.phase === 'battle' && world.stage === 17 && !world.endless &&
      world.stageElapsed >= 25 && world.stageElapsed < 90 && !world.paused &&
      !world.interfacePaused && !world.requiresPlayerDecision && !world.specialStages.active &&
      !ready.state.kind && !view.assetsPending && !document.hidden;
  }

  for (const name of ['texStorage2D', 'texStorage3D']) {
    hook(gl, name, original => function (...args) {
      if (!inWindow()) return original.apply(this, args);
      const key = [name, ...args].join('/');
      let entry = storage.get(key);
      if (!entry) {
        entry = {key, count: 0, ms: 0, maxMs: 0, firstTick: world.tick,
          stack: new Error().stack?.split('\n').slice(2, 11), observedOwners: {}};
        storage.set(key, entry);
      }
      const owner = currentOwner?.object?.name || currentOwner?.material?.name;
      if (owner) entry.observedOwners[owner] = (entry.observedOwners[owner] ?? 0) + 1;
      entry.count++;
      entry.lastTick = world.tick;
      const at = performance.now();
      try {return original.apply(this, args);}
      finally {
        const ms = performance.now() - at;
        entry.ms += ms;
        entry.maxMs = Math.max(entry.maxMs, ms);
      }
    }, installed);
  }

  function instrumentFrame(invoke) {
    const restores = [], binding = new Map(), materialViews = new Set(), geometryViews = new Set();
    const ids = new WeakMap();
    const unitFamily = new WeakMap();
    for (const [name, batch] of view.gpu ?? []) {
      for (const mesh of batch.meshes ?? []) unitFamily.set(mesh, name);
      for (const mesh of batch.apparitionMeshes ?? []) unitFamily.set(mesh, name + '/apparition');
    }
    let pass = 'other';
    function trackPass(owner, name, label) {
      if (!owner) return;
      hook(owner, name, original => function (...args) {
        const parent = pass;
        pass = parent === 'other' ? label : parent + '/' + label;
        try {return original.apply(this, args);} finally {pass = parent;}
      }, restores);
    }
    let nextId = 1;
    function identity(value) {
      if (value == null) return 0;
      if (!ids.has(value)) ids.set(value, nextId++);
      return ids.get(value);
    }
    const row = {tick: world.tick, second: world.stageElapsed, draws: 0, apiDraws:0, emptyDraws:0, adjacent: 0,
      unclassified: 0, bindings: {}, roles: {}};
    // A batch assigns the same instance slots to every body submesh. Count
    // distinct live arrays that really contain the same active bytes. Mesh
    // geometry, source material tables and apparition overlay draws are separate.
    const streams = {activeBytes:0, repeatedBytes:0, arrays:0, redundantArrays:0};
    for (const batch of view.gpu?.values() ?? []) {
      const count = batch.count;
      if (!count || !batch.meshes?.length) continue;
      for (const name of ['instanceMatrix','unitPose','unitBlend','unitAimTier','unitApparition']) {
        let reference;
        const unique = new Set();
        for (const mesh of batch.meshes) {
          const attribute = name === 'instanceMatrix' ? mesh.instanceMatrix : mesh.geometry.getAttribute(name);
          if (!attribute || unique.has(attribute)) continue;
          unique.add(attribute);
          const array = attribute.array;
          const length = count * attribute.itemSize * array.BYTES_PER_ELEMENT;
          if (length > array.byteLength) throw Error('Instance stream exceeds its capacity');
          const bytes = new Uint8Array(array.buffer,array.byteOffset,length);
          streams.arrays++;
          streams.activeBytes += length;
          if (!reference) reference=bytes;
          else if (reference.length===length && bytes.every((byte,i)=>byte===reference[i])) {
            streams.repeatedBytes += length;
            streams.redundantArrays++;
          }
        }
      }
    }
    row.instanceStreams=streams;
    let textureUnit, previous;
    function observe(name, key, value) {
      const counts = row.bindings[name] ??= {calls: 0, comparable: 0, same: 0};
      counts.calls++;
      if (key === undefined) return;
      if (binding.has(key)) {
        counts.comparable++;
        if (binding.get(key) === value) counts.same++;
      }
      binding.set(key, value);
    }
    try {
      trackPass(view.contact, 'render', 'contact');
      trackPass(renderer.shadowMap, 'render', 'directional-shadow');
      const passes = view.heroComposer?.passes ?? [];
      const labels = ['colour', 'refraction', 'bloom', 'output'];
      for (let i = 0; i < passes.length; i++) trackPass(passes[i], 'render', labels[i] ?? 'extra');
      hook(renderer, 'renderBufferDirect', original => function (...args) {
        const before = currentOwner;
        currentOwner = {geometry: args[2], material: args[3], object: args[4], camera:args[0]};
        try {return original.apply(this, args);} finally {currentOwner = before;}
      }, restores);
      for (const name of ['useProgram','bindVertexArray','activeTexture','bindTexture','bindSampler','bindBuffer']) {
        hook(gl, name, original => function (...args) {
          const [first, second] = args;
          if (name === 'activeTexture') {
            observe(name, name, first);
            textureUnit = first;
          } else if (name === 'bindTexture') {
            observe(name, textureUnit === undefined ? undefined : 'texture/' + textureUnit + '/' + first, second);
          } else if (name === 'bindSampler') {
            observe(name, 'sampler/' + first, second);
          } else if (name === 'bindBuffer') {
            // ELEMENT_ARRAY_BUFFER is VAO state. Indexed targets have other writers.
            observe(name, first === gl.ARRAY_BUFFER ? 'array-buffer' : undefined, second);
          } else observe(name, name, first);
          return original.apply(this, args);
        }, restores);
      }
      for (const name of ['deleteProgram','linkProgram','deleteTexture','deleteSampler','deleteVertexArray','deleteBuffer']) {
        hook(gl, name, original => function (...args) {
          binding.clear(); textureUnit = undefined;
          return original.apply(this, args);
        }, restores);
      }
      for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
        hook(gl, name, original => function (...args) {
          const indexed = name.startsWith('drawElements'), instanced = name.endsWith('Instanced');
          const elements = args[indexed ? 1 : 2], instances = instanced ? args[indexed ? 4 : 3] : 1;
          row.apiDraws++;
          if (!elements || !instances) row.emptyDraws++;
          if (elements > 0 && instances > 0) {
            row.draws++;
            const {geometry, material, object, camera} = currentOwner ?? {};
            const role = geometry?.getAttribute('unitPose') ? 'unit' :
              object?.userData.visualRole === 'effect' || object?.userData.combatEffect ? 'effect' : 'other';
            row.roles[role] = (row.roles[role] ?? 0) + 1;
            const name = unitFamily.get(object) ?? (object?.name || material?.name || role);
            const key = JSON.stringify([pass, name]);
            let work = rendered.get(key);
            if (!work) {work = {pass,name,draws:0,triangles:0}; rendered.set(key,work);}
            work.draws++;
            // WebGL TRIANGLES, TRIANGLE_STRIP and TRIANGLE_FAN. Lines and
            // points still count as draws but do not contribute triangles.
            if (args[0] === 4) work.triangles += Math.floor(elements / 3) * instances;
            if (args[0] === 5 || args[0] === 6) work.triangles += Math.max(0,elements - 2) * instances;
            // A loose ceiling for order-preserving instancing of the very same
            // geometry range and material. Transform, uniforms and blending
            // can disqualify matches. Never change a draw or a binding here.
            if (geometry && material) {
              const range = indexed ? [args[0],args[1],args[2],args[3]] : [args[0],args[1],args[2]];
              const target = renderer.getRenderTarget();
              const materialView = [identity(material),identity(camera),identity(target),
                renderer.getActiveCubeFace?.() ?? 0,renderer.getActiveMipmapLevel?.() ?? 0].join('/');
              materialViews.add(materialView);
              geometryViews.add(materialView + '/' + identity(geometry));
              if (previous && previous.geometry === geometry && previous.material === material &&
                  previous.camera === camera && previous.target === target && previous.name === name &&
                  range.every((value,i) => previous.range[i] === value)) row.adjacent++;
              previous = {geometry, material, camera, target, name, range};
            } else {row.unclassified++; previous = undefined;}
          }
          return original.apply(this, args);
        }, restores);
      }
      const result = invoke();
      row.engineDraws = view.displayedFrame.calls;
      row.triangles = view.displayedFrame.triangles;
      // Per-frame grouping only. Different transforms, uniforms, sampler
      // contents or fixed-function state can still distinguish these draws.
      row.materialViews = materialViews.size;
      row.geometryMaterialViews = geometryViews.size;
      frames.push(row);
      return result;
    } finally {restores.reverse().forEach(restore => restore()); currentOwner = undefined;}
  }
  hook(view, 'renderScene', original => function (...args) {
    if (sampling || args[0] === false) return original.apply(this,args);
    if (pendingPair) {
      const pair=pendingPair;
      pendingPair=undefined;
      if (inWindow()) {
        pair.second();
        let complete=false;
        try {const result=original.apply(this,args);complete=true;return result;}
        finally {pair.close(complete);}
      }
      pair.close(false);
    }
    if (!inWindow() || Math.floor(world.stageElapsed)<nextSecond) return original.apply(this,args);
    nextSecond = Math.floor(world.stageElapsed) + 1;
    sampling = true;
    const pair=armTransfers();
    try {
      const result=instrumentFrame(() => original.apply(this,args));
      pair.between(); pendingPair=pair; return result;
    } finally {sampling=false; if(!pendingPair)pair.close(false);}
  }, installed);
  return {
    stop() {pendingPair?.close(false); pendingPair=undefined; installed.reverse().forEach(restore => restore()); installed.length = 0;},
    report() {return {frames, storage: [...storage.values()], rendered: [...rendered.values()],transferPairs};},
  };
}

export function summarizeStage17Submissions(study) {
  const {frames,storage,passFrames} = study;
  if (!frames.length) throw Error('No steady stage-17 frame was sampled');
  const percentile = (values, rank) => {
    if (!values.length) return null;
    const sorted = values.slice().sort((a,b) => a-b);
    return sorted[Math.ceil(rank*sorted.length)-1];
  };
  const distribution = values => ({n:values.length,p50:percentile(values,.5),p95:percentile(values,.95)});
  const bindings = {}, passGpu = {}, passCalls = {}, passTriangles = {};
  let draws = 0, adjacent = 0, materialViews = 0, geometryViews = 0, unknownOwners = 0;
  for (const row of frames) {
    draws += row.draws;
    adjacent += row.adjacent;
    materialViews += row.materialViews;
    geometryViews += row.geometryMaterialViews;
    unknownOwners += row.unclassified;
    for (const [name, data] of Object.entries(row.bindings)) {
      const bucket = bindings[name] ??= {calls:0,comparable:0,same:0};
      for (const key of ['calls','comparable','same']) bucket[key] += data[key];
    }
  }
  for (const row of passFrames) {
    const gpuInFrame = new Map();
    for (const {label,ms} of row.gpu) gpuInFrame.set(label,(gpuInFrame.get(label) ?? 0)+ms);
    for (const [name,ms] of gpuInFrame) (passGpu[name] ??= []).push(ms);
    for (const [name,count] of Object.entries(row.calls)) (passCalls[name] ??= []).push(count);
    for (const [name,count] of Object.entries(row.triangles)) (passTriangles[name] ??= []).push(count);
  }
  const stats = object => Object.fromEntries(Object.entries(object).map(([key,list]) => [key,distribution(list)]));
  const streamKeys=['activeBytes','repeatedBytes','arrays','redundantArrays'];
  const instanceStreams=Object.fromEntries(streamKeys.map(key=>[key,distribution(frames.flatMap(frame=>
    frame.instanceStreams ? [frame.instanceStreams[key]] : []))]));
  const rendered = study.rendered ?? [];
  const workloadByPass = {};
  for (const part of rendered) {
    const totals = workloadByPass[part.pass] ??= {draws:0,triangles:0};
    totals.draws += part.draws;
    totals.triangles += part.triangles;
  }
  const transfers={pairs:0,calls:0,bytes:0,byStream:{}};
  for (const pair of study.transferPairs ?? []) {
    transfers.pairs++; transfers.calls+=pair.calls; transfers.bytes+=pair.bytes;
    for (const [name,counts] of Object.entries(pair.byStream)) {
      const sum=transfers.byStream[name]??={calls:0,bytes:0,identical:0,identicalBytes:0};
      for (const key of Object.keys(sum)) sum[key]+=counts[key];
    }
  }
  return {
    samples:frames.length, firstTick:frames[0].tick, lastTick:frames.at(-1).tick, draws, adjacent, unknownOwners,
    mismatchedDrawCounts:frames.filter(f => (f.apiDraws??f.draws)!==f.engineDraws).length,
    zeroWorkDraws:frames.reduce((sum,f)=>sum+(f.emptyDraws??0),0),
    drawsPerSample:distribution(frames.map(f=>f.draws)), uniqueMaterialViewSum:materialViews,
    uniqueGeometryMaterialViewSum:geometryViews, bindings, workloadByPass, instanceStreams, transfers,
    topDrawSources:[...rendered].sort((a,b)=>b.draws-a.draws).slice(0,12),
    topTriangleSources:[...rendered].sort((a,b)=>b.triangles-a.triangles).slice(0,12),
    storage:storage.map(({key,count,ms,maxMs,firstTick,lastTick,observedOwners}) =>
      ({key,count,ms,maxMs,firstTick,lastTick,observedOwners})).sort((a,b)=>b.count-a.count),
    hardwareGPU:{timer:study.timer,disjoint:study.disjoint,discarded:study.discarded,
      passMs:stats(passGpu),callsWhenPresent:stats(passCalls),trianglesWhenPresent:stats(passTriangles)},
  };
}
