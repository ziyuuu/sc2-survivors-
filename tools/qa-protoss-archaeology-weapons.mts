import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const trials=[
 ['G01','solo',.27,'DragoonWeapon'],['G01','solo',.55,'DragoonAttackImpact'],
 ['G02','eye-ground',.12,'StoneZealotEyeBeam'],['G02','eye-ground',.43,'StoneZealotEyeBeamImpact'],
 ['G02','eye-air',.14,'StoneZealotEyeBeam'],['G02','eye-air',.43,'StoneZealotEyeBeamImpact'],['G02','fist',2.47,''],
 ['G05','solo',.28,'SentryAttackBeam'],['G08','solo',.25,'ScoutAirWeaponLeft'],
 ['G08','boss',.24,'ScoutGroundAttackLaunch'],['B02','solo',.30,'LaserDrillTripodBiggerAttackBeam'],
 ['B07','solo',.23,'AscendantAttackImpact'],['B08','solo',.65,'ColossusTaldarimChargedBeamPowerUpModel'],
 ['B08','solo',1.10,'ColossusTaldarimWeapon'],
 ['G05','captain',.55,'SentryChronoBeamBeam'],['B07','captain',.55,'VoidHighTemplarPsiOrbMissile'],['B07','captain',.25,'VoidHighTemplarMindBlastExplosion'],
 ['N01','solo',.52,'ArchonAttackBeam'],['N02','solo',.38,''],['O01','solo',.2,''],
 ['B08','blast',.70,'ColossusTaldarimChargedBeamPowerUpModel'],['B08','blast',1.32,'ColossusTaldarimAttackBeamImpact'],
] as const;
const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server']});
const page=await browser.newPage({viewport:{width:1050,height:730}});
const errors:string[]=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',msg=>{if(msg.type()==='error'&&/shader|WebGL|model/i.test(msg.text())){const detail=msg.text().slice(0,3500);errors.push(detail);console.error(detail);}});
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
try{
 const base='http://127.0.0.1:15330/preview/protoss-archaeology-20261128/';
 await page.goto(base+'?card=ARC-G01&rank=1&at=.02');
 await page.waitForFunction(()=>{const r=(window as any).archaeologyShowcase?.report();return r?.ready||r?.error;},null,{timeout:150000});
 const switching=process.argv.includes('--switch');
 const route=switching?[trials[0],trials[8],trials[9],trials[10],trials[11],trials[14]]:trials;
 for(const [id,cargo,at,expected] of route){
  const requested=process.argv.find(v=>v.startsWith('--scene='))?.slice(8);if(requested&&cargo!==requested)continue;
  if(process.argv.includes('--extra-only')&&!['N01','N02','O01'].includes(id))continue;
  if(switching){
   const waitForScene=async (expectedCard:string,expectedCargo:string)=>{
    await page.waitForFunction(([card,cargo])=>{
     const report=(window as any).archaeologyShowcase?.report();
     return report?.error||report?.ready&&report.option.id===card&&report.option.cargo===cargo;
    },[expectedCard,expectedCargo],{timeout:150000});
    assert.equal(await page.evaluate(()=>(window as any).archaeologyShowcase.report().error),'');
   };
   if(await page.locator('#card').inputValue()!=='ARC-'+id){
    await page.selectOption('#card','ARC-'+id);await waitForScene('ARC-'+id,'solo');
   }
   if(await page.locator('#cargo').inputValue()!==cargo){
    await page.selectOption('#cargo',cargo);await waitForScene('ARC-'+id,cargo);
   }
  }
  for(const detail of ['full','low']){
   const frame=await page.evaluate(async ({id,cargo,at,detail})=>{
    const lab=(window as any).archaeologyShowcase;
    await lab.load({id:'ARC-'+id,cargo,rank:1});
    if(!lab.report().ready)throw Error(lab.report().error);
    lab.setCombatDetail(detail);lab.advance(at);
    const report=lab.report();
    return {...lab.weaponFrame(),errors:report.modelErrors,events:report.events};
   },{id,cargo,at,detail});
   assert.deepEqual(frame.errors,[]);assert.equal(frame.missing,0);
   const draws=frame.modelDraws.filter((m:any)=>m.meshes+m.particles+m.ribbons+m.projections+m.displacementQuads>0).map((m:any)=>m.model);
   assert.ok(!draws.includes('StalkerWeapon')||id!=='G01');
   assert.ok(!draws.includes('Zealot')||id!=='G02');
   assert.ok(!draws.includes('ColossusAttackBeam')||id!=='B08');
   assert.ok(!draws.includes('SentryAttackBeam')||id!=='O01');
   if(expected)assert.ok(draws.includes(expected),id+' '+detail+' '+expected+' '+draws.join(','));
   if(expected==='SentryChronoBeamBeam'){
    const beam=frame.modelDraws.find((m:any)=>m.model===expected);
    assert.equal(beam.meshes,0,'the particle emission volume must stay invisible');
    assert.ok(beam.ribbons>0,'show the original support ribbons');
   }
   if(id==='N02'||id==='O01')assert.ok(frame.events.some((e:any)=>e.card===id&&e.phase==='launch'));
   if(id==='B08'&&cargo==='blast'){
    const losses=frame.targets.map((t:any)=>t.max-t.hp);
    const expectedLoss=at<1?[0,0,0,0,0,0]:[155,26.25,26.25,10.5,0,0];
    assert.equal(frame.forms.length,1);assert.equal(losses.length,expectedLoss.length);
    losses.forEach((loss:number,i:number)=>assert.ok(Math.abs(loss-expectedLoss[i])<.5,'target '+i+' losses '+losses));
    if(at>1)assert.equal(frame.modelDraws.find((m:any)=>m.model===expected)?.requests,1);
   }
   if(id==='G02'){
    const guardian=frame.forms.find((u:any)=>u.form==='stone-guardian');
    assert.equal(frame.forms.length,1);
    if(cargo==='fist'){assert.equal(guardian.round,3);assert.ok(frame.events.some((e:any)=>e.phase==='shock'));assert.ok(!draws.includes('StoneZealotEyeBeam'));}
    else {assert.equal(guardian.round,1);assert.equal(frame.activeRequests.filter((k:string)=>/^eye:/.test(k)&&!k.endsWith(':burn')).length,2);
     const losses=frame.targets.map((t:any)=>Number((t.max-t.hp).toFixed(1)));assert.deepEqual(losses,cargo==='eye-air'?[23.8]:[34,13.6,13.6,0]);
    }
   }
   if(process.argv.includes('--frames'))await page.screenshot({path:'reports/local/arc-weapon-'+id+'-'+cargo+'-'+at+(detail==='low'?'-low':'')+'.jpg'});
   console.log(id,cargo,at,detail,expected||id,frame.flightCount);
  }
 }
 if(!switching&&!process.argv.includes('--extra-only')&&!process.argv.some(v=>v.startsWith('--scene='))){
  const sequence=await page.evaluate(async ()=>{
   const lab=(window as any).archaeologyShowcase;
   await lab.load({id:'ARC-G02',rank:1,cargo:'fist'});
   lab.setCombatDetail('full');
   lab.advance(2.07);
   const frames=[];
   for(let i=0;i<16;i++){
    lab.advance(.05);
    const {windup,round}=lab.weaponFrame().forms[0];
    frames.push({windup,round});
   }
   (document.querySelector('#retreat') as HTMLButtonElement).click();
   const after=lab.advance(.25);
   return {frames,order:after.order,errors:after.modelErrors};
  });
  assert.ok(sequence.frames.some(f=>f.windup>0&&f.round===2));
  assert.ok(sequence.frames.some(f=>f.windup===0&&f.round===3));
  assert.ok(sequence.frames.every(f=>(f.round??0)<=3));
  assert.ok(sequence.order);assert.deepEqual(sequence.errors,[]);
  console.log('guardian raised, hit once, recovered and accepted retreat');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
