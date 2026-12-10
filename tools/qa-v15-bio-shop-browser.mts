import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium, type Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive';
import {action, bindRelease, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {startQaReleaseServer} from './qa-release-server.mjs';
import {startSourcePackedServer} from './qa-v15-source-interleaved-packed.mjs';
import {verifyBioWaiverOnPage} from './qa-v15-bio-waiver-browser.mts';
import {readBioGrowth,verifyBioGrowthClaim,verifyBioGrowthExport,verifyBioGrowthPanel} from './qa-v22-orange-growth-ui.mts';

// Read the world for witnesses only. Every purchase, claim, refresh and import goes through the UI.
const args=process.argv.slice(2),growthOnly=args.includes('--orange-growth');
const [entryArg, expectedApp, fixtureArg, resourcesArg] = args.filter(arg=>arg!=='--orange-growth');
assert.ok(entryArg && /^[a-f0-9]{64}$/.test(expectedApp) && fixtureArg,
  'qa-v15-bio-shop-browser.mts <web root or offline HTML> <app SHA> <two-point archive, or synthetic 34-point archive with --orange-growth> [matching resource root] [--orange-growth]');
const entry = path.resolve(entryArg), fixture = path.resolve(fixtureArg);
const waiver = process.env.SC2_QA_BIO_WAIVER_INPUT;
const lateOrangeArchive = process.env.SC2_QA_BIO_LEGACY_ORANGE_INPUT;
const initial = readArchive(await fs.readFile(fixture, 'utf8')).bundle.run!;
if(growthOnly){
 assert.equal(initial.state.stage,17);
 assert.equal(initial.state.expedition.build?.counts.bio,34);
 assert.equal(initial.state.expedition.build?.orangeCombatTicks,undefined);
 assert.ok(initial.state.expedition.bio?.purchases.some(r=>r.offerId.startsWith('historic:')),'Expected the synthetic legacyBio34 fixture');
}else assert.equal(initial.state.expedition.build?.counts.bio,2);
const offline = (await fs.stat(entry)).isFile();
const packedOverlay=resourcesArg&&!offline&&!!(await fs.stat(path.join(entry,'sites-pack-index.js')).catch(()=>undefined));
const server = offline ? undefined : packedOverlay ? await startSourcePackedServer(entry,path.resolve(resourcesArg)) : await startQaReleaseServer(entry, 0, resourcesArg);
const work = await fs.mkdtemp(path.join(path.resolve('reports/local'), 'v15-bio-shop-'));
let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
const errors: string[] = [], remote: string[] = [], pids = new Set<number>();

async function state(page: Page) {
  return page.evaluate(() => {
    const w = (window as any).qaWorld, b = w.expedition.build;
    const pending = b?.milestones.find((m: any) => !m.claimed);
    const offers = w.rewards.filter((r: any) => r.expeditionEffect?.kind === 'bio').map((r: any) => ({
      offerId: r.offerId, cardId: r.expeditionEffect.cardId, sold: !!r.sold, rank: r.expeditionEffect.expectedRank,
      legal: w.canChooseReward(r), minerals: r.minerals, gas: r.gas, receipt: r.purchaseReceipt ?? null,
    }));
    return {points: b?.counts.bio, pending: pending?.id ?? null, wallet: {...w.wallet},
      purchases: w.expedition.bio?.purchases.length ?? 0, offers};
  });
}

async function buy(page: Page, id: string, expected: number) {
  const before = await state(page), offer = before.offers.find((r: any) => r.cardId === id && !r.sold);
  assert.ok(offer?.legal, `Expected a legal ${id} on the current shelf`);
  const locator = page.locator(`#reward-cards button.im-card-action[data-id=${JSON.stringify(offer.offerId)}]`);
  const label = await locator.innerText();
  await locator.click();
  await page.waitForFunction(n => (window as any).qaWorld.expedition.build.counts.bio === n, expected);
  const after = await state(page);
  const receipt = after.offers.find((r: any) => r.offerId === offer.offerId)?.receipt;
  assert.ok(receipt);
  assert.equal(after.purchases, before.purchases + 1);
  assert.equal(after.wallet.minerals, before.wallet.minerals - receipt.minerals);
  assert.equal(after.wallet.gas, before.wallet.gas - receipt.gas);
  console.log(JSON.stringify({buy: id, label, points: after.points, receipt, pending: after.pending}));
  return after;
}

async function importAtTitle(page: Page, filename: string, screen='#reward-cards') {
  await action(page,'settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]:visible').click();
  const choosing = page.waitForEvent('filechooser');
  await action(page,'menu-load-file').click();
  await (await choosing).setFiles(filename);
  await action(page,'flow-continue').click({timeout:400000});
  await page.locator(screen).waitFor({timeout:60000});
}

async function orangeClaims(page: Page) {
  return page.evaluate(() => {
    const w=(window as any).qaWorld, b=w.expedition.build;
    return {
      points:b.counts.bio, first:b.orange, wallet:{...w.wallet},
      original:b.milestones.map((m:{at:number;claimed:string|null})=>[m.at,m.claimed]),
      extra:(b.extraOrange??[]).filter((m:{claimed:string|null})=>m.claimed).map((m:{at:number;claimed:string})=>[m.at,m.claimed]),
      purchases:w.expedition.bio.purchases.length, queens:[...w.heroes.keys()].filter(id=>id==='kerrigan').length,
    };
  });
}

async function claimLateOranges(page: Page, archiveFile:string, growth=false) {
  const saved=readArchive(await fs.readFile(archiveFile,'utf8')).bundle.run!.state;
  const build=saved.expedition.build!;
  assert.equal(build.main,'bio');
  assert.equal(build.orange,'BIO-O02');
  assert.ok(build.counts.bio! >= build.orangeAt!+6);
  const original=build.milestones.map(m=>[m.at,m.claimed]);
  const panel=page.locator('[data-ui-route="armed-node"]:visible');
  await importAtTitle(page, archiveFile,'[data-ui-route="armed-node"]:visible');
  const initial=await orangeClaims(page);
  const birth=growth?await readBioGrowth(page):undefined;
  if(birth)verifyBioGrowthClaim(birth,birth,0);
  assert.deepEqual(initial.original,original);
  assert.deepEqual(initial.extra,[]);
  for(const [index,id] of (['BIO-O01','BIO-O03'] as const).entries()){
    const at=build.orangeAt!+3*(index+1);
    const cards=panel.locator('button[data-action="armed-node"]:enabled');
    await cards.first().waitFor();
    const expected=index===0?['BIO-O01','BIO-O03']:['BIO-O03'];
    assert.deepEqual((await cards.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-node')))).sort(),expected);
    const footer=await panel.locator('footer').innerText();
    assert.ok(footer.includes(at+' 点解锁') && footer.includes(index===0?'免费二选一':'免费领取'),footer);
    const choose=panel.locator('button[data-action="armed-node"][data-node="'+id+'"]:enabled');
    if(growth){
      const article=panel.locator('article').filter({has:page.locator('button[data-action="armed-node"][data-node="'+id+'"]')});
      const flip=article.locator('button.imx-copy');
      await flip.click();
      assert.equal(await flip.getAttribute('aria-expanded'),'true');
      const detail=await flip.innerText();
      assert.ok(detail.includes('120秒')&&detail.includes('240秒')&&
        detail.includes(index===0?'1.75／1.82／1.9':'1.5／1.55／1.6'),detail);
    }
    await choose.click();
    await page.waitForFunction(n=>(window as any).qaWorld.expedition.build.extraOrange?.filter((m:any)=>m.claimed).length===n,index+1);
    if(birth)verifyBioGrowthClaim(birth,await readBioGrowth(page),index===0?1:2);
  }
  await panel.waitFor({state:'hidden'});
  const after=await orangeClaims(page);
  assert.deepEqual(after.extra,[[build.orangeAt!+3,'BIO-O01'],[build.orangeAt!+6,'BIO-O03']]);
  assert.deepEqual(after.original,original);
  assert.equal(after.points,initial.points);
  assert.equal(after.first,initial.first);
  assert.deepEqual(after.wallet,initial.wallet);
  assert.equal(after.purchases,initial.purchases);
  assert.equal(after.queens,1);
  const holdings=growth?await readBioGrowth(page):undefined;
  const displayed=holdings?await verifyBioGrowthPanel(page,holdings):undefined;
  if(holdings)await verifyBioGrowthExport(page,holdings);
  const serial=await page.evaluate(()=>(window as any).qaWorld.visualSerial);
  await action(page,'skip').click();
  if(growth){
    const state=await page.waitForFunction(stage=>{
      const g=window as any,ready=g.qaReady.state;
      if(ready.phase==='error')throw Error(ready.label);
      return g.qaWorld.phase==='battle'&&g.qaWorld.stage===stage&&!ready.kind?'battle':
        ready.phase==='ready'&&document.querySelector('[data-action="flow-continue"]:enabled')?'ready':false;
    },saved.stage+1,{timeout:300000});
    const value=await state.jsonValue();await state.dispose();
    if(value==='ready'){
      const confirm=action(page,'flow-continue');
      if(await confirm.isVisible())await confirm.click({timeout:1800}).catch(async error=>{
        if(!await page.evaluate(stage=>(window as any).qaWorld.phase==='battle'&&(window as any).qaWorld.stage===stage,saved.stage+1))throw error;
      });
    }
  }
  const hit=await page.waitForFunction(({stage,serial,growth})=>{
    const w=(window as any).qaWorld, ready=(window as any).qaReady.state;
    if(ready.phase==='error')throw Error(ready.label);
    if(w.phase!=='battle'||w.stage!==stage||ready.kind)return false;
    const event=w.visualEvents.find((e:any)=>e.serial>serial&&e.kind==='hit'&&w.body(e.hitSourceId)?.owner==='terran'&&
      (!growth||w.body(e.entityId)?.owner==='zerg'||e.sourceTeam==='enemy'));
    const ticks=w.expedition.build.orangeCombatTicks;
    if(growth&&!(ticks?.['BIO-O02']>0))return false;
    return event&&{stage:w.stage,tick:w.tick,event:event.serial,...(growth?{hitTick:Math.round(event.time*60),
      source:event.hitSourceId,target:event.entityId,clocks:{...ticks}}:{})};
  },{stage:saved.stage+1,serial,growth},{polling:growth?'raf':100,timeout:180000});
  const battle=await hit.jsonValue();await hit.dispose();
  if(growth){const t=battle.clocks['BIO-O02'];assert.ok(t>0&&t<7200);
    assert.deepEqual(battle.clocks,{'BIO-O01':t,'BIO-O02':t,'BIO-O03':t});assert.ok(battle.hitTick<=battle.tick);}
  return {points:after.points,originalClaims:original.length,extra:after.extra,queens:after.queens,
    ...(holdings?{holdings,displayed,exportVerified:true}:{}),nextBattle:battle};
}

try {
  context = await chromium.launchPersistentContext(work, {channel:'chrome', headless:true,
    viewport:{width:1280,height:800}, args:['--no-proxy-server','--enable-gpu']});
  if (offline) await context.setOffline(true);
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(90000);
  await page.addInitScript('window.__name = value => value');
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {if (offline && /^https?:/.test(r.url())) remote.push(r.url());});
  await page.goto(server?.url ?? pathToFileURL(entry).href, {waitUntil:'commit', timeout:180000});
  await action(page,'menu-new').waitFor({timeout:180000});
  for (const pid of (await systemMemory(page)).pids) pids.add(pid);
  await bindRelease(page);
  const identity = await page.evaluate(() => ({app:document.querySelector<HTMLMetaElement>('meta[name="sc2-app-build"]')?.content,
    report:(window as any).__SC2_REPORT__().appBuildId, worker:navigator.serviceWorker?.controller?.scriptURL,
    singleFile:!!(window as any).__SC2_SINGLE_FILE__}));
  assert.equal(identity.app ?? identity.report, expectedApp);
  assert.equal(identity.singleFile, offline);
  if (!offline) {
    const release = JSON.parse(await fs.readFile(path.join(entry,'web-release.json'),'utf8'));
    if (release.packedWorker) assert.ok(identity.worker?.endsWith('/'+release.packedWorker));
  }
  if(growthOnly){
    console.log(JSON.stringify({orangeGrowth:await claimLateOranges(page,fixture,true)}));
    for (const pid of (await systemMemory(page)).pids) pids.add(pid);
  }else{
    await importAtTitle(page,fixture);
    assert.equal((await state(page)).points,2);
    const first = await buy(page,'BIO-W03',3);
    assert.equal(first.pending,'bio:3');
    const node = page.locator('[data-ui-route="armed-node"]:visible');
    await node.waitFor();
    console.log(JSON.stringify({node:3,footer:await node.locator('footer').innerText()}));
    await node.locator('button[data-action="armed-node"][data-milestone="bio:3"]:enabled').first().click();
    await page.locator('#reward-cards').waitFor();
    const claimed = await state(page);
    assert.deepEqual([claimed.points,claimed.wallet,claimed.purchases,claimed.pending],[3,first.wallet,first.purchases,null]);
    for (const [id,points] of [['BIO-W06',4],['BIO-W07',5]] as const) {
      assert.equal((await buy(page,id,points)).pending,null);
      assert.equal(await node.count(),0);
    }
    console.log(JSON.stringify({firstNode:3,afterClaim:claimed.points,afterTwoPurchases:(await state(page)).points}));
    if (waiver) {
      await page.reload({waitUntil:'commit',timeout:180000});
      await action(page,'menu-new').waitFor({timeout:180000});
      for (const pid of (await systemMemory(page)).pids) pids.add(pid);
      await bindRelease(page);
      await importAtTitle(page,path.resolve(waiver));
      const result = await verifyBioWaiverOnPage(page);
      console.log(JSON.stringify({waivedCard:result.card,paid:result.after.offer?.receipt,
        points:[result.before.points,result.after.points,result.claimed.points],wallet:result.claimed.wallet}));
    }
    if (lateOrangeArchive) {
      await page.reload({waitUntil:'commit',timeout:180000});
      await action(page,'menu-new').waitFor({timeout:180000});
      for (const pid of (await systemMemory(page)).pids) pids.add(pid);
      await bindRelease(page);
      console.log(JSON.stringify({lateOrange:await claimLateOranges(page,path.resolve(lateOrangeArchive))}));
    }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log(JSON.stringify({identity,errors,externalRequests:remote.length}));
} finally {
  try {await context?.close(); if(pids.size) await waitForExit([...pids]);}
  finally {await server?.close();}
  const closed = await fs.realpath(work);
  assert.equal(path.dirname(closed).toLowerCase(),(await fs.realpath('reports/local')).toLowerCase());
  assert.ok(path.basename(closed).startsWith('v15-bio-shop-'));
  await fs.rm(closed,{recursive:true});
  if(growthOnly)console.log(JSON.stringify({closedChromePids:[...pids],closedServer:server?.url,profileRemoved:true}));
}
