import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {DOOMSDAY_CARD_BY_ID} from '../src/data/terran-doomsday';
import {av} from '../src/simulation/combat/archaeology-state';
import {giantKind} from '../src/simulation/combat/doomsday-orange';
import {mechanicalMember, mechanicalRank} from '../src/simulation/combat/doomsday-roster';
import {expeditionWeaponBonuses, selectWeapon, unitData} from '../src/simulation/combat/expedition-combat';
import {formal} from '../src/simulation/combat/psionic-effects';
import {member, param, rank} from '../src/simulation/combat/psionic-state';
import {trueMember} from '../src/simulation/combat/unity-roster';
import type {Entity} from '../src/simulation/types';
import type {World} from '../src/simulation/world';
import {encounterWaves} from './lib/nine-encounter-combat.mts';
import {branches, nameOf, prepare, seeds} from './lib/nine-encounter-setup.mts';

// Measured medians from reports/qa/six-branch-balance-20261202.md, in the field order below.
const measured = {
 armed: [17752,4278,3288], doomsday: [19241,3295,2258], bio: [33010,2440,2753],
 'zerg-swarm': [13730,2991,3332], 'zerg-evolution': [18108,1745,1875], 'zerg-plague': [15971,1321,1387],
 'protoss-psionic': [18439,2746,2037], 'protoss-unity': [17506,2171,1168], 'protoss-archaeology': [17611,2449,2171],
};
const changed = ['doomsday','zerg-evolution','protoss-psionic','protoss-archaeology'] as const;
type Branch = typeof changed[number];
const fields = ['boss','ground','air'] as const;
type Field = typeof fields[number];
// Scenario assumptions. Contacts include the primary. Follow-up credit discounts lost targets.
// The three time shares are low, central and high sensitivity to the modeled weapon budget.
const scenario = {
 boss: {contacts: 1, followup: .90, time: [.65,.80,.95]},
 ground: {contacts: 3, followup: .28, time: [.35,.60,.80]},
 air: {contacts: 2, followup: .42, time: [.35,.60,.80]},
};

function psionicBonus(w: World, u: Entity, field: Field, raw: number) {
 const melee = u.unitType === 'dark_templar' || u.unitType === 'zealot' || u.attackRange < 2.5;
 const card = melee ? 'W01' : 'W02', quantum = !!u.psi?.quantum;
 if (!quantum && (!formal(u) || !rank(w,card))) return 0;
 const chance = quantum ? 1 : Math.min(1,param(w,card,'chancePct') / 100 * (1 + param(w,'N01','rangeFreqPct') / 100));
 const contacts = scenario[field].contacts;
 const jumps = Math.min(contacts,1 + param(w,quantum ? 'O01' : 'W01','extraJumps'));
 const area = melee ? (1 - .75 ** jumps) / (1 - .75) : contacts;
 const hit = quantum ? 40 : param(w,card,melee ? 'headAPct' : 'splashAPct');
 const power = 1 + param(w,'N01','powerPct') / 100;
 const cleave = quantum && field === 'ground' ? 1 : 0;
 return raw * power * ((1 - chance) * .10 + chance * hit / 100 * area + cleave);
}

function weaponRate(w: World, branch: Branch, field: Field, target: Entity) {
 let total = 0;
 const {contacts,followup} = scenario[field];
 for (const u of w.allies()) {
  if (u.hp <= 0 || u.heldBy) continue;
  selectWeapon(w,u,target);
  if (!w.targetAllowed(u,target) || u.weaponDamage <= 0 || u.attackPeriod <= 0) continue;
  const data = unitData(u), giant = giantKind(u) === 'thor';
  const hits = giant ? 1 : data.attacks;
  if (!hits) continue;
  const {bonuses} = expeditionWeaponBonuses(w,u);
  const bonus = bonuses.reduce((n,b) => n + (target.attributes.includes(b.attribute) ? b.amount : 0),0);
  const raw = u.weaponDamage + bonus;
  const paid = (fraction: number) => Math.max(.5,raw * fraction - target.armor) * hits;
  const outer = data.splash.at(-1)?.fraction ?? 0;
  let round = paid(1) * (1 + (contacts - 1) * outer);
  if (branch === 'doomsday' && mechanicalMember(w,u)) {
   const level = mechanicalRank(w,u,'M-B03');
   const repeats = DOOMSDAY_CARD_BY_ID['M-B03'].params;
   if (level) round += repeats.segments[level-1] * paid(repeats.damage) * followup;
   // The other half of the Gundam cycle is the ground cannon and nuke. Repeats copy only its main volley.
   if (giant && !target.flying) round += paid(1);
  }
  if (branch === 'protoss-psionic') round += psionicBonus(w,u,field,u.weaponDamage * hits);
  if (branch === 'protoss-archaeology' && trueMember(w,u)) round += raw * hits * av(w,'W04','truePct') / 100 * followup;
  total += round / u.attackPeriod;
 }
 return total;
}

function fieldRate(w: World, branch: Branch, field: Field) {
 if (field === 'boss') {
  const boss = w.spawnSpecial('ultralisk','boss',{x:0,z:10},{stage:18,progress:1,density:1});
  assert(boss);
  return weaponRate(w,branch,field,boss);
 }
 const types = [...encounterWaves(w,field).values()].flat();
 let rate = 0, health = 0;
 for (const type of new Set(types)) {
  const target = w.addUnit(type,'zerg',0,14);
  const weight = (target.hp + (target.shield ?? 0)) * types.filter(t => t === type).length;
  rate += weaponRate(w,branch,field,target) * weight;
  health += weight;
 }
 assert(health > 0);
 return rate / health;
}

type Panels = Record<Branch, Record<number, number[]>>;
function snapshot() {
 const panels = {} as Panels;
 for (const branch of changed) {
  panels[branch] = {};
  for (const seed of seeds) {
   const {w} = prepare({branch,seed,points:12,kit:true,alt:false,difficulty:'normal'});
   // O01 supplies these members on contact. Include their fixed weapon and chain in both panel totals.
   if (branch === 'protoss-psionic' && rank(w,'O01')) {
    const highestRank = Math.max(...w.allies().filter(formal).map(u => u.rank));
    const granted = w.allies().filter(u => u.psi?.quantum).length;
    for (let i = granted; i < param(w,'O01','members'); i++) {
     const u = w.addUnit('dark_templar','terran',i,0,highestRank);
     u.temporary = true;
     member(u).quantum = true;
    }
   }
   // Combat refreshes player panels every six frames. Read the chosen chief's active multiplier here.
   for (const u of w.allies()) w.refreshStats(u);
   panels[branch][seed] = fields.map(field => fieldRate(w,branch,field));
   assert.equal(w.tick,0,'projection advanced the battle');
  }
 }
 return panels;
}

function median(values: number[]) {
 const sorted = [...values].sort((a,b) => a-b), mid = Math.floor(sorted.length/2);
 return (sorted[mid] + sorted[Math.floor((sorted.length-1)/2)])/2;
}
function isChanged(branch: keyof typeof measured): branch is Branch {
 return changed.some(b => b === branch);
}
type SustainRows = Awaited<ReturnType<typeof import('./lib/nine-sustain-dps.mts').sustainDps>>;
function sustainRow(branch:keyof SustainRows,rows:SustainRows) {
 const cells=rows[branch].map(([low,central,high])=>`${central} [${low}–${high}]`);
 console.log([nameOf(branch),...cells].join(' | '));
}
function compare(before: Panels, after: Panels, support:SustainRows) {
 for (const branch of branches) {
  if (branch==='zerg-plague' || branch==='protoss-unity') {
   sustainRow(branch,support);
   continue;
  }
  const row = measured[branch].map((base,i) => {
   if (!isChanged(branch)) return String(base);
   const ratios = seeds.map(seed => after[branch][seed][i] / before[branch][seed][i]);
   assert(ratios.every(r => Number.isFinite(r) && r > 0));
   const gain = median(ratios), field = scenario[fields[i]];
   const [low,central,high] = field.time.map(share => 100 * Math.round(base / (1-share+share/gain) / 100));
   return `${central} [${low}–${high}], ×${gain.toFixed(3)}`;
  });
  console.log([nameOf(branch),...row].join(' | '));
 }
}

const [mode,file] = process.argv.slice(2);
if (mode === 'capture' && file) writeFileSync(file,JSON.stringify(snapshot()),{flag:'wx'});
else if (mode === 'support' || mode === 'compare' && file) {
 const {sustainDps}=await import('./lib/nine-sustain-dps.mts');
 const support=sustainDps();
 if (mode==='compare') compare(JSON.parse(readFileSync(file,'utf8')),snapshot(),support);
 else for (const branch of ['zerg-plague','protoss-unity'] as const) sustainRow(branch,support);
} else throw new Error('Use capture <new baseline file>, compare <baseline file>, or support for the plague and unity estimates alone.');
