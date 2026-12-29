/* Live Explainer v2 · 3/8 积木
 * 每块积木是一台可调的小机器：剧本只拧旋钮，水怎么漏、人怎么挤、灯为什么灭，由模型自己算。
 *
 * 写一块新积木 = LE.part("名字", { … })，必须有的只有两样：
 *   make(spec)             → { w, h, props:{旋钮:初值}, … }   尺寸和旋钮。本地坐标以 (0,0) 为中心
 *   draw(q, o, t, a, env)  纯函数，只许看 t。a 是出场进度 0→1，要画成“长出来”，不是淡入。q 是画笔，见 02-pen.js
 * 要模拟的：
 *   prepare(o, film)       整段过程先算好存进 o.sim，draw 只查表。这样拖到哪一秒都对
 *   moving(o, t)           此刻是不是还在动
 * 让别人够得着的：
 *   box(o, 部位, t)        某个部位此刻的盒子：镜头、圈注、连线、变形全问它
 *   span(o, t)             整体此刻的盒子（会变大变小的才需要）
 *   spots(o)               有哪些部位，写错名字时用来提示；旋钮里带点的（jam.leak）会自动算进去
 *   touch(o) + poke(o, 部位, t)  哪些部位能点，点了拧哪个旋钮，返回 { prop, to }
 *   tell(o, t)             用一句话说出此刻的样子，“问 AI”会带上
 * 会自己演的积木只在“字面上真有这回事”时用（真在排队、真有水位、真有曲线），剧本里要用 means 说清画面上每样东西代表什么
 * 小开关：z 前后层次 · grow 出场几秒 · pace 旋钮的自然快慢 · ease 旋钮的缓动 · seat 东西能站在它顶上
 *         loose 不占地方 · world 直接用世界坐标 · ride 有人骑着它走 · ring 自己画圈注 · keys 变形时逐个部位对上 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, rng, upper, Pen, part } = LE;
  const V = (o, n, t) => o.tr[n].at(t);
  const list = x => (!x ? [] : Array.isArray(x) ? x.map((v, i) => [String(i + 1), v]) : Object.entries(x));
  /* 把一条轨道从头累加到尾，用来算“一共流过了多少” */
  LE.integral = (tr, total, hz = 20) => {
    const n = Math.ceil(total * hz) + 2,
      s = new Float64Array(n);
    for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.max(0, tr.at((i - 0.5) / hz)) / hz;
    return t => {
      const x = clamp(t * hz, 0, n - 1.001),
        i = x | 0;
      return lerp(s[i], s[i + 1], x - i);
    };
  };

  /* ═════ 字 ═════ */
  part("text", {
    z: 6,
    grow: 0.6,
    make(s) {
      const fs = 46,
        max = (s.wrap || 48) * 16,
        L = LE.wrap(s.t || "", fs, max);
      return {
        w: Math.max(60, ...L.map(l => LE.measure(l, fs))) + 16,
        h: L.length * fs * 1.32 + 6,
        fs,
        max,
        props: { t: s.t || "" },
      };
    },
    draw(q, o, t, a) {
      const m = o.tr.t.mix(t),
        c = V(o, "tint", t),
        st = { s: o.g.fs, c, max: o.g.max, wt: o.spec.light ? 500 : 800, halo: 9 };
      if (m.from !== m.to && m.u < 1) {
        if (m.u < 0.18) q.text(m.from, 0, 0, { ...st, a: a * (1 - m.u / 0.18) });
        else q.text(m.to, 0, 0, { ...st, p: (m.u - 0.18) / 0.82 });
      } else q.text(m.to, 0, 0, { ...st, p: a });
    },
  });

  /* ═════ 东西：一个小图形，下面可以带名字 ═════ */
  part("thing", {
    z: 3,
    seat: true,
    make(s) {
      const lab = s.t ? 50 : 0;
      return {
        w: Math.max(110, s.t ? LE.measure(s.t, 32) + 10 : 0),
        h: 110 + lab,
        lab,
        props: { t: s.t || "", icon: s.icon || "dot" },
      };
    },
    draw(q, o, t, a) {
      const m = o.tr.icon.mix(t),
        c = V(o, "tint", t),
        g = q.c,
        y = -o.g.lab / 2;
      const one = (name, p) => {
        if (p <= 0) return;
        g.save();
        const k = 0.82 + 0.18 * ease.back(clamp(p * 1.3));
        g.translate(0, y);
        g.scale(k, k);
        const f = LE.glyphs[name];
        f ? f(q, c, clamp(p), t) : q.text(name, 0, 4, { s: 84, p: p > 0.2 ? 1 : 0, wt: 400 });
        g.restore();
      };
      if (m.from !== m.to && m.u < 1) {
        one(m.from, 1 - m.u * 2.2);
        one(m.to, m.u * 1.6 - 0.5);
      } else one(m.to, a);
      q.text(V(o, "t", t), 0, o.g.h / 2 - 20, { s: 32, c: "ink", p: clamp(a * 1.6 - 0.6), halo: 8 });
    },
  });

  /* ═════ 线：谁影响谁。两头跟着东西走，改 to 就会当场改接 ═════ */
  part("link", {
    z: 2,
    loose: true,
    world: true,
    grow: 0.7,
    make(s) {
      return {
        w: 0,
        h: 0,
        props: { from: String(s.from || ""), to: String(s.to || ""), word: s.t || s.word || "", flow: 0, w: 5 },
        keep: ["from", "to"],
      };
    },
    prepare(o, film) {
      return { run: LE.integral(o.tr.flow, film.total) };
    },
    path(o, t, film) {
      const end = n => {
        const m = o.tr[n].mix(t),
          b = LE.box(film, m.to, t),
          a = m.u < 1 && m.from !== m.to ? LE.box(film, m.from, t) : null;
        if (!b) return null;
        if (!a) return b;
        const u = ease.back(m.u);
        return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), w: lerp(a.w, b.w, m.u), h: lerp(a.h, b.h, m.u) };
      };
      const A = end("from"),
        B = end("to");
      if (!A || !B) return null;
      if (o.bend == null) o.bend = o.spec.bend != null ? +o.spec.bend : this.detour(o, film);
      const k = o.k,
        pts = Pen.curve([A.x, A.y], [B.x, B.y], o.bend, 40),
        out = (p, b, pad) => Math.abs(p[0] - b.x) > b.w / 2 + pad * k || Math.abs(p[1] - b.y) > b.h / 2 + pad * k;
      const r = pts.filter(p => out(p, A, 12) && out(p, B, 14));
      return r.length > 2 ? r.map(p => [p[0] / k, p[1] / k]) : null;
    },
    /* 直着走会从别的方框身上穿过去，就挑一个绕得最少的弯。只在线刚画出来时挑一次，免得边放边扭 */
    detour(o, film) {
      const first = o.tr.appear.k.find(s => s.to > 0) || { b: 0 },
        t = first.b,
        ends = ["from", "to"].map(n => LE.find(film, o.tr[n].at(t))),
        boxes = [];
      if (ends.some(e => !e)) return 0;
      for (const x of film.order) {
        if (x.is === "link" || x.is === "text" || x.tr.appear.at(t) <= 0) continue;
        const parts = x.part.keys || x.is === "walk" ? LE.spots(x) : [null];
        for (const key of parts) {
          if (ends.some(e => e.o === x && (!e.key || !key || e.key === key))) continue;
          const b = LE.box(film, key ? x.id + "." + key : x.id, t);
          if (b) boxes.push(b);
        }
      }
      const [A, B] = ends.map(e => LE.box(film, e.key ? e.o.id + "." + e.key : e.o.id, t)),
        pad = 10 * o.k;
      let best = [1e9, 0];
      for (const bend of [0, 0.08, -0.08, 0.16, -0.16, 0.28, -0.28, 0.42, -0.42]) {
        let bad = Math.abs(bend) * 6;
        for (const p of Pen.curve([A.x, A.y], [B.x, B.y], bend, 40))
          if (boxes.some(b => Math.abs(p[0] - b.x) < b.w / 2 + pad && Math.abs(p[1] - b.y) < b.h / 2 + pad)) bad++;
        if (bad < best[0]) best = [bad, bend];
      }
      return best[1];
    },
    span(o, t) {
      const p = o._film && this.path(o, t, o._film);
      if (!p) return { x: 0, y: 0, w: 60, h: 60 };
      const xs = p.map(v => v[0] * o.k),
        ys = p.map(v => v[1] * o.k),
        a = Math.min(...xs),
        b = Math.max(...xs),
        c = Math.min(...ys),
        d = Math.max(...ys);
      return {
        x: (a + b) / 2,
        y: (c + d) / 2,
        w: Math.max(60 * o.k, b - a),
        h: Math.max(60 * o.k, d - c),
        world: true,
      };
    },
    draw(q, o, t, a, env) {
      const pts = this.path(o, t, env.film);
      if (!pts) return;
      const c = V(o, "tint", t),
        n = pts.length - 1;
      q.arrow(pts, {
        c,
        w: V(o, "w", t),
        p: ease.io(a),
        dash: o.spec.dash ? [14, 13] : null,
        head: o.spec.head !== false,
      });
      const f = V(o, "flow", t);
      if (f > 0.02 && a >= 1) {
        const ph = o.sim.run(t);
        for (let i = 0; i < 5; i++) {
          const u = (ph * 0.35 + i / 5) % 1,
            j = Math.min(n - 1, Math.floor(u * n)),
            v = u * n - j;
          q.fill(Pen.oval(lerp(pts[j][0], pts[j + 1][0], v), lerp(pts[j][1], pts[j + 1][1], v), 9), {
            c: c === "ink" ? "flow" : c,
            a: Math.min(1, f) * Math.sin(u * Math.PI),
          });
        }
      }
      const w = o.tr.word.mix(t);
      if (w.to) {
        const m = pts[n >> 1];
        q.tag(w.to, m[0], m[1], { c, p: w.from === w.to ? clamp(a * 2 - 1) : w.u, s: 30 });
      }
    },
    moving(o, t) {
      return V(o, "flow", t) > 0.05;
    },
  });

  /* ═════ 走一遍：小点沿着时间走，方框在它走到时长出来，箭头是它踩出来的脚印 ═════
   * at 走到第几站（从 0 起） · word 写在每个箭头上的字 · ghost 预先露出后面的站 */
  part("walk", {
    z: 1,
    grow: 0.5,
    pace: { word: 1.1 },
    ease: { at: "linear" },
    make(s) {
      const st = (s.steps || []).map(x => (typeof x === "string" ? { t: x } : x)),
        fs = 38,
        bh = 96,
        gap = s.gap || 128,
        down = s.dir === "down";
      st.forEach(b => {
        b.w = Math.max(150, LE.measure(b.t, fs) + 58);
        b.h = bh;
      });
      let c = 0;
      if (down) {
        const W = Math.max(...st.map(b => b.w));
        st.forEach(b => {
          b.x = 0;
          b.w = W;
          b.y = c + bh / 2;
          c += bh + gap * 0.72;
        });
        c -= gap * 0.72;
        st.forEach(b => (b.y -= c / 2));
        return { w: W + 90, h: c, st, fs, down, props: P0(s) };
      }
      st.forEach(b => {
        b.x = c + b.w / 2;
        b.y = 0;
        c += b.w + gap;
      });
      c -= gap;
      st.forEach(b => (b.x -= c / 2));
      return { w: c, h: bh + 90, st, fs, down, props: P0(s) };
      function P0(s) {
        return { at: 0, word: s.word || "", ghost: 0, me: 1 };
      }
    },
    ride: { prop: "at", fn: (o, t) => LE.parts.walk.spot(o, V(o, "at", t)) },
    spot(o, at) {
      const { st, down } = o.g,
        i = clamp(Math.floor(at), 0, st.length - 1),
        u = clamp(at - i),
        A = st[i],
        B = st[Math.min(i + 1, st.length - 1)],
        up = 48 + 36;
      if (down) return [lerp(A.x, B.x, u) + A.w / 2 + 44, lerp(A.y, B.y, u) - 20 * Math.abs(Math.sin(u * Math.PI * 3))];
      const dip = step(0.02, 0.3, u) * (1 - step(0.7, 0.98, u));
      return [lerp(A.x, B.x, u), A.y - up * (1 - dip) - 26 * Math.abs(Math.sin(u * Math.PI * 3)) * dip];
    },
    prepare(o, film) {
      // 走过的地方留痕，回头再走也不会擦掉
      const hz = 20,
        n = Math.ceil(film.total * hz) + 2,
        mx = new Float32Array(n),
        hit = o.g.st.map(() => 1e9);
      let m = 0;
      for (let i = 0; i < n; i++) {
        if (V(o, "appear", i / hz) > 0) m = Math.max(m, V(o, "at", i / hz));
        mx[i] = m;
        o.g.st.forEach((_, j) => {
          if (hit[j] > 1e8 && m >= j - 0.02) hit[j] = i / hz;
        });
      }
      return { far: t => mx[clamp(Math.round(t * hz), 0, n - 1)], hit };
    },
    spots: o => o.g.st.map((_, i) => String(i + 1)),
    box(o, key) {
      const i = parseInt(key, 10) - 1,
        b = o.g.st[i];
      return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null;
    },
    draw(q, o, t, a, env) {
      const { st, fs, down } = o.g,
        far = o.sim.far(t),
        gh = V(o, "ghost", t),
        W = o.tr.word.mix(t);
      st.forEach((b, i) => {
        const p = i === 0 ? a : clamp((far - (i - 0.45)) / 0.4),
          lit = env.lit(String(i + 1)),
          g = q.c;
        g.save();
        g.globalAlpha *= lit;
        if (p < 1 && gh > 0)
          q.line(Pen.rect(b.x, b.y, b.w, b.h, 18), {
            c: "mute",
            w: 3,
            close: true,
            dash: [10, 12],
            a: gh * 0.6 * (1 - p),
            seed: i + 3,
          });
        q.solid(Pen.rect(b.x, b.y, b.w, b.h, 18), { p, seed: i + 3 });
        q.text(b.t, b.x, b.y, { s: fs, p: clamp(p * 1.7 - 0.7) });
        if (i < st.length - 1) {
          const n = st[i + 1],
            A = down ? [b.x, b.y + b.h / 2 + 10] : [b.x + b.w / 2 + 12, b.y],
            B = down ? [n.x, n.y - n.h / 2 - 10] : [n.x - n.w / 2 - 12, n.y],
            u = clamp((far - i - 0.2) / 0.62),
            set = step(0, 0.45, t - o.sim.hit[i + 1]);
          const N = 5;
          for (let j = 0; j < N; j++) {
            const f = (j + 0.5) / N;
            if (f < u && set < 1) {
              const off = (j % 2 ? 1 : -1) * 6;
              q.fill(
                Pen.oval(
                  lerp(A[0], B[0], f) + (down ? off : 0),
                  lerp(A[1], B[1], f) + (down ? 0 : off),
                  down ? 5 : 8,
                  down ? 8 : 5,
                ),
                { c: "key", a: 1 - set },
              );
            }
          }
          if (set > 0)
            q.arrow([A, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], B], { w: 5.5, a: set, seed: i + 20, rough: 0.8 });
          if (W.to && set > 0) {
            const r = W.from === W.to ? 1 : clamp(W.u * (st.length - 1) * 1.15 - i);
            q.tag(W.to, (A[0] + B[0]) / 2 + (down ? 60 : 0), (A[1] + B[1]) / 2 - (down ? 0 : 46), {
              c: "key",
              p: r * set,
              s: 30,
            });
          }
        }
        g.restore();
      });
      if (!o.spec.runner && V(o, "me", t) > 0) {
        const s = this.spot(o, V(o, "at", t)),
          g = q.c;
        g.save();
        g.translate(s[0], s[1]);
        g.scale(0.92, 0.92);
        LE.glyphs.dot(q, "key", clamp(a * 2 - 1) * V(o, "me", t), t);
        g.restore();
      }
    },
  });

  /* ═════ 人流：一股东西往前涌，要过几道关 ═════
   * rate 每秒来多少 · bad 坏的占几成 · 关.cap 每秒放行几个 · 关.pass 好的过得去几成 · 关.catch 坏的被拦下几成 · count 显示门外人数
   * 排队是真算出来的：来得比放得快，门口就会堆起来。 */
  part("flow", {
    z: 1,
    grow: 0.8,
    pace: { rate: 0.7, bad: 0.8, cap: 0.8, pass: 0.8, catch: 0.8 },
    make(s) {
      const gs = list(s.gates || { gate: "" }).map(([k, v]) =>
          Object.assign({ k, t: "", cap: 24 }, typeof v === "object" ? v : { t: String(v || "") }),
        ),
        goods = +s.goods || 0,
        h = s.h || 470,
        w = s.w || 1380;
      const cols = goods ? Math.ceil(Math.sqrt(goods)) : 0,
        cell = goods ? clamp(270 / cols, 18, 40) : 0,
        x0 = -w / 2,
        gx = w / 2 - (goods ? cols * cell + 10 : 130);
      gs.forEach((g, i) => (g.x = gs.length === 1 ? gx - 170 : lerp(x0 + w * 0.36, gx - 120, i / (gs.length - 1))));
      const props = { rate: 0, bad: 0, count: 0 };
      gs.forEach(g => {
        props[g.k + ".cap"] = g.cap;
        props[g.k + ".pass"] = g.pass == null ? 1 : g.pass;
        props[g.k + ".catch"] = g.catch || 0;
      });
      return { w, h, gs, goods, cols, cell, x0, gx, props };
    },
    prepare(o, film) {
      const { gs, h, x0, gx, goods, cols, cell } = o.g,
        r = rng(o.id + "人流"),
        dt = 1 / 60,
        v = o.spec.speed || 330,
        E = [],
        end = Math.min(film.total, o.last + 1.5),
        T0 = Math.max(0, o.first - 1);
      const Q = gs.map(() => ({ wait: [], pend: [], acc: 0, n: 0, out: [], inn: [] })),
        box = [];
      let acc = 0,
        need = -Math.log(1 - r()),
        sold = 0;
      const go = (e, k, t, from) => {
        if (k < gs.length) {
          e.go[k] = t;
          e.want[k] = t + (Math.abs(gs[k].x - from) / v) * (0.8 + 0.4 * r());
          Q[k].pend.push(e);
        }
      };
      for (let t = T0; t < end; t += dt) {
        acc += Math.max(0, V(o, "rate", t)) * dt;
        while (acc >= need && E.length < 1500) {
          acc -= need;
          need = -Math.log(1 - r());
          const e = {
            b: t,
            y: (r() - 0.5) * h * 0.92,
            th: (r() - 0.5) * 2.75,
            bad: r() < V(o, "bad", t),
            go: [],
            want: [],
            arr: [],
            rank: [],
            s: [],
            z: r(),
          };
          E.push(e);
          go(e, 0, t, x0 - 80);
        }
        gs.forEach((g, k) => {
          const c = Q[k];
          for (let i = c.pend.length - 1; i >= 0; i--)
            if (c.pend[i].want[k] <= t) {
              const e = c.pend.splice(i, 1)[0];
              e.arr[k] = t;
              e.rank[k] = c.n++;
              c.inn.push(t);
              c.wait.push(e);
            }
          c.acc = Math.min(c.wait.length ? 1e9 : 1, c.acc + Math.max(0, V(o, g.k + ".cap", t)) * dt);
          while (c.acc >= 1 && c.wait.length) {
            c.acc--;
            const e = c.wait.shift();
            e.s[k] = t;
            c.out.push(t);
            const ok = e.bad ? r() >= V(o, g.k + ".catch", t) : r() < V(o, g.k + ".pass", t);
            if (!ok) {
              e.lost = k;
              e.lt = t;
            } else if (k + 1 < gs.length) go(e, k + 1, t, g.x);
            else {
              e.done = t;
              if (goods && sold < goods) {
                e.g = sold++;
                box.push({ t: t + 0.75, bad: e.bad });
              }
            }
          }
        });
      }
      const births = E.map(e => e.b),
        lastMove = E.reduce((m, e) => Math.max(m, e.done || e.lt || 0), 0);
      return {
        E,
        Q,
        box,
        lastMove,
        seat: i => [
          gx + 14 + (i % cols) * cell + cell / 2,
          (Math.floor(i / cols) - (Math.ceil(goods / cols) - 1) / 2) * cell,
        ],
        served: (k, t) => {
          const s = Q[k].out,
            n = upper(s, t);
          return n ? n - 1 + clamp((t - s[n - 1]) / 0.2) : 0;
        },
        queue: (k, t) => upper(Q[k].inn, t) - upper(Q[k].out, t),
        outside: t => upper(births, t) - upper(Q[0].out, t),
      };
    },
    box(o, key, t) {
      const g = o.g.gs.find(x => x.k === key);
      if (g) return { x: g.x, y: 0, w: 210, h: o.g.h * 0.8 };
      if (key === "goods")
        return {
          x: o.g.gx + 14 + (o.g.cols * o.g.cell) / 2,
          y: 10,
          w: o.g.cols * o.g.cell + 30,
          h: Math.ceil(o.g.goods / o.g.cols) * o.g.cell + 60,
        };
      if (key === "crowd") return { x: o.g.gs[0].x - 190, y: -26, w: 560, h: o.g.h + 70 };
      return null;
    },
    draw(q, o, t, a, env) {
      const S = o.sim,
        { gs, h, x0, gx, goods, cell } = o.g,
        g = q.c,
        sv = gs.map((_, k) => S.served(k, t)),
        pa = ease.io(a);
      gs.forEach((d, k) => {
        // 墙和门：堵得越狠，门越红、越抖
        const cap = V(o, d.k + ".cap", t),
          open = 22 + 96 * Math.sqrt(clamp(cap / Math.max(d.cap, 24))),
          n = S.queue(k, t),
          hot = step(30, 170, n),
          j = hot * 5 * Math.sin(t * 41 + k),
          c = hot > 0.55 ? "bad" : "ink",
          H = (h / 2) * 1.02;
        g.save();
        g.globalAlpha *= env.lit(d.k);
        g.translate(d.x + j, 0);
        q.line(
          [
            [0, -H],
            [0, -open / 2],
          ],
          { w: 12, c, p: pa, seed: k + 1 },
        );
        q.line(
          [
            [0, H],
            [0, open / 2],
          ],
          { w: 12, c, p: pa, seed: k + 5 },
        );
        [-1, 1].forEach(s => q.fill(Pen.oval(0, (s * open) / 2, 11), { c, a: pa }));
        if (d.t) q.tag(d.t, 0, -H - 30, { c: hot > 0.55 ? "bad" : "ink", p: a, s: 32 });
        g.restore();
      });
      if (goods) {
        const n = S.box.length;
        for (let i = 0; i < goods; i++) {
          const s = S.seat(i),
            b = i < n && S.box[i].t <= t ? S.box[i] : null,
            pop = b ? 1 + 0.5 * Math.max(0, 1 - (t - b.t) / 0.3) : 1,
            z = (cell * 0.74 * pop) / 2,
            p = clamp(pa * 1.6 - (i / goods) * 0.6);
          if (p > 0) {
            q.fill(
              [
                [s[0] - z, s[1] - z],
                [s[0] + z, s[1] - z],
                [s[0] + z, s[1] + z],
                [s[0] - z, s[1] + z],
              ],
              { c: b ? (b.bad ? "bad" : "mute") : q.col("key", "soft"), a: p },
            );
            if (!b) {
              g.strokeStyle = q.col("ink");
              g.lineWidth = 2;
              g.strokeRect(s[0] - z, s[1] - z, 2 * z, 2 * z);
            }
          }
        }
        const bx = this.box(o, "goods");
        if (o.spec.goodsName)
          q.text(o.spec.goodsName, bx.x, bx.y + bx.h / 2 + 4, { s: 32, p: clamp(a * 2 - 1), halo: 8 });
      }
      const who = o.spec.who || "person",
        near = [];
      for (const e of S.E) {
        if (e.b > t) break;
        let x = x0 - 80,
          y = e.y,
          al = 1,
          tp = e.b,
          live = true;
        for (let k = 0; k < gs.length; k++) {
          const d = gs[k],
            ar = e.arr[k] == null ? e.want[k] : e.arr[k],
            slot = m => {
              const R = 26 + 15.5 * Math.sqrt(Math.max(0, m));
              return [
                d.x - 16 - R * Math.cos(e.th * 0.55),
                clamp(R * Math.sin(e.th * 0.62) * 1.18, -h * 0.47, h * 0.47),
              ];
            };
          const rk = e.rank[k] == null ? 40 : e.rank[k];
          if (t < ar || e.arr[k] == null) {
            const s = slot(Math.max(0, rk - S.served(k, ar))),
              u = clamp((t - tp) / Math.max(0.05, ar - tp));
            x = lerp(x, s[0], u);
            y = lerp(y, s[1], u * u * (3 - 2 * u)) + 5 * Math.sin(t * 11 + e.z * 9);
            break;
          }
          if (e.s[k] == null || t < e.s[k]) {
            const s = slot(rk - sv[k]),
              n = S.queue(k, t) > 30 ? 1.6 : 0.5;
            x = s[0] + n * Math.sin(t * 13 + e.z * 40);
            y = s[1] + n * Math.cos(t * 17 + e.z * 60);
            break;
          }
          const s = slot(0);
          x = d.x;
          y = clamp(s[1], -16, 16) * 0.8;
          tp = e.s[k];
          if (e.lost === k) {
            const u = clamp((t - e.lt) / 0.9);
            x = d.x - 150 * u;
            y += h * 0.5 * u * u * (e.th > 0 ? 1 : -1);
            al = 1 - u;
            if (u >= 1) live = false;
            break;
          }
          if (k === gs.length - 1) {
            const s2 = e.g != null ? S.seat(e.g) : [gx + 210, e.y * 0.35],
              u = clamp((t - tp) / (e.g != null ? 0.75 : 1));
            x = lerp(d.x, s2[0], u);
            y = lerp(y, s2[1], ease.io(u));
            al = e.g != null ? (u >= 1 ? 0 : 1) : 1 - step(0.6, 1, u);
            if (u >= 1) live = false;
          }
        }
        if (live && al > 0.01) near.push([x, y, e.bad, al * pa]);
      }
      near.sort((m, n) => m[1] - n[1]);
      /* 坏的画成什么，剧本用 badWho 说了才换；没说就只变红 */
      for (const [x, y, bad, al] of near)
        env.sprite(q, (bad && o.spec.badWho) || who, x, y, bad ? "bad" : o.tint === "ink" ? "ink" : o.tint, al);
      const cn = V(o, "count", t);
      if (cn > 0) {
        const n = S.outside(t) * (o.spec.each || 1),
          s = n >= 1e4 ? (n / 1e4).toFixed(1) + " 万" : String(Math.round(n));
        q.tag(`${o.spec.countName || "还在等"} ${s}${o.spec.unit || ""}`, gs[0].x - 235, -h / 2 - 30, {
          c: n > 100 * (o.spec.each || 1) ? "bad" : "ink",
          p: cn,
          s: 32,
        });
      }
    },
    spots: () => ["goods", "crowd"],
    touch: o => o.g.gs.map(g => g.k),
    /* 点一道门：关小，或开大 */
    poke(o, key, t) {
      const g = o.g.gs.find(x => x.k === key);
      return g && { prop: key + ".cap", to: V(o, key + ".cap", t) >= g.cap ? g.cap / 4 : g.cap * 2 };
    },
    moving(o, t) {
      const S = o.sim;
      return V(o, "rate", t) > 0.3 || t < S.lastMove;
    },
  });

  /* ═════ 桶：几路往里进，几处往外漏 ═════
   * level 水位 · 口子.leak 漏得多凶 · 口子.plug 用第几个塞子（0 是没堵） · plugs 亮出塞子 · 龙头.flow 开多大
   * 口子和龙头讲的是两种相反的道理：口子少堵一个就漏光，谁也替不了谁；龙头少一个，别的开大点照样满。
   * 水往下掉的速度、水柱粗细都按当下的水位和口子算，堵上以后已经流出去的水还会接着落。 */
  part("tank", {
    z: 1,
    grow: 1,
    tint: "flow",
    pace: { level: 1.6, leak: 0.6, plug: 0.7, plugs: 0.8, flow: 0.7 },
    make(s) {
      const hs = list(s.holes).map(([k, v]) => {
          const o = typeof v === "object" ? v : { t: v };
          return { k, t: o.t || k, plugs: o.plugs || [], leak: o.leak == null ? 1 : +o.leak };
        }),
        ts = list(s.taps).map(([k, v]) => {
          const o = typeof v === "object" ? v : { t: v };
          return { k, t: o.t || k, flow: o.flow == null ? 0.25 : +o.flow };
        }),
        n = hs.length,
        col = s.col || 212,
        up = ts.length ? 190 : 84;
      const W = Math.max(s.w || 460, Math.max(n, ts.length) * col + 24),
        H = s.h || 280,
        rows = Math.max(0, ...hs.map(h => h.plugs.length)),
        fall = n ? 118 : 24,
        tot = up + H + fall + (n ? 58 : 0) + rows * 62,
        top = -tot / 2 + up,
        yb = top + H,
        floor = yb + fall;
      hs.forEach((h, i) => (h.x = (i - (n - 1) / 2) * col));
      ts.forEach((h, i) => (h.x = (i - (ts.length - 1) / 2) * col));
      const props = { level: s.level == null ? 1 : +s.level, plugs: 0, t: s.t || "" };
      hs.forEach(h => {
        props[h.k + ".leak"] = h.leak;
        props[h.k + ".plug"] = 0;
      });
      ts.forEach(h => (props[h.k + ".flow"] = h.flow));
      return {
        w: W + 70,
        h: tot,
        W,
        H,
        hs,
        ts,
        top,
        yb,
        floor,
        nameY: floor + 36,
        chipY: floor + 96,
        props,
        keep: ["holes", "taps"],
        alias: Object.fromEntries([
          ...ts.map(h => [h.t, h.k]),
          ...hs.flatMap(h => [[h.t, h.k], ...h.plugs.map((p, i) => [p, h.k + "." + (i + 1)])]),
        ]),
      };
    },
    ins(o, h, j, t) {
      const m = o.tr[h.k + ".plug"].mix(t),
        s = u => u * u * (3 - 2 * clamp(u));
      if (m.from === m.to || m.u >= 1) return j === m.to ? 1 : 0;
      if (j === m.to) return m.from ? s(clamp(m.u * 2 - 1)) : s(m.u);
      if (j === m.from) return 1 - s(clamp(m.u * 2));
      return 0;
    },
    into: (o, t) => o.g.ts.reduce((s, h) => s + Math.max(0, V(o, h.k + ".flow", t)), 0),
    seal(o, h, t) {
      let s = 0;
      const n = Math.max(1, h.plugs.length);
      for (let j = 1; j <= n; j++) s = Math.max(s, this.ins(o, h, j, t));
      return step(0.72, 1, s);
    },
    prepare(o, film) {
      const hz = 60,
        n = Math.ceil(film.total * hz) + 2,
        L = new Float32Array(n);
      let v = V(o, "level", 0);
      for (let i = 0; i < n; i++) {
        const t = i / hz,
          s = o.tr.level.seg(t);
        if (t >= s.a && t < s.b + 1 / hz) v = o.tr.level.at(t);
        else if (V(o, "appear", t) >= 1) {
          let out = 0;
          for (const h of o.g.hs)
            out += V(o, h.k + ".leak", t) * (1 - this.seal(o, h, t)) * 0.062 * Math.sqrt(Math.max(0, v));
          v = clamp(v + (this.into(o, t) * 0.24 - out) / hz, 0, 1);
        }
        L[i] = v;
      }
      return {
        level: t => {
          const x = clamp(t * hz, 0, n - 1.01),
            i = x | 0;
          return lerp(L[i], L[i + 1], x - i);
        },
      };
    },
    q(o, h, t) {
      return V(o, "appear", t) < 1
        ? 0
        : V(o, h.k + ".leak", t) * (1 - this.seal(o, h, t)) * Math.sqrt(Math.max(0, o.sim.level(t)));
    },
    chip(o, h, j, t) {
      const u = this.ins(o, h, j, t),
        y0 = o.g.chipY + (j - 1) * 62,
        y1 = o.g.yb + 26;
      return {
        x: h.x + Math.sin(u * Math.PI) * 46,
        y: lerp(y0, y1, u),
        w: LE.measure(h.plugs[j - 1], 28) + 34,
        h: 46,
        u,
      };
    },
    box(o, key, t) {
      const [k, j] = key.split("."),
        h = o.g.hs.find(x => x.k === k);
      if (h && j && h.plugs[j - 1]) return this.chip(o, h, +j, t);
      const pl = V(o, "plugs", t);
      if (h)
        return {
          x: h.x,
          y: (o.g.yb - 40 + o.g.chipY - 34 + (pl > 0.5 ? h.plugs.length * 62 : 0)) / 2,
          w: 230,
          h: o.g.chipY - 34 + (pl > 0.5 ? h.plugs.length * 62 : 0) - o.g.yb + 40,
        };
      const tap = o.g.ts.find(x => x.k === k);
      if (tap) return { x: tap.x, y: o.g.top - 106, w: 200, h: 150 };
      if (key === "water") {
        const L = o.sim ? o.sim.level(t) : 1;
        return { x: 0, y: o.g.yb - (L * 0.9 * o.g.H) / 2 - 10, w: o.g.W * 0.9, h: L * 0.9 * o.g.H + 40 };
      }
      if (key === "body") return { x: 0, y: (o.g.top + o.g.yb) / 2, w: o.g.W + 60, h: o.g.H + 30 };
      return null;
    },
    draw(q, o, t, a, env) {
      const { W, H, hs, ts, top, yb, floor, nameY } = o.g,
        g = q.c,
        L = o.sim.level(t),
        x = W / 2,
        tilt = 26,
        pb = ease.io(clamp(a * 1.4)),
        pw = step(0.45, 1, a),
        surf = yb - 5 - L * 0.9 * H * pw,
        sx = y => x + tilt * ((yb - y) / H);
      q.fill(Pen.oval(0, floor + 4, x * 0.98, 15), { c: q.th.shade, a: pb * 0.9 });
      const ry = 24,
        mouth = Pen.oval(0, top, x + tilt, ry, Math.PI); // 桶口：先画后沿，前沿最后压上去
      q.fill(
        [
          [-x - tilt, top],
          [-x, yb],
          [x, yb],
          [x + tilt, top],
        ],
        { c: "card", a: pb * 0.92 },
      );
      q.fill(mouth, { c: q.col("ink", "soft"), a: pb });
      q.line(mouth.slice(0, mouth.length / 2 + 1), { w: 7, c: "mute", p: pb, rough: 0.5 });
      for (const h of hs) {
        // 水柱：某个高度的水，是一小会儿之前流出来的
        const lit = env.lit(h.k),
          N = 13,
          D = floor - yb,
          l = [],
          r = [];
        let any = 0;
        for (let i = 0; i <= N; i++) {
          const y = (D * i) / N,
            tau = (-130 + Math.sqrt(16900 + 2400 * y)) / 1200,
            f = this.q(o, h, t - tau),
            w =
              f > 0.02
                ? (5 + 13 * f) * Math.sqrt(130 / (130 + 1200 * tau * 0.55)) +
                  1.2 * Math.sin(t * 23 + i * 1.7) * Math.min(1, f)
                : 0;
          any = Math.max(any, w);
          l.push([h.x - w, yb + y]);
          r.push([h.x + w, yb + y]);
        }
        if (any > 0) q.fill(l.concat(r.reverse()), { c: "flow", a: 0.86 * lit });
        const f = this.q(o, h, t - 0.36);
        if (f > 0.04) {
          q.fill(Pen.oval(h.x, floor + 3, 26 + 44 * Math.min(1.6, f), 8), { c: "flow", a: 0.45 * lit });
          for (let j = 0; j < 7; j++) {
            const ph = (t * 1.9 + j * 0.381) % 1,
              s = (j % 2 ? 1 : -1) * (0.4 + ((j * 0.618) % 1));
            q.fill(
              Pen.oval(h.x + s * 62 * ph * Math.min(1.3, f), floor - 120 * ph * (1 - ph) * Math.min(1.2, f), 4.2),
              { c: "flow", a: (1 - ph) * lit },
            );
          }
        }
      }
      for (const h of ts) {
        // 龙头：拧多大，水柱就多粗；关了就没有
        const f = V(o, h.k + ".flow", t),
          lit = env.lit(h.k),
          on = f > 0.02;
        if (on && a >= 1) {
          const w = 2 + 17 * Math.sqrt(f),
            y0 = top - 62,
            l = [],
            r = [];
          for (let i = 0; i <= 8; i++) {
            const y = lerp(y0, surf, i / 8),
              d = w * (1 - 0.2 * (i / 8)) + Math.sin(t * 21 + i * 1.9 + h.x) * 0.9;
            l.push([h.x - d, y]);
            r.push([h.x + d, y]);
          }
          q.fill(l.concat(r.reverse()), { c: "flow", a: 0.85 * lit });
          q.fill(Pen.oval(h.x, surf, 16 + w * 2, 8), { c: "card", a: 0.55 * lit });
        }
        g.save();
        g.globalAlpha *= lit;
        q.solid(Pen.rect(h.x, top - 82, 58, 40, 10), {
          p: pb,
          seed: LE.hash(h.k) % 60,
          c: on ? "ink" : "mute",
          fill: on ? q.col("flow", "soft") : "card",
          shade: 0,
        });
        q.line(
          [
            [h.x - 21, top - 116],
            [h.x + 21, top - 116],
          ],
          { w: 7, c: on ? "ink" : "mute", p: pb },
        );
        q.line(
          [
            [h.x, top - 116],
            [h.x, top - 104],
          ],
          { w: 7, c: on ? "ink" : "mute", p: pb },
        );
        q.text(h.t, h.x, top - 156, { s: 34, c: on ? "ink" : "mute", p: clamp(a * 2 - 1), halo: 8 });
        g.restore();
      }
      if (L * pw > 0.004) {
        const p = [],
          n = 30,
          amp = 3 + 3 * Math.min(1, hs.reduce((s, h) => s + this.q(o, h, t), 0) + this.into(o, t));
        for (let i = 0; i <= n; i++) {
          const u = i / n,
            w = sx(surf) - 5;
          p.push([lerp(-w, w, u), surf + amp * Math.sin(u * 13 + t * 3.1) + amp * 0.6 * Math.sin(u * 29 - t * 4.3)]);
        }
        const top0 = p.slice();
        p.push([x - 4, yb - 3], [-x + 4, yb - 3]);
        g.save();
        q.fill(p, { c: "flow", a: 0.78 });
        q.line(top0, { c: "card", w: 4, rough: 0, a: 0.75 });
        g.restore();
      }
      for (let i = 1; i <= 4; i++) {
        const y = yb - 5 - (i / 4) * 0.9 * H;
        q.line(
          [
            [-sx(y) + 8, y],
            [-sx(y) + (i === 4 ? 46 : 28), y],
          ],
          { w: 4, c: "mute", a: pw },
        );
      }
      q.line(Pen.oval(0, top, x + tilt, ry, Math.PI, -0.5).concat([[x + tilt, top]]), { w: 8, p: pb, rough: 0.5 });
      q.line(
        [
          [-x - tilt, top],
          [-x, yb],
        ],
        { w: 10, p: pb, seed: 2 },
      );
      q.line(
        [
          [x + tilt, top],
          [x, yb],
        ],
        { w: 10, p: pb, seed: 3 },
      );
      const cuts = hs
        .map(h => {
          const k = V(o, h.k + ".leak", t);
          return [h.x, k > 0.02 ? 11 + 9 * Math.min(2.4, k) : 0];
        })
        .filter(c => c[1]);
      let from = -x;
      for (const [cx, r] of cuts) {
        q.line(
          [
            [from, yb],
            [cx - r, yb],
          ],
          { w: 10, p: pb, rough: 0.7 },
        );
        from = cx + r;
      }
      q.line(
        [
          [from, yb],
          [x, yb],
        ],
        { w: 10, p: pb, rough: 0.7 },
      );
      const T = V(o, "t", t);
      if (T) q.text(T, 0, (top + yb) / 2, { s: 46, p: clamp(a * 2 - 1), halo: 10 });
      const pl = V(o, "plugs", t);
      for (const h of hs) {
        const s = this.seal(o, h, t),
          lk = V(o, h.k + ".leak", t),
          lit = env.lit(h.k);
        g.save();
        g.globalAlpha *= lit;
        if (lk > 0.01) {
          const p = clamp(lk / 0.1);
          q.text(h.t, h.x, nameY, { s: 36, c: s > 0.5 ? "ok" : "bad", p, halo: 8 });
          if (s > 0) {
            g.save();
            g.translate(h.x + LE.measure(h.t, 36) / 2 + 30, nameY);
            g.scale(0.4, 0.4);
            LE.glyphs.check(q, "ok", s);
            g.restore();
          }
        }
        g.restore();
        h.plugs.forEach((name, i) => {
          const c = this.chip(o, h, i + 1, t),
            p = Math.max(c.u, clamp(pl * 1.5 - i * 0.25));
          if (p <= 0) return;
          g.save();
          g.globalAlpha *= env.lit(h.k + "." + (i + 1));
          q.tag(name, c.x, c.y, { c: c.u > 0.5 ? "ok" : "ink", fill: c.u > 0.5 ? null : "card", p, s: 28 });
          g.restore();
        });
      }
    },
    spots: () => ["water", "body"],
    touch: o => [...o.g.hs, ...o.g.ts].map(h => h.k),
    /* 点一个口子：堵上，或拔开。点一个龙头：关上，或打开 */
    poke(o, key, t) {
      const tap = o.g.ts.find(h => h.k === key);
      if (tap) return { prop: key + ".flow", to: V(o, key + ".flow", t) > 0.02 ? 0 : tap.flow || 0.3 };
      return { prop: key + ".plug", to: V(o, key + ".plug", t) > 0.5 ? 0 : 1 };
    },
    moving(o, t) {
      if (Math.abs(o.sim.level(t + 0.25) - o.sim.level(t)) > 0.0025) return true;
      return this.into(o, t) > 0.02 || o.g.hs.some(h => this.q(o, h, t) > 0.05);
    },
  });

  /* ═════ 与或树：每个节点亮不亮，由下面的节点算出来 ═════
   * all 缺一不可 · any 有一个就行 · 节点 0/1 抽掉或放回 · plain 画成普通方框箭头 · word 写在线上的字 · names 亮出“与/或” · depth 露出几层
   * 写法：{ is:"tree", t:"目标", all:{ a:{t:"条件一", any:["办法甲","办法乙"]}, b:"条件二" } } */
  part("tree", {
    z: 1,
    grow: 1.7,
    seat: true,
    pace: { plain: 1, word: 0.8, names: 0.9, depth: 1 },
    make(s) {
      const all = [],
        alias = {},
        node = (v, key, d, up) => {
          const o = typeof v === "object" && !Array.isArray(v) ? v : { t: String(v) },
            kind = o.all ? "all" : o.any ? "any" : "leaf",
            n = { key, t: o.t || key, kind, d, up, kids: [] };
          all.push(n);
          alias[n.t] = key;
          n.kids = list(o.all || o.any).map(([k, c]) => node(c, key === "root" ? k : key + "." + k, d + 1, n));
          return n;
        };
      const root = node(s, "root", 0, null),
        FS = [40, 34, 28];
      all.forEach(n => {
        n.solo = !!n.up && n.up.kids.length === 1;
        n.fs = n.kind === "leaf" && n.d > 1 && !n.solo ? FS[2] : FS[Math.min(n.d, 1)];
        n.w = LE.measure(n.t, n.fs) + (n.d === 0 ? 76 : 48);
        n.h = n.fs * (n.d === 0 ? 2.1 : 1.95);
        n.stack = n.d > 0 && n.kids.length > 1 && n.kids.every(c => c.kind === "leaf");
      });
      const span = n =>
        (n.sw = n.stack
          ? Math.max(n.w, ...n.kids.map(c => c.w))
          : Math.max(n.w, n.kids.reduce((x, c) => x + span(c), 0) + 44 * Math.max(0, n.kids.length - 1)));
      span(root);
      const put = (n, x, y) => {
        n.x = x;
        n.y = y;
        if (n.stack) {
          let cy = y + n.h / 2 + 58;
          for (const c of n.kids) {
            c.x = x;
            c.y = cy + c.h / 2;
            cy += c.h + 36;
          }
          return;
        }
        let cx = x - (n.kids.reduce((a, c) => a + c.sw, 0) + 44 * Math.max(0, n.kids.length - 1)) / 2;
        for (const c of n.kids) {
          put(c, cx + c.sw / 2, n.kids.length === 1 ? y + n.h / 2 + 84 + c.h / 2 : y + (n.d === 0 ? 206 : 160));
          cx += c.sw + 44;
        }
      };
      put(root, 0, 0);
      const x0 = Math.min(...all.map(n => n.x - n.w / 2)),
        x1 = Math.max(...all.map(n => n.x + n.w / 2)),
        y0 = root.y - root.h / 2 - 62,
        y1 = Math.max(...all.map(n => n.y + n.h / 2));
      all.forEach(n => {
        n.x -= (x0 + x1) / 2;
        n.y -= (y0 + y1) / 2;
      });
      const D = Math.max(...all.map(n => n.d)),
        props = { plain: 0, word: s.word || "", names: 0, depth: D, lamp: 1 };
      all.forEach(n => (props[n.key] = 1));
      return { w: x1 - x0, h: y1 - y0, all, root, D, alias, props, lag: s.lag || 0.26, keep: ["root", "t"] };
    },
    /* 灯从下往上亮，一层慢一点点，看得出是谁撑着谁 */
    was: (n, m) => m.boxes[n.key] || m.boxes[n.key.split(".")[0]] || m.boxes.root,
    val(o, n, t) {
      const own = V(o, n.key, t);
      if (!n.kids.length) return own;
      const ks = n.kids.map(c => this.val(o, c, t - o.g.lag));
      return own * (n.kind === "all" ? Math.min(...ks) : Math.max(...ks));
    },
    at(o, n, env) {
      const m = env && env.mf;
      if (!m) return [n.x, n.y, 1];
      const f = this.was(n, m);
      if (!f) return [n.x, n.y, 1];
      const u = ease.io(clamp(m.u * 1.25 - n.d * 0.1));
      return [lerp(f.x, n.x, u), lerp(f.y, n.y, u), lerp(0.75, 1, u)];
    },
    box(o, key, t) {
      const n = o.g.all.find(x => x.key === key);
      if (!n) return null;
      const lamp = n.d === 0 ? 52 * (1 - V(o, "plain", t)) : 0;
      return { x: n.x, y: n.y - lamp / 2, w: n.w + 14, h: n.h + 14 + lamp };
    },
    /* 与/或两个字写在树的左边，写出来的时候镜头会自己往左让 */
    span(o, t) {
      const L = 330 * Math.min(1, V(o, "names", t)),
        cut = 62 * V(o, "plain", t);
      return { x: -L / 2, y: cut / 2, w: o.g.w + L, h: o.g.h - cut };
    },
    draw(q, o, t, a, env) {
      const { all, root, D } = o.g,
        g = q.c,
        plain = V(o, "plain", t),
        dep = V(o, "depth", t),
        nm = V(o, "names", t),
        W = o.tr.word.mix(t),
        sem = 1 - plain;
      const P = n =>
          Math.min(
            clamp(a * (D + 1.4) - n.d * 0.95 - (n.up ? n.up.kids.indexOf(n) / n.up.kids.length : 0) * 0.35),
            clamp(dep - n.d + 1),
          ),
        S = new Map(all.map(n => [n, this.at(o, n, env)])),
        val = new Map(all.map(n => [n, this.val(o, n, t)])),
        L = n => env.lit(n.key);
      for (const n of all)
        for (const c of n.kids) {
          // 线
          const p = env.mf ? step(0.55, 1, env.mf.u) : P(c);
          if (p <= 0) continue;
          const A = S.get(n),
            B = S.get(c),
            on = val.get(c),
            any = n.kind === "any",
            i = n.kids.indexOf(c),
            al = Math.min(L(n), L(c));
          let pts;
          if (n.stack && i > 0 && plain < 0.5) {
            const pr = n.kids[i - 1],
              C = S.get(pr),
              m = (C[1] + pr.h / 2 + B[1] - c.h / 2) / 2;
            g.save();
            g.globalAlpha *= al * clamp(p) * sem;
            q.text(any ? "或" : "和", B[0], m, { s: 23, c: "mute" });
            g.restore();
            if (sem >= 1) continue;
            pts = null;
          }
          if (n.stack && i > 0) {
            const x = Math.min(A[0] - n.w / 2, ...n.kids.map(k => S.get(k)[0] - k.w / 2)) - 20;
            if (plain > 0)
              q.arrow(
                [
                  [A[0] - n.w / 2 - 4, A[1]],
                  [x, A[1] + 3],
                  [x, (A[1] + B[1]) / 2],
                  [x, B[1] - 3],
                  [B[0] - c.w / 2 - 5, B[1]],
                ],
                { w: 4.5, p, a: al * plain, hs: 16, rough: 0.4 },
              );
            continue;
          }
          pts = n.stack
            ? [
                [A[0], A[1] + n.h / 2 + 4],
                [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2],
                [B[0], B[1] - c.h / 2 - 5],
              ]
            : Pen.drop(
                [A[0] + clamp((B[0] - A[0]) * 0.12, -n.w * 0.32, n.w * 0.32), A[1] + n.h / 2 + 4],
                [B[0], B[1] - c.h / 2 - 5],
              );
          if (plain > 0) q.arrow(pts, { w: 5, p, a: al * plain, rough: 0.7 });
          if (sem > 0) {
            q.line(pts, {
              w: 5,
              p,
              c: on > 0.5 ? "ink" : "mute",
              dash: any ? [3, 13] : null,
              a: al * sem * (on > 0.5 ? 1 : 0.7),
              rough: 0.7,
            });
            if (on > 0.5 && p >= 1 && !env.mf)
              for (let k = 0; k < 2; k++) {
                const u = 1 - ((t * 0.55 + k * 0.5 + i * 0.13) % 1),
                  m = pts.length - 1,
                  j = Math.min(m - 1, Math.floor(u * m)),
                  v = u * m - j;
                q.fill(Pen.oval(lerp(pts[j][0], pts[j + 1][0], v), lerp(pts[j][1], pts[j + 1][1], v), 6.5), {
                  c: "ok",
                  a: al * sem * Math.sin(u * Math.PI),
                });
              }
          }
        }
      if (sem > 0)
        for (const n of all)
          if (n.kind === "all" && n.kids.length > 1 && !n.stack && P(n.kids[n.kids.length - 1]) >= 1 && !env.mf) {
            // 一道弧线拴住几条线：与或图里“缺一不可”的标准记号
            const A = S.get(n),
              y = A[1] + n.h / 2,
              rx = Math.min(210, n.w * 0.62),
              pts = [];
            for (let i = 0; i <= 16; i++) {
              const an = Math.PI * (0.94 - (0.88 * i) / 16);
              pts.push([A[0] + rx * Math.cos(an), y + 14 + 52 * Math.sin(an)]);
            }
            q.line(pts, { c: "key", w: 7, a: sem * L(n), rough: 0.5 });
          }
      const trip = n => {
          const f = this.was(n, env.mf);
          return f ? Math.hypot(f.x - n.x, f.y - n.y) : 0;
        },
        line = env.mf ? all.slice().sort((a, b) => trip(a) - trip(b)) : all; // 变形时走得最远的画在最上面：正要看的就是它
      for (const n of line) {
        // 节点
        const p = env.mf ? 1 : P(n);
        if (p <= 0) continue;
        const [x, y, k] = S.get(n),
          v = val.get(n),
          sm = sem,
          on = v > 0.5,
          gone = V(o, n.key, t) < 0.5;
        g.save();
        g.globalAlpha *= L(n) * (env.mf ? step(0.1, 0.6, env.mf.u) : 1);
        g.translate(x, y);
        g.scale(k, k);
        if (n.d === 0 && sm > 0 && o.tr.lamp.at(t) > 0) {
          const ly = -n.h / 2 - 40;
          q.glow(0, ly + 6, 120, "key", 0.6 * v * sm * p);
          g.save();
          g.translate(0, ly);
          g.scale(0.78, 0.78);
          g.globalAlpha *= sm;
          LE.glyphs.bulb(q, on ? "key" : "mute", p);
          if (v > 0.2) q.fill(Pen.oval(0, -10, 25 * v, 27 * v), { c: "key", a: 0.9 * v });
          g.restore();
        }
        const f = sm < 0.5 ? "card" : on ? (n.d === 0 ? q.col("key", "soft") : q.col("ok", "soft")) : "card";
        q.solid(Pen.rect(0, 0, n.w, n.h, n.kind === "leaf" && n.d > 1 && !n.solo ? n.h / 2 : 16), {
          fill: f,
          c: sm > 0.5 && !on ? "mute" : "ink",
          w: n.d === 0 ? 6 : 5,
          p,
          seed: LE.hash(n.key) % 91,
          dash: sm > 0.5 && gone ? [9, 11] : null,
          shade: gone && sm > 0.5 ? 0 : 7,
        });
        q.text(n.t, 0, 0, { s: n.fs, c: sm > 0.5 && !on ? "mute" : "ink", p: clamp(p * 1.7 - 0.7) });
        if (gone && sm > 0.5)
          q.line(
            [
              [-n.w * 0.36, n.h * 0.1],
              [n.w * 0.36, -n.h * 0.1],
            ],
            { c: "bad", w: 6 },
          );
        g.restore();
      }
      const wp = W.from === W.to ? 1 : W.u;
      if (W.to && wp > 0 && !env.mf)
        for (const n of all)
          if (n.kids.length) {
            const A = S.get(n),
              st = n.stack;
            q.tag(
              W.to,
              A[0],
              n.kids.length === 1
                ? (A[1] + n.h / 2 + S.get(n.kids[0])[1] - n.kids[0].h / 2) / 2 - 4
                : A[1] + n.h / 2 + (st ? 28 : 92),
              { c: "key", p: clamp(wp * 1.6 - n.d * 0.5) * clamp(P(n.kids[0])), s: st ? 23 : 30 },
            );
          }
      if (nm > 0)
        ["all", "any"].forEach((kind, i) => {
          // 各找第一处，写在左边；字的颜色和线的画法对得上
          const n = all.find(n => n.kind === kind && n.kids.length > 1);
          if (!n) return;
          const c0 = n.kids[0],
            y = n.stack ? (c0.y + n.kids[n.kids.length - 1].y) / 2 : (n.y + n.h / 2 + c0.y - c0.h / 2) / 2,
            x = -o.g.w / 2 - 172;
          q.tag(kind === "all" ? "与：缺一个就灭" : "或：有一个就亮", x, y, {
            c: kind === "all" ? "key" : "ok",
            p: clamp(nm * 2 - i),
            s: 32,
          });
        });
    },
    moving(o, t) {
      return V(o, "plain", t) < 0.5 && o.g.all.some(n => Math.abs(this.val(o, n, t + 0.1) - this.val(o, n, t)) > 0.02);
    },
    poke(o, key, t) {
      const n = o.g.all.find(x => x.key === key);
      return n && n.d > 0 ? { prop: key, to: V(o, key, t) > 0.5 ? 0 : 1 } : null;
    },
    keys: o => o.g.all.map(n => n.key).reverse(),
  });

  /* ═════ 时间条：谁先谁后、谁等谁、一共多久 ═════
   * 一条道是一种做法，道里一段是一件事：{ "烧水": 10, "切菜": { "n": 6, "after": [] } }
   * after 写它要等谁：不写就接在上一件后面，[] 是一开始就能做，["烧水","切菜"] 是都好了才能做
   * now 时间走到哪 · 道.段 这件事要多久 · chain 亮出拖住总时间的那一串。先后和总时长都是排出来的，不用自己算 */
  part("lanes", {
    z: 1,
    grow: 0.9,
    pace: { now: 3, chain: 0.9 },
    ease: { now: "linear" },
    make(s) {
      const lanes = list(s.lanes).map(([k, v]) => {
          const bars = list(v.bars).map(([b, x], i, all) => {
              const y = typeof x === "object" ? x : { n: x },
                after = y.after == null ? (i ? [all[i - 1][0]] : []) : [].concat(y.after);
              return { k: b, t: y.t || b, n: +y.n || 1, after };
            }),
            rows = [];
          /* 接在谁后面，就和谁排一行；没得接，另起一行。这样时长怎么改，同一行的两段都不会压到一起 */
          for (const b of bars) {
            const r = rows.find(r => b.after.includes(r[r.length - 1].k));
            r ? r.push(b) : rows.push([b]);
            b.row = r ? rows.indexOf(r) : rows.length - 1;
          }
          return { k, t: v.t || k, bars, rows: rows.length };
        }),
        lw = Math.max(0, ...lanes.map(l => LE.measure(l.t, 34))) + 34,
        W = s.w || 1240,
        rows = lanes.reduce((n, l) => n + l.rows, 0),
        RH = clamp((296 - 52 * (lanes.length - 1)) / Math.max(1, rows), 78, 108); // 条子少就画高些，字也跟着大
      let y = 0;
      lanes.forEach(l => {
        l.y = y;
        y += l.rows * RH + 52;
      });
      const h = y - 52 + 84,
        props = { now: 0, chain: 0 },
        alias = {};
      lanes.forEach(l =>
        l.bars.forEach(b => {
          props[l.k + "." + b.k] = b.n;
          if (lanes.length === 1) alias[b.k] = l.k + "." + b.k;
        }),
      );
      return {
        w: W,
        h,
        lanes,
        x0: -W / 2 + lw,
        bw: W - lw - 190,
        top: -h / 2 + 64,
        RH,
        unit: s.unit || "",
        alias,
        props,
      };
    },
    /* 照着“谁等谁”排一遍：每件事的起止，和这条道的总时长 */
    plan(o, l, t) {
      const at = {},
        go = (b, deep) => {
          if (at[b.k]) return at[b.k];
          const pre = b.after.map(k => l.bars.find(x => x.k === k)).filter(x => x && deep < 40),
            s = Math.max(0, ...pre.map(x => go(x, deep + 1)[1]));
          return (at[b.k] = [s, s + Math.max(0, V(o, l.k + "." + b.k, t))]);
        };
      l.bars.forEach(b => go(b, 0));
      const end = Math.max(0, ...Object.values(at).map(v => v[1])),
        chain = new Set();
      /* 从最后做完的往回找。两串一样长，就两串都算：只催其中一串，一样早不了 */
      const back = l.bars.filter(b => Math.abs(at[b.k][1] - end) < 1e-6);
      for (const b of back) {
        chain.add(b.k);
        back.push(
          ...l.bars.filter(x => b.after.includes(x.k) && !chain.has(x.k) && Math.abs(at[x.k][1] - at[b.k][0]) < 1e-6),
        );
      }
      return { at, end, chain };
    },
    /* 横轴全片只用一把尺子，时长改了也比得出长短 */
    prepare(o, film) {
      let max = 0;
      for (let t = 0; t <= film.total; t += 0.25)
        for (const l of o.g.lanes) max = Math.max(max, this.plan(o, l, t).end);
      return { max: max || 1 };
    },
    ruler(o) {
      return o.g.bw / (o.sim ? o.sim.max : Math.max(1, ...o.g.lanes.map(l => this.plan(o, l, 0).end)));
    },
    spots: o => ["now", ...o.g.lanes.flatMap(l => [l.k, ...l.bars.map(b => l.k + "." + b.k)])],
    box(o, key, t) {
      const g = o.g,
        u = this.ruler(o);
      if (key === "now") return { x: g.x0 + V(o, "now", t) * u, y: 0, w: 130, h: g.h };
      const l = g.lanes.find(l => key === l.k || key.startsWith(l.k + "."));
      if (!l) return null;
      if (key === l.k) return { x: 0, y: g.top + l.y + (l.rows * g.RH) / 2, w: g.w, h: l.rows * g.RH + 20 };
      const b = l.bars.find(b => l.k + "." + b.k === key);
      if (!b) return null;
      const [a, z] = this.plan(o, l, t).at[b.k];
      return { x: g.x0 + ((a + z) / 2) * u, y: g.top + l.y + (b.row + 0.5) * g.RH, w: (z - a) * u, h: g.RH - 18 };
    },
    draw(q, o, t, a, env) {
      const g = o.g,
        c = q.c,
        u = this.ruler(o),
        now = V(o, "now", t),
        used = o.tr.now.k.length > 1, // 剧本没让时间走，就直接把排好的样子摆出来
        ch = V(o, "chain", t),
        X = n => g.x0 + n * u,
        num = n => String(+n.toFixed(n < 10 ? 1 : 0)),
        BH = g.RH - 18,
        FS = (30 * g.RH) / 78;
      g.lanes.forEach((l, li) => {
        const P = this.plan(o, l, t),
          p = clamp(a * 1.5 - (li / g.lanes.length) * 0.5),
          mid = b => g.top + l.y + (b.row + 0.5) * g.RH;
        c.save();
        c.globalAlpha *= Math.max(env.lit(l.k), ...l.bars.map(b => env.lit(l.k + "." + b.k))); // 点亮其中一段，这一行不跟着退
        q.text(l.t, g.x0 - 26, g.top + l.y + (l.rows * g.RH) / 2, { s: 34, al: "right", p });
        for (const b of l.bars) {
          const [s, z] = P.at[b.k];
          /* 早做完的，站着等：虚线画出来，“谁等谁”一眼看得见 */
          for (const k of b.after) {
            const d = l.bars.find(x => x.k === k);
            if (!d) continue;
            const e = P.at[k][1],
              away = d.row !== b.row;
            if (s - e > 0.01)
              q.line(
                [
                  [X(e) + 4, mid(d)],
                  [X(s), mid(d)],
                ],
                { w: 4, c: "mute", dash: [4, 12], p, rough: 0 },
              );
            if (away)
              q.line(
                [
                  [X(s), mid(d)],
                  [X(s), mid(b) + ((mid(d) > mid(b) ? 1 : -1) * BH) / 2],
                ],
                { w: 4, c: "mute", dash: s - e > 0.01 ? [4, 12] : null, p, rough: 0 },
              );
          }
        }
        for (const b of l.bars) {
          const [s, z] = P.at[b.k],
            y = mid(b),
            w = (z - s) * u,
            hot = P.chain.has(b.k) ? ch : 0,
            done = clamp((now - s) / Math.max(1e-6, z - s)),
            R = Pen.rect(X(s) + w / 2, y, Math.max(6, w - 6), BH, 12);
          c.save();
          c.globalAlpha *= env.lit(l.k + "." + b.k);
          q.solid(R, {
            p,
            seed: LE.hash(l.k + b.k) % 90,
            fill: hot > 0.5 ? q.col("key", "soft") : "card",
            c: hot > 0.5 ? "key" : "ink",
            w: hot > 0.5 ? 6 : 5,
          });
          if (used && done > 0 && p >= 1) {
            const fw = Math.max(0, (w - 14) * done);
            q.fill(Pen.rect(X(s) + 7 + fw / 2, y, fw, BH - 13, Math.min(8, fw / 2)), {
              c: hot > 0.5 ? "key" : "flow",
              a: 0.42,
            });
          }
          /* 条子短得装不下字了，字就挪到它右边，不跟着缩成一团 */
          const lab = `${b.t} ${num(z - s)}`,
            need = LE.measure(lab, FS),
            fs = clamp((FS * (w - 18)) / need, FS * 0.62, FS),
            out = step(FS * 0.66, FS * 0.6, (FS * (w - 18)) / need),
            p2 = clamp(p * 2 - 1);
          if (out < 1) q.text(lab, X(s) + w / 2, y, { s: fs, p: p2, a: 1 - out, halo: 7 });
          if (out > 0) q.text(lab, X(z) + 12, y, { s: FS * 0.86, al: "left", p: p2, a: out, halo: 9 });
          c.restore();
        }
        const over = used ? step(P.end - 0.02, P.end + 0.02, now) : step(0.8, 1, a);
        if (over > 0)
          q.tag(`共 ${num(P.end)}${g.unit ? " " + g.unit : ""}`, X(P.end) + 96, g.top + l.y + (l.rows * g.RH) / 2, {
            c: "key",
            p: over,
            s: 32,
          });
        c.restore();
      });
      if (used && now > 0.001 && a >= 1) {
        const x = X(Math.min(now, o.sim.max)),
          y1 = g.top + g.lanes[g.lanes.length - 1].y + g.lanes[g.lanes.length - 1].rows * g.RH + 8;
        q.line(
          [
            [x, g.top - 14],
            [x, y1],
          ],
          { c: "key", w: 5, rough: 0 },
        );
        q.fill(Pen.oval(x, g.top - 16, 11), { c: "key" });
      }
    },
    touch: o => o.g.lanes.flatMap(l => l.bars.map(b => l.k + "." + b.k)),
    /* 点一段：时间砍一半，再点放回去。砍了总时长不动的，就不是它在拖后腿 */
    poke(o, key, t) {
      const b = o.g.lanes.flatMap(l => l.bars.map(b => ({ k: l.k + "." + b.k, n: b.n }))).find(x => x.k === key);
      return b && { prop: key, to: V(o, key, t) < b.n * 0.75 ? b.n : b.n / 2 };
    },
    tell(o, t) {
      return o.g.lanes.map(l => `${l.t}（共 ${+this.plan(o, l, t).end.toFixed(1)} ${o.g.unit}）`).join("、");
    },
  });

  /* ═════ 天平：两头较劲。left/right 拧重量，摆动是真的会晃几下再停 ═════ */
  part("scale", {
    z: 1,
    grow: 0.9,
    pace: { left: 0.6, right: 0.6 },
    make(s) {
      return { w: 760, h: 430, props: { left: +s.left || 0, right: +s.right || 0, tl: s.tl || "", tr: s.tr || "" } };
    },
    prepare(o, film) {
      const hz = 60,
        n = Math.ceil(film.total * hz) + 2,
        A = new Float32Array(n);
      let x = 0,
        v = 0;
      for (let i = 0; i < n; i++) {
        const l = V(o, "left", i / hz),
          r = V(o, "right", i / hz),
          goal = 0.36 * Math.tanh(((r - l) / (Math.abs(l) + Math.abs(r) + 0.6)) * 2.2);
        v += ((goal - x) * 26 - v * 3.4) / hz;
        x += v / hz;
        A[i] = x;
      }
      return { a: t => A[clamp(Math.round(t * hz), 0, n - 1)] };
    },
    box(o, key, t) {
      const s = key === "left" ? -1 : key === "right" ? 1 : 0;
      if (!s) return null;
      const an = o.sim ? o.sim.a(t) : 0;
      return { x: s * 270 * Math.cos(an), y: -120 + s * 270 * Math.sin(an) + 110, w: 230, h: 230 };
    },
    draw(q, o, t, a, env) {
      const an = o.sim.a(t),
        g = q.c,
        p = ease.io(a),
        y0 = -120;
      q.solid(
        [
          [-70, 200],
          [0, y0 + 8],
          [70, 200],
        ],
        { p, fill: q.col("ink", "soft") },
      );
      const e = s => [s * 270 * Math.cos(an), y0 + s * 270 * Math.sin(an)];
      q.line([e(-1), [0, y0], e(1)], { w: 12, p, rough: 0.4 });
      q.solid(Pen.oval(0, y0, 15), { p, fill: "key", shade: 0 });
      [
        ["left", -1, "tl"],
        ["right", 1, "tr"],
      ].forEach(([n, s, lab]) => {
        const [x, y] = e(s),
          v = V(o, n, t),
          py = y + 150;
        g.save();
        g.globalAlpha *= env.lit(n);
        q.line(
          [
            [x, y],
            [x - 78, py],
          ],
          { w: 3.5, c: "mute", p },
        );
        q.line(
          [
            [x, y],
            [x + 78, py],
          ],
          { w: 3.5, c: "mute", p },
        );
        q.solid(
          [
            [x - 96, py],
            [x + 96, py],
            [x + 70, py + 22],
            [x - 70, py + 22],
          ],
          { p, shade: 0 },
        );
        const r = 30 + 26 * Math.cbrt(Math.max(0, v));
        if (v > 0.01)
          q.solid(Pen.rect(x, py - r * 0.72 - 3, r * 1.9, r * 1.44, 10), {
            fill: q.col(s < 0 ? "flow" : "key", "soft"),
            p,
            shade: 0,
          });
        q.text(V(o, lab, t), x, py + 58, { s: 34, p: clamp(a * 2 - 1), halo: 8 });
        g.restore();
      });
    },
    spots: () => ["left", "right"],
    touch: () => ["left", "right"],
    /* 点一个盘子：加一块；加到五块就清空 */
    poke: (o, key, t) => ({ prop: key, to: V(o, key, t) > 4.5 ? 0 : Math.round(V(o, key, t)) + 1 }),
    moving(o, t) {
      return Math.abs(o.sim.a(t + 0.1) - o.sim.a(t)) > 0.002;
    },
  });

  /* ═════ 曲线：把“越……越……”画出来。draw 画到几成 · x 让点走到哪 ═════
   * curve 写算式，如 "x/(1-x)"；算式里的字母放进 params，就成了可拧的旋钮 */
  const parse = src => {
    let i = 0;
    const s = String(src).replace(/\s+/g, ""),
      F = {
        sqrt: Math.sqrt,
        exp: Math.exp,
        log: Math.log,
        sin: Math.sin,
        cos: Math.cos,
        abs: Math.abs,
        min: Math.min,
        max: Math.max,
        pow: Math.pow,
        acos: x => Math.acos(clamp(x, -1, 1)),
        asin: x => Math.asin(clamp(x, -1, 1)),
        atan: Math.atan,
        tan: Math.tan,
        tanh: Math.tanh,
        round: Math.round,
        floor: Math.floor,
        sign: Math.sign,
      },
      NUM = { pi: Math.PI, e: Math.E };
    const sum = () => {
        let a = mul();
        while (s[i] === "+" || s[i] === "-") {
          const o = s[i++],
            b = mul(),
            c = a;
          a = o === "+" ? e => c(e) + b(e) : e => c(e) - b(e);
        }
        return a;
      },
      mul = () => {
        let a = un();
        /* “2x”“3(x+1)”这种省了乘号的，也认 */
        while (s[i] === "*" || s[i] === "/" || (i < s.length && /[a-zA-Z_(]/.test(s[i]))) {
          const o = s[i] === "*" || s[i] === "/" ? s[i++] : "*",
            b = un(),
            c = a;
          a = o === "*" ? e => c(e) * b(e) : e => c(e) / b(e);
        }
        return a;
      },
      pw = () => {
        const a = at();
        if (s[i] === "^") {
          i++;
          const b = un();
          return e => Math.pow(a(e), b(e));
        }
        return a;
      },
      /* 负号排在乘方后面算：-x^2 是 -(x^2) */
      un = () => {
        if (s[i] === "-") {
          i++;
          const a = un();
          return e => -a(e);
        }
        return pw();
      };
    const at = () => {
      if (s[i] === "(") {
        i++;
        const a = sum();
        i++;
        return a;
      }
      const n = s.slice(i).match(/^\d*\.?\d+/);
      if (n) {
        i += n[0].length;
        const v = +n[0];
        return () => v;
      }
      const w = s.slice(i).match(/^[a-zA-Z_]\w*/);
      if (!w) throw new Error("算式看不懂：" + src);
      i += w[0].length;
      if (s[i] === "(" && F[w[0]]) {
        i++;
        const g = [sum()];
        while (s[i] === ",") {
          i++;
          g.push(sum());
        }
        i++;
        return e => F[w[0]](...g.map(f => f(e)));
      }
      return e => (w[0] in e ? e[w[0]] : w[0] in NUM ? NUM[w[0]] : NaN);
    };
    const all = sum();
    if (i < s.length) throw new Error("算式看不懂：" + src); // 后面还剩一截没读完，别装作读懂了
    return all;
  };
  LE.parseExpr = parse;
  part("plot", {
    z: 1,
    grow: 1,
    pace: { draw: 2, x: 1.6 },
    tint: "flow",
    make(s) {
      const [xn, x0, x1] = s.x && s.x.length === 3 ? s.x : ["", 0, 1],
        [yn, y0, y1] = s.y && s.y.length === 3 ? s.y : ["", 0, 1],
        w = s.w || 820,
        h = s.h || 480;
      let f;
      try {
        f = parse(s.curve || "x");
      } catch (e) {
        f = () => NaN;
      }
      return {
        w: w + 120,
        h: h + 110,
        pw: w,
        ph: h,
        xn,
        x0,
        x1,
        yn,
        y0,
        y1,
        f,
        keep: ["x", "y"],
        pn: Object.keys(s.params || {}),
        props: Object.assign({ draw: 0, x: x0, dot: 0 }, s.params || {}),
      };
    },
    env(o, t, x) {
      const e = { x };
      for (const n of o.g.pn) e[n] = V(o, n, t);
      return e;
    },
    xy(o, t, x) {
      const g = o.g,
        y = g.f(this.env(o, t, x));
      return [
        -g.pw / 2 + 30 + ((x - g.x0) / (g.x1 - g.x0)) * g.pw,
        g.ph / 2 - 20 - clamp((y - g.y0) / (g.y1 - g.y0), -0.05, 1.06) * g.ph,
        y,
      ];
    },
    spots: () => ["dot"],
    box(o, key, t) {
      if (key !== "dot") return null;
      const p = this.xy(o, t, V(o, "x", t));
      return { x: p[0], y: p[1], w: 150, h: 130 };
    },
    draw(q, o, t, a) {
      const g = o.g,
        ox = -g.pw / 2 + 30,
        oy = g.ph / 2 - 20,
        p = ease.io(a);
      q.arrow(
        [
          [ox, oy],
          [ox + g.pw / 2, oy],
          [ox + g.pw + 26, oy],
        ],
        { p, rough: 0.6 },
      );
      q.arrow(
        [
          [ox, oy],
          [ox, oy - g.ph / 2],
          [ox, oy - g.ph - 26],
        ],
        { p, rough: 0.6 },
      );
      q.text(g.xn, ox + g.pw / 2, oy + 46, { s: 32, p: clamp(a * 2 - 1) });
      q.text(g.yn, ox + 18, oy - g.ph - 44, { s: 32, al: "left", p: clamp(a * 2 - 1) });
      const d = V(o, "draw", t),
        N = 90,
        pts = [];
      for (let i = 0; i <= N * d; i++) {
        const v = this.xy(o, t, lerp(g.x0, g.x1, i / N));
        if (isFinite(v[1])) {
          pts.push(v);
          if (v[2] > g.y1 * 1.05) break;
        }
      }
      if (pts.length > 1) q.line(pts, { c: V(o, "tint", t), w: 9, rough: 0 });
      const dt = V(o, "dot", t);
      if (dt > 0) {
        const v = this.xy(o, t, V(o, "x", t));
        q.line(
          [
            [v[0], oy],
            [v[0], v[1]],
          ],
          { w: 3.5, c: "mute", dash: [8, 10], a: dt, rough: 0 },
        );
        q.line(
          [
            [ox, v[1]],
            [v[0], v[1]],
          ],
          { w: 3.5, c: "mute", dash: [8, 10], a: dt, rough: 0 },
        );
        q.solid(Pen.oval(v[0], v[1], 17), { fill: "key", p: dt, shade: 4 });
        if (o.spec.read)
          q.tag(
            o.spec.read
              .replace("{x%}", Math.round(V(o, "x", t) * 100) + "%")
              .replace("{x}", +V(o, "x", t).toFixed(1))
              .replace("{y}", v[2] >= 10 ? Math.round(v[2]) : +v[2].toFixed(1)),
            clamp(v[0] - 40, ox + 130, ox + g.pw - 90),
            v[1] - 58,
            { c: "key", p: dt, s: 32 },
          );
      }
    },
  });

  /* ═════ 一群点：一百个里有几个。reveal 全部显色 · 类.show 只给这一类显色 · split 按类分开站 · 类.on 留下或请走 ═════ */
  part("dots", {
    z: 1,
    grow: 1,
    pace: { split: 1.8, reveal: 1.6, show: 1.3, on: 0.7 },
    make(s) {
      const gs = list(s.groups || { all: { n: s.n || 100 } }).map(([k, v]) =>
          Object.assign({ k, t: k, n: 10, tint: "mute" }, v),
        ),
        n = gs.reduce((a, g) => a + g.n, 0),
        C = Math.ceil(Math.sqrt(n * 1.6)),
        R = Math.ceil(n / C),
        z = clamp(760 / C, 16, 52),
        ds = [],
        order = [...Array(n).keys()],
        r = rng("点" + n);
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      /* 只有一两个的那一类，别让它落在边角：镜头推过去，才不会拍到半边空 */
      const inner = s =>
        Math.abs(((s % C) + 0.5) / C - 0.5) < 0.16 && Math.abs((Math.floor(s / C) + 0.5) / R - 0.5) < 0.16;
      let head = 0;
      for (const g of gs) {
        for (let i = head; g.n <= 3 && i < head + g.n; i++) {
          const j = order.findIndex((s, k) => k >= i && inner(s));
          if (j > i) [order[i], order[j]] = [order[j], order[i]];
        }
        head += g.n;
      }
      let c = 0,
        x = 0;
      const Z = z * 0.82;
      gs.forEach(g => {
        g.gc = Math.max(1, Math.ceil(Math.sqrt(g.n * 1.2)));
        g.gr = Math.ceil(g.n / g.gc);
        g.gw = Math.max(g.gc * Z, LE.measure(`${g.t} ${g.n}`, 34) + 10);
        g.cx = x + g.gw / 2;
        x += g.gw + 74;
      });
      gs.forEach(g => (g.cx -= (x - 74) / 2));
      const W = Math.max(C * z, x - 74) + 40,
        tall = Math.max(R * z, ...gs.map(g => g.gr * Z));
      gs.forEach(g => {
        const gc = g.gc;
        for (let i = 0; i < g.n; i++) {
          const s0 = order[c++];
          ds.push({
            g,
            a: [((s0 % C) - (C - 1) / 2) * z, (Math.floor(s0 / C) - (R - 1) / 2) * z],
            b: [
              g.cx + ((i % gc) - (gc - 1) / 2) * z * 0.82,
              (Math.floor(i / gc) - (Math.ceil(g.n / gc) - 1) / 2) * z * 0.82,
            ],
            d: r(),
          });
        }
      });
      const props = { reveal: 0, split: 0 };
      gs.forEach(g => {
        props[g.k + ".on"] = 1;
        props[g.k + ".show"] = 0;
      });
      return { w: W, h: tall + 110, gs, Z, ds, z, R, tight: C * z + 40, props };
    },
    spot(d, sp) {
      const u = ease.io(clamp(sp * 1.5 - d.d * 0.5));
      return [lerp(d.a[0], d.b[0], u), lerp(d.a[1], d.b[1], u) - 160 * u * (1 - u) * d.d];
    },
    box(o, key, t) {
      // 这一类此刻站在哪，盒子就在哪
      const g = o.g.gs.find(x => x.k === key);
      if (!g) return null;
      const sp = V(o, "split", t),
        P = o.g.ds.filter(d => d.g === g).map(d => this.spot(d, sp)),
        xs = P.map(p => p[0]),
        ys = P.map(p => p[1]),
        m = o.g.z,
        u = step(0.4, 0.9, sp), // 站开以后下面多一行字，盒子慢慢把它也包进来
        a = lerp(Math.min(...xs), Math.min(...xs, g.cx - g.gw / 2), u),
        b = lerp(Math.max(...xs), Math.max(...xs, g.cx + g.gw / 2), u),
        c = Math.min(...ys),
        e = Math.max(...ys) + 62 * u;
      return { x: (a + b) / 2, y: (c + e) / 2, w: b - a + m, h: e - c + m };
    },
    /* 没站开时只占中间一块，镜头可以凑近些 */
    span(o, t) {
      const u = step(0, 1, V(o, "split", t));
      return { x: 0, y: 0, w: lerp(o.g.tight, o.g.w, u), h: lerp(o.g.R * o.g.z + 40, o.g.h, u) };
    },
    /* 还散在人群里的时候，圈注是给每个点各画一个小圈 */
    ring(q, o, key, t, p) {
      const g = o.g.gs.find(x => x.k === key),
        sp = V(o, "split", t);
      if (!g || sp > 0.5 || g.n > 60) return false;
      o.g.ds
        .filter(d => d.g === g)
        .forEach((d, i) => {
          const s = this.spot(d, sp);
          q.line(Pen.oval(s[0], s[1], o.g.z * 0.62, o.g.z * 0.62, -2, 1.06), {
            c: "key",
            w: 5,
            p: clamp(p * 1.6 - (i / g.n) * 0.6),
            seed: i,
            rough: 1.4,
          });
        });
      return true;
    },
    draw(q, o, t, a, env) {
      const sp = V(o, "split", t),
        all = V(o, "reveal", t),
        z = o.g.z * 0.36;
      for (const d of o.g.ds) {
        const rv = Math.max(all, V(o, d.g.k + ".show", t)),
          p = clamp(a * 1.8 - d.d * 0.8),
          on = V(o, d.g.k + ".on", t) * env.lit(d.g.k);
        if (p <= 0 || on <= 0.02) continue;
        const [x, y] = this.spot(d, sp);
        q.fill(Pen.oval(x, y, z * ease.back(p)), { c: rv > d.d ? d.g.tint : "ink", a: on * (rv > d.d ? 1 : 0.78) });
      }
      for (const g of o.g.gs)
        q.text(`${g.t} ${g.n}`, g.cx, (g.gr * o.g.Z) / 2 + 34, {
          s: 34,
          c: g.tint === "mute" ? "ink" : g.tint,
          p: clamp(sp * 2 - 1),
          a: env.lit(g.k) * V(o, g.k + ".on", t),
          halo: 8,
        });
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
