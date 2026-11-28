import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {AnimationMixer,LoopOnce,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {chromium} from '@playwright/test';

// Reconstruct the four feet and moving pods from the shipped skeleton using the
// same clip clocks and crossfade weights submitted to the real skinned mesh.
async function loadLegSampler(){
 const glb=await readFile('public/assets/optimized/model.colossus.glb'),size=glb.readUInt32LE(12);
 const doc=JSON.parse(glb.toString('utf8',20,20+size)),binary=glb.subarray(28+size);
 for(const node of doc.nodes){delete node.mesh;delete node.skin;}
 for(const key of ['skins','meshes','materials','textures','images'])delete doc[key];
 doc.buffers=[{byteLength:binary.length,uri:'data:application/octet-stream;base64,'+binary.toString('base64')}];
 if(!globalThis.ProgressEvent)Object.defineProperty(globalThis,'ProgressEvent',{value:class{constructor(public type:string,options:object){Object.assign(this,options);}}});
 const asset=await new GLTFLoader().parseAsync(JSON.stringify(doc),'');
 const mixer=new AnimationMixer(asset.scene);
 const names:Record<string,string>={idle:'Stand',move:'Walk',attack:'Stand Channel Start',attackChannel:'Stand Channel',attackEnd:'Stand Channel End'};
 const bones=Array.from({length:4},(_,i)=>['SC2Physics_LegFoot_0'+i,'Pod_'+(i+1)]).flat().map(name=>{
  const node=asset.scene.getObjectByName(name);assert.ok(node,name);return node;
 });
 function positions(s:{action:string;seconds:number}){
  const clip=asset.animations.find(c=>c.name===names[s.action]);assert.ok(clip,s.action);
  mixer.stopAllAction();const action=mixer.clipAction(clip).reset().setLoop(LoopOnce,1);
  action.clampWhenFinished=true;action.play();mixer.setTime(s.seconds);asset.scene.updateMatrixWorld(true);
  return bones.map(n=>n.getWorldPosition(new Vector3()));
 }
 return (s:any)=>{
  const points=positions(s);
  if(s.from){const previous=positions(s.from);points.forEach((p,i)=>p.lerp(previous[i],s.fromWeight));}
  return points;
 };
}

const before=process.argv.includes('--before'),out='reports/local/unity-colossus-motion/'+(before?'before':'after');
await mkdir(out,{recursive:true});
const sampleLegs=await loadLegSampler();
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--disable-renderer-backgrounding','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 const base='http://127.0.0.1:15328/preview/protoss-unity-20261127/?card=UNI-O03&rank=2&at=0.033333';
 for(const detail of (before?['full']:['full','low']) as ('full'|'low')[]){
  await page.goto(base);await page.waitForFunction(()=>(window as any).unityShowcase?.report().ready,null,{timeout:210000});
  await page.evaluate(d=>(window as any).unityShowcase.setCombatDetail(d),detail);
  const rows:any[]=[];let last=2;
  for(const frame of [6,15,16,17,24,54,77,85,95,103,120,149,151,157,166,167,205,237,260,315]){
   const data=await page.evaluate(n=>{
    const demo=(window as any).unityShowcase,rows=[];
    for(let i=0;i<n;i++){const r=demo.advance(1/60);rows.push({time:r.time,pose:r.visuals.colossus,art:r.visuals.sweep,errors:r.modelErrors});}
    return rows;
   },frame-last);rows.push(...data);last=frame;
   if([6,16,17,24,85,95,103,149,151,167].includes(frame)){
    const png=await page.screenshot({path:out+'/'+detail+'-'+frame+'.png'});
    if(!before&&(frame===6||frame===16)){
     // At the fixed default camera this row lies between the colossus and the enemy wave.
     const widths=await page.evaluate(async base64=>{
      const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=260;canvas.height=1;
      const ctx=canvas.getContext('2d')!;ctx.drawImage(img,485,504,260,1,0,0,260,1);
      const d=ctx.getImageData(0,0,260,1).data,counts=[0,0];
      for(let x=0;x<260;x++){const i=4*x;if(d[i+2]>140&&d[i+2]>d[i]+16&&d[i+1]>115)counts[x<130?0:1]++;}
      return counts;
     },png.toString('base64'));
     assert.ok(widths.every(n=>frame===6?n===0:n>=8),'beam pixels '+widths);
     console.log(detail,'frame',frame,'beam pixels per side',widths);
    }
   }
  }
  assert.ok(rows.every(s=>!s.errors.length));
  if(!before){
   const modes=new Set(rows.map(s=>s.art?.action));
   for(const action of ['attack','attackChannel','attackEnd'])assert.ok(modes.has(action),action);
   const windup=rows.filter(s=>s.art?.beam==='charging'),on=rows.filter(s=>s.art?.beam==='firing');
   assert.ok(windup.length>=30&&on.length>=80);
   assert.ok(windup.every(s=>s.art.width===0)&&on.every(s=>s.art.width>=.25));
   let maxSocket=0;
   for(let i=1;i<rows.length;i++)for(let side=0;side<2;side++){
    const a=rows[i-1].art?.shoulders[side],b=rows[i].art?.shoulders[side];if(a&&b)maxSocket=Math.max(maxSocket,Math.hypot(...a.map((v:number,j:number)=>v-b[j])));
   }
   console.log(detail,'socket displacement / tick',maxSocket,'windup frames',windup.length,'active frames',on.length,'clips',[...modes]);
   assert.ok(maxSocket<.17,'abrupt shoulder step '+maxSocket);
   let lastLegs:Vector3[]|undefined,lastAction='',maxSwitchStep=0,switches=0;
   for(const {art} of rows){
    const legs=sampleLegs(art);
    if(lastLegs&&art.action!==lastAction){
     for(const [i,bone] of legs.entries())maxSwitchStep=Math.max(maxSwitchStep,bone.distanceTo(lastLegs[i]));
     switches++;
    }
    lastLegs=legs;lastAction=art.action;
   }
   assert.ok(switches>=5&&maxSwitchStep<.02,'abrupt native leg/pod switch '+maxSwitchStep);
   const start=rows.at(-1).time;
   await page.locator('#pause').click();
   await page.waitForFunction(t=>(window as any).unityShowcase.report().time>=t+1,start,{timeout:30000});
   await page.locator('#pause').click();
   console.log(detail,'native switches',switches,'max leg/pod switch displacement',maxSwitchStep,'unpaused playback advanced');
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
