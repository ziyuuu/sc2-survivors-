import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source=await readFile(process.env.SC2_V19_WORKER_SOURCE??'tools/packed-sites-sw.js','utf8');
const origin='https://packed-fixture.invalid/';
const good=Uint8Array.of(1,3,5,7,9,11),bad=Uint8Array.of(0,0,0,0,0,0);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pack='bundle-low-'+sha(good).slice(0,20)+'.bin';
const keys=['assets/first.bin','assets/second.bin'];
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function fixture(fetcher){
 const listeners=new Map(),timers=new Map(),requests=[];
 let now=0,serial=0;
 const context=vm.createContext({
  self:{registration:{scope:origin},location:{origin:new URL(origin).origin},clients:{get:async()=>null},
   SC2_PACK_INDEX:Object.fromEntries(keys.map((key,index)=>[key,[pack,index*3,3,'application/octet-stream',false]])),
   addEventListener:(type,fn)=>listeners.set(type,fn)},
  URL,Response,AbortController,TypeError,importScripts:()=>{},performance:{now:()=>now},
  crypto:{subtle:{digest:async(_algorithm,data)=>Uint8Array.from(Buffer.from(sha(new Uint8Array(data)),'hex')).buffer}},
  setTimeout(fn,ms){const id=++serial;timers.set(id,{fn,at:now+ms});return id;},
  clearTimeout:id=>timers.delete(id),
  fetch(url,init){assert.equal(String(url),origin+'assets/'+pack);requests.push({at:now,...init});return fetcher(requests.length,init);}
 });
 vm.runInContext(source,context);
 return {
  requests,
  request(index=0,cache='default'){
   let result;
   listeners.get('fetch')({request:new Request(origin+keys[index],{cache}),respondWith:p=>{result=p;}});
   assert.ok(result);return result;
  },
  clear(){let job;listeners.get('message')({data:{type:'sc2-pack-cache-clear'},ports:[],waitUntil:p=>{job=p;}});return job;},
  async advance(target){
   while(true){
    const entry=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
    if(!entry||entry[1].at>target)break;
    const [id,{fn,at}]=entry;
    now=at;timers.delete(id);fn();await flush();
   }
   now=target;await flush();
  },
  state:()=>Object.values(vm.runInContext('({inflight:inflight.size,active:network.active,resident})',context))
 };
}
const failedFetch=()=>Promise.reject(new TypeError('Failed to fetch'));
const body=async r=>[...new Uint8Array(await r.arrayBuffer())];

test('two short transport failures share a third successful physical fetch across both slices',async()=>{
 let stream,failHeaders;
 const partial=new Response(new ReadableStream({start:controller=>{stream=controller;}}));
 const sw=fixture(n=>n===1?Promise.resolve(partial):n===2?new Promise((_,reject)=>{failHeaders=reject;}):Promise.resolve(new Response(good)));
 const a=sw.request(0),b=sw.request(1);
 await flush();stream.enqueue(good.slice(0,2));
 await sw.advance(6286);stream.error(new TypeError('Failed to fetch'));await flush();
 await sw.advance(6535);assert.equal(sw.requests.length,1);
 await sw.advance(6536);
 assert.equal(sw.requests.length,2);
 await sw.advance(7758);failHeaders(new TypeError('Failed to fetch'));await flush();
 await sw.advance(8507);assert.equal(sw.requests.length,2);
 await sw.advance(8508);
 const [first,second]=await Promise.all([a,b]);
 assert.deepEqual([first.status,second.status],[200,200]);
 assert.deepEqual(await body(first),[1,3,5]);assert.deepEqual(await body(second),[7,9,11]);
 assert.deepEqual(sw.requests.map(({at,cache})=>[at,cache]),[[0,'force-cache'],[6536,'reload'],[8508,'reload']]);
 assert.equal(new Set(sw.requests.map(r=>r.signal)).size,1);
 assert.deepEqual(sw.state(),[0,0,6]);
});

test('three transport failures release the shared task so a player retry can recover',async()=>{
 const sw=fixture(n=>n<=3?failedFetch():Promise.resolve(new Response(good)));
 const first=sw.request(0),second=sw.request(1);
 await flush();await sw.advance(1000);
 assert.deepEqual([(await first).status,(await second).status],[502,502]);
 assert.equal(sw.requests.length,3);assert.deepEqual(sw.state(),[0,0,0]);
 const retry=await sw.request();
 assert.equal(retry.status,200);assert.deepEqual(await body(retry),[1,3,5]);
 assert.equal(sw.requests.length,4);assert.equal(sw.requests[3].cache,'force-cache');
});

test('reload cancels the older backoff immediately and shares only its new request',async()=>{
 const sw=fixture(n=>n===1?failedFetch():Promise.resolve(new Response(good)));
 const old=sw.request();
 await flush();await sw.advance(100);
 const [a,b]=await Promise.all([sw.request(0,'reload'),sw.request(1,'reload')]);
 assert.equal((await old).status,502);assert.equal(sw.requests[0].signal.aborted,true);
 await sw.advance(2000);
 assert.deepEqual(await body(a),[1,3,5]);assert.deepEqual(await body(b),[7,9,11]);
 assert.deepEqual(sw.requests.map(r=>r.at),[0,100]);assert.deepEqual(sw.state(),[0,0,6]);
});

test('clearing during a synchronous start aborts the old generation even if fetch rejects TypeError',async()=>{
 let clear;
 const sw=fixture(n=>{
  if(n!==1)return Promise.resolve(new Response(good));
  clear=sw.clear();
  return failedFetch();
 });
 assert.equal((await sw.request()).status,502);
 await clear;await sw.advance(2000);
 assert.equal(sw.requests[0].signal.aborted,true);assert.equal(sw.requests.length,1);
 assert.deepEqual(sw.state(),[0,0,0]);
 assert.equal((await sw.request()).status,200);
});

test('the first 45-second bundle deadline also bounds the backoff',async()=>{
 let rejectFetch;
 const sw=fixture(()=>new Promise((_,reject)=>{rejectFetch=reject;}));
 const pending=sw.request();
 await flush();await sw.advance(44900);rejectFetch(new TypeError('Failed to fetch'));await flush();
 await sw.advance(44999);assert.equal(sw.requests[0].signal.aborted,false);
 await sw.advance(45000);
 assert.equal((await pending).status,502);assert.equal(sw.requests[0].signal.aborted,true);
 await sw.advance(47000);
 assert.equal(sw.requests.length,1);assert.deepEqual(sw.state(),[0,0,0]);
});

test('HTTP errors, an explicit reloader and programming errors do not get transport retries',async()=>{
 for(const [label,fetcher,cache] of [
  ['404',()=>Promise.resolve(new Response('',{status:404}))],
  ['503',()=>Promise.resolve(new Response('',{status:503}))],
  ['explicit reload',failedFetch,'reload'],
  ['programming rejection',()=>Promise.reject(new Error('Unexpected'))],
  ['synchronous fetch TypeError',()=>{throw new TypeError('Unexpected call');}],
  ['synchronous body TypeError',()=>Promise.resolve({ok:true,arrayBuffer(){throw new TypeError('Unexpected call');}})],
  ['locked body',()=>{const r=new Response(good);r.body.getReader();return Promise.resolve(r);}]
 ]){
  const sw=fixture(fetcher),request=sw.request(0,cache);
  await flush();await sw.advance(2000);
  assert.equal((await request).status,502,label);assert.equal(sw.requests.length,1,label);
 }
});

test('integrity reload remains independent and does not replenish the network retry budget',async()=>{
 const badOnly=fixture(()=>Promise.resolve(new Response(bad)));
 assert.equal((await badOnly.request()).status,502);
 assert.deepEqual(badOnly.requests.map(r=>r.cache),['force-cache','reload']);assert.deepEqual(badOnly.state(),[0,0,0]);
 const recovered=fixture(n=>Promise.resolve(new Response(n===1?bad:good)));
 assert.deepEqual(await body(await recovered.request(1)),[7,9,11]);assert.equal(recovered.requests.length,2);
 const combined=fixture(n=>n===2?Promise.resolve(new Response(bad)):failedFetch());
 const request=combined.request();
 await flush();await combined.advance(1000);
 assert.equal((await request).status,502);
 assert.deepEqual(combined.requests.map(r=>r.cache),['force-cache','reload','reload','reload']);assert.deepEqual(combined.state(),[0,0,0]);
});
