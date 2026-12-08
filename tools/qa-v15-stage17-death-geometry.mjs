/** Measure the contribution of two original death models at one unchanged game
 * state. The omitted-model frames exist only inside this QA measurement. */
export async function measureDeathGeometry(view, world, blocks = 12, identityBind = false) {
  if (!Number.isInteger(blocks) || blocks < 1 || blocks > 32) throw new RangeError('Invalid GPU sample count');
  const renderer = view.renderer;
  const gl = renderer.getContext();
  const bind = identityBind ? globalThis.qaStage17PoseBind : null;
  if (identityBind && !bind) throw new Error('Missing pose bind experiment at program creation');
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!timer || gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) {
    throw new Error('Expected an available, idle WebGL2 GPU timer');
  }
  const tick = world.tick;
  const seconds = world.stageElapsed;
  const camera = [...view.camera.matrixWorld.elements];
  const objects = new Set();
  const counts = {};
  const parts = [];
  for (const key of ['zergling.death', 'roach.death']) {
    const batch = view.gpu.get(key);
    counts[key] = batch?.count ?? 0;
    for (const mesh of batch?.allMeshes ?? []) objects.add(mesh);
    for (const [index,mesh] of (batch?.meshes ?? batch?.allMeshes ?? []).entries()) {
      const members = new Set([mesh]);
      if (batch.apparitionMeshes?.[index]) members.add(batch.apparitionMeshes[index]);
      parts.push({key,index,members});
    }
  }
  if (!Object.values(counts).some(count => count > 0)) {
    throw new Error('Neither original death model has a live instance');
  }
  const draw = renderer.renderBufferDirect;
  const local = Object.getOwnPropertyDescriptor(renderer, 'renderBufferDirect');
  let omit = false;
  let selected = objects;
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  const samples = [];
  let queryActive = false;
  function setMode(mask) {
    omit = mask;
    bind?.set(gl,mask);
  }
  function present() {
    view.renderScene(true);
    if (renderer.getRenderTarget() !== null) throw new Error('Expected final canvas');
    return {draws:view.displayedFrame.calls, triangles:view.displayedFrame.triangles};
  }
  function pixels(mask, data) {
    setMode(mask);
    const workload = present();
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return workload;
  }
  function difference(a, b) {
    let total = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== b[i] || a[i+1] !== b[i+1] || a[i+2] !== b[i+2] || a[i+3] !== b[i+3]) total++;
    }
    return total;
  }
  let restoredPixels, changedPixels;
  let bindAudit;
  const visibleParts = [];
  try {
    if (!bind) renderer.renderBufferDirect = function (...args) {
      if (!omit || !selected.has(args[4])) return draw.apply(this, args);
    };
    try {
      // These readbacks drain the queue before timing and verify a reversible,
      // visible intervention. All issued draws below share one tick and camera.
      const before = new Uint8Array(width * height * 4);
      const comparison = new Uint8Array(before.length);
      const originalWork = pixels(false, before);
      if (bind) bindAudit = {original:bind.audit(gl,present)};
      pixels(true, comparison);
      changedPixels = difference(before, comparison);
      if (bind) {
        bindAudit.simplified = bind.audit(gl,present);
        if (!bindAudit.simplified.simplifiedDraws ||
            bindAudit.simplified.identityDraws !== bindAudit.original.identityDraws ||
            bindAudit.simplified.simplifiedDraws !== bindAudit.simplified.identityDraws) {
          throw new Error('Could not verify the shader path on all measured identity-bind draws');
        }
      }
      for (const {key,index,members} of bind ? [] : parts) {
        selected = members;
        const reduced = pixels(true, comparison);
        visibleParts.push({key,index, changedPixels:difference(before, comparison),
          removedDraws:originalWork.draws-reduced.draws, removedTriangles:originalWork.triangles-reduced.triangles});
      }
      selected = objects;
      pixels(false, comparison);
      restoredPixels = difference(before, comparison);
      if (restoredPixels) throw new Error('Visible canvas did not recover after restoring the draws');
      for (let block = 0; block < blocks; block++) {
        const roles = ['full', bind ? 'simplified' : 'omitted', 'repeat'];
        for (let index = 0; index < 3; index++) {
          const role = roles[(block+index) % 3];
          const query = gl.createQuery();
          if (!query) throw new Error('Could not allocate a GPU timer');
          const row = {block, role, query};
          samples.push(row);
          setMode(role === 'omitted' || role === 'simplified');
          gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          queryActive = true;
          Object.assign(row, present());
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          queryActive = false;
        }
      }
      setMode(false);
      present();
      if (tick !== world.tick || camera.some((value, index) => value !== view.camera.matrixWorld.elements[index])) {
        throw new Error('Game or camera changed within the fixed-state draws');
      }
      gl.flush();
    } finally {
      if (queryActive) gl.endQuery(timer.TIME_ELAPSED_EXT);
      if (!bind) {
        if (local) Object.defineProperty(renderer, 'renderBufferDirect', local);
        else delete renderer.renderBufferDirect;
      }
      if (omit && !gl.isContextLost()) { setMode(false);view.renderScene(true); }
    }
    const start = performance.now();
    for (;;) {
      if (gl.isContextLost() || gl.getParameter(timer.GPU_DISJOINT_EXT)) throw new Error('GPU timer became disjoint');
      if (samples.every(({query}) => gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE))) break;
      if (performance.now()-start > 12000) throw new Error('GPU results did not complete in 12 seconds');
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    const rows = samples.map(({query, ...row}) => ({
      ...row, ms:gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6,
    }));
    return {tick, seconds, counts, width, height, blocks, changedPixels, restoredPixels, visibleParts, bindAudit, rows};
  } finally {
    for (const {query} of samples) gl.deleteQuery(query);
  }
}

export function summarizeDeathGeometry(result) {
  const {rows, blocks, ...scope} = result;
  const differences = [], repeatDifferences = [];
  const comparisonRole = result.bindAudit ? 'simplified' : 'omitted';
  const byRole = {full:[], [comparisonRole]:[], repeat:[]};
  let full, omitted;
  for (let index = 0; index < blocks; index++) {
    const group = Object.fromEntries(rows.filter(row => row.block === index).map(row => [row.role,row]));
    for (const role of Object.keys(byRole)) {
      const row = group[role];
      if (!row || !(row.ms > 0) || !Number.isFinite(row.ms)) throw new Error('Missing GPU measurement for '+role);
      byRole[role].push(row.ms);
    }
    full ??= group.full;
    omitted ??= group[comparisonRole];
    for (const row of [group.full, group.repeat, group[comparisonRole]]) {
      const reference = row.role === comparisonRole ? omitted : full;
      if (row.draws !== reference.draws || row.triangles !== reference.triangles) throw new Error('Drawing workload drifted');
    }
    differences.push((group.full.ms+group.repeat.ms)/2 - group[comparisonRole].ms);
    repeatDifferences.push(Math.abs(group.full.ms-group.repeat.ms));
  }
  if (result.bindAudit) {
    if (full.draws !== omitted.draws || full.triangles !== omitted.triangles) throw new Error('Shader trial changed the geometry');
  } else if (!(full.draws > omitted.draws && full.triangles > omitted.triangles)) throw new Error('No drawn geometry was removed');
  function percentile(values, fraction) {
    const ordered = [...values].sort((a,b) => a-b);
    if (fraction === .5) return (ordered[Math.floor((ordered.length-1)/2)] + ordered[Math.floor(ordered.length/2)]) / 2;
    return ordered[Math.ceil(fraction * ordered.length)-1];
  }
  return {...scope, blocks, queries:rows.length, fullDraws:full.draws, [comparisonRole+'Draws']:omitted.draws,
    fullTriangles:full.triangles, [comparisonRole+'Triangles']:omitted.triangles,
    medianMs:Object.fromEntries(Object.entries(byRole).map(([role,values]) => [role,percentile(values,.5)])),
    pairedSavingMs:percentile(differences,.5), fasterBlocks:differences.filter(ms => ms>0).length,
    repeatNoiseP95Ms:percentile(repeatDifferences,.95)};
}
