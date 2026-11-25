import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {plagueScenario} from '../preview/zerg-plague-20261124/scenarios';
import {PlagueWeaponFilm} from '../src/render/effects/plague-weapon-film';
import {weaponAttachmentNames} from '../src/render/loaders/animations';
import {venomLaunchEvent} from '../src/render/effects/hero-feedback';
import {ordinaryEvent} from '../src/render/effects/ordinary-presentation';
import {applyPlague} from '../src/simulation/progression/plague-acquisition';

test('single-Roach mixtures purchase precisely the selected venoms at each rank',()=>{
 const combinations=[
  ['acid-resin',['W03','W04']],['acid-blight',['W03','W05']],['resin-blight',['W04','W05']],
  ['three-venoms',['W03','W04','W05']],['three-venoms-gold',['W03','W04','W05','P01']],
 ] as const;
 for(const [cargo,cards] of combinations)for(const rank of [0,1,2,3]){
  const {world:w,options}=plagueScenario({id:`ZPL-${cards[0]}`,rank,cargo});
  assert.ok(options.some(v=>v.id===cargo));
  assert.deepEqual([...w.entities.values()].filter(u=>u.team==='player').map(u=>u.unitType),['roach']);
  assert.deepEqual(w.expedition.plague?.ranks??{},rank?Object.fromEntries(cards.map(k=>['ZPL-'+k,rank])):{});
 }
});

test('venom colours follow every purchased combination; black gold waits for a paid tick',()=>{
 for(const mask of [0,1,2,3,4,5,6,7]){
  const {world:w,leadId}=plagueScenario({id:'ZPL-W05',rank:0,cargo:'roach-shot'});
  applyPlague(w,'ZPL-P01');
  for(const [i,id] of (['ZPL-W03','ZPL-W04','ZPL-W05'] as const).entries())if(mask&(1<<i))applyPlague(w,id);
  w.advance(.25);const f=w.weaponFlights.find(p=>p.source.id===leadId);assert.ok(f);
  const film=new PlagueWeaponFilm(()=>{});film.begin(w.expedition.plague,new PerspectiveCamera(),false);
  assert.equal(film.nativeFlight(f)??0,mask);
 }
});
test('the Roach uses the head query and sprite flights retain the firing pose after a turn',()=>{
 assert.equal(weaponAttachmentNames('Attack','roach')[0],'Ref_Head');
 for(const cargo of ['devourer','infective']){
  const {world:w,leadId}=plagueScenario({id:'ZPL-W05',rank:3,cargo});w.advance(cargo==='devourer'?.4167:.3167);
  const f=w.weaponFlights.find(p=>p.source.id===leadId);assert.ok(f);
  const event=venomLaunchEvent(f);w.entities.get(leadId)!.facing+=1;w.entities.get(leadId)!.x+=4;
  assert.deepEqual(venomLaunchEvent(f),event);assert.equal(event.x,f.from.x);
 }
});
test('the native Viper spray owns the real attack event in both paid and base trials',()=>{
 for(const rank of [0,3]){
  const {world:w}=plagueScenario({id:'ZPL-W05',rank,cargo:'viper'});w.advance(.3);
  const e=w.visualEvents.find(e=>e.unitType==='viper'&&e.kind==='attack');assert.ok(e);
  assert.equal(ordinaryEvent(e,w),false);
 }
});

test('three purchased venoms leave one film on a native projectile across passes and pause',()=>{
 const {world:w,leadId}=plagueScenario({id:'ZPL-W03',rank:3,cargo:'roach-shot'});
 applyPlague(w,'ZPL-W04');applyPlague(w,'ZPL-W05');
 let f=w.weaponFlights.find(p=>p.source.id===leadId);
 for(let i=0;!f&&i<90;i++){w.step();f=w.weaponFlights.find(p=>p.source.id===leadId);}
 assert.ok(f?.source.plagueOrigin?.venom);
 const camera=new PerspectiveCamera(),film=new PlagueWeaponFilm(()=>assert.fail('native flight created separate geometry'));
 const masks:number[]=[];
 const before=JSON.stringify(w.expedition.plague);
 for(let frame=0;frame<2;frame++){
  film.begin(w.expedition.plague,camera,false);
  for(const packet of [{...f,primary:false},{...f,zergVolley:true},{...f,zergDerived:true},{...f,lost:true},{...f,hop:1},f,f])
   {const mask=film.nativeFlight(packet);if(mask)masks.push(mask);}
  assert.equal(film.counts.flight,1);assert.equal(masks.length,frame+1);
 }
 assert.deepEqual(masks,[7,7]);
 film.begin(undefined,camera,false);assert.equal(film.nativeFlight(f),undefined);
 assert.equal(masks.length,2);assert.equal(JSON.stringify(w.expedition.plague),before);
});
