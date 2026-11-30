import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {build,stop} from 'esbuild';
import {chromium} from '@playwright/test';

// Bundle only the resource and settings entry points. No battle or WebGL context is opened.
const bundle=await build({
 stdin:{contents:[
  "export {HttpAssetStore} from './src/assets/http-store';",
  "export {ResourceDownloads} from './src/app/resource-downloads';",
  "export {renderResourceDownloads,refreshResourceDownloads} from './src/ui/hud/resource-downloads';",
 ].join('\n'),resolveDir:process.cwd()},
 bundle:true,write:false,format:'iife',globalName:'resourceQA',target:'chrome120',logLevel:'silent',
});
await stop();
const files=new Map();
function file(body,extension,mime){
 const sha256=createHash('sha256').update(body).digest('hex'),url='assets/'+sha256+'.'+extension;
 files.set('/'+url,{body,contentType:mime});
 return {url,sha256,bytes:Buffer.byteLength(body),mime};
}
const low=file('low','glb','model/gltf-binary'),high=file('HIGHHIGH','glb','model/gltf-binary'),gpu=file('gpu!!','ktx2','image/ktx2');
const image={hash:'source',family:'color',mime:'image/png'};
const model={...high,variants:{low:{...low,imageSources:[image,image]}}};
const manifest={version:1,release:'qa',assets:{body:model,death:model,icon:high},gpuTextures:{source:gpu}};
const origin='http://127.0.0.1/';
const packed=process.argv.includes('--packed');
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--no-proxy-server']});
try{
 const context=await browser.newContext(),page=await context.newPage();
 await context.addInitScript(enabled=>{
  if(enabled){globalThis.__SC2_PACKED_GRAPHICS__=true;globalThis.__SC2_PACK_INDEX_FILE__='qa-index.json';}
 },packed);
 const requests=[],errors=[];
 let disconnected=false;
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==new URL(origin).origin)return route.abort();
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Resource QA</title>'});
  const row=files.get(url.pathname);
  if(!row)return route.fulfill({status:404,body:''});
  requests.push(url.pathname);
  if(url.searchParams.get('sc2-index')!==(packed?'qa-index.json':null))return route.fulfill({status:400,body:'wrong release index'});
  if(disconnected)return route.abort('internetdisconnected');
  await route.fulfill(row);
 });
 await page.goto(origin);
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 const first=await page.evaluate(async manifest=>{
  const store=new resourceQA.HttpAssetStore(manifest,location.href),downloads=new resourceQA.ResourceDownloads(()=>store);
  document.body.innerHTML=resourceQA.renderResourceDownloads();
  const refresh=()=>resourceQA.refreshResourceDownloads(document.body,downloads,'terran');
  downloads.onChange=refresh;
  const settingsCount=()=>document.querySelector('[data-download-all-size]').textContent;
  store.commitTier('low');
  store.gpuTexturesEnabled=true;
  await store.prepare(['body','death','icon']);
  const icon=store.urls.icon;
  await Promise.all(['body','death','icon'].map(id=>store.urlForTier(id,'high')));
  store.commitTier('high');
  const highSize=downloads.size('all','terran');
  refresh();
  const highLabel=settingsCount();
  const pending=store.urlForTier('body','low');
  store.releaseOldVariants();
  const [body,death]=await Promise.all([pending,store.urlForTier('death','low')]);
  store.commitTier('low');
  const lowSize=downloads.size('all','terran');
  refresh();
  const lowLabel=settingsCount();
  downloads.setAllowed(true);
  await downloads.start('all','terran');
  const bar=document.querySelector('progress');
  return {highSize,lowSize,highLabel,lowLabel,sameAlias:body===death,body:await(await fetch(body)).text(),icon:await(await fetch(icon)).text(),phase:downloads.state.phase,progress:[bar.value,bar.max]};
 },manifest);
 assert.deepEqual(first,{highSize:{files:1,bytes:8},lowSize:{files:3,bytes:16},highLabel:'全部资源 · 0.0 MiB · 1 个文件',lowLabel:'全部资源 · 0.0 MiB · 3 个文件',sameAlias:true,body:'low',icon:'HIGHHIGH',phase:'complete',progress:[16,16]});
 assert.deepEqual([...requests].sort(),[...files.keys()].sort());

 // Reload the shell to lose every Blob URL and RAM lookup before trying offline.
 await page.reload();
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 disconnected=true;
 await context.setOffline(true);
 const second=await page.evaluate(async manifest=>{
  const store=new resourceQA.HttpAssetStore(manifest,location.href);
  store.commitTier('low');
  await store.prepare(['body','death','icon']);
  const body=await(await fetch(store.urls.body)).text();
  const gpu=new TextDecoder().decode(await store.gpuTextureBytes('source'));
  return {body,gpu,download:store.metrics.downloadBytes,cached:store.metrics.cachedBytes};
 },manifest);
 assert.deepEqual(second,{body:'low',gpu:'gpu!!',download:0,cached:16});
 assert.equal(requests.length,3);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({browser:browser.version(),packed,first,afterReloadOffline:second,resourceRequests:requests.length,pageErrors:errors.length}));
}finally{await browser.close();}
