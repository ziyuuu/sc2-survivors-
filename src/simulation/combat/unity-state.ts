import {isUnityId,UNITY_BY_ID,type UnityId,type UnityShort} from '../../data/protoss-unity';
import type {World} from '../world';
import type {Entity,Point} from '../types';
import {hasOrangeRank,isOrangeShort,validOrangeStarts,type OrangeStarts} from './orange-maturation';
export interface UnityReceipt {serial:number;id:UnityShort;at:number;from:Point;to:Point;source:number;target:number;amount:number;rank:number;phase?:'launch'|'impact'}
export interface UnitySpirit extends Point {lastShot?:number;heading?:number;flying?:boolean;windup?:(Point&{at:number});ammo?:number;reload?:number;id:number;family:string;source:number;generation:number;model:string;type:Entity['unitType'];power:number;period:number;range:number;plane:string;ready:number}
export interface UnityEcho {id:number;generation:number;source:number;sourceBorn:number;family:string;kind:'blood'|'elite'|'hero';until:number;copied?:boolean;holdUntil?:number;guarded?:boolean;hpFactor:number;hangar?:{round:number;count:number;period:number;range:number;ready:number};heroTemplate?:{hp:number;attack:number;range:number;period:number;flying:boolean;speed:number}}
export interface UnityLayer {card:UnityShort;target:number;born:number;amount:number;until:number}
export interface UnityRing {source:number;born:number;target:number;generation:number;at:number;until:number;amount:number;radius:number;rank:number;chain:number[]}
export interface UnityBeam {id:number;flying?:boolean;from:Point;center:Point;normal:Point;width:number;duration:number;ground:number;air:number;start:number;sample:number;hit:number[];previous:Record<string,Point>}
export interface UnityLegacy {family:string;slot:number;source:number;born:number;heir:number;heirBorn:number;damage:number;shield:number}
export interface UnityState {
 spells:{source:number;born:number;kind:string;root?:string;main?:number;amount:number;until:number;end:number;guard:boolean;received:Record<string,number>}[];
 phrases:{id:number;source:number;born:number;target:number;generation:number;point:Point;amount:number;at:number}[];
 areas:{root:string;family:string;targets:number[];until:number;armed:boolean}[];
 navigation?:import('./psionic-navigation').PsiNavigation;
 rings:UnityRing[];beam?:UnityBeam;legacy:UnityLegacy[];
 spirits:UnitySpirit[];echoes:UnityEcho[];layers:UnityLayer[];
 ranks:Partial<Record<UnityId,number>>;
 purchases:{id:UnityId;offerId:string;revision:number;rank:number;oldRank:number;paid:{minerals:number;gas:number};progress:number}[];
 active:number;orangeAt?:number;orangeStarts?:OrangeStarts;rng:number;stage:string;serial:number;log:UnityReceipt[];
 clocks:Record<string,number>;seen:Record<string,number>;
}
export function newUnity(seed:number):UnityState{return {spells:[],phrases:[],areas:[],rings:[],legacy:[],spirits:[],echoes:[],layers:[],ranks:{},purchases:[],active:0,rng:(seed^0x68ac5371)>>>0,stage:'',serial:0,log:[],clocks:{},seen:{}};}
export function unityRank(w:World,k:UnityShort){
 const s=w.expedition.unity,r=s?.ranks[`UNI-${k}`]??0;
 return r&&s&&isOrangeShort(k)?Math.min(3,1+Math.floor((s.active-(s.orangeStarts?.[k]??s.orangeAt??0)+1e-7)/120)):r;
}
export function unityValue(w:World,k:UnityShort,axis:string){
 const rank=unityRank(w,k);if(!rank)return 0;
 const value=UNITY_BY_ID[`UNI-${k}`].params[axis];return Array.isArray(value)?value[rank-1]:value??0;
}
export function unityRoll(s:UnityState,chance:number){
 if(chance<=0)return false;s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296*100<chance;
}
export function validateUnity(s:UnityState|undefined,race:string){
 if(s===undefined)return;
 const nonneg=(n:number)=>Number.isFinite(n)&&n>=0,fail=()=>{throw Error('意念合一战局状态无效');};
 if(!s||race!=='protoss'||!s.ranks||!s.clocks||!s.seen||!Array.isArray(s.purchases)||!Array.isArray(s.log)||s.log.length>128||!nonneg(s.active)||!Number.isSafeInteger(s.serial)||s.serial<0||!Number.isInteger(s.rng)||s.rng<0||s.rng>0xffffffff||![...Object.values(s.clocks),...Object.values(s.seen)].every(nonneg))fail();
 if(!Array.isArray(s.spells)||s.spells.some(p=>![p.source,p.born,p.amount,p.until,p.end].every(nonneg)||!p.received||!Object.values(p.received).every(nonneg)))fail();
 if(!Array.isArray(s.phrases)||s.phrases.some(p=>![p.id,p.source,p.target,p.born,p.generation,p.amount,p.at].every(nonneg)||![p.point?.x,p.point?.z].every(Number.isFinite)))fail();
 if(!Array.isArray(s.areas)||s.areas.some(p=>!p.root||!Array.isArray(p.targets)||!nonneg(p.until)))fail();
 if(s.legacy?.some(p=>!p.family||!Number.isSafeInteger(p.slot)||p.slot<0||![p.source,p.born,p.heir,p.heirBorn,p.damage,p.shield].every(nonneg)))fail();
 if(!Array.isArray(s.rings)||!Array.isArray(s.legacy)||s.legacy.length>16||s.rings.some(p=>![p.source,p.target,p.born,p.generation,p.at,p.until,p.amount,p.radius,p.rank].every(nonneg)||!Array.isArray(p.chain)||p.chain.length>4))fail();
 if(s.beam&&(s.beam.flying!==undefined&&typeof s.beam.flying!=='boolean'||![s.beam.width,s.beam.duration,s.beam.ground,s.beam.air,s.beam.start,s.beam.sample].every(nonneg)||!Array.isArray(s.beam.hit)||!s.beam.previous))fail();
 if(!Array.isArray(s.spirits)||!Array.isArray(s.echoes)||!Array.isArray(s.layers)||s.spirits.length>16||s.echoes.length>49||new Set(s.spirits.map(p=>p.family)).size!==s.spirits.length||s.echoes.filter(p=>p.kind==='hero').length>1)fail();
 for(const p of s.spirits)if(!p.family||!p.model||p.windup&&(!nonneg(p.windup.at)||![p.windup.x,p.windup.z].every(Number.isFinite))||p.ammo!==undefined&&(!Number.isInteger(p.ammo)||p.ammo<0)||p.reload!==undefined&&!nonneg(p.reload)||![p.id,p.source,p.generation,p.ready,p.power,p.range,p.period].every(nonneg)||![p.x,p.z].every(Number.isFinite))fail();
 for(const p of s.echoes)if(!p.family||!['blood','elite','hero'].includes(p.kind)||![p.id,p.generation,p.source,p.sourceBorn,p.until,p.hpFactor].every(nonneg)||s.echoes.filter(q=>q.kind!=='hero'&&q.family===p.family).length>3)fail();
 for(const p of s.layers)if(!isUnityId('UNI-'+p.card)||![p.target,p.born,p.amount,p.until].every(nonneg))fail();
 for(const [k,v] of Object.entries(s.ranks)){
  if(!isUnityId(k))throw Error('合一卡号无效');
  const c=UNITY_BY_ID[k];if(!Number.isInteger(v)||v<1||v>c.maxRank||c.requires&&!s.ranks[c.requires])fail();
 }
 if(hasOrangeRank(s.ranks,'UNI-')&&(!nonneg(s.orangeAt!)||s.orangeAt!>s.active)
  ||!validOrangeStarts(s.orangeStarts,s.ranks,'UNI-',s.active,s.orangeAt??0)||new Set(s.purchases.map(p=>p.offerId)).size!==s.purchases.length)fail();
 for(const p of s.purchases)if(!isUnityId(p.id)||!p.offerId||p.rank!==p.oldRank+1||p.rank>(s.ranks[p.id]??0)||![p.oldRank,p.paid?.minerals,p.paid?.gas,p.revision,p.progress].every(nonneg))fail();
 for(const e of s.log)if(!isUnityId('UNI-'+e.id)||!e.from||!e.to||![e.at,e.amount].every(nonneg)||![e.from.x,e.from.z,e.to.x,e.to.z].every(Number.isFinite))fail();
}

export function validateUnityBodies(s:UnityState|undefined,bodies:Map<number,Entity>){
 const fail=()=>{throw Error('意念合一投影与战斗实体不匹配');};
 const echoes=new Map((s?.echoes??[]).map(v=>[v.id,v]));
 if(echoes.size!==(s?.echoes.length??0))fail();
 for(const e of echoes.values()){
  const body=bodies.get(e.id);
  if(!body||body.bornAt!==e.generation||body.temporaryKind!=='unity-echo'||!body.temporary||body.heroId||body.hp<=0||body.team!=='player'||body.race!=='protoss')fail();
  if(e.kind==='hero'?!s?.ranks['UNI-O01']:!s?.ranks['UNI-G03'])fail();
  if(e.hangar&&(!['carrier'].includes(body!.unitType)&&e.family!=='hero/purifier_flagship'||!Number.isInteger(e.hangar.count)||e.hangar.count<1||![e.hangar.range,e.hangar.round,e.hangar.ready,e.hangar.period].every(n=>Number.isFinite(n)&&n>=0)))fail();
  if(e.kind==='elite'&&(!s?.ranks['UNI-N05']||!body?.eliteId)||!s?.ranks['UNI-N05']&&e.kind!=='hero'&&s?.echoes.filter(v=>v.family===e.family).length!==1)fail();
 }
 for(const u of bodies.values()){
  if(u.temporaryKind==='unity-echo'&&u.hp>0&&!echoes.has(u.id))fail();
  if((u.unityShot||u.unityStats||u.unitySpacing!==undefined)&&(!s||u.owner!=='terran'||u.race!=='protoss'))fail();
  if(u.unityShot&&(!Number.isFinite(u.unityShot.factor)||u.unityShot.factor<0)||u.unityStats&&!Object.values(u.unityStats).every(n=>Number.isFinite(n)&&n>=0)||u.unitySpacing!==undefined&&!(u.unitySpacing>0&&u.unitySpacing<=1))fail();
 }
 if(s?.spirits.length&&(!s.ranks['UNI-N01']||s.spirits.some(p=>bodies.has(p.id))))fail();
 if(s?.beam&&(!s.ranks['UNI-O03']||new Set(s.beam.hit).size!==s.beam.hit.length||![s.beam.from,s.beam.center,s.beam.normal,...Object.values(s.beam.previous)].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z))))fail();
}
