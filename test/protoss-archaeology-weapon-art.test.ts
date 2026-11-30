import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {AnimationClip,PerspectiveCamera,Vector3} from 'three';
import {sourceParticleQuads} from '../src/render/effects/source/particles';
import {SOURCE_EFFECTS} from '../src/render/effects/source/player';
import {scenario} from '../preview/protoss-archaeology-20261128/scenarios';
import type {World} from '../src/simulation/world';
import {ancientFlightMounts,ancientFlightPosition,drawAncientWeapons} from '../src/render/effects/ancient-weapons';
import {mapAnimations,selectAttackPresentation,STONE_FIST_CONTACT,weaponAttachmentNames} from '../src/render/loaders/animations';
import {STONE_GUARDIAN_WINDUP} from '../src/data/protoss-archaeology';
import {redInscription,drawArcGlyphs} from '../src/render/effects/archaeology-glyphs';
import {combatPreloadPlan} from '../src/app/combat-preload-plan';
import type {PsiInk,V} from '../src/render/effects/psionic-ribbons';
import {AIR_HEIGHT} from '../src/data/terrain';
import {combatFxProfile} from '../src/render/effects/combat-fx-profile';

function draws(w:World){
 const rows:{model:string;key:string;side?:string;y:number}[]=[];
 let side:string|undefined;
 drawAncientWeapons(w,(e,mountSide)=>{
  side=mountSide;return {x:e.x+(side==='Left'?-1:side==='Right'?1:0),y:e.y,z:e.z};
 },(model,key,age,p)=>rows.push({model,key,side,y:p.y}));
 return rows;
}

test('a Dragoon draws one phase round per committed flight, then one native impact per receipt',()=>{
 const w=scenario({id:'ARC-G01',rank:1,cargo:'solo'}).world;
 w.advance(.27);
 const shots=w.weaponFlights.filter(f=>f.source.arcForm==='dragoon');
 assert.ok(shots.length>0);
 assert.equal(draws(w).filter(r=>r.model==='DragoonWeapon').length,shots.length);
 const snapshot=w.captureRun();
 const expected=draws(w);
 assert.deepEqual(expected,draws(w));
 w.restoreRun(snapshot);
 assert.deepEqual(draws(w).filter(r=>r.model==='DragoonWeapon'),expected.filter(r=>r.model==='DragoonWeapon'));
 assert.equal(w.paused,true);
 w.paused=false;
 w.advance(.28);
 const impacts=w.visualEvents.filter(e=>e.kind==='projectile-impact'&&e.modelKey==='arc.dragoon');
 assert.ok(impacts.length>0);
 assert.equal(draws(w).filter(r=>r.model==='DragoonAttackImpact').length,impacts.length);
});

test('Scout paired and split rounds depart opposite wings and reach the actual air target',()=>{
 const w=scenario({id:'ARC-G08',rank:1,cargo:'solo'}).world;w.advance(.25);
 const f=w.weaponFlights.find(f=>f.source.arcForm==='scout')!;
 assert.ok(f?.targetFlying);
 assert.deepEqual(ancientFlightMounts(f),['Left','Right']);
 assert.deepEqual(ancientFlightMounts({...f,hits:1,primary:true}),['Left']);
 assert.deepEqual(ancientFlightMounts({...f,hits:1,primary:false}),['Right']);
 const socket={x:f.from.x+.4,y:AIR_HEIGHT+.8,z:f.from.z+.3},endY=AIR_HEIGHT+.6;
 const launch=ancientFlightPosition({...f,point:f.from},socket,endY);
 assert.ok(Math.hypot(launch.x-socket.x,launch.y-socket.y,launch.z-socket.z)<1e-8);
 assert.deepEqual(ancientFlightPosition({...f,point:f.lastSeen},socket,endY),{...f.lastSeen,y:endY});
 const rows=draws(w).filter(r=>r.model==='ScoutAirWeaponLeft');
 assert.equal(rows.length,w.weaponFlights.filter(f=>f.source.arcForm==='scout').length*2);
 assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
});

test('guardian contact, recovery and move cancel share the actual fist clip and hand bones',()=>{
 const clips=['Stand','Walk','Spell','Attack 05'].map(name=>new AnimationClip(name,2,[]));
 const actions=mapAnimations(clips,'arc.stone-guardian');
 const w=scenario({id:'ARC-G02',rank:1,cargo:'boss'}).world;
 const u=w.familyBodies('zealot')[0];Object.assign(u,{action:'attack',windup:STONE_GUARDIAN_WINDUP/2,shotSequence:1,lastShotAt:1,shotInterval:1.15});
 assert.equal(actions.attack?.name,'Spell');
 assert.equal(selectAttackPresentation(u,1,actions)?.seconds,STONE_FIST_CONTACT/2);
 u.windup=0;assert.equal(selectAttackPresentation(u,1,actions)?.seconds,STONE_FIST_CONTACT);
 assert.ok(selectAttackPresentation(u,1.8,actions)!.seconds>1.8);
 u.action='move';assert.equal(selectAttackPresentation(u,1.8,actions),null);
 for(const [side,bone] of [['Left','Hand_Left'],['Right','Hand_Right']])assert.deepEqual(weaponAttachmentNames('Spell','arc.stone-guardian',side),[bone]);
});

test('field cutter channels above the ground and keeps its submitted target for the three segments',()=>{
 const clips=['Stand','Stand Channel','Stand Work'].map(name=>new AnimationClip(name,2,[]));
 assert.equal(mapAnimations(clips,'arc.megalith').attack?.name,'Stand Channel');
 const w=scenario({id:'ARC-B02',rank:1,cargo:'solo'}).world;w.advance(.30);
 const cuts=w.expedition.archaeology!.cuts;
 assert.ok(cuts.length>0);
 assert.equal(draws(w).filter(r=>r.model==='LaserDrillTripodBiggerAttackBeam').length,cuts.length);
 for(const cut of cuts)w.entities.get(cut.target)!.hp=0;
 assert.ok(!draws(w).some(r=>r.model==='LaserDrillTripodBiggerAttackBeam'));
});

test('fist preparation and heavy charge fit inside the equipped weapon period on a stationary target',()=>{
 for(const id of ['ARC-G02','ARC-B08'] as const){
  const w=scenario({id,rank:1,cargo:'solo'}).world;
  const u=w.combatAllies.find(u=>u.arcForm)!;
  const target=[...w.entities.values()].find(t=>t.team==='enemy'&&!t.flying)!;
  for(const e of [...w.entities.values()])if(e!==u&&e!==target)w.entities.delete(e.id);
  target.x=u.x;target.z=u.z+u.unitRadius+target.unitRadius+.1;
  target.stoppedUntil=100;target.hp=target.maxHp=50000;target.prev={x:target.x,z:target.z};
  u.facing=u.attackFacing=0;w.hash.invalidatePlanes();
  const ticks:number[]=[],periods:number[]=[];
  for(let n=0;n<450;n++){w.step();if(u.lastShotAt===w.time){ticks.push(w.tick);periods.push(Math.ceil(u.shotInterval*60-1e-8));}}
  assert.ok(ticks.length>=3,id+' actually fired');
  for(let i=1;i<ticks.length;i++){
   const interval=ticks[i]-ticks[i-1],period=periods[i-1];
   assert.ok(interval>=period&&interval<=period+1,id+' '+ticks);
  }
 }
});

test('fortress batteries do not also light up a Sentry beam and carrier children still own their weapon',()=>{
 const w=scenario({id:'ARC-O01',rank:1,cargo:'solo'}).world;w.advance(.2);
 const fort=w.entities.get(w.expedition.archaeology!.independent.fort!.id)!;
 assert.ok(fort.shotSequence&&fort.attackTarget);
 assert.equal(combatFxProfile(fort),undefined);
 assert.equal(combatFxProfile({unitType:'sentry',modelKey:'arc.fort'}),undefined);
 assert.equal(combatFxProfile({unitType:'sentry'})?.key,'sentry');
 assert.equal(combatFxProfile({unitType:'carrier',summonKind:'interceptor'})?.key,'interceptor');
});

test('extra hardpoints on the packaged guardian, walker, scout, spheres and carrier exist in their original rigs',()=>{
 const ancient=JSON.parse(readFileSync('deploy/runtime/protoss-archaeology-assets.json','utf8'));
 for(const [key,sides] of [['arc.stone-guardian',['Left','Right','EyeLeft','EyeRight']],['arc.wrathwalker',['Head']],['arc.scout',['Left','Right']],['arc.archon',['Left']]] as const){
  const file=ancient.find((r:{id:string})=>r.id==='model.'+key).gitPath;
  const b=readFileSync(file),g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  const names=new Set(g.nodes.map((n:{name?:string})=>n.name?.replace(/ /g,'_')));
  for(const side of sides)assert.ok(weaponAttachmentNames('Attack',key,side).some(n=>names.has(n)),key+' '+side);
 }
 assert.deepEqual(weaponAttachmentNames('Stand','carrier','BayLeft'),['Ref_HardPoint_02']);
 assert.deepEqual(weaponAttachmentNames('Stand','carrier','BayRight'),['Ref_HardPoint_04']);
});


test('Dragoon has one round native core on each live flight, including the frame before any particle birth',()=>{
 const w=scenario({id:'ARC-G01',rank:1,cargo:'phase-flight'}).world;
 function heads(){
  const orbs:{diameter:number;x:number;z:number}[]=[];
  drawAncientWeapons(w,e=>({x:e.x,y:e.y,z:e.z}),(model,_key,_age,p,opts)=>{
   if(opts?.phaseOrbDiameter){assert.equal(model,'DragoonWeapon');orbs.push({diameter:opts.phaseOrbDiameter,x:p.x,z:p.z});}
  });return orbs;
 }
 assert.deepEqual(heads(),[]);
 for(let i=0;i<120&&!heads().length;i++)w.step();
 const first=heads();assert.equal(first.length,1);assert.ok(first[0].diameter>=1);
 w.advance(.10);const moving=heads();assert.equal(moving.length,first.length);assert.notDeepEqual(moving,first);
 const save=w.captureRun();w.restoreRun(save);assert.deepEqual(heads(),moving);
 w.paused=false;w.advance(.8);assert.deepEqual(heads(),[]);
});

test('red Archon traces the last written stroke from its hand with no weapon shots on empty terrain',()=>{
 const w=scenario({id:'ARC-B01',rank:1,cargo:'empty'}).world;
 for(let i=0;i<720&&!w.expedition.archaeology?.fields.some(f=>f.card==='B01');i++)w.step();
 const field=w.expedition.archaeology!.fields.find(f=>f.card==='B01')!;
 assert.ok(field);const writer=w.entities.get(field.source)!;assert.equal(writer.arcSphere?.kind,'red');
 w.advance(.18);assert.equal(redInscription(w,writer.id,writer.bornAt)?.serial,field.serial);
 assert.equal(redInscription(w,writer.id,writer.bornAt+1),undefined);
 const hand:V=[-.25,1.85,.11];
 for(const low of [false,true]){
  let end:V|undefined,lastStroke:V|undefined;
  const ink={stroke(path:V[],_width:number,color:number){if(path[0]===hand&&color===0xe94b67)end=path.at(-1);else if(!end)lastStroke=path.at(-1);}} as unknown as PsiInk;
  drawArcGlyphs(ink,w,()=>0,low,()=>true,(unit,side)=>unit.id===writer.id&&side==='Left'?hand:undefined);
  assert.ok(end&&lastStroke);assert.deepEqual(end,lastStroke);assert.equal(end[1],.025);
 }
 const saved=w.captureRun();w.restoreRun(saved);assert.equal(redInscription(w,writer.id,writer.bornAt)?.serial,field.serial);
 w.paused=false;w.advance(1);assert.equal(redInscription(w,writer.id,writer.bornAt),undefined);assert.equal(writer.shotSequence??0,0);
});

test('a private trial prepares its actual weapons, paired Scout launches and Ascendant spells',()=>{
 const scope={race:'protoss',stage:1,difficulty:'normal',trialRoster:true} as const;
 const scout=combatPreloadPlan({...scope,models:[['arc.scout','phoenix']]});
 assert.ok(scout.sources.includes('ScoutAirWeaponLeft')&&scout.sources.includes('ProtossShieldRipple'));
 assert.ok(!scout.sources.includes('GhostNukeExplode')&&!scout.sources.includes('DragoonWeapon'));
 const asc=combatPreloadPlan({...scope,models:[['arc.ascendant','supplicant']]});
 assert.ok(asc.sources.includes('VoidHighTemplarPsiOrbMissile')&&!asc.sources.includes('ScoutAirWeaponLeft'));
 const shrine=combatPreloadPlan({...scope,models:[['arc.dragoon','stalker'],['high_templar','high_templar'],['zergling','zergling'],['roach','roach']]});
 assert.ok(shrine.sources.includes('BloodTargetImpact'),'melee against flesh in the shrine battle');
});


test('the discrete phase core is round and centred from birth and has no post-impact instance',()=>{
 const camera=new PerspectiveCamera();camera.position.set(3,8,6);camera.lookAt(0,0,0);
 const d=SOURCE_EFFECTS.DragoonWeapon,placement={x:2,y:1,z:3,facing:.3};
 const req={key:'phase-round',model:d.id,age:0,seed:5,loop:true,phaseOrbDiameter:1.10,placement};
 for(const age of [0,.02,.12]){
  const quads=sourceParticleQuads(d,{...req,age},camera,()=>0);
  const core=quads[0];assert.equal(core.materialReference,0);
  assert.deepEqual(new Vector3().setFromMatrixPosition(core.matrix).toArray(),[2,1,3]);
  const size=new Vector3().setFromMatrixScale(core.matrix);
  assert.ok(Math.abs(size.x-req.phaseOrbDiameter)<1e-6&&Math.abs(size.x-size.y)<1e-6);
 }
 const lingering=sourceParticleQuads(d,{...req,age:1,stopAt:0},camera,()=>0);
 assert.equal(lingering.length,0);
});
