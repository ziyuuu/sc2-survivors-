import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from '@playwright/test';
import effects from '../docs/project/protoss-psionic-vfx-20261126.json';
import {PSIONIC_CARDS} from '../src/data/protoss-psionic';

const fields=['motif','trigger','motion','tiers','exit','acceptance','audio'] as const;
const handoff=await readFile(new URL('../docs/project/PROTOSS_PSIONIC_BATTLE_VFX_20261126.md',import.meta.url),'utf8');
assert.deepEqual(effects.cards.map(c=>[c.short,c.name]),PSIONIC_CARDS.map(c=>[c.short,c.name]));
assert.equal(effects.cards.length,45);
assert.equal(new Set(effects.cards.map(c=>c.motif)).size,45);
for(const row of effects.cards){
 for(const key of fields)assert.ok(row[key].trim(),row.short+' '+key);
 assert.ok(handoff.includes('| '+row.short+' '+row.name+' | '+row.trigger+' | **'+row.motif+'**。'+row.motion+' |'),row.short+' 分镜与数据不一致');
}
console.log('45 张牌名、独立特效、逐卡分镜和七项字段一致');
if(process.argv.includes('--check-only'))process.exit(0);

const base=new URL(process.env.PSIONIC_REVIEW_URL??'http://127.0.0.1:15326/preview/protoss-psionic-20261126/');
const frames=process.env.PSIONIC_QA_FRAMES;
if(frames)await mkdir(frames,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const problems:string[]=[];
 page.on('pageerror',err=>problems.push(err.message));
 page.on('response',r=>{if(r.status()>=400)problems.push(r.status()+' '+r.url())});
 const direct=(short:string)=>new URL('cards.html?card=PSI-'+short+'&detail=1',base).href;
 const dialog=page.getByRole('dialog');
 const select=page.getByRole('combobox',{name:'选择卡牌组'});
 await page.goto(direct('P04'));
 await dialog.waitFor();
 assert.match(await dialog.locator('[data-vfx="motif"]').innerText(),/蓝色电弧手臂/);
 await page.keyboard.press('Escape');
 const groups=await select.locator('option').evaluateAll(options=>options.map(o=>(o as HTMLOptionElement).value));
 const seen=new Set<string>();
 for(const group of groups){
  await select.selectOption(group);
  for(const card of await page.locator('#reward-cards .im-card').all()){
   const id=await card.getAttribute('data-card-id');
   const row=effects.cards.find(c=>'PSI-'+c.short===id)!;
   await card.locator('[data-action="review-card"]').first().click();
   await dialog.waitFor();
   assert.equal(await dialog.locator('h2').innerText(),row.name);
   assert.equal(new URL(page.url()).searchParams.get('card'),id);
   assert.equal(await dialog.locator('details').getAttribute('open'),null);
   await dialog.locator('summary').click();
   for(const key of fields)assert.equal(await dialog.locator('[data-vfx="'+key+'"]').innerText(),row[key],id+' '+key);
   const trials=await dialog.locator('[data-trial]').evaluateAll(items=>items.map(a=>(a as HTMLAnchorElement).href));
   assert.deepEqual(trials.map(t=>[new URL(t).searchParams.get('card'),new URL(t).searchParams.get('rank')]),[1,2,3,0].map(n=>[id,String(n)]));
   assert.ok(!seen.has(row.short));
   seen.add(row.short);
   await dialog.getByRole('button',{name:'关闭'}).click();
  }
 }
 assert.equal(seen.size,45);
 for(const size of [{width:1280,height:800},{width:844,height:390},{width:390,height:844}]){
  await page.setViewportSize(size);
  await page.goto(direct('O01'));
  await dialog.waitFor();
  assert.match(await dialog.locator('[data-vfx="motion"]').innerText(),/量子面片/);
  await dialog.locator('summary').focus();
  await page.keyboard.press('Enter');
  await dialog.locator('[data-vfx="acceptance"]').scrollIntoViewIfNeeded();
  assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'详情横向溢出 '+size.width);
  if(frames)await page.screenshot({path:path.join(frames,'gallery-'+size.width+'.png')});
  const trial=dialog.locator('[data-trial="PSI-O01"][data-rank="3"]');
  await trial.scrollIntoViewIfNeeded();
  assert.ok(await trial.evaluate(a=>{const b=a.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&b.left>=0&&b.right<=innerWidth;}));
  await page.keyboard.press('Escape');
  assert.equal(await dialog.count(),0);
 }
 assert.deepEqual(problems,[]);
 console.log('45 个详情、135 个分档和 45 个基础对照链接、三种视口及键盘操作通过');
}finally{
 await browser.close();
}
