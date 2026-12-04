import fs from 'node:fs/promises';

const quantiles = values => {
 const sorted = values.slice().sort((a,b)=>a-b);
 if (!sorted.length) return undefined;
 const q = p => +sorted[Math.ceil(p*sorted.length)-1].toFixed(2);
 return {n:sorted.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
};
for(const file of process.argv.slice(2)){
 const {summaries,edition}=JSON.parse(await fs.readFile(file,'utf8'));
 const probe = summaries.find(row=>row.rows);
 if (!probe) {
  const cases = summaries.filter(row=>row.times).map(({times,...row})=>({...row,gpu:quantiles(times)}));
  if (!cases.length) throw Error('No GPU timing rows in '+file);
  console.log(JSON.stringify({edition,cases}));
  continue;
 }
 const frame = summaries.find(row=>row.capture);
 const groups = {}, calls = {}, triangles = {};
 for(const row of probe.rows){
  const found = new Map();
  for(const {label,ms} of row.gpu)found.set(label,(found.get(label)??0)+ms);
  for(const [label,ms] of found)(groups[label]??=[]).push(ms);
  if(!Object.keys(row.calls).length)continue;
  for(const [key,n] of Object.entries(row.calls))(calls[key]??=[]).push(n);
  for(const [key,n] of Object.entries(row.triangles))(triangles[key]??=[]).push(n);
 }
 const bins = input => Object.fromEntries(Object.entries(input).map(([key,values])=>[key,quantiles(values)]));
 const attributed = probe.rows.map((row,i)=>{
  // The bootstrap rAF calls the game before the observer with the same rAF
  // timestamp. Its own CPU cost can delay the following rAF, not the preceding gap.
  const next = probe.rows[i+1], nextInterval = row.nextInterval ??
   (next && Math.abs(next.start-row.start-row.interval)<.01 ? next.interval : undefined);
  const other = Object.values(row.frameParts??{}).reduce((sum,ms)=>sum+ms,0);
  return {...row, nextInterval, preSubmit:Math.max(0,row.view-row.submit),
   outside:nextInterval===undefined?undefined:Math.max(0,nextInterval-row.view-row.fixed-other)};
 });
 const slow = attributed.filter(row=>row.nextInterval!==undefined).sort((a,b)=>b.nextInterval-a.nextInterval).slice(0,8);
 const firstActive = attributed.filter(row=>row.tick>0).slice(0,5);
 console.log(JSON.stringify({edition,mode:probe.label,rows:probe.rows.length,disjoint:probe.disjoint,discardedQueries:probe.discardedQueries,
  first:frame.capture, window:frame.equal28??{p95:frame.p95,p99:frame.p99,slowest:frame.slowest,debtMax:frame.debtMax},
  gpu:bins(groups),calls:bins(calls),triangles:bins(triangles),firstActive,slow}));
}
