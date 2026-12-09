import {readArchive,type SaveBundle} from './archive';

const invalidSlot=Symbol('invalid save slot');
const validated=Symbol('validated archive');
type Slot=string|null|typeof invalidSlot;
type WriteOptions={validated?:typeof validated;recovering?:boolean};
const names=['current','backup1','backup2'] as const;
const slot=(value:unknown):Slot=>value==null?null:typeof value==='string'?value:invalidSlot;

export interface SaveBackend {
 read():Promise<Slot[]>;
 commit(raw:string,expected?:Slot,options?:WriteOptions):Promise<void>;
}

export class IndexedSaveBackend implements SaveBackend {
 private db:Promise<IDBDatabase>;
 constructor(factory:IDBFactory,database='sc2-survivors-saves'){this.db=new Promise((resolve,reject)=>{const request=factory.open(database,1);request.onupgradeneeded=()=>request.result.createObjectStore('snapshots');request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result);};request.onerror=()=>reject(request.error??Error('无法打开本地存档'));request.onblocked=()=>reject(Error('存档被其他窗口占用，请关闭其他游戏窗口'));});}

 async read(){
  const db=await this.db;
  return new Promise<Slot[]>((resolve,reject)=>{
   const tx=db.transaction('snapshots','readonly'),store=tx.objectStore('snapshots'),values:Slot[]=[];
   names.forEach((name,i)=>{const req=store.get(name);req.onsuccess=()=>{values[i]=slot(req.result);};});
   tx.oncomplete=()=>resolve(values);tx.onabort=tx.onerror=()=>reject(tx.error??Error('存档读取中断'));
  });
 }

 async commit(raw:string,expected?:Slot,options?:WriteOptions){
  if(options?.validated!==validated)readArchive(raw);
  const db=await this.db;
  return new Promise<void>((resolve,reject)=>{
   const tx=db.transaction('snapshots','readwrite'),store=tx.objectStore('snapshots'),values:unknown[]=[];
   let pending=names.length;
   names.forEach((name,i)=>{
    const request=store.get(name);
    request.onsuccess=()=>{
     values[i]=request.result;
     if(--pending)return;
     if(expected!==undefined&&slot(values[0])!==expected){
      reject(Error('另一页面已保存新进度。请导出本页备份并重新打开游戏，避免覆盖装备。'));tx.abort();return;
     }
     const put=(index:number,value:string,invalid=false)=>{
      if(values[index]!=null&&(invalid||slot(values[index])===invalidSlot||index===0&&options?.recovering)){
       store.add(values[index],'recovery/'+names[index]+'/'+crypto.randomUUID());
      }
      store.put(value,names[index]);
     };
     // When recovering, keep both backups exactly where the complete validator found them.
     if(!options?.recovering){
      const valid=(value:unknown)=>{if(typeof value!=='string')return false;try{readArchive(value);return true;}catch{return false;}};
      if(typeof values[0]==='string'&&valid(values[0])){
       const backupOK=typeof values[1]==='string'&&valid(values[1]);
       if(backupOK)put(2,values[1] as string);
       put(1,values[0],!backupOK);
      }
     }
     put(0,raw);
    };
   });
   tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(tx.error??Error('保存中断'));
  });
 }
}

export class SaveRepository {
 private expected:Slot|undefined;private unreadable=false;private recovering=false;
 constructor(private backend:SaveBackend){}
 async load(check?:(bundle:SaveBundle)=>void){
  const slots=await this.backend.read();this.expected=slots[0]??null;this.unreadable=false;this.recovering=false;let error='';
  for(let i=0;i<slots.length;i++){
   const raw=slots[i];if(raw===null)continue;
   try{
    if(raw===invalidSlot)throw Error('存档槽位格式无效');
    const current=readArchive(raw);check?.(current.bundle);this.recovering=i>0;
    return {...current,raw,notice:i?'主存档不可用；已找到上一份有效备份。':''};
   }catch(e){error=String((e as Error).message);}
  }
  this.unreadable=!!error;this.recovering=!!error;
  return {bundle:null,savedAt:0,raw:null,empty:slots.length>=3&&slots.every(s=>s===null),notice:error?'当前版本存档无法读取，原文件已保留。请导入有效备份：'+error:''};
 }
 allowRecovery(){this.unreadable=false;}
 preserveUnreadable(){this.unreadable=true;this.recovering=true;}
 async commit(raw:string){
  const {savedAt}=readArchive(raw);
  if(this.expected===undefined&&!this.unreadable)await this.load();
  if(this.unreadable)throw Error('原存档无法读取，已停止覆盖；请导入有效备份');
  await this.backend.commit(raw,this.expected,{validated,recovering:this.recovering});
  this.expected=raw;this.recovering=false;return savedAt;
 }
}
