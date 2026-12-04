// Isolated candidate. Install on the bound QA view before the initial load.
export function installInitialPrewarmBatches(view, {budget = 8, yieldFrame, split = true} = {}) {
  if (!view || typeof view.prewarmBatches !== 'function' || !Number.isInteger(budget) || budget < 1) {
    throw Error('Invalid initial prewarm probe');
  }
  const descriptor = Object.getOwnPropertyDescriptor(view, 'prewarmBatches');
  const original = view.prewarmBatches;
  const records = [], windows = [];
  const yieldToPage = yieldFrame ?? (() => new Promise(resolve => {
    const id = requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
    const timer = setTimeout(() => { cancelAnimationFrame(id); resolve(); }, 50);
  }));
  function groups(node) {
    if (Array.isArray(node.material)) {
      return node.geometry.groups.filter(group => node.material[group.materialIndex]?.visible).length;
    }
    return node.material?.visible ? 1 : 0;
  }
  function rootWeight(root) {
    let count = 0;
    root.traverseVisible(node => {
      if (node.isMesh || node.isPoints || node.isLine || node.isSprite) {
        count += groups(node);
      }
    });
    return Math.max(1, count);
  }

  async function grouped(meshes) {
    const roots = [...[...this.podTemplates.values(), ...this.podBirthTemplates.values(), ...this.podDeathTemplates.values()]
      .map(gltf => gltf.scene), this.hiveTemplate, this.hiveDeathTemplate].filter(Boolean);
    const originalMeshes = new Set(meshes);
    const nested = meshes.some(mesh => {
      for (let parent = mesh.parent; parent; parent = parent.parent) if (originalMeshes.has(parent)) return true;
      return false;
    });
    if (nested || originalMeshes.size !== meshes.length || roots.some(root => root.parent || originalMeshes.has(root)) ||
      new Set(roots).size !== roots.length) {
      records.push({fallback: 'overlapping-inputs'});
      return original.call(this, meshes, true, []);
    }
    const entries = [...meshes.map(node => ({node, weight: Math.max(1, groups(node)), mesh: true})),
      ...roots.map(node => ({node, weight: rootWeight(node), mesh: false}))];
    const batches = [];
    for (const entry of entries) {
      let batch = batches.at(-1);
      if (!batch || batch.weight + entry.weight > budget) {
        batch = {meshes: [], roots: [], weight: 0};
        batches.push(batch);
      }
      batch.weight += entry.weight;
      (entry.mesh ? batch.meshes : batch.roots).push(entry.node);
    }
    if (batches.length < 2) {
      records.push({fallback: 'single-batch'});
      return original.call(this, meshes, true, []);
    }
    const parents = new Map(), states = new Map();
    for (const mesh of meshes) {
      const parent = mesh.parent, color = mesh.instanceColor;
      if (parent && !parents.has(parent)) parents.set(parent, [...parent.children]);
      states.set(mesh, {parent, matrix: mesh.instanceMatrix.array.slice(0, 16), color,
        colorValue: color?.array.slice(0, 3), count: mesh.count, visible: mesh.visible});
    }
    function restoreOrder(parent, order) {
      // Rearrange only the original, still-parented siblings. New children and
      // context-loss removals remain owned by the renderer.
      const remaining = order.filter(node => node.parent === parent), known = new Set(remaining);
      let index = 0;
      for (let i = 0; i < parent.children.length; i++) {
        if (known.has(parent.children[i])) parent.children[i] = remaining[index++];
      }
    }
    function restoreCancelledMeshState() {
      for (const [mesh, state] of states) {
        if (mesh.parent !== state.parent) continue;
        mesh.count = state.count;
        mesh.visible = state.visible;
        if (state.matrix.some((value, i) => mesh.instanceMatrix.array[i] !== value)) {
          mesh.instanceMatrix.array.set(state.matrix, 0);
          mesh.instanceMatrix.needsUpdate = true;
        }
        mesh.instanceColor = state.color;
        if (state.colorValue?.some((value, i) => state.color.array[i] !== value)) {
          state.color.array.set(state.colorValue, 0);
          state.color.needsUpdate = true;
        }
      }
    }
    const epoch = this.contextEpoch, control = this.preparationControl;
    const check = () => {
      if (this.contextEpoch !== epoch || this.renderer.getContext().isContextLost()) throw Error('画面资源已失效，请重试');
      if (!this.entryPreparation || this.preparationControl !== control || control?.cancelled?.()) throw Error('战场准备已取消');
    };
    try {
      for (const [index, batch] of batches.entries()) {
        check();
        const start = performance.now();
        // Stock helper owns the 1×1 target, contact pass and reattachment.
        try { await original.call(this, batch.meshes, false, batch.roots); }
        finally {
          const touched = new Set(batch.meshes.map(mesh => states.get(mesh).parent));
          for (const parent of touched) if (parent) restoreOrder(parent, parents.get(parent));
        }
        records.push({index, weight: batch.weight, meshes: batch.meshes.length, roots: batch.roots.length,
          start, end: performance.now()});
        check();
        if (index + 1 < batches.length) await yieldToPage();
      }
      // Match the stock successful reattachment order, including append order
      // after any unaffected siblings. Between batches keep the input order.
      for (const [parent, order] of parents) {
        const stockAppend = meshes.filter(mesh => states.get(mesh).parent === parent);
        restoreOrder(parent, [...order.filter(node => !originalMeshes.has(node)), ...stockAppend]);
      }
    } catch (error) {
      restoreCancelledMeshState();
      throw error;
    }
  }

  async function prewarm(meshes, includeTemplates, extraRoots = []) {
    if (!includeTemplates || !this.entryPreparation || this.initialAssetsLoaded || extraRoots.length) {
      return original.call(this, meshes, includeTemplates, extraRoots);
    }
    const window = {start: performance.now(), meshes: meshes.length, end: null};
    windows.push(window);
    try {
      if (split) return await grouped.call(this, meshes);
      return await original.call(this, meshes, includeTemplates, extraRoots);
    } finally { window.end = performance.now(); }
  }

  Object.defineProperty(view, 'prewarmBatches', {configurable: true, writable: true, value: prewarm});
  return () => {
    if (descriptor) Object.defineProperty(view, 'prewarmBatches', descriptor);
    else delete view.prewarmBatches;
    return {windows, batches: records};
  };
}
