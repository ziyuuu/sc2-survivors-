import * as THREE from 'three';
import {PLAGUE_FLUIDS,type Fluid} from '../../data/zerg-plague';
import type {Entity,Point} from '../../simulation/types';
import type {PlagueState,Receipt} from '../../simulation/combat/plague-state';
import type {SourceEffectRequest} from './source/types';
import {sourceSeed} from './source/timeline';
import {rank} from '../../simulation/combat/plague-state';
import {venomPigmentShader} from '../materials/plague-pigment';
import {PlagueOrangeArt} from './plague-orange-art';
import {PlagueWeaponFilm,weaponFilmShader} from './plague-weapon-film';
const order=Object.keys(PLAGUE_FLUIDS) as Fluid[];
const index=new Map(order.map((k,i)=>[k,i]));
const colors=new Map(order.map(k=>[k,new THREE.Color(PLAGUE_FLUIDS[k].color)]));
// Resolve shader selectors by fluid identity even when the design table is reordered.
const fluidCode=(fluid:Fluid)=>index.get(fluid)!.toFixed(1);
type Pose=Point&{y:number;radius:number;height:number};
const physicalWounds=new Set<Fluid>(['blood','notch','bruise','marrow','sickle','clamp','pin']);
const matrix=new THREE.Object3D();
const smoothFade=(progress:number)=>THREE.MathUtils.smoothstep(progress,.62,1);
const vertex=`attribute vec4 mark;varying vec4 vMark;varying vec3 tint;varying vec2 st;
void main(){vMark=mark;tint=instanceColor;st=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`;
const fragment=`uniform sampler2D atlas;varying vec4 vMark;varying vec3 tint;varying vec2 st;
${venomPigmentShader}
float organic(vec2 p){if(max(abs(p.x),abs(p.y))>1.)return 0.;return texture2D(atlas,vec2(.009,.514)+(p*.5+.5)*vec2(.477,.467)).a;}
void main(){vec2 p=st*2.-1.;float id=vMark.x,style=vMark.y,age=vMark.z;
 float a=atan(p.y,p.x),r=length(p),grain=organic(p*.93),v=0.,rim=0.;
 if(style<.5){float lobes=2.+mod(id,4.);float wave=.14*cos(a*lobes+id);v=organic(p*(1.23+wave));rim=smoothstep(.24,.74,abs(sin(a*lobes+r*4.+id)))*v;}
 else if(style<1.5){float side=p.y+.17*sin(p.x*3.6+age*5.);v=organic(vec2(p.x,side*2.4));rim=v*(1.-smoothstep(.01,.3,abs(side-.07)));}
 else if(style<2.5){float teeth=3.+mod(id,6.);float edge=.68+.07*sin(teeth*a+id)+.08*grain;v=(1.-smoothstep(.03,.21,abs(r-edge)))*(.25+.75*organic(p*.64));rim=v*(1.-smoothstep(.02,.14,abs(r-edge)));}
 else if(style<3.5){vec2 q=p;float lobes=3.+mod(id,3.);float fold=.23*cos(a*lobes+id);v=organic(q*(1.30+fold));rim=v*pow(max(0.,cos(a*lobes+r*3.)),4.);}
 else{vec2 q=vec2(p.x,p.y+.12*sin(p.x*7.+age*6.));v=organic(q)*(.46+.28*cos(13.*q.y+3.*q.x)+.26*grain);rim=v*pow(max(0.,cos(12.*q.y+3.*q.x)),6.);}
 bool groundMist=(id==14.||id==24.)&&style>1.5&&style<2.5;
 if(groundMist){vec2 drift=vec2(sin(age*2.+id),cos(age*1.7))*.12;float cloud=organic(p*1.05+drift)*.60+organic(p*1.30-drift)*.40;float fringe=1.-smoothstep(.60,.99,r);v=cloud*fringe;rim=v*(.5+.5*sin(3.*a+age))*fringe;}
 if(id==8.&&style>2.5){float scar=.76+.18*cos(3.*a+.55);v=organic(p/scar);rim=v*pow(.5+.5*cos(3.*a+r*4.),3.);}
 if(id==6.||id==0.){float vein=abs(p.x+.20*sin(p.y*5.+id));float slit=1.-smoothstep(.018,.105,vein);v=max(v*.68,slit*organic(p*.74));rim=max(rim,slit*v);}
 float alpha=clamp(v*vMark.w,0.,.91);
 vec3 pigment=mix(tint*.30,tint*1.45,clamp(grain*.82+rim*.71,0.,1.));
 if(groundMist){vec3 shade=id==24.?vec3(.105,.016,.025):vec3(.099,.078,.024);pigment=mix(shade,tint*.52,rim*grain);alpha*=.37;}
 if(id==35.&&style>4.5){float angle=atan(p.x,p.y+.8),reach=length(vec2(p.x,p.y+.8));float veins=pow(max(0.,cos(angle*(5.+2.*floor(age)))),4.);float frond=(1.-smoothstep(.28,.68,abs(angle)))*smoothstep(.04,.3,reach)*(1.-smoothstep(.6+veins*.5,1.35,reach));alpha=frond*(.45+.55*grain);pigment=mix(tint*.21,vec3(.75,.55,.18),veins*grain);}
 if(id==37.){float helix=pow(max(0.,cos(p.y*11.+(p.x>0.?1.:-1.)*2.)),4.);pigment=mix(tint*.28,vec3(.90,.67,.18),helix*.72+rim*.2);}
 // The blood atlas supplies the ragged edge and wet surface grain.
 if(id==${fluidCode('etch')}||id==${fluidCode('larval-etch')}){
  float pit=length(p*vec2(1.,1.20))+.105*sin(3.*a)+.08*grain;
  float crust=(1.-smoothstep(.07,.19,abs(pit-.63)))*smoothstep(-.8,-.12,cos(a+.5));
  alpha=crust*(.56+.44*grain)*vMark.w;
  pigment=mix(tint*.28,tint*1.45,smoothstep(.5,.69,pit));
 }else if(id==${fluidCode('resin')}){
  float bend=.20*sin(2.8*p.y+age*3.)+.13*p.y*p.y;
  float strand=min(abs(p.x-bend),abs(p.x+.26+.12*sin(p.y*3.2)) * 1.6);
  float gel=min(strand/(.06+.07*(p.y+.9)*(p.y+.9)),length((p-vec2(bend,-.62))*vec2(1.,.78))/.24);
  alpha=(1.-smoothstep(.6,1.1,gel))*(1.-smoothstep(.76,1.,abs(p.y)))*vMark.w;
  pigment=mix(tint*.37,tint*1.55,clamp(.34+grain*.38+.5*(1.-gel),0.,1.));
 }else if(id==${fluidCode('blight')}||id==${fluidCode('larval')}){
  float bound=.54+.19*cos(a*3.+.6)+.065*grain+.045*sin(age*5.);
  float sac=1.-smoothstep(bound-.12,bound+.035,r);
  alpha=sac*(.74+.26*grain)*vMark.w;
  pigment=tint*(.33+.68*grain+.45*pow(.5+.5*cos(3.*a+.6),3.));
  if(id==${fluidCode('blight')}){
   float depth=.5+.5*cos(3.*a+.8+r*5.-age*3.);
   pigment=mix(vec3(.027,.007,.045),tint*1.5,smoothstep(.22,.86,depth)*(.45+.55*grain));
  }
 }else if(id==${fluidCode('scald')}||id==${fluidCode('spore-scab')}){
  float tear=abs(p.y+.25*sin(4.*p.x)+.12*sin(9.*p.x));
  float crust=1.-smoothstep(.12,.31,tear+.10*grain);
  alpha=crust*(1.-smoothstep(.66,1.,abs(p.x)))*vMark.w;
  pigment=mix(tint*.26,tint*1.48,grain*.50+crust*.45);
 }else if(id==${fluidCode('sealant')}||id==${fluidCode('spore-bind')}){
  float arc=abs(abs(p.x+.12*sin(4.*p.y))-.24-.18*p.y);
  alpha=(1.-smoothstep(.025,.16,arc))*(1.-smoothstep(.54,.94,abs(p.y)))*vMark.w;
  pigment=tint*(.43+.92*grain);
 }else if(id==${fluidCode('blister')}||id==${fluidCode('spore-rot')}){
  vec2 q=p*(id==${fluidCode('blister')}?1.05:1.42);
  float blister=min(length(q-vec2(-.26,.14)),length((q-vec2(.24,-.16))*1.27));
  if(id==${fluidCode('spore-rot')})blister=min(blister,length(q-vec2(.47,.48))*1.7);
  float skin=.43+.04*sin(age*8.)-.07*grain;
  alpha=(1.-smoothstep(skin-.07,skin+.03,blister))*vMark.w;
  pigment=mix(tint*.25,tint*1.65,(.47+.53*grain)*(1.-smoothstep(.03,skin,blister)));
 }else if(id==${fluidCode('sediment')}){
  float drop=length(vec2(p.x*(1.6+.65*p.y),p.y+.12))+.08*(1.-grain);
  alpha=(1.-smoothstep(.54,.69,drop))*vMark.w;
  pigment=mix(tint*.18,tint*1.28,grain*(1.-.55*drop));
 }else if(id==${fluidCode('recurrent')}){
  float fissure=abs(r+.09*sin(3.*a+age*4.)-.54-.12*grain);
  alpha=(1.-smoothstep(.055,.17,fissure))*smoothstep(-.88,-.35,cos(3.*a+.2))*vMark.w;
  pigment=mix(tint*.17,tint*1.25,grain*(1.-2.*fissure));
 }else if(id==${fluidCode('black-gold')}){
  float film=length(vec2(p.x+.09*sin(4.*p.y+age),p.y*1.18))+.09*sin(3.*a+.3)+.075*(1.-grain);
  float edge=.79-.33*clamp(age/.67,0.,1.);
  vec4 smear=texture2D(atlas,vec2(.009,.514)+(p*.5+.5)*vec2(.477,.467));
  float relief=smoothstep(.035,.75,smear.r);
  float lit=.5+.5*cos(a-.6+relief*1.7);
  float foil=(1.-smoothstep(.012,.062,abs(film-edge+.044)))*(.14+.86*smoothstep(.3,.85,lit));
  float glint=pow(max(0.,1.-abs(p.x+p.y*.52+.12)*6.),3.)*grain;
  alpha=(1.-smoothstep(edge-.05,edge+.025,film))*(.90+.085*smear.a)*vMark.w;
  vec3 oil=vec3(.012,.009,.007)+vec3(.075,.061,.047)*relief+vec3(.16,.14,.11)*glint*lit;
  pigment=mix(oil,vec3(.76,.45,.072),foil*(.60+.4*grain)*smoothstep(.16,.73,lit+grain*.22));
  rim=0.;
 }
 if(style<6.&&(id==${fluidCode('blood')}||id==${fluidCode('notch')}||id==${fluidCode('bruise')}||id==${fluidCode('marrow')}||id==${fluidCode('sickle')}||id==${fluidCode('clamp')}||id==${fluidCode('pin')})){
  bool heavy=id==${fluidCode('bruise')}||id==${fluidCode('marrow')};
  bool paired=id==${fluidCode('blood')}||id==${fluidCode('notch')};
  bool puncture=id==${fluidCode('pin')};
  float channel=paired?min(abs(p.y-.18*p.x-.16),abs(p.y-.26*p.x+.22)):heavy?abs(p.y+.16*sin(p.x*3.)+.09*grain):abs(p.y+.42-.82*p.x*p.x);
  float width=heavy?.14:paired?.065:.082;
  float groove=puncture?length((p-vec2(.14,.02))*vec2(1.4,1.)):channel;
  float edge=1.-smoothstep(width,width+(heavy?.20:.085),groove+.036*(1.-grain));
  float fade=1.-smoothstep(.42,.93,abs(p.x));
  float bead=(id==${fluidCode('sickle')}||id==${fluidCode('marrow')})?exp(-19.*pow(p.x-.55*sin(age*6.),2.)):0.;
  alpha=edge*fade*(.66+.33*grain)*vMark.w;
  pigment=mix(tint*.19,tint*1.55,clamp(grain*.34+smoothstep(.01,width+.02,groove)*.62+bead*.35,0.,1.));
  // The debuff is a broken plate edge; the two wet cuts belong to the bleed.
  float relief=texture2D(atlas,vec2(.009,.514)+st*vec2(.477,.467)).r;
  if(id==${fluidCode('notch')}){
   float nick=abs(p.y+.05-.30*p.x+.15*sin(5.*p.x));
   float chipped=(1.-smoothstep(.035,.18,nick+grain*.05))*(1.-smoothstep(.29,.71,abs(p.x)));
   float fleck=style==3.&&age<.16?max(0.,1.-length((p-vec2(.42+age,.15+age))*vec2(1.,1.6))/.075):0.;
   alpha=max(chipped,fleck)*(.43+.49*grain)*vMark.w;
   pigment=mix(vec3(.033,.017,.012),vec3(.32,.235,.090),relief*.58+smoothstep(.04,.13,nick)*.35);
  }else if(id==${fluidCode('bruise')}){
   float d=length((p+vec2(.04*sin(p.y*5.),.09*cos(p.x*4.)))*vec2(1.14,1.62));
   alpha=(1.-smoothstep(.34,.75,d+.14*grain))*vMark.w*(.46+.43*grain);
   pigment=mix(vec3(.046,.016,.019),tint*.65,(.28+.50*relief)*smoothstep(.16,.67,d));
  }else if(id==${fluidCode('clamp')}){
   float hook=min(abs(p.y+.28-.55*p.x*p.x),abs(p.x+.16+.35*p.y));
   alpha=(1.-smoothstep(.028,.14,hook))*(1.-smoothstep(.32,.76,r))*(.40+.48*grain)*vMark.w;
   pigment=mix(tint*.13,tint*.74,relief);
  }else if(!puncture){
   alpha*=.63+.29*organic(p*1.17);
   pigment*=.65+.23*relief;
  }
  if(puncture)pigment=mix(vec3(.11,.095,.06),vec3(.80,.73,.48),smoothstep(.075,.16,groove));
  rim=0.;
 }
 ${weaponFilmShader}
 if(alpha<.025)discard;gl_FragColor=vec4(pigment+vec3(.13)*pow(rim,4.),alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export class PlagueViews{
 private mesh:THREE.InstancedMesh;private mark:THREE.InstancedBufferAttribute;
 private visible:(p:Point)=>boolean=()=>false;
 private poses=new Map<number,Pose>();private state?:PlagueState;private low=false;private epoch=-1;private cutoff=0;private count=0;private trails=0;
 readonly weapon=new PlagueWeaponFilm((m,color,style,age,alpha)=>{
  if(!this.mesh.visible||this.count>=640)return;
  const i=this.count++;this.mesh.setMatrixAt(i,m);this.mesh.setColorAt(i,color);this.mark.setXYZW(i,-1,style,age,alpha);
 });
 readonly orange:PlagueOrangeArt;
 constructor(scene:THREE.Scene){
  this.orange=new PlagueOrangeArt(scene);
  const shape=new THREE.PlaneGeometry(1,1);this.mark=new THREE.InstancedBufferAttribute(new Float32Array(640*4),4);shape.setAttribute('mark',this.mark);
  this.mesh=new THREE.InstancedMesh(shape,new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{atlas:{value:null}},transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1}),640);
  this.mesh.setColorAt(0,new THREE.Color(1,1,1));
  this.mesh.frustumCulled=false;this.mesh.count=0;this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.renderOrder=3;scene.add(this.mesh);
 }
 reset(s?:PlagueState){this.orange.reset();this.mesh.count=0;this.poses.clear();this.state=s;this.epoch=s?.tick??-1;this.cutoff=s?.receipts.at(-1)?.id??0;}
 begin(state:PlagueState|undefined,low:boolean,atlas:THREE.Texture|null|undefined,camera:THREE.Camera){
  this.weapon.begin(state&&atlas?state:undefined,camera,low);
  this.state=state;this.low=low;this.poses.clear();this.count=this.trails=0;this.mesh.visible=!!state&&!!atlas;
  (this.mesh.material as THREE.ShaderMaterial).uniforms.atlas.value=atlas;
  if(state&&state.tick<this.epoch)this.cutoff=state.receipts.at(-1)?.id??0;
  this.epoch=state?.tick??-1;
 }
 body(u:Entity,x:number,y:number,z:number,height:number,radius:number){this.poses.set(u.id,{x,y,z,height,radius});}
 private wound(pose:Pose,fluid:Fluid,target:number){
  const erosion=fluid==='pin'?this.state?.hosts[target]?.find(e=>e.stat==='armor')?.base:undefined;
  const slot=erosion??fluid;
  const angle=index.get(slot==='blood'?'notch':slot==='marrow'?'bruise':slot==='sickle'?'clamp':slot)!*2.4+.8;
  const ankle=fluid==='resin'||fluid==='spore-bind';
  return {x:pose.x+Math.cos(angle)*pose.radius*.35,z:pose.z+pose.radius*(ankle?.80:.48),y:pose.y+pose.height*(ankle?.45:.86)};
 }
 private stamp(f:Fluid,p:Point,y:number,width:number,length:number,angle:number,style:number,phase:number,opacity:number,ground=false){
  const i=this.count;if(i>=640||width<=0)return;
  if(physicalWounds.has(f)){width*=.75;length*=.75;}
  matrix.position.set(p.x,y,p.z);matrix.rotation.order='YXZ';matrix.rotation.set(ground?-Math.PI/2:-.79,angle,0,'YXZ');matrix.scale.set(width,length,1);matrix.updateMatrix();
  this.mesh.setMatrixAt(i,matrix.matrix);this.mesh.setColorAt(i,colors.get(f)!);this.mark.setXYZW(i,index.get(f)!,style,phase,opacity);this.count++;
 }
 end(ground:(p:Point)=>number,visible:(p:Point)=>boolean){
  this.visible=visible;const s=this.state;if(!s||!this.mesh.visible){this.mesh.count=0;return;}
  const now=s.tick/60,maxWounds=this.low?48:128,maxLinks=this.low?12:32;
  for(const f of s.fields.slice(-(this.low?16:32)))if(visible(f)){
   const trail=f.card==='N08',fluid=trail?rank(s,'N01')?'red-trail':'yellow-trail':f.card==='G09'?'shell-acid':'coagulum';
   const p=trail?{x:(f.from.x+f.x)/2,z:(f.from.z+f.z)/2}:f;
   this.stamp(fluid,p,ground(p)+.07,trail?1.3:2*f.radius,trail?Math.hypot(f.x-f.from.x,f.z-f.from.z)+.4:2*f.radius,trail?Math.atan2(f.x-f.from.x,f.z-f.from.z):0,trail?4:2,now,.79,true);
  }
  // Stamp the active beat over its own wound, after the persistent marks.
  const beats:Receipt[]=[];
  // The base wound is aggregated per host and fluid. For the replaced beat reserve
  // its patch for the oil film until the film starts to recede.
  const oilWounds=new Map<number,Set<Fluid>>();
  const mist:Point[]=[];
  for(const e of s.receipts.slice().reverse()){
   const t=(s.tick-e.tick)/60,life=e.type==='aura'?1:e.fluid==='black-gold'?.67:e.type==='spread'?.55:.42;if(t<0||t>life||e.id<=this.cutoff||!visible(e.to))continue;
   if(e.type==='tick'&&!e.radius){
    beats.push(e);
    if(e.fluid==='black-gold'&&e.base&&t<.54){
     let replaced=oilWounds.get(e.target);if(!replaced)oilWounds.set(e.target,replaced=new Set());
     replaced.add(e.base);
    }
    continue;
   }
   if(oilWounds.get(e.target)?.has(e.fluid)&&e.type==='apply')continue;
   const fog=e.type==='aura'&&(e.fluid==='scarlet-mist'||e.fluid==='miasma');
   if(fog){
    if(e.card==='N01'||mist.some(p=>Math.hypot(p.x-e.to.x,p.z-e.to.z)<(e.radius??2)*.72))continue;
    mist.push(e.to);
   }
   const to=this.poses.get(e.target),endY=to?to.y+to.height*.49:ground(e.to)+(e.air?5.9:.6);
   if(e.type==='spread'||e.type==='heal'||e.type==='borrow'){
    if(this.trails++>=maxLinks)continue;
    const f=Math.min(1,t/.28),d=Math.hypot(e.to.x-e.from.x,e.to.z-e.from.z),y=ground(e.from)+.8;
    const p={x:e.from.x+(e.to.x-e.from.x)*f,z:e.from.z+(e.to.z-e.from.z)*f};const h=y+(endY-y)*f+Math.sin(Math.PI*f)*Math.min(.8,d*.12);
    if(e.fluid==='echo'&&t<.12)continue;this.stamp(e.fluid,p,h,.58,.18,Math.atan2(e.to.x-e.from.x,e.to.z-e.from.z),1,t,.76);this.stamp(e.base??e.fluid,p,h+.035,.44,.37,0,3,t,1);
   }else if(e.radius){const r=e.radius*(e.type==='aura'?.96+.04*Math.sin(t*6):.2+1.1*t/life);this.stamp(e.fluid,e.to,ground(e.to)+.08,r*2,r*2,0,2,t,(fog?.62:1)*(1-t/life*.5),true);}
   else {
    const spot=to?this.wound(to,e.base??e.fluid,e.target):{...e.to,y:endY};
    const size=to?Math.max(.46,to.radius*.92):.6;
    this.stamp(e.fluid,spot,spot.y+.04,size*(1+t),size,0,3,t,1-t/life);
   }
  }
  let wounds=0;
  for(const [id,pose] of this.poses){
   if(s.crown[id]>s.tick)this.stamp(rank(s,'N01')?'rib-crown':'green-ward',pose,pose.y+pose.height*.81,pose.radius*1.72,pose.radius*.85,0,2,now,.78);
   const kept=s.permanent[String(id)];if(kept&&Object.values(kept).some(n=>n>0))this.stamp('gene-lacquer',pose,pose.y+pose.height*.59,pose.radius*.8,pose.radius*1.04,0,4,now,.78);
   if(s.converted[id]||s.locks[id]>s.tick)this.stamp(s.converted[id]?'mind':'seal',pose,pose.y+pose.height*.78,pose.radius*1.1,pose.radius*.8,0,3,now,.9);
   if(wounds>=maxWounds)continue;
   const buckets=new Map<Fluid,{n:number;deep:boolean}>();for(const e of s.hosts[id]??[]){const b=buckets.get(e.base)??{n:0,deep:false};b.n++;b.deep||=e.depth>0;buckets.set(e.base,b);}
   for(const [f,b] of buckets){if(wounds++>=maxWounds)break;const p=this.wound(pose,f,id);
    const size=pose.radius*(.88+.10*Math.min(4,b.n));const style=['resin','blood','sickle','clamp'].includes(f)?1:['etch','notch','pin','larval-etch'].includes(f)?2:3;
    if(!oilWounds.get(id)?.has(f))this.stamp(f,p,p.y,Math.max(.28,size),Math.max(.22,size*(f==='resin'?1.32:style===1?.57:.86)),0,style,now,.88);
    if(b.deep)this.stamp('recurrent',p,p.y+.025,size*1.2,size,0,2,now,.9);
   }
  }
  for(const beat of beats.reverse()){
   if(beat.fluid!=='black-gold'&&oilWounds.get(beat.target)?.has(beat.fluid))continue;
   const pose=this.poses.get(beat.target),age=(s.tick-beat.tick)/60;
   const spot=pose?this.wound(pose,beat.base??beat.fluid,beat.target):{...beat.to,y:ground(beat.to)+(beat.air?5.9:.65)};
   const oil=beat.fluid==='black-gold',life=oil?.67:.42;
   const size=Math.max(.64,pose?.radius??.8)*(oil?1.42:1.12)*(1+.14*Math.sin(Math.PI*age/life));
   this.stamp(beat.fluid,spot,spot.y+.11,size,size,0,3,age,1-smoothFade(age/life));
  }
 }
 finish(){
  this.orange.finish();this.mesh.count=this.count;if(this.count){this.mesh.instanceMatrix.needsUpdate=true;this.mesh.instanceColor!.needsUpdate=true;this.mark.needsUpdate=true;}
 }
 inView(p:Point){return this.visible(p);}
 renderSources(ground:(p:Point)=>number,send:(r:SourceEffectRequest)=>void){
  const s=this.state;if(!s||!this.mesh.visible)return;
  let drawn=0;
  for(let i=s.receipts.length-1;i>=0&&drawn<18;i--){
   const e=s.receipts[i],age=(s.tick-e.tick)/60;
   if(age>1.1||e.id<=this.cutoff)break;
   if(!this.visible(e.to))continue;
   const model=e.type==='burst'?(e.card==='W06'?'BanelingDeath':'RavagerCorrosiveBileImpact'):e.type==='control'?'NeuralParasiteModel':e.type==='heal'&&e.value>0?'SquibTransfusion':e.type==='hatch'?'BurrowFXSmall':undefined;
   if(!model)continue;
   const pose=this.poses.get(e.target),key='plague/'+e.id+'/'+model;
   const height=e.type==='burst'||e.type==='hatch'?ground(e.to):(pose?pose.y+pose.height*.48:ground(e.to)+.65);
   send({model,key,age,seed:sourceSeed(key),placement:{...e.to,y:height,facing:Math.atan2(e.to.x-e.from.x,e.to.z-e.from.z),scale:e.type==='burst'?Math.min(.65,(e.radius??2)*.16):.36}});drawn++;
  }
 }
 report(){return {instances:this.mesh.count,carriers:this.trails,weapon:{...this.weapon.counts},orange:{...this.orange.counts}};}
}
