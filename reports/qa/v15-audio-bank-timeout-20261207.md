# 1.5 音效批次等待超时的离线复核

## 已确认的机制

`AudioEffects.prepareBanks` 在整批音效资源外侧从启动时一次性计算 60 秒。正式 HTTP 路径会按文件校验内容，并在该文件可用后上报递增进度。内置包也会在解包和校验时上报进度。原音效调用没有接收这些进度，因此还在稳定产出文件的批次可以触发超时。12 月 7 日原画质冷读确实出现过同一错误，现场缺少当时的分文件时间线，暂无证据确定该次是此机制还是实际停滞。原画质在模型准备期间并行发起音效准备，界面显示错误的时刻也可能晚于音效计时器触发。 [现场记录](v15-cross-stage-draws-20261207.md#冷读控制)

独立补丁只把音效整批的 60 秒改为无进展上限。仅接受严格递增的完成数，原样转发资源错误。所有需要的资源仍须通过原校验，随后才按原顺序解码。单文件读取及响应体的超时、解码超时和持久缓存策略照旧。单文件已超时的读取不会接受迟到响应体。取消或批次超时会结束本次音效等待，底层允许已经在途的校验正常结束，将有效的不可变资源留给重试。已结束的入口不会继续解码或转成就绪。HTTP 缺件经原工作组收束后会上报，若其余工作一直无进展，批次看门狗仍可能先报超时。 [独立补丁](../../tools/v15-audio-bank-progress.patch)

## 复现与结果

同一测试调用真实 `AudioEffects.prepareBanks → prepareEmbeddedAssetIds → HttpAssetStore.prepare`，使用虚拟毫秒时钟、本地模拟响应和真实的字节 SHA-256 校验。第 20 秒有两个文件校验完成，第 40 秒累计四个。原版仍报「音效资源等待超时，请重试」。补丁版在第 65 秒全批校验结束后才完成三次应有的解码。

两版源码接入了按进展计时的处理。六个用例覆盖清单缺件、HTTP 404 和补件重试、一个文件成功后另一个响应体照常到期、完全静默、零值和重复及倒退计数、取消、迟到成功与失败，以及重试共用原校验。候选六项和原树的 19 项音效、解码恢复及 HTTP 回归通过。接入后直接调用正式源码，六项通过。 [正式源码回归](../../test/audio-bank-progress.test.mjs)

以下两段可在当前工作树中复现。第一段从本地 Git 读取 `4a197a40` 的两个音效等待模块，在同一条推进测试中重现第 60 秒的错误。第二段运行当前源码的六个用例。 [旧版对照入口](../../tools/qa-v15-audio-bank-progress.test.mjs)

```powershell
$env:SC2_V15_AUDIO_BATCH='before'
node --import tsx --test --test-name-pattern 'advancing batch' tools/qa-v15-audio-bank-progress.test.mjs
Remove-Item Env:SC2_V15_AUDIO_BATCH
node --import tsx --test tools/qa-v15-audio-bank-progress.test.mjs
```

## 正式页验证交接

协调对话已核对补丁，决定接入两版，并将六项用例切换为直接验证正式源码。本对话保留接入前的离线证据，正式包的浏览器验证由协调对话执行。新探针通过语法、共享入口插入点预检和模拟页检查，真实新包尚未运行。

可在既有 Playwright 会话、选档之前安装探针。同一页面按现有流程进商店、正常确认出征。商店采样读取一个真实已解码音效的在用 Blob，复算 SHA-256 并与正式清单比对，同时保留音效批次完成数、耗时和最长无进展间隔。出征记录战斗阶段首个成功调用 `AudioBufferSourceNode.start` 的原音采样、音效 bank、模拟步和从最后可信确认点击起的时间，并复核该采样的清单哈希。该证据验证浏览器播放调度，物理音频输出未量测。

```js
import {armFormalAudio} from './tools/qa-v15-audio-page.mjs';
const audio = await armFormalAudio(page, {appBuildId});
try {
  // 沿当前脚本的正常读档入口进入商店。
  console.log(await audio.verifyShop());
  await audio.armDeparture();
  // 沿当前脚本的跳过奖励及最终确认入口出征。
  console.log(await audio.firstPlayback());
} finally {
  await audio.close();
}
```

故障例可使用独立冷配置，预计每版约 2–5 分钟，受冷读及机器负载影响。它只在正式载入批次里，为一个尚未缓存的必要音效注入一次 404。随后由正常界面「重试」和「进入战场」恢复，复核真实二次读取状态、正式清单 SHA-256、商店和首个播放。一次 404 覆盖资源缺件到游戏错误 UI 的真实链路，静默超时继续以六项离线回归为证。依次记录 `audio-ui-blocked-before-retry`、`audio-ui-retry-recovered`、`audio-shop-verified`、`audio-first-battle-start`。若同一音效已有内存或持久缓存，故障入口会明确失败，因此故障例应从独立新配置开始。体积版独立命令使用共享驱动现有的低档。 [正式页探针](../../tools/qa-v15-audio-page.mjs)

```powershell
node --import tsx tools/qa-v15-audio-page.mjs --check
node --import tsx tools/qa-v15-audio-page.mjs --fault '<新正式包根>' main '<应用哈希前缀>'
# 体积版将 main 换成 compact，串行执行。
```

## 双版正式入口重试

两版在应用 `3dc90c9100d6` 的独立冷配置下从同一神族存档触发了一次 `audio.alert` 的 404。原画质 WAV 和压缩版 OGG 均在一次正常点击重试后取得 HTTP 200，复读字节与各自发行清单一致。两版商店均已解码 204 个采样，随后在第 3 关第 120 步实际启动狂热者音库。两版首声确认的来源相同，原画质采样 195,824 字节，体积版 13,747 字节。应用连续完成文件时的 60 秒边界由前述受控时钟用例覆盖。[完整电脑端结果](v15-desktop-20261207.md)
