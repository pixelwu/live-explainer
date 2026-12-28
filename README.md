# Live Explainer（零渲染极速动态讲解框架）

一个面向 AI Agent 与网页对话场景的**零渲染、代码驱动动态讲解框架**：绕开耗时十几分钟的视频渲染管线，用可复用的前端引擎 + 语音同步，快速生成单个离线可播的动态结构讲解 HTML。

> **当前版本（v1）状态**：工程底盘（并发本地 TTS 打包、单轨音画同步、章节进度条、SVG 基础图元）已跑通，但视觉表现与叙事体验仍偏“自动翻页 PPT”。**本项目正在进行 v2 架构重设计**，完整需求与放开重构范围见 👉 [`REDESIGN_BRIEF.md`](./REDESIGN_BRIEF.md)。

---

## 在线预览当前 v1 成品

- **HTML 成品直览（GitHub Pages）**：[看懂线稿图背后的结构：流程图 vs AND-OR 树](https://pixelwu.github.io/live-explainer/examples/and-or-tree.html)
- **仓库内离线单文件**：[`examples/and-or-tree.html`](./examples/and-or-tree.html)（约 1.6 MB，内置配音，下载后浏览器直接打开）

### v1 现状截图（供直观诊断“PPT 感”问题）

| 封面 | 第 1 幕：流程图 vs 结构图 |
|---|---|
| ![start](docs/current-screenshots/01-start-screen.png) | ![ch1](docs/current-screenshots/02-ch1-flowchart-vs-structure.png) |

| 第 3 幕：三层 AND-OR 树 | 第 4 幕：动态权重与场景切换 |
|---|---|
| ![ch3](docs/current-screenshots/03-ch3-three-layer-boxes.png) | ![ch4](docs/current-screenshots/04-ch4-dynamic-weights.png) |

---

## 目录结构

```text
live-explainer/
├── README.md                       # 项目说明与在线预览入口
├── REDESIGN_BRIEF.md               # v2 全面重设计任务书（核心设计输入）
├── SKILL.md                        # 当前 v1 的 Agent Skill 指令与编剧规范
├── scripts/
│   └── build.py                    # 并发 edge-tts 语音合成 + 本地缓存 + ffmpeg 拼接 + 单文件打包
├── framework/
│   ├── shell.html                  # 播放器 HTML 外壳模板
│   ├── tokens.css                  # 设计变量（v1 样式）
│   ├── motion.css                  # 动效与状态样式（v1 样式）
│   ├── player.css                  # 播放器布局与组件样式（v1 样式）
│   ├── player.js                   # 确定性节拍时间轴与音频同步状态机
│   └── stage-kit.js                # SVG 几何图元引擎（band / node / edge / wall / meter / note / divider）
├── examples/
│   ├── and-or-tree.lesson.json     # 样例课程剧本数据
│   └── and-or-tree.html            # 构建产出的离线单文件成品
└── docs/
    └── current-screenshots/        # v1 渲染现状关键帧截图
```

---

## 本地快速运行（v1 复现）

需要本地已安装 `uv` 与 `ffmpeg`：

```bash
# 重新打包样例并自动打开（首次合成语音约 4-8 秒，命中本地缓存后 < 1.5 秒）
uv run scripts/build.py examples/and-or-tree.lesson.json -o examples/and-or-tree.html --open

# 跳过语音合成，快速静音预览排版（< 0.1 秒）
uv run scripts/build.py examples/and-or-tree.lesson.json -o examples/and-or-tree.html --no-audio --open
```

---

## 下一步：v2 重设计方向

详见 [`REDESIGN_BRIEF.md`](./REDESIGN_BRIEF.md)，核心目标包括：
1. **彻底打破 PPT 感**：从“方框 + 箭头 + 离散淡入”升级为具备镜头语言、连续过程动画、具象物理/空间隐喻的视频级动态讲解。
2. **站在学生视角按知识维度展开**：从“照本宣科念大纲”升级为“现象困惑 → 直觉碰撞 → 具象演化 → 抽离骨架”的叙事与编剧范式。
3. **多平台原生兼容**：同一套核心架构需同时适配纯网页对话（无 Shell/无本地依赖）、本地 Agent 运行时、以及云端自动化任务环境。
4. **速度与效果平衡**：保持极低单课生成成本与高稳定性，不牺牲快节奏学习体验。
