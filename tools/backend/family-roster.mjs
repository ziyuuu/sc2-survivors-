// Canonical family IDs for gameplay, client statistics and standalone servers.
export const ZERG_SIX = /** @type {const} */ (['aberration','devourer','infestor','swarm_host','viper','brood_lord']);
export const PROTOSS_SIX = /** @type {const} */ (['dark_templar','supplicant','reaver','disruptor','tempest','mothership']);
export const EVOLVED_FAMILIES = /** @type {const} */ (['evolution_queen','evolution_xenomorph']);
export const ELITE_FAMILIES_BY_RACE = /** @type {const} */ ({
 terran:['marine','marauder','reaper','hellion','tank','thor','viking','banshee','medivac','science_vessel'],
 zerg:['zergling','baneling','roach','ravager','hydralisk','queen','lurker','mutalisk','corruptor','ultralisk'],
 protoss:['zealot','adept','stalker','sentry','immortal','colossus','high_templar','phoenix','void_ray','carrier'],
});
export const FAMILIES_BY_RACE = /** @type {const} */ ({
 terran:[...ELITE_FAMILIES_BY_RACE.terran,'ghost','widow_mine','cyclone','raven','liberator','battlecruiser'],
 zerg:[...ELITE_FAMILIES_BY_RACE.zerg,...ZERG_SIX],
 protoss:[...ELITE_FAMILIES_BY_RACE.protoss,...PROTOSS_SIX],
});
export const ELITE_IDENTITIES=Object.values(ELITE_FAMILIES_BY_RACE).flat().flatMap(id=>[1,2,3].map(tier=>id+'.'+tier));
