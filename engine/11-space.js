/* Live Explainer v2 · 11 位置：平面、立体、一根轴
 *   space  一块平面。点和象限、点云、向量和变换、等高线下山都在这上面；还能整个压到一根轴上，看丢掉了什么
 *   solid  三根轴的斜视图。三个向量撑起的体积；平面上分不开的点，抬高了一刀切开
 *   axis   一根连续的轴，被人切成几段。东西没动，切口动了，它就换了名字
 * 剧本只写原始的数：相关系数、行列式、夹角、梯度、落在哪一段，全在这里算 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, rng, Pen, part, kit } = LE;
  const V = (o, n, t) => o.tr[n].at(t),
    num = kit.num,
    RAD = Math.PI / 180,
    keys = x => Object.keys(x && typeof x === "object" ? x : {}),
    mean = L => L.reduce((a, b) => a + b, 0) / (L.length || 1),
    fin = (L, n) => Array.isArray(L) && L.every(v => typeof v === "number" && isFinite(v)) && (!n || L.length === n),
    nums = v => (String(v).match(/-?\d*\.?\d+/g) || []).map(Number), // “图.甲 30 4”：一次给几个数
    wide = (s, z) => LE.measure(s, z),
    late = a => clamp(a * 2 - 1);

  /* ═════ 共用的零件 ═════ */
  /* 算式。写剧本的常漏乘号，“8y^2”“x²”都认；负号前补个 0，不然 -x^2 会被当成 (-x)^2 */
  const formula = src => {
    const s = String(src).replace(/\s+/g, "").replace(/\*\*/g, "^").replace(/²/g, "^2").replace(/³/g, "^3").replace(/([\d)])(?=[a-zA-Z(])/g, "$1*").replace(/(^|[(,])-/g, "$10-");
    try {
      const f = LE.parseExpr(s),
        g = (x, y) => f({ x, y });
      return /^[\w.+\-*/^(),]+$/.test(s) && [[0.3, 0.7], [2.3, 1.9]].some(p => isFinite(g(...p))) ? g : null;
    } catch (e) {
      return null;
    }
  };
  /* 点写成 [30, 4]，或 { at: [30, 4], r, tint } */
  const spotOf = (v, n = 2) => {
    const s = Array.isArray(v) ? { at: v } : Object.assign({}, v);
    if (!s.at) s.at = s.to || [s.x, s.y, s.z].slice(0, n);
    s.ok = fin(s.at, n);
    if (!s.ok) s.at = [1, 1, 1].slice(0, n);
    return s;
  };
  /* 标题一行，轴名和读数一行，底下留给刻度 */
  const room = (s, W, H, { left = 14, foot = 14, side = 0, right = 14 } = {}) => {
    const w = +s.w || W,
      h = +s.h || H,
      low = side && h > w * 0.9 ? 210 : 0; // 竖着的版面，右边那栏读数挪到底下，图才不会只剩窄窄一条
    return { w, h, fs: 24, ty: 25 - h / 2, side, low, B: { x0: left - w / 2, x1: w / 2 - right - (low ? 0 : side), y0: h / 2 - foot - low, y1: (s.t ? 116 : 68) - h / 2 } };
  };
  /* 右上角的读数，和 y 轴的名字在同一行。[字, 颜色, 亮不亮] */
  const read = (q, B, L, a) => {
    let x = B.x1;
    for (const [s, c, hot] of L.filter(Boolean).reverse()) {
      const w = wide(s, 30);
      if (hot) kit.swash(q, x - w / 2, B.y1 - 43, w + 20, 44, hot);
      q.text(s, x, B.y1 - 44, { s: 30, wt: 800, c: c || "ink", al: "right", p: late(a) });
      x -= w + 28;
    }
  };
  /* 要的是读数，线就从右上角那行字的末尾出去，不从图中间横穿 */
  const outlet = (g, x = g.w / 2 - 30) => ({ x, y: g.B.y1 - 44, w: 0, h: 0 });
  const inside = (q, B, f) => {
    q.c.save();
    q.c.beginPath();
    q.c.rect(B.x0, B.y1, B.x1 - B.x0, B.y0 - B.y1);
    q.c.clip();
    f();
    q.c.restore();
  };
  /* 画圈：收笔多搭一小段，接头处才不会留个尖 */
  const loop = (q, P, o) => q.line(P.concat(P.slice(0, 2)), Object.assign({ rough: 0.8 }, o));
  const disc = (q, x, y, r, fill, p = 1, c = "ink", w = 4) => {
    const P = Pen.oval(x, y, r * lerp(0.5, 1, ease.back(clamp(p))));
    q.fill(P, { c: fill, a: clamp(p * 2 - 0.6) });
    if (w) loop(q, P, { c, w, p });
  };
  const over = (a, b) => Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) * Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y));
  const least = (L, cost) => L.reduce((a, b) => (cost(b) < cost(a) - 1e-6 ? b : a));
  /* 值得看一眼的时刻：每个动作走到一半、走完。数是别的图传来的，不知道它什么时候变，就整节课匀着看 */
  const moments = (o, film) => {
    const T = new Set([-1]);
    for (const n in o.tr) {
      for (const s of o.tr[n].k) if (s.b > 0) T.add(s.b).add((s.a + s.b) / 2);
      if (o.tr[n].fed) for (let i = 0; i <= 24; i++) T.add(((film.total || 60) * i) / 24);
    }
    return [...T];
  };
  /* 台词里叫得出的部位，动作和线也能这么叫：mark 图.谷底、图.最优 -> 下一步 */
  const called = L => Object.fromEntries(L.filter(([w, k]) => w !== k && !L.some(p => p[0] === w && p[1] === w)).reverse());
  /* 整节课里这样东西会变成的每一种样子，旋钮拧到两头也算上。取景、摆字只定一次，讲到一半不会忽然跳 */
  const looks = (o, film) => {
    /* 横竖由别处灌进来的箭头，方向和长短照着横竖现算 */
    const via = f => n => {
      const m = /^(.*)\.(turn|len)$/.exec(n);
      if (!m || !o.tr[m[1] + ".x"]) return f(n);
      const [x, y] = [f(m[1] + ".x"), f(m[1] + ".y")];
      return m[2] === "len" ? Math.hypot(x, y) : Math.atan2(y, x) / RAD;
    };
    const out = moments(o, film).map(t => n => V(o, n, t));
    for (const k of film.order) {
      const D = (k.is === "knob" && k.drives) || [];
      if (D.some(d => d.o === o))
        for (const u of [0, 0.25, 0.5, 0.75, 1]) {
          const v = k.g.pills ? Math.round(u * (k.g.pills.length - 1)) : lerp(k.g.a, k.g.b, u),
            set = Object.fromEntries(D.filter(d => d.o === o).map(d => [d.prop, d.f(v)]));
          for (const t of [-1, 1e9]) out.push(via(n => (n in set ? set[n] : V(o, n, t))));
        }
    }
    return out;
  };
  /* 一块矩阵，每一列顶上写着它是谁 */
  const mat = (q, x, y, M, heads, p) => {
    const cw = M.length > 2 ? 74 : 84,
      w = M[0].length * cw,
      h = M.length * 46,
      X = j => x + (j + 0.5) * cw - w / 2;
    M.forEach((r, i) => r.forEach((v, j) => q.text(num(v), X(j), y + (i + 0.5) * 46 - h / 2, { s: 30, p })));
    for (const d of [-1, 1]) q.line([[w / 2 - 6, -h / 2], [w / 2 + 6, -h / 2], [w / 2 + 6, 0], [w / 2 + 6, h / 2], [w / 2 - 6, h / 2]].map(v => [x + d * v[0], y + v[1]]), { w: 4, p, rough: 0.4 });
    heads.forEach((s, j) => q.text(s, X(j), y - h / 2 - 22, { s: 26, c: "mute", p }));
  };
  /* 右边一栏读数：一样样往下排，整栏上下居中；竖屏时排在图的底下，分两栏。每样 [高, 画法(中线的 y)] */
  const column = (o, L) => {
    const { B, w, h, side, low } = o.g,
      put = (L, x, mid) => {
        let y = mid - L.reduce((a, b) => a + b[0], 0) / 2;
        for (const [h, f] of L) {
          f(x, y + h / 2);
          y += h;
        }
      };
    L = L.filter(Boolean);
    if (!low) return put(L, w / 2 - side / 2 - 2, (B.y0 + B.y1) / 2 - 18);
    const n = L.findIndex(e => e[0] > 100) + 1; // 矩阵放左边，它后面的话放右边
    put(L.slice(0, n), -w / 4, (h - low) / 2);
    put(L.slice(n), w / 4, (h - low) / 2);
  };
  /* 两根轴用同一把尺：圆才是圆。范围差得太远，就只好各量各的。上面空出来的一截收掉，标题才挨得着图 */
  const even = (g, x, y) => {
    const { B } = g,
      [w, h, dx, dy] = [B.x1 - B.x0, B.y0 - B.y1, x[2] - x[1], y[2] - y[1]],
      k = Math.min(w / dx, h / dy),
      gap = h - k * dy;
    if (k * dx <= w * 0.4 || k * dy <= h * 0.4) return B;
    g.h -= gap;
    g.ty += gap / 2;
    return Object.assign(B, { x0: B.x0 + (w - k * dx) / 2, x1: B.x1 - (w - k * dx) / 2, y0: B.y0 - gap / 2, y1: B.y1 + gap / 2 });
  };
  /* 等高线：一格格看哪条边被穿过，再把短线头接成长线。Z[j][i] 是格点上的高度，at 把格子坐标换成要画的地方 */
  const contour = (Z, L, at) => {
    const P = new Map(),
      near = new Map(),
      seen = new Set(),
      out = [];
    const cut = (i, j, k, l) => {
      const a = Z[j][i] - L,
        b = Z[l][k] - L,
        id = [i, j, k, l].join();
      if (a < 0 === b < 0) return null;
      if (!P.has(id)) {
        P.set(id, at(lerp(i, k, a / (a - b)), lerp(j, l, a / (a - b))));
        near.set(id, []);
      }
      return id;
    };
    for (let j = 0; j + 1 < Z.length; j++)
      for (let i = 0; i + 1 < Z[0].length; i++) {
        const E = [cut(i, j, i + 1, j), cut(i + 1, j, i + 1, j + 1), cut(i, j + 1, i + 1, j + 1), cut(i, j, i, j + 1)].filter(Boolean);
        for (let m = 0; m + 1 < E.length; m += 2) {
          near.get(E[m]).push(E[m + 1]);
          near.get(E[m + 1]).push(E[m]);
        }
      }
    const walk = (id, close) => {
      const c = [];
      for (let p = id; p; p = near.get(p).find(x => !seen.has(x))) {
        seen.add(p);
        c.push(P.get(p));
      }
      if (c.length > 2) out.push({ c, close });
    };
    for (const [id, L] of near) if (L.length < 2 && !seen.has(id)) walk(id, false);
    for (const id of near.keys()) if (!seen.has(id)) walk(id, true);
    return out;
  };
  const heights = (f, x, y, n, m) => Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => f(lerp(x[0], x[1], i / n), lerp(y[0], y[1], j / m))));
  /* 字段名写错的、名字里带点的，当场说出来 */
  const COMMON = new Set("is t w h at size z tint free aka means".split(" "));
  const proof = (o, say, list, names) => {
    for (const k of keys(o.spec)) if (k[0] !== "_" && !COMMON.has(k) && !list.includes(k) && !o.tr[k]) say("error", `不认识“${k}”。这里能写的是：${list.join("、")}`);
    for (const k of names) if (/[\s.]/.test(k)) say("error", `名字“${k}”里不能有空格和点`);
  };

  /* ═════ 一、平面 · 点、点云、象限 ═════ */
  const unit = L => {
    const m = mean(L),
      d = Math.sqrt(mean(L.map(v => (v - m) ** 2)));
    return { m, d, z: L.map(v => (d > 1e-9 ? (v - m) / d : 0)) };
  };
  /* 只写了名字没写范围的，按数据留一圈边 */
  const axisOf = (v, L) => {
    const s = Array.isArray(v) ? v : [typeof v === "string" ? v : ""],
      { m, d: e } = unit(L),
      a = L.length ? Math.min(m - 2.1 * e, ...L) : 0,
      b = L.length ? Math.max(m + 2.1 * e, ...L) : 1,
      d = (b - a || 1) * 0.06;
    return +s[2] > +s[1] ? s : [s[0], a - d, b + d, s[3]];
  };
  /* 点云拆成两半：横着的，和跟横着的毫不相干的。r 一变，只是按新的比例把两半兑在一起，还是那一批点 */
  const cloudOf = c => {
    const real = Array.isArray(c),
      n = real ? 0 : clamp(Math.round(+c.n || 80), 8, 400),
      R = rng("点云" + (c.seed || n)),
      one = () => clamp(Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(2 * Math.PI * R()), -2.5, 2.5),
      L = real ? c.filter(p => fin(p, 2)) : Array.from({ length: n }, () => [one(), one()]),
      x = unit(L.map(p => p[0])),
      y = unit(L.map(p => p[1])),
      r = clamp(mean(x.z.map((v, i) => v * y.z[i])), -1, 1);
    return { real, L, x, y, e: unit(y.z.map((v, i) => v - r * x.z[i])).z, r: real ? r : clamp(+c.r || 0, -1, 1) };
  };

  const Flat = {
    make(s) {
      const P = keys(s.points).map(k => Object.assign({ k }, spotOf(s.points[k]))),
        C = s.cloud ? cloudOf(s.cloud) : null,
        raw = i => P.map(p => p.at[i]).concat(C && C.real ? C.L.map(p => p[i]) : []),
        x = axisOf(s.x, raw(0)),
        y = axisOf(s.y, raw(1)),
        N = keys(s.regions).map(k => ({ k, r: rule(s.regions[k]) })),
        g = room(s, C && !P.length ? 860 : 1120, 640, { left: 34 + Math.max(...kit.ticks(y[1], y[2]).map(v => wide(num(v), 24))), foot: 88, right: 34 }),
        B = N.some(n => n.r && /\^|\*\*|²|sqrt/.test(s.regions[n.k])) ? even(g, x, y) : g.B,
        X = v => lerp(B.x0, B.x1, (v - x[1]) / (x[2] - x[1])),
        Y = v => lerp(B.y0, B.y1, (v - y[1]) / (y[2] - y[1])),
        mid = Array.isArray(s.mid) ? s.mid : [(x[1] + x[2]) / 2, (y[1] + y[2]) / 2],
        pr = s.press && typeof s.press === "object" ? s.press.to : null,
        props = { press: 0, "press.y": 0, "press.line": pr != null ? 1 : 0, "press.turn": +pr || 0 };
      if (C) {
        /* 点云的画框近乎方的，两根轴散开一样远：毫不相干时才真是一团圆 */
        const cut = Math.max(0, B.x1 - B.x0 - (B.y0 - B.y1) * 1.12) / 2,
          d = (B.y0 - B.y1) / 6;
        if (!P.length) (B.x0 += cut), (B.x1 -= cut);
        if (!C.real) {
          Object.assign(C.x, { m: (x[1] + x[2]) / 2, d: (d / (B.x1 - B.x0)) * (x[2] - x[1]) });
          Object.assign(C.y, { m: (y[1] + y[2]) / 2, d: (y[2] - y[1]) / 6 });
        }
        Object.assign(props, { r: C.r, "cloud.on": 1, "oval.on": 1 });
      }
      for (const p of P) Object.assign(props, { [p.k + ".x"]: p.at[0], [p.k + ".y"]: p.at[1], [p.k + ".on"]: 1 });
      const Q = (Array.isArray(s.quads) ? s.quads : []).slice(0, 4).map((n, i) => {
        const l = i === 1 || i === 2,
          [a, b] = l ? [B.x0, X(mid[0])] : [X(mid[0]), B.x1],
          [c, d] = i < 2 ? [B.y1, Y(mid[1])] : [Y(mid[1]), B.y0];
        return { k: String(n), l, up: i < 2, x: (a + b) / 2, y: (c + d) / 2, w: b - a, h: d - c };
      });
      g.zones = [];
      if (N.length) Zone.make(g, s, N, x, y, props);
      return Object.assign(g, { P, C, Q, N, x, y, X, Y, mid: [X(mid[0]), Y(mid[1])], side: {}, keep: ["goal"], props });
    },
    /* 每个点此刻的老家 h，和它压到了哪儿 at */
    all(o, t) {
      const g = o.g,
        L = g.P.map(p => ({ p, h: [g.X(V(o, p.k + ".x", t)), g.Y(V(o, p.k + ".y", t))], r: clamp(+p.r || 17, 9, 90), on: V(o, p.k + ".on", t) }));
      if (g.C) {
        const { x, y, e } = g.C,
          r = clamp(V(o, "r", t), -1, 1);
        x.z.forEach((v, i) => L.push({ h: [g.X(x.m + x.d * v), g.Y(y.m + y.d * (r * v + Math.sqrt(1 - r * r) * e[i]))], r: 8, on: V(o, "cloud.on", t) }));
      }
      const [px, py, pl] = ["press", "press.y", "press.line"].map(n => clamp(V(o, n, t))),
        th = V(o, "press.turn", t) * RAD,
        u = [Math.cos(th), -Math.sin(th)],
        c = [0, 1].map(i => mean(L.map(d => d.h[i])));
      for (const d of L) {
        d.s = (d.h[0] - c[0]) * u[0] + (d.h[1] - c[1]) * u[1];
        d.at = [[[d.h[0], g.B.y0], px], [[g.B.x0, d.h[1]], py], [[c[0] + d.s * u[0], c[1] + d.s * u[1]], pl]].reduce((a, [b, w]) => [lerp(a[0], b[0], w), lerp(a[1], b[1], w)], d.h);
      }
      const all = mean(L.map(d => (d.h[0] - c[0]) ** 2 + (d.h[1] - c[1]) ** 2));
      return { L, px, py, pl, u, c, sunk: Math.max(px, py, pl), keep: all ? Math.round((mean(L.map(d => d.s ** 2)) / all) * 100) : 100 };
    },
    /* 散得最开的那个方向（主成分），按画面上看到的算 */
    best(o, t) {
      const { L, c } = Flat.all(o, t),
        m = f => mean(L.map(d => f(d.h[0] - c[0], c[1] - d.h[1])));
      return Math.atan2(2 * m((x, y) => x * y), m((x, y) => x * x - y * y)) / 2 / RAD;
    },
    /* 名字摆在点的哪一侧、象限名写在哪个角：都挑整节课里碰得最少的 */
    prepare(o, film) {
      const g = o.g,
        B = g.B;
      if (g.set) return;
      g.set = !!film.ready; // 还在排版面时的草样不算数，动作都写好了才定
      const S = moments(o, film).map(t => Flat.all(o, t).L.filter(d => d.p)),
        done = S.map(L => L.map(d => ({ x: d.h[0], y: d.h[1], w: d.r * 2 + 8, h: d.r * 2 + 8 }))),
        cost = (R, j) => done[j].reduce((a, b) => a + over(R, b), 0) + 60 * (Math.max(0, R.x + R.w / 2 - B.x1) + Math.max(0, B.x0 + 6 - R.x + R.w / 2) + Math.max(0, R.y + 18 - B.y0) + Math.max(0, B.y1 + 14 - R.y));
      g.P.forEach((p, i) => {
        g.side[p.k] = least([0, 1, 2, 3], d => d + S.reduce((a, L, j) => a + cost(Flat.name(L[i], d), j), 0));
        S.forEach((L, j) => done[j].push(Flat.name(L[i], g.side[p.k])));
      });
      for (const z of g.Q) {
        const w = wide(z.k, 28),
          put = ([l, up]) => ({ x: z.x + (l ? -1 : 1) * (z.w / 2 - 22 - w / 2), y: z.y + (up ? -1 : 1) * (z.h / 2 - (up ? 28 : 42)), w: w + 24, h: 44 });
        z.at = put(least([[z.l, z.up], [!z.l, z.up], [z.l, !z.up], [!z.l, !z.up]], c => S.reduce((a, _, j) => a + cost(put(c), j), 0)));
      }
    },
    name(d, side) {
      const w = wide(d.p.t || d.p.k, 30),
        [x, y] = d.h;
      return Object.assign({ w: w + 6, h: 36 }, side < 2 ? { x: x + (side ? -1 : 1) * (d.r + 9 + w / 2), y } : { x, y: y + (side > 2 ? 1 : -1) * (d.r + 22) });
    },
    box(o, key, t) {
      const g = o.g,
        B = g.B,
        d = g.P.some(p => p.k === key) && Flat.all(o, t).L.find(d => d.p && d.p.k === key),
        mx = (B.x0 + B.x1) / 2,
        my = (B.y0 + B.y1) / 2;
      if (d) return { x: d.at[0], y: d.at[1], w: d.r * 2 + 10, h: d.r * 2 + 10 };
      if (key && key === g.x[0]) return { x: mx, y: B.y0 + 44, w: B.x1 - B.x0, h: 84 };
      if (key && key === g.y[0]) return { x: B.x0 - 20, y: my, w: 90, h: B.y0 - B.y1 };
      if (key === "line" || (g.C && (key === "cloud" || key === "oval"))) return { x: mx, y: my, w: (B.y0 - B.y1) * 0.75, h: (B.y0 - B.y1) * 0.75 };
      return g.Q.find(z => z.k === key) || (g.N.length ? Zone.box(o, key, t) : null);
    },
    plug: (o, key) => (key === "cloud" ? outlet(o.g) : null),
    reads(o, t) {
      const g = o.g,
        R = g.C ? { 相关系数: clamp(V(o, "r", t), -1, 1) } : {};
      if (g.P.length + (g.C ? 3 : 0) > 2) R.留住 = Flat.all(o, t).keep;
      return Object.assign(R, g.goal ? Zone.reads(o, t) : {});
    },
    spots: o => o.g.P.concat(o.g.Q).map(p => p.k).concat(o.g.x[0] || [], o.g.y[0] || [], o.g.C ? ["cloud", "oval"] : [], o.g.N.map(n => n.k), o.g.N.length ? "all" : [], o.g.goal ? "best" : [], "line"),
    hears: s => keys(s.points).map(k => [(s.points[k] && s.points[k].t) || k, k]).concat([].concat(s.quads || [], [s.x, s.y].filter(Array.isArray).map(v => v[0])).map(k => [k, String(k)]), s.cloud ? [["椭圆", "oval"], ["相关系数", "cloud"], ["这些点", "cloud"]] : [], s.regions ? keys(s.regions).map(k => [k, k]).concat([["都满足", "all"], ["可行", "all"], ["最优", "best"]], s.goal && typeof s.goal === "object" ? keys(s.goal).map(k => [k, "best"]) : []) : []),
    lights: (o, p) => ({ press: o.g.x[0], "press.y": o.g.y[0], "press.line": "line", "press.turn": "line", r: "cloud", goal: "best" })[p] || (p.startsWith("limit.") ? p.slice(6) : undefined),
    split: (o, p, v) => (p === "press.to" ? [["press.line", 1], ["press.turn", v === "best" ? Flat.best(o, 1e9) : +v || 0]] : o.tr[p + ".x"] && nums(v).length === 2 ? nums(v).map((n, i) => [p + (i ? ".y" : ".x"), n]) : null),
    draw(q, o, t, a) {
      const g = o.g,
        B = g.B,
        F = Flat.all(o, t),
        U = F.sunk,
        live = F.L.filter(d => d.on > 0.02),
        hot = (...k) => LE.hot(o, t, ...k);
      for (const z of g.Q) {
        const h = hot(z.k);
        if (h.u > 0) q.fill(Pen.rect(z.x, z.y, z.w - 6, z.h - 6, 14), { c: q.col(h.c, "soft"), a: h.u * 0.75 });
        q.text(z.k, z.at.x, z.at.y, { s: 28, c: h.u > 0.5 ? h.c : "mute", halo: 6, p: late(a) });
      }
      if (g.Q.length) for (const L of [[[g.mid[0], B.y0], [g.mid[0], B.y1]], [[B.x0, g.mid[1]], [B.x1, g.mid[1]]]]) q.line(L, { c: "mute", w: 3, dash: [10, 11], p: clamp(a * 1.6 - 0.4), rough: 0 });
      for (const v of [g.x, g.y]) {
        const w = wide(v[0] + (v[3] ? `（${v[3]}）` : ""), 28);
        kit.swash(q, v === g.y ? B.x0 - 6 + w / 2 : (B.x0 + B.x1) / 2, v === g.y ? B.y1 - 43 : B.y0 + 67, w + 18, 40, hot(v[0]));
      }
      const Z = g.N.length ? Zone.draw(q, o, t, a) : null;
      kit.axes(q, B, g.x, g.y, a);
      /* 落上去的那根轴，加粗一道 */
      for (const [u, e] of [[F.px, [B.x1, B.y0]], [F.py, [B.x0, B.y1]]]) if (u > 0) q.line([[B.x0, B.y0], e], { c: "key", w: 7, a: u, rough: 0.6 });
      if (F.pl > 0) {
        const at = s => [F.c[0] + s * F.u[0], F.c[1] + s * F.u[1]],
          S = live.map(d => d.s);
        inside(q, B, () => q.line([at(-2000), at(2000)], { w: 4, a: F.pl, rough: 0 }));
        q.line([at(Math.min(...S)), at(0), at(Math.max(...S))], { c: "key", w: 13, a: 0.55 * F.pl, rough: 0.5 });
      }
      if (g.C) {
        const { x, y } = g.C,
          r = clamp(V(o, "r", t), -1, 1),
          on = V(o, "oval.on", t),
          h = hot("oval", "cloud"),
          E = Array.from({ length: 90 }, (_, i) => i * 4 * RAD).map(z => [g.X(x.m + x.d * 2 * Math.cos(z)), g.Y(y.m + y.d * 2 * (r * Math.cos(z) + Math.sqrt(1 - r * r) * Math.sin(z)))]);
        q.fill(E, { c: q.col("flow", "soft"), a: 0.55 * on * late(a) * (1 - 0.6 * U) });
        loop(q, E, { c: h.u > 0.5 ? "key" : "flow", w: 4 + 2 * h.u, p: clamp(a * 1.7 - 0.7) * on, a: 1 - 0.6 * U });
      }
      /* 影子留在老家，淡淡一条线牵着，才看得出谁从哪儿落下来 */
      if (U > 0)
        for (const d of live) {
          q.line([d.h, d.at], { c: "mute", w: d.p ? 3 : 1.8, a: (d.p ? 0.75 : 0.32) * d.on, dash: d.p ? [7, 9] : null, rough: 0 });
          if (d.p) loop(q, Pen.oval(d.h[0], d.h[1], d.r), { c: "mute", w: 3, dash: [7, 8], a: clamp(U * 3) * d.on });
          else q.fill(Pen.oval(d.h[0], d.h[1], 6), { c: "mute", a: 0.35 * d.on });
        }
      live.forEach((d, i) => {
        const p = clamp(a * 2.2 - 0.7 - (0.5 * i) / live.length) * d.on;
        if (!d.p) return q.fill(Pen.oval(d.at[0], d.at[1], d.r * ease.back(p)), { c: "ink", a: 0.72 * clamp(p * 3) });
        const h = hot(d.p.k),
          c = h.u > 0.5 ? h.c : d.p.tint || (Z && Zone.fits(Z, [V(o, d.p.k + ".x", t), V(o, d.p.k + ".y", t)]) ? "ok" : "ink");
        disc(q, d.at[0], d.at[1], lerp(d.r, 13, U), q.col(c, U > 0.5 ? "" : "soft"), p, c, 4.5 + 2 * h.u);
      });
      const names = live.filter(d => d.p).map(d => Object.assign(Flat.name(d, g.side[d.p.k] || 0), { d }));
      Flat.lost(q, o, t, F, names);
      for (const n of names) {
        const h = hot(n.d.p.k);
        q.text(n.d.p.t || n.d.p.k, n.x, n.y, { s: 30, c: h.u > 0.5 ? h.c : n.d.p.tint || "ink", halo: 7, p: late(a) * n.d.on });
      }
      read(q, { x1: g.w / 2 - 34, y1: B.y1 }, [Z && Z.say, g.C && [`r = ${V(o, "r", t).toFixed(2).replace("-0.00", "0.00")}`, "ink", hot("cloud")], F.pl > 0.5 && [`留住 ${F.keep}%，丢掉 ${100 - F.keep}%`, "key"]], a);
    },
    /* 压下去以后，挑一对“在轴上紧挨着、原来隔得最远”的，把丢掉的那一截写出来。剧本也可以用 pair 点名 */
    lost(q, o, t, F, names) {
      const g = o.g,
        B = g.B,
        y = F.py > F.px,
        i = y ? 1 : 0,
        u = clamp((Math.max(F.px, F.py) - 0.8) * 5) * (1 - F.pl),
        want = Array.isArray(o.spec.pair) ? o.spec.pair : null,
        gap = (m, n, i) => Math.abs(m.d.h[i] - n.d.h[i]) / (i ? B.y0 - B.y1 : B.x1 - B.x0),
        L = u > 0 ? names.flatMap((m, j) => names.slice(0, j).map(n => [m, n])).filter(([m, n]) => (want ? want.includes(m.d.p.k) && want.includes(n.d.p.k) : gap(m, n, i) < 0.14 && gap(m, n, 1 - i) > 0.3)) : [];
      if (!L.length) return;
      const [m, n] = least(L, ([m, n]) => 2 * gap(m, n, i) - gap(m, n, 1 - i)),
        ax = y ? g.x : g.y,
        v = e => V(o, e.d.p.k + (y ? ".x" : ".y"), t),
        s = `${ax[0]}差 ${num(Math.abs(v(m) - v(n)))} ${ax[3] || ""}`.trim(),
        w = wide(s, 28) + 36,
        on = (f, d = 0) => ({ x: clamp(lerp(m.d.h[0], n.d.h[0], f), B.x0 + w / 2 + 8, B.x1 - w / 2), y: lerp(m.d.h[1], n.d.h[1], f) + d, w, h: 50 }),
        at = least([on(0.5), on(0.38), on(0.62), on(0.5, -46), on(0.5, 46), on(0.26), on(0.74)], c => names.reduce((a, b) => a + over(c, b) + over(c, { x: b.d.h[0], y: b.d.h[1], w: b.d.r * 2, h: b.d.r * 2 }), 0) + g.Q.reduce((a, z) => a + over(c, z.at), 0)),
        f = (m.d.r + 8) / Math.hypot(m.d.h[0] - n.d.h[0], m.d.h[1] - n.d.h[1]);
      q.line([f, 0.5, 1 - f].map(z => [0, 1].map(i => lerp(m.d.h[i], n.d.h[i], z))), { c: "bad", w: 5, p: u, rough: 0.6 });
      q.tag(s, at.x, at.y, { c: "bad", p: u });
    },
    tell(o, t) {
      const g = o.g,
        F = Flat.all(o, t);
      return `横轴${g.x[0]}，纵轴${g.y[0]}。${g.P.map(p => `${p.k}(${num(V(o, p.k + ".x", t))}, ${num(V(o, p.k + ".y", t))})`).join(" ")}${g.C ? ` ${g.C.L.length} 个点，相关系数 ${V(o, "r", t).toFixed(2)}` : ""}${F.pl > 0.5 ? `；压到一条 ${num(V(o, "press.turn", t))} 度的斜线上，留住 ${F.keep}% 的散开` : F.sunk > 0.5 ? `；都压到了“${(F.px > F.py ? g.x : g.y)[0]}”这根轴上` : ""}${g.N.length ? Zone.tell(o, t) : ""}`;
    },
    check(o, say) {
      const g = o.g,
        s = o.spec;
      proof(o, say, ["x", "y", "points", "quads", "mid", "pair", "cloud", "press", "regions", "goal"], g.P.concat(g.N).map(p => p.k));
      if (g.N.length || s.goal) Zone.check(o, say);
      for (const n of ["x", "y"]) if (!((g.P.length || (g.C && g.C.real)) && Array.isArray(s[n]) && s[n].length === 1 && s[n][0])) kit.axisOk(s[n], say, n);
      if (!g.P.length && !g.C && !g.N.length) say("error", '平面上什么都没有：写 "points": { "甲": [30, 4] }，或 "cloud": { "n": 80, "r": 0.8 }，或 regions、vectors、hill');
      for (const p of g.P) {
        if (!p.ok) say("error", `${p.k} 要写成两个数：[横着多少, 竖着多少]`);
        else for (const n of ["x", "y"]) for (const k of o.tr[`${p.k}.${n}`].k) if (k.to < g[n][1] || k.to > g[n][2]) say("error", `${p.k} 的 ${n} 是 ${k.to}，在轴的范围 ${g[n][1]} 到 ${g[n][2]} 外面，画不出来`);
        if (p.r > 90) say("warn", `${p.k} 的 r 是圆画多大，写 10 到 90 之间`);
      }
      if (s.quads && (!Array.isArray(s.quads) || s.quads.length !== 4)) say("error", 'quads 要写四个名字，顺序是 ["右上", "左上", "左下", "右下"]');
      if (s.pair && !(Array.isArray(s.pair) && s.pair.length === 2 && s.pair.every(k => g.P.some(p => p.k === k)))) say("error", `pair 要写两个点的名字；有的是：${g.P.map(p => p.k).join("、")}`);
      if (g.P.length > 12) say("warn", `有名字的点 ${g.P.length} 个，名字会互相盖：留要讲的，别的放进 cloud`);
      if (Array.isArray(s.cloud) && g.C.L.length < Math.max(3, s.cloud.length)) say("error", "cloud 写成一串点：[[1, 2], [2, 3], [4, 5]]，每个点两个数，至少三个点");
      if (g.C && !g.C.real && Math.abs(+s.cloud.r) > 1) say("error", "cloud 的 r 是相关系数，只能在 -1 到 1 之间");
    },
  };

  /* ═════ 平面上的区域 ═════
   * 一条不等式管一片地方。单独满足的各涂一层淡的，全都满足的涂绿、描边。
   * h 大于等于 0 就是满足。.on 从 0 到 1，是这条规矩从远处一点点压过来，不是忽然冒出来 */
  const rule = src => {
    const m = String(src).replace(/≤/g, "<=").replace(/≥/g, ">=").match(/^([^<>=]+)(<=|>=|<|>)([^<>=]+)$/),
      l = m && formula(m[1]),
      r = m && formula(m[3]),
      fix = m && m[3].trim() !== "" && isFinite(+m[3]);
    return l && r ? { f: fix ? l : (x, y) => l(x, y) - r(x, y), lim: fix ? +m[3] : 0, fix, s: m[2][0] === "<" ? 1 : -1 } : null;
  };
  const Zone = {
    make(g, s, N, x, y, props) {
      const go = s.goal && typeof s.goal === "object" ? s.goal : s.goal ? { 目标: s.goal } : {},
        name = keys(go)[0],
        low = /^\s*min\s/.test(go[name]),
        f = name && formula(String(go[name]).replace(/^\s*(min|max)\s/, "")),
        grid = f => heights(f, [x[1], x[2]], [y[1], y[2]], 56, 38);
      for (const n of N) {
        Object.assign(props, { [n.k + ".on"]: 1 }, n.r && n.r.fix ? { ["limit." + n.k]: n.r.lim } : {});
        if (n.r) n.Z = grid(n.r.f);
      }
      if (f) Object.assign(g, { goal: { name, f, Z: grid(f), low } }), (props.goal = 0);
      g.zones = N.filter(n => n.r);
    },
    now(o, t) {
      const g = o.g,
        { x, y, B } = g,
        S = g.zones.map(n => ({ n, on: clamp(V(o, n.k + ".on", t)), lim: n.r.fix ? V(o, "limit." + n.k, t) : 0 })),
        key = S.map(z => z.on + "," + z.lim).join();
      if (o.memo && o.memo.key === key) return o.memo;
      const at = (i, j) => [lerp(B.x0, B.x1, clamp(i / 56)), lerp(B.y0, B.y1, clamp(j / 38))];
      for (const z of S) {
        const H = z.n.Z.map(r => r.map(v => z.n.r.s * (z.lim - v)));
        z.far = (1 - z.on) * Math.max(0, ...H.flat().map(v => -v)) * 1.01;
        const K = H.map(r => r.map(v => v + z.far)),
          out = Array(59).fill(-1);
        z.edge = contour(K, 0, at);
        z.area = contour([out, ...K.map(r => [-1, ...r, -1]), out], 0, (i, j) => at(i - 1, j - 1)).map(c => c.c); // 四周补一圈“不满足”，围出来的才是一整块
        z.h = p => z.n.r.s * (z.lim - z.n.r.f(...p)) + z.far;
      }
      /* 找最好的那个角：先粗粗撒一遍，再盯着最好的那处一圈圈缩小。顺手记下重心，好写字 */
      const G = g.goal,
        val = p => (G ? (G.low ? -1 : 1) * G.f(...p) : 0),
        tol = S.map(z => 1e-7 * (Math.abs(z.lim) + 1));
      let c = [(x[1] + x[2]) / 2, (y[1] + y[2]) / 2],
        w = [(x[2] - x[1]) / 2, (y[2] - y[1]) / 2],
        best = null,
        worst = 1e99;
      const all = [];
      for (let k = 0; k < (G ? 12 : 1); k++) {
        const c0 = c,
          m = k ? 7 : 24;
        for (let i = -m; i <= m; i++)
          for (let j = -m; j <= m; j++) {
            const p = [clamp(c0[0] + (i / m) * w[0], x[1], x[2]), clamp(c0[1] + (j / m) * w[1], y[1], y[2])];
            if (S.some((z, i) => z.h(p) < -tol[i])) continue;
            const v = val(p);
            if (!k) all.push(p), (worst = Math.min(worst, v));
            if (!best || v > best.v) best = { v, p };
          }
        if (!best) break;
        c = best.p;
        w = w.map(v => v * (k ? 0.62 : 0.15));
      }
      /* 边界是弯的，方格子会卡在半路。再从中间往外照一圈光，每个方向走到边为止，盯着最好的方向收窄 */
      const mid = all.length > 30 ? [0, 1].map(i => mean(all.map(p => p[i]))) : null,
        fit = p => p[0] >= x[1] && p[0] <= x[2] && p[1] >= y[1] && p[1] <= y[2] && S.every((z, i) => z.h(p) >= -tol[i]);
      if (G && mid && fit(mid)) {
        const L = [x[2] - x[1], y[2] - y[1]];
        for (let k = 0, a0 = 0, wa = Math.PI; k < 10; k++, wa *= 0.2)
          for (let i = -12, c = a0; i <= 12; i++) {
            const a = c + (i / 12) * wa,
              at = r => [mid[0] + r * L[0] * Math.cos(a), mid[1] + r * L[1] * Math.sin(a)];
            let [lo, hi] = [0, 1.5];
            for (let n = 0; n < 28; n++) fit(at((lo + hi) / 2)) ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
            const p = at(lo), v = val(p);
            if (!k && i === -12) L.top = -1e99;
            if (v > L.top) (L.top = v), (a0 = a);
            if (v > best.v) best = { v, p };
          }
      }
      return (o.memo = { key, S, best, worst, mid, sign: G && G.low ? -1 : 1 });
    },
    /* 等值线此刻推到多少，最远能推到多少 */
    reads(o, t) {
      const { best: b, worst, sign } = Zone.now(o, t),
        v = b ? b.v : NaN;
      return { [o.g.goal.name]: sign * lerp(worst, v, clamp(V(o, "goal", t))), 最优值: sign * v, 最优x: b ? b.p[0] : NaN, 最优y: b ? b.p[1] : NaN };
    },
    fits: (Z, p) => Z.S.every(z => z.h(p) >= -1e-9),
    box(o, key, t) {
      const g = o.g,
        Z = Zone.now(o, t),
        z = Z.S.find(z => z.n.k === key),
        around = P => P.length && LE.union(P.map(p => ({ x: p[0], y: p[1], w: 4, h: 4 })));
      if (z) return around(z.area.flat()) || { x: 0, y: 0, w: 60, h: 60 };
      if (key === "best" && g.goal) return Z.best ? { x: g.X(Z.best.p[0]), y: g.Y(Z.best.p[1]), w: 40, h: 40 } : { x: 0, y: 0, w: 60, h: 60 };
      return key === "all" ? { x: Z.mid ? g.X(Z.mid[0]) : 0, y: Z.mid ? g.Y(Z.mid[1]) : 0, w: 150, h: 110 } : null;
    },
    draw(q, o, t, a) {
      const g = o.g,
        { B, goal: G, X, Y } = g,
        Z = Zone.now(o, t),
        ctx = q.c,
        p = late(a),
        ha = LE.hot(o, t, "all"),
        road = A => {
          ctx.beginPath();
          for (const c of A) c.forEach((v, i) => (i ? ctx.lineTo(...v) : ctx.moveTo(...v)));
        },
        tags = [];
      for (const z of Z.S) {
        const h = LE.hot(o, t, z.n.k);
        for (const c of z.area) q.fill(c, { c: h.u > 0.5 ? q.col("key", "soft") : q.col("ink", "soft"), a: (0.42 + 0.3 * h.u) * p * clamp(z.on * 4) });
      }
      if (Z.best) {
        ctx.save();
        for (const z of Z.S) road(z.area), ctx.clip("evenodd");
        q.fill([[B.x0, B.y1], [B.x1, B.y1], [B.x1, B.y0], [B.x0, B.y0]], { c: q.col("ok", "soft"), a: p });
        for (const z of Z.S) for (const c of z.area) q.line(c.concat(c.slice(0, 2)), { c: "ok", w: 11 + 5 * ha.u, a: p, rough: 0 });
        ctx.restore();
      }
      for (const z of Z.S) {
        const h = LE.hot(o, t, z.n.k),
          c = h.u > 0.5 ? h.c : "ink";
        for (const e of z.edge) q.line(e.close ? e.c.concat(e.c.slice(0, 2)) : e.c, { c, w: 3.5 + 2 * h.u, p: clamp(a * 1.6 - 0.4), a: clamp(z.on * 3), rough: 0.3 });
      }
      const k = G ? clamp(V(o, "goal", t)) : 0;
      if (!Z.best) Z.say = ["没有一处能全满足", "bad"];
      else if (Z.mid && !(k > 0)) q.text("都满足", X(Z.mid[0]), Y(Z.mid[1]), { s: 28, c: "ok", p });
      if (G && Z.best) {
        /* 一条等值线，平着推过去；推到再往前就一处都碰不到了，最后碰到的那个角就是最好的 */
        const v = lerp(Z.worst, Z.best.v, k),
          hb = LE.hot(o, t, "best"),
          [bx, by] = [X(Z.best.p[0]), Y(Z.best.p[1])],
          end = clamp(k * 8 - 7) * p;
        if (k > 0) for (const e of contour(G.Z, Z.sign * v, (i, j) => [lerp(B.x0, B.x1, i / 56), lerp(B.y0, B.y1, j / 38)])) q.line(e.c, { c: "flow", w: 6 + 2 * hb.u, a: clamp(k * 6) * p, rough: 0 });
        if (end > 0) {
          const s = `(${num(Z.best.p[0])}, ${num(Z.best.p[1])})`,
            w = wide(s, 28) / 2 + 26;
          disc(q, bx, by, 13, "key", end);
          q.tag(s, clamp(bx + w * 0.8, B.x0 + w, B.x1 - w), Math.max(B.y1 + 26, by - 44), { c: "key", p: end });
        }
        Z.say = k > 0 && [`${G.name} ${num(Z.sign * v)}${k > 0.99 ? (G.low ? "，最少了" : "，到顶了") : ""}`, "flow", hb];
      }
      /* 名字贴着自己的边，写在不满足的那一侧，挑一处不挤的 */
      for (const z of Z.S) {
        const L = z.edge.flatMap(e => e.c);
        if (!L.length || z.on < 0.3) continue;
        const h = LE.hot(o, t, z.n.k),
          w = wide(z.n.k, 28);
        const spots = [0.12, 0.3, 0.5, 0.7, 0.88].flatMap(f => {
          const i = clamp(Math.round(f * (L.length - 1)), 1, L.length - 2),
            [m, n] = [L[i - 1], L[i + 1] || L[i]],
            d = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1,
            u = [-(n[1] - m[1]) / d, (n[0] - m[0]) / d];
          return [1, -1].map(s => ({ x: L[i][0] + s * u[0] * (w / 2 + 14), y: L[i][1] + s * u[1] * 30, w: w + 10, h: 40 }));
        });
        const inB = r => 80 * (Math.max(0, r.x + r.w / 2 - B.x1) + Math.max(0, B.x0 + 8 - r.x + r.w / 2) + Math.max(0, r.y + 22 - B.y0) + Math.max(0, B.y1 + 16 - r.y)),
          back = r => [(r.x - B.x0) / (B.x1 - B.x0), (r.y - B.y0) / (B.y1 - B.y0)].map((u, i) => lerp((i ? g.y : g.x)[1], (i ? g.y : g.x)[2], u)),
          at = least(spots, r => inB(r) + tags.reduce((a, b) => a + over(r, b), 0) + (z.h(back(r)) > 0 ? 1500 : 0));
        tags.push(at);
        q.text(z.n.k, at.x, at.y, { s: 28, c: h.u > 0.5 ? h.c : "ink", halo: 7, p, a: clamp(z.on * 2 - 0.6) });
      }
      return Z;
    },
    tell(o, t) {
      const Z = Zone.now(o, t),
        G = o.g.goal;
      return `；要满足 ${Z.S.filter(z => z.on > 0.5).map(z => `${z.n.k}（${o.spec.regions[z.n.k]}${z.n.r.fix && z.lim !== z.n.r.lim ? `，右边改成了 ${num(z.lim)}` : ""}）`).join("、")}${!Z.best ? "，没有一处能全满足" : G ? `；${G.name}最${G.low ? "少" : "多"} ${num(Z.sign * Z.best.v)}，在 (${Z.best.p.map(v => num(v)).join(", ")})` : ""}`;
    },
    check(o, say) {
      const s = o.spec,
        g = o.g;
      for (const n of g.N) if (!n.r) say("error", `区域“${n.k}”的不等式“${s.regions[n.k]}”看不懂：用 x 和 y 写，中间一个 <= 或 >=，像 "3*x + 2*y <= 12"`);
        else if (!Zone.box(o, n.k, -1).w || !Zone.now(o, 1e9).S.some(z => z.n === n && (z.edge.length || z.far))) say("warn", `“${n.k}”的边界不在图里：x、y 的范围要把它框进来`);
      if (s.goal && !g.goal) say("error", `goal 的算式看不懂：写成 "5*x + 4*y"，或者 { "赚的钱": "5*x + 4*y" }`);
      if (s.goal && !g.N.length) say("error", "goal 要配着 regions 用：没有限制，就没有最好的那个角");
      if (g.zones.length && !Zone.now(o, -1).best) say("warn", "这几条不等式没有一处能同时满足：要是故意的就留着，不是就改数");
      if (g.N.length > 4) say("warn", `${g.N.length} 片区域叠在一起看不清：留四片以内`);
    },
  };

  /* ═════ 二、平面 · 向量和变换 ═════
   * 矩阵写成 [a, b, c, d]，就是 [[a, b], [c, d]]。M 是东西走了多远，D 是尺子走了多远，画出来的位置是 D 乘 M。
   * 点动：D 不动，M 变过去。轴动：D 变成 M 的逆，两下抵消，东西停在原地，读数却一模一样，所以是同一件事的两面 */
  const ONE = [1, 0, 0, 1],
    mul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]],
    app = (M, v) => [M[0] * v[0] + M[1] * v[1], M[2] * v[0] + M[3] * v[1]],
    det = M => M[0] * M[3] - M[1] * M[2],
    inv = M => {
      const d = Math.abs(det(M)) < 1e-3 ? 1e-3 : det(M);
      return [M[3] / d, -M[1] / d, -M[2] / d, M[0] / d];
    };
  /* 从“没动”走到 M。带转的，转就是转，不能抄近路把图压小再放大；不带转的走直线，方向不变的那两条线全程都不变 */
  const bend = (M, u) => {
    if (u >= 1) return M;
    const tr = M[0] + M[3],
      turn = det(M) > 1e-9 && (tr < 0 || tr * tr < 4 * det(M) - 1e-9),
      th = turn ? Math.atan2(M[2] - M[1], tr) : 0,
      rot = a => [Math.cos(a), -Math.sin(a), Math.sin(a), Math.cos(a)];
    return mul(rot(th * u), mul(rot(-th), M).map((v, i) => lerp(ONE[i], v, u)));
  };
  /* 方向不变的线：[伸缩几倍, 朝哪] */
  const eigen = ([a, b, c, d]) => {
    const h = (a + d) / 2,
      s = h * h - (a * d - b * c);
    if (s < -1e-9 || (Math.abs(b) + Math.abs(c) < 1e-9 && Math.abs(a - d) < 1e-9)) return [];
    return (s < 1e-9 ? [h] : [h + Math.sqrt(s), h - Math.sqrt(s)]).map(l => {
      const v = Math.abs(b) > 1e-9 ? [b, l - a] : Math.abs(c) > 1e-9 ? [l - d, c] : Math.abs(l - a) < 1e-9 ? [1, 0] : [0, 1],
        n = Math.hypot(...v) * (v[0] < -1e-9 || (v[0] < 1e-9 && v[1] < 0) ? -1 : 1);
      return [l, [v[0] / n, v[1] / n]];
    });
  };
  /* 横竖同一把尺：圆才是圆，直角才是直角 */
  const fit = (B, x0, x1, y0, y1) => {
    const [W, H, cx, cy] = [B.x1 - B.x0, B.y0 - B.y1, (x0 + x1) / 2, (y0 + y1) / 2],
      k = Math.min(W / (x1 - x0), H / (y1 - y0));
    return { k, x: v => (B.x0 + B.x1) / 2 + (v - cx) * k, y: v => (B.y0 + B.y1) / 2 - (v - cy) * k, far: Math.max(Math.abs(cx) + W / 2 / k, Math.abs(cy) + H / 2 / k) };
  };
  /* ═════ 力：拼成一根，或顺着斜面拆成两根 ═════ */
  const Force = {
    now(o, g) {
      const { L, one } = o.g,
        s = o.spec,
        val = p => [Math.cos(g(p.k + ".turn") * RAD) * g(p.k + ".len"), Math.sin(g(p.k + ".turn") * RAD) * g(p.k + ".len")],
        th = g("slope") * RAD,
        u = [Math.cos(th), Math.sin(th)],
        n = [-u[1], u[0]],
        F = one ? val(one) : [0, 0],
        A = F[0] * u[0] + F[1] * u[1],
        N = F[0] * n[0] + F[1] * n[1],
        size = Math.hypot(...F),
        hold = Math.max(0, -N) * g("grip"),
        go = one && s.grip != null ? step(0, 0.3 * size, Math.abs(A) - hold) : 0, // 拉不住了，就往下滑
        slid = u.map(v => v * Math.sign(A) * go * size * 0.45),
        add = o.g.add.map(k => L.find(p => p.k === k)).filter(Boolean),
        sum = [0, 0],
        chain = add.map(p => {
          const v = val(p),
            at = sum.slice();
          sum[0] += v[0];
          sum[1] += v[1];
          return { p, v, at };
        }),
        c = one && fin(one.from, 2) ? one.from : [0, 0],
        z0 = add[0] && fin(add[0].from, 2) ? add[0].from : [0, 0],
        reach = chain.map(e => e.at).concat([sum]).map(v => [v[0] + z0[0], v[1] + z0[1]]);
      if (s.slope != null || one) reach.push([c[0] - 0.8 * size, c[1] - 1.1 * size], [c[0] + 0.8 * size, c[1] + 0.6 * size]);
      return { u, n, F, A, N, hold, go, slid, add, chain, sum, z0, c, reach, size };
    },
    parts: o => (o.g.one ? ["along", "into"] : []).concat(o.spec.add ? "sum" : [], o.spec.grip != null ? "hold" : [], o.spec.slope != null ? ["body", "ramp"] : []),
    size: (o, v) => `${num(typeof v === "number" ? Math.abs(v) : Math.hypot(...v), 1)}${o.spec.unit ? " " + o.spec.unit : ""}`,
    box(o, key, S) {
      const F = S.F,
        at = key === "sum" ? F.z0.map((v, i) => v + F.sum[i] / 2) : [0, 1].map(i => F.c[i] + F.slid[i] + (key === "along" ? F.A * F.u[i] : key === "into" ? F.N * F.n[i] : 0) / 2),
        r = key === "ramp" ? 300 : key === "body" ? 110 : 90,
        [x, y] = Vec.px(o, at);
      return { x, y: y + (key === "ramp" ? 80 : 0), w: r, h: r };
    },
    /* 格子当尺子，一格多大；这行小字放哪个角 */
    ruler(o, i = o.g.corner || 0) {
      const { B, R } = o.g,
        st = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(v => v * R.k > 54) || 1000,
        s = `一格 ${st}${o.spec.unit ? " " + o.spec.unit : ""}`,
        w = wide(s, 24);
      return { st, s, w: w + 16, h: 30, x: i % 2 ? B.x1 - 10 - w / 2 : B.x0 + 10 + w / 2, y: i > 1 ? B.y1 + 18 : B.y0 - 18 };
    },
    /* 斜坡画在哪：两头、底边，角上那段弧和度数。弧和度数夹在坡脚和箱子中间，箱子近了就跟着缩 */
    ramp(o, F) {
      const { B } = o.g,
        [x, y] = Vec.px(o, F.c),
        u = [F.u[0], -F.u[1]],
        n = [F.n[0], -F.n[1]],
        on = (d, h) => [x + u[0] * d + n[0] * h, y + u[1] * d + n[1] * h],
        W = Math.min(B.x1 - B.x0, (B.y0 - B.y1) * 1.7) * 0.36,
        lo = on(-W * 1.05, -46),
        hi = on(W * 0.9, -46),
        yb = Math.max(lo[1], hi[1]),
        up = F.u[1] >= 0,
        foot = up ? lo : hi,
        gap = Math.abs(Vec.px(o, F.c.map((v, i) => v + F.slid[i]))[0] - foot[0]),
        r = clamp(gap * 0.36, 34, 84),
        at = clamp(gap * 0.56, 62, 128);
      return { on, lo, hi, yb, foot, r, deg: { x: foot[0] + (up ? at : -at), y: yb - 20, w: 64, h: 30 } };
    },
    /* 拆出来的、拼起来的，尖上各写什么 */
    marks(o, S, g) {
      const F = S.F,
        X = v => Vec.px(o, v),
        plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k],
        su = o.g.one ? clamp(g("split")) : 0,
        au = F.add.length ? clamp(g("add")) : 0,
        L = [],
        put = (id, s, z, c, side, tint, on) => Math.hypot(...c) * o.g.R.k < 6 || L.push({ id, s, z: X(z), x: X(plus(z, c)), ang: Math.atan2(c[1], c[0]), side, tint, on });
      if (su > 0) {
        const z = plus(F.c, F.slid),
          real = Math.min(F.hold, Math.abs(F.A)),
          c1 = F.u.map(v => v * F.A),
          c2 = F.n.map(v => v * F.N);
        put("along", `沿着斜面 ${Force.size(o, c1)}`, z, c1, F.A < 0 ? -0.6 : 0.6, "bad", late(su));
        put("into", `压着斜面 ${Force.size(o, c2)}`, z, c2, 0.6, "flow", late(su));
        if (o.spec.grip != null) put("hold", `摩擦 ${Force.size(o, real)}`, plus(z, F.n, -46 / o.g.R.k), F.u.map(v => -Math.sign(F.A) * real * v), F.A < 0 ? -0.7 : 0.7, "ok", late(su));
      }
      if (au > 0) {
        const m = Math.max(...F.chain.map(e => Math.hypot(...e.v)), 1e-9),
          v0 = F.chain[0].v,
          l0 = Math.hypot(...v0) || 1,
          thin = F.chain.every(e => Math.abs(e.v[0] * v0[1] - e.v[1] * v0[0]) < 0.02 * m * m), // 都在一条直线上，就错开一点，不然全叠在一起
          lane = (pt, d) => (thin ? [pt[0] + (v0[1] / l0) * d, pt[1] + (v0[0] / l0) * d] : pt),
          mid = X(plus(F.z0, F.sum, 0.5)),
          word = Vec.word(o, o.g.sum, F.sum),
          off = 80 + (Math.abs(v0[1]) / l0) * (wide(word, 28) / 2 - 18); // 线是竖着的，字就往旁边多让半个字宽
        S.thin = { thin, lane };
        if (Math.hypot(...F.sum) > 1e-3 * m)
          L.push({ id: "sum", s: word, z: lane(X(F.z0), 40), x: lane(X(plus(F.z0, F.sum)), 40), ang: Math.atan2(F.sum[1], F.sum[0]), side: 0.5, tint: "key", on: late(ease.io(clamp((au - 0.5) / 0.5))), fix: thin && { x: lane(mid, off)[0], y: lane(mid, off)[1] } });
      }
      return L;
    },
    /* 底下那一层：格子当尺子，斜坡和上面的东西 */
    under(q, o, t, a, S) {
      const { B, R } = o.g,
        F = S.F,
        p = ease.io(clamp(a * 1.4));
      if (o.spec.slope == null) {
        const u = Force.ruler(o),
          [x0, y0] = Vec.px(o, F.z0),
          G = u.st * R.k;
        for (let x = x0 - Math.floor((x0 - B.x0) / G) * G; x <= B.x1; x += G) q.line([[x, B.y0], [x, B.y1]], { c: "lead", w: 1.6, a: 0.7, p, rough: 0 });
        for (let y = y0 - Math.floor((y0 - B.y1) / G) * G; y <= B.y0; y += G) q.line([[B.x0, y], [B.x1, y]], { c: "lead", w: 1.6, a: 0.7, p, rough: 0 });
        return q.text(u.s, u.x, u.y, { s: 24, c: "mute", halo: 6, p: late(a) });
      }
      const { on, lo, hi, yb, foot, r: bow, deg: tag } = Force.ramp(o, F),
        r = 46,
        h = LE.hot(o, t, "ramp"),
        deg = V(o, "slope", t);
      const E = Pen.poly([[lo[0], yb + 5], lo, hi, [hi[0], yb + 5]].filter((v, i, L) => !i || Math.hypot(v[0] - L[i - 1][0], v[1] - L[i - 1][1]) > 6));
      q.fill(E, { c: q.col(h.u > 0.5 ? "key" : "ink", "soft"), a: late(a) });
      loop(q, E, { w: 5, p, rough: 0.5 });
      if (Math.abs(deg) > 2) {
        const arc = Array.from({ length: 13 }, (_, i) => ((deg > 0 ? 0 : Math.PI) + (deg * RAD * i) / 12)).map(k => [foot[0] + bow * Math.cos(k), foot[1] - bow * Math.sin(k)]);
        q.line(arc, { c: "mute", w: 4, p: late(a), rough: 0 });
      }
      q.text(`${num(deg, 1)}°`, tag.x, tag.y, { s: 28, c: h.u > 0.5 ? "key" : "ink", p: late(a), halo: 6 });
      const d = (F.slid[0] * F.u[0] + F.slid[1] * F.u[1]) * R.k,
        hb = LE.hot(o, t, "body"),
        K = Pen.poly([on(d - r, r), on(d + r, r), on(d + r, -r), on(d - r, -r)], 12);
      q.fill(K, { c: hb.u > 0.5 ? q.col("key", "soft") : "card", a: late(a) });
      loop(q, K, { c: hb.u > 0.5 ? "key" : "ink", w: 5, p, rough: 0.5 });
    },
    /* 上面那一层：拆出来的两截，拼起来的一根。返回写在右上角的读数 */
    over(q, o, t, a, S) {
      const { one } = o.g,
        F = S.F,
        s = o.spec,
        X = v => Vec.px(o, v),
        hot = k => LE.hot(o, t, k),
        su = one ? clamp(V(o, "split", t)) : 0,
        au = F.add.length ? clamp(V(o, "add", t)) : 0,
        L = [],
        plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
      if (su > 0) {
        const z = plus(F.c, F.slid),
          tip = plus(z, F.F),
          c1 = [F.u[0] * F.A, F.u[1] * F.A],
          c2 = [F.n[0] * F.N, F.n[1] * F.N];
        for (const [c, k] of [[c1, "along"], [c2, "into"]]) {
          const h = hot(k),
            e = plus(z, c),
            col = k === "along" ? "bad" : "flow";
          q.line([X(tip), X(e)], { c: "mute", w: 3, dash: [8, 9], p: clamp(su * 2), rough: 0 });
          if (Math.hypot(...c) * o.g.R.k < 6) continue;
          q.arrow([X(z), X(plus(z, c, 0.5)), X(e)], { c: col, w: 8 + 3 * h.u, p: clamp(su * 2 - 0.7), hs: 26, rough: 0 });
        }
        if (s.grip != null) {
          const real = Math.min(F.hold, Math.abs(F.A)),
            c = plus([0, 0], F.u, -Math.sign(F.A) * real),
            b = plus(z, F.n, -46 / o.g.R.k);
          if (real * o.g.R.k > 6) q.arrow([X(b), X(plus(b, c, 0.5)), X(plus(b, c))], { c: "ok", w: 8 + 3 * hot("hold").u, p: late(su), hs: 26, rough: 0 });
          L.push([`摩擦最多 ${Force.size(o, F.hold)}，${Math.abs(F.A) > F.hold + 1e-9 ? "拉不住，滑下去了" : "拉得住"}`, Math.abs(F.A) > F.hold + 1e-9 ? "bad" : "ok", hot("hold")]);
        }
      }
      if (au > 0) {
        const m = Math.max(...F.chain.map(e => Math.hypot(...e.v)), 1e-9),
          { thin, lane } = S.thin,
          slide = ease.io(clamp(au / 0.6)),
          grow = ease.io(clamp((au - 0.5) / 0.5)),
          h = hot("sum");
        F.chain.forEach((e, i) => {
          if (!i) return;
          const from = S.org(e.p),
            z = from.map((v, k) => lerp(v, F.z0[k] + e.at[k], slide));
          q.arrow([z, plus(z, e.v, 0.5), plus(z, e.v)].map(v => lane(X(v), 16 * slide)), { c: "mute", w: 5, p: clamp(slide * 5), dash: [12, 9], hs: 22, rough: 0 });
        });
        if (!thin && F.chain.length === 2) q.line([X(plus(F.z0, F.chain[1].v)), X(plus(F.z0, F.sum))], { c: "mute", w: 3, dash: [8, 9], p: clamp(slide * 2 - 1), rough: 0 });
        const big = Math.hypot(...F.sum),
          E = [0, 0.5, 1].map(k => lane(X(plus(F.z0, F.sum, k)), thin ? 40 : 0));
        if (big * o.g.R.k > 12 && grow > 0.03) q.arrow(E, { c: "key", w: 10 + 3 * h.u, p: grow, hs: 30, rough: 0 });
        if (big <= 1e-3 * m && grow > 0.5) L.push([`正好抵消，${o.g.sum} 0`, "key", h]);
      }
      return L;
    },
    reads: (o, F) => Object.assign(
      o.g.one ? { 沿斜面: Math.abs(F.A), 压斜面: Math.abs(F.N) } : {},
      o.g.one && o.spec.grip != null ? { 摩擦: Math.min(F.hold, Math.abs(F.A)), 最大摩擦: F.hold } : {},
      F.add.length ? { 合力: Math.hypot(...F.sum), [o.g.sum]: Math.hypot(...F.sum), [o.g.sum + ".x"]: F.sum[0], [o.g.sum + ".y"]: F.sum[1] } : {},
    ),
    tell: (o, S) => `${o.g.one ? `；斜面 ${num(Math.atan2(S.F.u[1], S.F.u[0]) / RAD, 1)} 度，${o.g.one.k}沿着斜面 ${Force.size(o, S.F.A)}，压着斜面 ${Force.size(o, S.F.N)}` : ""}${o.g.one && o.spec.grip != null ? `，摩擦最多 ${Force.size(o, S.F.hold)}` : ""}${S.F.add.length ? `；${S.F.add.map(p => p.k).join("加")}${o.g.sum === "合力" ? "的" : "，"}${Vec.word(o, o.g.sum, S.F.sum)}` : ""}`,
    check(o, say) {
      const s = o.spec,
        g = o.g,
        has = `有的是：${g.L.map(p => p.k).join("、")}`;
      for (const p of g.L) if (p.from && !fin(p.from, 2)) say("error", `${p.k} 的 from 要写成两个数：{ "to": [0, -3], "from": [1, 1] }`);
      if (s.add && !(g.add.length > 1 && g.add.every(k => g.L.some(p => p.k === k && !p.dot)))) say("error", `add 要写两个以上向量的名字：["降价", "加服务"]，要给结果起名就写 { "两招一起": ["降价", "加服务"] }；${has}`);
      if (s.split && (!g.one || !fin([s.split[g.one.k]]) || keys(s.split).length > 1)) say("error", `split 写成 { "重力": 30 }：把哪一根，按几度的斜面拆，一次拆一根；${has}`);
      if (s.slope != null && !g.one) say("error", 'slope 画斜坡，要配着 split 用："split": { "重力": 30 }');
      if (s.slope != null && g.one && s.split[g.one.k] !== s.slope) say("warn", `slope 写的是 ${s.slope} 度，split 里是 ${s.split[g.one.k]} 度：按 slope 的算，两处写成一样`);
      if (s.grip != null && !g.one) say("error", "grip 是斜面的摩擦系数，要配着 split 用");
    },
  };
  const Vec = {
    make(s) {
      const L = keys(s.vectors).map(k => Object.assign({ k }, spotOf(s.vectors[k]))).concat(keys(s.points).map(k => Object.assign({ k, dot: true }, spotOf(s.points[k])))),
        M = Array.isArray(s.to) && s.to.length === 2 && s.to.every(r => fin(r, 2)) ? s.to.flat() : null,
        one = keys(s.split)[0],
        named = [s.x, s.y].some(v => { const n = Array.isArray(v) ? v[0] : v; return typeof n === "string" && n; }),
        [sum, add] = Array.isArray(s.add) ? ["", s.add] : keys(s.add).length ? [keys(s.add)[0], [].concat(s.add[keys(s.add)[0]])] : ["", []],
        force = !s.to && (s.slope != null || !!s.add || !!s.split || L.some(p => p.from)),
        /* 尖上写什么：力写大小；两根轴有名字的，写的是各走了多少，就写坐标 */
        how = ["xy", "size", "name"].includes(s.label) ? s.label : force && (!named || s.split || s.slope != null) ? "size" : "xy",
        g = room(s, s.to ? 1240 : 1060, 640, { side: s.to ? 250 : 0 }),
        props = force ? { add: 0, split: 0, slope: +(s.slope != null ? s.slope : one && s.split[one]) || 0, grip: +s.grip || 0 } : {};
      if (s.to) g.B.y1 -= 46; // 读数都在右边一栏，上面不用留那一行
      for (const p of L) Object.assign(props, p.dot ? { [p.k + ".x"]: p.at[0], [p.k + ".y"]: p.at[1] } : { [p.k + ".turn"]: Math.atan2(p.at[1], p.at[0]) / RAD, [p.k + ".len"]: Math.hypot(...p.at) }, { [p.k + ".on"]: 1 });
      if (s.to) Object.assign(props, { go: 0, view: s.view === "axes" ? 1 : 0, "square.on": 1, "circle.on": 1, "eigen.on": s.eigen ? 1 : 0 }, Object.fromEntries("abcd".split("").map((n, i) => ["to." + n, (M || ONE)[i]])));
      return Object.assign(g, { L, M, force, how, add, sum: sum || (how === "size" ? "合力" : "合起来"), axes: !force || (s.slope == null && (named || how === "xy")), pick: {}, one: L.find(p => p.k === one), R: fit(g.B, -3, 3, -2, 2), keep: ["view"], props });
    },
    /* 此刻的矩阵和每样东西，g 给旋钮名、还它的数 */
    now(o, g) {
      const go = o.spec.to ? clamp(g("go")) : 0,
        T = o.spec.to ? ["a", "b", "c", "d"].map(n => g("to." + n)) : ONE,
        M = go ? bend(T, go) : ONE,
        view = o.spec.to ? clamp(g("view")) : 0,
        D = view && go ? bend(inv(M), view) : ONE,
        F = o.g.force ? Force.now(o, g) : null;
      return { F, org: p => [0, 1].map(i => (F && fin(p.from, 2) ? p.from[i] : 0) + (F ? F.slid[i] : 0)), T, M, D, A: mul(D, M), go, view, at: Object.fromEntries(o.g.L.map(p => [p.k, p.dot ? [g(p.k + ".x"), g(p.k + ".y")] : [Math.cos(g(p.k + ".turn") * RAD) * g(p.k + ".len"), Math.sin(g(p.k + ".turn") * RAD) * g(p.k + ".len")]])) };
    },
    prepare(o, film) {
      if (o.g.set) return;
      o.g.set = !!film.ready;
      const P = [[0, 0]],
        range = v => (Array.isArray(v) && v[2] > v[1] ? [v[1], v[2]] : null);
      for (const g of looks(o, film)) {
        const S = Vec.now(o, g);
        for (const p of o.g.L) for (const f of [0, 1]) P.push(app(S.A, S.at[p.k]).map((v, i) => v * f + S.org(p)[i]));
        if (S.F) P.push(...S.F.reach);
        if (o.spec.to) for (const a of [[1, 1], [1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) P.push(app(S.A, a));
      }
      const [x, y] = [0, 1].map(i => {
        const L = P.map(p => p[i]),
          a = Math.min(...L),
          b = Math.max(...L),
          d = Math.max(0.4, (b - a) * (i || o.g.w > 800 ? 0.14 : 0.26)); // 版面窄，两边给箭尖上的字多留点地方
        return range(i ? o.spec.y : o.spec.x) || [a - d, b + d];
      });
      o.g.R = fit(o.g.B, ...x, ...y);
      Vec.settle(o, looks(o, film));
    },
    /* 名字和数。力写大小，别的写坐标 */
    word: (o, w, v, dot) => w + (o.g.how === "name" ? "" : o.g.how === "size" && !dot ? " " + Force.size(o, v) : ` (${num(v[0])}, ${num(v[1])})`),
    /* 这一刻要写的每个名字：谁的、写什么、箭头从哪到哪、本来往哪侧让。两个箭头快叠到一起时，名字往两边让 */
    marks(o, S, g) {
      const X = v => Vec.px(o, v),
        A = o.g.L.map(p => ({ id: p.k, p, dot: p.dot, v: app(S.A, S.at[p.k]), n: app(S.M, S.at[p.k]), z: X(S.org(p)), on: g(p.k + ".on") }));
      A.forEach((e, i) => {
        const { p, v, z } = e,
          near = A.filter(b => b !== e && b.on > 0.5 && !(b.z[0] - z[0]) && !(b.z[1] - z[1])).map(b => Math.atan2(b.v[0] * v[1] - b.v[1] * v[0], b.v[0] * v[0] + b.v[1] * v[1])).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
        e.side = S.F && p === o.g.one ? Math.sign(S.F.A || -1) * 0.5 : near == null ? 0.5 : near === 0 ? (i ? -1 : 1) : Math.sign(near) * lerp(1, 0.5, step(0.5, 1.4, Math.abs(near)));
        e.x = X(v.map((n, i) => n + S.org(p)[i]));
        e.ang = Math.atan2(v[1], v[0]);
        e.s = Vec.word(o, p.t || p.k, e.n, p.dot);
      });
      return A.concat(S.F ? Force.marks(o, S, g) : []).map(e => Object.assign(e, { r: Vec.spot(o.g.B, e, o.g.pick[e.id]) }));
    },
    /* 两根轴的名字：横轴的写在右头，竖轴的写在顶上 */
    names(o, S) {
      const { B } = o.g,
        z = Vec.px(o, [0, 0]);
      return [o.spec.x, o.spec.y].map((v, d) => {
        const s = Array.isArray(v) ? v[0] : v,
          w = s ? wide(s, 28) : 0;
        return s && { s, d, x: d ? z[0] + 14 + w / 2 : B.x1 - 8 - w / 2, y: d ? B.y1 + 20 : z[1] - 24, w: w + 12, h: 32, v: 4 };
      }).filter(Boolean);
    },
    /* 名字先照老样子摆；压着点、箭头、别的名字了，才换个方向。看遍整节课只定一次，讲到一半不会跳 */
    settle(o, L) {
      const g = o.g;
      g.pick = {};
      g.corner = 0;
      const views = L.filter((_, i) => !(i % Math.ceil(L.length / 48))).map(f => {
          const S = Vec.now(o, f),
            K = Vec.marks(o, S, f).filter(e => e.on >= 0.5),
            bars = g.axes ? Vec.names(o, S) : [],
            run = (a, b, v) => {
              const n = Math.min(60, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 13));
              for (let i = 0; i < n; i++) bars.push({ x: lerp(a[0], b[0], i / n), y: lerp(a[1], b[1], i / n), w: 14, h: 14, v });
            };
          for (const e of K) {
            bars.push({ x: e.x[0], y: e.x[1], w: e.dot ? 34 : 26, h: e.dot ? 34 : 26, v: 4 });
            if (!e.dot) run(e.z, e.x, e.id === "sum" ? 2 : 1);
          }
          if (S.F && S.F.chain.length > 1 && f("add") > 0.5) {
            const at = v => Vec.px(o, v.map((n, i) => n + S.F.z0[i]));
            for (const e of S.F.chain.slice(1)) run(at(e.at), at(e.at.map((n, i) => n + e.v[i])), 0.6);
            if (S.F.chain.length === 2) run(at(S.F.chain[1].v), at(S.F.sum), 0.6);
          }
          if (S.F && g.one && o.spec.slope != null) {
            const [x, y] = Vec.px(o, S.org(g.one)),
              z = Force.ramp(o, S.F);
            bars.push({ x, y, w: 92, h: 92, v: 1 }, Object.assign({ v: 3 }, z.deg));
            run(z.lo, z.hi, 1);
            run([z.lo[0], z.yb], [z.hi[0], z.yb], 0.6);
          }
          return { K, bars };
        }),
        hit = (r, M, id) => M.bars.reduce((a, b) => a + over(r, b) * b.v, 0) + M.K.reduce((a, b) => (b.id === id ? a : a + 3 * over(r, Vec.spot(g.B, b, g.pick[b.id]))), 0),
        cost = (id, c) => views.reduce((a, M) => (M.K.some(e => e.id === id) ? a + hit(Vec.spot(g.B, M.K.find(e => e.id === id), c), M, id) : a), c ? 300 + c[1] * 12 : 0),
        ids = [...new Set(views.flatMap(M => M.K.filter(e => !e.fix).map(e => e.id)))];
      for (let k = 0; k < 2; k++)
        for (const id of ids) {
          const sides = g.L.some(p => p.k === id && p.dot) ? [0, 0.65, 1.3, 1.95, 2.6, -0.65, -1.3, -1.95] : [0.5, -0.5, 1, -1, 1.5, -1.5, 0];
          g.pick[id] = least([null, ...[0, 26].flatMap(far => sides.map(v => [v, far]))], c => cost(id, c));
        }
      if (g.force && !g.axes) g.corner = least([0, 1, 2, 3], i => views.reduce((a, M) => a + hit(Force.ruler(o, i), M), i * 10));
    },
    px: (o, v) => [o.g.R.x(v[0]), o.g.R.y(v[1])],
    box(o, key, t) {
      const g = o.g,
        S = Vec.now(o, n => V(o, n, t)),
        around = P => LE.union(P.map(v => Object.assign({ w: 24, h: 24 }, { x: g.R.x(v[0]), y: g.R.y(v[1]) }))),
        p = g.L.find(p => p.k === key);
      if (p) return around([1, 0].slice(p.dot ? 1 : 0).map(f => app(S.A, S.at[key]).map((v, i) => v * (p.dot ? 1 : f) + S.org(p)[i])));
      if (g.force && Force.parts(o).includes(key)) return Force.box(o, key, S);
      if (key === "angle" && Vec.pair(o)) return Object.assign(around([[0, 0]]), { w: 200, h: 200 });
      const name = g.axes && Vec.names(o, S).find(e => e.s === key);
      if (name) return { x: name.x, y: name.y, w: name.w, h: name.h };
      if (!o.spec.to) return null;
      if (key === "square") return around([[0, 0], [1, 0], [1, 1], [0, 1]].map(v => app(S.A, v)));
      if (key === "mat") return Object.assign(g.low ? { x: -g.w / 4, y: (g.h - g.low) / 2 + 27 } : { x: g.w / 2 - g.side / 2, y: (g.B.y0 + g.B.y1) / 2 - 80 }, { w: 200, h: 130 });
      return ["circle", "grid", "eigen"].includes(key) ? around([[1, 0], [-1, 0], [0, 1], [0, -1]].map(v => app(S.A, v))) : null;
    },
    /* 接在箭头上的线，接到箭尖；要的是读数，就接到读数上 */
    plug(o, key, t) {
      const S = Vec.now(o, n => V(o, n, t)),
        F = S.F,
        p = o.g.L.find(p => p.k === key && !p.dot),
        at = (v, z) => Vec.px(o, [0, 1].map(i => z[i] + v[i]));
      if (p) {
        const [x, y] = at(app(S.A, S.at[key]), S.org(p));
        return { x, y, w: 30, h: 30 };
      }
      if ((key === "angle" && !o.spec.to) || (key === "hold" && F)) return outlet(o.g, o.g.B.x1 + 4);
      if (!F || !["along", "into", "sum"].includes(key)) return null;
      const [x, y] = key === "sum" ? at(F.sum, F.z0) : at(key === "along" ? F.u.map(v => v * F.A) : F.n.map(v => v * F.N), [0, 1].map(i => F.c[i] + F.slid[i]));
      return { x, y, w: 0, h: 0 };
    },
    reads(o, t) {
      const S = Vec.now(o, n => V(o, n, t)),
        L = Vec.pair(o),
        R = {};
      for (const p of o.g.L) app(S.M, S.at[p.k]).forEach((v, i) => (R[p.k + "." + "xy"[i]] = v));
      if (L) {
        const [u, v] = L.map(p => app(S.A, S.at[p.k])),
          d = u[0] * v[0] + u[1] * v[1],
          c = clamp(d / (Math.hypot(...u) * Math.hypot(...v) || 1), -1, 1);
        Object.assign(R, { 夹角: Math.acos(c) / RAD, 余弦: c, 点积: d });
      }
      if (o.spec.to) R.行列式 = det(S.M);
      return S.F ? Object.assign(R, Force.reads(o, S.F)) : R;
    },
    spots: o => o.g.L.map(p => p.k).concat(o.g.force ? Force.parts(o) : [], Vec.pair(o) ? "angle" : [], o.spec.to ? ["mat", "grid", "square", "circle", "eigen"] : [], o.g.axes ? [o.spec.x, o.spec.y].map(v => (Array.isArray(v) ? v[0] : v)).filter(v => typeof v === "string" && v) : []),
    hears: s => keys(s.vectors).concat(keys(s.points), [s.x, s.y].map(v => (Array.isArray(v) ? v[0] : v)).filter(v => typeof v === "string" && v)).map(k => [k, k]).concat(s.angle ? [["夹角", "angle"], ["余弦", "angle"]] : [], s.to ? [["矩阵", "mat"], ["网格", "grid"], ["行列式", "square"], ["面积", "square"], ["单位圆", "circle"]] : [], s.eigen ? [["方向不变", "eigen"], ["特征", "eigen"]] : [], s.add ? [["合力", "sum"], ["合起来", "sum"]].concat(Array.isArray(s.add) ? [] : keys(s.add).slice(0, 1).map(k => [k, "sum"])) : [], s.split ? [["沿着斜面", "along"], ["压着斜面", "into"]] : [], s.grip != null ? [["摩擦", "hold"]] : [], s.slope != null ? [[s.body || "箱子", "body"], ["斜坡", "ramp"]] : []),
    lights: (o, p) => ({ go: "grid", view: "grid", add: "sum", split: "along", slope: "ramp", grip: "hold" })[p] || (p.startsWith("to.") ? "mat" : undefined),
    split(o, p, v) {
      const n = nums(v),
        q = o.g.L.find(q => q.k === p);
      if (p === "to" && o.spec.to && n.length === 4) return n.map((v, i) => ["to." + "abcd"[i], v]);
      /* 只改横的或竖的那一头：另一头照现在的不动 */
      const m = /^(.*)\.([xy])$/.exec(p),
        r = m && o.g.L.find(q => q.k === m[1] && !q.dot);
      if (r && n.length === 1) {
        const at = [Math.cos, Math.sin].map(f => f(V(o, r.k + ".turn", 1e9) * RAD) * V(o, r.k + ".len", 1e9));
        at[m[2] === "x" ? 0 : 1] = n[0];
        return [[r.k + ".turn", Math.atan2(at[1], at[0]) / RAD], [r.k + ".len", Math.hypot(...at)]];
      }
      return q && n.length === 2 ? (q.dot || o.tr[p + ".x"] ? [[p + ".x", n[0]], [p + ".y", n[1]]] : [[p + ".turn", Math.atan2(n[1], n[0]) / RAD], [p + ".len", Math.hypot(...n)]]) : null;
    },
    /* 旋钮或别的图要灌的是横多少、竖多少：换成记横竖，方向和长短跟着算 */
    sink(o, prop) {
      const m = /^(.*)\.([xy])$/.exec(prop),
        p = m && o.g.L.find(q => q.k === m[1] && !q.dot);
      if (!p) return;
      const [x, y, turn, len] = [".x", ".y", ".turn", ".len"].map(e => p.k + e);
      o.tr[x] = new LE.Track(p.at[0]);
      o.tr[y] = new LE.Track(p.at[1]);
      o.tr[turn] = new LE.Fed(o.tr[turn], t => Math.atan2(V(o, y, t), V(o, x, t)) / RAD, `${x}、${y}`);
      o.tr[len] = new LE.Fed(o.tr[len], t => Math.hypot(V(o, x, t), V(o, y, t)), `${x}、${y}`);
    },
    pair(o) {
      const L = Array.isArray(o.spec.angle) ? o.spec.angle.map(k => o.g.L.find(p => p.k === k)) : [];
      return L.length === 2 && L.every(Boolean) ? L : null;
    },
    /* 箭头尖上的字：side 是往哪一侧让，-1 到 1；far 是再站远一点 */
    spot(B, e, pick) {
      const w = wide(e.s, 28) / 2 + 8,
        [side, far] = pick || [e.side, 0],
        d = e.ang + (side * Math.PI) / 2.6;
      if (e.fix) return Object.assign({ w: 2 * w, h: 30 }, e.fix);
      return { x: clamp(e.x[0] + Math.cos(d) * (w + 14 + far), B.x0 + w, B.x1 - w), y: clamp(e.x[1] - Math.sin(d) * (34 + far), B.y1 + 18, B.y0 - 18), w: 2 * w, h: 30 };
    },
    draw(q, o, t, a) {
      const g = o.g,
        { B, R } = g,
        s = o.spec,
        S = Vec.now(o, n => V(o, n, t)),
        X = v => Vec.px(o, v),
        hot = (...k) => LE.hot(o, t, ...k),
        p = ease.io(clamp(a * 1.4)),
        st = [-1, 0, 1, 2, 3, 4, 5].flatMap(e => [1, 2, 5].map(m => +(m * 10 ** e).toFixed(1))).find(v => v * R.k >= Math.max(46, wide(num(Math.ceil(R.far / v) * v), 24) + 16)) || 1e6, // 刻度上的数越长，隔得越开
        N = Math.min(26, Math.ceil(R.far / st) + 1),
        cell = (T, c, w, al) => {
          if (al > 0.01) for (let i = -N; i <= N; i++) for (const d of [0, 1]) q.line([-N, N].map(j => X(app(T, d ? [i * st, j * st] : [j * st, i * st]))), { c, w: i ? w : w * 1.9, a: al, p, rough: 0 });
        };
      /* 箭头，和尖上的名字、坐标 */
      const K = Vec.marks(o, S, n => V(o, n, t)),
        A = K.filter(e => e.p);
      const tw = Vec.pair(o);
      let deg = 0,
        tag = null;
      if (tw) {
        const [u, v] = tw.map(p => app(S.A, S.at[p.k])),
          a0 = Math.atan2(u[1], u[0]),
          turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]),
          z = X([0, 0]),
          on = (r, k) => [z[0] + r * Math.cos(a0 + k), z[1] - r * Math.sin(a0 + k)],
          [x, y] = on(104, lerp(turn + (turn < 0 ? -0.34 : 0.34), turn / 2, step(0.62, 0.74, Math.abs(turn))));
        deg = Math.abs(turn) / RAD;
        tag = { x, y, w: 60, h: 30, z, arc: Array.from({ length: 25 }, (_, i) => on(64, (turn * i) / 24)) };
      }
      if (!g.axes) Force.under(q, o, t, a, S);
      else inside(q, B, () => {
        const h = hot("grid"),
          D = det(S.M),
          on = s.to ? 1 - S.view : 0;
        /* 淡的是没动的那套格子，蓝的是正在动的那套 */
        cell(S.view > 0.5 ? S.A : S.D, "lead", 1.6, 0.8);
        if (s.to) cell(S.view > 0.5 ? S.D : S.A, "flow", 2.4 + h.u, 0.55 + 0.3 * h.u);
        for (const L of [[[-N * st, 0], [N * st, 0]], [[0, -N * st], [0, N * st]]]) q.line(L.map(v => X(app(S.D, v))), { w: 4, p, rough: 0 });
        if (on > 0) {
          const h = hot("square"),
            E = Pen.poly([[0, 0], [1, 0], [1, 1], [0, 1]].map(v => X(app(S.A, v))), 3),
            c = D < -1e-6 ? "bad" : "key",
            v = V(o, "square.on", t) * on * late(a);
          q.fill(E, { c: q.col(c, "soft"), a: 0.9 * v });
          loop(q, E, { c: h.u > 0.5 ? c : "ink", w: 3 + 2 * h.u, a: v, rough: 0 });
          loop(q, Array.from({ length: 60 }, (_, i) => X(app(S.A, [Math.cos(i * 6 * RAD), Math.sin(i * 6 * RAD)]))), { c: hot("circle").u > 0.5 ? "key" : "ink", w: 3.5, p: late(a) * V(o, "circle.on", t), a: on, rough: 0 });
        }
        for (let i = -N; i <= N; i++)
          for (const d of [0, 1]) {
            const [x, y] = X(app(S.D, d ? [0, i * st] : [i * st, 0]));
            /* 名字盖过来的地方，刻度让开 */
            const free = 1 - clamp(Math.max(0, ...K.concat(tag ? { r: tag, on: 1 } : []).map(e => over(e.r, { x: d ? x - 30 : x, y: d ? y : y + 21, w: 40, h: 24 }) * e.on)) / 150);
            if (i && free > 0 && Math.min(x - B.x0 - (d ? 12 + wide(num(i * st), 24) - 14 : 0), B.x1 - x, B.y0 - y - 24, y - B.y1) > 16) q.text(num(i * st), d ? x - 12 : x, d ? y : y + 21, { s: 24, wt: 600, c: "mute", al: d ? "right" : "center", halo: 5, a: late(a) * free });
          }
        for (const e of Vec.names(o, S)) {
          const h = hot(e.s),
            z = X([0, 0]);
          if (h.u > 0) q.line([z, e.d ? [z[0], B.y1] : [B.x1, z[1]]], { c: h.c, w: 8, a: 0.8 * h.u, rough: 0 });
          q.text(e.s, e.x, e.y, { s: 28, halo: 6, p: late(a), c: h.u > 0.5 ? h.c : "ink" });
        }
      });
      const E = s.to ? eigen(S.T) : [],
        eo = s.to ? V(o, "eigen.on", t) : 0;
      if (eo > 0)
        for (const [l, e] of E) {
          const h = hot("eigen"),
            v = X(app(S.D, e)),
            z = X([0, 0]),
            dx = v[0] - z[0],
            dy = v[1] - z[1],
            m = Math.min(dx > 0 ? (B.x1 - 44 - z[0]) / dx : dx < 0 ? (B.x0 + 44 - z[0]) / dx : 1e9, dy > 0 ? (B.y0 - 28 - z[1]) / dy : dy < 0 ? (B.y1 + 24 - z[1]) / dy : 1e9);
          inside(q, B, () => q.line([-60, 60].map(u => X(app(S.D, [e[0] * u, e[1] * u]))), { c: "ok", w: 4 + 2 * h.u, dash: [14, 10], p: eo * late(a), rough: 0 }));
          q.arrow([z, X(app(S.A, e))], { c: "ok", w: 6, p: eo * late(a), hs: 20, rough: 0 });
          q.tag("×" + num(l), z[0] + dx * m, z[1] + dy * m, { c: "ok", s: 26, p: eo * late(a) });
        }
      if (tag) {
        q.fill([tag.z].concat(tag.arc), { c: q.col("key", "soft"), a: late(a) });
        q.line(tag.arc, { c: "key", w: 5 + 2 * hot("angle").u, p: late(a), rough: 0 });
        q.text(Math.round(deg) + "°", tag.x, tag.y, { s: 28, c: "key", halo: 7, p: late(a) });
      }
      A.forEach((e, i) => {
        const { p: it, x, z } = e,
          h = hot(it.k),
          c = (e.tint = h.u > 0.5 ? h.c : it.tint || "ink"),
          f = clamp(a * 2.2 - 0.9 - 0.15 * i) * e.on;
        if (it.dot) disc(q, ...x, 12, q.col(c), f);
        else if (Math.hypot(x[0] - z[0], x[1] - z[1]) > 3) q.arrow([z, [(z[0] + x[0]) / 2, (z[1] + x[1]) / 2], x], { c, w: 7 + 2 * h.u, p: f, hs: 26, rough: 0 });
      });
      const more = S.F ? Force.over(q, o, t, a, S) : [];
      for (const e of K) q.text(e.s, e.r.x, e.r.y, { s: 28, c: e.tint, halo: 8, p: (e.p ? late(a) : 1) * e.on }); // 字最后写，箭头不会压在上面
      if (!s.to) return read(q, B, [...more, tw && [`夹角 ${Math.round(deg)}°，余弦 ${Math.cos(deg * RAD).toFixed(2).replace("-0.00", "0.00")}`, "key", hot("angle")]], a);
      const D = det(S.M),
        flat = Math.abs(D) < 0.005,
        c = flat || D < 0 ? "bad" : "key",
        say = (h, str, z, c) => [h, (x, y) => q.text(str, x, y, { s: z, wt: z > 28 ? 800 : 600, c, p: late(a) })];
      column(o, [
        say(54, S.view > 0.5 ? "东西没动，轴在动" : "轴没动，东西在动", 26, "mute"),
        [124, (x, y) => (kit.swash(q, x, y, 190, 110, hot("mat")), mat(q, x, y, [S.M.slice(0, 2), S.M.slice(2)], [], late(a)))],
        [52, (x, y) => (kit.swash(q, x, y, 220, 46, hot("square")), q.text(`行列式 ${num(D)}`, x, y, { s: 32, wt: 800, c, p: late(a) }))],
        say(48, flat ? "压扁了，面积没了" : D < 0 ? `翻面，面积 ${num(-D)} 倍` : Math.abs(D - 1) < 0.005 ? "面积没变" : `面积变成 ${num(D)} 倍`, 26, flat || D < 0 ? "bad" : "mute"),
        tw && say(44, `夹角 ${Math.round(deg)}°，余弦 ${Math.cos(deg * RAD).toFixed(2)}`, 26, "key"),
        eo > 0.5 && say(44, E.length ? "绿线上只伸缩，不拐弯" : "没有方向不变的线", 26, "ok"),
      ]);
    },
    tell(o, t) {
      const S = Vec.now(o, n => V(o, n, t)),
        L = Vec.pair(o);
      return `${o.g.L.map(p => `${p.k} 的坐标 (${app(S.M, S.at[p.k]).map(v => num(v)).join(", ")})`).join("，")}${L ? `；${L[0].k}和${L[1].k}成一个夹角` : ""}${S.F ? Force.tell(o, S) : ""}${o.spec.to ? `；${S.view > 0.5 ? "转的是坐标轴" : "变的是图形"}，矩阵走到 [[${num(S.M[0])}, ${num(S.M[1])}], [${num(S.M[2])}, ${num(S.M[3])}]]，行列式 ${num(det(S.M))}` : ""}`;
    },
    check(o, say) {
      const g = o.g,
        s = o.spec;
      proof(o, say, ["vectors", "points", "to", "view", "angle", "eigen", "x", "y", "add", "split", "slope", "grip", "body", "unit", "label"], g.L.map(p => p.k));
      if (g.force) Force.check(o, say);
      if (s.label != null && !["xy", "size", "name"].includes(s.label)) say("error", `label 写 "xy"（尖上写坐标）、"size"（写大小）或 "name"（只写名字），现在是“${s.label}”`);
      for (const p of g.L) if (!p.ok) say("error", `${p.k} 要写成两个数：[1, 0]`);
        else if (!p.dot && !Math.hypot(...p.at)) say("error", `${p.k} 是 [0, 0]，没有方向，画不出箭头`);
      if (s.to && !g.M) say("error", "to 要写成两行两列：[[2, 1], [0, 1]]。第一列是 [1, 0] 要去的地方，第二列是 [0, 1] 要去的地方");
      if (s.view && !["axes", "points"].includes(s.view)) say("error", 'view 写 "axes"（东西不动，转坐标轴）或 "points"（轴不动，东西动）');
      if (s.angle && !Vec.pair(o)) say("error", `angle 要写两个向量的名字；有的是：${g.L.map(p => p.k).join("、")}`);
      if (!s.to && (s.eigen || s.view)) say("error", 'eigen 和 view 要配着 to 用：先写 "to": [[2, 1], [0, 1]]');
      if (g.M && o.tr.view.k.some(k => k.to > 0.5) && det(g.M) < 1e-6) say("error", `这个矩阵的行列式是 ${num(det(g.M))}，转坐标轴转不过去：换一个行列式大于 0 的`);
      if (s.to && !o.tr.go.k.some(k => k.to > 0) && !(o._film.order || []).some(k => (k.drives || []).some(d => d.o === o && d.prop === "go"))) say("warn", '从头到尾没变过：写动作 "图.go 1"，或者一开始就写 "go": 1');
      if (g.L.length > 5) say("warn", `${g.L.length} 个箭头挤在一个原点上，看不过来：留三个以内`);
    },
  };

  /* ═════ 三、平面 · 等高线，一步步往低处走 ═════ */
  const Hill = {
    make(s) {
      const f = formula(s.hill),
        F = f || ((x, y) => x * x + y * y),
        W = Object.assign({}, s.walk),
        x = axisOf(s.x && s.x.length > 2 ? s.x : ["", -5, 5], []),
        y = axisOf(s.y && s.y.length > 2 ? s.y : ["", -3, 3], []),
        g = room(s, 1060, 660, { left: 34 + Math.max(...kit.ticks(y[1], y[2]).map(v => wide(num(v), 24))), foot: 88, right: 34 }),
        B = even(g, x, y), // 横竖同一把尺，最陡的方向才真的和等高线垂直
        dx = x[2] - x[1],
        dy = y[2] - y[1],
        X = v => lerp(B.x0, B.x1, (v - x[1]) / dx),
        Y = v => lerp(B.y0, B.y1, (v - y[1]) / dy),
        n = 72,
        m = Math.max(16, Math.round((n * (B.y0 - B.y1)) / (B.x1 - B.x0))),
        Z = heights(F, [x[1], x[2]], [y[1], y[2]], n, m),
        all = Z.flat().filter(isFinite),
        lo = Math.min(...all),
        hi = Math.max(...all),
        j = Z.findIndex(r => r.includes(lo)),
        low = { x: lerp(x[1], x[2], Z[j].indexOf(lo) / n), y: lerp(y[1], y[2], j / m) };
      /* 格点上最低的那个，再往四周挪一挪，找准谷底 */
      for (let d = dx / n; d > dx * 1e-6; d /= 2) for (const [a, b] of [[d, 0], [-d, 0], [0, d], [0, -d]]) while (F(low.x + a, low.y + b) < F(low.x, low.y) - 1e-12 && Math.abs(low.x + a - x[1] - dx / 2) < dx / 2 && Math.abs(low.y + b - y[1] - dy / 2) < dy / 2) (low.x += a), (low.y += b);
      const from = fin(W.from, 2) ? W.from : null,
        L = Array.from({ length: 8 }, (_, i) => lo + (hi - lo) * ((i + 0.6) / 8) ** 2).map(v => ({ v, C: contour(Z, v, (i, j) => [lerp(B.x0, B.x1, i / n), lerp(B.y0, B.y1, j / m)]) }));
      return Object.assign(g, { f, F, W, x, y, X, Y, low, from, L, keep: ["x", "y"], props: Object.assign({ "slope.on": 0 }, from ? { done: 0, step: +W.step || 0.1, momentum: +(W.momentum || s.momentum) || 0 } : {}) });
    },
    slope: (F, p, d) => [(F(p[0] + d, p[1]) - F(p[0] - d, p[1])) / 2 / d, (F(p[0], p[1] + d) - F(p[0], p[1] - d)) / 2 / d],
    /* 一路走下来的脚印。每一步都看脚下：斜率用左右各挪一点点来量 */
    trail(o, t) {
      const { F, W, from, x } = o.g,
        [r, m] = [V(o, "step", t), V(o, "momentum", t)],
        key = r + "," + m;
      if (o.memo && o.memo.key === key) return o.memo.P;
      const P = [from];
      let v = [0, 0];
      for (let i = 0; i < clamp(+W.times || 20, 1, 300); i++) {
        const s = Hill.slope(F, P[i], (x[2] - x[1]) * 1e-5);
        v = [0, 1].map(k => m * v[k] - r * s[k]);
        const z = [P[i][0] + v[0], P[i][1] + v[1]];
        P.push(z.every(c => isFinite(c) && Math.abs(c) < 1e7) ? z : P[i]);
      }
      o.memo = { key, P };
      return P;
    },
    now(o, t) {
      if (!o.g.from) return null;
      const P = Hill.trail(o, t),
        n = clamp(V(o, "done", t), 0, P.length - 1),
        i = Math.min(P.length - 2, Math.floor(n)),
        at = [0, 1].map(k => lerp(P[i][k], P[i + 1][k], n - i));
      return { P, n, i, at, h: o.g.F(...at), px: [o.g.X(at[0]), o.g.Y(at[1])], up: o.g.F(...at) > o.g.F(...o.g.from) * 1.02 + 1e-9 };
    },
    plug: (o, key) => (key === "ball" ? outlet(o.g) : null),
    reads(o, t) {
      const { F, low } = o.g,
        S = Hill.now(o, t);
      return Object.assign({ 谷底高度: F(low.x, low.y) }, S ? { 此刻高度: S.h, 此刻x: S.at[0], 此刻y: S.at[1] } : {});
    },
    box(o, key, t) {
      const { B, low, X, Y, x, y } = o.g,
        S = Hill.now(o, t),
        dot = (a, b) => ({ x: clamp(a, B.x0, B.x1), y: clamp(b, B.y1, B.y0), w: 40, h: 40 }),
        mid = { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, w: B.x1 - B.x0, h: B.y0 - B.y1 };
      if (key === "low") return dot(X(low.x), Y(low.y));
      if (S && (key === "ball" || key === "slope")) return dot(...S.px);
      if (S && key === "start") return dot(X(S.P[0][0]), Y(S.P[0][1]));
      if (key && key === x[0]) return Object.assign(mid, { y: B.y0 + 44, h: 84 });
      if (key && key === y[0]) return Object.assign(mid, { x: B.x0 - 20, w: 90 });
      return key === "lines" ? mid : null;
    },
    spots: o => ["low", "lines"].concat(o.g.from ? ["ball", "start", "slope"] : [], o.g.x[0] || [], o.g.y[0] || []),
    hears: s => [["谷底", "low"], ["最低点", "low"], ["等高线", "lines"]].concat(s.walk ? [["起点", "start"], ["最陡", "slope"], ["此刻高度", "ball"]] : [], [s.x, s.y].filter(v => Array.isArray(v) && v[0]).map(v => [v[0], v[0]])),
    lights: (o, p) => (/^(done|step|momentum)$/.test(p) ? "ball" : undefined),
    draw(q, o, t, a) {
      const g = o.g,
        { B, X, Y, low } = g,
        hot = (...k) => LE.hot(o, t, ...k),
        S = Hill.now(o, t),
        hl = hot("lines"),
        h = hot("low"),
        z = [X(low.x), Y(low.y)],
        c = h.u > 0.5 ? h.c : "ok",
        left = g.from && g.from[0] > low.x;
      inside(q, B, () =>
        g.L.map((L, i) => [L, i]).reverse().forEach(([{ C }, i]) =>
          C.forEach(({ c, close }) => {
            const p = clamp(a * 2 - 0.2 - (7 - i) * 0.08);
            if (close) q.fill(c, { c: q.col("mute", "soft"), a: 0.55 * p });
            q.line(close ? c.concat(c.slice(0, 2)) : c, { c: hl.u > 0.5 ? "key" : "mute", w: lerp(4, 2.2, i / 7) + hl.u, p, rough: 0.5 });
          }),
        ),
      );
      kit.axes(q, B, g.x, g.y, a);
      /* 几条线上标着高度，看得出往里是往下 */
      for (const i of [2, 4, 6]) {
        const L = g.L[i].C.flatMap(c => c.c).filter(p => p[0] > B.x0 + 46 && p[0] < B.x1 - 40),
          p = L.length && least(L, p => 3 * Math.abs(p[1] - z[1]) + (left ? 1 : -1) * p[0]);
        if (p && Math.abs(p[0] - z[0]) > 90) q.text(num(g.L[i].v), p[0], p[1], { s: 24, wt: 600, c: "mute", halo: 9, a: late(a) });
      }
      for (const d of [-1, 1]) q.line([[z[0] - 10, z[1] - 10 * d], [z[0] + 10, z[1] + 10 * d]], { c, w: 6 + 2 * h.u, p: late(a), rough: 0.4 });
      q.text("谷底", z[0], z[1] + 34, { s: 28, c, halo: 8, p: late(a) });
      if (S) {
        const px = p => [X(clamp(p[0], -1e5, 1e5)), Y(clamp(p[1], -1e5, 1e5))],
          far = S.px[0] < B.x0 || S.px[0] > B.x1 || S.px[1] < B.y1 || S.px[1] > B.y0,
          s = px(g.from);
        inside(q, B, () => {
          for (let i = 0; i <= S.i && i < S.n; i++) {
            q.line([px(S.P[i]), S.n < i + 1 ? S.px : px(S.P[i + 1])], { c: "key", w: 5, rough: 0 });
            q.fill(Pen.oval(...px(S.P[i]), 6), { c: "ink" });
          }
        });
        disc(q, ...s, 9, "card", late(a));
        q.text("起点", s[0], s[1] + (s[1] - B.y1 > 60 ? -30 : 34), { s: 28, c: hot("start").u > 0.5 ? "key" : "ink", halo: 8, p: late(a) });
        if (!far) {
          /* 脚下最陡的方向，和谷底真正的方向，常常不是一回事，所以才走成“之”字 */
          const so = V(o, "slope.on", t),
            G = Hill.slope(g.F, S.at, 1e-4),
            v = [-G[0] * (X(1) - X(0)), G[1] * (Y(0) - Y(1))],
            l = Math.hypot(...v);
          if (so > 0 && l > 1e-6) {
            q.line([S.px, z], { c: "ok", w: 4, dash: [9, 11], p: so, rough: 0 });
            q.arrow([S.px, [S.px[0] + (v[0] / l) * 110, S.px[1] + (v[1] / l) * 110]], { c: "flow", w: 7, p: so, hs: 24, rough: 0 });
          }
          disc(q, ...S.px, 15 + 3 * hot("ball").u, "key", late(a));
        } else q.tag(S.up ? "飞出去了" : "出了图", clamp(S.px[0], B.x0 + 90, B.x1 - 90), clamp(S.px[1], B.y1 + 34, B.y0 - 34), { c: "bad", p: late(a) });
      }
      read(q, { x1: g.w / 2 - 34, y1: B.y1 }, S ? [[`步子 ${num(V(o, "step", t), 3)}`], [`第 ${Math.round(S.n)} 步`], [`高 ${Math.abs(S.h) > 9999 ? "没边了" : num(S.h)}`, S.up ? "bad" : "key"]] : [], a);
    },
    tell(o, t) {
      const S = Hill.now(o, t);
      return `等高线图，高度是 ${o.spec.hill}，谷底在 (${num(o.g.low.x)}, ${num(o.g.low.y)})。${S ? `步子 ${num(V(o, "step", t), 3)}，走了 ${num(S.n, 1)} 步，到 (${num(S.at[0])}, ${num(S.at[1])})，高 ${num(S.h)}` : ""}`;
    },
    check(o, say) {
      const g = o.g,
        s = o.spec,
        n = +g.W.times || 20;
      proof(o, say, ["hill", "x", "y", "walk", "momentum"], []);
      if (!g.f) say("error", `hill 的算式“${s.hill}”算不出数。用 x 和 y 写，像 "x^2 + 8*y^2"`);
      for (const n of ["x", "y"]) kit.axisOk(s[n], say, n);
      if (s.walk && !g.from) say("error", 'walk 要写从哪儿出发：{ "from": [4, 2], "step": 0.1, "times": 20 }');
      if (!g.from) return;
      if (g.from[0] < g.x[1] || g.from[0] > g.x[2] || g.from[1] < g.y[1] || g.from[1] > g.y[2]) say("error", `出发的地方 [${g.from}] 在图外面：x 从 ${g.x[1]} 到 ${g.x[2]}，y 从 ${g.y[1]} 到 ${g.y[2]}`);
      if (o.tr.step.k.some(k => k.to <= 0)) say("error", "step 是步子多大，要大于 0");
      if (o.tr.done.k.some(k => k.to > n)) say("warn", `done 拧到了 ${Math.max(...o.tr.done.k.map(k => k.to))}，可 walk 里 times 只有 ${n} 步：把 times 写大些`);
    },
  };

  const MODES = { flat: Flat, vec: Vec, hill: Hill },
    kind = s => (s.hill != null ? "hill" : s.vectors || s.to ? "vec" : "flat");
  part("space", {
    glow: true,
    z: 1,
    grow: 1.6,
    inline: { w: 700, h: 500 },
    tall: { w: 700, h: 780 },
    pace: { press: 2.2, y: 2.2, line: 2, turn: 2.2, r: 2.2, go: 2.4, view: 2.4, done: 4.5, step: 2.2, goal: 2.4, add: 2.4, split: 2 },
    make: s => Object.assign(MODES[kind(s)].make(s), { mode: kind(s), alias: called(MODES[kind(s)].hears(s)) }),
    hears: s => MODES[kind(s)].hears(s),
    draw: (q, o, t, a) => (MODES[o.g.mode].draw(q, o, t, a), kit.title(q, o, 0, o.g.ty, t, a)),
    ...Object.fromEntries(["prepare", "box", "spots", "lights", "split", "tell", "check", "reads", "plug", "sink"].map(n => [n, (o, ...a) => (MODES[o.g.mode][n] ? MODES[o.g.mode][n](o, ...a) : undefined)])),
  });

  /* ═════ 四、立体 ═════
   * 斜着往下看的三根轴，平行的线画出来还平行。look 是绕着竖轴转了多少度 */
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    add3 = (...L) => [0, 1, 2].map(i => L.reduce((a, v) => a + v[i], 0)),
    sc = (v, k) => v.map(x => x * k),
    TILT = 25 * RAD;
  part("solid", {
    glow: true,
    z: 1,
    grow: 1.6,
    inline: { w: 700, h: 500 },
    tall: { w: 700, h: 780 },
    pace: { look: 3.2, flat: 2.6, lift: 2.8, cut: 2.2 },
    make(s) {
      const L = keys(s.vectors).map(k => Object.assign({ k }, spotOf(s.vectors[k], 3))),
        G = [],
        f = s.lift != null ? formula(s.lift) : null,
        lone = v => fin(v) || (v && fin(v.at));
      for (const k of keys(s.points)) {
        const v = s.points[k],
          P = lone(v) ? [fin(v) ? v : v.at] : (Array.isArray(v) ? v : (v && v.points) || []).filter(p => fin(p));
        G.push({ k, one: lone(v), tint: v && v.tint, P: P.map(p => [p[0] || 0, p[1] || 0, p[2] || 0]), ok: P.length > 0 && P.every(p => p.length === (f ? 2 : 3)) });
      }
      for (const k of keys(s.rings)) {
        const R = rng(k + s.rings[k]),
          r = +s.rings[k];
        G.push({ k, ok: r > 0, P: Array.from({ length: 26 }, (_, i) => { const a = ((i + R() * 0.7) / 26) * 2 * Math.PI, d = (r || 1) * (0.86 + 0.28 * R()); return [d * Math.cos(a), d * Math.sin(a), 0]; }) });
      }
      G.forEach((g, i) => (g.tint = g.tint || (g.one ? "ink" : ["flow", "ink", "ok", "bad"][i % 4])));
      const want = s.box === true ? L.slice(0, 3).map(p => p.k) : Array.isArray(s.box) ? s.box : [],
        box = want.map(k => L.find(p => p.k === k)).filter(Boolean),
        g = room(s, box.length === 3 ? 1160 : 1040, 640, { side: box.length === 3 ? 270 : 0 }),
        props = { look: 28 };
      for (const p of L) Object.assign(props, { [p.k + ".x"]: p.at[0], [p.k + ".y"]: p.at[1], [p.k + ".z"]: p.at[2], [p.k + ".on"]: 1 });
      if (box.length === 3 || (G.length && !f)) props.flat = 0;
      for (const p of G) props[p.k + ".on"] = 1;
      if (f) Object.assign(props, { lift: 0 });
      if (s.cut != null) Object.assign(props, { cut: 0, "cut.on": 1 });
      if (L.length) g.B.y1 -= 40;
      return Object.assign(g, { L, G, f, alias: called(this.hears(s)), box: box.length === 3 ? box : null, keep: ["lift", "x", "y", "z"], C: [0, 0, 0], k: 60, zk: 1, F: [[-1, 1], [-1, 1]], top: 1, props });
    },
    /* 一个点画在屏上哪儿；第三个数是离眼睛多近，越大越近 */
    eye(o, t) {
      const { C, k, B, zk } = o.g,
        a = V(o, "look", t) * RAD,
        [ca, sa, cp, sp] = [Math.cos(a), Math.sin(a), Math.cos(TILT), Math.sin(TILT)];
      return Object.assign(
        p => {
          const [x, y, z] = [p[0] - C[0], p[1] - C[1], (p[2] - C[2]) * zk],
            u = x * sa + y * ca;
          return [(B.x0 + B.x1) / 2 + (x * ca - y * sa) * k, (B.y0 + B.y1) / 2 - (z * cp + u * sp) * k, z * sp - u * cp];
        },
        { d: [-cp * sa, -cp * ca, sp] },
      );
    },
    vec: (o, g) => {
      const v = Object.fromEntries(o.g.L.map(p => [p.k, ["x", "y", "z"].map(n => g(p.k + "." + n))]));
      if (o.g.box) {
        /* 压扁：把第三根往前两根的那张面里按，只去掉竖起来的那一截 */
        const [a, b, c] = o.g.box.map(p => v[p.k]),
          n = cross(a, b),
          l = Math.hypot(...n);
        if (l > 1e-9) v[o.g.box[2].k] = add3(c, sc(n, (-clamp(g("flat")) * dot(c, n)) / l / l));
      }
      return v;
    },
    /* 取景：把整节课里会出现的样子都装下，转到哪个角度都不出边 */
    prepare(o, film) {
      const g = o.g;
      if (g.set) return;
      g.set = !!film.ready;
      const P = [],
        f = g.f,
        W = looks(o, film);
      if (g.L.length) P.push([0, 0, 0], [1, 1, 1]);
      for (const w of W) {
        const v = this.vec(o, w);
        for (const p of g.L) P.push(v[p.k]);
        if (g.box) {
          const [a, b, c] = g.box.map(p => v[p.k]);
          P.push(add3(a, b), add3(a, c), add3(b, c), add3(a, b, c));
        }
      }
      for (const c of g.G) for (const p of c.P) P.push(f ? [p[0], p[1], Math.max(0, f(p[0], p[1]) || 0)] : p);
      if (!P.length) P.push([0, 0, 0], [1, 1, 1]);
      const span = i => {
          const L = P.map(p => p[i]);
          return [Math.min(...L), Math.max(...L)];
        },
        pad = ([a, b]) => (g.L.length ? [Math.floor(Math.min(0, a) + 1e-9), Math.ceil(b - 1e-9)] : [a - (b - a || 1) * 0.12, b + (b - a || 1) * 0.12]),
        [x, y, z] = [pad(span(0)), pad(span(1)), span(2)],
        cut = o.tr.cut ? Math.max(...W.map(w => w("cut"))) : 0,
        lo = Math.min(0, z[0]),
        hi = Math.max(z[1], cut) * (g.L.length ? 1 : 1.08) || 1,
        r = Math.hypot(x[1] - x[0], y[1] - y[0]) / 2,
        { B } = g;
      g.F = [x, y];
      g.top = hi;
      g.zk = g.L.length ? 1 : (r * 1.15) / (hi - lo); // 高度和横竖常常不是一种东西，各用各的尺
      g.C = [mean(x), mean(y), (hi + lo) / 2];
      g.k = Math.min((B.x1 - B.x0 - 150) / 2 / r, (B.y0 - B.y1 - 36) / ((hi - lo) * g.zk * Math.cos(TILT) + 2 * r * Math.sin(TILT)));
      if (f) {
        g.Z = heights(f, x, y, 36, 36);
        const at = (i, j) => [lerp(x[0], x[1], i / 36), lerp(y[0], y[1], j / 36)];
        g.H = [0.3, 1, 2, 3, 4, 5, 6].map(i => lerp(Math.min(...g.Z.flat()), hi / 1.08, i / 6)).flatMap(v => contour(g.Z, v, at).map(e => ({ v, c: e.close ? e.c.concat(e.c.slice(0, 2)) : e.c })));
      }
    },
    box(o, key, t) {
      const g = o.g,
        P = this.eye(o, t),
        around = L => LE.union(L.map(v => { const p = P(v); return { x: p[0], y: p[1], w: 26, h: 26 }; })),
        v = this.vec(o, n => V(o, n, t)),
        c = g.G.find(c => c.k === key);
      if (v[key]) return around([[0, 0, 0], v[key]]);
      if (c && c.P.length) return around(c.P.map(p => this.high(o, p, t)));
      if (key === "box" && g.box) { const [a, b, c] = g.box.map(p => v[p.k]); return around([[0, 0, 0], a, b, c, add3(a, b), add3(a, c), add3(b, c), add3(a, b, c)]); }
      const [[x0, x1], [y0, y1]] = g.F;
      return key === "cut" && o.tr.cut ? around([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => [...p, V(o, "cut", t)])) : null;
    },
    plug(o, key, t) {
      const { w, h, low, B } = o.g;
      if (key === "box") return low ? { x: w / 4 + 122, y: (h - low) / 2 + 22, w: 0, h: 0 } : { x: w / 2 - 14, y: (B.y0 + B.y1) / 2 + 99, w: 0, h: 0 }; // 接在“体积”那行字后面
      const v = this.vec(o, n => V(o, n, t))[key];
      if (!v) return null;
      const [x, y] = this.eye(o, t)(v);
      return { x, y, w: 30, h: 30 };
    },
    reads(o, t) {
      const v = this.vec(o, n => V(o, n, t)),
        S = this.sides(o, t),
        R = Object.fromEntries((S ? S.N : []).map(n => [n.k + ".上面", n.up]));
      if (!o.g.box) return R;
      const [a, b, c] = o.g.box.map(p => v[p.k]),
        D = dot(cross(a, b), c),
        area = Math.hypot(...cross(a, b));
      return Object.assign(R, { 体积: Math.abs(D), 行列式: D, 底面积: area, 高: area ? Math.abs(D) / area : 0 });
    },
    spots: o => o.g.L.concat(o.g.G).map(p => p.k).concat(o.g.box ? "box" : [], o.tr.cut ? "cut" : []),
    hears: s => keys(s.vectors).concat(keys(s.points), keys(s.rings)).map(k => [k, k]).concat(s.box ? [["体积", "box"], ["行列式", "box"]] : [], s.cut != null ? [["切一刀", "cut"], ["这一刀", "cut"], ["这张面", "cut"]] : []),
    lights: (o, p) => (p === "flat" ? (o.g.box ? "box" : null) : p === "look" || p === "lift" ? null : undefined),
    split(o, p, v) {
      const n = nums(v);
      return o.g.L.some(q => q.k === p) && n.length === 3 ? n.map((v, i) => [p + "." + "xyz"[i], v]) : null;
    },
    high: (o, p, t) => [p[0], p[1], o.g.f ? (o.g.f(p[0], p[1]) || 0) * V(o, "lift", t) : p[2] * (1 - clamp(V(o, "flat", t)))],
    draw(q, o, t, a) {
      const g = o.g,
        s = o.spec,
        P = this.eye(o, t),
        [[x0, x1], [y0, y1]] = g.F,
        p = ease.io(clamp(a * 1.4)),
        seg = (a, b, o) => q.line([P(a), P(b)], Object.assign({ rough: 0, p }, o)),
        st = kit.ticks(0, Math.max(x1 - x0, y1 - y0), 6)[1] || 1,
        r3 = i => Math.round(i * 1e6) / 1e6;
      /* 地面的格子：立体不立体，全靠它 */
      const lines = (a, b) => [a, ...Array.from({ length: 60 }, (_, i) => r3(Math.ceil(a / st + i + 1e-6) * st)).filter(v => v < b - 1e-6), b];
      for (const x of lines(x0, x1)) seg([x, y0, 0], [x, y1, 0], { c: "lead", w: 1.8 });
      for (const y of lines(y0, y1)) seg([x0, y, 0], [x1, y, 0], { c: "lead", w: 1.8 });
      g.L.length ? this.vectors(q, o, t, a, P, seg) : this.cloud(q, o, t, a, P, seg);
      kit.title(q, o, 0, g.ty, t, a);
    },
    axisName(q, P, v, w, s, p, far = 0) {
      const [b, c] = [P(v), P(w)],
        l = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1;
      q.text(s, b[0] + ((b[0] - c[0]) / l) * (far + 16 + wide(s, 28) / 2), b[1] + ((b[1] - c[1]) / l) * (far + 24), { s: 28, c: "mute", halo: 6, p });
    },
    vectors(q, o, t, a, P, seg) {
      const g = o.g,
        s = o.spec,
        get = n => V(o, n, t),
        v = this.vec(o, get),
        O = [0, 0, 0],
        { d } = P,
        M = g.box && g.box.map(p => v[p.k]),
        n3 = M && cross(M[0], M[1]),
        base = M ? Math.hypot(...n3) : 0,
        D = M ? dot(n3, M[2]) : 0,
        size = [g.F[0][1], g.F[1][1], g.top].map(v => v + 0.35),
        hot = (...k) => LE.hot(o, t, ...k);
      /* 轴上的一小截，会不会被箱子挡住：从它往眼睛走，看撞不撞得上箱子 */
      const veil = c => {
        if (!M || Math.abs(D) < 1e-6) return false;
        const uvw = x => [dot(cross(M[1], M[2]), x) / D, dot(cross(M[2], M[0]), x) / D, dot(n3, x) / D],
          [u, k] = [uvw(c), uvw(d)];
        let [lo, hi] = [1e-3, 1e9];
        for (let i = 0; i < 3; i++) {
          if (Math.abs(k[i]) < 1e-9) {
            if (u[i] < 0 || u[i] > 1) return false;
            continue;
          }
          const [m, n] = [-u[i] / k[i], (1 - u[i]) / k[i]];
          lo = Math.max(lo, Math.min(m, n));
          hi = Math.min(hi, Math.max(m, n));
        }
        return hi > lo + 1e-3;
      };
      const axes = back => {
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 14; j++) {
            const [m, n] = [j / 14, (j + 1) / 14].map(u => { const e = [0, 0, 0]; e[i] = size[i] * u; return e; });
            if (veil(sc(add3(m, n), 0.5)) === back && a * 20 > j) seg(m, n, { w: 3.5, c: "mute", p: 1 });
          }
      };
      axes(true);
      const F = [];
      if (M) {
        const on = late(a),
          h = hot("box"),
          tone = D < -1e-6 ? "bad" : "key";
        /* 六张面：朝着眼睛的是前面，背着的先画。每条边挨着两张面，两张都背过去，这条边就看不见，画成虚线 */
        const flip = D < 0 ? -1 : 1;
        for (const [i, j, k] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]])
          for (const side of [0, 1]) {
            const b = side ? M[k] : O,
              nn = sc(cross(M[i], M[j]), (side ? 1 : -1) * flip);
            F.push({ id: k + "" + side, P: [b, add3(b, M[i]), add3(b, M[i], M[j]), add3(b, M[j])], front: dot(nn, d) > 1e-9, lit: Math.abs(nn[2]) / (Math.hypot(...nn) || 1) });
          }
        const face = id => F.find(f => f.id === id).front,
          edges = front => {
            for (const [i, j, k] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]])
              for (const u of [0, 1])
                for (const w of [0, 1]) {
                  const b = add3(u ? M[j] : O, w ? M[k] : O),
                    seen = face(j + "" + u) || face(k + "" + w);
                  if (seen === front && u + w) seg(b, add3(b, M[i]), { c: front ? (h.u > 0.5 ? "key" : "ink") : "mute", w: front ? 4 + h.u : 3, dash: front ? null : [8, 9], p: on });
                }
          };
        for (const f of F) if (!f.front) q.fill(f.P.map(P), { c: q.col(tone, "soft"), a: 0.35 * on });
        edges(false);
        F.edges = edges;
        F.show = () => {
          for (const f of F) if (f.front) q.fill(f.P.map(P), { c: q.col(tone, "soft"), a: (0.42 + 0.3 * f.lit) * on });
          edges(true);
        };
      }
      const L = g.L.map((e, i) => ({ e, i, v: v[e.k], on: get(e.k + ".on") })),
        arrow = ({ e, i, v, on }) => {
          const h = hot(e.k);
          if (Math.hypot(...v) > 1e-6) q.arrow([P(O), P(sc(v, 0.5)), P(v)], { c: h.u > 0.5 ? h.c : e.tint || "ink", w: 7 + 2 * h.u, p: clamp(a * 2.2 - 0.9 - i * 0.15) * on, hs: 26, rough: 0 });
        },
        hid = ({ v }) => M && veil(sc(v, 0.5));
      for (const x of L) if (hid(x)) arrow(x);
      if (F.show) F.show();
      axes(false);
      for (const x of L) if (!hid(x)) arrow(x);
      if (!M) for (const x of L) if (Math.abs(x.v[2]) > 0.05) seg(x.v, [x.v[0], x.v[1], 0], { c: "mute", w: 3, dash: [7, 9], p: late(a) * x.on });
      const tip = L.map(x => {
        const [b, c] = [P(x.v), P(O)],
          l = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1,
          str = (x.e.t || x.e.k) + (M ? "" : ` (${x.v.map(v => num(v)).join(", ")})`),
          w = wide(str, 30) / 2;
        return { x, str, w, at: [clamp(b[0] + ((b[0] - c[0]) / l) * 24, g.B.x0 + w, g.B.x1 - w), b[1] + (b[1] > c[1] + 30 ? 32 : -30)] };
      });
      /* 两根棍子的尖凑到一起，后一个名字往旁边让一行 */
      tip.forEach((p, i) => tip.slice(0, i).forEach(q => {
        const [ox, oy] = [p.w + q.w + 8 - Math.abs(p.at[0] - q.at[0]), 34 - Math.abs(p.at[1] - q.at[1])];
        if (ox > 0 && oy > 0) p.at[1] += (p.at[1] > q.at[1] ? 1 : -1) * oy * clamp(ox / 30);
      }));
      /* 轴的名字撞上向量的名字，就顺着轴再往外站一点 */
      ["x", "y", "z"].forEach((n, i) => {
        const e = [0, 0, 0];
        e[i] = size[i];
        const b = P(e);
        this.axisName(q, P, e, O, (Array.isArray(s[n]) && s[n][0]) || n, late(a), 40 * Math.max(0, ...tip.map(p => step(p.w + 50, p.w + 15, Math.hypot(b[0] - p.at[0], b[1] - p.at[1])))));
      });
      for (const { x, str, at } of tip) {
        const h = hot(x.e.k);
        q.text(str, ...at, { s: 30, c: h.u > 0.5 ? h.c : x.e.tint || "ink", halo: 8, p: late(a) * x.on });
      }
      if (!M) return;
      const vol = Math.abs(D),
        tall = base ? vol / base : 0,
        gone = vol < 0.005,
        line = (h, str, z, c) => [h, (x, y) => q.text(str, x, y, { s: z, wt: z > 28 ? 800 : 600, c, p: late(a) })];
      column(o, [
        [190, (x, y) => mat(q, x, y + 18, [0, 1, 2].map(i => M.map(v => v[i])), g.box.map(p => p.t || p.k), late(a))],
        line(46, `底面积 ${num(base)}`, 28, "mute"),
        line(42, `高 ${num(tall)}`, 28, "mute"),
        [56, (x, y) => (kit.swash(q, x, y, 230, 48, hot("box")), q.text(`体积 ${num(vol)}`, x, y, { s: 34, wt: 800, c: gone || D < 0 ? "bad" : "key", p: late(a) }))],
        line(44, gone ? "压扁了，行列式是 0" : `行列式 ${num(D)}`, 26, gone || D < 0 ? "bad" : "mute"),
      ]);
    },
    cloud(q, o, t, a, P, seg) {
      const g = o.g,
        s = o.spec,
        [[x0, x1], [y0, y1]] = g.F,
        lift = g.f ? V(o, "lift", t) : 0,
        cut = o.tr.cut ? V(o, "cut", t) : null,
        co = cut == null ? 0 : V(o, "cut.on", t),
        hot = (...k) => LE.hot(o, t, ...k),
        nm = (n, d) => (Array.isArray(s[n]) && s[n][0]) || d,
        E = { w: 4, c: "ink" };
      seg([x0, y0, 0], [x1, y0, 0], E);
      seg([x0, y0, 0], [x0, y1, 0], E);
      q.arrow([P([x0, y1, 0]), P([x0, y1, g.top])], { w: 4, p: ease.io(clamp(a * 1.4)), hs: 18, rough: 0 });
      const mid = P([(x0 + x1) / 2, (y0 + y1) / 2, 0]);
      for (const [n, v] of [["x", [(x0 + x1) / 2, y0, 0]], ["y", [x0, (y0 + y1) / 2, 0]]]) {
        const b = P(v),
          l = Math.hypot(b[0] - mid[0], b[1] - mid[1]) || 1,
          str = nm(n, n);
        q.text(str, b[0] + ((b[0] - mid[0]) / l) * (22 + wide(str, 28) / 2), b[1] + ((b[1] - mid[1]) / l) * 30, { s: 28, halo: 6, p: late(a) });
      }
      const zt = P([x0, y1, g.top]);
      q.text(nm("z", g.f ? "抬高" : "z"), zt[0], zt[1] - 24, { s: 28, halo: 6, p: late(a) });
      /* 抬起来的那张面：一样高的地方连成一圈，摞起来就看得出是只碗 */
      const dots = g.G.flatMap(c => c.P.map((v, i) => ({ c, i, f: v, v: this.high(o, v, t), on: V(o, c.k + ".on", t) }))).map(e => Object.assign(e, { p: P(e.v) })),
        under = e => cut != null && co > 0 && e.v[2] < cut,
        bowl = low => {
          if (g.f && lift > 0.02) for (const e of g.H) if ((cut == null || !co ? low : e.v * lift < cut === low)) q.line(e.c.map(v => P([...v, e.v * lift])), { c: "mute", w: 2.4, a: 0.55 * clamp(lift * 3), rough: 0 });
        },
        put = L => {
          for (const e of L.sort((m, n) => m.p[2] - n.p[2])) {
            const h = hot(e.c.k),
              p = clamp(a * 2.2 - 0.8 - (0.4 * e.i) / e.c.P.length) * e.on;
            disc(q, e.p[0], e.p[1], (e.c.one ? 13 : 9) + 2 * h.u, e.c.tint, p, h.u > 0.5 ? "key" : q.th.card, h.u > 0.5 ? 4 : 2);
          }
        };
      for (const e of dots) if (Math.abs(e.v[2]) > 1e-3 * g.top) {
        const b = P([e.f[0], e.f[1], 0]);
        q.line([e.p, b], { c: "mute", w: 1.8, a: 0.3 * e.on, rough: 0 });
        q.fill(Pen.oval(b[0], b[1], 4), { c: e.c.tint, a: 0.4 * e.on * late(a) });
      }
      bowl(true);
      put(dots.filter(under));
      if (co > 0) {
        const h = hot("cut"),
          Q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(v => P([...v, cut]));
        q.fill(Q, { c: q.col("key", "soft"), a: 0.72 * co * late(a) });
        loop(q, Pen.poly(Q, 4), { c: "key", w: 4 + 2 * h.u, p: co * late(a), rough: 0.4 });
        const side = Q.reduce((a, b) => (b[0] > a[0] ? b : a));
        q.text(`切在 ${num(cut)}`, Math.min(side[0] + 12, g.w / 2 - 134), side[1], { s: 26, al: "left", c: "key", halo: 7, p: co * late(a) });
        /* 切口：面上一圈实的，投回地上一圈虚的。平面上的那条弯弯的界，原来就是这一刀 */
        if (g.f && lift > 0.05)
          for (const e of contour(g.Z, cut / lift, (i, j) => [lerp(x0, x1, i / 36), lerp(y0, y1, j / 36)]))
            for (const [z, k] of [[cut, 0], [0, 1]]) { const L = e.c.map(v => P([v[0], v[1], z])); q.line(e.close ? L.concat(L.slice(0, 2)) : L, { c: "key", w: 5, dash: k ? [10, 9] : null, a: co * clamp(lift * 2 - 0.6), rough: 0 }); }
      }
      bowl(false);
      put(dots.filter(e => !under(e)));
      for (const e of dots) if (e.c.one) q.text(e.c.k, e.p[0], e.p[1] - 32, { s: 30, c: hot(e.c.k).u > 0.5 ? "key" : "ink", halo: 8, p: late(a) * e.on });
      /* 左上角是图例，右上角数一数切开以后两边各有谁 */
      let x = g.B.x0 + 14;
      for (const c of g.G) {
        if (c.one) continue;
        const w = wide(c.k, 28);
        kit.swash(q, x + w / 2 + 12, g.B.y1 - 43, w + 48, 42, hot(c.k));
        disc(q, x, g.B.y1 - 44, 9, c.tint, late(a), q.th.card, 2);
        q.text(c.k, x + 20, g.B.y1 - 44, { s: 28, al: "left", p: late(a) });
        x += w + 60;
      }
      const L = this.sides(o, t);
      if (L && co > 0.5) read(q, g.B, [[L.clean ? "分干净了" : "还混着", L.clean ? "ok" : "bad"]], a);
    },
    /* 面的上面、下面各有谁 */
    sides(o, t) {
      if (!o.tr.cut) return null;
      const cut = V(o, "cut", t),
        N = o.g.G.map(c => ({ k: c.k, up: c.P.filter(p => this.high(o, p, t)[2] >= cut).length, all: c.P.length }));
      return { N, clean: N.length > 1 && N.every(n => n.up === 0 || n.up === n.all) && N.some(n => n.up) && N.some(n => !n.up) };
    },
    tell(o, t) {
      const g = o.g,
        v = this.vec(o, n => V(o, n, t)),
        S = this.sides(o, t);
      if (g.L.length) return g.L.map(p => `${p.k}(${v[p.k].map(n => num(n)).join(", ")})`).join(" ") + (g.box ? `；${g.box.map(p => p.k).join("、")}撑起的体积 ${num(Math.abs(dot(cross(v[g.box[0].k], v[g.box[1].k]), v[g.box[2].k])))}` : "");
      return `${g.G.map(c => `${c.k} ${c.P.length} 个点`).join("，")}${g.f ? `；按 ${o.spec.lift} 抬高了 ${Math.round(V(o, "lift", t) * 100)}%` : ""}${S ? `；在 ${num(V(o, "cut", t))} 的高度切一刀，上面有 ${S.N.map(n => `${n.k} ${n.up} 个`).join("、")}` : ""}`;
    },
    check(o, say) {
      const s = o.spec,
        g = o.g;
      proof(o, say, ["vectors", "box", "points", "rings", "lift", "cut", "x", "y", "z", "look"], g.L.concat(g.G).map(p => p.k));
      if (!g.L.length && !g.G.length) say("error", '里面什么都没有：写 "vectors": { "甲": [2, 0, 0] }，或 "rings": { "里圈": 0.8, "外圈": 2 }');
      if (g.L.length && g.G.length) say("error", "vectors 和 points、rings 只能画一样，另一样放到另一张图里");
      for (const p of g.L) if (!p.ok) say("error", `${p.k} 要写成三个数：[2, 0, 0]`);
      if (s.box && !g.box) say("error", `box 要写三个向量的名字；有的是：${g.L.map(p => p.k).join("、") || "还没有 vectors"}`);
      for (const c of g.G) if (!c.ok) say("error", s.rings && c.k in s.rings ? `${c.k} 要写圈有多大，一个大于 0 的数` : `${c.k} 的点要写成 ${g.f ? "[[1, 0], [0, 1]]，每个点两个数，高度由 lift 算" : "[[1, 0, 2], [0, 1, 1]]，每个点三个数"}`);
      if (s.lift != null && !g.f) say("error", `lift 的算式“${s.lift}”算不出数。用 x 和 y 写，像 "x^2 + y^2"`);
      if (s.lift != null && !g.G.length) say("error", "lift 是把平面上的点抬高，要先有 points 或 rings");
      if (s.cut != null && !g.G.length) say("error", "cut 是切开点的一张水平面，要先有 points 或 rings");
      if (g.f && !o.tr.lift.k.some(k => k.to > 0) && !(o._film.order || []).some(k => (k.drives || []).some(d => d.o === o && d.prop === "lift"))) say("warn", '点一直没抬起来：写动作 "图.lift 1"');
      for (const [n, v] of [["x", s.x], ["y", s.y], ["z", s.z]]) if (v != null && !(Array.isArray(v) && typeof v[0] === "string")) say("error", `${n} 写成 ["名字"]，立体图里范围由引擎定`);
    },
  });

  /* ═════ 五、一根轴 ═════
   * 上面一条是连着的，点钉在自己的位置上不动；切口一挪，底下的名牌就换到别的格子里去 */
  part("axis", {
    glow: true,
    z: 1,
    grow: 1.4,
    inline: { w: 760, h: 440 },
    make(s) {
      const cuts = keys(s.cuts).filter(k => isFinite(+s.cuts[k])).map(k => ({ k, v: +s.cuts[k] })),
        list = Array.isArray(s.items),
        items = (list ? s.items.map((v, i) => ["", v, i]) : Object.entries(s.items || {})).filter(e => isFinite(+e[1])).map(([k, v], i) => ({ k, id: k || "#" + i, v: +v })).sort((a, b) => a.v - b.v),
        x = axisOf(s.x, items.map(e => e.v).concat(cuts.map(c => c.v))),
        N = cuts.length + 1,
        segs = Array.from({ length: N }, (_, i) => { const n = (s.names || [])[i]; return n && typeof n === "object" ? { t: String(n.t), tint: n.tint } : { t: String(n == null ? "第 " + (i + 1) + " 段" : n), tint: null }; }),
        w = +s.w || 1180,
        [x0, x1] = [34 - w / 2, w / 2 - 34],
        /* 没给颜色的几段，用深浅区分，不拿颜色当装饰 */
        tint = segs.map((e, i) => e.tint || ["mute", "ink"][i % 2]),
        bw = (x1 - x0 - 16 * (N - 1)) / N,
        cw = Math.max(26, ...items.map(e => (e.k ? wide(e.k, 28) + 30 : 26))),
        per = Math.max(1, Math.floor((bw - 24) / (cw + 8))),
        rows = Math.max(1, Math.ceil(items.length / per)),
        H = 306 + (s.t ? 54 : 8) + rows * (list ? 30 : 52),
        g = room({ t: s.t, w, h: Math.min(+s.h || H, H) }, w, H), // 东西不多，就不占那么高
        T = (s.t ? 54 : 8) - g.h / 2,
        top = T + 236,
        ch = list ? 30 : 52;
      return Object.assign(g, { cuts, items, x, segs, tint, list, x0, x1, bw, top, cw, per, ch, bar: T + 96, X: v => lerp(x0, x1, (v - x[1]) / (x[2] - x[1])), keep: ["x"], props: Object.assign({}, ...cuts.map(c => ({ [c.k]: c.v })), ...items.filter(e => e.k).map(e => ({ [e.k + ".v"]: e.v, [e.k + ".on"]: 1 }))) });
    },
    /* 哪个格子最挤，就按它定名牌多高：整节课里只定一次 */
    prepare(o, film) {
      const g = o.g;
      if (g.set) return;
      g.set = !!film.ready;
      const most = Math.max(1, ...looks(o, film).map(w => {
        const L = g.cuts.map(c => w(c.k)).sort((a, b) => a - b),
          n = Array(L.length + 1).fill(0);
        for (const e of g.items) n[L.filter(c => (e.k ? w(e.k + ".v") : e.v) >= c).length]++;
        return Math.max(...n);
      }));
      g.ch = Math.min(g.list ? 30 : 52, Math.max(g.list ? 20 : 34, (g.h / 2 - g.top - 60) / Math.ceil(most / g.per)));
    },
    /* 每样东西属于每一段的份量。切口扫过它的那一下，份量从这段滑到那段；切口一停，非此即彼 */
    now(o, t) {
      const { cuts, items, x } = o.g,
        L = cuts.map(c => {
          const s = o.tr[c.k].seg(t),
            go = t < s.b ? Math.min(1, (t - s.a) / 0.3, (s.b - t) / 0.3) : 0;
          return { c, v: V(o, c.k, t), soft: Math.max(1e-9, 0.035 * go * (x[2] - x[1])) };
        }).sort((a, b) => a.v - b.v),
        val = e => (e.k ? V(o, e.k + ".v", t) : e.v),
        I = items.map(e => {
          const past = L.map(c => (c.soft < 1e-6 ? +(val(e) >= c.v) : step(-c.soft, c.soft, val(e) - c.v)));
          return { e, v: val(e), on: e.k ? V(o, e.k + ".on", t) : 1, w: [...past.map((_, i) => (i ? past[i - 1] : 1) - past[i]), past.length ? past[past.length - 1] : 1].map(v => Math.max(0, v)) };
        });
      return { L, I, N: o.g.segs.map((_, j) => I.reduce((a, e) => a + (e.w[j] > 0.5 && e.on > 0.5 ? 1 : 0), 0)) };
    },
    /* 每一段里此刻有几个 */
    reads(o, t) {
      const { N } = this.now(o, t);
      return Object.fromEntries(o.g.segs.map((s, j) => [s.t, N[j]]));
    },
    slot(g, j, n) {
      const cx = g.x0 + (j + 0.5) * g.bw + 16 * j,
        at = n => [cx + ((n % g.per) - (g.per - 1) / 2) * (g.cw + 8), g.top + 52 + (Math.floor(n / g.per) + 0.5) * g.ch],
        [a, b] = [at(Math.floor(n + 1e-6)), at(Math.floor(n + 1e-6) + 1)],
        u = Math.max(0, n - Math.floor(n + 1e-6));
      return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
    },
    box(o, key, t) {
      const g = o.g,
        c = g.cuts.find(c => c.k === key),
        e = g.items.find(e => e.k && e.k === key),
        j = g.segs.findIndex(s => s.t === key);
      if (c) return { x: g.X(V(o, key, t)), y: g.bar + 4, w: 60, h: 150 };
      if (e) return { x: g.X(V(o, key + ".v", t)), y: g.bar + 46, w: 40, h: 40 };
      if (j >= 0) return { x: g.x0 + (j + 0.5) * g.bw + 16 * j, y: (g.top + g.h / 2) / 2 - 4, w: g.bw, h: g.h / 2 - g.top - 8 };
      return key && key === g.x[0] ? { x: 0, y: g.bar + 40, w: g.x1 - g.x0, h: 160 } : null;
    },
    spots: o => o.g.cuts.concat(o.g.items.filter(e => e.k)).map(e => e.k).concat(o.g.segs.map(s => s.t), o.g.x[0] || []),
    hears: s => keys(s.cuts).concat(Array.isArray(s.items) ? [] : keys(s.items), (s.names || []).map(n => String((n && n.t) || n)), Array.isArray(s.x) ? [s.x[0]] : []).map(k => [k, k]),
    draw(q, o, t, a) {
      const g = o.g,
        { X, x, x0, x1, bar, top } = g,
        { L, I, N } = this.now(o, t),
        hot = k => LE.hot(o, t, k),
        p = ease.io(clamp(a * 1.5)),
        H = 84,
        edge = [x0, ...L.map(c => clamp(X(c.v), x0, x1)), x1],
        soft = (j, h) => q.col(h.u > 0.5 && !g.segs[j].tint ? "key" : g.tint[j], "soft");
      const heads = [];
      kit.title(q, o, 0, g.ty, t, a);
      /* 这一条先是连着的一整块，颜色只是后来按切口涂上去的 */
      g.segs.forEach((s, j) => {
        const [m, n] = [edge[j], edge[j + 1]],
          h = hot(s.t);
        if (n - m > 1) q.fill(Pen.rect((m + n) / 2, bar, n - m, H, 2), { c: soft(j, h), a: late(a) });
        if (n - m > wide(s.t, 32) + 12) q.text(s.t, (m + n) / 2, bar - 8, { s: 32, wt: 800, c: h.u > 0.5 ? "key" : s.tint || "ink", p: late(a) });
      });
      q.line(Pen.rect(0, bar, x1 - x0, H, 8), { w: 4.5, close: true, p, rough: 0.6 });
      const nm = (x[0] || "") + (x[3] ? `（${x[3]}）` : ""),
        nw = wide(nm, 28);
      for (const v of kit.ticks(x[1], x[2], 7)) {
        q.line([[X(v), bar + H / 2], [X(v), bar + H / 2 + 9]], { w: 3, a: p, rough: 0 });
        if (X(v) < x1 - nw - 34) q.text(num(v), clamp(X(v), x0 + 14, x1), bar + H / 2 + 28, { s: 24, wt: 600, c: "mute", a: late(a) });
      }
      kit.swash(q, x1 - nw / 2, bar + H / 2 + 31, nw + 18, 40, hot(x[0]));
      q.text(nm, x1, bar + H / 2 + 30, { s: 28, al: "right", p: late(a) });
      g.segs.forEach((s, j) => {
        const h = hot(s.t),
          cx = x0 + (j + 0.5) * g.bw + 16 * j,
          bh = g.h / 2 - top - 10;
        q.solid(Pen.rect(cx, top + bh / 2, g.bw, bh, 14), { fill: soft(j, h), c: h.u > 0.5 ? "key" : s.tint || "ink", w: 4 + 2 * h.u, p, shade: 4, seed: j + 3 });
        heads.push(() => q.text(I.length ? `${s.t} · ${N[j]} 个` : s.t, cx, top + 28, { s: 28, wt: 800, c: h.u > 0.5 ? "key" : s.tint || "ink", halo: 8, p: late(a) }));
      });
      for (const f of ["line", "card"]) {
        if (f === "card") heads.forEach(f => f());
        I.forEach((e, i) => this.item(q, o, f, e, i, I, t, a));
      }
      /* 切口最后画，压在最上面：它才是人动的那只手 */
      let last = -1e9;
      L.forEach(c => {
        const h = hot(c.c.k),
          cx = clamp(X(c.v), x0, x1),
          s = `${c.c.k} ${num(c.v)}`,
          w = wide(s, 28) / 2 + 18,
          at = clamp(Math.max(cx, last + w + 6), x0 + w, x1 - w); // 两刀挨得近，牌子往旁边让
        last = at + w;
        q.line([[cx, bar - H / 2 - 12], [cx, bar + H / 2 + 6]], { c: "key", w: 7 + 2 * h.u, p, rough: 0.4 });
        q.tag(s, at, bar - H / 2 - 32, { c: "key", p: late(a) });
      });
    },
    item(q, o, layer, e, i, I, t, a) {
      const g = o.g,
        /* 前面已经坐了几个，就排在第几个；有人半路走开，后面的跟着挪上来 */
        at = e.w.map((_, j) => this.slot(g, j, I.slice(0, i).reduce((a, b) => a + b.w[j] * b.on, 0))),
        pos = [0, 1].map(k => e.w.reduce((a, w, j) => a + w * at[j][k], 0)),
        j = e.w.indexOf(Math.max(...e.w)),
        h = e.e.k ? LE.hot(o, t, e.e.k) : { u: 0 },
        c = h.u > 0.5 ? h.c : g.segs[j].tint || "ink",
        f = clamp(a * 2.4 - 1 - (0.4 * i) / I.length) * e.on,
        d = [g.X(e.v), g.bar + 42];
      if (f <= 0) return;
      if (layer === "line") {
        q.line(Pen.drop([d[0], d[1] + 10], [pos[0], pos[1] - g.ch * 0.4]), { c: h.u > 0.5 ? h.c : "mute", w: e.e.k ? 2.6 + 2 * h.u : 1.4, a: e.e.k ? 0.7 : 0.3, p: f, rough: 0 });
        return disc(q, ...d, e.e.k ? 11 : 7, h.u > 0.5 ? q.col(h.c) : "ink", f, q.th.card, 2.5);
      }
      if (!e.e.k) return disc(q, ...pos, 9, q.col(c), f, "ink", 2.5);
      q.solid(Pen.rect(...pos, g.cw, g.ch - 9, 9), { fill: "card", c, w: 3.5 + 1.5 * h.u, p: f, shade: 3, seed: i + 9 });
      q.text(e.e.k, ...pos, { s: 28, c, p: clamp(f * 2 - 1) });
    },
    tell(o, t) {
      const { L, I } = this.now(o, t);
      return `一根轴：${o.g.x[0]}，切在 ${L.map(c => `${c.c.k} ${num(c.v)}`).join("、")}。${o.g.segs.map((s, j) => `${s.t}：${I.filter(e => e.w[j] > 0.5).map(e => e.e.k || num(e.v)).join("、") || "空"}`).join("；")}`;
    },
    check(o, say) {
      const s = o.spec,
        g = o.g,
        n = g.items.filter(e => e.k);
      proof(o, say, ["x", "cuts", "names", "items"], g.cuts.concat(n).map(e => e.k));
      kit.axisOk(s.x, say, "x");
      if (!g.cuts.length || g.cuts.length < keys(s.cuts).length) say("error", 'cuts 写切在哪儿：{ "及格线": 60 }，每个名字后面一个数');
      if (!Array.isArray(s.names) || s.names.length !== g.cuts.length + 1) say("error", `切了 ${g.cuts.length} 刀就有 ${g.cuts.length + 1} 段，names 要从左到右写 ${g.cuts.length + 1} 个名字，现在是 ${(s.names || []).length} 个`);
      for (const e of g.cuts.flatMap(c => o.tr[c.k].k.map(k => ({ k: c.k, v: k.to }))).concat(g.items)) if (e.v < g.x[1] || e.v > g.x[2]) say("error", `${e.k || "有一个数"} 在 ${num(e.v)}，超出了轴的范围 ${g.x[1]} 到 ${g.x[2]}`);
      if (g.cuts.length > 4) say("warn", `切了 ${g.cuts.length} 刀，格子太窄：四刀以内`);
      if (n.length > 12) say("warn", `名牌有 ${n.length} 个，挤不下：留要讲的，或者 items 只写一串数 [62, 75, 80]`);
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
