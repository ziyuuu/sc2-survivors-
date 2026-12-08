// QA only. Keep all four FP32 columns so every consumer preserves the original
// multiplication order, including the material's left-associated normal path.
export const poseCall = 'mat4 unitTransform=unitSkin();';
export const poseMain = /void main\(\)\s*\{\s*mat4 unitTransform=unitSkin\(\);/;
export const patchPoseSource = (source,grouped=false) => source.replace(poseMain, match => `
uniform highp sampler2D qaPose;
uniform highp ${grouped?'ivec3':'ivec2'} qaPoseLayout;
mat4 qaReadPose(){
 ${grouped?`int v=gl_VertexID>>2;
 vec4 ids=texelFetch(qaPose,ivec2(v%qaPoseLayout.y,qaPoseLayout.z+v/qaPoseLayout.y),0);
 int slot=int(ids[gl_VertexID&3]);
 ivec2 p=ivec2(4*slot,gl_InstanceID);`:`int i=4*(gl_InstanceID*qaPoseLayout.x+gl_VertexID);
 ivec2 p=ivec2(i%qaPoseLayout.y,i/qaPoseLayout.y);`}
 return mat4(texelFetch(qaPose,p,0),texelFetch(qaPose,p+ivec2(1,0),0),
   texelFetch(qaPose,p+ivec2(2,0),0),texelFetch(qaPose,p+ivec2(3,0),0));
}
${match.replace(poseCall,'mat4 unitTransform=qaPoseLayout.x>0 ? qaReadPose() : unitSkin();')}`);

export function generatorSource(source) {
 const preset = /\bconst vec4 unitBlend=vec4\(0\.0\);\s*const vec4 unitUpper=vec4\(0\.0\);/.exec(source)?.[0]
  ?? 'in vec4 unitBlend; in vec4 unitUpper;';
 const pose = source.match(/\bmat4 unitBone\([\s\S]*?return\s+unitAsset\s*\*\s*a\s*\*\s*unitBind;\s*\}/)?.[0];
 if (!pose || !/^#version 300 es\b/m.test(source)) throw Error('Unrecognized live unit skin source or GLSL version');
 return `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec4 unitPose; in vec4 skinIndex; in vec4 skinWeight;
${preset}
uniform sampler2D unitBoneAtlas; uniform mat4 unitBind; uniform mat4 unitAsset;
${pose}
out vec4 qa0; out vec4 qa1; out vec4 qa2; out vec4 qa3;
void main(){mat4 m=unitSkin();qa0=m[0];qa1=m[1];qa2=m[2];qa3=m[3];gl_Position=vec4(0,0,0,1);}`;
}

export function textureLayout(vertices, instances, maxSize) {
 const row = Math.min(4096, maxSize - maxSize%4);
 const texels = 4*vertices*instances;
 if (!Number.isSafeInteger(texels) || texels<=0 || texels>row*maxSize || texels>0x7fffffff) throw RangeError('Invalid exact GPU pose texture extent');
 const width = Math.min(row,texels), height = Math.ceil(texels/width);
 return {vertices,instances,width,height,bytes:width*height*16};
}

const dummyFragment = `#version 300 es
precision highp float; out vec4 color; void main(){color=vec4(1);}`;
export function nativeProgram(gl, vertex, fragment = dummyFragment, outputs = []) {
 const program=gl.createProgram(), shaders=[];
 try {
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
   const shader=gl.createShader(type);shaders.push(shader);
   gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader);
  }
  if(outputs.length)gl.transformFeedbackVaryings(program,outputs,gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  return program;
 }catch(error){gl.deleteProgram(program);throw error;}
 finally{for(const shader of shaders)gl.deleteShader(shader);}
}

export function exactDepthReader(gl) {
 const program=nativeProgram(gl,`#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`,`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D sourceDepth;layout(location=0)out uvec4 bytes;
void main(){uint b=floatBitsToUint(texelFetch(sourceDepth,ivec2(gl_FragCoord.xy),0).r);
bytes=uvec4(b&255u,(b>>8u)&255u,(b>>16u)&255u,b>>24u);}`);
 const fb=gl.createFramebuffer(), output=gl.createTexture(), vao=gl.createVertexArray(), targets=[];
 const binding=key=>gl.getParameter(key);
 return {read(source,width,height){
  const state={p:binding(gl.CURRENT_PROGRAM),va:binding(gl.VERTEX_ARRAY_BINDING),draw:binding(gl.DRAW_FRAMEBUFFER_BINDING),
   read:binding(gl.READ_FRAMEBUFFER_BINDING),texture:binding(gl.TEXTURE_BINDING_2D),active:binding(gl.ACTIVE_TEXTURE),viewport:binding(gl.VIEWPORT),
   mask:binding(gl.COLOR_WRITEMASK),pack:binding(gl.PIXEL_PACK_BUFFER_BINDING),
   flags:[gl.DEPTH_TEST,gl.SCISSOR_TEST,gl.STENCIL_TEST,gl.BLEND,gl.CULL_FACE,gl.RASTERIZER_DISCARD].map(flag=>[flag,gl.isEnabled(flag)])};
  const sampler=state.active-gl.TEXTURE0;
  let parameters;
  try{
   gl.bindTexture(gl.TEXTURE_2D,output);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8UI,width,height,0,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,null);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,output,0);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Depth audit integer framebuffer incomplete');
   gl.bindTexture(gl.TEXTURE_2D,source);
   const unfiltered=[[gl.TEXTURE_COMPARE_MODE,gl.NONE],[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST]];
   parameters=unfiltered.map(([name])=>[name,gl.getTexParameter(gl.TEXTURE_2D,name)]);
   for(const [name,value] of unfiltered)gl.texParameteri(gl.TEXTURE_2D,name,value);
   gl.bindVertexArray(vao);gl.useProgram(program);gl.uniform1i(gl.getUniformLocation(program,'sourceDepth'),sampler);
   for(const [flag] of state.flags)gl.disable(flag);
   gl.colorMask(true,true,true,true);gl.viewport(0,0,width,height);gl.drawArrays(gl.TRIANGLES,0,3);
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
   const data=new Uint8Array(width*height*4);
   gl.readPixels(0,0,width,height,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,data);
   const error=gl.getError();if(error!==gl.NO_ERROR)throw Error('Depth audit GL error '+error);
   targets.push([width,height]);return data;
  }finally{
   for(const [name,value] of parameters??[])gl.texParameteri(gl.TEXTURE_2D,name,value);
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,state.pack);gl.bindTexture(gl.TEXTURE_2D,state.texture);
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,state.draw);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,state.read);
   gl.useProgram(state.p);gl.bindVertexArray(state.va);gl.viewport(...state.viewport);gl.colorMask(...state.mask);
   for(const [flag,enabled] of state.flags)gl[enabled?'enable':'disable'](flag);
  }
 },dispose(){gl.deleteProgram(program);gl.deleteFramebuffer(fb);gl.deleteTexture(output);gl.deleteVertexArray(vao);},targets};
}
