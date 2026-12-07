// Stage a versioned game into the existing Sites checkout. Previously published URLs stay present.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const [phase, gameDir, siteDir, deltaFile] = process.argv.slice(2);
assert(['plan', 'open-upload', 'activate'].includes(phase) && gameDir && siteDir && deltaFile,
  'Usage: node stage-sites-packed-release.mjs <plan|open-upload|activate> <packed public> <Site checkout> <temporary delta.json>');
const game = path.resolve(gameDir);
const site = path.resolve(siteDir);
const publicDir = path.join(site, 'public');
assert.notEqual(await fs.realpath(game), await fs.realpath(publicDir));
const readJson = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const writeJson = (file, value) => fs.writeFile(file, JSON.stringify(value, null, 2) + '\n');
const hash = data => createHash('sha256').update(data).digest('hex');
const hosting = await readJson(path.join(site, '.openai', 'hosting.json'));
assert(hosting.project_id && hosting.r2 === 'BUCKET', 'Expected an existing R2-backed Site');
const inventoryPath = path.join(site, 'delivery', 'assets.json');
const modePath = path.join(site, 'delivery', 'mode.json');
const inventory = await readJson(inventoryPath);
const mode = await readJson(modePath);
assert.equal(mode.phase, 'r2');

const release = await readJson(path.join(game, 'web-release.json'));
assert.equal(release.manifest, 'asset-manifest.' + release.release + '.json');
const manifest = await readJson(path.join(game, release.manifest));
assert.equal(manifest.release, release.release);
assert.equal(Object.keys(manifest.assets).length, release.assetCount);

const workerName = release.packedWorker;
assert.match(workerName, /^sites-sw\.[a-f0-9]{20}\.js$/);
const worker = await fs.readFile(path.join(game, workerName), 'utf8');
assert.equal(hash(worker), release.packedWorkerSha256);
const indexName = worker.match(/importScripts\("\.\/(sites-pack-index\.[a-f0-9]{20}\.js)"\)/)[1];
const indexCode = await fs.readFile(path.join(game, indexName), 'utf8');
assert.equal(indexName, 'sites-pack-index.' + hash(indexCode).slice(0, 20) + '.js');
const index = JSON.parse(indexCode.trim().replace(/^self\.SC2_PACK_INDEX=/, '').replace(/;$/, ''));
const names = [...new Set(Object.values(index).map(row => row[0]))].sort();
const staticFiles = new Set([release.manifest, 'web-release.json', 'index.html', 'runtime-config.json', 'favicon.svg',
  workerName, indexName, 'sites-sw.js', 'sites-pack-index.js']);
const missing = {};
for (const name of names) {
  assert.match(name, /^[a-z0-9-]+\.bin$/);
  const file = path.join(game, 'assets', name);
  if (!name.startsWith('bundle-')) {
    staticFiles.add('assets/' + name);
    continue;
  }
  const {size} = await fs.stat(file);
  if (Object.hasOwn(inventory, name)) {
    assert.equal(inventory[name].bytes, size, name);
    assert(inventory[name].sha256.startsWith(name.match(/-([a-f0-9]{20})\.bin$/)?.[1] ?? ''), name);
    continue;
  }
  const digest = hash(await fs.readFile(file));
  assert.equal(name.match(/-([a-f0-9]{20})\.bin$/)?.[1], digest.slice(0, 20), name);
  missing[name] = {bytes: size, sha256: digest};
}

function collectDirectAssets(value) {
  if (!value || typeof value !== 'object') return;
  if (typeof value.url === 'string' && value.url.startsWith('assets/') && !Object.hasOwn(index, value.url)) {
    assert.match(value.url, /^assets\/[a-f0-9]{64}\.[a-z0-9]+$/);
    staticFiles.add(value.url);
  }
  for (const child of Object.values(value)) collectDirectAssets(child);
}
collectDirectAssets(manifest);
for (const name of await fs.readdir(path.join(game, 'basis'))) {
  assert.match(name, /^[a-zA-Z0-9_.-]+$/);
  staticFiles.add('basis/' + name);
}
const html = await fs.readFile(path.join(game, 'index.html'), 'utf8');
assert(html.includes(release.appBuildId) && html.includes(release.manifest));
const entry = html.match(/<script type="module"[^>]*src="\.\/(assets\/index-[a-f0-9]+\.js)"/)[1];
const sheet = html.match(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[A-Za-z0-9_-]+\.css)"/)[1];
const launcher = await fs.readFile(path.join(game, entry), 'utf8');
assert(launcher.includes(workerName) && launcher.includes(indexName));
const program = 'assets/' + launcher.match(/(sc2-entry\.[a-f0-9]{16}\.js\.gz)/)[1];
assert.equal(hash(await fs.readFile(path.join(game, program))), release.compressedEntrySha256);
for (const file of [entry, sheet, program]) staticFiles.add(file);

if (phase === 'open-upload') {
  const entries = Object.keys(missing);
  if (entries.length > 0) {
    // The uploader accepts this file separately, so it only sends packets missing from the original inventory.
    await fs.mkdir(path.dirname(path.resolve(deltaFile)), {recursive: true});
    await writeJson(deltaFile, missing);
    await writeJson(inventoryPath, {...inventory, ...missing});
  } else {
    const planned = await readJson(deltaFile);
    assert(Object.keys(planned).length > 0, 'No pending resource uploads');
    for (const [name, expected] of Object.entries(planned)) assert.deepEqual(inventory[name], expected, name);
  }
  await writeJson(modePath, {...mode, uploads: true, uploadsExpireAt: Date.now() + 90 * 60 * 1000});
}
if (phase === 'activate') {
  assert.equal(Object.keys(missing).length, 0, 'Stage and verify every required R2 pack before activation');
  for (const file of staticFiles) {
    const destination = path.join(publicDir, file);
    const bytes = await fs.readFile(path.join(game, file));
    let old;
    try { old = await fs.readFile(destination); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (old?.equals(bytes)) continue;
    await fs.mkdir(path.dirname(destination), {recursive: true});
    await fs.writeFile(destination, bytes);
  }
  await writeJson(modePath, {...mode, uploads: false, uploadsExpireAt: 0});
}
console.log(JSON.stringify({phase, app: release.appBuildId, schema: release.runSchema, assets: release.assetCount,
  referencedPacks: names.length, staticFiles: staticFiles.size, newR2Packs: Object.keys(missing).length,
  newR2Bytes: Object.values(missing).reduce((a, e) => a + e.bytes, 0)}));
