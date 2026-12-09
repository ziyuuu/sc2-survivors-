/** Serve only the generated app on top of the frozen compact resource closure, at one origin. */
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { preview } from 'vite';
import { createBackend } from './backend/service.mjs';

export async function packedOverlay(candidate, frozen) {
  const read = (base, name) => readFile(path.join(base, name));
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  const [a, b] = await Promise.all([frozen, candidate].map(async root => JSON.parse(await read(root, 'web-release.json'))));
  const closure = ['manifest', 'release', 'sourceWebRelease', 'packedWorker', 'packedWorkerSha256', 'packedWorkerProtocol'];
  assert.deepEqual(closure.map(field => b[field]), closure.map(field => a[field]));
  assert.match(a.manifest, /^asset-manifest\.[a-f\d]{64}\.json$/);
  assert.match(a.packedWorker, /^sites-sw\.[a-f\d]{20}\.js$/);
  for (const name of [a.manifest, a.packedWorker, 'sites-pack-index.js', 'compressed-resource-provenance.json']) {
    const [left, right] = await Promise.all([frozen, candidate].map(root => read(root, name)));
    assert.ok(left.equals(right), `Packed candidate changed a resource contract: ${name}`);
  }
  const html = (await read(candidate, 'index.html')).toString();
  const entry = /<script type="module"[^>]*src="\.\/(assets\/index-[\w-]+\.js)"/.exec(html)?.[1];
  const css = /<link rel="stylesheet"[^>]*href="\.\/(assets\/index-[\w-]+\.css)"/.exec(html)?.[1];
  assert.ok(entry && css && html.includes(b.appBuildId));
  const code = `assets/sc2-entry.${b.compressedEntrySha256.slice(0, 16)}.js.gz`;
  assert.equal(sha(await read(candidate, code)), b.compressedEntrySha256);
  assert.ok((await read(candidate, entry)).includes(path.basename(code)));
  assert.ok((await read(candidate, css)).equals(await read(frozen, css)));
  return new Map([['index.html', 'text/html; charset=utf-8'], ['web-release.json', 'application/json'],
    [entry, 'text/javascript; charset=utf-8'], [code, 'application/gzip']]);
}

export async function startSourcePackedServer(candidate, frozen) {
  const overrides = await packedOverlay(candidate, frozen);
  const backend = createBackend({ config: { enabled: false }, maintenance: false });
  const server = await preview({ configFile: false, publicDir: false, logLevel: 'error', appType: 'mpa',
    build: { outDir: frozen }, preview: { host: '127.0.0.1', port: 0, strictPort: true },
    plugins: [{ name: 'source-packed-app-only', configurePreviewServer(previewServer) {
      previewServer.middlewares.use((req, res, next) => {
        if (backend.handle(req, res)) return;
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const pathname = (req.url ?? '').split('?')[0];
        const file = pathname === '/' ? 'index.html' : pathname.slice(1);
        const mime = overrides.get(file);
        if (!mime) return next();
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
        if (req.method === 'HEAD') return res.end();
        const stream = createReadStream(path.join(candidate, file));
        stream.on('error', error => res.destroy(error));
        res.on('close', () => stream.destroy());
        stream.pipe(res);
      });
    } }],
  });
  const address = server.httpServer.address();
  return { url: `http://127.0.0.1:${address.port}`, close: async () => { await server.close(); await backend.close(); } };
}
