import {ARC_CARDS} from '../src/data/protoss-archaeology';
import {scenario} from '../preview/protoss-archaeology-20261128/scenarios';
import {arcRank} from '../src/simulation/combat/archaeology-state';
import assert from 'node:assert/strict';
import {configuredSeats} from '../src/simulation/combat/archaeology-forms';
import {crowned} from '../src/simulation/combat/archaeology-signatures';
const witness:Record<string,string>={
 W02:'plate',W04:'impact',W06:'launch',W07:'wedge',W08:'restore',W09:'shorten',
 G01:'launch',G02:'launch',G03:'launch',G04:'write',G05:'link',G06:'write',G07:'impact',G08:'launch',G09:'heal',
 B01:'fusion',B02:'impact',B04:'launch',B05:'inherit',B06:'impact',B07:'orb',B08:'launch',B09:'impact',
 P01:'absorb',P02:'shift',P03:'impact',P04:'impact',P05:'write',P06:'cone',N01:'fusion',N02:'impact',
 N04:'close',N05:'impact',N06:'shield',N08:'unseal',N09:'impact',O01:'launch',O02:'arrival',O03:'impact',
};
const all=process.argv.includes('--all'),ranks=all?[0,1,2,3]:[2];
for(const card of ARC_CARDS){
 const traces=[];
 for(const rank of ranks){
  const w=scenario({id:card.id,rank,cargo:'solo'}).world;
  const passive=['W01','W03','W05'].includes(card.short);
  if(passive&&rank){
   const control=scenario({id:card.id,rank:0,cargo:'solo'}).world,body=w.allies()[0],before=control.allies()[0];
   if(card.short==='W01')assert.ok(body.weaponDamage>before.weaponDamage);
   if(card.short==='W03')assert.ok(body.attackPeriod<before.attackPeriod&&body.attackRange>before.attackRange);
   if(card.short==='W05')assert.ok(body.maxShield!>before.maxShield!);
  }
  if(card.short==='B03'){assert.equal(configuredSeats(w,'stalker'),5-rank);assert.equal(w.familyBodies('stalker').length,5-rank);}
  if(card.short==='N03'){
   assert.equal(w.familyBodies('stalker').length,rank?4:5);
   assert.ok(Math.abs(w.allies()[0].weaponDamage-38*(rank?1.35*(1+.06*rank):1))<1e-6);
  }
  const seen=new Set<string>();let paid=0,serial=0;
  for(let n=0;n<32&&w.phase==='battle';n++){
   w.advance(.5);
   if(card.short==='N07'&&rank&&n===0)assert.equal(w.combatAllies.filter(u=>crowned(w,u)).length,1);
   for(const e of w.expedition.archaeology?.log??[]){
    if(e.card===card.short&&e.serial>serial){seen.add(e.phase);if(e.phase==='impact')paid+=e.amount;}
   }
   serial=w.expedition.archaeology?.serial??0;
  }
  assert.equal(arcRank(w,card.short),rank);
  const phase=witness[card.short];
  if(phase)assert.equal(seen.has(phase),rank>0,card.id+' rank '+rank+' '+phase+' events '+[...seen].join('/'));
  const lives=[...w.entities.values()].filter(e=>e.team==='player'&&e.hp>0);
  const forms=[...new Set(lives.map(v=>v.arcSphere?.kind??v.arcForm??v.arcIndependent??v.heroId).filter(Boolean))];
  traces.push([rank,Math.round(w.time*10)/10,w.stats.shots,Math.round(paid),[...seen].join('/'),forms.join('/')].join(' '));
 }
 console.log(card.id+' '+card.name+'　'+traces.join('　|　'));
}
