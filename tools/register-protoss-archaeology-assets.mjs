import {spawnSync} from 'node:child_process';
import {ddsToPng} from './dds-png.mjs';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const defs=JSON.parse(await fs.readFile('tools/protoss-archaeology-models.json','utf8'));
const pack=JSON.parse(await fs.readFile('assets/private/m3-pack.json','utf8'));
const records=[];
for(const def of defs){
 const item=pack.manifest.find(m=>m.id===def.id);
 if(!item?.sourcePath||!item.sourceSha256||!item.sourceBuild)throw Error('缺失来源 '+def.id);
 const bytes=await fs.readFile(item.packedFile),hash=createHash('sha256').update(bytes).digest('hex');
 if(hash!==item.sha256)throw Error('校验失败 '+def.id);
 const gitPath='deploy/runtime/assets/'+hash+'.glb';
 await fs.mkdir(path.dirname(gitPath),{recursive:true});await fs.copyFile(item.packedFile,gitPath);
 records.push({id:def.id,kind:'model',url:item.packedFile.slice(7),status:'available',required:false,sourcePath:item.sourcePath,sourceSha256:item.sourceSha256,sourceBuild:item.sourceBuild,bytes:bytes.length,packedSha256:hash,gitPath});
}
const pins=JSON.parse(await fs.readFile('tools/protoss-archaeology-dependencies.json','utf8'));
for(const [id,file,sprite] of [
 ['fx.arc.archon.corona','glow_hot_white2.dds'],
 ['fx.arc.guardian.stone','rockdebris2_r1.dds',{columns:2,rows:2,startFrame:0,endFrame:0}],
]){
 const pin=pins.find(r=>r.installFile.endsWith('/'+file));
 const source=await fs.readFile(pin.installFile);
 if(createHash('sha256').update(source).digest('hex')!==pin.sha256)throw Error(pin.installFile);
 const bytes=ddsToPng(source),hash=createHash('sha256').update(bytes).digest('hex'),url='assets/effects/'+id+'.png',gitPath='deploy/runtime/assets/'+hash+'.png';
 await fs.mkdir('public/assets/effects',{recursive:true});await fs.writeFile('public/'+url,bytes);await fs.writeFile(gitPath,bytes);
 records.push({id,kind:'effect-texture',sprite,url,status:'available',required:false,sourcePath:pin.sourcePath,sourceSha256:pin.sha256,sourceBuild:pin.version,bytes:bytes.length,packedSha256:hash,gitPath});
}
const sounds=JSON.parse(await fs.readFile('tools/protoss-archaeology-relay-audio.json','utf8'));
const soundPins=JSON.parse(await fs.readFile('tools/protoss-archaeology-relay-audio-dependencies.json','utf8'));
for(const cue of sounds){
 const pin=soundPins.find(p=>p.sourcePath.toLowerCase().endsWith('/'+cue.path.toLowerCase()));
 if(!pin||createHash('sha256').update(await fs.readFile(pin.installFile)).digest('hex')!==pin.sha256)throw Error(cue.id);
 const result=spawnSync('python',['tools/zerg-six-audio-pcm.py',pin.installFile],{maxBuffer:8*1024*1024});
 if(result.status!==0)throw Error(result.stderr.toString());
 const bytes=result.stdout,hash=createHash('sha256').update(bytes).digest('hex'),url='assets/combat-audio/'+hash+'.wav',gitPath='deploy/runtime/assets/'+hash+'.wav';
 await fs.mkdir('public/assets/combat-audio',{recursive:true});await fs.writeFile('public/'+url,bytes);await fs.writeFile(gitPath,bytes);
 records.push({id:'audio.'+cue.id,kind:'audio',url,status:'available',required:false,sourcePath:pin.sourcePath,sourceSha256:pin.sha256,sourceBuild:pin.build,bytes:bytes.length,packedSha256:hash,gitPath});
}
await fs.writeFile('deploy/runtime/protoss-archaeology-assets.json',JSON.stringify(records,null,2)+'\n');
console.log('已登记 '+records.length+' 项原版资源');
