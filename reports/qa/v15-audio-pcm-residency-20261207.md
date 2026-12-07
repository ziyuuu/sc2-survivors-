# 1.5 长局 PCM 驻留复核

**本轮收口，保留现行 PCM。** 原画质满编档确认的同字节重复估算约 1.49 MiB。373.7 MiB 按原画质回旗舰后的实测 PCM 驻留记账，本轮未将其计入可释放空间。同页「继续」所需的不同原声保留。独立候选归入最小复现，本轮不合入，也不追加浏览器验证。

## 同字节的实际规模

核对应用 `2f3f5819d403` 的正式原画质和体积低档清单。两版有 2,113 个音效 ID，其中 2,018 个可由正式音库选样。237 个 ID 被多个 bank 引用，现有逻辑已按 ID 共用解码对象。只有不同 ID 具有相同编码哈希时，现有逐 ID 解码才可能额外保留 PCM。以下按 48 kHz 浮点 PCM 用发行 WAV 及其校验过的转换元数据估算，不是浏览器私有字节实测。 [音库清点](../../tools/qa-v15-audio-residency-census.mjs)

| 输入 | 原画质重复 PCM／可少解码数 | 体积低档若全部驻留的重复 PCM／额外 ID |
| --- | ---: | ---: |
| 全部可播放 bank 音效 | 19.15 MiB／45，若全部同时驻留 | 14.14 MiB／29 |
| 人族满编第 18 关首次准备，324 个采样 | 1.49 MiB／4 | 1.28 MiB／3 |
| 神族第 3 关首次准备，204 个采样 | 1.41 MiB／3 | 0.98 MiB／2 |

人族输入以原样 SHA-256 `32c952a70122` 重建。324 个首次准备采样和长局重启恢复的 324 次作业数量一致。已识别的首次准备 PCM 为 145.19 MiB，另有一个非 WAV 采样未估，接近原画质实测的 145.6 MiB。用无尽的正权重兵种和首领扩展该阵容、再假设所有候选变体都曾被播过，仍只有约 14.77 MiB 的原画质重复 PCM 候选。实际无尽末点缺逐采样驻留明细，不能用该上限推断实现收益。 [长局采样](v15-final-residency-20261207.md)

## 回旗舰与继续

原画质 PCM 从第 18 关开战 145.6 MiB 增至无尽末点 373.7 MiB，回旗舰 30 秒依旧保留。原画质预算是无限，体积版按设备档为 32／48／96 MiB 并保护正在播放的对象，记录的约 96 MiB 接近该桌面预算上限。两者约 278 MiB 的差异远大于已知同字节别名，主要反映保留策略、后续播到的变体和各自预算。由现有采样无法划出 373.7 MiB 里哪些旧样本此后永远用不到。

回旗舰时，正式入口停止原来的战斗播放和音效路由。`RunSession.keepRun` 保留可续战的活 World，同页继续通过 `resume()` 直接复位呈现并恢复音频。退出 Chrome 后再继续会从检查点重新准备，已测到两版各 324 次解码。把清空 PCM 加到回旗舰动作会让当前可直接继续的路线在首声时按需解码，或者需要另加出征前等候。 [会话恢复](../../src/app/run-session.ts#L173) [继续入口](../../src/app/bootstrap.ts#L81)

## 独立小候选与验收边界

候选仅针对原画质 HTTP，两个逻辑 ID 必须已由资源仓校验为同一个 Blob URL，并使用同一 AudioContext，才共用当前已驻留的 PCM。音库选样、变体、音量、音高、复音、每 ID 的取消与校验沿原路径。两个冷别名恰好并发时可以各做一次解码，成功发布时共用已驻留的对象。用于查询的 WeakMap 不延长底层 PCM 生命周期。内置离线包和体积版预算行为保持现行路径。按照实测场景，这只是约 1–2 MiB 和几次解码的小候选，无法解释回旗舰的数百 MiB，也不值得单开一轮长局。 [独立候选补丁](../../tools/v15-original-audio-pcm-alias.patch)

实取正式 WAV 并核对文件 SHA-256。旧版相同别名顺序解码两次，候选只解码一次。四项离线检查通过，覆盖 PCM 样本一致、冷并发择一驻留、真实 `RunSession` 同页继续后的选定坦克首声，以及体积版沿用逐 ID 路径。音频节点与设备输出在测试中用替身，未量测浏览器长局 PCM、物理首声或总等待。临时测试目录已清理。 [回归入口](../../tools/qa-v15-original-audio-pcm-alias.test.mjs)

```powershell
$env:SC2_QA_PCM_ORIGINAL_ROOT='C:/Users/zyuu/.codex/worktrees/v14-main-integration/星际/dist/v15-20261207-control'
node --import tsx tools/qa-v15-audio-residency-census.mjs $env:SC2_QA_PCM_ORIGINAL_ROOT 'sites/size-optimized-site/public'
$env:SC2_V15_PCM_ALIAS='before'
node --import tsx --test --test-name-pattern 'decode once' tools/qa-v15-original-audio-pcm-alias.test.mjs
Remove-Item Env:SC2_V15_PCM_ALIAS
node --import tsx --test tools/qa-v15-original-audio-pcm-alias.test.mjs
```
