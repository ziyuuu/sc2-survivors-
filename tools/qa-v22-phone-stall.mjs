/** A diagnostic worker reports the in-flight stage even if the browser's page thread stops responding. */
export function installPhoneStallProbe(beacon) {
  const {qaWorld:world,qaView:view,qaReady:readiness}=window;
  const workerText=`let depth=[],latest=null,completed=0,now=0;
  onmessage=e=>{const [op,name,tick,time]=e.data; now=performance.now(); latest=[op,name,tick,time]; if(op===1)depth.push(name);else{depth.pop();completed++;}};
  setInterval(()=>{if(!latest)return;fetch(${JSON.stringify(beacon)},{method:'POST',body:JSON.stringify(['thread',Math.round(performance.now()),[latest,depth,completed,Math.round(performance.now()-now)]]),mode:'no-cors',credentials:'omit'}).catch(()=>{});},2000);`;
  const url=URL.createObjectURL(new Blob([workerText],{type:'text/javascript'})), worker=new Worker(url);
  URL.revokeObjectURL(url);
  const hooks=[];
  function wrap(owner, name, label=name) {
    if(typeof owner?.[name]!=='function')return;
    const fn=owner[name], descriptor=Object.getOwnPropertyDescriptor(owner,name);
    owner[name]=function(...args) {
      if(world.stage!==18||world.phase!=='battle')return fn.apply(this,args);
      worker.postMessage([1,label,world.tick,Math.round(performance.now())]);
      try{return fn.apply(this,args);}finally{worker.postMessage([0,label,world.tick,Math.round(performance.now())]);}
    };
    hooks.push(()=>descriptor?Object.defineProperty(owner,name,descriptor):delete owner[name]);
  }
  wrap(world,'step'); wrap(view,'prepareRosterAssets'); wrap(view,'render'); wrap(view,'renderScene');
  wrap(view.heroComposer,'render','composer'); wrap(view.renderer,'render','three'); wrap(view.sourceCombatEffects,'render','effects');
  wrap(readiness.audio,'update','audio');
  window.stopPhoneStallProbe=()=>{for(const undo of hooks.reverse())undo();worker.terminate();};
}

/** Observe display intervals after the host disconnects. Game methods are left untouched. */
export function watchDetachedPhoneWindow({beacon, from, to}) {
  const {qaWorld:world, qaView:view, qaReady:readiness, qaDriver:driver}=window;
  const frames=[];
  let previous, nextReport=5, firstHit=null;
  function send(kind, data) {
    const message=JSON.stringify([kind,Math.round(performance.now()),data]);
    if (!navigator.sendBeacon(beacon,message)) {
      fetch(beacon,{method:'POST',body:message,mode:'no-cors',keepalive:true}).catch(()=>{});
    }
  }
  function summary(start,end) {
    const rows=frames.filter(row=>row.seconds>=start && row.seconds<end);
    if (!rows.length) return null;
    const times=rows.map(row=>row.ms).sort((a,b)=>a-b);
    const at=p=>times[Math.ceil(p*times.length)-1];
    return {start,end,n:times.length,p50:at(.5),p95:at(.95),p99:at(.99),max:times.at(-1),
      over52:times.filter(ms=>ms>52).length,over100:times.filter(ms=>ms>100).length,
      firstTick:rows[0].tick,lastTick:rows.at(-1).tick,maxDebtMs:Math.max(...rows.map(row=>row.debt))};
  }
  function frame(stamp) {
    const seconds=world.stageElapsed;
    const inBattle=world.stage===18 && world.phase==='battle';
    const playing=inBattle && !readiness.state.kind && !view.assetsPending && !view.backgroundBusy &&
      !view.entryPreparation && !world.specialStages.active && !world.paused && !world.interfacePaused &&
      !world.requiresPlayerDecision && !document.hidden;
    if (playing && !firstHit) {
      const event=world.visualEvents.find(e=>e.kind==='hit' && e.serial>startingSerial && world.body(e.hitSourceId)?.owner==='terran');
      if (event) firstHit={serial:event.serial,time:event.time};
    }
    if (playing && previous && previous.seconds>=from && previous.seconds<to && stamp>previous.stamp) {
      frames.push({...previous,ms:stamp-previous.stamp});
    }
    previous=playing?{stamp,seconds,tick:world.tick,debt:1000*driver.accumulator}:undefined;
    if (inBattle && seconds>=nextReport) {
      const segment=summary(Math.max(from,nextReport-5),nextReport);
      if (segment) send('native-slice',segment);
      nextReport+=5;
    }
    if (inBattle && seconds>=to) {
      send('native-end',{all:summary(from,to),late:summary(20,26),firstHit,tick:world.tick,seconds,
        discarded:driver.discardedBacklogSeconds,canvas:[view.renderer.domElement.width,view.renderer.domElement.height]});
      return;
    }
    requestAnimationFrame(frame);
  }
  const startingSerial=world.visualSerial;
  requestAnimationFrame(frame);
}
