import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';

const base='http://127.0.0.1:15324/preview/zerg-plague-20261124/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(base+'matrix.html');
 assert.equal(await page.locator('table thead a').count(),45);
 assert.equal(await page.locator('#W + div tbody tr').count(),24);
 const rows=page.locator('#W + div tbody tr');
 assert.match(await rows.filter({hasText:'爆虫 · 爆酸'}).textContent()??'',/降攻.*抑疗.*2跳/);
 assert.match(await rows.filter({hasText:'蟑螂 · 酸液'}).textContent()??'',/削甲.*减速.*4跳/);
 for(const width of [390,844,1280]){
  await page.setViewportSize({width,height:800});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 const output=process.env.PLAGUE_SCREEN;
 if(output)await mkdir(output,{recursive:true});
 // Compare the actual firing pixels of the same Roach, before its first impact.
 const coatings:string[]=[];
 const layouts=[
  ['W03','roach-shot',1],['W04','roach-shot',2],['W05','roach-shot',4],
  ['W03','acid-resin',3],['W03','acid-blight',5],['W04','resin-blight',6],['W05','three-venoms',7],
 ] as const;
 for(const [card,cargo] of layouts){
  await page.goto(base+'?card=ZPL-'+card+'&rank=3&cargo='+cargo+'&at=0.25',{waitUntil:'commit'});
  await page.waitForFunction(()=>!!(window as any).plagueShowcase?.report().ready,null,{timeout:240000});
  const r=await page.evaluate(()=>(window as any).plagueShowcase.advance(0));
  assert.equal(r.effects.weapon.flight,1);assert.deepEqual(r.modelErrors,[]);
  const frame=await page.screenshot({clip:{x:410,y:350,width:440,height:220}});
  coatings.push(frame.toString('base64'));
  if(output)await page.screenshot({path:path.join(output,(cargo==='roach-shot'?card+'-release':cargo)+'.png')});
 }
 const {counts,matches}=await page.evaluate(async frames=>{
  const images=await Promise.all(frames.map(async s=>{
   const img=new Image();img.src='data:image/png;base64,'+s;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
   const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);return ctx.getImageData(0,0,img.width,img.height).data;
  }));
  const counts=[0,0,0];
  const matches=images.slice(3).map(()=>[0,0,0]);
  for(let i=0;i<images[0].length;i+=4){
   const [[r,g,b],[ar,ag,ab],[pr,pg,pb]]=images.slice(0,3).map(p=>[p[i],p[i+1],p[i+2]]);
   if(Math.abs(b-pb)+Math.abs(g-pg)<24)continue;
   if(g>r&&g>b+12)counts[0]++;
   if(ar>ag+8&&ag>ab+8)counts[1]++;
   if(pb>pg+12&&pr>pg+7)counts[2]++;
   for(let mix=0;mix<matches.length;mix++){
    const frame=images[3+mix];
    const distances=images.slice(0,3).map(ref=>Math.abs(frame[i]-ref[i])+Math.abs(frame[i+1]-ref[i+1])+Math.abs(frame[i+2]-ref[i+2]));
    const nearest=distances.indexOf(Math.min(...distances));
    if(distances[nearest]<=24&&distances.every((d,k)=>k===nearest||d>distances[nearest]+12))matches[mix][nearest]++;
   }
  }
  return {counts,matches};
 },coatings);
 assert.ok(counts.every(n=>n>=12),'visible yellow-green, amber and violet pixels '+counts);
 for(const [i,match] of matches.entries()){
  const [,cargo,mask]=layouts[i+3];
  console.log(cargo,match);
  assert.ok(match.every((n,k)=>!(mask & (1<<k))||n>=12),'visible pigments in '+cargo+' '+match);
  const total=match.reduce((sum,n)=>sum+n,0);
  assert.ok(match.every((n,k)=>(mask & (1<<k))?n/total>=.12:n/total<.08),'pigment coverage in '+cargo+' '+match);
 }
 for(const [card,cargo,time,name] of [
  ['P01','solo',2.35,'黑金毒液'],['W05','volatile',2.8,'爆酸灼毒'],
  ['W04','solo',4.55,'粘稠毒液'],['W05','mixed',8,'慢性疫孢'],
  ['P01','three-venoms-gold',7.35,'黑金毒液'],
 ] as const){
  await page.goto(base+'?card=ZPL-'+card+'&rank=3&cargo='+cargo+'&at='+time,{waitUntil:'commit'});
  await page.waitForFunction(()=>!!(window as any).plagueShowcase?.report().ready,null,{timeout:240000});
  const report=await page.evaluate(()=>(window as any).plagueShowcase.report());
  assert.ok(report.events.some((e:{name:string})=>e.name===name),name);
  assert.ok(report.effects.instances>0);
  assert.deepEqual(report.modelErrors,[]);
  if(cargo==='three-venoms-gold'){
   assert.equal(report.hosts.length,1);
   assert.deepEqual(report.hosts[0].entries.map((e:{name:string})=>e.name).sort(),['腐蚀毒液','粘稠毒液','瘟疫毒液'].sort());
   assert.ok(report.events.some((e:{at:number;name:string})=>e.name===name&&report.time-e.at<.25));
  }
  if(output)await page.screenshot({path:path.join(output,card+'-'+cargo+'.png')});
  console.log(card,cargo,report.time,report.effects.instances,name);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
