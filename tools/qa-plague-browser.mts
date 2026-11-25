import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:15324/preview/zerg-plague-20261124/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors:string[]=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,400));}});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 await page.goto(base+'cards.html',{waitUntil:'commit'});await page.locator('.im-heading select').waitFor({timeout:100000});
 const cards=new Set<string>();
 for(let n=0;n<15;n++){
  await page.locator('.im-heading select').selectOption(String(n));
  const links=await page.locator('a[data-trial]').evaluateAll(a=>a.map(v=>(v as HTMLAnchorElement).href));
  assert.equal(links.length,9);for(const href of links){assert.equal(new URL(href).pathname,new URL(base).pathname);cards.add(href);}
 }
 assert.equal(cards.size,135);
 await page.locator('.im-heading select').selectOption('11');
 if(process.env.PLAGUE_SCREEN)await page.screenshot({path:process.env.PLAGUE_SCREEN+'/gallery.png'});
 for(const [width,height] of [[1280,800],[844,390],[390,844]]){
  await page.setViewportSize({width,height});await page.locator('[data-action="review-card"]').first().click();
  assert.equal(await page.locator('dialog[open] ol li').count(),3);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.locator('dialog button').click();
 }
 await page.setViewportSize({width:1280,height:800});
 async function waitScene(id:string,level:number){
  let progress='',lastMove=Date.now();
  for(;;){
   const state=await page.evaluate(()=>{const r=(window as any).plagueShowcase?.report();return {ready:r?.ready,error:r?.error,id:r?.option.id,rank:r?.option.rank,label:document.querySelector('#state')?.textContent,resources:performance.getEntriesByType('resource').length};});
   if(state.error)throw Error(state.error);
   if(state.ready&&state.id==='ZPL-'+id&&state.rank===level)return;
   assert.deepEqual(errors,[]);
   const stamp=state.label+'/'+state.resources;
   if(stamp!==progress){lastMove=Date.now();progress=stamp;}
   assert.ok(Date.now()-lastMove<300000,id+' 实战加载停滞 '+stamp);
   await new Promise(resolve=>setTimeout(resolve,700));
  }
 }
 let first=true;
 for(const [id,level,at] of [['W05',3,3],['N01',2,4],['O01',3,9],['O03',3,8]] as const){
  if(process.env.PLAGUE_SCENES&&!process.env.PLAGUE_SCENES.split(',').includes(id))continue;
  if(first){
   await page.goto(base+'?card=ZPL-'+id+'&rank='+level,{waitUntil:'commit',timeout:120000});first=false;
  }else{
   await page.locator('#card').selectOption('ZPL-'+id);await waitScene(id,1);
   await page.locator('[data-rank="'+level+'"]').click();
  }
  await waitScene(id,level);
  const r=await page.evaluate(n=>(window as any).plagueShowcase.advance(n),at+.12);
  assert.ok(r.ready,[r.error,...errors].join("\n").slice(0,4000));assert.deepEqual(r.modelErrors,[]);assert.ok(r.effects?.instances>0,id+' has no visible plague layers');assert.ok(r.totals[id]>0);
  if(process.env.PLAGUE_SCREEN)await page.screenshot({path:process.env.PLAGUE_SCREEN+'/'+id+'.png'});
  await page.locator('#retreat').click();await page.locator('#pause').click();
  if(id==='O03'){
   for(const [width,height] of [[844,390],[390,844]]){
    await page.setViewportSize({width,height});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.ok(await page.locator('#replay').isVisible());
   }
   await page.setViewportSize({width:1280,height:800});
   await page.locator('#replay').click();
   await page.waitForFunction(()=>!!(window as any).plagueShowcase?.report().ready,null,{timeout:240000});
  }
  console.log(JSON.stringify({id,instances:r.effects.instances,dots:r.dots,debuffs:r.debuffs,scene:r.time}));
 }
 assert.deepEqual(errors,[]);console.log('135 gallery links, three layouts, GPU scenes '+(process.env.PLAGUE_SCENES??'W05,N01,O01,O03'));
}finally{await browser.close();}
