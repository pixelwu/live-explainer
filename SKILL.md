---
name: live-explainer
description: 零渲染极速动态讲解框架。用固定极简影院外壳 + 节拍驱动 SVG 结构演化 + 并发本地 edge-tts 自然配音，把复杂概念/线稿/架构打包成单个 ~1MB 离线 HTML 播放器（章节融入底部进度条，支持拖拽同步、一图总览与上下文追问）。用户要求“做动态讲解 / 讲透这个结构 / 做个低成本讲解视频 / 语音动图拆解”时触发。
---

# Live Explainer（零渲染动态结构讲解）

把复杂概念做成**不用等待渲染、音画毫秒级对齐、审美固定一致**的单文件离线动态讲解（`~1 MB` 独立 HTML）。

**核心分工**：
- 固定框架在 `~/.agents/skills/live-explainer/framework/`（布局、美学、动效、播放器、绘图积木全部冻结复用，**禁止重写**）；
- 每次讲解新主题，AI 只写一份极轻的 `*.lesson.json`（口语讲稿 + SVG 积木布局 + 节拍状态），然后运行 `build.py` 并发合成自然语音并打包成单文件 HTML 打开。

---

## 一、内容与教学铁律（比代码更重要）

1. **拒绝会动的 PPT**：画面演的是**关系、流转、撞墙与变形**，不是念标题+三行要点卡片。严禁第 1 拍一次性铺满 10+ 个方框——按“先抛单点钩子 → 逐步长出结构 → 聚光灯指向当前主角”的节奏递进。
2. **站在学生视角做单点聚焦**：
   - 每拍只让 **1 个主角**（或收口时的 1 个锁定层级）用 `accent` 反白高亮；不要同时把满屏方框都反白。
   - 善用 `focus`（未写 `focus` 且在已有内容上 `show` 新元素时，引擎会自动聚光新出现的内容；若要全景亮起可显式写 `"focus": []`），不相关的 `band` 容器会自动柔化退让。
3. **旧直觉搭钩 → 撞墙 → 转移**：如果用户有直觉误区（例如“这像不像线性规划？”），先顺着旧比喻画出来，用 `wall` / `strike` 演清楚它在哪一步断掉，再过渡到准确结构。注意不要把 `wall` 压在带文字 `label` 的 `edge` 上（撞墙拍用无字连线，解开后 `hide` 墙体再 `show` 带字连线）。
4. **口语化短句（决定 50% 声音自然度）**：
   - 每个 `beat.say` 控制在 **18–45 个汉字**（朗读约 3–7 秒），一次只推演画面里的 1 个变化。
   - 写当面指着白板聊天的话（如“你看啊，走到这儿直接卡死了”），**绝不出现括号补充、斜杠堆砌、Markdown 编号或书面公文腔**。
5. **节制克制**：全片控制在 **4–6 幕，总时长 80–150 秒**；配色和视觉层次全部交给框架的黑灰白设计体系，绝不在 `rawSvg` 里乱塞高饱和花哨色块。

---

## 二、怎么写 `*.lesson.json`

画布安全坐标系固定为 **`960 × 480`**（总览图 `overview` 为 **`960 × 440`**）。留出四周安全边距（`x: 32..928`，`y: 16..464`）。

**字号与安全尺寸参考**（StageKit 默认大字号高可读排版）：
- `node` 主标题 `19px`、副标题 `14.5px`（左右各留 `20px` 内边距）：单行节点 `h ≈ 56`，主+副两行节点 `h ≈ 80`；按汉字每字 `19px` + `44px` 留白估算节点宽 `w`，避免标题被迫折行。
- `note`：`lg = 26px`、`md = 17px`、`sm = 14px`；`band` 标题 `15px` / 右标签 `13px`（保持简短，避免与垂直穿入的连线重叠）。
- `wall` 竖墙标签自动浮在墙体上方 `y - len/2 - 20`，不会压住被截断的横线；安排坐标时确保其上方留出约 `28px` 空隙。

### 顶层结构

```json
{
  "title": "主题短标题",
  "subtitle": "一句话副标题",
  "voice": {
    "provider": "edge-tts",
    "name": "zh-CN-XiaoxiaoNeural",
    "rate": "+8%"
  },
  "overview": {
    "caption": "一图总览副标题",
    "elements": [ /* 与单幕相同的 StageKit 原语，默认全部可见 */ ],
    "takeaways": ["核心结论 1", "核心结论 2"]
  },
  "chapters": [
    {
      "id": "ch1",
      "title": "简短幕名（显示在进度条章节提示里，6-12字）",
      "elements": [ /* 本幕所有 StageKit 原语 */ ],
      "switches": [ /* 可选：仅当本幕确有对比场景/开关时才填 */ ],
      "beats": [ /* 逐句旁白与对应画面节拍状态 */ ]
    }
  ]
}
```

### StageKit 绘图积木（`elements` 数组）

所有元素必含 `id` 与 `type`。凡被任一 `beat.show` 提到的元素默认初始隐藏，其余默认初始可见（也可用 `initial: "hidden" | "visible"` 显式指定）。

| `type` | 用途 | 关键字段 |
|---|---|---|
| `band` | 层级带/系统边界容器 | `x, y, w, h, label?, tag?, rx?` |
| `node` | 自动防溢出结构节点 | `x, y, w?, h?, center?, label, sub?, badge?, allowBadge?, shape? ("rect"\|"pill"\|"dashed"), variant? ("default"\|"strong"\|"muted")` |
| `edge` | 自动吸附节点边缘的连线 | `from, to`（元素 id 或 `[x,y]`）, `fromSide?, toSide?`（`top\|bottom\|left\|right`）, `route? ("straight"\|"elbow"\|"curve")`, `style? ("solid"\|"dashed")`, `arrow? (bool)`, `label?, bend?, flowDur?` |
| `wall` | 撞墙/逻辑断裂标记 | `x, y, len?, orient? ("v"\|"h"), label?` |
| `meter` | 动态权重条（支持平滑动画） | `x, y, w, label, value (0-100), valueText?` |
| `note` | 无框轻量标注文字 | `x, y, text, align? ("start"\|"middle"\|"end"), size? ("sm"\|"md"\|"lg"), maxWidth?` |
| `divider` | 左右/上下对比分隔线 | `x1, y1, x2, y2, label?` |
| `rawSvg` | 特殊隐喻逃生舱口 | `svg`（仅写克制单色矢量片段，颜色用 CSS 变量） |

### 节拍控制（`beats` 数组）

引擎按 `0..当前beat` 确定性折叠状态，任意拖拽进度条 100% 精准对齐：

- `say`（必填）：本句口语旁白（喂给 TTS 合成并自动决定真实时长）。
- `subtitle`（可选）：底部显示的精简字幕，省略则直接显示 `say`。
- `show` / `hide`：累计显隐的元素 `id` 列表。
- `focus`：仅在当前句生效的聚光灯——填入的 `id` 保持全亮，画面中其他已显示节点柔和退暗。
- `accent`：仅在当前句生效的高对比反白高亮（用于点出当前主角）。
- `strike` / `unstrike`：累计给节点打斜线删除态（用于戳破旧直觉）。
- `flow`：仅在当前句生效的连线流动粒子（填 `edge` 的 `id`）。
- `update`：累计修改动态属性，例如 `{"m1": {"value": 45, "valueText": "45%"}, "n1": {"badge": "主瓶颈"}}`。
- `pauseAfter` / `question`（可选，慎用）：仅在全片最核心的 1 处认知反转需要用户停下来想时设为 `true`。

---

## 三、一键构建与预览

脚本内置 PEP 723 依赖头，直接用 `uv run` 执行（首次以外均命中本地 SHA-256 音频缓存，纯改画面 0.4 秒重编）：

```bash
uv run ~/.agents/skills/live-explainer/scripts/build.py <lesson.json> -o <output.html> --open
```

常用参数：
- `--voice zh-CN-YunxiNeural`：临时切换男声（默认女声 `zh-CN-XiaoxiaoNeural`）
- `--rate +10%`：微调语速（默认 `+8%`）
- `--no-audio`：跳过配音，0.05 秒出静音预览（适合纯调版面与坐标）
- `--open`：构建完成后自动在 macOS 默认浏览器打开

调试直达链接：打开生成的 HTML 后支持 URL 锚点 `#t=<秒数>`（直达指定时间点）与 `#overview`（直接展开一图总览）。

---

## 四、视觉框架维护边界

- 视觉设计文件集中在 `framework/tokens.css`、`framework/motion.css`、`framework/player.css`、`framework/shell.html`。
- 除非用户明确要求调整整套框架美学，日常制作新讲解时**严禁修改 `framework/` 与 `scripts/build.py`**，只创建新的 `*.lesson.json` 并执行构建命令。
