// Diagnostic-only CDP sampling for the first 32 seconds of the formal prepare gate.
export async function armLoadCPU(page) {
  const intervalUs = 2500, limitMs = 32000;
  const client = await page.context().newCDPSession(page);
  let anchor;
  try {
    await client.send('Performance.enable', {timeDomain: 'timeTicks'});
    await client.send('Profiler.enable');
    await client.send('Profiler.setSamplingInterval', {interval: intervalUs});
    const before = await page.evaluate(() => performance.now());
    const {metrics} = await client.send('Performance.getMetrics');
    const after = await page.evaluate(() => performance.now());
    const timestamp = metrics.find(row => row.name === 'Timestamp')?.value;
    if (!Number.isFinite(timestamp)) throw Error('CDP monotonic clock is unavailable');
    anchor = {pageMs: (before + after) / 2, cdpUs: timestamp * 1000000, uncertaintyMs: (after - before) / 2};
    await client.send('Profiler.start');
  } catch (error) {
    await client.detach();
    throw error;
  }
  let result, timer;
  const stop = reason => result ??= (async () => {
    clearTimeout(timer);
    try {
      const {profile} = await client.send('Profiler.stop');
      return {profile, anchor, intervalUs, limitMs, reason};
    } finally { await client.detach(); }
  })();
  timer = setTimeout(() => { void stop('32s-window').catch(() => {}); }, limitMs);
  timer.unref();
  return stop;
}

export function summarizeLoadCPU({profile, anchor}, io) {
  const pageTime = us => anchor.pageMs + (us - anchor.cdpUs) / 1000;
  const profileStart = pageTime(profile.startTime), profileEnd = pageTime(profile.endTime);
  const failed = io.intervals.filter(row => row.phase === 'load' && row.label === 'cache.put' && row.result === 'false');
  const firstFalse = failed.length ? Math.min(...failed.map(row => row.end)) : null;
  const tasks = (io.longTasks ?? []).filter(t => t.start >= profileStart && t.end <= profileEnd && t.end <= io.shopAt);
  const preceding = firstFalse === null ? null : tasks.findLast(t => t.end <= firstFalse && firstFalse - t.end <= 150);
  const task = preceding ?? [...tasks].sort((a, b) => (b.end - b.start) - (a.end - a.start))[0];
  const clockGap = profileStart - anchor.pageMs;
  const base = {profileStart, profileEnd, firstFalse, uncertaintyMs: anchor.uncertaintyMs};
  if (clockGap < -anchor.uncertaintyMs - 10 || clockGap > 1000) {
    return {...base, task: null, clockError: 'CDP profile start does not align with the sampled page clock'};
  }
  if (!task) return {...base, task: null};
  const ids = new Map(profile.nodes.map(node => [node.id, node]));
  const parents = new Map(profile.nodes.flatMap(node => (node.children ?? []).map(id => [id, node.id])));
  const stacks = new Map(), leaves = new Map();
  function stack(id) {
    const chain = [];
    while (ids.has(id)) {
      const {functionName, url, lineNumber, columnNumber} = ids.get(id).callFrame;
      if (functionName !== '(root)') {
        chain.push({name: functionName || '(anonymous)', url, line: lineNumber + 1, column: columnNumber + 1});
      }
      id = parents.get(id);
    }
    return chain.reverse();
  }
  let at = profile.startTime, coveredMs = 0, samples = 0, maxSampleDeltaUs = 0;
  for (let i = 0; i < (profile.samples?.length ?? 0); i++) {
    const next = at + (profile.timeDeltas[i] ?? 0);
    const ms = Math.min(task.end, pageTime(next)) - Math.max(task.start, pageTime(at));
    if (ms > 0) {
      const id = profile.samples[i];
      const item = stacks.get(id) ?? {stack: stack(id), sampledWallMs: 0, samples: 0};
      item.sampledWallMs += ms;
      item.samples++;
      stacks.set(id, item);
      const name = item.stack.at(-1)?.name ?? '(root)';
      const leaf = leaves.get(name) ?? {name, sampledWallMs: 0, samples: 0};
      leaf.sampledWallMs += ms;
      leaf.samples++;
      leaves.set(name, leaf);
      coveredMs += ms;
      samples++;
      maxSampleDeltaUs = Math.max(maxSampleDeltaUs, next - at);
    }
    at = next;
  }
  const adjacent = io.intervals.filter(row => row.phase === 'load' && row.start <= task.end + 150 &&
    (row.end ?? task.end) >= task.start && ['cache.get', 'cache.put', 'Cache.put', 'Cache.match', 'compilePresentation'].includes(row.label));
  return {...base, task, selectedBy: preceding ? 'before-first-cache-false' : 'longest-complete-profiled-task',
    sampledWallMs: Math.round(coveredMs), samples, maxSampleDeltaUs,
    leaves: [...leaves.values()].sort((a, b) => b.sampledWallMs - a.sampledWallMs).slice(0, 15)
      .map(item => ({...item, sampledWallMs: Math.round(item.sampledWallMs * 10) / 10})),
    stacks: [...stacks.values()].sort((a, b) => b.sampledWallMs - a.sampledWallMs)
      .slice(0, 15).map(item => ({...item, sampledWallMs: Math.round(item.sampledWallMs)})),
    adjacent: adjacent.map(({label, start, end, result}) => ({label, start, end, result}))};
}
