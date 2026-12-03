import type {Object3D} from 'three';

export const terrainSurface={
 char:'char-traversable-ground',
 campaign:'campaign-traversable-ground',
 endless:'endless-traversable-ground',
 cliff:'char-solid-cliff-faces',
} as const;

export function pickSurfaces(root:Object3D,includeCliffs:boolean){
 const surfaces:Object3D[]=[];
 root.traverseVisible(object=>{
  const name=object.name;
  if(name===terrainSurface.char||name===terrainSurface.campaign||name===terrainSurface.endless||
     (includeCliffs&&name===terrainSurface.cliff))surfaces.push(object);
 });
 return surfaces;
}
