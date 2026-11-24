import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {EVOLUTION_CARDS} from '../src/data/zerg-evolution';
import {mkdir} from 'node:fs/promises';
const root='http://127.0.0.1:15323/preview/zerg-evolution-20261123/';
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 const cards=process.env.EVO_FX_CARDS?.split(',')??EVOLUTION_CARDS.map(c=>c.short);
 const tier=Number(process.env.EVO_FX_RANK??3);
 assert.ok([0,1,2,3].includes(tier));
 for(const card of cards){
  if(card===cards[0])await page.goto(root+'?card=EVO-'+card+'&rank='+tier);
  else{
   await page.locator('#card').selectOption('EVO-'+card);
   await page.waitForFunction(id=>{const s=(window as any).evolutionShowcase?.report();return s?.option.id==='EVO-'+id&&(s.ready||s.error);},card,{timeout:240000});
   await page.locator('[data-rank="'+tier+'"]').click();
   await page.waitForFunction(tier=>{const s=(window as any).evolutionShowcase?.report();return s?.option.rank===tier&&(s.ready||s.error);},tier,{timeout:240000});
  }
  await page.waitForFunction(()=>{const s=(window as any).evolutionShowcase?.report();return s?.error||s?.ready;},null,{timeout:240000});
  const wanted:Record<string,string>={W06:'extraNeedle',G02:'fusion',G05:'siphon',G06:'fusion',G07:'shed',G09:'siphon',B02:'digest',B04:'cleave',B06:'pierce',B07:'crown',P01:'tusks',P02:'split',P03:'rupture',N01:'digest',N04:'seal',N05:'resonance',N09:'bloodshot',P04:'digest',P05:'crown',P06:'ridges',N02:'fusion',N06:'cross',N07:'forge',N08:'inherit'};
  const result=await page.evaluate(tag=>{
   const demo=(window as any).evolutionShowcase;
   let r=demo.advance(tag ? .15 : 1.1);
   if(tag){for(let i=0;i<165&&!r.effects?.cues.includes(tag);i++)r=demo.advance(.13);if(r.effects?.cues.includes(tag)){const next=demo.advance(tag==='ridges'?.46:.12);if(next.effects?.cues.includes(tag))r=next;}}
   return r;
  },tier?wanted[card]:undefined);
  assert.ok(result.ready,result.error);assert.deepEqual(result.modelErrors,[]);
  if(tier&&wanted[card])assert.ok(result.effects?.cues.includes(wanted[card]),card+' missing '+wanted[card]);
  // Passive cards use the real model, with no standalone effect requests.
  if(tier&&wanted[card]&&card!=='P01')assert.ok(Object.keys(result.effects.drawn).length>0,card+' missing native effect');
  assert.equal(result.error,'');
  if(process.env.EVO_FX_SCREEN){const dir='reports/local/evolution-fx-20261124';await mkdir(dir,{recursive:true});await page.screenshot({path:dir+'/'+process.env.EVO_FX_SCREEN+'-'+card+'.jpg',quality:87});}
  console.log(card,JSON.stringify(result.effects??{}));
  assert.deepEqual(errors,[]);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
