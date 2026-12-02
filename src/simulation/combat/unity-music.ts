import type {World} from '../world';
import type {Entity,Point} from '../types';
import {unityRank as rank,unityValue as value,unityRoll} from './unity-state';
import {amp,aura,crowd,family,friends,receipt,ref,restoreShield,roster,sampled,strength,trueMember} from './unity-roster';
import {nearby,dist} from './psionic-effects';
import {extraLayer} from './unity-defense';
import {unityNativeRound,unityDerived,projectWeapon} from './unity-weapons';
import {echoHitRoll} from './unity-projections';
import {restoreLife} from './evolution-combat';
import {equipmentRecoveryFactor} from '../starship/runtime';
import {member} from './psionic-state';
import {REAVER_MAGAZINE} from '../../data/protoss-six';
import {unitData} from './expedition-combat';
import {isExperience} from '../zerg-encounters';
import type {UnityShort} from '../../data/protoss-unity';

const songPower=(w:World)=>1+value(w,'O02','effectBonusPct')*.01;
const songClock=(w:World)=>value(w,'O02','cooldownFactor')||1;
function ready(w:World,key:string){return w.time+1e-8>=(w.expedition.unity!.clocks[key]??0);}
function use(w:World,key:string,seconds:number){w.expedition.unity!.clocks[key]=w.time+seconds;}
export function tail(w:World,u:Entity,t:Entity,amount:number){
 if(!rank(w,'O02')||amount<=0)return;
 for(const e of nearby(w,t,value(w,'O02','echoRadius')))if(e.id!==t.id)unityDerived(w,'O02',u,e,amount*value(w,'O02','splashPct')*.01);
}
function guardTail(w:World,u:Entity,t:Entity,amount:number){
 if(amount>0&&rank(w,'O02'))extraLayer(w,'O02',u,t,amount*value(w,'O02','barrierPct')*.01,4);
}
function solo(w:World){return rank(w,'O02')&&!(['G04','G05','N02','N03'] as const).some(k=>rank(w,k))&&ready(w,'solo');}
export function haste(w:World,u:Entity){
 const s=w.expedition.unity;if(!s||!trueMember(w,u))return 1;
 let stacks=0;for(let i=0;i<3;i++)if((s.clocks['haste/'+ref(u)+'/'+i]??0)>w.time)stacks++;
 return (1+aura(w,'haste'))*(1+stacks*value(w,'W04','hastePerStackPct')*.01*amp(w))*(1+((s.clocks.grief??0)>w.time?value(w,'B05','hastePct')*.01:0));
}
export function freezeUnityRound(w:World,u:Entity,t:Entity){
 const s=w.expedition.unity;if(!s||!trueMember(w,u))return;
 const power=strength(w,u);
 const sorrow=(s.clocks.grief??0)>w.time?value(w,'B05','attackPct')*.01:0;
 u.unityShot={factor:power*(1+sorrow),target:t.id};

}
// Select the aid mark at confirmed contact. A missed missile cannot reserve it
// and two in-flight rounds do not both receive the same bonus.
export function prepareUnityContact(w:World,u:Entity,t:Entity){
 const s=w.expedition.unity;if(!s||!u.unityShot||u.unityShot.target!==t.id||u.temporary||!s.ranks['UNI-W06']&&!s.ranks['UNI-G08']&&!s.ranks['UNI-P06'])return 1;
 const shot=u.unityShot;
 const help=rank(w,'W06')?friends(w,u).map(v=>'help/'+ref(v)+'/'+ref(t)).filter(k=>(s.clocks[k]??0)>w.time).sort((a,b)=>s.clocks[a]-s.clocks[b])[0]:undefined;
 const wing='relay/'+ref(u)+'/'+ref(t),opening='opening/'+ref(u);
 shot.help=help;shot.wing=(s.clocks[wing]??0)>w.time?wing:undefined;shot.opening=s.clocks[opening]?opening:undefined;
 return 1+amp(w)*.01*((shot.help?value(w,'W06','bonusPct'):0)+(shot.wing?value(w,'G08','bonusPct'):0)+(shot.opening?value(w,'P06','nextRoundBonusPct'):0));
}
function echoWeapon(w:World,u:Entity,t:Entity,factor:number,phrase?:number){
 if(!w.targetAllowed(u,t)||!w.canFireAt(u,t)||(u.stoppedUntil??0)>w.time||unityNativeRound(w,u,t)<=0)return;
 if(u.unitType==='reaver'){const m=member(u),stock=m.ammo??REAVER_MAGAZINE.starts;if(stock<=0)return;if(stock===REAVER_MAGAZINE.capacity)m.reload=w.time+REAVER_MAGAZINE.reloadS;m.ammo=stock-1;}
 if(u.unitType==='carrier'||u.heroId==='purifier_flagship'){
  for(const child of w.entities.values())if(child.summonKind==='interceptor'&&child.summonOwnerId===u.id&&child.hp>0&&t.hp>0){
   const n=child.weaponDamage*2*factor*strength(w,u);w.visual('attack',child,t);w.effect('shot',child,t,.07,.14);collectPhrase(w,phrase,t,unityDerived(w,'G04',u,t,n));}
 }else {const n=projectWeapon(w,'G04',u,t,unityNativeRound(w,u,t)*factor,u.unitType==='mothership'?4:unitData(u).attacks,phrase);collectPhrase(w,phrase,t,n);}
}
export function unityCast(w:World,u:Entity,t:Point,kind:string,amount:number,paid:number){
 const s=w.expedition.unity;if(!s||!trueMember(w,u))return amount;
 const defensive=kind==='guardian'||kind==='artanis',control=kind==='field'||kind==='vorazun';
 const castTarget='id' in t?w.entities.get(Number(t.id))??u:u;
 if(!defensive&&!control&&amount>0&&rank(w,'B04'))sampled(w,'B04',u,castTarget,amount*crowd(w,u,'B04'));
 if(rank(w,'P03')){const cut=value(w,'P03','energyCutPct')*.01;sampled(w,'P03',u,u,paid>0?paid*cut/(1-cut):Math.max(0,(u.abilityReady??0)-w.time)*cut/(1-cut));}
 if(paid&&rank(w,'W08')){
  const receiver=friends(w,u).filter(v=>v.maxEnergy>v.energy).sort((a,b)=>a.energy/a.maxEnergy-b.energy/b.maxEnergy||a.id-b.id)[0];
  if(receiver){const n=Math.min(receiver.maxEnergy-receiver.energy,paid*value(w,'W08','paidPct')*.01*amp(w));receiver.energy+=n;receipt(w,'W08',u,receiver,n);}
 }
 if(rank(w,'B09'))use(w,'baton/'+ref(u),4);
 if(u.heroId)echoHitRoll(w,u);
 let factor=defensive||control?1:strength(w,u)*(1+crowd(w,u,'B04'));
 let accentWon=false;
 if(rank(w,'N03')&&!control&&amount>0&&unityRoll(s,Math.min(100,value(w,'N03','accentChancePct')*(value(w,'O02','noCdChanceFactor')||1)))){
  accentWon=true;const voices=roster(w).members.filter(v=>v.hp>0).length,accent=voices*value(w,'N03','perVoicePct')*.01*songPower(w);factor*=1+accent;receipt(w,'N03',u,t,amount*accent);
 }
 const base=solo(w);if(base)use(w,'solo',8);
 if(rank(w,'O02')&&(base||accentWon)&&!control){
  const duration=kind==='storm'?4:kind==='guardian'?11:kind==='artanis'?8:1.75;
  s.spells.push({source:u.id,born:u.bornAt,kind,amount:0,until:w.time+duration,end:w.time+duration,guard:defensive,received:{}});
 }
 return amount*factor;
}
export function unityImpact(w:World,u:Entity,t:Entity,budget:number,actual:number,root:string,spell=false,shot=u.unityShot){
 const s=w.expedition.unity;if(!s||actual<=0||isExperience(t)||t.team!=='enemy'||t.mission)return;
 if(u.temporaryKind==='unity-echo'){pairHit(w,u,t);return;}
 if(!trueMember(w,u))return;
 if(spell){const lane=s.spells.find(p=>!p.guard&&p.source===u.id&&p.born===u.bornAt&&p.until>=w.time&&(p.root===root||!p.root));
  if(lane){lane.root=root;lane.main??=t.id;if(lane.main===t.id)lane.amount+=actual;}}
 const key='used/'+ref(u)+'/'+root;if(s.seen[key]>w.time)return;s.seen[key]=w.time+12;
 const f=family(u),peers=friends(w,u);
 if(!spell){
 if(rank(w,'W04')&&ready(w,'emit/'+ref(u))){use(w,'emit/'+ref(u),.6);
  for(const v of friends(w,u)){let pick='';let first=Infinity;
   for(let i=0;i<3;i++){const key='haste/'+ref(v)+'/'+i;if((s.clocks[key]??0)<first){pick=key;first=s.clocks[key]??0;}}
   use(w,pick,2);receipt(w,'W04',u,v,value(w,'W04','hastePerStackPct')*amp(w));}
 }
  if(rank(w,'W02'))sampled(w,'W02',u,t,actual*(1-1/(1+crowd(w,u,'W02'))));
  if(rank(w,'W03')){const n=roster(w).members.filter(v=>v.hp>0).length;sampled(w,'W03',u,t,actual*(1-1/(1+n*value(w,'W03','perBodyPct')*.01)));}
 }
 if(!spell||!u.heroId&&unitData(u).attackDamage<=0)echoHitRoll(w,u);
 if(!spell){
  for(const [id,k] of [['W06',shot?.help],['G08',shot?.wing],['P06',shot?.opening]] as const)if(k&&s.clocks[k]){delete s.clocks[k];receipt(w,id,u,t,actual);}
  if(rank(w,'B09')){const v=peers.filter(b=>(s.clocks['baton/'+ref(b)]??0)>w.time).sort((a,b)=>s.clocks['baton/'+ref(a)]-s.clocks['baton/'+ref(b)])[0];
   if(v){delete s.clocks['baton/'+ref(v)];restoreShield(w,'B09',u,v,(v.maxShield??0)*value(w,'B09','shieldPct')*.01*amp(w));}}
  if(rank(w,'P06')&&w.time-(s.clocks['lastFight/'+f]??0)>=4){
   const front=[u,...peers].reduce((a,b)=>dist(b,t)<dist(a,t)||dist(b,t)===dist(a,t)&&b.id<a.id?b:a);
   extraLayer(w,'P06',u,front,(front.maxShield??0)*value(w,'P06','shieldPct')*.01,3);
   if(peers[0])s.clocks['opening/'+ref(peers[0])]=1;
  }s.clocks['lastFight/'+f]=w.time;
  if(t.hp>0&&rank(w,'B03')&&unityRoll(s,value(w,'B03','chancePct'))){
   const old=s.rings.find(p=>p.target===t.id&&p.generation===t.bornAt);
   if(!old||old.source===u.id||old.rank<=rank(w,'B03')){
    const row={source:u.id,born:u.bornAt,target:t.id,generation:t.bornAt,at:old?.at??w.time+1,until:w.time+4,rank:rank(w,'B03'),amount:budget*value(w,'B03','burnRoundPct')*.01,radius:value(w,'B03','radius'),chain:old?.chain??[t.id]};
    if(old)Object.assign(old,row);else s.rings.push(row);receipt(w,'B03',u,t,row.amount);
   }
  }
  if(rank(w,'G04')&&u.attackRange>2&&t.hp>0&&ready(w,'concerto/'+f)){
   const legal=peers.filter(p=>(p.stoppedUntil??0)<=w.time&&w.canFireAt(p,t)&&unityNativeRound(w,p,t)>0&&(p.unitType!=='reaver'||p.psi?.ammo!==0));
   if(legal.length&&unityRoll(s,value(w,'G04','chancePct'))){use(w,'concerto/'+f,value(w,'G04','squadCdS')*songClock(w));const factor=value(w,'G04','roundPct')*.01*amp(w)*songPower(w)*(1+value(w,'N02','concertoBonusPct')*.01);const phrase=rank(w,'O02')?w.nextId++:undefined;
    if(phrase)s.phrases.push({id:phrase,source:u.id,born:u.bornAt,target:t.id,generation:t.bornAt,point:{x:t.x,z:t.z},amount:0,at:w.time});
    for(const v of legal)if(t.hp>0)echoWeapon(w,v,t,factor,phrase);}
  }
  if(rank(w,'G05')&&ready(w,'nocturne')){const hurt=roster(w).members.filter(v=>v.hp>0&&v.hp<v.maxHp);
   if(hurt.length&&unityRoll(s,value(w,'G05','chancePct'))){use(w,'nocturne',4*songClock(w));for(const v of hurt){const gain=restoreLife(w,v,v.maxHp*value(w,'G05','healPct')*.01*songPower(w)*equipmentRecoveryFactor(w,v),u);receipt(w,'G05',u,v,gain);guardTail(w,u,v,gain);}}}
  if(rank(w,'N02')&&t.hp>0&&ready(w,'symphony')&&unityRoll(s,value(w,'N02','chancePct'))){
   const budget=roster(w).members.reduce((n,v)=>n+(v.hp>0?unityNativeRound(w,v,t):0),0);
   if(budget){use(w,'symphony',5*songClock(w));tail(w,u,t,unityDerived(w,'N02',u,t,budget*value(w,'N02','armyWeaponPct')*.01*songPower(w)));}}
  if(solo(w)){use(w,'solo',8);tail(w,u,t,actual);}
  pairHit(w,u,t);
 }
 if(rank(w,'P05')){
  const side=spell?'spell':'gun',other=spell?'gun':'spell',key='duet/'+ref(t)+'/';
  const partner=roster(w).members.find(v=>family(v)!==f&&(s.clocks[key+other+'/'+ref(v)]??0)>w.time);
  if(partner&&ready(w,'duet')){use(w,'duet',4);const output=spell?unityNativeRound(w,partner,t):budget;
   for(const e of nearby(w,t,2.2))unityDerived(w,'P05',u,e,output*value(w,'P05','roundPct')*.01);}
  use(w,key+side+'/'+ref(u),2);
 }
}
function pairHit(w:World,u:Entity,t:Entity){
 const s=w.expedition.unity!;if(!rank(w,'B06'))return;
 for(const e of s.echoes){
  if(e.kind==='hero'||e.id!==u.id&&e.source!==u.id)continue;
  const source=w.entities.get(e.source);if(!source||source.hp<=0||source.bornAt!==e.sourceBorn)continue;
  const pair='pair/'+e.id+'/',key=pair+ref(t)+'/',other=u.id===e.source?e.id:e.source;
  if((s.clocks[key+other]??0)>w.time&&ready(w,pair+'ready')&&t.hp>0){use(w,pair+'ready',3);unityDerived(w,'B06',source,t,unityNativeRound(w,source,t)*value(w,'B06','roundPct')*.01*amp(w));}
  use(w,key+u.id,2);
 }
}

export function collectPhrase(w:World,phrase:number|undefined,t:Entity,amount:number){
 if(phrase===undefined)return;
 const p=w.expedition.unity?.phrases.find(p=>p.id===phrase);
 if(p&&t.id===p.target&&t.bornAt===p.generation){p.amount+=amount;p.point={x:t.x,z:t.z};}
}
export function finishPhrases(w:World){
 const s=w.expedition.unity!;
 s.spells=s.spells.filter(p=>{
  if(p.end>w.time)return true;
  const u=w.entities.get(p.source);if(!u||u.bornAt!==p.born)return false;
  if(p.guard){for(const [id,amount] of Object.entries(p.received)){const t=w.entities.get(Number(id));if(t&&t.hp>0)guardTail(w,u,t,amount);}}
  else if(p.main!==undefined){const t=w.entities.get(p.main);if(t)tail(w,u,t,p.amount);}return false;
 });
 if(!s.phrases.length)return;
 const airborne=new Set(w.weaponFlights.map(p=>p.source.unityShot?.phrase));
 s.phrases=s.phrases.filter(p=>{
  if(airborne.has(p.id))return true;
  if(p.amount>0)for(const v of nearby(w,p.point,value(w,'O02','echoRadius')))if(v.id!==p.target){
   const before=v.hp+(v.shield??0);w.hit(v,p.amount*value(w,'O02','splashPct')*.01,[],1,'terran',0,0,p.source,false,false,0,false,false,false,{derived:true});
   receipt(w,'O02',{...p.point,id:p.source},v,before-v.hp-(v.shield??0));}
  return false;
 });
}

export function unityGuarded(w:World,source:number,target:Entity,amount:number){
 const p=w.expedition.unity?.spells.find(p=>p.source===source&&p.guard&&p.until>=w.time);
 if(p&&amount>0)p.received[target.id]=(p.received[target.id]??0)+amount;
}
