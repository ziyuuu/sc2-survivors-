import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execute = promisify(execFile);

export async function processResidency(page) {
 const application = await page.evaluate(() => {
  const {qaView: view, qaWorld: world, __SC2_REPORT__: report} = window;
  const {resourceMemory, animationAtlasBytes} = report();
  const id = 'LurkerAttackSpikeEx2', batch = view.sourceCombatEffects.player.rigid.get(id);
  const surfaces = batch?.parts.map(({surface, retainedMaterial}) => ({width: surface.texture.image.width,
   height: surface.texture.image.height, cpuBytes: surface.data.byteLength, retainedMaterial: retainedMaterial?.id ?? null}));
  return {tick: world.tick, phase: world.phase, resourceMemory, animationAtlasBytes, surfaces,
   gpuObjects: {...view.renderer.info.memory, programs: view.renderer.info.programs.length}};
 });
 const cdp = await page.context().browser()?.newBrowserCDPSession();
 if (!cdp) return {application, system: null};
 try {
  const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
  const types = new Map(processInfo.map(({id, type}) => [id, type]));
  const ids = [...types.keys()].filter(Number.isSafeInteger);
  if (!ids.length) return {application, system: null};
  const script = `$rows = @(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Select-Object Id,PrivateMemorySize64,WorkingSet64); ConvertTo-Json -InputObject $rows -Compress`;
  const {stdout} = await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {windowsHide: true});
  const seen = stdout.trim() ? [JSON.parse(stdout)].flat() : [];
  const processes = seen.map(row => ({id: row.Id, type: types.get(row.Id), privateBytes: row.PrivateMemorySize64, workingSetBytes: row.WorkingSet64}));
  return {application, system: {expected: ids.length, processes, privateBytes: processes.reduce((n, row) => n + row.privateBytes, 0)}};
 } finally {await cdp.detach();}
}

export async function confirmBrowserExit(profile, port, samples) {
 const pids = [...new Set(samples.flatMap(sample => sample?.system?.processes.map(row => row.id) ?? []))].filter(Number.isSafeInteger);
 const tracked = pids.length ? `${pids.join(',')}` : '-1';
 const escaped = profile.replaceAll("'", "''");
 const script = `$profile = '${escaped}'; $tracked = @(${tracked}); ` +
  `$owned = @(Get-CimInstance Win32_Process -Filter \"Name = 'chrome.exe'\" | Where-Object { ` +
  `$tracked -contains $_.ProcessId -or ($_.CommandLine -and $_.CommandLine.IndexOf($profile, [StringComparison]::OrdinalIgnoreCase) -ge 0) } | ` +
  `ForEach-Object ProcessId); $listen = @(Get-NetTCPConnection -State Listen -LocalPort ${port} -ErrorAction SilentlyContinue); ` +
  `[PSCustomObject]@{pids = $owned; listen = $listen.Count} | ConvertTo-Json -Compress`;
 for (let attempt = 0; attempt < 3; attempt++) {
  const {stdout} = await execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {windowsHide: true});
  const result = JSON.parse(stdout);
  if (result.pids.length === 0 && result.listen === 0) return {trackedPids: pids, listeningPort: port, remainingPids: [], listeners: 0};
  if (attempt === 2) throw Error('QA browser or listening port remained after close: ' + stdout);
 }
}

/** No page or clock inputs beyond a real click on the visible departure and ordinary gameplay. */
export function watchShopDeparture() {
 const {qaView: view, qaWorld: world, qaReady: ready} = window;
 if (world.phase !== 'reward' || world.stage !== 11 || world.rewardRound !== 'random') throw Error('Expected stage-12 supply shop');
 const originalStep = world.step, originalRender = view.renderScene;
 const step = Object.getOwnPropertyDescriptor(world, 'step'), render = Object.getOwnPropertyDescriptor(view, 'renderScene');
 let at, firstFixed, firstColour, firstHit, done;
 window.qaGrowthShop = new Promise(resolve => {done = resolve;});
 const timer = setTimeout(() => finish('timeout'), 180000);
 function click(event) {
  if (!event.isTrusted || !event.target?.closest?.('button[data-action="skip"]') || at !== undefined) return;
  at = performance.now();
 }
 function finish(reason) {
  clearTimeout(timer);
  document.removeEventListener('click', click, true);
  if (step) Object.defineProperty(world, 'step', step); else delete world.step;
  if (render) Object.defineProperty(view, 'renderScene', render); else delete view.renderScene;
  done({reason, trusted: at !== undefined, firstFixed, firstColour, firstHit, stage: world.stage, tick: world.tick});
 }
 document.addEventListener('click', click, true);
 world.step = function (...args) {
  if (at === undefined || world.phase !== 'battle' || world.stage !== 12) return originalStep.apply(this, args);
  const tick = world.tick, serial = world.visualSerial;
  const result = originalStep.apply(this, args);
  if (world.tick > tick) {
   firstFixed ??= {ms: performance.now() - at, tick: tick + 1};
   if (!firstHit) {
    const events = world.visualEvents;
    for (let i = events.length - 1; i >= 0 && events[i].serial > serial; i--) {
     const event = events[i];
     if (event.kind === 'hit' && (event.hitSourceId !== undefined || event.weaponHit))
      firstHit = {ms: performance.now() - at, tick: world.tick, serial: event.serial, source: event.hitSourceId,
       target: event.targetId ?? event.entityId, weapon: !!event.weaponHit};
    }
   }
  }
  return result;
 };
 view.renderScene = function (...args) {
  const result = originalRender.apply(this, args);
  if (at !== undefined && args[0] !== false && world.phase === 'battle' && world.stage === 12 && !ready.state.kind &&
   view.displayedFrame.calls > 0) {
   firstColour ??= {ms: performance.now() - at, tick: world.tick, draws: view.displayedFrame.calls};
   if (firstFixed && firstHit) finish('complete');
  }
  return result;
 };
}

/** One real fixed step and one real rendered frame per input interval. Visual witness only.
 * @param {number[] | {stage: number, ticks: number[], inspectSource?: boolean, inspectMaterials?: boolean}} selection */
export function watchFixedGrowthWitness(selection = [2336, 2337, 2338, 2339, 2340]) {
 const {qaView: view, qaWorld: world, qaDriver: driver, qaReady: ready} = window;
 const settings = Array.isArray(selection) ? {stage:12, ticks:selection} : selection;
 if (settings.stage === 18) {
  if (world.stage !== 17 || world.tick !== 99000 || world.phase !== 'reward' || ready.state.kind) throw Error('Expected the stage 17 departure shop');
 } else if (world.stage !== 12 || world.tick !== 2016 || !world.paused || ready.state.kind) throw Error('Expected paused dense save');
 const targets = [...settings.ticks], {renderer} = view, gl = renderer.getContext();
 const ownAdvance = Object.getOwnPropertyDescriptor(driver, 'advance'), ownRender = Object.getOwnPropertyDescriptor(view, 'render');
 const advance = driver.advance, render = view.render, frames = [];
 let resolve;
 window.qaGrowthWitness = new Promise(done => {resolve = done;});
 const timeout = setTimeout(() => finish('timeout'), settings.stage === 18 ? 150000 : 90000);
 const active = () => world.phase === 'battle' && world.stage === settings.stage && !world.paused && !ready.state.kind;
 const digest = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('');
 const compress = async bytes => {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer()).toBase64();
 };
 function finish(reason) {
  clearTimeout(timeout);
  if (ownAdvance) Object.defineProperty(driver, 'advance', ownAdvance); else delete driver.advance;
  if (ownRender) Object.defineProperty(view, 'render', ownRender); else delete view.render;
  resolve(Promise.all(frames).then(frames => ({reason, frames})));
 }
 driver.advance = function (dt) {return advance.call(this, active() ? this.dt : dt);};
 view.render = function (dt, alpha) {
  if (!active()) return render.call(this, dt, alpha);
  const result = render.call(this, driver.dt, 1), tick = world.tick;
  if (tick === targets[0] && view.displayedFrame.calls > 0) {
   targets.shift();
   const {width, height} = renderer.domElement, rgba = new Uint8Array(width * height * 4);
   gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
   const state = new TextEncoder().encode(JSON.stringify(world.captureRun(), (_, value) => {
    if (value instanceof Map) return {$map: [...value]};
    if (value instanceof Set) return {$set: [...value]};
    return value;
   }));
   const batch = view.sourceCombatEffects.player.rigid.get('LurkerAttackSpikeEx2'), mesh = batch?.parts[0]?.mesh;
   const camera = {position: view.camera.position.toArray(), quaternion: view.camera.quaternion.toArray(), projection: view.camera.projectionMatrix.toArray()};
   const data = {tick, width, height, drawCalls: view.displayedFrame.calls, triangles: view.displayedFrame.triangles,
    spikeCount: mesh?.count, spikeColourSlots: mesh?.instanceColor?.count ?? 0, camera, contextLost: gl.isContextLost()};
   if (settings.inspectSource) {
    const player = view.sourceCombatEffects.player;
    data.source = {counts:{...player.counts}, models:[...player.modelCounts].map(([model,counts]) => ({model,...counts}))};
   }
   if (settings.inspectMaterials) {
    const buffers = new Set(), widths = {}, activeWidths = {};
    let bytes = 0, activeTables = 0, activeSlots = 0, maxUsedSlots = 0;
    for (const batch of view.gpu.values()) {
     for (const surface of batch.materialSurfaces) {
      const {data, width, height} = surface.texture.image;
      if (!(data instanceof Float32Array) || data.length !== width * height * 4 || batch.count > width) {
       throw Error('Invalid live unit material table');
      }
      if (!buffers.has(data.buffer)) {
       buffers.add(data.buffer);
       widths[width] = (widths[width] ?? 0) + 1;
       bytes += data.buffer.byteLength;
      }
      if (batch.count > 0) {
       activeTables++;
       activeSlots += batch.count;
       maxUsedSlots = Math.max(maxUsedSlots, batch.count);
       activeWidths[width] = (activeWidths[width] ?? 0) + 1;
      }
     }
    }
    data.materialTables = {tableBuffers:buffers.size, bytes, widths, activeTables, activeSlots, maxUsedSlots, activeWidths};
   }
   frames.push(Promise.all([digest(rgba), digest(state), compress(rgba)]).then(([pixels, snapshot, rgbaGzip]) => ({...data, pixels, snapshot, rgbaGzip})));
  }
  if (targets.length === 0) finish('complete');
  else if (tick > targets[0]) finish('missed fixed step');
  return result;
 };
}

/** Controlled comparison on the frozen real stage, outside all performance samples. */
export async function sampleGrowthPixels() {
 const {qaView: view, qaWorld: world, qaReady: ready} = window;
 if (!world.paused || world.phase !== 'battle' || world.stage !== 12 || ready.state.kind) throw Error('Stage must be paused');
 const id = 'LurkerAttackSpikeEx2', player = view.sourceCombatEffects.player, live = player.rigid.get(id);
 const resource = player.resources.get(id), scene = view.sourceCombatEffects.sourceScene, {renderer} = view;
 if (!live || !resource || !scene.visible) throw Error('Missing prepared native ground spike');
 const clip = resource.definition.materialProfile.clips.find(clip => clip.name === 'Attack');
 if (!clip) throw Error('Missing native Attack clip');
 const {width, height} = renderer.domElement, gl = renderer.getContext(), tick = world.tick;
 const centre = view.cameraController.target, beforeTarget = renderer.getRenderTarget();
 const real = live.parts.map(({mesh}) => [mesh, mesh.visible]);
 const grown = live.constructor.create(resource, scene), direct = live.constructor.create(resource, scene);
 const compare = (left, right) => {
  let changed = 0, maxChannelDelta = 0;
  for (let i = 0; i < left.length; i += 4) {
   const delta = Math.max(Math.abs(left[i] - right[i]), Math.abs(left[i+1] - right[i+1]),
    Math.abs(left[i+2] - right[i+2]), Math.abs(left[i+3] - right[i+3]));
   if (delta) changed++;
   maxChannelDelta = Math.max(maxChannelDelta, delta);
  }
  return {changed, maxChannelDelta};
 };
 function instances(batch, count) {
  batch.begin();
  for (let index = 0; index < count; index++) {
   const x = centre.x + ((index % 9) - 4) * .44, z = centre.z + (Math.floor(index / 9) - 3) * .44;
   const seconds = Math.min(clip.duration, .14 + (index % 5) * .018);
   const phase = {clip, seconds, cycle: 0, offset: 0};
   batch.add({model: id, key: 'qa-frozen-' + index, seed: index, age: seconds,
    placement: {x, z, y: view.ground({x, z}), facing: index * .3}}, phase);
  }
  batch.end();
 }
 const setVisible = (batch, visible) => {for (const {mesh} of batch.parts) mesh.visible = visible;};
 const warmWhite = batch => {
  for (const {mesh} of batch.parts) mesh.setColorAt(0, mesh.material.color.clone().setRGB(1, 1, 1));
 };
 function capture() {
  view.renderScene(false);
  const pixels = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  return pixels;
 }
 const program = batch => batch.parts.map(({mesh, surface}) => ({object: mesh.id, geometry: mesh.geometry.id,
  material: surface.material.id, program: renderer.properties.get(surface.material).currentProgram?.id ?? null, instances: mesh.count,
  colourSlots: mesh.instanceColor?.count ?? 0}));
 try {
  renderer.setRenderTarget(null);
  for (const [mesh] of real) mesh.visible = false;
  direct.grow(128); // Start at final storage before any real colour use.
  warmWhite(grown);
  warmWhite(direct);
  setVisible(grown, false);
  setVisible(direct, false);
  const blank = capture();
  instances(grown, 64);
  setVisible(grown, true);
  capture();
  const before = program(grown);
  const previous = grown.parts.map(({surface}) => ({texture: surface.texture, material: surface.material}));
  const registered = ({texture, material}) => ({texture: renderer.properties.has(texture), material: renderer.properties.has(material)});
  const beforeGrowth = previous.map(registered);
  instances(grown, 65);
  const immediatelyAfterGrowth = previous.map(registered);
  const grownImage = capture(), after = program(grown);
  const afterRealDraw = previous.map(registered);
  const heldAfter = grown.parts.filter(part => part.retainedMaterial).length;
  setVisible(grown, false);
  instances(direct, 65);
  setVisible(direct, true);
  const expected = capture(), expectedAgain = capture();
  const whiteProgram = program(direct);
  const coloured = direct.parts.map(({mesh}) => [mesh, mesh.instanceColor]);
  let withoutColour, uncolouredProgram;
  try {
   for (const [mesh] of coloured) mesh.instanceColor = null;
   withoutColour = capture();
   uncolouredProgram = program(direct);
  } finally {
   for (const [mesh, color] of coloured) mesh.instanceColor = color;
  }
  const report = {tick, width, height, before, after, heldAfter, oldWebGLProperties: {beforeGrowth, immediatelyAfterGrowth, afterRealDraw},
   grownVsDirect: compare(grownImage, expected),
   directRepeat: compare(expected, expectedAgain), colouredVsUncoloured: compare(expected, withoutColour),
   whiteProgram, uncolouredProgram,
   blankVsEffect: compare(blank, expected), contextLost: gl.isContextLost()};
  if (world.tick !== tick || !world.paused) throw Error('Pixel sampling advanced the fixed simulation');
  return report;
 } finally {
  grown.dispose();
  direct.dispose();
  for (const [mesh, visible] of real) mesh.visible = visible;
  renderer.setRenderTarget(beforeTarget);
 }
}
