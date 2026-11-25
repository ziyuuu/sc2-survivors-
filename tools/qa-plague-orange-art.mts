import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from '@playwright/test';

const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
const base='http://127.0.0.1:15324/preview/zerg-plague-20261124/';
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1200));});
 const output=process.env.PLAGUE_SCREEN;if(output)await mkdir(output,{recursive:true});
 // Omit just one actual GPU draw on the same paused frame for a pixel comparison.
 await page.addInitScript(()=>{
  const gl=WebGL2RenderingContext.prototype;
  const programs=new WeakMap<WebGLProgram,string>(),current=new WeakMap<WebGL2RenderingContext,string>();
  const phases=new WeakMap<WebGLProgram,WebGLUniformLocation>(),active=new WeakMap<WebGL2RenderingContext,WebGLProgram>();
  const link=gl.linkProgram,use=gl.useProgram,sourceShader=gl.shaderSource;
  gl.shaderSource=function(shader,source){
   if(source.includes('waxPhase=fract(waxFinish)')){
    source=source.replace('uniform float waxUnitHeight;','uniform float waxUnitHeight;uniform float testWaxTime;')
     .replace('waxPhase=fract(waxFinish)*6.2831853;','waxPhase=fract(waxFinish)*6.2831853+testWaxTime;');
   }
   sourceShader.call(this,shader,source);
  };
  gl.linkProgram=function(program){
   link.call(this,program);
   for(const shader of this.getAttachedShaders(program)??[]){
    const source=this.getShaderSource(shader)??'';
    if(source.includes('uniform float testWaxTime;')){const u=this.getUniformLocation(program,'testWaxTime');if(u)phases.set(program,u);}
    if(source.includes('float wisps(vec2 uv)'))programs.set(program,source.includes('uniform sampler2D sceneDepth')?'field':'pigment');
   }
  };
  gl.useProgram=function(program){if(program)active.set(this,program);else active.delete(this);current.set(this,program?programs.get(program)??'':'');use.call(this,program);};
  const draw=gl.drawElementsInstanced;
  gl.drawElementsInstanced=function(...args){
   if(current.get(this)&&((window as any).omitOrange===current.get(this)||(window as any).omitOrange==='both'))return;
   const phase=phases.get(active.get(this)!);if(phase)this.uniform1f(phase,(window as any).omitOrange==='phase'?1.45:0);
   draw.apply(this,args);
  };
  const single=gl.drawElements;
  gl.drawElements=function(...args){
   if(current.get(this)&&((window as any).omitOrange===current.get(this)||(window as any).omitOrange==='both'))return;
   const phase=phases.get(active.get(this)!);if(phase)this.uniform1f(phase,(window as any).omitOrange==='phase'?1.45:0);
   single.apply(this,args);
  };
 });
 for(const [card,at] of [['O01',1.86],['O03',4.55]] as const){
  if(process.env.PLAGUE_ORANGE&&process.env.PLAGUE_ORANGE!==card)continue;
  await page.goto(base+'?card=ZPL-'+card+'&rank=3&cargo=orange-art&at='+at,{waitUntil:'commit'});
  await page.waitForFunction(()=>{const r=(window as any).plagueShowcase?.report();return r?.ready||r?.error;},null,{timeout:240000});
  const read=await page.evaluate(()=>(window as any).plagueShowcase.advance(0));
  assert.ok(read.ready,read.error);assert.deepEqual(read.modelErrors,[]);assert.deepEqual(errors,[]);
  const art=read.effects.orange;console.log(card,art);
  if(card==='O01'){assert.equal(art.queen,1);assert.ok(art.threads&&art.drops);assert.equal(art.larvae,0);}
  else {assert.equal(art.larvae,4);assert.equal(art.wisps,16);assert.equal(art.refractions,16);assert.equal(art.queen,0);}
  const frames:string[]=[];
  for(const omit of card==='O01'?['','pigment','phase']:['','field','pigment','both']){
   await page.evaluate(v=>{(window as any).omitOrange=v;(window as any).plagueShowcase.advance(0);},omit);
   const frame=await page.screenshot();
   frames.push(frame.toString('base64'));
   if(output)await page.screenshot({path:path.join(output,card+'-'+(omit||'normal')+'.png')});
  }
  const changes=await page.evaluate(async data=>{
   const pixels=await Promise.all(data.map(async encoded=>{
    const img=new Image();img.src='data:image/png;base64,'+encoded;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d')!;ctx.drawImage(img,0,0);return ctx.getImageData(0,0,img.width,img.height).data;
   }));
   return pixels.slice(1).map((other,index)=>{
    // Last pair contains only the original ground and units, with and without refraction.
    const reference=index===2?pixels[2]:pixels[0];
    let changed=0;const box=[1280,800,0,0];
    for(let i=0;i<reference.length;i+=4){
     const d=Math.max(...[0,1,2].map(k=>Math.abs(reference[i+k]-other[i+k])));
     if(d<5)continue;
     const x=(i/4)%1280,y=Math.floor(i/4/1280);
     if(x<330||y<110||y>700)continue;
     changed++;box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);
    }
    return {changed,box};
   });
  },frames);
  console.log(card,'visible difference',changes);
  for(const c of changes)assert.ok(c.changed>=30,'too few visible pixels: '+JSON.stringify(c));
  if(card==='O01')assert.ok(changes[1].changed>=600,'melting surface is too subtle at combat zoom');
  await page.evaluate(()=>{(window as any).omitOrange='';(window as any).plagueShowcase.advance(0);});
  if(output){
   // Consecutive game frames at the normal combat zoom, without any test omission.
   for(let i=0;i<20;i++){
    if(i)await page.evaluate(()=>(window as any).plagueShowcase.advance(.125));
    await page.screenshot({path:path.join(output,card+'-motion-'+String(i).padStart(2,'0')+'.png'),clip:{x:500,y:220,width:440,height:290}});
   }
  }
  const later=await page.evaluate(()=>(window as any).plagueShowcase.advance(.86));
  assert.ok(later.time>read.time);assert.ok(later.effects.orange.queen||later.effects.orange.larvae);
  await page.click('#retreat');assert.equal((await page.evaluate(()=>(window as any).plagueShowcase.report())).order?.kind,'move');
  await page.click('[data-rank="0"]');
  await page.waitForFunction(()=>{const r=(window as any).plagueShowcase.report();return r.option.rank===0&&r.ready;},null,{timeout:240000});
  const empty=await page.evaluate(()=>(window as any).plagueShowcase.advance(6));
  assert.equal(empty.effects?.orange?.queen??0,0);assert.equal(empty.effects?.orange?.larvae??0,0);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
