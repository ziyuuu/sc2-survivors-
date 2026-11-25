import {SC2_UNITS} from '../../src/data/sc2-units';
import '../armed-support-showcase-20261111/style.css';
import '../../src/ui/presentation/world-labels.css';
import '../../src/render/scene/battle-distress.css';
import '../zerg-swarm-20261120/battle.css';
import {TUNING} from '../../src/data/game';
import {PLAGUE_CARDS,PLAGUE_BY_ID,isPlagueId,type PlagueShort} from '../../src/data/zerg-plague';
import {AudioEffects} from '../../src/render/effects/audio';
import {BattleRenderer} from '../../src/render/scene/battle-renderer';
import {audioPreloadBanks} from '../../src/app/audio-preload-plan';
import {cardGroups,optionQuery,rankName,readOption,type ShowcaseOption} from './options';
import {readScene,plagueScenario} from './scenarios';

const select=document.querySelector<HTMLSelectElement>('#card')!;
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
 for(const card of PLAGUE_CARDS.filter(c=>c.short[0]===key))group.append(new Option(card.name,card.id));
 select.append(group);
}
let option=readOption(new URLSearchParams(location.search)),scene=plagueScenario(option);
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
 return {option,ready,error,effects:view.plaguePresentation(),drawMilliseconds,order:world.order,anchor:{x:world.anchor.x,z:world.anchor.z},...readScene(world,scene),modelErrors:[...view.modelErrors]};
}
type SceneReading=ReturnType<typeof readScene>;
function battleLog(r:SceneReading){
 return r.hosts.map(h=>h.name+' #'+h.id+'　'+h.entries.map(e=>e.name+' #'+e.member+' · '+e.left.toFixed(1)+'秒').join('、')).concat(r.events.slice(-18).map(e=>e.at.toFixed(2)+'秒　'+e.card+' · '+e.name+(e.value?'　'+Number(e.value.toFixed(2)):''))).join('\n');
}
function syncControls(){
 const card=PLAGUE_BY_ID[option.id];
 select.value=card.id;cargo.value=option.cargo;
 cargo.hidden=false;cargo.replaceChildren(...scene.options.map(v=>new Option(v.label,v.id)));cargo.value=option.cargo;
 select.disabled=cargo.disabled=busy;
 for(const el of [button('replay'),button('pause'),button('retreat'),...rankButtons])el.disabled=!ready||busy;
 button('replay').disabled=busy;
 for(const el of rankButtons){
  const rank=Number(el.dataset.rank);
  el.hidden=false;
  el.setAttribute('aria-pressed',String(rank===option.rank));
  el.textContent=rank&&card.purchase==='orange'?['初生','成熟Ⅱ','成熟Ⅲ'][rank-1]:rankName(rank);
 }
 document.querySelector('#effect')!.textContent=option.rank?(card.purchase==='orange'?card.tiers[option.rank-1].split('。').slice(0,2).join('。')+'。':card.tiers[option.rank-1]):'基础对照';
 document.querySelector('#focus')!.textContent=[scene.focus,scene.context?'配合 '+scene.context:'',scene.nearClock?'开场倒计时已预热':''].filter(Boolean).join(' · ');
 const catalogue=document.querySelector<HTMLAnchorElement>('#catalogue')!;
 catalogue.search='?card='+card.id;
}
function refresh(){
 status.value=error||(busy?'载入原版资源中':world.phase==='lost'?'小队已覆灭':seconds(world.time)+' 秒');
 button('pause').textContent=world.paused?'播放':'暂停';
 if(!ready){summary.value='';return;}
 const row=readScene(world,scene),label='病敌 '+row.hosts.length+' · 持续毒伤 '+row.dots+'份 · 减益 '+row.debuffs+'份';
 summary.value=[label,'伤害 '+Math.round(row.damage),'击杀 '+row.kills,'恢复 '+Math.round(row.healed)].join(' · ');
 if(details.open)records.textContent=battleLog(row);
}
async function load(next:ShowcaseOption=option){
 if(busy)return;
 busy=true;ready=false;error='';option=next;
 try{
  scene=plagueScenario(option);
  const snapshot=scene.world.captureRun();
  world.restoreRun(snapshot);view.resetRun();audio.resumeAt(world);
  syncControls();refresh();
  await view.prepareCurrentAssets();
  await Promise.all(scene.extraModels.map(async model=>{
   if(!await view.ensureUnitVariant(model,model))throw Error('未载入 '+model);
  }));
  await view.warmPresentationBatches();
  await audio.prepareBanks(audioPreloadBanks('zerg',1,[...world.entities.values(),...scene.extraModels.map(model=>({unitType:model}))],true));
  const warmKey=[option.id,option.rank>0,option.cargo,view.contextEpoch].join('/');
  if(!warmed.has(warmKey)){
   world.paused=false;
   try{
    await view.warmTrialFrames(function*(){
     for(const time of [.4,1.4,3,5,8,10]){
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
 const id=select.value;if(!isPlagueId(id))return;
 replay({...option,id,rank:1,cargo:'solo'});
});
cargo.addEventListener('change',()=>replay({...option,cargo:cargo.value}));
for(const el of rankButtons)el.addEventListener('click',()=>replay({...option,rank:Number(el.dataset.rank)}));
button('replay').onclick=()=>replay();
button('pause').onclick=()=>{void audio.start();world.paused=!world.paused;refresh();};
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
Object.assign(window,{plagueShowcase:{report,audioReport:()=>audio.report(),
 advance(seconds:number){
  if(ready){world.paused=false;world.advance(seconds);world.paused=true;audio.update(world);const start=performance.now();view.render(TUNING.step,1);drawMilliseconds=performance.now()-start;refresh();}
  return report();
 },
}});
requestAnimationFrame(frame);
void load();
