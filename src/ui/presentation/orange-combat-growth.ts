import {combatOrangeTier,isCombatOrange,ORANGE_COMBAT_GROWTH,ORANGE_TIER_TICKS,type CombatOrangeId} from '../../data/orange-combat-growth';
import {buildCard,buildOrangeClaims} from '../../simulation/progression/build-progress';
import type {World} from '../../simulation/world';
import type {CardView} from './reference-card';
import {esc} from './reference-primitives';

const stages=['Ⅰ','Ⅱ','Ⅲ'] as const;
const cardId=(c:CardView)=>c.armedId??c.doomsdayId??c.bioId??c.zergSwarmId;
const displayValue=(value:number,unit:string)=>unit==='%'||unit==='个百分点'?Number((value*100).toFixed(3)):value;

export function withOrangeGrowth<T extends CardView>(c:T):T{
 const id=cardId(c);if(!isCombatOrange(id))return c;
 const {label,unit,values}=ORANGE_COMBAT_GROWTH[id];
 const amounts=values.map(v=>displayValue(v,unit));
 const growth=label+'（Ⅰ／Ⅱ／Ⅲ）为 '+amounts.join('／')+unit+'。';
 const detail='Ⅰ档时，'+c.detail+'\n'+growth+' 领取后独立累计有效交战，满120秒升Ⅱ档，满240秒升Ⅲ档。暂停、关间与仅对抗体验敌均不计时。';
 return {...c,stat:c.stat+' · 可成长至Ⅲ档',detail,
  ...(c.detailAction==='ui-info'?{detailAttrs:`data-title="${esc(c.name)}" data-copy="${esc(detail)}"`}:{})};
}

export function orangeProgress(w:World,c:CardView|CombatOrangeId){
 const id=typeof c==='string'?c:cardId(c);
 if(!isCombatOrange(id))return;
 const ticks=w.expedition.build?.orangeCombatTicks?.[id];
 if(ticks===undefined)return;
 const stage=combatOrangeTier(ticks),current=stages[stage-1]+'档';
 const {label,unit,values}=ORANGE_COMBAT_GROWTH[id];
 const simple=label+' '+displayValue(values[stage-1],unit)+unit;
 const progress=stage===3?'本卡已达Ⅲ档。':'有效交战 '+Math.floor(ticks/60)+'／'+(stage*ORANGE_TIER_TICKS/60)+' 秒，下一档为'+stages[stage]+'档。';
 return {current,simple,detail:'当前'+current+'，'+simple+'。'+progress};
}

export function ownedOrangeGrowth(w:World){
 const rows=buildOrangeClaims(w.expedition.build).filter(isCombatOrange).map(id=>{
  const growth=orangeProgress(w,id);
  return growth?'<span><b>'+esc(buildCard(id).name)+'</b><br>'+esc(growth.detail)+'</span>':'';
 }).join('');
 return rows?'<section class="feedback-cumulative"><h3>已领取橙卡</h3><div class="feedback-totals">'+rows+'</div></section>':'';
}
