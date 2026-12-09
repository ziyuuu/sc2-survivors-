import assert from 'node:assert/strict';
import {expect,type Page} from '@playwright/test';
import type {ExpeditionReward} from '../src/simulation/progression/expedition-drafts';
import type {World} from '../src/simulation/world';

const purple='BIO-P01';

/** Call after importing the five-point waiver fixture into an already bound formal page. */
export async function verifyBioWaiverOnPage(page:Page){
 const summarize=()=>page.evaluate(id=>{
  const w=(window as Window&{qaWorld:World}).qaWorld;
  const b=w.expedition.build;
  const offer=w.rewards.find((r):r is ExpeditionReward=>{
   const effect=(r as ExpeditionReward).expeditionEffect;
   return effect?.kind==='bio'&&effect.cardId===id;
  });
  return {
   points:b?.counts.bio,
   pending:b?.milestones.find(m=>!m.claimed)?.id??null,
   wallet:{...w.wallet},
   purchases:w.expedition.bio?.purchases.length??0,
   draftClaims:[...w.expedition.draftClaims],
   receipts:[...(w.starship.account.run?.receipts??[])],
   offer:offer&&{id:offer.offerId,minerals:offer.minerals,gas:offer.gas,sold:!!offer.sold,receipt:offer.purchaseReceipt??null},
  };
 },purple);
 const root=page.locator('#overlay.imx');
 await expect(root.locator('#reward-cards')).toBeVisible();
 const before=await summarize();
 assert.equal(before.points,5);
 assert.equal(before.pending,null);
 assert.deepEqual(before.wallet,{minerals:0,gas:0});
 assert.ok(before.offer&&before.offer.minerals>0&&before.offer.gas>0&&!before.offer.sold);
 const article=root.locator(`article[data-card-id=${JSON.stringify(before.offer.id)}][data-quality="purple"][data-imx-card]`);
 const price=article.locator('.im-card-price');
 const purchase=article.locator('button.im-card-action[data-action="reward"]');
 await expect(purchase).toHaveText('免单购买');
 await expect(purchase).toBeEnabled();
 await expect(price.locator('.minerals b')).toHaveText('0');
 await expect(price.locator('.gas b')).toHaveText('0');
 await expect(article).not.toHaveClass(/\bim-short\b/);
 const details=article.locator('button.imx-copy');
 await details.click();
 await expect(details).toHaveAttribute('aria-expanded','true');
 await expect(details.locator('span')).not.toBeEmpty();
 await expect(purchase).toHaveText('免单购买');
 await expect(purchase).toBeEnabled();
 await purchase.click();

 const node=root.locator('[data-ui-route="armed-node"]');
 await expect(node.locator('h1')).toHaveText('选择紫色节点奖励');
 await expect(node.locator('footer')).toContainText('6 点解锁 · 免费三选一 · 领取不增加构筑进度');
 const after=await summarize();
 assert.equal(after.points,6);
 assert.equal(after.pending,'bio:6');
 assert.equal(after.purchases,before.purchases+1);
 assert.deepEqual(after.draftClaims,[...before.draftClaims,before.offer.id]);
 assert.deepEqual(after.wallet,before.wallet);
 assert.deepEqual(after.offer?.receipt,{minerals:0,gas:0,freeSource:'R07'});
 await node.locator('article[data-imx-card] button[data-action="armed-node"][data-milestone="bio:6"]:enabled').first().click();
 await expect(root.locator('#reward-cards')).toBeVisible();
 const claimed=await summarize();
 assert.deepEqual(claimed,{...after,pending:null});
 await expect(article.locator('button.im-card-action')).toHaveText('已获得');
 await expect(price.locator('.minerals b')).toHaveText('0');
 await expect(price.locator('.gas b')).toHaveText('0');
 return {card:purple,before,after,claimed};
}
