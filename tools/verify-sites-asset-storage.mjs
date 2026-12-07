import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';

const [origin, inventoryFile, reportFile] = process.argv.slice(2);
assert.equal(new URL(origin).protocol, 'https:');
const input = await fs.readFile(inventoryFile);
const inventory = JSON.parse(input);
const entries = Object.entries(inventory);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = origin + '/' + sha(input);
const stateFile = reportFile + '.in-progress';
const done = new Set();
try {
  const prior = JSON.parse(await fs.readFile(stateFile, 'utf8'));
  if (prior.fingerprint === fingerprint) for (const name of prior.done) if (Object.hasOwn(inventory, name)) done.add(name);
} catch (e) { if (e.code !== 'ENOENT') throw e; }

// Retry transport errors and temporary edge responses. Integrity and permission checks fail immediately.
async function request(url, options = {}, body = false) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {...options, redirect:'error', signal:AbortSignal.timeout(60000)});
      if ([429, 502, 503, 504].includes(response.status) && attempt < 3) {
        await response.body?.cancel();
      } else {
        return {response, bytes:body ? Buffer.from(await response.arrayBuffer()) : null};
      }
    } catch (error) {
      if (attempt >= 3) throw error;
    }
    await delay(750 * 2 ** attempt);
  }
}
const failed = [], groups = new Map();
for (const entry of entries) {
  const name = entry[0];
  assert.match(name, /^bundle-[a-z0-9-]+\.bin$/);
  const group = /^bundle-\d/.test(name) ? 'legacy' : name.split('-')[1];
  if (!groups.has(group)) groups.set(group, entry);
}
const pending = entries.filter(([name]) => !done.has(name));
for (let start=0; start<pending.length; start+=24) {
  const batch=pending.slice(start,start+24);
  let cursor=0;
  await Promise.all(Array.from({length:4}, async()=>{
    while (cursor<batch.length) {
      const [name, expected]=batch[cursor++];
      try {
        const {response}=await request(origin+'/assets/'+name,{method:'HEAD'});
        assert.equal(response.status,200);
        assert.equal(Number(response.headers.get('content-length')),expected.bytes);
        assert.equal(response.headers.get('etag'),'"'+expected.sha256+'"');
        done.add(name);
      } catch (error) { failed.push({name,error:String(error)}); }
    }
  }));
  await fs.writeFile(stateFile,JSON.stringify({fingerprint,done:[...done]}));
  if ((start+24)%96===0 || start+24>=pending.length) console.log('Verified R2 headers',done.size,'/',entries.length);
}
const samples=[];
for (const [group,[name,expected]] of groups) {
  const {response,bytes}=await request(origin+'/assets/'+name,{},true);
  assert.equal(response.status,200);
  assert.equal(bytes.length,expected.bytes);
  assert.equal(sha(bytes),expected.sha256);
  samples.push({group,name,bytes:bytes.length,sha256:expected.sha256});
}
const {response:closed}=await request(origin+'/api/_delivery-assets/'+entries[0][0],{method:'PUT',body:'closed-endpoint-probe'});
assert.equal(closed.status,403);
const result={headChecked:done.size, failed, samples, uploadEndpointStatus:closed.status};
await fs.writeFile(reportFile,JSON.stringify(result,null,2));
console.log(JSON.stringify({headChecked:done.size,failed:failed.length,fullHashSamples:samples.length,uploadEndpointStatus:closed.status}));
assert.deepEqual(failed,[]);
