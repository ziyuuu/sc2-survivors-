import {eyePoint} from '../../simulation/combat/archaeology-guardian';
import type {World} from '../../simulation/world';
import type {VisualEvent,Point} from '../../simulation/types';
import type {WeaponFlight} from '../../simulation/combat/weapon-flight';
import {combatFxProfile} from './combat-fx-profile';
import type {SourceEffectRequest,SourcePlacement} from './source/types';
import {AIR_HEIGHT} from '../../data/terrain';

type Position=Point&{y:number};
type Mount=(e:VisualEvent,side?:string)=>Position;
type Draw=(model:string,key:string,age:number,p:SourcePlacement,options?:Partial<SourceEffectRequest>)=>void;

export function ancientFlightMounts(f:WeaponFlight):(string|undefined)[]{
 if(f.source.arcForm==='wrathwalker')return ['Head'];
 if(f.source.arcForm!=='scout')return [undefined];
 if(f.hits===2)return ['Left','Right'];
 return [f.primary===false?'Right':'Left'];
}

/** Keep the simulation's homing path and blend the launch socket to the true hit height. */
export function ancientFlightPosition(f:WeaponFlight,socket:Position,endY:number):Position{
 const traveled=Math.hypot(f.point.x-f.from.x,f.point.z-f.from.z);
 const remaining=Math.hypot(f.lastSeen.x-f.point.x,f.lastSeen.z-f.point.z);
 const blend=remaining/Math.max(.0001,traveled+remaining);
 return {x:f.point.x+(socket.x-f.from.x)*blend,z:f.point.z+(socket.z-f.from.z)*blend,y:endY+(socket.y-endY)*blend};
}

function launchEvent(f:WeaponFlight,y:number,endY:number):VisualEvent{
 const u=f.source;
 return {...f.from,serial:f.id,time:f.start,kind:'attack',entityId:u.id,unitType:u.unitType,modelKey:'arc.'+u.arcForm,shotSequence:u.shotSequence,
  facing:u.attackFacing,flying:u.flying,y,end:f.lastSeen,endY,siege:false,visualScale:u.visualScale};
}

export function drawAncientWeapons(w:World,mount:Mount,draw:Draw){
 if(!w.expedition.archaeology&&w.expedition.race!=='protoss')return;
 const height=(p:Point,flying?:boolean)=>(flying?AIR_HEIGHT:w.terrain?.height(p)??0)+.6;
 for(const f of w.weaponFlights){
  if(!f.source.arcForm||f.start>w.time||f.pendingLaunch)continue;
  const profile=combatFxProfile(f.source);
  if(!profile?.models.flight?.length)continue;
  const u=f.source,end={...f.lastSeen,y:height(f.lastSeen,f.targetFlying)};
  const event=launchEvent(f,height(f.from,u.flying),end.y);
  for(const side of ancientFlightMounts(f)){
   const from=mount(event,side),head=ancientFlightPosition(f,from,end.y);
   const direction={x:end.x-from.x,y:end.y-from.y,z:end.z-from.z};
   const age=w.time-f.start;
   for(const id of profile.models.flight)draw(id,'arc-flight:'+f.id+':'+(side??'gun'),age,{...head,from,direction,age:age*1.4,facing:Math.atan2(direction.x,direction.z)},{loop:true,phaseOrbDiameter:id==='DragoonWeapon'?1.10*(u.visualScale??1):undefined});
  }
 }

 // Receipts freeze the fired identity. A later refit, loss of its shooter, or
 // retargeting must not change an in-flight round or replay an old release.
 for(let i=w.visualEvents.length-1;i>=0;i--){
  const e=w.visualEvents[i],age=w.time-e.time;
  if(age>1.25)break;
  if(age<0||!e.modelKey?.startsWith('arc.')||(e.kind!=='attack'&&e.kind!=='projectile-impact'))continue;
  const profile=combatFxProfile(e);if(!profile)continue;
  const end={...e.end,y:e.endY},base='arc-event:'+e.serial+':';
  if(e.kind==='projectile-impact'||e.kind==='attack'&&profile.kind==='instant'){
   const shock=profile.key==='arc.wrathwalker'?e.supportRadius:undefined;
   for(const id of profile.models.impact??[])draw(id,base+id,age,shock?
    {...end,facing:e.facing,scale:shock,heightScale:1/shock}:{...end,facing:e.facing});
  }
  if(e.kind!=='attack')continue;
  const from=mount(e,profile.mounts?.[0]);
  if(profile.key==='arc.archon'&&age<.35)draw('ArchonAttackBeam',base+'arc',age,{...from,facing:e.facing,end,scale:.5},{hostedBeam:true});
  for(const id of profile.models.launch??[])if(age<.25)draw(id,base+id,age,{...from,facing:e.facing,end});
 }

 if(!w.expedition.archaeology)return;
 const state=w.expedition.archaeology;
 for(const [source,sweep] of Object.entries(state.eyes??{})){
  const age=w.time-sweep.at,duration=.54,u=w.entities.get(+source);
  if(age<0||age>duration||!u||u.hp<=0)continue;
  const focus=w.body(sweep.target)??sweep.center;
  const facing=Math.atan2(sweep.center.x-sweep.origin.x,sweep.center.z-sweep.origin.z);
  for(const side of [-1,1]){
   const p=sweep.air?focus:eyePoint(sweep,side,age/duration);
   const end={x:p.x,z:p.z,y:sweep.air?height(p,true):(w.terrain?.height(p)??0)+.035};
   const e:VisualEvent={serial:sweep.sequence,time:sweep.at,kind:'attack',entityId:u.id,unitType:u.unitType,modelKey:'arc.stone-guardian',shotSequence:sweep.sequence,x:u.x,z:u.z,y:height(u),flying:false,end:p,endY:end.y,facing:u.facing,siege:false,weaponPoseSeconds:age*1.4};
   const from=mount(e,side<0?'EyeLeft':'EyeRight'),key='eye:'+source+':'+sweep.sequence+':'+side;
   draw('StoneZealotEyeBeam',key,age,{...from,end,facing,scale:.62},{loop:true,hostedBeam:true,stopTime:sweep.at+duration});
   if(!sweep.air||side<0)draw('StoneZealotEyeBeamImpact',key+':burn',age,{...end,facing,scale:.45},{loop:true});
  }
 }
 for(const [id,b] of Object.entries(state.beams)){
  const u=w.entities.get(b.source),t=w.entities.get(+id);
  if(!u?.hp||!t?.hp||b.until<=w.time||b.after)continue;
  channel(u,t,'SentryChronoBeamBeam',b.start??0,undefined,t.id);
  draw('SentryChronoBeamImpact','relay-tip:'+id,w.time-(b.start??0),{x:t.x,z:t.z,y:height(t,t.flying),facing:t.facing,scale:.62},{loop:true});
 }
 for(const o of state.orbs){
  const age=w.time-o.at,d=Math.min(8,age*3.2),p={x:o.from.x+o.axis.x*d,z:o.from.z+o.axis.z*d};
  draw('VoidHighTemplarPsiOrbMissile','orb:'+o.id,age,{...p,y:height(p)+.35,facing:Math.atan2(o.axis.x,o.axis.z),scale:.64},{loop:true});
 }
 // Only the submitted cutter target receives the three segments, even when
 // the body has since selected another target. Restore from the saved cuts.
 for(const cut of w.expedition.archaeology.cuts){
  const u=w.entities.get(cut.source.id),t=w.entities.get(cut.target);
  if(!u?.hp||!t?.hp||t.bornAt!==cut.born)continue;
  channel(u,t,'LaserDrillTripodBiggerAttackBeam',cut.next-(3-cut.left)*.2);
 }
 for(let i=w.expedition.archaeology.log.length-1;i>=0;i--){
  const e=w.expedition.archaeology.log[i];if(w.time-e.at>.35)break;
  const age=w.time-e.at, from={...e.from,y:height(e.from,w.entities.get(e.source)?.flying)},end={...e.to,y:height(e.to,w.entities.get(e.target)?.flying)},facing=Math.atan2(end.x-from.x,end.z-from.z),key='ancient:'+e.serial;
  if(e.phase==='orb-contact'||e.phase==='orb-wing'||e.phase==='pierce'){
   draw(e.phase==='pierce'?'LaserDrillTripodBiggerAttackBeam':'VoidHighTemplarPsiOrbBeam',key,age,{...from,facing,end,scale:e.phase==='pierce'?.32:.65},{hostedBeam:true,loop:true});
  }
  if(e.phase==='blast'||e.phase==='collapse')draw(e.card==='B07'?'VoidHighTemplarMindBlastExplosion':'DragoonAttackImpact',key,age,{...end,facing,scale:e.phase==='blast'?.8:.52});
  if(e.phase==='heat'&&age<.13)draw('StoneZealotEyeBeamImpact',key+':hot',age,{...end,facing,scale:.2+.08*e.amount});
  if(e.phase==='strafe')draw('ScoutGroundAttackImpact',key,age,{...end,facing,scale:.78});
  if(e.phase==='orb-end')draw('VoidHighTemplarPsiOrbFinalImpactModel',key,age,{...end,facing,scale:.54});
  if(e.card!=='G05'||e.phase!=='launch')continue;
  const u=w.entities.get(e.source),t=w.body(e.target);
  if(u?.hp&&u.arcForm==='energizer'&&u.lastShotAt===e.at&&t?.hp)channel(u,t,'SentryAttackBeam',e.at);
 }
 for(const u of w.combatAllies){
  if(u.hp<=0||!u.arcForm)continue;
  if(u.arcForm==='wrathwalker'&&u.windup>0&&u.pendingTarget!==null){
   const t=w.body(u.pendingTarget);if(t?.hp)channel(u,t,'ColossusTaldarimChargedBeamPowerUpModel',w.time-(.9-u.windup),'Head');
  }
 }
 function channel(u:WeaponFlight['source'],t:Point&{flying?:boolean},id:string,start:number,side?:string,link?:number){
  const end={x:t.x,z:t.z,y:height(t,t.flying)},facing=Math.atan2(t.x-u.x,t.z-u.z);
  const e:VisualEvent={serial:0,time:start,kind:'attack',entityId:u.id,unitType:u.unitType,modelKey:u.modelKey,shotSequence:u.shotSequence,x:u.x,z:u.z,y:height(u,u.flying),flying:u.flying,end:t,endY:end.y,facing,siege:false};
  const from=mount(e,side);
  // The campaign drill spans a building. Match the field-mounted aperture
  // while leaving the spline ends on the actual cutter and target.
  const relay=id==='SentryChronoBeamBeam';
  const scale=relay?.5:u.arcForm==='megalith'?.38:1;
  // The Chrono Beam's only mesh is the surface that emits embers. The two
  // native ribbons form the visible beam between caster and recipient.
  draw(id,'arc-channel:'+u.id+':'+id+':'+(link??u.shotSequence),Math.max(0,w.time-start),{...from,end,facing,scale},{loop:true,hostedBeam:!side,mesh:relay?false:undefined});
 }
}
