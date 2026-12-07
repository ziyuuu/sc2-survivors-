# 1.5 神族档的 GLB 嵌入贴图复用

2026-12-07。正式应用 `2f3f5819d403`，存档 schema 32。原画质 `main 4a197a40` 的发行资源为 `2871f98cf1dd`，体积版 `d060aac0` 低档为 `36dafa867b7b2`。使用种子 112611、玛·萨拉、神族第 2 关整备的正式 QA 档，SHA-256 `e68d2a448a06dc289674b0980c06f4f2a5740bfb25e6b0405698c00e1abe3be2`。本轮完成离线验证和可独立接入的原画质候选。真实读档、进程驻留和显存收益待串行桌面 A/B。 [正式构建来源](v15-cross-stage-draws-20261207.md) · [同档读档归因](v15-load-io-20261204.md)

## 原画质与体积低档

同档初始场景及整备准备共复跑 63 个不同 GLB、64 次解析，含营救载体和出生／死亡体、初始单位、拾取物、两种弹体、公共爆虫模板、趣味道具及存档模型。调用正式 `prepareSnapshotAssets` 的依赖入口，并用原 GLTFLoader 与游戏材质绑定解析发行字节。确认每份模型的长度和 SHA-256。地形使用的 5 份摆件有 14 条 `sc2asset:` 外部图片引用。111 个公共源特效计划项属于既有预备材质路径，其 GLB 几何解析时绑定外部预备材质。贴图表声明 442 项，实际位图请求还受可见材质、辅助层和团队色替换影响。测量范围结束于第 2 关商店准备，暂未采集随后出征新增的工作。 [同档离线复现](../../tools/qa-v15-embedded-images.mts) · [地图引用](../../src/render/loaders/semantic-gltf.ts) · [源特效的预备材质路径](../../src/render/effects/source/materials.ts)

| 观测量 | 原画质对照 | 原画质候选 | 体积低档既有路径 |
| --- | ---: | ---: | ---: |
| 到达 `createImageBitmap` 的请求 | 427 | 283 | 267 |
| 相同原字节、MIME 与有效解码选项的重复请求 | 144 | 0 | 0 |
| 这些请求的 RGBA 基础层估算 | 758.93 MiB | 488.59 MiB | 242.16 MiB |
| 材质保留的贴图包装对象 | 663 | 663 | 663 |
| 根据 Three WebGL 缓存规则推导的纹理分配数 | 428 | 287 | 271 |
| 满驻留、全上传的 RGBA 与 mip 层估算 | 1,011.99 MiB | 658.28 MiB | 324.40 MiB |

原画质重复项对应约 **270.34 MiB** 的 RGBA 基础层和 **31.58 MiB** 的编码图片输入。候选复用解析后的图片，对正式 GLB 的读取与校验仍按原路径执行。该样本所有位图的有效选项均为 `premultiplyAlpha: none` 与 `colorSpaceConversion: none`。重复集中在使徒、追猎者、哨兵等本体与死亡体、坦克的多个形态，以及独立的公共爆虫和单位爆虫解析。原画质对照与候选的材质名称、槽位、图像身份、采样器、色彩、UV 通道、缩放、偏移、旋转与贴图元数据按绑定逐项生成摘要，SHA-256 同为 `b068dc13969ac434b332322106bb34c47f14c4c4336137e82850a20736d43a58`。

体积低档的 442 个声明项都有跨档图像身份，使用发行版已有的 `family:hash:mime` 与解码选项共享。离线重放使用正式分包索引切片、必要时解 gzip，校验包内实际模型字节及发行应用中的改写材质哈希。由于 Node 环境无真实 WebGL 扩展，267 笔中有 18 笔属于可用 KTX2 旁路的位图回退，表格中的体积版数值按这一回退口径计算。跨画质切换需要原有的三档身份和回滚机制。 [体积版跨档身份](../../src/render/loaders/gltf-image-identities.ts) · [贴图换档](../../src/render/loaders/managed-textures.ts)

以真实使徒和死亡体的 10 个 PNG 请求做补充小样，7 个独立图片。Pillow 12.2 在 Windows 上按 AB、BA、AB、BA 交错解码，内存中的 RGBA 逐张哈希完全相同。重复解码与共享解码的中位分别为 338.5 和 225.4 毫秒。该样本预先解析了身份，测量不包含 Chrome 解码并行、候选哈希、GLB I/O、GPU 上传或首次材质绘制。此前正式 `003dc7a91e68` 的冷读调用栈在约 14.9 秒长任务中约 14.1 秒停在 `getProgramInfoLog`，约 0.38 秒停在 `texSubImage2D`。当前结果更直接支持减少贴图驻留的假设，无法据此推算选档到商店能省几秒。 [先前正式调用栈](v15-load-io-20261204.md#单次原画质调用栈复测)

## 销毁、失败和画质边界

- 候选只为原画质正式 HTTP 入口的内置 `ImageBitmapLoader` 合并嵌入图。使用 bufferView 的完整 SHA-256、MIME、有效解码选项键控图片，照旧生成每份材质的 Texture 包装。团队色、法线／高光派生图和伴随 Alpha 层仍走各自的来源与色彩路径。派生图已有独立 URL 共享，跨 GLB 匹配同名文件或模型名会把这些路径误合并。 [原画质候选](../../tools/fixtures/v15-embedded-image-sharing-20261207.ts) · [派生贴图绑定](../../src/render/materials/unit-material-loader.ts)
- Three r186 按 `Source` 和纹理缓存键分配 WebGL 纹理。相同图像的不同采样器或色彩空间仍会产生不同 GPU 存储。UV 通道和旋转留在包装对象，通常可以使用同一个 GPU 存储。对于相同缓存键，Three 在最后一个已上传包装销毁时回收 GPU 对象，图片随最后一个强引用释放。本轮用真实 `WebGLTextures` 管理逻辑与替身 GL 验证同键包装分批销毁、异色彩空间的独立分配、再进时的重新创建。测试也捕获了重新克隆后已有同键存储发生一次重新上传，因为克隆会提高 Source 版本。表中 353.71 MiB 是理论分配差，实际驱动分配、拷贝与上传量需在桌面采样。 [Three 引用计数与上传逻辑](../../node_modules/three/src/renderers/webgl/WebGLTextures.js) · [生命周期反证测试](../../tools/qa-v15-embedded-image-sharing.test.mts)
- 并发同图只有一个成功的共享解码。若拥有解码的解析器失败，等待者回退到自己的解析路径，新解析可重新取得共享源。还核验了 MIME、位图设置、实际字节不同，以及 URI／非位图分支。GC 测试确认缓存弱引用不会在最后一个包装与解析器释放后保活图像。现有换关路径仍回收批次包装与预热集合，真实换关、同页重载、浏览器重启和 WebGL 上下文恢复继续纳入桌面 A/B。 [现有非必要批次退休](../../src/render/scene/battle-renderer.ts) · [共享 Source 容器](../../src/render/loaders/shared-image-sources.ts)

## 复现与交接

从 `D:\星际` 运行。选项 `SC2_EMBEDDED_PNG_SAMPLE=1` 额外调用本机 Pillow，仅用于原画质对照。

```powershell
$original = 'C:/Users/zyuu/.codex/worktrees/v14-main-integration/星际/dist/v15-20261207-control'
node --import tsx tools/qa-v15-embedded-images.mts $original main
node --import tsx tools/qa-v15-embedded-images.mts $original main --candidate
node --import tsx tools/qa-v15-embedded-images.mts sites/size-optimized-site/public compact
node --expose-gc --import tsx --test tools/qa-v15-embedded-image-sharing.test.mts
node tools/qa-v15-embedded-image-overlay.mjs '<已冻结的独立 main 源码目录>'
```

离线两版复跑、原画质逐槽复核、候选共享模块类型检查和 `docs:check` 通过。5 项共享定向测试与 17 项既有读档及依赖回归均通过。最后一条命令在正式 `main` 源码上验证过接线位置，只输出两份候选源码，供协调方在隔离副本验证。获得独占时段后，用同一 schema、档案、资源清单和原画质设置做交错冷读及热重入，记录选档到商店、商店到首帧和首击、解码计数、上传量、渲染与 GPU 进程私有字节、战场帧尾和离场 30 秒后的驻留。取样按相同模拟步核对画面与状态。若实际驻留收益没有重复出现，或换关重入上传与帧尾退步，保留现行实现。体积版和手机各自按正式入口和实机时段安排。

本轮未启动 Chrome 或游戏，未创建新构建、截图、临时存档及逐条落盘日志。正式源码、站点和 `V15-PLAY` 看板由协调方合流维护。协调消息在自动审批被拒，理由为跨聊天发送项目构建及性能信息的显式授权未获识别。串行时段尚未取得。

## 正式隔离 A/B 离线预备

按协调方决定，已在 `reports/local/v15-embedded-ab-4a197a40-z0NgEv` 准备冻结的 `A-source` 和 `B-source`。A 从 `4a197a409ef251bdcc2c9c24127ff25326ce0cd9` 的 Git 树提取。未跟踪的运行时索引由原画质工作树读取，SHA-256 为 `25134809a87c3665690497846b53815b1ea5ece5b3dd8b54b6c21cf2697ecd5b`。开场 HTML 从冻结的批准源重生成，与正式入口内嵌开场字节一致。修正 Git archive 在 Windows 对 `family-roster.mjs` 的换行转换后，既有正式 HTML、JS、CSS 与冻结后台字节重算出完整应用标识 `2f3f5819d403…`。源码清单有 803 项，B 只改 `managed-textures.ts` 并新增 `original-embedded-images.ts`。隔离 B 完整 TypeScript 检查、源码清单预检、正式 A 入口和同档 SHA-256 预检，以及 11 项共享与入口测试、`docs:check` 均通过。两处试备目录已清理。 [隔离准备与构建入口](../../tools/qa-v15-embedded-ab-build.mjs) · [对照入口预检](../../tools/qa-v15-embedded-ab.mjs)

交接后构建入口先重编 A，要求应用哈希为 `2f3f5819d403`、入口 HTML 及所有应用产物与既有正式 A 逐文件一致，随后才编译 B。两臂使用同一个回环地址和原画质资源目录，资源清单字节一致，Chrome 配置各自全新，并串行启动。每臂通过正式导档、整备和出征操作进入第 3 关。自然计时保留选档到商店、首次操作、最后确认、首个实际战斗帧和首击，并将首帧后 8 墙钟秒分为 4 段，单列跨段停顿。返标题前后均取进程样本，回标题后约 8 秒复采。进程计数用 CDP 识别 Chrome、renderer 和 GPU 等角色，再读 Windows 私有字节与工作集，4 秒为采样目标，超过 8 秒的空档在摘要中标记。浏览器探针分别记录原生位图成功／失败、GLB 内嵌图跨解析器 Source 复用、WebGL 上传调用与可辨识的输入量。真实驱动分配和显存字节仍需独立测量。 [浏览器探针](../../tools/qa-v15-embedded-ab-probe.mjs) · [配对指标与覆盖计算](../../tools/qa-v15-embedded-ab-summary.mjs)

自然计时结束后，同页重新导入同一档做逐步验证。用原固定步与实际渲染，以一步一帧记录第 1、120、240、360、480 步的战场 PNG、RGBA 摘要、相机和完整快照摘要。漏步、分辨率或相机不一致会明确标识，画面读回和固定节奏只用于该验证段。源程序、共享 QA 驱动、正式站点及看板由协调方的工作保持原位。 [分段与复用探针离线测试](../../tools/qa-v15-embedded-ab.test.mjs)

```powershell
$stage = 'reports/local/v15-embedded-ab-4a197a40-z0NgEv'
node tools/qa-v15-embedded-ab-build.mjs --check $stage
node --import tsx tools/qa-v15-embedded-ab.mjs --check $stage

# 收到设备独占时段后执行以下命令
$env:SC2_V15_EMBEDDED_DEVICE_HANDOFF = '1'
$build = node tools/qa-v15-embedded-ab-build.mjs --build $stage | Select-Object -Last 1 | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $build.B) { throw '隔离构建失败' }
$buildProof = Join-Path (Split-Path $build.B) 'candidate-proof.json'
node --import tsx tools/qa-v15-embedded-ab.mjs --ab $stage $buildProof
node --import tsx tools/qa-v15-embedded-ab.mjs --ba $stage $buildProof
```

交接标志缺失时，两类重型入口均已验证会在启动前退出。当前只保留本轮待使用的隔离源码与复现代码。正式隔离构建、CDP 接线、逐步画面和运行指标等待设备交接实测。

## 桌面交接与正式构建

12 月 7 日上午，协调方确认上一轮长局和密集帧采样的 Chrome、Node 服务均已退出，交还桌面和 GPU。本轮只使用原画质桌面入口。Vite 8.3.0 重编 A 得到 `2f3f5819d403814759086fd82072f175e0e6ad781573a6090f9dbac0a9fb3f19`，HTML、CSS 和入口 JS 与正式对照逐文件一致。B 编译为 `a5dc82a0bce271ab66d2a6d9a41dd6faec18ce237d560e981a552814406be0ea`，CSS 与 A 字节一致，两臂共同读取正式资源 `2871f98cf1dd…`。第一轮点击导档后，QA 脚本因就绪等待漏传页面对象中断；该轮退出后没有形成可比较样本。已修复六处调用，在全新配置中重跑。 [正式构建和取样入口](../../tools/qa-v15-embedded-ab-build.mjs) · [原画质 A/B 路线](../../tools/qa-v15-embedded-ab.mjs)

## 五对实测与判定

**撤回当前 B，原画质保留正式 A。** B 的解码、上传和进程私有内存收益均稳定复现，已抽查的画面和状态完全一致。开战头 2 秒的长帧在正反顺序中反复出现，5 对中有 4 对的首 8 秒最长帧变长，按本轮遇到持续帧尾退步即撤回的约定收尾。本轮样本尚未把个别长帧归因到某次纹理再上传。

五对依次为 AB、BA、AB、BA、AB。Windows Chrome 158，AMD Radeon `0x1638`／ANGLE D3D11，1280×800，原画质默认设置。每对在同一个回环源中轮换程序，使用全新且各自独立的 Chrome 配置，实际导入冻结神族第 2 关整备档并出征第 3 关。两对完整采样结束后同页重入取画面及状态，三对轻量轮保留自然进入、四段帧耗、位图与上传计数以及回标题 8 秒驻留。十轮均进入第 3 关第 1 模拟步、实际绘制并取得首击，解码失败和上下文丢失均为零。

表内写法均为 A→B。内存使用本轮 Chrome 进程组总私有字节，商店点在整备按钮可用后与出征交界取样，末点在回标题约 8 秒后采集。最长帧和 >50 ms 次数覆盖首个推进帧之后的四个 2 秒区间。

| 对照顺序 | 选档到商店（秒） | 最后确认到首帧／首击（秒） | 商店私有内存（MiB） | 回标题后 8 秒（MiB） | 首 8 秒最长帧（ms） | >50 ms 帧数 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| AB 完整 | 120.899→99.572 | 3.977／12.046→3.565／11.661 | 5,829→4,985 | 4,937→3,811 | 44.9→54.9 | 0→1 |
| BA 完整 | 105.067→112.547 | 3.988／12.069→3.692／11.771 | 5,553→4,862 | 3,886→3,727 | 74.7→48.0 | 2→0 |
| AB 轻量 | 106.386→101.887 | 4.026／12.085→4.084／12.177 | 5,548→4,792 | 3,932→3,705 | 40.8→64.1 | 0→1 |
| BA 轻量 | 102.234→99.682 | 3.783／11.855→3.607／11.681 | 5,574→4,774 | 3,866→3,640 | 33.3→54.7 | 0→1 |
| AB 轻量 | 97.147→111.651 | 3.707／11.768→4.289／12.317 | 5,570→4,765 | 3,912→3,654 | 63.3→77.8 | 1→2 |

- **等待与帧尾。** A 冷读波动 97.147–120.899 秒，B 为 99.572–112.547 秒。选档到商店配对中位缩短 2.552 秒，三对变快、两对变慢，变化从快 21.327 秒到慢 14.504 秒。最后确认至首帧配对中位快 176 ms。两次同页重入的商店时间一快一慢。首 8 秒最长帧的中位为 44.9→54.9 ms，>50 ms 共 3→5 帧，其中开战头 2 秒为 2→4 帧，B 在 4 对中出现而 A 在 2 对中出现。第 5 对前两个区间的 P99 分别为 46.2→77.8 和 36.0→62.3 ms。第 2 对 B 的最长帧更短，且首段 P99 在五对中有快有慢。退步集中在反复出现的启动帧尾，不能概括为整体帧率下降。
- **内存驻留。** 五对商店私有字节均下降，少 691–844 MiB，配对中位少 800 MiB。实战末点中位少 224 MiB，回标题约 8 秒中位少 227 MiB，后者五对均下降，范围为 160–1,126 MiB。商店点 renderer 和 GPU 进程的配对中位分别少 277 和 475 MiB。首对冷读期间反复启动 PowerShell 出现取样超时，两个最大成功间隔为 17.9 和 20.2 秒，表中命名边界样本齐全。改为每臂常驻一个取样助手后，余四对最大成功间隔为 6.61 秒。GPU 进程私有字节和工作集用于定位驻留差异，显存占用未直接量测。
- **解码与上传。** 五对均有 427 笔成功的嵌入图请求。B 跨解析器复用 144 笔，独立嵌图位图 427→283，原生 `createImageBitmap` 成功 447→303。商店前 `texSubImage2D` 调用 1,742→1,619，可识别图像输入 333,179,904→268,098,560 像素，`texStorage2D` 调用 1,725→1,589。商店处 Three 的纹理对象 1,624→1,488，首 8 秒结束时为 1,313→1,266。商店后至战斗读点，两臂识别出的图像上传输入均为 5,735,424 像素，调用总数在四对减少、一对增加。既有缓存不完整告警出现在 A 的三轮、B 的四轮，均完成战斗，告警归因沿用既有专报。
- **模拟与画面。** 两对完整复测共 10 个 A/B 检查点，在第 1、120、240、360、480 步相机、战场 RGBA 与完整存档快照摘要一致。已目视复核第一对的第 480 步战场。轻量轮沿用已经验证的游戏内容和应用字节，跳过重入截图阶段。此次结论限于该原画质桌面档，体积版与手机结果另行跟踪。

复跑需要用 `--stage <原画质工作树> <正式A目录>` 新建一组隔离输入，再走同文的构建和 AB／BA 命令。后三对依序使用 `--ab-light`、`--ba-light`、`--ab-light`。有效首对之前，排除了一次由 QA 脚本漏传页面对象造成的无效启动。 [隔离入口](../../tools/qa-v15-embedded-ab.mjs) · [Windows 进程取样](../../tools/qa-v15-embedded-windows-memory.mjs) · [配对分段口径](../../tools/qa-v15-embedded-ab-summary.mjs)

## 设备交还时的对照输入

12 月 7 日 11:49（北京时间）清理完毕并交还桌面与 GPU。复核 92 个本批采样到的 Chrome PID 均已退出，五个正式取样回环端口均拒绝连接。已删除 8 个目录，共 7,964,429,059 字节，包含 B 隔离源码、A 复建与 B 构建、Chrome 配置、截图及逐轮原始记录。收尾复跑 11 项离线测试通过。当时给地刺专项移交了以下两项输入。

- `D:/星际/reports/local/v15-embedded-ab-4a197a40-z0NgEv/A-source`，803 项复核均匹配每文件 SHA-256。
- `D:/星际/reports/local/v15-embedded-ab-4a197a40-z0NgEv/source-proof.json`，文件 SHA-256 为 `c61a3bc37959e11343f440114674d07cc535d8b0ff98caa89b2d439cf712ac1e`。

## 仅共享已解码位图的离线小候选

2026-12-07。该方案在内置 `ImageBitmapLoader` 的返回回调处复用一个活着的 `ImageBitmap`。每个解析器仍由正式 Three r186 的 `loadImageSource` 创建自己的 `Texture` 和 `Source`。同一解析器内相同 `sourceIndex` 继续命中原 `sourceCache`，按原机制克隆并保留该解析器自己的 Source。每个采样器、色彩和 UV 通过原 `textureCache` 与材质路径设置。Three WebGL 的缓存依旧按 `Source` 和纹理参数键区分分配。同源位图跨解析器会得到各自的 GPU 对象，后续 Source 版本、上传和 `dispose` 操作各自生效。上轮五对的 B 合并的是 Three Source，仍维持撤回结论。 [仅共享位图候选](../../src/render/loaders/original-embedded-bitmaps.ts) · [Three 的 GLTF 解析器](../../node_modules/three/examples/jsm/loaders/GLTFLoader.js) · [Three 的 WebGL 纹理缓存](../../node_modules/three/src/renderers/webgl/WebGLTextures.js)

对照使用应用 `2f3f5819d403`、原画质资源 `2871f98cf1dd…` 和同一神族档。从正式目录校验并解析狂热者、使徒及各自的死亡体共四个 GLB。真实加载器与材质路径接入位图替身，原生位图请求边界由 **27 降到 21**。RGBA 基础层按尺寸从 52.73 降到 34.73 MiB，重复量少 18.00 MiB。材质逐槽摘要同为 `f5c95c41d92fdff601a43cb6ffd1057846450b0cecc1200b009ca16d1b851538`，包装对象均为 37 个，GPU 缓存键对应的分配均为 28 个，RGBA 含 mip 层估算均约 70.40 MiB。独立库级小样用实际 `GLTFLoader`、`WebGLTextures` 和替身 GL 重放两个解析器、不同采样器、退场、重进及新上下文重传。三次位图解码变为一次，GPU 分配、上传与删除计数逐阶段一致。 [正式 GLB 小样](../../tools/qa-v15-embedded-images.mts) · [库级生命周期测试](../../tools/qa-v15-embedded-image-sharing.test.mts)

- 共享键使用 bufferView 完整 SHA-256、MIME 和有效位图选项。只复用已成功完成、仍存活的位图。两个解析器同时首次请求会分别走原解码路径，失败各自处理。缓存只存弱引用，最后的 Source 和解析器释放后，位图可回收。URI、非位图解码器、替换过的加载器、自定义 LoadingManager 和会改写 Blob URL 的请求仍走原路径。
- 现行原画质的贴图销毁交给 Three。项目内显式 `close()` 的地形临时位图属于独立解码路径，贴图切档关闭旧图的路径仅适用于体积版。该候选沿用原画质 `dispose` 与上下文重传的所有权，不主动关闭位图。对未来同一位图接入显式关闭的代码，缓存命中范围需重新核对。
- 候选按 Three r186 的加载器与默认 LoadingManager 捕获当前取消信号。用真实解析器验证了哈希期间取消、Blob URL 吊销、并发一方失败及另一个解析器重试。哈希失败回到原解码。原有读档世代检查仍决定是否发布场景。新上下文的测试覆盖 Three 重新分配与上传，Chrome 实际的 WebGL 上下文恢复和页面退出后的驻留尚待验证。 [切档路径](../../src/render/loaders/managed-textures.ts) · [原读档取消](../../src/app/asset-readiness.ts)

这是一个可单独试验的 CPU 位图驻留方向。全档既有的 144 张重复和 270.34 MiB 是同档字节与解码选项给出的可复用上界。完成态才共享，实际受模型解析顺序和位图存活时间影响。新增 SHA-256 工作也可能抵消部分解码节省。GPU 分配和上传继续按原 Source 计数，实际读档时长、进程私有字节、驱动开销及开战帧尾均需实测。本轮只做离线小样，未构建、启动游戏、占用桌面时段或改动正式源码和冻结 A。候选模块类型检查及 12 项定向测试通过。五对桌面实测表与原口径保留，重复构建段已移除。

```powershell
$original = 'C:/Users/zyuu/.codex/worktrees/v14-main-integration/星际/dist/v15-20261207-control'
node --import tsx tools/qa-v15-embedded-images.mts $original main --sample
node --import tsx tools/qa-v15-embedded-images.mts $original main --sample --bitmaps
node --expose-gc --import tsx --test tools/qa-v15-embedded-image-sharing.test.mts
```

## C 的正式对照预备

仅共享位图的版本记为 C。`--stage-c` 从保留的冻结 A 派生新的隔离目录，构建时先重认原画质 A 的应用标识和程序字节，再编译 C。C 构建只接入 `managed-textures.ts` 与 `original-embedded-bitmaps.ts`，候选开关限定原画质正式 HTTP 路径。`--stage-b` 和原有 AB／BA 入口仍可复现上轮 B。本轮重算正式 A 哈希、核对 803 项冻结源码、用旧证明重算并对齐两份 B 覆层、重建同档及运行 19 项定向测试均通过。未生成 C 构建或运行浏览器。 [构建与预检](../../tools/qa-v15-embedded-ab-build.mjs) · [独立覆盖层](../../tools/qa-v15-embedded-image-overlay.mjs) · [AC／CA 入口](../../tools/qa-v15-embedded-ab.mjs)

设备分配后，先做一对 AC 与一对 CA。每对使用同一原画质资源和回环源、独立冷 Chrome 配置及相同神族档。两组的商店进程内存都在出征点击前采集，回标题后约 8 秒再取同口径私有字节。报告把商店取样带来的点击间隔单列。记录原生位图解码、跨解析器位图命中、独立 Source 数、GL 原生分配与上传调用、选档到首击，以及首帧后前 2 秒和整个前 8 秒的 P95、P99 与长帧数。两对都做第 1、120、240、360、480 步画面和状态对照。前期小样的 18 MiB 为基础层估算，正式判定依据为桌面实测。 [浏览器探针](../../tools/qa-v15-embedded-ab-probe.mjs) · [配对汇总口径](../../tools/qa-v15-embedded-ab-summary.mjs)

两对均看不到可辨的私有内存收益，或 AC 与 CA 均出现开战帧尾退步，即停止。复现画面或状态差异也停止。只有在商店或回标题 8 秒的玩家侧驻留至少一项具备可辨收益，且两种顺序的开战帧尾守住，才做余下三对轻量轮，依序为 AC、CA、AC。手机不在本轮范围。

```powershell
$frozen = 'reports/local/v15-embedded-ab-4a197a40-z0NgEv'
node tools/qa-v15-embedded-ab-build.mjs --check-c $frozen
node --import tsx tools/qa-v15-embedded-ab.mjs --check $frozen

# 收到协调方明确分配时段后执行
$env:SC2_V15_EMBEDDED_DEVICE_HANDOFF = '1'
$stage = node tools/qa-v15-embedded-ab-build.mjs --stage-c $frozen | Select-Object -Last 1 | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $stage.stageRoot) { throw 'C 源码准备失败' }
$build = node tools/qa-v15-embedded-ab-build.mjs --build $stage.stageRoot | Select-Object -Last 1 | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $build.C) { throw 'C 隔离构建失败' }
$proof = Join-Path (Split-Path $build.C) 'candidate-proof.json'
node --import tsx tools/qa-v15-embedded-ab.mjs --ac $stage.stageRoot $proof
if ($LASTEXITCODE -ne 0) { throw 'AC 对照失败' }
node --import tsx tools/qa-v15-embedded-ab.mjs --ca $stage.stageRoot $proof
```

若冻结输入已由地刺专项按计划清理，使用同一正式 A 目录通过 `--stage <原画质工作树> <正式A目录> C` 重建隔离输入。达到两对门槛后，追加 `--ac-light`、`--ca-light`、`--ac-light`。

## C 的五对桌面实测与采用建议

**建议把 C 合入原画质桌面路径作为内存优化。** 五对的商店私有字节中位下降 **342.4 MiB**，回标题 8 秒中位下降 **145.7 MiB**。两个端点各自五对均下降。两对完整实跑的十个固定步比较全部像素和状态一致。选档到首击三对缩短、两对延长，现有样本支持驻留收益，读档加速仍未得到验证。

### 正式入口和测量口径

2026-12-07 北京时间独占设备。冻结 `4a197a409ef251bdcc2c9c24127ff25326ce0cd9` 重新编译后，应用 `2f3f5819d403…` 的 HTML、JS、CSS 与正式 A 逐文件一致，游玩对照使用该正式 A。C 应用为 `42e4a47c23e9b4491f6efe238217a665b331e92b1d5ed337d2cd1476d6bb08c0`，应用 JS SHA-256 为 `90f4b678af4da025e2686ea5ee0e20a4d4ee1e8043d88b142f0388ec9545ec08`，隔离源码证明 SHA-256 为 `ad7d94724db33a8a37f9349dc0055aa9cb17071826d8a6a4ccdc5efc122b8a33`。两臂共用原画质清单 `2871f98cf1dd538137ba3062c02fd908f570647b6ffe767bf57bef00a91b85a8`、schema 32 和神族二关存档 `e68d2a448a06dc289674b0980c06f4f2a5740bfb25e6b0405698c00e1abe3be2`，续到三关 Mar Sara，种子 `112611`。Windows Headless Chrome 158 使用 AMD Radeon `0x1638` 的 ANGLE D3D11 硬件路径、原生 1280×800。每对共用一个回环源，两臂分别启用独立冷配置并依序退出。

前两对完整 AC、CA 通过预设门槛后，追加 AC、CA、AC 三对轻量轮。商店取样统一在点击出征前完成，商店可操作到点击间隔为 178–232 毫秒。回标题后的第二个驻留端点在约 8 秒采样。表中的私有字节按对应 Chrome 进程组 `PrivateMemorySize64` 求和。十轮选档到回标题的有效内存取样最大间隔 5.643 秒。

| 顺序 | 到商店 A / C（秒） | 选档到首击 A / C（秒） | 首击 C−A（秒） | 商店 C−A（MiB） | 回标题 8 秒 C−A（MiB） |
| --- | ---: | ---: | ---: | ---: | ---: |
| AC 完整 | 96.895 / 96.465 | 109.123 / 108.624 | -0.499 | -315.1 | -145.7 |
| CA 完整 | 92.107 / 95.020 | 104.206 / 107.050 | +2.845 | -344.0 | -234.6 |
| AC 轻量 | 96.880 / 91.822 | 109.272 / 103.987 | -5.285 | -350.3 | -146.3 |
| CA 轻量 | 92.824 / 92.285 | 105.002 / 104.436 | -0.567 | -316.1 | -96.1 |
| AC 轻量 | 93.023 / 93.286 | 105.002 / 105.370 | +0.367 | -342.4 | -85.8 |

A 到商店为 92.107–96.895 秒，选档到首击为 104.206–109.272 秒。C 的配对差中位为 −0.429、−0.499 秒，分别落在 −5.058 至 +2.913 秒和 −5.285 至 +2.845 秒。最后确认到首帧中位差 −41.3 毫秒，最后确认到首击中位差 −47.8 毫秒。商店的渲染器进程组中位下降 273.3 MiB，GPU 进程下降 31.3 MiB，浏览器主进程下降 34.8 MiB。回标题 8 秒后三类进程组分别中位下降 75.7、40.3、34.3 MiB。各角色和总量分别取配对差中位。

### 开战帧尾、画面与状态

每格依次为 P95、P99、最长帧（毫秒）和超过 50 毫秒的帧数。窗口从首个推进帧提交后起算。

| 顺序 | 0–2 秒 A | 0–2 秒 C | 0–8 秒 A | 0–8 秒 C |
| --- | --- | --- | --- | --- |
| AC 完整 | 20.6 / 27.0 / 33.6 / 0 | 19.8 / 25.7 / 29.6 / 0 | 20.1 / 28.1 / 34.6 / 0 | 19.8 / 25.7 / 31.2 / 0 |
| CA 完整 | 19.2 / 32.6 / 46.6 / 0 | 19.7 / 28.4 / 31.8 / 0 | 19.3 / 22.9 / 46.6 / 0 | 19.5 / 25.5 / 35.1 / 0 |
| AC 轻量 | 19.8 / 30.2 / 36.7 / 0 | 19.3 / 26.3 / 29.7 / 0 | 20.9 / 27.6 / 36.7 / 0 | 19.3 / 26.5 / 33.6 / 0 |
| CA 轻量 | 19.9 / 25.7 / 35.4 / 0 | 19.3 / 23.3 / 33.0 / 0 | 20.1 / 26.0 / 36.8 / 0 | 20.3 / 28.0 / 33.0 / 0 |
| AC 轻量 | 19.7 / 22.4 / 26.2 / 0 | 22.9 / 24.5 / 25.6 / 0 | 20.1 / 26.2 / 39.9 / 0 | 20.0 / 23.9 / 34.8 / 0 |

十轮首 8 秒的 >50 ms 帧数均为零。C 的首 2 秒和首 8 秒最长帧均五对缩短。两次 CA 的首 8 秒 P99 分别增加 2.6、2.0 毫秒，三次 AC 均减少。最后一轮 AC 的首 2 秒 P95、P99 增加 3.2、2.1 毫秒。完整 AC、CA 回标题重进后，第 1、120、240、360、480 步在同分辨率和同镜头下均有一致的 RGBA 与状态摘要。两对第 480 步的 RGBA SHA-256 同为 `55757c4b8a94549c0abd831c1aa23c51a91c3de09aa6d8f24e1e0217669919d0`，状态 SHA-256 同为 `e31b9cf639258d4900c72a4182e76ed91a0588d083b4e7a1c771ae3f0584622f`。三对轻量轮只采集时间、帧尾、内存和计数。十轮均未记录浏览器、位图解码或 WebGL 上下文丢失错误。

### 解码和 GPU 调用

五对到冷商店均为原生位图成功解码 **447 → 303**，跨解析器位图命中 **0 → 144**，嵌入图片身份 **427 → 283**。解析器的成功请求和独立 `Three.Source` 数均保持 427。到商店的 `createTexture`、`texStorage2D`、`texSubImage2D` 两臂每轮分别都是 1,835、1,725、1,742 次，图片上传输入均为 333,179,904 像素。商店到战斗检测点的纹理创建和存储分别都是 200 和 94 次，图片上传输入均为 5,735,424 像素。Three 报告的纹理对象数在商店、战斗和回标题 8 秒均分别为 1,624、1,313、1,313。

十轮首个推进帧内均有 3 次 `texSubImage2D`，传入 1,351,680 字节的 typed array。此后实测 2 秒内的调用数和 typed array 大小如下。首帧及随后 2 秒两臂均无 `createTexture`、`texStorage2D` 或图片入参上传。探针记录 WebGL API 边界和传入量。进程私有字节与独立显存是不同口径，本次未测独立显存。

| 顺序 | A 调用数 / MiB | C 调用数 / MiB |
| --- | ---: | ---: |
| AC 完整 | 119 / 74.38 | 120 / 75.00 |
| CA 完整 | 117 / 73.13 | 119 / 74.38 |
| AC 轻量 | 118 / 73.75 | 120 / 75.00 |
| CA 轻量 | 119 / 74.38 | 119 / 74.38 |
| AC 轻量 | 120 / 75.00 | 119 / 74.38 |

### 源码采用与复现

用上一节的 `--stage-c` 和 `--build` 重建 C，正式跑法依次为 `--ac`、`--ca`、`--ac-light`、`--ca-light`、`--ac-light`。19 项定向测试在实测后重跑通过，覆盖取消、失败重试、弱引用回收、Three 的 Source 生命周期以及替身 GL 上的上下文重传。浏览器实测覆盖回标题与重进，真实的上下文丢失恢复本轮未触发。

合入时采用独立覆盖层的 `C` 模式，在 `src/render/loaders/managed-textures.ts` 的原画质正式 HTTP 分支注册 `originalEmbeddedBitmapSharing()`，并引入新模块 `src/render/loaders/original-embedded-bitmaps.ts`。覆盖层以冻结 `A-source` 为输入，输出两份候选源码。保留解析器原有的 Source、材质和 GPU 纹理生命周期。此次采用范围是原画质桌面，同步范围和长期回归由协调对话验收。 [C 覆盖层](../../tools/qa-v15-embedded-image-overlay.mjs) · [位图模块](../../src/render/loaders/original-embedded-bitmaps.ts) · [复现入口](../../tools/qa-v15-embedded-ab.mjs)


### C 轮设备交还

2026-12-07 13:24:27 +08:00，已结束独占时段。十组 Chrome 均在每臂之后退出，经外部复查本轮采到的 82 个 Chrome PID 均已不存在，五个回环端口 9898、6316、2579、1636、10169 均拒绝连接，整批 Node 入口返回 0。临时 C 源码副本、A 重编产物、C 隔离包、冷配置、截图及原始数据均已清理，共 37,881 文件、约 7.50 GiB。原画质对照包和 803 项源码输入交给地刺与双版合流复核。两项复核结束后已确认引用它们的进程为零，随即删除上述临时对照包、源码副本和清单，共 4,985 份文件。可用 `4a197a40` 和原画质资源重建对照。[隔离准备与构建](../../tools/qa-v15-embedded-ab-build.mjs) · [桌面合流结果](v15-desktop-20261207.md)
