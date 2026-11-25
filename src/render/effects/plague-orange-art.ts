import * as THREE from 'three';
import type {Entity} from '../../simulation/types';
import type {AnimatedBatch} from '../units/animated-batch';
import {DISPLACEMENT_LAYER,displacementFrame} from './source/displacement';

const vertex=`
 attribute vec4 liquid;varying vec2 st;varying vec4 v;
 void main(){st=uv;v=liquid;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}
`;
// Both passes sample the same wisps, so exposed ground outside the mist stays sharp.
const mist=`
 varying vec2 st;varying vec4 v;uniform sampler2D smoke;uniform sampler2D vapor;
 float wisps(vec2 uv){
  vec2 q=uv-.5;
  q.y+=.10*sin(4.8*q.x+v.y)*cos(3.14*q.y);
  vec2 curl=vec2(.08*cos(v.y+q.y*5.),.08*sin(v.y+q.x*6.));
  float a=texture2D(smoke,clamp(q*.86+.5+curl,0.,1.)).a;
  float b=texture2D(smoke,clamp(vec2(-q.y,q.x)*.93+.5-curl,0.,1.)).a;
  float fade=1.-smoothstep(.21,.52,length(q)+.036*sin(8.*q.x+v.y)*cos(6.*q.y-v.y));
  // NewSmoke01 is an 8-by-8 SC2 sequence. Use one billow from its second row.
  float frame=v.y*1.5;
  vec2 local=clamp(q*.92+.5+curl*.34,.01,.99);
  vec2 cell=vec2(mod(floor(frame),8.),6.),next=vec2(mod(cell.x+1.,8.),6.);
  vec4 puff=mix(texture2D(vapor,(cell+local)/8.),texture2D(vapor,(next+local)/8.),fract(frame));
  float cloud=puff.a*clamp(sqrt(max(0.,puff.r))*2.4,0.,1.);
  return clamp((a*.70+b*.46+cloud*.44)*fade,0.,1.);
 }`;
const pigment=mist+`
 uniform sampler2D blood;
 void main(){
  vec3 ink;float alpha;
  if(v.x<1.5){
   vec2 p=st*2.-1.;float up=st.y;
   vec4 relief=texture2D(blood,vec2(.009,.514)+st*vec2(.477,.467));
   float body;
   if(v.x<.5){
    float lip=.38*exp(-pow((up-.19)/.16,2.));
    float load=.5+.5*cos(up*6.28+v.y*6.283);
    float radius=.12+.41*up*up+lip+.21*load+.12*(1.-v.z);
    float bend=.15*sin(up*4.2+v.y*6.283)*sin(up*3.14159);
    body=abs(p.x-bend)/radius;
    alpha=(1.-smoothstep(.74,1.12,body))*smoothstep(.02,.18,up);
   }else{
    float bulge=.41+.24*(1.-up)+.06*relief.r;
    body=length(vec2(p.x/bulge,(p.y+.10)*1.04));
    alpha=1.-smoothstep(.86,1.,body);
   }
   float flash=exp(-65.*pow(p.x+.12+.08*sin(4.*up+v.y),2.))*(.35+.65*up);
   ink=mix(vec3(.016,.004,.026),vec3(.157,.048,.19),.29*relief.a+.60*clamp(body,0.,1.));
   ink+=vec3(.38,.23,.45)*flash*(.4+.6*relief.a);
   alpha*=v.w;
  }else{
   float w=wisps(st);
   ink=mix(vec3(.042,.017,.068),vec3(.35,.17,.48),smoothstep(.16,.67,w));
   alpha=(1.-exp(-w*1.9))*.84*v.w;
  }
  if(alpha<.016)discard;
  gl_FragColor=vec4(ink,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
const field=mist+`
 uniform vec2 viewport;uniform sampler2D sceneDepth;
 void main(){
  if(gl_FragCoord.z>texture2D(sceneDepth,gl_FragCoord.xy/viewport).r+.000001)discard;
  float w=wisps(st);
  if(w<.035)discard;
  vec2 curl=vec2(wisps(st+vec2(.047,0.))-wisps(st-vec2(.047,0.)),
                 wisps(st+vec2(0.,.047))-wisps(st-vec2(0.,.047)));
  vec2 shift=(vec2(curl.y,-curl.x)*1.20+vec2(sin(v.y+st.y*4.),cos(st.x*5.-v.y))*.53)*w;
  gl_FragColor=vec4(clamp(shift,vec2(-.9),vec2(.9))*v.z/viewport,0.,0.);
 }`;

function batch(scene:THREE.Scene,material:THREE.ShaderMaterial,capacity:number,name:string){
 const geo=new THREE.PlaneGeometry(1,1);
 const data=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage);
 geo.setAttribute('liquid',data);
 const mesh=new THREE.InstancedMesh(geo,material,capacity);
 mesh.name=name;mesh.renderOrder=4;mesh.count=0;mesh.frustumCulled=false;
 mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.userData.visualRole='effect';scene.add(mesh);
 return {mesh,data};
}
type Batch=ReturnType<typeof batch>;
const socketKeys=['OilLeft','OilRight','OilTail','OilFringeL','OilFringeR'];
type Action=Parameters<AnimatedBatch['weaponAt']>[0];

export class PlagueOrangeArt{
 private blood={value:null as THREE.Texture|null};
 private smoke={value:null as THREE.Texture|null};
 private beauty:Batch;private field:Batch;
 private vapor={value:null as THREE.Texture|null};
 private cameraNormal=new THREE.Vector3();private cameraUp=new THREE.Vector3();
 private matrix=new THREE.Matrix4();private along=new THREE.Vector3();private across=new THREE.Vector3();private normal=new THREE.Vector3();
 private release=new WeakMap<Entity,{cycle:number;point:THREE.Vector3}[]>();
 private time=0;private refract=false;
 readonly counts={queen:0,threads:0,drops:0,larvae:0,wisps:0,refractions:0};
 constructor(scene:THREE.Scene){
  this.beauty=batch(scene,new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:pigment,uniforms:{blood:this.blood,smoke:this.smoke,vapor:this.vapor},transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true}),64,'plague-orange-fluid');
  this.field=batch(scene,new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:field,uniforms:{smoke:this.smoke,vapor:this.vapor,viewport:displacementFrame.size,sceneDepth:displacementFrame.depth},depthTest:false,depthWrite:false,transparent:true,side:THREE.DoubleSide,forceSinglePass:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,toneMapped:false}),48,'plague-larval-refraction');
  this.field.mesh.layers.set(DISPLACEMENT_LAYER);this.field.mesh.userData.displacement=true;
 }
 reset(){this.release=new WeakMap();this.beauty.mesh.count=this.field.mesh.count=0;}
 begin(time:number,camera:THREE.Camera,blood:THREE.Texture|undefined,smoke:THREE.Texture|undefined,vapor:THREE.Texture|undefined,refract:boolean){
  if(time<this.time)this.reset();this.time=time;this.refract=refract;
  this.blood.value=blood??null;this.smoke.value=smoke??null;this.vapor.value=vapor??null;
  this.cameraNormal.set(0,0,1).applyQuaternion(camera.quaternion);this.cameraUp.set(0,1,0).applyQuaternion(camera.quaternion);
  this.beauty.mesh.count=this.field.mesh.count=0;
  this.counts.queen=this.counts.threads=this.counts.drops=this.counts.larvae=this.counts.wisps=this.counts.refractions=0;
 }
 private sprite(b:Batch,from:THREE.Vector3,to:THREE.Vector3,width:number,kind:number,phase:number,power:number,alpha:number){
  const i=b.mesh.count;if(i>=b.data.count)return;
  this.along.subVectors(to,from);
  const length=this.along.length();if(length<.001)return;
  this.along.divideScalar(length);this.across.crossVectors(this.along,this.cameraNormal);
  if(this.across.lengthSq()<.0001)this.across.crossVectors(this.cameraUp,this.cameraNormal);
  this.across.normalize();this.normal.crossVectors(this.across,this.along);
  this.matrix.makeBasis(this.across.multiplyScalar(width),this.along.multiplyScalar(length),this.normal);
  this.matrix.setPosition((from.x+to.x)/2,(from.y+to.y)/2,(from.z+to.z)/2);
  b.mesh.setMatrixAt(i,this.matrix);b.data.setXYZW(i,kind,phase,power,alpha);b.mesh.count++;
 }
 queen(u:Entity,model:AnimatedBatch,action:Action,seconds:number,once:boolean,pos:THREE.Vector3,yaw:number,scale:number){
  if(!this.blood.value)return;
  const clip=model.actions[action];if(!clip)return;
  const releases=this.release.get(u)??[];this.release.set(u,releases);this.counts.queen++;
  const axis=new THREE.Vector3(0,1,0),h=model.bodyHeight*scale;
  for(const [i,key] of socketKeys.entries()){
   if(!model.weaponTracks.has(clip.name+':'+key))continue;
   const sampleTime=once?seconds:seconds%clip.duration;
   const mouth=model.weaponAt(action,sampleTime,key).multiplyScalar(scale).applyAxisAngle(axis,yaw).add(pos);
   const clock=this.time/(1.52+i*.16)+i*.39,cycle=Math.floor(clock),phase=clock-cycle;
   const run=u.velocity,clearance=Math.max(.04,mouth.y-pos.y),reach=Math.min(h*.53,clearance*.69);
   const filled=THREE.MathUtils.smoothstep(phase,0,.71);
   const remaining=1-THREE.MathUtils.smoothstep(phase,.71,1);
   const extension=reach*(.31+.69*filled*remaining);
   const end=mouth.clone();end.y-=extension;
   end.x-=run.x*.053*phase;end.z-=run.z*.053*phase;
   this.sprite(this.beauty,end,mouth,h*(.48+.09*remaining),0,phase,filled,.98);this.counts.threads++;
   if(phase<.71){
    releases[i]={cycle,point:end};
   }else{
    if(releases[i]?.cycle!==cycle){
     const released=mouth.clone();released.y-=reach;
     releases[i]={cycle,point:released};
    }
    const t=(phase-.71)/.29,base=releases[i].point;
    for(let j=0;j<2;j++){
     const f=Math.max(0,t-j*.19),size=h*(j?.095:.168);
     const at=base.clone();at.y-=clearance*(.60*f*f+.10*f);at.x+=j*.05*scale;
     if(at.y<=pos.y+.015||j&&t<.19)continue;
     this.sprite(this.beauty,at.clone().addScaledVector(axis,-size*.6),at.clone().addScaledVector(axis,size*.6),size*1.12,1,clock,0,1);this.counts.drops++;
    }
   }
  }
 }
 larva(u:Entity,model:AnimatedBatch,action:Action,seconds:number,once:boolean,pos:THREE.Vector3,bodyYaw:number,scale:number){
  const clip=model.actions[action]??model.actions.idle;
  if(!this.smoke.value||!this.vapor.value||!clip)return;this.counts.larvae++;
  const sampleAction=model.actions[action]?action:'idle',sampleTime=once?seconds:seconds%clip.duration;
  const keys=['MistLeft','MistRight'];
  if(!keys.every(key=>model.weaponTracks.has(clip.name+':'+key)))return;
  const center=model.weaponAt(sampleAction,sampleTime,keys[0]).lerp(model.weaponAt(sampleAction,sampleTime,keys[1]),.5);
  center.multiplyScalar(scale).applyAxisAngle(THREE.Object3D.DEFAULT_UP,bodyYaw).add(pos);
  const radius=Math.max(.49,model.bodyRadius*scale),height=model.bodyHeight*scale;
  const pulse=Math.max(0,1-Math.max(0,this.time-u.lastShotAt)/.32);
  const breath=this.time*1.35+u.id*2.19;
  const swirl=.22*Math.sin(breath),extent=1-.11*pulse;
  // Four overlapping banks straddle the thorax. Opposite pairs share a radius,
  // so a turn or a lunge can never leave all of the mist behind the unit.
  for(let i=0;i<4;i++){
   const angle=bodyYaw+Math.PI*(.22+i*.5)+swirl;
   const phase=breath+i*1.83;
   const bank=center.clone();
   const spread=radius*(.76+.065*Math.sin(breath+(i%2)*2.4))*extent;
   bank.x+=Math.sin(angle)*spread;
   bank.z+=Math.cos(angle)*spread;
   bank.y+=height*(.13+.12*Math.sin(phase))+.06;
   const size=radius*(1.86+.16*Math.cos(phase));
   const bottom=bank.clone().addScaledVector(this.cameraUp,-size*.56);
   const top=bank.clone().addScaledVector(this.cameraUp,size*.56);
   this.sprite(this.beauty,bottom,top,size*1.16,2,phase,0,.64);this.counts.wisps++;
   if(this.refract){this.sprite(this.field,bottom,top,size*1.16,2,phase,10+5*pulse,1);this.counts.refractions++;}
  }
 }
 finish(){for(const b of [this.beauty,this.field]){b.mesh.visible=b.mesh.count>0;if(b.mesh.visible){b.mesh.instanceMatrix.needsUpdate=true;b.data.needsUpdate=true;}}}
}
