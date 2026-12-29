/* Live Explainer v2 · 6/8 舞台和镜头
 * 一个世界、一台摄影机。每张台子只有一个取景框，在上面讲多久，镜头就停多久；换台子，它才走过去一次。 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, Pen } = LE;

  /* ───────── 镜头 ───────── */
  const fit = (b, asp) => [b.x, b.y, Math.max(b.w, b.h * asp)];
  /* 远距离移动时先拉高、再过去、再落下（van Wijk 的平滑缩放），看的人不会丢了方向 */
  function fly(p, q) {
    const R = 1.35,
      [x0, y0, w0] = p,
      [x1, y1, w1] = q,
      dx = x1 - x0,
      dy = y1 - y0,
      d2 = dx * dx + dy * dy;
    if (d2 < 1e-6 * w0 * w0) {
      const S = Math.abs(Math.log(w1 / w0)) / R;
      return { S, at: u => [x0 + dx * u, y0 + dy * u, w0 * Math.pow(w1 / w0, u)] };
    }
    const d = Math.sqrt(d2),
      R2 = R * R,
      b0 = (w1 * w1 - w0 * w0 + R2 * R2 * d2) / (2 * w0 * R2 * d),
      b1 = (w1 * w1 - w0 * w0 - R2 * R2 * d2) / (2 * w1 * R2 * d),
      r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0),
      r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1),
      S = (r1 - r0) / R,
      c0 = Math.cosh(r0);
    return {
      S,
      at: u => {
        const s = u * S,
          k = (w0 / (R2 * d)) * (c0 * Math.tanh(R * s + r0) - Math.sinh(r0));
        return [x0 + k * dx, y0 + k * dy, (w0 * c0) / Math.cosh(R * s + r0)];
      },
    };
  }
  LE.view = function (film, t, asp, calm) {
    const C = film.cam;
    let i = C.length - 1;
    while (i > 0 && C[i].a > t) i--;
    const see = (i, t) => {
      const c = C[i],
        goal = fit(c.box, asp),
        u = c.dur ? (t - c.a) / c.dur : 1;
      if (!i || u >= 1 || calm) return goal;
      return fly(see(i - 1, c.a), goal).at(ease.io(clamp(u)));
    };
    return see(i, t);
  };
  /* 镜头此刻停在哪张台子上；正在路上的，给出 0 到 1 的“在路上”程度 */
  LE.where = function (film, t) {
    const C = film.cam;
    let i = C.length - 1;
    while (i > 0 && C[i].a > t) i--;
    let go = 0;
    for (const c of C) if (c.dur) go = Math.max(go, Math.min(step(c.a - 0.05, c.a + 0.25, t), 1 - step(c.a + c.dur, c.a + c.dur + 0.35, t)));
    return { place: C[i].at, go: C[i].at ? go : 1 };
  };

  /* ───────── 聚光：没被照到的退暗，不消失 ───────── */
  LE.lit = function (film, id, key, t) {
    const F = film.focus;
    let i = F.length - 1;
    while (i > 0 && F[i].t > t) i--;
    const want = f => {
      if (!f.refs) return 1;
      for (const r of f.refs) {
        const j = r.indexOf("."),
          a = j < 0 ? r : r.slice(0, j),
          k = j < 0 ? null : r.slice(j + 1);
        if (a !== id) continue;
        if (!k || !key || key === k || (key.startsWith(k + ".") && !(f.flat && f.flat.has(id)))) return 1;
      }
      return 0.4; // 照样看得清，只是退到后面
    };
    return lerp(i ? want(F[i - 1]) : 1, want(F[i]), step(0, 0.45, t - F[i].t));
  };

  /* 别的台子上的东西，只从画面边上露出一角的，让它淡掉 */
  const peek = (b, v, fw, fh) => {
    const ox = Math.min(b.x + b.w / 2, v[0] + fw) - Math.max(b.x - b.w / 2, v[0] - fw),
      oy = Math.min(b.y + b.h / 2, v[1] + fh) - Math.max(b.y - b.h / 2, v[1] - fh);
    if (ox <= 0 || oy <= 0) return 0;
    const see = Math.max((ox * oy) / (b.w * b.h || 1), (ox * oy) / (4 * fw * fh));
    return step(0.5, 0.86, see);
  };

  /* ───────── 舞台 ───────── */
  class Stage {
    constructor(canvas, theme = "paper") {
      this.cv = canvas;
      this.g = canvas.getContext("2d");
      this.th =
        typeof theme === "object" ? Object.assign({}, LE.themes.paper, theme) : LE.themes[theme] || LE.themes.paper;
      this.pen = new Pen(this.g, this.th);
      this.sp = new Map();
      this.calm = false;
      this.w = this.h = 0;
    }
    size(w, h, dpr = 1, safe) {
      this.w = w;
      this.h = h;
      this.d = dpr;
      this.cv.width = Math.round(w * dpr);
      this.cv.height = Math.round(h * dpr);
      this.safe = safe || { x: 0, y: 0, w, h };
      return this;
    }
    /* 上百个小人每帧重画太慢，先画成小图再盖章 */
    stamp(who, tint, px) {
      const s = Math.max(12, Math.ceil(px / 6) * 6),
        key = who + tint + s;
      if (this.sp.has(key)) return this.sp.get(key);
      const c = document.createElement("canvas");
      c.width = c.height = Math.ceil(s * 1.5);
      const g = c.getContext("2d");
      g.translate(c.width / 2, c.height / 2);
      g.scale(s / 100, s / 100);
      const q = new Pen(g, this.th),
        f = LE.glyphs[who];
      f ? f(q, tint, 1, 0) : q.text(who, 0, 4, { s: 84, wt: 400 });
      this.sp.set(key, c);
      return c;
    }
    render(film, t) {
      const g = this.g,
        q = this.pen,
        sf = this.safe,
        v = LE.view(film, t, sf.w / sf.h, this.calm),
        s = sf.w / v[2];
      let jx = 0,
        jy = 0;
      for (const j of film.jolts || []) {
        const d = t - j;
        if (d >= 0 && d < 0.8) {
          const a = 13 * Math.exp(-d * 6);
          jx += a * Math.sin(d * 58);
          jy += a * Math.cos(d * 47);
        }
      }
      const cx = sf.x + sf.w / 2 + jx,
        cy = sf.y + sf.h / 2 + jy;
      this.v = { x: v[0], y: v[1], s, cx, cy };
      g.setTransform(this.d, 0, 0, this.d, 0, 0);
      this.paper(v, s, cx, cy);
      const halfW = Math.max(cx, this.w - cx) / s,
        halfH = Math.max(cy, this.h - cy) / s;
      const list = film.order
          .map(o => ({ o, z: o.z, over: false }))
          .concat(film.order.filter(o => o.part.over).map(o => ({ o, z: o.z - (o.part.z || 0) + o.part.overZ, over: true })))
          .sort((a, b) => a.z - b.z),
        now = LE.where(film, t),
        fw = sf.w / s / 2,
        fh = sf.h / s / 2;
      for (const { o, over } of list) {
        const m = o.morph && t >= o.morph.t && t < o.morph.t + o.morph.dur ? o.morph : null;
        let a = o.tr.appear.at(t);
        if (a <= 0) continue;
        const p = o.pos.at(t),
          k = o.k * o.tr.scale.at(t),
          b = o.part.reach && o.path ? o.part.reach(o) : LE.box(film, o.id, t);
        if (
          b &&
          (Math.abs(b.x - v[0]) > halfW + b.w / 2 + 160 * o.k || Math.abs(b.y - v[1]) > halfH + b.h / 2 + 160 * o.k)
        )
          continue;
        let al = o.sk && o.tr.ink ? 1 : LE.lit(film, o.id, null, t);
        if (b && o.scene.place !== now.place && now.go < 1) al *= lerp(o.is === "wire" && o.scene.place.deep <= now.place.deep ? 0 : peek(b, v, fw, fh), 1, now.go); // 钻进来以后，外面的线只剩半截，不如不画
        if (al <= 0.004) continue;
        const env = {
          film,
          t,
          z: (k * film.fw) / v[2], // 这样东西此刻在屏上有多大：1 是平时，钻进去看就好几倍
          lit: key => LE.lit(film, o.id, key, t),
          mf: null,
          sprite: (q, who, x, y, tint, a) => {
            const z = 36,
              im = this.stamp(who, tint, z * k * s * this.d);
            g.globalAlpha = al * a;
            g.drawImage(im, x - z * 0.75, y - z * 0.75, z * 1.5, z * 1.5);
            g.globalAlpha = al;
          },
        };
        const out = film.order.find(
          x => x.morph && x.morph.from === o && t >= x.morph.t && t < x.morph.t + x.morph.dur,
        );
        if (out) al *= 1 - step(0.08, 0.5, (t - out.morph.t) / out.morph.dur);
        let sx = 0;
        for (const h of o.shakes || []) {
          const d = t - h;
          if (d >= 0 && d < 0.8) sx += 15 * Math.exp(-d * 5.5) * Math.sin(d * 44);
        }
        g.save();
        g.translate(cx - v[0] * s, cy - v[1] * s);
        g.scale(s, s);
        g.globalAlpha = al;
        if (o.part.world) g.scale(k, k);
        else {
          if (m) {
            const u = (t - m.t) / m.dur,
              src = m.from,
              loc = b => b && { x: (b.x - p[0]) / k, y: (b.y - p[1]) / k, w: b.w / k, h: b.h / k };
            if (o.part.keys) {
              /* 先认字，再认名字：写着同样字的，就是同一样东西，哪怕它换了一层 */
              const bx = {},
                said = Object.fromEntries(Object.entries(o.g.alias || {}).map(([w, k]) => [k, w]));
              for (const key of o.part.keys(o)) {
                const twin = (src.g.alias || {})[said[key]] || key;
                if (src.part.box && src.part.box(src, twin, t)) bx[key] = loc(LE.box(film, src.id + "." + twin, t));
              }
              bx.root = loc(
                (src.part.box && src.part.box(src, "body", t) && LE.box(film, src.id + ".body", t)) ||
                  LE.box(film, src.id, t),
              );
              env.mf = { u, boxes: bx };
              g.translate(p[0], p[1]);
            } else {
              const f = LE.box(film, src.id, t),
                e = ease.io(clamp(u));
              g.globalAlpha = al * step(0.15, 0.7, u);
              g.translate(lerp(f.x, p[0], e), lerp(f.y, p[1], e));
              const z = lerp(f.w / (b.w || 1), 1, e);
              g.scale(z, z);
            }
          } else g.translate(p[0] + sx * k, p[1]);
          g.scale(k, k);
        }
        o.part[over ? "over" : "draw"](q, o, t, a, env);
        if (o.cap && !over) LE.sketch.drawCaption(q, o, t);
        g.restore();
      }
      g.save();
      g.translate(cx - v[0] * s, cy - v[1] * s);
      g.scale(s, s);
      for (const m of film.marks) {
        // 圈一下，手画的
        if (t < m.t || t > m.end + 0.35) continue;
        const b = LE.box(film, m.ref, t),
          r = LE.find(film, m.ref);
        if (!b || r.o.tr.appear.at(t) <= 0) continue;
        const k = r.o.scene.place.k,
          p = ease.io(clamp((t - m.t) / 0.5)),
          a = 1 - step(0, 0.35, t - m.end),
          w = b.w / k,
          h = b.h / k;
        g.save();
        g.translate(b.x, b.y);
        g.scale(k, k);
        g.globalAlpha = a;
        const sd = LE.hash(m.ref) % 50;
        if (m.style === "ring" && r.key && r.o.part.ring) {
          g.save();
          const o = r.o,
            P = o.pos.at(t),
            kk = (o.k * o.tr.scale.at(t)) / k;
          g.translate((P[0] - b.x) / k, (P[1] - b.y) / k);
          g.scale(kk, kk);
          const done = o.part.ring(q, o, r.key, t, p);
          g.restore();
          if (done) {
            g.restore();
            continue;
          }
        }
        if (m.style === "under" || (m.style === "ring" && (w > 560 || h > 420)))
          q.line(Pen.curve([-w / 2, h / 2 + 10], [w / 2, h / 2 + 7], -Math.min(0.03, 9 / w)), {
            c: "key",
            w: 9,
            p,
            seed: sd,
            rough: 2.4,
          });
        else if (m.style === "cross") {
          q.line(
            [
              [-w * 0.46, -h * 0.42],
              [w * 0.46, h * 0.42],
            ],
            { c: "bad", w: 11, p: clamp(p * 2), seed: sd },
          );
          q.line(
            [
              [w * 0.46, -h * 0.42],
              [-w * 0.46, h * 0.42],
            ],
            { c: "bad", w: 11, p: clamp(p * 2 - 1), seed: sd + 3 },
          );
        } else {
          const bare = r.o.is === "thing" && !r.o.g.lab; // 没带名字的小图形，圈贴紧一点，别压到它脚下的字
          q.line(Pen.oval(0, 0, bare ? w * 0.54 : w * 0.56 + 26, bare ? h * 0.54 : h * 0.57 + 22, -2.2, 1.09), {
            c: "key",
            w: bare ? 6 : 8,
            p,
            seed: sd,
            rough: bare ? 2 : 3.4,
          });
        }
        g.restore();
      }
      g.restore();
      /* 镜头推近时，大东西会有一截伸到字幕底下：那一条蒙上一层纸，字才读得清 */
      const y0 = sf.y + sf.h - 14;
      if (this.h - y0 > 48) {
        g.fillStyle = this.sheet;
        for (let y = y0; y < this.h; y += 4) {
          g.globalAlpha = 0.92 * step(0, 26, y - y0);
          g.fillRect(0, y, this.w, 4);
        }
        g.globalAlpha = 1;
      }
    }
    /* 纸面上的点跟着世界走，镜头一动就看得出来 */
    paper(v, s, cx, cy) {
      const g = this.g,
        w = this.w,
        h = this.h,
        r = g.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.hypot(w, h) * 0.62);
      r.addColorStop(0, this.th.bg0);
      r.addColorStop(1, this.th.bg1);
      g.fillStyle = this.sheet = r;
      g.fillRect(0, 0, w, h);
      let gap = 60;
      while (gap * s < 24) gap *= 2;
      while (gap * s > 52) gap /= 2;
      const px = gap * s,
        ox = (((cx - v[0] * s) % px) + px) % px,
        oy = (((cy - v[1] * s) % px) + px) % px,
        z = clamp(px / 20, 1.2, 2.2);
      g.fillStyle = this.th.dot;
      for (let y = oy - px; y < h + px; y += px) for (let x = ox - px; x < w + px; x += px) g.fillRect(x, y, z, z);
    }
    /* 屏幕上的一点，落在谁身上 */
    hit(film, x, y, t, id) {
      const V = this.v,
        wx = V.x + (x - V.cx) / V.s,
        wy = V.y + (y - V.cy) / V.s,
        o = film.objs.get(id);
      const taps = o && (o.part.touch || o.part.keys);
      if (!taps) return null;
      for (const key of taps(o)) {
        const b = LE.box(film, id + "." + key, t);
        if (b && Math.abs(wx - b.x) < b.w / 2 + 8 && Math.abs(wy - b.y) < b.h / 2 + 8) return key;
      }
      return null;
    }
  }
  LE.Stage = Stage;
  LE.useCanvasMeasure = () => {
    const g = document.createElement("canvas").getContext("2d"),
      m = new Map();
    LE.measure = (s, px) => {
      let w = m.get(s);
      if (w == null) {
        g.font = `700 100px ${LE.font}`;
        w = g.measureText(s).width / 100;
        m.set(s, w);
      }
      return w * px;
    };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
