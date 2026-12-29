/* Live Explainer v2 · 16 一段文字、一群人、一张外来的图
 *   passage  把一段真的原文拆开看：长难句、法条、合同、论证、古文、命令
 *   crowd    一群点，每个只守一两条规矩，整群自己长出曲线：传染、从众、生态、化学平衡、扩散
 *   picture  剧本给几条 SVG 路径当底图，这里负责用手绘的线画出来、点亮、标注、流动、遮住
 * 三样都一样：剧本只给原始材料。主干念出来是什么、结果成不成立、曲线长什么样、标签放哪，全在这里算 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, rng, Pen, part, kit } = LE,
    V = (o, n, t) => o.tr[n].at(t),
    sm = u => ease.io(clamp(u)),
    wide = (s, f) => LE.measure(String(s), f),
    sum = L => L.reduce((a, b) => a + b, 0),
    obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : null),
    HUES = ["ink", "mute", "key", "flow", "bad", "ok"];
  /* 名字要能写进动作里：带空格和点的，点不到 */
  const named = (names, say, what) => {
    for (const n of names) if (/[\s.+,，、>#]/.test(n)) say("error", `${what}的名字“${n}”里别带空格、点、逗号和 + > #，不然动作里点不到它`);
  };
  const tinted = (v, say, k) => {
    if (v && !HUES.includes(v)) say("error", `${k} 的 tint 写的是“${v}”，只有这几种：${HUES.filter(h => h !== "key").join(" ")}`);
    if (v === "key") say("warn", `${k} 用了橙色 key，可橙色是“正在讲到”的意思，会分不清：换成 flow、ok、bad、ink 或 mute`);
  };
  /* 这个旋钮有没有人拧：剧本里拧过，有 knobs 带着它，或者接着别的图的数 */
  const used = (o, film, p) => o.tr[p] && (o.tr[p].k.length > 1 || !!o.tr[p].fed || film.order.some(k => (k.drives || []).some(d => d.o === o && d.prop === p)));
  /* 两种颜色之间的过渡色，字从墨色退成灰色时用 */
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const blend = (q, a, b, u, kind) => {
    const [x, y] = [q.col(a, kind), q.col(b, kind)];
    if (u <= 0 || x === y) return x;
    if (u >= 1) return y;
    const [m, n] = [rgb(x), rgb(y)];
    return `rgb(${m.map((v, i) => Math.round(lerp(v, n[i], u))).join(",")})`;
  };
  const cubic = (a, b, c, d, n = 24) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n,
        u = 1 - t,
        k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      return [0, 1].map(j => k[0] * a[j] + k[1] * b[j] + k[2] * c[j] + k[3] * d[j]);
    });
  /* 横着出去、横着进来的一根 S 形线 */
  const swing = (a, b) => cubic(a, [lerp(a[0], b[0], 0.5), a[1]], [lerp(a[0], b[0], 0.5), b[1]], b);
  /* 折线变成一串匀称的点：拐角先削圆，箭头也能匀速长出来 */
  const evenly = (V, d = 13) => {
    const P = [V[0]],
      off = (a, b) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          u = Math.min(17, l / 2) / l;
        return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
      };
    for (let i = 1; i < V.length - 1; i++) P.push(...Pen.curve(off(V[i], V[i - 1]), off(V[i], V[i + 1]), 0, 4).map((p, j) => (j % 4 ? [lerp(p[0], V[i][0], 0.5 - Math.abs(j - 2) * 0.12), lerp(p[1], V[i][1], 0.5 - Math.abs(j - 2) * 0.12)] : p)));
    P.push(V[V.length - 1]);
    const out = [P[0]];
    for (let i = 1; i < P.length; i++) {
      const [a, b] = [P[i - 1], P[i]],
        n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / d));
      for (let j = 1; j <= n; j++) out.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n)]);
    }
    return out;
  };
  /* 一排字互相推开，谁也不压谁。L = [{ x, w }]，按 x 排好 */
  const apart = (L, a, b, gap) => {
    for (let it = 0; it < 40; it++) {
      let moved = false;
      for (let i = 1; i < L.length; i++) {
        const d = (L[i].w + L[i - 1].w) / 2 + gap - (L[i].x - L[i - 1].x);
        if (d > 0.5) {
          L[i - 1].x -= d / 2;
          L[i].x += d / 2;
          moved = true;
        }
      }
      for (const l of L) l.x = clamp(l.x, a + l.w / 2, Math.max(a + l.w / 2, b - l.w / 2));
      if (!moved) break;
    }
  };
  const around = L => {
    const a = Math.min(...L.map(b => b[0])),
      b = Math.min(...L.map(b => b[1])),
      c = Math.max(...L.map(b => b[2])),
      d = Math.max(...L.map(b => b[3]));
    return { x: (a + c) / 2, y: (b + d) / 2, w: c - a, h: d - b };
  };

  /* ═════ 一、passage：一段真的文字，拆开看 ═════
   * 每个词有三个座位：原文里的、只剩主干时的、一块一行散开时的。strip 和 split 只是在三个座位之间走 */
  const OPEN = /^[（《「『“‘(\[{【]+$/,
    SHUT = /^[，。、；：！？）》」』”’…—,.;:!?)\]}】%]+$/,
    LAST = /[。！？!?.；;]$/;
  /* 在原文里找这一段。找不到时说得出从哪个字开始对不上 */
  const seek = (text, want, k, bad) => {
    const [, w0, nth] = String(want == null ? "" : want).match(/^([\s\S]*?)(?:#(\d+))?$/),
      w = w0.trim();
    if (!w) return bad.push(["error", `“${k}”后面没写原文里的哪一段`]), null;
    const cut = (a, b) => /\w/.test(a || "") && /\w/.test(b || ""), // “is” 不能认到 “This” 里去
      hits = [],
      loose = [];
    for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) (cut(text[i - 1], w[0]) || cut(w[w.length - 1], text[i + w.length]) ? loose : hits).push(i);
    const L = hits.length ? hits : loose,
      n = +nth || 1;
    if (L.length >= n) return [L[n - 1], L[n - 1] + w.length];
    if (L.length) bad.push(["error", `“${k}”要的是第 ${n} 个“${w}”，原文里只有 ${L.length} 个`]);
    else {
      let p = w.length;
      while (p && !text.includes(w.slice(0, p))) p--;
      bad.push(["error", `原文里找不到“${k}”写的“${w}”。${p > 1 ? `抄到“${w.slice(0, p)}”还对得上，后面就不一样了；` : ""}要从 text 里一字不差地抄，标点和大小写也算`]);
    }
    return null;
  };
  const line = s => {
    const m = String(s).match(/^\s*(.+?)\s*(?:->|→|=>)\s*(.+?)\s*(?:[:：]\s*(.*?)\s*)?$/);
    return m && { from: m[1], to: m[2], t: m[3] || "" };
  };
  const names = v => (Array.isArray(v) ? v.map(String) : v ? String(v).split(/[\s,，、]+/) : []);
  const read = s => {
    const text = String(s.text || "").trim(),
      bad = [],
      zh = /[\u3400-\u9fff]/.test(text),
      solo = c => c.charCodeAt(0) > 0x2e80 || (zh && /[“”‘’—…·]/.test(c)),
      M = obj(s.means) || {},
      C = Object.entries(obj(s.chunks) || {})
        .map(([k, v]) => {
          const o = obj(v) || { of: v };
          return { k, spans: [].concat(o.of).map(p => seek(text, p, k, bad)).filter(Boolean), tint: o.tint, means: String(o.means || M[k] || "") };
        })
        .filter(c => c.spans.length);
    for (const c of C) c.n = sum(c.spans.map(p => p[1] - p[0]));
    const has = (c, i) => c.spans.some(p => p[0] <= i && i < p[1]),
      edge = new Set(C.flatMap(c => c.spans.flat())),
      T = [];
    for (let i = 0, sp = false, nl = false; i < text.length; ) {
      if (/\s/.test(text[i])) {
        sp = true;
        nl = nl || text[i++] === "\n";
        continue;
      }
      let j = i + 1;
      if (!solo(text[i])) while (j < text.length && !/\s/.test(text[j]) && !solo(text[j]) && !edge.has(j)) j++;
      const w = text.slice(i, j),
        own = C.filter(c => has(c, i)).sort((a, b) => a.n - b.n || C.indexOf(b) - C.indexOf(a))[0] || null;
      T.push({ s: w, i: T.length, w: wide(w, 1), sp, nl, own, zh: solo(w[0]), shut: SHUT.test(w), open: OPEN.test(w), a: i });
      sp = nl = false;
      i = j;
    }
    /* 谁套在谁里面 */
    for (const c of C) {
      c.all = T.filter(t => has(c, t.a)).map(t => t.i);
      c.own = T.filter(t => t.own === c).map(t => t.i);
      c.up = C.filter(d => d !== c && (d.n > c.n || (d.n === c.n && C.indexOf(d) < C.indexOf(c))) && has(d, c.spans[0][0])).sort((a, b) => a.n - b.n)[0] || null;
      for (const d of C) if (C.indexOf(d) > C.indexOf(c)) {
        const both = T.filter(t => has(c, t.a) && has(d, t.a)).length,
          size = x => T.filter(t => has(x, t.a)).length;
        if (both && both < size(c) && both < size(d)) bad.push(["error", `“${c.k}”和“${d.k}”叠了一截，谁也没包住谁：两块要么分开，要么一块整个在另一块里面`]);
      }
    }
    const main = names(s.main);
    for (const c of C) {
      c.main = main.includes(c.k);
      for (let u = c.up; u; u = u.up) c.deep = (c.deep || 0) + 1;
    }
    /* 主干之外的都是枝叶。标点跟着它两边走：两边都留，它就留 */
    const near = (i, d) => {
      for (let j = i + d; T[j]; j += d) if (!T[j].shut && !T[j].open) return T[j];
      return null;
    };
    for (const t of T) t.leaf = main.length > 0 && !(t.own && t.own.main);
    for (const t of T)
      if (t.leaf && !t.own && (t.shut || t.open)) {
        const [a, b] = [near(t.i, -1), near(t.i, 1)];
        t.loose = true;
        t.leaf = !((!b && LAST.test(t.s)) || (a && b && !a.leaf && !b.leaf && T.slice(a.i, b.i).every(x => !x.leaf || x.shut || x.open)));
      }
    const arcs = [].concat(s.arcs || []).map(x => Object.assign(line(x) || {}, { src: String(x) }));
    return { text, bad, C, T, zh, main, arcs, by: k => C.find(c => c.k === k), ifs: names(s.if), then: s.then ? String(s.then) : "" };
  };
  const spine = R => {
    let out = "";
    for (const t of R.T) if (!t.leaf) out += (out && !t.shut && (t.sp || (!t.zh && /\w$/.test(out))) ? " " : "") + t.s;
    return out;
  };
  /* 把一串词排成几行：英文按词折，中文按字折，标点不落在行首。返回每个词的左边 x 和第几行。hole 里的词后面空出一个省略号 */
  const flow = (T, ids, fs, W, hole = []) => {
    const at = new Map(),
      ends = [0];
    let x = 0,
      l = 0,
      over = false;
    const gap = (j, i) => (j == null ? 0 : T[i].sp || (i !== j + 1 && !T[i].zh && !T[j].zh && !T[i].shut) ? 0.28 : T[i].own !== T[j].own && !T[i].shut && !T[j].open ? 0.24 : 0) * fs + (hole.includes(j) ? fs : 0);
    for (let n = 0; n < ids.length; ) {
      let m = n + 1;
      while (m < ids.length && (T[ids[m]].shut || T[ids[m - 1]].open || (ids[m] === ids[m - 1] + 1 && !T[ids[m]].sp && !T[ids[m]].zh && !T[ids[m - 1]].zh))) m++;
      const G = ids.slice(n, m),
        w = sum(G.map((i, k) => T[i].w * fs + (k ? gap(G[k - 1], i) : 0))),
        d = x ? gap(ids[n - 1], ids[n]) : 0;
      if (x && (x + d + w > W || T[ids[n]].nl)) {
        l++;
        x = 0;
      } else x += d;
      over = over || w > W;
      G.forEach((i, k) => {
        if (k) x += gap(G[k - 1], i);
        at.set(i, { x, l });
        x += T[i].w * fs;
      });
      ends[l] = x;
      n = m;
    }
    return { at, n: ends.length, ends, over };
  };
  /* 一块字占着的几截：同一行、挨着的算一截 */
  const runs = (T, ids, P) => {
    const out = [];
    for (const i of ids) {
      const p = P[i],
        w = T[i].w * p.s,
        r = out[out.length - 1];
      if (r && Math.abs(r.y - p.y) < 3 && p.x - r.x1 < p.s * 0.75 && p.x - r.x1 > -p.s * 0.3) {
        r.x1 = p.x + w;
        r.b = i;
      } else out.push({ x0: p.x, x1: p.x + w, y: p.y, s: p.s, a: i, b: i });
    }
    return out;
  };
  const LAB = 28, // 身份的字号
    ROW = 47; // 一层底线带一行身份，占多高
  /* 原样排：每行上面给弧线留地方，下面给底线和身份留地方 */
  const seat = (R, ids, C, fs, x0, W, arcs) => {
    const F = flow(R.T, ids, fs, W),
      in0 = x0 + Math.max(0, W - Math.max(...F.ends)) / 2,
      set = new Set(ids),
      lv = new Map(),
      roof = Array(F.n).fill(6),
      foot = Array(F.n).fill(14),
      P = {},
      L = new Map(),
      A = [];
    for (const i of ids) P[i] = { x: in0 + F.at.get(i).x, y: F.at.get(i).l * 1e4, s: fs };
    for (const c of C.slice().sort((a, b) => (b.deep || 0) - (a.deep || 0))) {
      const rs = runs(R.T, c.all.filter(i => set.has(i)), P);
      if (!rs.length) continue;
      const r = rs.reduce((a, b) => (b.x1 - b.x0 > a.x1 - a.x0 + 1 ? b : a)),
        l = r.y / 1e4;
      /* 底线排在第几层：这一行里套着几层，就往下让几层 */
      for (const q of rs) {
        const n = q.y / 1e4,
          v = Math.max(-1, ...C.filter(d => d.up === c).map(d => (lv.get(d) || [])[n] ?? -1)) + 1;
        lv.set(c, Object.assign(lv.get(c) || [], { [n]: Math.max(v, (lv.get(c) || [])[n] || 0) }));
      }
      for (const q of rs) foot[q.y / 1e4] = Math.max(foot[q.y / 1e4], lv.get(c)[q.y / 1e4] * ROW + (q === r ? ROW + 14 : 18));
      L.set(c, { l, x: (r.x0 + r.x1) / 2, w: wide(c.k, LAB), lv: lv.get(c)[l], s: LAB });
    }
    for (let l = 0; l < F.n; l++)
      for (let v = 0; v < 6; v++) {
        const same = [...L.values()].filter(q => q.l === l && q.lv === v).sort((a, b) => a.x - b.x);
        if (same.length > 1) apart(same, x0 - 10, x0 + W + 10, 16);
      }
    /* 弧线：同一行的直接拱过去；隔着行的，从边上绕，不压字 */
    const own = c => runs(R.T, c.own.filter(i => set.has(i)), P);
    for (const a of arcs) {
      const [c, d] = [R.by(a.from), R.by(a.to)];
      if (!c || !d || c === d) continue;
      let best = null;
      for (const u of own(c))
        for (const v of own(d)) {
          const far = Math.max(u.a - v.b, v.a - u.b); // 从句挂在紧挨着它的那个词上；前后都挨着，认前面那个
          if (!best || far < best.far) best = { far, u, v };
        }
      if (!best) continue;
      const mid = r => (r.x0 + r.x1) / 2,
        lean = (r, to) => mid(r) + Math.sign(to - mid(r)) * Math.min(36, (r.x1 - r.x0) / 4), // 两头都朝着对方偏一点：一进一出就不挤在同一点
        [l0, l1] = [best.u.y / 1e4, best.v.y / 1e4],
        side = mid(best.u) + mid(best.v) < 2 * x0 + W ? x0 - 26 : x0 + W + 26,
        [xa, xb] = [lean(best.u, l0 === l1 ? mid(best.v) : side), lean(best.v, l0 === l1 ? mid(best.u) : side)],
        lw = wide(a.t, 26),
        g = { a, l0, l1, xa, xb, side, lw };
      if (l0 === l1) g.spans = [[l0, Math.min(xa, xb, (xa + xb - lw) / 2) - 8, Math.max(xa, xb, (xa + xb + lw) / 2) + 8]];
      else g.spans = [[l0, Math.min(xa, side), Math.max(xa, side)], [l1, Math.min(xb, side), Math.max(xb, side)]];
      A.push(g);
    }
    A.sort((a, b) => sum(a.spans.map(p => p[2] - p[1])) - sum(b.spans.map(p => p[2] - p[1])));
    A.forEach((g, n) => {
      g.lane = 0;
      for (let ok = false; !ok; ) {
        ok = !A.slice(0, n).some(h => h.lane === g.lane && h.spans.some(p => g.spans.some(r => r[0] === p[0] && r[1] < p[2] && p[1] < r[2])));
        if (!ok) g.lane++;
      }
      for (const p of g.spans) roof[p[0]] = Math.max(roof[p[0]], g.lane * 58 + 24 + (g.a.t ? 40 : 10));
    });
    let y = 0;
    const cy = roof.map((r, l) => {
      const c = y + r + fs * 0.6;
      y = c + fs * 0.6 + foot[l] + 8;
      return c;
    });
    for (const i of ids) P[i].y = cy[F.at.get(i).l];
    for (const q of L.values()) q.y = cy[q.l] + fs * 0.62 + q.lv * ROW + 9 + LAB * 0.6;
    for (const g of A) {
      const up = l => cy[l] - fs * 0.6 - 24 - g.lane * 58,
        top = l => cy[l] - fs * 0.6;
      if (g.l0 === g.l1) {
        const H = (top(g.l0) - up(g.l0)) * 1.33;
        g.P = cubic([g.xa, top(g.l0)], [g.xa, top(g.l0) - H], [g.xb, top(g.l0) - H], [g.xb, top(g.l0)], 30);
        g.at = [(g.xa + g.xb) / 2, up(g.l0) - 20];
      } else {
        g.P = evenly([[g.xa, top(g.l0)], [g.xa, up(g.l0)], [g.side, up(g.l0)], [g.side, up(g.l1)], [g.xb, up(g.l1)], [g.xb, top(g.l1)]]);
        const at0 = Math.abs(g.xa - g.side) > Math.abs(g.xb - g.side),
          m = ((at0 ? g.xa : g.xb) + g.side) / 2;
        g.at = [clamp(m, x0 + g.lw / 2 - 20, x0 + W - g.lw / 2 + 20), up(at0 ? g.l0 : g.l1) - 20];
      }
    }
    return { P, L, A, h: y, over: F.over, lone: F.n > 1 && F.ends[F.n - 1] < fs * 2.7, cy, lv, l: i => (F.at.get(i) || { l: 0 }).l };
  };
  /* 只剩主干：主干重新连成一句，枝叶缩小了挂在上面，一根细线指着它本来插在哪 */
  const bare = (R, C, fs, x0, W) => {
    const main = R.T.filter(t => !t.leaf).map(t => t.i),
      M = seat(R, main, C.filter(c => c.main), fs, x0, W, []),
      G = [];
    let last = null;
    for (const t of R.T) {
      if (!t.leaf || t.loose) continue;
      let c = t.own;
      while (c && c.up && !c.up.main) c = c.up;
      if (last && last.c === c && (c || last.ids[last.ids.length - 1] === t.i - 1)) last.ids.push(t.i);
      else G.push((last = { c, ids: [t.i] }));
    }
    const small = Math.max(24, Math.min(30, fs * 0.56)),
      many = G.length > 6,
      per = many ? W * 0.45 : (W - 30 * (G.length - 1)) / Math.max(1, G.length),
      P = Object.assign({}, M.P),
      L = new Map(M.L);
    for (const g of G) {
      g.F = flow(R.T, g.ids, small, Math.max(110, per));
      g.w = Math.max(...g.F.ends, g.c ? wide(g.c.k, 24) : 0);
      g.h = g.F.n * small * 1.25 + (g.c ? 36 : 6);
      const pre = main.filter(i => i < g.ids[0]).pop(),
        nxt = main.find(i => i > g.ids[0]),
        q = P[pre != null ? pre : nxt];
      if (q) g.pin = [pre != null ? q.x + R.T[pre].w * fs + fs * 0.13 : q.x - 8, q.y];
      g.x = g.pin && q.y === M.cy[0] ? g.pin[0] : x0 + W / 2;
    }
    let h = 0;
    for (let n = 0, rows = many ? Math.ceil(G.length / 6) : 1; n < rows; n++) {
      const row = many ? G.slice(n * 6, n * 6 + 6) : G,
        tall = Math.max(0, ...row.map(g => g.h));
      if (!many) apart(row, x0, x0 + W, 30);
      else row.reduce((x, g) => ((g.x = x + g.w / 2), x + g.w + 34), x0);
      for (const g of row) {
        const y = h + tall - g.h;
        for (const i of g.ids) P[i] = { x: g.x - g.F.ends[g.F.at.get(i).l] / 2 + g.F.at.get(i).x, y: y + small * (0.62 + g.F.at.get(i).l * 1.25), s: small };
        if (g.c) L.set(g.c, { x: g.x, y: h + tall - 16, s: 24, lv: 0 });
        g.from = [g.x, h + tall + 4];
      }
      h += tall + 16;
    }
    const d = G.length ? h + 34 : 0;
    for (const i of main) P[i] = { x: P[i].x, y: P[i].y + d, s: fs };
    for (const c of M.L.keys()) L.set(c, Object.assign({}, M.L.get(c), { y: M.L.get(c).y + d }));
    const hang = many ? [] : G.filter(g => g.pin && g.pin[1] === M.cy[0]).map(g => ({ g, P: cubic(g.from, [g.from[0], g.from[1] + 22], [g.pin[0], g.pin[1] + d - fs * 0.6 - 30], [g.pin[0], g.pin[1] + d - fs * 0.52], 14) }));
    return { P, L, hang, h: d + M.h, lv: M.lv, l: M.l };
  };
  /* 一块一行：左边是它的身份，中间原文，右边它管什么。套在里面的往里缩，外面那块在它的位置上留个省略号 */
  const rows = (R, x0, W, Rw, most) => {
    const lw = Math.min(W * 0.26, Math.max(0, ...R.C.map(c => wide(c.k, LAB) + 24))),
      T = R.T,
      list = [],
      walk = (up, a) => {
        for (const c of R.C.filter(c => c.up === up).sort((p, q) => p.spans[0][0] - q.spans[0][0])) {
          list.push({ c, ids: c.own.slice(), at: c.spans[0][0] });
          walk(c);
        }
      };
    walk(null);
    /* 没归类的词和标点，灰着接在前一块后面；一行行念下来，还是整句原文 */
    for (const t of T)
      if (!t.own) {
        const r = list.find(r => r.ids.includes(t.i - 1)) || list[0];
        if (r) r.ids.splice(r.ids.indexOf(t.i - 1) + 1, 0, t.i);
      }
    let out;
    for (let fs = 42; fs >= 26; fs -= 2) {
      const P = {},
        L = new Map(),
        dots = [];
      let y = 0;
      for (const r of list) {
        /* 外面那块断开的地方 */
        const cut = r.c ? R.C.filter(c => c.up === r.c).map(c => r.ids.filter(i => i < c.all[0]).pop()).filter(p => p != null) : [],
          x = x0 + lw + (r.c ? r.c.deep || 0 : 0) * 34,
          F = flow(T, r.ids, fs, x0 + W - x - (cut.length ? fs : 0), cut),
          m = r.c && r.c.means && Rw ? LE.wrap(r.c.means, 28, Rw) : [],
          h = Math.max(F.n * fs * 1.32, m.length * 37) + 20,
          t0 = y + (h - F.n * fs * 1.32) / 2;
        for (const i of r.ids) P[i] = { x: x + F.at.get(i).x, y: t0 + fs * (0.64 + F.at.get(i).l * 1.32), s: fs };
        if (r.c) L.set(r.c, { x: x - 14 - wide(r.c.k, LAB) / 2, y: t0 + fs * 0.66, s: LAB, lv: 0 });
        dots.push(...cut);
        Object.assign(r, { y: y + h / 2, x1: x + Math.max(...F.ends.map((e, l) => e + (l === F.n - 1 && cut.includes(r.ids[r.ids.length - 1]) ? fs : 0))) });
        y += h;
      }
      out = { P, L, h: y, dots, list: list.map(r => Object.assign({}, r)), fs, lw };
      if (y <= most) break;
    }
    return out;
  };
  /* 几个条件 → 闸 → 结果。没说出口的那条，露出来时把下面的往下推 */
  const panel = (R, s, x0, W) => {
    const fs = W < 330 ? 27 : 30,
      cell = (k, sub, hid) => {
        const L = sub ? LE.wrap(sub, 24, W - 112).slice(0, 2) : [];
        if (L.join("").length < (sub || "").length) L[L.length - 1] = L[L.length - 1].slice(0, -1) + "…";
        const n = LE.wrap(k, fs, W - 104);
        return { k, n, L, hid, h: n.length * fs * 1.25 + L.length * 32 + 26 };
      },
      say = k => (R.by(k) ? R.by(k).means || R.by(k).spans.map(p => R.text.slice(p[0], p[1])).join(" … ") : ""),
      B = R.ifs.map(k => cell(k, say(k)));
    if (s.hidden) B.push(Object.assign(cell(String(s.hidden), "", true), { k: "hidden" }));
    let y = 0;
    for (const b of B) {
      b.y = y + b.h / 2;
      y += b.h + 16;
    }
    const end = cell(R.then || "结果", R.then ? say(R.then) : "");
    return { x: x0 + W / 2, W, fs, B, end, y, bus: x0 + W - 12, h: y + 118 + end.h };
  };
  part("passage", {
    glow: true,
    z: 1,
    grow: 1.7,
    pace: { strip: 1.9, split: 1.9, ok: 0.8 },
    inline: { w: 700, h: 500 },
    make(s) {
      const R = read(s),
        law = R.ifs.length > 0,
        W = s.w || (law ? 1280 : 1200),
        most = (s.h || 640) - (s.t ? 56 : 0),
        pw = law ? Math.min(430, W * 0.38) : 0,
        cross = R.arcs.length ? 40 : 12,
        tw = W - (law ? pw + 60 : 0) - cross * 2,
        x0 = -W / 2 + cross,
        ids = R.T.map(t => t.i),
        right = !law && R.C.some(c => c.means),
        Rw = right ? W * 0.34 : 0,
        pan = law ? panel(R, s, W / 2 - pw, pw) : null;
      let A, B, fs,
        spare = null;
      for (fs = s.fs || (W < 900 ? 46 : 58); ; fs -= 2) {
        A = seat(R, ids, R.C, fs, x0, tw, R.arcs);
        B = bare(R, R.C, fs, x0, tw);
        const ok = !A.over && Math.max(A.h, B.h) <= most;
        if (ok && !A.lone) break;
        if (ok && !spare) spare = [A, B, fs]; // 最后一行只剩一两个字：再小一点试试，收不回来就算了
        if (fs <= 28 || (spare && spare[2] - fs > 7)) {
          if (spare) [A, B, fs] = spare;
          break;
        }
      }
      const C = rows(R, -W / 2 + 6, W - 12 - (law ? pw + 60 : right ? Rw + 74 : 0), Rw, most),
        tall = Math.max(A.h, B.h, C.h, pan ? pan.h : 0, 60),
        h = tall + (s.t ? 56 : 0),
        top = -h / 2 + (s.t ? 56 : 0);
      /* 三种样子各自在画框里上下居中 */
      for (const S of [A, B, C]) S.dy = top + (tall - S.h) / 2;
      if (pan) pan.dy = top + (tall - pan.h) / 2;
      const props = { strip: 0, split: 0 },
        ok = obj(s.ok) || {};
      for (const c of R.C) props[c.k + ".on"] = 1;
      const sure = v => (v == null ? 1 : v === "?" ? 0.5 : +v); // 问号是还不知道：不打勾也不打叉
      for (const k of R.ifs) props[k + ".ok"] = sure(ok[k]);
      if (s.hidden) Object.assign(props, { "hidden.on": 0, "hidden.ok": sure(ok.hidden) });
      return { w: W, h, fs: 24, big: fs, R, A, B, C, pan, props, right: W / 2 - Rw, Rw, top };
    },
    hears(s) {
      const out = [];
      for (const [k, v] of Object.entries(obj(s.chunks) || {})) {
        out.push([k, k]);
        for (const x of [].concat(obj(v) ? v.of : v)) if (typeof x === "string" && !x.includes("#")) out.push([x, k]);
      }
      if (s.hidden) out.push([String(s.hidden), "hidden"]);
      for (const a of [].concat(s.arcs || []).map(line)) if (a && a.t) out.push([a.t, a.from + ">" + a.to]);
      return out;
    },
    lights: (o, p) => p.replace(/^(strip|split)$|\.(ok|on)$/, ""),
    spots: o => o.g.R.C.map(c => c.k).concat(o.g.R.arcs.map(a => a.from + ">" + a.to), o.g.pan ? ["闸", "结果"] : [], o.spec.hidden ? ["hidden"] : []),
    /* 每个词此刻坐在哪 */
    now(o, t) {
      const { A, B, C, R } = o.g,
        u = V(o, "strip", t),
        v = V(o, "split", t);
      /* 先上下分开，再左右靠拢，半路上字才不叠在一起；枝叶先走，主干后合上 */
      const vy = step(0, 0.62, v),
        vx = step(0.38, 1, v),
        at = (a, b, c, leaf) => {
          const w = leaf ? step(0, 0.65, u) : step(0.3, 1, u);
          return { x: lerp(lerp(a.x, b.x, w), c.x, vx), y: lerp(lerp(a.y + A.dy, b.y + B.dy, w), c.y + C.dy, vy), s: lerp(lerp(a.s, b.s, w), c.s, vx) };
        };
      const P = R.T.map(q => {
        const a = A.P[q.i],
          b = B.P[q.i];
        return at(a, b || Object.assign({}, a, { s: a.s * 0.6 }), C.P[q.i] || a, q.leaf);
      });
      const L = new Map(
        R.C.map(c => {
          const a = A.L.get(c),
            b = B.L.get(c) || a,
            d = C.L.get(c);
          return [c, Object.assign(at(a, b, d, !c.main), { w: wide(c.k, LAB) })];
        }),
      );
      return { P, L, u, v };
    },
    /* 条件到结果：每一条满足了几成，过不过得了闸 */
    law(o, t) {
      const { R, pan } = o.g,
        k = o.spec.hidden ? V(o, "hidden.on", t) : 0,
        ok = b => V(o, b.k + ".ok", t),
        L = R.ifs.map(x => clamp(V(o, x + ".ok", t))),
        any = o.spec.join === "or",
        base = any ? Math.max(...L) : Math.min(...L),
        out = o.spec.hidden ? lerp(base, Math.min(base, clamp(ok({ k: "hidden" }))), k) : base,
        hb = pan.B.find(b => b.hid),
        gate = pan.dy + pan.y + 30 - (hb ? (hb.h + 16) * (1 - k) : 0);
      return { out, any, k, ok, gate, end: gate + 88 + pan.end.h / 2 };
    },
    box(o, key, t) {
      const { R, A, pan } = o.g;
      if (pan && (key === "闸" || key === "gate")) return { x: pan.x, y: this.law(o, t).gate, w: 260, h: 60 };
      if (pan && (key === "结果" || (key === R.then && !R.by(key)))) return { x: pan.x, y: this.law(o, t).end, w: pan.W, h: pan.end.h };
      if (o.spec.hidden && (key === "hidden" || key === o.spec.hidden)) {
        const b = pan && pan.B.find(b => b.hid);
        return b ? { x: pan.x, y: pan.dy + b.y, w: pan.W, h: b.h } : null;
      }
      const g = A.A.find(g => key === g.a.from + ">" + g.a.to);
      if (g) return around([...g.P.map(p => [p[0], p[1] + A.dy, p[0], p[1] + A.dy]), [g.at[0] - g.lw / 2, g.at[1] + A.dy - 16, g.at[0] + g.lw / 2, g.at[1] + A.dy + 16]]);
      const c = R.by(key);
      if (!c) return null;
      const { P, L, v } = this.now(o, t),
        q = L.get(c),
        r = runs(R.T, v > 0.5 ? c.own : c.all, P).map(r => [r.x0 - 4, r.y - r.s * 0.6, r.x1 + 4, r.y + r.s * 0.66]);
      return around(r.concat([[q.x - q.w / 2, q.y - 18, q.x + q.w / 2, q.y + 18]]));
    },
    /* 有条件和结果的，线接在右边那一格上，不横穿原文 */
    plug(o, key, t) {
      const { R, pan } = o.g,
        b = pan && pan.B.find(b => b.k === key);
      return b || (pan && key === R.then) ? { x: pan.x - 17, y: b ? pan.dy + b.y : this.law(o, t).end, w: pan.W - 34, h: (b || pan.end).h } : null;
    },
    reads(o, t) {
      if (!o.g.pan) return {};
      const w = this.law(o, t);
      return { 成立: w.out, 满足几条: sum(o.g.pan.B.map(b => clamp(w.ok(b)) * (b.hid ? w.k : 1))) };
    },
    draw(q, o, t, a) {
      const g = o.g,
        { R, A, B, C, pan } = g,
        { P, L, u, v } = this.now(o, t),
        N = R.T.length,
        any = LE.anyHot(o, t),
        on = c => V(o, c.k + ".on", t) * clamp(a * 3.2 - 1.5),
        hot = c => LE.hot(o, t, c.k),
        hue = c => c.tint || (c.main || !R.main.length ? "ink" : "mute"),
        bold = c => c.main || !R.main.length;
      kit.title(q, o, 0, -g.h / 2 + 24, t, a);
      /* 底色、底线：外面的先画，里面的压在上头 */
      const order = R.C.slice().sort((x, y) => (x.deep || 0) - (y.deep || 0));
      for (const c of order) {
        const k = on(c),
          h = hot(c);
        if (k <= 0) continue;
        for (const r of runs(R.T, h.u > 0 && v < 0.5 ? c.all : c.own, P)) {
          const pts = Pen.rect((r.x0 + r.x1) / 2, r.y, (r.x1 - r.x0 + 10) * sm(k), r.s * 1.14, 8);
          q.fill(pts, { c: q.col(c.tint || (bold(c) ? "ink" : "mute"), "soft"), a: 0.85 });
          q.fill(pts, { c: q.col(h.c, "soft"), a: h.u });
        }
      }
      for (const c of order) {
        const k = on(c),
          h = hot(c),
          kid = c.all.filter(i => !c.own.includes(i)),
          w = bold(c) ? 5.5 : 3.4;
        if (k <= 0) continue;
        const under = (ids, al) => {
          if (al <= 0) return;
          for (const r of runs(R.T, ids, P)) {
            const lv = S => (S.lv.get(c) || [])[S.l(r.a)] || 0,
              y = r.y + r.s * 0.62 + lerp(lerp(lv(A), lv(B), u), 0, v) * ROW,
              pts = evenly([[r.x0, y], [Math.max(r.x0 + 6, r.x1), y]], 40);
            q.line(pts, { c: hue(c), w, p: sm(k), a: al * (1 - h.u), seed: c.n + 3, rough: 0.8 });
            q.line(pts, { c: h.c, w: w + 1.5, p: sm(k), a: al * h.u, seed: c.n + 3, rough: 0.8 });
          }
        };
        if (v <= 0) under(c.all, 1);
        else {
          under(c.own, 1);
          under(kid, 1 - v * 4);
        }
        const l = L.get(c),
          lost = c.main ? 0 : R.main.length && c.up && !c.up.main ? u * (1 - v) : 0; // 枝叶里再套的，缩起来以后就不标身份了
        q.text(c.k, l.x, l.y, { s: l.s, c: h.u > 0.5 ? h.c : c.tint || (bold(c) ? "ink" : "mute"), wt: bold(c) ? 800 : 700, p: clamp(k * 1.6 - 0.5), a: (1 - lost) * clamp(Math.abs(1 - 2 * v) * 2 - 1) }); // 身份要从下面搬到左边，路上先收一下，不压别的字
      }
      /* 原文 */
      const lit = new Map(R.C.map(c => [c, hot(c).u]));
      for (const k of R.T) {
        const p = P[k.i],
          pa = clamp((a * 2.1 - k.i / N) * 7);
        let near = 0;
        for (let c = k.own; c; c = c.up) near = Math.max(near, lit.get(c));
        q.text(k.s, p.x, p.y, { s: p.s, al: "left", c: blend(q, "ink", "mute", Math.max(k.leaf ? u * 0.8 : 0, k.own ? 0 : v, any * (1 - near) * 0.45), "word"), p: pa, a: k.leaf && k.loose ? 1 - u * (1 - v) : 1 });
      }
      /* 主干上，枝叶原来插在哪 */
      const hg = clamp(u * 2 - 1) * (1 - clamp(v * 3));
      if (hg > 0) for (const h of B.hang) q.line(h.P.map(p => [p[0], p[1] + B.dy]), { c: "lead", w: 3, p: hg, rough: 0.6, seed: h.g.ids[0] + 2 });
      const bend = clamp(a * 4 - 3) * (1 - clamp(Math.max(u, v) * 3));
      if (bend > 0)
        for (const e of A.A) {
          const k = Math.min(on(R.by(e.a.from)), on(R.by(e.a.to))) * bend,
            h = LE.hot(o, t, e.a.from + ">" + e.a.to, e.a.from),
            c = h.u > 0.4 ? h.c : "ink";
          q.arrow(e.P.map(p => [p[0], p[1] + A.dy]), { c, w: h.u > 0.4 ? 5.5 : 4, p: sm(k), hs: 17, rough: 1, seed: 5 + e.lane });
          q.text(e.a.t, e.at[0], e.at[1] + A.dy, { s: 26, c, p: clamp(k * 2 - 1), halo: 7 });
        }
      /* 散开以后：外面那块断开的地方留个省略号，右边一栏写它管什么 */
      const w = clamp(v * 4 - 3);
      if (w > 0.1) {
        for (const i of C.dots) q.text("…", C.P[i].x + R.T[i].w * C.fs + C.fs * 0.55, P[i].y - C.fs * 0.1, { s: C.fs, c: "mute", a: w });
        for (const r of C.list) {
          if (!r.c) continue;
          const h = hot(r.c),
            c = h.u > 0.4 ? h.c : "ink",
            y = r.y + C.dy,
            b = pan && pan.B.find(b => b.k === r.c.k),
            sub = pan && (b ? pan.dy + b.y : r.c.k === R.then ? this.law(o, t).end : null),
            to = pan ? [pan.x - pan.W / 2 - 10, sub] : r.c.means ? [g.right - 10, r.y + C.dy] : null;
          if (to && to[1] != null) q.arrow(swing([r.x1 + 14, y], to), { c: h.u > 0.4 ? h.c : "mute", w: h.u > 0.4 ? 5 : 3.2, p: sm(w), hs: 15, rough: 0.7, seed: 9 });
          if (!pan) q.text(r.c.means, g.right, r.y + C.dy, { s: 28, al: "left", max: g.Rw, c, wt: 600, p: clamp(w * 2 - 1) });
        }
      }
      if (pan) this.court(q, o, t, clamp(a * 2 - 0.8));
    },
    court(q, o, t, a) {
      if (a <= 0) return;
      const { R, pan } = o.g,
        w = this.law(o, t),
        x0 = pan.x - pan.W / 2,
        bw = pan.W - 34,
        bx = x0 + bw / 2;
      const face = (b, y, key, v, p, hid) => {
        const h = LE.hot(o, t, key),
          n = b.n.length * pan.fs * 1.25,
          y0 = y - (n + b.L.length * 32) / 2;
        q.solid(Pen.rect(bx, y, bw, b.h, 12), { fill: h.u > 0.4 ? q.col(h.c, "soft") : "card", c: h.u > 0.4 ? h.c : "ink", w: 4.5, p, dash: hid ? [13, 11] : null, seed: b.h | 0, shade: 5 });
        q.text(b.n.join("\n"), x0 + 18, y0 + n / 2, { s: pan.fs, al: "left", lh: 1.25, wt: 800, c: h.u > 0.4 ? h.c : "ink", p: clamp(p * 2 - 1) });
        if (b.L.length) q.text(b.L.join("\n"), x0 + 18, y0 + n + b.L.length * 16, { s: 24, al: "left", wt: 600, c: "mute", p: clamp(p * 2 - 1) });
        /* 满足了是勾，没满足是叉：一个收回去，一个才画出来 */
        const x = x0 + bw - 36,
          e = clamp(p * 3 - 2);
        q.line([[x - 14, y], [x - 4, y + 11], [x + 15, y - 14]], { c: "ok", w: 7, p: clamp(v * 2 - 1) * e, rough: 0.6 });
        q.line([[x - 12, y - 12], [x + 12, y + 12]], { c: "bad", w: 7, p: clamp(1 - v * 2) * e, rough: 0.6 });
        q.line([[x + 12, y - 12], [x - 12, y + 12]], { c: "bad", w: 7, p: clamp(1 - v * 3) * e, rough: 0.6 });
      };
      const gw = 236,
        down = y => evenly([[x0 + bw, y], [pan.bus, y], [pan.bus, w.gate], [pan.x - 17 + gw / 2, w.gate]], 16);
      /* 不满足的先画：都汇进同一根线时，实线压在虚线上头 */
      const order = pan.B.map((b, i) => [b, i]).sort((x, y) => w.ok(x[0]) - w.ok(y[0]));
      order.forEach(([b, i]) => {
        const p = clamp(a * 2 - i * 0.18) * (b.hid ? w.k : 1),
          v = clamp(w.ok(b)),
          y = pan.dy + b.y;
        if (p <= 0) return;
        q.line(down(y), { c: v > 0.5 ? "ink" : "lead", w: v > 0.5 ? 4.5 : 3, p: clamp(p * 2 - 1), dash: v > 0.5 ? null : [10, 10], rough: 0.5, seed: i + 2 });
        face(b, y, b.k, v, clamp(p * 1.5), b.hid);
      });
      const p = clamp(a * 2 - 0.7),
        pass = w.out > 0.5,
        gx = pan.x - 17,
        gh = LE.hot(o, t, "闸", "gate");
      q.solid(Pen.rect(gx, w.gate, gw, 54, 27), { fill: gh.u > 0.4 ? q.col("key", "soft") : "card", p, w: 4.5, shade: 4, seed: 8 });
      const say = w.any ? "有一条就够" : "缺一条都不行",
        one = R.ifs.length < 2 ? 1 - w.k : 0; // 只有一条的时候，没什么可缺的
      q.text("所以", gx, w.gate, { s: 28, p: clamp(p * 2 - 1), a: clamp(one * 2 - 1) });
      q.text(say, gx, w.gate, { s: 28, p: clamp(p * 2 - 1), a: clamp(1 - one * 2) });
      q.arrow(evenly([[gx, w.gate + 29], [gx, w.end - pan.end.h / 2 - 5]], 8), { c: pass ? "ink" : "lead", w: pass ? 5.5 : 3.5, p: clamp(p * 2 - 1), hs: 17, rough: 0.5 });
      face(pan.end, w.end, R.then || "结果", w.out, clamp(a * 2 - 0.9) || 0);
    },
    tell(o, t) {
      const { R, pan } = o.g,
        L = [];
      if (V(o, "strip", t) > 0.5) L.push(`枝叶收起来了，只剩主干：${spine(R)}`);
      else L.push(`原文“${R.text}”，标出了${R.C.map(c => c.k).join("、")}`);
      if (V(o, "split", t) > 0.5) L.push("散开成一块一行");
      if (pan) {
        const w = this.law(o, t);
        L.push(`${w.any ? "有一条就够" : "缺一条都不行"}：${pan.B.filter(b => !b.hid || w.k > 0.5).map(b => `${b.hid ? "没说出口的“" + o.spec.hidden + "”" : b.k}${w.ok(b) > 0.5 ? "满足" : "没满足"}`).join("，")}，所以${R.then || "结果"}${w.out > 0.5 ? "成立" : "不成立"}`);
      }
      return L.join("；");
    },
    check(o, say, film) {
      const s = o.spec,
        { R, big } = o.g,
        have = R.C.map(c => c.k).join("、");
      if (!R.text) return say("error", '没写原文：写成 "text": "The book that you lent me is on the desk."');
      if (!Object.keys(obj(s.chunks) || {}).length) return say("error", '没写怎么拆：写成 "chunks": { "主语": "The book", "谓语": "is" }，后面照抄原文里的一段');
      R.bad.forEach(b => say(...b));
      named(Object.keys(s.chunks), say, "一块");
      for (const c of R.C) tinted(c.tint, say, c.k);
      const miss = (L, what) => L.filter(k => !(k in s.chunks)).forEach(k => say("error", `${what}里的“${k}”不在 chunks 里；有的是：${have}`));
      miss(R.main, "main ");
      miss(R.ifs, "if ");
      miss(Object.keys(obj(s.means) || {}), "means ");
      for (const a of R.arcs) a.from ? miss([a.from, a.to], `arcs“${a.src}”`) : say("error", `arcs 里的“${a.src}”看不懂：写成 "定语 -> 主语 : 说的是哪本"`);
      if (!R.main.length && used(o, film, "strip")) say("error", 'strip 要收起枝叶，可没写哪几块是主干：加上 "main": ["主语", "谓语", "宾语"]');
      if (used(o, film, "split") && !R.ifs.length && !R.C.some(c => c.means)) say("warn", '散开以后右边是空的：加上 "means": { "定语": "它管什么" }，一块写一句');
      if (R.main.length) {
        const words = R.T.filter(t => !t.leaf && !t.shut && !t.open).length;
        if (!words) say("error", "main 里的几块在原文里一个字都没找到，主干是空的");
        say("info", `主干连起来念是“${spine(R)}”，自己念一遍通不通`);
      }
      if (R.ifs.length && !s.then) say("error", '写了 if 没写 then：条件凑齐了会怎样？写成 "then": "后果"');
      if (R.then && !R.by(R.then)) say("warn", `then 写的“${R.then}”不在 chunks 里，散开时它和原文连不上线；最好写成 chunks 里的一块`);
      if (s.join && !["and", "or"].includes(s.join)) say("error", `join 只有两种："and" 缺一条都不行，"or" 有一条就够；写的是“${s.join}”`);
      if (R.ifs.length > 1 && !s.join) say("warn", '几个条件是缺一不可，还是有一个就行？写明 "join": "and" 或者 "or"');
      if (s.hidden && !R.ifs.length) say("error", "hidden 是藏在论证里的前提，要和 if、then 写在一起");
      else if (s.hidden && !used(o, film, "hidden.on")) say("warn", `hidden 一直藏着没露面：讲到它时写 show 图.hidden`);
      if (big <= 28) say("warn", `原文有 ${R.text.length} 个字，字只能排到 ${big} 号：只留要讲的那一句，或者拆成两幕`);
      if (R.C.length > 8) say("warn", `一下子拆成 ${R.C.length} 块，记不住：先拆成四五块，细的下一幕再拆`);
    },
  });

  /* ═════ 二、crowd：一群点，每个只守一两条规矩 ═════
   * 左边一个点就是一个人，右边的曲线是数点数出来的，没有另外的公式。
   * 每个人每一步的运气一开始就全抽好；拧旋钮只是换一条线去量同样的运气，所以曲线是慢慢变形，不会乱跳 */
  const rule = (src, name) => {
    const s = String(src).trim(),
      m = s.match(/^(?:(.+?)\s*(?:\+\s*(.+?)\s*)?(?:->|→)\s*(.+?)|(跟着?多数))\s*[:：]\s*(\d*\.?\d+)(%?)$/);
    return m ? { name, src: s, a: m[1], b: m[2], c: m[3], most: !!m[4], p: m[6] ? +m[5] / 100 : +m[5] } : { name, src: s, bad: true, p: 0 };
  };
  const SLOW = 0.16; // 拧旋钮的路上，每隔这么久真算一遍，中间按比例过渡
  const dice = (o, name) => {
    const { n, steps, C } = o.g;
    o.dice = o.dice || {};
    if (o.dice[name]) return o.dice[name];
    const r = rng(`骰子${name}`), // 不掺图的名字：两张并排时运气一样，差别就只来自规矩
      who = new Uint16Array(n * steps),
      u = new Float32Array(n * steps),
      P = Array.from({ length: n }, (_, i) => i),
      mix = () => {
        for (let i = n - 1; i > 0; i--) {
          const j = (r() * (i + 1)) | 0;
          [P[i], P[j]] = [P[j], P[i]];
        }
      };
    for (let s = 0; s < steps; s++) {
      /* 洗牌发运气，不各抽各的：每一步都有好运有坏运，曲线更稳 */
      mix();
      for (let i = 0; i < n; i++) u[s * n + i] = (P[i] + r()) / n;
      if (name[0] === "邻")
        for (let i = 0; i < n; i++) {
          let j = -1;
          for (let k = 0; k < 9 && (j < 0 || j >= n); k++) {
            const a = (r() * 8) | 0,
              d = a + (a > 3),
              x = (i % C) + (d % 3) - 1,
              y = ((i / C) | 0) + ((d / 3) | 0) - 1;
            j = x < 0 || x >= C || y < 0 ? -1 : y * C + x;
          }
          who[s * n + i] = j < 0 || j >= n ? i : j;
        }
      else {
        mix();
        for (let i = 0; i < n; i++) who[s * n + i] = P[i];
      }
    }
    return (o.dice[name] = { who, u });
  };
  /* 这一套数拧在这里，从头走到尾是什么样 */
  const live = (o, P) => {
    const key = P.join(),
      { n, steps, S, R, order } = o.g;
    if (o.runs.has(key)) return o.runs.get(key);
    const [meet, near] = P,
      ps = P.slice(2, 2 + R.length),
      st = P.slice(2 + R.length),
      at = new Uint8Array(n * (steps + 1)).fill(o.g.base),
      N = S.map(() => new Float32Array(steps + 1)),
      hit = R.map(() => new Float32Array(steps + 2)),
      M = Math.ceil(meet - 1e-9),
      slot = Array.from({ length: M }, (_, m) => [dice(o, "碰" + m), near > 0 ? dice(o, "邻" + m) : null]),
      own = R.map((r, i) => (r.b == null ? dice(o, "己" + i).u : null)),
      free = new Uint8Array(n).fill(1);
    S.forEach((s, k) => {
      let left = k === o.g.base ? 0 : Math.round(st[k]);
      for (const i of order[k]) if (left > 0 && free[i]) (at[i] = k), (free[i] = 0), left--;
    });
    for (let s = 0; s <= steps; s++) {
      const z = s * n;
      for (let i = 0; i < n; i++) N[at[z + i]][s]++;
      if (s === steps) break;
      for (let i = 0; i < n; i++) {
        const me = at[z + i],
          meets = m => at[z + (slot[m][1] && slot[m][1].u[z + i] < near ? slot[m][1].who[z + i] : slot[m][0].who[z + i])];
        let to = me;
        for (let k = 0; k < R.length && to === me; k++) {
          const r = R[k];
          if (r.most) {
            if (own[k][z + i] >= ps[k]) continue;
            const T = S.map(() => 0);
            for (let m = 0; m < M; m++) T[meets(m)]++;
            const top = Math.max(...T);
            if (top > T[me]) to = T.indexOf(top);
          } else if (r.ia !== me) continue;
          else if (r.b == null) to = own[k][z + i] < ps[k] ? r.ic : me;
          else for (let m = 0; m < M && to === me; m++) if (slot[m][0].u[z + i] < ps[k] * Math.min(1, meet - m) && meets(m) === r.ib) to = r.ic;
          if (to !== me) hit[k][s + 1]++;
        }
        at[z + n + i] = to;
      }
    }
    const out = { key, at, N, hit };
    if (o.runs.size > 300) o.runs.clear();
    o.runs.set(key, out);
    return out;
  };
  part("crowd", {
    glow: true,
    z: 1,
    grow: 1.5,
    pace: { now: 4, apart: 1.8, meet: 1.5, near: 1.5, start: 1.5 },
    inline: { w: 700, h: 500 },
    make(s) {
      const W = s.w || 1240,
        H = s.h || 620,
        n = clamp(Math.round(+s.n || 200), 10, 600),
        steps = clamp(Math.round(+s.steps || 60), 5, 300),
        tone = ["mute", "bad", "ok", "flow", "ink"],
        S = Object.entries(obj(s.states) || { 没变: {}, 变了: { start: 3 } }).map(([k, v], i) => Object.assign({ k, tint: tone[i % 5] }, obj(v))),
        idx = k => S.findIndex(x => x.k === k),
        base = Math.max(0, S.findIndex(x => x.start == null)),
        R = (Array.isArray(s.rules) ? s.rules.map((r, i) => rule(r, "规矩" + (i + 1))) : Object.entries(obj(s.rules) || {}).map(([k, r]) => rule(r, k))).map(r => Object.assign(r, { ia: idx(r.a), ib: idx(r.b), ic: idx(r.c) })),
        /* 写坏的规矩先不算，画面照样立得住，让体检去说 */
        ok = R.filter(r => !r.bad && (r.most || (r.ia >= 0 && r.ic >= 0 && (r.b == null || r.ib >= 0)))),
        small = W < 900,
        rh = 44,
        unit = s.stepName || "步",
        /* 一条规矩写出来有多长：两条并排放得下才并排 */
        long = (r, fs) => wide(r.name + (r.most ? "每三三看 99 个，99% 会跟着多数" : r.b != null ? "碰每三三碰 99 个，每次 99%" : "每三三 99%") + "刚变 99 个", fs) + (r.most ? 50 : r.b != null ? 180 : 130),
        far = f => Math.max(0, ...ok.map(r => long(r, f))),
        rf = small || far(26) > W / 2 - 10 ? 24 : 26,
        cols = ok.length > 1 && far(rf) < W / 2 - 10 ? 2 : 1,
        top = -H / 2 + (s.t ? 52 : 4) + 50,
        bot = H / 2 - Math.ceil(ok.length / cols) * rh - 12,
        LW = W * (small ? 0.4 : 0.42),
        LH = bot - top - 84,
        C = Math.max(2, Math.round(Math.sqrt((n * LW) / LH))),
        tail = n % C ? (C - (n % C)) / 2 : 0, // 最后一行排不满就居中，不然看着像少了几个人
        z = Math.min(LW / C, LH / Math.ceil(n / C)),
        K = S.length,
        rc = Math.max(1, Math.ceil(Math.sqrt((n * LW) / K / LH))),
        rz = Math.min((LW / K - 14) / rc, (LH - 10) / Math.ceil(n / rc)),
        r = rng("座位" + n),
        shuffle = () => {
          const P = Array.from({ length: n }, (_, i) => [r(), i]);
          return P.sort((a, b) => a[0] - b[0]).map(p => p[1]);
        },
        seat = shuffle(),
        X0 = -W / 2 + 8;
      const dots = seat.map((q, i) => ({
        x: X0 + LW / 2 + ((i % C) + (i >= n - (n % C) ? tail : 0) - (C - 1) / 2) * z + (r() - 0.5) * z * 0.16,
        y: top + LH / 2 + (((i / C) | 0) - (Math.ceil(n / C) - 1) / 2) * z + (r() - 0.5) * z * 0.16,
        rx: ((q % rc) - (rc - 1) / 2) * rz + (r() - 0.5) * rz * 0.2, // 分房间站的时候，在自己那间里的位置：进哪间都是这一格，不和别人抢
        ry: top + LH / 2 + (((q / rc) | 0) - (Math.ceil(n / rc) - 1) / 2) * rz + (r() - 0.5) * rz * 0.2,
        d: r(),
      }));
      const props = { now: 0, meet: s.meet == null ? 1 : +s.meet, near: 0, apart: 0 };
      for (const r of ok) props[r.name] = clamp(r.p);
      const many = v => (/%$/.test(v) ? (parseFloat(v) / 100) * n : +v || 0);
      for (const x of S) Object.assign(props, { [x.k + ".start"]: many(x.start), [x.k + ".peak"]: 0 });
      const one = S.filter(x => x.start != null);
      return {
        w: W, h: H, fs: 24, small, n, steps, S, R: ok, all: R, base, C, z, rz, K, LW, LH, X0, top, bot, dots, props, rh, cols,
        order: S.map(shuffle),
        alias: one.length ? { start: one[0].k + ".start", peak: one[0].k + ".peak" } : {},
        unit, rf, long: far(rf),
        B: { x0: X0 + LW + (small ? 72 : 96), x1: W / 2 - 34, y0: bot - 84, y1: top + 62 },
      };
    },
    hears: s => Object.keys(obj(s.states) || {}).concat(Object.keys(obj(s.rules) || {})).map(k => [k, k]),
    lights: (o, p) => (/^(now|meet|near|apart)$/.test(p) ? "" : p.split(".")[0]),
    spots: o => o.g.S.concat(o.g.R.map(r => ({ k: r.name }))).map(x => x.k).concat("点", "曲线"),
    prepare(o, film) {
      o.runs = o.runs || new Map();
      /* 剧本里谁也不走它，一上来就是走完的样子 */
      if (!used(o, film, "now") && o.spec.now == null) o.tr.now.k[0].from = o.tr.now.k[0].to = o.g.steps;
      return { was: live(o, this.set(o, -1)) };
    },
    set: (o, t) => ["meet", "near", ...o.g.R.map(r => r.name), ...o.g.S.map(s => s.k + ".start")].map((k, i) => +V(o, k, t).toFixed(i && i < 2 + o.g.R.length ? 4 : 2)),
    /* 此刻这套数下的一生。正在拧，就给出前后两次真算的，和走到两次中间的几成 */
    life(o, t) {
      let a = -1e9,
        b = 1e9;
      for (const k in o.tr) {
        const s = o.tr[k].seg(t);
        if (t < s.b && k !== "now" && k !== "appear" && k !== "apart") (a = Math.max(a, s.a)), (b = Math.min(b, s.b));
      }
      if (b > 1e8) {
        const A = live(o, this.set(o, t));
        return { A, B: A, f: 0 };
      }
      const t0 = a + Math.floor((t - a) / SLOW) * SLOW,
        t1 = Math.min(b, t0 + SLOW);
      return { A: live(o, this.set(o, t0)), B: live(o, this.set(o, t1)), f: clamp((t - t0) / (t1 - t0 || 1)) };
    },
    /* 某一种此刻有几个；s 是第几步，可以走在两步中间 */
    count(L, k, s) {
      const i = Math.floor(s),
        v = X => lerp(X.N[k][i], X.N[k][Math.min(i + 1, X.N[k].length - 1)], s - i);
      return lerp(v(L.A), v(L.B), L.f);
    },
    at: (o, t) => clamp(V(o, "now", t), 0, o.g.steps),
    reads(o, t) {
      const L = this.life(o, t),
        s = this.at(o, t),
        { S, R, n } = o.g,
        out = { 第几步: s };
      S.forEach((x, i) => {
        const v = this.count(L, i, s);
        let m = v;
        for (let j = 0; j <= s; j++) m = Math.max(m, this.count(L, i, j));
        Object.assign(out, { [x.k]: v, [x.k + "占比"]: (v / n) * 100, [x.k + "最多"]: m });
      });
      const st = Math.ceil(s);
      R.forEach((r, k) => (out[r.name + "刚变"] = lerp(L.A.hit[k][st], L.B.hit[k][st], L.f)));
      return out;
    },
    chip(o, i) {
      const { S, small, top } = o.g,
        fs = small ? 26 : 30,
        ws = S.map(s => wide(s.k + " 100%", fs) + 74),
        x = -sum(ws) / 2 + sum(ws.slice(0, i));
      return { x, y: top - 26, w: ws[i], fs, h: 42 };
    },
    line(o, k) {
      const { X0, w, cols, bot, rh, long } = o.g;
      return { x: X0 + (k % cols) * (w / cols), y: bot + 12 + (Math.floor(k / cols) + 0.5) * rh, w: Math.min(w / cols - 24, long), h: rh - 4 };
    },
    box(o, key) {
      const { S, R, X0, LW, LH, top, B } = o.g,
        i = S.findIndex(s => s.k === key),
        k = R.findIndex(r => r.name === key);
      if (key === "点") return { x: X0 + LW / 2, y: top + LH / 2, w: LW, h: LH };
      if (key === "曲线") return { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, w: B.x1 - B.x0 + 40, h: B.y0 - B.y1 + 40 };
      const c = i >= 0 ? this.chip(o, i) : k >= 0 ? this.line(o, k) : null;
      return c && { x: c.x + c.w / 2 - (i >= 0 ? 16 : 0), y: c.y, w: c.w - (i >= 0 ? 22 : 0), h: c.h };
    },
    draw(q, o, t, a) {
      const g = o.g,
        { S, R, n, z, dots, B, K, LW, LH, X0, top, unit } = g,
        L = this.life(o, t),
        now = this.at(o, t),
        s0 = Math.min(Math.floor(now), g.steps - 1),
        go = now - s0,
        ap = V(o, "apart", t),
        hs = S.map(s => LE.hot(o, t, s.k)),
        any = Math.max(...hs.map(h => h.u)),
        dim = i => 1 - 0.72 * any * (1 - hs[i].u),
        /* 四舍五入以后也要凑成一百：零头大的先进一 */
        part = S.map((s, i) => (this.count(L, i, now) / n) * 100),
        up = part.map((v, i) => [v % 1, i]).sort((x, y) => y[0] - x[0]).slice(0, Math.round(100 - sum(part.map(Math.floor)))).map(x => x[1]);
      kit.title(q, o, 0, -g.h / 2 + 24, t, a);
      S.forEach((s, i) => {
        const c = this.chip(o, i),
          p = clamp(a * 3 - 0.5 - i * 0.2);
        kit.swash(q, c.x + c.w / 2 - 16, c.y, c.w - 22, c.h, hs[i]);
        q.solid(Pen.oval(c.x + 14, c.y, 12), { fill: s.tint, w: 3, p, shade: 0, seed: i, rough: 0.5 });
        q.text(s.k, c.x + 36, c.y, { s: c.fs, al: "left", c: hs[i].u > 0.4 ? hs[i].c : "ink", p });
        q.text(Math.floor(part[i]) + up.includes(i) + "%", c.x + 44 + wide(s.k, c.fs), c.y, { s: c.fs, al: "left", wt: 800, c: s.tint, a: p });
      });
      /* 分房间站：一种一间，谁变了谁就走过去 */
      const rw = LW / K,
        room = i => X0 + rw * (i + 0.5),
        wall = sm(ap) * a;
      if (wall > 0) {
        q.line(Pen.rect(X0 + LW / 2, top + LH / 2, LW, LH + 8, 10), { w: 4.5, close: true, p: wall, seed: 4 });
        for (let i = 0; i < K; i++) {
          if (i) q.line(evenly([[X0 + rw * i, top - 4], [X0 + rw * i, top + LH + 4]], 50), { c: "mute", w: 3, p: wall, dash: [14, 12], rough: 0.6 });
          q.text(S[i].k, room(i), top + LH + 32, { s: 26, c: S[i].tint, p: clamp(wall * 2 - 1) });
        }
      }
      const rad = lerp(z, g.rz, sm(ap)) * 0.37,
        look = (X, i) => {
          const d = dots[i],
            m = X.at[s0 * n + i],
            e = X.at[(s0 + 1) * n + i],
            u = m === e ? 0 : clamp(go * 1.7 - d.d * 0.7); // 同一步里也有先有后
          return { m, e, u, x: lerp(d.x, lerp(room(m), room(e), sm(u)) + d.rx, ap), y: lerp(d.y, d.ry, ap) };
        };
      for (let i = 0; i < n; i++) {
        const p = ease.back(clamp(a * 2.4 - dots[i].d * 1.2)),
          A = look(L.A, i),
          E = L.f ? look(L.B, i) : A,
          x = lerp(A.x, E.x, L.f),
          y = lerp(A.y, E.y, L.f),
          ink = (l, al) => {
            if (p <= 0 || al <= 0) return;
            q.fill(Pen.oval(x, y, rad * p), { c: S[l.m].tint, a: al * dim(l.m) });
            if (l.u > 0) q.fill(Pen.oval(x, y, rad * p * l.u), { c: S[l.e].tint, a: al * dim(l.e) });
          };
        ink(A, 1);
        if (E !== A && (E.m !== A.m || E.e !== A.e)) ink(E, L.f);
      }
      const ax = kit.axes(q, B, [`第几${unit}`, 0, g.steps], ["占多少", 0, 100, "%"], clamp(a * 1.6 - 0.4), { ticks: g.small ? 3 : 5, name: 26 }),
        f = clamp(a * 3 - 2),
        path = (get, to) => {
          const P = [];
          for (let s = 0; s < to; s++) P.push([ax.X(s), ax.Y(get(s))]);
          P.push([ax.X(to), ax.Y(get(to))]);
          return P;
        };
      /* 拧过以后，拧之前的那几条留成虚线，好对着比 */
      const was = o.sim.was,
        old = { A: was, B: was, f: 0 },
        far = L.A === was && !L.f ? 0 : L.A === was ? L.f : L.B === was ? 1 - L.f : 1,
        end = now * f;
      if (far > 0 && end > 0.05) {
        S.forEach((s, i) => s.tint !== "mute" && q.line(path(x => (this.count(old, i, x) / n) * 100, end), { c: s.tint, w: 3, a: 0.6 * far, dash: [9, 10], rough: 0 }));
        q.line([[B.x1 - 150, B.y1 - 34], [B.x1 - 108, B.y1 - 34]], { c: "mute", w: 3, a: far, dash: [9, 10], rough: 0 });
        q.text("拧之前", B.x1 - 98, B.y1 - 34, { s: 24, al: "left", c: "mute", a: far });
      }
      S.forEach((s, i) => {
        if (end <= 0.01) return;
        const v = x => (this.count(L, i, x) / n) * 100,
          P = path(v, end),
          e = P[P.length - 1];
        q.line(P, { c: s.tint, w: lerp(s.tint === "mute" ? 5 : 6.5, 9, hs[i].u), a: dim(i), rough: 0 });
        q.fill(Pen.oval(e[0], e[1], 9), { c: s.tint, a: dim(i) });
        const pk = V(o, s.k + ".peak", t) * f;
        if (pk > 0) {
          let m = 0;
          for (let x = 1; x <= end; x++) if (v(x) > v(m)) m = x;
          const y = ax.Y(v(m));
          q.line([[B.x0, y], [ax.X(m), y]], { c: s.tint, w: 3, p: pk, dash: [6, 9], rough: 0 });
          q.tag(`最多 ${Math.round(v(m))}%`, clamp(ax.X(m), B.x0 + 80, B.x1 - 70), Math.max(y - 34, B.y1 - 6), { s: 26, c: s.tint, p: pk });
        }
      });
      /* 规矩：曲线再怎么弯，底下每个人守的就是这几条 */
      R.forEach((r, k) => {
        const c = this.line(o, k),
          h = LE.hot(o, t, r.name),
          p = clamp(a * 3 - 1.4 - k * 0.2),
          v = V(o, r.name, t),
          meet = kit.num(V(o, "meet", t), 1),
          fs = g.rf,
          col = h.u > 0.4 ? h.c : "ink";
        if (p <= 0) return;
        kit.swash(q, c.x + c.w / 2 - 6, c.y, c.w + 8, c.h, h);
        let x = c.x + 4;
        const word = (s, o) => (q.text(s, x, c.y, Object.assign({ s: fs, al: "left", c: col, p }, o)), (x += wide(s, fs) + 12)),
          blob = i => (q.solid(Pen.oval(x + 11, c.y, 11), { fill: S[i].tint, w: 3, p, shade: 0, seed: i, rough: 0.5 }), (x += 34));
        if (!/^规矩\d+$/.test(r.name)) word(r.name, { wt: 800 });
        if (!r.most) {
          blob(r.ia);
          if (r.b != null) word("碰", { c: "mute" }), blob(r.ib);
          q.arrow([[x - 2, c.y], [x + 14, c.y], [x + 30, c.y]], { p, w: 3.5, hs: 13, rough: 0.3 });
          x += 42;
          blob(r.ic);
        }
        word(r.most ? `每${unit}看 ${meet} 个，${kit.pct(v)} 会跟着多数` : r.b != null ? `每${unit}碰 ${meet} 个${V(o, "near", t) > 0.5 ? "邻居" : ""}，每次 ${kit.pct(v)}` : `每${unit} ${kit.pct(v)}`, { wt: 600 });
        const st = Math.ceil(now),
          hit = lerp(L.A.hit[k][st], L.B.hit[k][st], L.f);
        if (st > 0) q.text(`刚变 ${Math.round(hit)} 个`, x + 12, c.y, { s: 24, al: "left", c: "mute", a: p });
      });
    },
    tell(o, t) {
      const L = this.life(o, t),
        s = this.at(o, t),
        { S, R, n, unit } = o.g;
      return `第 ${Math.round(s)} ${unit}，${n} 个里：${S.map((x, i) => `${x.k} ${Math.round(this.count(L, i, s))} 个`).join("，")}。规矩：${R.map(r => `${r.src.replace(/[:：][^:：]*$/, "")}${kit.pct(V(o, r.name, t))}`).join("；")}，每${unit}碰 ${kit.num(V(o, "meet", t), 1)} 个`;
    },
    check(o, say) {
      const s = o.spec,
        { S, all, n } = o.g,
        have = S.map(x => x.k).join("、");
      if (!obj(s.states) || S.length < 2) return say("error", '至少要两种状态：写成 "states": { "没得过": {}, "正病着": { "start": 3 } }');
      if (!all.length) return say("error", '没写规矩：写成 "rules": { "传染": "没得过 + 正病着 -> 正病着 : 0.4", "好转": "正病着 -> 好了 : 0.15" }');
      named(S.map(x => x.k).concat(all.map(r => r.name)), say, "状态和规矩");
      for (const r of all) {
        if (r.bad) say("error", `规矩“${r.src}”看不懂。三种写法："甲 + 乙 -> 丙 : 0.4"（甲碰上乙就变丙）、"甲 -> 乙 : 0.1"（自己变）、"跟多数 : 0.3"`);
        else if (!r.most) {
          for (const k of [r.a, r.b, r.c]) if (k != null && !S.some(x => x.k === k)) say("error", `规矩“${r.src}”里的“${k}”不在 states 里；有的是：${have}`);
          if (r.a === r.c) say("error", `规矩“${r.src}”谁也没变：头一个写会变的那个，像“没得过 + 正病着 -> 正病着”`);
        }
        if (r.p > 1) say("error", `规矩“${r.src}”最后是几成的可能，写 0 到 1 之间的数，像 0.4`);
        if (r.name in { now: 1, meet: 1, near: 1, apart: 1 } || S.some(x => x.k === r.name)) say("error", `规矩的名字“${r.name}”和别的旋钮重了，换一个`);
      }
      const T = S.map(x => x.tint),
        st = sum(S.map(x => V(o, x.k + ".start", -1)));
      S.forEach(x => tinted(x.tint, say, x.k));
      const dup = T.find((c, i) => T.indexOf(c) < i);
      if (dup) say("warn", `有两种状态都是 ${dup} 色，分不出谁是谁：各给一个不同的 tint`);
      if (st > n) say("error", `start 加起来有 ${st} 个，可一共才 ${n} 个`);
      if (S.every(x => x.start == null)) say("warn", '没写谁一开始就在：给一种状态加 "start": 3');
      if (o.g.small ? n > 250 : n > 400) say("warn", `${n} 个点太密，看不清单个的：200 个左右正好`);
      if (S.length > 5) say("warn", "状态超过五种，颜色分不开：合并几种");
      const was = o.sim && o.sim.was;
      if (was && all.every(r => !r.bad) && was.N.every(N => N.every(v => v === N[0])) && was.hit.every(h => h.every(v => !v))) say("warn", "从头走到尾，一个点都没变过：看看 start 是不是 0，规矩的头一个写对没有");
    },
  });

  /* ═════ 三、picture：一张外来的底图 ═════
   * 器官、地图、剖面这些有真实长相的东西，引擎不会画，只认 SVG 路径。路径先变成一串点，再用同一支笔描，就和别的画面一个味道 */
  const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  /* 返回 { subs: [{ p: 点, close }], bad: 第几个字符看不懂 }。写坏了也把前面读懂的那一截交出去 */
  const trace = src => {
    const d = String(src == null ? "" : src),
      subs = [];
    let i = 0,
      cmd = "",
      x = 0,
      y = 0,
      cur = null,
      ctl = null; // 上一段的把手，S 和 T 要照着它对称过去
    const skip = () => {
        while (i < d.length && /[\s,]/.test(d[i])) i++;
      },
      num = flag => {
        skip();
        const re = flag ? /[01]/y : /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy;
        re.lastIndex = i;
        const m = re.exec(d);
        if (!m) throw i;
        i = re.lastIndex;
        return +m[0];
      },
      to = (a, b) => cur.p.push([(x = a), (y = b)]),
      bez = (a, b, c) => {
        const n = clamp(Math.ceil((Math.hypot(a[0] - x, a[1] - y) + Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 5), 8, 36);
        cur.p.push(...cubic([x, y], a, b, c, n).slice(1));
        [x, y] = c;
      },
      arc = (rx, ry, rot, big, way, a, b) => {
        /* 椭圆弧只给了两头，先把圆心找出来（SVG 标准附录里的算法） */
        const f = (rot * Math.PI) / 180,
          [cs, sn] = [Math.cos(f), Math.sin(f)],
          [hx, hy] = [(x - a) / 2, (y - b) / 2],
          [px, py] = [cs * hx + sn * hy, cs * hy - sn * hx];
        (rx = Math.abs(rx)), (ry = Math.abs(ry));
        if (!rx || !ry || (x === a && y === b)) return to(a, b);
        const l = Math.max(1, Math.sqrt((px / rx) ** 2 + (py / ry) ** 2));
        (rx *= l), (ry *= l);
        const k = (big === way ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 / ((rx * py) ** 2 + (ry * px) ** 2) - 1)),
          [ux, uy] = [(k * rx * py) / ry, (-k * ry * px) / rx],
          [cx, cy] = [cs * ux - sn * uy + (x + a) / 2, sn * ux + cs * uy + (y + b) / 2],
          t0 = Math.atan2((py - uy) / ry, (px - ux) / rx);
        let dt = Math.atan2((-py - uy) / ry, (-px - ux) / rx) - t0;
        if (way && dt < 0) dt += 2 * Math.PI;
        if (!way && dt > 0) dt -= 2 * Math.PI;
        const n = Math.max(3, Math.ceil(Math.abs(dt) / 0.16));
        for (let j = 1; j < n; j++) {
          const [u, v] = [rx * Math.cos(t0 + (dt * j) / n), ry * Math.sin(t0 + (dt * j) / n)];
          cur.p.push([cx + cs * u - sn * v, cy + sn * u + cs * v]);
        }
        to(a, b);
      };
    try {
      for (skip(); i < d.length; skip()) {
        const at = i;
        if (/[a-z]/i.test(d[i])) cmd = d[i++];
        else if (!cmd || /z/i.test(cmd)) throw at;
        const C = cmd.toUpperCase(),
          rel = cmd !== C;
        if (!(C in ARGS) || (!cur && C !== "M")) throw at;
        if (C === "Z") {
          cur.close = true;
          [x, y] = cur.p[0];
          ctl = null;
          continue;
        }
        const v = Array.from({ length: ARGS[C] }, (_, n) => num(C === "A" && (n === 3 || n === 4))),
          [ox, oy] = rel ? [x, y] : [0, 0],
          P = [];
        for (let n = C === "A" ? 5 : 0; n + 1 < v.length; n += 2) P.push([v[n] + ox, v[n + 1] + oy]);
        if (cur && cur.close && C !== "M") subs.push((cur = { p: [[x, y]] }));
        if (C === "M") {
          subs.push((cur = { p: [] }));
          to(...P[0]);
          cmd = rel ? "l" : "L"; // M 后面接着写的点，都算 L
        } else if (C === "L") to(...P[0]);
        else if (C === "H") to(v[0] + ox, y);
        else if (C === "V") to(x, v[0] + oy);
        else if (C === "A") arc(...v.slice(0, 5), ...P[0]);
        else {
          const cube = C === "C" || C === "S",
            back = ctl && ctl.cube === cube ? [2 * x - ctl.p[0], 2 * y - ctl.p[1]] : [x, y];
          if (C === "S" || C === "T") P.unshift(back);
          const p = P[P.length - 2],
            e = P[P.length - 1],
            pull = z => [z[0] + ((p[0] - z[0]) * 2) / 3, z[1] + ((p[1] - z[1]) * 2) / 3];
          cube ? bez(P[0], p, e) : bez(pull([x, y]), pull(e), e);
          ctl = { cube, p };
          continue;
        }
        ctl = null;
      }
    } catch (e) {
      if (typeof e !== "number") throw e;
      return { subs: subs.filter(s => s.p.length > 1), bad: e, near: d.slice(Math.max(0, e - 12), e + 6) };
    }
    return { subs: subs.filter(s => s.p.length > 1), bad: d.trim() ? null : 0, near: "" };
  };
  /* 直边切成小段，拐角两边各补一个点：手绘的笔才不会把角抹圆 */
  const crisp = (s, k, dx, dy) => {
    const P = s.p.map(p => [p[0] * k + dx, p[1] * k + dy]),
      out = [],
      n = P.length,
      same = s.close && Math.hypot(P[0][0] - P[n - 1][0], P[0][1] - P[n - 1][1]) < 0.5;
    if (same) P.pop();
    P.forEach((a, i) => {
      const b = P[i + 1] || (s.close ? P[0] : null);
      out.push(a);
      const l = b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
      if (l < 22) return;
      const m = Math.min(7 / l, 0.3),
        c = Math.max(1, Math.round(l / 42));
      for (let j = 0; j <= c; j++) out.push([0, 1].map(z => lerp(a[z], b[z], lerp(m, 1 - m, j / c))));
    });
    return { p: out, close: s.close };
  };
  const inside = (subs, x, y) => {
    let odd = false;
    for (const { p } of subs)
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd;
    return odd;
  };
  part("picture", {
    glow: true,
    z: 1,
    grow: 1.8,
    pace: { run: 3, turn: 2 },
    inline: { w: 700, h: 500 },
    make(s) {
      const W = s.w || 1200,
        H = s.h || 620,
        top = s.t ? 56 : 6,
        low = s.credit ? 40 : 6,
        put = (o, kind) => Object.entries(obj(o) || {}).map(([k, v]) => Object.assign({ k, kind, name: k }, obj(v) || { d: v })),
        shapes = put(s.shapes, "shape"),
        paths = put(s.paths, "path"),
        lines = [].concat(s.lines || []).map((d, i) => ({ k: `lines 第 ${i + 1} 条`, d })),
        all = shapes.concat(paths, lines);
      for (const x of all) x.raw = trace(x.d);
      const pts = all.flatMap(x => x.raw.subs.flatMap(z => z.p)),
        view = Array.isArray(s.view) && s.view.length === 4 && s.view.every(isFinite) && s.view[2] > 0 && s.view[3] > 0 ? s.view.map(Number) : pts.length ? (b => [b.x - b.w / 2 - 4, b.y - b.h / 2 - 4, b.w + 8, b.h + 8])(around(pts.map(p => [...p, ...p]))) : [0, 0, 400, 300],
        fs = W < 900 ? 26 : 30,
        pins = Object.entries(obj(s.pins) || {}).filter(([, p]) => Array.isArray(p) && p.length > 1 && p.every(isFinite)).map(([k, p]) => ({ k, kind: "pin", name: k, p: p.map(Number) }));
      const lab = shapes.concat(paths, pins).filter(x => x.label !== false);
      let k,
        side = 0, // 左右各留多宽写名字
        row = 0; // 上下各留多高写名字
      const lay = () => {
        k = Math.min((W - side * 2 - 12) / view[2], (H - top - low - row * 2) / view[3]);
        const dx = -(view[0] + view[2] / 2) * k,
          dy = (top - low) / 2 - (view[1] + view[3] / 2) * k;
        for (const x of all) {
          x.subs = x.raw.subs.map(z => crisp(z, k, dx, dy));
          const L = x.subs.flatMap(z => z.p);
          x.box = L.length ? around(L.map(p => [...p, ...p])) : null;
        }
        for (const x of pins) x.at = [x.p[0] * k + dx, x.p[1] * k + dy];
        for (const x of shapes) x.hub = Array.isArray(x.pivot) ? [x.pivot[0] * k + dx, x.pivot[1] * k + dy] : x.box ? [x.box.x, x.box.y] : [0, 0]; // 绕着哪一点转
        /* 名字写得进去的写在里面，要离所有的线都远；写不进去的，拉根线到旁边 */
        const ink = all.flatMap(x => x.subs.flatMap(z => z.p)).concat(pins.map(x => x.at));
        for (const x of lab) {
          x.in = null;
          if (x.kind !== "shape" || !x.box) continue;
          const hw = wide(x.name, fs) / 2 + 9,
            hh = fs * 0.6 + 6,
            above = shapes.slice(shapes.indexOf(x) + 1);
          let best = -1,
            dot = -1;
          for (let i = 1; i < 16; i++)
            for (let j = 1; j < 16; j++) {
              const a = x.box.x + (i / 16 - 0.5) * x.box.w,
                b = x.box.y + (j / 16 - 0.5) * x.box.h;
              if (!inside(x.subs, a, b) || above.some(z => inside(z.subs, a, b))) continue;
              let far = 1e9,
                room = 1e9;
              for (const p of ink) {
                const [u, v] = [Math.abs(p[0] - a), Math.abs(p[1] - b)];
                far = Math.min(far, u + v);
                room = Math.min(room, Math.max(u - hw, v - hh));
              }
              const mid = 1 - Math.hypot(a - x.box.x, b - x.box.y) / 1e4; // 一样宽敞的，靠中间
              if (far * mid > dot) (dot = far * mid), (x.at = [a, b]);
              if (room > 0 && Math.min(room, 14) * mid > best) (best = Math.min(room, 14) * mid), (x.in = [a, b]);
            }
          if (dot < 0) x.at = x.subs[0].p[0];
        }
        for (const x of paths) if (x.subs[0]) x.at = x.subs[0].p[Math.floor(x.subs[0].p.length * 0.5)];
      };
      const out = () => lab.filter(x => !x.in && x.at),
        long = L => L.map(x => wide(x.name, fs));
      /* 从东西身上往外拉线，往哪头拉跨过的线少，就往哪头。ax 是 0 左右拉，1 上下拉 */
      const aim = ax => {
        const segs = all.flatMap(x => x.subs.flatMap(z => z.p.slice(1).map((p, i) => [z.p[i], p]))),
          mid = ax ? (top - low) / 2 : 0,
          o = 1 - ax;
        for (const x of out()) {
          const n = [0, 0];
          for (const [p, q] of segs) if (p[o] > x.at[o] !== q[o] > x.at[o]) n[+(p[ax] + ((q[ax] - p[ax]) * (x.at[o] - p[o])) / (q[o] - p[o]) > x.at[ax])]++;
          for (const z of lab) if (z.in && Math.abs(z.in[o] - x.at[o]) < (o ? fs * 0.8 : wide(z.name, fs) / 2 + 8)) n[+(z.in[ax] > x.at[ax])] += 9; // 别从写在里面的字上划过去
          x.way = n[0] === n[1] ? (x.at[ax] < mid ? -1 : 1) : n[0] < n[1] ? -1 : 1;
        }
      };
      const full = L => sum(long(L)) + 26 * (L.length - 1) > W - 10;
      const sides = () => {
        side = row = 0;
        lay();
        for (let i = 0; i < 2 && out().length; i++) {
          const need = Math.max(...long(out())) + 56;
          if (need > side) (side = need), lay();
        }
        aim(0);
        return k;
      };
      const ups = () => {
        side = 0;
        row = fs * 1.4 + 22;
        lay();
        aim(1);
        const split = () => [-1, 1].map(g => out().filter(x => x.way === g));
        if (split().some(full)) for (const x of out()) x.way = x.at[1] < (top - low) / 2 ? -1 : 1;
        return split().some(full) ? 0 : k;
      };
      /* 地方窄，两边写名字会把图挤小：上下写得下、图又能更大，就写在上下 */
      const wideK = sides(),
        flat = W < 900 && out().length > 0 && ups() > wideK * 1.08;
      if (!flat && (W < 900 && out().length > 0)) sides();
      if (!flat && !out().length) row = 0;
      const half = (view[2] * k) / 2,
        h = view[3] * k + top + low + row * 2,
        w = flat ? W : view[2] * k + side * 2 + 12,
        y0 = -h / 2 + top;
      for (const g of [-1, 1]) {
        const o = flat ? 0 : 1,
          L = out().filter(x => x.way === g).sort((a, b) => a.at[o] - b.at[o]),
          slot = L.map((x, i) => ({ x: x.at[o], w: flat ? long(L)[i] : fs * 1.3 }));
        apart(slot, flat ? -W / 2 + 6 : y0, flat ? W / 2 - 6 : h / 2 - low, flat ? 26 : 8);
        L.forEach((x, i) => Object.assign(x, { side: g, tag: flat ? [slot[i].x, g < 0 ? y0 + fs * 0.7 : h / 2 - low - fs * 0.7] : [g * (half + 30), slot[i].x] }));
      }
      const props = {};
      for (const x of shapes) Object.assign(props, { [x.k + ".on"]: 1, [x.k + ".turn"]: 0, [x.k + ".x"]: 0, [x.k + ".y"]: 0 });
      for (const x of pins) props[x.k + ".on"] = 1;
      if (paths.length) props.run = 0;
      for (const x of paths) Object.assign(props, { [x.k + ".on"]: 1, [x.k + ".run"]: 0 });
      for (const x of paths)
        if (x.subs[0]) {
          const z = x.subs[0],
            P = z.close ? z.p.concat([z.p[0]]) : z.p,
            L = [0];
          for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
          Object.assign(x, { P, L, len: L[L.length - 1], loop: !!z.close || Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 2 });
        }
      return { w: Math.max(w, s.t ? wide(s.t, 34) + 30 : 0), h, fs, k, flat, view, shapes, paths, lines, pins, lab, all, props, top };
    },
    hears: s => [s.shapes, s.pins, s.paths].flatMap(x => Object.keys(obj(x) || {})).map(k => [k, k]),
    lights: (o, p) => (p === "run" ? "" : p.split(".")[0]),
    spots: o => o.g.shapes.concat(o.g.pins, o.g.paths).map(x => x.k),
    /* 转过去、挪过去以后的样子 */
    pose(o, x, t) {
      if (x.kind !== "shape") return p => p;
      const [u, dx, dy] = ["turn", "x", "y"].map(n => V(o, `${x.k}.${n}`, t)),
        [c, s] = [Math.cos((u * Math.PI) / 180), Math.sin((u * Math.PI) / 180)],
        [px, py] = x.hub,
        k = o.g.k;
      return u || dx || dy ? p => [px + (p[0] - px) * c - (p[1] - py) * s + dx * k, py + (p[0] - px) * s + (p[1] - py) * c + dy * k] : p => p;
    },
    box(o, key, t) {
      const x = o.g.shapes.concat(o.g.paths, o.g.pins).find(x => x.k === key);
      if (!x) return null;
      if (x.kind === "pin") return { x: x.at[0], y: x.at[1], w: 56, h: 56 };
      const f = this.pose(o, x, t);
      return x.box ? around(x.subs.flatMap(z => z.p.map(p => (([a, b]) => [a, b, a, b])(f(p))))) : null;
    },
    /* 从别的图拉线过来：名字写在旁边的，接在名字上，不横穿整张图 */
    plug(o, key, t) {
      const x = o.g.lab.find(x => x.k === key && !x.in && x.tag);
      return x ? this.sign(o, x) : null;
    },
    sign(o, x) {
      const { fs, flat } = o.g,
        w = wide(x.name, fs);
      return { x: x.tag[0] + (flat ? 0 : (x.side * w) / 2), y: x.tag[1], w: w + 14, h: fs * 1.4 };
    },
    along(x, s) {
      let i = 1;
      while (i < x.L.length - 1 && x.L[i] < s) i++;
      const u = clamp((s - x.L[i - 1]) / (x.L[i] - x.L[i - 1] || 1));
      return [lerp(x.P[i - 1][0], x.P[i][0], u), lerp(x.P[i - 1][1], x.P[i][1], u)];
    },
    draw(q, o, t, a) {
      const g = o.g,
        any = LE.anyHot(o, t),
        N = g.all.length;
      kit.title(q, o, 0, -g.h / 2 + 24, t, a);
      const flood = (subs, c, al) => {
        if (al <= 0) return;
        const z = q.c;
        z.save();
        z.globalAlpha *= al;
        z.fillStyle = q.col(c);
        z.beginPath();
        for (const { p } of subs) p.forEach((v, i) => (i ? z.lineTo(v[0], v[1]) : z.moveTo(v[0], v[1]))), z.closePath();
        z.fill("evenodd"); // 圈里套圈，里面那个是洞
        z.restore();
      };
      const trail = (x, i, w, c, al = 1) => {
        const on = x.kind ? V(o, x.k + ".on", t) : 1,
          p = clamp(a * 2.2 - (i / N) * 0.9) * on,
          h = x.kind ? LE.hot(o, t, x.k) : { u: 0, c: "key" },
          f = this.pose(o, x, t),
          S = x.subs.map(z => ({ p: z.p.map(f), close: z.close }));
        if (p <= 0) return;
        const shut = S.filter(z => z.close);
        if (x.kind === "shape" && shut.length && x.fill !== false) {
          flood(shut, x.tint ? q.col(x.tint, "soft") : "card", clamp(p * 2 - 1));
          flood(shut, q.col(h.c, "soft"), h.u * on);
        }
        S.forEach((z, j) => {
          q.line(z.p, { c: blend(q, c, "mute", any * (1 - h.u) * 0.6), w, p: sm(p), close: z.close, seed: i * 7 + j + 2, rough: 0.8, a: al * (1 - h.u) });
          q.line(z.p, { c: h.c, w: w + 1.6, p: sm(p), close: z.close, seed: i * 7 + j + 2, rough: 0.8, a: h.u });
        });
      };
      g.shapes.forEach((x, i) => trail(x, i, 5, x.tint || "ink"));
      g.lines.forEach((x, i) => trail(x, g.shapes.length + i, 3.4, "ink"));
      /* 流动：先看得见路，再看得见东西沿着路走 */
      g.paths.forEach((x, i) => {
        if (!x.P) return;
        const u = Math.max(V(o, "run", t), V(o, x.k + ".run", t)),
          p = clamp(a * 2.2 - 1.1) * V(o, x.k + ".on", t),
          h = LE.hot(o, t, x.k),
          c = x.tint || "flow",
          gap = x.loop ? x.len / Math.max(3, Math.round(x.len / 44)) : 44;
        if (p <= 0) return;
        q.line(x.P, { c: h.u > 0.4 ? h.c : c, w: lerp(3, 5, h.u), p: sm(p), a: 0.55 + 0.45 * h.u, dash: [4, 11], rough: 0.4, seed: i + 3 });
        const far = u * x.len,
          put = (s, e) => {
            const v = this.along(x, s);
            q.fill(Pen.oval(v[0], v[1], 8.5 * e), { c, a: p });
          },
          round = s => ((s % x.len) + x.len) % x.len;
        /* 一圈一圈转的，隔几个点换成一个箭头：停着也看得出往哪边转 */
        if (x.loop)
          for (let s = 0, n = 0; s < x.len - 1; s += gap, n++)
            n % 5 ? put(round(s + far), 1) : q.head([this.along(x, round(s + far - 9)), this.along(x, round(s + far + 11))], { c, s: 27, a: p });
        else for (let s = far; s >= 0; s -= gap) if (s <= x.len + 1) put(s, clamp(s / 14) * clamp((x.len - s - 12) / 14)); // 走到头就并进箭头里
        if (!x.loop) q.head([this.along(x, x.len - 16), this.along(x, x.len)], { c: h.u > 0.4 ? h.c : c, s: 22, a: p });
      });
      for (const x of g.lab) {
        const h = LE.hot(o, t, x.k),
          p = clamp(a * 3 - 2) * V(o, x.k + ".on", t),
          f = this.pose(o, x, t),
          c = h.u > 0.4 ? h.c : x.kind === "path" ? x.tint || "flow" : "ink";
        if (p <= 0 || !x.at) continue;
        if (x.in) {
          const v = f(x.in); // 东西转到哪，名字跟到哪，字本身不歪
          q.text(x.name, v[0], v[1], { s: g.fs, c, p, wt: 700 });
          continue;
        }
        if (!x.tag) continue;
        const v = f(x.at),
          S = this.sign(o, x),
          b = g.flat ? [S.x, S.y - x.side * S.h * 0.5] : [x.tag[0] - x.side * 6, S.y],
          e = g.flat ? [b[0], b[1] - x.side * 12] : [b[0] - x.side * 14, b[1]];
        q.line(evenly([b, e, v], 30), { c: h.u > 0.4 ? h.c : "mute", w: lerp(3, 4.5, h.u), p, rough: 0.4 });
        q.fill(Pen.oval(v[0], v[1], 6 + 3 * h.u), { c, a: p });
        kit.swash(q, S.x, S.y, S.w, S.h, h);
        q.text(x.name, S.x, S.y, { s: g.fs, c, p });
      }
      if (o.spec.credit) q.text(`底图：${o.spec.credit}`, 0, g.h / 2 - 18, { s: 24, c: "mute", wt: 500, a });
    },
    tell(o, t) {
      const { shapes, pins, paths } = o.g,
        on = L => L.filter(x => V(o, x.k + ".on", t) > 0.5).map(x => x.k).join("、"),
        go = paths.filter(x => Math.max(V(o, "run", t), V(o, x.k + ".run", t)) > 0.02).map(x => x.k);
      return `图上看得见：${on(shapes) || "没有"}${pins.length ? "；标着：" + on(pins) : ""}${go.length ? "；正在流：" + go.join("、") : ""}`;
    },
    check(o, say, film) {
      const s = o.spec,
        { all, shapes, pins, paths, view, w, h } = o.g;
      if (!shapes.length) return say("error", '没有底图：写成 "shapes": { "壶身": "M100 80 L100 220 L300 220 L300 80 Z" }，后面是 SVG 的路径');
      for (const x of all) {
        const { bad, near, subs } = x.raw;
        if (bad != null) say("error", d(x, bad, near));
        else if (!subs.length) say("error", `“${x.k}”的路径画不出东西：至少要两个点`);
        tinted(x.tint, say, x.k);
      }
      function d(x, i, near) {
        const src = String(x.d == null ? "" : x.d);
        if (!src.trim()) return `“${x.k}”没写路径：写成 "M10 10 L90 10 L90 60 Z" 或 { "d": "M…", "tint": "bad" }`;
        return `“${x.k}”的路径从第 ${i + 1} 个字符起看不懂（“${near.trim()}”附近${i >= src.length ? "，后面少了数" : `，读到的是“${src[i]}”`}）：路径以 M 开头，只认 M L H V C S Q T A Z 和数`;
      }
      named(shapes.concat(pins, paths).map(x => x.k), say, "部位");
      const twice = shapes.concat(pins, paths).map(x => x.k).find((k, i, L) => L.indexOf(k) < i);
      if (twice) say("error", `“${twice}”写了两次（shapes、pins、paths 里不能重名），点它的时候分不清是哪个`);
      for (const [k, p] of Object.entries(obj(s.pins) || {})) if (!pins.some(x => x.k === k)) say("error", `pins 里的“${k}”要写成底图上的位置 [x, y]，写的是 ${JSON.stringify(p)}`);
      if (s.view && !(Array.isArray(s.view) && s.view.length === 4 && s.view[2] > 0 && s.view[3] > 0)) say("error", "view 要写四个数：[左上角 x, 左上角 y, 宽, 高]，照抄 SVG 里的 viewBox");
      const off = (x, y) => x < view[0] - view[2] * 0.02 || y < view[1] - view[3] * 0.02 || x > view[0] + view[2] * 1.02 || y > view[1] + view[3] * 1.02;
      for (const x of all) if (x.raw.subs.some(z => z.p.some(p => off(...p)))) say("warn", `“${x.k}”画到 view [${view.join(", ")}] 外面去了：把 view 放大，或者核对坐标`);
      for (const x of shapes)
        if (x.box && used(o, film, x.k + ".turn")) {
          const R = Math.max(...x.subs.flatMap(z => z.p.map(p => Math.hypot(p[0] - x.hub[0], p[1] - x.hub[1]))));
          if (Math.abs(x.hub[0]) + R > w / 2 + 6 || Math.abs(x.hub[1]) + R > h / 2 + 6) say("warn", `“${x.k}”转起来会转到画面外：把 view 四边放大一点`);
        }
      for (const x of pins) if (off(...x.p)) say("warn", `“${x.k}”标在 view 外面：[${x.p.join(", ")}]`);
      if (o.g.lab.length > 12) say("warn", `一张图上标了 ${o.g.lab.length} 个名字，太挤：不讲的写成 lines，或者加 "label": false`);
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
