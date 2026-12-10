import test from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {SOURCE_ABILITIES} from '../src/data/expansion-units';
import {draftContext} from '../src/simulation/expedition-economy';
import {evolutionState} from '../src/simulation/combat/evolution-state';
import {sourceDetails,tickExpeditionRecovery,tickAutoAbilities} from '../src/simulation/combat/expedition-combat';
const world=()=>{const w=new World({sandbox:true,waves:false,terrain:false,obstacles:[]});w.start();w.entities.clear();return w;};
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

test('recovery draft eligibility includes native life and shield regeneration without labeling it team support',()=>{
 const ctx=draftContext(world());for(const f of ['reaper','roach','zealot','stalker','medivac','science_vessel','queen'] as const)assert.equal(ctx.familyInfo(f).canSupport,true,f);
 assert.equal(ctx.familyInfo('marine').canSupport,false);assert.equal(ctx.familyInfo('viking').canSupport,false);
 assert.ok(!ctx.familyInfo('roach').capabilities?.includes('support'));
});
test('recovery card multiplies native regeneration once and keeps Reaper enemy-damage delay',()=>{
 const w=world(),r=w.addUnit('reaper','terran',0,0),roach=w.addUnit('roach','terran',1,0);w.expedition!.cardTotals['recovery.reaper']=.4;w.expedition!.cardTotals['recovery.roach']=.4;for(const u of [r,roach]){u.hp-=30;for(let i=0;i<4;i++)w.refreshStats(u);}
 r.lastDamagedAt=0;w.time=1;const before=r.hp;tickExpeditionRecovery(w,r,1);assert.equal(r.hp,before);w.time=10;tickExpeditionRecovery(w,r,1);close(r.hp-before,2.8*1.4);
 const previous=roach.hp;tickExpeditionRecovery(w,roach,1);close(roach.hp-previous,sourceDetails('roach').lifeRegen*1.4*1.4);
});
test('native shield recovery card restores only shields once, and a non-regenerating body gets no free HP',()=>{
 const w=world(),s=w.addUnit('stalker','terran',0,0),m=w.addUnit('marine','terran',1,0);w.expedition!.cardTotals['recovery.stalker']=.4;w.expedition!.cardTotals['recovery.marine']=.4;
 s.shield=0;s.hp-=10;m.hp-=10;w.refreshStats(s);w.refreshStats(s);w.refreshStats(m);w.time=20;s.lastDamagedAt=0;const hp=s.hp,mhp=m.hp;tickExpeditionRecovery(w,s,1);tickExpeditionRecovery(w,m,1);close(s.shield!,2.8*1.4);assert.equal(s.hp,hp);assert.equal(m.hp,mhp);
});
test('Queen recovery card scales its separate transfusion and passive regeneration each once',()=>{
 const w=world(),q=w.addUnit('queen','terran',0,0),p=w.addUnit('roach','terran',1,0);w.expedition!.cardTotals['recovery.queen']=.4;w.refreshStats(q);q.hp=50;q.energy=100;p.maxHp=1000;p.hp=1;
 tickExpeditionRecovery(w,q,1);close(q.hp-50,sourceDetails('queen').lifeRegen*1.4*1.4);tickAutoAbilities(w,q);close(p.hp-1,SOURCE_ABILITIES.transfusion.instantHealing*1.4);
});

test('natural healing keeps full and zero-rate pools stable while wounded reapers recover',()=>{
 const w=world(),full=w.addUnit('reaper','terran',0,0),wounded=w.addUnit('marine','terran',1,0);
 w.time=25;wounded.hp-=10;const oldHp=wounded.hp;
 const calls:string[]=[];
 class ObservedNumbers extends Map<string,number>{
  override get(key:string){if(key.startsWith('drop-speed:'))calls.push(key);return super.get(key);}
 }
 w.starship.numbers=new ObservedNumbers(w.starship.numbers);
 tickExpeditionRecovery(w,full,1);tickExpeditionRecovery(w,wounded,1);
 assert.equal(full.hp,full.maxHp);assert.equal(wounded.hp,oldHp);
 if(process.env.SC2_QA_FIXED_STEP_CANDIDATE==='1')assert.equal(calls.length,0,'Resolving equipment for zero effective HP is redundant');
 full.hp-=10;full.lastDamagedAt=0;const before=full.hp;
 tickExpeditionRecovery(w,full,1);close(full.hp-before,2.8);
});

test('natural regeneration at full HP can send evolution overflow to another wounded family member',()=>{
 const w=new World({race:'zerg',sandbox:true,waves:false,terrain:false,obstacles:[]});w.start();w.entities.clear();
 w.expedition.familySlots=['roach'];w.expedition.evolution=evolutionState();w.expedition.evolution.ranks['EVO-G09']=1;
 const donor=w.addFamilyMember('roach',{x:0,z:0}),patient=w.addFamilyMember('roach',{x:1,z:0});
 w.time=20;donor.hp=donor.maxHp;patient.hp-=20;
 const before=patient.hp,counted=w.stats.healed;tickExpeditionRecovery(w,donor,1);
 assert.equal(donor.hp,donor.maxHp);assert.ok(patient.hp>before);close(w.stats.healed-counted,patient.hp-before);
});
