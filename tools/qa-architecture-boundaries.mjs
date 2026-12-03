import assert from 'node:assert/strict';
import {build,stop} from 'esbuild';
import {chromium} from '@playwright/test';

// Two small diagnostics from the selected worktree. No game, release package or player save is opened.
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:[
 "export * as T from 'three';",
 "export {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';",
 "export {RenderPass} from 'three/addons/postprocessing/RenderPass.js';",
 "export {OutputPass} from 'three/addons/postprocessing/OutputPass.js';",
 "export {configurePlatformAssetUrl} from './src/assets/manifest';",
 "export {campaignTerrain,chooseCampaignMap} from './src/data/campaign-map';",
 "export {makeEnvironmentFullPlan} from './src/render/terrain/environment-full-plan';",
 "export {createCampaignGround} from './src/render/terrain/campaign-ground';",
 "export {pickBattle,pickMovement} from './src/render/input/battle-picking';",
 "export {World} from './src/simulation/world';",
].join('\n')},bundle:true,format:'iife',globalName:'study',write:false,logLevel:'silent'});
await stop();
const packed=process.argv.includes('--packed');
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage();
 await page.addInitScript(value=>{globalThis.__SC2_PACKED_GRAPHICS__=value;},packed);
 await page.route('http://127.0.0.1/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><style>*{margin:0}</style><canvas width="64" height="64"></canvas>'}));
 await page.goto('http://127.0.0.1/');
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 const result=await page.evaluate(async()=>{
  const {T,EffectComposer,RenderPass,OutputPass}=study;
  const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas});
  const camera=new T.OrthographicCamera(-2,2,2,-2,.1,100),scene=new T.Scene();
  camera.position.z=5;
  const plane=new T.PlaneGeometry(1,1),material=new T.MeshBasicMaterial({color:0x88ff77});
  for(const x of [-.6,.6]){const mesh=new T.Mesh(plane,material);mesh.position.x=x;scene.add(mesh);}
  const composer=new EffectComposer(renderer),output=new OutputPass();
  composer.addPass(new RenderPass(scene,camera));composer.addPass(output);
  const snapshot=()=>({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});
  composer.render(0);
  const lastPass=snapshot();
  renderer.info.autoReset=false;renderer.info.reset();
  composer.render(0);
  const wholeFrame=snapshot();
  output.dispose();composer.dispose();plane.dispose();material.dispose();renderer.dispose();

  // Only the texture bytes are stand-ins. Use the campaign's own shape, visual height function and pickers.
  const image=document.createElement('canvas');image.width=image.height=1;
  const imageURL=image.toDataURL();
  study.configurePlatformAssetUrl(()=>imageURL);
  const terrain=study.campaignTerrain(study.chooseCampaignMap(529)),plan=study.makeEnvironmentFullPlan(terrain);
  const world=new study.World({terrain,seed:529,sandbox:true,waves:false});
  const resources={textures:[],geometries:[],materials:[]};
  const {ground}=await study.createCampaignGround(terrain,resources,{placements:plan.placements,height:plan.groundHeight,softenPads:true});
  const field=new T.Scene();field.add(ground);field.updateMatrixWorld();
  const vertices=ground.geometry.getAttribute('position'),aim=new T.Vector3();
  let elevation=-1;
  for(let i=0;i<vertices.count;i++){
   const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
   if(Math.hypot(x,z)>8||Math.abs(y)<=elevation||!terrain.isOpen({x,z}))continue;
   aim.set(x,y,z);elevation=Math.abs(y);
  }
  if(elevation<0)throw Error('No open campaign vertex in the sample');
  camera.position.copy(aim).add(new T.Vector3(0,15,15));camera.lookAt(aim);camera.updateMatrixWorld();
  const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(0,0),camera);
  const hit=ray.intersectObject(ground)[0]?.point;
  if(!hit||!terrain.isOpen(hit))throw Error('Reference ray missed the open ground');
  const rect=canvas.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  const pick=()=>{
   const move=study.pickMovement(x,y,canvas,camera,field,world);
   const ability=study.pickBattle(x,y,false,canvas,camera,field,world);
   const distance=result=>result?Number(Math.hypot(result.point.x-hit.x,result.point.z-hit.z).toFixed(4)):null;
   return {abilityDistance:distance(ability),movementDistance:distance(move)};
  };
  const name=ground.name,asBuilt=pick();
  ground.name='char-traversable-ground';const recognizedNameControl=pick();ground.name=name;
  for(const group of Object.values(resources))for(const resource of new Set(group))resource.dispose();
  study.configurePlatformAssetUrl(null);
  return {lastPass,wholeFrame,terrain:{seed:529,theme:terrain.recipe.theme,name,asBuilt,recognizedNameControl}};
 });
 assert.deepEqual(result.lastPass,{calls:1,triangles:1});
 assert.deepEqual(result.wholeFrame,{calls:3,triangles:5});
 assert.deepEqual(result.terrain.recognizedNameControl,{abilityDistance:0,movementDistance:0});
 console.log(JSON.stringify({browser:browser.version(),packed,...result}));
}finally{await browser.close();}
