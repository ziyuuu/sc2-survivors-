# 《星际》1.0 大版本全流程性能方案评估

2026-12-03 · 供玩家确认。建议 **1.5 先量当前正式双版的读档到可玩、密集战和跨关驻留，随后按归因修复；1.6 跟敌方与 Boss，1.7 跟九流派装备，D07 再验证安装后准备与同机 SC2**。本轮先沿玩家旅程独立找候选，再对照 11 月 30 日方案、现行路线图和 1.4 修复。只读检查，未运行游戏或性能测试。两个提交为 main `197ea7f6`、体积优化版 `39fe1e57`，这两个提交的 `src`、Web 和离线构建脚本无差异。正式入口、资源和质量档仍需分别登记。12 月 3 日报告记录的应用构建为 `e9bc7ac8d572`，属于当日已验证构建。共享工作区原有改动在场，本评估的版本比较取 Git 提交。[路线图](../../docs/project/V1X_ROADMAP_20261104.md) · [1.4 双版证据](v14-static-code-fixes-20261203.md)

## 一、玩家旅程与候选

下表中现行路径是每个实验的对照。替代方案的收益为待验证判断。维护成本相近、差异落在测量波动内时，保留现行路径。

| 玩家经历 | 现行路径和可比较方案 | 预期收益及取舍 |
| --- | --- | --- |
| 下载、安装、更新 | Web 已按内容 SHA 去重并写清单。离线 HTML 用 gzip 分块和 base85。体积版用正式 gzip 入口、资源档和 Worker。安装版比较同一 Web 内容全随包、本地基础包加按需资源包，以及相对完整更新的哈希增量。先复用已有压缩与清单。 | 全随包可在断网首次开战，增加下载及安装占用。分包缩短拿到基础包的时间，未安装可用内容会延后。增量需暂存、校验、原子启用与失败后旧包续玩，收益取决于改动比例及磁盘余量。分开记下载、运行库安装、写盘校验、更新峰值空间、实收网络字节与首次可玩。 [Web 构建](../../tools/build-web.mjs#L25) · [离线构建](../../tools/build-demo.mjs#L36) · [已有增量交付](../../docs/project/V04_DELIVERY_20261027.md) |
| 打开、读档和续局 | 正式启动先初始化画质、嵌入资源和账户，再装配界面及背景准备。分别量首次打开、同页续局、重载、同配置进程重启、继续、导入、备份恢复，以及教程接受／跳过。对比现状、从首屏关键路径拆出暂不用的界面模块、只按实际档案准备。分别量 IDB 读取、解码与校验、备份回退、导航重建、资源读取、解压／解析、上传与真实首绘，以及启动或关间必需的保存事务。 | 入口求值主导才拆模块，冷网络主导才减关键请求，磁盘或解码主导才优化对应路径。早期档、晚期装备档与带／不带合法逐关清单的档案各保留代表。保留已校验归档复用、最终可变档校验和失败恢复。 [启动与继续](../../src/app/bootstrap.ts#L49) · [档案会话](../../src/app/run-session.ts#L23) · [资源就绪](../../src/app/asset-readiness.ts#L80) |
| 选完立即出征、首次重特效 | 逐关清单、阵容和存档形态已参与准备。对比现行预热、缩到首战硬依赖并按已购且即将可用的形态／增援补齐，以及保守提前准备少数高概率重特效。按“已准备且用到、漏准备的合法首次、准备后未使用”登记覆盖和成本。先测玩家最快操作，再与自然选购分开。 | 有机会缩短串行等待或移除首击停顿。过窄会在战斗中临时加载，过宽会抢首启时间、驻留和移动热预算。多量购买、变形、死亡、临援、召唤、首次命中、核弹和护盾。商店提前开放保留路线图中的暂缓决定。 [按关资源](../../src/app/stage-content-assets.ts#L14) · [读档依赖](../../src/app/snapshot-preload-plan.ts) · [后台准备](../../src/app/background-preparation.ts) · [战场首绘](../../src/render/scene/battle-renderer.ts#L344) |
| 模拟、AI、寻路 | `World.step`、固定步和空间哈希已存在。现状对照局部精确查询、同一步内有效的索引／缓存、按地图哈希复用静态连通数据。先量网格候选、排序、出生点搜索、狭口碰撞和动态路径失效。Worker／WASM 先限于已证实昂贵的纯数据工作，算复制、同步、峰值和排队成本。 | 精确空间查询可省重复遍历，动态移动、变形、死亡、敌我变化须及时失效。固定种子与输入重放核对命中顺序、目标、移动、冷却、RNG 和回执。维持 60 Hz，单列运行中的欠账和暂停／切场丢弃计数。OpenRA 按格缩小候选可供参照，本作已有格子，重点是格内做多少无用功。 [固定步](../../src/simulation/fixed-stepper.ts) · [空间索引](../../src/simulation/movement/spatial-hash.ts) · [OpenRA ActorMap](https://github.com/OpenRA/OpenRA/blob/release-20250330/OpenRA.Mods.Common/Traits/World/ActorMap.cs) |
| 原版渲染与声音 | 沿整帧拆骨骼／特效采样、提交／实例上传、阴影、透明叠画、折射、泛光和最终合成。提交受限时对比同材质同排序批处理、实例脏区上传。GPU 像素受限时先试有等价输出的可见区限制或避免重复 pass。纹理占驻留峰值时看现有体积版 KTX2 真正转码格式、上传和兜底，再选少量贡献大的纹理。音频比较当前解码与限额常驻、分关准备、长音乐流播，并查音源抢占和循环退场。 | 不同实验分别减少 CPU 工作、GPU 像素或内存。纹理编码小仍可能解码成 RGBA，转码还可能增加峰值。音频限额可能带来再解码与首发迟到。核对声画时序、武器挂点／左右束、队伍区分、透明边、法线和自发光、预警及死亡收尾。石像交叉对地和双束对空分测。 [整帧渲染](../../src/render/scene/battle-renderer.ts#L1575) · [GPU 贴图](../../src/render/loaders/gpu-textures.ts) · [音频](../../src/render/effects/audio.ts) · [Khronos 纹理规范](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_texture_basisu/README.md) · [暴雪原版渲染资料](https://advances.realtimerendering.com/s2008/SIGGRAPH2008%20-%20StarCraftII.pdf) |
| 输入、HUD、账户与舰装 | 高地点选、小地图采样和画质切换已有回归。对比当前拾取与地图级候选索引，当前刷新合批与只更新变化数据／布局，当前结算名单与同一事务内按 ID 建索引。独立计输入到 World 接收和实际画面反馈，覆盖拖动、点地撤退、触屏、手柄、窗口缩放、满仓筛选及战后结算。可选统计测试关闭、已同意但断网、恢复三态。 | 预期减少主线程长帧。任何合批都需保留指令顺序、坡面与崖壁遮挡、选择、报价、分解和入账一次。后台服务、音频抢占或末级备份读取消耗进入实测关键路径时才改。 [拾取](../../src/render/input/battle-picking.ts) · [刷新](../../src/ui/hud/refresh-batch.ts) · [结算](../../src/ui/starship/settlement-view.ts) · [Chrome 交互计时](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/identify-inp-causes) |
| 换关、长局、退出与再进 | 现有高低水位、闲置预算及 GPU/音频释放。对比现状、释放最后一位消费者已离开的资源，以及保留最近的昂贵可重用项。按所有者查地图、图鉴、尸体／尾效、潜在增援、显存目标、纹理像素、姿态、PCM、Blob、在途任务与长期模拟／UI 历史。另查编码→解码→上传时是否同时驻留多份。 | 同一状态返回后的内存斜率与重新上场代价需一起量。分清包体、盘上缓存、应用资源估算、JS 堆、进程组私有字节或 PSS、可取得的 GPU 记账，互有重叠的数不相加。 [就绪与内存水位](../../src/app/asset-readiness.ts#L37) · [闲置模型](../../src/render/units/retained-models.ts) · [Android 内存口径](https://developer.android.com/topic/performance/memory/guide/tools-overview) |
| 移动端发热、中断与恢复 | 当前隐藏页面暂停、请求保存，WebGL 恢复另行准备。对比现状和只在前台且有余力时做可选准备。分开测锁屏、后台停留、旋转、音频焦点、上下文丢失、系统回收及断网重开。对照同机冷态、热态和恢复后；原生热接口随 D07 样例考察。 | 削峰可能降低热机后掉帧，需同时看完成准备花多久。保住最后承诺的检查点、音频与输入状态；异步工作用场景代次清退，无法恢复实时场面的系统回收按已有检查点语义处理。 [当前暂停与恢复](../../src/app/bootstrap.ts#L133) · [D05](../../docs/project/D05_CHECKPOINT_20261023.md) · [Android 热状态](https://developer.android.com/games/optimize/adpf/thermal) |

相对旧案，建议明确增加四个决策对照。**安装更新测事务与峰值空间**，含更新中断、降级启动与清缓存后的存档。**启动缓存分无进程、无站点缓存、驱动缓存未知三件事**，实际驱动冷态可控制才单列。**关卡准备按关键路径和实际用量做账**，避免把硬件时间都归到着色器或把等待移到首次技能。**综合长局核对热、音频焦点、进程回收与恢复后的第一次出招**，把重复的进程退出、换关残留和内存瞬时峰值放进同一份时间线。

## 二、11 月 30 日旧方案逐项判定

| 旧案主项 | 评估及证据 |
| --- | --- |
| 存档、小地图、画质切换、预下载估算 | **已修，转回归。** 11 月 30 日整图序列化 2→1 次，地图底图三关局部高度查询少 29%–46%，合成浏览器样本校验了旧 Blob 退休和离线缓存。12 月又修主档／两备份择优、并发与坏档、特殊关素材失败和教程取消，还减少启动重复校验。保留旧档与备份，另量长档的完整读取、写入和恢复。 [玩家操作报告](player-operations-20261130.md) · [12 月 2 日](v14-global-audit-fixes-20261202.md) · [12 月 3 日](v14-static-code-fixes-20261203.md) · [存储事务](../../src/persistence/save-repository.ts) |
| 整帧计数；活动地图拾取 | **已修，转回归。** `BattleRenderer` 累积接触阴影、场景、后处理，仅记成功显示帧，`pick-surfaces.ts` 与活动地面身份接通。12 月 3 日两版软件 WebGL 第 15 关实点通过，94／23 次绘制为各自一个点击帧。旧版本漏计的绘制列不再用于性能排名。常规与密集战的帧间隔、模拟欠账、切图后输入到画面、移动真机仍缺测。 [双版实点与整帧回归](v14-static-code-fixes-20261203.md) · [PERF-BASELINE-1.5](../../docs/project/PERFORMANCE_TODO.md#perf-baseline-1.5) |
| 逐帧归因、精确模拟查询；九流派连锁 | **继续采用归因，修订候选。** P03／W06 密度，武器范围效果空队列和生化 O03 枚举已优化。P03 192 敌一次选靶距离计算 454,048→18,528，是局部计数。D07 的 W01／量子近战链仍见 `nearby(...).find` 先全排序。只对该调用试单遍最小值 O(k)，对照排序 O(k log k)，每跳结算后重查，保留筛选、同距 ID 和其它依赖全序的调用。性能数待测。 [12 月修复](v14-global-audit-fixes-20261202.md) · [范围结算](../../src/simulation/combat/weapon-patterns.ts#L59) · [生化席位](../../src/simulation/combat/bio-life.ts#L139) · [灵能链](../../src/simulation/combat/psionic-effects.ts#L131) |
| 渲染、批次、原版音画；输入与旗舰 | **继续采用，已修项回归，重构按证据。** 音画索引和 HUD 尺寸复用有历史证据。11 月 20 日旧第 12 关 480 步约省 455 ms 重复尺寸读取，整段 P95 仍为 66.6 ms。粒子对象复用收益不稳定已撤回。12 月修整特效共用绘制与空闲几何，战斗音效去重。优先测正常有声、整帧和点地操作，满仓归 1.7，原版逐项收尾归 D07。 [旧帧耗对照](global-performance-20261120.md) · [12 月 3 日](v14-static-code-fixes-20261203.md) |
| 内存所有权、换关、移动热机 | **继续采用，当前长程缺测。** 11 月 12 日体积版 18 关为四倍驱动加保活的旧路线，跟踪峰值 981 MiB，Chrome 进程组私有内存为采样峰值 6.52 GiB。12 月 2 日第 3 关重载首页，跟踪资源 main 765.8→88.6 MiB、体积版 598.7→30.1 MiB，各一次。前者不是自然长局，后者没有进程或显存数据。跟踪水位用于预备限流。持续热机、原速自然 18 关进无尽、重复回旗舰和退出后占用另验。 [历史驻留](campaign-residency-20261112.md) · [12 月 2 日双版](v14-global-audit-fixes-20261202.md) |
| 读档超时、冷启动与加载 | **超时修复作回归，等待仍缺测。** 11 月 27 日原画质 AMD／ANGLE D3D11 的真实链接可成功而并行完成标志仍为假。当前 `waitForShaderLinks` 核对真实链接、保留进展并支持取消。旧带清单同档首次／彻底退出再开为 103.5／84.9 秒、98.0／88.8 秒，终点是商店可操作。重启后「准备实战模型」仍约 58／60 秒，含绘制、上传、驱动和校验。历史无清单档和同页复用也有独立结果，禁止拼入同一重启样本。12 月归档修复也不能替代完整等待。 [冷载报告](original-shader-cold-load-20261127.md) · [链接等待](../../src/render/scene/shader-preparation.ts#L22) |
| 1.5／1.6／1.7、D07 | **修订旧排期，继续既定收尾。** 旧案一部分按 1.5 虫族、1.6 神族排内容，两族及九流派已在 1.4 接入。1.5 正常游玩、帧耗和内存；1.6 敌兵、波次和 Boss；1.7 装备与构筑。按关／实绘预热、姿态与挂点持久化、精确连锁优化和安装版比较按 D07 当前排期。提前开商店、全层重写、打开大量离屏上下文或无归因迁原生均暂缓。 [现行路线图](../../docs/project/V1X_ROADMAP_20261104.md) · [D07](../../docs/project/PERFORMANCE_TODO.md#d07) · [旧方案](../../docs/superpowers/plans/2026-11-30-sc2-performance.md) |

## 三、调色盘和着色器各在哪个阶段准备

队伍色通常是**数据**。现有 `unit-material-batch.ts` 在实例材质数据写 `TEAM` 行，用原贴图反 alpha 蒙版混入线性队伍色，颜色可进现有批次。优先保留这一条。若多套颜色映射需要更多参数，才比较共用的小型查找表，测额外采样、色域和辨识度。每色烘一套贴图只作为对照，适用于确有固化需要且能覆盖格式的少量静态画面，否则会增包体、显存和批次。依照已确认画面分别核对敌我、精英、原版非队色区域、透明及阵法、量子拟态；整体色调若只是参数可共用，改色调映射路径、输出或光照算法就属于管线组合。[队色及混色](../../src/render/materials/unit-material-batch.ts#L84) · [原蒙版来源](../../tools/material-batch2-source.mjs)

骨骼／实例、HDR 与颜色输出、深度／阴影、折射／位移、透明混合、贴图与材质宏是**绘制组合**。共享同一程序仍可能需要分别上传网格、纹理和实例缓冲，建立渲染目标并做首次实际绘制。`KHR_parallel_shader_compile` 提供当前上下文的非阻塞完成查询。WebGL 2 的应用接口没有导入／导出程序二进制；浏览器和驱动可能复用，进程重启收益只能实测。[WebGL 2 规范](https://registry.khronos.org/webgl/specs/latest/2.0/) · [并行编译规范](https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile/) · [Three.js 渲染器](https://threejs.org/docs/pages/WebGLRenderer.html)

| 时点 | 可完成、可复用的准备 |
| --- | --- |
| 构建时 | 生成内容哈希、原蒙版与线性色表，以及真实材质／绘制遍次的变体清单。为每关列出从地图、编队、卡牌和首批敌我单位出发，递归追到的全部必需文件，包括模型引用的贴图、动画、声音和特效，再校验清单中的文件都随对应档位交付。对比随包提供姿态、挂点和地图派生数组与启动后生成。以模型／动作哈希、稳定骨骼索引、绑定、采样档和算法版本做键，验证左右挂点、变形与死亡。原生样例可随包带编译中间码和 PSO 描述。 |
| 安装／更新 | 核验签名、内容和完整可玩依赖，写入同文件系统临时区域再原子启用。比较直接从本地分块读取与安装时解包，计入更新峰值空间。在候选 Web 安装程序阶段完成离线运行库与静态文件准备，游戏 WebGL 管线在实际渲染上下文处理。 |
| 安装后首次启动 | 识别设备、运行库和能力，读取或按需生成可持久化数组，首战必需优先，取消或失败时恢复。限预算预热实际要用的变体，区分编译／链接、资源上传、真实首绘。只在 D07 小样比较同样的必需内容及额外可选预热，避免把连带等待记成免费。 |
| 完全退出后再开 | 复用已验证的资源、版本化派生数组及可接受的原生缓存。新的 WebGL 上下文重建对象、上传并验证首绘。持久化命中与驱动命中分报，记录首次／后续和上下文恢复三条路径。 |
| 运行时首用 | 实际地图、装备、动作、绘制遍次 和设备组合为准。记录未预料的变体是否触发读盘、解码、链接／上传与停顿。过期任务丢弃结果并释放独占资源，必要素材维持正式的重试或回退。 |

**Windows EXE。** 先试 WebView2 本地 HTTPS 虚拟主机。对照已安装 Evergreen、随包的 Evergreen 离线安装器和 Fixed Version，记录实际绑定、SDK、Runtime、GPU 后端及子进程。只有资源本地化、依赖缩减和预热后，关键路径仍由管线创建或 WebGL GPU 提交主导，才用 D3D12 PSO／Pipeline Library 做等价地形、骨骼、阴影、护盾与扫射小样。适配器或驱动不匹配时重建或回退。[WebView2 分发](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution) · [D3D12 管线库](https://learn.microsoft.com/en-us/windows/win32/api/d3d12/nf-d3d12-id3d12device1-createpipelinelibrary)

**Android APK。** 先用系统 WebView 和 `WebViewAssetLoader` 以稳定本地 HTTPS 源读取随包资源，覆盖飞行模式、APK 更新、WebView 更新、低空间、锁屏及渲染进程重建。若真机瓶颈指向 WebView／图形管线，才比较 Vulkan 样例的 SPIR-V、完整管线和持久缓存；按设备／厂商、`pipelineCacheUUID`、运行时与构建键校验，兼容机型实测，收益与维护成本独立于 Windows 判断。渲染后端迁移仍须完整游戏证明原版表现、内存和首帧收益；相同模拟与存档语义贯穿对照。[WebView 本地资源](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content) · [渲染进程回收接口](https://developer.android.com/reference/android/webkit/WebViewClient#onRenderProcessGone(android.webkit.WebView,android.webkit.RenderProcessGoneDetail)) · [Vulkan 缓存头](https://docs.vulkan.org/refpages/latest/refpages/source/VkPipelineCacheHeaderVersionOne.html)

两端均将可重建资源、派生数据和管线缓存与账户／存档分开。资源按哈希、清单和质量档验，派生数据再带算法版本，原生缓存再带后端 GPU／驱动等兼容标识。中断只保留完整校验批次，坏项或驱动失配单项重建，低空间可走随包原路径。对照安装失败、首次准备杀进程、画质变更、只更换一个资源、运行库或驱动变化、缓存损坏／淘汰、无网和更新回退。旧版能否读取新档应依既有兼容规则和真实夹具确认。Web 与安装版若域或配置目录不同，使用正式导入／导出验证迁移。[资源缓存隔离](../../src/assets/persistent-cache.ts) · [存档契约](../../docs/project/D05_CHECKPOINT_20261023.md)

### 安装版断网首次开战的入口条件

**体积版实际启动链。** `update-compressed-game.mjs` 将正式首页指向 `packedLauncher` 生成的模块，并分别写版本化 Worker、索引和 gzip 程序。当前首页实际指向 `assets/index-1e30ac4fa8ee633e.js`，它绑定 `sites-sw.3f0fbd7ad701d2e54cd1.js`、`sites-pack-index.d36a91109db3e3bb4b5a.js` 和 `sc2-entry.545343f138cc16b0.js.gz`。启动器要求页面有 Service Worker 和 `DecompressionStream`，在同源安全上下文用游戏目录作用域注册，等待脚本 URL 完全匹配且已激活的 Worker **实际控制页面**。它用 `MessageChannel` 确认协议 1、缓存清理和版本化索引能力。握手成功才请求程序，检查 gzip 标记后解压，再以 JavaScript MIME 的 Blob 动态导入。现有失败路径会重试或显示错误。Worker 自己还须 `importScripts` 读取版本化索引，按请求的 `sc2-index` 从本地分包切出资源，必要时解压 GLB。页面随后还会读清单、`runtime-config.json` 和菜单、首战实际依赖，按长度和 SHA-256 校验资源。验收须覆盖页面与 Worker 两类请求、正确 MIME 和宿主对 Blob 模块的许可，标题出现只算中间点。[生成入口](../../tools/update-compressed-game.mjs#L23) · [启动器和握手](../../tools/packed-startup.mjs#L3) · [Worker 资源路由](../../tools/packed-sites-sw.js#L115) · [资源载入](../../src/assets/http-store.ts#L129)

当前压缩入口的 `runtime-config.json` 中 `assetBaseUrl` 为空，资源基址按首页目录解析。安装样例应让程序与画质档依赖都能从本地同源返回，以空缓存、断网且启动过程没有必需的外部请求为前提。统一验到实际操作生效、首次重效果有画面与声音、保存后重开能继续。

| 样例 | 断网首次安装到实战要验证什么 |
| --- | --- |
| Windows WebView2 | Win32 `ICoreWebView2_3` 所引版本明确覆盖 Worker 脚本和其子资源请求，并要求同一浏览器实例共享的各 WebView 使用一致的虚拟主机映射。所引 WinRT 绑定文档写明该映射不适用于 Service Worker 脚本。按最终选择的**绑定与实际 Runtime 版本**分别测，先在断网且无 Web 缓存的机器验证运行库已具备或能随包离线装好，再用固定本地 HTTPS 源读取首页、CSS、模块、Worker 脚本、其 `importScripts` 与 `fetch`、gzip 与 Blob 模块，以及首战实际模型、贴图和声音。多 WebView 场景同时核对映射一致性，记录实际 controller 和本地请求来源。 [Win32 ICoreWebView2_3](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2_3?view=webview2-1.0.3967.48#setvirtualhostnametofoldermapping) · [WinRT CoreWebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/winrt/microsoft_web_webview2_core/corewebview2?view=webview2-winrt-1.0.4022.49#setvirtualhostnametofoldermapping) |
| Android WebView | 用稳定本地 HTTPS 源和 `WebViewAssetLoader` 给页面层的 `WebViewClient.shouldInterceptRequest` 提供本地文件。先用 `WebViewFeature.isFeatureSupported` 核实 `SERVICE_WORKER_BASIC_USAGE` 和 `SERVICE_WORKER_SHOULD_INTERCEPT_REQUEST`，在创建 WebView 或加载页面前注册 `ServiceWorkerControllerCompat` 的 `ServiceWorkerClientCompat`，让 Worker 请求也接到同一本地资源路由。对最终 Android 与 WebView provider 版本，逐个记录 Worker 注册脚本、`importScripts`、内部 `fetch` 实际命中的拦截点及返回字节。另从页面确认安全上下文、gzip 和 Blob 导入、实际接管和握手。首次安装打开飞行模式且保持缓存为空，测到能操控首战并完成一次保存和续战。 [本地资源和页面拦截](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content) · [WebViewFeature](https://developer.android.com/reference/androidx/webkit/WebViewFeature) · [ServiceWorkerControllerCompat](https://developer.android.com/reference/androidx/webkit/ServiceWorkerControllerCompat) · [ServiceWorkerClientCompat](https://developer.android.com/reference/androidx/webkit/ServiceWorkerClientCompat?authuser=0000) |

**覆盖升级、旧 Worker 与存档。** 两端都从旧包开始离线开战并保存检查点，保留旧 Worker 注册和缓存，再断网覆盖安装。Android 常规 APK 整包覆盖默认终止旧进程。官方 `setDontKillApp` 的例外针对特定的继承现有安装并增添 split 的会话。整包升级在新进程中验证读回旧档、识别已有 Worker 注册、复用仍有效的缓存，并更新到新首页指定的控制器。Windows 按实际安装程序行为采样，退出时测重启，支持保活时另采保活路径。仅在支持资源热更新或同进程交付的场景，独立验证仍开着的旧页面继续使用旧索引、新页面使用新索引，以及两者各自的资源哈希。覆盖升级另测缺新索引或更新中断后的恢复，以控制器、握手、资源哈希和首战可玩为准。测试配置或不同产品通道可隔离。**同一产品覆盖升级复用原应用身份、Web 数据目录／配置及 HTTPS 源**，并验证继续游戏找到原档。清理限于资源缓存及本产品受影响的 Worker 注册，保留 IndexedDB 存档。若确需改源或配置，先验证存档迁移再切换。[Android 安装会话](https://developer.android.com/reference/android/content/pm/PackageInstaller.SessionParams#setDontKillApp(boolean)) · [WebView2 用户数据目录](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/user-data-folder) · [现有 Worker 更新回归入口](../../test/packed-worker-update.test.ts)

**备用入口。** 某端的 Worker 路径未通过时，首选在构建或安装阶段用已校验的体积版内容生成普通本地 JavaScript 模块与按哈希直读的独立资源文件。同一玩法构建沿用体积版的模型身份映射、档位行为和资源清单，提供该交付承诺可离线使用的全部依赖；清单中的选择逻辑、有效载荷长度和 SHA-256 逐项核对。直接入口由同源 HTTPS 本地路由提供正确 MIME，绕开 Worker 握手、`sc2-index` 分包代理、运行时 gzip 程序解压和 Blob 程序导入。从一开始让压缩入口与直读入口使用同源的不同路径，例如 `/packed/` 和 `/direct/`，让 Worker 作用域只覆盖前者，两个入口读取同一份存档。若旧安装已有根作用域 Worker，验证只撤销该注册并关闭旧受控页后再开直读页。单列安装包、已安装磁盘、安装／更新峰值空间、首次可玩和首发停顿，比较随包展开与安装时展开的取舍。这一节基于正式源码和平台文档，两个安装样例与备用入口均待目标设备验证。[入口身份映射](../../tools/update-compressed-game.mjs#L18) · [运行时资源 URL 与校验](../../src/assets/http-store.ts#L69)

## 四、下一阶段的最小验证设计

| 阶段 | 首批实测场景和产出 |
| --- | --- |
| **1.5 首批** | 三条主线依次跑。① 带正式逐关清单的神族第 2 关「电荷交接」同档到第 3 关，取冷／同页／完全重启、选完即出征、第一次实际使用重效果；另用新账号首关和旧档继续做轻载，覆盖教程选项、失败恢复及早期档。② 虫族第 12 关轻载及原速密集对比，包含第 15 关高地点地和撤退；历史 480 步夹具仅用于归因。③ 人族种子 529 第 15–17 关，复核友方坑道虫首击、关间换装、回旗舰及重入，取得自然 18 关→长无尽及真实长局样本。启动／断网／背景恢复先做哨兵覆盖。 |
| **1.6** | 按定稿的敌兵／精英／Boss 和关卡，选狭口、空地混合、追击、范围预警与多阶段切换；分别量出生峰、维持高压、预警到伤害、撤退后重新接敌、阶段结束时的残留。比较常规、Boss 单独与混战，玩法设计变化用各自明确真值。 |
| **1.7** | 九个正式构筑各一段代表轻／重战，并取合法满仓、换装、套装、结算和跨版读档，受影响分支加同预算混买。人族分别取临援／火炮、机械多武器／高达、生化副体／治疗；虫族取孵化峰、变形／共享血池、持续酸毒与透明膜；神族取量子连锁、幻影／巨像、换装／字阵／古兵。每组看首次出现、持续、退场与确认后结算。 [九流派正式对照](../../docs/project/NINE_BRANCH_ENCOUNTER_PLAN_20261201.md) |
| **D07** | Web→本地 Web 安装样例→有归因才做等价原生样例。分别采打包预计算、首启后写入、彻底退出后重启，以及运行库／GPU／画质／资源变更重建。同机 SC2 用版本匹配回放或自定义图，普通和密集、单发和空地混战，匹配实际像素、视角、可见单位与特效密度，锁刷新、帧上限和电源。暴雪协议可记录 base build、data version、地图、game loop 和观察单位，快速步进仅诊断逻辑；性能取有呈现的 Windows 客户端，用同系统工具定位游戏窗口呈现流。 [回放协议](https://github.com/Blizzard/s2client-proto/blob/master/docs/protocol.md) · [PresentMon](https://github.com/GameTechDev/PresentMon) |

**正式双版顺序。** 每轮先 main，从正式 Web 入口取本版同档基线和候选，关闭游戏窗口、浏览器／WebView 宿主及相关渲染和采样进程，确认退出后才开始体积版，后者从正式压缩首页和实际 Worker／资源组合取自己的同档基线。两个版本各用隔离配置、同档字节与输入／种子，核应用及资源清单哈希、画质、分辨率、刷新率、冷暖缓存和 GPU 后端。版内 A/B 交替、重型探针另轮。跨版导入单独跑。离线 HTML 按自己的正常入口另验；开发夹具、软件 WebGL、桌面模拟和真机分别列。真机桌面记 CPU/GPU/驱动，Android 或支持目标另列型号、系统、WebView、画质、温度/热状态、供电及亮度，记录 2／10／20 分钟、前后台及回收。Android 用可得的实际呈现与 App/WebView 内存记录，工具不支持的指标写缺测。[FrameTimeline](https://perfetto.dev/docs/data-sources/frametimeline) · [Android 内存](https://developer.android.com/topic/performance/memory/guide/tools-overview)

**记账与验收。** 以首次下载或点击的时间点为起点记录安装／更新、标题可交互、继续或选档、商店可操作、出征可输入的第一张完整帧、首次重效果响应与首次命中。单报主动选购时间。常规与密集各取可比 60 秒，开战头 10 秒及首发另报。记 P50/P95/P99、最慢帧和每分钟超过 50/100 ms 次数、输入到可见反馈、实际模拟步和欠账；CPU 固定步、界面布局、表现、提交和 GPU 各记，同一上下文禁止嵌套同目标 GPU 查询，丢弃 disjoint 样本。峰值取解析、上传、切场与退出边界；暖两轮后重复五轮同一换关／退出位置，空闲 30 秒采驻留及斜率，并复查下次首击。记录进程和 GPU 内存可测范围，标注进程组边界与采样频率。 [异步 GPU 计时](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) · [旧案统一测法](../../docs/superpowers/plans/2026-11-30-sc2-performance.md#三统一测法与候选验收)

**采纳与回退。** 建议先三轮同版估波动，候选合入时做五对串行对照。沿用旧案建议，目标玩家指标的中位改善超过 `max(10%, 同版复测相对波动)` 且至少四对同向，或去掉可稳定复现的实际故障并证实未把代价移到别处。SC2 容差先取同机可比基线并由玩家确认，零长帧窗口逐个分析新增停顿。准备方案同时报额外安装／首启秒数、峰值和长期盘占、首发和后续每次节省。每次节省为正且超出波动时，用额外准备时间除以典型后续节省、向上取整，得出回本所需的**后续启动次数**。按档位与设备各算。可见停顿、输入、峰值内存、恢复或原画质可读性出现可复现退步，或者模拟顺序、RNG、伤害、预警、掉落、事务或回执有非预期差异时，撤回候选并复测回退路径。性能改造先用旧实现作 A/B 及回退。

**全局复核。** 每轮维护一张“旅程节点 × 版本／设备 × 缓存或异常态 × 场景”的覆盖表，标明已测、历史证据、待测与不适用，带版本、输入、采样窗口和来源。对每个长帧、加载空档或持续增长项登记已归因与未解释部分，沿同一时间戳核对 GPU、主线程、系统呈现、磁盘／网络、回收与任务持有者。每次试验只改变一个因素，必要时继续定位，记录反向样本及放弃原因。单个日常修复用一个问题场景和一个正常场景，阶段合入扩到受影响版本，版本签收再覆盖完整旅程和九支。当前开放项为现行双版端到端耗时、真实长局帧耗与驻留、手机热机与中断、安装路径实耗、SC2 同机基线；待玩家确认后从 1.5 首批基线开始。
