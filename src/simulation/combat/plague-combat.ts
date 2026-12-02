import {HYDRALISK_MELEE} from '../../data/sc2-units';
import {plagueWeapon,venomProfiles,type Fluid,type PlagueShort} from '../../data/zerg-plague';
import type {World} from '../world';
import type {Body,Entity} from '../types';
import {swarmFormal} from './zerg-swarm-state';
import {absorbEquipmentBarrier,giveEquipmentBarrier} from '../starship/defense';
import {isExperience} from '../zerg-encounters';
import {body,cool,emit,member,param,rank,ready,ref,roll,type Entry,type Stat} from './plague-state';
import {boss,distance,enemy,grant,leech,list,neighbors,power,remove,spread,statLoss} from './plague-ledger';
import {larvalHit,tickPlagueOrange} from './plague-orange';
import {tickPlagueFields} from './plague-fields';
export function capturePlague(w:World,u:Entity,target:Body,hits:number){
 const t=w.entities.get(target.id);
 if(!w.expedition.plague||!swarmFormal(w,u)||!enemy(t)||w.starship.combat.derivedDepth){if(u.plagueOrigin)delete u.plagueOrigin;return;}
 const type=u.unitType,close=type==='hydralisk'&&(u.plagueMelee??(w.edgeDistance(u,t)<=HYDRALISK_MELEE.range));
 u.plagueOrigin={member:member(u),source:ref(u),target:ref(t),round:u.shotSequence??0,...plagueWeapon(type,u.activeWeapon,close),power:power(w,u,hits)};
}
export function plagueHit(w:World,u:Entity,t:Entity,hp:number,vital:number,direct:number){
 const s=w.expedition.plague;if(!s||vital<=0||w.starship.combat.derivedDepth||isExperience(t))return;
 if(s.larvae[u.id]){if(enemy(t))larvalHit(w,u,t);return;}
 const o=u.plagueOrigin;
 if(!o||o.round!==u.shotSequence||o.target.id!==t.id||o.target.born!==t.bornAt||t.owner!=='zerg')return;
 const key=o.member+'/'+(o.source.generation??0)+'/'+o.round;if(s.rounds[key]!==undefined)return;
 s.rounds[key]=s.tick+600;s.engaged=s.tick+360;
 leech(w,body(w,o.source),t,hp,false);if(!enemy(t))return;
 const old=list(s,t.id).filter(e=>!e.stat),p=(k:PlagueShort,n:string)=>param(s,k,n),src=o.member;
 const pass=(k:PlagueShort)=>!!rank(s,k)&&roll(w,k+'/native',p(k,'chance'));
 let last:Entry|undefined,venomApplied=false;
 const apply=(k:PlagueShort,fluid:Fluid,stat:Stat|undefined,n:number,dur:number)=>{
  const e=grant(w,u,t,k,fluid,stat,n,dur,o.power,src);
  if(!e)return false;last=e;
  if(stat&&rank(s,'B02')&&ready(s,'B02/'+src)&&spread(w,t,e,'B02',p('B02','radius'),1,p('B02','fraction'),p('B02','chance')))cool(s,'B02/'+src,2);
  return true;
 };
 if(o.melee){
  const m=o.melee;
  if(pass('W01'))apply('W01',m==='fast'?'notch':m==='heavy'?'bruise':'clamp',m==='fast'?'armor':m==='heavy'?'attack':'healing',p('W01',m==='fast'?'fastArmorLoss':m==='heavy'?'heavyAttackLoss':'scytheHealingLoss'),4);
  if(pass('W02'))apply('W02',m==='fast'?'blood':m==='heavy'?'marrow':'sickle',undefined,o.power*p('W02',m+'TickA'),p('W02',m+'Duration'));
 }
 if(o.venom){
  const profile=venomProfiles[o.venom];
  for(const card of ['W03','W04','W05'] as const){
   if(!pass(card))continue;
   if(card==='W05'){
    const [fluid,seconds]=profile.W05;
    if(apply(card,fluid,undefined,o.power*p(card,'tickA')*4/seconds,seconds))venomApplied=true;
   }else{
    const [fluid,stat]=profile[card];
    if(apply(card,fluid,stat,p(card,card==='W03'?'armorLoss':'moveLoss'),4))venomApplied=true;
   }
  }
 }
 const effects=list(s,t.id);
 if(o.spine&&t.armor*statLoss(w,t,'armor')>0&&ready(s,'W09/'+src)&&pass('W09')){apply('W09','pin','healing',p('W09','healingLoss'),4);cool(s,'W09/'+src,1);}
 const slow=effects.filter(e=>e.stat==='move'&&e.extension<180).sort((a,b)=>a.end-b.end||a.id-b.id)[0];
 if(o.melee&&slow&&ready(s,'W08/'+src)&&pass('W08')){extend(w,t,slow,'W08');cool(s,'W08/'+src,2);}
 if(last&&rank(s,'G07')&&ready(s,'G07/'+t.id)){
  const claw=effects.filter(e=>['W01','W02'].includes(e.card)),venom=effects.filter(e=>['W03','W04','W05'].includes(e.card));
  if(claw.length&&venom.length){const e=[...claw,...venom].filter(e=>e.added<240&&!e.extended).sort((a,b)=>a.end-b.end||a.id-b.id)[0];if(e){const n=Math.min(240-e.added,60*p('G07','extension'));e.end+=n;e.added+=n;e.extended=true;cool(s,'G07/'+t.id,5);emit(s,'G07',e.base,t,t,'extend',n/60);}}
 }
 if(rank(s,'G08')){const chain=s.heavy[u.id]??={target:t.id,count:0,end:0};if(chain.target!==t.id){chain.count=0;chain.end=0;chain.target=t.id;}if(++chain.count>=2&&ready(s,'G08/'+src)){chain.end=s.tick+240;chain.count=0;cool(s,'G08/'+src,2);}}
 const weak=effects.filter(e=>e.card==='P02'&&!e.copy);
 if(ready(s,'P02/'+t.id)&&effects.filter(e=>e.stat).length-weak.length<=29&&pass('P02')){
  for(const e of weak)if(e.member!==src)remove(s,e);
  for(const stat of ['attack','armor','move'] as const)apply('P02','weak-gene',stat,p('P02','lossEach'),p('P02','duration'));
  cool(s,'P02/'+t.id,8);
 }
 if(o.melee==='heavy'&&rank(s,'P04')&&new Set(effects.map(e=>e.base)).size>=3&&ready(s,'P04/'+src)){cool(s,'P04/'+src,3);packet(w,t,direct*p('P04','extraA'),u.id);emit(s,'P04','bone',u,t,'burst',direct*p('P04','extraA'));}
 if(venomApplied&&o.venom!=='volatile'&&rank(s,'B07')&&ready(s,'B07/'+src)&&effects.some(e=>e.card==='W01'||e.card==='W02')){const e=effects.find(e=>e.stat&&!e.copy);if(e&&spread(w,t,e,'B07',4,1,p('B07','fraction'),p('B07','chance'),b=>(b.x-t.x)*(t.x-u.x)+(b.z-t.z)*(t.z-u.z)>0))cool(s,'B07/'+src,3);}
 const balance=old.filter(e=>effects.includes(e)&&e.next<=e.end).sort((a,b)=>remaining(b)-remaining(a)||a.id-b.id)[0];
 if(t.hp>0&&balance&&ready(s,'G03/'+t.id)&&pass('G03')){
  cool(s,'G03/'+t.id,p('G03','targetCd'));let total=0;
  while(balance.next<=balance.end&&t.hp>0){balance.next+=60;total+=dotPacket(w,t,balance,raw(balance));}
  emit(s,'G03','burst',t,t,'burst',total,balance.base);leech(w,body(w,balance.source),t,total,true);reopen(w,t,balance);
 }
 if(t.hp>0&&rank(s,'P03')&&!boss(t))s.pendingMind.push({origin:o,direct});
}
export function finishPlagueRounds(w:World){
 const s=w.expedition.plague;if(!s?.pendingMind.length)return;
 const batch=s.pendingMind;s.pendingMind=[];
 for(const q of batch){
  const o=q.origin,t=body(w,o.target);if(!enemy(t))continue;
  if(w.weaponFlights.some(f=>f.source.id===o.source.id&&f.source.shotSequence===o.round&&f.target===t.id&&f.primary!==false)){s.pendingMind.push(q);continue;}
  const p=(k:PlagueShort,n:string)=>param(s,k,n);
  if(!(!boss(t)&&!t.mission&&!t.encounter&&t.guardianPod==null&&!t.guardOrigin&&rank(s,'P03')&&ready(s,'mind')&&Object.keys(s.converted).length<p('P03','armyBodies')&&!(t.enemyTier==='elite'&&Object.keys(s.converted).some(id=>w.entities.get(+id)?.enemyTier==='elite'))&&roll(w,'P03/native',p('P03','chance'))))continue;
  const effects=list(s,t.id);
  s.converted[t.id]={end:s.tick+600,radius:p('P03','radius'),power:q.direct*p('P03','blastA'),source:o.source,entries:effects.map(e=>({...e}))};delete s.hosts[t.id];s.links=s.links.filter(l=>l.origin!==t.id&&l.dest!==t.id);
  t.owner='terran';t.team='player';t.temporary=true;t.attackTarget=null;t.pendingTarget=null;t.windup=0;delete t.enemyRoute;delete t.alienMark;w.statuses.removeTarget(t.id);w.enemySpecials.cancelUncommittedSource(t.id);
  for(const a of w.entities.values())if(a.attackTarget===t.id||a.pendingTarget===t.id){a.attackTarget=null;a.pendingTarget=null;a.windup=0;}
  cool(s,'mind',p('P03','armyCd'));emit(s,'P03','mind',w.entities.get(o.source.id)??t,t,'control',10);
 }
}

export function extend(w:World,t:Entity,e:Entry,k:'W08'|'G06'){const s=w.expedition.plague!,n=Math.min(180-e.extension,60*param(s,k,'extension'));e.end+=n;e.extension+=n;emit(s,k,e.base,t,t,'extend',n/60);}
const raw=(e:Entry)=>e.amount*e.scale*(1+e.depth*e.step);
const remaining=(e:Entry)=>Math.max(0,Math.floor((e.end-e.next)/60)+1)*raw(e);
export function packet(w:World,t:Entity,amount:number,id:number,trueDamage=false,dot=false){
 if(trueDamage){amount=absorbEquipmentBarrier(w,t,amount);if(amount<=0)return 0;}
 const before=t.hp;w.hit(t,amount,[],1,'terran',.5,0,id,false,false,0,false,false,false,{derived:true,dot,trueDamage});return Math.max(0,before-t.hp);
}
const dotPacket=(w:World,t:Entity,e:Entry,n:number)=>packet(w,t,n,e.source.id,false,true);
function reopen(w:World,t:Entity,e:Entry){
 const s=w.expedition.plague!;
 if(t.hp>0&&rank(s,'N02')&&e.depth<param(s,'N02','maxDepth')&&ready(s,'N02/'+t.id)&&roll(w,'N02/reopen',param(s,'N02','chance'))){
  e.end=s.tick+e.duration;e.next=s.tick+60;e.depth++;e.step=param(s,'N02','step');e.extension=e.added=0;delete e.extended;delete e.slowExtended;cool(s,'N02/'+t.id,1);emit(s,'N02','recurrent',t,t,'extend',e.depth,e.base);
 }else remove(s,e);
}
function natural(w:World,t:Entity,e:Entry){
 const s=w.expedition.plague!,chain=s.heavy[e.source.id],boost=chain?.target===t.id&&chain.end>s.tick;
 let n=raw(e)*(1+(boost?param(s,'G08','nextTickBonus'):0)),beat:Fluid=e.depth?'recurrent':e.base,k=e.card;
 if(rank(s,'P01')&&ready(s,'black/'+t.id)){
  const maxFromSource=e.power*param(s,'P01',boss(t)?'bossCapA':'normalCapA');
  const candidate=Math.min(t.maxHp*param(s,'P01','targetMaxHp'),maxFromSource)*e.scale;
  const armor=w.effectiveArmor(t),vital=t.hp+(t.shield??0);
  const effective=(amount:number)=>Math.min(vital,Math.max(.5,amount-armor));
  if(effective(candidate)>effective(n)&&roll(w,'P01/beat',param(s,'P01','chance'))){
   n=candidate;beat='black-gold';k='P01';cool(s,'black/'+t.id,param(s,'P01','targetCd'));
  }
 }
 if(beat!=='black-gold'&&boost){chain.end=0;beat='sediment';k='G08';}
 e.next+=60;const lost=dotPacket(w,t,e,n);emit(s,k,beat,t,t,'tick',lost,e.base);leech(w,body(w,e.source),t,lost,true);
 if(t.hp<=0||e.copy)return;
 if(e.card==='O03'){const larva=s.larvae[e.source.id];if(larva&&s.tick>=larva.spread){const options=[e,...list(s,t.id).filter(x=>x.member===e.member&&x.stat&&!x.copy)];const pick=options[larva.flip?1:0]??e;if(neighbors(w,t,4).some(n=>n!==t)){larva.spread=s.tick+120;if(spread(w,t,pick,'O03',4,1,.5,param(s,'O03','spreadChance')))larva.flip=!larva.flip;}}}
 if(rank(s,'B01')&&ready(s,'B01/'+e.member)&&spread(w,t,e,'B01',param(s,'B01','radius'),param(s,'B01','targets'),param(s,'B01','fraction'),param(s,'B01','chance')))cool(s,'B01/'+e.member,param(s,'B01','cd'));
}
export function blast(w:World,u:Entity,source:number,n:number,r:number,card:'P03'|'W06'|'P05',entries:Entry[]){
 const s=w.expedition.plague!,targets=neighbors(w,u,r);emit(s,card,card==='W06'?'ichor':card==='P03'?'mind':'sepsis',u,u,'burst',n,undefined,r);
 for(const t of targets){packet(w,t,n,source);if(t.hp>0&&card==='W06')grant(w,u,t,'W06','ichor','attack',param(s,'W06','attackLoss'),4,n);}
 if(card!=='P05'&&rank(s,'N09')&&ready(s,'echo')){const e=targets.filter(enemy).flatMap(t=>list(s,t.id)).filter(e=>e.end>s.tick&&(e.stat||e.next<=e.end)).sort((a,b)=>Number(!!a.stat)-Number(!!b.stat)||remaining(b)-remaining(a)||a.id-b.id)[0];if(e&&spread(w,u,e,'N09',r+2,param(s,'N09','targets'),param(s,'N09','fraction'),1,()=>true,s.tick+240))cool(s,'echo',2);}
}
const enemyCorpse=(u:Entity)=>u.owner==='zerg'&&!u.temporary&&!u.summonKind;
export function plagueDeath(w:World,u:Entity,forced:boolean){
 const s=w.expedition.plague;if(!s||isExperience(u))return;
 const mind=s.converted[u.id];if(mind){delete s.converted[u.id];u.owner='zerg';u.team='enemy';u.temporary=false;}
 if(u.plagueQueen){s.queenDead=w.stage;delete s.queen;s.share=0;s.sharedLoans={};}
 if(!forced&&!mind&&enemyCorpse(u))for(const lease of s.leases)if(lease.target.id===u.id&&lease.target.born===u.bornAt)lease.paidDeath=true;
 const items=list(s,u.id);if(items.length&&!forced&&u.owner==='zerg'){
  if(rank(s,'N06')){s.kills=s.kills.filter(k=>k.at>=s.tick-180);s.kills.push({id:u.id,at:s.tick});if(s.kills.length>=2&&ready(s,'relay')){if(!s.relay||s.relay<=s.tick)s.relay=s.tick+300;s.kills=[];}}
  const e=items.filter(e=>!e.stat&&!e.moved&&e.next<=e.end).sort((a,b)=>remaining(b)-remaining(a)||a.id-b.id)[0];if(e&&rank(s,'B05')&&ready(s,'B05/'+e.member)){remove(s,e);if(spread(w,u,e,'B05',5,1,param(s,'B05','remainingFraction'),param(s,'B05','chance')))cool(s,'B05/'+e.member,2);}
 }
 if(!forced&&swarmFormal(w,u)&&rank(s,'W06'))blast(w,u,u.id,power(w,u)*param(s,'W06','blastA'),param(s,'W06','radius'),'W06',items);
 delete s.hosts[u.id];delete s.larvae[u.id];delete s.heals[u.id];delete s.crown[u.id];delete s.heavy[u.id];delete s.locks[u.id];delete s.threshold[u.id];delete s.motion[u.id];
 s.links=s.links.filter(l=>l.origin!==u.id&&l.dest!==u.id);
}
export function plagueThreshold(w:World,t:Entity,before:number,source?:number){
 const s=w.expedition.plague;if(!s||!rank(s,'P05')||s.threshold[t.id]||t.owner!=='zerg'||isExperience(t)||before<t.maxHp*.35||t.hp>=t.maxHp*.35)return;
 const items=list(s,t.id),e=items.find(e=>e.source.id===source)??items[0];if(!e)return;s.threshold[t.id]=true;
 if(ready(s,'sepsis/'+e.member)){cool(s,'sepsis/'+e.member,2);blast(w,t,e.source.id,e.power*param(s,'P05','blastA'),3,'P05',[]);}
}
export function plagueDefense(w:World,u:Entity,attacker:Entity|undefined,n:number,onShieldBreak?:()=>void){
 const s=w.expedition.plague;if(!s||!enemy(attacker)||n<=0)return n;
 s.engaged=s.tick+360;
 if(s.crown[u.id]>s.tick)n*=1-param(s,'G04','mitigation')*(rank(s,'N01')?param(s,'N01','crown'):1);
 if(swarmFormal(w,u)&&rank(s,'P06')&&ready(s,'shell/'+u.id)&&n>=u.maxHp*.15){
  const e=neighbors(w,u,6).flatMap(t=>list(s,t.id).filter(e=>e.stat).sort((a,b)=>a.end-b.end||a.id-b.id))[0];
  if(e){remove(s,e);const shield=u.maxHp*param(s,'P06','shieldH');giveEquipmentBarrier(w,u,'plague-shed',shield,4);const barrier=w.starship.barriers.get(u.id)!.find(b=>b.source==='plague-shed')!;const absorbed=Math.min(n,barrier.amount);n-=absorbed;barrier.amount-=absorbed;if(absorbed>0&&barrier.amount===0){w.visual('shield-break',u);onShieldBreak?.();}cool(s,'shell/'+u.id,param(s,'P06','cd'));emit(s,'P06','shed',attacker,u,'aura',shield);}
 }
 return n;
}
export function plagueStruck(w:World,u:Entity,t:Entity|undefined,broken:boolean){
 const s=w.expedition.plague;if(!s||!enemy(t)||!swarmFormal(w,u))return;
 if(rank(s,'B06')&&ready(s,'reverse/'+u.id)&&roll(w,'B06/hit',param(s,'B06','chance'))){grant(w,u,t,'B06','backflow','attack',param(s,'B06','attackLoss'),4,power(w,u));cool(s,'reverse/'+u.id,2);}
 if(broken&&rank(s,'G09')&&ready(s,'acid/'+u.id)&&roll(w,'G09/break',param(s,'G09','chance'))){s.fields=s.fields.filter(f=>f.source.id!==u.id||f.card!=='G09');s.fields.push({id:++s.serial,x:u.x,z:u.z,from:{x:u.x,z:u.z},source:ref(u),card:'G09',end:s.tick+180,power:power(w,u),radius:2.5});cool(s,'acid/'+u.id,8);emit(s,'G09','shell-acid',u,u,'aura',0,undefined,2.5);}
}
export function tickPlague(w:World){
 const s=w.expedition.plague;if(!s)return;
 if(s.stage!==w.stage){s.stage=w.stage;s.hosts={};s.fields=[];s.links=[];s.motion={};s.converted={};s.crown={};s.locks={};s.engaged=0;s.pendingMind=[];s.leases=[];s.sharedLoans={};s.kills=[];s.relay=0;s.threshold={};}
 s.tick++;if(s.tick<=s.engaged&&Object.keys(s.ranks).some(k=>k.startsWith('ZPL-O')))s.active++;
 for(const [id,items] of Object.entries(s.hosts)){
  const t=w.entities.get(+id);if(!enemy(t)){delete s.hosts[+id];continue;}
  for(const e of [...items]){if(t.hp<=0)break;if(!e.stat&&e.next<=s.tick&&e.next<=e.end)natural(w,t,e);if(e.end<=s.tick&&items.includes(e)){if(e.stat)remove(s,e);else reopen(w,t,e);}}
  if(rank(s,'N07')&&ready(s,'lock/'+id)&&(['attack','armor','move','healing'] as Stat[]).filter(stat=>statLoss(w,t,stat)>0&&(stat!=='armor'||t.armor>0)).length>=3){s.locks[t.id]=s.tick+60*param(s,'N07','duration');cool(s,'lock/'+id,10);emit(s,'N07','seal',t,t,'control');}
 }
 tickPlagueFields(w);tickPlagueOrange(w);
 for(const [id,v] of Object.entries(s.converted))if(v.end<=s.tick){const u=w.entities.get(+id);if(u&&u.hp>0)w.expireUnit(u);}
 if(s.tick%600===0&&Object.keys(s.permanent).length){
  const eligible=new Set(w.allies().map(member));
  for(const recovery of w.starship.life.pending.values())if(recovery.source!=='failed')eligible.add(member(recovery.body));
  for(const r of Object.values(w.expedition.zergSwarm?.revivals??{}))eligible.add(member(r.body));
  for(const window of w.zergHeroes.revivals)if(window.until>w.time)for(const seat of window.seats)if(!seat.claimed)for(const u of seat.members)eligible.add(member(u));
  for(const u of w.starship.life.snapshot?.members??[])eligible.add(member(u));
  for(const key of Object.keys(s.permanent))if(!eligible.has(key)&&!w.entities.has(Number(key)))delete s.permanent[key];
 }
 if(s.tick%60===0){for(const map of [s.cd,s.rounds,s.locks,s.crown])for(const [key,n] of Object.entries(map))if(n<=s.tick)delete (map as Record<string,number>)[key];s.links=s.links.filter(l=>l.end>s.tick);}
}
