import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import path from 'node:path';
import {audioPreloadBanks} from '../src/app/audio-preload-plan';
import {RunSession} from '../src/app/run-session';
import {stageContentAssets} from '../src/app/stage-content-assets';
import {campaignTerrain, chooseCampaignMap} from '../src/data/campaign-map';
import {readArchive, writeArchive} from '../src/persistence/archive';
import {applyPsionic} from '../src/simulation/progression/psionic-acquisition';
import {World} from '../src/simulation/world';
import {SOUND_DATA} from '../src/render/effects/audio-source-data';
import {NativeSoundPlayer} from '../src/render/effects/native-sound-player';
import type {HttpAssetManifest, HttpAssetRecord} from '../src/assets/http-store';

const [mainRoot, compactRoot] = process.argv.slice(2);
assert.ok(mainRoot && compactRoot && process.argv.length === 4,
 'Usage: qa-v15-flagship-residency-census.mts <frozen original web> <frozen compact web>');

const json = async (file: string) => JSON.parse(await readFile(file, 'utf8'));
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const mib = (bytes: number) => +(bytes / 1048576).toFixed(2);
async function verifiedManifest(root: string, edition: 'main' | 'compact') {
 const release = await json(path.join(root, 'web-release.json'));
 assert.equal(release.appBuildId, '3dc90c9100d6193e1a2bce92d161ec2e882c9d1c6a5603b9441685842a220aa0');
 assert.equal(release.runSchema, 32);
 assert.equal(Boolean(release.packedWorker), edition === 'compact');
 const input = await readFile(path.join(root, release.manifest));
 const manifest = JSON.parse(input.toString()) as HttpAssetManifest;
 assert.equal(manifest.release, release.release);
 return {manifest, app: release.appBuildId, manifestFileSha256: sha(input)};
}

const driver = await readFile(new URL('./qa-v15-formal-baseline.mts', import.meta.url), 'utf8');
const start = driver.indexOf('const fixtureIdentity:'), end = driver.indexOf('async function archive(kind:');
assert.ok(start >= 0 && end > start);
const rebuild = new Function('assert', 'RunSession', 'campaignTerrain', 'chooseCampaignMap', 'writeArchive', 'World',
 'applyPsionic', 'sha', stripTypeScriptTypes(driver.slice(start, end)) + '\nreturn rebuildFixture;')
 (assert, RunSession, campaignTerrain, chooseCampaignMap, writeArchive, World, applyPsionic, sha) as (kind: string) => Buffer;
const audio = new NativeSoundPlayer(() => null, () => {throw Error('No offline audio output');}, new Map());
function representative(kind: string) {
 const raw = rebuild(kind);
 const snapshot = readArchive(raw.toString()).bundle.run!;
 const {state, config} = snapshot;
 const stage = Math.min(18, state.stage + Number(state.phase === 'reward'));
 const plan = config.contentPlan ? stageContentAssets(config.contentPlan, stage, undefined, state.funShop.levels,
  state.expedition.familySlots, []) : undefined;
 const identities = [...state.entities.values(), ...[...plan?.heroes ?? [], ...[...state.heroes?.values() ?? []].map(hero => hero.id)]
  .map(heroId => ({heroId}))];
 const banks = audioPreloadBanks(config.race, stage, identities, !!plan);
 const samples = new Set(['alert', 'sc2.scv.ready', ...banks.combat.flatMap(bank => audio.previewAssets(bank, false).slice(0, 1)),
  ...banks.dialogue.flatMap(bank => audio.previewAssets(bank, true))].map(id => 'audio.' + id));
 const allBankSources = new Set([...samples, ...[...banks.combat, ...banks.dialogue].flatMap(bank =>
  SOUND_DATA.banks[bank].samples.map(sample => 'audio.' + sample.asset))]);
 return {kind, fixture: sha(raw), stage, samples, allBankSources};
}

function audioBytes(manifest: HttpAssetManifest, ids: Set<string>) {
 const prefix = 'audio.sc2.source.';
 const source = ([id, row]: [string, HttpAssetRecord]) => id.startsWith(prefix) && row.mime.startsWith('audio/');
 const entries = Object.entries(manifest.assets);
 const eligibleHashes = new Map<string, HttpAssetRecord>(), incompatible = new Set<string>();
 for (const [id, row] of entries) {
  if (ids.has(id) && source([id, row]) && !row.variants) eligibleHashes.set(row.sha256, row);
  else incompatible.add(row.sha256);
  for (const variant of Object.values(row.variants ?? {})) if (variant) incompatible.add(variant.sha256);
 }
 const safe = [...eligibleHashes].filter(([hash]) => !incompatible.has(hash)).map(([, row]) => row);
 return {sourceIds: [...ids].filter(id => id.startsWith(prefix)).length,
  sourceFiles: safe.length, encodedMiB: mib(safe.reduce((sum, row) => sum + row.bytes, 0)),
  wavMiB: mib(safe.filter(row => row.mime === 'audio/wav').reduce((sum, row) => sum + row.bytes, 0))};
}

const manifests = await Promise.all([verifiedManifest(mainRoot, 'main'), verifiedManifest(compactRoot, 'compact')]);
const samples = ['heavy', 'endless-paired'].map(representative);
const catalog = JSON.parse(await readFile(new URL('../src/render/effects/source/catalog.json', import.meta.url), 'utf8')) as
 Record<string, {glbId?: string; displacementGlb?: {id: string}; bones: unknown[]; particles: unknown[]; ribbons: unknown[]; projections: unknown[]}>;
const effects = Object.values(catalog);
const effectModels = new Set(effects.flatMap(d => [d.glbId, d.displacementGlb?.id].filter(id => id !== undefined)));
const poseBones = effects.filter(d => d.particles.length || d.ribbons.length || d.projections.length)
 .reduce((count, d) => count + d.bones.length, 0);
const modelIds = ['model.barracks', 'model.barracks.death', 'model.hatchery.death'];
console.log(JSON.stringify({
 effects: {definitions: effects.length, modelFiles: effectModels.size, poseMatrixNumericCeilingMiB: mib(poseBones * 512 * 16 * 8)},
 releases: manifests.map(({manifest, ...identity}) => ({
  ...identity, release: manifest.release,
  allNativeInputs: audioBytes(manifest, new Set(Object.keys(manifest.assets))),
  fixtures: samples.map(({samples, allBankSources, ...input}) => ({
   ...input, preparedIds: samples.size, representative: audioBytes(manifest, samples), bankUpper: audioBytes(manifest, allBankSources),
  })),
  sourceEffectGlbMiB: mib([...effectModels].reduce((sum, id) => sum + manifest.assets[id!].bytes, 0)),
  terranAndHiveTemplateGlbMiB: mib(modelIds.reduce((sum, id) => sum + manifest.assets[id].bytes, 0)),
 })),
}, null, 2));
