import {Vector3,type Bone,type SkinnedMesh} from 'three';
import type {UnitShader} from './unit-pose-shader';

// Source rigs use both semantic joint names and mirrored numbered chains. Match a
// single branch, including its descendants, across every material of the body.
export function limbRoot(bones:readonly Bone[]){
 const candidates=[/^Bone_Leg_Front_L01$|^Bone_Leg[ _]?Left[ _]?Rear$/i,/^(bone_)?(ForeArmL|ForeArmLft|ArmFore_L|ForarmL)$/i,/^BoneStockL01$/i,
  /^BoneFrontLeg_L01$|^Bone_Leg_Front_L$|^BoneLegLBk01$/i,/^WingLBone02$|^Bone_wingfront_L01$/i,
  /^Bone_Claw_L01$|^Bone_Arm_L$|^BoneArmL$|^Bone_ClawL$/i,
  /^Bone0*14mirrored$|^Bone0*14\(mirrored\)$/i,/^Bone0*6mirrored$|^Bone0*6\(mirrored\)$/i,
  /^Bone0*1mirrored|^Bone0*1\(mirrored\)/i,/^Bone\d+(mirrored|\(mirrored\))/i,/^Bone_LegCalf_L$|^Tail04$/i];
 for(const re of candidates){const root=bones.find(b=>re.test(b.name));if(root)return root;}
}

// Sample one real distal vertex so a severed foot or blade lies on the terrain
// with its original length, even when the break happens high above the ground.
export function limbTip(meshes:readonly SkinnedMesh[],root:Bone){
 const branch=new Set<Bone>();root.traverse(b=>branch.add(b as Bone));
 const pivot=root.getWorldPosition(new Vector3()),v=new Vector3();
 let length=0,tip:{attachment:Bone;offset:Vector3}|undefined;
 for(const mesh of meshes){
  const pos=mesh.geometry.getAttribute('position'),weights=mesh.geometry.getAttribute('skinWeight'),idx=mesh.geometry.getAttribute('skinIndex');
  for(let i=0;i<pos.count;i++){
   let best=.49,bone:Bone|undefined;
   for(let k=0;k<4;k++){const w=weights.getComponent(i,k),b=mesh.skeleton.bones[idx.getComponent(i,k)];if(w>best&&branch.has(b)){bone=b;best=w;}}
   if(!bone)continue;
   mesh.getVertexPosition(i,v);v.applyMatrix4(mesh.matrixWorld);
   const d=v.distanceToSquared(pivot);if(d<=length)continue;
   length=d;tip={attachment:bone,offset:bone.worldToLocal(v.clone())};
  }
 }
 return tip;
}

/** Distances are measured on the authored mesh in bind space. The same scalar
 * clips the frozen limb, its living counterpart, and both shadow/depth passes. */
export function limbCoordinates(mesh:SkinnedMesh,root:Bone|undefined){
 if(!root)return;
 const index=mesh.skeleton.bones.indexOf(root);if(index<0)return;
 const localRoot=new Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[index].clone().invert()).applyMatrix4(mesh.bindMatrix.clone().invert());
 const branch=new Set<number>();root.traverse(b=>{const i=mesh.skeleton.bones.indexOf(b as Bone);if(i>=0)branch.add(i);});
 const pos=mesh.geometry.getAttribute('position'),weights=mesh.geometry.getAttribute('skinWeight'),indices=mesh.geometry.getAttribute('skinIndex');
 const selected=new Float32Array(pos.count),reach=new Float32Array(pos.count),v=new Vector3();let max=0;
 for(let i=0;i<pos.count;i++){
  for(let j=0;j<4;j++)if(branch.has(indices.getComponent(i,j)))selected[i]+=weights.getComponent(i,j);
  if(selected[i]>.1){reach[i]=v.fromBufferAttribute(pos,i).distanceTo(localRoot);if(selected[i]>.5)max=Math.max(max,reach[i]);}
 }
 if(!max)return;
 for(let i=0;i<selected.length;i++)selected[i]*=.22+.78*Math.min(1,reach[i]/max);
 return selected;
}

// The Zerg rigs have no independent turret yaw. Reuse that instance channel,
// retaining the standard attribute budget even for dual-UV elite materials.
export function compileLimb(shader:UnitShader){
 shader.vertexShader=shader.vertexShader.replace('attribute vec2 unitTurret;','attribute vec3 unitTurret;')
  .replace('float s=unitAimTier.x,','float s=abs(unitAimTier.x)>1.5?0.:unitAimTier.x,')
  .replace('#include <common>','#include <common>\nvarying float limbCoordinate;flat varying float woundCode;')
  .replace('#include <project_vertex>','limbCoordinate=unitTurret.z;woundCode=unitAimTier.x;\n#include <project_vertex>');
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float limbCoordinate;flat varying float woundCode;')
  .replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
   if(woundCode < -1.5 && limbCoordinate <= .13)discard;
   if(woundCode >= 2.){
    float cut=floor((woundCode-2.)/32.);
    if(cut>0. && limbCoordinate>.13+.87*(cut-1.)/80.)discard;
   }`);
}
