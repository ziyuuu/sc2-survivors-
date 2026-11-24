import assert from 'node:assert/strict';
import {EVOLUTION_CARDS} from '../src/data/zerg-evolution';
import {mergeGenes,deposit,geneTotals,type GeneProfile} from '../src/simulation/combat/evolution-genes';
import {evolutionScenario,readScene} from '../preview/zerg-evolution-20261123/scenarios';
import {readOption} from '../preview/zerg-evolution-20261123/options';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
const design=JSON.parse(readFileSync(resolve('docs/project/zerg-evolution-design-20261123.json'),'utf8'));
assert.equal(EVOLUTION_CARDS.length,45);
for(const [i,c] of EVOLUTION_CARDS.entries()){
 assert.deepEqual(c.tiers,design.cards[i].tiers);assert.equal(c.clock,design.cards[i].clock);assert.equal(c.combo,design.cards[i].combo);
}
const x:GeneProfile={},y:GeneProfile={},child:GeneProfile={},owner:GeneProfile={};
deposit(x,'x','attack',100);deposit(y,'y','attack',100);mergeGenes(owner,x,1);mergeGenes(child,x,.8);mergeGenes(child,y,1);assert.equal(mergeGenes(owner,child,.6).attack,60);
const digest:GeneProfile={};mergeGenes(digest,x,1,1.2);mergeGenes(digest,digest,1,1.2);assert.equal(geneTotals(digest).attack,120);mergeGenes(digest,x,1,1.4);assert.equal(geneTotals(digest).attack,140);
const old:GeneProfile={};mergeGenes(old,x,.6);deposit(x,'x','attack',140);assert.equal(geneTotals(old).attack,60);assert.equal(mergeGenes(old,x,.6).attack,24);
let trials=0;const failures:string[]=[];
const seconds=Number(process.env.EVO_COMBAT_SECONDS??.3);
const effects:Record<string,unknown[]>={};
function proof(scene:ReturnType<typeof evolutionScenario>){
 const w=scene.world,s=w.expedition.evolution!,row=readScene(w,scene),lead=w.entities.get(scene.leadId);
 return {damage:Math.round(row.damage),healed:Math.round(row.healed),receipts:row.receipts,
  members:row.units.length,gene:row.units.reduce((sum,u)=>sum+u.gene,0),
  focus:lead?[lead.hp,lead.maxHp,lead.weaponDamage,lead.attackRange,lead.attackPeriod,lead.moveSpeed,lead.armor,lead.evolution?.reserve??0,lead.evolution?.growth??0]:[],
  meat:s.meatLevels,ticks:w.tick,orders:row.orders.length,remaining:row.digestion.map(d=>d.duration-d.elapsed)};
}
for(const card of EVOLUTION_CARDS.filter(c=>!process.env.EVO_CARD||process.env.EVO_CARD.split(',').includes(c.short))){
 for(const rank of [0,1,2,3]){
  try{
   const opt=readOption(new URLSearchParams({card:card.id,rank:String(rank)})),scene=evolutionScenario(opt),w=scene.world;
   w.advance(.3);const snap=w.captureRun();w.restoreRun(snap);assert.ok(w.paused);w.paused=false;w.advance(.3);assert.ok(w.tick>snap.state.tick);
   if(rank)assert.equal(w.expedition.evolution!.ranks[card.id],card.purchase==='orange'?1:rank);
   const row=readScene(w,scene);assert.ok(row.units.length&&row.units.every(u=>Number.isFinite(u.maxHp)&&u.maxHp>0&&Number.isFinite(u.damage)));
   if(seconds>.3){
    let moving:number|undefined,remaining=seconds-.3;
    if(card.short==='W02'&&remaining>=1.4){
     w.advance(1.4);remaining-=1.4;
     const unit=w.entities.get(scene.leadId)!;
     assert.ok((unit.evolution?.moveUntil??-1)>w.time&&Math.hypot(unit.velocity.x,unit.velocity.z)>.08);
     moving=unit.moveSpeed;
    }
    w.advance(remaining);assert.ok(w.tick>snap.state.tick+1);
    (effects[card.short]??=[]).push({...proof(scene),moving});
   }
   trials++;
  }catch(e){failures.push(card.short+'/'+rank+' '+(e as Error).message);if(failures.length===1)console.error(e);}
 }
}
let optionsTested=0;
if(!process.env.EVO_CARD){
 for(const [id,settings] of [
  ['EVO-N01',evolutionScenario(readOption(new URLSearchParams('card=EVO-N01'))).options.filter(o=>o.id.startsWith('family/')).map(o=>o.id)],
  ['EVO-O03',['hatch','reserve','feed','train']],['EVO-N02',['feed','promotion']],['EVO-O01',['train']],['EVO-O02',['shared']],['EVO-G01',['pigment']]
 ] as const)for(const cargo of settings){
  const sc=evolutionScenario(readOption(new URLSearchParams({card:id,rank:'1',cargo}))),w=sc.world;
  try{
   w.advance(.4);const snapshot=w.captureRun();w.restoreRun(snapshot);w.paused=false;
   w.advance(cargo==='shared'?10:cargo==='hatch'||cargo==='reserve'||cargo==='feed'?4.5:.3);const s=w.expedition.evolution!;
   if(cargo.startsWith('family/'))assert.ok(s.digestion.some(d=>d.family===cargo.slice(7)));
   if(id==='EVO-O03'&&['hatch','reserve','feed'].includes(cargo)){
    assert.ok(s.receipts?.['寄生幼体出生'],cargo+' missing hatch');
    if(cargo==='hatch')assert.ok(s.receipts?.['幼体转入正式席']);
    if(cargo==='reserve')assert.ok(w.allies().some(b=>b.alienLarva?.pending));
    if(cargo==='feed')assert.ok(s.receipts?.['候补转供体']);
   }
   if(cargo==='shared'){for(const receipt of ['共享储血抵伤','共享基础生命扣除','共享生命恢复'])assert.ok((s.receipts?.[receipt]??0)>0,receipt);}
   if(cargo==='pigment')assert.deepEqual(w.familyBodies('hydralisk').map(u=>u.evolution?.growth).sort((a,b)=>(a??0)-(b??0)),[0,30,60]);
   if(cargo==='train')assert.ok(w.expedition.ledger.length);optionsTested++;
  }catch(e){failures.push(id+'/'+cargo+' '+(e as Error).message);}
 }
}
if(process.env.EVO_DETAILS)for(const [card,rows] of Object.entries(effects))console.log(card,JSON.stringify(rows));
const same=Object.entries(effects).flatMap(([id,rows])=>{const sig=rows.map(v=>JSON.stringify(v));return new Set(sig).size===4?[]:[{id,distinct:new Set(sig).size}];});
console.log(JSON.stringify({trials,optionsTested,seconds,observedCards:Object.keys(effects).length,identicalObservations:same,failures},null,2));if(failures.length)process.exitCode=1;
