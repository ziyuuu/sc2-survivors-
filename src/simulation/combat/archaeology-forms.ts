import {fireGuardian,guardianWeapon} from './archaeology-guardian';
import {beginCut,crowned} from './archaeology-signatures';
import {sphereFactor} from './archaeology-roster';
import {ARC_FORMS,STONE_GUARDIAN_WINDUP,WRATHWALKER_SPLASH,type ArcId,type ArcShort} from '../../data/protoss-archaeology';
import type {UnitData} from '../../data/sc2-units';
import type {World} from '../world';
import type {Body,Entity} from '../types';
import {arcRank,av,arcEvent,arcMember} from './archaeology-state';
import {dist,eligible,formal} from './psionic-effects';
import {launchWeaponFlight} from './weapon-flight';

const weapons={
 dragoon:[38,1,6.5,1.55,14], 'stone-guardian':[34,1,4,1.2,0],energizer:[13,1,5,.85,0], scout:[11,2,5.5,.72,0],
 megalith:[22,3,6.5,1.5,10],ascendant:[14,1,5,1.25,0],wrathwalker:[105,1,9,2.2,50],
} as const;
export type AncientForm=keyof typeof weapons;
export function ancientWeaponWindup(form:AncientForm,weapon?:string){
 return form==='wrathwalker'?.9:form==='stone-guardian'&&weapon==='ArcFist'?STONE_GUARDIAN_WINDUP:0;
}
const byFamily=new Map(ARC_FORMS.map(f=>[f.family,f]));
const byForm=new Map(ARC_FORMS.map(f=>[f.id,f]));
export function desiredForm(w:World,u:Entity){
 if(!w.expedition?.archaeology||!formal(u)||u.heroId||u.fun||u.freeConscript)return undefined;
 const form=byFamily.get(u.unitType);return form&&w.expedition.archaeology.ranks[form.card as ArcId]?form.id as AncientForm:undefined;
}
export function configuredSeats(w:World,family:string){
 const f=byFamily.get(family);if(!f||!w.expedition?.archaeology?.ranks[f.card as ArcId])return undefined;
 return Math.max(1,5-av(w,'B03','cutSeats')-av(w,'N03','cutSeats'));
}
export function gloryBonus(w:World,seats:number){
 const key=['soloPct','twoPct','threePct','fourPct'][seats-1];
 return key?av(w,'N03',key):0;
}
export function seatPower(w:World,u:Entity){
 const n=configuredSeats(w,u.unitType);if(!n)return 1;
 return [0,7,3.2,1.95,1.35,1][n]*(1+gloryBonus(w,n)/100);
}
export function formBase(u:Entity,base:UnitData):UnitData{
 const ball=u.arcSphere;if(ball)return {...base,attackDamage:ball.kind==='red'?0:ball.dps*1.2,attackPeriod:1.2,attackRange:3,attacks:1,targetType:ball.kind==='red'?'none':'both',splash:ball.kind==='red'?[]:[{radius:1.5,fraction:1}],bonusDamage:[]};
 if(!u.arcForm)return base;
 const f=byForm.get(u.arcForm)!,[hp,,armor,,speed,radius,flying]=f.body;
 const air=u.arcForm==='scout'&&u.activeWeapon==='ArcAir',data=weapons[u.arcForm];
 const [damage,hits,range,period,bonus]=air?[24,2,6,1.25,6]:u.arcForm==='stone-guardian'&&u.activeWeapon==='ArcEyeAir'?[34,1,7,1.25,0]:u.arcForm==='stone-guardian'&&u.activeWeapon==='ArcFist'?[34,1,.35,1.15,0]:data;
 return {...base,name:f.id,zh:f.name,maxHp:hp,armor,movementSpeed:speed,unitRadius:radius,flying:!!flying,attackDamage:damage,
  attacks:hits,attackRange:range,attackPeriod:period,damagePoint:ancientWeaponWindup(u.arcForm,u.activeWeapon),
  bonusDamage:bonus?[{attribute:'Armored',amount:bonus}]:[],splash:u.arcForm==='wrathwalker'?WRATHWALKER_SPLASH:[],targetType:u.arcForm==='megalith'||u.arcForm==='wrathwalker'?'ground':'both'};
}
export function formVitals(u:Entity){const f=u.arcForm&&byForm.get(u.arcForm);return f?{shields:f.body[1],shieldArmor:f.body[3]}:undefined;}
export function arcStats(w:World,u:Entity){
 const s=w.expedition?.archaeology;if(!s||!formal(u)||u.fun||u.heldBy)return;
 if(u.arcSphere){
  const b=u.arcSphere,m=sphereFactor(b);u.maxHp=b.hp*m;u.maxShield=b.shield*m;u.armor=b.armor;u.shieldArmor=b.shieldArmor;
  u.weaponDamage=b.kind==='red'?0:b.dps*1.2*m;u.attackRange=3;u.attackPeriod=1.2;u.cloaked=false;u.maxEnergy=0;u.energy=0;
 }
 const f=u.arcForm,form=f?byForm.get(f):undefined,id=form?.card.slice(4) as ArcShort|undefined;
 const seat=f?seatPower(w,u):1,orange=f?1+av(w,'O03','ancientOffPct')/100:1,defense=f?1+av(w,'O03','ancientDefensePct')/100:1;
 const formWeapon=id?av(w,id,id==='B08'?'heavyPct':id==='G08'?u.activeWeapon==='ArcAir'?'airPct':'groundPct':'weaponPct'):0;
 u.weaponDamage*=seat*orange*(1+formWeapon/100)*(1+av(w,'W01','weaponPct')/100);
 u.maxHp*=seat*defense;u.maxShield=(u.maxShield??0)*seat*defense*(1+av(w,'W05','shieldPct')/100)*(1+(id?av(w,id,'shieldPct'):0)/100);
 u.armor+=av(w,'W02','armor');u.shieldArmor=(u.shieldArmor??0)+av(w,'W02','armor');
 u.attackPeriod/=1+av(w,'W03','hastePct')/100;if(u.attackRange>=2.5)u.attackRange+=av(w,'W03','range');
 const fort=w.entities.get(s.independent.fort?.id??-1),hero=s.spirit&&w.heroEntity(s.spirit);
 if(fort&&fort.hp>0&&dist(fort,u)<=av(w,'O01','auraRadius')){u.armor+=av(w,'O01','armor');u.shieldArmor=(u.shieldArmor??0)+av(w,'O01','armor');u.weaponDamage*=1+av(w,'O01','weaponPct')/100;u.shieldRegen=(u.shieldRegen??0)*(1+av(w,'O01','regenPct')/100);}
 if(u.heroId&&u.heroId===s.spirit){const k=1+av(w,'O02','statPct')/100;u.weaponDamage*=k;u.maxHp*=k;u.maxShield=(u.maxShield??0)*k;}
 else if(hero&&hero.hp>0&&dist(hero,u)<=5)u.weaponDamage*=1+av(w,'O02','auraPct')/100;
 if(f==='ascendant'){u.maxEnergy=125;u.energyRegen=2.5;}
}
export function chooseArcWeapon(w:World,u:Entity,target:Body){
 if(u.arcForm!=='scout'&&u.arcForm!=='stone-guardian')return;
 const next=u.arcForm==='stone-guardian'?guardianWeapon(w,u,target):target.flying?'ArcAir':'ArcGround';
 if(u.activeWeapon!==next){u.activeWeapon=next;w.refreshStats(u);}
}
export function fireAncient(w:World,u:Entity,target:Body,crit:number){
 if(!u.arcForm)return false;
 u.lastArcWeapon=u.activeWeapon;
 const base=weapons[u.arcForm],card=byForm.get(u.arcForm)!.card.slice(4) as ArcShort;
 const state=arcMember(w.expedition.archaeology!,u.id,u.bornAt);
 if(u.arcForm==='scout'){
  if(target.flying&&state.interceptLoaded){arcEvent(w,'G08','intercept',u,target,2,u.id,target.id);state.interceptLoaded=false;state.groundSinceIntercept=false;state.lastIntercept=w.time;}
  if(!target.flying){state.groundSinceIntercept=true;if(w.time-(state.lastIntercept??-4)>=4)state.interceptLoaded=true;}
 }
 const bonuses=(u.arcForm==='scout'&&target.flying?6:base[4])?[{attribute:'Armored',amount:(u.arcForm==='scout'?6:base[4])*w.growth(u).damage*seatPower(w,u)*(1+av(w,'O03','ancientOffPct')/100)}]:[];
 const primary=()=>w.attackHit(u,target,u.weaponDamage,bonuses,u.arcForm==='scout'?2:1,0,true,crit);
 arcEvent(w,card,'launch',u,target,u.weaponDamage,u.id,target.id);
 const king=crowned(w,u),r=arcRank(w,'N07');
 if(u.arcForm==='megalith'&&'unitType' in target){beginCut(w,u,target as Entity,crit);return true;}
 if(u.arcForm==='dragoon'||u.arcForm==='wrathwalker'||u.arcForm==='scout'&&target.flying){
  const second=king&&(u.arcForm==='dragoon'||u.arcForm==='scout')?[...w.entities.values()].filter(e=>eligible(w,e)&&e.id!==target.id&&(u.arcForm==='scout'?e.flying:e.flying!==target.flying)&&w.canFireAt(u,e)).sort((a,b)=>dist(u,a)-dist(u,b)||a.id-b.id)[0]:undefined;
  if(!launchWeaponFlight(w,u,target,bonuses,0,crit,u.arcForm==='scout'&&!second?2:1))primary();
  if(second){const shot=structuredClone(u);const scale=u.arcForm==='dragoon'?[.6,.75,.9][r-1]:1;shot.weaponDamage*=scale;launchWeaponFlight(w,shot,second,bonuses.map(b=>({...b,amount:b.amount*scale})),0,crit,1,false);}
 }else if(u.arcForm==='stone-guardian'){
  fireGuardian(w,u,target,crit,king?r:0);
 }else if(u.arcForm==='scout'&&king){
  primary();const dx=target.x-u.x,dz=target.z-u.z,d=Math.hypot(dx,dz)||1,cos=Math.cos([30,37.5,45][r-1]*Math.PI/360);
  w.hash.query(u,u.attackRange,t=>{const e=w.entities.get(t.id);if(e&&e.id!==target.id&&!e.flying&&eligible(w,e)&&dist(e,u)<=u.attackRange&&(dx*(e.x-u.x)+dz*(e.z-u.z))>=cos*d*dist(u,e)){w.attackHit(u,e,u.weaponDamage*.5,[],2,0,false,crit);arcEvent(w,'G08','strafe',u,e,u.weaponDamage*.5,u.id,e.id);}});
 }else primary();
 return true;
}
