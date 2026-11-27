import type {Entity,VisualEvent} from '../simulation/types';
import type {HeroId} from './heroes';
import type {Race,FamilyId} from './races';
import {UNIT_SPECTACLE} from './unit-spectacle';
import {ELITE_VISUAL_PROFILES} from './elite-visual-profiles';

/** M4 presentation only. These scales never enter collision, range or damage. */
export function modelPresentationScale(unit:Pick<Entity,'visualScale'|'modelKey'|'heroId'|'eliteId'|'flying'|'unitType'>&{mission?:{fleet?:boolean};missionFleet?:boolean;bio?:{scale?:number};doomsday?:{visualScale?:number}}){
 // Original interceptor GLBs already contain their source 0.85 model scale.
 // Old saves carry the former extra 0.2 multiplier; correct only that legacy
 // presentation value without changing the persisted body or combat radius.
 const legacyInterceptor=unit.modelKey==='interceptor'&&unit.visualScale===.2;
 const legacyFleet=unit.modelKey==='hero.yamato_battlecruiser'&&unit.visualScale===.5&&(unit.mission?.fleet||unit.missionFleet);
 const base=(legacyInterceptor||legacyFleet?1:unit.visualScale??1)*(unit.doomsday?.visualScale??1)*(unit.bio?.scale??1);
 // The support carrier uses the smaller Mutalisk family for simulation and asset loading.
 if(unit.modelKey==='overlord')return base*1.55;
 // Fixed caps from 24 Hz samples of every mapped original clip; never resize per frame.
 if(unit.modelKey==='hero.yamato_battlecruiser'||!unit.modelKey&&unit.unitType==='yamato_battlecruiser')return base*1.15*.61742;
 if(unit.unitType==='mothership'&&!unit.heroId&&!unit.eliteId&&(!unit.modelKey||unit.modelKey==='mothership'))return base*.52;
 if(unit.unitType==='battlecruiser'&&!unit.heroId&&!unit.mission?.fleet&&!unit.missionFleet)return base*.82;
 if(unit.modelKey==='hero.hots_leviathan')return base*1.15*.54065;
 if(unit.heroId==='purifier_flagship')return base*1.15;
 if(unit.modelKey==='elite.carrier.1'&&!unit.eliteId&&!unit.heroId)return base*1.15;
 if(unit.heroId)return base*1.25;
 if(!unit.eliteId)return base;
 const profile=ELITE_VISUAL_PROFILES[unit.eliteId];
 return base*(unit.flying?profile.flyingScale:profile.groundScale);
}

/** Encodes only a small original-mesh accent. Enemy tiers keep their own shader path. */
export function modelPresentationAccent(unit:Entity){
 if(unit.heroId==='nova'&&unit.cloaked&&unit.team==='player')return 15;
 if(unit.heroId&&unit.team==='player')return 14;
 if(!unit.eliteId||unit.team!=='player')return 0;
 const variant=Number(unit.eliteId.at(-1));
 if(variant<1||variant>3)return 0;
 const race=unit.race==='zerg'?1:unit.race==='protoss'?2:0;
 return 5+race*3+variant-1;
}

export interface AttackPresentation {asset:string;impact:string;tint:number;size:number;impactSize:number;life:number;neutralize?:boolean}
const HERO_ATTACKS:Record<HeroId,AttackPresentation>={
 raynor:{asset:'fx.flame.1',impact:'fx.flameimpact.0',tint:0xff9b38,size:.62,impactSize:.58,life:.10},
 tychus:{asset:'fx.muzzle.0',impact:'fx.flameimpact.0',tint:0xffb169,size:.43,impactSize:.57,life:.15},
 nova:{asset:'fx.muzzle.1',impact:'fx.impact.0',tint:0x8cdbff,size:.38,impactSize:.5,life:.14},
 swann:{asset:'fx.blast.6',impact:'fx.impact.0',tint:0xffdd96,size:.48,impactSize:.57,life:.17},
 tosh:{asset:'fx.muzzle.0',impact:'fx.blast.3',tint:0xb66cff,size:.43,impactSize:.62,life:.18},
 yamato_battlecruiser:{asset:'fx.blast.6',impact:'fx.blast.3',tint:0xffe4a4,size:.75,impactSize:1.25,life:.2},
 kerrigan:{asset:'fx.muzzle.1',impact:'fx.impact.1',tint:0xd9b8ff,size:.52,impactSize:.68,life:.13},
 zagara:{asset:'fx.bile.0',impact:'fx.bile.4',tint:0xb8eb8b,size:.5,impactSize:.72,life:.22},
 dehaka:{asset:'fx.impact.1',impact:'fx.impact.1',tint:0xd7c59a,size:.52,impactSize:.72,life:.16},
 stukov:{asset:'fx.bile.0',impact:'fx.bile.4',tint:0xc0e08b,size:.48,impactSize:.67,life:.22},
 niadra:{asset:'fx.impact.1',impact:'fx.acid.0',tint:0xb5de87,size:.43,impactSize:.48,life:.15},
 hots_leviathan:{asset:'fx.bile.0',impact:'fx.bile.4',tint:0xc3f3a4,size:.72,impactSize:1.15,life:.24},
 artanis:{asset:'fx.muzzle.1',impact:'fx.impact.0',tint:0xd2efff,size:.54,impactSize:.68,life:.16},
 zeratul:{asset:'fx.muzzle.1',impact:'fx.blast.6',tint:0xa7edff,size:.49,impactSize:.69,life:.18},
 alarak:{asset:'fx.blast.6',impact:'fx.blast.3',tint:0xf082a8,size:.55,impactSize:.71,life:.18},
 fenix:{asset:'fx.muzzle.1',impact:'fx.blast.6',tint:0x8defff,size:.54,impactSize:.82,life:.22},
 vorazun:{asset:'fx.muzzle.1',impact:'fx.impact.0',tint:0x9cb7ea,size:.46,impactSize:.56,life:.15},
 purifier_flagship:{asset:'fx.blast.6',impact:'fx.blast.3',tint:0xfff3bd,size:.78,impactSize:1.3,life:.22},
};
const AIR_SAMPLES:Record<string,AttackPresentation>={
 'hero.yamato_battlecruiser':{asset:'fx.blast.6',impact:'fx.blast.3',tint:0xffe4a4,size:.75,impactSize:1.25,life:.2},
 'hero.hots_leviathan':{asset:'fx.bile.0',impact:'fx.bile.4',tint:0xc3f3a4,size:.72,impactSize:1.15,life:.24},
 'elite.carrier.1':{asset:'fx.muzzle.1',impact:'fx.blast.6',tint:0xfff3bd,size:.78,impactSize:1.3,life:.22},
};
const FAMILY_ATTACKS:Record<FamilyId,AttackPresentation>=Object.fromEntries(Object.entries(UNIT_SPECTACLE).map(([id,p])=>{
 const asset=p.contact==='flame'?'fx.flame.1':p.contact==='acid'?'fx.bile.0':p.contact==='claw'?'fx.impact.1':p.contact==='gun'||p.contact==='shell'?'fx.muzzle.0':'fx.muzzle.1';
 const impact=p.contact==='flame'?'fx.flameimpact.0':p.contact==='acid'?'fx.bile.4':p.contact==='claw'?'fx.blood.0':p.contact==='shell'?'fx.blast.3':'fx.impact.0';
 return [id,{asset,impact,tint:p.color,size:p.size*2.2,impactSize:p.size*2.8,life:.14}];
})) as Record<FamilyId,AttackPresentation>;
export const heroPresentation=(id:HeroId):AttackPresentation=>HERO_ATTACKS[id];
/** Skills keep the real cast timing while giving restoration, control and blast cores their own palette. */
export function heroSkillPresentation(id:HeroId):AttackPresentation{
 const base=HERO_ATTACKS[id];
 // Preserve the original glow silhouette, remove its yellow before cyan tinting.
 if(id==='raynor')return {...base,asset:'fx.flame.1',impact:'fx.blast.6',tint:0xffda92,size:.9,impactSize:.85,life:.16,neutralize:true};
 if(id==='swann')return {...base,asset:'fx.muzzle.0',impact:'fx.impact.0',tint:0x8dffab,impactSize:.58};
 if(id==='niadra')return {...base,asset:'fx.bile.4',impact:'fx.bile.4',tint:0x98e9a0,impactSize:.64};
 if(id==='artanis')return {...base,impact:'fx.muzzle.1',tint:0xa6e5ff,impactSize:.72};
 if(id==='vorazun')return {...base,impact:'fx.muzzle.1',tint:0xb2a8ed,impactSize:.8};
 if(id==='tychus')return {...base,asset:'fx.flame.0',impact:'fx.flameimpact.0',size:.62,impactSize:.95};
 if(id==='tosh')return {...base,impact:'fx.blast.6',tint:0xd4a8ff,impactSize:.85};
 return {...base,size:base.size*1.25,impactSize:base.impactSize*1.35};
}
const RACE_ATTACKS:Record<Race,AttackPresentation>={
 terran:{asset:'fx.muzzle.0',impact:'fx.impact.0',tint:0xffdba5,size:.35,impactSize:.48,life:.13},
 zerg:{asset:'fx.impact.1',impact:'fx.acid.0',tint:0xc6e68f,size:.38,impactSize:.52,life:.16},
 protoss:{asset:'fx.muzzle.1',impact:'fx.blast.6',tint:0xb4d9ff,size:.39,impactSize:.55,life:.17},
};
function eliteTint(race:Race,variant:number){return race==='terran'?[0xffecc0,0xffa24c,0x9dccf8][variant-1]:race==='zerg'?[0xe6e5a4,0xffca72,0x78ceb8][variant-1]:[0xe1edff,0x9ecfff,0x9d9bdc][variant-1];}
export function attackPresentation(event:VisualEvent):AttackPresentation|null {
 if(event.heroId)return HERO_ATTACKS[event.heroId];
 if(event.modelKey&&AIR_SAMPLES[event.modelKey]&&(!event.eliteId||event.modelKey!=='elite.carrier.1'))return AIR_SAMPLES[event.modelKey];
 if(!event.eliteId)return FAMILY_ATTACKS[event.unitType as FamilyId]??null;
 const source=FAMILY_ATTACKS[event.unitType as FamilyId]??RACE_ATTACKS[event.race??'terran'];
 const variant=Number(event.eliteId.at(-1));return {...source,tint:eliteTint(event.race??'terran',variant),size:source.size*[1.2,1.4,1.25][variant-1],impactSize:source.impactSize*[1,1.25,1.15][variant-1]};
}
