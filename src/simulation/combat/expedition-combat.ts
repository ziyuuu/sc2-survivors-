import {formBase,formVitals,desiredForm,arcStats,chooseArcWeapon} from './archaeology-forms';
import {arcMember} from './archaeology-state';
import {arcArmor} from './archaeology-fields';
import {unityGuarded,unityImpact} from './unity-music';
import {unityValue} from './unity-state';

import {refreshEcho} from './unity-projections';

import {unityCanSplit,personalLayers,unityDistribute,absorbUnityLayers} from './unity-defense';
import {absorbPsiExtra} from './psionic-defense';

import {naturalBudget} from './unity-roster';

import {statLoss as plagueLoss} from './plague-ledger';
import {rank as plagueRank,param as plagueParam} from './plague-state';
import {traitValue} from './evolution-traits';
import {restoreLife} from './evolution-combat';
import {evoBody,value as evoValue} from './evolution-state';
import {applyEvolutionStats} from './evolution-members';
import {bioStats,bioHealingFactor,bioMedicalPrimary,bioFormalScan,detachBioStats} from './bio-runtime';
import {absorbHeroArmor} from './doomsday-orange';
import {doomsdayRepairFactor} from './doomsday-nodes';
import {TERRAN_SIX_NATIVE} from '../../data/expansion-units';
import {ravenDetects,sixAllows,resetInterference} from './terran-six';
import {doomsdayDetection} from './doomsday-refits';
import {doomsdayOuterDamage} from './doomsday-defense';
import {applyDoomsdayStats,refreshDoomsdayPools,damageDoomsdayShield,absorbDoomsdayShield} from './doomsday-passives';
import {armedIncoming} from './armed-nodes';
import {armedDetection,absorbArmedShield} from './armed-fields';
import {healingOrder,areaBenefit} from './tactics/abilities';
import {armedMemberStats} from './armed-reinforcements';
import {armedFortAura} from './armed-fortifications';
import {resolveArmorPacket} from './damage-packet';
import {crossingExplored} from '../special-stages/crossing-fog';
import {fieldArmorFactor} from '../field-events/pickups';
import {funRelation,funMedicalPatient} from '../encounters/relations';
import {commitFunMedical} from '../encounters/expanded';
import {missionSupportAllowed} from '../missions/combat';
import {equipmentHealingOutput} from '../starship/native-effects';
import {equipmentSkillSealed} from '../starship/hero-advancements';
import {absorbEquipmentBarrier} from '../starship/defense';
import {equipmentManualSucceeded,equipmentControlBoost} from '../starship/controls';
import {observeRecovery} from '../observation';
import {revisedProtossElite,protossEliteStats,protossEliteAbility,protossEliteBlink,absorbProtossEliteBarrier,protossEliteBarrierBroken} from './protoss-elite-runtime';
import {compositeHeroBuff,compositeEliteBuff,compositeHeroDebuff,compositeEliteDebuff,preserveTeamWounds,absorbTeamBarrier,teamHealingFactor} from './team-auras';
import {eliteDefenseEffectFactor,revisedElite,eliteStatModifiers,eliteFriendlyAura,eliteModeCompleted,terranMedical,eliteDebuffValue,eliteCombat} from './terran-elite-runtime';
import {revisedZergElite,zergEliteStatModifiers,zergEliteFriendlyAura,zergEliteModeCompleted,zergEliteQueenAbility,zergEliteDebuff,absorbZergEliteBarrier} from './zerg-elite-runtime';
import {absorbEliteBarrier} from './elite-support';
import {protossShieldArmor} from './protoss-hero-passives';
import {absorbZergBarrier,absorbDehakaReserve} from './zerg-hero-passives';
import {groundHeroBuff} from './hero-ground-auras';
import {heroAura} from './terran-hero-passives';
import {uniqueShieldTick,absorbReserve,uniqueActiveStats} from './unique-support';
import {canSetFamilyMode,familyActionBodies,familyAbilityState,vikingLandingBlocked} from './family-actions';
import {teamCardEffects} from '../progression/team-cards';
import {familyResearchLevel} from '../../data/expedition-buildings';
import {PLAYER_REAPER_DAMAGE_BONUS,PLAYER_COMBAT_FACTOR,PLAYER_BANELING,PLAYER_LURKER} from '../../data/player-unit-adaptations';
import {shopDetects} from '../fun-shop/runtime';
import type {World} from '../world';
import type {Entity,Body,Point} from '../types';
import {SC2_UNITS,FASTER,HEAL,SIEGE,type UnitType,type CombatUnitType,type UnitData} from '../../data/sc2-units';
import {SOURCE_UNIT_DETAILS,SOURCE_UNIT_MODES,SOURCE_ABILITIES} from '../../data/expansion-units';
import {aggregateMvpTalentEffects,type MvpTalentEffects} from '../progression/mvp-talent-effects';
import {combatRace,familyRace,type FamilyId} from '../../data/races';
import {distance,blocked} from '../movement/steering';
import {HEROES} from '../../data/heroes';
import {TUNING} from '../../data/game';
import {nativeCast} from './psionic-spells';
import {energize,nativeHit,shield as psiShield} from './psionic-effects';
import {param as psiParam} from './psionic-state';
import {absorbPsi} from './psionic-defense';
import {protossSix,protossProfiles} from '../../data/protoss-six';
import {isZergSixBody,isZergSixFamily,ZERG_SIX_WEAPON_RESEARCH} from '../../data/zerg-six';
import {zergSixResearch} from './zerg-six';
import {CAMPAIGN_SCIENCE_VESSEL} from '../../data/campaign-science-vessel';
import {isInterceptor,interceptorUnitData} from './carriers';
import {SOURCE_PRIMARY_DAMAGE_EFFECT,SOURCE_WEAPON_UPGRADE_STEPS,SOURCE_RESEARCH_EFFECTS,sourceWeaponUpgradeDelta} from '../../data/expansion-upgrades';
export function sourceDetails(type:CombatUnitType){if(protossSix(type))return {shields:protossProfiles[type].shield,shieldArmor:0,shieldRegen:2.8/FASTER,shieldDelay:10,energy:0,energyStart:0,energyRegen:0,creep:1,lifeRegen:0,lifeDelay:0};const s=SOURCE_UNIT_DETAILS[type as keyof typeof SOURCE_UNIT_DETAILS];if(s)return s;if(isZergSixBody(type))return {shields:0,shieldArmor:0,shieldRegen:0,shieldDelay:0,energy:0,energyStart:0,energyRegen:0,creep:1,lifeRegen:isZergSixFamily(type)?.38/FASTER:0,lifeDelay:0};if(type==='yamato_battlecruiser'||type==='battlecruiser')return {shields:0,shieldArmor:0,shieldRegen:0,shieldDelay:0,energy:0,energyStart:0,energyRegen:0,creep:1,lifeRegen:0,lifeDelay:0};if(type==='hots_leviathan')return {shields:0,shieldArmor:0,shieldRegen:0,shieldDelay:0,energy:250,energyStart:250,energyRegen:1.5/FASTER,creep:1,lifeRegen:2,lifeDelay:0};const c=CAMPAIGN_SCIENCE_VESSEL;return {shields:c.maxShields,shieldArmor:c.shieldArmor,shieldRegen:c.shieldRegenPerSecond/FASTER,shieldDelay:c.shieldRegenDelay*FASTER,energy:c.maxEnergy,energyStart:c.startEnergy,energyRegen:c.energyRegenPerSecond/FASTER,creep:c.creepSpeedMultiplier,lifeRegen:c.hpRegenPerSecond/FASTER,lifeDelay:c.hpRegenDelay*FASTER};}
import {SOURCE_WEAPONS,sourceWeaponsForUnit,SOURCE_UNIT_WEAPON_IDS,type VerifiedAddedUnitType} from '../../data/expansion-units';
import {detachEquipmentStats,applyEquipmentStats,equipmentAttackFactor,equipmentRecoveryFactor,equipmentIncomingReduction} from '../starship/runtime';
import {equipmentValue} from '../starship/modules';
import {medicalTargets,canReceiveRecovery} from './support-targets';
const firstWeaponByEffect=new Map<string,(typeof SOURCE_WEAPONS)[keyof typeof SOURCE_WEAPONS]>();
for(const weapon of Object.values(SOURCE_WEAPONS))if(weapon.effectId&&!firstWeaponByEffect.has(weapon.effectId))firstWeaponByEffect.set(weapon.effectId,weapon);

const NO_TALENT_EFFECTS:Readonly<MvpTalentEffects>=Object.freeze({});
export function talentModifiers(w:World,u:Entity,ability?:string):MvpTalentEffects{
 if(u.mission?.holdout||u.mission?.fleet)return {};
 const gear:MvpTalentEffects={};if(u.owner==='terran'&&!u.attributes.includes('Structure')){const boost=equipmentControlBoost(w,u),turn=Math.max(equipmentValue(w,'moving_fire'),equipmentValue(w,'turn_factor'),boost?.values[3]??0),chance=Math.max(equipmentValue(w,'moving_fire',1),equipmentValue(w,'moving_chance'),boost?1:0);gear.transformTimeReductionPct=Math.max(equipmentValue(w,'prepare_reduction'),boost?.values[5]??0);if(turn)gear.aimingSpeedMultiplier=turn;if(chance)gear.movingFireChance=chance;if(ability==='blink'||ability==='hero')gear.abilityCooldownReductionPct=Math.min(.5,equipmentValue(w,'manual_cooldown'));}
 const config=w.runConfig;
 if(!config||!w.expedition||u.team!=='player'||u.race!==config.race||u.temporary||u.summonKind)return gear;
 const levels=config.frozenTalents.levels;
 if(!u.tacticalTier&&Object.keys(levels).length===0)return gear;
 const out=aggregateMvpTalentEffects(levels,config.race,{team:u.team,race:u.race,kind:u.heroId?'hero':u.eliteId?'elite':'ordinary',familyId:u.unitType,attributes:u.attributes,mode:u.unitType==='tank'?u.mode:u.nativeMode,freeConscript:u.freeConscript,tacticalTier:u.tacticalTier,tacticalDirection:u.tacticalDirection,ability,manualAbility:ability==='blink'||ability==='hero'});
 if(gear.aimingSpeedMultiplier)out.aimingSpeedMultiplier=Math.max(out.aimingSpeedMultiplier??1,gear.aimingSpeedMultiplier);if(gear.movingFireChance)out.movingFireChance=Math.min(1,(out.movingFireChance??0)+gear.movingFireChance);if(gear.abilityCooldownReductionPct)out.abilityCooldownReductionPct=Math.min(.5,(out.abilityCooldownReductionPct??0)+gear.abilityCooldownReductionPct);if(gear.transformTimeReductionPct)out.transformTimeReductionPct=Math.max(out.transformTimeReductionPct??0,gear.transformTimeReductionPct);return out;
}
export function unitData(u:Entity):UnitData {const d=u.arcForm||u.arcSphere?formBase(u,nativeUnitData(u)):nativeUnitData(u);return u.winged?{...d,targetType:d.targetType==='none'?'none':'both',flying:u.flying}:d;}
function nativeUnitData(u:Entity):UnitData {
 const d=sourceNativeUnitData(u);
 if(u.unitType==='swarm_host'&&u.zergSix?.temp?.kind==='converted')return {...d,attacks:1,targetType:'ground'};
 if(u.unitType==='tempest'){
  const ground=u.activeWeapon==='TempestGround';return {...d,attackDamage:ground?40:30,attackRange:ground?10:14,bonusDamage:ground?[]:[{attribute:'Massive',amount:22}]};}if(u.owner!=='terran'||u.heroId)return d;
 if(u.unitType==='baneling')return {...d,movementSpeed:PLAYER_BANELING.moveSpeed};
 if(u.unitType==='lurker'){const weapon=SOURCE_UNIT_MODES.lurker_burrowed.weapon;return {...d,...weapon,movementSpeed:SC2_UNITS.lurker.movementSpeed,bonusDamage:weapon.bonusDamage.map(b=>({...b})),splash:[]};}
 return d;
}
const lurkerDamageFactor=(u:Entity)=>u.owner==='terran'&&!u.heroId&&u.unitType==='lurker'&&u.nativeMode!=='lurker_burrowed'?PLAYER_LURKER.surfaceDamage:1;
const weaponMode=(u:Entity)=>u.owner==='terran'&&u.unitType==='lurker'?'lurker_burrowed':u.nativeMode as keyof typeof SOURCE_UNIT_MODES;
function sourceNativeUnitData(u:Entity):UnitData {if(isInterceptor(u))return interceptorUnitData();if(u.unitType==='battlecruiser')return {...SC2_UNITS.battlecruiser,...SOURCE_WEAPONS[u.activeWeapon==='ATALaserBattery'?'ATALaserBattery':'ATSLaserBattery']};if(u.heroId){const h=HEROES[u.heroId];return {...SC2_UNITS[u.unitType],attackDamage:h.damage,attacks:h.attacks,attackPeriod:h.period,attackRange:h.range,targetType:h.target,bonusDamage:[],splash:[],attributes:[...h.attributes],flying:!!h.flying};}if(u.unitType==='tank'&&(u.mode==='siege'||revisedElite(u)&&u.eliteId==='tank.1'))return {...SC2_UNITS.tank,attackDamage:SIEGE.damage,attacks:1,attackPeriod:SIEGE.period,attackRange:SIEGE.range,bonusDamage:SIEGE.bonus.map(b=>({...b})),splash:SIEGE.splash.map(b=>({...b}))};const key=u.nativeMode as keyof typeof SOURCE_UNIT_MODES,m=key&&SOURCE_UNIT_MODES[key];if(!m){const d=SC2_UNITS[u.unitType],weapon=u.activeWeapon?SOURCE_WEAPONS[u.activeWeapon]:null;return weapon?{...d,...weapon}:d;}const weapon=u.activeWeapon?SOURCE_WEAPONS[u.activeWeapon]??m.weapon:m.weapon;return {...SC2_UNITS[u.unitType],...m,attributes:[...m.attributes],...(weapon?{attackDamage:weapon.attackDamage,attacks:weapon.attacks,attackPeriod:weapon.attackPeriod,attackRange:weapon.attackRange,targetType:weapon.targetType,damagePoint:weapon.damagePoint,bonusDamage:weapon.bonusDamage.map(b=>({...b})),splash:(weapon.splash as readonly {radius:number;fraction:number}[]).map(b=>({...b}))}:{attackDamage:0,targetType:'none'})};}
/** Only the active source effect determines its additive weapon upgrade track. */
export function expeditionWeaponEffect(u:Entity){if(u.heroId||isInterceptor(u))return null;if(u.unitType==='tank'&&u.mode==='siege')return 'CrucioShockCannonBlast';if(u.unitType==='lurker'&&u.owner!=='terran'&&u.nativeMode!=='lurker_burrowed')return null;const mode=SOURCE_UNIT_MODES[weaponMode(u)];return (u.activeWeapon?SOURCE_WEAPONS[u.activeWeapon]?.effectId:null)??mode?.weapon.effectId??SOURCE_PRIMARY_DAMAGE_EFFECT[u.unitType as UnitType];}
export function expeditionWeaponUpgrade(w:World,u:Entity,effect:string|null=expeditionWeaponEffect(u)){if(u.team==='player'&&protossSix(u.unitType)){
 const level=familyResearchLevel(w.expedition.tech,u.unitType,'weapon'),ground=u.activeWeapon==='TempestGround';
 const increment={dark_templar:5,supplicant:1,reaver:10,disruptor:0,tempest:ground?4:3,mothership:1}[u.unitType];
 const bonusDamage:Record<string,number>={};if(u.unitType==='tempest'&&!ground)bonusDamage.Massive=2*level;
 return {damage:level*increment,bonusDamage,shieldBonus:0};
 }if(u.team==='player'&&isZergSixFamily(u.unitType))return {damage:ZERG_SIX_WEAPON_RESEARCH[u.unitType]*zergSixResearch(w,u.unitType),bonusDamage:{},shieldBonus:0};return sourceWeaponUpgradeDelta(effect,u.team==='player'&&!u.heroId&&!isInterceptor(u)?familyResearchLevel(w.expedition.tech,u.unitType,'weapon'):0);}
export function expeditionWeaponScale(w:World,u:Entity){if(u.owner==='terran'&&!w.starship.captured.has(u.id))return lurkerDamageFactor(u)*(isZergSixBody(u.unitType)||protossSix(u.unitType)?1:PLAYER_COMBAT_FACTOR)*w.growth(u).damage*(revisedElite(u)?eliteStatModifiers(w,u).damage*eliteFriendlyAura(w,u).family:1)*zergEliteStatModifiers(w,u).damage*(1+(talentModifiers(w,u).weaponDamagePct??0))*(1+teamCardEffects(w.expedition).damage+uniqueActiveStats(w,u).damage+compositeHeroBuff(w,u).damage)*compositeEliteBuff(w,u).family*armedMemberStats(u).damage;const base=unitData(u).attackDamage;return base>0?u.weaponDamage/base:u.nativeStatScale?.damage??1;}
/** Bonus and shield-only damage use the same rank/talent/card scale exactly once. */
export function expeditionWeaponBonuses(w:World,u:Entity){
 const d=unitData(u),delta=expeditionWeaponUpgrade(w,u),factor=expeditionWeaponScale(w,u),values=new Map(d.bonusDamage.map(b=>[b.attribute,b.amount]));
 for(const [attribute,amount] of Object.entries(delta.bonusDamage))values.set(attribute,(values.get(attribute)??0)+amount);
 if(!u.heroId&&u.owner==='terran'&&u.unitType==='hellion'&&w.expedition!.tech.infernal)values.set('Light',(values.get('Light')??0)+(u.nativeMode==='hellbat'?SOURCE_RESEARCH_EFFECTS.infernal.hellbatLightBonus:SOURCE_RESEARCH_EFFECTS.infernal.hellionLightBonus));
 const effect=expeditionWeaponEffect(u),source=effect?firstWeaponByEffect.get(effect):undefined;
 const bonusFactor=(1+(talentModifiers(w,u).bonusDamagePct??0))*(1+(u.owner==='terran'?equipmentValue(w,'weapon_bonus'):0))*equipmentAttackFactor(w,u);
 return {bonuses:[...values].map(([attribute,amount])=>({attribute,amount:amount*factor*bonusFactor})),shieldBonus:((source?.shieldBonus??0)+delta.shieldBonus)*factor};
}
function preserveEnemyScale(u:Entity){if(u.owner!=='zerg')return;const d=unitData(u),previous=u.nativeStatScale;u.nativeStatScale={hp:u.maxHp/d.maxHp,damage:d.attackDamage>0?u.weaponDamage/d.attackDamage:previous?.damage??1,period:u.attackPeriod/d.attackPeriod,move:d.movementSpeed>0?u.moveSpeed/d.movementSpeed:previous?.move??1,armor:u.armor-d.armor};}
/** Rebuild the base range from source, talent, research and elite modifiers; never from the previous frame. */
export function expeditionAttackRange(w:World,u:Entity,d=unitData(u),t=talentModifiers(w,u)){
 const tech=u.owner==='terran'?w.expedition!.tech:{};
 const rangeFactor=revisedProtossElite(u)&&u.eliteId==='colossus.2'?2:revisedElite(u)?u.eliteId==='hellion.1'?4:u.eliteId==='hellion.2'?2/3:u.eliteId==='tank.2'&&u.mode==='siege'?3:1:1;return (d.attackRange*rangeFactor+(revisedProtossElite(u)&&['adept.2','stalker.1'].includes(u.eliteId!)?2:0)+(revisedZergElite(u)&&u.eliteId==='hydralisk.1'?2:0))*(1+(t.rangePct??0))+(u.unitType==='hydralisk'&&tech.hydra_range?SOURCE_RESEARCH_EFFECTS.hydra_range.rangeAdd:0)+(u.unitType==='colossus'&&tech.colossus_range?SOURCE_RESEARCH_EFFECTS.colossus_range.rangeAdd:0);
}
export function refreshExpeditionStats(w:World,u:Entity,fill=false){if(w.expedition?.plague?.converted[u.id]||u.arenaHero||u.arenaElite||u.zergSix?.temp||u.alienLarva||u.plagueLarva)return;
 // Encounter bodies keep their frozen campaign stats when native weapon selection refreshes.
 if(u.encounter?.base||u.fun?.fixedStats||u.heldBy)return;
 const activeArc=!!w.expedition?.archaeology&&u.owner==='terran'&&!u.temporary&&!u.heroId&&u.race==='protoss';
 const oldForm=u.arcForm;
 if(activeArc){
  u.arcForm=desiredForm(w,u);
  if(u.arcForm||u.arcSphere)u.modelKey='arc.'+(u.arcSphere?'archon':u.arcForm);
  if(u.arcForm==='stone-guardian'&&oldForm!==u.arcForm)arcMember(w.expedition.archaeology!,u.id,u.bornAt).guardianRounds=0;
 }

 const shieldFraction=u.maxShield?(u.shield??0)/u.maxShield:1;
 const hpFraction=u.maxHp>0?u.hp/u.maxHp:1;
 detachEquipmentStats(w,u);detachBioStats(u);
 const oldPools={hp:u.hp,maxHp:u.maxHp,shield:u.shield??0,maxShield:u.maxShield??0,factor:u.teamAuraFactors},pa=protossEliteStats(w,u),ground=groundHeroBuff(w,u);const elite=eliteStatModifiers(w,u),ze=zergEliteStatModifiers(w,u),za=zergEliteFriendlyAura(w,u),ea=eliteFriendlyAura(w,u),aura=heroAura(w,u),team=u.team==='player'?teamCardEffects(w.expedition):{damage:0,speed:0,health:0,armor:0};const d=unitData(u),source=u.arcForm?{...sourceDetails(u.unitType),...formVitals(u)}:sourceDetails(u.unitType),r=w.growth(u),t=talentModifiers(w,u),s=w.expedition!,friendly=u.owner==='terran',power=friendly&&!u.arcForm&&!isZergSixBody(u.unitType)&&!protossSix(u.unitType)?PLAYER_COMBAT_FACTOR:1,card=(key:string)=>friendly?s.cardTotals[key+'.'+u.unitType]??0:0,oldHp=u.maxHp,oldShield=u.maxShield??0,oldEnergy=u.energy,lost=oldHp-u.hp;
 const tech=friendly?s.tech:{},race=combatRace(u.unitType),mechanical=d.attributes.includes('Mechanical'),air=d.flying,terranAir=['viking','banshee','medivac','science_vessel'].includes(u.unitType);
 const armorKey=race==='terran'?(terranAir?'air_armor':mechanical?'vehicle_armor':'infantry_armor'):race==='zerg'?(air?'flyer_armor':'carapace'):(air?'air_armor':'ground_armor');
 const delta=expeditionWeaponUpgrade(w,u);u.attributes=u.heroId?[...d.attributes]:d.attributes.filter(a=>a!=='Heroic');if(u.flying!==d.flying)w.hash.invalidatePlanes();u.flying=u.protossLiftedBy!==undefined||d.flying;u.unitRadius=d.unitRadius*TUNING.unitScale;u.race=race;u.team=friendly?'player':'enemy';
 const hpAdd=u.unitType==='marine'&&tech.shield?SOURCE_RESEARCH_EFFECTS.shield.maxHpAdd:u.unitType==='baneling'&&tech.bane_speed?SOURCE_RESEARCH_EFFECTS.bane_speed.maxHpAdd:0;
 u.maxHp=(d.maxHp+hpAdd)*r.health*(1+(t.maxHpPct??0))*(1+team.health+aura.health)*power*elite.hp*ea.family*za.family*Math.max(ea.hp,za.hp)*(u.armed?.hpFactor??1)*(1+(u.zergSwarm?.mature?.health??0));const oldAura=(u.eliteHpAuraFactor??1)*(u.zergEliteHpAuraFactor??1),newAura=ea.family*ea.hp*za.hp;u.hp=fill?u.maxHp:Math.min(u.maxHp,Math.max(0,u.maxHp-lost*(newAura/oldAura)));u.eliteHpAuraFactor=ea.family*ea.hp;u.zergEliteHpAuraFactor=za.hp;
 u.armor=((d.armor+r.armor+(friendly?familyResearchLevel(tech,u.unitType,'defense'):0))*(1+(t.armorPct??0))+(t.armorFlat??0)+team.armor+aura.armor)*power;
 u.armor+=uniqueActiveStats(w,u).armor;u.armor=(u.armor+elite.armor+ea.armor+ze.armor+pa.armor)*ea.family*za.family*(1+ground.armorPct)+ground.armor+za.armor+(armedFortAura(w,u)?.auraArmor??0)+armedMemberStats(u).armor;
 const speedAdd=u.unitType==='zergling'&&tech.ling_speed?SOURCE_RESEARCH_EFFECTS.ling_speed.speedAdd:u.unitType==='baneling'&&tech.bane_speed?SOURCE_RESEARCH_EFFECTS.bane_speed.speedAdd:u.unitType==='roach'&&tech.roach_speed?SOURCE_RESEARCH_EFFECTS.roach_speed.speedAdd:u.unitType==='zealot'&&tech.charge?SOURCE_RESEARCH_EFFECTS.charge.speedAdd:u.unitType==='lurker'&&tech.lurker_deploy?SOURCE_RESEARCH_EFFECTS.lurker_deploy.speedAdd:0;
 u.moveSpeed=(d.movementSpeed+speedAdd)*r.movement*(1+(t.moveSpeedPct??0)+uniqueActiveStats(w,u).move+aura.move)*(race==='zerg'?source.creep:1)*power*elite.move*pa.move*ea.family*za.family*ea.move*za.move;
 u.weaponDamage=(d.attackDamage+(friendly&&!u.heroId&&u.unitType==='reaper'?PLAYER_REAPER_DAMAGE_BONUS:0)+(u.unitType==='swarm_host'?0:delta.damage))*r.damage*(1+(t.weaponDamagePct??0))*(1+team.damage+uniqueActiveStats(w,u).damage+aura.damage)*power*elite.damage*ea.family*za.family*ze.damage*pa.damage*armedMemberStats(u).damage*(1+(u.zergSwarm?.mature?.damage??0));
 u.attackRange=expeditionAttackRange(w,u,d,t)+(friendly&&d.attackDamage>0&&d.attackRange<2.5?psiParam(w,'N04','reachAdd'):0);
 u.attackPeriod=d.attackPeriod/power/r.attackSpeed/(1+(t.attackSpeedPct??0))/(1+team.speed+uniqueActiveStats(w,u).speed+aura.speed)/(u.unitType==='adept'&&tech.glaives?1+SOURCE_RESEARCH_EFFECTS.glaives.attackSpeedAdd:1)/elite.speed/ea.family/za.family/ze.speed/pa.speed/za.speed/(1+(armedFortAura(w,u)?.rate??0))/armedMemberStats(u).frequency;
 u.maxShield=(source.shields*(1+team.health+aura.shield)*r.health*(1+(t.maxShieldPct??0))*power+(race==='protoss'?u.maxHp*(t.shieldFromHpPct??0):0))*ea.family*za.family*za.shield;u.shield=fill?u.maxShield:Math.min(u.maxShield,Math.max(0,u.maxShield-(oldShield-(u.shield??0))));u.shieldArmor=((source.shieldArmor+(friendly?(familyResearchLevel(tech,u.unitType,'defense')):0))*(1+(t.shieldArmorPct??0))+(t.shieldArmorFlat??0)+team.armor)*power*ea.family*za.family*(1+ground.shieldArmorPct)+protossShieldArmor(w,u)+za.shieldArmor;u.shieldRegen=source.shieldRegen*FASTER*(1+(t.shieldRegenPct??0))*(1+card('recovery'));u.shieldDelay=Math.max(1,source.shieldDelay/FASTER-(t.shieldDelayReductionSeconds??0));
 const oldTalentShield=u.maxTalentShield??0,lostTalentShield=oldTalentShield-(u.talentShield??0);u.maxTalentShield=u.attributes.includes('Biological')&&race!=='protoss'?u.maxHp*(t.shieldFromHpPct??0):0;u.talentShield=fill?u.maxTalentShield:Math.min(u.maxTalentShield,Math.max(0,u.maxTalentShield-lostTalentShield));
 u.maxEnergy=source.energy*r.energy+(t.maxEnergyFlat??0);u.energy=fill?source.energyStart:Math.min(u.maxEnergy,oldEnergy);u.energyRegen=source.energyRegen*FASTER*r.energy*(1+(t.energyRegenPct??0))*(1+card('energy'));
 u.healRate=HEAL.hpPerSecond*r.healing*(1+(t.healingPct??0))*(1+card('recovery'))*(tech.support_efficiency?1.15:1);
 if(friendly)preserveTeamWounds(u,oldPools,{hp:(1+team.health+aura.health)/(1+team.health)*ea.family*za.family*Math.max(ea.hp,za.hp),shield:(1+team.health+aura.shield)/(1+team.health)*ea.family*za.family*za.shield},fill);
 if(friendly&&!u.temporary&&u.unitType==='reaper'&&s.bio?.ranks['BIO-G05']){
  const active=uniqueActiveStats(w,u);
  (u.bio??={}).hostAura={
   damage:(1+team.damage+active.damage+aura.damage)/(1+team.damage+active.damage)*ea.family*za.family,
   speed:(1+team.speed+active.speed+aura.speed)/(1+team.speed+active.speed)*ea.family*za.family*za.speed,
  };
 }
 if(!friendly&&u.nativeStatScale){const scale=u.nativeStatScale;u.maxHp=d.maxHp*scale.hp;u.hp=fill?u.maxHp:Math.max(0,u.maxHp-lost);u.weaponDamage=d.attackDamage*scale.damage;u.attackPeriod=d.attackPeriod*scale.period;u.moveSpeed=d.movementSpeed*scale.move;u.armor=d.armor+scale.armor;}
 bioStats(w,u,fill);applyDoomsdayStats(w,u);
 // The ordinary tank's intermediate life cap can be smaller than a wounded fortress's deficit.
 if(friendly&&u.doomsday?.special==='M-O03')preserveTeamWounds(u,oldPools,u.teamAuraFactors!,fill);
 if(u.plagueQueen&&w.expedition.plague){const s=w.expedition.plague;u.maxHp*=plagueParam(s,'O01','hp');u.hp=u.maxHp*(fill?1:hpFraction);u.weaponDamage*=plagueParam(s,'O01','attack');}
 if(activeArc){arcStats(w,u);if(u.arcForm==='ascendant')u.energy=fill||oldForm!==u.arcForm?75:Math.min(125,oldEnergy);u.hp=u.maxHp*(fill?1:hpFraction);u.shield=(u.maxShield??0)*(fill?1:shieldFraction);}
 applyEquipmentStats(w,u,fill);refreshDoomsdayPools(w,u);
 u.weaponDamage*=lurkerDamageFactor(u);if(friendly&&!u.heroId&&u.unitType==='lurker'&&u.nativeMode==='lurker_burrowed')u.moveSpeed*=PLAYER_LURKER.burrowMove;
 applyEvolutionStats(w,u,hpFraction,fill);refreshEcho(w,u,fill,hpFraction);
}
export function detectsCloak(w:World,target:Body,owner:Body['owner']){
 return ravenDetects(w,target,owner)||doomsdayDetection(w,target,owner)||armedDetection(w,target,owner)||shopDetects(w,target,owner)||w.expedition.detectionFields.some(f=>f.team===(owner==='terran'?'player':'enemy')&&f.until>w.time&&distance(f,target)<=f.radius+target.unitRadius);
}
export function visibleTo(w:World,target:Body,owner:Body['owner']){
 if(owner==='terran'&&target.owner!==owner&&!crossingExplored(w,target))return false;
 if(!w.expedition||target.owner===owner)return true;
 const u=w.entities.get(target.id);
 const hidden=u?.cloaked||u?.burrowTactic?.phase==='burrowed';
 return !hidden||detectsCloak(w,target,owner);
}
export function validAttackTarget(w:World,u:Entity,b:Body){if(!sixAllows(u,b)||b.hp<=0||(b as Entity).temporaryKind==='shop-nydus'||u.heldBy||b.heldBy||funRelation(w,u,b)===false||funRelation(w,u,b)!==true&&b.owner===u.owner||!visibleTo(w,b,u.owner))return false;if(u.winged&&unitData(u).targetType!=='none')return true;const target=w.entities.get(b.id),planes=target?.unitType==='colossus'?['ground','air']:[b.flying?'air':'ground'];if(u.heroId==='purifier_flagship')return true;const weapons=!u.arcForm&&!u.arcSphere&&!u.heroId&&u.unitType in SOURCE_UNIT_WEAPON_IDS?sourceWeaponsForUnit(u.unitType as VerifiedAddedUnitType,weaponMode(u)):[unitData(u)];return weapons.some(data=>data.targetType==='both'||planes.includes(data.targetType));}
export function selectWeapon(w:World,u:Entity,target:Body){if(u.arcForm){chooseArcWeapon(w,u,target);return;}if(u.unitType==='tempest'){const k=target.flying?'Tempest':'TempestGround';if(k!==u.activeWeapon){u.activeWeapon=k;refreshExpeditionStats(w,u);}return;}if(u.unitType==='battlecruiser'){const weapon=target.flying?'ATALaserBattery':'ATSLaserBattery';if(u.activeWeapon!==weapon){u.activeWeapon=weapon;refreshExpeditionStats(w,u);}return;}if(u.heroId||isInterceptor(u)||u.unitType==='tank'&&revisedElite(u)||!(u.unitType in SOURCE_UNIT_WEAPON_IDS))return;const candidates=sourceWeaponsForUnit(u.unitType as VerifiedAddedUnitType,weaponMode(u)),air=target.flying||w.entities.get(target.id)?.unitType==='colossus',range=w.edgeDistance(u,target),weapon=candidates.find(a=>(u.winged||a.targetType==='both'||a.targetType==='air'&&air||a.targetType==='ground'&&!target.flying)&&range>=a.minimumRange&&range<=a.attackRange)??candidates.find(a=>u.winged||a.targetType==='both'||a.targetType==='air'&&air||a.targetType==='ground'&&!target.flying);if(!weapon||u.activeWeapon===weapon.weaponId)return;preserveEnemyScale(u);u.activeWeapon=weapon.weaponId;refreshExpeditionStats(w,u);}
export function castDetection(w:World){const s=w.expedition;if(!s||w.phase!=='battle'||w.paused||w.requiresPlayerDecision||w.time+1e-8<s.detectionReady)return false;const t=aggregateMvpTalentEffects(w.runConfig?.frozenTalents.levels??{},s.race,{team:'player',race:s.race,kind:'raceAbility',ability:'detection',manualAbility:true});s.detectionFields.push({id:w.nextId++,...w.anchor,radius:12*(1+(t.detectionRadiusPct??0)),until:w.time+(8+(t.detectionDurationFlat??0))*bioFormalScan(w),team:'player'});s.detectionReady=w.time+10*Math.max(.5,1-(t.abilityCooldownReductionPct??0)-equipmentValue(w,'manual_cooldown'));equipmentManualSucceeded(w,'detection');w.changed();return true;}
const scansArea=(u:Entity,stage:number)=>u.hp>0&&u.owner==='zerg'&&(u.enemyTier==='boss'||u.enemyTier==='lord'||stage>=4&&u.detector);
export function pruneEnemyScans(w:Pick<World,'hive'|'expansionHives'|'entities'|'expedition'|'stage'>){
 const ready=w.expedition.enemyScanReady;
 for(const id in ready){
  const key=Number(id),u=w.entities.get(key);
  if(w.hive?.id===key&&w.hive.hp>0||(w.expansionHives.get(key)?.hp??0)>0||u&&scansArea(u,w.stage))continue;
  delete ready[key];
 }
}
export function tickDetection(w:World){const s=w.expedition!;pruneEnemyScans(w);s.detectionFields=s.detectionFields.filter(f=>f.until>w.time);const detectors:Body[]=[...(w.hive&&w.hive.hp>0?[w.hive]:[]),...[...w.expansionHives.values()].filter(h=>h.hp>0),...[...w.entities.values()].filter(u=>scansArea(u,w.stage))];for(const d of detectors){const next=s.enemyScanReady[d.id]??(s.enemyScanReady[d.id]=w.time+1);if(w.time>=next){s.detectionFields.push({id:w.nextId++,x:d.x,z:d.z,radius:12,until:w.time+6,team:'enemy'});s.enemyScanReady[d.id]=w.time+18;}else if(next-w.time<=1&&!w.effects.some(f=>f.source===d.id&&f.kind==='scan-warning'))w.effects.push({id:w.nextId++,kind:'scan-warning',x:d.x,z:d.z,end:{x:d.x,z:d.z},until:next,radius:12,owner:'zerg',source:d.id});}}
export function setFamilyMode(w:World,family:FamilyId,mode:string){const s=w.expedition;if(!s||w.phase!=='battle'||w.paused||w.requiresPlayerDecision||!canSetFamilyMode(w,family,mode))return false;const units=familyActionBodies(w,family);if(family==='tank'){for(const u of units){u.desiredMode=mode as 'tank'|'siege';if(u.mode===mode&&u.modeTimer>0){u.modeTimer=0;u.action='idle';}}w.tankCommand=mode as 'tank'|'siege';w.changed();return true;}
 for(const u of units){u.desiredNativeMode=mode;if((u.nativeMode??u.unitType)===mode&&u.nativeModeUntil!==undefined){u.nativeModeUntil=undefined;u.action='idle';}}s.familyModes[family]=mode;w.changed();return true;}
export function transformSeconds(u:Entity,mode:string){if(u.unitType==='widow_mine')return mode==='mine_burrowed'?TERRAN_SIX_NATIVE.mine.deploy:TERRAN_SIX_NATIVE.mine.release;if(u.unitType==='liberator')return mode==='liberator_ag'?TERRAN_SIX_NATIVE.liberator.deploy:TERRAN_SIX_NATIVE.liberator.release;const t=SOURCE_ABILITIES.transformations;return u.unitType==='hellion'?(mode==='hellbat'?t.hellbat:t.hellion).seconds:u.unitType==='viking'?(mode==='viking_assault'?t.vikingAssault:t.vikingFighter).seconds:u.unitType==='thor'?(mode==='thor_high_impact'?t.thorHighImpact:t.thorExplosive).seconds:(mode==='lurker_burrowed'?t.lurkerBurrow:t.lurkerUnburrow).seconds;}
export function tickNativeMode(w:World,u:Entity){if(u.heroId)return false;if(u.nativeModeUntil){if(w.time<u.nativeModeUntil)return true;const previous=u.nativeMode??u.unitType,mode=u.desiredNativeMode??u.unitType;if(u.unitType==='viking'&&mode!=='viking'&&vikingLandingBlocked(w,u))return true;
 preserveEnemyScale(u);u.nativeMode=mode;if(u.autoMode?.mode===mode)u.autoMode.since=w.time;u.activeWeapon=undefined;u.nativeModeUntil=undefined;u.cloaked=mode==='lurker_burrowed';refreshExpeditionStats(w,u);eliteModeCompleted(w,u,previous);zergEliteModeCompleted(w,u,previous);return mode==='lurker_burrowed';}
 if(u.desiredNativeMode&&(u.nativeMode??u.unitType)!==u.desiredNativeMode){const t=talentModifiers(w,u),research=u.owner==='terran'&&u.unitType==='lurker'&&u.desiredNativeMode==='lurker_burrowed'&&w.expedition!.tech.lurker_deploy?SOURCE_RESEARCH_EFFECTS.lurker_deploy.burrowSecondsSubtract:0;u.nativeModeUntil=w.time+Math.max(.25,(transformSeconds(u,u.desiredNativeMode)*(revisedZergElite(u)&&u.eliteId==='lurker.3'?.4:1)-research)*(1-(t.transformTimeReductionPct??0)));u.velocity={x:0,z:0};u.action='sieging';return true;}return false;}
export function castFamilyAbility(w:World,family:FamilyId,target?:Point){const s=w.expedition;if(!s||w.phase!=='battle'||w.paused||w.requiresPlayerDecision)return false;const state=familyAbilityState(w,family,target);if(!state.enabled)return false;let used=false;
 if(family==='banshee'){for(const u of state.ready){if(state.off)u.cloaked=false;else {u.energy-=SOURCE_ABILITIES.bansheeCloak.startEnergy;u.cloaked=true;}used=true;}}
 if(family==='stalker'&&target){for(const u of state.ready){const p=familyAbilityState(w,family,target).positions.find(position=>position.unit.id===u.id)?.point;if(!p)continue;u.x=p.x;u.z=p.z;u.prev={...p};protossEliteBlink(w,u);u.abilityReady=w.time+SOURCE_ABILITIES.blink.cooldown*(1-(talentModifiers(w,u,'blink').abilityCooldownReductionPct??0));used=true;}}
 if(used){equipmentManualSucceeded(w,family==='stalker'?'blink':'cloak');w.changed();}return used;}
export function tickExpeditionRecovery(w:World,u:Entity,dt:number){const source=sourceDetails(u.unitType),t=talentModifiers(w,u),recovery=1+(u.owner==='terran'&&!u.heroId?w.expedition!.cardTotals['recovery.'+u.unitType]??0:0);if(u.team==='player'&&psiParam(w,'B09','refundPct'))energize(w,u,u.energyRegen*dt);else u.energy=Math.min(u.maxEnergy,u.energy+u.energyRegen*dt);if((u.unitType==='banshee'||u.unitType==='ghost')&&u.cloaked){u.energy=Math.max(0,u.energy-(u.unitType==='ghost'?TERRAN_SIX_NATIVE.ghost.cloakDrain:SOURCE_ABILITIES.bansheeCloak.energyDrainPerSecond)*dt);if(u.energy<=0)u.cloaked=false;}
 if(u.lastStandUntil&&u.lastStandUntil>w.time)return;
 if(u.maxTalentShield&&w.time-(u.lastDamagedAt??-Infinity)>=5)u.talentShield=Math.min(u.maxTalentShield,(u.talentShield??0)+u.maxTalentShield*.03*dt);
 uniqueShieldTick(w,u,dt);const observedHp=u.hp,observedShield=u.shield??0;
 if(w.time-(u.lastDamagedAt??-Infinity)>=u.shieldDelay!&&u.maxShield){const psiNatural=w.expedition.psionic&&u.team==='player',rate=(u.shieldRegen??0)*(psiNatural?1+psiParam(w,'W04','regenBonusPct')/100:1);const gain=naturalBudget(w,u,rate*dt*equipmentRecoveryFactor(w,u));if(psiNatural)psiShield(w,u,gain,'natural');else u.shield=Math.min(u.maxShield,(u.shield??0)+gain);}
 if(u.zergSix?.temp)return;
 const native=(!isZergSixFamily(u.unitType)||u.team==='player')&&(!u.heroId||u.heroId==='hots_leviathan')&&w.time-(u.lastDamagedAt??-Infinity)>=source.lifeDelay/FASTER?source.lifeRegen*FASTER:0;const extraRegen=w.time-(u.lastDamagedAt??-Infinity)>=source.lifeDelay/FASTER?u.maxHp*((w.expedition.evolution&&u.unitType!=='evolution_queen'?traitValue(w.expedition.evolution,'roach',.001,.002,.003):0)+evoValue(w.expedition.evolution,'W04',.003,.0045,.006)+(w.expedition.evolution?.meatLevels.regen??0)*evoValue(w.expedition.evolution,'B03',.00005,.000075,.0001)):0;
 const heal=((u.evolution?.totals.regen??0)+native*(isZergSixFamily(u.unitType)?w.growth(u).healing:1)+u.maxHp*(t.regenMaxHpPerSecond??0))*recovery*dt*teamHealingFactor(w,u,false);
 restoreLife(w,u,heal*(1-plagueLoss(w,u,'healing'))+(u.evolution&&u.team==='player'?extraRegen*dt:0),'natural_regeneration',false);if((u.shield??0)>observedShield)observeRecovery(w,'natural_regeneration',u,0,(u.shield??0)-observedShield);
}
/** Shield armor and life armor are applied to their own portion of each hit. */
export function expeditionDamage(w:World,target:Body,raw:number,hits:number,minimum:number,penetration:number,sourceOwner:Body['owner'],armor:number,sourceId?:number,shieldBonus=0,shieldOnly=false,bypassEquipment=false,hitReduction=1,outer=false,directBonus=1,direct=true){const u=w.entities.get(target.id),attacker=sourceId===undefined?undefined:w.entities.get(sourceId);const reduction=u&&!bypassEquipment&&sourceOwner!==u.owner?(1-equipmentIncomingReduction(w,u))*hitReduction*armedIncoming(w,u):hitReduction;let healthDamage=0;if(u&&u.team==='player'&&!bypassEquipment&&sourceOwner!==u.owner&&w.tick<(w.expedition.support.armed?.counter?.invulnerableUntil??0))return 0;if(raw>0&&!bypassEquipment&&target.owner!==sourceOwner){const outerFactor=doomsdayOuterDamage(w,u,outer);raw*=outerFactor;shieldBonus*=outerFactor;}if(u&&target.owner!==sourceOwner){u.lastDamagedAt=w.time;if(raw>0)damageDoomsdayShield(w,u);}
 const split=!!(u&&sourceOwner==='zerg'&&!bypassEquipment&&!shieldOnly&&unityCanSplit(w,u));
 const blue=!!(split&&direct&&w.expedition.unity?.ranks['UNI-B01']&&personalLayers(w,u!)>0);
 const shieldArmor=()=>u?.shield?(w.expedition.archaeology&&u.owner==='zerg'?arcArmor(w,u):1)*Math.max(0,(u.shieldArmor??0)-((u.six?.armorUntil??0)>w.time?TERRAN_SIX_NATIVE.raven.reduction:0))*fieldArmorFactor(w,u)*(1-Math.max(eliteDebuffValue(w,u,'armor'),zergEliteDebuff(w,u,'armor'),compositeHeroDebuff(w,u,'armorReduction'),compositeEliteDebuff(w,u,'armor'))):0;
 if(u&&!u.heroId&&u.unitType==='immortal'&&raw>0&&target.owner!==sourceOwner&&w.time>=(u.barrierReady??0)){u.barrier=SOURCE_ABILITIES.immortalBarrier.absorption*(revisedProtossElite(u)&&u.eliteId==='immortal.2'?4:1);u.barrierReady=w.time+SOURCE_ABILITIES.immortalBarrier.cooldown;w.visual('barrier-start',u);}
 for(let i=0;i<hits;i++){let amount=raw;if(u&&amount>0)amount=absorbArmedShield(w,u,amount);if(attacker&&attacker.attackRange>1){const field=w.expedition!.spells.find(s=>s.kind==='guardian'&&s.owner===target.owner&&s.until>w.time&&distance(s,target)<=s.radius+target.unitRadius);
   if(field){const before=amount;amount=Math.max(minimum,amount-(w.expedition.unity&&field.owner==='terran'?field.amount:SOURCE_ABILITIES.guardianShield.rangedDamageReduction)*eliteDefenseEffectFactor(w,target));if(u&&w.expedition.unity)unityGuarded(w,field.source,u,before-amount);}}
  if(u&&sourceOwner!==u.owner&&amount>0&&w.expedition.psionic)amount=absorbPsi(w,u,amount,attacker,split);
  if(split&&u&&amount>0){
   const shield=u.shield??0;
   const bonus=Math.min(shield,Math.max(0,shieldBonus)*reduction*directBonus);
   if(bonus)u.shield=shield-bonus;
   const packet=resolveArmorPacket({amount,armor,shield:u.shield??0,shieldArmor:shieldArmor(),shieldBonus:0,minimum,penetration,reduction:reduction*directBonus,shieldOnly,armorPaid:false});
   const budget=packet.health+(u.shield??0)-packet.shield;
   healthDamage+=unityDistribute(w,u,attacker,budget,blue,(v,n)=>{
    let left=absorbPersonalLayers(w,v,absorbPsiExtra(w,v,absorbUnityLayers(w,v,n),attacker),sourceOwner,sourceId,bypassEquipment);
    const paid=Math.min(left,v.shield??0);if(paid)v.shield!-=paid;return left-paid;
   });
   continue;
  }
  if(u&&amount>0)amount=absorbPersonalLayers(w,u,absorbUnityLayers(w,u,amount),sourceOwner,sourceId,bypassEquipment);
  const reserve=u&&!shieldOnly?absorbDehakaReserve(w,u,amount,armor,minimum,penetration):{amount,armorPaid:false};amount=reserve.amount;
  const packet=resolveArmorPacket({amount,armor,shield:u?.shield??0,shieldArmor:shieldArmor(),shieldBonus,minimum,penetration,reduction:reduction*directBonus,shieldOnly,armorPaid:reserve.armorPaid});
  if(u?.evolution&&sourceOwner==='zerg'&&!shieldOnly&&!reserve.armorPaid&&!u.shield&&w.expedition.evolution?.ranks['EVO-B07'])evoBody(u).blocked=Math.min(u.maxHp*.2,evoBody(u).blocked+Math.max(0,Math.min(amount-minimum,armor*(1-penetration)))*reduction);
  if(u?.shield&&amount>0)u.shield=packet.shield;healthDamage+=packet.health;
 }return w.expedition.evolution&&(u?.evolution||w.expedition.evolution.hero&&u?.heroId===w.expedition.evolution.hero)||equipmentValue(w,'share_damage')?healthDamage:Math.min(target.hp,healthDamage);}
function absorbPersonalLayers(w:World,u:Entity,amount:number,sourceOwner:Body['owner'],sourceId:number|undefined,bypassEquipment:boolean){
  if(u&&amount>0)amount=absorbTeamBarrier(w,u,amount);if(u&&amount>0)amount=absorbProtossEliteBarrier(w,u,amount);if(u&&amount>0)amount=absorbEliteBarrier(w,u,amount);
  if(u&&amount>0)amount=absorbZergEliteBarrier(w,u,amount);
  if(u?.eliteCombat&&u.eliteCombat.barrierUntil>w.time){const absorbed=Math.min(u.eliteCombat.barrier,amount);u.eliteCombat.barrier-=absorbed;amount-=absorbed;}
  if(u?.barrier){const absorbed=Math.min(u.barrier,amount);u.barrier-=absorbed;amount-=absorbed;if(u.barrier<=0)protossEliteBarrierBroken(w,u);}
  if(u&&amount>0)amount=absorbZergBarrier(w,u,amount,!bypassEquipment&&sourceOwner==='zerg'&&u.owner==='terran');
  if(u?.talentShield&&amount>0){const absorbed=Math.min(u.talentShield,amount);u.talentShield-=absorbed;amount-=absorbed;}
  if(u&&amount>0)amount=absorbReserve(w,u,amount);if(u&&!bypassEquipment&&sourceOwner!==u.owner&&amount>0)amount=absorbEquipmentBarrier(w,u,amount);
  if(u&&amount>0)amount=absorbHeroArmor(w,u,amount,sourceId);if(u&&amount>0)amount=absorbDoomsdayShield(w,u,amount,sourceId);
 return amount;
}
export function tickAutoAbilities(w:World,u:Entity){if(u.arcForm||u.arcSphere)return;if(u.heldBy||u.fun)return;if(u.unitType!=='queen'&&u.unitType!=='sentry'&&u.unitType!=='high_templar')return;const s=w.expedition!;if(equipmentSkillSealed(w,u)||u.heroId||w.time<(u.abilityReady??0)||u.nativeModeUntil||(u.stoppedUntil??0)>w.time)return;if(protossEliteAbility(w,u))return;const t=talentModifiers(w,u,u.unitType==='high_templar'?'storm':u.unitType==='queen'?'transfusion':'guardianShield'),costFactor=(1-(t.abilityEnergyReductionPct??0))*(u.team==='player'&&!u.temporary?1-unityValue(w,'P03','energyCutPct')*.01:1);
 if(u.unitType==='queen'){if(zergEliteQueenAbility(w,u))return;const a=SOURCE_ABILITIES.transfusion,cost=a.energy*costFactor;if(u.energy<cost)return;const p=[...w.entities.values()].filter(p=>p.owner===u.owner&&canReceiveRecovery(p)&&missionSupportAllowed(u,p)&&p.id!==u.id&&p.hp>0&&p.maxHp-p.hp>=a.instantHealing*.5&&p.attributes.includes('Biological')&&!p.attributes.includes('Structure')&&w.edgeDistance(u,p)<=a.range&&w.hasAttackLine(u,p)&&!s.spells.some(f=>f.kind==='transfusion'&&f.target===p.id&&f.until>w.time)).sort((left,right)=>healingOrder(w,a.instantHealing*u.healRate/HEAL.hpPerSecond,left,right))[0];if(p&&u.energy>=cost){const healing=equipmentHealingOutput(w,u);restoreLife(w,p,a.instantHealing*u.healRate/HEAL.hpPerSecond*healing*equipmentRecoveryFactor(w,p),u);u.energy-=cost;resetInterference(u,'abilityReady');u.abilityReady=w.time+a.cooldown;s.spells.push({id:w.nextId++,kind:'transfusion',source:u.id,target:p.id,x:p.x,z:p.z,owner:u.owner,radius:0,next:w.time+a.tickPeriod,until:w.time+a.duration,period:a.tickPeriod,amount:a.tickHealing*u.healRate/HEAL.hpPerSecond*healing});w.effect('heal',u,p,.4,.5);}}
 if(u.unitType==='sentry'){const a=SOURCE_ABILITIES.guardianShield,cost=a.energy*costFactor,shieldRadius=a.radius;if(u.energy<cost)return;const threat=[...w.entities.values()].some(e=>e.owner!==u.owner&&e.hp>0&&e.attackRange>1&&visibleTo(w,e,u.owner)&&distance(e,u)<10);if(threat&&u.energy>=cost&&!s.spells.some(f=>f.kind==='guardian'&&f.owner===u.owner&&distance(f,u)<shieldRadius&&f.until>w.time)){u.energy-=cost;u.abilityReady=w.time+a.cooldown;s.spells.push({id:w.nextId++,kind:'guardian',source:u.id,target:null,x:u.x,z:u.z,owner:u.owner,radius:shieldRadius,next:Infinity,until:w.time+a.duration,period:1,amount:nativeCast(w,u,u,'guardian',2,cost)});}}
 if(u.unitType==='high_templar'&&(u.owner==='zerg'||s.tech.storm)){const a=SOURCE_ABILITIES.psiStorm,cost=a.energy*costFactor;if(u.energy<cost)return;const candidates=[...w.entities.values()].filter(e=>e.owner!==u.owner&&e.hp>0&&visibleTo(w,e,u.owner)&&w.edgeDistance(u,e)<=a.range&&w.hasAttackLine(u,e)&&!s.spells.some(f=>f.kind==='storm'&&f.owner===u.owner&&distance(f,e)<a.radius*1.5&&f.until>w.time));
  // Candidate membership is fixed for this cast; count each density once and preserve the ID tie-break.
  let target=candidates[0],bestBenefit=-1;const victims=[...w.entities.values()].filter(e=>e.hp>0&&(funRelation(w,u,e)??e.owner!==u.owner)&&visibleTo(w,e,u.owner));for(const candidate of candidates){const benefit=areaBenefit(w,u,candidate,victims,a.radius,a.damagePerTick*a.searchPeriods*(1+(t.abilityDamagePct??0)));if(benefit>bestBenefit||benefit===bestBenefit&&candidate.id<target.id){target=candidate;bestBenefit=benefit;}}
  if(target&&u.energy>=cost){u.energy-=cost;u.abilityReady=w.time+a.cooldown;s.spells.push({id:w.nextId++,kind:'storm',source:u.id,target:null,x:target.x,z:target.z,owner:u.owner,radius:a.radius,next:w.time+a.damagePeriod,until:w.time+a.searchPeriods*a.damagePeriod,period:a.damagePeriod,amount:nativeCast(w,u,target,'storm',a.damagePerTick*a.searchPeriods*(1+(t.abilityDamagePct??0)),cost)/a.searchPeriods});u.lastSkillAt=w.time;w.visual('storm-start',u,target);}}
}
export function tickAreaSpells(w:World){const s=w.expedition!;for(const spell of s.spells){if(spell.kind==='guardian'){const source=w.entities.get(spell.source);if(!source||source.hp<=0){spell.until=w.time;continue;}spell.x=source.x;spell.z=source.z;}
  while(spell.next<=w.time+1e-8&&spell.next<=spell.until+1e-8){if(spell.kind==='transfusion'){const target=spell.target===null?undefined:w.entities.get(spell.target);if(target&&target.hp>0){restoreLife(w,target,spell.amount*equipmentRecoveryFactor(w,target),spell.source);}}
   else if(spell.kind==='storm'){let impacted=false;for(const target of w.entities.values())if(target.hp>0&&target.owner!==spell.owner&&distance(target,spell)<=spell.radius+target.unitRadius){const before=target.hp+(target.shield??0);w.hitOverTime(target,spell.amount,[],1,spell.owner,0,1,spell.source);const caster=w.entities.get(spell.source);if(w.expedition.unity&&caster)unityImpact(w,caster,target,spell.amount,Math.max(0,before-target.hp-(target.shield??0)),'storm:'+spell.id,true);if(w.expedition.psionic&&caster&&target.hp+(target.shield??0)<before)nativeHit(w,caster,target,spell.amount,true,'storm:'+spell.id);impacted=true;}const source=w.entities.get(spell.source);if(impacted&&source)w.visual('skill-impact',source,spell);}spell.next+=spell.period;}
 }s.spells=s.spells.filter(spell=>spell.until>w.time+1e-8);}
/** Sequential simulation updates reserve only HP that was actually restored. */
export function healExpedition(w:World,u:Entity,dt:number){if(terranMedical(w,u,dt))return u.healTarget? w.entities.get(u.healTarget):undefined;const candidates=medicalTargets(w,u,HEAL.range,u.eliteId==='medivac.2'?3:1,u.healTarget);u.healTarget=null;u.healTargets=[];const p=candidates[0];if(!p||u.energy<=0)return p;
 for(const [i,patient] of candidates.slice(0,u.eliteId==='medivac.2'?3:1).entries()){const primary=bioMedicalPrimary(w,u,patient),ratio=primary?1:1/3,amount=Math.min(patient.maxHp-patient.hp,u.healRate*equipmentHealingOutput(w,u)*ratio*(i===0?1:.5)*bioHealingFactor(w,patient)*dt*teamHealingFactor(w,patient)*doomsdayRepairFactor(w,patient),u.energy/HEAL.energyPerHp);if(amount<=0)continue;patient.hp+=amount;u.energy-=amount*HEAL.energyPerHp;u.healTarget??=patient.id;u.healTargets.push(patient.id);u.action='heal';w.stats.healed+=amount;observeRecovery(w,u,patient,amount);commitFunMedical(w,u,patient,amount);}return p;}
