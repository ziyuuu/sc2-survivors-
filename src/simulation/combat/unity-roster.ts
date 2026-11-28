import type {World} from '../world';
import type {Body,Entity,Point} from '../types';
import {equipmentRosterMember} from '../starship/members';
import {formal,dist} from './psionic-effects';
import {unityValue as value,unityRank, type UnityState} from './unity-state';
import type {UnityShort} from '../../data/protoss-unity';
import contract from '../../../docs/project/protoss-unity-contract-20261127.json';
import {movementRadius} from '../movement/steering';

export function trueMember(w:World,u:Entity){return formal(u)&&u.hp>0&&!u.heldBy&&!u.fun&&!u.freeConscript&&equipmentRosterMember(w,u);}
export function family(u:Entity){return u.heroId?'hero/'+u.heroId:u.unitType;}
interface Roster {tick:number;size:number;state:UnityState;members:Entity[];families:Map<string,Entity[]>}
const cached=new WeakMap<World,Roster>();
export function invalidateUnityRoster(w:World){cached.delete(w);}
export function roster(w:World){
 const old=cached.get(w);
 if(old&&old.tick===w.tick&&old.size===w.entities.size&&old.state===w.expedition.unity)return old;
 const members=w.allies().filter(u=>trueMember(w,u)).sort((a,b)=>a.id-b.id),families=new Map<string,Entity[]>();
 for(const u of members){const key=family(u),list=families.get(key);if(list)list.push(u);else families.set(key,[u]);}
 const r={tick:w.tick,size:w.entities.size,state:w.expedition.unity!,members,families};cached.set(w,r);return r;
}
export const amp=(w:World)=>1+value(w,'N04','mainBenefitPct')/100;
export function friends(w:World,u:Entity,army=false){const r=roster(w);return (army||unityRank(w,'N04')?r.members:r.families.get(family(u))??[]).filter(v=>v.id!==u.id&&v.hp>0&&!v.heldBy);}
export function crowd(w:World,u:Entity,id:'W02'|'G01'|'B04'){const v=value(w,id,'limitPct');if(!v)return 0;const n=friends(w,u).length;return v*.01*amp(w)*n/(n+4);}
export function receipt(w:World,id:UnityShort,source:Point&{id?:number},target:Point&{id?:number},amount:number,phase?:'launch'|'impact'){
 const s=w.expedition.unity,r=unityRank(w,id);if(!s||!r||!(amount>0))return;
 s.log.push({id,serial:++s.serial,at:w.time,from:{x:source.x,z:source.z},to:{x:target.x,z:target.z},source:source.id??0,target:target.id??0,amount,rank:r,...(phase?{phase}:{})});
 if(s.log.length>128)s.log.splice(0,32);
 if(id!=='N04'&&unityRank(w,'N04')&&['W01','W02','W04','W05','W06','W07','W08','W09','G01','G03','G04','G06','G07','G08','G09','B04','B06','B07','B09','P02','P06','N01','N05','N06','N07','N08','N09'].includes(id)&&w.time>=(s.clocks.extendedCue??0)){s.clocks.extendedCue=w.time+.7;receipt(w,'N04',source,target,amount);}
}
export function sampled(w:World,id:UnityShort,u:Entity,t:Entity,amount:number,period=.55){
 const s=w.expedition.unity;if(!s||amount<=0||!unityRank(w,id))return;
 const key='view/'+id+'/'+ref(u);
 if(w.time<(s.clocks[key]??0))return;s.clocks[key]=w.time+period;receipt(w,id,u,t,amount);
}
export function aura(w:World,type:keyof typeof contract.defaults.familyAura){
 const base=value(w,'P02','firstPct');if(!base)return 0;let n=0;
 for(const family of contract.defaults.familyAura[type])if(roster(w).families.get(family)?.some(u=>u.hp>0))n++;
 return base*.01*amp(w)*2*(1-.5**n);
}
export function strength(w:World,u:Entity){
 if(!w.expedition.unity||!trueMember(w,u))return 1;
 const n=value(w,'W03','perBodyPct')?roster(w).members.filter(v=>v.hp>0).length:0;
 return (1+crowd(w,u,'W02'))*(1+n*value(w,'W03','perBodyPct')/100)*(1+aura(w,'attack'))*(1+(u.heroId?value(w,'P04','statPct')/100:0));
}
export function unitySpacing(w:World,b:Body){
 if(!w.expedition.unity||!('unitType' in b))return 1;
 const u=b as Entity;return !u.heroId&&trueMember(w,u)?1-value(w,'W05','radiusCutPct')*.01*amp(w):1;
}
export function unityContact(w:World,a:Body,b:Body){
 return movementRadius(a)*(a.owner===b.owner?unitySpacing(w,a):1)+movementRadius(b)*(a.owner===b.owner?unitySpacing(w,b):1);
}
export const ref=(u:Entity)=>u.id+':'+u.bornAt;
export function restoreShield(w:World,id:UnityShort,source:Entity,u:Entity,raw:number){
 const amount=Math.max(0,Math.min((u.maxShield??0)-(u.shield??0),raw));
 if(amount>0){u.shield=(u.shield??0)+amount;if(id==='N07')sampled(w,id,source,u,amount,.2);else receipt(w,id,source,u,amount);}return amount;
}
function missing(u:Entity){return (u.maxShield??0)-(u.shield??0);}
export function mostWoundedShield(list:Entity[],ratio:boolean){return list.reduce<Entity|undefined>((best,u)=>{
 const score=(v:Entity)=>missing(v)/(ratio?(v.maxShield||1):1);
 return missing(u)>0&&(!best||score(u)>score(best)||score(u)===score(best)&&u.id<best.id)?u:best;
},undefined);}
export function memberArrived(w:World,u:Entity){
 invalidateUnityRoster(w);if(!trueMember(w,u)||u.heroId)return;
 const s=w.expedition.unity!;s.legacy=s.legacy.filter(p=>p.family!==family(u)||p.slot!==u.slot);
 const v=value(w,'W07','shieldPct')*.01*amp(w);if(!v)return;
 const ally=mostWoundedShield(friends(w,u),true);
 for(const t of ally?[u,ally]:[u])restoreShield(w,'W07',u,t,(t.maxShield??0)*v);
}
export function naturalBudget(w:World,u:Entity,amount:number){
 if(!w.expedition.unity||!trueMember(w,u))return amount;
 const sync=value(w,'G06','ratePct'),transfer=value(w,'N07','transferPct');
 if(!sync&&!transfer)return amount;
 const peers=friends(w,u);
 if(sync&&missing(u)>0&&peers.some(v=>missing(v)>0&&w.time-(v.lastDamagedAt??-Infinity)>=(v.shieldDelay??0))){const gain=amount*sync*.01*amp(w);amount+=gain;
  if(missing(u)>0)sampled(w,'G06',u,u,Math.min(missing(u),gain));}
 if(transfer&&missing(u)<=1e-8){const t=mostWoundedShield(peers,true);if(t)amount-=restoreShield(w,'N07',u,t,amount*transfer*.01*amp(w));}
 return amount;
}
export function moveUnity(w:World,u:Entity,speed:number,goal:Point){
 const s=w.expedition.unity;if(!s||!trueMember(w,u)||speed<=0)return speed;
 const factor=value(w,'G02','closeGapPct')*.01;
 if(factor){let fastest=u.moveSpeed;for(const v of roster(w).members)if(v.hp>0)fastest=Math.max(fastest,v.moveSpeed);if(u.moveSpeed>0){const add=speed*(fastest/u.moveSpeed-1)*factor;speed+=add;if(add>0)sampled(w,'G02',u,u,add);}}
 if((s.clocks['areaMove/'+ref(u)]??0)>w.time)speed*=1+value(w,'B07','speedPct')*.01;
 if(!unityRank(w,'W09'))return speed;
 const peers=friends(w,u);if(!peers.length)return speed;
 const center={x:0,z:0};for(const v of peers){center.x+=v.x/peers.length;center.z+=v.z/peers.length;}
 const gap=dist(u,center),key='catch/'+ref(u);
 if(gap<=1.5){delete s.clocks[key];return speed;}
 if(gap>3)s.clocks[key]=1;
 const toward=(goal.x-u.x)*(center.x-u.x)+(goal.z-u.z)*(center.z-u.z);
 if(s.clocks[key]&&toward>0){const extra=speed*value(w,'W09','speedPct')*.01*amp(w);sampled(w,'W09',u,u,extra);return speed+extra;}return speed;
}
