// Install after binding the real renderer on a dedicated diagnostic round.
export function installInitialCoverage(view) {
  const renderer = view.renderer, gl = renderer.getContext();
  const undo = [];
  const traces = [];
  let arm = null, activeDraw = null;
  function wrap(owner, key, fn) {
    const descriptor = Object.getOwnPropertyDescriptor(owner, key), original = owner[key];
    if (typeof original !== 'function') throw Error('Coverage hook unavailable: ' + key);
    Object.defineProperty(owner, key, {configurable: true, writable: true, value: fn(original)});
    undo.push(() => {
      if (descriptor) Object.defineProperty(owner, key, descriptor);
      else delete owner[key];
    });
  }
  function identify(meshes) {
    const roots = [...this.podTemplates.values(), ...this.podBirthTemplates.values(), ...this.podDeathTemplates.values()].map(row => row.scene);
    if (this.hiveTemplate) roots.push(this.hiveTemplate);
    if (this.hiveDeathTemplate) roots.push(this.hiveDeathTemplate.scene);
    const keys = new Map(), subjects = {};
    function add(node, key) {
      if (keys.has(node)) throw Error('Overlapping initial warm-up subjects: ' + key);
      keys.set(node, key);
      subjects[key] = {name: node.name, type: node.type};
    }
    const visit = (node, key) => {
      if (node.isMesh || node.isLine || node.isPoints || node.isSprite) add(node, key);
      node.children.forEach((child, index) => visit(child, `${key}/${index}`));
    };
    meshes.forEach((mesh, index) => add(mesh, 'mesh/' + index));
    roots.forEach((root, index) => visit(root, 'root/' + index));
    return {keys, subjects};
  }
  const entry = typeof view.prewarmInitialScene === 'function' ? 'prewarmInitialScene' : 'prewarmBatches';
  wrap(view, entry, original => async function (...args) {
    const initial = this.entryPreparation && !this.initialAssetsLoaded && (entry === 'prewarmInitialScene' || args[1] === true);
    if (!initial || arm) return original.apply(this, args);
    const {keys, subjects} = identify.call(this, args[0]);
    const trace = {subjects, coverage: {}, total: {}, unclassified: 0, links: 0, textureInits: 0};
    traces.push(trace);
    arm = {keys, trace};
    try { return await original.apply(this, args); }
    finally { arm = null; }
  });
  wrap(renderer, 'renderBufferDirect', original => function (camera, scene, geometry, material, object, group) {
    if (!arm) return original.apply(this, arguments);
    const target = renderer.getRenderTarget();
    const name = target?.texture.name;
    const pass = name === 'posed-contact-depth-colour-unused' ? 'contact-depth' : name === 'ambient-contact-and-depth' ? 'contact-composite' :
      scene === null ? 'projected-shadow' : target?.width === 1 && target.height === 1 && !target.depthBuffer ? 'color' : 'other';
    const previous = activeDraw, draw = activeDraw = {calls: 0, elements: 0};
    try { return original.apply(this, arguments); }
    finally {
      activeDraw = previous;
      if (draw.calls) {
        const key = arm.keys.get(object);
        const total = arm.trace.total[pass] ??= {calls: 0, elements: 0};
        total.calls += draw.calls;
        total.elements += draw.elements;
        if (key && pass !== 'other' && pass !== 'contact-composite') {
          const slot = group ? `${group.materialIndex}/${group.start}/${group.count}` : 'whole';
          const id = [key, pass, slot].join('|');
          const coverage = arm.trace.coverage[id] ??= {calls: 0, elements: 0};
          coverage.calls += draw.calls;
          coverage.elements += draw.elements;
        } else if (pass !== 'contact-composite') arm.trace.unclassified += draw.calls;
      } else if (object.isBatchedMesh) arm.trace.unclassified++;
    }
  });
  for (const [key, count, instances] of [['drawArrays', 2], ['drawElements', 1],
    ['drawArraysInstanced', 2, 3], ['drawElementsInstanced', 1, 4]]) {
    wrap(gl, key, original => function (...args) {
      const result = original.apply(this, args), countDrawn = args[count], instanceCount = instances === undefined ? 1 : args[instances];
      if (arm && countDrawn > 0 && instanceCount > 0) {
        if (activeDraw) { activeDraw.calls++; activeDraw.elements += countDrawn * instanceCount; }
        else arm.trace.unclassified++;
      }
      return result;
    });
  }
  for (const [owner, key, field] of [[gl, 'linkProgram', 'links'], [renderer, 'initTexture', 'textureInits']]) {
    wrap(owner, key, original => function (...args) {
      if (arm) arm.trace[field]++;
      return original.apply(this, args);
    });
  }
  return () => {
    for (const restore of undo.reverse()) restore();
    if (arm || traces.length !== 1) throw Error('Expected exactly one completed initial coverage window');
    return traces[0];
  };
}

export function compareInitialCoverage(control, candidate) {
  const a = Object.keys(control.coverage), b = Object.keys(candidate.coverage);
  const onlyControl = a.filter(key => !Object.hasOwn(candidate.coverage, key));
  const onlyCandidate = b.filter(key => !Object.hasOwn(control.coverage, key));
  const changed = a.filter(key => Object.hasOwn(candidate.coverage, key) &&
    (control.coverage[key].calls !== candidate.coverage[key].calls || control.coverage[key].elements !== candidate.coverage[key].elements));
  const subjectsEqual = JSON.stringify(control.subjects) === JSON.stringify(candidate.subjects);
  const passes = ['color', 'contact-depth', 'projected-shadow'];
  const complete = [control, candidate].every(trace => !trace.unclassified && passes.every(pass => trace.total[pass]?.calls > 0));
  return {complete, subjectsEqual, onlyControl, onlyCandidate, changed,
    draws: [control.total, candidate.total], links: [control.links, candidate.links], textureInits: [control.textureInits, candidate.textureInits]};
}

// Timing results must come from a separate run. Copy pixels synchronously in
// the normal renderer's actual return frame, before the buffer is presented.
export function installInitialFrameWitness(view, world, ticks = [1]) {
  const remaining = new Set(ticks), captures = [], missed = [];
  const original = view.render, descriptor = Object.getOwnPropertyDescriptor(view, 'render');
  const canonical = value => JSON.stringify(value, (_, row) => {
    if (row instanceof Map) return {$map: [...row]};
    if (row instanceof Set) return {$set: [...row]};
    return row;
  });
  function render(...args) {
    const result = original.apply(this, args);
    if (world.phase !== 'battle' || world.stage !== 3 || world.paused || view.entryPreparation) return result;
    for (const tick of remaining) {
      if (world.tick < tick) continue;
      remaining.delete(tick);
      if (world.tick !== tick) { missed.push(tick); continue; }
      const {width, height} = view.canvas;
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const copy = canvas.getContext('2d', {willReadFrequently: true});
      copy.drawImage(view.canvas, 0, 0);
      const pixels = copy.getImageData(0, 0, width, height).data;
      const state = new TextEncoder().encode(canonical(world.captureRun()));
      captures.push({tick, width, height, alpha: args[1], png: canvas.toDataURL('image/png'),
        pixels: crypto.subtle.digest('SHA-256', pixels), world: crypto.subtle.digest('SHA-256', state)});
    }
    return result;
  }
  Object.defineProperty(view, 'render', {configurable: true, writable: true, value: render});
  return async () => {
    if (descriptor) Object.defineProperty(view, 'render', descriptor);
    else delete view.render;
    const hex = buffer => [...new Uint8Array(buffer)].map(value => value.toString(16).padStart(2, '0')).join('');
    return {missed: [...missed, ...remaining], captures: await Promise.all(captures.map(async ({pixels, world, ...row}) =>
      ({...row, pixels: hex(await pixels), world: hex(await world)})))};
  };
}

// Schedule the existing Return action in the first real inter-batch frame.
// This diagnostic uses a DOM click at a controlled boundary, then retries via the usual picker.
export function installInitialCancellation(view, ready, world) {
  const entry = view.prewarmInitialScene, draw = view.prewarmBatches;
  if (typeof entry !== 'function' || typeof draw !== 'function') throw Error('Expected the source candidate');
  const entryDescriptor = Object.getOwnPropertyDescriptor(view, 'prewarmInitialScene');
  const drawDescriptor = Object.getOwnPropertyDescriptor(view, 'prewarmBatches');
  let active = false, used = false, batches = 0, dispatched = false;
  const state = () => JSON.stringify({phase: world.phase, stage: world.stage, tick: world.tick, runId: world.runId, rng: world.rng});
  const instance = mesh => JSON.stringify([mesh.count, mesh.visible, [...mesh.instanceMatrix.array.slice(0, 16)],
    mesh.instanceColor ? [...mesh.instanceColor.array.slice(0, 3)] : null]);
  Object.defineProperty(view, 'prewarmBatches', {configurable: true, writable: true, value: async function (...args) {
    const result = await draw.apply(this, args);
    if (active && !args[1] && ++batches === 1) requestAnimationFrame(() => {
      const button = [...document.querySelectorAll('[data-action="flow-cancel"]')]
        .find(element => !element.disabled && element.getClientRects().length);
      if (active && ready.state.kind === 'load' && button) {
        dispatched = true;
        button.click();
      }
    });
    return result;
  }});
  Object.defineProperty(view, 'prewarmInitialScene', {configurable: true, writable: true, value: async function (meshes) {
    if (used) return entry.apply(this, arguments);
    used = active = true;
    const rows = meshes.map(mesh => ({mesh, parent: mesh.parent, instance: instance(mesh)}));
    const siblings = new Map(rows.filter(row => row.parent).map(row => [row.parent, [...row.parent.children]]));
    const roots = view.initialWarmRoots().map(root => ({root, parent: root.parent}));
    const before = state(), target = view.renderer.getRenderTarget();
    const position = view.camera.position.clone(), quaternion = view.camera.quaternion.clone();
    let failure = null;
    try { return await entry.apply(this, arguments); }
    catch (error) { failure = String(error); throw error; }
    finally {
      active = false;
      window.qaInitialCancellation = {dispatched, batches, failure, sameWorld: before === state(),
        restoredMeshStates: rows.every(row => row.mesh.parent === row.parent && instance(row.mesh) === row.instance),
        restoredOrder: [...siblings].every(([parent, children]) =>
          parent.children.length === children.length && children.every((node, i) => parent.children[i] === node)),
        restoredRoots: roots.every(row => row.root.parent === row.parent),
        restoredTarget: view.renderer.getRenderTarget() === target,
        restoredCamera: view.camera.position.equals(position) && view.camera.quaternion.equals(quaternion)};
    }
  }});
  return () => {
    for (const [name, descriptor] of [['prewarmInitialScene', entryDescriptor], ['prewarmBatches', drawDescriptor]]) {
      if (descriptor) Object.defineProperty(view, name, descriptor);
      else delete view[name];
    }
    return window.qaInitialCancellation;
  };
}
