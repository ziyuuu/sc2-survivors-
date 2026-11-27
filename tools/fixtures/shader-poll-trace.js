// Optional browser instrumentation for qa-protoss-campaign. Observe the driver's existing queries.
(() => {
 const glApi = WebGL2RenderingContext.prototype;
 const programs = new Map();
 const turn = new Set();
 let clearQueued = false, renderer = '', linked = 0, flushes = 0, lastFlush = 0, maxGap = 0, lastTick = performance.now();
 let heldProgram, verifiedPending = 0, longestVerification = 0;
 let submission;
 const gaps = [];
 setInterval(() => {
  const now = performance.now(), gap = Math.round(now - lastTick);
  if (gap > 1000) { gaps.push([Math.round(now), gap]); if (gaps.length > 8) gaps.shift(); }
  maxGap = Math.max(maxGap, gap); lastTick = now;
 }, 250);
 const originalLink = glApi.linkProgram, originalQuery = glApi.getProgramParameter;
 const originalFlush = glApi.flush;
 glApi.flush = function () {
  flushes++; lastFlush = performance.now();
  submission = {start:Math.round(lastFlush), verified:0, lastVerification:0};
  return originalFlush.call(this);
 };
 glApi.linkProgram = function (program) {
  if (!renderer) {
   const info = this.getExtension('WEBGL_debug_renderer_info');
   renderer = this.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : this.RENDERER);
  }
  programs.set(program, {gl:this, id: ++linked, since: performance.now(), polls: 0, first: 0, last: 0, ready: false, maxQuery: 0});
  return originalLink.call(this, program);
 };
 glApi.getProgramParameter = function (program, key) {
  const row = programs.get(program);
  if (!row || (key !== 0x91b1 && key !== this.LINK_STATUS)) return originalQuery.call(this, program, key);
  const before = performance.now(), native = originalQuery.call(this, program, key), after = performance.now();
  if (key === this.LINK_STATUS) {
   if (native && submission) { submission.verified++; submission.lastVerification = Math.round(after - submission.start); }
   if (native && row.polls && !row.ready && !row.verified) {
    verifiedPending++; longestVerification = Math.max(longestVerification, after - before);
    row.verified = true;
   }
   return native;
  }
  if (window.__SC2_HOLD_SHADER_COMPLETION__ && !heldProgram && new Error().stack?.includes('compilePresentation')) heldProgram = program;
  const ok = program === heldProgram ? false : native;
  row.polls++; row.first ||= before; row.last = after;
  row.ready = Boolean(ok); row.maxQuery = Math.max(row.maxQuery, after - before);
  turn.add(row.id);
  if (!clearQueued) { clearQueued = true; queueMicrotask(() => { turn.clear(); clearQueued = false; }); }
  return ok;
 };
 const describe = (row, now) => ({
  id: row.id, polls: row.polls, ready: row.ready, sinceLink: Math.round(now - row.since),
  lastPollAgo: Math.round(now - row.last), pollSpan: Math.round(row.last - row.first), maxQuery: Math.round(row.maxQuery)
 });
 const summary = () => ({renderer, linked, flushes, lastFlush: Math.round(lastFlush), polled: [...programs.values()].filter(row => row.polls).length,
  pending: [...programs.values()].filter(row => row.polls && !row.ready && !row.verified).length,
  verifiedPending, longestVerification: Math.round(longestVerification), submission, heldVerified: programs.get(heldProgram)?.verified ?? false,
  maxGap, gaps, now: Math.round(performance.now())});
 window.__SC2_SHADER_TRACE__ = summary;
 const timer = window.setTimeout;
 window.setTimeout = function (callback, delay, ...args) {
  if (delay !== 60000 || typeof callback !== 'function') return timer.call(this, callback, delay, ...args);
  const stack = new Error().stack || '';
  if (!stack.includes('compilePresentation')) return timer.call(this, callback, delay, ...args);
  const start = performance.now(), ids = new Set(turn);
  if (window.__SC2_PROBE_SHADER_SUBMIT__ && ids.size >= 16) timer(() => {
   const cohort = [...programs.values()].filter(row => ids.has(row.id));
   const pending = cohort.filter(row => !row.ready && performance.now() - row.last < 500);
   if (!pending.length) return;
   const before=pending.length, began=performance.now();
   pending[0].gl.flush();
   for (const ms of [100, 1000, 5000]) timer(() => {
    console.log('SC2_SHADER_SUBMIT',JSON.stringify({age:Math.round(began-start),until:Math.round(performance.now()-began),before,remaining:pending.filter(row=>!row.ready).length}));
   },ms);
  }, 12000);
  return timer.call(this, function (...values) {
   const now = performance.now(), all = [...programs.values()];
   console.log('SC2_SHADER_DEADLINE', JSON.stringify({...summary(), delay: Math.round(now - start), cohort:ids.size,
    participants: all.filter(row => ids.has(row.id)).map(row => describe(row, now)).slice(-16),
    oldestPending: all.filter(row => row.polls && !row.ready).sort((a,b) => a.first - b.first).slice(0,6).map(row => describe(row, now)),
    stack: stack.split('\n').slice(2,8).map(line => line.trim().replace(/http:[^)]*\/assets\//g,'…/'))}));
   const result = callback.apply(this, values);
   // Only after the production deadline has fired. Separate real link failure
   // or an expensive compilation from a driver that keeps returning "pending".
   if (window.__SC2_PROBE_LINK_STATUS__) {
    const sample = [...programs].find(([program, row]) => ids.has(row.id) && !row.ready && row.gl.isProgram(program));
    if (sample) {
     const [program, row] = sample, gl = row.gl, before = performance.now();
     const completion = originalQuery.call(gl, program, 0x91b1);
     const linked = originalQuery.call(gl, program, gl.LINK_STATUS);
     const after = originalQuery.call(gl, program, 0x91b1), ms = Math.round(performance.now()-before);
     const names = (gl.getAttachedShaders(program)||[]).map(shader => {
      const source = gl.getShaderSource(shader)||'';
      return source.match(/^#define SHADER_NAME\s+(\S+)/m)?.[1]||'';
     });
     console.log('SC2_SHADER_LINK',JSON.stringify({id:row.id,completion,linked,after,ms,lost:gl.isContextLost(),names}));
    }
   }
   return result;
  }, delay, ...args);
 };
})();
