import {PLAGUE_BY_ID,PLAGUE_FLUIDS,isPlagueId,type PlagueId,type PlagueShort,type Fluid} from '../../data/zerg-plague';
import type {Entity,Point} from '../types';
import type {World} from '../world';
import {isOrangeShort,validOrangeStarts,type OrangeStarts} from './orange-maturation';
export type Stat='armor'|'attack'|'move'|'healing';
export type Ref={id:number;born:number;generation?:number};
export type Origin={source:Ref;member:string;target:Ref;round:number;physical:boolean;venom?:import('../../data/zerg-plague').VenomProfile;melee:'fast'|'heavy'|'scythe'|null;spine:boolean;power:number};
export interface Entry {id:number;line:number;target:Ref;source:Ref;member:string;card:PlagueShort;base:Fluid;stat?:Stat;power:number;amount:number;duration:number;end:number;next:number;scale:number;depth:number;step:number;copy:boolean;moved:boolean;extension:number;added:number;extended?:boolean;slowExtended?:boolean}
export interface Receipt {id:number;tick:number;card:PlagueShort;fluid:Fluid;from:Point;to:Point;air:boolean;target:number;value:number;type:'apply'|'tick'|'spread'|'heal'|'burst'|'borrow'|'aura'|'control'|'hatch'|'extend';base?:Fluid;radius?:number}
export interface Field extends Point {id:number;source:Ref;card:'G09'|'B09'|'N08';end:number;from:Point;power:number;radius:number}
export interface Lease {entry:number;member:string;source:Ref;target:Ref;stat:Stat;amount:number;reference:number;end:number;paidDeath?:boolean}
export interface PlagueState{
 ranks:Partial<Record<PlagueId,number>>;purchases:{id:PlagueId;rank:number;offerId:string}[];rng:Record<string,number>;serial:number;tick:number;stage:number;active:number;engaged:number;orangeStarts?:OrangeStarts;
 hosts:Record<number,Entry[]>;cd:Record<string,number>;rounds:Record<string,number>;receipts:Receipt[];totals:Partial<Record<PlagueShort,number>>;fields:Field[];leases:Lease[];permanent:Record<string,Partial<Record<Stat,number>>>;retained:Record<string,number>;
 links:{line:number;member:string;origin:number;dest:number;base:Fluid;end:number}[];heals:Record<number,{at:number;n:number}[]>;motion:Record<number,Point&{since:number;laid:number;tail:Point}>;kills:{id:number;at:number}[];relay:number;
 crown:Record<number,number>;locks:Record<number,number>;heavy:Record<number,{target:number;count:number;end:number}>;threshold:Record<number,boolean>;
 converted:Record<number,{end:number;radius:number;power:number;source:Ref;entries:Entry[]}>;queen?:number;queenDead?:number;queenPaid?:boolean;pendingMind:{origin:Origin;direct:number}[];sharedLoans:Record<number,Partial<Record<Stat,number>>>;larvae:Record<number,{slot:number;until:number;power:number;next:number;spread:number;flip:boolean}>;share:number;lastStage:number;
}
export function plagueState():PlagueState{return {ranks:{},purchases:[],rng:{},serial:0,tick:0,stage:0,active:0,engaged:0,hosts:{},cd:{},rounds:{},receipts:[],totals:{},fields:[],leases:[],permanent:{},retained:{},links:[],heals:{},motion:{},kills:[],relay:0,crown:{},locks:{},heavy:{},threshold:{},converted:{},pendingMind:[],sharedLoans:{},larvae:{},share:0,lastStage:0};}
export const ref=(u:Entity):Ref=>({id:u.id,born:u.bornAt,generation:u.plagueGeneration});
export const member=(u:Entity)=>u.plagueMember??String(u.id);
export const body=(w:World,r:Ref)=>{const u=w.entities.get(r.id);return u&&u.bornAt===r.born&&(u.plagueGeneration??0)===(r.generation??0)&&u.hp>0?u:undefined;};
export function rank(s:PlagueState,k:PlagueShort){
 const r=s.ranks[`ZPL-${k}`]??0;
 return r&&isOrangeShort(k)?Math.min(3,1+Math.floor((s.active-(s.orangeStarts?.[k]??0))/7200)):r;
}
export function param(s:PlagueState,k:PlagueShort,key:string){const n=PLAGUE_BY_ID[`ZPL-${k}`].params[key];return Array.isArray(n)?n[Math.max(0,rank(s,k)-1)]:n;}
export function roll(w:World,k:string,chance:number){const s=w.expedition.plague!;let seed=s.rng[k];if(seed===undefined){seed=(w.runConfig?.seed??w.contentSeed)>>>0;for(const c of k)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;}seed=(Math.imul(seed,1664525)+1013904223)>>>0;s.rng[k]=seed;return seed/4294967296<chance;}
export const ready=(s:PlagueState,key:string)=>!(s.cd[key]>s.tick);
export const cool=(s:PlagueState,key:string,seconds:number)=>{s.cd[key]=s.tick+Math.round(60*seconds);};
export function emit(s:PlagueState,card:PlagueShort,fluid:Fluid,from:Point,to:Entity,type:Receipt['type'],value=0,base?:Fluid,radius?:number){
 s.totals[card]=(s.totals[card]??0)+1;
 s.receipts.push({id:++s.serial,tick:s.tick,card,fluid,from:{x:from.x,z:from.z},to:{x:to.x,z:to.z},target:to.id,air:to.flying,type,value,base,radius});
 if(s.receipts.length>192)s.receipts.splice(0,64);
}
export function validatePlague(s:PlagueState|undefined,race:string){
 if(!s)return;const fail=()=>{throw Error('瘟疫构筑存档无效');};
 if(race!=='zerg'||!Number.isSafeInteger(s.tick)||s.tick<0||!Number.isSafeInteger(s.serial)||s.serial<0||!Number.isSafeInteger(s.active)||s.active<0||!s.hosts||!Array.isArray(s.purchases)||!s.ranks||!Array.isArray(s.receipts)||s.receipts.length>192||Object.keys(s.larvae).length>12)fail();
 for(const [id,n] of Object.entries(s.ranks))if(!isPlagueId(id)||!Number.isInteger(n)||n<1||n>PLAGUE_BY_ID[id].maxRank)fail();
 if(!validOrangeStarts(s.orangeStarts,s.ranks,'ZPL-',s.active,0)||Object.values(s.orangeStarts??{}).some(n=>!Number.isSafeInteger(n))||new Set(s.purchases.map(p=>p.offerId)).size!==s.purchases.length)fail();
 const ids=new Set<number>(),lines=new Map<number,number>();
 for(const [target,entries] of Object.entries(s.hosts)){
  if(!Array.isArray(entries)||entries.filter(e=>e.stat).length>32||entries.filter(e=>!e.stat).length>24)fail();
  for(const e of entries){if(e.target.id!==Number(target)||!Number.isSafeInteger(e.id)||ids.has(e.id)||e.id>s.serial||!Object.hasOwn(PLAGUE_FLUIDS,e.base)||!isPlagueId('ZPL-'+e.card)||![e.power,e.amount,e.scale,e.end,e.next,e.line].every(Number.isFinite)||e.scale<0||e.end<0)fail();ids.add(e.id);lines.set(e.line,(lines.get(e.line)??0)+1);}
 }
 if([...lines.values()].some(n=>n>4))fail();
 const nat=(x:number)=>Number.isSafeInteger(x)&&x>=0;
 const positive=(x:number)=>Number.isFinite(x)&&x>=0;
 const point=(p:Point)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
 const refOk=(r:Ref)=>r&&nat(r.id)&&positive(r.born)&&(r.generation===undefined||nat(r.generation));
 if(!s.rng||!s.pendingMind||!Array.isArray(s.leases)||!Array.isArray(s.fields)||!Array.isArray(s.links)||!Array.isArray(s.kills)||!s.sharedLoans||!positive(s.share))fail();
 for(const n of Object.values(s.rng))if(!nat(n)||n>0xffffffff)fail();
 for(const map of [s.cd,s.rounds,s.crown,s.locks])if(!map||Object.values(map).some(v=>!nat(v)))fail();
 for(const p of s.purchases)if(!isPlagueId(p.id)||!p.offerId||!nat(p.rank)||p.rank<1||p.rank>(s.ranks[p.id]??0))fail();
 const slots=new Set<number>();
 for(const l of Object.values(s.larvae)){if(!nat(l.slot)||l.slot>=12||slots.has(l.slot)||!nat(l.until)||!positive(l.power)||!nat(l.next)||!nat(l.spread))fail();slots.add(l.slot);}
 if(Object.keys(s.converted).length>2||s.fields.filter(f=>f.card==='B09').length>4)fail();
 for(const c of Object.values(s.converted))if(!nat(c.end)||!positive(c.power)||!positive(c.radius)||!refOk(c.source)||!Array.isArray(c.entries)||c.entries.length>56)fail();
 for(const f of s.fields)if(!point(f)||!point(f.from)||!nat(f.id)||f.id>s.serial||!nat(f.end)||!refOk(f.source)||!positive(f.radius)||!positive(f.power))fail();
 let previous=0;for(const r of s.receipts){if(!nat(r.id)||r.id<=previous||r.id>s.serial||!nat(r.tick)||r.tick>s.tick||!point(r.from)||!point(r.to)||!positive(r.value)||!Object.hasOwn(PLAGUE_FLUIDS,r.fluid)||!isPlagueId('ZPL-'+r.card))fail();previous=r.id;}
 const leaseIds=new Set<number>();
 for(const l of s.leases){if(!refOk(l.source)||!refOk(l.target)||!nat(l.entry)||leaseIds.has(l.entry)||!nat(l.end)||!positive(l.amount)||!positive(l.reference)||l.reference===0)fail();leaseIds.add(l.entry);}
 for(const es of Object.values(s.hosts))for(const e of es)if(!refOk(e.target)||!refOk(e.source)||!e.member||!nat(e.line)||e.line>s.serial||!nat(e.end)||!nat(e.next)||!nat(e.duration)||!nat(e.depth)||e.depth>3||!positive(e.power)||!positive(e.amount)||!positive(e.step)||e.stat&&!['armor','attack','move','healing'].includes(e.stat))fail();
}
