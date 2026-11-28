import type {World} from '../world';
import type {Entity} from '../types';
import {ELITES} from '../../data/elites';
import {HEROES,type HeroId} from '../../data/heroes';
import {psionicState} from './psionic-state';
import {nearby,schedule} from './psionic-effects';
import {novaAim} from './protoss-six';
import {PURIFICATION_NOVA as NOVA,REAVER_MAGAZINE} from '../../data/protoss-six';
import {projectWeapon} from './unity-weapons';
import {layerOutput} from './unity-beam';
import {unitData} from './expedition-combat';
import {castEquipmentHero} from './expedition-heroes';
import {unityRank as rank,unityValue as value,unityRoll,type UnityEcho} from './unity-state';
import {launchProtossChildAttack} from './hero-attack-upgrades';
import {SOURCE_INTERCEPTOR} from '../../data/expansion-units';
import {unityDerived} from './unity-weapons';
import {amp,family,receipt,ref,restoreShield,mostWoundedShield,roster} from './unity-roster';
import {eligible,dist} from './psionic-effects';
import {movementIntent} from './tactics/intent';

export function echoHitRoll(w:World,u:Entity){
 const s=w.expedition.unity!,hero=!!u.heroId,card=hero?'O01':'G03';
 if(!rank(w,card))return;
 const key='echo/'+family(u),same=s.echoes.filter(e=>hero?e.kind==='hero':e.family===family(u)&&e.kind!=='hero');
 if(hero?same.length>0:same.length>=(rank(w,'N05')?3:1)||w.time<(s.clocks[key]??0))return;
 const point=w.freePosition(u.unitType,u,.4,3);if(!point)return;
 if(!hero)s.clocks[key]=w.time+2;
 if(!unityRoll(s,value(w,card,hero?'chancePct':(['firstPct','secondPct','thirdPct'][same.length]))))return;
 const templates=!hero&&rank(w,'N05')&&same.some(e=>e.kind==='blood')?Object.values(ELITES).filter(t=>t.family===u.unitType):[];
 const elite=templates.length&&unityRoll(s,value(w,'N05','eliteAfterSlotPct'))?templates[(s.serial+u.id)%templates.length]:undefined;
 const body=w.addUnit(u.unitType,'terran',point.x,point.z,u.rank);
 body.temporary=true;body.temporaryKind='unity-echo';body.slot=10000+body.id;
 if(elite){body.eliteId=elite.id;body.modelKey=elite.model;}if(hero)body.modelKey=u.modelKey;
 const hpFactor=value(w,card,'hpPct')*.01*(hero?1:1+value(w,'B02','maxHpBonusPct')*.01);
 const echo:UnityEcho={id:body.id,generation:body.bornAt,source:u.id,sourceBorn:u.bornAt,family:family(u),kind:hero?'hero':elite?'elite':'blood',until:w.time+value(w,card,'lifetimeS'),hpFactor};
 if(u.unitType==='carrier'||u.heroId==='purifier_flagship'){
  const children=[...w.entities.values()].filter(v=>v.summonKind==='interceptor'&&v.summonOwnerId===u.id&&v.hp>0);
  if(children.length){const count=u.heroId==='purifier_flagship'?1:SOURCE_INTERCEPTOR.weapon.attacks;
   echo.hangar={round:children.reduce((n,v)=>n+v.weaponDamage*count,0),count:children.length,period:children[0].attackPeriod,range:u.attackRange,ready:w.time};}
 }
 if(hero)echo.heroTemplate={hp:u.maxHp,attack:u.weaponDamage,range:u.attackRange,period:u.attackPeriod,flying:u.flying,speed:u.moveSpeed};
 s.echoes.push(echo);w.refreshStats(body,true);
 if(hero){body.maxHp=u.maxHp*hpFactor;body.weaponDamage=u.weaponDamage*value(w,'O01','powerPct')*.01;body.attackPeriod=u.attackPeriod;body.attackRange=u.attackRange;body.flying=u.flying;}
 body.hp=body.maxHp;body.shield=body.maxShield=0;body.temporaryUntil=echo.until;
 receipt(w,card,u,body,body.hp);if(!hero&&rank(w,'N05'))receipt(w,'N05',u,body,body.weaponDamage);
 if(!hero&&rank(w,'B02'))receipt(w,'B02',u,body,body.maxHp*value(w,'B02','maxHpBonusPct')/(100+value(w,'B02','maxHpBonusPct')));
}
export function refreshEcho(w:World,u:Entity,fill:boolean,fraction:number){
 if(u.temporaryKind!=='unity-echo')return;
 const e=w.expedition.unity?.echoes.find(p=>p.id===u.id);if(!e)return;
 e.hpFactor=value(w,e.kind==='hero'?'O01':'G03','hpPct')*.01*(e.kind==='hero'?1:1+value(w,'B02','maxHpBonusPct')*.01);
 if(e.heroTemplate){const template=e.heroTemplate;u.maxHp=template.hp;u.weaponDamage=template.attack;u.attackRange=template.range;u.attackPeriod=template.period;u.flying=template.flying;u.moveSpeed=template.speed;}
 u.maxHp*=e.hpFactor;u.hp=u.maxHp*(fill?1:fraction);u.maxShield=u.shield=u.shieldRegen=0;
 u.weaponDamage*=e.kind==='hero'?value(w,'O01','powerPct')*.01:value(w,'G03','attackPct')*.01*(1+value(w,'N05','attackBonusPct')*.01)*amp(w);
}
export function endEcho(w:World,u:Entity){
 const s=w.expedition.unity;if(!s)return;
 const i=s.echoes.findIndex(e=>e.id===u.id&&e.generation===u.bornAt);if(i<0)return;
 const [e]=s.echoes.splice(i,1);if(e.kind==='hero'||!rank(w,'G09'))return;
 const key='return/'+e.family;if(w.time<(s.clocks[key]??0))return;
 const r=roster(w),ally=mostWoundedShield((rank(w,'N04')?r.members:r.families.get(e.family)??[]).filter(b=>b.hp>0),false);
 if(ally){s.clocks[key]=w.time+3;restoreShield(w,'G09',u,ally,(ally.maxShield??0)*value(w,'G09','shieldPct')*.01*amp(w));}
}
export function tickProjections(w:World){
 const s=w.expedition.unity!,r=roster(w);
 for(const e of [...s.echoes]){
  const u=w.entities.get(e.id);if(!u||u.bornAt!==e.generation){s.echoes.splice(s.echoes.indexOf(e),1);continue;}
  if(u.hp<=0){endEcho(w,u);continue;}if(w.time>=e.until){w.expireUnit(u);continue;}
  if(e.hangar&&w.time>=e.hangar.ready&&!movementIntent(w,u)){
   const gun=e.hangar,target=nearby(w,u,gun.range+u.unitRadius+1).find(t=>w.hasAttackLine(u,t));
   if(target){gun.ready=w.time+gun.period;const hero=e.kind==='hero',factor=hero?value(w,'O01','powerPct')*.01:value(w,'G03','attackPct')*.01*(1+value(w,'N05','attackBonusPct')*.01)*amp(w);
    w.visual('attack',u,target);u.lastShotAt=w.time;u.shotSequence=(u.shotSequence??0)+1;
    for(let i=0;i<gun.count&&target.hp>0;i++){const angle=i*2.4,emitter:Entity={...u,x:u.x+.44*Math.sin(angle),z:u.z+.44*Math.cos(angle),weaponDamage:gun.round*factor/gun.count,unityShot:{factor:1,assist:hero?'O01':'G03',target:target.id}};
     if(hero)launchProtossChildAttack(w,emitter,u,target);
     else{w.effect('shot',emitter,target,.07,.14);unityDerived(w,'G03',emitter,target,emitter.weaponDamage);}
    }
   }else gun.ready=w.time+.12;
  }
  if(e.kind==='hero'&&!e.copied){const hero=e.family.slice(5) as HeroId,rec=w.heroes.get(hero);
   if(rec&&HEROES[hero]&&castEquipmentHero(w,u,{...rec,skillReady:0}))e.copied=true;
  }
  if(e.kind!=='hero'&&rank(w,'N08')){
   if(!movementIntent(w,u)){e.guarded=false;delete e.holdUntil;}
   else if(!e.guarded&&(u.attackTarget!==null||u.lastShotAt>=e.until-value(w,'G03','lifetimeS'))){e.guarded=true;e.holdUntil=w.time+value(w,'N08','holdS')*amp(w);receipt(w,'N08',u,u,e.holdUntil-w.time);}
  }
 }
 if(!rank(w,'N01'))return;
 s.spirits=s.spirits.filter(p=>r.families.get(p.family)?.some(v=>v.hp>0));
 for(const [key,list] of r.families){
  if(key.startsWith('hero/'))continue;
  const representative=list.filter(v=>v.hp>0).reduce<Entity|undefined>((best,v)=>!best||v.rank>best.rank||v.rank===best.rank&&(v.bornAt<best.bornAt||v.bornAt===best.bornAt&&v.id<best.id)?v:best,undefined);
  if(!representative)continue;
  let p=s.spirits.find(e=>e.family===key);const u=representative;
  if(!p){const d=unitData(u);p={id:w.nextId++,family:key,type:u.unitType,model:u.modelKey??u.unitType,source:u.id,generation:u.bornAt,flying:u.flying,x:u.x-.8,z:u.z-.6,power:layerOutput(w,u,d.targetType==='air',false),period:u.attackPeriod,range:u.attackRange,plane:u.unitType==='carrier'?'both':d.targetType,ready:w.time};s.spirits.push(p);receipt(w,'N01',u,p,1);}
  const gx=u.x-.8,gz=u.z-.6,d=Math.hypot(gx-p.x,gz-p.z),a=Math.min(1,Math.max(1,u.moveSpeed)/60/(d||1));p.x+=(gx-p.x)*a;p.z+=(gz-p.z)*a;
  const emitter={...u,id:p.source,bornAt:p.generation,x:p.x,z:p.z,unitType:p.type,modelKey:p.model as Entity['modelKey'],heroId:undefined,eliteId:undefined};
  const scale=value(w,'N01','attackPct')*.01*(1+value(w,'N05','attackBonusPct')*.01);
  if(p.type==='disruptor'){
   if(movementIntent(w,u)){delete p.windup;continue;}
   if(p.windup){if(p.windup.at>w.time)continue;
    w.expedition.psionic??=psionicState(w.runConfig?.seed??1);
    const cast=schedule(w,'nova',{...emitter,id:p.id},p.windup,w.time+NOVA.flightS,NOVA.damage*w.growth(u).damage*scale,NOVA.radius);
    cast.talent='unity-spirit';p.lastShot=w.time;p.heading=Math.atan2(p.windup.x-p.x,p.windup.z-p.z);
    w.visual('skill-launch',emitter,p.windup);delete p.windup;p.ready=w.time+NOVA.cooldownS/(value(w,'N01','attackSpeedPct')*.01);continue;}
   if(w.time>=p.ready){p.ready=w.time+.15;const aim=novaAim(w,emitter,nearby(w,p,NOVA.range).filter(t=>!t.flying&&w.hasAttackLine(emitter,t)));
    if(aim){p.windup={...aim,at:w.time+NOVA.windupS};w.visual('skill-status',emitter,aim);}}continue;
  }
  if(p.type==='reaver'){p.ammo??=REAVER_MAGAZINE.starts;
   if(p.ammo<REAVER_MAGAZINE.capacity){p.reload??=w.time+REAVER_MAGAZINE.reloadS;
    while(p.ammo<REAVER_MAGAZINE.capacity&&w.time>=p.reload){p.ammo++;p.reload+=REAVER_MAGAZINE.reloadS;}if(p.ammo===REAVER_MAGAZINE.capacity)delete p.reload;}
   if(!p.ammo)continue;}
  if(w.time<p.ready||p.power<=0||p.plane==='none')continue;
  let enemy:Entity|undefined,nearest=Infinity;
  w.hash.query(p,p.range+2,b=>{const t=w.entities.get(b.id);if(!t||!eligible(w,t)||p!.plane==='air'&&!t.flying||p!.plane==='ground'&&t.flying||!w.hasAttackLine(u,t))return;
   const distance=dist(p!,t);if(distance<=p!.range+u.unitRadius+t.unitRadius&&(distance<nearest||distance===nearest&&t.id<enemy!.id)){enemy=t;nearest=distance;}});
  if(enemy){p.ready=w.time+p.period/(value(w,'N01','attackSpeedPct')*.01);p.lastShot=w.time;p.heading=Math.atan2(enemy.x-p.x,enemy.z-p.z);
   if(p.type==='reaver')p.ammo=(p.ammo??1)-1;
   projectWeapon(w,'N01',emitter,enemy,p.power*scale,p.type==='mothership'?4:unitData(emitter).attacks);}
 }
}
export function holdEcho(w:World,u:Entity){return u.temporaryKind==='unity-echo'&&(w.expedition.unity?.echoes.find(p=>p.id===u.id)?.holdUntil??0)>w.time;}
