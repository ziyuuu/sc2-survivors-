import type {Bone} from 'three';

// Source joints shared by the distal attachment and its skinned wet surface.
const filmBones:Record<string,readonly [string,string]>={
   zergling:['BoneStockL03','BoneStockR03'],hydralisk:['HandLft','HandRt'],
   ultralisk:['Bone_ForeArmL','Bone_ForeArmR'],aberration:['Bone17mirrored','Bone17'],
   queen:['Bone_ClawL','Bone_ClawR'],baneling:['BoneSack02','BoneSack04'],
  };
export function plagueJoints(profile:string|undefined,bones:readonly Bone[]){
 const family=profile?.replace(/^elite\./,'').split('.')[0];
 return family&&!profile?.endsWith('.death')?filmBones[family]?.map(name=>bones.find(b=>b.name.replace(/[()]/g,'')===name)):undefined;
}
