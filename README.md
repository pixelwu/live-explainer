# Live Explainer v2

把一件事讲成一张会动的线稿：整张结构一直摆在眼前，讲到哪支亮哪支，能停下来自己拆。AI 只写一份几 KB 的剧本，画面、镜头、配音对时都由引擎完成。

先看成品。点“在线”直接看；下载下来双击也能放，不用联网：

| 课 | 长什么样 | 看 | 剧本 |
|---|---|---|---|
| 为什么越催进货，越卖不动？ | 一个圈，中间钻进去看一方的账 | [在线](https://pixelwu.github.io/live-explainer/examples/channel-stuffing.html) · [下载](examples/channel-stuffing.html) | [剧本](examples/channel-stuffing.lesson.json) |
| 同样是方框加箭头，为什么这张图走不通？ | 两张图上下摆着，一根根牵上线 | [在线](https://pixelwu.github.io/live-explainer/examples/and-or-tree.html) · [下载](examples/and-or-tree.html) | [剧本](examples/and-or-tree.lesson.json) |
| 检查结果是阳性，真得病的可能有多大？ | 一张分叉图讲到底，数字顺着线变 | [在线](https://pixelwu.github.io/live-explainer/examples/positive-test.html) · [下载](examples/positive-test.html) | [剧本](examples/positive-test.lesson.json) |
| 切菜快了一倍，怎么还是那个点开饭？ | 真在讲时间，所以用时间条 | [在线](https://pixelwu.github.io/live-explainer/examples/critical-path.html) · [下载](examples/critical-path.html) | [剧本](examples/critical-path.lesson.json) |
| 用户涨不动了，加钱投广告有用吗？ | 跨了三个领域：一张总图，每一格钻进去，各用各的画法 | [在线](https://pixelwu.github.io/live-explainer/examples/ad-or-not.html) · [下载](examples/ad-or-not.html) | [剧本](examples/ad-or-not.lesson.json) |
| 相关系数，凭什么是夹角的余弦？ | 两副面孔并排，拧一个旋钮，一起变 | [在线](https://pixelwu.github.io/live-explainer/examples/cosine.html) · [下载](examples/cosine.html) | [剧本](examples/cosine.lesson.json) |
| 我只改了 b，a 怎么也跟着变了？ | 左边代码一行行跑，右边内存里的箭头跟着挪 | [在线](https://pixelwu.github.io/live-explainer/examples/same-list.html) · [下载](examples/same-list.html) | [剧本](examples/same-list.lesson.json) |
| 按大区看没事，按渠道看也没事，那就是没事吗？ | 一张表，正负在合计里抵消掉 | [在线](https://pixelwu.github.io/live-explainer/examples/net-zero.html) · [下载](examples/net-zero.html) | [剧本](examples/net-zero.lesson.json) |
| 图例：线稿的四种墨色，和几台会自己算的机器（无声） | 每样演一遍 | [在线](https://pixelwu.github.io/live-explainer/examples/parts.html) · [下载](examples/parts.html) | [剧本](examples/parts.lesson.json) |
| 图例：每一种画法，各演一遍（无声） | 三十幕：分布、向量、连表、内存、图层、曲线、年表、长难句…… | [在线](https://pixelwu.github.io/live-explainer/examples/forms.html) · [下载](examples/forms.html) | [剧本](examples/forms.lesson.json) |

![同一件事，改前改后](预览/改前改后-同一件事.jpg)

## 怎么用

**装成技能。** 两套都装，后一套只是个链接，用的还是前一套的引擎和参考卡。已经有同名文件夹的，先挪开：

```bash
git clone https://github.com/pixelwu/live-explainer ~/.agents/skills/live-explainer
ln -s ~/.agents/skills/live-explainer/carbon ~/.agents/skills/live-explainer-carbon
```

- **live-explainer**，常规版：要给别人看、画面要讲究，用它。
- **live-explainer-carbon**，快速版：自己学东西用。主模型只负责想通和写剧本，体检打包交给便宜的子模型，画面大处看得懂就行。

**有命令行。** 要 [uv](https://docs.astral.sh/uv/)，不要 ffmpeg。

```bash
uv run scripts/le.py check 课.lesson.json          # 只体检，马上出结果
uv run scripts/le.py build 课.lesson.json --open   # 配音，打包成一个离线 HTML
uv run scripts/le.py sheet 课.lesson.json          # 每句一格的总览图（要本机有 Chrome）
```

**自己的运行时，没有 Python。** 引擎、剧本、配音包，三段文字拼起来就是成品，照抄 [`scripts/pack.rs`](scripts/pack.rs)。

**只有聊天窗口。** 能打开附带文件的，把整个文件夹或 `le.py skill` 打出来的包给它；打不开的，把合成一本的 [`dist/SKILL-all.md`](dist/SKILL-all.md) 贴给它。它会输出一个小 HTML，引擎从 CDN 取，认的是 `v2.2.0` 这个标签。取不到引擎，就把剧本贴进 [play.html](https://pixelwu.github.io/live-explainer/play.html)。

播放时：点图上任意一样东西，通到它的和它通向的会亮起来，再点“拿掉它”，看谁跟着断。讲到要你猜、要你动手的地方，片子真的停下来等，不倒计时：选了，或者点“继续”，才往下讲。空格播放暂停，← → 换句，O 看总览，F 全屏，N 或 T 换白天黑夜，C 把讲到这里的内容复制下来，贴给 AI 接着问。

## 里面有什么

```
SKILL.md          写课的规矩和选型表，AI 先读这一份
references/       每种画法一张参考卡，用到哪张才读哪张
carbon/           快速版的说明书，只有这一个文件
ARCHITECTURE.md   为什么这样做、接口约定、落地清单
docs/             同一节课，前后三版怎么讲
engine/           引擎源码，带注释；按文件名的顺序拼起来，去掉注释，就是 dist/
dist/             拼好的引擎，约 770 KB，网上传的时候压到约 270 KB
tests/            改完引擎跑一遍：bash tests/all.sh，要 Node；播放器那组还要 Chrome，没有就跳过
scripts/          le.py 命令行，pack.rs 纯 Rust 打包
templates/        聊天窗口用的网页壳
examples/ 预览/   样课和截图
```

早先在 Antigravity 里用的过渡版，留在 [`backup/v2.2-wip`](https://github.com/pixelwu/live-explainer/tree/backup/v2.2-wip) 分支。里面的炭黑夜间配色和 T 键切换，已经并进这一版。
