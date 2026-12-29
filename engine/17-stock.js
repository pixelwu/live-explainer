/* Live Explainer v2 · 17 存量：边进边漏的桶
 * 用户数、库存、欠的债、体重、名气，都是一桶水：每个月进来一些，走掉一些，剩下的攒着。
 * 左边是桶，右边是按时间走的线，两边用同一把刻度，水面多高，线就画到多高。
 * 看懂它要两样东西一起动：水越多，按比例漏的也越多，漏到和进来的一样多，水面就停了。所以漏掉多少，写的是现在的真数。
 *
 *   进、出写成数，是每一格时间固定这么多；写成 "10%"，是按桶里现有的算
 *   旋钮  now 走到第几格时间 · 新来的 / 走掉的 每格多少（百分比写 5%） · balance.on 停住的那条线 · ahead.on 照这样下去的虚线
 *   已经走过的那段不会因为后来改了数就变，改了只影响往后；所以水面不会跳，要一格格追上去 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, Pen, part, kit } = LE;
  const V = (o, n, t) => o.tr[n].at(t);
  const HZ = 30;

  const flows = (src, dir) =>
    Object.entries(src && typeof src === "object" && !Array.isArray(src) ? src : {}).map(([k, v]) => {
      const s = String(v).trim(),
        pct = /%$/.test(s),
        n = parseFloat(s);
      return { k, dir, pct, n: isFinite(n) ? (pct ? n / 100 : n) : 0, bad: !isFinite(n) || n < 0 };
    });

  /* 此刻这几股各是多少：固定的一堆，按比例的一堆 */
  const rates = (o, t) => {
    const r = { cin: 0, pin: 0, cout: 0, pout: 0 };
    for (const f of o.g.fs_) r[(f.pct ? "p" : "c") + f.dir] += Math.max(0, V(o, f.k, t)) * V(o, f.k + ".on", t);
    return r;
  };
  /* 攒水用的数：改到多少，马上就按多少算。画面上的数字是慢慢滚过去的，要是跟着滚到一半的数来攒，结果就和手算对不上 */
  const goal = (o, t) => {
    const r = { cin: 0, pin: 0, cout: 0, pout: 0 };
    for (const f of o.g.fs_) {
      const now = n => (o.tr[n].fed ? o.tr[n].at(t) : o.tr[n].seg(t).to);
      r[(f.pct ? "p" : "c") + f.dir] += Math.max(0, now(f.k)) * now(f.k + ".on");
    }
    return r;
  };
  const net = (r, base) => r.cin + r.pin * base - r.cout - r.pout * base;
  /* 进和出一样多的那个水位。stable：偏了会自己回来；不 stable：偏一点就越偏越远 */
  const balance = r => {
    const c = r.cin - r.cout,
      p = r.pout - r.pin;
    if (Math.abs(p) < 1e-9) return null;
    const v = c / p;
    return v > 0 && isFinite(v) ? { v, stable: p > 0 } : null;
  };
  /* 从 a 走到 b。一格时间里按这一格开头有多少来算，跟人手算“上个月剩多少”是一回事 */
  const walk = (s, b, r) => {
    while (s.at < b - 1e-9) {
      const k = Math.floor(s.at + 1e-9);
      if (s.at - k < 1e-9) s.base = s.v;
      const e = Math.min(b, k + 1);
      s.v = Math.max(0, s.v + net(r, s.base) * (e - s.at));
      s.at = e;
      s.pts.push([e, s.v]);
    }
  };
  const readAt = (pts, x) => {
    let i = pts.length - 1;
    while (i > 0 && pts[i][0] > x) i--;
    const p = pts[i],
      q = pts[i + 1];
    return q && q[0] > p[0] ? lerp(p[1], q[1], clamp((x - p[0]) / (q[0] - p[0]))) : p[1];
  };
  const nice = v => {
    const m = Math.pow(10, Math.floor(Math.log10(v || 1)));
    return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(x => x * m).find(x => x >= v) || v;
  };
  const amount = (o, v) => kit.num(v, v < 10 ? 1 : 0) + (o.spec.unit ? " " + o.spec.unit : "");

  part("stock", {
    glow: true,
    z: 1,
    grow: 1.4,
    inline: { w: 860, h: 600 },
    make(s) {
      const ins = flows(s.in, "in"),
        outs = flows(s.out, "out"),
        w = s.w || 1280,
        h = s.h || 740,
        small = w < 1000,
        head = s.t ? 56 : 14,
        up = ins.length ? 150 : 30,
        dn = outs.length ? 150 : 96,
        y1 = -h / 2 + head + up,
        y0 = h / 2 - dn,
        n = Math.max(ins.length, outs.length, 1),
        tw = Math.max(small ? 240 : 340, n * 176),
        x = -w / 2 + tw / 2 + 24,
        col = L => L.forEach((f, i) => (f.x = x + (i - (L.length - 1) / 2) * (tw / Math.max(L.length, 1.4))));
      col(ins);
      col(outs);
      const props = { now: 0, "balance.on": 1, "ahead.on": 1, t: s.t || "" };
      for (const f of [...ins, ...outs]) Object.assign(props, { [f.k]: f.n, [f.k + ".on"]: 1 }); // 藏起来的那一股，既不画也不算
      return {
        w,
        h,
        fs: 24,
        ins,
        outs,
        fs_: [...ins, ...outs],
        x,
        tw,
        y0,
        y1,
        X0: x + tw / 2 + 118,
        X1: w / 2 - 40,
        span: Math.max(1, +s.for || 12),
        start: Math.max(0, +s.start || 0),
        keep: ["in", "out", "start", "for", "max", "unit", "per"],
        alias: { 水位: "level", 平衡: "balance", 停住: "balance" },
        props,
      };
    },
    prepare(o, film) {
      const n = Math.ceil(film.total * HZ) + 2,
        L = new Float64Array(n),
        R = new Int32Array(n),
        runs = [],
        fresh = pts => (runs.push(pts), pts);
      let s = { at: 0, v: o.g.start, base: o.g.start, pts: fresh([[0, o.g.start]]) },
        back = false,
        peak = o.g.start,
        most = 0;
      const see = r => {
        const b = balance(r);
        if (b && b.v < o.g.start * 6 + 40 * (r.cin + r.cout + 1)) peak = Math.max(peak, b.v);
      };
      walk(s, V(o, "now", 0), goal(o, 0));
      for (let i = 0; i < n; i++) {
        const t = i / HZ,
          now = V(o, "now", t),
          r = rates(o, t);
        if (now < s.at - 1e-9) {
          s.at = now;
          s.v = readAt(s.pts, now);
          back = true;
        } else if (now > s.at + 1e-9) {
          if (back) {
            /* 倒回去重走：前面走过的留着，后面的另起一条 */
            const pts = s.pts.filter(p => p[0] < s.at).concat([[s.at, s.v]]);
            s.base = readAt(pts, Math.floor(s.at + 1e-9));
            s.pts = fresh(pts);
            back = false;
          }
          walk(s, now, goal(o, t));
        }
        L[i] = s.v;
        R[i] = runs.length - 1;
        if (s.v > peak) peak = s.v;
        if (i % 6 === 0) see(r);
        most = Math.max(most, r.cin + r.pin * s.v, r.cout + r.pout * s.v);
      }
      /* 刻度只定一次：看的人自己拧的时候，尺子不能跟着变，不然水面怎么拧都差不多高 */
      if (!o.top) {
        const f = { at: 0, v: o.g.start, base: o.g.start, pts: [] };
        walk(f, Math.min(400, o.g.span), goal(o, 0));
        const far = Math.max(peak, ...f.pts.map(p => p[1]).filter(v => v < peak * 8 + 1e-9 || peak === 0));
        o.top = +o.spec.max || nice(far * 1.12) || 1;
        o.most = most || 1;
      }
      const at = t => clamp(Math.round(t * HZ), 0, n - 1);
      return {
        peak,
        level: t => {
          const u = clamp(t * HZ, 0, n - 1.001),
            i = u | 0;
          return R[i] === R[i + 1] || Math.abs(L[i] - L[i + 1]) < o.top * 0.2 ? lerp(L[i], L[i + 1], u - i) : L[i];
        },
        pts: t => runs[R[at(t)]],
      };
    },
    /* 这一股此刻真的流了多少 */
    flow(o, f, t) {
      return Math.max(0, V(o, f.k, t)) * V(o, f.k + ".on", t) * (f.pct ? o.sim.level(t) : 1);
    },
    reads(o, t) {
      const r = rates(o, t),
        v = o.sim.level(t),
        b = balance(r);
      return { 水位: v, 平衡: b ? b.v : NaN, 进: r.cin + r.pin * v, 出: r.cout + r.pout * v, 净: net(r, v) };
    },
    hears: s => [...flows(s.in), ...flows(s.out)].map(f => [f.k, f.k]).concat([["水位", "level"], ["水面", "level"], ["停住", "balance"], ["停在", "balance"]]),
    lights: (o, p) => (p === "now" ? null : p.replace(/\.on$/, "")),
    spots: o => [...o.g.fs_.map(f => f.k), "水位", "平衡"],
    Y: (o, v) => lerp(o.g.y0 - 5, o.g.y1 + 16, v / (o.top || 1)),
    box(o, key, t) {
      const g = o.g,
        f = g.fs_.find(f => f.k === key);
      if (f) return f.dir === "in" ? { x: f.x, y: g.y1 - 84, w: 170, h: 116 } : { x: f.x, y: g.y0 + 96, w: 170, h: 96 };
      if (key === "level") {
        const y = o.top ? this.Y(o, Math.min(o.top, o.sim.level(t))) : g.y1;
        return { x: g.x, y: (y + g.y0) / 2, w: g.tw, h: Math.max(40, g.y0 - y) };
      }
      if (key === "balance") {
        const b = o.sim && balance(rates(o, t));
        return b && b.v <= o.top ? { x: (g.x - g.tw / 2 + g.X1) / 2, y: this.Y(o, b.v) - 14, w: g.X1 - g.x + g.tw / 2, h: 56 } : null;
      }
      return key === "ahead" ? { x: (g.X0 + g.X1) / 2, y: (g.y0 + g.y1) / 2, w: g.X1 - g.X0, h: g.y0 - g.y1 } : null;
    },
    /* 从水位连出去的线，从右边那条线的尽头走 */
    plug: (o, key) => (key === "level" ? { x: o.g.X1 + 22, y: (o.g.y0 + o.g.y1) / 2, w: 0, h: 0 } : null),
    draw(q, o, t, a) {
      const g = o.g,
        c = q.c,
        p = ease.io(clamp(a * 1.4)),
        late = clamp(a * 2 - 1),
        now = V(o, "now", t),
        lev = o.sim.level(t),
        Y = v => this.Y(o, clamp(v, 0, o.top * 1.02)),
        [l, r] = [g.x - g.tw / 2, g.x + g.tw / 2],
        surf = lerp(g.y0 - 5, Y(lev), clamp(a * 1.6 - 0.6)),
        per = o.spec.per || "格";
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
      const wide = f => 5 + 24 * Math.sqrt(clamp(this.flow(o, f, t) / o.most));
      const stream = (x, y, z, w, lit) => {
        /* 时间在走，水才在动；时间停着，水柱也停着 */
        const L = [],
          R = [];
        for (let i = 0; i <= 8; i++) {
          const u = i / 8,
            b = w / 2 + Math.sin(now * 9 + i * 1.7 + x) * 1.1;
          L.push([x - b * (1 - 0.15 * u), lerp(y, z, u)]);
          R.push([x + b * (1 - 0.15 * u), lerp(y, z, u)]);
        }
        q.fill(L.concat(R.reverse()), { c: lit > 0.5 ? "key" : "flow", a: 0.85 * late });
      };
      const word = (f, y) => {
        const h = LE.hot(o, t, f.k),
          v = V(o, f.k, t),
          rate = `每${per} ${f.pct ? kit.num(v * 100, 1) + "%" : amount(o, v)}`;
        kit.swash(q, f.x, y, LE.measure(f.k, 30) + 24, 42, h);
        q.text(f.k, f.x, y, { s: 30, wt: 800, c: h.u > 0.5 ? h.c : "ink", p: late, halo: 6 });
        q.text(rate, f.x, y + 34, { s: 25, wt: 600, a: late, halo: 6 });
        if (f.pct) q.text("现在 " + amount(o, this.flow(o, f, t)), f.x, y + 66, { s: 25, wt: 800, c: "flow", a: late, halo: 6 });
        return h.u;
      };
      /* 水 */
      q.fill([[l, g.y1], [l, g.y0], [r, g.y0], [r, g.y1]], { c: "card", a: p * 0.9 });
      if (g.y0 - 5 - surf > 0.5) {
        const top = [];
        for (let i = 0; i <= 20; i++) top.push([lerp(l + 5, r - 5, i / 20), surf + 2.2 * Math.sin(i * 0.9 + now * 5)]);
        q.fill(top.concat([[r - 5, g.y0 - 4], [l + 5, g.y0 - 4]]), { c: "flow", a: 0.62 });
      }
      /* 龙头和进来的水 */
      const seen = (f, draw) => {
        const on = V(o, f.k + ".on", t);
        if (on <= 0.01) return;
        c.save();
        c.globalAlpha *= on;
        draw();
        c.restore();
      };
      for (const f of g.ins) seen(f, () => {
        const pct = f.pct ? 32 : 0,
          lit = word(f, g.y1 - 130 - pct * 0.6),
          y = g.y1 - 46;
        if (this.flow(o, f, t) > 0) stream(f.x, y + 12, surf, wide(f), lit);
        q.solid(Pen.rect(f.x, y, 54, 30, 9), { fill: q.col("flow", "soft"), p, w: 5, shade: 3, seed: 4 });
      });
      /* 口子和漏出去的水 */
      for (const f of g.outs) seen(f, () => {
        const lit = word(f, g.y0 + 66);
        if (this.flow(o, f, t) > 0 && lev > 0) stream(f.x, g.y0 - 2, g.y0 + 42, wide(f), lit);
      });
      /* 桶：漏的地方断开 */
      const line = pts => q.line(pts, { w: 9, p, rough: 0.7, seed: 2 });
      line([[l, g.y1 - 6], [l, g.y0]]);
      line([[r, g.y1 - 6], [r, g.y0]]);
      let from = l;
      for (const f of g.outs) {
        const e = (wide(f) / 2 + 7) * V(o, f.k + ".on", t);
        line([[from, g.y0], [f.x - e, g.y0]]);
        from = f.x + e;
      }
      line([[from, g.y0], [r, g.y0]]);
      /* 右边的线 */
      const B = { x0: g.X0, x1: g.X1, y0: g.y0 - 5, y1: g.y1 + 16 },
        X = v => lerp(B.x0, B.x1, v / g.span);
      kit.axes(q, B, [`第几${per}`, 0, g.span], ["", 0, o.top], a, { ticks: 4, name: 26 });
      const pts = o.sim.pts(t).filter(k => k[0] < now).concat([[now, lev]]),
        ahead = V(o, "ahead.on", t),
        R = rates(o, t);
      let soon = [];
      if (ahead > 0 && now < g.span) {
        const s = { at: now, v: lev, base: readAt(pts, Math.floor(now + 1e-9)), pts: [[now, lev]] };
        walk(s, g.span, R);
        soon = s.pts;
        const end = s.pts.findIndex(k => k[1] > o.top),
          L = (end < 0 ? s.pts : s.pts.slice(0, end + 1)).map(k => [X(k[0]), Y(k[1])]);
        if (L.length > 1) q.line(L, { c: "mute", w: 4, dash: [12, 12], a: ahead * late, rough: 0 });
      }
      if (pts.length > 1 && now > 0) q.line(pts.map(k => [X(Math.min(k[0], g.span)), Y(k[1])]), { c: "flow", w: 7, a: late, rough: 0.3 });
      /* 进出一样多的那条线：桶和图上是同一条 */
      const b = balance(R),
        on = V(o, "balance.on", t) * late;
      if (b && b.v <= o.top && on > 0) {
        const h = LE.hot(o, t, "balance"),
          y = Y(b.v),
          col = h.u > 0.5 ? h.c : b.stable ? "ok" : "bad",
          T = b.stable ? `到 ${amount(o, b.v)}，进出一样多` : `高过 ${amount(o, b.v)}，就越滚越大`,
          W = LE.measure(T, 26) + 22,
          run = o.sim.pts(t).concat(ahead > 0 ? soon : []), // 这一趟从头到尾走过的，加上往后的虚线
          hit = (xe, yc) => run.filter(k => Math.abs(X(k[0]) - xe + W / 2) < W / 2 + 14 && Math.abs(Y(k[1]) - yc) < 26).length,
          /* 这行字放哪儿都行，挑一处不压着曲线的 */
          [xe, yc] = [[B.x1, y - 25], [B.x1, y + 25], [B.x0 + W + 16, y - 25], [B.x0 + W + 16, y + 25]]
            .filter(p => p[1] - 20 > g.y1 - 24 && p[1] + 20 < B.y0)
            .reduce((m, p) => (!m || hit(...p) < hit(...m) ? p : m), null) || [B.x1, y - 25];
        q.line([[l + 8, y], [r - 8, y]], { c: col, w: 4 + 2 * h.u, dash: [16, 10], a: on, rough: 0 });
        q.line([[B.x0, y], [B.x1, y]], { c: col, w: 4 + 2 * h.u, dash: [16, 10], a: on, rough: 0 });
        q.fill(Pen.rect(xe - W / 2, yc, W, 36, 10), { c: h.u > 0.3 ? q.col(h.c, "soft") : "bg0", a: 0.92 * on });
        q.text(T, xe - 10, yc, { s: 26, wt: 800, c: col, al: "right", a: on });
      }
      /* 水面和线头，是同一个高度 */
      const x = X(Math.min(now, g.span)),
        y = Y(lev),
        h = LE.hot(o, t, "level");
      if (late > 0) {
        q.line([[r + 8, y], [B.x0, y]], { c: "lead", w: 2.5, a: late, rough: 0 });
        q.solid(Pen.oval(x, y, 13), { fill: h.u > 0.5 ? h.c : "flow", w: 4, shade: 3, p: late });
      }
      const N = amount(o, lev),
        s = Math.min(46, (46 * (g.tw - 36)) / LE.measure(N, 46)),
        deep = g.y0 - surf > 74,
        ty = deep ? Math.min(g.y0 - 40, surf + 46) : surf - 36;
      c.save();
      if (!deep) q.fill(Pen.rect(g.x, ty, LE.measure(N, s) + 26, s * 1.2, 10), { c: "card", a: 0.9 * late }); // 水浅的时候字在水面上，垫一块，别和水柱搅在一起
      kit.swash(q, g.x, ty, LE.measure(N, s) + 26, s * 1.25, h);
      q.text(N, g.x, ty, { s, wt: 800, c: h.u > 0.5 ? h.c : "ink", a: late, halo: 9 });
      c.restore();
      if (lev > o.top * 1.02 && late > 0) q.text("还在往上", g.x, g.y1 + 20, { s: 26, wt: 800, c: "bad", halo: 8 });
    },
    moving: (o, t) => Math.abs(V(o, "now", t + 0.05) - V(o, "now", t)) > 1e-6,
    tell(o, t) {
      const r = this.reads(o, t),
        b = balance(rates(o, t));
      return `第 ${kit.num(V(o, "now", t), 1)} ${o.spec.per || "格"}：现有 ${amount(o, r.水位)}，每${o.spec.per || "格"}进 ${amount(o, r.进)}、出 ${amount(o, r.出)}${b ? (b.stable ? `，照这样会停在 ${amount(o, b.v)}` : `，高过 ${amount(o, b.v)} 就越滚越大`) : ""}`;
    },
    check(o, say) {
      const g = o.g,
        s = o.spec;
      if (!g.fs_.length) return say("error", '进、出都没写：像 "in": { "新来的": 1000 }, "out": { "走掉的": "10%" }');
      const bad = g.fs_.find(f => f.bad);
      if (bad) say("error", `“${bad.k}”后面要一个数，或者一个百分比：1000 或 "10%"`);
      const same = g.ins.find(f => g.outs.some(x => x.k === f.k));
      if (same) say("error", `进和出不能同名：两边都有“${same.k}”`);
      if (!s.unit) say("warn", '没写 unit：桶里装的是什么，按什么数？像 "unit": "人"');
      if (!s.per) say("warn", '没写 per：每一格时间是多久？像 "per": "月"');
      if (g.ins.length > 3 || g.outs.length > 3) say("warn", "进或出超过三股，字会挤在一起：把小的并成一股");
      for (const f of g.fs_) if (f.pct && o.tr[f.k].k.some(k => k.to > 1)) say("error", `“${f.k}”是按比例算的，写成 5%，不要写 5`);
      if (o.tr.now.k.length < 2 && !o.tr.now.fed && !(o._film.order || []).some(k => (k.drives || []).some(d => d.o === o && d.prop === "now"))) say("warn", `时间一直没走：在 on 里写 "${o.id.split("@")[0]}.now ${g.span}"`);
      if (Math.max(...o.tr.now.k.map(k => +k.to || 0)) > g.span) say("warn", `now 走过了头：时间轴只到 ${g.span}，把 "for" 写大些`);
      if (o.sim && o.sim.peak > o.top * 1.02) say("warn", `最高到过 ${kit.num(o.sim.peak, 0)}，冲出了刻度：把 "max" 写大些`);
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
