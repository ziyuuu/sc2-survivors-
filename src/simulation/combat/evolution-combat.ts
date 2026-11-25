import {evolutionCue,markFluid,type EvolutionCue} from './evolution-presentation';
import {expeditionWeaponBonuses,unitData} from './expedition-combat';
import {cloneCombatSource} from '../starship/runtime';
import {SC2_UNITS} from '../../data/sc2-units';
import {weaponFlightSpeed} from './weapon-flight';
import type {EvolutionArc} from './evolution-state';
import {traitShot,tickTraits,tickTraitBiles,traitValue} from './evolution-traits';
import {movementIntent} from './tactics/intent';
import {inPool,applyPoolHealing,matureLarvae} from './evolution-orange';
import type {World} from '../world';
import type {Body,Entity} from '../types';
import type {FamilyId} from '../../data/races';
import {isExperience} from '../zerg-encounters';
import {evoBody,evEvent,measure,rank,value,evolutionRoll} from './evolution-state';
import {eligible,receiveGenes,reserveCap,updateTemplate} from './evolution-members';
import {chaseTemplate,mergeGenes} from './evolution-genes';
import {fuseFamily,safeDonors} from '../progression/evolution-acquisition';
import {observeRecovery} from '../observation';

const distance=(a:Body,b:Body)=>Math.hypot(a.x-b.x,a.z-b.z);
export function combatCredit(w:World,body:Entity|undefined,enemy:Body|undefined,amount:number){
 const s=w.expedition?.evolution;if(!s||!body||amount<=0||!enemy||!('unitType'in enemy)||enemy.owner!=='zerg'||!eligible(w,body)&&!body.heroId)return;
 s.familyQuiet[body.unitType]=w.time;
 if(isExperience(enemy)||(enemy as Entity).summonKind||w.economicTargets.has(enemy.id))return;
 evoBody(body).cooldowns.active=w.time+6;
}
export function recordRepair(w:World,u:Entity,source:Entity|number|string|undefined,life:number){
 if(!eligible(w,u)||life<=0)return;const b=evoBody(u),n=Math.min(life,b.wound);if(!n)return;
 b.wound-=n;b.repaired+=n;if(!b.blade)b.bladeRecovery+=n;
 if(n>0)b.cooldowns.active=w.time+6;
 const healer=typeof source==='object'?source:typeof source==='number'?w.entities.get(source):undefined;
 if(healer&&healer!==u&&eligible(w,healer)){const h=evoBody(healer);h.cooldowns.active=w.time+6;h.repaired+=n;}
}
export function restoreLife(w:World,u:Entity,raw:number,source:Entity|number|string|undefined,count=true,limit=Infinity,onOverflow?:(left:number)=>void){
 const s=w.expedition.evolution;
 if(raw<=0||u.hp<=0)return 0;
 const finish=(gain:number)=>{if(gain>0){if(count)w.stats.healed+=gain;observeRecovery(w,source,u,gain);}return gain;};
 if(!s||(!eligible(w,u)&&!inPool(w,u))){const gain=Math.max(0,Math.min(u.maxHp-u.hp,raw,limit));u.hp+=gain;onOverflow?.(Math.max(0,Math.min(raw,limit)-gain));return finish(gain);}
 const b=evoBody(u),amount=Math.min(limit,raw*(eligible(w,u)?1+value(s,'W04',.1,.15,.2)+value(s,'N03',.15,.25,.35)+(b.healBoost>w.time?value(s,'B08',.15,.25,.35):0):1));
 const pool=applyPoolHealing(w,u,amount),use=pool??Math.min(amount,Math.max(0,u.maxHp-u.hp));
 if(pool===undefined)u.hp+=use;measure(s,pool===undefined?'实际恢复':'共享生命恢复',use);
 if(use>0&&rank(s,'W04')&&eligible(w,u))markFluid(u,'recover',w.time);
 let extra=amount-use;
 if(extra>0&&pool===undefined&&rank(s,'G09')&&w.time>=(b.cooldowns.overflow??0)){
  let patient:Entity|undefined;
  for(const ally of w.familyBodies(u.unitType as FamilyId))if(ally!==u&&ally.hp<ally.maxHp&&distance(ally,u)<=8&&(!patient||ally.hp/ally.maxHp<patient.hp/patient.maxHp))patient=ally;
  if(patient){const applied=Math.min(patient.maxHp-patient.hp,extra*value(s,'G09',.25,.4,.55));patient.hp+=applied;if(applied>0&&rank(s,'W04'))markFluid(patient,'recover',w.time);if(applied>0)evolutionCue(w,'siphon',u,patient,rank(s,'G09'));measure(s,'溢出转赠',applied);extra-=applied;w.stats.healed+=applied;observeRecovery(w,u,patient,applied);b.cooldowns.overflow=w.time+.5;}
 }
 const cap=reserveCap(s,u);
 if(extra>0&&cap>b.reserve&&w.time-(s.familyQuiet[u.unitType]??-100)>=6){
  const speed=(value(s,'B05',.03,.04,.05)||.02)*u.maxHp;
  const remaining=Math.max(0,(b.cooldowns.fillAt??w.time)-w.time)*speed;
  const gain=Math.min(cap-b.reserve,extra,Math.max(0,speed-remaining));b.reserve+=gain;extra-=gain;if(gain>0)markFluid(u,'fill',w.time);measure(s,'储血充入',gain);b.cooldowns.fillAt=w.time+(remaining+gain)/speed;
 }
 onOverflow?.(extra);return finish(use);
}
function strike(w:World,u:Entity,b:Body,factor:number,cue:EvolutionCue,level=1,origin:Body=u){
 if(factor<=0||b.hp<=0)return;const before=b.hp;
 const budget=(unitData(u).attacks||1)*factor,bonuses=expeditionWeaponBonuses(w,u);
 w.hit(b,u.weaponDamage*budget,bonuses.bonuses.map(v=>({...v,amount:v.amount*budget})),1,u.owner,.5,0,u.id,false,false,0,false,false,false,{derived:true});
 evolutionCue(w,cue,origin,b,level);
 const actual=before-b.hp;if(actual>0)evEvent(w.expedition.evolution!,w.time,'附击实伤',actual,u.id);
}
function nearby(w:World,u:Entity,center:Body,radius:number){
 const out:Body[]=[];w.hash.query(center,radius+2,b=>{if(b.owner!==u.owner&&b.hp>0&&'unitType'in b&&w.visibleTo(b,u.owner)&&distance(center,b)<=radius+b.unitRadius&&w.hasAttackLine(u,b))out.push(b);});
 return out.sort((a,b)=>distance(center,a)-distance(center,b)||a.id-b.id);
}
function ready(w:World,u:Entity,key:string,seconds:number){const b=evoBody(u);if(w.time<(b.cooldowns[key]??0))return false;b.cooldowns[key]=w.time+seconds;return true;}
const mixedFamilies=new Set<FamilyId>(['hydralisk','roach','ravager','queen','mutalisk','corruptor','devourer','infestor','viper','lurker']);
function ammunition(w:World,u:Entity,t:Body){
 const s=w.expedition.evolution!;
 return [...new Set([...w.expedition.familySlots,...s.banned])].filter(f=>{
  const d=SC2_UNITS[f];return f!==u.unitType&&mixedFamilies.has(f)&&(d.targetType==='both'||d.targetType===(t.flying?'air':'ground'));
 });
}
function mixedMissile(w:World,u:Entity,t:Body,factor:number,pool=ammunition(w,u,t)){
 const s=w.expedition.evolution!;
 const ammo=pool.length?pool[Math.floor(evolutionRoll(s)*pool.length)]:'hydralisk',body=cloneCombatSource(w,u),id=w.nextId++,n=unitData(u).attacks||1;
 delete body.evolution;
 const speed=weaponFlightSpeed({...body,unitType:ammo,heroId:undefined})||56,bonus=expeditionWeaponBonuses(w,u);
 w.weaponFlights.push({evolutionAmmo:ammo,id,primary:false,attackId:'evo/'+id,source:body,target:t.id,targetFlying:t.flying,from:{x:u.x,z:u.z},point:{x:u.x,z:u.z},lastSeen:{x:t.x,z:t.z},start:w.time,expires:w.time+8,speed,lost:false,damage:u.weaponDamage*n*factor,bonuses:bonus.bonuses.map(b=>({...b,amount:b.amount*n*factor})),shieldBonus:bonus.shieldBonus*n*factor,hits:1,crit:1,enemyFactor:1,apm:false,hop:0,seen:[]});
}
function tryMixed(w:World,u:Entity,t:Body){
 const s=w.expedition.evolution!,b=evoBody(u);if(!rank(s,'G03')||w.time<(b.cooldowns.G03??0))return;const pool=ammunition(w,u,t);if(!pool.length||evolutionRoll(s)>=value(s,'G03',.15,.22,.3))return;
 b.cooldowns.G03=w.time+value(s,'G03',4,3.5,3);const factor=value(s,'G03',.5,.65,.8);mixedMissile(w,u,t,factor,pool);
 for(let i=0;i<value(s,'N03',1,1,2);i++)mixedMissile(w,u,t,factor*value(s,'N03',.7,.8,.9),pool);
}
const tracking=new WeakMap<World,EvolutionArc>();
export function recordArcHit(w:World,source:number|undefined,target:Body){
 const a=tracking.get(w);if(a&&a.source===source&&target.owner==='zerg'&&!a.native.includes(target.id))a.native.push(target.id);
}
export function observeArc<T>(w:World,a:EvolutionArc|undefined,fn:()=>T){
 const prior=tracking.get(w);if(a)tracking.set(w,a);try{return fn();}finally{if(prior)tracking.set(w,prior);else tracking.delete(w);}
}
export function captureArc(w:World,u:Entity,t:Body,melee:boolean,force=false){
 const s=w.expedition.evolution;if(!s||!eligible(w,u)||!force&&w.starship.combat.derivedDepth||!(melee?rank(s,'B04'):rank(s,'B06')||u.unitType==='lurker'&&rank(s,'P06')))return;
 const seq=(u.shotSequence??0)+1,bon=expeditionWeaponBonuses(w,u),n=unitData(u).attacks||1;
 return {source:u.id,seq,target:t.id,x:u.x,z:u.z,tx:t.x,tz:t.z,air:t.flying,reach:Math.max(force?2:0,u.attackRange),radius:u.unitRadius,damage:u.weaponDamage*n,bonus:bon.bonuses.map(q=>({...q,amount:q.amount*n})),melee,side:0,native:[],family:u.unitType as FamilyId} satisfies EvolutionArc;
}
function finishArc(w:World,a:EvolutionArc){
 const s=w.expedition.evolution!;const dx=a.tx-a.x,dz=a.tz-a.z,len=Math.max(.001,Math.hypot(dx,dz));
 const origin=a.melee||a.side?a:{x:a.tx,z:a.tz},r=a.melee?a.reach+a.radius:a.side?Math.max(a.reach,6+len):6;
 const cand:Body[]=[];w.hash.query(origin,r+3,q=>{if(q.owner==='zerg'&&q.hp>0&&q.flying===a.air&&Math.hypot(q.x-origin.x,q.z-origin.z)<=r+q.unitRadius&&w.visibleTo(q,'terran'))cand.push(q);});
 const used=new Set(a.native);
 const victims=cand.filter(q=>q.id!==a.target).sort((l,r)=>Number(used.has(l.id))-Number(used.has(r.id))||Math.hypot(l.x-origin.x,l.z-origin.z)-Math.hypot(r.x-origin.x,r.z-origin.z)||l.id-r.id);
 function hit(q:Body,frac:number,pen=0){const hp=q.hp;w.hit(q,a.damage*frac,a.bonus.map(b=>({...b,amount:b.amount*frac})),1,'terran',.5,pen,a.source,false,false,0,false,false,false,{derived:true});measure(s,a.melee?'顺劈实伤':a.side?'侧列实伤':'贯穿实伤',hp-q.hp);const u=w.entities.get(a.source);if(u&&!a.side)evolutionCue(w,a.melee?'cleave':'pierce',u,q,rank(s,a.melee?'B04':'B06'));}
 const count=a.melee?rank(s,'B04')?rank(s,'B04')+1+value(s,'N03',1,2,3):0:rank(s,'B06');let index=0;
 for(const q of victims){if(index>=count)break;const x=q.x-(a.melee?a.x:a.tx),z=q.z-(a.melee?a.z:a.tz),along=(x*dx+z*dz)/len;
  if(a.melee?along<Math.hypot(x,z)*Math.cos(50*Math.PI/180):along<=0||along>6+q.unitRadius||Math.abs(x*dz-z*dx)/len>q.unitRadius+.5)continue;
  hit(q,(used.has(q.id)?.25:1)*(a.melee?value(s,'B04',.35,.45,.55):[.6,.4,.25][index]),a.melee?value(s,'W05',.08,.12,.16):0);index++;
 }
 if(a.side)for(const q of cand){if(q.flying||Math.hypot(q.x-a.x,q.z-a.z)>a.reach+q.unitRadius)continue;
  if(used.has(q.id)){hit(q,[.1,.15,.2][a.side-1]);continue;}
  const x=q.x-a.x,z=q.z-a.z,angle=Math.abs(Math.atan2(x*dz-z*dx,x*dx+z*dz))*180/Math.PI;
  if(angle>=6&&angle<=12*a.side+5&&Math.abs(angle/12-Math.round(angle/12))<.35)hit(q,[.35,.45,.55][a.side-1]);
 }
}
export function submitArc(w:World,u:Entity,a:EvolutionArc,flightStart:number,areaStart:number){
 const s=w.expedition.evolution!;if(u.unitType==='lurker'&&rank(s,'P06')&&ready(w,u,'P06',value(s,'P06',1.5,1.25,1)))a.side=rank(s,'P06');
 if(a.side)evolutionCue(w,'ridges',u,{x:a.tx,z:a.tz},a.side,a.reach);
 let delayed=false;for(let i=flightStart;i<w.weaponFlights.length;i++){const p=w.weaponFlights[i];if(p.source.id===u.id&&!p.evolutionAmmo){p.arc=a.seq;delayed=true;}}
 for(let i=areaStart;i<w.expedition.weaponAreas.length;i++){const r=w.expedition.weaponAreas[i];if(r.source===u.id){r.arc=a.seq;delayed=true;}}
 if(delayed)(s.arcs??=[]).push(a);else finishArc(w,a);
}
function flushArcs(w:World){
 const s=w.expedition.evolution!;if(!s.arcs?.length)return;
 const pending=new Map<number,Set<number>>();
 function mark(source:number,seq:number|undefined){
  if(seq===undefined)return;
  let sources=pending.get(seq);
  if(!sources){sources=new Set<number>();pending.set(seq,sources);}
  sources.add(source);
 }
 for(const flight of w.weaponFlights)mark(flight.source.id,flight.arc);
 for(const area of w.expedition.weaponAreas)mark(area.source,area.arc);
 s.arcs=s.arcs.filter(arc=>{
  if(pending.get(arc.seq)?.has(arc.source))return true;
  finishArc(w,arc);
  return false;
 });
}
export function chargeEvolutionRound(w:World,u:Entity,t:Body){
 const s=w.expedition.evolution,b=u.evolution;if(!s||!b||!eligible(w,u)||(!b.boost&&!b.blade)||w.starship.combat.derivedDepth)return;
 const boost=b.boost&&(b.cooldowns.boost??0)>=w.time,blade=b.blade;
 b.boost=false;b.blade=false;
 if(blade){b.bladeRecovery=0;b.cooldowns.blade=w.time+value(s,'B09',4,3,2);}
 const fraction=(boost?value(s,'B08',.2,.3,.4):0)+(blade?value(s,'B09',.3,.45,.6):0);
 if(fraction)(s.charged??={})[u.id+'/'+u.shotSequence]={target:t.id,damage:u.weaponDamage*(unitData(u).attacks||1)*fraction,boost,expires:w.time+8};
}
export function evolutionShot(w:World,u:Entity,t:Body,melee:boolean){
 const s=w.expedition.evolution;if(!s||!eligible(w,u)||w.starship.combat.derivedDepth>0)return;
 const b=evoBody(u),v=(key:Parameters<typeof value>[1],a:number,c:number,d:number)=>value(s,key,a,c,d);
 if(b.shot===u.shotSequence)return;b.shot=u.shotSequence??0;traitShot(w,u,t);
 if(b.target&&b.target!==t.id){b.cooldowns.focusChange=w.time+1;}b.target=t.id;b.lastAttack=w.time;s.familyQuiet[u.unitType]=w.time;
 if(!melee){
  if(rank(s,'W06')&&++b.cross>=v('W06',6,5,4)&&ready(w,u,'W06',1)){b.cross=0;strike(w,u,t,v('W06',.35,.45,.55)+v('N03',.1,.15,.2),'extraNeedle',rank(s,'W06'));}
  tryMixed(w,u,t);
 }
 if(melee&&u.unitType==='ultralisk'&&rank(s,'P01'))evolutionCue(w,'tusks',u,t,rank(s,'P01'));
 if(u.unitType==='mutalisk'&&rank(s,'P02')&&ready(w,u,'P02',v('P02',1.5,1.25,1))){
  for(const q of nearby(w,u,t,3).slice(0,rank(s,'P02')+1))strike(w,u,q,v('P02',.25,.3,.35),'split',rank(s,'P02'),t);
 }
}
export function bufferHit(w:World,u:Entity,n:number,dot:boolean,transferred:boolean){
 const s=w.expedition.evolution;if(!s||!eligible(w,u))return n;const b=evoBody(u);
 if(!transferred){
  const incoming=n;n*=(1-value(s,'G04',.08,.12,.16))*(dot?1-value(s,'W09',.15,.22,.3):1)*(b.moveUntil>w.time?1-value(s,'W02',.04,.06,.08):1);
  measure(s,'减免伤害',incoming-n);
  if(rank(s,'G07')&&b.readyRegen&&n>=u.maxHp*.15&&ready(w,u,'shed',Math.max(value(s,'G07',20,18,16),value(s,'B08',20,17,14)))){
   const shell=Math.min(n*value(s,'G07',.3,.4,.5),u.maxHp*value(s,'G07',.15,.2,.25));n-=shell;measure(s,'蜕壳抵伤',shell);evolutionCue(w,'shed',u,u,rank(s,'G07'));b.readyRegen=false;b.boost=!!rank(s,'B08');b.cooldowns.boost=w.time+6;w.visual('barrier-start',u);
  }
  if((b.cooldowns.traitShieldEnd??0)>w.time&&b.traitShield){const used=Math.min(n,b.traitShield);b.traitShield-=used;n-=used;}
  if((b.cooldowns.shield??0)>w.time){const blocked=Math.min(n,b.shield);b.shield-=blocked;n-=blocked;}
 }
 if(inPool(w,u))return n;
 const absorbed=Math.min(n,b.reserve);b.reserve-=absorbed;if(absorbed>0)markFluid(u,'absorb',w.time);measure(s,'储血抵伤',absorbed);return n-absorbed;
}
export function evolutionDeath(w:World,e:Entity){
 const s=w.expedition.evolution;if(!s||isExperience(e)||e.summonKind||e.temporary||e.race!=='zerg')return;
 if(rank(s,'G05')&&w.time>=s.corpseReady){
  const hurt=w.allies().filter(u=>eligible(w,u)&&u.hp<u.maxHp&&distance(u,e)<=8).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id-b.id).slice(0,rank(s,'G05'));
  for(const u of hurt){restoreLife(w,u,u.maxHp*value(s,'G05',.12,.16,.2),u);evolutionCue(w,'siphon',e,u,rank(s,'G05'));}
  if(hurt.length)s.corpseReady=w.time+value(s,'G05',2,1.5,1);
 }
 if(rank(s,'B03')){
  const threshold=value(s,'B03',20,15,10);s.meat=Math.min(threshold*2,s.meat+(['boss','lord'].includes(e.enemyTier??'')?10:e.enemyTier==='elite'?5:1));
  if(s.meat>=threshold&&s.active>=s.meatReady){
   const attr=({roach:'armor',lurker:'armor',corruptor:'armor',queen:'health',ultralisk:'health',aberration:'health',swarm_host:'health',brood_lord:'health',mutalisk:'haste',viper:'haste',infestor:'regen',zergling:'move'} as const)[e.unitType as 'roach']??'attack';
   s.meatLevels[attr]=Math.min(40,s.meatLevels[attr]+1);s.meat-=threshold;s.meatReady=s.active+value(s,'B03',8,6,5);
  }
 }
}
export function tickEvolution(w:World){
 const s=w.expedition.evolution;if(!s||w.tick%6!==0)return;
 tickTraitBiles(w);flushArcs(w);
 if(s.charged&&w.tick%60===0)for(const [k,r] of Object.entries(s.charged))if(r.expires<w.time)delete s.charged[k];
 const members=w.allies().filter(u=>eligible(w,u)),dt=.1,active=new Set<FamilyId>();
 const { 'EVO-G01':growth,'EVO-N07':forge,'EVO-B08':barrier,'EVO-B09':blade,
  'EVO-B07':crown,'EVO-N06':cross,'EVO-P05':rearSpines }=s.ranks;
 const checkWeapons=w.tick%12===0,checkTraits=checkWeapons&&s.digestion.length>0;
 for(const u of members){
  const b=evoBody(u),f=u.unitType as FamilyId;
  if(Math.hypot(u.velocity.x,u.velocity.z)>.05){b.moving+=dt;if(b.moving>=1)b.moveUntil=w.time+2;}else b.moving=0;
  if(w.time-b.lastAttack>=3)b.focused=0;
  else if((b.cooldowns.focusChange??0)>w.time)b.focused=Math.max(0,b.focused-dt);
  else if(b.target&&(w.entities.get(b.target)?.hp??0)>0)b.focused=Math.min(5,b.focused+dt);
  if((b.cooldowns.active??-1)>=w.time){
   active.add(f);b.clock+=dt;
   if(growth){b.growthClock=(b.growthClock??0)+dt;b.growth=Math.min(60,Math.floor((b.growthClock+1e-7)/20));}
   if(forge&&b.repaired>=u.maxHp*.5&&b.clock>=(b.cooldowns.N07??0)){b.repaired-=u.maxHp*.5;if(b.repairGrowth<60)evolutionCue(w,'forge',u,u,forge);b.repairGrowth=Math.min(60,b.repairGrowth+1);b.cooldowns.N07=b.clock+value(s,'N07',8,7,6);}
   if(barrier&&ready(w,u,'shed',Math.max(value(s,'B08',20,17,14),value(s,'G07',20,18,16)))){b.shield=u.maxHp*value(s,'B08',.1,.15,.2);b.cooldowns.shield=w.time+3;b.cooldowns.boost=w.time+6;b.boost=true;w.visual('barrier-start',u);}
   if(b.clock-b.inheritAt>=5-1e-7){
    const elapsed=b.clock-Math.max(b.inheritAt,b.catchUpStart??0);b.inheritAt=b.clock;updateTemplate(w,u);const t=s.templates[f];
    if(t&&u.unitType!=='evolution_queen'&&rank(s,'N08')){
     const target=Math.max(value(s,'B01',.6,.7,.8),value(s,'N08',.4,.55,.7));
     const gained=receiveGenes(w,u,chaseTemplate(b.genes,t.genes,b.catchPlan??={},target,value(s,'N08',60,45,30),b.clock,elapsed),1);
     if(Object.values(gained).some(n=>n>0))evolutionCue(w,'inherit',u,u,rank(s,'N08'));
    }
   }
  }
  if(w.time-(s.familyQuiet[f]??-100)>=6)b.readyRegen=true;
  if(blade&&b.bladeRecovery>=u.maxHp*.25&&w.time>=(b.cooldowns.blade??0))b.blade=true;
  if(crown&&b.blocked>=u.maxHp*.2&&w.time>=(b.cooldowns.B07??0)){
   const foes=nearby(w,u,u,4).filter(q=>!q.flying).slice(0,crown+3);
   if(foes.length){b.blocked=0;b.cooldowns.B07=w.time+value(s,'B07',8,7,6);for(const q of foes)strike(w,u,q,value(s,'B07',.4,.55,.7),'crown',crown);}
  }
  if(checkTraits)tickTraits(w,u);
  if(checkWeapons&&(cross||f==='aberration'&&rearSpines)&&!movementIntent(w,u)){
   const melee=['zergling','ultralisk','aberration','baneling'].includes(f);
   if(rank(s,'N06')&&w.time>=(b.cooldowns.N06??0)){const q=nearby(w,u,u,melee?7:2).find(q=>melee||!q.flying);if(q){if(melee){evolutionCue(w,'cross',u,q,rank(s,'N06'));mixedMissile(w,u,q,value(s,'N06',.7,.9,1.1));tryMixed(w,u,q);}else{strike(w,u,q,value(s,'N06',.5,.65,.8),'cross',rank(s,'N06'));const arc=captureArc(w,u,q,true,true);if(arc&&ready(w,u,'cleave',u.attackPeriod))finishArc(w,arc);}b.cooldowns.N06=w.time+(melee?value(s,'N06',8,7,6):value(s,'N06',3,2.5,2));}}
   if(f==='aberration'&&rank(s,'P05')&&w.time>=(b.cooldowns.P05??0)){
    const qs=nearby(w,u,u,value(s,'P05',6,7,8)+value(s,'W03',.75,1.25,1.75)+(rank(s,'W03')?.25*rank(s,'N03'):0)).filter(q=>((q.x-u.x)*Math.sin(u.facing)+(q.z-u.z)*Math.cos(u.facing))<=-Math.cos(Math.PI/6)*distance(u,q));
    if(qs.length){b.cooldowns.P05=w.time+value(s,'P05',8,7,6);for(let i=0;i<Math.min(qs.length*2,rank(s,'P05')+2);i++){const target=qs[i%qs.length];strike(w,u,target,value(s,'P05',.45,.55,.65),'crown',rank(s,'P05'));}}
   }
  }
 }
 if(active.size||w.allies().some(u=>u.heroId&&(u.evolution?.cooldowns.active??-1)>=w.time)){
  s.active+=dt;if(rank(s,'O01')||rank(s,'O02')||rank(s,'O03'))s.orangeClock+=dt;
  for(const d of s.digestion)if(d.elapsed<d.duration){
   d.elapsed=Math.min(d.duration,d.elapsed+dt);
   if(Math.floor(d.elapsed+1e-7)>Math.floor(d.elapsed-dt+1e-7)||d.elapsed===d.duration){
    if(members.length&&(d.elapsed===d.duration||Math.floor(d.elapsed+1e-7)%4===0))evolutionCue(w,d.source==='N04'?'seal':'digest',members[0],members[0],rank(s,d.source));
    mergeGenes(s.global,d.genes,d.elapsed/d.duration,d.source==='N04'?1:value(s,'N01',1.2,1.4,1.6)||1);for(const u of members)receiveGenes(w,u,s.global,1);
   }
  }
 }
 if(rank(s,'N02'))for(const f of active)s.feedTime[f]=Math.min(value(s,'N02',45,36,30),(s.feedTime[f]??0)+dt);
 if(rank(s,'O03')&&w.tick%60===0)matureLarvae(w);
 if(rank(s,'G02'))for(const f of w.expedition.familySlots){
  const cap=value(s,'G02',30,25,20);
  if(active.has(f))s.familyClock[f]=Math.min(cap,(s.familyClock[f]??0)+dt);
  if((s.familyClock[f]??0)>=cap&&w.time-(s.familyQuiet[f]??-100)>=6&&w.familySeatCount(f)>3&&safeDonors(w,f).length){
   s.familyClock[f]=0;if(evolutionRoll(s)<value(s,'G02',.3,.4,.5))fuseFamily(w,f);
  }
 }
}
