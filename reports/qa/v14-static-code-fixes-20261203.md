# 《星际》1.4 源码审查修复与双版验收

2026-12-03。原画质 main 与体积优化版同步修复了 12 月 3 日源码审查确认的运行开销、两处卡死风险、战役地面拾取和统计错误。[修复前的源码审查](v14-static-code-review-20261203.md)

## 代码修整

| 项目 | 修改和验收 |
| --- | --- |
| 武器范围效果 | 空队列立即返回，尚未到期的脉冲跳过目标收集。第一条到期脉冲收集一次目标，此步所有脉冲共用它。3,600 次空调用的全场枚举为 0 次，两条到期脉冲共枚举 1 次。[武器范围结算](../../src/simulation/combat/weapon-patterns.ts#L59) |
| 生化 O03 | 通过一次友军枚举按兵种和宿主归组。稳定阵容的席位协调从每步至少 4 次全场枚举降到 1 次。该数字只计这项协调。定向回归覆盖精英收割者优先、既有副体、军衔、受伤比例及读档。[席位协调](../../src/simulation/combat/bio-life.ts#L139) |
| 读档 | 读档取得已校验的战局与装备后，启动直接检查实际地图、运行配置、导航和敌方技能。验收覆盖错误地图退到有效备份、腐蚀时钟损坏退到备份，以及最终恢复前重新校验可变存档。[已校验归档的启动入口](../../src/simulation/world.ts#L365) |
| 特效代码 | 两套英雄枪械共用基础绘制与命中处理。升级路径单独保存弹体分段、红色材质和生命周期。精灵、带状特效、医疗对象池复用了相同绘制操作，删除普通医疗特效闲置的 32×20 分段球体。按原审查相同条件扫描，6 组重复函数体降至 0 组。[升级枪械](../../src/render/effects/confirmed-hero/approved-gun-effects.ts#L6) |
| 战斗结算与统计 | 伤害和恢复的玩法结算回到 World，依次处理分支被动和观察记录，生化与观察器的直接双向依赖已解除。运行时依赖图仍有一组 150 个模块互相可达，后续架构调整可持续跟踪。[恢复结算](../../src/simulation/world.ts#L988) |

## 玩家问题与统计

- **无尽分钟奖励。** 恢复会校验奖励计数的整数范围及与已过分钟的关系。合法积压每步最多补发 8 分钟，继续使用原有的逐分钟收据。测试在补发中途存读档，12 分钟的 12 份奖励均只发一次。[补发逻辑](../../src/simulation/world.ts#L1554)
- **持续腐蚀。** 归档读取及战局恢复均检查腐蚀的开始、下一跳和到期时钟。运行时按有效的四秒效果窗口有界结算，兼容刷新时已到期的一跳及后续四跳。已验证迟到更新、旧来源刷新、到期末跳、损坏档拒绝及备份恢复。[腐蚀状态校验与结算](../../src/simulation/combat/statuses.ts#L10)
- **战役高地。** 地面生成、移动、指向技能与友军选取共用地面标识，涵盖战役新旧地表和训练场。移动、鼠标与触屏技能的投影、前景崖壁遮挡都有定向回归。两个发布入口另以实际鼠标验证第 15 关高地上的移动命令。[可拾取地面](../../src/render/terrain/pick-surfaces.ts#L10)
- **兵种统计。** 游戏、浏览器与服务端共用常规兵种表。实战统计收录 48 种常规兵和 2 种基因进化专属兵，精英 ID 与游戏登记的 90 种逐项比对。50 种身份通过实际命中分别归因，本地后台、独立部署后台和体积版站点的身份清单逐项核对。验证器接受含 25 级成员的战报，数据库回归覆盖按兵种汇总。[共用兵表](../../tools/backend/family-roster.mjs)
- **绘制统计。** 统计覆盖接触阴影、场景和全部后处理，保存上一张成功显示画面的计数。离屏预热及中断绘制不会覆盖它。定向用例的三次绘制报告 3 次调用、32 个三角形。[整帧计数](../../src/render/scene/battle-renderer.ts#L1575)

## 分版验收

两个版本依次验证。原画质版测试和 Chrome 全部退出后才开始体积版。每版的回归均以单个测试进程串行运行，均为 33 个测试文件、381 项通过，0 失败、0 跳过。两版类型检查和游戏数据参考检查均通过。

| 正式入口 | 定向回归 | 第 15 关高地点选 | 点击所在帧的绘制调用 / 三角形 |
| --- | --- | --- | --- |
| main 原画质 Web | 381 / 381 | 高度 1.782，落点误差 0.000000361 地图单位 | 94 / 210,133 |
| 体积优化版压缩入口 | 381 / 381 | 高度 1.782，落点误差 0.000000361 地图单位 | 23 / 63,145 |

两次 Chrome 均从首页导入测试检查点，在第 14 关结算中领取独立高达并导出，再进入第 15 关。验收用真实鼠标事件发出移动指令，读取模拟实际接收的目标坐标，随后重新打开首页。两版页面均未报告脚本错误。运行环境为桌面 Chrome 软件 WebGL，表中是单帧绘制计数。真机帧率、长战役峰值内存和整场通关不在这次测量范围。

同版应用构建为 `e9bc7ac8d572`。发布入口实际引用的压缩代码为 `sc2-entry.545343f138cc16b0.js.gz`。已核对解压代码与原画质代码在资源身份映射后的等价性，并核查 5,895 份资源载荷的长度与 SHA-256、985 份 GLB 文件头及页面引用的加载脚本。统计白名单共 185 个身份，其中 90 个精英与正式游戏登记逐项一致。

## 复核方式

在相应工作区运行下面的 PowerShell 命令可重做定向回归。静态复核使用 `node tools/inspect-v14-source-structure.mjs`。类型与数据检查分别使用 `npm run typecheck` 和 `npm run docs:check`。

```powershell
$files = @(
  'expedition-weapon-patterns','bio-synergy','m3-endless','queen-corrosion','commands-picking',
  'p5-client-observation','v14-audit-repairs','m1-save','m2-save-guards','m2-save-matrix',
  'endless-update','endless-fortifications-v22','statuses-v22','performance-s08','performance-u04',
  'render-performance-v14','recovery-20260929','expedition-recovery-cards','zerg-evolution','protoss-unity',
  'protoss-psionic','protoss-archaeology-seven','terrain','terrain-fire','terrain-environment',
  'hero-map-ui','t01-presentation-repairs','feedback-visual-review','refraction-preparation-recovery','packed-cache-recovery',
  'packed-graphics','expedition-upgrade-combat'
) | ForEach-Object { "test/$_.test.ts" }
node --import tsx --test --test-concurrency=1 @files test/p5-backend.test.mjs
```

先在 main 运行 `npm run build:web`，再运行 `node --import tsx tools/verify-v14-repaired-entry.mts highland dist/web main`。原版进程退出后，在体积版工作区运行 `node tools/update-compressed-game.mjs sites/size-optimized-site/public <main的dist/web路径>`，然后进行该版回归及 `node --import tsx tools/verify-v14-repaired-entry.mts highland sites/size-optimized-site/public compact`。独立资源复核入口为 `node tools/qa-dual-branch-resources.mjs <main的dist/web路径> sites/size-optimized-site/public`。
