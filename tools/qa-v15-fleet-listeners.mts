import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import type {CDPSession, Page} from '@playwright/test';
import type {AudioEffects} from '../src/render/effects/audio';

const titleNav = '.formal-home .main-actions';
const titleButton = titleNav + ' button[data-action="starship"]';
const closeButton = '#native-starship [data-act="close"]';
const fleetDialog = '#native-starship[aria-label="旗舰配装"][aria-modal=true]';
const titleSelectors = {opener: titleButton, newGame: titleNav + ' button[data-action="menu-new"]',
 talents: titleNav + ' button[data-action="talents"]', dialog: fleetDialog};
const modes = ['idle', 'dom', 'pointer', 'locator-trial', 'locator'] as const;
type Mode = typeof modes[number] | 'locator-click-only';
type Options = {visits?: number; modes?: readonly Mode[]; trace?: boolean; expectedBuild?: string};

// Opt in after the title is ready. Keep weak references and site strings only.
function installTrace() {
 const g = window as typeof window & {__qaFleetListenerTrace?: unknown};
 if (g.__qaFleetListenerTrace) throw Error('Fleet listener trace is already installed');
 const proto = EventTarget.prototype;
 let key = '', targets: {kind: string; ref: WeakRef<object>}[] = [];
 let seen = new Map<string, WeakSet<object>>();
 let events: Record<string, number> = {};
 const originals = {add: proto.addEventListener, remove: proto.removeEventListener,
  media: window.matchMedia, observer: window.ResizeObserver};
 const trace = {
  track(kind: string, target: object) {
   if (!key) return;
   let marked = seen.get(kind);
   if (!marked) seen.set(kind, marked = new WeakSet());
   if (marked.has(target)) return;
   marked.add(target);
   targets.push({kind, ref: new WeakRef(target)});
  },
  log(action: string, target: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null) {
   if (!key) return;
   const label = target instanceof Element ? (target.id ? '#' + target.id : target.tagName) : target.constructor.name;
   const site = new Error().stack?.split('\n')[3]?.trim() ?? 'unknown';
   const row = [action, type, label, site].join(' ');
   events[row] = (events[row] ?? 0) + 1;
   if (action === '+') {
    trace.track('listener-target ' + label + ' ' + type, target);
    if (listener) trace.track('listener-callback ' + label + ' ' + type, listener);
   }
  },
 };
 proto.addEventListener = function (this: EventTarget, ...args) {const result = originals.add.apply(this, args); trace.log('+', this, args[0], args[1]); return result;};
 proto.removeEventListener = function (this: EventTarget, ...args) {const result = originals.remove.apply(this, args); trace.log('-', this, args[0], args[1]); return result;};
 window.matchMedia = function (query) {
  const result = originals.media.call(window, query);
  trace.track('media ' + query, result);
  return result;
 };
 window.ResizeObserver = new Proxy(originals.observer, {construct(target, args, ctor) {
  const result = Reflect.construct(target, args, ctor);
  trace.track('ResizeObserver', result);
  return result;
 }});
 g.__qaFleetListenerTrace = {
  start(label: string) {key = label; targets = []; seen = new Map(); events = {};},
  oldShell() {
   const shell = document.querySelector('#native-starship .ship-shell');
   if (shell) trace.track('previous fleet shell', shell);
  },
  summary() {
   const weak: Record<string, {seen: number; alive: number; detached: number}> = {};
   for (const {kind, ref} of targets) {
    const row = weak[kind] ??= {seen: 0, alive: 0, detached: 0};
    const target = ref.deref();
    row.seen++;
    if (target) row.alive++;
    if (target instanceof Node && !target.isConnected) row.detached++;
   }
   return {registrations: {...events}, weak};
  },
  restore() {
   proto.addEventListener = originals.add; proto.removeEventListener = originals.remove;
   window.matchMedia = originals.media; window.ResizeObserver = originals.observer;
   delete g.__qaFleetListenerTrace;
  },
 };
}

function inspectFleetDOM({selectors, action}: {selectors: typeof titleSelectors;
 action?: {selector: string; clickDOM: boolean}}) {
 // Match the visible/enabled checks for these ordinary buttons without calling
 // a Playwright locator in the DOM and direct-CDP control groups.
 const dom = {
  visible(element: Element) {
   if (element.checkVisibility && !element.checkVisibility()) return false;
   if (getComputedStyle(element).visibility !== 'visible') return false;
   const {width, height} = element.getBoundingClientRect();
   return width > 0 && height > 0;
  },
  button(selector: string) {
   return [...document.querySelectorAll<HTMLButtonElement>(selector)].find(element => dom.visible(element) &&
    !element.matches(':disabled') && element.closest('[aria-disabled]')?.getAttribute('aria-disabled')?.toLowerCase() !== 'true');
  },
 };
 if (action) {
  const target = dom.button(action.selector);
  if (!target) throw Error('No visible enabled button: ' + action.selector);
  if (action.clickDOM) {target.click(); return {point: null};}
  const box = target.getBoundingClientRect(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (!target.contains(document.elementFromPoint(x, y))) throw Error('Button center is obstructed: ' + action.selector);
  return {point: {x, y}};
 }
 const root = document.getElementById('native-starship');
 const dialog = document.querySelector(selectors.dialog);
 return {state: {open: !!dialog && dom.visible(dialog), hidden: root?.hidden === true,
  title: !!dom.button(selectors.newGame), opener: !!dom.button(selectors.opener), talents: !!dom.button(selectors.talents)}};
}

async function waitFleet(page: Page, open: boolean) {
 let last;
 for (let attempt = 0; attempt < 50; attempt++) {
  const {state} = await page.evaluate(inspectFleetDOM, {selectors: titleSelectors});
  assert.ok(state);
  if (open ? state.open : state.hidden && state.title && state.opener) return;
  if (!open && state.title && !state.opener && state.talents) {
   throw Error('正式标题当前只提供「天赋」。请在可用「旗舰配装」的正常实战返回标题后调用探针。');
  }
  last = state;
  await delay(25);
 }
 throw Error(`Fleet did not reach ${open ? 'open' : 'closed on the formal title'}: ${JSON.stringify(last)}`);
}

async function click(page: Page, cdp: CDPSession, selector: string, mode: Mode) {
 if (mode === 'locator' || mode === 'locator-trial' || mode === 'locator-click-only') {
  await page.locator(selector + ':visible:enabled').first().click({trial: mode === 'locator-trial', timeout: 4000});
  return;
 }
 const {point} = await page.evaluate(inspectFleetDOM, {selectors: titleSelectors, action: {selector, clickDOM: mode === 'dom'}});
 if (!point) return;
 await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...point});
 await cdp.send('Input.dispatchMouseEvent', {type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1});
 await cdp.send('Input.dispatchMouseEvent', {type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1});
}

async function visitFleet(page: Page, cdp: CDPSession, mode: Mode) {
 if (mode === 'idle') return;
 await click(page, cdp, titleButton, mode);
 if (mode === 'locator-trial') {
  await click(page, cdp, titleButton, mode);
  await waitFleet(page, false);
 } else if (mode === 'locator') {
  // Match the original probe's two explicit locator waits as well as its clicks.
  await page.locator(fleetDialog).waitFor({timeout: 4000});
  await page.locator(closeButton + ':visible').first().click({timeout: 4000});
  await page.locator('#native-starship').waitFor({state: 'hidden', timeout: 4000});
 } else {
  await waitFleet(page, true);
  await click(page, cdp, closeButton, mode);
  await waitFleet(page, false);
 }
}

async function sources(cdp: CDPSession) {
 const objectGroup = 'qa-fleet-listener-snapshot';
 const counts: Record<string, Record<string, number>> = {};
 try {
  for (const [name, expression, depth] of [
   ['window', 'window', 0], ['document', 'document', 0],
   ['fleet', 'document.getElementById("native-starship")', -1],
  ] as const) {
   const {result} = await cdp.send('Runtime.evaluate', {expression, objectGroup});
   assert.ok(result.objectId, name);
   const {listeners} = await cdp.send('DOMDebugger.getEventListeners', {objectId: result.objectId, depth, pierce: true});
   const inventory: Record<string, number> = {};
   for (const item of listeners) {
    const site = [item.type, item.scriptId, item.lineNumber, item.columnNumber, item.useCapture, item.once].join(':');
    inventory[site] = (inventory[site] ?? 0) + 1;
   }
   counts[name] = inventory;
  }
  return counts;
 } finally {await cdp.send('Runtime.releaseObjectGroup', {objectGroup});}
}

/** Call on an already-open formal title page owned by the caller. */
export async function probeFleetListeners(page: Page, options: Options = {}) {
 const {visits = 8, trace = false, expectedBuild = '73248b8775c9'} = options;
 assert.ok(Number.isSafeInteger(visits) && visits >= 2 && visits <= 16 && visits % 2 === 0);
 const build = await page.evaluate(() => document.querySelector('meta[name="sc2-app-build"]')?.getAttribute('content'));
 assert.ok(build?.startsWith(expectedBuild), `Unexpected build ${build}`);
 await waitFleet(page, false);
 const cdp = await page.context().newCDPSession(page);
 const rows = [];
 let tracing = false;
 try {
  await visitFleet(page, cdp, 'dom'); // Establish the hidden shell before measuring every path.
  if (trace) {await page.evaluate(installTrace); tracing = true;}
  for (const mode of options.modes ?? modes) {
   let baseline: {jsEventListeners: number; nodes: number} | undefined;
   if (trace) await page.evaluate(label => (window as any).__qaFleetListenerTrace.start(label), mode);
   for (let n = 0; n <= visits; n++) {
    if (n) {
     if (trace) await page.evaluate(() => (window as any).__qaFleetListenerTrace.oldShell());
     await visitFleet(page, cdp, mode);
     await delay(40);
    }
    if (n % (visits / 2)) continue;
    await cdp.send('HeapProfiler.collectGarbage');
    await delay(200);
    await cdp.send('HeapProfiler.collectGarbage');
    // The counter is read before any handle inspection or WeakRef dereference.
    const dom = await cdp.send('Memory.getDOMCounters');
    baseline ??= dom;
    const heap = await cdp.send('Runtime.getHeapUsage');
    const targets = await sources(cdp);
    const details = trace ? await page.evaluate(() => (window as any).__qaFleetListenerTrace.summary()) : undefined;
    rows.push({mode, cycles: n, fleetVisits: mode === 'idle' || mode === 'locator-trial' ? 0 : n,
     dom, delta: {listeners: dom.jsEventListeners - baseline.jsEventListeners, nodes: dom.nodes - baseline.nodes},
     heap, targets, details});
   }
  }
  return {build, rows};
 } finally {
  try {if (tracing) await page.evaluate(() => (window as any).__qaFleetListenerTrace?.restore());}
  finally {await cdp.detach();}
 }
}

function installFleetAudioProbe() {
 const g = window as typeof window & {qaReady?: {audio?: AudioEffects}; __qaFleetAudio?: unknown};
 if (g.__qaFleetAudio) throw Error('Fleet audio probe is already installed');
 const audio = g.qaReady?.audio;
 if (!audio || typeof audio.interfaceCue !== 'function' || audio.interfaceVolume <= 0 || audio.masterVolume <= 0) {
  throw Error('Fleet audio probe needs qaReady.audio with the original master and interface volume enabled');
 }
 const volume = audio.interfaceVolume;
 const cue = audio.interfaceCue;
 const ownCue = Object.getOwnPropertyDescriptor(audio, 'interfaceCue');
 const oscillator = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'createOscillator');
 const ended = Object.getOwnPropertyDescriptor(AudioScheduledSourceNode.prototype, 'onended');
 if (typeof oscillator?.value !== 'function' || !ended?.set || !ended.get) throw Error('Web Audio probe descriptors unavailable');

 type Sample = {source: WeakRef<OscillatorNode>; setterCalls: number; endedCalls: number; listener?: WeakRef<EventListener>};
 let inCue = false, cueCalls = 0, samples: Sample[] = [];
 let targets = new WeakMap<AudioScheduledSourceNode, Sample>();
 const createOscillator = oscillator.value as BaseAudioContext['createOscillator'];
 const trace = {
  createOscillator(this: BaseAudioContext) {
   const source = createOscillator.call(this);
   if (inCue) {
    const sample = {source: new WeakRef(source), setterCalls: 0, endedCalls: 0};
    samples.push(sample);
    targets.set(source, sample);
   }
   return source;
  },
  ended(listener: EventListener, sample: Sample): EventListener {
   return function (this: AudioScheduledSourceNode, event: Event) {
    sample.endedCalls++;
    return listener.call(this, event);
   };
  },
 };
 Object.defineProperty(BaseAudioContext.prototype, 'createOscillator', {...oscillator, value: trace.createOscillator});
 Object.defineProperty(AudioScheduledSourceNode.prototype, 'onended', {...ended, set(listener: EventListener | null) {
  const sample = targets.get(this as AudioScheduledSourceNode);
  if (!sample || typeof listener !== 'function') {ended.set!.call(this, listener); return;}
  sample.setterCalls++;
  const wrapper = trace.ended(listener, sample);
  sample.listener = new WeakRef(wrapper);
  ended.set!.call(this, wrapper);
 }});
 audio.interfaceCue = function () {
  cueCalls++;
  inCue = true;
  try {return cue.call(audio);}
  finally {inCue = false;}
 };
 g.__qaFleetAudio = {
  volume,
  begin(muted: boolean) {
   audio.interfaceVolume = muted ? 0 : volume;
   cueCalls = 0; samples = []; targets = new WeakMap();
  },
  snapshot() {
   const performanceNowMs = performance.now();
   const context = audio.context;
   const currentTimeSeconds = context?.currentTime ?? null;
   const stalledClocks = Reflect.get(audio, 'stalledInterfaceClocks') as WeakMap<AudioContext, number> | undefined;
   const stalledInterfaceClockSeconds = context ? stalledClocks?.get(context) ?? null : null;
   let outputTimestamp: {contextTimeSeconds: number | null; performanceTimeMs: number | null} | null = null;
   try {
    const stamp = context?.getOutputTimestamp?.();
    if (stamp) outputTimestamp = {
     contextTimeSeconds: Number.isFinite(stamp.contextTime) ? stamp.contextTime! : null,
     performanceTimeMs: Number.isFinite(stamp.performanceTime) ? stamp.performanceTime! : null,
    };
   } catch { /* Some output backends do not supply a timestamp. */ }
   const result = {volume: audio.interfaceVolume, contextState: context?.state ?? 'uninitialized', performanceNowMs,
    currentTimeSeconds, stalledInterfaceClockSeconds, outputTimestamp, baseLatencySeconds: context?.baseLatency ?? null,
    outputLatencySeconds: context?.outputLatency ?? null, cueCalls,
    oscillators: samples.length, endedAssignments: 0, endedCalls: 0, sourcesAlive: 0, listenersAlive: 0, endedSourcesWithListener: 0};
   for (const sample of samples) {
    const source = sample.source.deref();
    const listener = sample.listener?.deref();
    result.endedAssignments += sample.setterCalls;
    result.endedCalls += sample.endedCalls;
    if (source) result.sourcesAlive++;
    if (listener) result.listenersAlive++;
    if (sample.endedCalls && source && listener && ended.get!.call(source) === listener) result.endedSourcesWithListener++;
   }
   return result;
  },
  restore() {
   audio.interfaceVolume = volume;
   if (ownCue) Object.defineProperty(audio, 'interfaceCue', ownCue);
   else Reflect.deleteProperty(audio, 'interfaceCue');
   Object.defineProperty(AudioScheduledSourceNode.prototype, 'onended', ended);
   Object.defineProperty(BaseAudioContext.prototype, 'createOscillator', oscillator);
   delete g.__qaFleetAudio;
  },
 };
 return volume;
}

/** Trace ordinary DOM clicks on a warmed formal title. No saved mix is changed. */
export async function probeFleetAudio(page: Page, {visits = 4, expectedBuild}: {visits?: number; expectedBuild?: string} = {}) {
 assert.ok(Number.isInteger(visits) && visits >= 4 && visits <= 8);
 const build = await page.evaluate(() => document.querySelector('meta[name="sc2-app-build"]')?.getAttribute('content'));
 assert.ok(build && /^[a-f0-9]{12,64}$/.test(build) && (!expectedBuild || build.startsWith(expectedBuild)), `Unexpected build ${build}`);
 await waitFleet(page, false);
 const cdp = await page.context().newCDPSession(page);
 const groups = [];
 let installed = false;
 async function capture() {
  const dom = await cdp.send('Memory.getDOMCounters');
  const audio = await page.evaluate(() => (window as any).__qaFleetAudio.snapshot());
  return {dom, audio};
 }
 try {
  const originalVolume = await page.evaluate(installFleetAudioProbe);
  installed = true;
  await cdp.send('HeapProfiler.collectGarbage');
  for (const mode of ['sound-on', 'interface-muted', 'sound-restored']) {
   await page.evaluate(muted => (window as any).__qaFleetAudio.begin(muted), mode === 'interface-muted');
   const baseline = await capture();
   for (let n = 0; n < visits; n++) {
    await visitFleet(page, cdp, 'dom');
    await delay(60);
   }
   await delay(1250);
   const afterIdle = await capture();
   await delay(80); // WeakRef dereference is protected until the preceding JS job ends.
   await cdp.send('HeapProfiler.collectGarbage');
   await delay(200);
   await cdp.send('HeapProfiler.collectGarbage');
   const afterGC = await capture();
   groups.push({mode, baseline, afterIdle, afterGC,
    postGCListenerDelta: afterGC.dom.jsEventListeners - baseline.dom.jsEventListeners});
  }
  return {build, visits, originalVolume, groups};
 } finally {
  try {if (installed) await page.evaluate(() => (window as any).__qaFleetAudio?.restore());}
  finally {await cdp.detach();}
 }
}

/** Compare the loaded build's click method against the original synthesis. */
export async function probeFleetCuePcm(page: Page) {
 return page.evaluate(async () => {
  const build = document.querySelector('meta[name="sc2-app-build"]')?.getAttribute('content');
  const method = (window as typeof window & {qaReady?: {audio?: AudioEffects}}).qaReady?.audio?.interfaceCue;
  if (!build || !/^[a-f0-9]{12,64}$/.test(build) || typeof method !== 'function') {
   throw Error('Click PCM probe needs a formal build with qaReady.audio');
  }
  const sampleRate = 48_000, frames = 5_760, channels = 1, stopFrame = 3_600, tolerance = 1e-7;
  const pcm = {
   resume() {return Promise.resolve();},
   original(context: OfflineAudioContext, output: GainNode) {
    const tone = context.createOscillator(), gain = context.createGain(), at = context.currentTime;
    tone.type = 'sine';
    tone.frequency.setValueAtTime(620, at);
    tone.frequency.exponentialRampToValueAtTime(780, at + .045);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(.035, at + .005);
    gain.gain.exponentialRampToValueAtTime(.0001, at + .07);
    tone.connect(gain).connect(output);
    tone.start(at);
    tone.stop(at + .075);
   },
   async render(clicks: number, useInstalled: boolean) {
    const context = new OfflineAudioContext(channels, frames, sampleRate);
    const master = context.createGain(), output = context.createGain();
    master.gain.value = 1; output.gain.value = .25;
    output.connect(master).connect(context.destination);
    if (useInstalled) {
     // The online method calls resume before scheduling. Only this offline
     // instance uses a stub. startRendering drives the real offline clock.
     Object.defineProperty(context, 'resume', {value: pcm.resume});
     const receiver = {context, masterVolume: 1, interfaceVolume: .25,
      output(channel: string) {if (channel !== 'interface') throw Error('Unexpected click bus ' + channel); return output;}};
     for (let n = 0; n < clicks; n++) Reflect.apply(method, receiver, []);
    } else {
     for (let n = 0; n < clicks; n++) pcm.original(context, output);
    }
    return await context.startRendering();
   },
   measure(buffer: AudioBuffer) {
    const samples = buffer.getChannelData(0);
    let nonzero = 0, peak = 0, power = 0, tailPeak = 0, invalid = 0;
    for (let i = 0; i < samples.length; i++) {
     const value = samples[i];
     if (!Number.isFinite(value)) {invalid++; continue;}
     if (value !== 0) nonzero++;
     const magnitude = Math.abs(value);
     peak = Math.max(peak, magnitude);
     power += value * value;
     if (i >= stopFrame) tailPeak = Math.max(tailPeak, magnitude);
    }
    return {frames: buffer.length, channels: buffer.numberOfChannels, sampleRate: buffer.sampleRate,
     nonzero, peak, rms: Math.sqrt(power / samples.length), tailPeak, invalid};
   },
   maxDifference(left: Float32Array, right: Float32Array, scale = 1) {
    if (left.length !== right.length) return null;
    let maximum = 0;
    for (let i = 0; i < left.length; i++) maximum = Math.max(maximum, Math.abs(left[i] - right[i] * scale));
    return Number.isFinite(maximum) ? maximum : null;
   },
  };
  const oldSingle = await pcm.render(1, false), installedSingle = await pcm.render(1, true);
  const oldOverlap = await pcm.render(2, false), installedOverlap = await pcm.render(2, true);
  const cases = [[oldSingle, installedSingle], [oldOverlap, installedOverlap]].map(([old, installed], i) => ({
   simultaneousClicks: i + 1, reference: pcm.measure(old), installed: pcm.measure(installed),
   maxAbsDifference: pcm.maxDifference(installed.getChannelData(0), old.getChannelData(0)),
  }));
  const overlap = {
   referenceVsTwiceSingle: pcm.maxDifference(oldOverlap.getChannelData(0), oldSingle.getChannelData(0), 2),
   installedVsTwiceSingle: pcm.maxDifference(installedOverlap.getChannelData(0), installedSingle.getChannelData(0), 2),
  };
  const measurements = cases.flatMap(result => [result.reference, result.installed]);
  const checks = {
   shape: measurements.every(m => m.frames === frames && m.channels === channels && m.sampleRate === sampleRate),
   nonzeroFinite: measurements.every(m => m.nonzero > 0 && m.invalid === 0),
   silentTail: measurements.every(m => m.tailPeak <= tolerance),
   sameWaveform: cases.every(result => result.maxAbsDifference !== null && result.maxAbsDifference <= tolerance),
   additiveOverlap: Object.values(overlap).every(delta => delta !== null && delta <= tolerance),
  };
  return {build, sampleRate, frames, channels, stopFrame, tolerance, cases, overlap, checks,
   passed: Object.values(checks).every(Boolean)};
 });
}
