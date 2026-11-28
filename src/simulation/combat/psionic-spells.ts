import {receipt as unityReceipt} from './unity-roster';
import {unityCast,unityImpact} from './unity-music';
import {unityValue} from './unity-state';

import {cue,site} from './psionic-presentation';
import type {World} from '../world';
import type {Entity,Point} from '../types';
import {localCrystal,stageKey,member,param,rank,roll,type PsionicAction} from './psionic-state';
import {allies,attack,budget,dist,eligible,energize,formal,landed,log,matured,nativeHit,nearby,nearestOther,payBlood,pos,power,schedule,shield} from './psionic-effects';
import {cluster} from './protoss-six';
import {PURIFICATION_NOVA} from '../../data/protoss-six';
import {movementIntent} from './tactics/intent';
import {restoreLife} from './evolution-combat';

export function nativeCast(w:World,u:Entity,t:Point,kind:string,amount:number,paid:number,copy=false){
 if(u.temporaryKind==='unity-echo'){
  const e=w.expedition.unity?.echoes.find(p=>p.id===u.id);
  const strength=e?.kind==='hero'?unityValue(w,'O01','powerPct')*.01:unityValue(w,'G03','attackPct')*.01*(1+unityValue(w,'N05','attackBonusPct')*.01)*(1+unityValue(w,'N04','mainBenefitPct')*.01);
  return amount*strength;
 }
 if(!copy&&w.expedition.unity&&formal(u)){
  if(u.abilityReady&&u.abilityReady>w.time)u.abilityReady=w.time+(u.abilityReady-w.time)*(1-unityValue(w,'P03','cooldownCutPct')*.01);
  amount=unityCast(w,u,t,kind,amount,paid);
 }
 const s=w.expedition.psionic;if(!s||!formal(u))return amount;
 const m=member(u),offensive=kind!=='guardian'&&kind!=='field';
 const value=amount*(param(w,'P02','powerPct')/100+(amount>0&&offensive?power(w,u):1));
 if(rank(w,'P02'))payBlood(w,u,6,'P02');
 if(!copy&&paid&&rank(w,'B09')&&m.overflow>=10){m.overflow=0;u.energy=Math.min(u.maxEnergy,u.energy+paid*param(w,'B09','refundPct')/100);log(w,'B09',u.id,u.id,paid*param(w,'B09','refundPct')/100);}
 if(!copy&&rank(w,'N06')){const v=nearestOther(w,u);if(v){member(v).clocks.relay=w.time+4;cue(w,'N06','grant',site(u),site(v));}}
 if(!copy&&roll(w,param(w,'B04','chancePct'))){const a=schedule(w,'recast',u,t,w.time+.35,amount,0,'B04');a.talent=kind;}
 if(!copy&&offensive&&rank(w,'B06')&&amount>0)schedule(w,'blast',u,t,w.time+.7,amount*param(w,'B06','budgetPct')/100,2.5,'B06');
 if(copy)cue(w,'B04','cast',site(u),site(t),value);
 log(w,copy?'B04':kind,u.id,0,value);return value;
}
function action(w:World,a:PsionicAction){
 const u=w.entities.get(a.source),t=w.entities.get(a.target);
 if(a.kind==='field')return;
 if(a.kind==='beam'){if(u&&t&&eligible(w,t)){w.attackHit(u,t,a.amount,[],1,0,false,1,{enemyFactor:1,apm:false,direct:true});w.visual('support-flight',u,t);}return;}
 if(a.kind==='nova'){
  let total=0,hits=0;
  for(const v of nearby(w,a,a.radius).filter(v=>!v.flying)){
   const before=v.hp+(v.shield??0);w.hit(v,a.amount,[],1,'terran',0,0,a.source,false,false,a.amount);
   const loss=Math.max(0,before-v.hp-(v.shield??0));
   if(loss){hits++;total+=loss;if(u){if(w.expedition.unity)unityImpact(w,u,v,a.amount,loss,'nova:'+a.sequence,true);nativeHit(w,u,v,a.amount,true,'nova:'+a.sequence);}}
  }
  if(a.talent==='unity-spirit'&&total>0)unityReceipt(w,'N01',a.from??a,a,total,'impact');
  log(w,'nova-impact',a.source,0,total,a,hits);
  if(u)w.visual('skill-impact',u,a);return;
 }
 if(!u)return;
 if(a.kind==='recast'){if(u.hp<=0||movementIntent(w,u))return;
  if(a.talent==='guardian'){const f=w.expedition.spells.find(f=>f.kind==='guardian'&&f.source===u.id);if(f){nativeCast(w,u,u,'guardian',0,0,true);f.until=w.time+9;}return;}
  if(!nearby(w,a,3).length)return;
  const value=nativeCast(w,u,a,a.talent!,a.amount,0,true);
  if(a.talent==='nova')schedule(w,'nova',u,a,w.time+PURIFICATION_NOVA.flightS,value,PURIFICATION_NOVA.radius);
  else if(a.talent==='field'){const f=w.expedition.psionic!.actions.find(f=>f.kind==='field'&&f.source===u.id&&dist(f,a)<.1);if(f)f.until=w.time+4.5;}
  else if(a.talent==='storm'){const f=w.expedition.spells.find(f=>f.kind==='storm'&&f.source===u.id);if(f)w.expedition.spells.push({...f,id:w.nextId++,x:a.x,z:a.z,next:w.time+f.period,until:w.time+f.period*8,amount:value/8});}
  else if(a.talent==='lightning')lightning(w,u,a,value);
  w.visual('skill-launch',u,a);return;
 }
 if(a.kind==='brand'){if(t&&eligible(w,t)){attack(w,u,t,'P05',a.amount+Math.min(a.budget??0,(t.psiEnemy?.brandLoss??0)*.3));if(t.psiEnemy)delete t.psiEnemy.brandLoss;}return;}
 if(a.kind==='return'){if(t&&eligible(w,t))attack(w,u,t,'P06',a.amount,true,false,'return:'+a.sequence,true,1,a.from?site(a.from):undefined);return;}
 const center=t&&(a.kind==='mark'||a.kind==='conversion')?t:a;
 if(a.kind==='conversion'&&t?.hp&&!t.enemyTier)w.hit(t,t.hp+(t.shield??0)+t.armor+1,[],1,'terran',0,1,u.id,false,false,0,false,false,false,{trueDamage:true});
 if(a.card)cue(w,a.card,'pulse',site(u),site(center),a.amount,'action:'+a.sequence,a.radius);
 if(a.card==='O02')log(w,'column-impact',u.id,0,a.radius,center);
 let first:Entity|undefined;
 for(const v of nearby(w,center,a.radius))if(attack(w,u,v,a.card!,a.amount,true,false,'action:'+a.sequence))first??=v;
 if(first&&a.card&&['B06','B08','O02','B03','N03'].includes(a.card))landed(w,u,first,budget(w,u),'action:'+a.sequence);
 if(a.kind==='conversion'&&t?.enemyTier)return;
 if(a.kind==='conversion')for(const v of allies(w)){shield(w,v,(v.maxShield??0)*param(w,'P03','restoreSPct')/100,'P03',u);energize(w,v,param(w,'P03','energy'));}
 w.visual('support-impact',u,center,undefined,undefined,{supportRadius:a.radius});
}
function lightning(w:World,u:Entity,center:Point,damage:number){
 const hits:Entity[]=[];let from=site(u),t=nearby(w,center,1)[0];
 while(t&&hits.length<3){hits.push(t);attack(w,u,t,'P06',damage,true,false,'lightning:'+w.tick,false,1,from,'chain');from=site(t);t=nearby(w,t,4*(1+param(w,'N01','rangeFreqPct')/100)).find(v=>!hits.includes(v))!;}
 hits.reverse();for(const [i,v] of hits.entries()){const a=schedule(w,'return',u,v,w.time+.5+i/60,damage*.6,0,'P06',v.id);a.from=site(hits[Math.max(0,i-1)]);}
}
export function psionicTick(w:World){
 const s=w.expedition.psionic;if(!s)return;
 const stage=stageKey(w);
 if(s.stage&&s.stage!==stage){s.actions=[];s.impacts=[];delete s.lastFront;}s.stage=stage;
 const pending=s.actions;s.actions=[];
 for(const a of pending){
  const t=w.entities.get(a.target);
  if((a.kind==='mark'||a.kind==='conversion')&&t){a.x=t.x;a.z=t.z;if(t.hp<=0)a.at=w.time;}
  if(a.kind==='field'){if((a.until??0)>w.time)s.actions.push(a);}
  else if(a.at>w.time+1e-8)s.actions.push(a);else action(w,a);
 }
 if(!Object.keys(s.ranks).length)return;
 const army=allies(w),actors=army.length?army:w.allies().filter(v=>v.hp>0&&v.psi?.quantum);
 if(!actors.length)return;
 const center={x:actors.reduce((n,v)=>n+v.x,0)/actors.length,z:actors.reduce((n,v)=>n+v.z,0)/actors.length};
 const enemies=nearby(w,center,28).filter(t=>actors.some(u=>w.hasAttackLine(u,t)&&(u.attackTarget===t.id||t.attackTarget===u.id||w.edgeDistance(u,t)<=Math.max(4,u.attackRange,u.unitType==='disruptor'?9:0))));
 const active=enemies.length>0;
 if(active)s.active+=1/60;
 if(!army.length)return;
 const due=(key:string,period:number)=>{if(['collapse','hand','brand','lightning','columns'].includes(key))period/=1+param(w,'N01','rangeFreqPct')/100;if(s.active+1e-8<(s.clocks[key]??period))return false;s.clocks[key]=s.active+period;return true;};
 const veteran=(p:Point)=>army.reduce((a,b)=>dist(b,p)<dist(a,p)||dist(b,p)===dist(a,p)&&b.id<a.id?b:a);


 if(active&&rank(w,'G01')&&!s.crystal&&!w.battlefieldPointerHeld&&w.time+1e-8>=w.battlefieldCursorUntil&&!w.input.x&&!w.input.z){
  s.crystal={...center,stage,until:w.time+60,next:w.time+2};log(w,'G01',0,0,60);cue(w,'G01','grant',site(center),site(center));w.visual('support-pulse',veteran(center),center);
 }
 const crystal=localCrystal(w);
 if(s.crystal&&w.time+1e-8>=s.crystal.next){
  s.crystal.next+=2;
  if(crystal){const source=veteran(crystal);for(const v of army)if(dist(v,crystal)<=param(w,'G01','radius'))shield(w,v,(v.maxShield??0)*param(w,'G01','restoreSPct')/100,'G01',source);w.visual('support-pulse',source,crystal);}
 }
 if(s.crystal&&s.crystal.until<=w.time+1e-8)delete s.crystal;
 if(rank(w,'N03')){s.capacity=army.reduce((n,v)=>n+(v.maxShield??0),0)*param(w,'N03','capacitySPct')/100;
  if(!s.poolInitialized){s.poolInitialized=true;s.pool=s.capacity;}else s.pool=Math.min(s.capacity,s.pool+(w.time>=s.damaged+3?s.capacity*param(w,'N03','regenPctPerS')/6000:0));}
 if(rank(w,'W08'))for(const v of army){const m=member(v);
  if(m.origin&&movementIntent(w,v)){const d=dist(m.origin,v);if(d>0&&d<1){m.distance=Math.min(6,m.distance+d);if(m.distance>=6&&w.time>=(m.clocks.march??0)){m.distance=0;m.clocks.march=w.time+6;shield(w,v,(v.maxShield??0)*param(w,'W08','restoreSPct')/100,'W08');}}}m.origin=pos(v);}
 if(rank(w,'B08')){if(active&&!movementIntent(w))s.lastFront=center;else if(s.lastFront&&movementIntent(w)&&dist(center,s.lastFront)>=4&&w.time>=(s.clocks.retreat??0)){const p=s.lastFront,u=veteran(p),d=budget(w,u)*param(w,'B08','totalAPct')/200;delete s.lastFront;s.clocks.retreat=w.time+8;for(const delay of [0,.5])schedule(w,'blast',u,p,w.time+delay,d,3,'B08');}}
 if(!active)return;
 if(rank(w,'W06')&&due('energy',4))for(const v of army)if(v.maxEnergy){const before=v.energy;energize(w,v,param(w,'W06','energy'));log(w,'W06',v.id,v.id,v.energy-before);}
 if(rank(w,'G03')&&due('regen',1))for(const v of army)if(v.maxShield&&(v.shield??0)>=v.maxShield){const before=v.hp;restoreLife(w,v,v.maxHp*param(w,'G03','healHPct')/100*matured(w,v),v);if(v.hp>before)log(w,'G03',v.id,v.id,v.hp-before);}
 if(rank(w,'P01')&&due('collapse',2)&&roll(w,param(w,'P01','chancePct'))){const radius=param(w,'P01','radius'),t=cluster(w,center,enemies,radius).best!,u=veteran(t);
  cue(w,'P01','center',site(center),site(t),0,'collapse:'+w.tick,radius);let first:Entity|undefined;
  for(const e of nearby(w,t,radius))if(attack(w,u,e,'P01',e.enemyTier?budget(w,u)*param(w,'P01','trueAPct')/100:(e.hp+(e.shield??0)+e.armor+1),false,true))first??=e;
  if(first)landed(w,u,first,budget(w,u),'collapse:'+w.tick);}
 if(rank(w,'P04')&&due('hand',param(w,'P04','periodS'))){const targets=nearby(w,center,4).filter(t=>!t.flying),angle=(t:Point)=>Math.atan2(t.z-center.z,t.x-center.x);
  const arcs=targets.map(t=>({aim:t,hits:targets.filter(e=>Math.cos(angle(e)-angle(t))>=.5-1e-8)})).sort((a,b)=>b.hits.length-a.hits.length);const arc=arcs[0],hit=arc?.hits??[],u=veteran(center);if(arc)cue(w,'P04','cleave',site(center),site(arc.aim),0,'hand:'+w.tick,4);let first:Entity|undefined;for(const t of hit)if(attack(w,u,t,'P04',budget(w,u)*param(w,'P04','hitAPct')/100))first??=t;if(first)landed(w,u,first,budget(w,u),'hand:'+w.tick);}
 if(rank(w,'P05')&&due('brand',6)){const priority=(t:Entity)=>['normal','elite','boss','lord'].indexOf(t.enemyTier??'normal');const t=[...enemies].sort((a,b)=>priority(b)-priority(a)||a.id-b.id)[0],u=veteran(t);
  (t.psiEnemy??={}).brandLoss=0;schedule(w,'brand',u,t,w.time+3,budget(w,u)*param(w,'P05','hitAPct')/100,0,'P05',t.id).budget=budget(w,u);}
 if(rank(w,'P06')&&due('lightning',6)){const t=enemies[0],u=veteran(t);lightning(w,u,t,nativeCast(w,u,t,'lightning',budget(w,u)*param(w,'P06','outAPct')/100,0));}
 if(rank(w,'O02')&&due('columns',2)&&roll(w,param(w,'O02','chancePct'))){for(let i=0;i<param(w,'O02','columns');i++){
  const t=enemies[i%enemies.length],u=veteran(t);schedule(w,'blast',u,t,w.time+.5,budget(w,u)*(i?1.2:2),2.5,'O02');w.visual('support-pulse',u,t,undefined,undefined,{supportRadius:2.5});}}
 if(rank(w,'O01')){const slots=param(w,'O01','members');
  while((s.clocks.quantumSlots??0)<slots){const p=w.freePosition('dark_templar',center);if(!p)break;
   const v=w.addUnit('dark_templar','terran',p.x,p.z,Math.max(...army.map(v=>v.rank)));v.temporary=true;member(v).quantum=true;s.clocks.quantumSlots=(s.clocks.quantumSlots??0)+1;log(w,'O01',v.id,v.id,v.rank);}}
}
