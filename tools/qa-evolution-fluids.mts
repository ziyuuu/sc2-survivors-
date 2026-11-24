import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from '@playwright/test';

const root='http://127.0.0.1:15323/preview/zerg-evolution-20261123/';
const baseline=process.env.EVO_BASELINE==='1';
const directory=process.env.EVO_ART_CAPTURE;
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1152,height:748}});
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 if(directory)await fs.mkdir(directory,{recursive:true});
 if(process.env.EVO_FX_REFERENCE){
  await page.goto(root+'?card=EVO-P03&rank=0');
  await page.waitForFunction(()=>(window as any).evolutionShowcase?.report().ready,null,{timeout:240000});
  await page.evaluate(()=>{const d=(window as any).evolutionShowcase;d.advance(Math.max(.01,1.90-d.report().time));});
  if(directory)await page.screenshot({path:directory+'/P03-base.jpg',quality:90});
 }
 for(const card of (process.env.EVO_FX_CARDS??'W02,W04,B05,P03,G01').split(',')){
  await page.goto(root+'?card=EVO-'+card+'&rank=3'+(!baseline&&card==='G01'?'&cargo=pigment':''));
  await page.waitForFunction(()=>{const s=(window as any).evolutionShowcase?.report();return s?.ready||s?.error;},null,{timeout:240000});
  const result=await page.evaluate(({card,baseline})=>{
   const demo=(window as any).evolutionShowcase;
   let r=demo.report();
   for(let i=0;i<125;i++){
    r=demo.advance(.10);
    const f=r.effects?.fluids;
    if(card==='W02'&&f?.trail>8&&r.time>2||card==='W04'&&f?.recover>0||card==='B05'&&f?.reserve>0||card==='P03'&&r.time>1.85&&r.units.some((u:any)=>u.type==='zerg_broodling')||card==='G01'&&r.units.some((u:any)=>u.growth>0)&&r.time>.35)break;
    if(baseline&&r.time>3.5)break;
   }
   return {time:r.time,effects:r.effects,growth:r.units.filter((u:any)=>u.type==='hydralisk').map((u:any)=>u.growth),units:r.units.map((u:any)=>u.type),error:r.error,modelErrors:r.modelErrors};
  },{card,baseline});
  assert.ok(!result.error,result.error);assert.deepEqual(result.modelErrors,[]);
  if(!baseline){
   const f=result.effects.fluids;
   if(card==='W02')assert.ok(f.trail>6,card);
   if(card==='W04')assert.ok(f.recover>0,card);
   if(card==='B05')assert.ok(f.reserve>0,card);
   if(card==='P03')assert.ok(result.units.includes('zerg_broodling'),card);
   if(card==='G01')assert.deepEqual(result.growth.sort((a:number,b:number)=>a-b),[0,30,60]);
  }
  if(directory)await page.screenshot({path:directory+'/'+card+'.jpg',quality:90});
  console.log(card,result.time,result.effects);
  if(!baseline&&(card==='P03'||card==='B05')){
   const settled=await page.evaluate(card=>{
    const demo=(window as any).evolutionShowcase;let r=demo.report();
    for(let i=0;i<260;i++){r=demo.advance(.1);if(card==='B05'?r.receipts['储血抵伤']>0:r.effects?.fluids.rupture>0)break;}
    return {time:r.time,ruptures:r.effects?.fluids.rupture,absorbed:r.receipts['储血抵伤']??0};
   },card);
   assert.ok(card==='P03'?settled.ruptures>0:settled.absorbed>0,JSON.stringify(settled));
   if(directory)await page.screenshot({path:directory+'/'+card+'-impact.jpg',quality:90});
   console.log('Impact',card,settled);
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
