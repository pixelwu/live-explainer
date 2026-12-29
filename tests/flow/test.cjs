/* 曲线、分流、年表的测试：node test-flow.cjs（加 -v 列出每一条）
 * 现拼 engine/*.js，不写 dist。能算的数都拿手算的结果对，算法写在旁边 */
const fs = require("fs"),
  vm = require("vm"),
  R = require("path").join(__dirname, "../..", "") + "/";
vm.runInThisContext(fs.readdirSync(R + "engine").filter(f => /^\d.*\.js$/.test(f)).sort().map(f => fs.readFileSync(R + "engine/" + f, "utf8")).join("\n"));
let ok = 0,
  bad = 0;
const T = (n, c, x = "") => {
  c ? ok++ : bad++;
  if (!c || process.argv[2] === "-v") console.log(`${c ? "通过" : "失败"} ${n} ${c ? "" : x}`);
};
const near = (a, b, e = 0.006) => Math.abs(a - b) <= e;
const go = (stage, beats = ["看看这张图"], more) => LE.compile(Object.assign({ title: "测", one: "一", scenes: [Object.assign({ title: "甲", asks: "怎么？", stage: { 图: stage }, beats }, more)] }));
const errs = f => f.issues.filter(i => i.lv === "error").map(i => i.msg);
const read = (f, t = f.total, n = "图") => ((o = f.objs.get(n)) => o.part.reads(o, t))();
/* 假画布：每 0.1 秒画一帧，凡是传进来的数有一个不是正常的数，就记下来 */
const sweep = f => {
  const wrong = new Set(),
    ctx = new Proxy({}, {
      get: (o, k) => (k in o ? o[k] : (...a) => {
        if (a.some(v => typeof v === "number" && !isFinite(v))) wrong.add(String(k));
        return k === "measureText" ? { width: 10 * String(a[0]).length } : { addColorStop() {} };
      }),
      set: (o, k, v) => ((o[k] = v), true),
    }),
    q = new LE.Pen(ctx, LE.themes.paper);
  for (let t = 0; t < f.total; t += 0.1) for (const o of f.order) if (o.tr.appear.at(t) > 0) o.part.draw(q, o, t, o.tr.appear.at(t), { film: f, t, lit: () => 1 });
  return [...wrong];
};

/* ═════ curves ═════ */
const market = x => Object.assign({
  is: "curves", x: ["数量", 0, 10], y: ["价格", 0, 10],
  lines: { 想买的: "9 - 0.8*x", 想卖的: "1 + 0.8*x", 加税后想卖的: "想卖的 + 税" },
  params: { 税: 0 },
  cross: { 原来: ["想买的", "想卖的"], 加税后: ["想买的", "加税后想卖的"] },
  levels: { 卖家到手: "加税后 - 税" },
  fill: { 便宜: { under: "想买的", above: "加税后", to: "加税后" }, 没了的: { under: "想买的", above: "想卖的", from: "加税后", to: "原来" } },
  gap: { 每杯的税: ["卖家到手", "加税后"] },
}, x);
{
  const f = go(market(), [{ say: "想买的和想卖的" }, { say: "收两块钱税", on: { 收两块: "图.税 2" }, hold: 2 }, { say: "收四块钱税", on: { 收四块: "图.税 4" }, hold: 2 }]),
    [a, b, c] = f.beats.map(b => read(f, b.t2 - 0.2)); // 下一句的动作会早动一点点，往回让一让
  T("供需交在 (5, 5)：9-0.8x = 1+0.8x", near(a.原来数量, 5) && near(a.原来价格, 5), JSON.stringify(a));
  T("税是零：买的人占 ½×5×4 = 10，没有白白没了的", near(a.便宜, 10) && near(a.没了的, 0));
  T("税 2：数量 (8-2)/1.6 = 3.75，价格 6，卖家到手 4", near(b.加税后数量, 3.75) && near(b.加税后价格, 6) && near(b.卖家到手, 4) && near(b.每杯的税, 2), JSON.stringify(b));
  T("税 2：便宜剩 ½×3.75×3 = 5.625，没了 ½×2×1.25 = 1.25", near(b.便宜, 5.625) && near(b.没了的, 1.25));
  T("税 4：没了的是 ½×4×2.5 = 5，税翻倍它变四倍", near(c.没了的, 5) && near(c.没了的 / b.没了的, 4, 0.01));
  T("好剧本没有错", !errs(f).length, errs(f).join());
  T("半路上每一帧都画得出来", !sweep(f).length, sweep(f).join());
  const o = f.objs.get("图");
  T("说到线的名字就亮", LE.hot(o, f.beats[0].t1, "想买的").u > 0.9 && LE.hot(o, f.beats[1].t1, "想买的").u < 0.05);
  T("拧税，靠它算的那条线亮", LE.hot(o, f.beats[1].t1, "加税后想卖的").u > 0.9);
  T("每个能点名的部位都有盒子，写错的没有", ["想买的", "原来", "卖家到手", "没了的", "每杯的税"].every(k => o.part.box(o, k, 0)) && !o.part.box(o, "没有的", 0));
}
{
  const one = (lines, x) => read(go(Object.assign({ is: "curves", x: ["横", 0, 10], y: ["竖", -20, 20], lines }, x)));
  T("负号在平方外头：-(x-3)^2+7 最高在 (3, 7)", (r => near(r.顶横, 3) && near(r.顶竖, 7))(one({ 甲: "-(x-3)^2 + 7" }, { points: { 顶: "甲@max" } })));
  T("exp(-(x-5)^2) 是一个鼓包，两头接近零", (r => near(r.差, 1))(one({ 甲: "exp(-(x-5)^2)" }, { gap: { 差: ["甲@0", "甲@max"] } })));
  T("能垒：折点从 50 爬到 110，要翻 60", near(one({ 甲: [[0, 50], [4.5, 110], [10, 20]] }, { y: ["能", 0, 120], gap: { 坎: ["甲@0", "甲@max"] } }).坎, 60));
  T("积分：sin 从 0 到 π 的面积是 2", near(one({ 甲: "sin(x)" }, { fill: { 块: { under: "甲", above: 0, from: 0, to: 3.14159265 } } }).块, 2, 0.001));
  T("两条线相交两次：x²/4 = x → 0 和 4 之外，再加一条 x+... 写成 (x-3)^2 = 4 → 1 和 5", (r => near(r.平横, 1) && near(r.平2横, 5))(one({ 甲: "(x-3)^2", 乙: "4" }, { cross: { 平: ["甲", "乙"] } })));
  T("1/(x-5) 从负无穷跳到正无穷，不算和零相交", errs(go({ is: "curves", x: ["横", 0, 10], y: ["竖", -5, 5], lines: { 甲: "1/(x-5.013)", 乙: "0" }, cross: ["甲", "乙"] })).some(m => /没有交点/.test(m)));
  const w = go({ is: "curves", x: ["时间", 0, 3], y: ["高", -2.4, 2.4], lines: { 甲: "sin(2*pi*x)", 乙: "sin(2*pi*x + 错开*pi/180)", 合: { sum: ["甲", "乙"] } }, params: { 错开: 0 }, scan: 0.25 }, [{ say: "同时推" }, { say: "正好反过来", on: { 正好: "图.错开 180" }, hold: 2 }]);
  T("两列波：同相加倍到 2，反相抵消到 0", near(read(w, w.beats[0].t1).合, 2) && near(read(w).合, 0) && !sweep(w).length);
  const d = go({ is: "curves", x: ["横", 0, 5], y: ["竖", 0, 9], lines: { 甲: [[0, 1], [2, 5], [5, 8]] } }),
    L = d.objs.get("图").g.lines[0],
    ys = Array.from({ length: 101 }, (_, i) => L.f({}, i / 20));
  T("折点连线：过每个点，一路往上就不会往回拐", [[0, 1], [2, 5], [5, 8]].every(([x, y]) => near(L.f({}, x), y, 1e-9)) && ys.every((y, i) => !i || y >= ys[i - 1] - 1e-9));
  const x = go({ is: "curves", x: ["忙", 0, 1], y: ["等", 0, 20], lines: { 等多久: "x/(1-x)" }, read: "忙到 {x%}，等 {y}" }, [{ say: "忙到八成", on: { 八成: "图.x 0.8" }, hold: 2 }]);
  T("一条线、点走在上面：x=0.8 时 0.8/0.2 = 4；冲出图外也不出怪数", near(read(x).等多久, 4) && !sweep(x).length && !errs(x).length, errs(x).join());
}
{
  const says = (x, re) => (m => [m.some(x => re.test(x)), m.join(" / ")])(errs(go(market(x))));
  for (const [n, x, re] of [
    ["名字写错：列出能用的", { lines: { 想买的: "9 - 0.8*x", 想卖的: "想买 + 1" }, cross: null, fill: null, gap: null, levels: null }, /“想买”引擎不认识.*想买的/],
    ["乘号省了：说怎么改", { lines: { 想买的: "9 - 2x", 想卖的: "x", 加税后想卖的: "x+税" } }, /2x 要写成 2\*x/],
    ["上下写反", { fill: { 便宜: { under: 5, above: "想买的", to: "原来" } } }, /写反/],
    ["绕圈", { lines: { 想买的: "想卖的", 想卖的: "想买的", 加税后想卖的: "1+税" } }, /绕了一圈/],
    ["没有交点", { cross: { 原来: ["想买的", 20], 加税后: ["想买的", "加税后想卖的"] } }, /没有交点/],
    ["整条在图外", { y: ["价格", 100, 200] }, /都在图外面/],
    ["缺轴名", { x: [0, 10] }, /没写它量的是什么/],
    ["不认识的字段", { curves: {} }, /没有 curves 这个字段/],
    ["名字用了两次", { levels: { 想买的: 3 } }, /用了两次/],
  ]) ((r => T("报错：" + n, r[0], r[1]))(says(x, re)));
  T("params 没用上：提醒", go(market({ params: { 税: 0, 没用: 1 } })).issues.some(i => /没用.*哪条算式都没用上/.test(i.msg)));
}

/* ═════ sankey ═════ */
const shop = x => Object.assign({ is: "sankey", unit: "万", flows: ["营收 -> 成本 : 60", "营收 -> 毛利 : 40", "毛利 -> 工资 : 18", "毛利 -> 房租 : 10", "毛利 -> 净利 : 12"], rest: ["毛利", "净利"] }, x);
{
  const f = go(shop(), [{ say: "先看往哪流", on: { 往哪流: "图.run 1" }, hold: 2 }, { say: "房租涨到二十", on: { 涨到: "图.毛利>房租 20" }, hold: 2 }, { say: "营收涨到一百二", on: { 涨到: "图.营收 120" }, hold: 2 }, { say: "房租涨到五十", on: { 涨到: "图.毛利 -> 房租 50" }, hold: 2 }]),
    r = f.beats.map(b => read(f, b.t2 - 0.2));
  T("加总：营收 60+40 = 100，净利 12", near(r[0].营收, 100) && near(r[0].净利, 12), JSON.stringify(r[0]));
  T("房租多十万，净利少十万，别的不动", near(r[1].净利, 2) && near(r[1].工资, 18) && near(r[1].营收, 100) && near(r[1].毛利, 40));
  T("营收多二十万，成本照旧，全落到净利：2+20 = 22", near(r[2].成本, 60) && near(r[2].毛利, 60) && near(r[2].净利, 22));
  T("房租五十：60-18-50 = -8，亏了也算得出", near(r[3].净利, -8), JSON.stringify(r[3]));
  T("每一帧都画得出来，好剧本没有错", !sweep(f).length && !errs(f).length, sweep(f).concat(errs(f)).join());
  T("写了 run 1，开头先停在零", f.objs.get("图").tr.run.at(f.beats[0].t0 - 0.5) === 0);
  const o = f.objs.get("图"),
    G = o.part.lay(o, n => o.tr[n].at(0)),
    P = o.g.all.map(n => G.P.get(n));
  T("每列的站上下不压、不出图", o.g.at.every(L => L.every((n, i) => (p => p.y > -o.g.h / 2 && p.y + p.h < o.g.h / 2 && (!i || G.P.get(L[i - 1]).y + G.P.get(L[i - 1]).h < p.y))(G.P.get(n)))));
  T("宽窄按数来：成本和毛利的高是 60 比 40", near(P[1].h / P[2].h, 1.5, 0.001));
}
{
  const e = x => errs(go(shop(x)));
  T("多分出去：说差多少、在哪", e({ flows: ["营收 -> 毛利 : 40", "毛利 -> 工资 : 18", "毛利 -> 净利 : 27"], rest: null }).some(m => /“毛利”进来 40，出去 45：多出来 5/.test(m)));
  T("少分了：说差多少、怎么补", e({ flows: ["营收 -> 毛利 : 40", "毛利 -> 工资 : 18", "毛利 -> 净利 : 12"], rest: null }).some(m => /“毛利”进来 40，只出去 30：还差 10.*loss/.test(m)));
  T("绕圈：报错", e({ flows: ["甲 -> 乙 : 1", "乙 -> 甲 : 1"], rest: null }).some(m => /绕回去/.test(m)));
  T("写法不对：给出对的写法", e({ flows: ["营收 60"], rest: null }).some(m => /看不懂.*->/.test(m)));
  T("rest 指错：报错", e({ rest: "利润" }).some(m => /没有哪一支流到它/.test(m)));
  const l = go({ is: "sankey", total: 1000, loss: "走了", flows: ["进店 -> 看了 : 400", "看了 -> 下单 : 30"] });
  T("漏斗：漏掉的 600 + 370 = 970，自己补上", near(read(l).走了, 970) && near(read(l).下单, 30) && !errs(l).length, JSON.stringify(read(l)) + errs(l));
  const p = go({ is: "sankey", total: 10000, loss: "用掉的", flows: ["草 -> 兔子 : 10%", "兔子 -> 狐狸 : 10%"] }, [{ say: "草多一倍", on: { 多一倍: "图.草 20000" }, hold: 2 }]);
  T("百分数往下传：两万斤草 → 两千 → 两百", near(read(p).兔子, 2000) && near(read(p).狐狸, 200) && !sweep(p).length);
  const k = go({ is: "sankey", flows: ["总 -> 甲 : 50", "总 -> 乙 : 30", "总 -> 丙 : 20"] }, [{ say: "甲变成七十五", on: { 变成: "图.总>甲 75" }, hold: 2 }]);
  const u = go({ is: "sankey", flows: ["总 -> 甲 : 50", "总 -> 乙 : 30", "总 -> 丙 : 20"], rest: ["乙"] }, [{ say: "甲变成七十", on: { 变成: "图.甲 70" }, hold: 2 }]);
  T("只有一支流进它：写它的名字也能改", near(read(u).甲, 70) && !errs(u).length, JSON.stringify(read(u)) + errs(u));
  T("没写 rest：剩下的 25 按 30 比 20 分，是 15 和 10", near(read(k).乙, 15) && near(read(k).丙, 10) && k.issues.some(i => /没写 rest/.test(i.msg)));
}

/* ═════ timeline ═════ */
const years = x => Object.assign({ is: "timeline", from: 1750, to: 1900, tracks: { 技术: { 1769: "蒸汽机改良", 1825: "第一条铁路", 1831: "电磁感应" }, 工厂: { 1771: "水力棉纺厂", 1785: "动力织布机" }, 社会: { 1811: "砸机器", 1833: "工厂法", 1851: "城里人过半" } }, spans: { 社会: { 第一次工业革命: [1760, 1840] } }, links: ["蒸汽机改良 -> 第一条铁路 : 有了动力", "动力织布机 -> 砸机器 : 抢了饭碗"] }, x);
{
  const f = go(years(), [{ say: "先看蒸汽机改良", on: { 蒸汽机: "图.now 1769" }, hold: 2 }, { say: "再往后，砸机器", on: { 再往后: ["图.now 1811", "show 图.动力织布机>砸机器"] }, hold: 2 }]),
    o = f.objs.get("图"),
    g = o.g;
  T("好剧本没有错，每一帧都画得出来", !errs(f).length && !sweep(f).length, errs(f).concat(sweep(f)).join());
  T("用了 now 就从头走起，走到 1811", o.tr.now.at(0) === 1750 && read(f).年份 === 1811);
  T("箭头写了 show，之前先藏着", o.tr["动力织布机>砸机器.on"].at(0) === 0 && o.tr["动力织布机>砸机器.on"].at(f.total) === 1);
  T("同一边的名字不压着，也不出图", g.T.every(K => [true, false].every(up => K.L.filter(e => e.up === up).sort((a, b) => a.lx - b.lx).every((e, i, L) => e.lx + e.w / 2 <= g.w / 2 && (!i || e.lx - e.w / 2 >= L[i - 1].lx + L[i - 1].w / 2)))));
  T("没折断：一百年到处一样宽", near(g.X(1850) - g.X(1800), g.X(1800) - g.X(1750), 1e-6));
  const b = go(years({ from: -1500, to: 2000, breaks: [1000], tracks: { 甲: { "-1300": "甲骨文", 105: "造纸" }, 乙: { 1040: "活字", 1969: "阿帕网" } }, spans: null, links: ["甲骨文 -> 造纸"] })).objs.get("图").g,
    xs = Array.from({ length: 351 }, (_, i) => b.X(-1500 + i * 10));
  T("折断：位置一直往右，中间不跳；两段的刻度不一样", xs.every((x, i) => !i || (x > xs[i - 1] && x - xs[i - 1] < 20)) && b.seg.length === 2 && b.seg[0].step !== b.seg[1].step);
  T("公元前写成公元前", b.E.find(e => e.name === "甲骨文").when === "公元前1300");
}
for (const [n, x, re] of [
  ["果在因前头", { links: ["砸机器 -> 蒸汽机改良"] }, /还早，果不能在因前头/],
  ["名字对不上：猜一个", { links: ["蒸汽机 -> 砸机器"] }, /“蒸汽机”不在图上，是不是“蒸汽机改良”/],
  ["年份不是数", { tracks: { 技术: { 十九世纪: "铁路" }, 工厂: { 1771: "厂" } }, links: null, spans: null }, /年份写错了/],
  ["年份在外面", { from: 1800 }, /外面去了/],
  ["没有这条轨", { spans: { 政治: { 战争: [1800, 1810] } } }, /不是一条轨/],
  ["折断的年份不对", { breaks: [2000] }, /不在 1750 和 1900 中间/],
]) ((m => T("报错：" + n, m.some(x => re.test(x)), m.join(" / ")))(errs(go(years(x)))));

/* ═════ 和别的图接起来 ═════ */
{
  const f = LE.compile({ title: "测", one: "一", scenes: [{ title: "甲", asks: "怎么？",
    sketch: { rows: ["市场 税款 医院"], nodes: { 市场: { is: "curves", x: ["数量", 0, 10], y: ["价格", 0, 10], lines: { 想买的: "9 - 0.8*x", 想卖的: "1 + 0.8*x + 税" }, params: { 税: 2 }, cross: { 成交: ["想买的", "想卖的"] }, fill: { 税收: { under: "成交", above: "成交 - 税", to: "成交" } } }, 税款: { is: "sankey", flows: ["收上来 -> 修路 : 80%", "收上来 -> 看病 : 20%"] }, 医院: {} }, lines: ["市场.税收 -> 税款.收上来 : 交上去", "税款.看病 -> 医院 : 拨款"] },
    knobs: { 收多少税: { from: 0, to: 8, at: 2, drives: { "市场.税": "x" } } }, feeds: { "税款.收上来": "市场.税收" },
    beats: [{ say: "先看成交" }, { say: "税收到四块，医院也多了", on: { 四块: "收多少税 4" }, hold: 2 }] }] });
  const [a, b] = f.beats.map(b => read(f, b.t2 - 0.2, "税款"));
  T("税收传给分流：2×3.75 = 7.5，再到 4×2.5 = 10，看病分两成", near(a.收上来, 7.5) && near(b.收上来, 10) && near(b.看病, 2), JSON.stringify([a, b]) + errs(f));
  T("接起来没有错，每一帧都画得出来", !errs(f).length && !sweep({ total: f.total, order: f.order.filter(o => ["curves", "sankey"].includes(o.is)) }).length, errs(f).join());
}
/* 参考卡里的例子，原样抄出来都能用 */
for (const c of ["curves", "sankey", "timeline"]) {
  const B = [...fs.readFileSync(`${R}references/${c}.md`, "utf8").matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse("{" + m[1] + "}")),
    beats = B.find(b => b.beats).beats;
  B.filter(b => !b.beats).forEach((stage, i) => (f => T(`参考卡 ${c} 第 ${i + 1} 个例子能直接抄`, !errs(f).length && !sweep(f).length, errs(f).join()))(LE.compile({ title: "卡", one: "一", scenes: [{ title: "甲", asks: "怎么？", stage, beats: i ? ["看看这张图"] : beats }] })));
}
console.log(`曲线、分流、年表 ${ok} 通过 ${bad} 失败`);
process.exit(bad ? 1 : 0);
