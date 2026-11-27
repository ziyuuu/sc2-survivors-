import {mix,plus,PsiInk,type V} from './psionic-ribbons';
const blue=0x294fc6,ice=0x3e91ed;
type Aim={angle:number;age:number};
export function handPose(center:V,clock:number,heading:number,aim?:Aim){
 const half=Math.floor(clock/1.4),f=clock/1.4-half,swing=f<.25?-.70-.20*Math.sin(f/.25*Math.PI/2):f<.70?-.9+1.8*(.5-.5*Math.cos((f-.25)/.45*Math.PI)):.9-.20*(f-.70)/.30;
 const sign=half%2?-1:1,cut=aim?Math.max(0,1-aim.age/.38):0;
 const axis=heading+(aim?Math.atan2(Math.sin(aim.angle-heading),Math.cos(aim.angle-heading))*cut:0),yaw=axis+sign*(cut?(.78-1.6*Math.min(1,aim!.age/.24))*cut+swing*(1-cut):swing);
 const base=plus(center,-.56*Math.cos(axis)+.62*Math.sin(axis),2.6,-.56*Math.sin(axis)-.62*Math.cos(axis));
 const dx=Math.cos(yaw),dz=Math.sin(yaw),rot=(p:V,r:number,y:number,side:number):V=>plus(p,dx*r-dz*side,y,dz*r+dx*side);
 const opening=Math.sin(Math.PI*Math.min(1,Math.max(0,(f-.18)/.62))),extension=.3+.7*opening;
 const elbow=rot(base,.61,.45-.42*extension,-.78),wrist=rot(elbow,.52+.54*extension,-.33+sign*swing*.32,.43+.36*(1-extension));
 const palm=rot(wrist,.39,.06,.05),fingers:V[][]=[];
 for(let j=0;j<4;j++){
  const spread=(j-1.45)*.14,length=[.48,.55,.5,.39][j],curl=.29*(1-extension);
  const knuckle=rot(palm,.02,.015*Math.sin(j),spread),joint=rot(knuckle,length*.58,.09-curl,spread*.34),tip=rot(joint,length*.42,-.07-curl,spread*.2);
  fingers.push([knuckle,joint,tip]);
 }
 const thumb=rot(wrist,.12,.02,-.25);fingers.unshift([thumb,rot(thumb,.12,-.02,-.24),rot(thumb,.33,-.12,-.28)]);
 return {base,elbow,wrist,palm,fingers,rot,cut};
}
export function drawHand(ink:PsiInk,center:V,clock:number,heading:number,rank:number,low:boolean,aim?:Aim){
 const h=handPose(center,clock,heading,aim),{base,elbow,wrist,palm,rot}=h;
 // Cross-sections taper across deltoid, triceps, and two separated forearm bones.
 const muscle=(a:V,b:V,girth:number,n:number)=>{
  for(let i=0;i<n;i++){const q=i*2*Math.PI/n,rad=girth*(1+.08*Math.sin(clock*6+q));
   const axis=(t:number,r:number)=>rot(mix(a,b,t),0,Math.cos(q)*r,Math.sin(q)*r);
   ink.stroke([axis(0,.05),axis(.25,rad),axis(.65,rad*.88),axis(.94,.06)],i%2?.057:.094,i%3?blue:ice,i%3?.78:.72);
  }
 };
 ink.arc(base,.24,clock*.4,5.5,.075,0x3344b9,.75,.16);
 muscle(base,elbow,.23,low?3:3+rank);
 const forearm=(side:number)=>[rot(elbow,0,.02,side*.14),rot(mix(elbow,wrist,.30),0,.085,side*.17),rot(mix(elbow,wrist,.76),0,.02,side*.125),rot(wrist,0,0,side*.05)];
 for(const side of [-1,1]){const ridge=forearm(side);ink.stroke(ridge,.094,blue,.89);const pulse=(clock*.9+side*.21+1)%1;
  ink.spark(mix(ridge[0],ridge[2],pulse),mix(ridge[0],ridge[2],Math.min(1,pulse+.23)),.041,ice,.83,.075,pulse*11);}

 ink.stroke([rot(base,0,.11,-.14),rot(elbow,-.08,.08,-.2),rot(wrist,0,.08,-.12)],.079,0x344bc2,.72);
 for(let i=0;i<5;i++){const finger=h.fingers[i];ink.stroke([wrist,...finger],i===0?.073:.060,h.cut>.78&&i===1?0xd9f6ff:i===1?ice:0x3464ca,.88);
  if(!low)ink.stroke(finger.map((p,k)=>rot(p,0,.036,k===2?0:.059)),.026,ice,.54);}
 ink.stroke([h.fingers[0][0],wrist,rot(palm,0,.02,.22),h.fingers[4][0],h.fingers[2][0],h.fingers[1][0]],.055,blue,1);
 const past=handPose(center,Math.max(0,clock-.12),heading,aim);
 for(const j of [1,4])ink.stroke([past.fingers[j][2],mix(past.fingers[j][2],h.fingers[j][2],.65),h.fingers[j][2]],.055,ice,.38+h.cut*.43);
}
