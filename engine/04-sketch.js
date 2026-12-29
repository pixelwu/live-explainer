/* Live Explainer v2 · 4/8 线稿
 * 一张线稿就是一块大结构：有哪些东西（nodes）、摆在哪（rows）、谁连着谁（lines）。
 * 整张一直在台上，镜头不动，动的是里面的关系。讲到哪了，看墨色就知道：
 *   铅笔  还没讲到。形状和名字先画出来，让人一眼看到全局
 *   上墨  讲过了
 *   点亮  正在讲的，橙色加粗
 *   断了  被拿掉，或者上游断了跟着断，退成虚线
 * 断开一处，下游谁跟着断，是照着线算出来的，剧本不用一个个写。 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, Pen, part } = LE;
  const V = (o, n, t) => o.tr[n].at(t);
  const SK = (LE.sketch = {});

  /* ═════ 一、读：把剧本里那几行字读成东西和线 ═════ */
  const OPS = /\s*(<-->|<->|-\.->|\.\.>|-->|==>|=>|~>|->|→|⇒|<--|<-|←|---|--|\s-x(?=\s))\s*(?:\|([^|]*)\|\s*)?/g,
    KIND = {
      "~>": "need", // 箭头从用的人指向被靠的：甲 ~> 乙，乙断了，甲跟着断
      "<-->": "both",
      "<->": "both",
      "-.->": "weak",
      "..>": "weak",
      "==>": "main",
      "=>": "main",
      "⇒": "main",
      "<--": "back",
      "<-": "back",
      "←": "back",
      "---": "tie",
      "--": "tie",
      "-x": "stop",
    };
  const several = s =>
    String(s)
      .split(/[,，、&]/)
      .map(x => x.trim())
      .filter(Boolean);
  const blank = x => !x || /^[.·。_-]$/.test(x);

  SK.read = function (src, bad = () => {}) {
    const nodes = new Map(),
      said = new Map(), // 台上写的字 → 名字，两种都认
      wires = [],
      times = new Map();
    const given = src.nodes || {},
      boxes = src.boxes || {};
    const put = (k, v) => {
      if (nodes.has(k) || boxes[k]) return k;
      const s = typeof v === "string" ? { t: v } : Object.assign({}, v);
      if (s.t == null && !s.is) s.t = k;
      if (s.icon && !LE.glyphs[s.icon] && /^[\w-]+$/.test(s.icon)) {
        bad("error", `没有叫 ${s.icon} 的图标，“${k}”先画成方框。有的是：${Object.keys(LE.glyphs).join(" ")}；别的可以直接写一个 emoji`);
        delete s.icon;
      }
      nodes.set(k, s);
      if (s.t) said.set(String(s.t), k);
      return k;
    };
    const texts = new Map(Object.entries(given).map(([k, v]) => [String((typeof v === "string" ? v : v && v.t) || k), k])),
      key = x => (nodes.has(x) || given[x] || boxes[x] ? x : texts.get(x) || said.get(x) || x);
    const rows = (Array.isArray(src.rows) ? src.rows : String(src.rows || "").split("\n"))
      .map(r => (Array.isArray(r) ? r.map(x => String(x == null ? "" : x).trim()) : String(r).trim().split(/\s+/)))
      .filter(r => r.some(x => x))
      .map(r => r.map(x => (blank(x) ? null : key(x))));
    for (const r of rows) for (const k of r) if (k && !boxes[k]) put(k, given[k]);
    for (const k in given) put(k, given[k]);
    const known = x => nodes.has(key(x)) || !!boxes[x];
    /* “表.华东.线下”：线不接在整张图上，接在里面的那一格 */
    const part = x => {
      const i = x.indexOf("."),
        h = i > 0 && !known(x) ? key(x.slice(0, i)) : "",
        s = h && (nodes.get(h) || given[h]);
      return s && typeof s === "object" && s.is && s.is !== "node" ? [h, x.slice(i + 1)] : [key(x), ""];
    };
    const link = (a, b, kind, t, more) => {
      if (kind === "back") [a, b, kind] = [b, a, "go"];
      const [[A, pa], [B, pb]] = [part(String(a)), part(String(b))];
      [a, b] = [A, B];
      put(a);
      put(b);
      let id = a + (pa && "." + pa) + ">" + b + (pb && "." + pb);
      const n = (times.get(id) || 0) + 1;
      times.set(id, n);
      if (n > 1) id += "#" + n;
      wires.push(Object.assign({ id, from: a, to: b, kind, t: t || "" }, pa ? { fromPart: pa } : null, pb ? { toPart: pb } : null, more));
    };
    for (const raw of [].concat(src.lines || [])) {
      if (raw && typeof raw === "object") {
        link(raw.from, raw.to, raw.kind || "go", raw.t || raw.word, raw.bend != null ? { bend: raw.bend } : null);
        continue;
      }
      const s = String(raw).trim(),
        ops = [...s.matchAll(OPS)];
      if (!ops.length) {
        bad("error", `“${s}”看不出谁连着谁，写成：甲 -> 乙 : 线上的字`);
        continue;
      }
      const side = [];
      let at = 0;
      for (const m of ops) {
        side.push(s.slice(at, m.index));
        at = m.index + m[0].length;
      }
      side.push(s.slice(at));
      /* 冒号后面是线上的字。可名字里也许就带冒号，所以先看整段是不是一个已有的名字 */
      const last = side.length - 1;
      let word = "";
      if (!several(side[last]).every(known)) {
        const i = side[last].search(/[:：]/);
        if (i > 0) {
          word = side[last].slice(i + 1).trim();
          side[last] = side[last].slice(0, i);
        }
      }
      ops.forEach((m, i) => {
        const kind = KIND[m[1].trim()] || "go";
        for (const a of several(side[i]))
          for (const b of several(side[i + 1])) link(a, b, kind, m[2] || (i === ops.length - 1 ? word : ""));
      });
    }
    const frames = Object.entries(boxes).map(([id, b]) => ({
      id,
      t: (b && b.t) || id,
      of: [].concat(Array.isArray(b) ? b : (b && b.of) || []).map(key),
      tint: b && b.tint,
      wall: b && b.wall,
      doors: b && b.doors,
    }));
    const inside = f => [...new Set(f.of.flatMap(k => (frames.some(x => x.id === k && x !== f) ? inside(frames.find(x => x.id === k)) : nodes.has(k) ? [k] : [])))];
    for (const f of frames) {
      f.all = inside(f);
      f.deep = 0;
      if (!f.all.length) bad("error", `框“${f.id}”里没有东西：写成 "${f.id}": ["甲", "乙"]`);
    }
    for (const f of frames) f.deep = frames.filter(x => x !== f && x.all.length < f.all.length && x.all.every(k => f.all.includes(k))).length;
    walls(frames, wires, key, bad);
    for (const [k, s] of nodes) {
      if (!s.gate) continue;
      if (s.gate === "or") s.need = "any";
      else if (s.gate !== "and") bad("error", `“${k}”的 gate 只有两种：and 是缺一不可，or 是有一个就行；写的是 ${s.gate}`);
      if (wires.filter(w => w.to === k).length < 2) bad("warn", `“${k}”写了 gate，可通进来的线不到两条，说不上“都要”还是“有一个就行”`);
    }
    const sk = { nodes, wires, frames: frames.filter(f => f.all.length), key, head: x => part(x)[0] };
    const lost = rows.length ? [...nodes.keys()].filter(k => !rows.some(r => r.includes(k))) : [];
    if (lost.length) {
      bad("error", `rows 里没给 ${lost.join("、")} 留位置`);
      rows.push(lost);
    }
    sk.grid = seats(rows.length ? rows : arrange(nodes, wires, src.dir), bad);
    return sk;
  };

  /* 实墙隔开里外：穿墙的线，开了门的才过得去，没开门的停在墙上 */
  function walls(frames, wires, key, bad) {
    for (const f of frames) {
      if (f.wall && !["solid", "dashed"].includes(f.wall)) bad("error", `框“${f.id}”的 wall 只有两种：solid 实墙，dashed 看得见但拦不住；写的是 ${f.wall}`);
      const doors = new Map(
        (Array.isArray(f.doors) ? f.doors.map(d => [d, ""]) : Object.entries(f.doors || {})).map(([d, t]) => {
          const [a, b] = String(d).split(/\s*(?:<->|->|→|>)\s*/);
          return [`${key(a)}>${key(b || "")}`, String(t === true ? "" : t)];
        }),
      );
      if (f.wall === "solid")
        for (const w of wires) {
          const [a, b] = [f.all.includes(w.from) || w.from === f.id, f.all.includes(w.to) || w.to === f.id];
          if (a === b) continue;
          const d = [w.id, `${w.from}>${w.to}`, `${w.to}>${w.from}`].find(x => doors.has(x));
          if (d == null) w.halt = f.id;
          else {
            w.door = { f: f.id, t: doors.get(d) };
            doors.delete(d);
          }
        }
      if (f.wall === "solid" || f.doors) for (const d of doors.keys()) bad("error", `框“${f.id}”的门开在 ${d}，可没有一条穿过它的线叫这个名字：lines 里先写 ${d.replace(">", " -> ")}${f.wall === "solid" ? "" : "，再给框写 \"wall\": \"solid\""}`);
    }
  }

  /* 没写 rows 的，照着线摆：一整圈就摆成圈；其余按离源头几步分列，同一家的挨在一起 */
  function arrange(nodes, wires, dir) {
    const ids = [...nodes.keys()],
      out = new Map(ids.map(k => [k, []])),
      into = new Map(ids.map(k => [k, 0]));
    for (const w of wires)
      if (out.has(w.from) && out.has(w.to) && w.from !== w.to && !out.get(w.from).includes(w.to)) {
        out.get(w.from).push(w.to);
        into.set(w.to, into.get(w.to) + 1);
      }
    const bend = L => {
      const n = Math.ceil(L.length / 2);
      return [L.slice(0, n), L.slice(n).reverse()];
    };
    if (ids.length > 2 && ids.every(k => out.get(k).length === 1 && into.get(k) === 1)) {
      const ring = [ids[0]];
      while (ring.length < ids.length && !ring.includes(out.get(ring[ring.length - 1])[0])) ring.push(out.get(ring[ring.length - 1])[0]);
      if (ring.length === ids.length) return bend(ring);
    }
    const seen = new Map(),
      fwd = new Map(ids.map(k => [k, []]));
    const visit = k => {
      seen.set(k, 1);
      for (const c of out.get(k)) {
        if (seen.get(c) === 1) continue; // 回头线，不参加分列
        fwd.get(k).push(c);
        if (!seen.has(c)) visit(c);
      }
      seen.set(k, 2);
    };
    const roots = ids.filter(k => !into.get(k));
    roots.forEach(visit);
    for (const k of ids)
      if (!seen.has(k)) {
        roots.push(k);
        visit(k);
      }
    const deep = new Map(ids.map(k => [k, 0]));
    for (let i = 0; i < ids.length; i++) for (const k of ids) for (const c of fwd.get(k)) deep.set(c, Math.max(deep.get(c), deep.get(k) + 1));
    const kids = new Map(ids.map(k => [k, []])),
      own = new Set(roots);
    for (const k of ids.slice().sort((a, b) => deep.get(a) - deep.get(b)))
      for (const c of fwd.get(k))
        if (!own.has(c) && deep.get(c) === deep.get(k) + 1) {
          own.add(c);
          kids.get(k).push(c);
        }
    const cols = Math.max(...deep.values()) + 1,
      rows = [];
    if (roots.length === 1 && ids.length > 5 && ids.every(k => kids.get(k).length < 2)) return bend(ids.slice().sort((a, b) => deep.get(a) - deep.get(b))); // 一长串：折成两行
    const sit = k => {
      const r0 = rows.length;
      if (!kids.get(k).length) rows.push(Array(cols).fill(null));
      else kids.get(k).forEach(sit);
      for (let r = r0; r < rows.length; r++) rows[r][deep.get(k)] = k;
    };
    roots.forEach(sit);
    return dir === "down" ? rows[0].map((_, c) => rows.map(r => r[c])) : rows;
  }

  /* 每个名字占哪几格。一行写得比别的行少，就在这一行里匀开；同一个名字连着写几格，就占那几格的正中 */
  function seats(rows, bad) {
    const gcd = (a, b) => (b ? gcd(b, a % b) : a),
      N = Math.max(1, ...rows.map(r => r.length));
    let K = rows.reduce((k, r) => (k * r.length) / gcd(k, r.length), 1);
    if (K > 720) {
      rows = rows.map(r => r.concat(Array(N - r.length).fill(null)));
      K = N;
    }
    const seat = new Map(),
      cells = new Map();
    rows.forEach((r, i) =>
      r.forEach((k, j) => {
        if (!k) return;
        const c0 = (j * K) / r.length,
          c1 = ((j + 1) * K) / r.length,
          s = seat.get(k);
        cells.set(k, (cells.get(k) || 0) + (c1 - c0));
        if (!s) seat.set(k, { c0, c1, r0: i, r1: i + 1 });
        else Object.assign(s, { c0: Math.min(s.c0, c0), c1: Math.max(s.c1, c1), r0: Math.min(s.r0, i), r1: i + 1 });
      }),
    );
    for (const [k, s] of seat)
      if (cells.get(k) < (s.c1 - s.c0) * (s.r1 - s.r0) - 1e-6)
        for (const [m, q] of seat)
          if (m !== k && q.c0 < s.c1 && s.c0 < q.c1 && q.r0 < s.r1 && s.r0 < q.r1) {
            bad("error", `rows 里 ${k} 写了几处，中间夹着 ${m}：同一个名字占的格子要连成一整块`);
            break;
          }
    return { seat, K, R: rows.length, N };
  }

  /* ═════ 二、摆：先按字的大小排开，再看线够不够地方走，最后整张放大到铺满 ═════ */
  const GX = 84,
    GY = 44, // 两样东西之间最少留多宽
    TAG = 28; // 线上的字多大
  const tagW = s => LE.measure(s, TAG) + 34;

  SK.lay = function (sk, size, area) {
    const { seat, K, R, N } = sk.grid,
      keys = [...sk.nodes.keys()].filter(k => seat.has(k)),
      gx = new Float64Array(K + 1),
      gy = new Float64Array(R + 1);
    for (const f of sk.frames) {
      const q = f.all.map(k => seat.get(k)).filter(Boolean);
      f.c0 = Math.min(...q.map(s => s.c0));
      f.c1 = Math.max(...q.map(s => s.c1));
      f.r0 = Math.min(...q.map(s => s.r0));
      f.r1 = Math.max(...q.map(s => s.r1));
      gx[f.c0] += 34;
      gx[f.c1] += 34;
      gy[f.r0] += 62;
      gy[f.r1] += 34;
    }
    const wide = k => seat.get(k).c1 - seat.get(k).c0,
      tall = k => seat.get(k).r1 - seat.get(k).r0;
    const place = (ex, ey) => {
      const col = new Float64Array(K);
      for (const k of keys.slice().sort((a, b) => wide(a) - wide(b))) {
        const q = seat.get(k);
        let has = 0;
        for (let c = q.c0; c < q.c1; c++) has += col[c] + (c > q.c0 ? gx[c] : 0);
        const lack = size.get(k).w + GX - has;
        if (lack > 0) for (let c = q.c0; c < q.c1; c++) col[c] += lack / (q.c1 - q.c0);
      }
      const L = new Float64Array(K + 1);
      L[0] = gx[0];
      for (let c = 0; c < K; c++) L[c + 1] = L[c] + col[c] + ex + gx[c + 1];
      /* 一行有一条基准线，线从基准线上走：图标比名字高，方框居中，这样排出来箭头才是平的 */
      const up = new Float64Array(R).fill(20),
        dn = new Float64Array(R).fill(20),
        more = new Float64Array(R),
        Y = new Float64Array(R);
      for (const k of keys)
        if (tall(k) === 1) {
          const z = size.get(k),
            r = seat.get(k).r0;
          up[r] = Math.max(up[r], z.h / 2 + z.ay);
          dn[r] = Math.max(dn[r], z.h / 2 - z.ay);
        }
      const run = () => {
        Y[0] = gy[0] + up[0];
        for (let r = 1; r < R; r++) Y[r] = Y[r - 1] + dn[r - 1] + GY + ey + gy[r] + more[r] + up[r];
      };
      run();
      for (const k of keys.filter(k => tall(k) > 1).sort((a, b) => tall(a) - tall(b))) {
        const q = seat.get(k),
          lack = size.get(k).h - (Y[q.r1 - 1] + dn[q.r1 - 1] - Y[q.r0] + up[q.r0]);
        if (lack > 0) {
          for (let r = q.r0 + 1; r < q.r1; r++) more[r] += lack / (q.r1 - q.r0 - 1);
          run();
        }
      }
      const P = new Map();
      for (const k of keys) {
        const q = seat.get(k),
          z = size.get(k);
        P.set(k, {
          x: (L[q.c0] + L[q.c1] - gx[q.c1]) / 2,
          y: (Y[q.r0] + Y[q.r1 - 1]) / 2 - z.ay,
          w: z.w,
          h: z.h,
          port: z.port,
          seat: q,
        });
      }
      for (const f of sk.frames) {
        const q = f.all.map(k => P.get(k)).filter(Boolean),
          d = 28 + f.deep * 30,
          x0 = Math.min(...q.map(b => b.x - b.w / 2)) - d,
          x1 = Math.max(...q.map(b => b.x + b.w / 2)) + d,
          y0 = Math.min(...q.map(b => b.y - b.h / 2)) - d - 28,
          y1 = Math.max(...q.map(b => b.y + b.h / 2)) + d;
        P.set(f.id, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, seat: f, of: f.all, port: null });
      }
      const all = [...P.values()],
        x0 = Math.min(...all.map(b => b.x - b.w / 2)),
        x1 = Math.max(...all.map(b => b.x + b.w / 2)),
        y0 = Math.min(...all.map(b => b.y - b.h / 2)),
        y1 = Math.max(...all.map(b => b.y + b.h / 2));
      return { P, x0, x1, y0, y1 };
    };
    /* 线和线上的字也要占地方：走一遍，不够就把那道缝撑开，再来。
     * 头几遍不管字压不压东西，先按最顺的走法把缝撑够；后几遍才较真，该绕的让它绕 */
    let at = place(0, 0),
      W = routes(sk, at.P, true);
    for (let pass = 0; pass < 6; pass++) {
      const nx = new Map(),
        ny = new Map(),
        want = (m, i, d) => d > 1 && m.set(i, Math.max(m.get(i) || 0, d));
      for (const r of W) {
        const A = at.P.get(r.w.from),
          B = at.P.get(r.w.to);
        if (r.way === "x") {
          const [l, m] = A.x < B.x ? [A, B] : [B, A];
          if (l.seat.c1 <= m.seat.c0) want(nx, l.seat.c1, (r.w.tag ? tagW(r.w.tag) + 92 : 74) - (m.x - m.w / 2 - l.x - l.w / 2));
        } else if (r.way === "y") {
          const [u, d] = A.y < B.y ? [A, B] : [B, A];
          if (u.seat.r1 <= d.seat.r0) want(ny, u.seat.r1, (r.w.tag ? 122 : 60) - (d.y - d.h / 2 - u.y - u.h / 2));
        } else if (r.way === "over") want(ny, Math.min(A.seat.r0, B.seat.r0), (r.w.tag ? 104 : 78) - gy[Math.min(A.seat.r0, B.seat.r0)]);
        else if (r.way === "under") want(ny, Math.max(A.seat.r1, B.seat.r1), (r.w.tag ? 104 : 78) - gy[Math.max(A.seat.r1, B.seat.r1)]);
        else if (r.way === "left") want(nx, Math.min(A.seat.c0, B.seat.c0), (r.w.tag ? tagW(r.w.tag) + 40 : 84) - gx[Math.min(A.seat.c0, B.seat.c0)]);
        else if (r.way === "right") want(nx, Math.max(A.seat.c1, B.seat.c1), (r.w.tag ? tagW(r.w.tag) + 40 : 84) - gx[Math.max(A.seat.c1, B.seat.c1)]);
      }
      if (!nx.size && !ny.size && pass > 2) break;
      nx.forEach((d, i) => (gx[i] += d));
      ny.forEach((d, i) => (gy[i] += d));
      at = place(0, 0);
      W = routes(sk, at.P, pass < 2);
    }
    /* 线拱出去的那一截，也算在整张的大小里 */
    const span = (at, W) => {
      const xs = W.flatMap(r => r.pts.map(p => p[0]).concat(r.tag ? [r.tag[0] - tagW(r.w.tag) / 2 - 6, r.tag[0] + tagW(r.w.tag) / 2 + 6] : [])),
        ys = W.flatMap(r => r.pts.map(p => p[1])),
        x0 = Math.min(at.x0, ...xs),
        x1 = Math.max(at.x1, ...xs),
        y0 = Math.min(at.y0, ...ys),
        y1 = Math.max(at.y1, ...ys);
      return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 };
    };
    let U = span(at, W),
      s = Math.min(area.w / U.w, area.h / U.h, 1.3);
    const ex = clamp((area.w / s - U.w) / K, 0, (220 * N) / K),
      ey = R > 1 ? clamp((area.h / s - U.h) / (R - 1), 0, 96) : 0;
    if (ex > 0.5 || ey > 0.5) {
      at = place(ex, ey);
      W = routes(sk, at.P);
      U = span(at, W);
      s = Math.min(area.w / U.w, area.h / U.h, 1.3);
    }
    const cx = (U.x0 + U.x1) / 2,
      cy = (U.y0 + U.y1) / 2,
      to = p => [area.x + (p[0] - cx) * s, area.y + (p[1] - cy) * s];
    return {
      s,
      at: new Map([...at.P].map(([k, b]) => [k, { p: to([b.x, b.y]), w: b.w, h: b.h }])),
      wires: new Map(W.map(r => [r.w.id, { pts: r.pts.map(to), tag: r.tag && to(r.tag), way: r.way }])),
    };
  };

  /* ───────── 线怎么走 ─────────
   * 每条线都有几种走法：横着出去、竖着出去、从上面或下面绕过去。哪种撞到的东西少、跟别的线缠得少，就走哪种。 */
  const cube = (a, b, c, d, n = 28) => {
    const p = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        u = 1 - t,
        [e, f, g, h] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      p.push([e * a[0] + f * b[0] + g * c[0] + h * d[0], e * a[1] + f * b[1] + g * c[1] + h * d[1]]);
    }
    return p;
  };
  const inBox = (p, b, pad) => Math.abs(p[0] - b.x) < b.w / 2 + pad && Math.abs(p[1] - b.y) < b.h / 2 + pad;
  const crosses = (a, b, c, d) => {
    const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0;
  };
  const door = (b, side, off, gap) => {
    const q = (b.port && b.port[side]) || { L: [-b.w / 2, 0], R: [b.w / 2, 0], T: [0, -b.h / 2], B: [0, b.h / 2] }[side];
    return side === "L" || side === "R"
      ? [b.x + q[0] + (side === "L" ? -gap : gap), b.y + q[1] + off]
      : [b.x + q[0] + off, b.y + q[1] + (side === "T" ? -gap : gap)];
  };
  /* 接在某一格上的线，从那一格的高度（或那一列的位置）出图，这样图里图外是一笔直的。
   * 格子离边还远，就走格线：格线上没有字，不会压着别的数 */
  const portOf = (b, r) => {
    const near = (gap, all) => gap < all * 0.1;
    const y = near(b.w / 2 - Math.abs(r.x) - r.w / 2, b.w) || r.w > b.w * 0.55 ? r.y : r.y + r.h / 2,
      x = near(b.h / 2 - Math.abs(r.y) - r.h / 2, b.h) || r.h > b.h * 0.55 ? r.x : r.x + r.w / 2;
    return { L: [-b.w / 2, y], R: [b.w / 2, y], T: [x, -b.h / 2], B: [x, b.h / 2] };
  };
  function routes(sk, P0, easy) {
    /* 一条线的两头各占多大：接在格子上的，出口换成那一格的 */
    const ends = new Map(),
      P = {
        has: k => P0.has(k),
        get: k => P0.get(k),
        end(w, e) {
          const b = P0.get(w[e]),
            r = w[e + "Box"];
          if (!r) return b;
          const id = w.id + e;
          if (!ends.has(id)) ends.set(id, Object.assign({}, b, { port: portOf(b, r) }));
          return ends.get(id);
        },
      };
    const list = sk.wires.filter(w => P.has(w.from) && P.has(w.to) && w.from !== w.to);
    const sep = w => {
      const A = P.get(w.from),
        B = P.get(w.to);
      return [Math.abs(B.x - A.x) - (A.w + B.w) / 2, Math.abs(B.y - A.y) - (A.h + B.h) / 2];
    };
    /* 整张图的走向：只能横着走的多，还是只能竖着走的多 */
    let hor = 0;
    for (const w of list) {
      const [x, y] = sep(w);
      hor += (x > 0) - (y > 0) + (x > 0 && y > 0 ? (x > y ? 0.1 : -0.1) : 0);
    }
    /* 两样东西上下对着（占着同一列），就竖着走；左右对着，就横着走 */
    const lap = (w, a, b) => {
      const p = P.get(w.from).seat,
        q = P.get(w.to).seat;
      return p[a] < q[b] && q[a] < p[b];
    };
    const main = hor >= 0 ? "x" : "y",
      first = w => {
        const [x, y] = sep(w);
        if (y > 12 && lap(w, "c0", "c1")) return "y";
        if (x > 12 && lap(w, "r0", "r1")) return "x";
        return x > 12 && (y <= 12 || main === "x") ? "x" : y > 12 ? "y" : x > 12 ? "x" : "z";
      };
    /* 从同一边出去、进来的几条线，按对面的位置排开，别叠在一个点上 */
    const doors = new Map(),
      sideOf = (w, end) => {
        const A = P.get(w.from),
          B = P.get(w.to),
          f = first(w);
        if (f === "y") return (B.y > A.y) === (end === "from") ? "B" : "T";
        return (B.x > A.x) === (end === "from") ? "R" : "L";
      };
    for (const w of list)
      for (const end of ["from", "to"]) {
        const k = w[end] + (w[end + "Part"] ? "." + w[end + "Part"] : "") + " " + sideOf(w, end);
        (doors.get(k) || doors.set(k, []).get(k)).push([w, end]);
      }
    const off = new Map();
    for (const [k, L] of doors) {
      const flat = /[LR]$/.test(k),
        b = P.get(L[0][0][L[0][1]]),
        far = ([w, e]) => P.get(w[e === "from" ? "to" : "from"])[flat ? "y" : "x"];
      L.sort((a, b) => far(a) - far(b));
      const gap = Math.min(L.some(x => x[1] === "to") ? 26 : 12, ((flat ? b.h : b.w) * 0.62) / L.length);
      L.forEach(([w, e], i) => off.set(w.id + e, (i - (L.length - 1) / 2) * gap));
    }
    const done = [],
      tags = [],
      nodes = [...P0].filter(([, b]) => !b.of);
    /* 线上的字：默认放中间，撞到东西就沿着线挪一挪。挪不开的，说明这条线该换个走法 */
    const count = (id, end) => list.filter(w => w[end] === id).length;
    const tagSpot = (w, pts) => {
      const n = pts.length - 1,
        want = count(w.from, "from") > 1 && count(w.to, "to") < 2 ? 0.58 : count(w.to, "to") > 1 && count(w.from, "from") < 2 ? 0.42 : 0.5,
        W = tagW(w.tag),
        h = 46;
      let best = null;
      for (const u of [0, 0.07, -0.07, 0.14, -0.14, 0.21, -0.21, 0.28, -0.28].map(d => clamp(want + d, 0.14, 0.86))) {
        const p = pts[Math.round(u * n)],
          hit = (b, pad) => Math.abs(p[0] - b.x) < (W + b.w) / 2 + pad && Math.abs(p[1] - b.y) < (h + b.h) / 2 + pad;
        let c = Math.abs(u - want) * 50;
        for (const [, b] of nodes) if (hit(b, 4)) c += 110;
        for (const b of tags) if (b.id !== w.id && hit(b, 8)) c += 130;
        for (const q of done) if (q.w !== w) for (const m of q.pts) if (Math.abs(m[0] - p[0]) < W / 2 && Math.abs(m[1] - p[1]) < h / 2 + 4) c += 11;
        if (!best || c < best.c) best = { c, p, box: { id: w.id, x: p[0], y: p[1], w: W, h } };
      }
      return best;
    };
    /* 先走短的、直的，长的再去绕它们 */
    for (const w of list.slice().sort((a, b) => Math.max(...sep(a)) - Math.max(...sep(b)))) {
      const A = P.end(w, "from"),
        B = P.end(w, "to"),
        [sx, sy] = sep(w),
        a = off.get(w.id + "from"),
        b = off.get(w.id + "to"),
        E = w.kind === "tie" ? 6 : 11,
        f = first(w),
        ways = [];
      const stops = nodes.filter(([k]) => k !== w.from && k !== w.to && !(A.of && A.of.includes(k)) && !(B.of && B.of.includes(k))).map(x => x[1]);
      if (sx > 12) {
        const d = B.x > A.x ? 1 : -1,
          p = door(A, d > 0 ? "R" : "L", a, 6),
          q = door(B, d > 0 ? "L" : "R", b, E),
          m = clamp(Math.abs(q[0] - p[0]) * 0.5, 16, 210);
        ways.push({ way: "x", bias: f === "x" ? 0 : 70, pts: cube(p, [p[0] + d * m, p[1]], [q[0] - d * m, q[1]], q) });
      }
      if (sy > 12) {
        const d = B.y > A.y ? 1 : -1,
          p = door(A, d > 0 ? "B" : "T", a, 6),
          q = door(B, d > 0 ? "T" : "B", b, E),
          m = clamp(Math.abs(q[1] - p[1]) * 0.5, 14, 150);
        ways.push({ way: "y", bias: f === "y" ? 0 : 70, pts: cube(p, [p[0], p[1] + d * m], [q[0], q[1] - d * m], q) });
      }
      if (!ways.length) ways.push({ way: "z", bias: 40, pts: cube([A.x, A.y], [A.x, A.y], [B.x, B.y], [B.x, B.y]).filter(p => !inBox(p, A, 4) && !inBox(p, B, 9)) });
      const dx = Math.abs(B.x - A.x),
        dy = Math.abs(B.y - A.y);
      for (const d of [-1, 1]) {
        const s = d < 0 ? "T" : "B",
          k = Math.min(18, dx * 0.06) * Math.sign(B.x - A.x || 1),
          p = door(A, s, k, 6),
          q = door(B, s, -k, E),
          edge = d < 0 ? Math.min(p[1], q[1]) : Math.max(p[1], q[1]),
          y = edge + d * (52 + Math.min(40, dx * 0.05)) * 1.34;
        if (dx > 60) ways.push({ way: d < 0 ? "over" : "under", bias: 95 - (d > 0 ? 6 : 0), pts: cube(p, [p[0], y], [q[0], y], q) });
        const s2 = d < 0 ? "L" : "R",
          p2 = door(A, s2, 0, 6),
          q2 = door(B, s2, 0, E),
          e2 = d < 0 ? Math.min(p2[0], q2[0]) : Math.max(p2[0], q2[0]),
          x = e2 + d * (52 + Math.min(40, dy * 0.05)) * 1.34;
        if (dy > 60) ways.push({ way: d < 0 ? "left" : "right", bias: 95 - (d > 0 ? 6 : 0), pts: cube(p2, [x, p2[1]], [x, q2[1]], q2) });
      }
      if (w.bend != null) ways.push({ way: "z", bias: -1e4, pts: Pen.curve([A.x, A.y], [B.x, B.y], +w.bend, 40).filter(p => !inBox(p, A, 6) && !inBox(p, B, E)) });
      let best = null;
      for (const y of ways) {
        if (y.pts.length < 2) continue;
        let c = y.bias,
          len = 0;
        const n = y.pts.length;
        for (let i = 0; i < n; i++) {
          if (i) len += Math.hypot(y.pts[i][0] - y.pts[i - 1][0], y.pts[i][1] - y.pts[i - 1][1]);
          if (stops.some(s => inBox(y.pts[i], s, 12))) c += 60;
          if (i > 3 && i < n - 4) for (const r of done) if (r.pts.some(p => Math.abs(p[0] - y.pts[i][0]) < 11 && Math.abs(p[1] - y.pts[i][1]) < 11)) c += 7;
        }
        for (const r of done)
          for (let i = 2; i < n - 2; i += 2)
            for (let j = 2; j < r.pts.length - 2; j += 2)
              if (crosses(y.pts[i - 2], y.pts[i], r.pts[j - 2], r.pts[j])) c += 34;
        c += len * 0.05;
        for (const p of y.pts) if (tags.some(b => inBox(p, b, 3))) c += 11;
        const spot = w.tag && !easy ? tagSpot(w, y.pts) : null;
        if (spot) c += spot.c;
        if (!best || c < best.c) best = Object.assign(y, { c, spot });
      }
      if (!best) continue;
      done.push(Object.assign(best, { w }));
      if (best.spot) tags.push(best.spot.box);
    }
    /* 线都定了，字再各自挪到最空的地方 */
    for (const r of done) {
      if (!r.w.tag || easy) continue;
      const b = tagSpot(r.w, r.pts);
      r.tag = b.p;
      Object.assign(tags.find(x => x.id === r.w.id), b.box);
    }
    return done;
  }

  /* ═════ 三、画 ═════ */
  /* 一样东西此刻的墨色。看的人自己动手点着看的时候（film.hand），照他点的来 */
  const look = (o, t, env) => {
    const s = { ink: V(o, "ink", t), lit: V(o, "lit", t), out: V(o, "out", t), gone: V(o, "gone", t), hue: V(o, "hue", t), fade: 1 },
      h = env.film.hand;
    if (h && h.sk === o.sk) {
      const r = h.rel.get(o.id),
        u = h.u;
      if (h.id) {
        s.lit = lerp(s.lit, r ? 1 : 0, u);
        s.fade = lerp(1, r ? 1 : 0.5, u);
        if (r) {
          s.hue = r === "up" ? "flow" : r === "me" ? "ink" : "key"; // 点中的那个用粗墨线，一眼看出是它
          s.ink = Math.max(s.ink, u);
        }
      } else s.lit *= 1 - u;
      s.out = lerp(s.out, h.dead.has(o.id) ? 1 : 0, u);
      s.gone = lerp(s.gone, h.gone.has(o.id) ? 1 : 0, u);
      if (s.out > 0.01) s.ink = Math.max(s.ink, u);
    }
    return s;
  };
  /* 点亮那一下轻轻鼓一鼓，随后就停住，不一直晃 */
  const bump = (tr, t) => {
    const k = tr.seg(t);
    return k.to > k.from && t < k.a + 0.5 ? Math.sin(Math.PI * clamp((t - k.a) / 0.5)) : 0;
  };
  /* 铅笔 → 上墨 → 断了，三层叠着换 */
  function layers(q, s, a, draw) {
    const g = q.c,
      A = g.globalAlpha * s.fade;
    if (s.ink < 1 && s.out < 1) {
      g.globalAlpha = A * (1 - step(0.25, 1, s.ink)) * (1 - s.out);
      q.lead = 1;
      draw(a, 0);
      q.lead = 0;
    }
    if (s.ink > 0 && s.out < 1) {
      g.globalAlpha = A * (1 - s.out);
      draw(s.ink, s.lit);
    }
    if (s.out > 0) {
      g.globalAlpha = A * s.out;
      q.lead = 1;
      q.dash = [13, 12];
      draw(1, 0);
      q.lead = 0;
      q.dash = null;
    }
    g.globalAlpha = A;
  }
  const cross = (q, x, y, r, p) => {
    if (p <= 0) return;
    q.line([[x - r, y - r], [x + r, y + r]], { c: "bad", w: 8, p: clamp(p * 2), seed: 3 });
    q.line([[x + r, y - r], [x - r, y + r]], { c: "bad", w: 8, p: clamp(p * 2 - 1), seed: 7 });
  };
  const PROPS = () => ({ ink: 0, lit: 0, out: 0, gone: 0, hue: "key" });

  /* 折行折匀：九个字折成五加四，不折成七加二 */
  const fold = (s, fs, max) => {
    const L = LE.wrap(s, fs, max);
    if (L.length < 2 || String(s).includes("\n")) return L;
    const E = LE.wrap(s, fs, LE.measure(s, fs) / L.length + fs * 0.7);
    return E.length === L.length ? E : L;
  };

  const NOTE = 26,
    PIC = tall => (tall ? [196, 322] : [330, 186]); // 里面还有一张线稿的，画成一张小画
  /* 新画法底下的那行小字：先按最长的一句把地方留好，讲到一半才不用挪图 */
  SK.caption = function (notes, g) {
    const fs = Math.max(NOTE, Math.round((g.fs || NOTE) * 0.95)),
      jot = memoFold(fs, Math.max(320, g.w - 40));
    return { fs, jot, h: Math.max(...notes.map(x => jot(x).length)) * fs * 1.3 + 16 };
  };
  const memoFold = (fs, max) => {
    const memo = new Map();
    return x => memo.get(x) || (memo.set(x, fold(String(x), fs, max)), memo.get(x));
  };
  SK.drawCaption = function (q, o, t) {
    const m = o.tr.cap.mix(t),
      { fs, jot, h } = o.cap,
      st = { s: fs, wt: 600, c: "ink", halo: 7 },
      y = o.g.h / 2 + h / 2 + 2;
    if (m.from !== m.to && m.u < 0.25 && m.from) q.text(jot(m.from), 0, y, { ...st, a: 1 - m.u * 4 });
    else if (m.to) q.text(jot(m.to), 0, y, { ...st, p: m.from !== m.to ? clamp((m.u - 0.1) / 0.8) : 1 });
  };
  part("node", {
    z: 3,
    grow: 0.6,
    seat: true,
    make(s) {
      const pic = s.card ? "card" : s.icon ? "icon" : s.plain ? "plain" : "box",
        fs = pic === "card" ? 34 : pic === "icon" ? 32 : 38,
        pw = PIC(s._tall),
        memo = new Map(),
        cut = (x, z, m) => {
          const k = z + x;
          if (!memo.has(k)) memo.set(k, fold(x, z, m));
          return memo.get(k);
        };
      const texts = [String(s.t || "")].concat(s._texts || []).map(x => cut(x, fs, s.wrap ? s.wrap * fs : 304)),
        tw = Math.max(0, ...texts.flat().map(l => LE.measure(l, fs))),
        rows = Math.max(1, ...texts.map(x => x.length)),
        nm = Math.max(248, tw),
        notes = [s.note].concat(s._notes || []).filter(Boolean).map(x => cut(String(x), NOTE, nm)),
        nh = notes.length ? Math.max(...notes.map(x => x.length)) * 34 + 10 : 0,
        nw = Math.max(0, ...notes.flat().map(l => LE.measure(l, NOTE))),
        num = s.n != null && pic !== "plain" ? 62 : 0,
        nn = num ? LE.measure((s._fed ? "88888" : String(s.n)) + (s.unit || ""), 44) + 12 : 0,
        bw = pic === "icon" ? 100 : pic === "card" ? pw[0] : Math.max(118, tw + 56, num ? 176 : 0, num ? LE.measure((s._fed ? "88888" : String(s.n)) + (s.unit || ""), 50) + 48 : 0),
        th = rows * fs * 1.28,
        bh = pic === "icon" ? 104 : pic === "card" ? pw[1] : th + num + (pic === "plain" ? 12 : 36),
        lab = pic === "icon" || pic === "card" ? th + 10 + num * 0.8 : 0,
        h = bh + lab + nh,
        w = Math.max(bw, lab ? tw : 0, lab ? nn : 0, nw),
        ay = -h / 2 + bh / 2,
        dx = pic === "icon" ? 56 : bw / 2;
      return {
        w,
        h,
        ay,
        port: { L: [-dx, ay], R: [dx, ay], T: [0, -h / 2], B: [0, h / 2] },
        slack: nh && !s.note ? nh : 0, // 底下留给小字的地方。小字没写出来之前，线照样接到边上
        pic,
        fs,
        bw,
        bh,
        tw,
        th,
        lab,
        nh,
        num,
        say: x => cut(String(x), fs, s.wrap ? s.wrap * fs : 304).join("\n"),
        jot: x => cut(String(x), NOTE, nm).join("\n"),
        props: Object.assign(PROPS(), { t: String(s.t || ""), icon: s.icon || "", sub: String(s.note || ""), badge: 0 }, num ? { n: +s.n } : null),
      };
    },
    box(o, key) {
      const g = o.g;
      if (key === "pic" || key === "root" || key === "body") return { x: 0, y: g.ay, w: g.bw, h: g.bh };
      return null;
    },
    draw(q, o, t, a, env) {
      const g = o.g,
        c = q.c,
        s = look(o, t, env),
        k = 1 + 0.06 * bump(o.tr.lit, t),
        tint = V(o, "tint", t),
        name = o.tr.t.mix(t),
        icon = V(o, "icon", t),
        near = g.pic === "card" ? env.z || 1 : 1, // 钻进这一格里面时，框变细，框外的名字让开
        thin = Math.max(1, near / 1.2),
        away = 1 - step(1.7, 3, near);
      c.save();
      c.translate(0, g.ay);
      c.scale(k, k);
      c.translate(0, -g.ay);
      const words = (y, p, lit) => {
        const u = name.from !== name.to ? name.u : 1,
          st = { s: g.fs, c: "ink", wt: 750, halo: g.pic === "box" ? 0 : 8 };
        if (u < 0.3) q.text(g.say(name.from), 0, y, { ...st, a: 1 - u / 0.3 });
        else q.text(g.say(name.to), 0, y, { ...st, p: Math.min(p, u < 1 ? (u - 0.3) / 0.7 : 1) });
        return lit;
      };
      const count = (y, size, p, lit, room) => {
        const m = o.tr.n.mix(t),
          dp = Math.max(...[m.from, m.to].map(x => (String(x).split(".")[1] || "").length)),
          v = V(o, "n", t),
          T = (o.tr.n.fed ? LE.kit.num(v, 1) : v.toFixed(dp)) + (o.spec.unit || "");
        q.text(T, 0, y, { s: room ? Math.min(size, (size * room) / LE.measure(T, size)) : size, wt: 800, c: lit > 0.5 ? s.hue : "ink", a: clamp(p * 2 - 1), halo: room ? 0 : 8 });
      };
      /* 名字下面垫一道荧光笔 */
      const swash = (y, lit) => {
        if (lit > 0) q.fill(Pen.rect(0, y + 3, g.tw + 22, g.th - 4, 10), { c: q.col(s.hue, "soft"), a: lit });
      };
      layers(q, s, a, (p, lit) => {
        if (g.pic === "icon") {
          const f = LE.glyphs[icon],
            one = (hue, p) => (f ? f(q, hue, p, 0) : q.text(icon, 0, 4, { s: 82, p: p > 0.2 ? 1 : 0, wt: 400 }));
          c.save();
          c.translate(0, g.ay);
          one(tint, p);
          if (lit > 0) {
            c.globalAlpha *= lit;
            one(s.hue, 1);
          }
          c.restore();
          const y = -g.h / 2 + g.bh + g.lab / 2 + 2 + g.num * 0.4;
          swash(y, lit);
          words(y, clamp(p * 1.6 - 0.5), lit);
          if (g.num) count(-g.h / 2 + g.bh + g.num * 0.4 + 4, 44, p, lit);
        } else if (g.pic === "plain") {
          swash(g.ay, lit);
          words(g.ay, p, lit);
        } else {
          const pts = Pen.rect(0, g.ay, g.bw, g.bh, g.pic === "card" ? 12 : 17),
            sd = LE.hash(o.id) % 89;
          q.solid(pts, { fill: tint === "ink" ? "card" : q.col(tint, "soft"), p, seed: sd, shade: 7 / thin, w: 6 / thin, rough: 1.6 / thin });
          if (lit > 0) {
            if (g.pic === "box") q.fill(pts, { c: q.col(s.hue, "soft"), a: lit });
            q.line(pts, { c: s.hue, w: 8.5 / thin, close: true, seed: sd, a: lit, rough: 1.6 / thin });
          }
          if (g.pic === "card") {
            const y = -g.h / 2 + g.bh + g.lab / 2 + 2 + g.num * 0.4,
              A = c.globalAlpha,
              shut = o.openAt == null ? 0 : clamp((o.openAt - t) / 0.5 + 1);
            /* 待会儿要钻进来细看的格子，先画个放大镜：空着一个大框，会让人以为漏画了 */
            if (shut > 0 && !q.lead) {
              const r = Math.min(g.bw, g.bh) * 0.13;
              q.line(Pen.oval(-r * 0.3, g.ay - r * 0.3, r), { c: "mute", w: 5, close: true, p, a: 0.6 * shut });
              q.line([[r * 0.45, g.ay + r * 0.45], [r * 0.9, g.ay + r * 0.9], [r * 1.35, g.ay + r * 1.35]], { c: "mute", w: 8, p, a: 0.6 * shut });
            }
            c.globalAlpha = A * away;
            swash(y, lit);
            words(y, clamp(p * 1.6 - 0.5), lit);
            if (g.num) count(-g.h / 2 + g.bh + g.num * 0.4 + 4, 44, p, lit);
            c.globalAlpha = A;
          } else words(g.ay + g.num / 2, clamp(p * 1.7 - 0.6), lit);
          if (g.num && g.pic === "box") count(g.ay - g.th / 2 + 2, 50, p, lit, g.bw - 24);
        }
      });
      const A = c.globalAlpha,
        sub = o.tr.sub.mix(t);
      if (sub.to || sub.from) {
        const y = g.h / 2 - g.nh / 2 + 3,
          st = { s: NOTE, wt: 600, c: s.out > 0.5 ? "mute" : "ink", halo: 7 };
        c.globalAlpha = A * away * Math.max(s.ink, 0.6);
        if (sub.from !== sub.to && sub.u < 0.25 && sub.from) q.text(g.jot(sub.from), 0, y, { ...st, a: 1 - sub.u * 4 });
        else q.text(g.jot(sub.to), 0, y, { ...st, p: sub.from !== sub.to ? clamp((sub.u - 0.1) / 0.8) : a });
        c.globalAlpha = A;
      }
      const bx = g.pic === "icon" ? 60 : g.bw / 2 - 4,
        by = -g.h / 2 + (g.pic === "icon" ? 10 : 2),
        bd = o.tr.badge.mix(t),
        up = V(o, "badge", t);
      if (Math.abs(up) > 0.02 && s.out < 0.5) {
        const d = up > 0 ? -1 : 1,
          p = clamp(Math.abs(up)),
          hop = bd.u < 1 && bd.to ? Math.sin(bd.u * Math.PI) * 9 * d : 0,
          k = ease.back(p);
        c.save();
        c.translate(bx, by);
        c.scale(k, k);
        q.solid(Pen.oval(0, 0, 25), { fill: q.col(s.hue, "soft"), w: 4, shade: 4 });
        q.arrow([[0, -13 * d + hop * 0.3], [0, 14 * d + hop * 0.3]], { c: s.hue, w: 6.5, hs: 17 });
        c.restore();
      }
      cross(q, bx, by, 15, s.gone);
      /* 几条线通进来，是缺一不可，还是有一个就行 */
      if (o.spec.gate) {
        const T = o.spec.gate === "or" ? "有一个就行" : "缺一不可",
          w = LE.measure(T, 24) + 26,
          x = -(g.pic === "icon" ? 62 : g.bw / 2) + w / 2 - 22,
          y = -g.h / 2 - 8,
          pts = Pen.rect(x, y, w, 38, 19);
        q.solid(pts, { fill: q.col(s.lit > 0.5 ? s.hue : "ink", "soft"), c: s.out > 0.5 ? "mute" : "ink", w: 3, shade: 3, seed: 7, p: clamp(a * 2 - 1) });
        q.text(T, x, y, { s: 24, c: s.out > 0.5 ? "mute" : "ink", p: clamp(a * 2 - 1) });
      }
      c.restore();
    },
    tell: (o, t) => V(o, "t", t) + (V(o, "sub", t) ? "（" + V(o, "sub", t) + "）" : ""),
  });

  part("wire", {
    z: 2,
    loose: true,
    world: true,
    grow: 0.5,
    overZ: 2.6,
    make: s => ({ w: 0, h: 0, props: Object.assign(PROPS(), { word: s.t || "", w: 1, pass: s.halt ? 0 : 1 }), keep: ["from", "to", "kind"] }),
    /* 整条线的中点附近：圈注、“问 AI”会来问 */
    span(o) {
      const p = o.path;
      if (!p) return { x: 0, y: 0, w: 60, h: 60, world: true };
      const m = o.tagAt || p[p.length >> 1],
        w = o.spec.t ? tagW(o.spec.t) : 70;
      return { x: m[0], y: m[1], w: w * o.k, h: 50 * o.k, world: true };
    },
    reach(o) {
      const xs = o.path.map(p => p[0]),
        ys = o.path.map(p => p[1]),
        [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      return { x: (a + b) / 2, y: (c + d) / 2, w: b - a + 40 * o.k, h: d - c + 40 * o.k };
    },
    /* 接在某一格上的：那一格此刻在哪，线就接到哪 */
    spot(o, end, t) {
      const e = o.inner && o.inner[end];
      if (!e) return null;
      const b = LE.innerBox(e.n, e.key, t);
      if (!b) return null;
      const p = end ? o.path[o.path.length - 1] : o.path[0],
        n = e.n.base,
        [w, h] = [(e.n.g.w * e.n.k) / 2, (e.n.g.h * e.n.k) / 2],
        pad = 5 * o.k,
        flat = Math.abs(p[0] - n[0]) >= w - 1,
        s = flat ? Math.sign(p[0] - n[0]) : Math.sign(p[1] - n[1]),
        far = flat ? p[1] : p[0],
        [c, r] = flat ? [b.y, b.h / 2 + pad] : [b.x, b.w / 2 + pad],
        at = clamp(far, c - r, c + r);
      return { b, pad, flat, p: flat ? [b.x + s * (b.w / 2 + pad), at] : [at, b.y + s * (b.h / 2 + pad)] };
    },
    reaches(o, t) {
      const pts = this.outer(o, t);
      if (!o.inner) return pts;
      const [a, b] = [this.spot(o, 0, t), this.spot(o, 1, t)],
        go = (u, v) => [0, 0.25, 0.5, 0.75].map(k => [lerp(u[0], v[0], k), lerp(u[1], v[1], k)]);
      let P = a ? this.lean(pts, a) : pts;
      if (b) P = this.lean(P.slice().reverse(), b).reverse();
      return [...(a ? go(a.p, P[0]) : []), ...P, ...(b ? go(b.p, P[P.length - 1]).reverse() : [])];
    },
    /* 那一格挪了位置，靠近它的这一段线跟着让过去，越远让得越少。不然线头要回头去够，会打个弯钩 */
    lean(P, s) {
      const i = s.flat ? 1 : 0,
        d = s.p[i] - P[0][i];
      if (Math.abs(d) < 1) return P;
      const far = [0];
      for (let k = 1; k < P.length; k++) far.push(far[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
      const L = Math.min(far[far.length - 1] * 0.45, Math.max(120, Math.abs(d) * 2.2));
      return P.map((p, k) => {
        const u = clamp(1 - far[k] / L),
          w = u * u * (3 - 2 * u) * d;
        return i ? [p[0], p[1] + w] : [p[0] + w, p[1]];
      });
    },
    /* 从谁的底边出去、进来的，那边的小字还没写出来，线就先伸过去接上 */
    outer(o, t) {
      if (!o.slack) return o.path;
      const [a, b] = o.slack.map(e => {
        if (!e) return 0;
        const m = e.n.tr.sub.mix(t),
          on = m.to ? (m.from ? 1 : clamp(m.u * 3)) : m.from ? 1 - clamp(m.u * 3) : 0;
        return e.d * (1 - on);
      });
      const P = o.path,
        z = P[P.length - 1];
      return [...(a > 1 ? [[P[0][0], P[0][1] - a]] : []), ...P, ...(b > 1 ? [[z[0], z[1] - b * 0.5], [z[0], z[1] - b]] : [])];
    },
    draw(q, o, t, a, env) {
      if (!o.path) return;
      const s = look(o, t, env),
        whole = this.reaches(o, t).map(p => [p[0] / o.k, p[1] / o.k]),
        pass = V(o, "pass", t),
        at = o.wallAt && whole.length - o.path.length + o.wallAt, // 穿墙的那一点
        pts = pass >= 1 || !at ? whole : whole.slice(0, Math.max(2, Math.round(lerp(at, whole.length, pass)))),
        shut = pass < 1 && !!at,
        kind = o.spec.kind,
        fat = (kind === "main" ? 9 : 5) * Math.pow(Math.max(0.2, V(o, "w", t)), 0.8),
        dash = kind === "weak" ? [14, 13] : null,
        both = kind === "both";
      const one = (p, w, c, hs) => {
        const st = { c, w, dash, p, hs, head: kind !== "tie" && kind !== "stop" && !shut };
        if (both) {
          const m = pts.length >> 1; // 两头带箭头的，从中间往两边长
          q.arrow(pts.slice(m), st);
          q.arrow(pts.slice(0, m + 1).reverse(), st);
        } else q.arrow(pts, st);
        if ((kind === "stop" || shut) && p > 0.9) {
          const e = pts[pts.length - 1],
            d = pts[Math.max(0, pts.length - 4)],
            l = Math.hypot(e[0] - d[0], e[1] - d[1]) || 1,
            [x, y] = [((e[1] - d[1]) / l) * 17, (-(e[0] - d[0]) / l) * 17];
          q.line([[e[0] - x, e[1] - y], [e[0] + x, e[1] + y]], { c: q.lead ? "lead" : "bad", w: Math.max(6, w), rough: 0.6 });
        }
      };
      if (at) this.door(q, o, whole, at, pass, a, t);
      if (shut) q.line(whole.slice(pts.length - 1), { c: "lead", w: 3, dash: [4, 14], p: a, rough: 0 }); // 本来想去的地方
      const k = o.tr.lit.seg(t),
        rise = k.to > k.from && !(env.film.hand && env.film.hand.sk === o.sk);
      const rings = o.inner
        ? [0, 1].map(e => this.spot(o, e, t)).filter(s => s && s.b.w > 1).map(({ b, pad }) => Pen.rect(b.x / o.k, b.y / o.k, (b.w + pad * 2) / o.k, (b.h + pad * 2) / o.k, 12))
        : [];
      layers(q, s, a, (p, lit) => {
        for (const r of rings) q.line(r, { c: "ink", w: 4, close: true, p, seed: 9 });
        if (lit > 0) for (const r of rings) q.line(r, { c: s.hue, w: 6, close: true, seed: 9, a: lit });
        one(p, fat, "ink", 20 + fat * 0.4);
        if (lit <= 0) return;
        const A = q.c.globalAlpha;
        if (!rise) q.c.globalAlpha = A * lit; // 亮起来是顺着箭头走过去，暗下去是整条一起退
        one(rise ? lit : 1, fat + 5, s.hue, 30);
        q.c.globalAlpha = A;
      });
    },
    /* 墙上开的门：墙断开一截，两边立着门框 */
    door(q, o, P, i, pass, a, t) {
      if (pass <= 0) return;
      const m = P[i],
        up = o.wallUp, // 墙是竖着的，还是横着的
        g = 25 * pass,
        f = o.sk.by.get(o.scene.names.get(o.spec.door || o.spec.halt)),
        [w, h] = up ? [30, g * 2] : [g * 2, 30],
        A = q.c.globalAlpha;
      q.c.globalAlpha = A * a;
      q.fill(Pen.rect(m[0], m[1], w, h, 2), { c: "bg0", any: true });
      for (const s of [-1, 1]) q.line(up ? [[m[0] - 13, m[1] + g * s], [m[0] + 13, m[1] + g * s]] : [[m[0] + g * s, m[1] - 13], [m[0] + g * s, m[1] + 13]], { w: 6, rough: 0.6, c: f && V(f, "out", t) > 0.5 ? "mute" : "ink" });
      const T = o.spec.doorT;
      if (T && up && f && f.pos) {
        /* 门上的字写在门的上方；正好压着框的名字时，挪到墙外、线的下面 */
        const F = [(f.pos.at(t)[0] - (f.g.w * f.k) / 2) / o.k, (f.pos.at(t)[1] - (f.g.h * f.k) / 2) / o.k, f.k / o.k],
          tw = LE.measure(V(f, "t", t) || "", 29) * F[2],
          hit = V(f, "t", t) && m[0] + LE.measure(T, 24) / 2 > F[0] + 24 * F[2] && m[0] - LE.measure(T, 24) / 2 < F[0] + 36 * F[2] + tw && Math.abs(m[1] - 48 - F[1] - 38 * F[2]) < 34;
        if (hit) q.text(T, m[0] - 20, m[1] + 46, { s: 24, al: "right", halo: 7, p: pass });
        else q.text(T, m[0], m[1] - 48, { s: 24, al: "center", halo: 7, p: pass });
      } else if (T) q.text(T, up ? m[0] : m[0] + 40, up ? m[1] - 48 : m[1] - 26, { s: 24, al: up ? "center" : "left", halo: 7, p: pass });
      q.c.globalAlpha = A;
    },
    /* 线上的字和断开的叉最后画，压在所有的线上面 */
    over(q, o, t, a, env) {
      const w = o.tr.word.mix(t);
      if (!o.path) return;
      const s = look(o, t, env);
      if (!(w.to || w.from)) {
        const m = o.path[o.path.length >> 1];
        if (s.gone > 0) q.fill(Pen.oval(m[0] / o.k, m[1] / o.k, 26), { c: "bg0", a: s.gone });
        return cross(q, m[0] / o.k, m[1] / o.k, 15, s.gone);
      }
      const c = q.c,
        m = o.tagAt || o.path[o.path.length >> 1],
        x = m[0] / o.k,
        y = m[1] / o.k,
        word = w.u < 0.5 && w.from ? w.from : w.to,
        W = tagW(word),
        pts = Pen.rect(x, y, W, 46, 23),
        sd = LE.hash(o.id) % 71;
      layers(q, s, a, (p, lit) => {
        const v = clamp(p * 2 - 0.9) * (w.from === w.to || w.from ? 1 : clamp(w.u * 1.4)); // 后来才写上去的字，也是一笔笔出来的
        if (v <= 0) return;
        if (q.lead) {
          q.lead = 0;
          q.fill(pts, { c: "bg0", a: 0.94 * v });
          q.lead = 1;
          return q.text(word, x, y, { s: TAG, a: v });
        }
        q.solid(pts, { fill: q.col("ink", "soft"), w: 3.4, shade: 4, seed: sd, p: v });
        if (lit > 0) {
          q.fill(pts, { c: q.col(s.hue, "soft"), a: lit });
          q.line(pts, { c: s.hue, w: 4.4, close: true, seed: sd, a: lit });
        }
        q.text(word, x, y, { s: TAG, c: lit > 0.5 ? s.hue : "ink", p: v });
      });
      cross(q, x + W / 2 - 2, y - 23, 14, s.gone);
    },
    tell: (o, t) => "",
  });

  part("frame", {
    z: 0.4,
    loose: true,
    grow: 0.8,
    make: s => ({ w: 100, h: 100, props: Object.assign(PROPS(), { t: s.t || "" }) }),
    draw(q, o, t, a, env) {
      const { w, h } = o.g,
        s = look(o, t, env),
        pts = Pen.rect(0, 0, w, h, 26),
        sd = LE.hash(o.id) % 83;
      layers(q, s, a, (p, lit) => {
        if (!q.lead) q.fill(pts, { c: q.col(V(o, "tint", t), "soft"), a: 0.42 * p });
        if (lit > 0) q.fill(pts, { c: q.col(s.hue, "soft"), a: 0.5 * lit });
        const wall = o.spec.wall;
        q.line(pts, { c: "ink", w: wall === "solid" ? 5 : 3.6, close: true, seed: sd, p, dash: wall === "dashed" ? [20, 15] : null });
        if (wall === "solid" && !q.lead) {
          /* 实墙画成厚的：里外两道边，中间斜着排几笔 */
          const inn = Pen.rect(0, 0, w - 22, h - 22, 18);
          q.line(inn, { c: "ink", w: 2.6, close: true, seed: sd + 2, p });
          const n = Math.min(pts.length, inn.length);
          for (let i = 0; i < n * p; i += 2) q.line([pts[i], inn[(i + 1) % n]], { w: 2, c: "mute", rough: 0.3, a: 0.7 });
        }
        if (lit > 0) q.line(pts, { c: s.hue, w: 6.5, close: true, seed: sd, a: lit });
        q.text(V(o, "t", t), -w / 2 + (wall ? 30 : 24), -h / 2 + (wall === "solid" ? 38 : 30), { s: 29, al: "left", wt: 750, p: clamp(p * 1.6 - 0.5) });
      });
      cross(q, w / 2 - 6, -h / 2 + 6, 15, s.gone);
    },
    tell: () => "",
  });

  /* 沿着线走的小点。每到一站，缩进去再从另一边出来 */
  part("token", {
    z: 4,
    loose: true,
    world: true,
    make: () => ({ w: 40, h: 40, props: {} }),
    at(o, t) {
      const { hops, t0, each } = o.run,
        i = clamp(Math.floor((t - t0) / each), 0, hops.length - 1),
        u = clamp((t - t0) / each - i),
        h = hops[i],
        all = h.back ? h.w.path.slice().reverse() : h.w.path,
        path = h.stop ? all.slice(0, Math.max(2, h.back ? all.length - h.w.wallAt : h.w.wallAt)) : all,
        rest = 0.16;
      if (u < rest && i) {
        const p = hops[i - 1],
          e = p.back ? p.w.path[0] : p.w.path[p.w.path.length - 1],
          v = ease.io(u / rest);
        return [lerp(e[0], path[0][0], v), lerp(e[1], path[0][1], v), 1 - 0.55 * Math.sin(v * Math.PI)];
      }
      const v = ease.io(clamp((u - (i ? rest : 0)) / (1 - (i ? rest : 0)))) * (path.length - 1),
        j = Math.min(path.length - 2, Math.floor(v));
      return [lerp(path[j][0], path[j + 1][0], v - j), lerp(path[j][1], path[j + 1][1], v - j), 1];
    },
    span(o, t) {
      const p = this.at(o, t);
      return { x: p[0], y: p[1], w: 50 * o.k, h: 50 * o.k, world: true };
    },
    draw(q, o, t, a) {
      const p = this.at(o, t),
        c = q.c,
        f = LE.glyphs[o.run.as];
      c.save();
      c.translate(p[0] / o.k, p[1] / o.k);
      const k = p[2] * ease.back(a);
      c.scale(k, k);
      if (f) {
        c.scale(0.62, 0.62);
        f(q, "flow", 1, 0);
      } else if (o.run.as) q.text(o.run.as, 0, 0, { s: 48, wt: 400 });
      else q.solid(Pen.oval(0, 0, 17), { fill: "flow", w: 4.5, shade: 5 });
      c.restore();
    },
    moving: (o, t) => t >= o.run.t0 && t < o.run.t0 + o.run.each * o.run.hops.length,
    tell: () => "",
  });

  /* ═════ 四、动：剧本里那几个动词 ═════ */
  const HUES = new Set(["key", "flow", "bad", "ok"]);
  const obj = (sk, id) => sk.by.get(id);
  /* 第一次讲到：铅笔变成墨 */
  const there = o => !o || o.is === "frame" || o.tr.appear.k[o.tr.appear.k.length - 1].to > 0;
  function wet(o, t, dur) {
    if (o.wet != null || !o.tr.ink) return;
    if (o.is === "wire" && !(there(obj(o.sk, o.spec.from)) && there(obj(o.sk, o.spec.to)))) return; // 有一头还没出场，线先不来
    o.wet = t;
    if (o.tr.appear.at(t + 0.05) < 1) o.tr.appear.put(t, 0.2, 1, ease.linear);
    o.tr.ink.put(t, dur || 0.5, 1, ease.linear);
    if (o.is !== "node") return;
    for (const f of o.sk.F) if (f.wet == null && f.spec.all.every(id => (obj(o.sk, id) || {}).wet != null || !obj(o.sk, id).tr.ink)) wet(f, t + 0.1);
    for (const w of o.sk.W) {
      if (w.wet != null || (w.asked != null && w.asked > t)) continue; // 后面专门要讲的那条线，先留着
      const a = obj(o.sk, w.spec.from),
        b = obj(o.sk, w.spec.to);
      if (a && b && [a, b].every(x => x.wet != null || x.is === "frame" || !x.tr.ink)) wet(w, t + 0.15);
    }
  }
  function lamp(o, t, hue, dur) {
    if (!o.tr.lit) return;
    o.tr.hue.put(t, 0.001, hue || "key", ease.linear);
    o.tr.lit.put(t, dur || 0.38, 1, ease.linear);
    o.sk.on.add(o);
  }
  function dim(sk, t) {
    for (const o of sk.on) {
      o.tr.lit.cut(t);
      o.tr.lit.put(t, 0.35, 0, ease.linear);
    }
    sk.on.clear();
  }
  /* 点亮。一句话里点到的几样一起亮着，它们之间的线也亮；下一句点别的，这一句的才放开 */
  function light(o, t, B, hue, dur) {
    const sk = o.sk;
    LE.glow.fresh(o.scene.place, t, B);
    if (sk.beat !== B) {
      dim(sk, t);
      sk.beat = B;
    }
    if (!o.tr.lit) return;
    let late = 0;
    if (o.is === "wire") {
      const a = obj(sk, o.spec.from),
        b = obj(sk, o.spec.to);
      if (a && a.tr.ink) wet(a, t);
      wet(o, t, 0.5);
      if (b && b.tr.ink) wet(b, t + 0.35);
      for (const e of o.inner || []) if (e) LE.glow.on(null, e.n, e.key, t, B, hue);
      if (a && a.is === "node" && !sk.on.has(a)) lamp(a, t, hue);
      lamp(o, t, hue, dur || 0.5);
      if (b && b.is === "node" && !sk.on.has(b) && passes(o, t)) lamp(b, t + 0.35, hue);
      return;
    }
    if (o.is === "node" && o.wet == null) {
      /* 头一回讲到它：从已经讲过的那头，线先过来，它再亮 */
      const come = sk.W.filter(w => w.spec.to === o.id && passes(w, t) && !(w.asked > t) && (obj(sk, w.spec.from) || {}).wet != null);
      for (const w of come) {
        wet(w, t, 0.45);
        lamp(w, t, hue, 0.45);
        late = 0.26;
      }
    }
    wet(o, t + late);
    lamp(o, t + late, hue, dur);
    SK.bridge(sk, t, hue);
  }
  /* 两头都亮着，中间的线也亮 */
  SK.bridge = function (sk, t, hue) {
    const on = (w, e) => {
      const o = obj(sk, w.spec[e ? "to" : "from"]);
      return sk.on.has(o) || (o && o.part.glow && LE.glow.lit(o, w.inner && w.inner[e] && w.inner[e].key));
    };
    for (const w of sk.W) {
      if (sk.on.has(w) || !on(w, 0) || !on(w, 1) || w.asked > t) continue;
      wet(w, t, 0.45);
      lamp(w, t + 0.05, hue, 0.45);
    }
  };
  SK.light = light;
  SK.wet = wet;
  SK.dim = dim;

  /* 断了一处，谁跟着断。默认缺一个来源就断；写了 need: "any" 的，全没了才断 */
  const passes = (w, t) => !w.tr.pass || V(w, "pass", t) > 0.5; // 被墙挡住的线，等于没连上
  const carries = w => ["go", "main", "need"].includes(w.spec.kind), // 虚线只是有关联，断了不牵连
    src = w => w.spec[w.spec.kind === "need" ? "to" : "from"],
    dst = w => w.spec[w.spec.kind === "need" ? "from" : "to"];
  SK.fall = function (sk, cuts, t = 1e9) {
    const here = o => o.enterAt == null || o.enterAt <= t + 0.01, // 还没上场的，顶不上用
      N = sk.N.filter(here),
      W = sk.W.filter(w => here(w) && passes(w, t + 0.7) && [w.spec.from, w.spec.to].every(id => !obj(sk, id) || here(obj(sk, id))));
    const dead = new Map([...cuts].map(id => [id, 0]));
    const boxed = id => sk.F.filter(f => dead.has(f.id) && f.spec.all.includes(id)).length > 0;
    for (let go = true; go; ) {
      go = false;
      const kill = (id, d) => {
        dead.set(id, d);
        go = true;
      };
      for (const n of N) {
        if (dead.has(n.id)) continue;
        if (boxed(n.id)) kill(n.id, 0.4);
        const come = W.filter(w => carries(w) && dst(w) === n.id),
          lost = come.filter(w => dead.has(w.id));
        if (come.length && (n.spec.need === "any" ? lost.length === come.length : lost.length)) kill(n.id, Math.min(...lost.map(w => dead.get(w.id))) + 0.5);
      }
      for (const w of W) if (!dead.has(w.id) && carries(w) && dead.has(src(w))) kill(w.id, dead.get(src(w)) + 0.5);
    }
    for (const w of W) if (!dead.has(w.id) && (cuts.has(dst(w)) || (!carries(w) && dead.has(w.spec.from)))) dead.set(w.id, 0.2);
    return dead;
  };
  const spread = (SK.spread = function (sk, t) {
    if (!sk.cuts.size && !sk.dead.size) return;
    const now = SK.fall(sk, sk.cuts, t);
    for (const o of [...sk.N, ...sk.W, ...sk.F]) {
      const is = now.has(o.id);
      if (!o.tr.out || is === sk.dead.has(o.id)) continue;
      const late = is ? now.get(o.id) * 0.62 : 0.1 + (sk.dead.get(o.id) || 0) * 0.35;
      o.tr.out.put(t + 0.2 + late, 0.4, is ? 1 : 0, ease.linear);
    }
    sk.dead = now;
  });

  const mine = (film, a, { T, miss }, skip = 0) => {
    const out = [];
    for (const r of a.args.slice(0, a.args.length - skip)) {
      const q = T(r);
      if (!q) miss(r);
      else out.push(q);
    }
    return out;
  };
  const tail = a => (a.hue = a.args.length > 1 && HUES.has(a.args[a.args.length - 1]) ? a.args.pop() : null);

  LE.verb("light", (film, a, api) => {
    if (a.args[0] === "none" || !a.args.length) {
      const sk = film.scenes[a.beat.si].sk;
      if (sk) dim(sk, a.t);
      LE.glow.dim(film.scenes[a.beat.si].place, a.t);
      film.focus.push({ t: a.t, refs: null });
      return;
    }
    const hue = tail(a),
      rest = [],
      here = film.scenes[a.beat.si].sk;
    for (const { o, key } of mine(film, a, api)) {
      if (o.part.glow) LE.glow.on(film, o, key || "", a.t, a.beat, hue);
      else if (!o.sk || !o.tr.lit || key) rest.push(key ? o.id + "." + key : o.id);
      else if (a.auto && o.enterAt > a.t) continue; // 名字提前说到了，可它还没该上场
      else if (a.auto && o.sk.dead.has(o.id)) a.hue = "bad"; // 说到的是已经断了的：字幕标红，不点亮
      else {
        if (o.sk !== here) api.note("warn", a.beat.where, `${o.id} 在另一张线稿上，这时候看不见它`);
        light(o, a.t, a.beat, hue, a.dur);
      }
    }
    if (rest.length) film.focus.push({ t: a.t, refs: rest, end: a.beat.t2 });
  });

  /* 顺着线怎么走。E 是所有的线，L 是要经过的几站：两站之间找最短的一条；只给一站，就顺着唯一的出路一直走。
   * 走不通时返回空的，no 里写着是哪两站之间断了 */
  SK.trail = function (E, L) {
    const out = [];
    if (L.length === 1) {
      for (let x = L[0]; out.length < 12; ) {
        const next = E.filter(e => e.from === x);
        if (next.length !== 1) break;
        out.push({ e: next[0], back: false, to: next[0].to });
        x = next[0].to;
        if (x === L[0]) break;
      }
      return out;
    }
    for (let i = 0; i + 1 < L.length; i++) {
      const [a, b] = [L[i], L[i + 1]],
        from = new Map([[a, null]]),
        q = [a];
      let hit = false;
      while (q.length && !hit) {
        const x = q.shift();
        for (const e of E) {
          const free = e.kind === "both" || e.kind === "tie",
            y = e.from === x ? e.to : free && e.to === x ? e.from : null;
          if (y == null || (from.has(y) && !(y === b && y === a))) continue;
          from.set(y, { e, back: e.from !== x, x });
          if ((hit = y === b)) break;
          q.push(y);
        }
      }
      if (!hit) return Object.assign([], { no: [a, b] });
      const leg = [];
      for (let k = b, h = from.get(k); h; k = h.x, h = k === a ? null : from.get(k)) leg.unshift({ e: h.e, back: h.back, to: k });
      out.push(...leg);
    }
    return out;
  };
  LE.verb("run", (film, a, api) => {
    const M = mine(film, a, api),
      L = M.map(q => q.o).filter(o => o.sk && o.is !== "wire");
    if (!L.length) return;
    const cells = new Set(M.filter(q => q.key).map(q => q.o.id + "." + q.key)), // 点名从哪一格走的，就走接在那一格上的线
      fits = w => (w.inner || []).some(e => e && cells.has(e.n.id + "." + e.key)),
      sk = L[0].sk,
      E = sk.W.map(w => ({ from: w.spec.from, to: w.spec.to, kind: w.spec.kind, w })).sort((a, b) => fits(b.w) - fits(a.w)),
      path = SK.trail(E, L.map(o => o.id));
    if (path.no) return api.note("error", a.beat.where, `run：没有从 ${path.no.join(" 走到 ")} 的线`);
    const wall = path.findIndex(h => !passes(h.e.w, a.t)); // 走到没开门的墙，就停在墙根
    if (wall >= 0) path.length = wall + 1;
    if (!path.length) return api.note("error", a.beat.where, `run ${a.args[0]}：从它出去的线不止一条，或者没有，把要经过的几站都写上`);
    const hops = path.map((h, i) => ({ w: h.e.w, back: h.back, to: obj(sk, h.to), stop: i === wall }));
    const n = hops.length,
      all = Array.from({ length: n * (a.times || 1) }, (_, i) => hops[i % n]),
      long = a.dur || clamp(a.beat.t1 - a.t, 0.62 * all.length, 1.5 * all.length),
      each = long / all.length;
    light(L[0], a.t, a.beat);
    hops.forEach((h, i) => {
      const t = a.t + i * each;
      wet(h.w, t, each * 0.85);
      lamp(h.w, t, h.stop ? "bad" : "key", each * 0.85);
      (h.w.inner || []).forEach((e, j) => e && LE.glow.on(film, e.n, e.key, t + (!!j === !h.back ? each * 0.85 : 0), a.beat)); // 从哪一格出发、走进哪一格，那一格也亮
      if (h.stop) return void (h.w.shakes = h.w.shakes || []).push(t + each * 0.9);
      if (h.to.tr.ink) wet(h.to, t + each * 0.8);
      lamp(h.to, t + each * 0.85);
    });
    const o = film.spawn("run" + film.order.length, { is: "token" }, [0, 0], film.scenes[a.beat.si], sk.k);
    o.sk = null;
    o.run = { hops: all, t0: a.t, each, as: a.as || "" };
    o.tr.appear.put(a.t, 0.2, 1, ease.linear);
    o.tr.appear.put(a.t + long + 0.1, 0.3, 0, ease.linear);
  });

  const each = (name, fn) =>
    LE.verb(name, (film, a, api) => {
      const hue = tail(a);
      for (const { o } of mine(film, a, api)) {
        if (!o.sk || !o.tr.ink) {
          api.note("error", a.beat.where, `${name} 只对线稿上的东西和线管用，${o.id} 不是`);
          continue;
        }
        fn(o, a, hue, api);
      }
    });
  each("cut", (o, a) => {
    const sk = o.sk;
    if (sk.beat !== a.beat) {
      dim(sk, a.t);
      sk.beat = a.beat;
    }
    wet(o, a.t - 0.1);
    if (sk.on.delete(o)) o.tr.lit.put(a.t, 0.3, 0, ease.linear);
    o.tr.gone.put(a.t, 0.4, 1, ease.linear);
    sk.cuts.add(o.id);
    spread(sk, a.t);
  });
  each("fix", (o, a) => {
    const sk = o.sk;
    sk.cuts.delete(o.id);
    o.tr.gone.put(a.t, 0.3, 0, ease.linear);
    spread(sk, a.t);
    light(o, a.t + 0.25, a.beat, "ok");
  });
  /* 在墙上开门、把门关上 */
  for (const [name, to] of [["open", 1], ["shut", 0]])
    each(name, (o, a, hue, api) => {
      if (o.is !== "wire" || !o.wallAt) return api.note("error", a.beat.where, `${name} 后面写一根穿过实墙的线，像 ${name} 外面>里面；${o.id} 不是`);
      light(o, a.t, a.beat, to ? "ok" : "bad");
      o.tr.pass.put(a.t, a.dur || 0.7, to);
      spread(o.sk, a.t);
    });
  each("up", (o, a, hue) => {
    light(o, a.t, a.beat, hue);
    if (o.tr.badge) o.tr.badge.put(a.t + 0.1, 0.5, 1, ease.linear);
  });
  each("down", (o, a, hue) => {
    light(o, a.t, a.beat, hue);
    if (o.tr.badge) o.tr.badge.put(a.t + 0.1, 0.5, -1, ease.linear);
  });
  LE.verb("note", (film, a, api) => {
    const q = api.T(a.args[0]);
    if (!q) return api.miss(a.args[0]);
    const s = a.text;
    const to = q.o.tr.sub || q.o.tr.cap;
    if (!to) return api.note("error", a.beat.where, `note 只能记在线稿的东西和图上，${a.args[0]} 不行`);
    if (q.o.tr.sub) light(q.o, a.t, a.beat);
    else if (q.key) LE.glow.on(film, q.o, q.key, a.t, a.beat);
    to.put(a.t + 0.1, a.dur || clamp(s.length * 0.08, 0.4, 1.4), s, ease.linear);
  });

  /* 换一种摆法，或者搬到下一张上细讲：同一样东西从老座位走到新座位，看得出是它 */
  LE.verb("twin", (film, a) => {
    const [o, q] = a.args.map(id => film.objs.get(id)),
      p = q.pos.at(a.t),
      k = (q.k * q.tr.scale.at(a.t) * (q.sk ? 1 : q.g.w / o.g.w)) / o.k;
    if (q.tr.appear.at(a.t) <= 0) return void o.tr.appear.put(a.t, 0.6, 1, ease.linear);
    o.pos = new LE.Pos(p);
    o.pos.go(a.t, a.dur, o.base, 0);
    o.tr.scale.put(a.t - 0.002, 0.001, k, ease.linear);
    o.tr.scale.put(a.t, a.dur, 1);
    o.tr.appear.put(a.t - 0.002, 0.001, 1, ease.linear);
    if (q.wet != null) {
      o.wet = a.t;
      o.tr.ink.put(a.t - 0.002, 0.001, 1, ease.linear);
    }
    if (a.moved) q.tr.appear.put(a.t, 0.01, 0, ease.linear);
  });
  /* 铅笔稿：开幕几秒后起笔，每样东西隔多久 */
  const before = S => (S.plan.was && S.plan.was !== S.sk ? S.plan.was : null),
    lift = S => (S.stop ? 1 : S.moved ? 0.5 : before(S) ? 0.4 : 0.1),
    pace = n => Math.min(0.11, 1.1 / Math.max(1, n));
  /* 从开幕数起，几秒后镜头停稳、整张画齐。台词等到那时才开口 */
  SK.ready = S => {
    const n = S.sk.nodes.size,
      halt = S.stop ? 2.95 : S.moved ? 1.4 : 0,
      moved = S.plan.twins && S.plan.twins.size ? (S.stop ? 3.3 : before(S) ? 1.9 : 0) : 0;
    /* 画中画：里面那张在外面就看得见了，只等镜头进来 */
    return Math.max(halt, moved, S.plan.way === "in" ? 0 : lift(S) + (n - 1) * pace(n) + 0.82);
  };
  /* 一开幕，先用铅笔把整张的形状画出来。剧本里写了 show 的，等说到它再露面 */
  SK.pencil = function (film, S, enters, acts) {
    const sk = S.sk,
      p = S.plan,
      old = before(S),
      on = new Map(),
      first = (id, ok) => {
        const L = acts.filter(a => ok(a.verb) && (a.args || []).includes(id));
        return L.length ? Math.min(...L.map(a => a.t)) : null;
      };
    let t0 = S.t0 + lift(S);
    /* 画中画：外面那张一画出来，里面就有铅笔稿了，看得出这一格里还有东西 */
    if (p.way === "in" && S.lid) t0 = Math.min(t0, (S.lid.enterAt != null ? S.lid.enterAt : S.lid.tr.appear.k[S.lid.tr.appear.k.length - 1].a) + 0.7);
    /* 头一回提到这扇门就是 open：开门之前它当然是关着的 */
    for (const w of sk.W) {
      const a = w.tr.pass && acts.find(a => (a.verb === "open" || a.verb === "shut") && (a.args || []).includes(w.id));
      if (a && a.verb === "open") w.tr.pass.k[0].from = w.tr.pass.k[0].to = 0;
    }
    for (const w of sk.W) w.asked = first(w.id, v => LE.verbs[v] || v === "show" || v === "mark");
    const twinOf = o => {
      const q = p.twins && film.objs.get(p.twins.get(o.id));
      if (q && !q.sk && q.is === o.is && o.part.glow && p.leave.includes(q.id) && !enters.has(o.id)) return q; // 台上的那张图，缩到线稿里去
      return q && q.sk && q.is === "node" && o.is === "node" && !enters.has(o.id) && (old === q.sk || S.stop) ? q : null;
    };
    if (old) {
      const kept = new Set(sk.N.map(twinOf).filter(Boolean));
      for (const o of old.by.values()) if (!kept.has(o)) o.tr.appear.put(S.t0 + 0.05, 0.35, 0, ease.linear);
    }
    const gap = pace(sk.N.length);
    for (const f of sk.F) {
      if (enters.has(f.id)) f.enterAt = first(f.id, v => v === "show");
      else f.tr.appear.put(t0, 0.8, 1, ease.linear);
      on.set(f.id, f.enterAt != null ? f.enterAt : t0);
    }
    sk.N.forEach((o, i) => {
      const twin = twinOf(o);
      if (enters.has(o.id)) {
        o.enterAt = first(o.id, v => v === "show" || v === "morph");
        on.set(o.id, o.enterAt);
      } else if (twin) {
        const t = old || !twin.sk ? S.t0 + 0.3 : S.t0 + 1.7;
        acts.push({ src: "搬过来", verb: "twin", args: [o.id, twin.id], t, dur: 1.1, room: 1, beat: S.beats[0], auto: true, moved: !!old || !twin.sk, n: -1 });
        on.set(o.id, t + 0.8);
      } else {
        const t = t0 + i * gap;
        if (o.tr.ink) o.tr.appear.put(t, 0.6, 1, ease.linear);
        else o.tr.appear.put(t, o.part.grow || 0.7, 1, ease.linear);
        on.set(o.id, t);
      }
    });
    for (const w of sk.W)
      if (!enters.has(w.id)) w.tr.appear.put(Math.max(on.get(w.spec.from) || 0, on.get(w.spec.to) || 0) + 0.32, 0.5, 1, ease.linear);
  };

  /* 方框藏起来，接着它的线一起藏；两头都回来了，线才回来。自己单独写过 hide 的线不归这里管 */
  SK.tow = function (film, o, t, back) {
    if (!o.sk || o.is === "wire") return;
    for (const w of o.sk.W) {
      if (w.spec.from !== o.id && w.spec.to !== o.id) continue;
      if (!back && there(w)) {
        w.tr.appear.put(t, 0.4, 0, ease.io);
        w.towed = true;
      } else if (back && w.towed && there(film.objs.get(w.spec.from)) && there(film.objs.get(w.spec.to))) {
        w.tr.appear.put(t + 0.3, 0.5, 1, ease.linear);
        w.towed = false;
      }
      if (back && !o.tr.ink && [w.spec.from, w.spec.to].map(id => obj(o.sk, id)).every(x => x && there(x) && (x.wet != null || !x.tr.ink))) wet(w, t + 0.3); // 画出来的图没有“上墨”这回事，线得有人叫
    }
  };

  /* ═════ 五、和台词对上 ═════ */
  /* 说到线稿上的哪个名字，哪个就亮。长的名字先认，免得“小卖店”里的“店”抢了先 */
  const callings = (key, s) => [key, s.t, String(s.t || "").split(/[：:，,（(\n]/)[0], ...[].concat(s.aka || [])];
  SK.hear = function (sk, text, used = new Uint8Array(text.length)) {
    const words = [],
      out = [];
    /* 一个字的名字容易认错（“水”和“水平”），不自动认；写进 aka 的，是剧本自己要的，照认 */
    const add = (id, L, also = []) => {
      for (const w of new Set(L.filter(x => x && String(x).replace(/\s/g, "").length > 1).concat(also).map(String))) words.push([w, id]);
    };
    for (const [k, s] of sk.nodes) add(k, callings(k, s), s.aka ? [].concat(s.aka) : []);
    for (const f of sk.frames) add(f.id, [f.id, f.t]);
    for (const w of sk.wires) if (w.t && sk.wires.filter(x => x.t === w.t).length === 1) add(w.id, [w.t]);
    words.sort((a, b) => b[0].length - a[0].length);
    for (const [w, id] of words) {
      if (out.some(h => h.id === id)) continue;
      for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) {
        if (used.subarray(i, i + w.length).some(Boolean)) continue;
        used.fill(1, i, i + w.length);
        out.push({ id, i, len: w.length });
        break;
      }
    }
    return out.sort((a, b) => a.i - b.i);
  };

  /* 用几行字说出这张线稿，“问 AI”会带上 */
  const SIGN = { go: "→", main: "⇒", weak: "⇢", both: "↔", tie: "—", stop: "⊣" };
  SK.words = (sk, t) => {
    const name = id => {
      const o = obj(sk, id);
      return o ? (o.tr.t ? V(o, "t", t) : o.spec.t || id) : id;
    };
    const full = (w, e) => name(w.spec[e ? "to" : "from"]) + (w.inner && w.inner[e] ? "里的" + w.inner[e].key : ""),
      lines = sk.W.filter(w => w.tr.appear.at(t) > 0.5).map(w => `${full(w, 0)} ${SIGN[w.spec.kind] || "→"} ${full(w, 1)}${V(w, "word", t) ? `（${V(w, "word", t)}）` : ""}`),
      alone = sk.N.filter(n => n.tr.appear.at(t) > 0.5 && !sk.W.some(w => w.spec.from === n.id || w.spec.to === n.id)).map(n => name(n.id)),
      gone = [...sk.N, ...sk.W].filter(o => o.tr.gone && V(o, "gone", t) > 0.5).map(o => (o.is === "wire" ? name(o.spec.from) + "到" + name(o.spec.to) + "的线" : name(o.id)));
    return lines.concat(alone.length ? [alone.join("、")] : [], sk.F.map(f => `${f.spec.t}：${f.spec.all.map(name).join("、")}`), gone.length ? ["被拿掉的：" + gone.join("、")] : []).join("；");
  };

  /* ═════ 六、自己动手：点一样东西，看它从哪来、通向哪；拿掉它，看谁跟着断 ═════ */
  SK.kin = function (sk, id, t = 1e9) {
    const rel = new Map();
    const walk = (way, end, start) => {
      const q = [id];
      const seen = new Set(q);
      while (q.length) {
        const x = q.shift();
        for (const w of sk.W) {
          if (!passes(w, t)) continue;
          const both = w.spec.kind === "both" || w.spec.kind === "tie";
          const [e, s] = w.spec.kind === "need" ? [start, end] : [end, start];
          const y = w.spec[s] === x ? w.spec[e] : both && x === id && w.spec[e] === x ? w.spec[s] : null;
          if (y == null) continue;
          if (!rel.has(w.id) || way === "down") rel.set(w.id, way);
          if (seen.has(y)) continue;
          seen.add(y);
          if (y !== id) rel.set(y, way);
          if (!both) q.push(y);
        }
      }
    };
    walk("up", "from", "to");
    walk("down", "to", "from");
    rel.set(id, "me");
    return rel;
  };
  SK.pick = function (film, sk, x, y, t) {
    let best = null;
    for (const o of sk.N) {
      if (o.tr.appear.at(t) < 0.5 || (o.part.glow && !sk.W.some(w => [w.spec.from, w.spec.to].includes(o.id)))) continue; // 没连着线的画法，拿掉它没有意思
      const b = LE.box(film, o.id, t),
        p = 10 * o.k;
      if (Math.abs(x - b.x) < b.w / 2 + p && Math.abs(y - b.y) < b.h / 2 + p) best = o;
    }
    return best;
  };

  /* 图里的某一格此刻在哪。给了 film，o 是还没上台的草样，返回图自己的坐标；没给，返回世界坐标；没有这一格返回 null */
  LE.innerBox = function (o, key, t, film) {
    let b = null;
    try {
      if (film && o.part.prepare) o.sim = o.part.prepare(o, film);
      const k = (o.g.alias && o.g.alias[key]) || key;
      b = (o.part.plug && o.part.plug(o, k, t)) || (o.part.box && o.part.box(o, k, t));
    } catch (e) {}
    if (!b || film) return b;
    const p = o.pos.at(t),
      z = o.k * o.tr.scale.at(t);
    return b.world ? b : { x: p[0] + b.x * z, y: p[1] + b.y * z, w: b.w * z, h: b.h * z };
  };

  /* ═════ 七、上台 ═════ */
  SK.stage = function (film, S, seen) {
    const sk = S.sk,
      pl = S.place,
      size = new Map(),
      made = new Map(),
      rest = [...sk.grid.seat].filter(([k]) => sk.nodes.get(k).is !== "knob"),
      lone = !film.tall && rest.every(([, q]) => q.r0 === 0);
    for (const [key, s0] of sk.nodes) {
      const uid = S.names.get(key),
        kind = LE.parts[s0.is] ? s0.is : "node",
        roomy = lone && LE.parts[kind].lines,
        fits = roomy ? Object.assign({}, LE.parts[kind].inline, { w: rest.length < 3 ? 860 : 700, h: rest.length < sk.nodes.size ? 580 : 700 }) : LE.parts[kind].inline, // 新画法放进线稿时用多大；一行行往下写的，上下没有别人就让它长高，字才不会挤小
        spec = Object.assign(kind === "flow" ? { w: 760, h: 320 } : {}, fits, fits && kind !== "knob" ? { t: key } : null, s0, { is: kind, _tall: film.tall }),
        more = seen.get(uid);
      if (more) Object.assign(spec, { _notes: more.notes, _texts: more.texts });
      const g = LE.parts[kind].make(spec, uid),
        z = +spec.size || (kind === "node" || kind === "flow" || fits ? 1 : 0.62),
        port = g.port && Object.fromEntries(Object.entries(g.port).map(([k, p]) => [k, [p[0] * z, p[1] * z]]));
      const cap = more && more.notes.length && LE.parts[kind].glow ? SK.caption(more.notes, g).h : 0;
      size.set(key, { w: g.w * z, h: (g.h + 2 * cap) * z, ay: (g.ay || 0) * z, port });
      made.set(key, { uid, spec, g, z });
    }
    for (const w of sk.wires) {
      const more = seen.get(S.names.get(w.id));
      w.tag = [w.t].concat(more ? more.texts : []).reduce((a, b) => (tagW(b) > tagW(a) ? b : a), "");
    }
    /* 线要接的那一格，在图里占哪一块 */
    for (const w of sk.wires)
      for (const e of ["from", "to"]) {
        const m = w[e + "Part"] && made.get(w[e]);
        if (!m) continue;
        const o = { id: m.uid, is: m.spec.is, spec: m.spec, part: LE.parts[m.spec.is], g: m.g, scene: S, tr: {} },
          props = Object.assign({ appear: 1, scale: 1 }, m.g.props);
        for (const p in props) o.tr[p] = new LE.Track(props[p]);
        const b = LE.innerBox(o, w[e + "Part"], 0, film);
        if (b) w[e + "Box"] = { x: b.x * m.z, y: b.y * m.z, w: b.w * m.z, h: b.h * m.z };
      }
    let L = SK.lay(sk, size, { x: 0, y: 0, w: film.fw - 60, h: film.fh - 52 });
    if (film.tall) {
      /* 横竖对调。旋钮不跟着转，它一直躺在图的下面 */
      const g = sk.grid,
        dial = [...g.seat.keys()].filter(k => made.get(k).spec.is === "knob"),
        rest = [...g.seat].filter(([k]) => !dial.includes(k)),
        K = Math.max(1, ...rest.map(([, q]) => q.r1)),
        seat = new Map(rest.map(([k, q]) => [k, { c0: q.r0, c1: q.r1, r0: q.c0, r1: q.c1 }]));
      /* 占了好几格的，对调后还是那几格；空出来的行收掉，不然旋钮离图老远 */
      const cuts = [...new Set([...seat.values()].flatMap(q => [q.r0, q.r1]))].sort((a, b) => a - b);
      for (const q of seat.values()) Object.assign(q, { r0: cuts.indexOf(q.r0), r1: cuts.indexOf(q.r1) });
      const R = Math.max(1, cuts.length - 1);
      dial.forEach((k, i) => seat.set(k, { c0: 0, c1: K, r0: R + i, r1: R + i + 1 }));
      sk.grid = { K, R: R + dial.length, N: K, seat };
      const T = SK.lay(sk, size, { x: 0, y: 0, w: film.fw - 60, h: film.fh - 52 });
      if (T.s > L.s) L = T;
      else sk.grid = g;
    }
    const k = (sk.k = L.s * pl.k),
      to = p => [pl.x + p[0] * pl.k, pl.y + p[1] * pl.k];
    sk.by = new Map();
    const add = (uid, spec, p, z, g) => {
      const o = film.spawn(uid, spec, to(p), S, z, g);
      o.sk = sk;
      o.z += pl.deep * 10; // 画中画压在外面那张上头
      sk.by.set(uid, o);
      return o;
    };
    sk.F = sk.frames.map(f => {
      const b = L.at.get(f.id),
        o = add(S.names.get(f.id), { is: "frame", t: f.t, tint: f.tint, wall: f.wall, all: f.all.map(x => S.names.get(x)) }, b.p, k);
      Object.assign(o.g, { w: b.w, h: b.h });
      return o;
    });
    sk.N = [...made].map(([key, m]) => add(m.uid, m.spec, L.at.get(key).p, k * m.z, m.g));
    sk.W = sk.wires.map(w => {
      const o = add(S.names.get(w.id), { is: "wire", from: S.names.get(w.from), to: S.names.get(w.to), kind: w.kind, t: w.t, halt: w.halt, door: w.door && w.door.f, doorT: w.door && w.door.t }, [0, 0], k),
        r = L.wires.get(w.id);
      if (w.fromPart || w.toPart) o.inner = [["from", w.fromPart], ["to", w.toPart]].map(([e, p]) => (p ? { n: sk.by.get(S.names.get(w[e])), key: p } : null));
      if (r) {
        o.path = r.pts.map(to);
        o.tagAt = r.tag && to(r.tag);
        /* 这根线在哪一点穿过墙 */
        const F = (w.halt || w.door) && L.at.get(w.halt || w.door.f);
        if (F) {
          const inside = p => Math.abs(p[0] - F.p[0]) < (F.w * L.s) / 2 && Math.abs(p[1] - F.p[1]) < (F.h * L.s) / 2,
            i = r.pts.findIndex((p, j) => j && inside(p) !== inside(r.pts[j - 1]));
          if (i > 0) {
            const dx = Math.abs(Math.abs(r.pts[i][0] - F.p[0]) - (F.w * L.s) / 2),
              dy = Math.abs(Math.abs(r.pts[i][1] - F.p[1]) - (F.h * L.s) / 2);
            Object.assign(o, { wallAt: i, wallUp: dx < dy });
          }
        }
        const ends = [[o.spec.from, r.pts[0]], [o.spec.to, r.pts[r.pts.length - 1]]].map(([id, p]) => {
          const n = sk.by.get(id),
            d = n && n.g.slack && n.g.slack * n.k;
          return d && Math.abs(to(p)[1] - n.base[1] - (n.g.h * n.k) / 2) < 16 * n.k ? { n, d } : null;
        });
        if (ends.some(Boolean)) o.slack = ends;
      }
      return o;
    });
    sk.on = new Set();
    sk.cuts = new Set();
    sk.dead = new Map();
    sk.font = 38 * L.s; // 名字在 1600 宽的屏上大约多大
    return sk;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
