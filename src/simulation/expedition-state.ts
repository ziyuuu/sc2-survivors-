import {validateArc,type ArcState} from './combat/archaeology-state';
import {validateUnity,type UnityState} from './combat/unity-state';
import {validatePsionic,type PsionicState} from './combat/psionic-state';
import {validatePlague,type PlagueState} from './combat/plague-state';
import type {Entity} from './types';
import {validateEvolution} from './combat/evolution-state';
import {isZergSixFamily,type ZergSixFamily} from '../data/zerg-six';
import type {ZergSixSeatCooldown} from './combat/zerg-six';
import {validateZergEncounters,type ZergEncounters} from './zerg-encounters';
import {validateBioState,type BioState} from './combat/bio-state';
import {validSupportMine} from './combat/tracking-mines';
import {validateDoomsdayState,type DoomsdayState} from './combat/doomsday-state';
import {validateZergSwarmState,type ZergSwarmState} from './combat/zerg-swarm-state';
import {buildOrangeClaims,newBuildProgress,validateBuildProgress,type BuildProgress} from './progression/build-progress';
import {isOrangeShort} from './combat/orange-maturation';
import {validateArmedSupport} from './combat/armed-support-state';
import {validateUniqueSupport} from './combat/unique-support';
import {newShopSupport,type ShopSupportState} from './combat/shop-support';
import {FAMILIES_BY_RACE,MVP_RULES,type Race,type FamilyId} from '../data/races';
import {PRODUCTION_LINES,type ProductionLineId} from '../data/expedition-buildings';
import {ELITES,type EliteId} from '../data/elites';
import {HEROES,type HeroId} from '../data/heroes';
import type {ExpeditionReward} from './progression/expedition-drafts';
import {newBuildingState,type BuildingState} from './building/rules';
export interface Payment {minerals:number;gas:number}
export type TacticalDirection='assault'|'guard'|'mobility';
export interface DeliveryPassenger {pairId?:string;pairHalf?:0|1;source?:'queen-inject'|'shop-supply';paid:Payment;status:'waiting'|'released'|'lost'|'refunded';entityId:number|null;purpose:'body'|'rankTraining'|'tacticalProgress'|'evolution-feed';targetEntityId?:number;targetGeneration?:number;tacticalTierAtOrder?:number;direction?:TacticalDirection;}
export interface DeliveryLedger {swarmBorn?:boolean;refit?:{cardId:import('../data/terran-doomsday').DoomsdayId;target:import('./combat/doomsday-state').MechanicalMemberRef};producerId?:string;landingRetryAt?:number;id:number;family:FamilyId;line:ProductionLineId;facilityIds:number[];remaining:number;state:'training'|'awaiting'|'risk'|'settled';podId:number|null;passengers:DeliveryPassenger[];}
export interface CultivationCredit {id:number;rank:number;sourceId:number;}
export interface FamilyReceiptRequest {id:string;podId:number;passengerIndex:number;family:FamilyId;readyTick:number;}
export interface EliteContract {id:string;eliteId:string;family:FamilyId;minerals:number;gas:number;purchased:boolean;}
export interface TacticalPlan {targetEntityId:number;targetGeneration:number;direction:TacticalDirection;bank:number;enabled:boolean;}
export interface TalentLootChoice {receipt:string;rarity:'purple'|'orange';offers:ExpeditionReward[];}
export interface EliteRescueRight {receipt:string;eliteId:string;}
export interface ExpeditionState {
 zergEncounters?:ZergEncounters;
 zergSixClouds?:import('./combat/zerg-six').ZergSixCloud[];
 zergSixSeatCooldowns?:Partial<Record<ZergSixFamily,Record<number,ZergSixSeatCooldown>>>;
 build?:BuildProgress;
 doomsday?:DoomsdayState;
 bio?:BioState;
 archaeology?:ArcState;
 unity?:UnityState;
 psionic?:PsionicState;
 plague?:PlagueState;
 evolution?:import('./combat/evolution-state').EvolutionState;
 zergSwarm?:ZergSwarmState;
 tutorial?:import('./tutorial/types').TutorialRun;
 /** New-run building package. Legacy player archives are not converted by this integration. */
 building?:BuildingState;
 support:ShopSupportState;
 pendingFreeDeliveries:{family:FamilyId;jobId:number;retryAt:number}[];
 mapLootStats:Record<'regular'|'drone'|'elite',{attempts:number;triggered:number;generated:number;empty:number}>;
 zerglingPairs:import('./zerg-brood').ZerglingPair[];
 weaponAreas:{controlledSpine?:{origin:{x:number;z:number};credit:number};plagueSource?:Entity;arc?:number;id:number;source:number;owner:'terran'|'zerg';points:{x:number;z:number}[];nextIndex:number;next:number;period:number;radius:number;hits:number[];damage:number;bonuses:{attribute:string;amount:number}[];primaryTargetId?:number;primaryCrit?:number;swarmOrigin?:import('./combat/zerg-swarm-spores').SwarmAttackOrigin;swarmTemporary?:boolean;apmDamage?:number;apmBonuses?:{attribute:string;amount:number}[];apmUsed?:boolean}[];
 spells:{id:number;kind:'storm'|'transfusion'|'guardian';source:number;target:number|null;x:number;z:number;owner:'terran'|'zerg';radius:number;next:number;until:number;period:number;amount:number}[];
 rules:typeof MVP_RULES;race:Race;familySlots:FamilyId[];tech:Record<string,number>;
 facilities:{id:number;kind:string;line:ProductionLineId;techLab:boolean}[];nextFacility:number;
 production:Partial<Record<ProductionLineId,{outputs:FamilyId[];enabled:Partial<Record<FamilyId,boolean>>;cursor:number}>>;
 ledger:DeliveryLedger[];credits:Partial<Record<FamilyId,CultivationCredit[]>>;nextCredit:number;
 tacticalPlans:Partial<Record<FamilyId,TacticalPlan>>;
 pendingReceipt:FamilyReceiptRequest|null;completedReceipts:string[];refunds:Payment;
 developmentTarget:string|null;frozenDevelopmentTarget:string|null;developmentBought:boolean;
 pendingShopSupply:{offerId:string;revision:number}|null;
 pendingShopElite:{offerId:string;variantId:EliteId;revision:number}|null;
 developmentDirection:ProductionLineId|null;directionOffers:Partial<Record<ProductionLineId,ExpeditionReward[]>>;developmentQuotes:Record<string,ExpeditionReward>;shopRevision:number;shopPage:number;refreshCount:number;freePurchasesRemaining:number;
 freeRefresh:{chapter:number;building:number;random:number};bonusRefreshRemaining:number;paidRefresh:{building:boolean;random:boolean};
 draftWindow:number;draftTaken:boolean;draftClaims:string[];draftSeenHigh:boolean;lowWindows:number;draftHistory:{shown:string[];chosen:string|null}[];
 eliteContractWindow:number;eliteContracts:EliteContract[];
 bossLootReceipts:string[];bossLootClaimed:string[];bossLootOpen:boolean;bossLootQueue:{receipt:string;reward:ExpeditionReward;variant:EliteId|null}[];
 firstBossLoot?:{reward:ExpeditionReward;variant:EliteId|null;consumed:boolean};
 heroRewardsUnlocked?:boolean;
 talentLootReceipts:string[];pendingTalentLoot:TalentLootChoice|null;talentLootRngState:number;
 eliteRescueRights:EliteRescueRight[];eliteRescueCompleted:string[];
 temporaryOrdinaryCursor:number;temporaryEliteCursor:number;
 cardTotals:Record<string,number>;resourceCards:number;
 detectionReady:number;detectionFields:{id:number;x:number;z:number;radius:number;until:number;team:'player'|'enemy'}[];enemyScanReady:Record<number,number>;
 familyModes:Partial<Record<FamilyId,string>>;talentPreset:number;
}
export function newExpedition(race:Race):ExpeditionState {
 const initial:Record<Race,{family:FamilyId;kind:string;line:ProductionLineId;tech:Record<string,number>}>= {
  terran:{family:'marine',kind:'barracks',line:'barracks',tech:{barracks:1}},
  zerg:{family:'zergling',kind:'hatchery',line:'zerg.basic',tech:{hatchery:1,pool:1}},
  protoss:{family:'zealot',kind:'gateway',line:'gateway',tech:{gateway:1}},
 };const first=initial[race],building=newBuildingState(race,{minerals:0,gas:0});building.stage=0;building.window=0;building.phase='front';building.tech={...first.tech,['unlock.'+first.family]:1};
 const production:ExpeditionState['production']={};
 for(const [id,line] of Object.entries(PRODUCTION_LINES))if(line.race===race)production[id as ProductionLineId]={outputs:id===first.line?[first.family]:[],enabled:{},cursor:0};
 production[first.line]!.enabled[first.family]=true;
 return {build:newBuildProgress(),building,support:newShopSupport(),zerglingPairs:[],weaponAreas:[],spells:[],rules:MVP_RULES,race,familySlots:[first.family],tech:building.tech,facilities:[{id:1,kind:first.kind,line:first.line,techLab:false}],nextFacility:2,production,
 ledger:[],credits:{},nextCredit:1,tacticalPlans:{},pendingReceipt:null,completedReceipts:[],refunds:{minerals:0,gas:0},developmentTarget:null,frozenDevelopmentTarget:null,developmentBought:false,
 pendingShopSupply:null,pendingShopElite:null,developmentDirection:null,directionOffers:{},developmentQuotes:{},shopRevision:0,shopPage:0,refreshCount:0,freePurchasesRemaining:0,
 freeRefresh:{chapter:1,building:0,random:0},bonusRefreshRemaining:0,paidRefresh:{building:false,random:false},draftWindow:0,draftTaken:false,draftClaims:[],draftSeenHigh:false,lowWindows:0,draftHistory:[],eliteContractWindow:0,eliteContracts:[],bossLootReceipts:[],bossLootClaimed:[],bossLootOpen:false,bossLootQueue:[],talentLootReceipts:[],pendingTalentLoot:null,talentLootRngState:1,eliteRescueRights:[],eliteRescueCompleted:[],temporaryOrdinaryCursor:0,temporaryEliteCursor:0,cardTotals:{},resourceCards:0,pendingFreeDeliveries:[],mapLootStats:{regular:{attempts:0,triggered:0,generated:0,empty:0},drone:{attempts:0,triggered:0,generated:0,empty:0},elite:{attempts:0,triggered:0,generated:0,empty:0}},detectionReady:0,detectionFields:[],enemyScanReady:{},familyModes:{},talentPreset:0};
}
function validateOrangeHistory(s:ExpeditionState){
 const branch=s.build?.main,claims=buildOrangeClaims(s.build);
 if(!branch||!claims.length)return;
 const state={
  armed:s.support?.armed,doomsday:s.doomsday,bio:s.bio,'zerg-swarm':s.zergSwarm,'zerg-evolution':s.evolution,
  'zerg-plague':s.plague,'protoss-psionic':s.psionic,'protoss-unity':s.unity,'protoss-archaeology':s.archaeology,
 }[branch];
 const held=Object.keys(state?.ranks??{}).filter(id=>isOrangeShort(id.slice(-3)));
 if(held.length!==claims.length||claims.some(id=>!held.includes(id)))throw Error('橙卡持有与领取回执不符');
 if(!state||!('orangeStarts' in state)||!state.orangeStarts)return;
 const first=claims[0].slice(-3);
 if(!isOrangeShort(first)||state.orangeStarts[first]!==undefined)throw Error('橙卡计时与首领回执不符');
 let previous=0;
 for(const claim of claims.slice(1)){
  const id=claim.slice(-3),at=isOrangeShort(id)?state.orangeStarts[id]:undefined;
  if(at===undefined||at<previous)throw Error('橙卡计时与领取顺序不符');
  previous=at;
 }
}
export function validateExpedition(s:ExpeditionState,tick=-1){
 if(s.zergEncounters!==undefined)validateZergEncounters(s.zergEncounters);
 if(s.zergSixSeatCooldowns!==undefined&&(!s.zergSixSeatCooldowns||s.race!=='zerg'||Array.isArray(s.zergSixSeatCooldowns)||typeof s.zergSixSeatCooldowns!=='object'||Object.entries(s.zergSixSeatCooldowns).some(([family,seats])=>!isZergSixFamily(family)||!seats||typeof seats!=='object'||Array.isArray(seats)||Object.entries(seats).some(([slot,c])=>!/^\d+$/.test(slot)||!Number.isSafeInteger(Number(slot))||!c||![c.ability,c.shell,c.weapon].every(v=>Number.isFinite(v)&&v>=0)))))throw Error('虫群编制冷却无效');
 if(s.zergSixClouds&&(!Array.isArray(s.zergSixClouds)||s.zergSixClouds.some(c=>!c||!Number.isSafeInteger(c.source)
  ||![c.point?.x,c.point?.z,c.next,c.damage].every(Number.isFinite)||c.damage<0||!Number.isInteger(c.remaining)||c.remaining<1||c.remaining>5)))throw Error('飞蛇腐蚀云状态无效');
 validateArmedSupport(s.support?.armed,tick);validateDoomsdayState(s.doomsday);validateBioState(s.bio);validateZergSwarmState(s.zergSwarm,s.race);validateEvolution(s.evolution,s.race);validatePlague(s.plague,s.race);validateArc(s.archaeology,s.race);validateUnity(s.unity,s.race);validatePsionic(s.psionic,s.race);validateBuildProgress(s.build,s.support,s.doomsday,s.bio,s.zergSwarm,s.race,s.evolution,s.plague,s.psionic,s.unity,s.archaeology);
 validateOrangeHistory(s);
 if(s.heroRewardsUnlocked!==undefined&&typeof s.heroRewardsUnlocked!=='boolean')throw Error('英雄奖励开放状态无效');
 if(s.firstBossLoot!==undefined){const p=s.firstBossLoot,r=p?.reward,e=r?.expeditionEffect;
  if(!p||typeof p.consumed!=='boolean'||!r||r.sold||[r.minerals,r.gas,r.baseMinerals,r.baseGas].some(n=>n!==0)||!['purple','orange'].includes(r.rarity)||!e||!(e.kind==='hero'&&p.variant===null&&HEROES[e.heroId as HeroId]?.race===s.race||e.kind==='elite'&&p.variant!==null&&ELITES[p.variant]?.family===e.family&&(FAMILIES_BY_RACE[s.race] as readonly string[]).includes(e.family)||e.kind==='resource'&&p.variant===null&&e.minerals===250&&e.gas===100&&e.fallback))throw Error('首关首领奖励计划无效');
 }
 // Schema13 additionally saves unique support state; shared unlocks, per-quality team limits, and delayed support receipts.
 validateUniqueSupport(s.support?.unique,s.race);
 const support=s.support,point=(p:{x:number;z:number})=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
 if(!support||!Number.isSafeInteger(support.ammo)||support.ammo<0||typeof support.stageReceipt!=='string'||!Number.isInteger(support.minePending)||support.minePending<0||support.minePending>12||!Number.isFinite(support.mineRetryAt)||!Number.isFinite(support.bombardAt)||['mines','bombardment','mutation'].some(k=>!Number.isInteger(support.levels[k as keyof typeof support.levels])||support.levels[k as keyof typeof support.levels]<0||support.levels[k as keyof typeof support.levels]>3)||!Array.isArray(support.mines)||support.mines.length>12||support.mines.some(m=>!validSupportMine(m))||new Set(support.mines.map(m=>m.id)).size!==support.mines.length||!Array.isArray(support.impacts)||support.impacts.filter(i=>i.kind==='strategic').length>1||support.impacts.some(i=>!Number.isSafeInteger(i.id)||!['strategic','bombardment'].includes(i.kind)||!point(i.point)||!Number.isFinite(i.at)||i.damage!==undefined&&(!Number.isFinite(i.damage)||i.damage<0))||!Array.isArray(support.burns)||support.burns.some(b=>![b.id,b.source,b.target].every(Number.isSafeInteger)||![b.damage,b.next,b.until].every(Number.isFinite)||b.damage<0))throw Error('战场支援状态无效');
 if(s.pendingShopSupply!==null&&(!s.pendingShopSupply||typeof s.pendingShopSupply.offerId!=='string'||s.pendingShopSupply.revision!==s.shopRevision))throw Error('增援购买预览无效');
 for(const [key,count] of Object.entries(s.cardTotals))if(key.startsWith('team.')&&(!/^team\.(firepower|defense)\.(white|green|blue|purple|orange)$/.test(key)||!Number.isInteger(count)||count<0||count>3))throw Error('全队强化次数无效');

 if(!Array.isArray(s.pendingFreeDeliveries)||new Set(s.pendingFreeDeliveries.map(d=>d.jobId)).size!==s.pendingFreeDeliveries.length||s.pendingFreeDeliveries.some(d=>!(FAMILIES_BY_RACE[s.race] as readonly string[]|undefined)?.includes(d.family)||!Number.isSafeInteger(d.jobId)||!Number.isFinite(d.retryAt)||d.retryAt<0))throw Error('等待空投领取权无效');
 for(const source of ['regular','drone','elite'] as const){const c=s.mapLootStats?.[source];if(!c||![c.attempts,c.triggered,c.generated,c.empty].every(n=>Number.isSafeInteger(n)&&n>=0)||c.triggered>c.attempts||c.generated+c.empty!==c.triggered)throw Error('地图掉落统计无效');}

 if(!Array.isArray(s.zerglingPairs)||new Set(s.zerglingPairs.map(p=>p.id)).size!==s.zerglingPairs.length||s.zerglingPairs.some(p=>typeof p.id!=='string'||!Number.isInteger(p.slot)||p.slot<0||!Number.isSafeInteger(p.rank)||p.rank<1||!Array.isArray(p.members)||p.members.length>2||new Set(p.members).size!==p.members.length||p.members.some(id=>!Number.isSafeInteger(id))||typeof p.birthPending!=='boolean'||p.regrowAt!==null&&(!Number.isSafeInteger(p.regrowAt)||p.regrowAt<0)))throw Error('双生编制无效');
 if(s.pendingShopElite!==null&&(!s.pendingShopElite||typeof s.pendingShopElite.offerId!=='string'||!Object.hasOwn(ELITES,s.pendingShopElite.variantId)||s.pendingShopElite.revision!==s.shopRevision))throw Error('精英购买预览无效');
 if(!Array.isArray(s.bossLootReceipts)||new Set(s.bossLootReceipts).size!==s.bossLootReceipts.length||!Array.isArray(s.bossLootClaimed)||new Set(s.bossLootClaimed).size!==s.bossLootClaimed.length||s.bossLootClaimed.some(r=>!s.bossLootReceipts.includes(r))||typeof s.bossLootOpen!=='boolean'||!Array.isArray(s.bossLootQueue)||new Set(s.bossLootQueue.map(q=>q.receipt)).size!==s.bossLootQueue.length||s.bossLootQueue.some(q=>!s.bossLootReceipts.includes(q.receipt)||s.bossLootClaimed.includes(q.receipt)||!q.reward||q.reward.sold||q.reward.minerals!==0||q.reward.gas!==0||!q.reward.expeditionEffect||!['elite','hero','resource'].includes(q.reward.expeditionEffect.kind)||q.variant!==null&&(!Object.hasOwn(ELITES,q.variant)||q.reward.expeditionEffect.kind!=='elite'||ELITES[q.variant].family!==q.reward.expeditionEffect.family)))throw Error('首领奖励收据无效');
 if(s.developmentDirection!==null&&PRODUCTION_LINES[s.developmentDirection]?.race!==s.race||![s.shopRevision,s.shopPage,s.refreshCount,s.freePurchasesRemaining].every(n=>Number.isSafeInteger(n)&&n>=0)||s.freePurchasesRemaining>2||!s.directionOffers||!s.developmentQuotes)throw Error('关间购物状态无效');
 if(s.rules!==MVP_RULES||!Object.hasOwn(FAMILIES_BY_RACE,s.race)||!Array.isArray(s.familySlots)||s.familySlots.length>(s.zergSwarm?.ranks['ZSW-O02']?6:5)||new Set(s.familySlots).size!==s.familySlots.length||s.familySlots.some(f=>!(FAMILIES_BY_RACE[s.race] as readonly string[]).includes(f)&&!(s.race==='zerg'&&(f==='evolution_queen'?s.evolution?.ranks['EVO-O01']:f==='evolution_xenomorph'&&s.evolution?.ranks['EVO-O03']))))throw Error('三族编制数据无效');
 if(!Array.isArray(s.weaponAreas)||s.weaponAreas.some(area=>!area||!Number.isSafeInteger(area.id)||!Number.isSafeInteger(area.source)||!['terran','zerg'].includes(area.owner)||!Array.isArray(area.points)||area.points.some(point=>![point.x,point.z].every(Number.isFinite))||!Number.isSafeInteger(area.nextIndex)||area.nextIndex<0||area.nextIndex>area.points.length||![area.next,area.period,area.radius,area.damage].every(Number.isFinite)||area.period<0||area.radius<0||!Array.isArray(area.hits)||new Set(area.hits).size!==area.hits.length||!Array.isArray(area.bonuses)||area.primaryTargetId!==undefined&&!Number.isSafeInteger(area.primaryTargetId)||area.primaryCrit!==undefined&&!Number.isFinite(area.primaryCrit)||area.apmDamage!==undefined&&(!Number.isFinite(area.apmDamage)||area.apmDamage<0)||area.apmBonuses!==undefined&&!Array.isArray(area.apmBonuses)||area.apmUsed!==undefined&&typeof area.apmUsed!=='boolean'))throw Error('武器范围结算数据无效');
 if(s.weaponAreas.some(area=>area.controlledSpine!==undefined&&(!area.controlledSpine||area.owner!=='terran'||
  !Number.isSafeInteger(area.controlledSpine.credit)||area.controlledSpine.credit<=0||
  !area.controlledSpine.origin||![area.controlledSpine.origin.x,area.controlledSpine.origin.z].every(Number.isFinite)||
  area.hits.length>4)))throw Error('受控潜伏者穿刺状态无效');
 // Shop pods can train an existing full squad; only queen injection is body-only.
 for(const entry of s.ledger){if(entry.landingRetryAt!==undefined&&(!Number.isFinite(entry.landingRetryAt)||entry.landingRetryAt<0)||!Number.isSafeInteger(entry.id)||!Array.isArray(entry.passengers)||entry.passengers.length>(entry.family==='zergling'?14:7)||entry.passengers.some(p=>p.source!==undefined&&(!['queen-inject','shop-supply'].includes(p.source)||p.source==='queen-inject'&&(p.paid.minerals!==0||p.paid.gas!==0||p.purpose!=='body')||p.source==='shop-supply'&&!['body','rankTraining'].includes(p.purpose))||p.pairId!==undefined&&(entry.family!=='zergling'||typeof p.pairId!=='string'||!p.pairId||![0,1].includes(p.pairHalf??-1))||!Number.isFinite(p.paid.minerals)||p.paid.minerals<0||!Number.isFinite(p.paid.gas)||p.paid.gas<0||!['body','rankTraining','tacticalProgress','evolution-feed'].includes(p.purpose)||p.purpose==='tacticalProgress'&&(!Number.isSafeInteger(p.targetEntityId)||!Number.isFinite(p.targetGeneration)||!['assault','guard','mobility'].includes(p.direction??''))))throw Error('运输付款账本无效');}
 for(const entry of s.ledger)if(entry.refit){const r=entry.refit,b=s.doomsday?.blueprints?.[r.cardId];if(!b||!['M-G06','M-B07','M-P06','M-O02','M-O03'].includes(r.cardId)||entry.passengers.length||entry.podId!==null||entry.state==='risk'||entry.family!==b.family||!Number.isSafeInteger(r.target?.entityId)||!Number.isFinite(r.target?.bornAt)||!Number.isFinite(entry.remaining)||entry.remaining<0||entry.facilityIds.length!==1)throw Error('机械原位工序无效');}
 for(const [line,plan] of Object.entries(s.production))if(!Object.hasOwn(PRODUCTION_LINES,line)||PRODUCTION_LINES[line as ProductionLineId].race!==s.race||!plan||plan.outputs.length>2||new Set(plan.outputs).size!==plan.outputs.length||plan.outputs.some(f=>!PRODUCTION_LINES[line as ProductionLineId].families.includes(f)))throw Error('三族生产配置无效');
 if(!Array.isArray(s.draftClaims)||new Set(s.draftClaims).size!==s.draftClaims.length||s.draftClaims.some(id=>typeof id!=='string'||!id)||!Number.isSafeInteger(s.bonusRefreshRemaining)||s.bonusRefreshRemaining<0||s.bonusRefreshRemaining>3)throw Error('关间天赋收据无效');
 if(!Number.isSafeInteger(s.eliteContractWindow)||s.eliteContractWindow<0||!Array.isArray(s.eliteContracts)||s.eliteContracts.length>2||new Set(s.eliteContracts.map(c=>c.id)).size!==s.eliteContracts.length||s.eliteContracts.some(c=>!c||typeof c.id!=='string'||typeof c.eliteId!=='string'||!(FAMILIES_BY_RACE[s.race] as readonly string[]).includes(c.family)||!Number.isSafeInteger(c.minerals)||c.minerals<0||!Number.isSafeInteger(c.gas)||c.gas<0||typeof c.purchased!=='boolean'))throw Error('精英特约数据无效');
 if(!Array.isArray(s.talentLootReceipts)||new Set(s.talentLootReceipts).size!==s.talentLootReceipts.length||s.talentLootReceipts.some(id=>typeof id!=='string'||!id)||s.pendingTalentLoot!==null&&(!s.pendingTalentLoot||!s.talentLootReceipts.includes(s.pendingTalentLoot.receipt)||!['purple','orange'].includes(s.pendingTalentLoot.rarity)||!Array.isArray(s.pendingTalentLoot.offers)||s.pendingTalentLoot.offers.length<1||s.pendingTalentLoot.offers.length>3||new Set(s.pendingTalentLoot.offers.map(o=>o.offerId)).size!==s.pendingTalentLoot.offers.length||s.pendingTalentLoot.offers.some(o=>o.rarity!==s.pendingTalentLoot!.rarity||o.minerals!==0||o.gas!==0)))throw Error('出金奖励收据无效');
 if(!Number.isSafeInteger(s.talentLootRngState)||s.talentLootRngState<0||s.talentLootRngState>0xffffffff)throw Error('出金随机流无效');
 if(!Array.isArray(s.eliteRescueRights)||new Set(s.eliteRescueRights.map(right=>right.receipt)).size!==s.eliteRescueRights.length||s.eliteRescueRights.some(right=>!right||typeof right.receipt!=='string'||!right.receipt||typeof right.eliteId!=='string'||!right.eliteId)||!Array.isArray(s.eliteRescueCompleted)||new Set(s.eliteRescueCompleted).size!==s.eliteRescueCompleted.length||s.eliteRescueRights.some(right=>s.eliteRescueCompleted.includes(right.receipt)))throw Error('精英救援权无效');
 if(!Number.isSafeInteger(s.temporaryOrdinaryCursor)||s.temporaryOrdinaryCursor<0||!Number.isSafeInteger(s.temporaryEliteCursor)||s.temporaryEliteCursor<0)throw Error('临时兵轮换游标无效');
 if(!s.tacticalPlans||typeof s.tacticalPlans!=='object'||Object.entries(s.tacticalPlans).some(([family,plan])=>!(FAMILIES_BY_RACE[s.race] as readonly string[]).includes(family)||!plan||!Number.isSafeInteger(plan.targetEntityId)||!Number.isFinite(plan.targetGeneration)||!['assault','guard','mobility'].includes(plan.direction)||!Number.isSafeInteger(plan.bank)||plan.bank<0||plan.bank>4||typeof plan.enabled!=='boolean'))throw Error('战术进阶方案无效');
}
