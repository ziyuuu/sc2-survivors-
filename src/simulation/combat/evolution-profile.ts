import type {World} from '../world';
import type {Entity} from '../types';
import {SC2_UNITS,FASTER} from '../../data/sc2-units';
import {rankStats} from '../../data/ranks';
import {isZergSixFamily} from '../../data/zerg-six';
import {zergEliteGrowth,isZergEliteId,zergEliteArmor} from '../../data/zerg-elites';
import {familyResearchLevel} from '../../data/expedition-buildings';
import {PLAYER_COMBAT_FACTOR} from '../../data/player-unit-adaptations';
import {expeditionWeaponUpgrade,sourceDetails,talentModifiers} from './expedition-combat';
import {equippedItems} from '../starship/inventory';
import {identityFactors,itemValues,rankEquipmentBonus} from '../starship/attributes';
import {emptyTotals,deposit,type GeneProfile} from './evolution-genes';
export function permanentPanel(w:World,u:Entity){
 const data=SC2_UNITS[u.unitType],t=talentModifiers(w,u),elite=isZergEliteId(u.eliteId)?u.eliteId:null,r=elite?zergEliteGrowth(elite,u.rank):rankStats(u.rank),scale=isZergSixFamily(u.unitType)?1:PLAYER_COMBAT_FACTOR;
 const n=emptyTotals(),tech=w.expedition.tech,defense=familyResearchLevel(tech,u.unitType,'defense');
 n.health=(data.maxHp+(u.unitType==='baneling'&&tech.bane_speed?5:0))*r.health*(1+(t.maxHpPct??0))*scale;
 n.attack=((u.unitType==='swarm_host'?SC2_UNITS.zerg_locust.attackDamage:data.attackDamage)+expeditionWeaponUpgrade(w,u).damage)*r.damage*(1+(t.weaponDamagePct??0))*scale;
 n.armor=((data.armor+r.armor+defense)*(1+(t.armorPct??0))+(t.armorFlat??0))*scale+(elite?zergEliteArmor(elite,u.rank):0);
 if(u.unitType==='evolution_queen'){const i=Number(w.expedition.evolution!.orangeClock>=120)+Number(w.expedition.evolution!.orangeClock>=240);n.attack=[1440,1800,2160][i];n.health=[14400,18000,21600][i];n.armor=14;}
 n.regen=sourceDetails(u.unitType).lifeRegen*FASTER+n.health*(t.regenMaxHpPerSecond??0);
 if(u.unitType==='evolution_xenomorph'){
  const stage=w.expedition.evolution!.orangeClock,level=Number(stage>=120)+Number(stage>=240),base=SC2_UNITS.hydralisk,g=rankStats(5);
  n.attack=base.attackDamage*g.damage*PLAYER_COMBAT_FACTOR*[1,1.2,1.4][level];n.health=base.maxHp*g.health*PLAYER_COMBAT_FACTOR*[1.2,1.5,1.8][level];n.armor=(base.armor+g.armor)*PLAYER_COMBAT_FACTOR+4+2*level;
 }
 return n;
}
export function equipmentGenes(w:World,u:Entity,p:GeneProfile,base:ReturnType<typeof permanentPanel>){
 if(!w.starship.enabled)return;
 const f=identityFactors(u),d=SC2_UNITS[u.unitType];
 for(const item of equippedItems(w.starship.account,'zerg')){
  const v=itemValues(item),key='item:'+item.id,high=item.quality>=4?1+rankEquipmentBonus(u):1;
  deposit(p,key,'attack',v.dps*f.dps*d.attackPeriod/Math.max(1,d.attacks)*high+v.attack*base.attack);
  deposit(p,key,'health',v.hp*f.hp*high+v.health*base.health);deposit(p,key,'armor',v.armor*f.armor);
  deposit(p,key,'move',v.move);deposit(p,key,'haste',v.attackSpeed);deposit(p,key,'range',v.range*d.attackRange);
 }
}
