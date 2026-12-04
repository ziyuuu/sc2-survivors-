/** Observe one release departure without WebGL timing or shader hooks. */
export function installWaveReadinessProbe(){
 const g=window as any,view=g.qaView,world=g.qaWorld,driver=g.qaDriver,ready=g.qaReady;
 const originalLoad=view.ensureUnitVariant,originalRender=view.render;
 const jobs:{tick:number;from:number;to?:number;ok?:boolean}[]=[];
 let active=true,clickAt:number|undefined,renderedAt:number|undefined,previous=0;
 let pendingSince:number|undefined,pendingTick:number|undefined;
 const freezes:{tick:number;ms:number}[]=[],waveFrames:number[][]=[];
 const clicks:{at:number;trusted:boolean}[]=[];
 const duringBattle=()=>world.phase==='battle'&&world.stage===3&&!world.paused&&!ready.state.kind;
 const onClick=(event:MouseEvent)=>{
  if(!(event.target instanceof Element)||!event.target.closest('[data-action=skip]'))return;
  const at=performance.now();
  clickAt??=at;
  clicks.push({at,trusted:event.isTrusted});
 };
 document.addEventListener('click',onClick,true);
 view.ensureUnitVariant=function(key:string,...args:unknown[]){
  if(key!=='roach')return originalLoad.call(this,key,...args);
  const before=this.assetsPending,from=performance.now(),promise=originalLoad.call(this,key,...args);
  if(this.assetsPending>before){
   const job:{tick:number;from:number;to?:number;ok?:boolean}={tick:world.tick,from};
   jobs.push(job);
   void promise.then((ok:boolean)=>{job.to=performance.now();job.ok=ok;});
  }
  return promise;
 };
 view.render=function(...args:unknown[]){
  const result=originalRender.apply(this,args);
  if(clickAt!==undefined&&duringBattle()&&!this.entryPreparation&&!this.backgroundBusy&&!this.assetsPending){
   renderedAt=performance.now();
   view.render=originalRender;
  }
  return result;
 };
 function frame(at:number){
  if(!active)return;
  if(duringBattle()){
   if(view.assetsPending){
    pendingSince??=at;
    pendingTick??=world.tick;
   }else if(pendingSince!==undefined){
    freezes.push({tick:pendingTick!,ms:at-pendingSince});
    pendingSince=pendingTick=undefined;
   }
   if(previous&&world.tick>=340&&world.tick<=400)waveFrames.push([at-previous,driver.accumulator*1000,world.tick,view.assetsPending]);
   previous=at;
  }
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
 g.qaWaveFinish=()=>{
  active=false;
  document.removeEventListener('click',onClick,true);
  view.ensureUnitVariant=originalLoad;
  view.render=originalRender;
  const report=g.__SC2_REPORT__();
  return {clickAt,renderedAt,clicks,jobs,freezes,waveFrames,
   prepared:{roach:view.gpu.has('roach'),death:view.gpu.has('roach.death')},
   resources:report.resourceMemory,atlas:report.animationAtlasBytes,combat:report.combatDetail,
   stats:report.stats,tick:world.tick,debt:driver.accumulator*1000,errors:report.errors};
 };
}
