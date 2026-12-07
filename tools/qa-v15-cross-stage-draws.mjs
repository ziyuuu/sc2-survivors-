// Inspect actual draws from the compiled renderer. The QA driver is patched in
// memory so the shared route and both formal entries stay intact.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import path from 'node:path';

function installDrawProbe(view, world, readiness) {
  const renderer = view.renderer;
  const gl = renderer.getContext();
  const undo = [], phases = [], scopes = [];
  const draws = new Map(), targets = new Map();
  let scope = null, call = null, firstBattleSeen = false;

  function wrap(owner, key, bind) {
    const original = owner[key];
    if (typeof original !== 'function') throw Error('Unavailable draw hook: ' + key);
    const descriptor = Object.getOwnPropertyDescriptor(owner, key);
    Object.defineProperty(owner, key, {value: bind(original), configurable: true, writable: true});
    undo.push(() => descriptor ? Object.defineProperty(owner, key, descriptor) : delete owner[key]);
  }
  const gate = () => readiness.state.kind || 'outside';
  function enter(label) {
    const previous = scope;
    scope = label;
    const row = {label, at: performance.now(), drawCalls: 0, directMs: 0, logs: 0, logMs: 0};
    scopes.push(row);
    return [previous, row];
  }
  function leave([previous, row]) {
    row.ms = performance.now() - row.at;
    scope = previous;
  }
  function trackAsync(key, labelFor) {
    wrap(view, key, original => async function (...args) {
      const label = labelFor(args);
      if (!label) return original.apply(this, args);
      const state = enter(label);
      phases.push(state);
      try { return await original.apply(this, args); }
      finally { phases.pop(); leave(state); }
    });
  }
  trackAsync('prewarmBatches', args => !view.entryPreparation ? null :
    args[1] && !view.initialAssetsLoaded ? gate() + '/initial' : gate() + '/small');
  trackAsync('warmPresentationBatches', args => view.entryPreparation && !args[1] ? gate() + '/HDR' : null);
  trackAsync('finishProgramWarmup', () => view.entryPreparation ? gate() + '/verify' : null);
  for (const key of ['warmLightingFrame', 'render']) {
    wrap(view, key, original => function (...args) {
      const previous = scope;
      const firstBattle = key === 'render' && !firstBattleSeen && world.phase === 'battle' && !view.entryPreparation &&
        !world.paused && world.tick > 0;
      const label = key === 'warmLightingFrame' && view.entryPreparation ? gate() + '/lighting' :
        firstBattle ? 'battle/first' : null;
      if (firstBattle) firstBattleSeen = true;
      const state = label ? enter(label) : null;
      if (state) phases.push(state);
      if (key === 'render' && !firstBattle) scope = null;
      try { return original.apply(this, args); }
      finally {
        if (state) { phases.pop(); leave(state); }
        scope = previous;
      }
    });
  }
  function pass(scene, target) {
    const name = target?.texture.name;
    if (name === 'posed-contact-depth-colour-unused') return 'contact-depth';
    if (name === 'ambient-contact-and-depth') return 'contact-composite';
    if (scene === null) return 'projected-shadow';
    if (!target) return 'canvas';
    if (target.width === 1 && target.height === 1 && !target.depthBuffer) return 'offscreen-color';
    if (target === view.heroComposer.readBuffer || target === view.heroComposer.writeBuffer) return 'HDR-color';
    return 'other-target:' + (name || 'unnamed');
  }
  wrap(renderer, 'renderBufferDirect', original => function (camera, scene, geometry, material, object, group) {
    if (!scope) return original.apply(this, arguments);
    const label = scope, row = phases.at(-1)[1], target = renderer.getRenderTarget(), role = pass(scene, target);
    const targetKey = label + '|' + role;
    if (!targets.has(targetKey)) targets.set(targetKey, target ? [target.width, target.height, target.texture.type,
      target.texture.format, target.texture.colorSpace, target.depthBuffer, target.samples] : null);
    const previous = call;
    const draw = call = {calls: 0, elements: 0};
    const start = performance.now();
    try { return original.apply(this, arguments); }
    finally {
      const ms = performance.now() - start;
      call = previous;
      if (draw.calls) {
        const program = renderer.properties.get(material).currentProgram?.id ?? null;
        const slot = group ? [group.start, group.count, group.materialIndex].join('/') : 'whole';
        const key = [label, role, object.id, geometry.id, material.id, slot, program].join('|');
        const item = draws.get(key) ?? {label, role, object: object.id, type: object.type, geometry: geometry.id,
          material: material.id, slot, program, calls: 0, elements: 0, ms: 0};
        item.calls += draw.calls;
        item.elements += draw.elements;
        item.ms += ms;
        row.drawCalls += draw.calls;
        row.directMs += ms;
        draws.set(key, item);
      }
    }
  });
  for (const [key, elements, instances] of [['drawArrays', 2], ['drawElements', 1],
    ['drawArraysInstanced', 2, 3], ['drawElementsInstanced', 1, 4]]) {
    wrap(gl, key, original => function (...args) {
      const result = original.apply(this, args);
      const count = args[elements], number = instances === undefined ? 1 : args[instances];
      if (call && count > 0 && number > 0) { call.calls++; call.elements += count * number; }
      return result;
    });
  }
  wrap(gl, 'getProgramInfoLog', original => function (...args) {
    const row = scope ? phases.at(-1)[1] : null, start = performance.now();
    try { return original.apply(this, args); }
    finally { if (row) { row.logs++; row.logMs += performance.now() - start; } }
  });
  return () => {
    for (const restore of undo.reverse()) restore();
    if (phases.length) throw Error('Unfinished draw scope');
    return {draws: [...draws.values()], scopes, targets: [...targets.entries()]};
  };
}

function summarize(records) {
  const trace = records.summaries.find(row => row.label === 'cross-stage-draws');
  assert.ok(trace);
  const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
  const identity = row => [row.object, row.geometry, row.material, row.slot].join('/');
  const exact = row => identity(row) + '/' + row.program;
  const select = (label, role) => trace.draws.filter(row => row.label === label && (!role || row.role === role));
  function compare(a, b, key = exact) {
    const forwards = new Set(b.filter(row => row.program !== null).map(key));
    const backwards = new Set(a.filter(row => row.program !== null).map(key));
    const left = a.filter(row => row.program !== null && forwards.has(key(row)));
    const right = b.filter(row => row.program !== null && backwards.has(key(row)));
    return {keysA: a.length, keysB: b.length, matches: [left.length, right.length],
      matchingCalls: [sum(left, 'calls'), sum(right, 'calls')], matchingDirectMs: [sum(left, 'ms'), sum(right, 'ms')]};
  }
  const first = select('load/initial', 'offscreen-color'), hdr = select('load/HDR', 'HDR-color');
  const byPass = new Map();
  for (const draw of trace.draws) {
    const key = draw.label + '|' + draw.role;
    const item = byPass.get(key) ?? {key, keys: 0, calls: 0, missingProgram: 0, directMs: 0};
    item.keys++;
    item.calls += draw.calls;
    item.directMs += draw.ms;
    if (draw.program === null) item.missingProgram++;
    byPass.set(key, item);
  }
  const load = records.summaries.find(row => row.label === 'cross-stage-cold-load');
  const battle = records.summaries.find(row => row.label === 'cross-stage-battle');
  return {
    identity: records.release.appBuildId, loadMs: load.loadMs, retried: load.retried ?? false, firstBattle: battle.capture,
    departure: trace.departure,
    world: {stage: battle.stage, shots: battle.shots, errors: battle.errors}, pids: trace.pids, lastPids: trace.lastPids, origin: trace.origin,
    byPass: [...byPass.values()], scopes: trace.scopes, targets: trace.targets,
    overlaps: {
      initialAndHdrObjects: compare(first, hdr, identity),
      initialAndHdrPrograms: compare(first, hdr),
      initialAndHdrShadows: compare(select('load/initial', 'projected-shadow'), select('load/HDR', 'projected-shadow')),
      initialAndDepartureContact: compare(select('load/initial', 'contact-depth'), select('reinforcement/lighting', 'contact-depth')),
      initialAndLaterSmallSamePass: compare(select('load/initial'), select('load/small'), row => row.role + '/' + exact(row)),
      loadAndDepartureLighting: compare(select('load/lighting'), select('reinforcement/lighting'), row => row.role + '/' + exact(row)),
    },
  };
}

const [root, edition, mode, ...extra] = process.argv.slice(2);
if (root === '--summary' && edition && !mode) {
  console.log(JSON.stringify(summarize(JSON.parse(await fs.readFile(edition, 'utf8'))), null, 2));
  process.exit(0);
}
assert.ok(root && ['main', 'compact'].includes(edition) && (!mode || ['--check', '--control', '--probe-retry'].includes(mode)) && !extra.length,
  'Usage: node --import tsx tools/qa-v15-cross-stage-draws.mjs <formal-root> <main|compact> [--check|--control|--probe-retry]');
const driver = new URL('./qa-v15-formal-baseline.mts?cross-stage', import.meta.url);
const driverText = await fs.readFile(driver, 'utf8');
const marker = " if (selection === 'load-detail') {";
assert.equal(driverText.split(marker).length, 2, 'Formal route anchor changed');
const patched = stripTypeScriptTypes(driverText.replace(marker, ` if (selection === 'cross-stage') {
  const saved = await archive('protoss'), page = await open('cross-stage');
  const watchDraws = ${mode !== '--control'};
  if (watchDraws) await page.evaluate(source => {
   const g = window as any;
   g.qaFinishDrawStages = new Function('return (' + source + ')')()(g.qaView, g.qaWorld, g.qaReady);
  }, ${JSON.stringify(installDrawProbe.toString())});
  const processInfo = async () => {
   const browserSession = await context!.browser()!.newBrowserCDPSession();
   try {return (await browserSession.send('SystemInfo.getProcessInfo')).processInfo.map(e => e.id);}
   finally {await browserSession.detach();}
  };
  const origin = new URL(page.url()).origin, pids = await processInfo();
  const coldStart = performance.now();
  try { await load(page, saved, 'cross-stage-cold-load'); }
  catch (error) {
   const readiness = await page.evaluate(() => (window as any).qaReady.state);
   const retry = ${mode === '--probe-retry'} && readiness.phase === 'error' && readiness.error === '音效资源等待超时，请重试';
   if (!retry) {
    const detail = watchDraws ? await page.evaluate(() => (window as any).qaFinishDrawStages()).catch(() => undefined) : undefined;
    await record({label: 'cross-stage-aborted', fixture: saved.sha256, origin, pids, lastPids: await processInfo(), detail},
     {label: 'cross-stage-aborted', origin});
    throw error;
   }
   await record({label: 'cross-stage-audio-retry', coldElapsed: elapsed(coldStart), readiness});
   const started = performance.now();
   await action(page, 'flow-retry').click();
   await ready(page, true);
   await page.waitForFunction(() => (window as any).qaWorld.phase === 'reward' && !(window as any).qaReady.state.kind);
   await record({label: 'cross-stage-cold-load', retried: true, loadMs: elapsed(started), fixture: saved.sha256});
  }
  await beginFrames(page);
  await page.evaluate(() => {
   const g = window as any;
   g.qaCrossDepartureClicks = [];
   document.addEventListener('click', event => {
    if (event.isTrusted && event.target instanceof Element && event.target.closest('[data-action="skip"]')) {
     g.qaCrossDepartureClicks.push(performance.now());
    }
   }, {capture: true});
  });
  await action(page, 'skip').click();
  if (await page.evaluate(() => {const g = window as any;return g.qaWorld.phase === 'reward' && !g.qaReady.state.kind;})) {
   await action(page, 'skip').click();
  }
  const battle = await frames(page, 'cross-stage-battle', 10000);
  assert.ok(battle.firstTick && battle.firstHit !== null);
  const clicks = await page.evaluate(() => (window as any).qaCrossDepartureClicks);
  assert.ok(clicks.length && battle.start + battle.first >= clicks.at(-1));
  const departure = {clicks, firstAdvanceMs: battle.start + battle.first - clicks.at(-1),
   firstHitMs: battle.start + battle.firstHit - clicks.at(-1)};
  const detail = watchDraws ? await page.evaluate(() => (window as any).qaFinishDrawStages()) : {draws: [], scopes: [], targets: []};
  if (watchDraws) {
   assert.ok(detail.draws.some(row => row.label === 'load/initial' && row.role === 'offscreen-color'));
   assert.ok(detail.draws.some(row => row.label === 'load/HDR' && row.role === 'HDR-color'));
  }
  const lastPids = await processInfo();
  await context!.close(); context = undefined;
  await record({label: 'cross-stage-draws', fixture: saved.sha256, origin, pids, lastPids, departure, ...detail},
   {label: 'cross-stage-draws', scopes: detail.scopes.length, keys: detail.draws.length, origin});
 }
${marker}`));
if (mode === '--check') {
  console.log(JSON.stringify({driver: createHash('sha256').update(driverText).digest('hex'), mode}));
} else {
  const destination = path.resolve('reports/local/v15-cross-stage-' + randomUUID());
  process.env.SC2_V15_QA_OUTPUT = destination;
  delete process.env.SC2_V15_SCREEN_WARM;
  process.argv = [...process.argv.slice(0, 2), root, edition, 'cross-stage'];
  const hooks = registerHooks({load(url, context, nextLoad) {
    return url === driver.href ? {format: 'module', shortCircuit: true, source: patched} : nextLoad(url, context);
  }});
  console.log(destination);
  try { await import(driver.href); }
  finally { hooks.deregister(); }
}
