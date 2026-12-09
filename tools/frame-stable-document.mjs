// This function is embedded in the single-file desktop edition. Its only
// inputs are the verified release files written into that same document.
export async function startFrameStableDocument(manifestName, programHash) {
  const base = 'https://sc2-file.invalid/';
  const local = path => new URL(path, document.baseURI).href;
  const nativeFetch = window.fetch.bind(window);
  const files = new Map();
  for (const node of document.querySelectorAll('script[data-file]')) files.set(node.dataset.file, node);

  function contents(node, signal) {
    signal?.throwIfAborted();
    const data = node.textContent;
    const bytes = typeof Uint8Array.fromBase64 === 'function' ? Uint8Array.fromBase64(data) :
      Uint8Array.from(atob(data), c => c.charCodeAt(0));
    const blob = new Blob([bytes], {type: node.dataset.mime});
    return new Response(node.dataset.gzip === '1' ? blob.stream().pipeThrough(new DecompressionStream('gzip')) : blob,
      {headers: {'Content-Type': node.dataset.mime}});
  }
  const immutable = hash => files.get(hash);
  const textResponse = value => new Response(value, {headers: {'Content-Type': 'application/json'}});
  const manifest = document.getElementById('sc2-file-manifest');
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, document.baseURI);
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    signal?.throwIfAborted();
    if (url.protocol === 'blob:' || url.protocol === 'data:') return nativeFetch(input, init);
    if (url.href === local(manifestName)) return textResponse(manifest.textContent);
    if (url.href === local('runtime-config.json')) return textResponse(JSON.stringify({assetBaseUrl: base}));
    const path = url.origin + '/' === base ? /^\/assets\/([a-f0-9]{64})\.[a-z0-9]+$/.exec(url.pathname) : null;
    let node = path && immutable(path[1]);
    if (!node) for (const name of ['basis_transcoder.js','basis_transcoder.wasm']) {
      if (url.href === local('basis/' + name)) node = files.get(name);
    }
    return node ? contents(node, signal) : new Response('Local resource unavailable', {status:404});
  };
  // The release normally caches verified HTTP bytes. In a file, the embedded
  // bytes are already durable. Saves and settings keep their normal databases.
  const fileCache = {
    async match(key) {
      const match = /^\/__sc2_resource_cache__\/([a-f0-9]{64})$/.exec(new URL(key instanceof Request ? key.url : key).pathname);
      const node = match && immutable(match[1]);
      return node ? contents(node) : undefined;
    },
    async put(key) { if (!await this.match(key)) throw Error('Unknown embedded asset'); },
    async delete() { return false; }
  };
  const resourceCaches = {
    async open(name) {
      if (name !== 'sc2-resource-bytes-v1') throw Error('Unknown resource cache');
      return fileCache;
    },
    async delete() { return false; }
  };
  try {
    if (!localStorage.getItem('sc2.graphics.v1')) {
      localStorage.setItem('sc2.graphics.v1', JSON.stringify({version:1,preset:'low',tier:'low',texture:'low'}));
    }
  } catch { /* Private browsing may deny persistent settings. */ }
  globalThis.__SC2_PACKED_GRAPHICS__ = true;
  globalThis.__SC2_SINGLE_FILE__ = true;
  globalThis.__sc2SingleFileCaches = resourceCaches;
  const program = await contents(files.get('entry')).arrayBuffer();
  const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',program)), b => b.toString(16).padStart(2,'0')).join('');
  if (actual !== programHash) throw Error('离线游戏程序校验失败');
  const url = URL.createObjectURL(new Blob(['const caches=globalThis.__sc2SingleFileCaches;\n',program], {type:'text/javascript'}));
  try { await import(url); } finally { URL.revokeObjectURL(url); }
}
