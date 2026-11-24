import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const root=process.env.SC2_EVO_PREVIEW??'http://127.0.0.1:15323/preview/zerg-evolution-20261123/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 page.setDefaultNavigationTimeout(120000);
 await page.goto(root+'cards.html',{waitUntil:'commit'});
 await page.locator('[data-trial]').first().waitFor({timeout:120000});
 for(const [width,height] of [[1280,800],[860,415],[415,860]]){
  await page.setViewportSize({width,height});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.equal(await page.locator('#reward-cards [data-trial]').count(),9);
  await page.locator('select').first().selectOption('14');assert.ok(await page.getByRole('heading',{name:'异形'}).count());
  await page.locator('select').first().selectOption('0');
 }
 await page.setViewportSize({width:1280,height:800});
 const seen=new Set<string>();
 for(let group=0;group<15;group++){
  await page.locator('select').first().selectOption(String(group));
  const panels=page.locator('#reward-cards article');
  for(let card=0;card<3;card++){
   const panel=panels.nth(card),id=await panel.locator('[data-trial]').first().getAttribute('data-trial');
   assert.ok(id&&!seen.has(id));seen.add(id);
   await panel.locator('[data-action="review-card"]').first().click();
   const dialog=page.locator('#card-details');await dialog.waitFor();
   assert.equal(await dialog.locator('ol li').count(),3);
   for(const rank of [1,2,3])assert.ok((await dialog.locator('ol [data-rank="'+rank+'"]').getAttribute('href'))?.includes('card='+id+'&rank='+rank));
   if(id.startsWith('EVO-O'))assert.ok((await dialog.innerText()).includes('自动成熟'));
   await dialog.getByRole('button',{name:'关闭'}).click();
  }
 }
 assert.equal(seen.size,45);
 console.log('已打开 45 张卡牌详情并核对 135 个档位链接');
 await page.locator('select').first().selectOption('0');
 await page.locator('[data-trial="EVO-W01"][data-rank="2"]').first().click();
 await page.waitForFunction(()=>{const r=(window as any).evolutionShowcase?.report();return r?.ready||r?.error;},undefined,{timeout:180000});
 let r=await page.evaluate(()=>(window as any).evolutionShowcase.report());assert.ok(r.ready,JSON.stringify({error:r.error,models:r.modelErrors}));assert.equal(r.option.rank,2);
 await page.getByRole('button',{name:'暂停',exact:true}).click();
 r=await page.evaluate(()=>(window as any).evolutionShowcase.advance(3));assert.ok(r.damage>0&&r.units.length);
 for(const [width,height] of [[860,415],[415,860],[1280,800]]){
  await page.setViewportSize({width,height});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  for(const id of ['#replay','#pause','#retreat','#card']){const box=await page.locator(id).boundingBox();assert.ok(box&&box.width>0&&box.x>=-1&&box.x+box.width<=width+1,id+' '+width);}
 }
 await page.locator('details summary').click();
 await expect(page.locator('#records')).toContainText('实际伤害',{timeout:15000});
 await page.locator('details summary').click();
 await page.locator('#retreat').click();
 await page.waitForFunction(()=>{const order=(window as any).evolutionShowcase.report().order;return order?.point.z===-12;});
 const beforeClick=await page.evaluate(()=>(window as any).evolutionShowcase.report().order.issuedAt);
 await page.locator('#battle').click({position:{x:740,y:380}});
 await page.waitForFunction(t=>(window as any).evolutionShowcase.report().order?.issuedAt>t,beforeClick,{timeout:6000});
 await page.locator('#replay').click();
 await page.waitForFunction(()=>{const r=(window as any).evolutionShowcase.report();return r.ready&&!r.order&&r.time<3;},undefined,{timeout:180000});
 for(const id of (process.env.EVO_VISUAL_CARDS??'').split(',').filter(Boolean)){
   await page.locator('#card').selectOption('EVO-'+id);await page.waitForFunction(k=>{const row=(window as any).evolutionShowcase.report();return row.option.id==='EVO-'+k&&(row.error||row.ready);},id,{timeout:180000});
   const out=await page.evaluate(()=>(window as any).evolutionShowcase.report());assert.ok(out.ready,JSON.stringify({id,error:out.error,model:out.modelErrors}));assert.deepEqual(out.modelErrors,[]);console.log(id+' loaded');
  }
 console.log(JSON.stringify({url:root,time:r.time,damage:r.damage,models:r.modelErrors,errors}));assert.deepEqual(errors,[]);assert.deepEqual(r.modelErrors,[]);
}finally{await browser.close();}
