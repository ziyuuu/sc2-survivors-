import {statLoss as plagueLoss,boss as plagueBoss} from './plague-ledger';
import {resetInterference} from './terran-six';
import {fieldRooted} from '../field-events/pickups';
import {funRelation} from '../encounters/relations';
import {equipmentSkillSealed} from '../starship/hero-advancements';
import type {World} from '../world';
import type {Body,Entity,Point,EnemyMissileVisual} from '../types';
import {bossFor,type SpecialType} from '../../data/enemies';
import {BILE,SC2_UNITS} from '../../data/sc2-units';
import {distance,translate,clearLine} from '../movement/steering';
interface PacketOwner {credit?:{owner:Body['owner'];source:number}}
export interface EnemyCast extends PacketOwner {corruptionDot?:number;visual?:{duration:number;sourceFlying:boolean;targetFlying:boolean};id:number;source:number;tier:'elite'|'boss'|'lord';kind:'charge'|'cone'|'fan'|'bile'|'spikes'|'acid';origin:Point;point:Point;points:Point[];angle:number;at:number;damage:number;count:number;range:number;radius:number;level:number;percent:number}
interface Missile extends Point,PacketOwner {visualFlight?:EnemyMissileVisual;cast:number;source:number;angle:number;remaining:number;damage:number;hits:Set<number>;level:number;percent:number}
interface Charge extends PacketOwner {angle:number;remaining:number;damage:number;hits:Set<number>;level:number;percent:number}
interface AcidZone extends PacketOwner {source:number;point:Point;radius:number;damage:number;nextTick:number;ticks:number}
export interface EnemySpecialsSnapshot {acidZones:AcidZone[];serial:number;casts:EnemyCast[];missiles:Missile[];charges:Map<number,Charge>}
/** Fixed-step, locked warning locations. Rendering cannot apply damage. */
export class EnemySpecials {
 acidZones:AcidZone[]=[];casts:EnemyCast[]=[];missiles:Missile[]=[];charges=new Map<number,Charge>();private serial=0;

 constructor(private w:World){}
 cancelUncommittedSource(id:number){this.casts=this.casts.filter(c=>c.source!==id);this.charges.delete(id);}
 private addCast(u:Entity,c:EnemyCast,target:Body){if(u.unitType==='queen'&&c.kind==='bile'){c.damage=0;c.percent=0;c.corruptionDot=u.weaponDamage*.1*this.w.enemyDamageFactor(u);}c.visual={duration:c.at-this.w.time,sourceFlying:u.flying,targetFlying:target.flying};c.credit={owner:u.owner,source:u.id};this.casts.push(c);}
 private inherit<T extends object>(from:object,to:T):T{const credit=(from as PacketOwner).credit;if(credit)Object.assign(to,{credit:{...credit}});return to;}
 private target(packet:object):Body['owner']{return (packet as PacketOwner).credit?.owner==='terran'?'zerg':'terran';}
 /** Read-only presentation query: allegiance belongs to the committed packet,
  * even if its caster is captured or removed before the impact. */
 targetsPlayer(packet:object){return this.target(packet)==='terran';}
 snapshot():EnemySpecialsSnapshot{return {acidZones:this.acidZones,serial:this.serial,casts:this.casts,missiles:this.missiles,charges:this.charges};}
 restore(data:EnemySpecialsSnapshot){if(!data||!Number.isSafeInteger(data.serial)||!Array.isArray(data.casts)||!Array.isArray(data.missiles)||!(data.charges instanceof Map)||data.missiles.some(m=>!(m.hits instanceof Set))||[...data.charges.values()].some(c=>!(c.hits instanceof Set)))throw Error('敌方技能存档无效');if(!Array.isArray(data.acidZones)||data.acidZones.some(z=>![z.source,z.point?.x,z.point?.z,z.radius,z.damage,z.nextTick,z.ticks].every(Number.isFinite)||z.radius<=0||z.damage<0||!Number.isInteger(z.ticks)||z.ticks<1||z.ticks>4))throw Error('敌方酸蚀区域存档无效');this.acidZones=data.acidZones;this.serial=data.serial;this.casts=data.casts;this.missiles=data.missiles;this.charges=data.charges;}
 private clear(a:Point,b:Point){return clearLine(a,b,0,this.w.obstacles,this.w.terrain);}
 private damage(b:Body,amount:number,percent=0,packet?:object,periodic=false){const source=(packet as PacketOwner|undefined)?.credit,owner=source?.owner??'zerg';if(b.hp<=0||b.heldBy||(funRelation(this.w,source?this.w.entities.get(source.source):undefined,b,owner,source?.source)??b.owner!==owner)===false)return;if(periodic)this.w.hitOverTime(b,amount,[],1,owner,0,1,source?.source);else {const p=packet as {id?:number;cast?:number;source?:number}|undefined;
 const serial=p?.cast??p?.id;this.w.hit(b,amount,[],1,owner,0,1,source?.source??(this.w.expedition.unity?p?.source:undefined),false,false,0,false,false,false,{areaRoot:serial===undefined?undefined:'special/'+serial});}if(packet&&'hits' in packet&&source){const actor=this.w.entities.get(source.source);if(actor)this.w.visual('sound',actor,b,undefined,undefined,{supportSound:'impact'});}if(percent&&b.hp>0&&!b.attributes.includes('Structure'))this.w.hit(b,b.maxHp*percent,[],1,owner,0,1,source?.source);}
 private matches(b:Body,packet:PacketOwner,targetOwner:Body['owner']){const c=packet.credit;return !b.heldBy&&(funRelation(this.w,c?this.w.entities.get(c.source):undefined,b,c?.owner??'zerg',c?.source)??b.owner===targetOwner);}
 private queenBile(u:Entity){
  const w=this.w;if(u.windup>0||w.time<(u.corrosiveBileReady??0))return;
  const range=10,target=w.findTarget(u,range);if(!target||w.edgeDistance(u,target)>range||!this.clear(u,target))return;
  const angle=Math.atan2(target.x-u.x,target.z-u.z),point={x:target.x,z:target.z},count=3;
  const points=Array.from({length:count},(_,i)=>i===0?point:{x:point.x+Math.sin(angle+(i-1)*Math.PI*2/(count-1))*2.2,z:point.z+Math.cos(angle+(i-1)*Math.PI*2/(count-1))*2.2}).filter(p=>this.clear(u,p)&&(!w.terrain||w.terrain.canOccupy(p,0)));
  this.addCast(u,{id:++this.serial,source:u.id,tier:u.enemyTier!,kind:'bile',origin:{x:u.x,z:u.z},point,points,angle,at:w.time+2.5,damage:0,count,range,radius:1,level:u.enemyLevel??1,percent:0},target);resetInterference(u,'corrosiveBileReady');u.corrosiveBileReady=w.time+10;u.lastSkillAt=w.time;
 }
 private newBoss(u:Entity){
  const w=this.w,type=u.unitType;if(!['queen','lurker','ultralisk','mutalisk','corruptor'].includes(type))return null;
  if(u.windup>0||w.time<(u.specialReady??0))return false;
  if(type==='queen'){
   let ally:Entity|undefined,ratio=Infinity;for(const b of w.entities.values())if(b.id!==u.id&&b.owner==='zerg'&&b.hp>0&&b.hp<b.maxHp&&b.enemyTier!=='boss'&&b.enemyTier!=='lord'&&!b.attributes.includes('Structure')&&distance(u,b)<=8&&this.clear(u,b)){const next=b.hp/b.maxHp;if(!ally||next<ratio||next===ratio&&b.id<ally.id){ally=b;ratio=next;}}
   if(ally){const s=w.expedition.plague,blocked=s&&(s.locks[ally.id]??0)>s.tick&&!plagueBoss(ally);ally.hp=Math.min(ally.maxHp,ally.hp+(blocked?0:Math.min(1200,ally.maxHp*.08)*(1-plagueLoss(w,ally,'healing'))));w.effect('heal',u,ally,1,.5);w.visual('skill-heal',u,ally);resetInterference(u,'specialReady');u.specialReady=w.time+8;u.lastSkillAt=w.time;}return false;
  }
  const range=type==='lurker'?14:10,ground=type!=='mutalisk';let target:Body|undefined,nearest=Infinity;
  for(const collection of [w.entities,w.fortifications])for(const b of collection.values())if(b.owner==='terran'&&b.hp>0&&(!ground||!b.flying)&&w.visibleTo(b,'zerg')){const d=distance(u,b);if(d<=range+b.unitRadius&&this.clear(u,b)&&(!target||d<nearest||d===nearest&&b.id<target.id)){target=b;nearest=d;}}
  if(!target)return false;
  const kind=type==='lurker'?'spikes':type==='ultralisk'?'charge':type==='mutalisk'?'fan':'acid',delay=type==='lurker'?1.2:type==='mutalisk'?1:1.5,data=bossFor(type as SpecialType),angle=Math.atan2(target.x-u.x,target.z-u.z),point={x:target.x,z:target.z};
  this.addCast(u,{id:++this.serial,source:u.id,tier:u.enemyTier!,kind,origin:{x:u.x,z:u.z},point,points:[point],angle,at:w.time+delay,damage:data.damage*(u.specialDamageMultiplier??1)*w.enemyDamageFactor(u),count:kind==='spikes'||kind==='fan'?3:1,range,radius:kind==='acid'?3:kind==='spikes'?.6:1,level:1,percent:0},target);resetInterference(u,'specialReady');u.specialReady=w.time+data.cooldown;u.lastSkillAt=w.time;u.facing=angle;u.action='skill';u.velocity={x:0,z:0};return true;
 }
 act(u:Entity,dt:number){if(this.w.expedition.plague?.converted[u.id])return false;if(u.arenaHero||u.arenaElite)return false;if(u.heldBy||u.fun?.kind==='cruelQueen')return false;if(u.owner==='terran'&&this.w.missions.fleet.ceasefire)return false;if(!u.enemyTier||!bossFor(u.unitType as SpecialType))return false;const w=this.w,charge=this.charges.get(u.id),targetOwner=charge?this.target(charge):u.owner==='terran'?'zerg':'terran';
  if(charge&&fieldRooted(w,u)){this.charges.delete(u.id);return false;}
  if(charge){const before={x:u.x,z:u.z},step=Math.min(charge.remaining,12*dt);if(u.unitType==='ultralisk'&&!clearLine(before,{x:u.x+Math.sin(charge.angle)*step,z:u.z+Math.cos(charge.angle)*step},u.unitRadius,w.obstacles,w.terrain)){this.charges.delete(u.id);u.action='idle';u.velocity={x:0,z:0};return true;}translate(u,{x:Math.sin(charge.angle)*step,z:Math.cos(charge.angle)*step},u.unitRadius,false,w.obstacles,w.mapHalf,w.terrain);const moved=distance(before,u);charge.remaining-=moved;u.facing=charge.angle;u.action='move';u.velocity={x:(u.x-before.x)/dt,z:(u.z-before.z)/dt};u.distanceWalked+=moved;
   w.hash.query(u,u.unitRadius+2,b=>{if(this.matches(b,charge,targetOwner)&&b.hp>0&&!b.flying&&!charge.hits.has(b.id)&&distance(u,b)<=u.unitRadius+b.unitRadius+.15&&this.clear(u,b)){charge.hits.add(b.id);this.damage(b,charge.damage,charge.percent,charge);const target=w.entities.get(b.id);if(target&&target.hp>0&&charge.level>=2)w.applyStatus(target,u,'bleed',[0,.2,.25,.3,.4][charge.level-1],3);if(charge.level>=3)w.applyStatus(u,u,'bloodlust',.25,3);}},w.encounters.expanded.short||w.encounters.expanded.queen?undefined:targetOwner);
   if(moved<step*.5||charge.remaining<=.01)this.charges.delete(u.id);return true;}
  if(this.casts.some(c=>c.source===u.id&&c.kind!=='bile')){u.action='skill';u.velocity={x:0,z:0};return true;}
  if(equipmentSkillSealed(w,u))return false;
  if(u.enemyTier==='boss'||u.enemyTier==='lord'){if(u.unitType==='queen')this.queenBile(u);const handled=this.newBoss(u);if(handled!==null)return handled;}
  if(u.unitType==='roach'&&u.enemyTier==='elite'||u.windup>0||w.time<(u.specialReady??0))return false;
  const range=u.unitType==='zergling'?9:u.unitType==='roach'?7:10,target=w.findTarget(u,range);
  if(!target||w.edgeDistance(u,target)>range||!this.clear(u,target))return false;
  const boss=u.enemyTier==='boss'||u.enemyTier==='lord',data=boss?bossFor(u.unitType as SpecialType):null,kind=u.unitType==='zergling'?'charge':u.unitType==='roach'?'cone':u.unitType==='hydralisk'?'fan':'bile',level=u.enemyTier==='lord'?u.enemyLevel??5:u.enemyTier==='boss'?u.unitType==='roach'?2:u.unitType==='hydralisk'?3:u.unitType==='ravager'?5:1:u.enemyLevel??1;
  const delay=kind==='bile'?(boss?1.5:2.5):boss?1:kind==='charge'&&level>=2?.8:kind==='fan'&&level>=2?.9:kind==='charge'?.6:.8,angle=Math.atan2(target.x-u.x,target.z-u.z),count=kind==='fan'?(boss?5:3):kind==='bile'?(boss?5:3):1,point={x:target.x,z:target.z};
  const points=Array.from({length:kind==='bile'?count:1},(_,i)=>i===0?point:{x:point.x+Math.sin(angle+(i-1)*Math.PI*2/(count-1))*2.2,z:point.z+Math.cos(angle+(i-1)*Math.PI*2/(count-1))*2.2}).filter(p=>this.clear(u,p)&&(!w.terrain||w.terrain.canOccupy(p,0)));
  this.addCast(u,{id:++this.serial,source:u.id,tier:u.enemyTier,kind,origin:{x:u.x,z:u.z},point,points,angle,at:w.time+delay,damage:(data?data.damage*(u.specialDamageMultiplier??1):Math.min(kind==='bile'?BILE.damage*(u.weaponDamage/SC2_UNITS.ravager.attackDamage):u.weaponDamage,bossFor(u.unitType as SpecialType).damage*(u.specialDamageMultiplier??1)))*w.enemyDamageFactor(u),count,range,radius:1,level,percent:u.enemyTier==='lord'&&kind!=='cone'?(level===3?.06:level===4?.08:.1)*(w.difficulty==='easy'?.5:1):0},target);resetInterference(u,'specialReady');u.specialReady=w.time+(data?.cooldown??(kind==='bile'?10:8));u.lastSkillAt=w.time;
  if(kind!=='bile'){u.facing=angle;u.action='skill';u.velocity={x:0,z:0};return true;}return false;
 }
 update(dt:number){const w=this.w,pending:EnemyCast[]=[];
  for(const c of this.casts){const source=w.entities.get(c.source),targetOwner=this.target(c);if(c.kind!=='bile'&&(!source||source.hp<=0))continue;if(w.expedition&&source&&(source.stoppedUntil??0)>w.time){c.at+=dt;pending.push(c);continue;}if(c.at>w.time+1e-8){pending.push(c);continue;}
   if(source&&['charge','fan','cone','spikes','acid'].includes(c.kind))w.visual('sound',source,c.point,c.id,undefined,{supportSound:'attack'});
   if(c.kind==='charge'){this.charges.set(c.source,this.inherit(c,{angle:c.angle,remaining:10,damage:c.damage,hits:new Set(),level:c.level,percent:c.percent}));continue;}
   if(c.kind==='fan'){const hits=new Set<number>();for(let i=0;i<c.count;i++)this.missiles.push(this.inherit(c,{...c.origin,cast:c.id,source:c.source,visualFlight:{origin:{...c.origin},point:{...c.point},sourceFlying:c.visual?.sourceFlying??!!source?.flying,targetFlying:c.visual?.targetFlying??false},angle:c.angle+(i-(c.count-1)/2)*.20,remaining:c.range,damage:c.damage,hits,level:c.level,percent:c.percent}));continue;}
   const impacts:Point[]=[];
   const present=()=>{if(c.kind!=='bile'&&c.kind!=='spikes'&&c.kind!=='cone')return;const body:Body=source??{...c.origin,id:c.source,hp:0,maxHp:0,armor:0,unitRadius:0,flying:c.visual?.sourceFlying??false,owner:c.credit?.owner??'zerg',attributes:[]};w.visual('enemy-special-impact',body,c.point,c.id,undefined,{enemySpecial:{kind:c.kind,origin:{...c.origin},points:(c.kind==='cone'?impacts:c.points).map(p=>({...p})),angle:c.angle,range:c.range,radius:c.radius}});};
   if(c.kind==='spikes'){const hits=new Set<number>();for(const angle of [c.angle-.2,c.angle,c.angle+.2]){const dx=Math.sin(angle),dz=Math.cos(angle);w.hash.query(c.origin,c.range+2,b=>{const x=b.x-c.origin.x,z=b.z-c.origin.z,along=x*dx+z*dz,across=Math.abs(x*dz-z*dx);if(!this.matches(b,c,targetOwner)||b.flying||b.hp<=0||hits.has(b.id)||along<0||along>c.range||across>c.radius+b.unitRadius||!this.clear(c.origin,b))return;hits.add(b.id);this.damage(b,c.damage,0,c);},w.encounters.expanded.short||w.encounters.expanded.queen?undefined:targetOwner);}present();continue;}
   if(c.kind==='acid'){w.hash.query(c.point,c.radius+2,b=>{if(this.matches(b,c,targetOwner)&&!b.flying&&distance(c.point,b)<=c.radius+b.unitRadius&&this.clear(c.point,b))this.damage(b,c.damage,0,c);},w.encounters.expanded.short||w.encounters.expanded.queen?undefined:targetOwner);if(source)w.visual('sound',source,c.point,c.id,undefined,{supportSound:'impact'});this.acidZones.push(this.inherit(c,{source:c.source,point:c.point,radius:c.radius,damage:c.damage/6,nextTick:w.time+1,ticks:4}));continue;}
   if(c.kind==='cone'){w.hash.query(c.origin,c.range+2,b=>{const d=distance(c.origin,b),angle=Math.atan2(b.x-c.origin.x,b.z-c.origin.z),delta=Math.atan2(Math.sin(angle-c.angle),Math.cos(angle-c.angle));if(this.matches(b,c,targetOwner)&&!b.flying&&d<=c.range+b.unitRadius&&Math.abs(delta)<=.6&&this.clear(c.origin,b)){if(b.hp>0)impacts.push({x:b.x,z:b.z});this.damage(b,c.damage,0,c);const target=w.entities.get(b.id);if(target&&target.hp>0&&c.level>=2)w.applyStatus(target,c.source,'acidArmor',[0,1,1.5,2,3][c.level-1],4);}},w.encounters.expanded.short||w.encounters.expanded.queen?undefined:targetOwner);}
   else {const hits=new Set<number>();for(const p of c.points){w.hash.query(p,c.radius+2,b=>{if(!this.matches(b,c,targetOwner)||b.flying||hits.has(b.id)||distance(p,b)>c.radius+b.unitRadius||!this.clear(p,b))return;hits.add(b.id);this.damage(b,c.damage,c.percent,c);const target=w.entities.get(b.id);if(target&&target.hp>0&&(c.level>=2||c.corruptionDot!==undefined)){const status=w.applyStatus(target,c.source,'corruption',[.2,.2,.3,.35,.4][c.level-1],4);if(c.corruptionDot!==undefined)status.periodic={damage:c.corruptionDot,owner:c.credit?.owner??'zerg',nextTick:w.time+1,interval:1};}},w.encounters.expanded.short||w.encounters.expanded.queen?undefined:targetOwner);if(source)w.effect('explosion',source,p,c.radius,.5);}if(c.tier==='elite'&&c.level>=3)w.addCorrosionZone(c.source,c.points,c.damage,c.credit?.owner);}
   present();
  }this.casts=pending;
  this.missiles=this.missiles.filter(m=>{const targetOwner=this.target(m),before={x:m.x,z:m.z},step=Math.min(m.remaining,16*dt);m.x+=Math.sin(m.angle)*step;m.z+=Math.cos(m.angle)*step;m.remaining-=step;if(!this.clear(before,m))return false;w.hash.query(m,2,b=>{if(this.matches(b,m,targetOwner)&&b.hp>0&&!m.hits.has(b.id)&&distance(m,b)<b.unitRadius+.2&&this.clear(before,b)){m.hits.add(b.id);this.damage(b,m.damage,m.percent,m);const target=w.entities.get(b.id);if(target&&target.hp>0&&m.level>=2)w.applyStatus(target,m.source,'neural',[0,.1,.15,.2,.3][m.level-1],3);}},w.encounters.expanded.short||w.encounters.expanded.queen?undefined:targetOwner);return m.remaining>.01;});
  for(const zone of this.acidZones)while(zone.ticks>0&&w.time+1e-8>=zone.nextTick){const targetOwner=this.target(zone);w.hash.query(zone.point,zone.radius+2,b=>{if(this.matches(b,zone,targetOwner)&&!b.flying&&distance(zone.point,b)<=zone.radius+b.unitRadius&&this.clear(zone.point,b))this.damage(b,zone.damage,0,zone,true);},w.encounters.expanded.short||w.encounters.expanded.queen?undefined:targetOwner);zone.nextTick++;zone.ticks--;}this.acidZones=this.acidZones.filter(z=>z.ticks>0);
  for(const id of this.charges.keys())if((w.entities.get(id)?.hp??0)<=0)this.charges.delete(id);
 }
}
