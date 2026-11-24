import type {Scene,Texture} from 'three';
import type {Entity,Point,VisualEvent} from '../../simulation/types';
import {rank,type EvolutionState} from '../../simulation/combat/evolution-state';
import type {SourceEffectRequest} from './source/types';
import {drawEvolutionCue} from './evolution-cue-art';
import {EvolutionFluids} from './evolution-fluids';

/** The original animated bodies own all permanent organs. Only timed receipts and
 * textured terrain marks belong here. The native effect player owns their models. */
export class EvolutionViews{
 private readonly fluids:EvolutionFluids;
 private events:VisualEvent[]=[];
 private state?:EvolutionState;
 private clock=0;
 private pooledReserve=false;
 private visible:(p:Point)=>boolean=()=>false;
 private drawn:Record<string,number>={};
 constructor(scene:Scene){this.fluids=new EvolutionFluids(scene);}
 reset(){this.fluids.reset();this.events.length=0;this.drawn={};}
 begin(s:EvolutionState|undefined,time:number,_low:boolean,pooledReserve=false,bloodTexture?:Texture){
  if(s!==this.state||time<this.clock)this.reset();
  this.fluids.begin(time,bloodTexture);this.state=s;this.clock=time;this.pooledReserve=pooledReserve;this.drawn={};
 }
 observe(e:VisualEvent){
  if(!this.state||!e.evolutionCue||this.clock-e.time>1.25)return;
  if(this.events.length>=192)this.events.shift();
  this.events.push(e);
 }
 weaponHit(e:VisualEvent,source:Entity|undefined){
  const s=this.state;
  if(!s||!e.weaponHit||!source?.evolution||source.team!=='player'||source.heroId||source.temporary||!rank(s,'N09'))return;
  if(source.evolution.reserve>0||this.pooledReserve)this.observe({...e,end:{x:e.x,z:e.z},endY:e.y,evolutionCue:'bloodshot',evolutionTier:rank(s,'N09')});
 }
 body(u:Entity,x:number,y:number,z:number,heading:number,_height:number,halfWidth:number){
  if(this.state&&u.team==='player'&&u.race==='zerg'&&u.hp>0)this.fluids.body(this.state,u,x,y,z,heading,halfWidth);
 }
 end(ground:(p:Point)=>number,visible:(p:Point)=>boolean){
  this.visible=visible;
  let kept=0;
  for(const e of this.events){
   const age=this.clock-e.time;
   if(age<0||age>=1.25)continue;
   this.events[kept++]=e;
   if(e.evolutionCue==='rupture'&&e.unitType==='zerg_broodling'&&visible(e.end))this.fluids.rupture(e.end.x,ground(e.end),e.end.z,e.supportRadius??1,age/1.25,e.serial);
  }
  this.events.length=kept;this.fluids.end(ground,visible);
 }
 renderSources(ground:(p:Point)=>number,send:(r:SourceEffectRequest)=>void,mount?:(e:VisualEvent)=>Point&{y:number}){
  for(const event of this.events)if(this.visible(event)||this.visible(event.end)){
   drawEvolutionCue(event,this.clock-event.time,ground,r=>{send(r);this.drawn[r.model]=(this.drawn[r.model]??0)+1;},mount);
  }
 }
 report(){return {fluids:this.fluids.report(),drawn:{...this.drawn},cues:this.events.map(e=>e.evolutionCue)};}
}
