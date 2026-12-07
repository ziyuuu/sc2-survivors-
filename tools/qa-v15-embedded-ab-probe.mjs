export function loaderName(source) {
  return /new\s+([\w$]+)(?:\(\))?,[\w$]+=[\w$]+\([^;]+\);if\(![\w$]+\)throw Error\([`"']missing original model[`"']\)/.exec(source)?.[1];
}

// Installed before navigation so decoder failures from startup are visible too.
export function installBitmapProbe() {
  const counters = {requests: 0, succeeded: 0, failed: 0, pixels: 0};
  const original = globalThis.createImageBitmap;
  if (typeof original !== 'function') throw Error('Expected createImageBitmap');
  globalThis.createImageBitmap = function (...args) {
    counters.requests++;
    let job;
    try { job = original.apply(this, args); }
    catch (error) { counters.failed++; throw error; }
    return job.then(image => {
      counters.succeeded++;
      counters.pixels += image.width * image.height;
      return image;
    }, error => { counters.failed++; throw error; });
  };
  globalThis.qaEmbeddedBitmap = () => ({...counters});
}

// Applied to the formal constructor through CDP. Retains only weak keys and
// numeric parser identifiers, so observation does not keep a model resident.
export function installParserProbe(Loader) {
  const counters = {parsers: 0, requests: 0, succeeded: 0, failed: 0, uniqueSources: 0, uniqueImages: 0,
    sameParserReuse: 0, crossParserReuse: 0, crossParserBitmapReuse: 0, pixels: 0};
  const sourceByParser = new WeakMap(), imageByParser = new WeakMap();
  const parse = Loader.prototype.parse;
  const hasParse = Object.hasOwn(Loader.prototype, 'parse');
  if (!hasParse || typeof Loader.prototype.register !== 'function' || typeof Loader.prototype.unregister !== 'function') throw Error('Unexpected managed GLTF loader');
  function registration(parser) {
    const prior = parser.loadImageSource;
    const parserId = ++counters.parsers;
    parser.loadImageSource = function (index, loader) {
      if (parser.json.images[index]?.bufferView === undefined || !loader.isImageBitmapLoader) return prior.call(this, index, loader);
      counters.requests++;
      let request;
      try { request = prior.call(this, index, loader); }
      catch (error) { counters.failed++; throw error; }
      return request.then(texture => {
        counters.succeeded++;
        const {source, image} = texture;
        if (!sourceByParser.has(source)) {
          sourceByParser.set(source, parserId);
          counters.uniqueSources++;
        } else if (sourceByParser.get(source) === parserId) counters.sameParserReuse++;
        else counters.crossParserReuse++;
        if (image && !imageByParser.has(image)) {
          imageByParser.set(image, parserId);
          counters.uniqueImages++;
          counters.pixels += image.width * image.height;
        } else if (image && imageByParser.get(image) !== parserId) counters.crossParserBitmapReuse++;
        return texture;
      }, error => { counters.failed++; throw error; });
    };
    return {name: 'qa_embedded_source_observer'};
  }
  Loader.prototype.parse = function (...args) {
    const data = args[0];
    if (!(data instanceof ArrayBuffer)) return parse.apply(this, args);
    this.register(registration);
    try {return parse.apply(this, args);}
    finally { this.unregister(registration); }
  };
  globalThis.qaEmbeddedParser = () => ({...counters});
}

// Use overload-specific source estimates. Report typed view bytes as input
// length separately since offset/stride can produce smaller actual uploads.
export function installEmbeddedViewProbe() {
  const g = globalThis, view = g.qaView, world = g.qaWorld, driver = g.qaDriver, ready = g.qaReady;
  if (driver.dt !== 1 / 60) throw Error('The frozen witness requires the formal 60 Hz step');
  const gl = view.renderer.getContext();
  const uploads = {}, timeline = [], canvas = view.canvas;
  let route, witness, stageKey;
  const uploadRow = () => ({calls: 0, imagePixels: 0, typedInputBytes: 0, other: 0});
  for (const name of ['texSubImage2D', 'texImage2D', 'texSubImage3D', 'texImage3D', 'compressedTexSubImage2D',
    'compressedTexImage2D', 'compressedTexSubImage3D', 'compressedTexImage3D', 'texStorage2D', 'texStorage3D',
    'generateMipmap', 'createTexture', 'deleteTexture']) {
    const fn = gl[name];
    if (typeof fn !== 'function') throw Error('Missing gl.' + name);
    uploads[name] = uploadRow();
    gl[name] = function (...args) {
      const row = uploads[name];
      row.calls++;
      const front = route?.front;
      const opening = front && (front.capturingFirst ? front.firstFrame :
        front.start !== null && !front.closed && performance.now() < front.start + 2000 ? front.afterFirstFrame : null);
      const window = opening?.[name];
      if (window) window.calls++;
      const input = name === 'texSubImage2D' ? args[args.length === 7 ? 6 : 8] :
        name === 'texImage2D' ? args[args.length === 6 ? 5 : 8] :
        name === 'texSubImage3D' ? args[10] : name === 'texImage3D' ? args[9] :
        name === 'compressedTexSubImage2D' ? args[7] : name === 'compressedTexImage2D' ? args[6] :
        name === 'compressedTexSubImage3D' ? args[9] : name === 'compressedTexImage3D' ? args[7] : null;
      const typed = ArrayBuffer.isView(input);
      const pixelSource = !typed && input && Number.isFinite(input.width) && Number.isFinite(input.height);
      const key = typed ? 'typedInputBytes' : pixelSource ? 'imagePixels' : 'other';
      const size = typed ? input.byteLength : pixelSource ? input.width * input.height : 1;
      row[key] += size;
      if (window) window[key] += size;
      return fn.apply(this, args);
    };
  }

  const copiedWorld = () => new TextEncoder().encode(JSON.stringify(world.captureRun(), (_, row) => {
    if (row instanceof Map) return {$map: [...row]};
    if (row instanceof Set) return {$set: [...row]};
    return row;
  }));
  const hex = buffer => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
  const capture = tick => {
    const copy = document.createElement('canvas');
    copy.width = canvas.width; copy.height = canvas.height;
    const context = copy.getContext('2d', {willReadFrequently: true});
    context.drawImage(canvas, 0, 0);
    const pixels = context.getImageData(0, 0, copy.width, copy.height).data;
    return {tick, width: copy.width, height: copy.height, drawCalls: view.displayedFrame.calls,
      camera: {position: view.camera.position.toArray(), rotation: view.camera.quaternion.toArray(), zoom: view.camera.zoom},
      rgba: crypto.subtle.digest('SHA-256', pixels), state: crypto.subtle.digest('SHA-256', copiedWorld()),
      png: copy.toDataURL('image/png')};
  };
  document.addEventListener('change', event => {
    if (event.target instanceof HTMLInputElement && event.target.type === 'file' && event.target.files?.[0]?.name === 'baseline.json') {
      timeline.push({at: performance.now(), event: 'file-change', trusted: event.isTrusted});
    }
  }, true);
  document.addEventListener('click', event => {
    if (route && event.target?.closest?.('[data-action="skip"]')) route.clicks.push({at: performance.now(), trusted: event.isTrusted});
  }, true);
  canvas.addEventListener('webglcontextlost', () => timeline.push({at: performance.now(), event: 'context-lost'}));
  canvas.addEventListener('webglcontextrestored', () => timeline.push({at: performance.now(), event: 'context-restored'}));
  const originalAdvance = driver.advance;
  driver.advance = function (elapsed) {
    return originalAdvance.call(this, witness && world.phase === 'battle' && world.stage === 3 ? this.dt : elapsed);
  };
  const render = view.render;
  view.render = function (dt, alpha) {
    const battle = world.phase === 'battle' && world.stage === 3 && !world.paused && !ready.state.kind && !view.entryPreparation && !view.backgroundBusy;
    const controlled = battle && witness;
    const first = battle && world.tick > 0 && route?.firstFrame === null ? route.front : null;
    if (first) first.capturingFirst = true;
    let result;
    try {result = render.call(this, controlled ? driver.dt : dt, controlled ? 1 : alpha);}
    finally {if (first) first.capturingFirst = false;}
    if (first && !view.displayedFrame.calls) first.firstFrame = Object.fromEntries(Object.keys(uploads).map(name => [name, uploadRow()]));
    if (!battle || !view.displayedFrame.calls || world.tick <= 0) return result;
    const at = performance.now();
    if (route) {
      if (route.firstFrame === null) {
        route.firstFrame = at; route.firstTick = world.tick;
        if (route.front) route.front.start = at;
      }
      if (route.front && at >= route.front.start + 2000) route.front.closed = true;
      if (route.firstHit === null && world.visualEvents.some(event => event.serial > route.startSerial && event.kind === 'hit')) route.firstHit = at;
      if (route.firstShot === null && world.stats.shots > route.startShots) route.firstShot = at;
      route.frames.push({at, tick: world.tick, backlog: driver.accumulator * 1000});
    }
    if (witness && witness.pending.delete(world.tick)) witness.captures.push(capture(world.tick));
    return result;
  };
  function sample() {
    const state = ready.state, gpuLabel = state.phase === 'gpu' ? state.label.replace(/^(准备实战模型).*/, '$1') : '';
    const key = `${state.kind}:${state.phase}:${gpuLabel}`;
    if (key !== stageKey) {
      stageKey = key;
      timeline.push({at: performance.now(), event: 'phase', kind: state.kind, phase: state.phase, label: gpuLabel || state.label});
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);

  g.qaEmbeddedView = {
    status: () => ({phase: world.phase, stage: world.stage, tick: world.tick, ready: {...ready.state},
      firstFrame: route?.firstFrame ?? null, firstHit: route?.firstHit ?? null, witnessLeft: witness?.pending.size ?? null}),
    checkpoint(label) {
      const report = g.__SC2_REPORT__();
      return {at: performance.now(), label, phase: world.phase, stage: world.stage, tick: world.tick, drawCalls: report.drawCalls,
        errors: report.errors, textureObjects: view.renderer.info.memory.textures, tracked: report.resourceMemory,
        audio: {buffers: report.audio?.decoded?.length, pcmBytes: report.audio?.pcmBytes, errors: report.audio?.errors},
        encoded: {cacheHits: report.embeddedAssets?.cacheHits, cacheMisses: report.embeddedAssets?.cacheMisses,
          downloadBytes: report.embeddedAssets?.downloadBytes, warning: report.embeddedAssets?.warning},
        resolution: report.resolution, combatDetail: report.combatDetail, animation: report.animationMode,
        bitmap: g.qaEmbeddedBitmap(), parser: g.qaEmbeddedParser(), uploads: structuredClone(uploads)};
    },
    beginRoute(recordFrontUploads) {
      route = {clicks: [], frames: [], firstFrame: null, firstTick: null, firstHit: null, firstShot: null,
        startSerial: world.visualSerial, startShots: world.stats.shots};
      if (recordFrontUploads) route.front = {start: null, closed: false, capturingFirst: false,
        firstFrame: Object.fromEntries(Object.keys(uploads).map(name => [name, uploadRow()])),
        afterFirstFrame: Object.fromEntries(Object.keys(uploads).map(name => [name, uploadRow()]))};
    },
    endRoute() {const finished = route; route = undefined; return finished;},
    beginWitness(ticks) {witness = {pending: new Set(ticks), captures: []};},
    async endWitness() {
      const result = witness;
      witness = undefined;
      return {missing: [...result.pending], frames: await Promise.all(result.captures.map(async ({rgba, state, ...row}) =>
        ({...row, rgba: hex(await rgba), state: hex(await state)})))};
    },
    timeline: () => [...timeline],
  };
}
