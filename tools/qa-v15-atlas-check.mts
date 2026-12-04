/** Diagnostic-only GL accounting. Never install this during frame pacing measurements. */
export function installAtlasCheck(materialTables = false) {
 const g = window as any, view = g.qaView, gl = view.renderer.getContext() as WebGL2RenderingContext;
 const allocations = new WeakMap<WebGLTexture, {width: number; height: number; levels: number; uploads: number; format: number}>();
 const originals = new Map<string, (...args: any[]) => unknown>();
 const api = gl as any;
 function watch(name: string, after: (args: number[]) => void) {
  const original = api[name];
  originals.set(name, original);
  api[name] = function (...args: number[]) {
   const result = original.apply(gl, args);
   if (args[0] === gl.TEXTURE_2D) after(args);
   return result;
  };
 }
 function track(levels: number, format: number, width: number, height: number, uploads: number) {
  if (format !== gl.RGBA16F && !(materialTables && format === gl.RGBA32F)) return;
  const texture = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
  if (texture) allocations.set(texture, {width, height, levels, uploads, format});
 }
 watch('texStorage2D', ([, levels, format, width, height]) => track(levels, format, width, height, 0));
 watch('texImage2D', args => {
  if (args.length >= 9 && args[1] === 0) track(1, args[2], args[3], args[4], args[8] ? 1 : 0);
 });
 watch('texSubImage2D', args => {
  if (args[6] !== gl.RGBA || (args[7] !== gl.HALF_FLOAT && !(materialTables && args[7] === gl.FLOAT))) return;
  const texture = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
  const entry = texture && allocations.get(texture);
  if (entry) entry.uploads++;
 });
 const hash = async (data: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>)))
  .map(byte => byte.toString(16).padStart(2, '0')).join('');
 function allocationsNow() {
  const held = new Set<ArrayBuffer>(), seen = new Set<unknown>();
  const rows: {model: string; width: number; height: number; bones: number; cpuBytes: number; gpuBytes: number; uploaded: boolean}[] = [];
  for (const [model, batch] of view.gpu) for (const texture of batch.ownedPoseTextures) {
   if (seen.has(texture)) continue;
   seen.add(texture);
   const {width, height, data} = texture.image, native = view.renderer.properties.get(texture).__webglTexture;
   held.add(data.buffer);
   const allocation = native && gl.isTexture(native) && allocations.get(native);
   const uploaded = Boolean(allocation && allocation.format === gl.RGBA16F && allocation.uploads > 0 && allocation.levels === 1 &&
    allocation.width === width && allocation.height === height);
   rows.push({model, width, height, bones: batch.boneCount, cpuBytes: data.byteLength,
    gpuBytes: uploaded ? width * height * 8 : 0, uploaded});
  }
  const report = g.__SC2_REPORT__();
  return {rows, cpuBytes: [...held].reduce((sum, buffer) => sum + buffer.byteLength, 0),
   gpuBytes: rows.reduce((sum, row) => sum + row.gpuBytes, 0), atlas: report.animationAtlasBytes,
   tracked: report.resourceMemory, errors: report.errors, models: report.models, detail: report.combatDetail};
 }
 g.qaAtlasAllocations = allocationsNow;
 g.qaMaterialSceneRelocation = () => {
  const isShown = (node: any): boolean => !!node && node.visible && (node === view.scene || isShown(node.parent));
  const entry = [...view.gpu].filter(([,batch]) => batch.count > 0 && batch.materialSurfaces.length &&
   batch.meshes.some((mesh: any) => mesh.count > 0 && isShown(mesh))).sort((a,b) => b[1].count-a[1].count)[0];
  if (!entry || !g.qaWorld.paused) throw Error('Requires a visible unit batch in the paused field');
  const [model,batch] = entry, tick = g.qaWorld.tick;
  let draws = 0;
  const previous = batch.meshes.map((mesh: any) => {
   const original = mesh.onAfterRender;
   mesh.onAfterRender = function (...args: any[]) {draws++; original.apply(this,args);};
   return original;
  });
  const capture = () => {
   // Force both actual draws at the same fixed step even when the still-frame cache is valid.
   view.stillPresentation = null;
   view.render(0,1);
   const buffer = new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
   gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
   return buffer;
  };
  try {
   const before = capture(), firstDraws = draws;
   const oldWidths = batch.materialSurfaces.map((surface: any) => surface.texture.image.width);
   // A previously unused slot forces reallocation in the candidate. Visible slots must still sample correctly.
   for (const surface of batch.materialSurfaces) {
    surface.write(1023,{clip:'Stand',seconds:0},{runId:'table-render',entityId:1023,time:0,teamColor:[.1,.8,.2]});
    surface.flush();
   }
   const after = capture();
   let changedPixels = 0, maxChannelDifference = 0, differentFromFirstPixel = 0;
   for (let i=0;i<before.length;i+=4) {
    let delta=0;
    for(let channel=0;channel<4;channel++)delta=Math.max(delta,Math.abs(before[i+channel]-after[i+channel]));
    if(delta){changedPixels++;maxChannelDifference=Math.max(maxChannelDifference,delta);}
    if(before[i]!==before[0]||before[i+1]!==before[1]||before[i+2]!==before[2])differentFromFirstPixel++;
   }
   if(!firstDraws||draws===firstDraws||differentFromFirstPixel<100||g.qaWorld.tick!==tick)throw Error('Unable to verify two actual draws of the frozen field');
   return {model,tick,active:batch.count,oldWidths,newWidths:batch.materialSurfaces.map((s:any)=>s.texture.image.width),
    drawsBefore:firstDraws,drawsAfter:draws-firstDraws,changedPixels,maxChannelDifference,differentFromFirstPixel};
  } finally {batch.meshes.forEach((mesh:any,i:number)=>{mesh.onAfterRender=previous[i];});}
 };
 g.qaMaterialGpuGrowth = () => {
  const owner = [...view.gpu.values()].find(batch => batch.materialSurfaces.length)?.materialSurfaces[0];
  if (!owner || !gl.getExtension('EXT_color_buffer_float')) throw Error('RGBA32F readback unavailable');
  const table = new owner.constructor(owner.prepared, owner.material, 1024, 32);
  const widths: number[] = [];
  let released = 0;
  const fbo = gl.createFramebuffer();
  if (!fbo) throw Error('Unable to allocate readback framebuffer');
  const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
  try {
   for (const slot of [0, 31, 32, 64, 1023, 0]) {
    const old = table.texture, props = view.renderer.properties;
    const native = props.has(old) && props.get(old).__webglTexture;
    table.write(slot, {clip: 'Stand', seconds: slot / 60}, {runId: 'gpu-table', entityId: slot, time: 1,
     teamColor: [slot / 1024,.37,.75], activity: .65});
    if (old !== table.texture && native) {
     if (gl.isTexture(native)) throw Error('Resized table retained the old GL texture');
     released++;
    }
    table.flush();
    view.renderer.initTexture(table.texture);
    const {width, height, data} = table.texture.image, output = new Float32Array(data.length);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, props.get(table.texture).__webglTexture, 0);
    if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete material readback');
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, output);
    const expected = new Uint32Array(data.buffer, data.byteOffset, data.length);
    if (!new Uint32Array(output.buffer).every((bits, i) => bits === expected[i])) throw Error('GPU material slot differs at width ' + width);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous);
    widths.push(width);
   }
   return {widths, released};
  } finally {
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous); gl.deleteFramebuffer(fbo);
   table.material.dispose(); table.texture.dispose();
  }
 };
 async function materialState() {
  const seen = new Set<any>(), values: [string, number, string][] = [];
  let allocatedBytes = 0, cpuBytes = 0, uploaded = 0, slots = 0, used = 0, mostUsed = 0;
  // Independent asset jobs can finish in a different order across cold loads.
  const ordered = [...view.gpu.keys()].sort();
  for (const model of ordered) for (const [index, surface] of view.gpu.get(model).materialSurfaces.entries()) {
   if (seen.has(surface)) continue;
   seen.add(surface);
   const texture = surface.texture, {width, height, data} = texture.image;
   const native = view.renderer.properties.has(texture) && view.renderer.properties.get(texture).__webglTexture;
   const record = native && gl.isTexture(native) && allocations.get(native);
   if (record && record.uploads > 0 && record.levels === 1 && record.format === gl.RGBA32F && record.width === width && record.height === height) {
    uploaded++;
    allocatedBytes += width * height * 16;
   }
   const usedHere = surface.slotRows.length;
   cpuBytes += data.byteLength; slots += width; used += usedHere; mostUsed = Math.max(mostUsed, usedHere);
   const canonical = new Float32Array(usedHere * height * 4);
   for (let y = 0; y < height; y++) canonical.set(data.subarray(y * width * 4, (y * width + usedHere) * 4), y * usedHere * 4);
   values.push([model,index,await hash(new Uint8Array(canonical.buffer))]);
  }
  return {tables: seen.size, uploaded, cpuBytes, allocatedBytes, slots, used, mostUsed, values: await hash(new TextEncoder().encode(JSON.stringify(values)))};
 }
 g.qaStopAtlasCheck = () => {for (const [name, original] of originals) api[name] = original;};
 g.qaAtlasViewCheck = async (includeImage = false) => {
  view.render(0, 1);
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  const rgba = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
  const report = g.__SC2_REPORT__();
  const tracks = [...view.gpu].map(([key, batch]) => [key, [...batch.weaponTracks].map(([clip, points]: [string, any[]]) =>
   [clip, points.map(point => [point.x, point.y, point.z])])]);
  const state = g.qaWorld.captureRun();
  const replacer = (_key: string, val: unknown) => val instanceof Map ? [...val] : val instanceof Set ? [...val] : val;
  const image = includeImage ? view.canvas.toDataURL('image/png') : undefined;
  return {width, height, pixels: await hash(rgba), image,
   world: await hash(new TextEncoder().encode(JSON.stringify(state, replacer))),
   sockets: await hash(new TextEncoder().encode(JSON.stringify(tracks))),
   camera: view.camera.matrixWorld.toArray(), tick: g.qaWorld.tick, draws: report.drawCalls, triangles: report.triangles,
   shadows: report.shadows, contact: report.contact, effects: report.sourceCombat, errors: report.errors,
   atlas: allocationsNow(), materialTables: materialTables ? await materialState() : undefined};
 };
}
