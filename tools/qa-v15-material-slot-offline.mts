import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {transform} from 'esbuild';
import {AnimationClip,MeshStandardMaterial} from 'three';
import {presentationMaterialProfile} from '../src/render/materials/death-material-identity';
import {unitMaterialIdentity} from '../src/render/materials/elite-visual';
import {UnitMaterialSurface,restoreMaterialUploads} from '../src/render/materials/unit-material-batch';
import {mapAnimations,sourceAnimationName} from '../src/render/loaders/animations';
import {deathPoseTime} from '../src/render/units/death-clock';
import type {UnitMaterialContext,UnitMaterialPose} from '../src/render/materials/source-tracks';
import type {Entity} from '../src/simulation/types';
import {createStaticSlotShortcut,readPlainEntry,staticPlainInput,staticPlainMatches} from './qa-v15-material-slot-shortcut.mjs';

const models=['zergling.death','roach.death','hydralisk.death','zergling','roach','hydralisk','marine','immortal'];
const manifest=JSON.parse(await fs.readFile('deploy/runtime/build-assets.json','utf8'));
const defaultTeam=[0x52,0x82,0xb4].map(x=>{const v=x/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
const types=new Map<string,number>([['zergling.death',20],['roach.death',12],['hydralisk.death',8],['zergling',16],['roach',12],['hydralisk',12],['marine',14],['immortal',4]]);
interface Counters {key:number;lookup:number;sample:number;write:number;flush:number;misses:number;sameRow:number;changedSlots:number;calls:number}
const fresh=():Counters=>({key:0,lookup:0,sample:0,write:0,flush:0,misses:0,sameRow:0,changedSlots:0,calls:0});
type Write=UnitMaterialSurface['write'];
const file=await fs.readFile('src/render/materials/unit-material-batch.ts','utf8');
let body=file.slice(file.indexOf('\n write(index:number'),file.indexOf('\n private sample('));
function replace(anchor:string, withText:string){assert.equal(body.split(anchor).length,2,anchor);body=body.replace(anchor,withText);}
replace('  const team=','  const start=performance.now();\n  const team=');
replace('  let rows=','  const afterKey=performance.now(); total.calls++;total.key+=afterKey-start;\n  let sampleMs=0;\n  let rows=');
replace('rows=this.sample(pose,context);','const before=performance.now();rows=this.sample(pose,context);sampleMs=performance.now()-before;total.sample+=sampleMs;total.misses++;');
replace('  if(this.slotRows[index]===rows)return;',
 '  const afterLookup=performance.now();total.lookup+=Math.max(0,afterLookup-afterKey-sampleMs);\n  if(this.slotRows[index]===rows){total.sameRow++;return;}\n  let dirtySlot=false;');
replace('if(dirty){this.dirtyMin','if(dirty){dirtySlot=true;this.dirtyMin');
replace('\n }','\n  total.write+=performance.now()-afterLookup;if(dirtySlot)total.changedSlots++;\n }');
const {code}=await transform('class Instrumented {\n'+body+'\n}',{loader:'ts',minify:false});
const timed=(stats:Counters)=>new Function('total','DEFAULT_TEAM',code+'\nreturn Instrumented.prototype.write;')(stats,defaultTeam) as Write;

function plainContext(model:string,id:number,time:number,deathAt?:number):UnitMaterialContext{
 const race=model.startsWith('marine')?'terran':model==='immortal'?'protoss':'zerg';
 const identity=unitMaterialIdentity({id,unitType:model.split('.')[0],team:race==='zerg'?'enemy':'player',race,hp:1} as Entity,time);
 return {entityId:id,runId:'slot-profile-contract',time,teamColor:identity.teamColor,activity:deathAt===undefined?identity.activity:undefined,
  deathAt,barrier:deathAt===undefined?{phase:'inactive',seconds:0}:undefined};
}
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
const med=(values:number[])=>{const a=[...values].sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;};
const owner=new MeshStandardMaterial();
const scenarios=[];
for(const key of models){
 const profile=presentationMaterialProfile(key)!;
 const record=manifest.records.find((x:{id:string})=>x.id==='model.'+key);
 assert.ok(record,`Missing original asset ${key}`);
 const bin=await fs.readFile(record.packedFile);
 assert.equal(createHash('sha256').update(bin).digest('hex'),profile.glbSha256,key);
 const json=JSON.parse(bin.toString('utf8',20,20+bin.readUInt32LE(12)));
 const meshMaterials:string[]=json.nodes.filter((x:{skin?:number;mesh?:number})=>x.skin!==undefined&&x.mesh!==undefined)
  .flatMap((x:{mesh:number})=>json.meshes[x.mesh].primitives.map((p:{material:number})=>json.materials[p.material].name));
 const clips=json.animations.map(({name,samplers}:{name:string;samplers:{input:number}[]})=>{
  assert.ok(profile.clips.some(c=>c.name===name));
  const times=samplers.map(s=>json.accessors[s.input].max?.[0]);
  assert.ok(times.length&&times.every(Number.isFinite),'Missing shipped animation time range '+key+'/'+name);
  return new AnimationClip(name,Math.max(...times));
 });
 const mapped=mapAnimations(clips,key.endsWith('.death')?undefined:key);
 const death=key.endsWith('.death'), goal=types.get(key)!;
 const surfaceCases=meshMaterials.map(slot=>profile.materials.find(x=>x.name+'#'+x.index===slot)!);
 assert.ok(surfaceCases.length&&surfaceCases.every(Boolean));
 const create=()=>surfaceCases.map(source=>new UnitMaterialSurface({profile,source,textures:{}},owner,1024));
 const archetypes=create();
 const staticSignatures=surfaceCases.map((source,i)=>({material:source.name,index:source.index,
  current:['idle','move','attack','dead'].filter(k=>{const clip=mapped[k as 'idle'];return clip&&(archetypes[i] as any).staticClips.has(sourceAnimationName(clip));})}));
 function frame(f:number,motion:boolean){
  const time=(f%88)/24;
  return Array.from({length:goal},(_,slot)=>{
   const id=(slot+(motion?Math.floor(f/13):0))%goal;
   // Normal slots deliberately cover constant actions and legal attack transitions.
   const action=death?'dead':motion&&(id+f)%13<2?'attack':id%4===0?'idle':'move';
   const clip=mapped[action]??mapped.idle;assert.ok(clip);
   const end=Math.min(5,Math.max(1.5,clip.duration)), birth=(id%7)*.053;
   const clock=death?deathPoseTime(time+birth,clip.duration,end):(time+id*.037)%clip.duration;
   const attackClip=!death&&motion&&(id+f)%13===0&&mapped.attack?sourceAnimationName(mapped.attack):undefined;
   const pose:UnitMaterialPose={clip:sourceAnimationName(clip),seconds:clock,attackClip,attackSeconds:attackClip?clock:0};
   return {slot,pose,context:plainContext(key,id,time,death?birth:undefined)};
  });
 }
 const close=(surfaces:UnitMaterialSurface[])=>{for(const surface of surfaces){surface.material.dispose();surface.texture.dispose();}};
 const upload=(surface:UnitMaterialSurface,before:number)=>{if(surface.texture.version!==before)surface.texture.onUpdate?.(surface.texture);};
 const counters=fresh(), instrumented=timed(counters), plain=UnitMaterialSurface.prototype.write, shortcut=createStaticSlotShortcut(plain);
 let rawRepeat=0, stableRepeat=0, eligible=0, early=0, writes=0;
 const previous=new Map<UnitMaterialSurface, [string,string][]>(), memos=new Map();
 for(let f=0;f<48;f++){
  const entries=frame(f,true);
  for(const surface of archetypes){
   const entriesBefore=previous.get(surface)??[], entriesAfter:[string,string][]=[];
   const version=surface.texture.version;
   for(const {slot,pose,context} of entries){
    const was=entriesBefore[slot];
    const stablePose=(surface as any).staticClips.has(pose.clip)&&(!pose.attackClip||(surface as any).staticClips.has(pose.attackClip));
    const identity=[pose.clip,pose.attackClip,context.teamColor,context.barrier,context.activity];
    const rawKey=JSON.stringify([identity,pose.seconds,pose.attackSeconds]);
    const key=JSON.stringify([identity,stablePose?0:pose.seconds,stablePose?0:pose.attackSeconds]);
    if(was?.[0]===rawKey)rawRepeat++;
    if(was?.[1]===key)stableRepeat++;
    const legal=staticPlainInput(surface,pose,context);
    if(legal){eligible++;if(staticPlainMatches(memos.get(surface),slot,pose,context,surface))early++;}
    instrumented.call(surface,slot,pose,context);
    if(legal)memos.set(surface,readPlainEntry(slot,pose,context,surface));
    entriesAfter[slot]=[rawKey,key];writes++;
   }
   previous.set(surface,entriesAfter);
   const begin=performance.now();surface.flush();counters.flush+=performance.now()-begin;
   upload(surface,version);
  }
 }
 close(archetypes);

 const a=create(), b=create(); let verification=0;
 try{
  for(let f=0;f<34;f++){
   if(f===25)restoreMaterialUploads();
   for(const {slot,pose,context} of frame(f,true)){
    const barrier=f===9?'start':f===10?'hold':f===11?'end':undefined;
    const ctx={...context,entityId:f===27?context.entityId+goal:context.entityId,
     teamColor:f===14?[.11,.31,.71] as const:context.teamColor,
     activity:f===15?.2:context.activity,venom:f===16?.22:undefined,
     barrier:barrier?{phase:barrier,seconds:f/60}:context.barrier,
     apparition:f===17||f===18?{tint:[.91,.22,.43] as const,opacity:f===17?.4:1}:undefined,
     refit:f===19||f===20?[1,2,3,.125] as const:undefined};
    // Reuse, displace and fill the true last slot, including restore/epoch changes.
    const destination=f===12?1023:f===13?goal-1-slot:slot;
    for(let i=0;i<a.length;i++){
     plain.call(a[i],destination,pose,ctx);shortcut.call(b[i],destination,pose,ctx);verification++;
    }
   }
   for(let i=0;i<a.length;i++){
    const x=a[i],y=b[i], x0=x.texture.version,y0=y.texture.version;
    x.flush();y.flush();assert.equal(x.texture.version-x0,y.texture.version-y0);
    assert.deepEqual(x.texture.updateRanges,y.texture.updateRanges);
    assert.deepEqual((x as any).pendingUpload,(y as any).pendingUpload);
    assert.equal((x as any).refitTime.value,(y as any).refitTime.value);
    assert.ok(Buffer.from(x.data.buffer).equals(Buffer.from(y.data.buffer)),key+'/'+f+'/'+i);
    upload(x,x0);upload(y,y0);
   }
  }
 }finally{close(a);close(b);}

 const trialFrames=Array.from({length:36},(_,f)=>frame(f,true));
 const timingSets=[create(),create(),create()];
 function run(surfaces:UnitMaterialSurface[],write:Write){
  const since=performance.now();
  for(const entries of trialFrames)for(const surface of surfaces){
   const version=surface.texture.version;
   for(const {slot,pose,context} of entries)write.call(surface,slot,pose,context);
   surface.flush();upload(surface,version);
  }
  return performance.now()-since;
 }
 const timing:number[][]=[];
 try{
  for(let round=-3;round<9;round++){
   const times=[];
   for(let i=0;i<3;i++){const index=(i+round+3)%3;times[index]=run(timingSets[index],index===1?shortcut:plain);}
   if(round>=0)timing.push(times);
  }
 }finally{for(const surfaces of timingSets)close(surfaces);}
 const saves=timing.map(([a,b,r])=>(a+r)/2-b),noise=timing.map(([a,,r])=>Math.abs(a-r)).sort((a,b)=>a-b);
 const deathEnd=death&&mapped.dead?(()=>{
  const seconds=mapped.dead.duration,lifetime=Math.min(5,Math.max(1.5,seconds));
  const samples=Array.from({length:Math.floor((lifetime+.4)*60)+1},(_,step)=>deathPoseTime(step/60,seconds,lifetime));
  const terminal=samples.filter((t,step)=>t===seconds&&step>0&&t===samples[step-1]).length;
  return {seconds,lifetime,frames:samples.length,terminalExactRepeats:terminal};
 })():undefined;
 scenarios.push({key,primitives:meshMaterials.length,actions:{death:mapped.dead?.name,idle:mapped.idle?.name,move:mapped.move?.name,attack:mapped.attack?.name},
  staticSignatures,slots:goal,writes,rawRepeat,stableRepeat,eligible,early,counters,verification,deathEnd,
  benchmark:{frames:36,rounds:timing.length,medians:[0,1,2].map(i=>med(timing.map(x=>x[i]))),saving:med(saves),noiseP95:noise.at(-1),improved:saves.filter(x=>x>0).length}});
}
owner.dispose();
assert.ok(sum(scenarios.map(s=>s.verification))>0);
console.log(JSON.stringify({scope:'Original model files, material profiles and clocks, imposed slot schedules. No browser or full battle replay.',scenarios},null,2));
