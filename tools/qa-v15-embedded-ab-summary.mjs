import assert from 'node:assert/strict';

export const witnessTicks = [1, 120, 240, 360, 480];
export const windowMs = 8000;
export const memoryMs = 4000;

function frameWindows(route, windows) {
  assert.ok(Number.isFinite(route.firstFrame));
  const gaps = route.frames.slice(1).map((row, i) => ({at: row.at - route.firstFrame,
    gap: row.at - route.frames[i].at, backlog: row.backlog}));
  return windows.map(([from, until]) => {
    const rows = gaps.filter(row => row.at > from && row.at <= until);
    const ordered = rows.map(row => row.gap).sort((a, b) => a - b);
    const q = p => ordered[Math.ceil(p * ordered.length) - 1] ?? null;
    // A stall can span the end of a segment. Attribute its overlap separately.
    const longestObservedGapOverlap = Math.max(0, ...gaps.map(row => Math.max(0, Math.min(row.at, until) - Math.max(row.at - row.gap, from))));
    return {from, until, frameIntervals: rows.length, p95: q(.95), p99: q(.99), worst: ordered.at(-1) ?? null,
      over50: ordered.filter(ms => ms > 50).length, backlogPeak: rows.length ? Math.max(...rows.map(row => row.backlog)) : null,
      longestObservedGapOverlap, covered: (route.frames.at(-1)?.at ?? 0) >= route.firstFrame + until};
  });
}

export const frameSegments = route => frameWindows(route, [[0, 2000], [2000, 4000], [4000, 6000], [6000, windowMs]]);
export const firstEightSecondFrames = route => frameWindows(route, [[0, windowMs]])[0];

const delta = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? b - a : null;
export function sampleCadence(samples, {start, end}) {
  const actual = samples.filter(sample => sample.at >= start && sample.at <= end && sample.valid);
  const times = [start, ...actual.map(row => row.at).sort((a, b) => a - b), end];
  const maxGapMs = Math.max(0, ...times.slice(1).map((at, i) => at - times[i]));
  return {successfulSamples: actual.length, maxGapMs, withinEightSeconds: maxGapMs <= windowMs};
}

export function summarizePair(first, second) {
  const [a, b] = first.arm === 'A' ? [first, second] : [second, first];
  assert.equal(a.arm, 'A');
  assert.ok(['B', 'C'].includes(b.arm));
  const arm = b.arm;
  assert.equal(a.fixture, b.fixture);
  assert.equal(a.origin, b.origin);
  assert.deepEqual(a.gpu, b.gpu);
  assert.deepEqual(a.cold.shop.resolution, b.cold.shop.resolution);
  assert.deepEqual(a.cold.shop.combatDetail, b.cold.shop.combatDetail);
  assert.deepEqual(a.cold.shop.animation, b.cold.shop.animation);
  assert.equal(Boolean(a.witness), Boolean(b.witness));
  const marks = a.witness ? witnessTicks.map(tick => {
    const control = a.witness.frames.find(row => row.tick === tick), candidate = b.witness.frames.find(row => row.tick === tick);
    if (!control || !candidate) return {tick, comparable: false};
    const sameSize = control.width === candidate.width && control.height === candidate.height;
    const sameCamera = JSON.stringify(control.camera) === JSON.stringify(candidate.camera);
    return {tick, comparable: sameSize && sameCamera, sameSize, sameCamera, sameState: control.state === candidate.state,
      sameRGBA: control.rgba === candidate.rgba, A: control.file, [arm]: candidate.file};
  }) : null;
  const differences = Object.fromEntries(['readyMs', 'toFirstFrameMs', 'toFirstHitMs', 'fromConfirmToFirstFrameMs', 'fromConfirmToFirstHitMs']
    .map(key => [key, delta(a.cold[key], b.cold[key])]));
  const memoryDifferences = Object.fromEntries(['title', 'shop', 'battle', 'returned', 'retired8s', 'witness-shop']
    .map(key => {
      const control = a.memory.find(row => row.label === key && row.valid), candidate = b.memory.find(row => row.label === key && row.valid);
      const roles = {};
      for (const role of ['renderer', 'GPU', 'browser']) roles[role] = delta(control?.byType[role.toLowerCase()]?.privateBytes,
        candidate?.byType[role.toLowerCase()]?.privateBytes);
      return [key, {privateBytes: delta(control?.privateBytes, candidate?.privateBytes), workingSet: delta(control?.workingSet, candidate?.workingSet), roles}];
    }));
  const uploadsBetween = (before, after) => Object.fromEntries(Object.entries(after.uploads).map(([method, counts]) => [method,
    Object.fromEntries(Object.entries(counts).map(([count, value]) => [count, value - before.uploads[method][count]]))]));
  const prepCounters = row => ({
    nativeDecodes: row.cold.shop.bitmap.succeeded - row.title.bitmap.succeeded,
    nativeFailures: row.cold.shop.bitmap.failed - row.title.bitmap.failed,
    embeddedSuccessful: row.cold.shop.parser.succeeded - row.title.parser.succeeded,
    embeddedFailed: row.cold.shop.parser.failed - row.title.parser.failed,
    embeddedUniqueSources: row.cold.shop.parser.uniqueSources - row.title.parser.uniqueSources,
    embeddedCrossParserReuse: row.cold.shop.parser.crossParserReuse - row.title.parser.crossParserReuse,
    embeddedUniqueImages: delta(row.title.parser.uniqueImages, row.cold.shop.parser.uniqueImages),
    embeddedCrossParserBitmapReuse: delta(row.title.parser.crossParserBitmapReuse, row.cold.shop.parser.crossParserBitmapReuse),
    uploads: uploadsBetween(row.title, row.cold.shop),
    departureUploads: row.cold.battle ? uploadsBetween(row.cold.shop, row.cold.battle) : null,
    frontUploads: row.cold.frontUploads ?? null,
    gpuTextureObjects: [row.cold.shop.textureObjects ?? null, row.cold.battle?.textureObjects ?? null, row.retired?.textureObjects ?? null],
  });
  const A = prepCounters(a), B = prepCounters(b);
  return {order: [first.arm, second.arm], fixture: a.fixture, origin: a.origin, gpu: a.gpu,
    coldDifferenceCandidateMinusControl: differences, memoryDifferenceCandidateMinusControl: memoryDifferences,
    frames: {A: a.cold.segments, [arm]: b.cold.segments},
    firstEightSecondFrames: {A: a.cold.firstEight ?? null, [arm]: b.cold.firstEight ?? null}, exactTickWitness: marks,
    sameStateAtAllTicks: marks ? marks.every(row => row.sameState === true) : null,
    samePixelsAtAllTicks: marks ? marks.every(row => row.comparable && row.sameRGBA) : null,
    counters: {A, [arm]: B},
    evidence: {fullEightSecondWindows: [a, b].every(row => row.cold.segments.every(segment => segment.covered)),
      memoryCadence: {A: a.cadence, [arm]: b.cadence},
      candidateReuseObserved: arm === 'C' ? B.embeddedCrossParserBitmapReuse > A.embeddedCrossParserBitmapReuse : B.embeddedCrossParserReuse > A.embeddedCrossParserReuse,
      candidateDecodeReductionObserved: B.nativeDecodes < A.nativeDecodes && (arm === 'C' ?
        B.embeddedUniqueImages < A.embeddedUniqueImages : B.embeddedUniqueSources < A.embeddedUniqueSources),
      candidateSourceCountPreserved: arm === 'C' ? B.embeddedUniqueSources === A.embeddedUniqueSources : null,
      loadFailureFree: [A, B].every(row => row.embeddedFailed === 0 && row.nativeFailures === 0)}};
}
