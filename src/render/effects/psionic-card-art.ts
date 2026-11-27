import type {Entity,Point} from '../../simulation/types';
import type {World} from '../../simulation/world';
import {cues,type FxSite,type PsiCue} from '../../simulation/combat/psionic-presentation';
import {localCrystal,param,rank} from '../../simulation/combat/psionic-state';
import {mix,plus,PsiInk,type V} from './psionic-ribbons';
import {drawHand} from './psionic-hand';
import type {PsionicShort} from '../../data/protoss-psionic';
const blue=0x68a8ff,cyan=0x87e4ff,violet=0xb182ff,red=0xef6384,gold=0xffde88,green=0x70edb4,white=0xd5eeff;
const TAU=2*Math.PI;
type Ground=(p:Point)=>number;
const at=(p:FxSite,g:Ground):V=>[p.x,(p.lift>5?0:g(p))+p.lift,p.z];
const orbit=(p:V,angle:number,d:number,h=0)=>plus(p,d*Math.cos(angle),h,d*Math.sin(angle));
const pos=(e:Entity,g:Ground):V=>[e.x,e.flying?6.15:g(e)+Math.max(.47,e.unitRadius*1.3),e.z];
function sliver(k:PsiInk,p:V,a:number,length:number,width:number,c:number,alpha:number,lean=.35){
 k.stroke([orbit(p,a,-length*.5),orbit(p,a+.65,width,lean),orbit(p,a,length*.5),orbit(p,a-.65,-width,lean*.45),orbit(p,a,-length*.5)],.044,c,alpha);
}
export type ShotMount=(receipt:PsiCue)=>V|undefined;
export function drawReceipt(k:PsiInk,e:PsiCue,age:number,level:number,g:Ground,low:boolean,mount?:ShotMount){
 const life=e.phase==='advance'?.56:e.card==='B08'?.46:e.phase==='chain'||e.phase==='return'?.27:.36;
 const t=age/life;if(t<0||t>=1)return false;
 const a=mount?.(e)??at(e.from,g),b=at(e.to,g),angle=Math.atan2(b[2]-a[2],b[0]-a[0]),fade=Math.min(1,(1-t)*2.5),z=.038+.009*level;
 const stroke=(p:V[],col:number,w=z)=>k.stroke(p,w,col,fade);
 const arc=(p:V,r:number,start:number,sweep:number,col:number,w=z,h=0)=>k.arc(p,r,start,sweep,w,col,fade,h);
 const ray=(p:V,q:V,col:number,width=z,bend=.14)=>k.spark(p,q,width,col,fade,bend,e.serial);
 const chips=(p:V,n:number,r:number,col:number,h=.15)=>{for(let i=0;i<n;i++){const v=i*TAU/n+angle;const head=orbit(p,v,r*(.2+.8*t),h*Math.sin(t*Math.PI));stroke([orbit(head,v,-.23),orbit(head,v+.8,.12,.08),orbit(head,v,.19)],col);}};
 const pen=(p:V,r:number,col:number)=>{stroke([plus(p,-r*.5,-r*.4),p,plus(p,r*.55,r*.52)],col,z*1.3);};
 switch(e.card){
 case 'W01':case 'O01':
  if(e.phase==='wound'){for(let j=-1;j<=1;j++){const q=orbit(b,angle+j*.62,.17+.68*Math.sin(Math.PI*t),.26*t);sliver(k,q,angle+j*.4,.35,.08,cyan,fade);}break;}
  if(e.phase==='heal'){ray(a,b,cyan,z,.27);arc(b,.5,angle,1.8,cyan);break;}
  if(e.phase==='receipt'){if(e.card==='O01')chips(b,5,.48,cyan,.8);break;}
  if(e.phase==='chain')ray(a,b,e.card==='O01'?cyan:blue,z*1.3,.23);pen(b,.53,white);break;
 case 'W02': if(e.phase==='center')chips(b,4,e.radius,blue);else pen(b,.28,cyan);break;
 case 'W03':for(let i=0;i<3;i++)arc(b,.47-.12*Math.sin(t*Math.PI),i*TAU/3,.75,violet);break;
 case 'W04':if(e.phase==='heal'){for(const side of [-1,1])stroke([plus(b,.32*side,-.24),plus(b,.45*side,.14),plus(b,.19*side,.47)],cyan);}else ray(plus(a,-.35,.36),orbit(a,angle,.55),cyan);break;
 case 'W05':if(e.phase==='focus'){for(let i=0;i<Math.min(3,e.amount);i++)sliver(k,orbit(b,i*TAU/3,.63-.22*t),i*TAU/3, .43,.14,blue,fade);}else ray(orbit(b,angle,-.72),orbit(b,angle,.51),white,z*1.4,.02);break;
 case 'W06':for(const s of [-1,1])ray(plus(b,s*.46,1.28,-.15),mix(plus(b,s*.46,1.28),b,t),violet,z,.18);break;
 case 'W07':stroke([plus(a,-.22,.35),orbit(a,angle,.55,.28),mix(a,b,Math.min(1,t*2)),b],cyan);break;
 case 'W08':for(const side of [-1,1])stroke([plus(b,side*.28,-.25,-1.14+t*.4),plus(b,side*.28,-.11,-.38),plus(b,side*.1,.38)],cyan);break;
 case 'W09':case 'G07':case 'N06':{const head=mix(a,b,t),col=e.card==='G07'?0x659eff:e.card==='W09'?cyan:violet;
  if(e.phase==='hit'&&e.card==='N06'){chips(b,3,1.28,col);break;}
  ray(mix(a,b,Math.max(0,t-.32)),head,col,z*1.5,.05);sliver(k,head,angle+(e.card==='N06'?Math.PI*.5:t),.48,.17,col,fade);break;}
 case 'G01':if(e.phase==='grant')chips(b,6,.75,cyan,.5);else arc(b,.45+.35*t,angle,3,cyan);break;
 case 'G02':if(e.amount>0)ray(plus(a,.06,.08),orbit(a,angle,.48,.36),red);arc(a,.48,angle+t*2.5,3.8,violet,z,.22);break;
 case 'G03':{const p=mix(plus(b,-.13,.87),b,t);stroke([plus(p,0,.23),p,plus(p,.08,.07)],green,z*1.6);break;}
 case 'G04':if(e.phase==='pulse')chips(b,low?5:8,Math.max(1,e.radius),violet,.5);else pen(b,.55,blue);break;
 case 'G05':for(let i=0;i<3;i++)arc(b,.53+i*.14+(e.phase==='guard'?-t:t)*.10,angle+i*.35,2.1,cyan,z*.75);break;
 case 'G06':ray(a,b,blue,z,.055);stroke([plus(b,0,-.4),plus(b,0,.77*(1-t)+.18)],white,z*1.4);break;
 case 'G08':for(const s of [-1,1])stroke([plus(b,s*(.8-.46*t),.23),plus(b,s*.22,0),plus(b,s*(.8-.46*t),-.23)],s>0?violet:cyan);break;
 case 'G09':sliver(k,a,angle+.7,.7,.23,cyan,fade,.32);ray(a,b,white,z,.02);break;
 case 'B01':if(e.phase==='paid')arc(a,.45,angle,3.4,red,z,.25);else if(e.phase==='pulse')chips(b,low?5:9,e.radius,violet,.48);break;
 case 'B02':for(const s of [-1,1])arc(plus(b,.34*(1-t),0,.13),.47,angle+s*1.6,1.6,blue,z,.76);break;
 case 'B03':if(e.phase==='pulse')for(let i=0;i<(low?4:7);i++)arc(orbit(b,i*1.05,t*.75,.18),.45+t*.5,i,.9,cyan,z*1.6,.4*(1-t));break;
 case 'B04':stroke([plus(a,-.56,.31,-.2),plus(a,-.38,.62,-.34),plus(a,-.20,.52),a],violet);ray(b,mix(b,a,t),blue,z*.8,.29);break;
 case 'B05':for(const s of [-1,1])stroke([plus(b,s*.4,-.15),plus(b,s*.56,.46),plus(b,s*.35,.61)],cyan,z*1.3);break;
 case 'B06':if(e.phase==='pulse')arc(b,Math.max(.13,e.radius*t),0,TAU,white,z*1.7);break;
 case 'B07':ray(a,b,cyan,z*1.2,.42*(1-t));pen(b,.32,blue);break;
 case 'B08':if(e.phase==='pulse'){const s=e.serial%2?1:-1;arc(plus(b,.26*s,.04),.25+t*e.radius*.8,s*1.6,s*2.5,violet,z*1.3);};break;
 case 'B09':for(let i=0;i<4;i++)stroke([orbit(b,i*TAU/4,.55*(1-t)),plus(b,0,.33*(1-t))],cyan);break;
 case 'P01':if(e.phase==='center')for(let i=0;i<(low?4:7);i++){const v=i*TAU/7;stroke([orbit(b,v+t*.7,e.radius*(1-t)),orbit(b,v+.9,e.radius*(1-t)*.48,.14),b],i%2?violet:0x7052cd,z*1.55);}else pen(b,.27,violet);break;
 case 'P02':for(const s of [-1,1])stroke([plus(a,0,.46),plus(a,s*.3,.91+t*.13),plus(a,s*.52,.67)],s<0?red:violet);break;
 case 'P03':if(e.phase==='heal')ray(a,b,green,z,.19);else if(e.phase==='pulse')chips(b,6,1.45,cyan,.56);else sliver(k,b,angle,.68,.28,violet,fade,.35);break;
 case 'P04':if(e.phase==='hit')stroke([plus(b,-.43,.46,-.18),b,plus(b,.39,-.18,.21)],white,z*1.65);break;
 case 'P05':if(e.phase==='hit')ray(plus(b,.09,1.02),plus(b,0,-.23),violet,z*1.7,.07);break;
 case 'P06':ray(a,b,e.phase==='return'?violet:cyan,z*1.4,e.phase==='return'?.27:.2);pen(b,.31,white);break;
 case 'N01':arc(a,.44,angle+.8,5.2,cyan,z,.42);if(e.phase==='heal')ray(orbit(a,angle,.86,.42),a,cyan,z*.85,.07);break;
 case 'N02':if(e.phase==='heal'){sliver(k,mix(a,b,t),angle,.53,.14,cyan,fade);ray(mix(a,b,Math.max(0,t-.24)),mix(a,b,t),green);}else if(e.phase==='pulse')arc(b,e.radius*t,0,TAU,violet,z*1.4);break;
 case 'N03':if(e.phase==='guard')arc(b,.55,angle,1.8,white);if(e.phase==='pulse')chips(b,3,e.radius,blue,.7);break;
 case 'N04':if(e.phase==='center'){for(let i=0;i<8;i++)arc(b,e.radius,i*TAU/8,.24,cyan);break;}arc(a,1.15,angle-.78,1.57*Math.min(1,t*3),white,z,.13);pen(b,.47,cyan);break;
 case 'N05':for(let i=0;i<3;i++)arc(plus(b,0,t*1.55),.57,i*TAU/3,1.28,green,z*1.3);break;
 case 'N07':if(e.phase==='cast'){const mid=mix(a,b,.5);for(const s of [-1,1])stroke([a,plus(mid,0,s*.3*(1-t)),b],violet);}else if(e.phase==='pulse')sliver(k,b,angle,1.6,.33,white,fade);break;
 case 'N08':if(e.phase==='paid'){ray(plus(b,-.14,-.19),plus(b,.24,.43),red,z*1.2,.17);break;}ray(plus(b,.24,.43),plus(b,-.14,-.19),green,z*1.55,.22);break;
 case 'N09':if(e.phase==='cast')ray(a,b,blue,z,.025);else ray(orbit(b,angle,-.45),orbit(b,angle,1),white,z*1.7,.025);break;
 case 'O02':if(e.phase==='pulse'){const top=plus(b,0,8.4*(1-t*.5)),foot=plus(b,0,.12+t*t*2);stroke([top,plus(mix(top,foot,.67),.06),foot],gold,.20*(1-t)+.03);stroke([top,foot],white,.064*(1-t));}else arc(b,.38,angle,2.65,gold,z*1.2,.2);break;
 case 'O03':if(e.phase==='advance'){for(let i=0;i<5;i++)stroke([orbit(a,i*TAU/5,.60,.72),orbit(a,(i+.5)*TAU/5,.27,1.09),orbit(a,(i+1)*TAU/5,.60,.72)],gold);}else if(e.phase==='hit')chips(b,4,.38,white);break;
 }
 return true;
}
export function drawCardBattle(k:PsiInk,w:World,g:Ground,low:boolean,visible:(p:Point)=>boolean,seen:Set<PsionicShort>,mount?:ShotMount){
 const s=w.expedition.psionic;if(!s||!Object.keys(s.ranks).length)return;
 const time=w.time,army=w.allies().filter(e=>e.hp>0&&e.race==='protoss'&&!e.temporary&&!e.summonKind&&!e.mission&&!e.encounter);
 const team:V=army.length?[army.reduce((n,e)=>n+e.x,0)/army.length,0,army.reduce((n,e)=>n+e.z,0)/army.length]:[w.anchor.x,0,w.anchor.z];
 const center=plus(team,0,g({x:team[0],z:team[2]})+.04);
 const rows=cues(w);
 const has=(id:PsionicShort)=>!!s.ranks[`PSI-${id}`];
 const mark=(id:PsionicShort,f:()=>void)=>{const count=k.used;f();if(k.used>count)seen.add(id);};
 if(has('P04')&&army.length&&visible({x:center[0],z:center[2]})){
  let aim:{age:number;angle:number}|undefined;for(let i=rows.length-1;i>=0;i--){const e=rows[i];if(time-e.at>.38)break;if(e.phase==='cleave'){aim={angle:Math.atan2(e.to.z-e.from.z,e.to.x-e.from.x),age:time-e.at};break;}}
  mark('P04',()=>drawHand(k,center,time,Math.PI*.5-w.anchor.facing,rank(w,'P04'),low,aim));
 }
 if(has('N03')&&army.length&&s.pool>0){
  const top=plus(center,0,1.48),fill=s.pool/Math.max(1,s.capacity);
  mark('N03',()=>{for(let i=0;i<3;i++){const v=i*TAU/3,outer=army.length>1?pos(army[Math.floor(i*army.length/3)],g):orbit(center,v,1.1);k.stroke([outer,orbit(top,v,.21),orbit(top,v+TAU/3,.21)],.045,cyan,.3+.4*fill);}});
 }
 const crystal=localCrystal(w);
 if(crystal&&visible(crystal)){const p:V=[crystal.x,g(crystal)+.12,crystal.z],r=param(w,'G01','radius'),phase=1-Math.min(1,Math.max(0,(crystal.next-time)/2));
  mark('G01',()=>{if(phase<.22)k.arc(p,r*phase/.22,0,TAU,.055,cyan,.60*(1-phase/.22));for(let i=0;i<6;i++)k.arc(p,r,i*TAU/6,.22,.032,blue,.42);});
 }
 for(const a of s.actions){if(!a.card||a.at<=time||!visible(a))continue;const id=a.card;
  const e=w.entities.get(a.target),p:V=e?pos(e,g):[a.x,g(a)+.18,a.z],left=a.at-time;
  mark(id,()=>{
   if(a.kind==='mark'){for(const sign of [-1,1])k.spark(plus(p,sign*(.35+left*.15),.62),plus(p,sign*.07,-.12),.063,violet,.87,.025);}
   if(a.kind==='conversion'){for(let i=0;i<4;i++)sliver(k,orbit(p,i*1.53,.32,.28-left*.3),i,.59,.18,cyan,.8);}
   if(a.kind==='brand'){const n=Math.min(8,2+Math.floor((e?.psiEnemy?.brandLoss??0)/5));k.stroke([plus(p,-.18,-.5),plus(p,-.18,.65)],.059,violet,.87);for(let i=0;i<n;i++)k.stroke([plus(p,-.18,.58-i*.13),plus(p,.12,.52-i*.13)],.039,violet);}
   if(a.kind==='recast'){const source=w.entities.get(a.source);if(source){const c=pos(source,g);k.arc(plus(c,-.25,.3),.46,left*5,3.4,.043,violet,.74,.4);}}
   if(id==='B06'||id==='B08'){for(let i=0;i<2;i++)k.arc(plus(p,(i-.5)*.43),id==='B08'?.24:.65,i*3,2.6,.05,id==='B08'?violet:cyan,.63);}
   if(id==='O02')for(let i=0;i<4;i++)k.arc(p,a.radius*(.52+Math.min(.45,left)),i*TAU/4,1.09,.065,gold,.72);
  });
 }
 for(const u of w.entities.values()){if(!visible(u))continue;const p=pos(u,g),m=u.psi,flags=u.psiEnemy;
  if(m?.spirit&&m.spirit.until>time){const n=param(w,'N05','hitsRequired');mark('N05',()=>{for(let i=0;i<n;i++)k.arc(plus(p,0,-.28),.71,i*TAU/n,TAU/n*.64,.061,i<m.spirit!.charge?white:violet,i<m.spirit!.charge?.95:.41);});}
  if(u.hp<=0)continue;
  if(flags){
   if((flags.mark??0)>time&&has('W03'))mark('W03',()=>{for(let i=0;i<3;i++)k.arc(p,u.unitRadius+.13,i*TAU/3,.82,.05,violet,.72,.11);});
   if(flags.pole&&time-flags.pole.at<3&&has('G08'))mark('G08',()=>{const dir=flags.pole!.melee?1:-1;const q=plus(p,dir*.58,.15);k.stroke([plus(q,dir*.15,.23),q,plus(q,dir*.18,-.21)],.055,dir>0?violet:cyan,.91);});
   if(flags.sources?.length&&has('N09'))mark('N09',()=>{for(const tag of flags.sources!.filter(t=>t.at+2>time).slice(-2)){const src=w.entities.get(tag.id);if(src)sliver(k,orbit(p,Math.atan2(src.z-u.z,src.x-u.x),.55),tag.id*.3,.37,.07,blue,.8);}});
  }
  if(!m||u.team!=='player')continue;
  const knots=(id:PsionicShort,n:number,r:number,col:number)=>mark(id,()=>{for(let j=0;j<n;j++)sliver(k,orbit(p,j*TAU/n+u.facing,r,.19),j*1.3+u.facing,.27,.07,col,.76);});
  if(has('W05')&&m.focus>0&&m.focus<3){const target=w.entities.get(m.lastTarget);if(target&&target.hp>0&&u.attackTarget===target.id){const q=pos(target,g);mark('W05',()=>{for(let i=0;i<m.focus;i++)sliver(k,orbit(q,i*TAU/3,.52),i*TAU/3,.41,.11,blue,.70);});}}
  if(m.clocks.counter>time&&has('W07'))mark('W07',()=>k.arc(orbit(p,Math.PI*.5-u.facing,.44,.12),.23,u.facing,4.1,.065,cyan,.82,.15));
  if(m.clocks.handoff>time&&has('W09'))knots('W09',1,.38,cyan);
  if(m.clocks.relay>time&&has('N06'))knots('N06',3,.29,violet);
  if(m.clocks.dodge>time&&has('B02'))mark('B02',()=>k.arc(plus(p,.22,.14),u.unitRadius*.85,-1.2,3.1,.044,cyan,.64,.38));
  if(m.extraShield>0&&has('G05'))mark('G05',()=>{for(let i=0;i<Math.min(3,Math.ceil(m.extraShield/12));i++)k.arc(p,u.unitRadius+.10+i*.14,u.facing+.43*i,3.45,.044,cyan,.62,.16);});
  if(m.overflow>0&&has('B09'))mark('B09',()=>{const q=plus(p,.35,.45);for(let i=0;i<4;i++)if(m.overflow>i*2.5)k.stroke([orbit(q,i*TAU/4,.29),orbit(q,(i+1)*TAU/4,.29)],.055,violet,.85);});
  if(m.crystals>0&&has('N08'))knots('N08',Math.max(1,Math.min(4,Math.ceil(m.crystals/(u.maxHp*.05)))),.29,red);
  if(has('O03')&&m.count>=12)knots('O03',Math.min(4,Math.floor((Math.sqrt(1+4*m.count/6)-1)/2)),.36,gold);
  if(m.distance>0&&has('W08')&&u.action==='move')mark('W08',()=>{const facing=Math.PI*.5-u.facing;for(let j=1;j<=2;j++){const q=orbit(plus(p,0,-.32),facing,-.33*j);k.stroke([q,orbit(q,facing,-.18)],.05,cyan,.6/j);}});
 }
 const centers=new Set<string>();const chains=new Map<string,number>();
 for(let i=rows.length-1;i>=0&&time-rows[i].at<=.65;i--){
  const e=rows[i];if(!visible(e.to)&&!visible(e.from))continue;
  if(e.phase==='center'||e.phase==='pulse'){const key=e.card+':'+e.root+':'+e.phase;if(centers.has(key))continue;centers.add(key);}
  let delay=0;
  if(e.phase==='chain'&&e.root){const key=[e.card,e.root,e.at].join('/');let n=chains.get(key);if(n===undefined){n=0;for(let j=i-1;j>=0&&rows[j].at===e.at;j--)if(rows[j].card===e.card&&rows[j].root===e.root&&rows[j].phase==='chain')n++;}chains.set(key,n-1);delay=Math.min(4,n)*.035;}
  if(e.card==='B05'&&e.phase==='receipt'){const friend=army.find(v=>v.id===e.to.id);if(friend){const others=army.filter(v=>v!==friend).sort((a,b)=>Math.hypot(a.x-friend.x,a.z-friend.z)-Math.hypot(b.x-friend.x,b.z-friend.z)).slice(0,2);for(const ally of others){const a=pos(friend,g);k.stroke([a,plus(mix(a,pos(ally,g),.4),0,.25),mix(a,pos(ally,g),.7)],.044,cyan,Math.max(0,1-(time-e.at)/.27));}}}
  mark(e.card,()=>drawReceipt(k,e,time-e.at-delay,rank(w,e.card),g,low,mount));
 }
}
