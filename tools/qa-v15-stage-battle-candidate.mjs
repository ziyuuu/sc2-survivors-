/** Stage isolated game candidates with the exact original and compressed resources. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const [baseline, candidate, compactSource, compactDestination] = process.argv.slice(2).map(p => path.resolve(p));
assert.ok(baseline && candidate && compactSource && compactDestination);
assert.notEqual(baseline, candidate);
assert.notEqual(compactSource, compactDestination);
const read = async p => JSON.parse(await fs.readFile(p, 'utf8'));
const oldRelease = await read(path.join(baseline, 'web-release.json'));
const built = await read(path.join(candidate, 'web-release.json'));
assert.equal(oldRelease.runSchema, built.runSchema);
const old = await read(path.join(baseline, oldRelease.manifest));
const fresh = await read(path.join(candidate, built.manifest));
for (const [id, info] of Object.entries(fresh.assets)) assert.deepEqual(info, old.assets[id], id);
const existing = new Set(Object.values(fresh.assets).map(info => info.url));
const audited = new Set();
for (const info of Object.values(old.assets)) {
 if (existing.has(info.url) || audited.has(info.url)) continue;
 assert.match(info.url, /^assets\/[a-f0-9]{64}\.[a-z0-9]+$/);
 const bytes = await fs.readFile(path.join(baseline, info.url));
 assert.equal(bytes.byteLength, info.bytes);
 assert.equal(createHash('sha256').update(bytes).digest('hex'), info.sha256);
 await fs.writeFile(path.join(candidate, info.url), bytes, {flag: 'wx'});
 audited.add(info.url);
}
const indexPath = path.join(candidate, 'index.html');
const index = await fs.readFile(indexPath, 'utf8');
await fs.writeFile(indexPath, index.replace(built.manifest, oldRelease.manifest));
await fs.copyFile(path.join(baseline, oldRelease.manifest), path.join(candidate, oldRelease.manifest));
if (built.manifest !== oldRelease.manifest) await fs.unlink(path.join(candidate, built.manifest));
await fs.writeFile(path.join(candidate, 'web-release.json'), JSON.stringify({...oldRelease, appBuildId: built.appBuildId}, null, 2));
await fs.cp(compactSource, compactDestination, {recursive: true, force: false, errorOnExist: true});
console.log(JSON.stringify({baseline: oldRelease.appBuildId, candidate: built.appBuildId, release: oldRelease.release,
 restagedOriginalFiles: audited.size}));
