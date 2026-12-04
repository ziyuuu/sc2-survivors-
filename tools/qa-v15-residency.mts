import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import type {Page} from '@playwright/test';

type Save = {raw: Buffer; sha256: string; stage: number; tick: number; phase: string; parties: number};
type Row = Record<string, unknown>;
type Hooks = {
 releaseApp: string;
 archive: (kind: string) => Promise<Save>;
 load: (page: Page, save: Save, label: string) => Promise<void>;
 returnToTitle: (page: Page) => Promise<void>;
 processMemory: (page: Page) => Promise<Row>;
 record: (row: Row, summary?: Row) => Promise<unknown>;
 highCampaign: (page: Page, options: {endlessSeconds: number; sample: (label: string) => Promise<void>}) => Promise<void>;
 beginFrames: (page: Page) => Promise<void>;
 frames: (page: Page, label: string, duration: number) => Promise<unknown>;
};
const action = (page: Page, name: string) => page.locator('[data-action="' + name + '"]:visible:enabled').first();
const fleet = '[aria-label="旗舰配装"][aria-modal=true]';

// Reads the actual game's owners. Temporary collections are discarded on each
// sample so the probe cannot itself pin previous scenes, materials or buffers.
function census() {
 const g = window as any, w = g.qaWorld, v = g.qaView;
 const player = v.sourceCombatEffects.player;
 const backing = new Map<object, number>();
 const tables = new Set<any>();
 for (const batch of v.gpu.values()) {
  batch.retainedResources(backing);
  for (const surface of batch.materialSurfaces) tables.add(surface);
 }
 let materialStateBytes = 0, uploadedStateBytes = 0, usedColumns = 0, largestUsed = 0, tableColumns = 0;
 for (const surface of tables) {
  const tex = surface.texture, bytes = surface.data.byteLength, used = surface.slotRows.length;
  materialStateBytes += bytes;
  tableColumns += tex.image.width;
  usedColumns += used;
  largestUsed = Math.max(largestUsed, used);
  const props = v.renderer.properties;
  if (props.has(tex) && props.get(tex).__webglTexture) uploadedStateBytes += bytes;
 }
 const unitBackingEstimate = [...backing.values()].reduce((sum, bytes) => sum + bytes, 0);
 const geometries = new Set<any>(), materials = new Set<any>();
 let nodes = 0, meshes = 0;
 v.scene.traverse((node: any) => {
  nodes++;
  if (!node.isMesh) return;
  meshes++;
  geometries.add(node.geometry);
  for (const mat of Array.isArray(node.material) ? node.material : [node.material]) materials.add(mat);
 });
 let anchors = 0, anchorMeshes = 0;
 for (const anchor of v.stageWarm.values()) {
  anchors++;
  anchor.root.traverse((node: any) => {if (node.isMesh) anchorMeshes++;});
 }
 const listenerCount = (resources: Set<any>) => {
  let sum = 0, max = 0;
  for (const owner of resources) {
   const n = owner._listeners?.dispose?.length ?? 0;
   sum += n;
   max = Math.max(max, n);
  }
  return {sum, max};
 };
 let detachedCommon = 0;
 for (const mesh of v.commonWarmed) {
  let root = mesh;
  while (root.parent) root = root.parent;
  if (root !== v.scene) detachedCommon++;
 }
 const r = g.__SC2_REPORT__();
 const src = r.sourceCombat.source;
 return {
  phase: w.phase, stage: w.stage, tick: w.tick, time: w.time, round: w.endless?.round ?? 0,
  endlessSeconds: w.endlessElapsed, shots: w.stats.shots, units: w.entities.size,
  fleet: Boolean(document.querySelector('[aria-label="旗舰配装"][aria-modal=true]')?.getClientRects().length),
  tracked: r.resourceMemory, background: r.background, errors: r.errors, pending: v.assetsPending,
  gl: {...v.renderer.info.memory, programs: v.renderer.info.programs.length},
  scene: {nodes, meshes, geometries: geometries.size, materials: materials.size,
   geometryDisposeListeners: listenerCount(geometries), materialDisposeListeners: listenerCount(materials)},
  models: {unitBatches: v.gpu.size, unitBackingEstimate, backingObjects: backing.size,
   atlasBytes: v.animationAtlasBytes, mapViews: v.mapViews.size, activeMap: v.mapViews.has(v.mapTerrain),
   anchors, anchorMeshes, common: v.commonWarmed.size, detachedCommon, screen: v.screenWarmed.size,
   retained: v.retainedRequired.size, contextEpoch: v.contextEpoch},
  materialTables: {tables: tables.size, tableColumns, usedColumns, largestUsed, materialStateBytes, uploadedStateBytes},
  materialUploads: r.materialUploads,
  effects: {resources: player.resources.size, batches: player.batches.size, meshInstances: src.meshInstances,
   rigid: src.rigid.length, poseParticles: src.particleCache, activeRequests: src.activeRequests.length},
 };
}

async function pausedState(page: Page) {
 const state = await page.evaluate(() => {
  const w = (window as any).qaWorld;
  return {stage: w.stage, tick: w.tick, paused: w.paused, shots: w.stats.shots,
   units: [...w.entities.values()].map((u: any) => [u.id, u.unitType, u.hp, u.x, u.z])};
 });
 assert.equal(state.paused, true);
 const hash = createHash('sha256').update(JSON.stringify(state.units)).digest('hex');
 return {stage: state.stage, tick: state.tick, shots: state.shots, entities: state.units.length, hash};
}

// The observer holds only weak references. Count actual Three.js disposal
// events, then check if the game's own warm set still retains those objects.
async function disposalBattle(page: Page, hooks: Hooks) {
 await page.evaluate(() => {
  const g = window as any, set = g.qaView.commonWarmed;
  const descriptor = Object.getOwnPropertyDescriptor(set, 'add'), add = set.add;
  const seen = new WeakSet<object>(), disposed = new WeakSet<object>(), watched: WeakRef<any>[] = [];
  const names: Record<string, number> = {};
  const onDispose = ({target}: {target: any}) => {
   disposed.add(target);
   const name = target.name || '(unnamed)';
   names[name] = (names[name] ?? 0) + 1;
   target.removeEventListener('dispose', onDispose);
  };
  function watch(mesh: any) {
   if (seen.has(mesh)) return;
   seen.add(mesh);
   mesh.addEventListener('dispose', onDispose);
   watched.push(new WeakRef(mesh));
  }
  for (const mesh of set) watch(mesh);
  Object.defineProperty(set, 'add', {configurable: true, value: function(mesh: any) {
   const result = add.call(this, mesh);
   watch(mesh);
   return result;
  }});
  g.qaEffectDisposal = {
   read() {return {watched: watched.length, events: {...names}, retained: [...set].filter(mesh => disposed.has(mesh)).length};},
   close() {
    if (descriptor) Object.defineProperty(set, 'add', descriptor);
    else delete set.add;
    for (const ref of watched) ref.deref()?.removeEventListener('dispose', onDispose);
   },
  };
 });
 try {
  const save = await hooks.archive('heavy');
  await hooks.load(page, save, 'effect-disposal-load');
  const before = await pausedState(page);
  assert.equal(before.tick, save.tick);
  const stopAt = save.tick + 1200;
  await page.evaluate(stopAt => {
   const w = (window as any).qaWorld, original = w.step;
   w.step = function(...args: unknown[]) {
    const result = original.apply(this, args);
    if (this.tick === stopAt) {this.step = original; this.paused = true; this.changed();}
    return result;
   };
  }, stopAt);
  await page.locator('.pause-actions [data-action=pause]:visible').first().click();
  await page.waitForFunction(tick => {
   const w = (window as any).qaWorld;
   return w.tick === tick && w.paused;
  }, stopAt, {timeout: 120000});
  const after = await pausedState(page);
  const evidence = await page.evaluate(() => (window as any).qaEffectDisposal.read());
  const {errors, detail} = await page.evaluate(() => {
   const report = (window as any).__SC2_REPORT__();
   return {errors: report.errors, detail: report.combatDetail};
  });
  assert.deepEqual(errors, []);
  if (process.env.SC2_V15_DISPOSAL_COMPACT_HIGH === '1') assert.equal(detail, 'full');
  assert.ok(evidence.watched > 0 && after.shots > before.shots);
  await hooks.record({label: 'effect-disposal-battle', fixture: save.sha256, detail, before, after, ...evidence, system: await hooks.processMemory(page)});
 } finally {
  await page.evaluate(() => {const g = window as any; g.qaEffectDisposal.close(); delete g.qaEffectDisposal;});
 }
}

// End-of-run reachability experiment only. A mesh can legitimately live outside
// the displayed scene. Count it as freed only after the collector clears its
// weak reference, and separately measure any backing buffers that become unreachable.
async function retiredMeshes(page: Page, hooks: Hooks) {
 const cdp = await page.context().newCDPSession(page);
 try {
  const summary = await page.evaluate(() => {
   const g = window as any, view = g.qaView;
   const meshes: WeakRef<object>[] = [];
   const bytes = new Map<ArrayBufferLike, number>();
   const names: Record<string, number> = {};
   const remember = (a?: ArrayBufferView) => {if (a) bytes.set(a.buffer, a.buffer.byteLength);};
   for (const mesh of view.commonWarmed) {
    let root = mesh;
    while (root.parent) root = root.parent;
    if (root === view.scene) continue;
    meshes.push(new WeakRef(mesh));
    const name = mesh.name || mesh.material?.name || '(unnamed)';
    names[name] = (names[name] ?? 0) + 1;
    remember(mesh.instanceMatrix?.array); remember(mesh.instanceColor?.array); remember(mesh.geometry.index?.array);
    for (const attr of Object.values(mesh.geometry.attributes) as any[]) remember((attr.data ?? attr).array);
   }
   g.qaRetired = {meshes, buffers: [...bytes].map(([buffer, n]) => [new WeakRef(buffer), n])};
   return {meshes: meshes.length, buffers: bytes.size, bytes: [...bytes.values()].reduce((sum, n) => sum + n, 0), names};
  });
  const collect = async () => {
   await cdp.send('HeapProfiler.collectGarbage');
   await page.waitForTimeout(350);
   await cdp.send('HeapProfiler.collectGarbage');
   return page.evaluate(() => {
    const {meshes, buffers} = (window as any).qaRetired;
    return {meshes: meshes.filter((m: WeakRef<object>) => m.deref()).length,
     bytes: buffers.reduce((n: number, [b, size]: [WeakRef<object>, number]) => n + (b.deref() ? size : 0), 0)};
   });
  };
  const before = await collect();
  const removed = await page.evaluate(() => {
   const g = window as any;
   let n = 0;
   for (const ref of g.qaRetired.meshes) {
    const mesh = ref.deref();
    if (!mesh) continue;
    let root = mesh;
    while (root.parent) root = root.parent;
    if (root !== g.qaView.scene && g.qaView.commonWarmed.delete(mesh)) n++;
   }
   return n;
  });
  const after = await collect();
  await hooks.record({label: 'retired-mesh-reachability', ...summary, before, removed, after});
 } finally {
  await page.evaluate(() => {delete (window as any).qaRetired;});
  await cdp.detach();
 }
}

// Normal snapshots keep the collector untouched. This separate end-of-run
// check looks for live DOM and handlers retained across repeated fleet visits.
async function fleetListeners(page: Page, hooks: Hooks) {
 const cdp=await page.context().newCDPSession(page);
 const oneVisit=async()=>{
  await action(page,'starship').click();
  await page.locator(fleet).waitFor();
  await page.locator('#native-starship [data-act=close]:visible').first().click();
  await page.locator('#native-starship').waitFor({state:'hidden'});
 };
 try {
  await oneVisit();
  for(let visited=0;visited<=8;visited++){
   if(visited)await oneVisit();
   if(visited%4)continue;
   await cdp.send('HeapProfiler.collectGarbage');
   await page.waitForTimeout(250);
   await cdp.send('HeapProfiler.collectGarbage');
   const targets: Record<string, Record<string, number>>={};
   for(const [name,expression] of Object.entries({window:'window',document:'document',fleet:'document.getElementById("native-starship")'})){
    const {result}=await cdp.send('Runtime.evaluate',{expression,objectGroup:'fleet-handlers'});
    assert.ok(result.objectId,name);
    const {listeners}=await cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId,depth:0});
    const counts: Record<string, number>={};
    for(const listener of listeners)counts[listener.type]=(counts[listener.type]??0)+1;
    targets[name]=counts;
   }
   await cdp.send('Runtime.releaseObjectGroup',{objectGroup:'fleet-handlers'});
   await hooks.record({label:'post-gc-fleet-visits-'+visited,targets,dom:await cdp.send('Memory.getDOMCounters'),
    heap:await cdp.send('Runtime.getHeapUsage')});
  }
 } finally {await cdp.detach();}
}

async function checkFleetSources(page: Page, hooks: Hooks) {
 const {probeFleetListeners} = await import('./qa-v15-fleet-listeners.mts');
 const options = {expectedBuild: hooks.releaseApp};
 const result = await probeFleetListeners(page, options);
 const end = result.rows.filter(row => row.cycles === 8);
 await hooks.record({label: 'fleet-listener-source', ...result},
  {label: 'fleet-listener-source', delta: end.map(({mode, delta}) => ({mode, delta}))});
 const native = end.some(row => ['dom','pointer'].includes(row.mode) && row.delta.listeners > 0);
 const locator = end.some(row => row.mode === 'locator' && row.delta.listeners > 0);
 if (native || locator) {
  const extra = await probeFleetListeners(page, native
   ? {...options, modes: ['dom','pointer'], trace: true}
   : {...options, modes: ['idle','locator-click-only','locator']});
  await hooks.record({label: 'fleet-listener-detail', ...extra}, {label: 'fleet-listener-detail', native, locator});
 }
}

export async function runResidency(page: Page, hooks: Hooks, selection = 'residency') {
 const cdp = await page.context().newCDPSession(page);
 const sample = async (label: string) => {
  const at = performance.now();
  const scene = await page.evaluate(census);
  assert.deepEqual(scene.errors, []);
  const heap = await cdp.send('Runtime.getHeapUsage');
  const dom = await cdp.send('Memory.getDOMCounters');
  const system = await hooks.processMemory(page);
  assert.ok(typeof system.privateBytes === 'number' && system.privateBytes > 0, 'Chrome process counters unavailable');
  await hooks.record({label, ...scene, heap, dom, system, observedMs: Math.round(performance.now() - at)},
   {label, stage: scene.stage, tick: scene.tick, round: scene.round, gl: scene.gl, privateBytes: system.privateBytes});
 };
 const visitFleet = async (label: string) => {
  await action(page, 'starship').click();
  await page.locator(fleet).waitFor();
  const opened = performance.now();
  for (const seconds of [5, 30]) {
   await page.waitForTimeout(Math.max(0, seconds * 1000 - (performance.now() - opened)));
   await sample(label + '-fleet-' + seconds);
  }
  await page.locator('#native-starship [data-act=close]:visible').first().click();
  await page.locator('#native-starship').waitFor({state: 'hidden'});
  await action(page, 'menu-new').waitFor();
 };
 const repeat = async () => {
  const save = await hooks.archive('heavy');
  const resume = page.locator('.pause-actions [data-action=pause]:visible').first();
  let first: Awaited<ReturnType<typeof pausedState>> | undefined;
  for (let cycle = 1; cycle <= 3; cycle++) {
   const label = 'repeat-' + cycle;
   await hooks.load(page, save, label + '-import');
   await resume.waitFor();
   const state = await pausedState(page);
   assert.equal(state.tick, save.tick);
   assert.equal(state.stage, save.stage);
   if (!first) first = state;
   assert.deepEqual(state, first);
   await sample(label + '-paused');
   await hooks.returnToTitle(page);
   await visitFleet(label);
   await action(page, 'save-continue').click();
   await resume.waitFor();
   const resumed = await pausedState(page);
   assert.deepEqual(resumed, first);
   await hooks.record({label: label + '-resume-identity', ...resumed});
   await sample(label + '-resumed');
   if (cycle === 3) {
    await resume.click();
    await page.waitForFunction(({tick, shots}) => {
     const w = (window as any).qaWorld;
     return w.tick >= tick + 60 && w.stats.shots > shots;
    }, {tick: state.tick, shots: state.shots}, {timeout: 90000});
    await sample('repeat-live');
   }
   await hooks.returnToTitle(page);
  }
 };
 try {
  await sample('fresh-title');
  if (selection === 'residency-fleet') {
   if (!(await action(page, 'starship').count())) {
    await hooks.load(page, await hooks.archive('heavy'), 'fleet-account-restore');
    await hooks.returnToTitle(page);
   }
   await checkFleetSources(page, hooks);
   return;
  }
  if (selection === 'residency-disposal') {
   await disposalBattle(page, hooks);
   const fleetSources = process.env.SC2_V15_FLEET_SOURCE === '1';
   const fleetAudio = process.env.SC2_V15_FLEET_AUDIO === '1';
   if (fleetSources || fleetAudio) {
    await hooks.returnToTitle(page);
    if (fleetSources) await checkFleetSources(page, hooks);
    if (fleetAudio) {
     const {probeFleetAudio} = await import('./qa-v15-fleet-listeners.mts');
     const audio = await probeFleetAudio(page);
     await hooks.record({label: 'fleet-audio-source', ...audio});
     if (process.env.SC2_V15_VERIFY_FLEET_AUDIO === '1') {
      const [enabled, muted, restored] = audio.groups;
      for (const group of audio.groups) {
       assert.equal(group.afterGC.audio.cueCalls, audio.visits * 2);
       assert.equal(group.afterGC.audio.listenersAlive, 0, group.mode);
      }
      assert.equal(muted.afterGC.audio.oscillators, 0);
      if (enabled.baseline.audio.currentTimeSeconds === restored.afterGC.audio.currentTimeSeconds) {
       assert.equal(restored.afterGC.audio.oscillators, 0, 'Clicks keep allocating while the same audio clock is stalled.');
      }
     }
     if (process.env.SC2_V15_FLEET_PCM === '1') {
      const {probeFleetCuePcm} = await import('./qa-v15-fleet-listeners.mts');
      const pcm = await probeFleetCuePcm(page);
      await hooks.record({label: 'fleet-click-waveform', ...pcm});
      assert.ok(pcm.passed, 'The shipped interface click must preserve its waveform and overlap.');
     }
    }
   }
   return;
  }
  if (selection === 'residency-check') {
   const save = await hooks.archive('heavy');
   await hooks.load(page, save, 'material-check-import');
   const state = await pausedState(page);
   assert.equal(state.tick, save.tick);
   await hooks.record({label: 'material-check-identity', ...state});
   await page.waitForTimeout(5000);
   await sample('material-paused');
   await hooks.beginFrames(page);
   await hooks.frames(page, 'zerg-material-screen', 29000);
   await sample('material-combat-end');
   return;
  }
  if (selection !== 'residency-campaign') await repeat();
  // Same legal inputs as the paired baseline, extended to a fifth minute of
  // endless combat if the party survives. Preserve a real defeat at any point.
  if (selection !== 'residency-cycles') {
   await hooks.highCampaign(page, {endlessSeconds: 300, sample});
   await sample('campaign-end');
   await hooks.returnToTitle(page);
   await visitFleet('after-campaign');
   if (selection === 'residency-campaign' && process.env.SC2_V15_FLEET_STEADY === '1') {
    // Two warm visits (the first was just measured), then five visits to the
    // same fleet. Take every normal-residency sample before the diagnostic GC.
    await visitFleet('fleet-warm-2');
    for (let visit = 1; visit <= 5; visit++) await visitFleet('fleet-steady-' + visit);
   }
  }
  await sample('final-title');
  if(selection==='residency-campaign'&&process.env.SC2_V15_PROBE_RETIRED==='1')await fleetListeners(page,hooks);
  if (process.env.SC2_V15_PROBE_RETIRED === '1') await retiredMeshes(page, hooks);
 } finally {await cdp.detach();}
}
