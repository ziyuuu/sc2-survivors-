import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const [filename]=process.argv.slice(2);
assert.ok(filename,'Pass render-work.json');
const input=JSON.parse(await fs.readFile(filename,'utf8'));
function summary(values){
 const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
 const at=f=>sorted[Math.ceil(sorted.length*f)-1]??null;
 return {n:sorted.length,p50:at(.5),p95:at(.95),p99:at(.99),max:sorted.at(-1)??null};
}
const add=(table,key,values,...columns)=>{
 const target=table[key]??={};
 for(const col of columns)target[col]=(target[col]??0)+(values[col]??0);
};
function normal(rows){
 const intervals=rows.map(row=>row.ms), total=intervals.reduce((a,b)=>a+b,0);
 return {first:rows[0]?.tick,last:rows.at(-1)?.tick,frame:summary(intervals),playableMs:total,
  over50:intervals.filter(x=>x>50).length,over52:intervals.filter(x=>x>52).length,over100:intervals.filter(x=>x>100).length,
  fixed:summary(rows.map(row=>row.fixedSteps)),debt:summary(rows.map(row=>row.debt)),draws:summary(rows.map(row=>row.draws)),triangles:summary(rows.map(row=>row.triangles))};
}
const selected=input.rows.filter(row=>row.submitMs>0), census=selected.filter(row=>row.plan.mode==='draw'), cpu=selected.filter(row=>row.plan.mode==='cpu');
const split=selected.filter(row=>row.plan.mode==='split'&&!row.invalidGpu&&!row.pending);
const whole=selected.filter(row=>row.plan.mode==='whole'&&!row.invalidGpu&&!row.pending);
const linked=input.rows.filter(row=>row.plan.mode==='continuity');
const continuity=linked.map(row=>{
 const roles={};
 for(const [pass,items] of Object.entries(row.draw))for(const [key,value] of Object.entries(items)){
  const role=key.split('/')[0];
  if(pass==='colour')add(roles,role+'.colour',value,'draws','instances','triangles');
  add(roles,role,value,'draws','instances','triangles');
 }
 return {tick:row.tick,second:row.second,display:row.continuity.frameOrdinal,render:row.continuity.renderOrdinal,expected:row.three,native:row.native,
  preparedSlots:row.preparedSlots,...row.continuity,submitted:roles};
});
const continuous=continuity.length>0&&continuity.every((row,index)=>index===0||
 row.display===continuity[index-1].display+1&&row.render===continuity[index-1].render+1);
const unmatched=Object.fromEntries(['unit','death','effect'].map(role=>[role,{
  anyPreparedButNoCorrespondingDraw:continuity.filter(row=>((row.preparedSlots[role]??0)+(role==='effect'?row.effectPreparedObjects:0))>0&&!(row.submitted[role]?.instances>0)).length,
  preparedSlotsAbsentFromAllPasses:continuity.reduce((n,row)=>n+((row.preparedSlots[role]??0)-(row.drawnPreparedSlots[role]??0)),0),
}]));
const work=census.map(row=>{
 const byRole={}, byPass={}, byLayer={};
 for(const [pass,types] of Object.entries(row.draw))for(const [type,value] of Object.entries(types)){
  const [role,layer]=type.split('/');
  add(byPass,pass,value,'draws','instances','triangles');add(byRole,role,value,'draws','instances','triangles');add(byLayer,layer,value,'draws','instances','triangles');
 }
 return {tick:row.tick,second:row.second,fixedSteps:row.fixedSteps,expected:row.three,actual:row.native,byRole,byPass,byLayer,preparedSlots:row.preparedSlots};
});
function workloads(key){
 const names=new Set(work.flatMap(row=>Object.keys(row[key])));
 return Object.fromEntries([...names].map(name=>[name,Object.fromEntries(['draws','instances','triangles'].map(column=>
  [column,summary(work.map(row=>row[key][name]?.[column]??0))]))]));
}
const prepNames=new Set(cpu.flatMap(row=>Object.keys(row.cpu).filter(name=>!name.startsWith('pass.'))));
const prep=Object.fromEntries([...prepNames].map(name=>[name,{
 wall:summary(cpu.map(row=>row.cpu[name]?.ms??0)),calls:summary(cpu.map(row=>row.cpu[name]?.calls??0))}]));
const prepRoles=Object.fromEntries(['unit','death','effect','shared'].map(role=>[role,summary(cpu.map(row=>
 Object.entries(row.cpu).filter(([key])=>key.startsWith(role+'.')).reduce((sum,[,x])=>sum+x.ms,0)))]));
const splitNames=new Set(split.flatMap(row=>Object.keys(row.gpu)));
const gpu=Object.fromEntries([...splitNames].map(pass=>[pass,summary(split.filter(row=>pass!=='refraction-field'||row.counts.refractionSurfaces>0).map(row=>row.gpu[pass]?.ms))]));
gpu.whole=summary(whole.map(row=>row.gpu.whole?.ms));
const cross=Object.fromEntries([...new Set(census.flatMap(row=>Object.keys(row.draw)))].map(pass=>{
 const keys=[...new Set(census.flatMap(row=>Object.keys(row.draw[pass]??{})))];
 return [pass,Object.fromEntries(keys.map(key=>[key,Object.fromEntries(['draws','instances','triangles'].map(column=>
  [column,summary(census.map(row=>row.draw[pass]?.[key]?.[column]??0))]))]))];
}));
console.log(JSON.stringify({stage:input.stage,observedUntil:input.observedUntil,settings:selected[0]?.counts,diagnostic:{selected:selected.length,
 census:census.length,cpu:cpu.length,split:split.length,whole:whole.length,sampleTicks:work.map(row=>row.tick),
 countDifferences:work.map(row=>({tick:row.tick,draw:row.actual.draws-row.expected.calls,tri:row.actual.triangles-row.expected.triangles,empty:row.actual.empty})),
 missing:input.missing,timer:input.timer,disjoint:input.disjoint,discarded:input.discarded,busy:input.busy,outstanding:input.outstanding},
 normalAll:normal(input.normal),normal25to40:input.stage===17?normal(input.normal.filter(row=>row.second<40)):undefined,
 continuity:linked.length?{frames:continuity.length,continuous,unmatched,
  observedEffectObjectsAbsent:continuity.reduce((n,row)=>n+row.effectPreparedObjects-row.effectPreparedSubmittedObjects,0),rows:continuity}:undefined,
 draw:{roles:workloads('byRole'),passes:workloads('byPass'),layers:workloads('byLayer'),cross},
 cpu:{preparedSlots:Object.fromEntries(['unit','death','effect'].map(role=>[role,summary(cpu.map(row=>row.preparedSlots[role]??0))])),
  view:summary(cpu.map(row=>row.viewMs)),submit:summary(cpu.map(row=>row.submitMs)),exclusivePrep:prepRoles,prep,
  prepOutsideHooks:summary(cpu.map(row=>row.viewMs-row.submitMs-Object.entries(row.cpu).filter(([key])=>!key.startsWith('pass.')).reduce((a,[,x])=>a+x.ms,0)))},gpu},null,2));
