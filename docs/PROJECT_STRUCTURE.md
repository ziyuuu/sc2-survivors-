# 项目目录与修改边界

2026-12-03 整理。按工作查[项目目录](project/README.md)，按版本查[看板](project/PERFORMANCE_BOARD.html)，按文件名查[项目文件分类目录](project/PROJECT_FILE_INDEX.md)。运行与构建命令见[根 README](../README.md)。

~~~text
星际/
  AGENTS.md             已整理的按任务阅读目录与核心协作指令
  README.md             当前入口、运行和构建
  src/                  正式 TypeScript 游戏
    app/                启动、资源准备、会话、存档编排
    simulation/         固定步、规则、战斗、移动、生产、舰装及快照
    data/               当前参数、目录及原版表现路由
    render/             Three.js 画面、动画、特效与声音呈现
    ui/                 HUD、选择、配装与账户界面
    persistence/        档案编解码、存储与事务
    services/           统计/观察客户端
    assets/             运行时资源接入（含生成文件）
    diagnostics/        受控诊断支持
    platform/           既有平台适配
  test/                 常规自动回归
  tools/                构建、资源流水线、后台及定向复现
  assets/               清单、原始/转换资源；private 不可随意清理
  public/               静态入口资源；assets 为运行时恢复/生成目标
  deploy/               按渠道保存部署输入、后台契约和带哈希的运行资源
  sites/                体积优化分支的 Sites 交付与压缩工具
    size-optimized-site/ 体积优化分支跟踪的正式压缩入口与运行资源
    v04-private-test/   历史独立站点工作区（如有本地检出）
  preview/              原型源码、源图、受控展示及构建描述混合区
  docs/                 通用资料、生成参考和导航
    project/            项目首页、分类文件目录、版本看板、设计与交接记录
  reports/
    qa/                 长期简要结论与验证边界
    local/              正在进行的检查/交付和必需输入（Git 忽略）
  dist/                 可重建的本地 Web、离线版及打包输出（Git 忽略）
  .cache/               提取工具/数据与临时文件，分类核对后清理
  .github/              现有 CI
  dev/                  既有开发辅助；用途见目录 README
~~~

## 应放在哪里

| 内容 | 位置与规则 |
| --- | --- |
| 新游戏功能 | src 的对应模块，测试在 test；不把正式逻辑复制到 preview |
| 参数或规则解释 | 对应设计文档，精确值用 GAME_DATA_REFERENCE 的生成流程 |
| 当前进度 | 当前交接/看板及对应日期报告；AGENTS/README 仅保留入口 |
| 专项复现工具 | tools 的相应类别；新历史批次注明适用版本和输入，避免再写一套通用框架 |
| 新原型 | preview 下明确命名目录，区分源码/唯一图稿与可重建输出 |
| 简要检查结论 | reports/qa；来源、实际结果、限制和复现工具路径足够即可 |
| 临时截图/视频/日志 | reports/local 对应任务；任务结束按保留规则清理 |
| 本地成品 | dist 按任务命名；只保留进行中工作实际所需输出，已结束且可重建的产物删除，Current／V04／T01 无保留例外；不将同包重复上传 Git |
| 生产账号/数据库/配置秘密 | 按运维流程保存在服务器，不能进入仓库、日志或交接提示词 |

## 必须区分的文件

- 根包版本、应用构建标识与各渠道发布记录分别维护。1.4 两版应用标识和入口见[本地验收](../reports/qa/v14-static-code-fixes-20261203.md)，线上历史和开放验收见[项目看板](project/PERFORMANCE_BOARD.html)。
- Sites及“体积优化版”分支另有源码/资源身份，该批次见[第13版发布记录](project/SITES_QUALITY_DEPLOY_20261028.md)。sites/v04-private-test有独立Git历史，sites/size-optimized-site为跟踪快照；delivery保存资源白名单/交付模式，lib/packed-asset-storage.mjs通过原BUCKET隔离前缀提供资源，原数据库和存档保持。不按目录名删除，不从GitHub推送推断云端更新。
- performance-board.json 是任务状态源；HTML/计划表为生成结果。其历史 baseline/scenes 文字不用于覆盖 tasks 的后续事实。
- src/assets/runtime.generated.ts 和 public/assets 是恢复/生成结果。原始来源可能在 assets/private、assets/generated、preview 的源图目录或 Git LFS，不以扩展名或未跟踪状态判定可删。
- preview 含真实源码和图稿；tools 中旧脚本是复现方法。整理采用目录说明和索引，保留其引用路径。
- 日期文档保留当批决定和证据。两版原导航的文字可在[导航历史](project/PROJECT_NAVIGATION_HISTORY.md)查阅。
- reports/local 与 dist 的部分文件在历史中曾被跟踪；忽略规则不自动解除跟踪，也不能用一次批量提交处理它们。

## 清理和验证

遵循 [产物保留规则](project/ARTIFACT_RETENTION.md)。删除前核对完整绝对路径、目录链接、仍在运行的使用者、源文件/用户档案属性，以及重建方法。只清已确认可重建且不再使用的输出；不能按年龄或“缓存/预览”的名字批量删。

普通代码修改运行相关回归；资源修改核对来源和依赖闭包；目录路径迁移须修引用并验证入口。本轮根 AGENTS 已按共同讨论定稿，旧文完整归档，导航检查相对链接；游戏源码/测试/配置保持，资源统计修正只核对对应清单与载荷，不重复游戏全回归。

> **2026-11-16 产物规则更新：** 已结束且可重新构建的产物全部清理，旧 Current、V04、T01 不再保留。下方历史表格中的交付路径、只归档或暂不清理描述均不构成保留例外；现行范围见[产物保留规则](project/ARTIFACT_RETENTION.md)。源码、原始输入与真实用户数据保持。


武装支援候选入口（2026-11-11）：`src/data/terran-armed-support.ts`统一45卡参数/文案；`simulation/combat/armed-*`处理出勤、字段/工事、核击、舰队、节点与救场，进度交易沿`progression/build-progress.ts`及原商店。`app/armed-preload-plan.ts`收集本关/恢复模型，`render`中的载体/场物/行星炮塔视图只读正式状态；新增原资源独立于锁定核心目录，见`src/assets/armed-support.ts`和`deploy/runtime/armed-support-assets.json`。`preview/armed-support-showcase-20261111`是45项独立实机工具，不进入玩家HUD。[候选结果](../reports/qa/armed-support-implementation-20261111.md)列出实际验证和第一批依赖。
人族三分支主线接入（2026-11-19）：`src/data/terran-bio.ts`、`terran-doomsday.ts` 持有新两支参数；`src/simulation/combat/bio-*` 与 `doomsday-*` 分别负责真实时序、编制、派生状态和恢复。生化王虫原始输入登记在 `tools/bio-dependencies.json`，运行载荷登记在 `deploy/runtime/bio-assets.json`；表现入口为 `bio-battle-effects.ts`、`bio-organs.ts` 与 `doomsday-views.ts`。`tools/qa-terran-*` 提供三支实际购买、混买、同预算战斗、正式包与代表性画面复现；`preview/bio-synergy-20261118`、`preview/doomsday-showcase-20261117` 保留源码，不长期保存其构建和截图。[接入结论](../reports/qa/terran-main-integration-20261119.md)。


末日兵器候选入口（2026-11-17）：`src/data/terran-doomsday*.ts` 管理45卡参数与两层文案，`simulation/combat/doomsday-*.ts` 处理机械席位、改装、独立武器、节点与终极；正式交易及 RunState 沿原入口扩展。`render/effects/doomsday-views.ts` 为程序挂件与派生弹线，原机体／炮击／声音继续复用已核实资源。独立工具在 `preview/doomsday-showcase-20261117` 与 `tools/qa-doomsday-*`；[简要结果及交付边界](../reports/qa/doomsday-implementation-20261117.md)列出具体文件范围，临时产物不长期保留。
