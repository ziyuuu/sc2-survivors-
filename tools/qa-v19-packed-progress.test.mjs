import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source=await readFile(process.env.SC2_V19_WORKER_SOURCE??'tools/packed-sites-sw.js','utf8');
const base='https://pack-fixture.invalid/';
const bytes=Uint8Array.of(1,3,5,7,9,11);
const hash=createHash('sha256').update(bytes).digest('hex');
const pack='bundle-low-'+hash.slice(0,20)+'.bin';
const entryA='assets/fixture-a.bin',entryB='assets/fixture-b.bin';
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function fixture(fetcher){
 const listeners=new Map(),timers=new Map(),requests=[];
 let now=0,nextTimer=0;
 const self={
  registration:{scope:base},location:{origin:new URL(base).origin},clients:{get:async()=>null},
  SC2_PACK_INDEX:{[entryA]:[pack,0,3,'application/octet-stream',false],[entryB]:[pack,3,3,'application/octet-stream',false]},
  addEventListener:(type,fn)=>listeners.set(type,fn)
 };
 const context=vm.createContext({
  self,URL,Response,AbortController,TransformStream,importScripts:()=>{},performance:{now:()=>now},
  crypto:{subtle:{digest:async(_name,data)=>Uint8Array.from(createHash('sha256').update(new Uint8Array(data)).digest()).buffer}},
  setTimeout(fn,ms){const id=++nextTimer;timers.set(id,{fn,at:now+ms});return id;},
  clearTimeout:id=>timers.delete(id),
  fetch(url,init){assert.equal(String(url),base+'assets/'+pack);requests.push({at:now,...init});return fetcher(init);}
 });
 vm.runInContext(source,context);
 const request=(entry,reload=false)=>{
  let result;
  listeners.get('fetch')({request:new Request(base+entry,{cache:reload?'reload':'default'}),respondWith:p=>{result=p;}});
  assert.ok(result);
  return result;
 };
 const advance=async target=>{
  while(true){
   const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
   if(!next||next[1].at>target)break;
   const [id,{fn,at}]=next;
   now=at;timers.delete(id);fn();await flush();
  }
  now=target;await flush();
 };
 return {request,advance,requests,status:()=>vm.runInContext('({inflight:inflight.size,active:network.active,resident})',context)};
}

function stream(){
 let controller;
 const response=new Response(new ReadableStream({start:c=>{controller=c;}}));
 return {response,push:chunk=>controller.enqueue(chunk),close:()=>controller.close()};
}
const body=async response=>[...new Uint8Array(await response.arrayBuffer())];

test('a shared pack receiving bytes beyond 45 seconds serves both correct slices',async()=>{
 const wire=stream(),sw=fixture(()=>wire.response);
 const a=sw.request(entryA),b=sw.request(entryB);
 await flush();
 assert.equal(sw.requests.length,1);
 for(const [at,index] of [[10000,0],[30000,2],[44000,4]]){
  await sw.advance(at);wire.push(bytes.slice(index,index+2));await flush();
 }
 await sw.advance(46000);
 const abortedWhileDownloading=sw.requests[0].signal.aborted;
 await sw.advance(54000);wire.close();
 const [first,second]=await Promise.all([a,b]);
 assert.deepEqual([abortedWhileDownloading,first.status,second.status],[false,200,200]);
 assert.deepEqual(await body(first),[1,3,5]);
 assert.deepEqual(await body(second),[7,9,11]);
 assert.deepEqual(Object.values(sw.status()),[0,0,6]);
});

test('real inactivity aborts the shared request and leaves it retryable',async()=>{
 const wire=stream();let attempts=0;
 const sw=fixture(()=>++attempts===1?wire.response:new Response(bytes));
 const first=sw.request(entryA),second=sw.request(entryB);
 await flush();await sw.advance(10000);wire.push(bytes.slice(0,2));await flush();
 await sw.advance(54999);
 assert.equal(sw.requests[0].signal.aborted,false);
 await sw.advance(55000);
 assert.equal(sw.requests[0].signal.aborted,true);
 assert.deepEqual([(await first).status,(await second).status],[502,502]);
 assert.deepEqual(Object.values(sw.status()),[0,0,0]);
 wire.push(bytes.slice(2));wire.close();await flush();
 assert.deepEqual(Object.values(sw.status()),[0,0,0]);
 const retry=await sw.request(entryA);
 assert.equal(retry.status,200);assert.deepEqual(await body(retry),[1,3,5]);
 assert.equal(attempts,2);
});

test('a slow trickle has a finite total bound',async()=>{
 const wire=stream(),sw=fixture(()=>wire.response);
 const request=sw.request(entryA);
 await flush();
 for(const [at,byte] of [[1000,1],[20000,3],[40000,5],[59000,7]]){
  await sw.advance(at);wire.push(Uint8Array.of(byte));await flush();
 }
 assert.equal(sw.requests[0].signal.aborted,false);
 await sw.advance(60000);
 assert.equal(sw.requests[0].signal.aborted,true);
 assert.equal((await request).status,502);
 wire.close();
 assert.deepEqual(Object.values(sw.status()),[0,0,0]);
});

test('reload supersedes one older transfer and shares the replacement without stale publication',async()=>{
 const wire=stream();let attempts=0;
 const sw=fixture(()=>++attempts===1?wire.response:new Response(bytes));
 const old=sw.request(entryA);
 await flush();wire.push(Uint8Array.of(255));await flush();
 const [a,b]=await Promise.all([sw.request(entryA,true),sw.request(entryB,true)]);
 assert.equal(sw.requests[0].signal.aborted,true);
 assert.equal((await old).status,502);
 assert.equal(sw.requests[1].cache,'reload');
 assert.equal(attempts,2);
 assert.deepEqual(await body(a),[1,3,5]);assert.deepEqual(await body(b),[7,9,11]);
 wire.close();await flush();
 const hit=await sw.request(entryA);
 assert.equal(hit.status,200);assert.deepEqual(await body(hit),[1,3,5]);
 assert.equal(attempts,2);
});

test('both timeout policy and streams retain content hash verification and one integrity reload',async()=>{
 const sw=fixture(init=>new Response(init.cache==='reload'?bytes:Uint8Array.of(0,0,0,0,0,0)));
 const hit=await sw.request(entryB);
 assert.equal(hit.status,200);assert.deepEqual(await body(hit),[7,9,11]);
 assert.deepEqual(sw.requests.map(r=>r.cache),['force-cache','reload']);
});
