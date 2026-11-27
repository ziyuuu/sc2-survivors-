import {loadTutorialAssets} from './tutorial-assets.mjs';
import {loadSixAssets} from './terran-six-assets.mjs';
import {loadProtossSixAssets} from './protoss-six-assets.mjs';
import {loadZergSixAssets} from './zerg-six-assets.mjs';
import {loadArmedSupportAssets} from './armed-support-assets.mjs';
import {loadCombatAudio} from './combat-audio-assets.mjs';
import {loadMusicAssets} from './music-assets.mjs';
import {loadFunPropAssets} from './fun-prop-assets.mjs';
import {loadMissionAssets} from './mission-assets.mjs';
import {loadIntermissionAssets} from './intermission-assets.mjs';
import {loadNativeHudAssets} from './native-hud-assets.mjs';
import {loadMaterialTextures} from './material-textures.mjs';
import {loadEnvironmentTextures} from './environment-textures.mjs';
import {loadEnvironmentScenery} from './environment-scenery.mjs';
import {loadCombatEffects} from './combat-effects-assets.mjs';
import {loadStarshipAssets} from './starship-assets.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';

const mimeTypes={glb:'model/gltf-binary',gltf:'model/gltf+json',json:'application/json',svg:'image/svg+xml',webp:'image/webp',png:'image/png',jpg:'image/jpeg',ogg:'audio/ogg',mp3:'audio/mpeg',wav:'audio/wav'};
export function releaseAssetMime(file){
 return mimeTypes[path.extname(file).slice(1).toLowerCase()]??'application/octet-stream';
}

/** Build from the locked runtime files, without reviving obsolete conversion caches. */
export async function loadBuildAssets(){
 const catalog=JSON.parse(await fs.readFile('deploy/runtime/source-assets.json','utf8'));
 const metadata=JSON.parse(await fs.readFile('deploy/runtime/build-assets.json','utf8'));
 if(metadata.version!==1||metadata.records.length!==catalog.entries.length)throw Error('Build asset metadata differs from runtime catalog');
 const byId=new Map(metadata.records.map(r=>[r.id,r])),verified=new Set();
 if(byId.size!==metadata.records.length)throw Error('Duplicate build asset ID');
 for(const row of catalog.entries){
  const r=byId.get(row.runtime.id);
  if(!r||r.packedFile!==row.packedFile||r.bytes!==row.bytes||r.packedSha256!==row.sha256||Object.entries(row.runtime).some(([key,value])=>JSON.stringify(r[key])!==JSON.stringify(value)))throw Error('Build asset identity differs: '+row.runtime.id);
  if(verified.has(r.packedFile))continue;
  const bytes=await fs.readFile(r.packedFile);
  if(bytes.length!==row.bytes||createHash('sha256').update(bytes).digest('hex')!==row.sha256)throw Error('Build resource missing or changed: '+r.packedFile);
  verified.add(r.packedFile);
 }
 const ui=JSON.parse(await fs.readFile('deploy/runtime/ui-assets.json','utf8'));
 if(ui.version!==1||createHash('sha256').update((await fs.readFile('src/assets/ui-art.generated.ts','utf8')).replace(/\r\n/g,'\n')).digest('hex')!==ui.generatedSha256)throw Error('UI registry differs');
 for(const r of ui.records){
  if(byId.has(r.id)||!r.id.startsWith('ui.paint.')&&!r.id.startsWith('ui.cover.'))throw Error('Invalid UI identity: '+r.id);
  byId.set(r.id,r);
  for(const file of [r.sourceFile,r.gitPath,r.packedFile]){
   const bytes=await fs.readFile(file),pointer=file===r.sourceFile&&bytes.length<256?bytes.toString('utf8').match(/^version https:\/\/git-lfs.github.com\/spec\/v1\r?\noid sha256:([a-f0-9]{64})\r?\nsize (\d+)\r?\n?$/):null;
   const matches=pointer?pointer[1]===r.packedSha256&&Number(pointer[2])===r.bytes:bytes.length===r.bytes&&createHash('sha256').update(bytes).digest('hex')===r.packedSha256;
   if(!matches||r.sourceSha256!==r.packedSha256)throw Error('UI resource changed: '+file);
  }
 }
 const armed=[...await loadArmedSupportAssets(),...await loadArmedSupportAssets({bio:true})].filter(r=>!byId.has(r.id));
 const zergSix=(await loadZergSixAssets()).map(r=>({...r,packedFile:'public/'+r.url}));
 const records=[...await loadTutorialAssets(),...await loadFunPropAssets(),...await loadMissionAssets(),...metadata.records,...await loadSixAssets(),...zergSix,...await loadProtossSixAssets(),...armed,...ui.records,...await loadIntermissionAssets(),...await loadNativeHudAssets(),...await loadMaterialTextures(),...await loadEnvironmentTextures(),...await loadEnvironmentScenery(),...await loadCombatEffects(),...await loadCombatAudio(),...await loadStarshipAssets(),...await loadMusicAssets()];
 if(new Set(records.map(r=>r.id)).size!==records.length)throw Error('Duplicate combined build asset ID');
 return records;
}
