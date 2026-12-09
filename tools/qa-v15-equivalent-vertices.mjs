import {prepareBindTrial, specializeIdentityBind} from './qa-v15-unit-bind-probe.mjs';

// A unit vertex may be reused only when every per-vertex input has the same bits.
// Keep the original index order, material groups, instance data and all buffers.
export function equivalentIndex(geometry) {
  const index = geometry.index;
  const vertices = geometry.attributes.position?.count;
  if (!index || !vertices || Object.values(geometry.morphAttributes).some(list => list.length)) return null;
  const columns = [];
  for (const attribute of Object.values(geometry.attributes)) {
    if (attribute.isInstancedBufferAttribute || attribute.data?.isInstancedInterleavedBuffer) continue;
    const interleaved = attribute.isInterleavedBufferAttribute;
    const array = interleaved ? attribute.data.array : attribute.array;
    if (!ArrayBuffer.isView(array) || attribute.count !== vertices) return null;
    const size = array.BYTES_PER_ELEMENT;
    columns.push({
      bytes: new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
      offset: interleaved ? attribute.offset * size : 0,
      stride: (interleaved ? attribute.data.stride : attribute.itemSize) * size,
      width: attribute.itemSize * size,
    });
  }
  const first = new Map();
  const remap = new Uint32Array(vertices);
  for (let i = 0; i < vertices; i++) {
    let key = '';
    for (const {bytes, offset, stride, width} of columns) {
      const start = offset + i * stride;
      key += String.fromCharCode(...bytes.subarray(start, start + width));
    }
    if (!first.has(key)) first.set(key, i);
    remap[i] = first.get(key);
  }
  if (first.size === vertices) return null;
  const replacement = index.clone();
  let changed = 0;
  for (let i = 0; i < index.count; i++) {
    const old = index.array[i], next = remap[old];
    if (next !== old) changed++;
    replacement.array[i] = next;
  }
  return changed ? {replacement, vertices, unique: first.size, changed} : null;
}

export async function sampleEquivalentVertices(page, strategy = 'indices') {
  return page.evaluate(([mapping, setup, specialize, measurement, strategy]) => {
    const makeMap = new Function('return (' + mapping + ')')();
    const bindSetup = new Function('return (' + setup + ')')();
    const bindShader = new Function('return (' + specialize + ')')();
    const measure = new Function('equivalentIndex','prepareBindTrial','specializeIdentityBind','return (' + measurement + ')')(makeMap,bindSetup,bindShader);
    return measure(window.qaView, window.qaWorld, strategy);
  }, [equivalentIndex.toString(), prepareBindTrial.toString(), specializeIdentityBind.toString(), measureEquivalentVertices.toString(), strategy]);
}

export async function measureEquivalentVertices(view, world, strategy) {
  const renderer = view.renderer, gl = renderer.getContext();
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!timer || gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) throw Error('No free GPU timer');
  const tick = world.tick, camera = view.camera.matrixWorld.toArray(), stage = world.stage;
  const replacements = new Map(), meshes = [];
  const residents = {};
  for (const entity of world.entities.values()) {
    const key = entity.team + (entity.hp > 0 ? 'Alive' : 'Defeated');
    residents[key] = (residents[key] ?? 0) + 1;
  }
  const prepareAt = performance.now();
  if (strategy !== 'indices' && strategy !== 'bind') throw Error('Unknown vertex trial');
  const binding = strategy === 'bind' ? prepareBindTrial(view,specializeIdentityBind) : null;
  if (!binding) for (const [family, batch] of view.gpu) {
    for (const mesh of batch.meshes) {
      if (!mesh.count || !mesh.visible || replacements.has(mesh.geometry)) continue;
      const match = equivalentIndex(mesh.geometry);
      if (!match) continue;
      replacements.set(mesh.geometry, {original: mesh.geometry.index, replacement: match.replacement});
      meshes.push({family, instances: mesh.count, vertices: match.vertices, unique: match.unique, changed: match.changed});
    }
  }
  const prepareMs = performance.now() - prepareAt;
  if (!meshes.length && !binding) throw Error('No active geometry contained exact vertex aliases');
  const set = optimized => {
    if (binding) { binding.set(optimized); return; }
    for (const [geometry, pair] of replacements) geometry.setIndex(optimized ? pair.replacement : pair.original);
  };
  const draw = () => {
    view.renderScene(true);
    if (renderer.getRenderTarget() !== null) throw Error('Expected the displayed canvas');
    return [view.displayedFrame.calls, view.displayedFrame.triangles];
  };
  // Check the native index buffer on the first real indexed draw per geometry.
  // This also catches a stale VAO silently drawing the old indices in both arms.
  const audit = (optimized = false) => {
    const seen = new Map();
    const direct = renderer.renderBufferDirect;
    const saved = new Map();
    let geometry, material;
    try {
      renderer.renderBufferDirect = function (...args) {
        const previous = geometry, lastMaterial = material;
        geometry = args[2]; material = args[3];
        try { return direct.apply(this, args); }
        finally { geometry = previous; material = lastMaterial; }
      };
      for (const name of ['drawElements','drawElementsInstanced']) {
        const original = gl[name];
        saved.set(name, original);
        gl[name] = function (...args) {
          if (binding && args[1] > 0 && binding.materials.has(material) && !seen.has(material)) {
            const program = gl.getParameter(gl.CURRENT_PROGRAM);
            const slot = gl.getUniformLocation(program,'unitBind');
            const matrix = slot && gl.getUniform(program,slot);
            if (optimized ? slot !== null : !(matrix?.length===16 && matrix.every((v,i)=>v===(i%5===0?1:0))))
              throw Error('The native program did not take the expected bind-matrix path');
            seen.set(material,program);
          }
          if (args[1] > 0 && replacements.has(geometry) && !seen.has(geometry)) {
            const handle = gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING);
            const expected = geometry.index.array;
            const actual = new expected.constructor(expected.length);
            if (!handle) throw Error('No native index buffer for the current draw');
            gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, actual);
            if (actual.some((value, i) => value !== expected[i])) throw Error('GPU index data mismatch');
            seen.set(geometry, handle);
          }
          return original.apply(this, args);
        };
      }
      const workload = draw();
      if (!seen.size) throw Error('No eligible primitive actually drew');
      return {seen, workload};
    } finally {
      for (const [name, method] of saved) gl[name] = method;
      renderer.renderBufferDirect = direct;
    }
  };
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  const pixels = () => {
    const data = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return data;
  };
  const differences = (a, b) => {
    let count = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== b[i] || a[i+1] !== b[i+1] || a[i+2] !== b[i+2] || a[i+3] !== b[i+3]) count++;
    }
    return count;
  };
  const samples = [];
  const quantile = (values, fraction) => {
    const sorted = [...values].sort((a,b) => a-b);
    return fraction === .5 ? (sorted[Math.floor((sorted.length-1)/2)] + sorted[Math.floor(sorted.length/2)])/2
      : sorted[Math.ceil(sorted.length*fraction)-1];
  };
  let active = false, workload, comparedBuffers, changedPixels, restoredPixels;
  try {
    try {
      const original = audit();
      workload = original.workload;
      if (!workload.every(x => Number.isFinite(x) && x > 0)) throw Error('No scene draws or triangles');
      const reference = pixels();
      if (!reference.some((value,i) => i%4 < 3 && value !== reference[i%4])) throw Error('Empty frame');
      set(true);
      const candidate = audit(true);
      comparedBuffers = candidate.seen.size;
      if (comparedBuffers !== original.seen.size || [...original.seen].some(([geometry, handle]) =>
        !candidate.seen.has(geometry) || candidate.seen.get(geometry) === handle)) throw Error('Expected independent native GL objects');
      changedPixels = differences(reference, pixels());
      set(false);
      draw();
      restoredPixels = differences(reference, pixels());
      if (restoredPixels || candidate.workload.some((v,i) => v !== workload[i]))
        throw Error('Image or geometry coverage changed: ' + JSON.stringify({changedPixels,restoredPixels,workload,candidate:candidate.workload}));
      if (changedPixels) return {strategy,stage,tick,width,height,residents,workload,prepareMs,meshes,
        ...(binding ? {comparedMaterials:comparedBuffers} : {comparedBuffers}),changedPixels,restoredPixels,
        passed:false,reason:'The replacement changed pixels in a stable reference frame'};
      // Each draw reactivates the original or replacement index equally. All
      // timing queries go out without a readback or a wait between the arms.
      for (let block = 0; block < 18; block++) {
        for (let order = 0; order < 3; order++) {
          const role = ['baseline','reuse','repeat'][(order+block)%3];
          set(role === 'reuse');
          const query = gl.createQuery();
          if (!query) throw Error('Cannot allocate GPU query');
          samples.push({role,block,query});
          gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          active = true;
          const current = draw();
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          active = false;
          if (current.some((v,i) => v !== workload[i])) throw Error('Draws or triangles changed within the comparison');
        }
      }
      if (tick !== world.tick || camera.some((v,i) => v !== view.camera.matrixWorld.elements[i])) throw Error('Frame moved');
    } finally {
      if (active) gl.endQuery(timer.TIME_ELAPSED_EXT);
      set(false);
      if (!gl.isContextLost()) draw();
    }
    gl.flush();
    const deadline = performance.now() + 20000;
    for (;;) {
      if (gl.isContextLost() || gl.getParameter(timer.GPU_DISJOINT_EXT)) throw Error('GPU timing invalidated');
      if (samples.every(s => gl.getQueryParameter(s.query, gl.QUERY_RESULT_AVAILABLE))) break;
      if (performance.now() >= deadline) throw Error('GPU query timeout');
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    const groups = Array.from({length:18},() => ({}));
    for (const {block,role,query} of samples) {
      const value=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
      if (!(value>0) || !Number.isFinite(value)) throw Error('Invalid GPU query result');
      groups[block][role]=value;
    }
    const saving = groups.map(g => (g.baseline+g.repeat)/2-g.reuse);
    const noise = groups.map(g => Math.abs(g.baseline-g.repeat));
    const fullMs = quantile(groups.map(g => (g.baseline+g.repeat)/2), .5);
    const savingMs = quantile(saving,.5), repeatP95Ms = quantile(noise,.95), faster = saving.filter(s => s>0).length;
    return {strategy,stage,tick,width,height,residents,workload,prepareMs,meshes,
      ...(binding ? {comparedMaterials:comparedBuffers} : {comparedBuffers}),changedPixels,restoredPixels,groups,fullMs,
      reuseMs:quantile(groups.map(g=>g.reuse),.5),savingMs,repeatP95Ms,faster,
      passed:savingMs>Math.max(fullMs*.1,repeatP95Ms) && faster >= 14};
  } finally {
    for (const {query} of samples) gl.deleteQuery(query);
  }
}
