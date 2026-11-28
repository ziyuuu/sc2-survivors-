import {UNITY_BY_ID,isUnityId,type UnityId} from '../../src/data/protoss-unity';

export const cardGroups={W:'白卡',G:'绿卡',B:'蓝卡',P:'普通紫卡',N:'紫色节点',O:'橙色节点'} as const;
export const heroTrials={artanis:'阿塔尼斯',zeratul:'泽拉图',alarak:'阿拉纳克',fenix:'菲尼克斯',vorazun:'沃拉尊',purifier_flagship:'净化者旗舰'} as const;
export function encounters(id:UnityId){
 const options=[['solo','标准战场'],['boss','单首领'],['air','空中敌群']];
 if(id==='UNI-O01'||id==='UNI-P04')for(const [hero,name] of Object.entries(heroTrials))options.push(['hero.'+hero,name]);
 if(id==='UNI-O02')options.push(['quartet','四曲合奏']);
 if(id==='UNI-G03'||id==='UNI-N01')options.push(['nova','干扰者小队'],['scarab','金甲虫小队']);
 if(id==='UNI-N05')options.push(['split','三席分裂']);
 return options;
}
export const rankName=(rank:number)=>['基础对照','Ⅰ档','Ⅱ档','Ⅲ档'][rank];

export interface ShowcaseOption {
 id:UnityId;
 rank:number;
 cargo:string;
}

export function readOption(query:URLSearchParams):ShowcaseOption{
 const choice=query.get('card'),id=isUnityId(choice)?choice:'UNI-W01';
 const rank=Number(query.get('rank')??1);
 return {id,rank:Number.isInteger(rank)&&rank>=0&&rank<=3?rank:1,
  cargo:query.get('cargo')??'solo'};
}

export function optionQuery(id:UnityId,rank:number,extra?:Partial<ShowcaseOption>){
 const query=new URLSearchParams({card:id,rank:String(rank)});
 if(extra?.cargo)query.set('cargo',extra.cargo);
 return '?'+query;
}
