import {PSIONIC_BY_ID,isPsionicId,type PsionicId,type PsionicShort} from '../../data/protoss-psionic';
import type {Point} from '../types';
import type {World} from '../world';
import {isOrangeShort,validOrangeStarts,type OrangeStarts} from './orange-maturation';

export interface PsionicAction extends Point {
 kind:'nova'|'field'|'beam'|'blast'|'mark'|'conversion'|'return'|'recast'|'brand';
 source:number; target:number; at:number; amount:number; radius:number; card?:PsionicShort;
 from?:Point; sequence?:number; until?:number; talent?:string; budget?:number;
}
export interface PsionicMember {
 clocks:Record<string,number>; charge:number; rounds:number; focus:number; lastTarget:number;
 lastRound?:number; overflow:number; crystals:number; distance:number; origin?:Point; count:number;
 rangeHits?:{root:string;ids:number[];at:number;returned:boolean}[]; settled?:string[]; credited?:string[]; lastRoot?:string; quantum?:boolean; spirit?:{until:number;charge:number}; ammo?:number; reload?:number;
 nova?:Point & {at:number}; extraShield:number;
}
export interface PsionicState {
 navigation?:import('./psionic-navigation').PsiNavigation;
 ranks:Partial<Record<PsionicId,number>>;
 purchases:{id:PsionicId;offerId:string;revision:number;rank:number;oldRank:number;paid:{minerals:number;gas:number};progress:number}[];
 active:number; orangeStarts?:OrangeStarts; serial?:number; rng:number; clocks:Record<string,number>; actions:PsionicAction[]; stage:string;
 crystal?:Point & {until:number;next:number;stage?:string}; pool:number; capacity:number; damaged:number; poolInitialized:boolean;
 lastFront?:Point; impacts:{source:number;point:Point;time:number;amount:number}[];
 log:{id:string;at:number;source:number;target:number;amount:number;point?:Point;hits?:number}[];
}
export function psionicState(seed:number):PsionicState{return {ranks:{},purchases:[],active:0,rng:seed>>>0,clocks:{},actions:[],stage:'',pool:0,capacity:0,damaged:0,poolInitialized:false,impacts:[],log:[]};}
export function member(u:import('../types').Entity):PsionicMember{return u.psi??={clocks:{},charge:0,rounds:0,focus:0,lastTarget:0,overflow:0,crystals:0,distance:0,count:0,extraShield:0};}
export const stageKey=(w:World)=>w.runId+':'+w.stage+':'+(w.endless?.round??0);
export function localCrystal(w:World){
 const crystal=w.expedition.psionic?.crystal;
 return crystal&&(!crystal.stage||crystal.stage===stageKey(w))?crystal:undefined;
}
export function rank(w:World,id:PsionicShort){
 const s=w.expedition.psionic,n=s?.ranks[`PSI-${id}`]??0;
 return n&&s&&isOrangeShort(id)?Math.min(3,1+Math.floor((s.active-(s.orangeStarts?.[id]??s.clocks.orangeAcquired??0)+1e-7)/120)):n;
}
export function param(w:World,id:PsionicShort,key:string){
 const n=rank(w,id);if(!n)return 0;
 const p=PSIONIC_BY_ID[`PSI-${id}`].params[key];return Array.isArray(p)?p[n-1]:p??0;
}
export function roll(w:World,pct:number){if(pct<=0)return false;const s=w.expedition.psionic!;s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296*100<pct;}
export function validatePsionic(s:PsionicState|undefined,race:string){
 if(s===undefined)return;
 const nonneg=(n:number)=>Number.isFinite(n)&&n>=0,fail=()=>{throw Error('灵能战局状态无效');};
 if(race!=='protoss'||!s||!s.ranks||!s.clocks||!Array.isArray(s.actions)||!Array.isArray(s.purchases)||!Array.isArray(s.log)||!Array.isArray(s.impacts)||![s.active,s.rng,s.pool,s.capacity,s.damaged,...Object.values(s.clocks)].every(nonneg)||s.pool>s.capacity+1e-8)fail();
 for(const [id,n] of Object.entries(s.ranks))if(!isPsionicId(id)||!Number.isInteger(n)||n<1||n>PSIONIC_BY_ID[id].maxRank)fail();
 const first=s.clocks.orangeAcquired??0;
 if(first>s.active||!validOrangeStarts(s.orangeStarts,s.ranks,'PSI-',s.active,first)||new Set(s.purchases.map(p=>p.offerId)).size!==s.purchases.length)fail();
 for(const p of s.purchases)if(!isPsionicId(p.id)||!p.offerId||p.oldRank+1!==p.rank||p.rank>(s.ranks[p.id]??0)||![p.paid?.minerals,p.paid?.gas,p.revision,p.progress].every(nonneg))fail();
 for(const a of s.actions)if(!['nova','field','beam','blast','mark','conversion','return','recast','brand'].includes(a.kind)||![a.x,a.z].every(Number.isFinite)||![a.at,a.amount,a.radius,a.target,a.source].every(nonneg)||a.card&&!isPsionicId('PSI-'+a.card))fail();
 if(s.crystal&&(![s.crystal.x,s.crystal.z].every(Number.isFinite)||![s.crystal.until,s.crystal.next].every(nonneg)))fail();
}

export function validatePsionicMember(m:PsionicMember){
 const values=[m.charge,m.rounds,m.focus,m.lastTarget,m.overflow,m.crystals,m.distance,m.count,m.extraShield,...Object.values(m.clocks??{})];
 const nonnegative=(n:number)=>Number.isFinite(n)&&n>=0;
 if(!m.clocks||!values.every(nonnegative)||!Number.isSafeInteger(m.count)||m.overflow>10||m.distance>6.00001)throw Error('灵能成员状态无效');
 if(m.ammo!==undefined&&(!Number.isInteger(m.ammo)||m.ammo<0||m.ammo>5||!nonnegative(m.reload??0)))throw Error('甲虫弹仓状态无效');
 if(m.nova&&(![m.nova.x,m.nova.z].every(Number.isFinite)||!nonnegative(m.nova.at)))throw Error('新星前摇无效');
 if(m.spirit&&(!nonnegative(m.spirit.until)||!Number.isSafeInteger(m.spirit.charge)||m.spirit.charge<0))throw Error('灵体充能无效');
 for(const keys of [m.credited,m.settled])if(keys&&(!Array.isArray(keys)||keys.length>192||keys.some(k=>typeof k!=='string')||new Set(keys).size!==keys.length))throw Error('灵能结算回执无效');
}
