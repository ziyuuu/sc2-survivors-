import * as THREE from 'three';
import {HeroBasicEffects,type GunSegment,type VisualFlight} from '../hero-basic-effects';
export type {VisualFlight} from '../hero-basic-effects';

/** The upgrade pass tracks its own gun segments and Raynor's burning core. */
export class ApprovedGunEffects extends HeroBasicEffects {
 override readonly segments=new Map<string,GunSegment>();
 private approvedCoreMaterial?:THREE.Material|THREE.Material[];
 private burning=false;
 useFlights(flights:VisualFlight[]){this.visualFlights=flights;}
 /** Only the requested III–V red upgrade uses an animated burning surface; body and gun feedback stay original. */
 useBurningCore(material:THREE.Material|null){this.approvedCoreMaterial??=this.cores.material;this.cores.material=material??this.approvedCoreMaterial;this.burning=!!material;}
 dimensions(){const matrix=new THREE.Matrix4(),scale=new THREE.Vector3(),segments=[...this.segments.values()];return {cores:segments.map((p,i)=>{this.cores.getMatrixAt(i,matrix);scale.setFromMatrixScale(matrix);return {hero:p.hero,rank:p.rank,diameter:Number((.07*scale.x).toFixed(4)),length:Number(scale.y.toFixed(4)),red:p.red};}),casings:this.stats.casings,burningCore:this.burning,muzzleImpactSource:'approved-HeroBasicEffects-20261003'};}
 override reset(){
  this.useBurningCore(null);
  this.segments.clear();
  super.reset();
 }
}
