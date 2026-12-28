---
name: live-explainer
description: 把一个概念、结构或道理，做成会动、会说话、能停下来动手试的网页小课。用户说“讲透这个 / 做个动态讲解 / 这个结构我看不懂 / 做个小视频解释一下”时用。你只写一份几 KB 的剧本（JSON），画面、镜头、配音对时都由引擎完成；有没有命令行都能用。
---

# 把一件事讲成一门会动的课

看的人不缺材料，缺的是“怎么会这样”被演给他看一遍。所以你的活不是整理要点，是想清楚：他现在怎么想，哪一步会错，看见什么就通了。引擎能算水怎么漏、人怎么堵、灯为什么灭；你只管让对的事，在对的那个字上发生。

写剧本之前，用到的定义、数字、因果先核对，能算的重新算一遍。用户给的材料也可能有错，它的顺序更不用照搬。

## 一、动笔前先答五个问题

答不出就还不能写，写了也是念稿。

1. **看完只记一句，是哪句？** 写进 `one`。它要能指挥他下次怎么做，不能只是一个定义。
2. **他现在怎么想？** 找那个平时管用、到这里失灵的想法。全片从它起步。
3. **哪件具体的事，能让他亲眼看见不灵？** 小到能心算，一件事用到底，中途不换例子。
4. **底下的机关是什么？** 说成“谁变多，谁就跟着变少”这种话。说不出哪个量推动哪个量，就是自己还没想通。
5. **换个没见过的场合，他怎么用？** 这是最后一幕的题。

## 二、拆幕：一幕拐一个弯，顺着他的疑问走

**讲多长？不看时间，数弯。** 弯，就是他自己跨不过去的那一步：他以为是这样，其实不是；或者一问“为什么”，没人扶一把就答不上来。有几个弯就有几幕，一幕只拐一个。每一幕动笔前，两头都试一下：

- **删掉它，他自己推得出来吗？** 推得出来，就是拖。删掉，或者并成半句话。
- **讲完它，他还会追问“为什么”“那岂不是……”吗？** 会，就是浅。往下再开一幕，别拿一句话带过去。

所以简单的事，三四幕就该收，别为了凑齐下面的表硬拉长。复杂的事，十几幕也不嫌多，但要先让整台机器完整跑一遍，他心里有个数，再一块块钻进去（`enter: "in …"`），每块讲完退出来（`back N`），看它在整体里管什么。`examples` 里三节课可以当尺子：关键路径四个弯，十五句就收；化验单五个弯；与或树十个弯，四十七句也没有一幕能删。

最容易漏的是两个弯。一个是结论刚出来，他马上**矫枉过正**：“九个都是虚惊，那不是白查了吗？”另一个是看懂了，轮到**自己动手**又不会：“中间这几样，是怎么想出来的？”

每个弯缺的东西不一样，画面要做的事也就不一样：

| 这一幕补什么 | 他心里正在问 | 画面做什么 | 写坏了是什么样 |
|---|---|---|---|
| 反常 | 咦，怎么不灵了？ | 让他熟悉的办法当面失灵 | 开头下定义、报目录 |
| 撞墙 | 我那样想，错在哪？ | 顺着旧想法认真走到底，走不通 | 一句“很多人误以为”带过 |
| 机关 | 里面到底怎么转？ | 摆出一台小机器，让它自己跑 | 方框里写上概念名 |
| 边界 | 少一个、多一点，会怎样？ | 一次只拧一个旋钮，看别处怎么跟着变 | 列“注意事项” |
| 骨架 | 这叫什么？怎么记？ | 实物当场变成抽象图，最后才给名字 | 名词先出场，再举例 |
| 换场 | 换个地方还灵吗？ | 新场景，先停下来让他猜 | 把结论复读一遍 |

六样不必都有，同一样也可以来两回。每幕的 `asks` 写他会问出口的那句话，而且要从**上一幕最后一个画面**里长出来：把各幕的 `asks` 连着念，应该像一个人在一路追问。念着像目录，就重拆。

## 三、选画面：先找动词，再找积木

别从“这个概念像什么东西”想起，先说清它是什么**关系**，再挑能演这种关系的积木：

| 关系 | 积木 |
|---|---|
| 一步接一步，颠倒就乱 | `walk` 小点走过去，箭头是它踩出来的脚印 |
| 来得比放得快，就堵；好的坏的混在一起 | `flow` 人流和闸门 |
| 几处同时在漏，少顾一处都白搭 | `tank` 桶底的口子 |
| 几样加起来算总账，这个少了那个能补 | `tank` 桶上的龙头 |
| 谁撑着谁；缺一不可，或者有一个就行 | `tree` 灯从下往上亮 |
| 谁等谁，哪一步拖住了总时间 | `lanes` 时间条 |
| 两头较劲，这头加那头翘 | `scale` 天平 |
| 越……越……，到某个地方突然变陡 | `plot` 曲线和一个会走的点 |
| 一百个里到底有几个 | `dots` 一群点 |
| 谁影响谁，中间换了人会怎样 | `link` 加几个 `icon` 小图形 |

选好了，过三关，有一关不过就换：

- **往下推，还对吗？** 比喻里能推出的结论，搬回真实的事也得成立。
- **会不会带出错的意思？** 讲“缺一不可”别用漏斗：漏斗有先后，看的人会以为要按顺序来。
- **关掉声音，还看得懂发生了什么吗？** 看不懂，说明画面只是配图。

真没有合适的积木，就用小图形加连线把那件具体的事演出来，不要退回“方框里写字”。

## 四、写台词：先写画面，再配话

每一句按这个顺序想：**谁，在动，变成了什么样** → 动作写进 `on` → 最后配一句当面会说的话，让动作正好落在那个字上。

同一件事，两种写法：

```
像 PPT  { "say": "系统面临四个方面的风险：容量、黄牛、超卖、级联故障。", "on": { "四个方面": "show a b c d" } }
像在讲  { "say": "堵了三个，只剩一个。你看水位，还在往下掉。",
          "on": { "只剩一个": "cam b.fire", "水位": "cam b.body b.fire", "往下掉": "mark b.water under" }, "hold": 1.4 }
```

前一句删掉画面也没损失，后一句非看不可。区别就在：话里有“你看”，画面真有东西在变。

- 一句十来个字到三十个字，只讲画面里的一个变化。超过四十八个字，体检会让你拆开。
- 每句至少有一个动作。想不出动作的句子，多半是废话，删掉。
- 说给耳朵听：数字写成“十万”，不写 100000；不用括号、斜杠、“首先其次”、“综上所述”。
- 名词等现象看懂了再出场，写进 `terms`，体检会帮你盯着。
- 台上的字越少越好。嘴里说了的，别再往画面上贴一遍。
- 一次只出现一样新东西。镜头走过去、把别的调暗，都比再加一样东西管用。
- 关键处停下来：让他猜用 `ask`，让他动手拆用 `try`。题目不能光靠认字或认形状答对，停下来的那几秒，灯也别照着答案，用 `"$": "focus none"` 放开。
- 讲完“必须这样”，拆一次给他看：拿掉一个，灯灭了，比说三遍“缺一不可”都牢。

## 五、剧本怎么写

```
课  { "title": "写成他会问的一句话", "one": "看完只记这一句", "terms": ["专业词"],
      "poster": "台词里的几个字",      开始页停在说完这句的画面；不写就用第一幕结尾
      "voice": 不写=自动找声音 | "gemini"=在 Gemini 画布里 | "none"=不出声，按字数走
      "theme": "paper"（默认）| "night",
      "recap": { "道理": "…", "要记住的词": ["…"], "看完就放下的例子": "…" },
      "scenes": [ 幕 ] }

幕  { "title": "六到十二个字", "asks": "他此刻心里的问句？",
      "enter": 不写=往右走到新台子 | "same" 留在原地 | "down" 往下 | "in b.fire" 钻进某样东西里 | "back 1" 回第 1 幕
      "stage": { "名字": 东西 }, "beats": [ 句 ] }

句  { "say": "…", "on": { "台词里的词": "动作" 或 ["动作", "动作"] },
      "hold": 说完多停几秒,  "key": true 总览图用这一格,
      "ask": ["选项一", "选项二"], "answer": 1,      说完停 5 秒让人选，答案从 0 数起
      "try": "b 点口子：堵上，或拔开",               说完停 9 秒让人点，正点着就一直等他；tree tank flow lanes scale 能点
      "for": 秒 }                                    改掉上面两种停多久
```

`on` 里的词必须是这句台词里原样出现的几个字。`"^"` 是一开口，`"$"` 是说完，`"然后#2"` 是第二个“然后”。

```
动作  show a b · hide a          出场、退场。没写 show 的，一开幕就在
      move a b.fire              走到某样东西上；也可以 move a 70 40、move a left
      morph a b                  a 变成 b，写着同样字的部位自己对上，哪怕换了一层
      cam a b.fire 1.3           镜头对准它们，数字是倍数；cam wide 看全台；cam follow a 跟着走
      focus t.x t.y              只照亮它们，这句说完自动放开；focus none 提前放开。一层全点名，就只亮那一层
      mark a [under | cross]     手画一个圈 | 底线 | 叉
      shake a · shake cam        抖一下
      write a 新的字             改写 text 上的字
      b.jam.leak 0.7             拧旋钮：名字.旋钮 值
后缀  in 2 用两秒做完 · after 0.5 晚半秒 · till 某词 一直做到说完那个词

东西  "一小句字"   { "icon": "person", "t": "你" }   { "is": "积木", … }
      at   不写就自动均匀排开；[横%, 竖%]，或 left right top bottom center，或 "below x"、"right of x"
      size 倍数   tint 按意思选：key 现在该看的 · flow 流动的 · bad 坏的 · ok 好的 · mute 退后的
      后一幕写同一个名字、同样的内容，就是老演员走过来，不会重画一个
      icon：person bot phone box shop server bottle tissue pot leaf flame cup coin clock doc lock bulb house cloud gear check cross question dot，也可以放一个 emoji
```

```
walk   { "is": "walk", "steps": ["买菜", "洗菜", "下锅"], "runner": "dot", "dir": "down" }     后两样可省
       旋钮 at 走到第几站，从 0 起 · word 每个箭头上写什么字 · ghost 1 先露出后面的站            部位 1 2 3
flow   { "is": "flow", "gates": { "door": { "t": "入口", "cap": 24 } }, "goods": 100, "goodsName": "一百台手机", "each": 350 }
       旋钮 rate 每秒来多少 · bad 坏的占几成 · count 1 显示门外人数（×each） · door.cap 每秒放行几个 · door.pass 过得去几成 · door.catch 坏的拦下几成
       部位 door goods crowd
tank   { "is": "tank", "t": "桶上的字", "holes": { "jam": { "t": "挤垮了", "leak": 0.7, "plugs": ["排队", "限流"] } } }
       旋钮 level 水位 0~1 · jam.leak 漏多凶 · jam.plug 用第几个塞子，0 是拔掉 · plugs 1 亮出塞子      部位 jam jam.1 water body
       换成 "taps": { "pay": { "t": "工资", "flow": 0.3 } } 就是桶上的龙头，旋钮 pay.flow 开多大
tree   { "is": "tree", "t": "吃上火锅", "all": { "pot": "有锅", "fire": { "t": "有火", "any": ["卡式炉", "电磁炉"] } } }
       all 缺一个就灭，any 有一个就亮，可以一层套一层
       旋钮 pot 0 抽掉、1 放回 · fire.1 0 抽掉第一个办法 · plain 1 画成普通方框箭头 · word 线上写字 · names 1 标出与、或 · depth 露出几层
       部位 root pot fire fire.1
lanes  { "is": "lanes", "unit": "分钟", "lanes": { "par": { "t": "一起做", "bars": { "烧水": 10, "切菜": { "n": 6, "after": [] }, "煮面": { "n": 4, "after": ["烧水", "切菜"] } } } } }
       after 是要等谁：不写就接在上一件后面，[] 是一开始就能做
       旋钮 now 时间走到几 · par.切菜 这件事改成多久 · chain 1 亮出拖住总时间的那一串          部位 par par.切菜 now
scale  { "is": "scale", "tl": "省钱", "tr": "省时间", "left": 1, "right": 1 }                旋钮、部位 left right
plot   { "is": "plot", "x": ["忙的程度", 0, 1], "y": ["排队多久", 0, 20], "curve": "x/(1-x)", "read": "忙到 {x%}，等 {y} 份" }
       旋钮 draw 1 画出来 · dot 1 放上点 · x 点走到哪；"params": { "k": 2 } 里的字母写进算式，也能拧      部位 dot
dots   { "is": "dots", "groups": { "sick": { "t": "真得病", "n": 1, "tint": "bad" }, "well": { "t": "没事", "n": 99 } } }
       旋钮 reveal 1 全部上色 · sick.show 1 只亮这一类 · split 1 分开站 · sick.on 0.15 淡掉这一类     部位 sick well
link   { "is": "link", "from": "a", "to": "b", "t": "付钱" }      旋钮 to c 当场改接 · flow 1 流起来 · word 改字
```

不用算坐标，不用排时间。压到一起的会自己让开，镜头开幕会自己走过来，写错的名字体检会告诉你“是不是 xx”。

## 六、一份完整的剧本

五幕，五个弯：反常 → 机关 → 别矫枉过正 → 换一批人，这时才给名字 → 换场。注意每个动作都挂在哪个字上，猜的题放在哪。

```json
{
  "title": "检查结果是阳性，真得病的可能有多大？",
  "one": "先问一百个人里本来有几个，再看这一个结果。",
  "terms": ["基本比率"],
  "poster": "一共十个",
  "scenes": [
    {
      "title": "十个阳性，九个虚惊",
      "asks": "机器那么准，查出阳性不就是得病了吗？",
      "stage": {
        "d": { "is": "dots", "groups": {
          "sick": { "t": "真得病", "n": 1, "tint": "bad" },
          "alarm": { "t": "虚惊一场", "n": 9, "tint": "key" },
          "well": { "t": "没事", "n": 90 } } }
      },
      "beats": [
        { "say": "一百个人来做检查。这种病少见，真得的只有一个。", "on": { "^": "show d in 2.6", "只有一个": ["d.sick.show 1 in 0.4", "cam d.sick in 2.4"] } },
        { "say": "机器很准，把他查出来了。", "on": { "查出来": "mark d.sick" } },
        { "say": "可剩下九十九个没病的，它偶尔也看走眼，冤枉了九个。", "on": { "九十九个": "cam d in 2.6", "冤枉了九个": "d.alarm.show 1 in 2" } },
        { "say": "拿到阳性的，一共十个。随便叫一个过来，真得病的可能有多大？", "on": { "一共十个": "mark d.sick d.alarm in 9", "随便叫一个": "cam d 1.2 in 4" }, "ask": ["九成", "一半", "一成"], "answer": 2 },
        { "say": "把这十个请出来看：真得病的，还是只有一个。", "on": { "请出来": ["d.split 1", "d.well.on 0.15", "cam d.sick d.alarm"], "只有一个": "mark d.sick" }, "key": true, "hold": 0.8 }
      ]
    },
    {
      "title": "错得少，架不住人多", "enter": "same",
      "asks": "机器明明很准，怎么会冤枉这么多人？",
      "beats": [
        { "say": "它是真的准。有病的，一个没漏；没病的，十个里看错不到一个。", "on": { "^": ["d.split 0", "d.well.on 1", "cam d"], "一个没漏": "mark d.sick", "没病的": "focus d.well d.alarm", "看错": "focus d.alarm" } },
        { "say": "可没病的有九十九个。错得再少，摊到这么多人头上，也凑出了九个。", "on": { "九十九个": ["focus d.well d.alarm", "cam d 1.12 in 2.4"], "摊到": "cam d in 2.4", "凑出了九个": ["focus none", "mark d.alarm"] } },
        { "say": "真病的才一个，就被这九个淹没了。", "on": { "才一个": "focus d.sick", "这九个": ["focus d.sick d.alarm", "d.split 1", "d.well.on 0.15", "cam d.sick d.alarm in 1.8"] }, "hold": 0.6 },
        { "say": "有病的，都查得出来。可查出来的，不见得有病。这是两回事。", "on": { "有病的": ["focus d.sick", "cam d.sick in 2"], "可查出来的": ["focus d.sick d.alarm", "cam d.sick d.alarm in 2"], "不见得": "mark d.alarm", "两回事": "focus none" }, "key": true, "hold": 0.6 }
      ]
    },
    {
      "title": "没白查，机会大了十倍",
      "asks": "那查出阳性，不是白查了吗？",
      "stage": {
        "r": { "is": "dots", "groups": {
          "sick": { "t": "真得病", "n": 1, "tint": "bad" },
          "again": { "t": "又被冤枉", "n": 1, "tint": "key" },
          "clear": { "t": "这回没事", "n": 8 } } }
      },
      "beats": [
        { "say": "没白查。进门的时候，一百个里才有一个；查过一遍，十个里就有一个。", "on": { "^": ["d.split 0", "d.well.on 1", "cam d in 1"], "才有一个": "mark d.sick", "查过一遍": ["d.split 1", "d.well.on 0.15", "cam d.sick d.alarm in 2.6"], "就有一个": "mark d.sick" } },
        { "say": "想更有把握，就让这十个人，换个办法再查一遍。", "on": { "这十个人": ["show r in 1.4", "cam r"], "换个办法": "cam r 1.2 in 2.4" } },
        { "say": "有病的照样查得出来。虚惊的九个，又刷掉八个。", "on": { "照样查得出来": ["r.sick.show 1", "mark r.sick"], "虚惊的": ["cam r in 1.6", "r.again.show 1", "r.split 1"], "刷掉八个": "r.clear.on 0.15" } },
        { "say": "只剩两个阳性，一个是真的。从一成，变成了一半。", "on": { "两个阳性": "cam r.sick r.again in 2.2", "一个是真的": "mark r.sick", "变成了一半": "mark r.sick r.again under" }, "key": true, "hold": 0.6 }
      ]
    },
    {
      "title": "机器没换，换一批人",
      "asks": "有没有查一次，就该当真的时候？",
      "stage": {
        "e": { "is": "dots", "groups": {
          "sick": { "t": "真得病", "n": 50, "tint": "bad" },
          "alarm": { "t": "虚惊一场", "n": 5, "tint": "key" },
          "well": { "t": "没事", "n": 45 } } }
      },
      "beats": [
        { "say": "有。还是这台机器，换一批人：都有症状，一百个里五十个真得病。", "on": { "换一批人": "show e in 2", "五十个": "e.sick.show 1 in 1.2" } },
        { "say": "没病的五十个里，它照旧冤枉将近一成，算五个。", "on": { "没病的": "cam e 1.15", "冤枉": "e.alarm.show 1", "五个": "mark e.alarm" } },
        { "say": "再把阳性请出来：这回，绝大多数都是真的。", "on": { "请出来": ["e.split 1", "e.well.on 0.15"], "绝大多数": "cam e.sick e.alarm" } },
        { "say": "机器没变，变的是来的人里，本来有几个得病。这个数，叫基本比率。", "on": { "机器没变": ["d.split 0", "r.split 0", "e.split 0", "d.well.on 1", "r.clear.on 1", "e.well.on 1"], "来的人": ["d.alarm.show 0", "r.again.show 0", "e.alarm.show 0", "cam d r e in 2.6"], "几个得病": "mark d.sick r.sick", "基本比率": "mark d r e under" }, "key": true },
        { "say": "刚才再查一遍管用，也是它在变：一百个里一个，变成了十个里一个。", "on": { "^": "cam d r in 2", "一百个里": "mark d.sick", "变成了": "cam r in 1.8", "十个里一个": "mark r.sick" } }
      ]
    },
    {
      "title": "换到商场门口",
      "asks": "不看病的时候，这个用得上吗？",
      "stage": {
        "g": { "is": "dots", "groups": {
          "thief": { "t": "真小偷", "n": 1, "tint": "bad" },
          "oops": { "t": "误响", "n": 6, "tint": "key" },
          "calm": { "t": "没响", "n": 93 } } }
      },
      "beats": [
        { "say": "商场门口走过一百个客人，警报响了七回。", "on": { "走过": "show g in 2.4", "响了七回": "mark g.thief g.oops in 12" } },
        { "say": "拦下来的这七个，多半是小偷吗？", "on": { "这七个": "cam g 1.15 in 3" }, "ask": ["多半是", "多半不是"], "answer": 1 },
        { "say": "小偷本来就没几个，响的大多是误会。", "on": { "没几个": "g.thief.show 1", "响的": ["g.oops.show 1", "g.split 1", "g.calm.on 0.15", "cam g.thief g.oops in 2.4"] }, "hold": 1.2 },
        { "say": "所以，先问一百个人里本来有几个，再看这一个结果。", "on": { "先问": ["g.split 0", "g.calm.on 1", "cam g"], "本来有几个": "mark g.thief", "这一个结果": "mark g.oops" }, "key": true, "hold": 1.4 }
      ]
    }
  ],
  "recap": {
    "道理": "一个结果可不可信，不光看机器准不准，还要看来的人里本来有几个。本来就少，再准的机器，喊出来的也多半是虚惊。",
    "要记住的词": "基本比率：检查之前，一百个里本来有几个。漏了它，就会把虚惊当真；记着它，也不会把阳性当废纸，它让机会大了十倍",
    "看完就放下的例子": "看病、商场警报"
  }
}
```

## 七、交之前过一遍

- `check` 会把各幕的 `asks` 连着打印出来。念一遍，像一个人在一路追问吗？
- 每一幕两头都试过吗：删掉它，他推不出来；讲完它，他不再追问？
- 关掉声音，还看得出发生了什么吗？
- 把例子删掉，讲解照样成立吗？成立，说明例子只是摆设，重想第二、三步。
- 最后一幕的题，没听懂的人能蒙对吗？
- 有命令行：`check` 报的 `✗` 必须清零；`·` 逐条看。“有 N 秒画面停着”最要紧，那就是 PPT 味：嘴在讲，画面在等。让镜头走，或者让动作 `in` 得更久、跟着话走完。
- 没有命令行：自己对一遍，`on` 里的词是不是都在这句台词里，名字是不是都在 `stage` 里，JSON 里的引号有没有用成中文引号。

## 八、在哪里跑

**有命令行（本地 Agent、云端任务）**

```bash
LE=~/.agents/skills/live-explainer/scripts/le.py   # 换成本技能实际所在的目录
uv run $LE check 课.lesson.json          # 只体检，马上出结果。改到没有 ✗
uv run $LE build 课.lesson.json --open   # 配音，打包成一个离线 HTML，打开
uv run $LE sheet 课.lesson.json          # 每句一格的总览图。你能看图就看一眼
```

最后一行标准输出是 JSON，给程序读。连不上配音也会出片：打开后由浏览器念，再不行就按字幕的节奏放。默认男声云扬；换声音写 `--voice edge:zh-CN-XiaoxiaoNeural`，或接别家的程序 `--voice "cmd:命令 {txt} {out}"`。后台任务加 `--strict`，体检有错就以 2 退出。

**自己的运行时，没有 Python**

`dist/live-explainer.js`、剧本、配音包，三段文字拼起来就是成品，`scripts/pack.rs` 是一份能直接抄走的 Rust 实现。

**只有聊天窗口（网页版 Gemini 等）**

原样输出下面这个文件，只换掉剧本那一段。不要自己写动画代码，也不要改引擎地址。在 Gemini 画布里，给剧本加上 `"voice": "gemini"`，会请 Gemini 现场配音；别处不用写，浏览器会自己念，念不了就按字幕的节奏放。

```html
<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>讲解</title></head>
<body><script>
const LESSON = {/* 剧本原样放在这里 */};
(function get(urls) {
  const s = document.createElement("script");
  s.src = urls[0];
  s.onload = () => LE.play(LESSON);
  s.onerror = () => urls[1] ? get(urls.slice(1)) : document.body.append("动画没取到，先看讲稿：" + LESSON.scenes.flatMap(s => s.beats.map(b => b.say || b)).join(""));
  document.head.append(s);
})([
  "https://cdn.jsdelivr.net/gh/pixelwu/live-explainer@v2.0.0/dist/live-explainer.js",
  "https://fastly.jsdelivr.net/gh/pixelwu/live-explainer@v2.0.0/dist/live-explainer.js",
  "https://pixelwu.github.io/live-explainer/dist/live-explainer.js"
]);
</script></body></html>
```

那边要是不许加载外部脚本，就只给剧本，请用户贴到 `play.html` 里放。
