import type {VisualEvent,Point} from '../../simulation/types';
import type {EvolutionCue} from '../../simulation/combat/evolution-presentation';
import type {SourceEffectRequest} from './source/types';
import {sourceSeed} from './source/timeline';

// Models already used by the battlefield's corresponding weapon or creature.
const impacts={
 extraNeedle:'HydraliskAttackImpact', split:'MutaliskAttackSegment2Impact', crown:'HydraliskAttackImpact', pierce:'HydraliskAttackImpact',
 cross:'SpineCrawlerAttackImpactReactionFlesh', cleave:'BloodTargetImpact', rupture:'BloodTargetImpact',
 bloodshot:'BloodTargetImpact', parasite:'ParasiteSporeWeapon', shed:'BurrowFXSmall', hatch:'BurrowFXSmall',
 mature:'SquibTransfusion', forge:'SquibTransfusion', seal:'BurrowFXSmall', digest:'SquibTransfusion',
 fusion:'SquibTransfusion', resonance:'SquibTransfusion', inherit:'SquibTransfusion', siphon:'SquibTransfusion',
 ridges:'LurkerAttackSpikeEx2', tusks:'Ultralisk', acidSplash:'RoachMissileImpact',
 spikeContact:'LurkerAttackSpikeEx2', bileLanding:'RavagerCorrosiveBileImpact',
} satisfies Record<EvolutionCue,string>;
export const evolutionCueModels=[...new Set(Object.values(impacts).concat('GlaiveWurmWeapon','NeedleSpinesWeapon','LurkerMPAttackSpike'))];

export function drawEvolutionCue(e:VisualEvent,age:number,ground:(p:Point)=>number,send:(r:SourceEffectRequest)=>void,mount?:(e:VisualEvent)=>Point&{y:number}){
 const cue=e.evolutionCue!;
 const launch=mount&&(cue==='crown'||cue==='extraNeedle'||cue==='parasite')?mount(e):e;
 const dx=e.end.x-launch.x,dz=e.end.z-launch.z,heading=Math.atan2(dx,dz);
 function draw(model:string,part:string,at:number,x:number,y:number,z:number,scale:number,turn=heading){
  if(at<0)return;
  const key='evolution:'+e.serial+':'+cue+':'+part+':'+model;
  send({model,key,age:at*1.4,clockRate:1.4,seed:sourceSeed(key),placement:{x,y,z,facing:turn,scale}});
 }
 // Kaiser blades already render their original animated trail on the moving body.
 if(cue==='tusks')return;
 if(cue==='ridges'){
  for(let lane=1;lane<=(e.evolutionTier??1);lane++)for(const sign of [-1,1]){
   const angle=heading+sign*lane*Math.PI/15;
   for(let step=1;step<=4;step++){
    const reach=(e.supportRadius??1)*step/4,x=e.x+Math.sin(angle)*reach,z=e.z+Math.cos(angle)*reach;
    const part=lane*sign+'/'+step,at=age-step*.055,y=ground({x,z});
    draw(impacts.ridges,part,at,x,y,z,.72,angle);
    draw('LurkerMPAttackSpike',part,at,x,y,z,.60,angle);
   }
  }
  return;
 }
 const flight=cue==='split'?'GlaiveWurmWeapon':cue==='crown'||cue==='extraNeedle'?'NeedleSpinesWeapon':cue==='parasite'?'ParasiteSporeWeapon':undefined;
 const duration=flight?Math.min(.21,Math.hypot(dx,dz)/34):0;
 if(flight&&age<duration){
  const q=age/duration;
  draw(flight,'flight',age,launch.x+dx*q,launch.y+(e.endY-launch.y)*q,launch.z+dz*q,.66);return;
 }
 const transfer=cue==='siphon'||cue==='inherit'||cue==='resonance'||cue==='fusion';
 if(transfer&&Math.hypot(dx,dz)>.55)draw('SquibTransfusion','donor',age,e.x,e.y,e.z,.30);
 const soil=cue==='shed'||cue==='seal'||cue==='hatch'||cue==='spikeContact'||cue==='bileLanding';
 draw(cue==='parasite'?'HydraliskAttackImpact':impacts[cue],'target',age-duration-(transfer?.11:0),e.end.x,
  soil?ground(e.end):e.endY,e.end.z,cue==='rupture'?.80:soil?.50:transfer?.48:.54);
}
