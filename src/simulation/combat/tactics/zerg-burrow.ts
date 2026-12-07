import {SOURCE_WEAPON_PATTERNS} from '../../../data/expansion-units';
import {clearLine,distance,movementRadius} from '../../movement/steering';
import {equipmentRosterMember} from '../../starship/members';
import type {Body,Entity,Point} from '../../types';
import type {World} from '../../world';
import {detectsCloak} from '../expedition-combat';
import {restoreLife} from '../evolution-combat';
import {teamHealingFactor} from '../team-auras';
import {selectZergSixSkillTarget} from '../zerg-six';
import {movementIntent,squadActor} from './intent';

export interface BurrowTactic {
 phase:'entering'|'burrowed'|'leaving'|'relocating';
 until:number;
 goal?:Point;
 target?:number;
}
export const BURROW_ENTER=.5, BURROW_EXIT=.25;
const offsets=[[0,2],[2,0],[0,-2],[-2,0],[1.4,1.4],[-1.4,1.4],[1.4,-1.4],[-1.4,-1.4]];
const spine=SOURCE_WEAPON_PATTERNS.lurker;
const spineLength=-spine.offsets[spine.offsets.length-1][1];

export function supportsBurrowTactics(u:Entity,w?:World){
 return u.team==='player'&&(u.unitType==='roach'||u.unitType==='baneling'||u.unitType==='infestor'||u.unitType==='lurker')&&
  !u.eliteId&&!u.enemyTier&&!u.heroId&&!u.temporary&&!u.summonKind&&!u.encounter&&!u.mission&&!u.zergSix?.temp&&!u.zergSwarm?.oneUse&&
  (!w||equipmentRosterMember(w,u));
}

function groundTargets(w:World,u:Entity,edge:number,stopAtFirst=false) {
 const targets:Body[]=[];
 w.hash.queryPlane(u,edge+u.unitRadius+3,false,b=>{
  if(b.owner!==u.owner&&w.edgeDistance(u,b)<=edge&&w.targetAllowed(u,b)){
   targets.push(b);if(stopAtFirst)return false;
  }
 });
 return targets.length<2?targets:targets.sort((a,b)=>distance(u,a)-distance(u,b)||a.id-b.id);
}

function walkable(w:World,u:Entity,p:Point) {
 const radius=movementRadius(u);
 return Math.max(Math.abs(p.x),Math.abs(p.z))+radius<w.mapHalf&&
  distance(w.anchor,p)<=5&&clearLine(u,p,radius,w.obstacles,w.terrain);
}

function spineCoverage(w:World,u:Entity,origin:Point,enemies:Body[]) {
 const visible=enemies.filter(b=>!w.terrain||w.terrain.lineOfFire(origin,b,false,false));
 let best=0,target:Body|undefined;
 for(const aim of visible) {
  const length=distance(origin,aim);
  if(length<.01||length>u.attackRange+u.unitRadius+aim.unitRadius)continue;
  const x=(aim.x-origin.x)/length,z=(aim.z-origin.z)/length;
  let count=0;
  for(const b of visible) {
   const dx=b.x-origin.x,dz=b.z-origin.z;
   const nearestNode=Math.max(1,Math.min(spineLength,Math.round(dx*x+dz*z)));
   if(Math.hypot(dx-x*nearestNode,dz-z*nearestNode)<=spine.searchRadius+b.unitRadius)count++;
  }
  if(count>best){best=count;target=aim;}
 }
 return {count:best,target};
}

function ambushPosition(w:World,u:Entity) {
 const enemies=groundTargets(w,u,spineLength+2).slice(0,8);
 if(enemies.length<2)return;
 let best=spineCoverage(w,u,u,enemies).count,site:{goal:Point;target:number}|undefined;
 for(const [x,z] of offsets) {
  if(best===enemies.length)break;
  const point={x:u.x+x,z:u.z+z};
  if(!walkable(w,u,point))continue;
  let occupied=false;
  w.hash.queryPlane(point,movementRadius(u)+3,false,b=>{
   if(b!==u&&b.hp>0&&distance(point,b)<movementRadius(u)+b.unitRadius){occupied=true;return false;}
  });
  if(occupied)continue;
  const line=spineCoverage(w,u,point,enemies);
  if(line.count>best&&line.target){best=line.count;site={goal:point,target:line.target.id};}
 }
 return site;
}

function start(w:World,u:Entity) {
 let target:Body|undefined,goal:Point|undefined;
 if(u.unitType==='lurker') {
  if(u.nativeMode!=='lurker_burrowed'||!u.autoMode||w.expedition.familyModes.lurker!==undefined)return;
  u.burrowReadyAt=w.time+1;
  const site=ambushPosition(w,u);
  if(!site)return;
  u.burrowTactic={phase:'relocating',until:w.time+2,...site};
  u.burrowReadyAt=w.time+4;
  return;
 }
 if(u.unitType==='roach') {
  if(u.hp>=u.maxHp*.35||w.time-(u.lastDamagedAt??-Infinity)<1.5)return;
  u.burrowReadyAt=w.time+1;
  if(detectsCloak(w,u,'zerg'))return;
  for(const enemy of w.entities.values()){
   if(enemy.owner===u.owner||enemy.hp<=0)continue;
   const reach=enemy.attackRange+enemy.unitRadius+u.unitRadius+1;
   if((enemy.x-u.x)**2+(enemy.z-u.z)**2<=reach*reach&&w.canFireAt(enemy,u,1))return;
  }
 }else if(u.unitType==='baneling') {
  if(detectsCloak(w,u,'zerg')||groundTargets(w,u,7,true).length)return;
 }else {
  if(w.time<(u.zergSix?.ready??0)||u.zergSix?.cast||w.time-u.bornAt<1)return;
  u.burrowReadyAt=w.time+1;
  if(detectsCloak(w,u,'zerg'))return;
  target=selectZergSixSkillTarget(w,u,10,'infection',7);
  if(!target)return;
  const travel=w.edgeDistance(u,target)-6.5,range=distance(u,target);
  goal={x:u.x+(target.x-u.x)*travel/range,z:u.z+(target.z-u.z)*travel/range};
  if(!walkable(w,u,goal))return;
 }
 u.burrowTactic={phase:'entering',until:w.time+BURROW_ENTER,...(goal&&target?{goal,target:target.id}:{})};
 u.burrowReadyAt=w.time+(u.unitType==='roach'?18:u.unitType==='baneling'?9:6);
}

function hold(u:Entity,dt:number) {
 u.prev.x=u.x;u.prev.z=u.z;u.velocity.x=0;u.velocity.z=0;
 u.action='sieging';u.weaponCooldown=Math.max(0,u.weaponCooldown-dt);
 return true as const;
}

/** A point uses the unit's usual movement, collision, speed modifiers and terrain. */
export function tickBurrowTactic(w:World,u:Entity,dt:number):true|Point|undefined {
 if(!supportsBurrowTactics(u,w)||w.specialStages.active?.kind==='dodge')return;
 if(!u.burrowTactic&&((w.tick+u.id)%15!==0||w.time<(u.burrowReadyAt??0)||w.anchorStoppedFor<.6||
    u.windup>0||u.attackLock>0||u.approachCharge||u.action==='spawn'))return;
 if(movementIntent(w,u)){
  const active=u.burrowTactic;
  if(active){
   if(active.phase==='relocating'||active.phase==='leaving'&&w.time>=active.until)u.burrowTactic=undefined;
   else if(active.phase!=='leaving'){active.phase='leaving';active.until=w.time+BURROW_EXIT;}
  }
  return;
 }
 if(!squadActor(u)||u.flying||u.winged||
    w.missions.fleet.ceasefire||u.zergSix?.displacement||u.nativeModeUntil||(u.stoppedUntil??0)>w.time||
    distance(w.anchor,u)>6||u.burrowTactic?.goal&&distance(w.anchor,u.burrowTactic.goal)>6||
    u.unitType==='lurker'&&w.expedition.familyModes.lurker!==undefined) {
  if(u.burrowTactic)u.burrowTactic=undefined;
  return;
 }
 if(!u.burrowTactic)start(w,u);
 const action=u.burrowTactic;
 if(!action)return;
 if(action.phase==='relocating') {
  const target=w.body(action.target??null);
  if(target&&w.targetAllowed(u,target)){
   if(w.time<action.until&&action.goal&&distance(u,action.goal)>.18)return action.goal;
   if(w.canFireAt(u,target)){u.attackTarget=target.id;u.thinkAt=w.time+.3;}
  }
  u.burrowTactic=undefined;return;
 }
 if(action.phase==='leaving') {
  if(w.time<action.until)return hold(u,dt);
  u.burrowTactic=undefined;u.thinkAt=w.time;return;
 }
 if(action.phase==='entering') {
  if(w.time<action.until)return hold(u,dt);
  action.phase='burrowed';action.until=w.time+(u.unitType==='baneling'?6:3);
 }
 if(w.time<action.until&&!w.visibleTo(u,'zerg')) {
  if(u.unitType==='roach') {
   restoreLife(w,u,u.maxHp*.04*Math.min(dt,action.until-w.time)*teamHealingFactor(w,u,false),u);
   if(u.hp<u.maxHp)return hold(u,dt);
  }else if(u.unitType==='baneling') {
   const victim=(w.tick+u.id)%4===0&&w.time>=u.nextShotAt?
    groundTargets(w,u,u.attackRange).find(b=>w.hasAttackLine(u,b)):undefined;
   if(!victim)return hold(u,dt);
   u.burrowTactic=undefined;w.fire(u,victim);return true;
  }else {
   const target=w.body(action.target??null);
   if(target&&target.hp>0&&w.visibleTo(target,u.owner)&&w.edgeDistance(u,target)>7&&
      action.goal&&distance(u,action.goal)>.15)return action.goal;
  }
 }
 action.phase='leaving';action.until=w.time+BURROW_EXIT;
 return hold(u,dt);
}

export function validateBurrowTactic(u:Entity,time:number,independent=false) {
 if(u.burrowReadyAt===undefined&&u.burrowTactic===undefined)return;
 if(independent||!supportsBurrowTactics(u))throw Error('钻地队员身份无效');
 if(u.burrowReadyAt!==undefined&&(!Number.isFinite(u.burrowReadyAt)||u.burrowReadyAt<0||u.burrowReadyAt>time+18.001))throw Error('钻地行动冷却无效');
 const a=u.burrowTactic;if(a===undefined)return;
 if(!a||u.hp<=0||
    !['entering','burrowed','leaving','relocating'].includes(a.phase)||!Number.isFinite(a.until)||a.until<0||a.until>time+6.001||
    (a.phase==='relocating')!==(u.unitType==='lurker')||
    ((u.unitType==='infestor'||u.unitType==='lurker')!==!!a.goal)||a.goal&&(!Number.isFinite(a.goal.x)||!Number.isFinite(a.goal.z))||
    ((u.unitType==='infestor'||u.unitType==='lurker')?(a.target===undefined||!Number.isSafeInteger(a.target)||a.target<=0):a.target!==undefined)||
    u.burrowReadyAt===undefined)throw Error('钻地行动无效');
}
