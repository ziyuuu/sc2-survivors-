import {specialUnitName,rankLabel} from '../../src/ui/unit-identity';
import {ASSETS,configurePlatformAssetUrl} from '../../src/assets/manifest';
import ancientAssets from '../../deploy/runtime/protoss-archaeology-assets.json';
import {SC2_UNITS} from '../../src/data/sc2-units';
import '../armed-support-showcase-20261111/style.css';
import '../../src/ui/presentation/world-labels.css';
import '../../src/render/scene/battle-distress.css';
import '../zerg-swarm-20261120/battle.css';
import {TUNING} from '../../src/data/game';
import {ARC_CARDS,ARC_BY_ID,isArcId,type ArcShort} from '../../src/data/protoss-archaeology';
import {AudioEffects} from '../../src/render/effects/audio';
import {BattleRenderer} from '../../src/render/scene/battle-renderer';
import {audioPreloadBanks} from '../../src/app/audio-preload-plan';
import {cardGroups,encounters,optionQuery,rankName,readOption,type ShowcaseOption} from './options';
import {scenario} from './scenarios';
import {configuredSeats,gloryBonus} from '../../src/simulation/combat/archaeology-forms';

// The local server serves source filenames. A model rebuilt under the same
// name needs a new URL in an already-open review browser.
const reviewAssets=new Map(ancientAssets.map(a=>[a.id,a.url+'?v='+a.packedSha256]));
configurePlatformAssetUrl(id=>{
 const asset=ASSETS.get(id);
 return reviewAssets.get(id)??(asset?.status==='available'?asset.url:null);
});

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
 for(const card of ARC_CARDS.filter(c=>c.short[0]===key))group.append(new Option(card.name,card.id));
 select.append(group);
}
const unit='';
let option=readOption(new URLSearchParams(location.search));
const firstScene=scenario(option);let focus=firstScene.focus;
// Deep-link one observed battle moment. Replays and card switches always start live.
let initialTime=Number(new URLSearchParams(location.search).get('at')??0);
if(!Number.isFinite(initialTime)||initialTime<0||initialTime>10)initialTime=0;
const panel=document.querySelector<HTMLElement>('#showcase')!,battleRoot=document.querySelector<HTMLElement>('#game-root')!;
new ResizeObserver(()=>{battleRoot.style.top=Math.ceil(panel.getBoundingClientRect().bottom+2)+'px';}).observe(panel);
const world=firstScene.world,view=new BattleRenderer(canvas,world),audio=new AudioEffects();
view.restrainedFriendlyFeedback=true;
let drawMilliseconds=0;
let ready=false,busy=false,error='',last=performance.now(),acc=0,refreshAt=0;
const seconds=(n:number)=>n.toFixed(1);
const warmed=new Set<string>();
function report(){
 return {option,unit,ready,error,drawMilliseconds,order:world.order,time:world.time,shots:world.stats.shots,kills:world.stats.kills,events:world.expedition.archaeology?.log??[],modelErrors:[...view.modelErrors]};
}
function syncControls(){
 const card=ARC_BY_ID[option.id];
 select.value=card.id;
 cargo.hidden=false;cargo.replaceChildren(...encounters(card.id).map(([v,l])=>new Option(l,v)));cargo.value=option.cargo;
 select.disabled=cargo.disabled=busy;
 button('replay').disabled=busy&&!contextLost;
 for(const el of [button('pause'),button('retreat'),...rankButtons])el.disabled=!ready||busy;
 for(const el of rankButtons){el.hidden=!!unit;el.setAttribute('aria-pressed',String(Number(el.dataset.rank)===option.rank));}
 document.querySelector('#effect')!.textContent=option.rank?card.tiers[option.rank-1]:'基础对照';
 document.querySelector('#focus')!.textContent=focus;
 const catalogue=document.querySelector<HTMLAnchorElement>('#catalogue')!;
 catalogue.search='?card='+card.id;
}
const battleActions:Record<string,string>={
 write:'落笔',stroke:'字阵读秒',collect:'获得校准',launch:'出手',impact:'命中',shock:'第三击震波',link:'连接友军',heal:'恢复生命',
 break:'护盾破裂',restore:'护盾回充',shield:'补充护盾','shield-hit':'护盾受击',plate:'装甲受击',wedge:'穿甲首击',
 shorten:'减速缩短',fusion:'融合',rank:'独席授衔',arrival:'到场',inherit:'接过铭牌',close:'石门闭合',absorb:'拦截伤害',
 'eye-air':'双眼对空聚焦','eye-ground':'双眼交叉扫地','phase-mark':'相位标记','phase-close':'校射闭合',collapse:'内爆',pierce:'切穿后靶',heat:'切割加热',blast:'心灵爆裂',reflux:'能量回流',intercept:'截击双弹离架',carry:'保留炮膛余能','orb-wing':'终点横弧','orb-end':'灵能球消散','orb-contact':'球弧命中',unlink:'接力结束',
 shift:'进入灵体',avoid:'躲开攻击',orb:'释放灵能球',charged:'熔炉充满',cone:'喷发熔光',side:'副炮开火',seal:'封印保命',unseal:'圣龛解除',
};
function describeEvent(e:NonNullable<typeof world.expedition.archaeology>['log'][number]){
 const card=ARC_BY_ID[('ARC-'+e.card) as keyof typeof ARC_BY_ID].name;
 const target=e.target?' · '+e.target+' 号':'';
 const value=['impact','heal','restore','shield','absorb','inherit'].includes(e.phase)?' '+e.amount.toFixed(1)+' 点':'';
 return e.at.toFixed(2)+' 秒　'+card+'　'+(battleActions[e.phase]??'生效')+value+target;
}
function refresh(){
 status.value=error||(busy?'载入原版资源中':world.phase==='lost'?'小队已覆灭':seconds(world.time)+' 秒');
 button('pause').textContent=world.paused?'播放':'暂停';
 if(!ready){summary.value='';return;}
 const s=world.expedition.archaeology;
 summary.value='我方出手 '+world.allies().reduce((n,v)=>n+(v.shotSequence??0),0)+' 轮 · 击杀 '+world.stats.kills+' · 在场敌人 '+[...world.entities.values()].filter(v=>v.hp>0&&v.team==='enemy').length;
 if(option.id==='ARC-N03'){
  const family=world.expedition.familySlots[0],seats=configuredSeats(world,family)??5;
  summary.value+=' · 编制 '+seats+' 人 · 荣耀威力与血盾 +'+gloryBonus(world,seats)+'%';
 }
 if(details.open)records.textContent=world.allies().map(v=>(specialUnitName(v)||SC2_UNITS[v.unitType].zh)+'　'+rankLabel(v.rank)+
  '　生命 '+Math.ceil(v.hp)+'/'+Math.ceil(v.maxHp)+'　盾 '+Math.ceil(v.shield??0)+'/'+Math.ceil(v.maxShield??0)+
  '　双甲 '+v.armor.toFixed(1)+'/'+(v.shieldArmor??0).toFixed(1)+(v.weaponDamage>0?'　武器 '+v.weaponDamage.toFixed(1)+'　间隔 '+v.attackPeriod.toFixed(2)+' 秒　射程 '+v.attackRange.toFixed(1):'')).join('\n')+'\n'+(s?.log??[]).slice(-20).map(describeEvent).join('\n')+(option.id==='ARC-G02'||option.id==='ARC-B08'&&option.cargo==='blast'?'\n'+[...world.entities.values()].filter(t=>t.team==='enemy').map(t=>'靶 '+t.id+'　生命 '+t.hp.toFixed(1)+' / '+t.maxHp).join('\n'):'');
}
let contextLost=false,departing=false;
const recoveryKey='arc-trial-context-recovery';
function recoverTrial(){
 if(departing||sessionStorage.getItem(recoveryKey)===location.search)return;
 sessionStorage.setItem(recoveryKey,location.search);departing=true;location.reload();
}
window.addEventListener('pagehide',e=>{
 if(e.persisted)return;
 departing=true;ready=false;audio.reset();void audio.context?.close();
 view.renderer.dispose();view.renderer.forceContextLoss();
});
canvas.addEventListener('webglcontextlost',()=>{
 if(departing)return;
 setTimeout(recoverTrial,2200);
 contextLost=true;ready=false;world.paused=true;audio.reset();warmed.clear();
 error='画面连接中断，等待显卡恢复。可点重放重新载入当前场景。';syncControls();refresh();
});
canvas.addEventListener('webglcontextrestored',()=>{
 // Discard the interrupted shader queue and every material tied to the old
 // context. One recovery attempt per scene avoids loops on a failing driver.
 recoverTrial();
});

async function load(next:ShowcaseOption=option){
 if(busy)return;
 busy=true;ready=false;error='';option=next;
 try{
  const query=location.pathname+optionQuery(option.id,option.rank,option)+(unit?'&unit='+unit:'')+(initialTime?'&at='+initialTime:'');
  history.replaceState(null,'',query);
  view.initialAssetsLoaded=false;
  await view.waitForPendingAssets();
  const fresh=scenario(option);focus=fresh.focus;
  const snapshot=fresh.world.captureRun();
  world.restoreRun(snapshot);view.resetRun();audio.resumeAt(world);
  syncControls();refresh();
  const cacheEpoch=view.cacheEpoch;
  await view.prepareCurrentAssets(undefined,false,undefined,true);
  if(cacheEpoch!==view.cacheEpoch)warmed.clear();
  await view.warmPresentationBatches();
  await audio.prepareBanks({...audioPreloadBanks('protoss',1,world.entities.values(),true,true),retirePrevious:true});
  const warmKey=[unit,option.id,option.rank>0,option.cargo,view.contextEpoch,view.cacheEpoch].join('/');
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
  if(!contextLost){acc=0;last=performance.now();ready=true;sessionStorage.removeItem(recoveryKey);}
 }catch(e){if(!contextLost){error=e instanceof Error?e.message:String(e);console.error(e);}}
 finally{busy=false;syncControls();refresh();}
}
function replay(next?:ShowcaseOption){if(contextLost){location.reload();return;}void audio.start();void load(next);}
select.addEventListener('change',()=>{
 const id=select.value;if(!isArcId(id))return;
 // A different card can replace an entire army, its animation atlases and
 // its audio. Give the old WebGL document back before creating the next one.
 departing=true;ready=false;
 location.replace(location.pathname+optionQuery(id,1,{...option,id,rank:1,cargo:'solo'}));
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
Object.assign(window,{archaeologyShowcase:{report,load,
 weaponFrame:()=>{const {modelDraws,activeRequests,missing,models}=view.sourceCombatEffects.player.report();return {modelDraws,activeRequests,missing,models,contextEpoch:view.contextEpoch,gpu:{...view.renderer.info.memory,programs:view.renderer.info.programs?.length},pcmBytes:audio.pcmBytes(),
  targets:[...world.entities.values()].filter(t=>t.team==='enemy').map(t=>({id:t.id,hp:t.hp,max:t.maxHp,x:t.x,z:t.z,air:t.flying})),eyes:world.expedition.archaeology?.eyes,
  red:world.combatAllies.filter(u=>u.arcSphere?.kind==='red').map(u=>({pose:view.sampledHandPose(u),shots:u.shotSequence??0,fields:world.expedition.archaeology?.fields.filter(f=>f.source===u.id&&f.card==='B01').map(f=>({start:f.writtenTick/60,active:f.activeTick/60}))})),
  flightCount:world.weaponFlights.filter(f=>f.source.arcForm).length,
  fighters:[...world.entities.values()].filter(u=>u.summonKind==='interceptor'&&u.hp>0).map(u=>({id:u.id,owner:u.summonOwnerId,x:u.x,z:u.z,shots:u.shotSequence})),
  fighterDraws:view.gpu.get('interceptor')?.count??0,
  forms:world.combatAllies.filter(u=>u.arcForm).map(u=>({id:u.id,form:u.arcForm,round:u.shotSequence,windup:u.windup,at:u.lastShotAt}))};},
 setCombatDetail:(detail:'full'|'medium'|'low')=>{view.setCombatPreset(detail);view.render(TUNING.step,1);return report();},
 advance(seconds:number){
  if(ready){world.paused=false;world.advance(seconds);world.paused=true;audio.update(world);const start=performance.now();view.render(TUNING.step,1);drawMilliseconds=performance.now()-start;refresh();}
  return report();
 },
}});
requestAnimationFrame(frame);
void load();
