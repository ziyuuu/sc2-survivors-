// Observe the existing Service Worker's deadlines and Chrome's actual network byte events.
// The game keeps its normal request, cache, body reader and cancellation paths.
export async function observePackedTransport(context, origin) {
  const workers = new Set(), notices = [], rows = new Map(), issues = [], startupWarnings=[];
  const page=context.pages()[0];
  const pageWire=await context.newCDPSession(page);
  page.on('console',message=>{if(message.text().startsWith('Game startup attempt failed'))startupWarnings.push(message.text());});
  const browser = context.browser();
  if (!browser) throw Error('Persistent Chrome did not expose its browser');
  const session = await browser.newBrowserCDPSession();
  const targets = new Set(), sessions = new Set();
  let sequence = 0;
  function send(sessionId, method, params = {}) {
    return session.send('Target.sendMessageToTarget', {sessionId,
      message: JSON.stringify({id: ++sequence, method, params})});
  }
  async function attach(target) {
    if (target.type !== 'service_worker' || !target.url.startsWith(origin + '/') || targets.has(target.targetId)) return;
    targets.add(target.targetId);
    try {
      const {sessionId} = await session.send('Target.attachToTarget', {targetId:target.targetId, flatten:false});
      sessions.add(sessionId);
      await send(sessionId,'Network.enable');
      await send(sessionId,'Runtime.enable');
    } catch (error) { issues.push(String(error)); }
  }
  session.on('Target.targetCreated', ({targetInfo})=>void attach(targetInfo));
  session.on('Target.targetInfoChanged', ({targetInfo})=>void attach(targetInfo));
  session.on('Target.receivedMessageFromTarget', ({sessionId, message})=>{
    if (!sessions.has(sessionId)) return;
    const event=JSON.parse(message), v=event.params;
    if (!v) { if(event.error) issues.push(event.error.message); return; }
    if(event.method==='Runtime.consoleAPICalled' && v.args?.[0]?.value==='packed-wire-qa')
      notices.push(JSON.parse(v.args[1].value));
    recordNetwork(sessionId,event.method,v);
  });
  function recordNetwork(sessionId,method,v) {
    const key=sessionId+'/'+v.requestId;
    if(method==='Network.requestWillBeSent'){
      const u=new URL(v.request.url);
      const relevant=sessionId==='page' ? /\/sc2-entry\.[a-f0-9]+\.js\.gz$/.test(u.pathname)
        : /^\/assets\/(?:bundle-|gpu-textures-)/.test(u.pathname);
      if (u.origin===origin && relevant)
        rows.set(key,{kind:sessionId==='page'?'program':'pack',pack:u.pathname.split('/').at(-1),start:v.timestamp,wall:v.wallTime,bytes:0,events:0});
      return;
    }
    const r=rows.get(key);
    if(!r) return;
    const sec=Math.round((v.timestamp-r.start)*1000)/1000;
    if(method==='Network.responseReceived') {r.status=v.response.status;r.headersAt=sec;r.protocol=v.response.protocol;}
    if(method==='Network.dataReceived') {
      if(v.dataLength>0){r.firstDataAt??=sec;r.lastDataAt=sec;r.bytes+=v.dataLength;r.events++;}
    }
    if(method==='Network.loadingFinished') {r.finishedAt=sec;r.encoded=v.encodedDataLength;}
    if(method==='Network.loadingFailed') {r.failedAt=sec;r.error=v.errorText;r.canceled=v.canceled;}
  }
  for(const method of ['requestWillBeSent','responseReceived','dataReceived','loadingFinished','loadingFailed']){
    pageWire.on('Network.'+method,v=>recordNetwork('page','Network.'+method,v));
  }
  await pageWire.send('Network.enable');
  const install = async worker => {
    if(!worker.url().startsWith(origin + '/')||workers.has(worker)) return;
    workers.add(worker);
    try {
      await worker.evaluate(() => {
        if(self.__packedWireProbe) return;
        const rows=self.__packedWireProbe=[];
        const put=(kind,detail={})=>{
          const item={kind,at:Date.now(),...detail};
          rows.push(item);console.debug('packed-wire-qa',JSON.stringify(item));
        };
        const oldBounded=self.bounded;
        if(typeof oldBounded==='function') self.bounded=async function(work,ms,label) {
          const at=Date.now();
          try{return await oldBounded.call(this,work,ms,label);}
          catch(e){if(ms>=40000)put('boundary',{label,elapsed:Date.now()-at,reason:String(e)});throw e;}
        };
        for(const name of ['invalidatePack','clearPacks']){
          const original=self[name];
          if(typeof original==='function') self[name]=function(...args){
            put(name,{pack:args[0]});return original.apply(this,args);
          };
        }
        const raw=self.fetch;
        self.fetch=function(input,init){
          const path=new URL(typeof input==='string'||input instanceof URL?input:input.url,self.location.href).pathname;
          if(!/\/assets\/(?:bundle-|gpu-textures-)/.test(path)) return raw.apply(this,arguments);
          const pack=path.split('/').at(-1), started=Date.now();
          let bodyDone=false,headerStatus,headerAt;
          init?.signal?.addEventListener('abort',()=>{
            if(!bodyDone)put('abort',{pack,elapsed:Date.now()-started,headerStatus,headerAt,cache:init?.cache,
              stack:String(new Error().stack||'').split('\n').slice(2,7).join(' ')});
          },{once:true});
          return raw.apply(this,arguments).then(response=>{
            headerStatus=response.status;headerAt=Date.now()-started;
            if(!response.ok)put('http',{pack,status:response.status,elapsed:headerAt});
            const consume=response.arrayBuffer;
            response.arrayBuffer=async function(){
              const bytes=await consume.apply(this,arguments);bodyDone=true;return bytes;
            };
            return response;
          });
        };
        put('attached',{bounds:typeof oldBounded==='function'});
      });
    } catch(e) {issues.push(String(e));}
  };
  context.on('serviceworker', worker=>void install(worker));
  await session.send('Target.setDiscoverTargets',{discover:true});
  const {targetInfos}=await session.send('Target.getTargets');
  for(const target of targetInfos) await attach(target);
  for(const worker of context.serviceWorkers()) await install(worker);
  return async () => {
    for(const worker of workers) {
      const local=await worker.evaluate(()=>self.__packedWireProbe||[]).catch(()=>[]);
      for(const item of local) if(!notices.some(v=>v.kind===item.kind && v.at===item.at && v.pack===item.pack && v.label===item.label))
        notices.push(item);
    }
    const transfers=[...rows.values()].filter(row=>row.kind==='pack');
    const relevant=transfers.filter(r=>r.error||r.status>=400||r.finishedAt>=35);
    await session.detach().catch(()=>{});
    await pageWire.detach().catch(()=>{});
    return {workers:workers.size,transfers:transfers.length,completed:transfers.filter(r=>r.finishedAt!==undefined).length,
      wireFailures:relevant,program:[...rows.values()].filter(row=>row.kind==='program'),startupWarnings,notices,issues};
  };
}
