# 石像守卫专项二 · 对空聚焦

在辉煌神灵 1.4 独立试玩中选择石像守卫的仅对空场景。场上有一名Ⅰ档石像和一架零甲女妖。开场两者中心距 6.8 格，扣除两者半径后的武器边距超过 4 格且在 7 格之内。[对空首轮](http://127.0.0.1:15330/preview/protoss-archaeology-20261128/?card=ARC-G02&rank=1&cargo=eye-air&at=0.14)

女妖首轮从 5,000 生命降至 4,976.2，共扣 23.8，等于 34 的 70%。两束共享一次主目标结算。连续交火每隔 75 个固定步出手，即 1.25 秒。纯空场的贴身计数始终为零。

普通及低特效档的 0.14 秒、0.43 秒均从左右眼出束，两束汇入同一架女妖。末端跟随其平面位置和飞行高度 6.2 格，地面阴影与照射点分离。混合场景在第二次贴身命中后保存，恢复后下一次贴身出拳，实际扣 34 加 22.1 的震波。该轮只出重拳。对远地靶、对空、再回到贴身的切换共用武器时钟。[贴身第三击](http://127.0.0.1:15330/preview/protoss-archaeology-20261128/?card=ARC-G02&rank=1&cargo=fist&at=2.47)

单独复跑机制用 `node --import tsx --test --test-name-pattern="G02 air|G02 mixed|G02 releases" test/protoss-archaeology-seven.test.ts`。试玩服务运行时，用 `node --import tsx tools/qa-protoss-archaeology-weapons.mts --scene=eye-air` 复跑 Chrome 两档画质及同帧扣血。
