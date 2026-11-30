import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base='http://127.0.0.1:15330/preview/protoss-archaeology-20261128/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1050,height:730}});
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200));});
 const ready=async()=>{
  await page.waitForFunction(()=>{const lab=(window as any).archaeologyShowcase;return lab&&(lab.report().ready||lab.report().error);},undefined,{timeout:180000});
  const report=await page.evaluate(()=>(window as any).archaeologyShowcase.report());
  assert.equal(report.error,'');assert.deepEqual(report.modelErrors,[]);
 };
 const select=async(id:string,cargo='solo')=>{
  if(await page.locator('#card').inputValue()!=='ARC-'+id){
   await Promise.all([page.waitForURL(url=>url.searchParams.get('card')==='ARC-'+id),page.selectOption('#card','ARC-'+id)]);
   await ready();
  }
  if(await page.locator('#cargo').inputValue()!==cargo){await page.selectOption('#cargo',cargo);await ready();}
 };
 const sample=async(detail:string,at:number)=>{
  return await page.evaluate(async ([detail,at])=>{
   const lab=(window as any).archaeologyShowcase;await lab.load(lab.report().option);
   if(!lab.report().ready)throw Error(lab.report().error);
   lab.setCombatDetail(detail);lab.advance(at);return lab.weaponFrame();
  },[detail,at] as const);
 };
 const capture=async(name:string)=>{
  if(process.argv.includes('--frames'))await page.screenshot({path:'reports/local/arc-feedback-'+name+'.jpg'});
 };
 await page.goto(base+'?card=ARC-G01&cargo=phase-flight&rank=1&at=.27');await ready();
 for(const detail of ['full','low']){
  if(process.argv.includes('--frames')){await sample(detail,.015);await capture('dragoon-'+detail+'-empty');}
  const f=await sample(detail,.27);
  assert.equal(f.flightCount,1);assert.equal(f.targets[0].hp,f.targets[0].max);
  const charge=f.modelDraws.find((r:any)=>r.model==='DragoonWeapon');assert.equal(charge?.particles,8,'one core and seven trailing rings');
  await capture('dragoon-'+detail+'-launch');
  await page.evaluate(()=>{(window as any).archaeologyShowcase.advance(.10);});await capture('dragoon-'+detail+'-flight');
  const impact=await page.evaluate(()=>{const l=(window as any).archaeologyShowcase;l.advance(.25);return l.weaponFrame();});
  assert.equal(impact.flightCount,0);assert.ok(impact.targets[0].hp<impact.targets[0].max);
  assert.ok(!impact.modelDraws.some((r:any)=>r.model==='DragoonWeapon'),'flight and wake gone on contact');
  assert.ok(impact.modelDraws.some((r:any)=>r.model==='DragoonAttackImpact'),'separate contact actor still plays');
  assert.ok(!impact.activeRequests.some((key:string)=>key.includes('arc-flight:')));
  await capture('dragoon-'+detail+'-impact');
  console.log('phase',detail,'in-flight',f.targets[0].hp,'after impact',impact.targets[0].hp);

 }
 if(process.argv.includes('--repairs')){
  await select('N02');
  for(const detail of ['full','low']){
   const f=await sample(detail,2);
   assert.equal(f.fighters.length,4);assert.equal(f.fighterDraws,4);
   assert.ok(f.fighters.every((u:any)=>u.shots>0));
   assert.equal(new Set(f.fighters.map((u:any)=>u.x+','+u.z)).size,4);
   await capture('carrier-'+detail);console.log('carrier',detail,f.fighterDraws,f.fighters.map((u:any)=>u.shots));
  }
  await select('N08');
  const shrine=await sample('full',2);
  const r=await page.evaluate(()=>(window as any).archaeologyShowcase.report());
  const phases=r.events.filter((e:any)=>e.card==='N08').map((e:any)=>e.phase);
  assert.ok(phases.includes('seal')&&phases.includes('unseal'));assert.equal(shrine.missing,0);
  console.log('shrine',phases);await capture('shrine');
  await select('N03');
  for(const rank of [1,2,3]){
   await page.evaluate(async rank=>{const l=(window as any).archaeologyShowcase;await l.load({...l.report().option,rank});l.advance(.25);},rank);
   assert.match(await page.locator('#summary').innerText(),new RegExp('编制 4 人 · 荣耀威力与血盾 \\+'+(rank*6)+'%'));
  }
  await select('N03','with-b03-3');
  assert.match(await page.locator('#summary').innerText(),/编制 1 人 · 荣耀威力与血盾 \+45%/);
 }else if(!process.argv.includes('--phase-only')){
 await select('B01','empty');
 for(const detail of ['full','low']){
  const first=await sample(detail,.15);const u=first.red[0];
  assert.ok(u?.fields?.length,'red field present at .15s');assert.equal(u.pose.clip,'Spell A');assert.equal(u.shots,0);
  const next=await page.evaluate(()=>{const l=(window as any).archaeologyShowcase;l.advance(.15);return l.weaponFrame().red[0];});
  const wristTravel=Math.hypot(...next.pose.hand.map((v:number,i:number)=>v-u.pose.hand[i]));
  assert.ok(wristTravel>.025,'animated wrist displacement '+wristTravel);
  await capture('archon-'+detail);
  const released=await page.evaluate(()=>{const l=(window as any).archaeologyShowcase;l.advance(.65);return l.weaponFrame().red[0];});
  assert.notEqual(released.pose.clip,'Spell A');assert.equal(released.shots,0);
  console.log('red',detail,'hand',wristTravel,'clip',u.pose.clip,'settled',released.pose.clip);
 }
 const route=[['G01','solo'],['G08','air'],['G08','boss'],['B02','solo'],['B07','solo']] as const;
 const finals:any[]=[];
 for(let pass=0;pass<2;pass++){
  for(const [id,cargo] of route){
   await select(id,cargo);
   const f=await page.evaluate(()=>{const l=(window as any).archaeologyShowcase;l.advance(.24);return l.weaponFrame();});
   assert.equal(f.contextEpoch,0);assert.equal(f.missing,0);
   console.log(pass+1,id,cargo,JSON.stringify(f.gpu),'sources',f.models,'pcmMiB',Math.round(f.pcmBytes/1048576));
   if(id==='B07'){finals.push(f);if(pass===1)await capture('ascendant');}
  }
 }
 assert.equal(finals[1].models,finals[0].models);
 assert.ok(finals[1].gpu.textures<=finals[0].gpu.textures+10);
 assert.ok(finals[1].gpu.geometries<=finals[0].gpu.geometries+10);
 assert.deepEqual(errors,[]);
 // Exercise actual driver events once and verify the same deep link resumes.
 await page.evaluate(()=>{
  const gl=document.querySelector('canvas')!.getContext('webgl2')!,loss=gl.getExtension('WEBGL_lose_context');
  if(!loss)throw Error('context-loss extension unavailable');
  loss.loseContext();setTimeout(()=>loss.restoreContext(),500);
 });
 await page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame(),timeout:30000});
 await ready();assert.equal(await page.locator('#card').inputValue(),'ARC-B07');
 console.log('restored',await page.title());
 }
 assert.deepEqual(errors.filter(s=>!s.includes('CONTEXT_LOST_WEBGL')),[]);
}finally{await browser.close();}
