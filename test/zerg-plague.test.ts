import test from 'node:test';
import assert from 'node:assert/strict';
import {plagueScenario} from '../preview/zerg-plague-20261124/scenarios';
import {readOption} from '../preview/zerg-plague-20261124/options';
import {grant,list,spread,leech,reference} from '../src/simulation/combat/plague-ledger';
import {plagueDefense,plagueHit,finishPlagueRounds,tickPlague,packet} from '../src/simulation/combat/plague-combat';
import {revivePlagueQueen,tickPlagueOrange} from '../src/simulation/combat/plague-orange';
import {giveEquipmentBarrier} from '../src/simulation/starship/defense';
import {applyPlague} from '../src/simulation/progression/plague-acquisition';
import {member,ref,rank,param,validatePlague} from '../src/simulation/combat/plague-state';
import {plagueWeapon} from '../src/data/zerg-plague';
import {World} from '../src/simulation/world';
import {applyEvolution} from '../src/simulation/progression/evolution-acquisition';
import {RUN_SCHEMA} from '../src/simulation/persistence/run-snapshot';
import {readArchive,writeArchive} from '../src/persistence/archive';

test('a schema 28 evolution run can resume, buy its first plague card and round-trip the new save',()=>{
 const w=new World({race:'zerg',seed:251124,sandbox:true,terrain:false,waves:false,obstacles:[]});
 assert.ok(w.start());
 assert.ok(applyEvolution(w,'EVO-W01','legacy-evolution'));
 const legacy=w.captureRun();
 Object.assign(legacy,{schema:28});
 const archive=(run:typeof legacy)=>writeArchive({profile:w.permanentProfile.exportJSON(),run});
 const imported=readArchive(archive(legacy)).bundle.run!;
 assert.equal(imported.schema,RUN_SCHEMA);
 assert.deepEqual(structuredClone(imported.state.expedition.build),legacy.state.expedition.build);
 w.restoreRun(legacy);
 assert.equal(legacy.schema,28);
 assert.equal(w.expedition.evolution?.ranks['EVO-W01'],1);
 assert.equal(w.expedition.plague,undefined);
 assert.ok(applyPlague(w,'ZPL-W02','first-plague'));
 const updated=w.captureRun();
 const restored=readArchive(archive(updated)).bundle.run!;
 w.restoreRun(restored);
 assert.equal(w.expedition.evolution?.ranks['EVO-W01'],1);
 assert.equal(restored.state.expedition.plague?.ranks['ZPL-W02'],1);
 assert.deepEqual({...w.expedition.build?.counts},{'zerg-evolution':1,'zerg-plague':1});
 Object.assign(updated,{schema:28});
 assert.throws(()=>readArchive(archive(updated)),/瘟疫/);
 assert.throws(()=>w.restoreRun(updated),/瘟疫/);
});

test('the firing weapon separates hydra claws, spines and the three queen weapons',()=>{
 assert.equal(plagueWeapon('hydralisk',undefined,true).melee,'fast');
 assert.equal(plagueWeapon('hydralisk',undefined,false).spine,true);
 assert.equal(plagueWeapon('queen','Talons',false).melee,'scythe');
 assert.equal(plagueWeapon('queen','TalonsMissile',false).physical,true);
 assert.equal(plagueWeapon('queen','AcidSpines',false).venom,'infective');
 for(const unit of ['hydralisk','aberration','mutalisk','corruptor','brood_lord','swarm_host'])
  assert.equal(plagueWeapon(unit,undefined,false).venom,undefined);
});

test('three venom cards coexist, with distinct actual debuffs and DOT durations per weapon',()=>{
 const {world:w}=plagueScenario({id:'ZPL-W05',cargo:'mixed',rank:3});
 const observed=new Map<string,string>();
 for(let frame=0;frame<1200;frame++){
  w.step();
  for(const entries of Object.values(w.expedition.plague!.hosts))for(const e of entries){
   const unit=w.entities.get(e.source.id)!;
   observed.set(unit.unitType+'/'+e.card,(e.stat??'dot')+'/'+e.duration);
   if(!e.stat)assert.ok(Math.abs(e.amount*e.duration/60/e.power-4*param(w.expedition.plague!,'W05','tickA'))<1e-8);
  }
  if(frame===360){w.restoreRun(w.captureRun());w.paused=false;}
 }
 for(const [unit,debuffs,seconds] of [
  ['roach',['armor','move'],4],['baneling',['attack','healing'],2],['infestor',['healing','attack'],6]
 ] as const){
  assert.equal(observed.get(unit+'/W03'),debuffs[0]+'/240');
  assert.equal(observed.get(unit+'/W04'),debuffs[1]+'/240');
  assert.equal(observed.get(unit+'/W05'),'dot/'+seconds*60);
 }
 const {world:spines}=plagueScenario({id:'ZPL-W05',rank:3,cargo:'spine'});
 spines.advance(10);
 assert.ok(spines.stats.damage>0);
 assert.equal(spines.expedition.plague!.totals.W05,undefined);
});

test('native main-target attacks carry the expected poison through the actual combat routes',()=>{
 for(const [family,air,expected] of [
  ['roach',false,'blight'],['ravager',false,'blight'],['devourer',false,'blight'],
  ['infestor',false,'spore-rot'],['viper',false,'spore-rot'],['queen',true,'spore-rot'],
  ['queen',false,undefined],['baneling',false,'blister'],['hydralisk',false,undefined],
  ['baneling.2',false,'blister'],
 ] as const){
  const {w}=fixture('W05','solo');
  const unit=family==='baneling.2'?'baneling':family;
  w.entities.clear();w.expedition.ledger=[];w.expedition.familySlots=[unit];
  w.expedition.tech['unlock.'+unit]=1;
  const u=w.addFamilyMember(unit,{x:0,z:0},5);
  if(family==='baneling.2'){u.eliteId='baneling.2';w.refreshStats(u);}
  const t=w.addUnit(air?'mutalisk':'roach','zerg',0,unit==='baneling'?1.1:3.6);
  t.hp=t.maxHp=1e7;t.weaponDamage=0;t.stoppedUntil=100;
  w.hash.rebuild(w.entities.values());
  w.advance(20);
  const hits=w.expedition.plague!.receipts.filter(e=>e.card==='W05'&&e.type==='apply');
  assert.ok(w.stats.damage>0,family+' fired');
  if(expected){assert.ok(hits.length,family+' did not deliver its venom');assert.ok(hits.every(e=>e.fluid===expected),family);}
  else assert.equal(hits.length,0,family);
 }
});

test('piercing inhibition is shared by three weapons and survives a save with travelling ground spines',()=>{
 for(const cargo of ['solo','lurker','queen-spine']){
  const {world:w}=plagueScenario({id:'ZPL-W09',rank:3,cargo});
  let saved=false;
  for(let i=0;i<900;i++){
   w.step();
   if(!saved&&cargo==='lurker'&&w.expedition.weaponAreas.some(a=>a.plagueSource&&!a.hits.includes(a.primaryTargetId!))){
    w.restoreRun(w.captureRun());w.paused=false;saved=true;
   }
  }
  const pins=w.expedition.plague!.receipts.filter(r=>r.card==='W09');
  assert.ok(pins.length,cargo);
  assert.ok(pins.every(r=>r.fluid==='pin'));
  if(cargo==='lurker')assert.ok(saved);
 }
 assert.equal(plagueWeapon('queen','AcidSpines',false).spine,false);
 assert.equal(plagueWeapon('hydralisk',undefined,true).spine,false);
});

function fixture(id='W05',cargo='five'){
 const {world:w}=plagueScenario(readOption(new URLSearchParams({card:'ZPL-'+id,rank:'3',cargo})));
 tickPlague(w);
 const s=w.expedition.plague!,allies=w.allies(),u=allies[0],t=[...w.entities.values()].find(x=>x.owner==='zerg')!;
 return {w,s,allies,u,t};
}
test('five native carriers retain individual tick deadlines through refresh and restore',()=>{
 const {w,s,allies,t}=fixture();
 for(const u of allies)grant(w,u,t,'W05','blight',undefined,20,4,100);
 assert.equal(list(s,t.id).length,5);
 const first=Math.round(60*param(s,'W05','firstTickS'));
 for(let i=0;i<first-5;i++)tickPlague(w);
 const deadlines=list(s,t.id).map(e=>e.next);
 grant(w,allies[0],t,'W05','blight',undefined,20,4,100);
 assert.deepEqual(list(s,t.id).map(e=>e.next),deadlines);
 const save=w.captureRun(),before=t.hp;
 for(let i=0;i<5;i++)tickPlague(w);
 const after=t.hp;assert.ok(before>after);
 assert.equal(s.receipts.filter(r=>r.type==='tick').length,5);
 w.restoreRun(save);for(let i=0;i<5;i++)tickPlague(w);
 assert.equal(w.entities.get(t.id)!.hp,after);
});
test('one lineage can occupy at most four targets and copies retain the source deadline',()=>{
 const {w,s,u,t}=fixture('B01');
 const e=grant(w,u,t,'W05','blight',undefined,20,4,100)!;
 const sent=spread(w,t,e,'B01',15,20,.5);
 assert.equal(sent,3);assert.equal(spread(w,t,e,'B01',15,20,.5),0);
 const hosts=Object.values(s.hosts).flat().filter(v=>v.line===e.line);
 assert.equal(hosts.length,4);assert.ok(hosts.every(v=>v.end===e.end&&v.next===e.next));
 assert.equal(hosts.filter(v=>v.copy&&v.scale===.5).length,3);
});
test('per-host capacity is separate for timed damage and quantitative debuffs',()=>{
 const {w,s,u,t}=fixture();
 for(let i=0;i<36;i++){
  grant(w,u,t,'W05','blight',undefined,1,4,10,'dot'+i);
  grant(w,u,t,'W03','etch','armor',.02,4,10,'etch'+i);
 }
 assert.equal(list(s,t.id).filter(e=>e.stat).length,32);
 assert.equal(list(s,t.id).filter(e=>!e.stat).length,24);
 validatePlague(s,'zerg');
 const broken=structuredClone(s);broken.hosts[t.id].push({...broken.hosts[t.id][0]});
 assert.throws(()=>validatePlague(broken,'zerg'));
});
test('weak genes retain distinct armor, attack and movement entries',()=>{
 const {w,s,u,t}=fixture('P02');
 for(const stat of ['armor','attack','move'] as const)grant(w,u,t,'P02','weak-gene',stat,.25,6,100);
 assert.deepEqual(list(s,t.id).map(e=>e.stat).sort(),['armor','attack','move']);
});
test('shared leech capacity is based on actual restored life and fog spends a barrier before life',()=>{
 const {w,s,u,t}=fixture('N03');
 u.hp=u.maxHp*.1;const hp=u.hp;
 leech(w,u,t,100000,false);
 assert.ok(Math.abs(u.hp-hp-u.maxHp*.04)<1e-7);
 applyPlague(w,'ZPL-G01');
 for(let i=0;i<4;i++)leech(w,u,t,100000,true);
 const cap=param(s,'G01','personalCapHPerSecond');
 assert.ok(cap>.04);assert.ok(Math.abs(u.hp-hp-u.maxHp*cap)<1e-7);
 const filled=u.hp;leech(w,u,t,100000,false);assert.equal(u.hp,filled);
 s.tick+=60;leech(w,u,t,100000,false);assert.ok(Math.abs(u.hp-filled-u.maxHp*cap)<1e-7);
 giveEquipmentBarrier(w,t,'test-fog',100,4);const before=t.hp;
 assert.equal(packet(w,t,30,u.id,true,true),0);assert.equal(t.hp,before);
});
test('controlled enemy settles original kill and corpse blast once, including a mid-control reload',()=>{
 const {w,s,u,t}=fixture('P03');s.rng['P03/native']=1972;
 // Find a successful value for the same RNG used by the weapon processor.
 while(((Math.imul(s.rng['P03/native'],1664525)+1013904223)>>>0)/4294967296>=.07)s.rng['P03/native']++;
 s.pendingMind.push({origin:{member:member(u),source:ref(u),target:ref(t),round:1,power:100,melee:null,spine:true,physical:true},direct:80});finishPlagueRounds(w);
 assert.equal(t.owner,'terran');assert.equal(w.stats.kills,0);const kept=t.hp;w.refreshStats(t);assert.equal(t.hp,kept);
 w.restoreRun(w.captureRun());const restored=w.entities.get(t.id)!,a=w.expedition.plague!;
 const cutoff=a.converted[t.id].end;
 while(a.tick<cutoff)tickPlague(w);
 assert.equal(restored.owner,'zerg');assert.equal(restored.hp,0);assert.equal(w.stats.kills,1);
 assert.equal(a.receipts.filter(r=>r.card==='P03'&&r.type==='burst').length,1);
 w.expireUnit(restored);assert.equal(w.stats.kills,1);
});
test('an expired loan vests once, and consuming a debuff early vests nothing',()=>{
 const {w,s,u,t}=fixture('O02');
 const e=grant(w,u,t,'W03','etch','armor',.2,2,100)!;
 const l=s.leases.find(l=>l.entry===e.id)!;assert.ok(l.amount>0);
 delete s.hosts[t.id];tickPlagueOrange(w);assert.equal(s.permanent[member(u)],undefined);
 grant(w,u,t,'W03','etch','armor',.2,2,100);s.tick+=120;tickPlagueOrange(w);
 const kept=s.permanent[member(u)].armor!;assert.ok(kept>0&&kept<=.01);
 tickPlagueOrange(w);assert.equal(s.permanent[member(u)].armor,kept);
});
test('a paid mother revival waits for the next stage across a three-orange save',()=>{
 const {w,s}=fixture('O01');const first=w.entities.get(s.queen!)!;
 assert.ok(first.plagueQueen);assert.equal(rank(s,'O01'),3);
 assert.ok(applyPlague(w,'ZPL-O02'));assert.ok(applyPlague(w,'ZPL-O03'));
 w.expireUnit(first);tickPlagueOrange(w);assert.equal(s.queen,undefined);
 w.phase='reward';w.wallet.minerals=10000;w.wallet.gas=10000;
 assert.equal(revivePlagueQueen(w),true);assert.equal(revivePlagueQueen(w),false);
 w.restoreRun(w.captureRun());w.paused=false;
 const restored=w.expedition.plague!;
 tickPlagueOrange(w);assert.equal(restored.queen,undefined);
 w.stage++;tickPlague(w);assert.ok(restored.queen&&restored.queen!==first.id);
});

test('one wound prepays remaining ticks, reopens once, and leeches only actual natural or prepaid damage',()=>{
 const {w,s,u,t}=fixture('W05','solo');
 for(const id of ['ZPL-G03','ZPL-P01','ZPL-G01'] as const)for(let i=0;i<3;i++)applyPlague(w,id);
 applyPlague(w,'ZPL-N02');applyPlague(w,'ZPL-N03');
 t.hp=t.maxHp=4000;t.armor=0;u.maxHp=2000;u.hp=500;
 s.rng['P01/beat']=1800; // The next draw exceeds the tier-III black-gold chance.
 const wound=grant(w,u,t,'W05','blight',undefined,20,4,100)!;
 const leechRatio=param(s,'G01','lifeSteal')+param(s,'N03','dot');
 for(let i=0;i<60;i++)tickPlague(w);assert.equal(t.hp,3980);assert.ok(Math.abs(u.hp-500-20*leechRatio)<1e-7);
 s.rng['G03/native']=0;s.rng['N02/reopen']=0;
 u.shotSequence=1;u.plagueOrigin={source:ref(u),target:ref(t),round:1,power:100,member:member(u),physical:false,spine:false,melee:null};
 plagueHit(w,u,t,0,1,100);assert.equal(t.hp,3920);assert.equal(wound.depth,1);
 s.rng['P01/beat']=0;
 const black=t.maxHp*param(s,'P01','targetMaxHp');
 for(let i=0;i<60;i++)tickPlague(w);assert.equal(t.hp,3920-black);
 const blackHeal=Math.min(black*leechRatio,u.maxHp*param(s,'G01','personalCapHPerSecond'));
 assert.ok(Math.abs(u.hp-500-80*leechRatio-blackHeal)<1e-6);
 const recurrent=20*(1+param(s,'N02','step'));
 for(let i=0;i<60;i++)tickPlague(w);assert.equal(t.hp,3920-black-recurrent);
 assert.deepEqual(s.receipts.filter(r=>r.type==='tick').map(r=>r.value),[20,black,recurrent]);
});

test('borrow uses the post-amplification marginal loss and respects equipped armor below five',()=>{
 const {w,s,u,t}=fixture('N04');applyPlague(w,'ZPL-B03');u.armor=1;
 assert.equal(reference(u,'armor'),1);u.armor=0;assert.equal(reference(u,'armor'),5);
 grant(w,u,t,'W03','etch','armor',.2,4,100);
 const first=s.leases.length;grant(w,u,t,'W03','etch','armor',.2,4,100);
 assert.equal(s.leases.length,first);
});
test('a newly shed shield reports a genuine break to the initiating hit',()=>{
 const {w,s,u,t}=fixture('P06');grant(w,u,t,'W03','etch','armor',.2,4,100);
 let breaks=0;const n=plagueDefense(w,u,t,u.maxHp*.5,()=>{breaks++;});
 assert.equal(breaks,1);assert.ok(Math.abs(u.maxHp*.3-n)<1e-7);
 assert.equal(plagueDefense(w,u,t,1,()=>{breaks++;}),1);assert.equal(breaks,1);
});

test('black-gold ticks use the source ceiling for the actual target class and card rank',()=>{
 for(const tier of [1,2,3])for(const kind of ['normal','elite','boss','lord'] as const){
  const {w,s,u,t}=fixture('W05','solo');
  for(let i=0;i<tier;i++)applyPlague(w,'ZPL-P01');
  if(kind!=='normal')t.enemyTier=kind;
  t.hp=t.maxHp=100000;t.armor=0;s.rng['P01/beat']=0;
  grant(w,u,t,'W05','blight',undefined,1,4,10);
  const before=t.hp;for(let i=0;i<60;i++)tickPlague(w);
  const cap=param(s,'P01',kind==='boss'||kind==='lord'?'bossCapA':'normalCapA');
  assert.equal(before-t.hp,10*cap,kind+' tier '+tier);
 }
});

test('the mother distributes only actual healing up to each ally’s own tiered ceiling',()=>{
 const {w,s,allies}=fixture('O01');const patient=allies.find(u=>u.id!==s.queen)!;
 for(const stage of [1,2,3]){
  s.active=(stage-1)*7200;s.tick+=60-s.tick%60;
  patient.hp=patient.maxHp*.25;s.share=patient.maxHp*8;
  const before=patient.hp;tickPlagueOrange(w);
  assert.ok(Math.abs(patient.hp-before-patient.maxHp*param(s,'O01','healCapHPerSecond'))<1e-6);
  const paid=patient.hp;tickPlagueOrange(w);assert.equal(patient.hp,paid);
 }
});

test('natural fever transmits at its own card radius and uses one cooldown per source',()=>{
 const {w,s,u,t}=fixture('W05','solo');applyPlague(w,'ZPL-B01');
 const radius=param(s,'B01','radius');
 const recipients=[-1,1].map(dir=>w.addUnit('roach','zerg',t.x+dir*(radius-.25),t.z));
 const far=w.addUnit('roach','zerg',t.x,t.z+radius+1);
 w.hash.rebuild(w.entities.values());s.rng['B01/spread']=1972;
 grant(w,u,t,'W05','blight',undefined,25,4,100);
 for(let i=0;i<Math.round(60*param(s,'W05','firstTickS'));i++)tickPlague(w);
 for(const recipient of recipients){
  const copy=list(s,recipient.id).find(e=>e.copy);
  assert.ok(copy);assert.equal(copy.scale,param(s,'B01','fraction'));
 }
 assert.equal(list(s,far.id).length,0);
 assert.equal(s.cd['B01/'+member(u)]-s.tick,Math.round(param(s,'B01','cd')*60));
});

test('wound ranks change the first beat while preserving all four once-per-second payments',()=>{
 for(const rank of [1,2,3] as const){
  const {world:w}=plagueScenario({id:'ZPL-W05',rank,cargo:'solo'});tickPlague(w);
  const s=w.expedition.plague!,u=w.allies()[0],t=[...w.entities.values()].find(u=>u.owner==='zerg')!;
  const begin=s.tick,first=Math.round(60*param(s,'W05','firstTickS'));
  grant(w,u,t,'W05','blight',undefined,20,4,100);
  for(let frame=0;frame<260;frame++)tickPlague(w);
  assert.deepEqual(s.receipts.filter(r=>r.type==='tick').map(r=>r.tick-begin),[first,first+60,first+120,first+180]);
 }
});
