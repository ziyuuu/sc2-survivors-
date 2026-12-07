/** Rebuild the frozen A for provenance, then compile the same tree with one source change. */
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const [mode, proofRoot, variant, ...extra] = process.argv.slice(2);
assert.ok(['--check', '--build'].includes(mode) && proofRoot && (!variant || variant === '--layout') && !extra.length,
 'Pass --check|--build, the frozen embedded A source-proof directory and optional --layout');
if (mode === '--build') assert.equal(process.env.SC2_V15_RIGID_GROWTH_HANDOFF, '1', 'Wait for the coordinated build and browser handoff');
const repo = fileURLToPath(new URL('../', import.meta.url));
const proofPath = path.join(path.resolve(proofRoot), 'source-proof.json');
const source = path.join(path.dirname(proofPath), 'A-source');
const proof = JSON.parse(await fs.readFile(proofPath, 'utf8'));
const app = '2f3f5819d403814759086fd82072f175e0e6ad781573a6090f9dbac0a9fb3f19';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const exec = promisify(execFile);
const effect = 'src/render/effects/source/rigid-batch.ts';
const patchName = variant === '--layout' ? 'v15-rigid-growth-instance-layout-20261207.patch' : 'v15-rigid-growth-program-20261207.patch';
const patch = fileURLToPath(new URL('./fixtures/' + patchName, import.meta.url));
const applyPatch = (tree, ...flags) => exec('git', ['apply', ...flags, patch], {cwd: tree, windowsHide: true,
 env: {...process.env, GIT_CEILING_DIRECTORIES: path.dirname(tree)}});
assert.deepEqual([proof.baseline, proof.app, proof.schema], ['4a197a409ef251bdcc2c9c24127ff25326ce0cd9', app, 32]);
const release = JSON.parse(await fs.readFile(path.join(proof.formalControl, 'web-release.json'), 'utf8'));
assert.deepEqual([release.appBuildId, release.release, release.runSchema], [app, proof.assets, 32]);
const stamp = id => `<meta name="sc2-app-build" content="${id}"><meta name="sc2-asset-manifest" content="./${release.manifest}">`;

async function filesIn(root, folder = '') {
 const files = [];
 const entries = (await fs.readdir(path.join(root, folder), {withFileTypes: true})).sort((a,b) => a.name.localeCompare(b.name));
 for (const entry of entries) {
  const file = path.join(folder, entry.name);
  if (entry.isDirectory()) files.push(...await filesIn(root, file));
  else {assert.ok(entry.isFile(), file); files.push(file);}
 }
 return files;
}
async function inventory(root) {
 const all = {};
 for (const file of await filesIn(root)) all[file.replaceAll('\\', '/')] = sha(await fs.readFile(path.join(root, file)));
 return all;
}
assert.deepEqual(await inventory(source), proof.before);
await applyPatch(source, '--check');
if (mode === '--check') {
 console.log(JSON.stringify({source, app, assets: release.release, files: Object.keys(proof.before).length, changed: [effect], patchName}));
 process.exit(0);
}

const local = await fs.realpath(path.resolve(repo, 'reports/local'));
const work = await fs.mkdtemp(path.join(local, 'v15-rigid-growth-ab-'));
console.log(work);
const originalProof = path.join(work, 'A-rebuilt'), candidate = path.join(work, 'B-original'), trialSource = path.join(work, 'B-source');
const {build} = await import('vite');
async function compile(tree, out) {
 const prior = process.cwd();
 try {
  process.chdir(tree);
  await build({root: tree, base: './', publicDir: false, configLoader: 'runner', cacheDir: path.join(work, 'vite-cache'),
   build: {target: 'es2022', sourcemap: false, assetsInlineLimit: 0, outDir: out, emptyOutDir: false}});
 } finally {process.chdir(prior);}
 const hash = createHash('sha256'), files = await filesIn(out);
 for (const file of files) hash.update(file).update(await fs.readFile(path.join(out, file)));
 for (const file of ['tools/coze-web-server.mjs','tools/start-coze.mjs','tools/apply-coze-update.mjs', ...await filesIn(tree, 'tools/backend')])
  hash.update(file).update(await fs.readFile(path.join(tree, file)));
 return {id: hash.digest('hex'), files};
}
const a = await compile(source, originalProof);
assert.equal(a.id, app, 'Frozen control does not reproduce the official build ID');
for (const file of a.files) {
 const official = await fs.readFile(path.join(proof.formalControl, file));
 const expected = file === 'index.html' ? Buffer.from(official.toString().replace(stamp(app), '')) : official;
 assert.equal(sha(await fs.readFile(path.join(originalProof, file))), sha(expected), file);
}
await fs.cp(source, trialSource, {recursive: true, force: false, errorOnExist: true});
await applyPatch(trialSource);
const changed = await inventory(trialSource);
assert.deepEqual(Object.keys(changed), Object.keys(proof.before));
assert.deepEqual(Object.keys(changed).filter(file => changed[file] !== proof.before[file]), [effect]);
await exec(process.execPath, [path.join(repo, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', path.join(trialSource, 'tsconfig.json')],
 {cwd: trialSource, windowsHide: true});
const b = await compile(trialSource, candidate);
assert.notEqual(b.id, a.id);
for (const file of b.files.filter(file => file.endsWith('.css')))
 assert.equal(sha(await fs.readFile(path.join(candidate, file))), sha(await fs.readFile(path.join(originalProof, file))), file);
const html = path.join(candidate, 'index.html');
await fs.writeFile(html, (await fs.readFile(html, 'utf8')).replace('<head>', '<head>' + stamp(b.id)));
for (const file of [release.manifest, 'runtime-config.json']) await fs.copyFile(path.join(proof.formalControl, file), path.join(candidate, file));
await fs.writeFile(path.join(candidate, 'web-release.json'), JSON.stringify({...release, appBuildId: b.id}, null, 2));

const result = {work, a: proof.formalControl, aApp: a.id, b: candidate, bApp: b.id, originalAssetRoot: proof.formalControl, patchName,
 sourceProofSha256: sha(await fs.readFile(proofPath)), patchedSourceSha256: changed[effect]};
await fs.writeFile(path.join(work, 'growth-build-proof.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
