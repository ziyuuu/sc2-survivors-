import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';
import * as THREE from 'three';
import { campaignTerrain, type CampaignMapRecipe } from '../src/data/campaign-map';
import { sourceDecorationMask } from '../src/render/effects/source/detail';
import { emissionSchedule } from '../src/render/effects/source/timeline';
import type { SourceEffectDefinition } from '../src/render/effects/source/types';
import type * as Particles from '../src/render/effects/source/particles';
import type * as Ribbons from '../src/render/effects/source/ribbons';
import type { ReplayFrame } from './qa-v22-weapon-requests.mts';

const sourceRoot = fileURLToPath(new URL('../src/render/effects/source/', import.meta.url));
const SOURCE_EFFECTS: Record<string,SourceEffectDefinition> = JSON.parse(readFileSync(resolve(sourceRoot, 'catalog.json'), 'utf8'));
const [mode, ledger, baseRootArg] = process.argv.slice(2);
assert.ok(['profile', 'compare', 'equal', 'count','inventory'].includes(mode) && ledger,
  'Use profile|count|inventory <cosmetic frames> or compare|equal <cosmetic frames> <baseline project root>');
const { terrain: recipe, frames }: { terrain?: CampaignMapRecipe; frames: ReplayFrame[] } = JSON.parse(readFileSync(ledger, 'utf8'));
const terrain = recipe ? campaignTerrain(recipe) : undefined;
const ground = (p: { x:number; z:number }) => terrain?.height(p) ?? 0;
// The shared offline event router has no rendered unit poses or live camera.
// Both programs see exactly the same camera and the original terrain heights.
const camera = new THREE.PerspectiveCamera(45, 844/390, .1, 1000);
camera.position.set(0, 16, 24); camera.lookAt(0,0,0); camera.updateMatrixWorld(true);
const inWindow = (f: ReplayFrame) => f.age >= 20;

function loadModule(file: string, dir: string, overrides: Record<string,string>) {
  const path = resolve(dir, file + '.ts'), source = readFileSync(path, 'utf8');
  const compiled = transformSync(source, {loader:'ts',format:'esm',target:'es2022'}).code;
  const linked = compiled.replace(/from "([^"]+)"/g, (_m, id: string) => {
    const dest = overrides[id] ?? (id.startsWith('.') ? pathToFileURL(resolve(sourceRoot, id+'.ts')).href : import.meta.resolve(id));
    return 'from '+JSON.stringify(dest);
  });
  return 'data:text/javascript;base64,'+Buffer.from(linked+'\n//# sourceURL=v22/'+file+'.js').toString('base64');
}
async function loadProgram(dir: string) {
  const timeline = loadModule('timeline', dir, {}), particles = loadModule('particles', dir, {'./timeline':timeline});
  const ribbons = loadModule('ribbons', dir, {'./particles':particles, './timeline':timeline});
  return { particles: await import(particles) as typeof Particles, ribbons: await import(ribbons) as typeof Ribbons };
}
type Program = Awaited<ReturnType<typeof loadProgram>>;
type Totals = { requests:number; particles:number; ribbons:number; projections:number };
const empty = (): Totals => ({ requests:0, particles:0, ribbons:0, projections:0 });

function replay(program:Program, detailed=false) {
  const cache = new program.particles.SourceParticleCache(), stationary = new program.particles.StationaryParticleCache();
  const digest = createHash('sha256'), models = new Map<string,Totals>();
  const totals = empty(), perFrame:number[]=[], peakBirths={value:0,hit:0,miss:0};
  let ms=0;
  for(const frame of frames) {
    const timed=inWindow(frame), t0=performance.now();
    cache.begin(frame.time); stationary.begin(frame.time);
    for(const request of frame.requests) {
      const def=SOURCE_EFFECTS[request.model], mask=sourceDecorationMask(def);
      const p=request.particles===false?[]:program.particles.sourceParticleQuads(def,request,camera,ground,cache,mask.size?0.3:1,mask,def.id==='GhostNukeExplode'?stationary:undefined);
      const r=program.ribbons.sourceRibbonQuads(def,request,camera);
      const z=request.projections===false?[]:program.ribbons.sourceProjectionQuads(def,request,ground);
      if(!timed)continue;
      totals.requests++; totals.particles+=p.length; totals.ribbons+=r.length; totals.projections+=z.length;
      if(detailed) {
        const row=models.get(def.id)??empty(); row.requests++; row.particles+=p.length; row.ribbons+=r.length; row.projections+=z.length; models.set(def.id,row);
        digest.update(JSON.stringify([frame.tick,request.key,request.model,request.particleOpacity,request.colorize,request.colorizeRefs]));
        for(const [channel,quads] of [p,r,z].entries()) {
          digest.update(JSON.stringify([channel,quads.length]));
          for(const q of quads) {
            digest.update(JSON.stringify([q.emitter,q.materialReference,q.phase.clip.name,q.segmentedUv??false]));
            const values = Float64Array.from([q.born,q.phase.seconds,q.phase.offset,q.phase.cycle,...q.matrix.elements,...q.color,...q.uv]);
            digest.update(Buffer.from(values.buffer));
          }
        }
      }
    }
    cache.end(); stationary.end();
    if(timed){const wall=performance.now()-t0;ms+=wall;perFrame.push(wall);}
    if(detailed)peakBirths.value=Math.max(peakBirths.value,cache.report().liveBirths);
  }
  const stats=cache.report();peakBirths.hit=stats.hits;peakBirths.miss=stats.misses;
  return {ms,perFrame,totals,digest:detailed?digest.digest('hex'):undefined,models:Object.fromEntries([...models].sort((a,b)=>b[1].particles-a[1].particles)),peakBirths};
}
function percentile(a:number[],p:number){const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.ceil(s.length*p)-1)];}
function capacity(ids:Iterable<string>){
  let slots=0,samples=0,schedules=0;
  for(const id of ids){
    const def=SOURCE_EFFECTS[id];
    for(const base of def.particles){
      const emitters=[base,...((base.copy_indices as number[]|undefined)??[]).map(copy=>({...base,...def.copies[copy]}))];
      for(const emitter of emitters)for(const clip of def.materialProfile.clips){
        const schedule=emissionSchedule(emitter,clip);
        slots+=schedule.length;samples+=new Set(schedule.map(b=>b.time)).size;schedules++;
      }
    }
  }
  return {schedules,slots,distinctTimes:samples};
}
if(mode==='inventory'){
  console.log(JSON.stringify({usedFamilyUpperBound:capacity(new Set(frames.flatMap(f=>f.requests.map(r=>r.model)))),
    allAuthoredUpperBound:capacity(Object.keys(SOURCE_EFFECTS))}));process.exit(0);
}
const program=await loadProgram(sourceRoot);
if(mode==='count'){
  const {ms:_ms,perFrame:_pf,...data}=replay(program,true);
  console.log(JSON.stringify({frames:frames.filter(inWindow).length,...data}));
} else if(mode==='profile'){
  replay(program);
  const session=new Session();session.connect();await session.post('Profiler.enable');await session.post('Profiler.setSamplingInterval',{interval:250});
  await session.post('Profiler.start');const rows=[];for(let i=0;i<4;i++)rows.push(replay(program).ms);
  const {profile}=await session.post('Profiler.stop');session.disconnect();
  const nodes=new Map(profile.nodes.map(n=>[n.id,n]));const self=new Map<string,number>(),inclusive=new Map<string,number>(),parents=new Map<number,number>();
  for(const n of profile.nodes)for(const child of n.children??[])parents.set(child,n.id);
  for(const [i,id] of (profile.samples??[]).entries()){
    const weight=(profile.timeDeltas?.[i]??0)/1000, names=new Set<string>();
    const name=(id:number)=>{const f=nodes.get(id)!.callFrame;return f.functionName||'anonymous '+f.url.split('/').at(-1)?.slice(-45)+':'+f.lineNumber;};
    self.set(name(id),(self.get(name(id))??0)+weight);
    for(let n:number|undefined=id;n!==undefined;n=parents.get(n))names.add(name(n));
    for(const key of names)inclusive.set(key,(inclusive.get(key)??0)+weight);
  }
  const hot=(m:Map<string,number>)=>Object.fromEntries([...m].sort((a,b)=>b[1]-a[1]).slice(0,40).map(([k,v])=>[k,Math.round(v)]));
  console.log(JSON.stringify({lateFrames:frames.filter(inWindow).length,rows,self:hot(self),inclusive:hot(inclusive)}));
} else {
  assert.ok(baseRootArg);
  const baselineDir=resolve(baseRootArg,'src/render/effects/source');
  const hashes={timeline:'fb5d108f3eea8d8e2309aa6be5ee352a9ef6e4b26f2b7b0cbe036a0d79ee6739',
    particles:'f836a1ebbe2a34981e8921bdfaa41525b2b6f2047cfb806befca3fceb75f7c2b',
    ribbons:'b564d4d416c73436a18294d7a26770a0c29d6e7f67f72e8fc50fb023baca52a4'};
  for(const [name,want] of Object.entries(hashes)){
    const text=readFileSync(resolve(baselineDir,name+'.ts'),'utf8').replaceAll('\r\n','\n');
    assert.equal(createHash('sha256').update(text).digest('hex'),want,'V22 baseline differs at '+name);
  }
  const baseline=await loadProgram(baselineDir);
  const a=replay(baseline,true),b=replay(program,true);
  assert.deepEqual(b.totals,a.totals);assert.deepEqual(b.models,a.models);assert.equal(b.digest,a.digest);
  assert.deepEqual(b.peakBirths,a.peakBirths);
  if(mode==='equal'){console.log(JSON.stringify({frames:frames.filter(inWindow).length,totals:b.totals,digest:b.digest,peakBirths:b.peakBirths}));process.exit(0);}
  replay(program);replay(baseline);
  const differences:number[]=[],repeatDiff:number[]=[],results=[];
  for(let pair=0;pair<7;pair++) {
    const labels=pair%2?['B','A','A2']:['A','A2','B'];
    const times:Record<string,number>={};
    for(const label of labels)times[label]=replay(label==='B'?program:baseline).ms;
    differences.push((times.A+times.A2)/2-times.B);repeatDiff.push(Math.abs(times.A-times.A2));results.push(times);
  }
  console.log(JSON.stringify({lateFrames:frames.filter(inWindow).length,totals:a.totals,models:a.models,digest:a.digest,
    retained:{baseline:a.peakBirths,candidate:b.peakBirths},results,savedMs:percentile(differences,.5),repeatP95:percentile(repeatDiff,.95),
    faster:differences.filter(d=>d>0).length}));
}
