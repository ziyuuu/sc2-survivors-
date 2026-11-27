import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {DOMParser, XMLSerializer} from '@xmldom/xmldom';
import {rankStats} from '../src/data/ranks';
import {BODY_LIMIT, FAMILIES_BY_RACE, FAMILY_LIMIT, ORDINARY_RANK_LIMIT} from '../src/data/races';
import {freeDevelopmentAndProduction} from '../src/data/expedition-buildings';
import {PLAGUE_CARDS} from '../src/data/zerg-plague';
import {RUN_SCHEMA} from '../src/simulation/persistence/run-snapshot';
import {branches, branchMark, type Branch} from '../src/ui/intermission-skin/branch-mark';
import {LockedCatalog, indexed, number} from './resolve-expansion-data.mjs';

const directory = fileURLToPath(new URL('../docs/project/', import.meta.url));
const read = (name: string) => readFileSync(path.join(directory, name), 'utf8');
type Params = Record<string, number | number[]>;
type Card = {id:string; name:string; event:string; state:string; params:Params; handler:string; acceptance:string};
const catalogue = JSON.parse(read('protoss-psionic-cards-20261126.json')) as {
  branch:Branch; basePrices:Record<string, [number,number]>; orangeMaturitySeconds:number[]; cards:Card[]
};
const draft = read('PROTOSS_PSIONIC_45_DRAFT_20261125.md');
const draftRows = [...draft.matchAll(/^\| ([WGBPNO]\d{2}) (.+?) \| (原案|补入) \| (.+?) \| (.+?) \|\r?$/gm)];
const unitData = JSON.parse(read('protoss-six-units-20261126.json'));
const units: Array<typeof unitData.units[number]> = unitData.units;
const byId = new Map(units.map(u => [String(u.id), u]));
const getUnit = (id:string) => { assert.ok(byId.has(id), id); return byId.get(id)!; };
const events = new Set(('weapon.prepare weapon.primary weapon.settled spell.hit spell.commit spell.finish native.hit '+
  'psi.begin psi.hit psi.settled attack.settled damage.prehit shield.absorb shield.loss shield.break hp.loss hp.cost '+
  'shield.restore energy.restore stats.read command.sample world.tick engagement.pulse member.travel formation.retreat '+
  'enemy.death member.death team.reconcile orange.mature quantum.hit').split(' '));
const close = (actual:number, expected:number) => assert.ok(Math.abs(actual-expected) < 1e-8, actual+' ≠ '+expected);

test('名册、品质顺序、九节点三橙与26张原案逐个可追溯', () => {
  assert.equal(catalogue.branch, 'protoss-psionic');
  assert.deepEqual(catalogue.cards.map(c=>c.id), draftRows.map(r=>'PSI-'+r[1]));
  assert.deepEqual(catalogue.cards.map(c=>c.name), draftRows.map(r=>r[2]));
  assert.equal(new Set(catalogue.cards.map(c=>c.id)).size, 45);
  assert.deepEqual(['W','G','B','P','N','O'].map(k=>draftRows.filter(r=>r[1][0]===k).length), [9,9,9,6,9,3]);
  assert.equal(draftRows.filter(r=>r[3]==='原案').length, 26);
  assert.deepEqual(catalogue.orangeMaturitySeconds, [0,120,240]);
  for (const card of PLAGUE_CARDS) assert.deepEqual(catalogue.basePrices[card.short[0]], card.price);
});

for (const [i,card] of catalogue.cards.entries()) test(card.id+' '+card.name+' · 数值轴、事件、状态与验收', () => {
  const draftText = draftRows[i][4]+' '+draftRows[i][5];
  const params = Object.values(card.params);
  const ranked = params.filter(Array.isArray);
  assert.ok(ranked.length > 0);
  for (const values of ranked) {
    assert.equal(values.length, 3);
    assert.ok(draftText.includes(values.join('/')), card.id+' '+values.join('/'));
  }
  for (const v of params.flat()) assert.ok(Number.isFinite(v) && v>=0);
  for (const event of card.event.split('+')) assert.ok(events.has(event), event);
  assert.ok(card.state && card.handler && card.acceptance);
});

test('水晶合同 · 单实例60秒的30拍，读档接续末拍，新晶两秒后再回盾', () => {
  const p=catalogue.cards.find(card=>card.id==='PSI-G01')!.params;
  const lifetime=Number(p.lifetimeS),interval=Number(p.pulseS),born=12;
  const timeline=Array.from({length:lifetime/interval},(_,i)=>born+(i+1)*interval);
  assert.equal(p.maxInstances,1);
  assert.deepEqual([timeline.length,timeline[0],timeline.at(-1)],[30,14,72]);
  assert.deepEqual(timeline.filter(t=>t>71.9),[72]);
  assert.equal(born+lifetime+interval,74);
});

test('九枚原稿与正式铭牌的几何一致，两个尺寸都引用正确图层', () => {
  const svg = new DOMParser().parseFromString(read('faction-branch-marks-20261126.svg'), 'image/svg+xml');
  const serial = new XMLSerializer();
  const norm = (xml:string) => xml.replace(/ xmlns="[^"]*"/g,'').replace(/>\s+</g,'><').trim();
  const keys = Object.keys(branches) as Branch[];
  assert.equal(keys.length, 9);
  assert.equal(new Set(keys.map(k=>norm(branches[k].shape))).size, 9);
  for (const key of keys) {
    const symbol = svg.getElementById(key)!;
    assert.ok(symbol, key);
    const vector = Array.from(symbol.childNodes).filter(x=>x.nodeType===1).map(x=>serial.serializeToString(x)).join('');
    assert.equal(norm(vector), norm(branches[key].shape), key);
    const uses = Array.from(svg.getElementsByTagName('use')).filter(s=>s.getAttribute('href')==='#'+key);
    assert.deepEqual(uses.map(s=>(s.parentNode as Element).getAttribute('width')), ['36','24']);
    assert.ok(branchMark(key).includes('data-branch="'+key+'"') && svg.documentElement.textContent?.includes(branches[key].name));
  }
});

test('原有十家族、六个独立新家族、三建筑各二与前置可达', () => {
  const originalFamilies=['zealot','adept','stalker','sentry','immortal','colossus','high_templar','phoenix','void_ray','carrier'];
  for(const family of originalFamilies)assert.ok((FAMILIES_BY_RACE.protoss as readonly string[]).includes(family),family);
  assert.deepEqual([FAMILY_LIMIT,BODY_LIMIT,ORDINARY_RANK_LIMIT], [5,5,5]);
  assert.equal(freeDevelopmentAndProduction('protoss'), false);
  assert.deepEqual([...byId.keys()].sort(), ['dark_templar','disruptor','mothership','reaver','supplicant','tempest']);
  assert.equal(units.filter(u=>u.plane==='air').length, 2);
  assert.deepEqual(['gateway','robotics','stargate'].map(l=>units.filter(u=>u.line===l).length), [2,2,2]);
  const reachable = new Set(originalFamilies);
  for (const u of [...units].sort((a,b)=>a.firstBattle-b.firstBattle)) {
    assert.ok(!reachable.has(u.id) && u.requiresAny.some((p:string)=>reachable.has(p)));
    assert.ok(u.trainS>0 && u.firstBattle<=18 && u.cases.length>=2 && u.asset && u.state.length);
    reachable.add(u.id);
  }
  close(rankStats(5).damage*rankStats(5).attackSpeed,5);
});

test('六兵首测算例 · 武器分类、分圈、新星、巨型加成、母舰齐射', () => {
  const melee = getUnit('dark_templar').weapons[0], short = getUnit('supplicant').weapons[0];
  assert.deepEqual([melee.class,short.class,short.range,short.planes], ['melee','ranged',3,['ground']]);
  const gun = getUnit('reaver').weapons[0], mag=getUnit('reaver').skill;
  assert.deepEqual([mag.starts, mag.capacity], [5, 5]);
  close(mag.reloadS, 8/1.4);
  const splash=(d:number)=>gun.damage*(gun.splash.find((t:{radius:number})=>d<=t.radius)?.factor??0);
  assert.deepEqual([0,0.8,1.6,2.2,2.201].map(splash), [100,100,50,25,0]);
  const nova=getUnit('disruptor');assert.equal(nova.weapons.length,0);assert.deepEqual(nova.skill.planes,['ground']);
  close(nova.skill.windupS+nova.skill.flightS,1.85);
  const [air,ground]=getUnit('tempest').weapons;assert.deepEqual([air.damage+air.bonus.Massive,ground.damage,air.range,ground.range],[52,40,14,10]);
  const mother=getUnit('mothership');assert.equal(mother.weapons[0].damage*mother.weapons[0].hits,24);
  assert.deepEqual([mother.skill.normalSlowPct,mother.skill.eliteSlowPct,mother.skill.bossSlowPct],[35,18,0]);
});

const commonDir = execFileSync('git',['rev-parse','--path-format=absolute','--git-common-dir'],{encoding:'utf8'}).trim();
const pinned = [process.env.SC2_PSIONIC_SOURCE_CACHE, path.resolve('.cache/sc2-data'),path.resolve(commonDir,'../.cache/sc2-data')]
  .find((p):p is string=>!!p && existsSync(path.join(p,'balancemulti-unitdata.xml')));
test('锁定 XML · 对战四兵面板、六项武器/技能载荷与 Faster 换算', {skip:!pinned && '缺锁定的SC2数据缓存'}, () => {
  const xml = new LockedCatalog(pinned);
  for (const u of units.filter(u=>u.profile.startsWith('locked'))) {
    const row=xml.resolve('unit',u.sourceUnit); assert.ok(row);
    for (const [key,field] of [['LifeMax','hp'],['ShieldsMax','shield'],['LifeArmor','armor'],['Radius','radius']]) close(number(row,key),u[field]);
    close(number(row,'Speed')*1.4,u.speed);
    close(number(row,'ShieldRegenRate')*1.4,unitData.defaultShield.regenPerS);
    close(number(row,'ShieldRegenDelay')/1.4,unitData.defaultShield.delayS);
    const cost=indexed(row,'CostResource');assert.deepEqual([Number(cost.Minerals),Number(cost.Vespene)],[u.minerals,u.gas]);
    for (const weapon of u.weapons) {
      const native=xml.resolve('weapon',weapon.key); assert.ok(native);
      close(number(native,'Period')/1.4,weapon.periodS);close(number(native,'Range'),weapon.range);
    }
  }
  for(const [effect,damage] of [['WarpBlades',45],['TempestDamage',30],['TempestDamageGround',40],['MothershipBeamDamage',6],['PurificationNovaDamage',100]] as const)
    close(number(xml.resolve('effect',effect),'Amount'),damage);
  close(number(xml.resolve('effect','PurificationNovaDamage'),'ShieldBonus'),getUnit('disruptor').skill.shieldBonus);
});

test('开发文档内的本地入口、数据、三族标志和现行存档版本可核对', () => {
  assert.ok(RUN_SCHEMA>=29);
  for (const doc of ['PROTOSS_SIX_HANDOFF_20261126.md','PROTOSS_PSIONIC_IMPLEMENTATION_SPEC_20261126.md','FACTION_BRANCH_MARKS_20261126.md']) {
    const contents=read(doc);
    for (const [,link] of contents.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:\/\//.test(link)) continue;
      assert.ok(existsSync(path.resolve(directory,link.split('#')[0])), doc+' → '+link);
    }
  }
});
