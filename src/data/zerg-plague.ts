import design from '../../docs/project/zerg-plague-design-20261124.json';
import copy from './zerg-plague-copy.json';

export type PlagueShort=keyof typeof copy;
export type PlagueId=`ZPL-${PlagueShort}`;
const quality={W:'white',G:'green',B:'blue',P:'purple',N:'purple',O:'orange'} as const;
const prices={W:[50,0],G:[90,20],B:[150,50],P:[225,90],N:[0,0],O:[0,0]} as const;
export const PLAGUE_CARDS=design.cards.map(row=>{
 const id=row.id as PlagueId,short=id.slice(4) as PlagueShort,key=short[0] as keyof typeof quality;
 const {brief,tiers}=copy[short],orange=key==='O',clock=orange?'本卡每局限领一张。领取后有效交战满120秒、240秒时自动成熟。':'';
 return {id,short,name:row.name,brief,tiers,clock,detail:[...tiers.map((t,i)=>(orange?['初生','成熟Ⅱ','成熟Ⅲ']:['Ⅰ档','Ⅱ档','Ⅲ档'])[i]+'　'+t),clock].filter(Boolean).join('\n'),quality:quality[key],price:prices[key],branch:'zerg-plague' as const,purchase:orange?'orange':key==='N'?'node':key==='W'?'white-rank':'rank',maxRank:orange?1:3,params:Object.fromEntries(Object.entries(row.params).filter((p):p is [string,number|number[]]=>p[1]!==undefined))};
});
export type PlagueCard=typeof PLAGUE_CARDS[number];
export const PLAGUE_BY_ID=Object.fromEntries(PLAGUE_CARDS.map(c=>[c.id,c])) as Record<PlagueId,PlagueCard>;
export const isPlagueId=(id:unknown):id is PlagueId=>typeof id==='string'&&Object.hasOwn(PLAGUE_BY_ID,id);
export type VenomProfile=keyof typeof design.venomProfiles;
export const venomWeapons=design.venomWeapons as Readonly<Partial<Record<string,VenomProfile>>>;
export const venomProfiles=design.venomProfiles as unknown as Record<VenomProfile,{
 W03:[Fluid,'armor'|'attack'|'healing'];W04:[Fluid,'move'|'healing'|'attack'];W05:[Fluid,number];
}>;
export function plagueWeapon(type:string, weapon:string|undefined, close:boolean){
 const melee=type==='zergling'||type==='hydralisk'&&close?'fast' as const
  :type==='ultralisk'||type==='aberration'?'heavy' as const
  :type==='queen'&&weapon==='Talons'?'scythe' as const:null;
 const spine=type==='hydralisk'&&!close||type==='lurker'||type==='queen'&&weapon==='TalonsMissile';
 const physical=!!melee||spine;
 return {melee,spine,physical,venom:venomWeapons[type==='queen'?'queen/'+weapon:type]};
}
export const PLAGUE_SOURCE_FX=[...new Set(Object.values(design.sourceFx).flat())];
export const PLAGUE_FLUIDS=design.fluids;
export type Fluid=keyof typeof PLAGUE_FLUIDS;
