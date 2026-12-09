import {EVOLUTION_BY_ID,isEvoId,type EvolutionId,type EvoShort} from '../../data/zerg-evolution';
import type {FamilyId} from '../../data/races';
import type {HeroId} from '../../data/heroes';
import type {Entity} from '../types';
import {emptyTotals,validateGenes,type GeneProfile,type GeneTotals} from './evolution-genes';
import {validOrangeStarts,type OrangeShort,type OrangeStarts} from './orange-maturation';
export interface EvolutionBody {
 earned?:GeneProfile;earnedTotals?:GeneTotals;traitShield?:number;bloodTint?:boolean;growthClock?:number;catchUpStart?:number;catchPlan?:import('./evolution-genes').CatchPlan;equipmentRevision?:number;panelRank?:number;identity?:string;genes:GeneProfile; totals:GeneTotals; native:GeneTotals; clock:number;growth:number;repairGrowth:number;wound:number;repaired:number;
 reserve:number;blocked:number;shot:number;target:number;focused:number;lastAttack:number;moving:number;moveUntil:number;
 cooldowns:Record<string,number>;shield:number;boost:boolean;healBoost:number;blade:boolean;bladeRecovery:number;
 readyRegen:boolean;inheritAt:number;cross:number;fAttack:number;fHealth:number;
}
export interface Digestion {family:FamilyId;source:'B02'|'P04'|'N04';genes:GeneProfile;elapsed:number;duration:number}
export interface EvolutionArc {
 source:number;seq:number;target:number;x:number;z:number;tx:number;tz:number;air:boolean;reach:number;radius:number;
 damage:number;bonus:{attribute:string;amount:number}[];melee:boolean;side:number;native:number[];family:FamilyId;
}
export interface EvolutionState {
 charged?:Record<string,{target:number;damage:number;boost:boolean;expires:number}>;
 receipts?:Record<string,number>;arcs?:EvolutionArc[];
 biles?:{source:number;x:number;z:number;at:number;damage:number}[];
 ranks:Partial<Record<EvolutionId,number>>; purchases:{offerId:string;id:EvolutionId;rank:number}[];
 templates:Partial<Record<FamilyId,{genes:GeneProfile;score:number}>>;global:GeneProfile;digestion:Digestion[];
 banned:FamilyId[];sealed:number;active:number;orangeClock:number;orangeStarts?:OrangeStarts;hero?:HeroId;familyClock:Record<string,number>;familyQuiet:Record<string,number>;
 lastFeed?:Record<string,number>;issued:Record<string,number>;feedTime:Record<string,number>;feedOff:Partial<Record<FamilyId,boolean>>;rng:number;
 meat:number;meatLevels:GeneTotals;meatReady:number;corpseReady:number;resonanceReady:number;
 selection?:{family:FamilyId;body?:number;revision:number};events:{at:number;kind:string;amount:number;source?:number}[];
}
export const evolutionState=():EvolutionState=>({ranks:{},purchases:[],templates:{},global:{},digestion:[],banned:[],sealed:0,active:0,orangeClock:0,familyClock:{},familyQuiet:{},issued:{},feedTime:{},feedOff:{},rng:0x18ea2311,meat:0,meatLevels:emptyTotals(),meatReady:0,corpseReady:0,resonanceReady:0,events:[]});
export const evoBody=(u:Entity):EvolutionBody=>u.evolution??={genes:{},totals:emptyTotals(),native:emptyTotals(),clock:0,growth:0,repairGrowth:0,wound:0,repaired:0,reserve:0,blocked:0,shot:0,target:0,focused:0,lastAttack:-100,moving:0,moveUntil:-1,cooldowns:{},shield:0,boost:false,healBoost:0,blade:false,bladeRecovery:0,readyRegen:true,inheritAt:0,cross:0,fAttack:1,fHealth:1};
const cardIds=Object.fromEntries(Object.values(EVOLUTION_BY_ID).map(c=>[c.short,c.id])) as Record<EvoShort,EvolutionId>;
export const rank=(s:EvolutionState|undefined,key:EvoShort)=>s?.ranks[cardIds[key]]??0;
export function value(s:EvolutionState|undefined,key:EvoShort,first:number,second:number,third:number){
 switch(rank(s,key)){
  case 1:return first;
  case 2:return second;
  case 3:return third;
  default:return 0;
 }
}
export function maturity(s:EvolutionState,id:OrangeShort){
 const age=s.orangeClock-(s.orangeStarts?.[id]??0);
 return 1+Number(age>=120)+Number(age>=240);
}
export function measure(s:EvolutionState,key:string,delta:number){
 if(delta<=0||!Number.isFinite(delta))return;const receipts=s.receipts??={};receipts[key]=(receipts[key]??0)+delta;
}
export function evEvent(s:EvolutionState,at:number,kind:string,amount:number,source?:number){
 measure(s,kind,amount);s.events.push({at,kind,amount,source});if(s.events.length>64)s.events.shift();
}
export function validateEvolution(s:EvolutionState|undefined,race:string){
 if(s===undefined)return;
 if(!s||race!=='zerg'||!s.ranks||!Array.isArray(s.purchases)||!Array.isArray(s.digestion)||!Array.isArray(s.banned)||new Set(s.banned).size!==s.banned.length||!Array.isArray(s.events)||s.events.length>64)throw Error('进化分支状态无效');
 for(const [id,r] of Object.entries(s.ranks))if(!isEvoId(id)||!Number.isInteger(r)||r<1||r>EVOLUTION_BY_ID[id].maxRank)throw Error('进化卡牌档位无效');
 if(new Set(s.purchases.map(p=>p.offerId)).size!==s.purchases.length||s.purchases.some(p=>!isEvoId(p.id)||!Number.isInteger(p.rank)||p.rank<1||p.rank>(s.ranks[p.id]??0)))throw Error('进化购买回执无效');
 for(const n of [s.active,s.orangeClock,s.sealed,s.meat])if(!Number.isFinite(n)||n<0)throw Error('进化计时无效');
 if(!validOrangeStarts(s.orangeStarts,s.ranks,'EVO-',s.orangeClock,0))throw Error('进化橙卡计时无效');
 if(!s.issued||Object.values(s.issued).some(v=>!Number.isFinite(v)||v<0))throw Error("进化来源区间无效");
 if(s.lastFeed&&Object.values(s.lastFeed).some(v=>!Number.isSafeInteger(v)||v<0))throw Error('供体回执无效');
 if(s.receipts&&Object.values(s.receipts).some(n=>!Number.isFinite(n)||n<0))throw Error('战斗收据无效');
 if(s.arcs?.some(a=>[a.source,a.seq,a.target].some(n=>!Number.isSafeInteger(n))||!Array.isArray(a.native)||[a.x,a.z,a.tx,a.tz,a.damage,a.reach].some(n=>!Number.isFinite(n))))throw Error('派生攻击记录无效');
 validateGenes(s.global);for(const t of Object.values(s.templates))validateGenes(t.genes);
 for(const d of s.digestion){if(!s.banned.includes(d.family)||!Number.isFinite(d.elapsed)||d.elapsed<0||d.elapsed>d.duration||!Number.isFinite(d.duration)||d.duration<=0)throw Error('消化进度无效');validateGenes(d.genes);}
}

export function evolutionRoll(s:EvolutionState){s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}

export function validateEvolutionBody(u:Entity){
 const b=u.evolution;if(!b)return;
 validateGenes(b.genes);if(b.earned)validateGenes(b.earned);if(!b.totals||!b.native||!b.cooldowns||!Number.isInteger(b.growth)||!Number.isInteger(b.repairGrowth)||b.growth<0||b.growth>60||b.repairGrowth<0||b.repairGrowth>60||[b.clock,b.reserve,b.wound,b.repaired,b.shield,b.fAttack,b.fHealth,...Object.values(b.totals),...Object.values(b.native)].some(n=>!Number.isFinite(n)||n<0))throw Error('兵员进化数据无效');
}
