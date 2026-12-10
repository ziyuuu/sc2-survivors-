// Exercise the public URL with an isolated QA profile, including a same-origin in-place upgrade.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from '@playwright/test';
import {readArchive} from '../src/persistence/archive.ts';
import {decodeGraph} from '../src/persistence/graph-codec.ts';

const [mode, destination, expectedApp, scratchDir] = process.argv.slice(2);
const localFault = mode === 'local-retry';
assert(['seed','record-seed','resume','fresh','local-retry'].includes(mode) &&
  (localFault ? path.isAbsolute(destination) : /^https:\/\//.test(destination)) && /^[a-f0-9]{64}$/.test(expectedApp) && scratchDir,
  'Usage: node --import tsx tools/verify-sites-game-update.mjs <seed|record-seed|resume|fresh|local-retry> <public origin or local packed root> <full app ID> <QA directory>');
const root = path.resolve(scratchDir);
const identityOption = process.argv.indexOf('--identity');
const identityName = identityOption < 0 ? 'isolated-upgrade.json' : process.argv[identityOption+1];
assert(typeof identityName==='string' && /^[a-z0-9-]+\.json$/.test(identityName));
const identity = path.join(root, identityName);
const profile = path.join(root, mode === 'fresh' || localFault ? 'fresh-chrome' : 'upgrade-chrome');
let origin = destination;
await fs.mkdir(root, {recursive:true});
let previous;
if (mode === 'resume') {
  previous = JSON.parse(await fs.readFile(identity,'utf8'));
  assert.equal(previous.origin, origin);
} else if (mode === 'record-seed' || (mode === 'seed' && process.argv.includes('--retry-seed'))) {
  assert((await fs.stat(profile)).isDirectory(), 'Expected the existing pre-update QA profile');
  if(mode==='seed') await assert.rejects(fs.access(identity),{code:'ENOENT'});
} else {
  await fs.mkdir(profile); // Refuse an existing profile for a newly generated test account.
}
const localHost = localFault ? await (await import('./qa-release-server.mjs')).startQaReleaseServer(destination) : null;
if (localHost) origin = localHost.url;
const context = await chromium.launchPersistentContext(profile, {
  executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true,
  args:['--no-proxy-server','--disable-background-timer-throttling','--disable-renderer-backgrounding'],
  viewport:{width:1280,height:800},deviceScaleFactor:1,
});
const page = context.pages()[0] ?? await context.newPage();
const transport = process.argv.includes('--transport')
  ? await (await import('./qa-v19-sites-transport.mjs')).observePackedTransport(context,origin) : null;
const errors = [], failed = [];
const unresolvedResources = new Set();
const recoveredResources = [];
const interrupted = [];
const packFailures = [];
let blockedMenuPack, faultCount=0, allowMenuPack=false;
if (localFault) {
  await context.route('**/assets/bundle-menu-*.bin', async route=>{
    const url=new URL(route.request().url());
    if (url.origin!==origin || allowMenuPack) return route.continue();
    blockedMenuPack??=url.pathname;
    if (url.pathname!==blockedMenuPack) return route.continue();
    faultCount++;
    return route.abort('connectionreset');
  });
}
context.on('response', response=>{
  const url=new URL(response.url());
  if(url.origin===origin && url.pathname.includes('/assets/bundle-') && response.status()>=400)
    packFailures.push({path:url.pathname,status:response.status()});
});
context.on('requestfailed', request=>{
  const url=new URL(request.url());
  if(url.origin===origin && url.pathname.includes('/assets/bundle-'))
    packFailures.push({path:url.pathname,reason:request.failure()?.errorText});
});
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
async function waitForOpening(home,retry) {
  const hardEnd=Date.now()+20*60000;
  let lastChange=Date.now(), lastKey;
  while(Date.now()<hardEnd && Date.now()-lastChange<150000) {
    if(await home.isVisible())return 'home';
    if(await retry.isVisible())return 'retry';
    const key=await page.evaluate(()=>[
      document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow'),
      document.body?.innerText?.replace(/\s+/g,' ').trim().slice(0,180),
    ].join('|')).catch(()=>null);
    if(key && key!==lastKey){lastKey=key;lastChange=Date.now();}
    await page.waitForTimeout(750);
  }
  throw Error('Public menu made no visible progress or exceeded its total verification window: '+lastKey);
}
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
async function verifyPublicGame() {
  await context.addInitScript({content:'globalThis.__name ??= (value) => value;'});
  if (mode === 'seed' || mode === 'fresh' || localFault) await context.addInitScript(testOrigin => {
    if(window!==window.top || location.origin!==testOrigin)return;
    localStorage.setItem('sc2.graphics.v1',JSON.stringify({version:1,preset:'low',tier:'low',texture:'low'}));
  },origin);
  const release = await publicRelease();
  assert.equal(release.appBuildId,expectedApp);
  console.log('Public release',release.appBuildId.slice(0,12),release.runSchema,mode);
  async function recordPlayedCheckpoint(raw) {
    assert.equal(typeof raw,'string','Expected an existing played checkpoint');
    const {bundle}=readArchive(raw);
    const run=bundle.run,state=run?.state;
    assert(run && state?.runId && ['reward','battle'].includes(state.phase) && state.stage>=1 && state.tick>0 && state.stats.shots>0);
    assert.equal(run.schema,release.runSchema);
    const worker=await page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL);
    assert.equal(new URL(worker).pathname,'/'+release.packedWorker);
    const result={origin,expectedApp,storedSchema:run.schema,worker,runId:state.runId,seed:run.seed,race:run.config.race,
      difficulty:run.config.difficulty,checkpoint:{stage:state.stage,phase:state.phase,tick:state.tick,shots:state.stats.shots,
        sha256:createHash('sha256').update(raw).digest('hex')}};
    await fs.writeFile(identity,JSON.stringify(result),{flag:'wx'});
    console.log(JSON.stringify(result));
  }
  if (mode === 'record-seed') {
    await recordPlayedCheckpoint(await currentCheckpoint());
    return;
  }
  const doc = await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:150000});
  assert.equal(doc.status(),200);
  const home = action('menu-new');
  const startupRetry = page.locator('#interface .pack-loading button:visible').filter({hasText:'重试'});
  const retriedStartup = await waitForOpening(home,startupRetry)==='retry';
  if (retriedStartup) {
    console.log('The public launcher offered a retry before the title');
    if (localFault) {
      assert(faultCount>=3,'Expected the local menu download to exhaust its shared retries');
      allowMenuPack=true;
    }
    await startupRetry.click();
    await startupRetry.waitFor({state:'hidden',timeout:20000});
    assert.equal(await waitForOpening(home,startupRetry),'home','Startup failed again after the player retry');
  }
  if (localFault) assert(retriedStartup,'Expected the actual startup retry button after the injected disconnects');
  await home.click({trial:true,timeout:15000});
  assert.equal(await page.locator('meta[name="sc2-app-build"]').getAttribute('content'),expectedApp);
  const worker = await page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL);
  assert.equal(new URL(worker).pathname,'/'+(release.packedWorker??'sites-sw.js'));
  let schemaBeforeResume;
  if (mode === 'resume') {
    const raw=await currentCheckpoint();
    const before=decodeGraph(JSON.parse(raw).data).run;
    assert.equal(before.state.runId,previous.runId);
    if (previous.checkpoint) {
      assert.equal(createHash('sha256').update(raw).digest('hex'),previous.checkpoint.sha256);
      assert.equal(before.state.tick,previous.checkpoint.tick);
      assert.equal(before.state.phase,previous.checkpoint.phase);
    }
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
    if (previous?.checkpoint?.phase==='reward' && state.phase==='reward' && state.ready==='idle' && await action('skip').isVisible()) {
      await action('skip').click();
      continue;
    }
    if (state.ready==='ready' && await confirm.isVisible()) {
      try {
        await confirm.click({timeout:2000});
      } catch (error) {
        if (error.name!=='TimeoutError') throw error;
        // The game can accept the ready screen automatically between the visibility check and the click.
        const entered=await page.evaluate(saved=>{
          const report=globalThis.__SC2_REPORT__?.();
          return report?.readiness?.phase==='idle' && (report.phase==='battle' ||
            (saved?.phase==='reward' && report.phase==='reward' && report.stage===saved.stage));
        },previous?.checkpoint??null);
        if (!entered) throw error;
      }
      continue;
    }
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
  const priorShots=previous?.checkpoint?.shots??0;
  await page.waitForFunction(prior=>{const r=globalThis.__SC2_REPORT__?.();return r?.phase==='battle' && r.time>=3 && r.stats.shots>prior;},priorShots,{timeout:180000});
  const battle=await page.evaluate(()=>{const r=globalThis.__SC2_REPORT__();return {stage:r.stage,time:r.time,shots:r.stats.shots,models:r.models,
    draws:r.drawCalls,tier:r.graphics?.preset,errors:r.errors};});
  assert(battle.shots>priorShots);
  const oldCheckpoint=previous?.checkpoint;
  assert.equal(battle.stage,oldCheckpoint ? oldCheckpoint.stage + Number(oldCheckpoint.phase==='reward') : 1);
  assert.deepEqual(errors,[]);
  assert.deepEqual([...unresolvedResources],[],'Failed public resource without a later successful response');
  if(mode==='seed' && process.argv.includes('--wave-checkpoint')) {
    await page.waitForFunction(()=>globalThis.__SC2_REPORT__?.().phase==='reward',null,{timeout:240000});
    // The reward screen can appear before its IndexedDB transaction completes.
    const deadline=Date.now()+30000;
    while(Date.now()<deadline) {
      const raw=await currentCheckpoint();
      if(raw && readArchive(raw).bundle.run?.state.phase==='reward') {
        await recordPlayedCheckpoint(raw);
        return;
      }
      await page.waitForTimeout(250);
    }
    throw Error('First wave completed without a durable reward checkpoint');
  }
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
    runId:run.state.runId,seed:run.seed,race:run.config.race,difficulty:run.config.difficulty,battle,preparationRetries,errors,failed,recoveredResources,packFailures};
  if (localFault) result.localFault={blockedMenuPack,faultCount,allowMenuPack};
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
}
try {
  await verifyPublicGame();
} catch (error) {
  const screen = await page.evaluate(()=>({
    path:location.pathname, title:document.title, text:document.body?.innerText?.slice(0,380),
    worker:navigator.serviceWorker.controller?.scriptURL,
  })).catch(()=>null);
  console.error('Public UI at failure',JSON.stringify({screen,errors,failed,interrupted,packFailures}));
  throw error;
} finally {
  clearInterval(progress);
  if (transport) {
    const trace = await transport();
    await fs.writeFile(path.join(root,'pack-transfer-diagnostic.json'),JSON.stringify(trace));
    console.log('Public pack transfer',JSON.stringify({workers:trace.workers, transfers:trace.transfers, completed:trace.completed,
      failed:trace.wireFailures.filter(row=>row.error), program:trace.program, startupWarnings:trace.startupWarnings,
      notices:trace.notices.filter(n=>n.kind==='boundary'),issues:trace.issues}));
  }
  await context.close();
  if (localHost) await localHost.close();
}
