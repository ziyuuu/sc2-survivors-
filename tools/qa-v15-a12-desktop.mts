import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import type {Page} from '@playwright/test';
import {TUNING} from '../src/data/game';
import {readArchive, writeArchive} from '../src/persistence/archive';
import type {Entity, Point} from '../src/simulation/types';
import type {World} from '../src/simulation/world';
import {applyEnemySixBody} from '../src/simulation/zerg-encounters';

type Save = {raw: Buffer; sha256: string; stage: number; tick: number; phase: World['phase']; parties: number};
type Hooks = {
  load: (page: Page, save: Save, label: string) => Promise<unknown>;
  returnToTitle: (page: Page) => Promise<void>;
  record: (row: Record<string, unknown>) => Promise<unknown>;
  capture?: (page: Page) => Promise<unknown>;
};

function stop(w: World, u: Entity) {
  u.stoppedUntil = w.time + 10;
  return u;
}

function dueInfection(w: World, parent: Entity, victim: Entity) {
  victim.hp = 1;
  (victim.zergSix ??= {}).infections = [{
    source: parent.id, generation: parent.bornAt, owner: 'terran',
    applied: w.time, next: w.time + TUNING.step, until: w.time + 6, damage: 4,
  }];
}

/** Use a fresh fixtureWorld('light', 17, 'zerg') with its standard equipment and map. */
export function a12Fixture(w: World) {
  const terrain = w.terrain;
  assert.ok(w.phase === 'battle' && w.starship.enabled && terrain && !w.paused);
  assert.equal(w.expedition.race, 'zerg');
  w.entities.clear();
  w.expedition.zerglingPairs = [];
  w.pods = [];
  w.expedition.ledger = [];
  for (const group of w.expedition.building!.groups) group.enabled = false;
  w.expedition.familySlots = ['infestor'];
  w.expedition.tech['unlock.infestor'] = 1;

  // Keep both attacks within one legal terrain patch, in parallel lanes outside each other's hit radius.
  const lanes = Array.from({length: 24}, (_, n) => {
    const angle = n * Math.PI / 12, dx = Math.cos(angle), dz = Math.sin(angle);
    const point = (forward: number, side: number): Point => ({
      x: w.anchor.x + forward * dx - side * dz, z: w.anchor.z + forward * dz + side * dx,
    });
    return {
      parent: point(-2, 0), host: point(0, -3.8), lurker: point(0, 3.8),
      hostTarget: point(3.3, -3.8), line: [2.5, 3.85, 5.2, 6.55, 7.9].map(d => point(d, 3.8)),
      retreat: {x: -dx, z: -dz},
    };
  }).find(lane => [lane.parent, lane.host, lane.lurker, lane.hostTarget, ...lane.line]
    .every(p => terrain.canOccupy(p, .9)) &&
    terrain.lineOfFire(lane.host, lane.hostTarget) &&
    lane.line.every(p => terrain.lineOfFire(lane.lurker, p)));
  assert.ok(lanes, 'Legal parallel lanes for the A12 import fixture');

  const parent = stop(w, w.addFamilyMember('infestor', lanes.parent, 1));
  parent.zergSix = {ready: w.time + 10};
  const hostOriginal = w.addUnit('swarm_host', 'zerg', lanes.host.x, lanes.host.z);
  applyEnemySixBody(w, hostOriginal, {stage: w.stage, progress: 0, density: 1});
  const lurkerOriginal = w.spawnSpecial('lurker', 'elite', lanes.lurker);
  assert.ok(lurkerOriginal && lurkerOriginal.nativeMode === 'lurker_burrowed' && lurkerOriginal.moveSpeed === 0);
  const originals = [hostOriginal, lurkerOriginal];
  for (const original of originals) dueInfection(w, parent, original);
  w.step();
  const converted = (original: Entity) => w.allies().find(u =>
    u.zergSix?.temp?.kind === 'converted' && u.zergSix.temp.original === original.id &&
    u.zergSix.temp.parent === parent.id);
  const host = converted(hostOriginal), lurker = converted(lurkerOriginal);
  assert.ok(host && lurker && originals.every(u => u.hp === 0 && u.deadAt === w.time));
  assert.equal(w.stats.kills, 2);

  const enemy = (p: Point) => {
    const body = stop(w, w.addUnit('roach', 'zerg', p.x, p.z));
    body.hp = body.maxHp = 1_000;
    return body;
  };
  const hostTarget = enemy(lanes.hostTarget), line = lanes.line.map(enemy);
  host.moveSpeed = 0;
  w.rebuildCombatIndex();
  assert.ok(w.canFireAt(lurker, line[0]), 'The first spine target is legal');
  w.fire(lurker, line[0]);
  // Silence a second shot until the probe is over, while allowing normal movement.
  lurker.weaponCooldown = 10;
  lurker.nextShotAt = w.time + 10;
  assert.equal(host.shotSequence ?? 0, 0, 'The first Host shot belongs to the browser continuation');
  const area = w.expedition.weaponAreas.find(row => row.source === lurker.id);
  assert.ok(area && area.controlledSpine?.credit === parent.id && area.owner === 'terran');
  assert.equal(area.nextIndex, 0);
  assert.deepEqual(area.hits, []);

  const run = w.captureRun();
  const raw = Buffer.from(writeArchive({
    profile: w.permanentProfile.exportJSON(), equipment: w.starship.account, run,
  }, 1796609000120));
  const decoded = readArchive(raw.toString()).bundle.run;
  assert.ok(decoded);
  w.restoreRun(decoded, true);
  const save = {
    raw, sha256: createHash('sha256').update(raw).digest('hex'), stage: w.stage,
    tick: w.tick, phase: w.phase, parties: w.entities.size,
  };
  const actors = originals.map(original => ({original: original.id, controlled: converted(original)!.id}));
  const expected = {
    tick: w.tick, host: host.id, lurker: lurker.id, parent: parent.id, area: area.id,
    segments: area.points.length, hostTarget: hostTarget.id, line: line.map(u => u.id),
    actors, startingHp: hostTarget.hp, retreat: lanes.retreat,
  };
  return {save, expected};
}

async function retreatLurker(page: Page, actor: number, retreat: Point) {
  const order = await page.evaluate(({actor, retreat}) => {
    const {qaWorld: world, qaView: view} = window as any;
    const rect = view.canvas.getBoundingClientRect(), unit = world.entities.get(actor);
    const anchor = {x: world.anchor.x, z: world.anchor.z};
    const body = {x: unit.x, z: unit.z};
    for (const distance of [5, 4, 3]) {
      const point = {x: anchor.x + retreat.x * distance, z: anchor.z + retreat.z * distance};
      if (!world.terrain?.walkLine(anchor, point, .8)) continue;
      const screen = view.screen(point), x = rect.left + screen.x, y = rect.top + screen.y;
      if (document.elementFromPoint(x, y) !== view.canvas) continue;
      const picked = view.pickMove(x, y)?.point;
      if (picked && Math.hypot(picked.x - point.x, picked.z - point.z) < .25)
        return {x, y, anchor, body, point: {x: picked.x, z: picked.z}, speed: unit.moveSpeed, tick: world.tick};
    }
    return null;
  }, {actor, retreat});
  assert.ok(order && order.speed > 0, 'The controlled Lurker has movement speed and a visible retreat point');
  await page.mouse.click(order.x, order.y, {button: 'right'});
  await page.waitForFunction(point => {
    const active = (window as any).qaWorld.order;
    return active?.kind === 'move' && Math.hypot(active.point.x - point.x, active.point.z - point.z) < .25;
  }, order.point, {timeout: 6_000, polling: 40});
  const sample = await page.waitForFunction(({actor, retreat, order}) => {
    const {qaWorld: world} = window as any;
    const unit = world.entities.get(actor);
    const progress = (now: Point, from: Point) => (now.x - from.x) * retreat.x + (now.z - from.z) * retreat.z;
    const anchorAdvance = progress(world.anchor, order.anchor), lurkerAdvance = unit ? progress(unit, order.body) : 0;
    if (anchorAdvance > 1 && lurkerAdvance > .35 || world.tick >= order.tick + 100 || !unit?.hp) {
      return {anchorAdvance, lurkerAdvance, tick: world.tick, hp: unit?.hp ?? 0};
    }
    return false;
  }, {actor, retreat, order}, {timeout: 12_000, polling: 50});
  const result = await sample.jsonValue();
  await sample.dispose();
  assert.ok(result && result.anchorAdvance > 1 && result.lurkerAdvance > .35 && result.hp === 1, JSON.stringify(result));
  return {input: 'mouse-right', speed: order.speed, ...result};
}

/** Read from the bound formal page and operate its real file-import, resume and title controls. */
export async function runA12Desktop(page: Page, w: World, hooks: Hooks) {
  const {save, expected} = a12Fixture(w);
  assert.equal(await page.evaluate(() => (window as any).qaWorld.phase), 'menu');
  let loaded = false;
  try {
    await hooks.load(page, save, 'a12-controlled-import');
    loaded = true;
    const resumed = await page.evaluate(expected => {
      const {qaWorld: world} = window as any;
      const area = world.expedition.weaponAreas.find((row: any) => row.id === expected.area);
      return {
        tick: world.tick, paused: world.paused, nextIndex: area?.nextIndex, savedCredit: area?.controlledSpine?.credit,
        approvedActors: expected.actors.every(({original, controlled}) => {
          const body = world.entities.get(controlled), dead = world.entities.get(original);
          return body?.hp === 1 && body.owner === 'terran' && dead?.hp === 0 &&
            body.zergSix?.temp?.original === original && body.zergSix.temp.parent === expected.parent;
        }),
      };
    }, expected);
    assert.deepEqual(resumed, {
      tick: expected.tick, paused: true, nextIndex: 0, savedCredit: expected.parent, approvedActors: true,
    });
    await page.locator('.pause-actions [data-action=pause]:visible:enabled').first().click();
    await page.waitForFunction(expected => {
      const {qaWorld: world} = window as any;
      const complete = !world.expedition.weaponAreas.some((row: any) => row.id === expected.area);
      const firstHost = world.visualEvents.some((event: any) =>
        event.kind === 'attack' && event.entityId === expected.host && event.targetId === expected.hostTarget);
      return complete && firstHost || world.tick >= expected.tick + 240 || world.phase !== 'battle';
    }, expected, {timeout: 45_000, polling: 80});
    const result = await page.evaluate(expected => {
      const {qaWorld: world} = window as any;
      const events = world.visualEvents as Array<{
        kind: string; entityId: number; targetId?: number; castId?: number; hitSourceId?: number; time: number;
      }>;
      const segments = events.filter(e =>
        e.kind === 'weapon-area' && e.entityId === expected.lurker && e.castId === expected.area);
      const segmentTimes = new Set(segments.map(e => e.time));
      const spineHits = events.filter(e =>
        e.kind === 'hit' && expected.line.includes(e.entityId) && segmentTimes.has(e.time));
      const host = events.find(e => e.kind === 'attack' && e.entityId === expected.host);
      const hostVictim = world.entities.get(expected.hostTarget);
      const hostHit = events.find(e => e.kind === 'hit' && e.entityId === expected.hostTarget && e.time === host?.time);
      return {
        phase: world.phase, endTick: world.tick, actualSegments: segments.length,
        hostTarget: host?.targetId ?? null, hostCredit: hostHit?.hitSourceId ?? null,
        hostDamage: expected.startingHp - (hostVictim?.hp ?? expected.startingHp), hostTargetFlying: hostVictim?.flying,
        spineTargets: spineHits.map(hit => hit.entityId), spineCredit: spineHits.map(hit => hit.hitSourceId),
        normalKills: world.stats.kills,
      };
    }, expected);
    await hooks.record({label: 'a12-controlled-weapons', fixture: save.sha256, resumed, ...result});
    await hooks.capture?.(page);
    assert.equal(result.phase, 'battle');
    assert.equal(result.actualSegments, expected.segments);
    assert.equal(result.hostTarget, expected.hostTarget);
    assert.equal(result.hostCredit, expected.parent);
    assert.equal(result.hostTargetFlying, false);
    assert.ok(result.hostDamage > 0, 'Automatic Host shot must damage the designated ground enemy');
    assert.ok(result.spineTargets.length >= 2 && result.spineTargets.length <= 4, JSON.stringify(result));
    assert.equal(new Set(result.spineTargets).size, result.spineTargets.length);
    assert.ok(result.spineCredit.every(id => id === expected.parent));
    assert.equal(result.normalKills, 2);
    const retreat = await retreatLurker(page, expected.lurker, expected.retreat);
    await hooks.record({label: 'a12-controlled-lurker-retreat', fixture: save.sha256, ...retreat});
    return {...result, retreat};
  } finally {
    if (loaded) await hooks.returnToTitle(page);
  }
}
