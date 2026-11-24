import {SC2_UNITS} from '../../data/sc2-units';
import {ELITES} from '../../data/elites';
import {EVOLUTION_BY_ID,type EvolutionId} from '../../data/zerg-evolution';
import {donorChoices,selectEvolutionDonor} from '../../simulation/progression/evolution-acquisition';
import {familyRetirementPreview} from '../../simulation/expedition-production';
import type {World} from '../../simulation/world';
import {mergeGenes,geneTotals} from '../../simulation/combat/evolution-genes';
import {snapshotGenes} from '../../simulation/combat/evolution-members';
export function chooseDonor(w:World,id:EvolutionId,commit:()=>void){
 const revision=w.expedition.shopRevision,choices=donorChoices(w,id);
 if(!choices.length)return;
 const dialog=document.createElement('dialog'),heading=document.createElement('h2'),select=document.createElement('select'),detail=document.createElement('p'),accept=document.createElement('button'),cancel=document.createElement('button');
 heading.textContent=EVOLUTION_BY_ID[id].name;select.setAttribute('aria-label','选择家族与代表');
 for(const [i,c] of choices.entries()){
  const u=c.body===undefined?undefined:w.entities.get(c.body);
  select.add(new Option(SC2_UNITS[c.family].zh+(u?' · '+(u.eliteId?ELITES[u.eliteId].name:'普通成员')+' '+u.id+' · '+u.rank+'级':''),String(i)));
 }
 const refresh=()=>{const c=choices[Number(select.value)],u=c.body===undefined?undefined:w.entities.get(c.body);
  if(!u){detail.textContent='吸收未解锁家族的标准身体。本局永久放弃该家族的生产权。';return;}
  const v=familyRetirementPreview(w,c.family),genes=geneTotals(snapshotGenes(w,u,true));
  const recipient=w.allies().find(r=>r.unitType!==c.family&&!r.temporary&&!r.heroId&&r.unitType!=='evolution_queen');
  const combined=recipient?snapshotGenes(w,recipient,true):{},bonus=id==='EVO-N04'?1:[1,1.2,1.4,1.6][w.expedition.evolution?.ranks['EVO-N01']??0];
  const delta=mergeGenes(combined,snapshotGenes(w,u,true),1,bonus);
  const elites=v.members.flatMap(m=>m.eliteId?[ELITES[m.eliteId].name]:[]);
  const pending=w.expedition.ledger.filter(j=>j.family===c.family).flatMap(j=>j.passengers).filter(v=>v.status==='waiting');
  detail.textContent='代表攻击 '+Math.round(genes.attack)+' · 生命 '+Math.round(genes.health)+' · 护甲 '+genes.armor.toFixed(1)+'。当前面板 '+u.weaponDamage.toFixed(1)+' 攻、'+Math.round(u.maxHp)+' 生命。'+(recipient?'完全消化后，'+SC2_UNITS[recipient.unitType].zh+' '+recipient.id+' 可净得 '+delta.attack.toFixed(1)+' 攻、'+Math.round(delta.health)+' 生命。':'')+'临时效果、储血和身份能力不转移。全队 '+v.members.length+' 席撤编并永久禁产。'+(elites.length?'撤回精英 '+elites.join('、')+'。':'')+'取消 '+pending.length+' 名待交付成员，退矿 '+v.refund.minerals+'、气 '+v.refund.gas+'，在途损失 '+v.lostPassengers+' 名'+'。'+(id==='EVO-N04'?'永久封闭一个编制槽。':'');
 };
 select.onchange=refresh;refresh();accept.textContent='确认吞噬';cancel.textContent='返回';accept.className=cancel.className='game-button';
 cancel.onclick=()=>dialog.close();accept.onclick=()=>{const c=choices[Number(select.value)];if(w.expedition.shopRevision===revision&&selectEvolutionDonor(w,id,c.family,c.body)){dialog.close();commit();}else{accept.disabled=true;detail.textContent='编制已变化，请返回重新选择。';}};
 dialog.onclose=()=>dialog.remove();dialog.append(heading,select,detail,cancel,accept);document.body.append(dialog);dialog.showModal();
}
