// Offline only. No game host, browser, fixture files or builds.
// node --import tsx tools/qa-v15-audio-residency-census.mjs <original-web> <compact-web>
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {stripTypeScriptTypes} from 'node:module';
import {audioPreloadBanks} from '../src/app/audio-preload-plan.ts';
import {RunSession} from '../src/app/run-session.ts';
import {stageContentAssets} from '../src/app/stage-content-assets.ts';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map.ts';
import {ENDLESS, ENDLESS_MIX} from '../src/data/endless.ts';
import {readArchive, writeArchive} from '../src/persistence/archive.ts';
import {SOUND_DATA} from '../src/render/effects/audio-source-data.ts';
import {NativeSoundPlayer} from '../src/render/effects/native-sound-player.ts';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition.ts';
import {World} from '../src/simulation/world.ts';

const [originalRoot, compactRoot, ...extra] = process.argv.slice(2);
assert.ok(originalRoot && compactRoot && !extra.length, 'Supply the two formal web roots');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
function release(root) {
  const web = read(path.join(root, 'web-release.json'));
  const manifest = read(path.join(root, web.manifest));
  assert.equal(web.release, manifest.release);
  return {app: web.appBuildId, manifest: web.release, assets: manifest.assets};
}
const main = release(originalRoot), compact = release(compactRoot);
assert.equal(main.app, compact.app);
const audioId = short => 'audio.' + short;
const banked = new Map();
for (const bank of Object.values(SOUND_DATA.banks)) {
  for (const sample of bank.samples) {
    const id = audioId(sample.asset);
    if (!banked.has(id)) banked.set(id, new Set());
    banked.get(id).add(bank.id);
  }
}
const pcmMetadata = new Map(read(new URL('../deploy/runtime/combat-audio.json', import.meta.url)).records
  .map(row => [row.packedSha256, row]));
const pcmCache = new Map();
function pcm48k(id) {
  const row = main.assets[id];
  if (!row) return null;
  if (!pcmCache.has(row.sha256)) {
    const meta = pcmMetadata.get(row.sha256);
    let size = null;
    if (meta) size = Math.ceil(meta.frames * 48000 / meta.sampleRate) * meta.channels * 4;
    else if (row.mime.includes('wav')) {
      assert.match(row.url, /^assets\/[a-f0-9]{64}\.wav$/);
      const fd = fs.openSync(path.join(originalRoot, row.url), 'r'), header = Buffer.alloc(512);
      try { fs.readSync(fd, header, 0, header.length, 0); }
      finally { fs.closeSync(fd); }
      assert.equal(header.toString('ascii', 0, 4), 'RIFF');
      let format;
      for (let at = 12; at + 24 <= header.length;) {
        const name = header.toString('ascii', at, at + 4), length = header.readUInt32LE(at + 4), start = at + 8;
        if (name === 'fmt ') format = {channels: header.readUInt16LE(start + 2), rate: header.readUInt32LE(start + 4),
          block: header.readUInt16LE(start + 12)};
        if (name === 'data' && format) {
          size = Math.ceil(length / format.block * 48000 / format.rate) * format.channels * 4;
          break;
        }
        at = start + length + (length % 2);
      }
    }
    pcmCache.set(row.sha256, size);
  }
  return pcmCache.get(row.sha256);
}
function census(ids, edition, tier, includeTotal = false) {
  const groups = new Map();
  let missing = 0;
  for (const id of ids) {
    const variants = edition.assets[id];
    if (!variants) { missing++; continue; }
    const row = variants.variants?.[tier] ?? variants;
    const keys = groups.get(row.sha256) ?? [];
    keys.push(id);
    groups.set(row.sha256, keys);
  }
  const shared = [...groups.values()].filter(ids => ids.length > 1);
  const upper = shared.reduce((result, ids) => {
    const possible = ids.map(pcm48k);
    if (possible.some(size => size === null)) result.unknownGroups++;
    else result.bytes += Math.max(...possible) * (ids.length - 1);
    return result;
  }, {bytes: 0, unknownGroups: 0});
  const totals = {pcm48kMiB: 0, clipsWithoutPcmEstimate: 0};
  if (includeTotal) for (const id of ids) {
    const bytes = pcm48k(id);
    if (bytes === null) totals.clipsWithoutPcmEstimate++;
    else totals.pcm48kMiB += bytes / 2 ** 20;
  }
  return {ids: ids.size, missing, hashes: groups.size, aliasGroups: shared.length,
    aliasExtra: ids.size - missing - groups.size, duplicatePcm48kMiB: upper.bytes / 2 ** 20,
    unknownGroups: upper.unknownGroups, ...(includeTotal ? totals : {}), examples: shared.slice(0, 3)};
}
const editions = [[main, 'high'], ...['low', 'medium', 'high'].map(tier => [compact, tier])];
const global = editions.map(([edition, tier]) => {
  const ids = new Set(Object.keys(edition.assets).filter(id => id.startsWith('audio.')));
  const banks = new Set([...ids].filter(id => banked.has(id)));
  const all = census(ids, edition, tier);
  return {manifest: edition.manifest, tier, audioIds: ids.size, audioHashes: all.hashes, audioAliasGroups: all.aliasGroups,
    multiBankIds: [...banks].filter(id => banked.get(id).size > 1).length, banked: census(banks, edition, tier)};
});

// Rebuild the same input as the formal route, using only its pure fixture functions.
const driver = fs.readFileSync(new URL('./qa-v15-formal-baseline.mts', import.meta.url), 'utf8');
const from = driver.indexOf('const fixtureIdentity:'), end = driver.indexOf('async function archive(kind:');
assert.ok(from >= 0 && end > from);
const fixtureSource = stripTypeScriptTypes(driver.slice(from, end));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const rebuild = new Function('assert', 'RunSession', 'campaignTerrain', 'chooseCampaignMap', 'writeArchive', 'World',
  'applyPsionic', 'sha', fixtureSource + '\nreturn rebuildFixture;')
  (assert, RunSession, campaignTerrain, chooseCampaignMap, writeArchive, World, applyPsionic, sha);
const player = new NativeSoundPlayer(() => null, () => null, new Map());
function planCensus(snapshot, extraIdentities = []) {
  const {state, config} = snapshot;
  const stage = Math.min(18, state.stage + Number(state.phase === 'reward'));
  const planned = config.contentPlan ? stageContentAssets(config.contentPlan, stage, undefined, state.funShop.levels,
    state.expedition.familySlots, []) : undefined;
  const heroes = [...planned?.heroes ?? [], ...[...state.heroes?.values() ?? []].map(hero => hero.id)];
  const identities = [...state.entities.values(), ...heroes.map(heroId => ({heroId})), ...extraIdentities];
  const {combat, dialogue} = audioPreloadBanks(config.race, stage, identities, !!planned);
  const representative = new Set(['audio.alert', 'audio.sc2.scv.ready',
    ...combat.flatMap(bank => player.previewAssets(bank, false).slice(0, 1)).map(audioId),
    ...dialogue.flatMap(bank => player.previewAssets(bank, true)).map(audioId)]);
  const possible = new Set([...representative, ...[...combat, ...dialogue].flatMap(bank =>
    SOUND_DATA.banks[bank].samples.map(sample => audioId(sample.asset)))]);
  return {stage, combatBanks: combat.length, dialogueBanks: dialogue.length, members: state.entities.size,
    representativeMain: census(representative, main, 'high', true), representativeLow: census(representative, compact, 'low'),
    possibleMain: census(possible, main, 'high'), possibleLow: census(possible, compact, 'low')};
}
const routes = ['endless-paired', 'protoss'].map(kind => {
  const bytes = rebuild(kind), saved = readArchive(bytes.toString()).bundle.run;
  return {kind, sha256: sha(bytes), firstBank: planCensus(saved),
    ...(kind === 'endless-paired' ? {possibleEndlessRoster: planCensus(saved,
      [...Object.keys(ENDLESS_MIX).filter(key => ENDLESS_MIX[key] > 0), ...ENDLESS.bossTypes].map(unitType => ({unitType})))} : {})};
});
console.log(JSON.stringify({app: main.app, global, routes}, null, 2));
