import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';

const base=process.env.SC2_EVO_PREVIEW??'http://127.0.0.1:15323/preview/zerg-evolution-20261123/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 for(const [cargo,at] of [['spine','.817'],['larva-spine','.800']]){
  if(process.env.SC2_SPINE_TRIAL&&process.env.SC2_SPINE_TRIAL!==cargo)continue;
  await page.goto(base+'?card=EVO-O03&rank=3&cargo='+cargo+'&at='+at,{waitUntil:'commit',timeout:120000});
  await page.waitForFunction(()=>{const s=(window as any).evolutionShowcase?.report();return s&&(s.ready||s.error);},null,{timeout:240000});
  const sample=()=>page.evaluate(()=>{
   const d=(window as any).evolutionShowcase,r=d.advance(0),frame=d.weaponFrame();
   return {damage:r.damage,errors:r.modelErrors,ready:r.ready,error:r.error,frame};
  });
  const before=await sample();assert.ok(before.ready,before.error);assert.deepEqual(before.errors,[]);
  const f=before.frame.packets[0];assert.ok(f,JSON.stringify(before.frame.packets));
  assert.ok(f.from.x<f.point.x&&f.point.x<f.target.x);
  const matches=before.frame.requests.filter((v:string)=>v.startsWith('flight:'+f.id+':')&&v.endsWith(':NeedleSpinesWeapon'));
  assert.equal(matches.length,1);assert.equal(before.frame.missing,0);
  const needle=before.frame.models.find((m:any)=>m.model==='NeedleSpinesWeapon');
  assert.ok(needle.meshes+needle.ribbons+needle.particles>0,JSON.stringify(needle));
  if(process.env.SC2_SPINE_IMAGE)await page.screenshot({path:process.env.SC2_SPINE_IMAGE+'/'+cargo+'.png'});
  await page.evaluate(()=>(window as any).evolutionShowcase.advance(.12));
  const after=await sample();assert.ok(after.damage>before.damage);
  assert.ok(!after.frame.packets.some((v:any)=>v.id===f.id));
  assert.ok(after.frame.models.some((m:any)=>m.model==='HydraliskAttackImpact'&&m.requests>0));
  assert.deepEqual(errors,[]);console.log(JSON.stringify({cargo,id:f.id,needle,damage:after.damage-before.damage,errors}));
 }
}finally{await browser.close();}
