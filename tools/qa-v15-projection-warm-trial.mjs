// A narrow experiment for the known Terran Endless reward checkpoint.
// The same receipts are taken in both arms. The experiment owns no World state.
export function projectionTrialBlockers(state, runtime) {
 const blocked = [];
 if (state?.phase !== 'reward' || state?.battlefield?.mode !== 'endless' || state?.endless?.round !== 4 ||
   state?.expedition?.race !== 'terran') blocked.push('outside-the-proved-checkpoint');
 if (!runtime?.enabled || !runtime.account?.run || runtime.account.run.ended ||
   runtime.account.run.race !== 'terran' || Object.keys(runtime.account.equipped.terran).length !== 0) blocked.push('active-equipment');
 if (runtime?.effects?.length || runtime?.active || runtime?.pendingMembers?.length ||
   runtime?.supportSequences?.length || runtime?.strikes?.length || runtime?.numbers?.size ||
   runtime?.cycles?.size) blocked.push('queued-equipment-or-effect');
 if (runtime?.projections?.size !== 0 || runtime?.life?.pending?.size !== 0 ||
   runtime?.captured?.size !== 0 || runtime?.combatSources?.size !== 0) blocked.push('projection-recovery-or-saved-source');
 if (state?.expedition?.psionic || state?.expedition?.unity || state?.expedition?.archaeology) blocked.push('psionic-or-ancient-route');
 const bodies = state?.entities ? [...state.entities.values()] : [];
 if (bodies.some(unit => unit.hp <= 0 || unit.deadAt != null || unit.psi?.spirit ||
   unit.temporaryKind === 'unity-echo')) blocked.push('corpse-or-saved-spirit');
 if (state?.heroCasts?.length || state?.weaponFlights?.length || state?.expedition?.weaponAreas?.length) {
  blocked.push('in-flight-combat');
 }
 return blocked;
}

export function installProjectionWarmTrial(view, readiness, world, arm, blockers, modify = true, observeLowDanger = false) {
 if (!['A', 'B'].includes(arm)) throw Error('Unknown projection experiment arm');
 const sample = [...view.gpu.values()].find(batch => Array.isArray(batch.apparitionMeshes));
 if (!sample) throw Error('No AnimatedBatch was available in the formal title');
 const batchPrototype = Object.getPrototypeOf(sample);
 const removed = new Map(), postponed = new Map(), undo = [];
 const renderer = view.renderer;
 const rosterSample = ['banshee', 'battlecruiser', 'cyclone', 'ghost', 'liberator', 'raven', 'reaper',
  'science_vessel', 'thor', 'viking', 'widow_mine'];
 const isRosterSample = key => rosterSample.some(family => key === family || key.startsWith(family + '.'));
 const summary = {arm, activated: false, originalBatches: 0, suppressedMeshes: 0, pendingBatches: 0,
  ineligible: [], liveTransparent: 0, liveTintOnly: 0, groups: []};
 let enabled = false, hdr;
 function wrap(target, key, replace) {
  const original = target[key], descriptor = Object.getOwnPropertyDescriptor(target, key);
  if (typeof original !== 'function') throw Error('Apparition QA hook unavailable: ' + key);
  Object.defineProperty(target, key, {value: replace(original), configurable: true, writable: true});
  undo.push(() => {
   if (descriptor) Object.defineProperty(target, key, descriptor);
   else delete target[key];
  });
  return original;
 }
 const restoreMeshes = batch => {
  const entries = removed.get(batch);
  if (!entries) return;
  batch.apparitionMeshes.push(...entries.map(entry => entry.mesh));
  removed.delete(batch);
 };
 const originalEnable = wrap(batchPrototype, 'enableApparitions', original => function (scene) {
  if (!enabled) return original.call(this, scene);
  if (!removed.has(this)) postponed.set(this, scene);
 });
 wrap(batchPrototype, 'dispose', original => function (...args) {
  restoreMeshes(this);
  postponed.delete(this);
  return original.apply(this, args);
 });
 function restoreAll() {
  enabled = false;
  const entries = [...removed.values()].flat().sort((a, b) => a.index - b.index);
  for (const {mesh, parent, index, warmEpoch} of entries) {
   if (parent) {
    parent.add(mesh);
    const last = parent.children.pop();
    parent.children.splice(Math.min(index, parent.children.length), 0, last);
   }
   if (warmEpoch === view.contextEpoch) view.screenWarmed.add(mesh);
  }
  for (const batch of removed.keys()) restoreMeshes(batch);
  for (const [batch, scene] of postponed) originalEnable.call(batch, scene);
  postponed.clear();
 }
 const liveCheck = () => {
  const reasons = blockers(world, world.starship);
  if (view.corpses.size) reasons.push('renderer-corpses');
  return reasons;
 };
 const disableIfUnexpected = (at, reasons) => {
  if (!reasons.length) return;
  summary.ineligible.push({at, reasons, phase: world.phase, tick: world.tick});
  if (enabled) restoreAll();
 };
 wrap(readiness.background, 'enter', original => function (...args) {
  const gate = readiness.state.kind;
  return original.apply(this, args).then(release => {
   if (gate === 'load' && !summary.activated && !summary.ineligible.length) {
    const snapshot = readiness.last?.request?.snapshot;
    const reasons = blockers(snapshot?.state, snapshot?.starship?.runtime);
    if (view.corpses.size) reasons.push('renderer-corpses');
    if (Object.keys(world.starship.account.equipped.terran).length) reasons.push('admitted-title-loadout');
    disableIfUnexpected('load-gate', reasons);
    if (modify && !reasons.length && arm === 'B') {
     enabled = summary.activated = true;
     const positions = new Map(), lists = new Map();
     for (const batch of view.gpu.values()) for (const mesh of batch.apparitionMeshes) {
      const parent = mesh.parent;
      if (parent && !lists.has(parent)) lists.set(parent, new Map(parent.children.map((child, index) => [child, index])));
      positions.set(mesh, {mesh, parent, index: lists.get(parent)?.get(mesh) ?? -1,
       warmEpoch: view.screenWarmed.delete(mesh) ? view.contextEpoch : undefined});
     }
     for (const batch of view.gpu.values()) if (batch.apparitionMeshes.length) {
      const entries = batch.apparitionMeshes.splice(0).map(mesh => positions.get(mesh));
      for (const {mesh} of entries) mesh.removeFromParent();
      removed.set(batch, entries);
      summary.suppressedMeshes += entries.length;
     }
     summary.originalBatches = removed.size;
    }
   } else if (gate === 'reinforcement' && world.phase === 'reward') {
    disableIfUnexpected('departure-gate', liveCheck());
   }
   return release;
  });
 });
 wrap(batchPrototype, 'add', original => function (...args) {
  const opacity = args[15]?.apparition?.opacity;
  if (world.phase === 'battle' && opacity !== undefined) {
   if (opacity < 1) {
    summary.liveTransparent++;
    if (enabled) disableIfUnexpected('actual-transparent-submit', [String(args[15]?.entityId)]);
   } else summary.liveTintOnly++;
  }
  return original.apply(this, args);
 });
 wrap(view, 'warmPresentationBatches', original => function (...args) {
  if (args[1] || readiness.state.kind !== 'load') return original.apply(this, args);
  const keys = new Map();
  for (const [family, batch] of view.gpu) for (const mesh of batch.allMeshes) if (!view.screenWarmed.has(mesh)) {
   keys.set(mesh, {family, transparent: mesh.name === 'equipment-apparition'});
  }
  if (world.starship.enabled) for (const mesh of view.equipmentDrops.meshes) if (!view.screenWarmed.has(mesh)) {
   keys.set(mesh, {family: 'equipment-drop', transparent: false});
  }
  const pass = hdr = {keys, draw: null, initial: summary.groups.length};
  return original.apply(this, args).finally(() => {
   if (hdr === pass) hdr = undefined;
   pass.keys.clear();
  });
 });
 wrap(renderer, 'render', original => function (scene, ...args) {
  const pass = hdr;
  if (!pass || pass.draw || scene !== view.scene || renderer.getRenderTarget() !== view.heroComposer.readBuffer ||
   summary.groups.length - pass.initial >= Math.ceil(pass.keys.size / 8)) return original.call(this, scene, ...args);
  const row = {ordinary: 0, transparent: 0, ordinaryMeshes: new Set(), transparentMeshes: new Set(), materials: new Set(), families: new Set()};
  pass.draw = row;
  const began = performance.now();
  try { return original.call(this, scene, ...args); }
  finally {
   const ms = performance.now() - began;
   pass.draw = null;
   summary.groups.push({...row, ms, ordinaryMeshes: row.ordinaryMeshes.size, transparentMeshes: row.transparentMeshes.size,
    materials: row.materials.size, families: [...row.families]});
  }
 });
 let firstLowDangerDraw=null;
 wrap(renderer, 'renderBufferDirect', original => function (camera, scene, geometry, material, object, group) {
  const row = hdr?.draw, key = row && hdr.keys.get(object);
  if (scene === view.scene && key && object.count > 0 && object.visible && material.visible) {
   row[key.transparent ? 'transparent' : 'ordinary']++;
   row[key.transparent ? 'transparentMeshes' : 'ordinaryMeshes'].add(object);
   row.materials.add(material);
   row.families.add(key.family);
  }
  if (observeLowDanger && !firstLowDangerDraw && scene===view.scene && !readiness.state.kind && world.phase==='battle' &&
   object.parent===view.lowDanger.root && object.visible && material.visible && object.name.startsWith('native-danger:')) {
   firstLowDangerDraw={at:performance.now(),tick:world.tick,key:object.name};
  }
  return original.call(this, camera, scene, geometry, material, object, group);
 });
 return {
  census() {
   const renderables = new Map(), sceneMaterials = new Set();
   for (const [family, batch] of view.gpu) {
    const rows = modify ? batch.apparitionMeshes : batch.allMeshes.filter(mesh => mesh.name === 'equipment-apparition');
    if (rows.length) renderables.set(family, rows.length);
    for (const mesh of rows) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) sceneMaterials.add(material);
   }
   return {familyCount: renderables.size, meshes: [...renderables.values()].reduce((n, count) => n + count, 0),
    materials: sceneMaterials.size, byFamily: Object.fromEntries(renderables)};
  },
  report() {
   const bucket = [{type: 'pure-observed', n: 0, ms: 0}, {type: 'mixed', n: 0, ms: 0}, {type: 'no-observed-family', n: 0, ms: 0}];
   const seen = new Set();
   for (const row of summary.groups) {
    const matching = row.families.filter(isRosterSample);
    for (const key of matching) seen.add(key);
    const item = bucket[!matching.length ? 2 : matching.length === row.families.length ? 0 : 1];
    item.n++;
    item.ms += row.ms;
   }
   return {...summary, firstLowDangerDraw, pendingBatches: postponed.size, watchedRoster: {familiesObserved: [...seen].sort(), batches: bucket}};
  },
  restore() {
   restoreAll();
   for (const revert of undo.reverse()) revert();
  },
 };
}
