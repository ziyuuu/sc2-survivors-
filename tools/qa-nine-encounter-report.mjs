/** Reduce the serial experiment journals to one short, reproducible Chinese report. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dir=process.env.SC2_ENCOUNTER_OUTPUT??'reports/local/nine-encounter';
const destination=process.argv[2]??'reports/qa/nine-encounter-20261201.md';
const meta={
 armed:['武装支援','绝境反攻','轨道远征军','行星要塞空投'],
 doomsday:['末日兵器','英雄装甲','高达','绝望堡垒'],
 bio:['生化协同','异虫之王','异虫女王','丛林法则'],
 'zerg-swarm':['虫群增殖','英雄分裂','基因突破','无尽虫巢'],
 'zerg-evolution':['基因进化','女王部队','王虫首领','异形'],
 'zerg-plague':['瘟疫侵蚀','毒虫之王','基因转移','灾害幼体'],
 'protoss-psionic':['灵能掌控','量子幽灵','天照之火','晋升之族'],
 'protoss-unity':['意念合一','英魂意识','灵魂乐章','灵体巨像'],
 'protoss-archaeology':['辉煌神灵','旧日堡垒','英灵之声','奇点科技'],
};
const branches=Object.keys(meta),train=[17,113,509,1601],hold=[43,227,907,2401],grades=['easy','normal','hard','hell'];
const journals=fs.readdirSync(dir).filter(f=>/^[0-9a-f]{12}\.jsonl$/.test(f)).map(f=>({file:f,rows:lines(f)}));
function lines(f){return fs.readFileSync(path.join(dir,f),'utf8').trim().split(/\r?\n/).filter(Boolean).map(l=>JSON.parse(l.replace(/^\uFEFF/,'')));}
const baseGroup=journals.find(j=>j.rows.filter(r=>r.field==='mixed'&&r.seconds===300&&train.includes(r.c.seed)).length===864);
const holdGroup=journals.find(j=>j.rows.filter(r=>r.field==='mixed'&&hold.includes(r.c.seed)).length===36);
const diagGroup=journals.find(j=>j.rows.filter(r=>['single','air','ground','pressure','endurance'].includes(r.field)).length===324);
assert(baseGroup&&holdGroup&&diagGroup,'Incomplete baseline, holdout or diagnostic matrix');
let baseline=baseGroup.rows.filter(r=>r.field==='mixed'&&r.seconds===300&&train.includes(r.c.seed));
const holdout=holdGroup.rows.filter(r=>r.field==='mixed'&&hold.includes(r.c.seed));
let diag=diagGroup.rows.filter(r=>['single','air','ground','pressure','endurance'].includes(r.field));
assert(diag.filter(r=>['single','air','ground'].includes(r.field)).every(r=>r.stride===1),'Target DPS requires 60 Hz decisions');
const precision=baseGroup.rows.filter(r=>r.seconds===45);
assert.equal(precision.length,27);assert.equal(new Set(baseline.map(r=>r.key)).size,864);
const variantRun=fs.readdirSync(dir).filter(f=>/^variants-.*\.jsonl$/.test(f)).map(lines).find(rows=>rows.length===577);
assert(variantRun,'An entire variant series must use one rule set');
const variants=variantRun;
assert.equal(new Set(variants.map(r=>r.key)).size,577);
const economy=lines('cost.jsonl');assert.equal(economy.length,72);
const ancients=lines('ancients.jsonl');assert.equal(new Set(ancients.map(r=>r.card)).size,7);
const frameRows=lines('native.jsonl').map(r=>({...r,c:{branch:r.branch,seed:r.seed}}));
assert.equal(new Set(frameRows.map(r=>[r.branch,r.seed,r.field].join('/'))).size,108);
const nativeField=(b,f)=>frameRows.filter(r=>r.branch===b&&r.field===f);
const fullFrames=lines('native-mixed.jsonl');
assert.equal(new Set(fullFrames.map(r=>[r.branch,r.seed,r.difficulty].join('/'))).size,36);
const chained=lines('native-chain.jsonl');
assert.equal(new Set(chained.map(r=>[r.branch,r.seed].join('/'))).size,36);
for(const r of chained)assert.deepEqual(r.nodes,nativeField(r.branch,'single').find(q=>q.seed===r.seed).nodes);
const rowsOnly=r=>Object.fromEntries(Object.entries(r).filter(([k])=>!['key','ms','rssMiB'].includes(k)));
const compactDir=process.env.SC2_ENCOUNTER_COMPACT_OUTPUT;
let compactCount=0,nativeCount=0;
if(compactDir){
 const file=fs.existsSync(path.join(compactDir,holdGroup.file))?holdGroup.file:fs.readdirSync(compactDir).find(f=>/^[a-f0-9]{12}\.jsonl$/.test(f));
 assert(file,'Missing compact quality control');
 const records=fs.readFileSync(path.join(compactDir,file),'utf8').trim().split(/\r?\n/).map(l=>JSON.parse(l));
 for(const b of branches){
  const a=records.find(r=>r.c.branch===b&&primaryCell(r)&&r.c.seed===17&&r.seconds===300);
  const other=baseline.find(r=>r.key===a?.key);assert(a&&other);assert.deepEqual(rowsOnly(a),rowsOnly(other));
  compactCount++;
 }
 for(const d of [dir,compactDir]){
  const log=fs.readFileSync(path.join(d,'native-tests.tap'),'utf8');
  const passed=Number(log.match(/^# pass (\d+)/m)?.[1]);
  assert(passed>0&&/^# fail 0\s*$/m.test(log));
  nativeCount ||= passed;assert.equal(nativeCount,passed);
 }
}
for(const b of branches){
 const primary=baseline.find(r=>r.c.branch===b&&primaryCell(r)&&r.c.seed===17);
 const anchor=holdGroup.rows.find(r=>r.key===primary.key);assert(anchor,'Missing anchor '+b);
 assert.deepEqual(rowsOnly(primary),rowsOnly(anchor),'Reproduction drift '+b);
 assert.equal(baseline.filter(r=>r.c.branch===b).length,96);
 assert.equal(holdout.filter(r=>r.c.branch===b).length,4);
}
function primaryCell(r){const c=r.c;return c.points===12&&c.difficulty==='normal'&&!c.alt&&c.kit&&c.orange===undefined;}
// Anchor reproducibility above uses the untouched natural draws. Below, all 12-point pairs share the three actual claims.
const originals=new Map(baseline.map(r=>[r.key,r]));
const pairNodes=new Map(baseline.filter(primaryCell).map(r=>[r.c.branch+'/'+r.c.seed,r.nodes.slice(0,3)]));
const mismatch=r=>r.c.points===12&&String(r.nodes.slice(0,3))!==String(pairNodes.get(r.c.branch+'/'+r.c.seed));
const required=baseline.filter(mismatch);
const matched=fs.readdirSync(dir).filter(f=>/^matched-.*\.jsonl$/.test(f)).map(lines).find(a=>{
 const keys=new Set(a.map(r=>r.key));
 return a.length===required.length&&required.every(r=>keys.has(r.key));
});
assert(matched,'Incomplete controlled node replays, expected '+required.length);
for(const m of matched){
 assert.deepEqual(m.originalNodes,originals.get(m.key).nodes.slice(0,3));
 assert.deepEqual(m.c,originals.get(m.key).c);
 assert(!mismatch(m)&&m.orange===originals.get(m.key).orange);
 originals.set(m.key,m);
}
baseline=[...originals.values()];
assert(baseline.every(r=>!mismatch(r)));
const lifeBranches=['zerg-swarm','zerg-evolution'];
const correctedLife=new Map(journals.flatMap(j=>j.rows.filter(r=>r.field==='endurance'&&r.vitalsByIdentity&&lifeBranches.includes(r.c.branch))).map(r=>[r.key,r]));
assert.equal(correctedLife.size,8,'Missing identity-based recovery/fusion checks');
const combatOnly=r=>Object.fromEntries(Object.entries(rowsOnly(r)).filter(([k])=>!['hpTime','hpMin','enduranceWindows','vitalsByIdentity'].includes(k)));
diag=diag.map(r=>{
 const check=correctedLife.get(r.key);
 if(check){assert.deepEqual(combatOnly(check),combatOnly(r),'Combat changed during vitality check '+r.key);return check;}
 if(r.field==='endurance'&&!r.vitalsByIdentity){assert.equal(r.firstLoss,null);assert.equal(r.formalStart,r.originalSurvivors);}
 return r;
});
const middle=values=>{const a=values.filter(Number.isFinite).sort((x,y)=>x-y),k=a.length>>1;return a.length?a.length%2?a[k]:(a[k-1]+a[k])/2:null;};
const median=(rows,f)=>middle(rows.map(typeof f==='string'?r=>r[f]:f));
const format=(x,n=0)=>Number.isFinite(x)?x.toFixed(n):'—';
const med=(r,f,n=0)=>format(median(r,f),n);
const objective=r=>r.end===r.seconds&&r.alive>0&&r.bossKilled!==null&&r.clear.length>0&&r.clear.every(x=>x!==null);
const ratio=(rows,fn)=>rows.filter(fn).length+'/'+rows.length;
const survive=r=>100*r.originalSurvivors/r.formalStart;
const clear=r=>middle(r.clear);
const branchRows=(rows,b)=>rows.filter(r=>r.c.branch===b);
const normal=b=>branchRows(baseline,b).filter(primaryCell);
const field=(b,f)=>branchRows(diag,b).filter(r=>r.field===f&&r.c.points===12);
const byVariant=(b,n)=>branchRows(variants,b).filter(r=>r.name===n);
const paired=(before,after,metric)=>after.flatMap(r=>{
 const control=before.find(q=>q.c.seed===r.c.seed);
 if(!control)return [];
 const x=metric(control),y=metric(r);
 return Number.isFinite(x)&&Number.isFinite(y)?[y-x]:[];
});
const line=[];const write=(...s)=>line.push(...s);
const head=(s)=>write('',s,'');
const table=(heads)=>write('| '+heads.join(' | ')+' |','|'+heads.map(()=>'---').join('|')+'|');
const row=(...values)=>write('| '+values.join(' | ')+' |');
const notes={
 armed:'武装支援靠按时落地的援军和火力支援衔接波次。主阵带恶火，备阵用医疗运输机接替，交换前排火力和恢复能力。',
 doomsday:'末日兵器以定点重炮对付厚目标。主阵没有普通雷神，备阵把女妖换成普通雷神，两阵领橙都直接得到一台独立高达。普通雷神与高达分账。首台满编直接加入，阵亡后满 60 秒战斗时间免费返场。新档保存实际到期时间。旧雷神图纸若只剩战损次数、已经无法恢复阵亡时刻，则从读入时的战斗时间起算 60 秒。',
 bio:'生化协同的基础英雄是雷诺。「异虫女王」另外给予 V 级凯瑞甘。队员、猎犬和死神副体在自动战斗中可能争抢近地目标，英雄主动技另有同配置对照。',
 'zerg-swarm':'虫群增殖同时看临时虫出现与实际出手。可播种的物理普攻、被孢子寄生的宿主和死亡时仍可孵化的目标各有条件。孤立首领会减少新宿主的机会。',
 'zerg-evolution':'基因进化把首个家族留到四席，以便真实消耗供体。王虫首领沿已有英雄生效，女王部队和异形开放孵化产线，成长取决于实际交战与脱战窗口。',
 'zerg-plague':'瘟疫侵蚀依赖存活到下一跳的病灶以及附近可用的传播宿主。母虫由橙卡发放。在同一个敌人很快阵亡的场景，按每跳的实际扣血评估兑现程度。',
 'protoss-psionic':'灵能掌控靠持盾、溅射和连锁兑现伤害。水晶以我军中心落地，同期一座，玩家再次操作后仍留在原地，持续 60 秒。驻足与横移使用两条单独的指令轨迹。',
 'protoss-unity':'意念合一同时受正式成员数量、合法射手数和分摊能力影响。永久意识灵体化解分到的一份伤害。普通影子、永久灵体与正式成员分别计数。',
 'protoss-archaeology':'辉煌神灵用整队替换和地面文字阵地作战。持有蓝图后现役整队立即换装，场上缺原家族时由后续入队的成员兑现。首领和换边交战分别考验阵法停留时间与古兵武器。',
 families:{marine:'陆战队员',marauder:'劫掠者',reaper:'死神',ghost:'幽灵',hellion:'恶火',tank:'坦克',viking:'维京',medivac:'医疗运输机',science_vessel:'科学球',banshee:'女妖',thor:'雷神',zergling:'跳虫',hydralisk:'刺蛇',roach:'蟑螂',queen:'虫后',mutalisk:'飞龙',ravager:'破坏者',lurker:'潜伏者',aberration:'畸变体',devourer:'吞噬者',zealot:'狂热者',stalker:'追猎者',sentry:'哨兵',high_templar:'高阶圣堂武士',immortal:'不朽者',colossus:'巨像',phoenix:'凤凰'},
};
write('# 1.4 三族九流派离线遭遇报告','','2026-12-01 起，12-02 复核。');
write('','本轮正式玩法基线为本地 main `4916e246`、体积优化版 `aa9f4ad7`，两个分支的 `src` 源码树同为 `e404a358417829e0de57780adf286421d8226990`。');
const front=(source,metric)=>{
 const ranked=branches.map(b=>[meta[b][0],median(branchRows(source,b),metric)]).filter(([,v])=>Number.isFinite(v)).sort((a,b)=>b[1]-a[1]);
 return ranked.slice(0,2).map(([name,value])=>name+' '+format(value)).join('、');
};
const allPrimary=baseline.filter(primaryCell);
write('','四档难度与分期编队的 300 秒主矩阵达标 '+ratio(baseline,objective)+'。其中普通成型主阵达标 '+ratio(allPrimary,objective)+'，独立留出种子达标 '+ratio(holdout,objective)+'。按矿气与训练工时重配后，普通 3、6、9、12 点各档依次达标 '+[3,6,9,12].map(p=>ratio(variants.filter(r=>r.name==='wallet-'+p),objective)).join('、')+'。');
write('','购牌核对改正了两处。原先「高达」被做成普通雷神改装，如今成交即直接获得一台独立单位，战损满 60 秒实战时间免费补回。旧测试控制器也会取消满编直增援的换队选择，现在按目标编队走正式确认、扣款和到场。凯瑞甘、母虫、量子隐刀、独立支援舰、七个整队换装分别按本身的领牌或触发入口核算。进化女王和异形按现版开放免费孵化，首赠试算见下文。[九支购牌规则与入口](../../docs/project/NINE_BRANCH_ENCOUNTER_PLAN_20261201.md)');
write('','按游戏正式战斗帧逐帧复核，普通成型的单体有效 DPS 较高的两支为 '+front(frameRows.filter(r=>r.field==='single'),'dps')+'。纯地群为 '+front(frameRows.filter(r=>r.field==='ground'),'dps')+'，纯空群为 '+front(frameRows.filter(r=>r.field==='air'),'dps')+'。三项分别使用相同对手和同档位装备，部队造价见下表。');
write('','按各阶段的预设兵种、装备和对手对比，3／6／9／12 点的单体领先组合依次为 '+[3,6,9,12].map(p=>p+' 点（'+front(diag.filter(r=>r.field==='single'&&r.c.points===p),'bossDps')+'）').join('、')+'。');
head('## 交战结果');
write('每支用同一张 300 秒「前哨阵地」。普通成型队的正面、侧翼、空地混群和尾波合计 997 点小兵威胁，165 秒出现雷兽首领。表中取四个评估种子的中位数。纯单体 DPS 取独立首领实际损失的血盾除以击破用时。纯地和纯空两栏取场上存在相应活敌期间的有效 DPS，括号内为每批清空秒数。高压在原有小兵之外每 15 秒交替加精英或首领。原班存活率按开场正式队员和英雄的身份配对。','');
table(['流派','独立首领 DPS／击破秒','地群 DPS（秒）','空群 DPS（秒）','普通限时达标','高压原班存活','600 秒续战存活']);
for(const b of branches){
 const single=nativeField(b,'single'),ground=nativeField(b,'ground'),air=nativeField(b,'air'),press=field(b,'pressure'),end=field(b,'endurance');
 row(meta[b][0],med(single,'dps')+'／'+med(single.filter(r=>r.killed),'seconds',1),med(ground,'dps')+'（'+med(ground,clear,1)+'）',med(air,'dps')+'（'+med(air,clear,1)+'）',ratio(normal(b),objective),med(press,survive)+'%',ratio(end,r=>r.end===600&&r.alive>0));
}
write('','限时达标要求首领已击破、记录的全部小兵批次已清空、仍有可战斗单位。600 秒列只判断队伍是否撑到结束。关进度、实际 18 关通关率和玩家操作水平不在该实验的估计范围内。');
write('','首只雷兽首领有 '+format(nativeField('armed','single')[0].start)+' 点初始血盾，击破它主要考验接敌与第一轮爆发。另做 36 个正式帧对照，每次只留一只同档真实首领，死后下一帧在同一地点补上下一只，沿用全队的生命、能量、冷却和召唤。60 秒连续单体 DPS 取固定时间内对这些首领的实际损血。','');
table(['流派','首只首领 DPS','连续单体 60 秒 DPS','前／后 30 秒 DPS','60 秒实际击破数中位']);
for(const b of branches){
 const a=chained.filter(r=>r.branch===b);assert.equal(a.length,4);
 row(meta[b][0],med(nativeField(b,'single'),'dps'),med(a,'dps'),med(a,'first')+'／'+med(a,'tail'),med(a,'cleared',1));
}
write('','另从正式帧的原始击破与清波时刻读取更紧的目标。以下条件只用于描述反应余量，不改变敌人或战斗行为。首领从入场起计时，地面／空中要求三批都在各自出生后五秒内清空。每项分母均为四个种子。','');
table(['流派','2 秒截杀','3 秒截杀','4 秒截杀','三批地群各 ≤5 秒','三批空军各 ≤5 秒']);
for(const b of branches){
 const one=nativeField(b,'single'),fast=r=>r.clear.length===3&&r.clear.every(t=>t!==null&&t<=5);
 row(meta[b][0],...[2,3,4].map(t=>ratio(one,r=>r.killed&&r.seconds<=t)),ratio(nativeField(b,'ground'),fast),ratio(nativeField(b,'air'),fast));
}
write('','纯单体、纯地群、纯空群以及固定兵装的五档卡组均逐帧以 60 Hz 运行移动、出手和命中。首领击破秒数取成功样本，超时保留截止余血。默认只用自动战斗和统一的移动输入。对照组另行在每秒检查到英雄主动技可用时施放，检验英雄操作会怎样影响同一配方。');
head('## 成长期与四档环境');
write('3、6、9、12 点分别对应第 3、6、9、15 关的敌方成长、当期兵种、军衔和装备。两列之间同时变化了对手和投入。每格为当期 300 秒首领击破秒数中位数和限时达标场数。四难度列各含两种兵型、两套同档装备、四个种子，共 16 场。','');
table(['流派','普通 3 点','普通 6 点','普通 9 点','普通 12 点','简单','普通','困难','地狱']);
for(const b of branches){
 const set=branchRows(baseline,b);const phases=[3,6,9,12].map(p=>{
  const r=set.filter(x=>x.c.points===p&&x.c.difficulty==='normal'&&!x.c.alt&&x.c.kit&&x.c.orange===undefined);
  return med(r,'bossKilled',1)+' 秒 · '+ratio(r,objective);
 });
 row(meta[b][0],...phases,...grades.map(d=>ratio(set.filter(r=>r.c.difficulty===d&&r.c.points===12&&r.c.orange===undefined),objective)));
}
write('','每个流派合并所测 96 个配置和种子后，区分完成目标、失去可战单位、撑到限时仍有目标存活。各类配置按实验配额计数。首领出场前团灭的样本只计团灭。','');
table(['流派','完成目标','团灭','限时未清','未击破首领的期末血盾中位']);
for(const b of branches){
 const a=branchRows(baseline,b),wins=a.filter(objective),wipes=a.filter(r=>r.alive===0||r.end<r.seconds),timeouts=a.filter(r=>r.end===r.seconds&&r.alive>0&&!objective(r));
 assert.equal(wins.length+wipes.length+timeouts.length,96);
 row(meta[b][0],wins.length,wipes.length,timeouts.length,med(a.filter(r=>r.bossKilled===null),'bossRemaining'));
}
write('','下表让每支带固定的 15 关阵容、军衔、英雄和八件蓝装打同一只首领，仅改变已取得的卡。表内为有效单体 DPS，两次配对取中位数。这样可以分辨当期关卡本身变难和卡组自身成长。','');
table(['流派','零卡','3 点','6 点','9 点','12 点','60 秒击破／5 档共 10 场']);
for(const b of branches){
 const tracks=[0,3,6,9].map(p=>byVariant(b,'fixed-'+p));
 tracks.push(field(b,'single').filter(r=>train.slice(0,2).includes(r.c.seed)));
 assert(tracks.every(a=>a.length===2));
 row(meta[b][0],...tracks.map(a=>med(a,'bossDps')),ratio(tracks.flat(),r=>r.bossKilled!==null));
}
head('## 编队、资金与橙卡选择');
write('每个种子的三个紫节点先由主阵按可选项和优先级正常领取。共 '+required.length+' 个成型配置在更换兵种、配装或橙牌时会自然领到不同紫牌。表中使用这些配置的配对重测，重测只调整抽取合法三选一菜单时的随机数，购牌条件和实际成交照常结算。不同种子保留自然差异。','');
table(['流派','种子 17 的三个紫节点','113','509','1601','重新配对场数']);
for(const b of branches)row(meta[b][0],...train.map(s=>pairNodes.get(b+'/'+s).map(id=>id.split('-').at(-1)).join('／')),required.filter(r=>r.c.branch===b).length);
write('');
write('每支 12 点的普通卡原价均为 1,235 矿、320 气，三个紫节点和橙节点均经原生菜单领取。12 点快照从首次领橙起算，持续战斗中的成长按实际交战时间累积。主阵和换一类兵的备阵都用 12 个预置正式席，另计天生双体、英雄和卡牌增援。普通装用八件本族蓝装。通用散件与特色套件沿各自合法词条数，词条均为 150 分。','');
write('低预算对照另计开局资源、已完成关卡的结算和基础采集，再假设收取普通主波掉落的 75%。工人、任务、精英掉落、随机折扣和奖励均不提前折现。先支付卡和实际建筑科技价，扣除原始赠送的起始兵，再按可用矿气和从解锁时起可用的工位秒数分配人员、军衔。既有装备与基础英雄作为相同的账户条件。这个预算是可复算的场景假设。','');
table(['流派','原价部队＋科技＋牌（矿／气）','正常主阵首领秒','换兵首领秒','散件首领秒','低预算首领秒','三橙依次换装的首领秒']);
for(const b of branches){
 const set=branchRows(baseline,b).filter(r=>r.c.difficulty==='normal'&&r.c.points===12);
 const variant=pred=>med(set.filter(pred),'bossKilled',1);
 const e=economy.find(r=>r.branch===b&&!r.alt&&r.stage===15);
 const cost=k=>e.resources[k]+e.technology.construction[k]+e.card[k];
 const oranges=[1,2,3].map(i=>variant(r=>!r.c.alt&&r.c.kit&&Number(r.orange?.slice(-1))===i));
 row(meta[b][0],cost('minerals')+'／'+cost('gas'),variant(primaryCell),variant(r=>r.c.alt&&r.c.kit&&!r.c.orange),variant(r=>!r.c.alt&&!r.c.kit&&!r.c.orange),med(byVariant(b,'wallet-12'),'bossKilled',1),oranges.join('／'));
}
write('','同档装备与换兵组合另做四格对照。下表均为普通成型、四个相同种子的首领击破秒数中位，这四格的三张紫节点在每个种子内完全相同。','');
table(['流派','主阵特色装','主阵通用散件','备阵特色装','备阵通用散件']);
for(const b of branches){
 const matched=branchRows(baseline,b).filter(r=>r.c.points===12&&r.c.difficulty==='normal'&&!r.c.orange);
 const values=[];
 for(const alt of [false,true])for(const kit of [true,false]){
  const cases=matched.filter(r=>r.c.alt===alt&&r.c.kit===kit);assert.equal(cases.length,4);
  values.push(med(cases,'bossKilled',2));
 }
 row(meta[b][0],...values);
}
write('','按资金和产线工时重配后，各格列开战时正式队员及英雄人数中位、两种种子的限时达标数。成对跳虫实际有两个身体。尚未投入战斗的生产订单不计人数。','');
table(['流派','3 点起步','6 点初成','9 点发展','12 点成型']);
for(const b of branches){
 row(meta[b][0],...[3,6,9,12].map(p=>{
  const a=byVariant(b,'wallet-'+p);assert.equal(a.length,2);
  return med(a,'formalStart',1)+' 人 · '+ratio(a,objective);
 }));
}
const earlyFile='native-early.jsonl';
{
 const early=lines(earlyFile);
 assert.equal(new Set(early.map(r=>[r.branch,r.seed,r.hero].join('/'))).size,12);
 write('','三点低预算暴露出神族开局的对空缺口。种子 17 的可用预算为 334 矿／105 气，前三张牌花 190 矿／20 气。走到追猎者生产科技另需 225 矿／75 气。另开 12 场完整 300 秒正式帧遭遇，沿用合法的两名 I 级狂热者，只更换同账户的 I 级初始英雄。菲尼克斯使用龙骑士普通武器，双方都由自动战斗操作。全程复用相同的已领紫节点、资金、兵装、敌群和后撤指令。','');
 table(['3 点模板','人员支出含卡（矿／气）','阿塔尼斯／菲尼克斯限时达标','阿塔尼斯／菲尼克斯对空实扣','三批空军全部清空']);
 for(const b of branches.filter(b=>b.startsWith('protoss-'))){
  const a=early.filter(r=>r.branch===b&&r.hero==='artanis'),f=early.filter(r=>r.branch===b&&r.hero==='fenix');
  assert.equal(a.length,2);assert.equal(f.length,2);
  for(const r of f){const control=a.find(q=>q.seed===r.seed);assert.deepEqual(r.nodes,control.nodes);assert.deepEqual(r.army,control.army);assert.equal(r.mineralCost,control.mineralCost);assert.equal(r.gasCost,control.gasCost);}
  const airClear=r=>r.clear.slice(6,9).length===3&&r.clear.slice(6,9).every(t=>t!==null);
  const success=r=>r.seconds===300&&r.survived>0&&r.killed&&r.clear.every(t=>t!==null);
  row(meta[b][0],a[0].mineralCost+'／'+a[0].gasCost,ratio(a,success)+'／'+ratio(f,success),med(a,'airDamage')+'／'+med(f,'airDamage'),ratio(a,airClear)+'／'+ratio(f,airClear));
 }
 write('','有菲尼克斯可选的账户，可以把他作为这三个低预算开局的对空备选。考古用阿塔尼斯也守住了种子 17，该局取得 N05 三束轰击，可以伤到阵内空军。种子 43 取得仅拦地面敌人的 N04，三批空军都留在场上。[文字阵的空地判定](../../src/simulation/combat/archaeology-fields.ts)');
}
write('','基因进化的主橙使用五家族。另两橙的常规配方预留一个家族位给孵化产物。下面分别在同一四家族起点复核三橙的实际兑现，并单测“若领取即送首名”的设计假设。','');
table(['基因进化四家族起点','开战已有该兵','首名到场秒','首次实际开火秒','前 150 秒有效 DPS']);
for(const i of [1,2,3]){
 const id=i===1?'evolution_queen':'evolution_xenomorph';
 for(const prefix of i===2?['four-family-']:['four-family-','hypothetical-first-']){
  const a=byVariant('zerg-evolution',prefix+i);assert.equal(a.length,2);
  row(meta['zerg-evolution'][i]+' · '+(prefix==='four-family-'?'现版':'假设首赠'),i===2?'已有英雄':ratio(a,r=>r.trace.initialRoster.includes(id)),
   i===2?'共享英雄血池':med(a,r=>r.trace.firstSeen[id],1),i===2?'—':med(a,r=>r.trace.firstFired[id],1),med(a,'dps',1));
 }
}
const emptySix=byVariant('zerg-swarm','sixth-empty'),fullSix=byVariant('zerg-swarm','sixth-filled');
const trainedQueen=byVariant('zerg-evolution','four-family-1'),grantedQueen=byVariant('zerg-evolution','hypothetical-first-1');
write('','正式孵化的女王是近战对地单位。两个种子均在空军波段到场，150 秒截止时有普攻记录的样本为 '+ratio(trainedQueen,r=>Number.isFinite(r.trace.firstFired.evolution_queen))+'。首赠试算把首击提前到 '+med(grantedQueen,r=>r.trace.firstFired.evolution_queen,1)+' 秒，但同一批有限敌人的整窗实扣几乎相同。卡片是否应首赠可依据实际到场和开火体验单独决定。');
assert.equal(fullSix.length,2);assert.equal(emptySix.length,2);
write('','虫群「基因突破」成交后开放第六家族位。留空时前 60 秒实扣 DPS 为 '+med(emptySix,'dps',1)+'。另行按 '+fullSix[0].supplyPaid.minerals+' 矿、'+fullSix[0].supplyPaid.gas+' 气购买一对直接增援跳虫，占一席，实扣 DPS 为 '+med(fullSix,'dps',1)+'。');
head('## 生存、续战与装备成长');
write('同一世界连续作战 600 秒。下列每格依次为全队实扣 DPS、开场正式人员的剩余血盾占初始血盾比例、窗口结束时的原班存活人数。获得额外上限或护盾后可超过 100%。队伍若提前覆灭，余下秒数均记零。三个窗口用固定的 60 秒分母，各取四种子的中位。','');
write('原班按单位编号和出生时间从场上重新查找。进化融合时扣除已消耗的供体，增殖原席复活时读回在场实体。对这两支另重放八个 600 秒样本核验血盾与人数。','');
table(['流派','0–60 秒','240–300 秒','540–600 秒']);
for(const b of branches){
 const a=field(b,'endurance');assert(a.every(r=>r.enduranceWindows?.length===3));
 row(meta[b][0],...[0,1,2].map(i=>med(a,r=>r.enduranceWindows[i].dps)+'／'+med(a,r=>r.enduranceWindows[i].health)+'%／'+med(a,r=>r.enduranceWindows[i].originalEnd,1)));
}
write('');
write('地狱六橙与八橙使用真实的「士兵」套装，绑定各阵第一家族的生产方向。游戏只提供白至紫的通用属性件。这个比较同时包含换装产生的属性、套装门槛和军衔效果。双方的预置兵员与原始军衔一致。','');
write('地狱夹击取 120 秒。在常规压力场的基础上，每 15 秒从固定四翼各加一名高级敌人。每组为一只最终档雷兽首领和三只精英。表中给出守满时限的场数、原班存活率，以及出现正式战损的场次中，恢复到损失前八成火力的场数。记录不到可比较的损失前火力时计入未测得。困难和地狱的装备对照均用同难度、同主阵和同种子取首领击破秒数。','');
write('开荒、六件进阶、八件毕业三个档位并排使用种子 17。地狱六橙对八橙另有种子 43 作第二组配对，最右列直接比较两组。','');
table(['流派','地狱夹击守满','夹击原班存活','战损后恢复','困难开荒／6紫2蓝／全紫','地狱开荒／6橙2紫／全橙','地狱八橙较六橙更快']);
for(const b of branches){
 const f=byVariant(b,'flanks');assert.equal(f.length,4);assert(f.every(r=>r.flankMissed===0),'Rejected flank spawn '+b);
 const part=f.filter(r=>r.firstLoss!==null);
 const opening=d=>branchRows(baseline,b).filter(r=>r.c.difficulty===d&&r.c.kit&&!r.c.alt&&r.c.points===12&&!r.c.orange&&r.c.seed===17);
 const pathOf=(d,m)=>{
  const base=opening(d),middle=byVariant(b,m).filter(r=>r.c.seed===17),full=byVariant(b,'graduated').filter(r=>r.c.difficulty===d&&r.c.seed===17);
  return [base,middle,full].map(a=>med(a,'bossKilled',1)).join('／');
 };
 const gearDelta=paired(byVariant(b,'six-orange'),byVariant(b,'graduated').filter(r=>r.c.difficulty==='hell'),r=>r.bossKilled);
 row(meta[b][0],ratio(f,r=>r.end===120&&r.alive>0),med(f,survive)+'%',part.length?ratio(part,r=>r.recovered!==null):'无战损',pathOf('hard','six-purple'),pathOf('hell','six-orange'),gearDelta.filter(v=>v<0).length+'/'+gearDelta.length);
}
write('','下表把低一档难度的同一套装备直接带入下一档，兵型、卡牌和种子 17 相同。每格列升难度前后的首领击破秒数。开荒装和高品质装备的结果见上表。','');
table(['流派','全绿 · 简单→普通','全蓝 · 普通→困难','6 蓝 2 绿 · 困难→地狱']);
for(const b of branches){
 row(meta[b][0],...['easy','normal','hard'].map(lower=>{
  const source=branchRows(baseline,b).filter(r=>r.c.difficulty===lower&&r.c.seed===17&&r.c.points===12&&r.c.kit&&!r.c.alt&&!r.c.orange);
  const raised=byVariant(b,'same-gear-'+lower).filter(r=>r.c.seed===17);
  assert.equal(source.length,1);assert.equal(raised.length,1);assert.deepEqual(source[0].gear,raised[0].gear);
  return med(source,'bossKilled',1)+' → '+med(raised,'bossKilled',1);
 }));
}
head('## 九支逐项判读');
for(const b of branches){
 const first=normal(b),recheck=branchRows(holdout,b),long=field(b,'endurance'),guard=byVariant(b,'guard'),pay=byVariant(b,'wallet-12'),move=byVariant(b,'moving'),stay=byVariant(b,'stationary');
 head('### '+meta[b][0]);
 write(notes[b], '');
 write('普通主阵首／末 30 秒实扣 DPS 为 '+med(first,'first')+'／'+med(first,'tail')+'，实际治疗 '+med(first,'heal')+'，回盾 '+med(first,'shield')+'。过杀占有效伤害加过杀的 '+med(first,r=>100*r.overkill/(r.dps*r.seconds+r.overkill),1)+'%。留出种子限时达标 '+ratio(recheck,objective)+'，首领击破中位 '+med(recheck,'bossKilled',1)+' 秒。连续两轮 600 秒后原班存活 '+med(long,survive)+'%，首末 30 秒 DPS 为 '+med(long,'first')+'／'+med(long,'tail')+'。');
 const swap=branchRows(baseline,b).filter(r=>r.c.difficulty==='normal'&&r.c.points===12&&r.c.alt&&r.c.kit&&!r.c.orange);
 const loose=branchRows(baseline,b).filter(r=>r.c.difficulty==='normal'&&r.c.points===12&&!r.c.alt&&!r.c.kit&&!r.c.orange);
 const delta=r=>paired(first,r,x=>x.bossKilled),dSwap=delta(swap),dLoose=delta(loose);
 write('','同种子配对换一类兵，首领用时差中位 '+format(middle(dSwap),2)+' 秒（更快 '+dSwap.filter(v=>v<0).length+'/'+dSwap.length+'）。保留主兵、换为同档散件后，用时差中位 '+format(middle(dLoose),2)+' 秒（更快 '+dLoose.filter(v=>v<0).length+'/'+dLoose.length+'）。');
 const hardest=[...first,...recheck].sort((a,b)=>(b.bossKilled??Infinity)-(a.bossKilled??Infinity)||a.originalSurvivors/a.formalStart-b.originalSurvivors/b.formalStart)[0];
 write('','普通主阵八种子中，首领用时最大的样本为 '+hardest.c.seed+'，'+(hardest.bossKilled===null?'截止余血盾 '+hardest.bossRemaining:format(hardest.bossKilled,2)+' 秒击破')+'，全场最慢一批用 '+format(Math.max(...hardest.clear.filter(Number.isFinite)))+' 秒清空，正式原班存活 '+hardest.originalSurvivors+'／'+hardest.formalStart+'。');
 const hell=branchRows(baseline,b).filter(r=>r.c.difficulty==='hell'&&r.c.points===12&&!r.c.orange),loss=hell.filter(r=>r.firstLoss!==null);
 write('','地狱两兵型、两套开荒装的 '+hell.length+' 场中，'+loss.length+' 场出现正式战损。终局原班存活率中位 '+med(hell,survive)+'%。'+(loss.length?'首损在第 '+Math.min(...loss.map(r=>r.firstLoss))+'–'+Math.max(...loss.map(r=>r.firstLoss))+' 秒。战损后恢复至先前八成火力 '+ratio(loss,r=>r.recovered!==null)+'，已恢复者用时中位 '+med(loss,'recovered',1)+' 秒。恢复口径比较损失前后各 10 秒的实际有效输出。':''));
 const g=guard.length?'守护的补给站剩余 '+med(guard,r=>100*r.guardHp/1500)+'% 耐久，零越线且清完三批 '+ratio(guard,r=>r.leaked===0&&r.clear.every(x=>x!==null))+'。':'';
 const m=move.length?'连续横移／驻足的首领击破中位为 '+med(move,'bossKilled',1)+'／'+med(stay,'bossKilled',1)+' 秒。':'';
 const a=pay[0]?.economy;if(a)write('','资金对照使用 '+a.army.families.map((f,i)=>(notes.families[f]??f)+' '+a.army.seats[i]+' 席×'+a.army.ranks[i]+' 级').join('、')+'。'+g+m);
 const native=byVariant(b,'active-heroes'),trace=byVariant(b,'spread'),one=trace[0]?.trace;
 if(one){
  const named=r=>r.trace,traceMed=f=>med(trace,r=>f(named(r)));
  let receipt='';
  if(b==='armed')receipt='主矩阵中直接署名为武装卡牌的伤害占全队 '+med(first,r=>100*Object.entries(r.sources).reduce((n,[k,v])=>n+(k.startsWith('armed.')?v:0),0)/(r.dps*r.seconds),1)+'%，其余含正式兵和按单位归属的援军火力。';
  if(b==='doomsday')receipt='独立高达在普通主阵造成 '+med(first,'gundam')+' 点实扣，约占全队 '+med(first,r=>100*r.gundam/(r.dps*r.seconds),1)+'%。';
  if(b==='bio')receipt='分散交战中累计观察到猎犬与副体 '+traceMed(t=>t.bioFollowers)+' 个身份。额外英雄领取后已在队，开启合法英雄主动后，凯瑞甘实扣 '+med(native,r=>r.sources.kerrigan??0)+'。';
  if(b==='zerg-swarm')receipt='分散交战中观察到 '+traceMed(t=>t.temporarySeen)+' 个临时虫体，其中 '+traceMed(t=>t.temporaryFired)+' 个至少完成一次武器出手。出生与首次出手的统计分辨率为一秒。';
  if(b==='zerg-evolution')receipt='普通连续遭遇的橙卡有效交战中位 '+med(first,'maturity')+' 秒。600 秒场景累计 '+med(long,'maturity')+' 秒。四个种子开场已有的正式队员与英雄分别为 '+train.map(s=>first.find(r=>r.c.seed===s).formalStart).join('／')+' 人。1601 两次领到 N04，在开战前即消耗供体。战损从各自实际到场的队伍开始计。';
  if(b==='zerg-plague')receipt='分散交战中的病灶跳伤（含传播副本）合计 '+traceMed(t=>t.plagueTickDamage)+' 生命，「传播」成功 '+traceMed(t=>t.spreads)+' 次。';
  if(b==='protoss-psionic')receipt='驻足／横移时水晶在场 '+med(stay,'crystalSeconds')+'／'+med(move,'crystalSeconds')+' 秒。有水晶期间，正式队员留在半径内的队员秒占 '+med(stay,r=>r.trace.crystalAllySeconds?100*r.trace.crystalCovered/r.trace.crystalAllySeconds:null)+'%／'+med(move,r=>r.trace.crystalAllySeconds?100*r.trace.crystalCovered/r.trace.crystalAllySeconds:null)+'%。横移期间全程无水晶的样本以横线表示。';
  if(b==='protoss-unity')receipt='分散交战中「协奏曲」取得 '+traceMed(t=>t.concertoHits)+' 次正伤害回执，合计 '+traceMed(t=>t.concertoDamage)+' 点实际血盾损失。';
  if(b==='protoss-archaeology')receipt='驻足／横移时场上存在文字阵 '+med(stay,'fieldSeconds')+'／'+med(move,'fieldSeconds')+' 秒。该数包括预告期。分散交战中，至少一名敌人位于已生效文字阵内的时间 '+med(trace,r=>r.trace.glyphOccupied)+' 秒，占全部活敌累计在场时间的 '+med(trace,r=>100*r.trace.enemyInGlyph/Math.max(1,r.trace.enemySeconds),1)+'%。';
  write('',receipt+' 启用合法英雄主动的两种种子，首领击破中位 '+med(native,'bossKilled',1)+' 秒。');
 }
 write('','橙卡顺序为'+meta[b].slice(1).join('、')+'。');
}
head('## 考古七兵的独立换装收益');
write('同一 I 级原家族、同一出生位置、同一敌人，分别开关整队换装并逐级复选，使用原生战斗 30 秒。地面单靶与六地靶是 2 甲蟑螂，六空靶是 2 甲腐化者。每格依次给原兵、一级换装和三级换装的全场实扣 DPS。这里刻意只放一名测试成员，整队的压缩、正式席和地阵另由九支遭遇及机制测试覆盖。','');
table(['整队换装','单地','六地','六空','原兵／一级／三级血盾']);
for(const u of ancients){
 const series=(field,axis)=>[0,1,3].map(i=>format(u[field][i][axis],axis==='vitals'?0:1)).join('／');
 row(u.name,series('ground','dps'),series('pack','dps'),series('air','dps'),series('ground','vitals'));
}
const energizer=ancients.find(u=>u.escort),walker=ancients.find(u=>u.light);
assert(energizer&&walker);
write('','同带一名追猎者时，哨兵原身／一级激励者的友军出手数为 '+energizer.escort[0].allyRounds+'／'+energizer.escort[1].allyRounds+'。面对十二只轻甲跳虫，巨像／一级天罚行者的实扣 DPS 为 '+walker.light[0].dps+'／'+walker.light[1].dps+'。石像贴身时会重拳。专项对地眼炮验证交叉扫线，对空验证两眼聚焦只结算一次。[石像独立用例](../../test/protoss-archaeology-seven.test.ts)');
head('## 护卫、夹击与原班损失');
const unguarded=variants.find(r=>r.name==='unguarded-control');
assert(unguarded&&unguarded.leaked>0&&unguarded.guardHp<1500);
write('补给站守点在锚点后四格设防。撤去守军时有 '+unguarded.leaked+' 名敌人越线，站点耐久从 1500 降到 '+format(unguarded.guardHp)+'。下表的对地、对空出手身份来自分散混群的 300 秒，包含临援、召唤及会实际开火的英雄。一个单位后续换靶可同时计入两栏。越线剩余威胁按每名敌人首次越线时的剩余生命比例折算。','');
table(['流派','对地／对空出手身份','两场守点零漏且全清','越线敌人／剩余威胁中位','补给站剩余耐久']);
for(const b of branches){
 const g=byVariant(b,'guard'),dispersed=byVariant(b,'spread');
 row(meta[b][0],med(dispersed,r=>r.trace.groundShooters,1)+'／'+med(dispersed,r=>r.trace.airShooters,1),
  ratio(g,r=>r.leaked===0&&r.clear.every(t=>t!==null)),med(g,'leaked',1)+'／'+med(g,r=>r.trace.crossingThreat,1),med(g,'guardHp',0));
}
write('');
write('首领护卫为两批蟑螂、破坏者、刺蛇，0 秒和 3 秒各到一批。单体对照使用同档同种子首领。地狱夹击的两种压力均每 15 秒从两侧合计投四名高级敌人，集中组同时到达，错峰组间隔 3 秒。敌人一旦被击破便停止造成威胁。队伍提前全灭时，后续波次终止。夹击数据采用每秒 10 次移动与出手决策，各队四个种子。文末的地狱正式帧复核另测常规前哨。','');
table(['流派','首领加护卫秒','首领截止余血盾','护卫组达标','夹击集中／错峰存活','原班存活率集中／错峰','集中夹击首损秒']);
for(const b of branches){
 const escorted=byVariant(b,'escorted'),f=byVariant(b,'flanks'),spread=byVariant(b,'stagger');
 assert.equal(escorted.length,2);assert.equal(f.length,4);assert.equal(spread.length,4);
 row(meta[b][0],med(escorted,'bossKilled',1),med(escorted,'bossRemaining'),ratio(escorted,r=>r.bossKilled!==null&&r.clear.every(x=>x!==null)),
  ratio(f,r=>r.end===120&&r.alive>0)+'／'+ratio(spread,r=>r.end===120&&r.alive>0),med(f,survive)+'%／'+med(spread,survive)+'%',med(f,'firstLoss',1));
}
head('## 只加强的试值');
write('主矩阵的十二张普通牌各买一次。两条试值路线实际持有 I 级传播或协奏曲。下文三档数值用于定义候选，配对战斗直接检验 I 级。','');
write('瘟疫 ZPL-B01 的三级传播继承比例，原值为 50%／60%／65%，A 为 55%／65%／70%，B 为 60%／70%／75%。意念 UNI-G04 的三级额外集火原轮系数，原值为 45%／60%／75%，A 为 50%／65%／80%，B 为 55%／70%／85%。每场独立设置参数，结束即还原原表。两套阵容各跑四个评估种子和四个留出种子，原值、A、B 使用同一批敌人。90 秒压力场每 30 秒再成组出现两只首领雷兽、一只精英蟑螂和一只精英破坏者，给病灶传播和友军集火提供实际交战机会。下表的改善比较同种子和同编队的前 90 秒有效 DPS，平手单列。','');
write('另外逐帧追踪每场六只追加首领，记录从出生至击破的平均秒数。到时仍在场或提前团灭而没来得及交战的首领，按该只从原定出生到 90 秒的全部可用时间计入。这一项能分辨同一批怪都被击杀时，哪种试值实际更快。','');
table(['候选','样本','步幅','配对 DPS 变化中位','改善／持平／下降','传播或额外命中次数','病灶跳伤或集火实扣变化','六首领平均用时变化／更快种子']);
const tested=[];
const timeOnBosses=r=>[0,30,60].reduce((sum,at)=>{
 const targets=r.timedTargets.filter(t=>t.type==='ultralisk'&&t.born===at);
 assert(targets.length<=2);
 return sum+targets.reduce((s,t)=>s+t.exposure,0)+(2-targets.length)*(90-at);
},0)/6;
for(const b of ['zerg-plague','protoss-unity']){
 const v=branchRows(variants,b);for(const seeds of [train,hold])for(const alt of [false,true])for(const step of [1,2]){
  const before=v.filter(r=>r.name==='positive-0'&&r.c.alt===alt&&seeds.includes(r.c.seed)),after=v.filter(r=>r.name==='positive-'+step&&r.c.alt===alt&&seeds.includes(r.c.seed));
  assert.equal(after.length,4);assert.equal(before.length,4);
  assert([...before,...after].every(r=>r.flankMissed===0),'Unmatched tuning encounter enemies');
  const d=after.map(r=>Math.round((r.dps-before.find(q=>q.c.seed===r.c.seed).dps)*100)/100);
  const signature=r=>b==='zerg-plague'?r.trace.plagueTickDamage:r.trace.concertoDamage;
  const improved=d.filter(n=>n>.01).length,dm=paired(before,after,signature);
  const duration=paired(before,after,timeOnBosses),faster=duration.filter(v=>v <= -1/60+1e-8).length;
  tested.push({b,step,improved,faster,median:middle(d),effect:middle(dm),time:middle(duration)});
  row(meta[b][0],(seeds===train?'评估':'留出')+'·'+(alt?'备阵':'主阵'),(step===1?'A':'B'),format(middle(d),2),[improved,d.filter(n=>Math.abs(n)<=.01).length,d.filter(n=>n<-.01).length].join('／'),med(after,r=>b==='zerg-plague'?r.trace.spreads:r.trace.concertoHits),format(middle(dm)),format(middle(duration),3)+' 秒／'+faster+'/4');
 }
}
for(const b of ['zerg-plague','protoss-unity']){
 const pass=step=>tested.filter(t=>t.b===b&&t.step===step&&t.improved>=3).length;
 const quick=step=>tested.filter(t=>t.b===b&&t.step===step&&t.faster>=3).length;
 const base=byVariant(b,'positive-0'),signal=r=>b==='zerg-plague'?r.trace.plagueTickDamage:r.trace.concertoDamage;
 write('',meta[b][0]+'原值的 16 场压力对照里，'+(b==='zerg-plague'?'全部病灶跳伤（含源病灶和传播副本）':'协奏曲额外集火')+'的中位实扣为 '+med(base,signal)+'，占全队有效伤害的中位比例为 '+med(base,r=>100*signal(r)/(r.dps*r.seconds),2)+'%。');
 write('',meta[b][0]+'的 A 档在 '+pass(1)+'/4 个分组达到「同组至少 3/4 种子提高全队有效 DPS」，B 档为 '+pass(2)+'/4。按六只首领平均击破时间至少快一帧判定，同样门槛为 A 档 '+quick(1)+'/4、B 档 '+quick(2)+'/4。四个分组由评估／留出和主阵／备阵交叉组成。');
}
const nativeTuneFile='native-tune.jsonl';
{
 const actual=lines(nativeTuneFile);
 assert.equal(actual.length,96);
  assert.equal(new Set(actual.map(r=>[r.branch,r.seed,+r.alt,r.step].join('/'))).size,96);
  write('','另用游戏正式帧独立复测两张牌。同一时间在相同位置投放两只最终档首领雷兽、一只精英蟑螂、一只精英破坏者，最久 30 秒。所有卡牌来自配对过的正式交易。下表比较同种子、同兵装的前后结果。首领用时取两只的平均，未击破按 30 秒计。改善至少一帧的种子数量，以每组四个种子为分母。','');
  table(['流派','分组','步幅','首领用时变化／更快','全组清空用时变化','招牌实扣变化','正式人员终局净增减']);
  for(const branch of ['zerg-plague','protoss-unity'])for(const seeds of [train,hold])for(const alt of [false,true]){
   const get=step=>actual.filter(r=>r.branch===branch&&r.alt===alt&&seeds.includes(r.seed)&&r.step===step).map(r=>({...r,c:{seed:r.seed}}));
   const base=get(0);assert.equal(base.length,4);
   for(const step of [1,2]){
    const after=get(step);assert.equal(after.length,4);
    for(const r of after){const control=base.find(q=>q.seed===r.seed);assert.deepEqual(control.nodes,r.nodes);assert.equal(control.originals,r.originals);}
    const diff=key=>paired(base,after,r=>r[key]),boss=diff('bossTime');
    row(meta[branch][0],(seeds===train?'评估':'留出')+'·'+(alt?'备阵':'主阵'),step===1?'A':'B',
     format(middle(boss),3)+' 秒／'+boss.filter(s=>s<=-1/60+1e-8).length+'/4',format(middle(diff('allTime')),3)+' 秒',
     format(middle(diff('effect'))),diff('survived').reduce((a,b)=>a+b,0));
   }
  }
 const sameGroup=(a,b)=>a.branch===b.branch&&a.seed===b.seed&&a.alt===b.alt;
 for(const branch of ['zerg-plague','protoss-unity']){
  const series=[1,2].map(step=>{
   const cases=actual.filter(r=>r.branch===branch&&r.step===step);
   const faster=cases.filter(r=>r.bossTime<=actual.find(q=>sameGroup(q,r)&&q.step===0).bossTime-1/60+1e-8).length;
   return faster+'/'+cases.length;
  });
  write('',meta[branch][0]+'的 A、B 两档在正式帧中各有 '+series.join('、')+' 组同种子配对把两只首领的平均击破时间提前至少一帧。');
 }
}
write('','**正式数值决定**　瘟疫「传播」保留 50%／60%／65% 的继承比例。增加副本伤害可以抬高病灶跳伤，两种步幅均未在任一压力分组中稳定加快击破。意念「协奏曲」保留 45%／60%／75% 的原轮伤害比例。16 个正式帧配对中额外集火实扣都能提高，90 秒场中较大步幅仅有一个分组达到全队 DPS 门槛。对独立厚目标的击破用时也未稳定改善。两张牌的直接战斗试值均为 I 级，本轮不据此改动 II、III 级。');
head('## 九支的调整判断');
table(['流派','本次取舍','配对换兵对普通首领的结果']);
for(const b of branches){
 const first=normal(b),swap=branchRows(baseline,b).filter(r=>r.c.difficulty==='normal'&&r.c.points===12&&r.c.alt&&r.c.kit&&!r.c.orange);
 const d=paired(first,swap,r=>r.bossKilled),speed=d.filter(x=>x<0).length;
 const old=first[0].roster.find(f=>!swap[0].roster.includes(f)),replacement=swap[0].roster.find(f=>!first[0].roster.includes(f));
 const ground=nativeField(b,'ground'),single=nativeField(b,'single'),flank=byVariant(b,'flanks');
 const profile={
  armed:'保留援军节奏。正式帧地群实扣 '+med(ground,'dps')+' DPS，守点组清完且无人越线 '+ratio(byVariant(b,'guard'),r=>r.leaked===0&&r.clear.every(t=>t!==null))+'。',
  doomsday:'采用高达直送和 60 秒返场。普通主阵高达占全队实扣 '+med(first,r=>100*r.gundam/(r.dps*r.seconds),1)+'%，将普通雷神留作编队选择。',
  bio:'保留额外英雄和副体的出手收益。成型正式帧单体 '+med(single,'dps')+' DPS，地狱夹击原班存活中位 '+med(flank,survive)+'%，后者反映密集编队的代价。',
  'zerg-swarm':'保留靠临时虫接力的续战方式。分散交战出生 '+med(byVariant(b,'spread'),r=>r.trace.temporarySeen)+' 体，有武器出手记录 '+med(byVariant(b,'spread'),r=>r.trace.temporaryFired)+' 体。第六队的席位收益应连同补员成本看。',
  'zerg-evolution':'保留战斗积累和供体代价。600 秒中橙卡实际交战 '+med(field(b,'endurance'),'maturity')+' 秒。女王、异形首赠是单独试算的设计选择，现版采用正式孵化。',
  'zerg-plague':'优先考察病灶能跳完并完成传播的厚目标。基准压力专项的传播次数中位 '+med(byVariant(b,'positive-0'),r=>r.trace.spreads)+'。数值取舍按上表的两兵型与留出结果。',
  'protoss-psionic':'保留驻足水晶和持盾换血。驻足样本的水晶覆盖率为 '+med(byVariant(b,'stationary'),r=>r.trace.crystalAllySeconds?100*r.trace.crystalCovered/r.trace.crystalAllySeconds:null)+'%，继续用范围和移动时机区分配方。',
  'protoss-unity':'保留分摊和集火分工。地狱夹击原班存活 '+med(flank,survive)+'%，正式帧空群实扣 '+med(nativeField(b,'air'),'dps')+' DPS。集火系数按上表的实扣与留出结果判断。',
  'protoss-archaeology':'保留整队换装。分散交战中至少一名活敌站在生效文字阵内的中位时间为 '+med(byVariant(b,'spread'),r=>r.trace.glyphOccupied)+' 秒，七个家族各用实际对地和对空武器解释收益。',
 };
 row(meta[b][0],profile[b],(notes.families[old]??old)+'换'+(notes.families[replacement]??replacement)+'，更快 '+speed+'/'+d.length+'，用时差中位 '+format(middle(d),2)+' 秒');
}
head('## 误差与复现');
if(compactCount)write('原画质 main 和体积优化版各运行 '+nativeCount+' 项机制回归，均通过。两版另测高达存活、阵亡两种状态，经第 15 关结算、读档并进入第 16 关，原单位身份和战损到期时间分别保留。两版还各跑了同一批九支普通成型主阵，'+compactCount+' 场的伤害、血盾、人员、首领击破、逐波清空和兵装回执逐项一致。','');
write('36 场完整 300 秒的正式帧复核覆盖普通、地狱和两个固定种子。沿用相同的敌人生成和地形，后撤与归位均执行正式移动指令。每格依次为遭遇模拟／正式帧的首领击破秒数和原班存活人数中位。最右侧单列正式帧实测达标率。','');
table(['流派','普通首领秒','普通原班存活','地狱首领秒','地狱原班存活','正式帧普通／地狱达标']);
for(const b of branches){
 const values=[],wins=[];
 for(const d of ['normal','hell']){
  const fast=branchRows(baseline,b).filter(r=>r.c.points===12&&r.c.seed!==509&&r.c.seed!==1601&&r.c.difficulty===d&&!r.c.alt&&r.c.kit&&!r.c.orange);
  const native=fullFrames.filter(r=>r.branch===b&&r.difficulty===d);
  assert.equal(fast.length,2);assert.equal(native.length,2);
  for(const r of native){const q=fast.find(x=>x.c.seed===r.seed);assert.deepEqual(q.nodes,r.nodes);assert.equal(q.formalStart,r.formalStart);}
  values.push(med(fast,'bossKilled',2)+'／'+med(native,'bossKill',2),med(fast,'originalSurvivors',1)+'／'+med(native,'survived',1));
  wins.push(ratio(native,r=>r.seconds===300&&r.killed&&r.clear.every(x=>x!==null)));
 }
 row(meta[b][0],...values,wins.join(' · '));
}
write('');
write('短场另做了 108 次独立对照。相同的阵容、出生点、卡牌和敌人分别送入遭遇计算器与游戏正式帧循环，两边均为 60 Hz。核对单体、纯地、纯空四个种子的实际损血。交战结果首表采用正式帧实测值。下表为模拟值相对正式帧的配对百分误差中位数，括号内为绝对误差最大的种子及其带方向差值。','');
table(['流派','单体 DPS 偏差','地群 DPS 偏差','空群 DPS 偏差']);
for(const b of branches){
 const values=['single','ground','air'].map(f=>{
  const v=nativeField(b,f).map(r=>{
   const q=field(b,f).find(x=>x.c.seed===r.seed);assert.deepEqual(r.nodes,q.nodes);
   const value=q[f==='single'?'bossDps':f==='ground'?'groundActive':'airActive'];
   return {seed:r.seed,error:r.dps?100*(value/r.dps-1):null};
  });
  const worst=v.filter(x=>Number.isFinite(x.error)).sort((a,c)=>Math.abs(c.error)-Math.abs(a.error))[0];
  return format(middle(v.map(x=>x.error)),2)+'%'+(worst?'（'+worst.seed+'，'+format(worst.error,2)+'%）':'');
 });
 row(meta[b][0],...values);
}
write('');
const errors=branches.map(b=>{const x=branchRows(precision,b);return Math.abs(x.find(r=>r.stride===6).dps/x.find(r=>r.stride===1).dps-1)*100;});
const ctrl=variants.find(x=>x.name==='unguarded-control');assert(ctrl&&ctrl.guardHp<1500&&ctrl.leaked>0,'The unguarded objective needs a real crossing and real damage');
write('主矩阵 864 场，留出 36 场，纯单体、纯地、纯空、持续压力与成长对照 324 场。行动精度检查 27 场。主要矩阵以 10 Hz 采样移动和普通出手，伤害、持续效果和卡牌时钟按 60 Hz 结算。普通开局 45 秒对照 60 Hz 行动采样，九支有效 DPS 最大偏差 '+format(Math.max(...errors),2)+'%。窗口后半段、困难和地狱的误差可能不同。重放观测接口前后的九组完整普通遭遇，逐项数值一致。防守场景的无兵对照从 1,500 耐久降至 '+format(ctrl.guardHp)+'。');
write('','地狱另取相同种子的前 45 秒，逐支将行动采样提高到 60 Hz。表内为快速采样与原生步长的相对误差绝对值。对单比较首领存活期间的 DPS，压力场比较 45 秒有效 DPS。','');
table(['流派','地狱纯单误差','地狱压力误差','普通 45 秒误差']);
for(const [i,b] of branches.entries()){
 const sensitivity=(field,axis)=>{
  const a=byVariant(b,'precision-6').find(r=>r.field===field),c=byVariant(b,'precision-1').find(r=>r.field===field);
  assert(a&&c);return format(c[axis]?100*Math.abs(a[axis]/c[axis]-1):null,2)+'%';
 };
 row(meta[b][0],sensitivity('single','bossDps'),sensitivity('pressure','dps'),format(errors[i],2)+'%');
}
write('','本轮共有 577 场额外对照，含资金约束 72、站位／守点／装配和英雄主动 215、地狱压力与精度 108、固定兵装成长 72、授予和生产 14、正向参数试值 96。主矩阵单进程逐场结束后的最大 RSS 为 '+Math.max(...baseline.map(r=>r.rssMiB))+' MiB，采样时点为每场结束。');
write('','真实命中按敌方实际掉血加掉盾计一次。清波时间按 1 秒分辨率采样。有效交战时钟、可传播宿主和法阵覆盖随敌群改变。有限敌人被清空后全程 DPS 会收敛，近似持平的结果请结合击破时间、超时余血和伤亡阅读。', '',
 '复现时按顺序运行同一份源码的各批次。每次只运行一个进程。逐场记录存放在临时目录，生成报告后删除。', '',
 '```powershell',"foreach ($batch in 'pilot','precision','base','holdout','diagnostics') { node --import tsx tools/qa-nine-encounter.mts $batch }",
 'node --import tsx tools/qa-nine-encounter-match.mts',
 'node --import tsx tools/qa-nine-encounter.mts vitals',
 'node --import tsx tools/qa-nine-encounter-native.mts --gundam-stage',
 '$qaCases = @(',
 "  'test/armed-integration-boundaries.test.ts', 'test/doomsday-melee.test.ts', 'test/bio-synergy.test.ts', 'test/doomsday-lifecycle.test.ts',",
 "  'test/doomsday-gundam.test.ts', 'test/battle-ui-integration.test.ts', 'test/doomsday-weapons.test.ts', 'test/doomsday-nodes.test.ts',",
 "  'test/doomsday-refits.test.ts', 'test/doomsday-attack-presentation.test.ts', 'test/doomsday-defense.test.ts', 'test/doomsday-foundation.test.ts',",
 "  'test/armed-support.test.ts', 'test/protoss-archaeology.test.ts', 'test/protoss-archaeology-seven.test.ts', 'test/protoss-archaeology-boundaries.test.ts',",
 "  'test/protoss-unity.test.ts', 'test/protoss-psionic.test.ts', 'test/zerg-swarm.test.ts', 'test/zerg-plague.test.ts',",
 "  'test/zerg-evolution.test.ts', 'test/v01-supply-checkpoint.test.ts', 'test/unit-identity.test.ts', 'test/shared-tech-cards-20260929.test.ts'",
 ')',
 'node --import tsx --test --test-concurrency=1 --test-reporter=tap @qaCases | Out-File -Encoding utf8 reports/local/nine-encounter/native-tests.tap',
 'node --import tsx tools/qa-nine-encounter-native.mts | Out-File -Encoding utf8 reports/local/nine-encounter/native.jsonl',
 'node --import tsx tools/qa-nine-encounter-native.mts --mixed | Out-File -Encoding utf8 reports/local/nine-encounter/native-mixed.jsonl',
 'node --import tsx tools/qa-nine-encounter-native.mts --chain | Out-File -Encoding utf8 reports/local/nine-encounter/native-chain.jsonl',
 'node --import tsx tools/qa-nine-encounter-native.mts --tune | Out-File -Encoding utf8 reports/local/nine-encounter/native-tune.jsonl',
 'node --import tsx tools/qa-nine-encounter-native.mts --early-air | Out-File -Encoding utf8 reports/local/nine-encounter/native-early.jsonl',
 'node --import tsx tools/qa-protoss-archaeology-refits.mts --json | Out-File -Encoding utf8 reports/local/nine-encounter/ancients.jsonl',
 "foreach ($batch in 'wallet','roles','stress','growth','grants','tune') { node --import tsx tools/qa-nine-encounter-variants.mts $batch }",
 "node --import tsx tools/qa-nine-encounter-economy.mts | Out-File -Encoding utf8 reports/local/nine-encounter/cost.jsonl",
 '# 核验双版时在另一工作区先单独运行 pilot 与对应机制回归，并将 SC2_ENCOUNTER_COMPACT_OUTPUT 指向其临时结果目录。',
 'node tools/qa-nine-encounter-report.mjs','```','');
fs.writeFileSync(destination,line.join('\n'));
console.log('Verified and summarized',baseline.length,holdout.length,diag.length,precision.length,variants.length,'rows.');
