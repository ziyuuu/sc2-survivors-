import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario} from '../preview/protoss-psionic-20261126/scenarios';
import {PSIONIC_CARDS,type PsionicId} from '../src/data/protoss-psionic';
import {PROTOSS_SIX,protossProfiles} from '../src/data/protoss-six';
import {productionRecipe} from '../src/data/expedition-buildings';
import {localCrystal} from '../src/simulation/combat/psionic-state';
import {nativeHit,payBlood,power,shield} from '../src/simulation/combat/psionic-effects';
import {psionicTick} from '../src/simulation/combat/psionic-spells';
import {member,rank,validatePsionic} from '../src/simulation/combat/psionic-state';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {World} from '../src/simulation/world';

const field=(card:PsionicId,level=1,unit='')=>scenario({id:card,rank:level,cargo:'solo'},unit).world;
test('nova leads a mobile pack into the front line and gets a second legal cast after its eight-second cooldown',()=>{
 const w=field('PSI-W01',0,'disruptor'),gun=w.allies()[0];
 const front=Math.min(...[...w.entities.values()].filter(e=>e.team==='enemy').map(e=>e.z));
 w.step();const mark={...member(gun).nova!};
 assert.ok(mark.z<front&&mark.z>0);
 w.advance(.25);const first=w.expedition.psionic!.actions.find(a=>a.kind==='nova')!;
 assert.equal(first.z,mark.z);assert.equal(first.amount,100);assert.equal(first.radius,1.5);
 assert.ok(Math.abs(gun.abilityReady!-w.time-8)<1e-8);
 w.advance(11);
 const impacts=w.expedition.psionic!.log.filter(e=>e.id==='nova-impact');
 assert.equal(impacts.length,2);assert.ok(impacts[0].hits!>=4&&impacts[1].hits!>=1);
 assert.ok(Math.abs(impacts[1].at-impacts[0].at-8.25)<=1/60+1e-8);
});
test('two Disruptors split equally valuable targets during windup and never cast into an empty air-only lane',()=>{
 const {world:w}=scenario({id:'PSI-W01',rank:0,cargo:'air'},'disruptor');
 const first=w.allies()[0],second=w.addFamilyMember('disruptor',{x:.1,z:0});
 w.advance(.5);assert.equal(first.psi?.nova,undefined);assert.equal(second.psi?.nova,undefined);
 assert.ok(!(first.abilityReady!>0)&&!(second.abilityReady!>0));
 for(const x of [-3,3]){const e=w.addUnit('roach','zerg',x,5);e.stoppedUntil=w.time+20;}
 w.advance(.15);
 const left=member(first).nova!,right=member(second).nova!;
 assert.ok(left&&right&&left.x*right.x<0);
});

test('campaign scarabs start full, fire at weapon cadence and keep unfinished rounds through movement and restore',()=>{
 const {world:w}=scenario({id:'PSI-W01',rank:0,cargo:'boss'},'reaver');
 const [gun]=w.allies(),target=[...w.entities.values()].find(e=>e.team==='enemy')!;
 target.x=0;target.z=7;target.stoppedUntil=999;target.hp=target.maxHp=1e6;
 target.flying=true;gun.facing=gun.attackFacing=0;
 w.advance(8);assert.equal(gun.psi?.ammo,5);assert.equal(gun.psi?.reload,undefined);
 target.flying=false;
 const shots:number[]=[];
 for(let tick=0;tick<16*60;tick++){
  const previous=gun.shotSequence??0;w.step();
  if((gun.shotSequence??0)>previous)shots.push(w.tick);
 }
 assert.deepEqual(shots.slice(1,6).map((t,i)=>t-shots[i]),[86,86,86,86,86]);
 assert.equal(gun.psi?.ammo,0);
 target.flying=true;assert.ok(w.issueMove({x:0,z:-9}));
 const snapshot=w.captureRun(),stock=gun.psi!,due=stock.reload!;
 assert.ok(due>w.time&&due<=w.time+8/1.4);
 const trace=()=>{
  const seen:number[]=[];const body=w.entities.get(gun.id)!;
  for(let i=0;i<32*60;i++){const before=body.psi!.ammo;w.step();if(body.psi!.ammo!==before)seen.push(w.tick);}
  assert.equal(body.psi!.ammo,5);assert.equal(body.psi!.reload,undefined);
  return seen;
 };
 const restocked=trace();
 assert.equal(restocked[0],Math.ceil(due*60-1e-8));
 assert.ok(restocked.slice(1).every((t,i)=>Math.abs(t-restocked[i]-8/1.4*60)<1));
 w.restoreRun(readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:snapshot})).bundle.run!);
 w.paused=false;assert.deepEqual(trace(),restocked);
 // A previously saved partial magazine and its existing due time must survive the rule change.
 const old=snapshot.state.entities.get(gun.id)!;old.psi!.ammo=2;old.psi!.reload=snapshot.state.time+1;old.attackPeriod=3.2;
 w.restoreRun(snapshot);w.paused=false;w.advance(.5);assert.equal(w.entities.get(gun.id)!.psi!.ammo,2);
 w.advance(.5);assert.equal(w.entities.get(gun.id)!.psi!.ammo,3);
});

test('45 purchasable identities and six independent, paid native profiles',()=>{
 assert.deepEqual(['W','G','B','P','N','O'].map(k=>PSIONIC_CARDS.filter(c=>c.short[0]===k).length),[9,9,9,6,9,3]);
 assert.equal(PSIONIC_CARDS.flatMap(c=>c.tiers).length,135);
 for(const f of PROTOSS_SIX){const u=protossProfiles[f];assert.equal(u.minerals,productionRecipe(f).mineralCost);assert.equal(u.gas,productionRecipe(f).gasCost);}
});
test('crystal waits for last input, stays at cast point, and expires after its thirtieth pulse',()=>{
 const w=field('PSI-G01'),u=w.allies()[0];w.battlefieldPointerHeld=true;w.advance(.3);
 assert.equal(w.expedition.psionic!.crystal,undefined);
 w.battlefieldPointerHeld=false;w.battlefieldCursorUntil=w.time+.08;w.advance(.05);assert.equal(w.expedition.psionic!.crystal,undefined);
 w.advance(.1);const c=w.expedition.psionic!.crystal!;assert.ok(c);
 const fixed={x:c.x,z:c.z};assert.ok(w.issueMove({x:0,z:-10}));w.battlefieldPointerHeld=true;w.advance(.2);
 assert.deepEqual({x:c.x,z:c.z},fixed);u.x=c.x;u.z=c.z;u.shield=0;c.next=c.until;w.time=c.until;
 psionicTick(w);assert.ok(u.shield>0);assert.equal(w.expedition.psionic!.crystal,undefined);
});
test('overload pays actual life once per window and grants full power at one protected HP',()=>{
 const w=field('PSI-G02');applyPsionic(w,'PSI-N08');const u=w.allies()[0];u.maxHp=100;u.hp=3;u.shield=5;
 const boost=power(w,u);assert.ok(boost>1);assert.equal(u.hp,1);assert.equal(u.shield,5);
 assert.equal(power(w,u),boost);w.time+=1.1;assert.equal(power(w,u),boost);assert.equal(u.hp,1);assert.equal(member(u).crystals,.6);
 assert.deepEqual(w.expedition.psionic!.log.filter(p=>p.id==='G02').map(p=>p.amount),[2,0]);
 const v=field('PSI-P02'),caster=v.allies()[0];caster.maxHp=100;caster.hp=3;caster.shield=5;payBlood(v,caster,6,'P02');assert.equal(caster.hp,0);
});
test('personal overshield uses true excess and survives archive round trip',()=>{
 const w=field('PSI-G05');const u=w.allies()[0];u.shield=(u.maxShield??0)-2;shield(w,u,12,'test');assert.ok(member(u).extraShield>0);
 const expected=member(u).extraShield,run=w.captureRun();const archive=writeArchive({profile:w.permanentProfile.exportJSON(),run});
 const restored=readArchive(archive).bundle.run!;w.restoreRun(restored);assert.equal(member(w.entities.get(u.id)!).extraShield,expected);
});
test('Disruptor retreat cancels only its uncommitted windup; prepaid flight survives restore',()=>{
 for(const before of [true,false]){
  const w=field('PSI-W01',0,'disruptor'),u=w.allies()[0];
  w.advance(1/60);assert.ok(member(u).nova);w.advance(before?.20:.30);assert.ok(w.issueMove({x:0,z:-10}));w.advance(.05);
  assert.equal(member(u).nova,undefined);assert.equal(w.expedition.psionic!.actions.filter(p=>p.kind==='nova').length,before?0:1);
  if(!before){const save=w.captureRun();w.advance(2);const damage=w.stats.damage;assert.ok(damage>0);w.restoreRun(save);w.paused=false;w.advance(2);assert.equal(w.stats.damage,damage);}
 }
});
test('staged growth counts only real primary weapon rounds and resumes at the same threshold',()=>{
 const w=field('PSI-O03'),u=w.allies()[0],t=[...w.entities.values()].find(e=>e.team==='enemy')!;w.hash.rebuild(w.entities.values());member(u).count=0;
 for(let i=1;i<=48;i++){nativeHit(w,u,t,1,false,'weapon:'+i);nativeHit(w,u,t,1,false,'weapon:'+i);}
 assert.equal(member(u).count,12);assert.ok(Math.abs(power(w,u)-1.06)<1e-8);w.expedition.psionic!.active=120;assert.equal(rank(w,'O03'),2);assert.ok(Math.abs(power(w,u)-1.08)<1e-8);
});
test('pre-psionic archive retains old shop and wallet and only allocates the new branch on purchase',()=>{
 const w=new World({race:'protoss',waves:false,sandbox:true,terrain:false});w.start();const old=w.captureRun();Object.assign(old,{schema:29});const wallet={...w.wallet};w.restoreRun(old);
 assert.ok(!w.expedition.psionic);assert.deepEqual(w.wallet,wallet);assert.ok(applyPsionic(w,'PSI-W01','receipt'));assert.equal(applyPsionic(w,'PSI-W01','receipt'),false);
 assert.throws(()=>validatePsionic(w.expedition.psionic,'zerg'));w.restoreRun(w.captureRun());assert.equal(w.captureRun().state.expedition.psionic?.ranks['PSI-W01'],1);
});
test('a crystal on the previous battlefield reserves its slot through expiry',()=>{
 const w=field('PSI-G01');w.advance(.1);const c=localCrystal(w)!;assert.ok(c);
 w.stage++;psionicTick(w);assert.equal(localCrystal(w),undefined);assert.equal(w.expedition.psionic!.crystal,c);
 w.time=c.until;psionicTick(w);assert.equal(w.expedition.psionic!.crystal,undefined);
});
test('orange maturity starts at receipt and personal shield bonuses follow their source',()=>{
 const w=field('PSI-W02');const s=w.expedition.psionic!;s.active=300;assert.ok(applyPsionic(w,'PSI-O03'));
 const [source]=w.allies(),receiver=w.addFamilyMember('sentry',{x:2,z:1});member(source).count=36;
 receiver.shield=0;assert.equal(rank(w,'O03'),1);assert.ok(Math.abs(shield(w,receiver,10,'N02',source)-11.2)<1e-8);
 s.active+=120;assert.equal(rank(w,'O03'),2);receiver.shield=0;assert.equal(shield(w,receiver,10,'natural',source),10);
});

test('maturity II quantum blades keep contact slots and routes across an exported three-orange checkpoint',()=>{
 const w=field('PSI-O01',2);
 assert.ok(applyPsionic(w,'PSI-O02'));assert.ok(applyPsionic(w,'PSI-O03'));
 assert.deepEqual([rank(w,'O01'),rank(w,'O02'),rank(w,'O03')],[2,1,1]);
 w.advance(1);
 const snapshot=w.captureRun(),nav=snapshot.state.expedition.psionic!.navigation;
 assert.ok(nav&&nav.contacts.reservations.length>0);
 const run=readArchive(writeArchive({profile:w.permanentProfile.exportJSON(),run:snapshot})).bundle.run!;
 const trace=()=>{const frames=[];for(let i=0;i<240;i++){w.step();frames.push([...w.entities.values()].map(e=>[e.id,e.x,e.z,e.attackTarget,e.shotSequence,e.hp,e.shield]));}return {frames,events:structuredClone(w.expedition.psionic!.log)};};
 const expected=trace();w.restoreRun(run);w.paused=false;assert.deepEqual(trace(),expected);
 const broken=structuredClone(run);broken.state.expedition.psionic!.navigation!.contacts.reservations[0].point.x=NaN;
 assert.throws(()=>w.restoreRun(broken),/路线/);
 delete run.state.expedition.psionic!.navigation;assert.doesNotThrow(()=>w.restoreRun(run));w.paused=false;w.advance(.2);
});
