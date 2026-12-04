// Use page.addInitScript(installLoadIO, {fromNavigation: true}), then call
// qaBindLoadIO after bindAssetStore. Installing at the menu also works.
// Stops with qaFinishLoadIO(); records timings in memory, then returns aggregates.
export function installLoadIO({fromNavigation = false, postShopLongTasks = false} = {}) {
  if (window.qaFinishLoadIO || (!fromNavigation && (!window.qaAssetStore || !window.qaReady || !window.qaView))) {
    throw Error('Read IO probe requires a new navigation or a bound, idle QA page');
  }
  let store, ready, before, warningBefore, shop;
  const undo = [], spans = [], missing = [], longTasks = [];
  const takeLongTasks = entries => {
    for (const {startTime, duration} of entries) longTasks.push({start: startTime, end: startTime + duration});
  };
  const monitor = globalThis.PerformanceObserver?.supportedEntryTypes.includes('longtask')
    ? new PerformanceObserver(list => takeLongTasks(list.getEntries())) : null;
  monitor?.observe({entryTypes: ['longtask']});
  const measuredBodies = new WeakMap();
  const assets = new Map();
  const active = () => !shop && (ready ? ready.state.kind === 'load' : fromNavigation);
  const resourceKey = value => String(value?.url ?? value);
  const outcome = error => ({name: error?.name ?? 'Error', message: error?.message ?? String(error)});
  const open = (label, detail) => {
    const row = {label, detail, phase: ready ? 'load' : 'startup',
      gatePhase: ready?.state.phase ?? null, start: performance.now(), end: null, result: null};
    spans.push(row);
    return result => { row.end = performance.now(); row.result = result; };
  };

  function replace(owner, name, wrap) {
    const original = owner?.[name];
    if (typeof original !== 'function') { missing.push(name); return; }
    const descriptor = Object.getOwnPropertyDescriptor(owner, name);
    Object.defineProperty(owner, name, {configurable: true, writable: true, value: wrap(original)});
    undo.push(() => {
      if (descriptor) Object.defineProperty(owner, name, descriptor);
      else delete owner[name];
    });
  }

  const skip = Symbol('skip');
  function observe(owner, name, label, key = () => null, result = () => 'ok') {
    replace(owner, name, original => function (...args) {
      const detail = active() ? key.apply(this, args) : skip;
      if (detail === skip) return original.apply(this, args);
      const done = open(label, detail);
      try {
        const value = original.apply(this, args);
        if (value && typeof value.then === 'function') {
          void value.then(data => done(result(data)), error => done(outcome(error)));
        } else done(result(value));
        return value;
      } catch (error) {
        done(outcome(error));
        throw error;
      }
    });
  }

  function bind() {
    const {qaAssetStore, qaReady, qaView} = window;
    if (ready || !qaAssetStore || !qaReady || !qaView) throw Error('Bind to the formal menu once');
    store = qaAssetStore;
    ready = qaReady;
    before = {...store.metrics};
    warningBefore = store.cache.warning;
    for (const name of ['load', 'prepareSnapshotAssets', 'prepareCampaignAssets', 'compilePresentation', 'warmPresentationBatches']) {
      observe(qaView, name, name);
    }
    observe(store, 'prepare', 'prepareFiles');
    observe(store, 'verified', 'verified', (id, tier) => {
      const row = store.record(id, tier);
      if (!row) return skip;
      assets.set(row.sha256, row.bytes);
      return row.sha256;
    });
    observe(store, 'request', 'assetHeaders', () => null, response => {
      measuredBodies.set(response, 'assetBody');
      return String(response.status);
    });
    for (const name of ['get', 'put', 'remove']) {
      observe(store.cache, name, `cache.${name}`, hash => hash, value =>
        name === 'get' ? (value === null ? 'miss' : 'hasBody') : name === 'put' ? String(value) : 'ok');
    }
  }
  observe(globalThis.CacheStorage?.prototype, 'open', 'CacheStorage.open', name =>
    name === 'sc2-resource-bytes-v1' ? null : skip);
  for (const name of ['match', 'put', 'delete']) {
    observe(globalThis.Cache?.prototype, name, `Cache.${name}`, request => {
      const key = resourceKey(request);
      return key.includes('/__sc2_resource_cache__/') ? key.split('/').at(-1) : skip;
    }, value => {
      if (name !== 'match') return 'ok';
      if (value) measuredBodies.set(value, 'cacheBody');
      return value ? 'hasBody' : 'miss';
    });
  }
  replace(globalThis.Response?.prototype, 'arrayBuffer', original => function (...args) {
    const label = measuredBodies.get(this);
    if (!label || !active()) return original.apply(this, args);
    const done = open(label, null);
    try {
      const result = original.apply(this, args);
      void result.then(() => done('ok'), error => done(outcome(error)));
      return result;
    } catch (error) {
      done(outcome(error));
      throw error;
    }
  });
  replace(globalThis.IDBFactory?.prototype, 'open', original => function (name, ...args) {
    if (name !== 'sc2-resource-downloads-v1' || !active()) return original.call(this, name, ...args);
    const complete = open('index.open', null);
    let settled = false;
    const done = value => { if (!settled) { settled = true; complete(value); } };
    try {
      const request = original.call(this, name, ...args);
      request.addEventListener('success', () => done('ok'), {once: true});
      request.addEventListener('error', () => done(outcome(request.error)), {once: true});
      request.addEventListener('blocked', () => done('blocked'), {once: true});
      return request;
    } catch (error) {
      done(outcome(error));
      throw error;
    }
  });
  replace(globalThis.IDBDatabase?.prototype, 'transaction', original => function (stores, ...args) {
    if (this.name !== 'sc2-resource-downloads-v1' || !active()) return original.call(this, stores, ...args);
    const done = open('index.transaction', null);
    try {
      const tx = original.call(this, stores, ...args);
      tx.addEventListener('complete', () => done('ok'), {once: true});
      tx.addEventListener('abort', () => done(tx.error ? outcome(tx.error) : 'abort'), {once: true});
      return tx;
    } catch (error) {
      done(outcome(error));
      throw error;
    }
  });

  function union(rows) {
    let end = -Infinity, ms = 0;
    for (const row of [...rows].sort((a, b) => a.start - b.start)) {
      if (row.end > end) ms += row.end - Math.max(row.start, end);
      end = Math.max(end, row.end);
    }
    return Math.round(ms);
  }

  function report(rows) {
    const results = {};
    for (const label of new Set(rows.map(row => row.label))) {
      const all = rows.filter(row => row.label === label), complete = all.filter(row => row.end !== null);
      const outcomes = {};
      for (const {result} of complete) {
        const label = result?.name ?? result;
        outcomes[label] = (outcomes[label] ?? 0) + 1;
      }
      results[label] = {calls: all.length, pending: all.length - complete.length, coveredMs: union(complete), outcomes};
    }
    return results;
  }

  if (fromNavigation) window.qaBindLoadIO = bind;
  else bind();
  const stopObserver = () => {
    if (!monitor) return;
    takeLongTasks(monitor.takeRecords());
    monitor.disconnect();
  };
  window.qaMarkLoadIOShop = () => {
    if (!postShopLongTasks) stopObserver();
    shop = {at: performance.now(), warning: store.cache.warning, metrics: {...store.metrics}};
  };
  window.qaFinishLoadIO = ({intervals = false} = {}) => {
    const started = performance.now();
    stopObserver();
    for (const restore of undo.reverse()) restore();
    delete window.qaBindLoadIO;
    delete window.qaMarkLoadIOShop;
    delete window.qaFinishLoadIO;
    if (!store) throw Error('Load IO probe was never bound');
    const result = {results: report(spans.filter(row => row.phase === 'load')),
      startup: fromNavigation ? report(spans.filter(row => row.phase === 'startup')) : null,
      missing, warningBefore, warningAfter: shop ? shop.warning : store.cache.warning,
      hashes: assets.size, uniqueBytes: [...assets.values()].reduce((n, bytes) => n + bytes, 0),
      metrics: Object.fromEntries(Object.entries(shop?.metrics ?? store.metrics).map(([key, value]) => [key, value - before[key]]))};
    return {...result, timeOrigin: performance.timeOrigin, shopAt: shop?.at ?? null,
      summarizeMs: performance.now() - started, intervals: intervals ? spans : undefined,
      longTasks: monitor ? longTasks : null};
  };
}

// Call outside the timed window and subtract counters only within one Worker.
export function readPackedLoadIO() {
  const controller = navigator.serviceWorker?.controller;
  if (!controller) return null;
  const channel = new MessageChannel();
  return new Promise((resolve, reject) => {
    const finish = () => { clearTimeout(timer); channel.port1.close(); };
    const timer = setTimeout(() => { finish(); reject(Error('Packed metrics did not reply')); }, 2000);
    channel.port1.onmessage = event => { finish(); resolve({controller: controller.scriptURL, ...event.data}); };
    try { controller.postMessage({type: 'sc2-pack-metrics'}, [channel.port2]); }
    catch (error) { finish(); channel.port2.close(); reject(error); }
  });
}
