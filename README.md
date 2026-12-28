# Live Explainer v2

把一个概念讲成一节会动、会说话、能停下来动手试的网页小课。AI 只写一份几 KB 的剧本，画面、镜头、配音对时都由引擎完成。

先看成品，双击就能放，不用联网：

| 课 | 拐几个弯 | 打开 | 剧本 |
|---|---|---|---|
| 同样是方框加箭头，为什么这张图走不通？ | 10 幕 47 句 | [`and-or-tree.html`](examples/and-or-tree.html) | [剧本](examples/and-or-tree.lesson.json) |
| 检查结果是阳性，真得病的可能有多大？ | 5 幕 22 句 | [`positive-test.html`](examples/positive-test.html) | [剧本](examples/positive-test.lesson.json) |
| 切菜快了一倍，怎么还是那个点开饭？ | 4 幕 15 句 | [`critical-path.html`](examples/critical-path.html) | [剧本](examples/critical-path.lesson.json) |
| 积木图鉴：十一台可调的小机器（无声） | 10 幕 17 句 | [`parts.html`](examples/parts.html) | [剧本](examples/parts.lesson.json) |

![v1 和 v2 讲同一件事](预览/v1和v2-同一件事.jpg)

## 怎么用

**有命令行。** 要 [uv](https://docs.astral.sh/uv/)，不要 ffmpeg。

```bash
uv run scripts/le.py check 课.lesson.json          # 只体检，马上出结果
uv run scripts/le.py build 课.lesson.json --open   # 配音，打包成一个离线 HTML
uv run scripts/le.py sheet 课.lesson.json          # 每句一格的总览图（要本机有 Chrome）
```

**自己的运行时，没有 Python。** 引擎、剧本、配音包，三段文字拼起来就是成品，照抄 [`scripts/pack.rs`](scripts/pack.rs)。

**只有聊天窗口。** 把 [`SKILL.md`](SKILL.md) 贴给它，它会输出一个小 HTML，引擎从 CDN 取。这条路要等仓库打了 `v2.0.0` 标签才通。取不到引擎，就把剧本贴进 [`play.html`](play.html)。

播放时：空格播放暂停，← → 换句，O 看总览，F 全屏，C 把讲到这里的内容复制下来，贴给 AI 接着问。让你动手的地方，你点着它就等着，停手六秒才往下讲。

## 里面有什么

```
SKILL.md          写课的规矩和剧本写法，给 AI 看的只有这一份
ARCHITECTURE.md   为什么这样拆、接口约定、落地清单
docs/             同一节课，v1 和 v2 怎么讲，逐幕对照
engine/           引擎源码，七个文件，按顺序拼起来就是 dist/
dist/             拼好的引擎，约 200 KB
scripts/          le.py 命令行，pack.rs 纯 Rust 打包
templates/        聊天窗口用的网页壳
examples/ 预览/   样课和截图
```
