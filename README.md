# Live Explainer · 临时过渡版备份（`backup/v2.2-wip`）

> **共存备份说明**：本分支仅用于备份此前在 Antigravity 中使用的两套临时过渡技能（`live-explainer-wip` 与 `live-explainer-carbon`），**与 `main` 分支的 `v2.1.1` 正式版共同存储、互不覆盖**，方便日后随时找回或对照。

## 本备份包含的两套临时技能

1. **常规临时版（`SKILL.md` / `live-explainer-wip`）**：
   - 跨学科多原语引擎（`stats` / `space` / `curves` / `stock` / `table` / `sankey` / `timeline` / `code` / `passage` / `nest` / `crowd` / `picture` + `knobs` 联动）与全套 `references/*.md`；
   - 修复 `enter: "in 某格"` 钻入纯 `stage` 时的 `z` 轴遮挡（`engine/01-core.js`）；
   - **默认极简炭黑灰黑夜模式**（`#18181A` / `#111113`），底部控制栏与总览页均带极简单色 `☀ / ☾` 日夜切换图标与 `T` 快捷键（`localStorage` 记忆偏好）。
2. **Carbon 深度构思 + Helium 极速打包版（`live-explainer-carbon/SKILL.md`）**：
   - 面向个人学习场景（重内涵、轻像素排版），零拷贝复用本分支的 `scripts/le.py` 与 `references/`；
   - 主模型禁翻源码、最多读 1~2 张参考卡一次性写出 `.lesson.json`，自动派发 `Gemini Helium (High)` 子代理做分层质检（只清 `✗` 最多修 1 轮、忽略 `·`、默认不跑 `sheet`、直接 `build --open`）。

## 如何快速找回恢复

```bash
git clone -b backup/v2.2-wip https://github.com/pixelwu/live-explainer.git ~/.gemini/antigravity/scratch/live-explainer-v22-wip
ln -sfn ~/.gemini/antigravity/scratch/live-explainer-v22-wip ~/.gemini/config/skills/live-explainer-wip
mkdir -p ~/.gemini/config/skills/live-explainer-carbon
cp ~/.gemini/antigravity/scratch/live-explainer-v22-wip/live-explainer-carbon/SKILL.md ~/.gemini/config/skills/live-explainer-carbon/SKILL.md
```

---

# Live Explainer v2

把一件事讲成一张会动的线稿：整张结构一直摆在眼前，讲到哪支亮哪支，能停下来自己拆。AI 只写一份几 KB 的剧本，画面、镜头、配音对时都由引擎完成。

先看成品。点“在线”直接看；下载下来双击也能放，不用联网：

| 课 | 长什么样 | 看 | 剧本 |
|---|---|---|---|
| 为什么越催进货，越卖不动？ | 一个圈，中间钻进去看一方的账 | [在线](https://pixelwu.github.io/live-explainer/examples/channel-stuffing.html) · [下载](examples/channel-stuffing.html) | [剧本](examples/channel-stuffing.lesson.json) |
| 同样是方框加箭头，为什么这张图走不通？ | 两张图上下摆着，一根根牵上线 | [在线](https://pixelwu.github.io/live-explainer/examples/and-or-tree.html) · [下载](examples/and-or-tree.html) | [剧本](examples/and-or-tree.lesson.json) |
| 检查结果是阳性，真得病的可能有多大？ | 一张分叉图讲到底，数字顺着线变 | [在线](https://pixelwu.github.io/live-explainer/examples/positive-test.html) · [下载](examples/positive-test.html) | [剧本](examples/positive-test.lesson.json) |
| 切菜快了一倍，怎么还是那个点开饭？ | 真在讲时间，所以用时间条 | [在线](https://pixelwu.github.io/live-explainer/examples/critical-path.html) · [下载](examples/critical-path.html) | [剧本](examples/critical-path.lesson.json) |
| 图例：线稿的四种墨色，和六台会自己算的机器（无声） | 每样演一遍 | [在线](https://pixelwu.github.io/live-explainer/examples/parts.html) · [下载](examples/parts.html) | [剧本](examples/parts.lesson.json) |

![同一件事，改前改后](预览/改前改后-同一件事.jpg)

## 怎么用

**有命令行。** 要 [uv](https://docs.astral.sh/uv/)，不要 ffmpeg。

```bash
uv run scripts/le.py check 课.lesson.json          # 只体检，马上出结果
uv run scripts/le.py build 课.lesson.json --open   # 配音，打包成一个离线 HTML
uv run scripts/le.py sheet 课.lesson.json          # 每句一格的总览图（要本机有 Chrome）
```

**自己的运行时，没有 Python。** 引擎、剧本、配音包，三段文字拼起来就是成品，照抄 [`scripts/pack.rs`](scripts/pack.rs)。

**只有聊天窗口。** 能打开附带文件的，把整个文件夹或 `le.py skill` 打出来的包给它；打不开的，把合成一本的 [`dist/SKILL-all.md`](dist/SKILL-all.md) 贴给它。它会输出一个小 HTML，引擎从 CDN 取，认的是 `v2.2.0` 这个标签。取不到引擎，就把剧本贴进 [play.html](https://pixelwu.github.io/live-explainer/play.html)。

播放时：点图上任意一样东西，通到它的和它通向的会亮起来，再点“拿掉它”，看谁跟着断。空格播放暂停，← → 换句，O 看总览，F 全屏，C 把讲到这里的内容复制下来，贴给 AI 接着问。让你动手的地方，你点着它就等着，停手六秒才往下讲。

## 里面有什么

```
SKILL.md          写课的规矩和选型表，AI 先读这一份
references/       每种画法一张参考卡，用到哪张才读哪张
ARCHITECTURE.md   为什么这样做、接口约定、落地清单
docs/             同一节课，前后三版怎么讲
engine/           引擎源码，按文件名的顺序拼起来就是 dist/
dist/             拼好的引擎，约 280 KB
scripts/          le.py 命令行，pack.rs 纯 Rust 打包
templates/        聊天窗口用的网页壳
examples/ 预览/   样课和截图
```
