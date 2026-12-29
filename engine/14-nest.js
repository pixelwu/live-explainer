/* Live Explainer v2 · 14 一层包一层、一层盖一层
 *   nest   套着的层：容器、作用域、成本、盒模型     tensor 从一个数长到五维
 *   stack  叠着的图层和蒙版                         sets   圈和圈：谁在谁里面，谁和谁有重叠
 * 四样都一样：位置、合计、找到哪、合成什么颜色，全从剧本给的原始数据算；开场时某个旋钮停在哪，直接写在图上，像 "open": 2 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, Pen, part, kit } = LE,
    num = kit.num,
    V = (o, n, t) => o.tr[n].at(t),
    sm = u => ease.io(clamp(u)),
    sum = L => L.reduce((a, b) => a + b, 0),
    tone = (h, off = "ink") => (h.u > 0.4 ? h.c : off), // 正被点亮就用灯的颜色
    wide = (s, f) => LE.measure(s, f),
    fit = (s, f, max, min = 24) => Math.max(min, Math.min(f, (f * max) / (wide(s, f) || 1)));
  /* 名字要能写进动作里：带空格、点、加号、顿号的，点不到 */
  const named = (names, say, what, bad = /[\s.+、,，]/) => {
    names.forEach((n, i) => {
      if (bad.test(n)) say("error", `${what}“${n}”的名字里别带空格、点、加号和顿号，不然动作里点不到它`);
      if (names.indexOf(n) < i) say("error", `有两个${what}都叫“${n}”，换个名字才分得开`);
    });
  };
  /* 剧本里拧到过的每一个值 */
  const turns = (o, n) => (o.tr[n] ? o.tr[n].k.map(k => k.to) : []),
    used = (o, n) => o.tr[n] && o.tr[n].k.length > 1,
    driven = (o, film, n) => film.order.some(q => (q.drives || []).some(d => d.o === o && d.prop === n)),
    share = (o, say, L) => {
      for (const n of L) if (turns(o, n).some(v => v < 0 || v > 1)) say("error", `${n} 要写 0 到 1 之间的数，六成就写 0.6`);
    };
  /* 一个旋钮在整节课里最大到多少（连看的人能拖到的也算上）。比例尺按它定，课讲到一半就不会忽大忽小 */
  const most = (o, film, n) => {
    const L = o.tr[n].k.flatMap(k => [k.from, k.to]);
    for (const q of film.order)
      for (const d of q.drives || [])
        if (d.o === o && d.prop === n) for (let i = 0; i <= 10; i++) L.push(d.f(q.g.pills ? (i / 10) * (q.g.pills.length - 1) : lerp(q.g.a, q.g.b, i / 10)));
    return Math.max(...L.filter(isFinite), 0);
  };

  /* ═════ 一、nest：一层包一层 ═════
   * 三种样子，看数据自己认：没写 n，就是一只套一只；写了 n，就是一层层往上加；里面写了 [宽, 高]，就是四面都有厚度的盒子 */
  const SIDES = ["top", "right", "bottom", "left"],
    four = v => {
      const a = [].concat(v).map(x => +x || 0);
      return [a[0], a[1] ?? a[0], a[2] ?? a[0], a[3] ?? a[1] ?? a[0]];
    },
    shells = x =>
      (Array.isArray(x) ? x : Object.entries(x || {}).map(([t, v]) => Object.assign({ t }, v && typeof v === "object" && !Array.isArray(v) ? v : { n: v })))
        .map(l => (l && typeof l === "object" && !Array.isArray(l) ? l : { t: l }))
        .map(l => ({ t: String(l.t || "没名字"), has: [].concat(l.has || []).map(String), n: l.n })),
    keyOf = h => h.split(/[=:：＝]/)[0].trim();
  part("nest", {
    glow: true,
    z: 1,
    grow: 1.3,
    pace: { open: 1.4, seek: 3.2 },
    inline: { w: 700, h: 500 },
    make(s) {
      const L = shells(s.layers),
        core = shells([s.core || "最里面"])[0],
        ns = L.concat(core).map(l => l.n),
        kind = ns.some(Array.isArray) ? "cube" : ns.some(n => n != null) ? "sum" : "wrap",
        N = L.length,
        hunt = kind === "wrap" && !!s.find, // 要往外找的，右边留一条道给它走，顶上留一格给“没找着”
        top = (s.t ? 58 : 8) + (hunt ? 34 : 0),
        props = { open: 0, seek: 0, find: s.find || "" };
      if (kind === "cube" && !Array.isArray(core.n)) core.n = [200, 100];
      for (const l of L) {
        props[l.t + ".on"] = 1;
        l.each = kind === "cube" && Array.isArray(l.n); // 四面各写各的
        if (l.each) four(l.n).forEach((v, i) => (props[l.t + "." + SIDES[i]] = v));
        else if (kind !== "wrap") props[l.t + ".n"] = +l.n || 0;
      }
      if (kind === "sum") props[core.t + ".n"] = +core.n || 0;
      if (kind === "cube") [props[core.t + ".w"], props[core.t + ".h"]] = [+core.n[0] || 0, +core.n[1] || 0];
      const h = kind === "wrap" ? clamp(top + 96 * N + 170, 420, 690) : kind === "sum" ? clamp(top + 76 * (N + 1) + 130, 420, 690) : 620;
      return { w: s.w || (kind === "sum" ? 1100 : 1200), h: s.h || h, fs: 24, L, core, kind, top, hunt, unit: s.unit || "", props };
    },
    /* 这一层上右下左各多厚；去掉的那层算没有 */
    thick(o, l, t) {
      const on = V(o, l.t + ".on", t);
      return l.each ? SIDES.map(k => V(o, l.t + "." + k, t) * on) : Array(4).fill(V(o, l.t + ".n", t) * on);
    },
    prepare(o, film) {
      const g = o.g,
        m = n => most(o, film, n);
      if (o.far || g.kind === "wrap") return o.far;
      if (g.kind === "sum") return (o.far = { x: sum(g.L.concat(g.core).map(l => m(l.t + ".n"))) || 1 });
      const side = (l, k) => m(l.t + (l.each ? "." + k : ".n"));
      return (o.far = {
        x: m(g.core.t + ".w") + sum(g.L.map(l => side(l, "left") + side(l, "right"))) || 1,
        y: m(g.core.t + ".h") + sum(g.L.map(l => side(l, "top") + side(l, "bottom"))) || 1,
      });
    },
    /* 每一层此刻的盒子，从外到里，最后一个是芯。去壳、剥开、改厚薄，都只改这里算出来的数 */
    lay(o, t) {
      const g = o.g,
        { L, core } = g,
        N = L.length,
        open = V(o, "open", t),
        c = L.map((l, i) => clamp(open - i)),
        on = L.map(l => V(o, l.t + ".on", t)),
        y0 = -g.h / 2 + g.top;
      if (g.kind === "wrap") {
        const H = g.h / 2 - 8 - y0,
          low = L.map((l, i) => on[i] * lerp(24, 10, c[i])),
          want = L.map(l => (l.has.length ? 1.05 : 0.8)),
          free = H - sum(low) - sum(L.map((l, i) => on[i] * c[i] * 42)),
          u = free / (sum(L.map((l, i) => on[i] * (1 - c[i]) * want[i])) + (core.has.length ? 2 : 1.4)),
          head = L.map((l, i) => on[i] * (c[i] * 42 + (1 - c[i]) * Math.min(116, u * want[i])));
        let b = { y: y0, w: g.w - 12, h: H };
        const B = L.map((l, i) => {
          const me = { l, x: 0, y: b.y + b.h / 2, w: b.w, h: b.h, top: b.y, head: head[i], c: c[i], on: on[i], fs: lerp(clamp(head[i] * 0.4, 26, 38), 24, c[i]) };
          b = { y: b.y + head[i], w: b.w - 2 * on[i] * lerp(26, 11, c[i]), h: b.h - head[i] - low[i] };
          return me;
        });
        return B.concat({ l: core, x: 0, y: b.y + b.h / 2, w: b.w, h: b.h, top: b.y, head: b.h, c: 0, on: 1, core: true, fs: clamp(b.h * 0.3, 30, 56) });
      }
      const far = o.far || { x: 1e9, y: 1e9 };
      if (g.kind === "sum") {
        const yb = g.h / 2 - 112,
          x0 = -g.w / 2 + 16,
          hh = (yb - y0) / (N + 1),
          B = [];
        let cum = V(o, core.t + ".n", t),
          y = yb - hh;
        const add = (l, i, n) => {
          const x1 = x0 + (Math.max(0, cum) / far.x) * (g.w - 60);
          B.unshift({ l, x: (x0 + x1) / 2, y: (y + yb) / 2, w: x1 - x0, h: yb - y, top: y, x0, x1, yb, n, cum, c: c[i] || 0, on: i < N ? on[i] : 1, core: i === N });
        };
        add(core, N, cum);
        for (let i = N - 1; i >= 0; i--) {
          const n = V(o, L[i].t + ".n", t) * on[i];
          cum += n;
          y -= hh * on[i];
          add(L[i], i, n);
        }
        return B;
      }
      const T = L.map(l => this.thick(o, l, t)),
        left = Math.max(...L.map(l => Math.max(wide(l.t, 30), l.each ? wide("上00 右00", 24) : 0))) + 74, // 名字和四面的数写在左边，先留够
        k = Math.min((g.w - left - 150) / far.x, (g.h - g.top - 100) / far.y),
        cw = V(o, core.t + ".w", t),
        ch = V(o, core.t + ".h", t);
      let b = { x: (left - 130) / 2, y: (g.top - 84) / 2, w: cw * k, h: ch * k, vw: cw, vh: ch };
      const B = [Object.assign({ l: core, c: 0, on: 1, core: true }, b)];
      for (let i = N - 1; i >= 0; i--) {
        const [a, r, d, e] = T[i];
        b = { x: b.x + ((r - e) * k) / 2, y: b.y + ((d - a) * k) / 2, w: b.w + (r + e) * k, h: b.h + (a + d) * k, vw: b.vw + r + e, vh: b.vh + a + d };
        B.unshift(Object.assign({ l: L[i], c: c[i], on: on[i], th: T[i] }, b));
      }
      return B;
    },
    /* 一层里的名字和小条目，各站在哪 */
    chips(o, m) {
      const { l, core } = m,
        room = m.w - 40 - (o.g.hunt ? 150 : 0),
        small = f => Math.max(24, f * 0.86),
        need = f => (core ? 0 : wide(l.t, f) + 22) + sum(l.has.map(h => wide(h, small(f)) + 36));
      let f = core ? Math.min(m.fs, 36) : m.fs;
      while (f > 24 && need(f) > room) f--;
      const s = small(f),
        y = core ? m.top + m.h * 0.7 : m.top + m.head / 2 + 2;
      let x = core ? -(need(f) - 10) / 2 : -m.w / 2 + 20 + wide(l.t, f) + 22;
      return {
        f,
        s,
        over: need(f) > room + 2,
        list: l.has.map(h => {
          const w = wide(h, s) + 26,
            q = { t: h, x: x + w / 2, y, w, h: s * 1.56 };
          x += w + 10;
          return q;
        }),
      };
    },
    /* 从里往外找：站到哪一层、找没找着，当场算 */
    walk(o, t, B) {
      const want = V(o, "find", t),
        S = B.slice().reverse().filter(m => m.on > 0.5 && (!m.core || m.l.has.length)),
        core = B[B.length - 1],
        hit = m => m.l.has.findIndex(h => keyOf(h) === want || h === want),
        at = S.findIndex(m => hit(m) >= 0),
        x = core.w / 2 - 74,
        P = [[x, core.y]].concat(S.filter(m => !m.core).map(m => [x, m.top + m.head / 2 + 2])),
        off = S[0] && S[0].core ? 0 : 1, // 芯里没有自己的条目，就从它外面那层找起
        end = at < 0 ? P.length : at + off;
      if (at < 0) P.push([x, B[0].top - 24]);
      const s = V(o, "seek", t) * Math.max(end, 0.001),
        k = Math.min(Math.floor(s), Math.max(0, end - 1)),
        u = end ? sm((s - k) / 0.62) : 1,
        p = end ? [x, lerp(P[k][1], P[k + 1][1], u)] : P[0],
        done = V(o, "seek", t) > 0.995 || (end && k === end - 1 && u >= 1);
      return { want, S, at, off, P, p, k: k + (u >= 1 ? 1 : 0), done, hit, none: S.filter((m, i) => i !== at && (at < 0 || i < at) && s > i + off - 0.2) };
    },
    hears: s => {
      const L = shells(s.layers).concat(shells([s.core || ""]));
      const all = L.flatMap(l => [[l.t, l.t]].concat(l.has.map(h => [h, l.t + "." + h])));
      return L.some(l => l.n != null) ? all.concat(["合计", "一共", "加起来", "总宽", "总高"].map(w => [w, "合计"])) : all;
    },
    spots: o => o.g.L.concat(o.g.core).map(l => l.t),
    box(o, key, t) {
      const B = this.lay(o, t),
        m = B.find(m => m.l.t === key);
      if (m) return { x: m.x, y: m.y, w: m.w, h: m.h };
      if (key === "合计" && o.g.kind !== "wrap") return { x: 0, y: o.g.h / 2 - 40, w: o.g.w * 0.6, h: 70 };
      for (const m of B)
        if (o.g.kind === "wrap" && key.startsWith(m.l.t + ".")) {
          const q = this.chips(o, m).list.find(q => q.t === key.slice(m.l.t.length + 1));
          if (q) return q;
        }
      return null;
    },
    lights: (o, p) => (p === "open" && o.g.kind !== "wrap" ? "合计" : /^(open|seek|find)$/.test(p) ? null : undefined),
    /* “图.padding 10 20 10 20”、“图.运费 15”：一次改这层的厚度 */
    split(o, prop, v) {
      const l = o.g.L.concat(o.g.core).find(l => l.t === prop || l.t + ".n" === prop),
        a = String(v).trim().split(/[\s,，]+/).map(Number);
      if (!l || o.g.kind === "wrap" || !a.every(isFinite)) return null;
      if (l.each) return four(a).map((x, i) => [l.t + "." + SIDES[i], x]);
      if (l === o.g.core && o.g.kind === "cube") return [[l.t + ".w", a[0]], [l.t + ".h", a[1] ?? a[0]]];
      return a.length === 1 ? [[l.t + ".n", a[0]]] : null;
    },
    draw(q, o, t, a) {
      kit.title(q, o, 0, -o.g.h / 2 + 24, t, a);
      this[o.g.kind](q, o, t, a, this.lay(o, t));
    },
    wrap(q, o, t, a, B) {
      const n = B.length,
        W = o.g.hunt ? this.walk(o, t, B) : null,
        seek = W ? V(o, "seek", t) : 0;
      B.forEach((m, i) => {
        const p = sm(a * 1.7 - (i / n) * 0.8),
          h = LE.hot(o, t, m.l.t),
          pts = Pen.rect(m.x, m.y, m.w, m.h, 20 - Math.min(10, i * 2)),
          f = clamp(a * 2.4 - 0.9 - (i / n) * 0.6),
          txt = m.core ? 1 : step(0.55, 1, m.on);
        if (p <= 0 || m.on <= 0.01) return;
        /* 剥过去的壳只剩一根细线，里面的每一层都比外面的亮一点：看得出谁在谁里面 */
        q.solid(pts, { fill: "card", p, w: lerp(5, 2.4, m.c), shade: m.c > 0.5 || i ? 0 : 6, seed: i + 3, a: m.on * lerp(1, 0.55, m.c) });
        if (!m.core && p > 0.5) q.fill(pts, { c: q.col("ink", "soft"), a: m.on * (1 - m.c) * 0.75 * (1 - i / n) * f });
        if (h.u > 0) {
          q.fill(pts, { c: q.col(h.c, "soft"), a: h.u * 0.85 * m.on });
          q.line(pts, { c: h.c, w: 6, close: true, seed: i + 3, a: h.u * m.on });
        }
        const C = this.chips(o, m);
        if (m.core) q.text(m.l.t, 0, m.l.has.length ? m.top + m.h * 0.3 : m.y, { s: fit(m.l.t, m.fs, m.w - 40), wt: 800, c: tone(h), p: f });
        else q.text(m.l.t, -m.w / 2 + 20, m.top + m.head / 2 + 2, { s: C.f, al: "left", wt: 800, c: h.u > 0.5 ? h.c : m.c > 0.6 ? "mute" : "ink", p: f, a: txt });
        C.list.forEach((k, j) => {
          const r = Pen.rect(k.x, k.y, k.w, k.h, 10),
            e = LE.hot(o, t, m.l.t + "." + k.t),
            si = W ? W.S.indexOf(m) : -1,
            mine = W && W.want && W.hit(m) === j,
            got = mine && si === W.at && W.done,
            late = mine && W.at >= 0 && si > W.at && W.done; // 外面也有一个同名的，可是里面先找到了
          const col = got ? "ok" : tone(e, null);
          q.fill(r, { c: col ? q.col(col, "soft") : "card", a: f * txt * (1 - m.c * (col ? 0 : 1)) });
          q.line(r, { c: col || "mute", w: col ? 4.5 : 2.6, close: true, p: f, seed: j + 7, a: txt * (1 - m.c * (col ? 0 : 1)) });
          q.text(k.t, k.x, k.y, { s: C.s, wt: 600, c: col || (late || m.c > 0.6 ? "mute" : "ink"), p: f, a: txt });
          if (late) q.line([[k.x - k.w / 2 + 6, k.y], [k.x, k.y - 1], [k.x + k.w / 2 - 6, k.y]], { c: "mute", w: 3.5, seed: j });
          if (got) k.got = W.got = k;
        });
      });
      if (!W || !W.want || seek <= 0.001) return;
      const col = W.done ? (W.at < 0 ? "bad" : "ok") : "key";
      for (const m of W.none) if (!m.core) q.text("没有", W.P[0][0] - 14, m.top + m.head / 2 + 2, { s: 24, al: "right", wt: 600, c: "mute" });
      q.line([W.P[0], [W.P[0][0], (W.P[0][1] + W.p[1]) / 2], W.p], { c: col, w: 4, dash: [3, 11], rough: 0.4, a: 0.8 });
      if (W.got) {
        const k = W.got,
          from = [W.p[0] - 60, W.p[1]],
          to = [k.x + k.w / 2 + 10, k.y];
        if (from[0] - to[0] > 26) q.arrow(Pen.curve(from, to, Math.min(0.1, 26 / (from[0] - to[0]))), { c: "ok", w: 4, hs: 16 });
      }
      q.tag(W.done ? (W.at < 0 ? `没有 ${W.want}` : `找到 ${W.want}`) : `找 ${W.want}`, W.p[0], W.p[1], { c: col, s: 26, p: clamp(seek * 12), pad: 14 });
    },
    sum(q, o, t, a, B) {
      const g = o.g,
        n = B.length,
        open = V(o, "open", t),
        { x0, yb } = B[n - 1];
      B.forEach((m, i) => {
        const p = sm(a * 1.8 - ((n - 1 - i) / n) * 0.8), // 从芯往外一层层长
          h = LE.hot(o, t, m.l.t),
          inn = B[i + 1],
          f = clamp(p * 2 - 1),
          al = m.core ? 1 : step(0.3, 0.9, m.on);
        if (p <= 0) return;
        const shape = m.core ? [[x0, m.top], [m.x1, m.top], [m.x1, yb], [x0, yb]] : [[x0, m.top], [m.x1, m.top], [m.x1, yb], [inn.x1, yb], [inn.x1, inn.top], [x0, inn.top]];
        q.fill(shape, { c: m.core ? "card" : q.col("ink", "soft"), a: f * m.on * (1 - m.c) * (m.core ? 1 : i % 2 ? 0.95 : 0.5) });
        if (h.u > 0) q.fill(shape, { c: q.col(h.c, "soft"), a: h.u * f * m.on });
        q.line([[x0, m.top], [(x0 + m.x1) / 2, m.top], [m.x1 - 12, m.top], [m.x1 - 5, m.top], [m.x1, m.top + 5], [m.x1, m.top + 12], [m.x1, (m.top + yb) / 2], [m.x1, yb]], {
          c: m.c > 0.5 ? "mute" : "ink", w: lerp(4.5, 2.6, m.c), dash: m.c > 0.5 ? [9, 9] : null, p, seed: i + 2, rough: 0.8, a: al,
        });
        const s = `${m.l.t}  ${m.core ? "" : "+"}${num(m.n)}`,
          fs = 30,
          w = wide(s, fs),
          room = m.x1 - x0 - 26,
          y = m.top + ((m.core ? yb : inn.top) - m.top) / 2 + 1,
          c2 = h.u > 0.5 ? h.c : m.c > 0.5 ? "mute" : "ink";
        q.text(s, w < room ? m.x1 - 16 : x0 + 14, y, { s: fs, al: w < room ? "right" : "left", c: c2, wt: 750, p: f, a: al, halo: w < room ? 0 : 7 });
      });
      const p = sm(a * 1.5),
        f = clamp(a * 3 - 2);
      q.line([[x0, B[0].top], [x0, (B[0].top + yb) / 2], [x0, yb]], { p, w: 5, rough: 0.6 });
      q.line([[x0, yb], [0, yb], [g.w / 2 - 20, yb]], { p, w: 5, rough: 0.6 });
      const k = clamp(Math.floor(open), 0, n - 1),
        [b0, b1] = [B[k], B[Math.min(n - 1, k + 1)]],
        x = lerp(b0.x1, b1.x1, open - k),
        word = `${open > 0.02 ? "剥到这儿" : "一共"} ${num(lerp(b0.cum, b1.cum, open - k))}${g.unit ? " " + g.unit : ""}`,
        tw = wide(word, 30) / 2 + 22,
        hot = LE.hot(o, t, "合计");
      /* 累计写在刻度上；两个挨得太近，就错开一行；牌子指着的那个，牌子上有了 */
      let last = [-1e9, -1e9];
      for (const m of B.slice().reverse()) {
        if (!m.core && m.on < 0.5) continue;
        const w = wide(num(m.cum), 24) / 2 + 6,
          r = m.x1 - w > last[0] ? 0 : 1;
        last[r] = m.x1 + w;
        q.line([[m.x1, yb], [m.x1, yb + 9 + r * 24]], { w: 3, a: f, rough: 0, c: r ? "mute" : "ink" });
        q.text(num(m.cum), m.x1, yb + 25 + r * 24, { s: 24, wt: 600, c: "mute", a: f * step(12, 34, Math.abs(x - m.x1)) });
      }
      const c = tone(hot);
      q.line([[x, yb - 14], [x, yb + 66]], { c, w: 5, p: f, rough: 0 });
      q.tag(word, clamp(x, x0 + tw, g.w / 2 - tw), yb + 82, { c, s: 30, p: f });
    },
    /* 四面都有厚度的盒子：按真尺寸画。名字写在左边，用细线牵到那一圈上，圈再薄也认得出 */
    cube(q, o, t, a, B) {
      const g = o.g,
        n = B.length,
        open = V(o, "open", t),
        u = g.unit ? " " + g.unit : "",
        top = -g.h / 2 + g.top + 10,
        gap = Math.min(104, (g.h - g.top - 90) / (n - 1 || 1));
      B.forEach((m, i) => {
        const p = sm(a * 1.8 - ((n - 1 - i) / n) * 0.8),
          h = LE.hot(o, t, m.l.t),
          pts = Pen.rect(m.x, m.y, m.w, m.h, 5),
          f = clamp(p * 2 - 1),
          c = h.u > 0.5 ? h.c : m.c > 0.5 ? "mute" : "ink";
        if (p <= 0) return;
        q.fill(pts, { c: "card", a: f * (1 - m.c) });
        if (!m.core) q.fill(pts, { c: q.col("ink", "soft"), a: f * (1 - m.c) * (i % 2 ? 0.95 : 0.45) });
        if (h.u > 0) q.fill(pts, { c: q.col(h.c, "soft"), a: h.u * f });
        q.line(pts, { c, w: lerp(4.5, 2.6, m.c), close: true, dash: m.c > 0.5 ? [9, 9] : null, p, seed: i + 2, rough: 0.7, a: m.on });
        const y = top + gap * (i + 0.5),
          x = -g.w / 2 + 14,
          T = (m.th || []).map((v, j) => (o.tr[m.l.t + "." + (m.l.each ? SIDES[j] : "n")].mix(t).u < 1 ? Math.round(v) : num(v))); // 正在变的时候不带小数，免得字一直抖
        if (m.core) {
          q.text(m.l.t, m.x, m.y - 18, { s: fit(m.l.t, 34, m.w - 20), wt: 800, c, p: f });
          return q.text(`${num(m.vw)} × ${num(m.vh)}`, m.x, m.y + 22, { s: 26, wt: 600, c: tone(h, "mute"), p: f });
        }
        const v = T.every(k => k === T[0]) ? `四面各 ${T[0]}` : `上${T[0]} 右${T[1]}\n下${T[2]} 左${T[3]}`,
          e = x + Math.max(wide(m.l.t, 30), ...v.split("\n").map(x => wide(x, 24))) + 14,
          to = [m.x - m.w / 2 + Math.max(2, (B[i + 1].x - B[i + 1].w / 2 - m.x + m.w / 2) / 2), clamp(y, m.y - m.h / 2 + 12, m.y + m.h / 2 - 12)];
        q.text(m.l.t, x, y - 16, { s: 30, al: "left", wt: 800, c, p: f, a: m.on });
        q.text(v, x, y + (v.includes("\n") ? 33 : 18), { s: 24, al: "left", wt: 600, c: tone(h, "mute"), p: f, a: m.on });
        q.line([[e, y], [lerp(e, to[0], 0.5), lerp(y, to[1], 0.5)], to], { c: tone(h, "mute"), w: 2.6, p: f, rough: 0.4, a: m.on });
        q.fill(Pen.oval(to[0], to[1], 5.5), { c: tone(h, "mute"), a: f * m.on });
      });
      /* 量一量：剥到哪层，就量到哪层 */
      const k = clamp(Math.floor(open), 0, n - 1),
        [b, d] = [B[k], B[Math.min(n - 1, k + 1)]],
        L = f => lerp(f(b), f(d), open - k),
        [x0, x1, y0, y1] = [L(m => m.x - m.w / 2), L(m => m.x + m.w / 2), L(m => m.y - m.h / 2), L(m => m.y + m.h / 2)],
        yb = B[0].y + B[0].h / 2 + 28,
        xr = B[0].x + B[0].w / 2 + 28,
        f = clamp(a * 3 - 2),
        hot = LE.hot(o, t, "合计"),
        c = tone(hot),
        bar = p => q.line(p, { c, w: 4, p: f, rough: 0 }),
        parts = B.slice(Math.round(open), n - 1).reverse().filter(m => m.on > 0.5).map(m => num(m.th[1] + m.th[3]));
      bar([[x0, yb], [x1, yb]]);
      bar([[xr, y0], [xr, y1]]);
      for (const x of [x0, x1]) bar([[x, yb - 9], [x, yb + 9]]);
      for (const y of [y0, y1]) bar([[xr - 9, y], [xr + 9, y]]);
      const say = `总宽 ${num(L(m => m.vw))}${u}`,
        why = parts.length ? ` = ${num(B[n - 1].vw)} + ${parts.join(" + ")}` : "",
        w = wide(say, 30) + wide(why, 26),
        mx = clamp((x0 + x1) / 2, w / 2 - g.w / 2, g.w / 2 - w / 2);
      q.text(say, mx - w / 2, yb + 36, { s: 30, al: "left", wt: 800, c, p: f });
      q.text(why, mx - w / 2 + wide(say, 30), yb + 36, { s: 26, al: "left", wt: 600, c: "mute", p: f });
      q.text("总高", xr + 18, (y0 + y1) / 2 - 18, { s: 28, al: "left", wt: 800, c, p: f });
      q.text(num(L(m => m.vh)) + u, xr + 18, (y0 + y1) / 2 + 18, { s: 28, al: "left", wt: 800, c, p: f });
    },
    check(o, say, film) {
      const { L, core, kind } = o.g,
        all = L.concat(core);
      if (!L.length) return say("error", '没写有哪几层：写成 "layers": ["整台电脑", "虚拟环境"], "core": "你的代码"，从外到里');
      named(all.map(l => l.t), say, "层");
      if (L.length > 6) say("warn", `套了 ${L.length} 层，里面挤得看不清：留最要紧的五六层`);
      if (kind !== "wrap") {
        for (const l of all) {
          if (l.n == null) say("error", `“${l.t}”没写 n：一层写了厚度，每一层都要写，芯也要写`);
          else if (![].concat(l.n).every(x => typeof x === "number" && x >= 0)) say("error", `“${l.t}”的 n 要写不小于 0 的数，像 "n": 12`);
          if (l.has.length) say("warn", `“${l.t}”写了 n，就不画 has 里的条目了：两样分成两张图`);
        }
        if (kind === "cube" && shells([o.spec.core || ""])[0].n?.length !== 2) say("error", '四面各写厚度的，芯要写宽和高："core": { "t": "内容", "n": [200, 100] }');
      } else for (const m of this.lay(o, film.total)) if (this.chips(o, m).over) say("warn", `“${m.l.t}”这层的条目排不下：写短些，或者少写几个`);
      if (o.g.hunt && !used(o, "seek") && !driven(o, film, "seek")) say("warn", '写了 find，却没让它去找：在“往外找”那个词上写 "图.seek 1"');
      if (!o.g.hunt && used(o, "seek")) say("error", '要找什么没写：加上 "find": "x"，各层的 has 里写 "x = 3"');
      if (Math.max(...turns(o, "open")) > L.length) say("warn", `open 最多到 ${L.length}，一共就 ${L.length} 层`);
    },
    reads(o, t) {
      const B = this.lay(o, t);
      return !B.length ? {} : o.g.kind === "sum" ? Object.fromEntries([["一共", B[0].cum], ...B.map(m => [m.l.t + ".累计", m.cum])]) : o.g.kind === "cube" ? { 总宽: B[0].vw, 总高: B[0].vh } : {};
    },
    tell(o, t) {
      const g = o.g,
        B = this.lay(o, t).filter(m => m.on > 0.5),
        k = Math.round(V(o, "open", t)),
        way = B.map(m => m.l.t).join(" ⊃ ");
      if (g.kind === "sum") return `从里往外累加：${B.slice().reverse().map(m => `${m.l.t} ${num(m.n)}，到这层 ${num(m.cum)}`).join("；")}${g.unit}`;
      if (g.kind === "cube") return `从外到里：${way}；总宽 ${num(B[0].vw)}，总高 ${num(B[0].vh)}${g.unit}`;
      const W = V(o, "find", t) && this.walk(o, t, B);
      return `从外到里：${way}${k ? `；外面 ${k} 层已经剥开` : ""}${W && V(o, "seek", t) > 0 ? `；从里往外找 ${W.want}，${W.done ? (W.at < 0 ? "一直到最外面都没有" : `在“${W.S[W.at].l.t}”找到`) : "还在找"}` : ""}`;
    },
  });

  /* ═════ 二、tensor：从一个数长到五维 ═════
   * 前三维画在同一摞上：一个数 → 一排 → 一张表 → 一摞表。再往上就装格子：一整摞缩进一个格子里，格子排成一排，再排成几排。
   * 原来那一摞不走，挪到右边当“放大看的这一格”，所以数字和名字始终读得到。shape 照代码里的顺序写：最外面的在最前 */
  const CAP = [8, 6, 4, 5, 4]; // 从最里面那一维数起，每维最多画几个，多的用省略号
  const seen = (n, cap, i) => {
    if (n <= cap) return [...Array(n).keys()];
    const L = new Set([0, 1, n - 1, i].filter(x => x >= 0));
    for (let k = 2; L.size < cap - 1; k++) L.add(k);
    return [...L].sort((a, b) => a - b).flatMap((x, k, A) => (k && x - A[k - 1] > 1 ? [-1, x] : [x]));
  };
  const deep = d => (Array.isArray(d) ? [d.length, ...deep(d[0])] : []);
  part("tensor", {
    glow: true,
    z: 1,
    grow: 1.2,
    pace: { dims: 1.8, pick: 1.4 },
    inline: { w: 700, h: 520 },
    make(s) {
      const own = Array.isArray(s.data) && Array.isArray(s.data[0]) ? deep(s.data) : null,
        S = (Array.isArray(s.shape) && s.shape.length ? s.shape : own || [Array.isArray(s.data) ? s.data.length : 3]).slice(0, 5).map(x => Math.max(1, Math.round(+x) || 1)),
        n = S.length,
        at = (s.index || (Array.isArray(s.at) && s.at.length === n && n > 2 ? s.at : [])).map(x => +x || 0),
        names = S.map((x, i) => String((s.names || [])[i] || ["第几个", "第几行", "第几张", "第几摞", "第几排"][n - 1 - i])),
        flat = Array.isArray(s.data) ? s.data.flat(9) : null,
        N = S.reduce((a, b) => a * b, 1);
      /* 轴从里往外编号：0 是一行里的第几个，1 是第几行，2 是第几张…… */
      const ax = S.map((_, i) => ({ n: S[n - 1 - i], t: names[n - 1 - i], i: at[n - 1 - i] ?? -1, see: seen(S[n - 1 - i], CAP[i], at[n - 1 - i] ?? -1) }));
      /* 最长的那个数有多长：格子里的字全按它定大小，才一样大 */
      const long = (flat || [N - 1]).reduce((m, v) => ((v = typeof v === "number" ? num(v) : String(v)).length > m.length ? v : m), "0");
      return { w: s.w || (n > 3 ? 1280 : 1100), h: s.h || 640, fs: 24, S, n, N, at, ax, names, flat, long, name: s.var || "x", props: { dims: n, pick: 0 } };
    },
    /* 第几张、第几行、第几个上的那个数。没给 data，就写它从头数排第几 */
    val(g, ...I) {
      let k = 0;
      for (let i = g.n - 1; i >= 0; i--) k = k * g.ax[i].n + (I[i] || 0);
      const v = g.flat ? g.flat[k] : k;
      return typeof v === "number" ? num(v) : v == null ? "?" : String(v);
    },
    /* 格子里的字多大；挤不下就是 0：改画小点，硬写只会叠成一团 */
    size(g, L) {
      const z = fit(g.long, clamp(L.ch * 0.46, 24, 40), L.cw - 10, 1);
      return z < 19 ? 0 : z;
    },
    sel(o, t) {
      const p = V(o, "pick", t);
      return o.g.ax.map((x, i) => (x.i < 0 ? 0 : sm(p - (o.g.n - 1 - i))));
    },
    lay(o, t) {
      const g = o.g,
        d = clamp(V(o, "dims", t), 0, g.n),
        e = [0, 1, 2, 3, 4].map(i => sm(i === 3 ? (d - 3.4) / 0.6 : d - i)), // 每一维伸开了几成
        go = g.n > 3 ? sm((d - 3) / 0.6) : 0, // 先把右边腾出来放大图，格子再一个个排开
        n = i => (g.ax[i] ? 1 + (g.ax[i].see.length - 1) * e[i] : 1),
        y0 = -g.h / 2 + (o.spec.t ? 172 : 124),
        y1 = g.h / 2 - (g.at.length ? 62 : 6),
        M = { x: lerp(0, g.w * 0.27, go), w: lerp(g.w, g.w * 0.46, go), y: (y0 + y1) / 2, h: y1 - y0 };
      const ml = lerp(0, g.ax[1] ? Math.min(170, wide(g.ax[1].t, 26) + 40) : 0, e[1]),
        ox = 34 * (g.ax[2] ? 1 : 0),
        nx = (n(2) - 1) * ox,
        ny = nx * 0.72,
        mr = lerp(0, g.ax[2] ? Math.min(170, wide(g.ax[2].t, 26) + 24) : 0, e[2]),
        mb = 62 * e[0],
        cw = Math.min(150, (M.w - 30 - ml - mr - nx) / n(0), (M.h - 20 - mb - ny) / n(1) / 0.62),
        ch = Math.min(cw * 0.8, (M.h - 20 - mb - ny) / n(1), 104),
        w = cw * n(0),
        h = ch * n(1),
        x = M.x + (ml - mr - nx) / 2,
        y = M.y + (ny - mb) / 2;
      return { d, e, go, n, M, cw, ch, x0: x - w / 2, y0: y - h / 2, w, h, ox, ml, F: { x: -g.w / 2 + 8, w: g.w * 0.48, y0, y1 } };
    },
    hears: s => {
      const g = LE.parts.tensor.make(s);
      return g.names.map(n => [n, n]).concat([["形状", "shape"], ["shape", "shape"]]);
    },
    spots: o => ["shape", ...o.g.names],
    lights: (o, p) => (p === "dims" ? "shape" : null),
    box(o, key, t) {
      const g = o.g;
      if (key === "shape") return { x: 0, y: -g.h / 2 + (o.spec.t ? 104 : 56), w: Math.min(g.w, 150 * g.n + 160), h: 104 };
      const i = g.ax.findIndex(a => a.t === key);
      if (i < 0) return null;
      const A = this.ways(o, this.lay(o, t))[i],
        [p, q] = A.line,
        w = wide(key, 26) + 30;
      return A.lab[2] === "center" ? { x: (p[0] + q[0]) / 2, y: A.lab[1], w: Math.max(w, 90), h: 44 } : { x: A.lab[0] + (A.lab[2] === "right" ? -w / 2 : w / 2) * 0.9, y: A.lab[1], w, h: 76 };
    },
    /* 每一维往哪个方向伸，名字写在那条线旁边 */
    ways(o, L) {
      const { x0, y0, w, h, ox, n, F } = L,
        xb = x0 + w,
        yb = y0 + h,
        k = n(2) - 1,
        f = this.frames(o, L);
      return [
        { line: [[x0, yb + 20], [xb, yb + 20]], lab: [(x0 + xb) / 2, yb + 46, "center"] },
        { line: [[x0 - 20, y0], [x0 - 20, yb]], lab: [x0 - 34, (y0 + yb) / 2, "right"] },
        { line: [[xb + 16, yb], [xb + 16 + k * ox, yb - k * ox * 0.72]], lab: [xb + 30 + (k * ox) / 2, yb - (k * ox) * 0.36 + 26, "left"] },
        { line: [[f.x, f.y + f.H + 18], [f.x + f.W, f.y + f.H + 18]], lab: [f.x + f.W / 2, f.y + f.H + 44, "center"] },
        { line: [[f.x - 18, f.y], [f.x - 18, f.y + f.H]], lab: [F.x + 6, f.y - 26, "left"] },
      ];
    },
    /* 第四、五维的格子：一格装一整摞 */
    frames(o, L) {
      const { F, n } = L,
        five = o.g.ax[4] ? 1 : 0,
        w = Math.min(250, (F.w - 40) / n(3) - 14),
        h = Math.min(w * 0.86, (F.y1 - F.y0 - 70 - 30 * five) / n(4) - 14),
        W = n(3) * (w + 14) - 14,
        H = n(4) * (h + 14) - 14;
      return { w, h, W, H, x: F.x + 34 + (F.w - 40 - W) / 2, y: F.y0 + 14 + 26 * five + (F.y1 - F.y0 - 70 - 30 * five - H) / 2 };
    },
    draw(q, o, t, a) {
      const g = o.g,
        L = this.lay(o, t),
        { e, x0, y0, cw, ch, w, h, ox, d } = L,
        S = this.sel(o, t),
        p = ease.io(clamp(a * 1.4)),
        f = clamp(a * 2.2 - 1),
        top = -g.h / 2 + (o.spec.t ? 78 : 30);
      kit.title(q, o, 0, -g.h / 2 + 24, t, a);
      this.bar(q, o, t, f, L, S, top);
      if (L.go > 0) this.cells(q, o, t, p, L, S);
      const fz = this.size(g, L);
      /* 从最后一张往前画，第 0 张在最前。选中的那张最后再盖一遍：它浮上来，别的只留一个框 */
      const see = i => (g.ax[i] ? g.ax[i].see : [0]),
        [cols, rows, sheets] = [0, 1, 2].map(see),
        s2 = S[2] || 0,
        blk = [3, 4].map(i => (S[i] > 0.5 ? g.ax[i].i : 0)), // 右边放大的是哪一格：没选之前是头一格
        turn = Math.min(...[3, 4].map(i => (g.ax[i] && g.ax[i].i > 0 ? Math.abs(2 * S[i] - 1) : 1))),
        thin = { c: "mute", w: 2.4, rough: 0.5 };
      const sheet = (k, up) => {
        const z = sheets[k],
          u = (k ? e[2] : 1) * up,
          x = x0 + k * ox * e[2],
          y = y0 - k * ox * 0.72 * e[2],
          mine = s2 === 0 || z === g.ax[2].i,
          off = mine ? 0 : s2,
          face = (k ? (mine ? s2 : 0) : 1 - off) * u;
        if (u <= 0.01) return;
        const R = Pen.rect(x + w / 2, y + h / 2, w, h, 6);
        if (z < 0) return q.line(R, { c: "mute", w: 2.5, close: true, dash: [3, 8], p, a: u, seed: k });
        q.fill(R, { c: "card", a: p * u * (1 - off) });
        const j = S[1] > 0 && mine ? rows.indexOf(g.ax[1].i) : -1;
        if (j >= 0) q.fill(Pen.rect(x + w / 2, y + (j + 0.5) * ch, w - 4, ch - 4, 4), { c: q.col("key", "soft"), a: S[1] * u * (1 - S[0] * 0.5) });
        for (let i = 1; i < cols.length; i++) {
          const X = x + i * cw * e[0];
          q.line([[X, y], [X, y + h / 2], [X, y + h]], Object.assign(thin, { seed: i, p, a: u * (1 - off) * e[0] }));
        }
        for (let i = 1; i < rows.length; i++) {
          const Y = y + i * ch * e[1];
          q.line([[x, Y], [x + w / 2, Y], [x + w, Y]], Object.assign(thin, { seed: i + 9, p, a: u * (1 - off) * e[1] }));
        }
        q.line(R, { c: mine && s2 > 0.5 ? "key" : off > 0.5 ? "mute" : "ink", w: lerp(4.5, 2.4, off), close: true, p, seed: k + 3, a: u, dash: off > 0.6 ? [8, 9] : null });
        if (face > 0.02)
          rows.forEach((r, j) =>
            cols.forEach((c, i) => {
              const al = (i ? step(0.5, 1, e[0]) : 1) * (j ? step(0.5, 1, e[1]) : 1) * face * turn,
                X = x + (i * e[0] + 0.5) * cw,
                Y = y + (j * e[1] + 0.5) * ch,
                inR = !S[1] || r === g.ax[1].i,
                inC = c === g.ax[0].i;
              if (al <= 0.02) return;
              if (inR && inC && S[0] > 0 && mine) q.solid(Pen.rect(X, Y, cw - 6, ch - 6, 8), { fill: "key", w: 4, p: S[0], shade: 0 });
              const v = r < 0 || c < 0 ? "…" : fz ? this.val(g, c, r, z, ...blk) : "·";
              q.text(v, X, Y, { s: fz || 26, wt: 650, p: f, c: inR && inC && mine && S[0] > 0.5 ? "#2A251F" : "ink", a: al * (1 - 0.65 * Math.max(inR ? 0 : S[1], inC ? 0 : S[0])) });
            }),
          );
      };
      for (let k = sheets.length - 1; k >= 0; k--) sheet(k, 1);
      if (s2 > 0) sheet(sheets.indexOf(g.ax[2].i), s2);
      /* 每一维的名字和大小，标在它伸开的那条线上 */
      this.ways(o, L).forEach((A, i) => {
        const x = g.ax[i];
        if (!x || e[i] <= 0.02) return;
        const H = LE.hot(o, t, x.t),
          on = S[i] > 0.5,
          c = H.u > 0.4 ? H.c : on ? "key" : "ink",
          [P, Q] = A.line,
          u = f * step(0.3, 1, e[i]);
        q.arrow([P, [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], Q], { c, w: 4, p, rough: 0.3, hs: 15 });
        const [X, Y, al] = A.lab,
          size = on ? `= ${x.i}` : `共 ${x.n}`;
        if (al === "center" || i === 4) q.text(`${x.t}  ${size}`, X, Y, { s: 26, al, c, p: u, halo: 7 });
        else {
          q.text(x.t, X, Y - 16, { s: 26, al, c, p: u });
          q.text(size, X, Y + 16, { s: 28, al, wt: 800, c, p: u });
        }
      });
      this.read(q, o, t, f, L, S);
    },
    /* 最上面一行：shape 和一共多少个。多长出一维，最前面就多一个数 */
    bar(q, o, t, f, L, S, y) {
      const g = o.g,
        H = LE.hot(o, t, "shape"),
        W = g.S.map((n, j) => Math.max(wide(g.names[j], 24), wide(n, 38)) + 34),
        live = g.S.map((_, j) => sm(L.d - (g.n - 1 - j))),
        i = Math.min(g.n - 1, Math.floor(L.d)),
        prod = k => g.S.slice(g.n - k).reduce((a, b) => a * b, 1),
        N = Math.round(lerp(prod(i), prod(i + 1), sm(L.d - i))),
        head = "shape = (",
        tot = N === 1 ? "就一个数" : `一共 ${N > 9999 ? N.toLocaleString("en-US") : N} 个数`,
        hw = wide(head, 34),
        full = hw + sum(W.map((w, j) => w * live[j])) + 20 + 50 + wide(tot, 34),
        z = Math.min(1, (g.w - 12) / full); // 并排放时窄，整行缩一点
      let x = -full / 2;
      q.c.save();
      q.c.translate(0, y);
      q.c.scale(z, z);
      q.c.translate(0, -y);
      if (H.u > 0) q.fill(Pen.rect(x + (full - 50 - wide(tot, 34)) / 2, y + 14, full - 40 - wide(tot, 34), 92, 14), { c: q.col(H.c, "soft"), a: H.u * f });
      q.text(head, x, y, { s: 34, al: "left", wt: 700, c: "mute", p: f });
      x += hw;
      g.S.forEach((n, j) => {
        const w = W[j] * live[j],
          h = LE.hot(o, t, g.names[j]),
          c = h.u > 0.4 ? h.c : S[g.n - 1 - j] > 0.5 ? "key" : "ink";
        if (live[j] > 0.02) {
          q.text(n + (j < g.n - 1 ? " ," : ""), x + w / 2, y, { s: 38, wt: 800, c, p: f, a: live[j] });
          q.text(g.names[j], x + w / 2, y + 40, { s: 24, wt: 600, c: c === "ink" ? "mute" : c, p: f, a: step(0.5, 1, live[j]) });
        }
        x += w;
      });
      q.text(")", x + 8, y, { s: 34, c: "mute", p: f });
      q.text(tot, x + 60, y, { s: 34, al: "left", wt: 800, p: f });
      q.c.restore();
    },
    cells(q, o, t, p, L, S) {
      const g = o.g,
        { e, go, M } = L,
        F = this.frames(o, L),
        [K, J] = [3, 4].map(i => (g.ax[i] ? g.ax[i].see : [0])),
        at = (i, j) => ({ x: F.x + F.w / 2 + i * e[3] * (F.w + 14), y: F.y + F.h / 2 + j * e[4] * (F.h + 14), w: F.w, h: F.h }),
        mid = (a, b, u) => Object.fromEntries(["x", "y", "w", "h"].map(s => [s, lerp(a[s], b[s], u)])),
        big = { x: M.x, y: M.y, w: M.w - 10, h: M.h - 6 },
        [ki, li] = [3, 4].map(i => (g.ax[i] ? g.ax[i].see.indexOf(g.ax[i].i) : 0)),
        home = at(Math.max(0, ki) * S[3], Math.max(0, li) * (S[4] || 0)),
        near = S[3] > 0.5 && (!g.ax[4] || S[4] > 0.5) ? "key" : "mute",
        [cn, rn, sn] = [0, 1, 2].map(i => g.ax[i].see.length),
        off = Math.min(9, 40 / sn),
        deep = off * (sn - 1);
      /* 右边是把哪一格放大了：虚线牵过去，选了别的格子，它跟着挪 */
      q.line(Pen.rect(big.x, big.y, big.w, big.h, 16), { c: near, w: 3, close: true, dash: [8, 10], a: go });
      q.line([[home.x, home.y], [(home.x + big.x) / 2, (home.y + big.y) / 2], [big.x - big.w / 2, big.y]], { c: near, w: 3, dash: [8, 10], a: e[3], rough: 0 });
      J.forEach((l, j) =>
        K.forEach((k, i) => {
          const u = (i ? e[3] : 1) * (j ? e[4] : 1),
            z = at(i, j),
            b = i || j ? z : mid(big, z, go), // 头一格是从右边那一摞上缩下来的：看得出它装的就是那一整摞
            out = Math.max(i === ki ? 0 : S[3], j === li ? 0 : S[4] || 0),
            al = p * u * lerp(1, 0.35, out) * (i || j ? step(0, 0.3, e[3]) : step(0, 0.3, go)),
            c = i === ki && j === li && near === "key" ? near : "ink";
          if (u < 0.02) return;
          if (k < 0 || l < 0) return q.text("…", b.x, b.y, { s: 40, a: al });
          const r = Pen.rect(b.x, b.y, b.w, b.h, 10),
            iw = Math.min(b.w - 24 - deep, ((b.h - 20 - deep) / (rn * 0.7)) * cn),
            ih = Math.min((iw / cn) * 0.7 * rn, b.h - 20 - deep);
          q.fill(r, { c: "card", a: al });
          q.fill(r, { c: q.col(c, "soft"), a: al * 0.8 });
          q.line(r, { c, w: 4, close: true, a: al, seed: i + j * 7 + 2 });
          for (let s = sn - 1; s >= 0; s--) {
            const X = b.x - deep / 2 + s * off,
              Y = b.y + deep / 2 - s * off,
              R = Pen.rect(X, Y, iw, ih, 2);
            q.fill(R, { c: "card", a: al });
            q.line(R, { close: true, w: 2.2, rough: 0, a: al });
            if (s) continue;
            for (let m = 1; m < cn; m++) q.line([[X + iw * (m / cn - 0.5), Y - ih / 2], [X + iw * (m / cn - 0.5), Y + ih / 2]], { c: "mute", w: 1.4, rough: 0, a: al });
            for (let m = 1; m < rn; m++) q.line([[X - iw / 2, Y + ih * (m / rn - 0.5)], [X + iw / 2, Y + ih * (m / rn - 0.5)]], { c: "mute", w: 1.4, rough: 0, a: al });
          }
        }),
      );
    },
    /* 选到哪，下标写到哪，还剩多少个数 */
    read(q, o, t, f, L, S) {
      const g = o.g,
        pk = clamp(V(o, "pick", t), 0, g.n),
        k = Math.floor(pk + 0.35);
      if (!g.at.length || !k || L.d < g.n - 0.01) return;
      const rest = g.S.slice(k),
        code = g.name + g.at.slice(0, k).map(i => `[${i}]`).join(""),
        done = k === g.n,
        v = done && this.val(g, ...g.ax.map(x => x.i)),
        flat = done && g.n > 1 && g.w > 1000 && !g.flat ? `从头数，前面有 ${g.at.map((i, j) => (j < g.n - 1 ? `${i}×${g.S.slice(j + 1).reduce((a, b) => a * b, 1)}` : i)).join(" + ")} = ${v} 个` : "",
        a = done && (g.flat || this.size(g, L)) ? `${code} = ${v}` : code, // 没给 data、格子里也只画了点，就别编一个值
        b = done ? flat : `还剩 ${rest.join(" × ")}${rest.length > 1 ? " = " + rest.reduce((x, y) => x * y, 1) : ""} 个数`,
        w = wide(a, 34) + (b ? 36 + wide(b, 28) : 0),
        y = g.h / 2 - 28;
      q.text(a, -w / 2, y, { s: 34, al: "left", wt: 800, c: "key", p: f });
      if (b) q.text(b, -w / 2 + wide(a, 34) + 36, y, { s: 28, al: "left", wt: 600, p: f });
    },
    check(o, say, film) {
      const s = o.spec,
        g = o.g,
        D = Array.isArray(s.data) ? s.data : null,
        S = s.shape;
      if (!Array.isArray(S) && !D) return say("error", '没写有几维、每维多大：写成 "shape": [2, 3, 4]，最外面那一维写在最前');
      if (Array.isArray(S) && (S.length > 5 || !S.every(x => Number.isInteger(x) && x > 0))) say("error", "shape 要写 1 到 5 个正整数，像 [2, 3, 4]");
      if (s.names && s.names.length !== g.n) say("error", `shape 有 ${g.n} 维，names 却写了 ${s.names.length} 个：一维一个名字，次序跟 shape 一样`);
      if (!s.names) say("warn", '每一维是什么没写：加上 "names": ["第几句", "第几个词", "第几个特征"]，不然只剩一堆格子');
      named(g.names, say, "维");
      if (D) {
        const own = deep(D),
          even = (d, i) => (i === own.length ? !Array.isArray(d) : Array.isArray(d) && d.length === own[i] && d.every(x => even(x, i + 1)));
        if (own.length > 1 && !even(D, 0)) say("error", "data 每一排的个数不一样多，排不成整齐的格子");
        else if (g.flat.length !== g.N || (own.length > 1 && own.join() !== g.S.join())) say("error", `data 是 ${own.join("×")}，共 ${g.flat.length} 个，跟 shape 的 ${g.S.join("×")} = ${g.N} 个对不上`);
      }
      if (!s.index && Array.isArray(s.at) && s.at.length === g.n && !o.sk) say("error", `at 是摆在台子上哪儿；要取哪一个数，写 "index": [${s.at.join(", ")}]`);
      if (used(o, "pick") && !g.at.length) say("error", '要取哪个数没写：加上 "index": [1, 2, 0]，一维一个，从 0 数');
      if (g.at.length && g.at.length !== g.n) say("error", `index 写了 ${g.at.length} 个，shape 有 ${g.n} 维：一维一个`);
      g.at.forEach((x, i) => i < g.n && (x < 0 || x >= g.S[i] || x % 1) && say("error", `index 里“${g.names[i]}”写的是 ${x}，可它只有 ${g.S[i]} 个，从 0 数，最大是 ${g.S[i] - 1}`));
      const p = used(o, "pick") && o.tr.pick.k.find(k => k.to > 0 && k.a > 0);
      if (p && o.tr.dims.k.filter(k => k.a <= p.a).pop().to < g.n) say("warn", `还没长到 ${g.n} 维就开始选（pick）：先写 dims ${g.n}`);
      if (Math.max(...turns(o, "dims")) > g.n) say("warn", `shape 只有 ${g.n} 个数，dims 最多到 ${g.n}`);
      if (D && !this.size(g, this.lay(o, film.total))) say("warn", "格子太小，data 的数写不下，只能画成点：最后一维留 3 到 6 个，小数留一两位");
    },
    reads: (o, t) => ({ 一共几个数: o.g.S.slice(o.g.n - Math.round(V(o, "dims", t))).reduce((a, b) => a * b, 1) }),
    tell(o, t) {
      const g = o.g,
        d = Math.round(V(o, "dims", t)),
        k = Math.round(V(o, "pick", t)),
        S = g.S.slice(g.n - d);
      return `${d} 维，shape = (${S.join(", ")})，一共 ${S.reduce((a, b) => a * b, 1)} 个数${k && g.at.length ? `；选到 ${g.name}${g.at.slice(0, k).map(i => `[${i}]`).join("")}` : ""}`;
    },
  });

  /* ═════ 三、stack：叠着的图层 ═════
   * 左边斜着摊开，一张张看；右边是从正上方看下去的样子，真的按不透明度、蒙版、上下次序一层层合成，不是另画一张。
   * 蒙版只是挡着：拿开，原来的还在。橡皮擦是真擦掉：erase 拧回去，擦掉的也回不来 */
  const PW = 400,
    PH = 300,
    HUE = { red: "#D8604D", orange: "#EBA04A", yellow: "#F3CF63", green: "#7DB377", blue: "#6FA6D6", purple: "#8E7BB8", white: "#FFFFFF", gray: "#9B9B9B", black: "#2B2B2B" },
    flat0 = { shade: 0 };
  const man = q => {
    q.solid([[104, 300], [112, 236], [150, 206], [250, 206], [288, 236], [296, 300]], { fill: "#8E7BB8", ...flat0 });
    q.solid(Pen.rect(200, 194, 44, 40, 8), { fill: "#F2CDA6", ...flat0 });
    q.solid(Pen.oval(200, 130, 56, 64), { fill: "#F2CDA6", ...flat0 });
    q.solid([[142, 128], [146, 78], [176, 54], [230, 54], [256, 80], [258, 128], [238, 96], [186, 90], [158, 104]], { fill: "#54443A", ...flat0 });
    for (const x of [178, 222]) q.fill(Pen.oval(x, 134, 5.5), { c: "ink" });
    q.line([[182, 160], [200, 168], [218, 160]], { w: 4 });
  };
  const PICS = {
    sky(q) {
      const g = q.c.createLinearGradient(0, 0, 0, PH);
      g.addColorStop(0, "#9CCBEA");
      g.addColorStop(1, "#E6F3FA");
      q.c.fillStyle = g;
      q.c.fillRect(0, 0, PW, PH);
      for (const [x, y, k] of [[84, 74, 1], [318, 108, 0.8]]) for (const [a, b, r] of [[-30, 6, 22], [0, -6, 30], [32, 6, 22]]) q.fill(Pen.oval(x + a * k, y + b * k, r * k * 1.3, r * k), { c: "#FFFFFF" });
    },
    grass(q) {
      q.solid([[-8, 226], [70, 206], [160, 222], [250, 204], [340, 222], [408, 208], [408, 310], [-8, 310]], { fill: "#9CC67C", ...flat0 });
      for (let i = 0; i < 11; i++) q.line([[22 + i * 36, 262 + (i % 3) * 12], [28 + i * 36, 244 + (i % 3) * 12]], { c: "#4F7F45", w: 4 });
    },
    sun(q) {
      q.solid(Pen.oval(312, 78, 40), { fill: "#F6C64B", ...flat0 });
      for (let i = 0; i < 8; i++) q.line([54, 70].map(r => [312 + r * Math.cos((i * Math.PI) / 4), 78 + r * Math.sin((i * Math.PI) / 4)]), { c: "#E79A2B", w: 6 });
    },
    person: man,
    photo(q) {
      q.c.fillStyle = "#EADBC0";
      q.c.fillRect(0, 0, PW, PH);
      q.solid(Pen.rect(74, 84, 88, 104, 4), { fill: "#CFE3EE", w: 4, ...flat0 });
      q.line([[74, 32], [74, 136]], { w: 3.5 });
      q.solid([[322, 210], [372, 210], [364, 268], [330, 268]], { fill: "#C98B62", w: 4, ...flat0 });
      for (const a of [-0.7, 0, 0.7]) q.solid(Pen.oval(347 + a * 34, 172 + Math.abs(a) * 16, 12, 36), { fill: "#83B077", w: 3.5, ...flat0 });
      man(q);
    },
  };
  const all0 = g => g.fillRect(0, 0, PW, PH);
  const MASKS = {
    none: all0,
    circle: g => (g.beginPath(), g.arc(200, 138, 104, 0, 7), g.fill()),
    left(g) {
      const k = g.createLinearGradient(50, 0, 350, 0);
      k.addColorStop(0, "rgba(255,255,255,0)");
      k.addColorStop(1, "#fff");
      g.fillStyle = k;
      all0(g);
    },
    edge(g) {
      const c = document.createElement("canvas"),
        im = c.getContext("2d").createImageData((c.width = 100), (c.height = 75));
      for (let i = 0; i < 7500; i++) {
        const x = i % 100,
          y = (i / 100) | 0;
        im.data.set([255, 255, 255, 255 * step(0.02, 0.3, Math.min(x, 99 - x) / 100) * step(0.02, 0.36, Math.min(y, 74 - y) / 75)], i * 4);
      }
      c.getContext("2d").putImageData(im, 0, 0);
      g.drawImage(c, 0, 0, PW, PH);
    },
  };
  const okPic = n => PICS[n] || /^text:./.test(n) || (/^color:/.test(n) && (HUE[n.slice(6)] || /^#[0-9a-f]{6}$/i.test(n.slice(6)))),
    okMask = n => MASKS[n] || PICS[n] || /^text:./.test(n);
  /* 画布只在真要画的时候才建；同一张底图、同一种蒙版只画一次 */
  const sheet = () => {
    const c = document.createElement("canvas");
    c.width = PW * 2;
    c.height = PH * 2;
    c.g = c.getContext("2d");
    c.g.scale(2, 2);
    return c;
  };
  const shelf = new Map(),
    pots = new WeakMap(),
    once = (key, fn) => {
      if (!shelf.has(key)) {
        const c = sheet();
        c.g.fillStyle = "#fff";
        fn(c.g);
        shelf.set(key, c);
      }
      return shelf.get(key);
    },
    put = (g, c, how, a = 1) => {
      g.globalCompositeOperation = how || "source-over";
      g.globalAlpha = a;
      g.drawImage(c, 0, 0, PW, PH);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
    },
    picOf = n =>
      once("画" + n, g => {
        const q = new Pen(g, LE.themes.paper);
        if (PICS[n]) return PICS[n](q);
        if (n.startsWith("text:")) return q.text(n.slice(5), PW / 2, PH * 0.74, { s: Math.min(110, (PW - 30) / (wide(n.slice(5), 1) || 1)), wt: 900 });
        g.fillStyle = HUE[n.slice(6)] || n.slice(6);
        all0(g);
      }),
    /* 白的地方不透明，黑的地方是空的：正好就是“露多少” */
    maskOf = n =>
      once("蒙" + n, g => {
        if (MASKS[n]) return MASKS[n](g);
        put(g, picOf(n));
        g.globalCompositeOperation = "source-in";
        all0(g);
      }),
    /* 蒙版只起几成作用：没起作用的那几成当全白 */
    some = (n, k) => {
      const c = once("半", () => 0);
      c.g.clearRect(0, 0, PW, PH);
      c.g.fillStyle = `rgba(255,255,255,${1 - k})`;
      all0(c.g);
      put(c.g, maskOf(n), "lighter", k);
      return c;
    },
    /* 描边：把形状往一圈方向各挪一点，再把中间挖掉 */
    ringOf = n =>
      once("边" + n, g => {
        for (let i = 0; i < 24; i++) g.drawImage(picOf(n), 7 * Math.cos((i * Math.PI) / 12), 7 * Math.sin((i * Math.PI) / 12), PW, PH);
        g.globalCompositeOperation = "source-in";
        g.fillStyle = HUE.red;
        all0(g);
        put(g, picOf(n), "destination-out");
      }),
    checks = () =>
      once("格", g => {
        const th = LE.themes.paper; // 夜里纸也还是白纸：深色的字才看得见
        g.fillStyle = th.card;
        all0(g);
        g.fillStyle = th.soft.ink;
        for (let i = 0; i < 192; i++) if ((i + ((i / 16) | 0)) % 2) g.fillRect((i % 16) * 25, ((i / 16) | 0) * 25, 25, 25);
      });
  const SK = 0.38, // 纸往右上斜多少
    SQ = 0.47; // 压扁多少
  part("stack", {
    glow: true,
    z: 1,
    grow: 1.4,
    pace: { spread: 1.4, z: 1.6, mask: 1.4, erase: 1.4 },
    inline: { w: 1040, h: 560 },
    tall: { w: 860, h: 1120 }, // 竖屏：合起来的那张挪到底下去
    make(s) {
      const L = Object.entries(s.layers || {}).map(([k, v]) => Object.assign({ k }, typeof v === "string" ? { pic: v } : v)),
        props = { spread: 1 };
      L.forEach((l, i) => {
        l.pic = okPic(String(l.pic)) ? String(l.pic) : "color:gray";
        l.mask = l.mask && l.mask !== "none" && okMask(l.mask) ? l.mask : null;
        l.erase = l.erase && okMask(l.erase) ? l.erase : null;
        Object.assign(props, { [l.k + ".alpha"]: l.alpha ?? 1, [l.k + ".on"]: 1, [l.k + ".z"]: i, [l.k + ".fill"]: l.fill ?? 1 });
        if (l.mask) props[l.k + ".mask"] = 1;
        if (l.erase) props[l.k + ".erase"] = 0;
      });
      const P = Array.isArray(s.probe) ? s.probe : null;
      if (P) Object.assign(props, { probe: 1, px: clamp(+P[0] || 0), py: clamp(+P[1] || 0) });
      return { w: s.w || 1300, h: s.h || (s.t ? 660 : 610), fs: 24, L, P, props };
    },
    /* 谁在第几层。换次序是一件件发生的：把它抽出来，插到新的位置，别的让开 */
    ranks(o, t) {
      const L = o.g.L,
        N = L.length,
        ev = L.flatMap((l, i) => {
          const k = o.tr[l.k + ".z"].k;
          return (k[0].to === i ? [] : [{ i, a: -1e9, b: -1e9, to: k[0].to }]).concat(k.slice(1).map(s => ({ i, a: s.a, b: s.b, to: s.to })));
        }).sort((p, q) => p.a - q.a);
      let order = L.map((_, i) => i),
        R = order.map(i => ({ r: i, dx: 0 }));
      for (const e of ev) {
        if (e.a > t) break;
        const next = order.filter(i => i !== e.i);
        next.splice(clamp(Math.round(e.to), 0, N - 1), 0, e.i);
        if (next.join() === order.join()) continue;
        order = next;
        const u = sm((t - e.a) / (e.b - e.a || 1e-3));
        R = R.map((x, i) => ({ r: lerp(x.r, order.indexOf(i), u), dx: x.dx * (1 - u) + (i === e.i ? Math.sin(Math.PI * u) : 0) }));
      }
      return R;
    },
    state(o, t) {
      const R = this.ranks(o, t);
      return o.g.L.map((l, i) => {
        const v = n => (o.tr[l.k + "." + n] ? clamp(V(o, l.k + "." + n, t)) : 0),
          e = l.erase ? o.tr[l.k + ".erase"].k.filter(k => k.a <= t).map(k => (t >= k.b ? k.to : v("erase"))) : [0]; // 擦掉的回不来：只认到现在为止擦得最狠的那一次
        return { l, i, r: R[i].r, dx: R[i].dx, on: v("on"), alpha: v("alpha"), fill: v("fill"), m: v("mask"), e: clamp(Math.max(...e)) };
      });
    },
    /* 照着此刻的旋钮，把每张纸和合起来的样子画到画布上。旋钮没动就用上回画好的 */
    cook(o, S, pt) {
      if (!pots.has(o)) pots.set(o, { each: o.g.L.map(sheet), all: sheet(), one: null });
      const P = pots.get(o),
        f = x => x.toFixed(3);
      for (const s of S) {
        const c = P.each[s.i],
          key = [s.l.pic, s.l.stroke, f(s.fill), f(s.m), f(s.e)].join("|");
        if (c.key === key) continue;
        c.key = key;
        c.g.clearRect(0, 0, PW, PH);
        put(c.g, picOf(s.l.pic), null, s.fill);
        if (s.l.stroke) put(c.g, ringOf(s.l.pic));
        if (s.e > 0) put(c.g, some(s.l.erase, s.e), "destination-in");
        if (s.m > 0) put(c.g, some(s.l.mask, s.m), "destination-in");
      }
      const up = S.slice().sort((a, b) => a.r - b.r),
        key = up.map(s => [s.i, f(s.alpha * s.on), P.each[s.i].key].join()).join(";") + (pt ? pt.map(f) : "");
      if (P.all.key === key) return P;
      P.all.key = key;
      P.all.g.clearRect(0, 0, PW, PH);
      for (const s of up) put(P.all.g, P.each[s.i], null, s.alpha * s.on);
      if (!pt) return P;
      /* 那一点上每层贡献几成：从最上面往下，上面的占多少，剩下的才轮到下面 */
      P.see = [];
      const c = (P.one = P.one || Object.assign(document.createElement("canvas"), { width: 1, height: 1 })),
        g = c.getContext("2d", { willReadFrequently: true }),
        read = im => {
          g.clearRect(0, 0, 1, 1);
          g.drawImage(im, -Math.round(pt[0] * 0.998 * PW * 2), -Math.round(pt[1] * 0.998 * PH * 2));
          return g.getImageData(0, 0, 1, 1).data;
        };
      let left = 1;
      for (const s of up.reverse()) {
        const d = read(P.each[s.i]),
          a = (d[3] / 255) * s.alpha * s.on;
        P.see[s.i] = { w: left * a, c: `rgb(${d[0]},${d[1]},${d[2]})` };
        left *= 1 - a;
      }
      const d = read(P.all);
      P.mix = `rgba(${d[0]},${d[1]},${d[2]},${d[3] / 255})`;
      return P;
    },
    lay(o, t) {
      const g = o.g,
        N = g.L.length,
        up = g.h > g.w, // 竖着摆：上面是一层层的纸，底下是合起来的样子
        z = up ? g.w / 850 : Math.min(g.w / 1300, g.h / 560),
        y0 = -g.h / 2 + (o.spec.t ? 60 : 10),
        rw = up ? g.w * 0.6 : 404 * z,
        ry = g.h / 2 - rw * 0.375 - (g.P ? 80 : 10),
        H = (up ? ry - rw * 0.375 - 130 : g.h / 2 - 8) - y0,
        gap = lerp(7, Math.min(150 * z, (H - PH * SQ * z - 10) / Math.max(1, N - 1)), V(o, "spread", t)),
        row = Math.min((H - 40) / N, 84),
        mid = y0 + H / 2,
        S = this.state(o, t);
      for (const s of S) {
        const k = s.r - (N - 1) / 2;
        s.x = -g.w / 2 + 442 * z + s.dx * 70 * z;
        s.y = mid - k * gap;
        s.ly = mid - k * Math.max(gap, row); // 合拢的时候名字不能叠在一起，自己排开
      }
      if (up) return { S, z, up: y0 + H, xl: -g.w / 2 + 4, xm: -g.w / 2 + 774 * z, res: { x: 0, y: ry, w: rw, h: rw * 0.75 } };
      return { S, z, xl: -g.w / 2 + 4, xm: -g.w / 2 + 774 * z, res: { x: g.w / 2 - rw / 2 - 6, y: mid + (g.P ? -30 : 10), w: rw, h: rw * 0.75 } };
    },
    hears: s => [
      ...Object.entries(s.layers || {}).flatMap(([k, v]) => [[k, k], ...(v && v.mask && v.mask !== "none" ? [["蒙版", k + ".mask"]] : [])]),
      ...["合起来", "合成", "结果", "看到的"].map(w => [w, "结果"]),
    ],
    spots: o => ["结果", ...o.g.L.map(l => l.k)],
    lights: (o, p) => (p === "spread" ? null : undefined),
    box(o, key, t) {
      const L = this.lay(o, t);
      if (key === "结果") return L.res;
      const s = L.S.find(s => s.l.k === key.replace(/\.mask$/, ""));
      if (!s) return null;
      if (key !== s.l.k) return s.l.mask ? { x: L.xm, y: s.ly, w: 112 * L.z, h: 84 * L.z } : null;
      return { x: s.x, y: s.y, w: (PW + PH * SK) * L.z, h: PH * SQ * L.z };
    },
    draw(q, o, t, a) {
      const g = o.g,
        c = q.c,
        sp = V(o, "spread", t),
        { S, z, res, xl, xm, up } = this.lay(o, t),
        show = g.P ? clamp(V(o, "probe", t)) : 0,
        pt = show > 0 ? [clamp(V(o, "px", t)), clamp(V(o, "py", t))] : null,
        P = this.cook(o, S, pt),
        N = S.length,
        f = clamp(a * 2 - 1),
        at = (s, u, v) => [s.x + ((u - 0.5) * PW - (v - 0.5) * PH * SK) * z, s.y + (v - 0.5) * PH * SQ * z];
      kit.title(q, o, 0, -g.h / 2 + 24, t, a);
      const lay = (im, al) => {
        if (al <= 0.004) return;
        c.save();
        c.globalAlpha *= al;
        c.drawImage(im, -PW / 2, -PH / 2, PW, PH);
        c.restore();
      };
      const top = S.filter(s => s.l.mask).sort((x, y) => y.r - x.r)[0];
      for (const s of S.slice().sort((x, y) => x.r - y.r)) {
        const p = ease.io(clamp(a * 1.9 - (s.r / N) * 0.9)),
          name = s.l.k,
          h = LE.hot(o, t, name),
          drop = (1 - p) * -60;
        if (p <= 0) continue;
        c.save();
        c.transform(z, 0, -SK * z, SQ * z, s.x, s.y + drop);
        lay(checks(), 0.8 * p * clamp(sp * 1.5) * s.on);
        if (s.m > 0) lay(picOf(s.l.pic), 0.16 * p * sp * s.on * s.m); // 蒙版藏住的还在，留个淡影子；擦掉的就没有
        lay(P.each[s.i], p * s.alpha * s.on);
        c.restore();
        const C = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => at(s, u, v)).map(p => [p[0], p[1] + drop]),
          e = h.u > 0.4 ? h.c : s.on < 0.5 ? "mute" : "ink";
        q.line(Pen.poly(C, 6), { c: e, w: h.u > 0.4 ? 6 : 3.6, close: true, p, seed: s.i + 3, rough: 0.8, dash: s.on < 0.5 ? [9, 10] : null });
        /* 名字在左，细线牵到纸上；调过什么，写在名字底下 */
        const share = show > 0.5 && s.on > 0.5,
          more = s.on < 0.5 ? "关着" : [s.fill < 0.995 && `填充 ${kit.pct(s.fill)}`, s.alpha < 0.995 && `不透明 ${kit.pct(s.alpha)}`, share && `占 ${kit.pct(P.see[s.i].w)}`].filter(Boolean).slice(-2).join(" "),
          fs = fit(name, 30, 150 * z),
          ny = s.ly - (more ? 15 : 0),
          nx = xl + wide(name, fs) + 12,
          [ex, ey] = at(s, 0, 0.5);
        q.text(name, xl, ny, { s: fs, al: "left", wt: 800, c: e, p: f });
        if (more) q.text(more, xl, s.ly + 17, { s: 24, al: "left", wt: 600, c: share ? "key" : "mute", p: f, halo: 6 });
        if (ex - nx > 14) q.line([[nx, ny], [(nx + ex) / 2, (ny + ey) / 2], [ex - 6, ey]], { c: tone(h, "mute"), w: 2.4, p: f, rough: 0.3 });
        /* 蒙版自己也是一张黑白的画：白的露出来，黑的藏住，灰的露一半 */
        if (!s.l.mask) continue;
        const hm = LE.hot(o, t, name + ".mask"),
          [w, hh] = [100 * z, 75 * z],
          rx = at(s, 1, 0.5)[0] + 6,
          mc = hm.u > 0.4 ? hm.c : tone(h);
        q.line([[rx, s.y], [(rx + xm - w / 2) / 2, (s.y + s.ly) / 2], [xm - w / 2 - 6, s.ly]], { c: "mute", w: 2.4, p: f, rough: 0.3 });
        c.save();
        c.globalAlpha *= f * lerp(0.35, 1, s.on);
        c.fillStyle = "#1B1B1B";
        c.fillRect(xm - w / 2, s.ly - hh / 2, w, hh);
        c.drawImage(some(s.l.mask, s.m), xm - w / 2, s.ly - hh / 2, w, hh);
        c.restore();
        q.line(Pen.rect(xm, s.ly, w, hh, 4), { c: mc, w: hm.u > 0.4 ? 6 : 3.6, close: true, p, seed: s.i, rough: 0.6 });
        if (s === top) q.text("蒙版", xm, s.ly - hh / 2 - 22, { s: 26, c: mc === "ink" ? "mute" : mc, p: f });
      }
      /* 右边：从正上方看下去 */
      const h = LE.hot(o, t, "结果"),
        hc = tone(h),
        p = ease.io(clamp(a * 2.2 - 1.1)),
        x0 = res.x - res.w / 2;
      if (p > 0) {
        c.save();
        c.globalAlpha *= clamp(p * 1.5 - 0.5);
        for (const im of [checks(), P.all]) c.drawImage(im, x0, res.y - res.h / 2, res.w, res.h);
        c.restore();
        q.line(Pen.rect(res.x, res.y, res.w, res.h, 5), { w: h.u > 0.4 ? 7 : 5, c: hc, close: true, p, seed: 4, rough: 0.8 });
        q.text("从正上方看下去", res.x, res.y - res.h / 2 - 30, { s: 30, wt: 800, c: hc, p: f });
        const ax = xm + (top ? 62 : -60) * z,
          ay = res.y - res.h / 2 - 58;
        if (up != null) q.arrow([[res.x, up + 8], [res.x, (up + 8 + ay) / 2], [res.x, ay]], { p, w: 5, hs: 20 });
        else q.arrow([[ax, res.y], [(ax + x0) / 2, res.y], [x0 - 14, res.y]], { p, w: 5, hs: 20 });
      }
      if (!pt) return;
      /* 一根针竖着扎下去：扎到哪层，哪层就分到一点颜色 */
      const T = S.map(s => at(s, ...pt)),
        x = Math.min(...S.map((s, i) => T[i][0] - s.dx * 70 * z)),
        ys = T.map(k => k[1]),
        w = show * f,
        by = res.y + res.h / 2 + 46,
        bw = res.w - 160;
      q.line([[x, Math.min(...ys) - 58 * z], [x, (Math.min(...ys) + Math.max(...ys)) / 2], [x, Math.max(...ys) + 6]], { c: "key", w: 4.5, a: w, rough: 0 });
      S.forEach((s, i) => q.solid(Pen.oval(...T[i], 8), { fill: P.see[i].w > 0.02 ? P.see[i].c : "card", c: "key", w: 3.5, p: w, shade: 0 }));
      q.line(Pen.oval(res.x + (pt[0] - 0.5) * res.w, res.y + (pt[1] - 0.5) * res.h, 15), { c: "key", w: 5, close: true, p: w });
      q.text("这一点", x0, by, { s: 26, al: "left", c: "key", p: w });
      let bx = x0 + 96;
      for (const s of S.slice().sort((x, y) => y.r - x.r)) {
        const k = P.see[s.i].w * bw;
        if (k > 1) q.fill([[bx, by - 15], [bx + k, by - 15], [bx + k, by + 15], [bx, by + 15]], { c: P.see[s.i].c, a: w });
        bx += k;
      }
      q.line(Pen.rect(x0 + 96 + bw / 2, by, bw, 30, 4), { close: true, w: 3, p: w, rough: 0.5 });
      q.solid(Pen.rect(x0 + res.w - 24, by, 40, 40, 6), { fill: P.mix, w: 4, p: w, shade: 0 });
    },
    check(o, say, film) {
      const S = o.spec.layers;
      if (!S || typeof S !== "object" || Array.isArray(S) || Object.keys(S).length < 2) return say("error", '至少写两层，从下往上："layers": { "天空": { "pic": "sky" }, "人物": { "pic": "person", "mask": "circle" } }');
      const K = Object.keys(S);
      named(K, say, "图层");
      if (K.length > 5) say("warn", `叠了 ${K.length} 层，摊开也分不清：留三四层`);
      for (const [k, v] of Object.entries(S)) {
        const l = typeof v === "string" ? { pic: v } : v || {};
        if (!okPic(String(l.pic))) say("error", `“${k}”的 pic 写的是 ${l.pic}，没有这种画。有：${Object.keys(PICS).join(" ")}，还有 text:你好、color:red（${Object.keys(HUE).join(" ")} 或 #RRGGBB）`);
        for (const n of ["mask", "erase"]) if (l[n] && !okMask(l[n])) say("error", `“${k}”的 ${n} 写的是 ${l[n]}，没有这种。有：${Object.keys(MASKS).join(" ")}，也能用 person、text:夏天 的形状`);
        if (l.erase && driven(o, film, k + ".erase")) say("error", `“${k}”的橡皮擦别接旋钮：擦掉就回不来，来回拧会骗人。用动作 "图.${k}.erase 1"`);
        share(o, say, ["alpha", "fill", "mask", "erase"].map(n => k + "." + n));
        if (turns(o, k + ".z").some(z => z < 0 || z > K.length - 1)) say("warn", `“${k}”.z 是从下往上第几层，从 0 数到 ${K.length - 1}`);
      }
      share(o, say, ["spread", "px", "py"]);
      if (o.spec.probe && !(o.g.P && o.g.P.length === 2)) say("error", 'probe 要写画面上的一点，横竖都是 0 到 1："probe": [0.5, 0.4]');
    },
    tell(o, t) {
      const say = s => s.l.k + (s.on < 0.5 ? "（关着）" : "") + (s.alpha < 0.995 ? `（不透明度 ${kit.pct(s.alpha)}）` : "") + (s.l.mask ? `（蒙版 ${s.l.mask} 起 ${kit.pct(s.m)} 作用）` : "") + (s.e > 0 ? "（被擦掉一部分，回不来）" : "");
      return "图层从下到上：" + this.state(o, t).sort((a, b) => a.r - b.r).map(say).join("、");
    },
  });

  /* ═════ 四、sets：圈和圈 ═════
   * 剧本只写每个圈里有谁。圈套圈、叠一块还是分开，看谁和谁有共同的东西来定；东西一换圈，圈自己跟着挪。
   * 画出来却没有东西的那块，写个“空”：免得让人以为那里有 */
  const nest1 = (r, x, y, R) => [x - (R - r) * 0.6, y + (R - r) * 0.48, r],
    MAPS = [
      null,
      [[[0, 0, 1]]],
      [
        ...[0.62, 0.52, 0.74].map(d => [[-d, 0, 1], [d, 0, 1]]),
        ...[0.62, 0.5, 0.74].map(r => [nest1(r, 0, 0, 1), [0, 0, 1]]),
        [[-1.1, 0, 1], [1.1, 0, 1]],
        [[0, 0, 0.93], [0, 0, 1]],
      ],
      [
        ...[0.62, 0.54].map(d => [[-d, -0.42, 1], [d, -0.42, 1], [0, 0.55, 1]]),
        ...[1.25, 1.4].map(d => [[-d, 0, 1], [0, 0, 1], [d, 0, 1]]),
        [[-2.14, 0, 1], [0, 0, 1], [2.14, 0, 1]],
        [[-1.75, 0, 1], [-0.5, 0, 1], [1.62, 0, 1]],
        ...[[0.72, 0.42], [0.78, 0.52]].map(([b, a]) => {
          const B = nest1(b, 0, 0, 1);
          return [nest1(a, B[0], B[1], b), B, [0, 0, 1]];
        }),
        ...[0.44, 0.4].map(r => [[-0.48, 0.12, r], [0.48, 0.12, r], [0, 0, 1]]),
        ...[0.24, 0.3].map(d => [[-d, 0.12, 0.58], [d, 0.12, 0.58], [0, 0, 1]]),
        [nest1(0.62, -1.1, 0, 1), [-1.1, 0, 1], [1.1, 0, 1]],
        [[-1.02, 0.14, 0.54], [-0.66, 0, 1], [0.66, 0, 1]],
        [[-0.42, 0.16, 0.62], [-0.6, 0, 1], [0.64, 0, 1]],
        [[0, 0.06, 0.48], [-0.44, 0, 1], [0.44, 0, 1]],
      ],
    ],
    TURN = [null, [[0]], [[0, 1], [1, 0]], [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 1, 0], [1, 2, 0], [2, 0, 1]]],
    into = (c, x, y) => c.r - Math.sqrt(((x - c.x) / c.s) ** 2 + (y - c.y) ** 2), // 离圈边还有多远，在圈外是负的。s：圈画得多扁，横着写的字才放得下
    maskAt = (C, x, y) => C.reduce((m, c, i) => m | (into(c, x, y) > 0 ? 1 << i : 0), 0),
    /* 一个横条整个落在这一块里吗 */
    fits = (C, m, x, y, w, h, pad = 7) =>
      C.every((c, i) =>
        m & (1 << i)
          ? [-1, 1].every(a => [-1, 1].every(b => into(c, x + (a * w) / 2, y + (b * h) / 2) > pad))
          : into(c, clamp(c.x, x - w / 2, x + w / 2), clamp(c.y, y - h / 2, y + h / 2)) < -pad,
      ),
    solved = new Map();
  /* 谁在哪几个圈里 → 圈画在哪、东西站在哪。摆法一共就那么几种，挨个试，挑“该有东西的放得下、不该有的露得最少”那一种 */
  const solve = (g, who, prev) => {
    const key = JSON.stringify([g.names, g.items, who, g.w, g.h, g.count, prev && prev.key]);
    if (solved.has(key)) return solved.get(key);
    const n = g.names.length,
      [W, H, cy] = [g.w - 16, g.h - g.top - g.foot - 50, (g.top - g.foot) / 2],
      size = (k, f) => [wide(g.items[k], f) + 26, f * 1.55],
      num0 = Array(1 << n).fill(0),
      need = Array(1 << n).fill(0);
    who.forEach((m, k) => {
      const [w, h] = size(k, 30);
      num0[m]++;
      need[m] += (w + 16) * (h + 14) * 1.7;
    });
    const rows = (m, f, j) => {
      const cols = num0[m] > 6 ? 3 : num0[m] > 3 ? 2 : 1,
        w = Math.max(...who.map((x, k) => (x === m ? size(k, f)[0] : 0))) + 12,
        deep = Math.ceil(num0[m] / cols) + (g.count && m ? 0.7 : 0);
      return [((j % cols) - (cols - 1) / 2) * w, (Math.floor(j / cols) - (deep - 1) / 2) * (f * 1.55 + 10)];
    };
    const spare = num0[0] ? 2 * Math.max(...who.map((m, k) => (m ? 0 : size(k, 28)[0] + 20))) : 0; // 圈外头也有东西，两边让开
    const tries = [];
    MAPS[n].forEach((T, ti) =>
      TURN[n].forEach((turn, pi) => {
        const L = turn.map(i => T[i]),
          x0 = Math.min(...L.map(c => c[0] - c[2])),
          x1 = Math.max(...L.map(c => c[0] + c[2])),
          y0 = Math.min(...L.map(c => c[1] - c[2])),
          y1 = Math.max(...L.map(c => c[1] + c[2])),
          k = Math.min((W - spare) / (x1 - x0) / 1.15, H / (y1 - y0), 270),
          s = clamp((W - spare) / (x1 - x0) / k, 1.15, n > 2 ? 1.55 : 1.25),
          C = L.map(c => ({ x: (c[0] - (x0 + x1) / 2) * k * s, y: cy + (c[1] - (y0 + y1) / 2) * k, r: c[2] * k, s })),
          area = Array(1 << n).fill(0),
          st = 22;
        for (let x = -W / 2; x < W / 2; x += st) for (let y = cy - H / 2; y < cy + H / 2; y += st) area[maskAt(C, x, y)] += st * st;
        let cost = ti * 0.004 + pi * 0.001;
        for (let m = 1; m < 1 << n; m++) cost += num0[m] ? 2 * Math.max(0, 1 - area[m] / need[m]) + (area[m] ? 0 : 6) : (4 * area[m]) / (W * H);
        if (prev) cost += C.reduce((s, c, i) => s + Math.hypot(c.x - prev.C[i].x, c.y - prev.C[i].y), 0) / n / 1500;
        tries.push({ C, cost });
      }),
    );
    let best = null;
    for (const T of tries.sort((a, b) => a.cost - b.cost).slice(0, 5)) {
      const { C } = T,
        spots = Array.from({ length: 1 << n }, () => []),
        pole = [];
      for (let x = -W / 2 + 8; x < W / 2; x += 14)
        for (let y = cy - H / 2 - 8; y < cy + H / 2 + 8; y += 12) {
          const m = maskAt(C, x, y),
            d = Math.min(...C.map(c => Math.abs(into(c, x, y))), m ? 1e9 : W / 2 - Math.abs(x) + 40, m ? 1e9 : H / 2 - Math.abs(y - cy) + 40);
          spots[m].push([x, y]);
          if (!pole[m] || d > pole[m][2]) pole[m] = [x, y, d];
        }
      /* 圈的名字骑在自己的线上，躲开别的圈和别的名字 */
      const busy = [],
        hit = (b, w, h, gap) => busy.some(p => Math.abs(p[0] - b[0]) < (p[2] + w) / 2 + gap && Math.abs(p[1] - b[1]) < (p[3] + h) / 2 + gap);
      const lab = C.map((c, i) => {
        const w = wide(g.names[i], 32) + 20;
        let b = null;
        [-90, -115, -65, -140, -40, -155, -25, 90, 120, 60].forEach((d, j) => {
          const x = c.x + c.r * c.s * Math.cos((d * Math.PI) / 180),
            y = c.y + c.r * Math.sin((d * Math.PI) / 180);
          let s = j + (Math.abs(x) + w / 2 > g.w / 2 ? 30 : 0) + (hit([x, y], w, 40, 8) ? 50 : 0);
          C.forEach((o, k) => {
            if (k === i) return;
            const near = into(o, clamp(o.x, x - w / 2, x + w / 2), clamp(o.y, y - 20, y + 20)),
              far = Math.min(...[-1, 1].flatMap(a => [-1, 1].map(e => into(o, x + (a * w) / 2, y + e * 20))));
            if (near > -6 && far < 6) s += 20;
            else if (near > 0 && who.some(m => m & (1 << i) && !(m & (1 << k)))) s += 14; // 别骑到两个圈叠着的那块里去，那里要放东西
          });
          if (!b || s < b[4]) b = [x, y, w, 40, s];
        });
        busy.push(b);
        return b;
      });
      const held = busy.slice();
      let left = 1e9,
        fs,
        at,
        tags;
      for (const [f, ge] of [[30, " 个"], [27, " 个"], [24, " 个"], [27, ""], [24, ""]]) {
        busy.splice(0, busy.length, ...held);
        let miss = 0;
        const nth = num0.map(() => 0),
          /* 在这一块里，找离想要的地方最近、又不碰着谁的位置 */
          seat = (m, w, h, ox, oy, pad, gap) => {
            let b = null;
            for (const [x, y] of spots[m]) {
              const s = Math.hypot((x - ox) / 1.3, y - oy);
              if ((!b || s < b[2]) && fits(C, m, x, y, w, h, pad) && Math.abs(x) + w / 2 < g.w / 2 - 4 && !hit([x, y], w, h, gap)) b = [x, y, s];
            }
            if (b) busy.push([b[0], b[1], w, h]);
            return b;
          };
        const P = who.map((m, k) => {
          const [w, h] = size(k, f),
            p = pole[m] || [C[0].x, C[0].y],
            d = rows(m, f, nth[m]++), // 同一块里的排成整齐的一两列
            b = seat(m, w, h, p[0] + d[0], p[1] + d[1], 7, 9);
          if (!b) miss++;
          return b ? b.slice(0, 2) : [p[0] + d[0], p[1] + d[1]];
        });
        /* 空着的那几块，和“几个”写在哪 */
        const T = pole.map((p, m) => {
          if (!p || !m || (num0[m] && !g.count) || (!num0[m] && p[2] < 20)) return null;
          const b = seat(m, num0[m] && ge ? 58 : 34, 30, p[0], p[1] - (num0[m] ? rows(m, f, 0)[1] - 8 : 0), 4, 3);
          if (!b && num0[m]) miss += 0.1;
          return b && { x: b[0], y: b[1], t: num0[m] ? num0[m] + ge : "空", n: num0[m] };
        });
        if (miss < left) [left, fs, at, tags] = [miss, f, P, T];
        if (!miss) break;
      }
      const S = { key, who, C, at, fs, lab, tags, pole, num: num0, miss: left, cost: T.cost + left * 5 };
      if (!best || S.cost < best.cost - 0.02) best = S;
      if (!left) break;
    }
    solved.set(key, best);
    return best;
  };
  /* “会飞 & 鸟”“会飞 - 鸟”“非 鸟”：算出哪几块要涂。每一块用它在哪几个圈里来记 */
  const choose = (src, names) => {
    const OP = { "&": "&", "＆": "&", "∩": "&", 且: "&", "|": "|", "｜": "|", "∪": "|", 或: "|", "-": "-", "－": "-", "!": "!", "！": "!", 非: "!", "(": "(", "（": "(", ")": ")", "）": ")" },
      long = names.map((n, i) => [n, i]).sort((a, b) => b[0].length - a[0].length),
      L = [];
    let s = String(src || "").trim();
    if (!s || s === "无") return null; // 无 = 不涂
    while (s) {
      const nm = long.find(([n]) => s.startsWith(n));
      if (nm) L.push(nm[1]);
      else if (OP[s[0]]) L.push(OP[s[0]]);
      else return { bad: s.split(/[\s&|!()（）]/)[0] || s[0] };
      s = s.slice(nm ? nm[0].length : 1).trim();
    }
    let i = 0;
    const one = () => {
        const x = L[i++];
        if (x === "!") {
          const a = one();
          return m => !a(m);
        }
        if (x === "(") {
          const a = or();
          if (L[i++] !== ")") throw 0;
          return a;
        }
        if (typeof x !== "number") throw 0;
        return m => !!(m & (1 << x));
      },
      and = () => {
        let a = one();
        while (L[i] === "&" || L[i] === "-") {
          const minus = L[i++] === "-",
            b = one(),
            c = a;
          a = m => c(m) && b(m) !== minus;
        }
        return a;
      },
      or = () => {
        let a = and();
        while (L[i] === "|") {
          i++;
          const b = and(),
            c = a;
          a = m => c(m) || b(m);
        }
        return a;
      };
    try {
      const f = or();
      if (i < L.length) throw 0;
      const word = { "&": "且", "|": "或", "-": "去掉", "!": "非", "(": "（", ")": "）" };
      return { on: [...Array(1 << names.length).keys()].filter(f), say: L.map(x => (typeof x === "number" ? names[x] : word[x])).join(" ").replace(/ ?（ ?| ）/g, x => x.trim()) };
    } catch (e) {
      return { bad: String(src) };
    }
  };
  const OUT = "外面",
    bitsOf = (v, names) => {
      const L = String(v).split(/[+、,，]/).map(x => x.trim()).filter(x => x && x !== OUT && x !== "无");
      return { m: L.reduce((m, x) => m | (names.includes(x) ? 1 << names.indexOf(x) : 0), 0), bad: L.find(x => !names.includes(x)) };
    };
  part("sets", {
    glow: true,
    z: 1,
    grow: 1.2,
    pace: { pick: 1.1 },
    inline: { w: 700, h: 500 },
    make(s) {
      const src = s.sets && typeof s.sets === "object" ? s.sets : {},
        names = Object.keys(src).slice(0, 3),
        lists = names.map(n => [].concat(src[n] || []).map(String)),
        items = [...new Set(lists.flat().concat([].concat(s.out || []).map(String)))],
        props = { pick: s.pick || "" };
      if (!names.length) names.push("还没写圈");
      for (const n of names) props[n + ".on"] = 1;
      for (const x of items) props[x] = names.filter((_, i) => (lists[i] || []).includes(x)).join("+") || OUT;
      return { w: s.w || 1160, h: s.h || 640, fs: 24, names, items, count: !!s.count, top: s.t ? 60 : 8, foot: 62, read: (() => {
        const R = (Array.isArray(s.read) ? s.read : names.length === 2 ? names : []).map(x => names.indexOf(x));
        return R.length === 2 && R.every(i => i >= 0) ? R : null;
      })(), props };
    },
    prepare(o) {
      const g = o.g,
        K = g.items.map(x => o.tr[x].k),
        who = K.map(k => bitsOf(k[0].to, g.names).m),
        S0 = solve(g, who.slice(), null),
        all = K.flatMap((k, i) => k.slice(1).map(s => ({ i, a: s.a, b: s.b, m: bitsOf(s.to, g.names).m }))).sort((p, q) => p.a - q.a),
        ev = [];
      let S = S0;
      all.forEach((e, j) => {
        const same = ev.length && e.a - ev[ev.length - 1].a < 0.02 ? ev[ev.length - 1] : null;
        if (who[e.i] === e.m && !same) return;
        who[e.i] = e.m;
        const last = same || { a: e.a, b: e.b, was: S };
        S = last.S = solve(g, who.slice(), last.was);
        last.b = Math.max(last.b, e.b);
        if (!same) ev.push(last);
      });
      return { S0, ev };
    },
    now(o, t) {
      const M = o.sim || (o.pre = o.pre || { S0: solve(o.g, o.g.items.map(x => bitsOf(o.tr[x].k[0].to, o.g.names).m), null), ev: [] });
      let { C, at, lab } = M.S0,
        fs = M.S0.fs,
        S = M.S0,
        was = S,
        u = 1;
      const mix = (a, b, u) => a.map((p, i) => (Array.isArray(p) ? [lerp(p[0], b[i][0], u), lerp(p[1], b[i][1], u), b[i][2]] : { x: lerp(p.x, b[i].x, u), y: lerp(p.y, b[i].y, u), r: lerp(p.r, b[i].r, u), s: lerp(p.s, b[i].s, u) }));
      for (const e of M.ev) {
        if (e.a > t) break;
        u = sm((t - e.a) / (e.b - e.a || 1e-3));
        was = S;
        C = mix(C, e.S.C, u);
        lab = mix(lab, e.S.lab, u);
        at = mix(at, e.S.at, u).map((p, i) => (was.who[i] === e.S.who[i] ? p : [p[0], p[1] - Math.sin(Math.PI * u) * 34]));
        fs = lerp(fs, e.S.fs, u);
        S = e.S;
      }
      return { C, at, lab, fs, S, was, u };
    },
    hears: s => {
      const g = LE.parts.sets.make(s),
        [a, b] = g.names;
      return g.names.concat(g.items).map(x => [x, x]).concat(g.names.length === 2 ? [["交集", `${a}&${b}`], ["重叠", `${a}&${b}`], ["并集", `${a}|${b}`]] : []);
    },
    spots: o => o.g.names.concat(o.g.items),
    lights: (o, p) => (p === "pick" ? null : undefined),
    box(o, key, t) {
      const g = o.g,
        i = g.names.indexOf(key),
        j = g.items.indexOf(key),
        N = this.now(o, t);
      if (i >= 0) return { x: N.C[i].x, y: N.C[i].y, w: N.C[i].r * 2 * N.C[i].s, h: N.C[i].r * 2 };
      if (j >= 0) return { x: N.at[j][0], y: N.at[j][1], w: wide(key, N.fs) + 26, h: N.fs * 1.55 };
      const K = /[&|!（(\-且或非]/.test(key) && choose(key, g.names);
      if (!K || K.bad) return null;
      const P = K.on.filter(m => m && N.S.pole[m] && N.S.pole[m][2] > 8).map(m => ({ x: N.S.pole[m][0], y: N.S.pole[m][1], w: 150, h: 120 }));
      return P.length ? LE.union(P) : { x: 0, y: 0, w: g.w, h: g.h };
    },
    /* 涂一块：在这几个圈里、又不在那几个圈里。k 从 0 到 1 是从左往右涂过去；out 是从左往右擦掉 */
    paint(q, g, C, m, col, al, k = 1, out = false) {
      const c = q.c,
        big = [-g.w / 2 + 4, -g.h / 2 + g.top - 2, g.w - 8, g.h - g.top - g.foot + 4],
        ins = C.filter((_, i) => m & (1 << i)),
        x0 = ins.length ? Math.max(...ins.map(c => c.x - c.r * c.s)) : big[0],
        x1 = ins.length ? Math.min(...ins.map(c => c.x + c.r * c.s)) : big[0] + big[2],
        x = lerp(x0, x1, k);
      if (al <= 0 || x1 <= x0) return;
      c.save();
      C.forEach((e, i) => {
        c.beginPath();
        if (!(m & (1 << i))) c.rect(...big);
        c.ellipse(e.x, e.y, Math.max(0, e.r * e.s), Math.max(0, e.r), 0, 0, Math.PI * 2);
        c.clip("evenodd");
      });
      c.globalAlpha *= al;
      c.fillStyle = col;
      out ? c.fillRect(x, big[1], x1 - x, big[3]) : c.fillRect(x0, big[1], x - x0, big[3]);
      c.restore();
    },
    /* 两个圈是什么关系，用一句话说死；推不过去的，把反例点出来 */
    rule(g, S) {
      const R = g.read;
      if (!R) return "";
      const [a, b] = R,
        [A, B] = [1 << a, 1 << b],
        has = f => S.who.findIndex(f),
        both = has(m => m & A && m & B),
        [oa, ob] = [has(m => m & A && !(m & B)), has(m => m & B && !(m & A))],
        [x, y] = [`“${g.names[a]}”`, `“${g.names[b]}”`],
        sub = (x, y, i) => `在${x}里，就一定在${y}里；反过来不一定，${g.items[i]}就是反例`;
      if (both < 0) return oa < 0 || ob < 0 ? "" : `在${x}里，就一定不在${y}里`;
      if (oa < 0 && ob < 0) return "两个圈一模一样：在一个里，就一定在另一个里";
      if (oa < 0) return sub(x, y, ob);
      if (ob < 0) return sub(y, x, oa);
      return `谁也推不出谁：${g.items[oa]}只在${x}里，${g.items[ob]}只在${y}里`;
    },
    draw(q, o, t, a) {
      const g = o.g,
        { C, at, lab, fs, S, was, u } = this.now(o, t),
        n = C.length,
        on = g.names.map(k => V(o, k + ".on", t)),
        pk = o.tr.pick.mix(t),
        pu = sm(pk.u),
        [K0, K1] = [choose(pk.from, g.names), choose(pk.to, g.names)].map(k => (k && !k.bad ? k : null)),
        picked = m => Math.max(K0 && K0.on.includes(m) ? 1 - pu : 0, K1 && K1.on.includes(m) ? pu : 0, K0 && K1 && K0.on.includes(m) && K1.on.includes(m) ? 1 : 0),
        any = Math.max(K0 ? 1 - pu : 0, K1 ? pu : 0),
        f = clamp(a * 2.4 - 1.2),
        wash = q.col("key"),
        uni = Math.max(S.num[0] ? 0.7 : 0, picked(0));
      kit.title(q, o, 0, -g.h / 2 + 24, t, a);
      if (uni > 0) q.line(Pen.rect(0, (g.top - g.foot) / 2, g.w - 6, g.h - g.top - g.foot + 6, 5), { c: "mute", w: 3, close: true, p: ease.io(a), a: uni, seed: 4 });
      C.forEach((c, i) => {
        const h = LE.hot(o, t, g.names[i]),
          pts = Pen.oval(c.x, c.y, c.r * c.s, c.r),
          p = ease.io(clamp(a * 1.7 - i * 0.2));
        q.fill(pts, { c: "card", a: clamp(p * 2 - 1) * on[i] * 0.55 });
        q.fill(pts, { c: q.col("ink", "soft"), a: clamp(p * 2 - 1) * on[i] * 0.45 });
        if (h.u > 0) q.fill(pts, { c: q.col(h.c, "soft"), a: h.u * on[i] * 0.8 * (1 - any) });
      });
      for (let m = 0; m < 1 << n; m++) {
        const [x, y] = [K0 && K0.on.includes(m), K1 && K1.on.includes(m)];
        if (x && y) this.paint(q, g, C, m, wash, 0.42 * f);
        else if (y) this.paint(q, g, C, m, wash, 0.42 * f, pu);
        else if (x && pu < 1) this.paint(q, g, C, m, wash, 0.42 * f, pu, true);
      }
      for (const [k, L] of o.lamps || []) {
        const v = L.lit.at(t),
          K = v > 0 && !g.names.includes(k) && !g.items.includes(k) && choose(k, g.names);
        if (K && K.on) for (const m of K.on) if (m) this.paint(q, g, C, m, q.col(L.hue.at(t)), 0.4 * v * f);
      }
      C.forEach((c, i) => {
        const h = LE.hot(o, t, g.names[i]);
        q.line(Pen.oval(c.x, c.y, c.r * c.s, c.r), { c: tone(h), w: h.u > 0.4 ? 6.5 : 5, close: true, p: ease.io(clamp(a * 1.7 - i * 0.2)), seed: i + 2, a: on[i], rough: 0.9 });
      });
      for (const [M, al] of u < 1 ? [[was, 1 - 2 * u], [S, 2 * u - 1]] : [[S, 1]])
        for (const k of M.tags) if (k && al > 0) q.text(k.t, k.x, k.y, { s: 24, wt: k.n ? 800 : 600, c: "mute", a: al * f });
      g.items.forEach((x, i) => {
        const [X, Y] = at[i],
          h = LE.hot(o, t, x),
          v = lerp(picked(was.who[i]), picked(S.who[i]), u),
          c = h.u > 0.4 ? h.c : v > 0.5 ? "key" : null,
          al = lerp(1, 0.45, any * (1 - v) * (1 - h.u)),
          p = clamp(a * 2.6 - 1.1 - (i / g.items.length) * 0.5),
          r = Pen.rect(X, Y, wide(x, fs) + 26, fs * 1.55, 11);
        if (p <= 0) return;
        q.fill(r, { c: "card", a: p * al });
        if (c) q.fill(r, { c: q.col(c, "soft"), a: Math.max(h.u, v) * p });
        q.line(r, { c: c || "mute", w: c ? 4.5 : 2.6, close: true, p, seed: i + 5, a: al });
        q.text(x, X, Y, { s: fs, wt: 650, c: c || "ink", p, a: al });
      });
      lab.forEach((b, i) => {
        const h = LE.hot(o, t, g.names[i]),
          w = wide(g.names[i], 32) + 20;
        q.fill(Pen.rect(b[0], b[1], w, 40, 8), { c: q.th.bg0, a: f * on[i] });
        q.text(g.names[i], b[0], b[1], { s: 32, wt: 850, c: tone(h), p: f, a: on[i] });
      });
      /* 最下面一句：挑了一块，就数这块有几个；没挑，就说两个圈是什么关系 */
      const line = (K, M) => {
          if (!K) return this.rule(g, M);
          const L = g.items.filter((_, i) => K.on.includes(M.who[i]));
          return `${K.say}：${g.items.length} 个里有 ${L.length} 个`;
        },
        put = (s, al, c) => s && al > 0 && q.text(s, 0, g.h / 2 - 28, { s: fit(s, 30, g.w - 20, 24), wt: 750, c, a: al * f, max: g.w - 10, lh: 1.15 }),
        [s0, s1] = [line(K0, u < 1 ? was : S), line(K1, S)], // 没东西在动时 was 是上一次的老位置，不能拿来数
        both = Math.min(pk.u < 1 ? pu : 1, u);
      if (s0 === s1 || both >= 1) put(s1, 1, K1 ? "key" : "ink");
      else both < 0.5 ? put(s0, 1 - 2 * both, K0 ? "key" : "ink") : put(s1, 2 * both - 1, K1 ? "key" : "ink");
    },
    check(o, say) {
      const g = o.g,
        src = o.spec.sets,
        N = src && typeof src === "object" && !Array.isArray(src) ? Object.keys(src) : [];
      if (!N.length) return say("error", '没写有哪几个圈：写成 "sets": { "会飞": ["麻雀", "蝙蝠"], "鸟": ["麻雀", "企鹅"] }');
      if (N.length > 3) say("error", `写了 ${N.length} 个圈，最多画三个：再多就看不出谁和谁有重叠`);
      for (const n of N) if (!Array.isArray(src[n])) say("error", `“${n}”后面要写它里面有谁："${n}": ["麻雀", "老鹰"]`);
      named(N, say, "圈");
      named(g.items.concat(g.names), say, "东西或圈", /[\s.]/);
      for (const x of g.items)
        for (const v of turns(o, x)) {
          const b = bitsOf(v, g.names).bad;
          if (b != null) say("error", `“${x}”要去“${b}”，可没有这个圈：写 图.${x} ${g.names.slice(0, 2).join("+")}，或者 图.${x} ${OUT}`);
        }
      for (const v of turns(o, "pick")) {
        const K = choose(v, g.names);
        if (K && K.bad) say("error", `pick 写的“${v}”看不懂${g.names.includes(K.bad) || K.bad === v ? "" : `，“${K.bad}”不是圈的名字`}：用圈的名字加 & | - ! ( )，像 ${g.names.slice(0, 2).join(" & ")}`);
      }
      if (o.spec.read && !g.read) say("error", `read 要写两个圈的名字：["${g.names.slice(0, 2).join('", "')}"]`);
      if ([o.sim.S0, ...o.sim.ev.map(e => e.S)].some(S => S.miss >= 1)) say("warn", "东西太多或者名字太长，有一块放不下、叠在一起了：每块留一两个有代表的，名字写短");
    },
    reads(o, t) {
      const g = o.g,
        { S } = this.now(o, t),
        K = choose(o.tr.pick.at(t), g.names);
      return Object.assign({ 涂了几个: K && K.on ? g.items.filter((_, j) => K.on.includes(S.who[j])).length : 0 }, Object.fromEntries(g.names.map((k, i) => [k + ".几个", g.items.filter((_, j) => S.who[j] & (1 << i)).length])));
    },
    tell(o, t) {
      const g = o.g,
        { S } = this.now(o, t),
        K = choose(o.tr.pick.at(t), g.names);
      return g.names.map((k, i) => `“${k}”里有 ${g.items.filter((_, j) => S.who[j] & (1 << i)).join("、") || "空的"}`).join("；") + (K && K.on ? `。涂上的是 ${K.say}：${g.items.filter((_, j) => K.on.includes(S.who[j])).join("、") || "一个都没有"}` : "");
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
