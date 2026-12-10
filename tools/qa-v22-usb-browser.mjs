import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
import {chromium} from '@playwright/test';

const execute = promisify(execFile);
const adb = async (...args) => (await execute('adb', ['-P', process.env.SC2_QA_ADB_PORT ?? '5037', '-d', ...args],
  {windowsHide:true, timeout:20000, maxBuffer:4*1024*1024})).stdout.trim();

async function memoryCounters(forward, testTarget, origin) {
  const host='http://127.0.0.1:'+forward;
  const get=path=>fetch(host+path,{signal:AbortSignal.timeout(5000)}).then(r=>r.json());
  const [version,targets]=await Promise.all([get('/json/version'),get('/json/list')]);
  const testPage=targets.find(t=>t.id===testTarget);
  const tabOnTestOrigin=!!testPage && testPage.url.startsWith(origin+'/');
  const address=new URL(version.webSocketDebuggerUrl);
  address.host=new URL(host).host;
  const socket=new WebSocket(address);
  return new Promise((resolve,reject)=>{
    const counters=new Map();
    const queries=['OomIntervention','NearOom','MemoryPressure','TabDiscard'];
    let completed=0, rejected=0;
    const timer=setTimeout(()=>{socket.close(); reject(new Error('Histogram request timed out'));},6000);
    socket.addEventListener('error',()=>{clearTimeout(timer);reject(new Error('Browser histogram socket unavailable'));});
    socket.addEventListener('open',()=>queries.forEach((query,i)=>socket.send(JSON.stringify({
      id:i+1,method:'Browser.getHistograms',params:{query,delta:false},
    }))));
    socket.addEventListener('message',event=>{
      const {id,result,error}=JSON.parse(event.data);
      if (!id) return;
      if (error) rejected++;
      for (const value of result?.histograms??[]) {
        if (value.count>0) counters.set(value.name,{count:value.count,sum:value.sum});
      }
      if (++completed===queries.length) {
        clearTimeout(timer);socket.close();
        resolve({tabOnTestOrigin,rejected,counters:Object.fromEntries(counters)});
      }
    });
  });
}

/** Read a single owned tab after its measurement ends, without changing visibility. */
async function finalTabState(forward,testTarget,origin) {
  const host='http://127.0.0.1:'+forward;
  const tabs=await fetch(host+'/json/list',{signal:AbortSignal.timeout(4000)}).then(r=>r.json());
  const tab=tabs.find(t=>t.id===testTarget && t.url.startsWith(origin+'/'));
  if (!tab) return {testPagePresent:false};
  const address=new URL(tab.webSocketDebuggerUrl);
  address.host=new URL(host).host;
  const socket=new WebSocket(address);
  return new Promise(resolve=>{
    const done=result=>{clearTimeout(timer);socket.close();resolve(result);};
    const timer=setTimeout(()=>done({testPagePresent:true,rendererResponsive:false}),5000);
    socket.addEventListener('error',()=>done({testPagePresent:true,connectionError:true}));
    socket.addEventListener('open',()=>socket.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{
      returnByValue:true,expression:'({discarded:document.wasDiscarded,hidden:document.hidden,tick:window.qaWorld?.tick,stage:window.qaWorld?.stage,paused:window.qaWorld?.paused,state:document.readyState,contextLost:window.qaView?.renderer?.getContext()?.isContextLost()})',
    }})));
    socket.addEventListener('message',e=>{
      const reply=JSON.parse(e.data);
      if(reply.id===1)done({testPagePresent:true,rendererResponsive:!reply.error,state:reply.result?.result?.value});
    });
  });
}

async function browserHealth(appPackage, since) {
  const read = async (...args) => adb('shell',...args).catch(()=> '');
  const [display, processTable, memory, log] = await Promise.all([
    read('dumpsys','power'), read('ps','-A','-o','PID,RSS,STAT,WCHAN,NAME'),
    read('cat','/proc/meminfo'),
    read('logcat','-b','events','-d','-t','350','-v','epoch','am_anr:I','am_proc_died:I','am_kill:I','am_crash:I','am_freeze:I','*:S'),
  ]);
  const processes=processTable.split(/\r?\n/).map(line=>line.trim().split(/\s+/))
    .filter(fields=>fields.at(-1)?.startsWith(appPackage)).map(([pid,rss,status,waiting,name])=>({
      pid:Number(pid),rssKb:Number(rss),status,waiting,role:name.slice(appPackage.length)||'browser',
    }));
  const focus = await read('dumpsys','activity','activities');
  return {awake:display.match(/mWakefulness=(\w+)/)?.[1]??null,
    appResumed:focus.split(/\r?\n/).some(s=>/(?:topResumedActivity|mResumedActivity)/.test(s)&&s.includes(appPackage)),
    availableKb:Number(memory.match(/MemAvailable:\s+(\d+)/)?.[1])||null,processes,
    events:log.split(/\r?\n/).filter(s=>s.includes(appPackage) && parseFloat(s)*1000 >= since)
      .map(s=>({at:parseFloat(s),kind:s.match(/\b(am_(?:anr|proc_died|kill|crash|freeze))\b/)?.[1]}))};
}

/** Open one test tab on a USB loopback origin. Disconnect from the browser without closing other tabs. */
export async function openUsbGame(serverUrl, appPackage, onSample) {
  assert.ok(['com.android.chrome','com.microsoft.emmx'].includes(appPackage));
  const devicePort = 43189;
  const origin = `http://127.0.0.1:${devicePort}`;
  const marker = randomUUID();
  const startUrl = `${origin}/runtime-config.json?qa-bio=${marker}`;
  const address = 'tcp:' + devicePort;
  const remote = 'tcp:' + new URL(serverUrl).port;
  await adb('reverse','--no-rebind',address,remote);
  const probePort = devicePort + 1;
  const probe = createServer((request,response) => {
    if (request.method !== 'POST' || request.url !== '/' + marker || request.headers.origin !== origin) {
      response.writeHead(404).end(); return;
    }
    let body = '';
    request.on('data', chunk => {body += chunk; if (body.length > 4096) request.destroy();});
    request.on('end', () => {
      try { const value = JSON.parse(body); if (Array.isArray(value) && value.length === 3) onSample(value); } catch {}
      response.writeHead(204, {'Access-Control-Allow-Origin':origin}).end();
    });
  });
  let hasProbe = false, forward, browser, page, testTarget;
  async function disconnectInspector() {
    if (browser) await Promise.race([browser.close(),delay(4000,undefined,{ref:false})]);
    browser = undefined;
  }
  async function detach() {
    try { await disconnectInspector(); }
    finally {
      browser = undefined;
      if (forward) await adb('forward','--remove','tcp:' + forward);
      forward = undefined;
    }
  }
  async function close() {
    try {
      if (testTarget && forward) {
        const host='http://127.0.0.1:' + forward;
        const tabs=await fetch(host+'/json/list',{signal:AbortSignal.timeout(3500)}).then(r=>r.json());
        if (tabs.some(tab=>tab.id===testTarget && tab.url.startsWith(origin+'/'))) {
          const response=await fetch(host+'/json/close/'+testTarget,{signal:AbortSignal.timeout(3500)});
          assert.equal(response.status,200);
        }
      }
    }
    finally { try { await detach(); } finally {
      if (hasProbe) await adb('reverse','--remove','tcp:' + probePort);
      await adb('reverse','--remove',address);
      probe.closeAllConnections();
      if (probe.listening) await new Promise(resolve => probe.close(resolve));
    } }
  }
  try {
    await new Promise((resolve,reject) => {probe.once('error',reject);probe.listen(0,'127.0.0.1',resolve);});
    await adb('reverse','--no-rebind','tcp:' + probePort,'tcp:' + probe.address().port);
    hasProbe = true;
    await adb('shell','am','start','-a','android.intent.action.VIEW','-d',startUrl,'--ez','create_new_tab','true',appPackage);
    for (let attempt = 0; attempt < 8 && !page; attempt++) {
      await delay(750);
      const table = await adb('shell','cat','/proc/net/unix');
      const sockets = new Set([...table.matchAll(/@(\S*devtools_remote(?:_\d+)?)\s*$/gm)].map(match => match[1])
        .filter(name => !name.includes('webview') && /^(?:chrome|edge|com\.microsoft\.emmx|com\.android\.chrome)/.test(name)));
      for (const socket of sockets) {
        forward = await adb('forward','tcp:0','localabstract:' + socket);
        try {
          browser = await chromium.connectOverCDP('http://127.0.0.1:' + forward, {noDefaults:true,timeout:4000});
          page = browser.contexts().flatMap(context => context.pages()).find(tab => tab.url() === startUrl);
          if (page) {
            const tabs=await fetch('http://127.0.0.1:'+forward+'/json/list',{signal:AbortSignal.timeout(3500)}).then(r=>r.json());
            testTarget=tabs.find(tab=>tab.type==='page' && tab.url===startUrl)?.id;
            assert.ok(testTarget);
            break;
          }
        } catch { /* An Android browser can register its socket before its debug listener is ready. */ }
        await detach();
      }
    }
    assert.ok(page, 'USB browser did not expose the marked localhost test tab: ' + appPackage);
    await page.bringToFront();
    const model = await adb('shell','getprop','ro.product.model');
    const android = await adb('shell','getprop','ro.build.version.release');
    const thermal = async () => {
      const result = await adb('shell','dumpsys','thermalservice').catch(()=>'');
      return result.match(/Thermal Status:\s*(\d+)/i)?.[1] ?? null;
    };
    const since=Date.now();
    return {page, origin, beacon:`http://127.0.0.1:${probePort}/${marker}`, info:{model,android,browser:browser.version(),appPackage},
      thermal, health:async()=>{
        const [device,counters]=await Promise.all([
          browserHealth(appPackage,since),
          memoryCounters(forward,testTarget,origin).catch(error=>({unavailable:error.message})),
        ]);
        return {...device,browserMemory:counters};
      }, finalTabState:()=>finalTabState(forward,testTarget,origin), disconnectInspector, close};
  } catch (error) { await close(); throw error; }
}
