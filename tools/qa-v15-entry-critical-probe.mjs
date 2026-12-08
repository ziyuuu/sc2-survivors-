// Browser-side observer for a bound published page. Captures existing calls only.
export function installEntryCriticalProbe(view, readiness, world, store, {heavy = [], census, watchAssets = []} = {}) {
 const renderer = view.renderer, gl = renderer.getContext();
 const undos = [], spans = [], active = new Set(), receipts = [], files = new Map();
 const frames = [], pendingEffects = new Set(heavy);
 const wantedAssets = new Set(watchAssets);
 const unsupported = [], gates = [], marks = {}, coverageCensus = [], measuredCensuses = new Set();
 let running = true, current, lastRaf = 0, gateKey = '', signalFrame = 0, sampledSource = false;
 let serial = world.visualEvents.at(-1)?.serial ?? 0, baselineTick = world.tick;
 let firstActors = new Set(), oldShots = 0, linkAttempts = {};
 const phase = () => readiness.state.kind || (world.phase === 'battle' ? 'battle' : world.phase);
 const now = () => performance.now();
 const mark = (name, data = {}, at = now()) => marks[name] ??= {at, tick: world.tick, ...data};
 const interesting = () => Boolean(readiness.state.kind) || (world.phase === 'battle' && !marks.tenSeconds);
 const observe = (owner, name, label, classify) => {
  const original = owner?.[name];
  if (typeof original !== 'function') { unsupported.push(label); return; }
  const old = Object.getOwnPropertyDescriptor(owner, name);
  Object.defineProperty(owner, name, {configurable: true, writable: true, value: function (...args) {
   if (!interesting()) return original.apply(this, args);
   const details = classify?.(args);
   if (details === false) return original.apply(this, args);
   const parent = current;
   const row = {id: spans.length, parent: parent?.id, label, phase: phase(), start: now(), ...details};
   spans.push(row); active.add(row); current = row;
   const finish = () => { row.end = now(); active.delete(row); };
   try {
    const result = original.apply(this, args);
    row.syncEnd = now();
    if (result && typeof result.then === 'function') result.then(finish, finish);
    else finish();
    return result;
   } catch (error) {row.syncEnd = now(); finish(); throw error;}
   finally {current = parent;}
  }});
  undos.push(() => { if (old) Object.defineProperty(owner, name, old); else delete owner[name]; });
 };
 for (const [name, label] of [
  ['load', 'initial-load'], ['prepareSnapshotAssets', 'snapshot'], ['prepareMissionAssets', 'mission'],
  ['prepareRescueAssets', 'rescue'], ['prepareArmedFortAssets', 'forts'], ['prepareEndlessAssets', 'endless-map'],
  ['prepareCommonAssets', 'common'], ['warmCommonMeshes', 'common-meshes'], ['waitForPendingAssets', 'pending-models'],
  ['prepareCampaignAssets', 'campaign-map'], ['prepareCurrentAssets', 'current-stage'],
  ['compilePresentation', 'compile'], ['compileDetached', 'detached-compile'], ['preloadTextures', 'textures'],
  ['finishProgramWarmup', 'first-uniforms'], ['warmLightingFrame', 'lighting'], ['warmNuclearPasses', 'heavy-passes'],
  ['waitForGpu', 'gpu-fence'], ['streamEndlessTemplate', 'endless-template'], ['warmDetachedBatches', 'detached-draw'],
 ]) observe(view, name, label);
 observe(view, 'ensureUnitVariant', 'unit-model', args => ({unit: String(args[0])}));
 observe(view, 'prewarmBatches', 'prewarm', args => ({meshes: args[0].length, templates: Boolean(args[1])}));
 const collectCensus = kind => {
  const key = [phase(), readiness.state.phase, kind].join('/');
  if (census && !measuredCensuses.has(key)) {
   measuredCensuses.add(key);
   const started = now();
   coverageCensus.push({key, ...census(view, world, readiness, kind), observeMs: now() - started});
  }
 };
 observe(view, 'warmPresentationBatches', 'hdr', args => {
  if (!args[1]) collectCensus('hdr-pending');
  return {background: Boolean(args[1])};
 });
 observe(renderer, 'compile', 'three-compile', args => {
  if (args[0] === view.scene) collectCensus('scene-compile');
 });
 observe(renderer, 'render', 'three-render', args => {
  if (!readiness.state.kind) return false;
  const target = renderer.getRenderTarget();
  return {target: target === view.heroComposer.readBuffer || target === view.heroComposer.writeBuffer ? 'hdr'
   : target?.texture.name || (target ? target.width + 'x' + target.height : 'canvas')};
 });
 observe(gl, 'finish', 'gl-finish');
 observe(readiness.background, 'enter', 'optional-drain');
 observe(readiness.background, 'prepareStage', 'stage-background-budget', args => ({budgetMs: args[1]}));
 const audio = readiness.audio;
 observe(audio, 'prepareBanks', 'sound-banks', args => ({combat: args[0].combat.length, dialogue: args[0].dialogue.length}));
 observe(audio, 'ensureDecoded', 'sound-decode');

 // Count existing readiness/result queries without asking the driver any additional question.
 // Only LINK_STATUS is timed; KHR polls are counted without an extra clock read per poll.
 const linkParameter = gl.getProgramParameter;
 const linkDescriptor = Object.getOwnPropertyDescriptor(gl, 'getProgramParameter');
 const completionStatus = 0x91b1;
 Object.defineProperty(gl, 'getProgramParameter', {configurable: true, writable: true, value: function (program, parameter) {
  if (!readiness.state.kind || parameter !== completionStatus && parameter !== this.LINK_STATUS) {
   return linkParameter.call(this, program, parameter);
  }
  const gate = phase();
  const bucketName = current?.label ?? ([...active].some(row => row.label === 'compile') ? 'compile-async' : 'other');
  const bucket = linkAttempts[gate + '/' + bucketName] ??= {polls: 0, complete: 0, verify: 0, failed: 0, verifyMs: 0, maxVerifyMs: 0};
  if (parameter === completionStatus) {
   const done = linkParameter.call(this, program, parameter);
   bucket.polls++; bucket.complete += Number(Boolean(done)); return done;
  }
  const at = now();
  const ok = linkParameter.call(this, program, parameter), ms = now() - at;
  bucket.verify++; bucket.failed += Number(!ok); bucket.verifyMs += ms; bucket.maxVerifyMs = Math.max(bucket.maxVerifyMs, ms);
  return ok;
 }});
 undos.push(() => { if (linkDescriptor) Object.defineProperty(gl, 'getProgramParameter', linkDescriptor); else delete gl.getProgramParameter; });

 const existingUrls = new Set(Object.keys(store?.urls ?? {}));
 const requester = id => {
  if (id.startsWith('audio.')) return 'sound-banks';
  if (current && current.label !== 'asset-prepare') return current.label;
  for (const label of ['campaign-map', 'endless-template', 'unit-model', 'forts', 'mission', 'rescue', 'common',
   'current-stage', 'snapshot', 'initial-load']) {
   if ([...active].some(row => row.label === label)) return label;
  }
  return 'gate-base';
 };
 const recordFile = (id, owner) => {
  const record = store.record(id);
  if (!record) return;
  const category = id.startsWith('audio.') ? 'audio' : id.startsWith('model.') ? 'model'
   : /^(terrain\.|map\.)/.test(id) ? 'terrain-map' : /fx|effect/.test(id) ? 'effect' : record.mime;
  const row = files.get(record.sha256) ?? {category, sample: id, bytes: record.bytes, first: phase(), owners: new Set(),
   residentBefore: existingUrls.has(id), firstReady: undefined};
  row.owners.add(phase() + '/' + owner); row.residentBefore ||= existingUrls.has(id);
  files.set(record.sha256, row);
  return row;
 };
 if (store) {
  const original = store.prepare;
  observe(store, 'prepare', 'asset-prepare');
  const observed = store.prepare;
  Object.defineProperty(store, 'prepare', {configurable: true, writable: true, value: function (ids, ...args) {
   if (!interesting()) return original.call(this, ids, ...args);
   const keys = Array.isArray(ids) ? ids : [...ids];
   for (const id of keys) recordFile(id, requester(id));
   return observed.call(this, keys, ...args);
  }});
  observe(store, 'verified', 'asset-file', ([id]) => {
   const file = recordFile(id, requester(id));
   if (file) file.firstReady ??= phase();
   return {category: file?.category, ...(wantedAssets.has(id) ? {targetAsset: id} : {})};
  });
 } else unsupported.push('asset-store');

 function battleActors() {
  firstActors = new Set(world.allies().map(unit => unit.id));
  baselineTick = world.tick; oldShots = world.stats.shots;
  serial = world.visualEvents.at(-1)?.serial ?? 0;
 }
 function clicked(event) {
  if (!event.isTrusted || !(event.target instanceof Element)) return;
  const target = event.target.closest('[data-action]')?.dataset.action;
  if (target === 'save-continue') mark('continue', {}, event.timeStamp);
  if (target === 'flow-continue' && world.phase === 'menu') mark('confirm', {}, event.timeStamp);
  if (world.phase === 'reward' && ['skip', 'armed-node', 'armed-node-later'].includes(target)) {
   marks.depart = {at: event.timeStamp, tick: world.tick, action: target};
   battleActors();
  }
 }
 document.addEventListener('click', clicked, {capture: true});
 const long = new PerformanceObserver(list => {
  for (const event of list.getEntries()) if (event.startTime >= (marks.continue?.at ?? marks.begin?.at ?? -Infinity)) {
   if (!marks.longestTask || marks.longestTask.ms < event.duration) marks.longestTask = {at: event.startTime, ms: event.duration};
  }
 });
 long.observe({type: 'longtask'});
 const targetReceipt = (event, at) => ({at, tick: Math.round(event.time * 60), source: event.hitSourceId ?? event.entityId,
  target: event.targetId ?? event.entityId, kind: event.kind, unit: event.unitType, serial: event.serial});
 function frame(at) {
  const state = readiness.state, key = state.kind + '/' + state.phase + '/' + (state.phase === 'gpu' ? state.label.split(' ')[0] : '');
  if (key !== gateKey) {gateKey = key; gates.push({at, tick: world.tick, kind: state.kind, phase: state.phase, label: state.label});}
  if (state.kind === 'load' && state.phase === 'ready') mark('loadReady', {}, at);
  if (!state.kind && world.phase === 'reward') mark('shop', {}, at);
  if (world.phase === 'battle' && !marks.tenSeconds) {
   if (!marks.depart) {marks.depart = {at, tick: world.tick, action: 'external'}; battleActors();}
   if (world.tick > baselineTick) {
    mark('firstStep', {}, at);
    if (lastRaf >= marks.depart.at) frames.push(at - lastRaf);
    if (!marks.shotCounter && world.stats.shots > oldShots) mark('shotCounter', {shots: world.stats.shots - oldShots}, at);
    for (const event of world.visualEvents) if (event.serial > serial) {
     if (!marks.firstShot && event.kind === 'attack' && firstActors.has(event.entityId)) marks.firstShot = targetReceipt(event, at);
     if (!marks.firstHit && event.kind === 'hit' && event.weaponHit && firstActors.has(event.hitSourceId)) marks.firstHit = targetReceipt(event, at);
     if (!marks.firstDeath && event.kind === 'death') marks.firstDeath = {...targetReceipt(event, at),
      team: event.sourceTeam, revealed: event.revealed, equipmentProjection: Boolean(event.equipmentProjection)};
    }
    serial = world.visualEvents.at(-1)?.serial ?? serial;
    const modelCounts = view.sourceCombatEffects.player.modelCounts;
    if (view.sourceCombatEffects.sourceScene.visible && (!sampledSource || pendingEffects.size) && modelCounts.size) {
     const models = [...modelCounts].filter(([, counters]) => counters.meshes || counters.particles || counters.ribbons || counters.projections);
     if (models.length && !sampledSource) {
      mark('firstSourceEffect', {models: models.map(([name]) => name)}, at); sampledSource = true;
     }
     for (const [name, counts] of models) if (pendingEffects.delete(name)) {
      receipts.push({at, tick: world.tick, model: name, meshes: counts.meshes, particles: counts.particles,
       ribbons: counts.ribbons, projections: counts.projections, draws: view.displayedFrame.calls});
     }
    }
    if (at - marks.firstStep.at >= 10000) mark('tenSeconds', {}, at);
   }
  }
  lastRaf = at;
  if (running) signalFrame = requestAnimationFrame(frame);
 }
 signalFrame = requestAnimationFrame(frame);
 return {
  mark,
  state: () => ({marks: {...marks}, heavy: receipts.slice(), pendingEffects: [...pendingEffects]}),
  finish() {
   running = false; cancelAnimationFrame(signalFrame); long.disconnect();
   document.removeEventListener('click', clicked, {capture: true});
   for (const undo of undos.reverse()) undo();
   const byCategory = new Map();
   for (const item of files.values()) {
    const owner = [...item.owners].sort().join(',');
    const key = [item.first, item.category, owner, item.residentBefore ? 'resident' : 'absent'].join('|');
    const row = byCategory.get(key) ?? {gate: item.first, category: item.category, requestedBy: owner,
     residentBefore: item.residentBefore, files: 0, verifiedDuringProbe: 0, bytes: 0, examples: []};
    row.files++; row.bytes += item.bytes; row.verifiedDuringProbe += Number(item.firstReady !== undefined);
    if (row.examples.length < 2) row.examples.push(item.sample);
    byCategory.set(key, row);
   }
   return {marks, frameCount: frames.length, frames, gates, heavy: receipts, pendingEffects: [...pendingEffects],
    spans, active: [...active].map(row => row.id), resourceGroups: [...byCategory.values()], linkAttempts, unsupported, coverageCensus};
  },
 };
}

// Optional synchronous census, at most once per stage and traversal kind.
// Pass by value as a function defined in the target page, not a Node closure.
export function captureEntryWarmCensus(view, world, readiness, kind) {
 const groups = new Map(), family = new Map();
 for (const [key, batch] of view.gpu) for (const mesh of batch.allMeshes) family.set(mesh, key);
 const add = (node, type, hidden = false) => {
  const key = [type, family.get(node) ?? '(scene)'].join('/');
  const observed = groups.get(key) ?? {meshes: 0, meshesHidden: 0, emptyInstances: 0, materialVisits: 0,
   hiddenMaterialVisits: 0, materials: new Set(), materialsInHiddenVisits: new Set()};
  observed.meshes++; observed.meshesHidden += Number(hidden);
  observed.emptyInstances += Number(Boolean(node.isInstancedMesh && node.count === 0));
  for (const material of Array.isArray(node.material) ? node.material : [node.material]) if (material) {
   observed.materialVisits++; observed.materials.add(material);
   if (hidden || !material.visible) {
    observed.hiddenMaterialVisits++; observed.materialsInHiddenVisits.add(material);
   }
  }
  groups.set(key, observed);
 };
 const summary = {pendingBatches: undefined};
 if (kind === 'scene-compile') {
  view.scene.traverse(node => {
   if (!node.material || !(node.isMesh || node.isLine || node.isPoints || node.isSprite)) return;
   let visible = true;
   for (let ancestor = node; ancestor && visible; ancestor = ancestor.parent) visible = ancestor.visible;
   add(node, node.name === 'equipment-apparition' ? 'apparition' : 'ordinary', !visible);
  });
 } else {
  const pending = [...family.keys()].filter(mesh => !view.screenWarmed.has(mesh));
  if (world.starship.enabled) for (const mesh of view.equipmentDrops.meshes) if (!view.screenWarmed.has(mesh)) pending.push(mesh);
  for (const mesh of pending) add(mesh, mesh.name === 'equipment-apparition' ? 'apparition' : 'ordinary');
  const batches = {apparitionOnly: 0, mixed: 0, ordinaryOnly: 0};
  for (let i = 0; i < pending.length; i += 8) {
   const batch = pending.slice(i, i + 8), apparitions = batch.filter(mesh => mesh.name === 'equipment-apparition').length;
   batches[apparitions === 0 ? 'ordinaryOnly' : apparitions === batch.length ? 'apparitionOnly' : 'mixed']++;
  }
  summary.pendingBatches = batches;
 }
 const snapshot = readiness.last?.request?.snapshot;
 const projections = snapshot?.starship?.runtime?.projections ?? world.starship.projections;
 const entities = snapshot?.state.entities ?? world.entities;
 summary.legalPresent = {projections: [...projections.keys()].map(id => entities.get(id)?.modelKey ?? entities.get(id)?.unitType ?? '(dead or absent)'),
  unityEchoes: [...entities.values()].filter(unit => unit.temporaryKind === 'unity-echo').map(unit => unit.unitType),
  spirit: (snapshot?.state.expedition ?? world.expedition).archaeology?.spirit ?? null};
 return {...summary, groups: [...groups].map(([key, row]) => ({key, ...row,
  materials: row.materials.size, materialsInHiddenVisits: row.materialsInHiddenVisits.size}))};
}

export async function bindEntryAssetStore(page) {
 const cdp = await page.context().newCDPSession(page);
 const props = objectId => cdp.send('Runtime.getProperties', {objectId, ownProperties: true});
 try {
  const name = await page.evaluate(() => window.qaReady.sampleMemory.toString().match(/([\w$]+)\(\)\?\.memoryReport\(/)?.[1]);
  if (!name) throw Error('Cannot identify the asset accessor in this build');
  const method = (await cdp.send('Runtime.evaluate', {expression: 'window.qaReady.sampleMemory', objectGroup: 'entry-asset-store'})).result.objectId;
  const scopes = (await props(method)).internalProperties?.find(row => row.name === '[[Scopes]]')?.value?.objectId;
  for (const scope of (await props(scopes)).result) {
   if (!scope.value?.objectId || scope.value.description === 'Global') continue;
   const accessor = (await props(scope.value.objectId)).result.find(row => row.name === name)?.value?.objectId;
   if (!accessor) continue;
   const bound = await cdp.send('Runtime.callFunctionOn', {objectId: accessor, returnByValue: true,
    functionDeclaration: 'function(){const store=this();if(typeof store?.verified!=="function")return false;window.qaAssetStore=store;return true;}'});
   if (bound.result.value === true) return;
  }
  throw Error('Cannot bind the published asset store');
 } finally {await cdp.send('Runtime.releaseObjectGroup', {objectGroup: 'entry-asset-store'}); await cdp.detach();}
}

export function summarizeEntryCritical(probe, {targetFamilies = []} = {}) {
 const major = ['optional-drain', 'initial-load', 'snapshot', 'current-stage', 'sound-banks', 'campaign-map', 'hdr', 'stage-background-budget'];
 const round = ms => Math.round(ms * 10) / 10;
 function union(rows, end = 'end') {
  let last = -Infinity, value = 0;
  for (const row of rows.filter(row => Number.isFinite(row[end])).slice().sort((a, b) => a.start - b.start)) {
   value += Math.max(0, row[end] - Math.max(row.start, last));
   last = Math.max(last, row[end]);
  }
  return value;
 }
 function partition(rows) {
  const edges = rows.flatMap(row => [[row.start, row.label, 1], [row.end, row.label, -1]]).sort((a, b) => a[0] - b[0]);
  const counts = new Map(), result = new Map();
  let t = edges[0]?.[0] ?? 0;
  for (const [at, label, direction] of edges) {
   if (at > t && counts.size) {
    const key = [...counts.keys()].sort().join('+');
    result.set(key, (result.get(key) ?? 0) + at - t);
   }
   const next = (counts.get(label) ?? 0) + direction;
   if (next) counts.set(label, next); else counts.delete(label);
   t = at;
  }
  return Object.fromEntries([...result].map(([key, ms]) => [key, round(ms)]));
 }
 const byGate = {};
 const targetSet = new Set(targetFamilies);
 for (const gate of ['load', 'reinforcement', 'battle']) {
  const rows = probe.spans.filter(row => row.phase === gate && Number.isFinite(row.end));
  const byMethod = {};
  for (const label of new Set(rows.map(row => row.label))) {
   const matching = rows.filter(row => row.label === label);
   const covered = union(matching), syncCovered = union(matching, 'syncEnd');
   byMethod[label] = {count: matching.length, wallMs: round(covered), syncMs: round(syncCovered)};
   if (label === 'compile') byMethod[label].postReturnUpperMs = round(covered - syncCovered);
  }
  const buckets = partition(rows.filter(row => major.includes(row.label)));
  byGate[gate] = {byMethod, majorExclusiveAndOverlappingMs: buckets};
  if (targetSet.size) {
   const familyRows = rows.filter(row => row.label === 'unit-model' && targetSet.has(row.unit));
   const assets = rows.filter(row => row.label === 'asset-file' && row.targetAsset);
   const observed = [...familyRows, ...assets];
   const selected = partition(rows.flatMap(row => {
    if (row.label === 'unit-model') return [{...row, label: targetSet.has(row.unit) ? 'selected-model' : 'other-model'}];
    if (row.label === 'asset-file') return [{...row, label: row.targetAsset ? 'selected-asset' : 'other-asset'}];
    if (row.label === 'sound-banks') return [row];
    return [];
   }));
   byGate[gate].targetedModels = {
    coveredMs: round(union(observed)), families: Object.fromEntries(targetFamilies.map(family => [
     family, round(union(familyRows.filter(row => row.unit === family))),
    ])), distinctWatchedAssetIds: new Set(assets.map(row => row.targetAsset)).size,
    exclusiveAndOverlappingMs: Object.fromEntries(Object.entries(selected).filter(([key]) =>
     key.includes('selected-model') || key.includes('selected-asset'))),
   };
  }
 }
 const sorted = [...probe.frames].sort((a, b) => a - b);
 const percentile = p => round(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)] ?? 0);
 return {byGate, gateTimeline: probe.gates, marks: probe.marks, heavy: probe.heavy, pendingEffects: probe.pendingEffects,
  frames: {n: sorted.length, p95: percentile(.95), p99: percentile(.99), max: percentile(1)},
  linkAttempts: probe.linkAttempts, resourceGroups: probe.resourceGroups, unfinished: probe.active.length, unsupported: probe.unsupported,
  coverageCensus: probe.coverageCensus};
}
