import test from 'node:test';
import assert from 'node:assert/strict';
import {AudioEffects} from '../src/render/effects/audio';

function fixture(t:any,stored:string|null=null){
 const g=globalThis as any,previous={storage:g.localStorage,context:g.AudioContext};let raw=stored,starts=0,resumes=0,contexts=0;
 const value={value:1,setValueAtTime(){},exponentialRampToValueAtTime(){}};
 g.localStorage={getItem:()=>raw,setItem:(_key:string,v:string)=>{raw=v;}};
 class FakeTone {
  frequency={...value};
  onended:(()=>void)|null=null;
  stops:(number|undefined)[]=[];
  disconnections=0;
  connectedGain?:{disconnections:number};
  connect(gain:{disconnections:number}){this.connectedGain=gain;return gain;}
  disconnect(){this.disconnections++;}
  start(){starts++;}
  stop(at?:number){this.stops.push(at);}
 }
 const tones:FakeTone[]=[];
 g.AudioContext=class {
  currentTime=0;destination={};
  constructor(){contexts++;}
  resume(){resumes++;return Promise.resolve();}
  createGain(){return {gain:{...value},disconnections:0,connect(){return this;},disconnect(){this.disconnections++;}};}
  createOscillator(){const tone=new FakeTone();tones.push(tone);return tone;}
 };
 t.after(()=>{g.localStorage=previous.storage;g.AudioContext=previous.context;});
 return {tones,get starts(){return starts;},get resumes(){return resumes;},get contexts(){return contexts;}};
}
test('menu button sound works on the first gesture without battle preparation or an asset fetch',t=>{const f=fixture(t),a=new AudioEffects();assert.equal(a.interfaceVolume,.25);assert.equal(a.context,null);a.interfaceCue();assert.equal(f.contexts,1);assert.equal(f.resumes,1);assert.equal(f.starts,1);assert.equal(a.buffers.size,0);a.interfaceCue();assert.equal(f.contexts,1);assert.equal(f.starts,2);});
test('saved mute and nonzero preferences survive; master mute suppresses all interface voices',t=>{const f=fixture(t,JSON.stringify({master:.4,battle:.6,interface:0})),a=new AudioEffects();assert.equal(a.interfaceVolume,0);a.interfaceCue();assert.equal(f.starts,0);a.setMix(.4,.6,.7);const b=new AudioEffects();assert.equal(b.interfaceVolume,.7);b.interfaceCue();assert.equal(f.starts,1);b.setMix(0,.6,.7);b.interfaceCue();assert.equal(f.starts,1);});

test('a completed interface click releases its nodes and cancels its pending expiry',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {tones}=fixture(t), audio=new AudioEffects();
 audio.interfaceCue();
 const tone=tones[0];
 assert.deepEqual(tone.stops,[.075]);
 assert.ok(tone.onended);
 tone.onended();
 t.mock.timers.tick(1500);
 assert.equal(tone.onended,null);
 assert.equal(tone.disconnections,1);
 assert.equal(tone.connectedGain?.disconnections,1);
 assert.deepEqual(tone.stops,[.075]);
});

test('clicks release independently when the output clock stalls before their stop time',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {tones}=fixture(t), audio=new AudioEffects();
 audio.interfaceCue();
 t.mock.timers.tick(400);
 audio.interfaceCue();
 t.mock.timers.tick(599);
 assert.ok(tones[0].onended);
 t.mock.timers.tick(1);
 assert.equal(tones[0].onended,null);
 assert.deepEqual(tones[0].stops,[.075,undefined]);
 assert.equal(tones[0].disconnections,1);
 assert.equal(tones[0].connectedGain?.disconnections,1);
 assert.ok(tones[1].onended);
 t.mock.timers.tick(400);
 assert.equal(tones[1].onended,null);
 assert.deepEqual(tones[1].stops,[.075,undefined]);
});

test('a stopped output clock stops allocating new click voices and automatically recovers on advance',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {tones}=fixture(t), audio=new AudioEffects();
 audio.interfaceCue();
 t.mock.timers.tick(1000);
 for(let click=0;click<20;click++)audio.interfaceCue();
 assert.equal(tones.length,1);
 const context=audio.context as unknown as {currentTime:number};
 context.currentTime=.25;
 audio.interfaceCue();
 audio.interfaceCue();
 assert.equal(tones.length,3);
 assert.deepEqual(tones[1].stops,[.325]);
 assert.deepEqual(tones[2].stops,[.325]);
 tones[1].onended?.();
 tones[2].onended?.();
});
