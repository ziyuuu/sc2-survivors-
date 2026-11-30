# 石像守卫专项一 · 对地交叉扫射

在辉煌神灵 1.4 独立试玩中选择「石像守卫 → 仅石像 · 对地交叉」。场上有一名Ⅰ档石像，四名零甲地面靶各有 5,000 生命。初始中心距 3.9 格，正式 World 自行选敌和开火。展开「战场记录」可逐个读出剩余生命。[对地首轮](http://127.0.0.1:15330/preview/protoss-archaeology-20261128/?card=ARC-G02&rank=1&cargo=eye-ground&at=0.12)

| 首轮对象 | 实测扣血 | 剩余生命 |
| --- | ---: | ---: |
| 主靶 | 34 | 4,966 |
| 左侧扫线上的地靶 | 13.6 | 4,986.4 |
| 右侧扫线上的地靶 | 13.6 | 4,986.4 |
| 扫线外地靶 | 0 | 5,000 |

两束分别由头部左右武器挂点发出。普通与低特效档均绘出两束和两处地面灼点。0.12 秒及 0.43 秒的实帧跨过交叉时刻，两个落点的横向顺序反转。灼点沿当地地形高度加 0.035 格移动。连续出手间隔 72 个固定步，即 1.20 秒。

队长冠器使横扫总宽从基础 2 格增至 2.4／3.0／3.6 格。分别在三档边缘内外放置地靶，扫宽随档位改变。三名副靶同时落在扫线内时，最多两名受伤。可在实战的场景下拉框切换三档扫宽。[冠器Ⅲ档扫宽](http://127.0.0.1:15330/preview/protoss-archaeology-20261128/?card=ARC-G02&rank=1&cargo=eye-crown-3)

单独复跑机制用 `node --import tsx --test --test-name-pattern="G02 ground|G02 crown" test/protoss-archaeology-seven.test.ts`。试玩服务运行时，用 `node --import tsx tools/qa-protoss-archaeology-weapons.mts --scene=eye-ground` 复跑 Chrome 两档画质及同帧扣血。
