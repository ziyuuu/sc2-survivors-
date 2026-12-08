import {generatorSource, nativeProgram, patchPoseSource, poseMain, textureLayout} from './qa-v15-stage17-shared-pose-gl.mjs';

export function installSharedPose(host=globalThis,grouped=false) {
 const proto=host.WebGL2RenderingContext?.prototype;
 if(!proto || host.qaStage17SharedPose)return;
 const sourceByShader=new WeakMap(), sourceByProgram=new WeakMap(), contexts=new WeakMap();
 const original={useProgram:proto.useProgram,linkProgram:proto.linkProgram,shaderSource:proto.shaderSource,activeTexture:proto.activeTexture,getUniformLocation:proto.getUniformLocation};
 const uniforms=['unitAsset','unitBind','unitBoneAtlas'];
 const attributes=['unitPose','unitBlend','unitUpper','skinIndex','skinWeight'];
 const glState=gl=>{
  let state=contexts.get(gl);
  if(!state){
   state={program:null,records:new WeakMap(),unit:gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)-2,active:gl.TEXTURE0,collision:false};
   contexts.set(gl,state);
  }
  return state;
 };
 function onReserved(gl,s,operation){
  original.activeTexture.call(gl,gl.TEXTURE0+s.unit);
  try{return operation();}finally{original.activeTexture.call(gl,s.active);}
 }
 function initTexture(gl,texture){
  gl.bindTexture(gl.TEXTURE_2D,texture);
  for(const name of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,name,gl.NEAREST);
 }
 proto.shaderSource=function(shader,source){
  if(poseMain.test(source)){sourceByShader.set(shader,source);source=patchPoseSource(source,grouped);}
  return original.shaderSource.call(this,shader,source);
 };
 proto.linkProgram=function(program){
  const source=this.getAttachedShaders(program).map(shader=>sourceByShader.get(shader)).find(Boolean);
  if(source)sourceByProgram.set(program,source);
  return original.linkProgram.call(this,program);
 };
 proto.activeTexture=function(unit){
  const s=glState(this);s.active=unit;
  if(unit===this.TEXTURE0+s.unit)s.collision=true;
  return original.activeTexture.call(this,unit);
 };
 proto.useProgram=function(program){
  const gl=this, s=glState(gl), result=original.useProgram.call(gl,program);
  s.program=program;
  if(!sourceByProgram.has(program)||s.records.has(program))return result;
  const layout=original.getUniformLocation.call(gl,program,'qaPoseLayout'), sampler=original.getUniformLocation.call(gl,program,'qaPose');
  if(!layout||!sampler)throw Error('Live unit shader lacks shared-pose uniforms');
  s.records.set(program,{layout,sampler});gl.uniform1i(sampler,s.unit);
  if(!s.dummy)onReserved(gl,s,()=>{
   s.dummy=gl.createTexture();initTexture(gl,s.dummy);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1,1,0,gl.RGBA,gl.FLOAT,null);
  });
  return result;
 };

 function inputs(gl,s){
  const program=s.program, source=sourceByProgram.get(program);
  if(!source)throw Error('A selected geometry draw did not pass through the original unit pose');
  const read=name=>{
   const location=gl.getUniformLocation(program,name);
   if(!location)throw Error('Cannot read live uniform '+name);
   return gl.getUniform(program,location);
  };
  const atlasUnit=read('unitBoneAtlas');
  original.activeTexture.call(gl,gl.TEXTURE0+atlasUnit);
  const atlas=gl.getParameter(gl.TEXTURE_BINDING_2D);
  original.activeTexture.call(gl,s.active);
  if(!atlas)throw Error('Unit bone atlas not resident in WebGL');
  const attribs=Object.fromEntries(attributes.flatMap(name=>{
   const loc=gl.getAttribLocation(program,name);
   if(loc<0)return [];
   const p=key=>gl.getVertexAttrib(loc,gl[key]);
   if(!p('VERTEX_ATTRIB_ARRAY_ENABLED')||p('VERTEX_ATTRIB_ARRAY_INTEGER'))throw Error('Unit pose input is not an enabled float attribute '+name);
   return [[name,{buffer:p('VERTEX_ATTRIB_ARRAY_BUFFER_BINDING'),size:p('VERTEX_ATTRIB_ARRAY_SIZE'),type:p('VERTEX_ATTRIB_ARRAY_TYPE'),
    normalized:p('VERTEX_ATTRIB_ARRAY_NORMALIZED'),stride:p('VERTEX_ATTRIB_ARRAY_STRIDE'),divisor:p('VERTEX_ATTRIB_ARRAY_DIVISOR'),
    offset:gl.getVertexAttribOffset(loc,gl.VERTEX_ATTRIB_ARRAY_POINTER)}]];
  }));
  return {source:generatorSource(source),atlas,matrix:Object.fromEntries(uniforms.slice(0,2).map(name=>[name,[...read(name)]])),attribs};
 }

 function boundary(gl){
  const state={vao:gl.getParameter(gl.VERTEX_ARRAY_BINDING),array:gl.getParameter(gl.ARRAY_BUFFER_BINDING),
   tf:gl.getParameter(gl.TRANSFORM_FEEDBACK_BINDING),feedback:gl.getParameter(gl.TRANSFORM_FEEDBACK_BUFFER_BINDING),
   unpack:gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING),discarded:gl.isEnabled(gl.RASTERIZER_DISCARD)};
  if(gl.getParameter(gl.TRANSFORM_FEEDBACK_ACTIVE)||state.tf||state.unpack)throw Error('Live context is already using transform feedback or pixel unpack');
  return state;
 }
 function prepare(gl,s,input,layout,mapping){
  const state=boundary(gl);
  const program=nativeProgram(gl,input.source,undefined,['qa0','qa1','qa2','qa3']);
  const vao=gl.createVertexArray(), tf=gl.createTransformFeedback(), buffer=gl.createBuffer(), texture=gl.createTexture();
  let success=false;
  function restore(prior){
   gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,prior.tf);gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,prior.feedback);
   gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,prior.unpack);gl.bindBuffer(gl.ARRAY_BUFFER,prior.array);gl.bindVertexArray(prior.vao);
   if(!prior.discarded)gl.disable(gl.RASTERIZER_DISCARD);
   original.useProgram.call(gl,s.program);onReserved(gl,s,()=>gl.bindTexture(gl.TEXTURE_2D,s.dummy??null));
  }
  const dispose=(deleteTexture=true)=>{
   gl.deleteTransformFeedback(tf);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteProgram(program);
   if(deleteTexture)gl.deleteTexture(texture);
  };
  try{
   gl.bindVertexArray(vao);original.useProgram.call(gl,program);
   for(const name of attributes){
    const location=gl.getAttribLocation(program,name);
    if(location<0)continue;
    const a=input.attribs[name];if(!a?.buffer)throw Error('Missing live GPU pose attribute '+name);
    gl.bindBuffer(gl.ARRAY_BUFFER,a.buffer);gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location,a.size,a.type,a.normalized,a.stride,a.offset);gl.vertexAttribDivisor(location,a.divisor);
   }
   for(const [name,value] of Object.entries(input.matrix))gl.uniformMatrix4fv(gl.getUniformLocation(program,name),false,value);
   gl.uniform1i(gl.getUniformLocation(program,'unitBoneAtlas'),s.unit);
   gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,tf);gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,buffer);
   gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,layout.bytes,gl.STATIC_COPY);
   onReserved(gl,s,()=>{
    initTexture(gl,texture);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,layout.width,layout.height+(mapping?.height??0));
    if(mapping)gl.texSubImage2D(gl.TEXTURE_2D,0,0,mapping.groupRow,layout.width,mapping.height,gl.RGBA,gl.FLOAT,mapping.data);
   });
   success=true;
   return {texture,dispose,write(prior){
    let active=false;
    try{
     gl.bindVertexArray(vao);original.useProgram.call(gl,program);
     onReserved(gl,s,()=>gl.bindTexture(gl.TEXTURE_2D,input.atlas));
     gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,tf);
     gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);gl.enable(gl.RASTERIZER_DISCARD);
     gl.beginTransformFeedback(gl.POINTS);active=true;
     gl.drawArraysInstanced(gl.POINTS,0,layout.vertices,layout.instances);
     gl.endTransformFeedback();active=false;
     gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,prior.tf);
     gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,prior.feedback);
     gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,buffer);
     onReserved(gl,s,()=>{
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,layout.width,layout.height,gl.RGBA,gl.FLOAT,0);
     });
    }finally{if(active)gl.endTransformFeedback();restore(prior);}
   }};
  }finally{
   restore(state);if(!success)dispose();
  }
 }
 function generate(gl,s,input,layout){
  const ready=prepare(gl,s,input,layout);
  let keep=false;
  try{
   ready.write(boundary(gl));
   const error=gl.getError();if(error!==gl.NO_ERROR)throw Error('Live transform feedback → RGBA32F upload GL error '+error);
   keep=true;return ready.texture;
  }finally{ready.dispose(!keep);}
 }
 host.qaStage17SharedPose={glState,onReserved,inputs,generate,textureLayout,prepare,boundary,grouped,
  setLayout(gl,location,vertices,width,row){if(grouped)gl.uniform3i(location,vertices,width,row);else gl.uniform2i(location,vertices,width);}};
}
