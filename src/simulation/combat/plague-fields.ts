import type {World} from '../world';
import type {Entity,Point} from '../types';
import {body,cool,emit,param,rank,ready,ref} from './plague-state';
import {distance,enemy,grant,list,neighbors,power,leech} from './plague-ledger';
import {extend,packet} from './plague-combat';
import {swarmFormal} from './zerg-swarm-state';
function segment(p:Point,a:Point,b:Point){const x=b.x-a.x,z=b.z-a.z,f=Math.min(1,Math.max(0,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)));return Math.hypot(p.x-a.x-f*x,p.z-a.z-f*z);}
export function tickPlagueFields(w:World){
 const s=w.expedition.plague!,now=s.tick;
 s.fields=s.fields.filter(f=>f.end>now);
 if(!(now%6===0))return;
 if(rank(s,'G06')||rank(s,'B09'))for(const [id,entries] of Object.entries(s.hosts)){
  const t=w.entities.get(+id);if(!enemy(t))continue;
  const slow=entries.filter(e=>e.stat==='move').sort((a,b)=>a.end-b.end||a.id-b.id)[0];if(!slow)continue;
  const m=s.motion[t.id]??={x:t.x,z:t.z,since:now,laid:now,tail:{x:t.x,z:t.z}};
  const moving=distance(m,t)>.005;if(moving)m.laid=now;else m.since=now;m.x=t.x;m.z=t.z;
  if(rank(s,'G06')&&now-m.since>=60&&ready(s,'G06/'+id)&&!slow.slowExtended&&slow.extension<180){extend(w,t,slow,'G06');slow.slowExtended=true;cool(s,'G06/'+id,3);}
  if(rank(s,'B09')&&now-m.laid>=30&&entries.some(e=>e.stat==='armor')&&ready(s,'gel/'+id)&&s.fields.filter(f=>f.card==='B09').length<4){s.fields.push({source:slow.source,id:++s.serial,x:t.x,z:t.z,from:{x:t.x,z:t.z},card:'B09',power:slow.power,end:now+60*param(s,'B09','fieldDuration'),radius:2});cool(s,'gel/'+id,8);emit(s,'B09','coagulum',t,t,'aura',0,undefined,2);}
 }
 const fog=new Map<number,{u:Entity;n:number}[]>(),trails=new Map<number,{u:Entity;n:number}>();
 if(rank(s,'B04')||rank(s,'G04'))for(const u of w.allies()){
  if(rank(s,'G04')&&neighbors(w,u,7).filter(t=>list(s,t.id).length).length>=param(s,'G04','distinctEnemies')){if(!(s.crown[u.id]>now))emit(s,'G04',rank(s,'N01')?'rib-crown':'green-ward',u,u,'aura');s.crown[u.id]=now+120;}
  if(!rank(s,'B04')||!swarmFormal(w,u)||!(['zergling','ultralisk','aberration','baneling','broodling'].includes(u.unitType)||u.activeWeapon==='Talons'||u.unitType==='hydralisk'&&u.plagueMelee))continue;
  const r=param(s,'B04','radius'),n=power(w,u)*param(s,'B04','tickA')*(rank(s,'N01')?param(s,'N01','fog'):1);
  if(now%60===0){emit(s,'B04',rank(s,'N01')?'scarlet-mist':'miasma',u,u,'aura',n,undefined,r);if(rank(s,'N01'))emit(s,'N01','scarlet-mist',u,u,'aura',n,undefined,r);for(const t of neighbors(w,u,r)){const group=fog.get(t.id)??[];group.push({u,n});fog.set(t.id,group);}}
  if(rank(s,'N08')){
   const m=s.motion[u.id]??={x:u.x,z:u.z,tail:{x:u.x,z:u.z},laid:now,since:now};
   const d=distance(m.tail,u);if(d>5){m.tail={x:u.x,z:u.z};m.laid=now;}else if(d>=1&&now-m.laid>=24){
    const owned=s.fields.filter(f=>f.card==='N08'&&f.source.id===u.id);if(owned.length>=6)s.fields.splice(s.fields.indexOf(owned[0]),1);
    s.fields.push({id:++s.serial,source:ref(u),from:m.tail,x:u.x,z:u.z,card:'N08',radius:.65,power:n*param(s,'N08','tickFraction'),end:now+60*param(s,'N08','duration')});m.tail={x:u.x,z:u.z};m.laid=now;emit(s,'N08',rank(s,'N01')?'red-trail':'yellow-trail',u,u,'aura');
   }
  }
 }
 for(const f of s.fields){
  const u=body(w,f.source)??w.entities.get(f.source.id);
  if(!u)continue;
  if(f.card==='N08'){if(now%60)continue;for(const t of neighbors(w,f,distance(f,f.from)+1.5))if(!t.flying&&segment(t,f.from,f)<=f.radius+t.unitRadius&&f.power>(trails.get(t.id)?.n??0))trails.set(t.id,{u,n:f.power});}
  else for(const t of neighbors(w,f,f.radius))if(!t.flying&&ready(s,'field/'+f.id+'/'+t.id)){const acid=f.card==='G09';grant(w,u,t,f.card,acid?'shell-acid':'coagulum',acid?'armor':'move',param(s,f.card,acid?'armorLoss':'moveLoss'),acid?4:1,f.power);cool(s,'field/'+f.id+'/'+t.id,.5);}
 }
 for(const id of new Set([...fog.keys(),...trails.keys()])){
  const t=w.entities.get(id);if(!enemy(t))continue;
  const cover=(fog.get(id)??[]).sort((a,b)=>b.n-a.n||a.u.id-b.u.id),trail=trails.get(id);
  const total=(cover[0]?.n??0)+(cover[1]?.n??0)*.25;
  if(trail&&trail.n>total){const lost=packet(w,t,trail.n,trail.u.id,true,true);leech(w,trail.u,t,lost,true);emit(s,'N08',rank(s,'N01')?'red-trail':'yellow-trail',trail.u,t,'tick',lost);}
  else if(total){const lost=packet(w,t,total,cover[0].u.id,true,true);leech(w,cover[0].u,t,lost*cover[0].n/total,true);if(cover[1])leech(w,cover[1].u,t,lost*.25*cover[1].n/total,true);emit(s,'B04',rank(s,'N01')?'scarlet-mist':'miasma',cover[0].u,t,'tick',lost);}
 }
}
