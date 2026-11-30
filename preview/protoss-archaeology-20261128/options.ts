import {ARC_FORMS,isArcId,type ArcId} from '../../src/data/protoss-archaeology';

export const cardGroups={W:'白卡',G:'绿卡',B:'蓝卡',P:'普通紫卡',N:'紫色节点',O:'橙色节点'} as const;
export function encounters(id:ArcId){
 const choices=[['solo','标准战场'],['empty','空地落笔'],['air','空中敌群'],['boss','单首领'],['overlap','多阵重叠']];
 if(ARC_FORMS.some(f=>f.card===id))choices.push(['signature','单家族被动'],['captain','队长冠器']);
 if(id==='ARC-G01')choices.push(['phase-flight','单发相位弹']);
 if(id==='ARC-B08')choices.push(['blast','重炮 · 落点溅射']);
 if(id==='ARC-N03')for(const [i,cap] of [3,2,1].entries())choices.push(['with-b03-'+(i+1),'搭配神灵部队 · '+cap+'人编制']);
 if(id==='ARC-G02')choices.push(['eye-ground','仅石像 · 对地交叉'],['eye-air','仅石像 · 对空聚焦'],['fist','仅石像 · 贴身第三击'],...[1,2,3].map(n=>['eye-crown-'+n,'仅石像 · 冠器扫宽 '+n]));
 if(['ARC-N07','ARC-N08','ARC-B03','ARC-N03','ARC-O03'].includes(id))
  for(const f of ARC_FORMS)choices.push([f.id,f.name]);
 return choices;
}
export const rankName=(rank:number)=>['基础对照','Ⅰ档','Ⅱ档','Ⅲ档'][rank];

export interface ShowcaseOption {
 id:ArcId;
 rank:number;
 cargo:string;
}

export function readOption(query:URLSearchParams):ShowcaseOption{
 const choice=query.get('card'),id=isArcId(choice)?choice:'ARC-W01';
 const rank=Number(query.get('rank')??1);
 return {id,rank:Number.isInteger(rank)&&rank>=0&&rank<=3?rank:1,
  cargo:query.get('cargo')??'solo'};
}

export function optionQuery(id:ArcId,rank:number,extra?:Partial<ShowcaseOption>){
 const query=new URLSearchParams({card:id,rank:String(rank)});
 if(extra?.cargo)query.set('cargo',extra.cargo);
 return '?'+query;
}
