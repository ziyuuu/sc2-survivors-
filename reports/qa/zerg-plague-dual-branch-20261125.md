# 瘟疫侵蚀双分支接入验收

2026-11-25。虫族第三条构筑「瘟疫侵蚀」的 45 张牌已接入本地 `main` 和 `体积优化版`。原画质实现为 `54f941b9`，正式入口测试为 `969c87fa`，体积优化版的实现与压缩入口为 `286748ae`。两边的 `src` 对应同一 Git 树 `b662677ac496f915147d837346bdfac37fa8ae08`。

| 检查 | 实测结果 |
| --- | --- |
| 两个工作区独立回归 | 各通过 3,562 项，失败、取消、跳过均为 0。两版的 TypeScript 和游戏数据文档检查均通过。 |
| 卡牌战斗 | 45 张逐卡核对，对每张执行基础对照和三个档位，共 180 场。135 个档位均触发本牌逻辑，基础对照均无触发，场景存读档后能继续推进。 |
| 成熟、装备与领主 | 265 秒战斗中，灾害幼体在第 7,200 和 14,400 个有效刻度升档，跨存档后时点正确。五档装备和三个虫族分支同预算的 90 场领主对照跑完。 |
| 旧档连续性 | 用 `ca8c87a6`、`a4a618da`、`21169b4d` 的游戏代码分别生成 26、27、28 版测试档。两版均能保留货币及原有分支进度，继续战斗，取得首张瘟疫牌并再次存读为 29 版。 |
| 正式入口 | 两版均从第 3 关关间档购买第三张普通牌「感染利爪」，锁定瘟疫，领取紫色节点「蚀雾留径」。经设置页导出、重新导入并进入第 4 关，四张持牌及主分支均保留。压缩入口实际由 `sites-sw.13152d072799173ce822.js` 控制。 |
| 界面与特效 | 两个正式包的节点页在 1280×800、860×415、415×860 均提供三个选项，横向溢出为零。另测图鉴 135 个档位入口，Chrome 实战验证 W05、N01、O01、O03 的触发与可见特效，页面、资源和模型错误均为零。 |

两版应用构建标识均为 `b80606a72dcde0a53327b6728a66d91841d8eaf04e877220952f9b59394bfe10`。原画质包校验了 4,161 个资源标识，压缩版校验了 5,560 份资源内容及 869 个 GLB。从原画质包重新生成的 15 个压缩入口及配套文件均与现用版本逐字节一致。压缩游戏代码为 `sc2-entry.fd092b5737a0247c.js.gz`，8,281,257 字节，较上一正式版增加 41,172 字节（约 0.50%）。

首次原画质读档与两套完整回归同时运行时出现一次「着色器编译等待超时」。两套回归结束后，原画质和压缩包依次独立复测，各自首次加载、商店、导档与续战均成功，加载重试、页面错误和运行报告错误均为 0。并发时的超时原因仍未定位。正式入口使用关间测试档，覆盖桌面与模拟移动视口。

已清理本轮 6,098 份临时构建、截图、测试档与详细输出，以及压缩目录中失去引用的 16 个旧入口和代码包。旧入口与代码包合计 66,227,476 字节。

## 复现

- 在两个工作区分别运行 `npm test`、`npm run typecheck`、`npm run docs:check`。完整回归需要允许本机回环连接。
- 在根目录运行 `node tools/qa-zerg-plague-design.mjs`。逐卡、成熟、装备和领主检查分别用 `node --import tsx` 运行 `tools/qa-plague-scenes.mts`、`tools/qa-plague-maturity.mts`、`tools/qa-plague-equipment.mts` 和 `tools/qa-plague-boss.mts`。
- 准备上述三个历史提交的 `src`、`package.json` 和 `docs/project/zerg-six-design-20261120.json`，使历史目录可解析项目依赖。三者的 `deploy/runtime/source-assets.json` 都是 Git 对象 `1af498f9`，可共用同一清单生成的 `src/assets/runtime.generated.ts`。在待验分支运行 `node --import tsx tools/qa-plague-legacy-saves.mjs <26版源码目录> <27版源码目录> <28版源码目录>`。
- 用 `npm run build:web` 重建原画质包。在体积优化版运行 `node tools/qa-dual-branch-resources.mjs <原画质包目录> sites/size-optimized-site/public`。将 `SC2_PLAGUE_WEB` 依次设为两包目录，各执行 `node --import tsx tools/qa-plague-official.mts`。
- 用 `node tools/serve-plague-preview.mjs --rebuild` 启动试玩服务，在另一终端运行 `node --import tsx tools/qa-plague-browser.mts` 验证图鉴、战斗画面及交互。
