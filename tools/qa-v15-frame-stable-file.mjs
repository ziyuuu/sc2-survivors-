import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [input, directory] = process.argv.slice(2);
assert.ok(input && directory, 'Expected a single-file HTML and a fresh QA output directory');
await fs.mkdir(directory, {recursive: true});
const profile = await fs.mkdtemp(path.join(directory, 'file-chrome-'));
const errors = [], network = [], messages = [];
let context, page;
const action = name => page.locator('[data-action="' + name + '"]:visible').first();
async function open() {
  context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome', headless: true, viewport: {width:1280, height:800}, deviceScaleFactor:1,
    args: ['--no-proxy-server','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']
  });
  await context.setOffline(true);
  context.setDefaultTimeout(220000);
  page = context.pages()[0] ?? await context.newPage();
  page.on('request', r => { if (/^https?:/.test(r.url())) network.push(r.url()); });
  page.on('pageerror', e => { errors.push(String(e).slice(0,450)); });
  page.on('console', m => { if (m.type()==='error' && messages.length<8) messages.push(m.text().slice(0,300)); });
  await page.goto(pathToFileURL(path.resolve(input)).href, {waitUntil:'commit',timeout:200000});
  await action('menu-new').waitFor();
}
async function read() {
  return page.evaluate(() => {
    const r=window.__SC2_REPORT__();
    return {phase:r.phase,stage:r.stage,time:r.time,shots:r.stats.shots,models:r.models,drawCalls:r.drawCalls,
      graphics:r.graphics,issues:r.errors,ready:r.readiness?.phase,save:r.save?.status,offline:!navigator.onLine};
  });
}
try {
  const start = performance.now();
  await open();
  console.log(JSON.stringify({titleMs:Math.round(performance.now()-start)}));
  await action('menu-new').click();
  await page.locator('[data-action=menu-race][data-race=terran]:visible').click();
  await action('menu-race-next').click();
  await page.locator('[data-action=menu-difficulty][data-difficulty=easy]:visible').click();
  await action('menu-difficulty-next').click();
  await action('menu-start').click();
  const skip=page.locator('[data-tutorial=skip]:visible').first(), confirm=action('flow-continue');
  await skip.or(confirm).first().waitFor();
  if (await skip.isVisible()) await skip.click();
  await confirm.click();
  await page.waitForFunction(() => { const r=window.__SC2_REPORT__(); return r.phase==='battle' && r.stats.shots>0; },null,{polling:500,timeout:180000});
  const first=await read();
  const intervals=await page.evaluate(()=>new Promise(resolve=>{
    const times=[];
    function frame(t){times.push(t);if(t-times[0]<12000)requestAnimationFrame(frame);else resolve(times.slice(1).map((v,i)=>v-times[i]));}
    requestAnimationFrame(frame);
  }));
  const end=await read();
  assert.ok(end.shots>0 && end.time>first.time && end.drawCalls>0 && end.offline, JSON.stringify(end));
  assert.deepEqual(end.issues,[]);
  const sorted=intervals.slice().sort((a,b)=>a-b);
  const data={first,end,frames:sorted.length,p95:sorted[Math.ceil(.95*sorted.length)-1],p99:sorted[Math.ceil(.99*sorted.length)-1],
    over100:sorted.filter(t=>t>100).length};
  await page.screenshot({path:path.join(directory,'battle.png')});
  await context.close();
  context=undefined;
  await open();
  const saved=await action('save-continue').isVisible() && await action('save-continue').isEnabled();
  assert.ok(saved,'The same offline profile should offer the saved run after restart');
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  console.log(JSON.stringify({...data,saved,errors,network,messages}));
} catch(error) {
  if(page && !page.isClosed()) {
    const state=await page.evaluate(()=>({ui:document.querySelector('#interface')?.innerText.slice(0,1000),
       ready:window.__SC2_REPORT__?.()?.readiness})).catch(()=>null);
    console.error(JSON.stringify({state,errors,network,messages}).slice(0,3300));
  }
  throw error;
} finally {
  if(context) await context.close();
}
