import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const old=process.argv.includes('--before');
const out='reports/local/unity-review-nov28/'+(old?'before':'after');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 const base='http://127.0.0.1:15328/preview/protoss-unity-20261127/';
 const ready=async()=>{await page.waitForFunction(()=>(window as any).unityShowcase?.report().ready,null,{timeout:240000});};
 async function open(id:string,rank:number,at:number,cargo='solo'){
  await page.goto(base+'?card=UNI-'+id+'&rank='+rank+'&cargo='+cargo+'&at='+at);
  await ready();
 }
 async function snap(name:string){
  const s=await page.evaluate(()=>(window as any).unityShowcase.report());assert.deepEqual(s.modelErrors,[]);await page.screenshot({path:out+'/'+name+'.png'});return s;
 }
 await open('O03',2,.8);
 await snap('colossus');
 if(!old){
  await page.evaluate(()=>(window as any).unityShowcase.setCombatDetail('low'));
  await snap('colossus-low');
  const motion=await page.evaluate(()=>{
   const demo=(window as any).unityShowcase;
   let before=demo.report().visuals.colossus,maxStep=0,maxTurn=0,startCount=0;const starts=new Set();
   for(let frame=0;frame<190;frame++){
    const state=demo.advance(1/60),after=state.visuals.colossus;
    maxStep=Math.max(maxStep,Math.hypot(after.x-before.x,after.z-before.z));
    maxTurn=Math.max(maxTurn,Math.abs(after.yaw-before.yaw));before=after;
    for(const e of state.events)if(e.id==='O03'&&e.phase==='launch')starts.add(e.serial);
   }
   startCount=starts.size;return {maxStep,maxTurn,startCount};
  });
  assert.ok(motion.maxStep<.25&&motion.maxTurn<=4/60+1e-6&&motion.startCount>=2,JSON.stringify(motion));console.log('rendered motion',motion);
  await page.evaluate(()=>(window as any).unityShowcase.setCombatDetail('full'));
 }
 for(const id of (old?['N02']:['G04','G05','N02','N03','O02','B05','B09','P05','P06'])){
  await page.evaluate(async id=>await (window as any).unityShowcase.observe('UNI-'+id,2),id);
  const s=await snap(id);
  assert.ok(s.events.some((e:any)=>e.id===id),id);
 }
 for(const rank of (old?[2]:[1,2,3])){
  await open('N05',rank,7,'split');
  await snap('phantom-'+rank);
 }
 assert.deepEqual(errors,[]);console.log('Captured actual game frames with no model or page errors',out);
}finally{await browser.close();}
