import {EVOLUTION_BY_ID,isEvoId,type EvolutionId} from '../../src/data/zerg-evolution';
import {HERO_IDS_BY_RACE,type HeroId} from '../../src/data/heroes';

export const cardGroups={W:'白卡',G:'绿卡',B:'蓝卡',P:'普通紫卡',N:'紫色节点',O:'橙色节点'} as const;
export const heroOptions:readonly HeroId[]=HERO_IDS_BY_RACE.zerg;
export const rankName=(rank:number)=>['基础对照','Ⅰ档','Ⅱ档','Ⅲ档'][rank];

export interface ShowcaseOption {
 id:EvolutionId;
 rank:number;
 hero:HeroId;
 cargo:string;
}

export function readOption(query:URLSearchParams):ShowcaseOption{
 const choice=query.get('card'),id=isEvoId(choice)?choice:'EVO-W01';
 const rank=Number(query.get('rank')??1);
 const hero=heroOptions.find(id=>id===query.get('hero'))??heroOptions[0];
 return {id,rank:Number.isInteger(rank)&&rank>=0&&rank<=3?rank:1,
  hero,cargo:query.get('cargo')??'fast'};
}

export function optionQuery(id:EvolutionId,rank:number,extra?:Partial<ShowcaseOption>){
 const query=new URLSearchParams({card:id,rank:String(rank)});
 if(id==='EVO-O02'&&extra?.hero)query.set('hero',extra.hero);
 if(extra?.cargo)query.set('cargo',extra.cargo);
 return '?'+query;
}
