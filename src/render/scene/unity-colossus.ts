import type {Point} from '../../simulation/types';

export interface ColossusPose extends Point {yaw:number;time:number;speed:number;turnSpeed:number;walking:boolean}
export function followColossus(previous:ColossusPose|undefined,center:Point,aim:Point|undefined,facing:number,time:number,holdHeading=false):ColossusPose{
 // Unpausing can present the preceding interpolated tick once. Hold the last pose.
 if(previous&&time<previous.time&&previous.time-time<=1/60+1e-8)return previous;
 if(!previous||time<previous.time||time-previous.time>.5){
  const yaw=aim?Math.atan2(aim.x-center.x,aim.z-center.z):facing;
  return {...center,time,yaw,speed:0,turnSpeed:0,walking:false};
 }
 const dt=time-previous.time;if(!dt)return previous;
 const dx=center.x-previous.x,dz=center.z-previous.z,distance=Math.hypot(dx,dz);
 const follow=Math.min(-Math.expm1(-dt*8),5*dt/Math.max(.001,distance));
 const x=previous.x+dx*follow,z=previous.z+dz*follow;
 const speed=previous.speed+(distance*follow/dt-previous.speed)*(-Math.expm1(-dt*7));
 const walking=speed>(previous.walking ? .34 : .78);
 const desired=aim?Math.atan2(aim.x-x,aim.z-z):walking&&!holdHeading?Math.atan2(dx,dz):previous.yaw;
 const angle=Math.atan2(Math.sin(desired-previous.yaw),Math.cos(desired-previous.yaw));
 const targetSpeed=Math.max(-2.5,Math.min(2.5,angle*5));
 const turnSpeed=previous.turnSpeed+Math.max(-9*dt,Math.min(9*dt,targetSpeed-previous.turnSpeed));
 return {x,z,time,speed,walking,yaw:previous.yaw+turnSpeed*dt,turnSpeed};
}

type Action='idle'|'move'|'attack'|'attackChannel'|'attackEnd';
export interface ShellSample {action:Action;seconds:number}
interface Clip {duration:number}
type Clips=(action:Action)=>Clip|undefined;
export class ColossusAnimation {
 private endAt=-Infinity;
 private lastTime=-Infinity;
 private sample?:ShellSample;
 private outgoing?:ShellSample;
 private changeAt=0;
 private walkTime=0;
 reset(){this.endAt=this.lastTime=-Infinity;this.outgoing=this.sample=undefined;this.walkTime=0;}
 update(time:number,p:ColossusPose,beam:{start:number;duration:number}|undefined,clip:Clips){
  if(time<this.lastTime||time-this.lastTime>.5)this.reset();
  const dt=Number.isFinite(this.lastTime)?Math.max(0,time-this.lastTime):0;
  this.lastTime=time;this.walkTime+=dt*Math.min(1.65,p.speed*.72);
  let action:Action,phase:number;
  if(beam){
   this.endAt=beam.start+beam.duration;
   if(time<beam.start){action='attack';phase=1-(beam.start-time)/.25;}
   else{action='attackChannel';phase=(time-beam.start)/beam.duration;}
  }else if(time<this.endAt+.68||!p.walking&&this.sample?.action==='attackEnd'&&time<this.endAt+1.35){
   action='attackEnd';phase=(time-this.endAt)/.68;
  }else{
   action=p.walking?'move':'idle';
   const d=clip(action)?.duration||1;phase=((p.walking?this.walkTime:time)%d)/d;
  }
  let seconds=Math.max(0,Math.min(1,phase))*(clip(action)?.duration??1);
  // The atlas blends two poses. Finish any active blend before changing its destination.
  if(this.outgoing&&this.sample&&action!==this.sample.action&&time-this.changeAt<.14){
   action=this.sample.action;seconds=this.sample.seconds;
  }
  if(this.sample&&action!==this.sample.action){
   this.outgoing=this.sample;this.changeAt=time;
  }
  const t=Math.min(1,Math.max(0,(time-this.changeAt)/.14));
  if(t>=1)this.outgoing=undefined;
  this.sample={action,seconds};
  return {...this.sample,from:this.outgoing,fromWeight:this.outgoing?1-t*t*(3-2*t):0};
 }
}
