import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {World} from '../src/simulation/world';
import {isEvoId} from '../src/data/zerg-evolution';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {applyEvolution} from '../src/simulation/progression/evolution-acquisition';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {RUN_SCHEMA} from '../src/simulation/persistence/run-snapshot';
import {overlayLayout} from '../src/ui/presentation/overlay-layout';
import {startQaReleaseServer} from './qa-release-server.mjs';

const root=path.resolve(process.env.SC2_EVO_WEB??'dist/zerg-evolution-qa');
const release=JSON.parse(await fs.readFile(path.join(root,'web-release.json'),'utf8'));
assert.equal(release.runSchema,RUN_SCHEMA,'The QA fixture and the release must use the same save schema');
const seed=201120,w=new World({race:'zerg',seed,waves:false,terrain:campaignTerrain(chooseCampaignMap(seed))});
w.starship.enabled=true;
if(w.starship.account.tutorial)w.starship.account.tutorial.status='completed';
assert.ok(w.start());
w.missions.enabled=w.encounters.enabled=false;
w.expedition.ledger=[];w.pods=[];
for(const g of w.expedition.building!.groups)g.enabled=false;
assert.ok(applyEvolution(w,'EVO-W01','setup-training'));
assert.ok(applyEvolution(w,'EVO-W05','setup-hatch'));
w.stage=3;w.endStage();
if(w.rewardRound==='building')assert.ok(w.skipReward());
w.wallet.minerals=500;w.wallet.gas=300;
for(let n=0;n<350&&!w.rewards.some(r=>r.value==='EVO-W02');n++){
 w.expedition.bonusRefreshRemaining=1;
 assert.ok(w.refreshOffers());
}
const offer=w.rewards.find(r=>r.value==='EVO-W02');assert.ok(offer);
w.wallet.minerals=500;w.wallet.gas=300;
const fixture=writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun(),equipment:w.starship.account});
const app=await startQaReleaseServer(root);
const url=app.url;
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--autoplay-policy=no-user-gesture-required']});
const page=await browser.newPage({viewport:{width:1280,height:800},acceptDownloads:true});
page.setDefaultTimeout(40000);
const errors:string[]=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url))errors.push(r.status()+' '+r.url());});
const read=()=>page.evaluate(()=>(window as any).__SC2_REPORT__?.());
async function resizeShop(size:{width:number;height:number}){
 await page.setViewportSize(size);
 const {mode}=overlayLayout(size.width,size.height);
 await page.waitForFunction(({width,height,mode})=>{
  const overlay=document.querySelector<HTMLElement>('#overlay'),rect=overlay?.getBoundingClientRect();
  return overlay?.dataset.layout===mode&&rect&&Math.abs(rect.width-width)<2&&Math.abs(rect.height-height)<2;
 },{...size,mode});
}
const waitForLoad=()=>page.waitForFunction(()=>{const r=(window as any).__SC2_REPORT__?.();return r&&(['ready','error'].includes(r.readiness.phase)||r.phase==='battle'&&!r.readiness.kind&&r.assetsReady);},null,{timeout:220000,polling:300});
async function ready(){
 await waitForLoad();
 const initial=(await read()).readiness;
 if(initial.phase==='error'&&initial.error==='音效资源等待超时，请重试'){
  console.log('音效资源等待超时，点击一次正式重试按钮');
  await page.locator('[data-action=flow-retry]:visible').click();
  await page.waitForFunction(()=>(window as any).__SC2_REPORT__().readiness.phase!=='error');
  await waitForLoad();
 }
 const settled=(await read()).readiness;
 assert.notEqual(settled.phase,'error',settled.error);
 const b=page.locator('[data-action=flow-continue]:visible');if(await b.count())await b.click();
}
async function settings(){
 if(!await page.locator('[data-action=settings]:visible').count())await page.locator('[data-action=pause]:visible').first().click();
 await page.locator('[data-action=settings]:visible').first().click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
}
async function load(contents:Uint8Array){
 await page.goto(url);
 await page.waitForFunction(()=>(window as any).__SC2_REPORT__?.().phase==='menu',null,{timeout:180000});
 assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'),release.appBuildId);
 if(release.packedWorker)assert.equal(await page.evaluate(()=>new URL(navigator.serviceWorker.controller!.scriptURL).pathname.split('/').pop()),release.packedWorker);
 await page.locator('[data-action=settings]:visible').first().click();
 await page.locator('[data-action=settings-tab][data-tab=saves]').click();
 const chooser=page.waitForEvent('filechooser');
 await page.locator('[data-action=menu-load-file]').click();
 await(await chooser).setFiles({name:'zerg-evolution-qa.json',mimeType:'application/json',buffer:Buffer.from(contents)});
 await ready();
}
try {
 if(process.env.SC2_EVO_SURFACE){
  const w=new World({race:'zerg',seed,waves:false,terrain:campaignTerrain(chooseCampaignMap(seed))});
  w.starship.enabled=true;if(w.starship.account.tutorial)w.starship.account.tutorial.status='completed';
  assert.ok(w.start());w.missions.enabled=w.encounters.enabled=false;
  const art=process.env.SC2_EVO_SURFACE,blood=art==='brood',claws=art==='claws',limb=art==='regrow',id=limb?'EVO-N07':blood?'EVO-P03':claws?'EVO-W01':'EVO-O03';
  assert.ok(applyEvolution(w,id));
  const f=blood?'brood_lord':claws||limb?'ultralisk':'evolution_xenomorph',camera=w.anchor;
  if(!w.expedition.familySlots.includes(f))w.expedition.familySlots.push(f);
  const lead=w.addFamilyMember(f,{x:camera.x-2,z:camera.z+2});
  if(art==='spine'){
   const target=w.addUnit('roach','zerg',lead.x+6,lead.z);target.hp=target.maxHp=15000;target.moveSpeed=.1;
   w.hash.rebuild(w.entities.values());w.fire(lead,target);w.advance(2/60);
   assert.ok(w.weaponFlights.some(p=>p.source.id===lead.id&&p.point.x>p.from.x));
  }else w.addFamilyMember('hydralisk',{x:camera.x+2,z:camera.z+2});
  if(claws){
   for(const card of ['EVO-W03','EVO-W05','EVO-W07'] as const)assert.ok(applyEvolution(w,card));
   const target=w.addUnit('roach','zerg',lead.x+.6,lead.z+1.3);
   target.hp=target.maxHp=8000;w.hash.rebuild(w.entities.values());
  }
  if(limb){
   assert.ok(applyEvolution(w,'EVO-W07'));assert.ok(applyEvolution(w,'EVO-B09'));
   const attacker=w.addUnit('roach','zerg',lead.x+1,lead.z+1);
   attacker.maxHp=attacker.hp=90000;attacker.weaponDamage=lead.maxHp*.28+lead.armor;attacker.nextShotAt=.4;
   w.hash.rebuild(w.entities.values());
   for(let i=0;i<120&&!lead.evolutionInjury?.sever;i++)w.advance(.05);
   assert.ok(lead.evolutionInjury?.sever,'opponent never severed the lead limb');
   w.advance(.18);
  }
  if(blood){
   assert.ok(applyEvolution(w,'EVO-W04'));lead.hp*=.7;
   const target=w.addUnit('roach','zerg',camera.x-1,camera.z+6);
   target.maxHp=target.hp=8000;target.weaponDamage=1;
   w.hash.rebuild(w.entities.values());
  }
  const archive=writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun(),equipment:w.starship.account});
  await load(Buffer.from(archive));
  const unpause=page.locator('.pause-actions [data-action=pause]:visible');if(await unpause.count())await unpause.click();
  await page.waitForFunction(id=>{const s=(window as any).__SC2_REPORT__();return s.phase==='battle'&&s.evolution?.ranks[id]&&s.time>(id==='EVO-O03'?.3:1.35);},id,{timeout:100000,polling:100});
  if(art==='spine'){
   for(const model of ['NeedleSpinesWeapon','HydraliskAttackImpact']){
    await page.waitForFunction(model=>{
     const r=(window as any).__SC2_REPORT__?.(),source=r?.sourceCombat?.source;
     return r?.phase==='battle'&&source?.modelDraws.some((m:any)=>m.model===model&&m.meshes+m.ribbons+m.particles>0);
    },model,{timeout:90000,polling:'raf'});
   }
  }
  const live=await read();assert.deepEqual(live.errors,[]);assert.deepEqual(errors,[]);
  if(process.env.SC2_EVO_SCREEN)await page.screenshot({path:process.env.SC2_EVO_SCREEN});
  console.log(JSON.stringify({build:release.appBuildId,worker:release.packedWorker??null,surface:id,time:live.time,errors}));
 }else{
 await load(Buffer.from(fixture));
 console.log('已载入锁主前的正式关间存档');
 await page.locator('[data-action=reward][data-id="'+offer.offerId+'"]').click();
 await page.waitForFunction(()=>(window as any).__SC2_REPORT__().evolution?.main==='zerg-evolution');
 const nodes=page.locator('[data-action=armed-node]:visible');
 await nodes.first().waitFor();
 assert.equal(await nodes.count(),3);
 const portrait=page.locator('.imx-art .evolution-unit-portrait img').first();
 await portrait.waitFor();
 await portrait.evaluate(async (img:HTMLImageElement)=>{await img.decode();if(!img.naturalWidth)throw Error('Empty evolution portrait');});
 const layouts=[],screenshot=process.env.SC2_EVO_SCREEN;
 for(const size of [{width:1280,height:800},{width:860,height:415},{width:415,height:860}]){
  await resizeShop(size);
  const available=await nodes.count();assert.equal(available,3);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
  assert.ok(overflow<=0,'node choices overflow the viewport at '+size.width+'x'+size.height);
  assert.ok(await nodes.evaluateAll(buttons=>buttons.every(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1;})));
  layouts.push({size,available,overflow});
  if(screenshot)await page.screenshot({path:size.width===1280?screenshot:screenshot.replace(/\.png$/,'-'+size.width+'x'+size.height+'.png')});
 }
 await resizeShop({width:1280,height:800});
 const chosenButton=page.locator('[data-action=armed-node]:visible:not([data-node="EVO-N04"])').first();const chosen=await chosenButton.getAttribute('data-node');
 assert.ok(isEvoId(chosen));
 await chosenButton.click();
 await page.waitForFunction(id=>(window as any).__SC2_REPORT__().evolution?.ranks[id!]===1,chosen);
 await settings();
 await page.locator('[data-action=save-now]').click();
 await page.waitForFunction(()=>{const r=(window as any).__SC2_REPORT__().save;return !r.busy&&r.message.includes('已保存');});
 const saving=page.waitForEvent('download');
 await page.locator('[data-action=save-export]').click();
 const written=await fs.readFile((await(await saving).path())!);
 console.log('已通过正式商店购买和免费节点领取，检查导出档');
 const persisted=readArchive(written.toString()).bundle.run!;
 assert.equal(persisted.state.expedition.build!.main,'zerg-evolution');
 assert.equal(persisted.state.expedition.evolution!.ranks['EVO-W02'],1);
 assert.equal(persisted.state.expedition.evolution!.ranks[chosen],1);
 await load(written);
 assert.equal((await read()).stage,3);
 await page.locator('[data-action=skip]:visible').first().click();
 await ready();
 const pause=page.locator('.pause-actions [data-action=pause]:visible');
 if(await pause.count())await pause.click();
 await page.waitForFunction(()=>{const r=(window as any).__SC2_REPORT__();return r.phase==='battle'&&r.stage===4&&r.evolution?.ranks['EVO-W02']===1;},null,{timeout:100000,polling:300});
 const result=await read();
 assert.equal(result.evolution.main,'zerg-evolution');
 assert.equal(result.evolution.ranks[chosen],1);
 if(screenshot)await page.screenshot({path:screenshot.replace(/\.png$/,'-battle.png')});
 assert.deepEqual(errors,[]);assert.deepEqual(result.errors,[]);
 console.log(JSON.stringify({build:release.appBuildId,schema:release.runSchema,packedWorker:release.packedWorker??null,choice:chosen,layouts,restored:true,stage:result.stage,reported:result.evolution,pageErrors:errors,reportErrors:result.errors}));
 }
}catch(error){
 const r=await read().catch(()=>null);
 console.error(JSON.stringify({phase:r?.phase,stage:r?.stage,load:r?.readiness,swarm:r?.evolution,save:r?.save,alerts:await page.locator('[role=alert]:visible').allTextContents().catch(()=>[]),errors}));
 throw error;
}finally{
 await browser.close();
 await app.close();
}
