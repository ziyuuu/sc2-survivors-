/** Install after the official Page binding. Stop after the requested fixed-step window. */
export async function installNeighbourTargetWindow(page,options){
 await page.evaluate(({source,options})=>{
  if(window.qaFinishNeighbourTarget)throw Error('Neighbour/target probe already installed');
  const install=new Function('return ('+source+')')();
  window.qaFinishNeighbourTarget=install(window.qaWorld,options);
 },{source:observeNeighbourTargets.toString(),options});
 return ()=>page.evaluate(()=>{
  const finish=window.qaFinishNeighbourTarget;
  if(!finish)throw Error('Neighbour/target probe is not installed');
  delete window.qaFinishNeighbourTarget;
  return finish();
 });
}

/** The same observer runs against compiled World methods and the offline World. */
export function observeNeighbourTargets(world,{stage,startTick,endTick,stride=13}){
 if(!world?.hash||!Number.isInteger(stride)||stride<5||!(endTick>startTick))throw Error('Invalid neighbour/target window');
 const totals={},steps={timing:[],counts:[],reference:[]},stages=new Set();
 let frame,scan,slot,mode,nonAdvancingSamples=0,activeMs=0,nested=0;
 const row=(kind,u)=>totals[kind+'/'+(u.team??u.owner)]??={timing:{},counts:{}};
 const add=(r,k,v=1)=>r[k]=(r[k]??0)+v;
 const patch=(host,key,wrap,undo)=>{
  if(typeof host?.[key]!=='function')throw Error('Missing official method: '+key);
  const original=host[key],own=Object.hasOwn(host,key);
  host[key]=wrap(original);
  undo.push(()=>{if(own)host[key]=original;else delete host[key];});
 };
 function scope(original,kind){
  return function(u,...args){
   const previous=frame,previousScan=scan;
   const t=row(kind,u)[mode];
   const current={kind,u,args,t,queries:0};
   frame=current;scan=undefined;
   add(t,'calls');
   const began=mode==='timing'?performance.now():0;
   try{
    const result=original.call(this,u,...args);
    if(mode==='counts'){
     if(kind==='target'){
      add(t,result?'selected':'noTarget');
      if(result&&!current.queries)add(t,'priorityWithoutScan');
     }else if(result.x||result.z)add(t,'nonzeroDirection');
    }
    return result;
   }finally{
    if(mode==='timing'){
     const ms=performance.now()-began;
     add(t,'inclusiveMs',ms);
     if(previous)nested++;else activeMs+=ms;
    }
    frame=previous;scan=previousScan;
   }
  };
 }
 function observeScan(original,kind){
  return function(p,r,...params){
   const parent=frame;
   if(!parent||parent.kind!==kind||parent.u!==p||parent.queries||
      r!==(kind==='target'?parent.args[0]+3:2.8))return original.call(this,p,r,...params);
   const t=parent.t;
   parent.queries++;add(t,'queries');
   const previousScan=scan;
   scan={t,nestedVisits:0,level:0};
   const began=mode==='timing'?performance.now():0;
   try{
    if(mode==='timing')return original.call(this,p,r,...params);
    const index=kind==='target'?0:1;
    const visit=params[index];
    if(kind==='target')add(t,params[1]?'ownerIndexed':'allOwners');
    else if(this.planeDirty)add(t,'dirtyPlaneQueries');
    params[index]=b=>{
     const previousSlot=slot;
     const c={b};slot=c;
     add(t,'candidates');
     add(t,b.id===p.id?'self':b.owner===p.owner?'sameOwner':'otherOwner');
     try{
      const result=visit(b);
      if(kind==='separation'){
       const ranks=world.expedition.zergSwarm?.ranks;
       if(result===false)add(t,'capStop');
       else if(b.id===p.id)add(t,'selfRejected');
       else if((world.starship?.numbers.get('dominance-phase')??0)>world.time||
        world.expedition.unity||ranks?.['ZSW-B09']||ranks?.['ZSW-N07'])add(t,'specialUnclassified');
       else {
        const dx=p.x-b.x,dz=p.z-b.z;
        const radius=((p.movementRadius??p.unitRadius)+(b.movementRadius??b.unitRadius)+
         (p.team==='player'&&b.owner!==p.owner?Math.min(.15,p.attackRange*.3):.15))*
         (world.specialStages.active?.kind==='crossing'?.6:1);
        if(!(dx*dx+dz*dz<radius*radius))add(t,'outsideContact');
        else if(c.layer===false)add(t,'otherContactLayer');
        else add(t,'contactContribution');
       }
      }else{
       if(c.allowed===undefined)add(t,'preEligibilityRejected');
       else if(!c.allowed)add(t,'eligibilityRejected');
       else if(parent.args[1]&&world.economicTargets.has(b.id))add(t,'defenseEconomicRejected');
       else{
        let roughRejected=false;
        if(parent.args[1]||p.mode==='siege'&&p.owner==='terran'){
         const edge=Math.max(0,Math.hypot(p.x-b.x,p.z-b.z)-p.unitRadius-b.unitRadius);
         roughRejected=parent.args[1]&&(edge>p.attackRange||edge<(p.mode==='siege'?2:0))||
          p.mode==='siege'&&p.owner==='terran'&&edge<2;
        }
        add(t,roughRejected?'rangeOrSiegeRejected':'enteredRanking');
       }
      }
      return result;
     }finally{slot=previousSlot;}
    };
    return original.call(this,p,r,...params);
   }finally{
    if(mode==='timing')add(t,'queryInclusiveMs',performance.now()-began);
    scan=previousScan;
   }
  };
 }
 function countCells(original){
  return function(cells,p,r,visit){
   const current=scan;
   if(!current)return original.call(this,cells,p,r,visit);
   const before=this.visits;
   if(current.level){
    current.level++;
    try{return original.call(this,cells,p,r,visit);}
    finally{if(--current.level===1)current.nestedVisits+=this.visits-before;}
   }
   current.level=1;
   const t=current.t,lookup=cells.get,own=Object.hasOwn(cells,'get');
   cells.get=function(key){
    const bucket=lookup.call(this,key);
    if(current.level===1){add(t,'cellLookups');if(!bucket)add(t,'emptyCells');}
    return bucket;
   };
   try{
    return original.call(this,cells,p,r,b=>{add(t,'insideRadius');return visit(b);});
   }finally{
    add(t,'spatialVisits',this.visits-before-current.nestedVisits);
    if(own)cells.get=lookup;else delete cells.get;
    current.level=0;
   }
  };
 }
 function filter(original,key){
  return function(a,b,...args){
   const current=frame,c=slot;
   const match=current?.u===a&&current.kind==='target';
   const result=original.call(this,a,b,...args);
   if(match&&frame===current){
    const t=current.t;
    if(c?.b===b){
     if(key==='targetAllowed'&&c.allowed===undefined)c.allowed=result;
     else add(t,key+(result?'Pass':'Reject'));
    }else add(t,'outsideScan_'+key+(result?'Pass':'Reject'));
   }
   return result;
  };
 }
 const undoRoot=[];
 patch(world,'step',original=>function(...args){
  const tick=this.tick;
  if(this.stage!==stage||this.phase!=='battle'||this.paused||this.requiresPlayerDecision||tick<startTick||tick>=endTick)
   return original.apply(this,args);
  const offset=(tick-startTick)%stride;
  if(offset>2)return original.apply(this,args);
  mode=offset===0?'timing':offset===1?'counts':'reference';
  const undo=[];
  try{
   if(mode!=='reference'){
    patch(this,'separation',f=>scope(f,'separation'),undo);
    patch(this,'findTarget',f=>scope(f,'target'),undo);
    patch(this.hash,'query',f=>observeScan(f,'target'),undo);
    patch(this.hash,'queryPlane',f=>observeScan(f,'separation'),undo);
   }
   if(mode==='counts'){
    patch(this.hash,'queryCells',countCells,undo);
    for(const key of ['targetAllowed','hasAttackLine','canFireAt'])patch(this,key,f=>filter(f,key),undo);
    if(this.terrain?.sameContactLayer)patch(this.terrain,'sameContactLayer',f=>function(a,b,...args){
     const result=f.call(this,a,b,...args);
     if(frame?.kind==='separation'&&frame.u===a&&slot?.b===b)slot.layer=result;
     return result;
    },undo);
   }
   const began=performance.now();
   try{return original.apply(this,args);}
   finally{
    if(this.tick!==tick){
     stages.add(this.stage);
     steps[mode].push([tick,performance.now()-began]);
    }else nonAdvancingSamples++;
   }
  }finally{
   slot=frame=scan=undefined;mode=undefined;
   for(const back of undo.reverse())back();
  }
 },undoRoot);
 let finished=false;
 return ()=>{
  if(finished)throw Error('Neighbour/target probe already collected');
  finished=true;undoRoot.pop()();
  const summarize=all=>{
   const times=all.map(([,ms])=>ms).sort((a,b)=>a-b);
   return {n:all.length,firstTick:all[0]?.[0],lastTick:all.at(-1)?.[0],ms:times.reduce((a,b)=>a+b,0),
    p50:times[Math.ceil(times.length*.5)-1],p95:times[Math.ceil(times.length*.95)-1]};
  };
  return {stage,startTick,endTick,stride,stoppedAt:world.tick,stages:[...stages],nonAdvancingSamples,
   steps:Object.fromEntries(Object.entries(steps).map(([kind,all])=>[kind,summarize(all)])),
   activeMs,nested,timingUpperShare:steps.timing.length?activeMs/steps.timing.reduce((a,[,ms])=>a+ms,0):null,totals};
 };
}
