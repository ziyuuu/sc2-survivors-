// QA-only shader substitution. Loaded authored profiles decide each eligibility bit.
const roles = ['diffuse','emissive','emissive2','alpha','alpha2','specular','normal','decal','gloss','ao','environment','environmentMask'];
type Ref = {id:number;default:unknown};
function identity(layer:any, tracked:Set<number>){
 const obj = (ref:Ref) => typeof ref.default === 'object' && ref.default ? ref.default as Record<string,number> : {};
 const {uvAngle:angle, uvOffset:offset, uvTiling:tiling} = layer as {uvAngle:Ref;uvOffset:Ref;uvTiling:Ref};
 return ![angle,offset,tiling].some(ref=>tracked.has(ref.id))
  && (typeof angle.default === 'number' ? angle.default : obj(angle).z ?? 0) === 0
  && (obj(offset).x ?? 0) === 0 && (obj(offset).y ?? 0) === 0
  && (obj(tiling).x ?? 1) === 1 && (obj(tiling).y ?? 1) === 1;
}
export function installStaticUvPilot(){
 const g = window as any, view = g.qaView;
 let enabled = false, elapsed = 0, variants = 0, changes = 0, skipped = 0;
 const materials = new Set<any>();
 const world = g.qaWorld, renderer = view.renderer;
 const gl = renderer.getContext() as WebGL2RenderingContext;
 const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
 if (!ext) throw Error('Missing GPU timer');
 for (const batch of view.gpu.values()) for (const surface of batch.materialSurfaces){
  const {profile,source,textures} = surface.prepared;
  const tracked = new Set<number>(profile.clips.flatMap((clip:any)=>clip.tracks.filter((t:any)=>t.frames.length).map((t:any)=>t.id)));
  const mask = roles.reduce((sum,role,i)=>{
   const layer = source.layers[role];
   return layer && textures[role] && identity(layer,tracked) ? sum | (1 << i) : sum;
  },0);
  if (!mask || materials.has(surface.material)) continue;
  const mat = surface.material, original = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function(shader:any, glRenderer:any){
   original.call(this,shader,glRenderer);
   if (!enabled) return;
   variants++;
   shader.fragmentShader = shader.fragmentShader.replace(/vec2 umUv(\d+)\(\)\{vec4 p=umData\(\d+\),u=umData\(\d+\);float s=sin\(p\.z\),c=cos\(p\.z\);vec2 uv=(.*)\*u\.zw;uv=mat2\(c,-s,s,c\)\*\(uv-\.5\)\+\.5\+u\.xy;/g,
    (match:string,index:string,coords:string) => {
     if (!(mask & (1 << Number(index)))) return match;
     // Keep the subtract, add and rotation operation order. If the following
     // flipbook uses p.w, keep that lookup intact.
     const param = Number(index) < 5 ? Number(index)*2 : 11+(Number(index)-5)*2;
     changes++;
     return `vec2 umUv${index}(){vec4 p=umData(${param});vec2 uv=${coords};uv=mat2(1.0,-0.0,0.0,1.0)*(uv-.5)+.5+vec2(0.0);`;
    });
  };
  mat.customProgramCacheKey = function(){const base = key.call(this);return enabled ? base+':qa-static-uv:'+mask : base;};
  materials.add(mat);
 }
 g.qaToggleStaticUvPilot = (on:boolean) => {
  enabled = on;
  variants = changes = 0;
  for (const material of materials) material.needsUpdate = true;
 };
 g.qaSampleStaticUvPilot = async (samples:number,picture:boolean) => {
  const pending:WebGLQuery[] = [], times:number[] = [];
  const submit = view.renderScene;
  function collect(){
   if (gl.getParameter(ext!.GPU_DISJOINT_EXT)) throw Error('Disjoint timer');
   while (pending.length && gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
    const query = pending.shift()!;
    times.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);
    gl.deleteQuery(query);
   }
  }
  let rendered = 0;
  view.renderScene = function(...args:any[]){
   if (rendered++ % 3 || pending.length >= 12) return submit.apply(this,args);
   const query = gl.createQuery()!;
   gl.beginQuery(ext!.TIME_ELAPSED_EXT,query);
   const start = performance.now();
   try { return submit.apply(this,args); } finally {
    elapsed += performance.now()-start;
    gl.endQuery(ext!.TIME_ELAPSED_EXT);
    pending.push(query);
   }
  };
  const advance = () => new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  elapsed = skipped = 0;
  try {
   const until = performance.now()+25000;
   while (times.length < samples && performance.now() < until) { await advance(); collect(); }
   skipped = samples-times.length;
  } finally {
   view.renderScene = submit;
   for (const query of pending) gl.deleteQuery(query);
  }
  let image:string|undefined, pixelHash:number[]|undefined;
  if (picture) {
   view.render(0,1);
   const rgba = new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
   gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
   image = view.canvas.toDataURL();
   pixelHash = [...new Uint8Array(await crypto.subtle.digest('SHA-256',rgba))];
  }
  const report = g.__SC2_REPORT__();
  return {enabled,variants,changes,skipped,elapsed,times,image,pixelHash,tick:world.tick,models:report.models,
   calls:report.drawCalls,triangles:report.triangles,errors:report.errors,eligibleMaterials:materials.size};
 };
}
