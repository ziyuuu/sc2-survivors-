import {World} from '../../src/simulation/world';
import {campaignTerrain,chooseCampaignMap} from '../../src/data/campaign-map';
import {PSIONIC_BY_ID,type PsionicShort} from '../../src/data/protoss-psionic';
import {protossSix} from '../../src/data/protoss-six';
import type {FamilyId} from '../../src/data/races';
import {applyPsionic} from '../../src/simulation/progression/psionic-acquisition';
import {member,psionicState} from '../../src/simulation/combat/psionic-state';
import type {ShowcaseOption} from './options';

const support:Partial<Record<PsionicShort,PsionicShort[]>>={G01:['W02'],G02:['W02'],N08:['G02','W02'],W03:['W02'],G04:['W02'],G07:['W01'],B01:['W02'],B07:['W02'],B09:['W06'],N01:['W02'],N05:['W02'],N07:['W02']};
class Trial extends World {override get duration(){return Infinity;}}
export function scenario(option:ShowcaseOption,unit:string){
 const card=PSIONIC_BY_ID[option.id],k=card.short,seed=1126;
 const w=new Trial({race:'protoss',seed,waves:false,sandbox:true,terrain:campaignTerrain(chooseCampaignMap(seed)),obstacles:[]});
 w.start();w.entities.clear();w.pods=[];w.expedition.ledger=[];w.missions.enabled=w.encounters.enabled=false;
 for(const g of w.expedition.building!.groups)g.enabled=false;
 w.anchor={x:0,z:0,facing:0};w.trail=[{x:0,z:0}];w.expedition.tech.storm=1;
 const only=protossSix(unit);
 const casters=['W03','W06','B04','B06','B09','P02','N06'].includes(k);
 const melee=['W01','G07','G08','N04','P04'].includes(k);
 const family:FamilyId=only?unit:casters?'high_templar':melee?'zealot':'stalker';
 const team:FamilyId[]=only&&unit==='disruptor'?[family,'zealot','stalker']:only?[family]:casters?[family,'sentry','stalker']:k==='G07'?['zealot','sentry']:k==='G03'?['stalker','sentry']:k==='G08'?['zealot','stalker']:k==='N09'||k==='N07'?['stalker','adept','zealot']:k==='W09'||k==='N05'||k==='N02'?[family,'adept',family]:[family];
 w.expedition.familySlots=[...new Set(team)];
 for(const f of team)w.expedition.tech['unlock.'+f]=1;
 for(const [i,f] of team.entries()){
  const point=only&&unit==='disruptor'?(i===1?{x:0,z:3.65}:i===2?{x:1.8,z:1.0}:{x:0,z:0}):{x:(i-(team.length-1)/2)*1.1,z:0};
  const u=w.addFamilyMember(f,point);
  if(!only&&k==='G03')u.hp*=.48;
  if(!only&&k==='B09'&&option.rank&&u.maxEnergy)member(u).overflow=10;
  if(!only&&k==='O03'&&option.rank)member(u).count=11;
  if(!only&&k==='W08')u.shield=(u.maxShield??0)*.3;
  if(!only&&['B03','N02','N05','N08'].includes(k)){u.shield=i?u.maxShield:2;if(k==='N05'&&!i)u.hp=1;}
  if(!only&&['W06','G07'].includes(k))u.energy=5;
  if(!only&&['B09','B04','B06','W03','P02','N06'].includes(k))u.energy=u.maxEnergy;
 }
 if(!only){for(const id of support[k]??[])applyPsionic(w,'PSI-'+id as typeof option.id);
  for(let i=0;i<(card.purchase==='orange'?Math.min(1,option.rank):option.rank);i++)applyPsionic(w,option.id);
 }
 const s=w.expedition.psionic??=psionicState(seed);
 // These scenarios replay a deterministic, legal first roll at every rank.
 if(!only&&['P01','P03','O02','B04','B01','G04'].includes(k))s.rng=1980;
 if(!only&&card.purchase==='orange'&&option.rank)s.active=(option.rank-1)*120;
 const solo=option.cargo==='boss'||!only&&['G06','G08','N09'].includes(k),close=!only&&(melee||['P04','N05','B03','N02','N03'].includes(k));
 const lanes:Record<string,number>={dark_templar:2.9,supplicant:4.5,reaver:7.1,disruptor:6.5,tempest:9,mothership:6.7};
 const num=solo?1:8;
 for(let i=0;i<num;i++){
  const air=option.cargo==='air'||(!only&&k==='G09'||unit==='tempest')&&i%2===1;
  const firstLine=only?lanes[unit]:close?1.5:4.6;
  const e=w.addUnit(air?'mutalisk':i%3===1?'roach':'zergling','zerg',(i%3-1)*.85,firstLine+Math.floor(i/3)*.85,1,'special');
  if(unit!=='disruptor'||option.cargo!=='solo'){e.weaponDamage=only?1:3;e.moveSpeed=Math.min(1,e.moveSpeed);}
  if(unit==='dark_templar')e.detector=i===1;
  e.maxHp=e.hp=solo?3200:only&&unit==='disruptor'?e.maxHp:!only&&k==='W09'?22:only?260:480;
  if(solo)e.enemyTier='boss';if(unit==='tempest'&&air&&i===1)e.attributes.push('Massive');
  if(!only&&k==='N05')e.weaponDamage=i===0?5:1;
  if(!only&&['G03','G05'].includes(k))e.nextShotAt=6;
 }
 return {world:w,card,only,extraModels:!only&&k==='O01'?['dark_templar']:[],support:only?[]:support[k]??[]};
}
