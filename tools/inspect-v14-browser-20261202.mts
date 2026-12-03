import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {createServer, preview} from 'vite';

const [edition,root=process.cwd(),screenshots,mode] = process.argv.slice(2);
assert.ok(edition==='main'||edition==='packed');
const packed=edition==='packed';
const server=packed
 ? await preview({configFile:false,root,logLevel:'error',build:{outDir:'sites/size-optimized-site/public'},preview:{host:'127.0.0.1',port:0}})
 : await createServer({root,configLoader:'runner',cacheDir:fileURLToPath(new URL('../reports/local/v14-audit-20261202/vite-cache',import.meta.url)),logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}});
let browser:Awaited<ReturnType<typeof chromium.launch>>|undefined;
let checkFailed=false;
try {
 if(!packed)await (server as Awaited<ReturnType<typeof createServer>>).listen();
 const address=server.httpServer!.address();
 assert.ok(address&&typeof address!=='string');
 browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--use-angle=swiftshader','--enable-unsafe-swiftshader'],timeout:15000});
 const context=await browser.newContext({viewport:{width:1280,height:800}});
 const page=await context.newPage();
 page.setDefaultTimeout(12000);
 const errors:string[]=[];
 const requests=new Map<number,number>();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>requests.set(r.status(),(requests.get(r.status())??0)+1));
 const local='http://127.0.0.1:'+address.port;
 await context.route('**/*',route=>route.request().url().startsWith(local+'/')?route.continue():route.abort());
 await page.goto(local+'/',{waitUntil:'commit',timeout:40000});
 const client=await page.evaluate(()=>({
  build:document.querySelector('meta[name=sc2-app-build]')?.getAttribute('content'),
  manifest:document.querySelector('meta[name=sc2-asset-manifest]')?.getAttribute('content'),
  module:[...document.querySelectorAll('script[type=module][src]')].at(-1)?.getAttribute('src')
 }));
 console.log(JSON.stringify({edition,client}));
 if(packed&&client.module){
  const publicRoot=path.resolve(root,'sites/size-optimized-site/public');
  const launcher=await readFile(path.resolve(publicRoot,client.module),'utf8');
  const asset=launcher.match(/sc2-entry\.[a-f0-9]+\.js\.gz/)?.[0];
  assert.ok(asset,'No compressed entry in launcher');
  const bytes=gunzipSync(await readFile(path.join(publicRoot,'assets',asset))).toString('utf8');
  console.log(JSON.stringify({asset,independentGundam:bytes.includes('doomsday-gundam'),freeReturnParameter:bytes.includes('returnSeconds')}));
 }
 const menu=page.locator('[data-action=menu-new]').first();
 try {
  if(!packed&&mode==='faults'){
   await menu.waitFor({timeout:65000});
   const db=await page.evaluate(async()=>{
    const [profile,archive,repository]=await Promise.all([
     import('/src/simulation/progression/permanent-profile.ts'),
     import('/src/persistence/archive.ts'),
     import('/src/persistence/save-repository.ts')
    ]);
    const valid=archive.writeArchive({profile:new profile.PermanentProfile().exportJSON(),run:null});
    const database='sc2-v14-audit-fixture';
    const factory={open(_name:string,version?:number){return indexedDB.open(database,version);}} as IDBFactory;
    const request=factory.open(database,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('snapshots');
    const idb=await new Promise<IDBDatabase>((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    const observed:Record<string,{loaded:boolean;notice?:string;error?:string}>={};
    try{
     for(const [label,current,backup2] of [['validCurrent',valid,valid],['invalidCurrent',{},valid],['invalidBackup',valid,{}]] as const){
      await new Promise<void>((resolve,reject)=>{
       const tx=idb.transaction('snapshots','readwrite'),slots=tx.objectStore('snapshots');
       slots.put(current,'current');slots.put(valid,'backup1');slots.put(backup2,'backup2');
       tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);
      });
      try{
       const result=await new repository.SaveRepository(new repository.IndexedSaveBackend(factory)).load();
       observed[label]={loaded:!!result.bundle,notice:result.notice};
      }catch(e){observed[label]={loaded:false,error:(e as Error).message};}
     }
     return observed;
    }
    finally{idb.close();}
   });
   console.log(JSON.stringify({idb:db}));
   assert.ok(db.validCurrent.loaded&&!db.invalidCurrent.loaded&&!db.invalidBackup.loaded);
   const map=await page.evaluate(async()=>{
    const special=await import('/src/simulation/special-stages/runtime.ts');
    const assets=await import('/src/assets/manifest.ts');
    const tutorial=await import('/src/simulation/tutorial/runtime.ts');
    const {world,view}=(window as any).__SC2_DEBUG__;
    if(!world.start())throw Error('Unable to create a stage-four probe');
    if(world.starship.account.tutorial?.status==='invited')tutorial.chooseTutorial(world,false);
    world.stage=4;
    world.prepareStage();
    const kinds=special.legalSpecialKinds(world);
    const kind=kinds.includes('crossing')?'crossing':kinds[0];
    world.specialStages.ticket={kind,stage:4,claimed:true};
    if(!special.enterSpecialTicket(world))throw Error(JSON.stringify({kind,notice:world.notice,paused:world.paused,decision:world.requiresPlayerDecision}));
    assets.configurePlatformAssetUrl(()=>null);
    try{
     await view.syncMap();
     const before=world.tick;
     const paused=world.paused;
     world.paused=false;
     world.step();
     return {kind,phase:world.specialStages.active?.phase,paused,before,after:world.tick,
      error:view.modelErrors.find((e:string)=>e.startsWith('map:')),autoRetry:!!view.syncMap(),returnAction:special.quitSpecialStage(world)};
    }finally{assets.configurePlatformAssetUrl(null);}
   });
   console.log(JSON.stringify({mapFault:map}));
   assert.ok(map.error&&map.before===map.after&&map.phase==='loading'&&!map.autoRetry&&!map.returnAction);
  }else{
  await menu.click({timeout:55000});
  for(const selector of ['[data-action=menu-race][data-race=protoss]','[data-action=menu-race-next]','[data-action=menu-difficulty-next]','[data-action=menu-start]']){
   await page.locator(selector).first().click();
  }
  const choice=page.locator('[data-tutorial=skip]:visible');
  await choice.click({timeout:12000}).catch(()=>{});
  await page.locator('[data-action=flow-continue]:visible').first().click({timeout:125000});
  await page.waitForFunction(()=>{const game=(window as any).__SC2_REPORT__?.();return game?.phase==='battle';},undefined,{timeout:20000});
  const report=()=>page.evaluate(()=>{const {phase,stage,time,save,resourceMemory,simulationBacklogSeconds,assetsPending,errors,fps}= (window as any).__SC2_REPORT__();return {phase,stage,time,save,resourceMemory,simulationBacklogSeconds,assetsPending,errors,fps};});
  console.log(JSON.stringify({battleEntry:await report()}));
  await page.waitForFunction(()=> (window as any).__SC2_REPORT__?.().time>.25,undefined,{timeout:42000});
  console.log(JSON.stringify({started:await report()}));
  await page.locator('[data-action=pause]:visible').first().click();
  const paused=await report();
  await page.waitForTimeout(350);
  assert.equal((await report()).time,paused.time);
  await page.reload({waitUntil:'domcontentloaded',timeout:55000});
  await page.locator('[data-action=save-continue]:visible').first().click({timeout:55000});
  await page.locator('[data-action=flow-continue]:visible').first().click({timeout:55000});
  console.log(JSON.stringify({reloaded:await report()}));
  }
 } catch(e) {checkFailed=true; console.log(JSON.stringify({menuError:String(e).slice(0,650)})); }
 console.log(JSON.stringify({runtime:await page.evaluate(()=>{const r=(window as any).__SC2_REPORT__?.();return r?{phase:r.phase,time:r.time,readiness:r.readiness,resourceMemory:r.resourceMemory,assetsPending:r.assetsPending,errors:r.errors,fps:r.fps}:null;})}));
 console.log(JSON.stringify({visibleText:(await page.locator('body').innerText()).trim().slice(0,500),errors:errors.slice(0,8),requests:[...requests]}));
 if(screenshots)await page.screenshot({path:path.join(screenshots,edition+'.png'),timeout:8000});
} finally {
 await browser?.close();
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{await Promise.race([server.close(),new Promise<void>(resolve=>{timer=setTimeout(resolve,3000);})]);}
 finally{clearTimeout(timer);}
}
process.exit(checkFailed?1:0);
