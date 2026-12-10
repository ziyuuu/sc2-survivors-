import {isCombatOrange,ORANGE_MAX_TICKS,type OrangeCombatTicks} from '../../data/orange-combat-growth';
import {ARC_CARDS,ARC_BY_ID,isArcId,type ArcId} from '../../data/protoss-archaeology';
import {arcPrerequisite} from './archaeology-acquisition';
import {UNITY_CARDS,UNITY_BY_ID,isUnityId,type UnityId} from '../../data/protoss-unity';
import {PSIONIC_CARDS,PSIONIC_BY_ID,isPsionicId,type PsionicId} from '../../data/protoss-psionic';
import {PLAGUE_CARDS,PLAGUE_BY_ID,isPlagueId,type PlagueId} from '../../data/zerg-plague';
import {EVOLUTION_CARDS,EVOLUTION_BY_ID,isEvoId,type EvolutionId} from '../../data/zerg-evolution';
import {ZERG_SWARM_BY_ID,ZERG_SWARM_CARDS,isZswId,type ZswCardId} from '../../data/zerg-swarm';
import {swarmRoll,type ZergSwarmState} from '../combat/zerg-swarm-state';
import {BIO_BY_ID,BIO_CARDS,isBioId,type BioId} from '../../data/terran-bio';
import {bioRank,type BioState} from '../combat/bio-state';
import {ARMED_CARDS,ARMED_CARD_BY_ID,ARMED_RULES,type ArmedCard} from '../../data/terran-armed-support';
import {DOOMSDAY_CARDS,DOOMSDAY_CARD_BY_ID,isDoomsdayId,type DoomsdayId} from '../../data/terran-doomsday';
import {doomsdayRank,newDoomsdayState,type DoomsdayState} from '../combat/doomsday-state';
import type {ExpeditionState} from '../expedition-state';
import type {ShopSupportState} from '../combat/shop-support';

export type ArmedId=ArmedCard['id'];
export type BuildCardId=ArmedId|DoomsdayId|BioId|ZswCardId|EvolutionId|PlagueId|PsionicId|UnityId|ArcId;
export type BuildBranch='armed'|'doomsday'|'bio'|'zerg-swarm'|'zerg-evolution'|'zerg-plague'|'protoss-psionic'|'protoss-unity'|'protoss-archaeology';
export interface BuildMilestone {id:string;branch:BuildBranch;at:number;offers:BuildCardId[];claimed:BuildCardId|null;deferredWindow?:number}
export interface BuildProgress {counts:Partial<Record<BuildBranch,number>>;main:BuildBranch|null;milestones:BuildMilestone[];orangeAt?:number;orange:BuildCardId|null;extraOrange?:BuildMilestone[];orangeCombatTicks?:OrangeCombatTicks}
export interface ArmedPurchaseReceipt {offerId:string;cardId:ArmedId;rank:number;progress:number}
export const newBuildProgress=():BuildProgress=>({counts:{},main:null,milestones:[],orange:null});
export function buildCard(id:BuildCardId){return isArcId(id)?ARC_BY_ID[id]:isUnityId(id)?UNITY_BY_ID[id]:isPsionicId(id)?PSIONIC_BY_ID[id]:isPlagueId(id)?PLAGUE_BY_ID[id]:isEvoId(id)?EVOLUTION_BY_ID[id]:isZswId(id)?ZERG_SWARM_BY_ID[id]:isBioId(id)?BIO_BY_ID[id]:isDoomsdayId(id)?DOOMSDAY_CARD_BY_ID[id]:ARMED_CARD_BY_ID[id];}
export function buildCardBranch(id:BuildCardId):BuildBranch{return isArcId(id)?'protoss-archaeology':isUnityId(id)?'protoss-unity':isPsionicId(id)?'protoss-psionic':isPlagueId(id)?'zerg-plague':isEvoId(id)?'zerg-evolution':isZswId(id)?'zerg-swarm':isBioId(id)?'bio':isDoomsdayId(id)?'doomsday':'armed';}
const catalogue=(branch:BuildBranch)=>branch==='protoss-archaeology'?ARC_CARDS:branch==='protoss-unity'?UNITY_CARDS:branch==='protoss-psionic'?PSIONIC_CARDS:branch==='zerg-plague'?PLAGUE_CARDS:branch==='zerg-evolution'?EVOLUTION_CARDS:branch==='armed'?ARMED_CARDS:branch==='doomsday'?DOOMSDAY_CARDS:branch==='zerg-swarm'?ZERG_SWARM_CARDS:BIO_CARDS;
const branchOranges=new Map<BuildBranch,BuildCardId[]>();
function orangeCards(branch:BuildBranch){
 const cached=branchOranges.get(branch);
 if(cached)return cached;
 const ids=catalogue(branch).filter(c=>c.purchase==='orange').map(c=>c.id);
 branchOranges.set(branch,ids);
 return ids;
}
const extraOrangeId=(branch:BuildBranch,at:number)=>`${branch}:orange:${at}`;
const firstOrangeAt=(b:BuildProgress)=>b.orangeAt??(b.orange?ARMED_RULES.orangeAt:undefined);
const terranBranch=(branch:BuildBranch)=>branch==='armed'||branch==='doomsday'||branch==='bio';
export function buildOrangeClaims(b:BuildProgress|undefined):BuildCardId[]{
 if(!b?.orange)return [];
 return [b.orange,...(b.extraOrange??[]).flatMap(m=>m.claimed?[m.claimed]:[])];
}
/** A claim made on an older version has no recorded elapsed combat time. */
export function restoreOrangeCombatTicks(b:BuildProgress){
 for(const id of buildOrangeClaims(b))if(isCombatOrange(id))(b.orangeCombatTicks??={})[id]??=0;
}
function validateOrangeCombatTicks(b:BuildProgress){
 const clocks=b.orangeCombatTicks;
 if(clocks===undefined)return;
 const owned=buildOrangeClaims(b).filter(isCombatOrange);
 if(!clocks||typeof clocks!=='object'||Array.isArray(clocks)||!owned.length)throw Error('橙卡交战计时无效');
 // Older versions preserve tracked clocks when they append later claims. Every recorded key must match that owned prefix.
 const recorded=Object.keys(clocks).length;
 if(recorded>owned.length)throw Error('橙卡交战计时无效');
 let previous=ORANGE_MAX_TICKS;
 for(let i=0;i<recorded;i++){
  const id=owned[i],ticks=Object.hasOwn(clocks,id)?clocks[id]:undefined;
  if(typeof ticks!=='number'||!Number.isSafeInteger(ticks)||ticks<0||ticks>previous)throw Error('橙卡交战计时无效');
  previous=ticks;
 }
}
export function isBuildOrangeMilestone(b:BuildProgress,m:BuildMilestone){
 return m.at===b.orangeAt||m.id===extraOrangeId(m.branch,m.at);
}
export function ordinaryBuildCardAllowed(s:ExpeditionState,id:BuildCardId){const c=buildCard(id);return !!c&&s.race===(isArcId(id)||isUnityId(id)||isPsionicId(id)?'protoss':isZswId(id)||isEvoId(id)||isPlagueId(id)?'zerg':'terran')&&c.purchase!=='node'&&c.purchase!=='orange'&&(c.quality!=='purple'||s.build?.main===buildCardBranch(id));}
/** First earned milestone wins, including old deferred saves; frozen candidates stay intact. */
export function lockEarnedBuildBranch(b:BuildProgress){
 const previous=b.main;
 if(!b.main)b.main=b.milestones.find(m=>m.at===ARMED_RULES.nodeEvery)?.branch??null;
 if(b.main)b.milestones=b.milestones.filter(m=>m.branch===b.main);
 for(const m of b.milestones)delete m.deferredWindow;
 return previous===null&&b.main!==null;
}
export function buildCardRank(s:ExpeditionState,id:BuildCardId){return isArcId(id)?s.archaeology?.ranks[id]??0:isUnityId(id)?s.unity?.ranks[id]??0:isPsionicId(id)?s.psionic?.ranks[id]??0:isPlagueId(id)?s.plague?.ranks[id]??0:isEvoId(id)?s.evolution?.ranks[id]??0:isZswId(id)?s.zergSwarm?.ranks[id]??0:isBioId(id)?bioRank(s,id):isDoomsdayId(id)?doomsdayRank(s.doomsday,id):armedRank(s.support,id);}
export function addBuildProgress(s:ExpeditionState,branch:BuildBranch,progress:number){
 const b=s.build??=newBuildProgress();b.counts[branch]=(b.counts[branch]??0)+progress;
 if(b.main&&b.main!==branch)return;
 const count=b.counts[branch]!,step=ARMED_RULES.nodeEvery;
 const third=step*ARMED_RULES.orangeClaims;
 for(let at=step;at<=Math.min(count,third);at+=step)addMilestone(b,branch,at);
 lockEarnedBuildBranch(b);
 syncOrangeMilestones(b);
}
function addMilestone(b:BuildProgress,branch:BuildBranch,at:number){
 const id=branch+':'+at;
 if(!b.milestones.some(m=>m.id===id))b.milestones.push({id,branch,at,offers:[],claimed:null});
}
/** A historical purple receipt can share a threshold with a new orange reward. */
function syncOrangeMilestones(b:BuildProgress){
 const first=firstOrangeAt(b),branch=b.main;
 if(first===undefined||!branch)return;
 const count=b.counts[branch]??0,step=ARMED_RULES.nodeEvery;
 if(!b.orange){
  if(count>=first)addMilestone(b,branch,first);
  return;
 }
 const taken=buildOrangeClaims(b).length,limit=orangeCards(branch).length;
 if(taken<limit){
  const at=first+taken*step;
  if(at<=count&&(b.extraOrange?.length??0)===taken-1){
   (b.extraOrange??=[]).push({id:extraOrangeId(branch,at),branch,at,offers:[],claimed:null});
  }
 }else if(terranBranch(branch)){
  const previous=b.milestones.at(-1);
  if(previous?.claimed){
   const at=Math.max(previous.at+step,first+limit*step);
   if(at<=count)addMilestone(b,branch,at);
  }
 }
}
/** Give a frozen legacy purple choice its original place, ahead of a backfilled orange. */
export function buildChoiceMilestones(b:BuildProgress){
 const pending=new Map<BuildBranch,BuildMilestone>();
 for(const m of b.milestones){
  if(!m.claimed&&(!b.main||b.main===m.branch)&&!pending.has(m.branch))pending.set(m.branch,m);
 }
 const primary=[...pending.values()];
 if(!b.orange||!b.main||buildOrangeClaims(b).length===orangeCards(b.main).length)return primary;
 const next=b.extraOrange?.find(m=>!m.claimed);
 return [...primary.filter(m=>m.offers.length>0),...(next?[next]:[])];
}
export function doomsdayPurchaseLegal(s:ExpeditionState,id:DoomsdayId){
 const c=DOOMSDAY_CARD_BY_ID[id];
 return ordinaryBuildCardAllowed(s,id)&&doomsdayRank(s.doomsday,id)<c.maxRank;
}
/** Effect executors validate before this commit; this never grants historical progress. */
export function recordDoomsdayPurchase(s:ExpeditionState,id:DoomsdayId,offerId:string){
 if(!doomsdayPurchaseLegal(s,id)||s.doomsday?.purchases.some(p=>p.offerId===offerId))return false;
 const a=s.doomsday??=newDoomsdayState(),c=DOOMSDAY_CARD_BY_ID[id],rank=doomsdayRank(a,id)+1;
 const progress=c.purchase==='white-rank'&&rank>1?0:1;
 a.ranks[id]=rank;a.purchases.push({offerId,cardId:id,rank,progress});addBuildProgress(s,'doomsday',progress);
 return true;
}
export const LEGACY_ARMED={G01:'mines',G02:'terran.bunker',G07:'terran.ricochet',G08:'mutation',B07:'terran.missiles',B09:'terran.overdrive'} as const;
export function armedRank(s:ShopSupportState,id:ArmedId):number {
 const stored=s.armed?.ranks[id]??0,legacy=LEGACY_ARMED[id as keyof typeof LEGACY_ARMED];
 return Math.max(stored,!legacy?0:legacy in s.levels?s.levels[legacy as keyof typeof s.levels]:s.unique.levels[legacy as keyof typeof s.unique.levels]??0);
}
export function armedPurchaseLegal(s:ShopSupportState,id:ArmedId){
 const c=ARMED_CARD_BY_ID[id],rank=armedRank(s,id);if(!c||c.purchase==='node'||c.purchase==='orange')return false;
 return c.purchase==='white-rank'||c.purchase==='rank'?rank<ARMED_RULES.maxRank:c.purchase==='reserve'?rank===0||(s.armed?.reserves[id]??0)<ARMED_RULES.reserveLimit:rank===0;
}
/** Called once after a real wallet/effect transaction; old acquisitions never backfill progress. */
export function recordArmedPurchase(s:ExpeditionState,id:ArmedId,offerId:string,previousRank:number){
 const a=s.support.armed!;if(a.purchases.some(r=>r.offerId===offerId))return false;
 const c=ARMED_CARD_BY_ID[id];if(c.purchase==='orange'||c.purchase==='node')return false;
 const rank=c.purchase==='white-rank'||c.purchase==='rank'?previousRank+1:1;
 a.ranks[id]=rank;
 if(c.purchase==='reserve'&&previousRank>0)a.reserves[id]=(a.reserves[id]??0)+1;
 const progress=c.purchase==='white-rank'&&previousRank>0?0:1;
 a.purchases.push({offerId,cardId:id,rank,progress});addBuildProgress(s,'armed',progress);
 return true;
}
export function buildNodeLegal(s:ExpeditionState,id:BuildCardId){
 const card=buildCard(id);
 if(s.race!==(isArcId(id)||isUnityId(id)||isPsionicId(id)?'protoss':isZswId(id)||isEvoId(id)||isPlagueId(id)?'zerg':'terran')||!card)return false;
 if(isArcId(id)&&!arcPrerequisite(s,id))return false;
 if(isUnityId(id)){const pre=UNITY_BY_ID[id].requires;if(pre&&!s.unity?.ranks[pre])return false;}
 if(card.purchase==='orange')return !buildOrangeClaims(s.build).includes(id);
 if(isArcId(id)||isUnityId(id)||isPsionicId(id)||isZswId(id)||isEvoId(id)||isPlagueId(id))return card.purchase==='node'&&buildCardRank(s,id)<3;
 const reserves=isBioId(id)?s.bio?.nodeReserves[id]:isDoomsdayId(id)?s.doomsday?.nodeReserves[id]:s.support.armed?.nodeReserves[id];
 return card.purchase==='node'&&(reserves??0)<ARMED_RULES.reserveLimit;
}
/** Keep frozen candidates, including the two cards promised by older saves. */
export function prepareBuildChoices(s:ExpeditionState,random:()=>number,ready:(id:BuildCardId)=>boolean=()=>true){
 const b=s.build;if(!b)return;
 syncOrangeMilestones(b);
 for(const m of buildChoiceMilestones(b)){
  if(isBuildOrangeMilestone(b,m)){
   if(!m.offers.length)m.offers=orangeCards(m.branch).filter(id=>buildNodeLegal(s,id));
   continue;
  }
  if(m.offers.length===3)continue;
  const legal=catalogue(m.branch).filter(c=>c.purchase==='node'&&ready(c.id)&&buildNodeLegal(s,c.id)&&!m.offers.includes(c.id)).map(c=>c.id);
  if(legal.length+m.offers.length<3)continue;
  const fresh=legal.filter(id=>!buildCardRank(s,id)),repeat=legal.filter(id=>buildCardRank(s,id)>0);
  const draw=m.branch==='zerg-swarm'&&s.zergSwarm?()=>swarmRoll(s.zergSwarm!,'offers'):random;
  if((m.branch.startsWith('zerg-')||m.branch.startsWith('protoss-'))&&repeat.length&&!m.offers.some(id=>buildCardRank(s,id)))m.offers.push(repeat.splice(Math.floor(draw()*repeat.length),1)[0]);
  for(const pool of [fresh,repeat])while(pool.length&&m.offers.length<3){
   const index=Math.min(pool.length-1,Math.floor(Math.max(0,draw())*pool.length));
   m.offers.push(pool.splice(index,1)[0]);
  }
 }
}
/** Start counting toward the first orange only once the third purple claim has settled. */
export function scheduleOrangeChoice(b:BuildProgress){
 if(b.orange||b.orangeAt!==undefined||!b.main)return;
 const claimed=b.milestones.filter(m=>m.branch===b.main&&m.claimed);
 if(claimed.length>=ARMED_RULES.orangeClaims)b.orangeAt=(b.counts[b.main]??0)+ARMED_RULES.nodeEvery;
}
function validateExtraOrange(b:BuildProgress){
 if(b.extraOrange===undefined)return;
 const first=firstOrangeAt(b),branch=b.main;
 if(!Array.isArray(b.extraOrange)||!b.orange||!branch||first===undefined)throw Error('追加橙节点无效');
 const pool=orangeCards(branch),owned=[b.orange];
 if(b.extraOrange.length>=pool.length)throw Error('追加橙节点数量无效');
 for(const [index,m] of b.extraOrange.entries()){
  const at=first+(index+1)*ARMED_RULES.nodeEvery;
  if(!m||m.branch!==branch||m.at!==at||m.at>(b.counts[branch]??0)||m.id!==extraOrangeId(branch,at)||m.deferredWindow!==undefined||owned.length!==index+1)throw Error('追加橙节点门槛无效');
  const remaining=pool.filter(id=>!owned.includes(id));
  if(!Array.isArray(m.offers)||(m.offers.length!==0&&m.offers.length!==remaining.length)||new Set(m.offers).size!==m.offers.length||
     m.offers.some(id=>!remaining.includes(id))||m.claimed!==null&&!m.offers.includes(m.claimed))throw Error('追加橙节点选择无效');
  if(m.claimed)owned.push(m.claimed);
 }
}
export function validateBuildProgress(b:BuildProgress|undefined,support?:ShopSupportState,doomsday?:DoomsdayState,bio?:BioState,swarm?:ZergSwarmState,race?:string,evolution?:ExpeditionState["evolution"],plague?:ExpeditionState["plague"],psionic?:ExpeditionState["psionic"],unity?:ExpeditionState["unity"],arc?:ExpeditionState["archaeology"]){
 if(b===undefined)return;
 const branches=race==='protoss'?['protoss-psionic','protoss-unity','protoss-archaeology']:race==='zerg'?['zerg-swarm','zerg-evolution','zerg-plague']:race&&race!=='terran'?[]:['armed','doomsday','bio',...(race?[]:['zerg-swarm','zerg-evolution','zerg-plague'])];
 if(!b||!b.counts||typeof b.counts!=='object'||Object.entries(b.counts).some(([key,v])=>!branches.includes(key)||!Number.isSafeInteger(v)||v!<0)||b.main!==null&&!branches.includes(b.main)||!Array.isArray(b.milestones)||b.orange!==null&&!['O01','O02','O03','M-O01','M-O02','M-O03','BIO-O01','BIO-O02','BIO-O03','ZSW-O01','ZSW-O02','ZSW-O03','EVO-O01','EVO-O02','EVO-O03','ZPL-O01','ZPL-O02','ZPL-O03','PSI-O01','PSI-O02','PSI-O03','UNI-O01','UNI-O02','UNI-O03','ARC-O01','ARC-O02','ARC-O03'].includes(b.orange))throw Error('构筑进度无效');
 if(b.main&&!(b.counts[b.main]!>=ARMED_RULES.lockAt)||new Set(b.milestones.map(m=>m.id)).size!==b.milestones.length)throw Error('构筑主分支无效');
 if(b.orangeAt!==undefined&&(!Number.isSafeInteger(b.orangeAt)||b.orangeAt<ARMED_RULES.orangeAt||!b.main||b.orangeAt>(b.counts[b.main]??0)+ARMED_RULES.nodeEvery||b.milestones.filter(m=>m.branch===b.main&&m.at<b.orangeAt!&&m.claimed).length<ARMED_RULES.orangeClaims))throw Error('橙色节点门槛无效');
 for(const m of b.milestones){
  const orange=m.at===b.orangeAt;
  const offset=b.orangeAt!==undefined&&m.at>=b.orangeAt?m.at-b.orangeAt:m.at;
  if(!branches.includes(m.branch)||(b.main!==null||m.claimed!==null)&&m.branch!==b.main||
     !Number.isSafeInteger(m.at)||m.at<ARMED_RULES.nodeEvery||offset%ARMED_RULES.nodeEvery||
     m.at>(b.counts[m.branch]??0)||m.id!==m.branch+':'+m.at)throw Error('构筑节点门槛无效');
  // A historical purple pair is valid on disk. Pending pairs gain a third card on preparation.
  if(!Array.isArray(m.offers)||!(orange?[0,3]:[0,2,3]).includes(m.offers.length)||
     new Set(m.offers).size!==m.offers.length||
     m.offers.some(id=>buildCard(id)?.purchase!==(orange?'orange':'node')||buildCardBranch(id)!==m.branch)||
     m.claimed!==null&&!m.offers.includes(m.claimed))throw Error('构筑节点选择无效');
  if(m.deferredWindow!==undefined&&(!Number.isSafeInteger(m.deferredWindow)||m.deferredWindow<1))throw Error('节点留待下关状态无效');
 }
 const last=new Map<BuildBranch,number>(),pending=new Set<BuildBranch>();
 for(const m of b.milestones){if(m.at<=(last.get(m.branch)??0)||m.claimed&&pending.has(m.branch))throw Error('构筑节点顺序无效');last.set(m.branch,m.at);if(!m.claimed)pending.add(m.branch);}
 if(b.main&&!b.milestones.some(m=>m.claimed)&&!b.milestones.some(m=>m.branch===b.main&&m.at===ARMED_RULES.nodeEvery))throw Error('构筑主分支缺少节点');
 const ultimate=b.milestones.find(m=>m.at===b.orangeAt);
 if(ultimate&&ultimate.claimed!==b.orange)throw Error('橙色节点回执无效');
 validateExtraOrange(b);
 validateOrangeCombatTicks(b);
 for(const {claimed:id} of b.extraOrange??[]){
  if(!id)continue;
  const rank=isArcId(id)?arc?.ranks[id]:isUnityId(id)?unity?.ranks[id]:isPsionicId(id)?psionic?.ranks[id]:isPlagueId(id)?plague?.ranks[id]:
   isEvoId(id)?evolution?.ranks[id]:isZswId(id)?swarm?.ranks[id]:isBioId(id)?bio?.ranks[id]:isDoomsdayId(id)?doomsday?.ranks[id]:support?.armed?.ranks[id];
  if(rank!==1)throw Error('追加橙节点回执无效');
 }
 if(b.orange){
  const id=b.orange;
  if(b.main!==buildCardBranch(id)||b.milestones.filter(m=>m.claimed&&m!==ultimate).length<ARMED_RULES.orangeClaims)throw Error('构筑橙卡成交无效');
  if(isArcId(id)){if(ultimate?.claimed!==id||arc?.ranks[id]!==1)throw Error('古代橙节点无效');return;}
  if(isUnityId(id)){if(ultimate?.claimed!==id||unity?.ranks[id]!==1)throw Error('合一橙节点无效');return;}
  if(isPsionicId(id)){if(ultimate?.claimed!==id||psionic?.ranks[id]!==1)throw Error('灵能橙节点无效');return;}
  if(isPlagueId(id)){if(ultimate?.claimed!==id||plague?.ranks[id]!==1)throw Error('瘟疫橙节点无效');return;}
  if(isEvoId(id)){if(ultimate?.claimed!==id||evolution?.ranks[id]!==1)throw Error('进化橙节点无效');return;}
  if(isZswId(id)){if(ultimate?.claimed!==id||swarm?.ranks[id]!==1)throw Error('虫群增殖橙节点无效');return;}
  const state=isBioId(id)?bio:isDoomsdayId(id)?doomsday:support?.armed;
  if(b.orangeAt!==undefined){
   if(ultimate?.claimed!==id||(isBioId(id)?!bio?.ranks[id]:isDoomsdayId(id)?doomsday&&!doomsday.ranks[id]:support&&!support.armed?.ranks[id]))throw Error('橙色节点领取无效');
  }else if(isBioId(id)||(b.counts[b.main]??0)<ARMED_RULES.nodeEvery*ARMED_RULES.orangeClaims||((isDoomsdayId(id)?doomsday:support)&&!state?.purchases.some(r=>r.cardId===id)))throw Error('构筑橙卡购买回执无效');
 }
}
