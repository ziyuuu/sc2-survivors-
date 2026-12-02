import assert from 'node:assert/strict';
import type {World} from '../../src/simulation/world';
import type {FamilyId} from '../../src/data/races';
import {familyLine,FAMILY_REQUIREMENTS} from '../../src/data/expedition-buildings';

// A prepared roster also owns the production infrastructure and unlocks of its fielded families.
// The arena disables regular recruitment; the campaign controller uses the native queues.
export function initializeArmy(w:World,families:FamilyId[]){
 const building=w.expedition.building!;
 for(const family of families){
  for(const requirement of FAMILY_REQUIREMENTS[family])w.expedition.tech[requirement]=1;
  const line=familyLine(family);
  if(line==='zerg.basic'||line==='zerg.evolution'||line==='zerg.air'){
   const hatch=building.groups.find(g=>g.kind==='hatchery')!;
   if(line!=='zerg.basic'){
    const direction=line==='zerg.air'?'air':'ground';
    if(!hatch.directions.includes(direction))hatch.directions.push(direction);
    w.expedition.tech['evolve-'+line]=1;
   }
  }else if(!building.groups.some(g=>g.kind===line)){
   assert.ok(w.grantFacility(line),line);
  }
 }
 for(const family of families)assert.ok(w.isFamilyAvailable(family),'Production unavailable for '+family);
}
