/** Self-contained wiring to the existing formal checkpoint drivers. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';
import { installSourceStreamWindow } from './qa-v15-source-interleaved-page.mjs';

const [mode, stageText, variant, root, app, fixtureOrTier] = process.argv.slice(2);
assert.ok(['verify', 'clean', 'count', 'witness'].includes(mode) && ['12', '17'].includes(stageText) && ['A', 'B'].includes(variant));
const stage = Number(stageText);
const verify = mode === 'verify';
const countMs = Number(process.env.SC2_V15_SOURCE_COUNT_MS ?? 28500);
assert.ok(Number.isInteger(countMs) && countMs >= 6000 && countMs <= 28500);
const packedBase = process.env.SC2_V15_SOURCE_PACKED_BASE && resolve(process.env.SC2_V15_SOURCE_PACKED_BASE);
assert.ok(!packedBase || !process.env.SC2_V15_GROWTH_ASSET_ROOT, 'Packed and original asset overlays cannot be combined');
assert.ok(verify || root && /^[a-f\d]{64}$/.test(app));
assert.ok(stage === 12 || mode !== 'witness', 'The replay pixel witness uses the exact Stage 12 battle checkpoint');
assert.ok(verify || stage === 12 || fixtureOrTier, 'Legal Stage 16 reward checkpoint required');
const url = new URL(stage === 12 ? './qa-v15-frame-tail.mts' : './qa-v15-stage17-shared-pose-run.mts', import.meta.url);
let source = readFileSync(url, 'utf8').replace(/\r\n/g, '\n');
function replace(anchor: string, next: string) {
  assert.equal(source.split(anchor).length, 2, `Expected one driver anchor: ${anchor}`);
  source = source.replace(anchor, () => next);
}

// Send a single serializable browser function. The release application bundle is not rewritten.
const fixedStepTiming = stage === 12 && mode === 'clean' && process.env.SC2_QA_FIXED_STEP_TIMING === '1';
const install = `await page.evaluate((${installSourceStreamWindow.toString()}), ${JSON.stringify({ stage, mode, variant, fixedStepTiming })});`;
const finish = `const sourceStream = await page.evaluate(() => (window as any).qaSourceStream.finish());
 assert.ok(!sourceStream.contextLost && (sourceStream.rows.length > 30 || ${mode === 'witness'} && sourceStream.witnesses.length === 5));
 await fs.writeFile(path.join(out,'source-stream.json'), JSON.stringify(sourceStream));`;

for (const extraProbe of ['SC2_QA_GATE_DEPTH', 'SC2_QA_EFFECT_POOL', 'SC2_QA_EQUIVALENT_VERTICES', 'SC2_QA_DEPTH_FIRST', 'SC2_QA_PASS_FLUSH', 'SC2_QA_RENDER_SIM']) {
  assert.ok(!process.env[extraProbe], `Independent SourceDrawBatch window excludes ${extraProbe}`);
}

if (stage === 12) {
  if (packedBase) replace('async function openReleaseServer() {', `async function openReleaseServer() {
    if (!packed) throw Error('Packed application overlay expected');
    const {startSourcePackedServer}=await import('./qa-v15-source-interleaved-packed.mjs');
    return startSourcePackedServer(root,${JSON.stringify(packedBase)});
  }
  async function unusedUnlayeredReleaseServer() {`);
  const original = source.indexOf('  if(renderWork){');
  const next = source.indexOf('  if (shopMode) {', original);
  assert.ok(original >= 0 && next > original);
  const wait = mode === 'witness'
    ? `await page.waitForFunction(() => (window as any).qaSourceStream.done, null, {timeout: 90000, polling: 150});`
    : `await page.waitForTimeout(${mode === 'count' ? countMs : 28500});`;
  source = source.slice(0, original) + `  if(renderWork){
    ${install}
    mark('source interleaved ${mode} ${variant}');
    await page.locator('.pause-actions [data-action=pause]:visible').first().click({timeout:8000});
    ${wait}
    ${finish}
    ${fixedStepTiming ? "await page.screenshot({path:path.join(out,'after-window.png'),timeout:8000});" : ''}
    assert.deepEqual(pageErrors,[]);
    mark('capture finished');return;
  }
` + source.slice(next);
  process.argv = [process.argv[0], fileURLToPath(url), verify ? '--render-check' : '--render-work', root, app, fixtureOrTier || 'low'];
} else {
  // Keep renderWindow's packed-release and legal-save checks, omit its separate GPU census.
  const otherProbe = source.indexOf(' if(renderWindow){');
  const next = source.indexOf(' const splitPasses=', otherProbe);
  assert.ok(otherProbe > source.indexOf(' await installStage17Runtime(page);') && next > otherProbe);
  source = source.slice(0, otherProbe) + source.slice(next);
  replace(' await installStage17Runtime(page);', ` await installStage17Runtime(page);
 ${install}`);
  replace(' battleState=await page.evaluate(frameWindow=>{', ` ${finish}
 battleState=await page.evaluate(frameWindow=>{`);
  if (packedBase) replace('server=await startQaReleaseServer(root);', `server=await (await import('./qa-v15-source-interleaved-packed.mjs')).startSourcePackedServer(root,${JSON.stringify(packedBase)});`);
  if (process.env.SC2_V15_GROWTH_ASSET_ROOT) {
    const assets = resolve(process.env.SC2_V15_GROWTH_ASSET_ROOT);
    if (!verify) {
      const release = JSON.parse(await readFile(resolve(root, 'web-release.json'), 'utf8'));
      assert.ok(!release.packedWorker, 'Asset overlay is for the original release only');
      const pair = await Promise.all([root, assets].map(base => readFile(resolve(base, release.manifest))));
      assert.ok(pair[0].equals(pair[1]), 'Candidate and frozen original asset manifests differ');
    }
    replace('server=await startQaReleaseServer(root);', `server=await (async()=>{
     const {createGameServer}=await import('./coze-web-server.mjs');
     const instance=createGameServer({webRoot:root,assetRoot:${JSON.stringify(assets)},backendOptions:{config:{enabled:false},maintenance:false}});
     await new Promise<void>((resolve,reject)=>{instance.once('error',reject);instance.listen(0,'127.0.0.1',resolve);});
     const address=instance.address();
     assert.ok(address&&typeof address!=='string');
     return {url:'http://127.0.0.1:'+address.port,close:()=>new Promise<void>((resolve,reject)=>instance.close(error=>error?reject(error):resolve()))};
    })();`);
  }
  process.argv = [process.argv[0], fileURLToPath(url), verify ? '--verify-render-window' : '--render-window', root, app, fixtureOrTier];
}

if (verify && root && packedBase) {
  const {packedOverlay} = await import('./qa-v15-source-interleaved-packed.mjs');
  console.log(JSON.stringify({ packedOverlay: [...(await packedOverlay(root, packedBase)).keys()] }));
}

const { code: transpiled } = transformSync(source, { loader: 'ts', format: 'esm',
  define: { 'import.meta.url': JSON.stringify(url.href) } });
const moduleDir = dirname(fileURLToPath(url));
const absolute = (name: string) => {
  if (!name.startsWith('.')) return import.meta.resolve(name);
  const path = resolve(moduleDir, name);
  const found = [path, path + '.ts', path + '.mts', path + '.mjs'].find(existsSync);
  assert.ok(found, `Unresolved driver import ${name}`);
  return pathToFileURL(found).href;
};
const js = transpiled.replace(/(from |import\()(["'])([^\s"']+)\2/g,
  (_, prefix, _quote, name) => prefix + JSON.stringify(absolute(name)));

if (verify && !root) {
  // Syntax including the two derived driver modules, without executing their top level.
  const result = transformSync(js, { loader: 'js', format: 'esm' });
  console.log(JSON.stringify({ stage, driver: url.href, jsBytes: Buffer.byteLength(result.code), browserLaunched: false }));
} else {
  try { await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`); }
  catch (error) { console.error(String(error)); process.exitCode = 1; }
}
