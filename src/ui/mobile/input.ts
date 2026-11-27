import {callFleet} from '../../simulation/missions/fleet';
import {CanvasPinch} from './canvas-pinch';
import {wheelZoomDelta} from '../../render/scene/camera-controller';
import {battleInputCapture} from '../presentation/input-capture';
import {World} from '../../simulation/world';
import type {Point} from '../../simulation/types';
import type {ControlSettings} from '../controls/settings';
import {activateBattleAction,actionForCode} from '../controls/battle-actions';
import {familyAbilityState} from '../../simulation/combat/family-actions';

type BattlePointer={canvas:HTMLCanvasElement;zoom?:()=>number;setZoom?:(value:number)=>void;adjustZoom?:(delta:number)=>void;resetZoom?:()=>void;inspect?:(x:number,y:number)=>boolean;pick:(x:number,y:number,touch:boolean)=>{point:Point}|null;pickMove?:(x:number,y:number)=>{point:Point}|null;previewTarget?:(point:Point|null)=>void};
export class Input {
 keys=new Set<string>();stick={x:0,z:0};pointer:number|null=null;
 private cancelTap=()=>{};private cancelTarget=()=>{};private cancelGesture=()=>{};
 reset(){this.cancelGesture();this.cancelTarget();this.cancelTap();this.keys.clear();this.release();this.world.resetDirectionalInput();}
 constructor(readonly world:World,readonly joystick:HTMLElement,readonly onPause:()=>void,readonly settings:ControlSettings,battle:BattlePointer){
  let tap:{id:number;x:number;y:number;at:number;cancelled:boolean}|null=null;
  const canvas=battle.canvas,canAct=()=>!battleInputCapture()&&world.phase==='battle'&&!world.paused&&!world.requiresPlayerDecision&&document.body.dataset.battleActionsReady!=='false';
  const pinch=new CanvasPinch(()=>battle.zoom?.()??1,value=>battle.setZoom?.(value));
  const pressed=new Set<number>();
  canvas.addEventListener('pointerdown',e=>{if(canAct()){pressed.add(e.pointerId);world.battlefieldPointerHeld=true;}});
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&canAct())world.battlefieldCursorUntil=world.time+.08;});
  const released=(e:PointerEvent)=>{if(pressed.delete(e.pointerId)&&!pressed.size)world.battlefieldCursorUntil=0;world.battlefieldPointerHeld=pressed.size>0;};
  window.addEventListener('pointerup',released);window.addEventListener('pointercancel',released);
  this.cancelGesture=()=>{pressed.clear();world.battlefieldCursorUntil=0;world.battlefieldPointerHeld=false;pinch.cancel();};
  window.addEventListener('orientationchange',()=>{pinch.cancel();this.cancelTap();});
  let target:Point|null=null,targetKind:'stalker'|'strategic'|'tactical'|'fleet'|null=null;const transferPanel=document.createElement('aside');transferPanel.id='transfer-picker';transferPanel.className='console';transferPanel.hidden=true;document.querySelector('#interface')?.append(transferPanel);
  const preview=()=>{battle.previewTarget?.(target);if(targetKind==='stalker'&&target){const result=familyAbilityState(world,'stalker',target);const status=transferPanel.querySelector('[role=status]');if(status)status.textContent=result.reason||'落点可用';const button=transferPanel.querySelector<HTMLButtonElement>('[data-transfer-confirm]');if(button)button.disabled=!result.enabled;}};
  this.cancelTarget=()=>{const hadTarget=target!==null||targetKind!==null;target=null;targetKind=null;if(!transferPanel.hidden)transferPanel.hidden=true;if(document.body.dataset.targetFamily!==undefined)delete document.body.dataset.targetFamily;if(canvas.style.cursor)canvas.style.cursor='';if(hadTarget)preview();};
  const confirmTarget=()=>{if(!target||!canAct())return;if(targetKind==='fleet'){if(callFleet(world,target)){this.cancelTarget();world.announce('舰队部署已确认');}else world.announce('请在可见空域选择可用落点');return;}if(targetKind==='tactical'){if(world.castTactical(target)){this.cancelTarget();world.announce('棱镜扫射');}return;}if(targetKind==='strategic'){if(world.commitStrategicStrike(target)){this.cancelTarget();world.announce('战略打击已确认');}else world.announce('无法在此处发动打击');return;}if(world.castFamilyAbility('stalker',target)){this.cancelTarget();world.announce('闪烁已施放');}};
  transferPanel.addEventListener('click',e=>{const button=(e.target as HTMLElement).closest<HTMLButtonElement>('button');if(!button)return;if(button.hasAttribute('data-transfer-cancel'))this.cancelTarget();else if(button.hasAttribute('data-transfer-confirm'))confirmTarget();});
  document.addEventListener('sc2-target-family',e=>{const kind=(e as CustomEvent).detail;if((kind!=='stalker'&&kind!=='strategic'&&kind!=='tactical'&&kind!=='fleet')||!canAct())return;this.cancelTarget();this.cancelTap();this.keys.clear();this.release();world.resetDirectionalInput();world.cancelOrder();targetKind=kind;target={x:world.anchor.x,z:world.anchor.z};document.body.dataset.targetFamily=kind;canvas.style.cursor='crosshair';if(kind==='fleet'){transferPanel.innerHTML='<strong>呼叫舰队</strong><p>选择部署位置 · 三舰跟随协战 60 秒</p><button data-transfer-confirm>确认部署</button><button data-transfer-cancel>取消</button>';transferPanel.hidden=false;}else if(kind==='tactical'){transferPanel.innerHTML='<strong>棱镜扫射</strong><p>选择扫射方向</p><button data-transfer-confirm>确认扫射</button><button data-transfer-cancel>取消</button>';transferPanel.hidden=false;}else if(kind==='strategic'){transferPanel.innerHTML='<strong>战略打击</strong><p>选择区域，或在当前位置确认。</p><button data-transfer-confirm>确认打击</button><button data-transfer-cancel>取消</button>';transferPanel.hidden=false;}else{transferPanel.innerHTML='<strong>追猎者闪烁</strong><p role="status"></p><button data-transfer-confirm>确认闪烁</button><button data-transfer-cancel>取消</button>';transferPanel.hidden=false;}transferPanel.tabIndex=-1;transferPanel.focus();preview();world.announce(kind==='fleet'?'选择舰队落点 · 点击确认 · Esc 取消':kind==='tactical'?'选择扫射方向 · 点击或A确认 · Esc／B取消':kind==='strategic'?'选择打击区域 · 点击或A确认 · Esc／B取消':'选择闪烁落点 · 点击确认／手柄左摇杆＋A · Esc／B取消');});
  document.addEventListener('sc2-target-cancel',()=>this.cancelTarget());
  document.addEventListener('sc2-target-confirm',confirmTarget);
  document.addEventListener('sc2-target-nudge',e=>{if(!target||!canAct())return;const d=(e as CustomEvent<Point>).detail;if(Number.isFinite(d?.x)&&Number.isFinite(d?.z)){target={x:target.x+d.x,z:target.z+d.z};preview();}});
  this.cancelTap=()=>{const id=tap?.id;tap=null;if(id!==undefined&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);};
  document.addEventListener('sc2-inspection-open',()=>this.reset());window.addEventListener('blur',()=>this.reset());document.addEventListener('visibilitychange',()=>{if(document.hidden)this.reset();});
  settings.listeners.add(()=>{this.reset();world.cancelOrder();});
  window.addEventListener('keydown',e=>{
   const el=e.target instanceof HTMLElement?e.target:null,code=e.code;
   if(el?.closest('input,select,textarea,[contenteditable=true]')||e.ctrlKey||e.altKey||e.metaKey)return;
   if(e.repeat){if(actionForCode(code)||code==='Enter')e.preventDefault();return;}
   if(code==='Escape'){if(target){this.cancelTarget();e.preventDefault();return;}if(world.talentTransferPlan){world.cancelTalentTransfer();e.preventDefault();return;}const close=document.querySelector<HTMLButtonElement>('#unit-inspector.inspect-open [data-inspect-close]');if(close){close.click();e.preventDefault();return;}onPause();return;}
   if(el?.closest('button,summary')&&(code==='Enter'||code==='Space'))return;
   if(target&&code==='Enter'){e.preventDefault();confirmTarget();return;}
   if(!canAct()||el?.closest('dialog[open],#overlay:not([hidden])'))return;
   if(el?.closest('#battle-console,#minimap')&&code.startsWith('Arrow'))return;
   if(['PageUp','PageDown','Home'].includes(code)){e.preventDefault();if(code==='Home')battle.resetZoom?.();else battle.adjustZoom?.(code==='PageUp'?.1:-.1);return;}
   const action=actionForCode(code);if(action){e.preventDefault();activateBattleAction(world,action);return;}
   if(target)return;
   if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code))e.preventDefault();
   this.keys.add(code);
  });
  window.addEventListener('keyup',e=>this.keys.delete(e.code));
  const command=(e:PointerEvent,inspected=false)=>{
   if(!inspected&&canAct()&&!target&&e.button===0&&battle.inspect?.(e.clientX,e.clientY))return;
   if(!canAct()||(!target&&!settings.pointerMoves(e.pointerType))||this.pointer!==null)return;
   const hit=!target&&battle.pickMove?battle.pickMove(e.clientX,e.clientY):battle.pick(e.clientX,e.clientY,e.pointerType!=='mouse');if(hit){if(target){target=hit.point;preview();confirmTarget();}else world.issueMove(hit.point);}
  };
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{if(!canAct()||e.ctrlKey||e.metaKey)return;e.preventDefault();battle.adjustZoom?.(wheelZoomDelta(e.deltaY,e.deltaMode,canvas.clientHeight));},{passive:false});
  canvas.addEventListener('pointerdown',e=>{
   if(!canAct())return;
   if(e.pointerType==='touch'){e.preventDefault();canvas.setPointerCapture(e.pointerId);if(pinch.down(e.pointerId,e.clientX,e.clientY)){tap=null;return;}}
   if(!target&&e.pointerType==='mouse'&&e.button===0&&battle.inspect?.(e.clientX,e.clientY)){e.preventDefault();return;}
   if(!target&&!settings.pointerMoves(e.pointerType)&&e.pointerType==='mouse')return;
   if(e.pointerType==='mouse'){if(e.button===2||e.button===0){e.preventDefault();command(e,!target&&e.button===0);}return;}
   if(tap){tap.cancelled=true;return;}if(!e.isPrimary||e.button!==0||this.pointer!==null)return;
   e.preventDefault();tap={id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now(),cancelled:false};canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch'){if(!canAct()){pinch.cancel();tap=null;}else pinch.move(e.pointerId,e.clientX,e.clientY);if(pinch.active)return;}if(target&&canAct()){const hit=battle.pick(e.clientX,e.clientY,e.pointerType!=='mouse');if(hit){target=hit.point;preview();}}if(tap?.id===e.pointerId&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>12)tap.cancelled=true;});
  canvas.addEventListener('pointerup',e=>{if(e.pointerType==='touch'){const suppressed=pinch.up(e.pointerId);if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(suppressed){tap=null;return;}}if(tap?.id!==e.pointerId)return;const t=tap;tap=null;
   if(!t.cancelled&&performance.now()-t.at<450&&Math.hypot(e.clientX-t.x,e.clientY-t.y)<=12)command(e);
   if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
  });
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{const id=(e as PointerEvent).pointerId;pinch.cancel();pinch.up(id);if(tap?.id===id)tap=null;});
  joystick.addEventListener('contextmenu',e=>e.preventDefault());
  joystick.addEventListener('pointerdown',e=>{if(settings.touch!=='joystick'||this.pointer!==null||!canAct())return;e.preventDefault();this.pointer=e.pointerId;joystick.setPointerCapture(e.pointerId);this.updateStick(e);});
  joystick.addEventListener('pointermove',e=>{if(e.pointerId===this.pointer){e.preventDefault();this.updateStick(e);}});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(event,e=>{if((e as PointerEvent).pointerId===this.pointer)this.release();});
 }
 updateStick(e:PointerEvent){const r=this.joystick.getBoundingClientRect(),radius=r.width*.32;let x=(e.clientX-r.left-r.width/2)/radius,z=(e.clientY-r.top-r.height/2)/radius;const m=Math.hypot(x,z);if(m>1){x/=m;z/=m;}this.stick={x,z};this.joystick.style.setProperty('--stick-x',`${x*radius}px`);this.joystick.style.setProperty('--stick-y',`${z*radius}px`);}
 release(){this.world.resetDirectionalInput();const id=this.pointer;this.pointer=null;if(id!==null&&this.joystick.hasPointerCapture(id))this.joystick.releasePointerCapture(id);this.stick={x:0,z:0};for(const key of ['--stick-x','--stick-y'])if(this.joystick.style.getPropertyValue(key)!=='0px')this.joystick.style.setProperty(key,'0px');}
 poll(){
  if(battleInputCapture()||this.world.phase!=='battle'||this.world.paused||this.world.requiresPlayerDecision){this.reset();return;}
  if(document.body.dataset.targetFamily){this.world.resetDirectionalInput();return;}
  const keyboard=this.settings.desktop==='keyboard';
  this.world.input={x:this.stick.x+(keyboard?Number(this.keys.has('KeyD')||this.keys.has('ArrowRight'))-Number(this.keys.has('KeyA')||this.keys.has('ArrowLeft')):0),z:this.stick.z+(keyboard?Number(this.keys.has('KeyS')||this.keys.has('ArrowDown'))-Number(this.keys.has('KeyW')||this.keys.has('ArrowUp')):0)};
 }
}
