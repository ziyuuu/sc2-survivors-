import {PLAGUE_BY_ID,isPlagueId,type PlagueId} from '../../src/data/zerg-plague';

export const cardGroups={W:'白卡',G:'绿卡',B:'蓝卡',P:'普通紫卡',N:'紫色节点',O:'橙色节点'} as const;
export const rankName=(rank:number)=>['基础对照','Ⅰ档','Ⅱ档','Ⅲ档'][rank];

export interface ShowcaseOption {
 id:PlagueId;
 rank:number;
 cargo:string;
}

export function readOption(query:URLSearchParams):ShowcaseOption{
 const choice=query.get('card'),id=isPlagueId(choice)?choice:'ZPL-W01';
 const rank=Number(query.get('rank')??1);
 return {id,rank:Number.isInteger(rank)&&rank>=0&&rank<=3?rank:1,
  cargo:query.get('cargo')??'solo'};
}

export function optionQuery(id:PlagueId,rank:number,extra?:Partial<ShowcaseOption>){
 const query=new URLSearchParams({card:id,rank:String(rank)});
 if(extra?.cargo)query.set('cargo',extra.cargo);
 return '?'+query;
}
