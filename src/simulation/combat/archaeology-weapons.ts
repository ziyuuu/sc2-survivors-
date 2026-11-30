import {unitData} from './expedition-combat';
import {crowned,deferImpact} from './archaeology-signatures';
import type {World} from '../world';
import type {Entity,Point} from '../types';
import {arcRank,av,arcMember,arcEvent,arcRoll} from './archaeology-state';
import {configuredSeats} from './archaeology-forms';
import {eligible,dist} from './psionic-effects';
import {trueMember} from './unity-roster';
export interface ArcShot {key:string;at:number;factor:number;target:number;round:number;wide:number;lance:boolean;crown?:number;shards:number;heat:boolean;contact:boolean}
export interface ArcBlade {origin?:Entity;id:number;source:number;born:number;start:Point;end:Point;at:number;damage:number;out:number[];back:number[]}
export function arcDirect(w:World,u:Entity,t:Entity,amount:number,card:Parameters<typeof arcEvent>[1],pure=false){
 if(t.hp<=0||amount<=0)return;const before=t.hp+(t.shield??0);
 w.hit(t,amount,[],1,'terran',.5,0,u.id,false,false,0,false,false,false,{trueDamage:pure,direct:true,derived:true});
 const loss=Math.max(0,before-t.hp-(t.shield??0));arcEvent(w,card,'impact',u,t,loss,u.id,t.id);return loss;
}
export function beginAncientRound(w:World,u:Entity,t:Entity){
 const s=w.expedition.archaeology;if(!s||!trueMember(w,u)||!eligible(w,t))return;
 const me=arcMember(s,u.id,u.bornAt),ranged=u.attackRange>=2.5,seq=u.shotSequence??0;
 const key=u.id+'/'+u.bornAt+'/'+seq,shot:ArcShot={key,at:w.time,target:t.id,round:seq,factor:1,wide:1,lance:false,shards:0,heat:false,contact:false};
 if(u.arcForm&&arcRank(w,'N07'))shot.crown=crowned(w,u)?arcRank(w,'N07'):0;
 const boost=(card:Parameters<typeof av>[1],param:string)=>{shot.factor*=1+av(w,card,param)/100;arcEvent(w,card,'launch',u,t,shot.factor,u.id,t.id);};
 if(me.calibrated){boost('W06','shotPct');me.calibrated=false;if(arcRank(w,'P04'))me.lineReady=0;}
 if(ranged&&arcRank(w,'G03')&&w.time-me.lastRound>=3)boost('G03','shotPct');
 if(ranged&&arcRank(w,'B04')&&w.time>=me.shotReady&&(t.flying||t.enemyTier)){boost('B04','shotPct');me.shotReady=w.time+av(w,'B04','cd');}
 if(!ranged&&arcRank(w,'P02')&&w.time>=me.evadeReady&&arcRoll(s,'P02')<av(w,'P02','chancePct')/100){
  me.evadeUntil=w.time+av(w,'P02','life');me.evadeReady=w.time+av(w,'P02','icd');arcEvent(w,'P02','shift',u,u,me.evadeUntil,u.id);
 }
 if(ranged&&arcRank(w,'P03')&&arcRoll(s,'P03')<av(w,'P03','chancePct')/100){shot.factor*=av(w,'P03','damageFactor');shot.wide=av(w,'P03','widthFactor');arcEvent(w,'P03','launch',u,t,shot.wide,u.id,t.id);}
 if(ranged&&arcRank(w,'P04')&&w.time>=(me.lineReady??0)){shot.lance=true;me.lineReady=w.time+av(w,'P04','cd');}
 if(me.legacy){shot.factor*=1+me.legacy;delete me.legacy;}
 if(s.hot.includes(u.unitType)){shot.heat=true;s.hot=s.hot.filter(f=>f!==u.unitType);}
 me.lastRound=w.time;me.rounds++;
 if(arcRank(w,'B09')&&me.rounds%av(w,'B09','rounds')===0)shot.shards=1+5-(configuredSeats(w,u.unitType)??5);
 u.arcShot=shot;s.shots[key]=shot;
}
export function firstWedge(w:World,u:Entity,t:Entity){
 const s=w.expedition.archaeology;if(!s||!arcRank(w,'W07')||u.attackRange>=2.5||t.hp!==t.maxHp&&(!t.maxShield||t.shield!==t.maxShield))return 0;
 const key=u.id+'/'+u.bornAt+'/'+t.id+'/'+t.bornAt;if(s.wedges[key])return 0;s.wedges[key]=true;const penetration=av(w,'W07','penetrationPct')/100;
 arcEvent(w,'W07','wedge',u,t,penetration,u.id,t.id);return penetration;
}
export function arcWeaponHit(w:World,u:Entity,t:Entity,budget:number){
 const s=w.expedition.archaeology,shot=u.arcShot;if(!s||!shot||s.shots[shot.key]?.contact!==false)return;
 if(shot.target!==t.id)return;s.shots[shot.key].contact=true;
 if(u.arcForm==='dragoon'){
  const m=arcMember(s,u.id,u.bornAt);
  if(t.hp>0&&m.phaseTarget===t.id&&m.phaseBorn===t.bornAt){delete m.phaseTarget;delete m.phaseBorn;deferImpact(w,u,t,'G01',budget*.25,.25);arcEvent(w,'G01','phase-close',u,t,budget*.25,u.id,t.id);}
  else {delete m.phaseTarget;delete m.phaseBorn;if(t.hp>0){m.phaseTarget=t.id;m.phaseBorn=t.bornAt;}if(t.hp>0)arcEvent(w,'G01','phase-mark',u,t,1,u.id,t.id);}
 }
 if(u.arcForm==='wrathwalker'&&t.hp>0&&t.enemyTier&&shot.crown){const m=arcMember(s,u.id,u.bornAt);if((m.sealed??0)<=w.time)m.precharge=[.45,.5625,.675][shot.crown-1];}
 if(s.spirit&&u.heroId===s.spirit&&trueMember(w,u)){
  const melee=u.attackRange<2.5,d=dist(u,t)||1,dx=(t.x-u.x)/d,dz=(t.z-u.z)/d,p=melee?u:t;
  w.hash.query(p,2.5,b=>{const e=w.entities.get(b.id);if(e&&e!==t&&eligible(w,e)&&dist(e,p)<=2&&(melee?(e.x-u.x)*dx+(e.z-u.z)*dz>=dist(u,e)*Math.cos(55*Math.PI/180):!unitData(u).splash.length))arcDirect(w,u,e,budget*av(w,'O02','splashRatio'),'O02');});
 }
 if(arcRank(w,'W04'))arcDirect(w,u,t,budget*av(w,'W04','truePct')/100,'W04',true);
 const d=dist(t,u)||1,dx=(t.x-u.x)/d,dz=(t.z-u.z)/d;
 const enemies:Entity[]=[];if(shot.lance||shot.shards||shot.heat||t.hp<=0&&arcRank(w,'G07'))w.hash.query(t,5,b=>{
  const e=w.entities.get(b.id);if(e&&e!==t&&eligible(w,e)&&w.targetAllowed(u,e))enemies.push(e);});
 const along=(e:Entity)=>(e.x-t.x)*dx+(e.z-t.z)*dz,across=(e:Entity)=>Math.abs((e.x-t.x)*dz-(e.z-t.z)*dx);
 if(shot.lance)for(const e of enemies.filter(e=>along(e)>0&&along(e)<=4&&across(e)<=.55+e.unitRadius).sort((a,b)=>along(a)-along(b)||a.id-b.id).slice(0,av(w,'P04','extraTargets')))arcDirect(w,u,e,budget*.65,'P04');
 if(shot.shards){const targets=enemies.filter(e=>dist(t,e)<=4).sort((a,b)=>dist(t,a)-dist(t,b)||a.id-b.id);
  const valid=t.hp>0?[t,...targets]:targets;
  for(let i=0;i<shot.shards&&valid.length;i++)arcDirect(w,u,i<valid.length?valid[i]:t.hp>0?t:valid[0],budget*.18*(i<valid.length?1:.4),'B09');}
 if(shot.heat){
  arcEvent(w,'P06','cone',t,{x:t.x+dx*3.5,z:t.z+dz*3.5},budget,u.id);
  for(const e of enemies)if(dist(e,t)<=3.5&&along(e)>=dist(e,t)*Math.cos(35*Math.PI/180))arcDirect(w,u,e,budget*av(w,'P06','coneDamagePct')/100,'P06');
 }
 if(shot.wide>1){
  const mid={x:(u.x+t.x)/2,z:(u.z+t.z)/2},halfWidth=.3*shot.wide;
  w.hash.query(mid,d/2+halfWidth+2,body=>{
   const e=w.entities.get(body.id);if(!e||e.id===t.id||!eligible(w,e)||!w.targetAllowed(u,e)||!w.hasAttackLine(u,e))return;
   const axial=along(e);if(axial>=-d&&axial<=e.unitRadius&&across(e)<=halfWidth+e.unitRadius)arcDirect(w,u,e,budget,'P03');
  });
 }
 if(t.hp<=0&&!t.flying&&!t.enemyTier&&arcRank(w,'G07')&&u.attackRange<2.5){
  const e=enemies.filter(e=>!e.flying&&dist(t,e)<=4).sort((a,b)=>dist(t,a)-dist(t,b)||a.id-b.id)[0];
  if(e)s.blades.push({id:++s.serial,origin:structuredClone(u),source:u.id,born:u.bornAt,start:{x:t.x,z:t.z},end:{x:e.x,z:e.z},at:w.time,damage:budget,out:[],back:[]});
 }
}
export function tickArcBlades(w:World){
 const s=w.expedition.archaeology!;
 for(const b of s.blades){
  const u=b.origin??w.entities.get(b.source);if(!u||u.bornAt!==b.born)continue;
  const length=dist(b.start,b.end),duration=length/12;if(!duration)continue;
  const age=w.time-b.at;
  for(const back of [false,true]){
   const dt=age-(back?duration:0);if(dt<0||dt>duration+1/60)continue;
   const f=Math.max(0,Math.min(1,dt/duration)),a=back?b.end:b.start,z=back?b.start:b.end,p={x:a.x+(z.x-a.x)*f,z:a.z+(z.z-a.z)*f},hits=back?b.back:b.out;
   w.hash.query(p,1.8,body=>{const t=w.entities.get(body.id);if(t&&!t.flying&&eligible(w,t)&&!hits.includes(t.id)&&dist(t,p)<=t.unitRadius+.23){hits.push(t.id);arcDirect(w,u,t,b.damage*av(w,'G07',back?'backPct':'outPct')/100,'G07');}});
  }
 }
 s.blades=s.blades.filter(b=>w.time-b.at<=dist(b.start,b.end)/6+1/60);
 if(w.tick%60===0){
  const airborne=new Set(w.weaponFlights.map(p=>p.source.arcShot?.key));
  for(const [k,shot] of Object.entries(s.shots))if(w.time-shot.at>5&&!airborne.has(k))delete s.shots[k];
  for(const k of Object.keys(s.wedges)){const [id,born,target,gen]=k.split('/').map(Number);const a=w.entities.get(id),t=w.entities.get(target);if(!a||a.hp<=0||a.bornAt!==born||!t||t.hp<=0||t.bornAt!==gen)delete s.wedges[k];}
  for(const [id,v] of Object.entries(s.weakness))if(v.until<=w.time||w.entities.get(+id)?.bornAt!==v.born)delete s.weakness[+id];
  for(const id of Object.keys(s.members))if(!w.entities.has(+id))delete s.members[+id];
 }
}
