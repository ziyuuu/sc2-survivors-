import {PerspectiveCamera,Vector3} from 'three';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,type Page} from '@playwright/test';
import {World} from '../src/simulation/world';
import {newEquipmentAccount} from '../src/simulation/starship/inventory';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {formed} from './qa-nine-branches.mts';
import {startQaReleaseServer} from './qa-release-server.mjs';

function highlandParty(w:World){
 const terrain=w.terrain!;
 terrain.setStage?.(w.stage);
 for(let x=-38;x<=38;x++)for(let z=-38;z<=38;z++){
  if(terrain.height({x,z})<1||!terrain.canOccupy({x,z},2))continue;
  if(![[-3,0],[3,0],[0,-3],[0,3]].every(([dx,dz])=>terrain.height({x:x+dx,z:z+dz})>.8&&terrain.canOccupy({x:x+dx,z:z+dz},1)))continue;
  Object.assign(w.anchor,{x,z});w.trail=[{x,z}];
  for(const u of w.allies()){u.x=x;u.z=z;u.prev={x,z};}
  return;
 }
 throw Error('No traversable elevated site for release check');
}
function orangeShelf(highland=false){
 const seed=17,w=new World({seed,waves:false,terrain:campaignTerrain(chooseCampaignMap(seed)),equipmentAccount:newEquipmentAccount(seed)});
 assert.ok(w.start());
 const claim=w.claimBuildChoice.bind(w);let shelf='';
 w.claimBuildChoice=(id,revision,card,hero)=>{
  if(card==='M-O02'){if(highland)highlandParty(w);shelf=writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun(),equipment:w.starship.account});}
  return claim(id,revision,card,hero);
 };
 formed(w,'doomsday',1,12,{stage:highland?14:2,families:['marine','reaper','hellion','tank','viking'],seats:[1,0,1,0,0],memberRank:1,heroRank:1,exactOrange:'M-O02'});
 const snap=readArchive(shelf).bundle.run!;w.restoreRun(snap,true);
 assert.equal(snap.state.expedition.build?.orange,null);
 assert.ok(snap.state.expedition.build?.milestones.some(m=>!m.claimed&&m.offers.includes('M-O02')));
 return shelf;
}

function checkGrant(raw:string){
 const s=readArchive(raw).bundle.run!;
 const bodies=[...s.state.entities.values()].filter(u=>u.hp>0&&u.temporaryKind==='doomsday-gundam');
 assert.equal(s.state.expedition.build?.orange,'M-O02');assert.equal(bodies.length,1);
 assert.equal(s.state.expedition.doomsday?.gundam?.member?.entityId,bodies[0].id);
 assert.ok(!s.state.expedition.ledger.some(job=>job.family==='thor'));
 assert.ok(![...s.state.entities.values()].some(u=>u.team==='player'&&u.unitType==='thor'&&!u.temporary));
 return {id:bodies[0].id,run:s.state.runId,stage:s.state.stage,tick:s.state.tick};
}

const action=(p:Page,name:string)=>p.locator('[data-action="'+name+'"]:visible').first();
const report=(p:Page)=>p.evaluate(()=>{const r=(window as any).__SC2_REPORT__?.();return r?{phase:r.phase,stage:r.stage,time:r.time,ready:r.readiness,errors:r.errors,save:r.save,bytes:r.resourceMemory?.trackedBytes}:null;});
async function settings(p:Page){
 if(!await action(p,'settings').count())await action(p,'pause').click();
 await action(p,'settings').click();await p.locator('[data-action=settings-tab][data-tab=saves]').click();
}
async function ready(p:Page,confirm=true){
 for(let attempt=0;attempt<2;attempt++){
  await p.waitForFunction(()=>{const r=(window as any).__SC2_REPORT__?.();return r&&(['ready','error'].includes(r.readiness.phase)||!r.readiness.kind&&r.phase!=='menu');},null,{timeout:360000});
  const status=await report(p);
  if(status?.ready.phase==='error'){
   if(!attempt&&String(status.ready.error).includes('着色器')){await action(p,'flow-retry').click();continue;}
   throw Error(JSON.stringify(status.ready));
  }
  if(confirm&&status?.ready.kind==='load'&&status.ready.phase==='ready')await action(p,'flow-continue').click();
  return;
 }
}
async function load(p:Page,raw:string){
 await settings(p);const chooser=p.waitForEvent('filechooser');
 await action(p,'menu-load-file').click();await (await chooser).setFiles({name:'v14.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 await ready(p);await p.waitForFunction(()=>(window as any).__SC2_REPORT__().phase==='reward');
}
async function exportAtReward(p:Page){
 // The intermission and the settings tab both expose the normal export action.
 if(!await action(p,'save-export').count())await settings(p);
 const download=p.waitForEvent('download');await action(p,'save-export').click();
 const file=await(await download).path();assert.ok(file);return fs.readFile(file,'utf8');
}
async function pointOnHighland(page:Page,point:{x:number;z:number},height:number,observe=false){
 const {rect,pose}=await page.evaluate(()=>{
  const canvas=document.querySelector<HTMLCanvasElement>('#battle')!;
  return {rect:canvas.getBoundingClientRect().toJSON(),pose:(window as any).__SC2_REPORT__().camera};
 });
 const camera=new PerspectiveCamera(pose.fieldOfViewDegrees,rect.width/rect.height,.1,180);
 const center=new Vector3(...pose.target),pitch=pose.pitchDegrees*Math.PI/180;
 camera.position.copy(center).addScaledVector(new Vector3(0,Math.sin(pitch),Math.cos(pitch)),pose.distance);
 camera.lookAt(center);camera.updateMatrixWorld();
 const b=pose.bounds;
 camera.projectionMatrix.elements[8]=1+2*b.left/(b.right-b.left);
 camera.projectionMatrix.elements[9]=2*b.top/(b.top-b.bottom)-1;
 const screen=new Vector3(point.x,height,point.z).project(camera);
 const x=rect.left+(screen.x+1)*rect.width/2,y=rect.top+(1-screen.y)*rect.height/2;
 if(!await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id==='battle',{x,y}))return null;
 await page.evaluate(watch=>window.addEventListener('pointerdown',event=>{
  const g=window as any,r=g.__SC2_REPORT__(),from=r.camera.target;
  const hit=g.__groundClick={at:event.timeStamp,order:r.order,calls:r.drawCalls,triangles:r.triangles,observedMs:null as number|null};
  if(!watch||!hit.order?.point)return;
  const dx=hit.order.point.x-from[0],dz=hit.order.point.z-from[2],length=Math.hypot(dx,dz);
  if(length<.06)return;
  const poll=()=>{
   const p=g.__SC2_REPORT__().camera.target,now=performance.now();
   if(((p[0]-from[0])*dx+(p[2]-from[2])*dz)/length>.06)hit.observedMs=now-hit.at;
   else if(now-hit.at<15000)requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
 },{once:true}),observe);
 await page.mouse.click(x,y,{button:'right'});
 const hit=await page.evaluate(()=>(window as any).__groundClick);
 assert.ok(hit?.order?.point,'expected a move order from the live battlefield');
 const error=Math.hypot(hit.order.point.x-point.x,hit.order.point.z-point.z);
 assert.ok(error<.25,JSON.stringify({point,height,actual:hit.order.point,error}));
 assert.ok(hit.calls>1&&hit.triangles>2);
 return {height,error,drawCalls:hit.calls,triangles:hit.triangles};
}

async function followMove(page:Page,point:{x:number;z:number}){
 // Time the browser's first observed camera movement toward the accepted order.
 // This diagnostic includes event dispatch and polling. It is not scanout time.
 await page.waitForFunction(()=>Number.isFinite((window as any).__groundClick.observedMs),null,{timeout:16000});
 await page.waitForFunction(({x,z})=>{
  const p=(window as any).__SC2_REPORT__().camera.target;
  return Math.hypot(p[0]-x,p[2]-z)<.18;
 },point,{timeout:20000,polling:100});
 return page.evaluate(()=>Math.round((window as any).__groundClick.observedMs));
}

async function clickHighland(page:Page,raw:string,reverse=false){
 const run=readArchive(raw).bundle.run!,anchor=run.state.anchor,terrain=campaignTerrain(run.config.campaignMap!);
 terrain.setStage(run.state.stage+1);
 await page.waitForFunction(({x,z})=>{
  const report=(window as any).__SC2_REPORT__(),p=report.camera.target;
  return Math.hypot(p[0]-x,p[2]-z)<.12 && document.body.dataset.battleActionsReady!=='false' && report.drawCalls>1;
 },anchor,{timeout:90000});
 for(const [dx,dz] of [[3,0],[-3,0],[0,-3],[0,3]]){
  const point={x:anchor.x+dx,z:anchor.z+dz},height=terrain.height(point)-.018;
  const first=await pointOnHighland(page,point,height,reverse);if(!first)continue;
  console.log('Highland click',JSON.stringify(first));
  if(reverse){
   const firstObservedMs=await followMove(page,point);
   const retreat=await pointOnHighland(page,anchor,terrain.height(anchor)-.018,true);
   assert.ok(retreat,'Original highland position is obscured by the HUD');
   const retreatObservedMs=await followMove(page,anchor);
   console.log('Highland return',JSON.stringify({firstObservedMs,retreatObservedMs,...retreat}));
  }
  return;
 }
 throw Error('HUD covers all four test points');
}
async function runEdition(root:string,raw:string,claim:boolean,advance:boolean,label:string,shotDir?:string,highland=false,live=false){
 const release=JSON.parse(await fs.readFile(path.join(root,'web-release.json'),'utf8'));
 const server=await startQaReleaseServer(root);let browser;
 try{
  const graphics=live?['--enable-gpu']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
  browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server',...graphics,'--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const p=await browser.newPage({viewport:{width:960,height:650},acceptDownloads:true});p.setDefaultTimeout(90000);
  if(live)await p.addInitScript({content:'globalThis.__name=value=>value;'});
  const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));
  if(release.packedWorker)await p.addInitScript(()=>{localStorage.setItem('sc2.combatDetail','low');localStorage.setItem('sc2.graphics.v1',JSON.stringify({version:1,preset:'low',tier:'low',texture:'low'}));});
  const title=async()=>{await p.goto(server.url,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>(window as any).__SC2_REPORT__?.().phase==='menu',null,{timeout:150000});};
  try{
   await title();assert.equal(await p.locator('meta[name=sc2-app-build]').getAttribute('content'),release.appBuildId);
   await load(p,raw);
   if(claim)await p.locator('[data-action=armed-node][data-node="M-O02"]:visible').click();
   const own=await exportAtReward(p);const grant=checkGrant(own);
   if(!claim)assert.deepEqual(grant,checkGrant(raw));
   console.log(label,'reward export',JSON.stringify(grant));
   if(release.packedWorker)assert.equal(await p.evaluate(()=>navigator.serviceWorker.controller?.scriptURL.split('/').pop()),release.packedWorker);
   if(advance){
    if(await action(p,'settings-back').count())await action(p,'settings-back').click();
    await action(p,'skip').click();await ready(p,false);
    await p.waitForFunction(({stage,tick})=>{const r=(window as any).__SC2_REPORT__();return r.phase==='battle'&&r.stage===stage+1&&r.time>tick/60+.030;},grant,{timeout:180000});
    const battle=await report(p);assert.deepEqual(battle?.errors,[]);console.log(label,'next battle',JSON.stringify({stage:battle?.stage,time:battle?.time,trackedBytes:battle?.bytes}));
    if(live){
     const gpu=await p.evaluate(()=>{const gl=document.querySelector<HTMLCanvasElement>('#battle')!.getContext('webgl2')!;
      const ext=gl.getExtension('WEBGL_debug_renderer_info');return ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):'';});
     assert.ok(gpu&&!/swiftshader|llvmpipe|software rasterizer/i.test(gpu),'Hardware renderer unavailable: '+gpu);
     console.log(label,'GPU',gpu);
    }
    if(highland)await clickHighland(p,own,live);
    if(shotDir)await p.screenshot({path:path.join(shotDir,label+'.png'),timeout:60000});
    await title();await action(p,'menu-new').waitFor();
    await p.evaluate(()=>new Promise<void>(ok=>setTimeout(()=>requestAnimationFrame(()=>ok()),2200)));
    const menu=await report(p);console.log(label,'reload menu tracked bytes',menu?.bytes,'from',battle?.bytes);
   }
   assert.deepEqual(errors,[]);return own;
  }catch(e){console.error(label,await report(p).catch(()=>null),(await p.locator('body').innerText().catch(()=>'')).slice(-700));throw e;}
 }finally{await browser?.close();await server.close();}
}
if(process.argv[2]==='highland'||process.argv[2]==='highland-live'){
 const [, , ,root,label,shots]=process.argv;assert.ok(root&&label);
 if(shots)await fs.mkdir(shots,{recursive:true});
 await runEdition(root,orangeShelf(true),true,true,label,shots,true,process.argv[2]==='highland-live');
}else if(process.argv[2]==='fixture'){console.log('Validated pre-claim archive:',Buffer.byteLength(orangeShelf()));}
else{
 const [original,packed,shots]=process.argv.slice(2);assert.ok(original&&packed,'Supply original Web and packed public directories');
 if(shots)await fs.mkdir(shots,{recursive:true});
 const shelf=orangeShelf();
 const fromMain=await runEdition(original,shelf,true,false,'original-claim',shots);
 const fromPacked=await runEdition(packed,fromMain,false,true,'packed-from-original',shots);
 await runEdition(original,fromPacked,false,true,'original-from-packed',shots);
 const packedClaim=await runEdition(packed,shelf,true,false,'packed-claim',shots);
 assert.deepEqual(checkGrant(packedClaim),checkGrant(fromMain));console.log('Both live entries grant the independent unit and resume peer archives.');
}
