import {cue,site} from './psionic-presentation';
import type {World} from '../world';
import type {Entity} from '../types';
import {member,param,rank,roll} from './psionic-state';
import {allies,budget,dist,formal,log,schedule,shield} from './psionic-effects';

export function psiDodge(w:World,u:Entity,direct:boolean){
 if(!w.expedition.psionic)return false;
 if(u.psi?.quantum&&allies(w).length)return true;
 if(!direct||!formal(u)||!rank(w,'B02'))return false;
 const m=member(u);
 if((u.shield??0)+m.extraShield+w.expedition.psionic.pool>0&&w.time>=(m.clocks.dodgeReady??0)&&roll(w,param(w,'B02','chancePct'))){m.clocks.dodge=w.time+2;m.clocks.dodgeReady=w.time+6;}
 const avoided=m.clocks.dodge>w.time&&roll(w,param(w,'B02','dodgePct'));if(avoided)log(w,'B02',u.id,u.id,1);return avoided;
}
export function absorbPsi(w:World,u:Entity,raw:number,source?:Entity,publicOnly=false){
 const s=w.expedition.psionic;if(!s||!formal(u))return raw;
 const m=member(u),n=rank(w,'B05')?allies(w).length:0;
 const factor=1-param(w,'B05','coefficientPct')/100*n/(n+4);
 let remaining=raw*factor;
 if(factor<1&&w.time>=(m.clocks.absorbSample??0)){
  const absorbed=Math.min((u.shield??0)+s.pool+m.extraShield,remaining);
  if(absorbed>0){log(w,'B05',u.id,u.id,absorbed/factor-absorbed);m.clocks.absorbSample=w.time+1;}
 }
 const shared=Math.min(s.pool,remaining);
 if(shared){cue(w,'N03','guard',site(source??u),site(u),shared);s.pool-=shared;s.damaged=w.time;remaining-=shared;if(!s.pool){schedule(w,'blast',u,u,w.time,budget(w,u)*param(w,'N03','burstAPct')/100,3,'N03');shieldBreak(w,u,true);}}
 if(!publicOnly)remaining=absorbPsiExtra(w,u,remaining,source);
 if(shared&&source?.psiEnemy?.brandLoss!==undefined)source.psiEnemy.brandLoss+=shared;
 if(remaining<=0)return 0;
 const native=Math.min(u.shield??0,remaining);return native+(remaining-native)/factor;
}
export function absorbPsiExtra(w:World,u:Entity,remaining:number,source?:Entity){
 if(!u.psi)return remaining;
 const m=u.psi;
 const extra=Math.min(m.extraShield,remaining);m.extraShield-=extra;remaining-=extra;
 if(extra){cue(w,'G05','guard',site(source??u),site(u),extra);u.lastDamagedAt=w.time;if(!m.extraShield&&!u.shield)shieldBreak(w,u,false);counter(w,u);}
 if(source?.psiEnemy?.brandLoss!==undefined)source.psiEnemy.brandLoss+=extra;
 return remaining;
}
function counter(w:World,u:Entity){const m=member(u);if(rank(w,'W07')&&w.time>=(m.clocks.counterReady??0)){m.clocks.counter=w.time+5;m.clocks.counterReady=w.time+6;}}
function shieldBreak(w:World,u:Entity,shared:boolean){
 const m=member(u),a=budget(w,u),s=u.maxShield??0;
 const original=!shared&&rank(w,'B03')&&w.time>=(m.clocks.ruin??0);
 if(original){m.clocks.ruin=w.time+3;schedule(w,'blast',u,u,w.time,(a*param(w,'B03','burstAPct')/100+s*.12)*(1+param(w,'N02','originalBurstBonusPct')/100),param(w,'B03','radius'),'B03');}
 const recycle=shared?w.expedition.psionic!.clocks:m.clocks;
 if(rank(w,'N02')&&w.time>=(recycle.recycle??0)){recycle.recycle=w.time+3;schedule(w,'blast',u,u,w.time,a*param(w,'N02','extraBurstAPct')/100,4,'N02');for(const v of allies(w))if(v.id!==u.id&&dist(u,v)<=4)shield(w,v,(v.maxShield??0)*param(w,'N02','restoreSPct')/100,'N02',u);}
}
export function incoming(w:World,u:Entity,source:Entity|undefined,originalShield:number,life:number){
 if(!w.expedition.psionic)return;
 if(u.psi?.quantum){const wound=life+Math.max(0,originalShield-(u.shield??0));if(wound>0)cue(w,'O01','wound',site(source??u),site(u),wound);return;}
 if(!formal(u))return;
 const m=member(u),loss=Math.max(0,originalShield-(u.shield??0));
 if(loss){counter(w,u);if(!u.shield&&!m.extraShield)shieldBreak(w,u,false);if(source?.psiEnemy?.brandLoss!==undefined)source.psiEnemy.brandLoss+=loss;}
 if(life&&rank(w,'N08')){const old=m.crystals;m.crystals=Math.min(u.maxHp*.2,m.crystals+life*.15);if(m.crystals>old)cue(w,'N08','paid',site(source??u),site(u),m.crystals-old);}
}
