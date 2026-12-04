// node --import tsx tools/qa-v15-load-io-run.mjs --check <formal-root> <main|compact>
// node --import tsx tools/qa-v15-load-io-run.mjs --run <main-root> <compact-root>
// node --import tsx tools/qa-v15-load-io-run.mjs --cpu <main-root>
// node --import tsx tools/qa-v15-load-io-run.mjs --initial-ab <main-root>
// node --import tsx tools/qa-v15-load-io-run.mjs --initial-evidence <main-control-root> <main-source-candidate-root>
// node --import tsx tools/qa-v15-load-io-run.mjs --initial-cancel <main-source-candidate-root>
// node --import tsx tools/qa-v15-load-io-run.mjs --initial-product-ab|--initial-product-ba <main-control-root> <main-source-candidate-root>
// Run only after the machine has been handed over for serial formal sampling.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import path from 'node:path';
import {compareInitialCoverage} from './qa-v15-initial-warm-coverage.mjs';
import {scoreInitialPair} from './qa-v15-initial-warm-ab.mjs';

const driver = new URL('./qa-v15-formal-baseline.mts', import.meta.url);
const source = await fs.readFile(driver, 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');

function patchOnce(code, from, to) {
  const first = code.indexOf(from);
  assert.ok(first >= 0 && code.indexOf(from, first + from.length) < 0,
    'Shared QA driver changed around ' + JSON.stringify(from.slice(0, 75)));
  return code.slice(0, first) + to + code.slice(first + from.length);
}

const patched = stripTypeScriptTypes([
  ["const [rootArg, edition, selection", "import {installLoadIO} from './qa-v15-load-io.mjs';\nimport {runLoadIORoute} from './qa-v15-load-io-route.mjs';\nconst [rootArg, edition, selection"],
  ['await fs.mkdir(out, {recursive: true});', "if (selection !== 'load-io-check') await fs.mkdir(out, {recursive: true});"],
  ["'fixed-route-cold', 'fixtures'", "'fixed-route-cold', 'fixtures', 'load-io-check'"],
  ['summaries.push(row);', "summaries.push(row);\n if (selection === 'load-io') return Promise.resolve();"],
  ['async function load(page: Page, f: Awaited<ReturnType<typeof archive>>, label: string) {',
   'async function load(page: Page, f: Awaited<ReturnType<typeof archive>>, label: string, beforePicker?: () => Promise<void>) {'],
  [" const start = performance.now();\n await picker.setFiles", " await beforePicker?.();\n const start = performance.now();\n await picker.setFiles"],
  [' const loadMs = elapsed(start);', ` if (selection === 'load-io') await action(page, 'skip').waitFor({state: 'visible'});
 const loadMs = elapsed(start);`],
  ['const shop = await page.evaluate(() => ({at:performance.now(),stages:(window as any).qaStages.slice()}));',
   `const shop = await page.evaluate(() => {
  const g = window as any, at = performance.now();
  g.qaMarkLoadIOShop?.();
  return {at, stages: g.qaStages.slice()};
 });`],
  [" await page.goto(server.url, {waitUntil: 'domcontentloaded'});", ` if (selection === 'load-io' && !process.env.SC2_V15_LOAD_IO_PRODUCT) await page.addInitScript({content:
  'globalThis.__name=(value)=>value;(' + installLoadIO.toString() + ')(' +
  JSON.stringify({fromNavigation:true,postShopLongTasks:process.env.SC2_V15_LOAD_IO_INITIAL_AB==='1'}) + ');'});
 await page.goto(server.url, {waitUntil: 'domcontentloaded'});`],
  [" if (selection === 'load-detail') {", ` if (selection === 'load-io-check') console.log(JSON.stringify({fixture: sha(rebuildFixture('protoss'))}));
 if (selection === 'load-io') {
  await runLoadIORoute({open, load, archive, bindAssetStore, beginFrames, frames, action, record, out, edition, release,
   profileCPU: process.env.SC2_V15_LOAD_IO_CPU === '1', initialAB: process.env.SC2_V15_LOAD_IO_INITIAL_AB === '1',
   evidence: process.env.SC2_V15_LOAD_IO_COVERAGE, productArm: process.env.SC2_V15_LOAD_IO_PRODUCT,
   close: async () => {await context!.close(); context = undefined;}});
 }
 if (selection === 'load-detail') {`],
  ['} finally {await context?.close(); await server?.close();}', `} finally {
 try {await context?.close(); await server?.close();}
 finally {
  if (selection === 'load-io') {
   const start = performance.now();
   await fs.writeFile(path.join(out, edition + '-load-io.json'), JSON.stringify({edition, release, summaries}, null, 2), {flag: 'wx'});
   console.log(JSON.stringify({edition, writeAndSerializeMs: Math.round(performance.now() - start)}));
  }
 }
}`],
].reduce((code, [from, to]) => patchOnce(code, from, to), source));

async function releaseIdentity(location, edition) {
  const root = await fs.realpath(location);
  const sha = {};
  const read = async name => {
    assert.match(name, /^(?:assets\/)?[a-zA-Z0-9_.-]+$/);
    assert.ok(name !== '.' && name !== '..');
    const bytes = await fs.readFile(path.join(root, name));
    sha[name] = hash(bytes);
    return bytes.toString('utf8');
  };
  const release = JSON.parse(await read('web-release.json'));
  const html = await read('index.html');
  const manifest = JSON.parse(await read(release.manifest));
  assert.equal(release.manifest, 'asset-manifest.' + release.release + '.json');
  assert.equal(manifest.release, release.release);
  assert.equal(Boolean(release.packedWorker), edition === 'compact');
  const launchPath = html.match(/<script type="module"[^>]*src="\.\/([^"]+\.js)"/)?.[1];
  const launch = await read(launchPath);
  if (release.packedWorker) {
    await read(release.packedWorker);
    assert.equal(sha[release.packedWorker], release.packedWorkerSha256);
    const index = launch.match(/sites-pack-index\.[a-f0-9]{20}\.js/)?.[0];
    const entry = launch.match(/sc2-entry\.[a-f0-9]{16}\.js\.gz/)?.[0];
    await read(index);
    await read('assets/' + entry);
    assert.equal(sha['assets/' + entry], release.compressedEntrySha256);
  }
  return {edition, root, appBuildId: release.appBuildId, manifest: release.release, runSchema: release.runSchema, sha};
}

async function runDriver(identity, mode, output, experiment = null, evidence = null) {
  const url = new URL(driver);
  url.searchParams.set('read-io', evidence ?? identity.edition);
  const hooks = registerHooks({load(moduleUrl, context, nextLoad) {
    if (moduleUrl !== url.href) return nextLoad(moduleUrl, context);
    return {format: 'module', shortCircuit: true, source: patched};
  }});
  const original = process.argv;
  const savedOutput = process.env.SC2_V15_QA_OUTPUT;
  const muted = new Map(['SC2_V15_SCREEN_WARM', 'SC2_V15_TRACE_LOAD', 'SC2_V15_LOAD_IO_CPU', 'SC2_V15_LOAD_IO_INITIAL_AB',
    'SC2_V15_LOAD_IO_COVERAGE', 'SC2_V15_LOAD_IO_PRODUCT']
    .map(key => [key, process.env[key]]));
  for (const key of muted.keys()) delete process.env[key];
  if (experiment === '--cpu') process.env.SC2_V15_LOAD_IO_CPU = '1';
  if (experiment === '--initial-ab') process.env.SC2_V15_LOAD_IO_INITIAL_AB = '1';
  if (evidence) process.env[experiment?.startsWith('--initial-product-') ? 'SC2_V15_LOAD_IO_PRODUCT' : 'SC2_V15_LOAD_IO_COVERAGE'] = evidence;
  if (output) process.env.SC2_V15_QA_OUTPUT = output;
  process.argv = [original[0], original[1], identity.root, identity.edition, mode];
  try { await import(url.href); }
  finally {
    process.argv = original;
    for (const [key, value] of [...muted, ['SC2_V15_QA_OUTPUT', savedOutput]]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    hooks.deregister();
  }
}

const [mode, first, second, ...extra] = process.argv.slice(2);
const product = ['--initial-product-ab', '--initial-product-ba'].includes(mode);
assert.ok(first && !extra.length && (['--cpu', '--initial-ab', '--initial-cancel'].includes(mode) ? !second :
  second && (product || ['--check', '--run', '--initial-evidence'].includes(mode))),
  'Expected a recognized mode and the matching release roots');
if (mode === '--check') {
  assert.ok(['main', 'compact'].includes(second));
  const identity = await releaseIdentity(first, second);
  await runDriver(identity, 'load-io-check');
  console.log(JSON.stringify({driverSha256: hash(source), identity}, null, 2));
} else {
  const identities = [await releaseIdentity(first, 'main')];
  if (mode === '--run') identities.push(await releaseIdentity(second, 'compact'));
  if (mode === '--initial-evidence' || product) {
    const candidate = await releaseIdentity(second, 'main'), control = identities[0];
    assert.notEqual(candidate.appBuildId, control.appBuildId);
    assert.equal(candidate.manifest, control.manifest);
    const manifestFile = `asset-manifest.${control.manifest}.json`;
    assert.equal(candidate.sha[manifestFile], control.sha[manifestFile]);
    assert.equal(candidate.runSchema, control.runSchema);
    identities.push(candidate);
  }
  const prefix = mode.startsWith('--initial-') ? `v15-${mode.slice(2)}-` : 'v15-load-io-';
  const output = path.resolve('reports/local/' + prefix + randomUUID());
  await fs.mkdir(output);
  console.log(output);
  const tools = await Promise.all(['qa-v15-load-io-run.mjs', 'qa-v15-load-io-route.mjs', 'qa-v15-load-io.mjs', 'qa-v15-load-cpu.mjs',
    'qa-v15-initial-prewarm-batches.mjs', 'qa-v15-initial-warm-ab.mjs', 'qa-v15-initial-warm-coverage.mjs', 'qa-release-server.mjs']
    .map(async name => [name, hash(await fs.readFile(new URL(name, import.meta.url)))]));
  await fs.writeFile(path.join(output, 'identities.json'), JSON.stringify({driverSha256: hash(source),
    tools: Object.fromEntries(tools), mode, identities}, null, 2), {flag: 'wx'});
  const evidenceRows = [];
  const trials = identities.map((identity, index) => ({identity, arm: mode === '--initial-evidence' || product ?
    (index === 0 ? 'control' : 'candidate') : mode === '--initial-cancel' ? 'cancel' : null}));
  if (mode === '--initial-product-ba') trials.reverse();
  for (const {identity, arm} of trials) {
    assert.deepEqual(await releaseIdentity(identity.root, identity.edition), identity);
    const armOutput = arm ? path.join(output, arm) : output;
    await runDriver(identity, 'load-io', armOutput, mode, arm);
    assert.deepEqual(await releaseIdentity(identity.root, identity.edition), identity, 'Formal entry changed during sampling');
    if (arm && arm !== 'cancel') {
      const rows = JSON.parse(await fs.readFile(path.join(armOutput, 'main-load-io.json'), 'utf8')).summaries;
      const saved = rows.find(row => row.label === (product ? 'initial-product-timing' : 'initial-source-evidence'));
      assert.ok(saved, 'Source candidate evidence missing');
      evidenceRows.push(saved);
    }
  }
  if (product) {
    const control = evidenceRows.find(row => row.role === 'control');
    const candidate = evidenceRows.find(row => row.role === 'candidate');
    assert.ok(control && candidate);
    assert.equal(candidate.fixture, control.fixture);
    assert.equal(candidate.firstTick, control.firstTick);
    const {gates, verdict, reason, ceiling} = scoreInitialPair(control.measured, candidate.measured);
    const timing = {order: trials.map(row => row.arm), control: control.measured, candidate: candidate.measured, gates,
      verdict: verdict === 'advance-to-coverage' ? 'compiled-timing-screen-passed' : verdict, reason, ceiling};
    await fs.writeFile(path.join(output, 'product-timing.json'), JSON.stringify(timing, null, 2), {flag: 'wx'});
    console.log(JSON.stringify(timing));
  } else if (evidenceRows.length) {
    const [control, candidate] = evidenceRows;
    assert.equal(candidate.fixture, control.fixture);
    const coverage = compareInitialCoverage(control.coverage, candidate.coverage);
    const a = control.frame.captures[0], b = candidate.frame.captures[0];
    const comparable = !!(a && b && a.tick === b.tick && a.width === b.width && a.height === b.height);
    const frame = {comparable, controlMissed: control.frame.missed, candidateMissed: candidate.frame.missed,
      tick: comparable ? a.tick : null, sameWorld: comparable ? a.world === b.world : null,
      samePixels: comparable ? a.pixels === b.pixels : null, sameInterpolation: comparable ? a.alpha === b.alpha : null};
    await fs.writeFile(path.join(output, 'coverage.json'), JSON.stringify({coverage, frame}, null, 2), {flag: 'wx'});
    console.log(JSON.stringify({complete: coverage.complete, subjectsEqual: coverage.subjectsEqual,
      missing: coverage.onlyControl.length, added: coverage.onlyCandidate.length, changed: coverage.changed.length, frame}));
  }
}
