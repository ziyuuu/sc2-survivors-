import assert from 'node:assert/strict';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {startFrameStableDocument} from './frame-stable-document.mjs';

const [source, output, programRoot = source] = process.argv.slice(2);
assert.ok(source && output && path.extname(output).toLowerCase() === '.html', 'Usage: node tools/build-frame-stable-html.mjs <packed assets> <new file.html> [packed program directory]');
const read = name => fs.readFile(path.join(source,name));
const readProgram = name => fs.readFile(path.join(programRoot,name));
const sha = data => createHash('sha256').update(data).digest('hex');
const release = JSON.parse(await readProgram('web-release.json'));
const assetRelease = JSON.parse(await read('web-release.json'));
for (const field of ['release','manifest','fileCount','runSchema']) assert.equal(release[field],assetRelease[field],field);
const proof = JSON.parse(await read('compressed-resource-provenance.json'));
const manifestBytes = await read(release.manifest);
assert.equal(sha(manifestBytes),proof.packedManifestSha256);
const manifest = JSON.parse(manifestBytes);
assert.equal(manifest.release,release.release);
const sourceIndex = (await read('sites-pack-index.js')).toString();
assert.equal(sha(sourceIndex),proof.packIndexSha256);
const index = JSON.parse(/^self\.SC2_PACK_INDEX=([\s\S]*);\s*$/.exec(sourceIndex)[1]);
let html = (await readProgram('index.html')).toString();
const style = /<link rel="stylesheet"[^>]*href="\.\/([^"]+\.css)"[^>]*>/;
const launcher = /<script type="module"[^>]*src="\.\/([^"]+\.js)"[^>]*><\/script>/;
assert.ok(html.includes(release.appBuildId) && html.includes(release.manifest));
const css = (await readProgram(style.exec(html)[1])).toString();
const launchCode = (await readProgram(launcher.exec(html)[1])).toString();
const scriptName = 'sc2-entry.'+release.compressedEntrySha256.slice(0,16)+'.js.gz';
assert.ok(launchCode.includes(scriptName));
const program = await readProgram('assets/'+scriptName);
assert.equal(sha(program),release.compressedEntrySha256);
const unpackedProgram = gunzipSync(program);
assert.ok(unpackedProgram.includes('__SC2_SINGLE_FILE__') && unpackedProgram.includes('sc2-survivors-saves-single-file-recovery-v1'),
  'This program predates offline save recovery. Supply the packed program rebuilt from the current game source.');
const programHash = sha(unpackedProgram);
html = html.replace(style,()=>'<style>'+css+'</style>').replace(launcher,'');
assert.ok(html.includes('</body>'));
html = html.slice(0,html.indexOf('</body>'));
const rows = new Map();
for (const record of Object.values(manifest.assets).flatMap(a=>[a,...Object.values(a.variants??{})]).concat(Object.values(manifest.gpuTextures??{}))) {
  assert.match(record.url,/^assets\/[a-f0-9]{64}\.[a-z0-9]+$/);
  assert.ok(record.url.startsWith('assets/'+record.sha256+'.'));
  const old = rows.get(record.url);
  if (old) assert.ok(old.sha256===record.sha256 && old.bytes===record.bytes && old.mime===record.mime);
  rows.set(record.url,record);
}
assert.equal(rows.size,release.fileCount);
const sorted = [...rows.values()].sort((a,b)=>(index[a.url]?.[0]??a.url).localeCompare(index[b.url]?.[0]??b.url));
await fs.mkdir(path.dirname(path.resolve(output)),{recursive:true});
await assert.rejects(fs.access(output),{code:'ENOENT'});
const temporary=output+'.building';
const handle=await fs.open(temporary,'wx'),digest=createHash('sha256');
let written=0;
async function write(value){const bytes=Buffer.from(value);await handle.writeFile(bytes);digest.update(bytes);written+=bytes.length;}
async function emit(key,mime,data,gzip){assert.match(mime,/^[\w.+-]+\/[\w.+-]+$/);await write('<script type="application/octet-stream" data-file="'+key+'" data-mime="'+mime+'" data-gzip="'+(gzip?'1':'0')+'">'+data.toString('base64')+'</script>\n');}
try {
  await write(html+'\n<script id="sc2-file-manifest" type="application/json">'+manifestBytes.toString().replace(/</g,'\\u003c')+'</script>\n');
  const seen=new Set();
  let bundleName, bundle;
  for(const row of sorted){
    const slice=index[row.url];
    let data,encoded=false;
    if(slice){
      const [name,offset,length,,canBeGzip]=slice;
      assert.match(name,/^(?:bundle-[a-z]+|gpu-textures|tutorial-(?:[a-z]+|[a-f0-9]{20}))-[a-f0-9]{20}\.bin$/);
      if(name!==bundleName){bundle=await read('assets/'+name);assert.ok(name.endsWith(sha(bundle).slice(0,20)+'.bin'));bundleName=name;}
      assert.ok(Number.isSafeInteger(offset)&&Number.isSafeInteger(length)&&offset>=0&&length>0&&offset+length<=bundle.length);
      data=bundle.subarray(offset,offset+length);encoded=canBeGzip&&data[0]===31&&data[1]===139;
    }else data=await read(row.url);
    const plain=encoded?gunzipSync(data):data;
    assert.equal(plain.length,row.bytes,row.url);assert.equal(sha(plain),row.sha256,row.url);
    if(seen.has(row.sha256))continue;
    seen.add(row.sha256);await emit(row.sha256,row.mime,data,encoded);
  }
  for(const [name,mime] of [['basis_transcoder.js','text/javascript'],['basis_transcoder.wasm','application/wasm']]){
    await emit(name,mime,gzipSync(await read('basis/'+name)) ,true);
  }
  await emit('entry','text/javascript',program,true);
  const boot='('+startFrameStableDocument.toString()+')('+JSON.stringify(release.manifest)+','+JSON.stringify(programHash)+')';
  await write('<script type="module">'+boot+'.catch(error=>{console.error(error);document.getElementById("interface").textContent="离线启动失败 · "+error.message;});</script></body></html>');
  await handle.close();await fs.copyFile(temporary,output,constants.COPYFILE_EXCL);await fs.unlink(temporary);
  console.log(JSON.stringify({output,bytes:written,sha256:digest.digest('hex'),app:release.appBuildId,files:rows.size,assets:Object.keys(manifest.assets).length}));
}catch(error){await handle.close().catch(()=>{});await fs.rm(temporary,{force:true});throw error;}
