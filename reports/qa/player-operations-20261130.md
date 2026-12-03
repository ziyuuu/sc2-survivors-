# 玩家操作与资源恢复专项复核

2026-11-30。本地 main 基点 `b2b6cde4`，体积优化版基点 `8aa98351`。四个最小用例在修复前分别触发预期失败。两棵工作树应用相同的共享源码修改后，分别通过 103 项专项回归、TypeScript 检查和 Chrome 资源场景。所有较重检查串行执行。

| 玩家遇到的问题 | 根因与修复 | 可重复验证的结果 |
| --- | --- | --- |
| 存档与导出在主线程重复处理整份战局 | 写出 v2 归档时，为生成校验和和最终输出各序列化一次相同的图。现在复用第一次编码的正文，将校验字段写到原位置。 | 完整图的 JSON 序列化从 2 次降到 1 次。相同真实 World 快照与时间戳生成的档案按字节相同，能导入。保存时点、字段顺序和两级备份规则沿用原实现。[归档回归](../../test/m1-save.test.ts) |
| 小地图重绘时为迷雾和边界计算地形高度 | 两者使用固定颜色，原实现仍在每个图内像素上做地形高度插值。现在先决定固定颜色，仅为需要高度着色的可见地面和悬崖采样。 | 战役种子 529，168×168 底图，第 1／9／18 关原来各查 28,224 次，现分别为 15,172／18,564／20,003 次，减少 46.2%／34.2%／29.1%。三关逐像素 RGBA 相同。128／168 两档另有边界与颜色截断对照。这些数字计量一次底图重绘。[地图对照](../../test/minimap-surface.test.ts) |
| 快速切回画质档可能读到失效的资源地址 | 清理旧 Blob 地址后，按内容哈希复用的 Promise 仍可能返回旧地址。现在同步移除退休哈希，每个废弃地址只撤销一次，在途请求若跨过清理边界则重新取得当前有效地址。 | 旧实现的地址读回失败。新版覆盖两个名称共用一份资源、仍在用的图标以及清理前后各一个请求。两份资源均可读，仍在用的图标正常，旧地址仅撤销一次。[画质切换回归](../../test/packed-graphics.test.ts) · [Blob 地址生命周期](https://www.w3.org/TR/FileAPI/) |
| 设置页资源大小和实际下载不符 | 估算曾固定取基础记录，下载则按当前档位和可用 GPU 贴图选取文件。两者现共用一个按内容哈希去重的清单，估算缓存区分版本、画质和 GPU 贴图开关。 | 含同内容别名和重复贴图引用的 Node 样本，高档 2 文件／9 字节，切低档 2／4，启用配套贴图后 3／9。开始与完成显示的总量一致，三个文件各取一次。统计口径是该内容组合的逻辑文件字节总量。[设置下载](../../test/settings-downloads.test.ts) |

**浏览器结果。** Chrome 158.0.8127.88，每次开一个临时页面。用两种运行标志分别加载实际设置组件与资源模块，体积版另校验了请求中的发布索引参数。浏览器样本特意让图标与高档模型共享内容。界面由高档 1 个文件变为低档含配套贴图 3 个文件，进度条到 16／16 字节。快速切档后两种别名和图标均读回正确字节。刷新页面后断网，重建资源库，普通文件与 GPU 贴图都从浏览器缓存读回。两版各在首次联网时取 3 个文件，离线新增资源请求 0，页面错误 0。[复现脚本](../../tools/qa-resource-switch-browser.mjs)

**复现。** 在相应工作树根目录依次执行，每轮结束后再开始下一轮。浏览器命令在体积优化版加 `--packed`。浏览器脚本用合成字节测试共享、校验和缓存，从内存装入设置组件，退出时关闭临时浏览器配置。

```powershell
node --import tsx --test --test-concurrency=1 test/m1-save.test.ts test/m2-save-matrix.test.ts test/m2-save-guards.test.ts test/d05-checkpoint.test.ts test/audit-persistence-contracts.test.ts test/current-logic.test.ts test/minimap-surface.test.ts test/battle-ui-sample-minimap.test.ts test/http-assets.test.ts test/packed-graphics.test.ts test/resource-cache-update.test.ts test/settings-downloads.test.ts test/packed-worker-update.test.ts
npm run typecheck
node tools/qa-resource-switch-browser.mjs
```

**验收范围。** 这次验证覆盖四处局部工作量或行为、存档兼容、地图画面和资源恢复。正式整包的自然战斗帧率、物理手机功耗与热机表现、同机 SC2 对照按原排期实测。下一项优先量密集场景中点地撤退的响应，随后量长局存档和装备结算。[全流程方案](../../docs/superpowers/plans/2026-11-30-sc2-performance.md)
