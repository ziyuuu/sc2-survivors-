import {World} from '../../src/simulation/world';
import {ARC_BY_ID,ARC_FORMS,type ArcShort,type ArcId} from '../../src/data/protoss-archaeology';
import {campaignTerrain,chooseCampaignMap} from '../../src/data/campaign-map';
import type {FamilyId} from '../../src/data/races';
import {applyArc} from '../../src/simulation/progression/archaeology-acquisition';
import type {ShowcaseOption} from './options';

class Battlefield extends World {override get duration(){return Infinity;}}
export function scenario(o:ShowcaseOption){
 const card=ARC_BY_ID[o.id],id=card.short,seed=1128;
 const w=new Battlefield({race:'protoss',seed,waves:false,sandbox:true,obstacles:[],terrain:campaignTerrain(chooseCampaignMap(seed))});
 w.start();w.entities.clear();w.pods=[];w.expedition.ledger=[];w.encounters.enabled=w.missions.enabled=false;
 w.trail=[{x:0,z:0}];w.anchor={x:0,z:0,facing:0};w.wallet.minerals=w.wallet.gas=12000;
 for(const group of w.expedition.building!.groups)group.enabled=false;
 const configured=ARC_FORMS.find(f=>f.id===o.cargo);
 const form=ARC_FORMS.find(f=>f.card===o.id)??configured??ARC_FORMS[id==='P02'?1:0];
 const seats=['B03','N03','N07','N08','B05','P01','P02','P03','P04','P06','O03'].includes(id);
 const ball=['B01','N01','P05'].includes(id);
 const phaseTrial=id==='G01'&&o.cargo==='phase-flight';
 const blastTrial=id==='B08'&&o.cargo==='blast';
 const signature=ARC_FORMS.some(f=>f.card===o.id)&&['signature','captain'].includes(o.cargo);
 const guardianTrial=id==='G02'&&(o.cargo.startsWith('eye-')||o.cargo==='fist');
 const party:FamilyId[]=blastTrial?['colossus']:phaseTrial?['stalker']:signature?[form.family as FamilyId,...(id==='G05'?['stalker','adept'] as FamilyId[]:id==='B08'?['stalker'] as FamilyId[]:[])]:id==='G02'&&(o.cargo==='boss'||guardianTrial)?['zealot']:
 ball?['dark_templar','dark_templar','high_templar','high_templar']:
 seats?Array.from({length:id==='N08'||id==='P06'?1:5},()=>form.family as FamilyId):
 ARC_FORMS.some(f=>f.card===o.id)?[form.family as FamilyId,form.family as FamilyId,'stalker']:
 ['W07','G07'].includes(id)?['zealot','zealot']:['stalker','zealot','stalker'];
 w.expedition.familySlots=[...new Set(party)];
 for(const family of party){w.expedition.tech['unlock.'+family]=1;w.expedition.building!.tech['unlock.'+family]=1;}
 const team=party.map((f,i)=>w.addFamilyMember(f,{x:(i%3-1)*1.15,z:-Math.floor(i/3)*1.2}));
 if(ball)for(const u of team){u.rank=5;w.refreshStats(u,true);}
 const support:ArcShort[]=[];
 if(seats)support.push(form.card.slice(4) as ArcShort);
 if(id==='P05'||id==='N01')support.push('B01');
 if(id==='N03'&&/^with-b03-[123]$/.test(o.cargo))for(let i=0;i<Number(o.cargo.at(-1));i++)support.push('B03');
 if(o.cargo==='overlap')for(const other of ['G06','N05','N06'] as const)if(other!==id)support.push(other);
 for(const k of support)applyArc(w,('ARC-'+k) as ArcId);
 for(let rank=0;rank<Math.min(card.maxRank,o.rank);rank++)applyArc(w,o.id);
 if(signature&&o.rank>0&&o.cargo==='captain')for(let i=0;i<o.rank;i++)applyArc(w,'ARC-N07');
 if(guardianTrial&&o.rank>0&&/^eye-crown-[123]$/.test(o.cargo))for(let i=0;i<Number(o.cargo.at(-1));i++)applyArc(w,'ARC-N07');
 if(id==='N08')w.addFamilyMember('high_templar',{x:1,z:-5});
 if(card.purchase==='orange'&&o.rank)w.expedition.archaeology!.active=(o.rank-1)*120;
 if(id==='B05'){
  team[0].rank=4;w.refreshStats(team[0],true);
  for(const group of w.expedition.building!.groups)group.enabled=true;
 }
 for(const u of team){
  if(id==='W09'){u.slowFactor=.5;u.slowUntil=4;}
  if(['W08','N06','P01','B05','N08'].includes(id)){u.shield=id==='W08'?1:0;if(id==='B05'&&u===team[0]||id==='N08')u.hp=1;}
  if(id==='G09')u.hp*=.45;
  if(id==='G03')u.nextShotAt=4;
  if(u.arcForm==='ascendant')u.energy=75;
 }
 if(phaseTrial){
  const u=team[0];u.x=-2.7;u.z=0;u.prev={x:u.x,z:u.z};u.facing=u.attackFacing=Math.PI/2;
  const target=w.addUnit('roach','zerg',2.7,.65);
  target.x=2.7;target.z=.65;target.prev={x:target.x,z:target.z};
  target.hp=target.maxHp=3200;target.stoppedUntil=60;w.hash.rebuild(w.entities.values());
 }
 if(guardianTrial){
  const u=team[0];u.x=0;u.z=0;u.prev={x:0,z:0};u.facing=u.attackFacing=0;
  const air=o.cargo==='eye-air',fist=o.cargo==='fist',z=air?6.8:fist?1.05:3.9;
  const xs=air||fist?[0]:o.cargo.startsWith('eye-crown')?[0,-1.4,1.74,-2.08,3.4]:[0,-.94,.94,2.95];
  for(const x of xs){
   const t=w.addUnit(air?'banshee':'marine','zerg',x,z);t.x=x;t.z=z;t.prev={x,z};t.stoppedUntil=3600;
   t.armor=0;t.hp=t.maxHp=5000;t.maxShield=t.shield=0;
  }
  w.hash.rebuild(w.entities.values());
 }
 if(blastTrial){
  const u=team[0];u.x=-2.8;u.z=0;u.prev={x:u.x,z:u.z};u.facing=u.attackFacing=Math.PI/2;
  // One armored priority target, two nearby light troops, an outer-ring
  // troop, an out-of-range troop and an aircraft over the impact.
  const targets=[['roach',2.4,0],['zergling',2.95,.56],['zergling',2.14,-.82],
   ['zergling',3.8,-.6],['zergling',4.65,.68],['mutalisk',2.9,.78]] as const;
  for(const [type,x,z] of targets){
   const t=w.addUnit(type,'zerg',x,z);t.x=x;t.z=z;t.prev={x,z};t.hp=t.maxHp=2000;
   t.shield=t.maxShield=t.armor=0;t.stoppedUntil=t.nextShotAt=3600;
  }
  w.hash.rebuild(w.entities.values());
 }
 if(signature){
  const air=id==='G08',split=id==='G01'||air,reserves=id==='B08';
  const positions=split?[[0,3],[-1,air?8.3:4],[1.2,air?8.5:4.3]]:id==='B07'?[[0,2.5],[0,4.4],[3,7]]:[[0,2.7],[0,4.1],[1.4,3.4]];
  team.forEach((u,i)=>{u.x=id==='G05'?(i===0?-2.8:i===1?1:2.4):i*1.35;u.z=0;u.prev={x:u.x,z:0};u.facing=u.attackFacing=0;});
  positions.forEach(([x,z],i)=>{
   const flying=split&&i>0,t=w.addUnit(flying?'mutalisk':'roach','zerg',x,z);
   t.x=x;t.z=z;t.prev={x,z};t.armor=0;t.hp=t.maxHp=reserves&&i===0?5:3200;
   t.stoppedUntil=flying&&air?.3:60;
   if(id==='B07'&&i===2||reserves)t.enemyTier='elite';
  });
  if(reserves)team[1].nextShotAt=.32;
  w.hash.rebuild(w.entities.values());
 }
 const count=phaseTrial||blastTrial||signature||guardianTrial||o.cargo==='empty'?0:o.cargo==='boss'?1:10;
 for(let i=0;i<count;i++){
  const type=o.cargo==='air'||(id==='G08'||id==='N07'&&['dragoon','scout'].includes(form.id))&&i%2?'mutalisk':i%3?'roach':'zergling';
  const e=w.addUnit(type,'zerg',(i%3-1)*.9,3.3+Math.floor(i/3)*.9);
  if(o.cargo==='boss'||id==='B04'&&i===0){e.enemyTier='boss';e.hp=e.maxHp=30000;}
  else if(id==='G07')e.hp=e.maxHp=12+i*3;
  else e.hp=e.maxHp=1000;
  if(id==='P06'&&o.cargo==='solo'){
   e.x=(i%2)*.55;e.z=2+i*.57;e.prev={x:e.x,z:e.z};
   if(i<3){e.weaponDamage=43;e.nextShotAt=0;}
  }
 }
 if(id==='B05'){
  const veteran=team[0];veteran.x=0;veteran.z=3;veteran.prev={x:0,z:3};
  const last=team[team.length-1];last.z=-8;last.prev={x:last.x,z:-8};
  const order=w.nextJob++,pod=w.spawnPod('stalker',{x:0,z:-9},order,1);
  pod.status='opening';pod.guardTypes=[];pod.resolvedAt=0;pod.nextExitAt=2.5;
  w.expedition.ledger.push({id:order,family:'stalker',line:'gateway',facilityIds:[w.expedition.facilities[0].id],remaining:0,state:'risk',podId:pod.id,passengers:[{paid:{minerals:125,gas:50},purpose:'body',status:'waiting',entityId:null}]});
 }
 const focus=[phaseTrial?'看中央炮口的蓝色相位弹飞向右侧地靶。':'',signature?(o.cargo==='captain'?'队长携带同档冠器。':'只启用本家族基础被动。'):'',guardianTrial?(o.cargo==='eye-air'?'靶在空中，展开战场记录查看每轮单次扣血。':o.cargo==='fist'?'贴身地靶持续三轮。第三轮观察右拳落点和碎石震波。':'地靶起始生命各 5000。比较中靶、侧靶与扫线外靶的剩余生命。'):'',id==='B05'?'后方增援舱正在开舱，前方Ⅳ衔队员已重伤。':'',o.cargo==='empty'?'空地，可点击移动或撤离观察字阵原位。':'',support.length?'配合 '+[...new Set(support)].map(k=>ARC_BY_ID[('ARC-'+k) as ArcId].name).join('、'):'',
 card.purchase==='orange'&&o.rank>1?'成熟预设 · 已有 '+(o.rank-1)*120+' 秒有效交战。':''].filter(Boolean).join('　');
 return {world:w,focus:blastTrial?'看重炮击中蟑螂时，近处与外沿的跳虫分别扣血。远处的跳虫和空中的飞龙可作对照。展开战场记录可查看剩余生命。':focus};
}
