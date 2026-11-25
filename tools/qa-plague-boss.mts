import assert from 'node:assert/strict';
import {World} from '../src/simulation/world';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {newEquipmentAccount} from '../src/simulation/starship/inventory';
import {pendingBuildChoice} from '../src/simulation/combat/armed-support';
import type {BuildCardId} from '../src/simulation/progression/build-progress';
import {equipRoster} from './qa-plague-equipment.mts';
import {terranShelf as legalShelf} from './qa-terran-budget.mts';
const paths={
 plague:['ZPL-W03','ZPL-W04','ZPL-W05'],
 evolution:['EVO-W03','EVO-W06','EVO-W08'],
 swarm:['ZSW-W01','ZSW-W03','ZSW-W05'],
} satisfies Record<string,BuildCardId[]>;
const rounds=Number(process.env.PLAGUE_SEEDS??10),duration=20;
for(const loadout of ['bare','purple','orange'] as const){
 for(const [branch,path] of Object.entries(paths)){
  const results:number[]=[];let lost=0;
  for(let i=0;i<rounds;i++){
   const seed=1124+i,w=new World({race:'zerg',seed,waves:false,terrain:new FlatTerrain(),obstacles:[],equipmentAccount:newEquipmentAccount(seed)});
   equipRoster(w,loadout);assert.ok(w.start());w.entities.clear();w.expedition.zerglingPairs=[];w.missions.enabled=w.encounters.enabled=false;
   w.expedition.ledger=[];w.pods=[];for(const group of w.expedition.building!.groups)group.enabled=false;
   w.expedition.familySlots=['hydralisk'];w.expedition.tech['unlock.hydralisk']=1;
   const team=Array.from({length:5},(_,n)=>w.addFamilyMember('hydralisk',{x:n-2,z:0},5));
   w.stage=4;w.wallet.minerals=1000;w.wallet.gas=300;w.endStage();w.rewardRound='random';w.expedition.developmentBought=true;
   const wallet={...w.wallet};
   for(const id of path){
    const offer=legalShelf(w,id);
    offer.discount=0;offer.minerals=offer.baseMinerals;offer.gas=offer.baseGas;assert.ok(w.purchaseShopOffer(w.draftWindowKey,offer.offerId),id);
   }
   const node=pendingBuildChoice(w);assert.ok(node);assert.ok(w.claimBuildChoice(node.id,w.expedition.shopRevision,node.offers[0]));
   assert.equal(wallet.minerals-w.wallet.minerals,150);assert.equal(wallet.gas-w.wallet.gas,0);
   w.phase='battle';w.paused=false;w.tick=0;w.time=w.stageElapsed=0;w.anchor={x:0,z:0,facing:0};
   const target=w.addUnit('ultralisk','zerg',0,4.6);target.enemyTier='lord';target.maxHp=target.hp=1e7;
   target.armor=8;target.nextShotAt=100;target.specialReady=100;target.stoppedUntil=100;
   w.hash.rebuild(w.entities.values());
   for(let k=0;k<duration*60;k++)w.advance(1/60);
   const dealt=target.maxHp-target.hp;assert.ok(dealt>0);results.push(dealt/duration);lost+=team.filter(u=>u.hp<=0).length;
  }
  results.sort((a,b)=>a-b);const mid=(results[(results.length-1)>>1]+results[results.length>>1])/2;
  console.log(JSON.stringify({branch,loadout,seeds:results.length,seconds:duration,minerals:150,gas:0,freeNodes:1,medianDps:Math.round(mid),lost}));
 }
}
