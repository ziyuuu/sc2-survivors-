import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import type {Page} from '@playwright/test';
import {readArchive} from '../src/persistence/archive';
import {bindEntryAssetStore} from './qa-v15-entry-critical-probe.mjs';
import {bindStage15Session,finishStage15PageProbe,installStage15PageProbe} from './qa-v15-stage15-runtime.mts';

type Sample={stage:number;phase:string;stageSeconds:number;readiness:{kind:string|null};pendingAssets:number};
type Special=Awaited<ReturnType<typeof finishStage15PageProbe>>;
const hash=(raw:string)=>createHash('sha256').update(raw).digest('hex');

function checkpoint(raw:string) {
 const {bundle}=readArchive(raw);
 const run=bundle.run, equipment=bundle.equipment;
 assert.ok(run&&equipment);
 const s=run.state;
 assert.ok(s.stage===14&&s.phase==='reward'&&s.rewardRound==='random');
 return {
  tick:s.tick, rng:s.rngState, shots:s.stats.shots, seed:run.config.seed, map:run.config.mapHash,
  contentPlan:run.config.contentPlan, wallet:s.wallet, families:[...s.expedition.familySlots],
  build:s.expedition.build?.main, orange:s.expedition.build?.orange, heroes:[...s.heroes],
  equipment:Object.entries(equipment.equipped.terran).map(([slot,id])=>[slot,id&&equipment.items[id]]),
  rewards:s.rewards.map(({offerId:_,...reward})=>reward),
  units:[...s.entities.values()].map(u=>[u.id,u.owner,u.unitType,u.heroId,u.eliteId,u.hp,u.shield,
   u.x,u.z,u.facing,u.action,u.nativeMode,u.pendingTarget,u.attackTarget]).sort((a,b)=>Number(a[0])-Number(b[0])),
 };
}
function firstEvents(sample:Special) {
 const {firstHit,firstHeavy,firstDraw}=sample.measurement;
 const death=sample.entryCritical?.marks.firstDeath;
 return {
  firstHit:firstHit?{tick:firstHit.tick,source:firstHit.source,target:firstHit.target,serial:firstHit.serial}:null,
  firstDeath:death?{tick:death.tick,source:death.source,kind:death.kind,unit:death.unit,
   equipmentProjection:death.equipmentProjection}:null,
  firstHeavy:firstHeavy?{tick:firstHeavy.tick,models:firstHeavy.models}:null,
  draw:firstDraw?{tick:firstDraw.tick,type:firstDraw.type,serial:firstDraw.linkedEvent?.serial??null}:null,
 };
}
function matching<T extends Record<string,unknown>>(reference:T,actual:T) {
 return Object.keys(reference).map(field=>({field,equal:isDeepStrictEqual(reference[field],actual[field])}));
}

async function priorStage15(archive:string, edition:string){
 const dir=path.dirname(archive), raw=await fs.readFile(archive,'utf8');
 const baseline=await fs.readFile(path.join(dir,'stage15-reference.json'),'utf8').catch(error=>{
  if(error.code==='ENOENT')return null;
  throw error;
 });
 if(baseline){
  const saved=JSON.parse(baseline);
  assert.equal(saved.edition,edition);
  assert.equal(saved.archiveSha256,hash(raw));
  return {archive,pathKind:'candidate-campaign-harness',from:checkpoint(raw),events:saved.events};
 }
 const log=(await fs.readFile(path.join(dir,'stage15.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
 const first=log.find(row=>row.label==='title'&&row.arm==='natural');
 const sample=log.find(row=>row.label==='stage15-window'&&row.arm==='natural');
 assert.ok(first&&sample,'Reference archive must have its matching natural-run evidence');
 assert.equal(Boolean(first?.release?.packedWorker),edition==='compact');
 assert.equal(sample?.sha256,hash(raw));
 return {archive,pathKind:'standalone-natural-transition',from:checkpoint(raw),events:firstEvents(sample)};
}

export async function createCampaignStage15(out:string,edition:string,referenceArchive?:string) {
 const reference=referenceArchive ? await priorStage15(path.resolve(referenceArchive),edition) : null;
 let started=false,finished=false,raw:string|undefined,armSetupMs:number|undefined;
 async function saveArchive() {
  if(raw)await fs.writeFile(path.join(out,'natural-stage-14-final.json'),raw);
 }
 return {
  get active(){return started&&!finished;},
  async bind(page:Page) {
   await bindStage15Session(page,false);
   await bindEntryAssetStore(page);
  },
  async prepare(page:Page) {
   assert.ok(!started);
   const captured=await page.evaluate(()=>{
    const g=window as any,w=g.qaWorld;
    if(w.stage!==14||w.phase!=='reward'||w.rewardRound!=='random'||w.requiresPlayerDecision||w.specialStages.active)
     throw Error('The stage-14 shop is still incomplete');
    const at=performance.now();
    const archive=g.qaStage15Session.exportJSON() as string;
    g.qaNatural.prepareStage15();
    return {archive,at};
   });
   raw=captured.archive;started=true;
   await installStage15PageProbe(page,true);
   armSetupMs=await page.evaluate(at=>{
    (window as any).qaStage15ShopReadyAt=at;
    return performance.now()-at;
   },captured.at);
  },
  async sample(page:Page,state:Sample) {
   if(!started||finished||state.stage<15)return null;
   const terminal=['lost','finished','won'].includes(state.phase);
   if(!terminal&&state.stage===15){
    assert.ok(Number.isFinite(state.stageSeconds),'Stage 15 needs a real simulation clock');
    if(state.readiness.kind||state.pendingAssets||state.stageSeconds<12)return null;
    if(state.stageSeconds<42&&!await page.evaluate(()=>(window as any).qaStage15Probe.hasHeavy()))return null;
   }
   const data=await finishStage15PageProbe(page);
   finished=true;
   assert.ok(raw);
   await saveArchive();
   const actual=checkpoint(raw), events=firstEvents(data);
   const digest=hash(raw);
   await fs.writeFile(path.join(out,'stage15-reference.json'),JSON.stringify({edition,archiveSha256:digest,events},null,2));
   return {archiveSha256:digest,armSetupMs,checkpoint:actual,events,...data,reference:reference?{
    archive:reference.archive,pathKind:reference.pathKind,checkpointFields:matching(reference.from,actual),
    eventFields:matching(reference.events,events),
   }:null};
  },
  saveArchive,
 };
}
