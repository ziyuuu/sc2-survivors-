import {evolutionCue} from '../combat/evolution-presentation';
import {permanentPanel} from '../combat/evolution-profile';
import {EVOLUTION_BY_ID,type EvolutionId,type EvoShort} from '../../data/zerg-evolution';
import {FAMILIES_BY_RACE,isEvolvedFamily,type FamilyId} from '../../data/races';
import type {HeroId} from '../../data/heroes';
import type {World} from '../world';
import type {Entity} from '../types';
import {swarmUnlocked} from '../combat/zerg-swarm-state';
import {evolutionState,rank,value,evEvent,evoBody} from '../combat/evolution-state';
import {hasOrangeRank,isOrangeShort} from '../combat/orange-maturation';
import {geneTotals,mergeGenes,incrementProfile,sealBirth,deposit,type GeneProfile,type GeneAttribute} from '../combat/evolution-genes';
import {eligible,receiveGenes,snapshotGenes,updateTemplate} from '../combat/evolution-members';
import {addBuildProgress,ordinaryBuildCardAllowed} from './build-progress';
import {retireFamily} from '../expedition-production';
import {rankStats} from '../../data/ranks';
import {SC2_UNITS} from '../../data/sc2-units';
import {PLAYER_COMBAT_FACTOR} from '../../data/player-unit-adaptations';
import {isZergSixFamily} from '../../data/zerg-six';

export const needsDonor=(id:EvolutionId)=>['EVO-B02','EVO-P04','EVO-N04'].includes(id);
export function donorChoices(w:World,id:EvolutionId){
 const e=w.expedition,s=e.evolution;
 if(id==='EVO-P04')return FAMILIES_BY_RACE.zerg.filter(f=>!s?.banned.includes(f)&&!e.familySlots.includes(f)&&!swarmUnlocked(w,f)).map(family=>({family,body:undefined as number|undefined}));
 if(!needsDonor(id)||e.familySlots.length<=1)return [];
 return e.familySlots.filter(f=>!isEvolvedFamily(f)&&!s?.banned.includes(f)&&!w.familyBodies(f).some(u=>u.heldBy)).flatMap(family=>w.familyBodies(family).map(u=>({family,body:u.id as number|undefined})));
}
export function evolutionReady(w:World,id:EvolutionId){
 if(w.expedition.race!=='zerg'||w.campaignRecipe?.lesson)return false;
 if(id==='EVO-O02')return w.heroes.size>0;
 return !needsDonor(id)||donorChoices(w,id).length>0;
}
export function evolutionLegal(w:World,id:EvolutionId){
 return evolutionReady(w,id)&&ordinaryBuildCardAllowed(w.expedition,id)&&(w.expedition.evolution?.ranks[id]??0)<EVOLUTION_BY_ID[id].maxRank;
}
export function selectEvolutionDonor(w:World,id:EvolutionId,family:FamilyId,body?:number){
 if(!donorChoices(w,id).some(v=>v.family===family&&v.body===body))return false;
 const s=w.expedition.evolution??=evolutionState();s.selection={family,body,revision:w.expedition.shopRevision};return true;
}
export function safeDonors(w:World,family:FamilyId){
 const reps=w.familyUnits(family).filter(u=>!u.eliteId&&!u.heldBy&&!w.pendingElites.some(id=>id.startsWith(family+'.'))&&!w.expedition.ledger.some(j=>j.passengers.some(p=>p.status==='waiting'&&p.targetEntityId===u.id)));
 return reps.filter(u=>!u.pairId||w.familyBodies(family).filter(b=>b.pairId===u.pairId&&!b.eliteId).length===2).sort((a,b)=>a.rank-b.rank||(a.evolution?.totals.attack??0)-(b.evolution?.totals.attack??0)||a.id-b.id);
}
function transferDonor(w:World,donor:Entity,genes:GeneProfile,survivors:Entity[],resonance:GeneProfile){
 const s=w.expedition.evolution!,ratio=Math.max(.3,value(s,'G02',.3,.45,.6))+value(s,'N02',.1,.15,.2);
 const n=permanentPanel(w,donor),t=geneTotals(genes),keys=['attack','health','armor'] as const;
 const score=(k:typeof keys[number])=>(t[k]-n[k])/Math.max(1,n[k]+(k==='armor'?5:0));
 const attribute=keys.reduce((a,b)=>score(b)>score(a)+1e-9?b:a);
 let added=0;for(const u of survivors){
  const old=rank(s,'N05')?snapshotGenes(w,u,true):undefined;
  added+=receiveGenes(w,u,genes,ratio,1,{attribute,factor:value(s,'G06',.05,.10,.15)}).attack;
  if(old)mergeGenes(resonance,incrementProfile(snapshotGenes(w,u,true),old),1);
 }
 return added;
}
function echoFusion(w:World,family:FamilyId,genes:GeneProfile){
 const s=w.expedition.evolution!;if(!Object.keys(genes).length||!rank(s,'N05')||s.active<s.resonanceReady)return;
 let lowest=Infinity,receivers:Entity[]=[];
 for(const f of w.expedition.familySlots){
  if(f===family||f==='evolution_queen')continue;const bodies=w.familyBodies(f);if(!bodies.length)continue;
  const strength=bodies.reduce((sum,u)=>{const g=evoBody(u).totals,n=permanentPanel(w,u);return sum+(1+g.attack/Math.max(1,n.attack))*(1+g.health/Math.max(1,n.health))*(1+g.armor/(5+n.armor));},0)/bodies.length;
  if(strength<lowest){lowest=strength;receivers=bodies;}
 }
 if(!receivers.length)return;let gain=0;for(const u of receivers){gain+=receiveGenes(w,u,genes,value(s,'N05',.2,.3,.4)).attack;w.refreshStats(u);updateTemplate(w,u);}
 if(gain>0){const origin=w.familyBodies(family)[0];if(origin)evolutionCue(w,'resonance',origin,receivers[0],rank(s,'N05'));}
 s.resonanceReady=s.active+value(s,'N05',12,10,8);evEvent(s,w.time,'共鸣净增攻击',gain);
}
export function fuseFamily(w:World,family:FamilyId,restructure=false){
 const s=w.expedition.evolution!,free=w.familySeatCount(family)-3;if(free<=0)return false;
 const donors=safeDonors(w,family).slice(0,restructure?free:1);if(!donors.length)return false;
 const shots=donors.map(d=>{
  const bodies=d.pairId?w.familyBodies(family).filter(b=>b.pairId===d.pairId):[d];
  let representative=d,score=-1;for(const b of bodies){const t=geneTotals(snapshotGenes(w,b,true)),v=t.attack*t.health*(t.armor+5);if(v>score){representative=b;score=v;}}
  const genes=snapshotGenes(w,representative,true);
  if(!representative.alienLine&&!representative.heroId&&!representative.eliteId)sealBirth(genes,representative.pairId??'body:'+representative.id,'fusion:'+family,s.issued);
  return {bodies,genes,donor:representative};
 });
 const removed=new Set(shots.flatMap(x=>x.bodies.map(u=>u.id)));
 const survivors=w.familyBodies(family).filter(u=>!removed.has(u.id));
 if(!survivors.length)return false;
 const resonance:GeneProfile={};let amount=0;
 for(const {genes,donor,bodies} of shots){
  amount+=transferDonor(w,donor,genes,survivors,resonance);
  evolutionCue(w,'fusion',donor,survivors[0],rank(s,'N02')||rank(s,'G02'));
  for(const b of bodies){w.entities.delete(b.id);w.statuses.removeTarget(b.id);}
  if(donor.pairId){w.expedition.zerglingPairs=w.expedition.zerglingPairs.filter(p=>p.id!==donor.pairId);delete w.zergElites.frenzy[donor.pairId];}
 }
 for(const u of survivors){w.refreshStats(u);updateTemplate(w,u);}
 echoFusion(w,family,resonance);
 evEvent(s,w.time,'融合席位',shots.length);evEvent(s,w.time,'融合净增攻击',amount);return true;
}
export function applyEvolution(w:World,id:EvolutionId,offerId?:string,hero?:HeroId){
 if(!evolutionReady(w,id))return false;
 const s=w.expedition.evolution??=evolutionState(),card=EVOLUTION_BY_ID[id],old=rank(s,card.short),level=old+1;
 if(level>card.maxRank||offerId&&(!evolutionLegal(w,id)||s.purchases.some(p=>p.offerId===offerId)))return false;
 if(id==='EVO-O02'){hero??=w.heroes.size===1?[...w.heroes.keys()][0]:undefined;if(!hero||!w.heroes.has(hero))return false;}
 if(needsDonor(id)){
  const sel=s.selection;if(!sel||sel.revision!==w.expedition.shopRevision||!donorChoices(w,id).some(c=>c.family===sel.family&&c.body===sel.body))return false;
  const family=sel.family,src=card.short as 'B02'|'N04'|'P04';let genes:GeneProfile;
  if(src==='P04'){
   const ref=w.allies().find(u=>!u.heroId&&!u.temporary);if(!ref)return false;
   const template={...ref,unitType:family,activeWeapon:undefined,nativeMode:undefined,eliteId:undefined,tacticalTier:undefined,rank:level+2};
   genes={};const panel=permanentPanel(w,template);for(const key of ['attack','health','armor','regen'] as const)deposit(genes,'unborn:'+family,key,panel[key]);
  }else{
   const d=w.entities.get(sel.body!)!;w.refreshStats(d);genes=snapshotGenes(w,d,true);retireFamily(w,family,undefined,true);if(src==='N04')s.sealed++;
  }
  w.expedition.tech['evolution.banned.'+family]=1;s.banned.push(family);s.digestion.push({family,source:src,genes,elapsed:0,duration:({B02:[90,75,60],P04:[75,60,45],N04:[60,50,40]})[src][level-1]});delete s.selection;
 }
 if(!Object.keys(s.ranks).length)s.rng=(s.rng^(w.runConfig?.seed??w.contentSeed))>>>0;
 if(isOrangeShort(card.short)&&hasOrangeRank(s.ranks,'EVO-'))(s.orangeStarts??={})[card.short]=s.orangeClock;
 s.ranks[id]=level;
 if(id==='EVO-O01'||id==='EVO-O03'){const family=id==='EVO-O01'?'evolution_queen':'evolution_xenomorph';w.expedition.tech['unlock.'+family]=1;
  const home=w.expedition.building?.groups.find(g=>g.kind==='hatchery');if(home&&home.outputs.length<2){if(!home.outputs.includes(family))home.outputs.push(family);home.enabled=true;(home.enabledFamilies??={})[family]=true;}}
 if(id==='EVO-N08'&&!old)for(const u of w.allies())if(eligible(w,u))evoBody(u).catchUpStart=evoBody(u).clock;
 if(id==='EVO-N01'){for(const d of s.digestion)if(d.source!=='N04'&&d.elapsed>0)mergeGenes(s.global,d.genes,d.elapsed/d.duration,value(s,'N01',1.2,1.4,1.6));for(const u of w.allies())if(eligible(w,u))receiveGenes(w,u,s.global,1);}
 if(id==='EVO-N02'&&!old)for(const family of w.expedition.familySlots)fuseFamily(w,family,true);
 if(id==='EVO-O02'){
  s.hero=hero;for(const [k,rec] of w.heroes)if(k!==hero){if(rec.entityId!=null){w.entities.delete(rec.entityId);w.statuses.removeTarget(rec.entityId);}w.heroes.delete(k);}
 }
 for(const u of w.allies())if(eligible(w,u)){w.refreshStats(u);updateTemplate(w,u);}
 if(offerId){s.purchases.push({offerId,id,rank:level});addBuildProgress(w.expedition,'zerg-evolution',card.purchase==='white-rank'&&old?0:1);}
 return true;
}

export function consumeFeed(w:World,f:FamilyId,order:number,larva?:Entity){
 const s=w.expedition.evolution;if(!s||!rank(s,'N02')||s.banned.includes(f)||s.feedOff[f]||w.familySeatCount(f)<3||w.pendingElites.some(id=>id.startsWith(f+'.')))return false;
 const journal=s.lastFeed??={},stream=(larva?'larva:':'order:')+f;
 if(order<=(journal[stream]??-1))return false;
 const candidates=w.familyBodies(f);if(!candidates.length)return false;
 const source={...candidates[0],id:-order,rank:1,eliteId:undefined,pairId:undefined,modelKey:undefined,evolution:undefined,alienLine:larva?larva.alienLine:undefined};
 w.refreshStats(source,true);const genes=snapshotGenes(w,source,true);if(!larva)sealBirth(genes,'body:'+source.id,'feed:'+f,s.issued);
 const resonance:GeneProfile={};const gain=transferDonor(w,source,genes,candidates,resonance);
 for(const u of candidates){w.refreshStats(u);updateTemplate(w,u);}
 echoFusion(w,f,resonance);
 evolutionCue(w,'fusion',larva??candidates[0],candidates[0],rank(s,'N02'));
 journal[stream]=order;s.feedTime[f]=0;evEvent(s,w.time,'生产供体消耗',1);evEvent(s,w.time,'供体净增攻击',gain);return true;
}
