import type {World} from '../world';
import type {Entity} from '../types';
import {body,cool,emit,member,param,rank,ready,ref} from './plague-state';
import {distance,enemy,grant,list,power,reference,spread} from './plague-ledger';
import {swarmFormal} from './zerg-swarm-state';
import {restoreLife} from './evolution-combat';
export function larvalHit(w:World,u:Entity,t:Entity){
 const s=w.expedition.plague!,child=s.larvae[u.id];if(!child||child.next>s.tick)return;
 child.next=s.tick+120;const key='larval/'+child.slot;
 grant(w,u,t,'O03','larval',undefined,child.power*param(s,'O03','tickA'),3,child.power,key);
 grant(w,u,t,'O03','larval-etch','armor',param(s,'O03','armorLoss'),3,child.power,key);
}
export function tickPlagueOrange(w:World){
 const s=w.expedition.plague!;
 for(const l of [...s.leases]){
  const present=list(s,l.target.id).some(e=>e.id===l.entry);
  if(s.tick<l.end&&present)continue;
  s.leases.splice(s.leases.indexOf(l),1);
  const u=body(w,l.source),key=l.member+'/'+l.stat,receipt=key+'/'+l.target.id+'/'+l.target.born;
  if(!u||(!l.paidDeath&&s.tick<l.end)||!rank(s,'O02')||s.retained[receipt]||!ready(s,'retain/'+key))continue;
  const permanent=s.permanent[l.member]??={},prior=permanent[l.stat]??0;
  const amount=Math.min(param(s,'O02','runCap')-prior,param(s,'O02','perEntryCap'),l.amount/l.reference*param(s,'O02','retain'));
  if(amount>0){permanent[l.stat]=prior+amount;s.retained[receipt]=l.target.id;cool(s,'retain/'+key,6);emit(s,'O02','gene-lacquer',u,u,'borrow',amount);}
 }
 if(s.tick%60===0)for(const [key,id] of Object.entries(s.retained))if(!w.entities.has(id)&&!s.leases.some(l=>l.target.id===id))delete s.retained[key];
 if(rank(s,'O01')){
  let queen=s.queen===undefined?undefined:w.entities.get(s.queen);
  if(!queen&&(s.queenDead===undefined||s.queenPaid&&s.queenDead!==w.stage)){queen=w.addUnit('roach','terran',w.anchor.x-1.5,w.anchor.z-1.5);queen.rank=5;queen.modelKey='queen';queen.temporary=true;queen.plagueQueen=true;queen.plagueHeroRank=rank(s,'O01');delete s.queenPaid;delete s.queenDead;s.queen=queen.id;w.refreshStats(queen,true);s.lastStage=0;cool(s,'queenPulse',param(s,'O01','period'));emit(s,'O01','queen-jelly',queen,queen,'hatch');}
  if(queen&&queen.hp>0){
   const stage=rank(s,'O01');if(s.lastStage!==stage){queen.plagueHeroRank=stage;const ratio=queen.hp/queen.maxHp;w.refreshStats(queen);queen.hp=queen.maxHp*ratio;s.lastStage=stage;}
   if(ready(s,'queenPulse')){
    const hosts=Object.keys(s.hosts).map(Number).map(id=>w.entities.get(id)).filter(enemy).filter(t=>distance(t,queen!)<=param(s,'O01','radius')).sort((a,b)=>distance(a,queen!)-distance(b,queen!)||a.id-b.id);
    const t=hosts[0];
    if(t){
     const items=list(s,t.id);
     const entries=[items.filter(e=>!e.stat&&e.next<=e.end).sort((a,b)=>b.amount*b.scale*(1+Math.floor((b.end-b.next)/60))-a.amount*a.scale*(1+Math.floor((a.end-a.next)/60))||a.id-b.id)[0],items.filter(e=>e.stat).sort((a,b)=>b.amount*b.scale-a.amount*a.scale||a.id-b.id)[0]].filter(e=>e);
     const chosen=new Set<number>(),limit=param(s,'O01','targets'),radius=param(s,'O01','radius'),fraction=param(s,'O01','fraction');
     for(let pass=0;pass<limit&&chosen.size<limit;pass++){
      const before=chosen.size;
      for(const e of entries)if(chosen.size<limit)spread(w,t,e,'O01',radius*2,1,fraction,1,to=>!chosen.has(to.id)&&chosen.size<limit&&distance(to,queen!)<=radius,e.end,to=>chosen.add(to.id));
      if(before===chosen.size)break;
     }
     for(const e of entries)spread(w,t,e,'O01',radius*2,limit,fraction,1,to=>chosen.has(to.id),e.end);
     if(chosen.size)emit(s,'O01','queen-jelly',queen,queen,'aura',chosen.size,undefined,radius);
    }
    cool(s,'queenPulse',param(s,'O01','period'));
   }
   if(s.tick%60===0 ){s.sharedLoans={};for(const u of w.allies())if(swarmFormal(w,u)||u.heroId){
    const loan=s.sharedLoans[u.id]??={};for(const l of s.leases){if(!body(w,l.source)||l.end<=s.tick)continue;loan[l.stat]=Math.min(reference(u,l.stat)*.05,(loan[l.stat]??0)+l.amount*param(s,'O01','copyShare'));}
    const gain=restoreLife(w,u,s.share*param(s,'O01','copyShare'),queen,true,u.maxHp*param(s,'O01','healCapHPerSecond'));if(gain)emit(s,'O01','queen-gift',queen,u,'heal',gain);}s.share=0;}
  }else if(queen){s.queenDead=w.stage;delete s.queen;s.share=0;s.sharedLoans={};}
 }
 for(const [id,child] of Object.entries(s.larvae))if(child.until<=s.tick){const u=w.entities.get(+id);if(u&&u.hp>0)w.expireUnit(u);delete s.larvae[+id];}
 if(!rank(s,'O03'))return;
 if(s.cd.brood===undefined)cool(s,'brood',param(s,'O03','period'));if(!ready(s,'brood'))return;
 cool(s,'brood',param(s,'O03','period'));
 const allies=w.allies().filter(u=>swarmFormal(w,u));if(!allies.length)return;
 const budgets=allies.filter(u=>u.weaponDamage>0).map(u=>power(w,u)).sort((a,b)=>a-b);
 const slots=new Set(Object.values(s.larvae).map(c=>c.slot));
 for(let j=0;j<param(s,'O03','batch')&&slots.size<param(s,'O03','capacity');j++){
  let slot=0;while(slots.has(slot))slot++;slots.add(slot);
  const angle=(slot%2?1:-1)*(1+slot*.13),u=w.addUnit('zerg_broodling','terran',w.anchor.x+Math.sin(angle)*2,w.anchor.z+Math.cos(angle)*2);
  u.rank=5;w.refreshStats(u,true);const median=budgets.length?(budgets[(budgets.length-1)>>1]+budgets[budgets.length>>1])/2:power(w,u);

  u.temporary=true;u.plagueLarva=true;u.maxHp=u.hp=u.maxHp*param(s,'O03','hpShare');u.weaponDamage*=param(s,'O03','weaponShare');
  s.larvae[u.id]={slot,until:s.tick+480,power:median,next:0,spread:0,flip:false};emit(s,'O03','larval',u,u,'hatch');
 }
}

export function revivePlagueQueen(w:World){
 const s=w.expedition.plague;
 if(!s||!rank(s,'O01')||s.queenDead===undefined||s.queenPaid||w.phase!=='reward')return false;
 const price=w.revivalCost(rank(s,'O01'));
 if(w.wallet.minerals<price.minerals||w.wallet.gas<price.gas)return false;
 w.wallet.minerals-=price.minerals;w.wallet.gas-=price.gas;w.economyTotals.purchases.minerals+=price.minerals;w.economyTotals.purchases.gas+=price.gas;s.queenPaid=true;w.changed();return true;
}
