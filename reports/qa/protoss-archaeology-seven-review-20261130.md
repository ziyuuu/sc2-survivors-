# 辉煌神灵七兵 · 1.4 独立分支复验

2026-11-30。玩家确认的[七兵开发稿](../../docs/project/PROTOSS_ARCHAEOLOGY_SEVEN_WEAPONS_REVIEW_20261130.md)已在 1.4 辉煌神灵工作区接线。在 `codex/v14-protoss-archaeology` 工作区复跑五组考古测试，42 项通过，其中本次七兵专项 14 项。另在本机 Chrome 从试玩入口分别复看单石像的地面和空中攻击，抽查原画质与低特效。

| 单石像场景 | 独立模拟结果 | 双眼实帧 |
| --- | --- | --- |
| [对地交叉](http://127.0.0.1:15330/preview/protoss-archaeology-20261128/?card=ARC-G02&rank=1&cargo=eye-ground&at=0.14) | Ⅰ 档无甲主靶每轮 34，两名侧靶各 13.6，第三名候选和扫线外靶零伤。单靶连续三轮各收到一份主伤，稳定周期 1.20 秒。 | 两档均绘制两束原版眼炮和两个贴地灼点。首轮早段、后段的灼点沿相反方向扫过主靶。 |
| [对空聚焦](http://127.0.0.1:15330/preview/protoss-archaeology-20261128/?card=ARC-G02&rank=1&cargo=eye-air&at=0.14) | 单飞敌与石像相距约 6.3 格。连续三轮每轮只扣 23.8，稳定周期 1.25 秒，贴身计数均为零。 | 两档均绘制两束原版眼炮，汇入飞敌身上的一个命中点。四次加载均无缺失特效与页面错误。 |
| [贴身第三击](http://127.0.0.1:15330/preview/protoss-archaeology-20261128/?card=ARC-G02&rank=1&cargo=fist) | 两轮贴身眼炮之后穿插一轮对空，回到贴身仍出重拳和震波。出拳前存读后，触发时刻、攻击种类和计数与原进程一致。 | 专项测试另检查拳击骨骼、动作接触和撤离。 |

对地冠器还以三个横向偏移位置分别复测。基础 2 格扫宽均未击中，Ⅰ 档能打到 1.12 格偏移，Ⅱ 档新增 1.37 格，Ⅲ 档新增 1.64 格。每轮命中两名侧靶的上限保持。逐次扣血取自命中结算，虫族靶在同一帧的自然回血单独处理。

其余六兵的专项覆盖龙骑校射延时内爆和读档、激励者五束与单份余辉、侦察机一次截击和导弹冷却、麦加利斯三段减甲与队长穿透、升格者单次回能与冠器二次心爆、天罚行者余能转锁和冠器预蓄。编制与奇点加成、分靶双弹、原机体炮位以及关间换装仍由本次复跑的同组测试覆盖。

激励者的原版时空束曾在沿模型表面发射火花时报错。1.4 补上原蒙皮网格的发射面，单独复跑此项粒子回归通过。旧试玩连续从龙骑兵、侦察机两种武器切到麦加利斯、升格者时，也出现过模型未就绪或 WebGL 上下文丢失。1.4 在场景切换时回收已离场的机体批次，并在上下文恢复后重新准备。开发侧已在一个 Chrome 会话按同样顺序、两档画质复测通过。[粒子专项](<C:/Users/zyuu/.codex/worktrees/v14-protoss-archaeology/星际/test/source-combat-effects.test.ts:39>)

正式战役构建 `c90e2066e79b` 使用版本 32 存档。在商店买到「龙骑兵信标」后导出、从菜单重新导入，付款收据只有一份，继续进入第二关成功。与全套回归并行的首次冷启动出现过 GPU 上下文丢失，单独运行桌面 Chrome 的整条流程通过。[本地战役](http://127.0.0.1:15331/)

复跑入口位于 1.4 工作区。七兵模拟用[七兵专项](<C:/Users/zyuu/.codex/worktrees/v14-protoss-archaeology/星际/test/protoss-archaeology-seven.test.ts>)，两档浏览器检查用[武器实帧工具](<C:/Users/zyuu/.codex/worktrees/v14-protoss-archaeology/星际/tools/qa-protoss-archaeology-weapons.mts>)。开发侧另存了[对地记录](<C:/Users/zyuu/.codex/worktrees/v14-protoss-archaeology/星际/reports/qa/protoss-guardian-ground-20261130.md>)、[对空记录](<C:/Users/zyuu/.codex/worktrees/v14-protoss-archaeology/星际/reports/qa/protoss-guardian-air-20261130.md>)及[七兵逐项结果](<C:/Users/zyuu/.codex/worktrees/v14-protoss-archaeology/星际/reports/qa/protoss-archaeology-runtime-20261128.md>)。
