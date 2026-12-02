/** Independent check using the shipping frame loop, sharing only fixtures and enemy placement. */
import assert from 'node:assert/strict';
import {observeWorld} from '../src/simulation/observation';
import {branches,holdout,prepare,seeds} from './lib/nine-encounter-setup.mts';
import {encounterSpawnPoint,encounterWaves} from './lib/nine-encounter-combat.mts';
import {traceEncounter} from './lib/nine-encounter-trace.mts';
import {PLAGUE_BY_ID} from '../src/data/zerg-plague';
import {UNITY_BY_ID} from '../src/data/protoss-unity';
import {affordableArmy} from './qa-nine-encounter-economy.mts';
import type {BuildCardId} from '../src/simulation/progression/build-progress';

if(process.argv.includes('--tune')){
 for(const branch of ['zerg-plague','protoss-unity'] as const)for(const seed of [...seeds,...holdout]){
  const cell={branch,seed,difficulty:'normal' as const,points:12,kit:true,alt:false};
  const primary=prepare(cell).nodes.slice(0,3) as BuildCardId[];
  assert.equal(primary.filter(Boolean).length,3);
  const parameters=branch==='zerg-plague'?PLAGUE_BY_ID['ZPL-B01'].params:UNITY_BY_ID['UNI-G04'].params;
  const axis=branch==='zerg-plague'?'fraction':'roundPct',original=parameters[axis];
  assert(Array.isArray(original));
  for(const alt of [false,true])for(const step of [0,1,2]){
   try{
    parameters[axis]=original.map(v=>Math.round(100*(v+step*(branch==='zerg-plague'?.05:5)))/100);
    const {w,nodes}=prepare({...cell,alt,matchedNodes:primary});
    assert.deepEqual(nodes.slice(0,3),primary);
    w['scheduledStage']=w.stage;w['eventPlan'].length=0;w.visual=()=>{};
    const originalBodies=w.allies().filter(u=>!u.temporary&&!u.summonKind);
    const enemies=(['ultralisk','roach','ravager','ultralisk'] as const).map((type,i)=>{
     const enemy=w.spawnSpecial(type,type==='ultralisk'?'boss':'elite',
      {x:i%2?1.4:-1.4,z:9+Math.floor(i/2)*2.4},{stage:18,progress:1,density:1});
     assert(enemy);return enemy;
    });
    const deadline=30,times=enemies.map(()=>deadline),tracker=traceEncounter();
    let frame=0;
    while(frame<deadline*60&&w.phase==='battle'&&enemies.some(u=>u.hp>0)){
     assert.equal(w.requiresPlayerDecision,false);
     w.step();assert.equal(w.tick,++frame);
     tracker.probe.receipts!(w);
     for(const [i,enemy] of enemies.entries())if(enemy.hp<=0&&times[i]===deadline)times[i]=w.time;
    }
    const trace=tracker.result();
    console.log(JSON.stringify({branch,seed,alt,step,nodes,bossTime:(times[0]+times[3])/2,allTime:Math.max(...times),
     cleared:enemies.every(u=>u.hp<=0),originals:originalBodies.length,survived:originalBodies.filter(u=>u.hp>0).length,
     effect:branch==='zerg-plague'?trace.plagueTickDamage:trace.concertoDamage,
     triggers:branch==='zerg-plague'?trace.spreads:trace.concertoHits}));
   }finally{parameters[axis]=original;}
  }
 }
 process.exit(0);
}

if(process.argv.includes('--chain')){
 for(const branch of branches)for(const seed of seeds){
  const {w,nodes}=prepare({branch,seed,difficulty:'normal',points:12,kit:true,alt:false});
  w['scheduledStage']=w.stage;w['eventPlan'].length=0;w.visual=()=>{};
  const spawn=()=>{const unit=w.spawnSpecial('ultralisk','boss',{x:0,z:10},{stage:18,progress:1,density:1});assert(unit);return unit;};
  let boss=spawn(),cleared=0,damage=0,opening=0,frames=0;
  observeWorld(w,(_id,kind,n,target)=>{if(kind==='damage'&&target?.id===boss.id){damage+=n;if(w.time<=30)opening+=n;}});
  while(frames<3600&&w.phase==='battle'){
   if(boss.hp<=0)boss=spawn();
   assert.equal(w.requiresPlayerDecision,false);
   w.step();assert.equal(w.tick,++frames);
   if(boss.hp<=0)cleared++;
  }
  observeWorld(w,null);
  assert(damage>0&&Number.isFinite(damage));
  console.log(JSON.stringify({branch,seed,nodes,frames,cleared,dps:damage/60,first:opening/30,tail:(damage-opening)/30}));
 }
 process.exit(0);
}
if(process.argv.includes('--gundam-stage')){
 for(const lost of [false,true]){
  const {w}=prepare({branch:'doomsday',seed:17,difficulty:'normal',points:12,kit:true,alt:false});
  const first=w.allies().find(u=>u.temporaryKind==='doomsday-gundam');assert(first);
  if(lost)w.hit(first,1e9,[],1,'zerg',0,1);
  const receipt=structuredClone(w.expedition.doomsday!.gundam),stage=w.stage;
  w.endStage();assert.equal(w.phase,'reward');w.restoreRun(w.captureRun());w.paused=false;
  for(let i=0;i<2&&w.phase==='reward';i++)assert(w.skipReward());
  assert.equal(w.phase,'battle');assert.equal(w.stage,stage+1);
  assert.deepEqual(w.expedition.doomsday!.gundam,receipt);
  assert.equal(w.allies().filter(u=>u.temporaryKind==='doomsday-gundam').length,lost?0:1);
 }
 console.log('Gundam body and return clock preserved through intermission, reload and next stage');
 process.exit(0);
}
const early=process.argv.includes('--early-air'),mixed=early||process.argv.includes('--mixed');
const fields=mixed?['mixed'] as const:['single','ground','air'] as const;
const sides=early?branches.filter(b=>b.startsWith('protoss-')):branches;
const samples=early?[seeds[0],holdout[0]]:mixed?seeds.slice(0,2):seeds;
const environments=mixed&&!early?['normal','hell'] as const:['normal'] as const;
const heroes=early?['artanis','fenix'] as const:[undefined] as const;
for(const branch of sides)for(const seed of samples)for(const difficulty of environments)for(const field of fields)for(const hero of heroes){
 const cell={branch,seed,difficulty,points:early?3:12,kit:true,alt:false};
 const wallet=early?affordableArmy(cell):undefined;
 const funded={...cell,army:wallet?.army};
 const matchedNodes=early?prepare(funded).nodes.filter((id):id is BuildCardId=>!!id):undefined;
 const {w,nodes}=prepare({...funded,matchedNodes},hero);
 if(early){assert.deepEqual(nodes.filter(Boolean),matchedNodes);assert.equal(w.heroes.size,1);assert.equal(w.heroEntity(hero!)?.rank,1);}
 w['scheduledStage']=w.stage;w['eventPlan'].length=0;w.visual=()=>{};
 if(mixed)w.endStage=()=>{}; // The encounter supplies its own finish line, but native stage scaling keeps its duration.
 assert.equal(w['autoWaves'],false);
 const waves=encounterWaves(w,field),cohorts:{at:number;units:ReturnType<typeof w.addUnit>[];clear:number|null}[]=[];
 const spawnBoss=()=>early?w.spawnSpecial('roach','elite',{x:0,z:10},{stage:w.stage,progress:w.stage/18,density:1}):w.spawnSpecial('ultralisk','boss',{x:0,z:10},{stage:18,progress:1,density:1});
 let boss=field==='single'?spawnBoss():undefined,bossKill:number|null=null;
 if(field==='single')assert(boss);
 const start=boss?boss.hp+(boss.shield??0):null;
 const originals=new Set(w.allies().filter(u=>!u.temporary&&!u.summonKind).map(u=>u.id));
 let damage=0,airDamage=0,first:number|null=null,liveFrames=0,state=seed>>>0;
 const draw=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
 observeWorld(w,(_id,kind,n,target)=>{
  if(kind==='damage'&&(mixed|| (boss?target?.id===boss.id:!!target&&!!target.flying===(field==='air')))){damage+=n;first??=w.time;}
  if(early&&kind==='damage'&&target?.flying)airDamage+=n;
 });
 let frames=0;
 while(frames<(mixed?18000:3600)&&(mixed||!boss||boss.hp>0)&&w.phase==='battle'){
  assert.equal(w.requiresPlayerDecision,false);
  if(mixed){
   if(frames===135*60||frames===147*60)assert(w.issueMove({x:0,z:frames===135*60?-6:0}));
   w.battlefieldPointerHeld=(frames>=135*60&&frames<136*60)||(frames>=147*60&&frames<148*60);
   if(frames===165*60){boss=spawnBoss();assert(boss);}
  }
  const batch=waves.get(frames);
  if(batch?.length){
   const units=batch.map(type=>{const p=encounterSpawnPoint(frames,field,draw);return w.addUnit(type,'zerg',p.x,p.z);});
   cohorts.push({at:w.time,units,clear:null});
  }
  if(!mixed&&!boss&&[...w.entities.values()].some(u=>u.owner==='zerg'&&u.hp>0&&!!u.flying===(field==='air')))liveFrames++;
  w.step();assert.equal(w.tick,++frames);
  if(mixed&&boss&&boss.hp<=0&&bossKill===null)bossKill=w.time-165;
  for(const cohort of cohorts)if(cohort.clear===null&&cohort.units.every(u=>u.hp<=0))cohort.clear=w.time-cohort.at;
 }
 observeWorld(w,null);
 const remaining=boss?Math.max(0,boss.hp)+Math.max(0,boss.shield??0):null;
 assert(frames>0&&first!==null&&(start===null||damage+.01>=start-remaining!),branch+' target receipt');
 if(!mixed&&!boss)assert(cohorts.length===3&&liveFrames>0);
 console.log(JSON.stringify({branch,seed,nodes,field,first,start,remaining,seconds:frames/60,killed:boss?boss.hp<=0:null,
  ...(early?{hero,airDamage,mineralCost:wallet!.paid.minerals,gasCost:wallet!.paid.gas,army:wallet!.army}:{}),
  ...(mixed?{difficulty,bossKill,formalStart:originals.size,survived:w.allies().filter(u=>originals.has(u.id)).length}:{}),
  activeSeconds:liveFrames/60,clear:cohorts.map(b=>b.clear),dps:damage/(mixed?300:Math.max(1/60,(boss?frames:liveFrames)/60))}));
}
