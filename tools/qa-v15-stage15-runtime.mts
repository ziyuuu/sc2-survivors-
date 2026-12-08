import assert from 'node:assert/strict';
import type {Page} from '@playwright/test';
import {bindRelease} from './qa-v15-residency-final.mts';
import {captureEntryWarmCensus,installEntryCriticalProbe,summarizeEntryCritical} from './qa-v15-entry-critical-probe.mjs';
import {installStage15TransitionProbe} from './qa-v15-stage15-transition-probe.mjs';

const heavyModels=['SiegeTankAttackImpact','SiegeTankSiegedAttackImpact','GhostNukeExplode',
 'RavagerCorrosiveBileImpact','LurkerAttackSpikeEx2','BanelingDeath','BattlecruiserAirAttackImpact'];

export async function bindStage15Session(page:Page, bindWorld=true) {
 if(bindWorld)await bindRelease(page);
 const cdp=await page.context().newCDPSession(page), objectGroup='stage15-session';
 const properties=(objectId:string)=>cdp.send('Runtime.getProperties',{objectId,ownProperties:true});
 try{
  const handle=(await cdp.send('Runtime.evaluate',{expression:'window.__SC2_REPORT__',objectGroup})).result.objectId;
  assert.ok(handle);
  const source=await page.evaluate(()=>(window as any).__SC2_REPORT__.toString());
  const name=source.match(/,save:([\w$]+)\.report\(\)/)?.[1];
  assert.ok(name,'RunSession scope alias missing');
  const scopes=(await properties(handle)).internalProperties?.find(p=>p.name==='[[Scopes]]')?.value?.objectId;
  assert.ok(scopes);
  for(const {value} of (await properties(scopes)).result){
   if(!value?.objectId||value.description==='Global')continue;
   const field=(await properties(value.objectId)).result.find(p=>p.name===name)?.value?.objectId;
   if(!field)continue;
   const result=await cdp.send('Runtime.callFunctionOn',{objectId:field,
    functionDeclaration:'function(){window.qaStage15Session=this}'});
   assert.ok(!result.exceptionDetails);
   return;
  }
  throw Error('Formal desktop build did not expose the expected RunSession scope');
 }finally{await cdp.send('Runtime.releaseObjectGroup',{objectGroup});await cdp.detach();}
}

export async function installStage15PageProbe(page:Page, trace:boolean) {
 await page.evaluate(({source,critical,census,trace,heavy})=>{
  const g=window as any;
  if(trace){
   const inspect=new Function('return ('+census+')')();
   g.qaStage15Entry=new Function('return ('+critical+')')()(g.qaView,g.qaReady,g.qaWorld,g.qaAssetStore,{
    heavy,
    census:(view:any,world:any,ready:any,kind:string)=>ready.state.kind==='reinforcement'&&world.stage===14
     ? inspect(view,world,ready,kind):{observed:false},
   });
   g.qaStage15Entry.mark('begin');
  }
  g.qaStage15Probe=new Function('return ('+source+')')()(trace,heavy);
 },{source:installStage15TransitionProbe.toString(),critical:installEntryCriticalProbe.toString(),
  census:captureEntryWarmCensus.toString(),trace,heavy:heavyModels});
}

export async function finishStage15PageProbe(page:Page) {
 const {entryCritical,...measurement}=await page.evaluate(()=>{
  const g=window as any,p=g.qaStage15Probe, data=p.report(), after=p.snapshot();
  p.stop();
  const entryCritical=g.qaStage15Entry?.finish()??null;
  delete g.qaStage15Probe;
  delete g.qaStage15Entry;
  return {...data,after,shopReadyToClickMs:g.qaStage15ShopReadyAt===undefined?null:data.clickAt-g.qaStage15ShopReadyAt,
   entryCritical};
 });
 return {measurement,entryCritical:entryCritical?summarizeEntryCritical(entryCritical):null};
}
