import {evolutionCue,markFluid} from './evolution-presentation';
import {SC2_UNITS} from '../../data/sc2-units';
import {rankStats} from '../../data/ranks';
import {PLAYER_COMBAT_FACTOR} from '../../data/player-unit-adaptations';
import {consumeFeed} from '../progression/evolution-acquisition';
import type {World} from '../world';
import type {Entity,Body} from '../types';
import {evoBody,maturity,evEvent,measure,evolutionRoll} from './evolution-state';
import {eligible,inheritEvolution} from './evolution-members';
import {isExperience} from '../zerg-encounters';

export function inPool(w:World,u:Entity){return !!w.expedition.evolution?.hero&&(eligible(w,u)||u.heroId===w.expedition.evolution.hero);}
const poolCandidates=new WeakMap<World,{tick:number;size:number;expedition:World['expedition'];units:Entity[]}>();
function pooled(w:World){
 let cached=poolCandidates.get(w);
 if(!cached||cached.tick!==w.tick||cached.size!==w.entities.size||cached.expedition!==w.expedition){
  cached={tick:w.tick,size:w.entities.size,expedition:w.expedition,units:[...w.entities.values()].filter(u=>u.owner==='terran')};poolCandidates.set(w,cached);
 }
 return cached.units.filter(u=>u.hp>0&&!u.heldBy&&w.entities.get(u.id)===u&&inPool(w,u));
}
/** Distribute a single settled receipt across the contributions of its living members. */
export function sharedHit(w:World,target:Entity,damage:number){
 if(!inPool(w,target)||damage<=0)return;
 const members=pooled(w);
 let remaining=damage;
 for(const m of members){if(!m.evolution)continue;const n=Math.min(m.evolution.reserve,remaining);m.evolution.reserve-=n;if(n>0)markFluid(m,'absorb',w.time);remaining-=n;if(!remaining)break;}
 const hp=members.reduce((n,u)=>n+u.hp,0),cap=members.reduce((n,u)=>n+u.maxHp,0);
 if(!cap)return;measure(w.expedition.evolution!,'共享储血抵伤',damage-remaining);measure(w.expedition.evolution!,'共享基础生命扣除',Math.min(hp,remaining));
 const ratio=Math.max(0,hp-remaining)/cap;
 for(const u of members)u.hp=u.maxHp*ratio;
 return {actual:Math.min(hp,remaining),dead:ratio===0?members.filter(u=>u!==target):[]};
}
export function poolBalances(w:World){
 const members=pooled(w);let hp=0,cap=0,reserve=0;
 for(const m of members){hp+=m.hp;cap+=m.maxHp;reserve+=m.evolution?.reserve??0;}
 return {members,hp,cap,reserve};
}
export function applyPoolHealing(w:World,u:Entity,amount:number){
 if(!inPool(w,u)||amount<=0)return;
 const {members,hp,cap}=poolBalances(w);
 const gain=Math.min(amount,Math.max(0,cap-hp));
 if(gain&&cap){const ratio=(hp+gain)/cap;for(const m of members)m.hp=m.maxHp*ratio;}
 return gain;
}
export function alienAttack(w:World,u:Entity,target:Body){
 const s=w.expedition.evolution;if(!s?.ranks['EVO-O03']||u.unitType!=='evolution_xenomorph'||u.temporary||target.hp<=0||w.starship.combat.derivedDepth)return;
 const stage=maturity(s),r=1.5+.5*stage,foe=w.entities.get(target.id);
 // Damage travels with the fired spine. The parasite timer belongs to its adult.
 const adult=w.entities.get(u.id);
 const cooldowns=evoBody(adult??u).cooldowns;
 if(foe&&!isExperience(foe)&&!foe.summonKind&&!foe.temporary&&!['boss','lord'].includes(foe.enemyTier??'')&&!(foe.alienMark&&foe.alienMark.until>w.time)&&w.time>=(cooldowns.parasite??0)){
  let children=0;for(const b of w.entities.values())if(b.alienLarva&&b.hp>0)children++;
  if(children<8&&evolutionRoll(s)<.1+.05*stage){
   foe.alienMark={parent:u.id,line:u.alienLine??u.id,until:w.time+8};cooldowns.parasite=w.time+7-stage;
   // Spines already in flight must share this timer even if the adult dies.
   for(const f of w.weaponFlights)if(f.source.id===u.id&&!f.evolutionAmmo&&!f.zergDerived&&f.primary!==false)evoBody(f.source).cooldowns.parasite=cooldowns.parasite;
   evolutionCue(w,'parasite',u,foe,stage);
  }
 }
 w.hash.query(target,r+1,b=>{if(b.owner===u.owner||b.hp<=0||b.flying!==target.flying||Math.hypot(b.x-target.x,b.z-target.z)>r+b.unitRadius)return;
  const dps=(.10+.05*stage)*u.weaponDamage,old=w.statuses.list(b.id,w.time).find(v=>v.kind==='corruption'&&v.source===u.id);
  const effect=w.statuses.apply(b.id,u.id,'corruption',0,4,w.time);if(old)effect.startsAt=old.startsAt;effect.periodic={damage:Math.max(dps,old?.periodic?.damage??0),owner:u.owner,nextTick:old?.periodic?.nextTick??w.time+1,interval:1};
  if(b.id!==target.id)w.hit(b,u.weaponDamage,[],1,u.owner,.5,0,u.id,false,false,0,false,false,false,{derived:true});
 });
}
export function spawnAlien(w:World,dead:Entity){
 const s=w.expedition.evolution;if(!s||!dead.alienMark||dead.alienMark.until<w.time)return;
 const mark=dead.alienMark;delete dead.alienMark;
 let n=0;for(const v of w.entities.values())if(v.alienLarva&&v.hp>0)n++;
 if(n>=8)return;
 const stage=maturity(s),body=w.addUnit('evolution_xenomorph','terran',dead.x,dead.z);
 body.alienLine=mark.line;body.alienLarva={born:s.active,pending:false};body.temporary=true;body.modelKey='hydralisk';
 const base=SC2_UNITS.hydralisk,g=rankStats(5),fraction=.2+.1*stage;
 body.maxHp=body.hp=base.maxHp*g.health*PLAYER_COMBAT_FACTOR*[1.2,1.5,1.8][stage-1]*fraction;body.weaponDamage=base.attackDamage*g.damage*PLAYER_COMBAT_FACTOR*[1,1.2,1.4][stage-1]*fraction;body.attackPeriod=1.1-.1*stage;body.armor=0;body.attackRange=4;body.moveSpeed=4;body.visualScale=.58;delete body.evolution;
 evolutionCue(w,'hatch',body,body,stage);
 evEvent(s,w.time,'寄生幼体出生',1,body.id);
}
export function matureLarvae(w:World){
 const s=w.expedition.evolution;if(!s?.ranks['EVO-O03'])return;
 const larvae=w.allies().filter(u=>!!u.alienLarva);let pending=larvae.filter(u=>u.alienLarva!.pending).length;
 for(const u of larvae){
  if(s.active-u.alienLarva!.born<60)continue;
  if(w.familySeatCount('evolution_xenomorph')<w.familyMemberCap('evolution_xenomorph')&&w.expedition.familySlots.includes('evolution_xenomorph')){
   const ratio=u.hp/u.maxHp;if(u.alienLarva!.pending)pending--;delete u.alienLarva;u.temporary=false;u.visualScale=1;w.refreshStats(u,true);inheritEvolution(w,u);u.hp=u.maxHp*ratio;evolutionCue(w,'mature',u,u,maturity(s));evEvent(s,w.time,'幼体转入正式席',1,u.id);
  }else if(u.alienLarva!.pending&&s.ranks['EVO-N02']&&!s.feedOff.evolution_xenomorph&&(s.feedTime.evolution_xenomorph??0)>=[45,36,30][s.ranks['EVO-N02']-1]&&!w.expedition.ledger.some(j=>j.family==='evolution_xenomorph'&&j.state!=='settled')&&consumeFeed(w,'evolution_xenomorph',u.id,u)){
   w.entities.delete(u.id);w.statuses.removeTarget(u.id);pending--;evEvent(s,w.time,'候补转供体',1,u.id);
  }else if(!u.alienLarva!.pending&&pending<4){u.alienLarva!.pending=true;pending++;}
 }
}
export function alienDeath(w:World,u:Entity){
 const s=w.expedition.evolution;if(!s||u.unitType!=='evolution_xenomorph'||u.temporary)return;
 const stage=maturity(s),r=3.5+.5*stage;evolutionCue(w,'rupture',u,u,stage,r);w.effect('explosion',u,u,r,.45);
 w.hash.query(u,r+2,b=>{if(b.owner!==u.owner&&b.hp>0&&Math.hypot(b.x-u.x,b.z-u.z)<=r+b.unitRadius)w.hit(b,u.weaponDamage*(2.5+1.5*stage),[],1,u.owner,0,1,u.id,false,false,0,false,false,false,{ignoreMitigation:true,derived:true});});
}
