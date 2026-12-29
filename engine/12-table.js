/* Live Explainer v2 · 12 表格：grid 行列交叉 · truth 真值表 · join 两张表对上 · slices 一刀刀切
 * 四样都只收原始的数和字。合计、该有多少、真假、对出几行、最后剩多少，全在这里从原始数据算，剧本里不写结果。
 * 四样都先把整张画全：还没算到的地方，用铅笔留着位子。
 *
 * 旋钮没写初值的（sum、row、step、done 这些）：剧本里会去拧它，开头就是 0，等着拧；没人拧，一上来就是做完的样子 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, Pen, part, kit } = LE;
  const V = (o, n, t) => o.tr[n].at(t);

  /* ═════ 四样共用的零件 ═════ */
  const isNum = v => typeof v === "number" && isFinite(v),
    ramp = (a, b, u) => ease.io(clamp((u - a) / (b - a))), // 一个动作占整条旋钮的哪一截
    /* 写成 "30" 的也当数；空着的一律是 "" */
    cell = v => (v == null || v === "" ? "" : isNum(v) ? v : /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? +v : String(v)),
    dec = L => Math.min(2, Math.max(0, ...L.filter(isNum).map(v => (String(+v.toFixed(4)).split(".")[1] || "").length))),
    num = (v, d = 0, plus) => {
      if (!isFinite(v)) return "—";
      const s = Math.abs(v).toFixed(d).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
      return (+s ? (v < 0 ? "−" : plus ? "+" : "") : "") + s;
    },
    pct = v => (isFinite(v) ? kit.pct(v) : "—"),
    /* 一堆字要用同一个字号，最多能写多大 */
    fit = (L, w, h, max) => Math.max(12, Math.min(max, h / 1.3, ...L.map(s => w / (LE.measure(String(s), 1) || 1)))),
    wide = (L, s) => Math.max(0, ...L.map(x => LE.measure(String(x), s))),
    oddWords = (say, L) => {
      for (const n of new Set(L.map(String)))
        if (/[\s.,，、+>]/.test(n)) say("error", `名字“${n}”里有点号、空格或逗号，动作里就点不到它：换个写法，像“${n.replace(/[\s.,，、+>]+/g, "")}”`);
    },
    /* 斜着排的细线：折起来的、切走的、没算进去的，都垫这个 */
    hatch = (q, x, y, w, h, { c = "mute", gap = 16, a = 0.5, lw = 2 } = {}) => {
      if (w < 2 || h < 2 || a <= 0) return;
      for (let s = gap / 2; s < w + h; s += gap)
        q.line([[x + Math.min(s, w), y + Math.max(0, s - w)], [x + Math.max(0, s - h), y + Math.min(s, h)]], { c, w: lw, a, rough: 0 });
    },
    /* 换字：旧的先淡，新的再出来 */
    swap = (q, A, B, u, x, y, o) => {
      if (A === B || u >= 1) return q.text(B, x, y, o);
      q.text(u < 0.5 ? A : B, x, y, Object.assign({}, o, { a: (o.a == null ? 1 : o.a) * Math.abs(1 - 2 * u) }));
    },
    box = (x0, y0, x1, y1) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }),
    frame = (q, b, hot, { w = 6, r = 12, pad = 2 } = {}) =>
      hot.u > 0.01 && q.line(Pen.rect(b.x, b.y, b.w + pad * 2, b.h + pad * 2, r), { c: hot.c, w, close: true, a: hot.u, rough: 0.7 }),
    /* 一道直线，中间补一个点，手抖得才匀 */
    seg = (q, x0, y0, x1, y1, o) => q.line([[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]], Object.assign({ rough: 0.4 }, o)),
    /* 一张表的纸和格线。X、Y 是所有竖线、横线的位置，头尾是边；ix、iy 是要画粗的那几根 */
    ruled = (q, X, Y, a, { seed = 3, ix = [], iy = [1] } = {}) => {
      const b = box(X[0], Y[0], X[X.length - 1], Y[Y.length - 1]),
        p = clamp(a * 2 - 0.7),
        look = k => ({ c: k ? "ink" : "lead", w: k ? 3.4 : 1.8, p, a: k ? 1 : 0.7 });
      q.solid(Pen.rect(b.x, b.y, b.w, b.h, 14), { fill: "card", p: a, w: 4.5, seed });
      X.slice(1, -1).forEach((x, i) => seg(q, x, Y[0] + 6, x, Y[Y.length - 1] - 6, look(ix.includes(i + 1))));
      Y.slice(1, -1).forEach((y, i) => seg(q, X[0] + 6, y, X[X.length - 1] - 6, y, look(iy.includes(i + 1))));
    },
    arr = x => (Array.isArray(x) ? x : []),
    steps = (x, L) => L.reduce((o, w) => o.concat(o[o.length - 1] + w), [x]),
    dash = (q, b, a, r = 12) => a > 0 && q.line(Pen.rect(b.x, b.y, b.w, b.h, r), { c: "lead", w: 2.6, close: true, a, dash: [12, 11], rough: 0.5 }),
    /* 有没有旋钮带着它 */
    driven = (film, o, p) => film.order.some(k => (k.drives || []).some(d => d.o === o && d.prop === p)),
    used = (film, o, p) => o.tr[p].k.length > 1 || driven(film, o, p),
    wait = (film, o, ...props) => {
      for (const p of props) {
        const tr = o.tr[p];
        if (isNum(o.spec[p]) || tr.k.length < 2 || tr.k[0].to === 0 || tr.k[1].to === 0 || driven(film, o, p)) continue;
        const rest = tr.k.splice(1);
        tr.k[0].from = tr.k[0].to = 0;
        for (const s of rest) tr.put(s.a, s.b - s.a, s.to, s.e);
      }
    },
    start = (v, full) => (v == null || v === true || side(v) ? full : +v || 0),
    /* 合计只要一个方向：rows 只算每一行的，cols 只算每一列的 */
    side = v => ({ rows: "r", row: "r", 行: "r", cols: "c", col: "c", 列: "c" })[v] || "";

  /* ═════ 一、grid：行列交叉的表 ═════
   * 旋钮 sum 合计汇出来 · cells 0 盖着中间、1 逐格掀开 · 华东.线上 改一格 · 华东.on / 线上.on 折起来、打开
   *      share 变成占比（row 一行算 100%，col 一列，all 整张，none 变回来）· expect 要是没关系该是多少 · heat 底色深浅
   * 折起来的不算进合计：“挑着看就变了样”靠的就是它。盖着的照算，只是看不见
   * 格子写成一对数 [行方得的, 列方得的]，就是博弈的收益表。旋钮 best：各自在对方每种选择下挑最好的，圈住；两个圈落在同一格，谁都不想单方面改 */
  const rowsOf = s =>
      (Array.isArray(s.rows)
        ? s.rows.map((r, i) => (Array.isArray(r) && typeof r[0] === "string" ? [r[0], r.slice(1)] : [`第${i + 1}行`, r]))
        : Object.entries(s.rows || {})
      ).map(([k, v]) => [String(k), [].concat(v)]),
    colsOf = s => arr(s.cols).map(String),
    twoOf = s => (s.pair || rowsOf(s).some(r => r[1].some(Array.isArray)) ? (Array.isArray(s.pair) && s.pair.length === 2 ? s.pair.map(String) : ["行方", "列方"]) : null),
    /* 每一行自己算出来的一列，像 成交率 = 成交 / 客流。底下那一行拿合计去算，不是把几个率加起来、也不是取平均 */
    ratesOf = s =>
      twoOf(s) || !s.rate || typeof s.rate !== "object" ? [] : Object.entries(s.rate).map(([k, src]) => {
        const o = { k: String(k), src: String(src), f: () => NaN },
          C = colsOf(s),
          code = C.map((c, j) => [c, j]).sort((a, b) => b[0].length - a[0].length).reduce((t, [c, j]) => (c ? t.split(c).join(` c${j}_ `) : t), o.src),
          odd = code.match(/[\u4e00-\u9fff]+/);
        if (odd) o.bad = `里的“${odd[0]}”不是列名，有的列是 ${C.join("、")}`;
        else
          try {
            o.f = LE.parseExpr(code);
          } catch (e) {
            o.bad = `算不出来：写成 "成交 / 客流" 这样，只用列名、数和 + - * / ( )`;
          }
        return o;
      }),
    rate = (f, C, v) => f.f(Object.fromEntries(C.map((c, j) => [`c${j}_`, isNum(v[j]) ? v[j] : NaN]))),
    MODE = { row: "row", col: "col", all: "all", 行: "row", 列: "col", 全: "all" },
    mode = v => MODE[v] || "",
    /* 卡方的尾巴有多大：真没关系的话，碰巧能差到这么多的机会。k 是自由度 */
    chiTail = (x, k) => {
      if (!(x > 0) || k < 1) return 1;
      const h = x / 2;
      let p, c;
      if (k % 2) {
        const z = Math.sqrt(h),
          u = 1 / (1 + 0.3275911 * z);
        p = u * (0.254829592 + u * (-0.284496736 + u * (1.421413741 + u * (-1.453152027 + u * 1.061405429)))) * Math.exp(-h);
        c = Math.sqrt((2 * x) / Math.PI) * Math.exp(-h);
        for (let j = 3; j <= k; j += 2) (p += c), (c *= x / j);
      } else {
        p = c = Math.exp(-h);
        for (let j = 4; j <= k; j += 2) (c *= x / (j - 2)), (p += c);
      }
      return clamp(p);
    };

  part("grid", {
    glow: true,
    z: 1,
    grow: 1.1,
    inline: { w: 700, h: 500 },
    pace: { sum: 3.4, share: 1.2, expect: 2.4, on: 0.9, cells: 1.6, best: 4 },
    make(s) {
      const C = colsOf(s).length ? colsOf(s) : ["？"],
        R = rowsOf(s).length ? rowsOf(s) : [["？", []]],
        two = twoOf(s),
        F = ratesOf(s),
        W = s.w || 1180,
        H = s.h || 640,
        more = !two && (s.sum != null || s.expect != null), // 要不要给合计留位子
        X = !two && s.expect != null,
        only = X ? "" : F.length ? "c" : side(s.sum), // “该是多少”要用到两边的合计，少不了哪一边
        sr = more && only !== "c",
        sc = more && only !== "r",
        big = X || !F.length ? [] : F.flatMap(f => R.map(r => Math.abs(rate(f, C, C.map((_, j) => cell(r[1][j]))))).filter(isFinite)),
        th = s.t ? 60 : 0,
        fh = X ? 92 : two ? 74 : 0,
        hh = two ? 74 : 58,
        gx = sr || F.length ? 14 : 0,
        gy = sc ? 14 : 0,
        names = R.map(r => r[0]),
        rw = Math.max(two ? 150 : 0, Math.min(wide(names.concat(more ? "合计" : [], s.unit ? `单位：${s.unit}` : []), 30) + 34, W * 0.32)),
        n = C.length + (sr ? 1 : 0) + F.length,
        m = R.length + (sc ? 1 : 0),
        cw = clamp((W - rw - gx) / n, 40, two ? 300 : 250),
        ch = clamp((H - th - fh - hh - gy) / m, 34, two ? 170 : X ? 132 : 112),
        vals = R.map(r => C.map((_, j) => (two ? [0, 1].map(k => +[].concat(r[1][j])[k] || 0) : cell(r[1][j])))),
        flat = vals.flat(two ? 2 : 1),
        neg = flat.some(v => v < 0),
        d = dec(flat),
        tot = flat.filter(isNum).reduce((a, v) => a + Math.abs(v), 0),
        body = flat.map(v => (isNum(v) ? num(-Math.abs(v), d) : v)).concat(more ? num(neg ? -tot : tot, d) : []),
        fs = fit(body, two ? cw * 0.3 : cw - 22, ch * (X || two ? 0.46 : 0.72), 44),
        hs = Math.min(fit(C.concat(F.map(f => f.k)), cw - 12, hh, 32), fit(names, rw - 20, ch, 32)),
        props = {
          sum: start(s.sum, 1),
          cells: start(s.cells, 1),
          share: mode(s.share),
          expect: X ? start(s.expect, 1) : 0,
          heat: s.heat === false ? 0 : isNum(s.heat) ? s.heat : 1,
          best: two ? start(s.best, 1) : 0,
        };
      if (s.t) props.t = s.t;
      for (const c of C.concat(F.map(f => f.k))) props[c + ".on"] = 1;
      R.forEach(([r], i) => {
        props[r + ".on"] = 1;
        C.forEach((c, j) => {
          if (two) two.forEach((w, k) => (props[`${r}.${c}.${w}`] = vals[i][j][k]));
          else props[`${r}.${c}`] = vals[i][j];
          props[`${r}.${c}.on`] = 1;
        });
      });
      return {
        w: rw + n * cw + gx,
        h: th + hh + m * ch + gy + fh,
        fs: Math.min(fs, hs, X || s.unit ? 24 : 99),
        C, R: names, two, more, sr, sc, X, th, fh, hh, gx, gy, rw, cw, ch, num: fs, hs, props, F,
        asPct: big.length > 0 && Math.max(...big) <= 1.5 && F.every(f => f.src.includes("/")), // 几成的写成百分数，“每单多少钱”那种照写
        keep: ["sum", "cells", "share", "expect", "heat", "best", "t"],
        /* 行和列、合计和列，倒过来写也认：成交.郊区店、合计.成交 */
        alias: Object.fromEntries([...names, ...C].map(k => ["合计." + k, k + ".合计"]).concat(names.flatMap(r => [...C, ...F.map(f => f.k)].map(c => [`${c}.${r}`, `${r}.${c}`])))),
      };
    },
    prepare(o, film) {
      wait(film, o, "sum", "expect", "cells", "best");
      const L = [];
      for (const r of o.g.R) for (const c of o.g.C) for (const w of o.g.two || [""]) for (const k of o.tr[`${r}.${c}${w && "." + w}`].k) if (isNum(k.to)) L.push(k.to);
      return { d: dec(L), neg: L.some(v => v < 0), max: Math.max(1e-9, ...L.map(Math.abs)) };
    },
    /* 此刻每一行、每一列站在哪：折起来的只剩一条细缝 */
    at(o, t) {
      const g = o.g,
        x = [-g.w / 2 + g.rw],
        y = [-g.h / 2 + g.th + g.hh],
        put = (P, k, full, slim) => P.push(P[P.length - 1] + lerp(Math.min(slim, full), full, V(o, k + ".on", t)));
      g.C.forEach(c => put(x, c, g.cw, 26));
      g.R.forEach(r => put(y, r, g.ch, 38));
      const X = x[x.length - 1],
        Y = y[y.length - 1];
      return { x, y, X, Y, sx: X + g.gx, sy: Y + g.gy, x0: x[0] - g.rw, y0: y[0] - g.hh };
    },
    /* 从此刻的格子算出来的一切。正的、负的分开记，才看得出抵掉了多少 */
    sums(o, t) {
      const g = o.g,
        on = k => V(o, k + ".on", t),
        co = g.C.map(on),
        R = g.R.map(() => [0, 0]),
        C = g.C.map(() => [0, 0]),
        T = [0, 0],
        v = g.R.map((r, i) => {
          const ro = on(r);
          return g.C.map((c, j) => {
            const raw = V(o, `${r}.${c}`, t),
              k = isNum(raw) ? raw * ro * co[j] * on(`${r}.${c}`) : 0,
              w = k < 0 ? 1 : 0;
            R[i][w] += k;
            C[j][w] += k;
            T[w] += k;
            return { raw, k };
          });
        });
      return { v, R, C, T, r: R.map(p => p[0] + p[1]), c: C.map(p => p[0] + p[1]), t: T[0] + T[1] };
    },
    /* “表.我降价.他降价 3 3”：一对数一起改 */
    split(o, p, v) {
      const g = o.g,
        n = String(v).trim().split(/[\s,，]+/).map(Number);
      return g.two && n.length === 2 && n.every(isNum) && o.tr[`${p}.${g.two[0]}`] ? g.two.map((w, k) => [`${p}.${w}`, n[k]]) : null;
    },
    /* 双方各自的最优应对：行方在每一列里挑，列方在每一行里挑。一样好的都算 */
    game(o, t) {
      const { R, C, two } = o.g,
        v = R.map(r => C.map(c => two.map(w => V(o, `${r}.${c}.${w}`, t)))),
        top = (k, L) => Math.max(...L.map(x => x[k])) - 1e-9,
        ok = v.map((L, i) => L.map((x, j) => [x[0] >= top(0, v.map(M => M[j])), x[1] >= top(1, L)])),
        eq = ok.flatMap((L, i) => L.map((x, j) => x[0] && x[1] && [i, j])).filter(Boolean),
        name = ([i, j]) => `${R[i]} × ${C[j]}`;
      return { v, ok, eq, say: !eq.length ? "没有这样的格子：不管停在哪，总有一方想改" : eq.length === 1 ? `谁都不想单方面改的：${name(eq[0])}` : `有 ${eq.length} 格，谁都不想单方面改：${eq.map(name).join("，")}` };
    },
    /* 算占比时拿谁当 100%。i 或 j 是 -1，说的是合计那一条 */
    base: (S, m, i, j) => (m === "row" ? (i < 0 ? S.t : S.r[i]) : m === "col" ? (j < 0 ? S.t : S.c[j]) : S.t),
    chi(o, S, t) {
      const g = o.g,
        open = k => V(o, k + ".on", t) > 0.5;
      let x = 0,
        low = 1e9;
      S.v.forEach((L, i) =>
        L.forEach((q, j) => {
          const e = (S.r[i] * S.c[j]) / S.t;
          if (e > 0) x += ((q.k - e) * (q.k - e)) / e;
          if (open(g.R[i]) && open(g.C[j])) low = Math.min(low, e);
        }),
      );
      const k = (g.R.filter(open).length - 1) * (g.C.filter(open).length - 1);
      return { x, k, low, p: chiTail(x, k) };
    },
    hears(s) {
      const R = rowsOf(s).map(r => r[0]),
        C = colsOf(s),
        L = [...R, ...C].map(k => [k, k]),
        both = (a, b, k) => L.push([a + b, k], [`${a}的${b}`, k], [`${a}里${b}`, k]);
      for (const r of R)
        for (const c of C) {
          both(r, c, `${r}.${c}`);
          both(c, r, `${r}.${c}`);
        }
      for (const f of ratesOf(s)) {
        L.push([f.k, f.k]);
        for (const r of R) both(r, f.k, `${r}.${f.k}`);
      }
      if (s.sum != null || s.expect != null) {
        const only = s.expect != null ? "" : ratesOf(s).length ? "c" : side(s.sum);
        for (const k of [...(only === "c" ? [] : R), ...(only === "r" ? [] : C)]) both(k, "合计", k + ".合计");
        L.push(["合计", "合计"]);
        for (const f of ratesOf(s)) both("合计", f.k, "合计." + f.k);
        if (!only) L.push(["总计", "总计"], ["总数", "总计"]);
      }
      if (s.expect != null) L.push(["卡方", "卡方"]);
      if (twoOf(s)) L.push(["平衡", "平衡"], ["均衡", "平衡"]);
      return L;
    },
    toggles: o => (o.g.more ? { 合计: "sum" } : {}), // 说到合计才加起来：show 表.合计
    spots: o => [...o.g.R, ...o.g.C, ...o.g.F.map(f => f.k)].concat(o.g.more ? ["合计", (o.g.sr ? o.g.R : o.g.C)[0] + ".合计"].concat(o.g.sr && o.g.sc ? "总计" : []) : [], o.g.X ? "卡方" : [], o.g.two ? "平衡" : []),
    lights: (o, p) => (p === "sum" ? (o.g.more ? "合计" : null) : p === "expect" ? (o.g.X ? "卡方" : null) : ["share", "heat", "t", "cells", "best"].includes(p) ? null : undefined),
    box(o, key, t) {
      const g = o.g,
        P = this.at(o, t),
        i = g.R.indexOf(key),
        j = g.C.indexOf(key);
      if (i >= 0) return box(P.x0, P.y[i], P.X, P.y[i + 1]);
      if (j >= 0) return box(P.x[j], P.y0, P.x[j + 1], P.Y);
      for (let k = 0; k < g.F.length; k++) {
        const n = g.F[k].k,
          x = P.sx + k * g.cw,
          i = key === n ? -2 : key === "合计." + n && g.sc ? -1 : g.R.findIndex(r => key === `${r}.${n}`);
        if (i !== -1 || key === "合计." + n) return i === -2 ? box(x, P.y0, x + g.cw, P.Y) : i === -1 ? (g.sc ? box(x, P.sy, x + g.cw, P.sy + g.ch) : null) : box(x, P.y[i], x + g.cw, P.y[i + 1]);
      }
      if (g.two && key === "平衡") {
        const [e] = this.game(o, t).eq;
        return e ? box(P.x[e[1]], P.y[e[0]], P.x[e[1] + 1], P.y[e[0] + 1]) : box(-g.w / 2, g.h / 2 - g.fh, g.w / 2, g.h / 2);
      }
      if (g.X && key === "卡方") return box(-g.w / 2, g.h / 2 - g.fh, g.w / 2, g.h / 2);
      if (g.more) {
        if (key === "合计") return !g.sc ? box(P.sx, P.y0, P.sx + g.cw, P.Y) : !g.sr ? box(P.x0, P.sy, P.X, P.sy + g.ch) : box(P.x0, P.y0, P.sx + g.cw, P.sy + g.ch);
        if (key === "总计") return !(g.sr && g.sc) ? null : box(P.sx, P.sy, P.sx + g.cw, P.sy + g.ch);
        if (key.endsWith(".合计")) {
          const k = key.slice(0, -3),
            r = g.R.indexOf(k),
            c = g.C.indexOf(k);
          if (r >= 0 && g.sr) return box(P.sx, P.y[r], P.sx + g.cw, P.y[r + 1]);
          if (c >= 0 && g.sc) return box(P.x[c], P.sy, P.x[c + 1], P.sy + g.ch);
        }
      }
      for (let r = 0; r < g.R.length; r++)
        for (let c = 0; c < g.C.length; c++) if (key === `${g.R[r]}.${g.C[c]}`) return box(P.x[c], P.y[r], P.x[c + 1], P.y[r + 1]);
      return null;
    },
    draw(q, o, t, a) {
      const g = o.g,
        [nR, nC] = [g.R.length, g.C.length],
        P = this.at(o, t),
        S = g.two ? { v: g.R.map(() => g.C.map(() => ({ raw: "" }))) } : this.sums(o, t),
        { d, neg, max } = o.sim,
        sum = g.more ? V(o, "sum", t) : 0,
        X = g.X ? V(o, "expect", t) : 0,
        open = V(o, "cells", t),
        sh = o.tr.share.mix(t),
        [mA, mB] = [mode(sh.from), mode(sh.to)],
        su = mA === mB ? 1 : ease.io(sh.u),
        heat = V(o, "heat", t),
        on = k => V(o, k + ".on", t),
        hot = k => LE.hot(o, t, k),
        hR = g.R.map(hot),
        hC = g.C.map(hot),
        turn = (i, j) => (i + j) / (nR + nC), // 从左上往右下，一格接一格
        soft = clamp(a * 2 - 0.9),
        say = (m, k, i, j) => (m ? pct(k / this.base(S, m, i, j)) : num(k, d, neg));
      kit.title(q, o, 0, -g.h / 2 + 24, t, a);

      ruled(q, [P.x0, ...P.x], [P.y0, ...P.y], a, { ix: [1] });
      const each = f =>
        g.R.forEach((r, i) =>
          g.C.forEach((c, j) => {
            const b = box(P.x[j], P.y[i], P.x[j + 1], P.y[i + 1]),
              vis = on(r) * on(c);
            b.w -= 6;
            b.h -= 6;
            if (vis > 0.01) f(b, S.v[i][j], vis, clamp(open * 1.8 - 0.8 * turn(i, j)), i, j, `${r}.${c}`);
          }),
        );
      /* 底色：正绿负红，越大越深；算占比时换成“填满几成”；看“该是多少”时换成比该有的多还是少 */
      each((b, v, vis, up, i, j, key) => {
        const k0 = vis * up * on(key) * clamp(a * 2.4 - 1 - 0.3 * turn(i, j));
        if (!isNum(v.raw) || k0 <= 0) return;
        const flat = heat * (1 - X) * (1 - lerp(mA ? 1 : 0, mB ? 1 : 0, su)),
          pts = Pen.rect(b.x, b.y, b.w, b.h, 7);
        if (v.raw) q.fill(pts, { c: neg ? (v.raw < 0 ? "bad" : "ok") : "flow", a: k0 * flat * (0.06 + (0.34 * Math.abs(v.raw)) / max) });
        for (const [m, k] of [[mA, 1 - su], [mB, su]]) {
          const f = clamp(v.k / (this.base(S, m, i, j) || 1e9)) * k;
          if (!m || f <= 0) continue;
          const r = m === "col" ? Pen.rect(b.x, b.y + (b.h * (1 - f)) / 2, b.w, b.h * f, 4) : Pen.rect(b.x - (b.w * (1 - f)) / 2, b.y, b.w * f, b.h, 4);
          q.fill(r, { c: "flow", a: 0.26 * k0 * (1 - X) });
        }
        if (X > 0 && S.t) {
          const e = (S.r[i] * S.c[j]) / S.t;
          q.fill(pts, { c: v.k < e ? "bad" : "ok", a: X * k0 * 0.45 * clamp(Math.abs(v.k - e) / (e || 1)) });
        }
      });

      /* 行名、列名。点到的垫一道荧光笔 */
      g.C.forEach((c, j) => {
        const w = P.x[j + 1] - P.x[j],
          x = P.x[j] + w / 2,
          y = P.y0 + g.hh / 2;
        kit.swash(q, x, y, w - 10, g.hh - 12, hC[j]);
        if (on(c) < 1) hatch(q, P.x[j] + 3, P.y0 + 5, w - 6, P.Y - P.y0 - 10, { a: 0.45 * (1 - on(c)) * a });
        q.text(c, x, y, { s: g.hs, c: g.two ? "flow" : "ink", a: on(c) * soft });
      });
      g.R.forEach((r, i) => {
        const h = P.y[i + 1] - P.y[i],
          y = P.y[i] + h / 2,
          k = on(r);
        kit.swash(q, P.x0 + g.rw / 2, y, g.rw - 12, h - 10, hR[i]);
        if (k < 1) hatch(q, P.x[0] + 4, P.y[i] + 4, P.X - P.x[0] - 8, h - 8, { a: 0.45 * (1 - k) * a });
        q.text(r, P.x0 + g.rw / 2, y, { s: lerp(Math.min(24, g.hs), g.hs, k), c: k < 0.5 ? "mute" : g.two ? "key" : "ink", p: clamp(a * 2.4 - 0.8 - i * 0.1) });
      });
      if (g.two) {
        const w = Math.min(28, g.rw * 0.2);
        seg(q, P.x0 + 8, P.y0 + 8, P.x[0] - 6, P.y[0] - 6, { c: "lead", w: 2, p: soft });
        q.text(g.two[0], P.x0 + g.rw * 0.27, P.y0 + g.hh * 0.72, { s: w, c: "key", a: soft });
        q.text(g.two[1], P.x0 + g.rw * 0.73, P.y0 + g.hh * 0.28, { s: w, c: "flow", a: soft });
      } else if (o.spec.unit) q.text(`单位：${o.spec.unit}`, P.x0 + g.rw / 2, P.y0 + g.hh / 2, { s: 24, c: "mute", wt: 600, a: soft });

      /* 每一格的数 */
      const roomy = g.ch >= 112;
      each((b, v, vis, up, i, j, key) => {
        const x = Math.min(hR[i].u, hC[j].u), // 行和列都说到了，交叉的那格最亮
          z = x > 0 ? { u: x, c: hR[i].c } : hot(key),
          k0 = vis * on(key) * up * clamp(a * 2.6 - 1.2 - 0.4 * turn(i, j));
        kit.swash(q, b.x, b.y, b.w, b.h, { u: z.u * vis, c: z.c }, 8);
        if (up < 1) this.lid(q, b, up, vis * a);
        frame(q, b, { u: z.u * vis, c: z.c }, { w: 7, r: 8, pad: 0 });
        if (g.two) this.duel(q, o, t, b, i, j, k0);
        if (v.raw === "" || k0 <= 0) return;
        const y = b.y - X * g.ch * (roomy ? 0.27 : 0.2),
          st = { s: g.num * (1 - 0.12 * X), a: k0, c: neg && v.raw < 0 ? "bad" : neg && v.raw > 0 ? "ok" : "ink", wt: 750 };
        if (!isNum(v.raw)) return q.text(v.raw, b.x, b.y, st);
        const word = m => (m ? say(m, v.k, i, j) : num(v.raw, d, neg));
        swap(q, word(mA), word(mB), su, b.x, y, st);
        if (!X || !S.t) return;
        const e = (S.r[i] * S.c[j]) / S.t,
          f = k => (mB ? pct(k / this.base(S, mB, i, j)) : num(k, Math.max(1, d))),
          u = clamp(X * 2.2 - 0.8 - 0.4 * turn(i, j));
        q.text(`该是 ${f(e)}`, b.x, b.y + g.ch * (roomy ? 0.03 : 0.22), { s: 24, c: "mute", p: u * k0, wt: 650 });
        if (roomy) q.text(`${v.k < e ? "少" : "多"} ${f(Math.abs(v.k - e))}`, b.x, b.y + g.ch * 0.3, { s: 26, c: v.k < e ? "bad" : "ok", p: clamp(u * 2 - 1) });
      });
      const both = Math.max(...hR.map(h => h.u)) > 0 && Math.max(...hC.map(h => h.u)) > 0 ? { w: 3 } : {};
      g.R.forEach((r, i) => frame(q, box(P.x0, P.y[i], P.X, P.y[i + 1]), hR[i], both));
      g.C.forEach((c, j) => frame(q, box(P.x[j], P.y0, P.x[j + 1], P.Y), hC[j], both));
      if (g.two) {
        const p = clamp(V(o, "best", t) * 8 - 7),
          s = this.game(o, t),
          z = fit([s.say], g.w - 80, 48, 32);
        q.tag(s.say, 0, g.h / 2 - 30, { s: z, c: s.eq.length ? "ink" : "bad", p });
      }
      if (g.F.length) this.rates(q, o, t, a, { P, S, sum, open, hot, on, hR });
      if (g.more) this.total(q, o, t, a, { P, S, sum, mA, mB, su, d, neg, hot, say, on });
      if (X > 0) {
        const k = this.chi(o, S, t),
          y = g.h / 2 - g.fh + 26,
          B = `每格 差×差÷该是，加起来：卡方 ${num(k.x, 1)}。要是真没关系，碰巧差成这样的机会 ${k.p < 1e-4 ? "不到万分之一" : pct(k.p)}`,
          s = fit([B], g.w, 40, 28);
        q.text("该是多少 ＝ 行合计 × 列合计 ÷ 总计", 0, y, { s: 24, c: "mute", p: clamp(X * 2.5) });
        kit.swash(q, 0, y + 42, LE.measure(B, s) + 20, 42, hot("卡方"));
        q.text(B, 0, y + 42, { s, p: clamp(X * 3 - 2) });
      }
    },
    /* 右边那几列：每一行拿自己的数算，最底下拿合计算 */
    rated: (g, v) => (!isFinite(v) ? "—" : g.asPct ? +(v * 100).toFixed(1) + "%" : num(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)),
    rates(q, o, t, a, { P, S, sum, open, hot, on, hR }) {
      const g = o.g,
        { cw, ch } = g;
      g.F.forEach((f, k) => {
        const x0 = P.sx + k * cw,
          b = box(x0 + (k ? 3 : 0), P.y0, x0 + cw - 3, P.Y),
          u = on(f.k),
          h = hot(f.k),
          p = clamp(a * 2 - 0.6) * u;
        dash(q, b, (1 - u) * a * 0.9);
        if (u <= 0) return;
        q.solid(Pen.rect(b.x, b.y, b.w, b.h, 12), { fill: "card", p: Math.min(a, u), w: 4, seed: 11 + k });
        kit.swash(q, b.x, P.y0 + g.hh / 2, b.w - 10, g.hh - 12, h);
        q.text(f.k, b.x, P.y0 + g.hh / 2, { s: g.hs, a: p });
        seg(q, b.x - b.w / 2 + 6, P.y[0], b.x + b.w / 2 - 6, P.y[0], { c: "ink", w: 3.4, a: p });
        const put = (y, hh, v, key, vis, extra) => {
          const m = hot(key),
            z = m.u > 0 ? m : extra && h.u > 0 && extra.u > 0 ? extra : { u: 0 };
          kit.swash(q, b.x, y, b.w - 8, hh - 8, z.u ? { u: z.u * vis, c: z.c } : z, 8);
          q.text(this.rated(g, v), b.x, y, { s: g.num, wt: 800, a: vis });
          if (z.u) frame(q, { x: b.x, y, w: b.w - 6, h: hh - 6 }, { u: z.u * vis, c: z.c }, { w: 6, r: 8, pad: 0 });
        };
        g.R.forEach((r, i) => put((P.y[i] + P.y[i + 1]) / 2, P.y[i + 1] - P.y[i], rate(f, g.C, S.v[i].map(v => v.raw)), `${r}.${f.k}`, p * on(r) * ramp(0.2, 1, open), hR[i]));
        frame(q, b, h);
        if (!g.sc) return;
        const e = box(b.x - b.w / 2, P.sy, b.x + b.w / 2, P.sy + ch),
          up = ramp(0.8, 1, sum);
        dash(q, e, (1 - up) * a * 0.9 * u);
        if (up > 0) {
          q.solid(Pen.rect(e.x, e.y, e.w, e.h, 12), { fill: "card", p: Math.min(a, up), w: 4, seed: 15 + k });
          put(e.y, ch, rate(f, g.C, S.c), "合计." + f.k, up * u);
        }
      });
    },
    /* 一格里两个数：左下是行方得的，右上是列方得的。先一列列替行方挑，再一行行替列方挑 */
    duel(q, o, t, b, i, j, a) {
      if (a <= 0) return;
      const g = o.g,
        { v, ok, eq } = this.game(o, t),
        u = V(o, "best", t),
        won = eq.some(e => e[0] === i && e[1] === j) ? ramp(0.86, 1, u) : 0;
      if (won > 0) {
        kit.swash(q, b.x, b.y, b.w, b.h, { u: 0.9 * won, c: "ink" }, 8);
        q.line(Pen.rect(b.x, b.y, b.w - 2, b.h - 2, 10), { c: "ink", w: 8, close: true, p: won, seed: 4 });
      }
      [["key", -1, j / g.C.length, 1 / g.C.length], ["flow", 1, 1 + i / g.R.length, 1 / g.R.length]].forEach(([c, d, from, len], k) => {
        const x = b.x + d * b.w * 0.24,
          y = b.y - d * b.h * 0.2,
          turn = u * 2.36 - from, // 轮到这一列（这一行）了没有
          look = clamp(turn / len / 0.35) * (1 - ramp(0.85, 1, turn / len)),
          s = num(v[i][j][k], o.sim.d);
        if (look > 0 && turn < len) q.fill(Pen.oval(x, y, g.num * 0.95), { c: q.col(c, "soft"), a: look * a });
        q.text(s, x, y, { s: g.num, c, wt: 800, a });
        if (ok[i][j][k]) q.line(Pen.oval(x, y, Math.max(LE.measure(s, g.num) / 2 + 14, g.num * 0.82), g.num * 0.78, -2, 1.06), { c, w: 6, p: ramp(0.45, 0.95, turn / len), seed: i * 3 + j + k });
      });
    },
    /* 盖子：从下往上掀。盖着时看得出底下有一格 */
    lid(q, b, up, a) {
      const h = b.h * (1 - ease.io(up)),
        c = { x: b.x, y: b.y - (b.h - h) / 2 };
      if (h < 3) return;
      kit.swash(q, c.x, c.y, b.w, h, { u: a, c: "mute" }, 8);
      hatch(q, c.x - b.w / 2 + 4, c.y - h / 2 + 4, b.w - 8, h - 8, { a: 0.28 * a, gap: 20 });
      q.line(Pen.rect(c.x, c.y, b.w, h, 8), { c: "lead", w: 2.6, close: true, a, rough: 0.5 });
    },
    /* 合计：一张小牌子顺着这一行走，走过一格就把那格加进来，走到头，停下的数就是合计。
     * 有正有负时，底下两条细线分开记：绿的加进来多少，红的抵掉多少 */
    total(q, o, t, a, { P, S, sum, mA, mB, su, d, neg, hot, say, on }) {
      const g = o.g,
        { cw, ch, sr, sc } = g,
        both = sr && sc,
        [nR, nC] = [g.R.length, g.C.length],
        all = hot("合计"),
        col = box(P.sx, P.y0, P.sx + cw, P.Y),
        row = box(P.x0, P.sy, P.X, P.sy + ch),
        end = box(P.sx, P.sy, P.sx + cw, P.sy + ch),
        uR = i => (both ? ramp(0.02 + (0.12 * i) / nR, 0.36 + (0.12 * i) / nR, sum) : ramp(0.04 + (0.3 * i) / nR, 0.66 + (0.3 * i) / nR, sum)),
        uC = j => (both ? ramp(0.42 + (0.12 * j) / nC, 0.74 + (0.12 * j) / nC, sum) : ramp(0.04 + (0.3 * j) / nC, 0.66 + (0.3 * j) / nC, sum)),
        uT = ramp(0.8, 1, sum),
        top = L => Math.max(1e-9, ...L.map(p => Math.max(p[0], -p[1])));
      [sr && [col, ramp(0, 0.3, sum), 5], sc && [row, both ? ramp(0.4, 0.7, sum) : ramp(0, 0.3, sum), 7], both && [end, ramp(0.76, 0.96, sum), 9]].filter(Boolean).forEach(([b, p, seed]) => {
        dash(q, b, (1 - p) * a * 0.9);
        if (p > 0) q.solid(Pen.rect(b.x, b.y, b.w, b.h, 12), { fill: "card", p: Math.min(a, p), w: 4, seed });
        if (b !== end) frame(q, b, all);
      });
      for (const [x, y, p] of [sr && [col.x, P.y0 + g.hh / 2, uR(0)], sc && [P.x0 + g.rw / 2, row.y, uC(0)]].filter(Boolean)) {
        kit.swash(q, x, y, LE.measure("合计", g.hs) + 24, g.hs * 1.5, all);
        q.text("合计", x, y, { s: g.hs, c: p > 0.4 ? "ink" : "lead", a: clamp(a * 2 - 0.9) });
      }
      const lanes = (b, pn, m, k) => {
        if (!neg || k <= 0 || b.h < 58) return;
        const x = b.x - b.w * 0.37,
          y = b.y + Math.min(b.h / 2 - 18, g.num * 0.62 + 2);
        [["ok", pn[0], 0], ["bad", -pn[1], 9]].forEach(([c, v, dy]) => {
          const l = (v / m) * b.w * 0.74;
          if (l > 0.5) seg(q, x, y + dy, x + l, y + dy, { c, w: 6, a: k, rough: 0 });
        });
      };
      /* 一趟：pts 是经过的几格的中心，最后一个是合计。dir 0 横着走，1 竖着走 */
      const trip = (vals, pts, u, dir, b, i, j, two, m, h, vis) => {
        if (u <= 0 || vis <= 0) return;
        const e = pts[pts.length - 1],
          s = lerp(pts[0][dir], e[dir], u),
          pn = [0, 0];
        vals.forEach((v, k) => (pn[v < 0 ? 1 : 0] += v * (u >= 1 ? 1 : clamp((s - pts[k][dir]) / (pts[k + 1][dir] - pts[k][dir] || 1) + 0.55))));
        const k = pn[0] + pn[1],
          rest = ramp(0.86, 1, u),
          up = neg && b.h >= 58 ? -7 : 0;
        kit.swash(q, b.x, b.y, b.w - 10, b.h - 10, h);
        if (rest < 1) q.tag(num(k, d, neg), dir ? e[0] : s, (dir ? s : e[1]) + up * rest, { s: Math.min(34, g.num), c: "key", p: Math.min(1, u * 8) * (1 - rest) });
        if (rest > 0) swap(q, say(mA, k, i, j), say(mB, k, i, j), su, b.x, b.y + up, { s: g.num, c: neg && Math.abs(k) > 1e-9 ? (k < 0 ? "bad" : "ok") : "ink", wt: 800, a: rest * vis });
        lanes(b, two, m, rest * vis);
        frame(q, b, h, { pad: -2 });
      };
      const cx = g.C.map((c, j) => (P.x[j] + P.x[j + 1]) / 2),
        cy = g.R.map((r, i) => (P.y[i] + P.y[i + 1]) / 2),
        T = top([S.T]);
      if (sr) g.R.forEach((r, i) => trip(S.v[i].map(v => v.k), [...cx, col.x].map(x => [x, cy[i]]), uR(i), 0, box(P.sx, P.y[i], P.sx + cw, P.y[i + 1]), i, -1, S.R[i], top(S.R), hot(r + ".合计"), on(r)));
      if (sc) g.C.forEach((c, j) => trip(S.v.map(L => L[j].k), [...cy, row.y].map(y => [cx[j], y]), uC(j), 1, box(P.x[j], P.sy, P.x[j + 1], P.sy + ch), -1, j, S.C[j], top(S.C), hot(c + ".合计"), on(c)));
      /* 最后一个数，横着加、竖着加都到这儿：两张牌子碰到一起 */
      if (both && uT < 1) trip(S.r, [...cy, end.y].map(y => [end.x, y]), Math.min(uT, 0.86), 1, end, -1, -1, S.T, T, { u: 0 }, 1);
      if (both) trip(S.c, [...cx, end.x].map(x => [x, end.y]), uT, 0, end, -1, -1, S.T, T, hot("总计"), 1);
      /* 改了一格：差的那点顺着行、顺着列，送到两头的合计里 */
      if (sum >= 1 && !mB)
        g.R.forEach((r, i) =>
          g.C.forEach((c, j) => {
            const m = o.tr[`${r}.${c}`].mix(t);
            if (m.u <= 0 || m.u >= 1 || !isNum(m.from) || !isNum(m.to) || m.from === m.to) return;
            const e = ease.io(m.u),
              z = { s: 26, c: "key", p: (1 - ramp(0.75, 1, m.u)) * clamp(m.u * 6) }; // 送到门口就收，不压着合计
            if (sr) q.tag(num(m.to - m.from, d, true), lerp(cx[j], P.X, e), cy[i] - ch * 0.3, z);
            if (sc) q.tag(num(m.to - m.from, d, true), cx[j] + cw * 0.28, lerp(cy[i], P.Y, e), z);
          }),
        );
    },
    reads(o, t) {
      const g = o.g;
      if (g.two) return {};
      const S = this.sums(o, t),
        k = g.X ? this.chi(o, S, t) : null;
      const own = Object.fromEntries(g.F.flatMap(f => g.R.map((r, i) => [`${r}.${f.k}`, rate(f, g.C, S.v[i].map(v => v.raw))]).concat([["合计." + f.k, rate(f, g.C, S.c)]])).filter(x => isFinite(x[1])));
      return Object.assign(own, { 总计: S.t }, Object.fromEntries(g.R.map((r, i) => [r + ".合计", S.r[i]]).concat(g.C.map((c, j) => [c + ".合计", S.c[j]]))), k ? { 卡方: k.x, P值: k.p } : null);
    },
    tell(o, t) {
      const g = o.g,
        S = g.two ? null : this.sums(o, t),
        d = o.sim.d,
        open = k => V(o, k + ".on", t) > 0.5,
        m = mode(V(o, "share", t));
      if (g.two) {
        const s = this.game(o, t);
        return `收益表，格子里前一个是${g.two[0]}得的，后一个是${g.two[1]}得的：${g.R.map((r, i) => g.C.map((c, j) => `${r}、${c} 得 ${s.v[i][j].map(x => num(x, d)).join(" 和 ")}`).join("；")).join("；")}${V(o, "best", t) > 0.9 ? "。" + s.say : ""}`;
      }
      const seen = V(o, "cells", t) > 0.5,
        one = (i, j) => (isNum(S.v[i][j].raw) ? (m ? pct(S.v[i][j].k / this.base(S, m, i, j)) : num(S.v[i][j].raw, d)) : S.v[i][j].raw || "空"),
        L = g.R.map((r, i) =>
          open(r)
            ? `${r}：${[...(seen ? g.C.map((c, j) => open(c) && `${c} ${one(i, j)}`) : ["格子盖着"]), ...g.F.map(f => open(f.k) && `${f.k} ${this.rated(g, rate(f, g.C, S.v[i].map(v => v.raw)))}`), g.sr && V(o, "sum", t) > 0.5 && `合计 ${num(S.r[i], d)}`].filter(Boolean).join("、")}`
            : `${r} 折起来了，没算`,
        );
      if (g.sc && V(o, "sum", t) > 0.9) L.push(`列合计 ${g.C.map((c, j) => `${c} ${num(S.c[j], d)}`).concat(g.F.map(f => `${f.k} ${this.rated(g, rate(f, g.C, S.c))}`)).join("、")}${g.sr ? `，总计 ${num(S.t, d)}` : ""}`);
      if (g.X && V(o, "expect", t) > 0.5) {
        const k = this.chi(o, S, t);
        L.push(`卡方 ${num(k.x, 2)}，自由度 ${k.k}，碰巧差成这样的机会 ${pct(k.p)}`);
      }
      return `表“${o.spec.t || o.id}”${m ? `（${{ row: "每行", col: "每列", all: "整张" }[m]}算 100%）` : ""}：${L.join("；")}`;
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g,
        C = colsOf(s),
        R = rowsOf(s),
        flat = g.two ? [] : R.flatMap(r => r[1].map(cell)),
        words = flat.filter(v => v !== "" && !isNum(v)),
        all = [...C, ...R.map(r => r[0]), ...g.F.map(f => f.k)],
        twin = all.find((n, i) => all.indexOf(n) !== i),
        ask = used(film, o, "expect") ? "expect" : "sum";
      if (!C.length || !R.length) return say("error", '要写列名和每一行的数：{ "is": "grid", "cols": ["线上", "线下"], "rows": { "华东": [30, -28], "华南": [-6, 5] } }');
      oddWords(say, all);
      for (const [r, v] of R) if (v.length !== C.length) say("error", `“${r}”这一行有 ${v.length} 个数，cols 有 ${C.length} 列：对齐，空着的写 null`);
      if (twin) say("error", `“${twin}”出现了两次：行名和列名都不能重，不然点名点不清`);
      if (g.two) {
        const bad = R.flatMap(([r, v]) => v.map((x, j) => (Array.isArray(x) && x.length === 2 && x.every(isNum) ? "" : `${r}.${C[j]}`))).find(Boolean);
        if (bad) say("error", `“${bad}”不是一对数：收益表每一格都写成 [${g.two[0]}得的, ${g.two[1]}得的]，像 [5, 5]`);
        if (!Array.isArray(s.pair) || s.pair.length !== 2 || s.pair[0] === s.pair[1]) say("error", '格子里是一对数，要写明是谁和谁：加上 "pair": ["我", "他"]，前一个是行这一方，后一个是列那一方');
        oddWords(say, g.two);
        for (const k of ["sum", "share", "expect", "heat"]) if (s[k] != null || used(film, o, k)) say("error", `一对数的格子没有 ${k}：两方得的不能加在一起。去掉它，要看结局用 best`);
        if (R.length > 4 || C.length > 4) say("warn", "收益表超过四行四列就看不过来，合成两三种选择");
        return;
      }
      if (used(film, o, "best")) say("error", 'best 是给一对数的收益表用的：格子写成 [2, 2]，再加上 "pair": ["我", "他"]');
      if (all.some(n => /^(合计|总计)$/.test(n))) say("error", '合计由引擎算，别自己写一行、写一列：删掉它，加上 "sum": true');
      if (!g[{ sum: "more", expect: "X" }[ask]] && used(film, o, ask)) say("error", `要让${ask === "expect" ? "“该是多少”" : "合计"}长出来，先在表里写上 "${ask}": true，把位子留好`);
      if (s.rate && !g.F.length) say("error", 'rate 写成 "rate": { "成交率": "成交 / 客流" }：左边是新一列的名字，右边用列名写算式');
      for (const f of g.F) if (f.bad) say("error", `rate 的“${f.k}”${f.bad}`);
      if (g.F.length && (g.X || o.tr.share.k.some(k => mode(k.to)))) say("error", "写了 rate 的表，几列单位不一样，expect 和 share 用不上：去掉一样");
      if (g.F.length && side(s.sum) === "r") say("error", 'rate 那几列已经在每一行的右边了：要总的那一行写 "sum": true，不要就别写 sum');
      if (typeof s.sum === "string" && !side(s.sum)) say("error", `sum 不认识“${s.sum}”：两边都要写 true，只要每一行的写 "rows"，只要每一列的写 "cols"`);
      if (g.more && words.length) say(words.length === flat.length ? "error" : "warn", `格子里写的是字（“${words[0]}”），加不进合计：写成光秃秃的数，单位放进 "unit"`);
      if (!g.more && o.tr.cells.k[0].to < 1) say("warn", '格子盖着，又没有合计，什么都看不到：加上 "sum": true');
      if ((g.X || o.tr.share.k.some(k => mode(k.to))) && flat.some(v => v < 0)) say("error", `有正有负，算${g.X ? "“该是多少”" : "占比"}没有意思：这两样只给“各有多少个”的表用`);
      for (const v of new Set([s.share, ...o.tr.share.k.map(k => k.to)])) if (v && !mode(v) && v !== "none") say("error", `share 不认识“${v}”：row 是一行算 100%，col 是一列，all 是整张，none 变回原来的数`);
      if (g.X && !flat.some(v => v < 0)) {
        const k = this.chi(o, this.sums(o, 1e9), 1e9);
        if (k.low < 5) say("warn", `有的格子“该是多少”只有 ${num(k.low, 1)}，不到 5，卡方不准：数再多一些，或者把小的几行并起来`);
      }
      if (R.length > 8 || C.length > 7) say("warn", `${R.length} 行 ${C.length} 列，看不过来：留最说明问题的几行，别的并成“其他”`);
    },
  });

  /* ═════ 二、truth：真值表 ═════
   * 旋钮 row 逐行扫到第几行 · keep 只留下前提全真的行，看结论站不站得住 · same 几列逐行对一遍，是不是一回事
   * 情况由引擎自己列全，真假自己算。认 ! & | -> <-> ( )，也认 ¬ ∧ ∨ → ↔ 和 非 且 或 */
  const SIGN = [
      ["=", "↔", /^(<->|<=>|<>|↔|当且仅当)/],
      [">", "→", /^(->|=>|>|→|推出)/],
      ["&", "∧", /^(&&?|∧|并且|而且|且)/],
      ["|", "∨", /^(\|\|?|∨|或者|或)/],
      ["!", "¬", /^(!|¬|~|并非|不是|非)/],
      ["(", "(", /^[(（]/],
      [")", ")", /^[)）]/],
    ],
    /* 一条式子 → { f: 真假从左到右排好 → 真假, t: 写在表头上的样子, key: 不管怎么写都一样的名字 } */
    logic = (src, vars) => {
      const s = String(src),
        L = [],
        names = vars.map((v, i) => [v, i]).sort((a, b) => b[0].length - a[0].length);
      for (let i = 0; i < s.length; ) {
        if (/\s/.test(s[i])) {
          i++;
          continue;
        }
        const rest = s.slice(i),
          v = names.find(([n]) => n && rest.startsWith(n) && !(/^\w+$/.test(n) && /\w/.test(rest[n.length] || ""))),
          k = !v && SIGN.find(x => x[2].test(rest));
        if (!v && !k) throw new Error(`“${rest.split(/[\s!&|()<\->]/)[0] || rest[0]}”不在 vars 里，也不是认得的记号`);
        const raw = v ? v[0] : rest.match(k[2])[0];
        L.push(v ? { v: v[1], t: v[0], key: v[0] } : { op: k[0], t: /[\u4e00-\u9fa5]/.test(raw) ? raw : k[1], key: k[0] === "=" ? "<>" : k[0] });
        i += raw.length;
      }
      let i = 0;
      const is = op => L[i] && L[i].op === op && ++i,
        level = (op, next, f, right) => () => {
          let a = next();
          while (is(op)) {
            const x = a,
              b = right ? level(op, next, f, right)() : next();
            a = e => f(x(e), b(e));
          }
          return a;
        },
        atom = () => {
          if (is("!")) {
            const a = atom();
            return e => !a(e);
          }
          if (is("(")) {
            const a = iff();
            if (!is(")")) throw new Error("括号没有配对");
            return a;
          }
          const q = L[i++];
          if (!q || q.v == null) throw new Error("少了一个变量，或者两个记号挨在一起");
          return e => e[q.v];
        },
        and = level("&", atom, (a, b) => a && b),
        or = level("|", and, (a, b) => a || b),
        imp = level(">", or, (a, b) => !a || b, true),
        iff = level("=", imp, (a, b) => a === b);
      const f = iff();
      if (i < L.length) throw new Error(`“${L[i].t}”多出来了，它前面少一个 -> 或 & 之类的记号`);
      return { f, t: L.map(x => (x.op && !"!()".includes(x.op) ? ` ${x.t} ` : x.t)).join(""), key: L.map(x => x.key).join("") };
    },
    beam = (o, t, same) => LE.hot(o, t, ...[...(o.lamps || new Map()).keys()].filter(k => k && same(k))),
    CN = "零一二三四五六七八九";

  part("truth", {
    glow: true,
    z: 1,
    grow: 1,
    tall: { w: 880, h: 720 },
    inline: { w: 700, h: 500 },
    pace: { row: 1.6, keep: 2.8, same: 1.8 },
    /* 每一列：变量、要算的式子、前提、结论。写了两遍的只画一列 */
    read(s) {
      const vars = arr(s.vars).map(String).slice(0, 4),
        K = vars.map((v, i) => ({ t: v, key: v, v: i, f: e => e[i] })),
        bad = [],
        add = (src, name) => {
          let q;
          try {
            q = logic(src, vars);
          } catch (e) {
            bad.push(`式子“${src}”看不懂：${e.message}。写成 "P -> Q"、"!P | Q" 这样，变量先列进 vars`);
            return null;
          }
          const old = K.find(k => k.key === q.key);
          if (old) return old;
          if (name) Object.assign(q, { sub: q.t, t: name });
          K.push(q);
          return q;
        },
        L = x => (x == null ? [] : Array.isArray(x) ? x.flatMap(v => (v && typeof v === "object" ? L(v) : [[v]])) : typeof x === "object" ? Object.entries(x).map(([n, v]) => [v, n]) : [[x]]);
      const cols = L(s.cols).map(x => add(...x)).filter(Boolean),
        given = L(s.given).map(x => add(...x)).filter(Boolean),
        so = L(s.so).map(x => add(...x))[0] || null;
      return { vars, K, cols: cols.filter(k => k.v == null), given, so, bad };
    },
    make(s) {
      const R = this.read(s),
        { vars, K, given, so } = R,
        n = vars.length || 1,
        N = 2 ** n,
        W = s.w || 1120,
        H = s.h || 620,
        th = s.t ? 60 : 0,
        bh = given.length || so ? 40 : 0,
        hh = K.some(k => k.sub) ? 84 : 60,
        fh = bh || R.cols.length > 1 ? 66 : 0,
        ch = clamp((H - th - bh - hh - fh) / N, 32, 78),
        no = 84, // 最左边的行号
        room = (W - no) / Math.max(1, K.length);
      const need = x => K.map(k => Math.max(110, wide([k.t], x) + 40, k.sub ? wide([k.sub], x * 0.76) + 30 : 0));
      let size = 34,
        ws = need(size);
      const sum = L => L.reduce((a, b) => a + b, 0);
      while (sum(ws) > W - no && size > 16) ws = need(--size);
      const more = Math.max(0, Math.min(200 * K.length, W - no) - sum(ws)) / K.length; // 有空就摊匀
      ws = ws.map(w => w + more);
      const x = [0];
      for (const w of ws) x.push(x[x.length - 1] + w);
      const w = no + sum(ws),
        vals = Array.from({ length: N }, (_, r) => {
          const e = Array.from({ length: n }, (_, i) => !((r >> (n - 1 - i)) & 1)); // 从“全真”排到“全假”
          return K.map(k => !!k.f(e));
        }),
        at = k => K.indexOf(k),
        live = given.length ? vals.map(v => given.findIndex(g => !v[at(g)])) : vals.map(() => -1), // 被第几个前提划掉；-1 是留下来
        stay = live.map((v, r) => (v < 0 ? r : -1)).filter(r => r >= 0),
        broke = so ? stay.filter(r => !vals[r][at(so)]) : [];
      const props = { row: start(s.row, N), keep: given.length ? start(s.keep, 1) : 0, same: s.same == null ? 0 : start(s.same, 1) };
      if (s.t) props.t = s.t;
      return Object.assign(R, { w, h: th + bh + hh + N * ch + fh, fs: Math.min(24, size, K.some(k => k.sub) ? size * 0.76 : 99), hs: size, N, th, bh, hh, fh, ch, no, x: x.map(v => v - w / 2 + no), vals, live, stay, broke, props, keep: ["row", "keep", "same", "t"] });
    },
    prepare(o, film) {
      wait(film, o, "row", "keep");
    },
    row: k => {
      const m = String(k).match(/^第?([\d零一二三四五六七八九十]+)行$/);
      return m ? (/\d/.test(m[1]) ? +m[1] : m[1] === "十" ? 10 : CN.indexOf(m[1])) - 1 : -1;
    },
    /* 这个名字说的是哪几列 */
    cols(o, key) {
      const g = o.g,
        c = String(key).replace(/\s/g, "").replace(/<->|<=>|↔/g, "<>").replace(/->|=>|→/g, ">").replace(/¬|~/g, "!").replace(/∧|&&/g, "&").replace(/∨|\|\|/g, "|");
      if (key === "前提") return g.given.map(k => g.K.indexOf(k));
      if (key === "结论") return g.so ? [g.K.indexOf(g.so)] : [];
      return g.K.map((k, i) => (k.t === key || k.key === c ? i : -1)).filter(i => i >= 0);
    },
    hears(s) {
      const R = this.read(s),
        L = R.K.map(k => [k.t, k.key]);
      for (let i = 1; i <= 2 ** R.vars.length; i++) L.push([`第${CN[i]}行`, `第${i}行`], [`第 ${i} 行`, `第${i}行`], [`第${i}行`, `第${i}行`]);
      if (R.given.length) L.push(["前提", "前提"]);
      if (R.so) L.push(["结论", "结论"], ["反例", "反例"]);
      return L;
    },
    spots: o => [...o.g.K.map(k => k.t.replace(/\s/g, "")), "第1行"].concat(o.g.given.length ? "前提" : [], o.g.so ? ["结论", "反例"] : [], o.g.fh ? "结果" : []),
    lights: (o, p) => (p === "keep" ? "前提" : null),
    box(o, key, t) {
      const g = o.g,
        y0 = -g.h / 2 + g.th,
        y1 = y0 + g.bh + g.hh,
        L = this.cols(o, key),
        r = key === "反例" ? (g.broke.length ? g.broke[0] : -1) : this.row(key);
      if (L.length) return LE.union(L.map(c => box(g.x[c], y0, g.x[c + 1], y1 + g.N * g.ch)));
      if (r >= 0 && r < g.N) return box(-g.w / 2, y1 + r * g.ch, g.w / 2, y1 + (r + 1) * g.ch);
      if (key === "反例" && g.so) return box(-g.w / 2, g.h / 2 - g.fh, g.w / 2, g.h / 2); // 没有反例，就指着底下那句话
      return key === "结果" && g.fh ? box(-g.w / 2, g.h / 2 - g.fh, g.w / 2, g.h / 2) : null;
    },
    /* 底下那句话：站不站得住，或者几列是不是一回事 */
    verdict(o, t) {
      const g = o.g,
        done = clamp((V(o, "row", t) - g.N + 0.1) * 10),
        list = L => L.map(r => r + 1).join("、"),
        keep = clamp((V(o, "keep", t) - 0.84) / 0.16) * done,
        same = clamp((V(o, "same", t) - 0.8) / 0.2) * done;
      if (g.given.length && keep > 0) {
        if (!g.stay.length) return { t: "没有一行能让前提全真：前提自己打架了", c: "bad", p: keep };
        if (!g.so) return { t: `前提全真的，只剩第 ${list(g.stay)} 行`, c: "ink", p: keep };
        if (g.broke.length) return { t: `站不住：第 ${list(g.broke)} 行前提全真，结论却是假`, c: "bad", p: keep };
        return { t: `站得住：前提全真的只有第 ${list(g.stay)} 行，结论也${g.stay.length > 1 ? "都" : ""}真`, c: "ok", p: keep };
      }
      if (g.cols.length > 1 && same > 0) {
        const D = this.differ(o);
        return D.length ? { t: `第 ${list(D)} 行不一样：不是一回事`, c: "bad", p: same } : { t: "每一行都一样：说的是同一件事", c: "ok", p: same };
      }
      return null;
    },
    differ: ({ g }) => g.vals.map((v, r) => (g.cols.some(k => v[g.K.indexOf(k)] !== v[g.K.indexOf(g.cols[0])]) ? r : -1)).filter(r => r >= 0),
    draw(q, o, t, a) {
      const g = o.g,
        { N, K, x } = g,
        y0 = -g.h / 2 + g.th,
        yh = y0 + g.bh,
        y1 = yh + g.hh,
        L = -g.w / 2,
        s = clamp(V(o, "row", t), 0, N),
        keep = V(o, "keep", t),
        same = V(o, "same", t),
        nv = g.vars.length,
        m = K.length - nv || 1,
        mid = r => y1 + (r + 0.5) * g.ch,
        cx = c => (x[c] + x[c + 1]) / 2,
        fs = Math.min(36, g.ch * 0.62),
        ready = clamp(a * 2 - 0.9);
      kit.title(q, o, 0, -g.h / 2 + 24, t, a);
      ruled(q, [L, ...x], [yh, ...Array.from({ length: N + 1 }, (_, r) => y1 + r * g.ch)], a, { ix: [1, nv + 1] });

      /* 列：变量在左，式子在右。前提和结论头上各插一块牌子 */
      K.forEach((k, c) => {
        const h = beam(o, t, w => this.cols(o, w).includes(c)),
          w = x[c + 1] - x[c],
          role = g.given.includes(k) ? "前提" : g.so === k ? "结论" : "";
        kit.swash(q, cx(c), yh + g.hh / 2, w - 12, g.hh - 12, h);
        q.text(k.t, cx(c), yh + g.hh / 2 - (k.sub ? 15 : 0), { s: g.hs, p: clamp(a * 2.2 - 0.7 - c * 0.1) });
        if (k.sub) q.text(k.sub, cx(c), yh + g.hh / 2 + 21, { s: g.hs * 0.76, c: "mute", p: ready });
        if (role) q.tag(role, cx(c), y0 + 17, { s: 24, c: role === "结论" ? "flow" : "ink", p: ready, w: 3 });
      });

      /* 正在扫的那一行 */
      const i = Math.min(N - 1, Math.floor(s)),
        u = s - i,
        ry = mid(i ? i - 1 + ramp(0, 0.18, u) : 0),
        band = { u: Math.min(clamp(s * 8), s >= N ? 0 : 1 - ramp(0.94, 1, i === N - 1 ? u : 0)), c: "key" };
      kit.swash(q, 0, ry, g.w - 8, g.ch - 5, { u: 0.75 * band.u, c: "key" }, 8);

      for (let r = 0; r < N; r++) {
        const v = g.vals[r],
          y = mid(r),
          kill = g.live[r],
          done = clamp((s - r - 0.9) * 10),
          n = Math.max(1, g.given.length),
          cut = kill < 0 ? 0 : ramp((0.8 * kill) / n, (0.8 * (kill + 1)) / n, keep) * done,
          won = kill < 0 && g.given.length ? ramp(0.8, 1, keep) * done : 0,
          hr = beam(o, t, w => (w === "反例" ? g.broke.includes(r) : this.row(w) === r)),
          dim = 1 - 0.62 * cut;
        kit.swash(q, 0, y, g.w - 8, g.ch - 5, { u: 0.7 * won, c: g.so && !v[K.indexOf(g.so)] ? "bad" : "ok" }, 8);
        kit.swash(q, 0, y, g.w - 8, g.ch - 5, hr, 8);
        q.text(r + 1, L + g.no / 2, y, { s: Math.min(26, fs), c: "mute", wt: 600, a: ready * dim });
        K.forEach((k, c) => {
          const p = k.v != null ? clamp(a * 2.6 - 1.2 - 0.6 * (r / N)) : clamp((s - r - 0.2 - (0.62 * (c - nv)) / m) * 6) * ready;
          if (p <= 0) return;
          const guilty = kill >= 0 && k === g.given[kill] && cut > 0,
            z = LE.ease.back(p);
          q.text(v[c] ? "真" : "假", cx(c), y, { s: fs * (k.v != null ? 1 : z), c: guilty ? "bad" : v[c] ? "ok" : "mute", wt: v[c] || guilty ? 800 : 600, a: Math.min(1, p * 2) * (guilty ? 1 : dim) });
          if (won > 0 && k === g.so) q.line(Pen.oval(cx(c), y, fs * 0.86, Math.min(fs * 0.78, g.ch * 0.46), -2, 1.05), { c: v[c] ? "ok" : "bad", w: 5.5, p: won });
        });
        if (cut > 0) q.line([[L + g.no * 0.3, y + 3], [0, y - 2], [g.w / 2 - 26, y + 2]], { c: "mute", w: 4, p: cut, seed: r + 2, a: 0.8 });
        frame(q, box(L, y - g.ch / 2, g.w / 2, y + g.ch / 2), hr, { pad: -3, r: 8 });
      }
      frame(q, { x: 0, y: ry, w: g.w - 6, h: g.ch - 4 }, band, { pad: 0, r: 8, w: 5 });
      K.forEach((k, c) => frame(q, box(x[c], yh, x[c + 1], y1 + N * g.ch), beam(o, t, w => this.cols(o, w).includes(c))));

      /* 逐行对：相邻两列中间写上等号，不等的打红 */
      if (same > 0)
        g.cols.slice(1).forEach((k, j) => {
          const c = K.indexOf(k),
            d = K.indexOf(g.cols[j]);
          for (let r = 0; r < N; r++) {
            const eq = g.vals[r][c] === g.vals[r][d],
              p = clamp(same * 2.4 - 1.4 * (r / N)) * clamp((s - r - 0.9) * 10);
            q.text(eq ? "＝" : "≠", (cx(c) + cx(d)) / 2, mid(r), { s: fs, c: eq ? "ok" : "bad", wt: 800, a: p, halo: 8 });
          }
        });
      const w = this.verdict(o, t);
      if (w) {
        const z = fit([w.t], g.w - 50, 48, 32);
        q.tag(w.t, 0, g.h / 2 - g.fh / 2 + 6, { s: z, c: w.c, p: w.p });
        frame(q, { x: 0, y: g.h / 2 - g.fh / 2 + 6, w: LE.measure(w.t, z) + 48, h: 58 }, beam(o, t, k => k === "结果"), { r: 28 });
      }
    },
    tell(o, t) {
      const g = o.g,
        s = Math.floor(V(o, "row", t) + 1e-6),
        w = this.verdict(o, t),
        L = g.vals.slice(0, s).map((v, r) => `第 ${r + 1} 行 ${g.K.map((k, c) => `${k.t} ${v[c] ? "真" : "假"}`).join("、")}`);
      return `真值表，共 ${g.N} 种情况，算到第 ${s} 行。${L.join("；")}${w && w.p > 0.5 ? "。" + w.t : ""}`;
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g;
      if (!g.vars.length) return say("error", '要写有哪几个变量、算哪几列：{ "is": "truth", "vars": ["P", "Q"], "cols": ["P -> Q", "!P | Q"] }');
      for (const m of g.bad) say("error", m);
      oddWords(say, g.vars);
      if (g.vars.length > 3) say("error", `${s.vars.length} 个变量要排 ${2 ** s.vars.length} 行，看不过来：最多三个，把确定的那个先定下来`);
      if (g.K.length === g.vars.length && !g.bad.length) say("error", '只有变量，没有要算的列：在 cols 里写上式子，像 "P -> Q"');
      if (s.so && !g.given.length) say("error", '写了结论 so，没写前提 given：像 "given": ["P -> Q", "P"], "so": "Q"');
      if (!g.given.length && used(film, o, "keep")) say("error", 'keep 要留下“前提全真”的行，可没写前提：加上 "given": ["P -> Q", "P"]');
      if (g.cols.length < 2 && used(film, o, "same")) say("error", "same 是拿几列逐行对，cols 里至少要有两条式子");
      const top = Math.max(...o.tr.row.k.map(k => +k.to || 0));
      if (top > g.N) say("warn", `一共只有 ${g.N} 行，row 拧到了 ${top}`);
      if (used(film, o, "keep") && o.tr.row.at(film.total) < g.N) say("warn", `还没扫完就去挑行了：先 row ${g.N}，再 keep 1`);
      const odd = g.vars.find((_, i) => g.K.length > g.vars.length && g.vals.every((v, r) => {
        const twin = g.vals[r ^ (1 << (g.vars.length - 1 - i))]; // 只把这个变量翻过来的那一行
        return g.K.every((k, c) => k.v != null || v[c] === twin[c]);
      }));
      if (odd) say("warn", `变量“${odd}”是真是假，哪一列都不受影响：是不是漏写进式子了，不需要就从 vars 里拿掉`);
    },
  });

  /* ═════ 三、join：两张表对上 ═════
   * 旋钮 step 左表对到第几行 · how left 找不到的留空、inner 找不到的丢掉 · fold 结果再按 by 那一列并起来求和
   * 左表一行，在右边找到几条，就生出几行。每一行都牵着线，看得出是从哪一行来的；多出来的那几份是红的 */
  part("join", {
    glow: true,
    z: 1,
    grow: 1,
    inline: { w: 760, h: 520 },
    pace: { step: 2.6, fold: 2, how: 1 },
    read(s) {
      const tb = (t, d) => ({ t: String((t && t.t) || d), cols: arr(t && t.cols).map(String), rows: arr(t && t.rows).map(r => [].concat(r).map(cell)) }),
        L = tb(s.left, "左表"),
        R = tb(s.right, "右表"),
        [lk, rk] = [].concat(s.on || "", s.on || "").map(String),
        [li, ri] = [L.cols.indexOf(lk), R.cols.indexOf(rk)],
        rest = r => r.filter((_, j) => j !== ri),
        out = L.rows.flatMap((l, i) => {
          const m = R.rows.map((r, j) => (li >= 0 && ri >= 0 && l[li] !== "" && String(r[ri]) === String(l[li]) ? j : -1)).filter(j => j >= 0);
          return (m.length ? m : [-1]).map((j, n) => ({ i, j, n, v: l.concat(j < 0 ? rest(R.cols).map(() => null) : rest(R.rows[j])) }));
        }),
        O = { t: "结果", cols: L.cols.concat(rest(R.cols)), rows: out.map(r => r.v) };
      return { T: [L, R, O], li, ri, out, lk, rk };
    },
    make(s) {
      const D = this.read(s),
        { T, out } = D,
        [L, R, O] = T,
        W = s.w || 1200,
        H = s.h || 640,
        th = s.t ? 56 : 0,
        add = s.add != null ? O.cols.indexOf(String(s.add)) : -1,
        by = s.by != null ? O.cols.indexOf(String(s.by)) : -1,
        sum = add >= 0 ? 1.15 : 0,
        nl = 2 + L.rows.length + sum + 0.7 + 2 + R.rows.length,
        no = 2 + out.length + sum + (sum ? 1.1 : 0),
        rh = clamp((H - th) / Math.max(nl, no), 26, 58),
        gap = clamp(W * 0.12, 80, 140),
        pad = 30,
        need = T.map(t => t.cols.map((c, j) => wide([c, ...t.rows.map(r => (r[j] == null ? "空" : r[j]))], 1))),
        all = L => L.reduce((a, b) => a + b, 0),
        [a, b, c] = need.map(all),
        fs = Math.max(12, Math.min(32, rh * 0.66, (W - gap - pad * L.cols.length - pad * O.cols.length) / (a + c || 1), (W - gap - pad * R.cols.length - pad * O.cols.length) / (b + c || 1))),
        ws = need.map(n => n.map(w => w * fs + pad)),
        k = clamp((W - gap) / (Math.max(all(ws[0]), all(ws[1])) + all(ws[2]) || 1), 1, 1.45);
      const [wl, wr, wo] = ws.map(w => all(w) * k),
        left = Math.max(wl, wr),
        w = left + gap + wo,
        h = th + rh * Math.max(nl, no),
        y = -h / 2 + th;
      T.forEach((t, i) => {
        t.x = steps([-w / 2 + (left - wl) / 2, -w / 2 + (left - wr) / 2, w / 2 - wo][i], ws[i].map(w => w * k));
        t.y = i === 1 ? y + rh * (2 + L.rows.length + sum + 0.7) : y; // 标题那一行的顶
      });
      const groups = [];
      if (by >= 0)
        for (const r of out) {
          const v = r.v[by] == null ? "空" : String(r.v[by]);
          r.g = groups.indexOf(v) < 0 ? groups.push(v) - 1 : groups.indexOf(v);
        }
      const props = { step: start(s.step, L.rows.length), how: s.how === "inner" ? "inner" : "left", fold: start(s.fold, 0) };
      if (s.t) props.t = s.t;
      R.rows.forEach((_, j) => (props[`${R.t}.第${j + 1}行.on`] = 1)); // 拿掉右表一行，看结果怎么变
      return Object.assign(D, { w, h, th, rh, fs, d: dec(T.flatMap(t => t.rows.flat())), add, by, groups, props, keep: ["step", "how", "fold", "t"] });
    },
    prepare(o, film) {
      wait(film, o, "step");
    },
    /* 此刻结果里每一行长出来几成、站在哪；一共几行，加起来多少 */
    now(o, t) {
      const g = o.g,
        s = clamp(V(o, "step", t), 0, g.T[0].rows.length),
        m = o.tr.how.mix(t),
        inn = lerp(m.from === "inner" ? 1 : 0, m.to === "inner" ? 1 : 0, ease.io(m.u)),
        f = g.by >= 0 ? ease.io(clamp(V(o, "fold", t))) : 0,
        n = g.out.map(r => g.out.filter(x => x.i === r.i).length),
        has = j => (j < 0 ? 1 : V(o, `${g.T[1].t}.第${j + 1}行.on`, t));
      let y = 0,
        sum = 0;
      const seen = g.groups.map(() => 0),
        G = g.groups.map(() => [0, 0]),
        L = g.out.map((r, k) => {
          const u = clamp(s - r.i),
            born = ramp(0.42 + (0.3 * r.n) / n[k], 0.7 + (0.3 * r.n) / n[k], u),
            on = born * (r.j < 0 ? 1 - inn : 1) * has(r.j),
            v = isNum(r.v[g.add]) ? r.v[g.add] : 0,
            q = { r, u, born, on, y, dup: g.out.some(x => x.i === r.i && x.n < r.n && has(x.j) > 0.5), v };
          y += on;
          sum += on * v;
          if (g.by >= 0) {
            seen[r.g] = Math.max(seen[r.g], on);
            G[r.g][0] += on * v;
            G[r.g][1] += on;
          }
          return q;
        });
      const top = steps(0, seen);
      if (f) for (const q of L) q.y = lerp(q.y, top[q.r.g], f);
      /* done：缓动的尾巴很长，眼睛看着已经到了，就算对完，合计不等它 */
      const nl = g.T[0].rows.length,
        rows = lerp(y, top[top.length - 1] || 0, f),
        wait = 1 - ramp(nl - 0.4, nl, s);
      return { s, inn, f, L, G, seen, top, sum, n: y, rows, done: s > nl - 0.012, wait, foot: Math.max(rows, nl * wait) };
    },
    /* 一个名字说的是谁：哪张表、哪一列、哪一行 */
    who(o, key) {
      const g = o.g,
        n = g.T.findIndex(t => t.t === key || (t !== g.T[2] && key === ["左表", "右表"][g.T.indexOf(t)])),
        i = key.indexOf("."),
        head = i < 0 ? -1 : g.T.findIndex(t => t.t === key.slice(0, i)),
        tail = head < 0 ? key : key.slice(i + 1),
        row = (tail.match(/^第?(\d+)行?$/) || [])[1];
      if (n >= 0) return { n };
      if (key === "合计") return g.add >= 0 ? { sum: true } : null;
      if (row && head >= 0 && row >= 1 && row <= g.T[head].rows.length) return { n: head, row: row - 1 };
      if (g.T.some((t, k) => (head < 0 || k === head) && t.cols.includes(tail))) return { n: head < 0 ? null : head, col: tail };
      return head < 0 && [...g.T[0].rows.map(r => r[g.li]), ...g.T[1].rows.map(r => r[g.ri])].some(v => v != null && String(v) === key) ? { val: key } : null;
    },
    hears(s) {
      const { T, li, ri } = this.read(s),
        L = [...T[0].rows.map(r => r[li]), ...T[1].rows.map(r => r[ri])].filter(v => v != null && v !== "").map(v => [v, String(v)]);
      for (const t of T) for (const c of t.cols) L.push([c, c], [`${t.t}的${c}`, `${t.t}.${c}`]);
      for (const [i, t] of T.entries()) L.push([t.t, t.t], [["左表", "右表", "结果"][i], t.t]);
      if (s.add != null) L.push(["合计", "合计"]);
      return L;
    },
    spots: o => [...new Set(o.g.T.flatMap(t => [t.t, ...t.cols]))].concat(`${o.g.T[1].t}.第1行`, "结果.第1行", o.g.add >= 0 ? "合计" : []),
    lights: () => null,
    box(o, key, t) {
      const g = o.g,
        k = this.who(o, key),
        { rh } = g;
      if (!k) return null;
      const N = this.now(o, t),
        tall = i => (i < 2 ? g.T[i].rows.length : N.rows),
        full = i => box(g.T[i].x[0], g.T[i].y, g.T[i].x[g.T[i].cols.length], g.T[i].y + rh * (2 + tall(i)));
      if (k.sum) return box(g.T[2].x[0], g.T[2].y + rh * (2.15 + N.foot), g.T[2].x[g.T[2].cols.length], g.T[2].y + rh * (3.15 + N.foot));
      if (k.val != null) {
        const i = g.T[0].rows.findIndex(r => String(r[g.li]) === k.val),
          T = i < 0 ? g.T[1] : g.T[0],
          j = i < 0 ? T.rows.findIndex(r => String(r[g.ri]) === k.val) : i;
        return box(T.x[0], T.y + rh * (2 + j), T.x[T.cols.length], T.y + rh * (3 + j));
      }
      const i = k.n != null ? k.n : g.T.findIndex(x => x.cols.includes(k.col)),
        T = g.T[i];
      if (k.row != null) {
        const y = i < 2 ? k.row : N.L[k.row].y;
        return box(T.x[0], T.y + rh * (2 + y), T.x[T.cols.length], T.y + rh * (3 + y));
      }
      if (!k.col) return full(i);
      const c = T.cols.indexOf(k.col);
      return box(T.x[c], T.y + rh, T.x[c + 1], T.y + rh * (2 + tall(i)));
    },
    draw(q, o, t, a) {
      const g = o.g,
        { T, rh, fs, li, ri } = g,
        [L, R, O] = T,
        N = this.now(o, t),
        nl = L.rows.length,
        ready = clamp(a * 2 - 0.9),
        i = Math.min(nl - 1, Math.floor(N.s)),
        u = N.s - i,
        busy = N.s >= nl || N.s <= 0 ? 0 : 1, // 正在对的那一行
        cur = u > 0 ? i : i - 1,
        word = v => (v == null ? "空" : isNum(v) ? num(v, 2) : v),
        cx = (T, c) => (T.x[c] + T.x[c + 1]) / 2,
        yo = (T, r) => T.y + rh * (2.5 + r);
      kit.title(q, o, 0, -g.h / 2 + 22, t, a);
      const lamp = f => beam(o, t, k => {
        const w = this.who(o, k);
        return w && f(w);
      });

      /* 每一行牵着的线：从左表那一行，到结果里它生出来的那几行 */
      for (const k of N.L) {
        if (k.on <= 0) continue;
        const A = [L.x[L.cols.length] + 5, yo(L, k.r.i)],
          B = [O.x[0] - 5, yo(O, k.y)],
          m = (A[0] + B[0]) / 2,
          hot = busy && k.r.i === cur;
        const pts = Array.from({ length: 15 }, (_, j) => {
          const v = j / 14,
            e = 1 - v;
          return [e * e * e * A[0] + 3 * e * v * m + v * v * v * B[0], (e * e * e + 3 * e * e * v) * A[1] + (3 * e * v * v + v * v * v) * B[1]];
        });
        q.line(pts, { c: k.dup ? "bad" : hot ? "key" : "mute", w: hot || k.dup ? 5 : 3, p: k.on, rough: 0.4, a: (k.r.j < 0 ? 0.6 : 1) * (1 - 0.6 * N.f), dash: k.r.j < 0 ? [10, 10] : null });
      }

      /* 三张表的纸、表头 */
      const kept = R.rows.map((_, j) => V(o, `${R.t}.第${j + 1}行.on`, t));
      const count = [nl, kept.filter(v => v > 0.5).length, N.f > 0.5 ? g.groups.length : Math.round(N.n)],
        odd = N.done && N.f < 0.5 && Math.round(N.n) !== nl;
      if (N.wait > 0) dash(q, box(O.x[0], O.y + rh * 2, O.x[O.cols.length], O.y + rh * (2 + nl)), a * N.wait); // 本来以为：左边几行，结果就几行
      T.forEach((T, k) => {
        const n = k < 2 ? T.rows.length : 0,
          rows = k < 2 ? steps(T.y + rh, Array(n + 1).fill(rh)) : [T.y + rh, T.y + rh * 2, T.y + rh * (2 + N.rows)],
          h = lamp(w => w.n === k && w.col == null && w.row == null),
          s = `${T.t}　${count[k]} 行`,
          mid = (T.x[0] + T.x[T.cols.length]) / 2;
        kit.swash(q, mid, T.y + rh / 2, LE.measure(s, fs) + 24, rh * 0.8, h);
        q.text(s, mid, T.y + rh / 2, { s: fs, wt: 800, c: k === 2 && odd ? "bad" : "ink", p: ready });
        ruled(q, T.x, k === 2 && N.rows < 0.02 ? rows.slice(0, 2) : rows, a, { seed: k + 3 });
        T.cols.forEach((c, j) => {
          const h = lamp(w => w.col === c && (w.n == null || w.n === k)),
            key = (k === 0 && j === li) || (k === 1 && j === ri);
          kit.swash(q, cx(T, j), T.y + rh * 1.5, T.x[j + 1] - T.x[j] - 8, rh - 8, h);
          q.text(c, cx(T, j), T.y + rh * 1.5, { s: fs, wt: 750, c: key ? "flow" : "ink", p: ready });
          frame(q, box(T.x[j], T.y + rh, T.x[j + 1], rows[rows.length - 1]), h, { w: 5 });
        });
        frame(q, box(T.x[0], T.y + rh, T.x[T.cols.length], rows[rows.length - 1]), h);
      });

      /* 左表、右表的字。正在对的那一行垫上色；右表里对上了的，也亮 */
      const val = busy ? String(L.rows[cur][li]) : null,
        kc = [cx(R, ri), yo(R, -1)],
        look = clamp(u / 0.42), // 拿着这一行的钥匙，去右表从上往下找
        ky = lerp(kc[1], yo(R, R.rows.length - 1), ramp(0.35, 0.95, look)),
        fade = 1 - ramp(0.9, 1, u);
      [L, R].forEach((T, k) =>
        T.rows.forEach((r, j) => {
          const mine = String(r[k ? ri : li]),
            on = !busy ? 0 : k ? (mine === val ? (u > 0 ? clamp((ky - yo(T, j)) / rh + 1) * clamp(look * 3 - 1) : 1) : 0) : j === cur ? (u > 0 ? Math.min(1, u * 8) : 1) : 0,
            h = lamp(w => (w.n === k && w.row === j) || w.val === mine),
            lost = k ? 0 : clamp(N.s - j - 0.8) * 5 * N.inn * (g.out.find(x => x.i === j).j < 0 ? 1 : 0),
            b = box(T.x[0], yo(T, j) - rh / 2, T.x[T.cols.length], yo(T, j) + rh / 2),
            off = k ? 1 - kept[j] : 0;
          if (off > 0) hatch(q, b.x - b.w / 2 + 6, b.y - b.h / 2 + 4, b.w - 12, b.h - 8, { a: 0.4 * off });
          kit.swash(q, b.x, b.y, b.w - 8, b.h - 6, { u: Math.max(on, h.u), c: "key" }, 8);
          T.cols.forEach((c, m) => q.text(word(r[m] === "" ? null : r[m]), cx(T, m), yo(T, j), { s: fs, wt: 650, c: r[m] == null || r[m] === "" ? "mute" : "ink", p: clamp(a * 2.4 - 1 - j * 0.1), a: 1 - 0.55 * clamp(lost + off) }));
          if (lost > 0) q.line([[b.x - b.w / 2 + 12, b.y + 2], [b.x, b.y - 2], [b.x + b.w / 2 - 12, b.y + 1]], { c: "bad", w: 4, p: clamp(lost) });
          frame(q, b, h, { w: 5, pad: -2, r: 8 });
        }),
      );

      /* 结果：左半从左表那一行滑过来，右半从右表对上的那一行滑过来 */
      const gone = 1 - clamp(N.f * 2),
        merged = clamp(N.f * 2 - 1);
      N.L.forEach((k, x) => {
        if (k.on <= 0) return;
        const y = yo(O, k.y),
          e = k.born,
          h = lamp(w => (w.n === 2 && w.row === x) || w.val === String(L.rows[k.r.i][li])),
          mid = (O.x[0] + O.x[O.cols.length]) / 2,
          w = O.x[O.cols.length] - O.x[0];
        if (busy && k.r.i === cur) kit.swash(q, mid, y, w - 8, rh - 6, { u: e * fade, c: "key" }, 8);
        kit.swash(q, mid, y, w - 8, rh - 6, h, 8);
        /* 走在半路上的两截：一截从左表来，一截从右表来 */
        const nc = L.cols.length,
          rx = [ri === 0 ? 1 : 0, ri === R.cols.length - 1 ? ri : R.cols.length];
        if (e < 1)
          for (const [T, i, j, c0, c1, r] of [[L, 0, nc, 0, nc, k.r.i], [R, nc, O.cols.length, ...rx, k.r.j]]) {
            if (r < 0 || i === j) continue;
            const b = box(lerp(T.x[c0], O.x[i], e), 0, lerp(T.x[c1], O.x[j], e), 0);
            q.solid(Pen.rect(b.x, lerp(yo(T, r), y, e), b.w - 8, rh - 8, 8), { fill: q.col("key", "soft"), c: "key", w: 3, shade: 4, a: Math.min(1, e * 6) * (1 - ramp(0.9, 1, e)) });
          }
        O.cols.forEach((c, j) => {
          const mineL = j < L.cols.length,
            from = mineL ? [cx(L, j), yo(L, k.r.i)] : k.r.j < 0 ? [cx(O, j), y] : [cx(R, j - L.cols.length + (j - L.cols.length >= ri ? 1 : 0)), yo(R, k.r.j)],
            v = k.r.v[j],
            blank = v == null || v === "";
          if (blank && v == null) hatch(q, O.x[j] + 5, y - rh / 2 + 5, O.x[j + 1] - O.x[j] - 10, rh - 10, { a: 0.35 * k.on * gone });
          q.text(word(blank ? null : v), lerp(from[0], cx(O, j), e), lerp(from[1], y, e), {
            s: fs,
            wt: k.dup && j === g.add ? 800 : 650,
            c: blank ? "mute" : k.dup && j === g.add ? "bad" : "ink",
            a: Math.min(1, e * 5) * (k.r.j < 0 ? 1 - N.inn : clamp(kept[k.r.j] * 2 - 1)) * (j !== g.by ? gone : N.L.findIndex(z => z.r.g === k.r.g && z.on > 0.5) === x ? 1 : 1 - N.f),
            halo: e < 1 ? 8 : 0,
          });
        });
        seg(q, O.x[0] + 6, y + rh / 2, O.x[O.cols.length] - 6, y + rh / 2, { c: "lead", w: 1.8, a: x < N.L.length - 1 ? 0.6 * k.on : 0 });
      });
      if (merged > 0)
        g.groups.forEach((v, j) => {
          const y = yo(O, N.top[j]);
          if (g.add >= 0) q.text(num(N.G[j][0], g.d), cx(O, g.add), y, { s: fs, wt: 800, a: merged * N.seen[j] });
          const c = O.cols.findIndex((_, j) => j !== g.by && j !== g.add);
          if (c >= 0) q.text(`${Math.round(N.G[j][1])} 行并的`, cx(O, c), y, { s: Math.min(fs, 24), c: "mute", wt: 600, a: merged * N.seen[j] });
        });

      /* 那把钥匙：拿着左边的值，去右边一行行找 */
      if (busy && u > 0 && val) {
        const go = ramp(0, 0.35, look),
          x = lerp(cx(L, li), kc[0], go),
          y = look < 0.35 ? lerp(yo(L, cur), kc[1], go) : ky,
          none = g.out.find(r => r.i === cur).j < 0;
        q.tag(val, x, y, { s: fs, c: none && look >= 1 ? "bad" : "key", p: Math.min(1, u * 10) * (none ? fade : 1 - ramp(0.4, 0.55, u)) });
        if (none && look >= 1) q.text("找不到", R.x[R.cols.length] + 8, y, { s: Math.min(28, fs), c: "bad", al: "left", p: clamp(u * 6 - 2.6), a: fade });
      }

      /* 两边的合计：行一裂开，右边的就虚了 */
      if (g.add >= 0) {
        const was = L.cols.length > g.add ? L.rows.reduce((s, r) => s + (isNum(r[g.add]) ? r[g.add] : 0), 0) : null,
          off = was == null ? 0 : N.sum - was,
          bad = N.done && Math.abs(off) > 1e-9,
          h = lamp(w => w.sum),
          line = (T, y, v, c) => {
            const b = box(T.x[0], y - rh * 0.46, T.x[T.cols.length], y + rh * 0.46);
            q.solid(Pen.rect(b.x, b.y, b.w, b.h, 10), { fill: bad && T === O ? q.col("bad", "soft") : "card", p: a, w: 3.5, shade: 4, c: bad && T === O ? "bad" : "ink", seed: 8 });
            q.text(num(v, g.d), cx(T, g.add), y, { s: fs, wt: 800, c, p: ready });
            const free = [0, T.cols.length - 1].find(c => c !== g.add);
            q.text("合计", free == null ? b.x - b.w / 2 - 34 : cx(T, free), y, { s: fs, c: "mute", p: ready });
            frame(q, b, h, { w: 5 });
          };
        if (was != null) line(L, L.y + rh * (2.65 + nl), was, "ink");
        const y = O.y + rh * (2.65 + N.foot);
        line(O, y, N.sum, bad ? "bad" : "ink");
        if (bad) q.text(`比${L.t}${off > 0 ? "多算了" : "少了"} ${num(Math.abs(off), g.d)}`, (O.x[0] + O.x[O.cols.length]) / 2, y + rh, { s: fs, c: "bad", wt: 800, p: ramp(L.rows.length - 0.012, L.rows.length - 0.002, N.s) });
      }
    },
    reads(o, t) {
      const N = this.now(o, t);
      return Object.assign({ 结果行数: N.n }, o.g.add >= 0 ? { 合计: N.sum } : null);
    },
    tell(o, t) {
      const g = o.g,
        N = this.now(o, t);
      return `${g.T[0].t} ${g.T[0].rows.length} 行、${g.T[1].t} ${g.T[1].rows.length} 行，按“${g.lk}”对，${N.inn > 0.5 ? "找不到的丢掉" : "找不到的留空"}，对到第 ${Math.floor(N.s)} 行，结果 ${Math.round(N.n)} 行${g.add >= 0 ? `，${g.T[2].cols[g.add]}合计 ${num(N.sum, 2)}` : ""}${N.f > 0.5 ? `，又按“${g.T[2].cols[g.by]}”并成 ${g.groups.map((v, i) => `${v} ${num(N.G[i][0], 2)}`).join("、")}` : ""}`;
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g,
        [L, R, O] = g.T,
        eg = '"left": { "t": "订单", "cols": ["单号", "客户"], "rows": [[1, "甲"], [2, "乙"]] }';
      for (const [k, T] of [["left", L], ["right", R]]) {
        if (!T.cols.length || !T.rows.length) return say("error", `${k} 要写表名、列名和每一行：${eg}`);
        const bad = T.rows.findIndex(r => r.length !== T.cols.length);
        if (bad >= 0) say("error", `“${T.t}”第 ${bad + 1} 行有 ${T.rows[bad].length} 个值，列有 ${T.cols.length} 个：对齐，空着的写 null`);
        if (T.rows.length > 6) say("error", `“${T.t}”有 ${T.rows.length} 行，最多放 6 行：挑能说明问题的几行`);
      }
      if (!s.on) say("error", '没写拿哪一列去对：加上 "on": "客户"；两边列名不一样，写 "on": ["客户", "客户名"]');
      else if (g.li < 0) say("error", `“${L.t}”里没有叫“${g.lk}”的列，它有：${L.cols.join("、")}`);
      else if (g.ri < 0) say("error", `“${R.t}”里没有叫“${g.rk}”的列，它有：${R.cols.join("、")}；两边列名不一样，写 "on": ["${g.lk}", "右边的列名"]`);
      else if (g.out.every(r => r.j < 0)) say("error", `“${g.lk}”一行也对不上：左边是 ${L.rows.map(r => r[g.li]).slice(0, 3).join("、")}，右边是 ${R.rows.map(r => r[g.ri]).slice(0, 3).join("、")}，看看是不是写法不一样`);
      if (L.t === R.t) say("error", `两张表都叫“${L.t}”，点名点不清：给它们各起一个 "t"`);
      oddWords(say, [L.t, R.t, ...O.cols]);
      if (g.out.length > 9) say("error", `对出来有 ${g.out.length} 行，最多放 9 行：减掉几行，道理一样看得清`);
      if (s.how && !["left", "inner"].includes(s.how)) say("error", `how 只有两种：left 找不到的留空，inner 找不到的丢掉。写的是“${s.how}”`);
      if (s.add != null && g.add < 0) say("error", `add 要加的“${s.add}”不在结果里，它有：${O.cols.join("、")}`);
      if (s.by != null && g.by < 0) say("error", `by 写的“${s.by}”不在结果里，它有：${O.cols.join("、")}`);
      R.rows.forEach((_, j) => {
        const tr = o.tr[`${R.t}.第${j + 1}行.on`],
          i = tr.k.some(k => k.to === 0) ? L.rows.findIndex((l, i) => g.out.some(r => r.i === i && r.j === j) && !g.out.some(r => r.i === i && r.j >= 0 && r.j !== j)) : -1;
        if (i >= 0) say("error", `拿掉“${R.t}”第 ${j + 1} 行，“${L.t}”第 ${i + 1} 行就一条也对不上了，这里画不出来：另起一幕，用少了这一行的表再对一遍`);
      });
      if (used(film, o, "fold") && s.by == null) say("error", 'fold 要知道按哪一列并：加上 "by": "标签"');
      const top = Math.max(...o.tr.step.k.map(k => +k.to || 0));
      if (top > L.rows.length) say("warn", `左表只有 ${L.rows.length} 行，step 拧到了 ${top}`);
    },
  });

  /* ═════ 四、slices：一刀刀切 ═════
   * 旋钮 done 切到第几刀 · 刀名 这一刀多大（后面的跟着挪） · share 几条一样长，只比占几成
   * 三种摆法：cuts 从一整块往下切（adds 从零往上垒）；bars 几条并排，同一刀的对齐了比；steps 一层层的价格，看每层赚多少
   * "8%" 切的是当时剩下的，"8% of 出厂价" 切的是最初的：折上折为什么不是相加，就差在这里 */
  part("slices", {
    glow: true,
    z: 1,
    grow: 1,
    inline: { w: 760, h: 480 },
    tall: { w: 880, h: 760 },
    pace: { done: 1.5, share: 1.4 },
    read(s) {
      const one = (d, n) => {
        const st = Array.isArray(d.start) ? d.start : d.start == null ? ["", 0] : ["一共", d.start],
          cut = (k, sg) =>
            Object.entries(d[k] || {}).map(([n, v]) => {
              const m = String(v).match(/^\s*(-?\d+(?:\.\d+)?)\s*(%?)\s*(?:of\s*(.+?))?\s*$/) || [];
              return { n, sg, v: +m[1] || 0, pct: !!m[2], of: m[3], src: m[1] == null ? v : null };
            });
        return { n, sn: String(st[0]), sv: +st[1] || 0, C: cut("cuts", 1).concat(cut("adds", -1)), left: String(d.left || s.left || (d.start == null ? "一共" : "剩下")) };
      };
      const mode = s.steps ? "steps" : s.bars ? "bars" : "one";
      return { mode, B: mode === "bars" ? Object.entries(s.bars).map(([n, d]) => one(d || {}, n)) : mode === "one" ? [one(s, "")] : [], S: Object.entries(s.steps || {}).map(([n, v]) => ({ n, v: +v || 0 })) };
    },
    make(s) {
      const D = this.read(s),
        { mode, B, S } = D,
        names = [...new Set(B.flatMap(b => b.C.map(c => c.n)))],
        n = Math.max(1, mode === "steps" ? S.length : mode === "bars" ? B.length : names.length),
        W = s.w || 1160,
        H = s.h || 620,
        th = s.t ? 60 : 0,
        hd = mode === "bars" ? 56 : mode === "one" && B[0].sv ? 60 : 0,
        bh = mode === "one" ? 96 : 0,
        rh = clamp((H - th - hd - bh) / n, 44, mode === "one" ? 88 : mode === "bars" ? 170 : 116),
        rw = mode === "one" ? 0 : wide((mode === "bars" ? B : S).map(b => b.n), 32) + 30,
        props = { done: start(s.done, mode === "steps" ? S.length : names.length), share: start(s.share, 1) * (s.share == null ? 0 : 1) };
      for (const b of B) {
        const p = b.n ? b.n + "." : "";
        if (b.sn) props[p + b.sn] = b.sv;
        for (const c of b.C) props[(c.id = p + c.n)] = c.v;
      }
      for (const c of S) props[c.n] = c.v;
      if (s.t) props.t = s.t;
      return Object.assign(D, { hi: 1, lo: 0, k: 1, w: W, h: th + hd + bh + rh * n + (mode === "one" ? 10 : 0), fs: Math.min(28, rh * 0.5), names, n, th, hd, bh, rh, rw, unit: s.unit ? " " + s.unit : "", ts: Math.min(34, rh * 0.5), props, keep: ["done", "share", "t"] });
    },
    prepare(o, film) {
      wait(film, o, "done");
      /* 动作里写“条.搭赠 15%”的，送到这儿成了 0.15：按百分比切的刀，记的是 15 */
      for (const c of o.g.B.flatMap(b => b.C))
        if (c.pct)
          for (const b of film.beats)
            for (const a of b.acts)
              if (!a.fixed && a.verb === "set" && a.id === o.id && a.prop === c.id && /%/.test(a.src)) {
                a.fixed = true;
                for (const k of o.tr[c.id].k) for (const e of ["from", "to"]) if (k[e] === a.value) k[e] *= 100;
              }
      /* 尺子定好就不动：把每个数改到头时的样子都量一遍，取最长的 */
      const T = [-1, ...new Set(Object.values(o.tr).flatMap(tr => tr.k.slice(1).map(k => k.b + 0.001)))],
        g = o.g;
      let hi = 1e-9,
        lo = 0;
      for (const t of T) {
        const L = g.mode === "steps" ? g.S.map(c => V(o, c.n, t)) : this.walk(o, t).flatMap(b => [b.v0, ...b.L.flatMap(c => [c.from, c.to])]);
        hi = Math.max(hi, ...L);
        lo = Math.min(lo, ...L);
      }
      Object.assign(g, { hi, lo, k: 1 });
      for (let i = 0; g.mode === "bars" && i < 60 && T.some(t => this.cols(o, t).w > g.w - g.rw); i++) g.k *= 0.96; // 字的宽度缩不了，只能一点点试
    },
    /* 每一条此刻切成了什么样 */
    walk(o, t) {
      const g = o.g,
        d = V(o, "done", t);
      return g.B.map(b => {
        const v0 = b.sn ? V(o, (b.n ? b.n + "." : "") + b.sn, t) : 0;
        let cur = v0,
          now = v0;
        const L = b.C.map(c => {
          const v = V(o, c.id, t),
            amt = c.sg * (c.pct ? ((c.of ? v0 : cur) * v) / 100 : v),
            u = clamp(d - g.names.indexOf(c.n)),
            q = { c, v, amt, from: cur, to: cur - amt, u };
          cur = q.to;
          now -= amt * ramp(0.2, 0.85, u);
          return q;
        });
        return { b, v0, L, end: cur, now };
      });
    },
    word(o, q) {
      const s = `${q.amt < 0 ? "+" : "−"}${num(Math.abs(q.amt), 1)}${o.g.unit}`;
      return q.c.pct ? `${num(Math.abs(q.v), 1)}%，${s}` : s;
    },
    /* 几条并排时每一列的位置：剩下的在左，先切的在最右，挪出去时互不穿过 */
    cols(o, t) {
      const g = o.g,
        { hi, k } = g,
        sh = V(o, "share", t),
        W = this.walk(o, t),
        z = W.map(b => ((g.w - g.rw) * k * lerp(1, hi / (b.v0 || hi), sh)) / hi),
        fs = 28,
        need = f => Math.max(...W.map((b, i) => f(b, z[i]))),
        ks = g.names.slice().reverse(),
        x = [0, need((b, z) => Math.max(b.end * z, LE.measure(`${b.b.left} ${num(b.end, 1)}${g.unit}`, fs))) + 34];
      for (const n of ks)
        x.push(
          x[x.length - 1] +
            34 +
            need((b, z) => {
              const q = b.L.find(q => q.c.n === n);
              return q ? Math.max(Math.abs(q.amt) * z, LE.measure(this.word(o, q), fs), LE.measure(n, 30)) : 0;
            }),
        );
      return { W, z, x, ks, w: Math.max(x[x.length - 1] - 34, ...W.map((b, i) => b.v0 * z[i])) + 4 };
    },
    hears(s) {
      const { B, S } = this.read(s),
        L = S.map(c => [c.n, c.n]);
      for (const b of B) {
        if (b.n) L.push([b.n, b.n]);
        if (b.sn) L.push([b.sn, b.sn]);
        L.push([b.left, b.left]);
        for (const c of b.C) L.push([c.n, c.n], ...(b.n ? [[`${b.n}的${c.n}`, `${b.n}.${c.n}`], [b.n + c.n, `${b.n}.${c.n}`]] : []));
      }
      return L;
    },
    spots: o => [...o.g.S.map(c => c.n), ...o.g.names, ...new Set(o.g.B.flatMap(b => [b.n, b.sn, b.left]).filter(Boolean))],
    lights: (o, p) => (p === "done" || p === "share" || p === "t" ? null : undefined),
    X(o, v) {
      const g = o.g;
      return -g.w / 2 + g.rw + 8 + ((v - g.lo) / (g.hi - g.lo)) * (g.w - g.rw - 16);
    },
    top: o => -o.g.h / 2 + o.g.th + o.g.hd,
    /* 一刀在哪：single 时先在条上，再掉到自己那一行 */
    piece(o, q, k) {
      const g = o.g,
        y0 = this.top(o) + g.bh / 2,
        y1 = this.top(o) + g.bh + 18 + g.rh * (k + 0.5),
        [a, b] = [this.X(o, q.from), this.X(o, q.to)];
      return { x: (a + b) / 2, w: Math.abs(a - b), y0, y1, h1: g.rh * 0.72 };
    },
    box(o, key, t) {
      const g = o.g,
        y = this.top(o),
        i = g.S.findIndex(c => c.n === key);
      if (i >= 0) return box(-g.w / 2, y + g.rh * i, g.w / 2, y + g.rh * (i + 1));
      if (g.mode === "one") {
        const b = this.walk(o, t)[0],
          k = b.L.findIndex(q => q.c.n === key);
        if (k >= 0) {
          const p = this.piece(o, b.L[k], k),
            e = b.L[k].u > 0 ? 1 : 0;
          return { x: p.x, y: e ? p.y1 : p.y0, w: Math.max(p.w, 30), h: e ? p.h1 : g.bh - 16 };
        }
        if (key === b.b.sn) return box(this.X(o, 0), y - g.hd, this.X(o, b.v0), y + g.bh);
        return key === b.b.left ? box(this.X(o, 0), y, this.X(o, b.now), y + g.bh) : null;
      }
      if (g.mode !== "bars") return null;
      const C = this.cols(o, t),
        x0 = -g.w / 2 + g.rw,
        row = g.B.findIndex(b => b.n === key);
      if (row >= 0) return box(-g.w / 2, y + g.rh * row, g.w / 2, y + g.rh * (row + 1));
      const c = C.ks.indexOf(key);
      if (c >= 0) return box(x0 + C.x[c + 1] - 8, y - g.hd, x0 + C.x[c + 2] - 26, g.h / 2);
      if (g.B.some(b => b.left === key || b.sn === key)) return box(x0 - 8, y - g.hd, x0 + C.x[1] - 20, g.h / 2);
      const r = g.B.findIndex(b => key.startsWith(b.n + ".")),
        j = r < 0 ? -1 : C.ks.indexOf(key.slice(g.B[r].n.length + 1));
      return j >= 0 && C.W[r].L.some(q => q.c.n === C.ks[j]) ? box(x0 + C.x[j + 1] - 8, y + g.rh * r, x0 + C.x[j + 2] - 26, y + g.rh * (r + 1)) : null;
    },
    draw(q, o, t, a) {
      kit.title(q, o, 0, -o.g.h / 2 + 24, t, a);
      this[o.g.mode](q, o, t, a);
    },
    /* 切下来的那块：同一刀在哪儿都是同一个深浅 */
    chunk(q, o, x, y, w, h, amt, k, p, hot, seed) {
      if (w < 0.5 || p <= 0) return;
      const pts = Pen.rect(x, y, w, h, 6);
      q.solid(pts, { fill: "card", p, w: 4, seed, shade: 5 });
      q.fill(pts, { c: amt < 0 ? "ok" : "bad", a: (0.16 + 0.13 * (k % 4)) * p });
      if (hot.u > 0) q.fill(pts, { c: q.col(hot.c, "soft"), a: hot.u });
      frame(q, { x, y, w, h }, hot, { pad: 2, r: 8 });
    },
    one(q, o, t, a) {
      const g = o.g,
        b = this.walk(o, t)[0],
        X = v => this.X(o, v),
        y = this.top(o),
        ym = y + g.bh / 2,
        hot = k => LE.hot(o, t, k),
        ready = clamp(a * 2 - 0.9),
        did = b.L.filter(c => c.u > 0),
        end = did.length ? did[did.length - 1] : null,
        solid = end ? (end.amt < 0 && end.u < 1 ? end.from : end.to) : b.v0, // 正往上加的那块，到了才算进来
        over = b.L.length && b.L.every(c => c.u >= 1);
      /* 原来有多长：上面一根尺，下面一个铅笔框 */
      if (b.v0) {
        const s = `${b.b.sn} ${num(b.v0, 1)}${g.unit}`,
          h = hot(b.b.sn),
          m = (X(0) + X(b.v0)) / 2,
          w = LE.measure(s, 32) / 2 + 18;
        for (const e of [0, b.v0]) seg(q, X(e), y - 40, X(e), y - 14, { c: "mute", w: 3.5, p: ready });
        seg(q, m - w, y - 27, X(0) + 4, y - 27, { c: "mute", w: 3, p: ready });
        seg(q, m + w, y - 27, X(b.v0) - 4, y - 27, { c: "mute", w: 3, p: ready });
        kit.swash(q, m, y - 27, w * 2 - 14, 42, h);
        q.text(s, m, y - 27, { s: 32, wt: 800, p: ready });
        dash(q, box(X(0), y + 4, X(b.v0), y + g.bh - 4), a, 8);
        hatch(q, X(Math.min(solid, b.v0)) + 6, y + 10, X(b.v0) - X(Math.min(solid, b.v0)) - 12, g.bh - 20, { a: 0.35 * a });
      } else seg(q, X(0), y, X(0), g.h / 2, { c: "mute", w: 3.5, p: ready });
      const h = hot(b.b.left),
        w = Math.abs(X(solid) - X(0)) * (b.v0 ? ease.io(a) : 1),
        x = X(0) + ((solid < 0 ? -1 : 1) * w) / 2;
      if (w > 1) {
        q.solid(Pen.rect(x, ym, w, g.bh - 8, 8), { fill: q.col(solid < 0 ? "bad" : "flow", "soft"), p: b.v0 ? a : 1, w: 5, seed: 6 });
        kit.swash(q, x, ym, w, g.bh - 8, h, 8);
        frame(q, { x, y: ym, w, h: g.bh - 8 }, h);
      }
      b.L.forEach((c, k) => {
        for (const v of [c.from, c.to]) q.line([[X(v), y + g.bh], [X(v), this.piece(o, c, k).y1]], { c: "lead", w: 2.2, dash: [6, 9], a: clamp(c.u * 2 - 1), rough: 0 });
      });
      /* 还没切的，先用铅笔在条上标出要下刀的地方 */
      b.L.forEach((c, k) => {
        const p = this.piece(o, c, k),
          up = c.amt < 0,
          h = hot(c.c.n),
          fall = up ? 1 : ramp(0.25, 0.9, c.u),
          py = lerp(p.y0, p.y1, fall),
          ph = lerp(g.bh - 8, p.h1, fall);
        if (c.u <= 0 && !up && c.to < solid && c.to > 0) seg(q, X(c.to), y + g.bh - 30, X(c.to), y + g.bh - 8, { c: "mute", w: 3.5, a: ready });
        if (c.u > 0) this.chunk(q, o, p.x, py, p.w * (up ? ramp(0, 0.35, c.u) : 1), ph, c.amt, k, 1, h, k + 2);
        else {
          dash(q, { x: p.x, y: p.y1, w: Math.max(p.w, 8), h: p.h1 }, 0.8 * ready, 6);
          frame(q, { x: p.x, y: p.y1, w: Math.max(p.w, 30), h: p.h1 }, h, { r: 8 });
        }
        if (up && c.u > 0.35 && c.u < 1) this.chunk(q, o, p.x, lerp(p.y1, p.y0, ramp(0.35, 1, c.u)), p.w, lerp(p.h1, g.bh - 8, ramp(0.35, 1, c.u)), c.amt, k, 1, { u: 0 }, k + 2);
        /* 名字和数：左边放得下放左边，不然放右边，都放不下就写在那块上 */
        const s = Math.min(g.ts, 34),
          v = this.word(o, c),
          nw = LE.measure(c.c.n, s),
          vw = LE.measure(v, s) + 16,
          L = p.x - p.w / 2 - 18,
          rt = p.x + p.w / 2 + 18,
          x = L - nw - vw > -g.w / 2 ? L - vw - nw : rt + nw + vw < g.w / 2 ? rt : p.x - (nw + vw) / 2;
        kit.swash(q, x + nw / 2, p.y1, nw + 18, s * 1.5, h);
        q.text(c.c.n, x, p.y1, { s, al: "left", c: c.u > 0 ? "ink" : "lead", p: ready, halo: h.u > 0 ? 0 : 9 });
        q.text(v, x + nw + 16, p.y1, { s, al: "left", halo: 9, c: up ? "ok" : "bad", p: clamp(c.u * 3 - 1.8) });
      });
      const v = `${over ? b.b.left : "还剩"} ${num(b.now, 1)}${g.unit}`,
        say = !b.v0 && !did.length ? "" : (!b.v0 && !over ? v.replace("还剩", "加到") : v) + (b.v0 && did.length ? `（${pct(b.now / b.v0)}）` : ""),
        fit1 = LE.measure(say, 38) < w - 20;
      q.text(say, fit1 ? x : X(Math.max(solid, 0)) + 16, ym, { s: 38, wt: 800, al: fit1 ? "center" : "left", p: ready, halo: fit1 ? 0 : 10 });
    },
    bars(q, o, t, a) {
      const g = o.g,
        C = this.cols(o, t),
        x0 = -g.w / 2 + g.rw,
        y = this.top(o),
        h = Math.min(g.rh * 0.5, 78),
        hot = (...k) => LE.hot(o, t, ...k),
        ready = clamp(a * 2 - 0.9),
        d = V(o, "done", t),
        go = n => ramp(0, 0.8, clamp(d - g.names.indexOf(n)));
      C.ks.forEach((n, c) => {
        const x = x0 + C.x[c + 1],
          w = LE.measure(n, 30);
        kit.swash(q, x + w / 2, y - g.hd / 2, w + 18, 44, hot(n));
        q.text(n, x, y - g.hd / 2, { s: 30, al: "left", c: go(n) > 0.5 ? "ink" : "lead", a: ready });
        seg(q, x - 14, y - g.hd + 12, x - 14, g.h / 2 - 8, { c: "lead", w: 2, a: 0.7 * go(n), dash: [6, 10] });
      });
      C.W.forEach((b, r) => {
        const z = C.z[r],
          ym = y + g.rh * r + h / 2 + 8,
          yt = ym + h / 2 + 24,
          R = hot(b.b.n),
          open = b.L.map(c => go(c.c.n)),
          sofar = Math.max(0, ...open);
        kit.swash(q, -g.w / 2 + (g.rw - 16) / 2, ym, g.rw - 16, 54, R);
        q.text(b.b.n, -g.w / 2 + 8, ym, { s: 32, al: "left", p: ready });
        const L = hot(b.b.left),
          all0 = hot(b.b.sn),
          w = b.end * z * ease.io(a);
        q.solid(Pen.rect(x0 + w / 2, ym, w, h, 7), { fill: q.col(L.u > 0.5 ? L.c : "flow", "soft"), p: a, w: 4.5, seed: r + 3, shade: 5 });
        if (L.u > 0 || R.u > 0) frame(q, { x: x0 + w / 2, y: ym, w, h }, L.u > R.u ? L : R);
        /* 没切时它还长在条上，切了就挪到自己那一列 */
        b.L.forEach((c, k) => {
          const e = open[k],
            col = C.ks.indexOf(c.c.n),
            pw = Math.abs(c.amt) * z,
            x = lerp(x0 + Math.min(c.from, c.to) * z * ease.io(a), x0 + C.x[col + 1], e) + pw / 2,
            H = hot(c.c.n, `${b.b.n}.${c.c.n}`);
          this.chunk(q, o, x, ym, pw, h, c.amt, g.names.indexOf(c.c.n), a, H.u > R.u ? H : R, r + k + 5);
          q.text(this.word(o, c), x0 + C.x[col + 1], yt, { s: 28, al: "left", c: c.amt < 0 ? "ok" : "bad", p: clamp(e * 3 - 2) });
        });
        frame(q, box(x0, ym - h / 2, x0 + b.v0 * z, ym + h / 2), { u: all0.u * (1 - sofar), c: all0.c }, { r: 8 });
        const all = `${b.b.sn} ${num(b.v0, 1)}${g.unit}`,
          rest = `${b.b.left} ${num(b.end, 1)}${g.unit}（${pct(b.end / (b.v0 || 1))}）`;
        q.text(sofar < 0.5 ? all : rest, x0, yt, { s: 28, al: "left", wt: 750, p: ready, a: Math.abs(1 - 2 * sofar) });
      });
    },
    steps(q, o, t, a) {
      const g = o.g,
        X = v => this.X(o, v),
        d = V(o, "done", t),
        vs = g.S.map(c => V(o, c.n, t)),
        last = vs[vs.length - 1] || 1,
        ready = clamp(a * 2 - 0.9),
        h = Math.min(g.rh * 0.66, 72);
      g.S.forEach((c, i) => {
        const y = this.top(o) + g.rh * (i + 0.5),
          u = ramp(0, 0.7, clamp(d - i)) * ease.io(a),
          was = i ? vs[i - 1] : 0,
          v = vs[i],
          gain = v - was,
          H = LE.hot(o, t, c.n),
          x1 = X(lerp(was, v, u)),
          base = Math.min(was, v);
        kit.swash(q, -g.w / 2 + (g.rw - 16) / 2, y, g.rw - 16, 50, H);
        q.text(c.n, -g.w / 2 + 6, y, { s: 32, al: "left", c: u > 0.3 ? "ink" : "lead", p: ready });
        dash(q, box(X(0), y - h / 2, X(v), y + h / 2), (1 - u) * ready * 0.8, 7);
        if (u <= 0) return;
        /* 从上一层拿货的价：浅的；这一层加上去的：绿的。卖得比进价还低，就是红的 */
        if (i) q.solid(Pen.rect((X(0) + X(base)) / 2, y, X(base) - X(0), h, 7), { fill: q.col("mute", "soft"), c: "mute", p: Math.min(1, u * 3), w: 3, shade: 0, seed: i });
        const pw = Math.abs(x1 - X(was));
        q.solid(Pen.rect((x1 + X(was)) / 2, y, Math.max(2, pw), h, 7), { fill: q.col(gain < 0 ? "bad" : i ? "ok" : "flow", "soft"), p: Math.min(1, u * 3), w: 4.5, seed: i + 4, shade: 5 });
        if (gain < 0) hatch(q, x1 + 4, y - h / 2 + 4, pw - 8, h - 8, { c: "bad", a: 0.6 });
        if (i < g.S.length - 1) q.line([[X(v), y + h / 2], [X(v), y + g.rh - h / 2]], { c: "lead", w: 2.6, dash: [7, 8], a: clamp(u * 2 - 1), rough: 0 });
        frame(q, box(X(0), y - h / 2, X(Math.max(was, v)), y + h / 2), H, { r: 9 });
        const s = i ? `${gain < 0 ? "倒贴" : "这层赚"} ${num(Math.abs(gain), 1)}${gain < 0 ? "" : `，占 ${pct(gain / last)}`}` : `占${g.S[g.S.length - 1].n} ${pct(gain / last)}`,
          sw = LE.measure(s, 28),
          price = `${num(v, 1)}${g.unit}`,
          pwid = LE.measure(price, 32) + 20,
          p = clamp(u * 3 - 2);
        /* 卖价写在条的最左头，赚多少写在那一块旁边 */
        q.text(price, X(0) + 16, y, { s: 32, al: "left", wt: 800, p });
        const inside = pw > sw + 24 && i,
          roomL = X(base) - X(0) - pwid - 20 > sw;
        q.text(s, inside ? (x1 + X(was)) / 2 : !i ? X(v) - 16 : roomL ? X(base) - 16 : X(Math.max(was, v)) + 16, y, { s: 28, al: inside ? "center" : !i || roomL ? "right" : "left", c: gain < 0 ? "bad" : i ? "ok" : "mute", p });
      });
    },
    reads(o, t) {
      if (o.g.mode === "steps") return {};
      return Object.fromEntries(this.walk(o, t).flatMap(b => {
        const p = b.b.n ? b.b.n + "." : "";
        return [[p + b.b.left, b.now], ...b.L.map(c => [p + c.c.n + ".切掉", Math.abs(c.amt)])];
      }));
    },
    tell(o, t) {
      const g = o.g,
        d = V(o, "done", t);
      if (g.mode === "steps") {
        const v = g.S.map(c => V(o, c.n, t));
        return `一层层的价：${g.S.map((c, i) => `${c.n} ${num(v[i], 1)}${g.unit}${i ? `（${v[i] < v[i - 1] ? "倒贴" : "赚"} ${num(Math.abs(v[i] - v[i - 1]), 1)}）` : ""}`).slice(0, Math.ceil(d)).join(" → ")}`;
      }
      return this.walk(o, t)
        .map(b => `${b.b.n ? b.b.n + "：" : ""}${b.b.sn} ${num(b.v0, 1)}${g.unit}，${b.L.filter(c => c.u > 0.5).map(c => `${c.c.n} ${this.word(o, c)}`).join("，") || "还没切"}，${b.b.left} ${num(b.now, 1)}${g.unit}`)
        .join("；");
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g,
        { B, S, mode } = g,
        eg = '{ "is": "slices", "start": ["出厂价", 100], "cuts": { "明扣": 8, "搭赠": "10%" }, "left": "到手", "unit": "元" }';
      if (mode === "steps") {
        if (S.length < 2) return say("error", 'steps 至少写两层价：{ "出厂价": 60, "一批价": 68, "零售价": 100 }');
        for (const [n, v] of Object.entries(s.steps)) if (!isNum(cell(v))) say("error", `“${n}”要写成一个数，写的是“${v}”`);
        if (S.length > 6) say("warn", `${S.length} 层价太挤，留最要紧的五六层`);
      } else if (!B.length || B.some(b => !b.C.length)) return say("error", `没写切哪几刀：${eg}`);
      for (const b of B) {
        const at = b.n ? `“${b.n}”` : "";
        for (const c of b.C) {
          if (c.src != null) say("error", `${at}“${c.n}”看不懂：“${c.src}”。写成 8、"8%"（切当时剩下的）或 "8% of ${b.sn || "起点名"}"（切最初的）`);
          if (c.of && c.of !== b.sn) say("error", `${at}“${c.n}”写的是 of ${c.of}，只能写起点的名字：of ${b.sn || "（先写上 start）"}`);
        }
        const all = [b.sn, b.left, ...b.C.map(c => c.n)],
          twin = all.find((n, i) => n && all.indexOf(n) !== i);
        if (twin) say("error", `${at}“${twin}”出现了两次，点名点不清：换个叫法`);
      }
      if (mode === "bars" && B.length > 4) say("warn", `${B.length} 条并排太挤，留三四条最说明问题的`);
      if (mode === "one" && g.names.length > 7) say("warn", `${g.names.length} 刀太碎，小的并成“其他”`);
      oddWords(say, [...S.map(c => c.n), ...B.flatMap(b => [b.n, b.sn, b.left]), ...g.names].filter(Boolean));
      if (["done", "share", "t"].some(k => [...S.map(c => c.n), ...g.names].includes(k))) say("error", "名字不能叫 done、share、t，这几个是旋钮");
      const low = mode === "steps" ? 0 : Math.min(...this.walk(o, 1e9).flatMap(b => b.L.map(c => c.to)));
      if (low < 0 && !B.some(b => b.C.some(c => c.sg < 0))) say("warn", `切过头了，剩下是 ${num(low, 1)}：数写对了吗？按百分比切的要带 %`);
      const top = Math.max(...o.tr.done.k.map(k => +k.to || 0));
      if (top > (mode === "steps" ? S.length : g.names.length)) say("warn", `一共只有 ${mode === "steps" ? S.length : g.names.length} 刀，done 拧到了 ${top}`);
      if (used(film, o, "share") && mode !== "bars") say("warn", "share 只在几条并排（bars）时有用");
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
