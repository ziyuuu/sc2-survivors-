/** Reproduce the frozen original and packed applications, then rebuild only app code for B. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PROVENANCE_FILE, verifyCompressedProvenance } from './compressed-resource-provenance.mjs';

const [mode, sourceArg, originalArg, packedArg, app, variant] = process.argv.slice(2);
assert.ok(['verify', 'build'].includes(mode) && sourceArg && originalArg && packedArg && /^[a-f\d]{64}$/.test(app),
  'Use verify|build <frozen source root> <official original directory> <official packed public> <full official app SHA> [--fixed-step-cpu|--material-128]');
const variants = {
  source: {
    patch:'v15-source-draw-interleaved.patch', prefix:'v15-source-interleaved-ab-',
    paths:['src/render/effects/source/draw-batch.ts','src/render/units/instance-updates.ts'],
  },
  '--fixed-step-cpu': {
    patch:'v22-mobile-fixed-step-cpu.patch', prefix:'fixed-step-cpu-',
    paths:['src/simulation/combat/expedition-combat.ts','src/simulation/combat/hero-ground-auras.ts',
      'src/simulation/combat/terran-hero-passives.ts','src/simulation/world.ts'],
  },
  '--material-128': {
    patch:'v22-material-table-128.patch', prefix:'material-table-128-',
    paths:['src/render/materials/unit-material-batch.ts','src/render/units/animated-batch.ts'],
  },
};
assert.ok(Object.hasOwn(variants,variant ?? 'source'));
const variantFiles = variants[variant ?? 'source'];
const fixedStep = variant === '--fixed-step-cpu';
const material128 = variant === '--material-128';
const workspace = fileURLToPath(new URL('../', import.meta.url));
const [source, original, packed] = await Promise.all([sourceArg, originalArg, packedArg].map(p => fs.realpath(p)));
const read = (dir, name) => fs.readFile(path.join(dir, name));
const json = async (dir, name) => JSON.parse(await read(dir, name));
const sha = value => createHash('sha256').update(value).digest('hex');
const exec = promisify(execFile);
const patch = fileURLToPath(new URL('./fixtures/'+variantFiles.patch, import.meta.url));
const patchedPaths = variantFiles.paths;
const [a, packedA] = await Promise.all([original, packed].map(root => json(root, 'web-release.json')));
assert.deepEqual([a.appBuildId, packedA.appBuildId, a.runSchema, packedA.runSchema], [app, app, 32, 32]);
assert.ok(!a.packedWorker && packedA.packedWorker && packedA.sourceWebRelease === a.release);
assert.match(a.manifest, /^asset-manifest\.[a-f\d]{64}\.json$/);
assert.match(packedA.manifest, /^asset-manifest\.[a-f\d]{64}\.json$/);
const packedSeed = ['web-release.json', packedA.manifest, 'sites-pack-index.js', PROVENANCE_FILE];
const [originalManifest, packedManifest, index, provenance] = await Promise.all([
  json(original, a.manifest), read(packed, packedA.manifest), read(packed, 'sites-pack-index.js'), json(packed, PROVENANCE_FILE),
]);
verifyCompressedProvenance(provenance, packedA, a, packedManifest, originalManifest, index);

const stamp = (id, manifest) => `<meta name="sc2-app-build" content="${id}"><meta name="sc2-asset-manifest" content="./${manifest}">`;
const moduleEntry = html => /<script type="module"[^>]*src="\.\/(assets\/[\w.-]+\.js)"/.exec(html)?.[1];
const cssEntry = html => /<link rel="stylesheet"[^>]*href="\.\/(assets\/[\w.-]+\.css)"/.exec(html)?.[1];
const requiredPackedFiles = [packedA.packedWorker, `assets/sc2-entry.${packedA.compressedEntrySha256.slice(0, 16)}.js.gz`];
const [aHtml, packedHtml] = (await Promise.all([original, packed].map(root => read(root, 'index.html')))).map(bytes => bytes.toString());
for (const [html, release] of [[aHtml, a], [packedHtml, packedA]]) {
  assert.ok(html.includes(stamp(app, release.manifest)) && moduleEntry(html) && cssEntry(html));
}
assert.equal(sha(await read(packed, requiredPackedFiles[0])), packedA.packedWorkerSha256);
assert.equal(sha(await read(packed, requiredPackedFiles[1])), packedA.compressedEntrySha256);
assert.ok((await read(packed, moduleEntry(packedHtml))).includes(path.basename(requiredPackedFiles[1])));
if (material128) {
  const parent = await fs.realpath(tmpdir());
  const checkRoot = await fs.mkdtemp(path.join(parent, 'v22-material-patch-'));
  try {
    for (const name of patchedPaths) {
      const { stdout } = await exec('git', ['show', 'e7402492:' + name], { cwd: workspace, windowsHide: true, encoding: 'buffer' });
      await fs.mkdir(path.dirname(path.join(checkRoot, name)), { recursive: true });
      await fs.writeFile(path.join(checkRoot, name), stdout);
    }
    await exec('git', ['apply', '--no-index', '--check', patch], { cwd: checkRoot, windowsHide: true, env: { ...process.env, GIT_CEILING_DIRECTORIES: parent } });
  } finally {
    const target = await fs.realpath(checkRoot);
    assert.equal(path.dirname(target), parent);
    assert.ok(/^v22-material-patch-[a-zA-Z0-9]+$/.test(path.basename(target)));
    await fs.rm(target, { recursive: true });
  }
} else if (fixedStep) {
  await exec('git', ['apply', '--no-index', '--check', patch], { cwd: source, windowsHide: true, env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(source) } });
} else {
  await exec('git', ['apply', '--check', patch], { cwd: source, windowsHide: true });
}
const checks = { source, original, packed, app, originalRelease: a.release, packedRelease: packedA.release,
  patchSha256: sha(await fs.readFile(patch)) };
if (mode === 'verify') {
  console.log(JSON.stringify(checks));
  process.exit(0);
}

const workParent = fixedStep || material128 ? path.dirname(source) : path.join(workspace,'reports/local');
const work = await fs.mkdtemp(path.join(workParent,variantFiles.prefix));
console.log(JSON.stringify({ work }));
const tree = path.join(work, 'frozen-source');
const rawA = path.join(work, 'app-A-proof');
const rawB = path.join(work, 'original-B');
const rebuiltPacked = path.join(work, 'packed-A-proof');
const packedB = path.join(work, 'packed-B');
const sourceItems = ['index.html', 'vite.config.ts', 'package.json', 'package-lock.json', 'tsconfig.json', 'src',
  'tools/opening-vite-plugin.mjs', 'tools/gpu-texture-vite-plugin.mjs',
  'tools/coze-web-server.mjs', 'tools/start-coze.mjs', 'tools/apply-coze-update.mjs', 'tools/backend',
  'tools/protoss-archaeology-relay-audio.json', 'tools/protoss-six-audio.json',
  'docs/project/zerg-six-design-20261120.json', 'docs/project/zerg-plague-design-20261124.json',
  'docs/project/protoss-six-units-20261126.json', 'docs/project/protoss-psionic-cards-20261126.json',
  'docs/project/protoss-unity-contract-20261127.json', 'docs/project/protoss-archaeology-contract-20261128.json',
  ...((await fs.readdir(path.join(source, 'deploy/runtime'))).filter(name => name.endsWith('.json')).map(name => `deploy/runtime/${name}`)),
];
for (const item of sourceItems) {
  const dst = path.join(tree, item);
  await fs.mkdir(path.dirname(dst), { recursive: true });
  if (material128 && item === 'src') {
    // Keep exact checkout bytes (including mixed newlines in the opening HTML) where
    // they encode the frozen blob. Exclude later files and restore edited source from Git.
    const {stdout} = await exec('git',['ls-tree','-rz','e7402492','--','src'],{cwd:workspace,windowsHide:true});
    const gitHash = bytes => createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    for (const entry of stdout.split('\0').filter(Boolean)) {
      const match = /^(?:100644|100755) blob ([a-f0-9]{40})\t(src\/.+)$/.exec(entry);
      assert.ok(match, 'Unexpected frozen source entry');
      const [,object,name] = match;
      let bytes = await read(source,name).catch(err => {if (err.code !== 'ENOENT') throw err;});
      if (!bytes || (gitHash(bytes) !== object && gitHash(Buffer.from(bytes.toString('latin1').replace(/\r\n/g,'\n'),'latin1')) !== object)) {
        bytes = (await exec('git',['cat-file','blob',object],{cwd:workspace,windowsHide:true,encoding:'buffer',maxBuffer:32*1024*1024})).stdout;
        assert.equal(gitHash(bytes),object);
      }
      await fs.mkdir(path.dirname(path.join(tree,name)),{recursive:true});
      await fs.writeFile(path.join(tree,name),bytes);
    }
    const derived = 'src/assets/runtime.generated.ts';
    await fs.copyFile(path.join(source,derived),path.join(tree,derived));
    continue;
  }
  await fs.cp(path.join(source, item), dst, { recursive: true, errorOnExist: true, force: false });
}
if (fixedStep) {
  for (const file of ['src/render/effects/source/particles.ts', 'src/render/effects/source/timeline.ts']) {
    const { stdout } = await exec('git', ['show', `e7402492:${file}`], { cwd: workspace, windowsHide: true, encoding: 'buffer' });
    await fs.writeFile(path.join(tree, file), stdout);
  }
}
assert.equal(sha(await read(tree, 'package-lock.json')), sha(await read(workspace, 'package-lock.json')), 'Installed QA workspace dependency lock differs from source');
await fs.access(path.join(tree, 'src/ui/presentation/opening.generated.html'));
await fs.access(path.join(tree, 'src/assets/runtime.generated.ts'));

async function filesIn(base, dir = '') {
  const files = [];
  for (const entry of (await fs.readdir(path.join(base, dir), { withFileTypes: true })).sort((x, y) => x.name.localeCompare(y.name))) {
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await filesIn(base, name));
    else { assert.ok(entry.isFile(), name); files.push(name); }
  }
  return files;
}

async function inventory(base) {
  return Object.fromEntries(await Promise.all((await filesIn(base)).map(async name => [name.replaceAll('\\', '/'), sha(await read(base, name))])));
}

const before = await inventory(tree);
const { build } = await import('vite');
async function compile(out) {
  const previous = process.cwd();
  try {
    process.chdir(tree);
    await build({ root: tree, configLoader: 'runner', cacheDir: path.join(work, 'vite-cache'), base: './', publicDir: false,
      build: { target: 'es2022', sourcemap: false, assetsInlineLimit: 0, outDir: out, emptyOutDir: false } });
  } finally { process.chdir(previous); }
  const files = await filesIn(out), hash = createHash('sha256');
  for (const name of files) hash.update(name).update(await read(out, name));
  for (const name of ['tools/coze-web-server.mjs', 'tools/start-coze.mjs', 'tools/apply-coze-update.mjs', ...await filesIn(tree, 'tools/backend')]) {
    hash.update(name).update(await read(tree, name));
  }
  return { files, app: hash.digest('hex') };
}

const rebuiltA = await compile(rawA);
assert.equal(rebuiltA.app, app, 'Frozen source did not reproduce the published original ID. Check source and derived opening/runtime inputs.');
for (const name of rebuiltA.files) {
  const bytes = await read(rawA, name);
  const official = name === 'index.html' ? Buffer.from(aHtml.replace(stamp(app, a.manifest), '')) : await read(original, name);
  assert.equal(sha(bytes), sha(official), name);
}
await exec('git', ['apply', '--no-index', patch], { cwd: tree, windowsHide: true,
  env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(tree) } });
const after = await inventory(tree);
assert.deepEqual(Object.keys(after), Object.keys(before));
assert.deepEqual(Object.keys(after).filter(name => before[name] !== after[name]).sort(), patchedPaths);
const rebuiltB = await compile(rawB);
assert.notEqual(rebuiltB.app, app);
assert.deepEqual(await inventory(tree), after);
const bHtml = (await read(rawB, 'index.html')).toString();
assert.ok(moduleEntry(bHtml));
const htmlShape = html => html.replace(moduleEntry(html), '<ENTRY>');
assert.equal(htmlShape(bHtml), htmlShape(aHtml.replace(stamp(app, a.manifest), '')), 'Non-program HTML or CSS reference differs');
for (const name of rebuiltB.files.filter(name => !name.endsWith('.js') && name !== 'index.html')) {
  assert.equal(sha(await read(rawB, name)), sha(await read(rawA, name)), name);
}
await fs.writeFile(path.join(rawB, 'index.html'), bHtml.replace('<head>', `<head>${stamp(rebuiltB.app, a.manifest)}`));
await fs.copyFile(path.join(original, a.manifest), path.join(rawB, a.manifest));
await fs.copyFile(path.join(original, 'runtime-config.json'), path.join(rawB, 'runtime-config.json'));
await fs.writeFile(path.join(rawB, 'web-release.json'), JSON.stringify({ ...a, appBuildId: rebuiltB.app }, null, 2));

async function pack(out, web) {
  await fs.mkdir(path.join(out, 'assets'), { recursive: true });
  for (const name of packedSeed) await fs.copyFile(path.join(packed, name), path.join(out, name));
  const result = await exec(process.execPath, ['tools/update-compressed-game.mjs', out, web], { cwd: workspace, windowsHide: true });
  return JSON.parse(result.stdout);
}

await pack(rebuiltPacked, original);
assert.deepEqual(await json(rebuiltPacked, 'web-release.json'), packedA);
for (const name of ['index.html', moduleEntry(packedHtml), cssEntry(packedHtml), ...requiredPackedFiles]) {
  assert.equal(sha(await read(rebuiltPacked, name)), sha(await read(packed, name)), `Frozen compressed A mismatch: ${name}`);
}
const packedCandidate = await pack(packedB, rawB);
assert.deepEqual([packedCandidate.appBuildId, packedCandidate.resourceRelease, packedCandidate.workerSha256],
  [rebuiltB.app, packedA.release, packedA.packedWorkerSha256]);
const proof = { ...checks, work, candidateOriginal: rawB, candidatePacked: packedB, candidateApp: rebuiltB.app,
  originalEntry: moduleEntry(aHtml), originalCandidateEntry: moduleEntry(bHtml), packedCandidate,
  sourceChanges: Object.fromEntries(patchedPaths.map(file => [file, { old: before[file], new: after[file] }])) };
await fs.writeFile(path.join(work, 'proof.json'), JSON.stringify(proof, null, 2));
console.log(JSON.stringify(proof));
