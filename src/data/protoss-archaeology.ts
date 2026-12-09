import contract from '../../docs/project/protoss-archaeology-contract-20261128.json';
/** Simulation seconds between lifting the stone fist and delivering a legal blow. */
export const STONE_GUARDIAN_WINDUP=.24;
export type ArcShort='W01'|'W02'|'W03'|'W04'|'W05'|'W06'|'W07'|'W08'|'W09'|'G01'|'G02'|'G03'|'G04'|'G05'|'G06'|'G07'|'G08'|'G09'|'B01'|'B02'|'B03'|'B04'|'B05'|'B06'|'B07'|'B08'|'B09'|'P01'|'P02'|'P03'|'P04'|'P05'|'P06'|'N01'|'N02'|'N03'|'N04'|'N05'|'N06'|'N07'|'N08'|'N09'|'O01'|'O02'|'O03';
export type ArcId=`ARC-${ArcShort}`;
const qualities={W:'white',G:'green',B:'blue',P:'purple',N:'purple',O:'orange'} as const;
const text:Record<ArcShort,string>={
 "W01": "武器伤害提高 {weaponPct}%。",
 "W02": "护甲和护盾护甲各提高 {armor} 点。",
 "W03": "攻速提高 {hastePct}%，远程射程增加 {range} 格，原有武器溅射半径扩大 {areaPct}%。",
 "W04": "每轮主武器首次打中目标，追加该轮武器威力 {truePct}% 的真实伤害。",
 "W05": "最大护盾提高 {shieldPct}%。",
 "W06": "每 {cd} 秒在队心写下持续 {life} 秒的准星。队员经过后，下一轮武器伤害提高 {shotPct}%。",
 "W07": "近战第一次击中满血或满盾的敌人时，忽略其 {penetrationPct}% 剩余护甲。",
 "W08": "被敌人打碎护盾后存活，{delay} 秒后恢复 {shieldPct}% 最大盾。每 {cd} 秒一次。",
 "W09": "敌人施加的减速时间缩短 {slowDurationCutPct}%。",
 "G01": "追猎者全队换装龙骑兵。连续两炮打中同一个敌人，第二炮会在 0.25 秒后引发一次 25% 威力的内爆。",
 "G02": "狂热者全队换装石像守卫。双眼交叉扫地，可扫中两名侧敌，各受 40% 伤害。对空聚焦一靶，造成 70% 伤害。每第三次贴身出手改用重拳，震波波及 {shockRadius} 格。",
 "G03": "远程武器停火 {idle} 秒后装好一枚强弹，下一轮伤害提高 {shotPct}%。",
 "G04": "每 {cd} 秒在阵前立下持续 {life} 秒的横文。阵内地敌减速 {slowPct}%，精英减速减半。",
 "G05": "哨兵全队换装激励者。时空束连向 6 格内刚刚开过火的友军，让其攻速提高 {hastePct}%。每 0.25 秒寻找最近一秒内出手的队友。",
 "G06": "阵前金字削去阵内敌人 {shredPct}% 双甲。有球阵时改为扩宽主环 {extension} 格。",
 "G07": "近战斩杀后向附近地敌投出回旋刃，去程造成 {outPct}% 武器伤害，回程造成 {backPct}%。",
 "G08": "凤凰全队换装侦察机。机炮对地后备好两枚截击弹，飞敌进入射程即可转向齐射。消耗后须再对地开火，且距上次截击至少 4 秒。",
 "G09": "小队 {quiet} 秒未受伤后，每秒为伤势最重的队员恢复 {healPct}% 最大生命。",
 "B01": "两名Ⅴ衔隐刀可合成红球。红阵削去 {shredPct}% 双甲，每秒造成 {truePerTick} 点基础真实伤害。",
 "B02": "不朽者全队换装麦加利斯。切割束分三段灼穿双甲，使其降低 {cutPct}%，每次切中刷新 {cutLife} 秒。",
 "B03": "每支古兵队的编制减少 {cutSeats} 席，保留资深队员，按编制强化剩余成员的生命、护盾与威力。",
 "B04": "可对空的远程武器优先拦截飞敌，无空敌时可打地面精英或首领。拦截轮威力提高 {shotPct}%，冷却 {cd} 秒。",
 "B05": "每队保留最高衔阵亡者的铭牌。下一名同族补员获得持续 {life} 秒的 {shieldPct}% 临时盾，首击按亡者每级军衔增伤 {perFallenRankPct}%。",
 "B06": "每 {cd} 秒在阵前刻下三字，依次蓄能并在终字打出 {blast} 点爆发。",
 "B07": "死徒全队换装升格者。灵能球击中两名不同敌人，或心灵爆裂命中孤立强敌，施法者回能 5 点。每次施法只回流一次。",
 "B08": "巨像全队换装天罚行者。头炮蓄力 {charge} 秒，重击地面强敌。炮弹炸开时，落点 {innerRadius} 格内的其他地敌承受 {innerPct}% 炮伤，再往外至 {outerRadius} 格承受 {outerPct}%。重甲加成只用于直击。友军抢杀原靶时，可保留最多 0.30 秒蓄力，1.5 秒内续接一次。",
 "B09": "每 {rounds} 个主轮按古兵的空编制发出碎片，每片为 {perShardPct}% 武器威力，对同靶后续碎片衰减。",
 "P01": "被命中时有 {chancePct}% 概率吸收 {absorbPct}% 入射伤害，并按吸收量的 {reflectPct}% 反射。冷却 {icd} 秒。",
 "P02": "近战出手时有 {chancePct}% 概率灵体化 {life} 秒，期间有 {dodgePct}% 概率避开可闪避的直击。",
 "P03": "远程主轮有 {chancePct}% 概率发出 {widthFactor} 倍宽的灵能弹，造成 {damageFactor} 倍伤害。",
 "P04": "远程主轮就绪后贯穿主靶后方最多 {extraTargets} 名敌人，各受 {secondaryPct}% 威力。冷却 {cd} 秒，拾取校准可立即就绪。",
 "P05": "球阵向来路续写 {length} 格副文。副文同样削甲，多停留 {after} 秒。",
 "P06": "本队损失相当于总盾量 {heatPct}% 的原生盾后，下一轮在靶后喷出 {coneDamagePct}% 威力的熔光。",
 "N01": "一红一蓝合成一只紫球，保留蓝弧与厚盾。双环削去 {shredPct}% 双甲，内环真实伤害为外环的 {innerFactor} 倍。",
 "N02": "一艘旧日航母随队，放出四架截击机。每 {cd} 秒双束扫地，每靶最多 {beamTotal} 点伤害。",
 "N03": "首次领取，每支古兵队减少一席。威力、生命和护盾随编制提高：四人加 {fourPct}%，三人加 {threePct}%，两人加 {twoPct}%，独席加 {soloPct}%。独席额外晋升一衔。再次领取只提高加成。",
 "N04": "首个地敌越过中线时闭门一次，造成 {impact} 点伤害，普通地敌停驻 {stop} 秒。",
 "N05": "三枚阵字在原地依次轰击中心，每束造成 {perBeam} 点范围伤害。",
 "N06": "队心向后写下回廊。阵内友军每秒恢复 {shieldPct}% 原生盾，敌人在阵内出手的伤害降低 {outCutPct}%。",
 "N07": "每支古兵队由军衔最高的一人执掌冠器，同衔者以入队先后决定。冠器达到 {signaturePct}% 标准效能。",
 "N08": "最后一名古兵承受致死打击时锁住一血，封武器 {seal} 秒，期间免受敌伤，解封恢复 {shieldPct}% 盾。每队每战一次。",
 "N09": "四字刻满后，沿落笔朝向切出 {trueLine} 点真实伤害。持有归古曜升时提前一拍。",
 "O01": "获得一座随队浮堡。光环范围 {auraRadius} 格，双甲增加 {armor}，回盾提速 {regenPct}%，武器增强 {weaponPct}%，主炮造成 {heavy} 点伤害。",
 "O02": "额外召来一名本族英雄。血盾与威力提高 {statPct}%，范围招式扩大 {areaPct}%，近旁友军受到 {auraPct}% 光环强化。",
 "O03": "古兵威力提高 {ancientOffPct}%，血盾提高 {ancientDefensePct}%。奇点先聚拢再推开护卫，造成 {burst} 点爆发。"
};
const upgradedWeapons:Partial<Record<ArcShort,string>>={
 G01:'相位炮威力提高 {weaponPct}%，护盾提高 {shieldPct}%。',
 G02:'武器增强 {weaponPct}%。',
 G08:'机炮增强 {groundPct}%，导弹增强 {airPct}%。',
 B02:'武器增强 {weaponPct}%。',
 B07:'球伤提高 {orbPct}%，心爆提高 {blastPct}%。',
 B08:'重炮威力提高 {heavyPct}%。',
};
export const ARC_CARDS=contract.cards.map(row=>{
 const id=row.id as ArcId,short=id.slice(4) as ArcShort,grade=short[0] as keyof typeof qualities;
 const params=Object.fromEntries(Object.entries(row.params).filter((x):x is [string,number|number[]]=>x[1]!==undefined));
 const tiers=[0,1,2].map(i=>(text[short]+(i>0?upgradedWeapons[short]??'':'')).replace(/\{(\w+)\}/g,(_,k)=>String(Array.isArray(params[k])?params[k][i]:params[k])));
 const requires:ArcId|undefined=short==='P05'||short==='N01'?'ARC-B01':undefined;
 const clock=grade==='O'?'本卡每局限领一张。领取后有效交战满120秒和240秒时自动成熟。':'';
 const crownList=short==='N07'?contract.forms.map(f=>f.name+'　'+f.crown).join('\n'):'';
 const detail=[requires?'需先取得红球契约。':'',...tiers.map((t,i)=>['Ⅰ','Ⅱ','Ⅲ'][i]+'　'+t),clock,crownList].filter(Boolean).join('\n');
 return {id,short,name:row.name,branch:'protoss-archaeology' as const,params,brief:tiers[0],tiers,detail,clock,requires,quality:qualities[grade],price:contract.progress.prices[grade],maxRank:grade==='O'?1:3,purchase:grade==='O'?'orange':grade==='N'?'node':grade==='W'?'white-rank':'rank'};
});
export type ArcCard=typeof ARC_CARDS[number];
export const ARC_BY_ID=Object.fromEntries(ARC_CARDS.map(c=>[c.id,c])) as Record<ArcId,typeof ARC_CARDS[number]>;
export const isArcId=(id:unknown):id is ArcId=>typeof id==='string'&&Object.hasOwn(ARC_BY_ID,id);
export const ARC_FORMS=contract.forms;
export const ARC_GLYPHS=contract.glyphs;
export function arcParam(id:ArcShort,rank:number,key:string){const p=ARC_BY_ID[`ARC-${id}`].params[key];return rank>0?(Array.isArray(p)?p[Math.min(3,rank)-1]:p)??0:0;}
export const WRATHWALKER_SPLASH=[
 {radius:arcParam('B08',1,'innerRadius'),fraction:arcParam('B08',1,'innerPct')/100},
 {radius:arcParam('B08',1,'outerRadius'),fraction:arcParam('B08',1,'outerPct')/100},
];
