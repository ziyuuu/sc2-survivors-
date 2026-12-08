// Exercise the shipped packed Worker in real Chrome against two interrupted local transfers.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {chromium} from '@playwright/test';

const [packedRoot, workerName, expectation] = process.argv.slice(2);
assert(packedRoot && /^sites-sw\.[a-f0-9]{20}\.js$/.test(workerName) && ['old','recovery'].includes(expectation),
  'Usage: node tools/qa-sites-pack-network-chrome.mjs <packed public> <versioned worker filename> <old|recovery>');
const release=JSON.parse(await readFile(path.join(packedRoot,'web-release.json'),'utf8'));
const manifest=JSON.parse(await readFile(path.join(packedRoot,release.manifest),'utf8'));
const worker=await readFile(path.join(packedRoot,workerName),'utf8');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(workerName,'sites-sw.'+sha(worker).slice(0,20)+'.js');
const indexName=worker.match(/importScripts\("\.\/(sites-pack-index\.[a-f0-9]{20}\.js)"\)/)[1];
const indexText=await readFile(path.join(packedRoot,indexName),'utf8');
assert.equal(indexName,'sites-pack-index.'+sha(indexText).slice(0,20)+'.js');
const index=JSON.parse(indexText.trim().slice('self.SC2_PACK_INDEX='.length).replace(/;$/,''));
const model=manifest.assets['model.scv.death'];
const low=model.variants?.low??model;
const packName=index[low.url][0];
const pack=await readFile(path.join(packedRoot,'assets',packName));
assert.equal(packName,'bundle-low-'+sha(pack).slice(0,20)+'.bin');
const unique=new Map();
for (const record of Object.values(manifest.assets)) {
  for(const item of [record,...Object.values(record.variants??{})]) {
    if(index[item.url]?.[0]===packName) unique.set(item.url,item);
  }
}
const assets=[low,...[...unique.values()].filter(item=>item.url!==low.url)].slice(0,2);
assert.equal(assets.length,2);
let attempts=0;
const deliveries=[];
const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/qa'){
    res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><title>Worker transfer test</title>');return;
  }
  if(pathname==='/'+workerName || pathname==='/'+indexName){
    res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'});
    res.end(pathname==='/'+workerName ? worker : indexText);return;
  }
  if(pathname==='/assets/'+packName){
    attempts++;
    res.writeHead(200,{'content-type':'application/octet-stream','content-length':pack.length,'cache-control':'no-store'});
    if(attempts<=2){
      const count=attempts===1?Math.min(1560229,pack.length-1):16384;
      deliveries.push(count);
      res.write(pack.subarray(0,count),()=>setTimeout(()=>res.destroy(),35));
    }else{
      deliveries.push(pack.length);res.end(pack);
    }
    return;
  }
  res.writeHead(404);res.end();
});
const listen=()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
await listen();
let browser;
try{
  browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-proxy-server']});
  const page=await browser.newPage();
  await page.goto('http://127.0.0.1:'+server.address().port+'/qa');
  const result=await page.evaluate(async({workerName,indexName,assets})=>{
    await navigator.serviceWorker.register('/'+workerName,{scope:'/'});
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    const read=()=>Promise.all(assets.map(async asset=>{
      const url=new URL(asset.url,location.origin);
      url.searchParams.set('sc2-index',indexName);
      const response=await fetch(url,{signal:AbortSignal.timeout(55000)});
      const body=await response.arrayBuffer();
      const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',body))].map(b=>b.toString(16).padStart(2,'0')).join('');
      return {status:response.status,bytes:body.byteLength,sha:hash};
    }));
    const first=await read();
    const second=first.every(r=>r.status===200)?await read():[];
    return {worker:navigator.serviceWorker.controller.scriptURL.split('/').at(-1),first,second};
  },{workerName,indexName,assets});
  assert.equal(result.worker,workerName);
  if(expectation==='old'){
    assert.equal(attempts,1);assert.deepEqual(result.first.map(r=>r.status),[502,502]);
  }else{
    assert.equal(attempts,3);
    const expected=assets.map(a=>({status:200,bytes:a.bytes,sha:a.sha256}));
    assert.deepEqual(result.first,expected);
    assert.deepEqual(result.second,expected);
  }
  console.log(JSON.stringify({expectation,workerName,packName,attempts,deliveries,result}));
}finally{
  if(browser) await browser.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
}
