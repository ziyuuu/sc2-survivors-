import type {InstancedMesh} from 'three';

/** Effect batches replace their mesh on growth. Only a live mesh can reuse its warm-up. */
export class WarmedEffectMeshes extends Set<InstancedMesh> {
 private readonly onDispose = ({target}: {target: InstancedMesh}) => { this.delete(target); };

 constructor() { super(); }

 override add(mesh: InstancedMesh): this {
  if (!this.has(mesh)) mesh.addEventListener('dispose', this.onDispose);
  return super.add(mesh);
 }

 override delete(mesh: InstancedMesh): boolean {
  if (!super.delete(mesh)) return false;
  mesh.removeEventListener('dispose', this.onDispose);
  return true;
 }

 override clear(): void {
  for (const mesh of this) mesh.removeEventListener('dispose', this.onDispose);
  super.clear();
 }
}
