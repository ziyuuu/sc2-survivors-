import {tacticalReservations} from '../../simulation/expedition-production';
import {buildingViewState} from '../../simulation/building/expedition';
import type {PlacementDraft} from '../../simulation/building/rules';
import {renderBuildingPanel,type BuildingTab} from '../presentation/building-panel';
import {type BaseTab} from '../presentation/base-panels';
import type {World} from '../../simulation/world';

import {SC2_UNITS,type UnitType} from '../../data/sc2-units';
import {PRODUCTION_LINES,type ProductionLineId} from '../../data/expedition-buildings';
import type {FamilyId} from '../../data/races';
import {button,image,glyph,modal,esc} from '../presentation/reference-primitives';
import {rankLabel} from '../unit-identity';
const cost=(m:number,g:number)=>m+' 矿'+(g?' / '+g+' 气':'');
const name=(f:FamilyId)=>f in SC2_UNITS?SC2_UNITS[f as UnitType].zh:'科技球';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function renderRepairs(w:World){const ordinary=w.expedition?.familySlots??[];const groups=[{family:'',label:'全队',ids:w.allies().filter(u=>!u.temporary&&!u.summonOwnerId).map(u=>u.id)},...ordinary.map(family=>({family,label:name(family),ids:w.familyBodies(family).filter(u=>!u.temporary&&!u.summonOwnerId).map(u=>u.id)}))];return `<div class="repair-services"><h4>修复部队</h4>${groups.map(group=>{const quote=w.previewRepair(group.ids),enabled=quote&&quote.health>0&&w.wallet.minerals>=quote.minerals&&w.wallet.gas>=quote.gas;return `<button class="small" data-action="repair-all" data-family="${group.family}" data-quote="${escape(quote?.id??'')}" ${enabled?'':'disabled'}>${group.label}生命修复 · ${quote?.minerals??0} 矿／${quote?.gas??0} 气${!quote?.health?' · 无伤损':!enabled?' · 资源不足':''}</button>`;}).join('')}</div>`;}
function renderFeedOrders(w:World){
 const s=w.expedition.evolution;if(!s?.ranks['EVO-N02'])return '';
 const rows=w.expedition.familySlots.filter(f=>f!=='evolution_queen').map(f=>{
  const on=!s.feedOff[f];return button(esc(name(f))+(on?' · 开启':' · 暂停'),'evolution-feed-toggle','small','data-family="'+f+'" aria-pressed="'+on+'"');
 });
 return '<div class="tactical-plans"><h4>满员供体训练</h4>'+rows.join('')+'</div>';
}
function renderTacticalPlans(w:World){const s=w.expedition;if(!s||!w.talent('star_warrior'))return '';
 return `<div class="tactical-plans"><h4>战术进阶</h4><p>满员满级后，生产可用于战术进阶。</p>${s.familySlots.map(f=>{const plan=s.tacticalPlans[f],candidates=w.ordinaryUnits(f).filter(u=>u.hp>0&&u.rank>=5&&(u.tacticalTier??0)<5),pending=tacticalReservations(w,f),cancel=w.previewTacticalEvolutionCancellation(f);
 return `<fieldset data-tactical-family="${f}"><legend>${name(f)}${plan?` · 进阶储备 ${plan.bank}+${pending}/5`:''}</legend><select data-tactical-target aria-label="${name(f)}进阶目标">${candidates.map((u,i)=>`<option value="${u.id}" ${plan?.targetEntityId===u.id?'selected':''}>${name(f)} ${i+1} · 军衔 ${rankLabel(u.rank)} · ${u.tacticalTier??0}阶</option>`).join('')}</select><select data-tactical-direction aria-label="${name(f)}进阶方向">${([['assault','突击'],['guard','坚守'],['mobility','机动']] as const).map(([value,label])=>`<option value="${value}" ${plan?.direction===value?'selected':''}>${label}</option>`).join('')}</select><button class="small" data-action="tactical-bind" data-family="${f}" ${candidates.length?'':'disabled'}>${plan?'更新目标':'选择目标'}</button>${plan?`<button class="small" data-action="tactical-toggle" data-family="${f}" aria-pressed="${plan.enabled}">${plan.enabled?'暂停进阶':'继续进阶'}</button><button class="small" data-action="tactical-cancel" data-family="${f}" data-revision="${cancel?.revision}">确认取消 · 退 ${cancel?.refund.minerals??0} 矿／${cancel?.refund.gas??0} 气，已投放损失 ${cancel?.lost??0}，清空 ${cancel?.bank??0} 份储备</button>`:''}</fieldset>`;}).join('')}</div>`;
}
export function renderProductionWindow(w:World,tab:BaseTab='facilities',back='ui-back',draft?:PlacementDraft){
 const state=buildingViewState(w);if(!state)return modal('设施调整','', '<p>建筑模块需要新建对局。</p>','production-modal',button('返回',back,'primary'),back);
 const aliases:Record<BaseTab,BuildingTab>={facilities:'placement',technology:'research',production:'tree'},native:Record<BuildingTab,BaseTab>={placement:'facilities',research:'technology',tree:'production'};
 return renderBuildingPanel(state,aliases[tab],draft,{close:back,apply:'building-panel-apply',output:'building-output',enable:'building-enable',evolution:w.phase==='reward'?'ui-evolution':undefined,tabAction:()=> 'ui-production-tab',tabAttribute:tab=>'data-tab="'+native[tab]+'"'},renderTacticalPlans(w)+renderFeedOrders(w));
}

export function renderFamilyReceipt(w:World){const s=w.expedition,r=s?.pendingReceipt;if(!s||!r)return '';return modal('接收增援','兵种 '+s.familySlots.length+' / 5','<div class="incoming-family">'+image('unit.'+r.family)+'<div><h2>'+name(r.family)+'</h2><p>已抵达</p></div><details class="inline-rule"><summary class="info-button" aria-label="查看轮换部队说明">'+glyph('info')+'</summary><p>让一支小队撤离，为新援军腾出位置。尚未登舰的训练费用返还，已经出发的部队不退款。培养按一半继承；科技与强化保留。</p></details></div><div class="family-list">'+s.familySlots.map(f=>{const p=w.previewFamilyReplacement(r.id,f);return '<button data-action="family-replace" data-old="'+f+'" data-request="'+esc(r.id)+'" data-revision="'+w.revision+'" '+(p?'':'disabled')+'>'+image('unit.'+f)+'<div><b>'+name(f)+'</b><span>'+(p?.members.map(u=>rankLabel(u.rank)+' → '+rankLabel(u.toRank)+(u.eliteId?' · 精英退役':'')).join(' / ')||'暂无存活战士')+'</span><small>返还 '+cost(p?.refund.minerals??0,p?.refund.gas??0)+' · 已出发损失 '+(p?.lostPassengers??0)+' 名</small></div>'+glyph('next')+'</button>';}).join('')+'</div>','family-modal family-receipt',button('放弃增援 · 不退款','family-reject','secondary','data-request="'+esc(r.id)+'" data-revision="'+w.revision+'"'),'restart');}
