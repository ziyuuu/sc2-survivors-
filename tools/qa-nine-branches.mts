/** Cross-race comparisons through the native shop, simulation, and campaign exit. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {World} from '../src/simulation/world';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import type {FamilyId,Race} from '../src/data/races';
import type {Difficulty} from '../src/data/stages';
import type {HeroId} from '../src/data/heroes';
import type {ExpeditionReward} from '../src/simulation/progression/expedition-drafts';
import {buildCardBranch,buildCardRank,prepareBuildChoices,type BuildBranch,type BuildCardId} from '../src/simulation/progression/build-progress';
import {buildRuntimeReady,pendingBuildChoice} from '../src/simulation/combat/armed-support';
import {donorChoices,needsDonor,selectEvolutionDonor} from '../src/simulation/progression/evolution-acquisition';
import {isEvoId} from '../src/data/zerg-evolution';
import {observeWorld} from '../src/simulation/observation';
import {chooseTutorial} from '../src/simulation/tutorial/runtime';
import {markSpecialReady,quitSpecialStage} from '../src/simulation/special-stages/runtime';
import {collectSpecialRewards} from '../src/simulation/special-stages/rewards';
import {newEquipmentAccount} from '../src/simulation/starship/inventory';
import {BUILDS,createCampaignController} from './qa-campaign-controller';
import {TERRAN_PATHS,terranShelf} from './qa-terran-budget.mts';
import {hasCombatPotential} from '../src/simulation/combat/combat-presence';

const prefixes:Record<BuildBranch,string>={
 armed:'',doomsday:'M-',bio:'BIO-','zerg-swarm':'ZSW-','zerg-evolution':'EVO-','zerg-plague':'ZPL-',
 'protoss-psionic':'PSI-','protoss-unity':'UNI-','protoss-archaeology':'ARC-'
};
const selections:Partial<Record<BuildBranch,string>>={
 'zerg-swarm':'W02 W03 G01 W04 G05 B03 G07 B07 P05 W07 G04 B05',
 'zerg-evolution':'W01 W03 G01 W06 G05 B04 G04 B06 P04 W07 G07 B09',
 'zerg-plague':'W02 W03 G01 W05 G02 B01 G03 B02 P01 W06 G05 B07',
 'protoss-psionic':'W01 W02 G01 W03 G04 B01 G03 B04 P04 W04 G05 B05',
 'protoss-unity':'W01 W02 G03 W03 G04 B01 G05 B03 P02 W04 G01 B02',
 'protoss-archaeology':'W01 W03 G01 W04 G02 B03 G04 B06 P03 W05 G06 B08'
};
const rosters:Record<Race,FamilyId[]>={terran:['marine','reaper','marauder','tank','viking'],zerg:['zergling','roach','hydralisk','queen','ravager'],protoss:['zealot','stalker','sentry','high_templar','colossus']};
const hero:Record<Race,HeroId>={terran:'raynor',zerg:'zagara',protoss:'artanis'};
export const raceOf=(b:BuildBranch):Race=>b.startsWith('protoss-')?'protoss':b.startsWith('zerg-')?'zerg':'terran';
export const route=(b:BuildBranch):BuildCardId[]=>selections[b]?selections[b]!.split(' ').map(k=>(prefixes[b]+k) as BuildCardId):TERRAN_PATHS[b];
const round=(n:number)=>Math.round(n*100)/100;
export interface StudySetup {
 families?: FamilyId[];
 stage?:number;
 seats?:number[];
 memberRank?:number;
 memberRanks?:number[];
 heroRank?:number;
 startingHero?:HeroId;
 preferredNodes?:BuildCardId[];
 matchedNodes?:BuildCardId[];
 cards?: BuildCardId[];
 initializeArmy?: (w:World, families:FamilyId[])=>void;
 afterDeck?: (w:World)=>void;
 equip?: (w:World)=>void;
 seconds?: number;
 groupHp?: number;
 pressureCapSeconds?: number;
 exactOrange?: BuildCardId;
 detailed?: boolean;
 trackHeroLoss?: boolean;
 training?: {family:FamilyId;enabled:boolean};
 configureProduction?: (w:World)=>void;
 skipBuildCards?: boolean;
 difficulty?: Difficulty;
}
function chooseTarget(w:World,id:BuildCardId){
 if(!isEvoId(id)||!needsDonor(id))return true;
 const choice=donorChoices(w,id)[0];
 return !!choice&&selectEvolutionDonor(w,id,choice.family,choice.body);
}

// Condition only the QA shop's menu draw. Real availability, repeat rules, donor costs and claims still apply.
function matchNodeMenu(w:World,node:NonNullable<ReturnType<typeof pendingBuildChoice>>,wanted:BuildCardId){
 if(node.offers.includes(wanted))return;
 const state=w.expedition,build=state.build!;
 for(let trial=0;trial<256;trial++){
  const probe={...node,offers:[] as BuildCardId[]};
  let randomState=Math.imul(trial+1,2654435761)>>>0;
  const random=()=>((randomState=(Math.imul(randomState,1664525)+1013904223)>>>0)/4294967296);
  const swarm=state.zergSwarm;
  const shadow={...state,build:{...build,milestones:build.milestones.map(m=>m===node?probe:m)},
   zergSwarm:swarm?{...swarm,rng:{...swarm.rng,offers:randomState}}:swarm};
  prepareBuildChoices(shadow,random,id=>buildRuntimeReady(w,id));
  if(probe.offers.includes(wanted)){node.offers=probe.offers;return;}
 }
 throw Error('No legal matched shop draw at '+node.id+' for '+wanted);
}

function nodes(w:World,index:number,exactOrange?:BuildCardId,preferredNodes:BuildCardId[]=[],matchedNodes?:BuildCardId[]){
 let node=pendingBuildChoice(w);
 while(node){
  const wanted=node.at<=9?matchedNodes?.[node.at/3-1]:undefined;
  if(wanted)matchNodeMenu(w,node,wanted);
  const options=node.offers,preferred=node.at===12?index%3:0;
  const required=wanted??(node.at===12?exactOrange:undefined);
  const ordered=required?options.filter(id=>id===required):[...options.slice(preferred),...options.slice(0,preferred)];
  if(node.at!==12)ordered.sort((a,b)=>{const priority=(id:BuildCardId)=>{const i=preferredNodes.indexOf(id);return i<0?Infinity:i;};return priority(a)-priority(b);});
  assert.ok(ordered.some(id=>chooseTarget(w,id)&&w.claimBuildChoice(node!.id,w.expedition.shopRevision,id,[...w.heroes.keys()][0])),'Unclaimable node '+options.join('/'));
  node=pendingBuildChoice(w);
 }
}

export function formed(w:World,b:BuildBranch,variant:number,points:number,study:StudySetup={}){
 const race=raceOf(b);
 w.entities.clear();w.expedition.ledger=[];w.pods=[];w.expedition.zerglingPairs=[];
 const families=study.families??rosters[race];
 w.expedition.familySlots=[...families];
 if(study.initializeArmy){w.stage=study.stage??16;study.initializeArmy(w,families);}
 for(const [i,family] of families.entries())for(let j=0;j<(study.seats?.[i]??2);j++){
  const u=w.addFamilyMember(family,{x:(i-2)*1.7,z:(j-1)*1.5},study.memberRanks?.[i]??study.memberRank??5);
  if(family==='tank'){u.mode=u.desiredMode='siege';w.refreshStats(u);}
 }
 const starterHero=study.startingHero??hero[race];
 for(let rank=1;rank<=(study.heroRank??3);rank++)assert.ok(w.acquireHero(starterHero));
 const h=w.heroEntity(starterHero)!;assert.equal(h.rank,study.heroRank??3);h.x=0;h.z=-2;w.refreshStats(h,true);
 w.stage=study.stage??16;w.wallet={minerals:10000,gas:10000};w.endStage();
 w.rewardRound='random';w.expedition.developmentBought=true;
 let minerals=0,gas=0;
 for(const id of (study.cards??route(b)).slice(0,points)){
  const offer=terranShelf(w,id);offer.discount=0;offer.minerals=offer.baseMinerals;offer.gas=offer.baseGas;
  const before={...w.wallet};assert.ok(chooseTarget(w,id)&&w.purchaseShopOffer(w.draftWindowKey,offer.offerId),id);
  minerals+=before.minerals-w.wallet.minerals;gas+=before.gas-w.wallet.gas;
  nodes(w,variant,study.exactOrange,study.preferredNodes,study.matchedNodes);
 }
 assert.equal(w.expedition.build?.main??null,points?b:null);
 const budgets:Record<number,number[]>={0:[0,0],3:[190,20],6:[480,90],9:[945,250],12:[1235,320]};
 assert.deepEqual([minerals,gas],budgets[points]);
 if(points===12)assert.ok(w.expedition.build?.orange,b+' missing ultimate');
 if(points===12&&study.exactOrange)assert.equal(w.expedition.build?.orange,study.exactOrange);
 study.afterDeck?.(w);
 w.wallet={minerals:0,gas:0};
 return {minerals,gas,orange:w.expedition.build?.orange};
}

export type Field='single'|'crowd'|'air'|'pressure';
export function fight(b:BuildBranch,seed:number,variant:number,field:Field,points:number,study:StudySetup={}){
 const combatSeconds=study.seconds??120;
 const race=raceOf(b),w=new World({race,seed,terrain:new FlatTerrain(),obstacles:[],waves:false,equipmentAccount:newEquipmentAccount(seed)});
 study.equip?.(w);
 assert.ok(w.start());w.missions.enabled=w.encounters.enabled=false;
 for(const group of w.expedition.building!.groups)group.enabled=false;
 const deck=formed(w,b,variant,points,study);
 const training=study.training;
 if(study.initializeArmy)for(const group of w.expedition.building!.groups)
  group.enabled=!!training?.enabled&&group.kind==='hatchery'&&group.outputs.includes(training.family);
 w.phase='battle';w.paused=false;w.time=w.stageElapsed=w.tick=0;w.anchor.x=w.anchor.z=0;
 for(const u of w.allies()){u.hp=u.maxHp;u.shield=u.maxShield??0;u.weaponCooldown=0;u.attackTarget=u.pendingTarget=null;}
 // Shop draws depend on branch prerequisites. Reset the battlefield stream after the purchase fixture.
 const snap=w.captureRun();snap.state.rngState=seed;w.restoreRun(snap);w.paused=false;
 if(training?.enabled){
  // Isolate the value of the trained force. Keep the real order, flight, opening,
  // receipt and body. Extra pod guards would become unbudgeted damage targets.
  const ordinaryLanding=w.trySpawnPod.bind(w);
  w.trySpawnPod=(type,position,jobId,quantity,free)=>{
   if(type!==training.family||!jobId)return ordinaryLanding(type,position,jobId,quantity,free);
   const pod=ordinaryLanding(type,{x:0,z:-5},jobId,quantity,free);
   if(pod)pod.guardTypes=[];
   return pod;
  };
 }
 if(combatSeconds>120)Object.defineProperty(w,'duration',{get:()=>combatSeconds+10});
 const slots=field==='single'?1:12;
 const targetIds:number[]=[];
 function spawn(i:number,t:number){
  const type=field==='single'?'ultralisk':field==='air'?'mutalisk':field==='pressure'?(['ultralisk','hydralisk','roach','ravager'] as const)[i%4]:(['hydralisk','roach','zergling'] as const)[i%3];
  const unit=w.addUnit(type,'zerg',field==='single'?0:(i%4-1.5)*2.2,field==='single'?7:6+Math.floor(i/4)*2.2);
  if(field==='pressure'){
   const pressureAge=Math.min(t,study.pressureCapSeconds??Infinity);
   unit.weaponDamage*=1+Math.floor(pressureAge/30)*.25;
  }else{
   unit.hp=unit.maxHp=field==='single'?500000:(study.groupHp??1000);unit.armor=field==='single'?10:3;
   unit.moveSpeed=unit.weaponDamage=0;unit.stoppedUntil=unit.nextShotAt=combatSeconds+10;
   if(field==='single')unit.enemyTier='boss';
  }
  targetIds[i]=unit.id;
 }
 for(let i=0;i<slots;i++)spawn(i,0);
 w.hash.rebuild(w.entities.values());
 const maxDefense=()=>w.allies().filter(u=>u.heroId||!u.temporary&&w.expedition.familySlots.some(f=>w.familyBodies(f).some(a=>a.id===u.id))).reduce((s,u)=>s+Math.max(0,u.hp)+(u.shield??0),0);
 const initial=maxDefense();let damage=0,tail=0,healed=0,replacements=0,defenseIntegral=0;
 const watched=study.trackHeroLoss?w.heroEntity(hero[race]):undefined;
 let heroLoss:{at:number;hp:number;shield:number;paidCard:string|null;paid:number}|null=null;
 let tailHeroDamage=0;
 let firstDelivery:number|null=null,peakSeats=0;
 const sources:Record<string,number>={};let shield=0,first=0;
 observeWorld(w,(id,kind,n)=>{
  if(kind==='damage'){
   damage+=n;
   if(w.time>combatSeconds-30+1e-8){tail+=n;if(watched&&id===hero[race])tailHeroDamage+=n;}
   if(study.detailed){sources[id]=(sources[id]??0)+n;if(w.time<=30+1e-8)first+=n;}
  }
  if(kind==='healed')healed+=n;
  if(kind==='shieldRestored')shield+=n;
 });
 for(let step=0;step<combatSeconds*60&&w.phase==='battle';step++){
  const previousHp=watched?.hp??0,previousShield=watched?.shield??0;
  w.step();
  if(watched&&!heroLoss&&previousHp>0&&watched.hp<=0){
   const paid=w.expedition.psionic?.log.filter(e=>e.source===watched.id&&e.target===watched.id
    &&Math.abs(e.at-w.time)<1e-7&&['G02','B01','P02'].includes(e.id)&&Math.abs(e.amount-previousHp)<.01).at(-1);
   heroLoss={at:round(w.time),hp:round(previousHp),shield:round(previousShield),paidCard:paid?.id??null,paid:round(paid?.amount??0)};
  }
  if((step+1)%60===0){
   defenseIntegral+=maxDefense()/initial;
   if(training){const seats=w.familySeatCount(training.family);peakSeats=Math.max(peakSeats,seats);if(seats>0)firstDelivery??=round(w.time);}
  }
  if(w.phase!=='battle')break;
  for(let i=0;i<slots;i++)if((w.entities.get(targetIds[i])?.hp??0)<=0){replacements++;spawn(i,w.time);}
 }
 const finalPhase=w.phase as World['phase']; // step() can end the battle.
 const wiped=finalPhase==='lost';
 assert.ok(wiped||Math.abs(w.time-combatSeconds)<.02,'Unexpected early stage exit '+finalPhase+' '+w.time);
 assert.ok([damage,tail,healed,initial].every(Number.isFinite)&&initial>0);
 const {plague,evolution,psionic,unity,archaeology}=w.expedition;
 const orangeClock=!deck.orange?null:plague?plague.active/60:evolution?evolution.orangeClock:
  psionic?psionic.active-(psionic.clocks.orangeAcquired??0):unity?unity.active-(unity.orangeAt??0):
  archaeology?archaeology.active-archaeology.orangeAt:null;
 return {b,seed,field,points,...deck,seconds:round(w.time),wiped,dps:round(damage/combatSeconds),tailDps:round(tail/30),
  hpTimePct:round(100*defenseIntegral/combatSeconds),kills:replacements,healed:round(healed),
  ...(study.detailed?{firstDps:round(first/30),shield:round(shield),baseHeroPct:round(100*(sources[hero[race]]??0)/Math.max(1,damage)),
   orangeClock:orangeClock===null?null:round(orangeClock),plagueTransfers:plague?.totals.B01??null,
   nodes:w.expedition.build?.milestones.map(m=>m.claimed)??[],
   sources:Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,round(v)]))}:{}),
  ...(watched?{heroLoss,heroAliveAtEnd:watched.hp>0,tailHeroDps:round(tailHeroDamage/30)}:{}),
  ...(training?{trainingFamily:training.family,firstDelivery,peakSeats,trainedDamage:round(sources[training.family]??0),
   orders:w.expedition.ledger.filter(j=>j.family===training.family).length}: {})};
}

interface ShopAudit {shelves:number;offered:number;affordable:number;bought:number;lockAt:number|null}
function shop(b:BuildBranch,variant:number,w:World,decide:()=>void,study:StudySetup={},audit?:ShopAudit){
 const ids=study.cards??route(b);
 const asCard=(r:ExpeditionReward)=>'cardId' in r.expeditionEffect?r.expeditionEffect.cardId as BuildCardId:undefined;
 const score=(r:ExpeditionReward)=>{
  const id=asCard(r);
  if(id){if(study.skipBuildCards||buildCardBranch(id)!==b)return -1;
   const i=ids.indexOf(id);return (i<0?250:350-i)-(buildCardRank(w.expedition,id)>0?70:0);}
  return r.expeditionEffect.kind==='resource'?500:r.expeditionEffect.kind==='hero'?220:r.expeditionEffect.kind==='elite'?110:20;
 };
 for(let shelf=0;shelf<3;shelf++){
  if(audit&&!w.expedition.build?.main){
   audit.shelves++;
   for(const r of w.rewards as ExpeditionReward[]){
    const id=asCard(r);if(!id||buildCardBranch(id)!==b)continue;
    audit.offered++;
    if(r.minerals<=w.wallet.minerals&&r.gas<=w.wallet.gas)audit.affordable++;
   }
  }
  for(const r of [...w.rewards as ExpeditionReward[]].sort((a,c)=>score(c)-score(a))){
   const id=asCard(r);
   if(score(r)<0||!w.canChooseReward(r)||id&&!chooseTarget(w,id))continue;
   const e=r.expeditionEffect,elite=e.kind==='elite'?w.eliteVariants(e.family)[0]?.id:undefined;
   const unlocked=!w.expedition.build?.main;
   if(w.purchaseShopOffer(w.draftWindowKey,r.offerId,w.expedition.shopRevision,elite)){
    if(audit&&unlocked&&id){
     audit.bought++;
     if(w.expedition.build?.main===b)audit.lockAt=w.stage;
    }
    if(w.expedition.pendingShopSupply){
     const wanted=study.families??rosters[raceOf(b)];
     const retire=[...w.expedition.familySlots].filter(f=>!wanted.includes(f)).sort((a,c)=>w.familySeatCount(a)-w.familySeatCount(c))[0];
     if(e.kind==='supply'&&wanted.includes(e.family)&&retire)assert.ok(w.confirmShopSupply(retire));
     else w.cancelShopSupply();
    }
    nodes(w,variant,study.exactOrange);decide();
   }
  }
  if(shelf===2||w.wallet.minerals<w.rerollCost()+90||!w.refreshOffers())break;
 }
}
export function campaign(b:BuildBranch,seed:number,variant:number,prepared:boolean,study:StudySetup={},startingPoints=12){
 const race=raceOf(b),map=chooseCampaignMap(seed),w=new World({race,seed,waves:true,difficulty:study.difficulty??'normal',terrain:campaignTerrain(map),endlessTerrain:new FlatTerrain(),obstacles:[],equipmentAccount:newEquipmentAccount(seed)});
 assert.ok(w.configureCampaign(map));const build=BUILDS.find(x=>x.id===({terran:'siege',zerg:'swarm',protoss:'shield'}[race]))!;
 study.equip?.(w);w.setDevelopmentTarget(build.actions[0]);assert.ok(w.start());
 if(prepared){
  formed(w,b,variant,startingPoints,study);
  const snap=w.captureRun();snap.state.rngState=seed;w.restoreRun(snap);w.paused=false;
  assert.ok(w.finishIntermission());assert.equal(w.stage,17);
 }
 const audit:ShopAudit={shelves:0,offered:0,affordable:0,bought:0,lockAt:null};
 const control=createCampaignController(w,build,undefined,{prioritizeExpansionHives:study.difficulty==='hell',configureProduction:study.configureProduction,shop:(world,decide)=>shop(b,variant,world,decide,study,study.detailed?audit:undefined)});
 control.configure();
 const training=study.training;
 let firstDelivery:number|null=null,peakSeats=0,trainedDamage=0;
 if(training)observeWorld(w,(id,kind,amount)=>{if(kind==='damage'&&id===training.family)trainedDamage+=amount;});
 const crossingRoute=[[-12,42],[-12,20],[0,20],[0,10],[-12,10],[-12,-10],[0,-10],[0,-20],[-12,-20],[-12,-42],[0,-42],[0,-50]];
 let steps=0,idle=0,lockStage:number|null=null,crossingId='',waypoint=0;
 const limit=60*3000;
 while(w.phase!=='won'&&w.phase!=='lost'&&steps<limit){
  control.decisions();nodes(w,variant,study.exactOrange);
  if(w.starship.account.tutorial?.status==='invited')chooseTutorial(w,false);
  const loot=w.expedition.pendingTalentLoot;
  if(loot)assert.ok(loot.offers.some(r=>w.claimTalentLoot(loot.receipt,r.offerId,r.expeditionEffect.kind==='elite'?w.eliteVariants(r.expeditionEffect.family)[0]?.id:undefined)),'Talent loot');
  const special=w.specialStages.active;
  if(special&&special.phase!=='active'){
   if(special.result){if(special.kind==='crossing'&&w.time>=600)collectSpecialRewards(w);quitSpecialStage(w);}else markSpecialReady(w);
  }
  if(w.phase==='reward')control.intermission();
  if(w.expedition.build?.main){assert.equal(w.expedition.build.main,b);lockStage??=w.stage;}
  const currentPhase=w.phase as World['phase']; // Decisions and intermission can change it.
  if(currentPhase!=='battle'){assert.ok(currentPhase==='won'||currentPhase==='lost','Unresolved phase '+currentPhase);continue;}
  if(steps%15===0){
   if(w.time>=600&&special?.kind==='crossing'&&special.phase==='active'){
    if(crossingId!==special.id){crossingId=special.id;waypoint=0;}
    while(waypoint<crossingRoute.length-1&&Math.hypot(w.anchor.x-crossingRoute[waypoint][0],w.anchor.z-crossingRoute[waypoint][1])<1)waypoint++;
    const [x,z]=crossingRoute[waypoint];
    if(!w.order||w.order.point.x!==x||w.order.point.z!==z)w.issueMove({x,z});
   }else control.think();
  }
  const tick=w.tick,specialBefore=w.specialStages.active;w.step();steps++;
  if(training&&steps%60===0){
   const seats=w.familySeatCount(training.family);
   peakSeats=Math.max(peakSeats,seats);
   if(seats>0)firstDelivery??=round(w.time);
  }
  // A dodge challenge advances its own clock and may restore the campaign tick on its final step.
  idle=w.tick===tick&&!specialBefore&&!w.specialStages.active&&w.phase==='battle'?idle+1:0;
  if(idle>10)throw Error(JSON.stringify({stage:w.stage,time:w.time,phase:w.phase,paused:w.paused,ui:w.interfacePaused,elite:w.eliteChoice,rights:w.eliteRescueChoice,receipt:w.expedition.pendingReceipt,elites:w.pendingElites,decision:w.requiresPlayerDecision,tutorial:w.starship.account.tutorial?.status}));
 }
 assert.equal(Object.keys(w.runConfig?.frozenTalents.levels??{}).length,0);
 const boss=w.entities.get(w.campaign18Runtime?.finalBossId??-1);
 return {b,seed,field:prepared?'final':'campaign',stage:w.stage,seconds:round(w.time),won:w.phase==='won',phase:w.phase,
  locked:!!w.expedition.build?.main,lockStage,orange:w.expedition.build?.orange,bossKilled:w.campaign18Runtime?.finalBossKilled??false,capped:steps>=limit,
  special:w.specialStages.active?.kind??null,stageElapsed:round(w.stageElapsed),hiveHP:w.hive?.hp??null,
  hivePct:w.stage===18&&w.hive?round(100*Math.max(0,w.hive.hp)/w.hive.maxHp):null,
  bossPct:w.campaign18Runtime?.finalBossKilled?0:boss?round(100*Math.max(0,boss.hp)/boss.maxHp):null,
  ...(training?{trainingFamily:training.family,firstDelivery,peakSeats,trainedDamage:round(trainedDamage),
   orders:w.expedition.ledger.filter(j=>j.family===training.family&&j.facilityIds.length>0&&j.passengers.some(p=>!p.source)).length}:{}),
  ...(study.detailed?{shop:audit,difficulty:w.difficulty,stageLimit:w.config.durationSeconds,expansionHives:w.expansionHives.size,
   fighters:w.allies().filter(u=>u.hp>0&&hasCombatPotential(w,u)).length}: {})};
}

if(process.argv[1]&&path.basename(process.argv[1])==='qa-nine-branches.mts'&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
const [mode='all',branchFilter='all',seedList='7,271,89241',out='reports/local/nine-branches-1130']=process.argv.slice(2);
assert.ok(['decks','arena','pressure','campaign','censored','final','all'].includes(mode));
const seeds=seedList.split(',').map(Number);assert.ok(seeds.length&&seeds.every(Number.isSafeInteger));
const branches=(Object.keys(prefixes) as BuildBranch[]).filter(b=>branchFilter==='all'||branchFilter.split(',').includes(b));
assert.ok(branches.length);fs.mkdirSync(out,{recursive:true});
for(const b of branches)for(const seed of seeds){
 const variant=Math.max(0,[7,271,89241].indexOf(seed));
 if(mode==='decks'){
  const w=new World({race:raceOf(b),seed,terrain:new FlatTerrain(),obstacles:[],waves:false,equipmentAccount:newEquipmentAccount(seed)});
  assert.ok(w.start());console.log(b,seed,formed(w,b,variant,12));continue;
 }
 const emit=(row:object,tag:string)=>{fs.writeFileSync(path.join(out,[b,seed,tag].join('_')+'.json'),JSON.stringify(row));console.log(JSON.stringify(row));};
 if(mode==='pressure')emit(fight(b,seed,variant,'pressure',12),'pressure12');
 if(mode==='all'||mode==='arena'){
  if(['armed','zerg-swarm','protoss-psionic'].includes(b))for(const field of ['single','crowd'] as const)emit(fight(b,seed,variant,field,0),field+'0');
  for(const [field,n] of [['single',3],['single',12],['crowd',12],['air',12],['pressure',12]] as const)emit(fight(b,seed,variant,field,n),field+n);
 }
 if(mode==='all'||mode==='campaign')emit(campaign(b,seed,variant,false),'campaign');
 if(mode==='censored'&&JSON.parse(fs.readFileSync(path.join(out,[b,seed,'campaign'].join('_')+'.json'),'utf8')).capped)emit(campaign(b,seed,variant,false),'campaign');
 if(mode==='all'||mode==='final')emit(campaign(b,seed,variant,true),'final');
}
}
