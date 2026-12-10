/** Use the same production checkpoint drivers for CPU timings and material-table pixel comparisons. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [edition, order, control, candidate, workParent, mode = 'timing'] = process.argv.slice(2);
assert.ok(['compact','original'].includes(edition) && ['AB','BA','ABBA'].includes(order));
assert.ok(mode === 'timing' || mode === 'material-pixels' && order === 'AB');
const pixels=mode==='material-pixels';
const workspace=fileURLToPath(new URL('../',import.meta.url));
const isCompact=edition==='compact';
if (isCompact) assert.ok(process.env.SC2_QA_REPLAY, 'Select the local read-only checkpoint');
const versions=await Promise.all([control,candidate].map(async root=>JSON.parse(await fs.readFile(path.join(root,'web-release.json'),'utf8'))));
assert.equal(versions[0].appBuildId,'a6d03a1807900cfd13edf7b5c9a8f08cc0e13b6c54cae95ec046ee8d1d6443f8');
assert.equal(versions[1].appBuildId,pixels?'371cf45b228440f4322207508d213c983a7d45c22ab750a3b0207690b87c90e2':'8b50e5c2f88a7072ab7feab73a569b25adf4be95e28f3fea87466e01ab264d69');
assert.equal(versions[0].release,versions[1].release);
await fs.mkdir(workParent,{recursive:true});
const run=await fs.mkdtemp(path.join(workParent,edition+'-'));
console.log('Session',run);
const results=[];
for (const [i,arm] of [...order].entries()) {
  const root=arm==='A'?control:candidate, app=versions[arm==='A'?0:1].appBuildId;
  const work=path.join(run,`${i+1}${arm}`);
  await fs.mkdir(work);
  const env={...process.env,SC2_QA_RUN_DIR:work,SC2_QA_FIXED_STEP_TIMING:pixels?'0':'1'};
  if (isCompact) env.SC2_QA_PACKED_ASSETS=control;
  else env.SC2_V15_GROWTH_ASSET_ROOT=control;
  if(pixels){env.SC2_QA_MATERIAL_WITNESS='1';env.SC2_QA_WEAPON_WITNESS='1';}
  const args=isCompact ? ['tools/qa-v15-bio-mobile-run.mts',pixels?'visual':'clean',root,app,env.SC2_QA_REPLAY,'844x390@3','medium',pixels?'20':'2',pixels?'26':'42']
    : pixels ? ['tools/qa-v15-frame-tail.mts','--growth-witness',root,app]
    : ['tools/qa-v15-source-interleaved-run.mts','clean','12',arm,root,app];
  const child=spawnSync(process.execPath,['--import','tsx',...args],{cwd:workspace,env,stdio:'inherit',windowsHide:true});
  assert.equal(child.status,0,`Game runner failed in ${edition} ${arm}`);
  const dirs=await fs.readdir(work);
  assert.equal(dirs.length,1);
  const dir=path.join(work,dirs[0]);
  const filename=isCompact?'stage18-timing.json':'main-frame-tail.json';
  const report=JSON.parse(await fs.readFile(path.join(dir,filename),'utf8'));
  const {cleanup,errors,pageErrors}=report;
  assert.deepEqual(errors??pageErrors,[]);
  assert.deepEqual(cleanup.remainingPids,[]);
  assert.equal(cleanup.listeners,0);
  if (pixels) {
    const witness = report.output?.witness ?? report.witness;
    const initialColumns = arm === 'A' ? 1024 : 128;
    assert.equal(witness.frames.length,5);
    for (const frame of witness.frames) {
      const tables = frame.materialTables;
      assert.ok(tables?.widths[initialColumns] > 0, 'Expected starting width in resident tables');
      assert.ok(tables.activeTables > 0 && tables.maxUsedSlots > 0, 'Expected active units using material tables');
    }
  }
  results.push(path.join(dir,filename));
  console.log('closed',edition,`${i+1}${arm}`,cleanup.trackedPids.length,'processes');
}
if(pixels){
  const comparison=spawnSync(process.execPath,['tools/qa-v22-weapon-desktop-summary.mjs','pixels',...results],{cwd:workspace,stdio:'inherit',windowsHide:true});
  assert.equal(comparison.status,0,'Same fixed-step pixel comparison failed');
}
