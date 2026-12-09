import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [filename, output, expectation, scenario] = process.argv.slice(2);
assert.ok(filename && output && ['old','fixed'].includes(expectation) && ['bad-slots','blocked-storage','valid-backup'].includes(scenario));
const sentinels=['qa-invalid-current','qa-invalid-backup-one','qa-invalid-backup-two'];
await fs.mkdir(output,{recursive:true});
const profile=await fs.mkdtemp(path.join(output,'recover-'+scenario+'-'));
let ctx, page;
const network=[], errors=[];
const visibleAction=name=>page.locator('[data-action="'+name+'"]:visible').first();
async function open(seed) {
  ctx=await chromium.launchPersistentContext(profile,{channel:'chrome',headless:true,viewport:{width:1280,height:800},deviceScaleFactor:1,
    args:['--no-proxy-server','--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  await ctx.setOffline(true);ctx.setDefaultTimeout(150000);
  page=ctx.pages()[0]??await ctx.newPage();
  page.on('request',r=>{if(/^https?:/.test(r.url())) network.push(r.url());});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(({scenario,seed})=>{
    if(location.protocol!=='file:')return;
    if(scenario==='blocked-storage') {
      Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Blocked in this isolated test','SecurityError');}});
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked in this isolated test','SecurityError');}});
    }else if(seed) {
      window.qaInitialSlots=new Promise((resolve,reject)=>{
        const q=indexedDB.open('sc2-survivors-saves',1);
        q.onupgradeneeded=()=>q.result.createObjectStore('snapshots');
        q.onerror=()=>reject(q.error);
        q.onsuccess=()=>{
          const tx=q.result.transaction('snapshots','readwrite'), store=tx.objectStore('snapshots');
          ['current','backup1','backup2'].forEach((name,i)=>store.put(seed[i],name));
          tx.oncomplete=()=>{q.result.close();resolve(true);};
          tx.onabort=()=>reject(tx.error);
        };
      });
    }
  },{scenario,seed});
  await page.goto(pathToFileURL(path.resolve(filename)).href,{waitUntil:'commit',timeout:180000});
  await page.locator('[data-action=menu-new]:visible, .save-error-modal:visible, .boot-error:visible').first().waitFor();
  if(seed&&scenario!=='blocked-storage') assert.equal(await page.evaluate(()=>window.qaInitialSlots),true);
}
async function slots() { return page.evaluate(()=>new Promise((resolve,reject)=>{
  const q=indexedDB.open('sc2-survivors-saves',1);q.onerror=()=>reject(q.error);
  q.onsuccess=()=>{const tx=q.result.transaction('snapshots','readonly'),s=tx.objectStore('snapshots');
    const values=['current','backup1','backup2'].map(k=>s.get(k));
    tx.oncomplete=()=>{const out=values.map(v=>v.result);q.result.close();resolve(out);};
    tx.onabort=()=>reject(tx.error);};
}));}
async function title() {
  return page.evaluate(()=>{
    const r=window.__SC2_REPORT__();
    return {phase:r.phase,save:r.save,alert:document.querySelector('.save-error-modal')?.innerText??null,
      visible:document.querySelector('.formal-home')?.innerText.slice(0,500)};
  });
}
async function start() {
  await visibleAction('menu-new').click();
  await page.locator('[data-action=menu-race][data-race=terran]:visible').click();
  await visibleAction('menu-race-next').click();
  await page.locator('[data-action=menu-difficulty][data-difficulty=easy]:visible').click();
  await visibleAction('menu-difficulty-next').click();
  await visibleAction('menu-start').click();
  const skip=page.locator('[data-tutorial=skip]:visible').first(),confirm=visibleAction('flow-continue');
  await skip.or(confirm).first().waitFor();
  if(await skip.isVisible())await skip.click();
  await confirm.click();
  return witness();
}
async function witness() {
  await page.waitForFunction(()=>{const r=window.__SC2_REPORT__();return r.phase==='battle'&&r.stats.shots>0&&!r.readiness.kind;},null,{polling:400,timeout:200000});
  return page.evaluate(()=>{const r=window.__SC2_REPORT__();return {stage:r.stage,time:r.time,shots:r.stats.shots,save:r.save,errors:r.errors};});
}
async function resumeAfterLoad() {
  await visibleAction('flow-continue').click();
  await page.waitForFunction(()=>{const r=window.__SC2_REPORT__();return r.phase==='battle'&&!r.readiness.kind;},null,{polling:180,timeout:180000});
  const resume=page.locator('.pause-actions [data-action=pause]:visible').first();
  if(await resume.isVisible())await resume.click();
  return witness();
}
const archiveFile=process.argv[6];
if (scenario==='valid-backup') assert.ok(archiveFile);
try {
  const seed=scenario==='valid-backup'?[sentinels[0],await fs.readFile(archiveFile,'utf8'),sentinels[2]]:sentinels;
  await open(seed);
  const initial=await title();console.log(JSON.stringify({expectation,scenario,initial}));
  if(expectation==='old') {
    assert.notEqual(scenario,'valid-backup');assert.match(initial.alert??'',/存档无法读取/);
    const blocked=await visibleAction('menu-new').click({trial:true,timeout:1800}).then(()=>false,()=>true);
    assert.equal(blocked,true);
    if(scenario==='bad-slots')assert.deepEqual(await slots(),sentinels);
    console.log(JSON.stringify({reproduced:true,menuBlocked:blocked,network,errors}));
  } else {
    assert.equal(initial.alert,null);
    if(scenario==='valid-backup'){
      assert.equal(initial.save.canResume,true);
      await visibleAction('save-continue').click();await visibleAction('flow-continue').click();
      await page.waitForFunction(()=>{const r=window.__SC2_REPORT__();return r.stage===14&&!r.readiness.kind;},null,{timeout:250000});
      console.log(JSON.stringify({validBackupRead:true,stage:14}));
    }else{
      const battle=await start();assert.deepEqual(battle.errors,[]);console.log(JSON.stringify({firstBattle:battle}));
      if(scenario==='bad-slots'){
        assert.deepEqual(await slots(),sentinels);await ctx.close();ctx=undefined;
        await open(null);const restored=await title();assert.equal(restored.alert,null);assert.equal(restored.save.canResume,true);
        await visibleAction('save-continue').click();
        const resumed=await resumeAfterLoad();assert.deepEqual(await slots(),sentinels);
        console.log(JSON.stringify({battle,resumed,threeOldSlotsUnchanged:true}));
      }else {
        assert.equal(battle.save.mode,'temporary');
        assert.equal(battle.save.savedAt,0);
        if(!await visibleAction('settings').isVisible())await visibleAction('pause').click();
        await visibleAction('settings').click();
        await page.locator('[data-action=settings-tab][data-tab=saves]:visible').click();
        const downloading=page.waitForEvent('download');
        await visibleAction('save-export').click();
        const download=await downloading,stream=await download.createReadStream(),chunks=[];
        for await (const chunk of stream) chunks.push(chunk);
        const bytes=Buffer.concat(chunks);
        const {readArchive}=await import('../src/persistence/archive.ts');
        const bundle=readArchive(bytes.toString('utf8')).bundle;
        assert.ok(bundle.run?.state.runId);
        await ctx.close();ctx=undefined;await open(null);
        const restarted=await title();assert.equal(restarted.alert,null);assert.equal(restarted.save.canResume,false);
        await visibleAction('settings').click();await page.locator('[data-action=settings-tab][data-tab=saves]:visible').click();
        const choosing=page.waitForEvent('filechooser');await visibleAction('menu-load-file').click();
        await (await choosing).setFiles({name:'verified-offline-save.json',mimeType:'application/json',buffer:bytes});
        const imported=await resumeAfterLoad();
        assert.equal(imported.stage,bundle.run.state.stage);
        assert.equal(imported.save.mode,'temporary');assert.deepEqual(imported.errors,[]);
        console.log(JSON.stringify({battle,exportedBytes:bytes.length,restoredByFile:imported,runId:bundle.run.state.runId}));
      }
    }
    assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  }
} finally {if(ctx)await ctx.close();}
