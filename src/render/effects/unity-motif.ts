import type {UnityShort} from '../../data/protoss-unity';
import {plus,type PsiInk,type V} from './psionic-ribbons';

type Figure='duet'|'nocturne'|'chord'|'suite'|'cadence'|'lament'|'answer'|'prelude';
const motifs:Partial<Record<UnityShort,Figure>>={G04:'duet',G05:'nocturne',N02:'chord',N03:'suite',O02:'cadence',B05:'lament',B09:'answer',P05:'chord',P06:'prelude'};

// A pitched note head tilts beneath a tapered stem. The head, stem and ligatures
// share the camera plane, so they keep their silhouette on every terrain slope.
export function drawMusic(k:PsiInk,id:UnityShort,rank:number,anchor:V,age:number,low:boolean){
 const figure=motifs[id];if(!figure||age<0||age>=1.05)return;
 const t=age/1.05,envelope=Math.min(1,.45+age*8)*Math.min(1,(1-t)*4);
 const down=figure==='lament',gold=figure==='cadence',legato=figure==='nocturne'||down;
 const hue=gold?0xffce87:legato?0xd99bea:figure==='suite'?0xaeacff:0x80dafa;
 const size=(gold?1.09:.98)*(1+.085*(rank-1));
 const p=plus(anchor,0,.78+(down?-.35:.42)*t,0);
 const pos=(x:number,y:number)=>k.onScreen(p,(x+.15*t)*size,y*size);
 const path=(pts:number[][],width:number,color=hue,opacity=1)=>k.stroke(pts.map(([x,y])=>pos(x,y)),width*size,color,envelope*opacity);
 const head=(x:number,y:number,open=false)=>{
  const ring=Array.from({length:13},(_,i)=>{const theta=i*Math.PI/6,dx=.13*Math.cos(theta),dy=.082*Math.sin(theta);return [x+dx-.32*dy,y+.33*dx+dy];});
  path(ring,.036);
  if(!open)k.fillLoop(pos(x,y),ring.map(([rx,ry])=>pos(rx,ry)),hue,envelope*.88);
 };
 function note(x:number,y:number,top:number,flag=false,open=false){
  head(x,y,open);path([[x+.12,y+.02],[x+.12,top]],.052);
  if(flag)path([[x+.12,top],[x+.19,top-.065],[x+.34,top-.14],[x+.38,top-.22],[x+.31,top-.31]],.053);
 }
 switch(figure){
  case 'duet':case 'suite':{
   const suite=figure==='suite';note(-.32,-.12,.49);note(.16,suite?.10:-.02,.63);
   path([[-.20,.49],[.28,.63]],.068);
   if(suite)path([[-.20,.35],[.28,.49]],.048);break;}
  case 'chord':head(-.09,.08);head(.11,.23);note(-.09,-.12,.65);break;
  case 'nocturne':case 'lament':note(-.12,-.12,.53,false,true);
   path([[.08,-.25],[.22,-.27],[.37,-.23],[.50,down?-.33:-.16]],.032);break;
  case 'cadence':note(-.31,-.10,.55);note(.14,.04,.63,false,true);
   path([[-.19,.55],[.26,.63]],.065);path([[.53,-.18],[.53,.69]],.035);break;
  default:note(-.12,-.11,.53,true,figure==='prelude');
 }
 if(rank>1&&!low)path([[-.30,-.32],[-.12,-.36],[.11,-.36],[.28,-.33]],.022,rank===3?0xffcf87:0xb6e7ff,.8);
}
export const hasMusic=(id:UnityShort)=>Boolean(motifs[id]);
