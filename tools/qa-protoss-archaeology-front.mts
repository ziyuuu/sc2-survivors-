import assert from 'node:assert/strict';
import {scenario} from '../preview/protoss-archaeology-20261128/scenarios';
import {arcRank} from '../src/simulation/combat/archaeology-state';
import {applyArc} from '../src/simulation/progression/archaeology-acquisition';
import {writeArchive,readArchive} from '../src/persistence/archive';

for(const solo of [false,true]){
 const w=scenario({id:'ARC-G01',rank:1,cargo:'empty'}).world;
 while(w.familyBodies('stalker').length<5)w.addFamilyMember('stalker',{x:-1+w.familyBodies('stalker').length*.4,z:0});
 if(solo){for(let i=0;i<3;i++)applyArc(w,'ARC-B03');applyArc(w,'ARC-N03');}
 for(const id of ['ARC-W06','ARC-G04','ARC-N04','ARC-G06','ARC-B06','ARC-N05','ARC-N06','ARC-N09','ARC-O03'] as const)applyArc(w,id);
 for(const u of w.allies()){u.nextShotAt=999;u.stoppedUntil=999;}
 const e=w.addUnit('roach','zerg',0,3);e.hp=e.maxHp=1e8;e.enemyTier='boss';e.nextShotAt=e.stoppedUntil=999;
 const count=w.familyBodies('stalker').length;assert.equal(count,solo?1:5);
 let peakFields=0,peakLog=0,checkpointBytes=0;const before=performance.now();
 for(let second=1;second<=121;second++){
  w.advance(1);const s=w.expedition.archaeology!;peakFields=Math.max(peakFields,s.fields.length);peakLog=Math.max(peakLog,s.log.length);
  if(second===60){const text=writeArchive({profile:w.permanentProfile.exportJSON(),run:w.captureRun()});checkpointBytes=Buffer.byteLength(text);
   w.restoreRun(readArchive(text).bundle.run!);w.paused=false;}
 }
 assert.equal(w.phase,'battle');assert.equal(arcRank(w,'O03'),2);assert.ok(peakFields<=9&&peakLog<=192);
 assert.ok(w.entities.get(e.id)!.hp<1e8);
 console.log(JSON.stringify({count,seconds:w.time,peakFields,peakLog,checkpointBytes,damageToBoss:Math.round(1e8-w.entities.get(e.id)!.hp),simulationMs:Math.round(performance.now()-before)}));
}
