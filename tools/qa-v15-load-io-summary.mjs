// node tools/qa-v15-load-io-summary.mjs <main-load-io.json> [<compact-load-io.json>]
import fs from 'node:fs/promises';
import path from 'node:path';

function merge(ranges) {
  const result = [];
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const previous = result.at(-1);
    if (previous && start <= previous[1]) previous[1] = Math.max(previous[1], end);
    else if (end > start) result.push([start, end]);
  }
  return result;
}

function overlap(left, right) {
  const a = merge(left), b = merge(right), result = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const start = Math.max(a[i][0], b[j][0]), end = Math.min(a[i][1], b[j][1]);
    if (end > start) result.push([start, end]);
    if (a[i][1] <= b[j][1]) i++;
    else j++;
  }
  return result;
}

const ms = ranges => Math.round(merge(ranges).reduce((sum, [start, end]) => sum + end - start, 0));

function allActiveWaiting(verified, cache) {
  const events = [];
  for (const [rows, field] of [[verified, 'verified'], [cache, 'cache']]) {
    for (const {start, end, detail} of rows) events.push({at: start, detail, field, delta: 1}, {at: end, detail, field, delta: -1});
  }
  events.sort((a, b) => a.at - b.at);
  const sizes = new Map(), result = [];
  for (let i = 0; i < events.length; i++) {
    const {at, detail, field, delta} = events[i];
    const row = sizes.get(detail) ?? {verified: 0, cache: 0};
    row[field] += delta;
    if (row.verified || row.cache) sizes.set(detail, row);
    else sizes.delete(detail);
    const next = events[i + 1]?.at;
    if (next > at) {
      const active = [...sizes.values()].filter(count => count.verified > 0);
      if (active.length && active.every(count => count.cache > 0)) result.push([at, next]);
    }
  }
  return result;
}

function summarize({io, ...run}, summaries) {
  const raw = io.intervals.filter(row => row.phase === 'load' && row.end !== null);
  const firstMeasured = Math.min(...raw.map(row => row.start));
  const longTasks = overlap((io.longTasks ?? []).map(({start, end}) => [start, end]), [[firstMeasured, io.shopAt]]);
  const choose = (...labels) => raw.filter(row => labels.includes(row.label));
  const spans = (...labels) => choose(...labels).map(({start, end}) => [start, end]);
  const transport = spans('assetHeaders', 'assetBody');
  const storage = spans('cache.get', 'cache.put', 'cache.remove');
  const presentation = spans('compilePresentation', 'warmPresentationBatches');
  const blocked = overlap(spans('prepareFiles'), allActiveWaiting(choose('verified'), choose('cache.get', 'cache.put', 'cache.remove')));
  const nativeWrites = new Map(choose('Cache.put').filter(row => row.result === 'ok').map(row => [row.detail, row]));
  const postWrite = choose('cache.put').flatMap(row => {
    const inner = nativeWrites.get(row.detail);
    return inner && inner.start >= row.start && inner.end <= row.end ? [[inner.end, row.end]] : [];
  });
  const errors = new Map();
  for (const {label, phase, result} of io.intervals) if (result?.name) {
    const key = JSON.stringify([phase, label, result.name, result.message]);
    errors.set(key, (errors.get(key) ?? 0) + 1);
  }
  const battle = summaries.find(row => row.label === run.label.replace(/-io$/, '-battle'));
  const load = summaries.find(row => row.label === run.label.replace(/-io$/, '-load'));
  const prior = run.packBefore, next = run.packAtShop;
  const packFields = ['bundleBodyBytes', 'networkTransferBytes', 'transferSamples', 'logicalBytes', 'gzipInputBytes', 'gzipOutputBytes', 'gzipMs', 'downloads', 'diskBytes'];
  const pack = prior && next ? Object.fromEntries(packFields.map(key => [key, [prior[key], next[key]]])) : null;
  return {label: run.label, timingsMs: {loadToShop: run.loadToShopMs, shopToClick: run.shopToClickMs,
    clickToFirstFrame: run.clickToFirstFrameMs, clickToFirstHit: run.clickToFirstHitMs,
    archiveToFirstFrame: run.archiveToFirstFrameMs, archiveToFirstHit: run.archiveToFirstHitMs},
    stages: load?.stages.filter(row => row.kind === 'load').map(({ms, phase, label}) => [ms, phase, label]),
    frames: battle && {p95: battle.p95, p99: battle.p99, longest: battle.slowest, long50: battle.long50,
      long100: battle.long100, samples: battle.samples},
    resources: io.metrics, warnings: [io.warningBefore, io.warningAfter],
    rawErrorCounts: [...errors].map(([key, n]) => [...JSON.parse(key), n]),
    timeMs: {prepareFiles: ms(spans('prepareFiles')), transport: ms(transport), storage: ms(storage),
      anyTrackedIO: ms([...storage, ...transport]),
      storageAndTransport: ms(overlap(storage, transport)), presentation: ms(presentation),
      storageAndPresentation: ms(overlap(storage, presentation)),
      allTrackedHashesInStorageInsidePrepare: ms(blocked),
      allTrackedHashesInStorageAndNoMeasuredPresentation: ms(blocked) - ms(overlap(blocked, presentation)),
      postWrite: ms(postWrite), allTrackedHashesInStorageAndPostWrite: ms(overlap(blocked, postWrite)),
      longTaskCoverageDuringObservedLoad: ms(longTasks),
      longestClippedLongTaskDuringObservedLoad: Math.round(Math.max(0, ...longTasks.map(([start, end]) => end - start)))},
    methods: io.results, startup: io.startup, pack, storageChanges: [run.storageBefore, run.storageAfterBattle],
    summarizeMs: io.summarizeMs, consoleMessages: run.consoleMessages};
}

async function restoredColdFailures(file, data, runs) {
  const cold = runs.find(row => row.label === 'protoss-cold-io')?.io.intervals;
  const restarted = runs.find(row => row.label === 'protoss-restarted-io')?.io.intervals;
  if (!cold || !restarted || data.edition !== 'main') return null;
  const meta = JSON.parse(await fs.readFile(path.join(path.dirname(file), 'identities.json'), 'utf8'));
  const root = meta.identities.find(row => row.edition === 'main').root;
  const manifest = JSON.parse(await fs.readFile(path.join(root, data.release.manifest), 'utf8'));
  const sizes = new Map(Object.values(manifest.assets).map(row => [row.sha256, row.bytes]));
  const pick = (rows, label, phase, result) => new Set(rows.filter(row =>
    row.label === label && row.phase === phase && row.result === result).map(row => row.detail));
  const failed = pick(cold, 'cache.put', 'load', 'false');
  const startup = pick(restarted, 'Cache.put', 'startup', 'ok');
  const loadWrites = pick(restarted, 'Cache.put', 'load', 'ok');
  const loadMiss = pick(restarted, 'cache.get', 'load', 'miss');
  const stats = rows => ({hashes: rows.length, bytes: rows.reduce((n, sha) => n + (sizes.get(sha) ?? 0), 0)});
  return {coldFalse: stats([...failed]), startupRewritten: stats([...failed].filter(sha => startup.has(sha))),
    loadMissAndRewritten: stats([...failed].filter(sha => loadWrites.has(sha) && loadMiss.has(sha))),
    noRewriteObserved: stats([...failed].filter(sha => !startup.has(sha) && !loadWrites.has(sha)))};
}

for (const file of process.argv.slice(2)) {
  const data = JSON.parse(await fs.readFile(file, 'utf8'));
  const runs = data.summaries.filter(row => row.label.endsWith('-io') && row.io?.intervals);
  const results = runs.map(row => summarize(row, data.summaries));
  console.log(JSON.stringify({edition: data.edition, app: data.release.appBuildId, results,
    coldFailureIdentityReuse: await restoredColdFailures(file, data, runs),
    errors: data.summaries.filter(row => row.label === 'failure').map(row => ({error: row.error, state: row.state})),
    exited: data.summaries.filter(row => row.label.endsWith('-chrome-exited')).length}, null, 2));
}
