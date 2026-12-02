import {allocateCampaign18Threat,campaign18StageConfig,CAMPAIGN18_WEIGHTS,type Campaign18Counts,type Campaign18Enemy} from '../../src/data/campaign18';
import {BILE} from '../../src/data/sc2-units';
import {observeWorld} from '../../src/simulation/observation';
import {hasCombatPotential} from '../../src/simulation/combat/combat-presence';
import {tickWeaponFlights} from '../../src/simulation/combat/weapon-flight';
import {tickWeaponAreas} from '../../src/simulation/combat/weapon-patterns';
import {tickAreaSpells,tickDetection} from '../../src/simulation/combat/expedition-combat';
import {resolveExpeditionHeroCasts} from '../../src/simulation/combat/expedition-heroes';
import {refreshGroundHeroBuffs} from '../../src/simulation/combat/hero-ground-auras';
import {tickTeamAuras} from '../../src/simulation/combat/team-auras';
import {tickHeroAttacks} from '../../src/simulation/combat/hero-attack-upgrades';
import {tickProtossHeroState} from '../../src/simulation/combat/protoss-hero-passives';
import {tickZergHeroState} from '../../src/simulation/combat/zerg-hero-passives';
import {tickStarship} from '../../src/simulation/starship/runtime';
import {equipmentSurvivesWipe} from '../../src/simulation/starship/lifecycle';
import {tickArmedCarrierCrew} from '../../src/simulation/combat/armed-reinforcements';
import {tickZergSixEffects} from '../../src/simulation/combat/zerg-six';
import {tickZergSwarm} from '../../src/simulation/combat/zerg-swarm';
import {tickEvolution} from '../../src/simulation/combat/evolution-combat';
import {tickPlague,finishPlagueRounds} from '../../src/simulation/combat/plague-combat';
import {tickArc} from '../../src/simulation/combat/archaeology-fields';
import {unityTick} from '../../src/simulation/combat/unity-runtime';
import {finishPhrases} from '../../src/simulation/combat/unity-music';
import {psionicTick} from '../../src/simulation/combat/psionic-spells';
import {tickArmedSupport} from '../../src/simulation/combat/armed-support';
import {tickDoomsdayNodes} from '../../src/simulation/combat/doomsday-nodes';
import {tickDoomsdayPassives} from '../../src/simulation/combat/doomsday-passives';
import {tickDoomsdayDefense,interceptDoomsdayFlight} from '../../src/simulation/combat/doomsday-defense';
import {tickDoomsdayGiants} from '../../src/simulation/combat/doomsday-orange';
import {tickDoomsdayDual} from '../../src/simulation/combat/doomsday-dual';
import {tickDoomsdayTurrets} from '../../src/simulation/combat/doomsday-weapons';
import {tickDoomsdayPreheat,pruneDoomsdayRounds} from '../../src/simulation/combat/doomsday-combat';
import {reconcileDoomsdayRefits} from '../../src/simulation/combat/doomsday-refits';
import {bioLifeTick} from '../../src/simulation/combat/bio-life';
import {bioTickCombat} from '../../src/simulation/combat/bio-combat';
import {updateExpeditionProduction} from '../../src/simulation/expedition-production';
import {tickCarrierSubsystem,cleanupCarrierSummons} from '../../src/simulation/combat/carriers';
import {tickRavenTurrets} from '../../src/simulation/combat/terran-six';
import {armedRootPosition} from '../../src/simulation/combat/armed-fields';
import {tickBroods} from '../../src/simulation/zerg-brood';
import {prepareTactics} from '../../src/simulation/combat/tactics/planner';
import {ContactSolver} from '../../src/simulation/movement/contacts';
import {swarmIgnoresPair,swarmContactSpan} from '../../src/simulation/combat/zerg-swarm-density';
import {approachIgnoresContact} from '../../src/simulation/movement/approach-charge';
import {equipmentIgnoreContact} from '../../src/simulation/starship/controls';
import {prepare,type Cell} from './nine-encounter-setup.mts';
import type {Entity} from '../../src/simulation/types';
import type {World} from '../../src/simulation/world';

type Mix=Partial<Record<Campaign18Enemy,number>>;
const waves:{times:number[];share:number;mix:Mix}[]=[
 {times:[0,15,30],share:45,mix:{zergling:.8,baneling:.2}},
 {times:[45,60,75],share:45,mix:{roach:.55,ravager:.30,queen:.15}},
 {times:[90,105,120],share:45,mix:{mutalisk:.5,corruptor:.25,hydralisk:.25}},
 {times:[150],share:15,mix:{zergling:.6,hydralisk:.4}},
 {times:[180,205],share:15,mix:{roach:1}},
 {times:[225,240,255,270,285],share:90,mix:{zergling:.4,hydralisk:.35,mutalisk:.25}},
];
export type StudyField='mixed'|'single'|'escorted'|'air'|'ground'|'spread'|'stationary'|'moving'|'isolated'|'endurance'|'guard'|'pressure';
export interface EncounterProbe {
 start?(world:World):void;
 command?(world:World):void;
 receipts?(world:World):void;
 sample?(world:World):void;
 finish?(world:World):void;
}
const rounded=(n:number)=>Math.round(n*100)/100;
export function encounterWaves(w:World,field:StudyField){
 if(field==='escorted')return new Map<number,Campaign18Enemy[]>([[0,['roach','ravager','hydralisk']],[180,['roach','ravager','hydralisk']]]);
 const config=campaign18StageConfig(w.stage,w.difficulty),rate=config.waveBudget/config.durationSeconds;
 const rows=new Map<number,Campaign18Enemy[]>();let cumulative=0,carry=0;
 for(const [i,wave] of waves.entries()){
  const old=cumulative;cumulative+=rate*wave.share;
  const budget=Math.round(cumulative)-Math.round(old);
  for(const [j,time] of wave.times.entries()){
   const types:Campaign18Enemy[]=[],n=Math.round((j+1)*budget/wave.times.length)-Math.round(j*budget/wave.times.length);
   const mix=field==='air'&&i===2?{mutalisk:2/3,corruptor:1/3}:wave.mix;
   const allocation=allocateCampaign18Threat(n+carry,mix as Campaign18Counts);carry=allocation.unspent;
   for(const [key,count] of Object.entries(allocation.counts))for(let k=0;k<count;k++)types.push(key as Campaign18Enemy);
   if(field==='single'||field==='isolated'&&i===4)continue;
   if(field==='air'&&i!==2||field==='ground'&&i!==0||field==='guard'&&i!==0)continue;
   rows.set((field==='air'?time-90:time)*60,types);
  }
 }
 return rows;
}

export function encounterSpawnPoint(tick:number,field:StudyField,draw:()=>number){
 const flank=tick>=45*60&&tick<90*60?(tick%1800===0?-8:8):0;
 return {x:flank+(draw()-.5)*(field==='spread'?14:4),z:(field==='escorted'?8.5:flank?12:14)+(draw()-.5)*2};
}

function nativeClocks(w:World,dt:number){
 const e=w.expedition;
 w.statuses.tick(w.time,(s,n,side)=>{const t=w.entities.get(s.target);if(t&&t.hp>0&&t.owner!==side)w.hit(t,n,[],1,side,0,1,s.source,false,false,0,false,false,false,{dot:true});});
 if(e.archaeology)tickArc(w);
 if(e.unity)unityTick(w);
 if(e.psionic)psionicTick(w);
 if(e.plague)tickPlague(w);
 if(e.doomsday)interceptDoomsdayFlight(w);
 if(w.weaponFlights.length)tickWeaponFlights(w,dt);
 if(e.weaponAreas.length)tickWeaponAreas(w);
 if(e.spells.length)tickAreaSpells(w);
 w['updateAuras']();tickRavenTurrets(w);tickHeroAttacks(w);resolveExpeditionHeroCasts(w);
 if(e.unity)finishPhrases(w);
 if(e.plague)finishPlagueRounds(w);
 if(e.zergSwarm)tickZergSwarm(w);
 if(e.evolution)tickEvolution(w);
 if(e.bio){bioLifeTick(w,dt);bioTickCombat(w,dt);}
 if(e.doomsday){
  tickDoomsdayNodes(w);tickDoomsdayPassives(w,dt);tickDoomsdayDefense(w);tickDoomsdayTurrets(w);
  tickDoomsdayDual(w);tickDoomsdayGiants(w);reconcileDoomsdayRefits(w,false);pruneDoomsdayRounds(w);
  if(e.doomsday.ranks['M-W05'])for(const u of w.combatAllies)tickDoomsdayPreheat(w,u);
 }
 if(e.support.armed){tickArmedSupport(w);tickArmedCarrierCrew(w);}
 if(e.race==='zerg'){tickZergSixEffects(w);tickZergHeroState(w);tickBroods(w);}
 if(e.race==='protoss'){tickProtossHeroState(w);tickCarrierSubsystem(w,dt);}
 w.enemySpecials.update(dt);w['updateCorrosionZones']();
 if(w.effects.length){
  for(const effect of w.effects){
   if(effect.kind!=='bile'||effect.until>w.time)continue;
   w.hash.query(effect.end,effect.radius+3,t=>{
    const distance=Math.hypot(t.x-effect.end.x,t.z-effect.end.z);
    if(!t.flying&&t.hp>0&&distance<=effect.radius+t.unitRadius)w.hit(t,effect.damage??BILE.damage,[],1,effect.owner,0,1,effect.source,false,false,0,false,false,false,{direct:false,outer:distance>effect.radius*.5,areaRoot:e.unity?'bile/'+effect.source+'/'+effect.until:undefined});
   });
  }
  w.effects=w.effects.filter(effect=>effect.until>w.time);
 }
}

/** Native combat clocks and receipts, with an isolated encounter scheduler and a sampled
 * movement/decision loop. No client, campaign controller, World.step or reward progression. */
export function encounter(c:Cell,field:StudyField='mixed',stride=6,limit?:number,probe?:EncounterProbe){
 const {w,roster,seats,gear,nodes,deck}=prepare(c);
 probe?.start?.(w);
 const seconds=limit??(field==='endurance'?600:['ground','air','guard','single','escorted'].includes(field)?60:300);
 const rows=encounterWaves(w,field);
 // Presentation events contain no combat receipts, and a benchmark has no view or sound consumer.
 w.visual=()=>{};
 let random=c.seed>>>0;
 const draw=()=>((random=(Math.imul(1664525,random)+1013904223)>>>0)/2**32);
 const totals={ground:0,air:0,boss:0,damage:0,heal:0,shield:0,first:0,tail:0,gundam:0,overkill:0};
 const bossHistory:{at:number;killed:number|null;remaining:number}[]=[];
 let bossId=0,bossAt=-1,bossKilled=-1,bossRemaining:number|null=null,firstLoss:number|null=null,leaked=0,spawned=0,realThreat=0,damageAtLoss=0,recovered:number|null=null;
 const seenLeak=new Set<number>(),perSecond=Array(seconds).fill(0) as number[];
 const starting=w.allies().filter(u=>!u.temporary);
 const tower=field==='guard'?{id:w.nextId++,x:0,z:-6,hp:1500,maxHp:1500,armor:1,unitRadius:1,flying:false,attributes:['Structure' as const],owner:'terran' as const,team:'player' as const,race:'terran' as const,kind:'supply_depot' as const,nextActionAt:Infinity}:undefined;
 if(tower)w.fortifications.set(tower.id,tower);
 const startingIds=new Set(starting.map(u=>u.id)),formalStart=starting.length;
 const sources:Record<string,number>={};const batches:{at:number;actors:Entity[];clear:number|null}[]=[];
 const contacts=new ContactSolver();
 let airFrames=0,groundFrames=0,healthIntegral=0,healthMin=1;
 const enduranceWindows=field==='endurance'?[0,240,540].map(from=>({from,sampled:0,healthSum:0,originalEnd:0})):undefined;
 const health=(u:Entity)=>Math.max(0,u.hp)+Math.max(0,u.shield??0);
 const initialHealth=starting.reduce((s,u)=>s+health(u),0);
 let firstHit:number|null=null,crystalSeconds=0,fieldSeconds=0;
 const signature:Record<string,number>={};let arcSerial=0,unitySerial=0;
 observeWorld(w,(id,k,n,t,overkill)=>{
  if(k==='damage'){
   firstHit??=w.time;totals.overkill+=overkill??0;
   totals.damage+=n;sources[id]=(sources[id]??0)+n;
   if(t?.flying)totals.air+=n;else totals.ground+=n;
   if(t?.id===bossId)totals.boss+=n;
   if(id==='doomsday.gundam')totals.gundam+=n;
   if(w.time<=30)totals.first+=n;if(w.time>seconds-30)totals.tail+=n;
   perSecond[Math.min(seconds-1,Math.max(0,Math.ceil(w.time)-1))]+=n;
  }else if(k==='healed')totals.heal+=n;else if(k==='shieldRestored')totals.shield+=n;
 });
 function spawn(type:Campaign18Enemy,tick:number){
  const {x,z}=encounterSpawnPoint(tick,field,draw);
  const u=w.addUnit(type,'zerg',x,z);
  spawned++;realThreat+=CAMPAIGN18_WEIGHTS[type];return u;
 }
 function boss(){
  const tier=w.stage<=6?'elite':'boss',stage=w.stage>=15?18:w.stage;
  const u=w.spawnSpecial(w.stage<=6?'roach':'ultralisk',tier,{x:0,z:10},{stage,progress:stage/18,density:1})!;
  if(!u)throw Error('Cannot place benchmark boss');
  bossId=u.id;bossAt=w.time;bossKilled=-1;bossRemaining=u.hp+(u.shield??0);
  bossHistory.push({at:bossAt,killed:null,remaining:bossRemaining});
 }
 let end=seconds;
 for(let tick=0;tick<seconds*60;tick++){
  w.tick=tick;w.time=w.stageElapsed=tick/60;
  const local=tick%18000;
  if(rows.has(local)){
   const actors=rows.get(local)!.map(f=>spawn(f,local));
   if(actors.length)batches.push({at:w.time,actors,clear:null});
  }
  if((['single','escorted'].includes(field)&&tick===0)||(['mixed','endurance','spread','stationary','moving','isolated'].includes(field)&&local===9900))boss();
  if(field==='pressure'&&tick%900===0){
   const type=(['ravager','hydralisk','ultralisk','mutalisk'] as const)[Math.floor(tick/900)%4];
   w.spawnSpecial(type,tick%3600===0?'boss':'elite',{x:tick%1800===0?-4:4,z:9},{stage:Math.max(6,w.stage),progress:w.stage/18,density:1});
  }
  const dt=1/60;
  if(tick%stride===0){
   // Commands are identical for paired squads. The crystal samples the real pointer input.
   const t=local/60,back=field!=='stationary'&&t>=135&&t<137,forward=field!=='stationary'&&t>=147&&t<149;
   const walk=field==='moving'?Math.cos(t*Math.PI/12):0;
   w.battlefieldPointerHeld=field==='moving'||back&&t<136||forward&&t<148;
   w.anchor.x=field==='moving'?5*Math.sin(t*Math.PI/12):0;
   w.anchor.z=back?-3*(t-135):t>=137&&t<147&&field!=='stationary'?-6:forward?-6+3*(t-147):0;
   w.marchDirection={x:walk,z:back?-1:forward?1:0};w.input={...w.marchDirection};
   w.anchorStoppedFor=back||forward||field==='moving'?0:w.anchorStoppedFor+stride/60;
   const live=[...w.entities.values()].filter(u=>u.hp>0);
   if(live.some(u=>u.owner==='zerg'&&u.flying))airFrames+=stride;
   if(live.some(u=>u.owner==='zerg'&&!u.flying))groundFrames+=stride;
   w.hash.rebuild([...live,...w.fortifications.values()]);tickStarship(w);
   if(tick%60===0)probe?.command?.(w);
   w['movementAllies']=w.allies();w['formationPlanned']=false;prepareTactics(w);
   refreshGroundHeroBuffs(w);tickTeamAuras(w,stride/60);tickDetection(w);
   if(w.expedition.evolution&&w.expedition.build?.orange!=='EVO-O02'){updateExpeditionProduction(w,stride/60);w.updatePods();}
   for(const unit of w.entities.values())if(unit.hp>0)w.updateUnit(unit,stride/60);
   w['movementAllies']=null;cleanupCarrierSummons(w);
   contacts.resolve(w.entities.values(),w.hash,w.obstacles,w.mapHalf,stride/60,[...w.fortifications.values()],w.terrain,
    (a,b)=>swarmIgnoresPair(w,a,b)||approachIgnoresContact(w,a,b)||equipmentIgnoreContact(w,a,b),1,
    w.expedition.zergSwarm||w.expedition.unity?(a,b)=>swarmContactSpan(w,a,b):undefined);
   if(w.expedition.support.armed)for(const u of w.entities.values()){
    const p=armedRootPosition(w,u);if(p){u.x=p.x;u.z=p.z;u.prev={...p};u.velocity={x:0,z:0};}
   }
  }
  nativeClocks(w,dt);
  probe?.receipts?.(w);
  if(bossId&&bossKilled<0){
   const u=w.entities.get(bossId);bossRemaining=Math.max(0,u?.hp??0)+Math.max(0,u?.shield??0);
   const record=bossHistory[bossHistory.length-1];record.remaining=rounded(bossRemaining);
   if(!bossRemaining){bossKilled=w.time-bossAt;record.killed=rounded(bossKilled);}
  }
  if(tick%60===0){
   probe?.sample?.(w);
   const state=w.expedition;
   if(state.psionic?.crystal)crystalSeconds++;
   if(state.archaeology?.fields.length)fieldSeconds++;
   for(const entry of state.unity?.log??[])if(entry.serial>unitySerial){unitySerial=entry.serial;const tag='unity.'+entry.id;signature[tag]=(signature[tag]??0)+1;}
   for(const entry of state.archaeology?.log??[])if(entry.serial>arcSerial){arcSerial=entry.serial;const tag='arc.'+entry.card+'.'+entry.phase;signature[tag]=(signature[tag]??0)+1;}
   for(const batch of batches)if(batch.clear===null&&batch.actors.every(u=>u.hp<=0))batch.clear=w.time-batch.at;
   // Fusion removes a living donor and a revival may replace an Entity object while retaining its identity.
   let rosterHealth=0,survivingOriginals=0;
   for(const original of starting){
    const live=w.entities.get(original.id);
    if(!live||live.bornAt!==original.bornAt||live.hp<=0)continue;
    rosterHealth+=health(live);survivingOriginals++;
   }
   const hp=rosterHealth/Math.max(1,initialHealth);healthIntegral+=hp;healthMin=Math.min(healthMin,hp);
   const window=enduranceWindows?.find(p=>w.time>=p.from&&w.time<p.from+60);
   if(window){window.sampled++;window.healthSum+=hp;window.originalEnd=survivingOriginals;}
   for(const [id,u] of w.entities){
    if(u.owner==='zerg'&&u.hp>0&&u.z<=-4&&!seenLeak.has(id)){seenLeak.add(id);leaked++;}
    if(u.deadAt!==null&&w.time-u.deadAt>1.5&&(!u.psi?.spirit||u.psi.spirit.until<=w.time))w.entities.delete(id);
   }
   w.effects=w.effects.filter(e=>e.until>w.time);w.pickups.length=0;w.rewardDrops.length=0;
   if(firstLoss===null&&starting.some(u=>u.hp<=0)){
    firstLoss=w.time;const samples=perSecond.slice(Math.max(0,w.time-10),w.time);
    damageAtLoss=samples.reduce((a,b)=>a+b,0)/Math.max(1,samples.length);
   }
   if(firstLoss!==null&&recovered===null&&w.time>=firstLoss+10&&damageAtLoss>0){
    if(perSecond.slice(w.time-10,w.time).reduce((a,b)=>a+b,0)/10>=damageAtLoss*.8)recovered=w.time-firstLoss;
   }
   const defeated=tower?tower.hp<=0:!w.allies().some(u=>hasCombatPotential(w,u))&&
    !Object.keys(w.expedition.zergSwarm?.revivals??{}).length&&!equipmentSurvivesWipe(w);
   if(defeated){end=w.time;break;}
  }
 }
 const actors=w.allies(),formal=actors.filter(u=>!u.temporary&&!u.summonKind);
 const sum=(a:number[])=>a.reduce((s,n)=>s+n,0);
 const e=w.expedition,alive=actors.filter(u=>hasCombatPotential(w,u)).length;
 for(const batch of batches)if(batch.clear===null&&batch.actors.every(u=>u.hp<=0))batch.clear=end-batch.at;
 probe?.finish?.(w);observeWorld(w,null);
 return {c,field,stride,seconds,end,alive,formalStart,formalEnd:formal.length,originalSurvivors:formal.filter(u=>startingIds.has(u.id)).length,
  ...(enduranceWindows?{vitalsByIdentity:true,enduranceWindows:enduranceWindows.map(p=>({from:p.from,dps:rounded(sum(perSecond.slice(p.from,p.from+60))/60),
   health:rounded(100*p.healthSum/60),originalEnd:p.sampled===60?p.originalEnd:0}))}:{}),
  firstLoss,recovered,leaked,spawned,realThreat,bossAt,bossKilled:bossKilled<0?null:rounded(bossKilled),bossRemaining:bossRemaining===null?null:rounded(bossRemaining),
  bossHistory,firstHit,overkill:rounded(totals.overkill),crystalSeconds,fieldSeconds,signature,guardHp:tower?.hp,
  dps:rounded(totals.damage/seconds),ground:rounded(totals.ground/seconds),air:rounded(totals.air/seconds),bossDps:rounded(totals.boss/Math.max(1/60,bossHistory.reduce((s,b)=>s+(b.killed??(end-b.at)),0))),
  first:rounded(totals.first/30),tail:rounded(totals.tail/30),heal:rounded(totals.heal),shield:rounded(totals.shield),gundam:rounded(totals.gundam),
  sections:[0,45,90,135,165,225].map((from,i)=>rounded(sum(perSecond.slice(from,[45,90,135,165,225,300][i])))),roster,seats,gear,nodes,orange:deck.orange,
  airActive:rounded(totals.air/Math.max(1,airFrames/60)),groundActive:rounded(totals.ground/Math.max(1,groundFrames/60)),
  clear:batches.map(b=>b.clear),hpTime:rounded(100*healthIntegral/seconds),hpMin:rounded(100*healthMin),
  maturity:e.evolution?.orangeClock??e.psionic?.active??e.unity?.active??e.archaeology?.active??(e.plague?.active??0)/60,
  plague:e.plague?.totals.B01??0,sources:Object.fromEntries(Object.entries(sources).map(([k,n])=>[k,rounded(n)]))};
}
