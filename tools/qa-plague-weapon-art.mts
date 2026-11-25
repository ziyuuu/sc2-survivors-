import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from '@playwright/test';
import {plagueScenario} from '../preview/zerg-plague-20261124/scenarios';
import type {PlagueId} from '../src/data/zerg-plague';

const cases=[
 ['W01','solo','blade'],['W02','hydra-close','blade'],['W02','heavy','blade'],
 ['W02','ultralisk','blade'],['W01','scythe','blade'],['W03','roach-shot','flight'],
 ['W03','ravager','flight'],['W03','devourer','flight'],['W05','infective','flight'],
 ['W05','viper','spray'],['W05','queen-air','flight'],['W05','volatile','windup'],
 ['W05','spine','none'],['W09','lurker','none'],
] as const;
const base='http://127.0.0.1:15324/preview/zerg-plague-20261124/';
const browser=process.argv.includes('--timings')?undefined:await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
const screenshots=process.env.PLAGUE_SCREEN;
try{
 if(screenshots)await mkdir(screenshots,{recursive:true});
 const page=await browser?.newPage({viewport:{width:1280,height:800}});
 const errors:string[]=[];
 page?.on('pageerror',e=>errors.push(e.message));
 page?.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 for(const [short,cargo,kind] of cases){
  if(process.env.PLAGUE_CASE&&!process.env.PLAGUE_CASE.split(',').includes(cargo))continue;
  const id=('ZPL-'+short) as PlagueId;
  const {world:w,leadId}=plagueScenario({id,rank:3,cargo}),lead=w.entities.get(leadId)!;
  let found=false;
  for(let i=0;i<600;i++){
   w.step();const age=w.time-lead.lastShotAt;
   found=kind==='flight'?w.weaponFlights.some(f=>f.source.id===leadId&&!!f.source.plagueOrigin?.venom&&Math.hypot(f.point.x-f.from.x,f.point.z-f.from.z)>1.35):
    kind==='windup'?lead.windup>0&&lead.pendingTarget!==null:
    kind==='none'?!!lead.plagueOrigin?.spine&&age>.02:
    !!lead.plagueOrigin&&(kind==='blade'?!!lead.plagueOrigin.melee:lead.plagueOrigin.venom==='infective')&&age>.055&&age<.14;
   if(found)break;
  }
  assert.ok(found,'missing native attack '+cargo);
  const at=w.time.toFixed(4);console.log(short,cargo,kind,at);
  if(!page)continue;
  const url=base+'?card='+id+'&rank=3&cargo='+cargo+'&at='+at;
  await page.goto(url,{waitUntil:'commit'});
  await page.waitForFunction(()=>!!(window as any).plagueShowcase?.report().ready,null,{timeout:240000});
  const result=await page.evaluate((key)=>{
   const api=(window as any).plagueShowcase;
   const r=api.advance(0);return {counts:r.effects?.weapon,errors:r.modelErrors,time:r.time,kind:key};
  },kind);
  assert.deepEqual(result.errors,[]);assert.deepEqual(errors,[]);
  if(kind==='none')assert.ok(Object.values(result.counts??{}).every(n=>n===0));
  else assert.ok(result.counts?.[kind]>0,JSON.stringify({cargo,...result}));
  if(screenshots)await page.screenshot({path:path.join(screenshots,short+'-'+cargo+'.png')});
  if(cargo==='solo'||cargo==='roach-shot'){
   await page.goto(url.replace('rank=3','rank=0'),{waitUntil:'commit'});
   await page.waitForFunction(()=>!!(window as any).plagueShowcase?.report().ready,null,{timeout:240000});
   const clear=await page.evaluate(()=>(window as any).plagueShowcase.advance(0));
   assert.ok(Object.values(clear.effects?.weapon??{}).every(n=>n===0),'unowned coating');
   if(screenshots)await page.screenshot({path:path.join(screenshots,short+'-baseline.png')});
  }
 }
}finally{await browser?.close();}
