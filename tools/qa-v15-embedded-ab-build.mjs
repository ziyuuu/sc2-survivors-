import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {finished, pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const exec = promisify(execFile);
const workspace = fileURLToPath(new URL('../', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const json = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const write = (file, value) => fs.writeFile(file, JSON.stringify(value, null, 2) + '\n', {flag: 'wx'});
const baseline = '4a197a409ef251bdcc2c9c24127ff25326ce0cd9';
const app = '2f3f5819d403814759086fd82072f175e0e6ad781573a6090f9dbac0a9fb3f19';
const assets = '2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8';
const generated = 'src/assets/runtime.generated.ts';
const byteBoundBackend = 'tools/backend/family-roster.mjs';
const candidates = {
  B: ['src/render/loaders/managed-textures.ts', 'src/render/loaders/original-embedded-images.ts'],
  C: ['src/render/loaders/managed-textures.ts', 'src/render/loaders/original-embedded-bitmaps.ts'],
};
const hashedInputs = ['tools/coze-web-server.mjs', 'tools/start-coze.mjs', 'tools/apply-coze-update.mjs'];
const local = await fs.realpath(path.join(workspace, 'reports/local'));

async function readControl(location) {
  const root = await fs.realpath(location);
  const release = await json(path.join(root, 'web-release.json'));
  assert.equal(release.appBuildId, app);
  assert.equal(release.runSchema, 32);
  assert.equal(release.release, assets);
  assert.equal(release.manifest, `asset-manifest.${assets}.json`);
  assert.ok(!release.packedWorker);
  assert.ok((await fs.readFile(path.join(root, 'index.html'), 'utf8')).includes(app));
  const manifest = await json(path.join(root, release.manifest));
  assert.equal(manifest.release, assets);
  assert.equal(sha(JSON.stringify(manifest.assets)), assets);
  return {root, release, manifest};
}

async function list(root, directory = '') {
  const entries = (await fs.readdir(path.join(root, directory), {withFileTypes: true})).sort((a, b) => a.name.localeCompare(b.name));
  const all = [];
  for (const entry of entries) {
    const name = path.join(directory, entry.name);
    if (entry.isDirectory()) all.push(...await list(root, name));
    else { assert.ok(entry.isFile(), name); all.push(name); }
  }
  return all;
}

async function inventory(root) {
  const paths = await list(root);
  const hashes = {};
  for (const relative of paths) hashes[relative.replaceAll('\\', '/')] = sha(await fs.readFile(path.join(root, relative)));
  return hashes;
}

async function appendBuildSources(hash, source) {
  for (const file of hashedInputs) hash.update(file).update(await fs.readFile(path.join(source, file)));
  for (const file of await list(source, 'tools/backend')) hash.update(file).update(await fs.readFile(path.join(source, file)));
}

async function publishedAppId(control, frozenSource) {
  const hash = createHash('sha256');
  const resources = new Set(Object.values(control.manifest.assets).map(row => row.url));
  const programs = (await list(control.root, 'assets')).filter(file => !resources.has(file.replaceAll('\\', '/')));
  assert.ok(programs.length && programs.every(file => /\.(js|css)$/.test(file)));
  for (const file of programs) hash.update(file).update(await fs.readFile(path.join(control.root, file)));
  const officialHtml = await fs.readFile(path.join(control.root, 'index.html'), 'utf8');
  const stamp = `<meta name="sc2-app-build" content="${app}"><meta name="sc2-asset-manifest" content="./${control.release.manifest}">`;
  assert.ok(officialHtml.includes(stamp));
  hash.update('index.html').update(officialHtml.replace(stamp, ''));
  await appendBuildSources(hash, frozenSource);
  return hash.digest('hex');
}

function spawnLocal(executable, args, opts) {
  const child = spawn(executable, args, {windowsHide: true, ...opts});
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(Error(`${executable} exited ${code}`)));
  });
  return {child, done};
}

async function sourceOverlay(source, arm) {
  const overlay = JSON.parse((await exec(process.execPath, ['tools/qa-v15-embedded-image-overlay.mjs', source, arm],
    {cwd: workspace, windowsHide: true})).stdout);
  assert.deepEqual(Object.keys(overlay).sort(), candidates[arm]);
  return overlay;
}

async function stageCandidate(first, stageRoot, arm, before) {
  const second = path.join(stageRoot, `${arm}-source`);
  await fs.cp(first, second, {recursive: true, force: false, errorOnExist: true});
  const changed = candidates[arm], overlay = await sourceOverlay(first, arm);
  for (const [file, source] of Object.entries(overlay)) await fs.writeFile(path.join(second, file), source, {flag: file === changed[1] ? 'wx' : 'w'});
  const after = await inventory(second);
  assert.deepEqual([...new Set([...Object.keys(before), ...Object.keys(after)])].filter(file => before[file] !== after[file]).sort(), changed);
  return {changed, after};
}

async function stage(original, formalControl, arm) {
  const {root, release} = await readControl(formalControl);
  original = await fs.realpath(original);
  const git = async (...args) => (await exec('git', ['-C', original, ...args], {windowsHide: true, maxBuffer: 2 ** 20})).stdout.trim();
  assert.equal(await git('rev-parse', '4a197a40^{commit}'), baseline);
  const stageRoot = await fs.mkdtemp(path.join(local, 'v15-embedded-ab-4a197a40-'));
  const first = path.join(stageRoot, 'A-source');
  console.log(stageRoot);
  await fs.mkdir(first);
  const manifests = (await git('ls-tree', '-r', '--name-only', baseline, '--', 'deploy/runtime')).split(/\r?\n/)
    .filter(name => /^deploy\/runtime\/[^/]+\.json$/.test(name));
  const productionData = ['docs/project/zerg-six-design-20261120.json', 'docs/project/zerg-plague-design-20261124.json',
    'docs/project/protoss-six-units-20261126.json', 'docs/project/protoss-psionic-cards-20261126.json',
    'docs/project/protoss-unity-contract-20261127.json', 'docs/project/protoss-archaeology-contract-20261128.json',
    'tools/protoss-archaeology-relay-audio.json', 'tools/protoss-six-audio.json'];
  const inputs = ['src', 'index.html', 'vite.config.ts', 'tsconfig.json', 'package.json', 'package-lock.json',
    'tools/backend', ...hashedInputs, 'tools/opening-vite-plugin.mjs', 'tools/gpu-texture-vite-plugin.mjs',
    'tools/import-opening-reference.mjs', 'tools/qa-v15-formal-baseline.mts', 'preview/opening-20261007/source.html',
    ...manifests, ...productionData];
  const archive = spawnLocal('git', ['-C', original, 'archive', '--format=tar', baseline, '--', ...inputs],
    {stdio: ['ignore', 'pipe', 'inherit']});
  const extract = spawnLocal('tar.exe', ['-xf', '-', '-C', first], {stdio: ['pipe', 'ignore', 'inherit']});
  await Promise.all([archive.done, extract.done, pipeline(archive.child.stdout, extract.child.stdin), finished(archive.child.stdout)]);
  const runtime = await fs.readFile(path.join(original, generated));
  assert.match(runtime.toString(), /export const RUNTIME_ASSETS/);
  await fs.writeFile(path.join(first, generated), runtime, {flag: 'wx'});
  // Its checkout EOL attribute changes git archive bytes on Windows. The
  // frozen Git blob is the byte sequence bound to the published application.
  const roster = (await exec('git', ['-C', original, 'cat-file', 'blob', `${baseline}:${byteBoundBackend}`],
    {windowsHide: true, encoding: 'buffer'})).stdout;
  assert.equal(roster.toString().replaceAll('\r\n', '\n'), (await fs.readFile(path.join(first, byteBoundBackend), 'utf8')).replaceAll('\r\n', '\n'));
  await fs.writeFile(path.join(first, byteBoundBackend), roster);
  // Match build-web's generated markup using the archived approved source.
  await exec(process.execPath, ['tools/import-opening-reference.mjs'], {cwd: first, windowsHide: true});
  const before = await inventory(first), {changed, after} = await stageCandidate(first, stageRoot, arm, before);
  const proof = {baseline, formalControl: root, app, assets, schema: release.runSchema, derivedRuntime: generated,
    derivedRuntimeSha256: sha(runtime), byteBoundBackend, byteBoundBackendSha256: sha(roster), changed, before, after,
    ...(arm === 'C' ? {variant: arm} : {})};
  await write(path.join(stageRoot, 'source-proof.json'), proof);
  return {stageRoot, files: Object.keys(before).length, candidateFiles: changed, frozenDriver: before['tools/qa-v15-formal-baseline.mts'], derivedRuntimeSha256: sha(runtime)};
}

async function verifyFrozen(location) {
  const root = await fs.realpath(location);
  assert.match(path.relative(local, root), /^v15-embedded-ab-4a197a40-[a-zA-Z0-9]+$/);
  const proof = await json(path.join(root, 'source-proof.json'));
  const arm = proof.variant ?? 'B';
  assert.ok(Object.hasOwn(candidates, arm));
  assert.deepEqual([proof.baseline, proof.app, proof.assets, proof.schema, proof.changed], [baseline, app, assets, 32, candidates[arm]]);
  const control = await readControl(proof.formalControl);
  const first = path.join(root, 'A-source');
  assert.deepEqual(await inventory(first), proof.before);
  assert.equal(await publishedAppId(control, first), app, 'Published A files and frozen backend do not reproduce the formal app ID');
  return {root, proof, control, first, arm};
}

async function verify(location) {
  const frozen = await verifyFrozen(location);
  const second = path.join(frozen.root, `${frozen.arm}-source`);
  assert.deepEqual(await inventory(second), frozen.proof.after);
  return {...frozen, second};
}

async function stageFromFrozen(location, arm) {
  const {first, proof} = await verifyFrozen(location);
  const stageRoot = await fs.mkdtemp(path.join(local, 'v15-embedded-ab-4a197a40-'));
  const stagedA = path.join(stageRoot, 'A-source');
  console.log(stageRoot);
  await fs.cp(first, stagedA, {recursive: true, force: false, errorOnExist: true});
  const {changed, after} = await stageCandidate(stagedA, stageRoot, arm, proof.before);
  assert.deepEqual(await inventory(stagedA), proof.before);
  const {variant: _previousArm, ...retained} = proof;
  await write(path.join(stageRoot, 'source-proof.json'), {...retained, changed, after, ...(arm === 'C' ? {variant: arm} : {})});
  return {stageRoot, arm, frozenFiles: Object.keys(proof.before).length, changed};
}

async function buildCandidate(location) {
  const {root, proof, control, first, second, arm} = await verify(location);
  const {build} = await import('vite');
  const outputs = await fs.mkdtemp(path.join(root, 'web-'));
  const rebuilt = path.join(outputs, 'A-proof'), candidate = path.join(outputs, arm);
  const compile = async (source, out) => {
    process.chdir(source);
    await build({root: source, base: './', publicDir: false, configLoader: 'runner', cacheDir: path.join(outputs, 'vite-cache'),
      build: {target: 'es2022', sourcemap: false, assetsInlineLimit: 0, outDir: out, emptyOutDir: false}});
    const files = await list(out), hash = createHash('sha256'), programs = {};
    for (const file of files) {
      const bytes = await fs.readFile(path.join(out, file));
      hash.update(file).update(bytes);
      if (file !== 'index.html') programs[file.replaceAll('\\', '/')] = sha(bytes);
    }
    await appendBuildSources(hash, source);
    return {id: hash.digest('hex'), files, programs};
  };
  const a = await compile(first, rebuilt);
  assert.equal(a.id, app, 'Frozen A did not reproduce the formal application ID');
  for (const file of a.files.filter(name => name !== 'index.html')) {
    const [compiled, official] = await Promise.all([fs.readFile(path.join(rebuilt, file)), fs.readFile(path.join(control.root, file))]);
    assert.equal(sha(compiled), sha(official), file);
  }
  const stamp = id => `<meta name="sc2-app-build" content="${id}"><meta name="sc2-asset-manifest" content="./${control.release.manifest}">`;
  const officialHtml = await fs.readFile(path.join(control.root, 'index.html'), 'utf8');
  assert.ok(officialHtml.includes(stamp(app)));
  assert.equal(officialHtml.replace(stamp(app), ''), await fs.readFile(path.join(rebuilt, 'index.html'), 'utf8'));
  const b = await compile(second, candidate);
  assert.notEqual(b.id, app);
  assert.deepEqual(await inventory(first), proof.before);
  assert.deepEqual(await inventory(second), proof.after);
  const htmlFile = path.join(candidate, 'index.html');
  const html = await fs.readFile(htmlFile, 'utf8');
  assert.ok(html.includes('<head>') && html.includes('id="battle"'));
  await fs.writeFile(htmlFile, html.replace('<head>', '<head>' + stamp(b.id)));
  await fs.copyFile(path.join(control.root, control.release.manifest), path.join(candidate, control.release.manifest));
  await write(path.join(candidate, 'web-release.json'), {...control.release, appBuildId: b.id});
  const identity = {source: root, baseline, A: control.root, [arm]: candidate, AApp: app, [arm + 'App']: b.id,
    assets, schema: 32, sourceProofSha256: sha(await fs.readFile(path.join(root, 'source-proof.json'))),
    APrograms: a.programs, [arm + 'Programs']: b.programs, assetRoot: control.root, ...(arm === 'C' ? {variant: arm} : {})};
  await write(path.join(outputs, 'candidate-proof.json'), identity);
  return identity;
}

const [mode, first, second, arm = 'B', ...extra] = process.argv.slice(2);
assert.ok(first && !extra.length && (mode === '--stage' ? second && Object.hasOwn(candidates, arm) :
  ['--stage-b', '--stage-c', '--check', '--check-c', '--build'].includes(mode) && !second),
  'Use --stage <main-worktree> <formal-A> [B|C], --stage-b|--stage-c|--check-c <frozen-source-root>, or --check|--build <isolated-source>');
if (mode === '--build') assert.equal(process.env.SC2_V15_EMBEDDED_DEVICE_HANDOFF, '1', 'Build after exclusive device handoff');
let result;
if (mode === '--stage') result = await stage(first, second, arm);
else if (mode === '--stage-b' || mode === '--stage-c') result = await stageFromFrozen(first, mode.at(-1).toUpperCase());
else if (mode === '--build') result = await buildCandidate(first);
else {
  const checked = await (mode === '--check-c' ? verifyFrozen(first) : verify(first));
  const changed = mode === '--check-c' ? Object.keys(await sourceOverlay(checked.first, 'C')) : checked.proof.changed;
  const verifyPreviousB = mode === '--check-c' && checked.arm === 'B';
  if (verifyPreviousB) for (const [file, source] of Object.entries(await sourceOverlay(checked.first, 'B'))) {
    assert.equal(sha(source), checked.proof.after[file], file);
  }
  result = {root: checked.root, baseline, app, assets, publishedAppHashRecomputed: true, frozenFiles: Object.keys(checked.proof.before).length,
    arm: mode === '--check-c' ? 'C' : checked.arm, changed, previousBOverlayVerified: verifyPreviousB};
}
console.log(JSON.stringify(result));
