import type {World} from '../world';
import type {Entity,Point} from '../types';
import {PURIFICATION_NOVA} from '../../data/protoss-six';
import {SOURCE_ABILITIES,SOURCE_INTERCEPTOR} from '../../data/expansion-units';
import {unityValue as value,type UnityBeam} from './unity-state';
import {roster,strength,receipt} from './unity-roster';
import {dist,eligible} from './psionic-effects';
import {unitData} from './expedition-combat';

export function layerOutput(w:World,u:Entity,air:boolean,perSecond:boolean){
 if(u.unitType==='carrier'||u.heroId==='purifier_flagship'){
  let output=0;for(const child of w.entities.values())if(child.summonKind==='interceptor'&&child.summonOwnerId===u.id&&child.hp>0)output+=child.weaponDamage*(u.heroId==='purifier_flagship'?1:SOURCE_INTERCEPTOR.weapon.attacks)/(perSecond?child.attackPeriod:1);
  return output*strength(w,u);
 }
 const d=unitData(u),compatible=d.targetType==='both'||d.targetType===(air?'air':'ground');
 if(compatible&&u.weaponDamage>0)return u.weaponDamage*(u.unitType==='mothership'?4:d.attacks)*strength(w,u)/(perSecond?u.attackPeriod:1);
 if(!perSecond)return 0;
 if(u.unitType==='disruptor'&&!air)return PURIFICATION_NOVA.damage*w.growth(u).damage*strength(w,u)/PURIFICATION_NOVA.cooldownS;
 if(u.unitType==='high_templar'&&w.expedition.tech.storm)return SOURCE_ABILITIES.psiStorm.damagePerTick*SOURCE_ABILITIES.psiStorm.searchPeriods*strength(w,u)/SOURCE_ABILITIES.psiStorm.cooldown;
 return 0;
}
export function beamEnds(b:UnityBeam,t:number){
 const phase=Math.min(1,Math.max(0,(t-b.start)/b.duration)),off=(phase-.5)*b.width;
 return [-1,1].map(sign=>({x:b.center.x+sign*off*b.normal.x,z:b.center.z+sign*off*b.normal.z}));
}
function segmentDistance(a:Point,b:Point){
 const x=b.x-a.x,z=b.z-a.z,n=x*x+z*z,t=n?Math.min(1,Math.max(0,-(a.x*x+a.z*z)/n)):0;return Math.hypot(a.x+t*x,a.z+t*z);
}
const minus=(a:Point,b:Point)=>({x:a.x-b.x,z:a.z-b.z});
export function sweepUnity(w:World){
 const s=w.expedition.unity!,now=w.time+1e-8;
 if(!s.beam&&now<(s.clocks.beam??0))return;
 const members=roster(w).members,beam=s.beam;
 if(beam&&now<beam.start+Math.min(beam.duration,beam.sample*.1)){
  if(!members.some(u=>u.hp>0))delete s.beam;
  return;
 }
 const army=members.filter(u=>u.hp>0);
 if(!army.length){delete s.beam;return;}
 const center={x:0,z:0};for(const u of army){center.x+=u.x/army.length;center.z+=u.z/army.length;}
 if(!s.beam){
  const ground=army.reduce((n,u)=>n+layerOutput(w,u,false,true),0),air=army.reduce((n,u)=>n+layerOutput(w,u,true,true),0),width=3+.12*army.length;
  const enemies:Entity[]=[];w.hash.query(center,10,b=>{const t=w.entities.get(b.id);if(t&&eligible(w,t)&&dist(t,center)<=10&&(t.flying?air:ground)>0)enemies.push(t);});
  let best:Entity|undefined,score=-1,distance=Infinity,normal={x:1,z:0};
  for(const e of enemies){const d=dist(center,e),dir={x:(e.x-center.x)/(d||1),z:(e.z-center.z)/(d||1)},n={x:dir.z,z:-dir.x};
   const count=enemies.reduce((m,t)=>{const v=minus(t,e);return m+Number(Math.abs(v.x*n.x+v.z*n.z)<=width*.5+t.unitRadius&&Math.abs(v.x*dir.x+v.z*dir.z)<=.25+t.unitRadius);},0);
   if(count>score||count===score&&(d<distance||d===distance&&e.id<best!.id)){best=e;score=count;distance=d;normal=n;}}
  if(!best)return;
  s.clocks.beam=w.time+value(w,'O03','periodS');const p=value(w,'O03','powerSeconds');
  s.beam={id:w.nextId++,flying:best.flying,from:center,center:{x:best.x,z:best.z},normal,width,ground:ground*p,air:air*p,duration:1+Math.min(1,army.reduce((n,u)=>n+u.maxHp+(u.maxShield??0),0)/4000),start:w.time+.25,sample:0,hit:[],previous:{}};
  receipt(w,'O03',center,best,width,'launch');
 }
 const b=s.beam;if(w.time+1e-8<b.start)return;
 const last=Math.ceil(b.duration/.1);
 while(b.sample<=last&&w.time+1e-8>=b.start+Math.min(b.duration,b.sample*.1)){
  const now=b.start+Math.min(b.sample*.1,b.duration),previous=b.start+Math.max(0,(b.sample-1)*.1),a=beamEnds(b,previous),c=beamEnds(b,now),positions:Record<string,Point>={};
  for(const t of w.entities.values()){if(!eligible(w,t)||!(t.flying?b.air:b.ground)||b.hit.includes(t.id))continue;
   const key=t.id+':'+t.bornAt,lastPosition=b.previous[key]??t.prev;positions[key]={x:t.x,z:t.z};
   if(a.some((start,i)=>segmentDistance(minus(start,lastPosition),minus(c[i],t))<=.25+t.unitRadius)){
    b.hit.push(t.id);const life=t.hp+(t.shield??0);w.hit(t,t.flying?b.air:b.ground,[],1,'terran',0,0,undefined,false,false,0,false,false,false,{derived:true});receipt(w,'O03',center,t,life-t.hp-(t.shield??0),'impact');
   }
  }b.previous=positions;b.sample++;
 }
 if(b.sample>last)delete s.beam;
}
