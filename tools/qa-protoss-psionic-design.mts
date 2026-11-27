import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import type {Point} from '../src/simulation/types';
import {World} from '../src/simulation/world';
import {hasCombatPotential} from '../src/simulation/combat/combat-presence';
import {tickAutoAbilities, tickExpeditionRecovery} from '../src/simulation/combat/expedition-combat';

const draft = new URL('../docs/project/PROTOSS_PSIONIC_45_DRAFT_20261125.md', import.meta.url);
const markdown = readFileSync(draft, 'utf8');
const rows = [...markdown.matchAll(/^\| ([WGBPNO]\d{2}) ([^|]+?) \| (原案|补入) \| ([^|]+?) \| ([^|]+?) \|\r?$/gm)];
const cards = new Map(rows.map(([, id, name, origin, effect, parameters]) => [id, {name, origin, effect, parameters}]));

function readValue(id: string, prefix: string, ranks: boolean) {
  const text = cards.get(id)?.parameters ?? '';
  const after = text.split(prefix)[1]?.trimStart() ?? '';
  const match = (ranks ? /^\+?(\d+(?:\.\d+)?\/\d+(?:\.\d+)?\/\d+(?:\.\d+)?)/ : /^(\d+(?:\.\d+)?)/).exec(after);
  assert.ok(match, id + ' 缺少参数 ' + prefix);
  return match[1].split('/').map(Number);
}
const series = (id: string, prefix: string) => readValue(id, prefix, true);
const fixed = (id: string, prefix: string) => readValue(id, prefix, false)[0];
function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected);
}
function nativeBattle() {
  const world = new World({race: 'protoss', seed: 1125, sandbox: true, waves: false, terrain: false, obstacles: []});
  assert.ok(world.start());
  world.entities.clear();
  return world;
}

test('牌表 · 保留原定26张及其品质，45个位置各有三档，文内项目链接可读', () => {
  const original = {
    W: ['灵能武器', '灵能炮塔', '灵能增强', '灵能护盾'],
    G: ['聚能水晶', '能量失控', '复生之盾', '灵能穿透', '无限之能'],
    B: ['灵能爆发', '灵能同化', '废墟之能', '纯净能量', '结阵之能'],
    P: ['坍缩之能', '狂暴魔法', '转化灵体', '幽能之手'],
    N: ['灵能掌控', '废能回收', '蓄能之阵', '灵能延体', '灵能复生'],
    O: ['量子幽灵', '天照之火', '晋升之族']
  };
  const expected = {W: 9, G: 9, B: 9, P: 6, N: 9, O: 3};
  assert.equal(rows.length, 45);
  assert.equal(cards.size, rows.length);
  assert.equal(new Set([...cards.values()].map(c => c.name)).size, rows.length);
  assert.equal([...cards.values()].filter(c => c.origin === '补入').length, 19);
  for (const quality of Object.keys(expected) as (keyof typeof expected)[]) {
    for (let i = 0; i < expected[quality]; i++) {
      const id = quality + String(i + 1).padStart(2, '0');
      const row = cards.get(id);
      assert.ok(row, id);
      assert.match(row.parameters, /\d+(?:\.\d+)?\/\d+(?:\.\d+)?\/\d+(?:\.\d+)?/, id);
      assert.equal(row.origin, i < original[quality].length ? '原案' : '补入');
      if (row.origin === '原案') assert.equal(row.name, original[quality][i]);
    }
  }
  for (const [, ref] of markdown.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    assert.ok(existsSync(new URL(ref.split('#')[0], draft)), ref);
  }
});

test('正式源码基线 · 1血狂热者读档后可作战，恰好破盾与同击穿盾按现有死亡流程区分', () => {
  const seed = 1125;
  const w = new World({race: 'protoss', seed, waves: false, terrain: campaignTerrain(chooseCampaignMap(seed))});
  assert.ok(w.start());
  const unit = w.allies().find(member => member.unitType === 'zealot');
  assert.ok(unit);
  unit.hp = fixed('G02', '持盾生命下限');
  unit.shield = 5;
  const snapshot = w.captureRun();
  w.restoreRun(snapshot);
  const resumed = w.entities.get(unit.id)!;
  assert.deepEqual([resumed.hp, resumed.shield], [1, 5]);
  assert.ok(hasCombatPotential(w, resumed) && w.allies().includes(resumed));
  w.hit(resumed, 5, [], 1, 'zerg', 0, 1);
  assert.deepEqual([resumed.hp, resumed.shield, resumed.deadAt], [1, 0, null]);
  assert.ok(hasCombatPotential(w, resumed));
  w.hit(resumed, 1, [], 1, 'zerg', 0, 1);
  assert.equal(resumed.hp, 0);
  assert.notEqual(resumed.deadAt, null);
  w.restoreRun(snapshot);
  const spill = w.entities.get(unit.id)!;
  w.hit(spill, 6, [], 1, 'zerg', 0, 1);
  assert.deepEqual([spill.hp, spill.shield], [0, 0]);
  assert.notEqual(spill.deadAt, null);
});

test('正式源码基线 · 普通恢复截在个人原生盾上限', () => {
  const w = nativeBattle();
  const u = w.addUnit('zealot', 'terran', 0, 0);
  const cap = u.maxShield!;
  assert.ok(cap > 0);
  u.shield = cap + 17;
  u.lastDamagedAt = -1000;
  tickExpeditionRecovery(w, u, 1);
  close(u.shield, cap);
});

test('正式源码基线 · 风暴遵守科技与能量门槛，一次成功施法只收一次能量', () => {
  const w = nativeBattle();
  const u = w.addUnit('high_templar', 'terran', 0, 0);
  w.addUnit('roach', 'zerg', 0, 4);
  w.hash.rebuild(w.entities.values());
  const storms = () => w.expedition.spells.filter(s => s.kind === 'storm').length;
  u.energy = 200;
  tickAutoAbilities(w, u);
  assert.equal(storms(), 0);
  w.expedition.tech.storm = 1;
  u.energy = 0;
  tickAutoAbilities(w, u);
  assert.equal(storms(), 0);
  u.energy = 200;
  tickAutoAbilities(w, u);
  assert.equal(storms(), 1);
  assert.equal(u.energy, 125);
  tickAutoAbilities(w, u);
  assert.equal(storms(), 1);
  assert.equal(u.energy, 125);
  u.abilityReady = w.time;
  tickAutoAbilities(w, u);
  assert.equal(storms(), 1);
  assert.equal(u.energy, 125);
});

test('规则试算 · 风暴和血爆各读自己的底数，三笔生命代价逐张只扣一次', () => {
  const loss = series('G02', '灵能增伤')[0] / 100;
  const fury = series('P02', '法术强度')[0] / 100;
  const mastery = series('N01', '灵能强度')[0] / 100;
  const bloodBurst = series('B01', '爆发')[0];
  close(100 * (1 + loss + fury + mastery), 212);
  close(bloodBurst * (1 + loss + mastery), 309.6);
  const conversionCost = fixed('G02', '起窗代价');
  close(conversionCost + fixed('P02', '每次代价') + fixed('B01', '代价'), 20);
  close(conversionCost - series('G03', '每秒回血')[2], 0.5);
});

// Reference examples for the proposed card. Time is the battle simulation clock.
type PlacedCrystal = {point: Point; placedAt: number; expiresAt: number};
type CrystalScene = {now: number; engaged: boolean; controllingCursor: boolean; allies: Point[]};
function crystalAt(current: PlacedCrystal | null, scene: CrystalScene): PlacedCrystal | null {
  if (current && scene.now < current.expiresAt) return current;
  if (!scene.engaged || scene.controllingCursor || !scene.allies.length) return null;
  const sum = scene.allies.reduce((acc, p) => ({x: acc.x + p.x, z: acc.z + p.z}), {x: 0, z: 0});
  return {
    point: {x: sum.x / scene.allies.length, z: sum.z / scene.allies.length},
    placedAt: scene.now,
    expiresAt: scene.now + fixed('G01', '寿命')
  };
}

test('规则试算 · 交战中松手才在我方中心落晶，重新操控仍有原地增伤和回盾', () => {
  const allies = [{x: 0, z: 2}, {x: 4, z: 6}];
  const idle = {now: 12, engaged: true, controllingCursor: false, allies};
  assert.equal(crystalAt(null, {...idle, engaged: false}), null);
  assert.equal(crystalAt(null, {...idle, allies: []}), null);
  assert.equal(crystalAt(null, {...idle, controllingCursor: true}), null);
  const placed = crystalAt(null, idle);
  assert.ok(placed);
  assert.deepEqual(placed, {point: {x: 2, z: 4}, placedAt: 12, expiresAt: 72});
  const unitsDuringMove = [{x: 3, z: 4}, {x: 25, z: 6}];
  const now = 14;
  const active = crystalAt(placed, {...idle, now, controllingCursor: true, allies: unitsDuringMove});
  assert.equal(active, placed);
  assert.ok(active);
  const radius = series('G01', '半径')[0];
  const pulse = (now - active.placedAt) / fixed('G01', '回盾间隔');
  assert.equal(pulse, 1);
  const receipts = unitsDuringMove.map(p => {
    const within = Math.hypot(p.x - active.point.x, p.z - active.point.z) <= radius;
    return within ? [series('G01', '灵能增伤')[0], series('G01', '每拍回盾')[0]] : [0, 0];
  });
  assert.deepEqual(receipts, [[15, 3], [0, 0]]);
});

test('规则试算 · 水晶全队一座，重复停手或读档保留截止时刻，满60秒才可再立', () => {
  assert.equal(fixed('G01', '同时上限'), 1);
  assert.equal(fixed('G01', '寿命'), 60);
  const moving: CrystalScene = {now: 12, engaged: true, controllingCursor: false, allies: [{x: 2, z: 4}]};
  const first = crystalAt(null, moving);
  assert.ok(first);
  moving.allies = [{x: 8, z: 2}, {x: 12, z: 6}];
  let current = first;
  for (const now of [13, 14, 15, 16]) {
    const next = crystalAt(current, {...moving, now, controllingCursor: now % 2 === 1});
    assert.equal(next, first);
    assert.ok(next);
    current = next;
  }
  const restored: PlacedCrystal = JSON.parse(JSON.stringify(current));
  assert.equal(crystalAt(restored, {...moving, now: 71.999}), restored);
  assert.equal(crystalAt(restored, {...moving, now: 72, controllingCursor: true}), null);
  assert.equal(crystalAt(restored, {...moving, now: 72, engaged: false}), null);
  assert.deepEqual(crystalAt(restored, {...moving, now: 72}), {
    point: {x: 10, z: 4}, placedAt: 72, expiresAt: 132
  });
});

test('规则试算 · 持盾锁1血仍可全额换能，血晶只收实付，破盾后血价照付', () => {
  const H = 100;
  const cost = H * fixed('G02', '起窗代价') / 100;
  const floor = fixed('G02', '持盾生命下限');
  assert.equal(floor, 1);
  const damageScale = 1 + series('G02', '灵能增伤')[2] / 100;
  const share = series('N08', '实付血入账')[0] / 100;
  let hp = 3, shield = 5, crystal = 0;
  function discharge() {
    if (hp <= 0) return 0;
    const payable = Math.max(0, hp - (shield > 0 ? floor : 0));
    const paid = Math.min(payable, cost);
    hp -= paid;
    crystal += share * paid;
    return 100 * damageScale;
  }
  close(discharge(), 210);
  assert.deepEqual([hp, shield], [1, 5]);
  close(discharge(), 210);
  assert.deepEqual([hp, shield], [1, 5]);
  close(crystal, 0.6);
  shield -= 5;
  assert.equal(hp, 1);
  discharge();
  assert.equal(hp, 0);
  close(discharge(), 0);
});

test('规则试算 · 满盾判定、无上限超盾与数值读回', () => {
  const cap = 100;
  const rates = series('G05', '溢出留存');
  function regain(s: {base: number; excess: number}, amount: number, pct: number) {
    const fit = Math.min(cap - s.base, amount);
    s.base += fit;
    s.excess += (amount - fit) * pct / 100;
  }
  const s = {base: 95, excess: 0};
  regain(s, 25, rates[1]);
  assert.deepEqual(s, {base: 100, excess: 15});
  const perSecond = series('G03', '每秒回血')[1] / 100;
  close(s.base >= cap ? 2 * 100 * perSecond : 0, 5);
  const full = {base: cap, excess: 0};
  for (let i = 0; i < 10; i++) regain(full, 25, rates[2]);
  assert.deepEqual(full, {base: 100, excess: 250});
  assert.deepEqual(JSON.parse(JSON.stringify(full)), full);
});

test('规则试算 · 连续两击只打破共享阵盾一次，穿盾余量继续结算', () => {
  const personal = [100, 100];
  const totalCap = personal.reduce((a, b) => a + b, 0) * series('N03', '容量比例')[0] / 100;
  let pool = totalCap, breaks = 0;
  function hit(index: number, amount: number) {
    const hadPool = pool > 0;
    const fromPool = Math.min(pool, amount);
    pool -= fromPool;
    if (hadPool && pool === 0) breaks++;
    personal[index] -= amount - fromPool;
  }
  hit(0, 30);
  assert.equal(pool, 10);
  hit(1, 25);
  assert.deepEqual([pool, breaks, ...personal], [0, 1, 100, 85]);
  hit(0, 1);
  assert.equal(breaks, 1);
});

test('规则试算 · 多人盾减伤只作用于盾承担的份额', () => {
  const factors = series('B05', '减伤系数');
  const reduction = (n: number, factor: number) => factor / 100 * n / (n + 4);
  for (const factor of factors) {
    const values = [1, 5, 10, 25, 50].map(n => reduction(n, factor));
    assert.ok(values.every((r, i) => r < 1 && (!i || r > values[i - 1])));
  }
  close(reduction(5, factors[2]), 1 / 3);
  close(reduction(25, factors[2]), 15 / 29);
  // 20 shield at 1/3 mitigation pays for 30 of 90 raw damage. 60 reaches life.
  close(90 - 20 / (1 - reduction(5, factors[2])), 60);
});

test('规则试算 · 坍缩的全军节拍与天照对孤立首领的三柱预算', () => {
  const p = series('P01', '概率')[2] / 100;
  close(2 / p, 10);
  close(1 - (1 - p) ** 5, 0.67232);
  const count = series('O02', '成功落柱')[2];
  const first = fixed('O02', '首柱'), next = fixed('O02', '同批后续各');
  close(first + (count - 1) * next, 440);
});

test('规则试算 · 复生窗口、去重、个人冷却与量子队的保护来源', () => {
  const need = series('N05', '所需充能')[0];
  const cooldown = series('N05', '每兵冷却')[0];
  const window = Number(cards.get('N05')!.effect.match(/灵体(\d+)秒/)![1]);
  function revive(events: [number, string][]) {
    const roots = new Set<string>();
    for (const [time, id] of events) {
      if (time >= window) break;
      roots.add(id);
      if (roots.size >= need) return time;
    }
    return null;
  }
  const first: [number, string][] = [[1, 'a'], [1, 'a'], [4, 'b'], [7, 'c'], [13, 'd'], [21, 'e']];
  assert.equal(revive([...first, [29.99, 'f']]), 29.99);
  assert.equal(revive([...first, [30, 'f']]), null);
  const nextEligible = new Map([['templar', cooldown]]);
  assert.ok((nextEligible.get('templar') ?? 0) > 40 && (nextEligible.get('zealot') ?? 0) <= 40);
  const cover = (bodies: ('formal'|'shadow'|'quantum')[]) => bodies.includes('formal');
  assert.equal(cover(['quantum', 'quantum', 'shadow']), false);
  assert.equal(cover(['quantum', 'formal']), true);
});

test('规则试算 · 晋升按每个兵员的独立释放增长，三档与跨阶边界', () => {
  const formula = cards.get('O03')!.parameters.match(/需 (\d+)k\(k\+(\d+)\)/);
  assert.ok(formula);
  const threshold = (rank: number) => Number(formula[1]) * rank * (rank + Number(formula[2]));
  assert.deepEqual([1, 2, 3].map(threshold), [12, 36, 72]);
  const rate = series('O03', '每阶增幅')[1];
  const pulses = new Set(Array.from({length: 10}, () => 'templar:cast1:storm'));
  assert.equal(pulses.size, 1);
  const level = (count: number) => {
    let k = 0;
    while (threshold(k + 1) <= count) k++;
    return k;
  };
  assert.deepEqual([11, 12, 35, 36, 71, 72].map(level), [0, 1, 1, 2, 2, 3]);
  close(level(36) * rate, 16);
  assert.equal(level(threshold(100)), 100);
});
