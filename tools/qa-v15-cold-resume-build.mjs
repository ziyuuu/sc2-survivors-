import assert from 'node:assert/strict';
import {execFile, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const cli = process.argv.slice(2);
const apparitions = cli.includes('--unit-apparitions');
const [mainArg, controlArg, packedArg] = cli.filter(arg => arg !== '--unit-apparitions');
assert.ok(mainArg && controlArg, 'Usage: node tools/qa-v15-cold-resume-build.mjs <main worktree> <original control> [packed control] [--unit-apparitions]');
const repo = fileURLToPath(new URL('../', import.meta.url));
const main = await fs.realpath(mainArg);
const control = await fs.realpath(controlArg);
const frozen = 'b4d2f1ce';
const id = '3dc90c9100d6193e1a2bce92d161ec2e882c9d1c6a5603b9441685842a220aa0';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const run = promisify(execFile);
const git = (...args) => run('git', ['-C', main, ...args], {windowsHide: true, encoding: 'buffer', maxBuffer: 2 ** 20});
const sourceCommit = (await git('rev-parse', frozen + '^{commit}')).stdout.toString().trim();
const release = await read(path.join(control, 'web-release.json'));
assert.deepEqual([release.appBuildId, release.runSchema, release.release, release.fileCount], [id, 32,
 '2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8', 4175]);
const baselineStamp = stamp(id);
const controlHtml = await fs.readFile(path.join(control, 'index.html'), 'utf8');
assert.ok(controlHtml.includes(baselineStamp));
const manifest = await read(path.join(control, release.manifest));
assert.equal(sha(JSON.stringify(manifest.assets)), release.release);

const local = await fs.realpath(path.join(repo, 'reports/local'));
const work = await fs.mkdtemp(path.join(local, 'v15-cold-resume-build-'));
const source = path.join(work, 'source'), candidate = path.join(work, 'original');
console.log(JSON.stringify({work, sourceCommit}));
try {
 await fs.mkdir(source);
 const manifestInputs = (await git('ls-tree', '-r', '--name-only', sourceCommit, '--', 'deploy/runtime')).stdout.toString()
  .split(/\r?\n/).filter(file => /^deploy\/runtime\/[^/]+\.json$/.test(file));
 const hashInputs = ['tools/coze-web-server.mjs', 'tools/start-coze.mjs', 'tools/apply-coze-update.mjs'];
 const qaInputs = ['src', 'index.html', 'vite.config.ts', 'tsconfig.json', 'package.json', 'package-lock.json', 'tools/backend',
  ...hashInputs, 'tools/opening-vite-plugin.mjs', 'tools/gpu-texture-vite-plugin.mjs', 'tools/import-opening-reference.mjs',
  'preview/opening-20261007/source.html', ...manifestInputs, 'docs/project/zerg-six-design-20261120.json',
  'docs/project/zerg-plague-design-20261124.json', 'docs/project/protoss-six-units-20261126.json',
  'docs/project/protoss-psionic-cards-20261126.json', 'docs/project/protoss-unity-contract-20261127.json',
  'docs/project/protoss-archaeology-contract-20261128.json', 'tools/protoss-archaeology-relay-audio.json', 'tools/protoss-six-audio.json'];
 const archive = localChild('git', ['-C', main, 'archive', '--format=tar', sourceCommit, '--', ...qaInputs], ['ignore', 'pipe', 'inherit']);
 const extract = localChild('tar.exe', ['-xf', '-', '-C', source], ['pipe', 'ignore', 'inherit']);
 await Promise.all([archive.exit, extract.exit, pipeline(archive.child.stdout, extract.child.stdin)]);
 const generated = 'src/assets/runtime.generated.ts';
 const generatedBytes = await fs.readFile(path.join(main, generated));
 assert.match(generatedBytes.toString(), /export const RUNTIME_ASSETS/);
 await fs.writeFile(path.join(source, generated), generatedBytes, {flag: 'wx'});
 const roster = 'tools/backend/family-roster.mjs';
 const rosterBlob = (await git('cat-file', 'blob', sourceCommit + ':' + roster)).stdout;
 await fs.writeFile(path.join(source, roster), rosterBlob);
 await run(process.execPath, ['tools/import-opening-reference.mjs'], {cwd: source, windowsHide: true});
 const backendInputs = [...hashInputs, ...await files(source, 'tools/backend')];

 const assets = new Set(Object.values(manifest.assets).map(row => row.url));
 const baselineFiles = (await files(control, 'assets')).filter(file => !assets.has(file.replaceAll('\\', '/')));
 assert.ok(baselineFiles.length && baselineFiles.every(file => /\.(js|css)$/.test(file)));
 const proof = createHash('sha256');
 for (const file of baselineFiles) proof.update(file).update(await fs.readFile(path.join(control, file)));
 proof.update('index.html').update(controlHtml.replace(baselineStamp, ''));
 await appendSources(proof, backendInputs);
 assert.equal(proof.digest('hex'), id, 'Frozen backend and published application hashes differ');

 const patch = path.join(repo, apparitions ? 'tools/fixtures/v15-unit-apparition-demand.patch' : 'tools/fixtures/v15-cold-resume-skip-campaign-map.patch');
 const patchEnv = {...process.env, GIT_CEILING_DIRECTORIES: work};
 const {build} = await import('vite');
 async function compile(outDir) {
  process.chdir(source);
  try {
   await build({root: source, base: './', publicDir: false, configLoader: 'runner', cacheDir: path.join(work, 'vite-cache'),
    build: {target: 'es2022', sourcemap: false, assetsInlineLimit: 0, outDir, emptyOutDir: false}});
  } finally {process.chdir(repo);}
  const hash = createHash('sha256');
  for (const file of await files(outDir)) hash.update(file).update(await fs.readFile(path.join(outDir, file)));
  await appendSources(hash, backendInputs);
  return hash.digest('hex');
 }
 if (apparitions) {
  const rebuilt = await compile(path.join(work, 'reproduced-a'));
  assert.equal(rebuilt, id, 'The frozen source no longer produces the published control bytes');
  console.log(JSON.stringify({reproducedA: rebuilt}));
 }
 await run('git', ['apply', '--check', patch], {cwd: source, env: patchEnv, windowsHide: true});
 await run('git', ['apply', patch], {cwd: source, env: patchEnv, windowsHide: true});
 await run(process.execPath, [path.join(repo, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', 'tsconfig.json'],
  {cwd: source, windowsHide: true});
 const appBuildId = await compile(candidate);
 assert.notEqual(appBuildId, id);
 const html = path.join(candidate, 'index.html');
 await fs.writeFile(html, (await fs.readFile(html, 'utf8')).replace('<head>', '<head>' + stamp(appBuildId)));
 await fs.copyFile(path.join(control, release.manifest), path.join(candidate, release.manifest));
 await fs.writeFile(path.join(candidate, 'web-release.json'), JSON.stringify({...release, appBuildId}, null, 2));

 let packed;
 if (packedArg) {
  packed = path.join(work, 'compact');
  const previous = await read(path.join(packedArg, 'web-release.json'));
  assert.equal(previous.appBuildId, id);
  assert.equal(previous.sourceWebRelease, release.release);
  await fs.cp(packedArg, packed, {recursive: true, force: false, errorOnExist: true});
  console.log((await run(process.execPath, ['tools/update-compressed-game.mjs', packed, candidate],
   {cwd: repo, windowsHide: true})).stdout.trim());
 }
 console.log(JSON.stringify({sourceCommit, control, candidate, packed, appBuildId, work,
  runtimeTableSha256: sha(generatedBytes), patchSha256: sha(await fs.readFile(patch))}));
} catch (error) {
 console.error(error?.stdout, error?.stderr);
 throw error;
}

function stamp(appBuildId) {
 return `<meta name="sc2-app-build" content="${appBuildId}"><meta name="sc2-asset-manifest" content="./${release.manifest}">`;
}

function localChild(command, args, stdio) {
 const child = spawn(command, args, {stdio, windowsHide: true});
 const exit = new Promise((resolve, reject) => {
  child.once('error', reject);
  child.once('close', code => code === 0 ? resolve() : reject(Error(command + ' exited ' + code)));
 });
 return {child, exit};
}

async function files(root, folder = '') {
 const result = [];
 const entries = (await fs.readdir(path.join(root, folder), {withFileTypes: true})).sort((a, b) => a.name.localeCompare(b.name));
 for (const entry of entries) {
  const file = path.join(folder, entry.name);
  if (entry.isDirectory()) result.push(...await files(root, file));
  else { assert.ok(entry.isFile(), file); result.push(file); }
 }
 return result;
}

async function appendSources(hash, sourceFiles) {
 for (const file of sourceFiles) hash.update(file).update(await fs.readFile(path.join(source, file)));
}
