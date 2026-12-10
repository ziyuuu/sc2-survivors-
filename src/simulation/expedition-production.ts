import {combatOrangeValue} from '../data/orange-combat-growth';
import {ancientArrival} from './combat/archaeology-defense';
import {memberArrived} from './combat/unity-roster';

import {consumeFeed} from './progression/evolution-acquisition';
import {value as evoValue} from './combat/evolution-state';
import {maturity} from './combat/evolution-state';
import {inheritEvolution} from './combat/evolution-members';
import {reconcileDoomsdayRefits,completeDoomsdayRefit,bindDoomsdayBodyOrder} from './combat/doomsday-refits';
import {isExperience} from './zerg-encounters';
import {rememberZergSixSeat} from './combat/zerg-six';
import {armedOrderSeconds} from './combat/armed-procs';
import {availableNewBodies,doomsdayOrderFactor} from './combat/doomsday-roster';
import {guided,guidedProductionQuota,guidedProductionCreated,guidedTrainingSeconds,guidedAllows} from './tutorial/guided';
import {armedFormalReservations,armedTrainingSeconds} from './combat/armed-support';
import {PLAYER_BANELING} from '../data/player-unit-adaptations';
import {retireEquipmentFamily} from './starship/lifecycle';
import {equipmentRecruitRank,directionMatches} from './starship/eligibility';
import {equipmentPaidDelivery,equipmentRescuedMember} from './starship/members';
import {activeEquipmentEffects} from './starship/modules';
import {absorbReaper} from './combat/terran-elite-runtime';
import {joinPair,passengerReservation,pairFor} from './zerg-brood';
import type {World} from './world';
import type {Point,Pod,Entity} from './types';
import {swarmHighest,swarmProductionFactor,swarmRank} from './combat/zerg-swarm-state';
import {swarmFormalBorn} from './combat/zerg-swarm-spawn';
import {SC2_UNITS,type UnitType} from '../data/sc2-units';
import {FAMILY_REQUIREMENTS,HEAVY_FAMILIES,PRODUCTION_LINES,familyLine,freeDevelopmentAndProduction,productionRecipe,type ProductionLineId} from '../data/expedition-buildings';
import {familyRace,inheritedRank,type FamilyId} from '../data/races';
import type {TacticalDirection,TacticalPlan,DeliveryPassenger} from './expedition-state';
import {ELITES} from '../data/elites';
import {activeGroupOutputs,canProduce,setGroupOutputs} from './building/rules';
import {productionGroups,worldBuildingContext,syncBuildingViews,syncBuildingWindow} from './building/expedition';
import {deliveryJobs,deliveryJob,deliveryChanged,productionGroupJob,facilityTraining} from './production-queries';

export function availableFamily(w:World,f:FamilyId):f is UnitType {
 const s=w.expedition,productionStage=w.phase==='reward'?w.stage+1:w.stage,b=s?.building;if(b)b.tech=s.tech;
 return !s?.evolution?.banned.includes(f)&&!!b&&f in SC2_UNITS&&familyRace(f)===s.race&&FAMILY_REQUIREMENTS[f].every(id=>(s.tech[id]??0)>0)&&productionGroups(s).some(g=>canProduce(b,g,f,productionStage));
}
export function setOutputs(w:World,line:ProductionLineId,outputs:FamilyId[]){
 const s=w.expedition,b=worldBuildingContext(w),group=productionGroups(s).find(g=>g.kind!=='hatchery'&&g.kind!=='crystal'&&g.line===line);
 if(outputs.some(f=>s.evolution?.banned.includes(f))||!b||!group||!['menu','reward'].includes(w.phase)||!setGroupOutputs(b,group.id,outputs).ok)return false;
 for(const f of outputs){group.enabledFamilies??={};group.enabledFamilies[f]??=true;}
 syncBuildingWindow(s,b);w.changed();return true;
}
export function setEnabled(w:World,f:FamilyId,on:boolean){
 const s=w.expedition,b=worldBuildingContext(w),groups=productionGroups(s).filter(g=>g.outputs.includes(f));if(!b||!groups.length||!['menu','reward','battle'].includes(w.phase))return false;
 for(const g of groups){g.enabledFamilies??={};g.enabledFamilies[f]=on;if(on)g.enabled=true;else if(!g.outputs.some(f=>g.enabledFamilies?.[f]!==false))g.enabled=false;}
 b.revision++;syncBuildingWindow(s,b);w.changed();return true;
}
/** Evolution is a quoted purchase. The old free line-assignment API is intentionally closed. */
export function assignHatchery(_w:World,_id:number,_line:ProductionLineId){return false;}
export function paidReservations(w:World,f:UnitType){let n=0;for(const j of deliveryJobs(w))if(j.family===f)for(const p of j.passengers)if(p.status==='waiting')n+=passengerReservation(p,w);for(const c of w.expedition.credits[f]??[])n+=c.rank-1;return n+armedFormalReservations(w,f)*w.soldierCap(f);}
export function validTacticalTarget(w:World,f:FamilyId,plan:TacticalPlan){const u=w.entities.get(plan.targetEntityId);return !!u&&u.bornAt===plan.targetGeneration&&u.team==='player'&&u.unitType===f&&u.hp>0&&!u.heroId&&!u.eliteId&&!u.temporary&&u.rank>=5&&(u.tacticalTier??0)<5&&!(u.lastStandUntil&&u.lastStandUntil>w.time);}
export function tacticalReservations(w:World,f:FamilyId){let n=0;for(const j of deliveryJobs(w))if(j.family===f)for(const p of j.passengers)if(p.status==='waiting'&&p.purpose==='tacticalProgress')n++;return n;}
function waitingReservations(w:World,f:FamilyId){let n=0;for(const j of deliveryJobs(w))if(j.family===f)for(const p of j.passengers)if(p.status==='waiting')n+=passengerReservation(p,w);return n;}
export function waitingBodySeats(w:World,f:FamilyId,width:number){let n=0;for(const j of deliveryJobs(w))if(j.family===f){let bodies=0;for(const p of j.passengers)if(p.status==='waiting'&&p.purpose==='body')bodies++;n+=bodies/width;}return n;}
export function setTacticalPlan(w:World,f:FamilyId,targetId:number,direction:TacticalDirection,enabled=true){const s=w.expedition,u=w.entities.get(targetId),current=s?.tacticalPlans[f];
 if(!s||w.phase!=='reward'||!w.talent('star_warrior')||!s.familySlots.includes(f)||!u||u.unitType!==f||!['assault','guard','mobility'].includes(direction)||!validTacticalTarget(w,f,{targetEntityId:targetId,targetGeneration:u.bornAt,direction,bank:0,enabled})||u.tacticalDirection&&u.tacticalDirection!==direction)return false;
 if(current&&(current.bank>0||tacticalReservations(w,f)>0)&&(current.targetEntityId!==targetId||current.direction!==direction))return false;
 s.tacticalPlans[f]={targetEntityId:targetId,targetGeneration:u.bornAt,direction,bank:current?.targetEntityId===targetId&&current.direction===direction?current.bank:0,enabled};w.changed();return true;
}
export function setTacticalEnabled(w:World,f:FamilyId,enabled:boolean){const plan=w.expedition?.tacticalPlans[f];if(!plan||!['reward','battle'].includes(w.phase))return false;plan.enabled=enabled;w.changed();return true;}
export function previewTacticalCancellation(w:World,f:FamilyId){const plan=w.expedition?.tacticalPlans[f];if(!plan)return null;let minerals=0,gas=0,lost=0;for(const j of deliveryJobs(w))if(j.family===f)for(const p of j.passengers)if(p.status==='waiting'&&p.purpose==='tacticalProgress'&&p.targetEntityId===plan.targetEntityId&&p.targetGeneration===plan.targetGeneration){if(j.state==='training'||j.state==='awaiting'){minerals+=p.paid.minerals;gas+=p.paid.gas;}else lost++;}return {family:f,revision:w.revision,refund:{minerals,gas},lost,bank:plan.bank};}
export function cancelTacticalPlan(w:World,f:FamilyId,expectedRevision:number){const preview=previewTacticalCancellation(w,f);if(!preview||preview.revision!==expectedRevision)return false;const s=w.expedition;
 for(const j of deliveryJobs(w))if(j.family===f){for(const [index,p] of j.passengers.entries())if(p.status==='waiting'&&p.purpose==='tacticalProgress'){if(j.state==='training'||j.state==='awaiting'){p.status='refunded';w.wallet.minerals+=p.paid.minerals;w.wallet.gas+=p.paid.gas;s.refunds.minerals+=p.paid.minerals;s.refunds.gas+=p.paid.gas;}else {p.status='lost';const pod=w.pods.find(pod=>pod.id===j.podId);if(pod?.passengers[index])pod.passengers[index].status='lost';}if(j.passengers.every(passenger=>passenger.status!=='waiting'))j.state='settled';}deliveryChanged(w,j);}
 delete s.tacticalPlans[f];w.changed();return true;
}
function reconcileTacticalPlans(w:World){const s=w.expedition;
 for(const [f,plan] of Object.entries(s.tacticalPlans) as [FamilyId,TacticalPlan][])if(!validTacticalTarget(w,f,plan))cancelTacticalPlan(w,f,w.revision);
}
function sixthFamilyTime(w:World,f:UnitType,purpose:DeliveryPassenger['purpose']){
 return purpose==='body'&&w.expedition.familySlots[5]===f&&swarmRank(w.expedition.zergSwarm,'O02')
  ?combatOrangeValue(w.expedition.build,'ZSW-O02'):1;
}
export function productionQuote(w:World,f:UnitType,purpose:DeliveryPassenger['purpose']='body'){
 if(f==='evolution_queen'||f==='evolution_xenomorph'){const stage=w.expedition.evolution?maturity(w.expedition.evolution,f==='evolution_queen'?'O01':'O03'):1;return {seconds:(f==='evolution_queen'?100:70)-10*stage,baseSeconds:(f==='evolution_queen'?100:70)-10*stage,minerals:0,gas:0};}
 const recipe=productionRecipe(f),s=w.expedition;
 if(!recipe)throw Error('Unverified production recipe');
 const free=freeDevelopmentAndProduction(s.race,!!guided(w));
 const discount=free?0:activeEquipmentEffects(w)
  .filter(e=>(e.key==='recruit_discount'||purpose==='rankTraining'&&e.key==='rank_discount')&&directionMatches(e.binding,f))
  .reduce((total,e)=>total+e.values[0],0);
 const factor=Math.max(0,1-.1*w.talent('permanent_discount')-discount);
 const amount=(base:number)=>!free&&base?Math.max(1,Math.ceil(base*factor)):0;
 const baseSeconds=f==='baneling'?PLAYER_BANELING.productionSeconds:recipe.productionTime;
 const seconds=baseSeconds*(1-Math.min(.25,s.cardTotals['production.'+f]??0))*swarmProductionFactor(s.zergSwarm)*sixthFamilyTime(w,f,purpose);
 return {minerals:amount(recipe.mineralCost),gas:amount(recipe.gasCost),seconds,baseSeconds};
}
export function updateExpeditionProduction(w:World,dt:number,automatic=true){const s=w.expedition!;
 reconcileTacticalPlans(w);reconcileDoomsdayRefits(w,automatic);
 if(s.zergSwarm?.delivery&&deliveryJob(w,s.zergSwarm.delivery.job)?.state!=='awaiting')delete s.zergSwarm.delivery;
 for(const delivery of [...s.pendingFreeDeliveries])if(w.time>=delivery.retryAt){if(w.trySpawnPod(delivery.family,undefined,delivery.jobId,1,true))s.pendingFreeDeliveries=s.pendingFreeDeliveries.filter(d=>d!==delivery);else delivery.retryAt=w.time+1;}
 for(const j of deliveryJobs(w)){if(j.state==='risk'){const p=w.pods.find(p=>p.id===j.podId);if(p){p.passengers.forEach((passenger,i)=>{if(j.passengers[i].status==='waiting'&&passenger.status!=='waiting'){j.passengers[i].status=passenger.status;j.passengers[i].entityId=passenger.entityId;}});if(!j.passengers.some(p=>p.status==='waiting'))j.state='settled';}}
  if(j.state==='training'){j.remaining=Math.max(0,j.remaining-dt);if(j.remaining<=1e-8)j.state='awaiting';}
  if(j.passengers[0]?.purpose==='evolution-feed'){
   if(j.state==='awaiting'&&w.familySeatCount(j.family)<w.familyMemberCap(j.family)){
    for(const p of j.passengers)p.purpose='body';
   }else{
   if(j.state==='awaiting'&&s.evolution&&(s.evolution.feedTime[j.family]??0)>=evoValue(s.evolution,'N02',45,36,30)&&consumeFeed(w,j.family,j.id)){for(const p of j.passengers)p.status='released';j.state='settled';}
   deliveryChanged(w,j);continue;
   }
  }
  if(j.state==='awaiting'&&!j.refit&&swarmFastDelivery(w,j)){deliveryChanged(w,j);continue;}
  if(j.refit){if(j.state==='awaiting')completeDoomsdayRefit(w,j);deliveryChanged(w,j);continue;}
  if(j.state==='awaiting'&&w.time>=(j.landingRetryAt??0)){const p=w.trySpawnPod(j.family as UnitType,undefined,j.id,j.passengers.length);if(p){j.podId=p.id;j.state='risk';w.stats.produced+=j.passengers.length;}else j.landingRetryAt=w.time+1;}
  deliveryChanged(w,j);
 }
 if(!automatic||w.phase!=='battle'||w.requiresPlayerDecision)return;
 const b=s.building;if(!b)return;b.tech=s.tech;
 for(const p of productionGroups(s)){
  if(!activeGroupOutputs(p).length||productionGroupJob(w,p))continue;
  const facilities=s.facilities.filter(f=>p.ids.includes(f.id)&&!facilityTraining(w,f.id));if(!facilities.length)continue;
  for(let i=0;i<p.outputs.length;i++){const at=(p.cursor+i)%p.outputs.length,f=p.outputs[at],line=familyLine(f);if(p.enabledFamilies?.[f]===false||!canProduce(b,p,f,w.stage)||!availableFamily(w,f))continue;
   const eligible=facilities;if(!eligible.length)continue;
   const waiting=waitingReservations(w,f),normalCapacity=f==='evolution_queen'||f==='evolution_xenomorph'?w.familyMemberCap(f)-w.familySeatCount(f)-waiting:s.familySlots.includes(f)?w.availableCapacity(f):w.familyMemberCap(f)-waiting,plan=s.tacticalPlans[f],ticket=normalCapacity<=0&&!!plan?.enabled&&validTacticalTarget(w,f,plan),feed=normalCapacity<=0&&!ticket&&!!s.evolution?.ranks['EVO-N02']&&!s.evolution.feedOff[f]&&f!=='evolution_queen'&&w.familySeatCount(f)===3&&!w.pendingElites.some(id=>id.startsWith(f+'.'))&&!s.ledger.some(j=>j.family===f&&j.state!=='settled'),capacity=feed?1:ticket?5-plan!.bank-tacticalReservations(w,f):normalCapacity;
   // This common duration excludes the sixth-family body discount. Each paid seat applies it below.
   const width=f==='zergling'?2:1,quote=productionQuote(w,f,'rankTraining'),bodySeats=availableNewBodies(w,f),seats:{purpose:DeliveryPassenger['purpose'];quote:ReturnType<typeof productionQuote>}[]=[];let minerals=0,gas=0;
   for(let seat=0;seat<Math.min(guidedProductionQuota(w,p.id),capacity,eligible.length,(f==='evolution_queen'||f==='evolution_xenomorph')?1:Infinity);seat++){const purpose:DeliveryPassenger['purpose']=feed?'evolution-feed':ticket?'tacticalProgress':seat<bodySeats?'body':'rankTraining',price=productionQuote(w,f,purpose);if(minerals+price.minerals*width>w.wallet.minerals+1e-8||gas+price.gas*width>w.wallet.gas+1e-8)break;seats.push({purpose,quote:price});minerals+=price.minerals*width;gas+=price.gas*width;}const count=seats.length;if(!count)continue;
   const participants=eligible.slice(0,count),id=w.nextJob++;w.wallet.minerals-=minerals;w.wallet.gas-=gas;w.economyTotals.production.minerals+=minerals;w.economyTotals.production.gas+=gas;
   const passengers:DeliveryPassenger[]=[];
   for(let seat=0;seat<count;seat++)for(let half=0;half<(ticket?1:width);half++)passengers.push({paid:{minerals:seats[seat].quote.minerals*(ticket?width:1),gas:seats[seat].quote.gas*(ticket?width:1)},status:'waiting',entityId:null,purpose:seats[seat].purpose,...(!ticket&&width===2?{pairId:`paid:${id}:${seat}`,pairHalf:half as 0|1}:{}),...(ticket?{targetEntityId:plan!.targetEntityId,targetGeneration:plan!.targetGeneration,tacticalTierAtOrder:w.entities.get(plan!.targetEntityId)?.tacticalTier??0,direction:plan!.direction}:{})});
   const seconds=guidedTrainingSeconds(w,armedOrderSeconds(w,quote.seconds,quote.baseSeconds));
   const workFactors=seats.map((seat,i)=>seat.purpose==='evolution-feed'?1:doomsdayOrderFactor(w,f,seat.purpose,i)*sixthFamilyTime(w,f,seat.purpose)),factors=[...new Set(workFactors)];
   for(const [groupIndex,factor] of factors.entries()){
    const indexes=seats.flatMap((seat,i)=>workFactors[i]===factor?[i]:[]),jobId=groupIndex?w.nextJob++:id;
    s.ledger.push({id:jobId,producerId:p.id,family:f,line,facilityIds:indexes.map(i=>participants[i].id),remaining:seconds*factor,state:'training',podId:null,passengers:passengers.filter((_,i)=>indexes.includes(Math.floor(i/(ticket?1:width))))});
    bindDoomsdayBodyOrder(w,s.ledger.at(-1)!);guidedProductionCreated(w,p.id,jobId);
   }
   p.cursor=(at+1)%p.outputs.length;syncBuildingViews(s,b);w.stats.started+=passengers.length;w.changed();break;
  }
 }
}
export function receiptNeeded(w:World,p:Pod,index:number){const s=w.expedition!;if(s.familySlots.includes(p.unitType))return false;if(s.familySlots.length<w.squadCap()){s.familySlots.push(p.unitType);w.changed();return false;}if(!s.pendingReceipt){s.pendingReceipt={id:`${p.jobId}:${p.id}:${index}`,podId:p.id,passengerIndex:index,family:p.unitType,readyTick:w.tick};w.changed();}return true;}
function validRequest(w:World,id:string){const s=w.expedition,r=s?.pendingReceipt;if(!s||!r||r.id!==id||w.phase!=='battle')return null;const p=w.pods.find(p=>p.id===r.podId),j=deliveryJob(w,p?.jobId);if(!p||!j||p.status!=='opening'||p.hp<=0||p.passengers[r.passengerIndex]?.status!=='waiting'||j.passengers[r.passengerIndex]?.status!=='waiting'||[...w.entities.values()].some(u=>u.owner==='zerg'&&!isExperience(u)&&u.hp>0&&(p.guardianIds.has(u.id)||Math.hypot(u.x-p.x,u.z-p.z)<=6+u.unitRadius)))return null;const position=w.freePosition(p.unitType,p,1.8,4.5);return position?{s,r,p,j,position}:null;}
export function previewReplacement(w:World,id:string,old:FamilyId){const q=validRequest(w,id);if(!q||!q.s.familySlots.includes(old)||old===q.r.family||w.familyBodies(old).some(u=>u.heldBy))return null;
 return {requestId:id,oldFamily:old,newFamily:q.r.family,revision:w.revision,...familyRetirementPreview(w,old),position:q.position};
}
export function familyRetirementPreview(w:World,old:FamilyId){
 const members=w.familyUnits(old),credits=[...members.map(u=>({sourceId:u.id,rank:u.eliteId?1:inheritedRank(u.rank)})),...(w.expedition.credits[old]??[]).map(c=>({sourceId:c.sourceId,rank:inheritedRank(c.rank)}))].sort((a,b)=>b.rank-a.rank||a.sourceId-b.sourceId).slice(0,w.familyMemberCap(old));
 let minerals=0,gas=0,lost=0;for(const j of deliveryJobs(w))if(j.family===old)for(const c of j.passengers.filter(c=>c.status==='waiting')){if(j.state==='training'||j.state==='awaiting'){minerals+=c.paid.minerals;gas+=c.paid.gas;}else lost++;}
 return {members:members.map(u=>({id:u.id,rank:u.rank,toRank:u.eliteId?1:inheritedRank(u.rank),eliteId:u.eliteId})),credits,refund:{minerals,gas},lostPassengers:lost};
}

type PassengerReceipt=Pick<Pod,'unitType'|'jobId'|'status'|'passengers'|'freeConscript'|'recruitId'|'nextExitAt'|'resolvedAt'>;
function swarmFastDelivery(w:World,j:import('./expedition-state').DeliveryLedger){
 const s=w.expedition.zergSwarm,clock=s?.clocks.delivery;if(!s||!clock)return false;
 if(s.delivery&&s.delivery.job!==j.id)return false;
 if(!s.delivery){
  if(clock.next>w.time||!w.expedition.familySlots.includes(j.family)&&w.expedition.familySlots.length>=w.squadCap())return false;
  const seats=[0,2,3,4][swarmRank(s,'G01')],pending=j.passengers.filter(p=>p.status==='waiting'&&p.purpose==='body'&&!p.source);
  if(!pending.length||w.familySeatCount(j.family)>=w.familyMemberCap(j.family))return false;
  s.delivery={job:j.id,at:w.time+1,seats};w.visual('support-pulse',{...w.anchor,id:0,owner:'terran',flying:false,hp:1,maxHp:1,armor:0,unitRadius:0,attributes:[]});
 }
 if(s.delivery.at>w.time)return true;
 const receipt:PassengerReceipt={unitType:j.family,jobId:j.id,status:'opening',passengers:j.passengers.map(p=>({status:p.status==='refunded'?'lost':p.status,entityId:p.entityId})),freeConscript:false,nextExitAt:0,recruitId:null,resolvedAt:null};
 const pending=j.passengers.flatMap((p,index)=>p.status==='waiting'&&p.purpose==='body'&&!p.source?[{p,index}]:[]);
 let released=0;
 for(let seat=0;seat<s.delivery.seats&&pending.length;seat++){
  const item=pending.shift()!,mates=item.p.pairId?pending.filter(v=>v.p.pairId===item.p.pairId):[];
  const pack=[item,...mates],positions:Point[]=[];
  for(let i=0;i<pack.length;i++){
   const from={x:w.anchor.x+(i?1.8:-1.4),z:w.anchor.z+1};
   const pos=w.freePosition(j.family,from,0,4);
   if(!pos||positions.some(p=>Math.hypot(p.x-pos.x,p.z-pos.z)<.65))break;
   positions.push(pos);
  }
  if(positions.length!==pack.length)break;
  if(w.familySeatCount(j.family)>=w.familyMemberCap(j.family)&&!item.p.pairHalf)break;
  if(!w.expedition.familySlots.includes(j.family)){
   if(w.expedition.familySlots.length>=w.squadCap())break;
   w.expedition.familySlots.push(j.family);
  }
  for(const [i,v] of pack.entries())if(releasePaidPassenger(w,receipt,v.index,positions[i])){
   if(!released)(s.landings??=[]).push({source:'delivery',batch:j.id,index:0,point:positions[i],createdAt:s.delivery.at-1,at:w.time});
   released++;
  }
  for(const mate of mates){const i=pending.indexOf(mate);if(i>=0)pending.splice(i,1);}
 }
 delete s.delivery;
 if(released){clock.next=w.time+clock.period;clock.first=false;w.stats.produced+=released;w.changed();}
 return j.state==='settled';
}
export function releasePaidPassenger(w:World,p:PassengerReceipt,index:number,position:Point){const s=w.expedition!,j=deliveryJob(w,p.jobId),c=p.passengers[index];
 if(c.status!=='waiting'||j&&j.passengers[index].status!=='waiting'||!j&&!p.freeConscript)return null;
 const cargo=j?.passengers[index];if(cargo?.purpose==='tacticalProgress'){
  const plan=s.tacticalPlans[p.unitType],target=plan&&w.entities.get(plan.targetEntityId);
  if(!plan||!target||target.heldBy||!validTacticalTarget(w,p.unitType,plan)||cargo.targetEntityId!==target.id||cargo.targetGeneration!==target.bornAt||cargo.direction!==plan.direction||plan.bank+tacticalReservations(w,p.unitType)>5||plan.bank>=5)return null;
  c.status='released';c.entityId=target.id;cargo.status='released';cargo.entityId=target.id;p.recruitId=target.id;p.nextExitAt=w.time+.35;plan.bank++;
  if(plan.bank===5){plan.bank=0;target.tacticalTier=(target.tacticalTier??0)+1;target.tacticalDirection=plan.direction;w.refreshStats(target);}
  if(p.passengers.every(passenger=>passenger.status!=='waiting')){p.status='rescued';p.resolvedAt=w.time;j!.state='settled';}deliveryChanged(w,j!);w.changed();return target;
 }
 const companion=p.unitType==='zergling'&&cargo?.pairHalf===1;
 if(companion&&s.zerglingPairs.find(pair=>pair.id===cargo?.pairId)?.members.some(id=>w.entities.get(id)?.heldBy))return null;
 const legacyBio=!!s.bio?.ranks['BIO-O03']&&!!s.bio.jungleLegacyBodies?.includes(`${j?.id}:${index}`);
 const body=companion||legacyBio||w.familySeatCount(p.unitType)<w.familyMemberCap(p.unitType);
 if(!body&&!w.cultivationUnits(p.unitType).length)return null;
 if(cargo?.source&&cargo.source!=='shop-supply'&&!body)return null;
 let u:Entity;
 if(body){const pair=companion?s.zerglingPairs.find(pair=>pair.id===cargo!.pairId):undefined;const credit=pair?undefined:(s.credits[p.unitType]??[]).shift()?.rank;const normal=!!cargo&&!cargo.source;const rank=(p.unitType==='evolution_queen'||p.unitType==='evolution_xenomorph')?1:pair?.rank??Math.max(credit??1,normal?equipmentRecruitRank(w,p.unitType):1,normal&&swarmRank(s.zergSwarm,'N01')?swarmHighest(w):1);
  u=p.unitType==='zergling'&&!cargo?w.addFamilyMember(p.unitType,position,rank):w.addUnit(p.unitType,'terran',position.x,position.z,rank);
  if(p.unitType==='zergling'&&cargo){const group=joinPair(w,u,cargo.pairId);const partner=group.members.map(id=>w.entities.get(id)).find(e=>e&&e.id!==u.id);if(partner){u.modelKey=partner.modelKey;u.tacticalTier=partner.tacticalTier;u.tacticalDirection=partner.tacticalDirection;}w.refreshStats(u,true);}
 }else {u=w.reinforce(p.unitType,position);if(cargo?.pairId&&j)for(const [otherIndex,other] of j.passengers.entries())if(other!==cargo&&other.pairId===cargo.pairId&&other.status==='waiting'){other.status='released';other.entityId=u.id;p.passengers[otherIndex].status='released';p.passengers[otherIndex].entityId=u.id;}}
 c.status='released';c.entityId=u.id;if(j){j.passengers[index].status='released';j.passengers[index].entityId=u.id;}p.recruitId=u.id;p.nextExitAt=w.time+.35;w.stats.rescued++;
 if(p.freeConscript&&body){u.freeConscript=true;w.refreshStats(u,true);}
 const formalOrder=!!j&&!p.freeConscript&&(s.race==='terran'||s.race==='zerg'&&!cargo?.source);
 const paid=formalOrder||!!cargo&&cargo.paid.minerals+cargo.paid.gas>0;
 const eligible=s.race==='terran'?['marine','marauder','reaper']:s.race==='zerg'?['zergling','baneling','roach','queen']:['zealot','adept','stalker','sentry'];
 if(!activeEquipmentEffects(w).some(e=>e.key==='paid_elite')&&paid&&body&&!companion&&eligible.includes(p.unitType)&&w.talent('elite_classroom')>0&&w.random()<.2*w.talent('elite_classroom')){
  const variants=Object.values(ELITES).filter(e=>e.family===p.unitType&&!w.eliteOwned(e.id)&&!w.pendingElites.includes(e.id)&&w.canAcquireElite(e.id)&&w.eliteCandidates(e.id).some(candidate=>candidate.id===u.id)).sort((a,b)=>a.id.localeCompare(b.id));
  // Upgrade this paid ordinary seat, without occupying a second seat or preferring variant one.
  if(variants.length){const variant=variants[Math.floor(w.random()*variants.length)];u.eliteId=variant.id;u.modelKey=variant.model;u.rank=1;w.refreshStats(u,true);}
  else if(w.availableCapacity(p.unitType)>=Math.max(0,5-u.rank)){u.rank=Math.max(5,u.rank);w.refreshStats(u,true);}
 }
 if(!companion&&!u.eliteId&&w.talent('skilled_troop')&&u.rank<w.soldierCap(p.unitType)&&w.availableCapacity(p.unitType)>0&&w.random()<[0,.05,.1,.15][w.talent('skilled_troop')]){u.rank++;w.refreshStats(u);}
 if(body&&!companion&&j&&w.expedition.archaeology)ancientArrival(w,u);
 if(body&&!companion&&j&&w.expedition.unity)memberArrived(w,u);
 equipmentPaidDelivery(w,u,paid,body&&!!cargo&&!cargo.source,companion);if(body&&!companion){equipmentRescuedMember(w,u);inheritEvolution(w,u);}
 const hunter=p.unitType==='reaper'?w.eliteOwned('reaper.3'):undefined;if(hunter&&hunter.id!==u.id)absorbReaper(w,hunter,u,j?.id??null,index,j?.passengers[index].paid??{minerals:0,gas:0});
 if(body&&!companion&&j&&cargo&&!cargo.source&&!j.swarmBorn){j.swarmBorn=true;swarmFormalBorn(w,u);}
 if(legacyBio){s.bio!.jungleLegacyBodies=s.bio!.jungleLegacyBodies!.filter(key=>key!==`${j?.id}:${index}`);reconcileBio(w);}
 if(p.passengers.every(c=>c.status!=='waiting')){p.status='rescued';p.resolvedAt=w.time;if(j)j.state='settled';}if(j)deliveryChanged(w,j);return hunter??u;
}
export function commitReplacement(w:World,id:string,old:FamilyId,revision:number){const s=w.expedition;if(!s||revision!==w.revision||s.completedReceipts.includes(id))return false;const preview=previewReplacement(w,id,old),q=validRequest(w,id);if(!preview||!q)return false;
 // Everything above is read-only validation; the transaction below cannot await or call listeners.
 retireFamily(w,old,q.r.family);
 releasePaidPassenger(w,q.p,q.r.passengerIndex,q.position);s.completedReceipts.push(id);s.pendingReceipt=null;w.changed();return true;
}
export function rejectReceipt(w:World,id:string,revision:number){const s=w.expedition,r=s?.pendingReceipt;if(!s||!r||w.phase!=='battle'||id!==r.id||revision!==w.revision||s.completedReceipts.includes(id))return false;const p=w.pods.find(p=>p.id===r.podId),j=deliveryJob(w,p?.jobId);if(!p||!j||p.status!=='opening'||p.passengers[r.passengerIndex]?.status!=='waiting')return false;for(const c of p.passengers)if(c.status==='waiting')c.status='lost';for(const c of j.passengers)if(c.status==='waiting')c.status='lost';j.state='settled';deliveryChanged(w,j);p.status='destroyed';p.resolvedAt=w.time;const b=s.building;if(b){const groups=b.groups.filter(g=>j.producerId===g.id||j.facilityIds.some(id=>g.ids.includes(id)));for(const g of groups){g.enabledFamilies??={};g.enabledFamilies[r.family]=false;if(!g.outputs.some(f=>g.enabledFamilies?.[f]!==false))g.enabled=false;}syncBuildingViews(s,b);}s.completedReceipts.push(id);s.pendingReceipt=null;w.changed();return true;}

export function retireFamily(w:World,old:FamilyId,incoming?:FamilyId,digested=false){const s=w.expedition,preview=familyRetirementPreview(w,old);
 retireEquipmentFamily(w,old);
 if(digested&&s.zergSwarm)for(const [key,revival] of Object.entries(s.zergSwarm.revivals))if(revival.body.unitType===old)delete s.zergSwarm.revivals[Number(key)];
 if(digested){s.pendingFreeDeliveries=s.pendingFreeDeliveries.filter(d=>d.family!==old);if(s.pendingReceipt?.family===old){s.completedReceipts.push(s.pendingReceipt.id);s.pendingReceipt=null;}}
 for(const r of w.zergHeroes.revivals)r.seats=r.seats.filter(seat=>seat.family!==old);
 for(const group of productionGroups(s)){group.outputs=group.outputs.filter(f=>f!==old);if(group.enabledFamilies)delete group.enabledFamilies[old];group.cursor%=Math.max(1,group.outputs.length);}syncBuildingViews(s);
 for(const j of deliveryJobs(w))if(j.family===old){for(const [i,c] of j.passengers.entries())if(c.status==='waiting'){if(digested&&j.state!=='training'&&j.state!=='awaiting'){preview.refund.minerals+=c.paid.minerals;preview.refund.gas+=c.paid.gas;}c.status=digested||j.state==='training'||j.state==='awaiting'?'refunded':'lost';const pod=w.pods.find(p=>p.id===j.podId);if(pod?.passengers[i])pod.passengers[i].status='lost';}j.state='settled';deliveryChanged(w,j);}
 for(const u of w.familyBodies(old)){const retired=w.entities.get(u.id);if(retired){rememberZergSixSeat(w,retired);retired.hp=0;}w.entities.delete(u.id);w.statuses.removeTarget(u.id);}if(old==='zergling'){for(const pair of s.zerglingPairs)delete w.zergElites.frenzy[pair.id];for(const key of Object.keys(w.zergElites.frenzy))if(key.startsWith('body:'))delete w.zergElites.frenzy[key];s.zerglingPairs=[];}w.pendingElites=w.pendingElites.filter(id=>ELITES[id].family!==old);delete s.credits[old];if(incoming){s.credits[incoming]=preview.credits.map(c=>({...c,id:s.nextCredit++}));s.familySlots[s.familySlots.indexOf(old)]=incoming;}else s.familySlots=s.familySlots.filter(f=>f!==old);
 w.wallet.minerals+=preview.refund.minerals;w.wallet.gas+=preview.refund.gas;s.refunds.minerals+=preview.refund.minerals;s.refunds.gas+=preview.refund.gas;
}
import {reconcileBio} from './combat/bio-life';
