/** Build the isolated candidate against the verified original and packed controls. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';

assert.equal(process.argv.length, 5, 'Usage: node tools/qa-v15-build-wave-candidate.mjs <isolated source> <original control> <packed control>');
const [source, original, packed] = process.argv.slice(2).map(value=>path.resolve(value));
const repo = fileURLToPath(new URL('../', import.meta.url));
const local = path.resolve(repo,'reports/local');
const relative = path.relative(local,source);
assert.match(relative,/^v15-wave-readiness-[^/\\]+[/\\]source$/);
assert.equal(await fs.realpath(source),source,'The isolated source must have a physical path');
const work = path.dirname(source), web = path.join(work,'candidate-original'), compact = path.join(work,'candidate-compact');
for(const directory of [web,compact])assert.equal(await fs.stat(directory).then(()=>true,()=>false),false,directory);
const read = async file=>JSON.parse(await fs.readFile(file,'utf8'));
const release = await read(path.join(original,'web-release.json'));
const packedRelease = await read(path.join(packed,'web-release.json'));
assert.equal(packedRelease.appBuildId,release.appBuildId);
assert.equal(packedRelease.runSchema,release.runSchema);
assert.equal(packedRelease.sourceWebRelease,release.release);

process.chdir(source);
await build({root:source,base:'./',publicDir:false,build:{target:'es2022',sourcemap:false,assetsInlineLimit:0,outDir:web,emptyOutDir:false}});
const app = createHash('sha256');
async function hashTree(folder,root){
 for(const entry of (await fs.readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const filename=path.join(folder,entry.name);
  if(entry.isDirectory())await hashTree(filename,root);
  else app.update(path.relative(root,filename)).update(await fs.readFile(filename));
 }
}
await hashTree(web,web);
for(const file of ['tools/coze-web-server.mjs','tools/start-coze.mjs','tools/apply-coze-update.mjs'])
 app.update(file).update(await fs.readFile(file));
await hashTree(path.join(source,'tools/backend'),source);
const appBuildId = app.digest('hex');
assert.notEqual(appBuildId,release.appBuildId,'Candidate app is identical to the control');

const manifest = await read(path.join(original,release.manifest));
assert.equal(manifest.release,release.release);
const files = new Set();
for(const entry of Object.values(manifest.assets)){
 if(files.has(entry.url))continue;
 files.add(entry.url);
 assert.match(entry.url,/^assets\/[0-9a-f]{64}\.[a-z0-9]+$/);
 const bytes = await fs.readFile(path.join(original,entry.url));
 assert.equal(bytes.length,entry.bytes,entry.url);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256,entry.url);
 await fs.writeFile(path.join(web,entry.url),bytes,{flag:'wx'});
}
for(const file of [release.manifest,'runtime-config.json'])await fs.copyFile(path.join(original,file),path.join(web,file));
const index = path.join(web,'index.html');
const html = (await fs.readFile(index,'utf8')).replace('<head>',`<head><meta name="sc2-app-build" content="${appBuildId}"><meta name="sc2-asset-manifest" content="./${release.manifest}">`);
assert.ok(html.includes('id="battle"')&&html.includes('type="module"'));
await fs.writeFile(index,html);
const schemaSource=await fs.readFile(path.join(source,'src/simulation/persistence/run-snapshot.ts'),'utf8');
assert.equal(Number(/export\s+const\s+RUN_SCHEMA\s*=\s*(\d+)\s*;/.exec(schemaSource)?.[1]),release.runSchema);
await fs.writeFile(path.join(web,'web-release.json'),JSON.stringify({...release,appBuildId},null,2));

await fs.cp(packed,compact,{recursive:true,force:false,errorOnExist:true});
process.chdir(repo);
execFileSync(process.execPath,['tools/update-compressed-game.mjs',compact,web],{stdio:'inherit'});
console.log(JSON.stringify({appBuildId,originalAssets:files.size,web,compact}));
