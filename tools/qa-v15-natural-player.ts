import type {FamilyId} from '../src/data/races';
import {isZergSixFamily} from '../src/data/zerg-six';
import type {World} from '../src/simulation/world';
import type {AssetReadinessCoordinator} from '../src/app/asset-readiness';
import {hasCombatPotential} from '../src/simulation/combat/combat-presence';
import {buildCardBranch, buildCardRank, type BuildCardId} from '../src/simulation/progression/build-progress';
import type {ExpeditionReward} from '../src/simulation/progression/expedition-drafts';
import {pendingBuildChoice} from '../src/simulation/combat/armed-support';
import {chooseTutorial} from '../src/simulation/tutorial/runtime';
import {markSpecialReady, quitSpecialStage} from '../src/simulation/special-stages/runtime';
import {collectSpecialRewards} from '../src/simulation/special-stages/rewards';
import {BUILDS, createCampaignController} from './qa-campaign-controller';

const wanted: FamilyId[] = ['marine', 'reaper', 'marauder', 'tank', 'viking'];
const crossing = [[-12, 42], [-12, 20], [0, 20], [0, 10], [-12, 10], [-12, -10],
 [0, -10], [0, -20], [-12, -20], [-12, -42], [0, -42], [0, -50]];

// Browser adapter for the seed-7 study. The release's driver keeps its own
// fixed-step clock. The final intermission action remains the release button.
export function createNaturalPlayer(w: World, preferredCards: readonly BuildCardId[], offline: boolean) {
 let steps = 0, crossingId = '', waypoint = 0;
 const chooseNodes = () => {
  let node = pendingBuildChoice(w);
  while (node) {
   const {id, offers} = node;
   if (!offers.some(card => w.claimBuildChoice(id, w.expedition.shopRevision, card, [...w.heroes.keys()][0]))) {
    throw Error('Unclaimable bio node ' + offers.join('/'));
   }
   node = pendingBuildChoice(w);
  }
 };
 const score = (reward: ExpeditionReward) => {
  const effect = reward.expeditionEffect;
  if ('cardId' in effect) {
   const id = effect.cardId as BuildCardId;
   if (buildCardBranch(id) !== 'bio') return -1;
   const i = preferredCards.indexOf(id);
   return (i < 0 ? 250 : 350 - i) - (buildCardRank(w.expedition, id) > 0 ? 70 : 0);
  }
  return ({resource: 500, hero: 220, elite: 110} as Record<string, number>)[effect.kind] ?? 20;
 };
 const build = BUILDS.find(candidate => candidate.id === 'siege')!;
 const control = createCampaignController(w, build, undefined, {advanceIntermission: false, shop(_world, decide) {
  for (let shelf = 0; shelf < 3; shelf++) {
   for (const r of [...w.rewards as ExpeditionReward[]].sort((a, b) => score(b) - score(a))) {
    if (score(r) < 0 || !w.canChooseReward(r)) continue;
    const e = r.expeditionEffect;
    const elite = e.kind === 'elite' ? w.eliteVariants(e.family)[0]?.id : undefined;
    if (!w.purchaseShopOffer(w.draftWindowKey, r.offerId, w.expedition.shopRevision, elite)) continue;
    if (w.expedition.pendingShopSupply) {
     const retire = [...w.expedition.familySlots].filter(f => !wanted.includes(f))
      .sort((a, b) => w.familySeatCount(a) - w.familySeatCount(b))[0];
     if (e.kind === 'supply' && wanted.includes(e.family) && retire) {
      if (!w.confirmShopSupply(retire)) throw Error('Unclaimable bio supply');
     } else w.cancelShopSupply();
    }
    chooseNodes();
    decide();
   }
   if (shelf === 2 || w.wallet.minerals < w.rerollCost() + 90 || !w.refreshOffers()) break;
  }
 }});
 const decisions = () => {
  const special = w.specialStages.active;
  // Browser challenges wait for bootstrap and use the real loot/return HUD.
  if (!offline && special && special.phase !== 'active') return special;
  control.decisions();
  chooseNodes();
  if (w.starship.account.tutorial?.status === 'invited') chooseTutorial(w, false);
  const loot = w.expedition.pendingTalentLoot;
  if (loot && !loot.offers.some(r => w.claimTalentLoot(loot.receipt, r.offerId,
   r.expeditionEffect.kind === 'elite' ? w.eliteVariants(r.expeditionEffect.family)[0]?.id : undefined))) {
   throw Error('Unclaimable talent loot');
  }
  if (offline && special && special.phase !== 'active') {
   if (special.result) {
    if (special.kind === 'crossing' && w.time >= 600) collectSpecialRewards(w);
    quitSpecialStage(w);
   } else markSpecialReady(w);
  }
  return special;
 };
 return {
  configure: control.configure,
  decisions,
  intermission() {decisions(); control.intermission();},
  beforeStep() {
   const special = decisions();
   if (w.phase !== 'battle' || steps++ % 15 !== 0) return;
   if (w.time < 600 || special?.kind !== 'crossing' || special.phase !== 'active') {
    control.think();
    return;
   }
   if (crossingId !== special.id) {crossingId = special.id; waypoint = 0;}
   while (waypoint < crossing.length - 1 && Math.hypot(w.anchor.x - crossing[waypoint][0], w.anchor.z - crossing[waypoint][1]) < 1) waypoint++;
   const [x, z] = crossing[waypoint];
   if (!w.order || w.order.point.x !== x || w.order.point.z !== z) w.issueMove({x, z});
  },
 };
}

export function installNaturalDriver(w: World, preferredCards: readonly BuildCardId[], ready: () => boolean, seed: number, offline = false) {
 if (w.phase !== 'menu') throw Error('The natural route must start at the title');
 const originalStart = w.start, originalStep = w.step;
 let player: ReturnType<typeof createNaturalPlayer> | undefined;
 let stage15Player: ReturnType<typeof createNaturalPlayer> | undefined;
 const currentPlayer = () => w.stage === 15 && w.phase === 'battle' && stage15Player ? stage15Player : player;
 const stages: {stage: number; tick: number; time: number; shots: number; living: number;
  heroes: {id: string; rank: number}[]; families: FamilyId[]; branch?: string}[] = [];
 const observe = () => {
  if (player && w.phase === 'battle' && stages.at(-1)?.stage !== w.stage) {
   stages.push({stage: w.stage, tick: w.tick, time: w.time, shots: w.stats.shots,
    living: w.allies().length, heroes: [...w.heroes].map(([id, hero]) => ({id, rank: hero.rank})),
    families: [...w.expedition.familySlots], branch: w.expedition.build?.main});
  }
 };
 w.start = (...args) => {
  if (!w.setDevelopmentTarget('unlock.marauder')) throw Error('Opening development target was refused');
  const started = originalStart.apply(w, args);
  if (started) {
   if (w.stage !== 1 || w.tick !== 0 || w.runConfig?.seed !== seed || w.runConfig.contentPlan?.seed !== seed) {
    throw Error('The game did not start the planned natural route');
   }
    stage15Player = undefined;
   player = createNaturalPlayer(w, preferredCards, offline);
   player.configure();
   observe();
  }
  return started;
 };
 w.step = (...args) => {
  const input = currentPlayer();
  if (input && ready() && w.phase === 'battle' && !w.paused) input.beforeStep();
  return originalStep.apply(w, args);
 };
 w.listeners.add(observe);
 return {
  prepareStage15() {
   if (w.stage !== 14 || w.phase !== 'reward' || w.rewardRound !== 'random' || !player || offline || stage15Player) {
    throw Error('The stage-15 comparison requires the finalized stage-14 browser shop');
   }
   stage15Player = createNaturalPlayer(w, preferredCards, false);
  },
  // The host clicks the formal intermission button after this returns 'skip'.
  poll() {
   if (!player || !ready()) return;
   if (w.phase === 'reward') {player.intermission(); return 'skip';}
   if (w.phase === 'battle' && !w.paused && w.requiresPlayerDecision) currentPlayer()?.decisions();
  },
  report() {
   return {phase: w.phase, stage: w.stage, tick: w.tick, time: w.time, stages: [...stages],
    branch: w.expedition.build?.main, orange: w.expedition.build?.orange,
    bossKilled: w.campaign18Runtime?.finalBossKilled ?? false, hiveHP: w.hive?.hp ?? null,
    fighters: w.allies().filter(u => hasCombatPotential(w, u)).length};
  },
  dispose() {w.start = originalStart; w.step = originalStep; w.listeners.delete(observe);},
 };
}

/** Start a fresh copy of the same tactics after the last stage-16 shop choices.
 * Both arms start the controller at the same real reward boundary. */
export function installNaturalCheckpointDriver(w: World, cards: readonly BuildCardId[], ready: () => boolean) {
 if (w.stage !== 16 || w.phase !== 'reward' || w.rewardRound !== 'random') {
  throw Error('Expected the final stage-16 intermission');
 }
 const player = createNaturalPlayer(w, cards, false), step = w.step;
 w.step = (...args) => {
  if (w.stage === 17 && w.phase === 'battle' && !w.paused && ready()) player.beforeStep();
  return step.apply(w, args);
 };
 return {
  poll() {
   if (w.stage === 17 && w.phase === 'battle' && !w.paused && w.requiresPlayerDecision && ready()) player.decisions();
  },
  dispose() {w.step = step;},
 };
}

type BirthSeen = {group: 'normal-six' | 'experience'; type: string; origin?: string; count: number;
 first: {id: number; tick: number; stageSeconds: number; endlessSeconds: number; alive: boolean; plannedStage?: number; plannedRound?: number}};
type EnemyObservation = {stage: number; round: number; firstTick: number; lastTick: number; firstTime: number;
 lastTime: number; polls: number; scans: number; enteredAtFirst: number[]; enteredAtLast: number[]; seen: Record<string, BirthSeen>};

export function observeNaturalEnemies(w: World) {
 const seenIds = new Set<number>();
 const groups = new Map<string, EnemyObservation>();
 let lastKey = '', scannedNormal = -1, scannedExperience = -1;
 return {
  sample() {
   const counters = w.expedition.zergEncounters?.counters;
   if (!counters || !w.runId || w.phase === 'menu' || w.specialStages.active) return;
   const stage = w.stage, round = w.endless?.round ?? 0;
   const key = `${stage}:${round}`, normalEntered = counters.mother.entered, experienceEntered = counters.experience.entered;
   let range = groups.get(key);
   if (!range) {
    range = {stage, round, firstTick: w.tick, lastTick: w.tick, firstTime: w.time, lastTime: w.time, polls: 0, scans: 0,
     enteredAtFirst: [normalEntered, experienceEntered], enteredAtLast: [normalEntered, experienceEntered], seen: {}};
    groups.set(key, range);
   }
   range.polls++;
   range.lastTick = w.tick;
   range.lastTime = w.time;
   range.enteredAtLast = [normalEntered, experienceEntered];
   if (lastKey === key && scannedNormal === normalEntered && scannedExperience === experienceEntered) return;
   lastKey = key;
   scannedNormal = normalEntered;
   scannedExperience = experienceEntered;
   range.scans++;
   for (const unit of w.entities.values()) {
    if (unit.owner !== 'zerg' || seenIds.has(unit.id)) continue;
    const experience = unit.experience?.encounterClass === 'experience' ? unit.experience : undefined;
    const normalSix = unit.enemyOrigin === 'regular' && unit.enemySix && !unit.zergSix?.temp && isZergSixFamily(unit.unitType);
    if (!experience && !normalSix) continue;
    seenIds.add(unit.id);
    const group = experience ? 'experience' : 'normal-six';
    const origin = experience?.origin;
    const id = [group, origin, unit.unitType].join('/');
    const seen = range.seen[id] ??= {group, type: unit.unitType, origin, count: 0,
     first: {id: unit.id, tick: w.tick, stageSeconds: w.stageElapsed, endlessSeconds: w.endlessElapsed, alive: unit.hp > 0,
      plannedStage: unit.enemySpawn?.stage, plannedRound: unit.enemySpawn?.endlessRound}};
    seen.count++;
   }
  },
  report() {return [...groups.values()];},
 };
}

type TimingMode = 'playable' | 'hidden' | 'loading' | 'confirmation' | 'pause' | 'choice' | 'intermission' | 'special' | 'qa-capture';
type IntervalGroup = {stage: number; round: number; buckets?: Uint32Array; samples: number;
 maxMs: number; over50: number; over100: number; wallMs: Partial<Record<TimingMode, number>>};
type Transition = {trigger: string; gate: 'new' | 'reinforcement' | 'endless'; fromStage: number; fromRound: number; toStage: number; toRound: number;
 startTick: number; at: number; opening?: BattleOpening; prepareAt?: number; readyAt?: number; readySource?: string;
 confirmAt?: number; playableAt?: number; firstAdvanceAt?: number; firstAdvanceTick?: number; supersededAt?: number};
type OpeningEvent = {at:number;tick:number;serial:number;source:number;target:number|null};
type BattleOpening = {serial:number; scannedSerial:number; through:number; frames:number[];
 firstShot?:OpeningEvent;firstHit?:OpeningEvent;firstHeavy?:{at:number;tick:number;model:string;serial:number}};
type TimingView = {assetsPending:number;displayedFrame?:{calls:number};sourceCombatEffects?:{
 sourceScene:{visible:boolean};player:{requests:Set<string>;modelCounts:Map<string,
 {meshes:number;particles:number;ribbons:number;projections:number}>}}};
const openingHeavyModels=['SiegeTankAttackImpact','SiegeTankSiegedAttackImpact','GhostNukeExplode',
 'RavagerCorrosiveBileImpact','LurkerAttackSpikeEx2','BanelingDeath','BattlecruiserAirAttackImpact'];

/** Frame timestamps are rAF intervals. Readiness timestamps use the page wall clock. */
export function installNaturalTiming(w: World, readiness: AssetReadinessCoordinator, view: TimingView, captureOpenings=false) {
 const limit = 2000;
 const dialog = document.getElementById('player-services-dialog') as HTMLDialogElement | null;
 const groups = new Map<string, IntervalGroup>(), transitions: Transition[] = [];
 let group: IntervalGroup | undefined, mode: TimingMode | undefined;
 let pending: Transition | undefined, previousFrame: number | undefined, lastWall: number | undefined;
 let openingTransition:Transition|undefined, openingProbeMs=0, openingProbeCalls=0;
 let rAF = 0, capture = false, active = true;
 const elapsed = (at: number) => lastWall === undefined ? 0 : Math.max(0, at - lastWall);
 const round = () => w.endless?.round ?? 0;

 function observe(at: number) {
  if (!active || (!transitions.length && !w.runId)) return;
  if (group && mode) group.wallMs[mode] = (group.wallMs[mode] ?? 0) + elapsed(at);
  lastWall = at;
  const stage = w.stage, currentRound = round();
  const changedGroup = group?.stage !== stage || group?.round !== currentRound;
  if (changedGroup) {
   const key = `${stage}:${currentRound}`;
   group = groups.get(key);
   if (!group) {
    group = {stage, round: currentRound, samples: 0, maxMs: 0, over50: 0, over100: 0, wallMs: {}};
    groups.set(key, group);
   }
  }
  const state = readiness.state, special = w.specialStages.active;
  const blocked: TimingMode = document.hidden ? 'hidden'
   : state.kind && state.kind !== 'reinforcement' && state.phase === 'ready' ? 'confirmation'
   : state.kind || view.assetsPending || special?.phase === 'loading' ? 'loading'
   : (w.phase === 'battle' && (w.paused || w.interfacePaused)) || dialog?.open ? 'pause'
   : w.requiresPlayerDecision || (w.phase === 'reward' && pendingBuildChoice(w)) ? 'choice'
   : special ? 'special' : w.phase !== 'battle' ? 'intermission' : capture ? 'qa-capture' : 'playable';
  if (changedGroup || mode !== blocked) previousFrame = undefined;
  mode = blocked;

  if (!pending || document.hidden) return;
  if (state.kind === pending.gate && state.phase === 'ready' && pending.readyAt === undefined) {
   pending.readyAt = at;
   pending.readySource = state.kind === 'reinforcement' ? 'resources-ready-auto' : 'confirmation-ready';
  }
  if (w.phase !== 'battle' || stage !== pending.toStage || currentRound !== pending.toRound) return;
  if (mode === 'playable' || mode === 'qa-capture') {
   pending.playableAt ??= at;
   if (pending.readyAt === undefined) {
    pending.readyAt = at;
    pending.readySource = 'first-playable-after-auto-commit';
   }
  }
  if (!state.kind && w.tick > pending.startTick && pending.firstAdvanceAt === undefined) {
   pending.firstAdvanceAt = at;
   pending.firstAdvanceTick = w.tick;
  }
  if (pending.firstAdvanceAt !== undefined && pending.playableAt !== undefined) pending = undefined;
 }

 function sampleOpening(stamp:number,previous:number|undefined) {
  const t=openingTransition,o=t?.opening;
  if(!t||!o||t.firstAdvanceAt===undefined||t.toStage!==w.stage||t.toRound!==round()||
   mode!=='playable'||w.stageElapsed>42)return;
  const started=performance.now();
  try{
   o.through=w.stageElapsed;
   if(previous!==undefined&&previous<=t.firstAdvanceAt+10000&&stamp>previous)o.frames.push(stamp-previous);
   if(w.visualSerial>o.scannedSerial){
    let index=w.visualEvents.length-1;
    while(index>=0&&w.visualEvents[index].serial>o.scannedSerial)index--;
    for(let cursor=index+1;cursor<w.visualEvents.length;cursor++){
     const event=w.visualEvents[cursor], actor=w.entities.get(event.hitSourceId??event.entityId);
     if(!o.firstShot&&event.kind==='attack'&&(event.sourceTeam==='player'||actor?.team==='player'))
      o.firstShot={at:started,tick:Math.round(event.time*60),serial:event.serial,source:event.entityId,target:event.targetId??null};
     if(!o.firstHit&&event.kind==='hit'&&event.hitSourceId!==undefined&&actor?.team==='player')
      o.firstHit={at:started,tick:Math.round(event.time*60),serial:event.serial,source:event.hitSourceId,target:event.entityId};
    }
    o.scannedSerial=w.visualSerial;
   }
   const source=view.sourceCombatEffects;
   if(o.firstHeavy||!source?.sourceScene.visible||!view.displayedFrame?.calls||
    !openingHeavyModels.some(name=>source.player.modelCounts.has(name)))return;
   // Accept only a fresh event-backed request with matching per-model output.
   for(const key of source.player.requests){
    const match=/^(event|bio|nuke):(\d+)(?::.*)?$/.exec(key);
    if(!match||Number(match[2])<=o.serial)continue;
    if(match[1]==='bio'&&!w.visualEvents.some(e=>e.serial===Number(match[2])&&e.bioEffect==='burst'))continue;
    const model=match[1]==='bio'?'BanelingDeath':match[1]==='nuke'?'GhostNukeExplode':key.split(':').at(-1);
    const counts=model&&openingHeavyModels.includes(model)?source.player.modelCounts.get(model):null;
    if(model&&counts&&(counts.meshes||counts.particles||counts.ribbons||counts.projections)){
     o.firstHeavy={at:started,tick:w.tick,model,serial:Number(match[2])};
     break;
    }
   }
  }finally{openingProbeCalls++;openingProbeMs+=performance.now()-started;}
 }

 function frame(stamp: number) {
  observe(performance.now());
  if(captureOpenings)sampleOpening(stamp,previousFrame);
  if (mode === 'playable' && group) {
   if (previousFrame !== undefined && stamp > previousFrame) {
    const interval = stamp - previousFrame;
    const buckets = group.buckets ??= new Uint32Array(limit + 2);
    buckets[Math.min(limit + 1, Math.ceil(interval))]++;
    group.samples++;
    group.maxMs = Math.max(group.maxMs, interval);
    if (interval > 50) group.over50++;
    if (interval > 100) group.over100++;
   }
   previousFrame = stamp;
  }
  rAF = requestAnimationFrame(frame);
 }

 const readState = () => observe(performance.now());
 const visibility = () => {previousFrame = undefined; readState();};
 function click(event: MouseEvent) {
  const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button[data-action]');
  if (!button || button.disabled) return;
  const action = button.dataset.action, at = performance.now(), fromRound = round();
  let destination: [number, number] | undefined;
  if (action === 'menu-start' && w.phase === 'menu') destination = [1, 0];
  else if (action === 'skip' && w.phase === 'reward' && w.rewardRound === 'random' && !w.endlessEntry && !readiness.state.kind) {
   destination = fromRound ? [w.stage, fromRound + 1] : [w.stage + 1, 0];
  } else if (action === 'endless' && w.phase === 'won') destination = [w.stage, 1];
  if (destination) {
   if (pending) pending.supersededAt = at;
   pending = {trigger: action!, gate: action === 'menu-start' ? 'new' : action === 'skip' ? 'reinforcement' : 'endless',
    fromStage: w.stage, fromRound, toStage: destination[0], toRound: destination[1],
    startTick: action === 'menu-start' ? 0 : w.tick, at};
   if(captureOpenings){
    const serial=action==='menu-start'?0:w.visualSerial;
    pending.opening={serial,scannedSerial:serial,through:0,frames:[]};
    openingTransition=pending;
   }
   transitions.push(pending);
   previousFrame = undefined;
   observe(at);
  } else if (pending && action === 'endless-prepare') pending.prepareAt ??= at;
  else if (pending && action === 'flow-continue' && readiness.state.kind === pending.gate && readiness.state.phase === 'ready') {
   pending.confirmAt ??= at;
   if (pending.readyAt === undefined) {pending.readyAt = at; pending.readySource = 'observed-at-confirmation';}
  }
 }

 function percentile(g: IntervalGroup, fraction: number) {
  if (!g.buckets) return null;
  const rank = Math.ceil(g.samples * fraction);
  let total = 0;
  for (let ms = 1; ms <= limit; ms++) {
   total += g.buckets[ms];
   if (total >= rank) return ms;
  }
  return null;
 }
 const ms = (value: number) => Math.round(value * 1000) / 1000;
 const relative = (value: number | undefined, start: number) => value === undefined ? null : ms(value - start);
 function openingReport(t:Transition) {
  const o=t.opening;
  if(!o)return undefined;
  const event=<T extends {at:number}>(v:T|undefined)=>v?{...v,afterClickMs:relative(v.at,t.at)}:null;
  const sorted=o.frames.slice().sort((a,b)=>a-b);
  const pct=(p:number)=>sorted.length?ms(sorted[Math.ceil(p*sorted.length)-1]):null;
  return {observedGameSeconds:ms(o.through),firstShot:event(o.firstShot),firstHit:event(o.firstHit),
   firstObservedHeavy:event(o.firstHeavy),frames:{windowMs:10000,n:sorted.length,p95:pct(.95),p99:pct(.99),
    max:pct(1),over50:sorted.filter(n=>n>50).length,over100:sorted.filter(n=>n>100).length}};
 }
 w.listeners.add(readState);
 document.addEventListener('visibilitychange', visibility);
 document.addEventListener('click', click, true);
 rAF = requestAnimationFrame(frame);
 return {
  setCapture(value: boolean) {capture = value; previousFrame = undefined; readState();},
  report() {
   readState();
   const departures=transitions.filter(t=>t.trigger==='skip'&&t.fromRound===0&&t.toRound===0);
   return {histogramBucketMs: 1, histogramMaxMs: limit, percentileMethod: 'nearest rank, bucket upper edge; null for empty or overflow',
    campaignDepartures:captureOpenings?{attempted:departures.length,observed:departures.filter(t=>t.firstAdvanceAt!==undefined).length,
     firstAdvanceTotalMs:ms(departures.reduce((n,t)=>n+(t.firstAdvanceAt===undefined?0:t.firstAdvanceAt-t.at),0))}:undefined,
    openingProbe:captureOpenings?{calls:openingProbeCalls,callbackWallMs:ms(openingProbeMs)}:undefined,
    frames: [...groups.values()].map(g => ({stage: g.stage, round: g.round, samples: g.samples,
     p50: percentile(g, .5), p95: percentile(g, .95), p99: percentile(g, .99), maxMs: g.samples ? ms(g.maxMs) : null,
     over50: g.over50, over52: g.over50 - (g.buckets?.[51] ?? 0) - (g.buckets?.[52] ?? 0),
     over100: g.over100, overflow: g.buckets?.[limit + 1] ?? 0,
     wallMs: Object.fromEntries(Object.entries(g.wallMs).map(([kind, elapsed]) => [kind, ms(elapsed)]))})),
    transitions: transitions.map(t => ({trigger: t.trigger, fromStage: t.fromStage, fromRound: t.fromRound, toStage: t.toStage,
     toRound: t.toRound, startTick: t.startTick, prepareMs: relative(t.prepareAt, t.at), readyMs: relative(t.readyAt, t.at),
     readySource: t.readySource ?? null, confirmMs: relative(t.confirmAt, t.at), playableMs: relative(t.playableAt, t.at),
     firstAdvanceMs: relative(t.firstAdvanceAt, t.at), firstAdvanceTick: t.firstAdvanceTick ?? null,
     opening:openingReport(t),
     observedMs: relative(t.firstAdvanceAt !== undefined && t.playableAt !== undefined ? Math.max(t.firstAdvanceAt, t.playableAt)
      : t.supersededAt ?? lastWall, t.at)}))};
  },
  stop() {
   readState();
   active = false;
   cancelAnimationFrame(rAF);
   w.listeners.delete(readState);
   document.removeEventListener('visibilitychange', visibility);
   document.removeEventListener('click', click, true);
  },
 };
}
