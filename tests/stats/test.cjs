/* 统计组的测试：node test.cjs
 * 现拼 engine/01–09 和 10-stats.js，不碰别人的文件，也不写 dist */
const fs = require("fs"),
  path = require("path"),
  assert = require("assert");
const R = require("path").join(__dirname, "../..", "engine") + "/";
const src = fs.readdirSync(R).filter(f => /^(0\d|10).*\.js$/.test(f)).sort().map(f => fs.readFileSync(R + f, "utf8")).join("\n");
const LE = new Function("globalThis", src + "\nreturn globalThis.LE;")({});
const K = LE.stats,
  near = (a, b, e = 1e-3) => assert(Math.abs(a - b) <= e, `${a} 应该是 ${b}`);
let ok = 0,
  bad = 0;
const T = (name, f) => {
  try {
    f();
    ok++;
    console.log("过 " + name);
  } catch (e) {
    bad++;
    console.log("✗ " + name + "\n   " + (e.stack || e).split("\n").slice(0, 4).join("\n   "));
  }
};
const lesson = (stage, beats, knobs, sketch) => ({ title: "测", one: "测", scenes: [Object.assign({ title: "一", asks: "测吗？", beats: beats || [{ say: "看这里。" }] }, sketch ? { sketch: stage } : { stage }, knobs ? { knobs } : {})] });
const film = (...a) => LE.compile(lesson(...a));
const errs = f => f.issues.filter(i => i.lv === "error").map(i => i.msg),
  warns = f => f.issues.filter(i => i.lv === "warn").map(i => i.msg);
const obj = (f, id) => f.objs.get(id),
  at = (o, t) => n => o.tr[n].at(t),
  END = 1e6;

/* 假画布：每个传进来的数都得是真数，画出 NaN 就抓住 */
const pen = () => {
  const bad = [];
  const ctx = new Proxy({ globalAlpha: 1 }, {
    get: (o, k) => (k in o ? o[k] : k === "measureText" ? s => ({ width: String(s).length * 20 }) : (...a) => a.flat(9).forEach(v => typeof v === "number" && !isFinite(v) && bad.push(String(k)))),
    set: (o, k, v) => ((o[k] = v), typeof v === "number" && !isFinite(v) && bad.push(String(k)), true),
  });
  return { q: new LE.Pen(ctx, LE.themes.paper), bad };
};
const sweep = (f, dt = 0.13) => {
  const { q, bad } = pen();
  for (let t = 0; t < f.total; t += dt)
    for (const o of f.order) {
      const a = o.tr.appear.at(t);
      if (a > 0) o.part.draw(q, o, t, a, { lit: () => 1, film: f, t });
      if (o.part.tell && a > 0) assert(!/NaN|undefined/.test(o.part.tell(o, t)), o.part.tell(o, t));
      assert(!bad.length, `${o.id} 在 ${t.toFixed(2)} 秒画出了 NaN（${bad[0]}）`);
    }
};

/* ── 算数：拿课本后面的临界值表，和自己另写的数值积分，两头对 ── */
T("尾巴面积对得上课本的表", () => {
  near(1 - K.KIN.normal.F(1.96, 0, 1), 0.025, 1e-4);
  near(1 - K.KIN.t.F(2.571, 5), 0.025, 1e-4);
  near(1 - K.KIN.t.F(12.706, 1), 0.025, 1e-4);
  near(1 - K.KIN.chi2.F(7.815, 3), 0.05, 1e-4);
  near(K.fTail(3.885, 2, 12), 0.05, 1e-4);
  near(1 - K.KIN.binom.F(7, 10, 0.5), 56 / 1024, 1e-9); // 十次里八次以上：45+10+1 种
  near(K.KIN.poisson.F(0, 3), Math.exp(-3), 1e-9);
});
T("每种分布：密度积起来等于累计，均值方差也对", () => {
  const P = { normal: [3, 2], t: [7], chi2: [5], f: [4, 9], exp: [0.5], uniform: [1, 4], lognormal: [0.3, 0.5], beta: [2, 5] };
  for (const [n, a] of Object.entries(P)) {
    const D = K.KIN[n],
      [lo, hi] = n === "normal" ? [-20, 6] : n === "t" ? [-400, 1.3] : [0, 2.2],
      far = n === "t" ? 400 : n === "f" ? 4000 : n === "beta" ? 1 : 80,
      M = 400000;
    const int = (g, a, b) => {
      let s = 0;
      for (let i = 0; i < M; i++) s += g(a + ((b - a) * (i + 0.5)) / M);
      return (s * (b - a)) / M;
    };
    near(int(x => D.f(x, ...a), lo, n === "beta" ? 0.4 : hi), D.F(n === "beta" ? 0.4 : hi, ...a), 2e-4);
    near(int(x => x * D.f(x, ...a), n === "t" ? -400 : n === "normal" ? -20 : 0, far), D.m(...a), 0.01);
    if (n !== "f" && n !== "t") near(int(x => (x - D.m(...a)) ** 2 * D.f(x, ...a), n === "normal" ? -20 : 0, far), D.v(...a), 0.01);
  }
});
T("二项的次数拧到 7.4，总和还是 1", () => near([...Array(12).keys()].reduce((s, k) => s + K.KIN.binom.f(k, 7.4, 0.3), 0), 1, 1e-9));

/* ── dist ── */
const D = (spec, ...r) => film({ 图: Object.assign({ is: "dist", x: ["量", 100, 220] }, spec) }, ...r);
const tag = (f, id, t = END) => obj(f, "图").part.lay(obj(f, "图"), at(obj(f, "图"), t)).tags.find(k => k.id === id).t;
T("dist 阴影：一米八以上的男生占 9.1%；两边各 1.96 一共 5%", () => {
  assert.equal(tag(D({ curves: { 男生: "normal(172, 6)" }, shade: { from: 180 } }), "shade"), "这一块占 9.1%");
  assert.equal(tag(film({ 图: { is: "dist", x: ["差", -4, 4], curves: { 零: "normal(0,1)" }, shade: { beyond: 1.96 } } }), "shade"), "两边一共占 5%");
  assert.equal(tag(film({ 图: { is: "dist", x: ["差", -4, 4], curves: { 零: "normal(0,1)" }, shade: { beyond: -1.96, sides: 1 } } }), "shade"), "这一块占 2.5%");
  assert.equal(tag(film({ 图: { is: "dist", x: ["次", 0, 10], curves: { 正面: "binom(10, 0.5)" }, shade: { from: 8 } } }), "shade"), "这一块占 5.5%");
});
T("dist 混合：平均、中位数、百分位", () => {
  const f = D({ curves: { 全班: "0.6*normal(160,5) + 0.4*normal(175,5)", 单: "normal(170, 10)" }, marks: { 平均: "mean 全班", 顶上一成: "p90 单", 中: "median 单" } });
  assert.deepEqual(errs(f), []);
  assert.equal(tag(f, "平均"), "平均 166");
  assert.equal(tag(f, "中"), "中 170");
  assert.equal(tag(f, "顶上一成"), "顶上一成 183"); // 170 + 1.2816×10
});
T("dist 直方图：格子多宽，总面积都是 1；涂 170 到 180 就是数出来的那几成", () => {
  const d = [161, 163, 168, 169, 171, 172, 174, 176, 179, 185],
    f = film({ 图: { is: "dist", x: ["高", 150, 190], bars: { 样本: d }, bins: 8, shade: { from: 170, to: 180 } } }, [{ say: "分细一点。", on: { 细: "图.bins 20" } }]),
    o = obj(f, "图");
  assert.deepEqual(errs(f), []);
  for (const b of [4, 8, 8.37, 13.9, 20]) near(o.part.forms(o, n => (n === "bins" ? b : o.tr[n].at(0)))[0].F(1e9), 1, 1e-9);
  assert.equal(tag(f, "shade", 0), "这一块占 50%"); // 5 个数在 170 到 180 之间
  assert.equal(tag(f, "shade"), "这一块占 50%");
});
T("dist 竖线拧动，阴影跟着走；阴影边界写成竖线名字时，shade.from 也拧得动", () => {
  const f = film({ 图: { is: "dist", x: ["差", -4, 4], curves: { 零: "normal(0,1)" }, marks: { 测到的: 0 }, shade: { from: "测到的" } } }, [{ say: "往右。", on: { 往右: "图.shade.from 1.645" } }], { 差多少: { from: 0, to: 3, at: 1, drives: { "图.测到的": "x" } } });
  assert.deepEqual(errs(f), []);
  assert.equal(tag(f, "shade", 0), "这一块占 16%");
  assert.equal(tag(f, "shade"), "这一块占 5%");
});

/* ── sample ── */
const smp = (o, t) => o.part.now(o, t);
T("sample：标准误的实测值和 σ/√n 对得上，同一份剧本次次一样", () => {
  for (const [pop, sd] of [["exp(0.1)", 10], ["normal(20, 4)", 4], [[1, 2, 3, 4, 5, 6], Math.sqrt(35 / 12)]])
    for (const n of [4, 25, 100]) {
      const mk = () => film({ 图: { is: "sample", x: ["量", 0, 40], pop, n, times: 1500, done: 1500 } }),
        o = obj(mk(), "图"),
        L = smp(o, 0);
      near(o.sim.sd, sd, 1e-6);
      near(L.se / (sd / Math.sqrt(n)), 1, 0.08);
      near(L.ms.reduce((a, b) => a + b, 0) / 1500, o.sim.mu, (4 * sd) / Math.sqrt(n * 1500));
      assert.deepEqual([...L.ms.slice(0, 5)], [...smp(obj(mk(), "图"), 0).ms.slice(0, 5)]);
    }
});
T("sample：done 到了整数就正好是几回，前几回比后面慢", () => {
  const f = film({ 图: { is: "sample", x: ["量", 0, 40], pop: "exp(0.1)", n: 30, times: 300 } }, [{ say: "抽三百回看看。", on: { 抽: "图.done 300" }, hold: 10 }]),
    o = obj(f, "图"),
    a = o.tr.done.k[1].a;
  near(o.part.turns(o, a), 0);
  near(o.part.turns(o, END), 300);
  const when = k => { let t = a; while (o.part.turns(o, t) < k) t += 0.01; return t - a; };
  assert(when(1) > 1 && when(1) > (when(300) - when(290)) * 5, `第一回 ${when(1)} 秒`);
  assert.equal([...o.part.heap(o, 30, 300).values()].reduce((x, y) => x + y, 0), 300);
});

/* ── groups ── */
T("groups：F 和 P 值跟手算的一样", () => {
  // 平均 2、3、7，总平均 4：组间 3×(4+1+9)÷2 = 21，组内 6÷6 = 1，F = 21；分子自由度是 2 时 P = (1+2F/6)^(-3) = 1/512
  const f = film({ 图: { is: "groups", y: ["分", 0, 10], groups: { 甲: [1, 2, 3], 乙: [2, 3, 4], 丙: [6, 7, 8] } } }, [{ say: "散开两倍，再把丙挪回来。", on: { 两倍: "图.spread 2", 挪: "图.丙.shift -4.5" } }]),
    o = obj(f, "图"),
    A = o.part.calc(o, at(o, 0)),
    B = o.part.calc(o, n => (n === "spread" ? 2 : o.tr[n].at(0)));
  assert.deepEqual(errs(f), []);
  near(A.F, 21, 1e-9);
  near(A.p, 1 / 512, 1e-9);
  near(B.F, 21 / 4, 1e-9); // 散开两倍，组内均方变四倍
  near(o.part.calc(o, at(o, END)).L[2].m, 2.5, 1e-9);
});

/* ── series ── */
T("series：滑动平均只用过去几格，平行线、合计、差距都对", () => {
  const f = film({ 图: { is: "series", x: ["一", "二", "三", "四", "五"], y: ["量", 0, 200], lines: { 甲: [30, 60, 90, 120, 60], 均: { avg: "甲", win: 3 }, 乙: [10, 20, 30, 40, 50], 本来: { like: "乙", of: "甲", at: 3 }, 合: { sum: ["甲", "乙"], show: true } } } }),
    o = obj(f, "图"),
    X = o.part.table(o, at(o, 0));
  assert.deepEqual(errs(f), []);
  assert.deepEqual(X.get("均"), [NaN, NaN, 60, 90, 90]);
  assert.deepEqual(X.get("本来"), [NaN, NaN, 90, 100, 110]);
  assert.deepEqual(X.get("合"), [40, 80, 120, 160, 110]);
  const Y = o.part.table(o, n => (n === "均.win" ? 2.5 : o.tr[n].at(0)));
  near(Y.get("均")[3], (120 + 90 + 0.5 * 60) / 2.5, 1e-9);
});

/* ── 半路上每一帧都画得出来 ── */
const say = (s, on, x) => Object.assign({ say: s, on }, x);
T("dist 拧到一半不出 NaN", () => {
  const C = { 甲: "t(1)", 乙: "0.5*normal(0,1)+0.5*normal(2,0.3)", 丙: "chi2(1)", 丁: "f(1, 3)" };
  sweep(film({ 图: { is: "dist", x: ["量", -5, 8], curves: C, marks: { 平均: "mean 甲", 线: 1, 最高: "mode 丙" }, shade: { 左: { of: "乙", to: "线" }, 右: { of: "丙", from: 2 }, 两边: { of: "甲", beyond: 2 } } } }, [say("甲变胖，乙挪开，丙也变。", { 变胖: "图.甲.df 40", 挪开: ["图.乙.mean2 -3", "图.乙.w1 0.1", "图.两边.sides 1"], 也变: ["图.丙.df 6", "图.丁.df1 7", "hide 图.丁", "图.线 -2"] })]));
  sweep(film({ 图: { is: "dist", x: ["次", 0, 30], curves: { 二项: "binom(3, 0.5)", 泊松: "poisson(0.5)" }, shade: { from: 2, to: 4 } } }, [say("次数变多。", { 变多: ["图.二项.n 41", "图.泊松.mean 9", "图.二项.p 1", "图.shade.from 5.5"] })]));
  sweep(film({ 图: { is: "dist", x: ["量", 0, 5], curves: { 匀: "uniform(1, 3)", 指: "exp(1)", 对: "lognormal(0, 0.2)", 贝: "beta(0.5, 0.5)" }, bars: { 样: { from: "exp(1)", n: 50 } } } }, [say("都变。", { 都变: ["图.匀.a 2.9", "图.指.rate 0.1", "图.对.sigma 1.5", "图.贝.a 6", "图.bins 31"] })]));
});
T("sample、groups、series 拧到一半不出 NaN", () => {
  sweep(film({ 图: { is: "sample", x: ["量", 0, 40], pop: "exp(0.1)", n: 2, times: 60 } }, [say("抽一回，再抽满，再多抽几个。", { 抽一回: "图.done 1", 抽满: "图.done 60 in 3", 多抽: "图.n 50" }), say("正态。", { 正态: "show 图.正态" })]));
  sweep(film({ 图: { is: "sample", x: ["点", 0, 7], pop: [1, 2, 2, 6], n: 3, times: 20 } }, [say("抽满。", { 抽满: "图.done 20" })]));
  sweep(film({ 图: { is: "sample", x: ["次", 0, 9], pop: "poisson(2)", n: 3, times: 20 } }, [say("抽满。", { 抽满: "图.done 20" })]));
  sweep(film({ 图: { is: "groups", y: ["分", 0, 10], groups: { 甲: [1, 2, 3], 乙: [5, 5, 5] } } }, [say("拆开，散开，挪走。", { 拆开: "图.split 1", 散开: "图.spread 0", 挪走: ["图.甲.shift 6", "hide 图.F"] })]));
  sweep(film({ 图: { is: "series", x: ["周", 1, 9], y: ["量", 0, 60], upto: 0, lines: { 甲: [1, 5, 9, null, 4, 5, 6, 7, 8], 乙: [2, 2, 2, 2, 2, 2, 2, 2, 2], 合: { sum: ["甲", "乙"] }, 均: { avg: "合", win: 2 }, 像: { like: "乙", of: "合", at: 5 } }, marks: { 线: 3 } } }, [say("往后画，拉开，拉宽。", { 往后画: "图.upto 9", 拉开: "图.split 1", 拉宽: ["图.均.win 6", "图.均.late 1"] })]));
});

/* ── 写错了要说得出来 ── */
const says = (f, re) => assert(errs(f).some(m => re.test(m)), "没报出 " + re + "，报的是：" + errs(f).join(" | "));
T("写错名字、写错数，都报错，也都不崩", () => {
  const X = { is: "dist", x: ["量", -4, 4], curves: { 甲: "normal(0,1)" } },
    act = a => [{ say: "看这里。", on: { 这里: a } }];
  says(film({ 图: X }, act("图.乙.mean 3")), /没有 乙\.mean 旋钮/);
  says(film({ 图: X }, act("mark 图.乙")), /没有叫 乙 的部位/);
  says(film({ 图: { ...X, curves: { 甲: "normol(0,1)" } } }), /看不懂.*normal\(均值/);
  says(film({ 图: { ...X, curves: { 甲: "normal(0)" } } }), /要写成 normal/);
  says(film({ 图: { ...X, curves: { 甲: "normal(0, -1)" } } }), /不合理/);
  says(film({ 图: { ...X, curves: { 甲: "0.6*normal(0,1)+0.6*normal(2,1)" } } }), /正好是 1/);
  says(film({ 图: { ...X, shade: { of: "丙", from: 1 } } }), /没有它；有的是：甲/);
  says(film({ 图: { ...X, shade: { of: "甲" } } }), /从哪涂到哪/);
  says(film({ 图: { ...X, shade: { from: "线" } } }), /marks 里的一个名字/);
  says(film({ 图: { ...X, marks: { 平均: "average 甲" } } }), /看不懂/);
  says(film({ 图: { ...X, shades: {} } }), /没有 shades 这个字段/);
  says(film({ 图: { is: "dist", curves: { 甲: "normal(0,1)" } } }), /横轴/);
  says(film({ 图: { is: "dist", x: ["量", 0, 1] } }), /没有分布可画/);
  says(film({ 图: { is: "dist", x: ["量", 0, 1], bars: { 甲: "一堆数" } } }), /原始数据/);
  says(film({ 图: { is: "sample", x: ["量", 0, 1] } }), /没写 pop/);
  says(film({ 图: { is: "sample", x: ["量", 0, 1], pop: "exp()" } }), /pop：/);
  says(film({ 图: { is: "groups", y: ["量", 0, 9], groups: { 甲: [1, 2] } } }), /至少要两组/);
  says(film({ 图: { is: "groups", y: ["量", 0, 9], groups: { 甲: 5, 乙: ["a"] } } }), /一串原始的数/);
  const S = { is: "series", x: ["一", "二", "三"], y: ["量", 0, 9], lines: { 甲: [1, 2, 3] } };
  says(film({ 图: { ...S, lines: { 甲: [1, 2, 3], 均: { avg: "乙", win: 2 } } } }), /没有这条线；有的是：甲/);
  says(film({ 图: { ...S, lines: { 甲: [1, 2, 3], 均: { avg: "甲", win: 8 } } } }), /win/);
  says(film({ 图: { ...S, lines: { 甲: [1, 2, 3, 4] } } }), /对不上/);
  says(film({ 图: { ...S, lines: { 甲: [1, 2, 3], 乙: [1, 1, 1], 像: { like: "乙", of: "甲", at: "九" } } } }), /at/);
  says(film({ 图: { ...S, marks: { 线: 9 } } }), /第几格/);
  says(film({ 图: { ...S, lines: { 甲: { sum: ["甲"] } } } }) && film({ 图: { ...S, y: undefined } }), /纵轴/);
  for (const is of ["dist", "sample", "groups", "series"]) for (const x of [{}, { x: 3, y: 3, curves: 3, bars: 3, pop: 3, groups: 3, lines: 3, marks: 3, shade: 3, names: 3 }]) sweep(film({ 图: { is, ...x } }), 0.5);
});
T("讲不通的要提醒：横轴太窄、对照不平行、藏着没露面、一回没抽", () => {
  const w = (f, re) => assert(warns(f).some(m => re.test(m)), "没提醒 " + re + "：" + warns(f).join(" | "));
  w(film({ 图: { is: "dist", x: ["量", 0, 4], curves: { 甲: "normal(0,1)" } } }), /横轴外面/);
  w(film({ 图: { is: "sample", x: ["量", 0, 40], pop: "exp(0.1)" } }), /一回都没抽过/);
  w(film({ 图: { is: "groups", y: ["量", 0, 9], groups: { 甲: [1, 2], 乙: [7, 8] } } }, [{ say: "散开。", on: { 散开: "图.spread 5" } }]), /跑出纵轴/);
  const L = { x: ["一", "二", "三", "四"], y: ["量", 0, 99], is: "series" };
  w(film({ 图: { ...L, lines: { 甲: [10, 30, 50, 80], 乙: [10, 11, 12, 13], 像: { like: "乙", of: "甲", at: 3 } } } }), /不平行/);
  w(film({ 图: { ...L, lines: { 甲: [1, 2, 3, 4], 乙: [1, 2, 3, 4], 合: { sum: ["甲", "乙"] } } } }), /没露面/);
});

/* ── 名字都点得着，自己会亮；好剧本零 ✗ ── */
T("每个部位都给得出盒子，写错的给 null；盒子不出界", () => {
  for (const file of ["d1", "d2", "s1", "g1", "r1", "i1"]) {
    const f = LE.compile(JSON.parse(fs.readFileSync(path.join(__dirname, file + ".json"), "utf8")));
    assert.deepEqual(errs(f), [], file);
    for (const o of f.order) {
      if (!["dist", "sample", "groups", "series"].includes(o.is)) continue;
      assert.equal(o.part.box(o, "没有这个", 5), null);
      for (const t of [0, 3, 6, 9, END])
        for (const k of o.part.spots(o).concat(o.part.hears(o.spec).map(x => x[1]))) {
          const b = o.part.box(o, k, t);
          assert(b && [b.x, b.y, b.w, b.h].every(isFinite), `${o.id}.${k}`);
          assert(Math.abs(b.x) + b.w / 2 <= o.g.w / 2 + 12 && Math.abs(b.y) + b.h / 2 <= o.g.h / 2 + 12, `${file} ${o.id}.${k} 出界：${JSON.stringify(b)}（${o.g.w}×${o.g.h}）`);
        }
    }
    sweep(f, 0.31);
  }
});
T("参考卡里写到的动作，每一个都真的能用", () => {
  const go = (spec, acts) => assert.deepEqual(errs(film({ 图: spec }, acts.map((a, i) => ({ say: `第${i}句看这里。`, on: { 这里: a } })))), []);
  go({ is: "dist", x: ["高", 140, 195], curves: { 男生: "normal(172, 6)", 女生: "0.5*normal(160,5)+0.5*normal(165,2)", 卡: "chi2(3)" }, marks: { 分界线: 168, 一成: "p95 男生" }, shade: { of: "男生", beyond: 180 }, bars: { 样: { from: "normal(170, 6)", n: 50 } } },
    ["图.男生.mean 170", "图.男生.sd 3", "图.女生.mean2 170", "图.女生.w1 0.2", "图.卡.df 9", "图.分界线 170", "图.shade.beyond 175", "图.shade.sides 1", "图.bins 20", "hide 图.女生", "show 图.女生", "hide 图.分界线", "hide 图.shade", "mark 图.男生", "light 图.shade"]);
  go({ is: "sample", x: ["等", 0, 40], pop: "exp(0.1)" }, ["图.done 1", "图.done 300 in 8", "图.n 100", "show 图.正态", "light 图.平均数", "hide 图.真平均"]);
  go({ is: "groups", y: ["分", 0, 110], groups: { 老办法: [62, 70], 自己讲: [80, 84] } }, ["show 图.距离", "图.split 1", "图.spread 2", "图.老办法.shift 10", "show 图.F", "mark 图.组间"]);
  go({ is: "series", x: ["一月", "二月", "三月", "四月"], y: ["量", 0, 99], upto: 1, lines: { 甲: [1, 2, 3, 4], 乙: [4, 3, 2, 1], 均线: { avg: "甲", win: 2 }, 合: { sum: ["甲", "乙"] }, 像: { like: "乙", of: "甲", at: 2 } } }, ["图.upto 4", "图.均线.win 3", "图.均线.late 1", "图.split 1", "图.split 0", "show 图.像"]);
});
T("参考卡里的例子：每个都跑得过，零 ✗，画得出来", () => {
  const md = fs.readFileSync(path.join(R, "../references/stats.md"), "utf8"),
    B = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
  assert(B.length >= 4);
  for (const j of B) {
    const f = j.scenes ? LE.compile(j) : j.beats ? LE.compile({ title: "例", one: "例", scenes: [Object.assign({ title: "例" }, j)] }) : film({ 图: j });
    assert.deepEqual(errs(f), [], JSON.stringify(j).slice(0, 60));
    sweep(f, 0.4);
  }
});
console.log(`\n${ok + bad} 条，过 ${ok}，没过 ${bad}`);
process.exit(bad ? 1 : 0);
