import assert from 'node:assert/strict';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {chromium, type Page} from '@playwright/test';
import {branches,type Branch} from '../src/ui/intermission-skin/branch-mark';

const project=fileURLToPath(new URL('../',import.meta.url));
const publicRoot=path.resolve(project,'public');
const sheet=await readFile(path.join(project,'docs/project/faction-branch-marks-20261126.svg'));
const out=process.env.SC2_BRANCH_MARK_REVIEW_DIR;
if(out)await mkdir(out,{recursive:true});
const archive=await build({absWorkingDir:project,entryPoints:['tools/fixtures/faction-branch-mark-shelf.ts'],
  outfile:'shelf.js',bundle:true,write:false,format:'iife',globalName:'fixture',target:'es2022',
  define:{'import.meta.env':'{"DEV":false,"PROD":true}'}});
const js=archive.outputFiles.find(f=>f.path.endsWith('.js'))!.contents;
const css=archive.outputFiles.find(f=>f.path.endsWith('.css'))!.contents;
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/shelf.css"><style>html,body,#interface{margin:0;width:100%;height:100%}*,*::after,*::before{animation:none!important;transition:none!important}</style><main id="interface" class="game-frame"><div id="overlay"></div></main><script src="/shelf.js"></script></html>';
type Race='terran'|'zerg';
type Tier='W'|'G'|'B'|'P'|'N'|'O'|'common';
const ids:Record<Race,Branch[]>={terran:['armed','doomsday','bio'],zerg:['zerg-swarm','zerg-evolution','zerg-plague']};
const browser=await chromium.launch({channel:process.env.SC2_BROWSER_CHANNEL??'chrome',headless:true});
const errors=new Set<string>();
let shelves=0, markers=0;

async function show(page:Page,race:Race,tier:Tier,main=0){
  await page.evaluate(([r,t,b])=>(window as any).fixture.showShelf(r,t,b),[race,tier,main] as const);
}
try {
  for(const [label,width,height,pixels,offset] of [
    ['desktop',1440,900,36,8],['landscape',844,390,24,5],['portrait',390,844,24,5]
  ] as const){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
    try {
      page.on('pageerror',e=>errors.add(e.message));
      page.on('response',r=>{if(r.status()>=400)errors.add(r.status()+' '+r.url());});
      await page.route('**/*',async route=>{
        const url=new URL(route.request().url()),p=decodeURIComponent(url.pathname);
        if(url.hostname!=='marks.local')return route.abort();
        if(p==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
        if(p==='/shelf.js')return route.fulfill({contentType:'text/javascript',body:Buffer.from(js)});
        if(p==='/shelf.css')return route.fulfill({contentType:'text/css',body:Buffer.from(css)});
        if(p==='/sheet.svg')return route.fulfill({contentType:'image/svg+xml',body:sheet});
        const local=path.resolve(publicRoot,'.'+p);
        if(p.startsWith('/assets/')&&local.startsWith(publicRoot+path.sep)){
          try{return await route.fulfill({path:local});}catch{errors.add('missing '+p);}
        }
        return route.fulfill({status:404,body:'Missing test resource'});
      });
      await page.goto('http://marks.local/');
      for(const race of ['terran','zerg'] as const){
        for(const tier of ['W','G','B','P','N','O','common'] as const){
          const mains=['P','N','O'].includes(tier)?[0,1,2]:[0];
          for(const main of mains){
            await show(page,race,tier,main);
            const cards=page.locator('.im-choice-grid .im-card');
            assert.equal(await cards.count(),tier==='common'?1:3);
            const marks=cards.locator('.imx-art>.branch-mark');
            const expected=tier==='common'||tier==='N'||tier==='O'?[]:tier==='P'?Array(3).fill(ids[race][main]):ids[race];
            assert.deepEqual(await marks.evaluateAll(els=>els.map(e=>e.getAttribute('data-branch'))),expected,race+tier+main);
            for(const card of await cards.all()){
              const kind=card.locator('.imx-kind');
              if(tier==='N'||tier==='O')assert.ok((await kind.innerText()).includes(branches[ids[race][main]].name));
              const mark=card.locator('.branch-mark');
              if(!await mark.count())continue;
              const code=await mark.getAttribute('data-branch') as Branch;
              assert.ok((await kind.innerText()).includes(branches[code].name));
              const box=(await mark.boundingBox())!,art=(await card.locator('.imx-art').boundingBox())!;
              for(const value of [box.width,box.height])assert.ok(Math.abs(value-pixels)<0.12,label+' '+value);
              for(const value of [box.x-art.x,art.y+art.height-box.y-box.height])assert.ok(Math.abs(value-offset)<1.1,label+' '+value);
              markers++;
            }
            if(tier==='N'&&race==='terran'&&main===0)assert.equal(await cards.locator('.armed-node-symbol').count(),3);
            if(tier==='G'&&race==='zerg'){
              const toggle=cards.first().locator('.imx-copy');await toggle.click();
              assert.equal(await toggle.getAttribute('aria-expanded'),'true');assert.equal(await marks.count(),3);
              await toggle.click();
              if(out)await page.screenshot({path:path.join(out,label+'.png')});
            }
            shelves++;
          }
        }
      }
      if(label==='desktop'){
        await page.goto('http://marks.local/sheet.svg');
        assert.equal(await page.locator('svg svg').count(),18);
        assert.equal(await page.locator('g[aria-label]').count(),9);
        for(const key of Object.keys(branches))assert.equal(await page.locator('use[href="#'+key+'"]').count(),2);
        if(out)await page.locator('svg').first().screenshot({path:path.join(out,'nine-marks.png')});
      }
    }finally{await page.close();}
  }
  assert.deepEqual([...errors],[]);
  console.log(shelves+' shelf/node scenarios, '+markers+' positioned marks, 18 design sizes, 0 page/resource errors');
}finally{await browser.close();}
