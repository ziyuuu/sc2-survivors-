/** Paired sensitivity studies. Each numerical override is restored before the next run. */
import fs from 'node:fs';
import path from 'node:path';
import {encounterVersion,completedKeys} from './lib/nine-encounter-journal.mts';
import assert from 'node:assert/strict';
import {PLAGUE_BY_ID} from '../src/data/zerg-plague';
import {UNITY_BY_ID} from '../src/data/protoss-unity';
import {draftContext} from '../src/simulation/expedition-economy';
import {drawExpeditionReinforcements} from '../src/simulation/progression/expedition-drafts';
import {inheritEvolution} from '../src/simulation/combat/evolution-members';
import type {BuildCardId} from '../src/simulation/progression/build-progress';
import type {Entity} from '../src/simulation/types';
import {encounter,type StudyField} from './lib/nine-encounter-combat.mts';
import {branches,holdout,prepare,seeds,type Cell} from './lib/nine-encounter-setup.mts';
import {traceEncounter} from './lib/nine-encounter-trace.mts';
import {affordableArmy} from './qa-nine-encounter-economy.mts';

const suite=process.argv[2]??'roles';
const setupOnly=process.argv.includes('--check-setup');
const dir=process.env.SC2_ENCOUNTER_OUTPUT??'reports/local/nine-encounter';
fs.mkdirSync(dir,{recursive:true});
const version=encounterVersion(['tools/qa-nine-encounter-variants.mts','tools/lib/nine-encounter-trace.mts','tools/qa-nine-encounter-economy.mts']);
const out=path.join(dir,'variants-'+version+'.jsonl'),done=completedKeys(out);
interface Variant {name:string;cell:Cell;field:StudyField;seconds?:number;step?:number;stride?:number}
const trials:Variant[]=[];
const normal=(branch:Cell['branch'],seed:number):Cell=>({branch,seed,difficulty:'normal',points:12,kit:true,alt:false});
if(suite==='roles'){
 trials.push({name:'unguarded-control',field:'guard',cell:{...normal('armed',17),points:0}});
 for(const branch of branches){
  for(const seed of [seeds[0],holdout[0]]){
   const cell=normal(branch,seed);
   trials.push({name:'active-heroes',field:'mixed',cell});
   for(const field of ['guard','spread','escorted'] as const)trials.push({name:field,field,cell,stride:field==='escorted'?1:6});
   if(['doomsday','zerg-evolution','protoss-psionic','protoss-archaeology'].includes(branch))
    for(const field of ['stationary','moving'] as const)trials.push({name:field,field,cell});
   for(const [difficulty,lower] of [['normal','easy'],['hard','normal'],['hell','hard']] as const)
    trials.push({name:'same-gear-'+lower,field:'mixed',cell:{...cell,difficulty,gearDifficulty:lower}});
   for(const difficulty of ['hard','hell'] as const)trials.push({name:'graduated',field:'mixed',cell:{...cell,difficulty,graduate:true}});
   trials.push({name:'six-purple',field:'mixed',cell:{...cell,difficulty:'hard',gearDifficulty:'hell'}});
   trials.push({name:'six-orange',field:'mixed',cell:{...cell,difficulty:'hell',transitionGear:true}});
  }
 }
}else if(suite==='stress'){
 for(const branch of branches)for(const seed of seeds){
  for(const name of ['flanks','stagger'])trials.push({name,field:'pressure',seconds:120,cell:{...normal(branch,seed),difficulty:'hell'}});
  if(seed===seeds[0])for(const stride of [6,1])for(const field of ['single','pressure'] as const)
   trials.push({name:'precision-'+stride,field,seconds:45,cell:{...normal(branch,seed),difficulty:'hell'},stride});
 }
}else if(suite==='wallet'){
 for(const branch of branches)for(const seed of [seeds[0],holdout[0]])for(const points of [3,6,9,12]){
  trials.push({name:'wallet-'+points,cell:{...normal(branch,seed),points},field:'mixed'});
 }
}else if(suite==='growth'){
 for(const branch of branches)for(const seed of [seeds[0],seeds[1]])for(const points of [0,3,6,9]){
  trials.push({name:'fixed-'+points,cell:{...normal(branch,seed),points,fixedArmyPoints:12},field:'single',seconds:60,stride:1});
 }
}else if(suite==='grants'){
 for(const seed of [seeds[0],holdout[0]]){
  for(const orange of [1,2,3])for(const gift of orange===2?[false]:[false,true]){
   const cell:Cell={...normal('zerg-evolution',seed),orange,army:{families:['roach','hydralisk','queen','zergling'],seats:[4,2,2,2],ranks:[4,4,4,4]}};
   trials.push({name:(gift?'hypothetical-first-':'four-family-')+orange,cell,field:'mixed',seconds:150});
  }
  for(const fill of [false,true]){
   const cell:Cell={...normal('zerg-swarm',seed),orange:2,army:{families:['hydralisk','roach','queen','mutalisk','ravager'],seats:[4,2,2,2,2],ranks:[4,4,4,4,4]}};
   trials.push({name:fill?'sixth-filled':'sixth-empty',cell,field:'mixed',seconds:60});
  }
 }
}else if(suite==='tune'){
 for(const branch of ['zerg-plague','protoss-unity'] as const)
  for(const seed of [...seeds,...holdout])for(const alt of [false,true])for(const step of [0,1,2]){
   trials.push({name:'positive-'+step,cell:{...normal(branch,seed),alt},field:'pressure',seconds:90,step});
  }
}else throw Error('Unknown variant suite '+suite);
let ran=0;
const purpleBySeed=new Map<string,BuildCardId[]>();
function matchedVariant(input:Cell):Cell{
 if(input.points!==12||suite==='wallet')return input;
 const group=input.branch+'/'+input.seed;
 let picks=purpleBySeed.get(group);
 if(!picks){
  const base=normal(input.branch,input.seed);
  // Grant comparisons use their own common four-/five-family starting budgets.
  if(suite==='grants'){base.army=input.army;base.orange=2;}
  picks=prepare(base).nodes.slice(0,3) as BuildCardId[];
  assert.equal(picks.filter(Boolean).length,3);
  purpleBySeed.set(group,picks);
 }
 return {...input,matchedNodes:picks};
}
for(const trial of trials){
 const {name,field,seconds,step}=trial,c=matchedVariant(trial.cell);
 const key=[name,c.branch,c.seed,c.difficulty,+c.alt,field,seconds??0].join('/');
 if(!setupOnly&&done.has(key))continue;
 const parameters=c.branch==='zerg-plague'?PLAGUE_BY_ID['ZPL-B01'].params:UNITY_BY_ID['UNI-G04'].params;
 const axis=c.branch==='zerg-plague'?'fraction':'roundPct';
 const original=parameters[axis];
 try{
  if(step!==undefined){
   assert(Array.isArray(original));
   const increment=c.branch==='zerg-plague'?.05:5;
   parameters[axis]=original.map(x=>Math.round((x+step*increment)*100)/100);
  }
  const trace=traceEncounter(name==='active-heroes');
  const supplyPaid={minerals:0,gas:0};
  if(suite==='grants'){
   const recordStart=trace.probe.start!;
   trace.probe.start=w=>{
    if(name.startsWith('hypothetical-first-')){
     const family=c.orange===1?'evolution_queen':'evolution_xenomorph';
     assert.ok(w.isFamilyAvailable(family));assert.equal(w.familySeatCount(family),0);
     assert.ok(w.expedition.familySlots.length<w.squadCap());
     w.expedition.familySlots.push(family);
     const point=w.freePosition(family,w.anchor);assert.ok(point);
     inheritEvolution(w,w.reinforce(family,point));assert.equal(w.familySeatCount(family),1);
    }else if(name.startsWith('sixth-')){
     assert.equal(w.squadCap(),6);assert.equal(w.expedition.familySlots.length,5);
     if(name==='sixth-filled'){
      w.phase='reward';
      const offers=drawExpeditionReinforcements({...draftContext(w),tutorialFixed:true,tutorialSupplyCount:1},true);
      w.rewards=offers;const offer=offers.find(v=>v.id==='supply.direct.zergling.1');assert.ok(offer);
      offer.discount=0;offer.minerals=offer.baseMinerals;offer.gas=offer.baseGas;
      w.wallet={minerals:offer.minerals,gas:offer.gas};Object.assign(supplyPaid,w.wallet);
      assert.ok(w.purchaseShopOffer(w.draftWindowKey,offer.offerId));assert.equal(w.expedition.familySlots.length,6);
      assert.equal(w.familySeatCount('zergling'),1);assert.equal(w.familyBodies('zergling').length,2);
      assert.deepEqual(w.wallet,{minerals:0,gas:0});w.phase='battle';
     }
    }
    (w as unknown as {rngState:number}).rngState=c.seed;
    recordStart(w);
   };
  }
  if(name==='unguarded-control')trace.probe.start=w=>{w.entities.clear();w.heroes.clear();};
  let flankSpawns=0,flankMissed=0;
  const tracked:{unit:Entity;born:number;kill:number|null}[]=[];
  if(step!==undefined){
   const receipts=trace.probe.receipts;
   trace.probe.receipts=w=>{
    receipts?.(w);
    for(const u of tracked)if(u.kill===null&&u.unit.hp<=0)u.kill=w.time-u.born;
   };
  }
  if(step!==undefined)trace.probe.command=w=>{
   if(w.tick%1800)return;
   const enemies=['ultralisk','roach','ravager','ultralisk'] as const;
   for(const [i,type] of enemies.entries()){
    const target=w.spawnSpecial(type,type==='ultralisk'?'boss':'elite',{x:i%2?1.4:-1.4,z:9+Math.floor(i/2)*2.4},{stage:18,progress:1,density:1});
    if(target){flankSpawns++;tracked.push({unit:target,born:w.time,kill:null});}else flankMissed++;
   }
  };
  if(name==='flanks'||name==='stagger')trace.probe.command=w=>{
   const offset=w.tick%900,cycle=Math.floor(w.tick/900);
   const types=['ultralisk','ravager','mutalisk','hydralisk'] as const;
   for(let i=0;i<4;i++){
    if(offset!==(name==='flanks'?0:i*180))continue;
    const t=types[(i+cycle)%4],tier=t==='ultralisk'?'boss':'elite';
    const unit=w.spawnSpecial(t,tier,{x:i<2?-7:7,z:i%2?-5:5},{stage:18,progress:1,density:1});
    if(unit)flankSpawns++;else flankMissed++;
   }
  };
  const economy=suite==='wallet'?affordableArmy(c):undefined;
  if(setupOnly){
   const {w}=prepare(economy?{...c,army:economy.army}:c);
   trace.probe.start?.(w);ran++;continue;
  }
  const row=encounter(economy?{...c,army:economy.army}:c,field,trial.stride??6,seconds,trace.probe);
  const timedTargets=step===undefined?undefined:tracked.map(t=>({type:t.unit.unitType,born:t.born,kill:t.kill,
   exposure:t.kill??row.seconds-t.born,remaining:Math.max(0,t.unit.hp)+Math.max(0,t.unit.shield??0)}));
  fs.appendFileSync(out,JSON.stringify({key,name,...row,trace:trace.result(),economy,flankSpawns,flankMissed,supplyPaid,timedTargets})+'\n');
 }finally{if(step!==undefined)parameters[axis]=original;}
 done.add(key);
 if(++ran%12===0)console.log(suite,ran,'new',key);
}
console.log(suite,trials.length,'requested,',ran,setupOnly?'validated setups':'new');
