import {test} from 'node:test';
import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {newDoomsdayState} from '../src/simulation/combat/doomsday-state';
import {acquireDoomsdayBlueprint,reconcileDoomsdayRefits} from '../src/simulation/combat/doomsday-refits';
import {reconcileMechanicalSeats,doomsdayOrderFactor} from '../src/simulation/combat/doomsday-roster';
import {reconcileGundam} from '../src/simulation/combat/doomsday-gundam';
import {doomsdayCombat} from '../src/simulation/combat/doomsday-combat';
import {observeWorld} from '../src/simulation/observation';
import {IDENTITIES} from '../tools/backend/contracts.mjs';
import {tickDoomsdaySwords} from '../src/simulation/combat/doomsday-melee';
import {tickWeaponFlights} from '../src/simulation/combat/weapon-flight';
import {packedSeats} from '../src/ui/hud/packed-roster';
import {specialUnitName} from '../src/ui/unit-identity';

function setup(count:number) {
 const w=new World({race:'terran',sandbox:true,terrain:false,obstacles:[],waves:false,seed:1702});
 w.start(); w.entities.clear(); w.starship.enabled=false; w.missions.enabled=w.encounters.enabled=false;
 w.wallet={minerals:0,gas:0}; w.expedition.ledger=[];
 for(const group of w.expedition.building!.groups)group.enabled=false;
 w.expedition.doomsday=newDoomsdayState(); w.expedition.doomsday.ranks['M-O02']=1;
 w.expedition.familySlots=count?['thor','tank','hellion','marine','viking']:['banshee','tank','hellion','marine','viking'];
 for(let i=0;i<count;i++) {const u=w.addUnit('thor','terran',i*2,4,3);u.hp-=7;u.weaponCooldown=.65;}
 return w;
}
const gundams=(w:World)=>w.allies().filter(u=>u.temporaryKind==='doomsday-gundam');
test('Gundam damage credits eight shields and twenty life once, separating the seventy-two overkill',()=>{
 const w=setup(1),unit=reconcileGundam(w)!,target=w.addUnit('roach','zerg',0,2);
 target.hp=20;target.maxShield=target.shield=8;
 assert.ok(IDENTITIES.has('doomsday.gundam'));
 const amounts:unknown[]=[];
 observeWorld(w,(id,kind,amount,body,overkill)=>{if(kind==='damage')amounts.push([id,body?.id,amount,overkill]);});
 for(let shot=0;shot<2;shot++)w.hit(target,100,[],1,'terran',0,1,unit.id,false,false,0,false,false,false,{trueDamage:true});
 assert.equal(target.hp,0);assert.equal(target.shield,0);
 assert.deepEqual(amounts,[['doomsday.gundam',target.id,28,72]]);observeWorld(w,null);
});
for(const count of [0,1,2,5])test('direct Gundam grant with '+count+' regular Thors, full family list and idle production',()=>{
 const w=setup(count),originals=w.familyBodies('thor').map(u=>[u.id,u.hp,u.rank,u.weaponCooldown]);
 acquireDoomsdayBlueprint(w,'M-O02'); acquireDoomsdayBlueprint(w,'M-O02');reconcileMechanicalSeats(w);
 assert.equal(gundams(w).length,1);assert.equal(w.familySeatCount('thor'),count);assert.equal(w.expedition.familySlots.length,5);
 const seat=packedSeats(w).find(s=>s.key==='doomsday-gundam');
 assert.equal(seat?.unit,gundams(w)[0]);assert.equal(seat?.family,undefined);assert.equal(specialUnitName(seat!.unit!),'高达');
 assert.deepEqual(w.familyBodies('thor').map(u=>[u.id,u.hp,u.rank,u.weaponCooldown]),originals);
 assert.deepEqual(w.wallet,{minerals:0,gas:0});assert.equal(w.expedition.ledger.length,0);
 assert.equal(w.expedition.doomsday!.seats.some(s=>s.entityId===gundams(w)[0].id),false);
 assert.notEqual(doomsdayOrderFactor(w,'thor','body'),1.5);
 const snapshot=w.captureRun(); w.restoreRun(snapshot);w.restoreRun(w.captureRun());assert.equal(gundams(w).length,1);
});
test('Gundam death, saves, intermission and the exact sixty-second free return',()=>{
 const w=setup(2);const original=reconcileGundam(w)!;
 w.time=8;w.hit(original,1e9,[],1,'zerg',0,1);assert.equal(original.hp,0);
 assert.deepEqual(w.expedition.doomsday!.gundam,{returnAt:68});
 assert.equal(packedSeats(w).find(s=>s.key==='doomsday-gundam')?.regrowAt,w.tick+3600);
 w.time=68-1/60;w.restoreRun(w.captureRun());w.paused=false;reconcileDoomsdayRefits(w);assert.equal(gundams(w).length,0);
 w.time=68;w.phase='reward';reconcileDoomsdayRefits(w);assert.equal(gundams(w).length,0);
 w.phase='battle';reconcileDoomsdayRefits(w);const returned=gundams(w)[0];
 assert.ok(returned&&returned.id!==original.id);assert.equal(returned.hp,returned.maxHp);assert.equal(w.familySeatCount('thor'),2);
 acquireDoomsdayBlueprint(w,'M-O02');w.restoreRun(w.captureRun());assert.equal(gundams(w).length,1);
 assert.equal(gundams(w)[0].id,returned.id);assert.equal(w.expedition.ledger.length,0);
});
test('legacy pending, mounted and lost blueprints migrate once, preserving the regular body and its paid order',()=>{
 for(const kind of ['pending','mounted','lost']){
  const w=setup(1),s=w.expedition.doomsday!,body=w.familyBodies('thor')[0],id=body.id;
  s.blueprints={'M-O02':{family:'thor',initialized:kind!=='pending',host:kind==='mounted'?{entityId:id,bornAt:body.bornAt}:null,losses:kind==='lost'?1:0}};
  if(kind==='mounted'){doomsdayCombat(body).special='M-O02';w.refreshStats(body,true);body.hp=body.maxHp*.6;}
  w.expedition.ledger.push({id:1002,family:'thor',line:'factory',facilityIds:[],remaining:21,state:'training',podId:null,passengers:[{purpose:'body',paid:{minerals:300,gas:200},status:'waiting',entityId:null}]});w.nextJob=1003;
  w.restoreRun(w.captureRun());w.restoreRun(w.captureRun());
  assert.equal(w.familySeatCount('thor'),1);assert.equal(w.familyBodies('thor')[0].id,id);assert.equal(w.expedition.ledger[0].remaining,21);
  assert.equal(gundams(w).length,kind==='lost'?0:1);assert.equal(w.expedition.doomsday!.blueprints?.['M-O02'],undefined);
  if(kind==='mounted'){const recovered=w.entities.get(id)!;assert.ok(Math.abs(recovered.hp/recovered.maxHp-.6)<1e-8);assert.equal(recovered.doomsday?.special,undefined);}
 }
});
test('a newly trained ordinary Thor still gets the first family seat and the independent HUD row persists across a chapter',()=>{
 const w=setup(0),unit=reconcileGundam(w)!;
 const thor=w.addUnit('thor','terran',4,0);assert.equal(thor.slot,0);
 const key=packedSeats(w).find(s=>s.unit===unit)?.key;
 w['nextStage']();assert.equal(w.familySeatCount('thor'),1);
 assert.equal(packedSeats(w).find(s=>s.key===key)?.unit?.id,unit.id);
 const snapshot=w.captureRun();delete snapshot.state.expedition.doomsday!.gundam;
 assert.throws(()=>w.restoreRun(snapshot),/独立高达/);
});
test('paused native ticks freeze the countdown and the 3600th battle tick returns exactly one body',()=>{
 const w=setup(1),unit=reconcileGundam(w)!;w.time=2;w.tick=120;
 w.hit(unit,1e9,[],1,'zerg',0,1);w.tick=3718;w.time=w.tick/60;w.paused=true;
 w.step();assert.equal(w.tick,3718);
 w.paused=false;w.step();assert.equal(w.tick,3719);assert.equal(gundams(w).length,0);
 w.step();assert.equal(w.tick,3720);assert.equal(gundams(w).length,1);
 w.step();assert.equal(gundams(w).length,1);
});

for(const distance of [3,9])test('a legacy mounted Gundam attacking at range '+distance+' settles its committed round exactly once after migration',()=>{
 const w=setup(1),state=w.expedition.doomsday!,host=w.familyBodies('thor')[0];
 host.x=host.z=host.facing=host.attackFacing=0;
 state.blueprints={'M-O02':{family:'thor',host:{entityId:host.id,bornAt:host.bornAt},initialized:true,losses:0}};
 doomsdayCombat(host).special='M-O02'; w.refreshStats(host,true);
 const target=w.addUnit('roach','zerg',0,distance);target.maxHp=target.hp=1e6;target.armor=0;
 w.fire(host,target);
 assert.equal(state.slashes?.length??0,distance===3?1:0);assert.equal(w.weaponFlights.length,distance===9?4:0);
 const copy=setup(0);copy.restoreRun(w.captureRun());
 const giant=gundams(copy)[0];
 assert.equal(giant.doomsday?.round?.sequence,host.doomsday!.round!.sequence);
 for(const p of [...copy.weaponFlights,...copy.expedition.doomsday!.slashes??[]])assert.equal(p.source.id,giant.id);
 copy.restoreRun(copy.captureRun());
 for(const world of [w,copy])for(let tick=1;tick<100;tick++){
  world.tick=tick;world.time=tick/60;tickDoomsdaySwords(world);tickWeaponFlights(world,1/60);
 }
 assert.ok(target.hp<1e6);assert.equal(copy.entities.get(target.id)!.hp,target.hp);
 assert.equal(copy.familySeatCount('thor'),1);assert.equal(gundams(copy).length,1);
});
