import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const root='http://127.0.0.1:15323/preview/zerg-evolution-20261123/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors:string[]=[];
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status());});
 const dir=process.env.EVO_LIMB_SCREEN;if(dir)await mkdir(dir,{recursive:true});
 const cards=(process.env.EVO_LIMB_CARDS??'N07,N01,N02,N03,N04,N05,N06,N08,N09,O01,O02,O03').split(',');
 for(const card of cards){
  const cargo=card==='N07'?'stack':'regrow',tier=Number(process.env.EVO_LIMB_RANK??3);
  assert.ok([1,2,3].includes(tier));
  if(card===cards[0]||card==='N01'){
   await page.goto(root+'?card=EVO-'+card+'&rank='+tier+'&cargo='+cargo);
  }else{
   await page.locator('#card').selectOption('EVO-'+card);
  }
  await page.waitForFunction(id=>{const d=(window as any).evolutionShowcase;if(!d)return false;const r=d.report();if(r.option.id!==id)return false;if(r.ready){d.advance(0);return true;}return !!r.error;},'EVO-'+card,{timeout:240000,polling:40});
  const frame=async(n:number)=>page.evaluate(n=>(window as any).evolutionShowcase.advance(n),n);
  let r=await frame(0);assert.ok(r.ready,r.error);assert.deepEqual(r.modelErrors,[]);
  if(dir&&card==='N07')await page.screenshot({path:dir+'/whole.jpg'});
  for(let n=0;n<90&&!r.units.find((u:any)=>u.id===r.leadId)?.injury?.sever;n++)r=await frame(.075);
  const u=r.units.find((u:any)=>u.id===r.leadId);assert.ok(u?.injury?.sever,card+' missing real wound');
  const at=u.injury.sever.at;
  r=await frame(Math.max(0,at+.55-r.time));assert.ok(r.effects?.detachedLimbs>0,card+' missing skinned limb');assert.deepEqual(errors,[]);
  if(dir)await page.screenshot({path:dir+'/'+card+'-fall.jpg'});
  r=await frame(1);assert.ok(r.effects.detachedLimbs>0);if(dir&&card==='N07')await page.screenshot({path:dir+'/regrowing.jpg'});
  r=await frame(1.45);assert.equal(r.effects.detachedLimbs,0);if(dir&&card==='N07')await page.screenshot({path:dir+'/restored.jpg'});
  assert.deepEqual(errors,[]);console.log(card,u.type,at.toFixed(2),r.time.toFixed(2),'regrown');
 }
}finally{await browser.close();}
