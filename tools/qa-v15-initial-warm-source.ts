import * as THREE from 'three';

type Batch = {meshes: THREE.InstancedMesh[]; roots: THREE.Object3D[]; weight: number};
type Run = {
  draw: (meshes: THREE.InstancedMesh[], roots: THREE.Object3D[]) => Promise<void>;
  check: () => void;
  yieldFrame?: () => Promise<void>;
};
type InstanceState = {
  parent: THREE.Object3D | null;
  matrix: Float32Array;
  color: THREE.InstancedBufferAttribute | null;
  colorValue?: Float32Array;
  count: number;
  visible: boolean;
};

function drawGroups(node: THREE.Object3D) {
  const {material, geometry} = node as THREE.Mesh;
  if (Array.isArray(material)) return geometry.groups.filter(group => material[group.materialIndex ?? 0]?.visible).length;
  return material?.visible ? 1 : 0;
}

function rootWeight(root: THREE.Object3D) {
  let count = 0;
  root.traverseVisible(node => {
    if (node instanceof THREE.Mesh || node instanceof THREE.Points || node instanceof THREE.Line || node instanceof THREE.Sprite) {
      count += drawGroups(node);
    }
  });
  return Math.max(1, count);
}

function nextFrame() {
  return new Promise<void>(resolve => {
    const id = requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
    const timer = setTimeout(() => { cancelAnimationFrame(id); resolve(); }, 50);
  });
}

function restoreOrder(parent: THREE.Object3D, order: THREE.Object3D[]) {
  // The stock draw already restored membership. Keep any children owned by
  // other work in their current slots, and never reattach a removed node.
  const remaining = order.filter(node => node.parent === parent);
  const known = new Set(remaining);
  let index = 0;
  for (let i = 0; i < parent.children.length; i++) {
    if (known.has(parent.children[i])) parent.children[i] = remaining[index++];
  }
}

function restoreInstances(states: Map<THREE.InstancedMesh, InstanceState>) {
  for (const [mesh, state] of states) {
    if (mesh.parent !== state.parent) continue;
    mesh.count = state.count;
    mesh.visible = state.visible;
    if (state.matrix.some((value, i) => mesh.instanceMatrix.array[i] !== value)) {
      mesh.instanceMatrix.array.set(state.matrix, 0);
      mesh.instanceMatrix.needsUpdate = true;
    }
    const {color, colorValue} = state;
    mesh.instanceColor = color;
    if (color && colorValue?.some((value, i) => color.array[i] !== value)) {
      color.array.set(colorValue, 0);
      color.needsUpdate = true;
    }
  }
}

/** Split the initial staging draw while leaving each object's stock pass sequence intact. */
export async function prewarmInitialSceneBatches(meshes: THREE.InstancedMesh[], roots: THREE.Object3D[], run: Run) {
  const originals = new Set<THREE.Object3D>(meshes);
  const nested = meshes.some(mesh => {
    for (let parent = mesh.parent; parent; parent = parent.parent) if (originals.has(parent)) return true;
    return false;
  });
  if (nested || originals.size !== meshes.length || roots.some(root => root.parent || originals.has(root)) ||
      new Set(roots).size !== roots.length) return false;

  const batches: Batch[] = [];
  const add = (weight: number) => {
    let batch = batches.at(-1);
    if (!batch || batch.weight + weight > 8) {
      batch = {meshes: [], roots: [], weight: 0};
      batches.push(batch);
    }
    batch.weight += weight;
    return batch;
  };
  for (const mesh of meshes) add(Math.max(1, drawGroups(mesh))).meshes.push(mesh);
  for (const root of roots) add(rootWeight(root)).roots.push(root);
  if (batches.length < 2) return false;

  // Snapshots live only for this invocation. Each subject is moved by the
  // existing renderer in its own batch, once. Restore order without reparenting.
  const parents = new Map<THREE.Object3D, {order: THREE.Object3D[]; moved: THREE.InstancedMesh[]}>();
  const states = new Map<THREE.InstancedMesh, InstanceState>();
  for (const mesh of meshes) {
    const parent = mesh.parent, color = mesh.instanceColor;
    if (parent) {
      let row = parents.get(parent);
      if (!row) {
        row = {order: [...parent.children], moved: []};
        parents.set(parent, row);
      }
      row.moved.push(mesh);
    }
    states.set(mesh, {parent, matrix: new Float32Array(mesh.instanceMatrix.array.subarray(0, 16)), color,
      colorValue: color ? new Float32Array(color.array.subarray(0, 3)) : undefined, count: mesh.count, visible: mesh.visible});
  }
  const yieldFrame = run.yieldFrame ?? nextFrame;
  try {
    for (const [index, batch] of batches.entries()) {
      run.check();
      const touched = new Set(batch.meshes.map(mesh => states.get(mesh)!.parent));
      try { await run.draw(batch.meshes, batch.roots); }
      finally { for (const parent of touched) if (parent) restoreOrder(parent, parents.get(parent)!.order); }
      run.check();
      if (index + 1 < batches.length) await yieldFrame();
    }
    for (const [parent, {order, moved}] of parents) {
      // The original successful draw appends its subjects in traversal order.
      restoreOrder(parent, [...order.filter(node => !originals.has(node)), ...moved]);
    }
    return true;
  } catch (error) {
    restoreInstances(states);
    throw error;
  }
}
