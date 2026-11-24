import * as THREE from 'three';
import {commitInstances,uploadActive} from '../units/instance-updates';
import type {Entity,Point} from '../../simulation/types';
import {recentFluid} from '../../simulation/combat/evolution-presentation';
import {rank,type EvolutionState} from '../../simulation/combat/evolution-state';

const capacity=512,trailCapacity=320,trailLife=2.35;
const vertexShader=`
 attribute vec4 fluidLayer;
 varying vec2 point;
 varying vec4 layer;
 void main(){
  point=uv*2.-1.; layer=fluidLayer;
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`;
const fragmentShader=`
 uniform sampler2D originalBlood;
 uniform float hasBlood;
 varying vec2 point;
 varying vec4 layer;
 void main(){
  float kind=layer.x,phase=layer.y,seed=layer.z,opacity=layer.w;
  vec2 p=point;
  if(hasBlood<.5)discard;
  float alpha=opacity;
  vec3 ink;
  if(kind<.5){
   // The translucent fringe and separated droplets come from the same SC2 organic impact atlas.
   vec2 uv=p*.5+.5;
   vec4 smear=texture2D(originalBlood,vec2(.009+.477*uv.x,.514+.467*uv.y));
   ink=mix(vec3(.038,.067,.048),vec3(.18,.28,.16),smear.r);
   alpha*=smear.a*.78;
  }else{
   // A single authored lobe of SC2's blood impact sheet. Its alpha supplies the
   // branching outline and detached droplets; there is no radial footprint.
   if(hasBlood<.5)discard;
   vec2 uv=p*.5+.5;
   float draw=kind<1.5?1.+.11*phase:1.;
   uv=(uv-.5)*draw+.5;
   if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)discard;
   vec4 blood=texture2D(originalBlood,vec2(.009+.477*uv.x,.514+.467*uv.y));
   float wet=smoothstep(.06,.66,blood.a);
   ink=mix(vec3(.079,.006,.014),vec3(.33,.022,.041),wet*.63+clamp(blood.r,0.,.37));
   alpha*=blood.a*(kind<1.5?.80:.97);
  }
  if(alpha<.015)discard;
  gl_FragColor=vec4(ink,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

type Stamp={x:number;y:number;z:number;width:number;length:number;angle:number;born:number;seed:number;air:boolean};
const transform=new THREE.Object3D();
export class EvolutionFluids{
 private mesh:THREE.InstancedMesh;
 private blood={value:null as THREE.Texture|null};
 private hasBlood={value:0};
 private layer:THREE.InstancedBufferAttribute;
 private history:Stamp[]=[];
 private cursor=0;
 private last=new WeakMap<Entity,Stamp>();
 private time=0;
 private counts={trail:0,recover:0,reserve:0,rupture:0};
 constructor(scene:THREE.Scene){
  const geometry=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2);
  this.layer=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('fluidLayer',this.layer);
  this.mesh=new THREE.InstancedMesh(geometry,new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{originalBlood:this.blood,hasBlood:this.hasBlood},
   transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),capacity);
  this.mesh.name='evolution-fluids';this.mesh.userData.visualRole='effect';this.mesh.renderOrder=2;
  this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.count=0;this.mesh.visible=false;this.mesh.frustumCulled=false;scene.add(this.mesh);
 }
 reset(){this.history.length=0;this.cursor=0;this.last=new WeakMap();this.begin(0);}
 begin(time:number,texture?:THREE.Texture){this.time=time;this.blood.value=texture??null;this.hasBlood.value=texture?1:0;this.mesh.count=0;this.counts={trail:0,recover:0,reserve:0,rupture:0};}
 private patch(kind:number,x:number,y:number,z:number,angle:number,width:number,length:number,phase:number,seed:number,opacity:number){
  const i=this.mesh.count;if(i>=capacity||opacity<=.01)return false;
  transform.position.set(x,y,z);transform.rotation.set(0,angle,0);transform.scale.set(width,1,length);transform.updateMatrix();
  this.mesh.setMatrixAt(i,transform.matrix);this.layer.setXYZW(i,kind,phase,seed,opacity);this.mesh.count++;return true;
 }
 body(s:EvolutionState,u:Entity,x:number,y:number,z:number,angle:number,halfWidth:number){
  const body=u.evolution;if(!body||u.temporary||u.heroId)return;
  const width=Math.max(.38,Math.min(1.35,halfWidth)),air=u.flying;
  const mucus=rank(s,'W02');
  if(mucus&&body.moveUntil>this.time&&Math.hypot(u.velocity.x,u.velocity.z)>.08){
   const old=this.last.get(u),elapsed=old?this.time-old.born:Infinity;
   const distance=old?Math.hypot(x-old.x,z-old.z):0;
   if(!old||elapsed>.10&&(distance>.32||elapsed>.38&&distance>.12)){
    // A teleport or renewed movement starts a new patch, without a line back to the old location.
    const joint=!!old&&elapsed<.6&&distance<2&&Math.abs(y-old.y)<.65;
    const stamp={x,y,z,width:width*(air?.46:.68+.06*mucus),length:width*.80,
     angle:joint?Math.atan2(x-old.x,z-old.z):angle,born:this.time,seed:(u.id+this.cursor)*.47,air};
    this.last.set(u,stamp);
    this.history[this.cursor]={...stamp,x:joint?(x+old.x)/2:x,z:joint?(z+old.z)/2:z,length:stamp.length+(joint?distance*.5:0)};
    this.cursor=(this.cursor+1)%trailCapacity;
   }
  }
  const moments=recentFluid(u),age=this.time-(moments?.recover??-Infinity);
  if(!air&&rank(s,'W04')&&age>=0&&age<.85){
   const radius=width*1.00+.25,phase=(this.time*.94+u.id*.13)%1;
   if(this.patch(1,x+Math.cos(angle)*width*.21,y+.055,z-Math.sin(angle)*width*.21,
    angle+u.id*.61,radius*1.11,radius*.88,phase,u.id,.91*(1-age/.85)))this.counts.recover++;
  }
  if(body.reserve>0)this.counts.reserve++;
 }
 rupture(x:number,y:number,z:number,radius:number,phase:number,seed:number){
  const size=Math.min(1.75,radius*.48)*(.62+phase*.38);
  if(this.patch(2,x,y+.065,z,seed,size,size*.82,phase,seed,Math.min(1,phase*10)*(1-phase)))this.counts.rupture++;
 }
 end(ground:(p:Point)=>number,visible:(p:Point)=>boolean){
  for(const stamp of this.history){
   const age=this.time-stamp.born,life=stamp.air?1:trailLife;
   if(age<0||age>=life||!visible(stamp))continue;
   const y=stamp.air?stamp.y-age*.68:ground(stamp)+.045;
   if(this.patch(0,stamp.x,y,stamp.z,stamp.angle,stamp.width,stamp.length,age/life,stamp.seed,(1-age/life)**.72))this.counts.trail++;
  }
  commitInstances(this.mesh,this.mesh.count);uploadActive(this.layer,this.mesh.count);
 }
 report(){return {...this.counts};}
}
