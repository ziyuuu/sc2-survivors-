# 神族开发交接核对 · 2026-11-26

范围为常规六兵、灵能掌控45张牌的开发资料，以及关间普通商品的三族分支标志。数值核对采用本地锁定数据和设计合同；六兵与新卡的实战验收条目由后续实现执行。

- **52 项交接检查全部通过。** 45张的正式编号、原名、品质与各三档参数轴对上原稿；六个家族的路线、武器、伤害算例和前置可达。锁定5.0.15数据复核了隐刀、干扰者、风暴舰、普通母舰四种对战单位的面板与载荷。另实核九枚源图和正式矢量轮廓一致，36／24两种尺寸均引用对应身份。
- **154 项针对测试全部通过，类型检查通过。** 含14项上一轮的牌表、规则算例及现行引擎检查，另有140项战斗、生产、关间、存活及既有分支回归。现行1血存读档、盾后余伤和电兵能量已走正式模拟；新六兵、45牌处理器、schema30迁移与平衡仍属开发交付。
- **78 个浏览器卡面场景全部通过。** 使用正式报价视图、关间渲染、缩放和本地美术，分别在1440×900、844×390、390×844核对。实测108枚普通购卡标志的键、文字、宽高与左下位置，覆盖人虫各三支、免单、售罄、翻面、普通紫、紫橙节点与通用商品；九枚原稿的18个尺寸样例均可读。页面和资源错误为0。已看三尺寸虫族同屏画面与九枚原稿，检查结束清除临时截图。

| 检查 | 复现命令 |
| --- | --- |
| 卡表与接口、六兵参数、原版面板、九枚图形 | `node --import tsx --test tools/qa-protoss-handoff.mts` |
| 现行护盾／施法基线、组合算例与相关回归 | `node --import tsx --test tools/qa-protoss-psionic-design.mts test/expedition-combat.test.ts test/expedition-production.test.ts test/combat-presence.test.ts test/intermission-integration.test.ts test/terran-branch-rules.test.ts test/zerg-plague.test.ts` |
| 类型 | `npm run typecheck` |
| 三端真实关间卡面 | `node --import tsx tools/qa-faction-branch-marks.mts` |
