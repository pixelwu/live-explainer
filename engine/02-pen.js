/* Live Explainer v2 · 2/8 画笔
 * 纸面、墨线、少量颜色。颜色按意思取名，不按色相取名：一种颜色在全片只说一件事。
 *   key  橙  现在该看的、正在走的      flow 蓝  在流动的东西（水、流量、钱）
 *   bad  红  出问题                    ok   绿  成立、堵住、通过
 *   ink  墨  其余一切                  mute 灰  退到后面的
 *   lead 铅笔 线稿上还没讲到的：线细、没底色，形状和名字都看得见。q.lead = 1 时，画什么都是铅笔 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp } = LE;

  LE.themes = {
    paper: {
      bg0: "#FCF9F2",
      bg1: "#F0E8D9",
      dot: "rgba(92,72,38,.20)",
      shade: "rgba(84,62,26,.13)",
      card: "#FFFDF8",
      ink: "#2A251F",
      mute: "#8D8474",
      lead: "#AFA592",
      key: "#E8800C",
      flow: "#2F80C4",
      bad: "#D5402B",
      ok: "#1D8A60",
      soft: { ink: "#EFE8DA", mute: "#F1ECE1", key: "#FCE3BE", flow: "#CFE5F6", bad: "#F9D5CD", ok: "#CBEBDC" },
      word: { ink: "#2A251F", mute: "#786F60", lead: "#85796A", key: "#A25400", flow: "#1D5C94", bad: "#B22E1B", ok: "#126846" },
    },
    night: {
      bg0: "#18181A",
      bg1: "#111113",
      dot: "rgba(255,255,255,.08)",
      shade: "rgba(0,0,0,.45)",
      card: "#222225",
      ink: "#ECEAE4",
      mute: "#96969C",
      lead: "#606066",
      key: "#F2A649",
      flow: "#63A9E8",
      bad: "#F26D5B",
      ok: "#4DC492",
      soft: { ink: "#2C2C30", mute: "#252528", key: "#40321E", flow: "#1E3347", bad: "#472522", ok: "#1C3B2F" },
      word: { ink: "#ECEAE4", mute: "#A8A8AE", lead: "#82828A", key: "#F7BA6B", flow: "#8BC2F2", bad: "#F78E80", ok: "#78D6AE" },
    },
  };
  LE.font = '"PingFang SC","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei","Hiragino Sans GB",system-ui,sans-serif';

  /* 平滑的伪随机：同一条线每一帧抖得一模一样，画面不会“沸腾” */
  const lat = (i, s) => {
    let h = Math.imul(i ^ (s * 374761393), 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5;
  };
  const wob = (x, s) => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f);
    return lerp(lat(i, s), lat(i + 1, s), u);
  };

  class Pen {
    constructor(ctx, theme) {
      this.c = ctx;
      this.th = theme;
      this.lead = 0;
      this.dash = null;
    }
    col(r, kind) {
      const th = this.th;
      if (kind) return (th[kind] && th[kind][r]) || r;
      return th[r] || r;
    }

    /* —— 形状都先变成一串点，线条才能“画到一半” —— */
    static rect(x, y, w, h, r = 16) {
      r = Math.min(r, w / 2, h / 2);
      const p = [],
        arc = (cx, cy, a) => {
          for (let i = 0; i <= 4; i++) {
            const t = a + ((i / 4) * Math.PI) / 2;
            p.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
          }
        };
      const edge = (x0, y0, x1, y1) => {
        const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 42));
        for (let i = 1; i < n; i++) p.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)]);
      };
      const a = x - w / 2,
        b = y - h / 2,
        c = x + w / 2,
        d = y + h / 2;
      arc(a + r, b + r, Math.PI);
      edge(a + r, b, c - r, b);
      arc(c - r, b + r, -Math.PI / 2);
      edge(c, b + r, c, d - r);
      arc(c - r, d - r, 0);
      edge(c - r, d, a + r, d);
      arc(a + r, d - r, Math.PI / 2);
      edge(a, d - r, a, b + r);
      return p;
    }
    /* 只给几个角的多边形：角上各补两个点、长边切成小段，描边才不会把它抹圆，底色和墨线也对得上 */
    static poly(v, r = 9) {
      const p = [],
        n = v.length;
      for (let i = 0; i < n; i++) {
        const a = v[i],
          b = v[(i + 1) % n],
          d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          m = Math.min(r / d, 0.3),
          k = Math.max(1, Math.round((d * (1 - 2 * m)) / 42));
        p.push(a);
        for (let j = 0; j <= k; j++) {
          const u = lerp(m, 1 - m, j / k);
          p.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u)]);
        }
      }
      return p;
    }
    static oval(x, y, rx, ry = rx, a0 = -Math.PI / 2, turn = 1) {
      const n = Math.max(14, Math.round((rx + ry) / 7)),
        p = [];
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2 * turn;
        p.push([x + rx * Math.cos(a), y + ry * Math.sin(a)]);
      }
      return p;
    }
    static curve(a, b, bend = 0, n = 18) {
      const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * bend,
        my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend,
        p = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          u = 1 - t;
        p.push([u * u * a[0] + 2 * u * t * mx + t * t * b[0], u * u * a[1] + 2 * u * t * my + t * t * b[1]]);
      }
      return p;
    }
    static drop(a, b, n = 18) {
      const m = (a[1] + b[1]) / 2,
        p = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          u = 1 - t;
        p.push([
          u * u * u * a[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * b[0],
          u * u * u * a[1] + 3 * u * u * t * m + 3 * u * t * t * m + t * t * t * b[1],
        ]);
      }
      return p;
    }

    /* 墨线：p 是画到几成 */
    line(pts, { c = "ink", w = 5, p = 1, close = false, seed = 1, rough = 1.3, dash = null, a = 1 } = {}) {
      if (p <= 0 || pts.length < 2) return;
      if (this.lead) {
        c = "lead";
        w = Math.max(2.4, w * 0.52);
        dash = dash || this.dash;
      }
      const g = this.c,
        q = close ? pts.concat([pts[0]]) : pts;
      const r = rough
        ? q.map((v, i) =>
            close && i === q.length - 1
              ? null
              : [v[0] + wob(i * 0.41, seed) * 2 * rough, v[1] + wob(i * 0.41, seed + 57) * 2 * rough],
          )
        : q.slice();
      if (rough && close) r[r.length - 1] = r[0];
      let len = null,
        cut = 1e12;
      if (p < 1) {
        len = 0;
        for (let i = 1; i < r.length; i++) len += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
        cut = len * p;
      }
      g.save();
      if (a < 1) g.globalAlpha *= a;
      g.strokeStyle = this.col(c);
      g.lineWidth = w;
      g.lineCap = "round";
      g.lineJoin = "round";
      if (dash) g.setLineDash(dash);
      g.beginPath();
      g.moveTo(r[0][0], r[0][1]);
      let go = 0;
      for (let i = 1; i < r.length; i++) {
        const d = p < 1 ? Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) : 0;
        if (go + d > cut) {
          const u = (cut - go) / d;
          g.lineTo(lerp(r[i - 1][0], r[i][0], u), lerp(r[i - 1][1], r[i][1], u));
          break;
        }
        go += d;
        if (i < r.length - 1 && p >= 1)
          g.quadraticCurveTo(r[i][0], r[i][1], (r[i][0] + r[i + 1][0]) / 2, (r[i][1] + r[i + 1][1]) / 2);
        else g.lineTo(r[i][0], r[i][1]);
      }
      if (close && p >= 1) g.closePath();
      g.stroke();
      g.restore();
    }
    fill(pts, { c = "card", a = 1, dx = 0, dy = 0, any = false } = {}) {
      if (a <= 0 || (this.lead && !any)) return;
      const g = this.c;
      g.save();
      g.globalAlpha *= a;
      g.fillStyle = this.col(c);
      g.beginPath();
      pts.forEach((v, i) => (i ? g.lineTo(v[0] + dx, v[1] + dy) : g.moveTo(v[0] + dx, v[1] + dy)));
      g.closePath();
      g.fill();
      g.restore();
    }
    /* 一块有厚度的东西：影子 → 底色 → 墨线。出场时线先走完，颜色再涌上来 */
    solid(pts, { fill = "card", c = "ink", w = 5, p = 1, seed = 1, dash = null, shade = 7, a = 1, rough } = {}) {
      if (p <= 0) return;
      if (pts.length < 12) pts = Pen.poly(pts);
      const f = clamp((p - 0.45) / 0.45);
      if (shade && f > 0) this.fill(pts, { c: this.th.shade, a: f * a, dx: shade * 0.6, dy: shade });
      if (fill) this.fill(pts, { c: fill, a: f * a });
      this.line(pts, { c, w, p: clamp(p / 0.7), close: true, seed, dash, a, rough });
    }
    text(
      s,
      x,
      y,
      { s: size = 36, c = "ink", al = "center", wt = 700, p = 1, halo = 0, max = 0, a = 1, lh = 1.32 } = {},
    ) {
      s = String(s == null ? "" : s);
      if (!s || p <= 0 || a <= 0) return;
      if (this.lead) {
        c = "lead";
        wt = Math.min(wt, 600);
      }
      const g = this.c,
        lines = max ? LE.wrap(s, size, max) : s.split("\n");
      g.save();
      if (a < 1) g.globalAlpha *= a;
      g.font = `${wt} ${size}px ${LE.font}`;
      g.textAlign = al;
      g.textBaseline = "middle";
      g.fillStyle = this.col(c, "word");
      const total = lines.reduce((n, l) => n + l.length, 0);
      let left = p >= 1 ? 1e9 : total * p;
      const y0 = y - ((lines.length - 1) * size * lh) / 2 + size * 0.04;
      lines.forEach((l, i) => {
        if (left <= 0) return;
        let show = l;
        if (left < l.length) {
          const full = g.measureText(l).width;
          show = l.slice(0, Math.ceil(left));
          if (al === "center") {
            g.textAlign = "left";
            this._t(show, x - full / 2, y0 + i * size * lh, halo);
            g.textAlign = al;
            left = 0;
            return;
          }
        }
        left -= l.length;
        this._t(show, x, y0 + i * size * lh, halo);
      });
      g.restore();
    }
    _t(s, x, y, halo) {
      const g = this.c;
      if (halo) {
        g.lineJoin = "round";
        g.lineWidth = halo;
        g.strokeStyle = this.th.bg0;
        g.strokeText(s, x, y);
      }
      g.fillText(s, x, y);
    }
    /* 带底色的小字条，压在线上也看得清 */
    tag(s, x, y, { s: size = 28, c = "ink", p = 1, fill = null, w = 3.5, pad = 16 } = {}) {
      if (p <= 0) return;
      const tw = LE.measure(s, size) + pad * 2,
        th = size * 1.62,
        k = LE.ease.back(clamp(p));
      const g = this.c;
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      this.solid(Pen.rect(0, 0, tw, th, th / 2), {
        fill: fill || this.col(c, "soft"),
        c,
        w,
        shade: 4,
        seed: LE.hash(s) % 97,
      });
      this.text(s, 0, 0, { s: size, c });
      g.restore();
    }
    head(pts, { c = "ink", s = 19, a = 1 } = {}) {
      const n = pts.length,
        b = pts[n - 1],
        q = pts[Math.max(0, n - 2)],
        an = Math.atan2(b[1] - q[1], b[0] - q[0]);
      const f = d => [b[0] - s * Math.cos(an + d), b[1] - s * Math.sin(an + d)];
      this.fill([b, f(0.46), [b[0] - s * 0.68 * Math.cos(an), b[1] - s * 0.68 * Math.sin(an)], f(-0.46)], {
        c: this.lead ? "lead" : c,
        a,
        any: true,
      });
    }
    arrow(pts, o = {}) {
      const p = o.p == null ? 1 : o.p;
      if (p <= 0) return;
      let q = pts;
      if (p < 1) {
        const n = (pts.length - 1) * p,
          i = Math.floor(n),
          u = n - i;
        q = pts.slice(0, i + 1);
        if (i + 1 < pts.length) q.push([lerp(pts[i][0], pts[i + 1][0], u), lerp(pts[i][1], pts[i + 1][1], u)]);
      }
      if (q.length < 2) return;
      const e = q[q.length - 1],
        d = q[q.length - 2],
        l = Math.hypot(e[0] - d[0], e[1] - d[1]) || 1,
        size = (o.hs || 20) * (this.lead ? 0.8 : 1),
        back = Math.min(l * 0.9, size * 0.45),
        tail = q.slice(0, -1).concat([[e[0] - ((e[0] - d[0]) / l) * back, e[1] - ((e[1] - d[1]) / l) * back]]);
      this.line(tail, Object.assign({}, o, { p: 1 }));
      if (o.head !== false) this.head(q, { c: o.c || "ink", s: size });
    }
    glow(x, y, r, c, a = 1) {
      if (a <= 0) return;
      const g = this.c,
        q = g.createRadialGradient(x, y, 0, x, y, r),
        k = this.col(c);
      g.save();
      g.globalAlpha *= a;
      q.addColorStop(0, k);
      q.addColorStop(0.35, k + "88");
      q.addColorStop(1, k + "00");
      g.fillStyle = q;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
      g.restore();
    }
  }
  LE.Pen = Pen;
  LE.wob = wob;

  /* ───────── 小图形 ─────────
   * 画在 100×100 的格子里。没有的东西直接写一个 emoji，也能用。 */
  const R = Pen.rect,
    O = Pen.oval;
  LE.glyphs = {
    dot: (q, c, p, t) => {
      q.fill(O(0, 34, 26, 7), { c: q.th.shade, a: p });
      q.solid(O(0, 0, 30), { fill: q.col(c), c: "ink", w: 5, p, shade: 0 });
      q.fill(O(-9, -5, 3.6), { c: "ink", a: p });
      q.fill(O(9, -5, 3.6), { c: "ink", a: p });
    },
    factory: (q, c, p) => {
      q.solid([[-46, 42], [-46, -4], [-22, -20], [-22, -4], [2, -20], [2, -4], [16, -4], [18, -44], [34, -44], [36, 42]], { fill: q.col(c, "soft"), p });
      for (const x of [-32, -10, 12]) q.solid(R(x, 18, 12, 14, 2), { p, shade: 0, w: 4 });
    },
    truck: (q, c, p) => {
      q.solid([[14, -14], [32, -14], [46, 6], [46, 26], [14, 26]], { p });
      q.solid(R(-17, -2, 62, 56, 5), { fill: q.col(c, "soft"), p });
      for (const x of [-28, 28]) q.solid(O(x, 29, 11), { p, shade: 0 });
    },
    crowd: (q, c, p) => {
      for (const [x, y, z] of [[-27, -6, 0.72], [27, -6, 0.72], [0, 8, 0.86]]) {
        q.solid([[-25, 42], [-23, 12], [-12, -2], [12, -2], [23, 12], [25, 42]].map(m => [x + m[0] * z, y + m[1] * z]), { fill: q.col(c, "soft"), p, shade: 0 });
        q.solid(O(x, y - 23 * z, 18 * z), { p, shade: 0 });
      }
    },
    horn: (q, c, p) => {
      q.line([[-20, 10], [-12, 38]], { w: 9, p });
      q.solid([[-34, -12], [-12, -12], [24, -36], [24, 34], [-12, 12], [-34, 12]], { fill: q.col(c, "soft"), p });
      for (const [a, b] of [[[34, -18], [46, -26]], [[37, -1], [50, -1]], [[34, 16], [46, 24]]]) q.line([a, b], { c, w: 5, p });
    },
    chart: (q, c, p) => {
      [[-26, 22, 28], [0, 8, 56], [26, -5, 82]].forEach(([x, y, h]) => q.solid(R(x, y, 19, h, 3), { fill: q.col(c, "soft"), p, shade: 0 }));
      q.line([[-46, 38], [46, 38]], { p });
    },
    flag: (q, c, p) => {
      q.solid([[-26, -40], [36, -34], [20, -17], [36, 0], [-26, -4]], { fill: q.col(c, "soft"), p });
      q.line([[-27, -44], [-27, 44]], { w: 7, p });
    },
    bag: (q, c, p) => {
      q.solid(R(0, 12, 70, 62, 7), { fill: q.col(c, "soft"), p });
      q.line([[-17, -8], [-16, -36], [0, -44], [16, -36], [17, -8]], { p });
    },
    person: (q, c, p) => {
      q.solid(
        [
          [-26, 44],
          [-24, 12],
          [-12, -2],
          [12, -2],
          [24, 12],
          [26, 44],
        ],
        { fill: q.col(c, "soft"), p },
      );
      q.solid(O(0, -24, 19), { fill: "card", p, shade: 0 });
    },
    bot: (q, c, p) => {
      q.line(
        [
          [0, -44],
          [0, -56],
        ],
        { p },
      );
      q.fill(O(0, -58, 5), { c, a: p });
      q.solid(R(0, -22, 50, 40, 9), { fill: q.col(c, "soft"), p });
      q.fill(R(-11, -23, 9, 11, 3), { c, a: p });
      q.fill(R(11, -23, 9, 11, 3), { c, a: p });
      q.solid(R(0, 23, 42, 40, 8), { fill: q.col(c, "soft"), p, shade: 0 });
    },
    phone: (q, c, p) => {
      q.solid(R(0, 0, 50, 90, 11), { p });
      q.fill(R(0, -5, 38, 62, 4), { c: q.col(c, "soft"), a: p });
      q.line(
        [
          [-6, 36],
          [6, 36],
        ],
        { w: 4, p },
      );
    },
    box: (q, c, p) => {
      q.solid(R(0, 6, 82, 66, 6), { fill: q.col(c, "soft"), p });
      q.line(
        [
          [-41, -8],
          [41, -8],
        ],
        { p },
      );
      q.line(
        [
          [0, -27],
          [0, -8],
        ],
        { w: 9, c, p },
      );
    },
    shop: (q, c, p) => {
      q.solid(R(0, 16, 86, 62, 4), { p });
      q.solid(
        [
          [-50, -14],
          [-40, -42],
          [40, -42],
          [50, -14],
        ],
        { fill: q.col(c, "soft"), p, shade: 0 },
      );
      q.line(
        [
          [-20, -42],
          [-25, -14],
        ],
        { w: 3.5, p },
      );
      q.line(
        [
          [20, -42],
          [25, -14],
        ],
        { w: 3.5, p },
      );
      q.solid(R(0, 27, 26, 40, 3), { fill: q.col(c, "soft"), p, shade: 0, w: 4 });
    },
    server: (q, c, p) =>
      [-28, 0, 28].forEach((y, i) => {
        q.solid(R(0, y, 84, 24, 5), { p, shade: i === 2 ? 7 : 0 });
        q.fill(O(-28, y, 4.5), { c, a: p });
        q.line(
          [
            [-10, y],
            [28, y],
          ],
          { w: 3.5, c: "mute", p },
        );
      }),
    bottle: (q, c, p) => {
      q.solid(
        [
          [-10, -46],
          [10, -46],
          [10, -24],
          [22, -8],
          [22, 44],
          [-22, 44],
          [-22, -8],
          [-10, -24],
        ],
        { p },
      );
      q.fill(R(0, 14, 40, 26, 3), { c, a: p });
      q.line(
        [
          [-11, -38],
          [11, -38],
        ],
        { c, w: 7, p },
      );
    },
    tissue: (q, c, p) => {
      q.solid(
        [
          [-14, -14],
          [-20, -44],
          [0, -34],
          [18, -48],
          [14, -14],
        ],
        { p, shade: 0 },
      );
      q.solid(R(0, 14, 88, 52, 8), { fill: q.col(c, "soft"), p });
      q.line(
        [
          [-20, -8],
          [20, -8],
        ],
        { w: 7, p },
      );
    },
    pot: (q, c, p) => {
      q.solid(
        [
          [-42, -10],
          [42, -10],
          [34, 38],
          [-34, 38],
        ],
        { fill: q.col(c, "soft"), p },
      );
      q.line(
        [
          [-54, -10],
          [54, -10],
        ],
        { w: 7, p },
      );
      [-18, 0, 18].forEach((x, i) =>
        q.line(
          [
            [x, -22],
            [x + 5, -31],
            [x - 3, -40],
            [x + 3, -50],
          ],
          { w: 3.5, c: "mute", p, seed: i },
        ),
      );
    },
    leaf: (q, c, p) => {
      q.solid(
        [
          [0, 46],
          [-30, 16],
          [-28, -20],
          [0, -46],
          [28, -20],
          [30, 16],
        ],
        { fill: q.col(c, "soft"), p },
      );
      q.line(
        [
          [0, 46],
          [0, -22],
        ],
        { w: 4, p },
      );
      q.line(
        [
          [0, 14],
          [-15, -2],
        ],
        { w: 3.5, p },
      );
      q.line(
        [
          [0, 4],
          [15, -12],
        ],
        { w: 3.5, p },
      );
    },
    flame: (q, c, p) => {
      q.solid(
        [
          [0, 44],
          [-28, 26],
          [-28, -2],
          [-10, -20],
          [-6, -46],
          [14, -22],
          [28, 0],
          [26, 28],
        ],
        { fill: q.col(c, "soft"), c, p },
      );
      q.fill(
        [
          [0, 38],
          [-13, 24],
          [-8, 8],
          [2, -6],
          [13, 12],
          [12, 28],
        ],
        { c, a: p },
      );
    },
    cup: (q, c, p) => {
      q.solid(
        [
          [-30, -34],
          [30, -34],
          [22, 42],
          [-22, 42],
        ],
        { p },
      );
      q.fill(
        [
          [-26, -8],
          [26, -8],
          [20, 38],
          [-20, 38],
        ],
        { c: q.col(c, "soft"), a: p },
      );
    },
    coin: (q, c, p) => {
      q.solid(O(0, 0, 40), { fill: q.col(c, "soft"), p });
      q.text("¥", 0, 1, { s: 46, c, p });
    },
    clock: (q, c, p, t) => {
      q.solid(O(0, 0, 42), { p });
      q.line(
        [
          [0, 0],
          [0, -26],
        ],
        { p, rough: 0 },
      );
      const a = t * 0.9;
      q.line(
        [
          [0, 0],
          [20 * Math.sin(a), -20 * Math.cos(a)],
        ],
        { c, p, rough: 0 },
      );
    },
    doc: (q, c, p) => {
      q.solid(
        [
          [-32, -44],
          [14, -44],
          [32, -26],
          [32, 44],
          [-32, 44],
        ],
        { p },
      );
      [-16, 2, 20].forEach((y, i) =>
        q.line(
          [
            [-18, y],
            [i === 2 ? 4 : 18, y],
          ],
          { w: 4, c: i ? "mute" : c, p },
        ),
      );
    },
    lock: (q, c, p) => {
      q.line(O(0, -14, 20, 24, Math.PI, 0.52), { w: 7, p });
      q.solid(R(0, 18, 64, 50, 9), { fill: q.col(c, "soft"), p });
      q.fill(O(0, 14, 6), { c: "ink", a: p });
      q.line(
        [
          [0, 16],
          [0, 28],
        ],
        { p },
      );
    },
    bulb: (q, c, p) => {
      q.solid(O(0, -10, 30, 32), { fill: q.col(c, "soft"), p });
      q.solid(R(0, 32, 26, 20, 5), { p, shade: 0 });
    },
    house: (q, c, p) => {
      q.solid(R(0, 16, 70, 54, 3), { p });
      q.solid(
        [
          [-48, -8],
          [0, -46],
          [48, -8],
        ],
        { fill: q.col(c, "soft"), p, shade: 0 },
      );
      q.solid(R(0, 27, 20, 32, 2), { fill: q.col(c, "soft"), p, shade: 0, w: 4 });
    },
    cloud: (q, c, p) =>
      q.solid(
        [
          [-38, 24],
          [-50, 6],
          [-36, -12],
          [-22, -14],
          [-10, -34],
          [16, -34],
          [28, -14],
          [46, -8],
          [50, 12],
          [36, 26],
        ],
        { fill: q.col(c, "soft"), p },
      ),
    gear: (q, c, p, t) => {
      const pts = [];
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * 6.2832 + t * 0.4,
          r = i % 4 < 2 ? 42 : 31;
        pts.push([r * Math.cos(a), r * Math.sin(a)]);
      }
      q.solid(pts, { fill: q.col(c, "soft"), p });
      q.solid(O(0, 0, 12), { p, shade: 0 });
    },
    check: (q, c, p) =>
      q.line(
        [
          [-32, 2],
          [-10, 26],
          [34, -26],
        ],
        { c: c === "ink" ? "ok" : c, w: 13, p },
      ),
    cross: (q, c, p) => {
      const k = c === "ink" ? "bad" : c;
      q.line(
        [
          [-27, -27],
          [27, 27],
        ],
        { c: k, w: 13, p: clamp(p * 2) },
      );
      q.line(
        [
          [27, -27],
          [-27, 27],
        ],
        { c: k, w: 13, p: clamp(p * 2 - 1) },
      );
    },
    question: (q, c, p) => q.text("？", 0, 0, { s: 92, c, p, wt: 800 }),
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
