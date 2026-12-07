// Select the original 60-second absolute deadline with SC2_V15_AUDIO_BATCH=before.
import {execFileSync} from 'node:child_process';
import {registerHooks, stripTypeScriptTypes} from 'node:module';
import {after} from 'node:test';
import {fileURLToPath} from 'node:url';

const mode = process.env.SC2_V15_AUDIO_BATCH;
if (mode && mode !== 'before') throw new Error('Unknown audio batch mode ' + mode);
if (mode === 'before') {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const frozen = new Map();
  for (const name of ['src/assets/preparation-wait.ts', 'src/render/effects/audio.ts']) {
    const original = execFileSync('git', ['show', '4a197a40:' + name], {
      cwd: root, encoding: 'utf8', windowsHide: true
    });
    frozen.set(new URL('../' + name, import.meta.url).href,
      stripTypeScriptTypes(original, {mode: 'transform'}));
  }
  const hooks = registerHooks({load(url, context, next) {
    if (!frozen.has(url)) return next(url, context);
    return {format: 'module', source: frozen.get(url), shortCircuit: true};
  }});
  after(() => hooks.deregister());
}
await import('../test/audio-bank-progress.test.mjs');
