/** Native gear measurements and R2 design estimates for five ranged Hydralisks. */
import { World } from '../src/simulation/world';
import { HYDRALISK_MELEE } from '../src/data/sc2-units';
import { FlatTerrain } from '../src/simulation/movement/flat-terrain';
import { restoreLife } from '../src/simulation/combat/evolution-combat';
import { swarmNativeRound } from '../src/simulation/combat/zerg-swarm-state';
import { grantEquipment, newEquipmentAccount, validateItem } from '../src/simulation/starship/inventory';
import { equipmentCrit, equipmentRecoveryFactor } from '../src/simulation/starship/runtime';
import { ATTRIBUTE_SLOTS, isOffensiveSlot, type Affix } from '../src/simulation/starship/types';

const loadouts = ['bare', 'purpleOffense', 'purpleDefense', 'purple', 'orange'] as const;
type Loadout = typeof loadouts[number];
const offensive: Affix[] = ['attack', 'crit', 'critDamage', 'range'];
const defensive: Affix[] = ['health', 'defense', 'reduction', 'move'];
const venomChances = [0.50, 0.45, 0.50];

export function equipRoster(w: World, loadout: Loadout) {
  if (loadout === 'bare') return;
  for (const slot of ATTRIBUTE_SLOTS) {
    const attack = isOffensiveSlot(slot);
    if ((loadout === 'purpleOffense' && !attack) || (loadout === 'purpleDefense' && attack)) continue;
    const orange = loadout === 'orange';
    const template = orange ? (attack ? 'set.orange.soldier.5' : 'set.orange.survivor.5') : 'attribute.4';
    const binding = orange && attack ? { direction: 'zerg.evolution' as const } : {};
    const grant = grantEquipment(w.starship.account, { template, slot, race: 'zerg', binding }, 'gear:' + slot, { kind: 'warehouse' });
    if (!grant.ok) throw new Error(grant.error);
    const item = grant.value;
    if (!orange) item.allocation = 2;
    const keys = attack ? offensive : defensive;
    item.affixes = item.affixes.map((_, i) => ({ key: keys[i], score: 150 }));
    if (!validateItem(item)) throw new Error('Invalid equipment fixture for ' + slot);
    const equipped = w.equipItem(item.id, slot);
    if (!equipped.ok) throw new Error(equipped.error);
  }
}

function measure(loadout: Loadout) {
  const w = new World({ race: 'zerg', seed: 1124, waves: false, obstacles: [],
    terrain: new FlatTerrain(), equipmentAccount: newEquipmentAccount(1124) });
  equipRoster(w, loadout);
  if (!w.start()) throw new Error('Could not start the Zerg equipment fixture');
  w.entities.clear();
  w.missions.enabled = w.encounters.enabled = false;
  w.pods = [];
  for (const group of w.expedition.building!.groups) group.enabled = false;
  w.expedition.familySlots = ['hydralisk'];
  w.anchor.x = w.anchor.z = 0;
  const squad = Array.from({ length: 5 }, (_, i) => w.addUnit('hydralisk', 'terran', i - 2, 0, 5));
  const target = w.addUnit('ultralisk', 'zerg', 0, 5, 1);
  target.hp = target.maxHp = 1e8;
  target.stoppedUntil = 60;
  target.moveSpeed = target.weaponDamage = 0;
  w.hash.rebuild(w.entities.values());

  const [member] = squad;
  const hp = member.hp;
  w.hit(member, 200, [], 1, 'zerg', 0.5, 0, target.id);
  const lifeLost = hp - member.hp;
  const recovery = restoreLife(w, member, 20 * equipmentRecoveryFactor(w, member), member);
  member.hp = hp;
  const referenceRound = swarmNativeRound(w, member, 1);
  const crit = equipmentCrit(w, member);
  const rounds = new Map(squad.map(u => [u.id, new Set<number>()]));
  let firstImpact: number | undefined, twelveAt: number | undefined;
  const attackHit = w.attackHit.bind(w);
  w.attackHit = (...args: Parameters<World['attackHit']>) => {
    const [u, victim] = args;
    const before = victim.hp;
    attackHit(...args);
    const hits = rounds.get(u.id);
    if (!hits || victim !== target || args[6] === false || before <= victim.hp) return;
    if (w.edgeDistance(u, target) <= HYDRALISK_MELEE.range) throw new Error('Expected ranged spines');
    if (Math.abs(args[2] - referenceRound) >= 1e-7) throw new Error('Ranged packet differs from Swarm ordinary-round budget');
    firstImpact ??= w.time;
    if (w.time - firstImpact >= 4) return;
    hits.add(u.shotSequence!);
    const expected = [...rounds.values()].reduce((sum, seen) =>
      sum + venomChances.reduce((n, chance) => n + 1 - (1 - chance) ** seen.size, 0), 0);
    if (expected >= 12) twelveAt ??= w.time - firstImpact;
  };
  for (let i = 0; i < 240; i++) w.step();
  if (twelveAt === undefined || [...rounds.values()].some(hits => hits.size === 0)) {
    throw new Error('Insufficient primary hits for ' + loadout);
  }
  const round = (value: number) => Number(value.toFixed(3));
  return { loadout, maxHp: round(member.maxHp), nativePeriod: round(member.attackPeriod),
    ordinaryRound: round(referenceRound), meanCrit: round(1 + crit.chance * (0.75 + crit.damage)),
    lifeLost: round(lifeLost), recovery: round(recovery), secondsFromFirstImpactToTwelve: round(twelveAt),
    leechCapPerSecond: round(0.04 * member.maxHp), barrierOnQualifyingHit: round(0.20 * member.maxHp) };
}

if(process.argv[1]?.replaceAll('\\','/').endsWith('/qa-plague-equipment.mts'))console.table(loadouts.map(measure));
