import {SC2_UNITS} from '../../src/data/sc2-units';
import '../armed-support-showcase-20261111/style.css';
import '../../src/ui/presentation/world-labels.css';
import '../../src/render/scene/battle-distress.css';
import '../zerg-swarm-20261120/battle.css';
import {TUNING} from '../../src/data/game';
import {UNITY_CARDS,UNITY_BY_ID,isUnityId,type UnityShort} from '../../src/data/protoss-unity';
import {AudioEffects} from '../../src/render/effects/audio';
import {BattleRenderer} from '../../src/render/scene/battle-renderer';
import {audioPreloadBanks} from '../../src/app/audio-preload-plan';
import {cardGroups,encounters,optionQuery,rankName,readOption,type ShowcaseOption} from './options';
import {scenario,prepareSoak} from './scenarios';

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
 for(const card of UNITY_CARDS.filter(c=>c.short[0]===key))group.append(new Option(card.name,card.id));
 select.append(group);
}
const unit='';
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
 return {option,unit,ready,error,visuals:view.unityVisualReport(),drawMilliseconds,order:world.order,time:world.time,shots:world.stats.shots,kills:world.stats.kills,events:world.expedition.unity?.log??[],modelErrors:[...view.modelErrors]};
}
function syncControls(){
 const card=UNITY_BY_ID[option.id];
 select.value=card.id;
 cargo.hidden=false;cargo.replaceChildren(...encounters(card.id).map(([v,l])=>new Option(l,v)));cargo.value=option.cargo;
 select.disabled=cargo.disabled=busy;
 for(const el of [button('replay'),button('pause'),button('retreat'),...rankButtons])el.disabled=!ready||busy;
 for(const el of rankButtons){el.hidden=!!unit;el.setAttribute('aria-pressed',String(Number(el.dataset.rank)===option.rank));}
 document.querySelector('#effect')!.textContent=option.rank?card.brief+' '+card.tiers[option.rank-1]:'基础对照';
 document.querySelector('#focus')!.textContent=scene.focus;
 const catalogue=document.querySelector<HTMLAnchorElement>('#catalogue')!;
 catalogue.search='?card='+card.id;
}
function refresh(){
 status.value=error||(busy?'载入原版资源中':world.phase==='lost'?'小队已覆灭':seconds(world.time)+' 秒');
 button('pause').textContent=world.paused?'播放':'暂停';
 if(!ready){summary.value='';return;}
 const s=world.expedition.unity;
 summary.value='我方出手 '+world.allies().reduce((n,v)=>n+(v.shotSequence??0),0)+' 轮 · 击杀 '+world.stats.kills+' · 在场敌人 '+[...world.entities.values()].filter(v=>v.hp>0&&v.team==='enemy').length;
 if(details.open)records.textContent=world.allies().map(v=>{
  const m=v.psi,lines=['生命 '+Math.ceil(v.hp),'护盾 '+Math.ceil(v.shield??0)];
  if(v.maxEnergy)lines.push('能量 '+v.energy.toFixed(1));
  if(m?.ammo!==undefined)lines.push('甲虫弹 '+m.ammo+'/5');
  if(m?.extraShield)lines.push('超盾 '+m.extraShield.toFixed(1));
  if(m?.crystals)lines.push('血晶 '+m.crystals.toFixed(1));
  if(m?.count)lines.push('晋升计数 '+m.count);
  return SC2_UNITS[v.unitType].zh+'　'+lines.join(' · ');
 }).join('\n')+'\n'+(s?.log??[]).slice(-20).map(e=>e.at.toFixed(2)+' 秒　'+UNITY_BY_ID[('UNI-'+e.id) as keyof typeof UNITY_BY_ID].name+'　'+e.source+' → '+e.target+'　'+e.amount.toFixed(2)).join('\n');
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
 const id=select.value;if(!isUnityId(id))return;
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
Object.assign(window,{unityShowcase:{report,audioReport:()=>audio.report(),
 async sampleSteady(detail:'full'|'low',projections:boolean){
  await load({id:'UNI-O03',rank:projections?2:0,cargo:'solo'});if(!ready)throw Error(error);
  busy=true;world.paused=true;
  try{prepareSoak(world,'five-families',projections);view.setCombatPreset(detail);
   await view.prepareCurrentAssets();await view.warmPresentationBatches();
   // This fixture adds a fifth family and projection models after the normal trial loader.
   // Warm the same representative battle poses in the selected quality before measuring it.
   const checkpoint=world.captureRun();
   try{world.paused=false;await view.warmTrialFrames(function*(){
    for(const time of [.4,1.4,3,5,8,10]){world.advance(time-world.time);yield TUNING.step;}
   });}finally{world.restoreRun(checkpoint);view.resetRun();audio.resumeAt(world);}
   world.paused=false;world.advance(20);view.render(TUNING.step,1);
   const gl=view.renderer.getContext(),extension=gl.getExtension('WEBGL_debug_renderer_info');
   const adapter=extension?String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)):String(gl.getParameter(gl.RENDERER));gl.finish();
   const submit:number[]=[],intervals:number[]=[],peaks:{ms:number;vertices:number;programs:number;programDelta:number;time:number;echoes:number}[]=[];
   let last=performance.now();
   for(let frame=0;frame<180;frame++){
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));const now=performance.now();
    world.step();audio.update(world);const priorPrograms=view.renderer.info.programs?.length??0;
    const start=performance.now();view.render(TUNING.step,1);const ms=performance.now()-start;
    if(frame>=30){intervals.push(now-last);submit.push(ms);
     if(ms>50)peaks.push({ms,vertices:view.unityVisualReport().vertices,programs:view.renderer.info.programs?.length??0,programDelta:(view.renderer.info.programs?.length??0)-priorPrograms,time:+world.time.toFixed(3),echoes:world.expedition.unity?.echoes.length??0});}last=now;
   }
   const pct=(list:number[],p:number)=>+list.sort((a,b)=>a-b)[Math.floor((list.length-1)*p)].toFixed(2);
   return {detail,projections,adapter,shots:world.stats.shots,sampled:submit.length,p50SubmitMs:pct(submit,.5),p95SubmitMs:pct(submit,.95),p95IntervalMs:pct(intervals,.95),over50:peaks.length,worst:peaks.sort((a,b)=>b.ms-a.ms)[0]??null,modelErrors:[...view.modelErrors]};
  }finally{busy=false;world.paused=true;syncControls();refresh();}
 },
 async sampleSoak(label:string,detail:'low'|'medium'|'full'){
  await load({id:'UNI-O03',rank:2,cargo:label==='single'?'boss':'solo'});if(!ready)throw Error(error);
  busy=true;world.paused=true;
  try{prepareSoak(world,label);await view.prepareCurrentAssets();view.setCombatPreset(detail);
   const times:number[]=[];let peakVertices=0,peakVoices=0,clipped=0;
   for(let sample=0;sample<120;sample++){
    world.paused=false;for(let i=0;i<60;i++)world.step();
    audio.update(world);const start=performance.now();view.render(TUNING.step,1);times.push(performance.now()-start);
    const drawn=view.unityVisualReport();peakVertices=Math.max(peakVertices,drawn.vertices);peakVoices=Math.max(peakVoices,audio.report().activeVoices);if(drawn.clipped)clipped++;
    if(sample%10===9)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   }
   times.sort((a,b)=>a-b);return {label,detail,time:world.time,peakVertices,peakVoices,clipped,p95SubmitMs:times[114],modelErrors:[...view.modelErrors]};
  }finally{busy=false;world.paused=true;syncControls();refresh();}
 },
 async observe(id:typeof option.id,rank:number){
  await load({id,rank,cargo:'solo'});if(!ready)throw Error(error||'战场没有就绪');
  world.paused=false;
  for(let tick=0;tick<36*60&&world.phase==='battle';tick++){
   if(tick===120&&id==='UNI-N08')world.issueMove({x:0,z:-9});
   world.step();
   const s=world.expedition.unity!;
   if(rank?s.log.some(e=>e.id===id.slice(4)&&world.time-e.at<.01):tick>=30)break;
  }
  world.advance(.05);world.paused=true;view.render(TUNING.step,1);return report();
 },
 setCombatDetail:(detail:'full'|'medium'|'low')=>{view.setCombatPreset(detail);view.render(TUNING.step,1);return report();},
 advance(seconds:number){
  if(ready){world.paused=false;world.advance(seconds);world.paused=true;audio.update(world);const start=performance.now();view.render(TUNING.step,1);drawMilliseconds=performance.now()-start;refresh();}
  return report();
 },
}});
requestAnimationFrame(frame);
void load();
