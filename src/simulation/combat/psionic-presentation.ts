import type {PsionicShort} from '../../data/protoss-psionic';
import {stageKey,type PsionicState} from './psionic-state';
import type {World} from '../world';
import type {Point} from '../types';

export interface FxSite extends Point {lift:number;id?:number}
export type PsiPhase='hit'|'chain'|'return'|'pulse'|'grant'|'heal'|'paid'|'pull'|'cast'|'advance'|'guard'|'focus'|'receipt'|'cleave'|'center'|'wound';
export interface PsiCue {serial:number;at:number;card:PsionicShort;phase:PsiPhase;from:FxSite;to:FxSite;amount:number;root:string;radius:number}
type Buffer={stage:string;serial:number;rows:PsiCue[]};
const buffers=new WeakMap<PsionicState,Buffer>();
export function site(p:Point&{id?:number;flying?:boolean;unitRadius?:number}):FxSite{
 return {id:p.id,x:p.x,z:p.z,lift:p.flying?6.1:p.unitRadius!==undefined?Math.max(.45,Math.min(1.7,p.unitRadius*1.3)):.09};
}
export function cue(w:World,card:PsionicShort,phase:PsiPhase,from:FxSite,to:FxSite,amount=0,root='',radius=0){
 const state=w.expedition.psionic;if(!state?.ranks['PSI-'+card as keyof typeof state.ranks])return;
 const stage=stageKey(w);let b=buffers.get(state);
 if(!b||b.stage!==stage){b={stage,serial:0,rows:[]};buffers.set(state,b);}
 if(b.rows.length>=768)b.rows.splice(0,128);
 b.rows.push({serial:++b.serial,at:w.time,card,phase,from,to,amount,root,radius});
}
export function cues(w:World):readonly PsiCue[]{
 const s=w.expedition.psionic,b=s&&buffers.get(s);return b&&b.stage===stageKey(w)?b.rows:[];
}
