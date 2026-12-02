import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {createServer} from 'vite';

const cache=path.resolve('reports/local/v14-fix-vite'),shots=process.argv[2];
const server=await createServer({root:process.cwd(),configLoader:'runner',cacheDir:cache,logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}});
let browser;
try{
 await server.listen();const addr=server.httpServer!.address();assert.ok(addr&&typeof addr!=='string');
 const url='http://127.0.0.1:'+addr.port;
 browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:1000,height:660}});p.setDefaultTimeout(90000);
 // TSX annotates locally named callbacks; serialized Playwright evaluations need its identity helper.
 await p.addInitScript({content:'globalThis.__name ??= (fn) => fn;'});
 if(shots)await fs.mkdir(shots,{recursive:true});
 const menu=async()=>{await p.goto(url,{waitUntil:'domcontentloaded'});await p.locator('[data-action=menu-new]').first().waitFor({timeout:100000});};
 await menu();
 const indexed=await p.evaluate(async()=>{
  const [{World},{campaignTerrain,chooseCampaignMap},{readArchive,writeArchive},{IndexedSaveBackend,SaveRepository},{openSaveProfile}]=await Promise.all([
   import('/src/simulation/world.ts'),import('/src/data/campaign-map.ts'),import('/src/persistence/archive.ts'),import('/src/persistence/save-repository.ts'),import('/src/app/run-session.ts')
  ]);
  const w=new World({seed:17,terrain:campaignTerrain(chooseCampaignMap(17))});w.start();
  const snapshot=w.captureRun(),pack=(run:any,at:number)=>writeArchive({profile:w.permanentProfile.exportJSON(),run},at);
  const good=pack(snapshot,101),newer=pack(snapshot,102),wrong=pack({...snapshot,map:'retired-map'},103);
  const database='v14-test-'+crypto.randomUUID(),factory={open:(_:string,v:number)=>indexedDB.open(database,v)};
  const req=factory.open(database,1);req.onupgradeneeded=()=>req.result.createObjectStore('snapshots');
  const db=await new Promise<IDBDatabase>((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);});
  const keys=['current','backup1','backup2'];
  async function put(values:unknown[]){
   await new Promise<void>((ok,no)=>{const tx=db.transaction('snapshots','readwrite'),s=tx.objectStore('snapshots');keys.forEach((key,i)=>s.put(values[i],key));tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error);});
  }
  const get=async(key:string)=>new Promise<any>((ok,no)=>{const r=db.transaction('snapshots').objectStore('snapshots').get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
  const check=(b:any)=>{if(b.run)w.restoreRun(b.run,true);};
  const result:Record<string,boolean>={};
  try{
   for(const [label,slots,notice] of [['badBackup',[good,{},{}],false],['badPrimary',[{},good,null],true],['badMap',[wrong,{},good],true]] as const){
    await put([...slots]);
    const selected=await openSaveProfile(factory,check);
    result[label]=selected.savedAt===101&&!!selected.run&&selected.notice.includes('备份')===notice;
    await selected.repository.commit(newer);
    result[label+'Saved']=await get('current')===newer;
    if(label==='badMap')result.keptFallback=await get('backup2')===good;
   }
   const list=await new Promise<any[]>((ok,no)=>{const r=db.transaction('snapshots').objectStore('snapshots').getAllKeys();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
   const recovered=await Promise.all(list.filter(k=>String(k).startsWith('recovery/current/')).map(get));
   result.rawPreserved=recovered.some(v=>typeof v==='object')&&recovered.includes(wrong);
   await put([{},good,null]);const stale=new SaveRepository(new IndexedSaveBackend(factory));await stale.load(check);
   await put([newer,good,null]);try{await stale.commit(good);result.conflict=false;}catch{result.conflict=await get('current')===newer;}
   await put([{},wrong,'broken']);const all=new SaveRepository(new IndexedSaveBackend(factory));const lost=await all.load(check);
   try{await all.commit(good);result.blocked=false;}catch{result.blocked=lost.empty===false&&!lost.bundle&&typeof await get('current')==='object';}
   result.schema=readArchive(good).bundle.run.schema===32;return result;
  }finally{db.close();}
 });
 assert.ok(Object.values(indexed).every(Boolean),JSON.stringify(indexed));console.log('IndexedDB',JSON.stringify(indexed));
 const initial=await p.evaluate(async()=>{
  const special=await import('/src/simulation/special-stages/runtime.ts'),assets=await import('/src/assets/manifest.ts'),tutorial=await import('/src/simulation/tutorial/runtime.ts');
  const {world,view}=(window as any).__SC2_DEBUG__;
  world.start();if(world.starship.account.tutorial?.status==='invited')tutorial.chooseTutorial(world,false);
  world.stage=4;world.prepareStage();const kind='crossing';world.specialStages.ticket={kind,stage:4,claimed:true};
  assets.configurePlatformAssetUrl(()=>null);if(!special.enterSpecialTicket(world))throw Error('ticket rejected');
  await view.syncMap();return {id:world.specialStages.active.id,time:world.time};
 });
 const button=(name:string)=>p.locator('[data-action='+name+']:visible').first();
 await button('special-retry').waitFor();
 if(shots)await p.screenshot({path:path.join(shots,'special-load-failure.png')});
 await button('special-retry').click();await button('special-cancel').waitFor();
 assert.deepEqual(await p.evaluate(()=>{const {world}= (window as any).__SC2_DEBUG__;return {id:world.specialStages.active.id,time:world.time};}),initial);
 await p.evaluate(async()=>{const assets=await import('/src/assets/manifest.ts');assets.configurePlatformAssetUrl(null);});
 await button('special-cancel').click();
 const restored=await p.evaluate(()=>{const {world}= (window as any).__SC2_DEBUG__;return !world.specialStages.active&&!world.specialStages.used.size&&world.specialStages.ticket?.claimed;});assert.ok(restored);
 // A second entry fails on purpose, then the real retry loads the missing map without spending a second ticket.
 const second=await p.evaluate(async()=>{
  const a=await import('/src/assets/manifest.ts'),s=await import('/src/simulation/special-stages/runtime.ts');
  const {world,view}=(window as any).__SC2_DEBUG__;a.configurePlatformAssetUrl(()=>null);
  if(!s.enterSpecialTicket(world))throw Error('returned ticket rejected');await view.syncMap();a.configurePlatformAssetUrl(null);return world.specialStages.active.id;
 });
 assert.notEqual(second,initial.id);await button('special-retry').click();
 await p.waitForFunction(()=>{const {world,view}= (window as any).__SC2_DEBUG__;return world.specialStages.active?.phase==='active'||!!view.specialLoadError;},null,{timeout:150000});
 const failure=await p.evaluate(()=>{const {world,view}=(window as any).__SC2_DEBUG__;return world.specialStages.active?.phase==='active'?null:{phase:world.specialStages.active?.phase,error:view.specialLoadError,errors:view.modelErrors,pending:view.assetsPending,ready:view.specialMapReady,visible:!document.hidden};});
 assert.equal(failure,null,JSON.stringify(failure));
 const active=await p.evaluate(()=>{const {world}= (window as any).__SC2_DEBUG__;const a=world.specialStages.active,t=a.clock;world.step();return {id:a.id,spent:world.specialStages.used.size,ticket:world.specialStages.ticket,advanced:a.clock>t};});
 assert.deepEqual(active,{id:second,spent:1,ticket:null,advanced:true});console.log('Special return and same-instance retry',JSON.stringify(active));

 await menu();
 const tutorial=await p.evaluate(async()=>{
  const {World}=await import('/src/simulation/world.ts'),{newEquipmentAccount}=await import('/src/simulation/starship/inventory.ts');
  const {chooseCampaignMap,campaignTerrain}=await import('/src/data/campaign-map.ts'),t=await import('/src/simulation/tutorial/runtime.ts');
  const {world,view}=(window as any).__SC2_DEBUG__,normal=chooseCampaignMap(17),a=newEquipmentAccount(17);a.tutorial={status:'eligible',version:3};
  const lesson=new World({seed:17,terrain:campaignTerrain({...normal,lesson:3}),equipmentAccount:a});
  if(!t.offerShortTutorial(lesson,{race:'terran',difficulty:'normal',preset:0,hero:null,map:normal,accepted:false})||!t.chooseTutorial(lesson,true)||!lesson.start())throw Error('lesson setup');
  world.restoreRun(lesson.captureRun());
  (window as any).__v14Attempts=0;view.load=async()=>{(window as any).__v14Attempts++;throw Error('测试：教学退出资源不可用');};
  return t.chooseTutorial(world,false);
 });assert.ok(tutorial);
 await p.waitForFunction(()=>(window as any).__SC2_REPORT__()?.readiness?.phase==='error');
 await button('flow-cancel').click();
 await p.evaluate(()=>{(window as any).__SC2_DEBUG__.world.changed();});
 await p.waitForFunction(()=>(window as any).__v14Attempts>=2&&(window as any).__SC2_REPORT__()?.readiness?.phase==='error');
 console.log('Tutorial exit rescheduled after cancel',await p.evaluate(()=>(window as any).__v14Attempts));
}finally{await browser?.close();await server.close();}
