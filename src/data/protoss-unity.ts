import contract from '../../docs/project/protoss-unity-contract-20261127.json';
import copy from './protoss-unity-copy.json';

export type UnityShort=keyof typeof copy;
export type UnityId=`UNI-${UnityShort}`;
const quality={W:'white',G:'green',B:'blue',P:'purple',N:'purple',O:'orange'} as const;
const prices={W:[50,0],G:[90,20],B:[150,50],P:[225,90],N:[0,0],O:[0,0]} as const;
export const UNITY_CARDS=contract.cards.map(row=>{
 const id=row.id as UnityId, short=id.slice(4) as UnityShort, grade=short[0] as keyof typeof quality;
 const params=Object.fromEntries(Object.entries(row.params).filter((p):p is [string,number|number[]]=>p[1]!==undefined));
 const tiers=[0,1,2].map(i=>copy[short].effect.replace(/\{(\w+)\}/g,(_,k)=>String(Array.isArray(params[k])?params[k][i]:params[k])));
 const requires=row.requires as UnityId|undefined;
 const condition=requires?'需持有「'+contract.cards.find(c=>c.id===requires)!.name+'」。':'';
 const clock=grade==='O'?'本卡每局限领一张。领取后有效交战满120秒和240秒时自动成熟。':'';
 return {id,short,name:row.name,quality:quality[grade],branch:'protoss-unity' as const,price:prices[grade],requires,
  purchase:grade==='O'?'orange':grade==='N'?'node':grade==='W'?'white-rank':'rank',maxRank:grade==='O'?1:3,
  params,brief:copy[short].brief,tiers,clock,detail:[condition,...tiers.map((v,i)=>['Ⅰ','Ⅱ','Ⅲ'][i]+'　'+v),clock].filter(Boolean).join('\n')};
});
export const UNITY_BY_ID=Object.fromEntries(UNITY_CARDS.map(c=>[c.id,c])) as Record<UnityId,typeof UNITY_CARDS[number]>;
export const isUnityId=(id:unknown):id is UnityId=>typeof id==='string'&&Object.hasOwn(UNITY_BY_ID,id);

export type UnityCard=typeof UNITY_CARDS[number];
