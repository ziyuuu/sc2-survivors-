import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {evolutionOrganDye,evolutionPaintRegion,evolutionPigment,evolutionSkin,evolutionVessels} from '../src/render/materials/evolution-metal';
import {restoreLife,bufferHit} from '../src/simulation/combat/evolution-combat';
import {growingLimb,nodeInjuryLevel,noteEvolutionInjury,recentFluid} from '../src/simulation/combat/evolution-presentation';
import {EvolutionViews} from '../src/render/effects/evolution-views';
import {unitMaterialIdentity} from '../src/render/materials/elite-visual';
import {heroOptions,readOption} from '../preview/zerg-evolution-20261123/options';
import {evolutionScenario} from '../preview/zerg-evolution-20261123/scenarios';
import {configurePlatformAssetUrl} from '../src/assets/manifest';
import {evolutionCardArt} from '../src/ui/presentation/evolution-art';

test('the four portrait cards request deferred unit art before loading and display it when available',()=>{
 const cards={'EVO-G03':'devourer','EVO-P03':'brood_lord','EVO-P05':'aberration','EVO-N05':'infestor'} as const;
 try{
  for(const [id,family] of Object.entries(cards)){
   const card=id as keyof typeof cards;
   configurePlatformAssetUrl(()=>null);
   assert.ok(evolutionCardArt(card).includes('data-deferred-icon="unit.'+family+'"'));
   configurePlatformAssetUrl(key=>key==='unit.'+family?'portrait.png':null);
   assert.ok(evolutionCardArt(card).includes('src="portrait.png"'));
  }
 }finally{configurePlatformAssetUrl(null);}
});

const create=(card:string,rank:number,cargo='fast')=>evolutionScenario(readOption(new URLSearchParams({card:'EVO-'+card,rank:String(rank),cargo}))).world;
test('metal follows only the real xenomorph and its larva through restore, even with shared Hydra art',()=>{
 const w=create('O03',1,'hatch');
 for(let pass=0;pass<2;pass++){
  const cast=w.allies().filter(u=>u.unitType==='evolution_xenomorph');
  assert.ok(cast.some(u=>u.alienLarva)&&cast.some(u=>!u.temporary));
  assert.ok(cast.every(u=>unitMaterialIdentity(u,w.time).metalShell));
  assert.ok(w.allies().filter(u=>u.unitType==='hydralisk').every(u=>!unitMaterialIdentity(u,w.time).metalShell));
  w.restoreRun(w.captureRun());w.paused=false;
 }
});
for(const [card,kind] of [['P01','tusks'],['P02','split'],['P05','crown'],['P06','ridges'],['P04','digest'],['P03','rupture']]){
 test(card+' ties its visible cue to a real activation, retains tier, and stays quiet in the control',()=>{
  for(const rank of [0,1,2,3]){
   const w=create(card,rank);let found=false;
   for(let i=0;i<80;i++){w.advance(.15);const e=w.visualEvents.find(e=>e.evolutionCue===kind);if(e){assert.equal(e.evolutionTier,rank);found=true;break;}}
   assert.equal(found,!!rank);
  }
 });
}
test('presenting a purple volley is read-only, bounded and replay-safe',()=>{
 const w=create('P06',3);w.advance(.4);const cue=w.visualEvents.find(e=>e.evolutionCue==='ridges');assert.ok(cue);
 const before=JSON.stringify(w.captureRun());const views=new EvolutionViews(new Scene());
 views.begin(w.expedition.evolution,cue.time+.43,false);views.observe(cue);
 views.end(()=>0,()=>true);views.renderSources(()=>0,r=>assert.ok(['LurkerMPAttackSpike','LurkerAttackSpikeEx2'].includes(r.model)));
 assert.equal(views.report().drawn.LurkerMPAttackSpike,24);
 assert.equal(views.report().drawn.LurkerAttackSpikeEx2,24);
 assert.equal(JSON.stringify(w.captureRun()),before);
 views.begin(w.expedition.evolution,cue.time+2,true);views.end(()=>0,()=>true);assert.deepEqual(views.report().drawn,{});
 views.reset();assert.deepEqual(views.report().cues,[]);
});

test('pigment follows bought ranks and retained growth, without recoloring enemy or unrelated temporary bodies',()=>{
 const w=create('G01',1),s=w.expedition.evolution!,u=w.allies().find(b=>!b.temporary&&b.evolution)!;
 const first=evolutionSkin(s,u);s.ranks['EVO-G01']=3;
 assert.ok(evolutionSkin(s,u)>first);
 const before=evolutionSkin(s,u);u.evolution!.growth=60;
 assert.ok(evolutionSkin(s,u)>before);
 const enemy=[...w.entities.values()].find(b=>b.team!=='player')!;
 assert.equal(evolutionSkin(s,enemy),0);assert.equal(evolutionSkin(s,{...u,temporary:true}),0);
 const pigment=evolutionSkin(s,u);w.restoreRun(w.captureRun());
 assert.equal(evolutionSkin(w.expedition.evolution,w.entities.get(u.id)!),pigment);
 assert.equal(evolutionPigment(create('W02',0).expedition.evolution),0);
});
test('living blood brood wears a distinct crimson material while native and enemy brood do not',()=>{
 const w=create('P03',3),s=w.expedition.evolution!;
 for(let i=0;i<30&&!w.allies().some(u=>u.zergSix?.temp?.kind==='broodling');i++)w.advance(.1);
 const child=w.allies().find(u=>u.zergSix?.temp?.kind==='broodling')!;
 assert.ok(child);assert.equal(Math.floor(evolutionSkin(s,child)),11);
 assert.equal(Math.floor(evolutionSkin(s,w.familyBodies('brood_lord')[0])),11);
 assert.equal(evolutionSkin(s,{...child,team:'enemy'} as typeof child),0);
 delete s.ranks['EVO-P03'];assert.equal(evolutionSkin(s,child),0);
});
test('ground trail is anchored to completed movement, survives stopping briefly and clears on replay',()=>{
 const w=create('W02',3),s=w.expedition.evolution!,u=w.allies().find(b=>b.unitType==='roach')!,view=new EvolutionViews(new Scene());
 let active=false;
 for(let i=0;i<45;i++){
  w.advance(.1);view.begin(s,w.time,false);view.body(u,u.x,0,u.z,u.facing,1,1);
  view.end(()=>0,()=>true);if(view.report().fluids.trail>2){active=true;break;}
 }
 assert.ok(active);const then=w.time;
 view.begin(s,then+.2,false);view.end(()=>0,()=>true);assert.ok(view.report().fluids.trail>0);
 view.begin(s,then+3,false);view.end(()=>0,()=>true);assert.equal(view.report().fluids.trail,0);
 view.reset();view.begin(s,0,false);view.end(()=>0,()=>true);assert.equal(view.report().fluids.trail,0);
});
test('red recovery is linked to actual life restored and blood reserve reacts to a separate settled receipt',()=>{
 const w=create('B05',2),s=w.expedition.evolution!,u=w.allies().find(b=>b.unitType==='hydralisk')!;
 u.hp=u.maxHp;u.evolution!.reserve=0;
 restoreLife(w,u,10,'test');
 assert.equal(recentFluid(u)?.recover,-Infinity);assert.equal(recentFluid(u)?.fill,w.time);
 assert.ok(u.evolution!.reserve>0);
 bufferHit(w,u,5,false,false);assert.equal(recentFluid(u)?.absorb,w.time);
 u.hp=u.maxHp-30;restoreLife(w,u,10,'test');assert.equal(recentFluid(u)?.recover,w.time);
 const view=new EvolutionViews(new Scene());
 view.begin(s,w.time,false);view.body(u,u.x,0,u.z,0,1,1);view.end(()=>0,()=>true);
 assert.equal(view.report().fluids.recover,1);
 w.restoreRun(w.captureRun());assert.equal(recentFluid(w.entities.get(u.id)!),undefined);
});

test('body organs follow the original skin with no spherical attachments, including a full blood reserve',()=>{
 for(const card of ['W03','W04','W06','W08','G03','G08','B05','B09','P02','P03','N01']){
  const w=create(card,2),s=w.expedition.evolution!,scene=new Scene(),view=new EvolutionViews(scene);
  view.begin(s,w.time,false);
  for(const unit of w.allies())view.body(unit,unit.x,0,unit.z,unit.facing,1,1);
  view.end(()=>0,()=>true);assert.deepEqual(scene.children.map(o=>o.name),['evolution-fluids'],card);
 }
 const w=create('B05',3),s=w.expedition.evolution!,unit=w.familyBodies('hydralisk')[0];
 const fills=[0,.5,1,1.5,2].map(r=>{unit.evolution!.reserve=unit.maxHp*r;return evolutionVessels(s,unit,w.time)%32;});
 assert.deepEqual(fills,[1,9,16,24,31]);
 bufferHit(w,unit,40,false,false);
 assert.ok(evolutionVessels(s,unit,w.time)>=64);
 assert.ok(evolutionVessels(s,unit,w.time+1)<64);
 const flier=w.familyBodies('mutalisk')[0];flier.hp=flier.maxHp/2;restoreLife(w,flier,10,'test');
 const view=new EvolutionViews(new Scene());
 view.begin(s,w.time,false);view.body(flier,flier.x,6,flier.z,flier.facing,1,1);view.end(()=>0,()=>true);
 assert.equal(view.report().fluids.recover,0);
 assert.equal(Math.floor(evolutionVessels(s,flier,w.time)/32)%2,1);
});

test('anatomical dyes use original skin weights, stack across organs and exclude opponents',()=>{
 assert.deepEqual(evolutionPaintRegion('BoneStockR03'),[1,0,0]);
 assert.deepEqual(evolutionPaintRegion('Bone_Jaw'),[0,1,0]);
 assert.deepEqual(evolutionPaintRegion('Karapis_Bone02'),[0,0,1]);
 assert.deepEqual(evolutionPaintRegion('Bone_Tail'),[0,0,0]);
 for(const [card,family,digit] of [['W01','zergling',1],['W05','ultralisk',4],['W03','hydralisk',16],['W07','roach',64]] as const){
  for(const tier of [0,1,2,3]){
   const w=create(card,tier),u=w.familyBodies(family)[0],s=w.expedition.evolution!;
   assert.equal(evolutionOrganDye(s,u),tier*digit);
   assert.equal(evolutionOrganDye(s,{...u,team:'enemy'}),0);
   if(card==='W01'&&tier){s.ranks['EVO-W05']=2;s.ranks['EVO-W07']=1;assert.equal(evolutionOrganDye(s,u),tier+8+64);}
  }
 }
});

for(const card of ['N01','N02','N03','N04','N05','N06','N07','N08','N09','O01','O02','O03']){
 test(card+' real enemy volley, original limb lifecycle and mid-sever save for all tiers',()=>{
  const cases = ['regrow', 'stack'].flatMap(cargo => {
   const heroes = card === 'O02' && cargo === 'regrow' ? heroOptions : [heroOptions[0]];
   return heroes.map(hero => ({cargo, hero}));
  });
  for(const {cargo, hero} of cases)for(const tier of [0,1,2,3]){
   const scene=evolutionScenario(readOption(new URLSearchParams({card:'EVO-'+card,rank:String(tier),cargo,hero})));
   const w=scene.world;
   const attacker=[...w.entities.values()].find(unit=>unit.team==='enemy')!;
   w.advance(2);
   const lead=w.entities.get(scene.leadId)!,s=w.expedition.evolution!;
   assert.equal(!!nodeInjuryLevel(s),!!tier);
   if(!tier){assert.equal(lead.evolutionInjury,undefined);continue;}
   const label=[card,tier,cargo,hero].join('/');
   const part=lead.evolutionInjury?.sever;assert.ok(part,label);
   if(card==='O02'&&cargo==='regrow'){
    assert.equal(attacker.shotSequence,1,label);
    assert.ok(w.visualEvents.some(event=>event.kind==='projectile-impact'&&event.entityId===attacker.id&&event.targetId===lead.id&&event.time===part.at),label);
   }
   assert.equal(growingLimb(w.time-part.at),0);assert.ok(lead.hp>0);
   const snapshot=w.captureRun();w.restoreRun(snapshot);w.paused=false;
   const same=w.entities.get(scene.leadId)!;
   assert.deepEqual(same.evolutionInjury,lead.evolutionInjury);w.advance(1);
   const progress=growingLimb(w.time-part.at);assert.ok(progress>0&&progress<1);
   noteEvolutionInjury(w.expedition.evolution!,same,w.time,same.maxHp*.25);assert.deepEqual(same.evolutionInjury!.sever,part);
   w.advance(1.5);assert.equal(growingLimb(w.time-part.at),1);
  }
 });
}
test('limb wounds spare corpses, enemies, temporary bodies and unfunded reserves',()=>{
 const w=create('N07',3,'regrow'),s=w.expedition.evolution!,u=w.allies()[0];
 for(const skipped of [{...u,hp:0},{...u,team:'enemy' as const},{...u,temporary:true}]){
  noteEvolutionInjury(s,skipped,1,200);assert.equal(skipped.evolutionInjury,undefined);
 }
 noteEvolutionInjury(s,u,1,0);assert.equal(u.evolutionInjury,undefined);
});
