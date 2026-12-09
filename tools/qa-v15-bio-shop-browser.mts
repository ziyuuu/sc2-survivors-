import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium, type Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive';
import {action, bindRelease, systemMemory, waitForExit} from './qa-v15-residency-final.mts';
import {startQaReleaseServer} from './qa-release-server.mjs';
import {verifyBioWaiverOnPage} from './qa-v15-bio-waiver-browser.mts';

// Read the world for witnesses only. Every purchase, claim, refresh and import goes through the UI.
const [entryArg, expectedApp, fixtureArg, resourcesArg] = process.argv.slice(2);
assert.ok(entryArg && /^[a-f0-9]{64}$/.test(expectedApp) && fixtureArg,
  'qa-v15-bio-shop-browser.mts <web root or offline HTML> <app SHA> <two-point archive> [original resource root]');
const entry = path.resolve(entryArg), fixture = path.resolve(fixtureArg);
const waiver = process.env.SC2_QA_BIO_WAIVER_INPUT;
const initial = readArchive(await fs.readFile(fixture, 'utf8')).bundle.run!;
assert.equal(initial.state.expedition.build?.counts.bio, 2);
const offline = (await fs.stat(entry)).isFile();
const work = await fs.mkdtemp(path.join(path.resolve('reports/local'), 'v15-bio-shop-'));
const server = offline ? undefined : await startQaReleaseServer(entry, 0, resourcesArg);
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

async function importAtTitle(page: Page, filename: string) {
  await action(page,'settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]:visible').click();
  const choosing = page.waitForEvent('filechooser');
  await action(page,'menu-load-file').click();
  await (await choosing).setFiles(filename);
  await action(page,'flow-continue').click({timeout:400000});
  await page.locator('#reward-cards').waitFor({timeout:60000});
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
  assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
  console.log(JSON.stringify({identity,errors,externalRequests:remote.length}));
} finally {
  try {await context?.close(); if(pids.size) await waitForExit([...pids]);}
  finally {await server?.close();}
  const closed = await fs.realpath(work);
  assert.equal(path.dirname(closed).toLowerCase(),(await fs.realpath('reports/local')).toLowerCase());
  assert.ok(path.basename(closed).startsWith('v15-bio-shop-'));
  await fs.rm(closed,{recursive:true});
}
