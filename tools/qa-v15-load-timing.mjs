// Installed in one disposable QA page after the formal menu is interactive.
// Observe existing calls. Never issue extra draws, fences or shader queries.
export function installReleaseLoadTiming() {
  const view = window.qaView;
  const renderer = view.renderer;
  const gl = renderer.getContext();
  const restore = [];
  const spans = new Map();
  const unavailable = [];
  const assetsBefore = window.__SC2_REPORT__().embeddedAssets;

  function observe(owner, name, label = name) {
    const original = owner[name];
    if (typeof original !== 'function') {
      unavailable.push(label);
      return;
    }
    const descriptor = Object.getOwnPropertyDescriptor(owner, name);
    const samples = [];
    function timed(...args) {
      if (!window.qaReady.state.kind) return original.apply(this, args);
      const sample = [performance.now(), null];
      samples.push(sample);
      const end = () => { sample[1] = performance.now(); };
      try {
        const result = original.apply(this, args);
        if (result && typeof result.then === 'function') result.then(end, end);
        else end();
        return result;
      } catch (error) {
        end();
        throw error;
      }
    }
    try {
      Object.defineProperty(owner, name, {configurable: true, writable: true, value: timed});
    } catch {
      unavailable.push(label);
      return;
    }
    spans.set(label, samples);
    restore.push(() => {
      if (descriptor) Object.defineProperty(owner, name, descriptor);
      else delete owner[name];
    });
  }

  for (const name of ['load', 'prepareSnapshotAssets', 'prepareCampaignAssets', 'compilePresentation',
    'preloadTextures', 'warmPresentationBatches', 'warmLightingFrame']) observe(view, name);
  observe(renderer, 'compile', 'threeCompile');
  observe(renderer, 'render', 'threeRender');
  observe(gl, 'linkProgram', 'glLinkProgram');
  observe(gl, 'finish', 'glFinish');

  function unionMs(ranges) {
    let coveredUntil = -Infinity, total = 0;
    for (const [from, to] of ranges.slice().sort((a, b) => a[0] - b[0])) {
      if (to <= coveredUntil) continue;
      total += to - Math.max(from, coveredUntil);
      coveredUntil = to;
    }
    return Math.round(total);
  }
  function within(ranges, windows) {
    const result = [];
    for (const [from, to] of ranges) for (const [start, end] of windows) {
      if (end > from && to > start) result.push([Math.max(from, start), Math.min(to, end)]);
    }
    return result;
  }
  window.qaFinishLoadTiming = () => {
    for (const undo of restore) undo();
    delete window.qaFinishLoadTiming;
    const completed = key => (spans.get(key) ?? []).filter(([, end]) => end !== null);
    const screen = completed('warmPresentationBatches');
    const methods = {};
    for (const [key, samples] of spans) {
      const ranges = completed(key);
      methods[key] = {calls: ranges.length, pending: samples.length - ranges.length,
        coveredMs: unionMs(ranges), duringScreenWarmMs: unionMs(within(ranges, screen))};
    }
    const renderAndFinish = [...completed('threeRender'), ...completed('glFinish')];
    const after = window.__SC2_REPORT__().embeddedAssets;
    const resourceDelta = {};
    for (const key of ['downloadBytes', 'cachedBytes', 'files', 'cacheHits', 'cacheMisses']) {
      resourceDelta[key] = Number.isFinite(after?.[key]) && Number.isFinite(assetsBefore?.[key])
        ? after[key] - assetsBefore[key] : null;
    }
    return {methods, unavailable, renderOrFinishDuringScreenWarmMs: unionMs(within(renderAndFinish, screen)),
      resourceDelta, cacheWarning: after?.warning ?? null};
  };
}
