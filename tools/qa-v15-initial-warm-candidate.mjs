// Read-only source candidate. --overlay provides audited inputs for an isolated build.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import fs from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const [mode, sourceRoot, budgetFlag, budgetArg, ...extra] = process.argv.slice(2);
const budget = budgetFlag === undefined ? 8 : Number(budgetArg);
assert.ok(['--check', '--patch', '--overlay'].includes(mode) && sourceRoot && !extra.length &&
  (budgetFlag === undefined || (budgetFlag === '--budget' && [8, 24].includes(budget))),
  'Usage: node tools/qa-v15-initial-warm-candidate.mjs --check|--patch|--overlay <isolated-base-root> [--budget 8|24]');
const target = 'src/render/scene/battle-renderer.ts';
const added = 'src/render/scene/initial-prewarm-batches.ts';
const original = (await fs.readFile(path.join(sourceRoot, target), 'utf8')).replaceAll('\r\n', '\n');
const helperPath = fileURLToPath(new URL('./qa-v15-initial-warm-source.ts', import.meta.url));
const originalHelper = (await fs.readFile(helperPath, 'utf8')).replaceAll('\r\n', '\n').trimEnd();
const budgetGuard = 'batch.weight + weight > 8';
const offset = originalHelper.indexOf(budgetGuard);
assert.ok(offset >= 0 && originalHelper.lastIndexOf(budgetGuard) === offset, 'Initial prewarm budget anchor changed');
const helper = originalHelper.replace(budgetGuard, `batch.weight + weight > ${budget}`);
const roots = '  const roots=includeTemplates?[...[...this.podTemplates.values(),...this.podBirthTemplates.values(),...this.podDeathTemplates.values()].map(g=>g.scene),...(this.hiveTemplate?[this.hiveTemplate]:[]),...(this.hiveDeathTemplate?[this.hiveDeathTemplate.scene]:[])]:[];';
const rootExpression = roots.slice('  const roots=includeTemplates?'.length, -':[];'.length);
const heading = ' /** Compile and make the first draw with the actual batches while the loading gate is active. */';
const edits = [
  ["import {verifyShaderLink,waitForShaderLinks} from './shader-preparation';",
   "import {verifyShaderLink,waitForShaderLinks} from './shader-preparation';\nimport {prewarmInitialSceneBatches} from './initial-prewarm-batches';"],
  [heading, ` private initialWarmRoots():THREE.Object3D[]{
  return ${rootExpression};
 }
 private async prewarmInitialScene(meshes:THREE.InstancedMesh[]){
  if(!optimizedGraphics()&&this.entryPreparation){
   const epoch=this.contextEpoch,control=this.preparationControl;
   const used=await prewarmInitialSceneBatches(meshes,this.initialWarmRoots(),{
    draw:(batch,roots)=>this.prewarmBatches(batch,false,roots),
    check:()=>{
     if(epoch!==this.contextEpoch||this.renderer.getContext().isContextLost())throw Error('画面资源已失效，请重试');
     if(!this.entryPreparation||this.preparationControl!==control||control?.cancelled?.())throw Error('战场准备已取消');
    },
   });
   if(used)return;
  }
  await this.prewarmBatches(meshes,true);
 }
${heading}`],
  [roots, '  const roots=includeTemplates?this.initialWarmRoots():[];'],
  ['   await this.prewarmBatches(inactive,true);', '   await this.prewarmInitialScene(inactive);'],
];

const lines = original.split('\n');
let modified = original, advance = 0;
const hunks = edits.map(([before, after]) => {
  const index = lines.indexOf(before);
  assert.ok(index > 0 && lines.lastIndexOf(before) === index, 'Source candidate anchor changed: ' + before);
  const next = after.split('\n');
  modified = modified.replace(before, after);
  const hunk = [`@@ -${index},3 +${index + advance},${next.length + 2} @@`, ' ' + lines[index - 1],
    '-' + before, ...next.map(line => '+' + line), ' ' + lines[index + 1]];
  advance += next.length - 1;
  return hunk.join('\n');
});

stripTypeScriptTypes(modified, {mode: 'transform'});
const tsc = fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url));
try {
  await promisify(execFile)(process.execPath, [tsc, '--ignoreConfig', '--noEmit', '--strict', '--skipLibCheck',
    '--target', 'ES2022', '--module', 'ESNext', '--moduleResolution', 'Bundler', helperPath], {windowsHide: true});
} catch (error) {
  throw Error(error.stdout || error.stderr || error.message, {cause: error});
}
stripTypeScriptTypes(helper);
if (mode === '--overlay') {
  process.stdout.write(JSON.stringify({[target]: modified, [added]: helper + '\n'}));
} else if (mode === '--patch') {
  const body = helper.split('\n');
  process.stdout.write([
    `diff --git a/${target} b/${target}`, `--- a/${target}`, `+++ b/${target}`, ...hunks,
    `diff --git a/${added} b/${added}`, 'new file mode 100644', '--- /dev/null', `+++ b/${added}`,
    `@@ -0,0 +1,${body.length} @@`, ...body.map(line => '+' + line), '',
  ].join('\n'));
} else {
  console.log(JSON.stringify({budget, syntaxChecked: target, strictTypeChecked: path.basename(helperPath), candidateFiles: [target, added]}));
}
