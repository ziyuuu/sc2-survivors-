import test from 'node:test';
import assert from 'node:assert/strict';
import {openSaveProfile,RunSession} from '../src/app/run-session';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {newEquipmentAccount} from '../src/simulation/starship/inventory';
import {World} from '../src/simulation/world';
import {renderMenu} from '../src/ui/hud/m3-menu';
import {SaveControls} from '../src/ui/hud/save-controls';

const legacy='sc2-survivors-saves', separate='sc2-survivors-saves-single-file-recovery-v1';
const names=['current','backup1','backup2'];
function database(slots:unknown[]=[], failure?:'open'|'write'){
 const databases=new Map<string,Map<string,unknown>>([[legacy,new Map(names.slice(0,slots.length).map((key,i)=>[key,slots[i]]))]]);
 const opens:string[]=[];
 const factory={open(name:string){
  opens.push(name);
  const request:any={};
  queueMicrotask(()=>{
   if(failure==='open'){request.error=new DOMException('Blocked', 'SecurityError');request.onerror();return;}
   const existing=databases.has(name), storeData=databases.get(name)??new Map();
   databases.set(name,storeData);
   request.result={close(){},createObjectStore(){},transaction(_store:string,mode:string){
    if(mode==='readwrite'&&failure==='write')throw new DOMException('Storage is read-only','ReadOnlyError');
    let aborted=false;
    const tx={error:null,oncomplete:()=>{},onabort:()=>{},abort(){aborted=true;this.onabort();},objectStore(){return{
     get(key:string){const item:any={};queueMicrotask(()=>{item.result=storeData.get(key);item.onsuccess();});return item;},
     add(value:unknown,key:string){storeData.set(key,value);},put(value:unknown,key:string){storeData.set(key,value);},
    };}};
    queueMicrotask(()=>queueMicrotask(()=>{if(!aborted)tx.oncomplete();}));
    return tx;
   }};
   if(!existing)request.onupgradeneeded();
   request.onsuccess();
  });
  return request;
 }} as unknown as IDBFactory;
 return {factory,databases,opens};
}
function world(initial?:Awaited<ReturnType<typeof openSaveProfile>>){
 return new World({race:'terran',seed:71,waves:false,sandbox:true,terrain:false,obstacles:[],
  permanentProfile:initial?.profile,equipmentAccount:initial?.equipment??newEquipmentAccount(71)});
}
function fixture(dust:number){const w=world();w.starship.account.dust=dust;
 return writeArchive({profile:w.permanentProfile.exportJSON(),run:null,equipment:w.starship.account},1234);}
function session(initial:Awaited<ReturnType<typeof openSaveProfile>>){return new RunSession(world(initial),initial.repository,initial);}
function controls(s:RunSession){return new SaveControls(s,()=>{},()=>{});}
function start(s:RunSession){const p=s.prepareNewRun('terran','normal',0,null);assert.ok(s.commitNewRun(p.id,'ready','ready'));}

test('single-file current and valid backup still use the original save database',async()=>{
 const current=fixture(12),backup=fixture(24);
 for(const [slots,dust] of [[[current,backup],12],[['broken',backup],24]] as const){
  const db=database([...slots]),loaded=await openSaveProfile(db.factory,undefined,true);
  assert.ok(db.opens.includes(legacy));assert.equal(loaded.equipment?.dust,dust);
  assert.equal(controls(session(loaded)).failed,false);
  assert.deepEqual([...db.databases.get(legacy)!.values()],slots);
 }
});

test('single-file startup isolates unreadable original slots and reloads the new checkpoint',async()=>{
 const damaged=['broken',{legacy:'unreadable'},fixture(41)];
 const db=database(damaged),check=(b:ReturnType<typeof readArchive>['bundle'])=>{
  if(b.equipment?.dust===41)throw Error('Incompatible previous rules');
 };
 const loaded=await openSaveProfile(db.factory,check,true),s=session(loaded);
 assert.equal(s.report().mode,'separate');assert.equal(controls(s).failed,false);
 assert.equal(s.canResume,false);assert.deepEqual(db.opens,[separate,legacy]);
 start(s);assert.equal(await s.saveBeforeAdvance(),true);assert.ok(s.savedAt>0);
 assert.deepEqual([...db.databases.get(legacy)!.values()],damaged);
 const restarted=session(await openSaveProfile(db.factory,check,true));
 assert.equal(restarted.canResume,true);assert.equal(restarted.savedSnapshot?.state.runId,s.world.runId);
 assert.equal(controls(restarted).failed,false);
 assert.deepEqual([...db.databases.get(legacy)!.values()],damaged);
 db.databases.get(legacy)!.set('current',fixture(9));
 assert.equal(session(await openSaveProfile(db.factory,check,true)).savedSnapshot?.state.runId,s.world.runId);
 db.databases.get(legacy)!.set('current',damaged[0]);
 const web=session(await openSaveProfile(db.factory,check));
 assert.equal(controls(web).failed,true);assert.equal(await web.saveBeforeAdvance(),false);
 assert.deepEqual([...db.databases.get(legacy)!.values()],damaged);
});

test('single-file blocked storage opens the title and can export and import temporary checkpoints',async()=>{
 for(const factory of [undefined,database([], 'open').factory]){
  const s=session(await openSaveProfile(factory,undefined,true)),save=controls(s);
  assert.equal(save.failed,false);
  assert.match(renderMenu({page:'title',race:'terran',difficulty:'normal',preset:0,hero:null,loadPreview:null,error:''},s.world.permanentProfile,s),/本页.*导出存档/);
  assert.match(save.render('settings'),/本页.*导出存档/);
  start(s);assert.equal(await s.saveBeforeAdvance(),true);
  assert.equal(s.report().mode,'temporary');assert.equal(s.savedAt,0);assert.equal(s.world.interfacePaused,false);
  const raw=s.exportJSON();assert.equal(readArchive(raw).bundle.run?.state.runId,s.world.runId);
  const copy=session(await openSaveProfile(factory,undefined,true));
  const preview=copy.prepareLoad(raw);assert.ok(copy.commitLoad(preview.id,'ready','ready'));
  assert.equal(copy.world.runId,s.world.runId);assert.equal(await copy.saveBeforeAdvance(),true);
  assert.equal(copy.savedAt,0);assert.equal(controls(copy).failed,false);
 }
});

test('only the single-file session degrades to temporary when the browser refuses writes',async()=>{
 const prior=fixture(23),db=database([prior],'write');
 const local=session(await openSaveProfile(db.factory,undefined,true));
 assert.equal(local.world.starship.account.dust,23);start(local);
 assert.equal(await local.saveBeforeAdvance(),true);assert.equal(local.report().mode,'temporary');
 assert.equal(local.savedAt,0);assert.equal(controls(local).failed,false);
 const web=session(await openSaveProfile(db.factory));start(web);
 assert.equal(await web.saveBeforeAdvance(),false);assert.equal(controls(web).failed,true);
 assert.deepEqual([...db.databases.get(legacy)!.values()],[prior]);
});

test('single-file with unreadable original and recovery slots never writes either database',async()=>{
 const original=['old-a','old-b','old-c'],recovery=['new-a','new-b','new-c'],db=database(original);
 db.databases.set(separate,new Map(names.map((key,i)=>[key,recovery[i]])));
 const s=session(await openSaveProfile(db.factory,undefined,true));
 assert.equal(s.report().mode,'temporary');assert.equal(controls(s).failed,false);
 start(s);assert.equal(await s.saveBeforeAdvance(),true);assert.equal(s.savedAt,0);
 assert.deepEqual([...db.databases.get(legacy)!.values()],original);
 assert.deepEqual([...db.databases.get(separate)!.values()],recovery);
});
