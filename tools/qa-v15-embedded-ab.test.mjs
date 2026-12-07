import assert from 'node:assert/strict';
import test from 'node:test';
import {installBitmapProbe, installParserProbe, loaderName} from './qa-v15-embedded-ab-probe.mjs';
import {firstEightSecondFrames, frameSegments, sampleCadence, summarizePair, witnessTicks} from './qa-v15-embedded-ab-summary.mjs';

test('release constructor binding accepts minified new with or without empty parentheses', () => {
  for (const ctor of ['new g$', 'new g$()']) assert.equal(loaderName(`let a=${ctor},s=zK(\`model.\`+i);if(!s)throw Error(\`missing original model\`);`), 'g$');
  assert.equal(loaderName('let a=new g$,s=zK(x);if(!s)throw Error("different route");'), undefined);
});

test('parser counters distinguish repeating slots, cross-model sources, external inputs and failures', async t => {
  const previous = globalThis.qaEmbeddedParser;
  t.after(() => {if (previous === undefined) delete globalThis.qaEmbeddedParser; else globalThis.qaEmbeddedParser = previous;});
  class Loader {
    plugins = new Set();
    register(value) {this.plugins.add(value);}
    unregister(value) {this.plugins.delete(value);}
    parse(_data, parser) {for (const plugin of this.plugins) plugin(parser);}
  }
  installParserProbe(Loader);
  const source = {}, image = {width: 8, height: 8}, bitmap = {isImageBitmapLoader: true};
  const loader = new Loader(), fake = () => ({json: {images: [{bufferView: 0}, {uri: 'outside'}, {bufferView: 1}]},
    loadImageSource: async index => {if (index === 2) throw Error('decoder failed'); return {source, image};}});
  const a = fake(), b = fake();
  loader.parse(new ArrayBuffer(0), a);
  loader.parse(new ArrayBuffer(0), b);
  assert.equal(loader.plugins.size, 0);
  for (const [parser, i, decoder] of [[a, 0, bitmap], [a, 0, bitmap], [b, 0, bitmap], [b, 1, bitmap], [b, 0, {}]]) {
    await parser.loadImageSource(i, decoder);
  }
  await assert.rejects(b.loadImageSource(2, bitmap), /decoder failed/);
  assert.deepEqual(globalThis.qaEmbeddedParser(), {parsers: 2, requests: 4, succeeded: 3, failed: 1,
    uniqueSources: 1, uniqueImages: 1, sameParserReuse: 1, crossParserReuse: 1, crossParserBitmapReuse: 1, pixels: 64});
  const third = fake();
  third.loadImageSource = async () => ({source: {}, image});
  loader.parse(new ArrayBuffer(0), third);
  await third.loadImageSource(0, bitmap);
  assert.equal(globalThis.qaEmbeddedParser().uniqueSources, 2);
  assert.equal(globalThis.qaEmbeddedParser().crossParserReuse, 1);
  assert.equal(globalThis.qaEmbeddedParser().crossParserBitmapReuse, 2);
});

test('native decode success, async failure and synchronous failure stay distinguishable', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'createImageBitmap', original);
    else delete globalThis.createImageBitmap;
    delete globalThis.qaEmbeddedBitmap;
  });
  globalThis.createImageBitmap = arg => {
    if (arg === 'fail-sync') throw Error('sync');
    if (arg === 'fail-async') return Promise.reject(Error('async'));
    return Promise.resolve({width: 8, height: 4});
  };
  installBitmapProbe();
  await globalThis.createImageBitmap('ok');
  await assert.rejects(globalThis.createImageBitmap('fail-async'), /async/);
  assert.throws(() => globalThis.createImageBitmap('fail-sync'), /sync/);
  assert.deepEqual(globalThis.qaEmbeddedBitmap(), {requests: 3, succeeded: 1, failed: 2, pixels: 32});
});

test('battle intervals partition eight seconds without hiding a stall crossing several intervals', () => {
  const route = {firstFrame: 1000, frames: [1000, 2000, 2990, 6010, 8000, 9010].map((at, tick) => ({at, tick, backlog: tick}))};
  const segments = frameSegments(route);
  assert.deepEqual(segments.map(row => row.covered), [true, true, true, true]);
  assert.deepEqual(segments.map(row => row.longestObservedGapOverlap), [1000, 2000, 1010, 1000]);
  assert.equal(segments[1].frameIntervals, 0);
  assert.equal(segments[1].p95, null);
  assert.equal(segments[2].worst, 3020);
  assert.deepEqual(firstEightSecondFrames(route), {from: 0, until: 8000, frameIntervals: 4,
    p95: 3020, p99: 3020, worst: 3020, over50: 4, backlogPeak: 4, longestObservedGapOverlap: 3020, covered: true});
});

test('cadence identifies gaps when a process sample misses a role', () => {
  const points = [{at: 100, valid: true}, {at: 4100, valid: false}, {at: 8200, valid: true}];
  assert.deepEqual(sampleCadence(points, {start: 0, end: 10000}), {successfulSamples: 2, maxGapMs: 8100, withinEightSeconds: false});
});

test('AB and BA keep candidate-minus-control direction and reject incomplete same-tick evidence', () => {
  const base = {bitmap: {succeeded: 0, failed: 0}, parser: {succeeded: 0, failed: 0, uniqueSources: 0, crossParserReuse: 0}, uploads: {}};
  function arm(id, readyMs, decodes, reuse) {
    const shop = {...base, bitmap: {...base.bitmap, succeeded: decodes}, parser: {...base.parser, succeeded: 15,
      uniqueSources: decodes, crossParserReuse: reuse}};
    const frames = witnessTicks.map(tick => ({tick, width: 1280, height: 800, rgba: 'pixels', state: 'state', camera: []}));
    return {arm: id, fixture: 'same', origin: 'http://127.0.0.1:1234', gpu: 'same', title: base,
      cold: {readyMs, shop, segments: [{covered: true}]}, witness: {frames}, memory: []};
  }
  const a = arm('A', 100, 14, 0), b = arm('B', 90, 10, 4);
  for (const order of [[a, b], [b, a]]) {
    const summary = summarizePair(...order);
    assert.deepEqual(summary.order, order.map(row => row.arm));
    assert.equal(summary.coldDifferenceCandidateMinusControl.readyMs, -10);
    assert.equal(summary.sameStateAtAllTicks, true);
    assert.equal(summary.samePixelsAtAllTicks, true);
    assert.equal(summary.evidence.candidateDecodeReductionObserved, true);
  }
  b.witness.frames[0].camera = [1, 2, 3];
  b.witness.frames.pop();
  assert.equal(summarizePair(a, b).samePixelsAtAllTicks, false);
  assert.equal(summarizePair(a, b).sameStateAtAllTicks, false);
  assert.throws(() => summarizePair(a, {...b, origin: 'http://127.0.0.1:5678'}));
  const light = summarizePair({...b, witness: null}, {...a, witness: null});
  assert.equal(light.sameStateAtAllTicks, null);
  assert.equal(light.samePixelsAtAllTicks, null);
  assert.equal(light.coldDifferenceCandidateMinusControl.readyMs, -10);
  assert.throws(() => summarizePair(a, {...b, witness: null}));
});

test('AC and CA detect bitmap reuse with the original Source count and unchanged transfers', () => {
  const title = {bitmap: {succeeded: 0, failed: 0}, parser: {succeeded: 0, failed: 0, uniqueSources: 0, uniqueImages: 0,
    crossParserReuse: 0, crossParserBitmapReuse: 0}, uploads: {createTexture: {calls: 0}, texSubImage2D: {calls: 0}}};
  function trial(arm, uniqueImages, crossParserBitmapReuse) {
    const shop = {...title, bitmap: {...title.bitmap, succeeded: uniqueImages},
      parser: {...title.parser, succeeded: 27, uniqueSources: 27, uniqueImages, crossParserBitmapReuse},
      uploads: {createTexture: {calls: 28}, texSubImage2D: {calls: 32}}, textureObjects: 28};
    const battle = {...shop, uploads: {createTexture: {calls: 31}, texSubImage2D: {calls: 34}}, textureObjects: 31};
    return {arm, fixture: 'same', origin: 'http://127.0.0.1:1234', gpu: 'same', title, memory: [],
      cold: {shop, battle, firstEight: {covered: true}, segments: [{covered: true}]}, witness: null};
  }
  const a = trial('A', 27, 0), c = trial('C', 21, 6);
  for (const order of [[a, c], [c, a]]) {
    const result = summarizePair(...order);
    assert.deepEqual(result.order, order.map(row => row.arm));
    assert.equal(result.evidence.candidateReuseObserved, true);
    assert.equal(result.evidence.candidateDecodeReductionObserved, true);
    assert.equal(result.evidence.candidateSourceCountPreserved, true);
    assert.deepEqual(result.counters.A.uploads, result.counters.C.uploads);
    assert.deepEqual(result.counters.C.departureUploads, {createTexture: {calls: 3}, texSubImage2D: {calls: 2}});
    assert.equal(result.firstEightSecondFrames.C.covered, true);
  }
});
