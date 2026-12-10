import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import * as releaseTimeline from '../src/render/effects/source/timeline';
import type {SourceClip,SourceEffectDefinition,SourceEmitter,SourcePhase} from '../src/render/effects/source/types';

type Birth={time:number;ordinal:number};
type Window={births:readonly Birth[];first:number;end:number;offset:number;cycle:number;clip:SourceClip};
type Windows=(phases:readonly SourcePhase[],age:number,loop:boolean,life:number,
  schedule:(clip:SourceClip)=>readonly Birth[])=>Window[];
const candidateRoot=process.env.SC2_QA_BIRTH_WINDOW_SOURCE;
const timeline:typeof releaseTimeline & {activeEmissionWindows?:Windows}=candidateRoot
  ? await import(pathToFileURL(resolve(candidateRoot,'src/render/effects/source/timeline.ts')).href)
  : releaseTimeline;
if(candidateRoot)assert.equal(typeof timeline.activeEmissionWindows,'function','The requested candidate must provide its window API');

// Each change emits a burst. Three or four particles share every timestamp,
// including both endpoints of the clip, so tie order and loop joins are observable.
const times=Array.from({length:13},(_,i)=>i/40), counts=times.map((_,i)=>3+i%2);
const clip:SourceClip={name:'Stand',duration:.3,tracks:[{id:11,frames:times,values:counts}]};
const emitter:SourceEmitter={bone:0,material_reference_index:0,
  emit_rate:{id:10,interpolation:0,default:0},emit_count:{id:11,interpolation:0,default:0},lifespan:{id:12,interpolation:0,default:4}};
const def:SourceEffectDefinition={id:'qa-burst',source:'qa',sourceSha256:'',scale:[1,1,1],
  materialProfile:{source:'qa',sourceSha256:'',glbSha256:'',materials:[],composites:[],compositeTracks:[],clips:[clip]},
  bones:[],particles:[emitter],copies:[],ribbons:[],projections:[],forces:[],materialReferences:[],displacementMaterials:[],attachments:[]};
const authored:Birth[]=[];
for(const [i,time] of times.entries())for(let n=0;n<counts[i];n++)authored.push({time,ordinal:authored.length+1});

function reference(phases:SourcePhase[],age:number,loop:boolean,life:number) {
  const rows=[],ranges=[];
  for(const phase of phases) {
    const past=loop?Math.min(phase.cycle,Math.ceil(life/phase.clip.duration)):0;
    for(let cycle=phase.cycle-past;cycle<=phase.cycle;cycle++) {
      const offset=phase.offset-(phase.cycle-cycle)*phase.clip.duration;
      let first=-1,end=-1;
      for(const [index,birth] of authored.entries()){
        const born=offset+birth.time;
        if(born>age+1e-8||age-born>life)continue;
        if(first<0)first=index;
        end=index+1;
        rows.push({born,ordinal:birth.ordinal+cycle*104729,phase:{clip,seconds:birth.time,offset,cycle}});
      }
      if(first>=0)ranges.push({first,end,offset,cycle});
    }
  }
  return {rows,ranges};
}

function* cases(){
  for(const life of [.01,.089,1,4])for(const loop of [false,true]){
    const ages=[-.1,0,1e-8,.3,.300000001,4.25,1822.333333333333];
    for(const delta of [-1e-12,0,1e-12])ages.push(.025-1e-8+delta,.025+life+delta);
    for(const age of ages){
      const phases=timeline.sourcePhases(def,age,loop,7,'Stand');
      yield {life,loop,age,phases,expected:reference(phases,age,loop,life)};
    }
  }
}

test('activeBirths preserves native times, duplicate ordinals, phases and expiry boundaries',()=>{
  assert.deepEqual(timeline.emissionSchedule(emitter,clip),authored);
  for(const {life,loop,age,expected} of cases()){
    const active=timeline.activeBirths(def,emitter,age,loop,7,'Stand',undefined,life);
    assert.deepEqual(active,expected.rows);
    assert.ok(active.every(b=>b.phase.clip===clip));
  }
});

const windows=timeline.activeEmissionWindows;
if(windows)test('candidate windows preserve native schedule identity, first and end indices, and cycle order',()=>{
  const schedule=timeline.emissionSchedule(emitter,clip);
  for(const {life,loop,age,phases,expected} of cases()){
    const result=windows(phases,age,loop,life,()=>schedule);
    assert.deepEqual(result.map(({first,end,offset,cycle})=>({first,end,offset,cycle})),expected.ranges);
    assert.ok(result.every(w=>w.births===schedule&&w.clip===clip));
  }
  const phases=timeline.sourcePhases(def,.25,true,7,'Stand');
  assert.deepEqual(windows(phases,.25,true,1,()=>[]),[]);
});
