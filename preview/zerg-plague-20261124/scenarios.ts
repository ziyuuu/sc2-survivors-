import {World} from '../../src/simulation/world';
import {PLAGUE_BY_ID,PLAGUE_FLUIDS,type PlagueShort,type PlagueId} from '../../src/data/zerg-plague';
import {SC2_UNITS,type UnitType,type CombatUnitType} from '../../src/data/sc2-units';
import {campaignTerrain,chooseCampaignMap} from '../../src/data/campaign-map';
import {applyPlague} from '../../src/simulation/progression/plague-acquisition';
import {giveEquipmentBarrier} from '../../src/simulation/starship/defense';
import type {ShowcaseOption} from './options';
const support:Partial<Record<PlagueShort,PlagueShort[]>>={
 W07:['W05'],W08:['W04'],W09:['W03'],G01:['W05'],G02:['W03'],G03:['W05'],G04:['W05','B01'],G05:['W05','G01'],G06:['W04'],G07:['W01','W05'],G08:['W05'],
 B01:['W05'],B02:['W03'],B03:['W03','W04'],B05:['W05'],B07:['W02','W03','W05'],B08:['W05','B01'],B09:['W03','W04'],
 P01:['W05'],P04:['W01','W02','W03','W04'],P05:['W05'],P06:['W03','W04'],
 N01:['B04','G04','W05'],N02:['W05','G03'],N03:['W05'],N04:['W03','P02'],N05:['W05','B01','W03','B02'],N06:['W05','B01','W06'],N07:['P02'],N08:['B04'],N09:['W05','W06','P03'],
 O01:['W03','W05','G01'],O02:['P02','W03'],
};
const melee=new Set<PlagueShort>(['W01','W02','W08','G07','B04','P04','N01','N08']);
const roachMixtures:{id:string;label:string;cards:PlagueShort[]}[]=[
 {id:'acid-resin',label:'蟑螂 · 腐蚀＋粘稠',cards:['W03','W04']},
 {id:'acid-blight',label:'蟑螂 · 腐蚀＋瘟疫',cards:['W03','W05']},
 {id:'resin-blight',label:'蟑螂 · 粘稠＋瘟疫',cards:['W04','W05']},
 {id:'three-venoms',label:'蟑螂 · 三毒同喷',cards:['W03','W04','W05']},
 {id:'three-venoms-gold',label:'蟑螂 · 三毒与黑金',cards:['W03','W04','W05','P01']},
];
class Trial extends World {override get duration(){return Infinity;}}
export function plagueScenario(option:ShowcaseOption){
 const {id,rank,cargo}=option,c=PLAGUE_BY_ID[id],k=c.short;
 const portrait=cargo==='orange-art'&&(k==='O01'||k==='O03');
 const seed=portrait?1125:1124; // The industrial floor makes local refraction visible at combat zoom.
 const w=new Trial({race:'zerg',seed,waves:false,sandbox:true,terrain:campaignTerrain(chooseCampaignMap(seed)),obstacles:[]});
 w.start();w.entities.clear();w.expedition.zerglingPairs=[];w.expedition.ledger=[];w.pods=[];w.missions.enabled=w.encounters.enabled=false;
 for(const g of w.expedition.building!.groups)g.enabled=false;
 w.anchor={x:0,z:0,facing:0};w.trail=[{x:0,z:0}];
 const options=[{id:'solo',label:'独立实战'},{id:'five',label:'五兵集火'},{id:'boss',label:'首领对照'}];
 if(k==='W01'||k==='W02')options.push({id:'hydra-close',label:'快爪 · 近战刺蛇'},{id:'ultralisk',label:'重刃 · 雷兽'},{id:'heavy',label:'重刃 · 畸变体'},{id:'scythe',label:'镰爪 · 虫后'});
 options.push({id:'combo',label:k==='O01'?'母虫疫环与接力':k==='O02'?'借值与永久留存':k==='O03'?'幼疫与死亡回响':'结清、续病与黑金'});
 if(k==='O01'||k==='O03')options.push({id:'orange-art',label:k==='O01'?'母虫 · 熔蜡流淌':'幼体 · 周身毒雾'});
 if(k==='W09')options.push({id:'lurker',label:'潜伏者 · 地刺'},{id:'queen-spine',label:'虫后 · 对地投刺'});
 const venomCard=k==='W03'||k==='W04'||k==='W05';
 const mixtures=roachMixtures.filter(v=>v.cards.includes(k));
 options.push(...mixtures.map(({id,label})=>({id,label})));
 const mixture=mixtures.find(v=>v.id===cargo);
 if(venomCard)options.push({id:'roach-shot',label:'蟑螂 · 酸液弹道'},{id:'volatile',label:'毒爆 · 爆酸'},{id:'infective',label:'感染虫 · 疫孢'},{id:'ravager',label:'破坏者 · 酸液'},{id:'devourer',label:'吞噬者 · 酸液'},{id:'viper',label:'飞蛇 · 喷吐'},{id:'queen-air',label:'虫后 · 对空酸刺'},{id:'mixed',label:'三种武器 · 三牌同购'},{id:'spine',label:'刺蛇 · 物理骨刺'});
 const family:UnitType=cargo==='queen-air'?'queen':cargo==='hydra-close'?'hydralisk':cargo==='ultralisk'||cargo==='viper'||cargo==='ravager'||cargo==='devourer'?cargo:cargo==='lurker'?'lurker':cargo==='queen-spine'?'queen':cargo==='volatile'?'baneling':cargo==='infective'?'infestor':cargo==='spine'||k==='W09'?'hydralisk':cargo==='heavy'?'aberration':cargo==='scythe'?'queen':k==='P04'||k==='N08'?'ultralisk':melee.has(k)?'zergling':'roach';
 w.expedition.familySlots=[...new Set<UnitType>([family,'hydralisk','roach','zergling',...(cargo==='mixed'?['infestor','baneling'] as UnitType[]:[])])];
 for(const f of w.expedition.familySlots)w.expedition.tech['unlock.'+f]=1;
 const needs=mixture?[]:support[k]??[],extra:PlagueShort[]=mixture?(rank?mixture.cards:[]):cargo==='mixed'?['W03','W04','W05']:cargo!=='combo'?[]:k==='O01'?['N06','N05','W05','B01']:k==='O02'?['N04','W01','P02']:k==='O03'?['N02','N09','W06']:['W05','G03','P01','G01','N02','N03'];
 for(const key of new Set([...needs,...extra]))if(key!==k){for(let i=0;i<(mixture?rank:key[0]==='N'?1:3);i++)applyPlague(w,'ZPL-'+key as PlagueId);}
 for(let i=0;i<(c.purchase==='orange'?Math.min(1,rank):rank);i++)applyPlague(w,id);
 const s=w.expedition.plague;if(s&&c.purchase==='orange'&&rank)s.active=(rank-1)*7200;
 const count=portrait?1:cargo==='mixed'?3:cargo==='five'||['N06','N09','G04','P03','B08','N05'].includes(k)?5:['O03','B04','B07','G05','O01','N01'].includes(k)?3:1;
 // Side-on lanes expose the flight between the muzzle and the target, including air units below the panel.
 const sideLane=portrait||!!mixture||['roach-shot','devourer','ravager','viper','queen-air','infective'].includes(cargo);
 const team=Array.from({length:count},(_,i)=>w.addFamilyMember(cargo==='mixed'?(['roach','baneling','infestor'] as const)[i]:k==='B07'&&i===1?'zergling':family,sideLane?{x:-2.5,z:2.9}:{x:(i%3-1)*1.16,z:.4-Math.floor(i/3)*1.15},5));
 if(['W08','W09','G07','P04','N01'].includes(k))team.push(w.addFamilyMember('roach',{x:.6,z:1},5));
 const lead=team[0],short=melee.has(k)||cargo==='volatile'||cargo==='mixed',r=short?1.4:4.4;
 if(['N03','G01','O01'].includes(k))for(const u of team)u.hp*=.42;
 if(k==='G05'&&team[1])team[1].hp*=.25;
 if(k==='W06'||k==='N09'){lead.hp=1;if(team.length===1)w.addFamilyMember('hydralisk',{x:1,z:-1},5);}
 const singleWeapon=(k==='W01'||k==='W02')&&cargo!=='five'&&cargo!=='combo';
 const foes=sideLane||singleWeapon||cargo==='boss'||cargo==='mixed'||k==='W09'||k==='P04'?1:['W03','W05','G08','N02','P01','O02'].includes(k)&&cargo!=='combo'?1:8;
 for(let i=0;i<foes;i++){
  const t=w.addUnit(cargo==='queen-air'?'mutalisk':k==='G06'?'ultralisk':'roach','zerg',sideLane?(portrait?5.4:2.5):(i%3-1)*1.25,sideLane?2.9:r+Math.floor(i/3)*1.2);
  const weak=['N06','N09','B05','P05'].includes(k);
  t.hp=t.maxHp=weak&&i<5?260+90*i:24000;t.armor=k==='P01'?0:8;
  t.weaponDamage=['P06','G09','B06','W06','N09'].includes(k)?lead.maxHp*.24+i:1;
  t.moveSpeed=k==='G06'?1.4:.22;t.attackRange=7;t.nextShotAt=k==='N09'?5:1.5;
  if(k==='N09'){t.z=i<2?1.9:4.4+(i%2)*.3;t.hp=t.maxHp=12000;}
  if(cargo==='boss')t.enemyTier='boss';
  if(k==='W09'){t.z=5;t.stoppedUntil=60;}
  if(k==='G06'){t.z+=2;t.attackRange=1;t.moveSpeed=.95;}
  const base=SC2_UNITS[t.unitType];t.nativeStatScale={hp:t.maxHp/base.maxHp,damage:t.weaponDamage/base.attackDamage,move:t.moveSpeed/base.movementSpeed,period:1,armor:t.armor-base.armor};
 }
 if(k==='G09')for(const u of team)giveEquipmentBarrier(w,u,'trial-start',5,20);
 if(k==='N08')w.issueMove({x:5,z:3});
 w.hash.rebuild(w.entities.values());
 return {world:w,leadId:lead.id,focus:c.brief,context:[...new Set([...needs,...extra])].filter(v=>v!==k).map(v=>PLAGUE_BY_ID[`ZPL-${v}`].name).join('、'),nearClock:false,options,extraModels:(k==='O03'?['zerg_broodling']:k==='O01'?['queen']:[]) as CombatUnitType[]};
}
export function readScene(w:World,scene:ReturnType<typeof plagueScenario>){
 const s=w.expedition.plague,entries=Object.values(s?.hosts??{}).flat();
 return {time:w.time,leadId:scene.leadId,kills:w.stats.kills,damage:w.stats.damage,healed:w.stats.healed,dots:entries.filter(e=>!e.stat).length,debuffs:entries.filter(e=>e.stat).length,totals:s?.totals??{},maturity:s?.active??0,
  hosts:Object.entries(s?.hosts??{}).map(([id,rows])=>({id:+id,name:SC2_UNITS[w.entities.get(+id)!.unitType].zh,entries:rows.map(e=>({name:PLAGUE_FLUIDS[e.base].name,member:e.member,left:(e.end-s!.tick)/60}))})),
  events:(s?.receipts??[]).map(r=>({at:r.tick/60,card:PLAGUE_BY_ID[`ZPL-${r.card}`].name,name:PLAGUE_FLUIDS[r.fluid].name,value:r.value}))};
}
