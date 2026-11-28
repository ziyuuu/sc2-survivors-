import {pendingBuildChoice} from '../src/simulation/combat/armed-support';
import {updateExpeditionProduction} from '../src/simulation/expedition-production';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {chromium} from '@playwright/test';
import {World} from '../src/simulation/world';
import {PROTOSS_SIX,protossProfiles,type ProtossSix} from '../src/data/protoss-six';
import {familyLine} from '../src/data/expedition-buildings';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {startQaReleaseServer} from './qa-release-server.mjs';
import type {ExpeditionReward} from '../src/simulation/progression/expedition-drafts';

const branch=process.argv.includes('--unity')?'unity':'psionic';
function cardLevel(w:World,id:string){const ranks:Record<string,number|undefined>=w.expedition[branch]?.ranks??{};return ranks[id];}
function shop(f:ProtossSix){
 const seed=112611;const w=new World({race:'protoss',seed,waves:false,terrain:campaignTerrain(chooseCampaignMap(seed))});
 w.starship.enabled=true;if(w.starship.account.tutorial)w.starship.account.tutorial.status='completed';
 assert.ok(w.start());w.missions.enabled=w.encounters.enabled=false;
 w.wallet.minerals=12000;w.wallet.gas=12000;
 const spec=protossProfiles[f],line=familyLine(f),b=w.expedition.building!;
 for(const prereq of spec.requiresAny)w.expedition.tech['unlock.'+prereq]=1;
 if(!b.groups.some(g=>g.kind===line)){
  const id=b.nextFacility++;b.groups.push({id:'p'+id,kind:line as 'robotics'|'stargate',ids:[id],directions:[],line,enabled:true,outputs:[],cursor:0});
 }
 w.stage=spec.firstBattle-1;w.endStage();assert.ok(w.setDevelopmentTarget('unlock.'+f));
 b.offers={};b.quotes={};w.generateDevelopmentOffers(w.draftWindowKey);w.setDevelopmentDirection(line);
 for(let i=0;i<25&&!w.rewards.some(r=>r.value==='unlock.'+f);i++){w.expedition.bonusRefreshRemaining=1;w.refreshOffers();}
 const offer=w.rewards.find(r=>r.value==='unlock.'+f);assert.ok(offer,f);
 const save=()=>writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun(),equipment:w.starship.account});
 const before=save();assert.ok(w.purchaseDevelopmentOffer(w.draftWindowKey,offer.offerId));assert.equal(w.expedition.tech['unlock.'+f],1);
 let card:ExpeditionReward|undefined;
 for(let i=0;i<100;i++){
  card=(w.rewards as ExpeditionReward[]).find(r=>r.expeditionEffect.kind===branch);if(card)break;
  w.expedition.bonusRefreshRemaining=1;assert.ok(w.refreshOffers());
 }
 assert.ok(card&&card.expeditionEffect.kind===branch,'正式商店未投放灵能牌');const cardId=card.expeditionEffect.cardId,cardOffer=card.offerId;
 assert.ok(w.setProductionOutputs(line,[f]),'无法选择 '+f+' 的训练');const shelf=save();assert.ok(w.claimReinforcement(w.draftWindowKey,cardOffer));assert.equal(cardLevel(w,cardId),1);
 const run=readArchive(save()).bundle.run!;w.restoreRun(run);assert.equal(cardLevel(w,cardId),1);
 assert.ok(w.finishIntermission());assert.equal(w.stage,spec.firstBattle);
 // The facility must open an actual paid order after returning from intermission.
 w.paused=false;w.advance(.5);
 const job=w.expedition.ledger.find(j=>j.family===f);
 assert.ok(job,'没有训练订单 '+f);
 assert.ok(job.passengers.some(p=>p.paid.minerals===spec.minerals&&p.paid.gas===spec.gas),'没有训练扣款 '+f);
 if(process.argv.includes('--delivery')){
  // Advance the paid facility clock, then play the actual pickup and passenger release.
  updateExpeditionProduction(w,job.remaining+.01,false);
  const pod=w.pods.find(p=>p.jobId===job.id);assert.ok(pod);
  for(const [i,family] of ['stalker','stalker','stalker','stalker','stalker'].entries())w.addFamilyMember(family as 'stalker'|'zealot',{x:pod.x+i*.35-1,z:pod.z+3},8);
  assert.ok(w.issueMove(pod));
  for(let i=0;i<150&&!w.familyBodies(f).some(u=>u.hp>0);i++)w.advance(.5);
  const body=w.familyBodies(f).find(u=>u.hp>0);
  assert.ok(body,f+' 未接应：'+pod.status+' '+JSON.stringify(job.passengers.map(p=>p.status)));
  assert.equal(job.passengers[0].entityId,body.id);w.restoreRun(w.captureRun());assert.ok(w.familyBodies(f).some(u=>u.id===body.id));
 }
 console.log(f,cardId,w.stage,job.state);
 return {before,shelf,cardOffer,cardId,unitOffer:offer.offerId};
}
function nodeShelf(){
 const w=new World({race:'protoss',seed:2611,waves:false,sandbox:true,terrain:false,obstacles:[]});
 assert.ok(w.start());w.missions.enabled=w.encounters.enabled=false;w.wallet.minerals=w.wallet.gas=50000;
 w.endStage();w.rewardRound='random';w.expedition.developmentBought=true;
 const nodes:number[]=[];
 for(let round=0;round<150&&nodes.length<4;round++){
  const shelf=(w.rewards as ExpeditionReward[]).find(r=>!r.sold&&r.expeditionEffect.kind===branch&&w.canChooseReward(r));
  if(shelf)assert.ok(w.claimReinforcement(w.draftWindowKey,shelf.offerId));
  const choice=pendingBuildChoice(w);
  if(choice){
   const wallet={...w.wallet},offers=[...choice.offers];
   assert.equal(offers.length,3);assert.ok(!w.finishIntermission());w.restoreRun(w.captureRun());
   assert.deepEqual(pendingBuildChoice(w)?.offers,offers);assert.ok(w.claimBuildChoice(choice.id,w.expedition.shopRevision,offers[0]));
   assert.ok(!w.claimBuildChoice(choice.id,w.expedition.shopRevision,offers[0]));assert.deepEqual(w.wallet,wallet);
   assert.match(offers[0],new RegExp('^'+(branch==='unity'?'UNI':'PSI')+'-'+(nodes.length<3?'N':'O')));nodes.push(choice.at);
  }
  if(nodes.length===4)break;
  w.expedition.bonusRefreshRemaining=1;assert.ok(w.refreshOffers());
 }
 assert.deepEqual(nodes,[3,6,9,12]);assert.equal(w.expedition.build!.main,'protoss-'+branch);
 console.log('正式货架与免费节点',nodes.join('/'));
}
if(process.argv.includes('--nodes'))nodeShelf();
const fixtures=PROTOSS_SIX.map(shop);
if(process.argv.includes('--browser')){
 const root=path.resolve(process.env.SC2_PROTOSS_WEB??'dist/protoss-review-20261126');
 const release=JSON.parse(await fs.readFile(root+'/web-release.json','utf8'));
 const server=await startQaReleaseServer(root);
 const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding',...(process.env.SC2_QA_SYNC_SHADERS?['--disable-webgl-extensions=KHR_parallel_shader_compile']:[])]});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800},acceptDownloads:true});const errors:string[]=[];page.setDefaultTimeout(180000);
  const holdCompletion=process.argv.includes('--hold-shader-completion');
  const trace=process.argv.includes('--trace-shaders')||holdCompletion;
  if(trace){
   if(holdCompletion)await page.addInitScript(()=>{(window as any).__SC2_HOLD_SHADER_COMPLETION__=true;});
   if(process.argv.includes('--probe-shader-link'))await page.addInitScript(()=>{(window as any).__SC2_PROBE_LINK_STATUS__=true;});
   if(process.argv.includes('--probe-shader-submit'))await page.addInitScript(()=>{(window as any).__SC2_PROBE_SHADER_SUBMIT__=true;});
   await page.addInitScript({path:fileURLToPath(new URL('./fixtures/shader-poll-trace.js',import.meta.url))});
   page.on('console',msg=>{if(msg.text().startsWith('SC2_SHADER_'))console.log(msg.text());});
  }
  const low=process.argv.includes('--low');
  if(low)await page.addInitScript(()=>{
   localStorage.setItem('sc2.combatDetail','low');
   localStorage.setItem('sc2.graphics.v1',JSON.stringify({version:1,preset:'low',tier:'low',texture:'low'}));
  });
  // Also exercise Chrome's real synchronous compilation path on hosts with slow parallel shader completion.
  if(process.env.SC2_QA_SYNC_SHADERS)await page.addInitScript(()=>{
   const original=WebGL2RenderingContext.prototype.getExtension;
   WebGL2RenderingContext.prototype.getExtension=function(name:string){return name==='KHR_parallel_shader_compile'?null:original.call(this,name);};
  });
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(server.url))errors.push(r.status()+' '+r.url());});
  const settings=async()=>{if(!await page.locator('[data-action=settings]:visible').count())await page.locator('[data-action=pause]:visible').first().click();await page.locator('[data-action=settings]:visible').first().click();await page.locator('[data-action=settings-tab][data-tab=saves]').click();};
  const report=()=>page.evaluate(()=>(window as any).__SC2_REPORT__());
  const ready=async()=>{
   for(let attempt=0;attempt<2;attempt++){
    await page.waitForFunction(observe=>{
     const r=(window as any).__SC2_REPORT__?.();
     if(observe&&r?.readiness?.label==='准备战场着色器'&&r.readiness.total>0){
      const now=performance.now(),diagnostics=window as any;
      const batch=diagnostics.__SC2_QA_SHADER_BATCH__??={first:now,last:now,done:0,total:r.readiness.total};
      if(r.readiness.done>batch.done){batch.done=r.readiness.done;batch.last=now;}
     }
     return r?.readiness.phase==='ready'||r?.readiness.phase==='error'||
      !r?.readiness.kind&&(r?.phase==='reward'||r?.phase==='battle'&&r.assetsReady);
    },trace,{timeout:850000}).catch(async error=>{
     const r=await report();console.error('载入状态',r.phase,r.readiness,r.errors,(await page.locator('body').innerText()).slice(-650));throw error;
    });
    const state=await report();
    if(trace){
     const shaders=await page.evaluate(()=>({...((window as any).__SC2_SHADER_TRACE__()),sceneBatch:(window as any).__SC2_QA_SHADER_BATCH__}));
     console.log('SC2_SHADER_STAGE',JSON.stringify(shaders));
     if(holdCompletion&&state.readiness.phase!=='error')assert.ok(shaders.heldVerified,'held KHR flag must pass a real LINK_STATUS check');
    }
    if(state.readiness.phase==='error'){
     if(attempt===0&&!process.argv.includes('--no-load-retry')&&state.readiness.error?.includes('着色器编译等待超时')){
      console.log('冷启动着色器重试');await page.locator('[data-action=flow-retry]').click({noWaitAfter:true});continue;
     }
     assert.fail(JSON.stringify({readiness:state.readiness,errors:state.errors,shown:(await page.locator('body').innerText()).slice(-600)}));
    }
    const button=page.locator('[data-action=flow-continue]:visible');
    if(await button.count())await button.click();
    return;
   }
  };
  const load=async(buffer:Buffer)=>{
   await page.goto(server.url);
   await page.waitForFunction(()=>(window as any).__SC2_REPORT__?.().phase==='menu',null,{timeout:150000});
   await settings();const picker=page.waitForEvent('filechooser');
   await page.locator('[data-action=menu-load-file]').click();
   const started=performance.now();
   await(await picker).setFiles({name:'protoss.json',mimeType:'application/json',buffer});
   await ready();console.log('导入后',(await report()).phase,'读档秒数',Math.round((performance.now()-started)/1000));
  };
  const fixture=fixtures[1];await load(Buffer.from(fixture.shelf));
  const card=page.locator('[data-card-id="'+fixture.cardOffer+'"]');
  await card.locator('.im-card-action').click();await settings();
  await page.locator('[data-action=save-now]').click();
  await page.waitForFunction(()=>{const s=(window as any).__SC2_REPORT__().save;return s.message.includes('已保存')&&!s.busy;});
  const pending=page.waitForEvent('download');
  await page.locator('[data-action=save-export]').click();const bytes=await fs.readFile((await(await pending).path())!);
  assert.equal(readArchive(bytes.toString()).bundle.run?.state.expedition[branch]?.ranks[fixture.cardId as never],1);console.log('购卡回执已从实际导出文件核对',fixture.cardId);
  let reload=bytes;
  if(process.env.SC2_QA_SHADER_SAVE){
   const file=process.env.SC2_QA_SHADER_SAVE;
   try{await fs.writeFile(file,bytes,{flag:'wx'});}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
   reload=await fs.readFile(file);assert.equal(readArchive(reload.toString()).bundle.run?.state.expedition[branch]?.ranks[fixture.cardId as never],1);
   console.log('复测存档 SHA256',createHash('sha256').update(reload).digest('hex'));
  }
  await load(reload);
  await page.locator('[data-action=skip]:visible').first().click();
  // The reinforcement loader commits the next battle asynchronously after shader preparation.
  // A ready or still visible intermission screen is not a stage-transition receipt.
  await page.waitForFunction(()=>{const r=(window as any).__SC2_REPORT__();return r.phase==='battle'||r.readiness.phase==='error';},null,{timeout:680000}).catch(async error=>{
   const r=await report();console.error('进入下一战时',r.phase,r.stage,r.readiness,await page.locator('body').innerText().then(t=>t.slice(-900)));throw error;
  });
  const battle=await report();assert.equal(battle.phase,'battle');assert.equal(battle.stage,protossProfiles.supplicant.firstBattle);
  if(low||!release.packedWorker)assert.equal(battle.combatDetail,low?'low':'full');
  if(release.packedWorker){
   const controller=await page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL);
   assert.ok(controller);assert.equal(new URL(controller).pathname.split('/').pop(),release.packedWorker);
  }
  const manifest=JSON.parse(await fs.readFile(path.join(root,release.manifest),'utf8'));
  for(const family of PROTOSS_SIX){
   const model=manifest.assets['model.'+family];
   const asset=low&&release.packedWorker?model.variants.low:model;
   const observed=page.waitForResponse(r=>r.url()===new URL(asset.url,server.url).href);
   const digest=await page.evaluate(async(url:string)=>{
    const fetched=await fetch(url);if(!fetched.ok)throw Error(fetched.status+' '+url);
    const data=await fetched.arrayBuffer(),hash=await crypto.subtle.digest('SHA-256',data);
    return {bytes:data.byteLength,sha256:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')};
   },asset.url);
   const response=await observed;
   if(release.packedWorker)assert.ok(response.fromServiceWorker(),family);
   assert.deepEqual(digest,{bytes:asset.bytes,sha256:asset.sha256},family);
  }
  if(process.env.SC2_QA_BATTLE_FRAME)await page.screenshot({path:process.env.SC2_QA_BATTLE_FRAME});
  assert.deepEqual(battle.errors,[]);assert.deepEqual(errors,[]);
  console.log('正式购卡、导出、载入、续战及六种模型校验通过',JSON.stringify({build:release.appBuildId,worker:release.packedWorker??null,detail:battle.combatDetail,stage:battle.stage,pageErrors:errors.length}));
 }finally{await browser.close();await server.close();}
}
