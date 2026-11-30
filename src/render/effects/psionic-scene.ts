import {drawArcBattle,type ArcMount} from './archaeology-battle';
import {drawArcGlyphs,redInscription} from './archaeology-glyphs';
import {drawUnity} from './unity-card-art';
import type {UnityShort} from '../../data/protoss-unity';
import type {V} from './psionic-ribbons';

import {PsiInk} from './psionic-ribbons';
import {drawCardBattle,type ShotMount} from './psionic-card-art';
import type {PsionicShort} from '../../data/protoss-psionic';
import * as THREE from 'three';
import {assetUrl} from '../../assets/manifest';
import {prepareEmbeddedAssetIds} from '../../assets/offline-pack';
import {ManagedTextureLoader} from '../loaders/managed-textures';
import type {World} from '../../simulation/world';
import type {Point} from '../../simulation/types';
import {cues} from '../../simulation/combat/psionic-presentation';
import {localCrystal,param} from '../../simulation/combat/psionic-state';

type Surface=THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
/** Batches are reused on replay. All positions and deadlines come from the simulation. */
export class PsionicScene {
 private corona?:THREE.Texture;private coronaLoad?:Promise<void>;private shells:THREE.Sprite[]=[];
 prepareArchon(){
  return this.coronaLoad??=(async()=>{const id='fx.arc.archon.corona';await prepareEmbeddedAssetIds([id]);const url=assetUrl(id);if(!url)throw Error(id);
   this.corona=await new ManagedTextureLoader().loadAsync(url);this.corona.colorSpace=THREE.SRGBColorSpace;})().catch(e=>{this.coronaLoad=undefined;throw e;});
 }
 private textures:THREE.Texture[]=[];
 private planes:Surface[]=[];
 private geometry=new THREE.PlaneGeometry();
 private loading?:Promise<void>;
 private ink:PsiInk;
 readonly unityCards=new Set<UnityShort>();
 readonly visibleCards=new Set<PsionicShort>();
 private state?:World['expedition']['psionic'];private blend=0;private last=0;
 quantumProtection(w:World){
  const s=w.expedition.psionic;if(!s?.ranks['PSI-O01'])return 0;
  const target=Number(w.allies().some(u=>u.hp>0&&!u.temporary&&!u.summonKind&&!u.mission&&!u.encounter&&u.race==='protoss'));
  if(s!==this.state||w.time<this.last){this.blend=target;this.state=s;}
  const delta=Math.min(1,Math.max(0,(w.time-this.last)/.18));this.last=w.time;
  this.blend+=Math.sign(target-this.blend)*Math.min(delta,Math.abs(target-this.blend));return this.blend;
 }
 constructor(private scene:THREE.Scene){this.ink=new PsiInk(scene);}
 get strokes(){return this.ink.used;}
 get clipped(){return this.ink.clipped;}
 prepare(){
  return this.loading??=this.load().catch(e=>{this.loading=undefined;throw e;});
 }
 private async load(){
  const ids=[0,2].map(i=>'fx.psionic.nova.'+i);
  await prepareEmbeddedAssetIds(ids);
  this.textures=await Promise.all(ids.map(async id=>{
   const url=assetUrl(id);if(!url)throw Error('缺少净化新星贴图 '+id);
   const tex=await new ManagedTextureLoader().loadAsync(url);tex.colorSpace=THREE.SRGBColorSpace;return tex;
  }));
 }
 render(w:World,ground:(p:Point)=>number,camera:THREE.Camera,low:boolean,visible:(p:Point)=>boolean,mount:ShotMount,shoulders?:V[],beamTime=w.time,arcMount?:ArcMount){
  this.visibleCards.clear();this.ink.begin(camera);drawCardBattle(this.ink,w,ground,low,visible,this.visibleCards,mount);drawUnity(this.ink,w,ground,low,visible,this.unityCards,shoulders,beamTime);drawArcGlyphs(this.ink,w,ground,low,visible,arcMount);drawArcBattle(this.ink,w,ground,low,visible,arcMount);this.ink.finish();
  let shellCount=0;
  if(w.expedition.archaeology)for(const u of w.combatAllies)if(u.arcSphere&&u.hp>0&&visible(u)){
   if(!this.corona){void this.prepareArchon();continue;}
   let shell=this.shells[shellCount++];if(!shell){shell=new THREE.Sprite(new THREE.SpriteMaterial({map:this.corona,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));this.shells.push(shell);this.scene.add(shell);}
   shell.visible=true;shell.position.set(u.x,ground(u)+1.05,u.z);const pulse=1+.044*Math.sin(w.time*4.1+u.id);
   shell.scale.set(2.75*pulse,3.02*pulse,1);shell.material.color.setHex(u.arcSphere.kind==='purple'?0xae5af7:u.arcSphere.kind==='red'?0xf54457:0x59aaff);const writing=u.arcSphere.kind==='red'&&redInscription(w,u.id,u.bornAt);
   shell.material.opacity=writing ? .38 : .83;
  }
  for(let i=shellCount;i<this.shells.length;i++)this.shells[i].visible=false;
  let used=0;
  const draw=(p:Point,y:number,size:number,angle:number,opacity:number,color:number,layer:number)=>{
   if(!this.textures.length)return;
   let mesh=this.planes[used];
   if(!mesh){mesh=new THREE.Mesh(this.geometry,new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));this.planes.push(mesh);this.scene.add(mesh);}
   used++;mesh.visible=true;mesh.position.set(p.x,ground(p)+y,p.z);mesh.rotation.set(-Math.PI/2,0,angle);mesh.scale.setScalar(size);
   mesh.material.map=this.textures[layer];mesh.material.opacity=opacity;mesh.material.color.setHex(color);
  };
  const s=w.expedition.psionic;
  const c=localCrystal(w);
  if(c){const r=param(w,'G01','radius');draw(c,.05,r*2,w.time*.09,.22,0x8edcff,0);}
  for(const a of s?.actions??[]){
   if(a.kind==='nova'&&a.from){const phase=Math.max(0,Math.min(1,1-(a.at-w.time)/1.6)),p={x:a.from.x+(a.x-a.from.x)*phase,z:a.from.z+(a.z-a.from.z)*phase};
    draw(p,.65,1.55,w.time*3.1,.92,0xffde97,1);draw(p,.7,2.1,-w.time*2.1,.7,0xffb24e,0);

   }else if(a.card==='O02'&&a.at>w.time){draw(a,.1,a.radius*2,w.time,.32+Math.max(0,.5-(a.at-w.time)),0xffda96,0);}
  }
  if(s){for(let i=w.visualEvents.length-1;i>=0;i--){
   const e=w.visualEvents[i],age=w.time-e.time;if(age>.36)break;
   if(e.kind!=='skill-impact'||e.unitType!=='disruptor')continue;
   const t=age/.36;
   draw(e.end,.09,1.3+2*t,-t,.85*(1-t),0xffd386,0);
   draw(e.end,.28,2.45-.85*t,t,.85*(1-t)*(1-t),0xffefb6,1);
  }}
  if(s?.ranks['PSI-O02']){
   // One column per frozen impact, even when several enemies receive its area hit.
   const rows=cues(w);for(let i=rows.length-1;i>=0;i--){const e=rows[i],age=w.time-e.at;if(age>.34)break;
    if(e.card!=='O02'||e.phase!=='pulse')continue;
    const target=e.to;
    draw(target,.12,4.8*(1+age),age*2,.8*(1-age/.34),0xffebbf,1);
    for(let j=0;j<5;j++)draw(target,.6+j*.72,1.75-j*.2,age*5+j,.62*(1-age/.34),0xffe3a5,1);
   }
  }
  for(let i=used;i<this.planes.length;i++)this.planes[i].visible=false;
 }
}
