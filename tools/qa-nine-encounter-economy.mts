/** Material and technology ledger for preassembled encounter rosters, with no battle loop. */
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {familyLine,type ProductionLineId} from '../src/data/expedition-buildings';
import type {FamilyId,Race} from '../src/data/races';
import {canProduce,eligible,getOffers,getEvolutionOffers,newBuildingState,nextPhase,nextWindow,project,purchase,setDirection} from '../src/simulation/building/rules';
import {productionQuote} from '../src/simulation/expedition-production';
import {campaign18StageConfig,campaign18Schedule} from '../src/data/campaign18';
import {mixCampaignWaves,ambientResources} from '../src/data/mixed-waves';
import {ECONOMY} from '../src/data/economy';
import {TUNING} from '../src/data/game';
import {incomeFactor} from '../src/data/stages';
import {branches,prepare,type Cell,type EncounterArmy} from './lib/nine-encounter-setup.mts';

// Each path starts with the tribe's first facility. One actual offer can supply
// its first family for free (Factory, Starport or evolved Hatchery).
const paths:Partial<Record<FamilyId,string>>={
 marine:'',reaper:'unlock.reaper',marauder:'unlock.reaper unlock.marauder',ghost:'unlock.reaper unlock.ghost',
 hellion:'factory',tank:'factory unlock.tank',thor:'factory unlock.tank unlock.thor',
 medivac:'factory starport',science_vessel:'factory starport unlock.science_vessel',
 viking:'factory starport unlock.science_vessel unlock.viking',banshee:'factory starport unlock.science_vessel unlock.viking unlock.banshee',
 zergling:'',roach:'unlock.roach',queen:'unlock.queen',
 hydralisk:'ground',ravager:'ground unlock.ravager',lurker:'ground unlock.ravager unlock.lurker',
 aberration:'ground unlock.aberration',mutalisk:'ground evolve-zerg.air',devourer:'ground evolve-zerg.air unlock.devourer',
 zealot:'',stalker:'unlock.adept unlock.stalker',sentry:'unlock.adept unlock.sentry',
 high_templar:'unlock.adept unlock.stalker unlock.high_templar storm',
 immortal:'robotics unlock.immortal',colossus:'robotics unlock.immortal unlock.colossus',phoenix:'stargate unlock.phoenix',
};

function construction(race:Race,roster:FamilyId[],stage:number) {
 const b=newBuildingState(race,{minerals:100000,gas:100000},17),history:{stage:number;id:string}[]=[];
 const ready:Partial<Record<FamilyId,number>>={};
 const record=(battle:number)=>{for(const f of roster)if(ready[f]===undefined&&b.groups.some(g=>canProduce(b,g,f,battle)))ready[f]=battle;};
 record(1);
 const ground=(roster.includes('roach')?'unlock.roach':'unlock.queen')+' evolve-zerg.evolution';
 const sequence=new Set(roster.flatMap(f=>{
  assert.notEqual(paths[f],undefined,f);
  return paths[f]!.replace('ground',ground).split(' ').filter(Boolean);
 }));
 while(b.stage<stage&&sequence.size){
  for(const id of sequence){
   const d=project(id)!;if(!eligible(b,d))continue;
   assert.ok(setDirection(b,d.line as ProductionLineId).ok);
   b.frozenTarget=id;
   const opts={fixedDiscount:0};
   const offers=d.kind==='evolution'?getEvolutionOffers(b,opts):getOffers(b,opts);
   const q=offers.find(o=>o.projectId===id);assert.ok(q,id);
   const paid=purchase(b,q,q.targets[0],opts);assert.ok(paid.ok,id);
   history.push({stage:b.stage,id});sequence.delete(id);break;
  }
  record(b.stage+1);
  assert.ok(nextPhase(b).ok&&nextPhase(b).ok&&nextWindow(b).ok);
 }
 // A completed technology may still have a later minimum production chapter.
 for(let battle=b.stage;battle<=stage;battle++)record(battle);
 const available=roster.every(f=>b.groups.some(g=>canProduce(b,g,f,stage)));
 return {history,ready,missing:[...sequence],available,construction:b.spent.construction};
}

/** An explicit 75% collection scenario. Only full-strength scheduled enemies
 * contribute. No bosses, rescue, workers, tasks, discounts or lucky drops. */
function walletAt(c:Cell,stage:number){
 const factor=incomeFactor(c.difficulty),cash={minerals:TUNING.startingMinerals as number,gas:TUNING.startingGas as number};
 let duration=0;
 for(let i=1;i<stage;i++){
  const cfg=campaign18StageConfig(i,c.difficulty);duration+=cfg.durationSeconds;
  cash.minerals+=factor*(cfg.reward[0]+cfg.durationSeconds*ECONOMY.passive.minerals);
  cash.gas+=factor*(cfg.reward[1]+cfg.durationSeconds*ECONOMY.passive.gas);
  const waves=mixCampaignWaves(campaign18Schedule(cfg,c.seed).waves,i,c.difficulty,c.seed);
  for(const wave of waves)for(const m of wave.members??[]){
   if(m.stamp.density<1)continue;
   const [min,gas]=ambientResources(m.type);
   cash.minerals+=.75*factor*ECONOMY.dropMultiplier*min*m.resources.minerals;
   cash.gas+=.75*factor*ECONOMY.dropMultiplier*ECONOMY.gasDropMultiplier*gas*m.resources.gas;
  }
 }
 return {minerals:Math.floor(cash.minerals),gas:Math.floor(cash.gas),duration};
}

export function affordableArmy(c:Cell){
 const {w,roster,seats,deck}=prepare(c),race=w.expedition.race,stage=w.stage;
 const starter:FamilyId=race==='terran'?'marine':race==='protoss'?'zealot':'zergling';
 const budget=walletAt(c,stage),rank=c.points<=3?1:c.points===6?2:c.points===9?3:4;
 const quotes=new Map([...roster,starter].map(f=>[f,{body:productionQuote(w,f),rank:productionQuote(w,f,'rankTraining')}]));
 const cost=(army:EncounterArmy,tech:ReturnType<typeof construction>)=>{
  const paid={minerals:deck.minerals+tech.construction.minerals,gas:deck.gas+tech.construction.gas},work:Record<string,number>={};
  const tasks:{line:string;ready:number;seconds:number}[]=[];
  for(const [i,f] of army.families.entries()){
   const q=quotes.get(f)!,n=army.seats[i],bodies=n-Number(f===starter),upgrades=n*(army.ranks[i]-1),width=f==='zergling'?2:1;
   for(const k of ['minerals','gas'] as const)paid[k]+=width*(bodies*q.body[k]+upgrades*q.rank[k]);
   const line=race==='zerg'?'hatchery':familyLine(f),seconds=bodies*q.body.baseSeconds+upgrades*q.rank.baseSeconds;
   work[line]=(work[line]??0)+seconds;
   tasks.push({line,ready:tech.ready[f]!,seconds});
  }
  const schedulable=tasks.every(t=>{
   let capacity=0;for(let i=t.ready;i<stage;i++)capacity+=campaign18StageConfig(i,c.difficulty).durationSeconds;
   return tasks.filter(other=>other.line===t.line&&other.ready>=t.ready).reduce((n,j)=>n+j.seconds,0)<=capacity;
  });
  return {...paid,work,schedulable};
 };
 const fits=(p:ReturnType<typeof cost>)=>p.minerals<=budget.minerals&&p.gas<=budget.gas&&p.schedulable;
 // Try all five-or-fewer family subsets, preserving the template's ordering.
 // More named families take priority, followed by the original core families.
 const sets=Array.from({length:(1<<roster.length)-1},(_,i)=>roster.filter((_,j)=>(i+1)&(1<<(roster.length-j-1)))).reverse();
 sets.sort((a,b)=>b.length-a.length);sets.push([starter]);
 for(const families of sets){
  const tech=construction(race,families,stage);if(!tech.available||tech.missing.length)continue;
  const army:EncounterArmy={families,seats:families.map(()=>1),ranks:families.map(()=>1)};
  if(!fits(cost(army,tech)))continue;
  for(const axis of ['seats','ranks'] as const)for(let pass=1;pass<5;pass++)for(const [i,f] of families.entries()){
   const cap=axis==='ranks'?rank:seats[roster.indexOf(f)]??2;
   if(army[axis][i]>=cap)continue;
   army[axis][i]++;if(!fits(cost(army,tech)))army[axis][i]--;
  }
  const paid=cost(army,tech);return {army,budget,paid,technology:tech.history,left:{minerals:budget.minerals-paid.minerals,gas:budget.gas-paid.gas}};
 }
 throw Error('No funded roster at '+c.branch+'/'+c.points);
}

export function priceArmy(c:Cell){
 const {w,roster,seats,deck}=prepare(c),stage=w.stage,race=w.expedition.race;
 const technology=construction(race,roster,stage),resources={minerals:0,gas:0};
 const lines:Record<string,number>={},rank=c.points<=3?1:c.points===6?2:c.points===9?3:4;
 for(const [i,f] of roster.entries()){
  assert.ok(rank<=w.baseSoldierCap(f));
  const body=productionQuote(w,f),training=productionQuote(w,f,'rankTraining'),count=seats[i],width=f==='zergling'?2:1;
  for(const k of ['minerals','gas'] as const)resources[k]+=width*count*(body[k]+(rank-1)*training[k]);
  const line=familyLine(f);lines[line]=(lines[line]??0)+count*(body.baseSeconds+(rank-1)*training.baseSeconds);
 }
 return {branch:c.branch,stage,alt:c.alt,points:c.points,roster,seats,rank,technology,resources,lines,card:{minerals:deck.minerals,gas:deck.gas}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 for(const branch of branches)for(const points of [3,6,9,12])for(const alt of [false,true]){
  const r=priceArmy({branch,points,alt,difficulty:'normal',kit:true,seed:17});
  console.log(JSON.stringify(r));
 }
}
