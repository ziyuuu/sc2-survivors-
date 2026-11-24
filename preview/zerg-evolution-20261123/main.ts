import {SC2_UNITS} from '../../src/data/sc2-units';
import '../armed-support-showcase-20261111/style.css';
import '../../src/ui/presentation/world-labels.css';
import '../../src/render/scene/battle-distress.css';
import '../zerg-swarm-20261120/battle.css';
import {TUNING} from '../../src/data/game';
import {evolutionText,EVOLUTION_CARDS,EVOLUTION_BY_ID,isEvoId,type EvoShort} from '../../src/data/zerg-evolution';
import {HEROES} from '../../src/data/heroes';
import {AudioEffects} from '../../src/render/effects/audio';
import {BattleRenderer} from '../../src/render/scene/battle-renderer';
import {audioPreloadBanks} from '../../src/app/audio-preload-plan';
import {cardGroups,heroOptions,optionQuery,rankName,readOption,type ShowcaseOption} from './options';
import {readScene,evolutionScenario} from './scenarios';

const select=document.querySelector<HTMLSelectElement>('#card')!;
const heroes=document.querySelector<HTMLSelectElement>('#hero')!;
const cargo=document.querySelector<HTMLSelectElement>('#cargo')!;
const canvas=document.querySelector<HTMLCanvasElement>('#battle')!;
const status=document.querySelector<HTMLOutputElement>('#state')!;
const summary=document.querySelector<HTMLOutputElement>('#summary')!;
const details=document.querySelector<HTMLDetailsElement>('details')!;
const records=document.querySelector<HTMLPreElement>('#records')!;
const rankButtons=[...document.querySelectorAll<HTMLButtonElement>('[data-rank]')];
const button=(id:string)=>document.querySelector<HTMLButtonElement>('#'+id)!;
for(const [key,label] of Object.entries(cardGroups)){
 const group=document.createElement('optgroup');group.label=label;
 for(const card of EVOLUTION_CARDS.filter(c=>c.short[0]===key))group.append(new Option(card.name,card.id));
 select.append(group);
}
for(const id of heroOptions)heroes.add(new Option(HEROES[id].name,id));
let option=readOption(new URLSearchParams(location.search)),scene=evolutionScenario(option);
// Deep-link one observed battle moment. Replays and card switches always start live.
let initialTime=Number(new URLSearchParams(location.search).get('at')??0);
if(!Number.isFinite(initialTime)||initialTime<0||initialTime>10)initialTime=0;
const world=scene.world,view=new BattleRenderer(canvas,world),audio=new AudioEffects();
view.restrainedFriendlyFeedback=true;
let drawMilliseconds=0;
let ready=false,busy=false,error='',last=performance.now(),acc=0,refreshAt=0;
const seconds=(n:number)=>n.toFixed(1);
const warmed=new Set<string>();
function report(){
 return {option,ready,error,effects:view.evolutionPresentation(),drawMilliseconds,order:world.order,anchor:{x:world.anchor.x,z:world.anchor.z},...readScene(world,scene),modelErrors:[...view.modelErrors]};
}
type SceneReading=ReturnType<typeof readScene>;
function effectReading(row:SceneReading,short:EvoShort){
 const u=row.units.find(v=>v.id===scene.leadId)??row.units[0],last=row.events.at(-1);
 return [u?'生命 '+Math.ceil(u.hp)+' / '+Math.ceil(u.maxHp)+' · 武器 '+u.damage.toFixed(1)+' · 甲 '+u.armor.toFixed(1):'',u?'储血 '+Math.ceil(u.reserve)+' · 基因攻击 +'+u.gene.toFixed(1):'',row.digestion.length?row.digestion.map(d=>SC2_UNITS[d.family].zh+' '+Math.floor(d.elapsed)+'/'+d.duration+' 秒').join('、'):'',
 row.orders.some(j=>j.state!=='settled')?row.orders.filter(j=>j.state!=='settled').map(j=>SC2_UNITS[j.family].zh+'训练 '+j.remaining.toFixed(1)+' 秒').join('、'):'',
 short.startsWith('O')?'成熟 '+(1+Number(row.orangeSeconds>=120)+Number(row.orangeSeconds>=240))+' · 有效交战 '+row.orangeSeconds.toFixed(1)+' 秒':'',short==='W02'&&u?'移速 '+u.move.toFixed(2):'',
 u&&['W01','W03','P01','P06'].includes(short)?'射程 '+u.range.toFixed(2):'',u&&['W08','G08'].includes(short)?'攻击周期 '+u.period.toFixed(2)+' 秒':'',
 short==='G01'&&u?'实战成长 '+u.growth+' 层':'',short==='B03'?'血肉 '+row.meat+' · 累计成长 '+Object.values(row.meatLevels).reduce((a,b)=>a+b,0)+' 层':'',
 short==='O03'?'幼体 '+row.larvae.length+' · 候补 '+row.larvae.filter(u=>u.pending).length:'',
 last?last.kind+' '+Math.round(last.amount):''].filter(Boolean).join(' · ');
}
function battleLog(row:SceneReading){
 const number=(n:number)=>Number(n.toFixed(2)).toLocaleString('zh-CN');
 const names={attack:'攻击',health:'生命',armor:'护甲',haste:'攻速',move:'移速',regen:'再生',heal:'治疗',range:'射程'} as const;
 const output=[`实际伤害 ${number(row.damage)}　恢复 ${number(row.healed)}　击杀 ${row.kills}`];
 for(const u of row.units){
  const genes=Object.keys(names).flatMap(k=>{
   const stat=k as keyof typeof names,v=u.genes?.[stat]??0;
   return v?[`${names[stat]} +${number(v)}`]:[];
  });
  if(genes.length||u.reserve)output.push(`${SC2_UNITS[u.type].zh} #${u.id}　${[...genes,...(u.reserve?['储血 '+number(u.reserve)]:[])].join('　')}`);
 }
 for(const d of row.digestion)output.push(`${SC2_UNITS[d.family].zh}消化　${number(d.elapsed)} / ${d.duration} 秒`);
 for(const job of row.orders)output.push(`${SC2_UNITS[job.family].zh}　${job.state==='settled'?'训练已结算':'训练剩余 '+number(job.remaining)+' 秒'}`);
 for(const [name,n] of Object.entries(row.receipts))if(n)output.push(name+'　'+number(n));
 for(const e of row.events.slice(-12))output.push(`${seconds(e.at)} 秒　${e.kind}　${number(e.amount)}`);
 return output.join('\n');
}
function syncControls(){
 const card=EVOLUTION_BY_ID[option.id];
 select.value=card.id;heroes.value=option.hero;cargo.value=option.cargo;
 heroes.hidden=card.short!=='O02';cargo.hidden=false;cargo.replaceChildren(...scene.options.map(v=>new Option(v.label,v.id)));cargo.value=option.cargo;button('cast').hidden=heroes.hidden;
 select.disabled=cargo.disabled=heroes.disabled=busy;
 for(const el of [button('replay'),button('pause'),button('retreat'),button('cast'),...rankButtons])el.disabled=!ready||busy;
 button('replay').disabled=busy;
 for(const el of rankButtons){
  const rank=Number(el.dataset.rank);
  el.hidden=false;
  el.setAttribute('aria-pressed',String(rank===option.rank));
  el.textContent=rank&&card.purchase==='orange'?['初生','成熟Ⅱ','成熟Ⅲ'][rank-1]:rankName(rank);
 }
 document.querySelector('#effect')!.textContent=option.rank?evolutionText(card.tiers[option.rank-1]):'基础对照';
 document.querySelector('#focus')!.textContent=[scene.focus,scene.context?'配合 '+scene.context:'',scene.nearClock?'开场倒计时已预热':''].filter(Boolean).join(' · ');
 const catalogue=document.querySelector<HTMLAnchorElement>('#catalogue')!;
 catalogue.search='?card='+card.id;
}
function refresh(){
 status.value=error||(busy?'载入原版资源中':world.phase==='lost'?'小队已覆灭':seconds(world.time)+' 秒');
 button('pause').textContent=world.paused?'播放':'暂停';
 if(!ready){summary.value='';return;}
 const row=readScene(world,scene),label=effectReading(row,EVOLUTION_BY_ID[option.id].short);
 summary.value=[label,'伤害 '+Math.round(row.damage),'击杀 '+row.kills,'恢复 '+Math.round((row.receipts['实际恢复']??0)+(row.receipts['共享生命恢复']??0)+(row.receipts['溢出转赠']??0)||row.healed)].join(' · ');
 if(details.open)records.textContent=battleLog(row);
}
async function load(next:ShowcaseOption=option){
 if(busy)return;
 busy=true;ready=false;error='';option=next;
 try{
  scene=evolutionScenario(option);
  const snapshot=scene.world.captureRun();
  world.restoreRun(snapshot);view.resetRun();audio.resumeAt(world);
  syncControls();refresh();
  await view.prepareCurrentAssets();
  await Promise.all(scene.extraModels.map(async model=>{
   if(!await view.ensureUnitVariant(model,model))throw Error('未载入 '+model);
  }));
  await view.warmPresentationBatches();
  await audio.prepareBanks(audioPreloadBanks('zerg',1,[...world.entities.values(),...scene.extraModels.map(model=>({unitType:model}))],true));
  const warmKey=[option.id,option.rank>0,option.hero,option.cargo,view.contextEpoch].join('/');
  if(!warmed.has(warmKey)){
   world.paused=false;
   try{
    await view.warmTrialFrames(function*(){
     for(const time of (option.cargo==='regrow'||option.cargo==='stack'?[.3,1.6,2.9,4.6]:[.3,1,3.35,4.25,5.15,5.8,6.05,6.65,8.35,9.15,10.1])){
      world.advance(time-world.time);yield TUNING.step;
     }
    });
    warmed.add(warmKey);
   }finally{world.restoreRun(snapshot);view.resetRun();audio.resumeAt(world);}
  }
  view.initialAssetsLoaded=true;
  const stop=initialTime;initialTime=0;
  history.replaceState(null,'',location.pathname+optionQuery(option.id,option.rank,option)+(stop?'&at='+stop:''));
  world.paused=false;
  if(stop){world.advance(stop);world.paused=true;audio.resumeAt(world);}
  acc=0;last=performance.now();ready=true;
 }catch(e){error=e instanceof Error?e.message:String(e);console.error(e);}
 finally{busy=false;syncControls();refresh();}
}
function replay(next?:ShowcaseOption){void audio.start();void load(next);}
select.addEventListener('change',()=>{
 const id=select.value;if(!isEvoId(id))return;
 const keep=/^EVO-[NO]/.test(id)&&(option.cargo==='regrow'||option.cargo==='stack');
 replay({...option,id,rank:keep?option.rank:1,cargo:keep?option.cargo:'fast'});
});
heroes.addEventListener('change',()=>{
 const hero=heroOptions.find(id=>id===heroes.value);if(hero)replay({...option,hero});
});
cargo.addEventListener('change',()=>replay({...option,cargo:cargo.value}));
for(const el of rankButtons)el.addEventListener('click',()=>replay({...option,rank:Number(el.dataset.rank)}));
button('replay').onclick=()=>replay();
button('pause').onclick=()=>{void audio.start();world.paused=!world.paused;refresh();};
button('cast').onclick=()=>{void audio.start();world.castHero(option.hero);refresh();};
button('retreat').onclick=()=>{
 void audio.start();world.paused=false;
 world.issueMove({x:0,z:-12});refresh();
};
canvas.addEventListener('click',e=>{
 if(!ready)return;
 void audio.start();
 const point=view.pickMove(e.clientX,e.clientY);
 if(point)world.issueMove(point.point);
});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
details.addEventListener('toggle',refresh);
function frame(now:number){
 const dt=Math.max(0,(now-last)/1000);last=now;
 if(ready&&!busy){
  acc+=dt;
  for(let steps=0;acc>=TUNING.step&&steps<8;steps++){world.step();acc-=TUNING.step;}
  audio.update(world);
  view.render(Math.min(dt,.1),Math.min(1,acc/TUNING.step));
 }
 if(now>=refreshAt){refreshAt=now+200;refresh();}
 requestAnimationFrame(frame);
}
Object.assign(window,{evolutionShowcase:{report,audioReport:()=>audio.report(),
 weaponFrame(){
  const packets=world.weaponFlights.filter(f=>f.source.id===scene.leadId);
  const draw=view.sourceCombatEffects.player.report();
  return {time:world.time,packets:packets.map(f=>({id:f.id,from:f.from,point:f.point,target:f.lastSeen})),
   requests:draw.activeRequests,models:draw.modelDraws,missing:draw.missing};
 },
 advance(seconds:number){
  if(ready){world.paused=false;world.advance(seconds);world.paused=true;audio.update(world);const start=performance.now();view.render(TUNING.step,1);drawMilliseconds=performance.now()-start;refresh();}
  return report();
 },
}});
requestAnimationFrame(frame);
void load();
