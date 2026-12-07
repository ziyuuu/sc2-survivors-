import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {createServer} from 'node:http';
import {stripTypeScriptTypes} from 'node:module';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {installBitmapProbe, installEmbeddedViewProbe, installParserProbe, loaderName} from './qa-v15-embedded-ab-probe.mjs';
import {firstEightSecondFrames, frameSegments, memoryMs, sampleCadence, summarizePair, windowMs, witnessTicks} from './qa-v15-embedded-ab-summary.mjs';
import {openWindowsMemorySampler} from './qa-v15-embedded-windows-memory.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const exec = promisify(execFile);
const sha = value => createHash('sha256').update(value).digest('hex');
const json = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const write = (file, value) => fs.writeFile(file, JSON.stringify(value, null, 2) + '\n', {flag: 'wx'});
const action = (page, name) => page.locator(`[data-action="${name}"]:visible:enabled`).first();
const frozenCommit = '4a197a409ef251bdcc2c9c24127ff25326ce0cd9';
const officialApp = '2f3f5819d403814759086fd82072f175e0e6ad781573a6090f9dbac0a9fb3f19';
const resourceRelease = '2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8';
const fixtureHash = 'e68d2a448a06dc289674b0980c06f4f2a5740bfb25e6b0405698c00e1abe3be2';

function section(source, start, end) {
  const begin = source.indexOf(start), finish = source.indexOf(end, begin + start.length);
  assert.ok(begin >= 0 && finish > begin, `${start} ... ${end}`);
  return source.slice(begin, finish);
}

async function frozenHelpers(sourceRoot, proof) {
  const base = path.join(sourceRoot, 'A-source');
  const frozen = 'tools/qa-v15-formal-baseline.mts';
  const rawDriver = await fs.readFile(path.join(base, frozen), 'utf8');
  assert.equal(sha(rawDriver), proof.before[frozen]);
  const modules = {
    'src/app/run-session.ts': ['RunSession'],
    'src/data/campaign-map.ts': ['campaignTerrain', 'chooseCampaignMap'],
    'src/persistence/archive.ts': ['readArchive', 'writeArchive'],
    'src/simulation/progression/psionic-acquisition.ts': ['applyPsionic'],
    'src/simulation/world.ts': ['World'],
  };
  const dependencies = {assert, sha};
  for (const [file, names] of Object.entries(modules)) {
    const mod = await import(pathToFileURL(path.join(base, file)).href);
    for (const name of names) {assert.ok(mod[name], name); dependencies[name] = mod[name];}
  }
  const fixtureSource = section(rawDriver, 'const fixtureIdentity:', 'async function archive(');
  const fixture = new Function(...Object.keys(dependencies),
    stripTypeScriptTypes(fixtureSource) + '\nreturn rebuildFixture("protoss");')(...Object.values(dependencies));
  assert.equal(sha(fixture), fixtureHash);
  const archive = dependencies.readArchive(fixture.toString()).bundle.run;
  assert.equal(archive.state.phase, 'reward');
  assert.equal(archive.state.stage, 2);
  const supports = [section(rawDriver, 'async function bind(', 'async function watchStages('),
    section(rawDriver, 'async function title(', 'async function verifyModel('),
    section(rawDriver, 'async function returnToTitle(', 'async function fixedSteps(')];
  // Only the formal browser bindings, title assertions and Return action are
  // borrowed. Keep the QA control driver on disk unchanged.
  const helpers = release => new Function('assert', 'action', 'release',
    stripTypeScriptTypes(supports.join('\n')) + '\nreturn {title, returnToTitle};')(assert, action, release);
  assert.equal(typeof helpers({appBuildId: officialApp}).title, 'function');
  return {fixture, helpers};
}

async function identity(root, expectedApp, arm = 'A') {
  root = await fs.realpath(root);
  const release = await json(path.join(root, 'web-release.json'));
  assert.equal(release.appBuildId, expectedApp);
  assert.equal(release.runSchema, 32);
  assert.equal(release.release, resourceRelease);
  assert.equal(release.manifest, `asset-manifest.${resourceRelease}.json`);
  assert.ok(!release.packedWorker);
  const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.includes(release.manifest) && html.includes(expectedApp));
  const script = html.match(/<script type="module"[^>]*src="\.\/(assets\/[\w.-]+\.js)"/)?.[1];
  assert.ok(script);
  const program = await fs.readFile(path.join(root, script), 'utf8');
  assert.ok(loaderName(program), 'Cannot identify compiled formal loader');
  assert.equal(program.includes('v15_original_embedded_images'), arm === 'B');
  assert.equal(program.includes('v15_original_embedded_bitmaps'), arm === 'C');
  return {root, release, script, scriptSha: sha(program), htmlSha: sha(html),
    manifestSha: sha(await fs.readFile(path.join(root, release.manifest)))};
}

async function verifyPrograms({root, script}, programs) {
  assert.ok(programs && Object.hasOwn(programs, script));
  for (const [file, hash] of Object.entries(programs)) {
    assert.match(file, /^assets\/[\w.-]+$/);
    assert.equal(sha(await fs.readFile(path.join(root, file))), hash, file);
  }
}

async function bindParserObserver(page) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const expression = 'window.qaView.ensureUnitVariant';
    const symbol = loaderName(await page.evaluate(() => window.qaView.ensureUnitVariant.toString()));
    assert.ok(symbol, 'Formal loader variable could not be identified');
    const root = (await cdp.send('Runtime.evaluate', {expression})).result.objectId;
    assert.ok(root);
    const properties = objectId => cdp.send('Runtime.getProperties', {objectId, ownProperties: true});
    const scopes = (await properties(root)).internalProperties?.find(row => row.name === '[[Scopes]]')?.value?.objectId;
    assert.ok(scopes);
    for (const row of (await properties(scopes)).result) {
      if (!row.value?.objectId || row.value.description === 'Global') continue;
      const loader = (await properties(row.value.objectId)).result.find(field => field.name === symbol)?.value;
      if (!loader?.objectId || loader.type !== 'function') continue;
      const result = await cdp.send('Runtime.callFunctionOn', {objectId: loader.objectId, returnByValue: true,
        functionDeclaration: `function(){ (${installParserProbe.toString()})(this); return true; }`});
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.text);
      assert.equal(result.result.value, true);
      return;
    }
    throw Error('Unable to bind formal managed GLTF loader');
  } finally {await cdp.detach();}
}

const checkpoint = (page, label) => page.evaluate(label => window.qaEmbeddedView.checkpoint(label), label);
const status = (page, condition, timeout = 510000) => page.waitForFunction(condition, null, {timeout, polling: 150});
async function load(page, saved) {
  await action(page, 'settings').click();
  await page.locator('[data-action=settings-tab][data-tab=saves]').click();
  const chooser = page.waitForEvent('filechooser');
  await action(page, 'menu-load-file').click();
  const input = await chooser, start = performance.now();
  await input.setFiles({name: 'baseline.json', mimeType: 'application/json', buffer: saved});
  await status(page, () => ['ready', 'error'].includes(window.qaReady.state.phase));
  const ready = await page.evaluate(() => window.qaReady.state);
  assert.notEqual(ready.phase, 'error', JSON.stringify(ready));
  await action(page, 'flow-continue').click();
  await status(page, () => window.qaWorld.phase === 'reward' && !window.qaReady.state.kind);
  await action(page, 'skip').waitFor();
  const readyMs = performance.now() - start, shop = await checkpoint(page, 'shop');
  assert.equal(shop.stage, 2);
  assert.deepEqual(shop.errors, []);
  return {readyMs, shop};
}

async function depart(page) {
  await action(page, 'skip').click();
  await status(page, () => window.qaWorld.phase === 'battle' || window.qaReady.state.phase === 'error' ||
    (window.qaWorld.phase === 'reward' && !window.qaReady.state.kind && [...document.querySelectorAll('[data-action="skip"]')]
      .some(button => !button.disabled && button.getClientRects().length)));
  const gate = await page.evaluate(() => ({phase: window.qaWorld.phase, readiness: window.qaReady.state}));
  assert.notEqual(gate.readiness.phase, 'error', JSON.stringify(gate));
  if (gate.phase === 'reward') await action(page, 'skip').click();
  await status(page, () => window.qaWorld.phase === 'battle' || window.qaReady.state.phase === 'error');
  const last = await page.evaluate(() => ({phase: window.qaWorld.phase, stage: window.qaWorld.stage, readiness: window.qaReady.state}));
  assert.equal(last.phase, 'battle', JSON.stringify(last));
  assert.equal(last.stage, 3);
  const pause = page.locator('.pause-actions [data-action=pause]:visible').first();
  if (await pause.count()) await pause.click();
}

async function processSampler(browser, phase) {
  const cdp = await browser.newBrowserCDPSession();
  const os = openWindowsMemorySampler();
  const samples = [], known = new Set();
  let pending = Promise.resolve(), timer;
  const read = label => pending = pending.then(async () => {
    const at = performance.now(), phaseAtStart = phase.current;
    try {
      const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
      const roles = new Map(processInfo.filter(row => Number.isSafeInteger(row.id) && row.id > 0).map(row => [row.id, row.type.toLowerCase()]));
      assert.ok(roles.size > 0);
      for (const pid of roles.keys()) known.add(pid);
      const rows = await os.read([...roles.keys()]), byType = {};
      let privateBytes = 0, workingSet = 0;
      for (const row of rows) {
        const group = byType[roles.get(row.Id)] ??= {count: 0, privateBytes: 0, workingSet: 0};
        group.count++; group.privateBytes += row.PrivateMemorySize64; group.workingSet += row.WorkingSet64;
        privateBytes += row.PrivateMemorySize64; workingSet += row.WorkingSet64;
      }
      samples.push({label, phase: phaseAtStart, at: performance.now(), started: at, expected: roles.size, count: rows.length,
        valid: rows.length === roles.size && !!byType.browser && !!byType.renderer && !!byType.gpu,
        privateBytes, workingSet, byType, pids: [...roles.keys()]});
    } catch (error) { samples.push({label, phase: phaseAtStart, at: performance.now(), started: at, valid: false, error: String(error)}); }
  });
  let periodic = true;
  const next = () => {
    timer = setTimeout(async () => {await read('interval'); if (periodic) next();}, memoryMs);
  };
  next();
  return {read, samples, known, async stop() {
    periodic = false;
    clearTimeout(timer);
    await pending;
    try {await os.close();} finally {await cdp.detach();}
  }};
}

async function exitWitness(pids) {
  if (!pids.size) return [];
  const list = [...pids].sort((a, b) => a - b);
  const script = `@(Get-Process -Id ${list.join(',')} -ErrorAction SilentlyContinue).Id; exit 0`;
  for (let i = 0; i < 10; i++) {
    const {stdout} = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {windowsHide: true, timeout: 3500});
    if (!stdout.trim()) return list;
    await delay(300);
  }
  throw Error('Isolated Chrome group is still present: ' + list.join(','));
}

async function armTrial({arm, input, frozen, origin, output, light, experiment}) {
  const {chromium} = await import('@playwright/test');
  const {title, returnToTitle} = frozen.helpers(input.release);
  const context = await chromium.launchPersistentContext(path.join(output, `${arm}-profile`), {channel: 'chrome',
    viewport: {width: 1280, height: 800}, deviceScaleFactor: 1,
    args: ['--no-proxy-server', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
  const phase = {current: 'title'}, failures = [], consoleMessages = [];
  let sampler, result, failure;
  try {
    const browser = context.browser();
    assert.ok(browser);
    sampler = await processSampler(browser, phase);
    await sampler.read('chrome-open');
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(90000);
    page.on('pageerror', error => failures.push(String(error)));
    page.on('console', message => {if (['warning', 'error'].includes(message.type())) consoleMessages.push({type: message.type(), text: message.text()});});
    await page.addInitScript(installBitmapProbe);
    await page.goto(origin, {waitUntil: 'domcontentloaded'});
    await action(page, 'menu-new').click({trial: true, timeout: 260000});
    const gpu = await title(page);
    assert.ok(!gpu.controller);
    assert.equal(gpu.visibility, 'visible');
    await bindParserObserver(page);
    await page.evaluate(installEmbeddedViewProbe);
    await sampler.read('title');
    const titleState = await checkpoint(page, 'title');
    phase.current = 'cold-shop';
    const start = performance.now(), coldShop = await load(page, frozen.fixture);
    const shopMemory = sampler.read('shop');
    if (experiment === 'C') await shopMemory;
    phase.current = 'departure';
    await page.evaluate(recordFrontUploads => window.qaEmbeddedView.beginRoute(recordFrontUploads), experiment === 'C');
    await depart(page);
    phase.current = 'battle';
    await status(page, () => {
      const m = window.qaEmbeddedView.status();
      return m.firstFrame !== null && m.firstHit !== null && performance.now() >= m.firstFrame + 8000;
    }, 50000);
    const coldEnd = await checkpoint(page, 'battle');
    const measured = await page.evaluate(() => window.qaEmbeddedView.endRoute());
    assert.ok(measured.clicks.length > 0 && measured.clicks.every(row => row.trusted));
    const clicked = measured.clicks[0].at, confirmed = measured.clicks.at(-1).at;
    assert.ok(measured.firstFrame >= confirmed && measured.firstHit >= measured.firstFrame && coldEnd.drawCalls > 0);
    if (experiment === 'C') assert.ok(measured.front?.closed && measured.front.start === measured.firstFrame);
    assert.deepEqual(coldEnd.errors, []);
    const lastFileChange = (await page.evaluate(() => window.qaEmbeddedView.timeline())).findLast(row => row.event === 'file-change');
    assert.ok(lastFileChange && lastFileChange.at < clicked);
    const cold = {...coldShop, battle: coldEnd, firstTick: measured.firstTick,
      shopToClickMs: clicked - coldShop.shop.at, toFirstFrameMs: measured.firstFrame - lastFileChange.at, toFirstHitMs: measured.firstHit - lastFileChange.at,
      fromConfirmToFirstFrameMs: measured.firstFrame - confirmed, fromConfirmToFirstHitMs: measured.firstHit - confirmed,
      firstShotMs: measured.firstShot === null ? null : measured.firstShot - confirmed, segments: frameSegments(measured),
      firstEight: firstEightSecondFrames(measured), frontUploads: measured.front ?
        {firstFrame: measured.front.firstFrame, firstTwoSecondsAfterFirstFrame: measured.front.afterFirstFrame} : null};
    await shopMemory;
    await sampler.read('battle');
    phase.current = 'return';
    await returnToTitle(page);
    const returning = performance.now();
    const returned = await checkpoint(page, 'returned');
    await sampler.read('returned');
    await delay(Math.max(0, returning + windowMs - performance.now()));
    const retired = await checkpoint(page, 'retired8s');
    await sampler.read('retired8s');
    let warmShop = null, witness = null;
    if (!light) {
      phase.current = 'witness';
      warmShop = await load(page, frozen.fixture);
      await sampler.read('witness-shop');
      await page.evaluate(ticks => window.qaEmbeddedView.beginWitness(ticks), witnessTicks);
      await depart(page);
      let witnessWaitError;
      try {await status(page, () => window.qaEmbeddedView.status().witnessLeft === 0, 120000);}
      catch (error) {witnessWaitError = String(error);}
      witness = await page.evaluate(() => window.qaEmbeddedView.endWitness());
      if (witnessWaitError) witness.waitError = witnessWaitError;
      for (const frame of witness.frames) {
        const match = frame.png.match(/^data:image\/png;base64,([a-zA-Z0-9+/=]+)$/);
        assert.ok(match && witnessTicks.includes(frame.tick));
        frame.file = `${arm}-tick-${frame.tick}.png`;
        await fs.writeFile(path.join(output, frame.file), Buffer.from(match[1], 'base64'), {flag: 'wx'});
        delete frame.png;
      }
    }
    const timeline = await page.evaluate(() => window.qaEmbeddedView.timeline());
    assert.ok(!timeline.some(row => row.event === 'context-lost'));
    assert.deepEqual(failures, []);
    const cadence = sampleCadence(sampler.samples, {start, end: returning});
    result = {arm, light, origin, fixture: sha(frozen.fixture), gpu, title: titleState, cold, returned, retired, warmShop,
      witness, timeline, cadence, memory: sampler.samples, consoleMessages};
  } catch (error) { failure = error; }
  finally {
    try {await sampler?.stop();}
    finally {
      await context.close();
      if (sampler) await exitWitness(sampler.known);
    }
  }
  if (failure) {
    await write(path.join(output, `${arm}-error.json`), {phase: phase.current, error: String(failure), failures, consoleMessages, memory: sampler?.samples});
    throw failure;
  }
  await write(path.join(output, `${arm}.json`), result);
  return result;
}

const local = await fs.realpath(path.join(repo, 'reports/local'));
const [mode, location, buildProof, ...extras] = process.argv.slice(2);
assert.ok(location && !extras.length && (mode === '--check' ? !buildProof : /^--(?:ab|ba|ac|ca)(?:-light)?$/.test(mode) && buildProof),
  'Use --check <isolated-source> or --ab|--ba|--ac|--ca with optional -light <isolated-source> <candidate-proof.json>');
if (mode !== '--check') assert.equal(process.env.SC2_V15_EMBEDDED_DEVICE_HANDOFF, '1', 'Browser comparison requires exclusive device handoff');
const source = await fs.realpath(location);
assert.match(path.relative(local, source), /^v15-embedded-ab-4a197a40-[a-zA-Z0-9]+$/);
const proofPath = path.join(source, 'source-proof.json'), proof = await json(proofPath);
assert.deepEqual([proof.baseline, proof.app, proof.assets, proof.schema], [frozenCommit, officialApp, resourceRelease, 32]);
const frozen = await frozenHelpers(source, proof), a = await identity(proof.formalControl, officialApp);
if (mode === '--check') {
  console.log(JSON.stringify({source, fixture: sha(frozen.fixture), baseline: proof.baseline, app: a.release.appBuildId, scriptSha: a.scriptSha,
    resources: a.release.release, witnessTicks, timeSegmentsMs: [2000, 4000, 6000, 8000], memoryTargetMs: memoryMs}));
} else {
  const buildFile = await fs.realpath(buildProof);
  assert.match(path.relative(source, buildFile).replaceAll('\\', '/'), /^web-[a-zA-Z0-9]+\/candidate-proof\.json$/);
  const record = await json(buildFile);
  assert.equal(record.sourceProofSha256, sha(await fs.readFile(proofPath)));
  assert.equal(record.baseline, frozenCommit);
  assert.equal(record.assets, resourceRelease);
  assert.equal(record.schema, 32);
  assert.deepEqual([record.A, record.assetRoot, record.AApp], [a.root, a.root, officialApp]);
  const light = mode.endsWith('-light'), order = [...mode.slice(2, 4).toUpperCase()];
  const experiment = order.find(arm => arm !== 'A');
  assert.equal(record.variant ?? 'B', experiment);
  assert.equal(proof.variant ?? 'B', experiment);
  const candidateApp = record[experiment + 'App'];
  assert.match(candidateApp, /^[a-f0-9]{64}$/);
  assert.notEqual(candidateApp, officialApp);
  assert.equal(record[experiment], path.join(path.dirname(buildFile), experiment));
  const b = await identity(record[experiment], candidateApp, experiment);
  assert.equal(b.manifestSha, a.manifestSha);
  const programs = {A: record.APrograms, [experiment]: record[experiment + 'Programs']};
  await verifyPrograms(a, programs.A);
  await verifyPrograms(b, programs[experiment]);
  const {createGameServer} = await import(pathToFileURL(path.join(source, 'A-source/tools/coze-web-server.mjs')).href);
  const inputs = {A: a, [experiment]: b};
  const servers = {};
  let active;
  const server = createServer((request, response) => servers[active].emit('request', request, response));
  const output = await fs.mkdtemp(path.join(source, `run-${order.join('')}${light ? '-light' : ''}-`));
  console.log(output);
  try {
    for (const arm of order) servers[arm] = createGameServer({webRoot: inputs[arm].root, assetRoot: a.root,
      backendOptions: {config: {enabled: false}, maintenance: false}});
    active = order[0];
    await new Promise((resolve, reject) => {server.once('error', reject); server.listen(0, '127.0.0.1', resolve);});
    const origin = `http://127.0.0.1:${server.address().port}`;
    const rows = [];
    for (const arm of order) {
      active = arm;
      const health = await fetch(origin + '/health').then(response => response.json());
      assert.equal(health.appBuildId, inputs[arm].release.appBuildId);
      assert.equal(health.assetReleaseId, resourceRelease);
      assert.deepEqual(await identity(inputs[arm].root, inputs[arm].release.appBuildId, arm), inputs[arm]);
      rows.push(await armTrial({arm, input: inputs[arm], frozen, origin, output, light, experiment}));
      assert.deepEqual(await identity(inputs[arm].root, inputs[arm].release.appBuildId, arm), inputs[arm]);
      await verifyPrograms(inputs[arm], programs[arm]);
    }
    const comparison = summarizePair(...rows);
    await write(path.join(output, 'paired.json'), comparison);
    console.log(JSON.stringify(comparison));
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    for (const arm of Object.keys(servers)) await servers[arm].backend.close();
  }
}
