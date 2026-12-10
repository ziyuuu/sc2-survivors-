import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {expect,type Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive';
import type {World} from '../src/simulation/world';

const names=['异虫女王','异虫之王','丛林法则'];
const effects=['刀锋意志攻击加成（随从取半） 75%','英雄的生化生命增量倍率 1.75倍','席位成员的军衔生命增量倍率 1.5倍'];
const ids=['BIO-O02','BIO-O01','BIO-O03'] as const;

/** Read only, on the already bound official application. The fixture starts with Raynor and Kerrigan. */
export function readBioGrowth(page:Page){
 return page.evaluate(()=>{
  const w=(window as Window&{qaWorld:World}).qaWorld,b=w.expedition.build!,s=w.expedition.bio!;
  const ally=[...w.entities.values()].filter(u=>u.owner==='terran'&&u.hp>0),raynor=w.heroEntity('raynor');
  return {
   tick:w.tick,points:b.counts.bio,clocks:{...b.orangeCombatTicks},
   ranks:[s.ranks['BIO-O02']??0,s.ranks['BIO-O01']??0,s.ranks['BIO-O03']??0],
   queen:{id:w.heroes.get('kerrigan')?.entityId,rank:w.heroes.get('kerrigan')?.rank,
    actual:ally.filter(u=>u.heroId==='kerrigan').map(u=>u.id)},
   raynor:raynor&&{id:raynor.id,hpFactor:raynor.bio?.hpFactor??1},
   jungle:!!s.jungleSettled,seated:ally.filter(u=>u.bio?.seated).map(u=>({id:u.id,family:u.unitType,rank:u.rank})),
  };
 });
}

type Growth=Awaited<ReturnType<typeof readBioGrowth>>;

/** Called after each trusted click and after the historical import, while the reward screen freezes battle time. */
export function verifyBioGrowthClaim(before:Growth,after:Growth,index:0|1|2){
 const expected=Object.fromEntries(ids.slice(0,index+1).map(id=>[id,0]));
 assert.deepEqual(after.clocks,expected);
 assert.deepEqual(after.ranks,ids.map((_,i)=>Number(i<=index)));
 assert.equal(after.tick,before.tick);
 assert.equal(after.points,34);
 assert.deepEqual(after.queen,before.queen);
 assert.equal(after.queen.rank,5);
 assert.deepEqual(after.queen.actual,[after.queen.id]);
 assert.ok(before.raynor&&after.raynor);
 assert.equal(after.raynor.id,before.raynor.id);
 if(index>0)assert.ok(after.raynor.hpFactor>before.raynor.hpFactor,'The existing Terran hero gained the owned bio health increment');
 assert.equal(after.jungle,index===2);
 if(index<2)assert.equal(after.seated.length,0);
 else{
  assert.ok(after.seated.length>0);
  assert.equal(new Set(after.seated.map(u=>u.family)).size,after.seated.length);
  assert.ok(after.seated.every(u=>u.rank>=25));
 }
}

/** Uses the live HUD control shared by the intermission and battle menus. */
export async function verifyBioGrowthPanel(page:Page,checkpoint:Growth){
 const root=page.locator('#overlay');
 await root.locator('[data-action="battle-progress"]:visible').click();
 const panel=root.locator('.feedback-progress-modal:visible');
 await panel.locator('[data-action="battle-progress-tab"][data-tab="sources"]').click();
 const section=panel.locator('section').filter({has:page.getByRole('heading',{name:'已领取橙卡',exact:true})});
 const rows=section.locator('.feedback-totals>span');
 await expect(rows).toHaveCount(3);
 const texts=await rows.allInnerTexts();
 for(const [index,value] of texts.entries()){
  assert.ok(value.includes(names[index])&&value.includes('当前Ⅰ档')&&value.includes(effects[index])&&value.includes('0／120 秒')&&value.includes('下一档为Ⅱ档'),value);
 }
 if(process.env.SC2_QA_ORANGE_PANEL_PNG){
  await fs.writeFile(process.env.SC2_QA_ORANGE_PANEL_PNG,await panel.screenshot(),{flag:'wx'});
 }
 await panel.locator('[data-action="battle-panel-close"]:visible').last().click();
 await expect(panel).toHaveCount(0);
 assert.deepEqual(await readBioGrowth(page),checkpoint);
 return texts;
}

/** Inspect the real Settings export without installing or writing a new save. */
export async function verifyBioGrowthExport(page:Page,snapshot:Growth){
 const root=page.locator('#overlay');
 await root.locator('[data-action="settings"]:visible').first().click();
 const settings=root.locator('.settings-modal:visible');
 await settings.locator('[data-action="settings-tab"][data-tab="saves"]').click();
 const downloading=page.waitForEvent('download');
 await settings.locator('[data-action="save-export"]').click();
 const download=await downloading;
 try{
  const file=await download.path();assert.ok(file);
  const saved=readArchive(await fs.readFile(file,'utf8')).bundle.run!.state;
  const b=saved.expedition.build!,bio=saved.expedition.bio!;
  assert.equal(saved.stage,17);assert.equal(saved.tick,snapshot.tick);
  assert.deepEqual({...b.orangeCombatTicks},snapshot.clocks);
  assert.deepEqual([b.orange,...(b.extraOrange??[]).map(m=>m.claimed)],ids);
  assert.deepEqual(ids.map(id=>bio.ranks[id]),[1,1,1]);
  assert.equal(saved.heroes.get('kerrigan')?.entityId,snapshot.queen.id);
  assert.equal(bio.jungleSettled,true);
  assert.deepEqual([...saved.entities.values()].filter(u=>u.owner==='terran'&&u.hp>0&&u.bio?.seated).map(u=>({id:u.id,family:u.unitType,rank:u.rank})),snapshot.seated);
 }finally{await download.delete();}
 await settings.locator('[data-action="settings-back"]:visible').last().click();
 assert.deepEqual(await readBioGrowth(page),snapshot);
}
