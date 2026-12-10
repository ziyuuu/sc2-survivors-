import {withOrangeGrowth} from './orange-combat-growth';
import {ARC_BY_ID,isArcId} from '../../data/protoss-archaeology';
import {UNITY_BY_ID,isUnityId} from '../../data/protoss-unity';
import {PSIONIC_BY_ID,isPsionicId} from '../../data/protoss-psionic';
import {PLAGUE_BY_ID,isPlagueId} from '../../data/zerg-plague';
import {EVOLUTION_BY_ID,isEvoId} from '../../data/zerg-evolution';
import {ZERG_SWARM_BY_ID,isZswId} from '../../data/zerg-swarm';
import {swarmCardCopy} from '../../data/zerg-swarm-copy';
import {BIO_BY_ID,isBioId} from '../../data/terran-bio';
import {bioCardView} from './bio-cards';
import {ARMED_CARD_BY_ID,ARMED_NODE_LINKS,armedDetail,type ArmedCard} from '../../data/terran-armed-support';
import {DOOMSDAY_CARD_BY_ID,isDoomsdayId,type DoomsdayCard} from '../../data/terran-doomsday';
import {HEROES} from '../../data/heroes';
import {DOOMSDAY_DRIVERS} from '../../simulation/combat/doomsday-orange';
import {DOOMSDAY_BRIEF,DOOMSDAY_DETAIL} from '../../data/terran-doomsday-copy';
import {armedRank} from '../../simulation/progression/build-progress';
import {pendingBuildChoice} from '../../simulation/combat/armed-support';
import type {World} from '../../simulation/world';
import type {CardView} from './reference-card';
import {esc} from './reference-primitives';
export function armedWorldDetail(w:World,c:ArmedCard){const linked=(ARMED_NODE_LINKS[c.id]??[]).map(id=>ARMED_CARD_BY_ID[id as keyof typeof ARMED_CARD_BY_ID]).filter(node=>armedRank(w.expedition.support,node.id)>0);return [armedDetail(c),...linked.map(node=>`${node.name}：${node.detail[0]}`)].join('\n');}
export function doomsdayWorldDetail(w:World,c:DoomsdayCard){
 const detail=DOOMSDAY_DETAIL[c.id];if(c.id!=='M-O01')return detail;
 const drivers=DOOMSDAY_DRIVERS.filter(id=>w.heroes.has(id)).map(id=>HEROES[id].name);
 return detail+'\n本局驾驶员：'+(drivers.join('、')||'尚未取得合格英雄')+'。';
}

export function armedNodeViews(w:World,m=pendingBuildChoice(w)):CardView[]{if(!m)return [];return m.offers.map((id):CardView=>{
 if(isArcId(id)){
  const c=ARC_BY_ID[id],rank=(w.expedition.archaeology?.ranks[id]??0)+1,copy=c;
  return {id:m.id+':'+id,archaeologyId:id,race:'protoss',rarity:c.quality,name:c.name,kicker:'辉煌神灵',flavour:'',stat:copy.brief,detail:copy.detail,rank:c.purchase==='node'?rank:undefined,art:'support',icon:'tech.attack',minerals:0,gas:0,free:true,action:'armed-node',attrs:`data-milestone="${esc(m.id)}" data-node="${id}" data-revision="${w.expedition.shopRevision}"`,detailAction:'ui-info',detailAttrs:`data-title="${esc(c.name)}" data-copy="${esc(copy.detail)}"`};
 }
 if(isUnityId(id)){
  const c=UNITY_BY_ID[id],rank=(w.expedition.unity?.ranks[id]??0)+1,copy=c;
  return {id:m.id+':'+id,unityId:id,race:'protoss',rarity:c.quality,name:c.name,kicker:'意念合一',flavour:'',stat:copy.brief,detail:copy.detail,rank:c.purchase==='node'?rank:undefined,art:'support',icon:'tech.attack',minerals:0,gas:0,free:true,action:'armed-node',attrs:`data-milestone="${esc(m.id)}" data-node="${id}" data-revision="${w.expedition.shopRevision}"`,detailAction:'ui-info',detailAttrs:`data-title="${esc(c.name)}" data-copy="${esc(copy.detail)}"`};
 }
 if(isPsionicId(id)){
  const c=PSIONIC_BY_ID[id],rank=(w.expedition.psionic?.ranks[id]??0)+1,copy=c;
  return {id:m.id+':'+id,psionicId:id,race:'protoss',rarity:c.quality,name:c.name,kicker:'灵能掌控',flavour:'',stat:copy.brief,detail:copy.detail,rank:c.purchase==='node'?rank:undefined,art:'support',icon:'tech.attack',minerals:0,gas:0,free:true,action:'armed-node',attrs:`data-milestone="${esc(m.id)}" data-node="${id}" data-revision="${w.expedition.shopRevision}"`,detailAction:'ui-info',detailAttrs:`data-title="${esc(c.name)}" data-copy="${esc(copy.detail)}"`};
 }
 if(isPlagueId(id)){
  const c=PLAGUE_BY_ID[id],rank=(w.expedition.plague?.ranks[id]??0)+1,copy=c;
  return {id:m.id+':'+id,plagueId:id,race:'zerg',rarity:c.quality,name:c.name,kicker:'瘟疫侵蚀',flavour:'',stat:copy.brief,detail:copy.detail,rank:c.purchase==='node'?rank:undefined,art:'support',icon:'tech.attack',minerals:0,gas:0,free:true,action:'armed-node',attrs:`data-milestone="${esc(m.id)}" data-node="${id}" data-revision="${w.expedition.shopRevision}"`,detailAction:'ui-info',detailAttrs:`data-title="${esc(c.name)}" data-copy="${esc(copy.detail)}"`};
 }
 if(isEvoId(id)){
  const c=EVOLUTION_BY_ID[id],rank=(w.expedition.evolution?.ranks[id]??0)+1,copy=c;
  return {id:m.id+':'+id,evolutionId:id,race:'zerg',rarity:c.quality,name:c.name,kicker:'基因进化',flavour:'',stat:copy.brief,detail:copy.detail,rank:c.purchase==='node'?rank:undefined,art:'support',icon:'tech.attack',minerals:0,gas:0,free:true,locked:id==='EVO-O02'&&!w.heroes.size,action:'armed-node',attrs:`data-milestone="${esc(m.id)}" data-node="${id}" data-revision="${w.expedition.shopRevision}"`,detailAction:'ui-info',detailAttrs:`data-title="${esc(c.name)}" data-copy="${esc(copy.detail)}"`};
 }
 if(isZswId(id)){
  const c=ZERG_SWARM_BY_ID[id],rank=(w.expedition.zergSwarm?.ranks[id]??0)+1,copy=swarmCardCopy(c.short);
  return {id:m.id+':'+id,zergSwarmId:id,race:'zerg',rarity:c.quality,name:c.name,kicker:'虫群增殖',flavour:'',stat:copy.brief,detail:copy.detail,rank:c.purchase==='node'?rank:undefined,art:'support',icon:'tech.attack',minerals:0,gas:0,free:true,action:'armed-node',attrs:`data-milestone="${esc(m.id)}" data-node="${id}" data-revision="${w.expedition.shopRevision}"`,detailAction:'ui-info',detailAttrs:`data-title="${esc(c.name)}" data-copy="${esc(copy.detail)}"`};
 }
 if(isBioId(id)){
  const view=bioCardView(BIO_BY_ID[id]);
  return {...view,id:m.id+':'+id,action:'armed-node',label:'领取',attrs:`data-milestone="${esc(m.id)}" data-node="${id}" data-revision="${w.expedition.shopRevision}"`};
 }
 const mechanical=isDoomsdayId(id),c=mechanical?DOOMSDAY_CARD_BY_ID[id]:ARMED_CARD_BY_ID[id];
 const brief=mechanical?DOOMSDAY_BRIEF[id]:ARMED_CARD_BY_ID[id].brief;
 const detail=mechanical?doomsdayWorldDetail(w,DOOMSDAY_CARD_BY_ID[id])+(m.at===3?'\n已进入末日兵器分支：每个机械家族的新机体上限减一（最低一台），新造与重装耗时增加25%，现役和已付订单保留。':''):armedDetail(ARMED_CARD_BY_ID[id]);
 return {id:m.id+':'+id,...(mechanical?{doomsdayId:id}:{armedId:id}),race:'terran',rarity:c.quality,name:c.name,kicker:(mechanical?'末日兵器':'武装支援')+(c.purchase==='orange'?' · 橙色节点':' · 紫色节点'),flavour:'',stat:brief,detail,art:'support',icon:'tech.attack',minerals:0,gas:0,free:true,label:'领取',action:'armed-node',attrs:`data-milestone="${esc(m.id)}" data-node="${id}" data-revision="${w.expedition.shopRevision}"`,detailAction:'ui-info',detailAttrs:`data-title="${esc(c.name)}" data-copy="${esc(detail)}"`};
 }).map(withOrangeGrowth);}
