/** Freeze one presented frame and vary only the actual unit material sampler's row stride. */
export async function sampleMaterialWidths({tick, blocks = 32, checkCopy = false}) {
 const check = (condition, message) => { if (!condition) throw Error(message); };
 const dataWords = data => new Uint32Array(data.buffer, data.byteOffset, data.length);
 function copyRows(image, columns, used) {
  const {data, width, height} = image;
  check(data instanceof Float32Array && data.length === width * height * 4 && used > 0 &&
   used <= Math.min(width, columns), 'Material storage does not cover the active slots');
  const copy = new Float32Array(columns * height * 4), from = dataWords(data), to = dataWords(copy);
  const words = used * 4;
  for (let row = 0; row < height; row++) {
   const start = row * width * 4, dest = row * columns * 4;
   to.set(from.subarray(start, start + words), dest);
   for (let slot = 0; slot < words; slot++)
    check(to[dest + slot] === from[start + slot], 'Material row lost a Float32 bit');
  }
  return copy;
 }
 if (checkCopy) {
  const image = {width: 64, height: 3, data: new Float32Array(64 * 3 * 4)};
  const bits = dataWords(image.data);
  for (let index = 0; index < bits.length; index++) bits[index] = 0x80000000 + index;
  bits[1] = 0x7fc00011;
  for (const columns of [32, 128, 1024]) {
   const copy = dataWords(copyRows(image, columns, 19));
   check(copy[0] === 0x80000000 && copy[1] === 0x7fc00011 && copy[19 * 4] === 0 &&
    copy[2 * columns * 4 + 75] === bits[2 * 64 * 4 + 75], 'Row stride self-check failed');
  }
  let rejected = false;
  try { copyRows(image, 32, 33); } catch { rejected = true; }
  check(rejected, 'An undersized texture must be rejected');
  return true;
 }

 const {qaWorld: world, qaView: view, qaReady: ready} = window;
 const renderer = view.renderer, beauty = view.heroComposer.passes[0], gl = renderer.getContext();
 const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const paused = () => world.phase === 'battle' && world.stage === 12 && world.tick === tick && world.paused &&
  !ready.state.kind && !view.assetsPending && !view.backgroundBusy && !view.entryPreparation && !view.dynamicResolution;
 check(paused() && view.sceneShadows.enabled && view.contact.enabled, 'Expected paused original-quality battle with both depth passes');
 check(timer && gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) === null, 'GPU timer unavailable or already active');
 const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
 const cameraKey = () => JSON.stringify([view.camera.matrixWorld.elements, view.camera.projectionMatrix.elements]);
 const originalDraw = renderer.renderBufferDirect, originalBeauty = beauty.render;
 const originalShadow = renderer.shadowMap.render, originalViewRender = view.render;
 const cases = ['1024-a', '1024-b', '128', '32'];
 const balancedOrder = [[0,1,3,2],[1,2,0,3],[2,3,1,0],[3,0,2,1]];
 const tables = new Map(), samplerLocations = new Map(), owned = [], pending = [], samples = [], pixels = [];
 let mode = 'normal', variant = 'native', target = null, shadow = false, swapped = false, query = null, row = null;
 const drawCounts = () => ({draws: 0, triangles: 0, slots: 0, shadowCalls: 0});
 let drawProof = [], proofTexture = [], stats = drawCounts(), hdr = null, disjoint = 0, dropped = 0;

 function switchTables(name) {
  for (const table of tables.values()) table.uniform.value = name === 'native' ? table.source : table.variants.get(name);
 }
 function closeQuery() {
  if (query === null) return;
  gl.endQuery(timer.TIME_ELAPSED_EXT);
  row.queries.push(query);
  query = null;
 }
 function inspectDraw(material, object, geometry, group) {
  const program = gl.getParameter(gl.CURRENT_PROGRAM);
  check(program, 'Expected an active forward unit program');
  if (!samplerLocations.has(program)) samplerLocations.set(program, {location: gl.getUniformLocation(program, 'umState'), id: samplerLocations.size});
  const {location, id} = samplerLocations.get(program);
  drawProof.push([object.id, geometry.id, material.id, object.count, group?.start, group?.count, id]);
  if (location === null) return;
  const uniform = renderer.properties.get(material).uniforms?.umState;
  check(uniform, 'Unit shader binds umState without a Three.js uniform');
  if (mode === 'discover') {
   if (!tables.has(uniform)) tables.set(uniform, {uniform, source: uniform.value, used: 0});
   const table = tables.get(uniform);
   check(table.source === uniform.value, 'Material sampler switched during discovery');
   table.used = Math.max(table.used, object.count);
  }
  const table = tables.get(uniform);
  check(table && object.count <= table.used, 'Unrecorded unit material binding or slot');
  const expected = variant === 'native' ? table.source : table.variants.get(variant);
  const properties = renderer.properties.get(expected);
  check(uniform.value === expected && properties.__webglTexture && properties.__version === expected.version,
   'Forward sampler does not point at an uploaded texture');
  const active = gl.getParameter(gl.ACTIVE_TEXTURE), unit = gl.getUniform(program, location);
  check(Number.isInteger(unit) && unit >= 0, 'Invalid material sampler unit');
  gl.activeTexture(gl.TEXTURE0 + unit);
  try {
   check(gl.getParameter(gl.TEXTURE_BINDING_2D) === properties.__webglTexture, 'GPU sampled another texture');
  } finally { gl.activeTexture(active); }
  proofTexture.push(expected.image.width);
 }
 renderer.renderBufferDirect = function (...args) {
  if (!target || shadow || renderer.getRenderTarget() !== target) return originalDraw.apply(this, args);
  const [, , geometry, material, object, group] = args;
  if (!geometry.hasAttribute('unitPose') || !object.isInstancedMesh || object.count === 0) {
   closeQuery();
   return originalDraw.apply(this, args);
  }
  if (!swapped && variant !== 'native') { switchTables(variant); swapped = true; }
  if (row && query === null) {
   query = gl.createQuery();
   check(query, 'Unable to create unit GPU query');
   gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
  }
  stats.draws++;
  stats.slots += object.count;
  const start = Math.max(geometry.drawRange.start, group?.start ?? 0);
  const end = Math.min(geometry.drawRange.start + geometry.drawRange.count, (group?.start ?? 0) + (group?.count ?? Infinity),
   geometry.index?.count ?? geometry.attributes.position.count);
  stats.triangles += Math.floor(Math.max(0, end - start) / 3) * object.count;
  const value = originalDraw.apply(this, args);
  if (mode === 'discover' || mode === 'picture') inspectDraw(material, object, geometry, group);
  return value;
 };
 renderer.shadowMap.render = function (...args) {
  if (!target) return originalShadow.apply(this, args);
  check(!swapped, 'Forward texture replacement leaked into the shadow pass');
  shadow = true;
  stats.shadowCalls++;
  try { return originalShadow.apply(this, args); }
  finally { shadow = false; }
 };
 function readHdr() {
  check(renderer.getRenderTarget() === target && gl.getError() === gl.NO_ERROR, 'Wrong HDR readback target or preceding GL error');
  check(gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0,
   gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE) === gl.FLOAT, 'Expected a floating-point HDR attachment');
  const type = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE);
  check(gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT) === gl.RGBA && (type === gl.FLOAT || type === gl.HALF_FLOAT), 'Unsupported HDR readback type');
  const length = 1280 * 800 * 4;
  const data = type === gl.FLOAT ? new Float32Array(length) : new Uint16Array(length);
  gl.readPixels(0, 0, 1280, 800, gl.RGBA, type, data);
  check(gl.getError() === gl.NO_ERROR, 'HDR readback failed');
  return {type, bits: type === gl.FLOAT ? dataWords(data) : data};
 }
 beauty.render = function (...args) {
  target = args[2];
  try {
   check(!this.renderToScreen && target.width === 1280 && target.height === 800, 'Expected original 1280×800 HDR');
   const value = originalBeauty.apply(this, args);
   closeQuery();
   if (mode === 'picture' || mode === 'discover') hdr = readHdr();
   return value;
  } finally {
   closeQuery();
   if (swapped) switchTables('native');
   swapped = false;
   target = null;
  }
 };
 function frame(name, action = 'normal') {
  check(paused() && !swapped, 'Sample advanced or a material was left switched');
  mode = action;
  variant = name;
  stats = drawCounts();
  drawProof = [];
  proofTexture = [];
  hdr = null;
  view.renderScene();
  check(stats.draws > 0 && stats.shadowCalls === 1, 'Missing units or directional shadow pass');
  return {counts: {...stats, calls: renderer.info.render.calls, totalTriangles: renderer.info.render.triangles},
   draws: drawProof, bound: proofTexture, hdr};
 }
 function prepareTextures() {
  const storage = gl.texStorage2D, nativeUpload = gl.texSubImage2D;
  let allocated, uploads;
  gl.texStorage2D = function (...args) { allocated.push(args); return storage.apply(this, args); };
  gl.texSubImage2D = function (...args) { uploads++; return nativeUpload.apply(this, args); };
  try {
   for (const table of tables.values()) {
    const source = table.source;
    check(source.isDataTexture && !source.generateMipmaps && !source.flipY && !source.premultiplyAlpha &&
     source.mipmaps.length === 0 && source.unpackAlignment === 1, 'Unexpected unit table texture contract');
    table.variants = new Map();
    const byWidth = new Map();
    for (const name of cases) {
     const requested = Number(name.split('-')[0]);
     const width = Math.max(requested, 2 ** Math.ceil(Math.log2(table.used)));
     let texture = byWidth.get(width);
     if (!texture) {
      const {height} = source.image;
      const values = copyRows(source.image, width, table.used);
      texture = new source.constructor(values, width, height, source.format, source.type, source.mapping,
       source.wrapS, source.wrapT, source.magFilter, source.minFilter, source.anisotropy, source.colorSpace);
      texture.internalFormat = source.internalFormat;
      texture.needsUpdate = true;
      owned.push(texture);
      allocated = [];
      uploads = 0;
      renderer.initTexture(texture);
      const [[target, levels, format, gpuWidth, gpuHeight] = []] = allocated;
      check(allocated.length === 1 && target === gl.TEXTURE_2D && levels === 1 && format === gl.RGBA32F &&
       gpuWidth === width && gpuHeight === height && uploads === 1 && gl.getError() === gl.NO_ERROR,
       'Expected one RGBA32F allocation and initial upload for the width variant');
      byWidth.set(width, texture);
     }
     table.variants.set(name, texture);
    }
   }
  } finally { gl.texStorage2D = storage; gl.texSubImage2D = nativeUpload; }
 }
 function dropPending() {
  for (const entry of pending.splice(0)) for (const item of entry.queries) gl.deleteQuery(item);
 }
 function collect() {
  if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
   disjoint++;
   dropped += pending.length;
   dropPending();
   return;
  }
  while (pending.length && pending[0].queries.every(item => gl.getQueryParameter(item, gl.QUERY_RESULT_AVAILABLE))) {
   const {queries, ...entry} = pending.shift();
   const ms = queries.reduce((sum, item) => sum + gl.getQueryParameter(item, gl.QUERY_RESULT) / 1e6, 0);
   for (const item of queries) gl.deleteQuery(item);
   samples.push({...entry, ms, segments: queries.length});
  }
 }
 async function drain(limit) {
  collect();
  const deadline = performance.now() + 8000;
  while (pending.length >= limit && performance.now() < deadline) { await nextFrame(); collect(); }
 }
 function checkFrame(expected, actual) {
  check(JSON.stringify(expected.counts) === JSON.stringify(actual.counts), 'Draw counts differ between material widths');
 }
 function checkPixels(reference, name) {
  const current = frame(name, 'picture');
  checkFrame(reference, current);
  check(JSON.stringify(reference.draws) === JSON.stringify(current.draws), 'Forward draws, order or actual program changed');
  check(current.bound.length === reference.bound.length && reference.bound.length > 0, 'Active material bindings changed');
  check(reference.hdr.type === current.hdr.type && reference.hdr.bits.length === current.hdr.bits.length, 'HDR formats differ');
  let mismatchPixels = 0, mismatchChannels = 0, nonblack = 0;
  for (let offset = 0; offset < reference.hdr.bits.length; offset += 4) {
   let different = 0;
   for (let channel = 0; channel < 4; channel++) different += Number(reference.hdr.bits[offset + channel] !== current.hdr.bits[offset + channel]);
   mismatchPixels += Number(different > 0);
   mismatchChannels += different;
   nonblack += Number(!!(reference.hdr.bits[offset] || reference.hdr.bits[offset + 1] || reference.hdr.bits[offset + 2]));
  }
  check(nonblack > 0, 'HDR reference was black');
  pixels.push({name, compared: reference.hdr.bits.length / 4, mismatchPixels, mismatchChannels, boundWidths: current.bound});
 }

 try {
  originalViewRender.call(view, 0, 1);
  view.render = () => {};
  const camera = cameraKey();
  for (let index = 0; index < 4; index++) { await nextFrame(); frame('native'); }
  const reference = frame('native', 'discover');
  check(tables.size > 0 && reference.bound.length > 0, 'No active unit material samplers');
  prepareTextures();
  for (const name of [...cases, 'native']) checkPixels(reference, name);
  const inventory = Array.from(tables.values(), table => ({used: table.used, height: table.source.image.height,
   original: table.source.image.width, widths: Object.fromEntries(cases.map(name => [name, table.variants.get(name).image.width]))}));
  check(inventory.some(table => table.widths['32'] < table.widths['128']), 'No distinct small and medium sampled widths');
  if (pixels.every(picture => picture.mismatchPixels === 0)) {
   for (let index = 0; index < 3; index++) for (const name of cases) { await nextFrame(); frame(name); }
   gl.finish(); // Keep allocation, upload, readback and initial width switches outside the timing loop.
   for (let block = 0; block < blocks; block++) for (const index of balancedOrder[block % 4]) {
    await nextFrame();
    await drain(6);
    check(pending.length < 6, 'GPU timing queue did not drain');
    const entry = {block, name: cases[index], queries: []};
    row = entry;
    try { checkFrame(reference, frame(entry.name)); }
    finally { pending.push(entry); row = null; }
    check(entry.queries.length > 0, 'No forward unit queries');
   }
   await drain(1);
  }
  for (const name of cases) checkPixels(reference, name);
  check(cameraKey() === camera, 'Frozen camera drifted');
  return {tick, blocks, camera, counts: reference.counts, boundDraws: reference.bound.length, inventory,
   hdrType: reference.hdr.type, pixels, disjoint, dropped, outstanding: pending.length, samples,
   render: window.__SC2_REPORT__().resolution};
 } finally {
  dropPending();
  switchTables('native');
  renderer.renderBufferDirect = originalDraw;
  renderer.shadowMap.render = originalShadow;
  beauty.render = originalBeauty;
  view.render = originalViewRender;
  for (const texture of owned) texture.dispose();
 }
}
