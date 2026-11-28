import {giveEquipmentBarrier} from '../../src/simulation/starship/defense';
import {World} from '../../src/simulation/world';
import {UNITY_BY_ID,type UnityShort} from '../../src/data/protoss-unity';
import {applyUnity} from '../../src/simulation/progression/unity-acquisition';
import {newUnity} from '../../src/simulation/combat/unity-state';
import {campaignTerrain,chooseCampaignMap} from '../../src/data/campaign-map';
import type {FamilyId} from '../../src/data/races';
import {heroTrials,type ShowcaseOption} from './options';
import {deployExpeditionHero} from '../../src/simulation/combat/expedition-heroes';
import {updateExpeditionProduction} from '../../src/simulation/expedition-production';
import type {HeroRecord} from '../../src/simulation/types';

class Arena extends World {override get duration(){return Infinity;}}
const partners:Partial<Record<UnityShort,UnityShort[]>>={
 B02:['G03'],B06:['G03'],B08:['B03'],G09:['G03'],N04:['W01','W02'],N05:['G03'],N06:['W01'],N08:['G03']
};
export function scenario(o:ShowcaseOption,_unit=''){
 const seed=1127,card=UNITY_BY_ID[o.id],id=card.short;
 const w=new Arena({seed,race:'protoss',waves:false,sandbox:true,obstacles:[],terrain:campaignTerrain(chooseCampaignMap(seed))});
 w.start();w.entities.clear();w.pods=[];w.expedition.ledger=[];w.encounters.enabled=w.missions.enabled=false;
 w.anchor={x:0,z:0,facing:0};w.trail=[{x:0,z:0}];w.expedition.tech.storm=1;w.wallet.minerals=w.wallet.gas=12000;
 const casters=['W08','B04','B09','P03','P05','N03'].includes(id);
 const mixed=['W03','G02','B01','P02','N02','N04','O03'].includes(id);
 const types:FamilyId[]=casters?['high_templar','high_templar','stalker','stalker']:mixed?['stalker','zealot','stalker','dark_templar','high_templar']:['stalker','stalker','stalker'];
 if(o.cargo==='nova'||o.cargo==='scarab')types.splice(0,types.length,...(o.cargo==='nova'?['disruptor','zealot','disruptor']:['reaver','zealot','reaver']) as FamilyId[]);
 if(o.cargo==='quartet')types.splice(0,types.length,'high_templar','stalker','stalker','zealot');
 if(id==='W07')types.fill('zealot');
 if(id==='W08'||id==='B09')types[2]='high_templar';
 for(const t of types)w.expedition.tech['unlock.'+t]=1;
 w.expedition.familySlots=[...new Set(types)];for(const g of w.expedition.building!.groups)g.enabled=id==='W07';
 const share=['W01','B01','P04','N01','N06'].includes(id);
 const allies=types.map((t,i)=>w.addFamilyMember(t,{x:(i%3-1)*(share?2.2:id==='B07'?.56:1.05),z:Math.floor(i/3)*(share?-2.1:-1.3)}));
 for(const [i,u] of allies.entries()){
  if(['G05','O02'].includes(id))u.hp*=.5;
  if(['G06','N07','G09','W07','B09'].includes(id)){u.shield=id==='N07'&&!i?u.maxShield:(u.maxShield??0)*.25;u.lastDamagedAt=-20;}
  if(['P01','G07'].includes(id)&&!i)u.shield=2;
  if(['N09','B05'].includes(id)&&!i){u.shield=0;u.hp=1;}
  if(casters)u.energy=id==='W08'&&i===1?0:u.maxEnergy;
  if(['W09','G02'].includes(id)&&i===2)u.z=-6;
 }
 if(['P04','O01'].includes(id)){
  const key=o.cargo.slice(5);const hero:HeroRecord={id:o.cargo.startsWith('hero.')&&Object.hasOwn(heroTrials,key)?key as keyof typeof heroTrials:'zeratul',rank:1,entityId:null,skillReady:0,awaitingSpawn:false,revivePaid:false};
  w.heroes.set(hero.id,hero);deployExpeditionHero(w,hero,false);
 }
 const support:UnityShort[]=o.cargo==='quartet'&&id==='O02'?['G04','G05','N02','N03']:partners[id]??[];
 for(const k of support)applyUnity(w,('UNI-'+k) as typeof o.id);
 for(let i=0;i<Math.min(o.rank,card.maxRank);i++)applyUnity(w,o.id);
 const s=w.expedition.unity??=newUnity(seed);s.rng=id==='N05'&&o.cargo==='split'?487199:1980;
 if(card.purchase==='orange'&&o.rank)s.active=(o.rank-1)*120;
 const count=o.cargo==='boss'?1:id==='B07'?3:share?4:8;
 for(let i=0;i<count;i++){
  const air=o.cargo==='air',quickDeath=id==='G08'||id==='B08';
  const u=w.addUnit(air?'mutalisk':id==='B07'?'ravager':i%3?'roach':'hydralisk','zerg',(i%3-1)*.85,(casters?5.6:4.4)+Math.floor(i/3)*.85);
  if(o.cargo==='boss')u.enemyTier='boss';u.hp=u.maxHp=quickDeath?60+i*15:o.cargo==='boss'?30000:2600;
  if(['N08','W09','G02'].includes(id))u.z+=5;
  if(o.cargo==='split')u.stoppedUntil=8;
  if(id==='P06'){u.stoppedUntil=4.6;for(const v of allies)v.stoppedUntil=4.6;}
  if(id==='W07'){u.z+=6;u.stoppedUntil=12;}
 }
 if(id==='W07'){updateExpeditionProduction(w,.1);const order=w.expedition.ledger.find(v=>v.state==='training');
  if(order){updateExpeditionProduction(w,order.remaining+.01,false);const pod=w.pods.find(p=>p.jobId===order.id);if(pod){pod.x=0;pod.z=1;}}}
 if(id==='W09'||id==='G02')w.issueMove({x:0,z:5});
 const focus=o.cargo==='split'?'固定抽样种子，观察同一家族连续补出三席。':id==='N08'?'第一只幻影在前方接敌时点击撤离，可观察它留守后归队。':id==='W07'?'接应运输舱，观察补员落地时的回盾。':card.purchase==='orange'&&o.rank>1?'成熟预设 · 已有 '+(o.rank-1)*120+' 秒有效交战。':
 support.length?'配合 '+support.map(k=>UNITY_BY_ID[('UNI-'+k) as typeof o.id].name).join('、'):'';
 return {world:w,support,focus,extraModels:id==='O03'?['colossus' as const]:[]};
}

export function prepareSoak(w:World,label:string,projections=true){
 if(label==='five-families'){
  w.expedition.familySlots.push('reaver');w.addFamilyMember('reaver',{x:0,z:-1.8});
  if(projections)for(const id of ['UNI-G03','UNI-N01','UNI-N05','UNI-W01','UNI-B01'] as const)applyUnity(w,id);
 }
 const enemies=[...w.entities.values()].filter(u=>u.team==='enemy');
 // A measured squad barrier and durable targets hold the same arena for two minutes.
 for(const u of w.allies())giveEquipmentBarrier(w,u,'soak',100000,130);
 for(const u of enemies){u.maxHp=u.hp=200000;u.weaponDamage=1;}
}
