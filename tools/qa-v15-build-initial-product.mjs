// Isolated original-package build. Use --build only after the device is handed over.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const [mode, sourceArg, controlArg, budgetFlag, budgetArg, ...extra] = process.argv.slice(2);
const budget = budgetFlag === undefined ? 8 : Number(budgetArg);
assert.ok(['--inspect', '--build'].includes(mode) && sourceArg && controlArg && !extra.length &&
  (budgetFlag === undefined || (budgetFlag === '--budget' && [8, 24].includes(budget))),
  'Usage: node tools/qa-v15-build-initial-product.mjs --inspect|--build <staged-source> <original-web> [--budget 8|24]');
const repo = fileURLToPath(new URL('../', import.meta.url));
const local = await fs.realpath(path.join(repo, 'reports/local'));
const source = await fs.realpath(sourceArg), control = await fs.realpath(controlArg);
assert.match(path.relative(local, source), /^v15-initial-product-source-[^/\\]+$/);
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const release = await read(path.join(control, 'web-release.json'));
const provenance = await read(path.join(source, 'source-provenance.json'));
assert.equal(provenance.expectedApp, release.appBuildId);
assert.ok(!release.packedWorker);
assert.match(release.release, /^[a-f0-9]{64}$/);
assert.equal(release.manifest, 'asset-manifest.' + release.release + '.json');
const manifest = await read(path.join(control, release.manifest));
assert.equal(manifest.release, release.release);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
for (const row of provenance.restored ?? []) assert.equal(sha(await fs.readFile(path.join(source, row.file))), row.sha256);
const present = await fs.readFile(path.join(source, 'src/render/scene/battle-renderer.ts'), 'utf8');
assert.doesNotMatch(present, /prewarmInitialSceneBatches/);
const hasScheduledWavePreparation = present.includes('campaignWaveModelFamilies');
if (budget === 24 || hasScheduledWavePreparation) {
  assert.match(provenance.baselineCommit ?? '', /^f9df1454(?:[a-f0-9]{32})?$/,
    'Use the frozen wave-fix source for this comparison');
  assert.ok(hasScheduledWavePreparation, 'Wave preparation missing from the control source');
} else {
  assert.equal(release.appBuildId, '003dc7a91e682d2ae79dac602d9cb8cf609a4fb59270f7cf774170368c5b48c9',
    'The legacy no-wave control should reproduce 003dc7');
}
const schema = await fs.readFile(path.join(source, 'src/simulation/persistence/run-snapshot.ts'), 'utf8');
assert.equal(Number(/\bRUN_SCHEMA\s*=\s*(\d+)\s*;/.exec(schema)?.[1]), release.runSchema);
if (mode === '--inspect') {
  console.log(JSON.stringify({source, control, budget, baselineCommit: provenance.baselineCommit ?? null,
    hasScheduledWavePreparation, expectedApp: release.appBuildId, manifest: release.release, schema: release.runSchema}));
  process.exit(0);
}

const {build} = await import('vite');
const work = path.join(local, 'v15-initial-product-build-' + randomUUID());
await fs.mkdir(work);
console.log(work);
const proofRoot = path.join(work, 'recompiled-control-app');
const isolatedSource = path.join(work, 'source');
const candidate = path.join(work, 'candidate-original');
const hashedInputs = ['tools/coze-web-server.mjs', 'tools/start-coze.mjs', 'tools/apply-coze-update.mjs'];
async function filesIn(root) {
  const result = [];
  async function scan(folder) {
    const entries = (await fs.readdir(folder, {withFileTypes: true})).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) await scan(file);
      else if (entry.isFile()) result.push(file);
      else throw Error('Unexpected non-file in app hash: ' + file);
    }
  }
  await scan(root);
  return result;
}
async function compile(root, out) {
  process.chdir(root);
  await build({root, base: './', publicDir: false, build: {target: 'es2022', sourcemap: false, assetsInlineLimit: 0,
    outDir: out, emptyOutDir: false}});
  const hash = createHash('sha256');
  for (const file of await filesIn(out)) hash.update(path.relative(out, file)).update(await fs.readFile(file));
  for (const file of hashedInputs) hash.update(file).update(await fs.readFile(path.join(root, file)));
  const backend = path.join(root, 'tools/backend');
  for (const file of await filesIn(backend)) hash.update(path.relative(root, file)).update(await fs.readFile(file));
  return hash.digest('hex');
}

const rebuiltAppId = await compile(source, proofRoot);
const programs = (await filesIn(proofRoot)).filter(file => file !== path.join(proofRoot, 'index.html'));
assert.ok(programs.some(file => file.endsWith('.js')));
for (const file of programs) {
  const relative = path.relative(proofRoot, file);
  assert.equal(sha(await fs.readFile(file)), sha(await fs.readFile(path.join(control, relative))), relative);
}
const stamped = `<meta name="sc2-app-build" content="${release.appBuildId}"><meta name="sc2-asset-manifest" content="./${release.manifest}">`;
const oldHtml = (await fs.readFile(path.join(control, 'index.html'), 'utf8')).replaceAll('\r\n', '\n');
const newHtml = (await fs.readFile(path.join(proofRoot, 'index.html'), 'utf8')).replaceAll('\r\n', '\n');
assert.ok(oldHtml.includes(stamped));
assert.equal(oldHtml.replace(stamped, '').trimEnd(), newHtml.trimEnd(), 'Recompiled control HTML differs');
await fs.writeFile(path.join(work, 'control-proof.json'), JSON.stringify({rebuiltAppId, expectedApp: release.appBuildId,
  appIdMatched: rebuiltAppId === release.appBuildId, matchedHtml: true, budget, baselineCommit: provenance.baselineCommit ?? null,
  matchedProgramFiles: programs.map(file => path.relative(proofRoot, file))}, null, 2));
if (budget === 24) assert.equal(rebuiltAppId, release.appBuildId, 'Recompiled wave-fix control application hash differs');
// Only now assemble the second program. The source inputs used for A remain intact.
await fs.cp(source, isolatedSource, {recursive: true, force: false, errorOnExist: true});
const patchTool = fileURLToPath(new URL('./qa-v15-initial-warm-candidate.mjs', import.meta.url));
const {stdout} = await promisify(execFile)(process.execPath, [patchTool, '--overlay', isolatedSource, '--budget', String(budget)], {cwd: repo, windowsHide: true,
  maxBuffer: 2 * 1024 ** 2});
const overlay = JSON.parse(stdout);
assert.deepEqual(Object.keys(overlay).sort(), ['src/render/scene/battle-renderer.ts', 'src/render/scene/initial-prewarm-batches.ts']);
for (const [file, contents] of Object.entries(overlay)) await fs.writeFile(path.join(isolatedSource, file), contents);
const tsc = path.join(repo, 'node_modules/typescript/bin/tsc');
try {
  await promisify(execFile)(process.execPath, [tsc, '--noEmit', '-p', path.join(isolatedSource, 'tsconfig.json')],
    {cwd: isolatedSource, windowsHide: true});
} catch (error) {
  throw Error(error.stdout || error.stderr || error.message, {cause: error});
}
const appBuildId = await compile(isolatedSource, candidate);
assert.notEqual(appBuildId, release.appBuildId);
const assets = new Map(Object.values(manifest.assets).map(row => [row.url, row]));
for (const row of assets.values()) {
  assert.match(row.url, /^assets\/[a-f0-9]{64}\.[a-z0-9]+$/);
  const bytes = await fs.readFile(path.join(control, row.url));
  assert.equal(bytes.length, row.bytes, row.url);
  assert.equal(sha(bytes), row.sha256, row.url);
  await fs.writeFile(path.join(candidate, row.url), bytes, {flag: 'wx'});
}
for (const file of [release.manifest, 'runtime-config.json']) await fs.copyFile(path.join(control, file), path.join(candidate, file));
const indexFile = path.join(candidate, 'index.html');
const html = await fs.readFile(indexFile, 'utf8');
assert.ok(html.includes('<head>') && html.includes('id="battle"'));
await fs.writeFile(indexFile, html.replace('<head>', `<head><meta name="sc2-app-build" content="${appBuildId}"><meta name="sc2-asset-manifest" content="./${release.manifest}">`));
await fs.writeFile(path.join(candidate, 'web-release.json'), JSON.stringify({...release, appBuildId}, null, 2));
console.log(JSON.stringify({control, candidate, budget, baselineCommit: provenance.baselineCommit ?? null, appBuildId, rebuiltAppId,
  verifiedAssets: assets.size}));
