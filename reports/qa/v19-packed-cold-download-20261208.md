# V19 首次下载的取消与超时

第 19 版公开站的一只工程车死亡模型分包在 6.286 秒和 1.222 秒两次断线。第 20 版为这样的短暂断线增加了共用的自动重试。另有一种可在本地复现的失败：整包总计时达到 45 秒时，仍有字节到达也会被取消。下面分别记录公开站捕获的断线和可控时钟测得的时限行为。

## 失败如何传播

| 位置 | 计时起点和边界 | 取消与进度 |
| --- | --- | --- |
| 页面资源请求 `fetchAsset` | 从单个片段调用 fetch 起 60 秒，含 Worker 查询索引、网络 lane 排队、整包取回及片段响应体 | 页面计时到期会 abort 页面请求。Worker 的物理 fetch 使用独立 controller，没有从 `event.request.signal` 显式转接取消。前端批次进度只在片段已验证并经过缓存操作后递增。 |
| Worker 版本化索引 | 从对应索引 fetch 起固定 45 秒 | 显式 reload 可替换旧索引请求，清理资源包缓存也会取消索引。未得到索引时可能尚无物理 bundle 请求。 |
| Worker 物理 bundle | 从取得 network lane 起固定 45 秒，含等待失效操作、读缓存、物理响应体、整包哈希及写缓存 | 期限结束调用物理 controller.abort。同包不同切片共享一个 promise，单次失败会为所有等待者产生合成 502。显式 reload 或 no-store、哈希失配触发的失效消息及缓存清理也可取消旧请求。并发 reload 共享同一个替换请求。 |
| Worker 可选磁盘缓存 | 单项子操作通常为 1 秒 | 失败降级为网络取回。预算消息改变后续 lane 并发，不取消已入 lane 的物理请求。 |

从页面起 60 秒的外层计时可能早于 Worker 的 45 秒。例如页面到物理开取之前已等超过约 15 秒。正常入口的取消主要撤销准备世代和未开始的工作，已发起的 `HttpAssetStore` 请求没有接入该世代的信号。纯 HTTP 502 会直接从 `HttpAssetStore` 当前片段抛出。页面侧两次尝试之间的 `reload` 通常要先收到 200、再发现长度或 SHA-256 不符。音效批次的无进展保护收到的是完整资源个数，也看不到物理传输体的中途字节。

## 已核对的发布资源

本地 V19 Worker 为 `sites-sw.3f0fbd7ad701d2e54cd1.js`，文件 SHA-256 为 `3f0fbd7ad701d2e54cd129e9afc65ccec32e6db47574a87b337ee64afb25cd79`。除版本化索引导入路径及行尾外，它与 `tools/packed-sites-sw.js` 一致。

| 本地 V19 物理包 | 字节 | 已核对的切片 |
| --- | ---: | --- |
| `bundle-low-6ebd56f98bad01894eda.bin` | 1,910,308 | `terrain.cliff.normal`，1,538 字节 |
| `bundle-low-7925216fbab94e7a2293.bin` | 1,711,881 | 同批其他低档资源 |
| `bundle-low-7fe50df7d3b82059a562.bin` | 1,930,799 | `terrain.visual.plates-normal`，1,418 字节 |
| `bundle-low-810eb6fd0f0cab4cdf9a.bin` | 1,900,861 | 同批其他低档资源 |
| `bundle-audio-5df6c05e4cb6f601cb60.bin` | 240,837 | V18 观察到的六个 Ogg 共享物理包 |

## 在线证据的判别

- 若内层物理 fetch 从起点约 45 秒被取消，失败前最近仍有非空 body 数据，页面请求也尚未到 60 秒，则可在同一套资源及并发下，只换候选 Worker 做对照。记录到达最后一个有效分块和失败的时刻。
- 若失败前 45 秒没有任何正向字节进展，本候选仍会主动放弃。若物理等待是在页面调用后约 60 秒中断，优先分账页面期限及 Worker 排队，另记页面超时后物理 fetch 是否仍在继续。
- 若同一物理包前一代在后一代 `reload`、失效消息、全缓存清理或页面退出附近中断，单独保留事件顺序。近乎同时中断的若是不同包，还需对照共享索引和导航生命周期。
- 记录物理请求的响应状态、首字节、字节进展及终止时点，再同页面切片状态关联。失败中的 502 是 Worker 的合成状态，事后直接 GET 哈希正确只能确认那次取回的字节。它与原失败原因可以同时存在。

## 最小候选与复现

[独立补丁](../../tools/fixtures/v19-packed-bundle-progress.patch) 只改变 Worker 物理 bundle 的计时。取得 lane 后保留 45 秒无进展期限，只有非空传输块才刷新，并有 60 秒总上限。首包、单次断流和无限滴流都仍有界。保留整包及切片哈希、共享和失效、磁盘可选降级、资源索引期限、页面请求期限与 UI 重试。

使用 [虚拟时钟复现](../../tools/qa-v19-packed-progress.test.mjs)。10、30、44 秒收到有效块，54 秒正常 EOF。现行 Worker 在 45 秒取消，同包两片均 502。候选两片均 200，内容字节与索引对应。候选还通过四项回归，覆盖实际停传后的重试、滴流触及总上限、并发 reload 共享与旧结果隔离、坏包校验后仅一次 reload。将已有两份测试的 Worker 路径重定向到隔离副本，16 项缓存恢复和启动重试回归亦通过。

```powershell
# 在独立目录取出发布时的 Worker
$trial = 'reports/local/v19-packed-progress-repro'
New-Item -ItemType Directory -Path "$trial/tools" -Force | Out-Null
git show '81893e63965810ad721d7d7a9a2109cfd5af1909:tools/packed-sites-sw.js' |
  Set-Content -LiteralPath "$trial/tools/packed-sites-sw.js" -Encoding utf8NoBOM
$env:SC2_V19_WORKER_SOURCE = "$trial/tools/packed-sites-sw.js"
# 基线用例预期复现失败
node --test --test-name-pattern 'a shared pack receiving bytes' tools/qa-v19-packed-progress.test.mjs
git apply --check --directory=$trial tools/fixtures/v19-packed-bundle-progress.patch
if ($LASTEXITCODE -ne 0) { throw '候选补丁无法应用' }
git apply --directory=$trial tools/fixtures/v19-packed-bundle-progress.patch
if ($LASTEXITCODE -ne 0) { throw '候选补丁未应用' }
node --test tools/qa-v19-packed-progress.test.mjs
```

既有页面 60 秒包含排队。同一个包即使还有字节进展，也必须在页面剩余预算内完成整包校验和切片交付。因此候选只有在 Worker 提前掐断仍可完成的物理传输时才能收回这段窗口。选择是否上线前先用公开站实际时间锚点核对这一条件。

## 公开站实测断线后的独立网络重试候选

协调侧在公开 V19 空配置中捕获工程车死亡模型分包 `bundle-low-b8f23367957020f33eb2.bin` 的两次物理失败。本地整包为 1,933,667 字节。首次 HTTP 200 后传入 1,560,229 字节，第 6.286 秒报 `ERR_CONNECTION_RESET`。玩家点击重试后，第 1.222 秒报 `ERR_NETWORK_CHANGED`，到达 0 字节。两次 Worker 均捕获 `Failed to fetch`，发生时间早于原 45 秒期限。这条实测直接支持物理请求的有限网络重试，先保留原计时策略。

[独立补丁](../../tools/fixtures/v19-packed-bundle-network-retry.patch) 只改 Worker。一个正常物理包任务有两次额外机会，退避 250／750 毫秒。收到原生 fetch 或响应体 Promise 的异步 `TypeError` 后，在仍有效的同一共享任务内以 HTTP `cache: 'reload'` 从头取回。退避、取回、整包哈希和写缓存共享原 45 秒期限。页面单片段仍为 60 秒。页上显式 reload/no-store 保持旧重载路径，清理或重载使旧代退出。HTTP 状态、同步编程错误、已锁定／消费的响应体和其他异常都沿原失败路径。

整包哈希和页面切片 SHA-256 原样保留。坏包仍只触发一次完整性重载。坏包重载不会补充共享任务的网络重试预算。连续耗尽后仍由正常界面的下一次重试重新开始。退避仍占用现有 Worker 网络 lane，避免为同一物理包并发发出新请求。

离线替身将两次传输错误间隔放入同一次共享任务。旧 Worker 在首次读体错误后没有发出第二次取回。候选从同一物理任务在 6.536 秒发出第二次，在 8.508 秒发出第三次，两个等待切片均返回 200 并核对字节。七项定向用例通过，含三次失败后重新开始、reload 中止退避、同步清理、45 秒截断退避、HTTP 和编程异常，以及坏哈希上限。用补丁独立重建后，连同缓存恢复及启动重试共 23 项通过。

```powershell
# 在独立目录取出发布时的 Worker
$trial = 'reports/local/v19-packed-network-retry-repro'
New-Item -ItemType Directory -Path "$trial/tools" -Force | Out-Null
git show '81893e63965810ad721d7d7a9a2109cfd5af1909:tools/packed-sites-sw.js' |
  Set-Content -LiteralPath "$trial/tools/packed-sites-sw.js" -Encoding utf8NoBOM
$env:SC2_V19_WORKER_SOURCE = "$trial/tools/packed-sites-sw.js"
# 基线用例预期复现失败
node --test --test-name-pattern 'two short transport' test/packed-network-recovery.test.mjs
git apply --check --directory=$trial tools/fixtures/v19-packed-bundle-network-retry.patch
if ($LASTEXITCODE -ne 0) { throw '候选补丁无法应用' }
git apply --directory=$trial tools/fixtures/v19-packed-bundle-network-retry.patch
if ($LASTEXITCODE -ne 0) { throw '候选补丁未应用' }
node --test test/packed-network-recovery.test.mjs
```

第 20 版已在原 Sites 网址公开。正式 Worker 的真实 Chrome 检查覆盖了两次传输中断后第三次成功，以及持续断线后玩家点一次「重试」恢复。公开站空配置复测实际进入第 1 关并出手，228 个物理分包请求全部结束。第 19 版的旧档在原网址逐字节核对后继续到第 2 关并再次出手。另一次公网空配置观测到 gzip 主程序重取，原因尚未确定。网络始终不通时，页面和分包仍分别执行 60 秒及 45 秒的期限。[公开发布与玩家流程实测](v15-pc-release-20261208.md#公开站点)
