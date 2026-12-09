import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {createConnection} from 'node:net';
import path from 'node:path';
import {chromium} from '@playwright/test';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {applyBioPurchase} from '../src/simulation/combat/bio-acquisition';
import {newEquipmentAccount} from '../src/simulation/starship/inventory';
import {World} from '../src/simulation/world';
import {bindRelease,action,systemMemory,waitForExit} from './qa-v15-residency-final.mts';
import {startQaReleaseServer} from './qa-release-server.mjs';

const cli=process.argv.slice(2), mask=cli.includes('--mask'), fixed=cli.includes('--fixed');
const [directory,edition,build,detail='medium',resourceDirectory]=cli.filter(x=>x!=='--mask'&&x!=='--fixed');
assert.ok(directory&&['compact','main'].includes(edition)&&/^[a-f0-9]{12,64}$/.test(build)&&['medium','full','low'].includes(detail),
 'qa-bio-overlord.mts <official-root> <compact|main> <app-build> [medium|full|low] [original-resource-root] [--mask] [--fixed]');
const compact=edition==='compact',root=path.resolve(directory);
const release=JSON.parse(await fs.readFile(path.join(root,'web-release.json'),'utf8'));
assert.ok(release.appBuildId.startsWith(build)&&Boolean(release.packedWorker)===compact);
const output=path.resolve('reports/local/v15-bio-overlord-20261209',`${edition}-${detail}-${Date.now()}`);
const seed=7,map=chooseCampaignMap(seed);
const world=new World({seed,race:'terran',terrain:campaignTerrain(map),equipmentAccount:newEquipmentAccount(seed)});
const session=new RunSession(world,null,{run:null,savedAt:0,notice:''});
const run=session.prepareNewRun('terran','easy',0,null,map);
const originalUuid=Object.getOwnPropertyDescriptor(crypto,'randomUUID');
Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=> 'f76e37a5-52ad-4122-83ca-85315e3ef24a'});
try{assert.ok(session.commitNewRun(run.id,'ready','ready'));}
finally{if(originalUuid)Object.defineProperty(crypto,'randomUUID',originalUuid);else Reflect.deleteProperty(crypto,'randomUUID');}
assert.ok(applyBioPurchase(world,'BIO-B05','qa:bio-b05'));
for(let i=0;i<120;i++)world.step();
const raw=writeArchive({profile:world.permanentProfile.exportJSON(),run:world.captureRun(),equipment:world.starship.account},1796774400000);
const fixture=readArchive(raw).bundle.run!;
world.checkArchivedRun(fixture);
assert.ok(fixture.state.entities.get(fixture.state.expedition.bio!.overlord!)?.modelKey==='overlord');

await fs.mkdir(output,{recursive:true});
const server=await startQaReleaseServer(root,0,resourceDirectory);
const owned=new Set<number>(),errors:string[]=[];
let context:Awaited<ReturnType<typeof chromium.launchPersistentContext>>|undefined;
let page:Awaited<ReturnType<NonNullable<typeof context>['newPage']>>|undefined;
try{
 context=await chromium.launchPersistentContext(path.join(output,'profile'),{channel:'chrome',viewport:{width:1280,height:800},
  deviceScaleFactor:1,args:['--no-proxy-server','--enable-gpu']});
 context.setDefaultTimeout(90000);
 page=context.pages()[0]??await context.newPage();
 page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(({compact,detail})=>{
  (window as any).__name=(v:unknown)=>v;
  localStorage.setItem('sc2.combatDetail',detail);
  localStorage.setItem('sc2.animationMode','complete');
  localStorage.setItem('sc2.ordinaryEffects',detail==='full'?'full':'low');
  localStorage.setItem('sc2.heroEffects',detail==='full'?'full':'low');
  if(compact){const tier=detail==='full'?'high':detail;
   localStorage.setItem('sc2.graphics.v1',JSON.stringify({version:1,preset:tier,tier,texture:tier}));}
 },{compact,detail});
 await page.goto(server.url,{waitUntil:'domcontentloaded'});
 await action(page,'menu-new').click({trial:true,timeout:270000});
 assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'),release.appBuildId);
 await bindRelease(page);
 const gpu=await page.evaluate(()=>{
  const g=window as any,gl=g.qaView.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER), worker:navigator.serviceWorker?.controller?.scriptURL??null};
 });
 assert.ok(gpu.renderer&&!/swiftshader|llvmpipe|software rasterizer/i.test(gpu.renderer));
 if(compact)assert.ok(gpu.worker?.endsWith('/'+release.packedWorker));
 for(const id of (await systemMemory(page)).pids)owned.add(id);
 console.log(JSON.stringify({label:'official-title',output,origin:server.url,edition,detail,gpu,build:release.appBuildId}));
 await action(page,'settings').click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
 const chooser=page.waitForEvent('filechooser');
 await action(page,'menu-load-file').click();
 await (await chooser).setFiles({name:'bio-b05-overlord.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 await page.waitForFunction(()=>['ready','error'].includes((window as any).qaReady.state.phase),null,{timeout:400000});
 assert.equal(await page.evaluate(()=>(window as any).qaReady.state.phase),'ready');
 await action(page,'flow-continue').click();
 await page.waitForFunction(()=>{const g=window as any;return g.qaWorld.phase==='battle'&&g.qaWorld.paused&&!g.qaReady.state.kind;});
 const initial=await page.evaluate(()=>{
  const g=window as any,w=g.qaWorld,v=g.qaView,u=w.entities.get(w.expedition.bio.overlord),b=v.gpu.get('overlord');
  return {tick:w.tick,stage:w.stage,body:{id:u.id,role:u.bio.role,type:u.unitType,model:u.modelKey,flying:u.flying,health:u.hp},
   combatDetail:v.combatDetailQuality,graphics:v.report().graphics,resolution:v.report().resolution,animation:v.animationMode,
   modelActions:Object.fromEntries(Object.entries(b.actions).filter(([,x])=>x).map(([k,x]:any)=>[k,[x.name,x.duration]])),
   material:b.meshes.map((m:any)=>(Array.isArray(m.material)?m.material:[m.material]).map((n:any)=>({name:n.name,
    alphaTest:n.alphaTest,depthWrite:n.depthWrite,transparent:n.transparent,blending:n.blending,emissive:n.emissiveIntensity,
    map:n.map?.source.data&&[n.map.source.data.width,n.map.source.data.height]})))};
 });
 assert.equal(initial.combatDetail,detail);
 if(compact)assert.equal(initial.graphics.texture,detail==='full'?'high':detail);
 const observation=await page.evaluate(mask=>{
  const g=window as any,w=g.qaWorld,v=g.qaView,b=v.gpu.get('overlord');
  const start=w.tick, steps=w.step, render=v.renderScene, draw=v.renderer.renderBufferDirect;
  const controller=v.cameraController, cameraUpdate=controller.update, fixed={x:w.anchor.x,y:v.ground(w.anchor),z:w.anchor.z};
  const samples:any[]=[],screens:any[]=[],commands:any[]=[],masks:any[]=[];
  const marks=mask?[46,48,49,50,109,111,113,295]:[45,165,205,255,330,365,420,480];
  const targets=new Set(mask?[46,47,48,49,50,51,52,109,110,111,112,113,114,278,279,280,292,293,294,295,418,419,420,421,422]:[]);
  if(mask)controller.update=function(_point:any,...args:any[]){controller.target.set(fixed.x,fixed.y,fixed.z);return cameraUpdate.call(this,fixed,...args);};
  let stageDraws:number[]=[], inFrame=false;
  const intended=new Map(mask?[[40,[2,0]],[160,[0,0]],[250,[0,3]],[390,[-2,1]]]:[[120,[11,0]],[300,[0,11]],[435,[-10,5]]]);
  w.step=function(...args:any[]){
   const offset=w.tick-start;
   if(targets.has(offset))return;
   if(intended.has(offset)&&!commands.some(x=>x.relative===offset)){
    const [x,z]=intended.get(offset)!;
    commands.push({relative:offset,result:w.issueMove({x,z})});
   }
   return steps.apply(this,args);
  };
  v.renderer.renderBufferDirect=function(...args:any[]){
   const before=this.info.render.calls,result=draw.apply(this,args);
   if(inFrame&&args[0]===v.camera&&this.info.render.calls>before){
    const mesh=b.meshes.indexOf(args[4]);if(mesh>=0)stageDraws.push(mesh);
   }
   return result;
  };
  v.renderScene=function(displayed=true){
   if(!displayed||w.phase!=='battle'||w.paused||w.tick-start>510)return render.call(this,displayed);
   const u=w.entities.get(w.expedition.bio.overlord),state=v.animationStates.get(u?.id)?.sampled,relative=w.tick-start;
   stageDraws=[];inFrame=true;let value;
   try{value=render.call(this,displayed);}finally{inFrame=false;}
   if(!u)return value;
   const pose=b.attributes[0],mesh=b.meshes[0],p=v.camera.position.clone().set(u.x,5.6+b.bodyHeight*.55,u.z).project(v.camera);
   const matrix=mesh?.instanceMatrix.array,rendered=matrix?[matrix[12],matrix[13],matrix[14]]:null;
   const data={tick:w.tick,relative,time:w.time,alive:u.hp>0,displayed:stageDraws.length,drawMeshes:stageDraws,instances:b.meshes.map((m:any)=>m.count),
    visible:w.visibleTo(u,'terran'),bodyVisible:v.bodyVisible(u),inView:Math.abs(p.x)<1&&Math.abs(p.y)<1,
    center:[p.x,p.y],action:u.action,facing:u.facing,x:u.x,z:u.z,anchorDistance:Math.hypot(u.x-w.anchor.x,u.z-w.anchor.z),
    previous:{...u.prev},rendered,damagedAt:u.lastDamagedAt,distanceWalked:u.distanceWalked,pose:state&&{...state},
    skin:pose?[pose.getX(0),pose.getY(0),pose.getZ(0),pose.getW(0)]:null,
    meshVisible:mesh?.visible};
   samples.push(data);
   if(marks.length&&relative>=marks[0])screens.push({...data,mark:marks.shift(),png:v.canvas.toDataURL('image/png')});
   if(targets.delete(relative)){
    // Isolate the model in the real final colour output at the same pose and camera.
    // This extra submission belongs only to the untimed mask diagnostic.
    const rect=160,c=v.canvas,left=Math.round((p.x+1)*c.width/2)-rect/2,top=Math.round((1-p.y)*c.height/2)-rect/2;
    if(left>=0&&top>=0&&left+rect<=c.width&&top+rect<=c.height){
     const cpu=new OffscreenCanvas(rect,rect).getContext('2d',{willReadFrequently:true})!;
     const pixels=()=>{cpu.drawImage(c,left,top,rect,rect,0,0,rect,rect);return cpu.getImageData(0,0,rect,rect).data;};
     const present=pixels(),shown=b.meshes.map((m:any)=>m.visible);
     try{for(const m of b.meshes)m.visible=false;render.call(this,false);}
     finally{b.meshes.forEach((m:any,i:number)=>{m.visible=shown[i];});}
     const background=pixels(),bits:number[]=[];
     for(let n=0;n<present.length;n+=4){
      if(Math.max(Math.abs(present[n]-background[n]),Math.abs(present[n+1]-background[n+1]),Math.abs(present[n+2]-background[n+2]))>=8)bits.push(n/4);
     }
     const edge=bits.some(i=>i<rect||i>=rect*(rect-1)||i%rect===0||i%rect===rect-1);
     masks.push({relative,tick:w.tick,left,top,rect,pixels:bits.length,edge,bits});
     render.call(this,false);
    }else masks.push({relative,tick:w.tick,outsideCrop:true});
   }
   return value;
  };
  g.qaOverlord={finish:()=>{w.step=steps;v.renderScene=render;v.renderer.renderBufferDirect=draw;controller.update=cameraUpdate;return {samples,screens,commands,masks};},
   status:()=>({relative:w.tick-start,phase:w.phase,paused:w.paused,ready:g.qaReady.state.kind})};
  return {start,mask,maskTargets:targets.size,fixed:mask?fixed:null};
 },mask);
 await page.locator('.pause-actions [data-action=pause]:visible').first().click();
 await page.waitForFunction(()=>{const x=(window as any).qaOverlord.status();return x.relative>=510||x.phase!=='battle';},null,{timeout:45000});
 const result=await page.evaluate(()=>(window as any).qaOverlord.finish());
 assert.deepEqual(errors,[]);
 for(const shot of result.screens){const name=`frame-${shot.mark}-${shot.tick}.png`;
  await fs.writeFile(path.join(output,name),Buffer.from(shot.png.split(',')[1],'base64'));delete shot.png;shot.file=name;}
 const summary={fixtureSha256:createHash('sha256').update(raw).digest('hex'),
  maxDrawOffset:Math.max(...result.samples.filter((x:any)=>x.rendered).map((x:any)=>Math.hypot(x.rendered[0]-x.x,x.rendered[2]-x.z))),
  poses:[...new Set(result.samples.filter((x:any)=>x.action==='move').map((x:any)=>x.pose?.seconds))].length,
  headings:[...new Set(result.samples.map((x:any)=>x.facing))].length};
 const report={release,gpu,initial,observation,summary,...result};
 const reportFile=path.join(output,'report.json');
 await fs.writeFile(reportFile,JSON.stringify(report,null,2));
 if(fixed){
  assert.ok(result.samples.length>300&&result.samples.every((x:any)=>x.displayed===2&&x.instances.every((n:number)=>n===1)));
  assert.ok(summary.maxDrawOffset<=1/60+1e-5,`Presentation escaped the adjacent step: ${summary.maxDrawOffset}`);
  assert.ok(summary.poses>5&&summary.headings>5);
  if(mask){assert.equal(result.masks.length,observation.maskTargets);assert.ok(result.masks.every((m:any)=>m.pixels>500&&!m.edge),'The carrier silhouette must be visible and fully contained in every sample');}
  const captured=await page.evaluate(()=>new Promise<any>((resolve,reject)=>{
   const g=window as any,w=g.qaWorld,v=g.qaView,overlord=w.entities.get(w.expedition.bio.overlord);
   const deathBatch=v.gpu.get('overlord.death'),render=v.renderScene,draw=v.renderer.renderBufferDirect;
   const originalSerial=w.visualSerial;
   if(w.phase!=='battle'||!overlord?.hp||!deathBatch)throw Error('No active Overlord death fixture');
   const unhook=()=>{v.renderScene=render;v.renderer.renderBufferDirect=draw;};
   const deadline=setTimeout(()=>{unhook();reject(Error('No presented Overlord death frame'));},8000);
   let draws=0;
   v.renderer.renderBufferDirect=function(...args:any[]){const before=this.info.render.calls,value=draw.apply(this,args);
    if(args[0]===v.camera&&deathBatch.meshes.includes(args[4])&&this.info.render.calls>before)draws++;
    return value;
   };
   v.renderScene=function(displayed=true){draws=0;const value=render.call(this,displayed);
    if(!displayed||!draws)return value;
    const receipt=w.visualEvents.find((e:any)=>e.serial>originalSerial&&e.kind==='death'&&e.entityId===overlord.id);
    if(!receipt)return value;
    clearTimeout(deadline);unhook();
    resolve({tick:w.tick,entity:overlord.id,serial:receipt.serial,model:receipt.modelKey,draws,
     instances:deathBatch.meshes.map((m:any)=>m.count),reviveAfter:w.expedition.bio.overlordAt-receipt.time,
     png:v.canvas.toDataURL('image/png')});
    return value;
   };
   // Controlled lethal damage uses the production hit and death chain.
   w.hit(overlord,1e6,[],1,'zerg',0,1);
  }));
  assert.equal(captured.model,'overlord');assert.ok(Math.abs(captured.reviveAfter-60)<1e-8);
  const {png,...receipt}=captured;
  await fs.writeFile(path.join(output,'death.png'),Buffer.from(png.split(',')[1],'base64'));
  await fs.writeFile(reportFile,JSON.stringify({...report,death:receipt},null,2));
 }
 console.log(JSON.stringify({label:'visible-carrier-window',output,frames:result.samples.length,screens:result.screens.length,commands:result.commands,summary}));
}finally{
 try{if(page)for(const id of (await systemMemory(page).catch(()=>null))?.pids??[])owned.add(id);
  await context?.close();if(owned.size)await waitForExit([...owned]);}
 finally{await server.close();}
 await new Promise<void>((resolve,reject)=>{
  const socket=createConnection(Number(new URL(server.url).port),'127.0.0.1');
  socket.setTimeout(2000,()=>socket.destroy(Error('QA service exit check timed out')));
  socket.once('connect',()=>{socket.destroy();reject(Error('QA service still listening'));});
  socket.once('error',(e:NodeJS.ErrnoException)=>e.code==='ECONNREFUSED'?resolve():reject(e));
 });
 console.log(JSON.stringify({label:'closed',origin:server.url,pids:[...owned]}));
}
