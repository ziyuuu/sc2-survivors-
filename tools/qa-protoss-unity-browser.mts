import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {UNITY_CARDS} from '../src/data/protoss-unity';
const base=process.env.SC2_UNITY_URL??'http://127.0.0.1:15328/preview/protoss-unity-20261127/',out=process.env.SC2_UNITY_FRAMES??'reports/local/unity-frames';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});page.setDefaultTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 await page.goto(base+'cards.html');
 if(process.argv.includes('--steady')){
  await page.goto(base+'?card=UNI-O03&rank=2&at=.8');
  await page.waitForFunction(()=>(window as any).unityShowcase?.report().ready,null,{timeout:180000});
  for(const [detail,projections] of [['full',false],['full',true],['low',true]] as const){
   const result=await page.evaluate(async ({detail,projections})=>(window as any).unityShowcase.sampleSteady(detail,projections),{detail,projections});
   assert.deepEqual(result.modelErrors,[]);console.log('steady',JSON.stringify(result));
  }assert.deepEqual(errors,[]);
 }else{
 const ids=new Set<string>();
 if(!process.argv.includes('--battle-only')&&!process.argv.includes('--soak')){
 for(let i=0;i<15;i++){
  await page.locator('.im-heading select').selectOption(String(i));
  for(const c of UNITY_CARDS.slice(i*3,i*3+3)){
   const card=page.locator('[data-action="review-card"][data-id="'+c.id+'"]').first();await card.click();
   const dialog=page.locator('dialog[open]');assert.equal(await dialog.locator('h2').textContent(),c.name);
   const links=await dialog.locator('a[data-trial]').evaluateAll(a=>a.map(n=>n.getAttribute('href')));
   for(const rank of [0,1,2,3])assert.ok(links.some(link=>link?.includes('card='+c.id+'&amp;rank='+rank)||link?.includes('card='+c.id+'&rank='+rank)),c.id+' '+rank);
   ids.add(c.id);await page.keyboard.press('Escape');
  }
 }
 console.log('gallery',ids.size,'cards and',ids.size*4,'rank links');
 for(const [width,height] of [[844,390],[390,844]]){
  await page.setViewportSize({width,height});await page.locator('.im-heading select').selectOption('0');
  await page.waitForFunction(()=>{const grid=document.querySelector('#reward-cards')!.getBoundingClientRect();return grid.left>=-2&&grid.right<=innerWidth+3;},{},{timeout:3000});console.log('catalogue viewport',width,height);
 }
 }
 await page.setViewportSize({width:1280,height:800});
 for(const [id,at] of [['UNI-B01',.83],['UNI-N01',1.05],['UNI-O03',.95]] as const){
  await page.goto(base+'?card='+id+'&rank=2&at='+at);
  await page.waitForFunction(()=>{const r=(window as any).unityShowcase?.report();return r?.ready||r?.error;},{},{timeout:180000});
  const report=await page.evaluate(()=>(window as any).unityShowcase.report());assert.ok(report.ready,JSON.stringify(report));assert.deepEqual(report.modelErrors,[]);assert.ok(report.visuals.vertices>0,JSON.stringify(report.visuals));
  for(const detail of ['full','medium','low']){
   await page.evaluate(d=>(window as any).unityShowcase.setCombatDetail(d),detail);
   await page.screenshot({path:out+'/'+id+'-'+detail+'.png'});
  }console.log(id,report.visuals,report.events.length);
  await page.locator('#retreat').click();await page.locator('#replay').click();
  await page.waitForFunction(()=>(window as any).unityShowcase.report().ready,{},{timeout:180000});
 }
 if(process.argv.includes('--all-frames')){
  let measured=0;
  for(const c of UNITY_CARDS){
   for(const rank of [0,1,2,3]){
    const report=await page.evaluate(async ({id,rank})=>(window as any).unityShowcase.observe(id,rank),{id:c.id,rank});
    assert.equal(report.visuals.cards.includes(c.short),rank>0,c.id+' rank '+rank+' at '+report.time+' receipts '+JSON.stringify(report.events.slice(-4)));
    assert.deepEqual(report.modelErrors,[],c.id);measured++;
   }console.log('real frames',c.id,measured);
  }
 }
 if(process.argv.includes('--soak')){
  for(const label of ['single','ground-pack','five-families'])for(const detail of ['full','low']){
   const run=await page.evaluate(async ({label,detail})=>(window as any).unityShowcase.sampleSoak(label,detail),{label,detail});
   assert.ok(Math.abs(run.time-120)<.0001);assert.deepEqual(run.modelErrors,[]);console.log('render samples',JSON.stringify(run));}
 }
 assert.deepEqual(errors,[]);
 }
}finally{await browser.close();}
