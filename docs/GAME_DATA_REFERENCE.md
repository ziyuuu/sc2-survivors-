# 当前游戏数据参考 · 三族18关

本文件由 `npm run docs:data` 从运行配置生成；请修改源码后重新生成。设计规则见 [DESIGN.md](DESIGN.md)，验证状态见 [QA.md](QA.md)。表格是配置参考，不代表全部内容已经通过人工视觉、操作或平衡验收。逐实体最终值还包括培养、科技、天赋、强化与临时状态。

## 规则与来源边界

| 规则 | 用途 | 普通家族／身体 | 英雄身份 | 战役 |
| --- | --- | --- | --- | --- |
| mvp-1.0 | 当前唯一可玩规则 | 5 家族 × 5 基础名额；A16至7名额，跳虫每名额两身体，S14培养至7级 | 3 | three-races-18：18关 |

三族目录各 16 个普通家族，共 48 个；模式、英雄与截击机不另计普通家族。

除科技球外的普通单位使用固定 SC2 5.0.15 导出版本，修订 fbbd6429b1eb6978c78a092dc68ba09029d03171。层序：core → liberty → swarm → void → voidmulti → balancemulti。时钟：Normal XML duration / 1.4; rates * 1.4。已核对导出 XML，未声称与另一安装客户端版本等价。

科技球独立使用 Liberty campaign + LibertyStory production; no StarCoop modifiers，版本 5.0.16.97563，buildConfig 5bc8dcc1fade3a320c12936586b7c0ed；不将战役字段伪称为 5.0.15 多人数据，也不叠加合作指挥官强化。

| 科技球来源文件 | SHA-256 |
| --- | --- |
| .cache/sc2-campaign-data/liberty-unitdata.xml | 52026354da439891b67b4767f3caa7adb21088382aa61f167ac30f692574b963 |
| .cache/sc2-campaign-data/liberty-abildata.xml | 4c4020f5bbd1bd02cc88df5be7946e045626869967fd120631fd04032471f746 |
| .cache/sc2-campaign-data/liberty-effectdata.xml | 6e0739ef81bf313f0bbe42d6d1b8b029a45753ad4892cf39fbeb2fc6442159f4 |
| .cache/sc2-campaign-data/libertystory-abildata.xml | 0241cbd3ad314be4b59e4415b710bef70444cf4a16647d7338e5cc850bc32814 |

原模型来源的 CASC 版本为 5.0.16.97563；素材版本不改变上述战斗配置来源。英雄数值、精英能力、建筑报价、天赋、卡牌和战役是本作设计／实验参数。

## 玩家战斗统一适配

普通和精英玩家战斗单位及其适用子体的武器及附加伤害、最大生命、原生护盾、移速、生命/护盾护甲乘 1.15，攻击周期除以该因子。工人、建筑、载体和技能/治疗不乘。P3已批准的18名英雄使用下列独立显式机体，普攻和机体不再重复乘该因子或旧1.15普攻适配；旗舰子机使用独立250/.4秒机枪。下方普通来源表未包含这项适配；实际实体以派生值为准。

跳虫每名额为一对，共享军衔及精英身份，两身体独立战斗。缺员900固定步后存活者裂变；死亡、培养及换兵按配对账计算。虫后距落地载体6以内注卵，每只45秒冷却、同舱一次、最多两个一级普通名额、零付款、先扣除预付款占位。

### 2026-10-29 已批准的虫族与接敌适配

己方永久普通／精英毒爆基础生产 20 秒、基础移速 4.2，爆炸后休眠 1.5 秒；新订单使用新配方，已付订单不追溯。跳虫只在承受敌方毒爆爆炸时减伤 40%，其他伤害保持。己方普通／精英潜伏者地上使用同款地刺、60%伤害；潜伏后可按正常移速 70% 移动。来源表仍是原版资料。

接敌冲锋按当前地面武器射程不超过 4、来源半径至少 0.5 筛选中大型单位，毒爆单独纳入。一般冲锋 6 秒CD、1.6倍移速、最长1秒或4格；毒爆4秒CD、1.8倍、最长0.8秒或4格。仅穿敌我单位，地形／建筑保持阻挡，无额外伤害。已研究的狂热者沿用专用冲锋与冷却。

## 48 个正式普通家族

以下为一级基础身体和默认主武器。虫族六个新家族使用 R2 本作数值，不重复乘普通玩家适配倍率。雷神、虫后等多武器、变形与范围模式另见后表；科技球及医疗艇没有普通攻击，航母伤害由所属截击机结算。菌毯修正、护盾和恢复不合并成生命。

### 人族

| ID | 兵种 | HP／护盾 | 生命护甲 | 移速 | 单发 × 发数 | 周期秒 | 射程 | 默认目标 | 属性 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| marine | 陆战队员 | 45／0 | 0 | 3.15 | 6 × 1 | 0.6149 | 5 | both | Light、Biological |
| marauder | 劫掠者 | 125／0 | 1 | 3.15 | 10 × 1 | 1.0714 | 6 | ground | Armored、Biological |
| reaper | 死神 | 60／0 | 0 | 5.25 | 6 × 2 | 0.7857 | 5 | ground | Light、Biological |
| hellion | 恶火 | 90／0 | 0 | 5.95 | 8 × 1 | 1.7857 | 5 | ground | Light、Mechanical |
| tank | 攻城坦克 | 175／0 | 1 | 3.15 | 15 × 1 | 0.7429 | 7 | ground | Armored、Mechanical |
| thor | 雷神 | 400／0 | 1 | 2.625 | 30 × 2 | 0.9143 | 7 | ground | Armored、Mechanical、Massive |
| viking | 维京 | 135／0 | 0 | 3.85 | 10 × 2 | 1.4286 | 9 | air | Armored、Mechanical |
| banshee | 女妖 | 140／0 | 0 | 3.85 | 12 × 2 | 0.8929 | 6 | ground | Light、Mechanical |
| medivac | 医疗运输机 | 150／0 | 1 | 3.5 | 0 × 0 | 0.7143 | 0 | none | Armored、Mechanical |
| science_vessel | 科技球 | 200／0 | 1 | 2.8 | 0 × 0 | 1 | 0 | none | Light、Mechanical |
| ghost | 幽灵 | 125／0 | 0 | 3.9375 | 10 × 1 | 1.0714 | 6 | both | Biological、Psionic、Light |
| widow_mine | 寡妇雷 | 90／0 | 0 | 3.9375 | 125 × 1 | 28.5714 | 5 | both | Light、Mechanical |
| cyclone | 飓风 | 120／0 | 1 | 4.725 | 18 × 1 | 0.7143 | 5 | both | Armored、Mechanical |
| raven | 渡鸦 | 140／0 | 1 | 4.1289 | 0 × 0 | 1 | 0 | none | Light、Mechanical |
| liberator | 解放者 | 180／0 | 0 | 4.725 | 5 × 2 | 1.2857 | 5 | air | Armored、Mechanical |
| battlecruiser | 战列巡洋舰 | 550／0 | 3 | 2.625 | 8 × 1 | 0.1607 | 6 | ground | Armored、Mechanical、Massive |

### 虫族

| ID | 兵种 | HP／护盾 | 生命护甲 | 移速 | 单发 × 发数 | 周期秒 | 射程 | 默认目标 | 属性 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| zergling | 跳虫 | 35／0 | 0 | 4.1343 | 5 × 1 | 0.4971 | 0.1 | ground | Light、Biological |
| baneling | 爆虫 | 30／0 | 0 | 3.5 | 16 × 1 | 0.595 | 0.25 | ground | Biological |
| roach | 蟑螂 | 145／0 | 1 | 3.15 | 16 × 1 | 1.4286 | 4 | ground | Armored、Biological |
| ravager | 破坏者 | 120／0 | 1 | 3.85 | 16 × 1 | 1.1429 | 6 | ground | Biological |
| hydralisk | 刺蛇 | 90／0 | 0 | 3.15 | 12 × 1 | 0.5893 | 5 | both | Light、Biological |
| queen | 虫后 | 175／0 | 1 | 1.3125 | 4 × 2 | 0.7143 | 5 | ground | Biological、Psionic |
| lurker | 潜伏者 | 190／0 | 1 | 4.1343 | 0 × 0 | 1 | 0 | none | Armored、Biological |
| mutalisk | 异龙 | 120／0 | 0 | 5.6 | 9 × 1 | 1.089 | 3 | both | Light、Biological |
| corruptor | 腐化者 | 200／0 | 2 | 4.725 | 14 × 1 | 1.3571 | 6 | air | Armored、Biological |
| ultralisk | 雷兽 | 500／0 | 2 | 4.1343 | 35 × 1 | 0.6143 | 1 | ground | Armored、Biological、Massive |
| aberration | 畸变体 | 320／0 | 2 | 3.15 | 22 × 1 | 1.4 | 1.25 | ground | Biological、Armored、Massive |
| devourer | 吞噬者 | 250／0 | 2 | 3.5 | 24 × 1 | 1.8 | 6 | both | Biological、Armored |
| infestor | 感染虫 | 90／0 | 0 | 3.15 | 8 × 1 | 1.2 | 6 | both | Biological、Armored、Psionic |
| swarm_host | 虫群宿主 | 160／0 | 1 | 3.15 | 0 × 0 | 1 | 0 | none | Biological、Armored |
| viper | 飞蛇 | 150／0 | 1 | 4.1343 | 9 × 1 | 0.75 | 4.5 | both | Biological、Armored、Psionic |
| brood_lord | 巢虫领主 | 225／0 | 1 | 2.2421 | 24 × 1 | 2.5 | 9.5 | ground | Biological、Armored、Massive |

### 神族

| ID | 兵种 | HP／护盾 | 生命护甲 | 移速 | 单发 × 发数 | 周期秒 | 射程 | 默认目标 | 属性 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| zealot | 狂热者 | 100／50 | 1 | 3.15 | 8 × 2 | 0.8571 | 0.1 | ground | Light、Biological |
| adept | 使徒 | 70／70 | 1 | 3.5 | 10 × 1 | 1.6071 | 4 | ground | Light、Biological |
| stalker | 追猎者 | 80／80 | 1 | 4.1343 | 13 × 1 | 1.3357 | 6 | both | Armored、Mechanical |
| sentry | 哨兵 | 40／40 | 1 | 3.5 | 6 × 1 | 0.7143 | 5 | both | Mechanical、Psionic |
| immortal | 不朽者 | 200／100 | 1 | 3.15 | 20 × 1 | 1.1429 | 6 | ground | Armored、Mechanical |
| colossus | 巨像 | 250／100 | 1 | 3.15 | 10 × 2 | 1.0714 | 7 | ground | Armored、Mechanical、Massive |
| high_templar | 高阶圣堂武士 | 40／40 | 0 | 2.8218 | 4 × 1 | 1.2529 | 6 | ground | Light、Biological、Psionic |
| phoenix | 凤凰 | 120／60 | 0 | 5.95 | 5 × 2 | 0.7857 | 5 | air | Light、Mechanical |
| void_ray | 虚空辉光舰 | 150／100 | 0 | 3.85 | 6 × 1 | 0.3571 | 6 | both | Armored、Mechanical |
| carrier | 航母 | 300／150 | 2 | 2.625 | 0 × 0 | 0.3571 | 8 | both | Armored、Mechanical、Massive |
| dark_templar | 黑暗圣堂武士 | 40／80 | 1 | 3.9375 | 45 × 1 | 1.21 | 0.1 | ground | Light、Biological、Psionic |
| supplicant | 塔达林死徒 | 75／125 | 1 | 3.5 | 9 × 1 | 1.2 | 3 | ground | Light、Biological、Psionic |
| reaver | 金甲虫 | 100／80 | 0 | 2.1 | 100 × 1 | 1.4286 | 8 | ground | Armored、Mechanical |
| disruptor | 干扰者 | 100／100 | 1 | 3.15 | 0 × 0 | 1 | 0 | none | Armored、Mechanical |
| tempest | 风暴舰 | 200／100 | 2 | 3.15 | 30 × 1 | 2.3571 | 14 | both | Armored、Mechanical、Massive |
| mothership | 普通母舰 | 350／350 | 2 | 2.625 | 6 × 4 | 1.5786 | 7 | both | Armored、Mechanical、Massive |

玩家死神使用本作适配：每周期两次、每次6伤害；锁定来源仍为2×4。军衔、精英、科技和强化在此基础上分别计算一次。

### 完整生产配方

费用按最终交付的一名身体列出，进化体费用已包含基础体，不再重复收费。完整训练时间为基础体与进化阶段之和；跳虫通常一批双生，单体尾单按单体价格、同一配方时间。新订单锁定实际价格与训练时间，旧订单不追溯改价。

| 家族 | 生产线 | 矿／气（每身体） | 来源完整秒 | 基础秒＋进化秒 | 通常身体／配方 | 基础体 | 本作前置 | 额外关卡条件 | 来源训练项 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 陆战队员 | 兵营 | 50／0 | 17.8571 | 17.8571＋0 | 1 | — | unlock.marine | — | BarracksTrain/Train1 |
| 劫掠者 | 兵营 | 100／25 | 21.4286 | 21.4286＋0 | 1 | — | unlock.marauder | — | BarracksTrain/Train4 |
| 死神 | 兵营 | 50／50 | 32.1429 | 32.1429＋0 | 1 | — | unlock.reaper | — | BarracksTrain/Train2 |
| 恶火 | 重工厂 | 100／0 | 21.4286 | 21.4286＋0 | 1 | — | unlock.hellion | — | FactoryTrain/Train6 |
| 攻城坦克 | 重工厂 | 150／125 | 32.1429 | 32.1429＋0 | 1 | — | unlock.tank | — | FactoryTrain/Train2 |
| 雷神 | 重工厂 | 300／200 | 42.8571 | 42.8571＋0 | 1 | — | unlock.thor | 完成第9关 | FactoryTrain/Train5 |
| 维京 | 星港 | 125／75 | 30 | 30＋0 | 1 | — | unlock.viking | — | StarportTrain/Train5 |
| 女妖 | 星港 | 150／100 | 42.8571 | 42.8571＋0 | 1 | — | unlock.banshee | — | StarportTrain/Train2 |
| 医疗运输机 | 星港 | 100／100 | 30 | 30＋0 | 1 | — | unlock.medivac | — | StarportTrain/Train1 |
| 科技球 | 星港 | 100／200 | 42.8571 | 42.8571＋0 | 1 | — | unlock.science_vessel | — | StarportTrain/Train7 |
| 幽灵 | 兵营 | 150／125 | 28.5714 | 28.5714＋0 | 1 | — | unlock.ghost | — | BarracksTrain/Train3 |
| 寡妇雷 | 重工厂 | 75／25 | 21.4286 | 21.4286＋0 | 1 | — | unlock.widow_mine | — | FactoryTrain/Train25 |
| 飓风 | 重工厂 | 150／100 | 32.1429 | 32.1429＋0 | 1 | — | unlock.cyclone | — | FactoryTrain/Train8 |
| 渡鸦 | 星港 | 100／150 | 34.2857 | 34.2857＋0 | 1 | — | unlock.raven | — | StarportTrain/Train3 |
| 解放者 | 星港 | 150／125 | 42.8571 | 42.8571＋0 | 1 | — | unlock.liberator | — | StarportTrain/Train7 |
| 战列巡洋舰 | 星港 | 400／300 | 64.2857 | 64.2857＋0 | 1 | — | unlock.battlecruiser | 完成第9关 | StarportTrain/Train4 |
| 跳虫 | 基础虫群 | 25／0 | 17.1429 | 17.1429＋0 | 2 | — | unlock.zergling | — | LarvaTrain/Train2 |
| 爆虫 | 基础虫群 | 50／25 | 31.4286 | 17.1429＋14.2857 | 1 | 跳虫 | unlock.baneling | — | MorphToBaneling/1 |
| 蟑螂 | 基础虫群 | 75／25 | 19.2857 | 19.2857＋0 | 1 | — | unlock.roach | — | LarvaTrain/Train10 |
| 破坏者 | 地面进化 | 100／100 | 31.4286 | 19.2857＋12.1429 | 1 | 蟑螂 | unlock.ravager | — | MorphToRavager/1 |
| 刺蛇 | 地面进化 | 100／50 | 23.5714 | 23.5714＋0 | 1 | — | unlock.hydralisk | — | LarvaTrain/Train4 |
| 虫后 | 基础虫群 | 175／0 | 35.7143 | 35.7143＋0 | 1 | — | unlock.queen | — | TrainQueen/Train1 |
| 潜伏者 | 地面进化 | 150／150 | 41.6071 | 23.5714＋18.0357 | 1 | 刺蛇 | unlock.lurker | — | MorphToLurker/1 |
| 异龙 | 飞行虫群 | 100／100 | 23.5714 | 23.5714＋0 | 1 | — | unlock.mutalisk | — | LarvaTrain/Train5 |
| 腐化者 | 飞行虫群 | 150／100 | 28.5714 | 28.5714＋0 | 1 | — | unlock.corruptor | — | LarvaTrain/Train12 |
| 雷兽 | 地面进化 | 275／200 | 39.2857 | 39.2857＋0 | 1 | — | unlock.ultralisk | 完成第9关 | LarvaTrain/Train7 |
| 狂热者 | 传送门 | 100／0 | 27.1429 | 27.1429＋0 | 1 | — | unlock.zealot | — | GatewayTrain/Train1 |
| 使徒 | 传送门 | 100／25 | 30 | 30＋0 | 1 | — | unlock.adept | — | GatewayTrain/Train7 |
| 追猎者 | 传送门 | 125／50 | 27.1429 | 27.1429＋0 | 1 | — | unlock.stalker | — | GatewayTrain/Train2 |
| 哨兵 | 传送门 | 50／100 | 22.8571 | 22.8571＋0 | 1 | — | unlock.sentry | — | GatewayTrain/Train6 |
| 不朽者 | 机械台 | 275／100 | 39.2857 | 39.2857＋0 | 1 | — | unlock.immortal | — | RoboticsFacilityTrain/Train4 |
| 巨像 | 机械台 | 300／200 | 53.5714 | 53.5714＋0 | 1 | — | unlock.colossus | — | RoboticsFacilityTrain/Train3 |
| 高阶圣堂武士 | 传送门 | 50／150 | 39.2857 | 39.2857＋0 | 1 | — | unlock.high_templar | — | GatewayTrain/Train4 |
| 凤凰 | 星门 | 150／100 | 25 | 25＋0 | 1 | — | unlock.phoenix | — | StargateTrain/Train1 |
| 虚空辉光舰 | 星门 | 200／150 | 37.1429 | 37.1429＋0 | 1 | — | unlock.void_ray | — | StargateTrain/Train5 |
| 航母 | 星门 | 350／250 | 64.2857 | 64.2857＋0 | 1 | — | unlock.carrier | 完成第9关 | StargateTrain/Train3 |
| 黑暗圣堂武士 | 传送门 | 125／125 | 39.2857 | 39.2857＋0 | 1 | — | 追猎者或哨兵 | 第6战 | DarkTemplar |
| 塔达林死徒 | 传送门 | 75／0 | 20 | 20＋0 | 1 | — | 使徒 | 第3战 | Supplicant |
| 金甲虫 | 机械台 | 200／100 | 45 | 45＋0 | 1 | — | 不朽者 | 第6战 | Reaver |
| 干扰者 | 机械台 | 150／150 | 35.7143 | 35.7143＋0 | 1 | — | 不朽者 | 第7战 | Disruptor |
| 风暴舰 | 星门 | 250／175 | 42.8571 | 42.8571＋0 | 1 | — | 虚空辉光舰 | 第9战 | Tempest |
| 普通母舰 | 星门 | 400／400 | 80 | 80＋0 | 1 | — | 航母或风暴舰 | 第12战 | Mothership |

科技球使用独立战役配方；旧规则的基础体训练字段保留原值，不能拿爆虫／破坏者的进化阶段时间当作新局完整配方时间。

虫族发展、攻防研究和新训练／补员订单免费。旧订单依据原收据交付或退款。

| R2 家族 | 方向 | 原目录身体矿／气 | 最早解锁窗口 | 最早生产关 | 本作训练秒 | 武器研究每级 |
| --- | --- | --- | --- | --- | --- | --- |
| 畸变体 | 地面进化 | 0／0 | 3 | 4 | 30 | 2 |
| 吞噬者 | 飞行虫群 | 250／150 | 5 | 6 | 40 | 2 |
| 感染虫 | 地面进化 | 100／150 | 5 | 6 | 36 | 1 |
| 虫群宿主 | 地面进化 | 100／75 | 7 | 8 | 42 | 1 |
| 飞蛇 | 飞行虫群 | 100／200 | 7 | 8 | 40 | 1 |
| 巢虫领主 | 飞行虫群 | 300／250 | 9 | 10 | 48 | 2 |

虫群宿主武器研究加在蝗虫，巢虫自身另受每级 0.5 点武器研究。巢虫领主使用独立训练，无需消耗腐化者。

### 护盾、能量与固有恢复

| 家族 | 护盾护甲 | 回盾／秒 | 受击延迟秒 | 初始／最大能量 | 回能／秒 | 固有生命恢复／秒 | 生命恢复延迟秒 | 菌毯移速系数 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 陆战队员 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 劫掠者 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 死神 | 0 | 0 | 0 | 0／0 | 0 | 2.8 | 7.1429 | 1 |
| 恶火 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 攻城坦克 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 雷神 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 维京 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 女妖 | 0 | 0 | 0 | 50／200 | 0.7875 | 0 | 0 | 1 |
| 医疗运输机 | 0 | 0 | 0 | 50／200 | 0.7875 | 0 | 0 | 1 |
| 科技球 | 0 | 0 | 0 | 50／200 | 0.7875 | 0 | 0 | 1 |
| 幽灵 | 0 | 0 | 0 | 75／200 | 0.7875 | 0 | 0 | 1 |
| 寡妇雷 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 飓风 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 渡鸦 | 0 | 0 | 0 | 50／200 | 0.7875 | 0 | 0 | 1 |
| 解放者 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 战列巡洋舰 | 0 | 0 | 0 | 0／0 | 0 | 0 | 0 | 1 |
| 跳虫 | 0 | 0 | 0 | 0／0 | 0 | 0.3828 | 0 | 1.3 |
| 爆虫 | 0 | 0 | 0 | 0／0 | 0 | 0.3828 | 0 | 1.3 |
| 蟑螂 | 0 | 0 | 0 | 0／0 | 0 | 0.3828 | 0 | 1.3 |
| 破坏者 | 0 | 0 | 0 | 0／0 | 0 | 0.3828 | 0 | 1.3 |
| 刺蛇 | 0 | 0 | 0 | 0／0 | 0 | 0.3828 | 0 | 1.3 |
| 虫后 | 0 | 0 | 0 | 25／200 | 0.7875 | 0.3828 | 0 | 2.6665 |
| 潜伏者 | 0 | 0 | 0 | 0／0 | 0 | 0.3828 | 0 | 1.3 |
| 异龙 | 0 | 0 | 0 | 0／0 | 0 | 1.4 | 0 | 1 |
| 腐化者 | 0 | 0 | 0 | 0／0 | 0 | 0.3828 | 0 | 1 |
| 雷兽 | 0 | 0 | 0 | 0／0 | 0 | 0.3828 | 0 | 1.3 |
| 畸变体 | 0 | 0 | 0 | 0／0 | 0 | 0.38 | 0 | 1 |
| 吞噬者 | 0 | 0 | 0 | 0／0 | 0 | 0.38 | 0 | 1 |
| 感染虫 | 0 | 0 | 0 | 0／0 | 0 | 0.38 | 0 | 1 |
| 虫群宿主 | 0 | 0 | 0 | 0／0 | 0 | 0.38 | 0 | 1 |
| 飞蛇 | 0 | 0 | 0 | 0／0 | 0 | 0.38 | 0 | 1 |
| 巢虫领主 | 0 | 0 | 0 | 0／0 | 0 | 0.38 | 0 | 1 |
| 狂热者 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 使徒 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 追猎者 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 哨兵 | 0 | 2.8 | 7.1429 | 50／200 | 0.7875 | 0 | 0 | 1 |
| 不朽者 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 巨像 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 高阶圣堂武士 | 0 | 2.8 | 7.1429 | 50／200 | 0.7875 | 0 | 0 | 1 |
| 凤凰 | 0 | 2.8 | 7.1429 | 50／200 | 0.7875 | 0 | 0 | 1 |
| 虚空辉光舰 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 航母 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 黑暗圣堂武士 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 塔达林死徒 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 金甲虫 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 干扰者 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 风暴舰 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |
| 普通母舰 | 0 | 2.8 | 7.1429 | 0／0 | 0 | 0 | 0 | 1 |

虫族默认满足菌毯条件，只将其实际拥有的菌毯效果应用一次。医修按实际恢复的生命耗能：医疗艇对生物全效／机械三分之一；科技球对机械全效／生物三分之一。降低跨类型恢复速率不再额外增加每点生命能耗。

科技球本作适配：{"mechanicalRecoveryMultiplier":1,"biologicalRecoveryMultiplier":0.3333333333333333,"excludeSelf":true,"excludeStructures":true,"passiveDetector":false,"irradiate":false}。主动侦测为三族开局共有能力，不借科技球的战役被动侦测扩大首版能力范围。

### 多武器与变形武器

| 家族／模式 | 原武器ID | 单发 × 发数 | 周期秒 | 最小／最大射程 | 目标 | 属性额外伤害 | 护盾额外伤害 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 死神 | P38ScytheGuassPistol | 4 × 2 | 0.7857 | 0／5 | ground | — | 0 |
| 雷神 | JavelinMissileLaunchers | 6 × 4 | 2.1429 | 0／10 | air | Light＋6 | 0 |
| 雷神 | ThorsHammer | 30 × 2 | 0.9143 | 0／7 | ground | — | 0 |
| 维京 | LanzerTorpedoes | 10 × 2 | 1.4286 | 0／9 | air | Armored＋4 | 0 |
| 女妖 | BacklashRockets | 12 × 2 | 0.8929 | 0／6 | ground | — | 0 |
| 虫后 | AcidSpines | 9 × 1 | 0.7143 | 0／7 | air | — | 0 |
| 虫后 | Talons | 4 × 2 | 0.7143 | 0／3 | ground | — | 0 |
| 虫后 | TalonsMissile | 4 × 2 | 0.7143 | 3／5 | ground | — | 0 |
| 异龙 | GlaiveWurm | 9 × 1 | 1.089 | 0／3 | both | — | 0 |
| 腐化者 | ParasiteSpore | 14 × 1 | 1.3571 | 0／6 | air | Massive＋6 | 0 |
| 雷兽 | KaiserBlades | 35 × 1 | 0.6143 | 0／1 | ground | — | 0 |
| 狂热者 | PsiBlades | 8 × 2 | 0.8571 | 0／0.1 | ground | — | 0 |
| 使徒 | Adept | 10 × 1 | 1.6071 | 0／4 | ground | Light＋12 | 0 |
| 追猎者 | ParticleDisruptors | 13 × 1 | 1.3357 | 0／6 | both | Armored＋5 | 0 |
| 哨兵 | DisruptionBeam | 6 × 1 | 0.7143 | 0／5 | both | — | 4 |
| 不朽者 | PhaseDisruptors | 20 × 1 | 1.1429 | 0／6 | ground | Armored＋30 | 0 |
| 巨像 | ThermalLances | 10 × 2 | 1.0714 | 0／7 | ground | Light＋5 | 0 |
| 高阶圣堂武士 | HighTemplarWeapon | 4 × 1 | 1.2529 | 0／6 | ground | — | 0 |
| 凤凰 | IonCannons | 5 × 2 | 0.7857 | 0／5 | air | Light＋5 | 0 |
| 虚空辉光舰 | VoidRaySwarm | 6 × 1 | 0.3571 | 0／6 | both | Armored＋4 | 0 |
| 航母 | InterceptorLaunch | 0 × 0 | 0.3571 | 0／8 | both | — | 0 |
| 幽灵 | C10CanisterRifle | 10 × 1 | 1.0714 | 0／6 | both | Light＋10 | 0 |
| 寡妇雷 | WidowMineDummy | 125 × 1 | 28.5714 | 0／5 | both | — | 35 |
| 飓风 | TyphoonMissilePod | 18 × 1 | 0.7143 | 0／5 | both | — | 0 |
| 解放者 | LiberatorMissileLaunchers | 5 × 2 | 1.2857 | 0／5 | air | — | 0 |
| 战列巡洋舰 | ATSLaserBattery | 8 × 1 | 0.1607 | 0／6 | ground | — | 0 |
| 战列巡洋舰 | ATALaserBattery | 5 × 1 | 0.1607 | 0／6 | air | — | 0 |
| liberator_ag | LiberatorAGWeapon | 75 × 1 | 1.1429 | 0／10 | ground | — | 0 |
| hellbat | HellionTank | 18 × 1 | 1.4286 | 0／2 | ground | — | 0 |
| viking_assault | TwinGatlingCannon | 12 × 1 | 0.7143 | 0／6 | ground | Mechanical＋8 | 0 |
| lurker_burrowed | LurkerMP | 20 × 1 | 1.4286 | 0／8 | ground | Armored＋10 | 0 |
| thor_high_impact | LanceMissileLaunchers | 25 × 1 | 0.9143 | 0／11 | air | Massive＋10 | 0 |

范围伤害、异龙弹射、潜伏者线形穿刺、巨像双束与虚空基础反甲分别读取 `SOURCE_WEAPON_PATTERNS`。本表不是把每行武器同时对同一目标结算。异龙三跳独立读取9／3／1基值与每级1／0.333／0.111增量；爆虫对建筑读取独立80基值与每级5增量。来源武器表不代替实际结算：普通、精英和英雄按各自执行器使用实时命中、真实飞行或延迟包；已批准的多发、穿透、二次效果与持久化时钟分别执行，不能据此声称完全复刻SC2弹道。坦克旧架炮配置见 `SIEGE`；变形共享身体、生命、能量、培养及武器冷却。

### 来源科技增量

以下武器与特色研究增量来自同一 5.0.15 固定导出。按实际攻击效果选择科技，维京的两种模式均属于航空升级。

| 原伤害效果ID | 本作科技ID | 一级／二级／三级每次升级增量：基础伤害；属性加成 |
| --- | --- | --- |
| GuassRifle | terran.infantry | 1；无／1；无／1；无 |
| P38ScytheGuassPistol | terran.infantry | 1；无／1；无／1；无 |
| PunisherGrenadesU | terran.infantry | 1；Armored＋1／1；Armored＋1／1；Armored＋1 |
| C10CanisterRifle | terran.infantry | 1；Light＋1／1；Light＋1／1；Light＋1 |
| ThorsHammerDamage | terran.vehicle | 3；无／3；无／3；无 |
| JavelinMissileLaunchersDamage | terran.vehicle | 1；Light＋1／1；Light＋1／1；Light＋1 |
| 90mmCannons | terran.vehicle | 2；Armored＋1／2；Armored＋1／2；Armored＋1 |
| CrucioShockCannonBlast | terran.vehicle | 4；Armored＋1／4；Armored＋1／4；Armored＋1 |
| InfernalFlameThrower | terran.vehicle | 1；Light＋1／1；Light＋1／1；Light＋1 |
| HellionTankDamage | terran.vehicle | 2；无／2；无／2；无 |
| LanceMissileLaunchersDamage | terran.vehicle | 3；Massive＋1／3；Massive＋1／3；Massive＋1 |
| BacklashRocketsU | terran.air_weapon | 1；无／1；无／1；无 |
| ATSLaserBatteryU | terran.air_weapon | 1；无／1；无／1；无 |
| ATALaserBatteryU | terran.air_weapon | 1；无／1；无／1；无 |
| LanzerTorpedoesDamage | terran.air_weapon | 1；无／1；无／1；无 |
| TwinGatlingCannons | terran.air_weapon | 1；Mechanical＋1／1；Mechanical＋1／1；Mechanical＋1 |
| LiberatorMissileDamage | terran.air_weapon | 1；无／1；无／1；无 |
| LiberatorAGDamage | terran.air_weapon | 5；无／5；无／5；无 |
| Claws | zerg.melee | 1；无／1；无／1；无 |
| KaiserBladesDamage | zerg.melee | 3；无／3；无／3；无 |
| VolatileBurstU | zerg.melee | 2；无／2；无／2；无 |
| VolatileBurstU2 | zerg.melee | 5；无／5；无／5；无 |
| NeedleSpinesDamage | zerg.missile | 1；无／1；无／1；无 |
| Talons | zerg.missile | 1；无／1；无／1；无 |
| AcidSpines | zerg.missile | 1；无／1；无／1；无 |
| AcidSalivaU | zerg.missile | 2；无／2；无／2；无 |
| TalonsMissileDamage | zerg.missile | 1；无／1；无／1；无 |
| RavagerWeaponDamage | zerg.missile | 2；无／2；无／2；无 |
| LurkerMPDamage | zerg.missile | 2；Armored＋1／2；Armored＋1／2；Armored＋1 |
| GlaiveWurmU1 | zerg.flyer_weapon | 1；无／1；无／1；无 |
| GlaiveWurmU2 | zerg.flyer_weapon | 0.333；无／0.333；无／0.333；无 |
| GlaiveWurmU3 | zerg.flyer_weapon | 0.111；无／0.111；无／0.111；无 |
| ParasiteSporeDamage | zerg.flyer_weapon | 1；Massive＋1／1；Massive＋1／1；Massive＋1 |
| PsiBlades | protoss.ground_weapon | 1；无／1；无／1；无 |
| DisruptionBeamDamage | protoss.ground_weapon | 1；无／1；无／1；无 |
| ParticleDisruptorsU | protoss.ground_weapon | 1；Armored＋1／1；Armored＋1／1；Armored＋1 |
| PhaseDisruptors | protoss.ground_weapon | 2；Armored＋3／2；Armored＋3／2；Armored＋3 |
| ThermalLancesMU | protoss.ground_weapon | 1；Light＋1／1；Light＋1／1；Light＋1 |
| AdeptDamage | protoss.ground_weapon | 1；Light＋1／1；Light＋1／1；Light＋1 |
| HighTemplarWeaponDamage | protoss.ground_weapon | 1；无／1；无／1；无 |
| IonCannonsU | protoss.air_weapon | 1；无／1；无／1；无 |
| InterceptorBeamDamage | protoss.air_weapon | 1；无／1；无／1；无 |
| VoidRaySwarmDamage | protoss.air_weapon | 1；无／1；无／1；无 |

| 特色研究ID | 源UpgradeID | 实际效果字段 |
| --- | --- | --- |
| infernal | HighCapacityBarrels | {"hellionLightBonus":5,"hellbatLightBonus":12} |
| shield | ShieldWall | {"maxHpAdd":10} |
| ling_speed | zerglingmovementspeed | {"speedAdd":2.4444} |
| bane_speed | CentrificalHooks | {"speedAdd":0.63434,"maxHpAdd":5} |
| roach_speed | GlialReconstitution | {"speedAdd":1.0499999999999998} |
| hydra_range | EvolveGroovedSpines | {"rangeAdd":1} |
| lurker_deploy | DiggingClaws | {"burrowSecondsSubtract":1.0714285714285714,"randomDelaySecondsSubtract":0.17857142857142858,"speedAdd":0.42098} |
| charge | Charge | {"speedAdd":1.575} |
| glaives | AdeptPiercingAttack | {"attackSpeedAdd":0.45} |
| colossus_range | ExtendedThermalLance | {"rangeAdd":2} |

速度加值已换算为Faster时钟。潜伏者部署研究只缩短埋入，不能套到钻出；恢复卡分别增强已存在的生命恢复、原生回盾和治疗输出，每个通道只乘一次，不凭空增加恢复能力。

## 普通敌军与独立体验投放 · R2

原混合排程和每累计4只主力搭配4只30%体、1只50%体的计划保留。旧伴随体按普通波来源迁入独立体验队列；救援守军、巢穴增援和特殊敌人维持原身份。

新增体验体血量及护甲采用5%／10%／20%／30%档，旧伴随体保留30%／50%体档。体验体输出统一20%，速度、射程和体积沿用对应原单位；体验体独立节拍，组合以跳虫为主。

| 难度 | 第18关追加正常六者（依照家族表顺序） |
| --- | --- |
| 简单 | 4／3／3／2／2／1 |
| 普通 | 5／4／4／3／3／2 |
| 困难 | 8／6／6／5／5／4 |
| 地狱 | 10／8／8／6／6／5 |

普通／困难／地狱以 p=(关数−1＋关内战斗进度)/18 连续成长，旧军衔与章节属性倍率已合并；军衔只保留机制门槛，无尽固定III级。简单主力保留原战役强度。计划出生时刻与档位随队列固定，跨关不重算，不给存活敌人追溯加血。

| 难度 | 开场→终点 HP倍率 | 伤害倍率 | 攻速倍率 | 跳虫开场→终点HP |
| --- | --- | --- | --- | --- |
| 普通 | 0.385→3.4 | 0.189→3.2 | 1.02→1.45 | 6.93→119 |
| 困难 | 2→13.52 | 1.35→6 | 1.02→1.456 | 36→473.2 |
| 地狱 | 4→31.2 | 2→11.5385 | 1.08→1.625 | 72→1092 |

正常主力及特殊敌人保持原单体奖励，正常六者按各自掉落包走正常结算。体验体不产出奖励、不消耗正常奖励随机数；感染DOT仍可留下限时受控体。全场300敌人封顶，正常主队列及关键对象优先，新增母体与体验队列分别在等待15秒和6秒后可过期。

无尽第1—3轮每轮60秒，4—6轮90秒，7—9轮120秒，10—12轮180秒，之后每3轮增加60秒。以x=轮次−1＋轮内进度连续成长：HP×1.22^x、伤害×1.10^min(x,5)×1.16^max(0,x−5)、攻速×min(1.25,1.025^x)。每3轮一档，主波／精英／首领频率F=1＋0.15×floor((轮次−1)/3)，基础间隔15／30／90秒除以F，简单精英再乘2；进度跨轮承接。单波数量仍按实际分钟前5分钟累计最多增加20%，不再乘F。待出生敌军保存原出生轮号和成长进度。旧档本轮保留60秒及原排程，下一轮切换。

| 无尽轮开场 | 轮长（秒） | 频率倍率 | HP倍率 | 伤害倍率 | 攻速倍率 |
| --- | --- | --- | --- | --- | --- |
| 1 | 60 | 1 | 1 | 1 | 1 |
| 4 | 90 | 1.15 | 1.8158 | 1.331 | 1.0769 |
| 7 | 120 | 1.3 | 3.2973 | 1.8682 | 1.1597 |
| 10 | 180 | 1.45 | 5.9874 | 2.9161 | 1.2489 |
| 13 | 240 | 1.6 | 10.8722 | 4.5517 | 1.25 |
| 16 | 300 | 1.75 | 19.7423 | 7.1047 | 1.25 |
| 19 | 360 | 1.9 | 35.849 | 11.0896 | 1.25 |
| 24 | 420 | 2.05 | 96.8894 | 23.292 | 1.25 |
| 30 | 540 | 2.35 | 319.4737 | 56.7486 | 1.25 |

## 新规则：持续生产和发展行动

每个生产组最多配置两个产出，按顺序交替；开关只影响尚未付款的未来批次。每个组只允许一批在途。人族／神族同类建筑合组，折跃水晶独立合组；虫族每座孵化场独立，拥有基础输出及已付费的地面／天空方向，可保留两个方向，不能重复贡献产能。A16可把每家族身体与预付上限从5升至7，S14可把普通军衔升至7。

首次解锁兵种时，自动追加到一个正在运行、兼容且未排满两个产出的生产组；已有安排、暂停状态、轮换顺序和已付款批次保持。没有合适空位时只解锁、不替换产出；重复解锁或读档不重新排期。付费解锁、建造附赠科技、方向进化和任务科技共用此规则。重型兵种可提前预排，但第10关才允许训练；关间可取消预排，资源不足时保留安排，开工后按原训练配方扣费。

| 生产线ID | 种族 | 名称 | 合法家族 |
| --- | --- | --- | --- |
| barracks | 人族 | 兵营 | 陆战队员、死神、劫掠者、幽灵 |
| factory | 人族 | 重工厂 | 恶火、攻城坦克、雷神、寡妇雷、飓风 |
| starport | 人族 | 星港 | 医疗运输机、科技球、维京、女妖、渡鸦、解放者、战列巡洋舰 |
| zerg.basic | 虫族 | 基础虫群 | 跳虫、爆虫、蟑螂、虫后 |
| zerg.evolution | 虫族 | 地面进化 | 刺蛇、破坏者、畸变体、雷兽、潜伏者、感染虫、虫群宿主、女王近卫、异形 |
| zerg.air | 虫族 | 飞行虫群 | 异龙、腐化者、吞噬者、飞蛇、巢虫领主 |
| gateway | 神族 | 传送门 | 狂热者、使徒、追猎者、哨兵、塔达林死徒、高阶圣堂武士、黑暗圣堂武士 |
| robotics | 神族 | 机械台 | 不朽者、巨像、金甲虫、干扰者 |
| stargate | 神族 | 星门 | 凤凰、虚空辉光舰、航母、风暴舰、普通母舰 |

共 100 种发展定义。每个第1—17关后窗口至多购买一项，研究／建造即时生效，训练只消耗战斗时间。报价不因钱包不足隐藏。默认首个本族方向，允许切换并记忆方向；候选只属于当前方向，前置建筑仅作提示；购买或跳过后进入随机商店。随机折扣原价／85折／7折／5折的概率为50%／30%／15%／5%，与适用天赋折扣相乘后每资源向上取整。

| ID | 种族 | 行动 | 类型 | 价格矿／气 | 等级／设施上限 | 前置 | 最早已完成关卡 | 关联家族 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| barracks | 人族 | 兵营 | facility | 150／0 | 5 | — | 0 | 陆战队员、死神、劫掠者、幽灵 |
| factory | 人族 | 重工厂 | facility | 150／100 | 5 | barracks | 0 | 恶火、攻城坦克、雷神、寡妇雷、飓风 |
| starport | 人族 | 星港 | facility | 150／100 | 5 | factory | 0 | 医疗运输机、科技球、维京、女妖、渡鸦、解放者、战列巡洋舰 |
| hatchery | 虫族 | 孵化场 | facility | 150／0 | 15 | — | 0 | 跳虫、爆虫、蟑螂、虫后 |
| gateway | 神族 | 传送门 | facility | 150／0 | 5 | — | 0 | 狂热者、使徒、追猎者、哨兵、塔达林死徒、高阶圣堂武士、黑暗圣堂武士 |
| robotics | 神族 | 机械台 | facility | 150／100 | 5 | gateway | 0 | 不朽者、巨像、金甲虫、干扰者 |
| stargate | 神族 | 星门 | facility | 150／100 | 5 | gateway | 0 | 凤凰、虚空辉光舰、航母、风暴舰、普通母舰 |
| crystal | 神族 | 折跃水晶 ×2 | facility | 300／0 | 4 | gateway | 0 | 狂热者、使徒 |
| evolve-zerg.evolution | 虫族 | 地面进化 | evolution | 150／100 | 1 | — | 0 | 刺蛇 |
| evolve-zerg.air | 虫族 | 天空进化 | evolution | 100／150 | 1 | — | 0 | 异龙 |
| unlock.marine | 人族 | 解锁陆战队员 | technology | 50／0 | 1 | — | 0 | 陆战队员 |
| unlock.reaper | 人族 | 解锁死神 | technology | 50／50 | 1 | — | 0 | 死神 |
| unlock.marauder | 人族 | 解锁劫掠者 | technology | 100／25 | 1 | — | 0 | 劫掠者 |
| unlock.ghost | 人族 | 解锁幽灵 | technology | 150／125 | 1 | — | 0 | 幽灵 |
| stim | 人族 | 兴奋剂 | technology | 125／75 | 1 | unlock.marine | 0 | 陆战队员 |
| shield | 人族 | 战斗盾 | technology | 125／75 | 1 | unlock.marine | 0 | 陆战队员 |
| system.barracks | 人族 | 兵营攻防系统 | technology | 100／50 | 1 | — | 0 | 陆战队员、死神、劫掠者、幽灵 |
| research.barracks.weapon | 人族 | 兵营武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.barracks | 0 | 陆战队员、死神、劫掠者、幽灵 |
| research.barracks.defense | 人族 | 兵营防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.barracks | 0 | 陆战队员、死神、劫掠者、幽灵 |
| unlock.hellion | 人族 | 解锁恶火 | technology | 100／0 | 1 | — | 0 | 恶火 |
| unlock.tank | 人族 | 解锁攻城坦克 | technology | 150／125 | 1 | — | 0 | 攻城坦克 |
| unlock.thor | 人族 | 解锁雷神 | technology | 300／200 | 1 | — | 0 | 雷神 |
| unlock.widow_mine | 人族 | 解锁寡妇雷 | technology | 75／25 | 1 | — | 0 | 寡妇雷 |
| unlock.cyclone | 人族 | 解锁飓风 | technology | 150／100 | 1 | — | 0 | 飓风 |
| infernal | 人族 | 燃烧强化 | technology | 125／75 | 1 | unlock.hellion | 0 | 恶火 |
| system.factory | 人族 | 重工厂攻防系统 | technology | 100／50 | 1 | — | 0 | 恶火、攻城坦克、雷神、寡妇雷、飓风 |
| research.factory.weapon | 人族 | 重工厂武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.factory | 0 | 恶火、攻城坦克、雷神、寡妇雷、飓风 |
| research.factory.defense | 人族 | 重工厂防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.factory | 0 | 恶火、攻城坦克、雷神、寡妇雷、飓风 |
| unlock.medivac | 人族 | 解锁医疗运输机 | technology | 100／100 | 1 | — | 0 | 医疗运输机 |
| unlock.science_vessel | 人族 | 解锁科技球 | technology | 100／200 | 1 | — | 0 | 科技球 |
| unlock.viking | 人族 | 解锁维京 | technology | 125／75 | 1 | — | 0 | 维京 |
| unlock.banshee | 人族 | 解锁女妖 | technology | 150／100 | 1 | — | 0 | 女妖 |
| unlock.raven | 人族 | 解锁渡鸦 | technology | 100／150 | 1 | — | 0 | 渡鸦 |
| unlock.liberator | 人族 | 解锁解放者 | technology | 150／125 | 1 | — | 0 | 解放者 |
| unlock.battlecruiser | 人族 | 解锁战列巡洋舰 | technology | 400／300 | 1 | — | 0 | 战列巡洋舰 |
| cloak | 人族 | 隐形装置 | technology | 125／75 | 1 | unlock.banshee | 0 | 女妖 |
| support_efficiency | 人族 | 医修效率 | technology | 125／75 | 1 | unlock.science_vessel | 0 | 科技球 |
| system.starport | 人族 | 星港攻防系统 | technology | 100／50 | 1 | — | 0 | 医疗运输机、科技球、维京、女妖、渡鸦、解放者、战列巡洋舰 |
| research.starport.weapon | 人族 | 星港武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.starport | 0 | 医疗运输机、科技球、维京、女妖、渡鸦、解放者、战列巡洋舰 |
| research.starport.defense | 人族 | 星港防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.starport | 0 | 医疗运输机、科技球、维京、女妖、渡鸦、解放者、战列巡洋舰 |
| unlock.zergling | 虫族 | 解锁跳虫 | technology | 50／0 | 1 | — | 0 | 跳虫 |
| unlock.baneling | 虫族 | 解锁爆虫 | technology | 50／25 | 1 | — | 0 | 爆虫 |
| unlock.roach | 虫族 | 解锁蟑螂 | technology | 75／25 | 1 | — | 0 | 蟑螂 |
| unlock.queen | 虫族 | 解锁虫后 | technology | 175／0 | 1 | — | 0 | 虫后 |
| ling_speed | 虫族 | 代谢加速 | technology | 125／75 | 1 | unlock.zergling | 0 | 跳虫 |
| bane_speed | 虫族 | 离心钩 | technology | 125／75 | 1 | unlock.baneling | 0 | 爆虫 |
| roach_speed | 虫族 | 胶质重组 | technology | 125／75 | 1 | unlock.roach | 0 | 蟑螂 |
| system.zerg.basic | 虫族 | 基础虫群攻防系统 | technology | 100／50 | 1 | — | 0 | 跳虫、爆虫、蟑螂、虫后 |
| research.zerg.basic.weapon | 虫族 | 基础虫群武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.zerg.basic | 0 | 跳虫、爆虫、蟑螂、虫后 |
| research.zerg.basic.defense | 虫族 | 基础虫群防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.zerg.basic | 0 | 跳虫、爆虫、蟑螂、虫后 |
| unlock.hydralisk | 虫族 | 解锁刺蛇 | technology | 100／50 | 1 | — | 0 | 刺蛇 |
| unlock.ravager | 虫族 | 解锁破坏者 | technology | 100／100 | 1 | — | 0 | 破坏者 |
| unlock.aberration | 虫族 | 解锁畸变体 | technology | 0／0 | 1 | — | 3 | 畸变体 |
| unlock.ultralisk | 虫族 | 解锁雷兽 | technology | 275／200 | 1 | — | 0 | 雷兽 |
| unlock.lurker | 虫族 | 解锁潜伏者 | technology | 150／150 | 1 | — | 0 | 潜伏者 |
| unlock.infestor | 虫族 | 解锁感染虫 | technology | 100／150 | 1 | — | 5 | 感染虫 |
| unlock.swarm_host | 虫族 | 解锁虫群宿主 | technology | 100／75 | 1 | — | 7 | 虫群宿主 |
| hydra_range | 虫族 | 沟槽脊刺 | technology | 125／75 | 1 | unlock.hydralisk | 0 | 刺蛇 |
| lurker_deploy | 虫族 | 适应爪 | technology | 125／75 | 1 | unlock.lurker | 0 | 潜伏者 |
| system.zerg.evolution | 虫族 | 地面进化攻防系统 | technology | 100／50 | 1 | — | 0 | 刺蛇、破坏者、畸变体、雷兽、潜伏者、感染虫、虫群宿主、女王近卫、异形 |
| research.zerg.evolution.weapon | 虫族 | 地面进化武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.zerg.evolution | 0 | 刺蛇、破坏者、畸变体、雷兽、潜伏者、感染虫、虫群宿主、女王近卫、异形 |
| research.zerg.evolution.defense | 虫族 | 地面进化防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.zerg.evolution | 0 | 刺蛇、破坏者、畸变体、雷兽、潜伏者、感染虫、虫群宿主、女王近卫、异形 |
| unlock.mutalisk | 虫族 | 解锁异龙 | technology | 100／100 | 1 | — | 0 | 异龙 |
| unlock.corruptor | 虫族 | 解锁腐化者 | technology | 150／100 | 1 | — | 0 | 腐化者 |
| unlock.devourer | 虫族 | 解锁吞噬者 | technology | 250／150 | 1 | — | 5 | 吞噬者 |
| unlock.viper | 虫族 | 解锁飞蛇 | technology | 100／200 | 1 | — | 7 | 飞蛇 |
| unlock.brood_lord | 虫族 | 解锁巢虫领主 | technology | 300／250 | 1 | — | 9 | 巢虫领主 |
| system.zerg.air | 虫族 | 飞行虫群攻防系统 | technology | 100／50 | 1 | — | 0 | 异龙、腐化者、吞噬者、飞蛇、巢虫领主 |
| research.zerg.air.weapon | 虫族 | 飞行虫群武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.zerg.air | 0 | 异龙、腐化者、吞噬者、飞蛇、巢虫领主 |
| research.zerg.air.defense | 虫族 | 飞行虫群防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.zerg.air | 0 | 异龙、腐化者、吞噬者、飞蛇、巢虫领主 |
| unlock.zealot | 神族 | 解锁狂热者 | technology | 100／0 | 1 | — | 0 | 狂热者 |
| unlock.adept | 神族 | 解锁使徒 | technology | 100／25 | 1 | — | 0 | 使徒 |
| unlock.stalker | 神族 | 解锁追猎者 | technology | 125／50 | 1 | — | 0 | 追猎者 |
| unlock.sentry | 神族 | 解锁哨兵 | technology | 50／100 | 1 | — | 0 | 哨兵 |
| unlock.supplicant | 神族 | 解锁塔达林死徒 | technology | 75／0 | 1 | — | 2 | 塔达林死徒 |
| unlock.high_templar | 神族 | 解锁高阶圣堂武士 | technology | 50／150 | 1 | — | 0 | 高阶圣堂武士 |
| unlock.dark_templar | 神族 | 解锁黑暗圣堂武士 | technology | 125／125 | 1 | — | 5 | 黑暗圣堂武士 |
| charge | 神族 | 冲锋 | technology | 125／75 | 1 | unlock.zealot | 0 | 狂热者 |
| glaives | 神族 | 共鸣战刃 | technology | 125／75 | 1 | unlock.adept | 0 | 使徒 |
| blink | 神族 | 闪烁 | technology | 125／75 | 1 | unlock.stalker | 0 | 追猎者 |
| storm | 神族 | 灵能风暴 | technology | 125／75 | 1 | unlock.high_templar | 0 | 高阶圣堂武士 |
| system.gateway | 神族 | 传送门攻防系统 | technology | 100／50 | 1 | — | 0 | 狂热者、使徒、追猎者、哨兵、塔达林死徒、高阶圣堂武士、黑暗圣堂武士 |
| research.gateway.weapon | 神族 | 传送门武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.gateway | 0 | 狂热者、使徒、追猎者、哨兵、塔达林死徒、高阶圣堂武士、黑暗圣堂武士 |
| research.gateway.defense | 神族 | 传送门防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.gateway | 0 | 狂热者、使徒、追猎者、哨兵、塔达林死徒、高阶圣堂武士、黑暗圣堂武士 |
| unlock.immortal | 神族 | 解锁不朽者 | technology | 275／100 | 1 | — | 0 | 不朽者 |
| unlock.colossus | 神族 | 解锁巨像 | technology | 300／200 | 1 | — | 0 | 巨像 |
| unlock.reaver | 神族 | 解锁金甲虫 | technology | 200／100 | 1 | — | 5 | 金甲虫 |
| unlock.disruptor | 神族 | 解锁干扰者 | technology | 150／150 | 1 | — | 6 | 干扰者 |
| colossus_range | 神族 | 热能射线 | technology | 125／75 | 1 | unlock.colossus | 0 | 巨像 |
| system.robotics | 神族 | 机械台攻防系统 | technology | 100／50 | 1 | — | 0 | 不朽者、巨像、金甲虫、干扰者 |
| research.robotics.weapon | 神族 | 机械台武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.robotics | 0 | 不朽者、巨像、金甲虫、干扰者 |
| research.robotics.defense | 神族 | 机械台防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.robotics | 0 | 不朽者、巨像、金甲虫、干扰者 |
| unlock.phoenix | 神族 | 解锁凤凰 | technology | 150／100 | 1 | — | 0 | 凤凰 |
| unlock.void_ray | 神族 | 解锁虚空辉光舰 | technology | 200／150 | 1 | — | 0 | 虚空辉光舰 |
| unlock.carrier | 神族 | 解锁航母 | technology | 350／250 | 1 | — | 0 | 航母 |
| unlock.tempest | 神族 | 解锁风暴舰 | technology | 250／175 | 1 | — | 8 | 风暴舰 |
| unlock.mothership | 神族 | 解锁普通母舰 | technology | 400／400 | 1 | — | 11 | 普通母舰 |
| system.stargate | 神族 | 星门攻防系统 | technology | 100／50 | 1 | — | 0 | 凤凰、虚空辉光舰、航母、风暴舰、普通母舰 |
| research.stargate.weapon | 神族 | 星门武器 | research | 125／50 → 200／100 → 275／150 | 3 | system.stargate | 0 | 凤凰、虚空辉光舰、航母、风暴舰、普通母舰 |
| research.stargate.defense | 神族 | 星门防护 | research | 125／50 → 200／100 → 275／150 | 3 | system.stargate | 0 | 凤凰、虚空辉光舰、航母、风暴舰、普通母舰 |

三级常规研究还受统一时点限制：二级须完成第6关，三级须完成第12关。兵种解锁、专属科技与攻防系统全局共享，未来同类设施继承，不使用单设施实验室；同一窗口最多购买一项。雷神、雷兽、航母另须完成第9关。

发展与商店共享递增刷新次数n：max(10, ceil((50＋40n−20×R03)×(1−0.1×R12)))矿。三族每建设窗口一次基础免费刷新；R06每窗口1／2／3次额外免费刷新与商店共享，所有免费刷新均不推进n，购物无限刷新。

额外发展选择与保存恢复会移除已完成、旧等级或失去资格的候选，保留其余卡牌编号和原报价；清理不补抽、不消耗随机数或刷新次数。已缓存的空候选不会自行重抽。

孵化场150／0，最多15座，含开局一座。地面进化每座150／100，需全局蟑螂或虫后已解锁，包含刺蛇资格；天空每座100／150，需全局至少一座已完成地面，包含飞龙资格，第二方向保留已有方向和输出，不送士兵。折跃水晶300／0一对，只需传送门，最多两对／四座；水晶共享狂热者／使徒双输出且沿用原训练配方，传送门保持原列表。

| 生产方向 | 解锁顺序（同级任选，分别购买） |
| --- | --- |
| 兵营 | 陆战队员 → 死神 → 劫掠者／幽灵 |
| 重工厂 | 恶火 → 攻城坦克／寡妇雷 → 雷神／飓风 |
| 星港 | 医疗运输机 → 科技球 → 维京／渡鸦 → 女妖／解放者／战列巡洋舰 |
| 基础虫群 | 跳虫／爆虫 → 蟑螂／虫后 |
| 地面进化 | 刺蛇 → 破坏者／畸变体 → 雷兽／潜伏者／感染虫／虫群宿主 |
| 飞行虫群 | 异龙 → 腐化者／吞噬者 → 飞蛇／巢虫领主 |
| 传送门 | 狂热者 → 使徒 → 追猎者／哨兵／塔达林死徒 → 高阶圣堂武士／黑暗圣堂武士 |
| 机械台 | 不朽者 → 巨像／金甲虫／干扰者 |
| 星门 | 凤凰 → 虚空辉光舰 → 航母／风暴舰 → 普通母舰 |

新家族接收且五个家族槽已满时先冻结模拟，再展示替换。继承等级 = 1＋floor((旧等级−1)／2)，逐存活成员产生记录；每家族身体上限由A16决定为5或7。未出舱、已付款与已投放资产按各自支付账本结清，不能将培养记录重复兑现。

## 新规则：三件付费商品与Build卡组

| 已完成关卡 | 白 | 绿 | 蓝 | 紫 | 橙 |
| --- | --- | --- | --- | --- | --- |
| 1—5 | 45% | 35% | 16% | 4% | 0% |
| 6—11 | 25% | 40% | 27% | 7% | 1% |
| 12—17 | 15% | 35% | 35% | 12% | 3% |

| 效果ID | 名称 | 类别 | 白／绿／蓝／紫／橙（配置值） | 同目标上限（配置值） |
| --- | --- | --- | --- | --- |
| recovery | 恢复增效 | synergy | 0.04／0.06／0.09／0.12／0.16 | 0.4 |
| energy | 能量循环 | synergy | 0.04／0.06／0.09／0.12／0.16 | 0.4 |
| production | 训练周转 | general | 0.03／0.05／0.07／0.1／0.12 | 0.25 |

| 品质 | 全军伤害／攻速 | 全军生命及盾／双护甲 | 每组每品质上限 |
| --- | --- | --- | --- |
| white | 3%／2% | 4%／0.1 | 3 |
| green | 5%／3% | 7.000000000000001%／0.2 | 3 |
| blue | 8%／4% | 10%／0.3 | 3 |
| purple | 12%／6% | 15%／0.5 | 3 |
| orange | 16%／8% | 20%／0.7 | 3 |

百分比卡的配置值0.03表示3%；护甲为固定加值。培养卡绿蓝紫橙将最低两名普通名额提升至II／III／IV／V，按实际所需等级增量定价。第一张须立即有收益；后两张当前阵容／路线、通用协同、其他合法发展权重70／20／10，空池归一化。九套Build分阶段扩大推荐池，不封锁合法卡。

删除固定关卡英雄、紫卡、连续低品质和强制品质补位；保留分阶段基础稀有度。Boss每三关死亡掉一件：80%紫／20%橙，橙替代紫。

每页三件商品均可购买，售罄不补货；R09每窗口1／2次免单，刷新不消耗免单。数值卡白到橙基础价50/0、90/20、150/50、225/90、325/140；培养为完整配方乘实际等级增量；紫精英为配方乘5，橙V级精英为紫价乘3；英雄750/250。四种经济商品支付25矿/25矿/50矿/75矿25气，分别得到100矿/50气/75矿25气/100矿25气。空投白绿蓝1／2／3名额，直接获兵绿蓝紫1／2／3名额（直接价格乘1.5），按路线攻防进度和卡片品质交集开放三档兵种；不解锁生产。原趣味牌为布雷、随机轰炸、弹药变异与战略打击；每族另有4张独有卡（3自动、1主动），见RACE_FUN_CACHE_20260929.md。先抽品质，再趣味池25%/其他75%，空池重新归一化；每族8张。地图掉落无章节额度，普通／经济工蜂／精英触发率2%／8%／40%；R14另产生独立紫／橙击杀掉落，均保存收据。

## 九流派构筑节点

最先达到 3 个有效进度的分支锁为主分支。3／6／9 点各领取一次免费紫节点。第三次紫节点结算后再积 3 点领首张橙卡，此后每新增 3 点，从本支尚未领取的橙卡中再选一张。常规门槛为 12／15／18 点，三种各领一次。按有效交战时间成长的橙卡从各自领取起计时。

## 1.4 人族末日兵器

紫节点最多备 2 次复选。机械主分支新身体／重装工时 ×1.25，巨械专机 ×1.5，已付订单不追溯。

| 卡号 | 类型 | 卡名 | 基础矿／气 | 上限 | 简要 | 详细 | 正式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M-W01 | white-rank | 重型枪械 | 50／0 | 3 | 强化枪弹与对地机炮。 | 陆战队员、死神的直击枪弹、维京对地机炮及雷神对地枪炮伤害 +6%／10%／14%，含相应精英。起手枪兵即可兑现。 | {"damage":[1.06,1.1,1.14]} |
| M-W02 | white-rank | 恶火 | 50／0 | 3 | 扩大恶火喷焰的横向覆盖。 | 恶火车身视觉略大，喷焰横向覆盖 +10%／20%／30%。长线从两边扩宽，扇形扩大开角，仍按真实火面命中。 | {"width":[1.1,1.2,1.3],"scale":[1.1,1.18,1.25]} |
| M-W03 | white-rank | 装填升级 | 50／0 | 3 | 加快机械武器装填。 | 正式机械原生武器攻速 +5%／8%／12%。坦克架炮、雷神开火与两种维京武器可用。 | {"speed":[1.05,1.08,1.12]} |
| M-W04 | white-rank | 预警机改造 | 50／0 | 3 | 提高科技球的修复效率。 | 科技球实际修复速率 +10%／18%／25%。对机械全效、生化三分之一，实际恢复多少就按原规则消耗相应能量。 | {"repair":[1.1,1.18,1.25]} |
| M-W05 | white-rank | 短停点射 | 50／0 | 3 | 行进后停稳，首轮瞄准更快、伤害更高。 | 正式枪炮成员移动满 3 码后停稳，首轮瞄准时间缩短 15%／25%／35%，该轮直击伤害 +6%／9%／12%。再走满距离才能重装。 | {"distance":3,"settleTicks":6,"settleSpeed":0.1,"aim":[0.85,0.75,0.65],"damage":[1.06,1.09,1.12]} |
| M-W06 | white-rank | 防片衬层 | 50／0 | 3 | 间隔抵挡一次爆炸外圈伤害。 | 机械每 4 秒可挡一次爆炸外圈，所受该次溅射降低 15%／25%／35%。爆心直击照常。 | {"damage":[0.85,0.75,0.65],"cooldown":240} |
| M-W07 | white-rank | 快拆炮座 | 50／0 | 3 | 缩短坦克架炮与收炮时间。 | 坦克架起、收炮各缩短 10%／16%／22%。炮塔确实就位后才获得对应模式的射程与火力。 | {"time":[0.9,0.84,0.78]} |
| M-W08 | white-rank | 跟车掩护 | 50／0 | 3 | 前方友车为随行步兵挡住部分直射。 | 敌方来弹方向上，2.5 码内有地面友方机械挡在前方时，随车的枪兵、死神和劫掠者少受 8%／12%／16% 的直射伤害。 | {"range":2.5,"damage":[0.92,0.88,0.84]} |
| M-W09 | white-rank | 备用电池 | 50／0 | 3 | 科技球和医疗机每关补充一次低位能量。 | 每架科技球或医疗运输机每关首次降至 15 能量以下，备用电池恢复 8／14／20 点能量，最高到自身上限。 | {"threshold":15,"energy":[8,14,20]} |
| M-G01 | rank | 穿甲弹 | 90／20 | 3 | 枪弹与对地机炮穿透部分护甲。 | 重型枪械所列原生枪弹忽略目标 15%／25%／35% 护甲。无须持有重型枪械。 | {"penetration":[0.15,0.25,0.35]} |
| M-G02 | rank | 纳米护盾 | 90／20 | 3 | 为机械装上能自行恢复的纳米盾。 | 正式机械获得最大生命 10%／15%／20% 的有限护盾，停止受击 4 秒后每秒回充盾上限的 10%。 | {"capacity":[0.1,0.15,0.2],"delay":240,"regen":0.1} |
| M-G03 | rank | 履带提升 | 90／20 | 3 | 提高机械行进速度。 | 地面机械移速 +10%／15%／20%，飞行机械推进速度 +5%／8%／10%。架起的坦克先收炮再移动。 | {"ground":[1.1,1.15,1.2],"air":[1.05,1.08,1.1]} |
| M-G04 | once | 工程官兵 | 90／20 | 1 | 步兵修理附近受伤的机械。 | 正式生化士兵在 2.5 码内为一台受伤机械缓修，每人每秒补目标最大生命的 1%，每个目标最多 2 人。已机械化的原步兵保留工程资格。 | {"range":2.5,"repair":0.01,"workers":2} |
| M-G05 | once | 抢修拖索 | 90／20 | 1 | 受重创的地面机械撤到友车后方。 | 地面机械降至 35% 生命时，由 4 码内一台健康地面机掩护后撤。伤车沿可达路径退到友车后方，其间最多 2 秒减伤 20%。每台伤车冷却 20 秒。 | {"threshold":0.35,"helperHealth":0.5,"range":4,"damage":0.8,"duration":120,"cooldown":1200} |
| M-G06 | once | 蓝焰恶火 | 90／20 | 1 | 一台恶火改装蓝焰，减速命中的地敌。 | 一辆正式恶火改成蓝焰型。蓝火烧到的地面敌人减速 30%（首领 15%），持续 3 秒。 | {"speed":0.7,"bossSpeed":0.85,"duration":180} |
| M-G07 | once | 车载探照灯 | 90／20 | 1 | 一台地面机械探测附近隐形敌人。 | 一台正式地面机械得到半径 4 码的随车侦测。车开到哪里，就能照出那里的隐形敌人。载机阵亡时这处侦测随之消失，合法替补到队再装灯。 | {"radius":4} |
| M-G08 | once | 回收备件 | 90／20 | 1 | 回收阵亡机械的备件，修复附近伤机。 | 正式机械阵亡留下 1 份备件。小队靠近时，用它给附近一台伤势最重的机械恢复 12% 最大生命。没有伤机时留在原处，每份只能使用一次，临援退场不掉备件。 | {"pickup":2,"range":4,"repair":0.12} |
| M-G09 | once | 斜面装甲 | 90／20 | 1 | 地面机械正面承受的直击伤害降低。 | 地面机械车首前方 100° 内受到的直击降低 15%。敌人绕到侧后即可避开这块装甲。 | {"angle":50,"damage":0.85} |
| M-B01 | once | 纳米护甲 | 150／50 | 1 | 机械生命、护甲提高，机体略缩小。 | 普通机械体型缩小 18%，地面移动占位缩小 8%；巨械保持专属体型，生命 +20%、护甲 +2。换装保留已有伤势。 | {"health":1.2,"armor":2,"scale":0.82,"radius":0.92} |
| M-B02 | once | 威慑火炮 | 150／50 | 1 | 扩大原生范围武器的外圈爆区。 | 原生范围武器的外圈半径 +20%。架坦仍有内、中、外三段，已在外沿的人也会吃到炮火。 | {"radius":1.2} |
| M-B03 | rank | 联发装置 | 150／50 | 3 | 原生攻击后追加较弱的连发。 | 机械原武器每轮 2／3／4 联，原轮全威力，后续每段各取原轮 80%，总预算 180%／260%／340%。雷神双炮等按一整个原轮取数，各段各自命中扣甲。 | {"segments":[1,2,3],"damage":0.8} |
| M-B04 | once | 幽能护甲 | 150／50 | 1 | 缩小地面机械的移动占位。 | 正式地面机械移动占位再缩小 20%，有合法空间时能并排过窄口。全部此类改造合计最低为原移动半径的 70%，保留原可受击范围。 | {"radius":0.8} |
| M-B05 | once | 余弹转火 | 150／50 | 1 | 目标阵亡后，未发弹段可转向新目标。 | 原生多段攻击或连发尚有未射段时，原目标阵亡，剩余段可转给原射界内最近的合法目标。已经发出的弹沿原轨迹。 | {} |
| M-B06 | once | 近防拦截器 | 150／50 | 1 | 机械间隔拦下一枚普通敌方来弹。 | 为 4 码内友军拦下一发普通在途弹，包括蟑螂酸弹、破坏者普通酸弹和刺蛇远程针刺。曳光在弹体当前位置将它击碎，全队共用 6 秒冷却。优先拦能击倒受保护者的一发，其次按预计伤害。技能落点与多击齐射照常结算。 | {"range":4,"cooldown":360} |
| M-B07 | once | 双模维京 | 150／50 | 1 | 一架维京同时使用对空导弹和对地机炮。 | 一架正式维京同时搭载对空导弹与对地机炮，能飞着扫地，也能落地截空。混合敌群中，主路全威力，副路以原周期、55% 威力独立攻击另一层目标。 | {"secondary":0.55,"airRange":9,"groundRange":6} |
| M-B08 | once | 震荡支架 | 150／50 | 1 | 架稳坦克与停稳雷神震慑贴近的地敌。 | 架稳的坦克或停稳 1.5 秒的雷神遇到敌军贴近 2 码，脚下震出一圈冲击。普通地面敌人停步 0.8 秒，首领短暂减速。每台冷却 12 秒。 | {"settleTicks":90,"radius":2,"duration":48,"bossSpeed":0.75,"cooldown":720} |
| M-B09 | once | 护航副塔 | 150／50 | 1 | 一台地面机械加装副塔，攻击侧翼敌人。 | 为一台在队正式地面战斗机械装独立副塔。主炮可持续打首领，副塔每 2 秒向 5 码内一个侧翼目标射出相当于本机一轮 30% 的副炮。载机阵亡后在下一次合法同族补造时接回。 | {"cooldown":120,"range":5,"damage":0.3,"angle":45} |
| M-P01 | rank | 精英装甲 | 225／90 | 3 | 提高机械培养上限和军衔成长收益。 | 正式机械含精英的培养上限总共 +2／+3／+4 级，已获得的军衔生命、主武器增量再提高 20%，只强化一次。超出本体原上限后，每一级先试加原顶级主武器的 8%、生命的 10%。原精英成长以自己的 V 级为基准。 | {"cap":[2,3,4],"rankGain":1.2,"extraDamage":0.08,"extraHealth":0.1} |
| M-P02 | once | 特化火力 | 225／90 | 1 | 原生武器命中有机会击退地敌。 | 机械每个原生攻击轮次 25% 概率击退主目标，普通地面敌人 1.5 码、重型 0.5 码。每目标 3 秒内至多一次，首领保留位置和阶段行动。 | {"chance":0.25,"cooldown":180,"distance":1.5,"heavyDistance":0.5} |
| M-P03 | once | 机械化 | 225／90 | 1 | 步兵机械化，增加护甲并改用机械维修。 | 常驻非英雄生化士兵及其精英换为金属色机体，同一成员、武器、军衔和专长继续服役。获得机械增益资格与 2 点基础装甲，科技球全效修，医疗运输机按机械效率恢复。 | {"armor":2} |
| M-P04 | once | 反击电容 | 225／90 | 1 | 一台武装机用真实战损蓄能，回击并波及邻敌。 | 一台正式武装机械累计实损自身最大生命的 20%，充满一次电容。下一轮主武器有效命中时，电弧先对主目标追加本轮 80% 伤害，再跳向附近最多两个敌人，各取 40%。最多存一发，护盾吸收和维修不充能。 | {"threshold":0.2,"main":0.8,"side":0.4,"targets":2,"radius":4} |
| M-P05 | once | 贯穿炮膛 | 225／90 | 1 | 坦克每第三发架炮贯穿主靶后方。 | 正式坦克架稳后，每第三发主炮在原爆点后方继续贯穿，直到射程末端或地形阻挡。首目标吃一发全额主炮，周围照算原溅射，后方最多三人各吃 60%。同一目标同时落入爆区和贯穿线时取较高的一档，只扣一次。 | {"rounds":3,"targets":3,"damage":0.6,"halfWidth":0.2} |
| M-P06 | once | 子母弹女妖 | 225／90 | 1 | 一架女妖的母弹命中后分裂追击。 | 一架正式女妖保留原生双弹，母弹命中后整轮至多分出三枚各 40% 威力的子弹，优先分打 4 码内不同地敌。余弹最多两枚回击原目标。 | {"targets":3,"returnLimit":2,"damage":0.4,"range":4,"speed":12,"lifetime":120} |
| M-N01 | node | 纳米体系 | 0／0 | 1 | 修理同时护甲加固，并给队员装填纳米弹。 | 纳米护盾／纳米护甲配预警机改造／工程官兵。有效修理提高 15%，为伤机加 2 甲并启动 3 秒纳米盾回充（有盾才充）。伤机或附近一名正式枪手的下一轮弹附上持续伤害，3 秒合计该轮 30%。同源刷新。 复选：下次实际修复后可给两名不同队员装纳米弹。每张最多储备 2 次。 | {"repair":1.15,"armor":2,"duration":180,"range":4,"damage":0.1,"interval":60,"ticks":3} |
| M-N02 | node | 幽能怒火 | 0／0 | 1 | 机械部分伤害转为真伤，并溅射邻敌。 | 纳米护甲／幽能护甲配装填升级／威慑火炮／联发装置。移动占位再减 8% 并遵守总下限。主轮对主目标 10% 转为真伤，给 1.5 码内其他敌人 20% 溅射。原带溅射的武器在同一爆区取较强档。 复选：下一原生轮主目标转真伤比例提高到 20%。每张最多储备 2 次。 | {"radius":0.92,"trueDamage":0.1,"enhancedTrueDamage":0.2,"splash":0.2,"splashRadius":1.5} |
| M-N03 | node | 精英极化 | 0／0 | 1 | 现役机械升 2 级，机械新兵至少 V 级。 | 本次出征现役正式机械单位及机械精英军衔立即 +2（V 级升到 VII 级），各自上限再 +2，之后机械新兵至少 V。达到 X 的机械部队／精英主武器与最大生命 +30% 一次。生化单位仅在「机械化」后参与；英雄不适用。 复选：下一名真实机械补员额外补训 1 级，受上限约束。每张最多储备 2 次。 | {"cap":2,"grant":2,"minRank":5,"threshold":10,"factor":1.3} |
| M-N04 | node | 接敌预热 | 0／0 | 1 | 停稳首射带动附近就绪队员追加齐射。 | 短停点射配重型枪械／装填升级。移动满 3 码后，最多 3 名已预热队员停稳首射时各追加一道 25% 威力的前向齐射。 复选：下一次齐射可多带 1 名就绪队员。每张最多储备 2 次。 | {"range":4,"followers":2,"window":60,"damage":0.25} |
| M-N05 | node | 交叉校射 | 0／0 | 1 | 两名枪手交叉命中，继续穿击后排。 | 重型枪械配穿甲弹。两名相隔至少 1 码的正式枪手在 1 秒内命中同一目标，第二枪继续穿向后面 1 名敌人，威力 45%。同一主目标冷却 4 秒。 复选：下一条穿线可再穿到第 2 名后排。每张最多储备 2 次。 | {"separation":1,"window":60,"damage":0.45,"halfWidth":0.2,"cooldown":240} |
| M-N06 | node | 阵地供弹 | 0／0 | 1 | 机械坚守阵地，间隔从两侧补炮。 | 装填升级配威慑火炮／联发装置。原地连续完成三轮普通攻击，下一轮从两侧补炮，各 25% 原轮威力。移动超过 1.5 码或开始收炮清掉未发的储备。 复选：下次阵地供弹的两侧副炮各升至 40%。每张最多储备 2 次。 | {"rounds":4,"distance":1.5,"offset":1,"radius":1,"damage":0.25,"enhancedDamage":0.4} |
| M-N07 | node | 冷焰校炮 | 0／0 | 1 | 炮击蓝焰减速的敌人，在其后方追加炮击。 | 蓝焰恶火（M-G06）配威慑火炮／护航副塔，且有合法炮手。蓝焰拖住前排，友方炮手下一次命中该慢靶时在它身后补一个 50% 威力的外圈落点，冷却 8 秒。 复选：下次校炮可在慢靶后方再补 1 点。每张最多储备 2 次。 | {"offset":1.5,"turretRadius":1.5,"damage":0.5,"cooldown":480} |
| M-N08 | node | 空地夹击 | 0／0 | 1 | 维京空地配对标记，女妖或副塔追加跟进。 | 双模维京（M-B07）配子母弹女妖（M-P06），或由这架维京配护航副塔及其载机。维京真实对空命中后，用自己的机炮标出一个地面敌人，女妖或载机副塔下一次命中该标记时追加本轮 40% 直击。标记 3 秒，冷却 8 秒。 复选：下次标记可供两个不同正式友军各接一次。每张最多储备 2 次。 | {"duration":180,"damage":0.4,"cooldown":480} |
| M-N09 | node | 共振引信 | 0／0 | 1 | 女妖子弹击中邻近两敌，连成一道爆线。 | 子母弹女妖（M-P06）配穿甲弹／余弹转火。一轮子弹打中两名不同地面敌人且相距不超 4 码，两处着弹点 0.5 秒后连成一道短爆线。线内每个敌人受母弹原轮 45% 伤害，冷却 6 秒。 复选：下次爆线宽度加倍，伤害仍按每目标一次。每张最多储备 2 次。 | {"range":4,"delay":30,"damage":0.45,"width":0.8,"enhancedWidth":1.6,"cooldown":360} |
| M-O01 | orange | 英雄装甲 | 0／0 | 1 | 合格生化英雄驾驶机甲，保留技能并获得装甲盾。 | 生化英雄进入按驾驶员配色的大型机甲，保留自身武器、技能与复活记录，额外获得相当于自身最大生命 25% 的装甲盾，享受本支适用的机械增益。选牌时可查看本局合格英雄，三选一资格可以留到后续关间。 | {"shield":0.25,"scale":1.2} |
| M-O02 | orange | 高达 | 0／0 | 1 | 领牌立即获得一台独立高达，阵亡满 60 秒自动免费返场。 | 直接获得一台独立的蓝白红雷神型高达，满编也可领取。每轮开始时，地面主目标边缘距离不超过 2.5 码则挥光剑，否则发四枚弹幕。光剑在起势方向前方 120°、边缘 2.5 码内对每个合法地面敌人结算一次，以该轮四弹合计预算替换弹幕；挥空不补射。每三轮主攻击接一次重炮，每三炮接一枚小核，远近切换不重置计数。联发为每段 80% 的回斩，不增加循环计数。枪弹和远程首射强化不作用于光剑。主轮、重炮、小核完整循环预算按 50%／30%／20% 分配。停火 3 秒清除未完成蓄势；阵亡后满 60 秒实战时间自动免费返场。 | {"damage":2.2,"health":2.5,"period":60,"rounds":9,"barrage":0.5,"cannon":0.3,"nuke":0.2,"reset":180,"nukeDelay":24,"nukeRadius":2.5,"returnSeconds":60,"scale":2.15,"swordRange":2.5,"swordArc":120,"swordHitPhase":0.4,"swordDuration":0.9} |
| M-O03 | orange | 绝望堡垒 | 0／0 | 1 | 将一辆坦克改成巨械，架稳后轰击正面五列三排。 | 获得一辆 XX 级等效巨型坦克。架稳后按炮口朝向打正面五列三排的 5×3 轰击，由近到远推进。每一横排对同一目标最多结一次，三排合计不超过该轮单目标预算。前方密集时清道，绕侧时要重新转向或收架。阵亡后走坦克专机补造。 | {"damage":2.2,"health":2.5,"rows":3,"columns":5,"spacing":1.8,"radius":0.6,"rowDelay":4,"scale":1.85} |

## 1.4 人族生化协同

| 卡号 | 类型 | 卡名 | 基础矿／气 | 上限 | 简要 | 详细 |
| --- | --- | --- | --- | --- | --- | --- |
| BIO-W01 | white-rank | 协同猎犬 | 50／0 | 3 | 每名陆战队员带一只同军衔跳虫，猎犬阵亡后可复活。 | I　每名陆战队员带 1 只同军衔跳虫；犬生命额外 +0%，攻击额外 +0% II　犬生命 +15%，攻击 +10% III　犬生命 +30%，攻击 +20% 各档均为 1 只，犬死亡后 90 秒复活；不占正式编制。军衔跟宿主，精英技能和装备触发不复制。 |
| BIO-W02 | white-rank | 毒液子弹 | 50／0 | 3 | 原生武器命中令敌人持续中毒，同一目标可叠三层。 | I　每层每秒 3% 稳定武器秒伤 II　每层每秒 4.5% 稳定武器秒伤 III　每层每秒 6% 稳定武器秒伤 本体原生一轮命中添 1 层，持续 4 秒；同一来源对同一目标最多 3 层，满层刷新最早到期层。 |
| BIO-W03 | white-rank | 生化改造 | 50／0 | 3 | 持续回复生命，脱战后回复加倍。 | I　每秒回复 0.25% 最大生命 II　每秒回复 0.45% 最大生命 III　每秒回复 0.65% 最大生命 连续 4 秒未对敌造成或承受敌伤后，回复翻倍；暂停和关间不计时。 |
| BIO-W04 | white-rank | 狂暴针剂 | 50／0 | 3 | 兴奋剂加快射击与移动，代价是更多生命。 | I　原付血 ×1.5，且至少 7.5% 最大生命；兴奋剂攻速／移速 +65% II　原付血 ×1.8，且至少 9% 最大生命；攻速／移速 +75% III　原付血 ×2.2，且至少 11% 最大生命；攻速／移速 +85% 两个扣血计算取较高值；持续沿原 11 秒。血量不足以支付并剩 1 血时不能用；不自动解锁原兴奋剂科技。 |
| BIO-W05 | white-rank | 神经兴奋 | 50／0 | 3 | 持续攻击同一目标时，射击越来越快。 | I　每层攻速 +2%，最多 +8% II　每层 +3%，最多 +12% III　每层 +4%，最多 +16% 持续攻击同一目标，每 2 秒得 1 层，最多 4 层；换靶或停火 3 秒清空。 |
| BIO-W06 | white-rank | 致密肌纤维 | 50／0 | 3 | 提高移动速度，减轻击退。 | I　移动 +5%，击退距离 −10% II　移动 +8%，击退距离 −20% III　移动 +12%，击退距离 −30% 不缩短原有定身、眩晕，也不把不可通过的地形变可通行。 |
| BIO-W07 | white-rank | 视神经强化 | 50／0 | 3 | 延长原生远程武器的射程。 | I　原生远程武器射程 +0.25 码 II　射程 +0.50 码 III　射程 +0.75 码 独立生效。保留武器空地限制，不扩大爆区、毒雾或侦测半径。 |
| BIO-W08 | white-rank | 毒性延展 | 50／0 | 3 | 延长附着毒和黄色毒雾的持续时间。 | I　附着毒时长 +15%；黄色毒雾 +0.5 秒 II　附着毒 +25%；毒雾 +1 秒 III　附着毒 +35%；毒雾 +1.5 秒 适用 W02、G09、P05、B04。传播毒只继承余时，不再重复延长；不延长己方失血或 N04 标记。 |
| BIO-W09 | white-rank | 凝血反应 | 50／0 | 3 | 承受重击后，短时间内减轻后续直接伤害。 | I　触发后直接伤害 −10% II　直接伤害 −15% III　直接伤害 −20% 一次敌伤造成至少 8% 最大生命 实际生命损失且仍存活时触发，持续 3 秒，每人冷却 12 秒；不追溯减免触发那一击。 |
| BIO-G01 | rank | 突变腺体 | 90／20 | 3 | 生化士兵战死时引爆酸液，伤害附近地敌。 | I　死亡爆炸伤害 0.8 倍稳定武器秒伤 II　伤害 1.2 倍稳定武器秒伤 III　伤害 1.6 倍稳定武器秒伤 半径 1.8 码，对地酸性爆炸，使用红色爆虫表现。每次有效死亡一次；整编、退场和变形不触发。 |
| BIO-G02 | rank | 腐蚀步枪 | 90／20 | 3 | 每三轮原生攻击命中，追加一发红色酸弹。 | I　追加酸弹伤害为触发原轮的 30% 原生轮伤害 II　45% 原生轮伤害 III　60% 原生轮伤害 每 3 个实际命中的原生攻击轮追加 1 发红色蟑螂酸弹，沿原武器合法目标层；保留原枪械。酸弹不再次计轮或挂本体毒。 |
| BIO-G03 | rank | 巨像化 | 90／20 | 3 | 陆战队员体型变大，生命与攻击提高。 | I　陆战队员生命 +20%、攻击 +10%；模型 ×1.20 II　生命 +35%、攻击 +18%；模型 ×1.35 III　生命 +50%、攻击 +25%；模型 ×1.50 移动占位与受击半径分别 +10%／15%／20%；原移速、攻速、射程不变。精英保留本人武器与专长。 |
| BIO-G04 | rank | 复眼 | 90／20 | 3 | 延长己方限时扫描。 | I　己方限时扫描持续 +25% II　持续 +50% III　持续 +75% 释放时至少有 1 名正式生化士兵在场即可，不按人数叠加。原 8 秒主动侦测变为 10／12／14 秒；常驻侦测不变。 |
| BIO-G05 | once | 死神永生 | 90／20 | 1 | 每名死神获得共用名额的副体，一方存活可复生另一方。 | 每名正式死神生成 1 个副体；副体生命／普攻为本体的 60%，同军衔 本体与副体共用 1 个正式名额。仅剩一方且继续存活 25 秒，另一方以 50%生命复生；每对复生冷却 60 秒。双方全灭才损失该正式名额。 |
| BIO-G06 | rank | 腐肉回收 | 90／20 | 3 | 击杀留下残质，附近伤员可吸收回血。 | I　一份残质恢复拾取者 2% 最大生命 II　恢复 3% 最大生命 III　恢复 4% 最大生命 本体击杀留下 1 份，团队间隔 1 秒；存在 10 秒，4 码内最近伤员自动吸收，一份只治 1 人。 |
| BIO-G07 | rank | 麻痹毒素 | 90／20 | 3 | 每五轮原生命中使目标减速。 | I　移速 −20% II　移速 −30% III　移速 −40% 每 5 个实际命中的原生攻击轮施加一次，持续 2 秒；Boss／领主减幅减半，同类减速取最强。无需先买毒液或猎犬。 |
| BIO-G08 | rank | 退药缓释 | 90／20 | 3 | 兴奋剂正常结束后，逐步返还部分付血。 | I　返还本次实际兴奋剂付血的 30% II　返还 45% III　返还 60% 兴奋剂正常结束后在 4 秒内逐渐恢复；阵亡、异常中断不结算。免费兴奋剂实际付血为 0，所以不产生返还。 |
| BIO-G09 | rank | 毒囊扩散 | 90／20 | 3 | 命中附加弱毒，感染者死亡时向附近敌人传毒。 | I　自带弱毒每秒 2% 稳定武器秒伤 II　弱毒每秒 3% 稳定武器秒伤 III　弱毒每秒 4% 稳定武器秒伤 本体命中挂一层 4 秒弱毒，同源刷新。被本人毒液感染的敌人死亡时，将最强一份附着毒的 60%威力传给 2.5 码内最多 3 个同层敌人；余时最多 3 秒，传播毒不再次传播。 |
| BIO-B01 | rank | 虫后腺体 | 150／50 | 3 | 击杀有机会孵出小爆虫，扑向地敌自爆。 | I　本体击杀有 12%概率孵化；全队最多 6 只 II　概率 18%；最多 8 只 III　概率 24%；最多 10 只 每名来源触发间隔 1 秒。小爆虫模型 ×0.65、爆区 1.4 码、生命为来源的 20%、爆炸伤害 0.8 倍稳定武器秒伤，存活 8 秒；其击杀不继续孵化。 |
| BIO-B02 | rank | 异虫甲壳 | 150／50 | 3 | 提高护甲，受到直接攻击时反射部分实际失血。 | I　护甲 +25%；反射实际生命损失的 20% II　护甲 +40%；反射 30% III　护甲 +60%；反射 40% 护甲百分比作用于包含装备固定护甲的底数。反射为真实伤害，返给有效攻击来源；只认敌方直接攻击，不反射持续伤害、反伤或自己付血。 |
| BIO-B03 | once | 异变体 | 150／50 | 1 | 战死可留下虫茧，孵出原体或限时变异虫。 | 合格死亡留下虫茧：5 秒孵化、生命为死者的 20%。结果为 50%原体复活、20%爆虫、20%跳虫、10%飞龙 原体复活为 50%生命；虫茧不能治疗，被摧毁即失败。每个正式名额触发间隔 60 秒；变异虫参数、名额及成长继承见组合规则。 |
| BIO-B04 | rank | 生化机械 | 150／50 | 3 | 机械单位持续自愈，并向附近地敌释放黄色毒雾。 | I　机械每秒自愈 0.4% 最大生命；毒雾每秒 10% 稳定武器秒伤 II　自愈 0.6% 最大生命；毒雾每秒 15% 稳定武器秒伤 III　自愈 0.8% 最大生命；毒雾每秒 20% 稳定武器秒伤 每 6 秒向 6 码内合法地敌释放黄色毒雾，半径 2 码、持续 4 秒。无主武器的医修机械以 5% 最大生命／秒作为稳定武器秒伤。 |
| BIO-B05 | once | 异虫主脑 | 150／50 | 1 | 王虫随队，帮助友军闪避并压制附近敌军攻速。 | 唯一王虫载体：800 生命、4 护甲、飞行、无攻击。8 码内己方作战单位（含英雄与本支随从）闪避 +12%；8 码内敌军攻速 −15% Boss／领主攻速 −7.5%；载体自身不吃自己的闪避。死亡后 60 秒复活，不增加或扣减正式编制上限。 |
| BIO-B06 | rank | 肾上腺过载 | 150／50 | 3 | 低血时提高攻击和攻速。 | I　低血时攻击 +10%、攻速 +15% II　攻击 +15%、攻速 +22% III　攻击 +20%、攻速 +30% 生命降至 40%及以下进入，回复到 50%及以上退出，避免血线附近反复开关。 |
| BIO-B07 | rank | 抗性器官 | 150／50 | 3 | 抵抗敌方持续伤害，减轻治疗抑制。 | I　敌方 DOT 伤害 −25%；所受治疗抑制强度 −15% II　DOT −35%；治疗抑制 −25% III　DOT −45%；治疗抑制 −35% 独立生效；不抵销己方兴奋剂／瘟疫付血。例如原 40%治疗抑制，在 III 档变为 26%。 |
| BIO-B08 | rank | 角质屏障 | 150／50 | 3 | 有效治疗累积后形成限时护盾。 | I　形成 8% 最大生命 护盾 II　12% 最大生命 护盾 III　16% 最大生命 护盾 每累计获得相当于 20% 最大生命 的有效治疗触发，持续 6 秒，每人冷却 10 秒；单池不叠层。普通医修即可供给，无需虫茧或配对体。 |
| BIO-B09 | rank | 腐败温床 | 150／50 | 3 | 连续攻击腐蚀护甲，中毒时腐蚀更快。 | I　每层护甲 −5%，最多 −20% II　每层 −7.5%，最多 −30% III　每层 −10%，最多 −40% 本体每 4 个实际命中的原轮添 1 层，持续 5 秒。同一目标处于本分支持续毒伤时每秒额外添 1 层，全队共用 4 层上限；Boss／领主减甲减半，满层为 −10%／15%／20%。各层比例相加，不对剩余护甲逐层递乘。 |
| BIO-P01 | rank | 雷兽基因 | 225／90 | 3 | 提升生化士兵的最大生命与护甲。 | I　最大生命 +40%，护甲 +30% II　最大生命 +65%，护甲 +50% III　最大生命 +90%，护甲 +75% 本体生存强化；与巨像化同属性加成相加，护甲与甲壳等同类百分比相加，不自带巨像化或军衔晋升。 |
| BIO-P02 | rank | 适者生存 | 225／90 | 3 | 持续参战逐渐提高生命、攻击与护甲。 | I　每层生命 +2%、攻击 +1.5%、护甲 +2% II　每层 +3%、+2%、+3% III　每层 +4%、+2.5%、+4% 每存活并有效参战 20 秒获得 1 层，最多 10 层。满层合计生命 +20／30／40%、攻击 +15／20／25%、护甲 +20%／30%／40%。 |
| BIO-P03 | rank | 痛苦瘟疫 | 225／90 | 3 | 持续付血换取吸血，毒伤也能少量回血。 | I　每秒失去 1% 最大生命；直接伤害吸血 10%，每秒回血上限 3% 最大生命 II　失血 1.25% 最大生命；吸血 15%，上限 4% 最大生命 III　失血 1.5% 最大生命；吸血 20%，上限 5% 最大生命 战斗期间持续付血，最低剩 1 血；本人附着毒／黄色毒雾按三分之一吸血效率，反伤和 N04 百分比真伤不吸血。 |
| BIO-P04 | rank | 掠食本能 | 225／90 | 3 | 对低血敌人造成更高伤害，击杀后回血。 | I　对生命不高于 40%的敌人，原生直接伤害 +25%；击杀回血 3% 最大生命 II　伤害 +35%；回血 4% 最大生命 III　伤害 +45%；回血 5% 最大生命 本体击杀回血每人冷却 2 秒。独立提供收割和恢复，无配对前置；不提高毒、反伤或百分比真伤。 |
| BIO-P05 | rank | 灾变毒株 | 225／90 | 3 | 命中附着持续毒，维持越久毒性越强。 | I　自带毒每秒 6% 稳定武器秒伤，成熟后最高 12% 稳定武器秒伤 II　初始 8% 稳定武器秒伤，最高 16% 稳定武器秒伤 III　初始 10% 稳定武器秒伤，最高 20% 稳定武器秒伤 本体命中挂 5 秒毒；每连续维持 2 秒，毒威力增加初值的 20%，最多 5 次。毒断开后成熟度清零；同源只有 1 份，可与 W02 分别存在。 |
| BIO-P06 | rank | 再生蜕壳 | 225／90 | 3 | 重伤幸存时短暂减伤并回复生命。 | I　减伤 30%，3 秒共回复 6% 最大生命 II　减伤 40%，回复 8% 最大生命 III　减伤 50%，回复 10% 最大生命 受到敌伤后仍存活且生命不高于 35%时触发，持续 3 秒，每人冷却 25 秒。不是复活或结茧；单独购买即可生效。 |
| BIO-N01 | node | 嗜血基因 | 0／0 | 1 | 强化已有甲壳与巨像化，击杀可积累生命与攻击。 | 已购 B02 的护甲百分比和反伤增量 ×1.5：护甲三档变为 +37.5%／60%／90%，反伤变为 30%／45%／60%；已购 G03 按其当前档位扩到全部正式生化士兵。实际击杀每次给击杀者 +1%生命、+0.5%攻击，最多 30 层；没有买的基础牌不凭空补发。 复选：下一次合格本体击杀额外取得 5 层击杀成长，归该击杀者，仍受 30 层上限。 |
| BIO-N02 | node | 毒液基因 | 0／0 | 1 | 强化毒伤，受致命伤时冲锋自爆。 | 本分支附着毒和黄色毒雾伤害 +50%。正式生化士兵受到致命伤时锁在 1 血，最多冲锋 2 秒，移速 ×1.8；抵近或到时自爆，对地半径 2.5 码，伤害 2 倍稳定武器秒伤+20% 最大生命。每个正式名额冷却 90 秒。 复选：下一次成功临终自爆的伤害 ×1.5；不再多爆一次，不绕过 90 秒冷却。 |
| BIO-N03 | node | 虫群思维 | 0／0 | 1 | 强化本支随从，队员或随从战死时附近生化士兵获得免费兴奋剂。 | 猎犬、小爆虫、变异虫和死神副体生命／攻击 +25%；爆虫爆区 +15%。王虫生命 +25%，闪避由 12%升至 17%，敌攻速干扰由 15%升至 20%（Boss 为 10%）。一次合格战死使 6 码内正式生化士兵获得 5 秒免费兴奋剂：攻速／移速 +50%，团队冷却 8 秒。 复选：下一次死亡兴奋剂持续 8 秒，替代通常的 5 秒。 |
| BIO-N04 | node | 虫灾杀手 | 0／0 | 1 | 命中叠加灾疫，按目标最大生命造成真实伤害。 | 原生一轮命中添 1 层灾疫，持续 4 秒，同一目标全队最多 5 层。每层每秒按目标最大生命造成真实伤害：普通 0.5%、精英 0.15%、Boss／领主 0.04%；满层分别 2.5%、0.75%、0.2%。 复选：下一次合格命中的目标获得 4 秒强化灾疫，已有／后续层伤害 ×1.5；层数仍最多 5，不复制第二套标记。 |
| BIO-N05 | node | 代谢闭环 | 0／0 | 1 | 有效治疗充能后，向附近受伤生化队员释放治疗脉冲。 | 每名正式生化士兵累计获得 30% 最大生命 的有效恢复后，向 4 码内最多 4 名受伤正式生化队员各恢复 8%其最大生命，每名触发者冷却 12 秒。本节点治疗不再给本节点充能。 复选：下一次有效恢复脉冲的治疗从 8%提高到 12%；全员满血时不消耗储备。 |
| BIO-N06 | node | 猎杀接力 | 0／0 | 1 | 两名成员先后命中同一敌人，后手打出更高伤害。 | 两名不同成员在 2 秒内先后原生命中同一敌人，后者这一轮直接伤害 +30%；同一目标接力冷却 3 秒。普通陆战队员＋劫掠者就能触发。 复选：下一次成功接力的直接伤害加成由 +30%提高到 +60%。 |
| BIO-N07 | node | 破茧进化 | 0／0 | 1 | 虫茧获得护膜并加速孵化，原体复活可保留部分成长。 | 虫茧孵化由 5 秒缩到 3 秒，额外获得死者 10% 最大生命 的护膜。原体复活保留死亡前 P02 存活层数、N01 击杀层数的 50%（向下取整）；变异虫生命／伤害 +40%。 复选：下一枚合法虫茧固定选择原体复活，复活生命提高到 75%；茧被打破仍可失败。 |
| BIO-N08 | node | 血肉工厂 | 0／0 | 1 | 强化黄色毒雾，并治疗雾内受伤的生化队员。 | 黄色毒雾伤害 +25%；毒雾内最多 4 名受伤正式生化士兵每秒恢复 0.6%其最大生命。多个友方毒雾的治疗取最高，不叠加。 复选：下一团成功释放的黄色毒雾半径、持续时间各 ×1.5；伤害和恢复仍按每秒正常值结算。 |
| BIO-N09 | node | 痛觉共享 | 0／0 | 1 | 遭受重击时强化一名受伤队友，提高攻速并给予吸血。 | 一名士兵被敌人单次打掉至少 8% 最大生命 且仍存活，强化 5 码内另一名最受伤的生化队友：攻速 +20%、直接伤害吸血 8%，持续 6 秒；每名受击来源冷却 10 秒。吸血每秒最多回复 3%受益者最大生命。 复选：下一次成功传递持续 10 秒，替代通常的 6 秒。 |
| BIO-O01 | orange | 异虫之王 | 0／0 | 1 | 人族英雄保留原技能，并增强本支适用的正向改造。 | 当前及后来合法取得的原有人族英雄获得生化本体数值增益资格；已购本分支适用的正向属性、毒伤、回复和吸血增量 ×1.75。例如 +40%生命变 +70%，不是把英雄全部生命乘 1.75。英雄仍用自己的武器、技能、军衔与复活身份。 不复制配犬、分身、孵化、变异或额外英雄获取；不放大触发概率、控制时长、节点共享上限或复活次数。负面失血沿普通原值，不乘 1.75。 |
| BIO-O02 | orange | 异虫女王 | 0／0 | 1 | 额外获得 V 级凯瑞甘，强化刀锋意志光环。 | 额外获得 V 级凯瑞甘，原英雄保留。「刀锋意志」增量 ×1.5：攻击 +75%、攻速 +45%、生命／原生盾 +52.5%、生命／盾护甲 +45%、移动 +37.5%。这属于她的光环强化，V 级本体技能不再额外放大。 原本合格的永久生物友军全效；本分支猎犬、爆虫、变异虫、死神副体及王虫获得该强化光环的 50%数值。每局只生成一名，阵亡／复活沿原英雄规则，不套王虫的 60 秒复活。 |
| BIO-O03 | orange | 丛林法则 | 0／0 | 1 | 每个生化家族整编为一名至少 XXV 级的本体，提高军衔收益。 | 每个生化兵种家族只保留 1 名正式本体，军衔至少 XXV。军衔带来的持续火力、生命增量额外 ×1.5；护甲改为额外 +50%，计入含装备的共用百分比加成；攻速按 XXV 原成长，不再额外加速。现役精英保留被选中者的精英身份；普通与精英按各自成长曲线。 优先选留高级精英、精英，再选军衔最高的普通单位。死神家族已有孤星死神时只留孤星本人为正式成员；已获得的猎犬、双生副体保留，共用原本体名额。整编不算战死。后来新家族首次到队及正常替补同样为 XXV，但重新积累存活／击杀成长。 |

## 虫群增殖 · R3

虫族首个构筑分支。普通白牌复选只升档。

| ID | 名称 | 品质 | 价格矿／气 | 档位 |
| --- | --- | --- | --- | --- |
| ZSW-W01 | 繁殖加速 | white | 50／0 | 1 · 孵化场正式生产、补员、培养耗时 −15% · 无 · 常驻；不额外生成单位 · 2 · 上述耗时 −25% · 无 · 同上 · 3 · 上述耗时 −35% · 无 · 同上 |
| ZSW-W02 | 跳虫投放 | white | 50／0 | 1 · 2 对跳虫＝4 只 · 24 秒 · R／18 秒 · 2 · 3 对跳虫＝6 只 · 22 秒 · R／20 秒 · 3 · 4 对跳虫＝8 只 · 20 秒 · R／22 秒 |
| ZSW-W03 | 感染孢子 | white | 50／0 | 1 · 正式兵物理普攻主目标命中有 15% 概率植入孢子；标记敌人正常死亡时有 30% 概率孵出 1 只跳虫 · 每攻击者植入判定间隔 1 秒；全队成功孵化间隔 0.25 秒 · M(I)／12 秒 · 2 · 植入 20%；死亡孵化 40%；仍为 1 只 · 同上 · M(II)／14 秒 · 3 · 植入 25%；死亡孵化 50%；仍为 1 只 · 同上 · M(III)／16 秒 |
| ZSW-W04 | 血肉再生 | white | 50／0 | 1 · 每次正式普通／精英兵战死，让最近将完成的一项投放倒计时减少 2 秒 · 全队 1 秒 · 瞬时；不生成单位 · 2 · 减少 3 秒 · 全队 1 秒 · 同上 · 3 · 减少 4 秒 · 全队 1 秒 · 同上 |
| ZSW-W05 | 破壳狂热 | white | 50／0 | 1 · 本支临时兵出生获得攻速＋20%、移速＋20% · 每个身体出生一次 · 不改军衔／持续 4 秒 · 2 · 攻速＋30%、移速＋30% · 同上 · 持续 5 秒 · 3 · 攻速＋40%、移速＋40% · 同上 · 持续 6 秒 |
| ZSW-W06 | 孵化甲壳 | white | 50／0 | 1 · 本支临时兵出生获得 15%H 伤害吸收甲壳 · 每个身体出生一次 · 不改军衔／甲壳 4 秒 · 2 · 获得 22%H 甲壳 · 同上 · 甲壳 5 秒 · 3 · 获得 30%H 甲壳 · 同上 · 甲壳 6 秒 |
| ZSW-W07 | 协同撕咬 | white | 50／0 | 正式兵主武器命中后标记 2 秒，临时兵对该目标的直接伤害提高 360%。 · 正式兵主武器命中后标记 3 秒，临时兵对该目标的直接伤害提高 480%。 · 正式兵主武器命中后标记 4 秒，临时兵对该目标的直接伤害提高 620%。 |
| ZSW-W08 | 破壳冲击 | white | 50／0 | 1 · 正式新兵或本支原始周期批次入场时，在第一只落地点造成半径 2.5 的地面冲击，伤害 60%A · 全队 3 秒 · 不额外生成；瞬时 · 2 · 同范围，伤害 90%A · 全队 2.5 秒 · 同上 · 3 · 同范围，伤害 120%A · 全队 2 秒 · 同上 |
| ZSW-W09 | 群体追猎 | white | 50／0 | 1 · 本支临时兵对当前生命低于最大生命 35% 的目标，直接伤害＋20% · 无 · 不生成；逐次命中判定 · 2 · 同阈值，直接伤害＋30% · 无 · 同上 · 3 · 同阈值，直接伤害＋40% · 无 · 同上 |
| ZSW-G01 | 虫族主脑 | green | 90／20 | 1 · 每 8 秒最多接送 2 席已完成新兵 · 每 24 秒投 1 席 · M(I)／16 秒 · 2 · 每 6 秒最多接送 3 席已完成新兵 · 每 20 秒投 2 席 · M(II)／18 秒 · 3 · 每 4 秒最多接送 4 席已完成新兵 · 每 16 秒投 2 席 · M(III)／20 秒 |
| ZSW-G02 | 孵化囊肿 | green | 90／20 | 1 · 8 枚卵，各孵化 1 只毒爆 · 45 秒 · R／12 秒 · 2 · 10 枚卵，各孵化 1 只毒爆 · 40 秒 · R／12 秒 · 3 · 12 枚卵，各孵化 1 只毒爆 · 35 秒 · R／12 秒 |
| ZSW-G03 | 坑道虫 | green | 90／20 | 1 · 随机补充 4 席临时兵 · 36 秒 · M(II)／20 秒 · 2 · 随机补充 6 席临时兵 · 32 秒 · M(III)／22 秒 · 3 · 随机补充 8 席临时兵 · 28 秒 · M(IV)／24 秒 |
| ZSW-G04 | 再生血肉 | green | 90／20 | 正式兵有 45% 概率在 3 秒后以 65% 最大生命返回。每个正式兵员席位成功复活后冷却 45 秒。 · 正式兵有 58% 概率在 3 秒后以 80% 最大生命返回。每个正式兵员席位成功复活后冷却 45 秒。 · 正式兵有 72% 概率在 3 秒后以 95% 最大生命返回。每个正式兵员席位成功复活后冷却 45 秒。 |
| ZSW-G05 | 刺蛇卵群 | green | 90／20 | 1 · 3 只刺蛇 · 30 秒 · M(IV)／18 秒 · 2 · 4 只刺蛇 · 27 秒 · M(V)／20 秒 · 3 · 5 只刺蛇 · 24 秒 · M(VI)／22 秒 |
| ZSW-G06 | 畸变护卫 | green | 90／20 | 1 · 2 只畸变体 · 36 秒 · M(II)／20 秒 · 2 · 2 只畸变体 · 30 秒 · M(III)／22 秒 · 3 · 3 只畸变体 · 30 秒 · M(IV)／24 秒 |
| ZSW-G07 | 孢囊喷射 | green | 90／20 | 1 · 半径 3 孢囊，1000%Q 伤害；合法受击者必定植入基础孢子 · 14 秒 · M(I)／12 秒 · 2 · 同范围，1600%Q 伤害 · 12 秒 · M(I)／12 秒 · 3 · 同范围，2400%Q 伤害 · 10 秒 · M(I)／12 秒 |
| ZSW-G08 | 小型化演化 | green | 90／20 | 虫群的身形和行军时的排队间距缩小 10%。 · 虫群的身形和行军时的排队间距缩小 15%。 · 虫群的身形和行军时的排队间距缩小 20%。 |
| ZSW-G09 | 伴生幼虫 | green | 90／20 | 1 · 合格批次入场后 1.5 秒，追加 1 对跳虫 · 全队 8 秒 · M(I)／12 秒 · 2 · 追加 2 对跳虫 · 全队 7 秒 · M(II)／14 秒 · 3 · 追加 3 对跳虫 · 全队 6 秒 · M(III)／16 秒 |
| ZSW-B01 | 腺体增强 | blue | 150／50 | 1 · 随机 1 支未扩编部队＋1 席：1 支基础 5→6 · 取得时一次 · 不直接发兵／本局永久 · 2 · 再选另一支：累计 2 支各基础 5→6 · 复选时一次 · 同上 · 3 · 再选第三支：累计 3 支各基础 5→6 · 复选时一次 · 同上 |
| ZSW-B02 | 裂体虫族 | blue | 150／50 | 1 · 正式兵真实战死，在其位置生成 1 只较低科技兵 · 全队 2 秒 · max(I, D−1)／14 秒 · 2 · 生成 2 只 · 全队 2 秒 · max(I, D−1)／16 秒 · 3 · 生成 3 只 · 全队 2 秒 · max(I, D−1)／18 秒 |
| ZSW-B03 | 孢子传染 | blue | 150／50 | 1 · 正式兵物理普攻命中已有孢子的正常敌人，有 20% 概率向半径 4 内另一敌人传播；孵出的每只后代有 30% 概率突变 · 每个正式攻击者传播判定间隔 1 秒；孵化间隔共用 0.25 秒 · M(II)／14 秒 · 2 · 传播 30%；后代突变 45% · 同上 · M(III)／16 秒 · 3 · 传播 40%；后代突变 60% · 同上 · M(IV)／18 秒 |
| ZSW-B04 | 腐蚀空群 | blue | 150／50 | 1 · 2 只吞噬者 · 40 秒 · M(III)／22 秒 · 2 · 3 只吞噬者 · 36 秒 · M(IV)／24 秒 · 3 · 3 只吞噬者 · 30 秒 · M(V)／26 秒 |
| ZSW-B05 | 寄生战群 | blue | 150／50 | 1 · 1 感染虫＋2 蟑螂 · 40 秒 · M(III)／20 秒 · 2 · 1 感染虫＋3 蟑螂 · 36 秒 · M(IV)／22 秒 · 3 · 2 感染虫＋4 蟑螂 · 32 秒 · M(V)／24 秒 |
| ZSW-B06 | 巢穴攻势 | blue | 150／50 | 1 · 1 虫群宿主＋2 刺蛇 · 44 秒 · M(III)／20 秒 · 2 · 1 虫群宿主＋3 刺蛇 · 40 秒 · M(IV)／22 秒 · 3 · 2 虫群宿主＋4 刺蛇 · 36 秒 · M(V)／24 秒 |
| ZSW-B07 | 群体围攻 | blue | 150／50 | 敌人周围半径 5 内，每只临时兵使本支临时兵对它的直接伤害提高 70%，最多 10 只，合计 700%。人数每 0.25 秒更新。 · 敌人周围半径 6 内，每只临时兵使本支临时兵对它的直接伤害提高 100%，最多 10 只，合计 1000%。人数每 0.25 秒更新。 · 敌人周围半径 7 内，每只临时兵使本支临时兵对它的直接伤害提高 135%，最多 10 只，合计 1350%。人数每 0.25 秒更新。 |
| ZSW-B08 | 成熟腺体 | blue | 150／50 | 1 · 本支临时兵存活满 6 秒，最大生命＋20%、原生武器／技能伤害面板＋15% · 每个身体成熟一次 · 不改军衔／直到该身体离场 · 2 · 满 5 秒，最大生命＋30%、伤害面板＋25% · 同上 · 同上 · 3 · 满 4 秒，最大生命＋40%、伤害面板＋35% · 同上 · 同上 |
| ZSW-B09 | 柔骨虫群 | blue | 150／50 | 虫群穿过友军或敌群时，自身碰撞半径缩小 20%。 · 虫群穿过友军或敌群时，自身碰撞半径缩小 35%。 · 虫群穿过友军或敌群时，自身碰撞半径缩小 50%。 |
| ZSW-P01 | 雷兽冲锋 | purple | 225／90 | 1 · 3 只主脑，每只投 3 雷兽，总计 9 只 · 75 秒 · M(IV)／18 秒 · 2 · 仍为 3 主脑、9 雷兽 · 65 秒 · M(V)／20 秒 · 3 · 仍为 3 主脑、9 雷兽 · 55 秒 · M(VI)／22 秒 |
| ZSW-P02 | 遮蔽天空 | purple | 225／90 | 1 · 3 枚高空卵，各孵 1 只高级空军 · 54 秒 · M(IV)／24 秒 · 2 · 4 枚卵，各孵 1 只 · 48 秒 · M(V)／26 秒 · 3 · 5 枚卵，各孵 1 只 · 42 秒 · M(VI)／28 秒 |
| ZSW-P03 | 虫潮奔袭 | purple | 225／90 | 1 · 8 对跳虫＝16 只，出生前 5 秒移速＋40% · 50 秒 · M(IV)／18 秒 · 2 · 10 对＝20 只，前 5 秒移速＋50% · 44 秒 · M(V)／20 秒 · 3 · 12 对＝24 只，前 5 秒移速＋60% · 38 秒 · M(VI)／22 秒 |
| ZSW-P04 | 虫巢围城 | purple | 225／90 | 1 · 2 虫群宿主＋2 巢虫领主 · 64 秒 · M(IV)／24 秒 · 2 · 仍为 2＋2 · 56 秒 · M(V)／26 秒 · 3 · 仍为 2＋2 · 48 秒 · M(VI)／28 秒 |
| ZSW-P05 | 感染暴潮 | purple | 225／90 | 1 · 半径 6 孢囊冲击，400%Q 伤害、合法受击者必定植入孢子；同时投 2 感染虫 · 60 秒 · M(IV)／20 秒 · 2 · 同范围 500%Q；投 3 感染虫 · 54 秒 · M(V)／22 秒 · 3 · 同范围 600%Q；投 4 感染虫 · 48 秒 · M(VI)／24 秒 |
| ZSW-P06 | 虫群合围 | purple | 225／90 | 1 · 左右各 1 畸变体＋1 飞蛇，总计 4 只 · 54 秒 · M(IV)／22 秒 · 2 · 同样 4 只 · 48 秒 · M(V)／24 秒 · 3 · 同样 4 只 · 42 秒 · M(VI)／26 秒 |
| ZSW-N01 | 高级虫巢 | purple | 0／0 | 1 · 正式新生兵、本支新生临时兵按 R 出生；满员时每批投 1 席临时兵 · 30 秒 · R／18 秒 · 2 · 最高军衔效果保持；满员每批 2 席 · 24 秒 · R／22 秒 · 3 · 最高军衔效果保持；满员每批 3 席 · 18 秒 · R／26 秒 |
| ZSW-N02 | 增殖部队 | purple | 0／0 | 1 · 每个存活正式普通／精英身体独立 20% 概率分出 1 只；本批最多 4 只 · 全队每 20 秒检查 · 同源军衔／12 秒 · 2 · 每个身体 25%；本批最多 6 只 · 每 16 秒 · 同源军衔／14 秒 · 3 · 每个身体 30%；本批最多 8 只 · 每 12 秒 · 同源军衔／16 秒 |
| ZSW-N03 | 绝望重生 | purple | 0／0 | 1 · 正式兵战死 15% 概率，3 秒后以 50%H 复活；每次合格复活分出 1 临时体 · 复活资格每席成功后 45 秒；复活分裂每席 45 秒 · D／10 秒；本体与分体攻速＋40%、移速＋20%，8 秒 · 2 · 自带复活 25%、60%H；分出 2 临时体 · 同上 · D／12 秒；攻速＋50%、移速＋25%，10 秒 · 3 · 自带复活 35%、70%H；分出 3 临时体 · 同上 · D／14 秒；攻速＋60%、移速＋30%，12 秒 |
| ZSW-N04 | 王虫腺体 | purple | 0／0 | 1 · 每支在 B01 基础上再＋1 席：基础 6→7 · 取得时一次，后续扩编追溯适用 · 不直接发兵／本局永久 · 2 · 累计再＋2 席：基础 6→8 · 复选时一次 · 同上 · 3 · 累计再＋3 席：基础 6→9 · 复选时一次 · 同上 |
| ZSW-N05 | 孢子母巢 | purple | 0／0 | 1 · 基础 1 只之外额外＋1，只数合计 2 · 全队成功孵化间隔 0.25 秒 · M(III)／20 秒 · 2 · 额外＋2，合计 3 只 · 同上 · M(III)／20 秒 · 3 · 额外＋3，合计 4 只 · 同上 · M(III)／20 秒 |
| ZSW-N06 | 连续孵化 | purple | 0／0 | 1 · 2 秒后追加第三批原始配方份数的 1/3，向下取整、至少 1 份 · 每 3 批触发一次；追加延迟 2 秒 · 按来源牌军衔／基础寿命规则 · 2 · 追加 2/3，向下取整、至少 1 份 · 同上 · 同上 · 3 · 追加完整 1 批 · 同上 · 同上 |
| ZSW-N07 | 密集适应性 | purple | 0／0 | 全队身形和单位间碰撞半径进一步缩小 5%。临时虫兵可穿过同层敌我部队。 · 全队身形和单位间碰撞半径进一步缩小 10%。临时虫兵、正式普通兵和精英可穿过同层敌我部队。 · 全队身形和单位间碰撞半径进一步缩小 15%。临时虫兵、正式部队和英雄可穿过同层敌我部队。 |
| ZSW-N08 | 延命腺体 | purple | 0／0 | 1 · 本支临时独立战斗兵寿命＋25% · 常驻 · 不改军衔／基础寿命×1.25 · 2 · 寿命＋50% · 常驻 · 基础寿命×1.50 · 3 · 寿命＋75% · 常驻 · 基础寿命×1.75 |
| ZSW-N09 | 集群巢甲 | purple | 0／0 | 1 · 至少 6 只：减伤 10%；至少 12 只：减伤 20% · 无；每 0.25 秒更新 · 不生成／人数不足后保留 0.5 秒 · 2 · 至少 6 只：15%；至少 12 只：25% · 同上 · 同上 · 3 · 至少 6 只：20%；至少 12 只：30% · 同上 · 同上 |
| ZSW-O01 | 英雄分裂 | orange | 0／0 | 唯一一次 · 指定一个已有英雄，保留原体并生成 1 具永久分体，合计 2 具；两具均为该英雄 100% 原生面板 · 初次立即生效；单体阵亡重生 CD 60 秒 · 同一英雄等级／军衔同步；永久，无临时寿命 |
| ZSW-O02 | 基因突破 | orange | 0／0 | 唯一一次 · 正式部队槽 5→6；第六队人数上限始终等于前五队中当前最高人数上限 · 立即生效，无周期 CD · 不直接发兵；本局永久 |
| ZSW-O03 | 无尽虫巢 | orange | 0／0 | 唯一一次 · 孢子植入／传播、N02 分裂概率各＋15 个百分点；孢子死亡孵化／后代突变各＋20 个百分点；本支临时原始生成批次额外增加约 1/3；临时池 60→90 只 · 常驻，无额外周期 CD · 军衔与寿命沿各自来源牌，不额外升衔／延寿 |

## 1.4 人族武装支援 · R3

普通临援上限 18，N03 后 24。白牌复购只升档。复备最多 2 次。

本批复用正式 World 固定步与原执行器；保存逐弹、逐人、控制区域、卡盾、正式战损及橙卡阶段回执。第一批共用经济 PLAY-1X 尚未合流，现有生产报价仍扣矿气；普通战巡仅由本批临援使用，T06 普通生产家族另行接入。

| 卡号 | 品质／类型 | 卡名 | 基础价矿／气 | 简要 | 详细 | 精确配置 |
| --- | --- | --- | --- | --- | --- | --- |
| W01 | white-rank | 临援仓 | 50／0 | 空投临援陆战队员，协助作战。 | 空投临援陆战队员，协助作战。 对应事件发生时有35%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却15秒；落地伤害80／110／140，半径2.4码。 临援3人，持续12秒；军衔I／II／III。 生命加成0%／10%／20%。 复购升档，最高3档。 | {"cd":15,"radius":2.4,"damage":[80,110,140],"count":3,"lifetime":12,"ranks":[1,2,3],"hpFactor":[1,1.1,1.2],"land":12,"exit":[18,24,30]} |
| W02 | white-rank | 支援仓 | 50／0 | 补充正式士兵，填补队伍空缺。 | 补充正式士兵，填补队伍空缺。 对应事件发生时有35%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却20秒，每次补1名正式士兵；满编待命。 军衔I／II／III；按已选兵种和补员顺序派遣。 复购升档，最高3档。 | {"cd":20,"count":1,"ranks":[1,2,3],"open":12,"exit":24} |
| W03 | white-rank | 快速增援 | 50／0 | 训练订单有概率提速，让增援更快到来。 | 训练订单有概率提速，让增援更快到来。 新订单有35%／45%／55%概率提速，耗时−12%／22%／32%；已开工订单不变。 最多缩短至原工时40%；触发后冷却0.25秒。 复购升档，最高3档。 | {"timeFactor":[0.88,0.78,0.68],"floor":0.4,"example":10,"cd":0.25,"chance":[0.35,0.45,0.55]} |
| W04 | white-rank | 炮火轰击 | 50／0 | 呼叫坦克炮火，轰击前方敌人。 | 呼叫坦克炮火，轰击前方敌人。 对应事件发生时有35%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却12秒；沿4码炮线打出5发。 每发为I级架坦主炮的70%／85%／100%，保留溅射与重甲加成。 复购升档，最高3档。 | {"cd":12,"length":4,"ticks":[6,15,24,33,42],"weaponFactor":[0.7,0.85,1]} |
| W05 | white-rank | 空仓 | 50／0 | 投下空兵营，吸引敌军火力。 | 投下空兵营，吸引敌军火力。 对应事件发生时有35%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却12秒；兵营持续10秒。 生命650／950／1350；护甲2。 嘲讽5码内普通地面敌人3秒；基础不出兵。 复购升档，最高3档。 | {"cd":12,"land":12,"lifetime":10,"hp":[650,950,1350],"armor":2,"tauntRadius":5,"tauntSeconds":3,"count":1} |
| W06 | white-rank | 战地急救箱 | 50／0 | 投下急救箱，治疗受伤生化部队。 | 投下急救箱，治疗受伤生化部队。 对应事件发生时有35%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却10秒；范围2.8码，最多4人。 每人恢复35／55／80生命，优先重伤者。 复购升档，最高3档。 | {"cd":10,"search":5,"land":9,"open":15,"radius":2.8,"count":4,"heal":[35,55,80]} |
| W07 | white-rank | 前哨机炮 | 50／0 | 部署临时机炮，掩护地面战斗。 | 部署临时机炮，掩护地面战斗。 对应事件发生时有35%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却15秒；持续12秒，同时1座。 生命220／310／420；护甲1；射程6。 每秒3发，单发10／13.33／17.5；仅对地。 复购升档，最高3档。 | {"cd":15,"land":12,"first":21,"lifetime":12,"hp":[220,310,420],"armor":1,"range":6,"gap":20,"damage":[10,13.333333333333334,17.5],"count":1} |
| W08 | white-rank | 照明弹 | 50／0 | 照亮前沿，揭露隐形与钻地敌人。 | 照亮前沿，揭露隐形与钻地敌人。 对应事件发生时有35%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却10秒；探测半径5码，持续6秒。 落点伤害35／55／80，爆区半径1.8码。 复购升档，最高3档。 | {"cd":10,"arrive":8,"blast":1.8,"damage":[35,55,80],"detect":5,"lifetime":6} |
| W09 | white-rank | 殿后爆破 | 50／0 | 撤退时留下炸药，阻击追兵。 | 撤退时留下炸药，阻击追兵。 对应事件发生时有35%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却18秒；远离敌人移动1.5码后留包。 0.5秒后对地爆炸，伤害90／120／155，半径2.5码。 复购升档，最高3档。 | {"move":1.5,"cd":18,"delay":30,"radius":2.5,"damage":[90,120,155]} |
| G01 | rank | 蜘蛛雷 | 90／20 | 布设蜘蛛雷，追击靠近的地面敌人。 | 布设蜘蛛雷，追击靠近的地面敌人。 对应事件发生时有30%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却15秒；每次补至6／9／12枚，上限同档位。 索敌4码；伤害120，爆区半径2码。 复购升档，最高3档。 | {"cd":15,"count":[6,9,12],"detect":4,"emerge":0.25,"speed":6,"contact":1.2,"radius":2,"damage":120} |
| G02 | rank | 地堡 | 90／20 | 空降临时地堡，提供火力掩护。 | 空降临时地堡，提供火力掩护。 对应事件发生时有30%概率触发，成功后进入冷却；冷却结束不自动施放。 触发后冷却18秒；落地起持续15秒，同时1座。 生命1200／1800／2400；护甲2；射程8。 每0.5秒双枪，单枪12／16／20。 复购升档，最高3档。 | {"land":1.5,"cd":18,"lifetime":15,"hp":[1200,1800,2400],"armor":2,"range":8,"period":0.5,"second":0.08,"damage":[12,16,20]} |
| G03 | once | 快速补充 | 90／20 | 补回阵亡的正式士兵，军衔降低。 | 补回阵亡的正式士兵，军衔降低。 对应事件发生时有30%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却30秒；补最近阵亡的同家族士兵，最多2人。 军衔−1，最低I级；仅补正式空缺。 | {"cd":30,"count":2,"rankLoss":1,"exit":[21,33]} |
| G04 | once | 焦油 | 90／20 | 铺设焦油，灼烧并减缓敌人。 | 铺设焦油，灼烧并减缓敌人。 对应事件发生时有30%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却18秒；7×3码，持续12秒。 每秒16伤害，减速30%；离开0.5秒后解除减速。 | {"cd":18,"start":0.15,"full":0.35,"length":7,"width":3,"lifetime":12,"damage":16,"slow":0.3,"linger":0.5,"interval":1} |
| G05 | reserve | 游骑兵 | 90／20 | 恶火临援冲入敌群自爆，留下燃烧。 | 恶火临援冲入敌群自爆，留下燃烧。 对应事件发生时有30%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却15秒；3辆III级恶火，持续10秒。 从距地面来敌至少11码的侧翼进场，冲锋速度+35%。 近身自爆，伤害90、半径2.2码。 燃烧4秒，每秒20伤害；被击毁或服役到期也引爆，每辆只结算一次。 复购储备1次派遣，最多2次；前批退场后可用。 | {"cd":15,"count":3,"rank":3,"arrival":[0.15,0.3,0.45],"entryGap":11,"chargeSpeed":1.35,"contact":0.65,"blastDamage":90,"lifetime":10,"burnRadius":2.2,"burnTime":4,"burnDamage":20} |
| G06 | once | 害虫杀手 | 90／20 | 投下临援跳虫，扑击削弱敌人护甲。 | 投下临援跳虫，扑击削弱敌人护甲。 对应事件发生时有30%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却16秒；3只II级跳虫，持续12秒。 落地伤害75，半径2.5码。 首次扑击护甲−3，持续5秒；不叠加。 | {"cd":16,"land":0.18,"exit":0.3,"count":3,"rank":2,"lifetime":12,"damage":75,"radius":2.5,"armorLoss":3,"debuff":5} |
| G07 | rank | 跳弹弹链 | 90／20 | 让步兵子弹跳向附近敌人。 | 让步兵子弹跳向附近敌人。 限正式陆战队员、劫掠者、死神；英雄除外。 每轮首击25%／35%／45%概率跳弹，最多2／3／4次。 每跳30%原命中伤害，跳跃距离5码；内置冷却0.25秒。 同链不重复命中；有其他目标时，避开1秒内用过的目标对。 复购升档，最高3档。 | {"cd":0.25,"chance":[0.25,0.35,0.45],"bounces":[2,3,4],"factor":0.3,"range":5,"speed":14,"minFlight":0.12,"recent":1} |
| G08 | rank | 燃烧弹 | 90／20 | 让陆战队员的攻击附带燃烧。 | 让陆战队员的攻击附带燃烧。 命中有25%／35%／45%概率燃烧；3秒内追加30%／45%／60%命中伤害。 同一来源最多3层；满层刷新；内置冷却0.25秒。 复购升档，最高3档。 | {"duration":3,"factor":[0.3,0.45,0.6],"cd":0.25,"chance":[0.25,0.35,0.45],"stacks":3,"interval":1} |
| G09 | once | 抢修无人机 | 90／20 | 派出无人机，抢修机械与工事。 | 派出无人机，抢修机械与工事。 对应事件发生时有30%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却10秒；同时1架，修理范围8码。 每0.5秒恢复4%最大生命，单次上限90，最多8次。 优先重伤目标；不延长工事寿命。 | {"cd":10,"count":1,"range":8,"arrive":0.2,"interval":0.5,"healFactor":0.04,"cap":90,"ticks":8} |
| B01 | once | 死亡弹幕 | 150／50 | 部队开火时呼来雷神弹幕。 | 部队开火时呼来雷神弹幕。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却36秒；接敌开火时自动发动，每轮3排。 每排12发，相当于3台V级雷神一轮火力。 对地排间约0.63秒，每点伤害53.91；可对空。 | {"cd":36,"rows":3,"tail":1.5,"thors":3,"pointsPerThor":4,"radius":1,"first":6,"shotGap":2,"periodFactor":1.25,"groundPeriod":38,"groundDamage":53.90625} |
| B02 | once | 困兽夹 | 150／50 | 困住敌人，持续按生命比例造成伤害。 | 困住敌人，持续按生命比例造成伤害。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却18秒；半径3.5码，同时1道。 合围时捕获，禁移3秒；每秒造成目标最大生命5%的基础伤害，受护甲影响。 普通敌人与首领同规则；被困者仍可攻击。 | {"cd":18,"count":1,"arrive":0.2,"radius":3.5,"duration":3,"damagePercent":0.05,"interval":1} |
| B03 | reserve | 午时已到 | 150／50 | 死神临援从侧翼突入，猎杀后排。 | 死神临援从侧翼突入，猎杀后排。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却20秒；4名III级死神，持续14秒。 优先远程地面敌人。 复购储备1次派遣，最多2次；前批退场后可用。 | {"cd":20,"count":4,"rank":3,"arrival":[0.15,0.3],"lifetime":14} |
| B04 | once | 烈焰升腾 | 150／50 | 呼叫成片坦克炮火，向敌后推进。 | 呼叫成片坦克炮火，向敌后推进。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却20秒；5轮×5发，约1.72秒打完。 每发为V级架坦主炮的60%，保留溅射与重甲加成。 | {"cd":20,"rows":5,"columns":5,"first":9,"rowGap":21,"beatGap":5,"last":103,"factor":0.6} |
| B05 | once | 增援以至 | 150／50 | 派出援兵补员，满编部分转为临援。 | 派出援兵补员，满编部分转为临援。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却25秒；2座兵营各派3人，营体持续8秒。 优先补II级正式士兵；其余为III级临援，持续16秒。 按已选兵种派遣；兵营被毁，停止出兵。 | {"cd":25,"camps":2,"perCamp":3,"land":[12,21],"exit":[12,27,42],"campLife":8,"formalRank":2,"tempRank":3,"tempLife":16} |
| B06 | reserve | 呼叫舰队 | 150／50 | 呼叫舰队临援，清除空中威胁。 | 呼叫舰队临援，清除空中威胁。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却25秒；仅在发现敌空军时派遣。 2架IV级维京、1艘III级普通战巡，持续16秒。 复购储备1次派遣，最多2次；前批退场后可用。 | {"cd":25,"vikings":2,"vikingRank":4,"cruisers":1,"cruiserRank":3,"vikingArrival":[0.15,0.3],"cruiserArrival":0.6,"lifetime":16} |
| B07 | rank | 导弹齐射 | 150／50 | 发射集束导弹，轰击附近敌人。 | 发射集束导弹，轰击附近敌人。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却15秒；首购3秒后就绪。 每轮4／6／8枚，单枚60伤害、半径1.2码。 索敌14码；锁定落点后不追踪。 复购升档，最高3档。 | {"firstReady":3,"cd":15,"range":14,"count":[4,6,8],"damage":60,"radius":1.2,"gap":0.2,"flight":0.6} |
| B08 | once | 攻城空投 | 150／50 | 空投临援架坦，驻守阵地。 | 空投临援架坦，驻守阵地。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却25秒；1辆IV级架坦，持续18秒，射程2–13码。 固定炮位，保留原溅射；无法攻击贴身目标。 | {"cd":25,"sling":0.25,"land":0.4,"count":1,"rank":4,"lifetime":18,"minRange":2,"maxRange":13} |
| B09 | rank | 火力超载 | 150／50 | 开启火力超载，强化部队进攻。 | 开启火力超载，强化部队进攻。 对应事件发生时有25%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却60秒；持续8秒。 伤害+30%／45%／60%；攻速+20%／30%／40%。 移速+15%。 复购升档，最高3档。 | {"cd":60,"duration":8,"damage":[0.3,0.45,0.6],"rate":[0.2,0.3,0.4],"speed":0.15} |
| P01 | once | 战术核弹 | 225／90 | 自动发动核击，并强化手动核弹。 | 自动发动核击，并强化手动核弹。 对应事件发生时有20%概率触发，成功后进入冷却；冷却结束不自动施放。 自动：冷却28秒，每轮3–4发，总伤害2400。 单发爆区3.9码，最远覆盖6.9码。 手动：消耗1枚，3秒后命中；伤害与半径+25%。 | {"cd":28,"manualFactor":1.25} |
| P02 | once | 泰坦降临 | 225／90 | 精英雷神临援空降，吸引火力并推进。 | 精英雷神临援空降，吸引火力并推进。 对应事件发生时有20%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却35秒；V级雷霆支点、天罚炮台、末日过载各1台，持续22秒。 武器伤害+20%，护甲+6。 落地嘲讽5码内普通敌人4秒。 | {"cd":35,"land":15,"count":3,"rank":5,"lifetime":22,"weapon":1.2,"armor":6,"tauntRadius":5,"taunt":4} |
| P03 | once | 生化焦油 | 225／90 | 用毒油削弱敌人，留下灼烧地带。 | 用毒油削弱敌人，留下灼烧地带。 对应事件发生时有20%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却25秒；最多附着5人，持续6秒，每秒24伤害。 护甲−4，移速−35%，武器伤害−25%。 油斑半径2.2码，持续12秒，每秒20伤害；重叠油斑不叠伤。 | {"cd":25,"count":5,"attach":0.15,"oil":0.3,"attachLife":6,"attachDamage":24,"armorLoss":4,"slow":0.35,"weaponLoss":0.25,"radius":2.2,"oilLife":12,"oilDamage":20} |
| P04 | once | 光盾信标 | 225／90 | 部署信标，为附近友军授予护盾。 | 部署信标，为附近友军授予护盾。 对应事件发生时有20%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却25秒；信标持续8秒，生命900、护甲2。 为7码内战斗成员授予35%最大生命护盾，最低300、最高1200。 护盾持续8秒；离圈保留余盾。 | {"cd":25,"arrive":0.2,"hp":900,"armor":2,"lifetime":8,"radius":7,"shield":0.35,"min":300,"max":1200,"duration":8} |
| P05 | once | 堡垒空降 | 225／90 | 空投装甲设备，阻敌并强化附近友军。 | 空投装甲设备，阻敌并强化附近友军。 对应事件发生时有20%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却30秒；4座堡垒持续20秒，生命1100、护甲3。 4码内护甲+3、攻速+15%；重叠不加倍。 离开0.5秒后失效；堡垒不自带武器或驻军。 | {"cd":30,"count":4,"land":[12,22,32,41],"lifetime":20,"hp":1100,"armor":3,"collision":1.3,"radius":4,"auraArmor":3,"rate":0.15,"linger":0.5} |
| P06 | once | 阻隔区 | 225／90 | 用炮火封锁来路，打断敌人推进。 | 用炮火封锁来路，打断敌人推进。 对应事件发生时有20%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却25秒；7×5码区域，6排×4发。 每发41.25伤害，爆区半径1.4码。 普通地面敌人停步0.4秒；同一目标间隔1秒。 | {"cd":25,"width":7,"length":5,"rows":6,"columns":4,"first":9,"rowGap":12,"last":69,"radius":1.4,"damage":41.25,"stop":0.4,"stopGap":1} |
| N01 | node | 密集火力 | 0／0 | 强化炮火，让打击更密集、范围更广。 | 强化炮火，让打击更密集、范围更广。 指定炮火伤害+15%、发射速度×1.35、爆区半径+20%。 强化临援仓、炮火轰击、死亡弹幕、烈焰升腾、导弹齐射、系统核击、阻隔区。 临援仓半径改为+40%，击退1码；不增加弹数，不强化手动核弹或绝境反攻。 复选：下次合格火力伤害再+10%（最多储备2次）。 | {"damage":1.15,"speed":1.35,"radius":1.2,"podRadius":1.4,"push":1,"reserveDamage":1.1} |
| N02 | node | 源源不断 | 0／0 | 增援提速增员，兵营持续派出临援。 | 增援提速增员，兵营持续派出临援。 临援仓、支援仓、快速补充、游骑兵、害虫杀手、午时已到、增援以至、呼叫舰队： 派遣冷却−20%，军衔+1（最高V），每批+1人；正式满编时，额外人转16秒临援。 在场兵营与支援地堡：落地1.5秒后、每6秒派1名I级随机步兵临援，持续16秒。投送结束或建筑退场即停止。 复选：下一批再+1名临援（最多储备2次）。 | {"cdFactor":0.8,"rank":1,"maxRank":5,"extra":1,"overflowLife":16,"first":1.5,"interval":6,"randomRank":1,"randomLife":16,"reserveExtra":1} |
| N03 | node | 精英武装 | 0／0 | 援兵有机会成为精英，可容纳更多临援。 | 援兵有机会成为精英，可容纳更多临援。 临援上限18→24。 正式补员与临援有25%概率成为本家族可用精英，军衔与服役期限不变。 复选：下一名合格普通援兵必为精英（最多储备2次）。 | {"from":18,"to":24,"chance":0.25,"reserveChance":1} |
| N04 | node | 特制道具 | 0／0 | 强化地雷、夹具、护盾和急救道具。 | 强化地雷、夹具、护盾和急救道具。 蜘蛛雷：索敌5.5码，爆区半径2.5码。 困兽夹：半径4.5码，禁移4秒。 光盾信标：盾量+35%。空仓：嘲讽半径6.5码。急救箱：最多6人。 复选：下次道具半径再+20%（最多储备2次）。 | {"mineDetect":5.5,"mineRadius":2.5,"trapRadius":4.5,"root":4,"shield":1.35,"taunt":6.5,"healCount":6,"reserveRadius":1.2} |
| N05 | node | 焦土战略 | 0／0 | 核击改为瞬爆齐射，自动核击额外补弹。 | 核击改为瞬爆齐射，自动核击额外补弹。 每轮5–8发，立即命中；伤害+60%，半径+30%。 系统每轮赠1枚库存；手动耗1枚打一整轮，不赠弹。 需要战术核弹或绝境反攻。 复选：下一轮核伤再+10%（最多储备2次）。 | {"damage":1.6,"radius":1.3,"ammo":1,"reserveDamage":1.1} |
| N06 | node | 落点协同 | 0／0 | 先用炮火压制落点，掩护援兵入场。 | 先用炮火压制落点，掩护援兵入场。 运输＋炮火同时就绪：首排改打落点前2.5码守军，命中压制0.6秒。冷却10秒。 运输：临援仓／增援以至／泰坦降临。 炮火：炮火轰击／烈焰升腾／导弹齐射。 不增加炮弹；复选可提前协同一次（最多储备2次）。 | {"front":2.5,"suppress":0.6,"cd":10} |
| N07 | node | 阵地观察哨 | 0／0 | 前沿报点，引导炮火打击后排。 | 前沿报点，引导炮火打击后排。 蜘蛛雷、地堡或空仓取得来向后，标记2秒。 炮火轰击／死亡弹幕／烈焰升腾下一排，转打来向后方3码内可见远程敌人。 冷却6秒；不提供探测。复选可提前校射一次（最多储备2次）。 | {"mark":2,"behind":3,"cd":6} |
| N08 | node | 封锁火网 | 0／0 | 把火网铺在出口，继续灼烧脱困敌人。 | 把火网铺在出口，继续灼烧脱困敌人。 困兽夹／空仓控制敌人时，联动焦油／生化焦油／游骑兵封出口。 焦油宽3.75码；油斑半径+25%；恶火退场挂火半径2.75码。 冷却14秒；复选可提前封路一次（最多储备2次）。 | {"oilWidth":3.75,"radiusFactor":1.25,"burnRadius":2.75,"cd":14} |
| N09 | node | 交班驻防 | 0／0 | 新兵接过火线，掩护伤兵回撤。 | 新兵接过火线，掩护伤兵回撤。 支援仓／快速补充／增援以至的援兵进入在场地堡／堡垒4码内触发，每批最多2人。 新兵引敌1.2秒；老兵后撤最多3码，减伤20%、持续2秒。 冷却8秒；复选可提前交班一次（最多储备2次）。 | {"radius":4,"count":2,"taunt":1.2,"withdraw":3,"reduction":0.2,"duration":2,"cd":8} |
| O01 | orange | 绝境反攻 | 0／0 | 正式部队伤亡惨重时，发动整套救援。 | 正式部队伤亡惨重时，发动整套救援。 对应事件发生时有15%概率触发，成功后进入冷却；冷却结束不自动施放。 累计10名正式士兵阵亡触发：全队无敌3秒，核弹、坦克炮与雷神弹幕清场。 补回最多10名同家族同军衔正式士兵。 全队护盾＝100%最大生命、最低1500，持续12秒；V级英雄临援120秒。 整套冷却240秒，期间最多再存一组10人战损；临援不计数。 每种橙卡限领1张。 | {"deaths":10,"invulnerable":3,"cd":240,"cache":1,"tankTick":15,"tankCount":5,"tankFactor":0.6,"finishTick":36,"refill":10,"shield":1,"shieldMin":1500,"shieldLife":12,"heroLife":120,"heroRank":5} |
| O02 | orange | 轨道远征军 | 0／0 | 重装远征军临援入场，协同推进。 | 重装远征军临援入场，协同推进。 对应事件发生时有15%概率触发，成功后进入冷却；冷却结束不自动施放。 冷却45秒；全员V级，开路炮4发×70伤害。 0.25秒：雷霆支点、天罚炮台、末日过载，持续24秒。 4秒：豹石、虎式，持续22秒。 8秒：普通战巡，持续24秒。 雷神同泰坦降临强化；协同推进24秒。 每种橙卡限领1张。 | {"cd":45,"shots":[6,9,12,15],"damage":70,"radius":2,"thorTick":15,"tankTime":4,"cruiserTime":8,"thorLife":24,"tankLife":22,"cruiserLife":24,"window":24} |
| O03 | orange | 行星要塞空投 | 0／0 | 空投临时要塞，蓄炮并派出临援。 | 空投临时要塞，蓄炮并派出临援。 对应事件发生时有15%概率触发，成功后进入冷却；冷却结束不自动施放。 在3码阵地接敌2秒触发；冷却45秒，要塞持续30秒。 生命12000；护甲12；射程10；每0.75秒伤害90。 每损失1500生命蓄1炮，最多2发，间隔至少3秒。扫射2秒，贯穿12×2.4码；每0.25秒结算一次，总基础伤害640。 每炮派3名III级陆战队临援，持续12秒；离阵6码另派一次3人殿后。 每种橙卡限领1张。 | {"holdRadius":3,"holdTime":2,"cd":45,"land":0.35,"lifetime":30,"hp":12000,"armor":12,"range":10,"gap":45,"damage":90,"chargeHp":1500,"charges":2,"pierceCd":3,"length":12,"width":2.4,"pierceDamage":640,"sweepTime":2,"sweepGap":0.25,"sweepAngle":0.36,"marines":3,"rank":3,"marineLife":12,"leaveRadius":6} |

### 普通战列巡洋舰临援身份

| 身份 | HP／甲 | 对地／对空单发 | 周期秒 | 射程 | Faster移速 | 技能 |
| --- | --- | --- | --- | --- | --- | --- |
| battlecruiser | 550／3 | 8／5 | 0.1607 | 6 | 2.625 | 普通原武器，无大和英雄技能 |

以上战巡值为固定 SC2 来源基础值，实际临援再套本卡军衔与玩家统一适配。原版外形 BattlecruiserEX2；O03 为 PlanetaryFortress 演员指定 CommandCenter 模型＋Stand A 双炮形态。P05 由用户确认复用原版地堡，只阻敌与光环。

## 新规则：18名英雄

各族六选三身份，阵亡仍占身份名额。招募顺序绑定技能槽1／2／3；等级1—5，同名卡升级但不复活。新增技能数值是本作实验参数，不能据原模型名称声称为原版技能。

| ID | 种族 | 英雄 | HP／护盾 | 生命护甲 | 单发 × 发数 | 周期秒 | 射程／移速 | 普攻目标 | 属性 | 先天隐形 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| raynor | 人族 | 雷诺 | 9500／0 | 10 | 360 × 1 | 0.2 | 7.5／4 | both | Biological、Heroic | 否 |
| tychus | 人族 | 泰凯斯 | 11000／0 | 12 | 300 × 1 | 0.1 | 6.5／3.6 | both | Biological、Heroic | 否 |
| nova | 人族 | 诺娃 | 11000／1600 | 6 | 1100 × 1 | 0.5 | 10／4.8 | both | Biological、Heroic | 否 |
| swann | 人族 | 斯旺 | 10000／0 | 14 | 420 × 1 | 0.3 | 8／3.2 | ground | Biological、Heroic | 否 |
| tosh | 人族 | 托什 | 8500／0 | 8 | 480 × 1 | 0.3 | 8／4.3 | both | Biological、Heroic | 否 |
| yamato_battlecruiser | 人族 | 大和战列巡洋舰 | 22000／0 | 18 | 660 × 2 | 0.2 | 10／2.9 | both | Mechanical、Armored、Massive、Heroic | 否 |
| kerrigan | 虫族 | 凯瑞甘 | 18000／0 | 14 | 1800 × 1 | 0.2 | 1.8／4.5 | ground | Biological、Heroic | 否 |
| zagara | 虫族 | 扎加拉 | 13000／0 | 10 | 1150 × 1 | 0.2 | 8／3.8 | both | Biological、Heroic | 否 |
| dehaka | 虫族 | 德哈卡 | 23000／0 | 16 | 2100 × 1 | 0.25 | 2／3.6 | ground | Biological、Heroic | 否 |
| stukov | 虫族 | 斯托科夫 | 15000／0 | 12 | 1500 × 1 | 0.3 | 8／3.5 | both | Biological、Heroic | 否 |
| niadra | 虫族 | 妮雅德拉 | 14500／0 | 11 | 650 × 1 | 0.4 | 7／3.7 | both | Biological、Heroic | 否 |
| hots_leviathan | 虫族 | 利维坦 | 26000／0 | 18 | 2300 × 1 | 0.25 | 9／2.8 | both | Biological、Armored、Massive、Heroic | 否 |
| artanis | 神族 | 阿塔尼斯 | 11000／10000 | 15 | 550 × 2 | 0.28 | 1.8／3.9 | ground | Biological、Heroic | 否 |
| zeratul | 神族 | 泽拉图 | 8000／7000 | 8 | 800 × 1 | 0.24 | 1.6／5.2 | ground | Biological、Heroic | 是 |
| alarak | 神族 | 阿拉纳克 | 15000／8000 | 14 | 800 × 1 | 0.22 | 2／3.9 | ground | Biological、Heroic | 否 |
| fenix | 神族 | 菲尼克斯 | 11000／12000 | 15 | 950 × 1 | 0.25 | 9／3.5 | both | Mechanical、Armored、Heroic | 否 |
| vorazun | 神族 | 沃拉尊 | 8500／7500 | 9 | 550 × 1 | 0.28 | 1.8／4.8 | ground | Biological、Heroic | 是 |
| purifier_flagship | 神族 | 净化者旗舰 | 15000／16000 | 18 | 0 × 1 | 1 | 10／2.9 | none | Mechanical、Armored、Massive、Heroic | 否 |

| 英雄 | 主动技能 | 一级基础量 | 范围参数：射程／半径／长度／宽度 | 前摇或首个结算延迟秒 | 冷却秒 | 模型ID |
| --- | --- | --- | --- | --- | --- | --- |
| 雷诺 | 穿透射击 | 5060 | 12／0.5／12／1.4 | 0.2 | 12 | hero.raynor |
| 泰凯斯 | 手雷 | 4140 | 5／3.2／0／0 | 0.6 | 14 | hero.tychus |
| 诺娃 | 狙击 | 6900 | 12／0.5／12／1 | 0.35 | 18 | hero.nova |
| 斯旺 | 紧急抢修 | 0 | 7／0／0／0 | 1 | 30 | hero.swann |
| 托什 | 精神冲击 | 4600 | 10000／2.8／0／0 | 0.5 | 35 | hero.tosh |
| 大和战列巡洋舰 | 大和聚变炮 | 9200 | 11／2.8／0／0 | 1.25 | 25 | hero.yamato_battlecruiser |
| 凯瑞甘 | 灵能冲击 | 5520 | 11／0／11／2.2 | 0.5 | 12 | hero.kerrigan |
| 扎加拉 | 爆虫弹幕 | 2300 | 9／1.7／0／0 | 0.7 | 16 | hero.zagara |
| 德哈卡 | 原始吞噬 | 9660 | 3／0／0／0 | 0.35 | 20 | hero.dehaka |
| 斯托科夫 | 腐蚀弹 | 1840 | 9／3／0／0 | 0.25 | 16 | hero.stukov |
| 妮雅德拉 | 殖群复生 | 0 | 6／6／0／0 | 0 | 35 | hero.niadra |
| 利维坦 | 生体等离子风暴 | 2760 | 10／3.5／0／0 | 0.8 | 26 | hero.hots_leviathan |
| 阿塔尼斯 | 护盾复苏 | 0 | 6／6／0／0 | 0 | 24 | hero.artanis |
| 泽拉图 | 虚空斩 | 10120 | 3／1.2／0／0 | 0.25 | 18 | hero.zeratul |
| 阿拉纳克 | 毁灭波 | 5520 | 10／0／10／2.6 | 0.55 | 14 | hero.alarak |
| 菲尼克斯 | 太阳炮 | 5980 | 10／3.2／0／0 | 0.6 | 16 | hero.fenix |
| 沃拉尊 | 时间停滞 | 0 | 10／5.5／0／0 | 0.25 | 18 | hero.vorazun |
| 净化者旗舰 | 聚变核爆 | 7360 | 12／4／0／0 | 1.4 | 30 | elite.carrier.1 |

“一级基础量”依技能分别指单次伤害、每次治疗或每目标回盾，控制技能可为0；弹幕次数、持续伤害、合法目标及控制时长由技能执行器定义，不能将该列直接当作技能总伤害。18英雄固定成长见下表；技能伤害基数按skill/9200缩放。治疗、回盾、复生次数、控制和被动分别读取专属规则，不将它们错误地统一写为每级25%。复活价格250矿／100气×[1＋0.25×(等级−1)]，下一关部署且技能从完整冷却开始。

### 英雄I–V固定成长及光环

| 军衔 | 生命／原生盾倍率 | 单击倍率 | 周期倍率 | 额外生命护甲 | 被动量倍率 | 技能伤害基准 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 1 | 1 | 0 | 1 | 9200 |
| 2 | 1.35 | 1.2825 | 0.95 | 0.5 | 1.35 | 12880 |
| 3 | 1.7 | 1.53 | 0.9 | 1 | 1.7 | 16560 |
| 4 | 2.05 | 1.7425 | 0.85 | 1.5 | 2.05 | 20240 |
| 5 | 2.4 | 1.92 | 0.8 | 2 | 2.4 | 23920 |

三族18英雄采用相同固定成长曲线；基础量来自前表，不合并光环、科技、卡牌和独立护障。原有雷诺家族号令、扎加拉攻速/移动、利维坦近场生命以及实际治疗/回盾被动继续执行；阿塔尼斯原30%保护被40%替换一次。

| 英雄 | 现行足下光环规则 |
| --- | --- |
| 雷诺 | 战术号令：范围8内永久战斗友军武器伤害 +35%。 |
| 泰凯斯 | 火力压制：范围7内敌方战斗单位攻速 −35%，对 Boss 完整生效。 |
| 诺娃 | 锁定破绽：范围10内敌方战斗单位承受武器伤害 +40%，对 Boss 完整生效。 |
| 斯旺 | 工程护甲：范围8内永久机械战斗友军生命护甲 +6。 |
| 托什 | 精神压迫：范围8内敌方战斗单位武器伤害 −35%，对 Boss 完整生效。 |
| 大和战列巡洋舰 | 舰队节奏：范围10内永久战斗友军攻速 +40%。 |
| 凯瑞甘 | 刀锋意志：攻击＋50%、攻速＋30%、生命/原生盾＋35%、生命/盾护甲＋30%、移动＋25%；全队生物。 |
| 扎加拉 | 虫群围压：敌攻速－45%、武器伤害－30%、移动－50%；半径10，Boss完整生效。 |
| 德哈卡 | 原始威慑：敌武器伤害－50%、攻速－35%、移动－45%；半径9，Boss完整生效。 |
| 斯托科夫 | 感染破绽：受到武器伤害＋45%、实际生命治疗－50%；每秒瘟疫为入圈时最大生命的普通6%/精英3%/Boss1.2%；半径10。 |
| 妮雅德拉 | 殖群甲壳：生命＋60%、生命护甲＋10、每秒恢复最大生命3%；半径12。 |
| 利维坦 | 母巢律动：攻击＋20%、攻速＋60%、生命/原生盾＋20%、生命/盾护甲＋30%、移动＋25%；全队生物。 |
| 阿塔尼斯 | 达拉姆圣盾：原生盾上限＋60%、盾护甲＋10、生命护甲＋6、承受敌伤降低40%；半径12。 |
| 泽拉图 | 虚空裂隙：受到武器伤害＋60%、正生命/盾护甲－65%、已有百分比减伤相对降低30%；半径10，Boss完整。 |
| 阿拉纳克 | 高阶压制：敌武器伤害－45%、攻速－40%、移动－45%；半径10，Boss完整生效。 |
| 菲尼克斯 | 净化武库：攻击＋60%、攻速＋25%、生命＋25%、原生盾＋40%、生命/盾护甲＋30%、移动＋25%；全队机械。 |
| 沃拉尊 | 暗影迟滞：敌攻速－50%、武器伤害－30%、移动－50%；半径10，Boss完整生效。 |
| 净化者旗舰 | 矩阵共鸣：攻击＋30%、攻速＋50%、生命＋25%、原生盾＋50%、生命护甲＋30%、盾护甲＋40%、移动＋25%；全队原生盾友军。 |

游戏中显示足下效果，隐藏光环文字；此参考文档保留数值。身份相同取最强，不同英雄合格属性可相加；精英共享池取最强。永久身体、范围、来源存活、可见性、原生盾与生物/机械资格分别核对，真实子体只经母体继承一次；池变化保持伤损比例。

| 两族英雄配置ID | 当前队伍配置（执行器还实施资格、时钟与实际生命上限） |
| --- | --- |
| kerrigan | {"effectName":"刀锋意志","kind":"buff","radius":null,"stats":{"damage":0.5,"speed":0.3,"maxHp":0.35,"maxShield":0.35,"armorPct":0.3,"shieldArmorPct":0.3,"move":0.25}} |
| zagara | {"effectName":"虫群围压","kind":"debuff","radius":10,"stats":{"attackSlow":0.45,"weaponSuppression":0.3,"moveSlow":0.5},"bossControlScale":1} |
| dehaka | {"effectName":"原始威慑","kind":"debuff","radius":9,"stats":{"weaponSuppression":0.5,"attackSlow":0.35,"moveSlow":0.45},"bossControlScale":1} |
| stukov | {"effectName":"感染破绽","kind":"debuff","radius":10,"stats":{"vulnerability":0.45,"healingSuppression":0.5},"plague":{"ordinaryMaxHpPerSecond":0.06,"eliteMaxHpPerSecond":0.03,"bossMaxHpPerSecond":0.012,"period":1,"firstPulse":1}} |
| niadra | {"effectName":"殖群甲壳","kind":"buff","radius":12,"stats":{"maxHp":0.6,"armorFlat":10,"regenHpPerSecond":0.03}} |
| hots_leviathan | {"effectName":"母巢律动","kind":"buff","radius":null,"stats":{"damage":0.2,"speed":0.6,"maxHp":0.2,"maxShield":0.2,"armorPct":0.3,"shieldArmorPct":0.3,"move":0.25}} |
| artanis | {"effectName":"达拉姆圣盾","kind":"buff","radius":12,"stats":{"maxShield":0.6,"shieldArmorFlat":10,"armorFlat":6,"damageReduction":0.4}} |
| zeratul | {"effectName":"虚空裂隙","kind":"debuff","radius":10,"stats":{"vulnerability":0.6,"armorReduction":0.65,"defenseReduction":0.3}} |
| alarak | {"effectName":"高阶压制","kind":"debuff","radius":10,"stats":{"weaponSuppression":0.45,"attackSlow":0.4,"moveSlow":0.45},"bossControlScale":1} |
| fenix | {"effectName":"净化武库","kind":"buff","radius":null,"stats":{"damage":0.6,"speed":0.25,"maxHp":0.25,"maxShield":0.4,"armorPct":0.3,"shieldArmorPct":0.3,"move":0.25}} |
| vorazun | {"effectName":"暗影迟滞","kind":"debuff","radius":10,"stats":{"attackSlow":0.5,"weaponSuppression":0.3,"moveSlow":0.5},"bossControlScale":1} |
| purifier_flagship | {"effectName":"矩阵共鸣","kind":"buff","radius":null,"stats":{"damage":0.3,"speed":0.5,"maxHp":0.25,"maxShield":0.5,"armorPct":0.3,"shieldArmorPct":0.4,"move":0.25}} |

## 当前规则：90款唯一精英

每个家族同时最多一个精英身份，占一个普通名额；精英跳虫为一对两只身体；同局锁定一种变体。90项只读取三族正式精英规则与当前团队光环；旧模板、重复倍率和旧显示标签已删除。参数JSON来自运行源码，原设计JSON从不作为运行导入。

| ID | 名称 | 家族 | 机体 | 核心机制与当前队伍覆盖 | 机体/专属基础参数 | 模型ID |
| --- | --- | --- | --- | --- | --- | --- |
| marine.1 | 金属风暴 | 陆战队员 | assault | 持续开火在5秒内预热至4倍攻速，满速压制10秒后停火排热2秒。轻甲伤害×1.6，移动速度略降。 | {"moveFactor":0.9,"warmupSeconds":5,"attackSpeedIncrease":3,"maximumSeconds":10,"forcedCoolingSeconds":2,"lightDamageFactor":1.6} | elite.marine.1 |
| marine.2 | 精英杀手 | 陆战队员 | precision | 蓝色穿甲弹对精英造成3倍伤害、对Boss造成5倍伤害。I–V级闪避直接普通攻击的概率为12%／16%／20%／24%／28%。 | {"eliteDamageFactor":3,"bossDamageFactor":5,"dodgeByRank":[0.12,0.16,0.2,0.24,0.28]} | elite.marine.2 |
| marine.3 | 战场指挥官 | 陆战队员 | bulwark | 全队普通与精英陆战队员的生命、护盾、武器伤害、攻速、移速和护甲提高20%；同类指挥加成只生效一次。 | {"familyAttributeIncrease":0.2,"auraRadius":null} | elite.marine.3 |
| reaper.1 | 午夜死神 | 死神 | mobile | 每次攻击连续射出6发高速子弹，对轻甲造成1.8倍伤害；子弹逐发命中。 | {"shotsPerCycle":6,"lightDamageFactor":1.8,"moveFactor":1.4} | elite.reaper.1 |
| reaper.2 | 大枪管 | 死神 | precision | 进入战斗后的前10轮攻击强化至3倍伤害，重甲伤害额外×1.5；命中向周围2.6范围溅射50%伤害。脱战2秒重置。 | {"openingCycles":10,"openingDamageFactor":3,"splashFraction":0.5,"splashRadius":2.6,"armoredDamageFactor":1.5,"outOfCombatSeconds":2} | elite.reaper.1 |
| reaper.3 | 孤星猎手 | 死神 | bulwark | 死神家族仅保留这一名永久战士，吸收其他死神；精英可重复获取，成长贡献翻倍，不继承技能。普通Ⅰ级死神计1点，高军衔折算更多。保留前期成长，每点再增加基础伤害和生命各1%；攻速每点+0.5%（最多+100%），移速每点+0.15%（最多+35%），额外护甲渐近10点。其他兵种与英雄照常保留。 | {"familyOnly":true,"absorbAttributesOnly":true,"growthK":20,"dpsAsymptoteFactor":4,"hpAsymptoteFactor":5,"armorAsymptoteAdd":10,"eliteContributionFactor":2,"damageHpPerPoint":0.01,"attackSpeedPerPoint":0.005,"attackSpeedCap":1,"movePerPoint":0.0015,"moveCap":0.35} | elite.reaper.1 |
| hellion.1 | 长炎 | 恶火 | assault | 火焰射程提高至4倍，沿窄幅直线灼烧地面目标；对轻甲造成1.8倍伤害。恶蝠形态同样延长火焰攻击距离。 | {"lengthIncrease":3,"lightDamageFactor":1.8,"widthFactor":1,"attackRangeFactor":4} | elite.hellion.1 |
| hellion.2 | 地狱骑士 | 恶火 | assault | 火焰半径为普通恶火／恶蝠对应形态的2/3，覆盖前方150°扇面；对轻甲造成1.8倍伤害。恶蝠形态保留扇面喷火。 | {"fanDegrees":150,"lengthIncrease":-0.3333333333333333,"lightDamageFactor":1.8,"attackRangeFactor":0.6666666666666666} | elite.hellion.2 |
| hellion.3 | 布雷车 | 恶火 | mobile | 每12秒部署2枚大型追踪雷，最多保留8枚；发现6范围内地面敌人后出土并以6速度追击。I级爆炸1200、半径4.2，随后两次每秒180残火；随军衔强化。 | {"minePeriod":12,"mineCount":2,"mineDamageI":1200,"mineRadius":4.2,"fireSeconds":2,"fireDamagePerSecondI":180,"activeMineLimit":8,"chaseSpeed":6,"detectionRadius":6} | elite.hellion.3 |
| marauder.1 | 震撼弹专家 | 劫掠者 | assault | 重型震撼弹在接触区压低敌方攻击速度、移动与攻击伤害。 三项独立状态，同来源刷新；Boss控制强度减半；攻击伤害降低不改固定技能/百分比伤害，不能永久归零。 | {"radius":3.2,"seconds":3,"attackSpeedReduction":0.35,"moveReduction":0.45,"attackDamageReduction":0.3,"bossControlFactor":0.5} | elite.marauder.1 |
| marauder.2 | 破甲精英 | 劫掠者 | precision | 范围穿甲榴弹削弱敌人护甲，为全队打开重甲目标。 百分比作用于正护甲，不把护甲压成负数；来源同类取强值；原生盾甲按同样比例，生命/盾减伤分开。 | {"radius":3,"armorReductionByRank":[0.4,0.45,0.5,0.55,0.6],"seconds":5} | elite.marauder.2 |
| marauder.3 | 拒绝者 | 劫掠者 | bulwark | 每周期三枚小范围榴弹组成弹幕，命中有机会推开冲锋者。 一次周期最多推同敌一次；按合法路径推，墙边缩短；Boss/领主免位移改短减速；无递归反弹。 | {"shells":3,"packetFraction":0.65,"radius":2,"knockbackChance":0.35,"knockbackDistance":2,"knockbackInternalSeconds":1,"bossMoveReduction":0.2,"bossSlowSeconds":1} | elite.marauder.3 |
| tank.1 | 豹石 | 攻城坦克 | mobile | 保持机动时仍使用攻城炮，保留原生攻城弹与溅射；不能切换至驻扎形态，仍受攻城炮最小射程限制。 | {"weaponMode":"siege","moveFactor":1.3,"canFireMoving":true,"hasSiegeToggle":false} | elite.tank.1 |
| tank.2 | 虎式 | 攻城坦克 | precision | 驻扎后攻击速度和炮弹伤害均提高至2倍，射程提高至3倍；移动形态保留机动，但不发射攻城炮。 | {"weaponMode":"siege","siegeDamageIncrease":1,"siegeAttackSpeedIncrease":1,"siegeRangeIncrease":2,"canFireMoving":false} | elite.tank.2 |
| tank.3 | 毁灭者 | 攻城坦克 | precision | 驻扎炮击的爆炸面积扩大至5倍，原有各档溅射伤害保留；爆点1秒后造成一次50%炮击伤害的残火，同一炮手的残火对同一目标每秒最多一次。 | {"weaponMode":"siege","blastIncrease":4,"blastInterpretation":"AREA_USER_CONFIRMED","fireSeconds":1,"fireDamageFraction":0.5,"blastAreaFactor":5,"blastRadiusFactor":2.23606797749979} | elite.tank.3 |
| thor.1 | 雷霆支点 | 雷神 | bulwark | 每第3轮对地攻击引发4范围震击，额外造成2倍本轮伤害并减速40%持续2秒，Boss减速减半。6范围永久机械友军额外获得4护甲。 | {"quakeEveryCycles":3,"quakeDamageFraction":2,"quakeRadius":4,"enemyMoveReduction":0.4,"slowSeconds":2,"allyArmorAdd":4,"allyRadius":6} | elite.thor.1 |
| thor.2 | 天罚炮台 | 雷神 | precision | 对重甲空军造成3倍伤害，命中向3范围其他空军溅射60%；连续锁定同一空中目标3秒后攻速翻倍，换目标或脱战后重新锁定。 | {"airArmoredDamageFactor":3,"lockSeconds":3,"lockAttackSpeedIncrease":1,"splashFraction":0.6,"splashRadius":3} | elite.thor.1 |
| thor.3 | 末日过载 | 雷神 | assault | 持续交战4秒蓄力后进入8秒过载，武器伤害提高至3倍；随后4秒冷却，再次循环。换目标不会跳过蓄力。 | {"chargeSeconds":4,"overdriveSeconds":8,"overdriveDpsFactor":3,"coolingSeconds":4,"coolingDpsFactor":1,"moveFactor":0.8} | elite.thor.1 |
| viking.1 | 苍穹猎鹰 | 维京 | mobile | 首次对空攻击追加一对导弹，合计额外造成150%单发伤害；连续攻击同一空军每轮增加35%伤害，最多5层，换目标清除层数。 | {"lockStacks":5,"damagePerStack":0.35,"openingMissileFraction":1.5,"moveFactor":1.25} | elite.viking.1 |
| viking.2 | 钢铁落锤 | 维京 | bulwark | 真实降落完成后造成4范围冲击，I级伤害1600、冷却12秒；地面形态武器伤害翻倍，额外获得5护甲。受阻时等待落点腾出。 | {"landingDamageI":1600,"landingRadius":4,"landingCooldown":12,"assaultDpsFactor":2,"assaultArmorAdd":5} | elite.viking.1 |
| viking.3 | 双相王牌 | 维京 | assault | 真实形态转换完成后强化下10轮攻击至2.5倍，并获得相当于最大生命35%的6秒有限屏障；共用14秒触发冷却。 | {"empoweredCycles":10,"empoweredDpsFactor":2.5,"barrierMaxHp":0.35,"barrierSeconds":6,"triggerCooldown":14} | elite.viking.1 |
| banshee.1 | 报丧女妖 | 女妖 | support | 8范围内可见敌人的正护甲降低40%，已有减伤效果相对降低25%；不会消除免疫或有限屏障。 | {"radius":8,"armorReduction":0.4,"defenseReduction":0.25} | elite.banshee.1 |
| banshee.2 | 瘟疫女妖 | 女妖 | support | 7范围持续污染敌方战斗单位，每秒按进入范围时的最大生命造成3%／3.5%／4%／4.5%／5%伤害；敌精英减半，Boss与领主仅承受五分之一。 | {"radius":7,"ordinaryMaxHpPerSecondByRank":[0.03,0.035,0.04,0.045,0.05],"eliteMaxHpPerSecondFactor":0.5,"bossMaxHpPerSecondFactor":0.2,"secondsPerPulse":1} | elite.banshee.1 |
| banshee.3 | 振奋女妖 | 女妖 | mobile | 脱战2秒后为下次交战蓄能，8秒蓄满；I级满蓄能造成5范围2600伤害，随军衔强化。脱战期间永久战斗友军移动速度提高30%。 | {"teamMoveIncrease":0.3,"chargeSeconds":8,"chargeMaximumI":2600,"blastRadius":5,"outOfCombatSeconds":2} | elite.banshee.1 |
| medivac.1 | 战场女武神 | 医疗运输机 | bulwark | 治疗一个伤员；8范围永久战斗友军生命提高35%，额外获得5护甲。同类指挥加成只生效一次，进出范围保持生命比例。 | {"radius":8,"allyHpIncrease":0.35,"allyArmorAdd":5} | elite.medivac.1 |
| medivac.2 | 精英救护 | 医疗运输机 | support | 同时用医疗束治疗最多5名伤员，优先照顾生命比例最低者。治疗生物单位为全效，机械单位为三分之一；按实际恢复消耗能量。 | {"healTargets":5,"range":8,"energyPerActualHealFactor":1} | elite.medivac.2 |
| medivac.3 | 微光护盾 | 医疗运输机 | support | 治疗一个伤员；伤员最近2秒开火或受伤时，每实际恢复1生命额外生成1.2有限屏障，最高为其最大生命50%，持续6秒。 | {"shieldPerEffectiveHealFraction":1.2,"shieldMaxTargetHpFraction":0.5,"shieldSeconds":6,"range":8,"combatEntry":"EFFECTIVE_HEAL_TO_ALLY_ATTACKING_OR_ENEMY_DAMAGED_WITHIN_2_SECONDS"} | elite.medivac.3 |
| science_vessel.1 | 铁幕研究员 | 科技球 | support | 以绿色纳米迷雾修复最多3名伤员。每实际恢复1生命额外生成1.5有限屏障，最高为伤员最大生命60%，持续7秒；机械单位全效、生物单位三分之一。 | {"repairTargets":3,"range":8,"barrierPerEffectiveRepair":1.5,"barrierMaxHp":0.6,"barrierSeconds":7} | elite.science_vessel.1 |
| science_vessel.2 | 辐照工程师 | 科技球 | support | 纳米迷雾修复最多2名伤员；每10秒对8范围生物敌人施加6秒辐照，I级每秒对3范围生物敌人造成380伤害，随军衔强化，辐照跟随宿主。 | {"radiationCooldown":10,"radiationSeconds":6,"radiationDpsI":380,"radiationRadius":3,"repairTargets":2,"range":8} | elite.science_vessel.1 |
| science_vessel.3 | 磁脉冲主宰 | 科技球 | support | 纳米迷雾修复最多3名伤员；每14秒释放5范围EMP，I级削去最多2400护盾并抽掉60%当前能量，随军衔强化护盾伤害。敌方攻速降低30%持续4秒，Boss减半；无护盾时不会转为生命伤害。 | {"empCooldown":14,"empRadius":5,"shieldDamageI":2400,"energyDrainFraction":0.6,"attackSpeedReduction":0.3,"debuffSeconds":4,"repairTargets":3,"range":8} | elite.science_vessel.1 |
| zergling.1 | 裂爪狂潮 | 跳虫 | assault | 双身体交替撕咬；连续出手逐层叠加狂潮，打出远超普通虫群的近战密度。 两个真实身体共享狂潮层数，各自武器周期；不复制第三身体；幸存再生仍按900步。 | {"stacks":8,"attackSpeedPerStack":0.3,"stackExpireSeconds":2,"lightDamageFactor":1.5} | elite.zergling.1 |
| zergling.2 | 噬甲獠牙 | 跳虫 | precision | 双身体同一周期连续命中后撕裂护甲，第三次啃咬释放处决伤害。 按身体真实周期计数；处决替换该次伤害，非额外四击；Boss可破甲不能秒杀，不打空军。 | {"armorReduction":0.5,"armorSeconds":4,"finisherEveryCycles":3,"finisherDamageFactor":4,"armoredDamageFactor":1.6} | elite.zergling.1 |
| zergling.3 | 共生血巢 | 跳虫 | bulwark | 双身体分摊伤害，攻击吸收养分；一体存活维持另一体再生。 分摊不能回环；按有效生命伤吸血，不能吸盾/无敌；900步保留，任一体都死仍丧失名额。 当前队伍项覆盖：全队跳虫攻击、攻速、生命、原生盾、生命/盾护甲、移动各＋20%；主武器零甲持续输出×1.44。 | {"sharedDamageFraction":0.5,"lifeStealFraction":0.25,"survivorRegrowSteps":900,"regrowHpFraction":0.6} | elite.zergling.1 |
| baneling.1 | 灾厄酸核 | 爆虫 | assault | 自爆伤害三倍、酸爆覆盖扩展，爆后存活但停顿五秒。 仅玩家爆虫存活；停顿不能通过升级/读档跳过；酸爆一次，无法对空，不把爆炸当免费技能连发。 | {"explosionDamageFactor":3,"radiusFactor":1.8,"postExplosionStopSeconds":5} | elite.baneling.1 |
| baneling.2 | 腐土播种者 | 爆虫 | precision | 爆心留下腐土，五秒休眠期间继续侵蚀范围内地面敌军。 腐土逐秒按实在范围敌人结算，同源取强值；Boss允许固定伤害，无永久百分比蒸发。 | {"explosionDamageFactor":2,"acidGroundSeconds":5,"acidDpsI":420,"acidRadius":4,"postExplosionStopSeconds":5} | elite.baneling.1 |
| baneling.3 | 甲壳反应堆 | 爆虫 | bulwark | 受到攻击积累酸压，爆炸释放储压并把部分威力变成自身再生。 只积累实际承受敌伤，不收无敌阻止量/友伤；储压一次消费，固定上限可被击杀，爆后同样停五秒。 | {"storedDamageFraction":0.5,"storedDamageMaxHpFraction":2,"explosionDamageFactor":1.8,"healMaxHpFraction":0.35,"postExplosionStopSeconds":5} | elite.baneling.1 |
| roach.1 | 深壳堡垒 | 蟑螂 | bulwark | 血量越低甲壳越硬，濒危时自动钻地短时修复后出土。 自动钻地为明确新变体行为；受侦测仍可被击杀，钻地不攻击；不取消指令或无限躲避Boss。 | {"lowHpThreshold":0.35,"lowHpArmorAdd":8,"burrowSeconds":3,"burrowCooldown":18,"burrowHealMaxHpPerSecond":0.12} | elite.roach.1 |
| roach.2 | 穿甲酸喉 | 蟑螂 | precision | 同目标连续酸击逐层软化重甲，第六发喷出高浓酸。 六发循环，转火清酸层；高浓酸替换第六发主伤，不把层数和四倍再无限相乘。 | {"stacks":5,"damagePerStack":0.3,"burstEveryCycles":6,"burstDamageFactor":4,"burstRadius":2.5} | elite.roach.1 |
| roach.3 | 反噬菌甲 | 蟑螂 | assault | 受到近战攻击反射腐蚀，攻击命中后再生增强，成为能输出的生体前线。 反伤以实际受伤包为基数，无递归；只反近战敌人，不能让远程或空军无成本受伤。 | {"retaliationDamageFraction":0.6,"retaliationRadius":2,"retaliationInternalSeconds":0.5,"attackRegenMaxHpPerSecond":0.04,"regenSeconds":4} | elite.roach.1 |
| ravager.1 | 连囊炮手 | 破坏者 | assault | 胆汁技能一次投出三枚，沿同一目标区域分段砸落。 三枚独立预警/落点，重叠允许三次实际伤害；仍需原胆汁技能解锁，不把普攻重复当技能。 | {"bileCount":3,"bilePacketFraction":1,"bileInterval":0.3,"bileCooldownFactor":0.75,"bileBaseDamageI":1200,"bileBaseCooldown":12} | elite.ravager.1 |
| ravager.2 | 破城酸星 | 破坏者 | precision | 胆汁变为超重酸星，对重甲/建筑增伤并短时降低正护甲。 胆汁冷却不缩；体积与延迟保留，建筑/重甲倍率取一次；不是打Boss生命百分比。 | {"bileDamageFactor":4,"bileRadiusFactor":1.5,"armoredAndBuildingDamageFactor":1.5,"armorReduction":0.5,"armorSeconds":5,"bileBaseDamageI":1200,"bileBaseCooldown":12} | elite.ravager.1 |
| ravager.3 | 腐蚀雨幕 | 破坏者 | support | 胆汁落点形成六秒酸雨，侵蚀并迟滞地面密集敌群。 本机雨区重叠取强值，敌人离区即停止收益；普攻对空能力不改变雨区只打地面的边界。 当前队伍项覆盖：半径8持续范围：敌正生命/盾护甲－45%，已有百分比减伤相对降低25%。 | {"rainSeconds":6,"rainRadius":4,"rainDpsI":380,"moveReduction":0.45,"bossMoveReduction":0.2,"bileBaseDamageI":1200,"bileBaseCooldown":12} | elite.ravager.1 |
| hydralisk.1 | 千针风暴 | 刺蛇 | assault | 每周期五根实体骨针形成窄锥，主目标承受全部实际命中骨针。 单周期最多3.5倍主伤；五根针不能各触发一轮五针，地空同原合法层。 | {"needles":5,"needleDamageFraction":0.7,"coneDegrees":35,"rangeAdd":2} | elite.hydralisk.1 |
| hydralisk.2 | 裂甲长棘 | 刺蛇 | precision | 重型骨棘贯穿敌阵，对装甲主目标提高伤害并穿过后排。 首目标全包，后排每敌一次80%；地空贯穿分层，不隔山射击。 | {"armoredDamageFactor":2.5,"pierceLength":12,"pierceWidth":1.2,"secondaryDamageFraction":0.8} | elite.hydralisk.1 |
| hydralisk.3 | 毒囊猎手 | 刺蛇 | support | 主击把毒囊植入敌人，连续植入加强缓释毒伤并在敌人死亡时传播。 每来源最多四层；死亡传播只传播剩余一层且不再传播；Boss不传播，固定毒伤仍可用。 当前队伍项覆盖：每层毒囊附带受到武器伤害＋5%，4层上限＋20%；继发1层仅＋5%。 | {"poisonStacks":4,"poisonSeconds":5,"poisonDpsPerStackI":120,"spreadRadius":4,"spreadTargets":4} | elite.hydralisk.1 |
| queen.1 | 母巢女王 | 虫后 | bulwark | 护育光环提高生物战斗友军生命和再生，自己以厚壳稳住后方。 再生只恢复HP；原45秒注卵与同舱一次保留，不把战斗光环兑换额外免费经济。 当前队伍项覆盖：半径9，生命＋45%、生命护甲＋6、每秒恢复最大生命2%。 | {"radius":8,"allyHpIncrease":0.4,"allyRegenMaxHpPerSecond":0.02,"allyArmorAdd":4} | elite.queen.1 |
| queen.2 | 输血主母 | 虫后 | support | 输血改成多目标连续治疗，救回正在失血的生体阵线。 每个目标实际缺血封顶；消耗原输血能量来源，零能量不空放；机械不可受生物输血。 当前队伍项覆盖：原输血实际恢复后给予6秒：受到生命治疗＋30%，武器实际生命伤吸血15%，每体每秒吸血最多自身最大生命10%。 | {"healTargets":5,"healDpsI":240,"range":8,"channelSeconds":4,"healCooldown":12} | elite.queen.1 |
| queen.3 | 毒巢守卫 | 虫后 | precision | 攻击登记巢毒，受伤友军附近的敌人优先被毒刺压制。 优先级不制造新追敌移动指令；Boss控制减半；不把毒刺封锁写成无限眩晕。 当前队伍项覆盖：半径8持续范围：武器伤害－30%、攻速－35%、移动－45%；Boss各半效。 | {"venomDamageFactor":2,"venomMoveReduction":0.5,"venomAttackSpeedReduction":0.3,"venomSeconds":3,"venomRadius":3} | elite.queen.1 |
| lurker.1 | 三脊穿心 | 潜伏者 | assault | 埋地下每周期沿三条扇向释放真实刺脊，中央敌人可被三线交会命中。 需埋地；每条独立交集，未在交会处只中一/两条；不以动画给三倍虚假全场伤害。 | {"spineLines":3,"fanDegrees":40,"lineDamageFactor":1,"pierceLength":12} | elite.lurker.1 |
| lurker.2 | 地裂巨刺 | 潜伏者 | precision | 每第四周期发出超长巨刺，击穿重甲并掀动地面敌人。 巨刺替换该周期；Boss慢速半效、不能掀飞；需地面连通/视线，无空中伤害。 | {"everyCycles":4,"giantDamageFactor":5,"giantLength":18,"giantWidth":2.2,"moveReduction":0.6,"slowSeconds":2} | elite.lurker.1 |
| lurker.3 | 潜巢伏击者 | 潜伏者 | mobile | 埋地转场更快，第一次伏击前三个周期带高额伤害和护壳。 十二秒触发内置冷却，钻出钻入不无限重开；未埋地依旧不能发刺。 | {"burrowTimeFactor":0.4,"openingCycles":3,"openingDamageFactor":4,"barrierMaxHp":0.4,"barrierSeconds":5,"triggerCooldown":12} | elite.lurker.1 |
| mutalisk.1 | 六翼回旋 | 异龙 | assault | 一枚刃虫最多六次反弹，后几跳保持高强度清空散群。 同一敌人最多一次命中；有六个合法邻敌才兑现全部，不把六跳全算单体。 | {"bouncePackets":[1,0.8,0.65,0.5,0.4,0.3],"bounceRadius":5} | elite.mutalisk.1 |
| mutalisk.2 | 绞杀翼群 | 异龙 | precision | 三枚刃虫同时攻击一个目标，反弹削弱但主目标可承受三重绞杀。 三枚各有实际命中，共三倍主包；转火/飞行不能刷弹次，无虚假第四身体。 | {"glaives":3,"mainPacketFraction":1,"bouncePackets":[0.35,0.15],"armoredDamageFactor":1.5} | elite.mutalisk.1 |
| mutalisk.3 | 血羽迁徙 | 异龙 | mobile | 脱战积蓄血羽护壳，进战前三秒高速吸血，随后恢复平常循环。 需要完整储能才最大护壳；进战消耗且不重复叠；吸血只主目标有效生命伤。 当前队伍项覆盖：来源脱战2秒后，全队生物移速＋30%；入战按真实储能比例给半径8内5名其他友军最多15%生命护障，4秒，团队触发间隔12秒。 | {"outOfCombatSeconds":2,"chargeSeconds":6,"barrierMaxHp":0.8,"openingSeconds":3,"openingAttackSpeedIncrease":2,"lifeStealFraction":0.35} | elite.mutalisk.1 |
| corruptor.1 | 蚀空锁喉 | 腐化者 | precision | 对同一空中目标持续喷酸越久越强，最终形成重甲腐蚀锁。 换目标重置充能；无法攻击地面，不能把锁定爆发复制给地面Boss。 | {"lockSeconds":4,"maximumDamageFactor":4,"airArmoredDamageFactor":1.5,"armorReduction":0.45,"armorSeconds":4} | elite.corruptor.1 |
| corruptor.2 | 空巢铁卫 | 腐化者 | bulwark | 护翼光环替附近空中友军承受部分直接敌伤，并靠厚甲支撑空战。 分摊量每秒有自身HP预算，不递归分摊；不是替地面全队无敌，友军真实HP伤先减少才记收益。 当前队伍项覆盖：新半径9属性场：生命/原生盾＋35%、生命/盾护甲＋6、攻速＋25%；原半径7分担继续。 | {"radius":7,"redirectFraction":0.3,"redirectMaxHpPerSecond":0.2,"selfDamageReduction":0.25} | elite.corruptor.1 |
| corruptor.3 | 腐空瘟囊 | 腐化者 | support | 击中空军种下腐空囊，宿主死亡时爆炸并给附近空军补一个毒囊。 排除Boss/领主传播；每来源每目标一囊，继发囊不再传播，地面不受伤。 | {"poisonSeconds":5,"poisonDpsI":260,"deathExplosionI":1800,"deathRadius":4.5,"spreadTargets":3} | elite.corruptor.1 |
| ultralisk.1 | 暴君镰刃 | 雷兽 | assault | 宽镰每第三击释放三倍撕裂，切断轻甲前排。 第三击替换而非额外三击；仍近战到位，不能通过墙/空军；大扇形只命中真实覆盖。 | {"thirdDamageFactor":3,"cleaveDegrees":170,"cleaveRangeFactor":1.8,"lightDamageFactor":1.5} | elite.ultralisk.1 |
| ultralisk.2 | 不灭甲兽 | 雷兽 | bulwark | 满壳承伤积蓄甲盾，跌破生命阈值时消耗盾壳恢复并短暂稳住。 敌人可一次打穿触发阈值；护壳不是复活，冷却保存；不从免伤量储蓄，不永久免疫。 | {"damageStoredFraction":0.4,"storedMaxHpFraction":0.8,"triggerHpThreshold":0.3,"healMaxHpFraction":0.5,"triggerCooldown":25,"damageReduction":0.35,"reductionSeconds":5} | elite.ultralisk.1 |
| ultralisk.3 | 原始踏碎者 | 雷兽 | precision | 短距冲锋结束踩碎地面，随后六秒以双倍攻速追猎重甲。 冲锋沿合法通道、撞墙截断；Boss不被击飞，冲锋不能穿崖/瞬移到落点。 | {"chargeCooldown":12,"chargeDistance":6,"stompDamageI":2200,"stompRadius":4,"attackSpeedIncrease":1,"empoweredSeconds":6,"armoredDamageFactor":1.5} | elite.ultralisk.1 |
| zealot.1 | 誓刃狂徒 | 狂热者 | assault | 双刃连击逐层点燃战意，满层后每第三击扩大为灵能斩面。 两刃仍是一个武器周期；伤害只来自实在斩面，战意两秒无攻击清除；不新增对空。 | {"stacks":6,"attackSpeedPerStack":0.35,"cleaveEveryCycles":3,"cleaveRadius":3,"cleaveFraction":1.5} | elite.zealot.1 |
| zealot.2 | 光盾卫士 | 狂热者 | bulwark | 受敌伤破盾时触发短反击窗口，近战斩击恢复有限原生盾。 只由敌伤击破原生盾触发，临时盾消失不触发；回盾按缺口和每秒预算封顶。 | {"shieldBreakCooldown":14,"retaliationDamageFactor":3,"retaliationSeconds":4,"shieldPerEffectiveDamageFraction":0.35,"shieldRestoreMaxPerSecondFraction":0.15} | elite.zealot.1 |
| zealot.3 | 裂阵先锋 | 狂热者 | mobile | 冲锋触敌时横扫落点，前三个周期每击都撕裂敌阵。 合法冲锋路径、不得隔墙触发；前三次连击是实际攻击周期，冷却不被脱战抹掉。 当前队伍项覆盖：全队狂热者攻击、攻速、生命、原生盾、生命/盾护甲、移动各＋20%；主武器零甲持续输出×1.44。 | {"chargeDamageI":1800,"chargeRadius":3.5,"openingCycles":3,"openingDamageFactor":3,"chargeCooldown":10} | elite.zealot.1 |
| adept.1 | 双相战刃 | 使徒 | assault | 同一周期发出实体刃与延迟相位刃，第二刃击中原落点才伤害。 回响用冻结落点，不凭残像必中；每个原周期一个回响、不递归趣味卡；无法对空。 | {"echoDelay":0.3,"echoDamageFactor":1.5,"lightDamageFactor":1.6} | elite.adept.1 |
| adept.2 | 晨星巡猎 | 使徒 | mobile | 脱战后首个目标承受四周期突袭，随后靠高机动绕开近战。 脱战只按真实开火空窗；不新增必须手动影子切换，不靠攻击动画重置冷却。 | {"outOfCombatSeconds":2,"openingCycles":4,"openingDamageFactor":3,"moveFactor":1.35,"rangeAdd":2} | elite.adept.1 |
| adept.3 | 裂光共振 | 使徒 | precision | 攻击标记敌人，第四次命中令标记爆裂并波及轻甲群。 第五倍包替换第四发主伤，邻敌只吃一包；本机标记不被别家兵反复兑换。 | {"hitsRequired":4,"resonanceDamageFactor":5,"resonanceRadius":3.5,"markSeconds":5} | elite.adept.1 |
| stalker.1 | 虚空连射 | 追猎者 | assault | 持续锁定同一敌人使晶体连射成型，第四周期发射三连主弹。 三弹各真实飞行，共3.6倍该周期；切换不清累计周期但不刷新冷却，地空合法层保持。 | {"burstEveryCycles":4,"burstShots":3,"burstDamageFactor":1.2,"rangeAdd":2} | elite.stalker.1 |
| stalker.2 | 裂隙刺客 | 追猎者 | mobile | 合法闪现后六次武器周期高爆发，并获得有限相位护障。 保留手动闪现与地形校验；无自动传送，无武器/CD刷新；触发有十二秒独立冷却。 | {"empoweredCycles":6,"empoweredDamageFactor":3,"barrierMaxShieldFraction":0.8,"barrierSeconds":5,"triggerCooldown":12} | elite.stalker.1 |
| stalker.3 | 晶棘破甲 | 追猎者 | precision | 晶体弹穿过目标正护甲的一部分，并对重甲形成穿透线。 忽略正护甲为自身包规则，不改变全队敌甲；生命/盾分别算，不能忽略敌伤免疫。 | {"positiveArmorIgnoreFraction":0.7,"armoredDamageFactor":2.5,"pierceLength":10,"secondaryFraction":0.8} | elite.stalker.1 |
| sentry.1 | 光穹织者 | 哨兵 | support | 守护者护盾升级为稳定织盾阵，圈内原生盾持续修复。 实际缺原生盾才恢复，消耗原能量；无原生盾不虚构治疗；与普通守护盾同通道取强值。 当前队伍项覆盖：新增常驻半径9：生命＋20%、原生盾＋40%、生命护甲＋3、盾护甲＋5。 | {"radius":7,"shieldRestorePerSecondI":180,"targets":7,"damageReduction":0.25} | elite.sentry.1 |
| sentry.2 | 静滞监察者 | 哨兵 | support | 每个控制周期短暂停住范围普通敌人，Boss仅降攻速与移速。 敌人停滞期间本稿可受伤；同名停滞仅刷新有限期限，不叠加时长；Boss不完全停止；能源不足不施放。 当前队伍项覆盖：半径8持续范围：武器伤害－30%、攻速－35%、移动－45%；Boss各半效。 | {"controlCooldown":14,"controlRadius":4,"ordinaryStasisSeconds":2.5,"bossSlow":0.25} | elite.sentry.1 |
| sentry.3 | 折射惩戒 | 哨兵 | precision | 敌伤被本体护盾实际吸收后储存折射，下一次武器周期释放穿透束。 敌伤经护甲后实际盾损才存入，不能从回盾/无敌无限刷；束伤不再次充能。 | {"storedShieldDamageFraction":0.7,"storedLimitMaxShieldFraction":2,"releaseCooldown":3,"beamLength":10,"beamWidth":1.6} | elite.sentry.1 |
| immortal.1 | 破城判官 | 不朽者 | precision | 反甲双炮越打同一重甲越强，屏障耗尽时下一炮为重判。 重判只一次且不与锁定再多层递归；Boss取合法重甲属性，不把建筑/巨型当重甲。 | {"armoredDamageFactor":3,"lockStacks":4,"damagePerStack":0.25,"barrierBreakNextDamageFactor":1.5} | elite.immortal.1 |
| immortal.2 | 永恒壁垒 | 不朽者 | bulwark | 屏障规模大增，被打破后短时恢复原生盾并保护自身前线位置。 屏障触发沿既有条件，新增破屏反应有独立冷却；有限屏障不等于斯旺无敌。 | {"barrierFactor":4,"barrierBreakShieldRestoreFraction":0.5,"damageReduction":0.3,"reductionSeconds":4,"triggerCooldown":16} | elite.immortal.1 |
| immortal.3 | 引力裁决 | 不朽者 | support | 反甲炮在主目标周围生成短引力区，把地面杂兵收拢给后排清场。 每三秒一个牵引区；合法路径，Boss/领主免拉只减速；对空不生成拉地面效果。 当前队伍项覆盖：半径8：生命/盾护甲＋5，承受直接武器伤害降低15%。 | {"gravityRadius":4,"pullDistance":2,"pullCooldown":3,"splashFraction":0.8} | elite.immortal.1 |
| colossus.1 | 焚天双束 | 巨像 | assault | 双束沿地面持续扫灼，第二秒后把同一目标灼成高热。 高热逐目标计时、离束重置；同源火区不叠，不解除巨像可被对空攻击的弱点。 | {"heatSeconds":2,"maximumDamageFactor":3,"lineWidthFactor":1.8,"fireSeconds":2,"fireDpsI":220} | elite.colossus.1 |
| colossus.2 | 地平线切割 | 巨像 | precision | 射程和切割长度扩大，以窄双束远距贯穿敌人纵队。 射程/长度二倍，宽度变窄；视线障碍仍挡，不从地图外无成本开火。 | {"rangeIncrease":1,"lengthIncrease":1,"armoredDamageFactor":2.5,"widthFactor":0.75} | elite.colossus.1 |
| colossus.3 | 震慑行者 | 巨像 | bulwark | 双束每第四周期释放一次广域震慑，延缓近敌进攻并重构自己护盾。 第四周期额外冲击只一包，Boss控制减半；回盾按缺口，不每个命中敌人恢复一次。 | {"everyCycles":4,"shockDamageFactor":2,"shockRadius":5,"moveReduction":0.5,"attackSpeedReduction":0.3,"seconds":2,"shieldRestoreFraction":0.15} | elite.colossus.1 |
| high_templar.1 | 风暴执政 | 高阶圣堂武士 | precision | 灵能风暴覆盖加大，同一风暴脉冲更密、更强。 总伤只提高2.5倍，更密脉冲分拆该预算，不再乘2；保留能量、前置与合法目标。 | {"stormDamageFactor":2.5,"stormRadiusFactor":1.6,"stormPulsePeriodFactor":0.5,"totalStormDamageMultiplier":2.5,"stormBaseTotalI":1200,"stormBaseCooldown":12} | elite.high_templar.1 |
| high_templar.2 | 反馈先知 | 高阶圣堂武士 | support | 优先抽取消耗敌方能量并转成灵能伤害，额外给高危目标固定反馈。 无能量敌人只受固定包；Boss不凭身份虚构能量，反馈总额冻结消耗一次。 当前队伍项覆盖：反馈实际命中后，受到武器伤害＋25%，持续6秒。 | {"feedbackCooldown":12,"feedbackRadius":4,"energyDamageRatio":6,"fixedFeedbackDamageI":1600,"energyDrainFraction":1} | elite.high_templar.1 |
| high_templar.3 | 静电织网 | 高阶圣堂武士 | support | 每次风暴形成静电织网，圈内敌人攻速降低，友方能量缓慢回流。 不叠同源织网，Boss攻速减半；能量按各自上限，只给既有能量战斗身体。 当前队伍项覆盖：新增半径8持续范围：正生命/盾护甲－45%，已有百分比减伤相对降低25%。 | {"webSeconds":6,"webRadius":5,"attackSpeedReduction":0.4,"allyEnergyPerSecond":6,"allyTargets":7} | elite.high_templar.1 |
| phoenix.1 | 离子六翼 | 凤凰 | assault | 空战每周期发射六枚离子弹，以高速压制轻型空军。 普通为双弹，六枚是三倍周期弹次；没有地面普通武器，引力仍沿合法地面目标。 | {"shotsPerCycle":6,"lightDamageFactor":1.6,"moveFactor":1.2} | elite.phoenix.1 |
| phoenix.2 | 引力狩猎者 | 凤凰 | support | 同时维持两个合法引力目标，悬空目标接受更强己方离子打击。 只对原规则可举目标；Boss/领主不悬空，不能凭举起给建筑开对空射击资格。 | {"gravityTargets":2,"liftSeconds":4,"liftDamageFactor":3,"gravityCooldown":10} | elite.phoenix.1 |
| phoenix.3 | 相位突击翼 | 凤凰 | mobile | 脱战储存一次相位冲击，进战首六周期以三倍离子火力突袭。 六秒脱战储能才护障完整，开火消耗；没有自动闪现/穿墙，无无限护障叠加。 当前队伍项覆盖：来源脱战2秒后，全队原生盾友军移速＋30%；入战按储能比例给半径8内5名其他友军最多20%原生盾护障，6秒，团队触发间隔12秒。 | {"outOfCombatSeconds":2,"openingCycles":6,"openingDamageFactor":3,"barrierMaxShieldFraction":0.75,"chargeSeconds":6} | elite.phoenix.1 |
| void_ray.1 | 棱光处刑舰 | 虚空辉光舰 | precision | 同目标持续束流五秒后进入五倍棱镜处刑。 转火/两秒无合法束流重置；不能把新五倍再乘旧模板同类充能，直接替换。 | {"chargeSeconds":5,"maximumDamageFactor":5,"armoredDamageFactor":1.5,"moveFactor":0.8} | elite.void_ray.1 |
| void_ray.2 | 裂光分束舰 | 虚空辉光舰 | assault | 主束旁分出三条辅助束，同时压制附近其他敌人。 主目标1.5倍，三个不同邻敌各普通主包75%；不对同一目标叠四束，不递归复制束流。 | {"secondaryTargets":3,"secondaryFraction":0.75,"secondaryRadius":5,"mainDamageFactor":1.5} | elite.void_ray.1 |
| void_ray.3 | 能量虹吸舰 | 虚空辉光舰 | bulwark | 束流有效伤害回充自身原生盾，满盾溢出形成有限临时护障。 不吸无敌/未命中包，治疗溢出预算不可再回盾；临时护障不改变原生盾上限。 | {"shieldPerEffectiveDamageFraction":0.3,"shieldPerSecondMaxFraction":0.18,"barrierMaxShieldFraction":0.8,"barrierSeconds":6} | elite.void_ray.1 |
| carrier.1 | 蜂群指挥舰 | 航母 | assault | 八架真实截击机围攻，连续锁定后进入蜂群超载。 每架独立所属身体；只存活出勤子机计火力；数量与攻速四倍峰值，不给母舰假普攻。 | {"interceptors":8,"childAttackSpeedIncrease":1,"overdriveSeconds":6,"overdriveCooldown":18} | elite.carrier.1 |
| carrier.2 | 重矛母舰 | 航母 | precision | 四架截击机改为重型穿甲火力，每第四周期追加一次重矛包。 重矛追加一次已增强主包，单周期峰值九倍对甲；技能强度不从虚假新增模型/轰炸机计算。 | {"interceptors":4,"childDamageFactor":2.5,"childArmoredDamageFactor":1.8,"heavyEveryCycles":4,"heavyPacketFraction":1} | elite.carrier.1 |
| carrier.3 | 圣盾巡航舰 | 航母 | bulwark | 母舰盾损先由有限矩阵分担，所属截击机回收时真实维修重整。 只有实际回到母舰近处且不攻击的子机维修；不满血传送重生，不改变其他航母/英雄所属权。 当前队伍项覆盖：生命＋30%、原生盾＋40%、攻速＋25%、生命/盾护甲＋5，半径10。 | {"parentDamageReduction":0.3,"interceptorHpFactor":2.5,"returnHealPerSecondFraction":0.15,"childDpsFactor":1.5,"repairRange":3} | elite.carrier.1 |

| 机体 | 相对普通V生命 | 相对普通V输出 | 额外护甲I | 移速倍率 | 治疗倍率 |
| --- | --- | --- | --- | --- | --- |
| assault | 1.8 | 1.6 | 3 | 1 | 1 |
| precision | 1.7 | 1.8 | 1 | 1 | 1 |
| bulwark | 3 | 1.5 | 7 | 1 | 1 |
| mobile | 1.9 | 1.6 | 2 | 1.15 | 1 |
| support | 2.4 | 1.5 | 3 | 1 | 3 |

| 军衔 | 输出／治疗成长 | 生命成长 | 额外护甲成长 | 能量倍率 |
| --- | --- | --- | --- | --- |
| 1 | 1 | 1 | 0 | 5 |
| 2 | 1.35 | 1.3 | 0.5 | 6 |
| 3 | 1.7 | 1.6 | 1 | 7 |
| 4 | 2.05 | 1.9 | 1.5 | 8 |
| 5 | 2.4 | 2.2 | 2 | 9 |

I级机体以普通V为基准；以上成长仅描述机体层。专属包、周期、付费子机、有限治疗、技能护障、存储伤害与队伍增益由实际执行器结算一次。精英永久死亡后重招从一级开始，沿用本局已锁定路径。皮肤来源和能力是两个维度，不能据皮肤声称对应原版技能。

| 两族精英配置ID | 当前队伍配置 |
| --- | --- |
| zergling.3 | {"effectName":"血巢号令","kind":"buff","radius":null,"stats":{"damage":0.2,"speed":0.2,"maxHp":0.2,"maxShield":0.2,"armorPct":0.2,"shieldArmorPct":0.2,"move":0.2}} |
| ravager.3 | {"effectName":"腐蚀气溶胶","kind":"debuff","radius":8,"stats":{"armorReduction":0.45,"defenseReduction":0.25}} |
| hydralisk.3 | {"effectName":"毒囊裂隙","kind":"conditional-debuff","radius":null,"stats":{"vulnerabilityPerStack":0.05},"trigger":{"maxStacks":4,"duration":5,"secondaryStacks":1},"rangeMode":"EXISTING_POISON_TARGETS_NOT_GLOBAL_FIELD"} |
| queen.1 | {"effectName":"母巢护育","kind":"buff","radius":9,"stats":{"maxHp":0.45,"armorFlat":6,"regenHpPerSecond":0.02}} |
| queen.2 | {"effectName":"鲜血共生","kind":"conditional-buff","radius":8,"stats":{"receivedHealing":0.3,"weaponLifeLeech":0.15},"trigger":{"duration":6,"leechMaxHpPerSecond":0.1,"requiresEffectiveHpHeal":true,"maxTargets":5}} |
| queen.3 | {"effectName":"巢毒压制","kind":"debuff","radius":8,"stats":{"weaponSuppression":0.3,"attackSlow":0.35,"moveSlow":0.45},"bossControlScale":0.5} |
| mutalisk.3 | {"effectName":"迁徙血羽","kind":"conditional-buff","radius":null,"stats":{"move":0.3},"trigger":{"outOfCombatSeconds":2,"chargeSeconds":6,"entryRadius":8,"maxTargets":5,"barrierMaxHp":0.15,"barrierSeconds":4,"entryCooldown":12}} |
| corruptor.2 | {"effectName":"护翼巢域","kind":"buff","radius":9,"stats":{"maxHp":0.35,"maxShield":0.35,"armorFlat":6,"shieldArmorFlat":6,"speed":0.25}} |
| zealot.3 | {"effectName":"先锋战旗","kind":"buff","radius":null,"stats":{"damage":0.2,"speed":0.2,"maxHp":0.2,"maxShield":0.2,"armorPct":0.2,"shieldArmorPct":0.2,"move":0.2}} |
| sentry.1 | {"effectName":"光穹矩阵","kind":"buff","radius":9,"stats":{"maxHp":0.2,"maxShield":0.4,"armorFlat":3,"shieldArmorFlat":5}} |
| sentry.2 | {"effectName":"静滞力场","kind":"debuff","radius":8,"stats":{"weaponSuppression":0.3,"attackSlow":0.35,"moveSlow":0.45},"bossControlScale":0.5} |
| immortal.3 | {"effectName":"引力护阵","kind":"buff","radius":8,"stats":{"armorFlat":5,"shieldArmorFlat":5,"directWeaponReduction":0.15}} |
| high_templar.2 | {"effectName":"反馈暴露","kind":"conditional-debuff","radius":4,"stats":{"vulnerability":0.25},"trigger":{"duration":6}} |
| high_templar.3 | {"effectName":"离子解构场","kind":"debuff","radius":8,"stats":{"armorReduction":0.45,"defenseReduction":0.25}} |
| phoenix.3 | {"effectName":"相位航路","kind":"conditional-buff","radius":null,"stats":{"move":0.3},"trigger":{"outOfCombatSeconds":2,"chargeSeconds":6,"entryRadius":8,"maxTargets":5,"barrierMaxShield":0.2,"barrierSeconds":6,"entryCooldown":12}} |
| carrier.3 | {"effectName":"圣盾航阵","kind":"buff","radius":10,"stats":{"maxHp":0.3,"maxShield":0.4,"speed":0.25,"armorFlat":5,"shieldArmorFlat":5}} |

虫后输血为有限六秒生命恢复/吸取；入圈护障固定原始额度与冷却；斯托科夫瘟疫冻结入圈最大生命并等待一秒首跳。Boss抑制与硬控免疫按各机制独立执行。

## 当前规则：165个天赋节点

每族资源管理、强化士兵、军队管控各16节点／41可购级，微操7节点／17可购级；四线共用80点玩家等级。每买一级只占1点，资源依层收费。主线第1—7层每级依次1／1／1／2／1／3／5资源；微操依次1／3／3／6／3／6／10资源。主线满额41点／59资源，微操满额17点／64资源。

前置依已批准的逐级节点图校验；上一层最低投入门槛依次为0／2／5／5／3／5／2点。不同种族的对象与效果逐节点独立定义，不把原版三主线替换成新列。

每族三份预设，共九份；只有一个活跃方案实际扣资源。局外按已花金额全额洗点、切换预设；开局冻结当前种族和天赋，读档使用战局快照。英雄与临时单位按逐节点对象规则处理，截击机仅继承母航母明确指定的输出和微操一次。

### 人族 · 资源管理

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | T-R01 | SCV救星 | 3 | 1／1 | scv_savior | 无 | 每次成功救援一个工人救援目标，额外2／3／4名SCV；每个救援目标只触发一次；不加目标数量或救援成功率。 |
| 2 | T-R02 | 采集大师 | 3 | 1／1 | mining_master | R01满 | 本族被动矿与气收入分别＋20%／40%／60%；不乘拾取、过关、退款或永久资源。 |
| 2 | T-R03 | 刷新爱好者 | 3 | 1／1 | reroll_fan | R01满 | 每次付费建筑／强化刷新基础矿价−20／40／60，最终最低10矿；完整顺序见3.2。 |
| 2 | T-R04 | 节约建材 | 3 | 1／1 | frugal_build | R01满 | 修建及兵种、技能、攻防系统解锁费用−15%／30%／45%；不含后续六次攻防升级。 |
| 3 | T-R05 | 高效回收 | 3 | 1／1 | recycle | R02满 | 拾取矿气的实际收入＋25%／50%／75%；对同一拾取对象一次；不增加掉落概率。 |
| 3 | T-R06 | 我就看看 | 3 | 1／1 | window_shop | R03满 | 每窗口提供1／2／3次发展与购物共享免费刷新；无基础章免费次数；成功刷新推进共享计数，不结转。 |
| 3 | T-R07 | 这是谁的房子 | 3 | 1／1 | free_house | R04满 | 修建及解锁购买20%／40%／60%免单；需先有付款资格，不作用后续攻防升级；双建第二座仍付款。 |
| 4 | T-R08 | 清扫战场 | 2 | 1／2 | battlefield_cleaner | R05满 | 矿气资源自动拾取半径为基础2倍／4倍；不改变救援、卡牌拾取、侦测或攻击距离。 |
| 4 | T-R09 | 这次消费免单 | 2 | 1／2 | free_purchase | R06满 | 每窗口提供1／2次购物免单，可用于普通商品、主组精英和英雄；跨刷新页保留、不结转；不能抵扣精英特约。 |
| 4 | T-R10 | 双倍建造 | 2 | 1／2 | double_build | R07满 | 可重复生产设施购买时30%／60%再建1座并支付第二座完整折后价；两座独立产能；先检查设施上限。 |
| 5 | T-R11 | 奖金增加 | 3 | 1／1 | bonus_income | R08满 | 关卡结算矿、气奖励分别＋15%／30%／45%；不乘永久资源，不对同一关收据重复发。 |
| 5 | T-R12 | 永久折扣 | 3 | 1／1 | permanent_discount | R09满 | 本局未来矿气购买价−10%／20%／30%；与R04相乘。范围、刷新下限及正价最低1见3.2。 |
| 5 | T-R13 | 一次完工 | 3 | 1／1 | instant_tech | R10满 | 每座新设施33%／66%／99%免费完成同路线一个合法项目：标记目标、当前产出技能、攻防系统、较低攻防（同级先武器）、未解锁兵种、其他技能；无合法项目不掷骰。 |
| 6 | T-R14 | 出金大师 | 2 | 1／3 | rarity_master | 第1／2级：第五层1／2项满 | 每次合格击杀橙色0.5%／1%、紫色1%／2%，独立于普通掉落；建议各自独立判定并可同次双掉（TAL-D08已批准）；不改卡池或旧选项。 |
| 6 | T-R15 | 精英教室 | 2 | 1／3 | elite_classroom | 第1／2级：第五层2／3项满 | 每名正常付费兵营枪兵／劫掠者／死神身体20%／40%成为同家族合法紫色精英；不适用工厂／星港；回退规则见5.2。 |
| 7 | T-R16 | 英雄支援 | 1 | 1／5 | hero_support | R14满；R15满；第五层≥2项满 | 开局从雷诺、泰凯斯、诺娃、斯旺、托什中选1名二级英雄免费部署；占三身份中的第一席；不额外给英雄卡。 |

### 人族 · 强化士兵

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | T-S01 | 高级武装 | 3 | 1／1 | advanced_arms | 无 | 战斗组伤害、最大生命、生命护甲、移速、攻速、合法生命治疗输出各＋7.5%／15%／22.5%；护甲按已有值乘算，不凭空加基础护甲。 |
| 2 | T-S02 | 武器升级 | 3 | 1／1 | weapon_upgrade | S01满 | 战斗组普攻直接伤害与已有属性附伤＋7.5%／15%／22.5%；不增强技能、治疗或新造弹道。 |
| 2 | T-S03 | 护甲提升 | 3 | 1／1 | armor_upgrade | S01满 | 战斗组护甲结算后的伤害再减少6%／12%／18%；普攻和技能均受影响；转移伤害不再次减伤。 |
| 2 | T-S04 | 轻量化护甲 | 3 | 1／1 | light_armor | S01满 | 战斗组基础移动速度＋7.5%／15%／22.5%；碰撞半径、模式移动限制与目标层不变。 |
| 3 | T-S05 | 爆头 | 3 | 1／1 | headshot | S02满 | 战斗组每次主武器攻击7.5%／15%／22.5%暴击；该次普通武器直接伤害×1.75；技能、持续伤害及衍生溅射不暴击。 |
| 3 | T-S06 | 生物护甲 | 3 | 1／1 | bio_shield | S03满 | 生物组获得独立附加盾，上限为修正后最大生命15%／30%／45%；受敌伤后5秒未再受伤，每秒回附加盾上限3%；不恢复生命。 |
| 3 | T-S07 | 经验老兵 | 3 | 1／1 | veteran_dodge | S04满 | 战斗组被一次普通武器攻击命中时4.5%／9%／13.5%闪避该次直接命中；地面预警、技能、范围溅射和持续伤害不能闪避。 |
| 4 | T-S08 | 快速攻击 | 2 | 1／2 | rapid_attack | S05满 | 战斗组普通攻击速度＋12%／24%；改变攻击周期，不增加技能频率，不清当前武器冷却。 |
| 4 | T-S09 | 爱人的护符 | 2 | 1／2 | lovers_charm | S06满 | 普通组遭遇未被前序保护化解的致死时33%／66%保留1生命；每人每关至多成功1次，不保护英雄、紫色精英、自爆或退役。 |
| 4 | T-S10 | 整备队伍 | 2 | 1／2 | team_share | S07满 | 普通与永久精英身体把最终生命伤害20%／40%均摊给半径8内活着的同家族伙伴；含同家族精英，无伙伴不转移。总伤害不减，详见5.4。 |
| 5 | T-S11 | 大火力 | 3 | 1／1 | big_firepower | S08满 | 战斗组普通武器直接伤害与已有属性附伤再＋15%／30%／45%；与S01、S02同伤害类相加后乘一次；不作用技能。 |
| 5 | T-S12 | 超级肉 | 3 | 1／1 | super_meat | S09满 | 战斗组最大生命＋15%／30%／45%；增加上限保留已损失生命；不提高护盾，不给复活。 |
| 5 | T-S13 | 长跑冠军 | 3 | 1／1 | marathon | S10满 | 战斗组移动速度再＋7.5%／15%／22.5%；与S01、S04同类相加，不让架起坦克移动。 |
| 6 | T-S14 | 精英培训 | 2 | 1／3 | elite_training | S11满＋S12满 | 普通组军衔上限由5变6／7；不直接升级，不改变紫色精英或英雄五级上限，所有培养仍经过统一容量检查。 |
| 6 | T-S15 | 死战不退 | 2 | 1／3 | last_stand | S12满＋S13满 | 普通组每关首次未被其他保护化解的致死，维持1生命10／18秒；期间不可治疗、回盾或再次保命，时间到必死；不抵消自爆。 |
| 7 | T-S16 | 星际战士 | 1 | 1／5 | star_warrior | S14满＋S15满 | 军衔≥5普通身体，每消耗5个名额正常付费同家族增援进阶I—V；三方向突击／坚守／机动的逐阶效果及收据见5.5；不是紫色精英，不增加身体。 |

### 人族 · 军队管控

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | T-A01 | 熟练部队 | 3 | 1／1 | skilled_troop | 无 | 每名完成救援的普通乘员5%／10%／15%额外升1军衔；付费或免费均可；仍受本人上限及预付款培养容量限制。 |
| 2 | T-A02 | 经验总结 | 3 | 1／1 | experience_summary | A01满 | 普通组造成的合格击杀，击杀者以2%／4%／6%概率升1军衔；无容量或已满级不掷骰；与A05/A08汇成一次晋升判定。 |
| 2 | T-A03 | 补充成员 | 3 | 1／1 | reinforcement | A01满 | 每次合格击杀2%／4%／6%生成1名已入编本族家族的免费普通救援乘员；需击败守军；全队成功后冷却45战斗秒，详见5.3。 |
| 2 | T-A04 | 规整部队 | 3 | 1／1 | orderly_army | A01满 | 军衔≥2普通组致死时5%／10%／15%降1级后以新最大生命50%存活；每人每关至多成功1次；不保英雄／精英。 |
| 3 | T-A05 | 战例复盘 | 3 | 1／1 | battle_review | A02满 | 合格普通击杀晋升概率再＋2／4／6个百分点；成功后优先同家族最低军衔合法成员，军衔相同按实体ID；只升一名。 |
| 3 | T-A06 | 征召网络 | 3 | 1／1 | conscript_network | A03满 | A03免费普通救援身体最大生命＋15%／30%／45%，作为该身体来源标签保存至死亡；不增强免费守军或付费乘员。 |
| 3 | T-A07 | 荣誉档案 | 3 | 1／1 | honor_archive | A04满 | A04降级存活恢复比例由50%提高至70%／85%／100%新最大生命；不是另外再次治疗，不作用S09/S15。 |
| 4 | T-A08 | 传授经验 | 2 | 1／2 | teach_experience | A05满 | 击杀者家族存在活着的永久紫色精英时，A02/A05合并晋升概率再＋4／8个百分点；临时精英和战术进阶不能充当导师。 |
| 4 | T-A09 | 自我成长 | 2 | 1／2 | self_growth | A06满 | 每累计240／120秒战斗时间，使1名活着且未满5级的永久紫色精英升1级；最低等级优先、ID破同分；无目标该次跳过，不存储次数。 |
| 4 | T-A10 | 寻找精英 | 2 | 1／2 | find_elites | A06满 | 第3/6/9/12/15关、18关胜利后选择无尽整备时及无尽每4轮，额外1／2张付费精英特约；完整事务见3.1，不按钱包过滤。 |
| 5 | T-A11 | 优势部队 | 3 | 1／1 | advantage_army | A08满 | 战斗组武器原有轻甲／重甲／生物等属性附加伤害＋15%／30%／45%；只改bonusDamage项，不乘基础伤害，不创造新克制。 |
| 5 | T-A12 | 增殖部队 | 3 | 1／1 | proliferate | A09满 | 合格击杀1%／2%／3%生成1名Rank 5临时枪兵或劫掠者；存活30秒，全队同时上限1／2／3；选择和排除见5.6。 |
| 5 | T-A13 | 坦克支援 | 3 | 1／1 | tank_support | A10满 | 每75／50／35秒触发8秒支援，每秒1／2／3道坦克炮击与等量医疗艇治疗；不造实体，精确伤害／治疗／预约见5.7。 |
| 6 | T-A14 | 精英侦察 | 2 | 1／3 | elite_scout | A10满 | 每成功救出一个SCV救援目标10%／20%生成1个同族合法精英救援权；R01额外SCV不再各掷骰，无合法对象或容量不掷骰。 |
| 6 | T-A15 | 雇佣兵先生 | 2 | 1／3 | mercenary | A11≥1＋A13≥1 | 每180／90秒召来1名Rank 5临时紫色精英，存活80秒；只从已解锁枪兵／劫掠者／死神中按5.6选；死亡后本周期不补。 |
| 7 | T-A16 | 扩充队伍 | 1 | 1／5 | expanded_squad | 第五层≥2项满 | 每个普通家族身体上限5→7，精英仍占其家族普通位；5家族和3英雄身份不变，未入编家族预付身体上限同步为7。 |

### 人族 · 微操大师

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | T-M01 | 队伍整齐 | 3 | 1／1 | tidy_squad | 无 | 战斗组落后锚点超过8／6／4距离时追赶移速＋15%／30%／45%；追赶倍率最高1.45，不穿墙、不自动切模式、不打断交火停步。 |
| 2 | T-M02 | 高手射程 | 3 | 1／3 | range_master | M01满 | 战斗组合法普通武器射程＋5%／10%／15%，含近战接敌距离；技能、治疗、最小射程不变，仍检查地形阻隔。 |
| 3 | T-M03 | 技能回复 | 3 | 1／3 | skill_recovery | M02满 | 推进、G侦测、本族英雄主动、兴奋剂等有计时冷却的手动能力冷却−10%／20%／30%，总冷却倍率最低0.5；模式耗时不算冷却。 |
| 4 | T-M04 | 空投玩家 | 2 | 1／6 | airlift | M03满 | 冷却180／90秒，准备2秒；朝当前移动目的地转移全体合法地面成员，集结中心最远16码；保留伤损与原移动命令，无目标或落地失败静默且不耗冷却，见5.8。 |
| 5 | T-M05 | 快速部署 | 3 | 1／3 | quick_siege | M04满 | 坦克架收、恶火/恶蝠、维京、雷神有时长的手动模式切换耗时−33%／66%／99%，最短0.25秒；不自动切换，不缩武器冷却。 |
| 6 | T-M06 | 走A之王 | 2 | 1／6 | stutter_king | M05满 | 战斗组移动瞄准转向速度×1.75／2.5；合法移动开火机会50%／100%；武器原冷却不变，架起坦克不可移动，光束/持续引导不绕过自身锁定。 |
| 7 | T-M07 | 这是APM么 | 1 | 1／10 | apm_master | M06满 | 主武器一次攻击额外发射1次115%威力直接命中，合计2次；共用一次冷却和暴击判定；不复制溅射／穿透／弹射／技能／治疗／掉落，见5.9。 |

### 虫族 · 资源管理

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Z-R01 | 工蜂救星 | 3 | 1／1 | scv_savior | 无 | 每次成功救援一个工人救援目标，额外2／3／4名工蜂；不增加虫卵、不要求注卵，不复制救援事件。 |
| 2 | Z-R02 | 采集大师 | 3 | 1／1 | mining_master | R01满 | 本族被动矿与气收入分别＋20%／40%／60%；不乘拾取、过关、退款或永久资源。 |
| 2 | Z-R03 | 刷新爱好者 | 3 | 1／1 | reroll_fan | R01满 | 每次付费建筑／强化刷新基础矿价−20／40／60，最终最低10矿；完整顺序见3.2。 |
| 2 | Z-R04 | 巢群建材 | 3 | 1／1 | frugal_build | R01满 | 修建及兵种、技能、攻防系统解锁费用−15%／30%／45%；不含后续六次攻防升级。 |
| 3 | Z-R05 | 高效回收 | 3 | 1／1 | recycle | R02满 | 拾取矿气的实际收入＋25%／50%／75%；对同一拾取对象一次；不增加掉落概率。 |
| 3 | Z-R06 | 我就看看 | 3 | 1／1 | window_shop | R03满 | 每窗口提供1／2／3次发展与购物共享免费刷新；无基础章免费次数；成功刷新推进共享计数，不结转。 |
| 3 | Z-R07 | 这是谁的房子 | 3 | 1／1 | free_house | R04满 | 修建及解锁购买20%／40%／60%免单；需先有付款资格，不作用后续攻防升级；双建第二座仍付款。 |
| 4 | Z-R08 | 清扫战场 | 2 | 1／2 | battlefield_cleaner | R05满 | 矿气资源自动拾取半径为基础2倍／4倍；不改变救援、卡牌拾取、侦测或攻击距离。 |
| 4 | Z-R09 | 这次消费免单 | 2 | 1／2 | free_purchase | R06满 | 每窗口提供1／2次购物免单，可用于普通商品、主组精英和英雄；跨刷新页保留、不结转；不能抵扣精英特约。 |
| 4 | Z-R10 | 双生巢群 | 2 | 1／2 | double_build | R07满 | 购买新孵化设施时30%／60%再建1座并支付第二座完整折后价；两座序列与产能独立；不复制唯一科技建筑、巢穴或蜂巢升级。 |
| 5 | Z-R11 | 奖金增加 | 3 | 1／1 | bonus_income | R08满 | 关卡结算矿、气奖励分别＋15%／30%／45%；不乘永久资源，不对同一关收据重复发。 |
| 5 | Z-R12 | 永久折扣 | 3 | 1／1 | permanent_discount | R09满 | 本局未来矿气购买价−10%／20%／30%；与R04相乘。范围、刷新下限及正价最低1见3.2。 |
| 5 | Z-R13 | 成熟巢群 | 3 | 1／1 | instant_tech | R10满 | 每座新设施33%／66%／99%免费完成同路线一个合法项目：标记目标、当前产出技能、攻防系统、较低攻防（同级先武器）、未解锁兵种、其他技能；无合法项目不掷骰。 |
| 6 | Z-R14 | 出金大师 | 2 | 1／3 | rarity_master | 第1／2级：第五层1／2项满 | 每次合格击杀橙色0.5%／1%、紫色1%／2%，独立于普通掉落；建议各自独立判定并可同次双掉（TAL-D08已批准）；不改卡池或旧选项。 |
| 6 | Z-R15 | 精英孵育 | 2 | 1／3 | elite_classroom | 第1／2级：第五层2／3项满 | 每名正常付费基础序列的跳虫／爆虫／蟑螂／虫后身体20%／40%成为合法同家族精英；跳虫双生逐身体判定，爆虫完整配方只判定最终体一次。 |
| 7 | Z-R16 | 虫群领袖 | 1 | 1／5 | hero_support | R14满；R15满；第五层≥2项满 | 开局从凯瑞甘、扎加拉、德哈卡、斯托科夫、妮雅德拉中选1名二级英雄免费部署；占第一英雄身份；菌毯增益仍只应用其固有效果一次。 |

### 虫族 · 强化士兵

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Z-S01 | 进化武装 | 3 | 1／1 | advanced_arms | 无 | 战斗组伤害、最大生命、生命护甲、移速、攻速、合法治疗输出各＋7.5%／15%／22.5%；治疗含虫后输血及英雄生命治疗，不增强回能或重复乘菌毯。 |
| 2 | Z-S02 | 武器升级 | 3 | 1／1 | weapon_upgrade | S01满 | 战斗组普攻直接伤害与已有属性附伤＋7.5%／15%／22.5%；不增强技能、治疗或新造弹道。 |
| 2 | Z-S03 | 护甲提升 | 3 | 1／1 | armor_upgrade | S01满 | 战斗组护甲结算后的伤害再减少6%／12%／18%；普攻和技能均受影响；转移伤害不再次减伤。 |
| 2 | Z-S04 | 轻量化护甲 | 3 | 1／1 | light_armor | S01满 | 战斗组基础移动速度＋7.5%／15%／22.5%；碰撞半径、模式移动限制与目标层不变。 |
| 3 | Z-S05 | 爆头 | 3 | 1／1 | headshot | S02满 | 战斗组每次主武器攻击7.5%／15%／22.5%暴击；该次普通武器直接伤害×1.75；技能、持续伤害及衍生溅射不暴击。 |
| 3 | Z-S06 | 共生甲壳 | 3 | 1／1 | bio_shield | S03满 | 生物组获得最大生命15%／30%／45%的独立甲壳缓冲；受敌伤5秒后每秒恢复缓冲上限3%；不是生命再生、不能被输血填充，不改蟑螂固有再生。 |
| 3 | Z-S07 | 经验老兵 | 3 | 1／1 | veteran_dodge | S04满 | 战斗组被一次普通武器攻击命中时4.5%／9%／13.5%闪避该次直接命中；地面预警、技能、范围溅射和持续伤害不能闪避。 |
| 4 | Z-S08 | 快速攻击 | 2 | 1／2 | rapid_attack | S05满 | 战斗组普通攻击速度＋12%／24%；改变攻击周期，不增加技能频率，不清当前武器冷却。 |
| 4 | Z-S09 | 爱人的护符 | 2 | 1／2 | lovers_charm | S06满 | 普通组遭遇未被前序保护化解的致死时33%／66%保留1生命；每人每关至多成功1次，不保护英雄、紫色精英、自爆或退役。 |
| 4 | Z-S10 | 共生分担 | 2 | 1／2 | team_share | S07满 | 普通与永久精英身体的最终生命伤害20%／40%分给半径8内活着同家族伙伴；不同跳虫身体可分担，爆虫自爆不分担；同源伤害只转移一次。 |
| 5 | Z-S11 | 大火力 | 3 | 1／1 | big_firepower | S08满 | 战斗组普通武器直接伤害与已有属性附伤再＋15%／30%／45%；与S01、S02同伤害类相加后乘一次；不作用技能。 |
| 5 | Z-S12 | 超级肉 | 3 | 1／1 | super_meat | S09满 | 战斗组最大生命＋15%／30%／45%；增加上限保留已损失生命；不提高护盾，不给复活。 |
| 5 | Z-S13 | 长跑冠军 | 3 | 1／1 | marathon | S10满 | 战斗组移动速度再＋7.5%／15%／22.5%，与S01/S04同类相加；不使埋地潜伏者移动，不重复应用菌毯倍率。 |
| 6 | Z-S14 | 精英培训 | 2 | 1／3 | elite_training | S11满＋S12满 | 普通组军衔上限由5变6／7；不直接升级，不改变紫色精英或英雄五级上限，所有培养仍经过统一容量检查。 |
| 6 | Z-S15 | 死战不退 | 2 | 1／3 | last_stand | S12满＋S13满 | 普通组每关首次未被其他保护化解的致死，维持1生命10／18秒；期间不可治疗、回盾或再次保命，时间到必死；不抵消自爆。 |
| 7 | Z-S16 | 原始进化 | 1 | 1／5 | star_warrior | S14满＋S15满 | 军衔≥5普通身体，每5个名额付费同家族最终进化体进阶I—V；选裂爪／厚甲／迅捷，数值见5.5；不消耗免费虫、不送中间体，爆虫爆后进阶真实丢失。 |

### 虫族 · 军队管控

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Z-A01 | 成熟虫群 | 3 | 1／1 | skilled_troop | 无 | 每名救援完成的普通最终体5%／10%／15%额外升1军衔；跳虫按身体分别判定，爆虫／破坏者／潜伏者只在最终体一次判定。 |
| 2 | Z-A02 | 经验总结 | 3 | 1／1 | experience_summary | A01满 | 普通组造成的合格击杀，击杀者以2%／4%／6%概率升1军衔；无容量或已满级不掷骰；与A05/A08汇成一次晋升判定。 |
| 2 | Z-A03 | 补充成员 | 3 | 1／1 | reinforcement | A01满 | 每次合格击杀2%／4%／6%生成1名已入编本族家族的免费普通救援乘员；需击败守军；全队成功后冷却45战斗秒，详见5.3。 |
| 2 | Z-A04 | 规整部队 | 3 | 1／1 | orderly_army | A01满 | 军衔≥2普通组致死时5%／10%／15%降1级后以新最大生命50%存活；每人每关至多成功1次；不保英雄／精英。 |
| 3 | Z-A05 | 战例复盘 | 3 | 1／1 | battle_review | A02满 | 合格普通击杀晋升概率再＋2／4／6个百分点；成功后优先同家族最低军衔合法成员，军衔相同按实体ID；只升一名。 |
| 3 | Z-A06 | 巢群征召 | 3 | 1／1 | conscript_network | A03满 | A03免费救援虫族最终体最大生命＋15%／30%／45%；不额外赠同批第二跳虫，不把进化前体再当一次免费乘员。 |
| 3 | Z-A07 | 荣誉档案 | 3 | 1／1 | honor_archive | A04满 | A04降级存活恢复比例由50%提高至70%／85%／100%新最大生命；不是另外再次治疗，不作用S09/S15。 |
| 4 | Z-A08 | 传授经验 | 2 | 1／2 | teach_experience | A05满 | 击杀者家族存在活着的永久紫色精英时，A02/A05合并晋升概率再＋4／8个百分点；临时精英和战术进阶不能充当导师。 |
| 4 | Z-A09 | 自我成长 | 2 | 1／2 | self_growth | A06满 | 每累计240／120秒战斗时间，使1名活着且未满5级的永久紫色精英升1级；最低等级优先、ID破同分；无目标该次跳过，不存储次数。 |
| 4 | Z-A10 | 寻找精英 | 2 | 1／2 | find_elites | A06满 | 第3/6/9/12/15关、18关胜利后选择无尽整备时及无尽每4轮，额外1／2张付费精英特约；完整事务见3.1，不按钱包过滤。 |
| 5 | Z-A11 | 优势部队 | 3 | 1／1 | advantage_army | A08满 | 战斗组武器原有轻甲／重甲／生物等属性附加伤害＋15%／30%／45%；只改bonusDamage项，不乘基础伤害，不创造新克制。 |
| 5 | Z-A12 | 虫群增殖 | 3 | 1／1 | proliferate | A09满 | 合格击杀1%／2%／3%召来1只Rank 5临时跳虫或蟑螂，30秒，同时上限1／2／3身体；不是双生配方，不生成爆虫，不产资源。 |
| 5 | Z-A13 | 胆汁哺育 | 3 | 1／1 | tank_support | A10满 | 每75／50／35秒触发8秒支援，每秒1／2／3次可见地面目标胆汁及同数生命哺育；胆汁预警0.75秒，半径1.5，基础187.5伤害，生命恢复63/次；详见5.7。 |
| 6 | Z-A14 | 巢群侦察 | 2 | 1／3 | elite_scout | A10满 | 每成功救出一个工蜂救援目标10%／20%额外获得1个合法本族精英救援权；R01增员不重复抽，既有精英变体锁与容量照常。 |
| 6 | Z-A15 | 原始猎群 | 2 | 1／3 | mercenary | A11≥1＋A13≥1 | 每180／90秒召来1只Rank 5临时紫色精英，80秒；候选为已解锁跳虫／蟑螂／刺蛇，按5.6轮换；不产生永久精英路径、不触发增殖。 |
| 7 | Z-A16 | 扩充队伍 | 1 | 1／5 | expanded_squad | 第五层≥2项满 | 每个普通家族身体上限5→7，精英仍占其家族普通位；5家族和3英雄身份不变，未入编家族预付身体上限同步为7。 |

### 虫族 · 微操大师

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Z-M01 | 队伍整齐 | 3 | 1／1 | tidy_squad | 无 | 战斗组落后锚点超过8／6／4距离时追赶移速＋15%／30%／45%；追赶倍率最高1.45，不穿墙、不自动切模式、不打断交火停步。 |
| 2 | Z-M02 | 高手射程 | 3 | 1／3 | range_master | M01满 | 战斗组合法普通武器射程＋5%／10%／15%，含近战接敌距离；技能、治疗、最小射程不变，仍检查地形阻隔。 |
| 3 | Z-M03 | 技能回复 | 3 | 1／3 | skill_recovery | M02满 | 推进、G感知、本族英雄主动及M04地下转移等有计时冷却的手动能力冷却−10%／20%／30%，总倍率最低0.5；不缩自动胆汁/输血冷却或免能量，不改变潜伏埋出耗时。 |
| 4 | Z-M04 | 地下转移 | 2 | 1／6 | airlift | M03满 | 冷却180／90秒，准备2秒；朝当前移动目的地转移全体合法地面成员，集结中心最远16码；不赋予常驻埋地或隐形，失败静默且不耗冷却，见5.8。 |
| 5 | Z-M05 | 潜伏部署 | 3 | 1／3 | quick_siege | M04满 | 潜伏者手动埋入／钻出耗时−33%／66%／99%，最短0.25秒；埋地完成前不获隐形，不改变攻击周期，不自动钻出解堵。 |
| 6 | Z-M06 | 虫群走A | 2 | 1／6 | stutter_king | M05满 | 移动瞄准×1.75／2.5，合法移动开火机会50%／100%；埋地潜伏者不能移动，跳虫／雷兽近战仍需接触，异龙弹射不多造一跳。 |
| 7 | Z-M07 | 双重猎杀 | 1 | 1／10 | apm_master | M06满 | 主武器一次攻击产生2次115%威力直接命中，共用冷却；跳虫/雷兽为第二击动作，异龙只多首跳、潜伏者不复制地刺线，爆虫自爆不复制；详见5.9。 |

### 神族 · 资源管理

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | P-R01 | 探机救星 | 3 | 1／1 | scv_savior | 无 | 每次成功救援一个工人救援目标，额外2／3／4名探机；不增加救援目标、救援概率或水晶塔供能范围。 |
| 2 | P-R02 | 采集大师 | 3 | 1／1 | mining_master | R01满 | 本族被动矿与气收入分别＋20%／40%／60%；不乘拾取、过关、退款或永久资源。 |
| 2 | P-R03 | 刷新爱好者 | 3 | 1／1 | reroll_fan | R01满 | 每次付费建筑／强化刷新基础矿价−20／40／60，最终最低10矿；完整顺序见3.2。 |
| 2 | P-R04 | 折跃建材 | 3 | 1／1 | frugal_build | R01满 | 修建及兵种、技能、攻防系统解锁费用−15%／30%／45%；不含后续六次攻防升级。 |
| 3 | P-R05 | 高效回收 | 3 | 1／1 | recycle | R02满 | 拾取矿气的实际收入＋25%／50%／75%；对同一拾取对象一次；不增加掉落概率。 |
| 3 | P-R06 | 我就看看 | 3 | 1／1 | window_shop | R03满 | 每窗口提供1／2／3次发展与购物共享免费刷新；无基础章免费次数；成功刷新推进共享计数，不结转。 |
| 3 | P-R07 | 这是谁的房子 | 3 | 1／1 | free_house | R04满 | 修建及解锁购买20%／40%／60%免单；需先有付款资格，不作用后续攻防升级；双建第二座仍付款。 |
| 4 | P-R08 | 清扫战场 | 2 | 1／2 | battlefield_cleaner | R05满 | 矿气资源自动拾取半径为基础2倍／4倍；不改变救援、卡牌拾取、侦测或攻击距离。 |
| 4 | P-R09 | 这次消费免单 | 2 | 1／2 | free_purchase | R06满 | 每窗口提供1／2次购物免单，可用于普通商品、主组精英和英雄；跨刷新页保留、不结转；不能抵扣精英特约。 |
| 4 | P-R10 | 双重折跃 | 2 | 1／2 | double_build | R07满 | 购买传送门／机械台／星门时30%／60%付第二座折后价再建1座，双队列独立；不复制唯一科技建筑。 |
| 5 | P-R11 | 奖金增加 | 3 | 1／1 | bonus_income | R08满 | 关卡结算矿、气奖励分别＋15%／30%／45%；不乘永久资源，不对同一关收据重复发。 |
| 5 | P-R12 | 永久折扣 | 3 | 1／1 | permanent_discount | R09满 | 本局未来矿气购买价−10%／20%／30%；与R04相乘。范围、刷新下限及正价最低1见3.2。 |
| 5 | P-R13 | 折跃整备 | 3 | 1／1 | instant_tech | R10满 | 每座新设施33%／66%／99%免费完成同路线一个合法项目：标记目标、当前产出技能、攻防系统、较低攻防（同级先武器）、未解锁兵种、其他技能；无合法项目不掷骰。 |
| 6 | P-R14 | 出金大师 | 2 | 1／3 | rarity_master | 第1／2级：第五层1／2项满 | 每次合格击杀橙色0.5%／1%、紫色1%／2%，独立于普通掉落；建议各自独立判定并可同次双掉（TAL-D08已批准）；不改卡池或旧选项。 |
| 6 | P-R15 | 圣堂选拔 | 2 | 1／3 | elite_classroom | 第1／2级：第五层2／3项满 | 每名正常付费传送门狂热者／使徒／追猎者／哨兵身体20%／40%成为同家族合法精英；不覆盖高阶圣堂、机械台和星门，不给幻象。 |
| 7 | P-R16 | 达拉姆领袖 | 1 | 1／5 | hero_support | R14满；R15满；第五层≥2项满 | 开局从阿塔尼斯、泽拉图、阿拉纳克、菲尼克斯、沃拉尊中选1名二级英雄免费部署；身份占第一席；保持各自生物／机械属性和先天护盾。 |

### 神族 · 强化士兵

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | P-S01 | 灵能武装 | 3 | 1／1 | advanced_arms | 无 | 战斗组伤害、最大生命、最大原生护盾、生命/护盾护甲、移速、攻速、合法生命治疗/原生回盾输出各＋7.5%／15%／22.5%；不增强回盾速度或回能。 |
| 2 | P-S02 | 武器升级 | 3 | 1／1 | weapon_upgrade | S01满 | 战斗组普攻直接伤害与已有属性附伤＋7.5%／15%／22.5%；不增强技能、治疗或新造弹道。 |
| 2 | P-S03 | 护甲提升 | 3 | 1／1 | armor_upgrade | S01满 | 战斗组护甲结算后的伤害再减少6%／12%／18%；普攻和技能均受影响；转移伤害不再次减伤。 |
| 2 | P-S04 | 轻量化护甲 | 3 | 1／1 | light_armor | S01满 | 战斗组基础移动速度＋7.5%／15%／22.5%；碰撞半径、模式移动限制与目标层不变。 |
| 3 | P-S05 | 爆头 | 3 | 1／1 | headshot | S02满 | 战斗组每次主武器攻击7.5%／15%／22.5%暴击；该次普通武器直接伤害×1.75；技能、持续伤害及衍生溅射不暴击。 |
| 3 | P-S06 | 护盾织构 | 3 | 1／1 | bio_shield | S03满 | 战斗组最大原生护盾额外增加其修正后最大生命15%／30%／45%的固定盾值；使用本体回盾延迟/速度和护盾护甲，不再生成第二条生物盾，不恢复生命。 |
| 3 | P-S07 | 相位老兵 | 3 | 1／1 | veteran_dodge | S04满 | 战斗组普通攻击直接命中4.5%／9%／13.5%相位闪避；成功时该次不扣生命或原生盾；不闪避预警、范围溅射或持续伤害，不传送位置。 |
| 4 | P-S08 | 快速攻击 | 2 | 1／2 | rapid_attack | S05满 | 战斗组普通攻击速度＋12%／24%；改变攻击周期，不增加技能频率，不清当前武器冷却。 |
| 4 | P-S09 | 爱人的护符 | 2 | 1／2 | lovers_charm | S06满 | 普通组遭遇未被前序保护化解的致死时33%／66%保留1生命；每人每关至多成功1次，不保护英雄、紫色精英、自爆或退役。 |
| 4 | P-S10 | 护盾协防 | 2 | 1／2 | team_share | S07满 | 同家族普通／精英先用各自护盾正常承伤；穿透至生命的剩余伤害20%／40%分给半径8内同家族伙伴的生命，不借伙伴护盾制造二次减伤；详见5.4。 |
| 5 | P-S11 | 大火力 | 3 | 1／1 | big_firepower | S08满 | 战斗组普通武器直接伤害与已有属性附伤再＋15%／30%／45%；与S01、S02同伤害类相加后乘一次；不作用技能。 |
| 5 | P-S12 | 灵能体魄 | 3 | 1／1 | super_meat | S09满 | 战斗组最大生命和原生护盾分别＋10%／20%／30%；替代原节点单独生命＋15%／级，强化神族双层耐久；不加护障吸收值、不当场填盾。 |
| 5 | P-S13 | 长跑冠军 | 3 | 1／1 | marathon | S10满 | 战斗组移动速度再＋7.5%／15%／22.5%，与S01/S04同类相加；不缩冲锋/闪烁冷却，不取消虚空辉光舰引导的移动限制。 |
| 6 | P-S14 | 精英培训 | 2 | 1／3 | elite_training | S11满＋S12满 | 普通组军衔上限由5变6／7；不直接升级，不改变紫色精英或英雄五级上限，所有培养仍经过统一容量检查。 |
| 6 | P-S15 | 死战不退 | 2 | 1／3 | last_stand | S12满＋S13满 | 普通组每关首次未被其他保护化解的致死，维持1生命10／18秒；期间不可治疗、回盾或再次保命，时间到必死；不抵消自爆。 |
| 7 | P-S16 | 圣堂进阶 | 1 | 1／5 | star_warrior | S14满＋S15满 | 军衔≥5普通身体，每5个名额付费同家族身体进阶I—V；选锋刃／圣盾／相位，具体三方向见5.5；航母输出仅向所属截击机传一次。 |

### 神族 · 军队管控

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | P-A01 | 熟练部队 | 3 | 1／1 | skilled_troop | 无 | 每名完成救援的普通乘员5%／10%／15%额外升1军衔；付费或免费均可；仍受本人上限及预付款培养容量限制。 |
| 2 | P-A02 | 经验总结 | 3 | 1／1 | experience_summary | A01满 | 普通组造成的合格击杀，击杀者以2%／4%／6%概率升1军衔；无容量或已满级不掷骰；与A05/A08汇成一次晋升判定。 |
| 2 | P-A03 | 补充成员 | 3 | 1／1 | reinforcement | A01满 | 每次合格击杀2%／4%／6%生成1名已入编本族家族的免费普通救援乘员；需击败守军；全队成功后冷却45战斗秒，详见5.3。 |
| 2 | P-A04 | 规整部队 | 3 | 1／1 | orderly_army | A01满 | 军衔≥2普通组致死时5%／10%／15%降1级后以新最大生命50%存活；每人每关至多成功1次；不保英雄／精英。 |
| 3 | P-A05 | 战例复盘 | 3 | 1／1 | battle_review | A02满 | 合格普通击杀晋升概率再＋2／4／6个百分点；成功后优先同家族最低军衔合法成员，军衔相同按实体ID；只升一名。 |
| 3 | P-A06 | 折跃征召 | 3 | 1／1 | conscript_network | A03满 | A03免费救援神族身体最大生命和最大原生护盾分别＋15%／30%／45%；仅对有该来源标签的身体生效，不增强其截击机生命；保留已有伤损。 |
| 3 | P-A07 | 荣誉档案 | 3 | 1／1 | honor_archive | A04满 | A04降级存活恢复比例由50%提高至70%／85%／100%新最大生命；不是另外再次治疗，不作用S09/S15。 |
| 4 | P-A08 | 传授经验 | 2 | 1／2 | teach_experience | A05满 | 击杀者家族存在活着的永久紫色精英时，A02/A05合并晋升概率再＋4／8个百分点；临时精英和战术进阶不能充当导师。 |
| 4 | P-A09 | 自我成长 | 2 | 1／2 | self_growth | A06满 | 每累计240／120秒战斗时间，使1名活着且未满5级的永久紫色精英升1级；最低等级优先、ID破同分；无目标该次跳过，不存储次数。 |
| 4 | P-A10 | 寻找精英 | 2 | 1／2 | find_elites | A06满 | 第3/6/9/12/15关、18关胜利后选择无尽整备时及无尽每4轮，额外1／2张付费精英特约；完整事务见3.1，不按钱包过滤。 |
| 5 | P-A11 | 优势部队 | 3 | 1／1 | advantage_army | A08满 | 战斗组武器原有轻甲／重甲／生物等属性附加伤害＋15%／30%／45%；只改bonusDamage项，不乘基础伤害，不创造新克制。 |
| 5 | P-A12 | 折跃援军 | 3 | 1／1 | proliferate | A09满 | 合格击杀1%／2%／3%召来1名Rank 5临时狂热者或使徒，30秒，同时上限1／2／3；不是幻象，不造截击机，不产资源或击杀连锁。 |
| 5 | P-A13 | 热能屏障 | 3 | 1／1 | tank_support | A10满 | 每75／50／35秒触发8秒支援，每秒1／2／3道双段热能线及同数回盾；线长6宽1.2，各段62.5伤害，每目标每道两段；每次回63原生盾、不修生命；详见5.7。 |
| 6 | P-A14 | 探机显迹 | 2 | 1／3 | elite_scout | A10满 | 每成功救出一个探机救援目标10%／20%额外获得1个合法本族精英救援权；不提高主动侦测范围或隐形命中，R01增员不重复掷骰。 |
| 6 | P-A15 | 圣堂卫队 | 2 | 1／3 | mercenary | A11≥1＋A13≥1 | 每180／90秒召来1名Rank 5临时紫色精英，80秒；候选已解锁狂热者／追猎者／不朽者，按5.6轮换；不占永久精英身份、不改变已有变体。 |
| 7 | P-A16 | 扩充队伍 | 1 | 1／5 | expanded_squad | 第五层≥2项满 | 每个普通家族身体上限5→7，精英仍占其家族普通位；5家族和3英雄身份不变，未入编家族预付身体上限同步为7。 |

### 神族 · 微操大师

| 层 | ID | 节点 | 等级上限 | 每级占点／资源 | 语义ID | 节点前置 | 效果 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | P-M01 | 队伍整齐 | 3 | 1／1 | tidy_squad | 无 | 战斗组落后锚点超过8／6／4距离时追赶移速＋15%／30%／45%；追赶倍率最高1.45，不穿墙、不自动切模式、不打断交火停步。 |
| 2 | P-M02 | 高手射程 | 3 | 1／3 | range_master | M01满 | 战斗组合法普通武器射程＋5%／10%／15%，含近战接敌距离；技能、治疗、最小射程不变，仍检查地形阻隔。 |
| 3 | P-M03 | 灵能回复 | 3 | 1／3 | skill_recovery | M02满 | 推进、G显迹、英雄主动、已解锁手动闪烁和M04召回冷却−10%／20%／30%，总倍率最低0.5；不缩风暴持续时间，不让自动风暴免能量，不缩普攻。 |
| 4 | P-M04 | 战场召回 | 2 | 1／6 | airlift | M03满 | 冷却180／90秒，准备2秒；朝当前移动目的地召回全体合法地面成员，集结中心最远16码；保留生命/盾/能量/冷却/命令，飞行单位不参加，见5.8。 |
| 5 | P-M05 | 相位部署 | 3 | 1／3 | quick_siege | M04满 | M04战场召回的准备时间从2秒减少33%／66%／99%，结果1.34／0.68／0.25秒；不减少冷却，不为即时闪烁凭空添加前摇。 |
| 6 | P-M06 | 相位走A | 2 | 1／6 | stutter_king | M05满 | 移动瞄准×1.75／2.5，合法移动开火机会50%／100%；虚空辉光舰的持续引导仍按本体锁定要求，不能靠此边移边无限引导；近战仍检查接触。 |
| 7 | P-M07 | 双重齐射 | 1 | 1／10 | apm_master | M06满 | 主武器一次攻击产生2次115%威力直接命中，共用冷却；巨像不复制热能线范围，航母只由截击机继承一次第二发，连续光束每个完整武器周期只追加一次；详见5.9。 |

同属性天赋百分比先相加后乘一次；卡牌同类增量也先相加。A16可把每家族身体上限5提高到7，S14可把普通军衔上限5提高到7，R09提供随机商店免单次数。新订单锁定修正后的价格和时间。

## 新规则：18关固定战役

配置ID：three-races-18。18 关／6 章／17 个关间窗口，基础战斗 1800 秒，基础威胁预算 4684；通关矿／气总额 2755／2055。预算不读取玩家军力或伤亡。

| 敌军家族 | 单位威胁权重 |
| --- | --- |
| 跳虫 | 1 |
| 蟑螂 | 3 |
| 爆虫 | 2 |
| 破坏者 | 4 |
| 刺蛇 | 3 |
| 虫后 | 5 |
| 潜伏者 | 6 |
| 异龙 | 4 |
| 腐化者 | 4 |
| 雷兽 | 12 |

| 关 | 章 | 名称 | 秒 | 基础预算 | 普通波预算 | 预留：队长／Boss／主巢 | 威胁份额 | 奖励矿／气 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 登陆 | 60 | 6 | 6 | 0／0／0 | 跳虫100% | 99／46 |
| 2 | 1 | 甲壳护卫 | 60 | 12 | 12 | 0／0／0 | 跳虫70%、蟑螂30% | 99／46 |
| 3 | 1 | 爆虫预警 | 60 | 28 | 23 | 0／5／0 | 跳虫70%、爆虫30% | 132／63 |
| 4 | 2 | 窄口虫群 | 75 | 70 | 70 | 0／0／0 | 跳虫65%、蟑螂20%、爆虫15% | 165／90 |
| 5 | 2 | 重甲侧袭 | 75 | 95 | 95 | 0／0／0 | 跳虫35%、蟑螂40%、刺蛇25% | 165／90 |
| 6 | 2 | 第一主力 | 75 | 125 | 100 | 0／25／0 | 跳虫30%、蟑螂35%、爆虫20%、刺蛇15% | 220／120 |
| 7 | 3 | 地空夹击 | 90 | 150 | 150 | 0／0／0 | 跳虫40%、蟑螂25%、刺蛇20%、异龙15% | 150／97 |
| 8 | 3 | 胆汁火线 | 90 | 170 | 170 | 0／0／0 | 跳虫25%、蟑螂30%、破坏者25%、刺蛇20% | 150／97 |
| 9 | 3 | 虫后支援 | 90 | 190 | 152 | 0／38／0 | 跳虫25%、蟑螂25%、刺蛇25%、虫后15%、异龙10% | 200／131 |
| 10 | 4 | 转型窗口 | 105 | 185 | 185 | 0／0／0 | 跳虫30%、蟑螂25%、刺蛇25%、异龙20% | 120／112 |
| 11 | 4 | 潜伏阵地 | 105 | 230 | 230 | 0／0／0 | 跳虫30%、蟑螂20%、刺蛇25%、潜伏者25% | 120／112 |
| 12 | 4 | 第二主力 | 105 | 285 | 228 | 0／57／0 | 跳虫25%、蟑螂20%、破坏者20%、刺蛇20%、潜伏者15% | 160／151 |
| 13 | 5 | 雷兽冲击 | 120 | 330 | 330 | 0／0／0 | 跳虫25%、蟑螂25%、刺蛇20%、虫后15%、雷兽15% | 127／127 |
| 14 | 5 | 空群混战 | 120 | 370 | 370 | 0／0／0 | 跳虫25%、蟑螂20%、刺蛇20%、异龙20%、腐化者15% | 127／127 |
| 15 | 5 | 支援网络 | 120 | 420 | 336 | 0／84／0 | 跳虫20%、蟑螂20%、破坏者20%、刺蛇20%、虫后20% | 171／171 |
| 16 | 6 | 外巢推进 | 150 | 600 | 600 | 0／0／0 | 跳虫20%、蟑螂20%、破坏者15%、刺蛇20%、潜伏者15%、雷兽10% | 165／142 |
| 17 | 6 | 主巢前哨 | 150 | 660 | 660 | 0／0／0 | 跳虫30%、蟑螂15%、爆虫20%、刺蛇15%、异龙10%、雷兽10% | 165／142 |
| 18 | 6 | 主巢决战 | 150 | 758 | 380 | 0／151／227 | 跳虫20%、蟑螂20%、爆虫10%、破坏者15%、刺蛇15%、潜伏者10%、异龙5%、雷兽5% | 220／191 |

份额是威胁占比，不是身体占比。身体数采用累计余数分配；队长、Boss、主巢和地狱扩张巢占已预留预算，不能重复叠兵。空投守军另按固定关卡／难度表结算。

### 新18关 · 简单

兵量列顺序：跳虫／蟑螂／爆虫／破坏者／刺蛇／虫后／潜伏者／异龙／腐化者／雷兽。表中普通身体为主力，不含同波30%／50%单位；守军是本关首批基准，连续投放使用累计取整。

| 关 | 秒 | 波次数 | 总预算 | 普通波预算 | 普通兵量 | 预留：队长／Boss／主巢／扩张巢 | 首批守军兵量 | 奖励矿／气 | Drone／虫卵 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 60 | 6 | 4 | 4 | 4／0／0／0／0／0／0／0／0／0 | 0／0／0／0 | 1／0／0／0／0／0／0／0／0／0 | 99／46 | 4／3 |
| 2 | 60 | 6 | 8 | 8 | 5／1／0／0／0／0／0／0／0／0 | 0／0／0／0 | 1／0／0／0／0／0／0／0／0／0 | 99／46 | 4／3 |
| 3 | 60 | 6 | 19 | 16 | 12／0／2／0／0／0／0／0／0／0 | 0／3／0／0 | 2／0／0／0／0／0／0／0／0／0 | 132／63 | 2／2 |
| 4 | 75 | 8 | 47 | 47 | 32／3／3／0／0／0／0／0／0／0 | 0／0／0／0 | 4／0／0／0／0／0／0／0／0／0 | 165／90 | 2／1 |
| 5 | 75 | 8 | 64 | 64 | 22／9／0／0／5／0／0／0／0／0 | 0／0／0／0 | 3／1／0／0／0／0／0／0／0／0 | 165／90 | 2／2 |
| 6 | 75 | 8 | 84 | 68 | 21／8／7／0／3／0／0／0／0／0 | 0／16／0／0 | 2／1／1／0／0／0／0／0／0／0 | 220／120 | 2／1 |
| 7 | 90 | 10 | 102 | 102 | 41／8／0／0／7／0／0／4／0／0 | 0／0／0／0 | 5／1／0／0／0／0／0／0／0／0 | 150／97 | 2／1 |
| 8 | 90 | 10 | 114 | 114 | 29／11／0／7／8／0／0／0／0／0 | 0／0／0／0 | 4／1／0／0／1／0／0／0／0／0 | 150／97 | 2／2 |
| 9 | 90 | 10 | 129 | 104 | 27／9／0／0／9／3／0／2／0／0 | 0／25／0／0 | 3／1／0／0／1／0／0／1／0／0 | 200／131 | 1／1 |
| 10 | 105 | 12 | 124 | 124 | 37／11／0／0／10／0／0／6／0／0 | 0／0／0／0 | 5／1／0／0／1／0／0／1／0／0 | 120／112 | 2／1 |
| 11 | 105 | 12 | 156 | 156 | 48／11／0／0／13／0／6／0／0／0 | 0／0／0／0 | 7／1／0／0／2／0／0／0／0／0 | 120／112 | 2／1 |
| 12 | 105 | 12 | 192 | 154 | 38／10／0／8／10／0／4／0／0／0 | 0／38／0／0 | 5／2／0／1／1／0／0／0／0／0 | 160／151 | 1／1 |
| 13 | 120 | 14 | 223 | 223 | 58／18／0／0／15／6／0／0／0／3 | 0／0／0／0 | 5／2／0／0／1／1／0／0／0／0 | 127／127 | 2／1 |
| 14 | 120 | 14 | 250 | 250 | 64／17／0／0／17／0／0／12／9／0 | 0／0／0／0 | 8／1／0／0／1／0／0／1／1／0 | 127／127 | 3／1 |
| 15 | 120 | 14 | 283 | 227 | 48／15／0／11／15／9／0／0／0／0 | 0／56／0／0 | 7／2／0／1／1／1／0／0／0／0 | 171／171 | 1／1 |
| 16 | 150 | 18 | 405 | 405 | 83／27／0／16／27／0／10／0／0／3 | 0／0／0／0 | 6／2／0／1／2／0／1／0／0／0 | 165／142 | 3／2 |
| 17 | 150 | 18 | 446 | 446 | 134／22／44／0／22／0／0／11／0／4 | 0／0／0／0 | 11／2／3／0／2／0／0／1／0／0 | 165／142 | 2／1 |
| 18 | 150 | 18 | 511 | 256 | 52／17／13／10／13／0／4／3／0／1 | 0／102／153／0 | 8／3／2／1／2／0／1／0／0／0 | 220／191 | 3／1 |

| 章节起始关 | 主力数量系数 | 波次数目标 | 守军数量系数 |
| --- | --- | --- | --- |
| 1 | 1.35 | 6 | 1 |
| 4 | 1.35 | 8 | 1 |
| 7 | 1.35 | 10 | 1 |
| 10 | 1.35 | 12 | 1 |
| 13 | 1.35 | 14 | 1 |
| 16 | 1.35 | 18 | 1 |

### 新18关 · 普通

兵量列顺序：跳虫／蟑螂／爆虫／破坏者／刺蛇／虫后／潜伏者／异龙／腐化者／雷兽。表中普通身体为主力，不含同波30%／50%单位；守军是本关首批基准，连续投放使用累计取整。

| 关 | 秒 | 波次数 | 总预算 | 普通波预算 | 普通兵量 | 预留：队长／Boss／主巢／扩张巢 | 首批守军兵量 | 奖励矿／气 | Drone／虫卵 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 60 | 6 | 7 | 7 | 7／0／0／0／0／0／0／0／0／0 | 0／0／0／0 | 2／0／0／0／0／0／0／0／0／0 | 99／46 | 4／3 |
| 2 | 60 | 6 | 15 | 15 | 12／1／0／0／0／0／0／0／0／0 | 0／0／0／0 | 3／0／0／0／0／0／0／0／0／0 | 99／46 | 4／3 |
| 3 | 60 | 6 | 34 | 28 | 20／0／4／0／0／0／0／0／0／0 | 0／6／0／0 | 4／0／0／0／0／0／0／0／0／0 | 132／63 | 2／2 |
| 4 | 75 | 9 | 88 | 88 | 58／6／6／0／0／0／0／0／0／0 | 0／0／0／0 | 5／0／1／0／0／0／0／0／0／0 | 165／90 | 2／1 |
| 5 | 75 | 9 | 120 | 120 | 42／16／0／0／10／0／0／0／0／0 | 0／0／0／0 | 5／1／0／0／1／0／0／0／0／0 | 165／90 | 2／2 |
| 6 | 75 | 9 | 157 | 126 | 39／15／12／0／6／0／0／0／0／0 | 0／31／0／0 | 5／1／1／0／1／0／0／0／0／0 | 220／120 | 2／1 |
| 7 | 90 | 11 | 196 | 196 | 81／16／0／0／13／0／0／7／0／0 | 0／0／0／0 | 6／2／0／0／1／0／0／0／0／0 | 150／97 | 2／1 |
| 8 | 90 | 11 | 222 | 222 | 55／22／0／14／15／0／0／0／0／0 | 0／0／0／0 | 6／2／0／1／1／0／0／0／0／0 | 150／97 | 2／2 |
| 9 | 90 | 11 | 248 | 199 | 50／17／0／0／16／6／0／5／0／0 | 0／49／0／0 | 7／2／0／0／2／1／0／0／0／0 | 200／131 | 1／1 |
| 10 | 105 | 13 | 250 | 250 | 76／21／0／0／21／0／0／12／0／0 | 0／0／0／0 | 8／3／0／0／2／0／0／1／0／0 | 120／112 | 2／1 |
| 11 | 105 | 13 | 310 | 310 | 94／20／0／0／26／0／13／0／0／0 | 0／0／0／0 | 9／2／0／0／3／0／1／0／0／0 | 120／112 | 2／1 |
| 12 | 105 | 13 | 385 | 308 | 77／21／0／15／20／0／8／0／0／0 | 0／77／0／0 | 10／2／0／1／2／0／1／0／0／0 | 160／151 | 1／1 |
| 13 | 120 | 15 | 460 | 460 | 117／39／0／0／32／14／0／0／0／5 | 0／0／0／0 | 9／4／0／0／3／1／0／0／0／0 | 127／127 | 2／1 |
| 14 | 120 | 15 | 516 | 516 | 129／35／0／0／34／0／0／26／19／0 | 0／0／0／0 | 10／3／0／0／3／0／0／2／1／0 | 127／127 | 3／1 |
| 15 | 120 | 15 | 586 | 469 | 96／31／0／23／31／19／0／0／0／0 | 0／117／0／0 | 9／3／0／2／3／2／0／0／0／0 | 171／171 | 1／1 |
| 16 | 150 | 19 | 864 | 864 | 174／58／0／33／58／0／21／0／0／7 | 0／0／0／0 | 13／4／0／2／4／0／1／0／0／0 | 165／142 | 3／2 |
| 17 | 150 | 19 | 951 | 951 | 287／47／95／0／47／0／0／24／0／8 | 0／0／0／0 | 18／4／6／0／3／0／0／2／0／0 | 165／142 | 2／1 |
| 18 | 150 | 19 | 1091 | 546 | 110／37／27／21／27／0／9／7／0／2 | 0／218／327／0 | 14／5／4／3／3／0／1／1／0／0 | 220／191 | 3／1 |

| 章节起始关 | 主力数量系数 | 波次数目标 | 守军数量系数 |
| --- | --- | --- | --- |
| 1 | 1.35 | 6 | 1 |
| 4 | 1.4 | 9 | 1 |
| 7 | 1.45 | 11 | 1 |
| 10 | 1.5 | 13 | 1 |
| 13 | 1.55 | 15 | 1 |
| 16 | 1.6 | 19 | 1 |

### 新18关 · 困难

兵量列顺序：跳虫／蟑螂／爆虫／破坏者／刺蛇／虫后／潜伏者／异龙／腐化者／雷兽。表中普通身体为主力，不含同波30%／50%单位；守军是本关首批基准，连续投放使用累计取整。

| 关 | 秒 | 波次数 | 总预算 | 普通波预算 | 普通兵量 | 预留：队长／Boss／主巢／扩张巢 | 首批守军兵量 | 奖励矿／气 | Drone／虫卵 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 60 | 8 | 9 | 9 | 9／0／0／0／0／0／0／0／0／0 | 0／0／0／0 | 2／0／0／0／0／0／0／0／0／0 | 99／46 | 4／3 |
| 2 | 60 | 8 | 19 | 19 | 13／2／0／0／0／0／0／0／0／0 | 0／0／0／0 | 3／0／0／0／0／0／0／0／0／0 | 99／46 | 4／3 |
| 3 | 60 | 8 | 42 | 34 | 24／0／5／0／0／0／0／0／0／0 | 0／8／0／0 | 4／0／0／0／0／0／0／0／0／0 | 132／63 | 2／2 |
| 4 | 75 | 10 | 117 | 117 | 77／8／8／0／0／0／0／0／0／0 | 0／0／0／0 | 6／0／1／0／0／0／0／0／0／0 | 165／90 | 2／1 |
| 5 | 75 | 10 | 158 | 158 | 56／21／0／0／13／0／0／0／0／0 | 0／0／0／0 | 4／2／0／0／1／0／0／0／0／0 | 165／90 | 2／2 |
| 6 | 75 | 10 | 208 | 167 | 52／19／17／0／8／0／0／0／0／0 | 0／41／0／0 | 4／2／1／0／1／0／0／0／0／0 | 220／120 | 2／1 |
| 7 | 90 | 12 | 277 | 277 | 111／23／0／0／19／0／0／10／0／0 | 0／0／0／0 | 9／1／0／0／1／0／0／1／0／0 | 150／97 | 2／1 |
| 8 | 90 | 12 | 314 | 314 | 78／31／0／20／21／0／0／0／0／0 | 0／0／0／0 | 7／2／0／1／2／0／0／0／0／0 | 150／97 | 2／2 |
| 9 | 90 | 12 | 350 | 280 | 71／24／0／0／23／8／0／7／0／0 | 0／70／0／0 | 8／2／0／0／2／1／0／1／0／0 | 200／131 | 1／1 |
| 10 | 105 | 15 | 375 | 375 | 113／31／0／0／31／0／0／19／0／0 | 0／0／0／0 | 11／3／0／0／3／0／0／1／0／0 | 120／112 | 2／1 |
| 11 | 105 | 15 | 466 | 466 | 142／31／0／0／39／0／19／0／0／0 | 0／0／0／0 | 13／3／0／0／3／0／1／0／0／0 | 120／112 | 2／1 |
| 12 | 105 | 15 | 577 | 462 | 118／31／0／23／31／0／11／0／0／0 | 0／115／0／0 | 11／3／0／2／2／0／1／0／0／0 | 160／151 | 1／1 |
| 13 | 120 | 18 | 727 | 727 | 182／61／0／0／48／22／0／0／0／9 | 0／0／0／0 | 14／4／0／0／3／2／0／0／0／0 | 127／127 | 2／1 |
| 14 | 120 | 18 | 816 | 816 | 204／54／0／0／54／0／0／41／31／0 | 0／0／0／0 | 13／4／0／0／3／0／0／2／2／0 | 127／127 | 3／1 |
| 15 | 120 | 18 | 926 | 741 | 149／49／0／37／49／30／0／0／0／0 | 0／185／0／0 | 11／4／0／3／4／2／0／0／0／0 | 171／171 | 1／1 |
| 16 | 150 | 23 | 1431 | 1431 | 286／96／0／53／95／0／36／0／0／12 | 0／0／0／0 | 13／5／0／3／5／0／2／0／0／0 | 165／142 | 3／2 |
| 17 | 150 | 23 | 1574 | 1574 | 472／79／158／0／79／0／0／39／0／13 | 0／0／0／0 | 25／4／8／0／4／0／0／3／0／0 | 165／142 | 2／1 |
| 18 | 150 | 23 | 1808 | 905 | 182／60／45／34／45／0／15／11／0／4 | 0／361／542／0 | 20／6／5／3／4／0／2／1／0／0 | 220／191 | 3／1 |

| 章节起始关 | 主力数量系数 | 波次数目标 | 守军数量系数 |
| --- | --- | --- | --- |
| 1 | 1.7 | 8 | 1.15 |
| 4 | 1.85 | 10 | 1.18 |
| 7 | 2.05 | 12 | 1.21 |
| 10 | 2.25 | 15 | 1.24 |
| 13 | 2.45 | 18 | 1.27 |
| 16 | 2.65 | 23 | 1.3 |

### 新18关 · 地狱

兵量列顺序：跳虫／蟑螂／爆虫／破坏者／刺蛇／虫后／潜伏者／异龙／腐化者／雷兽。表中普通身体为主力，不含同波30%／50%单位；守军是本关首批基准，连续投放使用累计取整。

| 关 | 秒 | 波次数 | 总预算 | 普通波预算 | 普通兵量 | 预留：队长／Boss／主巢／扩张巢 | 首批守军兵量 | 奖励矿／气 | Drone／虫卵 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 60 | 9 | 11 | 11 | 11／0／0／0／0／0／0／0／0／0 | 0／0／0／0 | 2／0／0／0／0／0／0／0／0／0 | 99／46 | 4／3 |
| 2 | 60 | 9 | 23 | 23 | 17／2／0／0／0／0／0／0／0／0 | 0／0／0／0 | 3／0／0／0／0／0／0／0／0／0 | 99／46 | 4／3 |
| 3 | 60 | 9 | 53 | 43 | 31／0／6／0／0／0／0／0／0／0 | 0／10／0／0 | 4／0／0／0／0／0／0／0／0／0 | 132／63 | 2／2 |
| 4 | 75 | 12 | 148 | 134 | 87／9／10／0／0／0／0／0／0／0 | 0／0／0／14 | 7／0／1／0／0／0／0／0／0／0 | 165／90 | 2／1 |
| 5 | 75 | 12 | 201 | 181 | 64／24／0／0／15／0／0／0／0／0 | 0／0／0／20 | 4／2／0／0／1／0／0／0／0／0 | 165／90 | 2／2 |
| 6 | 75 | 12 | 264 | 186 | 57／22／18／0／9／0／0／0／0／0 | 0／52／0／26 | 4／2／1／0／1／0／0／0／0／0 | 220／120 | 2／1 |
| 7 | 90 | 15 | 358 | 323 | 131／27／0／0／21／0／0／12／0／0 | 0／0／0／35 | 9／1／0／0／1／0／0／1／0／0 | 150／97 | 2／1 |
| 8 | 90 | 15 | 405 | 365 | 93／36／0／23／24／0／0／0／0／0 | 0／0／0／40 | 8／2／0／1／2／0／0／0／0／0 | 150／97 | 2／2 |
| 9 | 90 | 15 | 454 | 319 | 80／27／0／0／27／9／0／8／0／0 | 0／90／0／45 | 10／2／0／0／2／1／0／1／0／0 | 200／131 | 1／1 |
| 10 | 105 | 18 | 491 | 442 | 132／37／0／0／37／0／0／22／0／0 | 0／0／0／49 | 11／4／0／0／3／0／0／1／0／0 | 120／112 | 2／1 |
| 11 | 105 | 18 | 610 | 549 | 165／36／0／0／46／0／23／0／0／0 | 0／0／0／61 | 13／2／0／0／3／0／2／0／0／0 | 120／112 | 2／1 |
| 12 | 105 | 18 | 757 | 531 | 135／35／0／27／35／0／13／0／0／0 | 0／151／0／75 | 11／3／0／2／3／0／1／0／0／0 | 160／151 | 1／1 |
| 13 | 120 | 21 | 965 | 869 | 217／72／0／0／58／26／0／0／0／11 | 0／0／0／96 | 15／4／0／0／4／2／0／0／0／0 | 127／127 | 2／1 |
| 14 | 120 | 21 | 1083 | 975 | 245／65／0／0／65／0／0／49／36／0 | 0／0／0／108 | 14／4／0／0／3／0／0／3／2／0 | 127／127 | 3／1 |
| 15 | 120 | 21 | 1228 | 861 | 172／57／0／43／57／35／0／0／0／0 | 0／245／0／122 | 14／5／0／3／4／2／0／0／0／0 | 171／171 | 1／1 |
| 16 | 150 | 27 | 1944 | 1750 | 352／117／0／66／117／0／44／0／0／14 | 0／0／0／194 | 17／6／0／3／5／0／2／0／0／0 | 165／142 | 3／2 |
| 17 | 150 | 27 | 2139 | 1926 | 580／96／193／0／96／0／0／48／0／16 | 0／0／0／213 | 26／4／8／0／4／0／0／2／0／1 | 165／142 | 2／1 |
| 18 | 150 | 27 | 2455 | 983 | 198／66／50／37／49／0／16／12／0／4 | 0／491／736／245 | 20／7／5／4／5／0／2／1／0／0 | 220／191 | 3／1 |

| 章节起始关 | 主力数量系数 | 波次数目标 | 守军数量系数 |
| --- | --- | --- | --- |
| 1 | 2.1 | 9 | 1.15 |
| 4 | 2.35 | 12 | 1.21 |
| 7 | 2.65 | 15 | 1.27 |
| 10 | 2.95 | 18 | 1.33 |
| 13 | 3.25 | 21 | 1.3900000000000001 |
| 16 | 3.6 | 27 | 1.45 |

第18关主巢全程可攻击、阶段切换不回血；提前摧毁停止其攻击与生产，仍需完成150秒时限。通关要求主巢摧毁和时限结束同时满足。第1—17关按时间推进，存活敵人与伤损跨关保留。24关只是后续独立战役接口，不是当前内容。

普通／简单每3关获得1永久资源，困难每3关2资源，地狱每关1资源；完整18关分别6／12／18。无尽每完整60秒战斗按普通／简单1、困难／地狱2资源结算。无尽保留本局资产，每轮购物，每4轮先发展与精英契约；普通混合波基础矿气总预算和每轮基础300矿／250气奖励均乘本轮秒数/60，固定装备关末收益仍只结算一次。经济事件与地狱扩张保留实际240秒循环，长轮次覆盖全部循环，生产／冷却使用实际战斗时间。

## 当前地图

地图版本 campaign-five-v3，五张地图均为 160×160，三族均从中心（0，0）出发，各关开放净面积相同。新局随机选择并避免与上一局重复；读档保留已选地图和随机种子。

每图使用独立原版地表与场景组合、真实缓坡和侧区地标；中心及四条主路平坦畅通。地表、物件、脚底与地面弹道共享高度，近战沿实际通路、空中攻击保留原资格规则。大型物件对应真实阻挡，低矮碎石可以通行。

| 地图身份 | 环境 |
| --- | --- |
| industrial | 工业遗址 |
| mar-sara | 玛萨拉荒漠 |
| char | 查尔焦土 |
| ice | 冰封哨站 |
| frontier | 边境矿场 |

## 版本边界

当前战局schema32，永久档案v6。当前新局只运行 mvp-1.0 的三族18关、165节点和单套关间经济。读取当前格式及可迁移的 schema 26–31 战局；迁移会核验与版本对应的分支状态，以及地图、账户和检查点的一致性。无法恢复的档案保全原件，并按主档、备份一、备份二依次尝试。当前档案的导入导出、备份轮换和原子恢复保留。

## 核对命令

```sh
npm run docs:data
npm run docs:check
node tools/build-expansion-unit-data.mjs --check
node tools/build-campaign-science-vessel.mjs --check
```

## 虫族 · 基因进化

| 卡牌 | Ⅰ档 | Ⅱ档 | Ⅲ档 | 时机 |
| --- | --- | --- | --- | --- |
| 长刀利爪 | 近战触及距离＋0.25 | ＋0.45 | ＋0.65 | 常驻，无 CD |
| 黏液行进 | 移速＋8%，减伤4% | 移速＋12%，减伤6% | 移速＋16%，减伤8% | 连续移动1秒生效；停步保留2秒 |
| 口器强化 | 远程主武器射程＋0.75 | ＋1.25 | ＋1.75 | 常驻，无 CD |
| 血池孵化 | 自然回复＋0.30%H/秒；受到治疗＋10% | ＋0.45%H/秒；受到治疗＋15% | ＋0.60%H/秒；受到治疗＋20% | 自然回复沿现行受伤延迟；治疗增幅常驻 |
| 锯齿刃牙 | 近战忽略8%护甲 | 忽略12% | 忽略16% | 每个合格命中，无额外 CD |
| 二重针腔 | 每6轮远程普攻追加1发35%A附弹 | 每5轮，45%A | 每4轮，55%A | 每身体至少间隔1秒；按攻击轮计数 |
| 硬化骨板 | 护甲＋1 | ＋2 | ＋3 | 常驻，无 CD |
| 饱腹代谢 | 基础血线≥80%时攻速＋8% | 攻速＋12% | 攻速＋16% | 逐次刷新；低于阈值立即失效 |
| 凝血纤维 | 受到的DOT伤害降低15% | 降低22% | 降低30% | 每次DOT结算，无 CD |
| 基因强化 | 每20秒，攻/血各＋1.8%本体基准，甲＋0.12，攻速/移速各＋0.15% | 每20秒，攻/血各＋2.6%本体基准，甲＋0.18，攻速/移速各＋0.2% | 每20秒，攻/血各＋3.6%本体基准，甲＋0.26，攻速/移速各＋0.25% | 每兵员20秒有效实战；最多60层 |
| 灾厄融合 | 转移30%；每30秒实战额度一次30%成功判定 | 转移45%；每25秒一次40%判定 | 转移60%；每20秒一次50%判定 | 本兵种队伍脱战6秒后兑现额度；最多存1次；成功失败均消耗 |
| 混合液体 | 15%概率附1发异种弹，50%A | 22%概率，65%A | 30%概率，80%A | 每身体触发CD 4/3.5/3秒；原生远程攻击轮判定一次 |
| 适应性甲壳 | 受到伤害降低8% | 降低12% | 降低16% | 常驻，无 CD |
| 血液吸收 | 每具合格尸体治疗1名伤员12%H | 治疗2名，各16%H | 治疗3名，各20%H | 全军CD 2/1.5/1秒；尸体死亡时只判一次 |
| 器官择优 | 供体成长最突出一项多转移5个百分点 | 多10个百分点 | 多15个百分点 | 随G02/N02同一消耗事件；无独立触发 |
| 双层甲壳 | 大额命中减免30%，本次最多15%H | 减免40%，最多20%H | 减免50%，最多25%H | CD 20/18/16秒；脱战6秒后才再长成 |
| 神经适应 | 同目标每秒攻速＋2%，最多5层 | 每层＋3%，最多5层 | 每层＋4%，最多5层 | 至少每1秒一层；转火每秒减1层；停攻3秒清空 |
| 共生代谢 | 溢出恢复的25%转给同队伤员 | 转给40% | 转给55% | 每来源身体0.5秒最多一笔；不积存空转恢复 |
| 基因继承 | 新兵取得最高模板永久增量的60% | 70% | 80% | 每次真正新兵入队一次；模板每5秒实战及永久变化时检查 |
| 吞噬基因 | 吞第1个家族，代表永久面板100%，90秒消化 | 再吞1个不同家族，100%，75秒消化 | 再吞1个不同家族，100%，60秒消化 | 购买时选目标并永久禁产；按有效实战线性兑现 |
| 嗜血吞噬 | 20点血肉换成长：攻/血＋0.25%或甲＋0.02或攻速/移速＋0.10%或再生＋0.005%H/秒 | 15点：＋0.35%/＋0.03/＋0.15%/＋0.0075%H/秒 | 10点：＋0.50%/＋0.04/＋0.20%/＋0.01%H/秒 | 全军成长CD 8/6/5秒；每属性最多40层；库存不超2次需求 |
| 突刺武器 | 额外顺劈2目标，各35%A | 3目标，各45%A | 4目标，各55%A | 每原生近战攻击轮一次；100度扇面，距离沿近战触及 |
| 血池储备 | 额外血池上限100%H，填充上限3%H/秒 | 额外150%H，4%H/秒 | 额外200%H，5%H/秒 | 满基础血且脱战6秒才接收有效溢出；购卡不灌满 |
| 贯穿骨针 | 多穿1目标，60%A | 多穿2目标，60%/40%A | 多穿3目标，60%/40%/25%A | 每原生远程攻击轮一次；单主弹路径，最大延伸6 |
| 反应骨刺 | 向4目标各反击40%A | 5目标，各55%A | 6目标，各70%A | 累计护甲实际抵消20%H后蓄1次；CD 8/7/6秒 |
| 器官联动 | 基础蜕壳10%H屏障；下轮攻击＋20%；命中后受疗＋15% | 15%H；攻击＋30%；受疗＋25% | 20%H；攻击＋40%；受疗＋35% | 基础CD 20/17/14秒；屏障3秒；强化保留6秒；受疗5秒 |
| 血液淬刃 | 恢复累计25%H后，下轮普攻＋30%A | ＋45%A | ＋60%A | 触发CD 4/3/2秒；最多储1次；消耗后重新积累 |
| 强韧雷兽 | 跳虫体型；移速＋35%，甲＋6，血＋15% | 移速＋50%，甲＋10，血＋25% | 移速＋65%，甲＋14，血＋35% | 常驻，无 CD |
| 异化飞龙 | 攻＋20%，血＋25%；2子弹，各25%A | 攻＋35%，血＋40%；3子弹，各30%A | 攻＋50%，血＋60%；4子弹，各35%A | 子弹波每原生攻击轮最多1次；CD 1.5/1.25/1秒 |
| 血色巢虫 | 母体血＋20%；子虫血＋100%、攻＋25%、移速＋20%；死亡爆炸100%A，半径2.5 | 母体血＋35%；子虫血＋150%、攻＋40%、移速＋30%；140%A，半径3 | 母体血＋50%；子虫血＋200%、攻＋60%、移速＋40%；180%A，半径3.5 | 随巢虫领主原生孵化节拍；每子虫真实死亡一次 |
| 预知进化 | 吸收1个未解锁家族的普通III级标准身体；75秒消化 | 再选1家族，普通IV级；60秒 | 再选1家族，普通V级；45秒 | 每次购买选不同未解锁且未吸收家族 |
| 棘冠畸变体 | 血＋15%；背刺3发，各45%A，射程6 | 血＋25%；4发，各55%A，射程7 | 血＋35%；5发，各65%A，射程8 | 独立副武器CD 8/7/6秒 |
| 复列潜伏者 | 原生地刺外增2侧列，各35%A | 增4侧列，各45%A | 增6侧列，各55%A | 每原生攻击轮最多1组；CD 1.5/1.25/1秒 |
| 优选基因 | B02/P04供体系数120%；全军攻/血＋12%、甲＋2；特性I | 140%；攻/血＋18%、甲＋3；特性II | 160%；攻/血＋25%、甲＋4；特性III | 常驻；升级只补既有来源差额，消化进度比例保持 |
| 强者生存 | 每队3席；融合系数额外＋10个百分点；满员供体间隔45秒 | 仍3席；＋15个百分点；36秒 | 仍3席；＋20个百分点；30秒 | 供体间隔用本队有效实战时间；无G02时基础系数30% |
| 优等身体 | 长刀额外＋0.10/口器＋0.25；二重附弹＋10个百分点；顺劈＋1目标；混合弹＋1发×70%；受疗＋15%、甲＋2、储血＋25%H | ＋0.20/＋0.50；附弹＋15点；顺劈＋2；混合＋1发×80%；受疗＋25%、甲＋3、储血＋50%H | ＋0.30/＋0.75；附弹＋20点；顺劈＋3；混合＋2发×90%；受疗＋35%、甲＋4、储血＋75%H | 常驻；依原牌CD，不另触发一轮 |
| 孤立无援 | 吞1队并封1槽；每封槽攻击＋18%、攻速＋12%、甲＋3；特性I×1.5 | 再封1槽；每槽＋24%/＋16%/＋4；特性II×1.75 | 再封1槽；每槽＋30%/＋20%/＋5；特性III×2 | 每次选择吞不同在编家族；供体100%面板，消化60/50/40秒 |
| 异种共鸣 | 同队融合新增基因的20%传另一队 | 30% | 40% | 全军CD 12/10/8秒；CD内不追补历史融合 |
| 交叉武装 | 近战远射70%A/8秒；远程近敌骨刃50%A/3秒 | 90%A/7秒；65%A/2.5秒 | 110%A/6秒；80%A/2秒 | 近战远射距离7；远程骨刃距离2；均自动 |
| 血肉熔炉 | 累计有效恢复50%H：攻＋0.25%、血＋0.5%、甲＋0.02 | 攻＋0.40%、血＋0.75%、甲＋0.03 | 攻＋0.60%、血＋1%、甲＋0.05 | 每兵员至少8/7/6秒实战一层；最多60层 |
| 活体传承 | 现役追到同兵种模板40%，需60秒实战 | 追到55%，需45秒 | 追到70%，需30秒 | 每5秒结算，固定差额线性追赶；更强模板只补差额 |
| 血池武装 | 自带25%H储血；每1H当前储血增加10%武器伤害 | 自带40%H；每1H增加15% | 自带60%H；每1H增加20% | 实时随血池；自带填充上限2%H/秒，须真实溢出 |
| 女王部队 | 每体14400血/1440攻击/0.25秒周期/14甲；生产90秒 | 18000血/1800攻击/0.22秒/14甲；生产80秒 | 21600血/2160攻击/0.20秒/14甲；生产70秒 | 领取后有效实战0/120/240秒成长；一次仅生产1席，最多3席 |
| 王虫首领 | 唯一英雄血×3.4、武器×4.4、伤害/治疗技能×1.4。部队攻击＋210%、生命＋65%、攻速＋10%、甲＋3。 | 唯一英雄血×4.3、武器×5.8、伤害/治疗技能×1.6。部队攻击＋260%、生命＋90%、攻速＋15%、甲＋5。 | 唯一英雄血×5.4、武器×7.4、伤害/治疗技能×1.8。部队攻击＋320%、生命＋120%、攻速＋20%、甲＋7。 | 领取后有效实战0/120/240秒；全图统率光环常驻 |
| 异形 | 普通V刺蛇基准血×1.2、攻×1.0、甲＋4，周期1秒；毒刺半径2，DOT每秒15%A×4秒；死爆400%A真伤/半径4；寄生15%/CD6秒；生产60秒 | 血×1.5、攻×1.2、甲＋6，周期0.9秒；半径2.5，DOT20%A；死爆550%A/4.5；寄生20%/5秒；生产50秒 | 血×1.8、攻×1.4、甲＋8，周期0.8秒；半径3，DOT25%A；死爆700%A/5；寄生25%/4秒；生产40秒 | 橙卡有效实战0/120/240秒；幼体存活实战60秒成熟；寄生标记8秒 |

## 神族 · 灵能掌控

| 卡牌 | Ⅰ档 | Ⅱ档 | Ⅲ档 | 成熟时机 |
| --- | --- | --- | --- | --- |
| 灵能武器 | 发动率 48%，链首 135% 的一轮武器伤害，额外跳数 2 | 发动率 60%，链首 175% 的一轮武器伤害，额外跳数 3 | 发动率 72%，链首 225% 的一轮武器伤害，额外跳数 4 |  |
| 灵能炮塔 | 发动率 60%，溅射 155% 的一轮武器伤害，半径 1.5 | 发动率 72%，溅射 195% 的一轮武器伤害，半径 1.8 | 发动率 84%，溅射 245% 的一轮武器伤害，半径 2.1 |  |
| 灵能增强 | 链击与溅射增伤 20%，标记持续 4 秒 | 链击与溅射增伤 30%，标记持续 5 秒 | 链击与溅射增伤 40%，标记持续 6 秒 |  |
| 灵能护盾 | 自然回盾速度 +25%，持盾攻击力 +38% | 自然回盾速度 +40%，持盾攻击力 +56% | 自然回盾速度 +55%，持盾攻击力 +76% |  |
| 聚焦晶片 | 第三轮附伤 60% 的一轮武器伤害 | 第三轮附伤 90% 的一轮武器伤害 | 第三轮附伤 120% 的一轮武器伤害 |  |
| 圣堂导流 | 每次恢复 3 能量 | 每次恢复 5 能量 | 每次恢复 7 能量 |  |
| 相位反击 | 反击 50% 的一轮武器伤害，每兵冷却6秒 | 反击 75% 的一轮武器伤害，每兵冷却6秒 | 反击 100% 的一轮武器伤害，每兵冷却6秒 |  |
| 行军回充 | 每次回盾 4% 个人护盾上限，每兵冷却6秒 | 每次回盾 6% 个人护盾上限，每兵冷却6秒 | 每次回盾 8% 个人护盾上限，每兵冷却6秒 |  |
| 电荷交接 | 接收者附伤 45% 的一轮武器伤害，每个接收者最多存一发 | 接收者附伤 65% 的一轮武器伤害，每个接收者最多存一发 | 接收者附伤 85% 的一轮武器伤害，每个接收者最多存一发 |  |
| 聚能水晶 | 同时上限1座，寿命60秒，回盾间隔2秒，每次回盾 3% 个人护盾上限，灵能增伤 45%，半径 5 | 同时上限1座，寿命60秒，回盾间隔2秒，每次回盾 4% 个人护盾上限，灵能增伤 65%，半径 6 | 同时上限1座，寿命60秒，回盾间隔2秒，每次回盾 5% 个人护盾上限，灵能增伤 90%，半径 7 |  |
| 能量失控 | 持盾生命下限1点，每次消耗4% 最大生命，灵能增伤 60% | 持盾生命下限1点，每次消耗4% 最大生命，灵能增伤 85% | 持盾生命下限1点，每次消耗4% 最大生命，灵能增伤 110% |  |
| 复生之盾 | 每秒回血 1.5% 最大生命 | 每秒回血 2.5% 最大生命 | 每秒回血 3.5% 最大生命 |  |
| 灵能穿透 | 植入率 18%，爆炸 100% 的一轮武器伤害，半径2.5 | 植入率 25%，爆炸 140% 的一轮武器伤害，半径2.5 | 植入率 32%，爆炸 180% 的一轮武器伤害，半径2.5 |  |
| 无限之能 | 溢出留存 50% | 溢出留存 75% | 溢出留存 100% |  |
| 单极放电 | 通常 20% 的一轮武器伤害，加强 45% 的一轮武器伤害，每兵冷却3秒。孤立指三格内无第二名正常敌 | 通常 30% 的一轮武器伤害，加强 65% 的一轮武器伤害，每兵冷却3秒。孤立指三格内无第二名正常敌 | 通常 40% 的一轮武器伤害，加强 85% 的一轮武器伤害，每兵冷却3秒。孤立指三格内无第二名正常敌 |  |
| 回流晶体 | 每次恢复 4 能量，每个施加者冷却3秒，选人距离六格 | 每次恢复 6 能量，每个施加者冷却3秒，选人距离六格 | 每次恢复 8 能量，每个施加者冷却3秒，选人距离六格 |  |
| 双极印记 | 引爆为两名队员平均一轮武器伤害 的 70%，同靶冷却3秒 | 引爆为两名队员平均一轮武器伤害 的 100%，同靶冷却3秒 | 引爆为两名队员平均一轮武器伤害 的 130%，同靶冷却3秒 |  |
| 天顶折射 | 跨层附伤 50% 的一轮武器伤害，每兵冷却4秒 | 跨层附伤 75% 的一轮武器伤害，每兵冷却4秒 | 跨层附伤 100% 的一轮武器伤害，每兵冷却4秒 |  |
| 灵能爆发 | 概率 12%，代价10% 最大生命，爆发 180% 的一轮武器伤害，半径2.8，每兵冷却3秒 | 概率 18%，代价10% 最大生命，爆发 240% 的一轮武器伤害，半径2.8，每兵冷却3秒 | 概率 24%，代价10% 最大生命，爆发 300% 的一轮武器伤害，半径2.8，每兵冷却3秒 |  |
| 灵能同化 | 同化率 15%，同化期间闪避 45%，每兵冷却6秒 | 同化率 20%，同化期间闪避 55%，每兵冷却6秒 | 同化率 25%，同化期间闪避 65%，每兵冷却6秒 |  |
| 废墟之能 | 爆炸 80% 的一轮武器伤害 加12% 个人护盾上限，半径 2.5，每兵冷却3秒 | 爆炸 110% 的一轮武器伤害 加12% 个人护盾上限，半径 3，每兵冷却3秒 | 爆炸 140% 的一轮武器伤害 加12% 个人护盾上限，半径 3.5，每兵冷却3秒 |  |
| 纯净能量 | 重施率 25%，每次原施法最多追加一次 | 重施率 35%，每次原施法最多追加一次 | 重施率 45%，每次原施法最多追加一次 |  |
| 结阵之能 | 减伤系数 40% | 减伤系数 50% | 减伤系数 60% |  |
| 风暴余波 | 余波 25% 法术预算，半径2.5 | 余波 35% 法术预算，半径2.5 | 余波 45% 法术预算，半径2.5 |  |
| 灵能牵引 | 最多牵引 3 个，位移 0.7 格，同一敌人冷却4秒，作用半径3 | 最多牵引 4 个，位移 1 格，同一敌人冷却4秒，作用半径3 | 最多牵引 5 个，位移 1.3 格，同一敌人冷却4秒，作用半径3 |  |
| 退阵余辉 | 两拍总计 120% 的一轮武器伤害，半径3，全军冷却8秒 | 两拍总计 165% 的一轮武器伤害，半径3，全军冷却8秒 | 两拍总计 210% 的一轮武器伤害，半径3，全军冷却8秒 |  |
| 蓄能法印 | 返还率 20%，每人一枚，返还本身免计溢出 | 返还率 30%，每人一枚，返还本身免计溢出 | 返还率 40%，每人一枚，返还本身免计溢出 |  |
| 坍缩之能 | 概率 12%，真伤 220% 的一轮武器伤害，半径 3 | 概率 16%，真伤 300% 的一轮武器伤害，半径 3.5 | 概率 20%，真伤 380% 的一轮武器伤害，半径 4 |  |
| 狂暴魔法 | 法术强度 +40%，每次代价6% 最大生命 | 法术强度 +60%，每次代价6% 最大生命 | 法术强度 +80%，每次代价6% 最大生命 |  |
| 转化灵体 | 概率 10%，爆炸 120% 的一轮武器伤害，回盾 6% 个人护盾上限，回能 4 点，全军冷却6秒，半径3 | 概率 14%，爆炸 160% 的一轮武器伤害，回盾 8% 个人护盾上限，回能 6 点，全军冷却6秒，半径3 | 概率 18%，爆炸 200% 的一轮武器伤害，回盾 10% 个人护盾上限，回能 8 点，全军冷却6秒，半径3 |  |
| 幽能之手 | 劈砍 200% 的一轮武器伤害，全军间隔 5 秒 | 劈砍 260% 的一轮武器伤害，全军间隔 4.5 秒 | 劈砍 320% 的一轮武器伤害，全军间隔 4 秒 |  |
| 逆相烙印 | 基础 100% 的一轮武器伤害，折回部分最多100% 的一轮武器伤害。目标提前战死则烙印消散 | 基础 135% 的一轮武器伤害，折回部分最多100% 的一轮武器伤害。目标提前战死则烙印消散 | 基础 170% 的一轮武器伤害，折回部分最多100% 的一轮武器伤害。目标提前战死则烙印消散 |  |
| 回折闪电 | 每靶去程 50% 的一轮武器伤害，返程取去程的60%，跳距四格 | 每靶去程 70% 的一轮武器伤害，返程取去程的60%，跳距四格 | 每靶去程 90% 的一轮武器伤害，返程取去程的60%，跳距四格 |  |
| 灵能掌控 | 灵能强度 +12%，半径及频率 +10%，返盾 2% 个人护盾上限，每个来源每秒至多一笔 | 灵能强度 +18%，半径及频率 +15%，返盾 3% 个人护盾上限，每个来源每秒至多一笔 | 灵能强度 +24%，半径及频率 +20%，返盾 4% 个人护盾上限，每个来源每秒至多一笔 |  |
| 废能回收 | 已有破盾爆炸增伤 25%，额外引爆 70% 的一轮武器伤害，其他队员回盾 6% 个人护盾上限。同一兵或阵盾冷却3秒 | 已有破盾爆炸增伤 40%，额外引爆 100% 的一轮武器伤害，其他队员回盾 9% 个人护盾上限。同一兵或阵盾冷却3秒 | 已有破盾爆炸增伤 55%，额外引爆 130% 的一轮武器伤害，其他队员回盾 12% 个人护盾上限。同一兵或阵盾冷却3秒 |  |
| 蓄能之阵 | 容量比例 20%，每秒恢复容量的 5%，破盾爆炸 100% 的一轮武器伤害，半径3 | 容量比例 28%，每秒恢复容量的 7%，破盾爆炸 140% 的一轮武器伤害，半径3 | 容量比例 36%，每秒恢复容量的 9%，破盾爆炸 180% 的一轮武器伤害，半径3 |  |
| 灵能延体 | 近战射程 +0.5 格，顺劈 45% 的一轮武器伤害，远程范围 +20% | 近战射程 +0.75 格，顺劈 60% 的一轮武器伤害，远程范围 +30% | 近战射程 +1 格，顺劈 75% 的一轮武器伤害，远程范围 +40% |  |
| 灵能复生 | 所需充能 6 次，每兵冷却 90 秒，复生生命 35% 最大生命、个人盾 20% 个人护盾上限 | 所需充能 5 次，每兵冷却 75 秒，复生生命 50% 最大生命、个人盾 30% 个人护盾上限 | 所需充能 4 次，每兵冷却 60 秒，复生生命 65% 最大生命、个人盾 40% 个人护盾上限 |  |
| 法术接力 | 范围放电取接棒者 80% 的一轮武器伤害，半径2.5，每位接棒者存一份 | 范围放电取接棒者 110% 的一轮武器伤害，半径2.5，每位接棒者存一份 | 范围放电取接棒者 140% 的一轮武器伤害，半径2.5，每位接棒者存一份 |  |
| 交叠力场 | 爆发为两人平均一轮武器伤害 的 90%，半径2.2，全军冷却2秒 | 爆发为两人平均一轮武器伤害 的 130%，半径2.2，全军冷却2秒 | 爆发为两人平均一轮武器伤害 的 170%，半径2.2，全军冷却2秒 |  |
| 血晶回路 | 献血转为血晶 30%，可存20% 最大生命，每三秒最多提取10% 最大生命 | 献血转为血晶 45%，可存20% 最大生命，每三秒最多提取10% 最大生命 | 献血转为血晶 60%，可存20% 最大生命，每三秒最多提取10% 最大生命 |  |
| 棱镜齐射 | 打击为三人平均一轮武器伤害 的 160%，同靶冷却5秒 | 打击为三人平均一轮武器伤害 的 220%，同靶冷却5秒 | 打击为三人平均一轮武器伤害 的 280%，同靶冷却5秒 |  |
| 量子幽灵 | 一支队伍 3 名，每次闪电额外跳 2 靶，每四秒首个有效命中全队回盾 8% 个人护盾上限 | 一支队伍 4 名，每次闪电额外跳 3 靶，每四秒首个有效命中全队回盾 11% 个人护盾上限 | 一支队伍 5 名，每次闪电额外跳 4 靶，每四秒首个有效命中全队回盾 14% 个人护盾上限 | 本卡每局限领一张。领取后有效交战满120秒、240秒时自动成熟。 |
| 天照之火 | 概率 25%，成功落柱 1 道，首柱200% 的一轮武器伤害，同批后续各120% 的一轮武器伤害，半径2.5 | 概率 35%，成功落柱 2 道，首柱200% 的一轮武器伤害，同批后续各120% 的一轮武器伤害，半径2.5 | 概率 45%，成功落柱 3 道，首柱200% 的一轮武器伤害，同批后续各120% 的一轮武器伤害，半径2.5 | 本卡每局限领一张。领取后有效交战满120秒、240秒时自动成熟。 |
| 晋升之族 | 每阶增幅 6%，升到第 k 阶累计需 6k(k+1) 次释放，阶数无硬上限 | 每阶增幅 8%，升到第 k 阶累计需 6k(k+1) 次释放，阶数无硬上限 | 每阶增幅 10%，升到第 k 阶累计需 6k(k+1) 次释放，阶数无硬上限 | 本卡每局限领一张。领取后有效交战满120秒、240秒时自动成熟。 |

## 神族 · 意念合一

| 卡牌 | Ⅰ档 | Ⅱ档 | Ⅲ档 | 成熟时机 |
| --- | --- | --- | --- | --- |
| 通感 | 正式成员受敌伤时，把本击的 25% 分给同队其他可承伤者。无盾也生效。独自作战时由本人承担。 | 正式成员受敌伤时，把本击的 35% 分给同队其他可承伤者。无盾也生效。独自作战时由本人承担。 | 正式成员受敌伤时，把本击的 45% 分给同队其他可承伤者。无盾也生效。独自作战时由本人承担。 |  |
| 意识流散 | 同队其他正式成员越多，武器与法术伤害越高。增伤上限 135%，按 n／(n＋4) 取值。 | 同队其他正式成员越多，武器与法术伤害越高。增伤上限 190%，按 n／(n＋4) 取值。 | 同队其他正式成员越多，武器与法术伤害越高。增伤上限 250%，按 n／(n＋4) 取值。 |  |
| 联合打击 | 在场每一名正式队员或英雄，使全军武器与法术伤害增加 10.5%。按当次出手的人数计算一次。 | 在场每一名正式队员或英雄，使全军武器与法术伤害增加 13.5%。按当次出手的人数计算一次。 | 在场每一名正式队员或英雄，使全军武器与法术伤害增加 16.5%。按当次出手的人数计算一次。 |  |
| 急速亢奋 | 一名正式成员完成普攻，同队其他正式队员攻速提高 5%，持续 2 秒，最多 3 层。每位来源每 0.6 秒至多贡献一次。 | 一名正式成员完成普攻，同队其他正式队员攻速提高 7%，持续 2 秒，最多 3 层。每位来源每 0.6 秒至多贡献一次。 | 一名正式成员完成普攻，同队其他正式队员攻速提高 9%，持续 2 秒，最多 3 层。每位来源每 0.6 秒至多贡献一次。 |  |
| 灵魂叠加 | 全体在场正式队员的移动避让半径缩小 12%。直接作用于队内挤让，战斗受击区域按模型原值计算。 | 全体在场正式队员的移动避让半径缩小 20%。直接作用于队内挤让，战斗受击区域按模型原值计算。 | 全体在场正式队员的移动避让半径缩小 28%。直接作用于队内挤让，战斗受击区域按模型原值计算。 |  |
| 相互掩护 | 一名队友被敌人直接命中后，另一位同队成员在 3 秒内首次打中该敌人，此次普攻增伤 20%。每个求援标记只兑现一击。 | 一名队友被敌人直接命中后，另一位同队成员在 3 秒内首次打中该敌人，此次普攻增伤 30%。每个求援标记只兑现一击。 | 一名队友被敌人直接命中后，另一位同队成员在 3 秒内首次打中该敌人，此次普攻增伤 40%。每个求援标记只兑现一击。 |  |
| 归队脉冲 | 正式补员实际到队时，为新兵及本队缺盾比例最高的一名老兵各恢复自身盾上限的 6%。 | 正式补员实际到队时，为新兵及本队缺盾比例最高的一名老兵各恢复自身盾上限的 9%。 | 正式补员实际到队时，为新兵及本队缺盾比例最高的一名老兵各恢复自身盾上限的 12%。 |  |
| 心声传递 | 正式队员真实花费能量施法后，把所付蓝量的 12% 转给另一名有缺蓝的同队成员，每次施法一次。 | 正式队员真实花费能量施法后，把所付蓝量的 18% 转给另一名有缺蓝的同队成员，每次施法一次。 | 正式队员真实花费能量施法后，把所付蓝量的 24% 转给另一名有缺蓝的同队成员，每次施法一次。 |  |
| 齐步转进 | 正式成员落在本队行军中心后方超过 3 格，向队伍回归时额外加速 15%。追到 1.5 格内结束。 | 正式成员落在本队行军中心后方超过 3 格，向队伍回归时额外加速 23%。追到 1.5 格内结束。 | 正式成员落在本队行军中心后方超过 3 格，向队伍回归时额外加速 30%。追到 1.5 格内结束。 |  |
| 意识加固 | 同队其他正式成员越多，本人承受的敌方伤害越低。减伤上限 20%，按 n／(n＋4) 取值。 | 同队其他正式成员越多，本人承受的敌方伤害越低。减伤上限 28%，按 n／(n＋4) 取值。 | 同队其他正式成员越多，本人承受的敌方伤害越低。减伤上限 36%，按 n／(n＋4) 取值。 |  |
| 灵魂同步 | 每名正式队员和英雄的正常行军速度，向全军最快真身靠近原差值的 35%。测速取本卡生效前的常态值，飞行、地形和瞬移各用原有移动规则。 | 每名正式队员和英雄的正常行军速度，向全军最快真身靠近原差值的 50%。测速取本卡生效前的常态值，飞行、地形和瞬移各用原有移动规则。 | 每名正式队员和英雄的正常行军速度，向全军最快真身靠近原差值的 65%。测速取本卡生效前的常态值，飞行、地形和瞬移各用原有移动规则。 |  |
| 虚空意识 | 正式队员的主武器命中时，本队尝试生成一个能跟队、作战和承伤的幻影。纯施法兵用一次原生伤害法术的首次实际命中触发。每队每 2 秒至多判定一次，第一席概率 24%。寿命 20 秒，生命取模板最大生命的 45%，攻击威力取模板的 65%。单持本牌每队最多一席。 开放额外席后，第二席为8%，第三席为1%。 | 正式队员的主武器命中时，本队尝试生成一个能跟队、作战和承伤的幻影。纯施法兵用一次原生伤害法术的首次实际命中触发。每队每 2 秒至多判定一次，第一席概率 30%。寿命 24 秒，生命取模板最大生命的 55%，攻击威力取模板的 90%。单持本牌每队最多一席。 开放额外席后，第二席为10%，第三席为1.5%。 | 正式队员的主武器命中时，本队尝试生成一个能跟队、作战和承伤的幻影。纯施法兵用一次原生伤害法术的首次实际命中触发。每队每 2 秒至多判定一次，第一席概率 36%。寿命 28 秒，生命取模板最大生命的 65%，攻击威力取模板的 120%。单持本牌每队最多一席。 开放额外席后，第二席为12%，第三席为2%。 |  |
| 协奏曲 | 远程主武器打中敌人时有 22% 概率号召同队其他可打该靶的成员立即额外集火一次，每队冷却 2.8 秒。各自按一轮武器的 100% 出伤，正常射击照常计时。 | 远程主武器打中敌人时有 29% 概率号召同队其他可打该靶的成员立即额外集火一次，每队冷却 2.4 秒。各自按一轮武器的 145% 出伤，正常射击照常计时。 | 远程主武器打中敌人时有 37% 概率号召同队其他可打该靶的成员立即额外集火一次，每队冷却 2 秒。各自按一轮武器的 200% 出伤，正常射击照常计时。 |  |
| 灵魂夜曲 | 正式成员正常攻击命中有 12% 概率，为全体在场正式队员和英雄回复各自最大生命的 3%。全军冷却 4 秒。 | 正式成员正常攻击命中有 16% 概率，为全体在场正式队员和英雄回复各自最大生命的 4%。全军冷却 4 秒。 | 正式成员正常攻击命中有 20% 概率，为全体在场正式队员和英雄回复各自最大生命的 5%。全军冷却 4 秒。 |  |
| 同步回盾 | 同队至少两人满足自然回盾条件并且确有缺盾时，这些成员的自然回盾速度提高 20%。 | 同队至少两人满足自然回盾条件并且确有缺盾时，这些成员的自然回盾速度提高 30%。 | 同队至少两人满足自然回盾条件并且确有缺盾时，这些成员的自然回盾速度提高 40%。 |  |
| 轮替掩护 | 敌方直接命中打破一名存活队员的个人原生盾时，附近同队真身为其投送持续 3 秒的临时盾，数值为受益者原生盾上限的 8%。每名受益者冷却 9 秒。 | 敌方直接命中打破一名存活队员的个人原生盾时，附近同队真身为其投送持续 3 秒的临时盾，数值为受益者原生盾上限的 12%。每名受益者冷却 9 秒。 | 敌方直接命中打破一名存活队员的个人原生盾时，附近同队真身为其投送持续 3 秒的临时盾，数值为受益者原生盾上限的 16%。每名受益者冷却 9 秒。 |  |
| 换靶接力 | 一名正式成员击杀正常敌人后，让同队另一名可出手队友把下一次正常普攻优先打向附近同层合法敌人。该击加伤 30%，标记保留 3 秒。 | 一名正式成员击杀正常敌人后，让同队另一名可出手队友把下一次正常普攻优先打向附近同层合法敌人。该击加伤 45%，标记保留 3 秒。 | 一名正式成员击杀正常敌人后，让同队另一名可出手队友把下一次正常普攻优先打向附近同层合法敌人。该击加伤 60%，标记保留 3 秒。 |  |
| 镜像归还 | 一个有血的本队战斗幻影到期或被击溃时，给母队缺盾最多的正式成员回 8% 原生盾，同队冷却 3 秒。 | 一个有血的本队战斗幻影到期或被击溃时，给母队缺盾最多的正式成员回 12% 原生盾，同队冷却 3 秒。 | 一个有血的本队战斗幻影到期或被击溃时，给母队缺盾最多的正式成员回 16% 原生盾，同队冷却 3 秒。 |  |
| 分流伤害 | 按直接受击者命中前有个人护盾判定。先将这次来伤降低 20%，再把余量的 50% 分给全军其他可承伤友军。有血幻影按真人的两倍权重承伤。该击采用一次全军分摊。 | 按直接受击者命中前有个人护盾判定。先将这次来伤降低 25%，再把余量的 60% 分给全军其他可承伤友军。有血幻影按真人的两倍权重承伤。该击采用一次全军分摊。 | 按直接受击者命中前有个人护盾判定。先将这次来伤降低 30%，再把余量的 70% 分给全军其他可承伤友军。有血幻影按真人的两倍权重承伤。该击采用一次全军分摊。 |  |
| 意识深化 | 「虚空意识」生成的普通和精英有血幻影最大生命提高 60%。升档时按原生命比例换算。 | 「虚空意识」生成的普通和精英有血幻影最大生命提高 100%。升档时按原生命比例换算。 | 「虚空意识」生成的普通和精英有血幻影最大生命提高 140%。升档时按原生命比例换算。 |  |
| 思维乱流 | 正式武器命中有 12% 概率在该敌人身上附着 4 秒灼烧光环。光环跟随宿主，每秒烧伤宿主及其周围半径 2 格的敌人，各取来源一轮武器的 18%。同一宿主只保留一环。 | 正式武器命中有 16% 概率在该敌人身上附着 4 秒灼烧光环。光环跟随宿主，每秒烧伤宿主及其周围半径 2.4 格的敌人，各取来源一轮武器的 24%。同一宿主只保留一环。 | 正式武器命中有 20% 概率在该敌人身上附着 4 秒灼烧光环。光环跟随宿主，每秒烧伤宿主及其周围半径 2.8 格的敌人，各取来源一轮武器的 30%。同一宿主只保留一环。 |  |
| 法力风暴 | 正式队友越多，施法者本人的真实伤害法术越强。增伤上限 48%，按 n／(n＋4) 取值。 | 正式队友越多，施法者本人的真实伤害法术越强。增伤上限 64%，按 n／(n＋4) 取值。 | 正式队友越多，施法者本人的真实伤害法术越强。增伤上限 80%，按 n／(n＋4) 取值。 |  |
| 灵魂悲腔 | 正式队员或英雄真正阵亡后，全军攻击力和攻速各提高 14%，持续 5 秒。连续真死刷新时长。幻影退场按召唤物结算。 | 正式队员或英雄真正阵亡后，全军攻击力和攻速各提高 20%，持续 5 秒。连续真死刷新时长。幻影退场按召唤物结算。 | 正式队员或英雄真正阵亡后，全军攻击力和攻速各提高 26%，持续 5 秒。连续真死刷新时长。幻影退场按召唤物结算。 |  |
| 镜像夹击 | 有血幻影与它记录的本体在 2 秒内打中同一目标，第二次命中附加本体一轮武器的 30%。每一本体与幻影组合冷却 3 秒。 | 有血幻影与它记录的本体在 2 秒内打中同一目标，第二次命中附加本体一轮武器的 45%。每一本体与幻影组合冷却 3 秒。 | 有血幻影与它记录的本体在 2 秒内打中同一目标，第二次命中附加本体一轮武器的 60%。每一本体与幻影组合冷却 3 秒。 |  |
| 错拍突围 | 同队至少两名正式成员被同一次敌方范围攻击直接命中，受击者获得 2 秒移速和后续范围减伤，分别为 15% 和 12%，每队冷却 8 秒。 | 同队至少两名正式成员被同一次敌方范围攻击直接命中，受击者获得 2 秒移速和后续范围减伤，分别为 22% 和 18%，每队冷却 8 秒。 | 同队至少两名正式成员被同一次敌方范围攻击直接命中，受击者获得 2 秒移速和后续范围减伤，分别为 30% 和 24%，每队冷却 8 秒。 |  |
| 余音传导 | 带「思维乱流」的正常宿主死亡时，将该环剩余寿命和灼伤转移到最近合法敌人，一环最多转移 1 次，沿用原到期时刻。 | 带「思维乱流」的正常宿主死亡时，将该环剩余寿命和灼伤转移到最近合法敌人，一环最多转移 2 次，沿用原到期时刻。 | 带「思维乱流」的正常宿主死亡时，将该环剩余寿命和灼伤转移到最近合法敌人，一环最多转移 3 次，沿用原到期时刻。 |  |
| 合声回流 | 一名正式队员真实施法后，本队另一名成员在 4 秒内首次命中，为施法者回复其原生盾上限的 8%，每次施法只兑现一次。 | 一名正式队员真实施法后，本队另一名成员在 4 秒内首次命中，为施法者回复其原生盾上限的 12%，每次施法只兑现一次。 | 一名正式队员真实施法后，本队另一名成员在 4 秒内首次命中，为施法者回复其原生盾上限的 16%，每次施法只兑现一次。 |  |
| 护盾重置 | 敌方直接攻击结算后，仍活着且有原生盾上限的受击者有机会回满个人原生盾。基础概率 4%，每名其他在场正式队友或英雄再加 0.4 个百分点，单人冷却 12 秒。 | 敌方直接攻击结算后，仍活着且有原生盾上限的受击者有机会回满个人原生盾。基础概率 6%，每名其他在场正式队友或英雄再加 0.6 个百分点，单人冷却 12 秒。 | 敌方直接攻击结算后，仍活着且有原生盾上限的受击者有机会回满个人原生盾。基础概率 8%，每名其他在场正式队友或英雄再加 0.8 个百分点，单人冷却 12 秒。 |  |
| 意志光环 | 每支有正式活兵的小队按兵种类型提供一种全军光环，分别增加攻击力、攻速、减伤或原生盾上限。首个同类光环给 16%，后续同类队伍贡献依次折半。 | 每支有正式活兵的小队按兵种类型提供一种全军光环，分别增加攻击力、攻速、减伤或原生盾上限。首个同类光环给 23%，后续同类队伍贡献依次折半。 | 每支有正式活兵的小队按兵种类型提供一种全军光环，分别增加攻击力、攻速、减伤或原生盾上限。首个同类光环给 30%，后续同类队伍贡献依次折半。 |  |
| 急速施法 | 真实主动法术的基础冷却和能耗各降低 12%。无蓝法术仍受冷却收益，一次施法只按实际所付能量结算。 | 真实主动法术的基础冷却和能耗各降低 18%。无蓝法术仍受冷却收益，一次施法只按实际所付能量结算。 | 真实主动法术的基础冷却和能耗各降低 24%。无蓝法术仍受冷却收益，一次施法只按实际所付能量结算。 |  |
| 英雄之魂 | 英雄的生命、盾上限与武器／法术强度提高 25%，其自带光环的数值增益加深 25%。其他真队员受伤时，指定一名在场英雄先接 55% 的份额，该份再减伤 50%。 | 英雄的生命、盾上限与武器／法术强度提高 40%，其自带光环的数值增益加深 40%。其他真队员受伤时，指定一名在场英雄先接 60% 的份额，该份再减伤 60%。 | 英雄的生命、盾上限与武器／法术强度提高 55%，其自带光环的数值增益加深 55%。其他真队员受伤时，指定一名在场英雄先接 65% 的份额，该份再减伤 70%。 |  |
| 复调轰鸣 | 两支不同小队在 2 秒内分别以真实武器和伤害性原生法术打中同一敌人，在该处引发一次余震。半径 2.2 格，伤害取武器来源一轮的 55%，全军冷却 4 秒。 | 两支不同小队在 2 秒内分别以真实武器和伤害性原生法术打中同一敌人，在该处引发一次余震。半径 2.2 格，伤害取武器来源一轮的 75%，全军冷却 4 秒。 | 两支不同小队在 2 秒内分别以真实武器和伤害性原生法术打中同一敌人，在该处引发一次余震。半径 2.2 格，伤害取武器来源一轮的 95%，全军冷却 4 秒。 |  |
| 静默序曲 | 一支小队脱离有效交战 4 秒蓄好一拍。再次真实命中时给最前方的正式队友一面持续 3 秒的临时盾，并强化下一位同队队员的普攻。盾为受益者盾上限的 12%，强化 35%。 | 一支小队脱离有效交战 4 秒蓄好一拍。再次真实命中时给最前方的正式队友一面持续 3 秒的临时盾，并强化下一位同队队员的普攻。盾为受益者盾上限的 18%，强化 50%。 | 一支小队脱离有效交战 4 秒蓄好一拍。再次真实命中时给最前方的正式队友一面持续 3 秒的临时盾，并强化下一位同队队员的普攻。盾为受益者盾上限的 24%，强化 65%。 |  |
| 意识灵体 | 每支尚有正式活兵的小队维持一个永久灵体。它比母体大、无移动碰撞、无血条，会攻击。其攻击取模板的 110%，攻速取 115%。本队真身受敌伤时，灵体直接化解分给它的 10%。 | 每支尚有正式活兵的小队维持一个永久灵体。它比母体大、无移动碰撞、无血条，会攻击。其攻击取模板的 130%，攻速取 130%。本队真身受敌伤时，灵体直接化解分给它的 14%。 | 每支尚有正式活兵的小队维持一个永久灵体。它比母体大、无移动碰撞、无血条，会攻击。其攻击取模板的 150%，攻速取 145%。本队真身受敌伤时，灵体直接化解分给它的 18%。 |  |
| 交响曲 | 正式成员主目标命中有 10% 概率，向该敌人结算一次全军合击。取所有可打该层目标的正式队员和英雄一轮武器合计的 30%，全军冷却 5 秒。另使「协奏曲」额外集火的伤害提高 25%。 | 正式成员主目标命中有 14% 概率，向该敌人结算一次全军合击。取所有可打该层目标的正式队员和英雄一轮武器合计的 42%，全军冷却 5 秒。另使「协奏曲」额外集火的伤害提高 40%。 | 正式成员主目标命中有 18% 概率，向该敌人结算一次全军合击。取所有可打该层目标的正式队员和英雄一轮武器合计的 55%，全军冷却 5 秒。另使「协奏曲」额外集火的伤害提高 55%。 |  |
| 法术组曲 | 真实施法时，全体在场正式队员和英雄共同吟唱，移动中的队员也能参与。每次施法有 18% 概率获得强奏，每名参与者额外增加本次法术 4% 的伤害，治疗和护盾法术提高对应数值。 | 真实施法时，全体在场正式队员和英雄共同吟唱，移动中的队员也能参与。每次施法有 24% 概率获得强奏，每名参与者额外增加本次法术 6% 的伤害，治疗和护盾法术提高对应数值。 | 真实施法时，全体在场正式队员和英雄共同吟唱，移动中的队员也能参与。每次施法有 30% 概率获得强奏，每名参与者额外增加本次法术 8% 的伤害，治疗和护盾法术提高对应数值。 |  |
| 意念合一 | 提高带“同小队”作用的卡牌数值 15%，并把这些卡上的援护对象、协击成员、人数取样等同队范围延展到全军。每个母事件扩展一次。具体保留的实体数量和编制规则见下文。 | 提高带“同小队”作用的卡牌数值 25%，并把这些卡上的援护对象、协击成员、人数取样等同队范围延展到全军。每个母事件扩展一次。具体保留的实体数量和编制规则见下文。 | 提高带“同小队”作用的卡牌数值 35%，并把这些卡上的援护对象、协击成员、人数取样等同队范围延展到全军。每个母事件扩展一次。具体保留的实体数量和编制规则见下文。 |  |
| 意识分裂 | 每队有血幻影上限提高到 3，幻影伤害提高 50%。第二、三席均须通过递减概率。已有普通幻影时，补位成功有 12% 概率由它分出本家族合法精英幻影，占用本次空席。 | 每队有血幻影上限提高到 3，幻影伤害提高 75%。第二、三席均须通过递减概率。已有普通幻影时，补位成功有 18% 概率由它分出本家族合法精英幻影，占用本次空席。 | 每队有血幻影上限提高到 3，幻影伤害提高 100%。第二、三席均须通过递减概率。已有普通幻影时，补位成功有 25% 概率由它分出本家族合法精英幻影，占用本次空席。 |  |
| 折光编队 | 同队真身确实替队友承担了伤害，供伤者在被保护者侧面投出一次短暂武器投影，反击原攻击者，按供伤者一轮的 45% 出伤，每队冷却 4 秒。 | 同队真身确实替队友承担了伤害，供伤者在被保护者侧面投出一次短暂武器投影，反击原攻击者，按供伤者一轮的 65% 出伤，每队冷却 4 秒。 | 同队真身确实替队友承担了伤害，供伤者在被保护者侧面投出一次短暂武器投影，反击原攻击者，按供伤者一轮的 85% 出伤，每队冷却 4 秒。 |  |
| 同心一线 | 一名成员具备自然回盾条件但本人已满盾时，将该拍本可恢复数值的 40% 引给另一名缺盾的同队正式成员。每个供盾者每个回复节拍只转一次。 | 一名成员具备自然回盾条件但本人已满盾时，将该拍本可恢复数值的 60% 引给另一名缺盾的同队正式成员。每个供盾者每个回复节拍只转一次。 | 一名成员具备自然回盾条件但本人已满盾时，将该拍本可恢复数值的 80% 引给另一名缺盾的同队正式成员。每个供盾者每个回复节拍只转一次。 |  |
| 随行残响 | 队伍开始脱离交战时，已有血幻影自动留守原交手位置最多 2 秒，掩护真队员撤离。之后存活幻影追上队伍，同一幻影每次交战只留守一次。 | 队伍开始脱离交战时，已有血幻影自动留守原交手位置最多 3 秒，掩护真队员撤离。之后存活幻影追上队伍，同一幻影每次交战只留守一次。 | 队伍开始脱离交战时，已有血幻影自动留守原交手位置最多 4 秒，掩护真队员撤离。之后存活幻影追上队伍，同一幻影每次交战只留守一次。 |  |
| 意志继承 | 正式成员真死后，把其常驻攻击与原生盾上限的 15% 暂授本队一名幸存真身，直到原席补员或本战结束。每队至多保有一份遗赠，取较强者。 | 正式成员真死后，把其常驻攻击与原生盾上限的 23% 暂授本队一名幸存真身，直到原席补员或本战结束。每队至多保有一份遗赠，取较强者。 | 正式成员真死后，把其常驻攻击与原生盾上限的 30% 暂授本队一名幸存真身，直到原席补员或本战结束。每队至多保有一份遗赠，取较强者。 |  |
| 英魂意识 | 正式英雄真正攻击命中或施法时有 18% 概率生成自己的有血幻影。按全军共用 1 个英雄幻影席，单独计数。寿命 12 秒，血量取本尊最大生命的 45%。复制英雄普攻及一项已解锁的原生战斗技能，威力 45%。 | 正式英雄真正攻击命中或施法时有 24% 概率生成自己的有血幻影。按全军共用 1 个英雄幻影席，单独计数。寿命 16 秒，血量取本尊最大生命的 55%。复制英雄普攻及一项已解锁的原生战斗技能，威力 60%。 | 正式英雄真正攻击命中或施法时有 30% 概率生成自己的有血幻影。按全军共用 1 个英雄幻影席，单独计数。寿命 20 秒，血量取本尊最大生命的 65%。复制英雄普攻及一项已解锁的原生战斗技能，威力 75%。 | 本卡每局限领一张。领取后有效交战满120秒和240秒时自动成熟。 |
| 灵魂乐章 | 「灵魂夜曲」「交响曲」「协奏曲」「法术组曲」的效果提高 50%，节拍也加快。有冷却者将冷却乘 0.8，依概率触发且无冷却者把概率乘 1.25。进攻乐句追加一次小范围余响，治疗或防护乐句给实际受益者临时盾。 进攻余响半径2格，造成实伤的25%；防护乐句给予5%临时盾，持续4秒。没有其他乐曲时，基础乐句冷却8秒。 | 「灵魂夜曲」「交响曲」「协奏曲」「法术组曲」的效果提高 75%，节拍也加快。有冷却者将冷却乘 0.72，依概率触发且无冷却者把概率乘 1.4。进攻乐句追加一次小范围余响，治疗或防护乐句给实际受益者临时盾。 进攻余响半径2.4格，造成实伤的32%；防护乐句给予7%临时盾，持续4秒。没有其他乐曲时，基础乐句冷却8秒。 | 「灵魂夜曲」「交响曲」「协奏曲」「法术组曲」的效果提高 100%，节拍也加快。有冷却者将冷却乘 0.65，依概率触发且无冷却者把概率乘 1.55。进攻乐句追加一次小范围余响，治疗或防护乐句给实际受益者临时盾。 进攻余响半径2.8格，造成实伤的40%；防护乐句给予9%临时盾，持续4秒。没有其他乐曲时，基础乐句冷却8秒。 | 本卡每局限领一张。领取后有效交战满120秒和240秒时自动成熟。 |
| 灵体巨像 | 全军显现 1 个巨大、无移动碰撞的灵体巨像，随主力扫射大片战场。每 2.5 秒扫一轮，单靶整轮伤害取全军对该目标层常态每秒火力总和的 0.65 秒份。攻速体现在总火力里，扫幅随在场人数 N 增加，总生命与盾量提高光束维持时间。 | 全军显现 1 个巨大、无移动碰撞的灵体巨像，随主力扫射大片战场。每 2.5 秒扫一轮，单靶整轮伤害取全军对该目标层常态每秒火力总和的 0.85 秒份。攻速体现在总火力里，扫幅随在场人数 N 增加，总生命与盾量提高光束维持时间。 | 全军显现 1 个巨大、无移动碰撞的灵体巨像，随主力扫射大片战场。每 2.5 秒扫一轮，单靶整轮伤害取全军对该目标层常态每秒火力总和的 1.05 秒份。攻速体现在总火力里，扫幅随在场人数 N 增加，总生命与盾量提高光束维持时间。 | 本卡每局限领一张。领取后有效交战满120秒和240秒时自动成熟。 |

## 神族 · 辉煌神灵

| 卡牌 | Ⅰ档 | Ⅱ档 | Ⅲ档 | 成熟时机 |
| --- | --- | --- | --- | --- |
| 遗迹武器 | 武器伤害提高 16%。 | 武器伤害提高 26%。 | 武器伤害提高 38%。 |  |
| 遗迹护甲 | 护甲和护盾护甲各提高 1 点。 | 护甲和护盾护甲各提高 2 点。 | 护甲和护盾护甲各提高 3 点。 |  |
| 遗迹火炮 | 攻速提高 13%，远程射程增加 0.8 格，原有武器溅射半径扩大 8%。 | 攻速提高 21%，远程射程增加 1.2 格，原有武器溅射半径扩大 12%。 | 攻速提高 31%，远程射程增加 1.6 格，原有武器溅射半径扩大 18%。 |  |
| 归古曜升 | 每轮主武器首次打中目标，追加该轮武器威力 60% 的真实伤害。 | 每轮主武器首次打中目标，追加该轮武器威力 85% 的真实伤害。 | 每轮主武器首次打中目标，追加该轮武器威力 115% 的真实伤害。 |  |
| 遗迹屏障 | 最大护盾提高 12%。 | 最大护盾提高 20%。 | 最大护盾提高 28%。 |  |
| 古代校准器 | 每 8 秒在队心写下持续 4 秒的准星。队员经过后，下一轮武器伤害提高 18%。 | 每 8 秒在队心写下持续 4 秒的准星。队员经过后，下一轮武器伤害提高 26%。 | 每 8 秒在队心写下持续 4 秒的准星。队员经过后，下一轮武器伤害提高 34%。 |  |
| 破阵楔 | 近战第一次击中满血或满盾的敌人时，忽略其 35% 剩余护甲。 | 近战第一次击中满血或满盾的敌人时，忽略其 55% 剩余护甲。 | 近战第一次击中满血或满盾的敌人时，忽略其 75% 剩余护甲。 |  |
| 备用盾芯 | 被敌人打碎护盾后存活，0.6 秒后恢复 12% 最大盾。每 15 秒一次。 | 被敌人打碎护盾后存活，0.6 秒后恢复 18% 最大盾。每 15 秒一次。 | 被敌人打碎护盾后存活，0.6 秒后恢复 24% 最大盾。每 15 秒一次。 |  |
| 相位足甲 | 敌人施加的减速时间缩短 25%。 | 敌人施加的减速时间缩短 40%。 | 敌人施加的减速时间缩短 55%。 |  |
| 龙骑兵信标 | 追猎者全队换装龙骑兵。连续两炮打中同一个敌人，第二炮会在 0.25 秒后引发一次 25% 威力的内爆。 | 追猎者全队换装龙骑兵。连续两炮打中同一个敌人，第二炮会在 0.25 秒后引发一次 25% 威力的内爆。相位炮威力提高 16%，护盾提高 10%。 | 追猎者全队换装龙骑兵。连续两炮打中同一个敌人，第二炮会在 0.25 秒后引发一次 25% 威力的内爆。相位炮威力提高 32%，护盾提高 20%。 |  |
| 石像守卫 | 狂热者全队换装石像守卫。双眼交叉扫地，可扫中两名侧敌，各受 40% 伤害。对空聚焦一靶，造成 70% 伤害。每第三次贴身出手改用重拳，震波波及 2.2 格。 | 狂热者全队换装石像守卫。双眼交叉扫地，可扫中两名侧敌，各受 40% 伤害。对空聚焦一靶，造成 70% 伤害。每第三次贴身出手改用重拳，震波波及 2.6 格。武器增强 15%。 | 狂热者全队换装石像守卫。双眼交叉扫地，可扫中两名侧敌，各受 40% 伤害。对空聚焦一靶，造成 70% 伤害。每第三次贴身出手改用重拳，震波波及 3 格。武器增强 30%。 |  |
| 相位弹仓 | 远程武器停火 3 秒后装好一枚强弹，下一轮伤害提高 35%。 | 远程武器停火 3 秒后装好一枚强弹，下一轮伤害提高 50%。 | 远程武器停火 3 秒后装好一枚强弹，下一轮伤害提高 65%。 |  |
| 守门石阵 | 每 10 秒在阵前立下持续 6 秒的横文。阵内地敌减速 26%，精英减速减半。 | 每 10 秒在阵前立下持续 6 秒的横文。阵内地敌减速 35%，精英减速减半。 | 每 10 秒在阵前立下持续 6 秒的横文。阵内地敌减速 44%，精英减速减半。 |  |
| 净化者激励者 | 哨兵全队换装激励者。时空束连向 6 格内刚刚开过火的友军，让其攻速提高 18%。每 0.25 秒寻找最近一秒内出手的队友。 | 哨兵全队换装激励者。时空束连向 6 格内刚刚开过火的友军，让其攻速提高 24%。每 0.25 秒寻找最近一秒内出手的队友。 | 哨兵全队换装激励者。时空束连向 6 格内刚刚开过火的友军，让其攻速提高 30%。每 0.25 秒寻找最近一秒内出手的队友。 |  |
| 裂甲铭文 | 阵前金字削去阵内敌人 25% 双甲。有球阵时改为扩宽主环 0.5 格。 | 阵前金字削去阵内敌人 35% 双甲。有球阵时改为扩宽主环 0.75 格。 | 阵前金字削去阵内敌人 45% 双甲。有球阵时改为扩宽主环 1 格。 |  |
| 断刃回旋 | 近战斩杀后向附近地敌投出回旋刃，去程造成 40% 武器伤害，回程造成 20%。 | 近战斩杀后向附近地敌投出回旋刃，去程造成 55% 武器伤害，回程造成 28%。 | 近战斩杀后向附近地敌投出回旋刃，去程造成 70% 武器伤害，回程造成 36%。 |  |
| 侦察机 | 凤凰全队换装侦察机。机炮对地后备好两枚截击弹，飞敌进入射程即可转向齐射。消耗后须再对地开火，且距上次截击至少 4 秒。 | 凤凰全队换装侦察机。机炮对地后备好两枚截击弹，飞敌进入射程即可转向齐射。消耗后须再对地开火，且距上次截击至少 4 秒。机炮增强 18%，导弹增强 16%。 | 凤凰全队换装侦察机。机炮对地后备好两枚截击弹，飞敌进入射程即可转向齐射。消耗后须再对地开火，且距上次截击至少 4 秒。机炮增强 36%，导弹增强 32%。 |  |
| 战地复铸 | 小队 3 秒未受伤后，每秒为伤势最重的队员恢复 2% 最大生命。 | 小队 3 秒未受伤后，每秒为伤势最重的队员恢复 3% 最大生命。 | 小队 3 秒未受伤后，每秒为伤势最重的队员恢复 4% 最大生命。 |  |
| 红球契约 | 两名Ⅴ衔隐刀可合成红球。红阵削去 60% 双甲，每秒造成 80 点基础真实伤害。 | 两名Ⅴ衔隐刀可合成红球。红阵削去 65% 双甲，每秒造成 96 点基础真实伤害。 | 两名Ⅴ衔隐刀可合成红球。红阵削去 70% 双甲，每秒造成 112 点基础真实伤害。 |  |
| 麦加利斯 | 不朽者全队换装麦加利斯。切割束分三段灼穿双甲，使其降低 32%，每次切中刷新 2.5 秒。 | 不朽者全队换装麦加利斯。切割束分三段灼穿双甲，使其降低 42%，每次切中刷新 2.5 秒。武器增强 18%。 | 不朽者全队换装麦加利斯。切割束分三段灼穿双甲，使其降低 52%，每次切中刷新 2.5 秒。武器增强 36%。 |  |
| 神灵部队 | 每支古兵队的编制减少 1 席，保留资深队员，按编制强化剩余成员的生命、护盾与威力。 | 每支古兵队的编制减少 2 席，保留资深队员，按编制强化剩余成员的生命、护盾与威力。 | 每支古兵队的编制减少 3 席，保留资深队员，按编制强化剩余成员的生命、护盾与威力。 |  |
| 远古透镜 | 可对空的远程武器优先拦截飞敌，无空敌时可打地面精英或首领。拦截轮威力提高 45%，冷却 9 秒。 | 可对空的远程武器优先拦截飞敌，无空敌时可打地面精英或首领。拦截轮威力提高 65%，冷却 7.5 秒。 | 可对空的远程武器优先拦截飞敌，无空敌时可打地面精英或首领。拦截轮威力提高 85%，冷却 6 秒。 |  |
| 铭碑继承 | 每队保留最高衔阵亡者的铭牌。下一名同族补员获得持续 8 秒的 14% 临时盾，首击按亡者每级军衔增伤 8%。 | 每队保留最高衔阵亡者的铭牌。下一名同族补员获得持续 8 秒的 20% 临时盾，首击按亡者每级军衔增伤 12%。 | 每队保留最高衔阵亡者的铭牌。下一名同族补员获得持续 8 秒的 26% 临时盾，首击按亡者每级军衔增伤 16%。 |  |
| 日蚀刻印 | 每 9 秒在阵前刻下三字，依次蓄能并在终字打出 95 点爆发。 | 每 9 秒在阵前刻下三字，依次蓄能并在终字打出 135 点爆发。 | 每 9 秒在阵前刻下三字，依次蓄能并在终字打出 175 点爆发。 |  |
| 塔达林升格者 | 死徒全队换装升格者。灵能球击中两名不同敌人，或心灵爆裂命中孤立强敌，施法者回能 5 点。每次施法只回流一次。 | 死徒全队换装升格者。灵能球击中两名不同敌人，或心灵爆裂命中孤立强敌，施法者回能 5 点。每次施法只回流一次。球伤提高 20%，心爆提高 18%。 | 死徒全队换装升格者。灵能球击中两名不同敌人，或心灵爆裂命中孤立强敌，施法者回能 5 点。每次施法只回流一次。球伤提高 40%，心爆提高 36%。 |  |
| 天罚行者 | 巨像全队换装天罚行者。头炮蓄力 0.9 秒，重击地面强敌。炮弹炸开时，落点 1 格内的其他地敌承受 25% 炮伤，再往外至 1.75 格承受 10%。重甲加成只用于直击。友军抢杀原靶时，可保留最多 0.30 秒蓄力，1.5 秒内续接一次。 | 巨像全队换装天罚行者。头炮蓄力 0.9 秒，重击地面强敌。炮弹炸开时，落点 1 格内的其他地敌承受 25% 炮伤，再往外至 1.75 格承受 10%。重甲加成只用于直击。友军抢杀原靶时，可保留最多 0.30 秒蓄力，1.5 秒内续接一次。重炮威力提高 20%。 | 巨像全队换装天罚行者。头炮蓄力 0.9 秒，重击地面强敌。炮弹炸开时，落点 1 格内的其他地敌承受 25% 炮伤，再往外至 1.75 格承受 10%。重甲加成只用于直击。友军抢杀原靶时，可保留最多 0.30 秒蓄力，1.5 秒内续接一次。重炮威力提高 40%。 |  |
| 空席之印 | 每 5 个主轮按古兵的空编制发出碎片，每片为 18% 武器威力，对同靶后续碎片衰减。 | 每 4 个主轮按古兵的空编制发出碎片，每片为 18% 武器威力，对同靶后续碎片衰减。 | 每 3 个主轮按古兵的空编制发出碎片，每片为 18% 武器威力，对同靶后续碎片衰减。 |  |
| 筑光之甲 | 被命中时有 18% 概率吸收 55% 入射伤害，并按吸收量的 65% 反射。冷却 1.5 秒。 | 被命中时有 24% 概率吸收 65% 入射伤害，并按吸收量的 80% 反射。冷却 1.5 秒。 | 被命中时有 30% 概率吸收 75% 入射伤害，并按吸收量的 95% 反射。冷却 1.5 秒。 |  |
| 灵体之刃 | 近战出手时有 18% 概率灵体化 2 秒，期间有 55% 概率避开可闪避的直击。 | 近战出手时有 24% 概率灵体化 2.4 秒，期间有 65% 概率避开可闪避的直击。 | 近战出手时有 30% 概率灵体化 2.8 秒，期间有 75% 概率避开可闪避的直击。 |  |
| 旧灵能武器 | 远程主轮有 16% 概率发出 1.5 倍宽的灵能弹，造成 1.7 倍伤害。 | 远程主轮有 22% 概率发出 1.7 倍宽的灵能弹，造成 1.95 倍伤害。 | 远程主轮有 28% 概率发出 1.9 倍宽的灵能弹，造成 2.2 倍伤害。 |  |
| 相位炮列 | 远程主轮就绪后贯穿主靶后方最多 1 名敌人，各受 65% 威力。冷却 9 秒，拾取校准可立即就绪。 | 远程主轮就绪后贯穿主靶后方最多 2 名敌人，各受 65% 威力。冷却 7.5 秒，拾取校准可立即就绪。 | 远程主轮就绪后贯穿主靶后方最多 3 名敌人，各受 65% 威力。冷却 6 秒，拾取校准可立即就绪。 |  |
| 蚀甲长铭 | 球阵向来路续写 3 格副文。副文同样削甲，多停留 2 秒。 | 球阵向来路续写 4 格副文。副文同样削甲，多停留 2.5 秒。 | 球阵向来路续写 5 格副文。副文同样削甲，多停留 3 秒。 |  |
| 辉晶熔炉 | 本队损失相当于总盾量 35% 的原生盾后，下一轮在靶后喷出 100% 威力的熔光。 | 本队损失相当于总盾量 30% 的原生盾后，下一轮在靶后喷出 135% 威力的熔光。 | 本队损失相当于总盾量 25% 的原生盾后，下一轮在靶后喷出 170% 威力的熔光。 |  |
| 紫球 | 一红一蓝合成一只紫球，保留蓝弧与厚盾。双环削去 75% 双甲，内环真实伤害为外环的 1.5 倍。 | 一红一蓝合成一只紫球，保留蓝弧与厚盾。双环削去 80% 双甲，内环真实伤害为外环的 1.65 倍。 | 一红一蓝合成一只紫球，保留蓝弧与厚盾。双环削去 85% 双甲，内环真实伤害为外环的 1.8 倍。 |  |
| 旧日航母 | 一艘旧日航母随队，放出四架截击机。每 9 秒双束扫地，每靶最多 240 点伤害。 | 一艘旧日航母随队，放出四架截击机。每 8 秒双束扫地，每靶最多 320 点伤害。 | 一艘旧日航母随队，放出四架截击机。每 7 秒双束扫地，每靶最多 400 点伤害。 |  |
| 神灵荣耀 | 首次领取，每支古兵队减少一席。威力、生命和护盾随编制提高：四人加 6%，三人加 9%，两人加 12%，独席加 15%。独席额外晋升一衔。再次领取只提高加成。 | 首次领取，每支古兵队减少一席。威力、生命和护盾随编制提高：四人加 12%，三人加 18%，两人加 24%，独席加 30%。独席额外晋升一衔。再次领取只提高加成。 | 首次领取，每支古兵队减少一席。威力、生命和护盾随编制提高：四人加 18%，三人加 27%，两人加 36%，独席加 45%。独席额外晋升一衔。再次领取只提高加成。 |  |
| 守陵石门 | 首个地敌越过中线时闭门一次，造成 95 点伤害，普通地敌停驻 0.65 秒。 | 首个地敌越过中线时闭门一次，造成 145 点伤害，普通地敌停驻 0.85 秒。 | 首个地敌越过中线时闭门一次，造成 195 点伤害，普通地敌停驻 1.05 秒。 |  |
| 先祖炮阵 | 三枚阵字在原地依次轰击中心，每束造成 75 点范围伤害。 | 三枚阵字在原地依次轰击中心，每束造成 105 点范围伤害。 | 三枚阵字在原地依次轰击中心，每束造成 135 点范围伤害。 |  |
| 虚空指引 | 队心向后写下回廊。阵内友军每秒恢复 4% 原生盾，敌人在阵内出手的伤害降低 12%。 | 队心向后写下回廊。阵内友军每秒恢复 6% 原生盾，敌人在阵内出手的伤害降低 18%。 | 队心向后写下回廊。阵内友军每秒恢复 8% 原生盾，敌人在阵内出手的伤害降低 24%。 |  |
| 先王冠器 | 每支古兵队由军衔最高的一人执掌冠器，同衔者以入队先后决定。冠器达到 100% 标准效能。 | 每支古兵队由军衔最高的一人执掌冠器，同衔者以入队先后决定。冠器达到 125% 标准效能。 | 每支古兵队由军衔最高的一人执掌冠器，同衔者以入队先后决定。冠器达到 150% 标准效能。 |  |
| 不灭圣龛 | 最后一名古兵承受致死打击时锁住一血，封武器 1.2 秒，期间免受敌伤，解封恢复 30% 盾。每队每战一次。 | 最后一名古兵承受致死打击时锁住一血，封武器 1 秒，期间免受敌伤，解封恢复 42% 盾。每队每战一次。 | 最后一名古兵承受致死打击时锁住一血，封武器 0.8 秒，期间免受敌伤，解封恢复 54% 盾。每队每战一次。 |  |
| 曜升刻盘 | 四字刻满后，沿落笔朝向切出 145 点真实伤害。持有归古曜升时提前一拍。 | 四字刻满后，沿落笔朝向切出 200 点真实伤害。持有归古曜升时提前一拍。 | 四字刻满后，沿落笔朝向切出 255 点真实伤害。持有归古曜升时提前一拍。 |  |
| 旧日堡垒 | 获得一座随队浮堡。光环范围 4.5 格，双甲增加 2，回盾提速 20%，武器增强 15%，主炮造成 180 点伤害。 | 获得一座随队浮堡。光环范围 5.5 格，双甲增加 3，回盾提速 30%，武器增强 22%，主炮造成 240 点伤害。 | 获得一座随队浮堡。光环范围 6.5 格，双甲增加 4，回盾提速 40%，武器增强 30%，主炮造成 300 点伤害。 | 本卡每局限领一张。领取后有效交战满120秒和240秒时自动成熟。 |
| 英灵之声 | 额外召来一名本族英雄。血盾与威力提高 45%，范围招式扩大 30%，近旁友军受到 12% 光环强化。 | 额外召来一名本族英雄。血盾与威力提高 60%，范围招式扩大 45%，近旁友军受到 18% 光环强化。 | 额外召来一名本族英雄。血盾与威力提高 75%，范围招式扩大 60%，近旁友军受到 24% 光环强化。 | 本卡每局限领一张。领取后有效交战满120秒和240秒时自动成熟。 |
| 奇点科技 | 古兵威力提高 250%，血盾提高 24%。奇点先聚拢再推开护卫，造成 170 点爆发。 | 古兵威力提高 325%，血盾提高 34%。奇点先聚拢再推开护卫，造成 225 点爆发。 | 古兵威力提高 410%，血盾提高 44%。奇点先聚拢再推开护卫，造成 280 点爆发。 | 本卡每局限领一张。领取后有效交战满120秒和240秒时自动成熟。 |

## 虫族 · 瘟疫侵蚀

| 卡牌 | Ⅰ档 | Ⅱ档 | Ⅲ档 | 成熟时机 |
| --- | --- | --- | --- | --- |
| 撕裂利爪 | 每轮近战有35%概率留下爪痕，持续4秒。快爪削去4%护甲，重刃削去3%攻击，镰爪让治疗减少6%。同一虫兵再次命中可刷新自己的爪痕。 | 每轮近战有45%概率留下爪痕，持续4秒。快爪削去5%护甲，重刃削去4%攻击，镰爪让治疗减少8%。同一虫兵再次命中可刷新自己的爪痕。 | 每轮近战有55%概率留下爪痕，持续4秒。快爪削去6%护甲，重刃削去5%攻击，镰爪让治疗减少10%。同一虫兵再次命中可刷新自己的爪痕。 |  |
| 感染利爪 | 每轮近战有72%概率留下伤口，首次侵蚀在0.15秒后，其后每秒一次。快爪每秒造成1100%武器伤害，持续4秒。重刃为1500%，持续3秒。镰爪为800%，持续6秒。每名虫兵在同一目标上保留一份自己的伤口。 | 每轮近战有84%概率留下伤口，首次侵蚀在0.1秒后，其后每秒一次。快爪每秒造成1500%武器伤害，持续4秒。重刃为2050%，持续3秒。镰爪为1100%，持续6秒。每名虫兵在同一目标上保留一份自己的伤口。 | 每轮近战有96%概率留下伤口，首次侵蚀在0.05秒后，其后每秒一次。快爪每秒造成1950%武器伤害，持续4秒。重刃为2650%，持续3秒。镰爪为1450%，持续6秒。每名虫兵在同一目标上保留一份自己的伤口。 |  |
| 腐蚀毒液 | 酸毒普攻击中主目标有30%概率施毒。蟑螂、破坏者和吞噬者削甲4%，毒爆降攻4%，飞蛇、感染虫和虫后对空酸刺抑疗4%，持续4秒。每名虫兵各留一份，再次施加会续时。 | 酸毒普攻击中主目标有40%概率施毒。蟑螂、破坏者和吞噬者削甲5%，毒爆降攻5%，飞蛇、感染虫和虫后对空酸刺抑疗5%，持续4秒。每名虫兵各留一份，再次施加会续时。 | 酸毒普攻击中主目标有50%概率施毒。蟑螂、破坏者和吞噬者削甲6%，毒爆降攻6%，飞蛇、感染虫和虫后对空酸刺抑疗6%，持续4秒。每名虫兵各留一份，再次施加会续时。 |  |
| 粘稠毒液 | 酸毒普攻击中主目标有25%概率施毒。蟑螂、破坏者和吞噬者减速4%，毒爆抑疗4%，飞蛇、感染虫和虫后对空酸刺降攻4%，持续4秒。每名虫兵各留一份，再次施加会续时。 | 酸毒普攻击中主目标有35%概率施毒。蟑螂、破坏者和吞噬者减速6%，毒爆抑疗6%，飞蛇、感染虫和虫后对空酸刺降攻6%，持续4秒。每名虫兵各留一份，再次施加会续时。 | 酸毒普攻击中主目标有45%概率施毒。蟑螂、破坏者和吞噬者减速8%，毒爆抑疗8%，飞蛇、感染虫和虫后对空酸刺降攻8%，持续4秒。每名虫兵各留一份，再次施加会续时。 |  |
| 瘟疫毒液 | 酸毒普攻击中主目标有72%概率施毒，首跳在0.15秒后，其后每秒一次。蟑螂、破坏者和吞噬者每秒造成1225%武器伤害，共4跳。毒爆每跳2450%，共2跳。飞蛇、感染虫和虫后对空酸刺每跳816.67%，共6跳。每名虫兵各留一份，再次施加会续时。 | 酸毒普攻击中主目标有84%概率施毒，首跳在0.1秒后，其后每秒一次。蟑螂、破坏者和吞噬者每秒造成1650%武器伤害，共4跳。毒爆每跳3300%，共2跳。飞蛇、感染虫和虫后对空酸刺每跳1100%，共6跳。每名虫兵各留一份，再次施加会续时。 | 酸毒普攻击中主目标有96%概率施毒，首跳在0.05秒后，其后每秒一次。蟑螂、破坏者和吞噬者每秒造成2200%武器伤害，共4跳。毒爆每跳4400%，共2跳。飞蛇、感染虫和虫后对空酸刺每跳1466.67%，共6跳。每名虫兵各留一份，再次施加会续时。 |  |
| 体液感染 | 正式虫兵阵亡时，体液对半径2内的敌人造成60%武器伤害。幸存者的攻击降低5%，持续4秒。 | 正式虫兵阵亡时，体液对半径2.5内的敌人造成85%武器伤害。幸存者的攻击降低7%，持续4秒。 | 正式虫兵阵亡时，体液对半径3内的敌人造成110%武器伤害。幸存者的攻击降低9%，持续4秒。 |  |
| 潜伏病灶 | 敌人身上还没有持续毒伤时，第一份毒伤额外延长1秒。同一目标每8秒可触发一次。 | 敌人身上还没有持续毒伤时，第一份毒伤额外延长2秒。同一目标每8秒可触发一次。 | 敌人身上还没有持续毒伤时，第一份毒伤额外延长3秒。同一目标每8秒可触发一次。 |  |
| 钩爪留痕 | 近战命中减速敌人时，有40%概率让最先消退的一份减速多留1秒。每只虫兵每2秒可触发一次，每份减速合计最多延长3秒。 | 近战命中减速敌人时，有55%概率让最先消退的一份减速多留1.5秒。每只虫兵每2秒可触发一次，每份减速合计最多延长3秒。 | 近战命中减速敌人时，有70%概率让最先消退的一份减速多留2秒。每只虫兵每2秒可触发一次，每份减速合计最多延长3秒。 |  |
| 蚀甲针孔 | 刺蛇远射、潜伏者地刺或虫后对地投刺击中已削甲的主目标时，有35%概率使它受到的治疗减少8%，持续4秒。每只虫兵每秒可触发一次。 | 刺蛇远射、潜伏者地刺或虫后对地投刺击中已削甲的主目标时，有45%概率使它受到的治疗减少11%，持续4秒。每只虫兵每秒可触发一次。 | 刺蛇远射、潜伏者地刺或虫后对地投刺击中已削甲的主目标时，有55%概率使它受到的治疗减少14%，持续4秒。每只虫兵每秒可触发一次。 |  |
| 瘟疫虫族 | 虫兵施加的持续毒伤每削去敌人100点生命，就为自己恢复25点生命。与吸血寄生共用每秒自疗上限，取已持有牌中的较高上限，本档为自身生命上限的12%。 | 虫兵施加的持续毒伤每削去敌人100点生命，就为自己恢复35点生命。与吸血寄生共用每秒自疗上限，取已持有牌中的较高上限，本档为自身生命上限的16%。 | 虫兵施加的持续毒伤每削去敌人100点生命，就为自己恢复45点生命。与吸血寄生共用每秒自疗上限，取已持有牌中的较高上限，本档为自身生命上限的20%。 |  |
| 恶意侵蚀 | 瘟疫造成的削甲、降攻、减速和抑疗效果提高10%。控制时间保持原有长度。 | 瘟疫造成的削甲、降攻、减速和抑疗效果提高18%。控制时间保持原有长度。 | 瘟疫造成的削甲、降攻、减速和抑疗效果提高26%。控制时间保持原有长度。 |  |
| 瘟疫爆发 | 命中带有持续毒伤的敌人时，每轮有70%概率引爆剩余伤害最高的病灶，让余下的毒伤立即发作。每个目标每1秒最多引爆一份。 | 命中带有持续毒伤的敌人时，每轮有82%概率引爆剩余伤害最高的病灶，让余下的毒伤立即发作。每个目标每0.8秒最多引爆一份。 | 命中带有持续毒伤的敌人时，每轮有92%概率引爆剩余伤害最高的病灶，让余下的毒伤立即发作。每个目标每0.65秒最多引爆一份。 |  |
| 噩梦虫群 | 一名友军身边半径7内有至少4名染病敌人时，它承受的伤害降低12%。敌群散开后，护冠还能维持2秒。 | 一名友军身边半径7内有至少3名染病敌人时，它承受的伤害降低16%。敌群散开后，护冠还能维持2秒。 | 一名友军身边半径7内有至少3名染病敌人时，它承受的伤害降低20%。敌群散开后，护冠还能维持2秒。 |  |
| 病血回流 | 瘟疫虫族吸血溢出时，将余量的35%送给半径6内生命比例最低的伤员。每0.5秒可救治一人，收到的治疗只传递一次。 | 瘟疫虫族吸血溢出时，将余量的50%送给半径6内生命比例最低的伤员。每0.5秒可救治一人，收到的治疗只传递一次。 | 瘟疫虫族吸血溢出时，将余量的65%送给半径6内生命比例最低的伤员。每0.5秒可救治一人，收到的治疗只传递一次。 |  |
| 滞毒胶质 | 减速中的敌人持续移动1秒，最先消退的一份减速就延长1秒。每个目标每3秒可触发一次，每份减速只触发一次，与钩爪留痕合计最多延长3秒。 | 减速中的敌人持续移动1秒，最先消退的一份减速就延长1.5秒。每个目标每3秒可触发一次，每份减速只触发一次，与钩爪留痕合计最多延长3秒。 | 减速中的敌人持续移动1秒，最先消退的一份减速就延长2秒。每个目标每3秒可触发一次，每份减速只触发一次，与钩爪留痕合计最多延长3秒。 |  |
| 双相毒囊 | 爪伤与毒液在同一个敌人身上交汇时，最先消退的病征额外持续1秒。每个目标每5秒可触发一次，同一病征只受益一次，与潜伏病灶合计最多延长4秒。 | 爪伤与毒液在同一个敌人身上交汇时，最先消退的病征额外持续2秒。每个目标每5秒可触发一次，同一病征只受益一次，与潜伏病灶合计最多延长4秒。 | 爪伤与毒液在同一个敌人身上交汇时，最先消退的病征额外持续3秒。每个目标每5秒可触发一次，同一病征只受益一次，与潜伏病灶合计最多延长4秒。 |  |
| 坏血沉积 | 虫兵连续两轮命中同一目标，会在接下来的4秒内让自己下一次自然发作的毒伤提高20%。每2秒可蓄起一次，引爆病灶时保留这次强化。 | 虫兵连续两轮命中同一目标，会在接下来的4秒内让自己下一次自然发作的毒伤提高30%。每2秒可蓄起一次，引爆病灶时保留这次强化。 | 虫兵连续两轮命中同一目标，会在接下来的4秒内让自己下一次自然发作的毒伤提高40%。每2秒可蓄起一次，引爆病灶时保留这次强化。 |  |
| 残壳泄毒 | 虫兵的护盾被打破时，有40%概率在脚下留下半径2.5的腐液，持续3秒。踏入的地面敌人损失6%护甲，持续4秒。每只虫兵每8秒可留下一滩。 | 虫兵的护盾被打破时，有55%概率在脚下留下半径2.5的腐液，持续3秒。踏入的地面敌人损失8%护甲，持续4秒。每只虫兵每8秒可留下一滩。 | 虫兵的护盾被打破时，有70%概率在脚下留下半径2.5的腐液，持续3秒。踏入的地面敌人损失10%护甲，持续4秒。每只虫兵每8秒可留下一滩。 |  |
| 瘟疫传播 | 虫兵亲自施加的毒伤自然发作时，有70%概率传给半径6内最多2名新敌人。新病灶保留85%的每跳伤害，与原病灶同时消退。每只虫兵每1秒可传播一次，传出的病灶不会自行再传。 | 虫兵亲自施加的毒伤自然发作时，有85%概率传给半径7内最多2名新敌人。新病灶保留95%的每跳伤害，与原病灶同时消退。每只虫兵每0.8秒可传播一次，传出的病灶不会自行再传。 | 虫兵亲自施加的毒伤自然发作时，有100%概率传给半径8内最多3名新敌人。新病灶保留100%的每跳伤害，与原病灶同时消退。每只虫兵每0.6秒可传播一次，传出的病灶不会自行再传。 |  |
| 黑疫气场 | 虫兵亲自削弱敌人时，有30%概率将一项减益传给半径4内的另一名敌人。新减益保留60%强度，与原减益同时消退。每只虫兵每2秒可触发一次。 | 虫兵亲自削弱敌人时，有40%概率将一项减益传给半径5内的另一名敌人。新减益保留70%强度，与原减益同时消退。每只虫兵每2秒可触发一次。 | 虫兵亲自削弱敌人时，有50%概率将一项减益传给半径6内的另一名敌人。新减益保留80%强度，与原减益同时消退。每只虫兵每2秒可触发一次。 |  |
| 加重虚弱 | 敌人每带一份瘟疫减益，身上所有瘟疫减益的强度提高2%，最多计8份。不同虫兵留下的同名减益也计入。 | 敌人每带一份瘟疫减益，身上所有瘟疫减益的强度提高3%，最多计8份。不同虫兵留下的同名减益也计入。 | 敌人每带一份瘟疫减益，身上所有瘟疫减益的强度提高4%，最多计8份。不同虫兵留下的同名减益也计入。 |  |
| 病原体 | 近战虫兵身边半径2内的敌人，每秒受到相当于虫兵武器伤害15%的真实伤害，屏障可吸收。多团雾重叠时，最强的一团全额生效，次强的一团生效25%。 | 近战虫兵身边半径2.5内的敌人，每秒受到相当于虫兵武器伤害22%的真实伤害，屏障可吸收。多团雾重叠时，最强的一团全额生效，次强的一团生效25%。 | 近战虫兵身边半径3内的敌人，每秒受到相当于虫兵武器伤害30%的真实伤害，屏障可吸收。多团雾重叠时，最强的一团全额生效，次强的一团生效25%。 |  |
| 病灶迁移 | 染病敌人阵亡时，有50%概率将一个尚有余毒的病灶移到半径5内另一名敌人身上，保留60%的剩余伤害和原到期时间。每只施毒虫兵每2秒可迁移一次，同一病灶只能迁移一次。 | 染病敌人阵亡时，有70%概率将一个尚有余毒的病灶移到半径5内另一名敌人身上，保留80%的剩余伤害和原到期时间。每只施毒虫兵每2秒可迁移一次，同一病灶只能迁移一次。 | 染病敌人阵亡时，有90%概率将一个尚有余毒的病灶移到半径5内另一名敌人身上，保留100%的剩余伤害和原到期时间。每只施毒虫兵每2秒可迁移一次，同一病灶只能迁移一次。 |  |
| 逆流疫血 | 虫兵遭到普通攻击时，有25%概率让攻击者的攻击降低5%，持续4秒。每只受击虫兵每2秒可触发一次。 | 虫兵遭到普通攻击时，有35%概率让攻击者的攻击降低7%，持续4秒。每只受击虫兵每2秒可触发一次。 | 虫兵遭到普通攻击时，有45%概率让攻击者的攻击降低9%，持续4秒。每只受击虫兵每2秒可触发一次。 |  |
| 交叉病征 | 远程毒液命中已有爪伤的敌人时，有40%概率将一份减益传给它身后半径4内的另一名敌人。保留50%强度和原到期时间。每只虫兵每3秒可触发一次。 | 远程毒液命中已有爪伤的敌人时，有55%概率将一份减益传给它身后半径4内的另一名敌人。保留65%强度和原到期时间。每只虫兵每3秒可触发一次。 | 远程毒液命中已有爪伤的敌人时，有70%概率将一份减益传给它身后半径4内的另一名敌人。保留80%强度和原到期时间。每只虫兵每3秒可触发一次。 |  |
| 瘟疫哨兵 | 传播优先寻找尚未染病的敌人，搜索半径增加1。成功命中健康目标后，同一施毒者需等待2秒才能再次扩大范围。 | 传播优先寻找尚未染病的敌人，搜索半径增加2。成功命中健康目标后，同一施毒者需等待2秒才能再次扩大范围。 | 传播优先寻找尚未染病的敌人，搜索半径增加3。成功命中健康目标后，同一施毒者需等待2秒才能再次扩大范围。 |  |
| 腐液凝结 | 同时被削甲和减速的敌人停步0.5秒后，会在脚下留下半径2的黏液，持续3秒。地面敌人减速8%，离开后仍持续1秒。同一目标每8秒可留下一滩，全军最多保留4滩。 | 同时被削甲和减速的敌人停步0.5秒后，会在脚下留下半径2的黏液，持续4秒。地面敌人减速12%，离开后仍持续1秒。同一目标每8秒可留下一滩，全军最多保留4滩。 | 同时被削甲和减速的敌人停步0.5秒后，会在脚下留下半径2的黏液，持续5秒。地面敌人减速16%，离开后仍持续1秒。同一目标每8秒可留下一滩，全军最多保留4滩。 |  |
| 黑金液体 | 每次毒伤自然发作有55%概率变为黑金毒，伤害取敌人生命上限的10%。普通敌人的单跳上限为40倍武器伤害，首领和领主为32倍。只有能造成更高伤害时才替换，同一目标每2秒最多替换一次。 | 每次毒伤自然发作有68%概率变为黑金毒，伤害取敌人生命上限的14%。普通敌人的单跳上限为55倍武器伤害，首领和领主为42倍。只有能造成更高伤害时才替换，同一目标每2秒最多替换一次。 | 每次毒伤自然发作有80%概率变为黑金毒，伤害取敌人生命上限的19%。普通敌人的单跳上限为70倍武器伤害，首领和领主为54倍。只有能造成更高伤害时才替换，同一目标每2秒最多替换一次。 |  |
| 基因弱化 | 每轮命中有8%概率使敌人的攻击、护甲和移速同时降低15%，持续4秒。每个目标每8秒可触发一次，同一时间保留一组弱化。 | 每轮命中有12%概率使敌人的攻击、护甲和移速同时降低20%，持续5秒。每个目标每8秒可触发一次，同一时间保留一组弱化。 | 每轮命中有16%概率使敌人的攻击、护甲和移速同时降低25%，持续6秒。每个目标每8秒可触发一次，同一时间保留一组弱化。 |  |
| 思维瘟疫 | 每轮命中有3%概率使普通或精英敌人倒戈。倒戈者战死或满10秒时引爆，对半径3内敌人造成250%武器伤害并结算原有掉落。全军每15秒可转化一次，同时最多1名，其中精英最多1名。 | 每轮命中有5%概率使普通或精英敌人倒戈。倒戈者战死或满10秒时引爆，对半径4内敌人造成350%武器伤害并结算原有掉落。全军每12秒可转化一次，同时最多2名，其中精英最多1名。 | 每轮命中有7%概率使普通或精英敌人倒戈。倒戈者战死或满10秒时引爆，对半径5内敌人造成450%武器伤害并结算原有掉落。全军每10秒可转化一次，同时最多2名，其中精英最多1名。 |  |
| 腐骨溃口 | 重刃命中带有至少3种病征的敌人时，对主目标追加60%武器伤害。每只虫兵每3秒可触发一次。 | 重刃命中带有至少3种病征的敌人时，对主目标追加90%武器伤害。每只虫兵每3秒可触发一次。 | 重刃命中带有至少3种病征的敌人时，对主目标追加120%武器伤害。每只虫兵每3秒可触发一次。 |  |
| 败血危象 | 敌人首次在染病时跌破35%生命，便会向半径3内的敌人溅出败血，造成45%武器伤害。每个敌人一生只爆发一次，每名施毒者每2秒可触发一次。 | 敌人首次在染病时跌破35%生命，便会向半径3内的敌人溅出败血，造成65%武器伤害。每个敌人一生只爆发一次，每名施毒者每2秒可触发一次。 | 敌人首次在染病时跌破35%生命，便会向半径3内的敌人溅出败血，造成85%武器伤害。每个敌人一生只爆发一次，每名施毒者每2秒可触发一次。 |  |
| 噬疫蜕壳 | 单次重击即将削去至少15%生命上限时，虫兵吞噬半径6内的一份敌方减益，形成相当于自身生命上限10%的屏障。屏障立即抵挡这次攻击，最多持续4秒，每12秒可蜕壳一次。 | 单次重击即将削去至少15%生命上限时，虫兵吞噬半径6内的一份敌方减益，形成相当于自身生命上限15%的屏障。屏障立即抵挡这次攻击，最多持续4秒，每10秒可蜕壳一次。 | 单次重击即将削去至少15%生命上限时，虫兵吞噬半径6内的一份敌方减益，形成相当于自身生命上限20%的屏障。屏障立即抵挡这次攻击，最多持续4秒，每8秒可蜕壳一次。 |  |
| 游荡病虫 | 病原体的黄雾变为血雾，伤害提高45%。噩梦虫群的绿冠变为血冠，减伤幅度提高40%。两种变化分别强化虫群已经拥有的能力。 | 病原体的黄雾变为血雾，伤害提高65%。噩梦虫群的绿冠变为血冠，减伤幅度提高60%。两种变化分别强化虫群已经拥有的能力。 | 病原体的黄雾变为血雾，伤害提高85%。噩梦虫群的绿冠变为血冠，减伤幅度提高80%。两种变化分别强化虫群已经拥有的能力。 |  |
| 无尽病痛 | 毒伤自然结束或被瘟疫爆发引爆后，有55%概率在原处再次发作，恢复原有持续时间。每次复发额外增加50%的初始伤害，最多连续复发1次。同一目标每秒只会复发一次。 | 毒伤自然结束或被瘟疫爆发引爆后，有70%概率在原处再次发作，恢复原有持续时间。每次复发额外增加80%的初始伤害，最多连续复发2次。同一目标每秒只会复发一次。 | 毒伤自然结束或被瘟疫爆发引爆后，有85%概率在原处再次发作，恢复原有持续时间。每次复发额外增加120%的初始伤害，最多连续复发3次。同一目标每秒只会复发一次。 |  |
| 吸血寄生 | 虫兵直接攻击削去敌人生命时，恢复实际生命伤害的3%。自己的持续毒伤则恢复8%，并可与瘟疫虫族叠加。本牌的每秒自疗上限为自身生命上限的4%。持有瘟疫虫族时，两者共用较高上限。 | 虫兵直接攻击削去敌人生命时，恢复实际生命伤害的5%。自己的持续毒伤则恢复12%，并可与瘟疫虫族叠加。本牌的每秒自疗上限为自身生命上限的4%。持有瘟疫虫族时，两者共用较高上限。 | 虫兵直接攻击削去敌人生命时，恢复实际生命伤害的7%。自己的持续毒伤则恢复16%，并可与瘟疫虫族叠加。本牌的每秒自疗上限为自身生命上限的4%。持有瘟疫虫族时，两者共用较高上限。 |  |
| 意志转移 | 虫兵亲自削去敌人的护甲、攻击或移速时，借走实际损失的10%，加到自己的对应属性上。借值随减益结束，最多持续6秒。每项最多借到自己装备后常驻值的10%，零甲按5甲计算。 | 虫兵亲自削去敌人的护甲、攻击或移速时，借走实际损失的15%，加到自己的对应属性上。借值随减益结束，最多持续6秒。每项最多借到自己装备后常驻值的15%，零甲按5甲计算。 | 虫兵亲自削去敌人的护甲、攻击或移速时，借走实际损失的20%，加到自己的对应属性上。借值随减益结束，最多持续6秒。每项最多借到自己装备后常驻值的20%，零甲按5甲计算。 |  |
| 双巢共疫 | 疫病传播成功后，两名宿主连接4秒。下一次爪伤或毒液续时，另一端也获得这段时长的50%。每条连接只共享一次，每名施毒者每5秒可建立一条。 | 疫病传播成功后，两名宿主连接5秒。下一次爪伤或毒液续时，另一端也获得这段时长的65%。每条连接只共享一次，每名施毒者每5秒可建立一条。 | 疫病传播成功后，两名宿主连接6秒。下一次爪伤或毒液续时，另一端也获得这段时长的80%。每条连接只共享一次，每名施毒者每5秒可建立一条。 |  |
| 疫潮接力 | 3秒内有两名染病敌人阵亡，下次传播半径增加2，额外感染1名敌人。接力可保留5秒，每6秒可发动一次。每条病征最多同时占据4个宿主。 | 3秒内有两名染病敌人阵亡，下次传播半径增加3，额外感染1名敌人。接力可保留5秒，每6秒可发动一次。每条病征最多同时占据4个宿主。 | 3秒内有两名染病敌人阵亡，下次传播半径增加4，额外感染2名敌人。接力可保留5秒，每6秒可发动一次。每条病征最多同时占据4个宿主。 |  |
| 坏血封锁 | 一名敌人同时受到三种有效减益时，封锁它的主动治疗2秒。首领和领主仍可治疗，效果降低15%。同一目标每10秒可封锁一次。 | 一名敌人同时受到三种有效减益时，封锁它的主动治疗3秒。首领和领主仍可治疗，效果降低20%。同一目标每10秒可封锁一次。 | 一名敌人同时受到三种有效减益时，封锁它的主动治疗4秒。首领和领主仍可治疗，效果降低25%。同一目标每10秒可封锁一次。 |  |
| 蚀雾留径 | 携带毒雾的虫兵每移动1距离，沿路留下一段持续2秒的毒迹，每跳造成主雾伤害的35%。每0.4秒最多铺一段，每只虫兵最多保留6段。重叠毒迹取最强，遇到主雾时两者取高。 | 携带毒雾的虫兵每移动1距离，沿路留下一段持续3秒的毒迹，每跳造成主雾伤害的50%。每0.4秒最多铺一段，每只虫兵最多保留6段。重叠毒迹取最强，遇到主雾时两者取高。 | 携带毒雾的虫兵每移动1距离，沿路留下一段持续4秒的毒迹，每跳造成主雾伤害的65%。每0.4秒最多铺一段，每只虫兵最多保留6段。重叠毒迹取最强，遇到主雾时两者取高。 |  |
| 末疫回响 | 体液感染或思维瘟疫引爆后，取爆炸幸存者身上的一份病征，将其以50%强度传给附近最多1名敌人。可向爆区外再传2距离，最多持续4秒。全军每2秒可发动一次回响。 | 体液感染或思维瘟疫引爆后，取爆炸幸存者身上的一份病征，将其以65%强度传给附近最多2名敌人。可向爆区外再传2距离，最多持续4秒。全军每2秒可发动一次回响。 | 体液感染或思维瘟疫引爆后，取爆炸幸存者身上的一份病征，将其以80%强度传给附近最多3名敌人。可向爆区外再传2距离，最多持续4秒。全军每2秒可发动一次回响。 |  |
| 毒虫之王 | 母虫另占1个英雄席，身体以普通V蟑螂为参考，生命×10、攻击×14。疫环半径5，向3名敌人传播，继承40%强度。每6秒从邻近宿主取1份毒伤和1份减益，沿用原有期限。实际自疗、借值分别按40%复制给每位正式队员，每秒分发一次。每人每秒最多恢复4%生命上限，借值最多为该属性常驻参考值的5%，随原租期到期。复制不再分享，借值分享需要意志转移。 | 母虫另占1个英雄席，身体以普通V蟑螂为参考，生命×13、攻击×18。疫环半径6，向4名敌人传播，继承50%强度。每5秒从邻近宿主取1份毒伤和1份减益，沿用原有期限。实际自疗、借值分别按55%复制给每位正式队员，每秒分发一次。每人每秒最多恢复6%生命上限，借值最多为该属性常驻参考值的5%，随原租期到期。复制不再分享，借值分享需要意志转移。 | 母虫另占1个英雄席，身体以普通V蟑螂为参考，生命×16、攻击×24。疫环半径7，向5名敌人传播，继承60%强度。每4秒从邻近宿主取1份毒伤和1份减益，沿用原有期限。实际自疗、借值分别按70%复制给每位正式队员，每秒分发一次。每人每秒最多恢复8%生命上限，借值最多为该属性常驻参考值的5%，随原租期到期。复制不再分享，借值分享需要意志转移。 | 本卡每局限领一张。领取后有效交战满120秒、240秒时自动成熟。 |
| 基因转移 | 每笔有效借值结束时留存其10%。若未持有意志转移，自带基础借值（实际损失的8%，租期4秒，上限取受益兵装备后常驻参考值的8%），与意志转移取较强。每正常敌、每受益兵、每属性仅一次，同兵每属性每6秒最多入账一笔。单笔≤参考值的0.5%，本局累计≤15%。保存所得比例，换装、晋升和复活按相同份额折算一次。母虫分享及第二支供体均不生成留存。 | 每笔有效借值结束时留存其15%。若未持有意志转移，自带基础借值（实际损失的8%，租期4秒，上限取受益兵装备后常驻参考值的8%），与意志转移取较强。每正常敌、每受益兵、每属性仅一次，同兵每属性每6秒最多入账一笔。单笔≤参考值的0.75%，本局累计≤22%。保存所得比例，换装、晋升和复活按相同份额折算一次。母虫分享及第二支供体均不生成留存。 | 每笔有效借值结束时留存其20%。若未持有意志转移，自带基础借值（实际损失的8%，租期4秒，上限取受益兵装备后常驻参考值的8%），与意志转移取较强。每正常敌、每受益兵、每属性仅一次，同兵每属性每6秒最多入账一笔。单笔≤参考值的1%，本局累计≤30%。保存所得比例，换装、晋升和复活按相同份额折算一次。母虫分享及第二支供体均不生成留存。 | 本卡每局限领一张。领取后有效交战满120秒、240秒时自动成熟。 |
| 灾害幼体 | 每批2只，军最多6只。每只生命取装备后普通V巢虫参考生命的50%，普攻取其40%。首击必上幼疫持续毒伤（每跳6%全队参考伤害），并降甲2%。军每6秒产一批，寿命8秒。每只两种病征各1份、各3秒，每只幼体每2秒可刷新一次。其自然持续毒伤每2秒首次跳有30%传播一份给邻近1敌，强度50%。同一孵化位置的幼体再次施毒，只会刷新此前留下的同类病征。幼疫的威力取孵化时在场正式攻击单位的武器伤害中位数。仅剩无武器的正式兵时取装备后V巢虫的常态武器伤害，空阵停产。 | 每批3只，军最多9只。每只生命取装备后普通V巢虫参考生命的65%，普攻取其50%。首击必上幼疫持续毒伤（每跳8%全队参考伤害），并降甲3%。军每5秒产一批，寿命8秒。每只两种病征各1份、各3秒，每只幼体每2秒可刷新一次。其自然持续毒伤每2秒首次跳有40%传播一份给邻近1敌，强度50%。同一孵化位置的幼体再次施毒，只会刷新此前留下的同类病征。幼疫的威力取孵化时在场正式攻击单位的武器伤害中位数。仅剩无武器的正式兵时取装备后V巢虫的常态武器伤害，空阵停产。 | 每批4只，军最多12只。每只生命取装备后普通V巢虫参考生命的80%，普攻取其60%。首击必上幼疫持续毒伤（每跳10%全队参考伤害），并降甲4%。军每4秒产一批，寿命8秒。每只两种病征各1份、各3秒，每只幼体每2秒可刷新一次。其自然持续毒伤每2秒首次跳有50%传播一份给邻近1敌，强度50%。同一孵化位置的幼体再次施毒，只会刷新此前留下的同类病征。幼疫的威力取孵化时在场正式攻击单位的武器伤害中位数。仅剩无武器的正式兵时取装备后V巢虫的常态武器伤害，空阵停产。 | 本卡每局限领一张。领取后有效交战满120秒、240秒时自动成熟。 |
