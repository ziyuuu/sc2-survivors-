/** Self-contained Playwright page function for the frozen original-quality release. */
export async function sampleUnitCoverage({tick, apparitionRow, blocks = 30}) {
 const {qaWorld: world, qaView: view, qaReady: ready} = window;
 const check = (condition, message) => {if (!condition) throw Error(message);};
 check(Number.isInteger(blocks) && blocks > 0, 'Invalid sample block count');
 check(world.phase === 'battle' && world.stage === 12 && world.tick === tick && world.paused &&
  !ready.state.kind && !view.assetsPending && !view.backgroundBusy && !view.entryPreparation &&
  !view.dynamicResolution, 'Expected a paused, ready original-quality battle');
 const renderer = view.renderer, composer = view.heroComposer, beauty = composer.passes[0];
 const gl = renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
 check(timer && gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) === null, 'GPU timer unavailable or busy');
 check(view.sceneShadows.enabled && view.contact.enabled, 'Expected both original depth passes');
 const originalDraw = renderer.renderBufferDirect, originalBeauty = beauty.render;
 const originalShadow = renderer.shadowMap.render, originalViewRender = view.render;
 const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
 const paused = () => world.tick === tick && world.paused && !view.assetsPending && !ready.state.kind &&
  !view.backgroundBusy && !view.entryPreparation;
 const materialOwners = new Map();
 for (const batch of view.gpu.values()) {
  const surfaces = new Map(batch.materialSurfaces.map(surface => [surface.material, surface]));
  const list = mesh => Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const [i, mesh] of batch.meshes.entries()) {
   const originals = list(mesh);
   const apparition = batch.apparitionMeshes[i];
   if (apparition) for (const [j, material] of list(apparition).entries())
    materialOwners.set(material, surfaces.get(originals[j]) ?? null);
   for (const material of originals) materialOwners.set(material, surfaces.get(material) ?? null);
  }
 }
 const rectsFor = (w, h) => {
  const halfWidth = Math.floor(w / 2), halfHeight = Math.floor(h / 2);
  return [[0,0,w,h],[0,0,halfWidth,halfHeight],[halfWidth,0,w-halfWidth,halfHeight],
   [0,halfHeight,halfWidth,h-halfHeight],[halfWidth,halfHeight,w-halfWidth,h-halfHeight]];
 };
 const cameraKey = () => JSON.stringify([view.camera.matrixWorld.elements, view.camera.projectionMatrix.elements]);
 let shadowCalls = 0;
 const pending = [];
 const result = [];
 let disjoint = 0, dropped = 0, selected = null, segment = null;
 let target = null, inShadow = false, scissor = null, targetRect = null;
 let size = null, census = null, capture = null;
 let frameDraws = 0, frameTriangles = 0, drawSequence = null;

 function finishSegment() {
  if (!scissor) return;
  if (segment) {
   gl.endQuery(timer.TIME_ELAPSED_EXT);
   selected.queries.push(segment);
   segment = null;
  }
  renderer.state.scissor(target.scissor);
  renderer.state.setScissorTest(target.scissorTest);
  scissor = null;
 }
 function recordSlots(geometry, material, count, category, triangles) {
  const row = census[category] ??= {draws:0,triangles:0,slots:0,discarded:0,unknown:0};
  row.draws++;
  row.triangles += triangles;
  row.slots += count;
  const surface = materialOwners.get(material);
  const attribute = geometry.getAttribute('unitApparition');
  const data = surface?.texture.image.data;
  const width = surface?.texture.image.width;
  const native = data instanceof Float32Array && Number.isInteger(width) &&
   width >= count && (apparitionRow + 1) * width * 4 <= data.length;
  if ((!surface && (!materialOwners.has(material) || !attribute || attribute.count < count)) || (surface && !native)) {
   row.unknown += count;
   return;
  }
  for (let index = 0; index < count; index++) {
   const alpha = surface ? data[(apparitionRow * width + index) * 4 + 3] : attribute.getW(index);
   if (!Number.isFinite(alpha)) row.unknown++;
   else if (category === 'apparition' ? alpha >= 1 : alpha < 1) row.discarded++;
  }
 }
 renderer.renderBufferDirect = function (...args) {
  if (!target || inShadow || renderer.getRenderTarget() !== target) return originalDraw.apply(this,args);
  const [, , geometry, material, object, group] = args;
  if (drawSequence) drawSequence.push([object.id, geometry.id, material.id, material.side, group?.start, group?.count,
   object.isInstancedMesh ? object.count : 1]);
  if (!geometry.hasAttribute('unitPose') || !object.isInstancedMesh || object.count === 0) {
   finishSegment();
   return originalDraw.apply(this,args);
  }
  if (!scissor) {
   scissor = target.scissor.clone().set(...targetRect);
   renderer.state.scissor(scissor);
   renderer.state.setScissorTest(true);
   if (selected) {
    segment = gl.createQuery();
    check(segment, 'Unable to create GPU timer');
    gl.beginQuery(timer.TIME_ELAPSED_EXT, segment);
   }
  }
  const start = Math.max(geometry.drawRange.start, group?.start ?? 0);
  const end = Math.min(geometry.drawRange.start + geometry.drawRange.count,
   (group?.start ?? 0) + (group?.count ?? Infinity), geometry.index?.count ?? geometry.attributes.position.count);
  const triangles = Math.floor(Math.max(0,end-start)/3) * object.count;
  frameDraws++;
  frameTriangles += triangles;
  if (census) recordSlots(geometry, material, object.count,
   object.name === 'equipment-apparition' ? 'apparition' : material.transparent ? 'otherTransparent' : 'body', triangles);
  return originalDraw.apply(this,args);
 };
 renderer.shadowMap.render = function (...args) {
  if (!target) return originalShadow.apply(this,args);
  inShadow = true;
  shadowCalls++;
  try {return originalShadow.apply(this,args);}
  finally {inShadow = false;}
 };

 function readHdr() {
  check(gl.getError() === gl.NO_ERROR, 'WebGL error before HDR readback');
  check(gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0,
   gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE) === gl.FLOAT, 'Expected floating-point HDR attachment');
  const format = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT);
  const type = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE);
  check(format === gl.RGBA && (type === gl.FLOAT || type === gl.HALF_FLOAT),
   'Unsupported raw HDR readback format/type: '+format+'/'+type);
  const count = target.width * target.height * 4;
  const pixels = type === gl.HALF_FLOAT ? new Uint16Array(count) : new Float32Array(count);
  gl.readPixels(0, 0, target.width, target.height, format, type, pixels);
  check(gl.getError() === gl.NO_ERROR, 'HDR readback failed');
  return {type, bits: type === gl.FLOAT ? new Uint32Array(pixels.buffer) : pixels};
 }
 beauty.render = function (...args) {
  target = args[2];
  const {width, height, viewport, scissorTest} = target;
  check(!this.renderToScreen && !scissorTest && viewport.x === 0 && viewport.y === 0 &&
   viewport.z === width && viewport.w === height && width === 1280 && height === 800,
   'Expected the frozen release 1280×800 HDR target');
  size = [width, height];
  targetRect = rectsFor(width,height)[selected?.rect ?? capture?.rect ?? 0];
  try {
   const rendered = originalBeauty.apply(this,args);
   finishSegment();
   if (capture) {
    check(renderer.getRenderTarget() === target && !gl.isEnabled(gl.SCISSOR_TEST) &&
     Array.from(gl.getParameter(gl.SCISSOR_BOX)).every((value,index) => value === target.scissor.getComponent(index)),
     'Render target scissor was not restored');
    capture.image = readHdr();
   }
   return rendered;
  } finally {
   finishSegment();
   target = null;
  }
 };

 function drawFrame(expected = null) {
  check(paused(), 'Sample became unpaused or entered resource preparation');
  frameDraws = frameTriangles = 0;
  shadowCalls = 0;
  view.renderScene();
  check(shadowCalls === 1 && frameDraws > 0, 'Missing forward units or the directional depth pass');
  const info = renderer.info.render;
  const counts = [frameDraws, frameTriangles, info.calls, info.triangles];
  if (expected) check(counts.every((value,index) => value === expected[index]), 'Draw counts differed between coverage cases');
  return counts;
 }
 function dropPending() {
  for (const row of pending.splice(0)) {
   for (const query of row.queries) gl.deleteQuery(query);
   dropped++;
  }
 }
 function collect() {
  if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
   disjoint++;
   dropPending();
   return;
  }
  while (pending.length && pending[0].queries.every(query => gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))) {
   const {queries, ...row} = pending.shift();
   const ms = queries.reduce((sum,query) => sum+gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6,0);
   for (const query of queries) gl.deleteQuery(query);
   result.push({...row, ms, segments:queries.length});
  }
 }
 function picture(rect, expected) {
  capture = {rect};
  drawSequence = [];
  try {
   const counts = drawFrame(expected);
   check(capture.image, 'Expected a pre-postprocessing HDR readback');
   return {counts, image:capture.image, sequence:JSON.stringify(drawSequence)};
  } finally {capture = drawSequence = null;}
 }
 function compare(reference, actual, rect) {
  check(reference.type === actual.type && reference.bits.length === actual.bits.length, 'HDR formats differ');
  const edge = rect === 0 ? 0 : 4;
  const [x,y,w,h] = rectsFor(...size)[rect];
  let compared = 0, mismatchPixels = 0, mismatchChannels = 0, nonblack = 0;
  for (let py = y+edge; py < y+h-edge; py++) for (let px = x+edge; px < x+w-edge; px++) {
   const base = (py*size[0]+px)*4;
   if (reference.bits[base] || reference.bits[base+1] || reference.bits[base+2]) nonblack++;
   let different = 0;
   for (let channel=0; channel<4; channel++) if (reference.bits[base+channel] !== actual.bits[base+channel]) different++;
   compared++;
   mismatchPixels += Number(different>0);
   mismatchChannels += different;
  }
  return {rect, compared, mismatchPixels, mismatchChannels, nonblack};
 }

 // Keep the production presentation state and frozen camera. Suppress only the
 // automatic render callback so it cannot submit frames between timed draws.
 try {
  originalViewRender.call(view,0,1);
  view.render = () => {};
  const camera = cameraKey();
  for (let i=0; i<6; i++) {await nextFrame(); drawFrame();}
  census = {};
  const reference = picture(0);
  const slots = census;
  census = null;
  // Pixel and scissor assertions run outside the GPU timing loop.
  const pixels = [];
  for (const rect of [0,1,2,3,4,0]) {
   const image = picture(rect,reference.counts);
   check(image.sequence === reference.sequence, 'Forward draw order or material identity changed');
   pixels.push(compare(reference.image,image.image,rect));
  }
  const cases = [0,1,2,3,4,5]; // 0 and 1 are full-screen repeats.
  for (let block=0; block<blocks; block++) for (let index=0; index<cases.length; index++) {
   const id = cases[(index+block)%cases.length];
   await nextFrame();
   collect();
   const waitUntil = performance.now()+8000;
   while (pending.length >= 6 && performance.now() < waitUntil) {await nextFrame(); collect();}
   check(pending.length < 6, 'GPU timer queue did not drain');
   const row = {block, id, rect:Math.max(0,id-1), queries:[]};
   selected = row;
   try {drawFrame(reference.counts);}
   finally {pending.push(row); selected = null;}
   check(row.queries.length, 'No unit-only GPU query');
  }
  const until = performance.now()+8000;
  while (pending.length && performance.now()<until) {await nextFrame(); collect();}
  const repeatedFrame = picture(0,reference.counts);
  check(repeatedFrame.sequence === reference.sequence && cameraKey() === camera, 'Camera or forward draws changed during timing');
  pixels.push(compare(reference.image,repeatedFrame.image,0));
  check(pixels.some(row => row.nonblack > 0), 'All HDR validation pixels are black');
  return {tick, size, hdrReadType:reference.image.type, camera, counts:reference.counts, slots, pixels,
   blocks, result, disjoint, dropped, outstanding:pending.length, render:window.__SC2_REPORT__().resolution};
 } finally {
  dropPending();
  renderer.renderBufferDirect = originalDraw;
  renderer.shadowMap.render = originalShadow;
  beauty.render = originalBeauty;
  view.render = originalViewRender;
 }
}
