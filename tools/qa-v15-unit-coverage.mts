import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {BrowserContext, Page} from '@playwright/test';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {UNIT_MATERIAL_APPARITION_ROW} from '../src/render/materials/unit-material-batch';
import {World} from '../src/simulation/world';
import {sampleUnitCoverage} from './qa-v15-unit-coverage-probe.mjs';

const baseline = 'C:/Users/zyuu/.codex/worktrees/v14-main-integration/星际/dist/v15-20261204-control';
const expectedApp = '003dc7a91e682d2ae79dac602d9cb8cf609a4fb59270f7cf774170368c5b48c9';
const expectedRelease = '2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8';
const expectedArchive = 'ba9e3c121e63201c79c76f11936494546bc65deb8a3d6ceb7e0dd2c9d759e055';
const [mode, rootArg = baseline] = process.argv.slice(2);
assert.ok(mode === '--check' || mode === '--run', 'Use --check for offline verification or --run for the isolated Chrome test.');
const root = path.resolve(rootArg);
const release = JSON.parse(await fs.readFile(path.join(root,'web-release.json'),'utf8'));
const html = await fs.readFile(path.join(root,'index.html'),'utf8');
assert.equal(release.appBuildId,expectedApp);
assert.equal(release.release,expectedRelease);
assert.equal(release.runSchema,32);
assert.ok(!release.packedWorker && html.includes(expectedApp) && html.includes(release.manifest));
const modulePath = /<script type="module"[^>]+src="\.\/(assets\/index-[\w-]+\.js)"/.exec(html)?.[1];
assert.ok(modulePath && (await fs.stat(path.join(root,modulePath))).isFile(),'Frozen entry module missing');

function heavyArchive() {
 // Same legal world, RNG inputs and archive identity as the formal heavy fixture.
 const seed = 17, race = 'zerg', difficulty = 'normal', map = chooseCampaignMap(seed);
 const world = new World({seed,race,difficulty,terrain:campaignTerrain(map)});
 world.starship.enabled = true;
 if (world.starship.account.tutorial) world.starship.account.tutorial.status = 'completed';
 const session = new RunSession(world,null,{run:null,savedAt:0,notice:'',memoryOnly:true});
 const ticket = session.prepareNewRun(race,difficulty,world.permanentProfile.activePresetFor(race),null,map);
 const descriptor = Object.getOwnPropertyDescriptor(crypto,'randomUUID');
 Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=> '55335f17-cccd-40a9-934d-e0dec89b3301'});
 try {assert.ok(session.commitNewRun(ticket.id,'qa','qa'),session.message);}
 finally {
  if (descriptor) Object.defineProperty(crypto,'randomUUID',descriptor);
  else Reflect.deleteProperty(crypto,'randomUUID');
 }
 world.missions.enabled = world.encounters.enabled = false;
 world.expedition.ledger = [];
 world.pods = [];
 world.entities.clear();
 world.expedition.zerglingPairs = [];
 for (const group of world.expedition.building!.groups) group.enabled = false;
 world.expedition.familySlots = ['hydralisk','aberration','devourer','viper','brood_lord'];
 for (const [index,type] of world.expedition.familySlots.entries()) {
  world.expedition.tech['unlock.'+type] = 1;
  for (const dz of [-3,-1,1,3])
   world.addFamilyMember(type,world.freePosition(type,{x:world.anchor.x+(index-2)*2,z:world.anchor.z+dz},0,4)??world.anchor,5);
 }
 world.stage = 11;
 world.endStage();
 assert.ok(world.skipReward());
 assert.ok(world.finishIntermission());
 while (world.phase === 'battle' && world.stageElapsed < 39 && (world.expedition.zergEncounters?.counters.mother.entered??0) === 0) world.step();
 assert.equal(world.phase,'battle');
 const raw = Buffer.from(writeArchive({profile:world.permanentProfile.exportJSON(),run:world.captureRun(),
  equipment:world.starship.account},1796280822357));
 assert.equal(createHash('sha256').update(raw).digest('hex'),expectedArchive);
 return raw;
}
const raw = heavyArchive();
const run = readArchive(raw.toString()).bundle.run!;
assert.equal(run.state.stage,12);
assert.equal(run.state.tick,2016);
assert.equal(run.state.entities.size,62);

async function bindRelease(page: Page) {
 const cdp = await page.context().newCDPSession(page);
 try {
  const evaluate = (expression: string) => cdp.send('Runtime.evaluate',{expression});
  const names = await page.evaluate(() => {
   const report = (window as any).__SC2_REPORT__.toString();
   return [report.match(/\.\.\.([\w$]+)\.report\(\)/)?.[1],
    report.match(/,phase:([\w$]+)\.phase,/)?.[1],report.match(/readiness:([\w$]+)\.state/)?.[1]];
  });
  const aliases = ['qaView','qaWorld','qaReady'];
  assert.ok(names.every(Boolean),'Frozen reporter identifiers unavailable');
  const get = (objectId: string) => cdp.send('Runtime.getProperties',{objectId,ownProperties:true});
  const report = (await evaluate('window.__SC2_REPORT__')).result.objectId!;
  const scopeList = (await get(report)).internalProperties?.find(value=>value.name==='[[Scopes]]')?.value?.objectId;
  assert.ok(scopeList,'Frozen reporter closure is unavailable');
  const unresolved = new Map(names.map((name,index)=>[name!,aliases[index]]));
  for (const scope of (await get(scopeList)).result) {
   if (!scope.value?.objectId || scope.value.description === 'Global') continue;
   for (const {name,value} of (await get(scope.value.objectId)).result) {
    const alias = unresolved.get(name);
    if (!alias || !value?.objectId) continue;
    const bound = await cdp.send('Runtime.callFunctionOn',{objectId:value.objectId,
     functionDeclaration:'function (name) { window[name] = this; }',arguments:[{value:alias}]});
    assert.ok(!bound.exceptionDetails,bound.exceptionDetails?.text);
    unresolved.delete(name);
   }
  }
  assert.equal(unresolved.size,0);
 } finally {await cdp.detach();}
}

type Reading = Awaited<ReturnType<typeof sampleUnitCoverage>>;
function summarize(reading: Reading) {
 const quantile = (values: number[], p: number) => values.length
  ? values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*p)-1] : null;
 const cases = Array.from({length:6},(_,id)=>{
  const times = reading.result.filter(row=>row.id===id&&Number.isFinite(row.ms)&&row.ms>0).map(row=>row.ms);
  return {id,valid:times.length,p50:quantile(times,.5),p95:quantile(times,.95)};
 });
 const paired: {noise:number; delta:number}[] = [];
 for (let block=0; block<reading.blocks; block++) {
  const rows = reading.result.filter(row=>row.block===block&&Number.isFinite(row.ms)&&row.ms>0).sort((a,b)=>a.id-b.id);
  if (rows.length !== 6 || rows.some((row,id)=>row.id!==id)) continue;
  const [a,b,...quarters] = rows.map(row=>row.ms);
  paired.push({noise:Math.abs(a-b),delta:(a+b)/2-quarters.reduce((sum,ms)=>sum+ms,0)/4});
 }
 const noise = quantile(paired.map(row=>row.noise),.95), delta = quantile(paired.map(row=>row.delta),.5);
 const pixelMatch = reading.pixels.every(row=>row.mismatchPixels===0);
 const slots = reading.slots.apparition ?? {slots:0,discarded:0,unknown:0};
 const enough = paired.length >= Math.ceil(reading.blocks * .8);
 const signal = !pixelMatch || !enough || noise===null || delta===null ? 'inconclusive'
  : delta > noise && delta > 0 ? 'coverage-sensitive' : 'no-clear-coverage-signal';
 return {tick:reading.tick,cases,completeBlocks:paired.length,baselineRepeatP95Ms:noise,
  validQueries:reading.result.filter(row=>Number.isFinite(row.ms)&&row.ms>0).reduce((sum,row)=>sum+row.segments,0),
  fullMinusMeanQuarterP50Ms:delta,signal,pixelMatch,disjoint:reading.disjoint,dropped:reading.dropped,
  outstanding:reading.outstanding,apparition:slots,draws:reading.counts,retainedPixels:reading.pixels};
}

async function runBrowser() {
 const {chromium} = await import('@playwright/test');
 const {startQaReleaseServer} = await import('./qa-release-server.mjs');
 const out = path.resolve('reports/local','v15-unit-coverage-'+Date.now());
 await fs.mkdir(path.dirname(out),{recursive:true});
 await fs.mkdir(out);
 const server = await startQaReleaseServer(root);
 let context: BrowserContext|undefined;
 const errors: string[] = [], samples: Reading[] = [];
 let gpu: unknown = undefined;
 let failure: string|undefined;
 try {
  context = await chromium.launchPersistentContext(path.join(out,'chrome-profile'),{
   channel:'chrome',viewport:{width:1280,height:800},deviceScaleFactor:1,
   args:['--no-proxy-server','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding'],
  });
  const page = context.pages()[0] ?? await context.newPage();
  page.on('pageerror',error=>errors.push(String(error)));
  await page.addInitScript({content:'globalThis.__name = value => value;'});
  const action = (name:string) => page.locator(`[data-action="${name}"]:visible:enabled`).first();
  await page.goto(server.url,{waitUntil:'domcontentloaded'});
  await action('menu-new').click({trial:true,timeout:260000});
  assert.equal(await page.locator('meta[name=sc2-app-build]').getAttribute('content'),expectedApp);
  await bindRelease(page);
  gpu = await page.evaluate(() => {
   const gl = (window as any).qaView.renderer.getContext();
   const extension = gl.getExtension('WEBGL_debug_renderer_info');
   return {renderer:gl.getParameter(extension?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
    vendor:gl.getParameter(extension?.UNMASKED_VENDOR_WEBGL??gl.VENDOR),userAgent:navigator.userAgent,visibility:document.visibilityState};
  });
  console.log(JSON.stringify({gpu,profile:path.join(out,'chrome-profile')}));
  await action('settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]').click();
  const file = page.waitForEvent('filechooser');
  await action('menu-load-file').click();
  await (await file).setFiles({name:'baseline.json',mimeType:'application/json',buffer:raw});
  await page.waitForFunction(() => ['ready','error'].includes((window as any).qaReady.state.phase),null,{timeout:180000,polling:150});
  const loaded = await page.evaluate(() => (window as any).qaReady.state);
  assert.equal(loaded.phase,'ready',JSON.stringify(loaded));
  await action('flow-continue').click();
  const pausedAt = async (tick:number) => {
   await page.waitForFunction(tick => {
    const {qaWorld:world,qaReady:ready,qaView:view} = window as any;
    return world.phase==='battle'&&world.stage===12&&world.tick===tick&&world.paused&&!ready.state.kind&&
     !view.assetsPending&&!view.backgroundBusy&&!view.entryPreparation;
   },tick,{timeout:45000,polling:120});
  };
  const collect = async (tick:number) => {
   await pausedAt(tick);
   const result = await page.evaluate(sampleUnitCoverage,{tick,apparitionRow:UNIT_MATERIAL_APPARITION_ROW,blocks:30});
   assert.ok(result.render?.quality==='native'&&result.render.width===1280&&result.render.height===800);
   samples.push(result);
   console.log(JSON.stringify(summarize(result)));
  };
  await collect(2016);
  await page.evaluate(stopAt=>{
   const world = (window as any).qaWorld, step = world.step;
   world.step = function(...args:unknown[]){
    const value = step.apply(this,args);
    if (this.tick === stopAt) {
     world.step = step;
     this.paused = true;
     this.changed();
    }
    return value;
   };
  },2338);
  await page.locator('.pause-actions [data-action=pause]:visible').first().click();
  await collect(2338);
  assert.deepEqual(errors,[]);
 } catch (error) {
  failure = String(error);
  throw error;
 } finally {
  try {
   await fs.writeFile(path.join(out,'main-unit-coverage.json'),JSON.stringify({
    root,release,fixture:expectedArchive,gpu,samples,summary:samples.map(summarize),errors,failure,
   },null,2));
  } finally {
   try {await context?.close();}
   finally {await server.close();}
  }
 }
}

if (mode === '--run') await runBrowser();
else console.log(JSON.stringify({root,app:expectedApp,release:expectedRelease,fixture:expectedArchive,tick:run.state.tick,
 stage:run.state.stage,entities:run.state.entities.size,apparitionRow:UNIT_MATERIAL_APPARITION_ROW}));
