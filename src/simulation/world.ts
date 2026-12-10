import {ancientMoving,arcMember,arcRank} from './combat/archaeology-state';
import {tickIndependent} from './combat/archaeology-support';
import {saveChamber} from './combat/archaeology-defense';
import {guardianFireRange} from './combat/archaeology-guardian';
import {ancientTarget,energizerRate} from './combat/archaeology-signatures';
import {ancientGuard,ancientDamaged,ancientDeath,shrineSave} from './combat/archaeology-defense';
import {beginAncientRound,arcWeaponHit,firstWedge} from './combat/archaeology-weapons';
import {ancientWeaponWindup,configuredSeats,fireAncient} from './combat/archaeology-forms';
import {tickArc,arcSlow,arcArmor,arcOutgoing} from './combat/archaeology-fields';
import {unityValue} from './combat/unity-state';
import {amp as unityAmp} from './combat/unity-roster';

import {unityDeath,unityTick,detachUnityStats,attachUnityStats} from './combat/unity-runtime';

import {freezeUnityRound,prepareUnityContact,unityImpact,haste as unityHaste,collectPhrase,finishPhrases} from './combat/unity-music';
import {unityDerived} from './combat/unity-weapons';

import {endEcho,holdEcho} from './combat/unity-projections';

import {unityStruck} from './combat/unity-defense';

import {memberArrived,unitySpacing,moveUnity} from './combat/unity-roster';

import {capturePsiNavigation,restorePsiNavigation,validPsiNavigation} from './combat/psionic-navigation';
import {protossSix,REAVER_MAGAZINE} from '../data/protoss-six';
import {blast as plagueBlast,finishPlagueRounds,capturePlague,plagueDeath,plagueDefense,plagueHit,plagueStruck,plagueThreshold,tickPlague} from './combat/plague-combat';
import {statLoss as plagueLoss,bonus as plagueBonus} from './combat/plague-ledger';
import {evolutionCue,noteEvolutionInjury} from './combat/evolution-presentation';
import {traitValue} from './combat/evolution-traits';
import {alienAttack,alienDeath,spawnAlien,sharedHit} from './combat/evolution-orange';
import {chargeEvolutionRound,recordArcHit,captureArc,observeArc,submitArc,evolutionShot,tickEvolution,bufferHit,combatCredit,evolutionDeath,recordRepair} from './combat/evolution-combat';
import {eligible as evoMember} from './combat/evolution-members';
import {value as evoValue,evoBody} from './combat/evolution-state';
import {swarmCanCross,swarmContactScale,swarmContactSpan,swarmIgnoresPair,swarmSize} from './combat/zerg-swarm-density';
import {ARMED_RULES} from '../data/terran-armed-support';
import {doomsdayShotStyle,doomsdayRefitStyle,phaseArmorOrigin} from './combat/doomsday-presentation';
import {giantFireBlocked,fireDoomsdayOrange,tickDoomsdayGiants} from './combat/doomsday-orange';
import {dualViking,tickDoomsdayDual} from './combat/doomsday-dual';
import {mechanicalCapBonus,mechanicalGrowth,mechanicalMemberCap,reconcileMechanicalRecruits} from './combat/doomsday-growth';
import {doomsdayFuryFraction,tickDoomsdayNodes,doomsdayRepaired} from './combat/doomsday-nodes';
import {resolveMechanicalTank,scheduleDoomsdayWeapon,tickDoomsdayTurrets,doomsdaySlow,chargeDoomsdayCapacitor} from './combat/doomsday-weapons';
import {reconcileGundam,recordGundamDeath} from './combat/doomsday-gundam';
import {reconcileDoomsdayRefits} from './combat/doomsday-refits';
import {movementRadius} from './movement/steering';
import {doomsdayIncoming,doomsdayAfterDamage,doomsdayTowMovement,doomsdayDeath,interceptDoomsdayFlight,tickDoomsdayDefense} from './combat/doomsday-defense';
import {doomsdayBattery,doomsdayTransformFactor,tickDoomsdayPassives,doomsdayFlameWidth} from './combat/doomsday-passives';
import {tickArmedRaider} from './combat/armed-raiders';
import {recordArmedDamageProc} from './combat/armed-procs';
import {armedSuppressed,armedMovement} from './combat/armed-nodes';
import {armedFortDamage} from './combat/armed-planetary';
import {armedDebuff,armedRootPosition,armedPounce} from './combat/armed-fields';
import {initializeAutoMode,planNativeMode} from './combat/tactics/modes';
import {supportsBurrowTactics,tickBurrowTactic} from './combat/tactics/zerg-burrow';
import {planTarget,holdForFlight,plannedPosition,clearTactics,prepareTactics,yieldingPosition,type Candidate} from './combat/tactics/planner';
import {guided,shortLesson,guidedAllows,guidedWaiting,guidedPickup,guidedResourceDrop,canGuidedEndStage,withGuidedCommand} from './tutorial/guided';
import {manualMovement,meleeAttacker,tickApproachCharge,approachIgnoresContact} from './movement/approach-charge';
import {PLAYER_BANELING,PLAYER_ZERGLING_BANELING_REDUCTION} from '../data/player-unit-adaptations';
import {deliveryJob} from './production-queries';
import {captureStarship,restoreStarship} from './persistence/starship-snapshot';
import {constrainSpecialAnchor,specialBlocksSimulation,specialMovementOnly,specialBeforeStep,specialAfterStep,specialAllowsDamage,specialCardPickup,offerSpecialTicket,enterSpecialTicket,tickSpecialEntrance,quitSpecialStage} from './special-stages/runtime';
import {crossingExitDirection,crossingExitGoal,tickCrossingGuard} from './special-stages/crossing';
import {resolveSpecialResource} from './special-stages/rewards';
import {tickArenaHero} from './special-stages/arena';
import {resumeNormalWorld} from './special-stages/bridge';
import {tickReplacementHorde,replacementType,replacementDensity} from './field-events/hordes';
import {tickEventPacing} from './field-events/pacing';
import {majorEventBusy} from './field-events/event-window';
import {newFieldEvents} from './field-events/state';
import {glandDeath,tickFunShop,applyPandoraStats} from './fun-shop/runtime';
import {fieldAttackFactor,fieldArmorFactor,fieldRooted,restoreFieldRoots,tickFieldPickups} from './field-events/pickups';
import {tickExpandedEncounters,funPriorityTarget,tickFunUnit,funBeforeDamage,funDeath,funFlightReady,cancelExpandedEncounters} from './encounters/expanded';
import {funRelation,funAutoTargetAllowed,hasWings} from './encounters/relations';
import {corruptTargetAllowed,resolveCorruptSite} from './encounters/corrupted-protoss';
import {tickEncounters,tickEncounterUnit,encounterAfterHit,encounterDamageAllowed,encounterTargetAllowed,encounterPriorityTarget} from './encounters/runtime';
import {refreshFleetShip,prepareFleetGate} from './missions/fleet';
import {refreshHoldout} from './missions/rescue';
import {reservedEliteSeats,reservedEliteRanks} from './missions/rewards';
import {missionBodies,tickMissions,tickMissionUnit,hitMissionBody,cancelMissions,missionStage} from './missions/runtime';
import {equipmentPresentation} from './starship/presentation';
import {equipmentAreaRadius,equipmentAreaFactor,equipmentAreaBonuses,equipmentCluster} from './starship/weapon-areas';
import {equipmentRavagerBile,equipmentResourceDropChance,convertEquipmentEggEnemies} from './starship/conditional';
import {deployEquipmentFortifications,clearEquipmentFortifications,equipmentFortDamage} from './starship/fortifications';
import {equipmentDevourDefense,equipmentShieldBroken,clearEquipmentHeroStage,equipmentVeilAttack} from './starship/hero-advancements';
import {refreshAdvancedEquipmentBody,autonomousEquipmentBody,equipmentOutputFactor,advancedEquipmentDeath,expireAdvancedEquipmentBody,clearAdvancedEquipmentTemporaries,tickAdvancedEquipmentSupport} from './starship/advanced-support';
import {refreshCapturedEquipment} from './starship/capture';
import {equipmentBodyDied,equipmentSurvivesWipe,equipmentReservedSeats,registerEquipmentRoster,restoreSwarmRecoveryReservations} from './starship/lifecycle';
import {refreshEquipmentProjection,projectionOutput} from './starship/projections';
import {equipmentShareDamage,equipmentProtect,equipmentDamageTaken,equipmentWeaponLeech} from './starship/defense';
import {equipmentManualSucceeded,equipmentCommand,equipmentCommandArrived,equipmentIgnoreContact,equipmentDirectDodge,equipmentPermanentDeath} from './starship/controls';
import {equipmentCritResult,equipmentWeaponPenetration,equipmentParsedTarget,equipmentTrueDamageReceived,noteEquipmentWeaponPacket} from './starship/combat';
import {equipmentEnemyDied,equipmentDroneDied,collectEquipmentResource} from './starship/growth';
import {beginTutorial,updateTutorial,tutorialDroneKilled} from './tutorial/runtime';
import {equipmentDamageFactor} from './starship/runtime';
import {equipmentStageEconomy,equipmentDevelopmentLimit,equipmentPurchasePrice,recordEquipmentCardPickup} from './starship/economy';
import {claimEquipmentCard} from './starship/card-claims';
import {dropEnemyEquipment} from './starship/drops';
import {advanceStageLoot,relocateStageLoot} from './stage-loot';
import {initializeEquipmentMembers,equipmentStageMembers} from './starship/members';
import {translateControlAnchor} from './movement/control-anchor';
import {equipmentCapacity} from './starship/eligibility';
import {newStarshipRuntime,equipWorldItem,unequipWorldItem,startStarshipRun,withEquipmentWeapon,applyEquipmentTrueHit,equipmentCrit,equipmentDodge,equipmentIncomingReduction,equipmentCatchUp,tickStarship} from './starship/runtime';
import type {EquipmentAccount,EquipmentSlot} from './starship/types';
import {settleEquipment,canBeginEquipmentRun} from './starship/inventory';
import {applyEquipmentLoadout,type EquipmentLoadout} from './starship/loadout';
import {equipmentPhase} from './starship/phase';
import {quickEquip} from './starship/quick-equip';
import {refreshEquippedBodies} from './starship/runtime';
import {equipmentValue,equipmentRosterMember,equipmentWorkerRescue,equipmentPickupFactor,equipmentStageReward,beginEquipmentWindow,equipmentRefreshPrice} from './starship/modules';
import {rememberObservationSource,observeDamageAmount,observeAmount} from './observation';
import {revisedProtossElite,protossEliteMainFactor,protossEliteAfterHit,fireProtossElite,tickProtossElite,tickProtossEliteState,protossEliteDebuff,protossEliteDefense,protossEliteAfterDamage} from './combat/protoss-elite-runtime';
import {compositeHeroDebuff,compositeEliteDebuff,teamWeaponLeech,tickTeamAuras,observeTeamAuraSource} from './combat/team-auras';
import {revisedZergElite,zergEliteMainFactor,zergEliteAfterHit,zergEliteCanFire,fireZergElite,tickZergElite,tickZergEliteState,zergEliteDebuff,zergEliteDefense,zergEliteRedirect,zergEliteAfterDamage,zergEliteDeath,zergEliteBile,pruneZergEliteState} from './combat/zerg-elite-runtime';
import {revisedElite,eliteCombat,eliteMainFactor,eliteAfterHit,eliteCanFire,fireTerranElite,tickTerranElite,tickTerranEliteState,eliteDebuffValue,eliteDefenseReduction,absorbCurrentReapers} from './combat/terran-elite-runtime';
import {tickEliteSupport} from './combat/elite-support';
import {CAMPAIGN_MAP_ID,RadialTerrain,campaignTerrain,type CampaignMapRecipe} from '../data/campaign-map';
import {protossMainFactor,protossPrimary,protossBeforeAttack,protossDeath,protossAfterDamage,protossIncomingFactor,tickProtossHero,tickProtossHeroState,newProtossHeroRun} from './combat/protoss-hero-passives';
import {isProtossHero,protossHeroGrowth} from '../data/protoss-heroes';
import {tickZergHero,tickZergHeroState,zergEffectiveDamage,zergHeroDeath,zergBeforePrimary,zergPrimary,dehakaPenetration,newZergHeroRun} from './combat/zerg-hero-passives';
import {zergRevivalSeats} from './combat/zerg-hero-revival';
import {launchHeroAttacks,tickHeroAttacks,newHeroAttackState} from './combat/hero-attack-upgrades';
import {refreshGroundHeroBuffs,rememberGroundHeroBuff,rebuildGroundHeroBuffs,heroGroundSlow,heroGroundSuppression,heroWeaponVulnerability} from './combat/hero-ground-auras';
import {sixTick as protossSixTick,sixFire as protossSixFire,protossTarget,scarabCanReach,timeSlow} from './combat/protoss-six';
import {psionicTick} from './combat/psionic-spells';
import {formal as psiFormal,rangeReturn as psiRangeReturn,nativeHit as psiNativeHit,prepared as psiPrepared} from './combat/psionic-effects';
import {member as psiMember,param as psiParam} from './combat/psionic-state';
import {psiDodge,incoming as psiIncoming} from './combat/psionic-defense';
import {launchWeaponFlight,tickWeaponFlights,weaponFlightSpeed} from './combat/weapon-flight';
import {canSetFamilyMode,familyActionBodies,familyAbilityState,familyModeState,type ModeFamily} from './combat/family-actions';
import {routeDirection} from './movement/direction-route';
import {uniquePrimary,uniqueDeath,uniqueShieldBreak,previewTactical,castTactical} from './combat/unique-support';
import {tickShopSupport,recordMutation,previewStrategic,commitStrategic} from './combat/shop-support';
import {enemyRouteGoal} from './movement/enemy-routes';
import {meleeApproachGoal} from './movement/melee-approach';
import {findCarrierLanding,validCarrierLanding,carrierGuardPosition} from './movement/carrier-landing';
import {noteSwarmHeroDeath} from './combat/zerg-swarm-heroes';
import {swarmFamilyExtra,swarmSlots} from './combat/zerg-swarm-state';
import {swarmReservesSlot,swarmReservedSeats} from './combat/zerg-swarm-revival';
import {absorbSwarmShells,expireSwarmBody,onSwarmFormalDeath,rebaseSwarmStage,swarmDirectFactor,swarmIncoming,swarmSpeed,tickZergSwarm} from './combat/zerg-swarm';
import {captureSwarmAttack,onSwarmEnemyDeath,onSwarmResolvedHit,type SwarmAttackOrigin} from './combat/zerg-swarm-spores';
import {createPair,joinPair,pairFor,rosterMembers,syncPair,notePairDeath,tickBroods,tickQueenInjection} from './zerg-brood';
import {canReceiveRecovery} from './combat/support-targets';
import {completedEndlessMinutes,validEndlessAwardCursor,nextEndlessExpansion} from '../data/endless';
import {RESCUE_PRESENTATION} from '../data/economy';
import {dropBossLoot,collectBossLoot,recoverBossLoot,settlePendingLoot,clearUnitArrivals,planFirstBossLoot} from './boss-loot';
import {tickMainHive} from './combat/main-hive';
import {worldContent,identityRoll,plannedElites} from './progression/run-content';
import {selectRunData,validateRunData} from './persistence/run-fields';
import {migrateRun,RUN_RULES,RUN_SCHEMA,type RunSnapshot,type RunConfig} from './persistence/run-snapshot';
import {CombatStatuses} from './combat/statuses';
import {connectedSpawnCells} from './movement/spawn-cells';
import {ROSTER_LIMITS} from '../data/roster';
import {CONTROL_COMBAT as CONTROL} from '../data/control-tuning';
import {responsibility,threatPreference} from './combat/tactics/candidates';
import {squadActor,tacticalIntent} from './combat/tactics/intent';
import {autoTargetScore} from './combat/auto-targeting';
import {RunState} from './run-state';
import {PermanentProfile} from './progression/permanent-profile';
import {talentRank} from '../data/mvp-talents';
import {familyRace,combatRace,isAirHeroType,isSupportCombatType,type Race,type FamilyId} from '../data/races';
import {newExpedition} from './expedition-state';
import {availableFamily,setOutputs,setEnabled,assignHatchery,paidReservations,productionQuote,updateExpeditionProduction,receiptNeeded,previewReplacement,commitReplacement,rejectReceipt,releasePaidPassenger,setTacticalPlan,setTacticalEnabled,previewTacticalCancellation,cancelTacticalPlan} from './expedition-production';
import type {TacticalDirection} from './expedition-state';
import type {ProductionLineId} from '../data/expedition-buildings';
import {DEVELOPMENT} from '../data/expedition-buildings';
import {beginBuildingPlacement,commitBuildingPlacement,grantProductionFacility,updateBuildingGroupOutputs,updateBuildingGroupEnabled} from './building/expedition';
import type {FacilityKind,PlacementDraft} from './building/rules';
import {refreshExpeditionStats,castDetection,castFamilyAbility,setFamilyMode,visibleTo,validAttackTarget,tickDetection,pruneEnemyScans,tickNativeMode,tickExpeditionRecovery,healExpedition,unitData,talentModifiers,expeditionDamage,tickAutoAbilities,tickAreaSpells,selectWeapon} from './combat/expedition-combat';
import {enemySpawnGrowth,type EnemyOrigin} from '../data/enemy-progression';
import {campaignProgress,clamp01,linear,continuousLingHp,continuousSpecialProfile,continuousExpansionHp,continuousMainHiveHp,isDensityCompanion,enemyGrowthSeconds,type EnemySpawnStamp} from '../data/enemy-tuning';
import {mixCampaignWaves} from '../data/mixed-waves';
import {SWARM_TYPES} from '../data/swarm';
import {preventDiagnosticDeath,diagnosticAttackDamage} from '../diagnostics/combat-lock';
import {setDevelopmentDirection as changeDevelopmentDirection,developmentOffers,restoreDevelopmentOffers,reinforcementOffers,offerEligible,findDevelopmentOffer,purchaseOffer,purchaseEliteContract,refreshOffers,endReinforcement,previewRepair,repair,collectMapReinforcement,openTalentLoot,claimTalentLoot,type RepairQuote} from './expedition-economy';
import {expeditionRefreshCost} from './progression/expedition-drafts';
import {beginHeroAttack,heroMainFactor,heroExtraHits,heroAttackSpeed,tickTerranHero,heroIncomingFactor,enemyHeroDamageFactor} from './combat/terran-hero-passives';
import type {BattleView} from './combat/battle-view';
import {canAcquireExpeditionHero,acquireExpeditionHero,deployExpeditionHero,refreshExpeditionHero,canCastExpeditionHero,castExpeditionHero,resolveExpeditionHeroCasts,heroAtSlot} from './combat/expedition-heroes';
import {canAcquireExpeditionElite} from './combat/expedition-elites';
import {SOURCE_WEAPON_PATTERNS} from '../data/expansion-units';
import {ZERG_ENEMY_DROPS,type ExperienceType} from '../data/zerg-six-encounters';
import {admitZergEncounters,beginZergEncounters,clearExperienceFor,experienceContactAllowed,isExperience,migrateLegacyExperience,queueLegacyExperience} from './zerg-encounters';
import {clearZergSixStage,inheritZergSixSeat,rememberZergSixSeat,zergSixKillCredit,convertInfestation,corrosionArmor,fireZergTemporary,infectionWeakness,recordZergSixHit,tickZergSixEffects,tickZergSixUnit,warnEnemyBrood,enemyCloudMoveFactor,zergShellReduction,zergSixInstant,zergSixTarget,type ZergSixState} from './combat/zerg-six';
import {isZergSixBody,isZergSixFamily} from '../data/zerg-six';
import {movementIntent} from './combat/tactics/intent';
import {tickSix,tickRavenTurrets,sixTarget,resetInterference} from './combat/terran-six';
import {TERRAN_SIX_NATIVE} from '../data/expansion-units';
import {expeditionWeaponBonuses,expeditionWeaponUpgrade,expeditionWeaponScale,expeditionAttackRange} from './combat/expedition-combat';
import {fireWeaponPattern,tickWeaponAreas} from './combat/weapon-patterns';
import {tickCarrierSubsystem,tickInterceptor,refreshInterceptorStats,fireInterceptor,cleanupCarrierSummons,isInterceptor} from './combat/carriers';
import {tickTalentSupport} from './combat/talent-support';
import {previewTalentTransfer as previewTransfer,prepareTalentTransfer as prepareTransfer,cancelTalentTransfer as cancelTransfer,finishTalentTransfer as finishTransfer,defaultTalentTransferTarget,talentTransferContains} from './combat/talent-transfer';
import {talentPointsForStage,talentPointsForEndlessMinute} from './progression/talent-rewards';
import {ENDLESS,ENDLESS_MAP_ID,ENDLESS_ENTRANCES,endlessConfig,endlessWaveTemplate,endlessEconomicEvents,endlessFrequencyIntegral,endlessFrequencyTime,initialEndlessPacing,advanceEndlessPacing,endlessRoundFrequency,endlessSpawnStamp,prepareEndlessWaveWindow} from '../data/endless';
import {FlatTerrain} from './movement/flat-terrain';
import {expansionProfile,expansionBatch,mainHiveBatch} from '../data/hives';
import {EnemySpecials} from './combat/enemy-specials';
import type {StatusKind} from './combat/statuses';
import {ENEMY_NAMES,type SpecialType,type EnemyTier} from '../data/enemies';
import {heroStats,heroRevivalCost,HERO_IDS_BY_RACE,type HeroId} from '../data/heroes';
import {ELITES,eliteStats,type EliteId} from '../data/elites';
import type {TerrainQuery} from '../data/map-definition';
import {SC2_UNITS,TERRAN,ZERG,SIEGE,HEAL,BILE,HYDRALISK_MELEE,type UnitType,type CombatUnitType,type TerranType,type ZergType} from '../data/sc2-units';
import {OBSTACLES,TUNING,type Obstacle} from '../data/game';
import {spend} from './rules.mjs';
import {distance,angleDelta,turn,translate,locomote,steerGoal,clearLine,blocked} from './movement/steering';
import {tickCliffTraversal,tickZealotCharge} from './movement/native-traversal';
import {bioBody,bioStimCost,bioStimFactor,bioArmorFactor,bioDamageFactor} from './combat/bio-runtime';
import {bioNativeFactor,bioNativeHit,bioTickCombat,bioAfterDamage,bioOnEnemyDeath,bioActivity,bioRecovered} from './combat/bio-combat';
import {bioLifeTick,bioSpecialAction,bioDeath,bioLethal,bioFollowerStats,bioDodge,bioEnemySpeed,bioJungleGrowth} from './combat/bio-life';
import {hasCombatPotential} from './combat/combat-presence';
import {incomeFactor,type Difficulty} from '../data/stages';
import {CAMPAIGN18_ENEMIES,CAMPAIGN18_WEIGHTS,campaign18StageConfig,campaign18Schedule,campaign18Runtime,campaign18TerrainStage,campaign18GuardCounts,type Campaign18StageConfig,type Campaign18Special} from '../data/campaign18';
import {beginExpeditionWindow} from './progression/expedition-drafts';
import {CharTerrain} from '../data/terrain';
import {rankStats} from '../data/ranks';
import {ECONOMY,DROPS} from '../data/economy';
import type {Entity,Point,Pod,Body,Reward,Effect,Pickup,VisualEvent,EconomicTarget,SquadOrder,RewardDrop,HeroRecord,HeroCast,ExpansionHive,Fortification} from './types';

const HERO_SPLASH:Partial<Record<HeroId,{center:'source'|'target';radius:number;arc:number;max:number;fraction:number;plane:'ground'|'same'}>>={
 kerrigan:{center:'source',radius:1.8,arc:70,max:2,fraction:.4,plane:'ground'},
 dehaka:{center:'source',radius:2.2,arc:90,max:3,fraction:.5,plane:'ground'},
 stukov:{center:'target',radius:.8,arc:360,max:2,fraction:.3,plane:'same'},
 artanis:{center:'source',radius:1.6,arc:70,max:2,fraction:.3,plane:'ground'},
 alarak:{center:'source',radius:2,arc:90,max:3,fraction:.4,plane:'ground'},
 fenix:{center:'target',radius:1.1,arc:360,max:3,fraction:.35,plane:'same'},
};

export class World extends RunState {
 // Only observed inside one advancing battle step, before the clocks are committed.
 private orangeContactThisStep:boolean|undefined;
 /** Presentation leases are ephemeral and never serialize into RunState. */
 private readonly interfacePauses=new Set<symbol>();
 acquireInterfacePause(){const token=Symbol('interface');this.interfacePauses.add(token);this.input={x:0,z:0};this.changed();let held=true;return ()=>{if(!held)return;held=false;this.interfacePauses.delete(token);this.input={x:0,z:0};this.changed();};}
 get interfacePaused(){return this.interfacePauses.size>0;}
 readonly listeners=new Set<()=>void>();
 arrivalVersion=0;
 private mutationDepth=0;private mutationChanged=false;
 private atomicMutation<T>(run:()=>T):T{this.mutationDepth++;try{return run();}finally{this.mutationDepth--;if(!this.mutationDepth&&this.mutationChanged){this.mutationChanged=false;this.changed();}}}
 terrain?:TerrainQuery;obstacles:Obstacle[];private initialObstacles:Obstacle[]=[];
 private initialTerrain?:TerrainQuery;private readonly endlessTerrain?:TerrainQuery;
 get spawnLocations(){return this.spawnCells;}
 get endlessField(){return this.endlessTerrain;}
 get contentSeed(){return this.seed;}
 battlefieldCursorUntil=0;
 battlefieldPointerHeld=false;
 private seed:number;private readonly sandbox:boolean;
 readonly permanentProfile:PermanentProfile;
 private selectedRace:Race;
 starship=newStarshipRuntime();
 equipItem(itemId:string,slot:EquipmentSlot,revision=this.starship.account.revision){if(!guidedAllows(this,'equip',itemId))return {ok:false,error:'请完成当前教学操作'} as const;return this.atomicMutation(()=>equipWorldItem(this,itemId,slot,revision));}
 autoEquipItems(protectedIds:ReadonlySet<string>,revision=this.starship.account.revision){if(!guidedAllows(this))return {ok:false,error:'请完成当前教学操作'} as const;return this.atomicMutation(()=>{const phase=equipmentPhase(this.phase,this.starship.account);if(phase==='battle'||phase==='intermission'&&!this.canExtractEquipment)return {ok:false,error:'当前不能一键换装'} as const;const result=quickEquip(this.starship.account,this.expedition.race,protectedIds,revision);if(result.ok){this.starship.enabled=true;refreshEquippedBodies(this);}return result;});}
 applyEquipmentLoadout(loadout:EquipmentLoadout,revision=this.starship.account.revision){if(!guidedAllows(this))return {ok:false,error:'请完成当前教学操作'} as const;return this.atomicMutation(()=>{if(this.phase==='battle')return {ok:false,error:'战斗中不能换装'} as const;const result=applyEquipmentLoadout(this.starship.account,this.expedition.race,loadout,revision);if(result.ok){this.starship.enabled=true;refreshEquippedBodies(this);}return result;});}
 unequipItem(slot:EquipmentSlot,revision=this.starship.account.revision){if(!guidedAllows(this))return {ok:false,error:'请完成当前教学操作'} as const;return this.atomicMutation(()=>unequipWorldItem(this,slot,revision));}
 get canExtractEquipment(){return !!this.starship.account.run&&!this.starship.account.run.ended&&!this.specialStages.active&&['reward','won','endless-ready'].includes(this.phase);}
 extractEquipment(){if(!guidedAllows(this,'extract'))return false;if(!this.canExtractEquipment)return false;cancelMissions(this);settleEquipment(this.starship.account,'success');this.phase='finished';this.changed();return true;}
 awardPermanentResource(receipt:string,amount:number){return this.permanentProfile.award(receipt,amount,this.runConfig?.race??this.selectedRace);}
 setProductionOutputs(line:ProductionLineId,families:FamilyId[]){if(!guidedAllows(this))return false;return setOutputs(this,line,families);}
 setProductionEnabled(family:FamilyId,enabled:boolean){if(!guidedAllows(this))return false;return setEnabled(this,family,enabled);}
 assignHatcherySequence(id:number,line:ProductionLineId){return assignHatchery(this,id,line);}
 beginBuildingPlacement(){return beginBuildingPlacement(this);}
 applyBuildingPlacement(draft:PlacementDraft){if(!guidedAllows(this,'placement'))return false;return this.atomicMutation(()=>commitBuildingPlacement(this,draft));}
 grantFacility(kind:FacilityKind){return this.atomicMutation(()=>grantProductionFacility(this,kind));}
 setBuildingGroupOutputs(id:string,outputs:FamilyId[]){return this.atomicMutation(()=>updateBuildingGroupOutputs(this,id,outputs));}
 setBuildingGroupEnabled(id:string,enabled:boolean){return this.atomicMutation(()=>updateBuildingGroupEnabled(this,id,enabled));}
 isFamilyAvailable(family:FamilyId){return availableFamily(this,family);}
 setDevelopmentTarget(id:string|null){if(!['menu','reward'].includes(this.phase)||id!==null&&!DEVELOPMENT.some(d=>d.id===id&&d.race===this.expedition.race))return false;this.expedition.developmentTarget=id;this.changed();return true;}
 castDetection(){if(specialMovementOnly(this))return false;return castDetection(this);}
 castHeroSlot(slotIndex:number){const id=heroAtSlot(this,slotIndex);return id?this.castHero(id):false;}
 castFamilyAbility(family:FamilyId,target?:Point){if(specialMovementOnly(this))return false;if(this.phase!=='battle'||this.paused||this.requiresPlayerDecision)return false;const state=familyAbilityState(this,family,target);if(!state.enabled||family==='stalker'&&!state.positions.length)return false;return this.atomicMutation(()=>{if(state.ready.some(unit=>talentTransferContains(this,unit.id)))cancelTransfer(this);return castFamilyAbility(this,family,target);});}
 setFamilyMode(family:FamilyId,mode:string){if(specialMovementOnly(this))return false;if(this.phase!=='battle'||this.paused||this.requiresPlayerDecision||!canSetFamilyMode(this,family,mode))return false;return this.atomicMutation(()=>{if(familyActionBodies(this,family).some(unit=>talentTransferContains(this,unit.id)))cancelTransfer(this);return setFamilyMode(this,family,mode);});}
 toggleFamilyMode(family:ModeFamily){return this.setFamilyMode(family,familyModeState(this,family).next);}
 visibleTo(target:Body,owner:Body['owner']){return visibleTo(this,target,owner);}
 get draftWindowId(){return this.endlessEntry?18:this.endless?18+this.endless.round:this.stage;}
 get draftStage(){return this.endlessEntry||this.endless?17:this.stage;}
 get draftWindowKey(){return this.endlessEntry?.id??String(this.draftWindowId);}
 generateDevelopmentOffers(windowId:string){if(windowId!==this.draftWindowKey||this.phase!=='reward'||this.rewardRound!=='building')return [];this.rewards=developmentOffers(this);return this.rewards;}
 prepareHatcheryEvolution(){if(this.expedition.race!=='zerg'||this.phase!=='reward'||this.rewardRound!=='building')return false;return this.atomicMutation(()=>{const serial=this.nextId;this.generateDevelopmentOffers(this.draftWindowKey);if(this.nextId!==serial)this.changed();return true;});}
 generateReinforcementDraft(windowId:string){if(windowId!==this.draftWindowKey||this.phase!=='reward'||this.rewardRound!=='random')return [];this.rewards=reinforcementOffers(this);return this.rewards;}
 purchaseDevelopmentOffer(windowId:string,id:string,expectedRevision=this.expedition.shopRevision,targetFacilityId?:number){return windowId===this.draftWindowKey&&expectedRevision===this.expedition.shopRevision&&this.rewardRound==='building'&&this.choose(id,undefined,targetFacilityId);}
 setDevelopmentDirection(line:ProductionLineId,expectedRevision=this.expedition.shopRevision){return this.atomicMutation(()=>changeDevelopmentDirection(this,line,expectedRevision));}
 purchaseShopOffer(windowId:string,id:string,expectedRevision=this.expedition.shopRevision,variantId?:EliteId){return windowId===this.draftWindowKey&&expectedRevision===this.expedition.shopRevision&&this.rewardRound==='random'&&this.choose(id,variantId);}
 skipDevelopment(windowId=this.draftWindowKey,expectedRevision=this.expedition.shopRevision){return windowId===this.draftWindowKey&&expectedRevision===this.expedition.shopRevision&&this.rewardRound==='building'&&this.skipReward();}
 finishIntermission(windowId=this.draftWindowKey,expectedRevision=this.expedition.shopRevision){return windowId===this.draftWindowKey&&expectedRevision===this.expedition.shopRevision&&this.rewardRound==='random'&&this.skipReward();}
 refreshOffers(windowId=this.draftWindowKey,expectedRevision=this.expedition.shopRevision){return windowId===this.draftWindowKey&&expectedRevision===this.expedition.shopRevision&&this.reroll();}
 claimReinforcement(windowId:string,id:string){return windowId===this.draftWindowKey&&this.rewardRound==='random'&&this.choose(id);}
 canChooseReward(r:Reward){const price=equipmentPurchasePrice(this,r);return offerEligible(this,r)&&(this.rewardRound==='random'&&this.expedition.freePurchasesRemaining>0||this.wallet.minerals>=price.minerals&&this.wallet.gas>=price.gas);}
 claimEquipmentCard(id:string,variant?:EliteId,targetId?:number){return this.atomicMutation(()=>claimEquipmentCard(this,id,variant,targetId));}
 private repairQuotes=new Map<string,RepairQuote>();
 previewRepair(ids:number[]){const quote=previewRepair(this,ids);if(quote){this.repairQuotes.clear();this.repairQuotes.set(quote.id,quote);}return quote;}
 purchaseRepair(id:string){if(!guidedAllows(this,'repair'))return false;const quote=this.repairQuotes.get(id);return !!quote&&repair(this,quote);}
 previewFamilyReplacement(id:string,old:FamilyId){return previewReplacement(this,id,old);}
 commitFamilyReplacement(id:string,old:FamilyId,revision:number){return commitReplacement(this,id,old,revision);}
 rejectIncomingBatch(id:string,revision:number){return rejectReceipt(this,id,revision);}
 planPassengerReceipt(deliveryId:number,passengerId:number){const p=this.pods.find(p=>p.id===deliveryId);if(this.phase!=='battle'||!p||p.status!=='opening'||p.hp<=0||p.passengers[passengerId]?.status!=='waiting'||p.passengers.findIndex(c=>c.status==='waiting')!==passengerId||this.time<p.nextExitAt||this.time-(p.resolvedAt??this.time)<ECONOMY.openingSeconds-1e-8)return false;if([...this.entities.values()].some(u=>u.owner==='zerg'&&!isExperience(u)&&u.hp>0&&(p.guardianIds.has(u.id)||distance(u,p)<=6+u.unitRadius))||!this.freePosition(p.unitType,p,1.8,4.5))return false;return receiptNeeded(this,p,passengerId);}
 rerollOffers(windowId:string,kind:'building'|'random'){return windowId===this.draftWindowKey&&kind===this.rewardRound&&refreshOffers(this);}
 get requiresPlayerDecision(){return guidedWaiting(this)||this.starship.account.tutorial?.status==='invited'&&this.starship.account.tutorial.run===this.runId||specialBlocksSimulation(this)||this.interfacePaused||this.requiresEliteChoice||!!this.expedition.pendingReceipt||!!this.expedition.pendingTalentLoot||this.expedition.eliteRescueRights.length>0;}

 claimTalentLoot(receipt:string,offerId:string,variantId?:EliteId){return this.atomicMutation(()=>claimTalentLoot(this,receipt,offerId,variantId));}
 previewTalentTransfer(target:Point,participantIds?:number[]){return previewTransfer(this,target,participantIds);}
 cancelTalentTransfer(){return cancelTransfer(this);}
 get eliteRescueChoice(){return this.expedition.eliteRescueRights[0]??null;}
 claimEliteRescueRight(receipt:string,variantId?:EliteId){const right=this.eliteRescueChoice;if(!right||right.receipt!==receipt||this.phase!=='battle')return false;const selected=this.resolveEliteVariant(ELITES[right.eliteId as EliteId]?.family,variantId);if(!selected||!this.acquireElite(selected))return false;this.expedition.eliteRescueRights.shift();this.expedition.eliteRescueCompleted.push(receipt);this.changed();return true;}
 declineEliteRescueRight(receipt:string){const right=this.eliteRescueChoice;if(!right||right.receipt!==receipt||this.phase!=='battle')return false;this.expedition.eliteRescueRights.shift();this.expedition.eliteRescueCompleted.push(receipt);this.changed();return true;}
 cancelPendingEliteChoice(id:EliteId){if(this.phase!=='battle'||!this.pendingElites.includes(id))return false;this.pendingElites=this.pendingElites.filter(other=>other!==id);this.changed();return true;}
 selectRace(race:Race){if(this.phase!=='menu'||!['terran','zerg','protoss'].includes(race))return false;if(!this.permanentProfile.selectRace(race))return false;this.selectedRace=race;this.resetRun();return true;}
 talent(id:string){return this.runConfig?talentRank(this.runConfig.frozenTalents.levels,this.runConfig.race,id):0;}
 get rarityBonus(){return this.talent('rarity_master');}
 baseSoldierCap(type?:UnitType){if(type==='evolution_queen'||type==='evolution_xenomorph')return 1;return equipmentCapacity(this,'rank',5+this.talent('elite_training'),type)+Number(!!type&&configuredSeats(this,type)===1);}
 soldierCap(type?:UnitType){return this.baseSoldierCap(type)+mechanicalCapBonus(this,type);}
 private familyCap(type?:UnitType):number{const ancient=type&&configuredSeats(this,type);if(ancient!==undefined)return ancient;if(type==='evolution_queen'||this.expedition?.evolution?.ranks['EVO-N02'])return 3;if(type==='evolution_xenomorph')return 5;if(type&&['marine','reaper','marauder','ghost'].includes(type)&&this.expedition?.bio?.ranks['BIO-O03'])return 1;const base=equipmentCapacity(this,'members',ROSTER_LIMITS.familyBase+2*this.talent('expanded_squad'),type),slots=this.expedition?.familySlots??[],index=type?slots.indexOf(type):-1,s=this.expedition?.zergSwarm;
  return s?.ranks['ZSW-O02']&&index===5?Math.max(...slots.slice(0,5).map(f=>this.familyCap(f))):base+swarmFamilyExtra(s,index);}
 familyMemberCap(type:UnitType){return this.familyCap(type);}
 squadCap(){return swarmSlots(this.expedition?.zergSwarm,equipmentCapacity(this,'squads',5))-(this.expedition?.evolution?.sealed??0);}
 get totalRosterCap(){return (this.talent('expanded_squad')?ROSTER_LIMITS.ordinaryExpanded:ROSTER_LIMITS.ordinaryBase)+ROSTER_LIMITS.heroes;}
 get rosterCap(){return this.familyCap();}
 private readonly initialUnits:readonly TerranType[];private readonly useDiagnosticInitial:boolean;private readonly configuredWaves:boolean;
 private autoWaves:boolean;
 enemySpecials=new EnemySpecials(this);
 get endlessElapsed(){return this.endless?this.time-this.endless.startedAt:0;}
 constructor(options:{seed?:number;waves?:boolean;obstacles?:Obstacle[];initial?:TerranType[];difficulty?:Difficulty;sandbox?:boolean;terrain?:boolean|TerrainQuery;endlessTerrain?:TerrainQuery;permanentProfile?:PermanentProfile;race?:Race;equipmentAccount?:EquipmentAccount}={}){
  super();this.permanentProfile=options.permanentProfile??new PermanentProfile();this.selectedRace=options.race??this.permanentProfile.activeRace;this.initialUnits=[...(options.initial??TUNING.initialSquad)];this.useDiagnosticInitial=!!options.sandbox&&options.initial!==undefined;this.configuredWaves=options.waves??true;
  this.seed=options.seed??89241;this.rngState=this.seed;this.autoWaves=options.waves??true;this.sandbox=options.sandbox??false;this.difficulty=options.difficulty??'normal';this.obstacles=options.obstacles??OBSTACLES;this.terrain=typeof options.terrain==='object'?options.terrain:(options.terrain??(!this.sandbox&&options.obstacles===undefined))?new CharTerrain():undefined;this.initialTerrain=this.terrain;this.endlessTerrain=options.endlessTerrain??new FlatTerrain();if(this.terrain?.definition&&options.obstacles===undefined)this.obstacles=[];this.initialObstacles=[...this.obstacles];
  this.starship=newStarshipRuntime(options.equipmentAccount);this.initializeRun();
 }
 configureCampaign(recipe:CampaignMapRecipe){if(this.phase!=='menu')return false;this.initialTerrain=campaignTerrain(recipe);this.initialObstacles=[];this.seed=recipe.seed;this.resetRun();return true;}
 get campaignRecipe(){return this.initialTerrain instanceof RadialTerrain?this.initialTerrain.recipe:undefined;}
 private initializeRun(){clearTactics(this);this.arrivalVersion++;clearUnitArrivals(this);this.expedition=newExpedition(this.selectedRace);this.battlefield={mode:'campaign',mapId:this.initialTerrain instanceof RadialTerrain?CAMPAIGN_MAP_ID:'campaign-kairos-v1',mapHash:this.mapIdentity(this.initialTerrain)};this.expedition.talentLootRngState=(this.seed^0x9e3779b9)>>>0;this.terrain?.setStage?.(this.stage);const baseline:readonly UnitType[]=this.selectedRace==='zerg'?['zergling','zergling']:this.selectedRace==='protoss'?['zealot']:['marine'];const initial=this.useDiagnosticInitial?this.initialUnits:baseline;initial.forEach((t,i)=>this.addUnit(t,'terran',-i*1.15,(i%2)*1.4));
  this.wallet={minerals:this.selectedRace==='protoss'?0:50,gas:0};
  if(!this.sandbox){for(const u of this.allies()){const p=this.moveGoal(u);u.x=p.x;u.z=p.z;u.prev={...p};}}
  this.prepareStage();
 }
 /** Keep World identity: all controls, map views and listeners refer to this same instance. */
 resetRun(difficulty:Difficulty=this.difficulty){
  if(this.specialStages.active){if(!quitSpecialStage(this))resumeNormalWorld(this,'quit');}
  if(this.starship.account.run&&!this.starship.account.run.ended)settleEquipment(this.starship.account,this.phase==='finished'?'success':'failure');
  this.starship={...newStarshipRuntime(this.starship.account,this.starship.enabled),battleView:this.starship.battleView};
  Object.assign(this,new RunState());
  this.terrain=this.initialTerrain;this.obstacles=[...this.initialObstacles];this.difficulty=difficulty;this.rngState=this.seed;this.autoWaves=this.configuredWaves;
  this.enemySpecials=new EnemySpecials(this);this.initializeRun();this.changed();
 }
 private mapIdentity(terrain:TerrainQuery|undefined){return terrain instanceof FlatTerrain?FlatTerrain.id:terrain?.definition?terrain.definition.source.sha256:terrain?'builtin-char-v1':'none';}
 get diagnosticRun(){return this.sandbox||!this.autoWaves;}
 captureRun():RunSnapshot {
  if(this.specialStages.active)throw Error('特殊关使用进入前的关间检查点，返回后在下一次关间保存');
  if(!this.runId||this.phase==='menu')throw Error('尚未开始战局');
  if(!this.runConfig)throw Error('战局配置缺失');
  const state=selectRunData(this);const snap:RunSnapshot=structuredClone({schema:RUN_SCHEMA,rules:RUN_RULES,config:this.runConfig,map:this.mapIdentity(this.terrain),seed:this.runConfig.seed,autoWaves:this.autoWaves,sandbox:this.sandbox,state,statuses:this.statuses.snapshot(),specials:this.enemySpecials.snapshot(),...(this.starship.enabled?{starship:captureStarship(this.starship,state,this.terrain)}:{})});
  if(snap.state.expedition.archaeology){snap.state.expedition.archaeology.log=[];snap.state.expedition.archaeology.navigation=capturePsiNavigation(this);}
  if(snap.state.expedition.unity){const unity=snap.state.expedition.unity;unity.log=[];
   if(unity.echoes.length||unity.spirits.length||unity.beam)unity.navigation=capturePsiNavigation(this);else delete unity.navigation;
  }
  if(snap.state.expedition.psionic?.ranks['PSI-O01'])snap.state.expedition.psionic.navigation=capturePsiNavigation(this);
  return snap;
 }
 private resolveRunTerrain(snapshot:RunSnapshot){
  if(this.starship.enabled&&!snapshot.starship)throw Error('此存档不含旗舰装备；请保留原档并使用对应版本');
  const campaign=snapshot.config?.mapId===CAMPAIGN_MAP_ID?campaignTerrain(snapshot.config.campaignMap!):this.initialTerrain;
  if(!Number.isSafeInteger(snapshot.seed)||snapshot.config?.seed!==snapshot.seed||snapshot.config.rulesId!==RUN_RULES||snapshot.config.campaignId!=='campaign-18'||!['campaign-kairos-v1',CAMPAIGN_MAP_ID].includes(snapshot.config.mapId)||snapshot.config.mapHash!==this.mapIdentity(campaign)||snapshot.sandbox!==this.sandbox||typeof snapshot.autoWaves!=='boolean')throw Error('续局运行配置不兼容');
  if(!snapshot.state.runConfig||JSON.stringify(snapshot.config)!==JSON.stringify(snapshot.state.runConfig)||snapshot.config.difficulty!==snapshot.state.difficulty||snapshot.config.race!==snapshot.state.expedition.race)throw Error('续局配置与状态不一致');
  const terrain=snapshot.state.battlefield.mode==='endless'?this.endlessTerrain:campaign;
  if((!terrain&&!this.sandbox)||snapshot.map!==this.mapIdentity(terrain)||snapshot.state.battlefield.mapHash!==snapshot.map)throw Error('续局地图版本不匹配');
  const expedition=snapshot.state.expedition;
  const navigation=expedition.archaeology?.navigation??expedition.unity?.navigation??expedition.psionic?.navigation;
  if(navigation!==undefined&&!validPsiNavigation(navigation))throw Error('量子小队接敌路线无效');
  return {campaign,terrain};
 }
 /** Called synchronously on a freshly decoded readArchive result, before selecting a save slot. */
 checkArchivedRun(snapshot:RunSnapshot){
  this.resolveRunTerrain(snapshot);
  new EnemySpecials(this).restore(snapshot.specials);
 }
 /** Validate detached state before touching the live World or its listeners. */
 restoreRun(snapshot:RunSnapshot,validateOnly=false){
  snapshot=migrateRun(snapshot);
  if(snapshot?.schema!==RUN_SCHEMA||snapshot.rules!==RUN_RULES)throw Error('续局版本不兼容；请使用对应版本或保留导出档案');
  const fresh=new RunState();validateRunData(snapshot.state,fresh,snapshot.starship);
  const {campaign,terrain}=this.resolveRunTerrain(snapshot);
  // A validation-only call never mutates the snapshot or installs a runtime in the World.
  const data=validateOnly?snapshot:structuredClone(snapshot),statuses=new CombatStatuses(),specials=new EnemySpecials(this);
  const equipment=data.starship?restoreStarship(data.starship,terrain):undefined;
  if(equipment&&(equipment.account.run?.id!==data.state.runId||equipment.account.run.race!==data.config.race))throw Error('装备与战局身份不一致');
  statuses.restore(data.statuses,data.state.time);specials.restore(data.specials);if(validateOnly)return;
  restoreArmedShieldRecords(data.state.expedition.support.armed,data.state.tick);
  const psiNav=data.state.expedition.archaeology?.navigation??data.state.expedition.unity?.navigation??data.state.expedition.psionic?.navigation;
  if(data.state.expedition.psionic)delete data.state.expedition.psionic.navigation;
  // Earlier swarm strikes saved a visual as a second bile attack with no caster.
  if(data.config.race==='zerg')data.state.effects=data.state.effects.filter(fx=>fx.kind!=='bile'||fx.source!==0||fx.owner!=='terran');
  const swarm=data.state.expedition.zergSwarm;
  if(swarm?.version===1){
   swarm.version=2;
   for(const shell of Object.values(swarm.shells))delete shell.loss;
   for(const u of data.state.entities.values())if(u.zergSwarm)delete u.zergSwarm.hunt;
   delete swarm.shared.shell;delete swarm.shared.replacement;
  }
  const build=data.state.expedition.build;
  const migratedBranch=build?lockEarnedBuildBranch(build):false;
  if(build)restoreOrangeCombatTicks(build);
  this.arrivalVersion++;clearUnitArrivals(this);Object.assign(this,fresh,data.state);this.selectedRace=data.config.race;this.statuses=statuses;this.enemySpecials=specials;this.autoWaves=data.autoWaves;
  if(migrateLegacyExperience(this)){
   this.ambientBacklog=this.ambientBacklog.filter((b,i)=>{
    const density=b.stamp?.density;
    if(!b.stamp||density===undefined||density===1||!['zergling','roach','baneling'].includes(b.type))return true;
    queueLegacyExperience(this,{role:'experience',origin:'legacy',id:'loaded:'+i,ordinal:b.lane??i,at:b.at,bearing:b.bearing,
     stamp:b.stamp,resources:{minerals:0,gas:0},type:b.type as ExperienceType,health:density});
    return false;
   });
  }
  pruneEnemyScans(this);
  if(equipment)this.starship={...equipment,battleView:this.starship.battleView};
  restoreSwarmRecoveryReservations(this);

  if(migratedBranch&&build?.main==='doomsday')reconcileMechanicalSeats(this,true,{...this.expedition.doomsday?.ranks});
  for(const fort of this.fortifications.values())if(fort.supportOrigin?.cardId==='P05')fort.kind='supply_depot';
  restoreDevelopmentOffers(this);
  if(this.phase==='reward'&&this.rewardRound==='random'&&this.rewards.length>3&&this.rewards.some(r=>'expeditionEffect' in r&&(r as import('./progression/expedition-drafts').ExpeditionReward).expeditionEffect.kind==='specialTicket'))this.rewards=withSpecialTicket(this,this.rewards);
  rebuildGroundHeroBuffs(this);
  clearTactics(this);
  this.initialTerrain=campaign;this.seed=data.seed;this.terrain=terrain;this.obstacles=data.state.battlefield.mode==='endless'?[]:[...this.initialObstacles];this.terrain?.setStage?.(this.terrainStage);this.input={x:0,z:0};this.battlefieldPointerHeld=false;this.battlefieldCursorUntil=0;if(this.phase==='battle')this.paused=true;
  if(build){
   if(build.main&&!build.orange&&build.orangeAt===undefined&&build.milestones.filter(m=>m.claimed).length>=ARMED_RULES.orangeClaims){
    // Old saves recorded the earned thresholds, but not the third claim's purchase count.
    build.orangeAt=Math.max(...build.milestones.map(m=>m.at))+ARMED_RULES.nodeEvery;
   }
   if(this.phase==='reward'){
    prepareBuildChoices(this.expedition,this.random,id=>buildRuntimeReady(this,id));
    // A legacy ultimate shelf may also have a special ticket in its third slot.
    const paidUltimates=this.rewards.some(r=>/^(?:armed\.O|doomsday\.M-O)0[123]$/.test(r.id));
    if(paidUltimates&&!build.orange){
     this.rewards=[];this.expedition.shopRevision++;
     this.generateReinforcementDraft(this.draftWindowKey);
    }
   }
  }
  this.spawnCells=connectedSpawnCells(this.terrain,this.anchor,this.mapHalf,this.obstacles);
  const mechanical=this.expedition.doomsday;
  if(mechanical?.ranks['M-O02']&&!mechanical.gundam)reconcileGundam(this);
  this.rebuildCombatIndex();
  if(psiNav)restorePsiNavigation(this,psiNav);
  const ancient=this.expedition.archaeology;
  if(ancient&&ancient.gloryRule===undefined){
   ancient.gloryRule=1;
   // The revised node can reopen seats. Preserve the real roster, receipts,
   // wounds and committed shots. Vacancies use normal reinforcement orders.
   if(ancient.ranks['ARC-N03'])for(const u of this.entities.values())if(u.arcForm&&u.hp>0)this.refreshStats(u);
  }
  this.atomicMutation(()=>{for(const u of this.entities.values())if(u.hp>0&&u.eliteId==='reaper.3'){const ratio=u.hp/u.maxHp;this.refreshStats(u);u.hp=u.maxHp*ratio;}settlePendingLoot(this);this.changed();});
 }
 rebuildCombatIndex(){
  const bodies:Body[]=[...this.entities.values(),...this.pods.filter(p=>p.status==='active'||p.status==='opening'),...[...this.economicTargets.values()].filter(e=>e.status==='active'),...this.expansionHives.values(),...this.fortifications.values(),...missionBodies(this),...[...(this.specialStages.active?.resources.values()??[])].filter(b=>b.hp>0)];
  if(this.hive&&this.hive.hp>0)bodies.push(this.hive);
  this.hash.rebuild(bodies);
 }
 get config(){const key=this.stage+(this.endless?this.endless.round*100:0);if(this.configStage!==key||this.configDifficulty!==this.difficulty||!!this.endless!==('endlessId' in (this.stageData??{}))){this.stageData=this.endless?endlessConfig(this.difficulty,this.endless.round,this.endless.pacing):campaign18StageConfig(this.stage,this.difficulty);this.configStage=key;this.configDifficulty=this.difficulty;}return this.stageData;}
 get terrainStage(){return this.terrain instanceof RadialTerrain?this.stage:campaign18TerrainStage(this.stage);}
 get mapHalf(){return this.terrain instanceof FlatTerrain?FlatTerrain.half:this.terrain?.definition?Math.max(this.terrain.definition.width,this.terrain.definition.height):this.sandbox?TUNING.worldHalf:this.config.width/2;}
 get duration(){return this.specialStages.active?Infinity:this.config.durationSeconds;}
 /** Whole-squad commands are simulation intent; picking and feedback live in the renderer. */
 cancelOrder(){this.order=null;this.movePending.clear();this.commandRoute=null;this.marchDirection={x:0,z:0};}
 hasPendingMove(unitId?:number){return unitId===undefined?this.movePending.size>0:this.movePending.has(unitId);}
 get combatSlots(){return this.engagement;}
 get combatAllies(){return this.movementAllies??this.allies();}
 resetDirectionalInput(){this.input={x:0,z:0};this.directionRoute=null;}
 private resetCommand(){this.cancelOrder();this.navigation.clear();this.detours.clear();for(const u of this.allies()){u.attackTarget=null;u.thinkAt=0;}this.resetDirectionalInput();}
 private commandPoint(point:Point):Point|null {
  const radius=.9,half=this.mapHalf;
  if(!Number.isFinite(point.x)||!Number.isFinite(point.z)||Math.abs(point.x)>=half||Math.abs(point.z)>=half)return null;
  const candidates:Point[]=[{x:point.x,z:point.z}];for(const r of [.5,1,1.5,2,3])for(let i=0;i<16;i++)candidates.push({x:point.x+Math.sin(i*Math.PI/8)*r,z:point.z+Math.cos(i*Math.PI/8)*r});
  for(const p of candidates){if(Math.abs(p.x)+radius>=half||Math.abs(p.z)+radius>=half||blocked(p,radius,this.obstacles)||this.terrain&&!this.terrain.canOccupy(p,radius))continue;
   if(distance(this.anchor,p)<.15||distance(this.anchor,steerGoal(this.anchor,p,radius,this.obstacles,this.terrain,half))>.01)return p;
  }return null;
 }
 issueMove(point:Point){if(!guidedAllows(this,'move'))return false;if(this.phase!=='battle'||this.paused||this.requiresPlayerDecision)return false;if(!Number.isFinite(point.x)||!Number.isFinite(point.z)||Math.abs(point.x)>=this.mapHalf||Math.abs(point.z)>=this.mapHalf||this.terrain?.isOpen&&!this.terrain.isOpen(point))return false;if(this.talentTransferPlan)cancelTransfer(this);
  this.resetCommand();equipmentCommand(this,true);this.order={kind:'move',point:{x:point.x,z:point.z},arrived:false,issuedAt:this.time};for(const u of this.allies())this.movePending.add(u.id);this.changed();return true;
 }
 private updateCommand(dt:number):Point {
  if(Math.hypot(this.input.x,this.input.z)>.01){if(this.talentTransferPlan)cancelTransfer(this);if(this.order)this.cancelOrder();const result=routeDirection(this,this.input,this.directionRoute,dt);this.directionRoute=result.cache;return result.direction;}
  this.directionRoute=null;
  const order=this.order;if(!order)return this.input;
  const goal=order.point,exitDirection=crossingExitDirection(this,goal);if(exitDirection)return exitDirection;if(order.arrived)return {x:0,z:0};if(distance(this.anchor,goal)<.12){order.arrived=true;equipmentCommandArrived(this);return {x:0,z:0};}
  let route=this.commandRoute;
  if(!route||this.time>=route.until||distance(goal,route.requested)>.75||distance(this.anchor,route.goal)<.25){
   const destination=this.commandPoint(goal);if(!destination){order.arrived=true;this.announce('地面小队无法到达目标，机动单位按自身能力行动');return {x:0,z:0};}if(distance(this.anchor,destination)<.12){order.arrived=true;equipmentCommandArrived(this);return {x:0,z:0};}
   const next=steerGoal(this.anchor,destination,.9,this.obstacles,this.terrain,this.mapHalf);
   this.commandRoute=route={requested:{x:goal.x,z:goal.z},goal:next,until:this.time+.25};
  }
  const dx=route.goal.x-this.anchor.x,dz=route.goal.z-this.anchor.z,d=Math.hypot(dx,dz);
  const speed=TUNING.anchorSpeed*(this.time<this.dashUntil?1.65:1);
  const scale=Math.min(1,d/(speed*dt));return d>.01?{x:dx/d*scale,z:dz/d*scale}:{x:0,z:0};
 }
 setDifficulty(difficulty:Difficulty){if(this.phase!=='menu'||!this.sandbox&&!this.permanentProfile.difficultyUnlocked(difficulty))return false;this.difficulty=difficulty;this.prepareStage();this.changed();return true;}
 prepareStage(){if(this.specialStages.active)return;if(this.fieldEvents.stage!==this.stage){const pacing=this.fieldEvents.pacing;this.fieldEvents=newFieldEvents();this.fieldEvents.pacing=pacing;this.fieldEvents.stage=this.stage;}if(this.endless){this.prepareEndlessRound();return;}
  this.terrain?.setStage?.(this.terrainStage);
  const plan=campaign18Schedule(this.config as Campaign18StageConfig,this.seed);
  this.waves=mixCampaignWaves(plan.waves,this.stage,this.difficulty,this.seed);this.specialPlan=plan.specials.map(event=>({...event,stamp:this.enemyStamp(this.stage,event.at)}));this.nextSpecial=0;
  this.eventPlan=plan.events;this.stageWave=0;this.nextEvent=0;this.scheduledStage=this.stage;
  this.nextWave=this.stageStartedAt+(this.waves[0]?.at??Infinity);
  this.spawnCells=connectedSpawnCells(this.terrain,this.anchor,this.mapHalf,this.obstacles);
  if(this.campaign18Runtime?.stage!==this.stage||this.campaign18Runtime.difficulty!==this.difficulty)this.campaign18Runtime=campaign18Runtime(this.config as Campaign18StageConfig,plan);
  this.hiveWarningPoint=null;this.nextExpansionAt=plan.expansionHive&&!this.campaign18Runtime.expansionSpawned?this.stageStartedAt+plan.expansionHive.at:Infinity;
  if(plan.mainHive&&!this.hive){const expected=this.terrain?.definition?.hive,p=expected?this.spawnCells.filter(p=>this.terrain!.canOccupy(p,3)).sort((a,b)=>distance(a,expected)-distance(b,expected))[0]??this.eventPoint():this.spawnCells.reduce((a,b)=>b.z<a.z?b:a,{x:0,z:0}),hp=continuousMainHiveHp(this.difficulty,17/18);
   this.hive={id:this.nextId++,...p,hp,maxHp:hp,enemySpawn:this.enemyStamp(this.stage,0),armor:2,unitRadius:3,flying:false,attributes:['Armored','Biological','Structure'],owner:'zerg',race:'zerg',team:'enemy'};this.campaign18Runtime.spawned.mainHive+=this.campaign18Runtime.mainStructureBudget;
  }
  this.mainHiveNextBatchAt=Infinity;this.mainHivePending=[];
  planFirstBossLoot(this);
 }
 /** Campaign victory is a saved decision, never an automatic map switch. */
 chooseCampaignExit(action:'evacuate'|'endless'){
  if(this.phase!=='won'||this.stage!==18||this.endless||!this.runId)return false;
  if(action==='evacuate'){settleEquipment(this.starship.account,'success');this.phase='finished';this.endlessEntry=null;this.changed();return true;}
  return this.beginEndlessPreparation();
 }
 beginEndlessPreparation(){
  if(this.phase!=='won'||this.stage!==18||this.endless||!this.runId)return false;
  if(this.endlessEntry?.ready){this.phase='endless-ready';this.changed();return true;}
  if(!this.endlessEntry){this.endlessEntry={id:this.runId+':endless-entry',revision:0,ready:false};this.rewardRound='building';this.rewards=[];}
  this.phase='reward';this.rewardClaimed=false;
  if(this.expedition.draftWindow!==18)beginExpeditionWindow(this.expedition,17,18,this.talent('window_shop'),this.talent('free_purchase'));beginEquipmentWindow(this);
  this.rewards=this.rewards.length?this.rewards:this.rewardRound==='building'?developmentOffers(this):reinforcementOffers(this);this.changed();return true;
 }
 backFromEndlessPreparation(){if(!this.endlessEntry||!['reward','endless-ready'].includes(this.phase))return false;this.phase='won';this.changed();return true;}
 /** Pure placement plan. Every body is assigned before the campaign field is changed. */
 previewEndlessTransition(){
  const entry=this.endlessEntry,terrain=this.endlessTerrain;
  if(this.phase!=='endless-ready'||!entry?.ready||!this.runId||!(terrain instanceof FlatTerrain)||this.endless)return null;
  const occupied:{x:number;z:number;r:number}[]=this.endlessFortSites().map(([kind,p])=>({...p,r:kind==='bunker'?1.6:2}));
  const place=(radius:number,min:number,max:number,origin:Point={x:0,z:0})=>{for(let d=min;d<=max;d+=.75)for(let i=0;i<96;i++){const angle=i*2.399963229728653,p={x:origin.x+Math.cos(angle)*d,z:origin.z+Math.sin(angle)*d};if(!terrain.canOccupy(p,radius)||occupied.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<radius+q.r+.35))continue;occupied.push({...p,r:radius});return p;}return null;};
  const allies=new Map<number,Point>(),pods=new Map<number,Point>(),guards=new Map<number,Point>();
  for(const u of [...this.entities.values()].filter(u=>u.team==='player'&&u.hp>0).sort((a,b)=>a.id-b.id)){const p=place(u.unitRadius,2,10);if(!p)return null;allies.set(u.id,p);}
  for(const pod of this.pods.filter(p=>['falling','active','opening'].includes(p.status)).sort((a,b)=>a.id-b.id)){
   const p=place(pod.unitRadius,16,40);if(!p)return null;pods.set(pod.id,p);
   for(const id of [...pod.guardianIds].sort((a,b)=>a-b)){const guard=this.entities.get(id);if(!guard||guard.hp<=0)continue;const q=place(guard.unitRadius,6,10,p);if(!q)return null;guards.set(id,q);}
  }
  return {requestId:entry.id,expectedRevision:entry.revision,mapId:ENDLESS_MAP_ID,mapHash:this.mapIdentity(terrain),allies,pods,guards};
 }
 private endlessReadyToken:string|null=null;
 registerEndlessReadyToken(token:string){const plan=this.previewEndlessTransition();if(!plan||token!==`${plan.requestId}:${plan.expectedRevision}:${plan.mapHash}`)return false;this.endlessReadyToken=token;return true;}
 commitEndlessTransition(requestId:string,expectedRevision:number,readyToken:string){
  const plan=this.previewEndlessTransition();if(!plan||plan.requestId!==requestId||plan.expectedRevision!==expectedRevision||readyToken!==this.endlessReadyToken)return false;
  cancelExpandedEncounters(this,'success');cancelMissions(this);const terrain=this.endlessTerrain!;advanceStageLoot(this);
  for(const [id,u] of this.entities)if(u.team==='enemy'&&!plan.guards.has(id)){this.entities.delete(id);this.statuses.removeTarget(id);}
  for(const [id,p] of plan.allies){const u=this.entities.get(id)!;u.x=p.x;u.z=p.z;u.prev={...p};u.velocity={x:0,z:0};u.attackTarget=null;u.pendingTarget=null;u.windup=0;}
  for(const [id,p] of plan.guards){const u=this.entities.get(id)!;u.x=p.x;u.z=p.z;u.prev={...p};u.velocity={x:0,z:0};u.attackTarget=null;u.pendingTarget=null;}
  for(const [id,p] of plan.pods){const pod=this.pods.find(p=>p.id===id)!;pod.x=p.x;pod.z=p.z;}
  this.terrain=terrain;this.battlefield={mode:'endless',mapId:ENDLESS_MAP_ID,mapHash:plan.mapHash};this.anchor={x:0,z:0,facing:0};this.trail=[{x:0,z:0}];this.resetCommand();
  this.obstacles=[];this.pods=this.pods.filter(p=>['falling','active','opening'].includes(p.status));this.enemySpecials=new EnemySpecials(this);
  this.expansionHives.clear();this.hive=null;this.economicTargets.clear();this.pickups=[];this.specialStages.portal=null;this.fieldEvents.horde=null;this.fieldEvents.pickups=[];this.fieldEvents.attackUntil=0;this.fieldEvents.armorUntil=0;this.fieldEvents.roots.clear();this.fieldEvents.rootGenerations.clear();this.fieldEvents.rootPositions.clear();this.atomicMutation(()=>recoverBossLoot(this));this.rewardDrops=[];this.effects=[];this.weaponFlights=[];this.heroAttacks=newHeroAttackState();this.zergHeroes=newZergHeroRun();this.protossHeroes=newProtossHeroRun();this.heroAttackEvents=[];this.heroAuraMembership.clear();this.heroCasts=[];clearEquipmentHeroStage(this);this.expedition.weaponAreas=[];this.corrosionZones=[];this.ambientBacklog=[];this.campaign18Runtime=null;this.expedition.detectionFields=[];this.expedition.spells=[];this.hiveWarningPoint=null;
  this.endless={round:1,startedAt:this.time,elites:0,bosses:0,progress:{wave:0,elite:0,boss:0},retry:{elite:0,boss:0},last:{},pacing:initialEndlessPacing(this.difficulty)};
  this.stageElapsed=0;this.stageStartedAt=this.time;this.phase='battle';this.paused=false;this.endlessTransitionReceipt=requestId;this.endlessEntry=null;this.endlessReadyToken=null;relocateStageLoot(this);
  this.spawnCells=terrain.connectedLocations?.(this.anchor,.9,1.4)??[];this.expedition.support.unique.landing=null;this.placeEndlessFortifications();this.prepareEndlessRound();rebaseSwarmStage(this);beginZergEncounters(this,this.waves,this.stageStartedAt);this.announce('无尽战场 · 守住小队');return true;
 }
 /** Obsolete direct entry is deliberately unavailable without prepared assets. */
 startEndless(){return false;}
 private prepareEndlessRound(){if(this.terrain?.connectedLocations)this.spawnCells=this.terrain.connectedLocations(this.anchor,.9,1.4);this.waves=this.endless!.pacing?prepareEndlessWaveWindow(this.seed,this.endless!,this.difficulty):endlessWaveTemplate(this.seed,this.endless!.round,this.difficulty);this.stageWave=0;this.specialPlan=[];this.nextSpecial=0;this.eventPlan=endlessEconomicEvents(this.seed,this.endless!.round,this.endless!.pacing);this.nextEvent=0;this.scheduledStage=this.stage;this.nextWave=this.stageStartedAt+(this.waves[0]?.at??Infinity);if(this.endless!.round===1)this.nextExpansionAt=this.difficulty==='hell'?this.endless!.startedAt+ENDLESS.expansion.firstAt:Infinity;}
 private endlessFortSites():[Fortification['kind'],Point][]{return [['bunker',{x:0,z:-12}],['bunker',{x:12,z:0}],['bunker',{x:0,z:12}],['bunker',{x:-12,z:0}],['repair',{x:6,z:6}]];}
 private placeEndlessFortifications(){this.fortifications.clear();for(const [kind,point] of this.endlessFortSites()){const hp=kind==='bunker'?900:650,radius=kind==='bunker'?1.6:2;this.fortifications.set(this.nextId,{id:this.nextId++,...point,hp,maxHp:hp,armor:kind==='bunker'?2:1,unitRadius:radius,flying:false,attributes:['Armored','Mechanical','Structure'],owner:'terran',kind,nextActionAt:this.time});}}
 private endlessPodPoint(){const candidates=this.spawnCells.filter(p=>distance(p,this.anchor)>=4&&distance(p,this.anchor)<=11&&[...this.fortifications.values()].every(f=>f.hp<=0||distance(p,f)>f.unitRadius+3)&&this.pods.every(pod=>!['falling','active','opening'].includes(pod.status)||distance(p,pod)>pod.unitRadius+3));return {...(candidates[Math.floor(this.random()*candidates.length)]??this.eventPoint(4,11))};}
 private updateEndlessSpawns(dt:number){const state=this.endless!,pending=state.pending??={},elapsed=this.endlessElapsed;
   for(const source of ['elite','boss'] as const){let remainder=0;if(!pending[source]){const interval=ENDLESS[source].interval*(source==='elite'&&this.difficulty==='easy'?2:1),frequency=state.pacing?endlessRoundFrequency(state.round):0,from=frequency?Math.max(0,elapsed-dt)*frequency:endlessFrequencyIntegral(Math.max(0,elapsed-dt)),to=frequency?elapsed*frequency:endlessFrequencyIntegral(elapsed),due=from+(1-state.progress[source])*interval;state.progress[source]+= (to-from)/interval;remainder=frequency?Math.max(0,state.progress[source]-1):0;state.progress[source]=Math.min(1,state.progress[source]);if(state.progress[source]<1-1e-8)continue;pending[source]=endlessSpawnStamp(state,frequency?due/frequency:endlessFrequencyTime(due));}
    if(this.time<state.retry[source])continue;const n=source==='elite'?state.elites:state.bosses,types=source==='boss'?ENDLESS.bossTypes:ENDLESS.types,type=types[n%types.length],tier=source==='boss'&&n%3===2?'lord':source;
    if(this.spawnSpecial(type,tier,undefined,pending[source])){state.progress[source]=remainder;delete pending[source];}else state.retry[source]=this.time+1;
  }
 }
 eventPoint(min=6,max=Infinity,origin:Point=this.anchor){const candidates=this.spawnCells.filter(p=>distance(p,origin)>=min&&distance(p,origin)<=max);const pool=candidates.length?candidates:this.spawnCells;return {...(pool[Math.floor(this.random()*pool.length)]??{x:0,z:0})};}
 get hiveFrenzy(){return this.expansionHives.size>0;}
 enemyDamageFactor(u:Entity){if(u.owner!=='zerg')return armedDebuff(this,u).damage;const frenzy=this.hiveFrenzy?(u.enemyTier==='boss'||u.enemyTier==='lord' ? .1 : .2):0;return (1+Math.max(frenzy,this.auraDamage.get(u.id)??0))*armedDebuff(this,u).damage;}
 enemyAttackSpeedFactor(u:Entity){if(u.owner!=='zerg')return armedDebuff(this,u).damage;const frenzy=this.hiveFrenzy?(u.enemyTier==='boss'||u.enemyTier==='lord' ? .1 : .2):0;return (1+Math.max(frenzy,this.auraAttackSpeed.get(u.id)??0,this.statuses.value(u.id,'bloodlust',this.time)))*Math.max(.1,1-(this.time<(u.attackSlowUntil??0)?u.attackSlowFactor??0:0)-heroGroundSlow(this,u)-Math.max(eliteDebuffValue(this,u,'speed'),zergEliteDebuff(this,u,'speed'),protossEliteDebuff(this,u,'speed'),compositeEliteDebuff(this,u,'speed')));}
 private enemyMoveFactor(u:Entity){return this.hiveFrenzy&&u.owner==='zerg'?(u.enemyTier==='boss'||u.enemyTier==='lord' ? 1.05 : 1.1):1;}
 private expansionPoint(){const r=2.4,candidates=this.spawnCells.filter(p=>distance(p,this.anchor)>=12&&distance(p,this.anchor)<=24&&Math.abs(p.x)+r<this.mapHalf&&Math.abs(p.z)+r<this.mapHalf&&(!this.terrain||this.terrain.canOccupy(p,r))&&!blocked(p,r,this.obstacles)&&!this.pods.some(pod=>['falling','active','opening'].includes(pod.status)&&distance(p,pod)<6)&&![...this.expansionHives.values()].some(h=>distance(p,h)<8)&&(!this.hive||distance(p,this.hive)>8));
  return candidates.length?{...candidates[Math.floor(this.random()*candidates.length)]}:null;
 }
 private hiveSpawnPoint(hive:Body,serial:number){let bodies:Entity[]|undefined;for(let i=0;i<24;i++){const angle=(serial+i)*2.39996,r=hive.unitRadius+1.3+Math.floor(i/8)*.65,p={x:hive.x+Math.sin(angle)*r,z:hive.z+Math.cos(angle)*r};
   if(Math.abs(p.x)+.5>=this.mapHalf||Math.abs(p.z)+.5>=this.mapHalf||blocked(p,.5,this.obstacles)||this.terrain&&!this.terrain.canOccupy(p,.5)||!clearLine(hive,p,.5,this.obstacles,this.terrain)||(bodies??=[...this.entities.values()].filter(u=>u.hp>0&&!u.flying)).some(u=>distance(u,p)<u.unitRadius+.55))continue;return p;
  }return null;}
 private releaseHiveBatch(hive:Body,pending:ZergType[],stamp=this.enemyStamp()){let serial=0;while(pending.length&&this.enemyCount()<this.nonBossCapacity()){const p=this.hiveSpawnPoint(hive,serial++);if(!p)break;const u=this.addUnit(pending.shift()!,'zerg',p.x,p.z,1,'regular',stamp.stage,stamp);u.guardOrigin=true;}return !pending.length;}
 private updateHives(){
  if(!this.endless){this.updateCampaignHives();return;}
  if(this.difficulty==='hell'&&this.nextExpansionAt<Infinity){const profile=ENDLESS.expansion;
   if(this.time>=this.nextExpansionAt-profile.warningSeconds&&!this.hiveWarningPoint&&this.expansionHives.size<profile.maxAlive){this.hiveWarningPoint=this.expansionPoint();if(this.hiveWarningPoint)this.announce('扩张虫巢即将出现 · 5 秒');}
   if(this.time>=this.nextExpansionAt-1e-8){if(this.hiveWarningPoint&&this.expansionHives.size<profile.maxAlive){const p=this.hiveWarningPoint,hp=continuousExpansionHp(1,enemyGrowthSeconds(endlessSpawnStamp(this.endless!,this.nextExpansionAt-this.endless!.startedAt))),hive:ExpansionHive={id:this.nextId++,...p,hp,maxHp:hp,armor:profile.armor,unitRadius:2.4,flying:false,attributes:['Armored','Biological','Structure'],owner:'zerg',race:'zerg',team:'enemy',stage:this.stage,spawnedAt:this.time,nextBatchAt:this.time+profile.firstBatchDelay,batchSerial:0,pending:[],rewarded:false};this.expansionHives.set(hive.id,hive);this.announce('扩张虫巢出现 · 击毁以解除亢奋');}
    this.hiveWarningPoint=null;this.nextExpansionAt=this.endless!.startedAt+nextEndlessExpansion(this.endlessElapsed);
   }
  }
  for(const hive of this.expansionHives.values()){if(hive.hp<=0)continue;if(hive.nextBatchAt<=this.time+1e-8&&!hive.pending.length){hive.pending=expansionBatch(hive.stage,++hive.batchSerial);hive.pendingStamp=endlessSpawnStamp(this.endless!,hive.nextBatchAt-this.endless!.startedAt);}
   if(hive.pending.length&&this.releaseHiveBatch(hive,hive.pending,hive.pendingStamp)){hive.nextBatchAt=this.time+ENDLESS.expansion.batchInterval;hive.pendingStamp=undefined;}
  }
  if(this.hive&&this.hive.hp>0&&this.mainHiveNextBatchAt<=this.time+1e-8){if(!this.mainHivePending.length)this.mainHivePending=mainHiveBatch(++this.mainHiveBatch);
   if(this.releaseHiveBatch(this.hive,this.mainHivePending))this.mainHiveNextBatchAt=this.time+18;
  }
 }
 /** Campaign hives spend their finite stage reserve. */
 private updateCampaignHives(){const state=this.campaign18Runtime;if(!state)return;
  if(this.nextExpansionAt<Infinity){
   if(this.time>=this.nextExpansionAt-5&&!this.hiveWarningPoint&&this.expansionHives.size<2){this.hiveWarningPoint=this.expansionPoint();if(this.hiveWarningPoint){this.nextExpansionAt=Math.max(this.nextExpansionAt,this.time+5);this.announce('扩张虫巢即将出现 · 5 秒');}}
   if(this.time>=this.nextExpansionAt-1e-8){state.expansionSpawned=true;this.nextExpansionAt=Infinity;
    if(this.hiveWarningPoint&&this.expansionHives.size<2){const profile=expansionProfile(this.terrainStage),p=this.hiveWarningPoint,hp=continuousExpansionHp(campaignProgress(this.stage,this.stageElapsed,this.duration)),hive:ExpansionHive={id:this.nextId++,...p,hp,maxHp:hp,armor:profile.armor,unitRadius:2.4,flying:false,attributes:['Armored','Biological','Structure'],owner:'zerg',race:'zerg',team:'enemy',stage:this.terrainStage,spawnedAt:this.time,nextBatchAt:Infinity,batchSerial:0,pending:[],rewarded:false};this.expansionHives.set(hive.id,hive);state.expansionId=hive.id;state.spawned.expansionHive+=state.expansionStructureBudget;this.announce('扩张虫巢出现 · 本关仅此一座');}
    else state.withheld+=state.expansionStructureBudget;
    this.hiveWarningPoint=null;
   }
  }
  for(const batch of state.hiveBatches){const hive=batch.kind==='main'?this.hive:state.expansionId===null?undefined:this.expansionHives.get(state.expansionId);
   if(batch.kind==='expansion'&&!state.expansionSpawned)continue;
   if(!hive||hive.hp<=0){state.withheld+=batch.types.reduce((n,t)=>n+CAMPAIGN18_WEIGHTS[t],0);batch.types=[];continue;}
   if(batch.at>this.stageElapsed+1e-8)continue;
   let serial=0;while(batch.types.length&&this.enemyCount()<this.nonBossCapacity()){const type=batch.types[0],p=this.hiveSpawnPoint(hive,serial++);if(!p)break;batch.types.shift();const u=this.addUnit(type,'zerg',p.x,p.z,1,'regular',state.stage,this.enemyStamp(state.stage,batch.at));u.guardOrigin=true;state.spawned[batch.kind==='main'?'mainHive':'expansionHive']+=CAMPAIGN18_WEIGHTS[type];}
  }
  tickMainHive(this,TUNING.step);
 }
 exitShortTutorial(recipe:CampaignMapRecipe){
  if(!this.campaignRecipe?.lesson||recipe.lesson)return false;
  const dx=this.anchor.x,dz=this.anchor.z,campaign=campaignTerrain(recipe);
  const shifted=new WeakSet<object>(),shift=(p:Point)=>{if(shifted.has(p))return;shifted.add(p);p.x-=dx;p.z-=dz;};
  this.initialTerrain=campaign;this.terrain=campaign;this.initialObstacles=[];this.obstacles=[];this.seed=recipe.seed;campaign.setStage(this.terrainStage);
  this.anchor={...this.anchor,x:0,z:0};this.trail=[{x:0,z:0}];this.cancelOrder();this.navigation.clear();this.detours.clear();this.movementStall.clear();
  for(const u of this.entities.values()){shift(u);shift(u.prev);if(u.approachCharge)shift(u.approachCharge.goal);delete u.enemyRoute;}
  for(const p of [...this.pods,...this.pickups,...this.rewardDrops,...this.economicTargets.values()])shift(p);
  for(const target of this.economicTargets.values())shift(target.origin);
  // Keep authoritative in-flight hits and locked enemy warnings in the same
  // translated coordinate frame; their timers, damage and identities are unchanged.
  for(const flight of this.weaponFlights){for(const p of [flight.from,flight.point,flight.lastSeen,flight.source,flight.source.prev])shift(p);}
  for(const effect of this.effects){shift(effect);shift(effect.end);}
  for(const cast of this.enemySpecials.casts)for(const p of [cast.origin,cast.point,...cast.points])shift(p);
  for(const missile of this.enemySpecials.missiles){shift(missile);if(missile.visualFlight){shift(missile.visualFlight.origin);shift(missile.visualFlight.point);}}
  for(const zone of this.enemySpecials.acidZones)shift(zone.point);
  this.hash.rebuild([...this.entities.values(),...this.pods,...this.economicTargets.values()]);
  for(const u of this.entities.values())if(u.hp>0&&!u.flying&&!campaign.canOccupy(u,u.unitRadius)){const point=this.freePosition(u.unitType,this.anchor,1.5,12);if(point){u.x=point.x;u.z=point.z;u.prev={...point};}}
  for(const location of Object.values(this.starship.account.locations))if(location.kind==='ground'&&location.run===this.runId){location.x=(location.x??dx)-dx;location.z=(location.z??dz)-dz;}
  this.battlefield={mode:'campaign',mapId:CAMPAIGN_MAP_ID,mapHash:this.mapIdentity(campaign)};
  if(this.runConfig)this.runConfig={...this.runConfig,mapId:CAMPAIGN_MAP_ID,mapHash:this.mapIdentity(campaign),campaignMap:recipe};
  this.spawnCells=connectedSpawnCells(campaign,this.anchor,this.mapHalf,[]);this.prepareStage();this.resumeTutorialSchedule();this.input={x:0,z:0};this.changed();return true;
 }
 spawnShortTutorialElite(point:Point){return this.spawnCampaignSpecial({at:10,type:'roach',tier:'elite',role:'captain',budget:3,stamp:this.enemyStamp(this.stage,10)},point);}
 spawnTutorialCampaignBoss(point:Point){
  if(this.scheduledStage!==this.stage)this.prepareStage();
  const event=this.specialPlan.find(e=>e.tier==='boss'&&(e.sourceStage??this.stage)===this.stage);if(!event){const member=this.waves.flatMap(e=>e.members??[])[0];if(!member)return undefined;return this.addUnit(member.type,'zerg',point.x,point.z,1,'regular',this.stage,member.stamp);}
  return this.spawnCampaignSpecial(event,point);
 }
 resumeTutorialSchedule(){
  if(this.scheduledStage!==this.stage)this.prepareStage();
  const seen=this.expedition.tutorial?.guided?.bosses??{};
  this.specialPlan=this.specialPlan.slice(this.nextSpecial).filter(e=>!(e.tier==='boss'&&seen[String(e.sourceStage??this.stage)])&&(e.at>this.stageElapsed||e.tier==='boss'));this.nextSpecial=0;
  while(this.waves[this.stageWave]?.at<=this.stageElapsed)this.stageWave++;
  this.nextWave=this.stageStartedAt+(this.waves[this.stageWave]?.at??Infinity);
  while(this.eventPlan[this.nextEvent]?.at<=this.stageElapsed)this.nextEvent++;
  if(this.phase==='reward'){
   if(this.rewardRound==='building'&&!this.expedition.developmentBought){this.expedition.directionOffers={};this.expedition.developmentQuotes={};if(this.expedition.building){this.expedition.building.offers={};this.expedition.building.quotes={};this.expedition.building.frozenTarget=null;}this.rewards=this.generateDevelopmentOffers(this.draftWindowKey);}
   else if(this.rewardRound==='random'&&!this.expedition.draftTaken){this.rewards=[];this.rewards=reinforcementOffers(this);}
  }
 }
 private spawnCampaignSpecial(event:Campaign18Special,point?:Point){if(this.enemyCount()>=(event.tier==='boss'?TUNING.enemyCap:this.nonBossCapacity()))return undefined;const radius=SC2_UNITS[event.type].unitRadius*TUNING.unitScale*(event.tier==='elite'?1.2:1.7),candidates=this.spawnCells.filter(p=>distance(p,this.anchor)>8&&!blocked(p,radius,this.obstacles)&&(!this.terrain||this.terrain.canOccupy(p,radius))),p=point??candidates[Math.floor(this.random()*candidates.length)];if(!p)return undefined;
  const sourceStage=event.sourceStage??this.stage,stamp=event.stamp??this.enemyStamp(sourceStage,event.at),u=this.addUnit(event.type,'zerg',p.x,p.z,1,'special',sourceStage,stamp);u.enemyTier=event.tier;u.enemyName=SC2_UNITS[event.type].zh+(event.role==='captain'?' · 精英队长':' · 主要首领');u.visualScale=event.tier==='elite'?1.2:1.7;u.unitRadius=radius;u.specialReady=this.time+2;
  this.configureEnemySpecial(u,event.tier,stamp);
  if(this.campaign18Runtime&&sourceStage===this.stage){this.campaign18Runtime.spawned.specials+=event.budget;if(this.stage===18&&event.tier==='boss'&&event.type==='ultralisk')this.campaign18Runtime.finalBossId=u.id;}return u;
 }
 private updateFortifications(){if(!this.endless||!this.fortifications.size)return;
  for(const fort of this.fortifications.values()){if(this.starship.forts.has(fort.id)||fort.supportUntil!==undefined||fort.ravenUntil!==undefined||fort.hp<=0||fort.nextActionAt>this.time+1e-8)continue;
   if(fort.kind==='bunker'){let target:Body|undefined,closest=Infinity;this.hash.query(fort,12,b=>{if(b.owner!=='zerg'||b.hp<=0)return;const d=distance(fort,b);if(d>10+b.unitRadius||d>=closest||this.terrain&&!this.terrain.lineOfFire(fort,b,false,b.flying))return;target=b;closest=d;},'zerg');
    fort.nextActionAt=this.time+.8;if(target){this.hit(target,18,[],1,'terran');this.effect('shot',fort,target,.1,.16);this.stats.shots++;}
   }else {const damaged:Body[]=[...this.fortifications.values(),...this.allies().filter(u=>canReceiveRecovery(u)&&u.attributes.includes('Mechanical'))].filter(b=>b.id!==fort.id&&b.hp>0&&b.hp<b.maxHp&&distance(fort,b)<=6+b.unitRadius&&(!this.terrain||this.terrain.lineOfFire(fort,b)));
    damaged.sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id-b.id);const patient=damaged[0];fort.nextActionAt=this.time+.2;if(patient){const healed=Math.min(patient.maxHp-patient.hp,2.4);patient.hp+=healed;this.stats.healed+=healed;this.recordCombatRecovery(undefined,patient,healed);this.effect('heal',fort,patient,.1,.2);}
   }
  }
 }
 private updateAuras(){if(this.time<this.nextAuraUpdate)return;this.nextAuraUpdate=this.time+.25;this.auraArmor.clear();this.auraDamage.clear();this.auraAttackSpeed.clear();
  for(const source of this.entities.values())if(source.hp>0&&(source.owner==='zerg'||this.starship.captured.has(source.id))){
   if(source.unitType==='roach'&&source.enemyTier==='elite'&&(source.enemyLevel??1)>=3)this.hash.query(source,5,b=>{if(b.owner!==source.owner||b.hp<=0||b.attributes.includes('Structure'))return;const target=this.entities.get(b.id);if(!target||target.enemyTier==='boss'||target.enemyTier==='lord'||!clearLine(source,target,0,this.obstacles,this.terrain))return;this.auraArmor.set(target.id,Math.max(this.auraArmor.get(target.id)??0,2));},source.owner);
   if(source.enemyTier==='lord'&&source.lordTrait)this.hash.query(source,6,b=>{if(b.id===source.id||b.owner!=='zerg'||b.hp<=0||b.attributes.includes('Structure'))return;const target=this.entities.get(b.id);if(!target||target.enemyTier==='boss'||target.enemyTier==='lord'||!clearLine(source,target,0,this.obstacles,this.terrain))return;
    if(source.lordTrait==='zeal'){this.auraDamage.set(target.id,Math.max(this.auraDamage.get(target.id)??0,.2));this.auraAttackSpeed.set(target.id,Math.max(this.auraAttackSpeed.get(target.id)??0,.2));}
    if(source.lordTrait==='carapace')this.auraArmor.set(target.id,Math.max(this.auraArmor.get(target.id)??0,3));
    if(source.lordTrait==='regen')target.hp=Math.min(target.maxHp,target.hp+target.maxHp*.0025);
   },'zerg');
  }
 }
 addCorrosionZone(source:number,points:Point[],damage:number,owner?:Body['owner']){const zone={source,owner:owner??'zerg',points:points.map(p=>({...p})),damage:damage*.05,until:this.time+3,nextTick:this.time+.5};this.corrosionZones.push(zone);if(owner==='terran')this.starship.packetOwners.set(zone,{owner,source});}
 private updateCorrosionZones(){this.zoneSlowed.clear();const active=[] as typeof this.corrosionZones;
  for(const zone of this.corrosionZones){const ownership=this.starship.packetOwners.get(zone),owner=zone.owner??ownership?.owner??'zerg',targetOwner=owner==='terran'?'zerg':'terran';if(zone.until<=this.time)continue;active.push(zone);const hits=new Set<number>();
   for(const p of zone.points)this.hash.query(p,3,b=>{if((funRelation(this,this.entities.get(zone.source),b,owner,zone.source)??b.owner===targetOwner)&&b.hp>0&&!b.flying&&distance(p,b)<=1+b.unitRadius){this.zoneSlowed.add(b.id);hits.add(b.id);}},this.encounters.expanded.short||this.encounters.expanded.queen?undefined:targetOwner);
   if(this.time+1e-8>=zone.nextTick){for(const id of hits){const body=this.body(id);if(body&&body.hp>0)this.hitOverTime(body,zone.damage,[],1,owner,0,1,zone.source);}zone.nextTick+=.5;}
  }this.corrosionZones=active;
 }
 nearbyPoint(origin:Point,radius:number,angle:number,bodyRadius=.6){for(let n=0;n<24;n++){const a=angle+n*.4,r=radius*(1-Math.floor(n/8)*.23),p={x:origin.x+Math.sin(a)*r,z:origin.z+Math.cos(a)*r};if(Math.abs(p.x)<this.mapHalf-bodyRadius&&Math.abs(p.z)<this.mapHalf-bodyRadius&&!blocked(p,bodyRadius,this.obstacles)&&clearLine(origin,p,bodyRadius,this.obstacles,this.terrain))return p;}return this.eventPoint(1,radius+3,origin);}
 random=()=>{this.rngState=(Math.imul(1664525,this.rngState)+1013904223)>>>0;return this.rngState/4294967296;};
 changed(){if(this.mutationDepth){this.mutationChanged=true;return;}updateTutorial(this);this.revision++;if(this.endlessEntry&&this.phase==='reward')this.endlessEntry.revision++;for(const fn of this.listeners)fn();}
 announce(text:string){this.notice=text;this.noticeUntil=this.time+7;this.changed();}
 start(starterHero?:HeroId,contentPlan?:RunConfig['contentPlan']){if(this.phase!=='menu')return false;
  const equipmentCheck=canBeginEquipmentRun(this.starship.account,this.selectedRace);if(!equipmentCheck.ok){this.announce(equipmentCheck.error);return false;}
  if(!this.permanentProfile.selectRace(this.selectedRace))return false;
  const frozen=this.permanentProfile.freezeRun();
  if(talentRank(frozen.levels,this.selectedRace,'hero_support')){
   if(!starterHero||!HERO_IDS_BY_RACE[this.selectedRace].includes(starterHero as never)||!this.canAcquireHero(starterHero)){this.announce('请选择本族可用的开局英雄');return false;}
  }
  this.expedition.talentPreset=this.permanentProfile.activePreset;
  this.runConfig={...(contentPlan?{contentPlan}:{}),rulesId:RUN_RULES,race:this.selectedRace,difficulty:this.difficulty,campaignId:'campaign-18',seed:this.seed,mapId:this.initialTerrain instanceof RadialTerrain?CAMPAIGN_MAP_ID:'campaign-kairos-v1',mapHash:this.mapIdentity(this.initialTerrain),frozenTalents:frozen,...(this.initialTerrain instanceof RadialTerrain?{campaignMap:this.initialTerrain.recipe}:{})};
  const growth=this.talent('self_growth'),mercenary=this.talent('mercenary'),support=this.talent('tank_support');
  this.nextEliteGrowthAt=growth?(growth===1?240:120):Infinity;this.nextMercenaryAt=mercenary?(mercenary===1?180:90):Infinity;this.nextTankSupportAt=support?[Infinity,75,50,35][support]:Infinity;
  if(this.expedition.race==='zerg'&&!this.expedition.zerglingPairs.length){const lings=this.familyBodies('zergling');for(let i=0;i<lings.length;i+=2){const p=joinPair(this,lings[i]);if(lings[i+1])joinPair(this,lings[i+1],p.id);else p.birthPending=true;}}this.allies().forEach(u=>this.refreshStats(u));this.runId=globalThis.crypto?.randomUUID?.()??String(Date.now())+'-'+String(this.random());
  const equipment=startStarshipRun(this);if(!equipment.ok){this.announce(equipment.error);return false;}
  beginTutorial(this);
  this.phase='battle';beginZergEncounters(this,this.waves,this.stageStartedAt);if(talentRank(frozen.levels,this.selectedRace,'hero_support')){this.acquireHero(starterHero!);this.acquireHero(starterHero!);}initializeEquipmentMembers(this);tickAdvancedEquipmentSupport(this);deployEquipmentFortifications(this);registerEquipmentRoster(this);if(!this.sandbox)this.updateProduction(0);this.changed();return true;
 }
 allies(){const allies:Entity[]=[];for(const u of this.entities.values())if(u.owner==='terran'&&u.hp>0&&!u.heldBy&&!u.summonKind&&u.temporaryKind!=='shop-nydus'&&(!this.missions.scope||u.mission?.holdout&&u.mission.taskId===this.missions.scope))allies.push(u);return allies;}
 enemyCount(){let n=0;for(const u of this.entities.values())if(u.owner==='zerg'&&u.hp>0)n++;return n;}
 private enemyStamp(stage=this.stage,elapsed=this.stageElapsed):EnemySpawnStamp {return this.endless?endlessSpawnStamp(this.endless,this.endlessElapsed):{stage,progress:campaignProgress(stage,stage===this.stage?elapsed:0,campaign18StageConfig(stage,this.difficulty).durationSeconds),density:1};}
 addUnit(unitType:CombatUnitType,owner:'terran'|'zerg',x:number,z:number,rank=1,origin:EnemyOrigin='regular',spawnStage=this.stage,stamp:EnemySpawnStamp=this.enemyStamp(spawnStage),scope?:'zerg-swarm'|'doomsday-gundam'){
  const d=SC2_UNITS[unitType];const occupied=new Set(owner==='terran'?this.allies().filter(a=>a.unitType===unitType&&a.temporaryKind!=='doomsday-gundam').map(a=>a.slot):[]);let slot=0;while(occupied.has(slot)||owner==='terran'&&!scope&&swarmReservesSlot(this,unitType,slot))slot++;
  const u:Entity={id:this.nextId++,unitType,owner,race:combatRace(unitType),team:owner==='terran'?'player':'enemy',x,z,prev:{x,z},
   hp:d.maxHp,maxHp:d.maxHp,armor:d.armor,moveSpeed:d.movementSpeed,attackRange:d.attackRange,weaponDamage:d.attackDamage,weaponCooldown:0,attackPeriod:d.attackPeriod,attackFacing:Math.PI/2,
   attackTarget:null,facing:Math.PI/2,velocity:{x:0,z:0},unitRadius:d.unitRadius*TUNING.unitScale,rank,attributes:[...d.attributes],flying:d.flying,
   slot:owner==='terran'?slot:0,trailIndex:Math.max(0,this.trail.length-1),action:'spawn',mode:'tank',desiredMode:'tank',modeTimer:0,
   windup:0,attackLock:0,pendingTarget:null,lastShotAt:-100,nextShotAt:0,shotInterval:d.attackPeriod,repositionUntil:0,aimStartedAt:null,energy:unitType==='medivac'?HEAL.startEnergy:0,maxEnergy:HEAL.maxEnergy,energyRegen:HEAL.regen,healRate:HEAL.hpPerSecond,healTarget:null,bileCooldown:3,
   guardianPod:null,stimUntil:0,deadAt:null,bornAt:this.time,thinkAt:0,distanceWalked:0};
  if(unitType==='dark_templar')u.cloaked=true;
  if(unitType==='reaver'&&u.team==='player')psiMember(u).ammo=REAVER_MAGAZINE.starts;
  if(scope){u.temporary=true;u.temporaryKind=scope;}
  else inheritZergSixSeat(this,u);
  if(!isAirHeroType(unitType))this.refreshStats(u,true);if(owner==='zerg'){
   u.enemyOrigin=origin;u.enemySpawn={...stamp};u.pandora=this.funShop.levels.pandora>0&&!this.specialStages.active;
   if(origin==='regular'){
    const p=stamp.progress,endlessRound=stamp.endlessRound??(stamp.endlessSeconds===undefined?undefined:1+Math.floor(stamp.endlessSeconds/60));
    const growth=enemySpawnGrowth(this.difficulty,spawnStage,origin,endlessRound,p,enemyGrowthSeconds(stamp));u.rank=growth.rank;
    if(unitType==='zergling')u.maxHp=continuousLingHp(p);
    if(unitType==='roach')u.armor+=this.difficulty==='easy'?(spawnStage>=8?1:0):clamp01(p*18/7);
    if(unitType==='baneling'){const b=clamp01(p*18/8);u.maxHp=linear(d.maxHp,35,b);if(this.difficulty!=='easy')u.moveSpeed*=1+.3*b;}
    u.moveSpeed*=this.difficulty==='easy'?campaign18StageConfig(spawnStage,this.difficulty).speed*(unitType==='baneling'&&spawnStage>=9?1.3:1):linear(1,1.2,p);
    u.maxHp=Math.min(1e100,u.maxHp*growth.health)*stamp.density;u.hp=u.maxHp;u.weaponDamage=Math.min(1e100,u.weaponDamage*growth.damage)*stamp.density;u.attackPeriod=Math.max(TUNING.step,u.attackPeriod/growth.attackSpeed);u.moveSpeed*=growth.move;u.armor=(u.armor+growth.armor)*stamp.density;
   }
   u.nativeStatScale={hp:u.maxHp/d.maxHp,damage:d.attackDamage>0?u.weaponDamage/d.attackDamage:1,period:u.attackPeriod/d.attackPeriod,move:u.moveSpeed/d.movementSpeed,armor:u.armor-d.armor};
   if(origin!=='special')applyPandoraStats(u);
  }initializeAutoMode(this,u);this.entities.set(u.id,u);if(owner==='terran'&&this.order?.kind==='move')this.movePending.add(u.id);return u;
 }
 configureEnemySpecial(u:Entity,tier:EnemyTier,stamp:EnemySpawnStamp){
  if(u.unitType==='lurker'){u.nativeMode=u.desiredNativeMode='lurker_burrowed';u.cloaked=true;u.moveSpeed=0;u.attackRange=unitData(u).attackRange;}
  const d=unitData(u),profile=continuousSpecialProfile(this.difficulty,u.unitType as SpecialType,tier,stamp,{hp:d.maxHp,damage:d.attackDamage,period:d.attackPeriod,armor:d.armor});
  u.pandoraStats=false;u.hp=u.maxHp=profile.hp;u.armor=profile.armor;u.weaponDamage=profile.damage;u.attackPeriod=profile.period;u.specialDamageMultiplier=profile.skillDamage;u.moveSpeed*=profile.move;u.enemyLevel=profile.level;
  u.nativeStatScale={hp:u.maxHp/d.maxHp,damage:d.attackDamage>0?u.weaponDamage/d.attackDamage:profile.skillDamage,period:u.attackPeriod/d.attackPeriod,move:d.movementSpeed>0?u.moveSpeed/d.movementSpeed:1,armor:u.armor-d.armor};applyPandoraStats(u);
 }
 spawnSpecial(type:SpecialType,tier:EnemyTier,position?:Point,stamp:EnemySpawnStamp=this.enemyStamp()){clearExperienceFor(this,1,tier==='elite'?this.nonBossCapacity():TUNING.enemyCap);if(this.enemyCount()>=(tier==='elite'?this.nonBossCapacity():TUNING.enemyCap))return undefined;const scale=tier==='elite'?1.2:1.7,radius=SC2_UNITS[type].unitRadius*TUNING.unitScale*scale;
  const candidates=position?[]:(this.terrain?.connectedLocations?.(this.anchor,radius,radius)??this.spawnCells).filter(p=>!blocked(p,radius,this.obstacles)&&(!this.terrain||this.terrain.canOccupy(p,radius))&&distance(p,this.anchor)>8);
  const p=position??candidates[Math.floor(this.random()*candidates.length)];if(!p||blocked(p,radius,this.obstacles)||this.terrain&&!this.terrain.canOccupy(p,radius))return undefined;
  const u=this.addUnit(type,'zerg',p.x,p.z,1,'special',stamp.stage,stamp);u.enemyTier=tier;u.enemyName=ENEMY_NAMES[tier][type];u.visualScale=scale;u.unitRadius=radius;u.specialReady=this.time+2;this.configureEnemySpecial(u,tier,stamp);
  if(tier==='lord'){const traits=['zeal','carapace','regen'] as const;u.lordTrait=traits[Math.floor(this.random()*traits.length)];u.enemyName+=' · '+['I','II','III','IV','V'][u.enemyLevel!-1]+'阶领主 · '+({zeal:'狂热',carapace:'甲壳',regen:'再生'})[u.lordTrait];}
  else if(tier==='elite')u.enemyName+=' · '+['I','II','III','IV','V'][u.enemyLevel!-1];
  if(this.endless){const serial=tier==='elite'?++this.endless.elites:++this.endless.bosses;u.endlessLevel=serial;u.enemyName+=' · 无尽 '+(stamp.endlessRound??(1+Math.floor((stamp.endlessSeconds??0)/60)));}
  return u;
 }
 growth(u:Entity){return isProtossHero(u.heroId)?{...heroStats(u.rank),health:protossHeroGrowth(u.rank).health,damage:protossHeroGrowth(u.rank).damage,attackSpeed:1/protossHeroGrowth(u.rank).period,armor:protossHeroGrowth(u.rank).armor}:u.heroId?heroStats(u.rank):bioJungleGrowth(this,u)??mechanicalGrowth(this,u);}
 refreshStats(u:Entity,fill=false){
  if((u.burrowTactic||u.burrowReadyAt!==undefined)&&!supportsBurrowTactics(u,this)){
   u.burrowTactic=undefined;u.burrowReadyAt=undefined;
  }
  if(u.arcIndependent)return;if(u.alienLarva||this.expedition?.plague?.converted[u.id])return;if(u.temporaryKind==='shop-nydus')return;if(u.arenaHero||u.arenaElite)return;if(u.encounter?.base||u.fun?.fixedStats||u.heldBy)return;if(refreshFleetShip(u)||refreshHoldout(this,u,fill))return;observeTeamAuraSource(this,u);if(refreshEquipmentProjection(this,u,fill)||refreshAdvancedEquipmentBody(this,u,fill)||refreshCapturedEquipment(this,u,fill))return;
  if(bioFollowerStats(this,u,fill)||refreshInterceptorStats(this,u,fill))return;
  const oldUnity=u.unityStats,priorHp=u.hp,priorShield=u.shield??0;if(oldUnity)detachUnityStats(u);
  if(u.heroId)refreshExpeditionHero(this,u,fill);
  else {for(const other of syncPair(this,u)){observeTeamAuraSource(this,other);refreshExpeditionStats(this,other,false);rememberGroundHeroBuff(this,other);}refreshExpeditionStats(this,u,fill);}
  if(this.expedition.unity)attachUnityStats(this,u,oldUnity?priorHp:u.hp,oldUnity?priorShield:(u.shield??0),fill);
  rememberGroundHeroBuff(this,u);if(hasWings(this,u)){u.winged=true;u.flying=u.wingAir??(u.wingHeight??1)>=1;}
 }
 heroEntity(id:HeroId){const record=this.heroes.get(id);return record?.entityId!==null&&record?.entityId!==undefined?this.entities.get(record.entityId):undefined;}
 canAcquireHero(id:HeroId){return canAcquireExpeditionHero(this,id);}
 acquireHero(id:HeroId){return acquireExpeditionHero(this,id);}
 private deployHero(record:HeroRecord,revival:boolean){return deployExpeditionHero(this,record,revival);}
 revivalCost(rank:number){const base=heroRevivalCost(rank),factor=1-.1*this.talent('permanent_discount');return factor===1?base:{minerals:Math.max(1,Math.ceil(base.minerals*factor)),gas:Math.max(1,Math.ceil(base.gas*factor))};}
 canReviveHero(id:HeroId){const h=this.heroes.get(id),cost=h?this.revivalCost(h.rank):null;return this.phase==='reward'&&!!h&&!this.starship.life.pending.has(h.entityId??-1)&&!h.revivePaid&&!h.awaitingSpawn&&!(this.heroEntity(id)?.hp)&&this.wallet.minerals>=cost!.minerals&&this.wallet.gas>=cost!.gas;}
 reviveHero(id:HeroId){if(!this.canReviveHero(id))return false;const h=this.heroes.get(id)!,cost=this.revivalCost(h.rank);if(!spend(this.wallet,cost))return false;h.revivePaid=true;this.economyTotals.purchases.minerals+=cost.minerals;this.economyTotals.purchases.gas+=cost.gas;this.changed();return true;}
 private deployPendingHeroes(newStage=false){for(const h of this.heroes.values()){if(newStage&&h.revivePaid)h.awaitingSpawn=true;if(h.awaitingSpawn)this.deployHero(h,h.revivePaid);}}
 canCastHero(id:HeroId,battleView?:BattleView){if(specialMovementOnly(this))return false;return canCastExpeditionHero(this,id,battleView);}
 castHero(id:HeroId,battleView?:BattleView){if(specialMovementOnly(this))return false;const unit=this.heroEntity(id);if(unit&&talentTransferContains(this,unit.id))cancelTransfer(this);return castExpeditionHero(this,id,battleView);}
 private resolveHeroCasts(){resolveExpeditionHeroCasts(this);}
 eliteOwned(id:EliteId){return this.allies().find(u=>u.eliteId===id&&!u.temporary);}
 canAcquireElite(id:EliteId){return canAcquireExpeditionElite(this,id);}
 eliteVariants(family:FamilyId){return Object.values(ELITES).filter(elite=>elite.family===family&&this.canAcquireElite(elite.id)).sort((a,b)=>a.id.localeCompare(b.id));}
 resolveEliteVariant(family:FamilyId|undefined,variantId?:EliteId):EliteId|null {if(!family)return null;const variants=this.eliteVariants(family);if(variantId)return variants.some(elite=>elite.id===variantId)?variantId:null;return variants.length===1?variants[0].id:null;}
 eliteCandidates(id:EliteId){return this.ordinaryUnits(ELITES[id].family).filter(u=>!u.heldBy&&this.ordinaryCapacity(ELITES[id].family)-(this.soldierCap(u.unitType as UnitType)-u.rank)>=this.reservedRanks(ELITES[id].family));}
 get eliteChoice(){return this.pendingElites.find(id=>this.eliteCandidates(id).length>0);}
 get requiresEliteChoice(){return !!this.eliteChoice;}
 acquireElite(id:EliteId,targetRank?:5){if(!this.canAcquireElite(id))return false;const owned=this.eliteOwned(id);if(owned){owned.rank=targetRank??owned.rank+1;this.refreshStats(owned);}else if(this.expedition.build?.main==='doomsday'?availableNewBodies(this,ELITES[id].family)>0:this.familySeatCount(ELITES[id].family)<this.familyCap(ELITES[id].family)){
  const type=ELITES[id].family,pos=this.freePosition(type,this.anchor);if(!pos)return false;
  const u=this.addFamilyMember(type,pos);u.eliteId=id;u.rank=targetRank??u.rank;u.modelKey=ELITES[id].model;u.specialReady=this.time+15;this.refreshStats(u);if(ELITES[id].family==='reaper'){const hunter=this.eliteOwned('reaper.3');if(hunter)absorbCurrentReapers(this,hunter);}this.announce(ELITES[id].name+' · 已加入队伍');
 }else {this.pendingElites.push(id);this.announce(ELITES[id].name+' · 选择替换队员；已付费增援优先保留');}this.changed();return true;}
 replaceWithElite(id:EliteId,targetId:number,targetRank?:5){if(!this.pendingElites.includes(id)||!this.eliteCandidates(id).some(u=>u.id===targetId))return false;const u=this.entities.get(targetId)!;u.eliteId=id;u.rank=targetRank??1;u.modelKey=ELITES[id].model;u.specialReady=this.time+15;this.refreshStats(u);if(id==='reaper.3')absorbCurrentReapers(this,u);this.pendingElites=this.pendingElites.filter(e=>e!==id);this.changed();return true;}
 attackHit(u:Entity,target:Body,damage:number,bonuses:{attribute:string;amount:number}[],hits=1,shieldBonus=0,primary=true,crit=1,frozen?:{enemyFactor:number;apm:boolean;ordinary?:boolean;armorPen?:number;direct?:boolean;plaguePrimary?:boolean}){
  const arcRoot=u.arcShot&&this.expedition.archaeology?.shots[u.arcShot.key]&&frozen?.ordinary!==false&&!this.starship.combat.derivedDepth?u.arcShot:undefined;
  const weak=this.expedition.archaeology?.weakness[target.id];
  if(weak&&weak.until>this.time&&'bornAt' in target&&weak.born===target.bornAt&&primary&&u.team==='player'&&frozen?.ordinary!==false&&!this.starship.combat.derivedDepth)damage*=1+[0,.10,.14,.18][arcRank(this,'O03')];
  if(arcRoot){damage*=arcRoot.factor;shieldBonus*=arcRoot.factor;bonuses=bonuses.map(b=>({...b,amount:b.amount*arcRoot.factor}));}
  if(u.unityShot?.assist&&'unitType' in target){const e=target as Entity,loss=unityDerived(this,u.unityShot.assist,u,e,damage*hits*crit);collectPhrase(this,u.unityShot.phrase,e,loss);return;}
  if(this.expedition.unity&&u.unityShot&&frozen?.ordinary!==false&&!this.starship.combat.derivedDepth){
   const contact=primary&&'unitType' in target?prepareUnityContact(this,u,target as Entity):1;const power=u.unityShot.factor*contact;damage*=power;shieldBonus*=power;bonuses=bonuses.map(b=>({...b,amount:b.amount*power}));}
  if(primary&&u.psi?.charge&&this.expedition.psionic)damage*=u.psi.charge;const mechanical=doomsdayDirectPacket(u,(primary||!!frozen?.direct)&&frozen?.ordinary!==false);if(mechanical){damage*=mechanical.damageFactor;bonuses=bonuses.map(b=>({...b,amount:b.amount*mechanical.damageFactor}));}if(this.expedition.plague&&primary){const shot=u.plagueShot,add=shot?.gain??plagueBonus(this,u,'attack'),loss=shot?.loss??plagueLoss(this,u,'attack');damage=(damage+add)*(1-loss);bonuses=bonuses.map(b=>({...b,amount:b.amount*(1-loss)}));}
  const previousPacket=this.missions.packetSource;this.missions.packetSource=u;try{rememberObservationSource(this,u);const source=u.swarmAttack,swarmNative=primary&&source?.target===target.id&&source.round===u.shotSequence&&frozen?.ordinary!==false&&this.starship.combat.derivedDepth===0;const factor=(swarmNative?swarmDirectFactor(this,u,target):1)*((primary||!!frozen?.direct)&&frozen?.ordinary!==false?bioNativeFactor(this,u,target):1)*(primary?heroMainFactor(u,target)*protossMainFactor(this,u,target):1)*eliteMainFactor(u,target)*zergEliteMainFactor(u,target)*protossEliteMainFactor(u,target)*(frozen?.enemyFactor??this.enemyDamageFactor(u)),before=target.hp,beforeShield=(this.entities.get(target.id)?.shield??0),penetration=Math.max(equipmentWeaponPenetration(this,u,target),frozen?.armorPen??0,arcRoot&&primary&&'unitType' in target?firstWedge(this,u,target as Entity):0,mechanical?.penetration??0,dehakaPenetration(u),(u.owner==='zerg'||this.starship.captured.has(u.id))&&u.unitType==='hydralisk'&&(u.enemyTier==='elite'||u.enemyTier==='lord')&&u.enemyLevel&&u.enemyLevel>=3?[0,0,.25,.35,.4][u.enemyLevel-1]:0),scaled=bonuses.map(b=>({...b,amount:b.amount*factor*crit}));if(primary&&frozen?.ordinary!==false&&u.unitType==='evolution_xenomorph')alienAttack(this,u,target);if(primary){zergBeforePrimary(this,u,target);armedPounce(this,u,target);}noteEquipmentWeaponPacket(this,u,damage,bonuses,factor,primary);const fury=doomsdayFuryFraction(this,u,primary||!!frozen?.direct);this.hit(target,damage*factor*crit*(1-fury),scaled.map(b=>({...b,amount:b.amount*(1-fury)})),hits,u.owner,.5,penetration,u.id,false,false,shieldBonus*factor*crit*(1-fury),frozen?.ordinary??true,false,false,{direct:primary||!!frozen?.direct,swarmOrigin:swarmNative?source:undefined});if(fury&&target.hp>0)this.hit(target,damage*factor*crit*fury,scaled.map(b=>({...b,amount:b.amount*fury})),hits,u.owner,0,1,u.id,false,false,shieldBonus*factor*crit*fury,false);
  const nativeHealthLoss=Math.max(0,before-target.hp),nativeVitalLoss=nativeHealthLoss+Math.max(0,beforeShield-(this.entities.get(target.id)?.shield??0));
  if((primary||!!frozen?.direct)&&frozen?.ordinary!==false)bioNativeHit(this,u,target,u.weaponDamage*(u.bio?.stableDamageShare??1)*unitData(u).attacks,nativeHealthLoss,nativeVitalLoss,primary);
  if(!primary&&u.unitType==='reaver'&&this.expedition.psionic&&nativeVitalLoss>0&&'unitType' in target){const live=this.entities.get(u.id);if(live)psiRangeReturn(this,live,target as Entity,'weapon:'+u.shotSequence);}
  doomsdayNativeHit(this,u,target,damage*factor*crit,scaled,primary||!!frozen?.direct,nativeVitalLoss);
  if(this.expedition.unity&&primary&&frozen?.ordinary!==false&&!this.starship.combat.derivedDepth&&nativeVitalLoss>0&&'unitType' in target){
   const live=this.entities.get(u.id);if(live&&live.bornAt===u.bornAt)unityImpact(this,live,target as Entity,damage*(u.unitType==='mothership'?4:hits)*factor,nativeVitalLoss,'weapon:'+u.shotSequence,false,u.unityShot);
  }
  if(arcRoot&&primary&&nativeVitalLoss>0&&'unitType' in target){
   const roundHits=u.arcForm==='megalith'?3:u.unitType==='mothership'?4:hits;
   const bonusHit=bonuses.reduce((n,b)=>n+(target.attributes.includes(b.attribute)?b.amount:0),beforeShield>0?shieldBonus:0);
   arcWeaponHit(this,u,target as Entity,(damage+bonusHit)*roundHits*factor*crit);
  }
  if(this.expedition.psionic&&primary&&frozen?.ordinary!==false&&!this.starship.combat.derivedDepth&&nativeVitalLoss>0&&'unitType' in target){const live=this.entities.get(u.id);if(live){const round=u.shotSequence;psiNativeHit(this,live,target as Entity,damage*(u.unitType==='mothership'?4:hits)*factor,false,'weapon:'+round);}}
  applyEquipmentTrueHit(this,u,target,hits,crit);if(primary)equipmentVeilAttack(this,u,target,damage*factor,bonuses.map(b=>({...b,amount:b.amount*factor})),this.starship.attacks.get(u)?.hits??hits,crit);if(this.expedition.plague&&primary&&(frozen?.ordinary!==false||frozen.plaguePrimary)&&'unitType' in target)plagueHit(this,u,target as Entity,nativeHealthLoss,nativeVitalLoss,damage*hits*factor*crit);
  if(target.owner===u.owner)return;
  protossEliteAfterHit(this,u,target,nativeVitalLoss,primary);
  zergEliteAfterHit(this,u,target,primary,nativeHealthLoss);
  if(primary){recordMutation(this,u,target,damage*factor*hits);uniquePrimary(this,u,target,(damage+bonuses.reduce((v,b)=>v+(target.attributes.includes(b.attribute)?b.amount:0),0))*factor);}
  if(primary)protossPrimary(this,u,target,nativeVitalLoss);
  if(primary)zergPrimary(this,u,target,damage*hits*factor*crit);
  if(primary)heroExtraHits(this,u,target,damage*(u.heroId==='yamato_battlecruiser'?2:hits)*factor*crit);
  if(primary&&target.hp>0&&(frozen?.apm??((talentModifiers(this,u).apmDuplicate??0)>0)))this.hit(target,damage*hits*factor*crit*1.15,scaled.map(b=>({...b,amount:b.amount*hits*1.15})),1,u.owner,.5,penetration,u.id,false,false,shieldBonus*hits*factor*crit*1.15,true);
  eliteAfterHit(this,u,target,damage*crit*(frozen?.enemyFactor??this.enemyDamageFactor(u)),hits,primary,bonuses.map(b=>({...b,amount:b.amount*crit*(frozen?.enemyFactor??this.enemyDamageFactor(u))})));
  const e=this.entities.get(target.id);if(e&&e.hp>0&&(u.owner==='zerg'||this.starship.captured.has(u.id))&&u.unitType==='roach'&&(u.enemyTier==='elite'||u.enemyTier==='lord')&&(u.enemyLevel??1)>=2){this.applyStatus(e,u,'acidArmor',[0,1,1.5,2,3][(u.enemyLevel??1)-1],4);}
 }finally{this.missions.packetSource=previousPacket;}
 }
 private updateElite(u:Entity,dt:number){if(revisedElite(u)||revisedZergElite(u)||revisedProtossElite(u))return;if(u.eliteId==='marine.1'&&u.stimUntil>this.time)u.hp=Math.min(u.maxHp,u.hp+u.maxHp*.01*dt);if(u.eliteId==='tank.1'){const baseRange=expeditionAttackRange(this,u);if(u.mode==='siege'&&u.modeTimer<=0){u.siegeSince??=this.time;u.attackRange=baseRange+Math.min(3,Math.floor((this.time-u.siegeSince)/3));}else {u.siegeSince=undefined;u.attackRange=baseRange;}}}
 reservedRanks(type:UnitType){return paidReservations(this,type)+reservedEliteRanks(this,type);}
 familyBodies(type:UnitType){return [...this.entities.values()].filter(u=>u.owner==='terran'&&u.hp>0&&u.unitType===type&&!u.heroId&&!u.temporary&&equipmentRosterMember(this,u));}
 familyUnits(type:UnitType){return rosterMembers(this,this.familyBodies(type));}
 familySeatCount(type:UnitType){return (this.expedition?.psionic?[...this.entities.values()].filter(u=>u.unitType===type&&u.psi?.spirit&&u.psi.spirit.until>this.time).length:0)+(this.expedition?.bio?.appointments?.filter(a=>a.body.unitType===type).length??0)+this.familyUnits(type).length+reservedEliteSeats(this,type)+zergRevivalSeats(this,type)+equipmentReservedSeats(this,type)+swarmReservedSeats(this,type);}
 adoptRescuedElite(u:Entity){
  if(!u.eliteId||!this.canAcquireElite(u.eliteId))return false;const twin=u.unitType==='zergling'?this.freePosition('zergling',u,.65,3):null;if(u.unitType==='zergling'&&!twin)return false;const id=u.eliteId,hp=u.hp/u.maxHp,shield=(u.shield??0)/(u.maxShield||1);u.temporary=false;u.mission=undefined;
  if(u.unitType==='zergling'){const pair=joinPair(this,u);pair.eliteId=id;u.eliteId=id;const second=this.addUnit('zergling','terran',twin!.x,twin!.z,u.rank);joinPair(this,second,pair.id);second.modelKey=u.modelKey;this.refreshStats(second);second.hp=second.maxHp*hp;second.weaponCooldown=u.weaponCooldown;}
  this.refreshStats(u);u.hp=u.maxHp*hp;u.shield=(u.maxShield??0)*shield;if(id==='reaper.3')absorbCurrentReapers(this,u);this.changed();return true;
 }
 addFamilyMember(type:UnitType,p:Point,rank=1){return type==='zergling'?createPair(this,p,rank):this.addUnit(type,'terran',p.x,p.z,rank);}
 ordinaryUnits(type:UnitType){return this.familyUnits(type).filter(u=>!u.eliteId&&!u.heldBy);}
 cultivationUnits(type:UnitType){return this.familyUnits(type).filter(u=>!u.heldBy&&!u.arcSphere&&(!u.eliteId||mechanicalMemberCap(this,u)>5)&&u.rank<mechanicalMemberCap(this,u));}
 ordinaryCapacity(type:UnitType){if(type==='reaper'&&this.eliteOwned('reaper.3'))return 5;const units=this.cultivationUnits(type),cap=this.soldierCap(type);return Math.max(0,doomsdayBodyLimit(this,type)-this.familySeatCount(type))*cap+units.reduce((n,u)=>n+mechanicalMemberCap(this,u)-u.rank,0);}
 availableCapacity(type:UnitType){if(!this.expedition.familySlots.includes(type))return Math.max(0,doomsdayBodyLimit(this,type)-this.reservedRanks(type));return Math.max(0,this.ordinaryCapacity(type)-this.reservedRanks(type));}
 freePosition(type:CombatUnitType,origin:Point,min=.8,max=8){const radius=SC2_UNITS[type].unitRadius*TUNING.unitScale,air=SC2_UNITS[type].flying;
  let bodies:Entity[]|undefined;
  for(let r=min;r<=max;r+=.5)for(let i=0;i<20;i++){const p={x:origin.x+Math.sin(i*Math.PI/10)*r,z:origin.z+Math.cos(i*Math.PI/10)*r};if(Math.abs(p.x)+radius>=this.mapHalf||Math.abs(p.z)+radius>=this.mapHalf||!air&&!clearLine(origin,p,radius,this.obstacles,this.terrain)||(bodies??=[...this.entities.values()].filter(u=>u.hp>0&&!isExperience(u)&&u.flying===air)).some(u=>distance(u,p)<u.unitRadius+radius+.12)||!air&&this.pods.some(pod=>['active','opening'].includes(pod.status)&&distance(pod,p)<pod.unitRadius+radius+.12)||!air&&[...this.fortifications.values()].some(f=>distance(f,p)<f.unitRadius+radius+.3))continue;return p;}return null;
 }
 reinforce(type:UnitType,p:Point){const same=this.cultivationUnits(type);
  if(this.expedition.build?.main==='doomsday'?availableNewBodies(this,type)>0:this.familySeatCount(type)<this.familyCap(type))return this.addFamilyMember(type,p,1);
  same.sort((a,b)=>a.rank-b.rank||a.id-b.id);const lowest=same[0];if(!lowest)throw Error('No legal cultivation recipient');if(lowest.rank<mechanicalMemberCap(this,lowest)){lowest.rank++;this.refreshStats(lowest);}return lowest;
 }
 capacity(type:UnitType){return this.availableCapacity(type)>0;}
 productionCost=(type:UnitType)=>{const q=productionQuote(this,type);return {minerals:q.minerals,gas:q.gas};};
 updateProduction(dt:number){updateExpeditionProduction(this,dt,!this.sandbox);}
 podPurpose(type:UnitType,count=1){const added=Math.min(count,this.familyCap(type)-this.familySeatCount(type)),promoted=Math.min(count-added,Math.max(0,this.ordinaryCapacity(type)-added));return [added?'新增 '+added:'',promoted?'晋升 '+promoted:''].filter(Boolean).join(' / ')||'培养已满';}
 trySpawnPod(type:UnitType,position?:Point,jobId=0,quantity=1,freeConscript=false){const p=findCarrierLanding(this,type,position);return p?this.spawnPod(type,p,jobId,quantity,freeConscript):null;}
 spawnPod(type:UnitType,position?:Point,jobId=0,quantity=1,freeConscript=false){const p=findCarrierLanding(this,type,position),c=this.config;
  if(!p)throw Error('没有合法的载体落点；请保留订单等待重试');
  this.nextGuardCounts=campaign18GuardCounts(this.stage,this.difficulty,this.campaign18Runtime?this.campaign18Runtime.guardSerial++:0).counts;
  const guardTypes:UnitType[]=CAMPAIGN18_ENEMIES.flatMap(t=>Array<Campaign18Special['type']>((this.nextGuardCounts as import('../data/campaign18').Campaign18Counts)[t]).fill(t));
  const pod:Pod={number:++this.podSerial,id:this.nextId++,...p,hp:c.podHp,maxHp:c.podHp,armor:TUNING.podArmor,unitRadius:1.25,flying:false,attributes:['Armored','Structure'],owner:'terran',unitType:type,
   createdAt:this.time,landedAt:this.time+ECONOMY.landingSeconds,guardianIds:new Set(),guardTypes,status:'falling',resolvedAt:null,recruitId:null,jobId,stage:this.stage,passengers:Array.from({length:quantity},()=>({status:'waiting',entityId:null})),nextExitAt:0,freeConscript};this.pods.push(pod);
  this.announce(SC2_UNITS[type].zh+' 增援即将落地');return pod;
 }
 /** Capacity is shared by guards, waves and swarm; retain slots for the scheduled Bosses. */
 detachMissionOrder(id:number){this.movePending.delete(id);this.navigation.delete(id);this.detours.delete(id);}
 get extraZergWavesEnabled(){return this.autoWaves&&!this.sandbox&&!guided(this)&&!shortLesson(this)&&Number.isFinite(this.duration)&&this.stage>=1&&this.stage<=18;}
 get missionAutoEnabled(){return !this.sandbox&&this.autoWaves&&!this.fieldEvents.horde;}
 replacementWindowSafe(){return !this.specialStages.active&&!this.paused&&!this.requiresPlayerDecision&&this.phase==='battle'&&!this.endless&&this.stage>=4&&this.stage<=18&&this.duration-this.stageElapsed>=20&&!majorEventBusy(this)&&!this.hive&&!this.expansionHives.size&&this.nextExpansionAt>this.time+25&&!this.specialPlan.slice(this.nextSpecial).some(e=>e.at<=this.stageElapsed+20)&&!this.pods.some(p=>p.status==='falling'||p.guardianIds.size<p.guardTypes.length);}
 missionWaveMembers(){return ((this.stageWave===0?this.endless?.pacing?.previousWave?.members:undefined)??this.waves[Math.max(0,this.stageWave-1)]?.members??this.waves.find(w=>w.members?.length)?.members??[]).map(m=>({...m,stamp:{...m.stamp},resources:{...m.resources}}));}
 missionOrdinaryHp(type:UnitType,stamp:EnemySpawnStamp){const d=SC2_UNITS[type],g=enemySpawnGrowth(this.difficulty,stamp.stage,'regular',undefined,stamp.progress,0);return d.maxHp*g.health*stamp.density;}
 missionEnemyCapacity(){return this.nonBossCapacity();}
 private nonBossCapacity(){
  if(!this.autoWaves||this.sandbox)return TUNING.enemyCap;
  const reserved=this.endless?1:6-Math.floor(this.stage/3)+this.specialPlan.slice(this.nextSpecial).filter(e=>e.tier==='boss').length;
  return Math.max(0,TUNING.enemyCap-reserved);
 }
 private releasePodGuards(p:Pod,slots?:number,hordePulse=false){
  if(this.fieldEvents.horde&&!hordePulse||p.status==='falling'||p.guardianIds.size>=p.guardTypes.length)return slots??0;
  p.guardSpawn??=this.enemyStamp();
  if(slots===undefined)clearExperienceFor(this,p.guardTypes.length-p.guardianIds.size);
  slots??=Math.max(0,this.nonBossCapacity()-this.enemyCount());
  // guardianIds retain dead guard IDs, so their size is the saved release cursor.
  while(p.guardianIds.size<p.guardTypes.length&&slots>0){
   const i=p.guardianIds.size,horde=this.fieldEvents.horde,t=horde?replacementType(horde.kind,horde.spawned):p.guardTypes[i],pos=carrierGuardPosition(this,p,t,i);if(!pos)break;const stamp=horde?{...this.enemyStamp(),density:replacementDensity(horde.spawned)}:p.guardSpawn,e=this.addUnit(t,'zerg',pos.x,pos.z,1,'regular',stamp.stage,stamp);if(horde){horde.spawned++;horde.replaced++;this.stats.ambientSpawned++;e.enemyResources={minerals:stamp.density,gas:stamp.density};}
   e.guardianPod=p.status==='destroyed'?null:p.id;e.guardOrigin=true;if(p.stage>=4&&i===0)e.detector=true;p.guardianIds.add(e.id);slots--;
  }
  return slots;
 }
 /** Guard identities and recipes survive; replacements share the current pulse's birth budget. */
 releaseReplacementGuards(budget:number){
  if(!this.fieldEvents.horde)return 0;const initial=Math.min(budget,Math.max(0,this.nonBossCapacity()-this.enemyCount()));let slots=initial;
  for(const pod of this.pods){slots=this.releasePodGuards(pod,slots,true);if(!slots)break;}return initial-slots;
 }
 private releaseWaitingPodGuards(){
  if(!this.fieldEvents.horde)clearExperienceFor(this,this.pods.reduce((n,p)=>n+(p.status==='falling'?0:p.guardTypes.length-p.guardianIds.size),0));
  let slots=Math.max(0,this.nonBossCapacity()-this.enemyCount());if(!slots)return;
  for(const p of this.pods){slots=this.releasePodGuards(p,slots);if(!slots)break;}
 }
 landPod(p:Pod){if(p.status!=='falling')return;if(!validCarrierLanding(this,p.unitType,p,p.id)){const next=findCarrierLanding(this,p.unitType,undefined,p.id);if(next){p.x=next.x;p.z=next.z;}p.landedAt=this.time+1;return;}p.status='active';p.landedAt=this.time;this.releasePodGuards(p);
  this.visual('pod-land',p);this.announce(SC2_UNITS[p.unitType].zh+' 降落仓遭到围攻');
 }
 spawnEconomic(kind:'egg'|'drone',position?:Point){const p=position??this.eventPoint(5),hp=kind==='egg'?ECONOMY.eggHp:ECONOMY.droneHp;
  const target:EconomicTarget={id:this.nextId++,...p,origin:{...p},hp,maxHp:hp,armor:0,unitRadius:kind==='egg'?.65:.55,attributes:kind==='egg'?['Biological','Structure']:['Light','Biological'],owner:'zerg',flying:false,kind,createdAt:this.time,expiresAt:kind==='egg'?this.time+ECONOMY.eggSeconds:null,resolvedAt:null,status:'active',facing:0};this.economicTargets.set(target.id,target);if(kind==='egg')this.announce('发现被困 '+RESCUE_PRESENTATION[this.expedition.race].workerName+' · 30 秒内击破虫卵');return target;
 }
 updateEconomy(dt:number){if(!this.sandbox&&!guided(this)){const f=incomeFactor(this.difficulty)*(1+.20*this.talent('mining_master')),workerFactor=1+equipmentValue(this,'worker_efficiency'),m=(ECONOMY.passive.minerals+this.workers*ECONOMY.perWorker.minerals*workerFactor)*dt*f,g=(ECONOMY.passive.gas+this.workers*ECONOMY.perWorker.gas*workerFactor)*dt*f;this.wallet.minerals+=m;this.wallet.gas+=g;this.economyTotals.passive.minerals+=m;this.economyTotals.passive.gas+=g;}
  for(const e of this.economicTargets.values()){if(e.status!=='active')continue;
   if(e.kind==='egg'&&this.time>=e.expiresAt!-1e-8){e.status='expired';e.hp=0;e.resolvedAt=this.time;this.stats.workersLost++;this.visual('egg-expired',e);this.announce(RESCUE_PRESENTATION[this.expedition.race].workerName+' 未能获救');}
   else if(e.kind==='drone'){const goal={x:e.origin.x+Math.sin(this.time*.24+e.id)*1.2,z:e.origin.z+Math.cos(this.time*.24+e.id)*1.2},dx=goal.x-e.x,dz=goal.z-e.z;e.facing=turn(e.facing,Math.atan2(dx,dz),dt*3);translate(e,{x:dx*dt,z:dz*dt},e.unitRadius,false,this.obstacles,this.mapHalf,this.terrain);}
  }
 }
 body(id:number|null):Body|undefined {if(id===null)return;const econ=this.economicTargets.get(id);return this.entities.get(id)??this.specialStages.active?.resources.get(id)??this.missions.bodies.get(id)??(econ?.status==='active'?econ:undefined)??this.pods.find(p=>p.id===id&&(p.status==='active'||p.status==='opening'))??this.expansionHives.get(id)??this.fortifications.get(id)??(this.hive?.id===id?this.hive:undefined);}
 targetAllowed(u:Entity,b:Body){if(!experienceContactAllowed(this,u,b)||!corruptTargetAllowed(this,u,b))return false;if(this.specialStages.active?.escaped.has(b.id)||specialMovementOnly(this))return false;if(this.specialStages.active?.resources.has(b.id))return u.owner==='terran'&&b.hp>0&&validAttackTarget(this,u,b);if(!encounterTargetAllowed(this,u,b))return false;if(u.owner==='terran'&&this.missions.fleet.ceasefire&&!this.missions.fleet.committed)return false;if(u.mission?.holdout&&u.mission.center&&distance(b,u.mission.center)>4+u.attackRange+b.unitRadius)return false;const task=this.missions.bodies.get(b.id);if(task)return task.hp>0&&!task.resolved&&!task.invulnerable&&task.owner!==u.owner&&validAttackTarget(this,u,b)&&(task.role==='repair'||task.role==='hive'||task.role==='egg');return validAttackTarget(this,u,b);}
 armorAura(target:Body){return this.auraArmor.get(target.id)??0;}
 effectiveArmor(target:Body){const acid=this.statuses.value(target.id,'acidArmor',this.time);const base=Math.max(0,((target.armor+((this.entities.get(target.id)?.doomsday?.nanoArmorUntilTick??0)>this.tick?2:0))*(1-Math.max(eliteDebuffValue(this,target,'armor'),zergEliteDebuff(this,target,'armor'),compositeHeroDebuff(this,target,'armorReduction'),compositeEliteDebuff(this,target,'armor')))+this.armorAura(target))*fieldArmorFactor(this,target)-Math.max(Math.min(3,acid),armedDebuff(this,target).armor)-corrosionArmor(this,target)-((this.entities.get(target.id)?.six?.armorUntil??0)>this.time?TERRAN_SIX_NATIVE.raven.reduction:0));const s=this.expedition?.plague,u=s?this.entities.get(target.id):undefined;return u?(base+plagueBonus(this,u,'armor'))*(1-plagueLoss(this,u,'armor')):base;}
 edgeDistance(a:Body,b:Body){return Math.max(0,distance(a,b)-a.unitRadius-b.unitRadius);}
 hasAttackLine(u:Entity,b:Body){return (!this.terrain||this.attackLines.clear(this.terrain,this.stage,u,b))&&(!(revisedElite(u)||revisedZergElite(u)||revisedProtossElite(u))||u.flying||b.flying||clearLine(u,b,0,this.obstacles));}
 canFireAt(u:Entity,b:Body,tolerance=0){if(u.burrowTactic&&u.burrowTactic.phase!=='relocating')return false;const d=this.edgeDistance(u,b);return funFlightReady(u,b)&&eliteCanFire(this,u)&&zergEliteCanFire(this,u)&&(unitData(u).targetType!=='none'&&!(u.unitType==='lurker'&&u.owner!=='terran'&&u.nativeMode!=='lurker_burrowed'))&&u.unitType!=='medivac'&&this.targetAllowed(u,b)&&d<=(u.arcForm==='stone-guardian'?guardianFireRange(this,u,b)+1e-8:(u.unitType==='cyclone'&&u.six?.lock===b.id?Math.max(u.attackRange,TERRAN_SIX_NATIVE.cyclone.maintainRange):u.attackRange)+tolerance)&&d>=(u.mode==='siege'||revisedElite(u)&&u.eliteId==='tank.1'?SIEGE.minRange:0)&&this.hasAttackLine(u,b)&&(u.unitType!=='reaver'||scarabCanReach(this,u,b));}
 findTarget(u:Entity,range:number,defenseOnly=false){const specialTarget=funPriorityTarget(this,u)??encounterPriorityTarget(this,u);if(specialTarget)return specialTarget;let best:Body|undefined,score=Infinity,tier=Infinity;const candidates:Candidate[]=[];
  if(u.mission?.rescueAttacker){const r=this.missions.active?.rescue,near=r?.friends.map(id=>this.entities.get(id)).filter((b):b is Entity=>!!b&&this.targetAllowed(u,b)&&this.hasAttackLine(u,b)).sort((a,b)=>distance(u,a)-distance(u,b))[0];if(near)return near;}
  const repair=this.missions.active?.kind==='repair'&&this.missions.active.phase==='active'?this.missions.bodies.get(this.missions.active.bodyIds[0]):undefined;if(u.owner==='zerg'&&repair&&this.targetAllowed(u,repair)&&(!this.terrain||this.terrain.walkLine(u,repair,0)))return repair;
  const armedTaunt=armedTauntTarget(this,u);if(armedTaunt)return armedTaunt;
  if(u.armed&&(u.armed.cardId==='B06'||u.armed.cardId==='O02'&&u.unitType==='battlecruiser')){const air=[...this.entities.values()].filter(b=>b.flying&&this.targetAllowed(u,b)&&this.edgeDistance(u,b)<=range&&this.hasAttackLine(u,b)).sort((a,b)=>distance(u,a)-distance(u,b)||a.id-b.id)[0];if(air)return air;}
  this.hash.query(u,range+3,b=>{
   if(!funAutoTargetAllowed(this,u,b)||!this.targetAllowed(u,b)||defenseOnly&&this.economicTargets.has(b.id))return;
   let s=distance(u,b);const edge=Math.max(0,s-u.unitRadius-b.unitRadius),inRange=edge<=u.attackRange&&edge>=(u.mode==='siege'?SIEGE.minRange:0);
   if(defenseOnly&&!inRange)return;
   if(u.owner==='terran'){
    if(u.mode==='siege'&&edge<SIEGE.minRange)return;
    s=meleeAttacker(u)?distance(u,b)-(inRange?4:0):autoTargetScore(u,b,this.marchDirection,inRange,this.economicTargets.has(b.id));
   }
   if(revisedZergElite(u)&&u.eliteId==='queen.3'&&this.allies().some(a=>a.hp>0&&a.hp<a.maxHp&&distance(a,b)<=3+b.unitRadius))s-=6;
   if(u.owner==='zerg'&&this.missions.bodies.get(b.id)?.role==='repair')s-=10000;
   if(u.guardianPod&&b.id===u.guardianPod)s-=u.id%3===0?0:8;
   // Expensive terrain sampling only matters when this candidate can beat the current choice.
   const blade=u.team==='player'&&u.unitType==='dark_templar'&&!u.heroId&&!u.eliteId;
   // A committed blade has to finish closing the last fraction of a tile. Prefer
   // contact over a new back-line threat; the planner still checks routes and overkill.
   if(blade)s=edge-(u.attackTarget===b.id?.72:0);
   else if(squadActor(u))s-=threatPreference(this,u,b);
   const squad=squadActor(u);
   // A reachable swing needs no approach slot. Keep target roles within each
   // band, so a melee body can fight its way through a screen of enemies.
   const contact=squad&&meleeAttacker(u)&&inRange&&this.canFireAt(u,b);
   const priority=blade?(inRange?0:edge<=1?1:2):squad?responsibility(this,u,b):0;
   const role=contact?priority-4:priority;
   if((squad||role<tier||role===tier&&s<score)&&(contact||!(u.team==='player'&&this.engagement.unavailable(u.id,b.id,this.time)))&&(contact||this.hasAttackLine(u,b)||u.team==='player'&&u.mode!=='siege'&&(meleeAttacker(u)?!manualMovement(this,u):this.anchorStoppedFor>.15)&&distance(b,this.anchor)<=TUNING.softLeash+Math.max(3,u.attackRange))){if(squad){candidates.push({target:b,role,score:s});candidates.sort((a,b)=>a.role-b.role||a.score-b.score||a.target.id-b.target.id);if(candidates.length>8)candidates.pop();}if(role<tier||role===tier&&s<score){score=s;tier=role;best=b;}}
  },this.encounters.expanded.short||this.encounters.expanded.queen?undefined:u.owner==='terran'?'zerg':'terran');return squadActor(u)?planTarget(this,u,candidates):best;
 }
 /** Attackers join visible squad fights using their own weapon and traversal. */
 private squadCombatTarget(u:Entity):Body|undefined {
  if(u.team!=='player'||u.weaponDamage<=0||u.mode==='siege'||manualMovement(this,u)||!meleeAttacker(u)&&this.anchorStoppedFor<=.15)return;
  const legal=(b:Body|undefined):b is Body=>!!b&&this.targetAllowed(u,b)&&(!this.engagement.unavailable(u.id,b.id,this.time)||meleeAttacker(u)&&this.canFireAt(u,b))&&distance(b,this.anchor)<=TUNING.softLeash+Math.max(3,u.attackRange);
  const current=this.body(u.attackTarget);if(!squadActor(u)&&legal(current)&&(meleeAttacker(u)?this.canFireAt(u,current):(this.movementStall.get(u.id)??0)<.8||this.canFireAt(u,current)))return current;
  let best:Body|undefined=this.findTarget(u,TUNING.softLeash+u.attackRange);
  if(best&&!legal(best))best=undefined;
  for(const ally of squadActor(u)||meleeAttacker(u)?[]:this.movementAllies??this.allies()){const candidate=this.body(ally.attackTarget);if(legal(candidate)&&(!best||responsibility(this,u,candidate)<responsibility(this,u,best)||responsibility(this,u,candidate)===responsibility(this,u,best)&&distance(u,candidate)<distance(u,best)))best=candidate;}
  return best;
 }
 applyStatus(target:Entity,source:Entity|number,kind:StatusKind,value:number,duration:number){const hostile=typeof source==='number'||source.owner==='zerg',id=typeof source==='number'?source:source.id,strength=this.difficulty==='easy'&&hostile?.7:1;return this.statuses.apply(target.id,id,kind,value*strength,duration,this.time);}
 private qualifiedKill(sourceId?:number){let source=sourceId===undefined?undefined:this.entities.get(sourceId);
  if(source?.summonKind==='interceptor'){
   const child=source,owner=child.rewardOwnerId===undefined?undefined:this.entities.get(child.rewardOwnerId);
   if(child.team!=='player'||child.rewardSourceKind==='temporary'||!child.rewardSourceKind||child.rewardOwnerId!==child.summonOwnerId)return false;
   source=owner&&owner.bornAt===child.rewardOwnerGeneration&&owner.team==='player'&&!owner.temporary&&owner.hp>0?owner:undefined;
  }else if(!source||source.team!=='player'||source.hp<=0||source.temporary||source.summonKind)return false;
  if(source&&!source.heroId&&!source.eliteId&&!isAirHeroType(source.unitType)&&(!isZergSixBody(source.unitType)||isZergSixFamily(source.unitType))&&!(isSupportCombatType(source.unitType)&&source.temporary)){
   const members=this.ordinaryUnits(source.unitType).filter(u=>!u.arcSphere&&u.rank<this.soldierCap(u.unitType as UnitType)),eligible=members.filter(u=>this.availableCapacity(u.unitType as UnitType)>0),candidate=this.talent('battle_review')?eligible.sort((a,b)=>a.rank-b.rank||a.id-b.id)[0]:eligible.find(u=>u.id===source!.id||!!u.pairId&&u.pairId===source!.pairId);
   const mentor=this.familyUnits(source.unitType).some(u=>!!u.eliteId&&u.hp>0&&!u.temporary),chance=.02*(this.talent('experience_summary')+this.talent('battle_review'))+(mentor?.04*this.talent('teach_experience'):0);
   if(candidate&&chance>0&&this.random()<chance){candidate.rank++;this.refreshStats(candidate);}
  }
  if(this.talent('reinforcement')&&this.time>=this.nextFreePodAt){
   const pool=this.expedition.familySlots.filter(f=>availableFamily(this,f)&&this.capacity(f)).map(f=>({family:f,missing:this.familyMemberCap(f)-this.familySeatCount(f),average:this.ordinaryUnits(f).reduce((sum,u)=>sum+u.rank,0)/Math.max(1,this.ordinaryUnits(f).length)})).sort((a,b)=>b.missing-a.missing||a.average-b.average||a.family.localeCompare(b.family));
   if(pool.length&&this.random()<.02*this.talent('reinforcement')){this.expedition.pendingFreeDeliveries.push({family:pool[0].family,jobId:this.nextJob++,retryAt:this.time});this.nextFreePodAt=this.time+45;}
  }
  if(this.talent('proliferate')&&this.allies().filter(u=>u.temporaryKind==='proliferate'&&u.hp>0).length<this.talent('proliferate')){
   const candidates=(this.expedition.race==='terran'?['marine','marauder']:this.expedition.race==='zerg'?['zergling','roach']:['zealot','adept']).filter(f=>availableFamily(this,f as FamilyId)) as UnitType[];
   if(candidates.length&&this.random()<.01*this.talent('proliferate')){const index=this.expedition.temporaryOrdinaryCursor++%candidates.length,type=candidates[index],p=this.freePosition(type,this.anchor,.8,6);if(p){const u=this.addUnit(type,'terran',p.x,p.z,5);u.temporary=true;u.temporaryKind='proliferate';u.temporaryUntil=this.time+30;this.refreshStats(u,true);}}
  }
  return true;
 }
 private issueEliteRescue(target:EconomicTarget){const rank=this.talent('elite_scout');if(!rank)return;const receipt=`${this.runId}:worker:${target.id}`;
  if(this.expedition.eliteRescueCompleted.includes(receipt)||this.expedition.eliteRescueRights.some(right=>right.receipt===receipt))return;
  const candidates=plannedElites(worldContent(this),Object.values(ELITES)).filter(elite=>this.canAcquireElite(elite.id)&&!this.expedition.eliteRescueRights.some(right=>ELITES[right.eliteId as EliteId]?.family===elite.family));
  const fresh=candidates.filter(elite=>!this.familyUnits(elite.family).some(unit=>unit.eliteId&&!unit.temporary)),pool=fresh.length?fresh:candidates;
  if(!pool.length||identityRoll(this,'scout/chance',this.random,target.id)>=.10*rank)return;
  const families=[...new Set(pool.map(elite=>elite.family))].sort(),family=families[Math.floor(identityRoll(this,'scout/family',this.random,target.id)*families.length)],variants=pool.filter(elite=>elite.family===family).sort((a,b)=>a.id.localeCompare(b.id)),selected=variants[0];
  if(!selected)return;this.expedition.eliteRescueRights.push({receipt,eliteId:selected.id});this.announce(selected.name+' · 精英救援权可领取或放弃');this.changed();
 }
 private updateTalentSupport(){
  if(this.time>=this.nextEliteGrowthAt){const pool=rosterMembers(this,this.allies()).filter(u=>u.eliteId&&u.rank<mechanicalMemberCap(this,u)).sort((a,b)=>a.rank-b.rank||a.id-b.id);if(pool[0]){pool[0].rank++;this.refreshStats(pool[0]);this.announce(ELITES[pool[0].eliteId!].name+' · 自我成长晋升');}this.nextEliteGrowthAt=this.time+(this.talent('self_growth')===1?240:120);}
  if(!this.missions.fleet.ceasefire&&this.time>=this.nextMercenaryAt){const families=this.expedition.race==='terran'?['marine','marauder','reaper']:this.expedition.race==='zerg'?['zergling','roach','hydralisk']:['zealot','stalker','immortal'];
   const candidates=families.filter(f=>availableFamily(this,f as FamilyId)).map(f=>{const variants=plannedElites(worldContent(this),Object.values(ELITES).filter(e=>e.family===f));return variants[Math.floor(identityRoll(this,'mercenary/'+f,this.random)*variants.length)];}).filter((e):e is typeof ELITES[EliteId]=>!!e);
   if(candidates.length&&!this.allies().some(u=>u.temporaryKind==='mercenary'&&u.hp>0)){const elite=candidates[this.expedition.temporaryEliteCursor++%candidates.length],p=this.freePosition(elite.family,this.anchor,.8,6);if(p){const u=this.addUnit(elite.family,'terran',p.x,p.z,5);u.eliteId=elite.id;u.modelKey=elite.model;u.temporary=true;u.temporaryKind='mercenary';u.temporaryUntil=this.time+80;this.refreshStats(u,true);this.announce(elite.name+' · 雇佣兵抵达');}}
   this.nextMercenaryAt=this.time+(this.talent('mercenary')===1?180:90);}
  tickTalentSupport(this);tickShopSupport(this);tickEliteSupport(this);
 }
 hitOverTime(target:Body,damage:number,bonuses:{attribute:string;amount:number}[],hits:number,owner:Body['owner'],minimum:number,penetration:number,source?:number){
  this.hit(target,damage,bonuses,hits,owner,minimum,penetration,source,false,false,0,false,false,false,{dot:true});
 }
 recordCombatDamage(target:Body,owner:string,sourceId:number|undefined,life:number,shield:number,overkill=0){
  if(owner!=='terran'||target.owner!=='zerg'||this.economicTargets.has(target.id))return;
  if(this.expedition.evolution)combatCredit(this,sourceId===undefined?undefined:this.entities.get(sourceId),target,life+shield);
  const amount=Math.max(0,life)+Math.max(0,shield);
  bioActivity(this,sourceId,target,amount);
  observeDamageAmount(this,sourceId,amount,target,overkill);
 }
 recordCombatRecovery(source:Entity|number|string|undefined,target:Body,life:number,shield=0,pulse=false){
  if(target.owner!=='terran')return;
  if(this.expedition.evolution&&'unitType' in target)recordRepair(this,target as Entity,source,life);
  bioActivity(this,source,target,life,true);
  if(this.expedition.bio&&'unitType' in target)bioRecovered(this,target as Entity,life,pulse);
  doomsdayRepaired(this,source,target,life);
  observeAmount(this,source,'healed',life);
  observeAmount(this,source,'shieldRestored',shield);
 }
 hit(target:Body,damage:number,bonuses:{attribute:string;amount:number}[]=[],hits=1,sourceOwner:'terran'|'zerg'='terran',minimum=.5,armorPenetration=0,sourceId?:number,forced=false,transferred=false,shieldBonus=0,ordinaryWeapon=false,shieldOnly=false,banelingExplosion=false,impact?:{areaRoot?:string;direct?:boolean;outer?:boolean;dot?:boolean;trueDamage?:boolean;ignoreMitigation?:boolean;derived?:boolean;swarmOrigin?:SwarmAttackOrigin;infestation?:NonNullable<ZergSixState['infections']>[number]}){
  if((target as Entity).temporaryKind==='shop-nydus'||(target as Entity).zergSix?.temp?.kind==='converted')return;
  if(target.owner!==sourceOwner&&!forced&&!transferred){
   const source=this.missions.packetSource?.id===sourceId?this.missions.packetSource:sourceId===undefined?undefined:this.entities.get(sourceId);
   const factor=1-infectionWeakness(this,source);
   damage*=factor;shieldBonus*=factor;
   if(factor!==1)bonuses=bonuses.map(b=>({...b,amount:b.amount*factor}));
  }
  const actualSource=this.missions.packetSource?.id===sourceId?this.missions.packetSource:sourceId===undefined?undefined:this.entities.get(sourceId);
  if(actualSource&&!experienceContactAllowed(this,actualSource,target)||!specialAllowsDamage(this,target,sourceId))return;
  if(ordinaryWeapon&&sourceOwner==='terran'){const factor=fieldAttackFactor(this,{owner:sourceOwner} as Body);damage*=factor;shieldBonus*=factor;bonuses=bonuses.map(b=>({...b,amount:b.amount*factor}));}
  if(sourceOwner==='terran'&&target.owner==='zerg'&&this.missions.fleet.ceasefire&&!this.missions.fleet.committed)return;
  if(!funBeforeDamage(this,target,sourceOwner,sourceId)||!encounterDamageAllowed(this,target,sourceOwner,sourceId))return;
  if(this.expedition.psionic&&sourceOwner==='zerg'&&target.owner==='terran'&&!forced&&!transferred&&'unitType' in target&&psiDodge(this,target as Entity,!impact?.dot))return;
  if(hitMissionBody(this,target,damage,hits,sourceOwner,sourceId))return;
  if(sourceOwner==='terran'&&this.missions.active?.kind==='fleet'&&this.entities.get(target.id)?.mission?.taskId===this.missions.active.id)this.missions.active.phase='active';
  const missionSource=this.missions.packetSource?.id===sourceId?this.missions.packetSource:sourceId===undefined?undefined:this.entities.get(sourceId);if(missionSource?.mission?.holdout){damage*=.25;bonuses=bonuses.map(b=>({...b,amount:b.amount*.25}));shieldBonus*=.25;}
  if(target.hp<=0)return;const areaRoot=impact?.areaRoot??(impact?.outer&&actualSource?'area/'+actualSource.id+'/'+actualSource.shotSequence:undefined);
  if(areaRoot&&sourceOwner==='zerg'&&this.expedition.unity&&'unitType' in target){const v=target as Entity;
   const key='areaGuard/'+v.id+':'+v.bornAt,clocks=this.expedition.unity.clocks;
   if((clocks[key]??0)>this.time&&!this.expedition.unity.areas.some(a=>a.root===areaRoot&&a.targets.includes(v.id))){damage*=1-unityValue(this,'B07','nextAreaReducePct')*.01*unityAmp(this);delete clocks[key];}}
  const transferredDamage=damage;const feedingSource=this.missions.packetSource?.id===sourceId?this.missions.packetSource:sourceId===undefined?undefined:this.entities.get(sourceId);if(feedingSource?.fun?.kind==='cruelQueen'&&feedingSource.fun.role==='actor'&&target.owner==='zerg'){damage*=3;shieldBonus*=3;bonuses=bonuses.map(b=>({...b,amount:b.amount*3}));}if(ordinaryWeapon&&sourceOwner==='terran'){const attacker=sourceId===undefined?undefined:this.entities.get(sourceId);if(attacker){armorPenetration=Math.max(armorPenetration,equipmentWeaponPenetration(this,attacker,target));if(evoMember(this,attacker)&&target.flying&&attacker.unitType!=='evolution_queen')armorPenetration=1-(1-armorPenetration)*(1-traitValue(this.expedition.evolution!,'corruptor',.1,.15,.2));if(evoMember(this,attacker)&&unitData(attacker).attackRange<2.5)armorPenetration=1-(1-armorPenetration)*(1-evoValue(this.expedition.evolution,"W05",.08,.12,.16));}if(equipmentParsedTarget(this,target))armorPenetration=1;}if(sourceOwner==='terran'&&target.owner==='zerg'&&!missionSource?.mission?.holdout&&!missionSource?.mission?.fleet&&missionSource?.encounter?.role!=='friend'){const f=equipmentDamageFactor(this)*projectionOutput(this,sourceId);damage*=f;shieldBonus*=f;bonuses=bonuses.map(b=>({...b,amount:b.amount*f}));}const incoming=target.owner==='terran'&&sourceOwner==='zerg'&&!forced?this.entities.get(target.id):undefined,incomingFactor=incoming?bioDamageFactor(this,incoming,impact?.direct??ordinaryWeapon,!!impact?.dot)*doomsdayIncoming(this,incoming,missionSource,impact?.direct??ordinaryWeapon)*equipmentDevourDefense(this,incoming)*heroIncomingFactor(this,incoming,sourceId===undefined?undefined:this.entities.get(sourceId))*protossIncomingFactor(this,incoming,ordinaryWeapon):1;if(incomingFactor===0){if(incoming)this.visual('barrier-start',incoming);return;}const outgoing=sourceOwner==='zerg'&&sourceId!==undefined?this.entities.get(sourceId):undefined,heroFactor=incomingFactor*(outgoing&&this.expedition.archaeology?arcOutgoing(this,outgoing):1)*(outgoing?Math.max(0,(outgoing.arenaHero?1:enemyHeroDamageFactor(this,outgoing))-(ordinaryWeapon?heroGroundSuppression(this,outgoing):0)):1)*(ordinaryWeapon&&sourceOwner==='terran'?heroWeaponVulnerability(this,target):1);const eliteOutgoing=ordinaryWeapon&&outgoing?1-Math.max(eliteDebuffValue(this,outgoing,'damage'),compositeEliteDebuff(this,outgoing,'damage')):1;const defenseFactor=(1-eliteDefenseReduction(this,target))*(transferred?1:1-zergEliteDefense(this,target))*(1-protossEliteDefense(this,target));damage*=heroFactor*eliteOutgoing*defenseFactor;shieldBonus*=heroFactor*eliteOutgoing*defenseFactor;bonuses=bonuses.map(b=>({...b,amount:b.amount*heroFactor*eliteOutgoing*defenseFactor}));damage=diagnosticAttackDamage(this,target,damage,sourceOwner);
  const evo=this.expedition.evolution,chargeKey=actualSource?actualSource.id+'/'+actualSource.shotSequence:'';
  const charged=evo?.charged&&ordinaryWeapon&&sourceOwner==='terran'&&!forced&&!transferred&&!impact?.derived&&!this.starship.combat.derivedDepth?evo.charged[chargeKey]:undefined;
  const appliedCharge=charged?.target===target.id&&charged.expires>=this.time?charged:undefined;
  if(appliedCharge){delete evo!.charged![chargeKey];damage+=appliedCharge.damage/Math.max(1,hits);}
  const armor=this.effectiveArmor(target)*bioArmorFactor(this,target)*(this.expedition.archaeology&&target.owner==='zerg'?arcArmor(this,target):1);
  const beforeBarrier=this.expedition.plague?this.starship.barriers.get(target.id)?.reduce((v,b)=>v+(b.until>this.time?b.amount:0),0)??0:0;
  const friendly=target.owner==='terran'&&sourceOwner==='zerg'?this.entities.get(target.id):undefined,attacker=sourceId===undefined?undefined:this.entities.get(sourceId);
  if(friendly&&!forced&&!transferred&&(this.expedition.archaeology?.members[friendly.id]?.sealed??0)>this.time)return;
  if(friendly&&!forced&&!transferred&&ordinaryWeapon&&equipmentDirectDodge(this,friendly))return;const gearDodge=friendly?equipmentDodge(this,friendly)+bioDodge(this,friendly):0;
  if(gearDodge>0){if(!forced&&!transferred&&ordinaryWeapon&&friendly&&this.random()<Math.min(.75,gearDodge+(friendly.eliteId==='marine.2'?[.12,.16,.20,.24,.28][Math.min(4,friendly.rank-1)]:0)+.045*this.talent('veteran_dodge'))){this.visual('support-pulse',friendly);return;}}
  else {if(!forced&&!transferred&&ordinaryWeapon&&friendly&&friendly.eliteId==='marine.2'&&this.random()<[.12,.16,.20,.24,.28][friendly.rank-1]){this.visual('support-pulse',friendly);return;}
   if(!forced&&ordinaryWeapon&&friendly&&attacker&&this.talent('veteran_dodge')&&this.random()<.045*this.talent('veteran_dodge'))return;}
  if(friendly&&this.expedition.archaeology&&!forced&&!transferred&&!impact?.trueDamage){
   const raw=(damage+bonuses.reduce((sum,b)=>sum+(target.attributes.includes(b.attribute)?b.amount:0),0))*hits;
   const guarded=ancientGuard(this,friendly,attacker,raw,!impact?.dot&&!impact?.derived,ordinaryWeapon&&!impact?.dot);
   if(guarded<=0)return;if(guarded<1){damage*=guarded;shieldBonus*=guarded;bonuses=bonuses.map(b=>({...b,amount:b.amount*guarded}));}
  }
  const bonus=bonuses.reduce((sum,b)=>sum+(target.attributes.includes(b.attribute)?b.amount:0),0),before=target.hp,beforeShield='shield' in target?Number(target.shield??0):0;
  const weakFactor=sourceOwner==='terran'&&target.owner!==sourceOwner&&!impact?.dot&&!impact?.derived&&!transferred&&!forced&&((target as Entity).six?.weakUntil??0)>this.time?1.15:1;
  const trueAmount=transferredDamage*weakFactor;
  let total=impact?.trueDamage?Math.max(0,trueAmount-Math.min(beforeShield,trueAmount)):transferred?Math.max(0,transferredDamage):equipmentFortDamage(this,target,damage+bonus,hits,minimum,armorPenetration,armor,shieldBonus,shieldOnly)??expeditionDamage(this,target,impact?.ignoreMitigation?transferredDamage:damage+bonus,hits,minimum,armorPenetration,sourceOwner,armor,sourceId,shieldBonus,shieldOnly,forced,banelingExplosion&&sourceOwner==='zerg'&&target.owner==='terran'&&(target as Entity).unitType==='zergling'?1-PLAYER_ZERGLING_BANELING_REDUCTION:1,impact?.outer??false,weakFactor,!impact?.dot);
  if(impact?.trueDamage&&'shield' in target)target.shield=Math.max(0,beforeShield-trueAmount);
  if(target.owner!==sourceOwner&&!forced&&!transferred)total*=1-zergShellReduction(this,target);
  if(friendly&&!forced&&!transferred)total=absorbSwarmShells(this,friendly,total*swarmIncoming(this,friendly));
  if(friendly?.bio?.barrier&&(friendly.bio.barrierEnd??0)>this.time){
   const absorbed=Math.min(total,friendly.bio.barrier);total-=absorbed;friendly.bio.barrier-=absorbed;
   if(absorbed>0)this.visual('bio-response',friendly,friendly,undefined,undefined,{bioResponse:'absorb'});
  }
  if(friendly){if(!transferred)total*=1-.06*this.talent('armor_upgrade');friendly.lastDamagedAt=this.time;
   if(!transferred&&!friendly.heroId&&!friendly.temporary&&this.talent('team_share')&&total>0){const partners=this.allies().filter(u=>u.id!==friendly.id&&u.unitType===friendly.unitType&&u.hp>0&&!u.heroId&&!u.temporary&&!(u.lastStandUntil&&u.lastStandUntil>this.time)&&distance(u,friendly)<=8);if(partners.length){const share=total*.2*this.talent('team_share');total-=share;for(const partner of partners)this.hit(partner,share/partners.length,[],1,'zerg',0,1,undefined,false,true);}}
  }
  if(friendly&&!forced&&!transferred)total=equipmentShareDamage(this,friendly,total,sourceId);if(friendly&&!forced)total=zergEliteRedirect(this,friendly,total,sourceOwner,transferred);
  if(friendly&&!forced&&this.expedition.evolution){total=bufferHit(this,friendly,total,!!impact?.dot,transferred||!!impact?.trueDamage);combatCredit(this,friendly,attacker,total);}
  let plagueShellBroken=false;if(this.expedition.plague&&friendly&&!forced&&!transferred)total=plagueDefense(this,friendly,attacker,total,()=>{plagueShellBroken=true;});
  const shared=friendly&&!forced&&this.expedition.evolution?.hero?sharedHit(this,friendly,total):undefined;
  if(!shared)target.hp=Math.max(0,target.hp-total);else{for(const member of shared.dead){notePairDeath(this,member);this.commitUnitDeath(member,sourceId,false);}}
  let settledLife=shared?.actual??Math.max(0,before-target.hp);
  if(this.expedition.psionic&&friendly&&sourceOwner!==friendly.owner&&!forced&&!transferred)psiIncoming(this,friendly,attacker,beforeShield,settledLife);
  const seam=this.expedition.archaeology?.debuffs[target.id];
  if(seam&&seam.until>this.time&&'bornAt' in target&&target.bornAt===seam.born&&sourceOwner==='terran'&&!impact?.dot&&!forced&&!transferred&&(ordinaryWeapon||impact?.direct)&&(settledLife>0||beforeShield>Number((target as Entity).shield??0)))seam.flash=this.time;
  if(appliedCharge&&(settledLife>0||beforeShield>Number((target as Entity).shield??0))){const live=this.entities.get(sourceId!);if(live&&appliedCharge.boost)evoBody(live).healBoost=this.time+5;}
  if(settledLife>0&&!impact?.derived)this.expedition.evolution&&recordArcHit(this,sourceId,target);
  if(friendly&&!forced&&!isExperience(attacker)&&evoMember(this,friendly)&&settledLife>0){
   const b=evoBody(friendly);b.wound=Math.min(friendly.maxHp,b.wound+settledLife);
   const state=this.expedition.evolution!,shield=traitValue(state,'aberration',.1,.15,.2);
   if(shield&&friendly.unitType!=='evolution_queen'&&friendly.hp>0&&settledLife>=friendly.maxHp*.2&&(b.cooldowns.aberrationShield??0)<=this.time){
    b.traitShield=shield*friendly.maxHp;b.cooldowns.traitShieldEnd=this.time+3;b.cooldowns.aberrationShield=this.time+20-2*((state.ranks[state.digestion.find(d=>d.family==='aberration')?.source==='N04'?'EVO-N04':'EVO-N01']??1)-1);this.visual('barrier-start',friendly);
   }
  }
  if(target.owner!==sourceOwner&&!forced&&!transferred&&'velocity' in target)recordZergSixHit(this,target as Entity,settledLife);armedFortDamage(this,target,settledLife);if(settledLife>0&&'unitType'in target)recordArmedDamageProc(this,target as Entity);this.stats.damage+=settledLife;preventDiagnosticDeath(this,target,before,total);if(!shared)settledLife=Math.max(0,before-target.hp);const shieldLoss=beforeShield-('shield' in target?Number(target.shield??0):0);
  if(this.orangeContactThisStep===false&&!forced&&!transferred&&(settledLife>0||shieldLoss>0)&&orangeCombatHit(this,target,sourceOwner,actualSource))this.orangeContactThisStep=true;
  this.recordCombatDamage(target,sourceOwner,sourceId,settledLife,shieldLoss,Math.max(0,total-before));const burnExecute=sourceOwner==='terran'&&target.owner==='zerg'&&armorPenetration>=1&&!forced&&equipmentTrueDamageReceived(this,target,settledLife);if(sourceOwner!==target.owner)zergEffectiveDamage(this,sourceId,Math.max(0,settledLife));
  if(sourceOwner!==target.owner&&attacker&&(settledLife>0||beforeShield>('shield'in target?Number(target.shield??0):0)))this.starship.numbers.set('last-dealt:'+attacker.id,this.time);if(ordinaryWeapon&&attacker&&sourceOwner!==target.owner){teamWeaponLeech(this,attacker,Math.max(0,settledLife));equipmentWeaponLeech(this,attacker,Math.max(0,settledLife));}if(friendly&&!forced)equipmentDamageTaken(this,friendly,Math.max(0,settledLife)+Math.max(0,beforeShield-('shield'in target?Number(target.shield??0):0)));
  if(friendly&&!forced&&!transferred)protossEliteAfterDamage(this,friendly,beforeShield);
  if(friendly)zergEliteAfterDamage(this,friendly,attacker,Math.max(0,settledLife),forced,transferred);
  if(beforeShield>0&&'shield' in target&&Number(target.shield)<=0&&friendly)uniqueShieldBreak(this,friendly);
  if(friendly&&sourceOwner==='zerg'&&!forced&&!transferred&&settledLife>0&&this.expedition.evolution)noteEvolutionInjury(this.expedition.evolution,friendly,this.time,settledLife);
  const visualHit={hitSourceId:sourceId,weaponHit:ordinaryWeapon,shieldDamage:Math.max(0,beforeShield-('shield'in target?Number(target.shield??0):0)),targetSurface:(beforeShield>0?'shield':target.attributes.includes('Biological')?'flesh':'armor') as import('./types').HitSurface};if(settledLife>0)this.visual('hit',target,target,undefined,undefined,visualHit);if(beforeShield>0&&'shield' in target&&Number(target.shield)<beforeShield)this.visual(Number(target.shield)>0?'shield-hit':'shield-break',target,target,undefined,undefined,visualHit);
  if(friendly&&!forced&&!transferred){const shieldBroke=beforeShield>0&&(friendly.shield??0)<=0;protossAfterDamage(this,friendly,beforeShield);if(shieldBroke)equipmentShieldBroken(this,friendly,beforeShield,true);}
  if(friendly&&target.hp<=0&&!forced&&!friendly.temporary){
   if(friendly.lastStandUntil&&this.time<friendly.lastStandUntil)friendly.hp=1;
   else if(!friendly.heroId&&!friendly.eliteId&&friendly.rank>=2&&friendly.orderlyStage!==this.stage&&this.random()<.05*this.talent('orderly_army')){friendly.orderlyStage=this.stage;friendly.rank--;this.refreshStats(friendly);friendly.hp=Math.max(1,friendly.maxHp*([.5,.7,.85,1][this.talent('honor_archive')]));}
   else if(!friendly.heroId&&!friendly.eliteId&&friendly.charmStage!==this.stage&&this.random()<.33*this.talent('lovers_charm')){friendly.charmStage=this.stage;friendly.hp=1;}
   else if(!friendly.heroId&&!friendly.eliteId&&friendly.lastStandStage!==this.stage&&this.talent('last_stand')){friendly.lastStandStage=this.stage;friendly.lastStandUntil=this.time+(this.talent('last_stand')===1?10:18);friendly.hp=1;}
  }
  if(friendly&&!forced)equipmentProtect(this,friendly);
  if(friendly&&this.expedition.archaeology&&!forced&&!transferred){if(friendly.hp<=0)shrineSave(this,friendly);ancientDamaged(this,friendly,before,beforeShield,!impact?.dot&&!impact?.derived);}if(burnExecute&&target.hp>0){const executed=target.hp;target.hp=0;this.stats.damage+=executed;this.recordCombatDamage(target,sourceOwner,sourceId,executed,0);}
  if(friendly&&!forced&&!transferred){doomsdayAfterDamage(this,friendly,Math.max(0,before-target.hp));chargeDoomsdayCapacitor(this,friendly,Math.max(0,before-target.hp));}
  if(friendly&&!forced&&!transferred){bioLethal(this,friendly);bioAfterDamage(this,friendly,attacker,Math.max(0,before-friendly.hp),impact?.direct??ordinaryWeapon);}
  if(this.expedition.plague&&'unitType' in target&&!forced){
   if(friendly&&ordinaryWeapon&&!transferred&&(plagueShellBroken||before>target.hp||beforeShield>(friendly.shield??0)||beforeBarrier>0))plagueStruck(this,friendly,attacker,plagueShellBroken||beforeShield>0&&!friendly.shield||beforeBarrier>0&&!this.starship.barriers.get(friendly.id)?.some(b=>b.amount>0&&b.until>this.time));
   plagueThreshold(this,target as Entity,before,sourceId);
  }
  if(friendly&&this.expedition.unity&&!forced&&!transferred&&sourceOwner==='zerg')unityStruck(this,friendly,attacker,beforeShield,Math.max(0,before-friendly.hp),!impact?.dot,areaRoot);
  encounterAfterHit(this,target,before,sourceId);
  if(this.specialStages.active?.resources.has(target.id)){resolveSpecialResource(this,target.id);return;}
  if(this.missions.bodies.has(target.id)){if(before>target.hp&&this.missions.active?.phase==='offered')this.missions.active.phase='active';if(target.hp<=0)this.visual('death',target,target,undefined,undefined,{missionDeath:this.missions.bodies.get(target.id)!.role});return;}
  const hive=this.expansionHives.get(target.id);if(hive&&hive.hp<=0&&!hive.rewarded){hive.rewarded=true;hive.pending=[];const profile=expansionProfile(hive.stage);this.drop(hive,profile.reward);this.tryRewardDrop(hive,false,'elite');this.expansionHives.delete(hive.id);this.stats.kills++;this.effect('explosion',hive,hive,2.4,.6);this.visual('sound',hive,hive,undefined,undefined,{supportSound:'death:building:zerg'});this.announce('扩张虫巢已清除 · 亢奋来源减少');return;}
  const fort=this.fortifications.get(target.id);if(fort&&fort.hp<=0){armedFortDestroyed(this,fort.id);if(this.starship.forts.has(fort.id))equipmentPresentation(this,'fort-end',fort,undefined,fort.kind);this.fortifications.delete(fort.id);this.effect('explosion',fort,fort,2,.5);this.visual('sound',fort,fort,undefined,undefined,{supportSound:'death:building:'+(fort.race??(fort.kind==='turret_zerg'?'zerg':fort.kind==='turret_protoss'?'protoss':'terran'))});this.announce(fort.kind==='bunker'?'防御地堡被摧毁':fort.kind==='repair'?'修理设施被摧毁':fort.kind==='cover'?'侧翼掩体被摧毁':'防御炮台被摧毁');return;}
  if(target===this.hive&&before>0&&target.hp<=0)this.visual('sound',target,target,undefined,undefined,{supportSound:'death:building:zerg'});
  if(friendly&&friendly.hp<=0)notePairDeath(this,friendly);
  const economic=this.economicTargets.get(target.id);if(economic&&economic.status==='active'&&economic.hp<=0){economic.resolvedAt=this.time;
   if(economic.kind==='egg'){if(sourceOwner==='terran'&&this.time<economic.expiresAt!-1e-8){economic.status='rescued';this.workers+=equipmentWorkerRescue(this,economic.id,1+(this.talent('scv_savior')?this.talent('scv_savior')+1:0),economic);this.stats.workersRescued++;this.visual('scv-rescue',economic);this.announce(RESCUE_PRESENTATION[this.expedition.race].workerName+' 已获救 · 自动采集提升');this.issueEliteRescue(economic);convertEquipmentEggEnemies(this,economic.id,[]);}else {economic.status='expired';this.stats.workersLost++;this.visual('egg-expired',economic);}}
   else {economic.status='killed';equipmentDroneDied(this,economic,economic.id,sourceId);this.stats.dronesKilled++;this.visual('drone-death',economic);const before=this.pickups.length;this.drop(economic,DROPS.drone);tutorialDroneKilled(this,economic.id,this.pickups.slice(before).map(p=>p.id));this.tryRewardDrop(economic,true);}return;
  }
  if(impact?.swarmOrigin&&'unitType' in target&&(target.hp<before||('shield' in target&&Number(target.shield)<beforeShield))){
   const extra=onSwarmResolvedHit(this,target as Entity,impact.swarmOrigin);
   if(extra&&target.hp>0)this.hit(target,extra,[],1,'terran',.5,0,sourceId,false,false,0,false,false,false,{derived:true});
  }
  if(target.hp<=0&&'unitType' in target&&this.entities.has(target.id)){
   const u=target as Entity,fresh=u.deadAt===null;
   this.commitUnitDeath(u,sourceId,forced);
   if(fresh&&impact?.infestation)convertInfestation(this,u,impact.infestation);
  }
 }
 /** Scripted host loss bypasses lethal prevention, while retaining native death rights. */
 killEncounterHost(u:Entity){if(u.hp<=0||u.owner!=='terran'||u.heroId||u.temporary||u.summonKind)return;u.hp=0;notePairDeath(this,u);this.commitUnitDeath(u,undefined,false);}
 /** Lifespan expiry is not incoming damage: defenses cannot extend a fixed deadline. */
 expireUnit(u:Entity){if(u.hp<=0)return;if(expireSwarmBody(this,u))return;if(u.owner==='zerg'&&isExperience(u)){this.commitExperienceDeath(u,false);return;}u.hp=0;if(u.owner==='terran')notePairDeath(this,u);this.commitUnitDeath(u,undefined,true);}
 commitExperienceDeath(e:Entity,killed:boolean){
  if(e.deadAt!==null)return;
  e.hp=0;e.deadAt=this.time;e.action='dead';e.velocity={x:0,z:0};
  e.pendingTarget=null;e.attackTarget=null;e.windup=0;
  this.detachMissionOrder(e.id);this.statuses.removeTarget(e.id);
  if(this.expedition.zergEncounters){const c=this.expedition.zergEncounters.counters;if(killed)c.experienceKills++;else c.cleared++;}
  this.visual(killed?'death':'unit-expired',e,e);
 }
 private commitUnitDeath(e:Entity,sourceId?:number,forced=false){if(e.deadAt!==null)return;
  if(e.burrowTactic)e.burrowTactic=undefined;
  if(this.expedition.archaeology&&!forced)saveChamber(this,e,sourceId);
  if(e.owner==='zerg'&&isExperience(e)){this.commitExperienceDeath(e,true);return;}
  e.deadAt=this.time;
  if(e.temporaryKind==='doomsday-gundam')recordGundamDeath(this,e);
  if(e.temporaryKind==='unity-echo'){endEcho(this,e);e.action='dead';e.velocity={x:0,z:0};this.statuses.removeTarget(e.id);this.visual('death',e);return;}
  if(this.expedition.archaeology&&!forced)ancientDeath(this,e);
  if(this.expedition.unity)unityDeath(this,e,sourceId);
  const converted=this.expedition.plague?.converted[e.id];
  if(this.expedition.plague)plagueDeath(this,e,forced);
  if(converted){sourceId=converted.source.id;forced=false;}
  if(e.zergSwarm){e.action='dead';e.velocity={x:0,z:0};this.statuses.removeTarget(e.id);this.visual('death',e,e);return;}
  if(!forced&&e.owner==='terran'){onSwarmFormalDeath(this,e);alienDeath(this,e);}
  if(!forced&&e.team==='player'&&e.zergSix?.temp?.kind==='broodling'&&this.expedition.evolution?.ranks['EVO-P03']){const s=this.expedition.evolution,r=evoValue(s,'P03',2.5,3,3.5);evolutionCue(this,'rupture',e,e,s.ranks['EVO-P03'],r);this.effect('explosion',e,e,r,.3);this.hash.query(e,r+1,b=>{if(b.owner!==e.owner&&!b.flying&&b.hp>0&&distance(b,e)<=r+b.unitRadius)this.hit(b,e.weaponDamage*evoValue(s,'P03',1,1.4,1.8),[],1,e.owner,.5,0,e.id,false,false,0,false,false,false,{derived:true});});}
  rememberZergSixSeat(this,e);if(e.zergSix?.temp){e.action='dead';e.velocity={x:0,z:0};this.statuses.removeTarget(e.id);this.visual('death',e,e);return;}if(!forced){doomsdayDeath(this,e);if(e.owner==='zerg'){bioOnEnemyDeath(this,e,sourceId);bioDeath(this,e,sourceId);}}e.action='dead';e.velocity={x:0,z:0};this.statuses.removeTarget(e.id);if(e.owner==='zerg')this.nextAuraUpdate=this.time;
    if(this.campaign18Runtime?.finalBossId===e.id&&e.owner==='zerg')this.campaign18Runtime.finalBossKilled=true;
    if(e.owner==='terran'&&!e.temporary&&!e.summonKind)observeAmount(this,e,'deaths',1);recordArmedFormalDeath(this,e,forced);armedMemberDeath(this,e);this.visual('death',e);if(e.specialNoLoot)return;funDeath(this,e,sourceId);advancedEquipmentDeath(this,e);zergEliteDeath(this,e);if(!e.arenaHero){protossDeath(this,e);zergHeroDeath(this,e,sourceId);}if(!forced){if(!noteSwarmHeroDeath(this,e)){equipmentPermanentDeath(this,e);equipmentBodyDied(this,e);}if(e.owner==='terran')bioDeath(this,e,sourceId);}

    if(!forced&&e.hp<=0&&this.expedition.psionic&&psiFormal(e)&&!this.starship.life.pending.has(e.id)&&psiParam(this,'N05','windowS')&&this.time>=(e.psi?.clocks.spirit??0)){
     const m=psiMember(e);m.spirit={until:this.time+30,charge:0};m.clocks.spirit=this.time+psiParam(this,'N05','cooldownS');m.extraShield=0;
    }
    if(e.owner==='zerg'&&!e.summonKind&&!e.fun&&e.encounter?.role!=='subject'){
     glandDeath(this,e,sourceId);uniqueDeath(this,e,sourceId);const companion=isDensityCompanion(e);if(!companion)dropEnemyEquipment(this,e);this.stats.kills++;
     const drop=e.enemySix&&isZergSixFamily(e.unitType)?ZERG_ENEMY_DROPS[e.unitType]:(e.guardOrigin||e.guardianPod!==null?DROPS.guard:DROPS.ambient)[e.unitType as ZergType]??[1,0],factor=e.mission?.resourceFactor??(e.enemyTier==='boss'?20:e.enemyTier==='lord'?24:e.enemyTier==='elite'?3:1),density=e.enemySpawn?.density??1;
     this.drop(e,[drop[0]*factor*(e.enemyResources?.minerals??density),drop[1]*factor*(e.enemyResources?.gas??density)]);
     // Do not enter reward RNG, inventory, card generation, promotion or kill-growth scans for companions.
     let qualified=false;if(!companion){const credited=zergSixKillCredit(this,sourceId);equipmentEnemyDied(this,e,credited);this.tryRewardDrop(e,false,e.enemyTier);qualified=this.qualifiedKill(credited);}
     if(e.enemyOrigin==='swarm'){this.swarm.kills++;const income=incomeFactor(this.difficulty)*ECONOMY.dropMultiplier;this.swarm.minerals+=drop[0]*income;this.swarm.gas+=drop[1]*income*ECONOMY.gasDropMultiplier;if(qualified)this.swarm.talentChecks++;}
     if(!forced){onSwarmEnemyDeath(this,e);if(!companion){evolutionDeath(this,e);spawnAlien(this,e);}}
    }
  if(converted)plagueBlast(this,e,converted.source.id,converted.power,converted.radius,'P03',converted.entries);
 }
 drop(p:Point,amount:readonly [number,number]){if(guidedResourceDrop(this,p))return;const chance=equipmentResourceDropChance(this,1);if(chance<=0||chance<1&&this.random()>=chance)return;const f=incomeFactor(this.difficulty)*ECONOMY.dropMultiplier;this.pickups.push({id:this.nextId++,...p,minerals:amount[0]*f,gas:amount[1]*f*ECONOMY.gasDropMultiplier});}
 tryRewardDrop(p:Point,drone=false,tier?:EnemyTier){
  if(tier==='boss'||tier==='lord'||!!guided(this)&&guided(this)!.bosses[String(this.stage)]?.id===(p as Entity).id){dropBossLoot(this,p as Entity);return;}
  const source=tier==='elite'?'elite':drone?'drone':'regular',counts=this.expedition.mapLootStats[source];counts.attempts++;
  // Ordinary, drone and elite kills no longer roll reinforcement cards. Boss rewards remain above.
 }
 collectRewardDrop(id:number){if(!guidedPickup(this,'card'))return false;const special=specialCardPickup(this,id);if(special!==undefined)return special;return this.atomicMutation(()=>{const index=this.rewardDrops.findIndex(p=>p.id===id);if(index<0||this.expedition.pendingTalentLoot)return false;const drop=this.rewardDrops[index],ok=drop.bossLootReceipt?collectBossLoot(this,drop):drop.talentLoot?openTalentLoot(this,drop.talentLoot.receipt,drop.talentLoot.rarity):collectMapReinforcement(this,drop.reward);if(ok){recordEquipmentCardPickup(this,drop.reward,String(drop.id),drop.bossLootVariant);this.rewardDrops.splice(index,1);}this.changed();return ok;});}
 // Retain a recent burst across the native maximum eight fixed steps per frame.
 // Half a simulation second is a grace window, not a cap that discards current events.
 private recentHit(target:unknown,source:number){
  for(let i=this.visualEvents.length-1;i>=0;i--){
   const event=this.visualEvents[i];if(event.time!==this.time)break;
   if(event.entityId===target&&event.hitSourceId===source)return event;
  }
 }
 visual(kind:VisualEvent['kind'],body:Body,end:Point=body,castId?:number,launch?:HeroCast['presentationLaunch'],snapshot?:import('./types').VisualSnapshot){const mission=kind==='death'?this.missions.bodies.get(body.id):undefined,e='unitType' in body?body as Entity:this.entities.get(body.id),sequence=e?.shotSequence,previousHit=kind==='projectile-impact'&&'id'in end?this.recentHit(end.id,body.id):undefined;
  if(snapshot?.hitSourceId!==undefined&&(kind==='hit'||kind==='shield-hit'||kind==='shield-break')){
   const origin=phaseArmorOrigin(this,e,snapshot.hitSourceId);
   if(origin)snapshot={...snapshot,doomsdayOrigin:origin};
  }
  this.visualEvents.push({doomsdayRefit:kind==='death'?doomsdayRefitStyle(this,e):undefined,doomsdayStyle:doomsdayShotStyle(this,e),doomsdayBlueFlame:e?.doomsday?.special==='M-G06',doomsdayArmor:!!e?.doomsday?.heroArmor,deathAppearance:kind==='death'&&e?{team:e.team,maxHp:e.maxHp,fun:e.fun?structuredClone(e.fun):undefined,encounter:e.encounter?structuredClone(e.encounter):undefined}:undefined,missionFleet:e?.mission?.fleet,missionModel:mission?.model,missionDeath:mission?.role,revealed:kind==='death'?this.visibleTo(body,'terran'):undefined,supportSound:mission?'death:'+(mission.role==='worker'?mission.model:mission.role==='egg'?'egg':mission.attributes.includes('Biological')?'building:zerg':(mission.shield!==undefined||['gateway','robotics','stargate','nexus'].includes(mission.model))?'building:protoss':'building:terran'):undefined,equipmentProjection:kind==='death'&&this.starship.projections.has(body.id)||undefined,nativeMode:e?.nativeMode,activeWeapon:e?.activeWeapon,summonKind:e?.summonKind,rewardSourceKind:e?.rewardSourceKind,sourceTeam:e?.team,enemyTier:e?.enemyTier,visualScale:(e?.visualScale??1)*(e?.doomsday?.visualScale??1)*(e?swarmSize(this,e):1),targetFlying:'flying'in end?!!end.flying:undefined,targetSurface:previousHit?.targetSurface??('shield'in end&&Number(end.shield)>0?'shield':'attributes'in end&&(end.attributes as string[]).includes('Biological')?'flesh':'armor'),...snapshot,serial:++this.visualSerial,time:this.time,kind,castId,targetId:'id' in end?Number(end.id):undefined,targetTier:'enemyTier' in end?String(end.enemyTier):undefined,targetAlive:'hp' in end?Number(end.hp)>0:undefined,rank:e?.rank,heroOpening:e?.heroOpening,projectileSpeed:e?weaponFlightSpeed(e):0,x:launch?.x??body.x,z:launch?.z??body.z,y:(body.flying?5.6:this.terrain?.height(launch??body)??0)+.6,endY:('flying' in end&&end.flying?5.6:this.terrain?.height(end)??0)+.6,unitType:e?.unitType??null,modelKey:e?.modelKey,heroId:e?.mission?.fleet?'yamato_battlecruiser':e?.heroId,eliteId:e?.eliteId,race:e?.race??body.race??(['support-flight','support-pulse','support-impact','strategic-impact'].includes(kind)?this.expedition.race:undefined),shotSequence:sequence,attackId:kind==='attack'&&sequence!==undefined?`${body.id}:${sequence}`:undefined,entityId:body.id,flying:body.flying,end:{x:end.x,z:end.z},facing:launch?.facing??(kind==='attack'||kind==='skill-launch'?e?.attackFacing??0:mission?.facing??e?.facing??0),weaponPoseSeconds:launch?.poseSeconds,siege:e?.mode==='siege'});if(this.visualEvents.length>768){let expired=0;while(expired<256&&expired<this.visualEvents.length&&this.visualEvents[expired].time<this.time-.5)expired++;if(expired)this.visualEvents.splice(0,expired);}}
 effect(kind:Effect['kind'],source:Body,end:Point,radius=.1,duration=.18){const fx:Effect={id:this.nextId++,kind,x:source.x,z:source.z,end:{...end},until:this.time+duration,radius,owner:source.owner,source:source.id};if(kind==='flame'&&this.expedition.doomsday&&'unitType'in source){const unit=source as Entity;fx.doomsdayFlame={style:doomsdayShotStyle(this,unit),width:doomsdayFlameWidth(this,unit),blue:unit.doomsday?.special==='M-G06'};}this.effects.push(fx);return fx;}
 fire(u:Entity,target:Body){if(u.burrowTactic&&u.burrowTactic.phase!=='relocating')return;if(fireZergTemporary(this,u,target))return;if(u.owner==='terran'&&isZergSixFamily(u.unitType)&&movementIntent(this,u))return;if(dualViking(this,u)||giantFireBlocked(this,u)||(u.six?.reloadReady??0)>this.time)return;if(u.encounter?.role==='friend'){if(this.missions.fleet.ceasefire)return;if(u.hp>0&&target.hp>0&&this.canFireAt(u,target))this.fireNative(u,target);return;}if(u.owner==='terran'&&(this.missions.fleet.ceasefire||this.missions.fleet.ships.get(u.id)?.cast))return;if(this.starship.enabled&&(u.hp<=0||target.hp<=0||(u.recoveryUntil??0)>this.time||!eliteCanFire(this,u)||!zergEliteCanFire(this,u)||!this.targetAllowed(u,target)||!this.hasAttackLine(u,target)||!isInterceptor(u)&&(u.unitType==='carrier'&&!u.heroId||u.heroId==='purifier_flagship')))return;if(u.arcForm==='stone-guardian'){if(u.pendingTarget==null)selectWeapon(this,u,target);if(!this.canFireAt(u,target))return;}return withEquipmentWeapon(this,u,target,()=>{const seq=u.shotSequence;const melee=unitData(u).attackRange<2.5;const arc=captureArc(this,u,target,melee),fi=this.weaponFlights.length,ai=this.expedition.weaponAreas.length;
 if(arc)observeArc(this,arc,()=>this.fireNative(u,target));else this.fireNative(u,target);
 if(seq!==u.shotSequence){if(arc)submitArc(this,u,arc,fi,ai);evolutionShot(this,u,target,melee);}},unitData(u).attacks);}
 private fireNative(u:Entity,target:Body){
  if(u.hp<=0||target.hp<=0||!eliteCanFire(this,u)||!zergEliteCanFire(this,u))return;
  if((u.recoveryUntil??0)>this.time||(this.expedition.archaeology?.members[u.id]?.sealed??0)>this.time)return;
  if(isInterceptor(u)){fireInterceptor(this,u,target);return;}
  if(u.unitType==='carrier'&&!u.heroId||u.heroId==='purifier_flagship')return;
  if(!this.targetAllowed(u,target)||!this.hasAttackLine(u,target))return;
  if(u.unitType==='reaver'&&u.psi?.ammo===0)return;
  const d=unitData(u);
  this.stats.shots++;
  if(this.expedition.unity&&'unitType' in target)freezeUnityRound(this,u,target as Entity);
  if(u.unitType!=='aberration'||!u.windup&&!u.pendingTarget)u.attackFacing=Math.atan2(target.x-u.x,target.z-u.z);u.lastShotAt=this.time;u.shotSequence=(u.shotSequence??0)+1;if(this.expedition.archaeology){delete u.arcShot;if('unitType' in target)beginAncientRound(this,u,target as Entity);}chargeEvolutionRound(this,u,target);captureSwarmAttack(this,u,target,d.attacks);if(this.expedition.plague)capturePlague(this,u,target,d.attacks);beginDoomsdayRound(this,u,target);recordArmedFire(this,u);beginHeroAttack(this,u,target);protossBeforeAttack(this,u);u.nextShotAt=this.time+u.shotInterval/(this.expedition.unity?unityHaste(this,u):1);if(u.unitType==='widow_mine'){u.six??={};u.six.reloadReady=this.time+SC2_UNITS.widow_mine.attackPeriod;u.nextShotAt=Math.max(u.nextShotAt,u.six.reloadReady);}this.visual('attack',u,target);
  const gearCrit=equipmentCrit(this,u),nativeBonus=expeditionWeaponBonuses(this,u),bonus=nativeBonus.bonuses,critChance=u.unitType==='baneling'?0:Math.min(1,(talentModifiers(this,u).critChance??0)+gearCrit.chance),crit=equipmentCritResult(this,u,critChance,1.75+gearCrit.damage);const shot=this.starship.attacks.get(u);if(shot)shot.bonuses=bonus.map(b=>({...b}));let primary=true;
  if(u.team==='player'&&u.race==='protoss'&&this.expedition.psionic){const m=psiMember(u);m.charge=psiPrepared(this,u);}
  if(u.arcSphere){
   if(u.arcSphere.kind!=='red'){
    this.attackHit(u,target,u.weaponDamage,[],1,0,true,crit);
    const radius=equipmentAreaRadius(this,u,1.5);
    this.hash.query(target,radius,b=>{const v=this.entities.get(b.id);if(v&&v.id!==target.id&&v.owner!==u.owner&&v.hp>0&&distance(v,target)<=radius)this.attackHit(u,v,u.weaponDamage,[],1,0,false,crit);});
   }return;
  }
  if(u.arcForm&&fireAncient(this,u,target,crit))return;
  if(protossSixFire(this,u,target,crit))return;
  if(zergSixInstant(this,u,target,crit))return;
  if(fireDoomsdayOrange(this,u,target,bonus,nativeBonus.shieldBonus,crit))return;
  if(launchHeroAttacks(this,u,target,bonus,nativeBonus.shieldBonus,crit))return;
  if(fireTerranElite(this,u,target,bonus,nativeBonus.shieldBonus,crit))return;
  if(fireZergElite(this,u,target,bonus,nativeBonus.shieldBonus,crit))return;
  if(fireProtossElite(this,u,target,bonus,nativeBonus.shieldBonus,crit))return;
  if(u.heroId==='yamato_battlecruiser'){const opposite=[...this.entities.values()].filter(b=>b.owner==='zerg'&&b.hp>0&&b.flying!==target.flying&&this.targetAllowed(u,b)&&this.edgeDistance(u,b)<=u.attackRange&&this.hasAttackLine(u,b)).sort((a,b)=>distance(u,a)-distance(u,b)||a.id-b.id)[0];if(opposite){launchWeaponFlight(this,u,target,bonus,nativeBonus.shieldBonus,crit,1);launchWeaponFlight(this,u,opposite,bonus,nativeBonus.shieldBonus,crit,1,false);return;}}
  scheduleDoomsdayWeapon(this,u,target,bonus,nativeBonus.shieldBonus,crit);launchDoomsdaySalvo(this,u,target,bonus,nativeBonus.shieldBonus,crit);
  if(launchWeaponFlight(this,u,target,bonus,nativeBonus.shieldBonus,crit))return;
  if(fireWeaponPattern(this,u,target,bonus,(victim,damage,bonuses,hits=1)=>{this.attackHit(u,victim,damage,bonuses,hits,0,primary,primary?crit:1);primary=false;},crit))return;
  if(u.unitType==='hellion'){
   const angle=Math.atan2(target.x-u.x,target.z-u.z),length=6.5*(u.eliteId==='hellion.3'?1.25:1),width=doomsdayFlameWidth(this,u)*equipmentAreaRadius(this,u,.15*(u.eliteId==='hellion.3'?1.5:1)),end={x:u.x+Math.sin(angle)*length,z:u.z+Math.cos(angle)*length};
   this.hash.query(u,11,b=>{if(b.owner===u.owner||b.flying||b.hp<=0||!this.hasAttackLine(u,b))return;const along=(b.x-u.x)*Math.sin(angle)+(b.z-u.z)*Math.cos(angle);const across=Math.abs((b.x-u.x)*Math.cos(angle)-(b.z-u.z)*Math.sin(angle));if(along>=0&&along<=length+b.unitRadius&&across<=width+b.unitRadius)this.attackHit(u,b,u.weaponDamage*equipmentAreaFactor(this,u),equipmentAreaBonuses(this,u,bonus),1,0,b.id===target.id,b.id===target.id?crit:1);});equipmentCluster(this,u,target,.15,u.weaponDamage,bonus,1,crit,'ground');this.effect('flame',u,end,.35,.35);
  }else if(u.unitType==='baneling'){
   const radius=equipmentAreaRadius(this,u,2.2),source=SOURCE_WEAPON_PATTERNS.baneling,explosion=equipmentAreaFactor(this,u),structureDamage=(source.structureDamage+expeditionWeaponUpgrade(this,u,source.structureEffectId).damage)*expeditionWeaponScale(this,u)*this.enemyDamageFactor(u)*explosion;
   this.hash.query(u,radius+2,b=>{if(b.owner!==u.owner&&!b.flying&&(!this.terrain||this.terrain.walkLine(u,b,0))&&this.edgeDistance(u,b)<=radius){const structure=b.attributes.includes('Structure'),before=b.hp,shield='shield' in b?Number(b.shield)||0:0;this.hit(b,structure?structureDamage:u.weaponDamage*this.enemyDamageFactor(u)*explosion,structure?[]:bonus.map(entry=>({...entry,amount:entry.amount*this.enemyDamageFactor(u)*explosion})),1,u.owner,.5,structure?1-source.structureArmorReduction:0,u.id,false,false,0,false,false,true,{direct:false,outer:this.edgeDistance(u,b)>radius*.5});if(b.id===target.id){
    const loss=Math.max(0,before-b.hp);
    if(u.plagueOrigin&&'unitType' in b)plagueHit(this,u,b as Entity,loss,loss+Math.max(0,shield-((b as Entity).shield??0)),u.weaponDamage*this.enemyDamageFactor(u)*explosion);
    applyEquipmentTrueHit(this,u,b);
   }}});
   equipmentCluster(this,u,u,2.2,u.weaponDamage,bonus,1,crit,'ground');this.effect('explosion',u,u,radius,.55);
   if(u.team==='player'&&u.race==='zerg'&&!u.zergSwarm?.oneUse&&u.temporaryKind!=='hero-baneling'&&u.temporaryKind!=='shop-gland'){u.recoveryUntil=this.time+PLAYER_BANELING.recoverySeconds;u.velocity={x:0,z:0};u.action='idle';u.windup=0;u.pendingTarget=null;u.attackTarget=null;this.visual('baneling-recover',u);}
   else this.hit(u,u.hp+u.armor,[],1,u.owner,0,1);
  }else if(u.mode==='siege'){
   const damage=u.weaponDamage*this.enemyDamageFactor(u)*equipmentAreaFactor(this,u),scaledBonuses=equipmentAreaBonuses(this,u,bonus.map(entry=>({...entry,amount:entry.amount*this.enemyDamageFactor(u)})));
   if(!resolveMechanicalTank(this,u,target,u.weaponDamage,bonus,crit,this.enemyDamageFactor(u),(talentModifiers(this,u).apmDuplicate??0)>0))this.hash.query(target,equipmentAreaRadius(this,u,3),b=>{if(b.id===u.id||b.flying||b.hp<=0)return;const r=distance(target,b),primaryHit=b.id===target.id,band=SIEGE.splash.find(s=>r<=equipmentAreaRadius(this,u,s.radius*(u.eliteId==='tank.2'?1.25:1))+b.unitRadius*.25);if(primaryHit||band){const fraction=band?.fraction??1,mechanicalFactor=doomsdayDirectPacket(u,primaryHit)?.damageFactor??1,scaled=scaledBonuses.map(entry=>({...entry,amount:entry.amount*fraction*(primaryHit?crit:1)*mechanicalFactor}));this.hit(b,damage*fraction*(primaryHit?crit:1)*mechanicalFactor,scaled,1,u.owner,.5,0,u.id,false,false,0,primaryHit,false,false,{direct:primaryHit,outer:!primaryHit&&fraction===SIEGE.splash.at(-1)!.fraction});if(primaryHit)applyEquipmentTrueHit(this,u,b,1,crit);if(primaryHit&&b.hp>0&&(talentModifiers(this,u).apmDuplicate??0)>0)this.hit(b,damage*crit*1.15,scaledBonuses.map(entry=>({...entry,amount:entry.amount*crit*1.15})),1,u.owner,.5,0,u.id,false,false,0,true);}});equipmentCluster(this,u,target,Math.max(...SIEGE.splash.map(s=>s.radius)),u.weaponDamage,bonus,1,crit,'ground');this.effect('explosion',u,target,equipmentAreaRadius(this,u,1.25),.4);
  }else {this.attackHit(u,target,u.weaponDamage,bonus,d.attacks,nativeBonus.shieldBonus,true,crit);
   const splash=u.heroId?HERO_SPLASH[u.heroId]:undefined;
   if(splash){
    const center=splash.center==='source'?u:target,angle=u.attackFacing,extra=[...this.entities.values()].filter(b=>b.id!==target.id&&b.owner!==u.owner&&b.hp>0&&(splash.plane==='ground'?!b.flying:b.flying===target.flying)&&this.hasAttackLine(u,b)&&distance(center,b)<=equipmentAreaRadius(this,u,splash.radius)+b.unitRadius&&(splash.arc===360||Math.abs(angleDelta(Math.atan2(b.x-u.x,b.z-u.z),angle))<=splash.arc*Math.PI/360)).sort((a,b)=>distance(center,a)-distance(center,b)||a.id-b.id).slice(0,splash.max);
    for(const victim of extra){const factor=this.enemyDamageFactor(u),fraction=splash.fraction;this.hit(victim,u.weaponDamage*fraction*factor,bonus.map(entry=>({...entry,amount:entry.amount*fraction*factor})),u.heroId==='artanis'?2:1,u.owner,.5,0,u.id,false,false,0,false);}
   }
   this.effect('shot',u,target,.1,u.unitType==='marine'?.1:.2);}
 }
 toggleTanks(){return this.toggleFamilyMode('tank');}
 updateTank(u:Entity,_anchorDistance:number,dt:number){if(u.armed&&(u.armed.cardId==='B08'||u.armed.cardId==='O02'&&u.eliteId==='tank.2')){if(u.mode!=='siege'){u.mode='siege';this.refreshStats(u);}u.desiredMode='siege';u.modeTimer=0;return false;}if(u.unitType!=='tank'||revisedElite(u)&&u.eliteId==='tank.1')return false;
  if(u.modeTimer>0){u.modeTimer=Math.max(0,u.modeTimer-dt);u.velocity={x:0,z:0};if(u.modeTimer<=1e-8){u.mode=u.action==='sieging'?'siege':'tank';u.siegeSince=u.mode==='siege'?this.time:undefined;u.action='idle';this.refreshStats(u);}return true;}
  if(u.mode!==u.desiredMode){u.action=u.desiredMode==='siege'?'sieging':'unsieging';u.modeTimer=Math.max(.25,(u.desiredMode==='siege'?SIEGE.deploySeconds:SIEGE.undeploySeconds)*(this.upgrades.has('siege')?.8:1)*(1-(talentModifiers(this,u).transformTimeReductionPct??0)))*doomsdayTransformFactor(this,u);u.siegeSince=undefined;u.velocity={x:0,z:0};u.windup=0;u.pendingTarget=null;return true;}
  return false;
 }
 heal(u:Entity,dt:number){const before=u.energy,result=healExpedition(this,u,dt);doomsdayBattery(this,u,before);return result;}
 updateBile(u:Entity,dt:number){if(equipmentRavagerBile(this,u,dt)||zergEliteBile(this,u,dt))return;u.bileCooldown-=dt;if(u.bileCooldown>0)return;const radius=BILE.radius;const target=[...this.entities.values()].filter(e=>e.hp>0&&e.owner!==u.owner&&this.visibleTo(e,u.owner)&&this.edgeDistance(u,e)<=BILE.range&&this.hasAttackLine(u,e)&&!this.effects.some(f=>f.kind==='bile'&&f.owner===u.owner&&f.until>this.time&&distance(f.end,e)<radius*1.5)&&!this.zergElites.biles.some(f=>f.source.owner===u.owner&&f.impactAt>this.time&&distance(f.point,e)<f.radius*1.5)).sort((a,b)=>distance(u,a)-distance(u,b)||a.id-b.id)[0];
  if(target&&this.edgeDistance(u,target)<=BILE.range){const fx=this.effect('bile',u,target,radius,BILE.delay);fx.damage=BILE.damage*(u.weaponDamage/SC2_UNITS.ravager.attackDamage)*this.enemyDamageFactor(u)*(1+(talentModifiers(this,u,'bile').abilityDamagePct??0));resetInterference(u,'bileCooldown');u.bileCooldown=BILE.cooldown*(1-(talentModifiers(this,u,'bile').abilityCooldownReductionPct??0));}else u.bileCooldown=.12;
 }
 moveGoal(u:Entity){if(u.mission?.holdout&&u.mission.center)return u.mission.center;
  const exitGoal=crossingExitGoal(this,u);if(exitGoal)return exitGoal;
  if(this.order?.kind==='move'&&(u.flying||u.unitType==='reaper'||u.unitType==='colossus')){
   const mobile=(this.movementAllies??this.allies()).filter(a=>a.flying||a.unitType==='reaper'||a.unitType==='colossus');
   this.destinationFormation.plan(mobile,{...this.order.point,facing:this.anchor.facing},this.time,this.mapHalf,this.obstacles,this.terrain,u=>swarmSize(this,u)*unitySpacing(this,u),u=>swarmContactScale(this,u)*unitySpacing(this,u));
   return this.destinationFormation.goal(u);
  }
  u.trailIndex=this.trail.length-1;
  if(!this.movementAllies||!this.formationPlanned){this.formation.plan(this.movementAllies??this.allies(),this.anchor,this.time,this.mapHalf,this.obstacles,this.terrain,u=>swarmSize(this,u)*unitySpacing(this,u),u=>swarmContactScale(this,u)*unitySpacing(this,u));this.formationPlanned=true;}
  return this.formation.goal(u);
 }
 private avoidStationaryBodies(u:Entity,goal:Point):Point {
  if(u.flying||u.owner!=='terran')return goal;
  const settled=(b:Body)=>{if(!('velocity' in b))return true;const e=b as Entity;
   if(e.mode==='siege'||e.modeTimer>0)return true;
   if(e.velocity.x*e.velocity.x+e.velocity.z*e.velocity.z>=.01)return false;
   const target=this.body(e.attackTarget);
   // A front-rank shooter can hold a firing arc instead of its formation slot.
   return this.anchorStoppedFor>.15&&!!target&&this.canFireAt(e,target)||e.action==='idle'&&distance(e,this.moveGoal(e))<.35;
  };
  let detour=this.detours.get(u.id);
  if(detour){const body=this.body(detour.body),remaining={x:goal.x-u.x,z:goal.z-u.z};
   if(!body||swarmCanCross(this,u,body)||body.hp<=0||!settled(body)||this.time>detour.until&&(this.movementStall.get(u.id)??0)>.5||remaining.x*detour.forward.x+remaining.z*detour.forward.z<0){this.detours.delete(u.id);detour=undefined;}
   else {if(distance(u,detour.first)<.45)detour.phase=1;if(distance(u,detour.second)<.45){this.detours.delete(u.id);return goal;}return detour.phase?detour.second:detour.first;}
  }
  const d=distance(u,goal);if(d<.25)return goal;const forward={x:(goal.x-u.x)/d,z:(goal.z-u.z)/d};let blocker:Body|undefined,nearest=Infinity,checked=0;
  this.hash.query(u,4+movementRadius(u),b=>{if(checked++>=20)return false;if(b.id===u.id||swarmCanCross(this,u,b)||b.flying||b.owner!=='terran'||this.terrain&&!this.terrain.sameContactLayer(u,b))return;if(!settled(b)||'velocity' in b&&(b as Entity).mode!=='siege'&&(b as Entity).modeTimer<=0&&(this.movementStall.get(u.id)??0)<.6)return;
   const x=b.x-u.x,z=b.z-u.z,along=x*forward.x+z*forward.z,across=Math.abs(x*forward.z-z*forward.x),r=(swarmContactSpan(this,u,b)+.2)*(this.specialStages.active?.kind==='crossing'?.6:1);
   if(along>0&&along<Math.min(d,4)&&across<r&&along<nearest){blocker=b;nearest=along;}
  });
  if(!blocker)return goal;const b=blocker as Body,r=(swarmContactSpan(this,u,b)+.4)*(this.specialStages.active?.kind==='crossing'?.6:1);
  const combatTarget=this.body(u.attackTarget),combatDetour=this.anchorStoppedFor>.15&&!!combatTarget&&distance(combatTarget,this.anchor)<=Math.max(3,u.attackRange)+TUNING.softLeash;
  // If the desired slot itself is occupied, settle beside it instead of orbiting the defender.
  if(!combatDetour&&distance(goal,b)<swarmContactSpan(this,u,b)+.1&&distance(u,b)<r+.2)return u;
  const cross=(u.x-b.x)*forward.z-(u.z-b.z)*forward.x,side=Math.abs(cross)>.1?Math.sign(cross):(u.id%2?1:-1);
  const bodyClear=(from:Point,to:Point)=>{const dx=to.x-from.x,dz=to.z-from.z,d2=dx*dx+dz*dz;let clear=true;
   this.hash.query({x:(from.x+to.x)/2,z:(from.z+to.z)/2},Math.sqrt(d2)/2+movementRadius(u)+2,other=>{
    if(other.id===u.id||swarmCanCross(this,u,other)||other.owner!=='terran'||other.flying||!settled(other)||this.terrain&&!this.terrain.sameContactLayer(u,other))return;
    const radius=swarmContactSpan(this,u,other)+.04,t=d2>1e-8?Math.max(0,Math.min(1,((other.x-from.x)*dx+(other.z-from.z)*dz)/d2)):0;
    // Allow leaving a current contact, never cutting through the next held shooter.
    if(t<.02&&distance(to,other)>distance(from,other)+.1)return;
    if(Math.hypot(from.x+dx*t-other.x,from.z+dz*t-other.z)<radius){clear=false;return false;}
   },'terran');return clear;
  };
  for(const width of combatDetour?[1,1.5,2]:[1])for(const sign of [side,-side]){const lateral={x:forward.z*r*width*sign,z:-forward.x*r*width*sign},approach=combatDetour?Math.min(r,Math.max(0,(b.x-u.x)*forward.x+(b.z-u.z)*forward.z)):r,first={x:b.x-forward.x*approach+lateral.x,z:b.z-forward.z*approach+lateral.z},second={x:b.x+forward.x*r+lateral.x,z:b.z+forward.z*r+lateral.z};
   if([first,second].some(p=>Math.abs(p.x)+movementRadius(u)>=this.mapHalf||Math.abs(p.z)+movementRadius(u)>=this.mapHalf))continue;
   if(clearLine(u,first,movementRadius(u),this.obstacles,this.terrain)&&clearLine(first,second,movementRadius(u),this.obstacles,this.terrain)&&(!combatDetour||bodyClear(u,first)&&bodyClear(first,second))){
    this.detours.set(u.id,{body:b.id,first,second,phase:0,forward,until:combatDetour?this.time+1:Infinity});return first;
   }
  }
  return u;
 }
 separation(u:Entity){const v={x:0,z:0};let n=0;this.hash.queryPlane(u,2.8,u.flying,b=>{if(n>=12)return false;if(b.id===u.id||swarmCanCross(this,u,b)||equipmentIgnoreContact(this,u,b))return;const dx=u.x-b.x,dz=u.z-b.z,d2=dx*dx+dz*dz,min=(swarmContactSpan(this,u,b)+(u.team==='player'&&b.owner!==u.owner?Math.min(.15,u.attackRange*.3):.15))*(this.specialStages.active?.kind==='crossing'?.6:1);if(d2<min*min){if(!u.flying&&this.terrain&&!this.terrain.sameContactLayer(u,b))return;const d=Math.sqrt(d2),strength=Math.min(3,(min-d)*5);if(d>.001){v.x+=dx/d*strength;v.z+=dz/d*strength;}else{const a=(Math.min(u.id,b.id)*7+Math.max(u.id,b.id)*13)*2.399,sign=u.id<b.id?1:-1;v.x+=Math.sin(a)*strength*sign;v.z+=Math.cos(a)*strength*sign;}n++;}});return v;}
 private moveWhileAiming(u:Entity,dt:number){
  const before={x:u.x,z:u.z},speed=(this.expedition.plague?(u.moveSpeed+plagueBonus(this,u,'move'))*(1-plagueLoss(this,u,'move')):u.moveSpeed)*swarmSpeed(this,u,'move')*timeSlow(this,u)*enemyCloudMoveFactor(this,u)*armedDebuff(this,u).move*equipmentCatchUp(this,u)*(bioStimFactor(this,u))*(this.zoneSlowed.has(u.id)?.8:1)*(this.time<(u.moveSlowUntil??0)?1-(u.moveSlowFactor??0):1);
  const goal=this.moveGoal(u),d=distance(u,goal),direction=Math.hypot(this.marchDirection.x,this.marchDirection.z)>.01?this.marchDirection:{x:(goal.x-u.x)/Math.max(.001,d),z:(goal.z-u.z)/Math.max(.001,d)};
  translate(u,{x:direction.x*Math.min(speed*dt,d),z:direction.z*Math.min(speed*dt,d)},movementRadius(u),u.flying,this.obstacles,this.mapHalf,this.terrain);
  u.velocity.x=(u.x-before.x)/dt;u.velocity.z=(u.z-before.z)/dt;u.distanceWalked+=distance(before,u);
 }
 // Hero passive recovery already ran this step and owns fresh targets of its own.
 private clearInterruptedHealing(u:Entity){if(!u.heroId&&(u.unitType==='medivac'||u.unitType==='science_vessel')&&(u.healTarget!==null||u.healTargets?.length)){u.healTarget=null;u.healTargets=[];}}
 updateUnit(u:Entity,dt:number){const rooted=fieldRooted(this,u),p=armedRootPosition(this,u)??(rooted?(this.fieldEvents.rootPositions.get(u.id)??{x:u.x,z:u.z}):null);if(p){u.x=p.x;u.z=p.z;}try{this.updateUnitNative(u,dt);}finally{if(p){u.x=p.x;u.z=p.z;u.prev={...p};u.velocity={x:0,z:0};if(u.action==='move')u.action='idle';}}}
 private updateUnitNative(u:Entity,dt:number){if(u.hp<=0||expireAdvancedEquipmentBody(this,u)||bioSpecialAction(this,u,dt))return;
  if(u.lastStandUntil&&this.time>=u.lastStandUntil){u.lastStandUntil=undefined;this.expireUnit(u);return;}if((u.temporaryKind==='fun-brood'||u.temporaryKind==='hero-baneling')&&u.temporaryUntil&&this.time>=u.temporaryUntil){this.visual('unit-expired',u);u.hp=0;this.entities.delete(u.id);return;}if(u.temporaryUntil&&this.time>=u.temporaryUntil){if(this.starship.members.has(u.id)&&!this.starship.advancedBodies.has(u.id)&&!this.starship.projections.has(u.id))equipmentPresentation(this,'expiry',u);this.expireUnit(u);return;}
  if(tickCrossingGuard(this,u,dt)||tickArenaHero(this,u,dt))return;if(tickFunUnit(this,u,dt)||tickEncounterUnit(this,u,dt)||tickMissionUnit(this,u,dt))return;const autonomous=u.temporaryKind==='shop-gland'||autonomousEquipmentBody(this,u);if(tickIndependent(this,u,dt)||tickInterceptor(this,u,dt))return;if(!u.heroId&&u.unitType==='lurker'&&u.owner==='zerg'){const boss=u.enemyTier==='boss'||u.enemyTier==='lord',near=boss?false:[...this.entities.values()].some(e=>e.owner==='terran'&&e.hp>0&&this.visibleTo(e,'zerg')&&distance(u,e)<9);u.desiredNativeMode=(boss?(this.time-u.bornAt)%14<8:near)?'lurker_burrowed':'lurker';if((u.enemyTier==='boss'||u.enemyTier==='lord')&&u.nativeMode!==u.desiredNativeMode)u.nativeModeUntil=this.time;}if(u.owner==='terran'&&this.tick%6===0)this.refreshStats(u);if(tickArmedRaider(this,u,dt))return;if(u.owner!=='terran'||!this.missions.fleet.ceasefire){tickTerranElite(this,u,dt);tickProtossElite(this,u,dt);tickTerranHero(this,u,dt);tickZergHero(this,u,dt);tickProtossHero(this,u,dt);}tickExpeditionRecovery(this,u,dt);if((u.owner!=='terran'||!this.missions.fleet.ceasefire)&&tickZergElite(this,u,dt))return;
  if(doomsdayTowMovement(this,u,dt)||armedMovement(this,u,dt))return;
  if(manualMovement(this,u)||u.nativeModeUntil||u.modeTimer>0||(u.stoppedUntil??0)>this.time||u.recoveryUntil)u.approachCharge=undefined;
  if(u.recoveryUntil){if(this.time+1e-8<u.recoveryUntil){this.clearInterruptedHealing(u);u.weaponCooldown=Math.max(0,u.weaponCooldown-dt);u.attackLock=Math.max(0,u.attackLock-dt);u.prev={x:u.x,z:u.z};u.velocity={x:0,z:0};u.action='idle';return;}u.recoveryUntil=undefined;}
  if(talentTransferContains(this,u.id)){this.clearInterruptedHealing(u);u.weaponCooldown=Math.max(0,u.weaponCooldown-dt);u.attackLock=Math.max(0,u.attackLock-dt);u.prev={x:u.x,z:u.z};u.velocity={x:0,z:0};u.action='idle';return;}
  const burrowAction=tickBurrowTactic(this,u,dt);
  if(burrowAction){
   if(burrowAction!==true){
    u.prev.x=u.x;u.prev.z=u.z;u.weaponCooldown=Math.max(0,u.weaponCooldown-dt);
    this.walkUnit(u,dt,burrowAction,undefined,false,false,false,talentModifiers(this,u));
   }
   return;
  }
  if(tickZergSixUnit(this,u,dt))return;
  tickSix(this,u);protossSixTick(this,u);planNativeMode(this,u);const micro=talentModifiers(this,u);if(u.owner!=='terran'||!this.missions.fleet.ceasefire||u.unitType==='queen'||u.unitType==='sentry')tickAutoAbilities(this,u);if((u.stoppedUntil??0)>this.time||tickNativeMode(this,u)){this.clearInterruptedHealing(u);u.prev={x:u.x,z:u.z};u.velocity={x:0,z:0};return;}this.updateElite(u,dt);if(u.owner==='terran'&&!u.flying)this.movementStall.set(u.id,u.action==='move'&&u.mode==='tank'&&u.modeTimer<=0&&distance(u,u.prev)<u.moveSpeed*dt*.15?(this.movementStall.get(u.id)??0)+dt:0);u.prev.x=u.x;u.prev.z=u.z;if(u.unitType!=='medivac')u.healTarget=null;
  u.weaponCooldown=Math.max(0,u.weaponCooldown-dt);u.attackLock=Math.max(0,u.attackLock-dt);
  if(u.cliffTransit&&tickCliffTraversal(this,u,u.cliffTransit.to,dt))return;
  if(u.heroId==='nova'&&this.heroCasts.some(c=>c.source===u.id&&c.at>this.time)){u.velocity={x:0,z:0};u.action='skill';return;}
  const anchorDistance=distance(u,this.anchor);
  if(this.updateTank(u,anchorDistance,dt))return;
  if(this.enemySpecials.act(u,dt))return;
  if(u.unitType==='ravager'&&!u.enemyTier)this.updateBile(u,dt);
  if(u.owner==='terran'&&this.order?.kind==='move'&&this.order.arrived&&distance(u,this.moveGoal(u))<.45+u.unitRadius*.5)this.movePending.delete(u.id);
  const marching=!autonomous&&u.owner==='terran'&&(Math.hypot(this.marchDirection.x,this.marchDirection.z)>.01||tacticalIntent(this,u).moving&&u.moveSpeed>0)&&u.mode!=='siege';
  const ancient=this.expedition.archaeology?.members[u.id];
  if(ancient&&u.arcForm==='wrathwalker'&&(marching||this.time>(ancient.carryUntil??0)))delete ancient.chargeCarry;
  if(u.windup>0&&u.team==='player'&&(u.arcForm&&ancientMoving(this)||marching&&protossSix(u.unitType)&&(this.order?.issuedAt??-1)>=(u.aimStartedAt??this.time))){
   u.windup=0;u.pendingTarget=null;u.attackLock=0;u.aimStartedAt=null;u.thinkAt=this.time;
  }
  if(u.windup>0&&u.team==='player'&&(meleeAttacker(u)||u.arcForm==='wrathwalker')){const pending=this.body(u.pendingTarget);if(!pending||!this.targetAllowed(u,pending)){u.windup=0;u.pendingTarget=null;u.attackLock=0;u.aimStartedAt=null;u.weaponCooldown=Math.max(0,u.nextShotAt-this.time);u.thinkAt=this.time;}}
  if(u.windup>0){u.windup-=dt;if(marching)this.moveWhileAiming(u,dt);else u.velocity={x:0,z:0};u.action='attack';
   const pendingBody=this.body(u.pendingTarget),b=pendingBody&&this.targetAllowed(u,pendingBody)?pendingBody:undefined;if(b){const heading=Math.atan2(b.x-u.x,b.z-u.z);u.attackFacing=u.unitType==='aberration'?u.attackFacing:turn(u.attackFacing,heading,(u.unitType==='tank'?6:u.unitType==='hellion'?4.8:u.owner==='terran'?CONTROL.infantryTurnRate:9)*(micro.aimingSpeedMultiplier??1)*dt);if(u.unitType!=='tank')u.facing=u.attackFacing;}
   if(u.windup>1e-8)return;
   if(this.time+1e-8<u.nextShotAt){u.windup=u.nextShotAt-this.time;return;}
   const beforeShot=u.shotSequence??0;
   if(b&&this.canFireAt(u,b,.5)){if(Math.abs(angleDelta(u.attackFacing,Math.atan2(b.x-u.x,b.z-u.z)))<.3)this.fire(u,b);else if(!marching||this.time-(u.aimStartedAt??this.time)<CONTROL.maxMovingAim){u.windup=dt;return;}}
   // Losing a target during aim is not a shot. Keep the last real shot's deadline,
   // rather than charging an entire new weapon period for a cancelled windup.
   if(u.team==='player'&&(u.shotSequence??0)===beforeShot){u.weaponCooldown=Math.max(0,u.nextShotAt-this.time);u.thinkAt=this.time;}
   u.pendingTarget=null;u.windup=0;u.attackLock=0;u.aimStartedAt=null;if(marching)u.repositionUntil=this.time+((micro.movingFireChance??0)>0&&this.random()<micro.movingFireChance!?0:CONTROL.repositionSeconds);if(u.hp<=0)return;}
  if(u.unitType==='medivac')u.attackTarget=null;
  else if(this.time>=u.thinkAt||u.attackTarget!==null&&(!this.body(u.attackTarget)?.hp||!this.targetAllowed(u,this.body(u.attackTarget)!))){
   u.attackTarget=(autonomous?this.findTarget(u,Math.max(this.mapHalf*2,u.attackRange+2)):(u.zergSix?.temp&&u.zergSix.temp.kind!=='converted'?zergSixTarget(this,u):ancientTarget(this,u)??protossTarget(this,u)??zergSixTarget(this,u)??sixTarget(this,u)??this.squadCombatTarget(u)??this.findTarget(u,u.owner==='terran'?u.attackRange+2:16)))?.id??null;u.thinkAt=this.time+(u.owner==='terran'?CONTROL.thinkSeconds+(u.id%4)*CONTROL.thinkSpread:.12+(u.id%5)*.012);
  }
  let target=this.body(u.attackTarget);if(target&&!this.targetAllowed(u,target))target=undefined;
  const enemyGoal=u.team==='enemy'?enemyRouteGoal(this,u,target):undefined;

  const leash=!autonomous&&anchorDistance>TUNING.softLeash,hard=!autonomous&&anchorDistance>TUNING.hardLeash;
  if(target)selectWeapon(this,u,target);const closeDefense=target&&this.edgeDistance(u,target)<=2.5;
  if(u.unitType==='tank'&&target)u.attackFacing=turn(u.attackFacing,Math.atan2(target.x-u.x,target.z-u.z),6*dt);
  const marchingRearTarget=marching&&u.unitType==='hellion'&&target&&Math.abs(angleDelta(Math.atan2(this.marchDirection.x,this.marchDirection.z),Math.atan2(target.x-u.x,target.z-u.z)))>1.2;
  if(marching&&u.aimStartedAt!==null&&this.time-u.aimStartedAt>CONTROL.maxMovingAim){u.repositionUntil=this.time+CONTROL.repositionSeconds;u.aimStartedAt=null;}
  // Begin the equipped weapon's windup before the next legal hit. Using the
  // base family's marker would add the stone fist or heavy charge twice.
  const damagePoint=u.arcForm?ancientWeaponWindup(u.arcForm,u.activeWeapon):SC2_UNITS[u.unitType].damagePoint;
  const windupLead=Math.max(dt,damagePoint,marching?CONTROL.movingWindup:0);
  const aimLead=u.team==='player'&&(u.arcForm||protossSix(u.unitType))?Math.ceil(windupLead/dt-1e-8)*dt:windupLead;
  if(ancient&&u.arcForm==='scout'&&ancient.groundSinceIntercept&&this.time-(ancient.lastIntercept??-4)>=4)ancient.interceptLoaded=true;
  const intercept=u.arcForm==='scout'&&!!ancient?.interceptLoaded&&!!target?.flying&&!marching;
  if((!ancient||!(ancient.sealed&&ancient.sealed>this.time))&&!(u.arcForm&&ancientMoving(this))&&!(u.owner==='terran'&&isZergSixFamily(u.unitType)&&(movementIntent(this,u)||u.zergSix?.regroup))&&!(u.unitType==='reaver'&&u.psi?.ammo===0)&&!armedSuppressed(this,u)&&target&&this.canFireAt(u,target)&&!holdForFlight(this,u,target)&&!marchingRearTarget&&(!marching||this.time>=u.repositionUntil)&&(!hard||u.mode==='siege'||u.owner==='zerg'||closeDefense)&&(intercept||(u.arcForm||u.weaponCooldown<=1e-8)&&this.time+aimLead+1e-8>=u.nextShotAt)){
   u.aimStartedAt??=this.time;const heading=Math.atan2(target.x-u.x,target.z-u.z);if(u.unitType!=='tank')u.attackFacing=u.facing=turn(u.facing,heading,(u.unitType==='hellion'?4.8:u.owner==='terran'?CONTROL.infantryTurnRate:9)*(micro.aimingSpeedMultiplier??1)*dt);
   if(Math.abs(angleDelta(u.attackFacing,heading))<.3){const data=u.arcForm||u.arcSphere?unitData(u):SC2_UNITS[u.unitType],stim=bioStimFactor(this,u);
    const me=u.arcForm==='wrathwalker'&&this.expedition.archaeology?arcMember(this.expedition.archaeology,u.id,u.bornAt):undefined;
    let windup=data.damagePoint;
    if(u.arcForm==='wrathwalker'&&me){
     windup-=Math.max(windup*(me.precharge??0),me.chargeCarry??0);
     me.usedCarry=(me.chargeCarry??0)>0;me.chargeStart=this.time;delete me.precharge;delete me.chargeCarry;
    }
    if(intercept)u.nextShotAt=this.time;
    if(this.expedition.plague&&u.unitType==='hydralisk')u.plagueMelee=this.edgeDistance(u,target)<=HYDRALISK_MELEE.range;
    u.weaponCooldown=(u.unitType==='hydralisk'&&this.edgeDistance(u,target)<=HYDRALISK_MELEE.range?HYDRALISK_MELEE.period*u.attackPeriod/SC2_UNITS.hydralisk.attackPeriod:u.attackPeriod)/(this.expedition.archaeology?energizerRate(this,u):1)/heroAttackSpeed(this,u)/swarmSpeed(this,u,'attack')/stim/(u.slowUntil&&u.slowUntil>this.time?1-(u.slowFactor??0):1)/this.enemyAttackSpeedFactor(u)/bioEnemySpeed(this,u)/(1-Math.min(.3,this.statuses.value(u.id,'neural',this.time)));u.shotInterval=u.weaponCooldown;u.windup=Math.max(dt,Math.max(windup,marching?CONTROL.movingWindup:0)*doomsdayAimFactor(this,u,target));u.attackLock=u.windup;u.pendingTarget=target.id;warnEnemyBrood(this,u,target);u.approachCharge=undefined;u.action='attack';if(marching)this.moveWhileAiming(u,dt);else u.velocity={x:0,z:0};return;}
   // A committed firing turn must not be cancelled by formation steering in the same tick.
   if(marching)this.moveWhileAiming(u,dt);else u.velocity={x:0,z:0};u.action='idle';return;
  }
  u.aimStartedAt=null;
  if(u.nativeMode==='mine_burrowed'||u.nativeMode==='liberator_ag'||u.mode==='siege'||u.owner!=='terran'&&u.nativeMode==='lurker_burrowed'){u.action='idle';u.velocity={x:0,z:0};return;}
  if((!hard||u.owner==='zerg')&&tickZealotCharge(this,u,target,dt))return;
  let goal:Point=autonomous?(target??u):u.owner==='terran'?this.moveGoal(u):enemyGoal!;
  const pursuit=target;
  const deploying=!autonomous&&u.owner==='terran'&&u.weaponDamage>0&&pursuit&&!u.zergSix?.regroup&&!hard&&!manualMovement(this,u)&&(meleeAttacker(u)||!marching&&this.anchorStoppedFor>.15)&&distance(pursuit,this.anchor)<=Math.max(3,u.attackRange)+TUNING.softLeash;
  if(deploying){
   goal=plannedPosition(this,u,pursuit!)??this.engagement.goal(u,pursuit!,this.movementAllies??this.allies(),this.anchor,this.time,this.mapHalf,this.obstacles,this.terrain);
   if(isZergSixFamily(u.unitType)&&!u.zergSix?.temp){
    const radius=u.unitType==='aberration'?6:4,offset=distance(this.anchor,goal);
    if(offset>radius)goal={x:this.anchor.x+(goal.x-this.anchor.x)*radius/offset,z:this.anchor.z+(goal.z-this.anchor.z)*radius/offset};
   }
  }
  if(u.owner==='zerg'&&u.guardianPod!==null){const p=this.pods.find(p=>p.id===u.guardianPod&&p.status==='active');if(p&&(!target||u.id%3!==0&&distance(u,target)>4))goal=p;}
  if(u.owner==='zerg'&&target&&this.edgeDistance(u,target)<=u.attackRange*.85)goal=u;

  // Hold a useful firing position while the anchor is still; do not turn back to the slot after every bullet.
  if(u.owner==='terran'&&u.unitType!=='medivac'&&target&&!hard&&!u.zergSix?.regroup&&!manualMovement(this,u)&&this.anchorStoppedFor>.1&&this.edgeDistance(u,target)<=u.attackRange&&this.hasAttackLine(u,target)){
   if(u.arcForm)u.attackFacing=u.facing=turn(u.facing,Math.atan2(target.x-u.x,target.z-u.z),CONTROL.infantryTurnRate*dt);
   u.velocity={x:0,z:0};u.action='idle';return;
  }
  if(u.unitType==='medivac'||u.unitType==='science_vessel'){const patient=this.heal(u,dt);if(patient&&!hard&&!manualMovement(this,u)){
   if(this.edgeDistance(u,patient)<=HEAL.range){if(this.anchorStoppedFor>.15){u.velocity.x=0;u.velocity.z=0;return;}}
   else if(this.anchorStoppedFor>.15&&!leash)goal=patient;
  }}
  // Marching intent wins over a rear formation slot: do not reverse just to reform a row.
  // A short forward shoulder stays close to the anchor and must be directly traversable.
  if(!autonomous&&u.owner==='terran'&&!deploying&&this.anchorMovingFor>0&&!(this.order&&(u.flying||u.unitType==='reaper'||u.unitType==='colossus'))){
   const sx=Math.sin(this.anchor.facing),sz=Math.cos(this.anchor.facing),dx=goal.x-u.x,dz=goal.z-u.z;
   if(dx*sx+dz*sz<-.15){const forward=Math.min(1.5,Math.max(0,(this.anchor.x-u.x)*sx+(this.anchor.z-u.z)*sz+.8)),side=Math.max(-.6,Math.min(.6,dx*sz-dz*sx)),march={x:u.x+sx*forward+sz*side,z:u.z+sz*forward-sx*side};
    if(Math.abs(march.x)+u.unitRadius<this.mapHalf&&Math.abs(march.z)+u.unitRadius<this.mapHalf&&(u.flying||clearLine(u,march,u.unitRadius,this.obstacles,this.terrain)))goal=march;
   }
  }
  const yieldGoal=!deploying?yieldingPosition(this,u):undefined;if(yieldGoal)goal=yieldGoal;
  this.walkUnit(u,dt,goal,target,!!deploying,autonomous,hard,micro);
 }
 private walkUnit(u:Entity,dt:number,goal:Point,target:Body|undefined,deploying:boolean,autonomous:boolean,hard:boolean,micro:ReturnType<typeof talentModifiers>){
  let speed=(this.expedition.archaeology?arcSlow(this,u):1)*(this.expedition.plague?(u.moveSpeed+plagueBonus(this,u,'move'))*(1-plagueLoss(this,u,'move')):u.moveSpeed)*swarmSpeed(this,u,'move')*timeSlow(this,u)*enemyCloudMoveFactor(this,u)*doomsdaySlow(this,u)*armedDebuff(this,u).move*equipmentCatchUp(this,u)*(1-Math.max(eliteDebuffValue(this,u,'move'),zergEliteDebuff(this,u,'move'),protossEliteDebuff(this,u,'move'),compositeEliteDebuff(this,u,'move'),compositeHeroDebuff(this,u,'moveSlow')))*(bioStimFactor(this,u))*(u.slowUntil&&u.slowUntil>this.time?1-(u.slowFactor??0):1)*(this.zoneSlowed.has(u.id)?.8:1)*(this.time<(u.moveSlowUntil??0)?1-(u.moveSlowFactor??0):1);
  if(u.owner==='terran'&&micro.catchupThreshold!==undefined&&distance(u,this.anchor)>micro.catchupThreshold)speed*=1+(micro.catchupSpeedPct??0);
  if(u.owner==='terran'&&hard)speed*=TUNING.catchUp;
  if(u.owner==='zerg'){speed*=this.enemyMoveFactor(u);if(u.enemyOrigin==='special'){speed*=this.config.speed;if(u.unitType==='baneling'&&this.stage>=9)speed*=1.3;}}
  if(!hard&&tickApproachCharge(this,u,target,dt,speed))return;
  if(hard)u.approachCharge=undefined;
  if(!u.flying){
   // Native movers may cross a nearby legal cliff toward explicit movement intent.
   // Keep ordinary ground navigation and its ramp restrictions unchanged.
   const rawGoal=!autonomous&&u.owner==='terran'&&this.order?.kind==='move'&&!this.order.arrived?this.order.point:goal;
   if(tickCliffTraversal(this,u,rawGoal,dt)){this.navigation.delete(u.id);return;}
   const cached=this.navigation.get(u.id);
   const staleContact=deploying&&meleeAttacker(u)&&cached&&distance(u,cached.goal)<.12&&distance(goal,cached.requested)>.005;
   if(!cached||staleContact||this.time>=cached.until||!cached.stalled&&distance(u,cached.goal)<.7&&distance(cached.goal,cached.requested)>.5||distance(goal,cached.requested)>2){
    const routed=steerGoal(u,goal,movementRadius(u),this.obstacles,this.terrain,this.mapHalf);
    this.navigation.set(u.id,{goal:{x:routed.x,z:routed.z},requested:{x:goal.x,z:goal.z},until:this.time+.15+(u.id%4)*.01,stalled:distance(u,routed)<.02});
   }
   goal=this.navigation.get(u.id)!.goal;
  }
  goal=meleeAttacker(u)&&!u.flying&&u.team==='player'&&target&&(deploying||autonomous)?meleeApproachGoal(this,u,target,goal):this.avoidStationaryBodies(u,goal);
  if(deploying&&meleeAttacker(u)&&target&&distance(u,goal)<.005&&!this.canFireAt(u,target)){
   // A moving enemy may have stepped just beyond the point reserved for this blade.
   // Try a legal contact point before deferring that enemy as unreachable.
   if(u.unitType==='dark_templar'&&!u.heroId&&!u.eliteId&&target.hp+(this.entities.get(target.id)?.shield??0)<=u.weaponDamage&&this.canFireAt(u,target,.12)){
    const step=(this.edgeDistance(u,target)-u.attackRange*.75)/distance(u,target);
    const contact={x:u.x+(target.x-u.x)*step,z:u.z+(target.z-u.z)*step};
    goal=meleeApproachGoal(this,u,target,contact);
   }
   if(distance(u,goal)<.005){this.engagement.defer(u.id,target.id,this.time);u.thinkAt=this.time;}
  }
  if(holdEcho(this,u))return;
  locomote(u,goal,this.expedition.unity?moveUnity(this,u,speed,goal):speed,this.separation(u),dt,this.obstacles,this.sandbox&&!this.specialStages.active?TUNING.worldHalf:this.mapHalf,this.terrain,deploying&&u.attackRange<1.5?.005:.08);
 }
 updatePods(){this.releaseWaitingPodGuards();for(const p of this.pods){
  if(p.status==='falling'){if(this.time>=p.landedAt-1e-8)this.landPod(p);continue;}
  if(p.status!=='active'&&p.status!=='opening')continue;
  if(p.hp<=0){p.status='destroyed';p.resolvedAt=this.time;this.stats.failed+=p.passengers.filter(c=>c.status==='waiting').length;for(const c of p.passengers)if(c.status==='waiting')c.status='lost';this.visual('pod-destroy',p);this.announce('降落仓被毁 · 士兵阵亡');for(const id of p.guardianIds){const u=this.entities.get(id);if(u)u.guardianPod=null;}continue;}
  let threat=p.guardianIds.size<p.guardTypes.length||[...p.guardianIds].some(id=>(this.entities.get(id)?.hp??0)>0);this.hash.query(p,6,b=>{if(b.owner==='zerg'&&!isExperience(b)&&b.hp>0&&!this.economicTargets.has(b.id))threat=true;});
  if(threat){p.status='active';p.resolvedAt=null;continue;}
  if(p.status==='active'){p.status='opening';p.resolvedAt=this.time;this.visual('pod-open',p);}
  else if(this.time-(p.resolvedAt??this.time)>=ECONOMY.openingSeconds-1e-8&&this.time>=p.nextExitAt){const passenger=p.passengers.find(c=>c.status==='waiting');if(!passenger)continue;
   const index=p.passengers.indexOf(passenger),job=deliveryJob(this,p.jobId),tactical=job?.passengers[index]?.purpose==='tacticalProgress',companion=job?.passengers[index]?.pairHalf===1;
   const pos=tactical||companion||this.familySeatCount(p.unitType)<this.familyCap(p.unitType)?this.freePosition(p.unitType,p,1.8,4.5):p;if(!pos||!tactical&&!companion&&this.ordinaryCapacity(p.unitType)<=0)continue;
   if(!tactical&&receiptNeeded(this,p,index))return;releasePaidPassenger(this,p,index,pos);
  }
 }}
 spawnWave(){if(this.scheduledStage!==this.stage)this.prepareStage();const wave=this.waves[this.stageWave];if(!wave)return;this.wave++;this.stageWave++;
  const members=wave.members??wave.types.map((type,i)=>({type,offset:i*this.config.entranceSpacing,lane:i,stamp:this.enemyStamp(this.stage,wave.at+i*this.config.entranceSpacing),resources:{minerals:1,gas:1}}));
  members.forEach((m,i)=>{
   const at=this.stageStartedAt+wave.at+m.offset,density=m.stamp.density;
   if(this.expedition.zergEncounters&&density!==1){
    const bearing=this.endless?wave.bearing+(density===.3?.06:-.06):this.stage===2?(m.lane%2?0:Math.PI):wave.bearing+(this.stage>=5&&m.lane%2?Math.PI:0);
    queueLegacyExperience(this,{role:'experience',origin:'legacy',id:'old:'+this.stage+':'+(this.endless?.round??0)+':'+m.lane+':'+density,
     ordinal:m.lane,at,bearing,stamp:{...m.stamp},resources:{minerals:0,gas:0},type:m.type as ExperienceType,health:density});
    return;
   }
   this.ambientBacklog.push({type:m.type,bearing:wave.bearing,at,campaignStage:this.stage,lane:m.lane,stamp:{...m.stamp},resources:{...m.resources},detector:density===1&&i===0&&(!!this.endless||this.stage>=4&&this.stageWave===1)});
  });
  if(this.endless?.pacing?.nextWaveIndex!==undefined&&this.stageWave===this.waves.length){this.endless.pacing.previousWave=wave;this.waves=prepareEndlessWaveWindow(this.seed,this.endless,this.difficulty,this.endless.pacing.nextWaveIndex);this.stageWave=0;}
  this.ambientBacklog.sort((a,b)=>a.at-b.at);this.nextWave=this.stageStartedAt+(this.waves[this.stageWave]?.at??Infinity);this.releaseAmbient();
 }
 private releaseAmbient(){if(this.fieldEvents.horde){const due=this.ambientBacklog.filter(e=>e.at<=this.time+1e-8);this.fieldEvents.horde.replaced+=due.length;this.ambientBacklog=this.ambientBacklog.filter(e=>e.at>this.time+1e-8);return;}if(this.ambientBacklog[0]?.at<=this.time+1e-8)clearExperienceFor(this,this.ambientBacklog.filter(e=>e.at<=this.time+1e-8).length);let slots=Math.max(0,this.nonBossCapacity()-this.enemyCount()),eventPool:Point[]|undefined,endlessAllies:Entity[]|undefined;while(slots-->0&&this.ambientBacklog.length&&this.ambientBacklog[0].at<=this.time+1e-8){
   const e=this.ambientBacklog[0],lane=e.lane??this.stats.ambientSpawned,density=e.stamp?.density??1,spread=density===.3?.06:density===.5?-.06:0;
   if(this.endless){const radius=SC2_UNITS[e.type].unitRadius*TUNING.unitScale,start=((Math.round(e.bearing/(Math.PI/4))%8)+8)%8;let entry:Point|undefined;for(let i=0;i<ENDLESS_ENTRANCES.length;i++){const base=ENDLESS_ENTRANCES[(start+i)%ENDLESS_ENTRANCES.length],angle=Math.atan2(base.x,base.z)+((lane%7)-3)*.022+spread,p={x:Math.sin(angle)*69,z:Math.cos(angle)*69};if((endlessAllies??=this.allies()).every(u=>distance(u,p)>=18)&&(!this.terrain||this.terrain.canOccupy(p,radius))){entry=p;break;}}if(!entry)break;this.ambientBacklog.shift();const unit=this.addUnit(e.type,'zerg',entry.x,entry.z,1,'regular',e.campaignStage??this.stage,e.stamp);unit.enemyResources=e.resources;if(e.detector)unit.detector=true;this.stats.ambientSpawned++;continue;}
  // Only enemy entities are added in this loop; the anchor and terrain cells stay fixed.
  // Keep the original random draw even when the desired arc makes this fallback unused.
  if(!eventPool){const min=Math.min(12,this.mapHalf*.75),candidates=this.spawnCells.filter(p=>distance(p,this.anchor)>=min&&distance(p,this.anchor)<=Infinity);eventPool=candidates.length?candidates:this.spawnCells;}
  const base={...(eventPool[Math.floor(this.random()*eventPool.length)]??{x:0,z:0})},sourceStage=e.campaignStage??this.stage,angle=sourceStage===2?(lane%2?0:Math.PI):e.bearing+(sourceStage>=5&&lane%2?Math.PI:0);
  // Distribute a wave along its approach arc; do not stack every attacker on one point.
  const arc=angle+((lane%9)-4)*.17+spread,range=Math.min(24,this.mapHalf*.9)*(0.86+(lane%3)*.06);
  const desired=this.nearbyPoint(this.anchor,range,arc),radius=SC2_UNITS[e.type].unitRadius*TUNING.unitScale;let p=distance(desired,this.anchor)>=8?desired:base;
  if(blocked(p,radius,this.obstacles)||this.terrain&&!this.terrain.canOccupy(p,radius)){let fallback:Point|undefined,best=Infinity;for(const q of this.spawnCells){if(distance(q,this.anchor)<8||blocked(q,radius,this.obstacles)||this.terrain&&!this.terrain.canOccupy(q,radius))continue;const d=distance(q,desired);if(!fallback||d<best){fallback=q;best=d;}}if(!fallback)break;p=fallback;}
  this.ambientBacklog.shift();const unit=this.addUnit(e.type,'zerg',p.x,p.z,1,'regular',sourceStage,e.stamp);unit.enemyResources=e.resources;if(e.detector)unit.detector=true;if(density===1&&this.campaign18Runtime&&e.campaignStage===this.campaign18Runtime.stage)this.campaign18Runtime.spawned.waves+=CAMPAIGN18_WEIGHTS[e.type];this.stats.ambientSpawned++;}}
 private releaseSwarm(){if(this.fieldEvents.horde){this.swarm.pending=this.swarm.pending.filter(b=>b.at>this.time+1e-8);return;}
  if(this.ambientBacklog.some(e=>e.at<=this.time)||this.nextSpecial<this.specialPlan.length&&this.specialPlan[this.nextSpecial].at<=this.stageElapsed)return;
  let slots=Math.min(8,Math.max(0,this.nonBossCapacity()-this.enemyCount()));
  while(slots-->0&&this.swarm.pending.length&&this.swarm.pending[0].at<=this.time+1e-8){
   const batch=this.swarm.pending[0],type=SWARM_TYPES.find(t=>batch.counts[t]>0);if(!type){this.swarm.pending.shift();slots++;continue;}
   const radius=SC2_UNITS[type].unitRadius*TUNING.unitScale,serial=this.swarm.spawned;
   const desired=this.endless?ENDLESS_ENTRANCES[serial%8]:{x:this.anchor.x+Math.sin(batch.bearing+(serial%9-4)*.12)*22,z:this.anchor.z+Math.cos(batch.bearing+(serial%9-4)*.12)*22};
   this.swarmSpawnCache=this.swarmSpawnCache.filter(c=>c.cells===this.spawnCells);
   let cache=this.swarmSpawnCache.find(c=>c.radius===radius);
   if(!cache){cache={cells:this.spawnCells,radius,points:this.spawnCells.filter(p=>Math.abs(p.x)+radius<this.mapHalf&&Math.abs(p.z)+radius<this.mapHalf&&!blocked(p,radius,this.obstacles)&&(!this.terrain||this.terrain.canOccupy(p,radius)))};this.swarmSpawnCache.push(cache);}
   const point=cache.points.reduce<Point|undefined>((best,p)=>distance(p,this.anchor)>=8&&(!best||distance(p,desired)<distance(best,desired))?p:best,undefined);
   if(!point)break;
   const unit=this.addUnit(type,'zerg',point.x,point.z,1,'swarm');unit.guardOrigin=false;batch.counts[type]--;this.swarm.spawned++;this.swarm.firstSpawnAt??=this.time;this.swarm.lastSpawnAt=this.time;
   if(SWARM_TYPES.every(t=>batch.counts[t]===0))this.swarm.pending.shift();
  }
 }
 endStage(){if(!canGuidedEndStage(this))return;if(this.specialStages.active)return;if(this.phase!=='battle'||!this.endless&&this.stage===18&&this.stageElapsed<this.duration-1e-8)return;this.specialStages.portal=null;this.fieldEvents.horde=null;this.fieldEvents.pickups=[];this.fieldEvents.attackUntil=0;this.fieldEvents.armorUntil=0;this.fieldEvents.roots.clear();this.fieldEvents.rootGenerations.clear();this.fieldEvents.rootPositions.clear();this.atomicMutation(()=>recoverBossLoot(this));if(this.talentTransferPlan)cancelTransfer(this);this.cancelOrder();
  if(!this.endless&&this.difficulty==='hell'&&this.expansionHives.size){this.phase='lost';cancelMissions(this);settleEquipment(this.starship.account,'failure');this.announce('扩张虫巢尚未清除 · 战线失守');return;}
  if(!this.endless&&this.stage===18&&(!this.hive||this.hive.hp>0||!this.campaign18Runtime?.finalBossKilled||!this.allies().some(u=>hasCombatPotential(this,u)))){this.phase='lost';cancelMissions(this);settleEquipment(this.starship.account,'failure');this.announce('未能在期限内摧毁虫巢、击杀雷兽首领并保住小队');return;}
  clearEquipmentFortifications(this);clearArmedStage(this);clearDoomsdayBattle(this);clearZergSixStage(this);
  if(!shortLesson(this)&&!this.sandbox&&this.runId)this.permanentProfile.recordDifficultyProgress(this.difficulty,this.stage,this.endless?.round);
  if(!shortLesson(this)&&!this.endless&&this.runId){const points=talentPointsForStage(this.difficulty,this.stage);if(points)this.awardPermanentResource(this.runId+':stage:'+this.stage,points);}
   const [m,g]=this.config.reward,f=incomeFactor(this.difficulty)*(1+.15*this.talent('bonus_income')),roundReceipt=this.endless&&this.runId?`${this.runId}:endless-round:${this.endless.round}`:null,alreadyPaid=!!roundReceipt&&this.endlessRoundReceipts.includes(roundReceipt);
   const gearClear=alreadyPaid?{minerals:0,gas:0}:equipmentStageReward(this),clearM=guided(this)?0:m*f*(1+equipmentValue(this,'stage_reward_percent'))+gearClear.minerals,clearG=guided(this)?0:g*f*(1+equipmentValue(this,'stage_reward_percent'))+gearClear.gas;
   this.clearReceipt={stage:this.stage,minerals:alreadyPaid?0:clearM,gas:alreadyPaid?0:clearG};if(!alreadyPaid){this.wallet.minerals+=clearM;this.wallet.gas+=clearG;this.economyTotals.clear.minerals+=clearM;this.economyTotals.clear.gas+=clearG;if(roundReceipt)this.endlessRoundReceipts.push(roundReceipt);}
  if(!this.endless&&this.stage===18){cancelExpandedEncounters(this,'success');cancelMissions(this);this.phase='won';this.rewards=[];this.rewardClaimed=true;if(!this.sandbox&&this.runId&&(this.difficulty==='hard'||this.difficulty==='hell'))this.permanentProfile.recordHardCampaignClear(this.runConfig?.race??this.selectedRace);this.announce('主巢已摧毁 · 小队撤离成功');return;}
  for(const [id,u] of this.entities)if(u.mission?.supportStage!==undefined&&u.mission.supportStage<=this.stage){u.hp=0;this.entities.delete(id);}
  clearAdvancedEquipmentTemporaries(this);clearEquipmentHeroStage(this);this.phase='reward';this.rewardRound=this.endless&&this.endless.round%4!==0?'random':'building';this.rewardClaimed=false;this.rerolls=0;
  beginExpeditionWindow(this.expedition,this.draftStage,this.draftWindowId,this.talent('window_shop'),this.talent('free_purchase'));
  beginEquipmentWindow(this);if(!equipmentDevelopmentLimit(this))this.rewardRound='random';
  if(this.rewardRound==='random')this.expedition.developmentBought=true;
  prepareArmedChoices(this);offerSpecialTicket(this);this.rewards=this.rewardRound==='building'?this.generateDevelopmentOffers(this.draftWindowKey):this.generateReinforcementDraft(this.draftWindowKey);this.changed();
 }
 rerollCost(){return equipmentRefreshPrice(this,expeditionRefreshCost(this.expedition,this.draftStage,this.rewardRound,this.draftWindowId,this.talent('reroll_fan'),this.talent('permanent_discount'))??Infinity);}
 reroll(){return this.atomicMutation(()=>refreshOffers(this));}
 choose(id:string,variantId?:EliteId,targetFacilityId?:number){if(!guidedAllows(this,'buy',id))return false;return this.atomicMutation(()=>{if(this.expedition.pendingShopElite||this.expedition.pendingShopSupply||pendingBuildChoice(this))return false;const offer=findDevelopmentOffer(this,id),effect=offer&&'expeditionEffect' in offer?(offer as import('./progression/expedition-drafts').ExpeditionReward).expeditionEffect:null;if(effect?.kind==='supply'&&effect.mode==='direct'&&offer&&this.canChooseReward(offer)&&!this.expedition.familySlots.includes(effect.family)&&this.expedition.familySlots.length>=this.squadCap()){this.expedition.pendingShopSupply={offerId:id,revision:this.expedition.shopRevision};this.changed();return true;}if(effect?.kind==='elite'&&offer&&this.canChooseReward(offer)){const selected=this.resolveEliteVariant(effect.family,variantId);if(!selected)return false;if(!this.eliteOwned(selected)&&(this.expedition.build?.main==='doomsday'?availableNewBodies(this,effect.family)<=0:this.familySeatCount(effect.family)>=this.familyMemberCap(effect.family))){this.expedition.pendingShopElite={offerId:id,variantId:selected,revision:this.expedition.shopRevision};this.changed();return true;}}const building=this.rewardRound==='building',ok=purchaseOffer(this,id,variantId,targetFacilityId);if(ok&&building){if(this.expedition.developmentBought){if(!guided(this))this.finishRewardRound();}else this.rewards=this.generateDevelopmentOffers(this.draftWindowKey);}return ok;});}
 cancelShopSupply(){if(!this.expedition.pendingShopSupply)return false;this.expedition.pendingShopSupply=null;this.changed();return true;}
 confirmShopSupply(old:FamilyId){return this.atomicMutation(()=>{const p=this.expedition.pendingShopSupply;if(!p||p.revision!==this.expedition.shopRevision)return false;const ok=purchaseOffer(this,p.offerId,undefined,undefined,old);if(ok){this.expedition.pendingShopSupply=null;this.changed();}return ok;});}
 cancelShopElite(){if(!this.expedition.pendingShopElite)return false;this.expedition.pendingShopElite=null;this.changed();return true;}
 confirmShopElite(targetId:number){return this.atomicMutation(()=>{const pending=this.expedition.pendingShopElite;if(!pending||pending.revision!==this.expedition.shopRevision)return false;const ok=this.expedition.eliteContracts.some(c=>c.id===pending.offerId)?purchaseEliteContract(this,pending.offerId,pending.variantId,targetId):purchaseOffer(this,pending.offerId,pending.variantId,targetId);if(ok){this.expedition.pendingShopElite=null;this.changed();}return ok;});}
 buyEliteContract(id:string,variantId?:EliteId){return this.atomicMutation(()=>{if(this.expedition.pendingShopElite||this.expedition.pendingShopSupply)return false;const contract=this.expedition.eliteContracts.find(c=>c.id===id);if(this.phase!=='reward'||this.rewardRound!=='random'||!contract||contract.purchased||this.expedition.eliteContractWindow!==this.draftWindowId||this.wallet.minerals<contract.minerals||this.wallet.gas<contract.gas)return false;const selected=this.resolveEliteVariant(contract.family,variantId);if(!selected)return false;if(!this.eliteOwned(selected)&&(this.expedition.build?.main==='doomsday'?availableNewBodies(this,contract.family)<=0:this.familySeatCount(contract.family)>=this.familyMemberCap(contract.family))){this.expedition.pendingShopElite={offerId:id,variantId:selected,revision:this.expedition.shopRevision};this.changed();return true;}return purchaseEliteContract(this,id,selected);});}
 setTacticalEvolutionPlan(family:FamilyId,targetEntityId:number,direction:TacticalDirection){return this.atomicMutation(()=>setTacticalPlan(this,family,targetEntityId,direction));}
 setTacticalEvolutionEnabled(family:FamilyId,enabled:boolean){return this.atomicMutation(()=>setTacticalEnabled(this,family,enabled));}
 previewTacticalEvolutionCancellation(family:FamilyId){return previewTacticalCancellation(this,family);}
 cancelTacticalEvolutionPlan(family:FamilyId,expectedRevision:number){return this.atomicMutation(()=>cancelTacticalPlan(this,family,expectedRevision));}
 skipReward(){if(!guidedAllows(this,'round'))return false;if(this.phase!=='reward'||this.rewardClaimed||this.expedition.pendingShopElite||this.expedition.pendingShopSupply||pendingBuildChoice(this))return false;return this.finishRewardRound();}
 private finishRewardRound(){if(this.rewardRound==='building'){this.expedition.developmentBought=true;this.expedition.shopRevision++;this.rewardRound='random';this.rewards=[];this.rewards=reinforcementOffers(this);this.changed();return true;}endReinforcement(this);if(this.endlessEntry){this.endlessEntry.ready=true;this.phase='endless-ready';this.rewards=[];this.changed();return true;}return this.nextStage();}
 private nextStage(){
  // Capacity can delay an original event beyond its chapter. Keep its source
  // tuning and priority in the already-saved event queue instead of dropping it.
  const deferred=this.endless?[]:this.specialPlan.slice(this.nextSpecial).map(e=>({...e,at:0,...('budget' in e?{sourceStage:e.sourceStage??this.stage}:{})}));
  advanceStageLoot(this);
  this.rewardClaimed=true;if(this.endless){this.endless.pacing=advanceEndlessPacing(this.endless,this.difficulty,this.endlessElapsed);this.endless.round++;}else this.stage++;this.stageElapsed=0;this.stageStartedAt=this.time;this.phase='battle';this.rerolls=0;missionStage(this);this.prepareStage();rebaseSwarmStage(this);beginZergEncounters(this,this.waves,this.stageStartedAt);equipmentStageMembers(this);equipmentStageEconomy(this);deployEquipmentFortifications(this);
  if(deferred.length)this.specialPlan.unshift(...deferred);
  this.deployPendingHeroes(true);enterSpecialTicket(this);this.changed();return true;
 }
 stim(){if(!guidedAllows(this))return false;if(specialMovementOnly(this))return false;if(this.phase!=='battle'||this.paused||this.requiresPlayerDecision||!this.upgrades.has('stim'))return false;const units=this.allies().filter(u=>!u.heroId&&['marine','marauder'].includes(u.unitType)&&u.hp>=bioStimCost(this,u)+1&&u.stimUntil<=this.time);if(!units.length)return false;return this.atomicMutation(()=>{if(units.some(u=>talentTransferContains(this,u.id)))cancelTransfer(this);for(const u of units){const cost=bioStimCost(this,u);u.hp-=cost;u.stimUntil=this.time+11;if(this.expedition.bio){const c=bioBody(u);c.paid=cost;c.stimEnd=u.stimUntil;}}this.changed();return true;});}
 dash(){if(!guidedAllows(this))return false;if(specialMovementOnly(this))return false;if(this.phase!=='battle'||this.paused||this.requiresPlayerDecision||this.time+1e-8<this.dashReady)return false;const power=this.upgrades.get('buff.tactical')??0;this.dashUntil=this.time+1.2+power*.6;this.dashReady=this.time+12/(1+power)*Math.max(.5,1-.10*this.talent('skill_recovery')-equipmentValue(this,'manual_cooldown'));equipmentManualSucceeded(this,'dash');return true;}
 deferBuildChoice(id:string,revision:number){return this.atomicMutation(()=>deferBuildChoice(this,id,revision));}
 claimBuildChoice(id:string,revision:number,card:import('./progression/build-progress').BuildCardId,hero?:HeroId){return this.atomicMutation(()=>claimBuildChoice(this,id,revision,card,hero));}
 previewStrategicStrike(point:Point){return previewStrategic(this,point);}
 previewTactical(point?:Point){return previewTactical(this,point);}
 castTactical(point?:Point){if(specialMovementOnly(this))return false;return castTactical(this,point);}
 commitStrategicStrike(point:Point){if(specialMovementOnly(this))return false;return commitStrategic(this,point);}
 airlift(){if(specialMovementOnly(this))return false;return prepareTransfer(this,defaultTalentTransferTarget(this));}
 step(){if(this.phase!=='battle'||this.paused||this.requiresPlayerDecision)return;if(specialBeforeStep(this))return;if(this.expedition.bossLootQueue.length)this.atomicMutation(()=>settlePendingLoot(this));const dt=TUNING.step;this.tick++;this.time=this.tick*dt;this.stageElapsed+=dt;
  this.orangeContactThisStep=initialOrangeContact(this);
  this.statuses.tick(this.time,(status,amount,owner)=>{const target=this.entities.get(status.target);if(target&&target.hp>0&&!target.heldBy&&(funRelation(this,this.entities.get(status.source),target,owner,status.source)??target.owner!==owner))this.hit(target,amount,[],1,owner,0,1,status.source,false,false,0,false,false,false,{dot:true});});
  if(this.talentTransferPlan&&this.time+1e-8>=this.talentTransferPlan.readyAt)finishTransfer(this);
  if(this.endless&&this.runId){
   const minutes=completedEndlessMinutes(this.endlessElapsed);
   if(Number.isSafeInteger(minutes)&&minutes>=0){
    if(!validEndlessAwardCursor(this.endlessAwardedMinutes,minutes))this.endlessAwardedMinutes=minutes;
    const due=Math.min(8,minutes-this.endlessAwardedMinutes);
    for(let i=0;i<due;i++){
     this.endlessAwardedMinutes++;
     this.awardPermanentResource(this.runId+':endless:'+this.endlessAwardedMinutes,talentPointsForEndlessMinute(this.difficulty));
    }
   }
  }
  if(this.scheduledStage!==this.stage)this.prepareStage();const direction=this.updateCommand(dt),mag=Math.hypot(direction.x,direction.z);this.marchDirection={x:direction.x/Math.max(1,mag),z:direction.z/Math.max(1,mag)};if(mag>.01){this.anchorMovingFor+=dt;this.anchorStoppedFor=0;}else {this.anchorStoppedFor+=dt;this.anchorMovingFor=0;}if(mag>.01){const speed=TUNING.anchorSpeed*(this.time<this.dashUntil?1.65:1);this.anchor.facing=turn(this.anchor.facing,Math.atan2(direction.x,direction.z),5*dt);const delta={x:direction.x/Math.max(1,mag)*speed*dt,z:direction.z/Math.max(1,mag)*speed*dt},half=this.sandbox&&!this.specialStages.active?TUNING.worldHalf:this.mapHalf;if(Math.hypot(this.input.x,this.input.z)>.01)translateControlAnchor(this.anchor,delta,half,this.terrain);else translate(this.anchor,delta,.8,false,this.obstacles,half,this.terrain);}
  constrainSpecialAnchor(this);
  if(distance(this.anchor,this.trail.at(-1)!)>.8)this.trail.push({x:this.anchor.x,z:this.anchor.z});
  if(this.trail.length>1200){this.trail.splice(0,200);for(const u of this.entities.values())u.trailIndex=Math.max(0,u.trailIndex-200);}
  if(!this.specialStages.active){if(!guided(this)){tickReplacementHorde(this);tickEventPacing(this);}this.updateEconomy(dt);this.updateProduction(dt);}if(this.missions.active?.kind==='fleet'||this.missions.fleet.ceasefire)prepareFleetGate(this);tickStarship(this);tickCarrierSubsystem(this,dt);if(!this.specialStages.active)this.deployPendingHeroes();
  if(!guided(this)&&!this.specialStages.active&&!this.sandbox)while(this.eventPlan[this.nextEvent]?.at<=this.stageElapsed){this.spawnEconomic(this.eventPlan[this.nextEvent++].kind);}
  if(!guided(this)&&this.autoWaves)while(this.specialPlan[this.nextSpecial]?.at<=this.stageElapsed){const e=this.specialPlan[this.nextSpecial],spawned=this.spawnCampaignSpecial(e);if(!spawned)break;this.nextSpecial++;if(e.tier==='elite')this.stats.ambientSpawned++;}
  if(!guided(this)&&this.autoWaves&&this.endless)this.updateEndlessSpawns(dt);this.releaseWaitingPodGuards();if(!guided(this)&&this.autoWaves&&this.time>=this.nextWave)this.spawnWave();if(this.ambientBacklog.length)this.releaseAmbient();if(!guided(this)&&this.autoWaves){this.updateHives();if(this.swarm.pending.length)this.releaseSwarm();}
   const sixBorn=admitZergEncounters(this,'mother',8);
  this.rebuildCombatIndex();if(this.expedition.race==='protoss')tickArc(this);if(this.expedition.unity)unityTick(this);if(this.expedition.psionic)psionicTick(this);if(this.expedition.plague)tickPlague(this);interceptDoomsdayFlight(this);const fleetGate=this.missions.active?.kind==='fleet'||this.missions.fleet.ceasefire;if(fleetGate){this.missions.fleet.committed=true;tickAreaSpells(this);tickWeaponAreas(this);tickWeaponFlights(this,dt);this.missions.fleet.committed=false;prepareFleetGate(this);}refreshGroundHeroBuffs(this);this.updateAuras();tickZergSixEffects(this);tickRavenTurrets(this);this.updateTalentSupport();this.missions.fleet.committed=true;this.resolveHeroCasts();this.missions.fleet.committed=false;tickDetection(this);if(!fleetGate){tickAreaSpells(this);tickWeaponAreas(this);tickWeaponFlights(this,dt);}this.missions.fleet.committed=true;if(this.expedition.unity)finishPhrases(this);if(this.expedition.plague)finishPlagueRounds(this);tickTerranEliteState(this);tickZergEliteState(this,dt);tickProtossEliteState(this);tickTeamAuras(this,dt);tickHeroAttacks(this);tickZergHeroState(this);if(!this.specialStages.active){tickZergSwarm(this);if(this.expedition.evolution)tickEvolution(this);}tickProtossHeroState(this);this.enemySpecials.update(dt);this.updateCorrosionZones();this.missions.fleet.committed=false;
  tickFunShop(this);if(this.expedition.bio){bioLifeTick(this,dt);bioTickCombat(this,dt);}if(this.expedition.doomsday){reconcileMechanicalRecruits(this);tickDoomsdayNodes(this);tickDoomsdayPassives(this,dt);tickDoomsdayDefense(this);tickDoomsdayTurrets(this);tickDoomsdayDual(this);tickDoomsdayGiants(this);reconcileMechanicalSeats(this);reconcileDoomsdayRefits(this,false);pruneDoomsdayRounds(this);if(this.expedition.doomsday.ranks['M-W05'])for(const member of this.entities.values())if(member.hp>0)tickDoomsdayPreheat(this,member);}
  restoreFieldRoots(this);for(const u of this.entities.values()){const p=armedRootPosition(this,u);if(p){u.x=p.x;u.z=p.z;u.prev={...p};u.velocity={x:0,z:0};}}
  this.movementAllies=this.allies().filter(u=>!u.mission?.holdout&&u.encounter?.role!=='subject');this.formationPlanned=false;prepareTactics(this);
  for(const u of this.entities.values()){
   if(u.temporaryKind==='shop-nydus'){u.velocity={x:0,z:0};u.prev={x:u.x,z:u.z};continue;}
   if(!u.mission?.holdout||!u.mission.center){this.updateUnit(u,dt);continue;}
   const anchor=this.anchor,order=this.order,march=this.marchDirection,input=this.input,stopped=this.anchorStoppedFor,moving=this.anchorMovingFor;
   const previousMovementAllies:Entity[]|null=this.movementAllies;
   try{this.missions.scope=u.mission.taskId;this.anchor={...u.mission.center,facing:u.facing};this.order=null;this.input={x:0,z:0};this.marchDirection={x:0,z:0};this.anchorStoppedFor=1;this.anchorMovingFor=0;this.movementAllies=this.allies();this.updateUnit(u,dt);}
   finally{delete this.missions.scope;this.anchor=anchor;this.order=order;this.marchDirection=march;this.input=input;this.movementAllies=previousMovementAllies;this.anchorStoppedFor=stopped;this.anchorMovingFor=moving;}
  }
  tickBroods(this);this.updateFortifications();
  this.movementAllies=null;cleanupCarrierSummons(this);

  this.collisionContacts=this.contacts.resolve(this.entities.values(),this.hash,this.obstacles,this.mapHalf,dt,[...(this.hive&&this.hive.hp>0?[this.hive]:[]),...this.expansionHives.values(),...this.fortifications.values(),...missionBodies(this),...[...(this.specialStages.active?.resources.values()??[])].filter(b=>b.hp>0)],this.terrain,(a,b)=>isExperience(a)||isExperience(b)||(a as Entity).zergSix?.temp?.kind==='converted'||(b as Entity).zergSix?.temp?.kind==='converted'||(a as Entity).temporaryKind==='shop-nydus'||(b as Entity).temporaryKind==='shop-nydus'||swarmIgnoresPair(this,a,b)||approachIgnoresContact(this,a,b)||equipmentIgnoreContact(this,a,b),this.specialStages.active?.kind==='crossing'?.6:1,this.expedition.zergSwarm||this.expedition.unity?(a,b)=>swarmContactSpan(this,a,b):undefined);
  restoreFieldRoots(this);for(const u of this.entities.values()){const p=armedRootPosition(this,u);if(p){u.x=p.x;u.z=p.z;u.prev={...p};u.velocity={x:0,z:0};}}
  resolveCorruptSite(this);
  if(!this.specialStages.active){if(!guided(this)){tickFieldPickups(this);tickSpecialEntrance(this);}if(this.specialStages.active)return;}
  for(const fx of this.effects){if(fx.kind==='bile'&&fx.until<=this.time){const receipt={...fx.end,id:fx.source,hp:0,maxHp:0,armor:0,unitRadius:0,flying:false,owner:fx.owner,attributes:[],unitType:'ravager' as const};this.visual('bile-impact',this.entities.get(fx.source)?{...receipt,...this.entities.get(fx.source),x:fx.end.x,z:fx.end.z}:receipt);this.hash.query(fx.end,fx.radius+3,b=>{if(!b.flying&&b.hp>0&&distance(b,fx.end)<=fx.radius+b.unitRadius)this.hit(b,fx.damage??BILE.damage,[],1,fx.owner,0,1,fx.source,false,false,0,false,false,false,{direct:false,outer:distance(b,fx.end)>fx.radius*.5,areaRoot:this.expedition.unity?'bile/'+fx.source+'/'+fx.until:undefined});});}}
  this.effects=this.effects.filter(f=>f.until>this.time);
  if(!this.specialStages.active){if(!guided(this)){tickMissions(this);tickEncounters(this);tickQueenInjection(this);}this.updatePods();tickArmedCarrierCrew(this);admitZergEncounters(this,'experience',Math.min(4,8-sixBorn));}
  if(this.orangeContactThisStep&&!this.missions.fleet.ceasefire)advanceOrangeCombatClocks(this);
  this.orangeContactThisStep=undefined;
  if(this.requiresPlayerDecision)return;
  // Collection may pay out or promote a bounty member, but cannot change equipped pickup radius.
  const pickupRadius=this.pickups.length?2**this.talent('battlefield_cleaner')*(1+equipmentValue(this,'pickup_radius')):0;
  this.pickups=this.pickups.filter(p=>{const d=distance(p,this.anchor);if(guidedPickup(this,'resource')&&d<2*pickupRadius&&(!this.terrain||this.terrain.walkLine(p,this.anchor,0))){collectEquipmentResource(this,p);return false;}if(guidedPickup(this,'resource')&&d<6*pickupRadius&&(!this.terrain||this.terrain.walkLine(p,this.anchor,0))){p.x+=(this.anchor.x-p.x)*dt*4;p.z+=(this.anchor.z-p.z)*dt*4;}return true;});
  for(const p of [...this.rewardDrops])if(!guided(this)&&distance(p,this.anchor)<2&&(!this.terrain||this.terrain.walkLine(p,this.anchor,0)))this.collectRewardDrop(p.id);
  this.maxStretch=0;let fighters=0;for(const [id,u] of this.entities){if(u.owner==='terran'&&u.hp>0){this.maxStretch=Math.max(this.maxStretch,distance(u,this.anchor));if(u.encounter?.role!=='subject'&&hasCombatPotential(this,u))fighters++;}if(u.deadAt!==null&&this.time-u.deadAt>1.5&&(!u.psi?.spirit||u.psi.spirit.until<=this.time)){this.entities.delete(id);this.navigation.delete(id);this.detours.delete(id);this.movementStall.delete(id);}}
  if(this.order?.kind==='move'){for(const id of this.movePending)if((this.entities.get(id)?.hp??0)<=0)this.movePending.delete(id);if(this.order.arrived&&!this.movePending.size)this.cancelOrder();}
  pruneZergEliteState(this);this.distancePairs=this.hash.visits;
  if(this.specialStages.active)specialAfterStep(this);
  else if(!fighters&&!Object.keys(this.expedition.zergSwarm?.revivals??{}).length&&!equipmentSurvivesWipe(this)){this.phase='lost';cancelMissions(this);settleEquipment(this.starship.account,'failure');this.announce('战斗单位全部阵亡 · 小队失联');}
  else if(this.stageElapsed>=this.duration-1e-8)this.endStage();
  if(this.tick%6===0)this.changed();
 }
 advance(seconds:number){const n=Math.round(seconds/TUNING.step);for(let i=0;i<n;i++)this.step();}
}
import {withSpecialTicket} from './special-stages/tickets';
import {advanceOrangeCombatClocks,initialOrangeContact,orangeCombatHit} from './combat/orange-combat-growth';
import {prepareBuildChoices,lockEarnedBuildBranch,restoreOrangeCombatTicks} from './progression/build-progress';
import {buildRuntimeReady,clearArmedStage,claimBuildChoice,deferBuildChoice,pendingBuildChoice,prepareArmedChoices,armedFortDestroyed} from './combat/armed-support';
import {availableNewBodies,doomsdayBodyLimit,reconcileMechanicalSeats} from './combat/doomsday-roster';
import {launchDoomsdaySalvo,clearDoomsdayBattle,beginDoomsdayRound,doomsdayAimFactor,doomsdayDirectPacket,doomsdayNativeHit,tickDoomsdayPreheat,pruneDoomsdayRounds} from './combat/doomsday-combat';
import {restoreArmedShieldRecords} from './combat/armed-support-state';
import type {ArmedId} from './progression/build-progress';

import {tickArmedCarrierCrew,recordArmedFormalDeath,armedMemberDeath} from './combat/armed-reinforcements';

import {armedTauntTarget} from './combat/armed-fortifications';

import {recordArmedFire} from './combat/armed-fire-plan';
