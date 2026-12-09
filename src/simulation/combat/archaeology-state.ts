import {HERO_IDS_BY_RACE} from '../../data/heroes';
import type {Entity} from '../types';
import {ARC_FORMS,ARC_GLYPHS,ARC_BY_ID,arcParam,isArcId,type ArcId,type ArcShort} from '../../data/protoss-archaeology';
import type {World} from '../world';
import type {Point} from '../types';
import {isOrangeShort,validOrangeStarts,type OrangeStarts} from './orange-maturation';

export interface ArcField {
 strength?:number;serial:number;card:ArcShort;rank:number;source:number;generation:number;center:Point;axis:Point;
 writtenTick:number;activeTick:number;expireTick:number;lastPulse:number;nextShot:number;
 radius:number;length:number;width:number;power:number;consumed:number[];closed:boolean;
}
export interface ArcMember {
 guardianRounds?:number;phaseTarget?:number;phaseBorn?:number;interceptLoaded?:boolean;groundSinceIntercept?:boolean;lastIntercept?:number;
 chargeStart?:number;chargeCarry?:number;carryUntil?:number;usedCarry?:boolean;
 beamCap?:number;beamSeat?:number;precharge?:number;orbReady?:number;blastReady?:number;sealed?:number;legacyShield?:number;legacyUntil?:number;moveSlowUntil?:number;slowUntil?:number;legacy?:number;lineReady?:number;born:number;rounds:number;lastRound:number;shotReady:number;calibrated:boolean;
 shieldReady:number;shieldAt:number;lastHit:number;evadeUntil:number;evadeReady:number;reflectReady:number;
}
export interface ArcState {
 gloryRule?:1;
 navigation?:ReturnType<typeof import('./psionic-navigation').capturePsiNavigation>;
 spirit?:import('../../data/heroes').HeroId;independent:Partial<Record<'fort'|'carrier',{stage:string;id:number;next:number;side:number;sweep?:{p:Point;axis:Point;at:number;samples:number}}>>;
 weakness:Record<number,{until:number;born:number}>;
 ranks:Partial<Record<ArcId,number>>;purchases:{offerId:string;id:ArcId;rank:number;progress:number;revision:number;paid:{minerals:number;gas:number}}[];
 shots:Record<string,import('./archaeology-weapons').ArcShot>;wedges:Record<string,boolean>;blades:import('./archaeology-weapons').ArcBlade[];hot:string[];
 eyes?:Record<number,import('./archaeology-guardian').GuardianSweep>;
 echoes?:{source:Entity;target:number;born:number;at:number;damage:number;card:'G01'|'B07'}[];
 cuts:import('./archaeology-signatures').ArcCut[];orbs:import('./archaeology-signatures').ArcOrb[];
 beams:Record<number,{source:number;until:number;haste:number;after?:boolean;start?:number}>;debuffs:Record<number,{born:number;until:number;cut:number;flash?:number}>;
 shrines:string[];legacy:Record<string,number>;soloGranted:string[];serial:number;active:number;orangeAt:number;orangeStarts?:OrangeStarts;stage:string;clocks:Record<string,number>;fields:ArcField[];
 members:Record<number,ArcMember>;random:Partial<Record<ArcShort,number>>;seed:number;
 log:{serial:number;at:number;card:ArcShort;phase:string;from:Point;to:Point;amount:number;source:number;target:number}[];
}
export function newArc(seed:number):ArcState{return {gloryRule:1,independent:{},weakness:{},ranks:{},purchases:[],shots:{},wedges:{},blades:[],hot:[],cuts:[],orbs:[],beams:{},debuffs:{},shrines:[],legacy:{},soloGranted:[],serial:0,active:0,orangeAt:0,stage:'',clocks:{},fields:[],members:{},random:{},seed:seed>>>0,log:[]};}
export function arcRank(w:World,id:ArcShort){
 const s=w.expedition?.archaeology,r=s?.ranks[`ARC-${id}`]??0;
 return r&&s&&isOrangeShort(id)?Math.min(3,1+Math.floor((s.active-(s.orangeStarts?.[id]??s.orangeAt))/120)):r;
}
export function av(w:World,id:ArcShort,key:string){return arcParam(id,arcRank(w,id),key);}
export function ancientMoving(w:World){return !!(w.order&&!w.order.arrived)||Math.hypot(w.marchDirection.x,w.marchDirection.z)>.01;}
export function arcRoll(s:ArcState,id:ArcShort){
 let x=s.random[id]??(s.seed^Math.imul(id.charCodeAt(0)*100+Number(id.slice(1)),0x9e3779b1));
 x=(Math.imul(x,1664525)+1013904223)>>>0;s.random[id]=x;return x/4294967296;
}
export function arcMember(s:ArcState,id:number,born:number){
 if(s.members[id]?.born!==born)s.members[id]={born,rounds:0,lastRound:born,shotReady:0,calibrated:false,shieldReady:0,shieldAt:0,lastHit:born,evadeUntil:0,evadeReady:0,reflectReady:0};
 return s.members[id];
}
export function arcEvent(w:World,card:ArcShort,phase:string,from:Point,to:Point,amount=0,source=0,target=0){
 const s=w.expedition.archaeology!;s.log.push({serial:++s.serial,at:w.time,card,phase,from:{x:from.x,z:from.z},to:{x:to.x,z:to.z},amount,source,target});
 if(s.log.length>192)s.log.splice(0,64);
}
export function validateArc(s:ArcState|undefined,race:string){
 if(s===undefined)return;
 const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
 const tick=(v:unknown)=>num(v)&&Number.isSafeInteger(v);
 const pt=(p:Point)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
 const bad=()=>{throw Error('辉煌神灵续战记录无效');};
 if(!s||!s.shots||!s.wedges||!Array.isArray(s.blades)||!Array.isArray(s.hot)||!Array.isArray(s.shrines)||!s.legacy||!Array.isArray(s.soloGranted)||new Set(s.soloGranted).size!==s.soloGranted.length||race!=='protoss'||!s.ranks||!s.clocks||!s.members||!s.random||!tick(s.serial)||!tick(s.seed)||typeof s.stage!=='string'||!num(s.active)||!num(s.orangeAt)||s.orangeAt>s.active||!Array.isArray(s.purchases)||!Array.isArray(s.log)||s.log.length>192||!Array.isArray(s.fields)||s.fields.length>48)bad();
 for(const [id,r] of Object.entries(s.ranks))if(!isArcId(id)||!Number.isInteger(r)||r<1||r>ARC_BY_ID[id].maxRank)bad();
 if(s.gloryRule!==undefined&&s.gloryRule!==1)bad();
 if(!validOrangeStarts(s.orangeStarts,s.ranks,'ARC-',s.active,s.orangeAt)||!s.beams||!s.debuffs||!s.weakness||!s.independent||!Array.isArray(s.cuts)||!Array.isArray(s.orbs))bad();
 if(s.spirit&&(!s.ranks['ARC-O02']||!HERO_IDS_BY_RACE.protoss.some(h=>h===s.spirit)))bad();
 const distinctIds=(v:number[])=>Array.isArray(v)&&v.every(tick)&&new Set(v).size===v.length;
 const carrierOrFort=(k:string)=>k==='carrier'||k==='fort';
 for(const [k,j] of Object.entries(s.independent)){
  if(!carrierOrFort(k)||!s.ranks[k==='fort'?'ARC-O01':'ARC-N02']||typeof j.stage!=='string'||!tick(j.id)||!num(j.next)||!num(j.side))bad();
  if(j.sweep&&(k!=='carrier'||!pt(j.sweep.p)||!pt(j.sweep.axis)||!num(j.sweep.at)||!tick(j.sweep.samples)||j.sweep.samples>5))bad();
 }
 for(const [key,v] of Object.entries(s.shots))if(!v||v.key!==key||!tick(v.target)||!tick(v.round)||!num(v.at)||!num(v.factor)||!num(v.wide)||!tick(v.shards)||typeof v.lance!=='boolean'||typeof v.heat!=='boolean'||typeof v.contact!=='boolean')bad();
 for(const b of s.blades)if(!b||!tick(b.id)||!tick(b.source)||b.origin&&(b.origin.id!==b.source||b.origin.bornAt!==b.born)||!pt(b.start)||!pt(b.end)||![b.born,b.at,b.damage].every(num)||!distinctIds(b.out)||!distinctIds(b.back))bad();
 if(s.eyes&&Object.values(s.eyes).some(e=>!pt(e.origin)||!pt(e.center)||!num(e.at)||![2,2.4,3,3.6].includes(e.width)||typeof e.air!=='boolean'||!tick(e.target)||!tick(e.sequence)))bad();
 if(s.echoes!==undefined&&(!Array.isArray(s.echoes)||s.echoes.some(e=>!tick(e.source?.id)||!tick(e.target)||!num(e.born)||!num(e.at)||!num(e.damage)||!['G01','B07'].includes(e.card))))bad();
 for(const o of s.orbs)if(!o||!tick(o.id)||!pt(o.from)||!pt(o.axis)||!num(o.at)||!num(o.damage)||!tick(o.source?.id)||!distinctIds(o.hits))bad();
 for(const c of s.cuts)if(!c||!tick(c.source?.id)||!tick(c.target)||!num(c.born)||!num(c.next)||!num(c.damage)||!num(c.crit)||!tick(c.left)||c.left>2)bad();
 for(const v of Object.values(s.beams))if(!v||!tick(v.source)||!num(v.until)||!num(v.haste))bad();
 for(const v of Object.values(s.debuffs))if(!v||!num(v.born)||!num(v.until)||!num(v.cut)||v.cut>100)bad();
 for(const v of Object.values(s.weakness))if(!v||!num(v.born)||!num(v.until))bad();
 if([...s.hot,...s.shrines,...s.soloGranted].some(f=>typeof f!=='string')||s.soloGranted.some(f=>!ARC_FORMS.some(v=>v.family===f))||Object.values(s.legacy).some(v=>!tick(v)))bad();
 const ids=new Set<string>();
 for(const p of s.purchases){if(!p||!isArcId(p.id)||typeof p.offerId!=='string'||!p.offerId||ids.has(p.offerId)||!tick(p.revision)||!tick(p.rank)||p.rank<1||p.rank>(s.ranks[p.id]??0)||!tick(p.paid?.minerals)||!tick(p.paid?.gas)||p.progress!==(ARC_BY_ID[p.id].purchase==='white-rank'&&p.rank>1?0:1))bad();ids.add(p.offerId);}
 if(Object.values(s.clocks).some(v=>!num(v))||Object.entries(s.random).some(([id,v])=>!isArcId('ARC-'+id)||!tick(v)||v>0xffffffff))bad();
 const seen=new Set<number>();
 for(const f of s.fields){
  if(!f||!ARC_GLYPHS.some(g=>g.cards.some(id=>id==='ARC-'+f.card))||!isArcId('ARC-'+f.card)||!tick(f.serial)||seen.has(f.serial)||!pt(f.center)||!pt(f.axis)||Math.abs(Math.hypot(f.axis.x,f.axis.z)-1)>1e-5||!tick(f.rank)||f.rank<1||f.rank>3||![f.writtenTick,f.activeTick,f.expireTick,f.nextShot].every(tick)||f.activeTick<f.writtenTick||f.expireTick<=f.activeTick||![f.radius,f.width,f.length,f.power].every(num)||!Array.isArray(f.consumed)||!f.consumed.every(tick)||!Number.isSafeInteger(f.lastPulse)||!num(f.generation)||!tick(f.source)||typeof f.closed!=='boolean')bad();seen.add(f.serial);
 }
 for(const [id,m] of Object.entries(s.members))if(!tick(Number(id))||!m||Object.values(m).some(v=>typeof v!=='boolean'&&!num(v)))bad();
}

export function validateArcBodies(s:ArcState|undefined,bodies:Map<number,Entity>){
 const spheres=new Map<string,number>();let purple=0;
 for(const u of bodies.values()){
  if(!(u.arcForm||u.arcSphere||u.arcIndependent||u.arcShot))continue;
  if(!s)throw Error('古代成员缺少分支记录');
  if(u.arcForm){const f=ARC_FORMS.find(v=>v.id===u.arcForm);if(!f||u.unitType!==f.family||!s.ranks[f.card as ArcId]||u.temporary||u.heroId||u.team!=='player')throw Error('古兵家族与军籍不符');}
  if(u.arcIndependent&&(!u.temporary||u.heroId||u.summonKind||!s.independent[u.arcIndependent]||u.hp>0&&u.id!==s.independent[u.arcIndependent]?.id))throw Error('独立古舰席位无效');
  const b=u.arcSphere;if(!b)continue;
  if(!['blue','red','purple'].includes(b.kind)||u.unitType!==(b.kind==='blue'?'high_templar':'dark_templar')||u.eliteId||u.heroId||u.temporary||u.team!=='player'||!Number.isInteger(b.level)||b.level<1||b.level>5||[b.hp,b.shield,b.dps,b.armor,b.shieldArmor,b.born,b.ready].some(n=>!Number.isFinite(n)||n<0))throw Error('执政官军籍或继承面板无效');
  if(u.hp<=0)continue;
  if(b.kind==='purple'&&++purple>1)throw Error('紫球重复');
  const count=(spheres.get(u.unitType)??0)+1;if(count>2)throw Error('执政官席位超额');spheres.set(u.unitType,count);
 }
}
