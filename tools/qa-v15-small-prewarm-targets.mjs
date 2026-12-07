import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import path from 'node:path';

// No WebGL method, shader getter, draw call or GPU synchronization is hooked.
function installSmallTargetProbe(view, readiness) {
 const renderer = view.renderer;
 const undo = [], spans = [], groups = [], targets = [];
 const targetIds = new WeakMap(), warmRoots = new WeakMap();
 const activeSmall = new Set();
 let syncOwner, activeCommon, initialGroup;
 let sequence = 0, targetSequence = 0, hooks = 0;
 const onLoad = () => view.entryPreparation && readiness.state.kind === 'load';
 const start = (kind, group, parent) => {
  const row = {id: ++sequence, kind, group: group?.id, parent: parent?.id, from: performance.now()};
  spans.push(row);
  return row;
 };
 const end = row => { row.to = performance.now(); };
 function wrap(owner, key, handler) {
  const original = owner[key];
  if (typeof original !== 'function') throw Error('Probe hook unavailable: ' + key);
  const descriptor = Object.getOwnPropertyDescriptor(owner, key);
  Object.defineProperty(owner, key, {value: handler(original), configurable: true, writable: true});
  undo.push(() => descriptor ? Object.defineProperty(owner, key, descriptor) : delete owner[key]);
 }
 function runSync(kind, group, parent, fn) {
  const previous = syncOwner, row = start(kind, group, parent);
  syncOwner = {group, row};
  try { return fn(); }
  finally { syncOwner = previous; end(row); }
 }
 function neighboring(key, kind, filter = () => true) {
  wrap(view, key, original => function (...args) {
   if (!onLoad() || !filter(args)) return original.apply(this, args);
   const row = start(kind);
   let result;
   try { result = original.apply(this, args); }
   catch (error) { row.error = String(error); end(row); throw error; }
   if (!result || typeof result.then !== 'function') { end(row); return result; }
   return result.finally(() => end(row));
  });
 }
 neighboring('prepareSnapshotAssets', 'snapshot');
 neighboring('prepareCampaignAssets', 'campaign');
 neighboring('warmPresentationBatches', 'hdr', args => !args[1]);
 neighboring('warmLightingFrame', 'lighting');
 neighboring('finishProgramWarmup', 'program-first-use');

 wrap(view, 'warmCommonMeshes', original => async function (...args) {
  if (!onLoad()) return original.apply(this, args);
  if (activeCommon) throw Error('Concurrent common effect preparation');
  const row = activeCommon = start('common');
  try { return await original.apply(this, args); }
  finally { end(row); activeCommon = undefined; }
 });

 wrap(view, 'prewarmBatches', original => async function (meshes, includeTemplates, extraRoots) {
  if (!onLoad()) return original.apply(this, arguments);
  const initial = Boolean(includeTemplates && !view.initialAssetsLoaded);
  const phase = start(initial ? 'initial' : 'small', undefined, activeCommon);
  const group = {id: phase.id, phase: phase.kind, common: activeCommon?.id, count: meshes.length,
   extraRoots: (extraRoots ?? []).map(root => ({name: root.name, type: root.type})),
   meshes: meshes.map(mesh => ({id: mesh.id, effect: mesh.userData.visualRole === 'effect'}))};
  groups.push(group);
  if (initial) initialGroup = group;
  else activeSmall.add(group);
  try {
   const promise = runSync('prewarm-start', group, phase, () => original.apply(this, arguments));
   return await promise;
  } finally {
   if (initial) initialGroup = undefined;
   else activeSmall.delete(group);
   end(phase);
  }
 });

 wrap(view, 'compilePresentation', original => function (root, ...args) {
  if (!onLoad()) return original.call(this, root, ...args);
  const opening = syncOwner?.row.kind === 'prewarm-start' ? syncOwner.group : undefined;
  if (opening) {
   warmRoots.set(root, opening);
   const lights = root.children.filter(child => child.isLight && child.shadow);
   opening.lights = lights.map(light => ({id: light.id, castShadow: light.castShadow, auto: light.shadow.autoUpdate,
    x: light.shadow.mapSize.x, y: light.shadow.mapSize.y}));
  }
  const group = warmRoots.get(root);
  const row = start('compile-presentation', group, syncOwner?.row);
  try {
   const result = runSync('compile-submit', group, row, () => original.call(this, root, ...args));
   return result.finally(() => end(row));
  } catch (error) { end(row); throw error; }
 });
 wrap(renderer, 'compile', original => function (...args) {
  if (syncOwner?.row.kind !== 'compile-submit') return original.apply(this, args);
  return runSync('three-compile', syncOwner.group, syncOwner.row, () => original.apply(this, args));
 });
 wrap(view, 'preloadTextures', original => function (root, ...args) {
  const group = warmRoots.get(root);
  if (!onLoad() || !group) return original.call(this, root, ...args);
  const row = start('warm-textures', group);
  try { return original.call(this, root, ...args).finally(() => end(row)); }
  catch (error) { end(row); throw error; }
 });
 wrap(view.contact, 'render', original => function (root, ...args) {
  const group = warmRoots.get(root);
  if (!group || group.phase !== 'small') return original.call(this, root, ...args);
  return runSync('contact', group, undefined, () => original.call(this, root, ...args));
 });
 wrap(renderer, 'render', original => function (root, ...args) {
  const group = warmRoots.get(root);
  if (!group || group.phase !== 'small' || syncOwner?.row.kind === 'contact') return original.call(this, root, ...args);
  return runSync('color-render', group, undefined, () => original.call(this, root, ...args));
 });
 wrap(renderer.shadowMap, 'render', original => function (lights, root, ...args) {
  const group = syncOwner?.group;
  if (!group || group.phase !== 'small' || warmRoots.get(root) !== group) return original.call(this, lights, root, ...args);
  const row = start('shadow-render', group, syncOwner.row);
  const previous = syncOwner;
  syncOwner = {group, row, lights};
  try { return original.call(this, lights, root, ...args); }
  finally { syncOwner = previous; end(row); }
 });

 function localTarget(target) {
  if (syncOwner?.row.kind === 'shadow-render' &&
    syncOwner.lights.some(light => light.shadow?.map === target || light.shadow?.mapPass === target)) return 'projection';
  if (!initialGroup && activeSmall.size === 1 && !syncOwner && !target.depthBuffer &&
    target.width === 1 && target.height === 1 && target.texture.name === '' &&
    target !== view.heroComposer.readBuffer && target !== view.heroComposer.writeBuffer) return 'color';
 }
 function registeredTarget(target, role, group) {
  const previous = targetIds.get(target);
  if (previous) return previous;
  const row = {id: ++targetSequence, role, group: group.id, width: target.width, height: target.height,
   depth: target.depthBuffer, depthTexture: Boolean(target.depthTexture), binds: 0, allocations: 0, deletes: 0};
  targetIds.set(target, row);
  targets.push(row);
  const original = target.dispose, descriptor = Object.getOwnPropertyDescriptor(target, 'dispose');
  Object.defineProperty(target, 'dispose', {value: function (...args) {
   const disposedGpu = hasFramebuffer(target);
   const interval = start('dispose-' + role, group);
   interval.target = row.id;
   try { return original.apply(this, args); }
   finally {
    row.deletes += Number(disposedGpu && !hasFramebuffer(target));
    end(interval);
    if (descriptor) Object.defineProperty(target, 'dispose', descriptor);
    else delete target.dispose;
   }
  }, configurable: true, writable: true});
  return row;
 }
 const hasFramebuffer = target => renderer.properties.has(target) && renderer.properties.get(target).__webglFramebuffer !== undefined;
 wrap(renderer, 'setRenderTarget', original => function (target, ...args) {
  if (!target) return original.call(this, target, ...args);
  const known = targetIds.get(target);
  const role = known?.role ?? localTarget(target);
  const group = syncOwner?.group ?? (activeSmall.size === 1 ? activeSmall.values().next().value : undefined);
  if (!role || !group || group.phase !== 'small' || known && known.group !== group.id) return original.call(this, target, ...args);
  const row = known ?? registeredTarget(target, role, group);
  const prior = hasFramebuffer(target);
  const op = start('bind-' + role, group, syncOwner?.row);
  op.target = row.id;
  op.first = row.binds++ === 0;
  try { return original.call(this, target, ...args); }
  finally {
   const allocated = !prior && hasFramebuffer(target);
   op.allocation = allocated;
   row.allocations += Number(allocated);
   end(op);
  }
 });

 return () => {
  for (const revert of undo.reverse()) { revert(); hooks++; }
  return {spans, groups, targets, hooks, active: [...activeSmall].map(group => group.id),
   unfinished: spans.filter(row => row.to === undefined).map(row => row.id)};
 };
}

function coverage(rows) {
 const ordered = rows.filter(row => Number.isFinite(row.to)).map(({from, to}) => [from, to])
  .sort((a, b) => a[0] - b[0]);
 let total = 0, end = -Infinity;
 for (const [from, to] of ordered) {
  total += Math.max(0, to - Math.max(from, end));
  end = Math.max(end, to);
 }
 return total;
}

function overlap(a, b) {
 const intersections = [];
 for (const row of a) for (const other of b) {
  const from = Math.max(row.from, other.from), to = Math.min(row.to, other.to);
  if (to > from) intersections.push({from, to});
 }
 return coverage(intersections);
}

function summarize(probe) {
 const {spans, groups, targets, active, unfinished} = probe;
 const filter = kind => spans.filter(row => row.kind === kind);
 const ids = new Set(groups.filter(group => group.phase === 'small').map(group => group.id));
 const smallSpans = spans.filter(row => ids.has(row.group));
 const inside = kind => smallSpans.filter(row => row.kind === kind);
 const wall = filter('small');
 const color = inside('color-render'), shadow = inside('shadow-render');
 const compile = inside('compile-presentation'), compileSubmit = inside('compile-submit'), threeCompile = inside('three-compile');
 const contact = inside('contact'), texture = inside('warm-textures'), prewarmStart = inside('prewarm-start');
 const allocation = smallSpans.filter(row => row.kind.startsWith('bind-') && row.allocation);
 const dispose = smallSpans.filter(row => row.kind.startsWith('dispose-'));
 const otherBinds = smallSpans.filter(row => row.kind.startsWith('bind-') && !row.allocation);
 const anyTargetOps = [...allocation, ...dispose, ...otherBinds];
 const count = (role, field) => targets.filter(target => target.role === role).reduce((sum, target) => sum + target[field], 0);
 const children = [...compile, ...texture, ...contact, ...color, ...anyTargetOps, ...prewarmStart];
 const ms = xs => Math.round(xs * 1000) / 1000;
 const totals = rows => ({count: rows.length, unionMs: ms(coverage(rows)),
  sumMs: ms(rows.reduce((n, r) => Number.isFinite(r.to) ? n + (r.to - r.from) : n, 0))});
 const allocated = role => totals(allocation.filter(span => span.kind === 'bind-' + role));
 const disposed = role => totals(dispose.filter(span => span.kind === 'dispose-' + role));
 const common = filter('common');
 return {
  small: totals(wall), fromCommon: groups.filter(group => group.phase === 'small' && group.common !== undefined).length,
  smallUnclassifiedMs: ms(coverage(wall) - overlap(wall, children)), active, unfinished,
  targetOperations: {
   color: {targets: targets.filter(row => row.role === 'color').length, allocations: count('color', 'allocations'),
    deletions: count('color', 'deletes'), allocationBind: allocated('color'), dispose: disposed('color')},
   projection: {targets: targets.filter(row => row.role === 'projection').length, allocations: count('projection', 'allocations'),
    deletions: count('projection', 'deletes'), allocationBind: allocated('projection'), dispose: disposed('projection')},
   distinctOperations: totals(anyTargetOps), allocationAndDispose: totals([...allocation, ...dispose]),
   allocationAndDisposeInsideShadowRenderMs: ms(overlap([...allocation, ...dispose], shadow)),
  },
  exclusiveWithinSmallMs: {
   setupBeforeFirstAwaitOutsideCompile: ms(coverage(prewarmStart) - overlap(prewarmStart, compile)),
   threeCompile: ms(coverage(threeCompile)),
   compileSubmitOther: ms(coverage(compileSubmit) - overlap(compileSubmit, threeCompile)),
   compileAfterSynchronousReturn: ms(coverage(compile) - overlap(compile, compileSubmit)),
   textures: ms(coverage(texture)), contact: ms(coverage(contact)),
   projectedRenderOutsideTargetOps: ms(coverage(shadow) - overlap(shadow, anyTargetOps)),
   colorOutsideProjectionOrTargetOps: ms(coverage(color) - overlap(color, [...shadow, ...anyTargetOps])),
   colorAndProjectionAllocationAndDispose: ms(coverage([...allocation, ...dispose])),
   subsequentBinds: ms(coverage(otherBinds)),
  },
  neighbors: Object.fromEntries(['initial', 'snapshot', 'common', 'campaign', 'hdr', 'lighting', 'program-first-use']
   .map(kind => [kind, totals(filter(kind))])),
  commonBetweenBatchesAndSetupMs: ms(coverage(common) - overlap(common, wall)),
  overlapMs: {threeCompileInsideSmallSetup: ms(overlap(threeCompile, prewarmStart)),
   snapshotAndSmall: ms(overlap(filter('snapshot'), wall)), hdrAndLighting: ms(overlap(filter('hdr'), filter('lighting')))},
  groups: groups.filter(group => group.phase === 'small').map(group => {
   const owned = smallSpans.filter(span => span.group === group.id);
   const time = kind => ms(coverage(owned.filter(span => span.kind === kind)));
   return {id: group.id, common: group.common ?? null, objects: group.count, effects: group.meshes.filter(mesh => mesh.effect).length,
    extras: group.extraRoots, wallMs: ms(coverage(wall.filter(row => row.id === group.id))),
    compileMs: time('compile-presentation'), colorMs: time('color-render'), shadowMs: time('shadow-render'),
    firstColorBindMs: ms(coverage(owned.filter(row => row.kind === 'bind-color' && row.first))),
    firstShadowBindMs: ms(coverage(owned.filter(row => row.kind === 'bind-projection' && row.first))),
    disposeMs: ms(coverage(owned.filter(row => row.kind.startsWith('dispose-'))))};
  }),
  targetsByShape: Object.fromEntries([...new Set(targets.map(targetShape))].map(key => {
   const rows = targets.filter(target => targetShape(target) === key);
   return [key, {ids: rows.map(row => row.id), allocations: rows.reduce((n, r) => n + r.allocations, 0),
    deletions: rows.reduce((n, r) => n + r.deletes, 0)}];
  })),
 };
}

function targetShape(target) {
 return [target.role, target.width + 'x' + target.height, target.depthTexture ? 'depth-texture' : target.depth ? 'depth' : 'no-depth'].join('/');
}

async function checkProbe() {
 const properties = new Map();
 const renderer = {
  properties,
  setRenderTarget(target) { if (target) properties.set(target, {__webglFramebuffer: true}); },
  compile() {},
  render(root) { this.shadowMap.render(root.children, root); },
  shadowMap: {
   render(lights) {
    for (const light of lights) {
     light.shadow.map = target(1024, true);
     renderer.setRenderTarget(light.shadow.map);
    }
   },
  },
 };
 function target(size, depth) {
  return {width: size, height: size, depthBuffer: depth, depthTexture: depth ? {} : null, texture: {name: ''},
   dispose() { properties.delete(this); }};
 }
 const view = {
  renderer, entryPreparation: true, initialAssetsLoaded: false,
  heroComposer: {readBuffer: target(2, true), writeBuffer: target(2, true)},
  contact: {render() {}},
  async compilePresentation(root) { renderer.compile(root); },
  async preloadTextures() {},
  async prepareSnapshotAssets() { await this.warmCommonMeshes(); },
  async prepareCampaignAssets() {},
  async warmPresentationBatches() { this.warmLightingFrame(); },
  warmLightingFrame() {},
  async finishProgramWarmup() {},
  async warmCommonMeshes() {
   for (const id of [1, 2]) await this.prewarmBatches([{id, userData: {visualRole: 'effect'}}]);
  },
  async prewarmBatches() {
   const light = {isLight: true, castShadow: true, shadow: {mapSize: {x: 1024, y: 1024}, autoUpdate: true}};
   const root = {children: [light]};
   await this.compilePresentation(root);
   await this.preloadTextures(root);
   const color = target(1, false);
   renderer.setRenderTarget(color);
   this.contact.render(root);
   renderer.render(root);
   light.shadow.map.dispose();
   renderer.setRenderTarget(null);
   color.dispose();
  },
 };
 const render = renderer.render;
 const finish = installSmallTargetProbe(view, {state: {kind: 'load'}});
 await view.prewarmBatches([], true);
 view.initialAssetsLoaded = true;
 await view.prepareSnapshotAssets();
 await view.prewarmBatches([], false, [{name: 'mission', type: 'Group'}]);
 await view.warmPresentationBatches();
 const summary = summarize(finish());
 assert.equal(renderer.render, render);
 assert.equal(properties.size, 0);
 assert.deepEqual(summary.active, []);
 assert.deepEqual(summary.unfinished, []);
 assert.equal(summary.neighbors.initial.count, 1);
 assert.equal(summary.neighbors.hdr.count, 1);
 assert.equal(summary.small.count, 3);
 assert.equal(summary.fromCommon, 2);
 for (const role of ['color', 'projection']) {
  const observed = summary.targetOperations[role];
  assert.deepEqual([observed.targets, observed.allocations, observed.deletions], [3, 3, 3]);
 }
 assert.ok(summary.exclusiveWithinSmallMs.colorAndProjectionAllocationAndDispose >= summary.targetOperations.allocationAndDisposeInsideShadowRenderMs);
}

const [arg, ...rest] = process.argv.slice(2);
assert.ok(arg && !rest.length, 'Usage: node --import tsx tools/qa-v15-small-prewarm-targets.mjs --check|<formal original root>');
const driver = new URL('./qa-v15-formal-baseline.mts?small-target-probe', import.meta.url);
const source = await fs.readFile(driver, 'utf8');
const marker = " if (selection === 'load-detail') {";
assert.equal(source.split(marker).length, 2, 'Formal route anchor changed');
const fixture = 'e68d2a448a06dc289674b0980c06f4f2a5740bfb25e6b0405698c00e1abe3be2';
assert.ok(source.includes(fixture), 'Formal Protoss archive changed');
const childrenPids = new Set();
globalThis.qaSmallTargetPids = pids => pids.forEach(pid => childrenPids.add(pid));
const patched = stripTypeScriptTypes(source.replace(marker, ` if (selection === 'small-target-probe') {
  const saved = await archive('protoss'), page = await open('small-target-probe');
  assert.equal(saved.sha256, ${JSON.stringify(fixture)});
  const collectPids = async () => {
   const browser = await context!.browser()!.newBrowserCDPSession();
   try {
    const pids = (await browser.send('SystemInfo.getProcessInfo')).processInfo.map(row => row.id);
    (globalThis as any).qaSmallTargetPids(pids);
    return pids;
   } finally { await browser.detach(); }
  };
  const before = await collectPids();
  await page.evaluate(source => {
   const g = window as any;
   g.qaSmallTargetFinish = new Function('return (' + source + ')')()(g.qaView, g.qaReady);
  }, ${JSON.stringify(installSmallTargetProbe.toString())});
  let failure: unknown;
  try { await load(page, saved, 'small-target-shop'); }
  catch (error) { failure = error; }
  const summary = await page.evaluate(() => {
   const g = window as any;
   return {probe: g.qaSmallTargetFinish(), phase: g.qaWorld.phase, readiness: g.qaReady.state, modelErrors: g.qaView.modelErrors};
  });
  const after = await collectPids();
  await record({label: 'small-target-probe', fixture: saved.sha256, before, after, origin: server!.url, ...summary},
   {label: 'small-target-probe', fixture: saved.sha256, groups: summary.probe.groups.length, phase: summary.phase});
  if (failure) throw failure;
  assert.deepEqual(summary.probe.unfinished, []);
  assert.deepEqual(summary.probe.active, []);
  assert.equal(summary.phase, 'reward');
  await context!.close(); context = undefined;
  }
${marker}`));

if (arg === '--check') {
 assert.equal(coverage([{from: 1, to: 5}, {from: 2, to: 3}, {from: 4, to: 8}, {from: 10, to: 14}]), 11);
 assert.equal(overlap([{from: 1, to: 10}], [{from: 2, to: 5}, {from: 3, to: 7}]), 5);
 await checkProbe();
 console.log(JSON.stringify({fixture, driver: createHash('sha256').update(source).digest('hex'), driverAnchorCount: 1, simulatedBatches: 3}));
} else {
 const {waitForExit} = await import('./qa-v15-residency-final.mts');
 const root = await fs.realpath(arg);
 const release = JSON.parse(await fs.readFile(path.join(root, 'web-release.json'), 'utf8'));
 assert.deepEqual([release.appBuildId.slice(0, 12), release.release.slice(0, 12), release.runSchema, Boolean(release.packedWorker)],
  ['3dc90c9100d6', '2871f98cf1dd', 32, false]);
 const local = await fs.realpath('reports/local');
 const out = path.join(local, 'v15-small-prewarm-targets-' + randomUUID());
 for (const key of Object.keys(process.env)) if (key.startsWith('SC2_V15_')) delete process.env[key];
 process.env.SC2_V15_QA_OUTPUT = out;
 process.argv = [...process.argv.slice(0, 2), root, 'main', 'small-target-probe'];
 const hooks = registerHooks({load(url, context, nextLoad) {
  return url === driver.href ? {format: 'module', shortCircuit: true, source: patched} : nextLoad(url, context);
 }});
 let failure, closed = false;
 try { await import(driver.href); }
 catch (error) { failure = error; }
 finally {
  hooks.deregister();
  if (childrenPids.size) await waitForExit([...childrenPids]);
  closed = true;
  const report = path.join(out, 'main-small-target-probe.json');
  try {
   const record = JSON.parse(await fs.readFile(report, 'utf8'));
   const result = record.summaries.find(row => row.label === 'small-target-probe');
   if (result) {
    const shop = record.summaries.find(row => row.label === 'small-target-shop');
    console.log(JSON.stringify({label: 'small-prewarm-measurement', release: record.release.appBuildId,
     fixture: result.fixture, shopMs: shop?.loadMs, phase: result.phase, readiness: result.readiness, modelErrors: result.modelErrors,
     origin: result.origin, pidsExited: [...childrenPids], summary: summarize(result.probe)}));
   }
  } finally {
   if (closed && await fs.stat(out).then(() => true, () => false)) {
    const resolved = await fs.realpath(out);
    assert.equal(path.dirname(resolved), local);
    assert.match(path.basename(resolved), /^v15-small-prewarm-targets-[0-9a-f-]+$/);
    await fs.rm(resolved, {recursive: true, force: true, maxRetries: 3, retryDelay: 300});
   }
  }
 }
 if (failure) throw failure;
}
