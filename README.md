[1.0 项目目录](docs/project/README.md) · [版本与验收看板](docs/project/PERFORMANCE_BOARD.html) · [开发路线图](docs/project/V1X_ROADMAP_20261104.md)

> **2026-11-16 产物与入口更新：** 旧 Current、V04 和 T01 本地产物已按用户要求删除；已结束且可重新构建的产物今后均不保留。当前源码与任务入口见[项目导航](docs/project/README.md)，生成和清理遵循[产物保留规则](docs/project/ARTIFACT_RETENTION.md)。下方旧版本的 HTML／ZIP 路径仅为历史交付记录，不能据此判断文件仍存在。

2026-11-19 [人族六单位主线接回](docs/project/TERRAN_SIX_MAIN_INTEGRATION_20261119.md)：幽灵、寡妇雷、飓风、渡鸦、解放者和普通战巡接入本地 main 工作区；保留五家族与三分支规则，主线独立修复五项技能／生命周期与协同边界。[实际验证及交付状态](reports/qa/terran-six-main-20261119.md)。

2026-11-19 [人族分支规则、叠加效果与装备 DPS 复核](reports/qa/terran-rules-dps-20261119.md)：第三个有效进度成交即锁主，免费节点须选完才能继续；普通紫卡仅主分支可刷可买。横屏字体一致，保持原样；[六单位与卡牌适配方案](docs/project/TERRAN_SIX_UNITS_PROPOSAL_20261119.md)已获用户确认，后续实施与接回见上方六单位记录。

2026-11-19 [人族三分支主线接入与联合复核](docs/project/TERRAN_MAIN_INTEGRATION_20261119.md)：生化协同已接入本地 main，保留末日机械限定与过渡老兵修复。修复长战斗卡死、结算与恢复偏差，三支混买及实际玩家流程已核验；同预算差异和剩余体验边界见[结论](reports/qa/terran-main-integration-20261119.md)。当前工作区未提交、推送或部署。

2026-11-09 [1.1、1.2 和共同优化已合入两个 GitHub 分支](docs/project/V12_BRANCH_INTEGRATION_20261109.md)。原画质与压缩构建均通过首战、续局和完整回归。线上服务保持原发布版本。

> 2026-10-22 I03完成：[当前内容可达性／生效核验](docs/project/INTEGRATION_I03_20261022.md) · [逐项清单](docs/project/INTEGRATION_I03_COVERAGE_20261022.md) · [本地候选入口](preview/integration-i03-20261022/index.html)。正式入口为旗舰配装，未恢复旧天赋；镜头和操作保持，下一项G01尚未开始。

# SC2 SURVIVORS · 星际幸存小队

## UI 设计约束

1. 默认采用极简界面文案，只保留必要的标题、名称、操作、数值、状态和结果。
2. 禁止自动添加解释性副标题、卡片描述、灰色小字、冗余提示条、装饰性标签和页脚说明。
3. 不得通过增加辅助文案来弥补交互设计问题。优先调整布局、命名、视觉层级和状态反馈。
4. 不允许为了填补留白而创造文字内容。留白是正常的设计元素。
5. 只有错误恢复、关键风险、复杂操作确实需要时才提供辅助说明，且保证可读性；重要信息不得使用低对比度小字。
6. 游戏和交互式 Demo 优先通过视觉、动画、图标和操作反馈表达规则，避免说明书式界面。
7. 完成 UI 后执行文案审查：逐项删除不影响理解和操作的文字。不得把被删除的冗余内容转移到 tooltip 中。

### UI 改动确认规则 · 2026-10-23

- 任何 UI 新增或修改都必须先列出具体变更并取得用户明确确认，包括布局、字体、按钮样式、文案、状态提示和功能入口位置。不得把功能实现授权推定为 UI 改动授权，不得在其他任务中顺手扩改 UI。
- 已确认的具体范围内连续实施，无须逐步重复确认；出现范围外的新改动，先说明并等待确认。
- 本项目是游戏，后台自动保存保持安静；不得在正常游戏界面到处显示“已保存”“保存中”“操作完成”等系统工作状态。真实错误恢复按上方第 5 条处理，不向玩家暴露测试标记或底层异常原文。
- 读取、导入、导出存档等管理功能只放在设置中，不能擅自在主菜单、暂停主操作、关间、舰装或结算页增加独立入口。
- 桌面、手机横屏、手机竖屏使用统一的按钮与字体规范，同级操作不混用无依据的样式和字号。仅按已确认清单调整图标，本轮只去掉暂停菜单继续/设置的装饰图标；不得全局清理图标或借此放大字号、按钮、弹窗。
- 以上为用户最新明确规则，优先于下方历史记录中已实施但未获 UI 确认的做法。2026-10-23 的八张截图已提出整改要求；用户随后已明确批准四项整改方案并要求同时清除其他冗余说明，现进入 U06 实施；不得超出这次确认的范围。


2026-10-22 [I02跨系统结算完成](docs/project/INTEGRATION_I02_20261022.md)：修复冻结返回的冷却／复生／子机／提前战败边界，2102回归与Web／离线核验通过；镜头与操作保持。看板48/62，下一项I03未开始。[候选说明](preview/integration-i02-20261022/README.md)。未替换Current。

2026-10-22 [I01趣味玩法与主线性能合流完成](docs/project/INTEGRATION_I01_20261022.md)：main工作区已整合，原镜头与操作保持；2077回归及最终预热／离线核验通过。看板47/62，下一项I02；统一候选见 [预览说明](preview/integration-i01-20261022/README.md)。未替换Current，以下旧交付状态保留历史含义。

2026-10-21 [D04原开局批次预热补完](docs/project/PERFORMANCE_D04_COMPLETE_20261021.md)：已测三族在前三关完成模型／GPU准备，严重长帧65→7但峰值仍在；缓存即时清理，52项完成46、下一项V01。此前“批次尚未完整”的记录保留其历史含义。

- [B03交互、加载与长局代表基线（2026-10-19）](docs/project/PERFORMANCE_B03_INTERACTION_LONGRUN_20261019.md)：记录测量与已知失败；下一项F05。

基于 Three.js、TypeScript、Vite 的单人小队生存游戏。玩家控制整队移动、少量技能和关间决策，小队自动索敌与交战。

## 现在从哪里开始

| 目的 | 入口 |
| --- | --- |
| 看下一步与 MVP 完成边界 | [1.0 MVP 收尾计划](docs/project/MVP_COMPLETION_CONTRACT_20261013.md) |
| 找当前设计、实现记录或历史材料 | [文档导航](docs/README.md) · [完整文档索引](docs/DOCUMENT_INDEX.md) |
| 体验独立舰装 UI 的首页、战场与关间流程 | [R21 演示与接口](preview/starship-field-ui-20261016-r21/README.md)，正式主游戏尚未挂载整套 UI |
| 了解文件放哪里、哪些保留 | [项目文件夹说明](docs/PROJECT_STRUCTURE.md) |
| 查看当前交付与限制 | [7A 验证与交付](docs/project/MVP7A_LOADING_VALIDATION_20261013.md) · [当前应用交接](docs/project/CURRENT_COZE_HANDOFF_20261006.md) |

2026-10-13 确认的下一步是：**先做 4 原版表现、5 五图环境和 7A 前置优化，同步准备建筑真实逻辑独立包与舰装 UI／装备设计；随后 1 → 3 → 2 → 6 → 7B → 8。** 八个交付包全部通过才完成 1.0 MVP，新增想法默认进入 1.1。计划、原型和主游戏验收分别记录。

## 2026-10-13 历史交付记录

当前底座为 **MVP 7A Final R1／应用 0.6.26**，本地交付日期为 2026-10-13。采用合并动画采样与可让出执行的 CPU 准备；此前原版折射与科学球修复保留。战局 schema 26、永久档案 v6、地图配方 v3。内容包括三族、30 个普通家族、90 款精英、18 名英雄、五张普通地图、十八关战役和独立无尽。

| 产物 | 本地位置 |
| --- | --- |
| 命名离线 HTML | [SC2-Survivors-MVP7A-Final-R1-20261013.html](dist/SC2-Survivors-MVP7A-Final-R1-20261013.html) |
| 历史离线别名 | `dist/SC2-Survivors-Current-20261006.html`（2026-11-16 已清理；如需使用，从对应版本源码重新构建） |
| 命名应用包 | [MVP7A-Final-R1-Application-20261013.zip](dist/MVP7A-Final-R1-Application-20261013.zip) |
| 分文件 Web／应用镜像 | `dist/web/`／`deploy/coze/` |
| Web 构建与资源身份 | [web-release.json](dist/web/web-release.json)／[应用 delivery.json](dist/MVP7A-Final-R1-Application-20261013/delivery.json) |

正式资源清单为 1177 条资源记录、1129 个物理文件，本批新增资源为 0。Web 构建号 `ea42c5704c2964f581afb7ca2e6245de4554a2623bf3a3e62a59fccf2816c0aa`；应用版本取自交付包，根 `package.json` 的开发包版本不是发行版本。

本机三对立即开始实测，Web 配对中位少等 9.209 秒，实际离线版少等 3.078 秒；首次仍约 95–104 秒。菜单数秒同步阻塞、缓存异常原因和完整内容稳定 60 FPS 未关闭。五图新反馈、建筑／趣味／舰装新内容、人工与实体设备、正式生产环境及 B4 等仍按收尾计划关闭。本地应用和镜像不表示已经线上发布。

## 试玩与保存

双击当前离线 HTML，或启动本地 Web。主菜单可以新建、读档和管理当前天赋；舰装替代成长入口尚属后续计划。鼠标点击前往、键盘 WASD／方向键、触屏摇杆或点按、手柄均使用既有整队控制。详细操作与固定／自动／电影相机见 [相机控制](docs/project/CAMERA_CONTROL_20261011.md) 和 [电影相机](docs/project/CINEMATIC_PRELOAD_20261012.md)。

暂停、设置、关间可保存或导出；浏览器、页面来源或机器变化前先导出完整存档。现行战局仅接受 schema 26／档案 v6，不迁移旧开发存档。计划中的舰装撤离、失联及当前数据处置尚未写入运行版。机制见 [存档说明](docs/SAVE_SYSTEM.md)。

## 开发与验证

Node.js 22+；原素材处理另需 PowerShell、Python 和 Git LFS。运行资源按锁定清单恢复；原文件下载与转换见 [素材准备](docs/ASSET_DOWNLOAD_REQUIRED.md)。

```sh
git lfs pull
npm ci --ignore-scripts
npm run assets:restore
npm run dev
```

默认开发地址 `http://127.0.0.1:5173/`。缺失素材应核验来源和依赖，不用占位几何体代替原单位。独立 UI 与实验入口位于 [preview](preview/README.md)；它们各自的完成状态不等于主游戏完成。

```sh
npm test
npm run typecheck
npm run docs:check
node tools/check-mvp-plan.mjs
```

`docs:data` 生成运行数值参考，`docs:check` 只检查是否过期；MVP 文档检查器检查既有 M0–M7 任务结构，不判定本次八包完成。只改文档时运行相关文档检查，不重建游戏或重复无关浏览器矩阵。

`npm run build` 构建离线 HTML；`npm run build:web` 构建分文件 Web。构建会更新产物，须按当轮流程绑定实际文件、清单与验证，不能把历史报告贴到新构建上。浏览器脚本要求已构建 Web／HTML；历史脚本范围见 [历史 QA 说明](tools/HISTORICAL_QA.md)。

## 资源、发布与记录

当前应用沿用 Coze v10、锁定依赖和 vendor；本地预览关闭后端，生产操作按 [交接入口](docs/project/CURRENT_COZE_HANDOFF_20261006.md) 与 [后台生产交接](docs/project/P5_BACKEND_HANDOFF_20261006.md) 执行。私有凭据、数据库和本机报告不进入 Git。

原始 SC2 资源属于 Blizzard Entertainment。本项目为非官方项目；原素材来源、转换正确性、播放表现、人工认可与分发许可分别记录。测试通过不等于人工视觉认可或资源许可。

历史文档保留原名、原结果和失败记录，通过索引区分用途；已批准的旧本地材料清理以当时清单为准。当前源码、原资源、命名交付、必要证据和其他工作线设计不因文档整理而删除。
