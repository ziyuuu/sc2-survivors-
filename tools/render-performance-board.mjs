import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {trackedPaths, writeProjectFileIndex} from './project-document-index.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=path.join(root,'docs/project');
const data=JSON.parse(await fs.readFile(path.join(dir,'performance-board.json'),'utf8'));
const tracked=trackedPaths(root);
const missingHistory=new Set();
for(const ref of new Set(data.updates.flatMap(update=>update.evidence))){
 if(/^https?:/.test(ref))continue;
 const target=path.resolve(dir,ref.split('#')[0]);
 const relative=path.relative(root,target).split(path.sep).join('/');
 if(tracked&&!tracked.has(relative)){missingHistory.add(ref);continue;}
 try{await fs.access(target);}
 catch(error){if(error.code!=='ENOENT'&&error.code!=='ENOTDIR')throw error;missingHistory.add(ref);}
}
const tasksById=new Map(data.tasks.map(task=>[task.id,task]));
if(new Set(data.versions.map(row=>row.version)).size!==data.versions.length)throw Error('Duplicate version');
for(const row of [...data.versions,...data.followUp]){
 if(!tasksById.has(row.task)||!row.scope)throw Error('Invalid project overview row: '+row.task);
}
const ids=new Set(data.tasks.map(t=>t.id)), scenes=new Set(data.scenes.map(s=>s.id));
if(ids.size!==data.tasks.length||scenes.size!==data.scenes.length)throw Error('Duplicate task or scene ID');
for(const t of data.tasks){
 if(!data.statusOrder.includes(t.status)||!data.phases.some(p=>p.id===t.phase))throw Error('Invalid state: '+t.id);
 if(!t.title||!t.problem||!t.steps.length||!t.acceptance.length||!t.result)throw Error('Incomplete task: '+t.id);
 for(const id of t.depends)if(!ids.has(id))throw Error('Unknown dependency: '+id);
 for(const id of t.scenes)if(!scenes.has(id))throw Error('Unknown scene: '+id);
 if(t.status==='已完成'&&!t.evidence.length)throw Error('Completed task needs evidence: '+t.id);
}
const visited=new Set(),visiting=new Set();
function visit(id){if(visiting.has(id))throw Error('Dependency cycle: '+id);if(visited.has(id))return;visiting.add(id);for(const dep of data.tasks.find(t=>t.id===id).depends)visit(dep);visiting.delete(id);visited.add(id);}
for(const id of ids)visit(id);
for(const s of data.scenes)for(const id of s.tasks)if(!ids.has(id))throw Error('Unknown scene task: '+id);
for(const row of data.auditRows)for(const id of row.tasks)if(!ids.has(id))throw Error('Unknown audit task: '+id);
if(!ids.has(data.next))throw Error('Missing next task');
if(new Set(data.auditRows.map(r=>r.id)).size!==data.auditRows.length)throw Error('Duplicate audit ID');
for(const t of data.tasks)for(const ref of t.evidence){if(/^https?:/.test(ref))continue;await fs.access(path.resolve(dir,ref.split('#')[0]));}
const counts=Object.fromEntries(data.statusOrder.map(s=>[s,data.tasks.filter(t=>t.status===s).length]));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const md=s=>String(s??'').replaceAll('|','／').replaceAll('\n',' ');
const link=t=>`[${t.id} ${t.title}](#${t.id.toLowerCase()})`;
const versionLines=['<a id="versions"></a>','','## 版本总览','',
 '| 版本 | 方向 | 状态 | 范围与验收边界 |','| --- | --- | --- | --- |'];
for(const row of data.versions){
 const task=tasksById.get(row.task);
 versionLines.push(`| ${md(row.version)} | [${md(row.title)}](#${task.id.toLowerCase()}) | ${task.status} | ${md(row.scope)} |`);
}
versionLines.push('','## 专项验收与延期事项','','| 事项 | 状态 | 待确认的内容 |','| --- | --- | --- |');
for(const row of data.followUp){
 const task=tasksById.get(row.task);
 versionLines.push(`| ${link(task)} | ${task.status} | ${md(row.scope)} |`);
}
function overviewRows(rows) {
 return rows.map(row=>{
  const task=tasksById.get(row.task);
  const version=row.version===undefined?'':`<th scope="row">${esc(row.version)}</th>`;
  return `<tr>${version}<td><button class="task-link" data-task="${esc(task.id)}">${esc(row.title??task.title)}</button></td><td class="nowrap">${esc(task.status)}</td><td>${esc(row.scope)}</td></tr>`;
 }).join('');
}
const lines=[`# ${data.title}`,'',`更新于 ${data.updated} · 修订 ${data.revision}`,'',data.scope,'',`[项目目录](README.md) · [交互看板](PERFORMANCE_BOARD.html) · [完整路线图](V1X_ROADMAP_20261104.md) · [任务数据](performance-board.json)`,'',`**下一开发项**　${link(tasksById.get(data.next))}`,'',...versionLines,'',`负责人：${data.owner}`,'','## 状态总览','',`| ${data.statusOrder.join(' | ')} |`,`| ${data.statusOrder.map(()=>'---').join(' | ')} |`,`| ${data.statusOrder.map(s=>counts[s]).join(' | ')} |`,'',`共 ${data.tasks.length} 项，其中 ${data.tasks.filter(t=>t.historical).length} 项为既有主线基础。任务数量不代表等权完成百分比。`,'','## 看板',''];
for(const s of data.statusOrder){lines.push(`### ${s}`,'');const tasks=data.tasks.filter(t=>t.status===s);if(!tasks.length)lines.push('当前无任务。','');else for(const t of tasks)lines.push(`- [${t.status==='已完成'?'x':' '}] ${link(t)} · ${t.priority} · ${t.phase}${t.historical?' · 既有':''}`);lines.push('');}
lines.push('## 完整执行计划','','| 任务 | 当前状态 | 顺序 | 前置任务 | 对应场景 |','| --- | --- | --- | --- | --- |');
for(const p of data.phases)for(const t of data.tasks.filter(t=>t.phase===p.id))lines.push(`| ${link(t)} | ${t.status}${t.historical?'（既有）':''} | ${t.phase}／${t.priority} | ${t.depends.join('、')||'无'} | ${t.scenes.join('、')||'跨场景或文档'} |`);
lines.push('','## 各阶段出口','');for(const p of data.phases)lines.push(`- **${p.title}**：${p.exit}`);
lines.push('','## 测试场景','','| 编号与场景 | 当前状态 | 构造与边界 | 重点指标 |','| --- | --- | --- | --- |');for(const s of data.scenes)lines.push(`| ${s.id} ${s.name} | ${s.status} | ${md(s.setup)} | ${md(s.metrics)} |`);
lines.push('','## 测量与验收方法','',...data.measurement.map(x=>'- '+x),'','## 原性能批次的对照规则','',...data.constraints.map(x=>'- '+x),'','## 每次更新规则','',...data.rules.map(x=>'- '+x),'','维护方式：修改 `performance-board.json`，执行 `node tools/render-performance-board.mjs`，检查 `PERFORMANCE_BOARD.html` 与本计划表。生成页不能直接当作状态源修改。','', '## 任务明细','');
for(const t of data.tasks){lines.push(`<a id="${t.id.toLowerCase()}"></a>`,`### ${t.id} ${t.title}`,'',`状态：${t.status}${t.historical?'（既有主线）':''}；优先级：${t.priority}；阶段：${t.phase}；更新：${t.updated}。`,`负责人：${t.owner}。前置：${t.depends.join('、')||'无'}。场景：${t.scenes.join('、')||'跨场景或文档'}。`,'',t.problem,'','工作步骤：','',...t.steps.map(x=>'- '+x),'','完成标准：','',...t.acceptance.map(x=>'- '+x),'',`当前结果：${t.result}`,'');if(t.evidence.length)lines.push('证据与代码入口：','',...t.evidence.map(x=>`- [${x.split('/').at(-1)}](${x})`),'');if(t.auditIds.length)lines.push('旧审计关联：'+t.auditIds.join('、')+'。','');}
lines.push('## 历史性能基线','',`基线 ${data.baseline.branch} ${data.baseline.commit}`,'',data.baseline.originalScope,'',data.baseline.measurements,'');
lines.push('## 旧审计完整索引','',data.auditNote,'','| 原编号 | 原条目 | 关联任务 | 当前复核 |','| --- | --- | --- | --- |');for(const r of data.auditRows)lines.push(`| ${r.id} | ${md(r.title)} | ${r.tasks.map(id=>`[${id}](#${id.toLowerCase()})`).join('、')} | ${md(r.currentReview)} |`);
lines.push('','## 更新记录','');
for(const u of [...data.updates].reverse()){
 lines.push(`- **${u.date} · ${u.tasks.join('、')}**：${u.change}`,
  ...u.evidence.map(ref=>missingHistory.has(ref)?`  - \`${ref}\`（本版未收录的历史路径）`:`  - [${ref.split('/').at(-1)}](${ref})`));
}
const json=JSON.stringify(data).replaceAll('<','\\u003c');
const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(data.title)}</title>
<style>
:root{color-scheme:light;--paper:#edf2f7;--ink:#1b304b;--muted:#52667e;--accent:#37689b;--line:#c6d2df;--panel:#fff;--green:#286949;--amber:#8c5a13}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.6 "Microsoft YaHei UI","Microsoft YaHei",sans-serif}button,input,select{font:inherit}button,a,input,select{touch-action:manipulation}button{cursor:pointer}a{color:var(--accent);text-underline-offset:3px}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #558ebf;outline-offset:3px}header{background:var(--ink);color:white;padding:24px 28px 20px}header h1{font-size:26px;font-weight:650;margin:0 0 8px;letter-spacing:.02em}header p{margin:0;color:#cfdae6;max-width:85ch}.meta{margin-top:12px;display:flex;gap:18px;flex-wrap:wrap;font-size:13px}.meta a{color:#d7eaff}.topline{display:flex;justify-content:space-between;align-items:center;gap:24px}.stamp{white-space:nowrap;border:1px solid #5c7290;padding:5px 10px;font-size:13px;border-radius:4px}main{padding:22px 28px 44px;max-width:1900px;margin:auto}.next{border-left:4px solid var(--accent);padding:10px 16px;background:#e0eaf5;margin-bottom:20px}.next button{border:0;padding:0;background:none;color:var(--ink);font-weight:650;text-align:left}.note{color:var(--muted);font-size:13px;margin:7px 0}.tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin-bottom:18px}.tabs button{border:0;border-bottom:3px solid transparent;padding:10px 16px;background:transparent;color:var(--muted)}.tabs button[aria-selected=true]{border-color:var(--accent);color:var(--ink);font-weight:650}.filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:18px}.filters input,.filters select{background:var(--panel);border:1px solid #a5b8cc;border-radius:4px;padding:8px 10px;color:var(--ink);min-height:40px}.filters input{width:min(330px,100%)}.filters label{font-size:13px;color:var(--muted);display:flex;align-items:center;gap:6px}.filters label input{width:auto;min-height:auto}.summary{font-size:13px;color:var(--muted);margin-left:auto}.board-wrap{overflow-x:auto;padding-bottom:14px}.board{display:grid;grid-template-columns:repeat(3,minmax(230px,1fr));gap:14px;align-items:start}@media(min-width:1650px){.board{grid-template-columns:repeat(6,minmax(230px,1fr))}}.lane{background:#e3eaf2;border-radius:6px;padding:10px;min-height:170px;max-height:560px;overflow-y:auto;scrollbar-width:thin}.lane h2{position:sticky;top:-10px;z-index:1;background:#e3eaf2;font-size:15px;margin:0 0 12px;padding:3px 3px 10px;border-bottom:2px solid var(--line);display:flex;justify-content:space-between;align-items:center}.lane[data-status="进行中"] h2{border-color:var(--accent)}.lane[data-status="已完成"] h2{border-color:var(--green)}.lane[data-status="待讨论"] h2{border-color:var(--amber)}.lane h2 span{font-size:12px;font-weight:400;background:#fff9;border-radius:12px;padding:1px 8px}.task{display:block;width:100%;text-align:left;border:1px solid #d4dfe9;border-radius:4px;padding:12px;background:var(--panel);color:var(--ink);margin-bottom:9px;box-shadow:0 1px 0 #c9d3df}.task:hover{border-color:#7298bc;background:#f8fbff}.task h3{font-size:14px;line-height:1.65;margin:7px 0;font-weight:600;overflow-wrap:anywhere}.task small{color:var(--muted)}.task .tags{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--muted)}.task .ready{color:var(--accent)}.task .done{color:var(--green)}.empty{font-size:13px;color:var(--muted);padding:12px 4px}.pane[hidden]{display:none}.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;background:var(--panel);font-size:14px}th,td{text-align:left;vertical-align:top;padding:12px 14px;border-bottom:1px solid #dce4ed}th{background:#dfe8f1;font-weight:600;white-space:nowrap}td .task-link{border:0;background:none;padding:0;color:var(--accent);text-align:left;font-weight:600;line-height:1.6}.nowrap{white-space:nowrap}.table-wrap tr:hover td{background:#f5f8fc}.phases{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:20px 0}.phase{padding:16px;background:var(--panel);border-top:3px solid #a1b6ce}.phase h3{margin:0 0 7px;font-size:15px}.phase p{margin:0;color:var(--muted);font-size:14px}.prose{max-width:1000px}.prose h2{font-size:20px;margin:24px 0 10px}.prose li{margin:9px 0}.scene-table td:nth-child(3){min-width:320px}.scene-table td:nth-child(4){min-width:220px}details{margin:20px 0}summary{cursor:pointer;font-weight:600;padding:10px 0}dialog{border:0;border-radius:8px;padding:0;width:min(760px,calc(100% - 28px));max-height:88vh;color:var(--ink);box-shadow:0 18px 80px #1c304b55}dialog::backdrop{background:#1b304b88}.dialog-head{position:sticky;top:0;background:#e6eef7;padding:18px 24px;display:flex;align-items:start;gap:16px;justify-content:space-between;border-bottom:1px solid var(--line);z-index:1}.dialog-head h2{font-size:20px;line-height:1.5;margin:0}.close{border:1px solid #a2b6ca;border-radius:4px;background:white;padding:4px 12px;color:var(--ink);flex-shrink:0}.dialog-body{padding:18px 24px}.dialog-body h3{font-size:16px;margin:20px 0 8px}.dialog-body p{margin:0 0 12px}.dialog-body ul,.dialog-body ol{padding-left:22px}.dialog-body li{margin:6px 0}.result{padding:14px;background:#edf3f9;border-left:3px solid var(--accent)}.history{list-style:none;padding:0}.history li{background:var(--panel);border-left:3px solid var(--line);padding:18px 20px;margin:14px 0}.history time{color:var(--muted);font-size:13px}.history p{margin:7px 0}footer{font-size:12px;color:var(--muted);margin-top:24px}.count-strip{font-size:13px;margin:8px 0;color:var(--muted)}@media(max-width:720px){header{padding:20px 16px}.topline{align-items:start}.stamp{font-size:11px}header h1{font-size:21px}main{padding:16px}.meta{gap:8px 16px}.tabs button{padding:9px 10px}.board{grid-template-columns:1fr}.board-wrap{overflow:visible}.summary{margin-left:0;width:100%}.filters input{width:100%}.filters{gap:8px}.dialog-head,.dialog-body{padding:16px}.scene-table td:nth-child(3){min-width:260px}}@media print{header{background:white;color:black}.filters,.tabs,.next,.board-wrap,dialog{display:none}.pane{display:block!important}.table-wrap{overflow:visible}.meta a{color:black}}
[hidden]{display:none!important}.overview th[scope="row"]{font-weight:600;text-align:left;white-space:nowrap}.overview td{vertical-align:top}.overview .task-link{text-align:left}.overview table{width:100%}.overview+h2{font-size:18px;margin:24px 0 8px}
@media(max-width:680px){.overview{overflow:visible}.overview table,.overview tbody{display:block;min-width:0}.overview thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}.overview tr{display:grid;grid-template-columns:auto 1fr auto;align-items:baseline;gap:2px 9px;padding:9px 0;border-bottom:1px solid var(--line)}.overview th[scope="row"],.overview td{padding:2px 5px;border:0;white-space:normal}.overview td:last-child{grid-column:1/-1}.overview td.nowrap{justify-self:end}.overview table[aria-label="专项验收与延期事项"] tr{grid-template-columns:1fr auto}}
</style></head><body>
<header><div class="topline"><h1>${esc(data.title)}</h1></div><p>${esc(data.scope)}</p><div class="meta"><span>更新 ${esc(data.updated)} · 修订 ${data.revision}</span><a href="README.md">项目目录</a><a href="PROJECT_FILE_INDEX.md">文件目录</a><a href="PERFORMANCE_TODO.md">完整任务表</a><a href="V1X_ROADMAP_20261104.md">版本路线图</a></div></header>
<main><div class="next"><button id="next-task"></button></div>
<nav class="tabs" aria-label="计划视图" role="tablist"><button role="tab" aria-controls="versions-pane" aria-selected="true" id="tab-versions" data-tab="versions">版本总览</button><button role="tab" aria-controls="board-pane" aria-selected="false" id="tab-board" data-tab="board">任务看板</button><button role="tab" aria-controls="plan-pane" aria-selected="false" id="tab-plan" data-tab="plan">完整计划表</button><button role="tab" aria-controls="scenes-pane" aria-selected="false" id="tab-scenes" data-tab="scenes">场景与验收</button><button role="tab" aria-controls="history-pane" aria-selected="false" id="tab-history" data-tab="history">更新记录</button></nav>
<div class="filters" id="filters" hidden><input id="search" type="search" aria-label="搜索任务" placeholder="搜索任务、代码问题或审计编号"><select id="phase" aria-label="筛选阶段"><option value="">所有阶段</option></select><select id="status" aria-label="筛选状态"><option value="">所有状态</option></select><label><input id="hide-history" type="checkbox">隐藏既有主线任务</label><span class="summary" id="summary" aria-live="polite"></span></div>
<section id="versions-pane" class="pane" role="tabpanel" aria-labelledby="tab-versions">
<div class="table-wrap overview"><table aria-label="版本总览"><thead><tr><th>版本</th><th>方向</th><th>状态</th><th>范围与验收边界</th></tr></thead><tbody>${overviewRows(data.versions)}</tbody></table></div>
<h2>专项验收与延期事项</h2><div class="table-wrap overview"><table aria-label="专项验收与延期事项"><thead><tr><th>事项</th><th>状态</th><th>待确认的内容</th></tr></thead><tbody>${overviewRows(data.followUp)}</tbody></table></div></section>
<section id="board-pane" class="pane" role="tabpanel" aria-labelledby="tab-board" hidden><p class="note">点击任务查看步骤、前置条件、完成标准和证据。状态随每次实际工作更新。</p><div class="board-wrap"><div id="board" class="board"></div></div></section>
<section id="plan-pane" class="pane" role="tabpanel" aria-labelledby="tab-plan" hidden><div class="table-wrap"><table><thead><tr><th>任务</th><th>状态</th><th>阶段与优先级</th><th>前置</th><th>场景</th></tr></thead><tbody id="plan"></tbody></table></div><div class="phases" id="phases"></div><details><summary>旧审计完整关联索引（${data.auditRows.length} 条）</summary><p class="note">${esc(data.auditNote)}</p><div class="table-wrap"><table><thead><tr><th>编号</th><th>原条目</th><th>关联任务</th><th>当前复核</th></tr></thead><tbody id="audit"></tbody></table></div></details></section>
<section id="scenes-pane" class="pane" role="tabpanel" aria-labelledby="tab-scenes" hidden><p class="note">当前共 ${data.scenes.length} 组场景；清单已定义，录制与测量状态逐项更新。</p><div class="table-wrap"><table class="scene-table"><thead><tr><th>场景</th><th>状态</th><th>构造与边界</th><th>重点指标</th></tr></thead><tbody id="scenes"></tbody></table></div><div id="method" class="prose"></div></section>
<section id="history-pane" class="pane prose" role="tabpanel" aria-labelledby="tab-history" hidden><details><summary>原性能批次的范围与基线</summary><p>${esc(data.baseline.branch)} ${esc(data.baseline.commit)}</p><p>${esc(data.baseline.originalScope)}</p><p>${esc(data.baseline.measurements)}</p></details><ul id="history" class="history"></ul><h2>每次更新规则</h2><ul id="rules"></ul><p>${esc(data.owner)}</p></section>
<footer>任务数量不代表等权工时或性能完成百分比。已完成的历史基础不计入新一轮收益。范围随最新用户决定维护。</footer></main>
<dialog id="detail"><div class="dialog-head"><h2 id="detail-title"></h2><button class="close" id="close-detail" aria-label="关闭任务详情">关闭</button></div><div id="detail-body" class="dialog-body"></div></dialog>
<script id="board-data" type="application/json">${json}</script>
<script id="missing-history" type="application/json">${JSON.stringify([...missingHistory]).replaceAll('<','\\u003c')}</script>
<script>
const D=JSON.parse(document.getElementById('board-data').textContent),byId=new Map(D.tasks.map(t=>[t.id,t]));
const $=id=>document.getElementById(id),e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const missingHistory=new Set(JSON.parse($('missing-history').textContent));
const historyRef=ref=>missingHistory.has(ref)?'<li><code>'+e(ref)+'</code>（本版未收录的历史路径）</li>':'<li><a href="'+e(ref)+'">'+e(ref.split('/').pop())+'</a></li>';
const list=rows=>'<ul>'+rows.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>';
const button=(id,label)=>'<button class="task-link" data-task="'+e(id)+'">'+e(label??id)+'</button>';
let tab='versions';
for(const p of D.phases)$('phase').insertAdjacentHTML('beforeend','<option value="'+e(p.id)+'">'+e(p.title)+'</option>');
for(const s of D.statusOrder)$('status').insertAdjacentHTML('beforeend','<option>'+e(s)+'</option>');
function selected(){const q=$('search').value.trim().toLowerCase();return D.tasks.filter(t=>(!$('phase').value||t.phase===$('phase').value)&&(!$('status').value||t.status===$('status').value)&&(!$('hide-history').checked||!t.historical)&&(!q||[t.id,t.title,t.problem,t.auditIds.join(' '),t.steps.join(' ')].join(' ').toLowerCase().includes(q)));}
function render(){const tasks=selected();$('summary').textContent='显示 '+tasks.length+' / '+D.tasks.length+' 项 · 既有主线 '+D.tasks.filter(t=>t.historical).length+' 项';
 $('board').innerHTML=D.statusOrder.map(s=>{const rows=tasks.filter(t=>t.status===s);return '<section class="lane" data-status="'+e(s)+'"><h2>'+e(s)+'<span>'+rows.length+'</span></h2>'+ (rows.length?rows.map(t=>'<button class="task" data-task="'+e(t.id)+'"><span class="tags"><span>'+e(t.id)+' · '+e(t.phase)+'</span><span>'+e(t.priority)+'</span></span><h3><span class="'+(s==='已完成'?'done':'')+'">'+(s==='已完成'?'☑':'☐')+'</span> '+e(t.title)+'</h3><small>'+ (t.historical?'既有主线':t.status==='暂缓'?'按既定阶段再启动':t.depends.length?'前置：'+e(t.depends.join('、')):'可独立推进')+'</small></button>').join(''):'<p class="empty">当前筛选下无任务</p>')+'</section>';}).join('');
 $('plan').innerHTML=tasks.map(t=>'<tr><td>'+button(t.id,t.id+' '+t.title)+'</td><td class="nowrap">'+e(t.status)+(t.historical?' · 既有':'')+'</td><td>'+e(t.phase)+' / '+e(t.priority)+'</td><td>'+t.depends.map(x=>button(x)).join('、')+'</td><td>'+e(t.scenes.join('、')||'跨场景')+'</td></tr>').join('')||'<tr><td colspan="5">没有匹配任务</td></tr>';
}
function show(id){const t=byId.get(id);if(!t)return;$('detail-title').textContent=t.id+' '+t.title;$('detail-body').innerHTML='<p class="note">'+e(t.status)+' · '+e(t.priority)+' · '+e(t.phase)+' · 更新 '+e(t.updated)+'</p><p>'+e(t.problem)+'</p><p>负责人：'+e(t.owner)+'</p><h3>前置任务</h3><p>'+ (t.depends.length?t.depends.map(x=>button(x,x+' '+byId.get(x).title+'（'+byId.get(x).status+'）')).join('<br>'):'无')+'</p><h3>工作步骤</h3>'+list(t.steps)+'<h3>完成标准</h3>'+list(t.acceptance)+'<h3>当前结果</h3><p class="result">'+e(t.result)+'</p><h3>验证场景</h3>'+list(t.scenes.map(id=>id+' '+D.scenes.find(s=>s.id===id).name))+(t.evidence.length?'<h3>证据与代码入口</h3><ul>'+t.evidence.map(ref=>'<li><a href="'+e(ref)+'" target="_blank" rel="noopener">'+e(ref.split('/').pop())+'</a></li>').join('')+'</ul>':'')+(t.auditIds.length?'<p class="note">旧审计关联：'+e(t.auditIds.join('、'))+'</p>':'');if(!$('detail').open)$('detail').showModal();$('detail').scrollTop=0;}
document.addEventListener('click',event=>{const target=event.target.closest('[data-task]');if(target)show(target.dataset.task);});
$('next-task').textContent='下一开发项　'+byId.get(D.next).title;$('next-task').onclick=()=>show(D.next);
$('close-detail').onclick=()=>$('detail').close();$('detail').addEventListener('click',event=>{if(event.target===$('detail')){const r=$('detail').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('detail').close();}});
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{tab=b.dataset.tab;for(const peer of document.querySelectorAll('[data-tab]'))peer.setAttribute('aria-selected',String(peer===b));for(const pane of document.querySelectorAll('.pane'))pane.hidden=pane.id!==tab+'-pane';$('filters').hidden=!['board','plan'].includes(tab);$('filters').style.display=$('filters').hidden?'none':'';});
for(const id of ['search','phase','status','hide-history'])$(id).addEventListener('input',render);
$('phases').innerHTML=D.phases.map(p=>'<article class="phase"><h3>'+e(p.title)+'</h3><p>'+e(p.exit)+'</p></article>').join('');
$('audit').innerHTML=D.auditRows.map(r=>'<tr><td>'+e(r.id)+'</td><td>'+e(r.title)+'</td><td>'+r.tasks.map(id=>button(id)).join('、')+'</td><td>'+e(r.currentReview)+'</td></tr>').join('');
$('scenes').innerHTML=D.scenes.map(s=>'<tr><td><strong>'+e(s.id)+'</strong><br>'+e(s.name)+'</td><td class="nowrap">'+e(s.status)+'</td><td>'+e(s.setup)+'</td><td>'+e(s.metrics)+'</td></tr>').join('');
$('method').innerHTML='<h2>测量与验收方法</h2>'+list(D.measurement)+'<h2>原性能批次的对照规则</h2>'+list(D.constraints);
$('rules').innerHTML=D.rules.map(x=>'<li>'+e(x)+'</li>').join('');
$('history').innerHTML=[...D.updates].reverse().map(u=>'<li><time>'+e(u.date)+' · '+e(u.tasks.join('、'))+'</time><p>'+e(u.change)+'</p>'+ (u.evidence.length?'<ul>'+u.evidence.map(historyRef).join('')+'</ul>':'')+'</li>').join('');
render();
</script></body></html>`;
await fs.writeFile(path.join(dir,'PERFORMANCE_TODO.md'),lines.join('\n')+'\n');
await fs.writeFile(path.join(dir,'PERFORMANCE_BOARD.html'),html);
const indexedFiles=await writeProjectFileIndex(root,tracked);
console.log(JSON.stringify({indexedFiles,versions:data.versions.length,tasks:data.tasks.length,scenes:data.scenes.length,auditRows:data.auditRows.length,status:counts,htmlBytes:Buffer.byteLength(html),outputs:['docs/project/PERFORMANCE_TODO.md','docs/project/PERFORMANCE_BOARD.html','docs/project/PROJECT_FILE_INDEX.md']}));
