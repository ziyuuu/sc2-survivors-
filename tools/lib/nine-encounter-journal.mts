import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

/** Every native rule, imported contract and fixture that can change the experiment. */
export function encounterVersion(extras:string[]=[]){
 const hash=createHash('sha256'),files=new Set([
  'tools/lib/nine-encounter-setup.mts','tools/lib/nine-encounter-combat.mts',
  'tools/qa-nine-branches.mts','tools/qa-terran-budget.mts','tools/qa-campaign-controller.ts',
  'tools/lib/nine-encounter-infrastructure.mts',...extras,
 ]);
 for(const root of ['src/simulation','src/data'])for(const name of fs.readdirSync(root,{recursive:true,encoding:'utf8'})){
  if(/\.(?:ts|json)$/.test(name))files.add(path.posix.join(root,name.replaceAll('\\','/')));
 }
 const read=(f:string)=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n');
 for(const f of [...files].sort()){
  const code=read(f);hash.update(f+'\0'+code+'\0');
  for(const match of code.matchAll(/\bfrom\s+['"]([^'"]*docs\/project\/[^'"]+\.json)['"]/g)){
   hash.update(read(path.resolve(path.dirname(f),match[1]))+'\0');
  }
 }
 return hash.digest('hex').slice(0,12);
}

/** A killed run may leave part of its last line. Only fully written samples enter a resume. */
export function completedKeys(filename:string){
 const done=new Set<string>();
 if(!fs.existsSync(filename))return done;
 const bytes=fs.readFileSync(filename),complete=bytes.lastIndexOf(10)+1;
 if(complete!==bytes.length)fs.truncateSync(filename,complete);
 for(const line of bytes.subarray(0,complete).toString().split('\n').filter(Boolean)){
  const key=JSON.parse(line).key;
  if(typeof key!=='string'||done.has(key))throw Error('Invalid or duplicate trial '+key);
  done.add(key);
 }
 return done;
}
