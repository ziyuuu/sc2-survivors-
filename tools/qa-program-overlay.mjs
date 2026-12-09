// Compile just the Web program for comparisons against a verified original resource root.
// The formal publisher continues to verify and emit the complete resource payload.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'vite';

const [sourceArg, controlArg, outputArg] = process.argv.slice(2);
assert.ok(sourceArg && controlArg && outputArg,'Usage: qa-program-overlay.mjs <source> <original Web control> <new output>');
const source=await fs.realpath(sourceArg), control=await fs.realpath(controlArg), output=path.resolve(outputArg);
const release=JSON.parse(await fs.readFile(path.join(control,'web-release.json'),'utf8'));
assert.ok(!release.packedWorker && /^[a-f0-9]{64}$/.test(release.release));
assert.equal(release.manifest,`asset-manifest.${release.release}.json`);
const manifestBytes=await fs.readFile(path.join(control,release.manifest));
const assets=JSON.parse(manifestBytes).assets;
assert.equal(createHash('sha256').update(JSON.stringify(assets)).digest('hex'),release.release);
const stamp=id=>`<meta name="sc2-app-build" content="${id}"><meta name="sc2-asset-manifest" content="./${release.manifest}">`;

async function list(root,sub='') {
  const out=[];
  const entries=await fs.readdir(path.join(root,sub),{withFileTypes:true});
  for(const e of entries.sort((a,b)=>a.name.localeCompare(b.name))) {
    const name=path.join(sub,e.name);
    if(e.isDirectory()) out.push(...await list(root,name));
    else {assert.ok(e.isFile());out.push(name);}
  }
  return out;
}

async function programId(root,html,files) {
  const hash=createHash('sha256');
  for(const name of files) hash.update(name).update(await fs.readFile(path.join(root,name)));
  hash.update('index.html').update(html);
  for(const name of ['tools/coze-web-server.mjs','tools/start-coze.mjs','tools/apply-coze-update.mjs',...await list(source,'tools/backend')])
    hash.update(name).update(await fs.readFile(path.join(source,name)));
  return hash.digest('hex');
}

const payload=new Set(Object.values(assets).map(a=>a.url));
const controlHtml=await fs.readFile(path.join(control,'index.html'),'utf8');
assert.ok(controlHtml.includes(stamp(release.appBuildId)));
const codeFiles=(await list(control,'assets')).filter(n=>!payload.has(n.replaceAll('\\','/')));
assert.ok(codeFiles.length && codeFiles.every(n=>/\.(js|css)$/.test(n)));
assert.equal(await programId(control,controlHtml.replace(stamp(release.appBuildId),''),codeFiles),release.appBuildId,
  'The source and control must use the same build identity inputs');
await fs.mkdir(output); // Refuse to overwrite any existing program or control.
process.chdir(source);
await build({root:source,base:'./',publicDir:false,build:{target:'es2022',sourcemap:false,assetsInlineLimit:0,outDir:output,emptyOutDir:false}});
const html=await fs.readFile(path.join(output,'index.html'),'utf8');
const appBuildId=await programId(output,html,await list(output,'assets'));
assert.ok(html.includes('<head>') && html.includes('type="module"') && !html.includes('name="sc2-app-build"'));
await fs.writeFile(path.join(output,'index.html'),html.replace('<head>','<head>'+stamp(appBuildId)));
await fs.writeFile(path.join(output,release.manifest),manifestBytes,{flag:'wx'});
await fs.copyFile(path.join(control,'runtime-config.json'),path.join(output,'runtime-config.json'));
await fs.writeFile(path.join(output,'web-release.json'),JSON.stringify({...release,appBuildId},null,2),{flag:'wx'});
console.log(JSON.stringify({output,assetRoot:control,appBuildId,resourceRelease:release.release}));
