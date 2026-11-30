import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {ARC_CARDS} from '../src/data/protoss-archaeology';
const base='http://127.0.0.1:15330/preview/protoss-archaeology-20261128/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1000,height:700}});page.setDefaultTimeout(90000);const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 async function checkControls(){
  await page.locator('#replay').click();await page.waitForFunction(()=>(window as any).archaeologyShowcase?.report().ready);
  await page.locator('#pause').click();assert.equal(await page.locator('#pause').textContent(),'播放');
  await page.locator('#pause').click();assert.equal(await page.locator('#pause').textContent(),'暂停');
  const battle=page.locator('canvas#battle');const box=await battle.boundingBox();assert.ok(box);
  await battle.click({position:{x:Math.round(box.width*.55),y:Math.round(box.height*.65)}});
  await page.waitForFunction(()=>!!(window as any).archaeologyShowcase.report().order);
 }
 if(process.argv.includes('--controls')){
  await page.goto(base+'?card=ARC-G01&rank=1');await page.waitForFunction(()=>(window as any).archaeologyShowcase?.report().ready);
  await checkControls();assert.deepEqual(errors,[]);console.log('replay, pause, resume, canvas move');
 }else if(process.argv.includes('--frame')){
  const card=process.argv.find(a=>a.startsWith('ARC-'))??'ARC-N01',cargo=process.argv.includes('--empty')?'empty':'solo';
  await page.goto(base+'?card='+card+'&cargo='+cargo+'&rank=3&at=1.75');
  await page.waitForFunction(()=>{const s=(window as any).archaeologyShowcase?.report();return s?.ready||s?.error;});
  const report=await page.evaluate(d=>{const s=(window as any).archaeologyShowcase;s.setCombatDetail(d);return s.report();},process.argv.includes('--low')?'low':'full');
  assert.equal(report.error,'');assert.equal(report.ready,true);assert.deepEqual(report.modelErrors,[]);assert.deepEqual(errors,[]);
  await page.evaluate(()=>new Promise(requestAnimationFrame));console.log((await page.screenshot({type:'jpeg',quality:65})).toString('base64'));
 }else{
  await page.goto(base+'cards.html');
  for(let i=0;i<15;i++){
   await page.locator('.im-heading select').selectOption(String(i));
   for(const c of ARC_CARDS.slice(3*i,3*i+3)){
    await page.locator('[data-action="review-card"][data-id="'+c.id+'"]').first().click();
    const dialog=page.locator('dialog[open]');assert.equal(await dialog.locator('h2').textContent(),c.name);
    for(const tier of [0,1,2,3])assert.equal(await dialog.locator('a[data-trial="'+c.id+'"][data-rank="'+tier+'"]').count(),1);
    await page.keyboard.press('Escape');
   }
  }
  for(const size of [[1280,800],[844,390],[390,844]]){
   await page.setViewportSize({width:size[0],height:size[1]});await page.goto(base+'cards.html?card=ARC-N01&detail=1');
   assert.ok(await page.locator('dialog[open]').isVisible());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'gallery overflow '+size);
   await page.goto(base+'?card=ARC-N01&rank=3&cargo=empty&at=1.75');
   await page.waitForFunction(()=>(window as any).archaeologyShowcase?.report().ready);
   assert.equal(await page.evaluate(()=>(window as any).archaeologyShowcase.report().shots),0);
   for(const preset of ['full','low']){const data=await page.evaluate(d=>(window as any).archaeologyShowcase.setCombatDetail(d),preset);assert.deepEqual(data.modelErrors,[]);}
   assert.ok(await page.locator('#retreat').isVisible());await page.locator('#retreat').click();
   assert.ok(await page.evaluate(()=>(window as any).archaeologyShowcase.report().order));
   console.log(size.join('×')+' gallery and live battle');
  }
  await page.setViewportSize({width:1280,height:800});
  await page.goto(base+'?card=ARC-G01&rank=1&at=1.25');
  await page.waitForFunction(()=>(window as any).archaeologyShowcase?.report().ready);
  for(const id of ['ARC-G01','ARC-G02','ARC-G05','ARC-G08','ARC-B02','ARC-B07','ARC-B08','ARC-N02','ARC-O01','ARC-O03']){
   await page.evaluate(async id=>{const lab=(window as any).archaeologyShowcase;await lab.load({id,rank:3,cargo:'solo'});return lab.advance(1.25);},id);
   for(const level of ['full','low']){
    const r=await page.evaluate(q=>(window as any).archaeologyShowcase.setCombatDetail(q),level);
    assert.equal(r.ready,true,id);assert.equal(r.error,'',id);assert.deepEqual(r.modelErrors,[],id);
   }
   console.log(id+' full/low');
  }
  await checkControls();
  await page.goto('http://127.0.0.1:15331/');await page.locator('.main-actions [data-action=menu-new]').waitFor();
  assert.deepEqual(errors,[]);console.log('45 details, 180 links, three layouts, full/low, retreat, formal entry');
 }
}finally{await browser.close();}
