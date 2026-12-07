// Isolated QA. Call after required/optional resource preparation is drained.
// This never changes the AudioBuffer map or any playing AudioNode.
export function retireDecodedNativeAudioInputs(store, audio, {apply = false, confirmedDiskHashes} = {}) {
  const empty = {groups: 0, ids: 0, bytes: 0};
  if (store.activeTier !== 'high') return {...empty, skipped: 'tier'};
  if (store.cache.warning && !confirmedDiskHashes) return {...empty, skipped: 'disk-cache-warning'};
  if (audio.decodedJobs.size) return {...empty, skipped: 'decoding'};
  if (store.prefetching.size) return {...empty, skipped: 'prefetching'};

  const groups = new Map();
  for (const [id, row] of Object.entries(store.manifest.assets)) {
    for (const entry of [row, ...Object.values(row.variants ?? {})]) {
      let group = groups.get(entry.sha256);
      if (!group) {
        group = {allowed: true, ids: new Set(), bytes: entry.bytes};
        groups.set(entry.sha256, group);
      }
      group.ids.add(id);
      const sample = id.slice('audio.'.length);
      group.allowed &&= entry === row && !row.variants && row.mime === 'audio/wav' &&
        id.startsWith('audio.sc2.source.') && audio.preparedSamples.has(sample) && audio.buffers.has(sample);
    }
  }
  const live = new Map();
  for (const [key, url] of store.variantUrls) {
    const separator = key.lastIndexOf('@'), id = key.slice(0, separator);
    const row = store.record(id, key.slice(separator + 1));
    if (!row) throw Error('Sample residency probe found a variant without a manifest record');
    const refs = live.get(url) ?? [];
    refs.push({key, id, hash: row.sha256});
    live.set(url, refs);
  }
  const activeIds = new Map();
  for (const [id, url] of Object.entries(store.urls)) {
    const ids = activeIds.get(url) ?? [];
    ids.push(id);
    activeIds.set(url, ids);
  }

  const result = {...empty, skipped: null};
  for (const [url, references] of live) {
    const hash = references[0].hash, group = groups.get(hash);
    if (!group?.allowed || !url.startsWith('blob:') || references.some(row => row.hash !== hash) ||
        (confirmedDiskHashes && !confirmedDiskHashes.has(hash))) continue;
    const ids = activeIds.get(url) ?? [];
    if (ids.some(id => !group.ids.has(id))) continue;
    if (apply) {
      for (const id of ids) delete store.urls[id];
      for (const {key} of references) store.variantUrls.delete(key);
      store.shared.delete(hash);
      URL.revokeObjectURL(url);
    }
    result.groups++;
    result.ids += ids.length;
    result.bytes += group.bytes;
  }
  return result;
}
