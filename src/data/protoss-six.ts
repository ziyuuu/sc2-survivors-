import {PROTOSS_SIX} from '../../tools/backend/family-roster.mjs';
import design from '../../docs/project/protoss-six-units-20261126.json';
import type {UnitData} from './sc2-units';

export {PROTOSS_SIX} from '../../tools/backend/family-roster.mjs';
export type ProtossSix=typeof PROTOSS_SIX[number];
export const protossSix=(id:string):id is ProtossSix=>(PROTOSS_SIX as readonly string[]).includes(id);
export const protossProfiles=Object.fromEntries(design.units.map(u=>[u.id,u])) as Record<ProtossSix,typeof design.units[number]>;
export const REAVER_MAGAZINE=protossProfiles.reaver.skill as {starts:number;capacity:number;reloadS:number};
export const PURIFICATION_NOVA=protossProfiles.disruptor.skill as {
 cooldownS:number;range:number;windupS:number;flightS:number;damage:number;radius:number;
};
export const protossUnits=Object.fromEntries(design.units.map(u=>{
 const gun=u.weapons[0],anyPlane=u.weapons.some(w=>w.planes.includes('air'));
 const body:UnitData={name:u.sourceUnit,zh:u.name.split('（')[0],maxHp:u.hp,armor:u.armor,movementSpeed:u.speed,
  attackDamage:gun?.damage??0,attacks:gun?.hits??0,attackPeriod:gun?.periodS??1,attackRange:gun?.range??0,
  targetType:!gun?'none':anyPlane?'both':'ground',splash:(gun&&'splash' in gun?gun.splash:[]).map(s=>({radius:s.radius,fraction:s.factor})),
  bonusDamage:[],attributes:u.attributes,productionTime:u.trainS,mineralCost:u.minerals,gasCost:u.gas,
  unitRadius:u.radius,flying:u.plane==='air',damagePoint:gun?.windupS??0};
 return [u.id,body];
})) as Record<ProtossSix,UnitData>;
