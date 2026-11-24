// Design arithmetic and existing-source declarations only. This is not a game/runtime test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const model=JSON.parse(read('docs/project/zerg-evolution-design-20261123.json'));
const docPath='docs/project/ZERG_EVOLUTION_45_REVIEW_20261123.md';
let doc=read(docPath);
assert.equal(model.status,'待用户确认；设计参数，不供游戏运行时导入');
assert.equal(model.cards.length,45);
assert.equal(new Set(model.cards.map(c=>c.id)).size,45);
assert.equal(model.cards.filter(c=>c.origin==='用户').length,25);
assert.equal(model.cards.filter(c=>c.origin==='新增').length,20);
for(const [group,count] of Object.entries(model.counts)){
  const ids=model.cards.filter(c=>c.id.startsWith(group)).map(c=>c.id);
  assert.deepEqual(ids,Array.from({length:count},(_,i)=>group+String(i+1).padStart(2,'0')));
}
for(const c of model.cards){
  assert.equal(c.tiers.length,3,c.id);
  for(const s of [c.id,c.name,c.clock,c.combo,...c.tiers]){
    assert.equal(typeof s,'string',c.id);
    assert.ok(s.trim()&&!s.includes('|')&&!s.includes('\n'),c.id);
  }
}
assert.deepEqual(model.rules.fusion,[.3,.45,.6]);
assert.deepEqual(model.rules.inheritance,[.6,.7,.8]);
assert.equal(model.rules.survivorSeats,3);
assert.equal(model.rules.purpleNodeClaims,3);
assert.equal(model.rules.orangeClaims,1);
assert.deepEqual(model.rules.orangeActiveSeconds,[0,120,240]);

const titles={W:'白卡 · 9张',G:'绿卡 · 9张',B:'蓝卡 · 9张',P:'普通紫卡 · 6张',N:'紫色节点 · 9张',O:'橙色节点 · 3张（三选一，自动成熟三档提案）'};
const tables=Object.entries(titles).map(([g,title])=>[
  `### ${title}`,'',
  '| ID／卡名 | 来源 | I档 | II档 | III档 | 冷却／时机 | 组合与适用 |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...model.cards.filter(c=>c.id.startsWith(g)).map(c=>`| ${c.id} ${c.name} | ${c.origin} | ${c.tiers.join(' | ')} | ${c.clock} | ${c.combo} |`)
].join('\n')).join('\n\n');
const begin='<!-- BEGIN CARD TABLES -->',end='<!-- END CARD TABLES -->';
const start=doc.indexOf(begin),stop=doc.indexOf(end);
assert.ok(start>=0&&stop>start,'Missing card table markers');
const expected=`${begin}\n\n${tables}\n\n${end}`;
if(process.argv.includes('--render')){
  doc=doc.slice(0,start)+expected+doc.slice(stop+end.length);
  fs.writeFileSync(path.join(root,docPath),doc,'utf8');
}
assert.equal(doc.slice(doc.indexOf(begin),doc.indexOf(end)+end.length),expected,'Run with --render after editing the design table');

let declarations=0;
for(const entry of model.interfaces){
  const source=read(entry.path);
  for(const symbol of entry.symbols){
    const name=symbol.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const declaration=new RegExp(`(?:\\b(?:function|const|let|class|interface|type)\\s+${name}\\b|^\\s*(?:async\\s+)?${name}\\s*\\()`, 'm');
    assert.ok(declaration.test(source),`Missing declaration: ${entry.path}#${symbol}`);
    declarations++;
  }
}
const snapshotSource=read('src/simulation/persistence/run-snapshot.ts');
const schema=Number(snapshotSource.match(/\bRUN_SCHEMA\s*=\s*(\d+)/)?.[1]);
const previousSchema=Number(snapshotSource.match(/\bPREVIOUS_RUN_SCHEMA\s*=\s*(\d+)/)?.[1]);
assert.deepEqual([previousSchema,schema],[27,28],'The R1 migration goes from 27 to 28');
const eliteSource=read('src/data/zerg-elites.ts');
const eliteStart=eliteSource.indexOf('{',eliteSource.indexOf('ZERG_ELITE_RULES='));
const elites=JSON.parse(eliteSource.slice(eliteStart,eliteSource.indexOf(' as const',eliteStart)));
assert.equal(Object.keys(elites).length,30);
assert.equal(new Set(Object.keys(elites).map(id=>id.split('.')[0])).size,10);
for(const e of Object.values(elites))assert.ok(Object.hasOwn(model.rules.eliteAdapters,e.body));
const bodySource=read('src/data/terran-elites.ts');
for(const [role,adapter] of Object.entries(model.rules.eliteAdapters)){
  const match=bodySource.match(new RegExp(`${role}:\\{hp:([\\d.]+),dps:([\\d.]+),armor:([\\d.]+),move:([\\d.]+),heal:([\\d.]+)\\}`));
  assert.ok(match,role);
  assert.equal(adapter.health,Number(match[1]),role);
  assert.equal(adapter.attack,Number(match[2]),role);
  assert.equal(adapter.armor,1+Number(match[3])/10,role);
  assert.equal(adapter.healing,Number(match[5]),role);
}

const checks=[];
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const check=(name,fn)=>{fn();checks.push(name);};
const receive=(held,incoming)=>Math.max(0,incoming-held);
check('five independent bodies fuse once',()=>model.rules.fusion.forEach((r,i)=>near(4*(100+100*r),[520,580,640][i])));
check('inheritance returning to origin adds nothing',()=>near(receive(100,100*.8*.6),0));
check('a new body still donates its independent base',()=>near(200+receive(100,100*.8*.6)+100*.6,260));
check('new recipient accepts lineage; partial coverage gets only difference',()=>{near(receive(0,48),48);near(receive(30,48),18);});
check('full donor with existing overlap',()=>near(120+receive(50,80),150));
check('N01 amplification applies to same origins once',()=>{near(120*1.2+receive(50,80*1.2),190);near(120*(1.4-1.2)+80*(1.4-1.2),40);});
check('re-ingesting N01-amplified lineage never compounds the amplifier',()=>{const apply=(value,oldAmp,newAmp)=>value/oldAmp*Math.max(oldAmp,newAmp);near(apply(120,1.2,1.2),120);near(apply(120,1.2,1.4),140);near(apply(72,1.2,1.4),84);});
check('N02 simultaneous independent supply snapshots',()=>model.rules.fusion.forEach((r,i)=>near(3*(100+200*(r+model.rules.feederBonus[i])),[540,660,780][i])));
check('N02 single supply with mixed ranks',()=>{model.rules.fusion.forEach((r,i)=>near(100+100*(r+model.rules.feederBonus[i]),[140,160,180][i]));near(model.rules.fusion[2]+model.rules.feederBonus[0],.7);});
let oldLoop=1;
for(let i=0;i<10;i++)oldLoop+=.6*(1+.8*(oldLoop-1));
check('ten unique donors versus uncontrolled feedback',()=>{near(1+10*.6,7);near(oldLoop,1.25*Math.pow(1.48,10)-.25);assert.ok(oldLoop>62.77&&oldLoop<62.79);});
check('legal three-node storage/weapon example',()=>{near(Math.max(2,.4)+.25,2.25);near(2.25*.15,.3375);});
check('three isolation claims are additive per sealed slot',()=>{near(3*.3,.9);near(3*.2,.6);near(3*5,15);});
check('damage reduction multiplies remaining damage',()=>{near(1-.84*.92,.2272);near(.84*.92*.7,.54096);});
check('reserve spills once after armor, not through armor twice',()=>{const lifeLoss=Math.max(0,(100-10)*.84-30);near(lifeLoss,45.6);near(200-lifeLoss,154.4);});
check('three Zergling seats hold six bodies but consume one representative per donor seat',()=>{near(3*2,6);near(100*.6,60);});
check('defensive elite import, separate from native base',()=>{const a=model.rules.eliteAdapters.bulwark;near(100*a.attack,150);near(1000*a.health,3000);near(5*a.armor,8.5);near(100*a.attack*(1+.35*4),360);near(1000*a.health*(1+.3*4),6600);});
check('elite native ratio is retained for aligned imported stats',()=>{const ref=100,gene=1000,adapter=1.8;near((ref*adapter+gene*adapter)/(ref+gene),adapter);});
check('queen stage DPS uses one body curve',()=>{near(1440/.25,5760);near(1800/.22,8181.818181818182);near(2160/.2,10800);});
check('growth/time limits are explicit, not offline accrual',()=>{near(60*20,1200);assert.deepEqual(model.rules.feederActiveSeconds.map(seconds=>Math.floor(120/seconds)),[2,3,4]);});

for(const match of doc.matchAll(/\]\(([^)]+)\)/g)){
  const href=match[1];
  if(/^(?:https?:|#)/.test(href))continue;
  assert.ok(fs.existsSync(path.resolve(root,'docs/project',href.split('#')[0])),`Missing document link ${href}`);
}
assert.ok(doc.split(/\r?\n/).every(line=>line.trimEnd()===line),'Trailing whitespace');
console.log(JSON.stringify({scope:'design arithmetic and static declarations only; no runtime or balance validation',cards:model.cards.length,tierCells:model.cards.reduce((n,c)=>n+c.tiers.length,0),originalCards:25,proposedCards:20,sourceFiles:model.interfaces.length,declarations,existingElites:Object.keys(elites).length,currentSchema:schema,arithmeticScenarios:checks.length,examples:{controlledTenDonors:7,uncontrolledTenDonors:oldLoop,reserveAttackBonus:.3375,queenDps:[1440/.25,1800/.22,2160/.2]}},null,2));
