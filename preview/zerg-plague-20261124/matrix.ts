import {PLAGUE_CARDS, PLAGUE_FLUIDS, plagueWeapon, venomProfiles, type PlagueShort} from '../../src/data/zerg-plague';
import {SC2_UNITS, type UnitType} from '../../src/data/sc2-units';
import {ELITES} from '../../src/data/elites';
import {HEROES} from '../../src/data/heroes';
import {cardGroups} from './options';

const weapons: [UnitType,string,string?][]=[
 ['zergling','快爪'],['roach','酸液'],['baneling','爆酸'],['ravager','酸弹'],
 ['hydralisk','近身快爪'],['hydralisk','远射骨刺'],['queen','近身镰爪','Talons'],
 ['queen','对地投射','TalonsMissile'],['queen','对空酸刺','AcidSpines'],
 ['lurker','地刺'],['mutalisk','刃虫'],['corruptor','寄生孢子'],['ultralisk','重刃'],
 ['aberration','重刃'],['devourer','酸液'],['infestor','感染弹'],['swarm_host','母体'],
 ['viper','腐蚀喷吐'],['brood_lord','巢虫炮击'],
];
type Row={label:string;elites?:string[];cells:Partial<Record<PlagueShort,string>>};
const statNames={armor:'削甲',attack:'降攻',move:'减速',healing:'抑疗'} as const;
const rows:Row[]=weapons.map(([unit,label,active])=>{
 const {melee,venom,spine}=plagueWeapon(unit,active,label==='近身快爪');
 const cells:Row['cells']={W06:'战死使周围敌人降攻',G09:'破盾可留下削甲酸洼',B06:'挨打可使攻击者降攻'};
 if(unit!=='swarm_host')Object.assign(cells,{P02:'命中可降攻、削甲、减速',P03:'命中可使普通或精英倒戈',G03:'可引爆目标已有毒伤'});
 if(melee){
  cells.W01={fast:'削甲',heavy:'降攻',scythe:'抑疗'}[melee];
  cells.W02={fast:'流血 · 4跳',heavy:'髓裂 · 3跳',scythe:'镰痕 · 6跳'}[melee];
  cells.W08='延长已有减速';
 }
 if(venom){
  const v=venomProfiles[venom];
  for(const card of ['W03','W04'] as const)cells[card]=PLAGUE_FLUIDS[v[card][0]].name+' · '+statNames[v[card][1]];
  cells.W05=PLAGUE_FLUIDS[v.W05[0]].name+' · '+v.W05[1]+'跳';
  if(venom!=='volatile')cells.B07='远毒击中爪伤可向后传播减益';
 }
 if(spine)cells.W09='穿刺已削甲主目标可抑疗';
 if(melee||unit==='baneling'){cells.B04='近身疫雾持续伤';cells.N01='红雾强化原疫雾';cells.N08='蚀雾轨迹持续伤';}
 return {label:SC2_UNITS[unit].zh+' · '+label,elites:Object.values(ELITES).filter(e=>e.family===unit).map(e=>e.name),cells};
});
rows.push(
 {label:'母虫英雄 · 毒虫之王',cells:{O01:'疫环传播已有毒伤、减益'}},
 {label:'灾害幼体',cells:{O03:'幼疫持续伤与削甲，可传播'}},
 {label:'普通蝗虫、巢虫及受控体',cells:{}},
 {label:Object.values(HEROES).filter(h=>h.race==='zerg').map(h=>h.name).join('、'),cells:{}},
 {label:'已有病征／全军触发',cells:{W07:'延长首次毒伤',G02:'增强已有减益',G06:'移动延长减速',G07:'爪伤与毒液相遇时续时',G08:'同兵连击强化下一跳',B01:'传播原生持续毒伤',B02:'传播原生减益',B03:'按份数增强减益',B05:'死亡时迁移剩余毒伤',B08:'延距传播到无病征目标',B09:'停步且被削甲、减速时留下减速胶膜',P01:'更强时可把一跳替换为黑金',N02:'结清或末跳后可复发',N05:'链接两宿主，可共享一次续时',N06:'病敌死亡强化下次传播',N07:'三种有效减益时封疗，首领抑疗',N09:'爆炸向幸存者传播病征'}}
);
const tables=document.querySelector('#tables')!,nav=document.querySelector('#groups')!;
for(const [key,label] of Object.entries(cardGroups)){
 const cards=PLAGUE_CARDS.filter(c=>c.short[0]===key);
 const head=document.createElement('h2');head.id=key;head.textContent=label;
 const link=document.createElement('a');link.href='#'+key;link.textContent=label;nav.append(link);
 const wrap=document.createElement('div');wrap.className='scroll';const table=document.createElement('table');
 const header=table.createTHead().insertRow();
 const th=(row:HTMLTableRowElement,value:string)=>{const cell=document.createElement('th');cell.textContent=value;row.append(cell);return cell;};
 th(header,'单位与武器');
 for(const card of cards){const a=document.createElement('a');a.href='./?card='+card.id+'&rank=3';a.textContent=card.name;th(header,'').append(a);}
 const body=table.createTBody();
 for(const row of rows){const tr=body.insertRow();const title=th(tr,row.label);
  if(row.elites?.length){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='同武器精英';details.append(summary,row.elites.join('、'));title.append(details);}
  for(const card of cards){const td=tr.insertCell();td.textContent=row.cells[card.short]??'-';if(!row.cells[card.short])td.className='empty';}}
 wrap.append(table);tables.append(head,wrap);
}
