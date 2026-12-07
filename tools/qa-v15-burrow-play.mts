import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import type {Page} from '@playwright/test';
import {writeArchive} from '../src/persistence/archive';
import type {World} from '../src/simulation/world';

/** Ground units and their cooldowns use the normal world update before and after import. */
export function burrowFixture(w:World) {
 w.entities.clear();w.pods=[];w.expedition.ledger=[];w.expedition.zerglingPairs=[];
 for(const group of w.expedition.building!.groups)group.enabled=false;
 w.expedition.familySlots=['roach','baneling','infestor','lurker'];
 const start={x:w.anchor.x,z:w.anchor.z};
 for(const [index,family] of w.expedition.familySlots.entries()){
  w.expedition.tech['unlock.'+family]=1;
  const p=w.freePosition(family,{x:start.x+(index-1.5)*1.6,z:start.z},0,4)??start;
  const u=w.addFamilyMember(family,p,1);
  if(family==='roach')u.hp=u.maxHp*.25;
 }
 for(let i=0;i<150;i++){
  w.step();
  if(w.allies().filter(u=>u.burrowTactic?.phase==='burrowed').length>=2)break;
 }
 const roster=w.allies(),baneling=roster.find(u=>u.unitType==='baneling')!;
 const roach=roster.find(u=>u.unitType==='roach')!,infestor=roster.find(u=>u.unitType==='infestor')!;
 assert.equal(roach.burrowTactic?.phase,'burrowed');assert.equal(baneling.burrowTactic?.phase,'burrowed');
 // Place a legal cluster outside infection range and inside tunnelling range.
 const angles=Array.from({length:16},(_,n)=>n*Math.PI/8);
 const heading=angles.find(a=>{
  const point={x:infestor.x+Math.cos(a)*10,z:infestor.z+Math.sin(a)*10};
  return w.terrain!.walkLine(infestor,point,infestor.unitRadius)&&w.terrain!.lineOfFire(infestor,point);
 });
 assert.notEqual(heading,undefined,'cluster path');
 for(const lateral of [0,-.9,.9]){
  const a=heading!,x=infestor.x+Math.cos(a)*10-Math.sin(a)*lateral,z=infestor.z+Math.sin(a)*10+Math.cos(a)*lateral;
  const e=w.addUnit('roach','zerg',x,z);e.stoppedUntil=w.time+9;
 }
 const contact=w.addUnit('zergling','zerg',baneling.x+.7,baneling.z);
 contact.stoppedUntil=w.time+2;
 // The second group crosses the spine line of an already deployed lurker.
 const lurker=roster.find(u=>u.unitType==='lurker')!;
 lurker.nativeMode=lurker.desiredNativeMode='lurker_burrowed';
 lurker.nativeModeUntil=undefined; lurker.cloaked=true;
 lurker.autoMode={mode:'lurker_burrowed',since:w.time};w.refreshStats(lurker);
 const line=[2,5,7.8],crossing=angles.map(a=>a+heading!+Math.PI).map(a=>line.map(d=>({
  x:lurker.x+Math.cos(a)*d-Math.sin(a)*2,z:lurker.z+Math.sin(a)*d+Math.cos(a)*2
 }))).find(points=>points.every(p=>w.terrain!.walkLine(lurker,p,lurker.unitRadius)&&w.terrain!.lineOfFire(lurker,p)));
 assert.ok(crossing,'walkable spine line');
 for(const p of crossing){const e=w.addUnit('roach','zerg',p.x,p.z);e.stoppedUntil=w.time+7;}
 const raw=Buffer.from(writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun(),equipment:w.starship.account},1796609000000));
 return {raw,sha256:createHash('sha256').update(raw).digest('hex'),stage:w.stage,tick:w.tick,phase:w.phase,parties:w.entities.size};
}

export async function watchBurrowClips(page:Page) {
 await page.evaluate(()=>{
  const g=window as any,seen:Record<string,string[]>={},actions:Record<string,number>={};
  const undergroundIdle:Record<string,{first:number;last:number;loop:boolean}>={};
  let hp:number|undefined,relocationShot:number|undefined,ambushSeen=false,entered=false;
  g.qaBurrowBattle={clips:seen,actions,undergroundIdle};
  const sample=()=>{
   const w=g.qaWorld,view=g.qaView;
   if(w.phase!=='battle'){
    if(!entered)requestAnimationFrame(sample);
    return;
   }
   entered=true;
   for(const u of w.allies()){
    const phase=u.burrowTactic?.phase;
    if(u.unitType==='roach'){
     if(phase==='burrowed'&&hp!==undefined&&u.hp>hp)actions.healed??=w.tick;
     hp=u.hp;
    }else if(u.unitType==='baneling'){
     if(phase==='burrowed')ambushSeen=true;
     if(ambushSeen&&u.shotSequence>0&&u.recoveryUntil>w.time)actions.ambush??=w.tick;
    }else if(u.unitType==='infestor'){
     if(phase==='burrowed'&&u.action==='move')actions.undergroundMove??=w.tick;
     if(!phase&&u.zergSix?.cast?.kind==='infection')actions.cast??=w.tick;
    }else if(u.unitType==='lurker'){
     if(phase==='relocating'&&u.action==='move'){
      actions.relocated??=w.tick;relocationShot??=u.shotSequence;
     }
     if(relocationShot!==undefined&&u.shotSequence>relocationShot)actions.lurkerShot??=w.tick;
    }
    const pose=view.animationStates.get(u.id)?.sampled,model=view.gpu.get(u.unitType);
    const clip=pose&&model?.actions[pose.action]?.name;
    if(!clip)continue;
    if(phase==='burrowed'&&clip==='Stand Burrow'){
     const idle=undergroundIdle[u.unitType]??={first:pose.seconds,last:pose.seconds,loop:!pose.once};
     idle.last=pose.seconds;idle.loop&&=!pose.once;
    }
    const clips=seen[u.unitType]??=[];
    if(!clips.includes(clip))clips.push(clip);
   }
   if(w.phase==='battle'&&w.time<18)requestAnimationFrame(sample);
  };
  sample();
 });
}
