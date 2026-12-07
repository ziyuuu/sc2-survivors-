import * as THREE from 'three';
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {httpStore} from '../../assets/http-store';
import {graphicsPreferences,optimizedGraphics,type GraphicsTier} from '../../platform/graphics-profile';
import {imageDecodeLane,modelDecodeLane} from '../../platform/preparation-budget';
import {SharedImageSources} from './shared-image-sources';
import {originalEmbeddedBitmapSharing} from './original-embedded-bitmaps';
import {gltfImageIdentities} from './gltf-image-identities';
import {gpuTexture,gpuTextureReport,invalidateGpuTextureSource} from './gpu-textures';

type Binding={id:string;image?:number;source:THREE.Texture['source'];textures:WeakRef<THREE.Texture>[]};
let swapping=false;
const bindings=new Map<THREE.Texture['source'],Binding>(),gltfUrls=new WeakMap<GLTF,string>();
const externalImages=new SharedImageSources();
const shareOriginalEmbeddedBitmaps=originalEmbeddedBitmapSharing();
// Material-header repairs preserve image indices and binary image payloads.
const repairedModelHashes=new WeakMap<ArrayBuffer,string>();
export function identifyRepairedModel(bytes:ArrayBuffer,verifiedSourceHash:string){repairedModelHashes.set(bytes,verifiedSourceHash);}
export const textureMetrics={decodedPixels:0,swaps:0,rollbacks:0};
export function pruneRetiredTextureBindings(){for(const [source,b]of bindings){b.textures=b.textures.filter(r=>r.deref());if(!b.textures.length)bindings.delete(source);}}
export function textureReport(){
 pruneRetiredTextureBindings();let liveVariantPixels=0,residentEstimate=0;
 for(const [source,binding] of bindings){
  const im=source.data as {width?:number;height?:number},pixels=(im?.width??0)*(im?.height??0);
  const texture=binding.textures[0]?.deref();
  const payload=texture?.mipmaps?.reduce((sum,mip)=>sum+('data' in mip&&ArrayBuffer.isView(mip.data)?mip.data.byteLength:0),0);
  liveVariantPixels+=pixels;residentEstimate+=payload||Math.ceil(pixels*4*(texture?.generateMipmaps?4/3:1));
 }
 return {...textureMetrics,gpu:gpuTextureReport(),externalImages:{...externalImages.metrics},liveVariantPixels,liveVariantSources:bindings.size,residentEstimate,rgbaMipEstimate:Math.round(liveVariantPixels*4*4/3)};
}
export function trackTexture<T extends THREE.Texture>(texture:T,id:string,image?:number){
 if(!optimizedGraphics()||!httpStore()?.manifest.assets[id]?.variants||texture instanceof THREE.CubeTexture)return texture;
 let binding=bindings.get(texture.source);if(!binding){binding={id,image,source:texture.source,textures:[]};bindings.set(texture.source,binding);const im=texture.image as {width?:number;height?:number}|undefined;textureMetrics.decodedPixels+=(im?.width??0)*(im?.height??0);}
 if(!binding.textures.some(r=>r.deref()===texture)){binding.textures.push(new WeakRef(texture));texture.addEventListener('dispose',()=>{if(swapping)return;const current=bindings.get(texture.source);if(current){current.textures=current.textures.filter(r=>r.deref()&&r.deref()!==texture);if(!current.textures.length)bindings.delete(current.source);}});}return texture;
}
export function trackedClone(texture:THREE.Texture){const clone=texture.clone(),b=bindings.get(texture.source);if(b)trackTexture(clone,b.id,b.image);return clone;}
export function registerGltfTextures(g:GLTF,url?:string){
 if(url)gltfUrls.set(g,url);const store=httpStore(),id=store?.idForUrl(url??gltfUrls.get(g)??'');
 for(const [object,association]of g.parser.associations??[]){
  if(!(object instanceof THREE.Texture))continue;const index=(association as {textures?:number}).textures;if(index===undefined)continue;
  const info=g.parser.json.textures?.[index],image=info?.extensions?.EXT_texture_webp?.source??info?.source,definition=g.parser.json.images?.[image];
  if(definition?.bufferView!==undefined){if(id)trackTexture(object,id,image);}
  else if(definition?.uri){const resolved=g.parser.options.manager.resolveURL(THREE.LoaderUtils.resolveURL(definition.uri,g.parser.options.path)),externalId=store?.idForUrl(resolved);if(externalId)trackTexture(object,externalId);}
 }
}
export class ManagedTextureLoader extends THREE.TextureLoader {
 override async loadAsync(url:string,onProgress?:(event:ProgressEvent)=>void){
  if(!optimizedGraphics())return super.loadAsync(url,onProgress);
  const id=httpStore()?.idForUrl(url),decode=()=>imageDecodeLane.run(()=>super.loadAsync(url,onProgress));
  if(!id)return decode();
  // Samplers remain independent while identical asset URLs share their decoded pixels.
  const key=JSON.stringify(['standalone',id,url,this.crossOrigin]);
  const texture=await externalImages.texture(key,decode) as THREE.Texture<HTMLImageElement>;
  return trackTexture(texture,id);
 }
}
export class ManagedGLTFLoader extends GLTFLoader {
 constructor(manager?:THREE.LoadingManager){super(manager);this.register(parser=>{
  const load=parser.loadImageSource.bind(parser);
  parser.loadImageSource=async(index,loader)=>{
   const definition=parser.json.images[index],decode=()=>optimizedGraphics()?imageDecodeLane.run(()=>load(index,loader)):load(index,loader);
   // Embedded images remain parser-owned: different models may have different
   // quality variants even when the current bytes happen to match.
   if(definition.bufferView!==undefined||!definition.uri)return decode();
   const url=parser.options.manager.resolveURL(THREE.LoaderUtils.resolveURL(definition.uri,parser.options.path));
   const bitmap=loader as THREE.ImageBitmapLoader;
   const key=JSON.stringify([url,bitmap.isImageBitmapLoader===true?bitmap.options:'image']);
   const texture=await externalImages.texture(key,decode);
   texture.userData={...definition.extras,mimeType:definition.mimeType};
   const id=httpStore()?.idForUrl(url);return id?trackTexture(texture,id):texture;
  };
  return {name:'sc2_image_decode_budget'};
 });if(!optimizedGraphics()&&httpStore())this.register(shareOriginalEmbeddedBitmaps);}
 override parse(data:ArrayBuffer|string,path:string,onLoad:(g:GLTF)=>void,onError?:(event:ErrorEvent)=>void){
  const store=httpStore();
  if(!optimizedGraphics()||!store||typeof data==='string'){super.parse(data,path,onLoad,onError);return;}
  const repaired=repairedModelHashes.get(data);
  const hashJob=repaired?Promise.resolve(repaired):crypto.subtle.digest('SHA-256',data).then(digest=>[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join(''));
  void hashJob.then(hash=>{
   const identities=gltfImageIdentities(store.manifest,hash);
   if(!identities){super.parse(data,path,onLoad,onError);return;}
   const plugin=(parser:import('three/addons/loaders/GLTFLoader.js').GLTFParser)=>{
    const load=parser.loadImageSource.bind(parser);
    parser.loadImageSource=async(index,loader)=>{
     const identity=identities[index],definition=parser.json.images[index];if(!identity||definition.bufferView===undefined)return load(index,loader);
     const bitmap=loader as THREE.ImageBitmapLoader,key=JSON.stringify(['embedded',identity,bitmap.isImageBitmapLoader===true?bitmap.options:'image']);
     const texture=await externalImages.texture(key,async()=>await imageDecodeLane.run(()=>gpuTexture(identity.split(':')[1]))??load(index,loader));texture.userData={...definition.extras,mimeType:definition.mimeType};return texture;
    };
    return {name:'sc2_shared_embedded_images'};
   };
   // GLTFLoader constructs its parser synchronously. The closure belongs to this
   // parse only, including when a loader has several pending requests.
   this.register(plugin);try{super.parse(data,path,onLoad,onError);}finally{this.unregister(plugin);}
  }).catch(error=>{if(onError)onError(error);else console.error(error);});
 }
 override async loadAsync(url:string,onProgress?:(event:ProgressEvent)=>void){const work=async()=>{const g=await super.loadAsync(url,onProgress);registerGltfTextures(g,url);return g;};return optimizedGraphics()?modelDecodeLane.run(work):work();}
}
function imageBlob(bytes:ArrayBuffer,index:number){
 const view=new DataView(bytes),length=view.getUint32(12,true),j=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length))),image=j.images[index],v=j.bufferViews[image.bufferView],start=28+length+(v.byteOffset??0);
 return new Blob([bytes.slice(start,start+v.byteLength)],{type:image.mimeType});
}
async function readImage(binding:Binding,tier:GraphicsTier){
 const store=httpStore()!,url=await store.urlForTier(binding.id,tier);
 return imageDecodeLane.run(async()=>{
  if(binding.image===undefined)return new THREE.TextureLoader().loadAsync(url);
  const identity=store.record(binding.id,tier)?.imageSources?.[binding.image];
  const compressed=identity?await gpuTexture(identity.hash):null;if(compressed)return compressed;
  const r=await fetch(url);if(!r.ok)throw Error('贴图读取失败');const blob=imageBlob(await r.arrayBuffer(),binding.image);
  const texture=new THREE.Texture(await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'}));texture.flipY=false;return texture;
 });
}
function swap(binding:Binding,payload:THREE.Texture){
 externalImages.invalidate(binding.source);invalidateGpuTextureSource(binding.source);
 const image=payload.image,previous=binding.source.data as {close?:()=>void}|undefined;binding.source.data=image;
 swapping=true;try{for(const ref of binding.textures){const t=ref.deref();if(t){
  t.dispose();
  // Materials retain wrapper identity and sampler/UV settings. Pixel storage,
  // constructor/clone behavior and GPU upload flags must change together.
  Object.setPrototypeOf(t,Object.getPrototypeOf(payload));
  for(const flag of ['isCompressedTexture','isCompressedArrayTexture','isDataTexture','isDataArrayTexture','isData3DTexture']){delete (t as any)[flag];if((payload as any)[flag])(t as any)[flag]=true;}
  t.mipmaps=payload.mipmaps;t.format=payload.format;t.type=payload.type;t.internalFormat=payload.internalFormat;t.generateMipmaps=payload.generateMipmaps;t.unpackAlignment=payload.unpackAlignment;t.premultiplyAlpha=payload.premultiplyAlpha;t.needsUpdate=true;
 }}}finally{swapping=false;}
 // Three clones share Source. All registered wrappers now refer to the new image.
 binding.source.needsUpdate=true;if(previous&&previous!==image&&typeof previous.close==='function')previous.close();
 textureMetrics.swaps++;
}
/** Only called inside the existing preparation gate. Encoded bytes are staged;
 * images replace one at a time, rather than holding two full decoded sets. */
export async function applyPendingTextureTier(cancelled:()=>boolean=()=>false){
 const store=httpStore(),tier=graphicsPreferences().texture;if(!optimizedGraphics()||!store||store.activeTier===tier)return;
 const old=store.activeTier,live=[...bindings.values()].filter(b=>b.textures.some(r=>r.deref())),changed:Binding[]=[];
 // Verify all new encoded resources before changing the first live material.
 try{for(const id of new Set([...Object.keys(store.urls),...live.map(b=>b.id)])){if(cancelled())throw Error('贴图准备已取消');await store.urlForTier(id,tier);}
  for(const b of live){if(cancelled())throw Error('贴图准备已取消');
   const before=store.record(b.id,old),after=store.record(b.id,tier);
   // Unchanged normal/specular pixels (including compressed sidecars) need no
   // allocation or type replacement when only color resolution changes.
   if(before?.sha256===after?.sha256||b.image!==undefined&&before?.imageSources?.[b.image]?.hash&&before.imageSources[b.image]!.hash===after?.imageSources?.[b.image]?.hash)continue;
   const image=await readImage(b,tier);swap(b,image);bindings.set(b.source,b);changed.push(b);await new Promise<void>(r=>setTimeout(r,0));}
  store.commitTier(tier);store.releaseOldVariants();
 }catch(error){for(const b of changed){swap(b,await readImage(b,old));bindings.set(b.source,b);}store.releaseOldVariants();textureMetrics.rollbacks++;throw error;}
}
export function textureTierPending(){const store=httpStore();return optimizedGraphics()&&!!store&&store.activeTier!==graphicsPreferences().texture;}
