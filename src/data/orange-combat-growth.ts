/** Only these four branches use this clock. Other orange branches own their established clocks. */
export const ORANGE_COMBAT_GROWTH={
 O01:{label:'新发救援盾持续时间',unit:'秒',values:[12,13,14]},
 O02:{label:'每发开路炮基础伤害',unit:'',values:[70,77,84]},
 O03:{label:'要塞常规炮基础伤害',unit:'',values:[90,99,108]},
 'M-O01':{label:'驾驶员装甲盾占最大生命',unit:'%',values:[.25,.275,.30]},
 'M-O02':{label:'新阵亡高达返场等待',unit:'秒',values:[60,55,50]},
 'M-O03':{label:'堡垒基础生命倍率',unit:'倍',values:[2.5,2.625,2.75]},
 'BIO-O01':{label:'英雄的生化生命增量倍率',unit:'倍',values:[1.75,1.82,1.90]},
 'BIO-O02':{label:'刀锋意志攻击加成（随从取半）',unit:'%',values:[.75,.78,.80]},
 'BIO-O03':{label:'席位成员的军衔生命增量倍率',unit:'倍',values:[1.50,1.55,1.60]},
 'ZSW-O01':{label:'单体复生时恢复最大生命',unit:'%',values:[.50,.55,.60]},
 'ZSW-O02':{label:'第六队新补员的工时倍率',unit:'倍',values:[1,.95,.90]},
 'ZSW-O03':{label:'孢子传播额外概率',unit:'个百分点',values:[.15,.18,.21]},
} as const;

export type CombatOrangeId=keyof typeof ORANGE_COMBAT_GROWTH;
export type OrangeCombatTicks=Partial<Record<CombatOrangeId,number>>;
export const ORANGE_TIER_TICKS=120*60;
export const ORANGE_MAX_TICKS=2*ORANGE_TIER_TICKS;
export function isCombatOrange(id:string|undefined):id is CombatOrangeId{
 return id!==undefined&&Object.hasOwn(ORANGE_COMBAT_GROWTH,id);
}
export function combatOrangeTier(ticks=0):1|2|3{
 return ticks>=ORANGE_MAX_TICKS?3:ticks>=ORANGE_TIER_TICKS?2:1;
}
export function combatOrangeValue(build:{orangeCombatTicks?:OrangeCombatTicks}|undefined,id:CombatOrangeId){
 return ORANGE_COMBAT_GROWTH[id].values[combatOrangeTier(build?.orangeCombatTicks?.[id])-1];
}
