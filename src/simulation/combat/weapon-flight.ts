import {advanceScarab} from './protoss-six';
import {observeArc} from './evolution-combat';
import type {FamilyId} from '../../data/races';
import {resolveZergSixFlight,snapshotInfestorDamage} from './zerg-six';
import {isZergSixFamily,ZERG_SIX_PROJECTILE_SPEED} from '../../data/zerg-six';
import {resolveSixMissile,type SixMissile} from './terran-six';
import {TERRAN_SIX_NATIVE,SOURCE_WEAPONS} from '../../data/expansion-units';
import {mechanicalRank,formalDoomsdayMember} from './doomsday-roster';
import {launchPendingMechanical,resolveMechanicalDerived} from './doomsday-weapons';
import {funRelation} from '../encounters/relations';
import {equipmentAreaRadius,equipmentAreaFactor,equipmentAreaBonuses,equipmentAreaHit,equipmentCluster} from '../starship/weapon-areas';
import {WRATHWALKER_SPLASH} from '../../data/protoss-archaeology';
import {bonus as plagueBonus,statLoss as plagueLoss} from './plague-ledger';
import {cloneCombatSource,equipmentPatternDamage} from '../starship/runtime';
import {protossEliteFlightImpact} from './protoss-elite-runtime';
import {isTerranEliteId} from '../../data/terran-elites';
import {isZergEliteId} from '../../data/zerg-elites';
import {zergEliteFlightImpact} from './zerg-elite-runtime';
import {eliteFlightImpact,revisedElite} from './terran-elite-runtime';
import type {World} from '../world';
import type {Body,Entity,Point} from '../types';
import {SOURCE_WEAPON_PATTERNS} from '../../data/expansion-units';
import {expeditionWeaponScale,expeditionWeaponUpgrade,talentModifiers,unitData} from './expedition-combat';

type Bonus={attribute:string;amount:number};
/** Immutable attack payload. Entity is a plain DTO, never a live reference or Three object. */
export interface WeaponFlight {
 protossBeam?:boolean;scarabHeading?:number;
 arc?:number;evolutionAmmo?:FamilyId;
 sixSkill?:SixMissile;
 zergVolley?:boolean;zergDotDamage?:number;zergDerived?:boolean;zergLanding?:{point:Point;at:number};
 doomsdayDerived?:{penetration:number;kind?:'repeat'|'split'|'turret'|'node'|'vikingAssist'|'barrage';round?:string;};
 /** A future native/derived segment has not left its host yet. */
 pendingLaunch?:boolean;targetFlying?:boolean;
 primary?:boolean;id:number;attackId:string;source:Entity;target:number;from:Point;point:Point;lastSeen:Point;
 start:number;expires:number;speed:number;lost:boolean;damage:number;bonuses:Bonus[];hits:number;
 shieldBonus:number;crit:number;enemyFactor:number;apm:boolean;hop:number;seen:number[];
 bounceDamage?:number[];bounceBonuses?:Bonus[][];bounceLimit?:number;bounceRadius?:number;
}
export function weaponFlightSpeed(u:Pick<Entity,'arcForm'|'unitType'|'heroId'|'nativeMode'|'activeWeapon'|'summonKind'> & Partial<Pick<Entity,'eliteId'|'team'>>):number {
 if(u.arcForm)return u.arcForm==='dragoon'?14:u.arcForm==='wrathwalker'?22:u.arcForm==='scout'&&u.activeWeapon==='ArcAir'?15:0;
 if(u.unitType==='reaver')return 8;if(u.unitType==='tempest')return 14;if(u.unitType==='supplicant')return 26.25;
 const zergSpeed=ZERG_SIX_PROJECTILE_SPEED[u.unitType as keyof typeof ZERG_SIX_PROJECTILE_SPEED];
 if(zergSpeed)return zergSpeed;
 if(u.unitType==='widow_mine'||u.unitType==='cyclone'||u.unitType==='liberator')return 35;
 if(u.summonKind)return 0;if(u.unitType==='yamato_battlecruiser'||u.unitType==='battlecruiser')return 56;
 if(u.heroId)return u.heroId==='yamato_battlecruiser'?56:['tosh','zagara','stukov','niadra','fenix','hots_leviathan'].includes(u.heroId)?26.25:0;
 if(u.team==='player'&&isTerranEliteId(u.eliteId)){if(u.unitType==='tank')return 32;if(['marine','reaper'].includes(u.unitType)||u.unitType==='thor'&&u.activeWeapon!=='JavelinMissileLaunchers'&&u.activeWeapon!=='ThorHighImpactPayload')return 52;if(u.unitType==='viking'&&u.nativeMode==='viking_assault')return 39.2;}
 if(u.unitType==='thor')return u.activeWeapon==='JavelinMissileLaunchers'?28:0;
 if(u.unitType==='viking')return u.nativeMode==='viking_assault'?0:39.2;
 if(u.unitType==='marauder')return 28;
 if(['hydralisk','evolution_xenomorph','queen','phoenix'].includes(u.unitType))return 56;
 if(u.unitType==='banshee')return 70;
 return ['roach','ravager','mutalisk','corruptor','adept','stalker','high_templar'].includes(u.unitType)?26.25:0;
}
export function launchWeaponFlight(w:World,u:Entity,target:Body,bonuses:Bonus[],shieldBonus:number,crit:number,hitsOverride?:number,primary=true){
 const speed=weaponFlightSpeed(u);if(!speed)return false;
 const p:WeaponFlight={targetFlying:target.flying,primary,id:w.nextId++,attackId:`${u.id}:${u.shotSequence}`,source:cloneCombatSource(w,u),target:target.id,
  from:{x:u.x,z:u.z},point:{x:u.x,z:u.z},lastSeen:{x:target.x,z:target.z},start:w.time,expires:w.time+(u.unitType==='reaver'?2:8),speed,lost:false,
  damage:u.weaponDamage,bonuses:bonuses.map(b=>({...b})),hits:hitsOverride??unitData(u).attacks,shieldBonus,crit,enemyFactor:w.enemyDamageFactor(u),apm:(talentModifiers(w,u).apmDuplicate??0)>0,hop:0,seen:[]};
 if(w.expedition.plague)p.source.plagueShot={loss:plagueLoss(w,u,'attack'),gain:plagueBonus(w,u,'attack')};
 if(u.unitType==='brood_lord'&&u.enemySix&&!u.zergSix?.temp){
  p.zergLanding=u.zergSix?.warning??{point:{x:target.x,z:target.z},at:w.time+.7};
  p.lastSeen={...p.zergLanding.point};
  if(u.zergSix)u.zergSix.warning=undefined;
 }
 if(u.unitType==='infestor'&&!u.zergSix?.temp)p.zergDotDamage=snapshotInfestorDamage(w,u);
 if((isZergSixFamily(u.unitType)&&!u.zergSix?.temp)||u.unitType==='evolution_xenomorph')p.zergDerived=w.starship.combat.derivedDepth>0;
 if(!u.heroId&&u.unitType==='thor')p.hits=SOURCE_WEAPON_PATTERNS.thorExplosive.shots;
 if(!u.heroId&&u.unitType==='mutalisk'){
  const pattern=SOURCE_WEAPON_PATTERNS.mutalisk,scale=expeditionWeaponScale(w,u);
  p.bounceDamage=pattern.damage.map((damage,i)=>equipmentPatternDamage(w,u,(damage+expeditionWeaponUpgrade(w,u,`GlaiveWurmU${i+1}`).damage)*scale,damage/pattern.damage[0]));
  p.bounceBonuses=pattern.damage.map((damage,i)=>bonuses.map(b=>({...b,amount:b.amount*damage/pattern.damage[0]*(i?1:1)})));
  p.damage=p.bounceDamage[0]*(target.attributes.includes('Light')?1:1);p.hits=1;
 }
 if(u.unitType==='banshee'&&formalDoomsdayMember(u)&&mechanicalRank(w,u,'M-B05')&&p.hits===2){p.hits=1;const ticks=Math.min(3,Math.max(0,Math.ceil((u.shotInterval||u.attackPeriod)*60-1e-8)-1)),second={...structuredClone(p),id:w.nextId++,source:cloneCombatSource(w,u),primary:false,apm:false,start:w.time+ticks/60,expires:w.time+ticks/60+8,pendingLaunch:true};w.weaponFlights.push(p,second);}else w.weaponFlights.push(p);return true;
}
export function launchMothershipBeams(w:World,u:Entity,target:Body,crit:number){
 for(let i=1;i<4;i++){
  const start=w.time+i*.12,source=cloneCombatSource(w,u);
  w.weaponFlights.push({id:w.nextId++,attackId:u.id+':'+u.shotSequence,source,target:target.id,from:{x:u.x,z:u.z},point:{x:u.x,z:u.z},lastSeen:{x:target.x,z:target.z},start,expires:start+.5,speed:1,lost:false,damage:u.weaponDamage*(u.psi?.charge||1),bonuses:[],hits:1,shieldBonus:0,crit,enemyFactor:w.enemyDamageFactor(u),apm:false,hop:0,seen:[],primary:false,protossBeam:true});
 }
}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
function wrathwalkerSplash(w:World,p:WeaponFlight,target:Body){
 const u=p.source,[inner,outer]=WRATHWALKER_SPLASH;
 const innerRadius=equipmentAreaRadius(w,u,inner.radius),outerRadius=equipmentAreaRadius(w,u,outer.radius);
 w.hash.queryPlane(p.point,outerRadius,false,b=>{
  if(b.id===target.id||b.owner===u.owner||!w.targetAllowed(u,b))return;
  if(w.terrain&&!w.terrain.lineOfFire(p.point,b,false,false))return;
  const share=distance(p.point,b)<=innerRadius?inner.fraction:outer.fraction;
  equipmentAreaHit(w,u,b,p.damage*share,[],1,0,false,p.crit,{enemyFactor:p.enemyFactor,apm:false});
 });
 equipmentCluster(w,u,p.point,outer.radius,p.damage,[],1,p.crit,'ground',p.enemyFactor);
 return outerRadius;
}
function resolve(w:World,p:WeaponFlight,target:Body){
 if(p.evolutionAmmo){w.hit(target,p.damage,p.bonuses,1,p.source.owner,.5,0,p.source.id,false,false,p.shieldBonus,false,false,false,{derived:true});w.visual('projectile-impact',{...p.source,unitType:p.evolutionAmmo,eliteId:undefined} as Entity,target,p.id);return;}
 if(resolveSixMissile(w,p,target)||resolveMechanicalDerived(w,p,target)||resolveZergSixFlight(w,p,target))return;
 const u=p.source;if(eliteFlightImpact(w,p,target)||zergEliteFlightImpact(w,p,target)||protossEliteFlightImpact(w,p,target))return;
 const derivedAlien=u.unitType==='evolution_xenomorph'&&p.zergDerived;
 if(derivedAlien)w.starship.combat.derivedDepth++;
 try{w.attackHit(u,target,p.damage,p.bonuses,p.hits,p.shieldBonus,(p.primary??true)&&p.hop===0,p.hop===0?p.crit:1,{enemyFactor:p.enemyFactor,apm:p.apm,direct:true});}
 finally{if(derivedAlien)w.starship.combat.derivedDepth--;}
 const splashRadius=u.arcForm==='wrathwalker'&&!target.flying?wrathwalkerSplash(w,p,target):undefined;
 w.visual('projectile-impact',u,target,p.id,undefined,{weaponHop:p.hop,supportRadius:splashRadius});
 if(u.unitType==='widow_mine'||u.unitType==='liberator'&&u.nativeMode!=='liberator_ag'){
  const mine=u.unitType==='widow_mine',radius=mine?TERRAN_SIX_NATIVE.mine.splashRadius:SOURCE_WEAPONS.LiberatorMissileLaunchers.splash[0].radius;
  w.hash.query(target,radius+3,b=>{if(b.id===target.id||b.hp<=0||b.owner===u.owner||!mine&&!b.flying||distance(target,b)>radius+b.unitRadius)return;
   const factor=mine?TERRAN_SIX_NATIVE.mine.splash/SOURCE_WEAPONS.WidowMineDummy.attackDamage:1;
   w.attackHit(u,b,p.damage*factor,p.bonuses.map(v=>({...v,amount:v.amount*factor})),p.hits,mine?TERRAN_SIX_NATIVE.mine.shieldBonus:0,false,1,{enemyFactor:p.enemyFactor,apm:false});
  });
 }
 if(!u.heroId&&!revisedElite(u)&&u.unitType==='thor'){
  const bands=SOURCE_WEAPON_PATTERNS.thorExplosive.bands;
  w.hash.query(target,equipmentAreaRadius(w,u,2),b=>{if(b.id===target.id||b.hp<=0||b.owner===u.owner||!b.flying&&(!('unitType' in b)||b.unitType!=='colossus'))return;
   const band=bands.find(band=>distance(b,target)<=equipmentAreaRadius(w,u,band.radius)+b.unitRadius);if(band)w.attackHit(u,b,p.damage*band.fraction*equipmentAreaFactor(w,u),equipmentAreaBonuses(w,u,p.bonuses.map(b=>({...b,amount:b.amount*band.fraction}))),p.hits,0,false,1,{enemyFactor:p.enemyFactor,apm:false});});equipmentCluster(w,u,target,Math.max(...bands.map(b=>b.radius)),p.damage,p.bonuses,p.hits,p.crit,'air',p.enemyFactor);
 }
 const splash=u.heroId==='fenix'?{r:1.1,n:3,f:.35}:u.heroId==='stukov'?{r:.8,n:2,f:.3}:null;
 if(splash){const nativeRadius=splash.r;splash.r=equipmentAreaRadius(w,u,splash.r);const candidates:Body[]=[];w.hash.query(target,splash.r+3,b=>{if(b.id!==target.id&&b.hp>0&&b.owner!==u.owner&&b.flying===target.flying&&distance(b,target)<=splash.r+b.unitRadius&&w.hasAttackLine(u,b))candidates.push(b);});
  for(const b of candidates.sort((a,b)=>distance(a,target)-distance(b,target)||a.id-b.id).slice(0,splash.n))w.attackHit(u,b,p.damage*splash.f*equipmentAreaFactor(w,u),equipmentAreaBonuses(w,u,p.bonuses.map(b=>({...b,amount:b.amount*splash.f}))),1,0,false,1,{enemyFactor:p.enemyFactor,apm:false});equipmentCluster(w,u,target,nativeRadius,p.damage*splash.f,p.bonuses.map(b=>({...b,amount:b.amount*splash.f})),1,p.crit,target.flying?'air':'ground',p.enemyFactor);
 }
}
/** One authoritative arrival per packet. Loss of visibility is irreversible for this flight. */
export function tickWeaponFlights(w:World,dt:number){
 const pending:WeaponFlight[]=[];
 for(const p of w.weaponFlights){
  if(w.time>=p.expires&&p.source.unitType!=='reaver')continue;if(w.time<p.start){pending.push(p);continue;}if(!launchPendingMechanical(w,p))continue;
  const target=w.body(p.target),live=!!target&&target.hp>0&&!target.heldBy&&(funRelation(w,p.source,target)??target.owner!==p.source.owner)&&!p.lost&&w.visibleTo(target,p.source.owner);
  if(p.source.unitType==='reaver'){
   if(!advanceScarab(w,p,live?target:undefined,dt))pending.push(p);
   continue;
  }
  if(p.protossBeam){
   const host=w.entities.get(p.source.id);
   if(live&&host&&host.hp>0){w.attackHit(p.source,target,p.damage,[],1,0,false,p.crit,{enemyFactor:p.enemyFactor,apm:false,direct:true});w.visual('support-flight',host,target);}
   continue;
  }
  if(!p.zergLanding){if(live)p.lastSeen={x:target.x,z:target.z};else p.lost=true;}
  const d=distance(p.point,p.lastSeen),travel=p.speed*dt;
  if(d>travel+1e-8){p.point={x:p.point.x+(p.lastSeen.x-p.point.x)*travel/d,z:p.point.z+(p.lastSeen.z-p.point.z)*travel/d};pending.push(p);continue;}
  p.point={...p.lastSeen};
  if(p.zergLanding){
   if(w.time+1e-8<p.zergLanding.at){pending.push(p);continue;}
   if(!w.terrain||w.terrain.lineOfFire(p.from,p.lastSeen,p.source.flying,false)){
    const primary=live&&target&&!target.flying&&distance(target,p.lastSeen)<=1.2?target:undefined;
    const previous=w.missions.packetSource;w.missions.packetSource=p.source;
    try{resolveZergSixFlight(w,p,primary);}finally{w.missions.packetSource=previous;}
   }
   continue;
  }
  if(!live||!target||w.terrain&&!w.terrain.lineOfFire(p.from,target,p.source.flying,target.flying)){
   if(!w.terrain||w.terrain.lineOfFire(p.from,p.lastSeen,p.source.flying,!!p.targetFlying)&&!p.evolutionAmmo)resolveZergSixFlight(w,p,undefined);
   continue;
  }
  const previous=w.missions.packetSource;w.missions.packetSource=p.source;try{const a=p.arc===undefined?undefined:w.expedition.evolution?.arcs?.find(a=>a.source===p.source.id&&a.seq===p.arc);if(a)observeArc(w,a,()=>resolve(w,p,target));else resolve(w,p,target);}finally{w.missions.packetSource=previous;}
  if(p.bounceDamage&&p.hop+1<(p.bounceLimit??SOURCE_WEAPON_PATTERNS.mutalisk.maxTargets)){
   p.seen.push(target.id);const candidates:Body[]=[];
   const radius=p.bounceRadius??SOURCE_WEAPON_PATTERNS.mutalisk.bounceRadius;w.hash.query(target,radius+3,b=>{if(b.hp>0&&!b.heldBy&&(funRelation(w,p.source,b)??b.owner!==p.source.owner)&&!p.seen.includes(b.id)&&w.visibleTo(b,p.source.owner)&&distance(b,target)<=radius+b.unitRadius&&(!w.terrain||w.terrain.lineOfFire(target,b,p.source.flying,b.flying)))candidates.push(b);});
   const next=candidates.sort((a,b)=>distance(a,target)-distance(b,target)||a.id-b.id)[0];
   if(next){p.hop++;p.target=next.id;p.from={...p.point};p.start=w.time;p.lastSeen={x:next.x,z:next.z};p.damage=p.bounceDamage[p.hop];p.bonuses=p.bounceBonuses![p.hop];pending.push(p);}
  }
 }
 w.weaponFlights=pending;
}
export function validateWeaponFlights(flights:WeaponFlight[]){
 for(const p of flights){
  if(p?.scarabHeading!==undefined&&(p.source?.unitType!=='reaver'||!Number.isFinite(p.scarabHeading)))throw Error('甲虫弹巡航朝向无效');
  if(p?.zergLanding&&(!p.source?.enemySix||p.source.unitType!=='brood_lord'||![p.zergLanding.at,p.zergLanding.point?.x,p.zergLanding.point?.z].every(Number.isFinite)))throw Error('敌方巢虫炮击落点无效');
  if(p?.zergVolley&&(p.source?.unitType!=='devourer'||p.primary!==false||p.hits!==1)||p?.zergDotDamage!==undefined&&(p.source?.unitType!=='infestor'||!Number.isFinite(p.zergDotDamage)||p.zergDotDamage<0)||p?.zergDerived!==undefined&&(typeof p.zergDerived!=='boolean'||(!isZergSixFamily(p.source?.unitType??'')&&p.source?.unitType!=='evolution_xenomorph')))throw Error('虫群武器弹体无效');
  if(p?.sixSkill&&({weak:'ghost',yamato:'battlecruiser',shredder:'raven'}[p.sixSkill]!==p.source?.unitType||p.primary!==false||p.hits!==1||p.doomsdayDerived))throw Error('单位技能弹体无效');
  const extended=p?.bounceLimit!==undefined||p?.bounceRadius!==undefined;
  if(extended){const id=p.source?.eliteId,allowed=p.source?.team==='player'&&!p.source.heroId&&isZergEliteId(id)&&p.source.unitType==='mutalisk';const fractions=id==='mutalisk.1'?[1,.8,.65,.5,.4,.3]:id==='mutalisk.2'?[1,.35,.15]:[1,1/3,1/9];
   if(!allowed||p.bounceLimit!==fractions.length||p.bounceRadius!==(id==='mutalisk.1'?5:3)||!p.bounceDamage||p.bounceDamage.length!==fractions.length||!p.bounceBonuses||p.bounceBonuses.length!==fractions.length||p.bounceDamage.some((n,i)=>!Number.isFinite(n)||Math.abs(n-p.source.weaponDamage*fractions[i])>1e-6)||p.hop<0||p.hop>=fractions.length||p.seen.length!==p.hop||new Set(p.seen).size!==p.seen.length||p.seen.some(id=>!Number.isSafeInteger(id)||id<1)||Math.abs(p.damage-p.bounceDamage[p.hop])>1e-6)throw Error('刃虫弹射收据无效');
  }
  if(p?.bounceDamage&&(!Array.isArray(p.bounceDamage)||p.bounceDamage.some(n=>!Number.isFinite(n)||n<0)||!p.bounceBonuses||p.bounceBonuses.some(bs=>!Array.isArray(bs)||bs.some(b=>typeof b.attribute!=='string'||!Number.isFinite(b.amount)))))throw Error('弹射载荷无效');
 }
 const ids=new Set<number>();for(const p of flights){if(!p||p.pendingLaunch!==undefined&&typeof p.pendingLaunch!=='boolean'||p.targetFlying!==undefined&&typeof p.targetFlying!=='boolean'||p.primary!==undefined&&typeof p.primary!=='boolean'||!Number.isSafeInteger(p.id)||ids.has(p.id)||!p.source||!Number.isSafeInteger(p.source.id)||!Number.isSafeInteger(p.target)||typeof p.attackId!=='string'||!['terran','zerg'].includes(p.source.owner)||![p.start,p.expires,p.speed,p.damage,p.crit,p.enemyFactor,p.point?.x,p.point?.z,p.from?.x,p.from?.z,p.lastSeen?.x,p.lastSeen?.z].every(Number.isFinite)||p.speed<=0||p.damage<0||p.expires<p.start||!Number.isInteger(p.hits)||p.hits<1||typeof p.lost!=='boolean'||typeof p.apm!=='boolean'||!Array.isArray(p.seen)||!Array.isArray(p.bonuses)||p.bonuses.some(b=>typeof b.attribute!=='string'||!Number.isFinite(b.amount))||!Number.isInteger(p.hop)||p.hop<0||p.hop>=(p.bounceLimit??3))throw Error('在途武器数据无效');ids.add(p.id);}
}
