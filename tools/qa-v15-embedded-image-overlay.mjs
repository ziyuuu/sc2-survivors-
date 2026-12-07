// Emit a source overlay for an isolated original-edition candidate. Does not write or build.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';

const [source, arm = 'B', ...extra] = process.argv.slice(2);
assert.ok(source && ['B', 'C'].includes(arm) && !extra.length,
  'Usage: node tools/qa-v15-embedded-image-overlay.mjs <isolated-main-source> [B|C]');
const managed = 'src/render/loaders/managed-textures.ts';
let loader = (await readFile(path.join(source, managed), 'utf8')).replaceAll('\r\n', '\n');
const replaceOnce = (text, before, after) => {
  const first = text.indexOf(before);
  assert.ok(first >= 0 && text.indexOf(before, first + before.length) === -1, 'Source anchor changed: ' + before);
  return text.slice(0, first) + after + text.slice(first + before.length);
};
if (arm === 'C') {
  const candidate = 'src/render/loaders/original-embedded-bitmaps.ts';
  const plugin = await readFile(new URL('../src/render/loaders/original-embedded-bitmaps.ts', import.meta.url), 'utf8');
  loader = replaceOnce(loader, "import {SharedImageSources} from './shared-image-sources';",
    "import {SharedImageSources} from './shared-image-sources';\nimport {originalEmbeddedBitmapSharing} from './original-embedded-bitmaps';");
  loader = replaceOnce(loader, 'const externalImages=new SharedImageSources();',
    'const externalImages=new SharedImageSources();\nconst shareOriginalEmbeddedBitmaps=originalEmbeddedBitmapSharing();');
  loader = replaceOnce(loader, "  return {name:'sc2_image_decode_budget'};\n });}",
    "  return {name:'sc2_image_decode_budget'};\n });if(!optimizedGraphics()&&httpStore())this.register(shareOriginalEmbeddedBitmaps);}");
  console.log(JSON.stringify({[managed]: loader, [candidate]: plugin}));
} else {
  const candidate = 'src/render/loaders/original-embedded-images.ts';
  const plugin = await readFile(new URL('./fixtures/v15-embedded-image-sharing-20261207.ts', import.meta.url), 'utf8');
  loader = replaceOnce(loader, "import {SharedImageSources} from './shared-image-sources';",
    "import {SharedImageSources} from './shared-image-sources';\nimport {originalEmbeddedImageSharing} from './original-embedded-images';");
  loader = replaceOnce(loader, 'const externalImages=new SharedImageSources();',
    'const externalImages=new SharedImageSources(),originalEmbeddedImages=new SharedImageSources();\n' +
    'const shareOriginalEmbeddedImages=originalEmbeddedImageSharing(originalEmbeddedImages);');
  loader = replaceOnce(loader, 'externalImages:{...externalImages.metrics},',
    'externalImages:{...externalImages.metrics},originalEmbeddedImages:{...originalEmbeddedImages.metrics},');
  loader = replaceOnce(loader, "  return {name:'sc2_image_decode_budget'};\n });}",
    "  return {name:'sc2_image_decode_budget'};\n });if(!optimizedGraphics()&&httpStore())this.register(shareOriginalEmbeddedImages);}");
  const localPlugin = replaceOnce(plugin, "'../../src/render/loaders/shared-image-sources'", "'./shared-image-sources'");
  console.log(JSON.stringify({[managed]: loader, [candidate]: localPlugin}));
}
