import {build} from 'esbuild';
import type {Page} from '@playwright/test';

export async function bindRenderWork(page:Page,stage:12|17,externalWindows:number[][]=[]){
 const {outputFiles}=await build({entryPoints:['tools/qa-v15-render-work.mjs'],bundle:true,write:false,
  platform:'browser',format:'iife',globalName:'renderWorkModule'});
 await page.evaluate(({source,stage,externalWindows})=>new Function('stage','windows',
  source+'\nrenderWorkModule.installRenderWork(stage,windows);')(stage,externalWindows),
 {source:outputFiles[0].text,stage,externalWindows});
 return {finish:()=>page.evaluate(()=>(window as any).qaRenderWork.finish()),
  camera:()=>page.evaluate(()=>(window as any).qaRenderWork.cameraCheck())};
}
