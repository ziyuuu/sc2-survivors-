import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {createReadStream,existsSync} from 'node:fs';
import {stat} from 'node:fs/promises';
import {build} from 'vite';

const root=fileURLToPath(new URL('../',import.meta.url));
const folder='preview/zerg-plague-20261124';
const output=path.join(root,'reports/local/plague-showcase-serving');
const publicRoot=path.join(root,'public');
const gallery=folder+'/cards.html';
if(process.argv.includes('--build-only')||process.argv.includes('--rebuild')||!existsSync(path.join(output,gallery))){
 await build({root,base:'/',publicDir:false,configFile:path.join(root,'vite.config.ts'),build:{
  outDir:output,emptyOutDir:false,assetsDir:'review-js',target:'es2022',
  rollupOptions:{input:[path.join(root,gallery),path.join(root,folder,'index.html'),path.join(root,folder,'matrix.html')]},
 }});
}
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
  const details=await stat(file);
  if(!details.isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Content-Length':details.size,'Cache-Control':route.startsWith('/review-js/')?'public, max-age=31536000, immutable':assets?'private, max-age=3600':'no-cache'});
  if(req.method==='HEAD')res.end();else createReadStream(file).on('error',()=>res.destroy()).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
server.listen(15324,'127.0.0.1',()=>console.log('瘟疫侵蚀　http://127.0.0.1:15324/'+gallery));
