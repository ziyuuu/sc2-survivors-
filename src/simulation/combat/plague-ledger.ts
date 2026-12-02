import type {World} from '../world';
import type {Entity,Point} from '../types';
import {isExperience} from '../zerg-encounters';
import {swarmFormal,swarmNativeRound} from './zerg-swarm-state';
import {equipmentCrit,equipmentRecoveryFactor,equipmentUnitTotals} from '../starship/runtime';
import {restoreLife} from './evolution-combat';
import {unitData} from './expedition-combat';
import {body,cool,emit,member,param,rank,ready,ref,roll,type Entry,type PlagueState,type Stat} from './plague-state';
import type {Fluid,PlagueShort} from '../../data/zerg-plague';
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export function enemy(u:Entity|undefined):u is Entity{return !!u&&u.owner==='zerg'&&u.hp>0&&!isExperience(u)&&!u.summonKind&&!u.temporary&&!u.heldBy&&!u.specialNoLoot&&!u.fun&&!u.attributes.includes('Structure')&&!u.zergSix?.temp;}
export const boss=(u:Entity)=>u.enemyTier==='boss'||u.enemyTier==='lord';
export function neighbors(w:World,center:Point,r:number){const out:Entity[]=[];w.hash.query(center,r+2,b=>{const u=w.entities.get(b.id);if(enemy(u)&&distance(center,u)<=r&&w.visibleTo(u,'terran'))out.push(u);});return out.sort((a,b)=>distance(center,a)-distance(center,b)||a.id-b.id);}
export const list=(s:PlagueState,id:number)=>s.hosts[id]??[];
export function power(w:World,u:Entity,hits=unitData(u).attacks){
 const crit=equipmentCrit(w,u),gear=equipmentUnitTotals(w,u);
 return Math.max(0,swarmNativeRound(w,u,hits)*(1+(w.expedition.plague?.permanent[member(u)]?.attack??0))*(1+gear.attackSpeed)*(1+Math.min(1,crit.chance)*(.75+crit.damage)));
}
export const caps={armor:.6,attack:.45,move:.5,healing:.65};
export function magnitude(s:PlagueState,id:number,stat:Stat,elite=false,without?:Entry){
 const items=list(s,id);if(!items.length&&!s.locks[id])return 0;
 const amp=(rank(s,'G02')?param(s,'G02','magnitude'):1)*(1+(rank(s,'B03')?param(s,'B03','perEntry')*Math.min(8,items.reduce((n,e)=>n+Number(!!e.stat),0)):0));
 let rest=1;for(const e of items)if(e!==without&&e.stat===stat)rest*=1-e.amount*e.scale*amp;
 if(stat==='healing'&&elite&&s.locks[id]>s.tick)rest*=1-param(s,'N07','bossHealingLoss');
 return Math.min(caps[stat]*(elite?.5:1),1-rest);
}
export function statLoss(w:World,u:{id:number;enemyTier?:string},stat:Stat){const s=w.expedition?.plague;return s?magnitude(s,u.id,stat,u.enemyTier==='boss'||u.enemyTier==='lord'):0;}
export const reference=(u:Entity,stat:Stat)=>stat==='armor'?(u.armor>0?u.armor:5):stat==='move'?u.moveSpeed:u.weaponDamage;
export function bonus(w:World,u:Entity,stat:Stat){
 const s=w.expedition.plague;if(!s)return 0;
 return (s.sharedLoans[u.id]?.[stat]??0)+(s.permanent[member(u)]?.[stat]??0)*reference(u,stat)+s.leases.reduce((v,l)=>v+(l.member===member(u)&&l.stat===stat&&l.end>s.tick?l.amount:0),0);
}
export function remove(s:PlagueState,e:Entry){const items=s.hosts[e.target.id];if(!items)return;const at=items.indexOf(e);if(at!==-1)items.splice(at,1);if(!items.length)delete s.hosts[e.target.id];}
export function grant(w:World,u:Entity,t:Entity,card:PlagueShort,base:Fluid,stat:Stat|undefined,amount:number,seconds:number,budget:number,sourceKey=member(u)){
 const s=w.expedition.plague!,items=list(s,t.id),duration=Math.round(seconds*60);
 let e=items.find(e=>e.member===sourceKey&&e.card===card&&e.base===base&&e.stat===stat);
 const first=!items.some(e=>!e.stat),nativeRefresh=e&&!e.copy;
 if(!e){
  if(items.filter(e=>!!e.stat===!!stat).length>=(stat?32:24)){
   const weak=items.filter(e=>(e.copy||e.card==='O03')&&(stat?e.stat===stat:e.base===base)&&e.amount*e.scale<amount).sort((a,b)=>a.amount*a.scale-b.amount*b.scale||a.id-b.id)[0];if(!weak||card==='O03')return;remove(s,weak);
  }
  const firstTick=card==='W02'||card==='W05'?Math.round(60*param(s,card,'firstTickS')):60;
  const id=++s.serial;e={id,line:id,source:ref(u),member:sourceKey,target:ref(t),card,base,stat,power:budget,amount,duration,end:s.tick+duration,next:stat?0:s.tick+firstTick,scale:1,depth:0,step:0,copy:false,moved:false,extension:0,added:0};
  (s.hosts[t.id]??=[]).push(e);
 }else{
  const link=s.links.find(l=>l.end>s.tick&&(l.origin===t.id||l.dest===t.id)&&l.line===e!.line&&l.base===base&&l.member===sourceKey);
  if(link&&rank(s,'N05')){const peer=list(s,link.origin===t.id?link.dest:link.origin).find(v=>v.line===link.line&&v.base===base),dest=peer&&body(w,peer.target);if(peer&&dest){peer.end=Math.max(peer.end,s.tick+Math.round(duration*param(s,'N05','shareDuration')));emit(s,'N05','twin',t,dest,'extend',0,base);s.links.splice(s.links.indexOf(link),1);}}
  if(e.copy){e.line=++s.serial;e.copy=false;e.scale=1;e.moved=false;e.depth=0;e.step=0;}
  e.source=ref(u);e.end=Math.max(e.end,s.tick+duration);e.amount=amount;e.power=budget;e.duration=duration;
 }
 emit(s,card,base,u,t,'apply',amount);
 if(stat&&statLoss(w,t,stat)>0){
  if(rank(s,'G02'))emit(s,'G02',base,u,t,'apply',statLoss(w,t,stat));
  if(rank(s,'B03'))emit(s,'B03',base,u,t,'apply',statLoss(w,t,stat));
 }
 if(!stat&&first&&rank(s,'W07')&&ready(s,'first/'+t.id)&&card!=='O03'){const n=param(s,'W07','extension')*60;e.end+=n;e.added+=n;cool(s,'first/'+t.id,8);emit(s,'W07',base,u,t,'extend',n/60);}
 if(stat&&stat!=='healing'&&(rank(s,'N04')||rank(s,'O02'))&&swarmFormal(w,u)){
  const old=s.leases.find(l=>l.entry===e!.id),limit=rank(s,'N04')?6:4,end=Math.min(e.end,s.tick+limit*60);
  if(old)old.end=end;else if(!nativeRefresh){
   const refValue=reference(u,stat),frac=rank(s,'N04')?param(s,'N04','borrow'):.08;
   const targetValue=stat==='armor'?t.armor:stat==='attack'?t.weaponDamage:t.moveSpeed;
   const room=refValue*frac-s.leases.reduce((v,l)=>v+(l.member===sourceKey&&l.stat===stat?l.amount:0),0);
   const amount=Math.min(room,Math.max(0,statLoss(w,t,stat)-magnitude(s,t.id,stat,boss(t),e))*targetValue*frac);
   if(amount>0){s.leases.push({entry:e.id,source:ref(u),target:ref(t),member:sourceKey,stat,amount,reference:refValue,end});emit(s,rank(s,'N04')?'N04':'O02','borrow',t,u,'borrow',amount);}
  }
 }
 return e;
}
export function spread(w:World,from:Entity,e:Entry,card:PlagueShort,r:number,count:number,scale:number,chance=1,accept:(t:Entity)=>boolean=()=>true,capTick=Infinity,arrived?:(t:Entity)=>void){
 const s=w.expedition.plague!,relay=s.relay>s.tick,scout=!!rank(s,'B08')&&ready(s,'scout/'+e.member),scope=r+(relay?param(s,'N06','nextRange'):0)+(scout?param(s,'B08','radiusAdd'):0);
 const end=Math.min(e.end,capTick);if(e.end<=s.tick||!e.stat&&e.next>end)return 0;
 let free=4;for(const items of Object.values(s.hosts))if(items.some(x=>x.line===e.line))free--;
 const targets=neighbors(w,from,scope).filter(t=>t.id!==from.id&&accept(t)&&w.hasAttackLine(from,t)&&!list(s,t.id).some(x=>x.line===e.line||x.member===e.member&&x.base===e.base&&x.stat===e.stat)&&list(s,t.id).filter(x=>!!x.stat===!!e.stat).length<(e.stat?32:24));
 if(scout)targets.sort((a,b)=>Number(!!list(s,a.id).length)-Number(!!list(s,b.id).length)||distance(a,from)-distance(b,from)||a.id-b.id);
 const chosen=targets.slice(0,Math.max(0,Math.min(free,count+(relay?param(s,'N06','extraTargets'):0))));
 if(!chosen.length||!roll(w,card+'/spread',chance))return 0;
 const carrier:Fluid=card==='O01'?'queen-jelly':card==='N09'?'echo':card==='B05'?'migrate':card==='B07'?'cross':'spread';
 for(const t of chosen){arrived?.(t);const healthy=!list(s,t.id).length;const child={...e,id:++s.serial,target:ref(t),copy:true,scale:e.scale*scale,end,moved:card==='B05'||e.moved};(s.hosts[t.id]??=[]).push(child);emit(s,card,carrier,from,t,'spread',scale,e.base);
  if(scout&&healthy&&ready(s,'scout/'+e.member)){cool(s,'scout/'+e.member,2);emit(s,'B08',carrier,from,t,'spread',scope,e.base);}
  if(relay)emit(s,'N06','relay',from,t,'spread',scope,e.base);
 }
 if(relay){s.relay=0;cool(s,'relay',6);}
 if(rank(s,'N05')&&ready(s,'link/'+e.member)){s.links.push({line:e.line,origin:from.id,dest:chosen[0].id,member:e.member,base:e.base,end:s.tick+60*param(s,'N05','linkDuration')});cool(s,'link/'+e.member,5);emit(s,'N05','twin',from,chosen[0],'spread',0,e.base);}
 return chosen.length;
}
export function leech(w:World,u:Entity|undefined,t:Entity,n:number,dot:boolean){
 const s=w.expedition.plague!;if(!u||u.hp<=0||n<=0)return;
 const g=dot&&rank(s,'G01')?param(s,'G01','lifeSteal'):0,node=rank(s,'N03')?param(s,'N03',dot?'dot':'direct'):0;if(!g&&!node)return;
 const recent=(s.heals[u.id]??[]).filter(h=>h.at>s.tick-60);s.heals[u.id]=recent;
 const cap=Math.max(rank(s,'G01')?param(s,'G01','personalCapHPerSecond'):0,node?param(s,'N03','personalCapHPerSecond'):0);
 const limit=Math.max(0,u.maxHp*cap-recent.reduce((v,h)=>v+h.n,0));
 let unspent=0;const gain=restoreLife(w,u,n*(g+node)*equipmentRecoveryFactor(w,u),u,true,limit,left=>{unspent=left;});
 if(gain>0){recent.push({at:s.tick,n:gain});if(g)emit(s,'G01','heal-film',t,u,'heal',gain*g/(g+node));if(node)emit(s,'N03','leech',t,u,'heal',gain*node/(g+node));if(rank(s,'O01')&&swarmFormal(w,u)&&w.entities.get(s.queen??-1)?.hp)s.share+=gain;}
 const overflow=unspent*g/(g+node);
 if(overflow&&rank(s,'G05')&&ready(s,'overflow/'+u.id)){
  const to=w.allies().filter(v=>v!==u&&v.hp<v.maxHp&&distance(v,u)<=6).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||distance(u,a)-distance(u,b)||a.id-b.id)[0];
  if(to){const got=restoreLife(w,to,overflow*param(s,'G05','fraction'),u);if(got){emit(s,'G05','overflow',u,to,'heal',got);cool(s,'overflow/'+u.id,.5);}}
 }
}
