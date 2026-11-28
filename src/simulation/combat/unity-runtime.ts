import type {World} from '../world';
import type {Entity} from '../types';
import {unityRank as rank,unityValue as value} from './unity-state';
import {amp,aura,family,friends,receipt,ref,roster,sampled,trueMember,unitySpacing} from './unity-roster';
import {dist,eligible} from './psionic-effects';
import {stageKey} from './psionic-state';
import {tickProjections} from './unity-projections';
import {sweepUnity} from './unity-beam';
import {isExperience} from '../zerg-encounters';

export function unityDeath(w:World,e:Entity,sourceId?:number){
 const s=w.expedition.unity;if(!s)return;
 if(e.team==='player'&&!e.temporary&&!e.summonKind&&!e.mission&&!e.heldBy&&!e.fun&&e.race==='protoss'){
  if(rank(w,'B05')){s.clocks.grief=w.time+5;receipt(w,'B05',e,e,value(w,'B05','attackPct'));}
  s.legacy=s.legacy.filter(p=>p.heir!==e.id||p.heirBorn!==e.bornAt);
  if(rank(w,'N09')){
   const heir=friends(w,e)[0],key=family(e),v=value(w,'N09','inheritPct')*.01*amp(w);
   if(heir){const data={family:key,slot:e.slot,heir:heir.id,heirBorn:heir.bornAt,source:e.id,born:e.bornAt,damage:Math.max(0,e.weaponDamage-(e.unityStats?.damage??0))*v,shield:Math.max(0,(e.maxShield??0)-(e.unityStats?.shield??0))*v};
    const old=s.legacy.find(p=>p.family===key);
    if(!old||data.damage>old.damage||data.damage===old.damage&&(data.shield>old.shield||data.shield===old.shield&&data.source<old.source)){if(old)Object.assign(old,data);else s.legacy.push(data);receipt(w,'N09',e,heir,data.damage+data.shield);}
   }
  }
  if(!roster(w).families.get(family(e))?.some(u=>u.hp>0))s.spirits=s.spirits.filter(p=>p.family!==family(e));
 }
 if(e.team==='enemy'&&!isExperience(e)&&rank(w,'G08')){
  const killer=sourceId&&w.entities.get(sourceId);if(!killer||!trueMember(w,killer))return;
  const candidates=[...w.entities.values()].filter(t=>eligible(w,t)&&t.flying===e.flying&&dist(t,e)<=6).sort((a,b)=>dist(a,e)-dist(b,e)||a.id-b.id);
  for(const t of candidates){const v=friends(w,killer).find(u=>w.canFireAt(u,t));if(v){v.attackTarget=t.id;s.clocks['relay/'+ref(v)+'/'+ref(t)]=w.time+3;break;}}
 }
}
export function unityTick(w:World){
 const s=w.expedition.unity;if(!s)return;
 const stage=stageKey(w);if(s.stage&&stage!==s.stage){
  const echoes=s.echoes;s.echoes=[];for(const p of echoes){const u=w.entities.get(p.id);if(u?.temporaryKind==='unity-echo'&&u.bornAt===p.generation&&u.hp>0)w.expireUnit(u);}
  s.spells=[];s.phrases=[];s.areas=[];s.spirits=[];s.rings=[];s.layers=[];s.legacy=[];s.log=[];s.clocks={};s.seen={};delete s.beam;delete s.navigation;
 }s.stage=stage;
 for(const a of s.areas)if(!a.armed&&a.targets.length>=2){
  const key='areaCD/'+a.family;if(w.time>=(s.clocks[key]??0)){s.clocks[key]=w.time+8;
   for(const id of a.targets){const v=w.entities.get(id);if(v&&v.hp>0){s.clocks['areaGuard/'+ref(v)]=s.clocks['areaMove/'+ref(v)]=w.time+2;receipt(w,'B07',v,v,value(w,'B07','nextAreaReducePct'));}}}a.armed=true;
 }
 if(s.areas.length)s.areas=s.areas.filter(a=>a.until>w.time);
 const r=roster(w);
 if(s.legacy.length)s.legacy=s.legacy.filter(p=>!r.families.get(p.family)?.some(u=>u.hp>0&&u.slot===p.slot&&u.id!==p.source));
 updateCaps(w);
 if(rank(w,'W05'))for(const u of r.members)u.unitySpacing=unitySpacing(w,u);
 if(w.tick%15===1){
  for(const u of r.members){
   const cut=1-unitySpacing(w,u);if(cut>0)sampled(w,'W05',u,u,u.unitRadius*cut,1.1);
   if(rank(w,'P02')&&!u.heroId){const strength=Math.max(aura(w,'attack'),aura(w,'haste'),aura(w,'reduction'),aura(w,'maxNativeShield'));sampled(w,'P02',u,u,strength,1.8);}
  }
 }
 if(r.members.length&&s.orangeAt!==undefined){let combat=false;for(const u of r.members){if(u.hp<=0)continue;
  w.hash.query(u,Math.max(5,u.attackRange+2,u.unitType==='disruptor'?10:0),b=>{const t=w.entities.get(b.id);if(t&&eligible(w,t)&&w.hasAttackLine(u,t)){combat=true;return false;}});if(combat)break;}
  if(combat)s.active+=1/60;
 }
 if(rank(w,'G03')||rank(w,'N01')||rank(w,'O01'))tickProjections(w);
 if(rank(w,'O03'))sweepUnity(w);
 for(const ring of s.rings){
  let t=w.entities.get(ring.target);
  if(!t||t.bornAt!==ring.generation||t.hp<=0){
   if(t&&rank(w,'B08')&&ring.chain.length<=value(w,'B08','maxTransfers')&&ring.until>=w.time){
    const next=[...w.entities.values()].filter(v=>eligible(w,v)&&dist(v,t!)<=6&&!ring.chain.includes(v.id)&&!s.rings.some(other=>other!==ring&&other.target===v.id&&other.rank>=ring.rank)).sort((a,b)=>dist(a,t!)-dist(b,t!)||a.id-b.id)[0];
    if(next){receipt(w,'B08',t,next,ring.until-w.time);t=next;ring.target=t.id;ring.generation=t.bornAt;ring.chain.push(t.id);}else ring.until=-1;
   }else ring.until=-1;
  }
  if(!t||w.time+1e-8<ring.at||ring.at>ring.until+1e-8)continue;
  ring.at+=1;
  const host=t;w.hash.query(host,ring.radius+2,b=>{const v=w.entities.get(b.id);if(!v||!eligible(w,v)||dist(v,host)>ring.radius+v.unitRadius)return;
   const before=v.hp+(v.shield??0);w.hit(v,ring.amount,[],1,'terran',0,0,ring.source,false,false,0,false,false,false,{derived:true,dot:true});receipt(w,'B03',host,v,before-v.hp-(v.shield??0));});
 }
 if(s.rings.length)s.rings=s.rings.filter(p=>p.until+1e-8>=w.time);
 if(w.tick%60===0){
  s.layers=s.layers.filter(p=>p.amount>0&&p.until>w.time);
  for(const [key,expiry] of Object.entries(s.seen))if(expiry<=w.time)delete s.seen[key];
  const living=new Set(r.members.filter(u=>u.hp>0).map(ref));
  for(const [key,expiry] of Object.entries(s.clocks)){
   const sticky=key.startsWith('catch/')||key.startsWith('opening/');
   if(sticky?!living.has(key.slice(key.indexOf('/')+1)):expiry+6<w.time)delete s.clocks[key];
  }
 }
}

// Pool bonuses are attached and detached around native recalculation. Raising the
// shield ceiling never mints current shield, even when a roster changes mid-step.
export function detachUnityStats(u:Entity){
 const old=u.unityStats;if(!old)return;
 u.maxShield=Math.max(0,(u.maxShield??0)-old.shield);u.maxHp-=old.health;u.weaponDamage-=old.damage;delete u.unityStats;
}
export function attachUnityStats(w:World,u:Entity,hp:number,shield:number,fill:boolean){
 const s=w.expedition.unity;if(!s||!trueMember(w,u))return;
 const inherited=s.legacy.filter(p=>p.heir===u.id&&p.heirBorn===u.bornAt);
 const hero=u.heroId?value(w,'P04','statPct')*.01:0;
 const extra={health:u.maxHp*hero,shield:(u.maxShield??0)*(hero+aura(w,'maxNativeShield'))+inherited.reduce((n,p)=>n+p.shield,0),damage:inherited.reduce((n,p)=>n+p.damage,0)};
 if(extra.health||extra.shield||extra.damage){u.unityStats=extra;u.maxHp+=extra.health;u.weaponDamage+=extra.damage;u.maxShield=(u.maxShield??0)+extra.shield;
  u.hp=fill?u.maxHp:Math.min(u.maxHp,hp);u.shield=fill?u.maxShield:Math.min(u.maxShield,shield);}
}
const signatures=new WeakMap<World,{state:object;key:string}>();
function updateCaps(w:World){
 const s=w.expedition.unity!;if(!rank(w,'P02')&&!rank(w,'P04')&&!rank(w,'N09'))return;
 const army=roster(w).members.filter(u=>u.hp>0);
 const key=army.map(u=>ref(u)+family(u)).join(',')+'/'+['P02','P04','N04'].map(k=>s.ranks[('UNI-'+k) as keyof typeof s.ranks]??0).join(',')+'/'+s.legacy.map(p=>p.source+':'+p.heir).join(',');
 const old=signatures.get(w);if(old?.key===key&&old.state===s)return;signatures.set(w,{state:s,key});
 for(const u of army){const hp=u.hp,shield=u.shield??0;detachUnityStats(u);attachUnityStats(w,u,hp,shield,false);u.hp=Math.min(hp,u.maxHp);u.shield=Math.min(shield,u.maxShield??0);}
}
