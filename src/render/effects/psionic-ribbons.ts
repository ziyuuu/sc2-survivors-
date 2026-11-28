import * as THREE from 'three';

export type V=readonly [number,number,number];
export const plus=(p:V,x=0,y=0,z=0):V=>[p[0]+x,p[1]+y,p[2]+z];
export const mix=(a:V,b:V,t:number):V=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const CAP=49152;
const vertex=`attribute vec4 pigment;attribute float edge;varying vec4 ink;varying float side;void main(){ink=pigment;side=edge;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment=`varying vec4 ink;varying float side;void main(){float k=max(0.,1.-abs(side));float a=smoothstep(0.,.65,k);float hot=smoothstep(.42,.86,min(ink.r,min(ink.g,ink.b)));vec3 core=mix(ink.rgb,vec3(.83,.96,1.),hot*.23*pow(k,6.));gl_FragColor=vec4(core,ink.a*a);
#include <colorspace_fragment>
}`;
/** One camera-facing ribbon batch. The centre remains sharp while the coloured penumbra fades. */
export class PsiInk{
 private geo=new THREE.BufferGeometry();private positions=new Float32Array(CAP*3);private colours=new Float32Array(CAP*4);private edges=new Float32Array(CAP);
 private rgb=new THREE.Color();private eye=new THREE.Vector3();private offset=new THREE.Vector3();private tangent=new THREE.Vector3();private view=new THREE.Vector3();
 private right=new THREE.Vector3();private up=new THREE.Vector3();
 onScreen(p:V,x:number,y:number):V{return plus(p,this.right.x*x+this.up.x*y,this.right.y*x+this.up.y*y,this.right.z*x+this.up.z*y);}
 used=0;clipped=false;
 constructor(scene:THREE.Scene){
  for(const [name,array,size] of [['position',this.positions,3],['pigment',this.colours,4],['edge',this.edges,1]] as const)this.geo.setAttribute(name,new THREE.BufferAttribute(array,size).setUsage(THREE.DynamicDrawUsage));
  this.geo.setDrawRange(0,0);const mesh=new THREE.Mesh(this.geo,new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false}));
  mesh.frustumCulled=false;mesh.name='psionic-card-strokes';scene.add(mesh);
 }
 begin(camera:THREE.Camera){this.right.setFromMatrixColumn(camera.matrixWorld,0);this.up.setFromMatrixColumn(camera.matrixWorld,1);this.eye.setFromMatrixPosition(camera.matrixWorld);this.used=0;this.clipped=false;}
 finish(){this.geo.setDrawRange(0,this.used);for(const a of Object.values(this.geo.attributes)){const b=a as THREE.BufferAttribute;b.clearUpdateRanges();if(this.used){b.addUpdateRange(0,this.used*b.itemSize);b.needsUpdate=true;}}}
 private vertex(p:V,side:number,alpha:number){
  const i=this.used++;this.positions.set(p,i*3);this.colours[i*4]=this.rgb.r;this.colours[i*4+1]=this.rgb.g;this.colours[i*4+2]=this.rgb.b;this.colours[i*4+3]=alpha;this.edges[i]=side;
 }
 fillLoop(center:V,ring:readonly V[],tint:number,alpha:number){
  if(alpha<=.006||ring.length<3)return;
  if(this.used+(ring.length-1)*3>CAP){this.clipped=true;return;}
  this.rgb.setHex(tint);
  for(let i=1;i<ring.length;i++){this.vertex(center,0,alpha);this.vertex(ring[i-1],0,alpha);this.vertex(ring[i],0,alpha);}
 }
 stroke(points:readonly V[],width:number,tint:number,alpha=1){
  if(width<=0||alpha<=.006||points.length<2)return;
  this.rgb.setHex(tint);let prevA:V|undefined,prevB:V|undefined;
  for(let i=0;i<points.length;i++){
   const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
   this.tangent.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);this.view.set(this.eye.x-p[0],this.eye.y-p[1],this.eye.z-p[2]);this.offset.crossVectors(this.tangent,this.view).normalize().multiplyScalar(width*(i===0||i===points.length-1?.48:1));
   const l=plus(p,this.offset.x,this.offset.y,this.offset.z),r=plus(p,-this.offset.x,-this.offset.y,-this.offset.z);
   if(prevA&&prevB){if(this.used+6>CAP){this.clipped=true;return;}this.vertex(prevA,-1,alpha);this.vertex(prevB,1,alpha);this.vertex(l,-1,alpha);this.vertex(prevB,1,alpha);this.vertex(r,1,alpha);this.vertex(l,-1,alpha);}
   prevA=l;prevB=r;
  }
 }
 arc(p:V,r:number,start:number,sweep:number,width:number,c:number,a=1,rise=0,steps=14){
  const points:V[]=[];for(let i=0;i<=steps;i++){const t=i/steps,v=start+t*sweep;points.push(plus(p,Math.cos(v)*r,rise*Math.sin(Math.PI*t),Math.sin(v)*r));}this.stroke(points,width,c,a);
 }
 spark(a:V,b:V,width:number,c:number,alpha=1,bend=.18,phase=0){
  const dx=b[0]-a[0],dz=b[2]-a[2],d=Math.max(.001,Math.hypot(dx,dz));const points:V[]=[];
  for(let i=0;i<=5;i++){const t=i/5,k=Math.sin(t*Math.PI),s=Math.sin(i*7.3+phase)*bend*k;points.push(plus(mix(a,b,t),dz/d*s,k*bend*.6,-dx/d*s));}this.stroke(points,width,c,alpha);
 }
}
