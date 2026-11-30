import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {ddsToPng} from './dds-png.mjs';
import {createHash} from 'node:crypto';
const registry='deploy/runtime/protoss-six-assets.json',digest=b=>createHash('sha256').update(b).digest('hex');
if(process.argv.includes('--register')){
 const definitions=JSON.parse(await fs.readFile('tools/protoss-six-models.json','utf8'));
 const pack=JSON.parse(await fs.readFile('assets/private/m3-pack.json','utf8'));
 const records=[];
 for(const d of definitions.filter(d=>d.id.startsWith('model.'))){
  const r=pack.manifest.find(r=>r.id===d.id);
  if(!r?.sourcePath||!r.sourceSha256||!r.sourceBuild)throw Error('缺少原版来源 '+d.id);
  const bytes=await fs.readFile(r.packedFile),hash=digest(bytes);
  if(hash!==r.sha256)throw Error(d.id);
  const gitPath='deploy/runtime/assets/'+hash+'.glb';
  await fs.copyFile(r.packedFile,gitPath);
  records.push({id:r.id,kind:'model',url:r.packedFile.slice(7),status:'available',required:false,sourcePath:r.sourcePath,sourceSha256:r.sourceSha256,sourceBuild:r.sourceBuild,bytes:bytes.length,packedSha256:hash,gitPath});
 }
 for(const r of pack.manifest.filter(r=>r.id.startsWith('fx.psionic.nova.'))){
  const bytes=await fs.readFile(r.packedFile),hash=digest(bytes);
  if(hash!==r.sha256)throw Error(r.id);
  const gitPath='deploy/runtime/assets/'+hash+'.png';
  await fs.copyFile(r.packedFile,gitPath);
  records.push({id:r.id,kind:'effect-texture',url:r.packedFile.slice(7),status:'available',required:false,sourcePath:r.sourcePath,sourceSha256:r.sourceSha256,sourceBuild:r.sourceBuild,bytes:bytes.length,packedSha256:hash,gitPath,sprite:r.sprite});
 }
 const pins=JSON.parse((await fs.readFile('tools/protoss-six-dependencies.json','utf8')).replace(/^\uFEFF/,''));
 const audioPins=JSON.parse((await fs.readFile('tools/protoss-six-audio-dependencies.json','utf8')).replace(/^\uFEFF/,''));
 async function add(id,kind,url,bytes,pin){
  const packedSha256=digest(bytes),gitPath='deploy/runtime/assets/'+packedSha256+url.slice(url.lastIndexOf('.'));
  await fs.writeFile(gitPath,bytes);await fs.writeFile('public/'+url,bytes);
  records.push({id,kind,url,status:'available',required:false,sourcePath:pin.sourcePath,sourceSha256:pin.sha256,sourceBuild:pin.build??pin.version,bytes:bytes.length,packedSha256,gitPath});
 }
 for(const icon of JSON.parse(await fs.readFile('tools/protoss-six-icons.json','utf8'))){
  const pin=pins.find(p=>p.installFile.endsWith('/'+icon.name+'.dds'));const raw=await fs.readFile(pin.installFile);
  if(digest(raw)!==pin.sha256)throw Error(icon.id);
  await add(icon.id,'icon','assets/icons/'+icon.id+'.png',ddsToPng(raw),pin);
 }
 for(const cue of JSON.parse(await fs.readFile('tools/protoss-six-audio.json','utf8'))){
  const pin=audioPins.find(p=>p.sourcePath.toLowerCase().endsWith('/'+cue.path.toLowerCase()));
  if(digest(await fs.readFile(pin.installFile))!==pin.sha256)throw Error(cue.id);
  const result=spawnSync('python',['tools/zerg-six-audio-pcm.py',pin.installFile],{env:{...process.env,PYTHONPATH:[process.env.PYTHONPATH,'.cache/armed-audio-python'].filter(Boolean).join(process.platform==='win32'?';':':')},maxBuffer:8*1024*1024});
  if(result.status!==0)throw Error(result.stderr.toString());const pcm=result.stdout;
  await add('audio.'+cue.id,'audio','assets/combat-audio/'+digest(pcm)+'.wav',pcm,pin);
 }
 await fs.writeFile(registry,JSON.stringify(records,null,2)+'\n');
}
export async function loadProtossSixAssets(restore=false){
 const rows=[...JSON.parse(await fs.readFile(registry,'utf8')),...JSON.parse(await fs.readFile('deploy/runtime/protoss-archaeology-assets.json','utf8'))];
 for(const r of rows){
  const url=r.kind==='model'?'assets/animated/'+r.id+'.glb':r.kind==='effect-texture'?'assets/effects/'+r.id+'.png':r.kind==='icon'?'assets/icons/'+r.id+'.png':'assets/combat-audio/'+r.packedSha256+'.wav';
  if(r.url!==url||r.gitPath!=='deploy/runtime/assets/'+r.packedSha256+url.slice(url.lastIndexOf('.')))throw Error(r.id);
  const file='public/'+r.url;
  if(restore){await fs.mkdir(file.slice(0,file.lastIndexOf('/')),{recursive:true});await fs.copyFile(r.gitPath,file);}
  if(digest(await fs.readFile(file))!==r.packedSha256)throw Error('神族资源校验失败 '+r.id);
 }
 return rows.map(r=>({...r,packedFile:'public/'+r.url}));
}
