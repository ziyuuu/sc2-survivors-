import {ARC_GLYPHS} from '../../data/protoss-archaeology';
import type {World} from '../../simulation/world';
import type {Point} from '../../simulation/types';
import type {ArcField} from '../../simulation/combat/archaeology-state';
import type {PsiInk,V} from './psionic-ribbons';
import type {ArcMount} from './archaeology-battle';

/** A field carries its writer and birth generation across saving and restoring. */
export function redInscription(w:World,id:number,bornAt:number){
 return w.expedition.archaeology?.fields.find(f=>f.card==='B01'&&f.source===id&&f.generation===bornAt&&w.tick>=f.writtenTick&&w.tick<f.activeTick+24);
}

const glyphs=new Map(ARC_GLYPHS.flatMap(g=>{
 const paths=g.strokes.split(/\s+(?=M)/).map(s=>Array.from(s.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g),m=>[(+m[1]-8)/16,(+m[2]-8)/16]));
 return g.cards.map(card=>[card,{paths,color:parseInt(g.color.slice(1),16)}] as const);
}));
function placements(f:ArcField){
 const ring=(n:number,r:number,reverse=false)=>Array.from({length:n},(_,i)=>{
  const a=i*Math.PI*2/n*(reverse?-1:1);return [Math.cos(a)*r,Math.sin(a)*r,a+Math.PI/2];
 });
 switch(f.card){
  case 'B01':return ring(6,f.radius*.83);
  case 'N01':return [...ring(8,f.radius*.86),...ring(4,1.55,true)];
  case 'N05':return ring(3,2.8);
  case 'N09':return ring(4,1.4);
  case 'G04':case 'N04':return [[0,-1.6,0],[0,0,0],[0,1.6,0]];
  case 'N06':return [-1.65,0,1.65].flatMap(x=>[[-.66,x,0],[.66,x,0]]);
  case 'B06':return [-.96,0,.96].map(a=>[Math.sin(a)*1.8,(Math.cos(a)-1)*1.65,a]);
  case 'O03':return [[-1,0,-Math.PI/2],[1,0,Math.PI/2]];
  case 'P05':return [[0,-1,0],[0,0,0],[0,1,0]];
  default:return [[0,0,0]];
 }
}
export function drawArcGlyphs(k:PsiInk,w:World,ground:(p:Point)=>number,low:boolean,visible:(p:Point)=>boolean,socket?:ArcMount){
 const s=w.expedition.archaeology;if(!s)return;
 for(const f of s.fields){
  const glyph=glyphs.get('ARC-'+f.card);if(!glyph||!visible(f.center))continue;
  const ink=Math.min(1,Math.max(0,(w.tick-f.writtenTick+1)/(f.activeTick-f.writtenTick)),Math.max(0,(f.expireTick-w.tick)/15));
  const marks=placements(f),size=f.card==='W06'||f.card==='G06'?2.7:f.card==='G04'||f.card==='N04'?1.12:1.35;
  const alpha=w.tick<f.activeTick?.3:f.closed?.42:.93;
  const terrainPoint=(a:number,b:number,lift=.032):V=>{
   const p={x:f.center.x+a*f.axis.z+b*f.axis.x,z:f.center.z-a*f.axis.x+b*f.axis.z};return [p.x,ground(p)+lift,p.z];
  };
  const elapsed=(w.tick-f.activeTick)/60;
  if(f.card==='N04'){
   const latch=w.tick>=f.activeTick?1:ink;
   for(const side of [-1,1]){const z=side*f.length/2;
    k.stroke([terrainPoint(-.5,z),terrainPoint(-.5,z,.16+latch*.48),terrainPoint(0,z-side*.48,.26+latch*.52)],.095,glyph.color,alpha);
    if(f.closed)k.stroke([terrainPoint(.18,z),terrainPoint(.18,z-side*.7,.16),terrainPoint(.18,side*.05,.12)],.08,glyph.color,.58);
   }
  }
  if((f.card==='N05'||f.card==='B06'||f.card==='N09')&&elapsed>=0){
   const n=f.card==='N09'&&w.expedition.archaeology?.ranks['ARC-W04']?3:f.card==='N09'?4:3;
   for(let j=0;j<n;j++){
    const lit=j<f.nextShot,progress=j===f.nextShot?elapsed%1:0;
    const a=(j-(n-1)/2)*.48;k.stroke([terrainPoint(a-.1,0),terrainPoint(a,.22),terrainPoint(a+.11,.06)],lit?.092:.05,glyph.color,lit?.98:.25+.7*progress);
   }
  }
  if(f.card==='O03'&&elapsed>=0){
   // The written exits stay fixed while the two strokes converge and open.
   const outward=elapsed>.6,phase=outward?Math.min(1,(elapsed-.6)/.6):Math.max(0,1-elapsed/.6);
   for(const side of [-1,1]){const x=side*(.17+phase*f.radius*.75);
    k.stroke([terrainPoint(x-side*.52,-.28),terrainPoint(x,0,.18),terrainPoint(x-side*.52,.28)],.13,0xc58b48,alpha);
    if(!low)k.stroke([terrainPoint(x-side*.6,-.29),terrainPoint(x-side*.08,0,.15),terrainPoint(x-side*.6,.29)],.23,0x493049,.65);
   }
  }
  let tip:V|undefined;
  for(let i=0;i<marks.length;i++){
   const [ox,oz,rotation]=marks[i],ca=Math.cos(rotation),sa=Math.sin(rotation);
   const length=Math.max(0,Math.min(1,ink*marks.length-i))*glyph.paths.reduce((n,p)=>n+p.length-1,0);
   let remaining=length;
   const point=(x:number,z:number):V=>{
    const a=ox+size*(x*ca-z*sa),b=oz+size*(x*sa+z*ca);
    const p={x:f.center.x+a*f.axis.z+b*f.axis.x,z:f.center.z-a*f.axis.x+b*f.axis.z};
    return [p.x,ground(p)+.025,p.z];
   };
   for(const path of glyph.paths){
    if(remaining<=0)break;
    const points:V[]=[point(path[0][0],path[0][1])];
    for(let n=1;n<path.length&&remaining>0;n++){
     const t=Math.min(1,remaining),a=path[n-1],b=path[n];
     points.push(point(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t));remaining-=t;
    }
    if(points.length<2)continue;
    tip=points[points.length-1];
    if(!low)k.stroke(points,.12,glyph.color,.28*alpha);
    k.stroke(points,low?.085:.061,glyph.color,alpha);
   }
  }
  if(f.card==='B01'&&w.tick<f.activeTick&&tip&&socket){
   const caster=w.entities.get(f.source);
   if(caster?.hp&&caster.arcSphere?.kind==='red'&&caster.bornAt===f.generation){
    const hand=socket(caster,'Left');
    if(hand){const joint:V=[hand[0]*.6+tip[0]*.4,hand[1]*.6+tip[1]*.4+.32,hand[2]*.6+tip[2]*.4];
     k.stroke([hand,joint,tip],.105,0xe94b67,.96);
     if(!low)k.stroke([hand,joint,tip],.21,0xbd244d,.32);
    }
   }
  }
 }
}
