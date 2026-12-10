# V22 中档 GPU 遍次与单位材质表内存

主线在 Android 的第 18 关实测，中档第 2–42 游戏秒为 18.74 FPS，第 20–42 秒为 16.01 FPS。Edge 的原版 A 和 128 列 B 各有一次常规实战停画；此前监测也观察到前台同一 PID 的 RSS 下行。浏览器页处置、设备内存压力与停画原因由主线单独诊断。

## 材质表

同一台 Android 手机的 Edge 中档在同一关末整备、实际出征前，两版均有 80 个含表模型批、246 张独立 RGBA32F 材质表。每张 40 行，每格四个 32 位浮点。A 每张实配 1,024 列，JavaScript 后备数组共 **161,218,560 B（153.750 MiB）**；B 每张实配 128 列，共 **20,152,320 B（19.219 MiB）**，实测少 **134.531 MiB**。两版桌面各取五个固定步对照，两组共 7,793,860 个画布像素逐项相同。Three 纹理句柄的逻辑字节、Android 进程 RSS/PSS 与驱动驻留另按对应指标计量。 [材质表初始化](../../src/render/materials/unit-material-batch.ts) [批所有权](../../src/render/units/animated-batch.ts)

| 每张表列数 | 128 | 256 | 512 | 1,024 |
| --- | ---: | ---: | ---: | ---: |
| 字节 | 81,920 | 163,840 | 327,680 | 655,360 |
| KiB | 80 | 160 | 320 | 640 |

只读普查函数可在已绑定 `qaView` 的页面用 `page.evaluate(inspectMaterialTables)` 执行。它枚举已发布在 `qaView.gpu` 中的动画批及其所有 `materialSurfaces`，按原始 ArrayBuffer 和 GPU 句柄分别去重，同时列出当前批上一次接受的槽数、表生命周期内最高已写槽数和按原写入次序所需的列数。透明网格和深度材质引用原表。这个口径覆盖处于模型字典内的空批，构建中尚未登记的临时批、其他效果或建筑的表另计。渲染器属性表只在已有条目时读取，不调用 GL 或触发上传。 [逐表枚举](../../tools/qa-v22-material-table-memory.mjs)

**128 列候选只改两处源文件。** 为动画单位启动 128 列，首次写入第 129／257／513 个槽时增长至 256／512／1,024 列。各槽按原 RGBA 行复制，尺寸改变前后的着色器仍用原 `gl_InstanceID` 和整数行坐标做 `texelFetch`。普通颜色、显形克隆和深度颜色门使用同一个可更新的 sampler uniform。新 DataTexture 拥有自己的 Source 和数据数组，挂上新纹理后单独 dispose 旧纹理。Three 通过每个 Source 的引用计数回收 GPU 纹理；几何、姿态图集、共享矩阵和正式材质都不在这条释放路径内。复制瞬间旧、新数组会并存，512→1,024 的单表合计 960 KiB，排队中的 GPU 旧命令与垃圾回收还可能延后内存返还。菜单的闲置模型驱逐按实际后备资源预算，跨阶段应记录模型组成。 [单因素补丁](../../tools/fixtures/v22-material-table-128.patch) [缓存预算](../../src/render/units/retained-models.ts)

从冻结提交 `e7402492` 独立还原 A，程序、HTML、CSS、压缩入口和 Worker 均与正式包一致。A 应用为 `a6d03a1807900cfd13edf7b5c9a8f08cc0e13b6c54cae95ec046ee8d1d6443f8`，B 为 `371cf45b228440f4322207508d213c983a7d45c22ab750a3b0207690b87c90e2`。体积 B 的压缩入口是 `sc2-entry.13cbe9f35c3fdf7a.js.gz`，Worker `2ffb87c09c97`、4,311 项资源清单与 A 相同。14 个正式材质配置中的 32 个材质面在 544 次逐槽核验、96 次扩容中，逐行像素数据与定宽基线一致。覆盖色彩／深度着色器、同槽重写、扩容前未提交的脏行、首个全上传、上下文还原及最大槽。保持其他输入相同、只改变原生动画采样时刻，有 25 个材质面给出不同的两组纹理值，A/B 每次逐位相同。 [离线回归](../../tools/qa-v15-verify-material-tables.mts) [冻结构建](../../tools/qa-v15-source-interleaved-build.mjs)

12 月 4 日的原画质第 12 关、32 列起步候选五对曾少约 71.44 MiB 后备存储，整段 P95 配对中位却多 16.1 ms。另一次在第 2338 步核了 23 个实际 sampler 的 32/64、128 和 1,024 列，整幅 HDR 回读逐位相同，稳态耗时差落在同设置重复波动内。当前 128 列实验考察启动分配及中档停画的重复性。真实存档、事件、画面、窗口长度和应用／系统内存都需与 A 对齐。 [旧版五对与宽度实测](v15-gpu-20261204.md)

## 同一关末档的原始动画关键帧

V22 按骨骼把动作采样到 RGBA16F 图集，并另存武器、头肩等挂点的固定采样。同一批仍把真实 Three.js `AnimationClip` 留在 `AnimatedBatch.actions`；普通单位的前台、后台两条建模路径还把 GLB 的整套剪辑留在 `BattleRenderer.batches[*].gltf.animations`。上述多个引用会指向同一剪辑或轨道。单位实战读取名称、时长及动作间是否共用同一剪辑；常规模型报告只用剪辑数。旧调试入口还会枚举原始剪辑名。[单位准备](../../src/render/units/sampled-poses.ts) [两条正式入口与消费](../../src/render/scene/battle-renderer.ts) [调试读取者](../../tools/qa-closeout-source.mjs)

从正式存档的准备规则取出必需普通单位中的 32 个，逐一验证体积中档发布 GLB 的 SHA，按 Three r186 读取每个实际动画通道。共 525 个原始剪辑、34,659 条轨道，时间与值引用 **69,318 份独立 ArrayBuffer，8,941,716 B（8.53 MiB）**。这些输入均为直接引用的 Float32 视图；与同一模型的几何和逆绑定矩阵共用 backing 的字节为零。这个小计覆盖这 32 个普通单位的全部原轨，另有死亡、精英、形态的选中动作、运行时生成动作，以及剪辑／轨道／TypedArray 包装对象的堆内存。当前应用模型资源账枚举几何、图集与纹理，未逐一枚举原始关键帧。实机既有 `split/native` 设置取样可从 `resourceSnapshot.keyframeBytes` 与 `keyframeBytesOutsideModelReport` 读取当页对象的去重字节数。以上数值不直接给出一项改动能释放的进程内存。[按发布 GLB 复核](../../tools/qa-v22-unit-keyframe-backing.mts) [设备设置取样](../../tools/qa-v15-bio-mobile-run.mts)

主线在合并后的同一真机整备页按对象身份读取到 **715 个不同剪辑、85,776 份不同关键帧 backing，11,738,128 B（11.19 MiB）**。这些 buffer 均在现有模型后备资源账之外。材质表缩减后模型后备资源账为 758,453,640 B，纹理估计为 776,696,006 B，两项有重叠。保留现有原轨，结束这条运行时内存候选。[设备设置取样](../../tools/qa-v15-bio-mobile-run.mts)

CPU 侧 RGBA16F 图集与 `DataTexture.image.data` 引用同一份打包数组。上下文重建时 Three 要用它重传，纹理共享缓存也已按资源标识共用解码 Source。建筑、载体和武器特效的实时 AnimationMixer 继续使用自己的原轨。正式单位另有两个原始剪辑持有者，普通、变体和后台加载还须保留名称／时长、同源动作对象的相等关系及缺失动作。[图集所有权](../../src/render/units/animated-batch.ts) [贴图共享](../../src/render/loaders/managed-textures.ts)

## 中档每帧的渲染顺序

RenderPass 将颜色和遮挡深度画入无 MSAA 的全分辨率 RGBA16F 目标。中档关接触、方向投影和折射，保留场景光照、模型与原泛光。泛光用 11 张已经关闭深度的半浮点小目标，亮部提取、五级各两次模糊、合成共 12 次小幅绘制，接着回到原 HDR 做一次全幅叠加。OutputPass 再取 HDR 颜色，执行 ACES 和 sRGB 输出。中档的泛光处理尺寸在正式代码内为画布尺寸的四分之一，第一层再各减半。直接合并全幅绘制涉及原先在 RGBA16F 中逐像素混合的半浮点舍入、透明通道和后续色变换，保真边界需要单独验证。 [游戏管线](../../src/render/scene/battle-renderer.ts)

**可以明确界定生命周期的资源是本帧前向深度。** 中档实际后续读取场景深度的折射遍次关闭，泛光的最终加色材质关闭深度测试／写入，输出只取颜色。下次使用该目标作为前向目标时 RenderPass 先清深度。若后续有同画质实验，可在只向屏幕显示、中档、原非多重采样目标仍绑定且无后续深度消费者时，在前向完成处单独提示 `invalidateFramebuffer(DRAW_FRAMEBUFFER,[DEPTH_ATTACHMENT])`。几何实际遮挡与所有颜色操作仍然执行。驱动可忽略此提示，能否少写回和节省多少时间须设备实测。现有 B 只含材质表变更。 [唯一屏幕深度消费者](../../src/render/scene/screen-refraction.ts)

OutputPass 默认每次交换 composer 的两个 JS 缓冲引用。只读替身驱动实际 Three r186 的四个遍次入口，连续两个中档显示帧都各执行一次场景渲染和 14 次全屏三角绘制，没有因末端交换多出一遍绘制。换成正式离屏输出时，末遍确实写入另一目标；预热已可能使两个缓冲都有真实分配。不能按交换次数计算每帧带宽收益。 [Three 管线复核](../../tools/qa-v22-mobile-gpu-passes.test.mjs)

## 手机计量

在既有正式入口的 `split` 命令设置 `SC2_QA_GPU_PASSES=1`。每 13 个合格展示帧取一个样本，依次只量一次整幅、前向、泛光、输出 GPU 命令范围。每个样本同时记录这四段的 CPU 同步墙钟，整幅包含子项，另留原有固定步、准备、视图和 rAF 记录。结果位于 `row.passCpuMs`、`row.passGpu` 及 `measurement.passTiming.byTarget`。缺扩展仍有 CPU 数据；动态分辨率、已有计时、队满、disjoint、上下文丢失、读数未返回均单列。查询不等待 GPU，也不调用像素读回。跨帧不同类别的分位数不可相加，GPU 进程调度、页停画和进程内存另查。 [手机采样](../../tools/qa-v15-bio-mobile-window.mjs) [入口](../../tools/qa-v15-bio-mobile-run.mts)

```powershell
node --test tools/qa-v22-mobile-gpu-passes.test.mjs
node tools/qa-v15-source-interleaved-build.mjs build <含正式启动输入的源码根> <V22原画质正式根> <V22体积正式根> <V22完整应用哈希> --material-128
node --import tsx tools/qa-v15-verify-material-tables.mts <定宽源码根> <候选frozen-source> 128
# SC2_QA_REPLAY 取本地只读关末档，输出只含总数
node --import tsx tools/qa-v22-unit-keyframe-backing.mts <V22体积正式根>
```

## 两版桌面固定步画面

将正式 A `a6d03a180790` 与只改变材质表宽的 B `371cf45b2284` 分别从相同的本地存档启动。每对均使用 AMD Radeon／ANGLE D3D11 和相同发行资源。每个取图步推进真实模拟并用正式渲染器绘一帧。读回整幅 WebGL 画布，解压 RGBA，复算 SHA-256，再逐像素比较。10 对画面共 **7,793,860 个像素，差异为 0**。每一对的相机位置、旋转、投影矩阵、完整战局快照、绘制次数、三角形数和逐源特效模型统计均一致。

| 实战窗口 | 五个取图固定步 | A／B 分辨率 | 每幅绘制次数 | 每幅单表最多在用槽数 | 活动及空闲材质表合计 | 去重后备数组 A → B |
| --- | --- | --- | --- | --- | --- | --- |
| 原画质第 12 关，62 实体密集档 | 2280、2337、2339、2410、2500 | 1280×800 | 198、210、209、200、220 | 29、37、38、38、42 | 118 张 | 73.750 → 9.219 MiB，少 64.531 MiB |
| 体积中档第 18 关，实际出征后 20–26 游戏秒 | 100200、100260、100320、100440、100560 | 1076×497 | 110、141、140、147、169 | 12、15、19、20、18 | 144 张 | 90.000 → 11.250 MiB，少 78.750 MiB |

第 12 关第 2339 步可见地面爆炸和绿色攻击轨迹。第 18 关从同一个第 17 关末档导入，两臂依次领取 BIO-O01、BIO-O03 后正常出征并维持原站位。桌面触控布局为 844×390 CSS 像素、DPR 3、正式中档，使用相同的体积版 Worker。第 24 秒样本清楚呈现护盾、治疗光束和地面酸液效果。

每个样本直接读取正式动画批的 `materialSurfaces`，A 都是 1,024 列，B 都是 128 列。表占用按实际 `Float32Array.buffer` 去重。两个场景固定步维持的材质槽数均相同，最大 42 和 20 槽。这些读数反映战斗时模型字典中的 JavaScript 后备数组。整备页另有 246 张表，扩容与动态死亡轨的边界另见上方专项。手机进程内存与自然展示帧率使用各自的实机样本。

四场共登记 30 个 Chrome 进程，四组均正常退出，回环端口复连均返回拒绝。本轮配置、画布读回与原始记录共 9,826 个文件、2,621,121,529 字节，已清理。给体积版设置 `SC2_QA_REPLAY` 指向获准的本机只读档，在工作区根执行下列命令。 [固定步读回](../../tools/qa-v15-rigid-growth-browser.mjs) [两版实机入口](../../tools/qa-v22-fixed-step-browser.mjs) [差异检查](../../tools/qa-v22-weapon-desktop-summary.mjs)

```powershell
node tools/qa-v22-fixed-step-browser.mjs original AB '<V22原画质A及资源根>' '<原画质128列B>' '<本轮临时目录>' material-pixels
node tools/qa-v22-fixed-step-browser.mjs compact AB '<V22体积A及资源根>' '<体积128列B>' '<本轮临时目录>' material-pixels
```
