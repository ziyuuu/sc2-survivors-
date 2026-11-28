import type {Entity,Body,Point} from '../types';
import type {TerrainQuery} from '../../data/map-definition';
import type {Obstacle} from '../../data/game';
import {distance,blocked} from '../movement/steering';
/** Weapon-based contact rings; movement follows normal traversal, never a raycast shortcut. */
export class EngagementSlots {
 private reservations=new Map<number,{unit:Entity;target:Body;point:Point;until:number}>();
 snapshot(time:number){
  const cache=[...this.cache].filter(([,e])=>e.until>time).map(([id,e])=>({id,until:e.until,target:{...e.target},peers:e.peers.map(p=>({...p})),goals:[...e.goals].map(([unit,p])=>({unit,...p})),blocked:[...e.blocked]}));
  const reservations=[...this.reservations].filter(([,r])=>r.until>time&&r.unit.hp>0&&r.target.hp>0&&r.unit.attackTarget===r.target.id).map(([unit,r])=>({unit,target:r.target.id,point:{...r.point},until:r.until}));
  const deferred=[...this.deferred].flatMap(([unit,rows])=>[...rows].filter(([,until])=>until>time).map(([target,until])=>({unit,target,until})));
  return {cache,reservations,deferred};
 }
 restore(saved:ReturnType<EngagementSlots['snapshot']>,entities:Map<number,Entity>,body:(id:number)=>Body|undefined){
  this.clear();
  for(const e of saved.cache)this.cache.set(e.id,{until:e.until,target:e.target,peers:e.peers,goals:new Map(e.goals.map(p=>[p.unit,{x:p.x,z:p.z}])),blocked:new Set(e.blocked)});
  for(const r of saved.reservations){const unit=entities.get(r.unit),target=body(r.target);if(unit&&target)this.reservations.set(r.unit,{unit,target,point:r.point,until:r.until});}
  for(const r of saved.deferred){let targets=this.deferred.get(r.unit);if(!targets)this.deferred.set(r.unit,targets=new Map());targets.set(r.target,r.until);}
 }
 clear(){this.cache.clear();this.deferred.clear();this.reservations.clear();}
 available(u:Entity,p:Point,time:number){
  for(const [id,r] of this.reservations){if(r.until<=time||r.unit.hp<=0||r.target.hp<=0||r.unit.attackTarget!==r.target.id){this.reservations.delete(id);continue;}
   if(id!==u.id&&r.unit.flying===u.flying&&distance(r.point,p)<r.unit.unitRadius*(r.unit.unitySpacing??1)+u.unitRadius*(u.unitySpacing??1)+.04)return false;
  }return true;
 }
 reserve(u:Entity,target:Body,point:Point,time:number){if(!this.available(u,point,time))return false;this.reservations.set(u.id,{unit:u,target,point:{...point},until:time+.4});return true;}
 release(id:number){this.reservations.delete(id);}
 private cache=new Map<number,{until:number;target:Point;peers:{id:number;range:number;flying:boolean}[];goals:Map<number,Point>;blocked:Set<number>}>();
 private deferred=new Map<number,Map<number,number>>();
 unavailable(unitId:number,targetId:number,time:number){const e=this.cache.get(targetId);return (this.deferred.get(unitId)?.get(targetId)??0)>time||!!e&&e.until>time&&e.blocked.has(unitId);}
 defer(unitId:number,targetId:number,time:number){this.release(unitId);for(const [id,targets]of this.deferred){for(const [target,until]of targets)if(until<=time)targets.delete(target);if(!targets.size)this.deferred.delete(id);}const targets=this.deferred.get(unitId)??new Map<number,number>();targets.set(targetId,time+.75);this.deferred.set(unitId,targets);}
 goal(u:Entity,target:Body,allies:Entity[],anchor:Point,time:number,half:number,obstacles:Obstacle[],terrain?:TerrainQuery):Point {
  const eligible=(a:Entity)=>a.hp>0&&a.weaponDamage>0&&a.mode!=='siege'&&a.modeTimer<=0&&(a.id===u.id||a.attackTarget===target.id);
  let entry=this.cache.get(target.id),same=!!entry;
  if(entry){let index=0;for(const a of allies)if(eligible(a)){const old=entry.peers[index++];if(!old||old.id!==a.id||old.range!==a.attackRange||old.flying!==a.flying){same=false;break;}}if(index!==entry.peers.length)same=false;}
  const contact=entry?.goals.get(u.id);
  const staleContact=u.attackRange<1.5&&contact&&!entry?.blocked.has(u.id)&&distance(contact,target)>u.attackRange+u.unitRadius+target.unitRadius+1e-6;
  if(!entry||staleContact||entry.until<=time||!same||distance(entry.target,target)>Math.min(.3,Math.max(.015,u.attackRange*.15))){
   const peers=allies.filter(eligible);
   const goals=new Map<number,Point>(),unavailable=new Set<number>(),placed:{p:Point;r:number;flying:boolean}[]=[];
   const firing=(a:Entity)=>distance(a,target)<=a.attackRange+a.unitRadius+target.unitRadius&&(!terrain||terrain.lineOfFire(a,target,a.flying,target.flying,a.attackRange<1.5));
   for(const a of peers)if(firing(a)){goals.set(a.id,{x:a.x,z:a.z});placed.push({p:{x:a.x,z:a.z},r:a.unitRadius*(a.unitySpacing??1),flying:a.flying});}
   for(const a of peers.filter(a=>!goals.has(a.id)).sort((a,b)=>a.attackRange-b.attackRange||a.id-b.id)){
    const bearing=Math.atan2(a.x-target.x,a.z-target.z),radius=a.unitRadius+target.unitRadius+Math.max(.005,a.attackRange*.85-.08);
    let goal:Point|undefined;
    for(const offset of [0,.3,-.3,.6,-.6,.9,-.9,1.25,-1.25,1.6,-1.6,2,-2,2.5,-2.5,Math.PI]){
     const theta=bearing+offset,p={x:target.x+Math.sin(theta)*radius,z:target.z+Math.cos(theta)*radius};
     if(!this.available(a,p,time)||Math.abs(p.x)+a.unitRadius>=half||Math.abs(p.z)+a.unitRadius>=half||terrain?.isOpen&&!terrain.isOpen(p)||!a.flying&&(blocked(p,a.unitRadius,obstacles)||terrain&&!terrain.canOccupy(p,a.unitRadius))||terrain&&!terrain.lineOfFire(p,target,a.flying,target.flying,a.attackRange<1.5)||placed.some(b=>b.flying===a.flying&&distance(b.p,p)<b.r+a.unitRadius*(a.unitySpacing??1)+.04))continue;
     goal=p;break;
    }
    // Blocked contact rings never send bodies into the target center.
    if(!goal){unavailable.add(a.id);goal={x:a.x,z:a.z};}goals.set(a.id,goal);placed.push({p:goal,r:a.unitRadius*(a.unitySpacing??1),flying:a.flying});
   }
   entry={until:time+.4,target:{x:target.x,z:target.z},peers:peers.map(a=>({id:a.id,range:a.attackRange,flying:a.flying})),goals,blocked:unavailable};this.cache.set(target.id,entry);
   if(this.cache.size>64)for(const [id,c] of this.cache)if(c.until<time)this.cache.delete(id);
  }
  const goal=entry.goals.get(u.id)??u;
  if(entry.blocked.has(u.id))return u;
  if(this.reserve(u,target,goal,time))return goal;
  entry.blocked.add(u.id);entry.until=Math.min(entry.until,time+1/60);return u;
 }
}
