/* Live Explainer v2 · 15 曲线、分流、大事年表
 *   curves    几条曲线画在一起：交在哪、围出多大一块、差多高，全由引擎算
 *   sankey    总量怎么一路分下去：带子多宽就是多少，进的和出的对不上会报错
 *   timeline  几条线并着走的大事：谁在前谁在后，谁引出了谁
 * 剧本只写原始的算式、数和年份。交点、面积、落差、剩下多少，都不许写在剧本里 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, Pen, part, kit } = LE;
  const V = (o, n, t) => o.tr[n].at(t);
  const isNum = v => typeof v === "number" && isFinite(v);
  const sum = L => L.reduce((a, b) => a + b, 0);
  const ent = v => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : []);
  const HUES = ["ink", "flow", "mute", "ok", "bad", "key"];
  const once = (o, k, f) => ((o.memo = o.memo || {})[k] = o.memo[k] || f());
  const topOf = s => (s.t ? 52 : 6);

  /* 一排东西各有想待的位置，又不能挤：离想待的地方尽量近，彼此至少隔开 sep。
   * 想待的位置连续地变，排出来的位置也连续地变，所以拧旋钮时标签不会跳 */
  const spread = (want, sep, lo = -1e9, hi = 1e9) => {
    const off = [0],
      L = [];
    sep.forEach((d, i) => off.push(off[i] + d));
    want.forEach((w, i) => {
      let b = { v: w - off[i], n: 1 };
      while (L.length && L[L.length - 1].v > b.v) {
        const c = L.pop();
        b = { v: (c.v * c.n + b.v * b.n) / (c.n + b.n), n: c.n + b.n };
      }
      L.push(b);
    });
    const top = Math.max(lo, hi - off[off.length - 1]);
    return L.flatMap(b => Array(b.n).fill(clamp(b.v, lo, top))).map((v, i) => v + off[i]);
  };
  /* 几个标签想站在同一条边上：离得近就互相让开。次序写死了的（k）照次序；没写的按位置排，
   * 两个数正好相等时只留先写的那个，分开了再冒出来，这样谁超过谁的时候不会跳 */
  const queue = (L, gap, lo, hi) => {
    L.forEach((p, i) => p.k == null && (p.a = Math.min(p.a, ...L.slice(0, i).map(q => (q.a > 0.05 ? step(0.5, 5, Math.abs(p.v - q.v)) : 1)))));
    const S = L.filter(p => p.a > 0.01).sort((p, q) => (p.k == null ? p.v - q.v : p.k - q.k)),
      at = spread(S.map(p => p.v), S.slice(1).map((p, i) => gap(S[i], p) * Math.min(p.a, S[i].a)), lo, hi);
    S.forEach((p, i) => (p.at = at[i]));
    return S;
  };
  /* 全片里这张图会停下来的几种样子：每个动作落定的那一刻，加上旋钮拧到两头。定比例、摆标签都照着它们来。
   * 有数是别的图传过来的，那张图停下来的时刻也算 */
  const states = (o, film, max = 16) => {
    const T = new Set([-1]),
      out = [],
      seen = new Set(),
      add = f => {
        const k = Object.keys(o.tr).filter(n => !["appear", "tint", "t"].includes(n)).map(n => f(n)).join();
        if (!seen.has(k) && out.length < max) (seen.add(k), out.push(f));
      };
    const up = [o];
    for (const q of up) {
      for (const n in q.tr) for (const s of q.tr[n].k) if (s.b > 0 && (q === o || !/^(appear|lit|ink|hue|out)$/.test(n))) T.add(s.b);
      for (const f of film.feeds || []) if (f.to === q && !up.includes(f.from)) up.push(f.from);
    }
    [...T].sort((a, b) => a - b).forEach(t => add(n => V(o, n, t)));
    for (const k of film.order) {
      const ds = (k.drives || []).filter(d => d.o === o);
      if (ds.length)
        for (const v of k.g.pills ? k.g.pills.map((_, i) => i) : [k.g.a, (k.g.a + k.g.b) / 2, k.g.b])
          add(n => ((ds.find(d => d.prop === n) || {}).f || (() => V(o, n, -1)))(v));
    }
    return out;
  };
  const driven = (o, film, n) => !!o.tr[n].fed || film.order.some(k => (k.drives || []).some(d => d.o === o && d.prop === n));
  /* 剧本只写了“走到 1”，没写从哪开始：那就是想从头走一遍。先把它放回起点 */
  const rewind = (o, film, n, from) => {
    const k = o.tr[n].k;
    if (k.length < 2 || isNum(o.spec[n]) || driven(o, film, n)) return;
    k[0].from = k[0].to = k[1].from = from;
  };
  const names = (say, L, no) => {
    L.forEach((n, i) => {
      if (/[\s.,，、+@>]/.test(n)) say("error", `名字“${n}”里不能有空格、点、逗号、加号和 @，不然动作和算式里点不到它`);
      else if (no.test(n)) say("error", `名字“${n}”引擎自己要用，换一个`);
      if (L.indexOf(n) < i) say("error", `“${n}”用了两次，换一个名字`);
    });
  };
  const strange = (o, say, ok) => {
    const L = ok.split(" ").concat("is t at at2 size z w h free tint colors".split(" "));
    for (const k in o.spec) if (k[0] !== "_" && !L.includes(k) && !o.tr[k]) say("error", `没有 ${k} 这个字段。能写的有：${ok}`);
    for (const [n, c] of ent(o.spec.colors)) if (!HUES.includes(c)) say("error", `colors 里 ${n} 写的是 ${c}：颜色只有 ${HUES.join(" ")}`);
  };
  const near = (n, L) => L.map(m => [m, [...m].filter(c => n.includes(c)).length / Math.max(m.length, n.length)]).sort((a, b) => b[1] - a[1]).filter(x => x[1] >= 0.5).map(x => x[0])[0];
  /* 一块地方：淡底色，上面斜斜地排几笔，像拿笔涂的 */
  const hatch = (q, pts, c, a, gap = 17) => {
    if (a <= 0 || pts.length < 3) return;
    q.fill(pts, { c: q.col(c, "soft"), a: 0.8 * a });
    const g = q.c,
      xs = pts.map(p => p[0]),
      ys = pts.map(p => p[1]),
      [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    g.save();
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    g.clip();
    for (let x = Math.floor((l - (b - t)) / gap) * gap; x < r; x += gap) q.line([[x, b], [x + (b - t) / 2, (b + t) / 2], [x + b - t, t]], { c, w: 2, a: 0.32 * a, rough: 1, seed: (Math.round(x / gap) & 31) + 3 });
    g.restore();
  };

  /* ═════ 一、curves 几条曲线 ═════
   * 算式里能直接写名字：线的名字是它在这一处的高，“线@max”是最高处，“线@3”是横轴 3 那一处；
   * 点（交点）的名字，用在左右方向时取横坐标，用在上下方向时取高。写剧本的不用分 .x 和 .y */
  const FN = "sqrt|exp|log|sin|cos|abs|min|max|pow|acos|asin|atan|tan|tanh|round|floor|sign",
    KEPT = new RegExp(`^(x|y|w|h|z|t|e|pi|at|is|draw|scan|sweep|read|unit|ticks|appear|scale|tint|size|free|${FN})$`),
    latin = /^\w+$/;
  const read = (src, who, side = "y") => {
    const out = { uses: new Set(), bad: null, spot: null, f: () => NaN };
    if (isNum(src)) return Object.assign(out, { f: () => src });
    const s = String(src == null ? "" : src).replace(/×/g, "*").replace(/÷/g, "/").replace(/[−－]/g, "-").replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, ""),
      list = [...who.keys()].sort((a, b) => b.length - a.length),
      get = [],
      put = f => (code += `_${get.push(f) - 1}_`),
      fail = m => (out.bad = out.bad || m),
      all = () => `能用的名字有：${["x", ...who.keys()].join("、")}`;
    let code = "",
      i = 0;
    if (!s) fail("是空的");
    while (i < s.length && !out.bad) {
      const rest = s.slice(i),
        n = list.find(n => rest.startsWith(n) && !(latin.test(n) && (/\w/.test(s[i - 1] || "") || /\w/.test(rest[n.length] || ""))));
      if (!n) {
        const w = (rest.match(/^[A-Za-z_]\w*|^[\u4e00-\u9fa5]+/) || [])[0];
        if (w && !(latin.test(w) && (w === "x" || w === "e" || w === "pi" || new RegExp(`^(${FN})$`).test(w)))) fail(`里的“${w}”引擎不认识。${all()}`);
        code += w || s[i];
        i += w ? w.length : 1;
        continue;
      }
      const K = who.get(n);
      i += n.length;
      out.uses.add(n);
      if (K.kind === "param") put(E => E.p[n]);
      else if (K.kind === "level") put(E => K.r.f(E, E.scan));
      else if (K.kind === "point") {
        const m = s.slice(i).match(/^([2-9])?(?:\.([xy])(?!\w))?/),
          k = m[1] ? +m[1] - 1 : 0,
          at = (E, d) => (spotsOf(E, K)[k] || {})[d];
        i += m[0].length;
        out.spot = out.spot || (E => at(E, "x"));
        put(E => at(E, m[2] || side));
      } else {
        const m = s.slice(i).match(/^@(max|min|\d*\.?\d+|[A-Za-z_]\w*|[\u4e00-\u9fa5]+)/);
        if (!m) {
          if (s[i] === "@" || s[i] === ".") fail(`里“${n}”后面写错了：要么只写 ${n}，要么写 ${n}@max、${n}@min、${n}@横轴上的数`);
          if (side === "x") fail(`里的“${n}”是一整条线，说不出在横轴哪一处：写 ${n}@max 这样的一点，或者写交点的名字`);
          put((E, x) => K.f(E, x));
          continue;
        }
        i += m[0].length;
        const w = m[1],
          P = who.get(w);
        if (/^max|min$/.test(w)) {
          out.spot = out.spot || (E => peak(E, K, w).x);
          put(E => peak(E, K, w)[side]);
          continue;
        }
        if (w !== "x" && !isNum(+w) && !(P && P.kind === "param")) fail(`里“${n}@${w}”的 ${w} 要是一个数、x，或者 params 里的字母`);
        const v = E => (w === "x" ? E.scan : isNum(+w) ? +w : E.p[w]);
        out.spot = out.spot || v;
        put(E => (side === "x" ? v(E) : K.f(E, v(E))));
      }
    }
    const bare = code.replace(new RegExp(`(^|[^\\w])(${FN})\\(`, "g"), "$1(");
    if (!out.bad && /[\w)]\(|\)[\w]|__|(^|[^\w.])[\d.]+[A-Za-z_]/.test(bare)) fail("少了乘号：2x 要写成 2*x，3(x+1) 要写成 3*(x+1)");
    if (!out.bad && code.split("(").length !== code.split(")").length) fail("左右括号对不上");
    if (!out.bad)
      try {
        /* -(x-5)^2 该是先平方再取负；底下的解析器反着来，这里写成 -1* 绕开 */
        const g = LE.parseExpr(code.replace(/(^|[(,*+])-(?=[\w(.])/g, "$1-1*")),
          env = {};
        out.f = (E, x) => {
          const L = get.map(f => f(E, x)); // 先都算好再放进去：线套着线时，里外不会互相改数
          env.x = x;
          for (let k = 0; k < L.length; k++) env[`_${k}_`] = L[k];
          return g(env);
        };
      } catch (e) {
        fail("看不懂。能用 + - * / ^ ( ) 和 sqrt exp log sin cos abs min max pi");
      }
    return out;
  };
  /* 折点连成一条顺的线：过每个点，不冒出多余的鼓包（单调三次插值） */
  const smooth = P => {
    const n = P.length,
      d = P.slice(1).map((p, i) => (p[1] - P[i][1]) / (p[0] - P[i][0])),
      m = P.map((_, i) => (!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
    return x => {
      if (n < 2 || x < P[0][0] - 1e-9 || x > P[n - 1][0] + 1e-9) return NaN;
      let i = 0;
      while (i < n - 2 && x > P[i + 1][0]) i++;
      const h = P[i + 1][0] - P[i][0],
        u = (x - P[i][0]) / h,
        v = 1 - u;
      return v * v * (1 + 2 * u) * P[i][1] + u * v * v * h * m[i] + u * u * (3 - 2 * u) * P[i + 1][1] - u * u * v * h * m[i + 1];
    };
  };
  /* 此刻的一份底账：参数是多少、扫描线停在哪。交点和最高处算过一次就记在里面 */
  const world = (g, val) => {
    const E = { x0: g.x[1], x1: g.x[2], h: g.y[2] - g.y[1], p: {}, scan: val("x"), memo: new Map() };
    for (const n of g.params) E.p[n] = val(n);
    E.p.sweep = val("x.on"); // 名字里不许有它，不会和 params 撞上
    return E;
  };
  const peak = (E, L, how) => {
    const k = L.name + "@" + how;
    if (E.memo.has(k)) return E.memo.get(k);
    const s = how === "max" ? 1 : -1,
      f = x => (isNum(L.f(E, x)) ? s * L.f(E, x) : -Infinity),
      dx = (E.x1 - E.x0) / 200;
    let b = E.x0;
    for (let i = 1; i <= 200; i++) if (f(E.x0 + i * dx) > f(b) + 1e-12) b = E.x0 + i * dx;
    let [l, r] = [Math.max(E.x0, b - dx), Math.min(E.x1, b + dx)];
    for (let i = 0; i < 40; i++) {
      const [p, q] = [lerp(l, r, 0.4), lerp(l, r, 0.6)];
      f(p) < f(q) ? (l = p) : (r = q);
    }
    const x = f((l + r) / 2) > f(b) ? (l + r) / 2 : b;
    E.memo.set(k, { x, y: L.f(E, x) });
    return E.memo.get(k);
  };
  const spotsOf = (E, P) => {
    if (E.memo.has(P.name)) return E.memo.get(P.name);
    E.memo.set(P.name, []); // 自己绕着自己算的，到这里就停
    let out = [];
    if (P.at) out = [{ x: P.at[0].f(E, E.scan), y: P.at[1].f(E, E.scan) }].filter(p => isNum(p.x) && isNum(p.y));
    else {
      const d = x => P.of[0].f(E, x) - P.of[1].f(E, x),
        N = 240;
      let a = E.x0,
        u = d(a),
        was = 1;
      const add = x => out.length < 9 && isNum(P.of[0].f(E, x)) && out.push({ x, y: P.of[0].f(E, x) });
      for (let i = 1; i <= N; i++) {
        const b = lerp(E.x0, E.x1, i / N),
          v = d(b);
        if (u === 0 && v !== 0 && was !== 0) add(a);
        else if (u * v < 0) {
          let [l, r] = [a, b];
          for (let k = 0; k < 44; k++) {
            const m = (l + r) / 2;
            d(m) * u > 0 ? (l = m) : (r = m);
          }
          if (Math.abs(d((l + r) / 2)) < E.h * 0.01) add((l + r) / 2); // 正负一跳就过去的（比如 1/x），不是交点
        }
        [a, u, was] = [b, v, u];
      }
      if (u === 0 && was !== 0) add(a);
    }
    E.memo.set(P.name, out);
    return out;
  };
  /* 涂色的一块：上边、下边、面积、重心。上边没高过下边的地方，不算 */
  const area = (E, F, n = 240, p = 1) => {
    let [a, b] = [F.from.f(E, E.scan), F.to.f(E, E.scan)];
    if (!isNum(a) || !isNum(b)) return null;
    if (a > b) [a, b] = [b, a];
    a = clamp(a, E.x0, E.x1);
    b = lerp(a, clamp(b, E.x0, E.x1), p);
    const up = [],
      dn = [];
    let A = 0,
      mx = 0,
      my = 0;
    for (let i = 0; i <= n; i++) {
      const x = lerp(a, b, i / n),
        d = F.above.f(E, x),
        u0 = F.under.f(E, x),
        u = u0 > d ? u0 : isNum(d) ? d : 0,
        h = u0 > d ? u0 - d : 0,
        w = ((b - a) / n) * (i && i < n ? 1 : 0.5);
      up.push([x, u]);
      dn.push([x, isNum(d) ? d : u]);
      A += h * w;
      mx += h * w * x;
      my += h * w * (u + d) * 0.5;
    }
    return { up, dn, A, a, b, c: A > 0 ? [mx / A, my / A] : [(a + b) / 2, up[n >> 1][1]] };
  };
  const SIZE = 28;
  const box4 = (x, y, w, h) => ({ x, y, w, h });
  const around = P => {
    const xs = P.map(p => p[0]),
      ys = P.map(p => p[1]),
      [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return box4((l + r) / 2, (t + b) / 2, Math.max(24, r - l), Math.max(24, b - t));
  };

  part("curves", {
    glow: true,
    inline: { w: 700, h: 500 },
    z: 1,
    grow: 1.6,
    pace: { draw: 2, x: 1.8 },
    make(s) {
      const w = s.w || 1200,
        h = s.h || 640,
        ax = v => (Array.isArray(v) && +v[2] > +v[1] ? [v[0], +v[1], +v[2], v[3]] : ["", 0, 10]),
        [x, y] = [ax(s.x), ax(s.y)],
        who = new Map(),
        P = Object.fromEntries(ent(s.params).map(([n, v]) => [n, isNum(+v) ? +v : 0])),
        pair = v => Array.isArray(v) && v.length === 2 && !Array.isArray(v[0]);
      for (const n in P) who.set(n, { kind: "param" });
      /* 一条线：算式、折点，或者 { "sum": [甲, 乙] } */
      const raw = typeof s.lines === "string" ? [["", s.lines]] : s.lines ? ent(s.lines) : s.curve ? [["", s.curve]] : [];
      const lines = raw.map(([name, v]) => {
        const L = { kind: "line", name, src: v && v.sum ? v.sum.join("+") : v };
        if (name) who.set(name, L);
        return L;
      });
      const cross = Array.isArray(s.cross) ? (pair(s.cross) ? [["cross", s.cross]] : s.cross.map((c, i) => ["cross" + (i ? i + 1 : ""), c])) : ent(s.cross),
        spots = [...cross.map(([name, v]) => ({ name, v, cross: true })), ...ent(s.points).map(([name, v]) => ({ name, v }))].map(p => Object.assign(p, { kind: "point", quiet: /^cross\d?$/.test(p.name) }));
      for (const p of spots) who.set(p.name, p);
      const levels = ent(s.levels).map(([name, src]) => ({ name, src, kind: "level" }));
      for (const l of levels) who.set(l.name, l);
      const bad = [],
        R = (where, src, side) => {
          const r = read(src, who, side);
          if (r.bad) bad.push(`${where}“${src}”${r.bad}`);
          return r;
        };
      for (const L of lines) {
        if (Array.isArray(L.src)) {
          L.pts = L.src.filter(p => Array.isArray(p) && isNum(p[0]) && isNum(p[1])).sort((a, b) => a[0] - b[0]).filter((p, i, A) => !i || p[0] > A[i - 1][0]);
          if (L.pts.length < 2 || L.pts.length < L.src.length) bad.push(`线“${L.name}”的折点写错了：写成 [[横, 竖], [横, 竖], …]，横的从小到大，不能重复`);
          const f = smooth(L.pts);
          L.f = (E, v) => f(v);
          L.uses = new Set();
        } else {
          const r = R(L.name ? `线“${L.name}”的算式` : "算式", L.src);
          L.f = r.f;
          L.uses = r.uses;
        }
        L.from = [...L.uses].filter(n => who.get(n).kind === "line");
      }
      /* 甲用乙算、乙又用甲算：算不出来，先断开 */
      const loops = (L, seen) => L.from.some(n => seen.includes(n) || loops(who.get(n), seen.concat(n)));
      for (const L of lines) if (loops(L, [L.name])) (bad.push(`线“${L.name}”绕了一圈又用到它自己，算不出来`), (L.f = () => NaN), (L.from = []));
      for (const p of spots) {
        if (p.cross) {
          if (!pair(p.v)) bad.push(`交点“${p.name}”要写两条线的名字，像 ["${(lines[0] || {}).name || "甲"}", "${(lines[1] || {}).name || "乙"}"]`);
          p.of = (pair(p.v) ? p.v : [NaN, NaN]).map(v => R(`交点“${p.name}”里的`, v));
        } else p.at = pair(p.v) ? [R(`点“${p.name}”的`, p.v[0], "x"), R(`点“${p.name}”的`, p.v[1])] : [R(`点“${p.name}”的`, p.v, "x"), R(`点“${p.name}”的`, p.v)];
      }
      for (const l of levels) l.r = R(`横线“${l.name}”的`, l.src);
      const fills = ent(s.fill).map(([name, v]) => {
        v = v || {};
        if (v.under == null) bad.push(`“${name}”没写 under：涂的是哪条线底下？写成 { "under": "线名", "above": 0, "from": 0, "to": "交点名" }`);
        const F = { name, v, unit: v.unit || "" };
        for (const [k, side, or] of [["under", "y", 0], ["above", "y", y[1] < 0 ? 0 : y[1]], ["from", "x", x[1]], ["to", "x", x[2]]]) F[k] = R(`“${name}”的 ${k} `, v[k] == null ? or : v[k], side);
        const own = ["under", "above"].filter(k => who.has(v[k]) && who.get(v[k]).kind === "line").map(k => v[k]);
        F.own = own.length === 1 ? own[0] : null;
        return F;
      });
      const gaps = ent(s.gap).map(([name, v]) => {
        const [a, b] = Array.isArray(v) ? v : [(v || {}).from, (v || {}).to];
        if (a == null || b == null) bad.push(`落差“${name}”要写从哪到哪，像 ["${(lines[0] || {}).name || "甲"}@0", "${(lines[0] || {}).name || "甲"}@max"]`);
        const D = { name, a: R(`落差“${name}”的`, a == null ? 0 : a), b: R(`落差“${name}”的`, b == null ? 0 : b), x: v && !Array.isArray(v) && v.x != null ? R(`落差“${name}”的 x `, v.x, "x") : null };
        if (!D.x && !D.a.spot && !D.b.spot && a != null && b != null) bad.push(`落差“${name}”说不出画在横轴哪一处：写成 { "from": …, "to": …, "x": 横轴上的数 }`);
        return D;
      });
      const says = [],
        tpl = typeof s.read === "string" ? s.read.replace(/\{([^{}]+?)(%?)\}/g, (_, e, pc) => `{${says.push({ r: e === "y" && lines[0] ? { f: (E, v) => lines[0].f(E, v) } : R("read 里的", e), pc }) - 1}}`) : null;
      /* 颜色：自己算出来的那条跟着它的来路，画成虚线；几条加起来的那条用墨色，最粗 */
      const main = lines.filter(L => L.from.length !== 1),
        total = lines.find(L => L.from.length > 1),
        rank = HUES.slice(total ? 1 : 0, 5);
      main.filter(L => L !== total).forEach((L, i) => (L.hue = rank[i % rank.length]));
      if (total) total.hue = "ink";
      const C = s.colors || {},
        hue = L => C[L.name] || L.hue || (L.from.length ? hue(who.get(L.from[0])) : "ink");
      for (const L of lines) Object.assign(L, { hue: hue(L), dash: L.from.length === 1 && !L.pts ? [18, 12] : null });
      for (const F of fills) F.hue = F.v.color || C[F.name] || (F.own ? who.get(F.own).hue : "mute");
      const props = Object.assign({ draw: 1, x: isNum(s.scan) ? s.scan : x[1], "x.on": isNum(s.scan) ? 1 : 0 }, P);
      for (const n of [...lines, ...spots, ...levels, ...fills, ...gaps]) if (n.name) props[n.name + ".on"] = 1;
      const tick = s.ticks === false ? "" : s.ticks || "xy",
        side = [...lines, ...levels].map(L => LE.measure(L.name, SIZE)),
        num = tick.includes("y") ? Math.max(56, ...kit.ticks(y[1], y[2], 5).map(v => LE.measure(kit.num(v), 24))) : 10,
        B = { x0: -w / 2 + num + 34, x1: w / 2 - Math.max(44, Math.min(w * 0.32, Math.max(0, ...side) + 24)), y0: h / 2 - (tick.includes("x") ? 90 : 60), y1: -h / 2 + topOf(s) + 62 };
      const X = v => lerp(B.x0, B.x1, (v - x[1]) / (x[2] - x[1])),
        Y = v => lerp(B.y0, B.y1, (v - y[1]) / (y[2] - y[1]));
      return { w, h, fs: 24, x, y, B, X, Y, who, lines, spots, levels, fills, gaps, tpl, says, tick, bad, params: Object.keys(P), props };
    },
    /* 一条线露在图里的几段。冲出上下边的剪掉，剪口正好落在边上 */
    path(g, E, L, u = 1, n = 150) {
      const [lo, hi] = L.pts && L.pts.length > 1 ? [L.pts[0][0], L.pts[L.pts.length - 1][0]] : [E.x0, E.x1],
        [, y0, y1] = g.y,
        sd = LE.hash(L.name) % 97,
        out = [],
        px = (x, y) => [g.X(x), g.Y(y) + LE.wob(g.X(x) / 110, sd) * 2.4 * (x > lo && x < hi ? 1 : 0)],
        ok = v => isNum(v) && v >= y0 - 1e-9 && v <= y1 + 1e-9;
      let seg = null,
        a = lo,
        va = L.f(E, lo);
      if (ok(va)) out.push((seg = [px(a, va)]));
      for (let i = 1; i <= n && u > 0; i++) {
        const b = lerp(lo, hi, (i / n) * u),
          vb = L.f(E, b),
          cut = (y0, x0, y, x) => {
            const e = y > y1 ? y1 : g.y[1],
              k = isNum(y) ? (e - y0) / (y - y0) : 0;
            return px(lerp(x0, x, k), e);
          };
        if (ok(vb)) {
          if (!seg) out.push((seg = isNum(va) ? [cut(vb, b, va, a)] : []));
          seg.push(px(b, vb));
        } else if (seg) {
          if (!isNaN(vb)) seg.push(cut(va, a, vb, b));
          seg = null;
        }
        [a, va] = [b, vb];
      }
      return out.filter(s => s.length > 1);
    },
    /* 名字写在线的尾巴上 */
    tailOf(g, E, L) {
      const P = L.r ? [] : this.path(g, E, L, 1, 60).flat();
      return L.r ? [g.B.x1, g.Y(L.r.f(E, E.scan)) || 0] : P[P.length - 1] || [g.B.x1, 0];
    },
    nameAt(g, E, L) {
      const w = LE.measure(L.name, SIZE),
        [x, y] = this.tailOf(g, E, L);
      return { x: Math.min(x + 14, g.w / 2 - w - 2) + w / 2, y: clamp(y, g.B.y1 + 6, g.B.y0 - 14), w, h: 36 };
    },
    /* 从别的线推出来的那条，还没分开时（税还是零）先不写名字 */
    alone(g, E, on, L) {
      const M = L.dash && g.who.get(L.from[0]),
        d = i => Math.abs(g.Y(M.f(E, lerp(E.x0, E.x1, i / 8.3))) - g.Y(L.f(E, lerp(E.x0, E.x1, i / 8.3)))) || 0;
      return M && on(M.name) > 0.05 ? step(3, 22, Math.max(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(d))) : 1;
    },
    poly(g, R) {
      const y = v => g.Y(clamp(v, g.y[1], g.y[2]));
      return R.up.map(p => [g.X(p[0]), y(p[1])]).concat(R.dn.map(p => [g.X(p[0]), y(p[1])]).reverse());
    },
    gapAt(g, E, D) {
      const at = D => (D.x ? D.x.f(E, E.scan) : D.b.spot ? D.b.spot(E) : D.a.spot ? D.a.spot(E) : NaN),
        y = v => g.Y(clamp(v, g.y[1], g.y[2])),
        [a, b, x] = [D.a.f(E, E.scan), D.b.f(E, E.scan), at(D)];
      if (![a, b, x].every(isNum)) return null;
      /* 几根箭头（或者那根扫描线）赶到一处，后面的往左挪一点，不叠在一起 */
      const X = g.X(x),
        busy = [...g.gaps.slice(0, g.gaps.indexOf(D)).map(at), ...(E.p.sweep > 0 ? [E.scan] : [])],
        sa = D.a.spot ? g.X(D.a.spot(E)) : X;
      return { x: X - 38 * sum(busy.map(v => 1 - step(10, 40, Math.abs(g.X(v) - X) || 0))), sa, sb: X, ya: y(a), yb: y(b), d: Math.abs(b - a) };
    },
    /* 要写在图里的标签：贴着谁、写什么、露出几成 */
    tags(o, E, val) {
      const g = o.g,
        L = [],
        big = (g.x[2] - g.x[1]) * (g.y[2] - g.y[1]),
        form = (...t) => t.map(t => ({ t, w: Math.max(...t.split("\n").map(x => LE.measure(x, SIZE))) + 14, h: t.split("\n").length * SIZE * 1.32 + 4 }));
      for (const p of g.spots) {
        const S = spotsOf(E, p);
        if (!p.quiet) S.forEach((c, i) => L.push({ id: p.name + "#" + i, key: p.name, kind: "point", at: [g.X(c.x), g.Y(c.y)], forms: form(p.name + (S.length > 1 ? i + 1 : "")), a: val(p.name + ".on") * this.seen(g, c, S, i) * this.apart(g, E, val, p, c) }));
      }
      for (const D of g.gaps) {
        const c = this.gapAt(g, E, D);
        if (c) L.push({ id: D.name, key: D.name, kind: "gap", at: [c.x, (c.ya + c.yb) / 2], len: c.yb - c.ya, forms: form(`${D.name} ${kit.num(c.d)}${g.y[3] || ""}`, `${D.name}\n${kit.num(c.d)}${g.y[3] || ""}`), a: val(D.name + ".on") * step(8, 26, Math.abs(c.ya - c.yb)), hue: D.hue });
      }
      for (const F of g.fills) {
        const R = area(E, F);
        if (!R) continue;
        const n = F.v.area === false ? "" : kit.num(R.A) + F.unit;
        L.push({ id: F.name, key: F.name, kind: "fill", R, at: [g.X(R.c[0]), g.Y(clamp(R.c[1], g.y[1], g.y[2]))], forms: n ? form(`${F.name} ${n}`, `${F.name}\n${n}`) : form(F.name), a: val(F.name + ".on") * step(0.0008, 0.006, R.A / big), hue: F.hue });
      }
      return L;
    },
    /* 交点快跑出图、或者两个交点快并成一个时，慢慢淡掉，不是啪地没了 */
    seen(g, c, S, i) {
      const u = (c.x - g.x[1]) / (g.x[2] - g.x[1]),
        v = (c.y - g.y[1]) / (g.y[2] - g.y[1]);
      return step(-0.01, 0.004, Math.min(u, 1 - u, v, 1 - v)) * Math.min(1, ...S.map((q, j) => (j === i ? 1 : step(0, 0.03, Math.abs(q.x - c.x) / (g.x[2] - g.x[1])))));
    },
    /* 两个交点叠在一处时，只留先写的那个的名字 */
    apart(g, E, val, p, c) {
      let u = 1;
      for (const q of g.spots) {
        if (q === p) break;
        for (const d of spotsOf(E, q)) if (val(q.name + ".on") > 0.05) u = Math.min(u, step(6, 34, Math.hypot(g.X(d.x) - g.X(c.x), g.Y(d.y) - g.Y(c.y))));
      }
      return u;
    },
    /* 标签摆哪，开场前就定好：把全片停下来的每个样子都试一遍，挑一个压线最少的方位，从头到尾不换边 */
    prepare(o, film) {
      return once(o, "sim", () => {
        const g = o.g,
          B = g.B;
        rewind(o, film, "draw", 0);
        const X = o.tr.x,
          On = o.tr["x.on"];
        if (On.k.length === 1 && !isNum(o.spec.scan)) {
          if (driven(o, film, "x")) On.k[0].from = On.k[0].to = 1;
          else if (X.k.length > 1) On.put(X.k[1].a, 0.4, 1);
        }
        const S = states(o, film).map(val => {
          const E = world(g, val),
            pts = [];
          for (const L of g.lines) if (val((L.name || "x") + ".on") > 0.5 || !L.name) for (const s of this.path(g, E, L, 1, 90)) pts.push(...s.map(p => [p[0], p[1], 1.4]));
          for (const l of g.levels) if (val(l.name + ".on") > 0.5) for (let i = 0; i <= 40; i++) pts.push([lerp(B.x0, B.x1, i / 40), g.Y(l.r.f(E, E.scan)), 0.8]);
          for (const p of g.spots)
            if (val(p.name + ".on") > 0.5)
              for (const c of spotsOf(E, p)) {
                pts.push([g.X(c.x), g.Y(c.y), 9]);
                for (let i = 1; i < 14; i++) pts.push([g.X(c.x), lerp(g.Y(c.y), B.y0, i / 14), 0.5], [lerp(g.X(c.x), B.x0, i / 14), g.Y(c.y), 0.5]);
              }
          for (const D of g.gaps) {
            const c = val(D.name + ".on") > 0.5 && this.gapAt(g, E, D);
            for (let i = 0; c && i <= 12; i++) pts.push([c.x, lerp(c.ya, c.yb, i / 12), 3]);
          }
          if (E.p.sweep > 0.5) for (const L of g.lines) for (let i = 0; i < 5; i++) pts.push([g.X(E.scan) + 4 + i * 16, g.Y(L.f(E, E.scan)), i ? 2 : 9]);
          const tags = this.tags(o, E, val).filter(t => t.a > 0.4);
          const put = [...g.lines, ...g.levels].filter(L => L.name && val(L.name + ".on") > 0.5).map(L => this.nameAt(g, E, L));
          return { pts, tags, end: L => this.tailOf(g, E, L)[1], put, poly: tags.filter(t => t.R).map(t => [t.id, this.poly(g, t.R)]) };
        });
        const within = (P, x, y) => {
          let c = false;
          for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
          return c;
        };
        const pick = {},
          ids = ["point", "gap", "fill"].flatMap(k => [...new Set(S.flatMap(s => s.tags.filter(t => t.kind === k).map(t => t.id)))]),
          turn = [0, 180, -90, 90, -35, 35, -145, 145].map(d => (d * Math.PI) / 180);
        for (const id of ids) {
          let best = null;
          const kind = S.flatMap(s => s.tags).find(t => t.id === id).kind,
            rs = { point: [20, 40, 70], gap: [12, 24, 44], fill: [50, 90, 140, 200, 260] }[kind],
            ways = kind === "gap" ? rs.flatMap(r => [0, 0.2, -0.2, 0.34, -0.34].flatMap(v => [[0, r, v], [Math.PI, r, v]])) : (kind === "fill" ? [[0, 0, 0]] : []).concat(rs.flatMap(r => turn.map(d => [d, r, 0])));
          for (const f of [0, 1])
            for (const [d, r, v] of ways) {
              let c = f * 0.4;
              for (const s of S) {
                const T = s.tags.find(t => t.id === id),
                  F = T && T.forms[Math.min(f, T.forms.length - 1)];
                if (!T) continue;
                const { x, y } = this.where(T, { d, r, f, v }),
                  [hw, hh] = [F.w / 2 + 4, F.h / 2 + 2];
                c += (Math.max(0, B.x0 + 6 - x + hw) + Math.max(0, x + hw - B.x1 - 6) + Math.max(0, B.y1 - 6 - y + hh) + Math.max(0, y + hh - B.y0 + 4)) * 0.6;
                for (const p of s.pts) if (Math.abs(p[0] - x) < hw && Math.abs(p[1] - y) < hh) c += p[2];
                for (const b of s.put) {
                  const ox = hw + b.w / 2 - Math.abs(b.x - x),
                    oy = hh + b.h / 2 - Math.abs(b.y - y);
                  if (ox > 0 && oy > 0) c += 12;
                }
                for (const [n, P] of s.poly) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) if (within(P, x + i * hw * 0.92, y + j * hh * 0.85) === (n === id ? r > 0 : n !== id)) c += n === id ? 0.5 : 1.1;
                if (kind === "fill" && !r) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c += within((s.poly.find(p => p[0] === id) || [])[1] || [], x + i * hw * 0.92, y + j * hh * 0.85) ? 0 : 1.3;
                c += kind === "fill" && r ? 2.5 + r / 90 : r / 60 + Math.abs(v);
                /* 引线别从点上、从别人的字上穿过去 */
                if (kind === "fill" && r) for (const b of s.put) for (let i = 1; i < 7; i++) if (Math.abs(lerp(T.at[0], x, i / 9) - b.x) < b.w / 2 && Math.abs(lerp(T.at[1], y, i / 9) - b.y) < b.h / 2) c += 2;
                if (kind === "fill" && r) for (const p of s.pts) if (p[2] > 5 || p[2] === 3) for (let i = 1; i < 9; i++) if (Math.hypot(lerp(T.at[0], x, i / 9) - p[0], lerp(T.at[1], y, i / 9) - p[1]) < 20) c += 1.5;
              }
              if (!best || c < best.c - 1e-6) best = { c, d, r, f, v };
            }
          pick[id] = best;
          for (const s of S) {
            const T = s.tags.find(t => t.id === id);
            if (T) s.put.push(this.where(T, best));
          }
        }
        /* 线尾巴上的名字，上下次序也定死：照各个样子里的平均高低排 */
        pick.rank = Object.fromEntries([...g.lines, ...g.levels].map(L => [L.name, sum(S.map(s => s.end(L)))]));
        return pick;
      });
    },
    where(T, k) {
      const { d, r, f, v } = k || { d: 0, r: 20, f: 0, v: 0 },
        F = T.forms[Math.min(f, T.forms.length - 1)];
      return { x: T.at[0] + (r && Math.cos(d) * (r + F.w / 2)), y: T.at[1] + v * (T.len || 0) + (r && Math.sin(d) * (r + F.h / 2)), w: F.w, h: F.h, t: F.t, r };
    },
    /* 算出来的数，别的图可以接过去用。点的名字接上轴名：成交数量、成交价格 */
    reads(o, t) {
      const g = o.g,
        E = world(g, n => V(o, n, t)),
        R = {};
      for (const L of g.lines) R[L.name || g.y[0]] = L.f(E, E.scan);
      for (const l of g.levels) R[l.name] = l.r.f(E, E.scan);
      for (const F of g.fills) R[F.name] = (area(E, F) || { A: 0 }).A;
      for (const D of g.gaps) R[D.name] = (this.gapAt(g, E, D) || { d: NaN }).d;
      for (const p of g.spots) {
        const S = spotsOf(E, p);
        for (let i = 0; i < Math.max(1, S.length); i++) {
          const n = (p.quiet ? "" : p.name) + (i ? i + 1 : ""),
            c = S[i] || { x: NaN, y: NaN };
          R[n + g.x[0]] = c.x;
          R[n + g.y[0]] = c.y;
        }
      }
      return R;
    },
    /* 线稿的线接过来时：接在它的字后头，不另外画圈 */
    plug(o, key, t) {
      const g = o.g,
        val = n => V(o, n, t),
        E = world(g, val),
        L = [...g.lines, ...g.levels].find(L => L.name && L.name === key),
        T = !L && this.tags(o, E, val).find(T => T.key === key && T.kind !== "point"),
        b = L ? this.nameAt(g, E, L) : T && this.where(T, (o.sim || {})[T.id]);
      return b ? { x: b.x + b.w / 2 + 4, y: b.y, w: 0, h: 0 } : null;
    },
    hears: s => [s.lines, s.points, s.levels, s.fill, s.gap, Array.isArray(s.cross) ? null : s.cross].flatMap(v => ent(v).map(([n]) => [n, n])),
    lights(o, prop) {
      if (o.g.params.includes(prop)) return (o.g.lines.find(L => L.uses.has(prop)) || { name: null }).name || null;
      return prop === "x" || prop === "draw" ? null : undefined;
    },
    box(o, key, t) {
      const g = o.g,
        B = g.B,
        K = [...g.lines, ...g.spots, ...g.levels, ...g.fills, ...g.gaps].find(k => k.name === key);
      if (key === "x") return box4(g.X(V(o, "x", t)), (B.y0 + B.y1) / 2, 30, B.y0 - B.y1);
      if (!K || !key) return null;
      const E = world(g, n => V(o, n, t));
      if (K.kind === "line") return around(this.path(g, E, K, 1, 60).flat().concat(this.path(g, E, K, 1, 60).length ? [] : [[B.x1, B.y1]]));
      if (K.kind === "level") return box4((B.x0 + B.x1) / 2, clamp(g.Y(K.r.f(E, E.scan)) || 0, B.y1, B.y0), B.x1 - B.x0, 24);
      if (K.kind === "point") {
        const P = spotsOf(E, K).map(c => [g.X(c.x), g.Y(c.y)]);
        return P.length ? around(P) : box4((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 24, 24);
      }
      if (K.under) {
        const R = area(E, K, 60);
        return R ? around(this.poly(g, R)) : box4((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 24, 24);
      }
      const c = this.gapAt(g, E, K);
      return c ? around([[c.x, c.ya], [c.x, c.yb]]) : box4((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 24, 24);
    },
    draw(q, o, t, a) {
      const g = o.g,
        B = g.B,
        val = n => V(o, n, t),
        E = world(g, val),
        at = (x, y) => ease.io(clamp((a - x) / (y - x))),
        on = n => (n ? clamp(val(n + ".on")) : 1),
        hot = n => LE.hot(o, t, n),
        late = at(0.7, 1),
        dash = [8, 9];
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
      for (const F of g.fills) {
        const p = on(F.name) * at(0.55, 1),
          R = p > 0 && area(E, F, 70, p),
          P = R && R.A > 0 && this.poly(g, R),
          u = hot(F.name);
        if (!P) continue;
        hatch(q, P, F.hue, 1);
        if (u.u > 0) (hatch(q, P, u.c, u.u), q.line(P, { c: u.c, w: 5, close: true, rough: 0, a: u.u }));
      }
      if (g.y[1] < 0 && g.y[2] > 0) q.line([[B.x0, g.Y(0)], [0, g.Y(0)], [B.x1, g.Y(0)]], { c: "mute", w: 3, p: at(0, 0.5), rough: 0.5 });
      kit.axes(q, B, ["", g.x[1], g.x[2]], ["", g.y[1], g.y[2]], a, { ticks: 0 });
      q.text(g.x[0] + (g.x[3] ? `（${g.x[3]}）` : ""), (B.x0 + B.x1) / 2, B.y0 + (g.tick.includes("x") ? 66 : 36), { s: SIZE, p: at(0.3, 0.7) });
      q.text(g.y[0] + (g.y[3] ? `（${g.y[3]}）` : ""), Math.max(-g.w / 2 + 4, B.x0 - 40), B.y1 - 44, { s: SIZE, al: "left", p: at(0.3, 0.7) });

      /* 要写到两根轴上的数 */
      const RX = [],
        RY = [],
        name = [],
        rank = (o.sim || {}).rank || {};
      for (const l of g.levels) {
        const v = l.r.f(E, E.scan),
          y = g.Y(v),
          p = on(l.name),
          u = hot(l.name);
        if (!isNum(v) || v < g.y[1] || v > g.y[2] || p <= 0) continue;
        q.line([[B.x0, y], [(B.x0 + B.x1) / 2, y], [B.x1, y]], { c: u.u > 0.5 ? u.c : "ink", w: 3.5 + 2 * u.u, dash: [4, 11], p: p * at(0.4, 0.9), rough: 0.4 });
        RY.push({ v: y, t: kit.num(v), a: p, u });
        name.push({ v: y, k: rank[l.name], x: B.x1 + 14, t: l.name, a: p * late, c: "ink", u });
      }
      for (const p of g.spots) {
        const S = spotsOf(E, p),
          u = hot(p.name);
        S.forEach((c, i) => {
          const k = on(p.name) * this.seen(g, c, S, i) * late,
            [x, y] = [g.X(c.x), g.Y(c.y)];
          if (k <= 0) return;
          for (const e of [[x, B.y0], [B.x0, y]]) q.line([[x, y], e], { c: u.u > 0.5 ? u.c : "mute", w: 3 + 1.5 * u.u, dash, p: k, rough: 0 });
          RX.push({ v: x, t: kit.num(c.x), a: k, u });
          RY.push({ v: y, t: kit.num(c.y), a: k, u });
        });
      }
      for (const L of g.lines) {
        const p = on(L.name) * clamp(val("draw")),
          u = L.name ? hot(L.name) : { u: 0 },
          full = this.path(g, E, L),
          w = L.from.length > 1 ? 11 : 8;
        if (p <= 0 || !full.length) continue;
        const S = p * at(0.2, 0.8) < 1 ? this.path(g, E, L, p * at(0.2, 0.8)) : full;
        for (const s of S) {
          if (u.u > 0) q.line(s, { c: q.col(u.c, "soft"), w: 26, rough: 0, a: u.u });
          q.line(s, { c: L.hue, w, rough: 0, dash: L.dash });
        }
        const [x, y] = full[full.length - 1][full[full.length - 1].length - 1];
        if (L.name) name.push({ v: clamp(y, B.y1 + 6, B.y0 - 14), k: rank[L.name], x: Math.min(x + 14, g.w / 2 - LE.measure(L.name, SIZE) - 2), t: L.name, a: clamp(p * at(0.2, 1) * 4 - 3) * this.alone(g, E, on, L), c: L.hue, u });
      }
      for (const D of g.gaps) {
        const c = this.gapAt(g, E, D),
          p = on(D.name) * late,
          u = hot(D.name),
          C = u.u > 0.5 ? u.c : (o.spec.colors || {})[D.name] || "ink";
        if (!c || p <= 0 || Math.abs(c.ya - c.yb) < 6) continue;
        const fade = step(6, 30, Math.abs(c.ya - c.yb));
        q.line([[c.x - 16, c.ya], [c.x + 16, c.ya]], { c: C, w: 4, p, rough: 0, a: fade });
        for (const [x, y] of [[c.sa, c.ya], [c.sb, c.yb]]) if (Math.abs(x - c.x) > 8) q.line([[x, y], [c.x + (x < c.x ? 16 : -16), y]], { c: "mute", w: 3, dash, p, rough: 0, a: fade });
        q.arrow([0, 0.25, 0.5, 0.75, 1].map(k => [c.x, lerp(c.ya, c.yb, k)]), { c: C, w: 6 + 2 * u.u, p, rough: 0.5, hs: Math.min(24, Math.abs(c.ya - c.yb) * 0.6), a: fade });
      }
      /* 点压在线上头 */
      for (const p of g.spots) {
        const S = spotsOf(E, p),
          u = hot(p.name);
        S.forEach((c, i) => q.solid(Pen.oval(g.X(c.x), g.Y(c.y), 12 + 4 * u.u), { fill: u.u > 0.5 ? u.c : "ink", p: clamp(on(p.name) * this.seen(g, c, S, i) * late), shade: 0, w: 4 }));
      }
      queue(name, (p, r) => 36 * clamp((Math.min(p.x + LE.measure(p.t, SIZE), r.x + LE.measure(r.t, SIZE)) - Math.max(p.x, r.x)) / 20), B.y1 - 4, B.y0 - 10).forEach(n => {
        kit.swash(q, n.x + LE.measure(n.t, SIZE) / 2, n.at, LE.measure(n.t, SIZE) + 16, 40, n.u);
        q.text(n.t, n.x, n.at, { s: SIZE, wt: 800, al: "left", c: n.c, a: n.a, halo: 8 });
      });
      const pick = o.sim || {};
      for (const T of this.tags(o, E, val)) {
        const k = T.a * late,
          b = this.where(T, pick[T.id]),
          u = hot(T.key);
        if (k <= 0) continue;
        if (T.kind === "fill" && b.r) {
          const [dx, dy] = [T.at[0] - b.x, T.at[1] - b.y],
            z = Math.max(Math.abs(dx) / (b.w / 2 + 2), Math.abs(dy) / (b.h / 2 + 2), 1);
          q.line([[b.x + dx / z, b.y + dy / z], T.at], { c: u.u > 0.5 ? u.c : "ink", w: 3, a: k, rough: 0.5 });
          q.fill(Pen.oval(T.at[0], T.at[1], 6), { c: u.u > 0.5 ? u.c : "ink", a: k });
        }
        kit.swash(q, b.x, b.y, b.w, b.h, { u: u.u * k, c: u.c });
        q.text(b.t, b.x, b.y, { s: SIZE, wt: 800, c: T.kind === "fill" && T.hue !== "mute" ? T.hue : "ink", a: k, halo: 9 });
      }
      this.scan(q, o, t, E, RX, RY, val("x.on") * late);
      this.ticks(q, g, RX, RY, at(0.3, 0.8));
    },
    /* 一根竖线扫过去：每条线上放一个点，写出它此刻的数 */
    scan(q, o, t, E, RX, RY, a) {
      const g = o.g,
        B = g.B,
        x = g.X(E.scan);
      if (a <= 0) return;
      const say = g.tpl && g.tpl.replace(/\{(\d+)\}/g, (_, i) => (g.says[i].pc ? Math.round(g.says[i].r.f(E, E.scan) * 100) + "%" : kit.num(g.says[i].r.f(E, E.scan))));
      const L = g.lines.filter(l => !l.name || V(o, l.name + ".on", t) > 0.5).map(l => ({ l, y: l.f(E, E.scan) })).filter(p => isNum(p.y) && p.y >= g.y[1] && p.y <= g.y[2]);
      q.line([[x, B.y0], [x, lerp(B.y0, B.y1, a / 2)], [x, lerp(B.y0, B.y1, a)]], { c: "key", w: 4, rough: 0 });
      RX.push({ v: x, t: kit.num(E.scan), a, u: { u: 1, c: "key" } });
      const flip = step(0.8, 0.86, (x - B.x0) / (B.x1 - B.x0)); // 快到右边了，数挪到竖线左边
      const T = L.map(p => ({ v: g.Y(p.y), t: kit.num(p.y), a, l: p.l }));
      if (L.length === 1 && !g.spots.length) {
        q.line([[x, T[0].v], [B.x0, T[0].v]], { c: "key", w: 3, dash: [8, 9], rough: 0, a });
        RY.push({ v: T[0].v, t: T[0].t, a, u: { u: 1, c: "key" } });
      } else
        queue(T.map(p => Object.assign({}, p)), () => 34, B.y1 + 12, B.y0 - 16).forEach(p => {
          const w = LE.measure(p.t, SIZE);
          q.text(p.t, lerp(x + 20, x - (g.gaps.length ? 58 : 20) - w, flip), p.at - 4, { s: SIZE, wt: 800, al: "left", c: p.l.hue, a: p.a, halo: 9 });
        });
      for (const p of T) q.solid(Pen.oval(x, p.v, 12), { fill: "key", p: a, shade: 0, w: 4 });
      if (say) {
        const w = LE.measure(say, SIZE) / 2 + 18;
        q.tag(say, clamp(x, B.x0 + w, g.w / 2 - w), B.y1 - 2, { c: "key", s: SIZE, p: a });
      }
    },
    /* 刻度。轴上要写出某个数时，旁边的刻度让开 */
    ticks(q, g, RX, RY, a) {
      const B = g.B,
        put = (R, side) => {
          const [, v0, v1] = side === "x" ? g.x : g.y,
            len = side === "x" ? B.x1 - B.x0 : B.y0 - B.y1,
            wide = p => (side === "x" ? LE.measure(p.t, 26) / 2 + 8 : 17),
            S = queue(R, (p, r) => wide(p) + wide(r), side === "x" ? B.x0 - 20 : B.y1 - 10, side === "x" ? g.w / 2 - 30 : B.y0);
          for (const v of kit.ticks(v0, v1, Math.max(2, Math.min(5, Math.round(len / 80))))) {
            const p = side === "x" ? g.X(v) : g.Y(v),
              T = { t: kit.num(v) },
              free = Math.min(1, ...S.map(r => 1 - r.a * (1 - step(0, 5, Math.abs(r.at - p) - (side === "x" ? wide(r) + LE.measure(T.t, 24) / 2 : 30)))));
            q.line(side === "x" ? [[p, B.y0], [p, B.y0 + 9]] : [[B.x0 - 9, p], [B.x0, p]], { w: 3, a, rough: 0 });
            q.text(T.t, side === "x" ? p : B.x0 - 16, side === "x" ? B.y0 + 28 : p, { s: 24, wt: 600, c: "mute", al: side === "x" ? "center" : "right", a: a * free });
          }
          for (const r of S) {
            const [x, y] = side === "x" ? [r.at, B.y0 + 28] : [B.x0 - 14 - LE.measure(r.t, 26) / 2, r.at];
            kit.swash(q, x, y, LE.measure(r.t, 26) + 12, 34, r.u);
            q.text(r.t, x, y, { s: 26, wt: 800, a: a * r.a, c: r.u.u > 0.5 ? r.u.c : "ink" });
          }
        };
      if (g.tick.includes("x")) put(RX, "x");
      if (g.tick.includes("y")) put(RY, "y");
    },
    tell(o, t) {
      const g = o.g,
        val = n => V(o, n, t),
        E = world(g, val),
        on = n => val(n + ".on") > 0.5,
        out = [`横轴 ${g.x[0]}，竖轴 ${g.y[0]}`];
      if (g.params.length) out.push(g.params.map(n => `${n}=${kit.num(E.p[n])}`).join("，"));
      if (val("x.on") > 0.5) out.push(`竖线在 ${kit.num(E.scan)}：${g.lines.map(L => `${L.name || g.y[0]} ${kit.num(L.f(E, E.scan))}`).join("，")}`);
      for (const p of g.spots) if (on(p.name)) out.push(`${p.quiet ? "交点" : p.name} ${spotsOf(E, p).map(c => `(${kit.num(c.x)}, ${kit.num(c.y)})`).join(" ") || "没有"}`);
      for (const F of g.fills) if (on(F.name)) out.push(`${F.name} ${kit.num((area(E, F) || { A: 0 }).A)}${F.unit}`);
      for (const D of g.gaps) if (on(D.name)) out.push(`${D.name} ${kit.num((this.gapAt(g, E, D) || { d: NaN }).d)}`);
      return out.join("；");
    },
    check(o, say, film) {
      const g = o.g,
        s = o.spec;
      strange(o, say, "x y lines params cross points levels fill gap scan read ticks draw curve");
      kit.axisOk(s.x, say, "x");
      kit.axisOk(s.y, say, "y");
      if (!g.lines.length) return say("error", '没有线：写 "lines": { "名字": "算式" }，算式像 "9 - 0.8*x"；有现成数据就写折点 [[0, 1], [2, 5]]');
      names(say, [...g.params, ...[...g.lines, ...g.spots, ...g.levels, ...g.fills, ...g.gaps].map(k => k.name).filter(Boolean)], KEPT);
      for (const m of g.bad) say("error", m);
      if (g.bad.length) return;
      const S = states(o, film).map(v => world(g, v)),
        rng = f => S.flatMap(E => Array.from({ length: 41 }, (_, i) => f(E, lerp(E.x0, E.x1, i / 40)))).filter(isNum);
      for (const L of g.lines) {
        const v = rng(L.f),
          [lo, hi] = [Math.min(...v), Math.max(...v)];
        if (!v.length) say("error", `线“${L.name}”在横轴 ${g.x[1]} 到 ${g.x[2]} 这一段算不出数`);
        else if (hi < g.y[1] || lo > g.y[2]) say("error", `线“${L.name}”整条都在图外面：它的值从 ${kit.num(lo)} 到 ${kit.num(hi)}，y 写的是 ${g.y[1]} 到 ${g.y[2]}`);
        if (L.name.length > 8) say("warn", `线的名字“${L.name}”太长，图右边挤不下：八个字以内`);
      }
      for (const p of g.spots) if (!S.some(E => spotsOf(E, p).length)) say("error", p.cross ? `“${p.v.join("”和“")}”在图里没有交点：把 x、y 的范围放宽，或者改算式` : `点“${p.name}”算不出位置`);
      for (const F of g.fills) if (!S.some(E => (area(E, F) || { A: 0 }).A > 1e-9)) say("error", `“${F.name}”涂不出来：${g.lines.length && F.v.above != null ? `under 要写上面那条，above 写下面那条，现在是不是写反了？` : "这一段里没有地方"}也看看 from 和 to`);
      for (const n of g.params) if (![...g.lines.flatMap(L => [...L.uses]), ...[...g.levels.map(l => l.r), ...g.fills.flatMap(F => [F.under, F.above, F.from, F.to]), ...g.gaps.flatMap(D => [D.a, D.b, D.x].filter(Boolean)), ...g.spots.flatMap(p => p.of || p.at)].flatMap(r => [...r.uses])].includes(n)) say("warn", `params 里的 ${n} 哪条算式都没用上，拧它图不会变`);
      if (g.lines.length > 5) say("warn", `${g.lines.length} 条线，分不清谁是谁：最多五条`);
      if (g.fills.length > 4) say("warn", `涂了 ${g.fills.length} 块，颜色会打架：最多四块，或者用 show、hide 换着出`);
    },
  });

  /* ═════ 二、sankey 总量怎么分流 ═════
   * 带子多宽就是多少。改了一支，同一个来源的总量不变：写了 rest 的那支去吸收；没写 rest，别的几支按比例让 */
  const FLOW = /^\s*(.+?)\s*(?:->|→|=>)\s*(.+?)\s*[:：]\s*(-?[\d.]+)\s*(%?)/;
  part("sankey", {
    glow: true,
    inline: { w: 760, h: 500 },
    z: 1,
    grow: 1.6,
    pace: { run: 2.4 },
    make(s) {
      const bad = [],
        list = (Array.isArray(s.flows) ? s.flows : []).map(x => {
          const m = String(x).match(FLOW);
          if (!m) bad.push(`“${x}”看不懂：写成 "从哪 -> 到哪 : 多少"，像 "营收 -> 成本 : 60"；占来源几成就写 "访客 -> 下单 : 3%"`);
          return m && { from: m[1], to: m[2], v0: m[4] ? m[3] / 100 : +m[3], pc: !!m[4], key: m[1] + ">" + m[2] };
        }).filter(Boolean),
        F = list.filter((f, i) => list.findIndex(x => x.key === f.key) === i),
        N = new Map(),
        node = n => N.get(n) || (N.set(n, { name: n, in: [], out: [], col: 0 }), N.get(n));
      if (F.length < list.length) bad.push("同一支写了两遍，合成一行");
      for (const f of F) (node(f.from).out.push(f), node(f.to).in.push(f));
      const all = [...N.values()],
        rest = [].concat(s.rest || []);
      /* 站第几列：离源头最远的那条路有几步。绕回来的走不完，在这里截住 */
      for (let k = 0; k <= all.length; k++)
        for (const f of F) if (N.get(f.to).col <= N.get(f.from).col) k === all.length ? bad.push(`“${f.key}”绕回去了：分流只能往前走，转圈的事用线稿画`) : (N.get(f.to).col = Math.min(all.length, N.get(f.from).col + 1));
      if (bad.length && F.some(f => N.get(f.to).col <= N.get(f.from).col)) all.forEach((n, i) => (n.col = i));
      const props = { run: 1, share: s.share ? 1 : 0 };
      for (const n of all) {
        props[n.name + ".on"] = 1;
        if (!n.in.length) props[n.name] = n.sum = +s.total || sum(n.out.filter(f => !f.pc).map(f => f.v0)) || 100;
      }
      for (const f of F) props[f.key] = f.v0;
      const w = s.w || 1240,
        h = s.h || 640,
        g = { w, h, fs: 24, F, N, all, rest, bad, props, cols: Math.max(1, ...all.map(n => n.col + 1)) };
      /* 漏掉的：进的比出的多，差额自己变成一支。它也要占地方，所以跟别的一起排 */
      const base = this.solve(g, n => props[n]);
      if (s.loss) props[s.loss + ".on"] = 1;
      if (s.loss)
        for (const n of [...all])
          if (n.in.length + n.out.length && n.out.length && base.get(n).in - base.get(n).out > 1e-6) {
            const f = { from: n.name, leak: true, key: n.name + ">" + s.loss, to: s.loss + n.name },
              l = { name: s.loss, leak: true, in: [f], out: [], col: n.col + 1 };
            n.out.push((n.leak = f));
            N.set(f.to, l);
            all.push(l);
            F.push(f);
            g.cols = Math.max(g.cols, l.col + 1);
          }
      /* 隔着几列的，中间补几个看不见的站，带子就会绕开别人走 */
      g.at = Array.from({ length: g.cols }, () => []);
      for (const n of all) g.at[n.col].push(n);
      for (const f of F) {
        f.way = [N.get(f.from)];
        for (let c = f.way[0].col + 1; c < N.get(f.to).col; c++) {
          const v = { ghost: f, col: c, name: "" };
          g.at[c].push(v);
          f.way.push(v);
        }
        f.way.push(N.get(f.to));
      }
      /* 上下次序：跟着上一家走。漏掉的一律沉到底下 */
      const seat = new Map();
      g.at.forEach(L => {
        const want = n => {
          if (n.leak === true) return 1e6;
          const I = n.ghost ? [n.ghost] : n.in;
          return I.length ? sum(I.map(f => seat.get(f.way[f.way.indexOf(n) - 1]) * 100 + N.get(f.from).out.indexOf(f))) / I.length : 0;
        };
        L.map((n, i) => [n, want(n), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).forEach(([n], i) => ((L[i] = n), seat.set(n, i)));
      });
      for (const n of all) {
        n.out.sort((a, b) => seat.get(a.way[1]) - seat.get(b.way[1]) || (a.leak ? 1 : 0) - (b.leak ? 1 : 0));
        n.in.sort((a, b) => seat.get(a.way[a.way.length - 2]) - seat.get(b.way[b.way.length - 2]));
      }
      g.base = this.solve(g, n => props[n]);
      return g;
    },
    /* 从源头往下算：每一支此刻多大，每个站进了多少、出了多少 */
    solve(g, val) {
      const R = new Map();
      for (const n of [...g.all].sort((a, b) => a.col - b.col)) {
        const got = n.in.length ? sum(n.in.map(f => R.get(f) || 0)) : val(n.name),
          O = n.out.filter(f => !f.leak),
          soak = O.filter(f => g.rest.includes(f.to) && !f.pc),
          v = new Map(O.map(f => [f, f.pc ? val(f.key) * got : val(f.key)]));
        if (soak.length) {
          const left = got - sum(O.filter(f => !soak.includes(f)).map(f => v.get(f))),
            w = sum(soak.map(f => f.v0)) || 1;
          for (const f of soak) v.set(f, (left * f.v0) / w);
        } else if (g.base && !n.leak) {
          /* 拧过的照数，没拧过的按比例让；全拧过，就一起按比例缩放 */
          const same = O.filter(f => !f.pc && Math.abs(val(f.key) - f.v0) < 1e-9),
            free = same.length ? same : O.filter(f => !f.pc),
            k = (got - sum(O.filter(f => !free.includes(f)).map(f => v.get(f)))) / (sum(free.map(f => v.get(f))) || 1);
          for (const f of free) v.set(f, v.get(f) * Math.max(0, k));
        }
        for (const f of O) R.set(f, v.get(f));
        const out = sum([...v.values()].map(x => Math.max(0, x)));
        if (n.leak && n.leak !== true) R.set(n.leak, Math.max(0, got - out));
        R.set(n, { in: got, out });
      }
      return R;
    },
    /* 摆位置：每列竖着排，尽量正对着流进来的地方，挤了就让开。返回每个站的 [x, 顶, 高]，每一支在两头的顶 */
    lay(o, val) {
      const g = o.g,
        sim = o.sim || this.fit(o, [n => g.props[n]]),
        R = this.solve(g, val),
        k = Math.min(sim.k, this.fit(o, [val]).k), // 看的人把数拧得比剧本里还大时，跟着缩一缩，不冲出去
        top = -g.h / 2 + topOf(o.spec) + 46,
        bot = g.h / 2 - 12,
        X = c => (g.cols < 2 ? 0 : lerp(-g.w / 2 + 34, g.w / 2 - sim.right, c / (g.cols - 1))),
        high = n => Math.max(3, k * Math.max(0, n.ghost ? R.get(n.ghost) : n.leak === true ? R.get(n.in[0]) : Math.max(R.get(n).in, n.out.length ? R.get(n).out : 0))),
        P = new Map(),
        A = new Map(g.F.map(f => [f, []]));
      g.at.forEach((L, c) => {
        const H = L.map(high),
          want = L.map((n, i) => {
            const I = n.ghost ? [n.ghost] : n.in || [];
            if (!I.length) return (top + bot) / 2;
            return sum(I.map(f => A.get(f)[f.way.indexOf(n) - 1] + Math.max(0, R.get(f) * k) / 2)) / I.length;
          }),
          Y = spread(want, L.slice(1).map((n, i) => (H[i] + H[i + 1]) / 2 + this.gap(g, L[i], n, H[i], H[i + 1])), top + H[0] / 2, bot - H[H.length - 1] / 2);
        L.forEach((n, i) => {
          const y = Y[i] - H[i] / 2;
          P.set(n, { x: X(c), y, h: H[i] });
          if (n.ghost) return A.get(n.ghost).push(y);
          let u = y;
          for (const f of n.in) (A.get(f).push(u), (u += Math.max(0, R.get(f)) * k));
          u = y;
          for (const f of n.out) (A.get(f).push(u), (u += Math.max(0, R.get(f)) * k));
        });
      });
      return { R, P, A, k, X };
    },
    gap(g, a, b, ha, hb) {
      const side = n => n.ghost || !n.out.length; // 名字写在右边的，不占上头的地方
      return a.ghost && b.ghost ? 10 : side(b) ? Math.max(18, 44 - (ha + hb) / 2) : 52;
    },
    /* 一万对应多高：全片最挤的那一刻也放得下。右边给名字留多宽，也看最长的那个 */
    fit(o, S) {
      const g = o.g,
        room = g.h - topOf(o.spec) - 58;
      let k = 1e9;
      for (const val of S) {
        const R = this.solve(g, val);
        for (const L of g.at) {
          const v = L.map(n => Math.max(0, n.ghost ? R.get(n.ghost) : n.leak === true ? R.get(n.in[0]) : Math.max(R.get(n).in, R.get(n).out)));
          for (let i = 0; i < 6; i++) k = Math.min(k, Math.max(room * 0.3, room - sum(L.slice(1).map((n, i) => this.gap(g, L[i], n, v[i] * k, v[i + 1] * k)))) / (sum(v) || 1));
        }
      }
      const last = g.all.filter(n => n.col === g.cols - 1),
        long = S.flatMap(val => last.map(n => LE.measure(this.label(o, n, this.solve(g, val), val).map(x => x[0]).join(""), 28)));
      return { k, right: 48 + Math.min(g.w * 0.4, Math.max(60, ...long)) };
    },
    prepare(o, film) {
      return once(o, "sim", () => {
        rewind(o, film, "run", 0);
        const S = states(o, film);
        return Object.assign(this.fit(o, S), { base: this.solve(o.g, S[0]) });
      });
    },
    /* 一条带子（或者它中间的一缕）的上下两条边。a、b 是从上往下数的第几到第几，lim 流到横轴哪里为止 */
    band(f, G, a, b, lim = 1e9) {
      const up = [],
        dn = [],
        W = 13;
      f.way.slice(1).forEach((n, i) => {
        const [x0, x1] = [G.P.get(f.way[i]).x + W, G.P.get(n).x - W],
          A = G.A.get(f);
        for (let j = 0; j <= 26; j++) {
          const u = j / 26,
            x = lerp(x0, x1, u);
          if (x > lim && up.length && up[up.length - 1][0] >= lim) return;
          const y = lerp(A[i], A[i + 1], step(0, 1, (Math.min(x, lim) - x0) / (x1 - x0)));
          if (Math.min(x, lim) < x0) return;
          up.push([Math.min(x, lim), y + a * G.k]);
          dn.push([Math.min(x, lim), y + b * G.k]);
        }
      });
      return up.length > 1 ? { up, dn, all: up.concat(dn.slice().reverse()) } : null;
    },
    /* 顺着流往前往后找：一个站的水，是从哪一缕来的，又去了哪几缕 */
    trace(g, G, n) {
      const out = [],
        go = (n, a, b, dir) => {
          let u = 0;
          for (const f of dir < 0 ? n.in : n.out) {
            const v = Math.max(0, G.R.get(f)),
              [p, q] = [Math.max(a, u), Math.min(b, u + v)];
            if (q - p > 1e-9) {
              out.push([f, p - u, q - u]);
              const m = g.N.get(dir < 0 ? f.from : f.to);
              let w = 0;
              for (const e of dir < 0 ? m.out : m.in) {
                if (e === f) break;
                w += Math.max(0, G.R.get(e));
              }
              go(m, w + p - u, w + q - u, dir);
            }
            u += v;
          }
        };
      go(n, 0, 1e12, -1);
      go(n, 0, 1e12, 1);
      return out;
    },
    /* 一个站旁边写的字：名字、数、占几成、原来是多少 → [[字, 颜色, 露出几成], …] */
    label(o, n, R, val) {
      const g = o.g,
        of = R => (n.leak === true ? R.get(n.in[0]) : R.get(n).in),
        [v, v0] = [of(R), of((o.sim || {}).base || g.base)],
        off = Math.abs(v - v0) / (Math.abs(v0) || 1),
        all = sum(g.all.filter(m => !m.in.length).map(m => R.get(m).in)),
        T = [[n.name + " ", "ink", 1]];
      if (val(n.name + ".on") < 0.5) return T.concat([["？", "ink", 1]]);
      T.push([kit.num(v) + (o.spec.unit || ""), v < -1e-9 ? "bad" : "ink", 1, true]);
      if (val("share") > 0 && n.in.length) T.push([`，占 ${kit.pct(v / all)}`, "mute", val("share")]);
      if (n.out.length && R.get(n).out - v > 1e-6 && v >= 0) T.push([`，还差 ${kit.num(R.get(n).out - v)}`, "bad", 1]);
      /* 站得太密，中间那几站就不写原来是多少 */
      if (off > 0.004 && !(n.out.length && n.col && o.sim && (g.w - o.sim.right) / g.cols < 200)) T.push([` 原来 ${kit.num(v0)}`, "mute", clamp(off / 0.02)]);
      return T;
    },
    hears: s => {
      const L = (Array.isArray(s.flows) ? s.flows : []).map(x => String(x).match(FLOW)).filter(Boolean).flatMap(m => [m[1], m[2]]);
      return [...new Set(L.concat(s.loss || []))].map(n => [n, n]);
    },
    lights: (o, p) => (["run", "share"].includes(p) ? null : p.includes(">") ? p.split(">")[1] : undefined),
    reads(o, t) {
      const R = this.solve(o.g, n => V(o, n, t)),
        out = {};
      for (const n of o.g.all) out[n.name] = (n.leak === true ? out[n.name] || 0 : 0) + (n.leak === true ? R.get(n.in[0]) : R.get(n).in);
      return out;
    },
    /* 尽头的站，名字写在右边：线从图的右边沿接，不压着字 */
    plug(o, key, t) {
      const n = o.g.all.find(n => n.name === key && n.leak !== true);
      if (!n || n.out.length || n.col < o.g.cols - 1) return null;
      const p = this.lay(o, n => V(o, n, t)).P.get(n);
      return { x: o.g.w / 2 - 2, y: p.y + p.h / 2, w: 0, h: 0 };
    },
    split(o, prop, v) {
      const m = String(v).match(/^(.+?)\s+(-?[\d.]+)$/), // “图.毛利 -> 房租 20”
        k = m && prop + ">" + m[1];
      if (k && o.tr[k]) return [[k, +m[2]]];
      const n = o.g.N.get(prop), // “图.郊区店 160”：只有一支流进它，改的就是这一支
        I = n && !n.leak ? n.in.filter(f => !f.leak) : [];
      return typeof v === "number" && I.length === 1 && !(I[0].pc && v > 1) ? [[I[0].key, v]] : null;
    },
    box(o, key, t) {
      const g = o.g,
        L = g.all.filter(n => n.name === key),
        G = (L.length || o.tr[key]) && this.lay(o, n => V(o, n, t));
      if (L.length) return LE.union(L.map(n => ((p = G.P.get(n)) => ({ x: p.x, y: p.y + p.h / 2, w: 34, h: Math.max(30, p.h) }))()));
      const f = g.F.find(f => f.key === key);
      return f ? around(this.band(f, G, 0, Math.max(0, G.R.get(f))).all) : null;
    },
    draw(q, o, t, a) {
      const g = o.g,
        s = o.spec,
        val = n => V(o, n, t),
        G = this.lay(o, val),
        { R, P } = G,
        C = s.colors || {},
        hue = n => (n.leak === true ? "bad" : C[n.name] || "flow"),
        grow = clamp(a * 1.25),
        xs = u => lerp(G.X(0) - 24, G.X(g.cols - 1) + 24, u),
        now = xs(clamp(val("run")) * ease.io(clamp(a * 1.6 - 0.6))),
        pen = xs(ease.io(grow));
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
      /* 先用铅笔把整张画全，流到哪，墨和颜色就上到哪 */
      const edge = (B, st) => B && [B.up, B.dn].forEach((L, i) => q.line(L, Object.assign({ seed: i + 3, rough: 0.9 }, st)));
      for (const f of g.F) {
        const v = Math.max(0, R.get(f)),
          B = v > 0 && this.band(f, G, 0, v, now);
        if (now < pen) {
          q.lead = 1;
          edge(this.band(f, G, 0, v, pen), { w: 4 });
          q.lead = 0;
        }
        if (!B) continue;
        const c = f.leak ? "bad" : hue(g.N.get(f.to));
        q.fill(B.all, { c: q.col(c, "soft"), a: 0.92 });
        edge(B, { c, w: 3, a: 0.75 });
      }
      /* 说到哪个站，从源头到它、从它到尽头的那一缕一起亮 */
      for (const n of g.all) {
        const u = LE.hot(o, t, n.name);
        if (u.u <= 0) continue;
        for (const [f, x, y] of this.trace(g, G, n)) {
          const B = this.band(f, G, x, y, now);
          if (!B) continue;
          q.fill(B.all, { c: q.col(u.c, "soft"), a: u.u });
          edge(B, { c: u.c, w: 3.5, a: u.u });
        }
      }
      for (const f of g.F) {
        const u = LE.hot(o, t, f.key),
          B = u.u > 0 && this.band(f, G, 0, Math.max(0, R.get(f)), now);
        if (B) (q.fill(B.all, { c: q.col(u.c, "soft"), a: u.u }), edge(B, { c: u.c, w: 4, a: u.u }));
      }
      for (const n of g.all) {
        const p = P.get(n),
          u = LE.hot(o, t, n.name),
          ink = clamp((now - p.x + 24) / 20),
          k = clamp((pen - p.x + 30) / 60),
          c = hue(n),
          mid = p.y + p.h / 2,
          end = !n.out.length;
        if (k <= 0) continue;
        q.lead = ink < 0.5 ? 1 : 0;
        const pts = Pen.rect(p.x, mid, 26, Math.max(8, p.h + 4), 5);
        if (n.leak === true) {
          /* 漏掉的不进站：从断口往下掉 */
          const m = clamp(Math.round(p.h / 70), 1, 4);
          for (let i = 0; i < m; i++) {
            const y = p.y + (p.h * (i + 0.5)) / m - 8;
            q.arrow([[p.x - 10, y], [p.x + 4, y + 3], [p.x + 11, y + 13], [p.x + 13, y + 28]], { c: "bad", w: 4, p: k, hs: 15, rough: 0.4 });
          }
        } else q.solid(pts, { fill: u.u > 0.5 ? u.c : c, p: k, w: 4, shade: 4, seed: LE.hash(n.name) % 50 });
        const over = R.get(n) && R.get(n).out - R.get(n).in;
        if (n.leak !== true && n.out.length && over > 1e-6) hatch(q, Pen.rect(p.x, p.y + p.h - (over * G.k) / 2, 26, over * G.k, 2), "bad", 1, 9);
        const T = this.label(o, n, R, val),
          W = sum(T.map(x => LE.measure(x[0], 28))),
          x0 = end ? p.x + 26 : clamp(p.x - W / 2, -g.w / 2 + 6, g.w / 2 - W - 4),
          y = end ? mid : p.y - 26;
        kit.swash(q, x0 + W / 2, y, W + 16, 40, u);
        let x = x0;
        for (const [w, c, al, num] of T) {
          q.text(w, x, y, { s: 28, wt: c === "mute" ? 600 : 800, al: "left", c: num && u.u > 0.5 ? u.c : c, a: k * al, halo: 8 });
          x += LE.measure(w, 28);
        }
        q.lead = 0;
      }
    },
    tell(o, t) {
      const g = o.g,
        R = this.solve(g, n => V(o, n, t));
      return g.all.map(n => `${n.leak === true ? n.in[0].from + " " : ""}${n.name} ${kit.num(n.leak === true ? R.get(n.in[0]) : R.get(n).in)}${o.spec.unit || ""}`).join("，") + (V(o, "run", t) < 0.99 ? `；正流到 ${Math.round(V(o, "run", t) * 100)}%` : "");
    },
    check(o, say, film) {
      const g = o.g,
        s = o.spec;
      strange(o, say, "flows unit rest loss share total run");
      if (!g.F.length && !g.bad.length) return say("error", '没有分流：写 "flows": ["营收 -> 成本 : 60", "营收 -> 毛利 : 40"]');
      for (const m of g.bad) say("error", m);
      const real = g.all.filter(n => n.leak !== true);
      names(say, real.map(n => n.name), /^(run|share|appear|scale|tint|total)$/);
      for (const n of [].concat(s.rest || [])) if (!real.some(m => m.name === n && m.in.length)) say("error", `rest 写的是“${n}”，可没有哪一支流到它。它是“别的改了，由它去吸收”的那一支，比如净利`);
      if (g.bad.length) return;
      const raw = n => sum(n.in.map(f => (f.pc ? f.v0 * raw(g.N.get(f.from)) : f.leak ? 0 : f.v0))) || n.sum || 0;
      for (const n of real) {
        const O = n.out.filter(f => !f.leak);
        if (!n.in.length || !O.length) {
          if (O.length && O.every(f => f.pc) && sum(O.map(f => f.v0)) < 0.995 && !s.loss) say("error", `“${n.name}”只交代了 ${kit.pct(sum(O.map(f => f.v0)))}：剩下的去哪了？补上一支，或者写 "loss": "漏掉的"`);
          continue;
        }
        const a = raw(n),
          b = sum(O.map(f => (f.pc ? f.v0 * a : f.v0))),
          d = kit.num(Math.abs(a - b));
        if (b - a > 0.005 * a) say("error", `“${n.name}”进来 ${kit.num(a)}，出去 ${kit.num(b)}：多出来 ${d}，对不上。看看是哪一支写错了：${O.map(f => f.to + " " + kit.num(f.pc ? f.v0 * a : f.v0)).join("、")}`);
        else if (a - b > 0.005 * a && !s.loss) say("error", `“${n.name}”进来 ${kit.num(a)}，只出去 ${kit.num(b)}：还差 ${d} 没交代。补一支 "${n.name} -> 哪里 : ${d}"，或者写 "loss": "漏掉的"，差的自动画成漏掉的一股`);
      }
      const big = Math.max(...real.filter(n => !n.in.length).map(n => g.base.get(n).in)),
        thin = g.F.filter(f => !f.leak && f.v0 > 0 && g.base.get(f) / big < 0.004);
      if (thin.length) say("warn", `${thin.map(f => f.to).join("、")} 不到总数的千分之四，带子细得看不见：从中间那一层起另画一张`);
      if (real.length > 12) say("warn", `有 ${real.length} 个站，看不过来：小的几支合成“别的”`);
      if (g.cols > 5) say("warn", `一共分了 ${g.cols - 1} 道，太长：最多四道`);
      for (const f of g.F) if (o.tr[f.key] && f.pc && o.tr[f.key].k.some(k => k.to > 1)) say("error", `${f.key} 写的是占几成，拧它也要用百分数：图.${f.key} 20%`);
      const turned = g.F.find(f => o.tr[f.key] && o.tr[f.key].k.length > 1 && !f.pc);
      if (turned && !s.loss && !g.N.get(turned.from).out.some(f => g.rest.includes(f.to) || f.pc)) say("warn", `改了 ${turned.key}，没写 rest：现在是别的几支按比例让。要是由某一支来吸收，写 "rest": "${g.N.get(turned.from).out.slice(-1)[0].to}"`);
    },
  });

  /* ═════ 三、timeline 几条线并着走的大事 ═════
   * now 走到哪一年，前面的上墨，后面的留着铅笔印。跨度太悬殊就写 breaks，在那几年折断，断口和每段的刻度都写清楚 */
  const LINK = /^\s*(.+?)\s*(?:->|→|=>)\s*(.+?)\s*(?:[:：]\s*(.+?)\s*)?$/;
  const yearly = u => {
    const back = /前$/.test(u);
    return v => {
      const n = Math.abs(v) < 1 ? +Math.abs(v).toPrecision(2) : +Math.abs(v).toFixed(2);
      return back ? (n ? n + u : "今天") : u === "年" ? (v < 0 ? "公元前" + n : n ? String(n) : "公元元年") : n + u;
    };
  };
  part("timeline", {
    glow: true,
    inline: { w: 780, h: 600 },
    z: 1,
    grow: 1.6,
    pace: { now: 2.2, links: 2 },
    make(s) {
      const bad = [],
        ok = isNum(+s.from) && isNum(+s.to) && +s.to > +s.from,
        [t0, t1] = ok ? [+s.from, +s.to] : [0, 100],
        w = s.w || 1260,
        h = s.h || 660,
        fmt = yearly(s.unit || "年"),
        T = ent(s.tracks).map(([name, ev]) => ({ name, L: [] , ev })),
        E = [];
      for (const T1 of T) {
        const put = (n, a, b) => {
          const e = { name: String(n), at: a, b, T: T1 };
          if (!isNum(a) || !isNum(b)) return bad.push(`“${n}”的年份写错了：年份要写成数字，像 "1769": "蒸汽机改良"，公元前写负数 "-221"`);
          if (a < t0 || b > t1) bad.push(`“${n}”在 ${a === b ? a : a + " 到 " + b}，跑到 ${t0} 到 ${t1} 外面去了：改 from、to，或者改年份`);
          if (b < a) bad.push(`“${n}”结束比开始还早：写成 [开始, 结束]`);
          T1.L.push(e);
          E.push(e);
        };
        for (const [y, n] of ent(T1.ev)) for (const x of [].concat(n)) put(x, y.trim() === "" ? NaN : +y, +y);
        for (const [n, r] of ent((s.spans || {})[T1.name])) put(n, ...(Array.isArray(r) && r.length === 2 ? r.map(Number) : [NaN, NaN]));
        for (const e of T1.L.slice(ent(T1.ev).flatMap(x => x[1]).length)) e.span = true;
      }
      for (const n of Object.keys(s.spans || {})) if (!T.some(x => x.name === n)) bad.push(`spans 里的“${n}”不是一条轨。轨有：${T.map(x => x.name).join("、")}`);
      /* 折断的几段：哪段事多，哪段宽 */
      const cut = [].concat(s.breaks || []).map(Number).sort((a, b) => a - b);
      for (const c of cut) if (!(c > t0 && c < t1)) bad.push(`breaks 里的 ${c} 不在 ${t0} 和 ${t1} 中间`);
      const C = [t0, ...cut.filter(c => c > t0 && c < t1), t1],
        fat = C.slice(1).map((c, i) => 2 + E.filter(e => e.at >= C[i] && e.at < c + (i === C.length - 2 ? 1 : 0)).length),
        left = -w / 2 + Math.max(60, ...T.map(x => Math.min(180, LE.measure(x.name, 30)))) + 34,
        B = { x0: left, x1: w / 2 - 46, y0: h / 2 - (cut.length ? 84 : 52), y1: -h / 2 + topOf(s) + 50 };
      let acc = 0;
      const seg = fat.map((f, i) => ({ a: C[i], b: C[i + 1], x0: lerp(B.x0, B.x1, acc / sum(fat)), x1: lerp(B.x0, B.x1, (acc += f) / sum(fat)) }));
      const X = v => {
        const g = seg.find(g => v <= g.b) || seg[seg.length - 1];
        return lerp(g.x0, g.x1, clamp((v - g.a) / (g.b - g.a)));
      };
      for (const g of seg) {
        const T = kit.ticks(g.a, g.b, clamp(Math.round((g.x1 - g.x0) / 130), 2, 8));
        g.step = T.length > 1 ? T[1] - T[0] : g.b - g.a;
        g.ticks = T;
      }
      /* 名字分站在轨的上下两边。每条轨把“谁上谁下”全试一遍，挑挪动最少、又不挡着箭头的 */
      const tall = (B.y0 - B.y1) / Math.max(1, T.length),
        two = tall >= 150,
        lh = two ? 62 : 34,
        stem = clamp((tall - 2 * lh) / 2 - 3, 12, 34),
        links = (Array.isArray(s.links) ? s.links : []).map(l => {
          const m = String(l).match(LINK),
            [a, b] = m ? [1, 2].map(i => E.find(e => e.name === m[i])) : [];
          if (!m) bad.push(`links 里的“${l}”看不懂：写成 "蒸汽机改良 -> 铁路 : 有了动力"`);
          else if (!a || !b) {
            const n = m[a ? 2 : 1],
              g = near(n, E.map(e => e.name));
            bad.push(`links 里的“${n}”不在图上${g ? "，是不是“" + g + "”" : ""}：两头都要写事件的名字，一字不差`);
          } else if (b.b < a.at) bad.push(`links 里“${m[1]} -> ${m[2]}”：${m[2]}（${fmt(b.at)}）比 ${m[1]}（${fmt(a.at)}）还早，果不能在因前头`);
          return a && b ? { a, b, t: m[3] || "", key: a.name + ">" + b.name } : null;
        }).filter(Boolean);
      T.forEach((K, i) => {
        K.y = lerp(B.y1, B.y0, (i + 0.5) / T.length);
        const L = K.L.sort((p, q) => p.at + p.b - q.at - q.b);
        for (const e of L) {
          e.x = (X(e.at) + X(e.b)) / 2;
          e.y = K.y;
          e.when = e.span ? `${fmt(e.at)} 到 ${fmt(e.b)}` : fmt(e.at);
          e.w = two ? Math.max(LE.measure(e.name, 28), LE.measure(e.when, 24)) + 8 : LE.measure(e.name, 28) + LE.measure(e.when, 24) + 18;
        }
        /* 箭头从哪几处出入这条轨：名字别站在那上头。同一条轨上的两件事，箭头从底下绕 */
        const doors = links.flatMap(l => [[l.a, l.b, l.a.span ? l.a.b : l.a.at], [l.b, l.a, l.b.at]].filter(([e]) => e.T === K).map(([, m, v]) => ({ x: X(v), d: Math.sign(T.indexOf(m.T) - i) || 1 })));
        const row = R => spread(R.map(e => e.x), R.slice(1).map((e, i) => (e.w + R[i].w) / 2 + 12), B.x0 - 14 + (R[0] ? R[0].w / 2 : 0), w / 2 - 6 - (R.length ? R[R.length - 1].w / 2 : 0));
        const n = Math.min(L.length, 10);
        let best = null;
        for (let m = 0; m < 1 << n; m++) {
          const R = [L.filter((_, j) => !((m >> Math.min(j, n - 1)) & 1)), L.filter((_, j) => (m >> Math.min(j, n - 1)) & 1)];
          let c = R[1].length * 1.5;
          const at = R.map((r, d) => row(r).map((x, j) => ((c += Math.abs(x - r[j].x) ** 1.3 + 420 * doors.filter(p => p.d === (d ? 1 : -1) && Math.abs(p.x - x) < r[j].w / 2 + 6).length + (x + r[j].w / 2 > w / 2 ? 900 : 0)), x)));
          if (!best || c < best.c) best = { c, R, at };
        }
        if (best) best.R.forEach((r, d) => r.forEach((e, j) => Object.assign(e, { lx: best.at[d][j], up: !d, ly: K.y + (d ? 1 : -1) * (stem + lh / 2) })));
        K.far = Math.max(0, ...L.map(e => Math.abs(e.lx - e.x) - e.w / 2));
      });
      /* 因果箭头挑一条最不压字的路，字也挑一处空地方写 */
      const boxes = E.map(e => ({ x: e.lx, y: e.ly, w: e.w + 8, h: lh + 4 })),
        hit = (x, y, w = 6, h = 6) => sum(boxes.map(b => (Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < (b.h + h) / 2 ? 1 : 0)));
      for (const l of links) {
        const [p, q] = [l.a, l.b],
          d = Math.sign(q.y - p.y),
          px = p.span ? X(p.b) - 8 : p.x,
          qx = q.span ? X(q.at) + 8 : q.x;
        let best = null;
        for (const [u, v] of d ? [[0.5, 0.5], [0.25, 0.75], [0.75, 0.25], [0.12, 0.6], [0.6, 0.12], [0.9, 0.1], [0.1, 0.9]] : [[0.5, -1], [0.5, 1]]) {
          const y0 = p.y + (d || v) * 15,
            y1 = q.y - (d || -v) * 19,
            ya = d ? lerp(y0, y1, u + 0.1) : y0 + v * (stem + lh) * 0.8,
            yb = d ? lerp(y0, y1, v - 0.1) : ya,
            P = Array.from({ length: 25 }, (_, i) => {
              const t = i / 24,
                k = 1 - t;
              return [k * k * k * px + 3 * k * k * t * lerp(px, qx, d ? 0.05 : 0.2) + 3 * k * t * t * lerp(px, qx, d ? 0.95 : 0.8) + t * t * t * qx, k * k * k * y0 + 3 * k * k * t * ya + 3 * k * t * t * yb + t * t * t * y1];
            }),
            c = sum(P.map(z => hit(z[0], z[1]))) + Math.abs(u - 0.5);
          if (!best || c < best.c) best = { c, P };
        }
        l.P = best.P;
        const tw = LE.measure(l.t, 26) + 8,
          at = [12, 10, 14, 8, 16, 6, 18].flatMap(i => [0, -1, 1].map(k => [clamp(l.P[i][0] + k * (tw / 2 + 12), B.x0 + tw / 2, w / 2 - tw / 2 - 4), l.P[i][1], Math.abs(k) * 0.3 + Math.abs(i - 12) * 0.05]));
        const c = at.map(z => 3 * hit(z[0], z[1], tw, 34) + z[2] + sum(T.map(K => (Math.abs(K.y - z[1]) < 24 ? 1.5 : 0))) + sum(E.map(e => (Math.abs(e.y - z[1]) < 30 && Math.abs(e.x - z[0]) < tw / 2 + 14 ? 2 : 0))));
        l.at = at[c.indexOf(Math.min(...c))];
        if (l.t) boxes.push({ x: l.at[0], y: l.at[1], w: tw, h: 36 });
      }
      const props = { now: isNum(s.now) ? s.now : t1, links: 1 };
      for (const e of E) props[e.name + ".on"] = 1;
      for (const l of links) props[l.key + ".on"] = 1;
      return { w, h, fs: 24, B, T, E, seg, X, fmt, links, two, lh, stem, tall, bad, ok, t0, t1, props };
    },
    prepare(o, film) {
      return once(o, "sim", () => {
        rewind(o, film, "now", o.g.t0);
        rewind(o, film, "links", 0);
        return {};
      });
    },
    hears: s => [...ent(s.tracks).flatMap(([n, ev]) => [n, ...ent(ev).flatMap(x => x[1])]), ...ent(s.spans).flatMap(([, v]) => ent(v).map(x => x[0]))].map(n => [n, n]),
    lights: (o, p) => (p === "now" || p === "links" ? null : undefined),
    reads: (o, t) => ({ 年份: V(o, "now", t) }),
    box(o, key) {
      const g = o.g,
        e = g.E.find(e => e.name === key),
        K = g.T.find(K => K.name === key),
        l = g.links.find(l => l.key === key);
      if (e) return LE.union([{ x: e.x, y: e.y, w: 30, h: 30 }, { x: e.lx, y: e.ly, w: e.w, h: g.lh }]);
      if (K) return { x: (g.B.x0 + g.B.x1) / 2, y: K.y, w: g.B.x1 - g.B.x0, h: g.tall };
      return l ? around(l.P) : null;
    },
    draw(q, o, t, a) {
      const g = o.g,
        B = g.B,
        val = n => V(o, n, t),
        now = g.X(clamp(val("now"), g.t0, g.t1)),
        p = ease.io(clamp(a * 1.5)),
        late = clamp(a * 2 - 0.9),
        full = val("now") >= g.t1 - 1e-9,
        /* 走过去以后，用三分之一秒把墨写上去。往回看几眼它那时走到哪，不用记上一帧 */
        trail = [0, 1, 2, 3, 4, 5, 6, 7].map(i => g.X(clamp(V(o, "now", t - i * 0.05), g.t0, g.t1))),
        been = x => (sum(trail.map(n => clamp((n - x) / 6 + 1))) / 8) * late,
        /* 同一样东西画两遍：底下是铅笔印，走到了才盖上墨 */
        both = (u, f) => {
          if (u < 1) ((q.lead = 1), f(1), (q.lead = 0));
          if (u > 0) f(u);
        };
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
      for (const K of g.T) {
        const u = LE.hot(o, t, K.name);
        if (u.u > 0) q.line([[B.x0, K.y], [(B.x0 + B.x1) / 2, K.y], [B.x1, K.y]], { c: q.col(u.c, "soft"), w: 30, a: u.u, rough: 0 });
        q.lead = 1;
        q.line([[B.x0, K.y], [(B.x0 + B.x1) / 2, K.y], [B.x1, K.y]], { w: 5, p, rough: 0.6 });
        q.lead = 0;
        if (now > B.x0 + 1) q.line([[B.x0, K.y], [(B.x0 + now) / 2, K.y], [now, K.y]], { w: 5, p, rough: 0.6 });
        const nw = LE.measure(K.name, 30);
        kit.swash(q, B.x0 - 22 - nw / 2, K.y, nw + 14, 42, u);
        q.text(K.name, B.x0 - 22, K.y, { s: 30, wt: 800, al: "right", p: clamp(a * 2) });
        for (const e of K.L)
          if (e.span) {
            const [x0, x1] = [g.X(e.at), g.X(e.b)],
              u = LE.hot(o, t, e.name),
              bar = (x1, st) => q.solid(Pen.rect((x0 + x1) / 2, K.y, x1 - x0, 24, 11), Object.assign({ shade: 0, w: 4, p: late * clamp(val(e.name + ".on")), seed: 4 }, st));
            q.lead = 1;
            bar(x1, {});
            q.lead = 0;
            if (Math.min(now, x1) - x0 > 4) bar(Math.min(now, x1), { fill: q.col(u.u > 0.5 ? u.c : "ink", "soft"), c: u.u > 0.5 ? u.c : "ink" });
          }
      }
      this.axis(q, g, p, late);
      if (!full) {
        q.line([[now, B.y0], [now, (B.y0 + B.y1) / 2], [now, B.y1 - 20]], { c: "key", w: 4.5, p, rough: 0.4 });
        const s = g.fmt(Math.round(val("now"))) + (g.fmt(1) === "1" ? "年" : ""),
          w = LE.measure(s, 28) / 2 + 20;
        q.tag(s, clamp(now, -g.w / 2 + w, g.w / 2 - w), B.y1 - 24, { c: "key", s: 28, p: late });
      }
      const many = val("links") * g.links.length;
      g.links.forEach((l, i) => {
        const on = clamp(many - i) * clamp(val(l.key + ".on")),
          u = LE.hot(o, t, l.key),
          both2 = Math.min(LE.hot(o, t, l.a.name).u, LE.hot(o, t, l.b.name).u),
          hot = Math.max(u.u, both2),
          c = hot > 0.5 ? "key" : "flow";
        if (on <= 0) return;
        both(been(l.b.span ? g.X(l.b.at) : l.b.x) * on, k => {
          const z = q.lead ? on * late : k;
          q.arrow(l.P, { c, w: 5 + 2 * hot, p: z, rough: 0.5, hs: 20 });
          q.text(l.t, l.at[0], l.at[1], { s: 26, c, p: clamp(z * 2 - 0.8), halo: 10 });
        });
      });
      for (const e of g.E) {
        const u = LE.hot(o, t, e.name),
          on = clamp(val(e.name + ".on")),
          x = e.span ? g.X(e.at) : e.x,
          d = e.up ? -1 : 1,
          foot = [clamp(e.x, e.lx - e.w / 2 + 12, e.lx + e.w / 2 - 12), e.ly - (d * g.lh) / 2 + d * 3];
        if (on <= 0) continue;
        if (u.u > 0 && been(x) > 0) kit.swash(q, e.lx, e.ly, e.w + 8, g.lh + 4, u);
        both(been(x) * on, k => {
          const z = q.lead ? on * late : k;
          q.line([[e.x, e.y + d * (e.span ? 12 : 10)], foot], { c: "ink", w: 3, p: z, rough: 0.3 });
          if (!e.span) q.solid(Pen.oval(e.x, e.y, 11 + 3 * u.u), { fill: u.u > 0.5 ? u.c : q.lead ? "card" : "ink", p: z, w: 4, shade: 0 });
          if (g.two) {
            q.text(e.name, e.lx, e.ly + (e.up ? 15 : -13), { s: 28, wt: 800, p: z, halo: 8, c: u.u > 0.5 ? u.c : "ink" });
            q.text(e.when, e.lx, e.ly + (e.up ? -16 : 17), { s: 24, wt: 600, c: "mute", p: z, halo: 8 });
          } else {
            const w = LE.measure(e.when, 24);
            q.text(e.when, e.lx - e.w / 2 + 4, e.ly, { s: 24, wt: 600, c: "mute", al: "left", p: z, halo: 8 });
            q.text(e.name, e.lx - e.w / 2 + w + 12, e.ly, { s: 28, wt: 800, al: "left", p: z, halo: 8, c: u.u > 0.5 ? u.c : "ink" });
          }
        });
      }
    },
    /* 时间轴。折断的地方撕开一道口子，每段底下写明一格是多少年 */
    axis(q, g, p, late) {
      const B = g.B,
        put = [];
      q.arrow([[B.x0 - 6, B.y0], [(B.x0 + B.x1) / 2, B.y0], [B.x1 + 26, B.y0]], { w: 4.5, p, rough: 0.6, hs: 17 });
      const label = (v, must) => {
        const x = g.X(v),
          t = g.fmt(v),
          w = LE.measure(t, 24) + 14;
        if (!must && put.some(r => Math.abs(r[0] - x) < (r[1] + w) / 2)) return;
        put.push([x, w]);
        q.text(t, clamp(x, -g.w / 2 + w / 2, g.w / 2 - w / 2), B.y0 + 28, { s: 24, wt: must ? 800 : 600, c: must ? "ink" : "mute", p: late });
      };
      g.seg.slice(1).forEach(k => label(k.a, true));
      for (const k of g.seg) {
        for (const v of k.ticks) (q.line([[g.X(v), B.y0], [g.X(v), B.y0 + 10]], { w: 3, p: late, rough: 0 }), label(v));
        if (g.seg.length > 1) {
          const t = `一格 ${kit.num(k.step)}${g.fmt(1) === "1" ? "年" : g.fmt(1).slice(1).replace(/前$/, "")}`;
          q.text(t, (k.x0 + k.x1) / 2, B.y0 + 64, { s: 24, wt: 700, c: "mute", p: LE.measure(t, 24) < k.x1 - k.x0 - 10 ? late : 0 });
        }
      }
      g.seg.slice(1).forEach(k => {
        const side = d => Array.from({ length: 23 }, (_, i) => [k.x0 + d * 8 + (i % 2 ? 5 : -5), lerp(B.y1 + 4, B.y0 + 12, i / 22)]);
        q.fill(side(-1).concat(side(1).reverse()), { c: "bg0", a: late, any: true });
        for (const d of [-1, 1]) q.line(side(d), { c: "mute", w: 2.6, p: late, rough: 0 });
      });
    },
    tell(o, t) {
      const g = o.g,
        y = V(o, "now", t),
        L = [...g.E].sort((a, b) => a.at - b.at),
        was = L.filter(e => e.at <= y);
      return `走到 ${g.fmt(Math.round(y))}；已经发生：${was.slice(-4).map(e => `${e.name}（${e.when}）`).join("、") || "还没有"}；还没到：${L.slice(was.length, was.length + 3).map(e => e.name).join("、") || "没有了"}`;
    },
    check(o, say) {
      const g = o.g,
        s = o.spec;
      strange(o, say, "from to tracks spans links breaks unit now");
      if (!g.ok) say("error", '写上从哪年到哪年："from": 1750, "to": 1950，公元前写负数');
      if (!g.E.length) return say("error", '没有事件：写 "tracks": { "技术": { "1769": "蒸汽机改良" } }，前面是年份，后面是短名');
      for (const m of g.bad) say("error", m);
      names(say, [...g.T, ...g.E].map(e => e.name), /^(now|links|from|to|appear|scale|tint)$/);
      if (g.T.length > 5) say("warn", `${g.T.length} 条轨，挤得字都叠上了：最多五条`);
      if (g.T.length < 2) say("warn", "只有一条轨，看不出谁和谁并着走：把另一条线也写上，或者改画成线稿");
      for (const K of g.T) {
        if (K.L.length > 7) say("warn", `“${K.name}”这条轨上有 ${K.L.length} 件事，看不过来：留下六七件最要紧的`);
        else if (K.far > 70) say("warn", `“${K.name}”上有几件事挤在一起，名字被推得老远：名字写短些，或者写 "breaks": [年份]，把空着的那段折起来`);
      }
      const long = g.E.filter(e => e.name.length > 9);
      if (long.length) say("warn", `名字太长：“${long[0].name}”。九个字以内，细的交给嘴说`);
      if (g.T.length > 1 && !g.links.length) say("warn", '几条轨之间一根箭头都没有，看不出谁引出了谁：写 "links": ["甲 -> 乙 : 为什么"]');
      if (g.links.length > 6) say("warn", `${g.links.length} 根因果箭头，缠在一起了：留最要紧的四五根`);
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
