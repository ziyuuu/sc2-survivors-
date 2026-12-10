import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { SourceCombatEffects } from '../src/render/effects/source-combat-effects';
import type { BattleEffects } from '../src/render/effects/battle-effects';
import { SOURCE_EFFECTS } from '../src/render/effects/source/player';
import { sourceLife } from '../src/render/effects/source/timeline';
import type { SourceEffectRequest } from '../src/render/effects/source/types';
import type { World } from '../src/simulation/world';
import type { VisualEvent } from '../src/simulation/types';

export type ReplayFrame = { tick: number; time: number; age: number; requests: SourceEffectRequest[] };

/** Shares the existing fixed-step replay. The authored muzzle animation is unavailable
 * offline. Event-space anchors stand in for it; the route and its clock are native. */
export function makeRenderWitness(initial: World) {
  const source = new SourceCombatEffects(new THREE.Scene(), new THREE.PerspectiveCamera(),
    { sourceEventIds: new Set<number>() } as BattleEffects);
  const controls = source.player as unknown as {
    requests: Set<string>;
    resources: Map<string, { definition: (typeof SOURCE_EFFECTS)[string] }>;
    play: (request: SourceEffectRequest, ground: unknown, particlesOnly?: boolean) => void;
  };
  for (const definition of Object.values(SOURCE_EFFECTS)) controls.resources.set(definition.id, { definition });
  source.player.ready = true;
  source.resumeAt(initial);
  const frames: ReplayFrame[] = [], models = new Set<string>(), keys = new Map<string, number>();
  let current: ReplayFrame | undefined, total = 0;
  controls.play = (request, _ground, particlesOnly = false) => {
    if (!current) return;
    assert.ok(!controls.requests.has(request.key));
    controls.requests.add(request.key);
    if (request.age < 0 || (!request.loop && request.age > sourceLife(SOURCE_EFFECTS[request.model]))) return;
    let key = keys.get(request.key);
    if (key === undefined) { key = keys.size + 1; keys.set(request.key, key); }
    // Record only cosmetic inputs. Entity/account metadata and live materials are unnecessary.
    const { weaponSurface: _liveMaterial, ...cosmetic } = request;
    current.requests.push(structuredClone({ ...cosmetic, key: String(key),
      ...(particlesOnly ? { projections: false, ribbonIndices: [] } : {}) }));
    models.add(request.model);
    total++;
  };
  return {
    step(world: World, _newEvents?: readonly VisualEvent[]) {
      if (world.stage !== 18 || world.stageElapsed < 16 || world.stageElapsed > 26.001 || world.tick % 2) return;
      current = { tick: world.tick, time: world.time, age: world.stageElapsed, requests: [] };
      frames.push(current);
      source.render(world, e => ({ x: e.x, y: e.y, z: e.z }), () => undefined);
      current = undefined;
    },
    finish() {
      assert.ok(frames.length > 290, 'Expected the 16–26 second stage-18 witness');
      const local = fileURLToPath(new URL('../reports/local/', import.meta.url));
      mkdirSync(local, { recursive: true });
      const dir = mkdtempSync(join(local, 'v22-weapon-requests-'));
      const path = join(dir, 'cosmetic-frames.json');
      writeFileSync(path, JSON.stringify({ terrain: initial.runConfig?.campaignMap, frames }));
      return { path, frames: frames.length, requests: total, models: models.size };
    }
  };
}
