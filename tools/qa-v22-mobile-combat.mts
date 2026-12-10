import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Session} from 'node:inspector/promises';
import type {Profiler} from 'node:inspector';
import {pathToFileURL} from 'node:url';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain} from '../src/data/campaign-map';
import {readArchive} from '../src/persistence/archive';
import {pendingBuildChoice} from '../src/simulation/combat/armed-support';
import {World} from '../src/simulation/world';

export type MobileEvents = World['visualEvents'];
export type MobileStep = (world:World, events:MobileEvents)=>void;

export function readLocalCheckpoint(){
 const file=process.env.SC2_QA_REPLAY;
 assert.ok(file,'Set SC2_QA_REPLAY to the local read-only checkpoint');
 try{return readFileSync(file,'utf8');}
 catch{throw Error('Cannot read the local checkpoint');}
}

/** The read-only archive stays in memory. Only aggregate outcomes go to stdout. */
export function openMobileBattle(raw:string) {
 const bundle=readArchive(raw).bundle, run=bundle.run;
 assert.ok(run?.config.campaignMap);
 const world=new World({terrain:campaignTerrain(run.config.campaignMap),equipmentAccount:bundle.equipment});
 world.starship.enabled=true;
 const session=new RunSession(world,null,{run:null,savedAt:0,notice:'',storageMode:'temporary'});
 const ticket=session.prepareLoad(raw);
 assert.ok(session.commitLoad(ticket.id,'ready','ready'));
 assert.deepEqual([world.stage,world.tick,world.phase,world.rewardRound],[17,99000,'reward','random']);
 for(const card of ['BIO-O01','BIO-O03'] as const){
  const offer=pendingBuildChoice(world);
  assert.ok(offer?.offers.includes(card));
  assert.ok(world.claimBuildChoice(offer.id,world.expedition.shopRevision,card));
 }
 assert.equal(pendingBuildChoice(world),undefined);
 assert.ok(world.finishIntermission());
 assert.deepEqual([world.stage,world.tick,world.phase],[18,99000,'battle']);
 return world;
}

/** untilTick is the absolute simulation tick, including the 99,000 campaign steps before stage 18. */
export function advanceMobileBattle(world:World,untilTick:number,onStep?:MobileStep) {
 while(world.tick<untilTick){
  const before=world.tick,serial=world.visualSerial;
  world.step();
  assert.equal(world.tick,before+1,'Battle paused before the requested tick');
  if(onStep)onStep(world,world.visualSerial>serial?world.visualEvents.filter(e=>e.serial>serial):[]);
 }
}

function sampleReport(p:Profiler.Profile){
 const nodes=new Map(p.nodes.map(n=>[n.id,n])), parents=new Map<number,number>();
 for(const n of p.nodes)for(const child of n.children??[])parents.set(child,n.id);
 const inclusive=new Map<string,number>(),exclusive=new Map<string,number>(),paths=new Map<string,number>();
 const total=(values:Map<string,number>,key:string,us:number)=>values.set(key,(values.get(key)??0)+us);
 for(const [i,id] of (p.samples??[]).entries()){
  const us=p.timeDeltas?.[i]??0;
  const stack:string[]=[];
  for(let at:number|undefined=id;at!==undefined;at=parents.get(at)){
   const f=nodes.get(at)!.callFrame;
   stack.push((f.functionName||'callback')+'@'+(f.url.split('/').pop()?.split('?')[0]||'native'));
  }
  total(exclusive,stack[0],us);
  for(const label of new Set(stack))total(inclusive,label,us);
  total(paths,stack.slice(0,5).join(' < '),us);
 }
 const top=(m:Map<string,number>,n:number)=>[...m].sort((a,b)=>b[1]-a[1]).slice(0,n).map(([label,t])=>[label,+((t/1000).toFixed(1))]);
 return {samples:p.samples?.length,selfMs:top(exclusive,25),inclusiveMs:top(inclusive,38),stackMs:top(paths,18)};
}

export async function profileMobileCombat(raw:string){
 const w=openMobileBattle(raw);
 let firstHit:number|undefined;
 advanceMobileBattle(w,100200,(world,events)=>{
  if(!firstHit&&events.some(e=>e.kind==='hit'&&e.hitSourceId!==undefined&&world.body(e.hitSourceId)?.owner==='terran'))firstHit=world.tick;
 });
 assert.ok(firstHit);
 await new Promise<void>(resolve=>setImmediate(resolve));
 const profiler=new Session();
 profiler.connect();
 try{
  await profiler.post('Profiler.enable');
  await profiler.post('Profiler.setSamplingInterval',{interval:400});
  await profiler.post('Profiler.start');
  const count=w.entities.size,shots=w.stats.shots,heal=w.stats.healed,cpu=process.threadCpuUsage(),start=performance.now();
  advanceMobileBattle(w,100560);
  const wallMs=performance.now()-start,work=process.threadCpuUsage(cpu);
  const report=sampleReport((await profiler.post('Profiler.stop')).profile);
  console.log(JSON.stringify({firstHit,from:100200,to:w.tick,entityCounts:[count,w.entities.size],shots:w.stats.shots-shots,healed:w.stats.healed-heal,
   wallMs:Math.round(wallMs),threadMs:Math.round((work.user+work.system)/1000),...report}));
 }finally{profiler.disconnect();}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const raw=readLocalCheckpoint();
 if(process.argv[2]==='--render-witness'){
  const {makeRenderWitness}=await import('./qa-v22-weapon-requests.mts');
  const w=openMobileBattle(raw),witness=makeRenderWitness(w);
  advanceMobileBattle(w,100560,witness.step);
  console.log(JSON.stringify(witness.finish()));
 }else await profileMobileCombat(raw);
}
