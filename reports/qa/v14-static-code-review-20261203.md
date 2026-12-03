# 《星际》1.4 正式游戏源码复核

2026-12-03。main `4da8c96b`、体积优化版 `bcd80941` 的 Git 源码树相同，标识为 `cc3c25f7`。下列依据来自源码、设计数据、依赖图和编译器。此次未运行游戏、战斗模拟或浏览器。12 月 2 日已经修复的三项 P1 和坏槽位问题保留其当时的验证结论。下列待修项针对这两个提交。[上轮修复记录](v14-global-audit-fixes-20261202.md)

## 一、代码冗余与逻辑效率

| 位置 | 从代码可以确定的成本 | 修整方向 |
| --- | --- | --- |
| 武器范围伤害 | `World.step` 在舰队停战和普通战斗两条互斥路径都会调用 `tickWeaponAreas`。函数先将单位、运输舱、经济目标、虫巢、工事展平成一个数组，随后才遍历区域。区域为空时仍完整扫描一次，并在末尾创建空数组。按每秒 60 个有效模拟步计，空队列每个战斗分钟会触发约 3,600 次无效目标收集。 | 先检查区域是否为空。若将候选收集再延迟到首个到期脉冲，须保留同一步开始时的目标快照、命中次序和新增／死亡实体的处理。[固定步](../../src/simulation/world.ts:1533) · [候选收集](../../src/simulation/combat/weapon-patterns.ts:16) · [消费端](../../src/simulation/combat/weapon-patterns.ts:59) |
| 生化协同 O03 | 每个模拟步进入 `bioLifeTick → reconcileBio`，依次为四种兵调用 `w.allies()` 并筛选、排序。即使阵容完全静止，也至少为这一个协调动作扫描全部实体四次。清退多余成员时还会按被清退者再次扫描所属副体。 | 一次遍历按兵种及宿主分组。保留收割者精英优先级、军衔、实体 ID 排序和已付款在途席位的语义。若做跨步缓存，还要覆盖训练、到货、死亡、复活及换装。[调用与保留规则](../../src/simulation/combat/bio-life.ts:139) · [每步入口](../../src/simulation/combat/bio-life.ts:167) · [全表遍历](../../src/simulation/world.ts:684) |
| 启动读档 | 一个有战局的有效槽先在 `readArchive` 校验全部运行数据及装备。启动回调紧接着调用 `restoreRun(snapshot,true)`，再次校验运行数据、复制快照并构造装备状态，再检查是否能使用当前地图。上轮消除的是写入新档的重复解析，此处仍有两次运行数据校验。 | 拆出带实际地图的校验，复用本次读取已经得到的归档结果。对外部导入、槽位回退及校验后至提交间的状态变化保留独立防护。[归档](../../src/persistence/archive.ts:33) · [启动](../../src/app/bootstrap.ts:53) · [地图和状态校验](../../src/simulation/world.ts:359) |
| 特效代码和闲置对象 | 以函数体至少三条语句、160 个字符且正文相同为条件，找到 6 组重复。其中两套英雄枪械有相同的构造和事件处理，但可视飞弹状态与升级叠层各有用途。另有确定的无效开销：普通医疗特效实例创建一个 32×20 分段球体几何，整个类没有读取它。 | 球体可以移除。重复的枪械、精灵、带状特效适合复用相同的绘制操作，两条渲染路径仍需各自维护材质、对象池和重置时机。没有测得这些项的 GPU 耗时或字节收益。[医疗特效](../../src/render/effects/ordinary-medical-effects.ts:19) · [普通枪效](../../src/render/effects/hero-basic-effects.ts:43) · [升级枪效](../../src/render/effects/confirmed-hero/approved-gun-effects.ts:50) |
| 战斗结算与观测耦合 | 剥离类型导入后的模块图有一个 151 模块的循环依赖组。一个直接例子是 `observation` 调用生化活动和恢复逻辑，`bio-combat` 又反向调用 `observeRecovery`。该组使局部重构需要检查较多调用者，图上有环本身不能证明战斗会死循环。 | 优先划清治疗和伤害的结算顺序、玩法回调与只读统计的职责。调整前应保留重复计数防护及关闭统计时照常生效的生化被动。[观察入口](../../src/simulation/observation.ts:13) · [反向依赖](../../src/simulation/combat/bio-combat.ts:3) |

**可达性和未使用声明。** 扫描两工作区的正式输入。每个 `src` 目录有 742 个 Git 跟踪文件和一个实际用于构建的生成登记表。702 个 TS／JS 模块中，680 个经正式 Web 入口的值导入可达，共 3,152 条本地模块依赖边。另识别 11 个位于 `src` 之外的契约或资源输入。22 个入口外模块逐类区分为纯类型声明、平台适配、预览与工具、生成器输入以及旧 HUD 候选。例如开场脚本由构建插件间接嵌入，小地图威胁辅助仍由测试引用。把它们全部删除会破坏其他入口。[开场生成](../../tools/import-opening-reference.mjs:21) · [首页嵌入](../../tools/opening-vite-plugin.mjs:2) · [测试引用](../../test/ui-battle-feedback.test.ts:5)

额外启用编译器的 `noUnusedLocals` 和 `noUnusedParameters`，得到 226 条诊断，包括 200 条未读取声明或参数、4 条未读取的构造属性、2 条整组未用的导入、20 条未使用的类型等声明。公开回调签名和类型导入也在其中，不能将 226 直接换算为可删除函数数或包体收益。

## 二、从源码确认的缺陷与卡死风险

| 优先级 | 玩家或开发者会遇到什么 | 调用链、边界及修复目标 |
| --- | --- | --- |
| P1 · 无尽分钟奖励 | 某些损坏的无尽检查点能将首次战斗步困在奖励补发循环中。对于异常游标，自增既可能带来大量补算，也可能因浮点精度而无法推进。正常新局游标从零开始。 | 归档按默认值核对字段类型，无尽专用校验检查轮次和开始时间，但未约束已发分钟游标。固定步在返回前补齐差额。应按有效战斗钟校验计数、限制单步工作量，并维持每分钟仅一张奖励收据、合法旧档可恢复。[存档校验](../../src/simulation/persistence/run-fields.ts:114) · [无尽状态](../../src/data/endless.ts:74) · [补发循环](../../src/simulation/world.ts:1523) |
| P1 · 腐蚀持续伤害时钟 | 损坏的持续腐蚀记录还有一条独立路径使单步停滞。普通施放按秒结算。 | 恢复会检查间隔为 1 秒、数值有限、下一跳相对起止时刻的位置，但没有将起止和下一跳约束到可推进的战斗时间。执行端按一秒反复补齐，到期堆清理在其后。建议恢复前校验时钟和本次剩余周期，在执行端保证每次迭代确实推进且工作量有界，同时保留正常刷新和最后一跳。[恢复条件](../../src/simulation/combat/statuses.ts:10) · [逐跳结算](../../src/simulation/combat/statuses.ts:22) · [正式入口](../../src/simulation/world.ts:1521) |
| P2 · 战役高地指向 | 有高差的战役地形会把移动点击投到零高度平面，手动技能在只有战役地面可命中的位置可能点不出来。 | 战役的新旧两种地面都使用 `campaign-traversable-ground`。移动和技能拾取只识别旧地图与无尽地面的名称。前者回退到平面，后者没有命中就直接返回。应共用地面标识，继续区别崖壁和可走地面。影响范围为经过这两个拾取入口的鼠标和触摸操作。[地面生成](../../src/render/terrain/layered-ground.ts:59) · [旧地面生成](../../src/render/terrain/campaign-ground-legacy.ts:106) · [两种拾取](../../src/render/input/battle-picking.ts:7) · [玩家输入](../../src/ui/mobile/input.ts:58) |
| P2 · 新兵种实战统计 | 正式常规兵表有 48 个家族。统计契约只列原有 30 个，三族新增的各 6 个均缺失。开启统计时，这些兵的普通身份被阵容采集跳过，按该身份上报的贡献归入「未归属」。 | 观察来源先解析英雄、精英或兵种身份，采集器再按白名单过滤。需要让客户端和后端共用完整身份表，并保留原统计 ID。影响的是启用统计后的按兵种归因；本地九流派工具直接接入模拟观察口，已有 DPS 表的口径要按各自产出工具判断。[游戏兵表](../../src/data/races.ts:16) · [统计契约](../../tools/backend/contracts.mjs:5) · [过滤处](../../src/services/game-observer.ts:16) · [本地观察工具](../../tools/qa-nine-branches.mts:17) |
| P2 · 绘制次数失真 | 开发性能面板的 draw calls 和三角形数，在使用多次绘制的后处理路径时可能只显示最后一次绘制。低读数会误导对瓶颈的判断。 | 渲染器启用多个后处理通道，报告直接读取 Three.js 的 `renderer.info.render`。锁定版本默认在每次 `renderer.render` 时重置计数。应以完整可见画面为边界重置并采样，预热和离屏检查单独计量。[后处理构造](../../src/render/scene/battle-renderer.ts:212) · [正式绘制](../../src/render/scene/battle-renderer.ts:1574) · [报告读取](../../src/render/scene/battle-renderer.ts:1594) |

这两个 P1 是特定损坏状态下的源码结论。本轮没有观察到正常存档自然进入这些状态。已有八步上限限制的是一次画面刷新内的模拟步数，无法中断单个已经开始的同步步骤。对照检查了 113 个 `while`、1 个 `do…while` 和 9 个省略条件的 `for` 的位置及代表调用链。近战寻路有访问节点上限，资源准备有重试上限。循环清单仅用于定位，其余循环的所有可达状态尚未逐一证明。[固定步边界](../../src/simulation/fixed-stepper.ts:9) · [寻路退出](../../src/simulation/movement/melee-approach.ts:70) · [资源重试](../../src/assets/preparation-wait.ts:7)

## 三、九流派的设计接线

直接读取正式卡表与设计契约，九支各有 45 个互不重复的卡 ID，每支含 9 个紫节点和 3 个橙节点。普通购卡和免费领节点分别在两个正式入口分派到九支处理器。图标表有九个不同定义，普通分支牌绘制分支标志，节点按定稿用原卡画及分支名。[普通购卡](../../src/simulation/expedition-economy.ts:107) · [节点派发](../../src/simulation/combat/armed-support.ts:82) · [标志绘制](../../src/ui/intermission-skin/skin.ts:94) · [标志设计](../../docs/project/FACTION_BRANCH_MARKS_20261126.md)

对全部 405 个 ID 再核对一次游戏逻辑中的引用。399 个能在模拟源码里找到直接写出的 ID 或卡阶属性。余下 6 张均属虫群增殖，分别是跳虫投放、畸变护卫、腐蚀空群、寄生战群、巢穴攻势、虫巢围城。它们共用一张周期投放表。购卡读取冷却并登记计时器，到期后按同一个 ID 读取兵种、数量和寿命，加入增援队列。这个检查验证了六张牌的共用通路；对于其余 399 张，引用也可能只用于购卡或特效提示，每个效果的数值仍须追到结算处才能确认。[六张牌的投放参数](../../src/data/zerg-swarm-rules.ts:12) · [购卡设定计时器](../../src/simulation/progression/zerg-swarm-acquisition.ts:37) · [到期入队](../../src/simulation/combat/zerg-swarm.ts:132) · [组装增援](../../src/simulation/combat/zerg-swarm-spawn.ts:169)

| 流派 | 本次沿代码追到的规则 |
| --- | --- |
| 武装支援 | 同名白牌再次购买只升阶，进度增量为零。购买收据按报价 ID 去重。[进度写入](../../src/simulation/progression/build-progress.ts:73) |
| 末日兵器 | 高达首次领取直接生成独立单位。宿主转换是旧档迁移路径，死亡后使用配置的 60 秒返场时钟。[授予与返场](../../src/simulation/combat/doomsday-gundam.ts:62) · [配置](../../src/data/terran-doomsday.ts:56) |
| 生化协同 | 购卡时结算卡阶、收据和属性刷新。领取 O03 后按四个家族保留成员及提升军衔；其每步重复扫描见上表。[购卡](../../src/simulation/combat/bio-acquisition.ts:34) · [成员选择](../../src/simulation/combat/bio-life.ts:139) |
| 虫群增殖 | 孢子检查冻结出手武器和主目标，针对孢子的随机掷点在物理武器白名单之后；虫后爪击通过，酸刺不列入。[资格判定](../../src/simulation/combat/zerg-swarm-spores.ts:29) · [武器表](../../src/data/zerg-swarm.ts:65) |
| 基因进化 | 融合先检查可用席位和合格供体，成对身体只选代表采集基因，保留家族至少三席的门槛。[供体与融合](../../src/simulation/progression/evolution-acquisition.ts:66) |
| 瘟疫侵蚀 | 侵蚀记在目标账本，同属性衰减按乘积累积，并分别限制护甲、攻击、移动和治疗削弱；首领适用更低上限。[侵蚀结算](../../src/simulation/combat/plague-ledger.ts:19) |
| 灵能掌控 | 聚能水晶在交战、停止操作、场上无水晶时落在队伍中心。存续状态独立检查 60 秒期限，重新控制光标不会撤销已落地的水晶。[生成与持续](../../src/simulation/combat/psionic-spells.ts:92) |
| 意念合一 | 在场正式成员按小队分组，英雄单独识别。血幻影按第一、第二、第三只读取不同概率，永久幻影走独立路径，灵体巨像从正式成员取属性。[编制](../../src/simulation/combat/unity-roster.ts:10) · [幻影](../../src/simulation/combat/unity-projections.ts:21) · [巨像](../../src/simulation/combat/unity-beam.ts:33) |
| 辉煌神灵（考古） | 领牌立即协调古代席位、融合及对应支援，按兵种处理在场人员和已付款在途席位。阵法使用编队几何，石像守卫按目标进入专属武器逻辑。[领牌](../../src/simulation/progression/archaeology-acquisition.ts:17) · [席位](../../src/simulation/combat/archaeology-roster.ts:20) · [阵法](../../src/simulation/combat/archaeology-fields.ts:61) · [守卫武器](../../src/simulation/combat/archaeology-guardian.ts:26) |

九支正式入口及上述代表规则有源码依据。405 张牌各档的每个效果、派生攻击顺序及所有跨分支组合，仍需逐条核对才能称为完整设计验收。静态运算次数也不能直接换算成真机帧率。

## 复核入口

在项目根目录运行 `node tools/inspect-v14-source-structure.mjs`，加 `--details` 可列出循环位置、跨模块循环依赖及同体函数。工具逐文件解析源码，剥离 TS 类型后统计值导入，跟踪字面量动态导入；CSS、HTML、JSON 作为资源输入。对几何材质的纯字面量生成表仅解析模块。依赖图表示文件间的可达性，不表示文件中的每个分支都会执行。另用 `node node_modules/typescript/bin/tsc --noEmit --noUnusedLocals --noUnusedParameters --pretty false` 取得未使用声明诊断。[静态复核工具](../../tools/inspect-v14-source-structure.mjs)
