import {applyArc,archaeologyLegal} from './progression/archaeology-acquisition';
import {applyUnity,unityLegal} from './progression/unity-acquisition';
import {applyPsionic,psionicLegal} from './progression/psionic-acquisition';
import {applyPlague,plagueLegal} from './progression/plague-acquisition';
import {applyEvolution,evolutionLegal} from './progression/evolution-acquisition';
import {applySwarmCard,swarmOfferLegal} from './progression/zerg-swarm-acquisition';
import {applyBioPurchase,bioOfferLegal} from './combat/bio-acquisition';
import {guided,guidedAllows} from './tutorial/guided';
import {armedOfferLegal,applyArmedPurchase} from './combat/armed-support';
import {doomsdayOfferLegal,applyDoomsdayPurchase,doomsdayRuntimeReady} from './combat/doomsday';
import {prepareArmedChoices,pendingBuildChoice} from './combat/armed-support';
import {withSpecialTicket,specialTicketEligible} from './special-stages/tickets';
import {ordinaryHeroAllowed} from './progression/hero-availability';
import {claimSpecialTicket} from './special-stages/runtime';
import {buyFunShop} from './fun-shop/runtime';
import {equipmentDevelopmentLegal,equipmentDevelopmentCompleted,equipmentPurchasePrice,recordEquipmentPurchase} from './starship/economy';
import {worldBuildingContext,syncBuildingEffects,syncBuildingWindow} from './building/expedition';
import {purchase as purchaseBuilding,refreshAtCost,project} from './building/rules';
import {nativeBuildingQuote,pruneExpeditionDevelopmentOffers} from './progression/expedition-drafts';
import {prepareEquipmentShelf,equipmentRefreshPrice,equipmentValue} from './starship/modules';
import {canSupply,applySupply} from './progression/supply-cards';
import {buySupport,supportLegal} from './combat/shop-support';
import {trainingTargets,validTrainingTargets,applyTrainingTargets} from './progression/training-cards';
import {teamCardKey} from './progression/team-cards';
import {acquireEliteImmediately} from './elite-claim';
import {worldContent,contentStream,contentRoll} from './progression/run-content';
import type {World} from './world';
import type {Reward} from './types';
import {HEROES,ALL_HERO_IDS,type HeroId} from '../data/heroes';
import {ELITES,type EliteId} from '../data/elites';
import {SC2_UNITS,type UnitType} from '../data/sc2-units';
import {sourceDetails} from './combat/expedition-combat';
import {DEVELOPMENT,PRODUCTION_LINES,LINE_SKILLS,lineSystem,lineResearch,productionRecipe,type ProductionLineId} from '../data/expedition-buildings';
import {ZERG_SIX_SUMMONER_COMBAT} from '../data/zerg-six';
import {familyRace,type FamilyId} from '../data/races';
import {drawMapLoot,beginExpeditionWindow,drawExpeditionDevelopment,drawExpeditionReinforcements,drawFixedRarityTalentLoot,canClaimTalentLoot,expeditionDevelopmentActions,canTakeExpeditionOffer,recordExpeditionOffer,expeditionRefreshCost,consumeExpeditionRefresh,finishExpeditionDraft,type ExpeditionDraftContext,type ExpeditionReward} from './progression/expedition-drafts';
// A family's weapon upgrades remain useful while its body is undeployed or its
// weapon lives on paid hangar units. Pure healers must still stay out of this pool.
const familyHasWeapon=(family:FamilyId)=>family==='lurker'||family==='carrier'||family===ZERG_SIX_SUMMONER_COMBAT||SC2_UNITS[family].targetType!=='none';
export function draftContext(w:World,source?:string):ExpeditionDraftContext {const plan=worldContent(w);return {tutorialFixed:!!guided(w),tutorialSupplyCount:guided(w)?.version===3?2:1,difficulty:w.difficulty,funShop:w.funShop.levels,wallet:w.wallet,state:w.expedition!,stage:w.draftStage,windowId:w.draftWindowId,random:guided(w)?()=>0:plan?contentStream(plan,source??[w.rewardRound,w.expedition.refreshCount,w.expedition.shopRevision].join('/')):w.random,nextOfferId:id=>`${w.draftWindowId}:${w.endless?.round??0}:${w.nextId++}:${id}`,currentOffers:w.rewards.filter(r=>!('expeditionEffect' in r)||(r as ExpeditionReward).expeditionEffect.kind!=='specialTicket'),heroSeatsUsed:w.heroes.size-Number(!!w.expedition.archaeology?.spirit),developmentReady:d=>equipmentDevelopmentLegal(w,d),highQualityWeight:w.starship.numbers.get('free-shelf-quality')?equipmentValue(w,'free_refresh_quality'):0,
 supplyLegal:(family,count,mode)=>canSupply(w,family,count,mode),
 supportLegal:kind=>supportLegal(w,kind),
 armedLegal:id=>armedOfferLegal(w,id),
 bioLegal:id=>bioOfferLegal(w,id),
 archaeologyLegal:id=>archaeologyLegal(w,id),
 unityLegal:id=>unityLegal(w,id),
 psionicLegal:id=>psionicLegal(w,id),
 plagueLegal:id=>plagueLegal(w,id),
 evolutionLegal:id=>evolutionLegal(w,id),
 swarmLegal:id=>swarmOfferLegal(w,id),
 doomsdayLegal:id=>doomsdayOfferLegal(w,id),
 doomsdayReady:id=>doomsdayRuntimeReady(w,id),
 training:rank=>trainingTargets(w,rank),trainingValid:(rank,targets)=>validTrainingTargets(w,rank,targets),
 purchasePriceFactor:1-.1*w.talent('permanent_discount'),developmentPriceFactorFor:d=>(1-(d.kind==='research'?0:.15*w.talent('frugal_build')))*(1-.1*w.talent('permanent_discount')),
 familyInfo:f=>{const d=f in SC2_UNITS?SC2_UNITS[f as UnitType]:null,source=d?sourceDetails(f as UnitType):null;return {name:d?.zh??'未知单位',icon:'unit.'+f,alive:d?w.familyUnits(f as UnitType).length:0,canAttack:!!d&&familyHasWeapon(f),summonerCombat:f===ZERG_SIX_SUMMONER_COMBAT,canSupport:['medivac','science_vessel','queen'].includes(f)||(source?.lifeRegen??0)>0||(source?.shieldRegen??0)>0,usesEnergy:(source?.energy??0)>0,cultivationCapacity:d?Math.min(w.availableCapacity(f as UnitType),w.ordinaryUnits(f as UnitType).reduce((n,u)=>n+w.soldierCap(u.unitType as UnitType)-u.rank,0)):0,canProduce:w.isFamilyAvailable(f),capabilities:d?[...(d.targetType==='both'||d.targetType==='air'?['antiAir']:[]),...(d.splash.length||f==='lurker'?['area']:[]),...(['medivac','queen','science_vessel'].includes(f)?['support']:[])]:[]};},
 heroes:ALL_HERO_IDS.map(id=>({id,race:HEROES[id].race,name:HEROES[id].name,icon:'hero.'+id,rank:w.heroes.get(id)?.rank??0,owned:w.heroes.has(id),eligible:(!plan||plan.heroes.includes(id)||w.heroes.has(id))&&ordinaryHeroAllowed(w,id)&&w.canAcquireHero(id)})),
 elites:Object.values(ELITES).filter((elite,index,all)=>all.findIndex(other=>other.family===elite.family)===index).map(e=>{const variants=w.eliteVariants(e.family),choice=variants.find(v=>plan?.elites.includes(v.id))??variants[0];return {id:choice?.id??e.id,race:familyRace(e.family),family:e.family,name:SC2_UNITS[e.family as UnitType]?.zh??e.family,icon:choice?.icon??e.icon,eligible:!!choice};})};}
export function developmentOffers(w:World){if(!w.expedition||w.phase!=='reward'||w.rewardRound!=='building')return [];beginExpeditionWindow(w.expedition,w.draftStage,w.draftWindowId,w.talent('window_shop'),w.talent('free_purchase'));worldBuildingContext(w);return drawExpeditionDevelopment(draftContext(w));}
export function restoreDevelopmentOffers(w:World){if(w.phase==='reward'&&w.rewardRound==='building')w.rewards=pruneExpeditionDevelopmentOffers(draftContext(w),w.rewards);}
export function setDevelopmentDirection(w:World,line:ProductionLineId,revision:number){if(!guidedAllows(w))return false;const s=w.expedition;if(w.phase!=='reward'||w.rewardRound!=='building'||s.developmentBought||s.shopRevision!==revision||PRODUCTION_LINES[line]?.race!==s.race)return false;if(s.developmentDirection===line)return true;s.developmentDirection=line;s.shopRevision++;w.rewards=drawExpeditionDevelopment(draftContext(w));w.changed();return true;}
export function reinforcementOffers(w:World){if(!w.expedition||w.phase!=='reward'||w.rewardRound!=='random')return [];generateEliteContracts(w);return withSpecialTicket(w,prepareEquipmentShelf(w,drawExpeditionReinforcements(draftContext(w)),r=>offerEligible(w,r)));}
export function generateEliteContracts(w:World){const s=w.expedition,window=w.draftWindowId;
 if(!s||s.eliteContractWindow===window)return s?.eliteContracts??[];
 s.eliteContractWindow=window;s.eliteContracts=[];
 if(w.talent('find_elites')<=0||!([3,6,9,12,15].includes(w.stage)||!!w.endless&&w.endless.round%4===0))return s.eliteContracts;
 const used=new Set<FamilyId>();
 for(let slot=0;slot<w.talent('find_elites');slot++){
  const families=s.familySlots.filter(f=>!used.has(f)&&Object.values(ELITES).some(e=>e.family===f&&w.canAcquireElite(e.id)));
  if(!families.length)break;
  const plan=worldContent(w),family=families[Math.floor((plan?contentRoll(plan.salt,'contract',slot):w.random())*families.length)];used.add(family);
  const variants=w.eliteVariants(family);
  const elite=variants.find(v=>plan?.elites.includes(v.id))??variants[0];if(!elite)continue;
  const recipe=productionRecipe(family),factor=1-.1*w.talent('permanent_discount');if(!recipe)continue;
  s.eliteContracts.push({id:`${window}:contract:${slot}:${elite.id}`,eliteId:elite.id,family,minerals:Math.max(1,Math.ceil(recipe.mineralCost*5*factor)),gas:recipe.gasCost?Math.max(1,Math.ceil(recipe.gasCost*5*factor)):0,purchased:false});
 }
 return s.eliteContracts;
}
export function purchaseEliteContract(w:World,id:string,variantId?:EliteId,targetId?:number){if(!guidedAllows(w))return false;const s=w.expedition,contract=s?.eliteContracts.find(c=>c.id===id);
 if(!s||!contract||contract.purchased||s.eliteContractWindow!==w.draftWindowId||w.phase!=='reward'||w.rewardRound!=='random'||w.wallet.minerals<contract.minerals||w.wallet.gas<contract.gas)return false;
 const selected=w.resolveEliteVariant(contract.family,variantId);if(!selected||!acquireEliteImmediately(w,selected,targetId))return false;
 w.wallet.minerals-=contract.minerals;w.wallet.gas-=contract.gas;w.economyTotals.purchases.minerals+=contract.minerals;w.economyTotals.purchases.gas+=contract.gas;contract.purchased=true;s.shopRevision++;w.changed();return true;
}
export function offerEligible(w:World,r:Reward):r is ExpeditionReward {return !!w.expedition&&'expeditionEffect' in r&&w.phase==='reward'&&((r as ExpeditionReward).expeditionEffect.kind==='specialTicket'?specialTicketEligible(w,r as ExpeditionReward):canTakeExpeditionOffer(draftContext(w),r as ExpeditionReward));}
function applyDevelopment(w:World,r:ExpeditionReward,targetId?:number){
 const b=worldBuildingContext(w),ctx=draftContext(w),q=nativeBuildingQuote(ctx,r),e=r.expeditionEffect;
 if(!b||!q||e.kind!=='development')return null;
 const d=project(e.definitionId);if(!d)return null;
 const target=d.kind==='evolution'?b.groups.find(g=>g.ids.includes(targetId??e.targetFacilityId??-1))?.id:undefined;
 const result=purchaseBuilding(b,q,target,{scriptedLesson:ctx.tutorialFixed,random:w.random,ready:ctx.developmentReady,freeChance:equipmentValue(w,'build_free'),doubleChance:equipmentValue(w,'build_double'),researchChance:equipmentValue(w,'build_research')});
 if(!result.ok)return null;
 syncBuildingEffects(w);return {b,result};
}
export function findDevelopmentOffer(w:World,id:string){return w.rewards.find(r=>r.offerId===id)??Object.values(w.expedition.developmentQuotes).find(r=>r.offerId===id&&r.expeditionEffect.kind==='development'&&project(r.expeditionEffect.definitionId)?.kind==='evolution');}
export function purchaseOffer(w:World,id:string,variantId?:EliteId,targetId?:number,oldFamily?:FamilyId){const s=w.expedition,r=findDevelopmentOffer(w,id),price=r?equipmentPurchasePrice(w,r):null,firstFree=price?.firstFree??false,freePurchase=!firstFree&&w.rewardRound==='random'&&s.freePurchasesRemaining>0&&!(r&&'expeditionEffect' in r&&(r as ExpeditionReward).expeditionEffect.kind==='funShop'&&r.minerals+r.gas===0);if(!s||!r||!offerEligible(w,r)||r.expeditionRound!==w.rewardRound||!freePurchase&&(w.wallet.minerals+1e-8<price!.minerals||w.wallet.gas+1e-8<price!.gas))return false;
 const effect=r.expeditionEffect;
 if(effect.kind==='specialTicket'){if(!claimSpecialTicket(w))return false;r.sold=true;r.purchaseReceipt={minerals:0,gas:0,freeSource:null};s.shopRevision++;w.changed();return true;}
 if(effect.kind==='development'){
  const completed=applyDevelopment(w,r,targetId);if(!completed)return false;
  const paid=completed.result.paid??{minerals:0,gas:0};
  r.purchaseReceipt={...paid,freeSource:completed.result.firstFree?'R07':null};
  w.economyTotals.purchases.minerals+=paid.minerals;w.economyTotals.purchases.gas+=paid.gas;
  recordExpeditionOffer(s,r,1+w.talent('free_purchase'));syncBuildingWindow(s,completed.b);equipmentDevelopmentCompleted(w,effect.definitionId);w.changed();return true;
 }
 if(effect.kind==='hero'&&!w.acquireHero(effect.heroId as HeroId))return false;if(effect.kind==='elite'){const selected=w.resolveEliteVariant(effect.family,variantId);if(!selected||!acquireEliteImmediately(w,selected,targetId,effect.targetRank))return false;}
 if(effect.kind==='supply'&&!applySupply(w,effect.family,effect.count,effect.mode,{minerals:firstFree||freePurchase?0:r.minerals,gas:firstFree||freePurchase?0:r.gas},oldFamily))return false;
 if(effect.kind==='support'&&!buySupport(w,effect.support))return false;
 if(effect.kind==='armedSupport'&&!applyArmedPurchase(w,effect.cardId,r.offerId))return false;
 if(effect.kind==='psionic'){if(!applyPsionic(w,effect.cardId,r.offerId,{minerals:firstFree||freePurchase?0:r.minerals,gas:firstFree||freePurchase?0:r.gas}))return false;prepareArmedChoices(w);}
 if(effect.kind==='archaeology'){if(!applyArc(w,effect.cardId,r.offerId,{minerals:firstFree||freePurchase?0:r.minerals,gas:firstFree||freePurchase?0:r.gas}))return false;prepareArmedChoices(w);}
 if(effect.kind==='unity'){if(!applyUnity(w,effect.cardId,r.offerId,{minerals:firstFree||freePurchase?0:r.minerals,gas:firstFree||freePurchase?0:r.gas}))return false;prepareArmedChoices(w);}
 if(effect.kind==='plague'){if(!applyPlague(w,effect.cardId,r.offerId))return false;prepareArmedChoices(w);}
 if(effect.kind==='evolution'){if(!applyEvolution(w,effect.cardId,r.offerId))return false;prepareArmedChoices(w);}
 if(effect.kind==='zergSwarm'){if(!applySwarmCard(w,effect.cardId,r.offerId))return false;prepareArmedChoices(w);}
 if(effect.kind==='bio'){if(!applyBioPurchase(w,effect.cardId,r.offerId))return false;prepareArmedChoices(w);}
 if(effect.kind==='doomsday'){if(!applyDoomsdayPurchase(w,effect.cardId,r.offerId))return false;prepareArmedChoices(w);}
 if(effect.kind==='funShop'&&!buyFunShop(w,effect.item,effect.level,effect.expected))return false;
 if(effect.kind==='training'&&!applyTrainingTargets(w,effect.rank,effect.targets))return false;
 
 if(effect.kind==='resource'){w.wallet.minerals+=effect.minerals;w.wallet.gas+=effect.gas;w.economyTotals.cards.minerals+=effect.minerals;w.economyTotals.cards.gas+=effect.gas;}
 if(effect.kind==='card'&&effect.effect==='cultivation'){const type=effect.family as UnitType;for(let n=0;n<effect.amount;n++){const unit=w.ordinaryUnits(type).filter(u=>u.rank<w.soldierCap(u.unitType as UnitType)).sort((a,b)=>a.rank-b.rank||a.id-b.id)[0];if(!unit||w.availableCapacity(type)<=0)throw Error('Validated cultivation recipient missing');unit.rank++;w.refreshStats(unit);}}
 const paidMinerals=firstFree||freePurchase?0:r.minerals,paidGas=firstFree||freePurchase?0:r.gas;if(freePurchase)s.freePurchasesRemaining--;
 r.purchaseReceipt={minerals:paidMinerals,gas:paidGas,freeSource:firstFree?'R07':freePurchase?'R09':null};w.wallet.minerals-=paidMinerals;w.wallet.gas-=paidGas;w.economyTotals.purchases.minerals+=paidMinerals;w.economyTotals.purchases.gas+=paidGas;recordExpeditionOffer(s,r,1+w.talent('free_purchase'));recordEquipmentPurchase(w,r,{minerals:paidMinerals,gas:paidGas},firstFree,variantId);for(const u of w.allies())w.refreshStats(u);w.changed();return true;
}
export function refreshOffers(w:World){if(!guidedAllows(w)||pendingBuildChoice(w))return false;
 const s=w.expedition;if(!s||s.pendingShopElite||s.pendingShopSupply||w.phase!=='reward'||w.rewardRound==='building'&&!s.developmentDirection||w.rewardRound==='random'&&s.draftTaken)return false;
 const b=worldBuildingContext(w);if(!b)return false;
 const native=expeditionRefreshCost(s,w.draftStage,w.rewardRound,w.draftWindowId,w.talent('reroll_fan'),w.talent('permanent_discount'));if(native===null)return false;const price=equipmentRefreshPrice(w,native);if(w.wallet.minerals<price)return false;
 const gearKey=w.rewardRound==='building'?'development':'shop',gearFree=w.starship.window.id===w.draftWindowId&&w.starship.window[gearKey]>0;
 // The existing building ledger still owns native quotas. An equipment refresh consumes only its own source.
 const beforePaid=b.paidRefresh,result=gearFree?{ok:true,paid:{minerals:0,gas:0}}:refreshAtCost(b,b.revision,price);
 if(!result.ok)return false;if(gearFree){w.starship.window[gearKey]--;b.revision++;b.offers={};b.quotes={};}
 if(w.rewardRound==='random'&&(result.paid?.minerals??0)>0){const key='paid-refresh:'+w.draftWindowId,n=w.starship.numbers.get(key)??0;if(n<equipmentValue(w,'stable_refresh'))b.paidRefresh=beforePaid;w.starship.numbers.set(key,n+1);w.starship.window.shop+=equipmentValue(w,'refresh_credit');}
 w.economyTotals.rerolls+=result.paid?.minerals??0;if((result.paid?.minerals??0)>0)s.paidRefresh[w.rewardRound]=true;
 syncBuildingWindow(s,b);s.directionOffers={};s.developmentQuotes={};if(w.rewardRound==='random')s.shopPage++;
 w.starship.numbers.set('free-shelf-quality',(result.paid?.minerals??0)===0?1:0);try{w.rewards=w.rewardRound==='building'?drawExpeditionDevelopment(draftContext(w),true):prepareEquipmentShelf(w,drawExpeditionReinforcements(draftContext(w),true),r=>offerEligible(w,r));}finally{w.starship.numbers.delete('free-shelf-quality');}if(w.rewardRound==='random')w.rewards=withSpecialTicket(w,w.rewards);w.changed();return true;
}

export function endReinforcement(w:World){if(w.expedition&&!w.expedition.draftTaken)finishExpeditionDraft(w.expedition);}
export function mapReinforcement(w:World,elite=false):ExpeditionReward|null {const source=elite?'elite':'regular';return drawMapLoot(draftContext(w,'map/'+source+'/'+w.expedition.mapLootStats[source].attempts),elite);}
export function collectMapReinforcement(w:World,r:Reward){
 if(!('expeditionEffect' in r)||r.sold)return false;
 const offer=r as ExpeditionReward,effect=offer.expeditionEffect;
 if(effect.kind==='hero'||effect.kind==='elite')return false; // Deferred, free unit selection uses the receipt queue.
 if(!canClaimTalentLoot(draftContext(w),offer)){
  w.wallet.minerals+=r.baseMinerals;w.wallet.gas+=r.baseGas;w.economyTotals.cards.minerals+=r.baseMinerals;w.economyTotals.cards.gas+=r.baseGas;
 }else if(effect.kind==='training'){if(!applyTrainingTargets(w,effect.rank,effect.targets))return false;
 }else if(effect.kind==='teamCard'){const key=teamCardKey(effect.group,effect.rarity);w.expedition.cardTotals[key]=(w.expedition.cardTotals[key]??0)+1;
 }else if(effect.kind==='card'){
  if(effect.effect==='cultivation')for(let n=0;n<effect.amount;n++){
   const u=w.ordinaryUnits(effect.family as UnitType).filter(u=>u.rank<w.soldierCap(u.unitType as UnitType)).sort((a,b)=>a.rank-b.rank||a.id-b.id)[0];
   if(!u)throw Error('Validated map cultivation recipient missing');u.rank++;w.refreshStats(u);
  }
  w.expedition.cardTotals[effect.key]=(w.expedition.cardTotals[effect.key]??0)+effect.amount;
 }else if(effect.kind==='resource'){
  w.wallet.minerals+=effect.minerals;w.wallet.gas+=effect.gas;w.economyTotals.cards.minerals+=effect.minerals;w.economyTotals.cards.gas+=effect.gas;
 }
 r.sold=true;for(const u of w.allies())w.refreshStats(u);return true;
}
export function openTalentLoot(w:World,receipt:string,rarity:'purple'|'orange'){
 const s=w.expedition;if(!s||w.phase!=='battle'||s.pendingTalentLoot||!s.talentLootReceipts.includes(receipt))return false;
 s.pendingTalentLoot={receipt,rarity,offers:drawFixedRarityTalentLoot(draftContext(w,'talent/'+s.talentLootReceipts.indexOf(receipt)),rarity,receipt)};w.changed();return true;
}
export function claimTalentLoot(w:World,receipt:string,offerId:string,variantId?:EliteId){
 const s=w.expedition,pending=s?.pendingTalentLoot,offer=pending?.offers.find(item=>item.offerId===offerId);
 if(!s||w.phase!=='battle'||!pending||pending.receipt!==receipt||!offer||offer.sold||offer.talentLootReceipt!==receipt||!canClaimTalentLoot(draftContext(w),offer))return false;
 const effect=offer.expeditionEffect;
 if(effect.kind==='hero'&&!w.acquireHero(effect.heroId as HeroId))return false;
 if(effect.kind==='elite'){const selected=w.resolveEliteVariant(effect.family,variantId);if(!selected||!w.acquireElite(selected))return false;}
 if(effect.kind==='training'&&!applyTrainingTargets(w,effect.rank,effect.targets))return false;
 if(effect.kind==='teamCard'){const key=teamCardKey(effect.group,effect.rarity);s.cardTotals[key]=(s.cardTotals[key]??0)+1;}
 if(effect.kind==='card'){
  if(effect.effect==='cultivation'){const members=w.ordinaryUnits(effect.family as UnitType).filter(unit=>unit.rank<w.soldierCap(unit.unitType as UnitType)).sort((a,b)=>a.rank-b.rank||a.id-b.id);if(w.availableCapacity(effect.family as UnitType)<effect.amount||!members.length)return false;for(let index=0;index<effect.amount;index++){members.sort((a,b)=>a.rank-b.rank||a.id-b.id);const member=members[0];if(!member||member.rank>=w.soldierCap(member.unitType as UnitType))return false;member.rank++;w.refreshStats(member);}}
  s.cardTotals[effect.key]=(s.cardTotals[effect.key]??0)+effect.amount;
 }
 if(effect.kind==='resource'){w.wallet.minerals+=effect.minerals;w.wallet.gas+=effect.gas;w.economyTotals.cards.minerals+=effect.minerals;w.economyTotals.cards.gas+=effect.gas;}
 offer.sold=true;s.pendingTalentLoot=null;for(const unit of w.allies())w.refreshStats(unit);w.changed();return true;
}
export interface RepairQuote {id:string;revision:number;targetIds:number[];minerals:number;gas:number;health:number}
export function previewRepair(w:World,ids:number[]):RepairQuote|null {if(!w.expedition||w.phase!=='reward'||new Set(ids).size!==ids.length)return null;let minerals=0,gas=0,health=0;for(const id of ids){const u=w.entities.get(id);if(!u||u.owner!=='terran'||u.hp<=0||u.temporary)return null;const missing=(u.maxHp-u.hp)/u.maxHp,base=u.heroId?w.revivalCost(u.rank):w.productionCost(u.unitType as UnitType);const factor=missing*.4*(u.heroId?1:u.rank);minerals+=Math.ceil(base.minerals*factor-1e-9);gas+=Math.ceil(base.gas*factor-1e-9);health+=u.maxHp-u.hp;}
 return {id:`repair:${w.revision}:${ids.join(',')}`,revision:w.revision,targetIds:[...ids],minerals,gas,health};}
export function repair(w:World,quote:RepairQuote){if(quote.revision!==w.revision)return false;const fresh=previewRepair(w,quote.targetIds);if(!fresh||fresh.id!==quote.id||!fresh.health||w.wallet.minerals<fresh.minerals||w.wallet.gas<fresh.gas)return false;w.wallet.minerals-=fresh.minerals;w.wallet.gas-=fresh.gas;w.economyTotals.purchases.minerals+=fresh.minerals;w.economyTotals.purchases.gas+=fresh.gas;for(const id of fresh.targetIds){const u=w.entities.get(id)!;u.hp=u.maxHp;}w.changed();return true;}
