import {rank,type EvolutionState} from './evolution-state';
import type {World} from '../world';
import type {Body,Entity,Point} from '../types';

// Latest visible fluid transfers only. Replacing a body on restore drops its transient pulse.
type FluidMoments={recover:number;fill:number;absorb:number};
const fluidMoments=new WeakMap<Entity,FluidMoments>();
export function recentFluid(u:Entity){return fluidMoments.get(u);}
export function markFluid(u:Entity,kind:keyof FluidMoments,time:number){
 let m=fluidMoments.get(u);
 if(!m){m={recover:-Infinity,fill:-Infinity,absorb:-Infinity};fluidMoments.set(u,m);}
 m[kind]=time;
}

export type EvolutionCue='split'|'crown'|'ridges'|'rupture'|'digest'|'seal'|'fusion'|'resonance'|'inherit'|'forge'|'cross'|'cleave'|'pierce'|'shed'|'siphon'|'parasite'|'hatch'|'mature'|'bloodshot'|'tusks'|'extraNeedle'|'acidSplash'|'spikeContact'|'bileLanding';
export function evolutionCue(w:World,kind:EvolutionCue,from:Body,to:Point=from,tier=1,radius?:number){
 w.visual('evolution-cue',from,to,undefined,undefined,{evolutionCue:kind,evolutionTier:tier,supportRadius:radius});
}

// A single optional visual receipt per living body. Wounds do not change combat stats.
export interface EvolutionInjury {
 trauma:number; stain:number; hitAt:number;
 sever?:{at:number;x:number;z:number;facing:number;air:boolean;action:'idle'|'move'|'attack';seconds:number};
}
export function nodeInjuryLevel(s:EvolutionState){
 return Math.max(rank(s,'N01'),rank(s,'N02'),rank(s,'N03'),rank(s,'N04'),rank(s,'N05'),rank(s,'N06'),
  rank(s,'N07'),rank(s,'N08'),rank(s,'N09'),rank(s,'O01'),rank(s,'O02'),rank(s,'O03'));
}
export function noteEvolutionInjury(s:EvolutionState,u:Entity,time:number,loss:number){
 if(loss<=0||u.hp<=0||u.temporary||u.team!=='player'||u.race!=='zerg'||(u.heroId?u.heroId!==s.hero:!u.evolution))return;
 const level=nodeInjuryLevel(s),canShed=level||rank(s,'G07')||rank(s,'G02');
 if(!canShed&&!rank(s,'B03')&&!rank(s,'B09'))return;
 const fraction=Math.min(1,loss/Math.max(1,u.maxHp));
 const b=u.evolutionInjury??={trauma:0,stain:0,hitAt:time};
 b.stain=Math.min(1,Math.max(0,b.stain-(time-b.hitAt)*.035)+fraction*2.8);b.hitAt=time;
 if(!canShed)return;
 if(b.sever&&time>=b.sever.at&&time-b.sever.at<8)return;
 b.trauma=Math.min(1,b.trauma+fraction);
 if(b.trauma<.15)return;
 b.trauma=0;
 const action=u.action==='attack'?'attack':u.action==='move'?'move':'idle';
 b.sever={at:time,x:u.x,z:u.z,facing:u.facing,air:u.flying,action,seconds:action==='attack'?Math.max(0,time-u.lastShotAt):action==='move'?u.distanceWalked/Math.max(.1,u.moveSpeed):0};
}
export const limbFallEnd=2.8;
export function growingLimb(age:number){
 if(age<0||age>=2.25)return 1;
 const t=Math.min(1,Math.max(0,(age-.8)/1.45));
 return t*t*(3-2*t);
}
export function validateEvolutionInjury(b:EvolutionInjury|undefined){
 if(!b)return;
 const part=b.sever;
 if(![b.trauma,b.stain].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||!Number.isFinite(b.hitAt)||
  part&&(![part.at,part.x,part.z,part.facing,part.seconds].every(Number.isFinite)||part.seconds<0||typeof part.air!=='boolean'||!['idle','attack','move'].includes(part.action)))throw Error('虫族断肢表现记录无效');
}
