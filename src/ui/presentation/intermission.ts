import {ARC_BY_ID} from '../../data/protoss-archaeology';
import {UNITY_BY_ID} from '../../data/protoss-unity';
import {PSIONIC_BY_ID} from '../../data/protoss-psionic';
import {PLAGUE_BY_ID,PLAGUE_CARDS} from '../../data/zerg-plague';
import {EVOLUTION_BY_ID,EVOLUTION_CARDS} from '../../data/zerg-evolution';
import {BIO_BY_ID,BIO_CARDS} from '../../data/terran-bio';
import {ZERG_SWARM_BY_ID,ZERG_SWARM_CARDS} from '../../data/zerg-swarm';
import {swarmCardCopy} from '../../data/zerg-swarm-copy';
import {buildCard,buildCardBranch} from '../../simulation/progression/build-progress';
import {bioCardView} from './bio-cards';
import {renderHatcheryEvolution} from './hatchery-evolution';
import {DOOMSDAY_CARDS,DOOMSDAY_CARD_BY_ID} from '../../data/terran-doomsday';
import {DOOMSDAY_BRIEF,DOOMSDAY_DETAIL} from '../../data/terran-doomsday-copy';
import {armedNodeViews,armedWorldDetail,doomsdayWorldDetail} from './armed-cards';
import {pendingBuildChoice} from '../../simulation/combat/armed-support';
import {buildingViewState} from '../../simulation/building/expedition';
import {evolutionTargets,project,type PlacementDraft} from '../../simulation/building/rules';
import {renderBuildingPrerequisite} from './building-panel';
import {progressStrip,type BaseTab} from './base-panels';
import {heroAbilityCopy} from './ability-copy';
import {eliteSummary} from './elite-copy';
import type {World} from '../../simulation/world';
import type {Reward} from '../../simulation/types';
import {EXPEDITION_CARD_DEFINITIONS,type ExpeditionReward,type ExpeditionCardEffect} from '../../simulation/progression/expedition-drafts';
import {TEAM_CARD_VALUES} from '../../simulation/progression/team-cards';
import {supplyPrice} from '../../simulation/progression/supply-cards';
import {HEROES,type HeroId} from '../../data/heroes';
import {ELITES,type EliteId} from '../../data/elites';
import {SC2_UNITS} from '../../data/sc2-units';
import {FAMILIES_BY_RACE,RACES,RACE_NAMES,type Race,type FamilyId} from '../../data/races';
import {PRODUCTION_LINES,DEVELOPMENT} from '../../data/expedition-buildings';
import {UNIQUE_SUPPORT} from '../../data/unique-support';
import {STRATEGIC_BASE_DAMAGE} from '../../data/shop-support';
import {funShopCatalogue,funShopSummary,funShopDescription} from '../../simulation/fun-shop/state';
import {RARITIES,type Rarity} from '../../data/rewards';
import {renderProductionWindow} from '../hud/expedition-panel';
import {rewardOwnership,rankLabel} from '../unit-identity';
import {paintedArt} from './painted-art';
import {button,image,glyph,money,esc,modal} from './reference-primitives';
import {withOrangeGrowth} from './orange-combat-growth';
import {referenceCard,referenceCardArt,referenceCardDetail,type CardView} from './reference-card';
import {gameText,NATIVE_ABILITIES} from './game-copy';
import {MenuHistory} from './navigation';
import {CARD_PRESENTATION} from './card-presentation.generated';
import {draftContext,offerEligible} from '../../simulation/expedition-economy';
import {equipmentPurchasePrice} from '../../simulation/starship/economy';
import {decorateShopCard,familyCardEffect,familyCardDetail} from './shop-card-copy';
export type IntermissionRoute={page:'root'|'menu'|'direction'|'production'|'rest'|'contracts'|'catalog'|'backpack'|'evolution'}|{page:'offer';id:string}|{page:'elite';id:string;variant:EliteId;contract?:boolean}|{page:'contract';id:string}|{page:'catalog-detail';id:string};
export type CatalogueGroup='all'|'ordinary'|'elite'|'hero'|'development'|'support'|'funShop'|'training'|'team'|'supply'|'economy'|'efficiency';
export class IntermissionNavigation extends MenuHistory<IntermissionRoute>{
 evolutionFacility=0;private context='';filter:CatalogueGroup='ordinary';race:Race|'all'='all';quality:Rarity|'all'='all';query='';page=0;variant:EliteId|null=null;productionTab:BaseTab='facilities';
 constructor(){super({page:'root'});}
 override push(route:IntermissionRoute,focus='',scroll=0){if(route.page==='catalog'||route.page==='catalog-detail'||route.page==='menu')return;if(this.current.page==='backpack'&&route.page!=='backpack')this.back();super.push(route,focus,scroll);}
 sync(w:World){const key=[w.runId,w.phase,w.rewardRound,w.expedition.draftWindow].join(':');if(key!==this.context){this.context=key;this.evolutionFacility=0;this.variant=null;this.page=0;this.reset();}}
}
const cost=(m:number,g:number)=>`${m} 矿${g?' / '+g+' 气':''}`;
const waivedBranchPurchase='免单购买';
const effect=(r:Reward)=>(r as ExpeditionReward).expeditionEffect;
const family=(r:Reward)=>{const e=effect(r);return e&&'family' in e?e.family:undefined;};
const qualityList:Rarity[]=['white','green','blue','purple','orange'];
const groupNames:Record<CatalogueGroup,string>={all:'全部',ordinary:'作战单位',elite:'精锐特色',hero:'英雄',development:'基地建设',support:'种族战术',funShop:'趣味商品',training:'晋升',team:'全军强化',supply:'援军',economy:'补给',efficiency:'战地后勤'};
const trim=(s:string)=>gameText(s);
const SUPPORT_COPY:Record<string,{names:readonly string[];rarity:Rarity;copy:string}>={
 mines:{names:['蜘蛛雷','爆裂虫卵','灵能地雷'],rarity:'green',copy:'每关布置 6 / 9 / 12 枚地雷，最多三层；伤害 120，爆炸半径 2，触发距离 1.2。人族蜘蛛雷会钻出地面并追击目标。'},
 bombardment:{names:['炮火轰炸','酸液轰炸','轨道轰击'],rarity:'blue',copy:'首次购入3秒后就绪，此后每 20 / 15 / 10 秒轰炸可见敌军，最多三层；预警 0.75 秒，基础伤害 180，半径 2.5。'},
 mutation:{names:['燃烧弹','腐蚀弹','灼能弹'],rarity:'purple',copy:'本族主力的普通攻击追加 3 秒持续伤害：本次伤害的 30% / 45% / 60%。同一来源与目标最多保留三次灼烧。'},
 strategic:{names:['核弹','生体巨爆','净化打击'],rarity:'orange',copy:`获得一枚战略打击弹药。指定落点，3 秒后造成 ${STRATEGIC_BASE_DAMAGE} 基础伤害，半径 8；伤害随全局舰装成长。`}
};
export function offerPrice(w:World,r:Reward){const receipt=(r as ExpeditionReward).purchaseReceipt;return r.sold?(receipt?.freeSource?'已获得 · 天赋免单':'已获得'):w.rewardRound==='random'&&w.expedition.freePurchasesRemaining>0?'天赋免单':cost(r.minerals,r.gas);}
/** Actual training targets, including each paired body, are painted without changing unit scale. */
export function offerView(w:World,r:Reward):CardView{
 const e=effect(r),f=family(r),base:CardView={id:r.offerId,race:w.expedition.race,rarity:r.rarity,name:gameText(r.name),kicker:'战备补给',flavour:'前线待命，补给就绪。',stat:trim(r.description),detail:gameText(r.description)+' '+gameText(rewardOwnership(w,r)),art:'technology',icon:r.icon,minerals:r.minerals,gas:r.gas,baseMinerals:r.baseMinerals,baseGas:r.baseGas,discount:r.discount,sold:r.sold,free:w.rewardRound==='random'&&w.expedition.freePurchasesRemaining>0&&!r.sold,short:!r.sold&&!(w.rewardRound==='random'&&w.expedition.freePurchasesRemaining>0)&&(w.wallet.minerals<r.minerals||w.wallet.gas<r.gas),locked:!r.sold&&!offerEligible(w,r),action:'reward',detailAction:'ui-offer',label:r.sold?'已获得':'购买',attrs:`data-id="${esc(r.offerId)}"`};
 if(e&&'cardId' in e){
  const card=buildCard(e.cardId);
  if(card&&card.purchase!=='node'&&card.purchase!=='orange')base.ordinaryBranch=buildCardBranch(e.cardId);
 }
 if(base.ordinaryBranch&&w.phase==='reward'&&w.rewardRound==='random'&&w.rewards.includes(r)){
  const quote=r as ExpeditionReward;
  const {minerals,gas}=r.sold?quote.purchaseReceipt??r:w.expedition.freePurchasesRemaining>0?{minerals:0,gas:0}:equipmentPurchasePrice(w,r);
  Object.assign(base,{minerals,gas,free:false,short:!r.sold&&(w.wallet.minerals<minerals||w.wallet.gas<gas)});
  if(!r.sold&&minerals===0&&gas===0)base.label=waivedBranchPurchase;
 }
 if(e?.kind==='zergSwarm'){const c=ZERG_SWARM_BY_ID[e.cardId],copy=swarmCardCopy(c.short);Object.assign(base,{zergSwarmId:c.id,name:c.name,kicker:'虫群增殖',flavour:'',stat:copy.brief,detail:copy.detail,art:'support',rank:e.expectedRank+1});}
 if(e?.kind==='psionic'){const c=PSIONIC_BY_ID[e.cardId];Object.assign(base,{psionicId:c.id,ordinaryBranch:c.branch,name:c.name,kicker:'灵能掌控',stat:c.brief,detail:c.detail,art:'support',rank:e.expectedRank+1});}
 if(e?.kind==='archaeology'){const c=ARC_BY_ID[e.cardId];Object.assign(base,{archaeologyId:c.id,ordinaryBranch:c.branch,name:c.name,kicker:'辉煌神灵',stat:c.brief,detail:c.detail,art:'support',rank:e.expectedRank+1});}
 if(e?.kind==='unity'){const c=UNITY_BY_ID[e.cardId];Object.assign(base,{unityId:c.id,ordinaryBranch:c.branch,name:c.name,kicker:'意念合一',stat:c.brief,detail:c.detail,art:'support',rank:e.expectedRank+1});}
 if(e?.kind==='plague'){const c=PLAGUE_BY_ID[e.cardId],copy=c;Object.assign(base,{plagueId:c.id,name:c.name,kicker:'瘟疫侵蚀',flavour:'',stat:copy.brief,detail:copy.detail,art:'support',rank:e.expectedRank+1});}
 if(e?.kind==='evolution'){const c=EVOLUTION_BY_ID[e.cardId],copy=c;Object.assign(base,{evolutionId:c.id,name:c.name,kicker:'基因进化',flavour:'',stat:copy.brief,detail:copy.detail,art:'support',rank:e.expectedRank+1});}
 if(e?.kind==='armedSupport'){const c=ARMED_CARD_BY_ID[e.cardId];Object.assign(base,{armedId:c.id,name:c.name,kicker:'武装支援'+(c.quality==='purple'?' · 普通紫卡':''),flavour:'',stat:c.brief,detail:armedWorldDetail(w,c),art:'support',rank:c.purchase==='rank'||c.purchase==='white-rank'?e.expectedRank+1:undefined});}
 if(e?.kind==='bio'){const c=BIO_BY_ID[e.cardId];Object.assign(base,{bioId:c.id,name:c.name,kicker:'生化协同'+(c.quality==='purple'?' · 普通紫卡':''),stat:c.brief,detail:c.detail,art:'support',rank:c.maxRank>1?e.expectedRank+1:undefined});}
 if(e?.kind==='doomsday'){const c=DOOMSDAY_CARD_BY_ID[e.cardId];Object.assign(base,{doomsdayId:c.id,name:c.name,kicker:'末日兵器'+(c.quality==='purple'?' · 普通紫卡':''),flavour:'',stat:DOOMSDAY_BRIEF[c.id],detail:doomsdayWorldDetail(w,c),art:'support',rank:c.maxRank>1?e.expectedRank+1:undefined});}
 else if(e?.kind==='hero'){const h=HEROES[e.heroId as HeroId],owned=w.heroes.get(e.heroId as HeroId);Object.assign(base,{identity:e.heroId,art:'hero',kicker:'英雄 · '+RACE_NAMES[w.expedition.race],flavour:'听候召唤，奔赴前线。',rank:Math.min(5,(owned?.rank??0)+1),action:'ui-offer',label:'查看英雄',stat:h.skill,detail:`${h.skill}：${heroAbilityCopy(e.heroId as HeroId).active} ${heroAbilityCopy(e.heroId as HeroId).passive} ${gameText(r.description)}`});}
 else if(e?.kind==='training'){const identities=e.targets.flatMap(t=>Array(t.family==='zergling'?2:1).fill(t.family));Object.assign(base,{identity:identities[0],bodyIdentities:identities,bodies:identities.length,art:'training',kicker:'士兵晋升',flavour:'历经战火，晋升精锐。',rank:e.rank,stat:e.targets.map(t=>SC2_UNITS[t.family].zh+' '+rankLabel(t.rank)+' → '+rankLabel(e.rank)).join(' · '),detail:'晋升 '+e.targets.map(t=>SC2_UNITS[t.family].zh+' '+rankLabel(t.rank)+' → '+rankLabel(e.rank)).join('；')+'。'+gameText(r.description)});}
 else if(e?.kind==='elite'){const id=e.eliteId as EliteId,elite=ELITES[id];Object.assign(base,{identity:id,art:'elite',kicker:'精锐 · '+SC2_UNITS[e.family].zh,flavour:'专属战法，守住火线。',rank:e.targetRank??Math.min(5,(w.eliteOwned(id)?.rank??0)+1),stat:eliteSummary(id,elite?.description??r.description),detail:gameText(elite?.description??r.description)+' '+gameText(rewardOwnership(w,r)),bodies:e.family==='zergling'?2:1,action:'ui-offer',label:'挑选精锐'});}
 else if(e?.kind==='supply')Object.assign(base,{identity:e.family,art:'supply',kicker:e.mode==='pod'?'救援空投':'即刻增援',flavour:{terran:'补给抵达，火力就绪。',zerg:'巢穴已醒，虫群涌来。',protoss:'折跃就绪，听候召唤。'}[w.expedition.race],bodies:e.count*(e.family==='zergling'?2:1),count:e.count,paired:e.family==='zergling'});
 else if(f)Object.assign(base,{identity:f,bodies:f==='zergling'?2:1,art:e?.kind==='card'?({weapon:'firepower',vitality:'defense',armor:'defense',recovery:'recovery',energy:'energy',production:'production',cultivation:'training'})[e.effect]:'unit',kicker:SC2_UNITS[f].zh+' · 强化'});
 else if(e?.kind==='development'){const d=DEVELOPMENT.find(d=>d.id===e.definitionId);Object.assign(base,{identity:d?.unlock==='family'?d.families[0]:undefined,art:d?.kind==='facility'?'facility':d?.unlock==='family'?'unit':'technology',kicker:d?.kind==='facility'?'生产设施':d?.kind==='research'?'路线研究':'兵种科技',flavour:'基地整备，支援前线。',...(e.expectedLevel===0&&(d?.id==='factory'||d?.id==='starport')?{stat:base.stat+' · 解锁'+(d.id==='factory'?'恶火':'医疗运输机'),detail:base.detail+' 首次建成解锁'+(d.id==='factory'?'恶火':'医疗运输机')+'。'}:{}),rank:d?.kind==='research'?e.expectedLevel+1:undefined,bodies:d?.families[0]==='zergling'?2:1});}
 else if(e?.kind==='teamCard')Object.assign(base,{art:e.group==='firepower'?'firepower':'defense',kicker:'全军强化',flavour:'并肩作战，越战越强。'});
 else if(e?.kind==='resource')Object.assign(base,{art:'energy',kicker:'资源补给',flavour:'补给不断，战线不熄。'});
 else if(e?.kind==='support')Object.assign(base,{art:e.support.includes('.')?e.support.split('.')[1]:e.support,kicker:'种族战术',flavour:'备好战术，迎击敌军。'});
 else if(e?.kind==='specialTicket')Object.assign(base,{art:'technology',kicker:'特殊关 · 免费门票',flavour:'领取门票，下一关开始挑战。',stat:r.sold?'已领取 · 下一关入场':r.description.split(' 免费领取')[0],detail:r.description,label:r.sold?'已领取':'领取门票',free:!r.sold,short:false});
 else if(e?.kind==='funShop')Object.assign(base,{stat:funShopSummary(e.item,e.level,w.difficulty),art:e.item==='gland'?'hatch':e.item==='eye'?'technology':e.item==='nydus'?'supply':e.item==='pandora'?'energy':'technology',kicker:e.expected?'本局商品 · 升级补差':'本局商品',flavour:e.item==='pandora'?'力量与代价，同时开启。':'整备小队，改变战局。',label:r.sold?'已获得':e.item==='pandora'?'免费开启':e.expected?'升级':'购买',free:e.item==='pandora'?false:base.free,detail:gameText(funShopDescription(e.item,e.level,w.difficulty))+(e.expected?` 当前${e.expected}级 → ${e.level}级，本次补差 ${r.minerals}矿／${r.gas}气。`:'')});
 // Reuse individual approved flavour and engravings. Obsolete elite mechanics
 // are excluded: their current approved identity/description above governs.
 const meta=e?.kind==='elite'?null:CARD_PRESENTATION.find(c=>c.race===w.expedition.race&&(e?.kind==='development'?c.sourceId===e.definitionId:e?.kind==='hero'?c.heroId===e.heroId&&c.rank===base.rank:e?.kind==='training'?c.group==='training'&&c.rank===e.rank:e?.kind==='supply'?c.sourceId===`supply.${e.mode}.${e.family}.${e.count}`:e?.kind==='teamCard'?c.sourceId===`team.${e.group}.${e.rarity}`:e?.kind==='card'?c.subtype===e.effect&&c.family===e.family:e?.kind==='support'?c.sourceId===`support.${e.support.includes('.')?e.support:w.expedition.race+'.'+e.support}`:e?.kind==='resource'?c.group==='economy'&&c.sourceId===r.id:null));
 if(meta){base.flavour=gameText(meta.flavour);base.kicker=gameText(meta.kicker);base.art=meta.art;base.icon=meta.icon;}
 if(e?.kind==='development'){const d=project(e.definitionId);Object.assign(base,{kicker:d?.kind==='facility'?'基地建设':d?.kind==='evolution'?'孵化场进化':'线路科技',action:d?.kind==='evolution'?'ui-offer':'development-purchase',attrs:`data-id="${esc(r.offerId)}" data-window="${esc(w.draftWindowKey)}" data-revision="${w.expedition.shopRevision}"`,label:d?.kind==='evolution'?'进化':d?.kind==='facility'?'建造':d?.unlock==='family'?'解锁':'研究',...(d?.kind==='evolution'?{art:'facility',kicker:'孵化场进化',detail:'仅开放所选孵化场方向，保留已有方向；兵种资格全局共享，不赠送士兵。'}:{})});}
 if(e?.kind==='support'&&SUPPORT_COPY[e.support])base.detail=SUPPORT_COPY[e.support].copy;
 return decorateShopCard(w,r as ExpeditionReward,base);
}
export function offerArt(r:Reward,w?:World){if(w)return referenceCardArt(offerView(w,r));const e=effect(r),f=family(r);if(e?.kind==='training'){const ids=e.targets.flatMap(t=>Array(t.family==='zergling'?2:1).fill(t.family));return paintedArt(ids[0],r.name,ids.length,r.offerId,ids);}if(e?.kind==='hero')return paintedArt(e.heroId,r.name,1,r.offerId);if(f)return paintedArt(e?.kind==='elite'?e.eliteId:f,r.name,e?.kind==='supply'?e.count*(f==='zergling'?2:1):f==='zergling'?2:1,r.offerId);return `<span class="im-emblem">${image(r.icon,r.name)}</span>`;}
type CatalogItem={id:string;name:string;art?:string;icon?:string;copy:string};
/** Base identities remain a pure, stable read API. Catalogue variants are derived below. */
export function catalogue(w:World,filter:CatalogueGroup,race=w.expedition.race):CatalogItem[]{
 if(filter==='ordinary')return FAMILIES_BY_RACE[race].map(f=>({id:f,name:SC2_UNITS[f].zh,art:f,copy:`${SC2_UNITS[f].flying?'空中':'地面'}单位 · 生命 ${SC2_UNITS[f].maxHp} · 护甲 ${SC2_UNITS[f].armor} · 移速 ${SC2_UNITS[f].movementSpeed.toFixed(2)}。武器 ${SC2_UNITS[f].attackDamage} × ${SC2_UNITS[f].attacks}，周期 ${SC2_UNITS[f].attackPeriod.toFixed(2)} 秒，射程 ${SC2_UNITS[f].attackRange}。${NATIVE_ABILITIES[f]?.[1]??''}`}));
 if(filter==='elite')return Object.values(ELITES).filter(e=>FAMILIES_BY_RACE[race].includes(e.family as never)).map(e=>({id:e.id,name:e.name,art:e.id,copy:gameText(e.description)}));
 if(filter==='hero')return Object.entries(HEROES).filter(([,h])=>h.race===race).map(([id,h])=>({id,name:h.name,art:id,copy:`${h.skill}：${heroAbilityCopy(id as HeroId).active} ${heroAbilityCopy(id as HeroId).passive}`}));
 if(filter==='development')return DEVELOPMENT.filter(d=>d.race===race).map(d=>({id:d.id,name:d.name,art:d.unlock==='family'?d.families[0]:undefined,icon:d.kind==='facility'?'building.'+d.id:'tech.attack',copy:`${d.kind==='facility'?'生产设施':d.kind==='research'?'研究':'科技'} · ${d.line?PRODUCTION_LINES[d.line].name:'基础设施'} · 最高 ${d.maxLevel} 级。${d.kind==='facility'?'增加生产设施。':d.unlock==='family'?'解锁兵种的持续生产。':'同类设施与新造部队共享。'}${d.requires.length?'前置：'+d.requires.map(id=>DEVELOPMENT.find(x=>x.id===id)?.name??'相关科技').join(' / ')+'。':''}`}));
 if(filter==='support')return race==='terran'?ARMED_CARDS.map(c=>({id:'armed.'+c.id,name:c.name,icon:'tech.attack',copy:armedDetail(c)})):Object.entries(UNIQUE_SUPPORT).filter(([,s])=>s.race===race).map(([id,s])=>({id,name:s.name,icon:'tech.boost',copy:s.description}));
 return Object.entries(EXPEDITION_CARD_DEFINITIONS).map(([id,d])=>({id,name:d.name,icon:'tech.attack',copy:`白 / 绿 / 蓝 / 紫 / 橙：${d.values.join(' / ')}。累计上限 ${d.cap}。`}));
}
type CatalogueCard=CardView&{group:CatalogueGroup};
let catalogueDefinitionCache:readonly CatalogueCard[]|null=null;
function cardEffectCopy(e:ExpeditionCardEffect,v:number){return familyCardEffect(e,v);}
export function catalogueCards(w:World):readonly CatalogueCard[]{if(catalogueDefinitionCache)return catalogueDefinitionCache;const result:CatalogueCard[]=[],context=draftContext(w);
 for(const race of RACES)for(const c of funShopCatalogue())result.push({id:race+':'+c.id,race,group:'funShop',rarity:c.rarity,name:c.name,kicker:'趣味商品 · 本局生效',flavour:c.item==='pandora'?'力量与代价，同时开启。':'整备小队，改变战局。',stat:funShopSummary(c.item,c.level),detail:c.description+' 特殊关中暂停，返回后恢复。',icon:c.icon,art:'technology',...c.price});
 for(const race of RACES){for(const group of ['ordinary','elite','hero','development','support'] as const)for(const c of catalogue(w,group,race)){if(race==='terran'&&group==='support')continue;const elite=ELITES[c.id as EliteId],d=DEVELOPMENT.find(d=>d.id===c.id),support=UNIQUE_SUPPORT[c.id as keyof typeof UNIQUE_SUPPORT];result.push({id:race+':'+c.id,race,group,rarity:group==='hero'?'orange':group==='elite'?'purple':support?.rarity??'white',name:c.name,kicker:groupNames[group],flavour:group==='hero'?'听候召唤，奔赴前线。':group==='elite'?'专属战法，守住火线。':'整备就绪，奔赴前线。',stat:eliteSummary(c.id,c.copy),detail:gameText(c.copy),identity:c.art,icon:c.icon??(group==='hero'?'hero.':'unit.')+(elite?.family??c.id),art:group==='hero'?'hero':group==='elite'?'elite':group==='ordinary'||d?.unlock==='family'?'unit':d?.kind==='facility'?'facility':'technology',bodies:(elite?.family??c.art)==='zergling'?2:1});}
  for(const f of FAMILIES_BY_RACE[race]){
   for(const mode of ['pod','direct'] as const)for(let count=1;count<=3;count++){const price=supplyPrice(f,count,mode);result.push({id:`${race}:supply.${mode}.${f}.${count}`,race,group:'supply',rarity:qualityList[count-1+(mode==='direct'?1:0)],name:SC2_UNITS[f].zh,kicker:mode==='pod'?'救援空投':'即刻增援',flavour:{terran:'补给抵达，火力就绪。',zerg:'巢穴已醒，虫群涌来。',protoss:'折跃就绪，听候召唤。'}[race],stat:`获得 ${count}${f==='zergling'?'对':'名'}${mode==='pod'?'空投':''}${SC2_UNITS[f].zh}。`,detail:`获得 ${count}${f==='zergling'?'对':'名'}${mode==='pod'?'空投':''}${SC2_UNITS[f].zh}。`,identity:f,icon:'unit.'+f,art:'supply',count,paired:f==='zergling',bodies:count*(f==='zergling'?2:1),...price});}
   for(const [id,d] of Object.entries(EXPEDITION_CARD_DEFINITIONS))for(const [i,v] of d.values.entries()){const e=id as ExpeditionCardEffect,capability=context.familyInfo(f);if(e==='weapon'&&!capability.canAttack||e==='recovery'&&!capability.canSupport||e==='energy'&&!capability.usesEnergy)continue;const detail=familyCardDetail(e,v);result.push({id:`${race}:card.${e}.${f}.${qualityList[i]}`,race,group:'efficiency',rarity:qualityList[i],name:SC2_UNITS[f].zh+' · '+d.name,kicker:d.name,flavour:'整备部队，守住前线。',stat:cardEffectCopy(e,v),detail:detail+`累计上限 ${e==='armor'||e==='cultivation'?d.cap:Number((d.cap*100).toFixed(2))+'%'}；需要符合条件的本兵种。`,identity:f,icon:'unit.'+f,art:({weapon:'firepower',vitality:'defense',armor:'defense',recovery:'recovery',energy:'energy',production:'production',cultivation:'training'})[e],bodies:f==='zergling'?2:1});}
  }
  for(let rank=2;rank<=5;rank++){const f=FAMILIES_BY_RACE[race][0];result.push({id:`${race}:training.${rank}`,race,group:'training',rarity:qualityList[rank-1],name:'士兵晋升',kicker:'士兵晋升',flavour:'历经战火，晋升精锐。',stat:'两名普通士兵晋升 '+rankLabel(rank),detail:'军衔最低的两名普通士兵晋升。具体部队与费用在商店报价时确定。跳虫每对晋升两只身体。',identity:f,icon:'unit.'+f,art:'training',rank,bodies:f==='zergling'?4:2});}
  for(const [i,rarity] of qualityList.entries())for(const g of ['firepower','defense'] as const){const detail=g==='firepower'?`伤害 +${TEAM_CARD_VALUES.damage[i]*100}% · 攻速 +${TEAM_CARD_VALUES.speed[i]*100}%`:`生命与护盾 +${TEAM_CARD_VALUES.health[i]*100}% · 护甲 +${TEAM_CARD_VALUES.armor[i]}`;result.push({id:`${race}:team.${g}.${rarity}`,race,group:'team',rarity,name:g==='firepower'?'全军火力':'全军防御',kicker:'全军强化',flavour:'并肩作战，越战越强。',stat:detail,detail:detail,identity:FAMILIES_BY_RACE[race][0],bodyIdentities:[FAMILIES_BY_RACE[race][0]],bodies:1,icon:g==='firepower'?'tech.attack':'tech.armor',art:g});}
  for(const [id,name,m,g] of [['minerals','矿物补给',100,0],['gas','瓦斯补给',0,50],['salvage','战地回收',75,25],['supply','补给运输',100,25]] as const)result.push({id:`${race}:economy.${id}`,race,group:'economy',rarity:'white',name,kicker:'资源补给',flavour:'补给不断，战线不熄。',stat:`获得 ${m} 矿物 / ${g} 瓦斯`,detail:`获得 ${m} 矿物 / ${g} 瓦斯。`,icon:g&&!m?'ui.gas':'ui.minerals',art:'energy'});
 }
 for(const race of RACES)for(const [id,d] of Object.entries(EXPEDITION_CARD_DEFINITIONS))result.push({id:race+':'+id,race,group:'efficiency',rarity:'white',name:d.name,kicker:'培养总览',flavour:'整备部队，守住前线。',stat:cardEffectCopy(id as ExpeditionCardEffect,d.values[0]),detail:d.values.map((v,i)=>RARITIES[qualityList[i]].name+'：'+cardEffectCopy(id as ExpeditionCardEffect,v)).join(' ')+' 累计上限 '+d.cap,icon:'tech.attack',art:'training'});
 for(const race of RACES)for(const [id,d] of Object.entries(SUPPORT_COPY)){if(race==='terran'&&['mines','mutation'].includes(id))continue;const meta=CARD_PRESENTATION.find(c=>c.race===race&&c.sourceId===`support.${race}.${id}`);result.push({id:`${race}:support.${race}.${id}`,race,group:'support',rarity:d.rarity,name:d.names[RACES.indexOf(race)],kicker:meta?.kicker??'种族战术',flavour:meta?.flavour??'备好战术，迎击敌军。',stat:d.copy.split('；')[0],detail:d.copy,icon:meta?.icon??'tech.attack',art:meta?.art??id});}
 for(const c of BIO_CARDS)result.push({...bioCardView(c),group:'support'});
 for(const c of PLAGUE_CARDS)result.push({id:c.id,race:'zerg',rarity:c.quality,name:c.name,kicker:'瘟疫侵蚀',flavour:'',stat:c.brief,detail:c.detail,art:'support',icon:'tech.attack',group:'support',minerals:c.price[0],gas:c.price[1]});
 for(const c of EVOLUTION_CARDS)result.push({id:c.id,race:'zerg',rarity:c.quality,name:c.name,kicker:'基因进化',flavour:'',stat:c.brief,detail:c.detail,art:'support',icon:'tech.attack',group:'support',minerals:c.price[0],gas:c.price[1]});
 for(const c of ZERG_SWARM_CARDS){
  const copy=swarmCardCopy(c.short);
  result.push({id:c.id,zergSwarmId:c.id,race:'zerg',rarity:c.quality,name:c.name,kicker:'虫群增殖',flavour:'',stat:copy.brief,detail:copy.detail,art:'support',icon:'tech.attack',group:'support',minerals:c.price[0],gas:c.price[1]});
 }
 for(const c of DOOMSDAY_CARDS)result.push({id:'terran:doomsday.'+c.id,doomsdayId:c.id,race:'terran',group:'support',rarity:c.quality,name:c.name,kicker:c.purchase==='node'?'末日兵器 · 紫色节点':c.purchase==='orange'?'末日兵器 · 橙色节点':c.quality==='purple'?'末日兵器 · 普通紫卡':'末日兵器',flavour:'',stat:DOOMSDAY_BRIEF[c.id],detail:DOOMSDAY_DETAIL[c.id],icon:'tech.attack',art:'support',minerals:c.price[0],gas:c.price[1],free:c.purchase==='node'||c.purchase==='orange'});
 for(const c of ARMED_CARDS)result.push({id:'terran:armed.'+c.id,armedId:c.id,race:'terran',group:'support',rarity:c.quality,name:c.name,kicker:c.id.startsWith('N')?'武装支援 · 紫色节点':c.id.startsWith('O')?'武装支援 · 橙色节点':c.quality==='purple'?'武装支援 · 普通紫卡':'武装支援',flavour:'',stat:c.brief,detail:armedDetail(c)+(c.purchase==='node'?`\n紫节点免费三选一，率先达到 ${ARMED_RULES.nodeEvery} 点的分支锁定为主分支。`:c.purchase==='orange'?'\n领满三个紫节点后，主分支每再积 3 点可免费领一种橙卡，直到集齐三种。':''),icon:'tech.attack',art:'support',minerals:c.price[0],gas:c.price[1],free:c.purchase==='node'||c.purchase==='orange'});
 for(const c of result){const id=c.id.slice(c.id.indexOf(':')+1),meta=c.group==='elite'?null:CARD_PRESENTATION.find(p=>p.race===c.race&&(c.group==='hero'?p.heroId===id&&p.rank===1:c.group==='ordinary'?p.subtype==='unlock'&&p.family===c.identity:p.sourceId===id));if(meta){c.flavour=gameText(meta.flavour);c.kicker=gameText(meta.kicker);c.art=meta.art;c.icon=meta.icon;}if(c.group==='hero')c.kicker='英雄';c.stat=gameText(c.stat);c.detail=gameText(c.detail);}
 catalogueDefinitionCache=result.map(withOrangeGrowth);return catalogueDefinitionCache;
}
const countPages=()=>((typeof document==='undefined'?1280:document.querySelector('#game-root')?.clientWidth??1280)>900?6:3);
function library(w:World,nav:IntermissionNavigation){const all=catalogueCards(w).filter(c=>(nav.race==='all'||c.race===nav.race)&&(nav.filter==='all'||c.group===nav.filter)&&(nav.quality==='all'||c.rarity===nav.quality)&&(!nav.query||(c.name+c.kicker+c.detail).includes(nav.query))),size=countPages(),pages=Math.max(1,Math.ceil(all.length/size)),page=Math.min(nav.page,pages-1);
 return `<header class="im-heading"><div class="im-title">${button(glyph('back'),'ui-back','im-back','aria-label="返回商店"')}<div><span class="im-eyebrow">作战图鉴</span><h1>卡片图鉴</h1></div></div><span class="im-library-total">${all.length} <small>张</small></span></header><div class="im-library-filters"><div class="im-races" role="group" aria-label="卡片种族">${(['all',...RACES] as const).map(r=>button(r==='all'?'全种族':RACE_NAMES[r],'ui-catalog-race','',`data-race="${r}" aria-pressed="${nav.race===r}"`)).join('')}</div><div class="im-filter-selects"><label><span class="sr-only">卡片类别</span><select aria-label="卡片类别" data-catalog-filter="group">${Object.entries(groupNames).map(([id,name])=>`<option value="${id}" ${nav.filter===id?'selected':''}>${name}</option>`).join('')}</select></label><label><span class="sr-only">卡片品质</span><select aria-label="卡片品质" data-catalog-filter="quality"><option value="all">全部品质</option>${qualityList.map(id=>`<option value="${id}" ${nav.quality===id?'selected':''}>${RARITIES[id].name}</option>`).join('')}</select></label><input class="im-search" type="search" placeholder="搜索卡片" aria-label="搜索卡片" data-catalog-filter="query" value="${esc(nav.query)}"></div></div><div class="im-catalogue-grid" aria-label="卡片图鉴列表">${all.slice(page*size,(page+1)*size).map((c,i)=>referenceCard({...c,action:'ui-catalog-detail',detailAction:'ui-catalog-detail',attrs:`data-id="${c.id}"`},i,true)).join('')||'<p class="im-empty">没有找到这张卡片。</p>'}</div><footer class="im-footer im-catalogue-footer"><span class="im-status">作战图鉴 · 费用以战场报价为准</span><div class="im-pagination">${button(glyph('back'),'ui-catalog-prev','secondary',`aria-label="上一页卡片" ${page===0?'disabled':''}`)}<span>${page+1} / ${pages}</span>${button(glyph('next'),'ui-catalog-next','secondary',`aria-label="下一页卡片" ${page===pages-1?'disabled':''}`)}</div></footer>`;
}
function eliteChoices(w:World,f:FamilyId,id:string,nav:IntermissionNavigation,contract=false,r?:Reward){const variants=Object.values(ELITES).filter(e=>e.family===f),selected=variants.find(e=>e.id===nav.variant)??variants[0],c=w.expedition.eliteContracts.find(c=>c.id===id),price=contract?c:r,owned=w.eliteOwned(selected.id),enabled=w.canAcquireElite(selected.id)&&(contract?!!c&&!c.purchased&&w.wallet.minerals>=c.minerals&&w.wallet.gas>=c.gas:!!r&&w.canChooseReward(r));
 return modal('挑选精锐',SC2_UNITS[f].zh,`<div class="im-elite-choices" role="radiogroup" aria-label="精锐种类">${variants.map(e=>{const v:CardView={id:e.id,race:w.expedition.race,rarity:r?.rarity??'purple',name:e.name,kicker:'精锐',flavour:'',stat:eliteSummary(e.id,e.description),detail:gameText(e.description),identity:e.id,icon:e.icon,art:'elite',bodies:f==='zergling'?2:1};return `<button class="im-elite-choice ${selected.id===e.id?'selected':''}" role="radio" aria-checked="${selected.id===e.id}" data-action="ui-variant-select" data-variant="${e.id}" data-card-race="${v.race}" data-quality="${v.rarity}">${referenceCardArt(v,'variant')}<div><span class="im-elite-rank">${w.eliteOwned(e.id)?rankLabel(w.eliteOwned(e.id)!.rank):'Ⅰ'} · 精锐</span><h3>${esc(e.name)}</h3><p>${esc(v.stat)}</p></div><i class="im-radio" aria-hidden="true">${selected.id===e.id?glyph('check'):''}</i></button>`;}).join('')}</div><div class="im-elite-confirm"><div><span>${owned?'晋升精锐':'招募精锐'}</span><p class="im-selected-rule">${esc(gameText(selected.description))}</p></div><div class="im-elite-price">${price?money(price.minerals,price.gas):'报价已结束'}${price&&(w.wallet.minerals<price.minerals||w.wallet.gas<price.gas)?'<small class="purchase-shortfall">资源不足</small>':''}</div></div>`,'im-elite-dialog',button('取消','ui-back','secondary')+button(owned?.rank===5?'已达上限':owned?'晋升':'招募',contract?'elite-contract':'reward','primary',`data-id="${esc(id)}" data-variant="${selected.id}" ${enabled?'':'disabled'}`));
}
export function restCards(w:World):CardView[]{
 const race=w.expedition.race,quote=w.previewRepair(w.allies().filter(u=>!u.temporary&&!u.summonOwnerId).map(u=>u.id)),hurt=!!quote&&quote.health>0,canPay=!!quote&&w.wallet.minerals>=quote.minerals&&w.wallet.gas>=quote.gas;
 const result:CardView[]=[{id:'repair',race,rarity:'white',name:'修复部队',kicker:'战地休整',flavour:'补好伤口，重新列队。',stat:hurt?'恢复 '+Math.ceil(quote.health)+' 生命':'生命已满',detail:'可选择全队或一个兵种。费用按当前缺失生命计算；生命已满时无需支付。',icon:'tech.heal',art:'recovery',minerals:quote?.minerals??0,gas:quote?.gas??0,action:'repair-all',attrs:`data-family="" data-quote="${esc(quote?.id??'')}"`,detailAction:'ui-rest-repair',detailAttrs:'',owned:!hurt,short:hurt&&!canPay,label:hurt?'修复全队':'无需修复'}];
 const plague=w.expedition.plague;
 if(plague?.ranks['ZPL-O01']){
  const level=Math.min(3,1+Math.floor(plague.active/7200)),price=w.revivalCost(level),alive=plague.queenDead===undefined,paid=!!plague.queenPaid;
  result.push({id:'plague-queen',race,rarity:'orange',name:'毒虫之王',kicker:'英雄复活',flavour:'',stat:alive?'在队':paid?'下关归队':'阵亡',detail:'复活母虫，下关随队归来。',art:'support',icon:'unit.queen',rank:level,minerals:price.minerals,gas:price.gas,owned:alive,pending:paid,locked:alive||paid||w.phase!=='reward'||w.wallet.minerals<price.minerals||w.wallet.gas<price.gas,action:'revive-plague-queen',label:alive?'在队':paid?'已安排':'复活'});
 }
 for(const [id,h] of w.heroes){const alive=!!w.heroEntity(id)?.hp,p=w.revivalCost(h.rank),pending=h.revivePaid||h.awaitingSpawn,detail='复活这位 '+rankLabel(h.rank)+' 级英雄。'+(alive?'英雄仍在队伍，无需复活。':pending?'已支付复活费用，下关归队。':'保留原有军衔，下关归队。');result.push({id,race,rarity:'orange',name:HEROES[id].name,kicker:'英雄复活',flavour:'战场，还在等你回来。',stat:alive?'在队':pending?'下关归队':'阵亡 → 返回队伍',detail,identity:id,icon:'hero.'+id,art:'hero',rank:h.rank,minerals:p.minerals,gas:p.gas,owned:alive,pending,locked:!w.canReviveHero(id),reason:alive?'在队':pending?(h.awaitingSpawn?'待部署':'下关归队'):w.phase!=='reward'?'休整时复活':undefined,short:!alive&&!pending&&(w.wallet.minerals<p.minerals||w.wallet.gas<p.gas),action:'revive',attrs:`data-id="${id}"`,detailAction:'ui-info',detailAttrs:`data-title="${esc(HEROES[id].name)}" data-copy="${esc(detail)}"`,label:alive?'在队':pending?'已安排':'复活'});}
 return result;
}
function developmentTargetSelector(w:World,r:Reward){
 const e=effect(r),d=e?.kind==='development'?project(e.definitionId):null,b=buildingViewState(w);if(!b||d?.kind!=='evolution')return '';
 return '<label class="wb-target-label">目标孵化场<select data-development-target data-offer-id="'+esc(r.offerId)+'">'+evolutionTargets(b,d.id).map(g=>'<option value="'+g.ids[0]+'">孵化场 '+g.ids[0]+' · '+(g.directions.map(d=>d==='ground'?'地面':'天空').join(' / ')||'基础')+'</option>').join('')+'</select></label>';
}
export function renderIntermission(w:World,saveUI:string,nav:IntermissionNavigation,placement?:PlacementDraft,equipmentUI=false){
 const node=pendingBuildChoice(w);
 if(node){
  const cards=armedNodeViews(w,node);
  const orange=cards[0].rarity==='orange';
  const choiceLabel=cards.length===3?'免费三选一':cards.length===2?'免费二选一':'免费领取';
  const swarmHeroes=node.offers.some(id=>id==='ZSW-O01'||id==='EVO-O02')&&w.heroes.size>1?`<label>选择英雄 <select data-swarm-hero><option value="">选择英雄</option>${[...w.heroes.keys()].map(id=>`<option value="${esc(id)}">${esc(HEROES[id].name)}</option>`).join('')}</select></label>`:'';
  return `<div class="reward-screen formal-intermission" data-ui-route="armed-node"><section class="intermission-screen"><header class="im-heading"><div class="im-title"><h1>选择${orange?'橙色':'紫色'}节点奖励</h1></div></header><div class="im-choice-grid">${cards.map((c,i)=>referenceCard(c,i)).join('')}</div><footer class="im-footer">${node.at} 点解锁 · ${choiceLabel} · 领取不增加构筑进度${orange?' · 每种橙卡限领一张':''}${swarmHeroes}</footer>${saveUI}</section></div>`;
 }
 const route=nav.current,building=w.rewardRound==='building',direction=w.expedition.developmentDirection;
 const heading=(name:string,step=building?1:2)=>`<header class="im-heading"><div class="im-title">${button(glyph(nav.depth?'back':'gear'),nav.depth?'ui-back':'settings','im-back',`aria-label="${nav.depth?'返回上级':'打开设置'}"`)}<div><span class="im-eyebrow">${w.endlessEntry?'无尽入场':w.endless?'无尽 '+w.endless.round:'第 '+w.stage+' 关完成'} · ${RACE_NAMES[w.expedition.race]}</span><h1>${name}</h1></div></div><div class="im-wallet" aria-label="现有资源">${money(w.wallet.minerals,w.wallet.gas)}</div></header><nav class="im-steps" aria-label="关间整备"><span ${step===1?'aria-current="step"':''}><b>${step>1?glyph('check'):'01'}</b>基地建设</span><i></i><span ${step===2?'aria-current="step"':''}><b>02</b>战备补给</span><i></i><span><b>03</b>返回前线</span></nav>`;
 const tools=`<nav class="pause-actions" aria-label="整备服务">${(['production','rest','contracts'] as const).map(page=>button(({production:'生产',rest:'休整',contracts:'精锐',catalog:'图鉴'})[page],'ui-page','text-button',`data-page="${page}"`)).join('')}${button(glyph('gear')+' 操作与画面','settings','text-button','aria-label="打开设置"')}${w.endlessEntry?button('返回撤离选择','endless-back','text-button'):''}</nav>`;
 const root=()=>`${heading(building?'基地建设':'战备补给')}${progressStrip(equipmentUI)}${building?`<div class="im-direction" role="group" aria-label="发展方向">${Object.entries(PRODUCTION_LINES).filter(([,l])=>l.race===w.expedition.race).map(([id,l])=>`<button data-action="development-direction" data-line="${id}" aria-pressed="${direction===id}">${image('unit.'+l.families[0])}<span>${l.name}</span></button>`).join('')}${w.expedition.race==='zerg'?button('孵化场进化','ui-evolution','small'):''}<span class="im-status">${direction?'选择一项':'选择发展方向'}</span></div>`:`<div class="im-caption">${w.expedition.eliteContracts.length?button('精英特约','ui-page','small',`data-page="contracts"`):''}</div>`}<div class="im-choice-grid" id="reward-cards" aria-label="${building?'发展':'商店'}选项">${w.rewards.map((r,i)=>referenceCard(offerView(w,r),i)).join('')||(buildingViewState(w)?renderBuildingPrerequisite(buildingViewState(w)!):'<p class="im-empty">建筑模块需要新建对局。</p>')}</div><footer class="im-footer reward-actions stage-navigation">${w.endlessEntry?button('返回撤离选择','endless-back','text-button'):''}<div class="im-refresh">${button(glyph('refresh')+' 刷新','reroll','secondary',building&&!direction||!Number.isFinite(w.rerollCost())||w.wallet.minerals<w.rerollCost()?'disabled':'')}<span class="wb-refresh-cost" role="img" aria-label="刷新消耗${Number.isFinite(w.rerollCost())?w.rerollCost():0}水晶">${Number.isFinite(w.rerollCost())?money(w.rerollCost()):'—'}</span>${Number.isFinite(w.rerollCost())&&w.wallet.minerals<w.rerollCost()?'<small class="purchase-shortfall">资源不足</small>':''}</div>${w.canExtractEquipment?button('撤离','extract','secondary'):''}${button((building?'前往补给':w.endlessEntry?'进入无尽':w.endless?'下一轮':'返回前线')+' '+glyph('next'),'skip','primary')}</footer>`;
 let content='',layer='';
 if(route.page==='root'||route.page==='menu'||route.page==='offer'||route.page==='elite'||route.page==='contract'||route.page==='evolution'){content=root();if(route.page==='evolution')layer=renderHatcheryEvolution(w,nav.evolutionFacility);else if(route.page==='menu')layer=modal('基地整备','',tools,'pause-modal',button('返回补给','ui-back','primary'));else if(route.page==='offer'){
   const r=w.rewards.find(r=>r.offerId===route.id);
   if(r){
    const e=effect(r);
    if(e?.kind==='elite')layer=eliteChoices(w,e.family,r.offerId,nav,false,r);
    else {
     const view=offerView(w,r);
     const short=view.ordinaryBranch?view.short:!r.sold&&(w.wallet.minerals<r.minerals||w.wallet.gas<r.gas);
     const label=r.sold?'已获得':view.label===waivedBranchPurchase?waivedBranchPurchase:'确认选择';
     layer=modal(gameText(r.name),view.kicker,referenceCardDetail(view)+developmentTargetSelector(w,r)+(short?'<small class="purchase-shortfall">资源不足</small>':''),'im-detail-dialog',button('返回','ui-back','secondary')+button(label,e?.kind==='development'?'development-purchase':'reward','primary',`data-id="${esc(r.offerId)}" data-window="${esc(w.draftWindowKey)}" data-revision="${w.expedition.shopRevision}" ${w.canChooseReward(r)?'':'disabled'}`));
    }
   }
  }
  else if(route.page==='contract'){const c=w.expedition.eliteContracts.find(c=>c.id===route.id);if(c)layer=eliteChoices(w,c.family,c.id,nav,true);}
  else if(route.page==='elite'){const e=ELITES[route.variant],r=w.rewards.find(r=>r.offerId===route.id);layer=modal(e.name,'精锐',referenceCardDetail({...offerView(w,r??w.rewards[0]),id:e.id,name:e.name,identity:e.id,detail:gameText(e.description)}),'im-detail-dialog',button('返回','ui-back','primary'));}}
 else if(route.page==='catalog'||route.page==='catalog-detail'){content=library(w,nav);if(route.page==='catalog-detail'){const c=catalogueCards(w).find(c=>c.id===route.id||c.id===w.expedition.race+':'+route.id);if(c)layer=modal(c.name,c.kicker,referenceCardDetail(c),'im-detail-dialog',button('返回图鉴','ui-back','primary'));}}
 else if(route.page==='backpack')content=`${heading(building?'基地建设':'战备补给')}${progressStrip(equipmentUI,true)}<div class="im-backpack-slot" role="region" aria-label="背包"></div><footer class="im-footer">${button('返回补给','ui-back','primary')}</footer>`;
 else if(route.page==='direction')content=`${heading('发展方向',1)}<div class="im-direction" role="group" aria-label="发展方向">${Object.entries(PRODUCTION_LINES).filter(([,l])=>l.race===w.expedition.race).map(([id,l])=>`<button data-action="development-direction" data-line="${id}" aria-pressed="${direction===id}">${image('unit.'+l.families[0])}<span>${l.name}</span></button>`).join('')}</div>`;
 else if(route.page==='production'){content=root();layer=renderProductionWindow(w,nav.productionTab,'ui-back',placement);}
 else if(route.page==='rest'){const cards=restCards(w),pages=Math.ceil(cards.length/3),at=Math.min(nav.page,pages-1);content=`${heading('战地休整')}<div class="im-caption"><span>生命恢复 · 英雄复活</span><span></span></div><div class="im-choice-grid">${cards.slice(at*3,at*3+3).map((c,i)=>referenceCard(c,i)).join('')}</div><footer class="im-footer"><span></span>${pages>1?`<div class="im-pagination">${button(glyph('back'),'ui-catalog-prev','secondary',`aria-label="上一组休整" ${at===0?'disabled':''}`)}<span>${at+1} / ${pages}</span>${button(glyph('next'),'ui-catalog-next','secondary',`aria-label="下一组休整" ${at===pages-1?'disabled':''}`)}</div>`:''}${button('返回补给','ui-back','primary')}</footer>`;}
 else if(route.page==='contracts')content=`${heading('精英特约')}<div class="im-choice-grid">${w.expedition.eliteContracts.map((c,i)=>referenceCard({id:c.id,race:w.expedition.race,rarity:'purple',name:SC2_UNITS[c.family].zh,kicker:'精英特约',flavour:'专属战法，守住火线。',stat:'挑选本兵种精锐',detail:'',identity:c.family,icon:'unit.'+c.family,art:'elite',bodies:c.family==='zergling'?2:1,minerals:c.minerals,gas:c.gas,sold:c.purchased,reason:!c.purchased&&(w.wallet.minerals<c.minerals||w.wallet.gas<c.gas)?'资源不足':undefined,action:'ui-contract',detailAction:'ui-contract',label:c.purchased?'已获得':'挑选精锐',attrs:`data-id="${c.id}"`},i)).join('')||'<p class="im-empty">本轮没有精英特约。</p>'}</div><footer class="im-footer">${button('返回补给','ui-back','primary')}</footer>`;
 return `<div class="reward-screen formal-intermission" data-ui-route="${route.page}"><section class="intermission-screen">${content}${saveUI}</section>${layer}</div>`;
}
import {ARMED_CARDS,ARMED_CARD_BY_ID,ARMED_RULES,armedDetail} from '../../data/terran-armed-support';
