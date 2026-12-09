import {EVOLUTION_CHIEF,EVOLUTION_GROWTH} from '../../data/zerg-evolution';
import {inPool,poolBalances} from './evolution-orange';
import {permanentPanel,equipmentGenes} from './evolution-profile';
import {traitValue} from './evolution-traits';
import {rankStats} from '../../data/ranks';
import {PLAYER_COMBAT_FACTOR} from '../../data/player-unit-adaptations';
import type {World} from '../world';
import type {Entity} from '../types';
import {SC2_UNITS,type UnitType} from '../../data/sc2-units';
import {isZergEliteId,ZERG_ELITE_RULES} from '../../data/zerg-elites';
import {swarmFormal} from './zerg-swarm-state';
import {evoBody,value,rank,maturity,type EvolutionState} from './evolution-state';
import {deposit,emptyTotals,geneTotals,mergeGenes,sealBirth,type GeneProfile,type GeneAttribute} from './evolution-genes';

const roles={assault:[1.6,1.8,1.3],precision:[1.8,1.7,1.1],bulwark:[1.5,3,1.7],mobile:[1.6,1.9,1.2],support:[1.5,2.4,1.3]} as const;
export const eligible=(w:World,u:Entity)=>!!w.expedition?.evolution&&swarmFormal(w,u);
export function ownGenes(w:World,u:Entity,base=false,gear=true){
 const s=w.expedition.evolution!,b=evoBody(u),p:GeneProfile={},key=u.pairId??('body:'+(u.alienLine??u.id));
 const n=permanentPanel(w,u),health=n.health,attack=n.attack,armor=n.armor;
 if(base){deposit(p,key,'health',health);deposit(p,key,'attack',attack);deposit(p,key,'armor',armor);deposit(p,key,'regen',n.regen);}
 const mature=u.zergSwarm?.mature;
 if(mature){deposit(p,key+':swarm','health',health*mature.health);deposit(p,key+':swarm','attack',attack*mature.damage);}
 const familyCard=u.unitType==='ultralisk'?'P01':u.unitType==='mutalisk'?'P02':u.unitType==='brood_lord'?'P03':u.unitType==='aberration'?'P05':undefined;
 if(familyCard&&rank(s,familyCard)){
  const origin='family:'+familyCard;
  deposit(p,origin,'health',health*(familyCard==='P02'?value(s,'P02',.25,.4,.6):familyCard==='P03'?value(s,'P03',.2,.35,.5):value(s,familyCard,.15,.25,.35)));
  if(familyCard==='P02')deposit(p,origin,'attack',attack*value(s,'P02',.2,.35,.5));
  if(familyCard==='P01'){deposit(p,origin,'armor',value(s,'P01',6,10,14));deposit(p,origin,'move',value(s,'P01',.35,.5,.65));}
 }
 if(gear)equipmentGenes(w,u,p,n);
 if(b.earned)mergeGenes(p,b.earned,1);
 return p;
}
function recordGrowth(w:World,u:Entity){
 const b=evoBody(u);if(!b.growth&&!b.repairGrowth)return;
 const s=w.expedition.evolution!,n=permanentPanel(w,u),{health,attack}=n;
 const totals=emptyTotals(),grow=(attr:GeneAttribute,v:number)=>{totals[attr]=v;};
 const g=value(s,'G01',...EVOLUTION_GROWTH.body)*b.growth,repairAtk=value(s,'N07',.0025,.004,.006)*b.repairGrowth,repairHp=value(s,'N07',.005,.0075,.01)*b.repairGrowth;
 grow('health',health*(g+repairHp));grow('attack',attack*(g+repairAtk));grow('armor',b.growth*value(s,'G01',...EVOLUTION_GROWTH.armor)+b.repairGrowth*value(s,'N07',.02,.03,.05));
 const speed=b.growth*value(s,'G01',.0015,.002,.0025);grow('haste',speed);grow('move',speed);
 const previous=b.earnedTotals??=emptyTotals(),delta:GeneProfile={};
 for(const attr of Object.keys(totals) as GeneAttribute[])if(totals[attr]>previous[attr]+1e-9){
  deposit(delta,'earned',attr,totals[attr]-previous[attr]);previous[attr]=totals[attr];
 }
 if(Object.keys(delta).length){
  sealBirth(delta,'earned','growth:'+u.unitType,s.issued);mergeGenes(b.earned??={},delta,1);
 }
}
export function snapshotGenes(w:World,u:Entity,base:boolean){
 const p=ownGenes(w,u,base);mergeGenes(p,evoBody(u).genes,1);
 if(!base){const key=(u.pairId??('body:'+(u.alienLine??u.id)))+'/';for(const name of Object.keys(p))if(name.startsWith(key))delete p[name];}
 return p;
}
export function receiveGenes(w:World,u:Entity,p:GeneProfile,scale:number,amp=1,bonus?:{attribute:GeneAttribute;factor:number}){
 if(u.unitType==='evolution_queen')return emptyTotals();
 const b=evoBody(u),own=ownGenes(w,u,true),before:GeneProfile={};
 mergeGenes(before,own,1);mergeGenes(before,b.genes,1);
 const delta=mergeGenes(before,p,scale,amp,bonus);mergeGenes(b.genes,p,scale,amp,bonus);
 // A returning copy of a member's own base or growth cannot be counted in its external panel.
 const total=geneTotals(before),local=geneTotals(own);
 for(const k of Object.keys(total) as GeneAttribute[])total[k]=Math.max(0,total[k]-local[k]);
 b.totals=total;return delta;
}
export function updateTemplate(w:World,u:Entity){
 const s=w.expedition.evolution!;if(!eligible(w,u)||!rank(s,'B01')&&!rank(s,'N08'))return;
 const f=u.unitType as UnitType,b=evoBody(u),p=snapshotGenes(w,u,false),t=geneTotals(p);
 const score=(1+t.health/Math.max(1,b.native.health))*(1+t.attack/Math.max(1,b.native.attack))*(1+t.armor/(5+b.native.armor));
 if(!s.templates[f]||score>s.templates[f]!.score+1e-9)s.templates[f]={score,genes:p};
}
export function reserveCap(s:EvolutionState,u:Entity){
 const base=Math.max(value(s,'B05',1,1.5,2),value(s,'N09',.25,.4,.6));
 return base?(base+.25*rank(s,'N03'))*u.maxHp:0;
}
export function applyEvolutionStats(w:World,u:Entity,hpFraction:number,fill:boolean){
 if(!eligible(w,u))return;
 const s=w.expedition.evolution!,b=evoBody(u),n=b.native;
 n.attack=u.weaponDamage;n.health=u.maxHp;n.armor=u.armor;
 b.bloodTint=!!rank(s,'N01');
 if(u.unitType==='evolution_queen'){const orange=maturity(s,'O01');n.health=u.maxHp=[14400,18000,21600][orange-1];n.attack=u.weaponDamage=[1440,1800,2160][orange-1];u.attackPeriod=[.25,.22,.2][orange-1];u.armor=14;u.moveSpeed=4.5;u.attackRange=1.8;u.modelKey='hero.kerrigan';u.visualScale=.55;}
 if(u.unitType==='evolution_xenomorph'){
  const orange=maturity(s,'O03'),base=SC2_UNITS.hydralisk,r=rankStats(5);n.health=u.maxHp=base.maxHp*r.health*PLAYER_COMBAT_FACTOR*[1.2,1.5,1.8][orange-1];
  n.attack=u.weaponDamage=base.attackDamage*r.damage*PLAYER_COMBAT_FACTOR*[1,1.2,1.4][orange-1];u.armor=(base.armor+r.armor)*PLAYER_COMBAT_FACTOR+2+2*orange;u.attackPeriod=1.1-.1*orange;u.attackRange=7;u.moveSpeed=4;u.modelKey='hydralisk';
 }
 const [atk,hp,arm]=isZergEliteId(u.eliteId)?roles[ZERG_ELITE_RULES[u.eliteId].body]:[1,1,1],elite=isZergEliteId(u.eliteId),r=u.rank-1;
 if(b.growth||b.repairGrowth)recordGrowth(w,u);
 const revision=w.starship.account.revision;
 if(b.equipmentRevision!==revision||b.panelRank!==u.rank||b.identity!==u.eliteId){const promoted=b.panelRank!==undefined&&u.eliteId&&b.identity!==u.eliteId;
 b.equipmentRevision=revision;b.panelRank=u.rank;b.identity=u.eliteId;
 const template=s.templates[u.unitType as UnitType];if(promoted&&rank(s,'N08')&&template)receiveGenes(w,u,template.genes,Math.max(value(s,'B01',.6,.7,.8),value(s,'N08',.4,.55,.7)));if(Object.keys(b.genes).length)receiveGenes(w,u,{},1);}
 const local=b.earnedTotals??emptyTotals(),g=b.totals,meat=s.meatLevels;
 const geneHealth=g.health*hp*(elite?1+.30*r:1)+local.health,geneAttack=g.attack*atk*(elite?1+.35*r:1)+local.attack;
 const muta=u.unitType==='mutalisk',ultra=u.unitType==='ultralisk',lord=u.unitType==='brood_lord',aberrant=u.unitType==='aberration';
 const chief=rank(s,'O02')?maturity(s,'O02'):0,unified=value(s,'N01',.12,.18,.25);
 u.maxHp=(u.maxHp+geneHealth)*(1+unified+meat.health*value(s,'B03',.0025,.0035,.005)+(chief?EVOLUTION_CHIEF.armyHealth[chief-1]:0)+(muta?value(s,'P02',.25,.4,.6):ultra?value(s,'P01',.15,.25,.35):lord?value(s,'P03',.2,.35,.5):aberrant?value(s,'P05',.15,.25,.35):0));
 u.weaponDamage=(u.weaponDamage+geneAttack)*(1+unified+meat.attack*value(s,'B03',.0025,.0035,.005)+(chief?EVOLUTION_CHIEF.armyAttack[chief-1]:0)+(muta?value(s,'P02',.2,.35,.5):0)+s.sealed*value(s,'N04',.18,.24,.30));
 if(u.unitType!=='evolution_queen'){u.maxHp*=1+traitValue(s,'ultralisk',.1,.15,.2);u.armor+=traitValue(s,'roach',3,5,7)*arm;u.moveSpeed*=1+traitValue(s,'zergling',.08,.12,.16);}
 b.fAttack=n.attack>0?u.weaponDamage/n.attack:1;b.fHealth=u.maxHp/Math.max(1,n.health);
 if(rank(s,'N09')){const balance=inPool(w,u)?poolBalances(w):null;u.weaponDamage*=1+value(s,'N09',.1,.15,.2)*(balance?balance.reserve/Math.max(1,balance.cap):b.reserve/u.maxHp);}
 u.armor+=arm*(g.armor+rank(s,'W07')+value(s,'N03',2,3,4)+value(s,'N01',2,3,4)+(ultra?value(s,'P01',6,10,14):0)+s.sealed*value(s,'N04',3,4,5)+(chief?chief*2+1:0))+local.armor+meat.armor*value(s,'B03',.02,.03,.04);
 u.hp=fill?u.maxHp:Math.max(0,Math.min(1,hpFraction))*u.maxHp;
 u.healRate=u.healRate*.5*(b.fAttack+b.fHealth)+g.heal*(elite&&ZERG_ELITE_RULES[u.eliteId! as keyof typeof ZERG_ELITE_RULES].body==='support'?3:1);
 const melee=u.attackRange<2.5;
 u.attackRange+=g.range;
 u.attackRange+=melee?value(s,'W01',.25,.45,.65)+(rank(s,'W01')?.10*rank(s,'N03'):0):value(s,'W03',.75,1.25,1.75)+(rank(s,'W03')?.25*rank(s,'N03'):0);
 u.attackPeriod/=1+g.haste+local.haste+(chief?.05+.05*chief:0)+(u.hp>=u.maxHp*.8?value(s,'W08',.08,.12,.16):0)+Math.min(5,Math.floor(b.focused))*value(s,'G08',.02,.03,.04)+s.sealed*value(s,'N04',.12,.16,.2)+meat.haste*value(s,'B03',.001,.0015,.002);
 u.moveSpeed*=1+g.move+local.move+(b.moveUntil>w.time?value(s,'W02',.08,.12,.16):0)+(ultra?value(s,'P01',.35,.5,.65):0)+meat.move*value(s,'B03',.001,.0015,.002);
 if(u.unitType!=='evolution_queen'&&!(ultra&&rank(s,'P01')))u.unitRadius*=Math.max(.1,1-traitValue(s,'zergling',.05,.10,.15));
 if(ultra&&rank(s,'P01'))u.unitRadius*=SC2_UNITS.zergling.unitRadius/SC2_UNITS.ultralisk.unitRadius;
 b.reserve=Math.min(b.reserve,reserveCap(s,u));
}
export function inheritEvolution(w:World,u:Entity){
 if(!eligible(w,u))return;const s=w.expedition.evolution!,t=s.templates[u.unitType as UnitType];
 if(t&&(rank(s,'B01')||u.eliteId&&rank(s,'N08')))receiveGenes(w,u,t.genes,Math.max(value(s,'B01',.6,.7,.8),u.eliteId?value(s,'N08',.4,.55,.7):0));
 receiveGenes(w,u,s.global,1);w.refreshStats(u,true);
}
