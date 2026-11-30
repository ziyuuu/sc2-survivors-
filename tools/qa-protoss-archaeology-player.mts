import {createContentPlan} from '../src/simulation/progression/run-content';
import {newEquipmentAccount} from '../src/simulation/starship/inventory';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {World} from '../src/simulation/world';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {shopProgress} from '../src/ui/presentation/shop-progress';
import type {ExpeditionReward} from '../src/simulation/progression/expedition-drafts';
const map=chooseCampaignMap(2811),w=new World({race:'protoss',seed:2811,waves:false,terrain:campaignTerrain(map),equipmentAccount:newEquipmentAccount(2811)});
w.configureCampaign(map);
w.start(undefined,createContentPlan(map.seed,'protoss','normal'));w.endStage();w.skipReward();w.wallet.minerals=w.wallet.gas=12000;
let offer:ExpeditionReward|undefined;
for(let i=0;i<300&&!offer;i++){
 offer=(w.rewards as ExpeditionReward[]).find(r=>r.expeditionEffect.kind==='archaeology'&&w.canChooseReward(r));
 if(!offer){w.expedition.bonusRefreshRemaining=1;assert.ok(w.refreshOffers());}
}
assert.ok(offer);const id=offer.offerId;console.log('native offer fixture',offer.name);
const fixture=Buffer.from(writeArchive({profile:w.permanentProfile.exportJSON(),equipment:w.starship.account,run:w.captureRun(),shopProgress:shopProgress(w).snapshot()}));
const release=JSON.parse(await fs.readFile('dist/protoss-archaeology-review/web-release.json','utf8'));
new World({equipmentAccount:newEquipmentAccount(8)}).restoreRun(readArchive(fixture.toString('utf8')).bundle.run!,true);
const browser=await chromium.launch({channel:'chrome',headless:!process.argv.includes('--headed'),args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});page.setDefaultTimeout(360000);
 await page.addInitScript(()=>{
  window.addEventListener('webglcontextlost',()=>console.warn('战役正在恢复 WebGL'),true);
  window.addEventListener('webglcontextrestored',()=>console.warn('战役已恢复 WebGL'),true);
 });
 page.on('console',m=>{if(/战役.*WebGL|THREE.WebGLProgram: Shader Error/.test(m.text()))console.log(m.text().slice(0,700));});
 const errors:string[]=[];page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message);});
 page.on('response',r=>{if(r.status()>=400){errors.push(r.status()+' '+r.url());console.log('response',errors.at(-1));}});
 const loading=setInterval(()=>{void page.evaluate(()=>(window as any).__SC2_REPORT__?.().readiness).then(r=>{if(r?.kind)console.log('loading',r.phase,r.label,r.done,r.total,r.error??'');}).catch(()=>{});},30000);loading.unref();
 async function fromMenu(bytes:Buffer){
  await page.goto('http://127.0.0.1:15331/',{waitUntil:'domcontentloaded'});
  const build=await page.locator('meta[name=sc2-app-build]').getAttribute('content');
  assert.equal(build,release.appBuildId);console.log('campaign build',build);
  await page.locator('.formal-home [data-action=settings]').click();await page.locator('[data-action=settings-tab][data-tab=saves]').click();
  const picker=page.waitForEvent('filechooser');await page.locator('[data-action=menu-load-file]').click();await(await picker).setFiles({name:'远征.json',mimeType:'application/json',buffer:bytes});
  console.log('import submitted');
  const gate=page.locator('[data-action=flow-continue]:enabled');
  await page.waitForFunction(()=>{
   const state=(window as any).__SC2_REPORT__?.().readiness;
   return document.querySelector('[data-action=flow-continue]:enabled')||state?.phase==='error'&&!/WebGL 上下文丢失/.test(state.error)||document.body.innerText.includes('存档无法读取。');
  });
  const state=await page.evaluate(()=>(window as any).__SC2_REPORT__?.().readiness);
  assert.notEqual(state?.phase,'error',state?.error);
  assert.ok(await gate.isVisible(),'正式入口拒绝了档案');await gate.click();console.log('entered imported session',await page.evaluate(()=>(window as any).__SC2_REPORT__?.().phase));
 }
 try{
  await fromMenu(fixture);const card=page.locator('button[data-action=reward][data-id="'+id+'"]');await card.click();console.log('purchased',offer.name);
  await page.locator('.im-heading [data-action=settings]').click();await page.locator('[data-action=settings-tab][data-tab=saves]').click();
  const download=page.waitForEvent('download');await page.locator('[data-action=save-export]').click();const bytes=await fs.readFile((await (await download).path())!);
  const run=readArchive(bytes.toString('utf8')).bundle.run!;assert.equal(run.schema,32);assert.ok(run.state.expedition.archaeology!.purchases.some(r=>r.offerId===id));
  console.log('exported one paid receipt',run.schema,run.state.phase,run.state.stage);
  await fromMenu(bytes);await page.locator('#reward-cards').waitFor();console.log('restored shop');await page.locator('[data-action=skip]').click();console.log('requested next battle');
  await page.waitForFunction(stage=>{const status=(window as any).__SC2_REPORT__?.();return status?.phase==='battle'&&status.stage===stage;},run.state.stage+1,{timeout:360000});
  assert.deepEqual(errors,[]);console.log('imported purchased archive and entered next battle',await page.evaluate(()=>(window as any).__SC2_REPORT__().stage));
 }catch(e){console.log('player flow failure',String(e));console.log('last visible controls',await page.locator('button:visible').allTextContents().catch(()=>[]));console.log('body',(await page.locator('body').innerText({timeout:4000}).catch(()=>'' )).slice(-600));throw e;}
}finally{await browser.close();}
