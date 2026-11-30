import {Vector3} from 'three';
import {boneMatrices,sourceRandom} from './timeline';
import type {SourceEffectDefinition,SourceEmitter,SourcePhase} from './types';

type Influence=[bone:number,weight:number,x:number,y:number,z:number];
type Surface={vertices:Influence[][];triangles:[number,number,number,number][]};

/** Choose one source triangle by area, then sample its animated surface at birth. */
export function meshEmissionPoint(def:SourceEffectDefinition,p:SourceEmitter,phase:SourcePhase,seed:number){
 const surface=p.emissionSurface as unknown as Surface;
 const faces=surface.triangles,total=faces[faces.length-1][3],choice=sourceRandom(seed,1)*total;
 const [a,b,c]=faces.find(f=>f[3]>=choice)??faces[faces.length-1];
 const radial=Math.sqrt(sourceRandom(seed,2)),split=sourceRandom(seed,3);
 const bary=[1-radial,radial*(1-split),radial*split];
 const pose=boneMatrices(def,phase),point=new Vector3(),vertex=new Vector3();
 for(const [i,index] of [a,b,c].entries())for(const [bone,weight,x,y,z] of surface.vertices[index]){
  vertex.set(x,y,z).applyMatrix4(pose[bone]);
  point.addScaledVector(vertex,bary[i]*weight);
 }
 return point.applyMatrix4(pose[p.bone].clone().invert());
}
