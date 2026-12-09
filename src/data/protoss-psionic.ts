import design from '../../docs/project/protoss-psionic-cards-20261126.json';
import copy from './protoss-psionic-copy.json';

export type PsionicShort=keyof typeof copy;
export type PsionicId=`PSI-${PsionicShort}`;
const quality={W:'white',G:'green',B:'blue',P:'purple',N:'purple',O:'orange'} as const;
const prices={W:[50,0],G:[90,20],B:[150,50],P:[225,90],N:[0,0],O:[0,0]} as const;
export const PSIONIC_CARDS=design.cards.map(row=>{
 const id=row.id as PsionicId,short=id.slice(4) as PsionicShort,key=short[0] as keyof typeof quality;
 const {brief,tiers}=copy[short],orange=key==='O',clock=orange?'本卡每局限领一张。领取后有效交战满120秒、240秒时自动成熟。':'';
 return {id,short,name:row.name,brief,tiers,clock,detail:[copy[short].condition,...tiers.map((t,i)=>(orange?['初生','成熟Ⅱ','成熟Ⅲ']:['Ⅰ档','Ⅱ档','Ⅲ档'])[i]+'　'+t),clock].filter(Boolean).join('\n'),quality:quality[key],price:prices[key],branch:'protoss-psionic' as const,purchase:orange?'orange':key==='N'?'node':key==='W'?'white-rank':'rank',maxRank:orange?1:3,params:Object.fromEntries(Object.entries(row.params).filter((p):p is [string,number|number[]]=>p[1]!==undefined))};
});
export type PsionicCard=typeof PSIONIC_CARDS[number];
export const PSIONIC_BY_ID=Object.fromEntries(PSIONIC_CARDS.map(c=>[c.id,c])) as Record<PsionicId,PsionicCard>;
export const isPsionicId=(id:unknown):id is PsionicId=>typeof id==='string'&&Object.hasOwn(PSIONIC_BY_ID,id);
