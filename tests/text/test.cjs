/* 文字组的测试：拆原文 passage、一群点 crowd、外来底图 picture
 * 从哪儿跑都行：node test-text.cjs（加 -v 把通过的也列出来）。现拼 engine 里的文件，不写 dist */
const fs = require("fs"),
  vm = require("vm"),
  HOME = require("path").join(__dirname, "../..", "") + "/",
  R = HOME + "engine/";
vm.runInThisContext(fs.readdirSync(R).filter(f => /^\d.*\.js$/.test(f)).sort().map(f => fs.readFileSync(R + f, "utf8")).join("\n"));
let ok = 0,
  bad = 0;
const T = (name, c, x = "") => {
  c ? ok++ : bad++;
  if (!c || process.argv[2] === "-v") console.log(`${c ? "通过" : "失败"} ${name} ${c ? "" : x}`);
};
const go = (sc, o) => LE.compile({ title: "测", one: "一", scenes: [].concat(sc).map(s => Object.assign({ title: "甲", asks: "怎么？" }, s)) }, null, o),
  one = (spec, beats = ["看"], more) => go(Object.assign({ stage: { 图: spec }, beats }, more)),
  msgs = (f, lv) => f.issues.filter(i => i.lv === lv).map(i => i.msg),
  errs = f => msgs(f, "error"),
  says = (f, re, lv = "error") => msgs(f, lv).some(m => re.test(m)),
  near = (a, b, e = 1e-6) => Math.abs(a - b) <= e,
  obj = (f, id = "图") => f.objs.get(id),
  rd = (f, t, id = "图") => obj(f, id).part.reads(obj(f, id), t),
  END = 1e6;
/* 假画布：传进来的每个数都得是真数 */
const paint = (f, dt = 0.11) => {
  const wrong = new Set(),
    see = (k, v) => typeof v === "number" && !isFinite(v) && wrong.add(String(k)),
    ctx = new Proxy({ globalAlpha: 1, font: "20px x" }, {
      get: (o, k) => (k in o ? o[k] : k === "measureText" ? s => ({ width: LE.measure(String(s), 20) }) : (...a) => (a.flat(9).forEach(v => see(k, v)), { addColorStop() {} })),
      set: (o, k, v) => ((o[k] = v), see(k, v), true),
    }),
    q = new LE.Pen(ctx, LE.themes.paper);
  let n = 0;
  for (let t = 0; t < f.total; t += dt)
    for (const o of f.order) {
      const a = o.tr.appear.at(t);
      if (a <= 0) continue;
      try {
        o.part.draw(q, o, t, a, { lit: () => 1, film: f, t });
        n++;
      } catch (e) {
        wrong.add(`${o.id} 抛错 ${e.message}`);
      }
    }
  return { wrong: [...wrong].join("；"), n };
};
const clean = (name, f) => {
  const p = paint(f);
  T(name + "：没有错误", !errs(f).length, errs(f).join("；"));
  T(name + "：从头画到尾，没有 NaN", p.n > 0 && !p.wrong, p.wrong || "一次都没画");
};

/* ── passage ── */
const BOOK = "The book that you lent me last week is on the desk.",
  P = x => Object.assign({ is: "passage", text: BOOK, chunks: { 主语: "The book", 定语: "that you lent me last week", 谓语: "is", 表语: "on the desk" }, main: ["主语", "谓语", "表语"], arcs: ["定语 -> 主语 : 说的是哪本"], means: { 定语: "哪本" } }, x),
  cut = (f, k) => {
    const g = obj(f).g.R,
      c = g.by(k);
    return g.T.filter((_, i) => c.all.includes(i)).map(x => x.s || x.t || x.c || "").join("");
  };
T("主干连起来，标点也收好", says(one(P()), /“The book is on the desk\.”/, "info"), msgs(one(P()), "info").join());
T("main 写成一串也行", says(one(P({ main: "主语 谓语 表语" })), /“The book is on the desk\.”/, "info"));
{
  /* “is”在 This 里也有。认错了，主干就会少掉单独的那个 is */
  const f = one({ is: "passage", text: "This is mine.", chunks: { 主语: "This", 谓语: "is", 表语: "mine" }, main: ["主语", "谓语", "表语"] });
  T("is 不会认到 This 里去", says(f, /“This is mine\.”/, "info"), msgs(f, "info").join());
}
{
  const x = { is: "passage", text: "前面的人和后面的人", chunks: { 甲: "人#2", 乙: "前面" }, main: ["甲"] },
    f = one(x);
  T("“#2”指第二个：不报错", !errs(f).length, errs(f).join());
  T("“#3”超了：说得出只有几个", says(one(Object.assign({}, x, { chunks: { 甲: "人#3" } })), /第 3 个“人”，原文里只有 2 个/));
}
T("抄错了：说得出从哪开始不一样", says(one(P({ chunks: { 主语: "The books" }, main: ["主语"], arcs: [], means: {} })), /找不到“主语”.*抄到“The book”还对得上/));
T("两块交叉着：报错", errs(one(P({ chunks: { 甲: "The book that", 乙: "that you" }, main: ["甲"], arcs: [], means: {} }))).length > 0);
T("main 里的名字写错：报错", says(one(P({ main: ["主语", "宾语"] })), /main 里的“宾语”不在 chunks 里/), errs(one(P({ main: ["主语", "宾语"] }))).join());
T("arcs 里的名字写错：报错", says(one(P({ arcs: ["状语 -> 主语"] })), /“状语”不在 chunks 里/));
T("没写原文：报错", says(one({ is: "passage", chunks: { 甲: "一" } }), /没写原文/));
T("没主干就 strip：报错", says(one(P({ main: undefined }), [{ say: "收起来", on: { 收: "图.strip 1" } }]), /没写哪几块是主干/));
T("动作里的部位写错：报错", errs(one(P(), [{ say: "看", on: { 看: "show 图.宾语" } }])).length > 0);
{
  const f = one(P(), [{ say: "先把枝叶收起来。", on: { 收: "图.strip 1" }, hold: 1 }, { say: "放回去，再摆开。", on: { 放回去: "图.strip 0", 摆开: "图.split 1" }, hold: 2 }]);
  clean("收起、放回、摆开", f);
  const v = (n, b) => obj(f).tr[n].at(f.beats[b].t2);
  T("一句讲完，字也收到位了（差不到 2%）；再放回、摆开", v("strip", 0) > 0.98 && v("strip", 1) === 0 && v("split", 1) === 1, [v("strip", 0), v("strip", 1), v("split", 1)].join());
}
{
  const law = (join, a, b) => {
    const f = one({ is: "passage", text: "拖欠租金满两个月，或者擅自转租的，房东可以收回房子。", chunks: { 欠租: "拖欠租金满两个月", 转租: "擅自转租", 收房: "房东可以收回房子" }, if: ["欠租", "转租"], then: "收房", join, ok: { 欠租: a, 转租: b } });
    return Object.assign(rd(f, END), { f });
  };
  for (const [j, a, b, w] of [["and", 1, 1, 1], ["and", 1, 0, 0], ["and", 0, 0, 0], ["or", 1, 0, 1], ["or", 0, 0, 0], ["or", 0, 1, 1]]) T(`${j} ${a}${b} → ${w}`, law(j, a, b).成立 === w && law(j, a, b).满足几条 === a + b, JSON.stringify(law(j, a, b).成立));
  T("条件和结果：没有错误", !errs(law("or", 0, 1).f).length);
  T("两个条件没写 join：提醒", says(law(undefined, 1, 1).f, /缺一不可，还是有一个就行/, "warn"));
  T("join 写错：报错", says(law("都要", 1, 1).f, /join 只有两种/));
}
{
  const A = { is: "passage", text: "这个班的平均分比别的班高十分，所以这位老师教得更好。", chunks: { 依据: "这个班的平均分比别的班高十分", 主张: "这位老师教得更好" }, if: ["依据"], then: "主张", hidden: "两个班的学生原来差不多" },
    f = one(A, [{ say: "看着没毛病。" }, { say: "它藏着一句话。", on: { 藏着: "show 图.hidden" }, hold: 1 }, { say: "这句不成立呢？", on: { 不成立: "图.hidden.ok 0" }, hold: 1 }]);
  T("藏着的前提：没露面时主张成立，露面又不成立时倒掉", rd(f, f.beats[0].t2).成立 === 1 && rd(f, f.beats[1].t2).成立 === 1 && rd(f, f.beats[2].t2).成立 === 0, f.beats.map(b => rd(f, b.t2).成立).join());
  clean("藏着的前提", f);
  T("hidden 一直没露面：提醒", says(one(A), /一直藏着没露面/, "warn"));
  T("写了 if 没写 then：报错", says(one(Object.assign({}, A, { then: undefined })), /没写 then/));
}
for (const tall of [false, true]) {
  const f = go({ sketch: { rows: ["条文 举证"], nodes: { 条文: { is: "passage", text: "拖欠租金满两个月的，房东可以收回房子。", chunks: { 欠租: "拖欠租金满两个月", 收房: "房东可以收回房子" }, if: ["欠租"], then: "收房", ok: { 欠租: 0 } }, 举证: "银行流水" }, lines: ["举证 -> 条文.欠租"] }, beats: ["看银行流水。"] }, { tall });
  clean(`${tall ? "竖" : "横"}屏：线接到条件那一格`, f);
}

/* ── crowd ── */
const C = x => Object.assign({ is: "crowd", n: 200, steps: 50, meet: 4, states: { 没得过: { tint: "mute" }, 正病着: { tint: "bad", start: 4 }, 好了: { tint: "ok" } }, rules: { 传染: "没得过 + 正病着 -> 正病着 : 0.15", 好转: "正病着 -> 好了 : 0.1" } }, x),
  life = (f, t = 0, id) => obj(f, id).part.life(obj(f, id), t).A,
  sums = L => [...L.N[0].keys()].map(s => L.N.reduce((a, N) => a + N[s], 0));
{
  const f = one(C()),
    L = life(f),
    [没, 病, 好] = L.N;
  T("每一步加起来都是 200 人", sums(L).every(v => v === 200));
  T("一开始正好 4 个", 病[0] === 4 && 没[0] === 196);
  let e = 0;
  for (let s = 1; s <= 50; s++) if (没[s] !== 没[s - 1] - L.hit[0][s] || 好[s] !== 好[s - 1] + L.hit[1][s]) e++;
  T("每一步变了几个，和前后人数对得上", !e, String(e));
  let d = 0;
  for (let s = 0; s <= 50; s++) for (let k = 0; k < 3; k++) if (L.at.subarray(s * 200, s * 200 + 200).filter(v => v === k).length !== L.N[k][s]) d++;
  T("曲线就是数点数出来的", !d, String(d));
  const r = rd(f, END);
  T("reads：最后一步、占比、最多", r.第几步 === 50 && near(r.好了占比, r.好了 / 2) && r.正病着最多 === Math.max(...病), JSON.stringify(r));
  T("同一份剧本，两次一模一样", life(one(C())).N.every((N, k) => N.every((v, s) => v === L.N[k][s])));
  T("和图叫什么没关系", life(go({ stage: { 别的: C() }, beats: ["看"] }), 0, "别的").N.every((N, k) => N.every((v, s) => v === L.N[k][s])));
  T("参考卡写的 53% 左右", near(Math.max(...病) / 2, 53, 9), String(Math.max(...病) / 2));
}
{
  /* 手算：全是甲，每步 10% 变乙，运气是洗牌发的，头一步正好 20 个 */
  const L = life(one(C({ states: { 甲: {}, 乙: { start: 0 } }, rules: { 变: "甲 -> 乙 : 0.1" } })));
  T("10% 的可能，头一步正好变 20 个", L.N[1][1] === 20, String(L.N[1][1]));
  const M = life(one(C({ meet: 1, states: { 甲: {}, 乙: { start: 5 } }, rules: { 传: "甲 + 乙 -> 乙 : 1" } }))).N[1];
  T("碰一个、必传：每步最多翻一倍，最后全是乙", [...M].every((v, s) => !s || (v >= M[s - 1] && v <= 2 * M[s - 1])) && M[50] === 200, [...M].slice(0, 9).join());
}
{
  /* 传染病的老公式：最后得过的比例 z = 1 − 起先没得的 × e^(−R·z)，R = 碰几个 × 传上的可能 ÷ 好转的可能 */
  const end = (v, p = 0.2, r = 0.2) => {
    const L = life(one(C({ steps: 120, meet: 2, states: { 没得过: {}, 正病着: { start: 4 }, 好了: {}, 打过: { start: v } }, rules: { 传染: `没得过 + 正病着 -> 正病着 : ${p}`, 好转: `正病着 -> 好了 : ${r}` } })));
    return (L.N[1][120] + L.N[2][120]) / 200;
  };
  let z = 1;
  for (let i = 0; i < 200; i++) z = 1 - 0.98 * Math.exp(-2 * z);
  T("一个传两个：和公式算的差不多", near(end(0), z, 0.1), `${end(0)} ${z}`);
  T("打一半疫苗：传不开", end(100) < 0.2, String(end(100)));
}
{
  /* 可逆反应：停在 0.12 ÷ (0.12 + 0.04) = 75% */
  const L = life(one(C({ steps: 300, n: 400, states: { 甲: {}, 乙: { start: 0 } }, rules: { 正着走: "甲 -> 乙 : 0.12", 倒着走: "乙 -> 甲 : 0.04" } }))),
    avg = a => a.slice(100, 301).reduce((x, y) => x + y, 0) / 201;
  T("可逆反应停在 75%", near(avg([...L.N[1]]) / 4, 75, 3), String(avg([...L.N[1]]) / 4));
  T("停住以后两边还在变，一样多", avg([...L.hit[0]]) > 5 && near(avg([...L.hit[0]]), avg([...L.hit[1]]), 0.6), `${avg([...L.hit[0]])} ${avg([...L.hit[1]])}`);
}
{
  const L = life(one(C({ meet: 3, steps: 80, states: { 面: {}, 饭: { start: "50%" } }, rules: ["跟多数 : 30%"] })));
  T("从众：对半开，最后倒向一边", L.N[1][0] === 100 && Math.max(L.N[0][80], L.N[1][80]) > 180, `${L.N[0][80]} ${L.N[1][80]}`);
}
{
  const f = one(C({ now: 50 }), [{ say: "先看这样。" }, { say: "传染少一半。", on: { 少一半: "图.传染 0.07" }, hold: 2 }, { say: "再站开，隔壁才碰得到。", on: { 站开: ["图.apart 1", "图.near 1"] }, hold: 2 }]);
  clean("拧规矩、分房间、只碰隔壁", f);
  T("传染低了，最多时少很多", rd(f, f.beats[1].t2).正病着最多 < rd(f, f.beats[0].t2).正病着最多 * 0.75, `${rd(f, f.beats[1].t2).正病着最多} ${rd(f, f.beats[0].t2).正病着最多}`);
  let j = 0,
    p = null;
  for (let t = f.beats[1].t0; t < f.beats[1].t2; t += 1 / 60) {
    const v = rd(f, t).正病着最多;
    if (p != null) j = Math.max(j, Math.abs(v - p));
    p = v;
  }
  T("拧的路上曲线不跳", j < 14, String(j));
}
{
  const f = one(C(), [{ say: "走到头。", on: { 走: "图.now 50" }, hold: 3 }]);
  clean("走时间", f);
  T("从第 0 步走到第 50 步", rd(f, 0).第几步 === 0 && near(rd(f, f.beats[0].t2).第几步, 50, 0.1) && rd(f, END).第几步 === 50, String(rd(f, f.beats[0].t2).第几步));
  const g = go({ sketch: { rows: ["全校 床位"], nodes: { 全校: C(), 床位: { t: "要几张床", unit: "张" } }, lines: ["全校.正病着 -> 床位"] }, feeds: { "床位.n": "全校.正病着最多 * 0.2" }, beats: [{ say: "走到头。", on: { 走: "全校.now 50" }, hold: 2 }] });
  clean("传数给别的图", g);
  T("床位等于最多时的两成", near(obj(g, "床位").tr.n.at(g.beats[0].t2), rd(g, g.beats[0].t2, "全校").正病着最多 * 0.2, 1e-6));
}
T("规矩看不懂：报错", says(one(C({ rules: { 传染: "碰上就传染" } })), /看不懂。三种写法/));
T("规矩里的状态写错：报错", says(one(C({ rules: { 传染: "健康 + 正病着 -> 正病着 : 0.2" } })), /“健康”不在 states 里/));
T("规矩谁也没变：报错", says(one(C({ rules: { 传染: "正病着 + 没得过 -> 正病着 : 0.2" } })), /谁也没变/));
T("可能写成 15：报错", says(one(C({ rules: { 好转: "正病着 -> 好了 : 15" } })), /写 0 到 1 之间/));
T("开头的人比总数多：报错", says(one(C({ n: 50, states: { 没得过: {}, 正病着: { start: 80 }, 好了: {} } })), /加起来有 80 个，可一共才 50 个/));
T("没有谁先病：提醒", msgs(one(C({ states: { 没得过: {}, 正病着: {}, 好了: {} } })), "warn").length > 0);
T("橙色留给正在讲的：提醒", says(one(C({ states: { 没得过: {}, 正病着: { tint: "key", start: 4 }, 好了: {} } })), /橙色是“正在讲到”/, "warn"));
{
  const f = one(C()),
    o = obj(f),
    t0 = process.hrtime.bigint();
  for (let i = 0; i < 40; i++) life(one(C({ rules: { 传染: `没得过 + 正病着 -> 正病着 : ${0.05 + i / 400}`, 好转: "正病着 -> 好了 : 0.1" } })));
  const ms = Number(process.hrtime.bigint() - t0) / 40e6;
  T("重新算一遍够快", ms < 60 && !!o, ms.toFixed(1) + " 毫秒");
}

/* ── picture ── */
const pts = d => obj(one({ is: "picture", view: [-200, -200, 400, 400], shapes: { 形: d } })).g.shapes[0].raw,
  flat = d => pts(d).subs.map(s => s.p.map(p => p.map(v => v.toFixed(4)).join()).join(" ") + (s.close ? "Z" : "")).join("|"),
  area = P => Math.abs(P.reduce((a, p, i) => a + p[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * p[1], 0) / 2);
{
  /* 两段弧拼的圆，半径 50：面积该是 π·2500，每个点到圆心都是 50 */
  const c = pts("M-50 0 A50 50 0 1 0 50 0 A50 50 0 1 0 -50 0 Z").subs[0].p;
  T("弧拼成的圆：面积对", near(area(c), Math.PI * 2500, 60), String(area(c)));
  T("弧上每个点都在圆上", c.every(p => near(Math.hypot(...p), 50, 1e-6)));
  T("半径写小了，自动放大到刚好够", near(Math.max(...pts("M-50 0 A10 10 0 0 1 50 0").subs[0].p.map(p => Math.hypot(...p))), 50, 1e-6));
  const up = pts("M-50 0 A50 50 0 0 1 50 0").subs[0].p.map(p => p[1]),
    dn = pts("M-50 0 A50 50 0 0 0 50 0").subs[0].p.map(p => p[1]);
  T("往哪边拱，分得清", Math.min(...up) < -49 && Math.max(...dn) > 49, `${Math.min(...up)} ${Math.max(...dn)}`);
}
for (const [n, a, b] of [
  ["小写是接着上一点算", "M10 10 L30 10 L30 40 L10 40 Z", "m10 10 l20 0 l0 30 l-20 0 z"],
  ["H V 和 L 一样", "M10 10 L30 10 L30 40", "M10 10 H30 V40"],
  ["h v 小写", "M10 10 L30 10 L30 40", "M10 10 h20 v30"],
  ["M 后面接着的点都算 L", "M10 10 L30 10 L30 40", "M10 10 30 10 30 40"],
  ["S 照着上一段对称", "M0 0 C0 10 10 10 10 0 C10 -10 20 -10 20 0", "M0 0 C0 10 10 10 10 0 S20 -10 20 0"],
  ["T 照着上一段对称", "M0 0 Q5 10 10 0 Q15 -10 20 0", "M0 0 Q5 10 10 0 T20 0"],
  ["c s q t 小写", "M5 5 C5 15 15 15 15 5 Q20 -5 25 5", "M5 5 c0 10 10 10 10 0 q5 -10 10 0"],
  ["挤在一起写的数", "M0.5 0.5 L-3 0.25 L1 -2", "M.5.5L-3 .25 1-2"],
  ["挤在一起写的弧", "M0 0 A25 25 0 0 1 50 0", "M0 0a25 25 0 0150 0"],
  ["Z 完了接着写，从起点再出发", "M0 0 L10 0 L10 10 Z M0 0 L-5 -5", "M0 0 L10 0 L10 10 Z L-5 -5"],
])
  T("路径：" + n, flat(a) === flat(b), `\n  ${flat(a)}\n  ${flat(b)}`);
{
  const f = one({ is: "picture", shapes: { 坏的: "M10 10 L30 x0" } });
  T("路径写坏：说得出哪一块、坏在哪", says(f, /坏的/) && errs(f).some(m => /30 x|x0/.test(m)), errs(f).join());
  T("写坏了也不抛错", !paint(f).wrong, paint(f).wrong);
  T("不是从 M 开始：报错", errs(one({ is: "picture", shapes: { 坏的: "L10 10 20 20" } })).length > 0);
  T("一张底图都没有：报错", says(one({ is: "picture" }), /没有底图/));
}
const K = x => Object.assign({ is: "picture", view: [0, 0, 400, 300], shapes: { 板: { d: "M150 130 H250 V170 H150 Z", tint: "flow" }, 盘: { d: "M60 60 H120 V80 H60 Z", pivot: [60, 60] } }, pins: { 开关: [300, 250] }, paths: { 路: "M20 280 L380 280", 圈: "M300 60 L360 60 L360 120 L300 120 Z" } }, x);
{
  const f = one(K(), [{ say: "转一下。", on: { 转: "图.板.turn 90" }, hold: 2 }, { say: "都流起来，再挪开。", on: { 流: "图.run 2", 挪: "图.板.x 40" }, hold: 2 }]),
    o = obj(f),
    at = (k, t) => o.part.box(o, k, t),
    a = at("板", 0),
    b = at("板", f.beats[0].t2),
    c = at("板", f.beats[1].t2);
  clean("转、流、挪", f);
  T("转 90 度：宽高对调，中心不动", near(a.w, b.h, 1) && near(a.h, b.w, 1) && near(a.x, b.x, 1) && near(a.y, b.y, 1), JSON.stringify([a, b]));
  T("挪 40：正好是底图上的 40", near(c.x - b.x, 40 * o.g.k, 0.5), `${c.x - b.x} ${40 * o.g.k}`);
  const p = o.g.paths[0],
    q = o.g.paths[1];
  T("路：起点、终点、长度都对", near(p.len, 360 * o.g.k, 0.5) && !p.loop && near(o.part.along(p, p.len)[0], p.P[p.P.length - 1][0]), String(p.len / o.g.k));
  T("收口的路知道自己是一圈", q.loop && near(q.len, 240 * o.g.k, 0.5), String(q.len / o.g.k));
  T("横着放：名字不出画面", o.g.lab.every(x => !x.tag || Math.abs(x.tag[0]) <= o.g.w / 2));
}
{
  const f = one(K(), [{ say: "绕着角转。", on: { 转: "图.盘.turn 90" }, hold: 2 }]),
    o = obj(f),
    a = o.part.box(o, "盘", 0),
    b = o.part.box(o, "盘", f.beats[0].t2);
  /* 绕左上角顺时针转 90 度：原来往右伸，现在往下伸 */
  T("pivot：绕着指定的点转，顺时针为正", near(b.y - b.h / 2, a.y - a.h / 2, 1) && near(b.x + b.w / 2, a.x - a.w / 2, 1), JSON.stringify([a, b]));
}
T("pins 写坏：报错", says(one(K({ pins: { 开关: "右下角" } })), /要写成底图上的位置 \[x, y\]/));
T("名字重了：报错", says(one(K({ pins: { 板: [10, 10] } })), /“板”写了两次/));
T("view 写坏：报错", says(one(K({ view: [0, 0, 400] })), /view 要写四个数/));
T("画到外面去了：提醒", says(one(K({ view: [0, 0, 200, 150] })), /外面去了/, "warn"));
T("tint 写错：报错", says(one(K({ shapes: { 板: { d: "M0 0 H9 V9 Z", tint: "蓝" } } })), /只有这几种/));
T("动作里的部位写错：报错", errs(one(K(), [{ say: "看", on: { 看: "hide 图.壶盖" } }])).length > 0);
for (const tall of [false, true]) {
  const f = go({ sketch: { rows: ["插座 壶"], nodes: { 插座: "墙上的插座", 壶: K() }, lines: ["插座 -> 壶.开关 : 通电"] }, beats: [{ say: "插上。", on: { 插: "run 插座 壶.开关" }, hold: 1 }] }, { tall });
  clean(`${tall ? "竖" : "横"}屏：线接到底图上的一块`, f);
  const o = obj(go({ stage: { 图: K() }, beats: ["看"] }, { tall }));
  T(`${tall ? "竖" : "横"}屏：名字都写在画面里`, o.g.lab.every(x => { const b = o.part.plug(o, x.k, 0); return !b || (Math.abs(b.x) + b.w / 2 <= o.g.w / 2 + 14 && Math.abs(b.y) + b.h / 2 <= o.g.h / 2 + 14); }));
}

/* ── 旋钮从头拧到尾 ── */
for (const [n, spec, on] of [
  ["passage", P(), ["图.strip 1 in 2", "图.split 1 in 2 after 1"]],
  ["crowd", C({ now: 0 }), ["图.now 50 in 2", "图.meet 1.5 in 2 after 1", "图.正病着.start 60 in 1 after 2", "图.正病着.peak 1 in 1 after 2"]],
  ["picture", K(), ["图.路.run 1.7 in 2", "图.圈.run 2.5 in 2", "图.盘.turn 200 in 2 after 1", "图.盘.y -30 in 1"]],
]) {
  const f = one(spec, [{ say: "一起动。", on: { 动: on }, hold: 4 }]),
    p = paint(f, 0.031);
  T(n + "：几个旋钮叠着拧，半路上也没有 NaN", !p.wrong && !errs(f).length, p.wrong + errs(f).join());
}

/* ── 参考卡上的例子，照抄就能用 ── */
for (const c of ["passage", "crowd", "picture"]) {
  const S = [...fs.readFileSync(`${HOME}references/${c}.md`, "utf8").matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
  T(`${c}.md：至少一个小例子、一整幕`, S.length > 1 && S.some(s => s.beats), String(S.length));
  S.forEach((s, i) => clean(`${c}.md 第 ${i + 1} 个例子`, go(s.beats ? s : { stage: s, beats: ["先看一眼"] })));
}
{
  const s = [...fs.readFileSync(HOME + "references/crowd.md", "utf8").matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1])).find(s => s.beats),
    f = go(s),
    got = b => rd(f, b.t2, "小区").好了占比;
  T("crowd.md 台词里的八成、一成是真的", near(got(f.beats[0]), 80, 5) && near(got(f.beats[2]), 10, 3), `${got(f.beats[0])} ${got(f.beats[2])}`);
}
console.log(`文字 ${ok} 通过 ${bad} 失败`);
process.exit(bad ? 1 : 0);
