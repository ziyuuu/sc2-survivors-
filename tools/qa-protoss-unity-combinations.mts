import assert from 'node:assert/strict';
import {scenario} from '../preview/protoss-unity-20261127/scenarios';
import {heroTrials} from '../preview/protoss-unity-20261127/options';
import {SOURCE_ABILITIES} from '../src/data/expansion-units';
import {tickAutoAbilities} from '../src/simulation/combat/expedition-combat';
import {sweepUnity} from '../src/simulation/combat/unity-beam';

for(const hero of Object.keys(heroTrials)){
 const w=scenario({id:'UNI-O01',rank:2,cargo:'hero.'+hero}).world;
 const source=w.allies().find(u=>u.heroId===hero)!;
 if(hero==='artanis')for(const u of w.allies())u.shield=0;
 for(let i=0;i<1800&&!w.expedition.unity!.echoes.some(p=>p.copied);i++)w.step();
 const e=w.expedition.unity!.echoes.find(p=>p.copied);assert.equal(e?.family,'hero/'+hero);
 assert.equal(source.modelKey,w.entities.get(e!.id)!.modelKey);
 const save=w.captureRun(),sample=()=>{
  w.paused=false;w.advance(.4);return [w.expedition.unity!.echoes.map(q=>[q.id,q.generation,q.copied]),w.heroCasts.map(c=>[c.id,c.source,c.at,c.phase])];};
 const kept=sample();w.restoreRun(save);assert.deepEqual(sample(),kept);
 console.log(hero,'copied',e!.id,'and restored');
}
{
 const w=scenario({id:'UNI-P03',rank:2,cargo:'solo'}).world,u=w.allies().find(u=>u.unitType==='high_templar')!;
 w.hash.rebuild([...w.entities.values()]);u.energy=100;u.abilityReady=0;
 tickAutoAbilities(w,u);assert.ok(Math.abs((100-u.energy)-SOURCE_ABILITIES.psiStorm.energy*.82)<1e-7);
 assert.ok(Math.abs(u.abilityReady-SOURCE_ABILITIES.psiStorm.cooldown*.82)<1e-7);
 const energy=u.energy;tickAutoAbilities(w,u);assert.equal(u.energy,energy);console.log('native storm',energy,u.abilityReady);
}
{
 const w=scenario({id:'UNI-O03',rank:2,cargo:'boss'}).world;w.entities.clear();
 const army=Array.from({length:8},(_,i)=>w.addFamilyMember('stalker',{x:(i-4)*.1,z:0}));
 for(const u of army){u.weaponDamage=125;u.attackPeriod=1;u.stoppedUntil=99;u.nextShotAt=99;}
 const t=w.addUnit('roach','zerg',0,4);t.hp=t.maxHp=10000;t.armor=0;t.stoppedUntil=99;
 w.hash.rebuild([...w.entities.values()]);sweepUnity(w);const beam=w.expedition.unity!.beam!;
 assert.ok(Math.abs(beam.width-3.96)<1e-7);assert.equal(beam.ground,850);
 w.advance(.5);const checkpoint=w.captureRun();w.advance(1.7);const impacts=w.expedition.unity!.log.filter(e=>e.id==='O03'&&e.phase==='impact'&&e.target===t.id);assert.deepEqual(impacts.map(e=>e.amount),[850]);w.restoreRun(checkpoint);const trace=()=>{w.paused=false;w.advance(10.5);return [w.entities.get(t.id)!.hp,w.expedition.unity!.beam?.hit,w.expedition.unity!.clocks.beam];};
 const kept=trace();w.restoreRun(checkpoint);assert.deepEqual(trace(),kept);console.log('colossus',beam.width,beam.ground,kept);
}
{
 const w=scenario({id:'UNI-O02',rank:2,cargo:'quartet'}).world;
 for(let tick=0;tick<1800&&w.phase==='battle';tick++)w.step();
 const s=w.expedition.unity!;assert.ok(s.serial>0);assert.ok(s.log.some(e=>e.id==='O02'));console.log('quartet',s.serial,s.phrases.length,s.spells.length);
}
{
 const w=scenario({id:'UNI-N01',rank:2,cargo:'nova'}).world;
 let spiritCast=false;for(let i=0;i<500;i++){w.step();spiritCast||=!!w.expedition.psionic?.actions.some(a=>a.talent==='unity-spirit');}
 assert.ok(spiritCast);assert.ok(w.expedition.unity!.log.some(e=>e.id==='N01'&&e.phase==='impact'));
 const ids=w.expedition.unity!.spirits.map(p=>p.id);assert.ok(ids.every(id=>!w.entities.has(id)));console.log('independent nova',ids);
}
