import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {ACESFilmicToneMapping, Color, DepthTexture, HalfFloatType, PerspectiveCamera, Scene, SRGBColorSpace, UnsignedIntType, Vector2} from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {installBioMobileWindow} from './qa-v15-bio-mobile-window.mjs';
import {inspectMaterialTables} from './qa-v22-material-table-memory.mjs';

function fixture({mode='split', gpuPasses=true, supported=true, adaptive=false, bloom=true}={}) {
  const state = {ready:true, lost:false, disjoint:false, busy:false, result:1_000_000};
  const ranges=[], deleted=new Set();
  let current, serial=0, clock=0;
  const ext={TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2};
  const gl={
    CURRENT_QUERY:3, QUERY_RESULT_AVAILABLE:4, QUERY_RESULT:5, drawingBufferWidth:960, drawingBufferHeight:480,
    getExtension:()=>supported?ext:null,
    isContextLost:()=>state.lost,
    getParameter:()=>state.disjoint,
    getQuery:()=>state.busy||current,
    createQuery:()=>({id:++serial,draws:[]}),
    beginQuery(_,query){assert.equal(current,undefined,'Nested timer'); current=query;},
    endQuery(){assert.ok(current); ranges.push(current); current=undefined;},
    getQueryParameter(_,key){if(key===this.QUERY_RESULT_AVAILABLE)return state.ready; assert.ok(state.ready); return state.result;},
    deleteQuery(query){assert.ok(!deleted.has(query)); deleted.add(query);},
  };
  const pass = (name,properties) => ({enabled:true,...properties,render(){current?.draws.push(name);}});
  const passes=[pass('scene',{isRenderPass:true}),pass('refraction',{enabled:false}),
    pass('bloom',{enabled:bloom,renderTargetBright:{}}),pass('output',{isOutputPass:true})];
  const world={phase:'reward',stage:17,expedition:{bio:{}},specialStages:{},entities:new Map(),stats:{shots:0},
    stageElapsed:2,visualEvents:[],tick:100,step(){this.tick++;}};
  const view={renderer:{getContext:()=>gl},heroComposer:{passes},refraction:passes[1],dynamicResolution:adaptive,
    displayedFrame:{calls:3,triangles:10},renderScene(){for(const p of passes)if(p.enabled)p.render();},
    render(){this.renderScene(false);this.renderScene();}};
  const originals=[view.render,view.renderScene,...passes.map(p=>p.render),world.step];
  const page={qaWorld:world,qaView:view,qaReady:{state:{}},qaDriver:{lastSteps:1,accumulator:0,discardedBacklogSeconds:0}};
  const document={timeline:{currentTime:0},hidden:false};
  vm.runInNewContext('('+installBioMobileWindow.toString()+')(options)',
    {window:page,document,performance:{now:()=>++clock},options:{mode,gpuPasses,from:2,to:42}});
  world.phase='battle';world.stage=18;
  function frames(n) { for(let i=0;i<n;i++){document.timeline.currentTime+=33;world.step();view.render();} }
  function finish() {
    const result=page.qaBioMobileWindow.finish();
    assert.deepEqual([view.render,view.renderScene,...passes.map(p=>p.render),world.step],originals);
    return result;
  }
  return {state,ranges,deleted,frames,finish};
}

test('serialized probe rotates one query and measures all four CPU scopes on each sampled presentation',()=>{
  const f=fixture(); f.frames(53); const data=f.finish(), samples=data.rows.filter(r=>r.passGpu);
  assert.deepEqual(f.ranges.map(q=>q.draws),[['scene','bloom','output'],['scene'],['bloom'],['output'],['scene','bloom','output']]);
  assert.equal(data.gpu.valid,5); assert.equal(f.deleted.size,5);
  for(const row of samples){
    assert.equal(row.passGpu.status,'valid'); assert.equal(row.passGpu.ms,1);
    assert.equal(row.gpuMs,row.passGpu.target==='whole'?1:undefined);
    assert.ok(Object.values(row.passCpuMs).every(ms=>ms>0)); assert.ok(row.fixed.stepMs>0);
  }
});

test('missing extension, adaptive mode, active query, disabled pass, context loss and disjoint are reported separately',()=>{
  for(const [settings,reason] of [[{supported:false},'unsupported'],[{adaptive:true},'adaptive'],[{},'existingQuery']]){
    const f=fixture(settings); f.state.busy=true; f.frames(40); const data=f.finish();
    assert.equal(f.ranges.length,0); assert.equal(data.passTiming.byTarget.bloom[reason],1);
    for(const row of data.rows.filter(r=>r.passGpu))assert.ok(row.passCpuMs.renderPass>0 && row.passGpu.ms===undefined);
  }
  const off=fixture({bloom:false}); off.frames(27); const disabled=off.finish().rows[26];
  assert.equal(disabled.passGpu.status,'disabled'); assert.equal(disabled.passCpuMs.bloom,null);
  for(const [flag,reason] of [['lost','contextLost'],['disjoint','disjoint']]){
    const f=fixture(); f.state.ready=false; f.frames(1); f.state[flag]=true; f.frames(1);
    assert.equal(f.finish().rows[0].passGpu.status,reason); assert.equal(f.deleted.size,1);
  }
});

test('query backlog, unread results and invalid result are not reported as zero GPU time',()=>{
  const f=fixture(); f.state.ready=false; f.frames(105); const data=f.finish();
  assert.equal(f.ranges.length,8); assert.equal(f.deleted.size,8); assert.equal(data.rows[104].passGpu.status,'queueFull');
  assert.equal(data.rows[0].passGpu.status,'incomplete'); assert.equal(data.gpu.valid,0);
  const bad=fixture(); bad.state.result=null; bad.frames(2); assert.equal(bad.finish().rows[0].passGpu.status,'failed');
});

test('clean and legacy split keep their existing query cadence and omit pass results',()=>{
  const clean=fixture({mode:'clean'}); clean.frames(27); const a=clean.finish();
  assert.equal(clean.ranges.length,0); assert.equal(a.passTiming,undefined);
  const split=fixture({gpuPasses:false}); split.frames(27); const b=split.finish();
  assert.equal(split.ranges.length,2); assert.equal(b.gpu.valid,2); assert.equal(b.passTiming,undefined);
  assert.ok(b.rows.every(row=>!row.passGpu && !row.passCpuMs));
});

test('installed Three medium passes clear the scene depth, write bloom to colour, then alternate scene targets',()=>{
  const scene=new Scene(), calls=[], camera=new PerspectiveCamera();
  let target=null;
  const renderer={
    autoClear:true,autoClearColor:true,autoClearDepth:true,autoClearStencil:true,
    outputColorSpace:SRGBColorSpace,toneMapping:ACESFilmicToneMapping,toneMappingExposure:1,
    getPixelRatio:()=>1,getSize:size=>size.set(1076,497),getRenderTarget:()=>target,
    setRenderTarget(next){target=next;},clear(...args){calls.push({kind:'clear',target,args});},
    getClearColor:out=>out.copy(new Color(0)),getClearAlpha:()=>1,setClearColor(){},
    render(object){calls.push({kind:'draw',target,object,material:object.material});},
  };
  const composer=new EffectComposer(renderer);
  const originalRead=composer.readBuffer, originalWrite=composer.writeBuffer;
  for(const buffer of [originalRead,originalWrite])buffer.depthTexture=new DepthTexture(1,1,UnsignedIntType);
  const bloom=new UnrealBloomPass(new Vector2(1,1),.18,.25,.8), output=new OutputPass();
  composer.addPass(new RenderPass(scene,camera));
  composer.addPass({enabled:false,setSize(){},render(){assert.fail('Disabled refraction was invoked');}});
  composer.addPass(bloom); composer.addPass(output);
  bloom.setSize(1076*.25,497*.25);
  const small=new Set([bloom.renderTargetBright,...bloom.renderTargetsHorizontal,...bloom.renderTargetsVertical]);
  assert.equal(small.size,11); assert.ok([...small].every(t=>!t.depthBuffer && !t.depthTexture));
  assert.equal(originalRead.texture.type,HalfFloatType); assert.equal(originalRead.samples,0);
  for(const hdr of [originalRead,originalWrite]){
    calls.length=0; composer.render(1/60);
    assert.equal(calls[0].kind,'clear'); assert.equal(calls[0].target,hdr); assert.equal(calls[0].args[1],true);
    const draws=calls.filter(c=>c.kind==='draw');
    assert.equal(draws[0].object,scene); assert.equal(draws[0].target,hdr);
    assert.equal(draws.length,15); assert.ok(draws.slice(1,13).every(c=>small.has(c.target)));
    assert.equal(draws[13].target,hdr); assert.equal(draws[13].material,bloom.blendMaterial);
    assert.ok(!bloom.blendMaterial.depthTest && !bloom.blendMaterial.depthWrite);
    assert.equal(draws[14].target,null); assert.equal(draws[14].material,output.material);
    assert.equal(output.uniforms.tDiffuse.value,hdr.texture);
  }
  composer.renderToScreen=false; composer.render(1/60);
  assert.equal(calls.at(-1).target,originalWrite);
  bloom.dispose(); output.dispose(); composer.dispose();
});

test('material census deduplicates owners and separates backing, historical slots and existing GPU objects',()=>{
  const surface=(count,id)=>{
    const data=new Float32Array(1024*40*4);
    return {capacity:1024,data,slotRows:new Array(count),material:{name:'fixture'},texture:{id,
      version:2,isDataTexture:true,image:{data,width:1024,height:40}}};
  };
  const idle=surface(1,5), active=surface(129,6), batch={count:10,materialSurfaces:[active]};
  const meta=new Map([[active.texture,{__webglTexture:{},__version:1}]]);
  const view={gpu:new Map([['idle',{count:0,materialSurfaces:[idle]}],['active',batch],['alias',batch]]),
    renderer:{properties:{has:t=>meta.has(t),get(t){assert.ok(meta.has(t)); return meta.get(t);}}}};
  const snap=()=>vm.runInNewContext('('+inspectMaterialTables.toString()+')()',{window:{qaView:view},Float32Array});
  const report=snap();
  assert.equal(report.textures,2); assert.equal(report.jsBackingBytes,2*655360);
  assert.equal(report.projection128Bytes,(128+256)*640); assert.equal(report.zeroLastBatchBytes,655360);
  assert.equal(report.logicalTexelBytesWithHandle,655360); assert.equal(report.rows[1].latestThreeVersionOnGpu,false);
  assert.deepEqual([...report.rows[1].models],['active','alias']);
  active.slotRows=undefined; assert.equal(snap().projection128Bytes,null);
});
