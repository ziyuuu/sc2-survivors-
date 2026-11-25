import * as THREE from 'three';
import type {AnimatedBatch} from '../units/animated-batch';
import type {Entity,VisualEvent} from '../../simulation/types';
import type {World} from '../../simulation/world';
import type {WeaponFlight} from '../../simulation/combat/weapon-flight';
import {swarmFormal} from '../../simulation/combat/zerg-swarm-state';
import {rank,type PlagueState} from '../../simulation/combat/plague-state';

type P={x:number;y:number;z:number};
type Action=Parameters<AnimatedBatch['weaponAt']>[0];
const palettes={fast:0xb33b42,heavy:0x963745,scythe:0xa3b575,volatile:0xd38141};
type Film=keyof typeof palettes;
const kinds=Object.keys(palettes) as Film[];
const tints=kinds.map(k=>new THREE.Color(palettes[k]));

// A strip samples the original SC2 blood atlas. The host weapon supplies both ends
// and its direction; the coating has no independent trajectory or damage clock.
export const weaponFilmShader=`
 if(style>=6.){
  float kind=style-6.,x=st.x;
  float profile=sin(3.14159*(.045+.91*x)),wet=texture2D(atlas,vec2(.009,.514)+st*vec2(.477,.467)).r;
  float centre=.17*sin(x*5.6+age*9.)*profile;
  float width=(.15+.60*profile)*(.76+.24*grain);
  if(kind==2.)centre+=.30*profile;
  if(kind>=3.)width*=.67+.33*pow(cos(x*9.),2.);
  float across=(p.y-centre)/max(.01,width);
  float skin=(1.-smoothstep(.62,1.,abs(across)))*smoothstep(.0,.14,x)*(1.-smoothstep(.86,1.,x));
  float wetEdge=exp(-34.*pow(across-.32-.12*sin(x*8.),2.))*(.30+.70*grain);
  alpha=skin*(.48+.45*grain)*vMark.w;
  pigment=tint*(.31+wet*.60)+mix(tint,vec3(.91,.84,.62),.45)*(wetEdge*.68);
  if(kind>=3.)pigment=venomPigment(vec3(.44+wet*.55+wetEdge*.31),st,kind-2.,age*3.);
  rim=0.;
 }`;

type Write=(matrix:THREE.Matrix4,color:THREE.Color,style:number,age:number,opacity:number)=>void;
export class PlagueWeaponFilm{
 private cameraNormal=new THREE.Vector3();private axis=new THREE.Vector3();private up=new THREE.Vector3();private normal=new THREE.Vector3();
 private matrix=new THREE.Matrix4();private scale=new THREE.Vector3();private mid=new THREE.Vector3();
 private venomMask=0;private claws=false;private budget=0;private rounds=new Set<string>();
 readonly counts={blade:0,flight:0,windup:0,spray:0};
 constructor(private write:Write){}
 begin(state:PlagueState|undefined,camera:THREE.Camera,low:boolean){
  this.venomMask=state?(rank(state,'W03')?1:0)+(rank(state,'W04')?2:0)+(rank(state,'W05')?4:0):0;
  this.claws=!!state&&(!!rank(state,'W01')||!!rank(state,'W02'));
  this.cameraNormal.set(0,0,1).applyQuaternion(camera.quaternion);
  this.budget=low?40:100;this.rounds.clear();
  this.counts.blade=this.counts.flight=this.counts.windup=this.counts.spray=0;
 }
 private strip(kind:Film,a:P,b:P,width:number,age:number,alpha:number){
  if(this.budget<=0)return;
  this.axis.set(b.x-a.x,b.y-a.y,b.z-a.z);
  const length=this.axis.length();if(length<.006)return;
  this.axis.divideScalar(length);this.up.crossVectors(this.cameraNormal,this.axis);
  if(this.up.lengthSq()<.00001)return;
  this.up.normalize();this.normal.crossVectors(this.axis,this.up);
  this.mid.set((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5).addScaledVector(this.cameraNormal,.025);
  this.matrix.makeBasis(this.axis,this.up,this.normal).scale(this.scale.set(length,width,1)).setPosition(this.mid);
  const i=kinds.indexOf(kind);this.write(this.matrix,tints[i],6+(kind==='volatile'?2+this.venomMask:i),age,alpha);this.budget--;
 }
 body(w:World,u:Entity,model:AnimatedBatch,action:Action,seconds:number,interpolate:boolean,at:P,yaw:number,scale:number){
  if(u.team!=='player')return 0;
  const swelling=this.venomMask>0&&u.unitType==='baneling'&&u.windup>0&&u.windup<=.25&&u.pendingTarget!==null&&swarmFormal(w,u);
  const o=u.plagueOrigin,age=w.time-u.lastShotAt,kind=o?.melee;
  if(!swelling&&!(this.claws&&kind&&o.round===u.shotSequence&&age>=0&&age<(kind==='heavy'?.29:kind==='fast'?.16:.22)&&action.toLowerCase().includes('attack')))return 0;
  const style=swelling?2+this.venomMask:kind==='fast'?0:kind==='heavy'?1:2;
  const duration=kind==='heavy'?.29:kind==='fast'?.16:.22;
  const amount=swelling?1:1-THREE.MathUtils.smoothstep(age,duration*.55,duration);
  const materialCode=style*8+Math.max(1,Math.ceil(amount*8));
  const clip=model.actions[action];if(!clip||this.budget<2)return materialCode;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const socket=(side:string,time:number)=>{
   const track=model.weaponTracks.get(clip.name+':'+side);if(!track)return;
   const f=THREE.MathUtils.clamp(time/clip.duration,0,1)*(track.length-1),i=Math.floor(f);
   const p=track[i].clone();if(interpolate)p.lerp(track[Math.min(i+1,track.length-1)],f-i);
   return p.set(at.x+(p.x*cos+p.z*sin)*scale,at.y+p.y*scale,at.z+(p.z*cos-p.x*sin)*scale);
  };
  for(const side of ['L','R']){
   const tip=socket('FilmTip'+side,seconds),root=socket('FilmRoot'+side,seconds);if(!tip||!root)continue;
   if(swelling){this.strip('volatile',root,tip,.25*scale,w.time,.94);this.counts.windup++;continue;}
   if(!kind)continue;
   const breadth=kind==='heavy'?.27:kind==='fast'?.13:.17;
   root.lerp(tip,kind==='heavy'?.46:.56);
   this.strip(kind,root,tip,breadth*scale,age,1);
   const old=socket('FilmTip'+side,seconds-(kind==='fast'?.039:.063));
   if(old){const reach=tip.distanceTo(old),limit=scale*(kind==='heavy'?.72:.41);
    if(reach>limit)old.lerp(tip,1-limit/reach);
    if(kind==='heavy'&&age>.15)old.y-=.14*scale;
    this.strip(kind,old,tip,breadth*scale*.72,age,.72);
   }
   this.counts.blade++;
  }
  return materialCode;
 }
 private takeFlight(f:WeaponFlight){
  const u=f.source,o=u.plagueOrigin;
  if(!this.venomMask||!o?.venom||o.round!==u.shotSequence||!f.primary||f.lost||f.hop||f.zergDerived||f.zergVolley||f.sixSkill||f.doomsdayDerived||f.evolutionAmmo||this.rounds.has(f.attackId))return;
  this.rounds.add(f.attackId);this.counts.flight++;return this.venomMask;
 }
 nativeFlight(f:WeaponFlight){return this.takeFlight(f);}
 spriteFilm(f:WeaponFlight,age:number){
  const mask=this.takeFlight(f);return mask?-mask-Math.min(.99,age*2.5):0;
 }
 detonation(u:Entity|undefined,e:VisualEvent){
  const origin=u?.plagueOrigin;
  return e.kind==='attack'&&e.unitType==='baneling'&&origin?.venom==='volatile'&&origin.round===e.shotSequence?this.venomMask:0;
 }
 spray(u:Entity|undefined,e:VisualEvent,age:number){
  if(!this.venomMask||e.kind!=='attack'||e.unitType!=='viper'||age<0||age>=.23||u?.plagueOrigin?.venom!=='infective'||u.plagueOrigin.round!==e.shotSequence)return;
  this.counts.spray++;return this.venomMask;
 }
}
