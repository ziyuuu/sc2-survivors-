type Timing = { label: string; ms: number };
type Frame = {
 fixed: number; view: number; submit: number; gpu: Timing[];
 calls: Record<string, number>; triangles: Record<string, number>;
 commands: Record<string, { count: number; ms: number }>; bytes: number;
 fixedParts?: Record<string, {count:number;ms:number}>;
 frameParts?: Record<string, number>;
 transitionParts?: Record<string, number>;
 firstProgramCalls?: {pass:string; material:string; method:string; ms:number}[];
 resources?: {url:string;end:number;ms:number;bytes:number}[];
 start: number; interval?: number; rafAt?: number; nextInterval?: number;
 debt?: number; tick?: number; pending?: number; shots?: number;
};

export function installGpuPassProbe(stage: number, entrance: boolean, first = false) {
 const g = window as any, view = g.qaView, world = g.qaWorld, renderer = view.renderer;
 const gl = renderer.getContext() as WebGL2RenderingContext;
 const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const restores: (() => void)[] = [], rows: Frame[] = [];
 const firstUntil = world.tick+10;
 const queries: { query: WebGLQuery; frame: Frame; label: string }[] = [];
 const loads: {key:string; tick:number; from:number; to?:number; ok?:boolean}[] = [];
 const empty = (start: number): Frame => ({fixed: 0, view: 0, submit: 0, gpu: [], calls: {}, triangles: {}, commands: {}, bytes: 0, start});
 let row = empty(0), active = true, sequence = 0, disjoint = 0, discardedQueries = 0;
 let pass = '', materialName = '', sample = '', category = '', query: WebGLQuery | null = null, label = '';
 const playing = () => world.phase === 'battle' && world.stage === stage && !world.paused && !g.qaReady.state.kind;
 const schedule = view.sceneShadows.enabled
  ? ['shadow','colour','ground','unit','props','effects','contact','bloom','refraction','whole']
  : ['colour','ground','unit','props','effects','whole'];
 const readyToQuery = Boolean(ext) && !view.dynamicResolution;
 function collect() {
  if (!ext || !queries.length) return;
  if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
   disjoint++;
   for (const q of queries.splice(0)) gl.deleteQuery(q.query);
   return;
  }
  while (queries.length && gl.getQueryParameter(queries[0].query, gl.QUERY_RESULT_AVAILABLE)) {
   const q = queries.shift()!;
   q.frame.gpu.push({label:q.label, ms:gl.getQueryParameter(q.query, gl.QUERY_RESULT) / 1e6});
   gl.deleteQuery(q.query);
  }
 }
 function begin(name: string) {
  if (!ext || query || queries.length >= 96) return;
  query = gl.createQuery();
  if (query) { label = name; gl.beginQuery(ext.TIME_ELAPSED_EXT, query); }
 }
 function end(name: string) {
  if (!ext || !query || name !== label) return;
  gl.endQuery(ext.TIME_ELAPSED_EXT);
  queries.push({query, frame:row, label});
  query = null;
 }
 function wrap(owner: any, key: string, call: (invoke: () => any, args: any[]) => any) {
  const original = owner[key];
  if (typeof original !== 'function') throw Error('Missing probe method '+key);
  owner[key] = function (...args: any[]) {
   if (!playing() && !(entrance && g.qaReady.state.kind)) return original.apply(this,args);
   return call(() => original.apply(this,args),args);
  };
  restores.push(() => { owner[key] = original; });
 }
 function timed(invoke: () => any, key: 'fixed'|'view'|'submit') {
  const from = performance.now();
  try { return invoke(); } finally { row[key] += performance.now() - from; }
 }
 let stepping = false;
 wrap(world,'step',invoke => {
  stepping = true;
  try { return timed(invoke,'fixed'); }
  finally { stepping = false; }
 });
 if (first) {
  const framePart = (owner:any,name:string)=>wrap(owner,name,invoke=>{
   const from = performance.now();
   try { return invoke(); }
   finally {
    const parts = row.frameParts ??= {};
    parts[name] = (parts[name] ?? 0)+performance.now()-from;
   }
  });
  framePart(view,'prepareRosterAssets');
  framePart(g.qaReady,'sampleMemory');
  const part = (owner:any,name:string,label=name)=>wrap(owner,name,invoke=>{
   if (!stepping && name!=='prepareStage' && name!=='nextStage' || world.tick > firstUntil) return invoke();
   const from = performance.now();
   try { return invoke(); }
   finally {
    const ms = performance.now()-from;
    if (stepping){
     const parts = row.fixedParts ??= {};
     const t = parts[label] ??= {count:0,ms:0};
     t.count++;
     t.ms += ms;
    }else{
     const parts = row.transitionParts ??= {};
     parts[label] = (parts[label] ?? 0) + ms;
    }
   }
  });
  for (const name of ['prepareStage','updateCommand','updateUnit','rebuildCombatIndex','updateAuras','updateTalentSupport','spawnWave'])
   part(world,name);
  if (entrance) part(world,'nextStage');
  part(world.contacts,'resolve','contacts.resolve');
  if (world.terrain) for (const name of ['routeGoal','graph','path','valid']) part(world.terrain,name,'terrain.'+name);
  if(entrance) wrap(view,'ensureUnitVariant',(invoke,[key])=>{
   const pending = view.assetsPending, from = performance.now();
   const result = invoke();
   if (view.assetsPending > pending) {
    const job = {key, tick:world.tick, from} as (typeof loads)[number];
    loads.push(job);
    void result.then((ok:boolean)=>{job.ok=ok;job.to=performance.now();});
   }
   return result;
  });
 }
 wrap(view,'render',invoke => timed(invoke,'view'));
 wrap(view,'renderScene',invoke => {
  if (sample === 'whole') begin('whole');
  try { return timed(invoke,'submit'); } finally { end('whole'); }
 });
 const passes = view.heroComposer.passes;
 function withPass(name: string, invoke: () => any) {
  const prior = pass;
  pass = name;
  if (sample === name) begin(name);
  try { return invoke(); }
  finally { end(name); pass = prior; }
 }
 wrap(view.contact,'render',invoke => withPass('contact',invoke));
 wrap(passes[2],'render',invoke => withPass('bloom',invoke));
 wrap(view.refraction,'render',invoke => withPass('refraction',invoke));
 wrap(passes[0],'render',invoke => {
  pass = 'beauty';
  try { return invoke(); }
  finally {
   end('colour');
   if (category) end(category);
   category = '';
   pass = '';
  }
 });
 wrap(renderer.shadowMap,'render',invoke => {
  const prior = pass;
  pass = prior === 'beauty' ? 'shadow' : prior + '-shadow';
  if (sample === 'shadow' && prior === 'beauty') begin('shadow');
  try { return invoke(); }
  finally {
   end('shadow');
   pass = prior;
   if (sample === 'colour' && prior === 'beauty') begin('colour');
  }
 });
 wrap(renderer,'renderBufferDirect',(invoke,args) => {
  if (!sample && !entrance) return invoke();
  const [, , geometry, material, object, group] = args;
  if (object.isInstancedMesh && object.count === 0) return invoke();
  const name = object.name || material.name;
  const kind = geometry.hasAttribute('unitPose') ? 'unit'
   : material.name.startsWith('original-ground:') || name === 'campaign-traversable-ground' || name.includes('terrain-surface') ? 'ground'
   : object.userData.visualRole === 'effect' || material.transparent ? 'effects' : 'props';
  const key = pass + '/' + kind;
  row.calls[key] = (row.calls[key] ?? 0) + 1;
  if (object.isMesh) {
   const first = Math.max(group?.start ?? 0, geometry.drawRange.start);
   const last = Math.min((group?.start ?? 0) + (group?.count ?? Infinity), geometry.drawRange.start + geometry.drawRange.count,
    geometry.index?.count ?? geometry.attributes.position.count);
   row.triangles[key] = (row.triangles[key] ?? 0) + Math.max(0,last-first) * (object.isInstancedMesh ? object.count : 1) / 3;
  }
  if (pass === 'beauty') {
   if (category && category !== kind) { end(category); category = ''; }
   if (sample === kind && !category) { begin(kind); if (query) category = kind; }
  }
  if (!first || !entrance) return invoke();
  const prior = materialName;
  materialName = name || kind;
  try { return invoke(); }
  finally { materialName = prior; }
 });
 if (entrance) {
  for (const name of ['linkProgram','getProgramInfoLog','texImage2D','texSubImage2D','compressedTexImage2D','compressedTexSubImage2D','bufferData','bufferSubData']) {
   wrap(gl,name,(invoke,args) => {
    const start = performance.now();
    try { return invoke(); }
    finally {
     const entry = row.commands[name] ??= {count:0,ms:0};
     const ms = performance.now()-start;
     entry.count++;
     entry.ms += ms;
     if (first && (name === 'linkProgram' || name === 'getProgramInfoLog' && ms>=1))
      (row.firstProgramCalls ??= []).push({pass,material:materialName,method:name,ms});
     if (name.includes('Image') || name.includes('buffer')) {
      for (const arg of args) if (ArrayBuffer.isView(arg)) row.bytes += arg.byteLength;
     }
    }
   });
  }
 }
 const resourceStart = performance.now();
 const resources = first ? new PerformanceObserver(list=>{
  for (const raw of list.getEntries()){
   const entry = raw as PerformanceResourceTiming;
   if (entry.responseEnd >= resourceStart) (row.resources ??= []).push({
    url:new URL(entry.name).pathname,end:entry.responseEnd,ms:entry.duration,bytes:entry.transferSize});
  }
 }) : undefined;
 resources?.observe({type:'resource'});
 function frame(at: number) {
  if (!active) return;
  const previous = rows.at(-1);
  if (previous?.rafAt === row.start) previous.nextInterval = at-row.start;
  if (row.start && (playing() || row.fixed || row.submit || row.transitionParts || Object.keys(row.commands).length)) {
   row.interval = at-row.start;
   row.rafAt = at;
   row.tick = world.tick;
   row.debt = g.qaDriver.accumulator*1000;
   row.pending = view.assetsPending;
   row.shots = world.stats.shots;
   rows.push(row);
  }
  row = empty(at);
  sample = '';
  if (readyToQuery && (playing() || entrance && g.qaReady.state.kind)) {
   sequence++;
   if (entrance || first && world.tick < firstUntil || sequence%3 === 0) {
    collect();
    sample = first && playing() && world.tick < firstUntil ? 'whole' : schedule[(entrance ? sequence-1 : sequence/3-1) % schedule.length];
   }
  }
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
 g.qaFinishGpuPassProbe = () => {
  active = false;
  resources?.disconnect();
  restores.reverse().forEach(undo=>undo());
  collect();
  discardedQueries += queries.length;
  for (const q of queries.splice(0)) gl.deleteQuery(q.query);
  return {rows,loads,disjoint,discardedQueries,timer:readyToQuery};
 };
}
