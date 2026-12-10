import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {transformSync} from 'esbuild';
import type {World} from '../src/simulation/world';

// Select the two real implementations in one process, keeping every caller and all other modules identical.
const changes=[{path:'src/simulation/combat/expedition-combat.ts',name:'tickExpeditionRecovery',end:'/** Shield armor'},
 {path:'src/simulation/world.ts',name:'World',end:''},
 {path:'src/simulation/combat/terran-hero-passives.ts',name:'heroAura',end:'export function heroAttackSpeed'}];
const root=fileURLToPath(new URL('..',import.meta.url));
const choose:((candidate:boolean)=>void)[]=[];
Object.assign(globalThis,{qaCombatSelect:choose});
const installed=registerHooks({load(url,context,next){
 const item=changes.find(c=>url.endsWith('/'+c.path));if(!item)return next(url,context);
 const old=execFileSync('git',['show','e7402492:'+item.path],{cwd:root,encoding:'utf8'});
 const current=readFileSync(fileURLToPath(url),'utf8');
 const candidateMarkers:Record<string,string>={World:'target=this.body(u.attackTarget);if(target&&!this.targetAllowed',
  tickExpeditionRecovery:'if(u.hp<u.maxHp||w.expedition.evolution)',heroAura:'groundBuff??groundHeroBuff'};
 assert.ok(current.includes(candidateMarkers[item.name]),'Apply v22-mobile-fixed-step-cpu.patch to the isolated sources before selecting the two arms');
 const span=(start:string,end:string)=>{const l=old.indexOf(start),r=old.indexOf(end,l);assert.ok(l>=0&&r>l);return old.slice(l,r);};
 let extra:string;
 if(item.name==='World'){
  const methods=[span('\n canFireAt(','\n findTarget('),span('\n private updateUnitNative(','\n private walkUnit(')].join('\n');
  extra=`\nclass OldMethods {${methods}}\nconst live=[World.prototype.canFireAt,World.prototype.updateUnitNative];globalThis.qaCombatSelect.push(on=>{World.prototype.canFireAt=on?live[0]:OldMethods.prototype.canFireAt;World.prototype.updateUnitNative=on?live[1]:OldMethods.prototype.updateUnitNative;});`;
 }else{
  const reference=span('export function '+item.name+'(',item.end).replace('export function '+item.name,'function control'+item.name);
  extra=`\n${reference}\nconst product${item.name}=${item.name};globalThis.qaCombatSelect.push(enabled=>{${item.name}=enabled?product${item.name}:control${item.name};});`;
 }
 return {format:'module',source:transformSync(current+extra,{loader:'ts',format:'esm',target:'esnext'}).code,shortCircuit:true};
}});
const {advanceMobileBattle,openMobileBattle,profileMobileCombat,readLocalCheckpoint}=await import('./qa-v22-mobile-combat.mts');
assert.equal(choose.length,changes.length);installed.deregister();
const raw=readLocalCheckpoint();
const select=(b:boolean)=>choose.forEach(fn=>fn(b));
const startTick=99000,from=100200,to=100560;
const median=(a:number[])=>{const s=a.slice().sort((l,r)=>l-r),n=s.length;return n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2;};
const p95=(a:number[])=>a.slice().sort((l,r)=>l-r)[Math.ceil(a.length*.95)-1];
const ms=(n:number)=>Math.round(n*10)/10;

// digests never leave this process. Captured game state can include private archive fields.
function verifiedRun(candidate:boolean,resume:boolean){
 select(candidate);const w=openMobileBattle(raw),states=createHash('sha256'),events=createHash('sha256'),snapshots=createHash('sha256');
 let ev=0,firstHit:number|undefined,counts:ReturnType<typeof countCalls>|undefined;
 for(let until=startTick+60;until<=to;until+=60){
  advanceMobileBattle(w,until,(step,rows)=>{
   states.update(JSON.stringify([step.tick,step.rngState,step.stats,[...step.entities.values()].map(u=>[u.id,u.x,u.z,u.hp,u.shield,u.energy,u.attackTarget,u.pendingTarget,u.healTarget,u.healTargets,u.action,u.shotSequence,u.nextShotAt,u.velocity])]));
   events.update(JSON.stringify(rows));ev+=rows.length;
   if(!firstHit&&rows.some(e=>e.kind==='hit'&&e.hitSourceId!==undefined&&step.body(e.hitSourceId)?.owner==='terran'))firstHit=step.tick;
  });
  const snapshot=w.captureRun();
  snapshots.update(JSON.stringify(snapshot,(_key,value)=>value instanceof Map?[...value]:value instanceof Set?[...value]:value));
  if(resume&&until===from){w.restoreRun(snapshot);w.paused=false;}
  if(!resume&&until===from)counts=countCalls(w);
 }
 return {firstHit,steps:to-startTick,events:ev,shots:w.stats.shots,state:states.digest('hex'),eventDigest:events.digest('hex'),snapshots:snapshots.digest('hex'),counts:counts?.()};
}
function assertSame(first:ReturnType<typeof verifiedRun>,second:ReturnType<typeof verifiedRun>){
 for(const key of ['firstHit','steps','events','shots','state','eventDigest','snapshots'] as const)assert.ok(first[key]===second[key],`Comparison differs in ${key}`);
}

async function measure(){
 select(false);const initial=openMobileBattle(raw);advanceMobileBattle(initial,from);const snapshot=initial.captureRun();
 // Each arm resumes the same legitimate battle save. Warm caches, checkpoint restore, step verification and hashing sit outside the timed range.
 const time=(w:World,candidate:boolean,end:number)=>{select(candidate);
  const thread=process.threadCpuUsage(),clock=performance.now();advanceMobileBattle(w,end);
  const wall=performance.now()-clock,t=process.threadCpuUsage(thread);return {cpu:(t.user+t.system)/1000,wall};};
 const worlds=[openMobileBattle(raw),openMobileBattle(raw),openMobileBattle(raw)];
 await new Promise<void>(resolve=>setImmediate(resolve));
 const reset=(w:World)=>{w.restoreRun(snapshot);w.paused=false;};
 for(const w of worlds){reset(w);time(w,false,to);reset(w);time(w,true,to);}
 const rows:{cpu:number[];wall:number[]}[]=[];
 for(let i=0;i<7;i++){
  const cpu=[0,0,0],wall=[0,0,0];worlds.forEach(reset);
  for(let chunk=0;chunk<6;chunk++){
   const order=(i+chunk)%2?[2,1,0]:[0,1,2];
   for(const arm of order){const index=(arm+i+chunk)%3,value=time(worlds[(index+i)%3],index===1,from+(chunk+1)*60);cpu[index]+=value.cpu;wall[index]+=value.wall;}
  }
  rows.push({cpu,wall});
 }
 const summary=(key:'cpu'|'wall')=>{const triples=rows.map(r=>r[key]),d=triples.map(([a,b,repeat])=>(a+repeat)/2-b),noise=triples.map(([a,,repeat])=>Math.abs(a-repeat));
  return {medianA:ms(median(triples.map(x=>x[0]))),medianB:ms(median(triples.map(x=>x[1]))),medianRepeatA:ms(median(triples.map(x=>x[2]))),
   pairedSaving:ms(median(d)),pairedPercent:ms(median(triples.map(([a,b,c])=>100*(1-2*b/(a+c))))),faster:d.filter(x=>x>0).length,
   repeatP50:ms(median(noise)),repeatP95:ms(p95(noise)),pairs:triples.map(x=>x.map(ms))};};
 console.log(JSON.stringify({steps:to-from,windowSeconds:[20,26],threadMs:summary('cpu'),wallMs:summary('wall')}));
}
function countCalls(w:World){
 let allowed=0,canFire=0,line=0,groundQueen=0,gearTotals=0;
 const a=w.targetAllowed.bind(w),f=w.canFireAt.bind(w),l=w.hasAttackLine.bind(w),h=w.heroEntity.bind(w),n=w.starship.numbers.get.bind(w.starship.numbers);
 w.targetAllowed=(...args)=>{allowed++;return a(...args);};w.canFireAt=(...args)=>{canFire++;return f(...args);};w.hasAttackLine=(...args)=>{line++;return l(...args);};
 w.heroEntity=id=>{if(id==='kerrigan')groundQueen++;return h(id);};
 w.starship.numbers.get=key=>{if(key.startsWith('drop-speed:'))gearTotals++;return n(key);};
 const healed=w.stats.healed,shots=w.stats.shots;
 return ()=>({allowed,canFire,line,queenLookups:groundQueen,equipmentTotalsDropSpeedReads:gearTotals,shots:w.stats.shots-shots,healed:w.stats.healed-healed});
}
if(process.argv[2]==='--profile-control'){select(false);await profileMobileCombat(raw);}
else if(process.argv[2]==='--measure')await measure();
else for(const resume of [false,true]){const base=verifiedRun(false,resume),b=verifiedRun(true,resume);assertSame(base,b);
 console.log(JSON.stringify({resume,firstHit:base.firstHit,steps:base.steps,events:base.events,checkpoints:26,agreed:true,control:base.counts,candidate:b.counts}));}
