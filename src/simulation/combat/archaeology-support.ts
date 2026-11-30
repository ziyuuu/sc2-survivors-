import {HEROES,HERO_IDS_BY_RACE} from '../../data/heroes';
import type {World} from '../world';
import type {Entity,Point,HeroRecord} from '../types';
import {deployExpeditionHero,heroModelReady} from './expedition-heroes';
import {identityReserved} from '../missions/rewards';
import {arcRank,av,arcEvent} from './archaeology-state';
import {eligible,dist} from './psionic-effects';
import {arcDirect} from './archaeology-weapons';

export function ensureAncientSupport(w:World,stage:string){
 const s=w.expedition.archaeology!;
 if(arcRank(w,'O02')&&!s.spirit){
  const eligible=HERO_IDS_BY_RACE.protoss.filter(id=>!w.heroes.has(id)&&!identityReserved(w,'hero',id)&&heroModelReady(id));
  const id=eligible.find(id=>w.expedition.tech['unlock.'+HEROES[id].baseFamily])??eligible[0];
  if(id){const rec:HeroRecord={id,rank:1,entityId:null,skillReady:w.time,revivePaid:false,awaitingSpawn:true};
   s.spirit=id;w.heroes.set(id,rec);deployExpeditionHero(w,rec,false);
   const hero=w.heroEntity(id);if(hero)arcEvent(w,'O02','arrival',hero,hero,1,hero.id);}
 }
 for(const kind of ['fort','carrier'] as const){
  const card=kind==='fort'?'O01':'N02';if(!arcRank(w,card))continue;
  const previous=s.independent[kind];if(previous?.stage===stage)continue;
  const survivor=previous&&w.entities.get(previous.id);
  if(survivor&&survivor.hp>0){previous.stage=stage;delete previous.sweep;continue;}
  const fort=kind==='fort',u=w.addUnit(fort?'sentry':'carrier','terran',w.anchor.x-1.5,w.anchor.z-1.5);
  u.arcIndependent=kind;u.arcForm=undefined;u.arcSphere=undefined;u.temporary=true;u.modelKey=fort?'arc.fort':'carrier';u.flying=true;
  u.maxHp=u.hp=fort?800:350;u.maxShield=u.shield=fort?640:420;u.armor=fort?6:4;u.shieldArmor=fort?4:3;u.unitRadius=fort?1.35:1.1;
  u.moveSpeed=fort?2.2:2.6;u.attackRange=fort?7:8;u.maxEnergy=u.energy=0;u.weaponDamage=0;
  s.independent[kind]={stage,id:u.id,next:w.time,side:w.time};w.hash.invalidatePlanes();
  arcEvent(w,card,'arrival',u,u,1,u.id);
 }
}
function contacts(w:World,p:Point,r:number){
 const found:Entity[]=[];w.hash.query(p,r,b=>{const t=w.entities.get(b.id);if(t&&eligible(w,t)&&dist(p,t)<=r&&w.visibleTo(t,'terran'))found.push(t);});
 return found;
}
function cluster(enemies:Entity[],radius:number){let best:Entity|undefined,count=0;
 for(const t of enemies){const n=enemies.reduce((sum,v)=>sum+Number(dist(t,v)<=radius),0);if(n>count||n===count&&best&&t.id<best.id){best=t;count=n;}}
 return best;
}
export function tickIndependent(w:World,u:Entity,dt:number){
 const kind=u.arcIndependent;if(!kind)return false;
 const s=w.expedition.archaeology!,job=s.independent[kind];if(!job||job.id!==u.id||u.hp<=0)return true;
 const dx=w.anchor.x-u.x,dz=w.anchor.z-u.z,d=Math.hypot(dx,dz);u.prev={x:u.x,z:u.z};
 if(d>4){const step=Math.min(d-4,u.moveSpeed*dt*(d>8?2:1));u.x+=dx/d*step;u.z+=dz/d*step;u.facing=Math.atan2(dx,dz);u.action='move';}
 else u.action='idle';
 u.velocity={x:(u.x-u.prev.x)/dt,z:(u.z-u.prev.z)/dt};
 if(w.time-(u.lastDamagedAt??-100)>(u.shieldDelay??10))u.shield=Math.min(u.maxShield??0,(u.shield??0)+(u.shieldRegen??2)*dt);
 const fort=kind==='fort',id=fort?'O01':'N02';
 if(job.sweep){
  const sweep=job.sweep;
  while(sweep.samples<5&&w.time+1e-8>=sweep.at+.25*(sweep.samples+1)){
   const offset=(sweep.samples-2)*.27;sweep.samples++;
   for(const t of contacts(w,sweep.p,4)){
    if(t.flying)continue;
    const x=t.x-sweep.p.x,z=t.z-sweep.p.z,along=x*sweep.axis.x+z*sweep.axis.z,cross=x*sweep.axis.z-z*sweep.axis.x;
    if(Math.abs(along)<=2.8&&Math.min(Math.abs(cross-offset),Math.abs(cross+offset))<=.575+t.unitRadius)
     arcDirect(w,u,t,av(w,'N02','beamTotal')/5,'N02');
   }
  }
  if(sweep.samples>=5)delete job.sweep;
 }
 if(w.tick%6!==u.id%6||w.order&&!w.order.arrived)return true;
 const enemies=contacts(w,u,fort?7:9),nearest=enemies.reduce<Entity|undefined>((a,b)=>!a||dist(u,b)<dist(u,a)?b:a,undefined);
 u.attackTarget=nearest?.id??null;
 if(fort&&nearest&&w.time+1e-8>=job.side){job.side=w.time+2;const damage=[0,28,36,44][arcRank(w,'O01')];
  for(const t of [nearest,enemies.find(t=>t!==nearest)??nearest]){arcEvent(w,id,'side',u,t,damage,u.id,t.id);arcDirect(w,u,t,damage,id);}}
 if(w.time+1e-8<job.next)return true;
 const t=cluster(fort?enemies:enemies.filter(e=>!e.flying),fort?2.5:1.15);if(!t)return true;
 u.facing=u.attackFacing=Math.atan2(t.x-u.x,t.z-u.z);u.lastShotAt=w.time;u.action='attack';u.shotSequence=(u.shotSequence??0)+1;
 job.next=w.time+av(w,id,'cd');arcEvent(w,id,'launch',u,t,av(w,id,fort?'heavy':'beamTotal'),u.id,t.id);
 if(fort){for(const e of contacts(w,t,2.5))arcDirect(w,u,e,av(w,id,'heavy'),id);}
 else{const theta=u.facing;job.sweep={p:{x:t.x,z:t.z},axis:{x:Math.sin(theta),z:Math.cos(theta)},at:w.time,samples:0};}
 return true;
}
