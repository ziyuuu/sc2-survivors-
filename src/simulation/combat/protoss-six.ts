import {av} from './archaeology-state';
import {protossProfiles,protossSix,PURIFICATION_NOVA as NOVA,REAVER_MAGAZINE} from '../../data/protoss-six';
import type {World} from '../world';
import type {Body,Entity,Point} from '../types';
import {clearLine,steerGoal} from '../movement/steering';
import {movementIntent} from './tactics/intent';
import {member,param,psionicState} from './psionic-state';
import {dist,eligible,nearby,pos,schedule} from './psionic-effects';
import {cue,site} from './psionic-presentation';
import {nativeCast} from './psionic-spells';
import {launchMothershipBeams,type WeaponFlight} from './weapon-flight';

export function cluster(w:World,center:Point,rows:Entity[],radius:number,legal=rows){
 let best:Entity|undefined,count=0;
 for(const t of rows){const n=legal.reduce((v,e)=>v+Number(dist(t,e)<=radius),0);
  if(n>count||n===count&&best&&(dist(t,center)<dist(best,center)||dist(t,center)===dist(best,center)&&t.id<best.id)){count=n;best=t;}}
 return {best,count};
}
const SCARAB_RADIUS=.12;
// Moving a fraction of a tile must agree with the line tested by the route planner.
const scarabLine:typeof clearLine=(a,b,r,obstacles=[],terrain)=>{
 if(terrain&&!terrain.walkLine(a,b,r))return false;
 return !obstacles.some(o=>{
  let enter=0,exit=1;
  for(const [v,d,lo,hi] of [[a.x,b.x-a.x,o.x-o.w/2-r,o.x+o.w/2+r],[a.z,b.z-a.z,o.z-o.h/2-r,o.z+o.h/2+r]]){
   if(Math.abs(d)<1e-10){if(v<=lo||v>=hi)return false;continue;}
   const p=(lo-v)/d,q=(hi-v)/d;
   enter=Math.max(enter,Math.min(p,q));exit=Math.min(exit,Math.max(p,q));
   if(enter>=exit)return false;
  }
  return true;
 });
};
function scarabWaypoint(w:World,from:Point,to:Point){
 return scarabLine(from,to,SCARAB_RADIUS,w.obstacles,w.terrain)?to:steerGoal(from,to,SCARAB_RADIUS,w.obstacles,w.terrain,w.mapHalf,scarabLine);
}
export function scarabCanReach(w:World,from:Point,to:Point){
 return dist(from,to)<.001||dist(from,scarabWaypoint(w,from,to))>.001;
}
export function advanceScarab(w:World,p:WeaponFlight,t:Body|undefined,dt:number){
 if(t&&!t.flying&&!p.lost)p.lastSeen=pos(t);
 else p.lost=true;
 const remaining=Math.max(0,Math.min(dt,p.expires-(w.time-dt)));
 const goal=scarabWaypoint(w,p.point,p.lastSeen),d=dist(p.point,goal);
 if(d>.00001&&remaining>0){
  const step=Math.min(1,p.speed*remaining/d);
  const next={x:p.point.x+(goal.x-p.point.x)*step,z:p.point.z+(goal.z-p.point.z)*step};
  if(scarabLine(p.point,next,SCARAB_RADIUS,w.obstacles,w.terrain)){
   p.scarabHeading=Math.atan2(next.x-p.point.x,next.z-p.point.z);p.point=next;
  }
 }
 const arrived=dist(p.point,p.lastSeen)<.001;
 if(!arrived&&w.time+1e-8<p.expires)return false;
 scarabImpact(w,p,arrived&&!p.lost?t:undefined);
 return true;
}
export function protossTarget(w:World,u:Entity){
 if(u.team!=='player'||u.unitType!=='tempest'&&u.unitType!=='reaver')return;
 const tempest=u.unitType==='tempest';
 const rows=nearby(w,u,tempest?16:10).filter(v=>w.edgeDistance(u,v)<=(tempest?v.flying?14:10:8)&&w.hasAttackLine(u,v)&&(tempest||!v.flying));
 if(!tempest)return cluster(w,u,rows.filter(t=>scarabCanReach(w,u,t)),1.6).best;
 const reserved=new Map<number,number>();
 for(const p of w.weaponFlights)if(!p.lost&&p.source.unitType==='tempest')reserved.set(p.target,(reserved.get(p.target)??0)+p.damage*p.hits);
 const spare=rows.filter(t=>(reserved.get(t.id)??0)<t.hp+(t.shield??0));
 const score=(v:Entity)=>Number(v.enemyTier==='boss'||v.enemyTier==='lord')*8+Number(v.enemyTier==='elite')*4+Number(v.flying&&v.attributes.includes('Massive'))*2;
 return (spare.length?spare:rows).sort((a,b)=>score(b)-score(a)||dist(a,u)-dist(b,u)||a.id-b.id)[0];
}
function novaIntercept(w:World,enemy:Entity,allies:Entity[]):Point{
 const travelTime=NOVA.windupS+NOVA.flightS-Math.max(0,(enemy.stoppedUntil??0)-w.time,enemy.windup);
 if(travelTime<=0||enemy.moveSpeed<=0)return enemy;
 let front=w.body(enemy.attackTarget);
 if(!front||!w.targetAllowed(enemy,front)){
  front=undefined;
  for(const ally of allies){
   if(w.targetAllowed(enemy,ally)&&(!front||dist(enemy,ally)<dist(enemy,front)))front=ally;
  }
 }
 const speed=Math.hypot(enemy.velocity.x,enemy.velocity.z);
 const frontDistance=front?dist(enemy,front):0;
 if(front&&enemy.weaponDamage>0&&w.canFireAt(enemy,front))return enemy;
 // Between enemy think ticks the new wave has no velocity yet. Its reachable front
 // gives a heading, while moving enemies retain their observed direction of travel.
 if(speed<.05&&(!front||frontDistance<.001))return enemy;
 const dx=speed>=.05?enemy.velocity.x/speed:(front!.x-enemy.x)/frontDistance;
 const dz=speed>=.05?enemy.velocity.z/speed:(front!.z-enemy.z)/frontDistance;
 let travel=Math.min(enemy.moveSpeed,speed>=.05?speed:enemy.moveSpeed)*travelTime;
 if(front&&enemy.weaponDamage>0&&dx*(front.x-enemy.x)+dz*(front.z-enemy.z)>.7*frontDistance){
  let closingSpeed=0;
  const defender=w.entities.get(front.id);
  if(defender&&!defender.flying&&defender.weaponDamage>0&&defender.attackRange<1.5&&
   (defender.stoppedUntil??0)<=w.time&&!w.canFireAt(defender,enemy)&&!movementIntent(w,defender)){
   closingSpeed=defender.moveSpeed;
  }
  const freeDistance=Math.max(0,w.edgeDistance(enemy,front)-enemy.attackRange*.85);
  travel=Math.min(travel,freeDistance*enemy.moveSpeed/(enemy.moveSpeed+closingSpeed));
 }
 const point={x:enemy.x+dx*travel,z:enemy.z+dz*travel};
 return clearLine(enemy,point,enemy.unitRadius,w.obstacles,w.terrain)?point:enemy;
}
export function novaAim(w:World,caster:Entity,targets:Entity[]){
 if(!targets.length)return;
 const allies=w.combatAllies;
 const predicted=targets.map(t=>novaIntercept(w,t,allies));
 const reserved:Point[]=[];
 for(const a of w.expedition.psionic?.actions??[])if(a.kind==='nova')reserved.push(a);
 for(const ally of allies)if(ally!==caster&&ally.psi?.nova)reserved.push(ally.psi.nova);
 const unclaimed=predicted.map(p=>!reserved.some(r=>dist(r,p)<=NOVA.radius));
 let best:Point|undefined,score=0,spread=Infinity;
 for(const p of predicted){
  if(dist(caster,p)>NOVA.range)continue;
  let hits=0,fresh=0,dispersion=0;
  for(const [i,t] of predicted.entries()){
   const d=(p.x-t.x)**2+(p.z-t.z)**2;
   if(d>NOVA.radius**2)continue;
   hits++;if(unclaimed[i])fresh++;dispersion+=d;
  }
  const value=fresh*(predicted.length+1)+hits;
  if(value>score||value===score&&dispersion<spread){score=value;spread=dispersion;best=p;}
 }
 return best;
}
export function sixTick(w:World,u:Entity){
 if(u.arcSphere||u.arcForm||u.team!=='player'||!protossSix(u.unitType))return;
 if(u.unitType==='dark_templar'){u.cloaked=true;return;}
 if(u.unitType==='reaver'){
  const m=member(u);
  m.ammo??=REAVER_MAGAZINE.starts;
  if(m.ammo>=REAVER_MAGAZINE.capacity)return;
  m.reload??=w.time+REAVER_MAGAZINE.reloadS;
  if(w.time+1e-8>=m.reload){
   m.ammo++;
   if(m.ammo===REAVER_MAGAZINE.capacity)delete m.reload;
   else m.reload+=REAVER_MAGAZINE.reloadS;
  }
  return;
 }
 if(u.unitType!=='disruptor'&&u.unitType!=='mothership')return;
 const m=member(u),nova=u.unitType==='disruptor',s=w.expedition.psionic??=psionicState(w.runConfig?.seed??1);
 if(movementIntent(w,u)){delete m.nova;return;}
 if(m.nova){
  if(w.time+1e-8>=m.nova.at){const p=m.nova;delete m.nova;u.abilityReady=w.time+NOVA.cooldownS;const amount=nativeCast(w,u,p,'nova',NOVA.damage*w.growth(u).damage,0);
   schedule(w,'nova',u,p,w.time+NOVA.flightS,amount,NOVA.radius);w.visual('skill-launch',u,p);}
  return;
 }
 if(w.time<(u.abilityReady??0)||w.time<(m.clocks.scan??0))return;
 m.clocks.scan=w.time+.12;
 const eligibleTargets=nearby(w,u,nova?NOVA.range:7).filter(t=>nova?!t.flying:t.enemyTier!=='boss'&&t.enemyTier!=='lord');
 if(nova){
  const aim=novaAim(w,u,eligibleTargets);
  if(aim){m.nova={...pos(aim),at:w.time+NOVA.windupS};w.visual('skill-status',u,aim);}
  return;
 }
 const fresh=eligibleTargets.filter(t=>!s.actions.some(a=>a.kind==='field'&&dist(a,t)<=a.radius));
 const {best,count}=cluster(w,u,fresh,3);
 if(best&&(count>=3||eligibleTargets.some(t=>t.enemyTier==='elite'&&dist(t,best)<=3))){u.abilityReady=w.time+24;nativeCast(w,u,best,'field',0,0);
  const a=schedule(w,'field',u,best,w.time+.5,0,3);a.until=a.at+4;w.visual('support-pulse',u,best);}
}
export function timeSlow(w:World,u:Entity){
 if(u.team!=='enemy'||u.enemyTier==='boss'||u.enemyTier==='lord')return 1;
 return w.expedition.psionic?.actions.some(a=>a.kind==='field'&&a.at<=w.time&&(a.until??0)>w.time&&dist(u,a)<=a.radius)?u.enemyTier==='elite'?.82:.65:1;
}
export function sixFire(w:World,u:Entity,t:Body,crit:number){
 if(u.unitType==='reaver'){
  const m=member(u),stock=m.ammo??REAVER_MAGAZINE.starts;
  if(stock===REAVER_MAGAZINE.capacity)m.reload=w.time+REAVER_MAGAZINE.reloadS;
  m.ammo=Math.max(0,stock-1);return false;
 }
 if(u.unitType!=='mothership')return false;
 w.expedition.psionic??=psionicState(w.runConfig?.seed??1);
 launchMothershipBeams(w,u,t,crit);
 w.attackHit(u,t,u.weaponDamage,[],1,0,true,crit);return true;
}
function scarabImpact(w:World,p:WeaponFlight,t:Body|undefined){
 if(t&&!t.flying)w.attackHit(p.source,t,p.damage,p.bonuses,1,0,true,p.crit);
 const scale=(1+param(w,'N04','remoteAreaPct')/100)*(1+av(w,'W03','areaPct')/100);
 if(scale>1)cue(w,'N04','center',site(p.source),site(p.point),p.damage,p.attackId,2.2*scale);
 for(const e of nearby(w,p.point,2.2*scale).filter(e=>e.id!==t?.id&&!e.flying)){
  const band=protossProfiles.reaver.weapons[0];if(!('splash' in band))continue;
  const fraction=band.splash.find(v=>dist(e,p.point)<=v.radius*scale)?.factor;
  if(fraction)w.attackHit(p.source,e,p.damage*fraction,[],1,0,false,p.crit);
 }
 w.visual('projectile-impact',p.source,p.point,p.id);
}
