const peakClipped = (tasks, from, end) => Math.max(0,
  ...tasks.map(task => Math.min(task.end, end) - Math.max(task.start, from)));

// For the product A/B only. Observe the live compiled methods with no GL,
// per-object, cache, profiler, or image-readback hooks.
export function installProductWarmTiming(view, expectedSource) {
  const source = typeof view.prewarmInitialScene === 'function';
  if (source !== expectedSource || !globalThis.PerformanceObserver?.supportedEntryTypes.includes('longtask')) {
    throw Error('Compiled warm-up identity or Chrome Long Tasks support does not match the timing arm');
  }
  const tasks = [], windows = [], undo = [];
  let active = false, batchCount = 0, fallback = null;
  const record = entries => {
    for (const {startTime, duration} of entries) tasks.push({start: startTime, end: startTime + duration});
  };
  const observer = new PerformanceObserver(list => record(list.getEntries()));
  observer.observe({entryTypes: ['longtask']});
  function wrap(key, fn) {
    const descriptor = Object.getOwnPropertyDescriptor(view, key), original = view[key];
    Object.defineProperty(view, key, {configurable: true, writable: true, value: fn(original)});
    undo.push(() => {
      if (descriptor) Object.defineProperty(view, key, descriptor);
      else delete view[key];
    });
  }
  if (source) wrap('prewarmBatches', original => function (...args) {
    if (active) {
      if (args[1]) fallback = 'compiled-stock-fallback';
      else batchCount++;
    }
    return original.apply(this, args);
  });
  wrap(source ? 'prewarmInitialScene' : 'prewarmBatches', original => async function (...args) {
    if (!this.entryPreparation || this.initialAssetsLoaded || (!source && args[1] !== true)) return original.apply(this, args);
    const row = {start: performance.now(), end: null};
    windows.push(row);
    active = true;
    try { return await original.apply(this, args); }
    finally { active = false; row.end = performance.now(); }
  });
  return () => {
    record(observer.takeRecords());
    observer.disconnect();
    for (const restore of undo.reverse()) restore();
    return {source, windows, batchCount, fallback, longTasks: tasks};
  };
}

export function summarizeInitialArm({initial, io, battle, timing, clickedAt, confirmedAt, firstFrameAt, firstHitAt}) {
  if (!io.longTasks || initial.windows.length !== 1 || !initial.windows[0].end) {
    throw Error('Expected one completed initial prewarm and Chrome long-task coverage');
  }
  const {start, end} = initial.windows[0];
  const shopAt = timing.shopReadyAt;
  return {
    initialWindowMs: end - start,
    initialLongestMs: peakClipped(io.longTasks, start, end),
    otherLoadLongestMs: Math.max(peakClipped(io.longTasks, shopAt - timing.loadMs, start),
      peakClipped(io.longTasks, end, shopAt)),
    departureLongestMs: peakClipped(io.longTasks, clickedAt, firstFrameAt),
    openingLongestMs: peakClipped(io.longTasks, firstFrameAt, battle.start + battle.end),
    loadToShopMs: timing.loadMs,
    clickToFirstFrameMs: firstFrameAt - clickedAt,
    clickToFirstHitMs: firstHitAt - clickedAt,
    ...(confirmedAt === undefined ? {} : {confirmedToFirstFrameMs: firstFrameAt - confirmedAt,
      confirmedToFirstHitMs: firstHitAt - confirmedAt}),
    archiveToFirstHitMs: timing.loadMs + firstHitAt - shopAt,
    batches: initial.batchCount ?? initial.batches.filter(row => !row.fallback).length,
    fallback: initial.fallback ?? initial.batches?.find(row => row.fallback)?.fallback ?? null,
  };
}

export function scoreInitialPair(control, grouped) {
  if (control.initialLongestMs < 10000 || grouped.fallback || grouped.batches < 2) {
    return {verdict: 'inconclusive', reason: 'Control spike or actual splitting was not observed'};
  }
  // A single pair is a screen, so this ceiling is provisional. Use the
  // measured variation from paired repeats before deciding acceptance.
  const ceiling = 1.10;
  const within = key => grouped[key] <= control[key] * ceiling;
  const relocated = key => grouped[key] > Math.max(control[key] * ceiling, control.initialLongestMs / 2);
  const gates = {
    initialLongestAtLeastHalved: grouped.initialLongestMs <= control.initialLongestMs / 2,
    shop: within('loadToShopMs'),
    firstFrame: within('clickToFirstFrameMs'),
    firstHit: within('clickToFirstHitMs'),
    ...(control.confirmedToFirstHitMs === undefined ? {} : {confirmedFirstHit: within('confirmedToFirstHitMs')}),
    archiveToFirstHit: within('archiveToFirstHitMs'),
    noRelocatedLargeTask: !['otherLoadLongestMs', 'departureLongestMs', 'openingLongestMs'].some(relocated),
    noNewOpeningLongTask: grouped.openingLongestMs <= Math.max(50, control.openingLongestMs * ceiling),
  };
  return {verdict: Object.values(gates).every(Boolean) ? 'advance-to-coverage' : 'stop-after-pair', ceiling, gates};
}
