import assert from 'node:assert/strict';
import {plagueScenario} from '../preview/zerg-plague-20261124/scenarios';
import {readOption} from '../preview/zerg-plague-20261124/options';
import {rank} from '../src/simulation/combat/plague-state';

const {world:w}=plagueScenario(readOption(new URLSearchParams({card:'ZPL-O03',rank:'1',cargo:'five'})));
for(const t of w.entities.values())if(t.owner==='zerg'){
 t.hp=t.maxHp=1e8;t.weaponDamage=0;t.stoppedUntil=1000;t.nextShotAt=t.specialReady=1000;
 if(t.nativeStatScale){t.nativeStatScale.hp=1e8/145;t.nativeStatScale.damage=0;}
}
let lastStage=1,peak=0,receiptPeak=0,archiveBytes=0,restored=false;
const clocks=[];
for(let frame=0;frame<60*265;frame++){
 w.advance(1/60);
 const s=w.expedition.plague!,stage=rank(s,'O03'),live=Object.keys(s.larvae).length;
 assert.ok(live<=[6,9,12][stage-1]);assert.equal(new Set(Object.values(s.larvae).map(l=>l.slot)).size,live);
 peak=Math.max(peak,live);receiptPeak=Math.max(receiptPeak,s.receipts.length);
 if(stage!==lastStage){clocks.push({at:s.tick,active:s.active,stage});lastStage=stage;}
 if(!restored&&s.active>=7180){
  const archive=w.captureRun();archiveBytes=Buffer.byteLength(JSON.stringify(s));w.restoreRun(archive);
  w.paused=false;restored=true;
 }
}
assert.ok(restored);assert.deepEqual(clocks.map(c=>c.active),[7200,14400]);
assert.ok(peak>=8);assert.ok(receiptPeak<=192);
console.log(JSON.stringify({seconds:w.time,clocks,peak,receiptPeak,plagueStateBytesAtRestore:archiveBytes}));
