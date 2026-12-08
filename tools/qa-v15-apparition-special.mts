import assert from 'node:assert/strict';
import type {Page} from '@playwright/test';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {SaveRepository} from '../src/persistence/save-repository';
import {createContentPlan} from '../src/simulation/progression/run-content';
import {grantEquipment} from '../src/simulation/starship/inventory';
import {World} from '../src/simulation/world';
import {action} from './qa-v15-residency-final.mts';

// Stage time and the starting roster are controlled. The content plan itself
// offers the free resources ticket, which goes through the normal purchase.
export function specialFixture(recall=false){
 const seed=Array.from({length:64},(_,i)=>i+1).find(n=>createContentPlan(n,'terran','easy').stages[3].ticket[0]==='resources');
 assert.ok(seed);
 const map=chooseCampaignMap(seed),world=new World({seed,race:'terran',difficulty:'easy',terrain:campaignTerrain(map)});
 world.starship.enabled=true;
 if(world.starship.account.tutorial)world.starship.account.tutorial.status='completed';
 let slots:(string|null)[]=[null,null,null];
 const repository=new SaveRepository({read:async()=>slots.slice(),commit:async(raw,expected)=>{
  assert.equal(expected,slots[0]);slots=[raw,slots[0],slots[1]];
 }});
 const session=new RunSession(world,repository,{run:null,savedAt:0,notice:''});
 const ticket=session.prepareNewRun('terran','easy',world.permanentProfile.activePresetFor('terran'),null,map);
 const uuid=Object.getOwnPropertyDescriptor(crypto,'randomUUID');
 Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>recall?'03ab148c-6542-4b2f-9d6e-0c4dd429a367':'f76777dd-ff72-4705-a8e3-5975c3a6c5d7'});
 try{assert.ok(session.commitNewRun(ticket.id,'fixture','fixture'),session.message);}
 finally{if(uuid)Object.defineProperty(crypto,'randomUUID',uuid);else Reflect.deleteProperty(crypto,'randomUUID');}
 world.stage=3;
 world.prepareStage();
 world.time=world.stageStartedAt+world.duration;
 world.tick=Math.round(world.time*60);
 world.stageElapsed=world.duration;
 world.endStage();
 assert.equal(world.specialStages.ticket?.kind,'resources');
 if(world.rewardRound==='building')assert.ok(world.skipReward());
 const offer=world.rewards.find(r=>r.id==='special-ticket.resources') as {offerId?:string}|undefined;
 assert.ok(offer?.offerId,'No official free challenge card');
 let itemId:string|undefined;
 if(recall){
  const a=world.starship.account,item=grantEquipment(a,{template:'special.recall.4',race:'terran',slot:'defense3'},'late-recall-fixture',
   {kind:'backpack',run:world.runId!});
  assert.ok(item.ok);itemId=item.value.id;world.changed();
 }else {
  assert.ok(world.choose(offer.offerId),'Official free card purchase did not claim the ticket');
  assert.ok(world.specialStages.ticket?.claimed);
 }
 const raw=writeArchive(readArchive(session.exportJSON()).bundle,1796688000000);
 const preview=session.inspectSave(raw);
 assert.equal(preview.bundle.run?.state.specialStages.ticket?.claimed,!recall);
 return {raw,seed,runId:world.runId,stage:world.stage,itemId};
}

export async function verifySpecialStage(page:Page,runId:string|null,scratch:string,enter:()=>Promise<void>,depart:()=>Promise<void>){
 await enter();
 await page.evaluate(() => {
  const g=window as any;
  const {qaWorld:w,qaView:v,qaReady:r}=g,entryTerrain=w.terrain;
  const log:any[]=[], read=()=>{
   const stage=w.specialStages.active;
   return {stage:w.stage,runId:w.runId,tick:w.tick,kind:stage?.kind??null,phase:stage?.phase??null,
    sameMap:w.terrain===entryTerrain,mapReady:v.specialMapReady,result:w.specialStages.last?.result??null,
    assetsPending:v.assetsPending,gate:r.state.kind,diagnostic:w.diagnosticRun,errors:v.modelErrors.slice(),
    alpha:[...v.gpu.values()].reduce((n:number,b:any)=>n+b.apparitionMeshes.filter((m:any)=>m.parent===v.scene).length,0)};
  };
  let prior='',request=0;
  const loop=()=>{
   const current=read();
   const signature=JSON.stringify([current.stage,current.phase,current.sameMap,current.mapReady,current.gate,current.alpha]);
   if(signature!==prior){prior=signature;log.push(current);}
   if(log.length<200)request=requestAnimationFrame(loop);
  };
  loop();
  g.qaSpecial={read,log,stop:()=>cancelAnimationFrame(request)};
 });
 await depart();
 await page.waitForFunction(()=> (window as any).qaSpecial.read().phase==='active',null,{timeout:95_000});
 const active=await page.evaluate(()=>(window as any).qaSpecial.read());
 assert.deepEqual([active.stage,active.kind,active.sameMap,active.mapReady,active.diagnostic,active.alpha],
  [4,'resources',false,true,true,0]);
 await page.screenshot({path:scratch+'/special-active.png'});
 await page.waitForFunction(()=>{
  const s=(window as any).qaSpecial.read();
  return !s.phase&&s.stage===4&&s.sameMap&&s.mapReady&&s.tick>0;
 },null,{timeout:140_000});
 const witness=await page.evaluate(()=>{
  const g=window as any,probe=g.qaSpecial;probe.stop();return {last:probe.read(),log:probe.log};
 });
 assert.equal(witness.last.runId,runId);
 assert.deepEqual([witness.last.result,witness.last.diagnostic,witness.last.alpha,witness.last.errors],['timeout',false,0,[]]);
 assert.ok(witness.log.some((s:any)=>s.phase==='loading'&&!s.sameMap));
 assert.ok(witness.log.every((s:any)=>!s.phase||!s.gate));
 assert.ok(witness.log.every((s:any)=>s.alpha===0));
 await page.screenshot({path:scratch+'/special-returned.png'});
 return {active,...witness};
}

export async function verifyLateRecall(page:Page,item:string,scratch:string,enter:()=>Promise<void>){
 await enter();
 const before=await page.evaluate(id=>{
  const {qaWorld:w,qaView:v,qaReady:r}=window as any;
  const clones=()=>[...v.gpu.values()].flatMap((b:any)=>b.apparitionMeshes.filter((m:any)=>m.parent===v.scene));
  if(clones().length||w.phase!=='reward')throw Error('Expected a previously omitted alpha pass in the shop');
  const result=w.equipItem(id,'defense3');
  if(!result.ok)throw Error(result.error);
  const initial={tick:w.tick,stage:w.stage,runId:w.runId};let observed:number[]=[];
  const warm=v.warmPresentationBatches;
  v.warmPresentationBatches=function(...args:any[]){
   observed=clones().map((m:any)=>m.id);
   v.warmPresentationBatches=warm;
   throw Error('QA: interrupted before required transparent first draw');
  };
  (window as any).qaLate={
   failed:()=>({tick:w.tick,stage:w.stage,phase:r.state.phase,missing:v.unitApparitionsMissing,observed}),
   run:()=>{
    const step=w.step,render=v.render;let events:any[]|undefined,draws:any[]=[];
    w.step=function(){
     if(!events&&w.phase==='battle'){
      const u=w.allies().find((b:any)=>!b.heroId&&b.hp>0);
      const target=Array.from({length:16},(_,i)=>i*Math.PI/8)
       .map(a=>w.freePosition(u.unitType,{x:w.anchor.x+18*Math.cos(a),z:w.anchor.z+18*Math.sin(a)},0,2))
       .find(p=>p&&Math.hypot(p.x-w.anchor.x,p.z-w.anchor.z)>16);
      if(!target)throw Error('No in-bounds lagging body');
      Object.assign(u,target,{prev:{...target}});
      w.starship.numbers.set('recall-lag:'+u.id,w.time-2.1);
      const result=step.call(w);
      events=[...w.starship.projections].filter(([,p]:any)=>p.kind==='recall').map(([id,p]:any)=>({id,origin:p.origin,tick:w.tick,point:{x:w.entities.get(id)?.x,z:w.entities.get(id)?.z}}));
      // Bring the existing actor inside the current camera for a single fixed-step picture.
      for(const e of events){const body=w.entities.get(e.id);body.x=w.anchor.x+1;body.z=w.anchor.z+2;body.prev={x:body.x,z:body.z};}
      w.paused=true;
      w.step=step;
      return result;
     }
     return step.call(w);
    };
    const handlers=new Map();
    for(const m of clones()){
     const old=m.onBeforeRender;
     handlers.set(m,old);
     m.onBeforeRender=function(...args:any[]){
      if(events?.length&&m.count){
       const alpha=m.geometry.getAttribute('unitApparition');
       const values=Array.from({length:m.count},(_,i)=>alpha.getW(i)).filter(x=>x<1);
       if(values.length)draws.push({id:m.id,count:m.count,alpha:values,material:m.material.id??m.material[0].id});
      }
      return old.apply(this,args);
     };
    }
    v.render=function(...args:any[]){
     const result=render.apply(this,args);
     if(events?.length&&draws.length){
      v.render=render;
      for(const [m,old] of handlers)m.onBeforeRender=old;
      (window as any).qaLate.receipt={events,draws,tick:w.tick,missing:v.unitApparitionsMissing,ids:clones().map((m:any)=>m.id)};
     }
     return result;
    };
   },
  };
  return initial;
 },item);
 await action(page,'skip').click();
 await page.waitForFunction(()=>(window as any).qaLate.failed().phase==='error',null,{timeout:150_000});
 const failed=await page.evaluate(()=>(window as any).qaLate.failed());
 assert.deepEqual([failed.tick,failed.stage,failed.missing],[before.tick,before.stage,true]);
 assert.ok(failed.observed.length>0);
 await action(page,'flow-cancel').click();
 const cancelled=await page.evaluate(()=>(window as any).qaLate.failed());
 assert.deepEqual([cancelled.tick,cancelled.stage,cancelled.phase,cancelled.missing],[before.tick,before.stage,'idle',true]);
 // Hold the first legal simulation step until the former clones can be observed.
 await page.evaluate(()=>{
  const g=window as any,w=g.qaWorld;
  const finish=w.skipReward;
  w.skipReward=function(...args:any[]){
   const result=finish.apply(this,args);
   if(w.phase==='battle'){w.skipReward=finish;g.qaLate.run();}
   return result;
  };
 });
 await action(page,'skip').click();
 await page.waitForFunction(()=>(window as any).qaLate.receipt,null,{timeout:170_000});
 const receipt=await page.evaluate(()=>(window as any).qaLate.receipt);
 assert.equal(receipt.tick,before.tick+1);
 assert.equal(receipt.missing,false);
 assert.ok(failed.observed.every((id:number)=>receipt.ids.includes(id)),'Retry must reuse the original transparent Objects');
 assert.ok(receipt.events.length>0&&receipt.draws.some((d:any)=>d.alpha.some((a:number)=>Math.abs(a-.7)<.0001)));
 await page.screenshot({path:scratch+'/late-recall.png'});
 return {before,failed:{...failed,observed:failed.observed.length},cancelled:{...cancelled,observed:cancelled.observed.length},
  receipt:{...receipt,ids:receipt.ids.length}};
}
