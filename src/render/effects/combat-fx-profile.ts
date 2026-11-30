import routes from '../../data/combat-fx-routes.json';
import type {Entity,VisualEvent} from '../../simulation/types';

export interface CombatFxProfile {key:string;family:string;weapon:string|null;kind:string;actors:string[];models:Record<string,string[]>;mounts?:string[];mode?:string;sourceBodyLaunch?:boolean;adaptation?:string;summon?:string}
export const COMBAT_FX_PROFILES=new Map((routes as CombatFxProfile[]).map(p=>[p.key,p]));
// Campaign ActorData/ModelData. The production family survives refitting for
// seats and equipment; the equipped body's weapon owns its presentation.
const ancientProfiles:CombatFxProfile[]=[
 {key:'arc.archon',family:'high_templar',weapon:'PsionicShockwave',kind:'instant',actors:['ArchonAttack'],mounts:['Left'],models:{beam:['ArchonAttackBeam']}},
 {key:'arc.dragoon',family:'stalker',weapon:'Dragoon',kind:'missile',actors:['DragoonAttack'],models:{flight:['DragoonWeapon'],impact:['DragoonAttackImpact']}},
 {key:'arc.stone-guardian',family:'zealot',weapon:'StoneZealotEyeBeam',kind:'beam',actors:['StoneZealotEyeBeam'],models:{beam:['StoneZealotEyeBeam'],burn:['StoneZealotEyeBeamImpact']}},
 {key:'arc.energizer',family:'sentry',weapon:'EnergizerWeapon',kind:'beam',actors:['SanitizationAttack'],models:{beam:['SentryAttackBeam'],relay:['SentryChronoBeamBeam','SentryChronoBeamImpact']}},
 {key:'arc.scout',family:'phoenix',weapon:'ScoutGround',kind:'instant',actors:['ScoutGroundAttack'],models:{launch:['ScoutGroundAttackLaunch'],impact:['ScoutGroundAttackImpact']}},
 {key:'arc.scout-air',family:'phoenix',weapon:'ScoutAir',kind:'missile',actors:['ScoutAirLeftAttack','ScoutAirRightAttack'],mounts:['Left','Right'],models:{flight:['ScoutAirWeaponLeft'],impact:['PhoenixAirAttackImpact']}},
 {key:'arc.megalith',family:'immortal',weapon:null,kind:'beam',actors:['MegalithCutterBeam'],models:{beam:['LaserDrillTripodBiggerAttackBeam'],burn:['StoneZealotEyeBeamImpact']}},
 {key:'arc.ascendant',family:'supplicant',weapon:'AscendantWeapon',kind:'instant',actors:['AscendantAttack'],mounts:['Center'],models:{launch:['AscendantWeapon'],impact:['AscendantAttackImpact'],spell:['VoidHighTemplarPsiOrbMissile','VoidHighTemplarPsiOrbBeam','VoidHighTemplarPsiOrbFinalImpactModel','VoidHighTemplarMindBlastExplosion']}},
 {key:'arc.wrathwalker',family:'colossus',weapon:'ColossusTaldarimChargedBeam',kind:'missile',actors:['ColossusTaldarimAttack'],mounts:['Head'],models:{charge:['ColossusTaldarimChargedBeamPowerUpModel'],flight:['ColossusTaldarimWeapon'],impact:['ColossusTaldarimAttackBeamImpact']}},
];
for(const p of ancientProfiles)COMBAT_FX_PROFILES.set(p.key,p);
type Identity=Partial<Pick<Entity,'modelKey'|'arcForm'|'arcIndependent'|'heroId'|'eliteId'|'nativeMode'|'activeWeapon'|'summonKind'|'rewardSourceKind'|'team'|'flying'|'mode'>>&{unitType?:Entity['unitType']|null;siege?:boolean;sourceTeam?:Entity['team'];targetFlying?:boolean};
/** B97563 CSkin PurifierHologram replaces ScienceVesselDeath with Hologram_Death_Large. */
export const sourceHologramDeath=(u:Identity)=>!u.heroId&&u.unitType==='science_vessel'&&['science_vessel.1','science_vessel.2','science_vessel.3'].includes(u.eliteId??'');
/** An explicit identity/weapon resolver, shared by all effect owners. Heroes keep
 * their approved adapters; carrier children resolve before their mother's family. */
export function combatFxProfile(u:Identity|undefined):CombatFxProfile|undefined{
 if(!u||u.heroId||u.summonKind&&u.rewardSourceKind==='hero')return undefined;
 if(u.summonKind==='interceptor')return COMBAT_FX_PROFILES.get('interceptor');
 // The old fortress uses the Sentry chassis data for movement only. Its
 // actual heavy/side batteries and the carrier sweep have their own receipts.
 if(u.arcIndependent||u.modelKey==='arc.fort')return undefined;
 const form=u.arcForm?'arc.'+u.arcForm:u.modelKey;
 if(form&&COMBAT_FX_PROFILES.has(form)&&form.startsWith('arc.'))return COMBAT_FX_PROFILES.get(form==='arc.scout'&&(u.activeWeapon==='ArcAir'||u.targetFlying)?'arc.scout-air':form);
 let key:string=u.unitType??'';
 if(key==='evolution_xenomorph')key='hydralisk';
 else if(key==='battlecruiser')key=u.targetFlying||u.activeWeapon==='ATALaserBattery'?'battlecruiser-air':'battlecruiser-ground';
 else if(key==='liberator'&&u.nativeMode==='liberator_ag')key='liberator-ag';
 else if(key==='widow_mine'&&u.targetFlying)key='widow_mine-air';
 else if(key==='science_vessel')key='science-vessel';
 else if(key==='tank'&&(u.siege||u.mode==='siege'||u.eliteId==='tank.1'&&(u.team==='player'||u.sourceTeam==='player')))key='tank-siege';
 else if(key==='hellion'&&u.nativeMode==='hellbat')key='hellbat';
 else if(key==='viking'&&u.nativeMode==='viking_assault')key='viking-assault';
 else if(key==='thor')key=u.activeWeapon==='LanceMissileLaunchers'?'thor-high-impact':u.activeWeapon==='JavelinMissileLaunchers'?'thor-air':'thor-ground';
 else if(key==='queen')key=u.activeWeapon==='Talons'?'queen-melee':u.activeWeapon==='AcidSpines'?'queen-air':'queen-ground';
 else if(key==='high_templar')key='high-templar';
 else if(key==='void_ray')key='void-ray';
 return COMBAT_FX_PROFILES.get(key);
}
export function flightWeaponIdentity(f:{source:Identity;evolutionAmmo?:Entity['unitType'];targetFlying?:boolean}):Identity{
 if(!f.evolutionAmmo)return f.source;
 return {unitType:f.evolutionAmmo,targetFlying:f.targetFlying,activeWeapon:f.evolutionAmmo==='queen'&&f.targetFlying?'AcidSpines':undefined};
}
export const sourceOwnsWeapon=(u:Identity|undefined)=>{const p=combatFxProfile(u);return !!p&&!['repair','healing'].includes(p.kind);};
export const sourceOwnsFlight=(u:Identity|undefined)=>!!combatFxProfile(u)?.models.flight?.length;
export function sourceOwnsEvent(e:VisualEvent){
 const p=combatFxProfile(e);if(!p)return false;
 if(['attack','projectile-impact'].includes(e.kind))return !['repair','healing'].includes(p.kind);
 if(e.kind==='weapon-area')return ['lurker','colossus'].includes(e.unitType??'')&&!e.eliteId;
 if(e.unitType==='high_templar'&&['storm-start','skill-impact'].includes(e.kind))return true;
 return e.kind==='bile-impact'&&e.unitType==='ravager'||['baneling-recover','death'].includes(e.kind)&&e.unitType==='baneling'||e.kind==='skill-heal'&&e.unitType==='queen';
}
