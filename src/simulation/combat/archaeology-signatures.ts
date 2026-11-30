import type {World} from '../world';
import type {Entity,Point} from '../types';
import {eligible,dist} from './psionic-effects';
import {trueMember} from './unity-roster';
import {av,arcRank,arcMember,arcEvent,ancientMoving} from './archaeology-state';
import {configuredSeats,seatPower} from './archaeology-forms';
import {arcDirect} from './archaeology-weapons';
export interface ArcCut {source:Entity;target:number;born:number;next:number;left:number;damage:number;crit:number;axis?:Point;crown?:number}
export interface ArcOrb {source:Entity;from:Point;axis:Point;at:number;hits:number[];damage:number;id:number;crown?:number}
export function crowned(w:World,u:Entity){
 const live=w.entities.get(u.id);
 return !!(live&&live.bornAt===u.bornAt&&trueMember(w,live)&&live.arcForm===u.arcForm&&u.arcForm&&arcRank(w,'N07')&&!w.combatAllies.some(v=>v.id!==u.id&&v.arcForm===u.arcForm&&trueMember(w,v)&&(v.rank>u.rank||v.rank===u.rank&&(v.bornAt<u.bornAt||v.bornAt===u.bornAt&&v.id<u.id))));
}
function enemies(w:World,p:Point,r:number){const out:Entity[]=[];w.hash.query(p,r,b=>{const e=w.entities.get(b.id);if(e&&eligible(w,e)&&dist(e,p)<=r)out.push(e);});return out;}
export function ancientTarget(w:World,u:Entity){
 if(u.arcForm==='stone-guardian'||u.arcForm==='scout'){
  const stone=u.arcForm==='stone-guardian',extra=av(w,'W03','range');
  const weight=(t:Entity)=>stone?Number(!t.flying):Number(t.flying);
  const inReach=enemies(w,u,(stone?7:6)+extra+u.unitRadius+3).filter(t=>w.targetAllowed(u,t)&&w.hasAttackLine(u,t)&&
   w.edgeDistance(u,t)<=(stone?(t.flying?7:4):(t.flying?6:5.5))+extra);
  const best=inReach.sort((a,b)=>weight(b)-weight(a)||w.edgeDistance(u,a)-w.edgeDistance(u,b)||a.id-b.id)[0];if(best)return best;
 }
 const intercept=arcRank(w,'B04')&&trueMember(w,u)&&u.attackRange>=2.5&&w.time>=(w.expedition.archaeology!.members[u.id]?.shotReady??0);
 if(intercept){
  const candidates=enemies(w,u,u.attackRange+2).filter(t=>(t.flying||t.enemyTier)&&w.targetAllowed(u,t)&&w.canFireAt(u,t));
  const priority=(t:Entity)=>t.flying?3:t.enemyTier==='lord'||t.enemyTier==='boss'?2:1;
  const best=candidates.sort((a,b)=>priority(b)-priority(a)||dist(u,a)-dist(u,b)||a.id-b.id)[0];if(best)return best;
 }
 if(u.arcForm!=='wrathwalker')return undefined;
 const near=enemies(w,u,9).filter(t=>!t.flying&&w.hasAttackLine(u,t));
 const weight=(t:Entity)=>(t.enemyTier==='lord'||t.enemyTier==='boss'?4:t.attributes.includes('Armored')?3:t.enemyTier==='elite'?2:1);
 return near.sort((a,b)=>weight(b)-weight(a)||dist(u,a)-dist(u,b)||a.id-b.id)[0];
}
function axisTo(u:Point,t:Point){const d=dist(u,t)||1;return {x:(t.x-u.x)/d,z:(t.z-u.z)/d};}
function cutThrough(w:World,u:Entity,t:Entity,damage:number,axis:Point,crown:number){
 if(!crown)return;
 const reach=[2.4,3,3.6][crown-1];
 const back=enemies(w,t,reach).filter(e=>!e.flying&&e.id!==t.id&&(e.x-t.x)*axis.x+(e.z-t.z)*axis.z>0&&
  Math.abs((e.x-t.x)*axis.z-(e.z-t.z)*axis.x)<=.7).sort((a,b)=>dist(a,t)-dist(b,t)||a.id-b.id)[0];
 if(back){arcDirect(w,u,back,damage*.6,'N07');arcEvent(w,'B02','pierce',t,back,damage*.6,t.id,back.id);}
}
function openSeam(w:World,t:Entity){
 if(t.hp<=0)return;
 const debuffs=w.expedition.archaeology!.debuffs,old=debuffs[t.id],cut=av(w,'B02','cutPct');
 debuffs[t.id]={born:t.bornAt,until:w.time+2.5,flash:old?.born===t.bornAt?old.flash:undefined,cut:Math.max(old?.born===t.bornAt&&old.until>w.time?old.cut:0,cut)};
}
export function beginCut(w:World,u:Entity,t:Entity,crit:number){
 const s=w.expedition.archaeology!;
 const damage=u.weaponDamage+(t.attributes.includes('Armored')?10*w.growth(u).damage*seatPower(w,u)*(1+av(w,'O03','ancientOffPct')/100):0);
 const submitted=damage*(u.arcShot?.factor??1);
 const before=t.hp+(t.shield??0),axis=axisTo(u,t),crown=crowned(w,u)?arcRank(w,'N07'):0;
 w.attackHit(u,t,damage,[],1,0,true,crit);
 if(t.hp+(t.shield??0)<before){openSeam(w,t);cutThrough(w,u,t,submitted*crit,axis,crown);arcEvent(w,'B02','heat',u,t,1,u.id,t.id);}
 s.cuts.push({source:structuredClone(u),target:t.id,born:t.bornAt,next:w.time+.2,left:2,damage:submitted,crit,axis,crown});
}
export function energizerRate(w:World,u:Entity){const b=w.expedition.archaeology?.beams[u.id];return b&&b.until>w.time?1+b.haste/100:1;}
function energize(w:World,army:Entity[]){
 const s=w.expedition.archaeology!,sources=army.filter(v=>v.arcForm==='energizer').sort((a,b)=>b.rank-a.rank||a.bornAt-b.bornAt||a.id-b.id);
 const count=configuredSeats(w,'sentry')??5,sizes=[[5],[3,2],[2,2,1],[2,1,1,1],[1,1,1,1,1]][count-1],active=new Set<number>(),newRecipients=new Set<number>();
 // A fallen operator's emitters stay with that seat until a replacement arrives.
 const occupied=new Set<number>();
 for(const u of sources){const m=arcMember(s,u.id,u.bornAt);if(m.beamCap===count&&m.beamSeat!==undefined)occupied.add(m.beamSeat);}
 for(const u of sources){
  const m=arcMember(s,u.id,u.bornAt);
  if(m.beamCap!==count||m.beamSeat===undefined){
   const seat=sizes.findIndex((_,i)=>!occupied.has(i));if(seat<0)continue;
   m.beamCap=count;m.beamSeat=seat;occupied.add(seat);
  }
  if((m.sealed??0)>w.time||ancientMoving(w))continue;
  const i=m.beamSeat;
  const targets=army.filter(t=>t!==u&&(t.shotSequence??0)>0&&!active.has(t.id)&&w.time-(t.lastShotAt??-999)<=1&&dist(t,u)<=6).sort((a,b)=>(b.lastShotAt??0)-(a.lastShotAt??0)||dist(a,u)-dist(b,u)||a.id-b.id);
  for(const t of targets.slice(0,sizes[i]??0)){
   const old=s.beams[t.id];
   if(old?.source!==u.id||old.after){newRecipients.add(u.id);arcEvent(w,'G05','link',u,t,av(w,'G05','hastePct'),u.id,t.id);}
   s.beams[t.id]={source:u.id,start:old?.source===u.id&&!old.after?old.start??w.time:w.time,until:w.time+.26,haste:av(w,'G05','hastePct')};active.add(t.id);
  }
 }
 for(const [id,b] of Object.entries(s.beams))if(!active.has(+id)){
  const caster=w.entities.get(b.source);if(!b.after&&caster){arcEvent(w,'G05','unlink',caster,w.entities.get(+id)??caster,0,caster.id,+id);}
  if(caster&&caster.hp>0&&crowned(w,caster)&&!b.after&&!ancientMoving(w)&&(s.members[caster.id]?.sealed??0)<=w.time&&newRecipients.has(caster.id)){
   for(const [otherId,other] of Object.entries(s.beams))if(other!==b&&other.source===caster.id&&other.after)delete s.beams[+otherId];
   b.after=true;b.until=w.time+[1.2,1.5,1.8][arcRank(w,'N07')-1];}
  if(!b.after||!caster||caster.hp<=0||b.until<=w.time)delete s.beams[+id];
 }
}
function castAscendant(w:World,u:Entity){
 const s=w.expedition.archaeology!,ready=arcMember(s,u.id,u.bornAt);
 if(ancientMoving(w)||u.energy<25||(ready.sealed??0)>w.time)return;
 const nearby=enemies(w,u,8);if(!nearby.length)return;
 let best:Point|undefined,hit=1;
 if(u.energy>=35&&w.time>=(ready.orbReady??0))for(const e of nearby){
  const d=dist(u,e);if(!d)continue;const axis={x:(e.x-u.x)/d,z:(e.z-u.z)/d};
  const n=nearby.filter(t=>{const x=t.x-u.x,z=t.z-u.z,p=x*axis.x+z*axis.z;return p>=0&&p<=8&&Math.abs(x*axis.z-z*axis.x)<=.75;}).length;
  if(n>hit){best=axis;hit=n;}
 }
 if(best){
  u.energy-=35;ready.orbReady=w.time+7;const amount=95*w.growth(u).damage*seatPower(w,u)*(1+av(w,'B07','orbPct')/100)*(1+av(w,'O03','ancientOffPct')/100);
  s.orbs.push({source:structuredClone(u),from:{x:u.x,z:u.z},axis:best,at:w.time,hits:[],damage:amount,crown:crowned(w,u)?arcRank(w,'N07'):0,id:++s.serial});arcEvent(w,'B07','orb',u,{x:u.x+best.x*8,z:u.z+best.z*8},amount,u.id);return;
 }
 const t=nearby.find(e=>e.enemyTier&&nearby.every(other=>other===e||dist(other,e)>2));
 if(t&&w.time>=(ready.blastReady??0)){
  u.energy-=25;ready.blastReady=w.time+5;
  const damage=150*w.growth(u).damage*seatPower(w,u)*(1+av(w,'B07','blastPct')/100)*(1+av(w,'O03','ancientOffPct')/100);
  if(arcDirect(w,u,t,damage,'B07')){
   arcEvent(w,'B07','blast',u,t,damage,u.id,t.id);reflux(w,u,t);
   if(t.hp>0&&crowned(w,u))deferImpact(w,u,t,'B07',damage*[.2,.25,.3][arcRank(w,'N07')-1],.4);
  }
 }
}
function reflux(w:World,source:Entity,from:Entity){
 const live=w.entities.get(source.id);if(!live||live.hp<=0||live.bornAt!==source.bornAt)return;
 const before=live.energy;live.energy=Math.min(live.maxEnergy,before+5);
 arcEvent(w,'B07','reflux',from,live,live.energy-before,from.id,live.id);
}
export function deferImpact(w:World,u:Entity,t:Entity,card:'G01'|'B07',damage:number,delay:number){
 (w.expedition.archaeology!.echoes??=[]).push({source:structuredClone(u),target:t.id,born:t.bornAt,at:w.time+delay,damage,card});
}
export function tickAncientActors(w:World,army:Entity[]){
 const s=w.expedition.archaeology!;
 if(s.echoes?.length)s.echoes=s.echoes.filter(e=>{
  if(w.time+1e-8<e.at)return true;
  const target=w.entities.get(e.target);
  if(target&&target.bornAt===e.born&&eligible(w,target)&&arcDirect(w,e.source,target,e.damage,e.card))arcEvent(w,e.card,'collapse',target,target,e.damage,e.source.id,target.id);
  return false;
 });
 if(s.eyes&&w.tick%60===0)for(const [id,eye] of Object.entries(s.eyes))if(w.time-eye.at>1)delete s.eyes[+id];
 if(w.tick%15===1&&arcRank(w,'G05'))energize(w,army);
 if(w.tick%6===1)for(const u of army)if(u.arcForm==='ascendant')castAscendant(w,u);
 for(const c of s.cuts)while(c.left>0&&w.time+1e-8>=c.next){
  c.left--;c.next+=.2;const t=w.entities.get(c.target);if(!t||t.bornAt!==c.born||!eligible(w,t))continue;
  if(arcDirect(w,c.source,t,c.damage*c.crit,'B02')){
   openSeam(w,t);arcEvent(w,'B02','heat',c.source,t,3-c.left,c.source.id,t.id);
   cutThrough(w,c.source,t,c.damage*c.crit,c.axis??axisTo(c.source,t),c.crown??(crowned(w,c.source)?arcRank(w,'N07'):0));
  }
 }s.cuts=s.cuts.filter(c=>c.left>0);
 for(const o of s.orbs){
  const length=Math.min(8,(w.time-o.at)*3.2),p={x:o.from.x+o.axis.x*length,z:o.from.z+o.axis.z*length};
  for(const t of enemies(w,p,.78))if(!o.hits.includes(t.id)&&arcDirect(w,o.source,t,o.damage,'B07')){
   o.hits.push(t.id);arcEvent(w,'B07','orb-contact',p,t,o.damage,o.source.id,t.id);if(o.hits.length===2)reflux(w,o.source,t);
  }
  const crown=o.crown??(crowned(w,o.source)?arcRank(w,'N07'):0);
  if(length>=8)arcEvent(w,'B07','orb-end',p,p,0,o.source.id);
  if(length>=8&&crown){
   const reach=[2,2.5,3][crown-1];
   for(const side of [-1,1])arcEvent(w,'B07','orb-wing',p,{x:p.x+side*o.axis.z*reach,z:p.z-side*o.axis.x*reach},reach,o.source.id);
   for(const t of enemies(w,p,reach))if(Math.abs((t.x-p.x)*o.axis.x+(t.z-p.z)*o.axis.z)<=.4)arcDirect(w,o.source,t,o.damage*.4,'N07');
  }
 }s.orbs=s.orbs.filter(o=>w.time-o.at<2.5);
 if(w.tick%60===0)for(const [id,b] of Object.entries(s.debuffs))if(b.until<=w.time||w.entities.get(+id)?.bornAt!==b.born)delete s.debuffs[+id];
}
