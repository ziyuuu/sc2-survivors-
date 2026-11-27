import {SC2_UNITS} from '../../src/data/sc2-units';
import '../armed-support-showcase-20261111/style.css';
import '../../src/ui/presentation/world-labels.css';
import '../../src/render/scene/battle-distress.css';
import '../zerg-swarm-20261120/battle.css';
import {TUNING} from '../../src/data/game';
import {PSIONIC_CARDS,PSIONIC_BY_ID,isPsionicId,type PsionicShort} from '../../src/data/protoss-psionic';
import {AudioEffects} from '../../src/render/effects/audio';
import {BattleRenderer} from '../../src/render/scene/battle-renderer';
import {audioPreloadBanks} from '../../src/app/audio-preload-plan';
import {cardGroups,optionQuery,rankName,readOption,type ShowcaseOption} from './options';
import {scenario} from './scenarios';
import {PROTOSS_SIX,protossSix} from '../../src/data/protoss-six';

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
 for(const card of PSIONIC_CARDS.filter(c=>c.short[0]===key))group.append(new Option(card.name,card.id));
 select.append(group);
}
const unitSelect=document.querySelector<HTMLSelectElement>('#unit')!;
unitSelect.add(new Option('逐卡实战',''));
for(const id of PROTOSS_SIX)unitSelect.add(new Option(SC2_UNITS[id].zh,id));
let unit=new URLSearchParams(location.search).get('unit')??'';
if(!protossSix(unit))unit='';
unitSelect.value=unit;
let option=readOption(new URLSearchParams(location.search)),scene=scenario(option,unit);
// Deep-link one observed battle moment. Replays and card switches always start live.
let initialTime=Number(new URLSearchParams(location.search).get('at')??0);
if(!Number.isFinite(initialTime)||initialTime<0||initialTime>10)initialTime=0;
const panel=document.querySelector<HTMLElement>('#showcase')!,battleRoot=document.querySelector<HTMLElement>('#game-root')!;
new ResizeObserver(()=>{battleRoot.style.top=Math.ceil(panel.getBoundingClientRect().bottom+2)+'px';}).observe(panel);
const world=scene.world,view=new BattleRenderer(canvas,world),audio=new AudioEffects();
view.restrainedFriendlyFeedback=true;
let drawMilliseconds=0;
let ready=false,busy=false,error='',last=performance.now(),acc=0,refreshAt=0;
const seconds=(n:number)=>n.toFixed(1);
const warmed=new Set<string>();
function report(){
 return {option,unit,ready,error,visuals:view.psionicVisualReport(),drawMilliseconds,order:world.order,time:world.time,shots:world.stats.shots,kills:world.stats.kills,events:world.expedition.psionic?.log??[],modelErrors:[...view.modelErrors]};
}
function syncControls(){
 const card=PSIONIC_BY_ID[option.id];
 select.value=card.id;
 cargo.hidden=false;cargo.replaceChildren(...[['solo','标准战场'],['boss','单首领'],['air','空中敌群']].map(([v,l])=>new Option(l,v)));cargo.value=option.cargo;
 select.disabled=unitSelect.disabled=cargo.disabled=busy;
 for(const el of [button('replay'),button('pause'),button('retreat'),...rankButtons])el.disabled=!ready||busy;
 for(const el of rankButtons){el.hidden=!!unit;el.setAttribute('aria-pressed',String(Number(el.dataset.rank)===option.rank));}
 document.querySelector('#effect')!.textContent=unit&&protossSix(unit)?SC2_UNITS[unit].zh:option.rank?card.brief+' '+card.tiers[option.rank-1]:'基础对照';
 document.querySelector('#focus')!.textContent=unit==='disruptor'?'狂热者接住前排，追猎者掩护。留意净化新星穿过友军后在哪群敌人中炸开。':!unit&&['W08','B08'].includes(card.short)?'交火后点击撤离，观察队伍移动时的效果。':!unit&&card.short==='O03'?'晋升预设：已有 11 次灵能命中，再命中一次跨入第一阶。':!unit&&card.short==='B09'?'满溢预设：施法者开场已储满一枚晶核。':scene.support.length?'配合 '+scene.support.map(k=>PSIONIC_BY_ID['PSI-'+k as keyof typeof PSIONIC_BY_ID].name).join('、'):'';
 const catalogue=document.querySelector<HTMLAnchorElement>('#catalogue')!;
 catalogue.search='?card='+card.id;
}
function refresh(){
 status.value=error||(busy?'载入原版资源中':world.phase==='lost'?'小队已覆灭':seconds(world.time)+' 秒');
 button('pause').textContent=world.paused?'播放':'暂停';
 if(!ready){summary.value='';return;}
 const s=world.expedition.psionic;
 summary.value='我方出手 '+world.allies().reduce((n,v)=>n+(v.shotSequence??0),0)+' 轮 · 击杀 '+world.stats.kills+' · 在场敌人 '+[...world.entities.values()].filter(v=>v.hp>0&&v.team==='enemy').length;
 if(details.open)records.textContent=world.allies().map(v=>{
  const m=v.psi,lines=['生命 '+Math.ceil(v.hp),'护盾 '+Math.ceil(v.shield??0)];
  if(v.maxEnergy)lines.push('能量 '+v.energy.toFixed(1));
  if(m?.ammo!==undefined)lines.push('甲虫弹 '+m.ammo+'/5');
  if(m?.extraShield)lines.push('超盾 '+m.extraShield.toFixed(1));
  if(m?.crystals)lines.push('血晶 '+m.crystals.toFixed(1));
  if(m?.count)lines.push('晋升计数 '+m.count);
  return SC2_UNITS[v.unitType].zh+'　'+lines.join(' · ');
 }).concat(s?.capacity?['阵盾 '+s.pool.toFixed(1)+' / '+s.capacity.toFixed(1)]:[]).join('\n')+'\n'+(s?.log??[]).slice(-16).map(e=>e.id==='nova-impact'?e.at.toFixed(2)+' 秒　新星命中 '+e.hits+' 个 · 实伤 '+e.amount.toFixed(1):e.at.toFixed(2)+' 秒　'+(PSIONIC_BY_ID['PSI-'+e.id as keyof typeof PSIONIC_BY_ID]?.name??(e.id==='nova'?'净化新星发射':e.id))+'　'+e.amount.toFixed(1)).join('\n');
}
async function load(next:ShowcaseOption=option){
 if(busy)return;
 busy=true;ready=false;error='';option=next;
 try{
  scene=scenario(option,unit);
  const snapshot=scene.world.captureRun();
  world.restoreRun(snapshot);view.resetRun();audio.resumeAt(world);
  syncControls();refresh();
  await view.prepareCurrentAssets();
  await Promise.all(scene.extraModels.map(async model=>{
   if(!await view.ensureUnitVariant(model,model))throw Error('未载入 '+model);
  }));
  await view.warmPresentationBatches();
  await audio.prepareBanks(audioPreloadBanks('protoss',1,[...world.entities.values(),...scene.extraModels.map(()=>({unitType:'dark_templar' as const}))],true));
  const warmKey=[unit,option.id,option.rank>0,option.cargo,view.contextEpoch].join('/');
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
  history.replaceState(null,'',location.pathname+optionQuery(option.id,option.rank,option)+(unit?'&unit='+unit:'')+(stop?'&at='+stop:''));
  world.paused=false;
  if(stop){world.advance(stop);world.paused=true;audio.resumeAt(world);}
  acc=0;last=performance.now();ready=true;
 }catch(e){error=e instanceof Error?e.message:String(e);console.error(e);}
 finally{busy=false;syncControls();refresh();}
}
function replay(next?:ShowcaseOption){void audio.start();void load(next);}
select.addEventListener('change',()=>{
 const id=select.value;if(!isPsionicId(id))return;unit='';unitSelect.value='';
 replay({...option,id,rank:1,cargo:'solo'});
});
unitSelect.onchange=()=>{unit=unitSelect.value;replay(option);};
cargo.addEventListener('change',()=>replay({...option,cargo:cargo.value}));
for(const el of rankButtons)el.addEventListener('click',()=>replay({...option,rank:Number(el.dataset.rank)}));
button('replay').onclick=()=>replay();
button('pause').onclick=()=>{void audio.start();world.paused=!world.paused;refresh();};
button('retreat').onclick=()=>{
 void audio.start();world.paused=false;
 world.issueMove({x:0,z:-12});refresh();
};
canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')world.battlefieldCursorUntil=world.time+.08;});
canvas.addEventListener('pointerdown',()=>{world.battlefieldPointerHeld=true;});
window.addEventListener('pointerup',()=>{world.battlefieldPointerHeld=false;world.battlefieldCursorUntil=0;});
window.addEventListener('pointercancel',()=>{world.battlefieldPointerHeld=false;world.battlefieldCursorUntil=0;});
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
Object.assign(window,{psionicShowcase:{report,audioReport:()=>audio.report(),
 setCombatDetail:(detail:'full'|'low')=>{view.setCombatPreset(detail);view.render(TUNING.step,1);return report();},
 advance(seconds:number){
  if(ready){world.paused=false;world.advance(seconds);world.paused=true;audio.update(world);const start=performance.now();view.render(TUNING.step,1);drawMilliseconds=performance.now()-start;refresh();}
  return report();
 },
}});
requestAnimationFrame(frame);
void load();
