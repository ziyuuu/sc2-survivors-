import {exactDepthReader,nativeProgram} from './qa-v15-stage17-shared-pose-gl.mjs';
import {groupTextureLayout,mapRows,prepareExactBindings} from './qa-v15-stage17-pose-groups.mjs';
export {installSharedPose} from './qa-v15-stage17-shared-pose-intercept.mjs';

const keys=['zergling.death','roach.death'];
const operations=['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced'];
const different=(a,b)=>a.length!==b.length||a.some((value,index)=>value!==b[index]);
const median=values=>{const order=[...values].sort((a,b)=>a-b);return (order[Math.floor((order.length-1)/2)]+order[Math.floor(order.length/2)])/2;};
function sameInputs(a,b){
 return a.source===b.source&&a.atlas===b.atlas&&Object.keys(a.attribs).length===Object.keys(b.attribs).length&&
  Object.keys(a.matrix).every(name=>!different(a.matrix[name],b.matrix[name]))&&
  Object.entries(a.attribs).every(([name,values])=>Object.entries(values).every(([key,value])=>b.attribs[name]?.[key]===value));
}
function byteCompare(a,b){
 let changed=0,min=255,max=0;
 for(let i=0;i<a.length;i+=4){
  if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])changed++;
  for(let j=0;j<4;j++){min=Math.min(min,a[i+j]);max=Math.max(max,a[i+j]);}
 }
 return {changed,min,max};
}

// Small executable driver check on the game's own WebGL2 context, before
// importing the archive. Its four columns identify both vertex and instance.
export function checkSharedPoseTransfer(gl){
 const probe=globalThis.qaStage17SharedPose,s=probe.glState(gl);
 const oldArray=gl.getParameter(gl.ARRAY_BUFFER_BINDING), buffer=gl.createBuffer();
 const reader=exactDepthReader(gl), layout=probe.textureLayout(2,2,gl.getParameter(gl.MAX_TEXTURE_SIZE));
 let texture;
 try{
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([1,2]),gl.STATIC_DRAW);
  texture=probe.generate(gl,s,{atlas:null,matrix:{},attribs:{skinIndex:{buffer,size:1,type:gl.FLOAT,normalized:false,stride:0,divisor:0,offset:0}},
   source:`#version 300 es
   precision highp float;in float skinIndex;out vec4 qa0;out vec4 qa1;out vec4 qa2;out vec4 qa3;
   void main(){float x=skinIndex+float(gl_InstanceID)*10.;qa0=vec4(x);qa1=vec4(x+20.);qa2=vec4(x+40.);qa3=vec4(x+60.);gl_Position=vec4(0,0,0,1);}`},layout);
  const packed=reader.read(texture,layout.width,layout.height), data=new DataView(packed.buffer);
  const values=Array.from({length:16},(_,i)=>data.getFloat32(i*4,true));
  const expected=[1,2,11,12].flatMap(value=>[value,value+20,value+40,value+60]);
  if(different(values,expected))throw Error('Native transform feedback read order mismatch: '+JSON.stringify({values,expected}));
  return {values,width:layout.width,height:layout.height};
 }finally{
  gl.bindBuffer(gl.ARRAY_BUFFER,oldArray);gl.deleteBuffer(buffer);if(texture)gl.deleteTexture(texture);reader.dispose();
 }
}

export async function measureSharedPose(view,world,blocks=12){
 const probe=globalThis.qaStage17SharedPose, renderer=view.renderer, gl=renderer.getContext(), s=probe.glState(gl);
 const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 if(!timer||gl.getQuery(timer.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))throw Error('Idle GPU timer required');
 const meshes=new Map(), groups=new Map(), queries=[], visibility=[], undo=[];
 const counts=Object.fromEntries(keys.map(key=>[key,view.gpu.get(key)?.count??0]));
 for(const key of keys)for(const mesh of view.gpu.get(key)?.allMeshes??[])if(mesh.count>0)meshes.set(mesh,key);
 if(!meshes.size||Object.values(counts).some(count=>count===0))throw Error('Need real instances of both death types');
 const caps={maxAttributes:gl.getParameter(gl.MAX_VERTEX_ATTRIBS),maxSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),
  vertexSamplers:gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS),combinedSamplers:gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS),
  transformComponents:gl.getParameter(gl.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS),glsl:gl.getParameter(gl.SHADING_LANGUAGE_VERSION)};
 if(caps.transformComponents<16||caps.vertexSamplers<2||s.collision)throw Error('Shared pose GPU capabilities or reserved texture binding insufficient');
 const tick=world.tick, seconds=world.stageElapsed, camera=[...view.camera.matrixWorld.elements,...view.camera.projectionMatrix.elements];
 const depthContact=()=>view.contact.depthTarget, depthShadow=()=>view.sceneShadows.light.shadow.map;
 const width=gl.drawingBufferWidth, height=gl.drawingBufferHeight;
 let mesh, mode='A', audit=false, auditVisibility=false, calls, queryActive=false, depth, groupingSetupMs;
 function hook(owner,name,make){
  const property=Object.getOwnPropertyDescriptor(owner,name);
  owner[name]=make(owner[name]);
  undo.push(()=>property?Object.defineProperty(owner,name,property):delete owner[name]);
 }
 function phase(){const target=renderer.getRenderTarget();return target===depthContact()?'contact':target===depthShadow()?'directional':'colour';}
 function draw(name,original,args){
  const key=meshes.get(mesh);
  if(!key)return original.apply(gl,args);
  const group=groups.get(mesh.geometry);
  if(audit){
   const input=probe.inputs(gl,s), observedPhase=phase();
   if(group && (!sameInputs(group.input,input)||group.instances!==mesh.count))throw Error('Original pose inputs differ across draws for '+key+' '+observedPhase);
   if(!group){
    if(mode!=='A')throw Error('Target draw appeared after baseline');
    const extent=probe.textureLayout(mesh.geometry.attributes.position.count,mesh.count,caps.maxSize);
    groups.set(mesh.geometry,{key,input,...extent});
   }
   calls.push([key,observedPhase,name,...args]);
  }
  if(auditVisibility){
   const query=gl.createQuery();
   visibility.push({query,key,pass:phase()});
   gl.beginQuery(gl.ANY_SAMPLES_PASSED,query);
   try{return original.apply(gl,args);}finally{gl.endQuery(gl.ANY_SAMPLES_PASSED);}
  }
  if(mode==='A')return original.apply(gl,args);
  if(!group?.texture||s.collision)throw Error('No safe cached pose bound for targeted draw');
  const record=s.records.get(s.program);
  if(!record)throw Error('Expected patched live pose program');
  probe.onReserved(gl,s,()=>gl.bindTexture(gl.TEXTURE_2D,group.texture));
  probe.setLayout(gl,record.layout,group.layout?.vertices??group.vertices,group.layout?.width??group.width,group.mapping?.groupRow??0);
  try{return original.apply(gl,args);}
  finally{probe.setLayout(gl,record.layout,0,0,0);probe.onReserved(gl,s,()=>gl.bindTexture(gl.TEXTURE_2D,s.dummy));}
 }
 function present(){
  view.renderScene(true);
  if(renderer.getRenderTarget()!==null)throw Error('Expected original final canvas');
  return {draws:view.displayedFrame.calls,triangles:view.displayedFrame.triangles};
 }
 function readDepth(target,label){
  const texture=target?.depthTexture, native=texture&&renderer.properties.get(texture).__webglTexture;
  if(!native)throw Error('No sampleable real contact or directional depth attachment');
  const data=depth.read(native,target.width,target.height), bit=new DataView(data.buffer);
  const first=bit.getUint32(0,true);
  let varies=false;
  for(let at=4;at<data.byteLength&&!varies;at+=4)varies=bit.getUint32(at,true)!==first;
  if(!varies)throw Error(`No nonuniform ${label} depth at tick ${tick} (${target.width}×${target.height}, first 0x${first.toString(16)})`);
  return data;
 }
 function image(role,collectVisibility=false){
  mode=role;audit=true;auditVisibility=collectVisibility;calls=[];
  const work=present(), canvas=new Uint8Array(width*height*4);
  audit=false;auditVisibility=false;
  gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
  const contact=readDepth(depthContact(),'contact'), directional=readDepth(depthShadow(),'directional');
  return {work,canvas,contact,directional,calls};
 }
 function verify(a,b){
  if(JSON.stringify(a.calls)!==JSON.stringify(b.calls)||JSON.stringify(a.work)!==JSON.stringify(b.work))throw Error('Draw order or workload changed');
  return Object.fromEntries(['canvas','contact','directional'].map(name=>[name,byteCompare(a[name],b[name])]));
 }
 function regenerate(prior){for(const group of groups.values())group.ready.write(prior);}
 try{
  hook(renderer,'renderBufferDirect',original=>function(...args){
   const previous=mesh;mesh=args[4];try{return original.apply(this,args);}finally{mesh=previous;}
  });
  for(const name of operations)hook(gl,name,original=>function(...args){return draw(name,original,args);});
  depth=exactDepthReader(gl);
  const a=image('A',probe.grouped&&gl.getQuery(gl.ANY_SAMPLES_PASSED,gl.CURRENT_QUERY)===null);
  for(const key of keys)for(const pass of ['colour','contact','directional'])if(!a.calls.some(row=>row[0]===key&&row[1]===pass))throw Error('No real target draw: '+key+' '+pass);
  if(s.collision)throw Error('Three binds the proposed reserved texture unit');
  if(probe.grouped){
   const setupAt=performance.now();
   for(const group of groups.values()){
    const skin=group.input.source.slice(group.input.source.indexOf('mat4 unitBone('),group.input.source.indexOf('out vec4 qa0;'));
    if(/\bunitUpper\b(?!\.x\b)|\bgl_VertexID\b/.test(skin))throw Error('Unsupported vertex-dependent skin source');
    group.exact=prepareExactBindings(gl,group.input,group.vertices);
    group.layout=groupTextureLayout(group.exact.groups,group.instances,caps.maxSize);
    group.mapping=mapRows(group.layout,group.exact.indices,caps.maxSize);
    group.ready=probe.prepare(gl,s,group.exact.packed,group.layout,group.mapping);
    group.texture=group.ready.texture;
   }
   const original=[...groups.values()].reduce((sum,row)=>sum+row.bytes,0);
   const extra=[...groups.values()].reduce((sum,row)=>sum+row.layout.bytes+row.mapping.data.byteLength+row.exact.bytes,0);
   if(extra>original*.25)throw Error(`Exact group buffers retained over 25% of the vertex layout: ${extra}/${original}`);
   groupingSetupMs=performance.now()-setupAt;
  }
  const firstBoundary=probe.grouped&&probe.boundary(gl);
  const generation=gl.createQuery();queries.push({query:generation,role:'generate'});
  gl.beginQuery(timer.TIME_ELAPSED_EXT,generation);queryActive=true;
  if(probe.grouped)regenerate(firstBoundary);
  else for(const group of groups.values())group.texture=probe.generate(gl,s,group.input,group);
  gl.endQuery(timer.TIME_ELAPSED_EXT);queryActive=false;
  mode='B';present(); // Warm both measured branches before pixel verification.
  const b=image('B'), restored=image('A'), pixels=verify(a,b), restoredPixels=verify(a,restored);
  const freshPixels=probe.grouped?(regenerate(probe.boundary(gl)),verify(a,image('B'))):null;
  const equivalent=[...Object.values(pixels),...Object.values(restoredPixels),...Object.values(freshPixels??{})].every(row=>row.changed===0);
  if(equivalent){
   for(let block=0;block<blocks;block++){
    const roles=probe.grouped?['A','B','hot','repeat']:['A','B','repeat'];
    for(let index=0;index<roles.length;index++){
     const role=roles[(index+block)%roles.length], query=gl.createQuery();
     const boundary=role==='hot'?probe.boundary(gl):null;
    const row={block,role,query};queries.push(row);mode=role==='B'||role==='hot'?'B':'A';
     gl.beginQuery(timer.TIME_ELAPSED_EXT,query);queryActive=true;
    if(boundary){const at=performance.now();regenerate(boundary);row.cpuGenerateMs=performance.now()-at;}
     const actual=present();gl.endQuery(timer.TIME_ELAPSED_EXT);queryActive=false;
     if(actual.draws!==a.work.draws||actual.triangles!==a.work.triangles)throw Error('Timed scene workload changed');
    }
   }
   if(probe.grouped)for(let block=0;block<blocks;block++){
    const prior=probe.boundary(gl),query=gl.createQuery();queries.push({block,role:'hot-generate',query});
    gl.beginQuery(timer.TIME_ELAPSED_EXT,query);queryActive=true;regenerate(prior);gl.endQuery(timer.TIME_ELAPSED_EXT);queryActive=false;
   }
  }
  mode='A';present();
  if(tick!==world.tick||different(camera,[...view.camera.matrixWorld.elements,...view.camera.projectionMatrix.elements]))throw Error('Game or camera changed within fixed-state draws');
  gl.flush();
  // The actual timing commands have all been issued in one synchronous task.
  // Subsequent rAFs can continue the natural game while the queries drain.
  for(const putBack of undo.splice(0).reverse())putBack();
  const since=performance.now();
  while(![...queries,...visibility].every(row=>gl.getQueryParameter(row.query,gl.QUERY_RESULT_AVAILABLE))){
   if(gl.isContextLost()||gl.getParameter(timer.GPU_DISJOINT_EXT)||performance.now()-since>14000)throw Error('Invalid or incomplete GPU timer sample');
   await new Promise(requestAnimationFrame);
  }
  if(gl.getParameter(timer.GPU_DISJOINT_EXT)||gl.getError()!==gl.NO_ERROR)throw Error('GPU timer disjoint or native GL error');
  const rows=queries.map(({query,...row})=>({...row,ms:gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6}));
  if(rows.some(row=>!Number.isFinite(row.ms)||row.ms<=0))throw Error('Invalid GPU duration');
  const saves=[], hotSaves=[], noise=[], roleMs=probe.grouped?{A:[],B:[],hot:[],repeat:[],'hot-generate':[]}:{A:[],B:[],repeat:[]};
  if(equivalent)for(let block=0;block<blocks;block++){
   const sample=Object.fromEntries(rows.filter(row=>row.block===block).map(row=>[row.role,row.ms]));
   saves.push((sample.A+sample.repeat)/2-sample.B);noise.push(Math.abs(sample.A-sample.repeat));
   if(probe.grouped)hotSaves.push((sample.A+sample.repeat)/2-sample.hot);
   for(const role of Object.keys(roleMs))roleMs[role].push(sample[role]);
  }
  const allocations=[...groups.values()].map(({key,instances,vertices,width,height,bytes,exact,mapping,layout})=>layout
   ?{key,instances,vertices,groups:exact.groups,width:layout.width,height:layout.height+mapping.height,bytes:layout.bytes+mapping.data.byteLength,
    matrixBytes:layout.bytes,mappingBytes:mapping.data.byteLength,representativeBytes:exact.bytes,originalBytes:bytes}
   :{key,instances,vertices,width,height,bytes});
  const passes=Object.fromEntries(keys.map(key=>[key,Object.fromEntries(['colour','contact','directional'].map(pass=>[pass,a.calls.filter(row=>row[0]===key&&row[1]===pass).length]))]));
  const visibleDraws=visibility.length?Object.fromEntries(keys.map(key=>[key,Object.fromEntries(['colour','contact','directional'].map(pass=>
   [pass,visibility.filter(row=>row.key===key&&row.pass===pass&&gl.getQueryParameter(row.query,gl.QUERY_RESULT)).length]))])):null;
  return {tick,seconds,caps,counts,passes,visibleDraws,work:a.work,pixels,restoredPixels,freshPixels,equivalent,allocations,
   bytes:allocations.reduce((sum,row)=>sum+row.bytes,0),largestStagingBytes:Math.max(...allocations.map(row=>row.matrixBytes??row.bytes)),
   stagingBytes:probe.grouped?allocations.reduce((sum,row)=>sum+row.matrixBytes,0):undefined,generationMs:rows[0].ms,groupingSetupMs,
   paired:equivalent?{medians:Object.fromEntries(Object.entries(roleMs).map(([role,v])=>[role,median(v)])),saving:median(saves),
    improved:saves.filter(ms=>ms>0).length,hotSaving:probe.grouped?median(hotSaves):undefined,hotImproved:probe.grouped?hotSaves.filter(ms=>ms>0).length:undefined,
    hotGenerateCpuMs:probe.grouped?median(rows.filter(row=>row.role==='hot').map(row=>row.cpuGenerateMs)):undefined,
    repeatNoiseP95:noise.sort((a,b)=>a-b)[Math.ceil(noise.length*.95)-1]}:null,rows};
 }finally{
  if(queryActive)gl.endQuery(timer.TIME_ELAPSED_EXT);
  for(const putBack of undo.reverse())putBack();
  for(const group of groups.values()){
   if(group.ready)group.ready.dispose();else if(group.texture)gl.deleteTexture(group.texture);
   group.exact?.dispose();
  }
  for(const {query} of [...queries,...visibility])gl.deleteQuery(query);
  depth?.dispose();
 }
}
