import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {createReadStream,existsSync} from 'node:fs';
import {stat,copyFile} from 'node:fs/promises';
import {build} from 'vite';

const root=fileURLToPath(new URL('../',import.meta.url));
const unity=process.argv.includes('--unity');
const arc=process.argv.includes('--archaeology');
const folder=arc?'preview/protoss-archaeology-20261128':unity?'preview/protoss-unity-20261127':'preview/protoss-psionic-20261126';
const output=path.resolve(root,process.env.SC2_PREVIEW_OUTPUT??(arc?'reports/local/protoss-archaeology-serving':unity?'reports/local/protoss-unity-serving':'reports/local/protoss-showcase-serving'));
const publicRoot=path.join(root,'public');
const gallery=folder+'/cards.html';
if(process.argv.includes('--campaign')){
 const {createGameServer}=await import('./coze-web-server.mjs');
 const webRoot=path.resolve(root,process.env.SC2_PROTOSS_WEB??(arc?'dist/protoss-archaeology-review':unity?'dist/protoss-unity-final-20261127':'dist/protoss-review-20261126'));
 if(!existsSync(path.join(webRoot,'web-release.json')))throw Error('请先构建 '+webRoot);
 const game=createGameServer({webRoot,backendOptions:{config:{enabled:false},maintenance:false}});
 const port=arc?15331:unity?15329:15327;game.listen(port,'127.0.0.1',()=>console.log('本地正式游戏　http://127.0.0.1:'+port+'/'));
}else{
if(process.argv.includes('--build-only')||process.argv.includes('--rebuild')||!existsSync(path.join(output,gallery))){
 await build({root,base:'/',publicDir:false,configFile:path.join(root,'vite.config.ts'),build:{
  outDir:output,emptyOutDir:false,assetsDir:'review-js',target:'es2022',
  rollupOptions:{input:[path.join(root,gallery),path.join(root,folder,'index.html')]},
 }});
}
const sheet='faction-branch-marks-20261126.svg';
await copyFile(path.join(root,'docs/project',sheet),path.join(output,folder,sheet));
if(process.argv.includes('--build-only'))process.exit(0);

const mime={'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav','.wasm':'application/wasm','.ktx2':'image/ktx2','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  let route=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  if(route==='/')route='/'+gallery;
  if(route.endsWith('/'))route+='index.html';
  const assets=route.startsWith('/assets/');
  if(!assets&&!route.startsWith('/review-js/')&&!route.startsWith('/'+folder+'/')){res.writeHead(404).end();return;}
  const base=assets?publicRoot:output,file=path.resolve(base,'.'+route),relative=path.relative(base,file);
  if(!relative||relative.startsWith('..')||path.isAbsolute(relative)){res.writeHead(404).end();return;}
  const fallback=assets&&process.env.SC2_PREVIEW_BASE_PUBLIC?path.join(process.env.SC2_PREVIEW_BASE_PUBLIC,relative):undefined;
  const served=existsSync(file)||!fallback?file:fallback;
  const details=await stat(served);
  if(!details.isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Content-Length':details.size,'Cache-Control':route.startsWith('/review-js/')?'public, max-age=31536000, immutable':assets?'private, max-age=3600':'no-cache'});
  if(req.method==='HEAD')res.end();else createReadStream(served).on('error',()=>res.destroy()).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
const port=Number(process.env.SC2_PREVIEW_PORT??(arc?15330:unity?15328:15326));server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'+gallery));
}
