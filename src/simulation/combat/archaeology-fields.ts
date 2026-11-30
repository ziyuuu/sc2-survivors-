import {blocked} from '../movement/steering';
import {ensureAncientSupport} from './archaeology-support';
import {tickAncientActors} from './archaeology-signatures';
import {tickAncientRecovery} from './archaeology-defense';
import {tickArcBlades} from './archaeology-weapons';
import {fuseAncients,sphereFactor} from './archaeology-roster';
import type {World} from '../world';
import type {Entity,Point} from '../types';
import type {ArcShort} from '../../data/protoss-archaeology';
import {arcRank,av,arcMember,arcEvent,newArc,type ArcField} from './archaeology-state';
import {trueMember} from './unity-roster';
import {eligible,dist} from './psionic-effects';
import {stageKey} from './psionic-state';
const rate=60;
const publicFields:ArcShort[]=['W06','G04','G06','B06','N04','N05','N06','N09','O03'];
export function projections(f:ArcField,p:Point){
 const dx=p.x-f.center.x,dz=p.z-f.center.z;
 return {along:dx*f.axis.x+dz*f.axis.z,across:dx*f.axis.z-dz*f.axis.x};
}
export function insideArc(f:ArcField,p:Point){
 if(f.radius>0)return (p.x-f.center.x)**2+(p.z-f.center.z)**2<=f.radius**2;
 const {along,across}=projections(f,p);return Math.abs(along)<=f.length/2&&Math.abs(across)<=f.width/2;
}
function active(w:World,f:ArcField){return w.tick>=f.activeTick&&w.tick<f.expireTick;}
export function arcArmor(w:World,t:Point){
 const s=w.expedition.archaeology;if(!s)return 1;const d='id' in t?s.debuffs[t.id as number]:undefined;let cut=d&&d.until>w.time&&'bornAt' in t&&d.born===t.bornAt?d.cut:0;
 for(const f of s.fields)if(active(w,f)&&f.power&&insideArc(f,t))cut=Math.max(cut,f.power);
 return 1-cut/100;
}
export function arcSlow(w:World,u:Entity){
 if(u.owner!=='zerg'||u.flying||u.enemyTier==='boss'||u.enemyTier==='lord')return 1;
 const f=w.expedition.archaeology?.fields.find(f=>(f.card==='N04'||f.card==='G04')&&active(w,f)&&insideArc(f,u));
 return f?1-av(w,'G04','slowPct')/100*(u.enemyTier==='elite'?.5:1):1;
}
export function arcOutgoing(w:World,u:Entity){
 return w.expedition.archaeology?.fields.some(f=>f.card==='N06'&&active(w,f)&&insideArc(f,u))?1-av(w,'N06','outCutPct')/100:1;
}
function canonical(w:World,p:Point){
 const limit=w.mapHalf-.25;return {x:Math.max(-limit,Math.min(limit,p.x)),z:Math.max(-limit,Math.min(limit,p.z))};
}
function offset(p:Point,d:Point,n:number){return {x:p.x+d.x*n,z:p.z+d.z*n};}
function formation(w:World,army:Entity[],enemies:Entity[]){
 const center={x:0,z:0};for(const u of army){center.x+=u.x/army.length;center.z+=u.z/army.length;}
 let nearest:Entity|undefined,best=Infinity;
 for(const e of enemies){const d=dist(center,e);if(d<best||d===best&&e.id<nearest!.id){nearest=e;best=d;}}
 const axis=nearest&&best>.0001?{x:(nearest.x-center.x)/best,z:(nearest.z-center.z)/best}:{x:Math.sin(w.anchor.facing),z:Math.cos(w.anchor.facing)};
 const front=Math.max(0,...army.map(u=>(u.x-center.x)*axis.x+(u.z-center.z)*axis.z));
 return {center,axis,front};
}
export function inscribe(w:World,card:ArcShort,source:Entity,p:Point,axis:Point,radius:number,length:number,width:number,life:number,power=0){
 const s=w.expedition.archaeology!,tick=w.tick,start=tick+24;
 const f:ArcField={serial:++s.serial,source:source.id,generation:source.bornAt,card,rank:arcRank(w,card),center:canonical(w,p),axis:{...axis},radius,length,width,power,writtenTick:tick,activeTick:start,expireTick:start+Math.ceil(life*rate),lastPulse:-1,nextShot:0,closed:false,consumed:[]};
 s.fields.push(f);arcEvent(w,card,'write',f.center,f.center,0,source.id);return f;
}
export function arcStrike(w:World,id:ArcShort,f:ArcField,t:Entity,amount:number,pure=false){
 if(t.hp<=0||amount<=0)return;
 const before=t.hp+(t.shield??0);
 w.hit(t,amount,[],1,'terran',.5,0,f.source,false,false,0,false,false,false,{trueDamage:pure,derived:true,direct:!pure});
 arcEvent(w,id,'impact',f.center,t,Math.max(0,before-t.hp-(t.shield??0)),f.source,t.id);
}
function placePublic(w:World,id:ArcShort,army:Entity[],enemies:Entity[]){
 const s=w.expedition.archaeology!,{center,axis,front}=formation(w,army,enemies),source=army[0];
 let p=center,d=axis,r=av(w,id,'radius'),length=av(w,id,'length'),width=av(w,id,'width'),life=av(w,id,'life')||4,power=0;
 switch(id){
  case 'N04':case 'G04':p=offset(center,axis,front+2);d={x:axis.z,z:-axis.x};break;
  case 'G06':p=offset(center,axis,front+2);power=av(w,id,'shredPct');break;
  case 'B06':case 'N05':p=offset(center,axis,front+3);life=id==='B06'?3:3.25;break;
  case 'N06':p=offset(center,axis,-length/2);break;
  case 'N09':p=offset(center,axis,front+2);life=arcRank(w,'W04')?3:4;break;
  case 'O03':{
   p=offset(center,axis,front+3);let count=0,best=Infinity;
   for(const e of enemies){if(dist(e,center)>12)continue;let n=0;w.hash.query(e,r,b=>{const v=w.entities.get(b.id);if(v&&eligible(w,v)&&dist(e,v)<=r)n++;});
    const delta=dist(center,e);if(n>count||n===count&&delta<best){count=n;best=delta;p=e;}}
   life=1.45;break;
  }
 }
 inscribe(w,id,source,p,d,r,length,width,life,power);s.clocks[id]=w.tick+rate*av(w,id,'cd');
 if(id==='N04'||id==='G04'){s.clocks.G04=s.clocks[id];s.clocks.N04=s.clocks[id];}
}
function sWeak(w:World,t:Entity){w.expedition.archaeology!.weakness[t.id]={born:t.bornAt,until:w.time+3};}
function displacement(w:World,t:Entity,p:Point){
 const point=canonical(w,p),dx=point.x-t.x,dz=point.z-t.z,steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.15)),base={x:t.x,z:t.z};
 for(let i=1;i<=steps;i++){const q={x:base.x+dx*i/steps,z:base.z+dz*i/steps};
  if(!t.flying&&(w.terrain&&!w.terrain.canOccupy(q,t.unitRadius)||blocked(q,t.unitRadius,w.obstacles)))break;t.x=q.x;t.z=q.z;
 }
}
function resolvePublic(w:World,f:ArcField,army:Entity[],enemies:Entity[]){
 const elapsed=(w.tick-f.activeTick)/rate;if(elapsed<0)return;
 const id=f.card,tick=w.tick;
 if(id==='W06'){
  for(const u of army)if(insideArc(f,u)&&!f.consumed.includes(u.id)){f.consumed.push(u.id);arcMember(w.expedition.archaeology!,u.id,u.bornAt).calibrated=true;arcEvent(w,id,'collect',f.center,u,1,f.source,u.id);}
 }else if(id==='N04'||id==='G04'){
  if(!f.closed&&arcRank(w,'N04'))for(const e of enemies){
   if(e.flying)continue;const now=projections(f,e),old=projections(f,e.prev),change=now.across-old.across;
   if(!change||now.across*old.across>0)continue;const acrossAt=old.along+(now.along-old.along)*(-old.across/change);
   if(Math.abs(acrossAt)>f.length/2)continue;f.closed=true;arcEvent(w,'N04','close',f.center,e,0,f.source,e.id);
   for(const t of enemies)if(!t.flying&&(t===e||insideArc(f,t))){arcStrike(w,'N04',f,t,av(w,'N04','impact'));if(!t.enemyTier)t.stoppedUntil=Math.max(t.stoppedUntil??0,w.time+av(w,'N04','stop'));}break;
  }
 }else if(id==='N06'&&tick%rate===0&&f.lastPulse!==tick){
  f.lastPulse=tick;for(const u of army)if(u.maxShield&&insideArc(f,u)){const old=u.shield??0;u.shield=Math.min(u.maxShield,old+u.maxShield*av(w,id,'shieldPct')/100);if(u.shield>old)arcEvent(w,id,'shield',f.center,u,u.shield-old,f.source,u.id);}
 }else if(id==='B06'||id==='N05'||id==='N09'){
  const end=id==='N09'?(arcRank(w,'W04')?3:4):3;
  while(f.nextShot<end&&elapsed>=f.nextShot+1){
   f.nextShot++;arcEvent(w,id,'stroke',f.center,f.center,f.nextShot,f.source);
   if(id==='N05'||f.nextShot===end)for(const t of enemies)if(insideArc(f,t))arcStrike(w,id,f,t,av(w,id,id==='B06'?'blast':id==='N05'?'perBeam':'trueLine'),id==='N09');
  }
 }else if(id==='O03'&&f.nextShot<2&&elapsed>=(f.nextShot+1)*.6){
  const push=++f.nextShot===2;
  for(const t of enemies)if(insideArc(f,t)){
   const boss=t.enemyTier==='boss'||t.enemyTier==='lord',strength=t.enemyTier==='elite'?.5:1;
   if(!boss){const d=dist(t,f.center),side=projections(f,t).across||((t.id%2)*2-1);
    const dir=push?{x:f.axis.z*Math.sign(side),z:-f.axis.x*Math.sign(side)}:d?{x:(f.center.x-t.x)/d,z:(f.center.z-t.z)/d}:{x:0,z:0};
    displacement(w,t,offset(t,dir,(push?2.5:Math.min(d,2))*strength));
   }if(push){arcStrike(w,id,f,t,av(w,id,'burst'));if(boss)sWeak(w,t);}
  }
 }
}
export function tickArc(w:World){
 let s=w.expedition.archaeology;
 if(!s&&w.expedition.race==='protoss'&&w.tick%6===1&&w.combatAllies.filter(u=>u.unitType==='high_templar'&&u.rank>=5&&trueMember(w,u)&&!u.eliteId&&!u.heroId).length>=2)s=w.expedition.archaeology=newArc(w.runConfig?.seed??1);
 if(!s)return;
 const stage=stageKey(w);if(s.stage&&s.stage!==stage){s.fields=[];s.clocks={};s.log=[];s.members={};s.shots={};s.wedges={};s.blades=[];s.hot=[];s.shrines=[];s.eyes={};s.echoes=[];s.cuts=[];s.orbs=[];s.beams={};s.debuffs={};s.weakness={};}s.stage=stage;ensureAncientSupport(w,stage);
 tickArcBlades(w);
 if(w.tick%6===1)fuseAncients(w);
 const army=w.combatAllies.filter(u=>trueMember(w,u));if(!army.length&&!s.fields.length)return;
 tickAncientRecovery(w,army);tickAncientActors(w,army);
 const enemies:Entity[]=[];
 if(army.some(u=>u.arcSphere)||s.fields.length||publicFields.some(id=>arcRank(w,id)&&w.tick>=(s.clocks[id]??0)))for(const e of w.entities.values())if(eligible(w,e))enemies.push(e);
 if(Object.keys(s.ranks).some(k=>k.startsWith('ARC-O'))){
  let fighting=false;for(const u of army){w.hash.query(u,Math.max(5,u.attackRange+2,u.unitType==='disruptor'?10:0),b=>{
   const t=w.entities.get(b.id);if(t&&eligible(w,t)&&w.hasAttackLine(u,t)){fighting=true;return false;}
  });if(fighting)break;}
  if(fighting)s.active+=1/rate;
 }
 if(army.length)for(const id of publicFields){
  if(!arcRank(w,id)||id==='G06'&&army.some(u=>u.arcSphere&&u.arcSphere.kind!=='blue')||id==='G04'&&arcRank(w,'N04')||w.tick<(s.clocks[id]??0))continue;
  placePublic(w,id,army,enemies);
 }
 for(const u of army){
  const ball=u.arcSphere;if(!ball||ball.kind==='blue'||ball.ready>w.time)continue;
  const id=ball.kind==='red'?'B01':'N01',radius=av(w,id,id==='B01'?'radius':'outer')+av(w,'G06','extension');
  const allies=[u],{axis}=formation(w,allies,enemies);let p:Point=id==='B01'?offset(u,axis,2):u;
  if(id==='B01'){
   let best=-Infinity;
   for(const e of enemies)if(dist(u,e)<=6){let count=0;w.hash.query(e,radius,b=>{const t=w.entities.get(b.id);if(t&&eligible(w,t)&&dist(t,e)<=radius)count++;});
    const score=(s.fields.some(f=>(f.card==='B01'||f.card==='N01')&&insideArc(f,e))?0:10000)+count*100-dist(u,e);
    if(score>best){p=e;best=score;}}
  }
  const ring=inscribe(w,id,u,p,axis,radius,0,0,6,av(w,id,'shredPct'));ring.strength=sphereFactor(ball);
  if(arcRank(w,'P05')){const len=av(w,'P05','length');inscribe(w,'P05',u,offset(ring.center,axis,-radius-len/2),axis,0,len,1.25,6+av(w,'P05','after'),ring.power);}
  ball.ready=w.time+10;
 }
 if(w.tick%60===0){
  const rings=s.fields.filter(f=>(f.card==='B01'||f.card==='N01')&&active(w,f)&&f.lastPulse!==w.tick);
  for(const f of rings)f.lastPulse=w.tick;
  for(const e of enemies){let highest=0,source:ArcField|undefined;
   for(const f of rings)if(insideArc(f,e)){const inner=f.card==='N01'&&dist(f.center,e)<=2?av(w,'N01','innerFactor'):1,hit=av(w,'B01','truePerTick')*(f.strength??1)*inner;
    if(hit>highest){highest=hit;source=f;}}
   if(source)arcStrike(w,source.card,source,e,highest,true);
  }
 }
 for(const f of s.fields)if(w.tick<=f.expireTick)resolvePublic(w,f,army,enemies);
 s.fields=s.fields.filter(f=>w.tick<f.expireTick);
}
