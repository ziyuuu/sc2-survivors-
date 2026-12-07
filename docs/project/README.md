# 《星际》1.0 项目目录

从[版本看板](PERFORMANCE_BOARD.html)查看当前进度与下一项，从[版本路线图](V1X_ROADMAP_20261104.md)查看设计范围和验收条件。[项目文件目录](PROJECT_FILE_INDEX.md)按主题列出本分支纳入版本管理的项目文档和数据文件。

## 版本与交付

| 需要了解什么 | 从哪里看 |
| --- | --- |
| MVP 1.0 的功能范围和当时的上线记录 | [八个交付包](MVP_COMPLETION_CONTRACT_20261013.md) · [阶段交接](MVP_1_0_HANDOFF_20261029.md) · [11 月 4 日 Coze 前端验收](COZE_FRONTEND_ACCEPTANCE_20261104.md) |
| 1.1 教学和 1.2 自动战斗 | [教学设计](V1_1_FIRST_RUN_TUTORIAL_20261104.md) · [自动战斗实现](V1_2_AUTO_COMBAT_IMPLEMENTATION_20261106.md) · [双版合流](V12_BRANCH_INTEGRATION_20261109.md) |
| 1.3 构筑规则和 1.4 本地开发收尾 | [九流派设计](V1_3_FACTION_BUILDS_DRAFT_20261109.md) · [九流派数值与 DPS 口径](../../reports/qa/nine-dps-numeric-pass-20261202.md) · [全局缺陷修复](../../reports/qa/v14-global-audit-fixes-20261202.md) · [最终双版回归](../../reports/qa/v14-static-code-fixes-20261203.md) |
| 1.5–1.7 | [1.5 正常游玩、帧耗与内存](V1X_ROADMAP_20261104.md#v15-play) · [1.6 敌方优化与 Boss 设计](V1X_ROADMAP_20261104.md#v16-enemies-bosses) · [1.7 九流派装备](V1X_ROADMAP_20261104.md#v17-equipment) |
| 1.8–1.13 与整个 1.0 大版本收尾 | [章节任务、三族战役与合作、传奇任务及限定冒险](V1X_ROADMAP_20261104.md#v18-campaign) · [原版特效、首次启动准备与同机性能对照](V1X_ROADMAP_20261104.md#v10-final) |

1.4 的九流派和缺陷修复已在两个本地分支交付。1.5 电脑端两版均从正式首页连续打赢 18 关，打到无尽第 5 波，并在完全退出后从关间存档再次出手。报告列有逐关等待与帧时间、内存回落、密集战修复及虫族钻地和转化行为。原画质的长帧与重启等待继续跟踪，手机留待真机。下一版本讨论敌方优化与 Boss 设计。[1.5 桌面结果](../../reports/qa/v15-desktop-20261207.md) · [逐关实测](../../reports/qa/v15-final-residency-20261207.md#最终程序正式自然路线) · [版本与待验事项](PERFORMANCE_TODO.md#versions)

## 玩法与验证

| 主题 | 设计、实现与验收入口 |
| --- | --- |
| 三族兵种与卡牌 | [兵种目录](V1X_ROSTER_20261104.md) · [人族三分支](TERRAN_MAIN_INTEGRATION_20261119.md) · [虫群增殖](ZERG_SWARM_IMPLEMENTATION_SPEC_20261120.md) · [基因进化](ZERG_EVOLUTION_45_REVIEW_20261123.md) · [瘟疫侵蚀](ZERG_PLAGUE_IMPLEMENTATION_SPEC_20261124.md) |
| 神族 | [六兵与电兵晋升](PROTOSS_SIX_HANDOFF_20261126.md) · [白球规则](PROTOSS_ARCHON_FUSION_20261125.md) · [灵能掌控](PROTOSS_PSIONIC_IMPLEMENTATION_SPEC_20261126.md) · [意念合一](PROTOSS_UNITY_IMPLEMENTATION_SPEC_20261127.md) · [辉煌神灵](PROTOSS_ARCHAEOLOGY_IMPLEMENTATION_SPEC_20261128.md) |
| 战役、装备与存档 | [特殊关](SPECIAL_STAGES_IMPLEMENTATION_20261020.md) · [舰装和套装](STARSHIP_EQUIPMENT_REDESIGN_20261013.md) · [检查点与恢复](D05_CHECKPOINT_20261023.md) · [游戏数据参考](../GAME_DATA_REFERENCE.md) |
| 平衡、性能与发布 | [九模板与配装口径](NINE_BRANCH_ENCOUNTER_PLAN_20261201.md) · [全流程优化方案](../superpowers/plans/2026-11-30-sc2-performance.md) · [验证报告目录](../../reports/qa/) · [正式环境验收 V05](PERFORMANCE_TODO.md#v05) |

## 工程与历史

| 要做的事 | 位置 |
| --- | --- |
| 找源码、资源、测试或复现工具 | [仓库目录分工](../PROJECT_STRUCTURE.md) · [游戏源码](../../src/) · [原始资源与清单](../../assets/) · [测试](../../test/) · [工具](../../tools/) |
| 维护任务、查设计规范 | [任务状态源](performance-board.json) · [完整任务表](PERFORMANCE_TODO.md) · [项目管理](PROJECT_MANAGEMENT_RULES.md) · [UI 规范](UI_RULES.md) · [产物保留规则](ARTIFACT_RETENTION.md) |
| 回溯历史决定 | [原项目导航与两版日期记录](PROJECT_NAVIGATION_HISTORY.md) · [M0–M7 历史任务表](BACKLOG.md) · [历次文档索引](../DOCUMENT_INDEX.md) |
