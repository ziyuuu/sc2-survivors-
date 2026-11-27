import {cue,site,type FxSite,type PsiPhase} from './psionic-presentation';
import type {World} from '../world';
import type {Entity,Point} from '../types';
import {isExperience} from '../zerg-encounters';
import type {PsionicShort} from '../../data/protoss-psionic';
import {localCrystal,member,param,rank,roll,type PsionicAction} from './psionic-state';
import {restoreLife} from './evolution-combat';

export const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export const pos=(a:Point)=>({x:a.x,z:a.z});
export const formal=(u:Entity)=>u.team==='player'&&u.race==='protoss'&&!u.temporary&&!u.summonKind&&!u.mission&&!u.encounter;
export const eligible=(w:World,u:Entity)=>u.hp>0&&u.team==='enemy'&&!u.heldBy&&!u.mission&&!isExperience(u)&&w.visibleTo(u,'terran');
export const budget=(w:World,u:Entity)=>u.weaponDamage>0?u.weaponDamage*(u.unitType==='mothership'?4:u.unitType==='zealot'?2:1):13*w.growth(u).damage;
export function nearby(w:World,center:Point,radius:number){
 const out:Entity[]=[];w.hash.query(center,radius+.01,b=>{const t=w.entities.get(b.id);if(t&&eligible(w,t)&&dist(center,t)<=radius+1e-8)out.push(t);});
 return out.sort((a,b)=>dist(center,a)-dist(center,b)||a.id-b.id);
}
export function log(w:World,id:string,source:number,target:number,amount:number,point?:Point,hits?:number,phase:PsiPhase|'silent'='receipt'){
 const s=w.expedition.psionic;if(!s)return;
 const a=w.entities.get(source),b=w.entities.get(target);
 if(phase!=='silent'&&a&&b&&(amount>0||id==='G02')&&s.ranks[('PSI-'+id) as keyof typeof s.ranks])cue(w,id as PsionicShort,phase,site(a),site(b),amount);
 s.log.push({id,at:w.time,source,target,amount,...(point?{point:pos(point)}:{}),...(hits===undefined?{}:{hits})});if(s.log.length>96)s.log.splice(0,32);
}
export function shield(w:World,u:Entity,amount:number,id:string,source=u){
 if(!u.maxShield||amount<=0||u.hp<=0)return 0;
 if(id!=='natural')amount*=matured(w,source);
 const before=u.shield??0,add=Math.min(Math.max(0,u.maxShield-before),amount);
 u.shield=before+add;
 if(id==='natural'&&add>0&&rank(w,'W04')&&(before===0||w.tick%12===u.id%12))cue(w,'W04','heal',site(u),site(u),add);
 const extra=(amount-add)*param(w,'G05','spillKeepPct')/100;
 if(extra){
  const m=member(u);m.extraShield+=extra;
  if(w.time>=(m.clocks.overflowSample??0)){log(w,'G05',u.id,u.id,m.extraShield);m.clocks.overflowSample=w.time+1;}
 }
 if(add+extra>.01&&id!=='natural')log(w,id,source.id,u.id,add+extra,undefined,undefined,'heal');
 return add+extra;
}
export function energize(w:World,u:Entity,amount:number){
 if(!u.maxEnergy)return;
 const given=Math.min(amount,Math.max(0,u.maxEnergy-u.energy));u.energy+=given;
 if(rank(w,'B09')){const m=member(u);m.overflow=Math.min(10,m.overflow+amount-given);}
}
export function payBlood(w:World,u:Entity,pct:number,id:PsionicShort){
 const m=member(u),protectedNow=(u.shield??0)+m.extraShield+(w.expedition.psionic?.pool??0)>0;
 const paid=Math.min(Math.max(0,u.hp-(protectedNow&&rank(w,'G02')?1:0)),u.maxHp*pct/100);
 if(rank(w,'N08')){const old=m.crystals;m.crystals=Math.min(u.maxHp*.2,m.crystals+paid*param(w,'N08','paidPct')/100);if(m.crystals>old)cue(w,'N08','paid',site(u),site(u),m.crystals-old);}
 if(paid>=u.hp&&u.hp>0)w.expireUnit(u);else u.hp-=paid;
 log(w,id,u.id,u.id,paid,undefined,undefined,'paid');return paid;
}
export function prepared(w:World,u:Entity){
 const s=w.expedition.psionic;if(!s||!formal(u))return 1;
 const m=member(u);
 return 1+((u.shield??0)+m.extraShield+s.pool>0?param(w,'W04','armedBonusPct')/100:0);
}
export const matured=(w:World,u:Entity)=>1+Math.floor((Math.sqrt(1+4*(u.psi?.count??0)/6)-1)/2)*param(w,'O03','bonusPerLevelPct')/100;
export function power(w:World,u:Entity,canPay=true){
 const c=localCrystal(w);
 const m=member(u);
 if(canPay&&rank(w,'G02')&&w.time+1e-8>=(m.clocks.blood??0)&&u.hp>0){m.clocks.blood=w.time+1;payBlood(w,u,4,'G02');}
 return matured(w,u)+param(w,'N01','powerPct')/100+(c&&dist(c,u)<=param(w,'G01','radius')?param(w,'G01','bonusPct')/100:0)+(m.clocks.blood>w.time?param(w,'G02','bonusPct')/100:0);
}
function firstReceipt(history:string[],key:string){
 if(history.includes(key))return false;
 if(history.length>=192)history.shift();
 history.push(key);return true;
}
export function creditEffect(w:World,u:Entity,t:Entity,key:string){
 if(!rank(w,'O03'))return;
 const m=member(u);
 if(firstReceipt(m.credited??=[],key)){m.count++;log(w,'O03',u.id,t.id,m.count,undefined,undefined,'silent');const level=(n:number)=>Math.floor((Math.sqrt(1+4*n/6)-1)/2);if(level(m.count)>level(m.count-1))cue(w,'O03','advance',site(u),site(u),level(m.count));}
}
const secondaries=new Set<PsionicShort>(['G04','B01','N02','N06','N07','N09']);
export function attack(w:World,u:Entity,t:Entity,id:PsionicShort,amount:number,area=false,ignoreArmor=false,root='',returning=false,frozenPower?:number,origin?:FxSite,phase:PsiPhase='hit'){
 if(!eligible(w,t)||amount<=0)return false;
 const value=amount*(frozenPower??power(w,u,!secondaries.has(id)&&!returning))*(1+(area&&(t.psiEnemy?.mark??0)>w.time?(t.psiEnemy?.markRank??0)/100:0));
 const before=t.hp+(t.shield??0);
 w.hit(t,value,[],1,'terran',0,ignoreArmor?1:0,u.id,false,false,0,false,false,false,{direct:true,derived:true});
 const actual=Math.max(0,before-t.hp-(t.shield??0));
 if(actual){creditEffect(w,u,t,(root||'pulse:'+w.tick)+':'+id);log(w,id,u.id,t.id,actual,undefined,undefined,'silent');cue(w,id,returning?'return':phase,origin??site(u),site(t),actual,u.id+':'+root);}
 return actual>0;
}
export function schedule(w:World,kind:PsionicAction['kind'],u:Entity,t:Point,at:number,amount:number,radius:number,card?:PsionicShort,target=0){
 const s=w.expedition.psionic!,sequence=s.serial=(s.serial??0)+1;
 const a:PsionicAction={kind,sequence,from:pos(u),source:u.id,target,at,amount,radius,card,...pos(t)};w.expedition.psionic!.actions.push(a);return a;
}
export function allies(w:World){return w.allies().filter(u=>u.hp>0&&formal(u));}
export function nearestOther(w:World,u:Entity){return allies(w).filter(v=>v.id!==u.id&&v.weaponDamage>0).sort((a,b)=>dist(a,u)-dist(b,u)||a.id-b.id)[0];}
export function landed(w:World,u:Entity,t:Entity,a:number,root:string){
 const s=w.expedition.psionic!,m=member(u);
 if(!firstReceipt(m.settled??=[],root))return;m.lastRoot=root;
 if(rank(w,'N01')&&w.time>=(m.clocks.refund??0)){shield(w,u,(u.maxShield??0)*param(w,'N01','restoreSPct')/100,'N01');m.clocks.refund=w.time+1;}
 if(rank(w,'N05')){const ghost=[...w.entities.values()].filter(v=>v.psi?.spirit&&v.psi.spirit.until>w.time&&v.id!==u.id).sort((a,b)=>a.psi!.spirit!.until-b.psi!.spirit!.until||a.id-b.id)[0];
  if(ghost?.psi?.spirit&&++ghost.psi.spirit.charge>=param(w,'N05','hitsRequired')){delete ghost.psi.spirit;ghost.hp=ghost.maxHp*param(w,'N05','reviveHPct')/100;ghost.shield=(ghost.maxShield??0)*param(w,'N05','reviveSPct')/100;ghost.deadAt=null;ghost.heldBy=undefined;w.visual('hero-revive',ghost);log(w,'N05',u.id,ghost.id,ghost.hp);}}
 if(!s.actions.some(p=>p.kind==='mark'&&p.target===t.id)&&roll(w,param(w,'G04','chancePct')))schedule(w,'mark',u,t,w.time+2,a*param(w,'G04','burstAPct')/100,2.5,'G04',t.id);
 if(w.time>=(m.clocks.burst??0)&&roll(w,param(w,'B01','chancePct'))){m.clocks.burst=w.time+3;schedule(w,'blast',u,t,w.time,a*param(w,'B01','burstAPct')/100,2.8,'B01');payBlood(w,u,10,'B01');}
 if(rank(w,'B07')&&w.time>=(s.clocks.pull??0)){
  const targets=nearby(w,t,3).filter(v=>!v.enemyTier).reverse().slice(0,param(w,'B07','maxTargets'));
  for(const v of targets){const d=dist(v,t);if(d<.001)continue;const fraction=Math.min(1,param(w,'B07','pull')/d),p={x:v.x+(t.x-v.x)*fraction,z:v.z+(t.z-v.z)*fraction};if(v.flying||!w.terrain||w.terrain.walkLine(v,p,v.unitRadius)){const from=site(v);v.x=p.x;v.z=p.z;log(w,'B07',u.id,v.id,d*fraction,undefined,undefined,'silent');cue(w,'B07','pull',from,site(v),d*fraction);}}s.clocks.pull=w.time+4;
 }
 if(rank(w,'N07')){s.impacts=s.impacts.filter(p=>w.time-p.time<=1);const closest=s.impacts.filter(p=>p.source!==u.id&&dist(p.point,t)<=2).sort((a,b)=>dist(a.point,t)-dist(b.point,t)||b.time-a.time||a.source-b.source)[0];const i=closest?s.impacts.indexOf(closest):-1;
  if(i>=0&&w.time>=(s.clocks.overlap??0)){const p=s.impacts.splice(i,1)[0];cue(w,'N07','cast',site(p.point),site(t),a);s.clocks.overlap=w.time+2;schedule(w,'blast',u,{x:(p.point.x+t.x)/2,z:(p.point.z+t.z)/2},w.time,(a+p.amount)/2*param(w,'N07','burstAPct')/100,2.2,'N07');}
  else s.impacts.push({source:u.id,point:pos(t),time:w.time,amount:a});}
}
export function rangeReturn(w:World,u:Entity,t:Entity,root:string){
 if(!rank(w,'G07')||t.team!=='enemy'||t.mission||isExperience(t)||!formal(u))return;
 const m=member(u);m.rangeHits=(m.rangeHits??[]).filter(r=>r.at+12>=w.time);
 let row=m.rangeHits.find(r=>r.root===root);
 if(!row){row={root,ids:[],at:w.time,returned:false};m.rangeHits.push(row);}
 if(row.returned||row.ids.includes(t.id))return;
 if(row.ids.length<2)row.ids.push(t.id);
 if(row.ids.length<2||w.time<(m.clocks.returnEnergy??0))return;
 const receiver=allies(w).filter(v=>v.maxEnergy&&dist(u,v)<=6).sort((a,b)=>a.energy/a.maxEnergy-b.energy/b.maxEnergy||a.id-b.id)[0];
 if(receiver){const before=receiver.energy;energize(w,receiver,param(w,'G07','energy'));row.returned=true;m.clocks.returnEnergy=w.time+3;log(w,'G07',u.id,receiver.id,receiver.energy-before,undefined,undefined,'silent');if(receiver.energy>before)for(const id of row.ids){const hit=w.entities.get(id);if(hit)cue(w,'G07','return',site(hit),site(receiver),receiver.energy-before,root);}}
}
export function nativeHit(w:World,u:Entity,t:Entity,a:number,spell=false,root=''){
 const s=w.expedition.psionic;if(!s||!formal(u)&&!u.psi?.quantum||t.team!=='enemy'||t.mission||isExperience(t))return;
 const m=member(u),melee=(u.unitType==='dark_templar'||u.unitType==='zealot'||u.attackRange<2.5),hitIds=new Set<number>([t.id]);
 const sequence=root.startsWith('weapon:')?Number(root.slice(7)):u.shotSequence;
 if(!spell&&m.lastRound===sequence)return;
 if(!spell&&rank(w,'W04')&&m.charge>1)log(w,'W04',u.id,t.id,a-a/m.charge);
 const strike=(v:Entity,id:PsionicShort,pct:number,area=false,origin?:FxSite,phase:PsiPhase='hit')=>{if(attack(w,u,v,id,a*pct/100,area,false,root||'weapon:'+u.shotSequence,false,undefined,origin,phase)){hitIds.add(v.id);return true;}return false;};
 if(w.time>=(s.clocks.convert??0)&&!s.actions.some(p=>p.kind==='conversion'&&p.target===t.id)&&roll(w,param(w,'P03','chancePct'))){
  s.clocks.convert=w.time+6;schedule(w,'conversion',u,t,w.time+.8,a*param(w,'P03','burstAPct')/100,3,'P03',t.id);
  if(!t.enemyTier)t.stoppedUntil=Math.max(t.stoppedUntil??0,w.time+.8);
 }
 let psi=spell;
 if(spell)creditEffect(w,u,t,root+':native');
 if(spell&&rank(w,'W03')){log(w,'W03',u.id,t.id,param(w,'W03','durationS'));const e=t.psiEnemy??={};e.mark=w.time+param(w,'W03','durationS');e.markRank=param(w,'W03','vulnerablePct');}
 if(!spell){
  m.lastRound=sequence;m.rounds++;m.focus=m.lastTarget===t.id?m.focus+1:1;m.lastTarget=t.id;
  const kind=melee?'W01':'W02',quantum=!!u.psi?.quantum;
  if(rank(w,kind)||quantum){const proc=quantum||roll(w,param(w,kind,'chancePct')*(1+param(w,'N01','rangeFreqPct')/100)),planes=(v:Entity)=>w.targetAllowed(u,v);
   if(proc&&melee){let v:Entity|undefined=t,n=quantum?40:param(w,'W01','headAPct');const seen=new Set<number>();let origin=site(u);
    for(let i=0;v&&i<=param(w,quantum?'O01':'W01','extraJumps');i++){seen.add(v.id);psi=strike(v,quantum?'O01':kind,n,true,origin,'chain')||psi;origin=site(v);v=nearby(w,v,3*(1+param(w,'N01','rangeFreqPct')/100)).find(e=>!seen.has(e.id)&&planes(e));n*=.75;}}
   else if(proc){const radius=param(w,'W02','radius')*(1+(param(w,'N04','remoteAreaPct')+param(w,'N01','rangeFreqPct'))/100);cue(w,'W02','center',site(u),site(t),0,u.id+':'+root,radius);if(rank(w,'N04'))cue(w,'N04','center',site(u),site(t),0,u.id+':'+root,radius);for(const v of nearby(w,t,radius).filter(planes))psi=strike(v,kind,param(w,kind,'splashAPct'),true)||psi;}
   else psi=strike(t,kind,10)||psi;
  }
  if(quantum){
   const dir=Math.atan2(t.z-u.z,t.x-u.x);
   for(const v of nearby(w,u,u.unitRadius+t.unitRadius+1).filter(v=>!v.flying&&v.id!==t.id&&Math.cos(Math.atan2(v.z-u.z,v.x-u.x)-dir)>=Math.SQRT1_2))psi=strike(v,'O01',100,true)||psi;
   if(psi&&w.time>=(s.clocks.quantumPulse??0)){s.clocks.quantumPulse=w.time+4;for(const v of allies(w))shield(w,v,(v.maxShield??0)*param(w,'O01','restoreSPct')/100,'O01',u);}
  }
  if(rank(w,'W05'))cue(w,'W05','focus',site(u),site(t),m.focus);
  if(rank(w,'W05')&&m.focus>=3){m.focus=0;psi=strike(t,'W05',param(w,'W05','hitAPct'))||psi;}
  for(const [key,id] of [['counter','W07'],['handoff','W09'],['relay','N06']] as const)if(m.clocks[key]>w.time){delete m.clocks[key];if(id==='N06'){for(const v of nearby(w,t,2.5))psi=strike(v,id,param(w,id,'burstAPct'),true)||psi;}else psi=strike(t,id,param(w,id,'hitAPct'))||psi;}
  if(rank(w,'N04')&&melee){const dir=Math.atan2(t.z-u.z,t.x-u.x);for(const v of nearby(w,u,u.attackRange+u.unitRadius+t.unitRadius).filter(v=>v!==t&&w.targetAllowed(u,v)))if(Math.cos(Math.atan2(v.z-u.z,v.x-u.x)-dir)>=Math.SQRT1_2)psi=strike(v,'N04',param(w,'N04','cleaveAPct'),false)||psi;}
  if(rank(w,'O03')&&m.rounds%4===0)psi=strike(t,'O03',25)||psi;
  if(rank(w,'G08')){const e=t.psiEnemy??={},p=e.pole;if(p&&p.id!==u.id&&p.melee!==melee&&p.at+3>=w.time&&w.time>=(e.burstReady??0)){delete e.pole;e.burstReady=w.time+3;psi=strike(t,'G08',param(w,'G08','burstAPct'))||psi;}else e.pole={id:u.id,melee,at:w.time};}
  if(rank(w,'G09')&&w.time>=(m.clocks.cross??0)){const v=nearby(w,t,3).find(v=>v.flying!==t.flying);if(v){m.clocks.cross=w.time+4;psi=strike(v,'G09',param(w,'G09','hitAPct'),false,site(t))||psi;}}
 }
 if(rank(w,'N09')){const e=t.psiEnemy??={};e.sources=(e.sources??[]).filter(p=>p.id!==u.id&&p.at+2>=w.time);e.sources.push({id:u.id,at:w.time,amount:a});if(e.sources.length>=3&&w.time>=(e.salvoReady??0)){for(const entry of e.sources.slice(-3)){const ally=w.entities.get(entry.id);if(ally)cue(w,'N09','cast',site(ally),site(t),entry.amount);}const avg=e.sources.slice(-3).reduce((n,p)=>n+p.amount,0)/3;e.sources=[];e.salvoReady=w.time+5;psi=attack(w,u,t,'N09',avg*param(w,'N09','hitAPct')/100)||psi;}}
 if(!spell&&rank(w,'G06')&&w.time>=(m.clocks.solo??0)&&!nearby(w,t,3).some(v=>v.id!==t.id)){m.clocks.solo=w.time+3;psi=strike(t,'G06',param(w,'G06',hitIds.size===1?'noSecondaryAPct':'soloAPct'))||psi;}
 if(rank(w,'G07'))for(const id of hitIds){const v=w.entities.get(id);if(v)rangeReturn(w,u,v,root||'weapon:'+sequence);}
 if(t.hp<=0&&rank(w,'W09')){const v=nearestOther(w,u);if(v){member(v).clocks.handoff=w.time+6;cue(w,'W09','grant',site(u),site(v));}}
 if(m.crystals>0&&u.hp>0&&u.hp<u.maxHp&&w.time>=(m.clocks.withdraw??0)){const n=Math.min(u.maxHp-u.hp,m.crystals,u.maxHp*.1);restoreLife(w,u,n,u);m.crystals-=n;m.clocks.withdraw=w.time+3;log(w,'N08',u.id,u.id,n);}
 if(psi)landed(w,u,t,a,root||'weapon:'+u.shotSequence);
}
