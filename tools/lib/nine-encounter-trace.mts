import type {World} from '../../src/simulation/world';
import type {Entity} from '../../src/simulation/types';
import {CAMPAIGN18_WEIGHTS} from '../../src/data/campaign18';
import {insideArc} from '../../src/simulation/combat/archaeology-fields';
import {eligible} from '../../src/simulation/combat/psionic-effects';
import {param} from '../../src/simulation/combat/psionic-state';
import type {EncounterProbe} from './nine-encounter-combat.mts';

/** Sample persisted native receipts. A summoned body can exist without firing. */
export function traceEncounter(useHeroSkills=false){
 const born=new Set<number>(),fired=new Set<number>(),casts:Record<string,number>={};
 const types:Record<string,number>={},heir=new Set<number>();
 let unitySerial=0,concertoDamage=0,concertoHits=0,plagueSerial=0,plagueTicks=0,spreads=0;
 let earliestShot:number|null=null,earliestSpawn:number|null=null,mature120:number|null=null,mature240:number|null=null;
 let crystalAllySeconds=0,crystalActive=0,crystalDistance=0,crystalCovered=0;
 let activeGlyphSeconds=0,glyphOccupied=0,enemySeconds=0,enemyInGlyph=0,brokenShield=0,shieldTime=0;
 let initialRoster:string[]=[],finalRoster:string[]=[],initialQueue=0,finalQueue=0;
 let growth:Record<string,number>={};
 const firstSeen:Record<string,number>={},firstFired:Record<string,number>={};
 const groundShooters=new Set<number>(),airShooters=new Set<number>(),crossed=new Set<number>();
 let crossingThreat=0,originalFire:World['fire']|undefined;
 function identity(u:Entity){return u.plagueQueen?'plague-queen':u.plagueLarva?'plague-larva':u.psi?.quantum?'quantum':u.heroId??u.arcSphere?.kind??u.arcForm??u.arcIndependent??u.temporaryKind??u.unitType;}
 function roster(w:World){return w.allies().map(identity);}
 function receipts(w:World){
  const music=w.expedition.unity?.log,plague=w.expedition.plague?.receipts;
  if(music?.length&&music[music.length-1].serial>unitySerial){
   let i=music.length;while(i&&music[i-1].serial>unitySerial)i--;
   for(;i<music.length;i++){
    const r=music[i];if(r.id==='G04'&&r.phase!=='launch'&&r.amount>0){concertoDamage+=r.amount;concertoHits++;}
   }
   unitySerial=music[music.length-1].serial;
  }
  if(plague?.length&&plague[plague.length-1].id>plagueSerial){
   let i=plague.length;while(i&&plague[i-1].id>plagueSerial)i--;
   for(;i<plague.length;i++){
    const r=plague[i];if(r.type==='tick')plagueTicks+=r.value;
    if(r.type==='spread'&&r.card==='B01')spreads++;
   }
   plagueSerial=plague[plague.length-1].id;
  }
 }
 function sample(w:World){
  const e=w.expedition;
  for(const u of w.entities.values()){
   if(u.owner==='zerg'&&u.hp>0&&u.z<=-4&&!crossed.has(u.id)){
    crossed.add(u.id);
    const weight=CAMPAIGN18_WEIGHTS[u.unitType as keyof typeof CAMPAIGN18_WEIGHTS]??0;
    crossingThreat+=weight*u.hp/u.maxHp;
   }
   if(u.owner!=='terran')continue;
   firstSeen[identity(u)]??=u.bornAt;
   if(u.zergSwarm&&!born.has(u.id)){
    born.add(u.id);earliestSpawn??=u.bornAt;const origin=u.zergSwarm.origin;types[origin]=(types[origin]??0)+1;
   }
   if(u.zergSwarm&&u.lastShotAt>=u.bornAt){fired.add(u.id);earliestShot=earliestShot===null?u.lastShotAt:Math.min(earliestShot,u.lastShotAt);}
   if(u.bio?.role==='hound'||u.bio?.role==='twin')heir.add(u.id);
  }
  const xtal=e.psionic?.crystal;
  if(e.psionic)for(const u of w.allies())if(!u.temporary&&u.maxShield){
   shieldTime++;if((u.shield??0)<=0)brokenShield++;
  }
  if(xtal&&w.time>=0){
   crystalActive++;
   const allies=w.allies().filter(u=>!u.temporary);
   const sum=allies.reduce((s,u)=>s+Math.hypot(u.x-xtal.x,u.z-xtal.z),0);
   crystalDistance+=sum;crystalAllySeconds+=allies.length;
   crystalCovered+=allies.filter(u=>Math.hypot(u.x-xtal.x,u.z-xtal.z)<=param(w,'G01','radius')).length;
  }
  if(e.archaeology){
   const fields=e.archaeology.fields.filter(f=>w.tick>=f.activeTick&&w.tick<f.expireTick);
   const foes=[...w.entities.values()].filter(u=>eligible(w,u)),inside=foes.filter(u=>fields.some(f=>insideArc(f,u))).length;
   if(fields.length)activeGlyphSeconds++;if(inside)glyphOccupied++;
   enemySeconds+=foes.length;enemyInGlyph+=inside;
  }
  const active=e.evolution?.orangeClock??(e.plague?e.plague.active/60:e.psionic?e.psionic.active-(e.psionic.clocks.orangeAcquired??0):e.unity?e.unity.active-(e.unity.orangeAt??0):e.archaeology?e.archaeology.active-e.archaeology.orangeAt:0);
  if(active>=120)mature120??=w.time;if(active>=240)mature240??=w.time;
 }
 const probe:EncounterProbe={
  start(w){
   initialRoster=roster(w);initialQueue=w.expedition.ledger.filter(j=>j.state!=='settled').length;
   originalFire=w.fire;
   w.fire=(u,t)=>{
    const sequence=u.shotSequence,answer=originalFire!.call(w,u,t);
    if(u.owner==='terran'&&sequence!==u.shotSequence){
     firstFired[identity(u)]??=w.time;
     (t.flying?airShooters:groundShooters).add(u.id);
    }
    return answer;
   };
  },
  command(w){if(useHeroSkills)for(const id of w.heroes.keys())if(w.castHero(id))casts[id]=(casts[id]??0)+1;},
  receipts,sample,
  finish(w){finalRoster=roster(w);finalQueue=w.expedition.ledger.filter(j=>j.state!=='settled').length;growth={...w.expedition.evolution?.receipts};if(originalFire)w.fire=originalFire;},
 };
 const result=()=>({initialRoster,finalRoster,initialQueue,finalQueue,temporarySeen:born.size,temporaryFired:fired.size,types,earliestSpawn,earliestShot,bioFollowers:heir.size,
  growth,spreads,plagueTickDamage:Math.round(plagueTicks),concertoHits,concertoDamage:Math.round(concertoDamage),casts,mature120,mature240,crystalActive,
  crystalMeanDistance:crystalAllySeconds?Math.round(100*crystalDistance/crystalAllySeconds)/100:null,
  firstSeen,firstFired,airShooters:airShooters.size,groundShooters:groundShooters.size,crossingThreat:Math.round(crossingThreat*100)/100,
  activeGlyphSeconds,glyphOccupied,enemySeconds,enemyInGlyph,brokenShield,shieldTime,crystalCovered,crystalAllySeconds});
 return {probe,result};
}
