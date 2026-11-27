import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base='http://127.0.0.1:15326/preview/protoss-psionic-20261126/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
 const dir=process.env.SC2_PROTOSS_QA_FRAMES??'reports/local/protoss-review-check';await fs.mkdir(dir,{recursive:true});
 for(const size of [{width:1280,height:800},{width:844,height:390},{width:390,height:844}]){
  await page.setViewportSize(size);await page.goto(base+'cards.html?card=PSI-G01&detail=1');await page.locator('dialog[open]').waitFor();
  assert.equal(await page.locator('dialog li a').count(),3);assert.equal(await page.locator('#reward-cards [data-trial]').count(),9);await page.locator('dialog button').click();
  await page.screenshot({path:dir+'/cards-'+size.width+'.png'});}
 const ids=new Set<string>();
 const select=page.locator('.im-heading select');
 for(const value of await select.locator('option').evaluateAll(o=>o.map(v=>(v as HTMLOptionElement).value))){
  await select.selectOption(value);for(const c of await page.locator('#reward-cards .im-card').all()){
   const id=(await c.getAttribute('data-card-id'))!;ids.add(id);
   assert.equal(await c.locator('[data-trial]').count(),3);
   assert.equal(await c.locator('.branch-mark[data-branch="protoss-psionic"]').count(),/PSI-[NO]/.test(id)?0:1,id);
  }
 }
 assert.equal(ids.size,45);console.log('45 张图鉴，135 个档位入口，33 张普通牌分支标志');
 await page.setViewportSize({width:1280,height:800});
 await page.goto(base+'?unit=dark_templar');
 for(const key of ['dark_templar','supplicant','reaver','disruptor','tempest','mothership','PSI-G01','PSI-O02','PSI-P04','PSI-O01']){
  if(key.startsWith('PSI'))await page.locator('#card').selectOption(key);
  else if(key!=='dark_templar')await page.locator('#unit').selectOption(key);
  await page.waitForFunction((k)=>{const r=(window as any).psionicShowcase?.report();return r&&(r.error||r.ready&&(r.unit===k||!r.unit&&r.option.id===k));},key,{timeout:180000});
  const r=await page.evaluate(id=>{
   const showcase=(window as any).psionicShowcase;
   if(id!=='PSI-O02')return showcase.advance(2);
   let frame=showcase.report();
   for(let i=0;i<180&&!frame.events.some((e:{id:string;at:number})=>e.id==='column-impact'&&frame.time-e.at<.3);i++)frame=showcase.advance(.05);
   return frame;
  },key);
  if(key==='PSI-O02')assert.ok(r.events.some((e:{id:string;point?:unknown})=>e.id==='column-impact'&&e.point));
  assert.ok(r.ready,r.error);assert.deepEqual(r.modelErrors,[]);assert.equal(r.error,'');assert.deepEqual(errors,[]);
  await page.screenshot({path:dir+'/'+key+'.png'});console.log(key,r.time,r.shots,r.events.length);
  if(key==='PSI-P04'||key==='PSI-O01'){
   const short=key.slice(4);
   for(const detail of ['full','low'] as const){
    const frame=await page.evaluate(({short,detail})=>{
     const show=(window as any).psionicShowcase;
     let result=show.setCombatDetail(detail);
     for(let i=0;i<120&&!result.visuals.cards.includes(short);i++)result=show.advance(.05);
     return result;
    },{short,detail});
    assert.equal(frame.visuals.detail,detail);assert.ok(frame.visuals.cards.includes(short),key+' '+detail);
    assert.ok(frame.visuals.vertices>0);assert.equal(frame.visuals.clipped,false);assert.deepEqual(frame.modelErrors,[]);
    await page.screenshot({path:dir+'/'+key+'-'+detail+'.png'});
   }
   await page.evaluate(()=>(window as any).psionicShowcase.setCombatDetail('full'));
  }
 }
 await page.locator('#retreat').click();assert.ok((await page.evaluate(()=>(window as any).psionicShowcase.report())).order);
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
