// Exercise the public URL with an isolated QA profile, including a same-origin in-place upgrade.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from '@playwright/test';
import {readArchive} from '../src/persistence/archive.ts';
import {decodeGraph} from '../src/persistence/graph-codec.ts';

const [mode, origin, expectedApp, scratchDir] = process.argv.slice(2);
assert(['seed','resume','fresh'].includes(mode) && /^https:\/\//.test(origin) && /^[a-f0-9]{64}$/.test(expectedApp) && scratchDir,
  'Usage: node --import tsx tools/verify-sites-game-update.mjs <seed|resume|fresh> <origin> <full app ID> <QA directory>');
const root = path.resolve(scratchDir);
const identity = path.join(root,'isolated-upgrade.json');
const profile = path.join(root, mode === 'fresh' ? 'fresh-chrome' : 'upgrade-chrome');
await fs.mkdir(root, {recursive:true});
let previous;
if (mode === 'resume') {
  previous = JSON.parse(await fs.readFile(identity,'utf8'));
  assert.equal(previous.origin, origin);
} else {
  await fs.mkdir(profile); // Refuse an existing profile for a newly generated test account.
}
const context = await chromium.launchPersistentContext(profile, {
  executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true,
  args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding'],
  viewport:{width:1280,height:800},deviceScaleFactor:1,
});
const page = context.pages()[0] ?? await context.newPage();
const errors = [], failed = [];
const unresolvedResources = new Set();
const recoveredResources = [];
const interrupted = [];
page.on('pageerror', e=>errors.push(e.message));
page.on('requestfailed', request=>{
  const url = new URL(request.url());
  if (url.origin === origin && interrupted.length < 12)
    interrupted.push({path:url.pathname, reason:request.failure()?.errorText});
});
page.on('response', r=>{
  const u = new URL(r.url());
  if (u.origin !== origin || u.pathname.startsWith('/api/') || u.pathname === '/favicon.ico') return;
  if (r.status() >= 400) {
    failed.push([r.status(), u.pathname]);
    unresolvedResources.add(u.pathname);
  } else if (r.ok() && unresolvedResources.delete(u.pathname)) {
    recoveredResources.push(u.pathname);
  }
});
page.setDefaultTimeout(180000);
const action = a => page.locator('[data-action="'+a+'"]:visible').first();
async function publicRelease() {
  const url = new URL('/web-release.json', origin).href;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await page.goto(url, {waitUntil:'domcontentloaded', timeout:45000});
      assert.equal(response?.status(), 200);
      return await response.json();
    } catch (error) {
      const transient = /net::ERR_(CONNECTION_(RESET|CLOSED)|TIMED_OUT|HTTP2_PROTOCOL_ERROR)/.test(String(error));
      if (!transient || attempt >= 3) throw error;
      console.warn('Public release connection interrupted', attempt);
      await page.waitForTimeout(attempt * 1000);
    }
  }
}
function currentCheckpoint() {
  // Read only the QA profile's single current checkpoint.
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('sc2-survivors-saves',1);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('snapshots','readonly'),get=tx.objectStore('snapshots').get('current');
      tx.oncomplete=()=>{db.close();resolve(get.result);};tx.onabort=()=>{db.close();reject(tx.error);};
    };
  }));
}
const progress = setInterval(() => {
  page.evaluate(() => {
    const r=globalThis.__SC2_REPORT__?.();
    return {phase:r?.phase, ready:r?.readiness?.phase, label:r?.readiness?.label, time:r?.time, shots:r?.stats?.shots,
      progress:document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow'),
      opening:r ? undefined : document.body?.innerText?.trim().slice(0,180),
      actions:[...document.querySelectorAll('button[data-action]')].filter(b=>b.offsetWidth&&b.offsetHeight).slice(0,8).map(b=>b.dataset.action)};
  }).then(value=>console.log('Public page',JSON.stringify(value))).catch(()=>{});
},30000);
try {
  await context.addInitScript({content:'globalThis.__name ??= (value) => value;'});
  if (mode !== 'resume') await context.addInitScript(() => {
    localStorage.setItem('sc2.graphics.v1',JSON.stringify({version:1,preset:'low',tier:'low',texture:'low'}));
  });
  const release = await publicRelease();
  assert.equal(release.appBuildId,expectedApp);
  console.log('Public release',release.appBuildId.slice(0,12),release.runSchema,mode);
  const doc = await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:150000});
  assert.equal(doc.status(),200);
  const home = action('menu-new');
  const startupRetry = page.locator('#interface .pack-loading button:visible').filter({hasText:'重试'});
  await home.or(startupRetry).first().waitFor({timeout:360000});
  const retriedStartup = await startupRetry.isVisible();
  if (retriedStartup) {
    console.log('The public launcher offered a retry before the title');
    await startupRetry.click();
  }
  await home.click({trial:true,timeout:360000});
  assert.equal(await page.locator('meta[name="sc2-app-build"]').getAttribute('content'),expectedApp);
  const worker = await page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL);
  assert.equal(new URL(worker).pathname,'/'+(release.packedWorker??'sites-sw.js'));
  let schemaBeforeResume;
  if (mode === 'resume') {
    const before=decodeGraph(JSON.parse(await currentCheckpoint()).data).run;
    assert.equal(before.state.runId,previous.runId);
    schemaBeforeResume=before.schema;
    await action('save-continue').click();
  } else {
    for (const a of ['menu-new','menu-race-next','menu-difficulty-next','menu-start']) await action(a).click();
  }
  const skip = page.locator('[data-tutorial=skip]:visible').first();
  const confirm = action('flow-continue');
  const preparationRetries = [];
  let deadline = Date.now()+720000;
  let skipped=false;
  while (Date.now()<deadline) {
    const state=await page.evaluate(()=>{const r=globalThis.__SC2_REPORT__?.();return {phase:r?.phase,ready:r?.readiness?.phase,error:r?.readiness?.error};});
    if (state.ready === 'error') {
      assert.equal(preparationRetries.length,0,'Loading failed a second time: '+state.error);
      preparationRetries.push(state.error);
      console.log('Public preparation offered a retry',state.error);
      await action('flow-retry').click();
      await page.waitForFunction(()=>globalThis.__SC2_REPORT__?.().readiness?.phase !== 'error',null,{timeout:10000});
      deadline = Date.now()+720000;
      continue;
    }
    if (!skipped && await skip.isVisible()) {await skip.click();skipped=true;continue;}
    if (await confirm.isVisible() && state.ready==='ready') {await confirm.click();continue;}
    if (state.phase==='battle' && !['loading','gpu','ready'].includes(state.ready)) break;
    await page.waitForTimeout(200);
  }
  assert(Date.now()<deadline,'Timed out waiting for the public deployment screen');
  await page.waitForFunction(()=>{
    const r=globalThis.__SC2_REPORT__?.();
    return (r?.phase==='battle' && r.time>=3 && r.stats.shots>0) ||
      document.querySelector('.pause-actions [data-action="pause"]')?.getClientRects().length;
  },null,{timeout:180000});
  const resume = page.locator('.pause-actions [data-action="pause"]:visible').first();
  if(await resume.isVisible()) await resume.click();
  await page.waitForFunction(()=>{const r=globalThis.__SC2_REPORT__?.();return r?.phase==='battle' && r.time>=3 && r.stats.shots>0;},null,{timeout:180000});
  const battle=await page.evaluate(()=>{const r=globalThis.__SC2_REPORT__();return {stage:r.stage,time:r.time,shots:r.stats.shots,models:r.models,
    draws:r.drawCalls,tier:r.graphics?.preset,errors:r.errors};});
  assert(battle.shots>0 && battle.stage===1);
  assert.deepEqual(errors,[]);
  assert.deepEqual([...unresolvedResources],[],'Failed public resource without a later successful response');
  if (!(await action('restart').isVisible())) await action('pause').click();
  await action('restart').click();
  await action('menu-new').waitFor();
  await page.waitForFunction(()=>{const s=globalThis.__SC2_REPORT__?.().save;return s?.canResume&&!s.busy;},null,{timeout:20000});
  const raw=await currentCheckpoint();
  assert.equal(typeof raw,'string','Expected a durable checkpoint');
  const storedSchema=decodeGraph(JSON.parse(raw).data).run.schema;
  assert.equal(storedSchema,release.runSchema);
  const {bundle}=readArchive(raw);
  const run=bundle.run;
  assert(run?.state.runId && run.schema===32);
  const result={origin,expectedApp,sourceSchema:release.runSchema,validatedSchema:run.schema,storedSchema,schemaBeforeResume,worker,retriedStartup,
    runId:run.state.runId,seed:run.seed,race:run.config.race,difficulty:run.config.difficulty,battle,preparationRetries,errors,failed,recoveredResources};
  if (previous) for (const key of ['runId','seed','race','difficulty']) assert.equal(result[key],previous[key],key);
  if(mode!=='seed') {
    const proof=await page.evaluate(async manifestName=>{
      const manifest=await (await fetch(new URL(manifestName,location.href))).json();
      const id='model.marine',base=manifest.assets[id],asset=base.variants?.low??base,url=new URL(asset.url,location.href);
      url.searchParams.set('sc2-index',globalThis.__SC2_PACK_INDEX_FILE__);
      const response=await fetch(url,{signal:AbortSignal.timeout(60000)});
      const data=await response.arrayBuffer();
      const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(b=>b.toString(16).padStart(2,'0')).join('');
      return {id,status:response.status,kind:new TextDecoder().decode(data.slice(0,4)),bytes:data.byteLength,
        expectedBytes:asset.bytes,sha,expectedSha:asset.sha256};
    },release.manifest);
    assert.equal(proof.status,200);assert.equal(proof.kind,'glTF');assert.equal(proof.bytes,proof.expectedBytes);assert.equal(proof.sha,proof.expectedSha);
    result.model=proof;
  }
  if(mode==='seed') await fs.writeFile(identity,JSON.stringify(result),{flag:'wx'});
  console.log(JSON.stringify(result));
} catch (error) {
  const screen = await page.evaluate(()=>({
    path:location.pathname, title:document.title, text:document.body?.innerText?.slice(0,380),
    worker:navigator.serviceWorker.controller?.scriptURL,
  })).catch(()=>null);
  console.error('Public UI at failure',JSON.stringify({screen,errors,failed,interrupted}));
  throw error;
} finally {
  clearInterval(progress);
  await context.close();
}
