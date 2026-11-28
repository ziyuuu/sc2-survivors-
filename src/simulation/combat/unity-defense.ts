import type {Entity} from '../types';
import type {World} from '../world';
import {unityRank as rank,unityValue as value,unityRoll} from './unity-state';
import {amp,aura,crowd,family,friends,receipt,ref,restoreShield,roster,trueMember} from './unity-roster';
import {protossAfterDamage} from './protoss-hero-passives';
import {equipmentShieldBroken} from '../starship/hero-advancements';
import {unitData} from './expedition-combat';
import {unityNativeRound,projectWeapon} from './unity-weapons';

export function personalLayers(w:World,u:Entity){
 const defenses=w.starship.barriers.get(u.id)??[],reserve=w.expedition.support.unique.reserves[u.id];
 let sum=(u.shield??0)+(u.psi?.extraShield??0)+(u.barrier??0)+(u.talentShield??0);
 for(const layer of w.expedition.unity?.layers??[])if(layer.target===u.id&&layer.born===u.bornAt&&layer.until>w.time)sum+=layer.amount;
 for(const layer of [...defenses,...w.teamAuras.barriers.filter(b=>b.target===u.id),...w.eliteSupport.barriers.filter(b=>b.target===u.id)])if(layer.until>w.time)sum+=layer.amount;
 if(reserve&&reserve.until>w.time)sum+=reserve.amount;
 if(u.eliteCombat&&u.eliteCombat.barrierUntil>w.time)sum+=u.eliteCombat.barrier;
 if(u.protossEliteCombat&&u.protossEliteCombat.barrierUntil>w.time)sum+=u.protossEliteCombat.barrier;
 return sum;
}
export function unityCanSplit(w:World,u:Entity){
 return !!w.expedition.unity&&trueMember(w,u)&&(['W01','G01','B01','P02','N01','P04'] as const).some(k=>rank(w,k));
}
export function extraLayer(w:World,id:'G07'|'P06'|'O02',source:Entity,u:Entity,amount:number,seconds:number){
 const s=w.expedition.unity!;if(amount<=0)return;
 const layer=s.layers.find(l=>l.card===id&&l.target===u.id&&l.born===u.bornAt&&l.until>w.time);
 if(layer){layer.amount=Math.max(amount,layer.amount);layer.until=w.time+seconds;}
 else s.layers.push({card:id,target:u.id,born:u.bornAt,amount,until:w.time+seconds});
 receipt(w,id,source,u,amount);
}
export function absorbUnityLayers(w:World,u:Entity,amount:number){
 const s=w.expedition.unity;if(!s?.layers.length)return amount;
 const active=s.layers.filter(p=>p.target===u.id&&p.born===u.bornAt&&p.until>w.time&&p.amount>0).sort((a,b)=>a.until-b.until);
 for(const layer of active){const n=Math.min(amount,layer.amount);layer.amount-=n;amount-=n;if(!amount)break;}return amount;
}
export function unityDistribute(w:World,u:Entity,source:Entity|undefined,budget:number,blue:boolean,payShields:(v:Entity,n:number)=>number){
 const s=w.expedition.unity!;
 const g=crowd(w,u,'G01'),a=aura(w,'reduction');if(g)receipt(w,'G01',u,u,budget*g);budget*=(1-g)*(1-a);
 if(blue)budget*=1-value(w,'B01','reducePct')/100;
 function pay(v:Entity,n:number,card:'B01'|'W01'|'P04'){
  if(n<=0)return 0;
  const before=v.shield??0,life=payShields(v,n),hp=Math.min(v.hp,life);
  if(hp>0)w.hit(v,hp,[],1,'zerg',0,1,source?.id,false,true);
  const paid=n-life+hp;
  if(paid){v.lastDamagedAt=w.time;receipt(w,card,u,v,paid);}
  if(before>(v.shield??0)){w.visual(v.shield?'shield-hit':'shield-break',v);protossAfterDamage(w,v,before);if(!v.shield)equipmentShieldBroken(w,v,before,true);}
  if(paid&&source&&source.hp>0&&rank(w,'N06')&&trueMember(w,v)&&w.targetAllowed(v,source)&&w.time>=(s.clocks['refract/'+family(u)]??0)){
   const weapon=unityNativeRound(w,v,source)*value(w,'N06','roundPct')*.01*amp(w);
   if(weapon){s.clocks['refract/'+family(u)]=w.time+4;const angle=Math.atan2(source.x-u.x,source.z-u.z),projector={...v,x:u.x+Math.cos(angle)*.6,z:u.z-Math.sin(angle)*.6};projectWeapon(w,'N06',projector,source,weapon,v.unitType==='mothership'?4:unitData(v).attacks);}
  }
  return Math.max(0,n-paid);
 }
 let hero:Entity|undefined;
 if(!u.heroId&&rank(w,'P04')){let most=0;for(const v of roster(w).members)if(v.heroId&&v.hp>0&&(v.lastStandUntil??0)<=w.time&&!(v.psi?.quantum)){const health=v.hp+personalLayers(w,v);if(health>most){hero=v;most=health;}}
  if(hero){const part=budget*value(w,'P04','heroSharePct')/100;budget=budget-part+pay(hero,part*(1-value(w,'P04','heroDiscountPct')/100),'P04');}}
 if(!u.heroId&&rank(w,'N01')&&s.spirits.some(p=>p.family===family(u))){const erase=budget*value(w,'N01','erasePct')*.01*amp(w);budget-=erase;receipt(w,'N01',u,u,erase);}
 const card=blue?'B01':'W01',pct=value(w,card,'sharePct')*.01*(blue?1:amp(w));
 if(pct&&budget>0){
  const peers=friends(w,u,blue).filter(v=>v!==hero&&!((v.lastStandUntil??0)>w.time)).map(v=>({v,weight:1}));
  for(const echo of s.echoes)if(blue||rank(w,'N04')||echo.family===family(u)){const v=w.entities.get(echo.id);if(v&&v.hp>0&&v.bornAt===echo.generation)peers.push({v,weight:2});}
  const weight=peers.reduce((total,p)=>total+p.weight,0);
  if(weight){const part=budget*pct;budget-=part;for(const p of peers)budget+=pay(p.v,part*p.weight/weight,card);}
 }
 return payShields(u,budget);
}
export function unityStruck(w:World,u:Entity,source:Entity|undefined,nativeBefore:number,lifeLoss:number,direct:boolean,area?:string){
 const s=w.expedition.unity;if(!s||!direct||!trueMember(w,u)||lifeLoss<=0&&nativeBefore<=(u.shield??0))return;
 if(area&&rank(w,'B07')){
  const group=rank(w,'N04')?'army':family(u);let a=s.areas.find(p=>p.root===area&&p.family===group);
  if(!a){a={root:area,family:group,targets:[],until:w.time+3,armed:false};s.areas.push(a);}
  if(!a.targets.includes(u.id))a.targets.push(u.id);
 }
 if(source&&rank(w,'W06'))s.clocks['help/'+ref(u)+'/'+ref(source)]=w.time+3;
 if(!u.shield&&nativeBefore>0&&rank(w,'G07')&&w.time>=(s.clocks['cover/'+ref(u)]??0)){
  const near=friends(w,u).filter(v=>Math.hypot(v.x-u.x,v.z-u.z)<=6).sort((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)-Math.hypot(b.x-u.x,b.z-u.z)||a.id-b.id)[0];
  if(near){s.clocks['cover/'+ref(u)]=w.time+9;extraLayer(w,'G07',near,u,(u.maxShield??0)*value(w,'G07','shieldPct')*.01*amp(w),3);}
 }
 const action=area??(source?'weapon/'+ref(source)+'/'+source.shotSequence:'packet/'+w.tick);
 const rolled='dodge-reset/'+ref(u)+'/'+action;
 if(rank(w,'P01')&&!s.seen[rolled]&&(u.shield??0)<(u.maxShield??0)&&w.time>=(s.clocks['reset/'+ref(u)]??0)){
  s.seen[rolled]=w.time+12;const chance=value(w,'P01','basePct')+friends(w,u,true).length*value(w,'P01','perOtherPct');
  if(unityRoll(s,chance)){s.clocks['reset/'+ref(u)]=w.time+12;restoreShield(w,'P01',u,u,u.maxShield!);}
 }
}
