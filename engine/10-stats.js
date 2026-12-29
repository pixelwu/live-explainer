/* Live Explainer v2 · 10 统计：一群数怎么散开，怎么随时间变
 *   dist    分布：看形状、看尾巴占多大、看两条差多远
 *   sample  抽样三层：总体、这一回抽到的、一回回的平均数
 *   groups  几组比较：组和组差多远，对组里面散多开
 *   series  时间序列：滑动平均、照着别人平行走的“本来会怎样”、拆成几条轨
 * 剧本只给原始材料（分布的参数、原始数据）。面积、平均、标准误、F 值，全在这里算 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, rng, Pen, part, kit } = LE;
  const V = (o, n, t) => o.tr[n].at(t);
  const seg = (a, x, y) => clamp((a - x) / (y - x));
  const sum = L => L.reduce((a, b) => a + b, 0);
  const isNum = v => typeof v === "number" && isFinite(v);
  const HUE = ["ink", "flow", "mute", "ok", "bad"];
  const hueOf = (s, name, i) => (s.colors || {})[name] || HUE[i % HUE.length];
  const once = (o, k, f) => ((o.memo = o.memo || {})[k] = o.memo[k] || f());

  /* ═════ 算数 ═════ */
  const lg = z => {
    if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - lg(1 - z);
    const c = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
    let x = 0.9999999999998099;
    z -= 1;
    c.forEach((v, i) => (x += v / (z + i + 1)));
    const t = z + 7.5;
    return 0.9189385332046727 + (z + 0.5) * Math.log(t) - t + Math.log(x);
  };
  /* 不完全伽马、不完全贝塔：正态、t、卡方、F 的尾巴面积都从它们来 */
  const gamP = (a, x) => {
    if (x <= 0) return 0;
    const k = Math.exp(a * Math.log(x) - x - lg(a));
    if (x < a + 1) {
      let s = 1 / a,
        d = s;
      for (let n = 1; n < 400 && Math.abs(d) > s * 1e-13; n++) s += d *= x / (a + n);
      return s * k;
    }
    let b = x + 1 - a,
      c = 1e300,
      d = 1 / b,
      h = d;
    for (let i = 1; i < 400; i++) {
      const n = -i * (i - a);
      b += 2;
      d = 1 / (n * d + b || 1e-300);
      c = b + n / c || 1e-300;
      h *= d * c;
      if (Math.abs(d * c - 1) < 1e-13) break;
    }
    return 1 - k * h;
  };
  const betI = (a, b, x) => {
    if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
    if (x > (a + 1) / (a + b + 2)) return 1 - betI(b, a, 1 - x);
    let c = 1,
      d = 1 / (1 - ((a + b) * x) / (a + 1) || 1e-300),
      h = d;
    for (let m = 1; m < 400; m++) {
      const up = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)),
        dn = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
      d = 1 / (1 + up * d || 1e-300);
      c = 1 + up / c || 1e-300;
      h *= d * c;
      d = 1 / (1 + dn * d || 1e-300);
      c = 1 + dn / c || 1e-300;
      h *= d * c;
      if (Math.abs(d * c - 1) < 1e-13) break;
    }
    return (Math.exp(a * Math.log(x) + b * Math.log(1 - x) + lg(a + b) - lg(a) - lg(b)) / a) * h;
  };
  const phi = z => 0.5 + (z < 0 ? -0.5 : 0.5) * gamP(0.5, (z * z) / 2);
  const bell = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * 2.5066282746310002);
  /* n 拧到 7.4 时，是 7 次和 8 次按六四开掺在一起：总和始终是 1，柱子也不会跳 */
  const binom = (k, n, p) => {
    const f = m => (k < 0 || k > m ? 0 : Math.exp(lg(m + 1) - lg(k + 1) - lg(m - k + 1) + k * Math.log(p) + (m - k) * Math.log(1 - p)));
    const m = Math.floor(n);
    return n === m ? f(m) : lerp(f(m), f(m + 1), n - m);
  };
  const adds = f => (x, ...a) => {
    let s = 0;
    for (let k = 0; k <= Math.floor(x + 1e-9); k++) s += f(k, ...a);
    return Math.min(1, s);
  };
  const poi = (k, m) => (k < 0 ? 0 : Math.exp(k * Math.log(m) - m - lg(k + 1)));
  const E = 1e-6,
    I = -1e9;
  /* 每种分布：参数名、最小能取多少、密度 f、累计 F、均值 m、方差 v。cut 是断崖在哪，画线要在那里竖着下来 */
  const KIN = {
    normal: { how: "normal(均值, 标准差)", p: ["mean", "sd"], lo: [I, E], f: bell, F: (x, m, s) => phi((x - m) / s), m: m => m, v: (m, s) => s * s },
    t: {
      how: "t(自由度)", p: ["df"], lo: [0.2],
      f: (x, n) => (Math.exp(lg((n + 1) / 2) - lg(n / 2)) / Math.sqrt(n * Math.PI)) * Math.pow(1 + (x * x) / n, -(n + 1) / 2),
      F: (x, n) => (x < 0 ? 0.5 : 1 - 0.5) + (x < 0 ? -0.5 : 0.5) * (1 - betI(n / 2, 0.5, n / (n + x * x))),
      m: n => (n > 1 ? 0 : NaN), v: n => (n > 2 ? n / (n - 2) : NaN),
    },
    chi2: {
      how: "chi2(自由度)", p: ["df"], lo: [0.2], also: ["k"],
      f: (x, k) => (x <= 0 ? 0 : Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.LN2 - lg(k / 2))),
      F: (x, k) => gamP(k / 2, x / 2), m: k => k, v: k => 2 * k,
    },
    f: {
      how: "f(组间自由度, 组内自由度)", p: ["df1", "df2"], lo: [0.2, 0.2], also: ["d1", "d2"],
      f: (x, a, b) => (x <= 0 ? 0 : Math.exp((a / 2) * Math.log(a / b) + (a / 2 - 1) * Math.log(x) - ((a + b) / 2) * Math.log(1 + (a * x) / b) + lg((a + b) / 2) - lg(a / 2) - lg(b / 2))),
      F: (x, a, b) => (x <= 0 ? 0 : betI(a / 2, b / 2, (a * x) / (a * x + b))),
      m: (a, b) => (b > 2 ? b / (b - 2) : NaN), v: (a, b) => (b > 4 ? (2 * b * b * (a + b - 2)) / (a * (b - 2) ** 2 * (b - 4)) : NaN),
    },
    exp: { how: "exp(率)，平均是 1 除以率", p: ["rate"], lo: [E], also: ["lam"], cut: () => [0], f: (x, r) => (x < 0 ? 0 : r * Math.exp(-r * x)), F: (x, r) => (x < 0 ? 0 : 1 - Math.exp(-r * x)), m: r => 1 / r, v: r => 1 / r / r },
    poisson: { how: "poisson(平均次数)", p: ["mean"], lo: [E], also: ["lam"], disc: true, f: poi, F: adds(poi), m: m => m, v: m => m },
    binom: { how: "binom(次数, 每次的概率)", p: ["n", "p"], lo: [0, E], disc: true, f: binom, F: adds(binom), m: (n, p) => n * p, v: (n, p) => n * p * (1 - p) },
    uniform: { how: "uniform(从, 到)", p: ["a", "b"], lo: [I, I], cut: (a, b) => [a, b], f: (x, a, b) => (x < a || x > b ? 0 : 1 / Math.max(E, b - a)), F: (x, a, b) => clamp((x - a) / Math.max(E, b - a)), m: (a, b) => (a + b) / 2, v: (a, b) => (b - a) ** 2 / 12 },
    lognormal: { how: "lognormal(mu, sigma)，中位数是 e 的 mu 次方", p: ["mu", "sigma"], lo: [I, E], f: (x, m, s) => (x <= 0 ? 0 : bell(Math.log(x), m, s) / x), F: (x, m, s) => (x <= 0 ? 0 : phi((Math.log(x) - m) / s)), m: (m, s) => Math.exp(m + (s * s) / 2), v: (m, s) => (Math.exp(s * s) - 1) * Math.exp(2 * m + s * s) },
    beta: { how: "beta(a, b)", p: ["a", "b"], lo: [0.05, 0.05], f: (x, a, b) => (x <= 0 || x >= 1 ? 0 : Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) + lg(a + b) - lg(a) - lg(b))), F: (x, a, b) => betI(a, b, x), m: (a, b) => a / (a + b), v: (a, b) => (a * b) / ((a + b) ** 2 * (a + b + 1)) },
  };
  const ZH = { mean: "平均", sd: "标准差", df: "自由度", df1: "组间自由度", df2: "组内自由度", rate: "率", mu: "μ =", sigma: "σ =" };
  /* "0.6*normal(160,5) + 0.4*normal(175,5)" → 几份，各占多少 */
  const read = (src, name) => {
    const out = { name, items: [], props: {}, alias: {}, bad: null },
      bits = [];
    let deep = 0,
      cur = "";
    for (const c of String(src).replace(/\s+/g, "")) {
      if (c === "+" && !deep) {
        bits.push(cur);
        cur = "";
        continue;
      }
      deep += c === "(" ? 1 : c === ")" ? -1 : 0;
      cur += c;
    }
    bits.push(cur);
    const many = bits.length > 1;
    bits.forEach((b, i) => {
      const m = b.match(/^(?:([\d.]+)\*)?([a-z]\w*)\((.*)\)$/i),
        K = m && KIN[m[2].toLowerCase()];
      if (!K) return (out.bad = `“${b}”看不懂。能写的有：${Object.values(KIN).map(k => k.how.split("，")[0]).join("、")}；两种混在一起写 "0.6*normal(160,5) + 0.4*normal(175,5)"`);
      let a = [];
      try {
        a = m[3].split(",").map(x => LE.parseExpr(x)({}));
      } catch (e) {}
      if (a.length !== K.p.length || !a.every(isNum)) return (out.bad = `${b} 括号里的数不对，要写成 ${K.how}`);
      if (a.some((v, j) => v < K.lo[j]) || (K.how[0] === "u" && a[1] <= a[0]) || (K === KIN.binom && a[1] >= 1)) return (out.bad = `${b} 里的数不合理：${K.how}，标准差、自由度、率要大于 0，概率在 0 和 1 之间`);
      const tail = many ? i + 1 : "",
        it = { K, id: K.p.map(n => `${name}.${n}${tail}`), w: `${name}.w${tail}` };
      it.id.forEach((id, j) => {
        out.props[id] = a[j];
        if (K.also) out.alias[`${name}.${K.also[j]}${tail}`] = id;
      });
      if (m[1] || many) out.props[it.w] = m[1] ? +m[1] : 1;
      out.items.push(it);
    });
    const w = out.items.map(it => out.props[it.w]);
    if (!out.bad && many && Math.abs(sum(w) - 1) > 0.011) out.bad = `几份加起来是 ${kit.num(sum(w))}，要正好是 1，像 "0.6*… + 0.4*…"`;
    if (!out.bad && out.items.some(x => !x.K.disc !== !out.items[0].K.disc)) out.bad = "一格一格的（binom、poisson）和连续的不能混在一条里";
    if (out.bad) Object.assign(out, { items: [{ K: KIN.normal, id: [0, 0], fix: [0, 1] }], props: {}, alias: {} });
    return out;
  };
  /* 参数取此刻的值，得到一条能问“这里多高、左边占多少”的分布 */
  const bind = (c, val) => {
    const L = c.items.map(it => ({ K: it.K, w: it.w in c.props ? Math.max(0, val(it.w)) : 1, a: it.fix || it.id.map((id, j) => Math.max(it.K.lo[j], val(id))) }));
    for (const x of L) if (x.K === KIN.binom) x.a[1] = Math.min(1 - E, x.a[1]);
    if (L.length > 1) {
      const W = sum(L.map(x => x.w)) || 1;
      L.forEach(x => (x.w /= W));
    }
    const all = sum(L.map(x => x.w)) || 1,
      mean = sum(L.map(x => x.w * x.K.m(...x.a))) / all,
      disc = !!L[0].K.disc;
    return {
      disc, all, mean,
      sd: Math.sqrt(sum(L.map(x => x.w * (x.K.v(...x.a) + x.K.m(...x.a) ** 2))) / all - mean * mean),
      cut: L.flatMap(x => (x.K.cut ? x.K.cut(...x.a) : [])),
      f: x => sum(L.map(l => l.w * l.K.f(disc ? Math.round(x) : x, ...l.a))),
      F: x => sum(L.map(l => l.w * l.K.F(x, ...l.a))),
    };
  };
  const quant = (F, p, lo, hi) => {
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      F(m) < p ? (lo = m) : (hi = m);
    }
    return (lo + hi) / 2;
  };
  /* 反着查累计曲线：给一个 0 到 1 的随机数，还回抽到的那个值 */
  const drawer = c => {
    let w = 1;
    const m = isNum(c.mean) ? c.mean : 0;
    while (w < 1e7 && (c.F(m + w) < c.all * 0.99999 || c.F(m - w) > c.all * 1e-5)) w *= 1.6;
    const xs = [],
      Fs = [];
    if (c.disc) for (let k = 0, s = 0; k <= m + w; k++) (xs.push(k), Fs.push((s += c.f(k)) / c.all));
    else {
      const a = quant(c.F, c.all * 1e-5, m - w, m + w),
        b = quant(c.F, c.all * 0.99999, m - w, m + w);
      for (let i = 0; i <= 900; i++) (xs.push(lerp(a, b, i / 900)), Fs.push(c.F(xs[i]) / c.all));
    }
    return u => {
      const i = Math.min(xs.length - 1, LE.upper(Fs, u));
      return c.disc || !i ? xs[i] : lerp(xs[i - 1], xs[i], clamp((u - Fs[i - 1]) / (Fs[i] - Fs[i - 1] || 1)));
    };
  };
  LE.stats = { lg, gamP, betI, phi, KIN, read, bind, quant, drawer, fTail: (F, a, b) => 1 - KIN.f.F(F, a, b) };

  /* 全片里这张图会变成的几种样子：每个动作停下的那一刻，加上旋钮拧到两头。定比例照最大的来，拧起来不会冲出去 */
  const states = (o, film) => {
    const T = new Set([-1]);
    for (const n in o.tr) for (const s of o.tr[n].k) if (s.b > 0) T.add(s.b);
    const out = [...T].map(t => p => V(o, p, t));
    for (const k of film.order) {
      const ds = (k.drives || []).filter(d => d.o === o);
      if (ds.length)
        for (const v of k.g.pills ? k.g.pills.map((_, i) => i) : [0, 0.25, 0.5, 0.75, 1].map(u => lerp(k.g.a, k.g.b, u)))
          out.push(p => ((ds.find(d => d.prop === p) || {}).f || (() => V(o, p, -1)))(v));
    }
    return out;
  };
  /* 会动的旋钮：动作里拧过，或者有旋钮带着它 */
  const alive = (o, film, n) => o.tr[n].k.length > 1 || film.order.some(k => (k.drives || []).some(d => d.o === o && d.prop === n));
  /* 标签挤到了会换位置。换的时候看前半秒里各刻该在哪，取个平均，它就是滑过去的；只看 t，不记上一帧 */
  const glide = (o, t, lay) => {
    const keys = new Map(),
      at = t => {
        const k = Object.keys(o.tr).map(n => V(o, n, t)).join();
        if (!keys.has(k)) keys.set(k, lay(n => V(o, n, t)));
        return keys.get(k);
      },
      now = at(t),
      L = [0, 1, 2, 3, 4, 5].map(i => at(t - i * 0.05));
    const mean = f => sum(L.map(f)) / 6;
    if (keys.size > 1)
      now.tags = now.tags.map((g, i) => Object.assign({}, g, { x: g.home + mean(l => l.tags[i].x - l.tags[i].home), y: mean(l => l.tags[i].y), px: mean(l => l.tags[i].ax), py: mean(l => l.tags[i].ay) }));
    return now;
  };
  /* 剧本里写了引擎不认识的字段，多半是记错了名字 */
  const strange = (o, say, ok) => {
    const L = ok.split(" ").concat("is t at at2 size z w h free colors tint".split(" "));
    for (const k in o.spec) if (k[0] !== "_" && !L.includes(k) && !o.tr[k]) say("error", `没有 ${k} 这个字段。能写的有：${ok}`);
  };
  const names = (say, ...lists) => {
    const L = lists.flat();
    for (const n of L) if (/[\s.,，、+]/.test(n)) say("error", `名字“${n}”里不能有空格、点和逗号，不然动作里点不到它`);
    L.forEach((n, i) => L.indexOf(n) < i && say("error", `“${n}”用了两次，换一个名字`));
  };
  const span = (x, d = ["", 0, 10]) => (Array.isArray(x) && +x[2] > +x[1] ? [x[0], +x[1], +x[2], x[3]] : d); // 一根轴；写坏了先用 0 到 10 顶着，体检会说
  const head = s => (s.t ? 52 : 6); // 标题占多高
  const slab = (l, r, y, y0) => [[l, y0], [l, y], [l, y], [r, y], [r, y], [r, y0]]; // 一根柱子。拐角的点写两遍，描出来才是方的
  const wave = (p, u) => ease.out(clamp(p * 1.6 - 0.6 * u)); // 一根接一根长出来
  /* 点亮一条线：底下垫一道橙色的光，线自己的颜色不动。两条一起亮的时候，还分得清谁是谁 */
  const halo = (q, pts, h, p = 1, dash) => h.u > 0 && q.line(pts, { c: h.c, w: 20, p, rough: 0, a: 0.36 * h.u, dash });

  /* ═════ 一、dist 分布 ═════ */
  const ASK = { mean: "mean", 平均: "mean", 均值: "mean", median: "median", 中位数: "median", mode: "mode", 众数: "mode" };
  const N = 150;
  /* 直方图。bins 拧到 7.4 时，是 7 格的样子和 8 格的样子掺在一起，总面积一直是 1 */
  const histo = (data, bins, x0, x1) => {
    const one = b => {
      const w = (x1 - x0) / b,
        h = new Array(b).fill(0);
      for (const v of data) if (v >= x0 && v <= x1) h[Math.min(b - 1, Math.floor((v - x0) / w))] += 1 / (data.length * w);
      return { w, h, at: x => (x < x0 || x > x1 ? 0 : h[Math.min(b - 1, Math.floor((x - x0) / w))]) };
    };
    const b = Math.max(1, Math.floor(bins)),
      u = Math.max(0, bins - b),
      A = one(b),
      Z = u > 0.001 ? one(b + 1) : A,
      cuts = [...new Set([...A.h.keys(), b].map(i => x0 + i * A.w).concat(u > 0.001 ? [...Z.h.keys()].map(i => x0 + i * Z.w) : []))].sort((p, q) => p - q);
    const f = x => lerp(A.at(x), Z.at(x), u);
    return { cuts, f, w: (x1 - x0) / bins, u, F: x => sum(cuts.slice(1).map((c, i) => f((c + cuts[i]) / 2) * Math.max(0, Math.min(c, x) - cuts[i]))) };
  };
  part("dist", {
    glow: true,
    inline: { w: 700, h: 500 },
    z: 1,
    grow: 1.6,
    pace: { sides: 1.4 },
    make(s) {
      const w = s.w || 1160,
        h = s.h || 640,
        ent = v => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : []),
        C = ent(s.curves).map(([n, src], i) => Object.assign(read(src, n), { hue: hueOf(s, n, i) })),
        x = span(s.x).slice(),
        pad = C.some(c => c.items[0].K.disc) ? 0.6 : 0, // 一格一格的，头尾两根柱子要露全
        props = {},
        alias = {};
      const bars = ent(s.bars).map(([n, v], i) => {
        let data = Array.isArray(v) ? v.filter(isNum) : [];
        if (v && v.from) {
          const c = read(v.from, n),
            r = rng("样本" + n + (v.seed || "")),
            f = drawer(bind(c, p => c.props[p]));
          data = Array.from({ length: Math.round(clamp(v.n || 100, 1, 3000)) }, () => f(r()));
          if (c.bad) data.bad = c.bad;
        }
        return { name: n, data, hue: hueOf(s, n, i + C.length) };
      });
      const sh = s.shade && typeof s.shade === "object" ? s.shade : {},
        S = (["of", "from", "to", "beyond"].some(k => k in sh) ? [["shade", sh]] : ent(sh)).map(([id, v]) => Object.assign({ id, t: id === "shade" ? "" : id }, v));
      for (const c of [...C, ...bars]) props[c.name + ".on"] = 1;
      for (const c of C) (Object.assign(props, c.props), Object.assign(alias, c.alias));
      if (bars.length) props.bins = s.bins || 12;
      const M = ent(s.marks).map(([name, v]) => {
        if (isNum(v)) props[name] = v;
        props[name + ".on"] = 1;
        const m = String(v).match(/^(\S+?)(?:\s+(.+))?$/) || [];
        return { name, v, ask: ASK[m[1]] || (/^p\d+(\.\d+)?$/.test(m[1]) ? m[1] : null), of: m[2] || (C[0] || bars[0] || {}).name };
      });
      for (const q of S) {
        props[q.id + ".on"] = 1;
        for (const k of ["from", "to", "beyond"]) {
          if (isNum(q[k])) props[`${q.id}.${k}`] = q[k];
          else if (typeof q[k] === "string") alias[`${q.id}.${k}`] = q[k];
        }
        if (q.beyond != null) props[q.id + ".sides"] = q.sides || 2;
        q.of = q.of || (C[0] || bars[0] || {}).name;
      }
      x[1] -= pad;
      x[2] += pad;
      const B = { x0: -w / 2 + (bars.length ? 92 : 34), x1: w / 2 - 36, y0: h / 2 - 90, y1: -h / 2 + head(s) + 62 };
      return { w, h, x, C, bars, S, M, B, fs: 24, props, alias };
    },
    /* 每条的样子。val 问一个旋钮此刻是多少，这样算比例时可以拿别的时刻来问 */
    forms(o, val) {
      const g = o.g,
        [, x0, x1] = g.x;
      return [...g.C.map(c => Object.assign(bind(c, val), { c })), ...g.bars.map(c => Object.assign(histo(c.data, Math.max(1, val("bins")), x0, x1), { c, data: c.data, all: 1 }))].map(d => {
        const ys = Array.from({ length: N + 1 }, (_, i) => d.f(lerp(x0, x1, i / N)));
        return Object.assign(d, { ys, solid: !!(d.disc || d.data), on: val(d.c.name + ".on"), peak: Math.max(...ys.slice(1, -1)) });
      });
    },
    prepare(o, film) {
      return once(o, "sim", () => {
        const S = states(o, film).map(v => this.forms(o, v));
        return { M: Math.max(1e-9, ...S.map(L => Math.max(0, ...L.map(d => d.peak)))), S, live: new Set(Object.keys(o.g.props).filter(n => n.includes(".") && alive(o, film, n))) };
      });
    },
    /* 某条分布的一个数：平均、中位数、众数、第几百分位 */
    ask(o, d, what) {
      const [, a, b] = o.g.x,
        w = b - a;
      if (!d) return NaN;
      if (what === "mode") return lerp(a, b, d.ys.indexOf(Math.max(...d.ys)) / N);
      const p = what === "median" ? 0.5 : what === "mean" ? 0 : parseFloat(what.slice(1)) / 100;
      if (d.data) {
        const L = d.data.slice().sort((x, y) => x - y),
          i = p * (L.length - 1);
        return !p ? sum(L) / L.length : lerp(L[Math.floor(i)], L[Math.ceil(i)], i % 1);
      }
      return !p ? d.mean : d.disc ? Math.ceil(quant(d.F, p * d.all, a - 3 * w, b + 3 * w) - 1e-6) : quant(d.F, p * d.all, a - 3 * w, b + 3 * w);
    },
    /* 涂的是哪几段、占多少。一格一格的，边界落在格子中间：“7 次以上”从 6.5 涂起 */
    pieces(o, D, q, val) {
      const d = D.find(x => x.c.name === q.of);
      if (!d) return null;
      const g = o.g,
        [, x0, x1] = g.x,
        half = d.disc ? 0.5 : 0,
        num = k => (q[k] == null ? null : typeof q[k] === "string" ? (g.props[q[k]] == null ? this.at(o, D, g.M.find(m => m.name === q[k]), val) : val(q[k])) : val(`${q.id}.${k}`)),
        u = val(q.id + ".on"),
        [from, to, bey] = [num("from"), num("to"), num("beyond")],
        F = x => (d.disc ? sum(Array.from({ length: Math.max(0, Math.min(2000, Math.ceil(x + 0.5))) }, (_, k) => d.f(k) * clamp(x - k + 0.5))) : d.F(x)),
        L = [],
        put = (a, b, far) => far !== 0 && b > a && L.push([a, b]);
      /* 从边界往外涂开；涂到底时，把画不下的那一截尾巴也算进去 */
      const right = (c, u) => put(c, u >= 0.999 ? 1e6 : lerp(c, Math.max(c, x1), u), u),
        left = (c, u) => put(u >= 0.999 ? -1e6 : lerp(c, Math.min(c, x0), u), c, u);
      let edges;
      if (bey != null) {
        const m = this.ask(o, d, d.data || isNum(d.mean) ? "mean" : "median"),
          r = Math.abs(bey - m);
        right(m + r - half, u);
        left(m - r + half, u * clamp(val(q.id + ".sides") - 1));
        edges = [m + r - half, m - r + half];
      } else if (from != null && to != null) put((edges = [from - half, to + half])[0], lerp(edges[0], edges[1], u), u);
      else if (to != null) left((edges = [to + half])[0], u);
      else right((edges = [(from == null ? x0 : from) - half])[0], u);
      return { d, L, edges, side: bey != null || to == null ? 1 : from == null ? -1 : 0, area: sum(L.map(([a, b]) => (d.disc ? F(Math.min(b, d.mean + 60 * (d.sd || 1) + 60)) - F(a) : F(Math.min(b, 1e6)) - F(a)))) };
    },
    at(o, D, m, val) {
      return !m ? NaN : isNum(m.v) ? val(m.name) : m.ask ? this.ask(o, D.find(d => d.c.name === m.of), m.ask) : NaN;
    },
    /* 一刻的全部位置：先摆竖线的名字，再摆阴影的数，最后摆曲线的名字，越自由的越往后 */
    lay(o, val) {
      const g = o.g,
        { B } = g,
        [, x0, x1] = g.x,
        D = this.forms(o, val),
        now = Math.max(1e-9, ...D.filter(d => d.on > 0.02).map(d => d.peak)),
        top = Math.min(Math.max(now, (o.sim || o.memo || {}).M || now), now / 0.42),
        X = v => lerp(B.x0, B.x1, (v - x0) / (x1 - x0)),
        Y = v => B.y0 - (clamp(v / top, 0, 1.12)) * (B.y0 - B.y1 - 58),
        boxes = [],
        tags = [];
      const M = g.M.map(m => ({ m, v: this.at(o, D, m, val), on: val(m.name + ".on") })).map(q => Object.assign(q, { t: `${q.m.name} ${kit.num(q.v)}`, x: X(clamp(isNum(q.v) ? q.v : x0, x0, x1)) })),
        shown = D.filter(d => d.on > 0.5).map(d => ({ solid: d.solid, ys: d.ys.map(Y) })),
        col = v => Math.round(clamp((v - B.x0) / (B.x1 - B.x0)) * N);
      if (!g.bars.length) boxes.push({ x: B.x0 + 70, y: B.y1 - 44, w: 160, h: 34 }); // 纵轴的名字
      /* 给一个标签找地方：离它说的东西越近越好，不压曲线、不压别的字，尽量不跨竖线、不钻到别人肚子里。
       * at 是几个可以指着的点 [x, y, 不情愿多少]，xs 是字能摆在哪些横坐标 */
      const put = (id, t, at, xs, fs, on, { more = "", inside = 400, lift = 12, hue } = {}) => {
        const w = LE.measure(t, fs) + 14,
          h = fs * 1.3 + (more ? 32 : 0);
        let best = null;
        for (const [ax, ay, bias] of at)
          for (const x0 of xs(w, ax)) {
            const x = clamp(x0, -g.w / 2 + w / 2 + 6, g.w / 2 - w / 2 - 6),
              [i, j] = [col(x - w / 2), col(x + w / 2)],
              side = Math.hypot((x - ax) * 0.8, 0) + (bias || 0);
            if (best && side >= best.c) continue;
            const span = shown.map(c => {
                const L = c.ys.slice(i, j + 1);
                return [Math.min(...L), c.solid ? 1e9 : Math.max(...L)];
              }),
              line = M.some(m => m.on > 0.5 && m.m.name !== id && Math.abs(m.x - x) < w / 2 + 4) ? 90 : 0,
              y0 = ay - h / 2 - lift;
            for (let y = y0; y > -g.h / 2 + head(o.spec) + h / 2; y -= 13) {
              let c = Math.hypot((x - ax) * 0.8, y0 - y) + line + (bias || 0) + (x - w / 2 < B.x0 + 4 ? 70 : 0);
              if (best && c >= best.c) break;
              for (const [a, b] of span) c += a < y + h / 2 + 6 && b > y - h / 2 - 6 ? 900 : a < y ? inside : 0;
              for (const b of boxes) {
                if (Math.abs(x - b.x) < (w + b.w) / 2 + 4 && Math.abs(y - b.y) < (h + b.h) / 2 - 1) c += 2000;
                for (const u of [0.25, 0.5, 0.75]) if (Math.abs(lerp(x, ax, u) - b.x) < b.w / 2 && Math.abs(lerp(y + h / 2, ay, u) - b.y) < b.h / 2) c += 200; // 指过去的细线别从别人的字上穿过去
              }
              if (!best || c < best.c) best = { x, y, c, ax, ay };
            }
          }
        best = best || { ax: at[0][0], ay: at[0][1], x: at[0][0], y: at[0][1] - h };
        const tag = { id, t, w, h, fs, on, more, hue, home: at[0][0], ...best };
        if (on > 0.3) boxes.push(tag);
        tags.push(tag);
      };
      const big = g.w < 900 ? 28 : 32;
      const fan = (c, k) => Array.from({ length: 2 * k + 1 }, (_, i) => c + (i - k) * 30);
      /* 先给竖线的名字找地方，它们只能待在线顶上；挨得近的几根，名字往两边让开 */
      M.forEach(q => ((q.c = q.x), (q.w = LE.measure(q.t, 28) + 18)));
      const near = M.filter(q => q.on > 0.3 && isNum(q.v)).sort((p, q) => p.x - q.x);
      for (let n = 0; n < 12; n++)
        for (let i = 1; i < near.length; i++) {
          const [p, q] = [near[i - 1], near[i]],
            lap = (p.w + q.w) / 2 - (q.c - p.c);
          if (lap > 0) ((p.c -= lap / 2), (q.c += lap / 2));
          p.c = Math.max(p.c, B.x0 + p.w / 2 + 8);
          q.c = Math.min(q.c, g.w / 2 - q.w / 2 - 8);
        }
      for (const q of M) put(q.m.name, q.t, [[q.x, Math.min(B.y0, ...shown.map(c => c.ys[col(q.x)]))]], () => [q.c], 28, isNum(q.v) ? q.on : 0, { lift: Math.abs(q.c - q.x) > 20 ? 34 : 14 });
      const P = g.S.map(q => this.pieces(o, D, q, val));
      g.S.forEach((q, i) => {
        const p = P[i];
        if (!p) return;
        const e = X(clamp(p.edges[0], x0, x1)),
          far = p.side ? clamp(e + p.side * 60, B.x0, B.x1) : (e + X(clamp(p.edges[1], x0, x1))) / 2,
          both = q.beyond != null && val(q.id + ".sides") > 1.5;
        put(q.id, `${q.t || (both ? "两边一共占" : "这一块占")} ${kit.pct(p.area)}`, [[far, Y(p.d.f(lerp(x0, x1, (far - B.x0) / (B.x1 - B.x0))))]], w => fan(p.side ? e + p.side * (w / 2 + 12) : far, 12), big, val(q.id + ".on"), { inside: 45 });
      });
      /* 曲线的名字最自由：写在它比别人都高的地方，一看就知道说的是谁；处处被别人盖住的，写在自己肚子里 */
      const live = (o.sim || {}).live;
      D.forEach((d, k) => {
        const rest = D.filter((e, j) => j !== k && e.on > 0.5),
          gap = d.ys.map((v, i) => (i < 3 || i > N - 3 ? -1 : v - Math.max(0, ...rest.map(e => e.ys[i])) * (1 + 1e-7 * (k % 2 ? -i : i)))),
          most = Math.max(...gap),
          px = i => lerp(B.x0, B.x1, i / N),
          low = L => Math.max(...L) < top * 0.03,
          cover = low(gap) && rest.some(e => !low(e.ys.map((v, i) => v - d.ys[i]))), // 整条被别人盖着
          twin = low(gap) && !cover, // 几条几乎重合：一左一右，各标各的
          i1 = d.ys.indexOf(Math.max(...d.ys)),
          i0 = twin ? (k % 2 ? N - d.ys.slice().reverse().findIndex(v => v > d.ys[i1] * 0.6) : d.ys.findIndex(v => v > d.ys[i1] * 0.6)) : cover ? i1 : gap.indexOf(most),
          at = twin || cover ? [[px(i0), Y(d.ys[i0] * (cover ? 0.4 : 1)), 0]] : [[px(i0), Y(d.ys[i0]), 0]].concat(gap.map((v, i) => (i % 5 || v < most * 0.15 ? null : [px(i), Y(d.ys[i]), 90 * (1 - v / most) + 6])).filter(Boolean)),
          read = live && d.c.items ? d.c.items.flatMap((it, j) => it.id.map((id, m) => (live.has(id) ? `${ZH[it.K.p[m]] || it.K.p[m] + " ="} ${kit.num(val(id), /df|^n$/.test(it.K.p[m]) ? 0 : 2)}` : null))).filter(Boolean).join(" · ") : "";
        put(d.c.name, d.c.name, at, (w, x) => fan(x, 5), big, d.on, { more: read, hue: d.c.hue, inside: cover ? 0 : 400 });
      });
      return { D, P, X, Y, top, tags, M };
    },
    hears(s) {
      const g = this.make(s);
      return [...g.C, ...g.bars, ...g.M].map(c => [c.name, c.name]).concat(g.S.flatMap(q => (q.t ? [[q.t, q.id]] : [["尾巴", q.id], ["这一块", q.id], ["面积", q.id]])));
    },
    spots: o => Object.keys(o.g.props).filter(k => k.endsWith(".on")).map(k => k.slice(0, -3)),
    lights: (o, p) => (p === "bins" ? o.g.bars[0].name : undefined),
    box(o, key, t) {
      const g = o.g;
      if (!((key + ".on") in g.props)) return null;
      const L = this.lay(o, n => V(o, n, t)),
        k = L.tags.find(x => x.id === key),
        { B } = g,
        own = (a, b, y) => LE.union([{ x: (a + b) / 2, y: (B.y0 + y) / 2, w: Math.max(30, b - a), h: B.y0 - y }].concat(k ? { x: k.x, y: k.y, w: k.w, h: k.h } : []));
      const d = L.D.find(x => x.c.name === key);
      if (d) {
        const on = d.ys.map((v, i) => (v > d.peak * 0.03 ? i : -1)).filter(i => i >= 0);
        return own(lerp(B.x0, B.x1, (on[0] || 0) / N), lerp(B.x0, B.x1, (on[on.length - 1] || N) / N), L.Y(d.peak));
      }
      const m = L.M.find(x => x.m.name === key);
      if (m) return own(m.x - 12, m.x + 12, k.y);
      const p = L.P[g.S.findIndex(q => q.id === key)];
      if (!p || !p.L.length) return k ? { x: k.x, y: k.y, w: k.w, h: k.h } : { x: 0, y: B.y0, w: 60, h: 40 };
      const a = L.X(clamp(p.L[0][0], g.x[1], g.x[2])),
        b = L.X(clamp(p.L[0][1], g.x[1], g.x[2]));
      return own(a, b, Math.min(...[0, 0.5, 1].map(u => L.Y(p.d.f(lerp(clamp(p.L[0][0], g.x[1], g.x[2]), clamp(p.L[0][1], g.x[1], g.x[2]), u))))));
    },
    /* 曲线上从 a 到 b 的一串点。断崖处补两个点，竖着下来 */
    run(L, d, a, b) {
      const xs = [a, b];
      for (let i = 0; i <= N; i++) {
        const x = lerp(L.x0, L.x1, i / N);
        if (x > a && x < b) xs.push(x);
      }
      for (const c of d.cut || []) for (const e of [-1e-7, 1e-7]) if (c + e > a && c + e < b) xs.push(c + e * (L.x1 - L.x0));
      return xs.sort((p, q) => p - q).map(x => [L.X(x), L.Y(d.f(x))]);
    },
    draw(q, o, t, a) {
      const g = o.g,
        { B } = g,
        [, x0, x1] = g.x,
        L = Object.assign(glide(o, t, v => this.lay(o, v)), { x0, x1 }),
        { X, Y } = L,
        u = X(x0 + 1) - X(x0),
        lit = seg(a, 0.65, 1);
      kit.axes(q, B, g.x, null, a, { ticks: 6 });
      q.arrow([[B.x0, B.y0 + 4], [B.x0, (B.y0 + B.y1) / 2], [B.x0, B.y1 - 24]], { p: ease.io(seg(a, 0, 0.7)), w: 4.5, rough: 0.6, hs: 17 });
      q.text(typeof o.spec.y === "string" ? o.spec.y : g.bars.length ? "密度" : "越高越常见", B.x0 - 6, B.y1 - 44, { s: 26, wt: 600, al: "left", c: "mute", p: seg(a, 0.4, 0.8) });
      if (g.bars.length)
        for (const v of kit.ticks(0, L.top, 4)) {
          q.line([[B.x0 - 9, Y(v)], [B.x0, Y(v)]], { w: 3, a: seg(a, 0, 0.7), rough: 0 });
          q.text(String(+v.toPrecision(3)), B.x0 - 16, Y(v), { s: 24, wt: 600, c: "mute", al: "right", a: seg(a, 0.4, 0.9) });
        }
      /* 一格一格的分布和直方图，都是一排柱子 [左, 右, 高] */
      const cols = d => {
        if (!d.disc) return d.cuts.slice(1).map((r, i) => [d.cuts[i], r, d.f((r + d.cuts[i]) / 2)]);
        const hw = Math.max(0.42, 1.5 / u),
          out = [];
        for (let k = Math.ceil(x0); k <= x1; k++) if (d.f(k) > L.top * 2e-4) out.push([k - hw, k + hw, d.f(k)]);
        return out;
      };
      const area = pts => [[pts[0][0], B.y0], ...pts, [pts[pts.length - 1][0], B.y0]];
      /* 先铺淡底，再涂阴影，最后描线 */
      for (const d of L.D) {
        d.p = ease.io(seg(a, 0.2, 0.85)) * d.on;
        d.hot = LE.hot(o, t, d.c.name);
        const c = q.col(d.c.hue, "soft");
        d.cols = d.solid ? cols(d).map(([l, r, v], i, all) => slab(X(l), X(r), lerp(B.y0, Y(v), wave(d.p, i / all.length)), B.y0)) : [];
        for (const pts of d.cols) q.fill(pts, { c });
        if (!d.solid && d.p > 0) q.fill(area(this.run(L, d, x0, lerp(x0, x1, d.p))), { c, a: 0.6 });
      }
      const on = seg(a, 0.6, 1);
      L.P.forEach((p, i) => {
        if (!p) return;
        const s = g.S[i],
          c = s.tint || "key",
          h = LE.hot(o, t, s.id),
          st = { c, a: ((p.d.disc ? 0.62 : 0.5) + 0.2 * h.u) * on };
        for (const [l, r] of p.L) {
          const [A, Z] = [Math.max(l, x0), Math.min(r, x1)];
          if (Z - A < 1e-9) continue;
          if (!p.d.solid) q.fill(area(this.run(L, p.d, A, Z)), st);
          else for (const [m, n, v] of cols(p.d)) if (Math.min(n, Z) > Math.max(m, A)) q.fill(slab(X(Math.max(m, A)), X(Math.min(n, Z)), Y(v), B.y0), st);
        }
        if ([s.from, s.to, s.beyond].some(v => typeof v === "string")) return; // 边界是一根竖线，它自己会画
        p.edges.forEach((e, j) => {
          const f = j && s.beyond != null ? clamp(V(o, s.id + ".sides", t) - 1) : 1;
          if (e > x0 && e < x1) q.line([[X(e), B.y0], [X(e), Y(p.d.f(p.d.disc ? e + 0.5 : e)) - 14]], { c, w: 5, a: on * f * V(o, s.id + ".on", t), rough: 0 });
        });
      });
      for (const d of L.D) {
        for (const pts of d.cols) {
          q.fill(pts, { c: d.hot.c, a: 0.2 * d.hot.u });
          if (B.y0 - pts[1][1] > 0.5 && (d.data || u > 7)) q.line(pts, { c: d.c.hue, w: 3 + 2 * d.hot.u, rough: 0 });
        }
        if (d.solid || d.p <= 0) continue;
        const pts = this.run(L, d, x0, x1);
        halo(q, pts, d.hot, d.p);
        q.line(pts, { c: d.c.hue, w: 6, p: d.p, rough: 0 });
      }
      for (const m of L.M) {
        const k = L.tags.find(x => x.id === m.m.name),
          h = LE.hot(o, t, m.m.name),
          p = seg(a, 0.7, 1) * m.on;
        if (p <= 0 || !isNum(m.v) || m.v < x0 || m.v > x1) continue;
        const foot = [k.x + clamp(m.x - k.x, -k.w / 2 + 16, k.w / 2 - 16), k.y + k.h / 2 - 2],
          neck = Math.min(B.y0, k.ay - 8),
          pts = [[m.x, B.y0], [m.x, Math.abs(foot[0] - m.x) > 3 ? neck : foot[1]]],
          st = { p, rough: 0, dash: isNum(m.m.v) ? null : [12, 9] };
        q.line(pts, { ...st, w: 4 });
        if (Math.abs(foot[0] - m.x) > 3) q.line([pts[1], foot], { c: "mute", w: 2.6, p, rough: 0 });
        if (h.u > 0) q.line(pts, { ...st, w: 6, c: h.c, a: h.u });
      }
      for (const k of L.tags) {
        const p = lit * k.on;
        if (p <= 0) continue;
        const h = LE.hot(o, t, k.id),
          s = g.S.find(x => x.id === k.id),
          c = s ? s.tint || "key" : k.hue || "ink",
          y = k.more ? k.y - 15 : k.y;
        /* 离得远的，拉一根细线指过去 */
        const [ax, ay] = k.px == null ? [k.ax, k.ay] : [k.px, k.py];
        if (ay - k.y > 52 + k.h / 2 && !g.M.some(m => m.name === k.id)) q.line([[k.x + clamp(ax - k.x, -k.w / 2 + 8, k.w / 2 - 8), k.y + k.h / 2 + 2], [ax, ay - 5]], { c: "mute", w: 2.6, p, rough: 0 });
        kit.swash(q, k.x, y + 1, k.w + 6, k.fs * 1.32, h);
        q.text(k.t, k.x, y, { s: k.fs, c, p, halo: 7, wt: 800 });
        if (k.more) q.text(k.more, k.x, k.y + 19, { s: 26, c: "mute", p, halo: 6 });
      }
      const D0 = L.D.find(d => d.data);
      if (D0) q.text(`每格宽 ${kit.num((x1 - x0) / V(o, "bins", t))} ${g.x[3] || ""}，面积加起来 = ${kit.num(D0.F(1e9))}`, g.w / 2 - 10, B.y1 - 44, { s: 26, al: "right", c: "mute", p: lit * D0.on });
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
    },
    reads(o, t) {
      const L = this.lay(o, n => V(o, n, t));
      return Object.fromEntries(L.P.map((p, i) => [o.g.S[i].id === "shade" ? "占比" : o.g.S[i].id, p.area]));
    },
    tell(o, t) {
      const L = this.lay(o, n => V(o, n, t));
      return L.tags.filter(k => k.on > 0.5).map(k => k.t + (k.more ? `（${k.more}）` : "")).join("；");
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g,
        all = [...g.C, ...g.bars],
        has = all.map(c => c.name).join("、");
      strange(o, say, "x y curves bars bins shade marks");
      names(say, all.map(c => c.name), g.M.map(m => m.name), g.S.map(q => q.id));
      const ok = kit.axisOk(s.x, say, "横轴 x");
      if (!all.length) return say("error", '没有分布可画：写 "curves": { "男生": "normal(172, 6)" }，或者给原始数据 "bars": { "样本": [数, 数, …] }');
      for (const c of g.C) if (c.bad) say("error", `${c.name}：${c.bad}`);
      for (const b of g.bars) {
        const n = b.data.filter(v => v < s.x[1] || v > s.x[2]).length;
        if (b.data.bad) say("error", `${b.name}：${b.data.bad}`);
        else if (b.data.length < 5) say("error", `${b.name} 要写原始数据，至少 5 个数：[12, 15, …]；懒得写就让引擎抽 { "from": "normal(170, 6)", "n": 200 }`);
        else if (ok && n) say("warn", `${b.name} 有 ${n} 个数落在横轴外面，没画进去，面积就不到 1：把 x 的范围写宽`);
      }
      if (all.length > 4) say("warn", `${all.length} 条分布叠在一起分不清，最多留四条`);
      const M = new Set(g.M.map(m => m.name));
      for (const m of g.M) {
        if (!isNum(m.v) && !m.ask) say("error", `marks 里的 ${m.name} 写的是“${m.v}”，看不懂。写一个数，或者 "mean ${all[0].name}"、"median …"、"mode …"、"p95 …"`);
        else if (!isNum(m.v) && !all.some(c => c.name === m.of)) say("error", `marks 里的 ${m.name} 指着 ${m.of}，图上没有它；有的是：${has}`);
      }
      for (const q of g.S) {
        const who = q.t || "shade";
        if (!all.some(c => c.name === q.of)) say("error", `${who} 的 of 写的是 ${q.of}，图上没有它；有的是：${has}`);
        if (q.from == null && q.to == null && q.beyond == null) say("error", `${who} 没写从哪涂到哪："from": 数（往右涂到底）、"to": 数（往左涂到底）、两个都写（中间一段）、"beyond": 数（两边都涂）`);
        for (const k of ["from", "to", "beyond"]) if (typeof q[k] === "string" && !M.has(q[k])) say("error", `${who} 的 ${k} 写的是“${q[k]}”：要么写一个数，要么写 marks 里的一个名字${M.size ? `（${[...M].join("、")}）` : ""}`);
      }
      if (all.length > 1 && g.S.length === 1 && !(s.shade || {}).of && "from to beyond".split(" ").some(k => k in (s.shade || {}))) say("warn", `有好几条，shade 没写 of，涂的是 ${g.S[0].of}`);
      if (!ok || !o.sim) return;
      const out = new Map();
      for (const L of o.sim.S)
        for (const d of L)
          if (!d.data && !d.c.bad) {
            const lost = 1 - (d.F(g.x[2]) - d.F(g.x[1])) / d.all;
            if (lost > (out.get(d.c.name) || (d.c.items[0].K === KIN.t ? 0.25 : 0.06))) out.set(d.c.name, lost);
          }
      for (const [n, v] of out) say("warn", `${n} 有时候有 ${kit.pct(v)} 落在横轴外面，看的人以为它就这么大：把 x 的范围写宽`);
      for (const m of g.M) if (m.ask && !m.bad && o.sim.S.some(L => !isNum(this.ask(o, L.find(d => d.c.name === m.of), m.ask)))) say("warn", `${m.name}：这条分布算不出平均（自由度太小），那时它不会画出来`);
    },
  });

  /* ═════ 二、sample 抽样三层 ═════
   * 三种“散”最容易混：总体散多开、手上这一组散多开、一回回的平均数散多开。三层对齐，共用一根横轴，一眼看出谁宽谁窄 */
  const LAYER = ["总体", "这一回", "平均数"];
  /* 前几回慢，看得清一回是怎么做的；看懂了，后面就越来越快。cost(n) 是做到第 n 回一共花多少工夫 */
  const cost = n => (n <= 1 ? n : 1 + 0.9 * Math.log(n)),
    uncost = c => (c <= 1 ? c : Math.exp((c - 1) / 0.9));
  part("sample", {
    glow: true,
    inline: { w: 780, h: 690 },
    z: 1,
    grow: 1.6,
    pace: { done: 9, n: 2.6 },
    make(s) {
      const w = s.w || 1200,
        h = s.h || 680,
        x = span(s.x),
        raw = Array.isArray(s.pop) ? s.pop.filter(isNum) : null,
        C = read(raw ? "normal(0,1)" : s.pop || "", "总体"),
        given = Array.isArray(s.names) && s.names.length === 3 ? s.names : ["总体", "这一回抽到的", "每一回的平均数"],
        top = -h / 2 + head(s) + 34,
        H = h / 2 - 90 - top,
        alias = {};
      given.forEach((n, i) => n !== LAYER[i] && (alias[n] = LAYER[i]));
      const props = { n: 30, done: 0, "正态.on": 0, "真平均.on": 1 };
      LAYER.forEach(k => (props[k + ".on"] = 1));
      return { w, h, x, raw, C, given, times: Math.round(clamp(+s.times || 300, 1, 2000)), x0: -w / 2 + (w < 900 ? 226 : 250), x1: w / 2 - 36, base: [top + H * 0.3, top + H * 0.55, h / 2 - 90], top, fs: 24, props, alias };
    },
    prepare(o, film) {
      const g = o.g,
        S = once(o, "sim", () => {
          const m = Math.ceil(clamp(Math.max(...states(o, film).map(v => v("n"))), 1, 500)),
            c = g.raw && g.raw.length ? null : bind(g.C, p => g.C.props[p]),
            pick = c ? drawer(c) : u => g.raw[Math.floor(u * g.raw.length)],
            r = rng(JSON.stringify([o.spec.pop, o.spec.seed])),
            xs = new Float64Array(g.times * m),
            pre = new Float64Array(g.times * (m + 1)),
            mu = c ? c.mean : sum(g.raw) / g.raw.length,
            sd = c ? c.sd : Math.sqrt(sum(g.raw.map(v => (v - mu) ** 2)) / g.raw.length);
          for (let i = 0; i < g.times; i++)
            for (let j = 0, s = 0; j < m; j++) {
              xs[i * m + j] = pick(r());
              pre[i * (m + 1) + j + 1] = s += xs[i * m + j];
            }
          const tk = kit.ticks(0, g.x[2] - g.x[1], 88);
          return { m, xs, pre, mu, sd, c, bw: tk[1] - tk[0], jit: Array.from({ length: m }, (_, j) => [(j * 0.618 + 0.2) % 1, r()]), D: new Map() };
        });
      /* 一口气做几百回要好几秒：句子短就赶一点，在这句话说完以前做完 */
      const K = o.tr.done.k;
      for (const s of K.slice(1)) {
        const B = film.beats.filter(b => b.t0 <= s.a + 0.2).pop(),
          need = Math.abs(cost(s.to) - cost(s.from)) * 2.4,
          room = B ? B.t2 - B.think - 0.4 - s.a : 9;
        s.short = !s.fn && s.b - s.a === 9 && need > 6 && room < need * 0.35 ? [B.where, need * 0.35 - room] : null;
        S.D.set(s, s.fn || s.b - s.a !== 9 ? s.b - s.a : Math.min(9, need, Math.max(room, need * 0.35)));
      }
      return S;
    },
    turns(o, t) {
      const K = o.tr.done.k;
      let v = K[0].to;
      for (let i = 1; i < K.length && K[i].a <= t; i++) {
        const s = K[i],
          e = Math.min(t, i + 1 < K.length ? K[i + 1].a : 1e9),
          u = clamp((e - s.a) / ((o.sim && o.sim.D.get(s)) || s.b - s.a));
        v = u >= 1 ? s.to : s.fn ? s.fn(e) : uncost(lerp(cost(v), cost(s.to), u));
      }
      return clamp(v, 0, o.g.times);
    },
    /* 第 i 回的平均。n 拧到 7.4，就在 7 个的平均和 8 个的平均之间 */
    avg(S, i, n) {
      const k = Math.floor(n),
        f = m => S.pre[i * (S.m + 1) + m] / m;
      return n - k < 1e-6 || k >= S.m ? f(Math.min(k, S.m)) : lerp(f(k), f(k + 1), n - k);
    },
    /* 下面那一堆：每一格里落了几个 */
    heap(o, n, r) {
      const S = o.sim,
        at = (r, n) => {
          const H = new Map();
          for (let i = 0; i < r; i++) {
            const b = Math.floor((this.avg(S, i, n) - o.g.x[1]) / S.bw + 1e-9);
            H.set(b, (H.get(b) || 0) + 1);
          }
          return H;
        },
        k = Math.floor(n),
        u = n - k,
        A = at(r, k);
      if (u < 1e-6) return A;
      const Z = at(r, k + 1),
        out = new Map();
      for (const b of new Set([...A.keys(), ...Z.keys()])) out.set(b, lerp(A.get(b) || 0, Z.get(b) || 0, u));
      return out;
    },
    now(o, t) {
      const S = o.sim,
        d = this.turns(o, t),
        r = Math.floor(d + 1e-6),
        n = clamp(V(o, "n", t), 1, S.m),
        ms = Array.from({ length: r }, (_, i) => this.avg(S, i, n)),
        mm = sum(ms) / (r || 1);
      return { d, r, f: Math.max(0, d - r), n, ms, se: r > 1 ? Math.sqrt(sum(ms.map(v => (v - mm) ** 2)) / (r - 1)) : NaN };
    },
    hears: s => {
      const g = LE.parts.sample.make(s);
      return g.given.map((n, i) => [n, LAYER[i]]).concat([["总体", "总体"], ["这一回", "这一回"], ["平均数", "平均数"], ["标准误", "平均数"], ["真平均", "真平均"], ["真正的平均", "真平均"], ["正态", "正态"], ["钟形", "正态"]]);
    },
    spots: () => [...LAYER, "真平均", "正态"],
    lights: (o, p) => (p === "done" ? null : p === "n" ? "平均数" : undefined),
    box(o, key, t) {
      const { x0, x1, base, top, w } = o.g,
        i = LAYER.indexOf(key === "正态" ? "平均数" : key),
        X = v => lerp(x0, x1, (v - o.g.x[1]) / (o.g.x[2] - o.g.x[1]));
      if (key === "真平均") return { x: o.sim ? X(o.sim.mu) : 0, y: (top + base[2]) / 2, w: 40, h: base[2] - top };
      if (i < 0) return null;
      const a = i ? base[i - 1] + 12 : top - 24;
      return { x: 0, y: (a + base[i]) / 2, w: w - 20, h: base[i] - a };
    },
    draw(q, o, t, a) {
      const g = o.g,
        S = o.sim,
        { x0, x1, base, top } = g,
        [, lo, hi] = g.x,
        X = v => lerp(x0, x1, clamp((v - lo) / (hi - lo), -0.012, 1.012)),
        N0 = this.now(o, t),
        { d, r, n } = N0,
        on = k => V(o, k + ".on", t),
        W = x0 + g.w / 2,
        fast = clamp(((d - this.turns(o, t - 0.1)) / 0.1 - 2.5) / 3),
        p1 = ease.io(seg(a, 0.15, 0.7));
      LAYER.forEach((k, i) => {
        const h = LE.hot(o, t, k),
          b = this.box(o, k, t);
        if (h.u > 0) q.fill(Pen.rect((x0 + x1) / 2, b.y + 4, x1 - x0 + 40, b.h - 4, 14), { c: q.col(h.c, "soft"), a: h.u * 0.42 });
        if (i < 2) q.line([[-g.w / 2, base[i]], [0, base[i]], [x1 + 16, base[i]]], { c: "mute", w: 3, p: p1, rough: 0.5 });
      });
      kit.axes(q, { x0, x1, y0: base[2], y1: top }, g.x, null, a, { ticks: 7 });
      /* 上：总体 */
      const tall = base[0] - top - 14,
        P = [],
        V0 = g.raw && [...new Set(g.raw)].sort((p, q) => p - q);
      let up;
      if (S.c && !S.c.disc) {
        for (let i = 0; i <= 150; i++) P.push([lerp(lo, hi, i / 150), S.c.f(lerp(lo, hi, i / 150))]);
        for (const c of S.c.cut) if (c >= lo && c <= hi) P.push([c - 1e-9, S.c.f(c - 1e-7)], [c, S.c.f(c + 1e-7)]);
        P.sort((p, q) => p[0] - q[0]);
        const M = Math.max(...P.map(p => p[1]));
        up = v => (Math.min(S.c.f(v), M) / M) * tall;
        const pts = P.map(p => [X(p[0]), base[0] - (p[1] / M) * tall * on("总体")]);
        q.fill([[x0, base[0]], ...pts, [x1, base[0]]], { c: q.col("ink", "soft"), a: p1 * on("总体") });
        q.line(pts, { w: 5.5, p: p1 * on("总体"), rough: 0 });
      } else {
        const L = V0 || Array.from({ length: Math.min(400, Math.ceil(hi - lo) + 1) }, (_, i) => Math.ceil(lo) + i),
          f = v => (g.raw ? g.raw.filter(x => x === v).length : S.c.f(v)),
          M = Math.max(...L.map(f)),
          bw = clamp(((x1 - x0) / (hi - lo)) * Math.min(...L.slice(1).map((v, i) => v - L[i]), hi - lo) * 0.7, 3, 60);
        up = v => (f(v) / M) * tall;
        L.forEach((v, i) => {
          const y = up(v) * wave(p1, i / L.length) * on("总体"),
            pts = slab(X(v) - bw / 2, X(v) + bw / 2, base[0] - y, base[0]);
          if (y < 0.5) return;
          q.fill(pts, { c: q.col("ink", "soft") });
          q.line(pts, { w: 4, rough: 0 });
        });
      }
      const mid = V(o, "真平均.on", t) * seg(a, 0.6, 1),
        hm = LE.hot(o, t, "真平均");
      if (mid > 0) {
        q.line([[X(S.mu), top - 14], [X(S.mu), base[2]]], { c: hm.u > 0.5 ? "key" : "mute", w: 3 + 2 * hm.u, dash: [11, 9], p: mid, rough: 0 });
        kit.swash(q, X(S.mu) + 14 + 84, top - 8, 180, 36, hm);
        q.text(`真正的平均 ${kit.num(S.mu)}`, X(S.mu) + 14, top - 8, { s: 26, al: "left", c: hm.u > 0.5 ? "key" : "mute", p: mid, halo: 6 });
      }
      /* 中：这一回。点从总体里落下来，落齐了算出平均，平均再掉到下面那一堆上 */
      const f = N0.f,
        hold = fast > 0.5 ? Math.floor(uncost(Math.floor(cost(d) * 14) / 14)) : r, // 快起来以后，手上这一组隔一会儿换一次，不然只剩闪
        cur = f > 1e-4 && fast <= 0.5 ? r : clamp(hold - (fast > 0.5 ? 0 : 1), -1, g.times - 1),
        go = f > 1e-4 && fast <= 0.5,
        k = Math.min(S.m, Math.ceil(n - 1e-6)),
        rad = clamp(12.5 - n / 14, 4.5, 11),
        cy = base[1] - Math.min(40, (base[1] - base[0]) * 0.4),
        vis = on("这一回") * seg(a, 0.8, 1);
      const meet = go ? ease.io(seg(f, 0.5, 0.66)) : 1;
      if (cur >= 0 && vis > 0) {
        const m = this.avg(S, cur, n);
        if (go && k <= 40) for (let j = 0; j < k; j++) q.line([[X(S.xs[cur * S.m + j]), cy + (S.jit[j][0] - 0.5) * 46], [X(m), base[1]]], { c: "key", w: 2, rough: 0, a: 0.7 * vis * (meet < 1 ? 1 : 1 - seg(f, 0.66, 0.74)), p: meet });
        for (let j = 0; j < k; j++) {
          const v = S.xs[cur * S.m + j],
            u = go ? clamp((f - (j / k) * 0.22) / 0.22) : 1,
            y0 = base[0] - up(v) * S.jit[j][1] * 0.92 - 4,
            y1 = cy + (S.jit[j][0] - 0.5) * 46;
          q.fill(Pen.oval(X(v), lerp(y0, y1, u * u), rad * ease.back(clamp(go ? (f - (j / k) * 0.22) * 14 + 0.3 : 1))), { c: "ink", a: 0.72 * vis * Math.min(1, n - j) });
        }
        if (meet > 0.6) {
          const g1 = clamp((meet - 0.6) / 0.4);
          q.solid(Pen.oval(X(m), base[1], 13), { fill: "key", p: g1 * vis, shade: 0, w: 3.5 });
          const left = X(m) > x1 - 170;
          q.text(`平均 ${kit.num(m)}`, X(m) + (left ? -24 : 24), base[1] + 24, { s: 28, al: left ? "right" : "left", c: "key", wt: 800, p: g1 * vis, halo: 7 });
        }
      }
      /* 下：一回回的平均数。最高的那一格差不多顶到上沿；越窄堆得越高 */
      const H = this.heap(o, n, r),
        next = this.heap(o, n, Math.min(g.times, r + 1)),
        most = lerp(Math.max(0, ...H.values()), Math.max(0, ...next.values()), f),
        full = base[2] - base[1] - 56,
        unit = Math.min(26, (full * clamp(0.5 + 0.055 * Math.sqrt(n), 0.5, 1)) / Math.max(1, most)),
        bx = ((x1 - x0) / (hi - lo)) * S.bw,
        show = on("平均数") * seg(a, 0.8, 1);
      const spot = v => Math.floor((v - lo) / S.bw + 1e-9),
        lx = b => x0 + b * bx;
      for (const [b, c] of H) {
        const l = lx(b),
          pts = slab(l, l + bx, base[2] - c * unit * show, base[2]);
        if (b < 0 || l > x1) continue;
        q.fill(pts, { c: q.col("flow", "soft") });
        q.line(pts, { c: "flow", w: 2.6, rough: 0, a: show });
        if (unit > 9) for (let i = 1; i < c; i++) q.line([[l, base[2] - i * unit], [l + bx, base[2] - i * unit]], { c: "flow", w: 2, rough: 0, a: show });
      }
      if (go && f > 0.66) {
        const m = this.avg(S, r, n),
          b = spot(m),
          u = seg(f, 0.66, 0.97);
        q.solid(Pen.oval(lerp(X(m), lx(b) + bx / 2, u), lerp(base[1], base[2] - ((H.get(b) || 0) + 0.5) * unit, u * u), lerp(13, Math.max(5, Math.min(bx, unit) / 2), u ** 4)), { fill: "key", shade: 0, w: 3 });
      } else if (r > 0 && show > 0.9) {
        const b = spot(this.avg(S, r - 1, n)),
          y = base[2] - (H.get(b) || 0) * unit;
        if (fast < 0.5 && unit > 9) q.fill(slab(lx(b), lx(b) + bx, y, y + unit), { c: "key" });
      }
      const nor = V(o, "正态.on", t),
        se = S.sd / Math.sqrt(n);
      if (nor > 0 && r > 0) {
        const hb = LE.hot(o, t, "正态"),
          pts = Array.from({ length: 121 }, (_, i) => S.mu + (i / 15 - 4) * se).filter(v => v >= lo && v <= hi).map(v => [X(v), base[2] - r * S.bw * bell(v, S.mu, se) * unit]);
        q.line(pts, { c: hb.u > 0.4 ? "key" : "ink", w: 5, dash: [14, 10], p: nor, rough: 0 });
      }
      /* 左边：这一层叫什么、散多开 */
      const lab = (i, lines) => {
        const h = LE.hot(o, t, LAYER[i]),
          fs = W < 240 ? 27 : 30,
          x = -g.w / 2 + 6,
          L = LE.wrap(g.given[i], fs, W - 22),
          y = (i ? base[i - 1] : top - 26) + (i === 1 ? 34 : 42);
        L.forEach((s, j) => {
          kit.swash(q, x + LE.measure(s, fs) / 2, y + j * fs * 1.25 + 1, LE.measure(s, fs) + 12, fs * 1.3, h, 8);
          q.text(s, x, y + j * fs * 1.25, { s: fs, al: "left", wt: 800, p: seg(a, 0.2 + i * 0.15, 0.6 + i * 0.15) });
        });
        lines.filter(Boolean).forEach(([s, c], j) => q.text(s, x, y + (L.length - 1) * fs * 1.25 + 36 + j * 33, { s: 25, al: "left", wt: c ? 800 : 600, c: c || "mute", a: seg(a, 0.6, 1) }));
      };
      const mine = cur >= 0 && (!go || f > 0.5) ? S.xs.subarray(cur * S.m, cur * S.m + Math.round(n)) : [],
        mm = mine.length ? mine.reduce((p, c) => p + c, 0) / mine.length : 0;
      lab(0, [[`标准差 ${kit.num(S.sd)}`, "ink"]]);
      lab(1, [[`抽 ${Math.round(n)} 个`], mine.length > 1 && [`标准差 ${kit.num(Math.sqrt(mine.reduce((p, c) => p + (c - mm) ** 2, 0) / (mine.length - 1)))}`, "ink"]]);
      lab(2, [[`做了 ${r} 回`], r > 9 && [`标准误 ${kit.num(N0.se)}`, "flow"], r > 9 && [`${kit.num(S.sd)} ÷ √${Math.round(n)} = ${kit.num(S.sd / Math.sqrt(Math.round(n)))}`]]);
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
    },
    moving: (o, t) => Math.abs(LE.parts.sample.turns(o, t) - LE.parts.sample.turns(o, t - 0.1)) > 1e-6,
    reads(o, t) {
      const L = this.now(o, t),
        S = o.sim;
      return { 总体平均: S.mu, 总体标准差: S.sd, 标准误: S.sd / Math.sqrt(L.n), 实测标准误: L.se };
    },
    tell(o, t) {
      const L = this.now(o, t),
        S = o.sim;
      return `总体平均 ${kit.num(S.mu)}、标准差 ${kit.num(S.sd)}；一回抽 ${Math.round(L.n)} 个，做了 ${L.r} 回${L.r > 1 ? `，这些平均数的标准差（标准误）实测 ${kit.num(L.se)}，按 σ÷√n 算是 ${kit.num(S.sd / Math.sqrt(L.n))}` : ""}`;
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g,
        S = o.sim;
      strange(o, say, "x pop n times names seed done");
      const ok = kit.axisOk(s.x, say, "横轴 x");
      if (!s.pop) return say("error", '没写 pop（总体长什么样）：写 "exp(0.1)"、"normal(170, 6)"，或者一串数 [1, 2, 3, 4, 5, 6]（每次从里面随便抽一个）');
      if (g.raw ? g.raw.length < 2 : g.C.bad) return say("error", `pop：${g.raw ? "一串数至少要两个" : g.C.bad}`);
      if (s.names && !(Array.isArray(s.names) && s.names.length === 3)) say("error", 'names 要正好三个，从上到下：["全城的等待", "今天抽到的", "每天的平均"]');
      const ns = states(o, film).map(v => v("n"));
      if (Math.min(...ns) < 1 || Math.max(...ns) > 500) say("error", "n（一回抽几个）要在 1 到 500 之间");
      const seen = states(o, film).map(v => v("done"));
      if (Math.max(...seen) <= 0) say("warn", `一回都没抽过，中间和下面两层一直空着：让它动起来，先 "图.done 1" 看清一回，再 "图.done ${g.times}"`);
      if (Math.max(...seen) > g.times) say("warn", `done 拧到了 ${Math.max(...seen)}，可 times 只有 ${g.times}：把 times 写大`);
      for (const k of o.tr.done.k) if (k.short) say("warn", `${k.short[0]}太短，来不及做到第 ${k.to} 回：给这句加 "hold": ${Math.ceil(k.short[1] + 0.4)}`);
      if (!ok || !S.c || g.C.items[0].K === KIN.t) return;
      const lost = 1 - S.c.F(g.x[2]) + S.c.F(g.x[1] - 0.01);
      if (lost > 0.04) say("warn", `总体有 ${kit.pct(lost)} 落在横轴外面：把 x 的范围写宽`);
    },
  });

  /* ═════ 三、groups 几组比较 ═════
   * F 值就是一句话：组和组之间差多远，是组里面散多开的几倍。split 把每个点到总平均的距离，拆成这两截 */
  part("groups", {
    glow: true,
    inline: { w: 820, h: 540 },
    z: 1,
    grow: 1.5,
    pace: { split: 2.4, spread: 1.6, shift: 1.4 },
    make(s) {
      const w = s.w || 1200,
        h = s.h || 640,
        y = span(s.y),
        src = s.groups && typeof s.groups === "object" && !Array.isArray(s.groups) ? Object.entries(s.groups) : [],
        P = w < 900 ? 190 : 290,
        B = { x0: -w / 2 + 78, x1: w / 2 - P - 112, y0: h / 2 - 52, y1: -h / 2 + head(s) + 62 },
        cw = (B.x1 - B.x0) / Math.max(1, src.length),
        props = { split: 0, spread: 1, "距离.on": 0, "F.on": 1, "总平均.on": 1 };
      const L = src.map(([name, v], i) => {
        const d = Array.isArray(v) ? v.filter(isNum) : [],
          r = rng("组" + name),
          seat = d.map((_, j) => j).map(j => [r(), j]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
        props[name + ".shift"] = 0;
        const step = Math.min(38, (cw - 78) / Math.max(1, d.length));
        return { name, d, m: d.length ? sum(d) / d.length : 0, cx: B.x0 + cw * (i + 0.5) - 16, xs: d.map((_, j) => (seat[j] - (d.length - 1) / 2) * step), half: (Math.max(0, d.length - 1) * step) / 2 + 16, step };
      }).filter(g => g.d.length);
      return { w, h, y, L, P, B, cw, fs: 24, props, alias: { 离差: "距离" } };
    },
    /* 此刻的点，和从点里算出来的一切 */
    calc(o, val) {
      const L = o.g.L.map(g => ({ g, m: g.m + val(g.name + ".shift"), v: g.d.map(x => g.m + val(g.name + ".shift") + (x - g.m) * val("spread")) })),
        n = sum(L.map(g => g.v.length)),
        all = sum(L.map(g => sum(g.v))) / (n || 1),
        a = Math.max(1, L.length - 1),
        b = Math.max(1, n - L.length),
        msb = sum(L.map(g => g.v.length * (g.m - all) ** 2)) / a,
        msw = sum(L.map(g => sum(g.v.map(x => (x - g.m) ** 2)))) / b,
        F = msw > 1e-12 ? msb / msw : Infinity;
      return { L, n, all, a, b, msb, msw, F, p: F === Infinity ? 0 : 1 - KIN.f.F(F, a, b) };
    },
    hears: s => LE.parts.groups.make(s).L.map(g => [g.name, g.name]).concat([["总平均", "总平均"], ["组间", "组间"], ["组和组之间", "组间"], ["组内", "组内"], ["组里面", "组内"], ["F值", "F"], ["F 值", "F"], ["P值", "F"], ["P 值", "F"]]),
    spots: o => [...o.g.L.map(g => g.name), "总平均", "组间", "组内", "距离", "F"],
    lights: (o, p) => (p === "split" ? null : p === "spread" ? "组内" : p.startsWith("距离") ? null : undefined),
    Y: (o, v) => {
      const { B, y } = o.g;
      return lerp(B.y0, B.y1, clamp((v - y[1]) / (y[2] - y[1]), -0.03, 1.05));
    },
    /* 右边那两根柱子：谁高谁顶到头，另一根照比例 */
    bars(o, S) {
      const { w, h, P } = o.g,
        cx = w / 2 - P / 2 - 6,
        y0 = h / 2 - 176,
        H = h - 176 - head(o.spec) - 60,
        M = Math.max(S.msb, S.msw, 1e-9),
        bw = P * 0.3;
      return [["组间", S.msb, cx - P * 0.23], ["组内", S.msw, cx + P * 0.23]].map(([k, v, x]) => ({ k, v, x, y0, bw, h: (v / M) * H }));
    },
    box(o, key, t) {
      const S = this.calc(o, n => V(o, n, t)),
        { B, w, h, P, cw } = o.g,
        g = S.L.find(x => x.g.name === key);
      if (g) {
        const ys = g.v.map(v => this.Y(o, v)),
          a = Math.min(...ys) - 22;
        return { x: g.g.cx + 14, y: (a + Math.max(...ys) + 22) / 2, w: Math.min(cw, 2 * g.g.half + 90), h: Math.max(...ys) + 22 - a };
      }
      if (key === "总平均") return { x: (B.x0 + B.x1) / 2 + 50, y: this.Y(o, S.all), w: B.x1 - B.x0 + 100, h: 50 };
      if (key === "距离") return { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, w: B.x1 - B.x0, h: B.y0 - B.y1 };
      if (key === "F") return { x: w / 2 - P / 2 - 6, y: h / 2 - 70, w: P, h: 130 };
      const b = this.bars(o, S).find(b => b.k === key);
      return b ? { x: b.x, y: b.y0 - b.h / 2, w: b.bw + 24, h: Math.max(30, b.h) + 80 } : null;
    },
    draw(q, o, t, a) {
      const g = o.g,
        { B, P } = g,
        S = this.calc(o, n => V(o, n, t)),
        Y = v => this.Y(o, v),
        sp = clamp(V(o, "split", t)),
        /* split 前四分之一：先从总平均拉一根线到每个点；剩下的：线在“组平均”那里断开，分成两截 */
        far = Math.max(V(o, "距离.on", t), clamp(sp * 4)),
        cut = ease.io(clamp((sp - 0.25) / 0.75)),
        hb = LE.hot(o, t, "组间"),
        hw = LE.hot(o, t, "组内"),
        ha = LE.hot(o, t, "总平均"),
        one = Math.abs(hb.u - hw.u) > 0.4, // 两截一起亮的时候颜色不动，不然分不清谁是谁
        ga = V(o, "总平均.on", t) * seg(a, 0.6, 1),
        yA = Y(S.all);
      kit.axes(q, B, null, g.y, a, {});
      q.line([[B.x0, B.y0], [(B.x0 + B.x1) / 2, B.y0], [B.x1, B.y0]], { w: 4.5, p: ease.io(seg(a, 0, 0.6)), rough: 0.6 });
      if (ga > 0) {
        q.line([[B.x0, yA], [B.x1 + 14, yA]], { c: ha.u > 0.4 ? "key" : "mute", w: 4 + 2 * ha.u, dash: [14, 10], p: ga, rough: 0 });
        kit.swash(q, B.x1 + 66, yA, 104, 72, ha);
        q.text("总平均", B.x1 + 66, yA - 16, { s: 26, c: ha.u > 0.4 ? "key" : "mute", p: ga });
        q.text(kit.num(S.all), B.x1 + 66, yA + 16, { s: 28, wt: 800, c: ha.u > 0.4 ? "key" : "ink", p: ga });
      }
      S.L.forEach((G, i) => {
        const k = G.g,
          h = LE.hot(o, t, k.name),
          p = seg(a, 0.2 + (0.4 * i) / S.L.length, 0.65 + (0.35 * i) / S.L.length),
          yM = Y(G.m),
          off = cut * Math.min(7, k.step * 0.24);
        kit.swash(q, k.cx, B.y0 + 30, LE.measure(k.name, 30) + 20, 40, h);
        q.text(k.name, k.cx, B.y0 + 30, { s: 30, wt: 800, p: seg(a, 0.1, 0.5) });
        G.v.forEach((v, j) => {
          const x = k.cx + k.xs[j],
            y = Y(v),
            at = lerp(y, yM, cut),
            f = clamp(far * 1.6 - (0.6 * j) / G.v.length) * p;
          if (f <= 0) return;
          q.line([[x - off, yA], [x - off, lerp(yA, at, f)]], { c: one && hb.u > 0.4 ? "key" : cut > 0.05 ? "flow" : "mute", w: Math.min(5, k.step * 0.3) + 3 * hb.u, rough: 0 });
          if (cut > 0.02) q.line([[x + off, at], [x + off, y]], { c: one && hw.u > 0.4 ? "key" : "ink", w: Math.min(5, k.step * 0.3) + 3 * hw.u, rough: 0, a: 0.85 });
        });
        const c = h.u > 0.4 ? h.c : "ink",
          u = ease.io(seg(p, 0.6, 1));
        q.line([[k.cx - k.half, yM], [k.cx, yM], [k.cx + k.half, yM]], { w: 7, c, p: u, rough: 0.4 });
        q.text(kit.num(G.m), k.cx + k.half + 10, yM, { s: 28, wt: 800, al: "left", c, p: u, halo: 7 });
        G.v.forEach((v, j) => {
          const f = ease.back(clamp(p * 2 - (0.9 * j) / G.v.length));
          if (f > 0) q.solid(Pen.oval(k.cx + k.xs[j], Y(v), Math.max(0.5, Math.min(11, Math.max(5, k.step * 0.36)) * f)), { fill: h.u > 0.4 ? "key" : "card", w: 3.5, shade: 0, rough: 0.5 });
        });
      });
      const on = V(o, "F.on", t) * seg(a, 0.6, 1);
      if (on > 0) {
        const hf = LE.hot(o, t, "F"),
          cx = g.w / 2 - P / 2 - 6,
          fs = P < 250 ? 24 : 26;
        for (const b of this.bars(o, S)) {
          const h = b.k === "组间" ? hb : hw,
            c = b.k === "组间" ? "flow" : "ink",
            y = b.h * ease.out(on);
          kit.swash(q, b.x, b.y0 + 24, 76, 38, h);
          if (y > 1) q.solid(Pen.rect(b.x, b.y0 - y / 2, b.bw, y, 4), { fill: q.col(one && h.u > 0.4 ? "key" : c, "soft"), c: one && h.u > 0.4 ? "key" : c, w: 4, shade: 0 });
          q.text(b.k, b.x, b.y0 + 24, { s: 28, wt: 800, c, p: on });
          q.text(kit.num(b.v, 1), b.x, b.y0 - y - 20, { s: 26, c, p: on });
        }
        q.line([[cx - P / 2 + 6, B.y0 - 124], [cx + P / 2 - 6, B.y0 - 124]], { w: 4, p: on });
        kit.swash(q, cx, g.h / 2 - 78, P - 6, 58, hf);
        q.text(`F = ${S.F > 9999 ? "极大" : kit.num(S.F)}`, cx, g.h / 2 - 78, { s: P < 250 ? 36 : 42, wt: 800, c: hf.u > 0.4 ? "key" : "ink", p: on });
        q.text(`P 值 ${S.p < 1e-4 ? "不到 0.01%" : kit.pct(S.p)}`, cx, g.h / 2 - 34, { s: fs, c: "mute", p: on });
      }
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
    },
    reads(o, t) {
      const S = this.calc(o, n => V(o, n, t));
      return Object.assign({ 总平均: S.all, 组间: S.msb, 组内: S.msw, F: S.F, P值: S.p }, Object.fromEntries(S.L.map(g => [g.g.name + ".平均", g.m])));
    },
    tell(o, t) {
      const S = this.calc(o, n => V(o, n, t));
      return `${S.L.map(g => `${g.g.name}平均 ${kit.num(g.m)}`).join("，")}；总平均 ${kit.num(S.all)}；组间均方 ${kit.num(S.msb)}，组内均方 ${kit.num(S.msw)}，F = ${kit.num(S.F)}（自由度 ${S.a} 和 ${S.b}），P 值 ${kit.pct(S.p)}`;
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g;
      strange(o, say, "y groups");
      const ok = kit.axisOk(s.y, say, "纵轴 y"),
        src = s.groups && !Array.isArray(s.groups) ? Object.entries(s.groups) : [];
      if (src.length < 2) return say("error", '至少要两组才比得了：写 "groups": { "甲班": [62, 70, 75], "乙班": [80, 84, 91] }');
      names(say, src.map(x => x[0]));
      for (const [n, v] of src) {
        if (!Array.isArray(v) || !v.length || v.some(x => !isNum(x))) say("error", `${n} 要写成一串原始的数，像 [62, 70, 75]。平均和 F 值由引擎算，不用给`);
        else if (v.length < 2) say("error", `${n} 只有一个数，看不出组里面散多开：至少两个`);
        else if (v.length > 24) say("warn", `${n} 有 ${v.length} 个点，挤在一起看不清：每组 5 到 15 个就够`);
      }
      if (src.length > 5) say("warn", `${src.length} 组太挤，最多五组`);
      if (!ok) return;
      let lo = 1e9,
        hi = -1e9;
      for (const val of states(o, film)) for (const G of this.calc(o, val).L) for (const v of G.v) ((lo = Math.min(lo, v)), (hi = Math.max(hi, v)));
      if (lo < g.y[1] || hi > g.y[2]) say("warn", `点会跑出纵轴（最低 ${kit.num(lo)}，最高 ${kit.num(hi)}）：把 y 写成 ["${s.y[0]}", ${Math.floor(Math.min(lo, g.y[1]))}, ${Math.ceil(Math.max(hi, g.y[2]))}]`);
    },
  });

  /* ═════ 四、series 时间序列 ═════
   * 线有四种：原始数据；avg 滑动平均；like 照着另一条平行走的“本来会怎样”；sum 几条加起来。
   * 格子从 1 数起，画到第 u 格就是第 u 个数刚好画完 */
  part("series", {
    glow: true,
    inline: { w: 760, h: 520 },
    z: 1,
    grow: 1.6,
    pace: { split: 2.2, win: 1.8 },
    make(s) {
      const w = s.w || 1240,
        axis = Array.isArray(s.x) && s.x.length >= 3 && isNum(s.x[1]) && isNum(s.x[2]),
        X = axis ? Array.from({ length: clamp(Math.round(s.x[2] - s.x[1]) + 1, 2, 400) }, (_, i) => String(s.x[1] + i)) : Array.isArray(s.x) ? s.x.map(String) : ["1", "2"],
        src = s.lines && typeof s.lines === "object" && !Array.isArray(s.lines) ? Object.entries(s.lines) : [],
        n = X.length,
        where = v => (isNum(v) ? v : X.indexOf(String(v)) + 1),
        props = { upto: n, split: 0 };
      let hue = 0;
      const L = src.map(([name, v]) => {
        const d = Array.isArray(v) ? { data: v } : v && typeof v === "object" ? v : { data: [] },
          kind = d.avg ? "avg" : d.like ? "like" : d.sum ? "sum" : "raw",
          q = Object.assign({ name, kind }, d);
        props[name + ".on"] = 1;
        if (kind === "avg") Object.assign(props, { [name + ".win"]: isNum(d.win) ? d.win : 3, [name + ".late"]: 0 });
        if (kind === "like") q.at = where(d.at);
        q.hue = (s.colors || {})[name] || (kind === "avg" ? "flow" : kind === "like" ? null : HUE[hue++ % HUE.length]);
        return q;
      });
      const by = new Map(L.map(l => [l.name, l]));
      for (const l of L) if (!l.hue) l.hue = (by.get(l.of) || {}).hue || "mute";
      const merged = new Set(L.filter(l => l.kind === "sum" && !l.show).flatMap(l => [].concat(l.sum)));
      for (const l of L) if (merged.has(l.name) && !(s.colors || {})[l.name]) l.hue = "flow"; // 拆出来的几份各占一条轨，不用靠颜色分
      const own = [...L.filter(l => l.kind === "sum"), ...L.filter(l => l.kind === "raw")],
        h = s.h || (merged.size > 2 ? 720 : 640), // 要拉开成好几条轨的，高一点
        lane = new Map(own.map((l, i) => [l.name, i])),
        base = (l, deep = 0) => (!l || deep > 9 ? 0 : lane.has(l.name) ? lane.get(l.name) : base(by.get(l.avg || l.of), deep + 1)); // 算出来的线，跟它靠着的那条待在一条轨上
      for (const l of L) l.lane = base(l);
      const y = span(s.y),
        tag = Math.max(...L.map(l => LE.measure(l.name + " 0000", 28)), 60) + 26,
        M = Object.entries(s.marks || {}).map(([name, v]) => ((props[name + ".on"] = 1), { name, at: where(v) })),
        B = { x0: -w / 2 + 84, x1: w / 2 - Math.min(tag, w * 0.34), y0: h / 2 - (axis ? 92 : 56), y1: -h / 2 + head(s) + (M.length ? 104 : 62) };
      return { w, h, X, n, L, by, y, M, B, lanes: own, merged, axis, fs: 24, props };
    },
    /* 每条线在每一格的数。avg 只能用这一格和它前面的几格，所以天生慢半拍 */
    table(o, val) {
      const g = o.g,
        T = new Map(),
        get = (name, deep = 0) => {
          if (T.has(name)) return T.get(name);
          const l = g.by.get(name);
          let A = new Array(g.n).fill(NaN);
          if (l && deep < 9) {
            if (l.kind === "raw") A = A.map((_, i) => (isNum((l.data || [])[i]) ? l.data[i] : NaN));
            else if (l.kind === "sum") A = [].concat(l.sum).map(n => get(n, deep + 1)).reduce((p, c) => p.map((v, i) => v + c[i]), A.map(() => 0));
            else if (l.kind === "like") {
              const [P, Q] = [get(l.like, deep + 1), get(l.of, deep + 1)];
              A = A.map((_, i) => (i + 1 >= l.at ? Q[l.at - 1] + P[i] - P[l.at - 1] : NaN));
            } else {
              const S = get(l.avg, deep + 1),
                w = Math.max(1, val(l.name + ".win"));
              A = A.map((_, i) => {
                if (i + 1 < w - 1e-9) return NaN;
                let s = 0;
                for (let k = 0; k < w; k++) s += (S[i - k] || 0) * Math.min(1, w - k);
                return s / w;
              });
            }
          }
          T.set(name, A);
          return A;
        };
      g.L.forEach(l => get(l.name));
      return T;
    },
    lay(o, val) {
      const g = o.g,
        { B, y, n } = g,
        T = this.table(o, val),
        s = ease.io(clamp(val("split"))),
        K = g.lanes.length || 1,
        X = i => lerp(B.x0 + 26, B.x1 - 14, (i - 1) / Math.max(1, n - 1)),
        Y0 = v => lerp(B.y0, B.y1, (v - y[1]) / (y[2] - y[1])),
        lim = g.lanes.map(l => {
          const A = T.get(l.name).filter(isNum);
          return A.length ? [Math.min(...A), Math.max(...A)] : [0, 1];
        }),
        /* 拉开以后每条轨用同一把尺，起伏大的分到的地方就大：谁在里面闹得凶，一眼就能比 */
        all = B.y0 - B.y1 + 24,
        gap = Math.min(54, (all / K) * 0.6),
        k = Math.min((B.y0 - B.y1) / (y[2] - y[1]), (all - gap * K) / Math.max(1e-9, sum(lim.map(([a, b]) => b - a)))),
        air = (all - sum(lim.map(([a, b]) => (b - a) * k))) / K, // 每条轨上下留的空
        top = lim.map((_, i) => B.y1 - 24 + i * air + sum(lim.slice(0, i).map(([a, b]) => (b - a) * k))),
        Yk = (i, v) => top[i] + air / 2 + (lim[i][1] - v) * k;
      const upto = clamp(val("upto"), 0, n),
        at = (A, u) => {
          const i = Math.floor(u);
          return u - i < 1e-6 ? A[i - 1] : lerp(A[i - 1], A[i], u - i);
        };
      const sumOf = l => g.L.find(x => x.kind === "sum" && [].concat(x.sum).includes(l.name));
      const L = g.L.map(l => {
        const A = T.get(l.name),
          hid = g.merged.has(l.name), // 还没拉开时，它藏在总线里
          up = hid && sumOf(l) ? T.get(sumOf(l).name) : A,
          pt = u => [X(u), lerp(Y0(at(up, u)), Yk(l.lane, at(A, u)), s)],
          from = A.findIndex(isNum) + 1,
          last = n - A.slice().reverse().findIndex(isNum),
          to = Math.min(upto, last),
          P = [];
        if (from && to >= from) {
          for (let i = from; i <= to + 1e-9; i++) P.push(pt(i));
          if (to % 1 > 1e-6) P.push(pt(to));
        }
        const P2 = []; // 原始数据里还没画到的那一截
        if (l.kind === "raw" || l.kind === "sum") for (let i = Math.max(from, Math.floor(to)); from && i <= last; i++) P2.push(pt(Math.max(i, Math.min(to, last), from)));
        const whole = L => L.filter(p => isNum(p[1])); // 中间缺数的格，跳过去连
        return { l, A, P: whole(P), P2: to < last ? whole(P2) : [], from, to, v: whole(P).length ? at(A, to) : NaN, on: val(l.name + ".on"), fade: hid ? clamp(s * 4) : 1 };
      });
      /* 名字跟在线头后面。挤到一起的，上下让开 */
      const tags = L.map(d => {
          const e = d.P[d.P.length - 1] || [X(1), Y0(y[1])];
          return { id: d.l.name, x: e[0] + 16, y: e[1], home: e[0] + 16, on: d.on * d.fade * (d.P.length ? 1 : 0) };
        }),
        O = tags.filter(q => q.on > 0.3).sort((p, q) => p.y - q.y);
      for (let r = 0; r < 20; r++)
        for (let i = 1; i < O.length; i++) {
          const lap = 46 - (O[i].y - O[i - 1].y); // 橙色底高 37，再给描边留点空
          if (lap > 0 && Math.abs(O[i].x - O[i - 1].x) < 150) ((O[i].y += lap / 2), (O[i - 1].y -= lap / 2));
        }
      return { T, L, X, Y0, Yk, s, k, lim, top, tags, upto, at };
    },
    hears(s) {
      const g = LE.parts.series.make(s);
      return [...g.L.map(l => l.name), ...g.M.map(m => m.name)].map(n => [n, n]).concat(g.axis ? [] : g.X.map((x, i) => [x, "格" + (i + 1)]));
    },
    spots: o => [...o.g.L, ...o.g.M].map(l => l.name),
    lights: (o, p) => (p === "upto" || p === "split" ? null : undefined),
    box(o, key, t) {
      const g = o.g,
        { B } = g,
        m = g.M.find(m => m.name === key),
        c = String(key).match(/^格(\d+)$/),
        x = i => lerp(B.x0 + 26, B.x1 - 14, (i - 1) / Math.max(1, g.n - 1));
      if (m || c) return { x: x(m ? m.at : +c[1]), y: (B.y0 + B.y1) / 2 + (m ? -20 : 20), w: 56, h: B.y0 - B.y1 + 50 };
      const S = this.lay(o, n => V(o, n, t)),
        i = S.L.findIndex(d => d.l.name === key);
      if (i < 0) return null;
      const P = S.L[i].P.concat([[S.tags[i].x + 60, S.tags[i].y]]);
      return LE.union(P.map(p => ({ x: p[0], y: p[1], w: 30, h: 30 })));
    },
    draw(q, o, t, a) {
      const g = o.g,
        { B, n } = g,
        S = glide(o, t, v => this.lay(o, v)),
        { X, Y0, s } = S,
        grow = ease.io(seg(a, 0.25, 0.9)),
        lit = seg(a, 0.75, 1),
        every = Math.max(1, Math.ceil((Math.max(...g.X.map(x => LE.measure(x, 26))) + 18) / ((X(n) - X(1)) / Math.max(1, n - 1))));
      g.X.forEach((x, i) => {
        const h = LE.hot(o, t, "格" + (i + 1));
        if (h.u > 0) q.fill(Pen.rect(X(i + 1), (B.y0 + B.y1) / 2 + 22, Math.min(80, (X(2) - X(1)) * 0.92), B.y0 - B.y1 + 60, 12), { c: q.col(h.c, "soft"), a: h.u * 0.7 });
        if (i % every && h.u < 0.3) return;
        q.text(x, X(i + 1), B.y0 + 28, { s: 26, wt: h.u > 0.4 ? 800 : 600, c: h.u > 0.4 ? h.c : "mute", p: seg(a, 0.3, 0.7) });
      });
      q.arrow([[B.x0 - 4, B.y0], [(B.x0 + B.x1) / 2, B.y0], [B.x1 + 10, B.y0]], { p: ease.io(seg(a, 0, 0.6)), w: 4.5, rough: 0.6, hs: 17 });
      if (g.axis) q.text(o.spec.x[0], (B.x0 + B.x1) / 2, B.y0 + 66, { s: 28, p: seg(a, 0.4, 0.8) });
      q.c.save();
      q.c.globalAlpha *= 1 - s;
      if (s < 1) kit.axes(q, B, null, g.y, a, {});
      q.c.restore();
      /* 拉开以后，每条轨画一根自己的零线，或者标上自己的高低 */
      if (s > 0.02)
        g.lanes.forEach((l, i) => {
          const on = s * V(o, l.name + ".on", t),
            [lo, hi] = S.lim[i],
            zero = lo < 0 && hi > 0,
            px = (hi - lo) * S.k,
            two = v => q.text((zero && v > 0 ? "+" : "") + kit.num(v), B.x0 - 14, S.Yk(i, v), { s: 24, wt: 600, al: "right", c: "mute", a: on });
          if (i) q.line([[B.x0 - 70, S.top[i]], [B.x1, S.top[i]]], { c: "lead", w: 2, a: 0.7 * on, rough: 0 });
          if (zero) q.line([[B.x0, S.Yk(i, 0)], [B.x1 - 14, S.Yk(i, 0)]], { c: "mute", w: 2.4, dash: [7, 9], a: on, rough: 0 });
          (zero ? (px > 62 ? [hi, 0, lo] : [0]) : px > 30 ? [hi, lo] : [hi]).forEach(two);
        });
      for (const m of g.M) {
        const h = LE.hot(o, t, m.name),
          p = V(o, m.name + ".on", t) * lit;
        if (!(m.at >= 1)) continue;
        q.line([[X(m.at), B.y0], [X(m.at), B.y1 - 34]], { c: h.u > 0.4 ? h.c : "ink", w: 3.5 + 2 * h.u, dash: [12, 9], p, rough: 0 });
        kit.swash(q, X(m.at), B.y1 - 56, LE.measure(m.name, 28) + 16, 38, h);
        q.text(m.name, X(m.at), B.y1 - 56, { s: 28, p, c: h.u > 0.4 ? h.c : "ink" });
      }
      const inked = L => {
        let c = 0;
        return L.map((p, i) => (c += i ? Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0));
      };
      const base0 = q.c.globalAlpha;
      for (const d of S.L) {
        d.hot = LE.hot(o, t, d.l.name);
        d.p = grow * d.on;
        /* 还没讲到的那一截先用铅笔画着，整条的样子一直在 */
        if (d.p > 0 && d.P2.length > 1) q.line(d.P2.flatMap(p => [p, p]), { c: "lead", w: 3, p: d.p, rough: 0, a: 0.75 });
        if (d.l.kind === "avg" && d.p > 0) this.pane(q, o, S, d, t, lit);
      }
      S.L.forEach(d => {
        const { l, P } = d;
        q.c.globalAlpha = base0 * d.fade;
        if (d.p <= 0 || !P.length) return;
        const dash = l.kind === "like" ? [13, 11] : null,
          back = g.L.some(x => x.kind === "avg" && x.avg === l.name) && l.kind === "raw", // 有了滑动平均，原始的线画细一点
          Q = P.flatMap(p => [p, p]); // 每个点写两遍，折线的角才是尖的
        if (P.length > 1) {
          halo(q, Q, d.hot, d.p);
          q.line(Q, { c: l.hue, w: back ? 3.5 : 6.5, p: d.p, dash, rough: 0, a: l.kind === "like" ? 0.85 : 1 });
        }
        if (n <= 26 && l.kind === "raw") {
          const D = inked(P),
            all = D[D.length - 1] || 1;
          P.forEach((p, j) => {
            if (j === P.length - 1 && d.to % 1 > 1e-6) return;
            const f = clamp((d.p * all - D[j]) / 30 + (d.p >= 1 ? 1 : 0));
            q.fill(Pen.oval(p[0], p[1], (back ? 7 : 8) * ease.back(f || 0.001)), { c: l.hue });
          });
        }
        if (S.upto < n && d.to === S.upto) q.solid(Pen.oval(...P[P.length - 1], 10), { fill: "key", shade: 0, w: 3.5, p: lit });
      });
      /* 名字的橙色底先画完，再写字，后一个的底才不会盖掉前一个的字 */
      const lie = (d, i) => {
        const k = S.tags[i],
          far = d.P.length && Math.abs(k.y - d.P[d.P.length - 1][1]) > 30;
        return { k, far, x: k.x + (far ? 10 : 4), nw: LE.measure(d.l.name, 28) };
      };
      S.L.forEach((d, i) => {
        const { k, x, nw } = lie(d, i);
        if (d.P.length && lit * d.on > 0) kit.swash(q, x + nw / 2, k.y + 1, nw + 14, 37, d.hot, 8);
      });
      S.L.forEach((d, i) => {
        const { k, far, x, nw } = lie(d, i),
          p = lit * d.on;
        if (!d.P.length || p <= 0) return;
        q.c.globalAlpha = base0 * d.fade;
        const e = d.P[d.P.length - 1];
        if (d.l.kind === "like" && d.to > d.l.at) this.gap(q, S, d, S.L.find(x => x.l.name === d.l.of), seg(p, 0.7, 1));
        if (far) q.line([[e[0] + 8, e[1]], [k.x + 2, k.y]], { c: "mute", w: 2.6, p, rough: 0 });
        q.text(d.l.name, x, k.y, { s: 28, al: "left", wt: 800, c: d.l.hue, p, halo: 7 });
        q.text(kit.num(d.v, 1), x + nw + 10, k.y, { s: 27, al: "left", wt: 600, c: d.l.hue, p: seg(p, 0.5, 1), halo: 7 });
        if (d.l.kind === "avg") this.late(q, o, S, d, t);
      });
      q.c.globalAlpha = base0;
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
    },
    /* 正在被平均的那几格：一块框，框里拉平的那条线，右端就是这一刻的平均 */
    pane(q, o, S, d, t, lit) {
      const w = Math.max(1, V(o, d.l.name + ".win", t)),
        on = d.on * lit * Math.max(clamp((o.g.n - S.upto) / 0.4), d.hot.u);
      if (on <= 0 || !d.P.length || d.to < w) return;
      const e = d.P[d.P.length - 1],
        half = (S.X(2) - S.X(1)) / 2,
        x0 = S.X(d.to - w + 1) - half * 0.8,
        x1 = S.X(d.to) + half * 0.8,
        src = S.L.find(x => x.l.name === d.l.avg),
        ys = src ? src.P.filter(p => p[0] > x0 && p[0] < x1).map(p => p[1]) : [],
        near = src ? src.P.filter(p => p[0] > x0 && p[0] < x1) : [],
        a = Math.min(e[1], ...ys) - 24,
        b = Math.max(e[1], ...ys) + 24;
      q.fill(Pen.rect((x0 + x1) / 2, (a + b) / 2, x1 - x0, b - a, 12), { c: q.col("key", "soft"), a: 0.75 * on });
      q.line(Pen.rect((x0 + x1) / 2, (a + b) / 2, x1 - x0, b - a, 12), { c: "key", w: 3, close: true, a: on, rough: 0.4 });
      q.line([[x0 + 4, e[1]], [e[0], e[1]]], { c: "key", w: 4, dash: [9, 8], a: on, rough: 0 });
      for (const p of near) q.fill(Pen.oval(p[0], p[1], 15), { c: "key", a: 0.5 * on });
    },
    /* 平均线的顶比真的顶晚几格：两个顶各拉一根线，中间一支箭头 */
    late(q, o, S, d, t) {
      const p = V(o, d.l.name + ".late", t),
        src = S.L.find(x => x.l.name === d.l.avg),
        top = x => x.A.reduce((b, v, i) => (i + 1 <= S.upto + 1e-6 && isNum(v) && (b < 0 || v > x.A[b]) ? i : b), -1);
      if (p <= 0 || !src) return;
      const [i, j] = [top(src), top(d)],
        [a, b] = [S.X(i + 1), S.X(j + 1)],
        y = Math.min(S.Y0(src.A[i]), S.Y0(d.A[j])) - 46;
      if (i < 0 || j <= i) return;
      q.line([[a, S.Y0(src.A[i]) - 10], [a, y]], { c: "key", w: 3.5, p, rough: 0 });
      q.line([[b, S.Y0(d.A[j]) - 10], [b, y]], { c: "key", w: 3.5, p, rough: 0 });
      q.arrow([[a, y + 8], [(a + b) / 2, y + 8], [b, y + 8]], { c: "key", w: 5, p, rough: 0 });
      q.text(`晚 ${j - i} 格`, (a + b) / 2, y - 18, { s: 28, c: "key", wt: 800, p, halo: 7 });
    },
    /* 真的走到哪、本来会走到哪，中间差的这一段 */
    gap(q, S, d, of, p) {
      if (!of || !of.P.length || d.to < d.l.at) return;
      const x = S.X(Math.min(d.to, of.to)),
        v = S.at(of.A, Math.min(d.to, of.to)) - S.at(d.A, Math.min(d.to, of.to)),
        [a, b] = [of.P[of.P.length - 1][1], d.P[d.P.length - 1][1]];
      if (Math.abs(a - b) < 6) return;
      q.line([[x, a], [x, b]], { c: "key", w: 7, p, rough: 0 });
      for (const y of [a, b]) q.line([[x - 11, y], [x + 11, y]], { c: "key", w: 5, p, rough: 0 });
      q.tag(`差 ${kit.num(Math.abs(v), 1)}`, x - 30, Math.min(a, b) - 36, { c: "key", s: 28, p });
    },
    reads(o, t) {
      return Object.fromEntries(this.lay(o, n => V(o, n, t)).L.map(d => [d.l.name, d.v]));
    },
    tell(o, t) {
      const S = this.lay(o, n => V(o, n, t));
      return `画到${o.g.X[Math.max(0, Math.round(S.upto) - 1)]}：` + S.L.filter(d => d.on > 0.5 && d.P.length).map(d => `${d.l.name} ${kit.num(d.v, 1)}${d.l.kind === "avg" ? `（最近 ${kit.num(V(o, d.l.name + ".win", t))} 格的平均）` : ""}`).join("，");
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g,
        has = g.L.map(l => l.name).join("、");
      strange(o, say, "x y lines marks upto split");
      if (!Array.isArray(s.x) || s.x.length < 2) say("error", 'x 要写每一格叫什么：["一月", "二月", "三月"]；格子多就写 ["周", 1, 52]');
      const ok = kit.axisOk(s.y, say, "纵轴 y");
      if (!g.L.length) return say("error", '没有线：写 "lines": { "销量": [90, 100, 160, 110] }，每格一个数');
      names(say, g.L.map(l => l.name), g.M.map(m => m.name));
      const need = (l, n, k) => g.by.has(n) || (say("error", `${l.name} 的 ${k} 写的是 ${n}，图上没有这条线；有的是：${has}`), false);
      let good = true;
      for (const l of g.L) {
        if (l.kind === "raw") {
          const D = l.data || [];
          if (!Array.isArray(l.data) || !D.length || D.some(v => v !== null && !isNum(v))) (good = false), say("error", `${l.name} 要写成一串数，每格一个；还没有的格写 null。算出来的线写 { "avg": "另一条", "win": 3 }、{ "like": "对照", "of": "它", "at": 4 } 或 { "sum": ["甲", "乙"] }`);
          else if (D.length !== g.n) say(D.length > g.n ? "error" : "warn", `${l.name} 有 ${D.length} 个数，x 有 ${g.n} 格，对不上`);
        } else if (l.kind === "sum") good = [].concat(l.sum).map(n => need(l, n, "sum")).every(Boolean) && good;
        else if (l.kind === "avg") {
          good = need(l, l.avg, "avg") && good;
          if (!(l.win >= 2) || l.win > g.n) say("error", `${l.name} 的 win 是往前数几格一起平均，要在 2 到 ${g.n} 之间`);
        } else {
          good = need(l, l.like, "like") && need(l, l.of, "of") && good;
          if (!(l.at >= 1 && l.at < g.n)) (good = false), say("error", `${l.name} 的 at 是从第几格开始分道，写 1 到 ${g.n - 1} 的数，或者 x 里的一个名字`);
        }
      }
      for (const m of g.M) if (!(m.at >= 1 && m.at <= g.n)) say("error", `marks 里的 ${m.name} 要写第几格（1 到 ${g.n}），或者 x 里的一个名字`);
      if (g.L.length > 5) say("warn", `${g.L.length} 条线分不清，最多五条`);
      if (!good || !ok) return;
      const T = this.table(o, n => V(o, n, -1));
      for (const l of g.L) {
        const A = T.get(l.name).filter(isNum),
          [a, b] = [Math.min(...A), Math.max(...A)];
        if (!g.merged.has(l.name) && (a < g.y[1] || b > g.y[2])) say("warn", `${l.name} 有数跑出纵轴（${kit.num(a)} 到 ${kit.num(b)}）：把 y 写宽`);
        if (l.kind === "like" && l.at > 1) {
          /* 双重差分的前提：没做之前，两条本来就平行。不平行，“本来会怎样”就是瞎猜 */
          const [P, Q] = [T.get(l.like), T.get(l.of)],
            D = Q.slice(0, l.at).map((v, i) => v - P[i]).filter(isNum),
            end = Math.abs(Q[g.n - 1] - T.get(l.name)[g.n - 1]);
          if (D.length > 1 && Math.max(...D) - Math.min(...D) > 0.4 * end) say("warn", `第 ${l.at} 格以前，${l.of} 和 ${l.like} 就不平行，拿它推“本来会怎样”站不住：换个走势一样的对照，或者就讲这个坑`);
        }
      }
      if (g.merged.size && !states(o, film).some(v => v("split") > 0.2)) say("warn", `${[...g.merged].join("、")}一直藏在总线里没露面：拧 split 到 1 拉开，或者在 sum 那条里写 "show": true`);
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
