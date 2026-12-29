/* Live Explainer v2 · 13 代码、内存、对话
 *   code  代码一行行跑：箭头指到第几行，屏幕上打印了什么，一行命令怎么被拆开
 *   mem   内存里谁指着谁：名字表在左，卡片在右，格子里伸出箭头
 *   seq   谁先跟谁说：上面一排是谁，时间往下走
 * 三样都有一个“走到第几步”（code.at 或 code.step、mem.step、seq.step），走到一半也画得出来，所以一个旋钮就能一起带着走 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, Pen, part, kit, hot } = LE;
  const V = (o, n, t) => o.tr[n].at(t);
  const io = x => ease.io(clamp(x));
  const bare = s => String(s).replace(/\s/g, "");
  const list = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
  const CN = n => (n <= 10 ? "" : n < 20 ? "十" : "二十") + (n === 20 ? "" : "一二三四五六七八九十"[(n - 1) % 10]);
  const wide = (L, fs) => Math.max(0, ...L.map(s => LE.measure(s, fs)));
  const cool = { u: 0, c: "key" };
  const wash = (q, b, h, r = 9) => kit.swash(q, b.x, b.y, b.w, b.h, h, r);
  const rim = (q, b, h, w, r = 9, seed = 6) => h.u > 0 && q.line(Pen.rect(b.x, b.y, b.w, b.h, r), { c: h.c, w, close: true, seed, a: h.u });
  /* 折行折得匀一点，别把最后一个字单独甩下来 */
  const wrap = (s, fs, max) => {
    let L = LE.wrap(s, fs, max);
    for (let m = max - fs / 2; m > fs; m -= fs / 2) {
      const K = LE.wrap(s, fs, m);
      if (K.length > L.length) break;
      L = K;
    }
    return L;
  };
  /* 圈一小段字，圈得贴身些，别压到上下行 */
  const loop = function (q, o, key, t, p) {
    const b = this.box(o, key, t);
    if (!b || b.h > 90) return false;
    q.line(Pen.rect(b.x, b.y, b.w + 18, b.h + 10, b.h / 2), { c: "key", w: 6, p, close: true, rough: 2, seed: 3 });
    return true;
  };
  /* 箭头刚冒头时，箭头尖也从小长大，不然会倒着戳到起点后面去 */
  const shoot = (q, P, st) => st.p > 0 && q.arrow(P, { ...st, hs: st.hs * clamp(st.p * 3) });
  /* 字号从大往小试，放得下就停。快要看不清了，宁可多占一点地方 */
  const fit = (fs, W, H, lay) => {
    const over = g => g.w > W || g.h > H;
    let g;
    do g = lay(fs);
    while (over(g) && --fs >= 30);
    if (!over(g)) return g;
    [W, H, fs] = [W * 1.12, H * 1.2, 30];
    do g = lay(fs);
    while (over(g) && --fs >= 24);
    return g;
  };
  /* 旋钮最远拧到过几：剧本写过头了要说，一次没拧也要说 */
  const far = (o, p) => Math.max(...o.tr[p].k.map(k => (typeof k.to === "number" ? k.to : 0)));
  const drivers = (film, o, p) => film.order.flatMap(k => (k.drives || []).filter(d => d.o === o && d.prop === p).map(d => ({ g: k.g, f: d.f })));
  const reach = (o, say, film, p, n, what, idle) => {
    if (far(o, p) > n + 1e-9) say("error", `${what} ${n}，${p} 却拧到了 ${far(o, p)}`);
    else if (n && idle && far(o, p) < 0.5 && !drivers(film, o, p).length) say("warn", `${idle}：讲到时写 ${o.id.split("@")[0]}.${p} 1`);
  };
  /* 底座只看有没有点亮过；这三样走一步也算讲了，所以自己查（quiet） */
  const silent = (o, say, film, props) => {
    if ([...(o.lamps || new Map()).keys()].some(Boolean) || props.some(p => o.tr[p] && (far(o, p) > 0.5 || drivers(film, o, p).length))) return;
    say("warn", `画了没讲：台词里一次都没点到里面的东西（${o.part.hears(o.spec).slice(0, 4).map(x => x[0]).join("、")}……），也没有一步步走`);
  };

  /* 等宽字一格格摆：各家电脑的等宽字体宽窄不一，自己定格子，圈注才圈得准 */
  const MONO = `Menlo,Consolas,"DejaVu Sans Mono","Noto Sans Mono",monospace,${LE.font}`;
  const mlen = s => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 1 : 0.6), 0);
  const mono = (q, s, x, y, { s: fs, c = "ink", st = null, n = 1e9 }) => {
    const g = q.c;
    let kind = -1,
      i = 0;
    g.save();
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const ch of s) {
      if (i >= n) break;
      const k = st ? st[i] : 0,
        w = mlen(ch) * fs;
      if (k !== kind) {
        g.font = `${k === 1 ? 800 : 600} ${fs}px ${MONO}`;
        g.fillStyle = q.col(["", "", "ok", "mute"][k] || c, "word");
        kind = k;
      }
      if (ch !== " ") g.fillText(ch, x + w / 2, y + fs * 0.04);
      x += w;
      i += ch.length;
    }
    g.restore();
  };
  const KEYS = new Set(
    ("def class return if elif else for while in not and or is import from as with try except finally raise yield lambda None True False pass break continue global nonlocal async await del " +
      "function var let const new this void public private static virtual struct then fi do done case esac export local null true false SELECT FROM WHERE GROUP BY ORDER HAVING JOIN LEFT INNER ON AS").split(" "),
  );
  /* 每个字上什么色：0 墨 · 1 关键字 · 2 字符串 · 3 注释 */
  const paint = s => {
    const st = new Uint8Array(s.length);
    for (const m of s.matchAll(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`)|((?:^|\s)(?:#|\/\/).*$)|([A-Za-z_$][\w$]*)/g))
      st.fill(m[1] ? 2 : m[2] ? 3 : +KEYS.has(m[3]), m.index, m.index + m[0].length);
    return st;
  };
  /* 像 shell 那样按空白拆，引号里的不拆；| > ; & 自己算一块 */
  const words = s => s.match(/(?:"[^"]*"|'[^']*'|[^\s|<>;&"'])+|\|\||&&|>>|[|<>;&]/g) || [];
  /* 一行里的一小段在第几个字：找不到就不管空格再找（动作里写不了空格） */
  const seg = (s, w) => {
    const i = s.indexOf(w),
      at = Array.from(s, (c, k) => k).filter(k => s[k] !== " "),
      j = bare(s).indexOf(bare(w));
    return i >= 0 ? [i, i + w.length] : j < 0 ? null : [at[j], at[j + bare(w).length - 1] + 1];
  };
  const linesOf = s => (Array.isArray(s.lines) ? s.lines : String(s.lines || "（还没写代码）").split("\n")).map(x => String(x).replace(/\t/g, "    "));

  /* ═════ 代码 ═════
   * at 从上往下跑到第几行。执行次序会跳的（循环、装饰器、递归），写 order，拧 step 走到第几下
   * cut 0→1 把一行拉开成几块；写了“变成什么”的，1→2 再掉下去，变成真正收到的几块 */
  part("code", {
    glow: true,
    quiet: true,
    z: 1,
    grow: 1.1,
    pace: { cut: 1.5 },
    inline: { w: 700, h: 500 },
    lines: true, // 一行行往下写，行数一多就要高
    make(s) {
      const L = linesOf(s),
        n = L.length,
        bad = [],
        cuts = {},
        phases = [],
        out = {},
        ok = k => Number.isInteger(+k) && k >= 1 && k <= n,
        off = (k, what, like) => ok(k) || (bad.push(`${what} 写了第 ${k} 行，可代码只有 ${n} 行：写成 ${like}`), false);
      for (const [k, v] of Object.entries(s.cut || {})) {
        if (!off(k, "cut", '"cut": { "1": ["第一块", "第二块"] }')) continue;
        let from = 0;
        cuts[k] = (Array.isArray(v) ? v : words(L[k - 1])).flatMap(it => {
          const [w, as, to] = list(it),
            i = L[k - 1].indexOf(w, from);
          if (!w || i < 0) return bad.push(`cut 里的“${w}”在第 ${k} 行找不到：照抄行里的字，从左到右写`), [];
          from = i + w.length;
          return { w, i, as: as || "", to: to === undefined ? [w] : list(to).map(String), turn: to !== undefined };
        });
      }
      for (const [name, r] of Object.entries(s.phases || {})) {
        const R = (Array.isArray(r) && Array.isArray(r[0]) ? r : [r]).filter(x => Array.isArray(x) && ok(x[0]) && ok(x[1]) && x[1] >= x[0]);
        R.length ? phases.push({ name, R }) : bad.push(`phases 里“${name}”的行号不对：写成 "${name}": [从第几行, 到第几行]，代码一共 ${n} 行`);
      }
      for (const [k, v] of Object.entries(s.out || {})) if (off(k, "out", `"out": { "${n}": "打印出来的字" }`)) out[k] = list(v).map(x => (x == null ? "" : String(x))); // 空着的，是这一回走到还没打印
      const order = Array.isArray(s.order) ? s.order.filter(ok) : null,
        shown = Object.values(out).flat().filter(Boolean).length,
        say = s.outName || "屏幕上",
        W = s.w || 1240,
        H = s.h || 660,
        back = order ? 30 : 0,
        top = s.t ? 58 : 0,
        long = Math.max(...L.map(mlen)),
        pw = phases.length ? Math.min(132, wide(phases.map(p => p.name), 26)) + 34 : 0;
      if (order && order.length < s.order.length) bad.push(`order 里要全是行号，1 到 ${n}：像 "order": [1, 4, 2, 3]，按真正跑的先后写`);
      /* 屏幕平时放在代码底下；打印的行数多、把字挤小了，就搬到右边去 */
      const wideOut = Math.max(0, ...Object.values(out).flat().map(mlen));
      const lay = side => fs => {
        const x0 = Math.max(20 + pw + 72 + back + LE.measure(String(n), fs * 0.8), shown && !side ? Math.min(LE.measure(say, 26), 140) + 46 : 0),
          C = {},
          con = shown && !side ? shown * fs * 1.45 + 48 : 0,
          sw = side ? Math.max(wideOut * fs * 0.94 + 56, LE.measure(say, 26) + 56, 190) : 0;
        let w = Math.max(x0 + long * fs + 34, 460, s.t ? LE.measure(s.t, 34) + 60 : 0),
          more = 0;
        for (const [k, I] of Object.entries(cuts)) {
          const slot = I.map(x => Math.max(mlen(x.w) * fs + 26, Math.min(LE.measure(x.as, 26), 136))),
            args = I.flatMap((x, i) => x.to.map(t => ({ t, i, w: mlen(t || " ") * fs + 26 }))),
            turn = I.some(x => x.turn);
          /* 一块挨一块往右摆，记下各自的中心和总宽 */
          const put = ws => {
            let x = x0 - 10;
            const X = ws.map(v => ((x += v + 16), x - 16 - v / 2));
            w = Math.max(w, x + 8);
            return X;
          };
          const as = I.map((x, i) => (x.as ? wrap(x.as, 26, slot[i] + 2) : []));
          C[k] = { as, args, turn, X: put(slot), Y: turn ? put(args.map(q => q.w)) : [], e1: 20 + 33 * Math.max(0, ...as.map(a => a.length)), e2: turn ? fs * 1.6 + 78 : 0 };
          more += C[k].e1 + C[k].e2;
        }
        const lh = clamp((H - top - con - more - 40) / n, fs * 1.42, fs * 1.72),
          tall = Math.max(40 + n * lh + more + con, side ? shown * fs * 1.45 + 78 : 0);
        return { cs: fs, x0, C, w: Math.ceil(w + (side ? sw + 14 : 0)), h: Math.ceil(top + tall), con, lh, more, sw };
      };
      const size = g => g.cs * Math.min(1, W / g.w, H / g.h),
        under = fit(38, W, H, lay(false)),
        beside = shown > 2 ? fit(38, W, H, lay(true)) : null,
        g = beside && size(beside) > size(under) * 1.12 ? beside : under;
      const seq = L.map((x, i) => i + 1);
      return Object.assign(g, {
        L, n, st: L.map(paint), bad, cuts, phases, out, order, seq, shown, say, pw, back, top, W, long,
        fs: Math.min(g.cs, phases.length || Object.keys(cuts).length ? 26 : 99),
        chars: L.join("").length,
        keep: ["at", "step"], // 台上的 at 是摆在哪，不是第几行
        alias: Object.assign(order ? {} : { step: "at" }, Object.fromEntries(phases.map(p => [bare(p.name), p.name]))),
        props: Object.assign({ [order ? "step" : "at"]: typeof s.at === "number" ? s.at : 0, cut: 0 }, Object.fromEntries(seq.map(i => [i + ".on", 1])), s.t ? { t: s.t } : null),
      });
    },
    /* 剧本直接写 at 1、at 5、at 2 这样往回跳的，落到哪行才算跑过哪行；一路往下的，或者旋钮带着的，经过的都算 */
    prepare(o, film) {
      if (o.g.order) return {};
      const k = o.tr.at.k.slice(1),
        L = k.map(x => x.to);
      if (drivers(film, o, "at").length || !L.some((x, i) => i && x > 0 && x < L[i - 1])) return {};
      return { L, s: t => k.reduce((s, x, i) => (t >= x.a ? i + clamp((t - x.a) / (x.b - x.a)) : s), 0) };
    },
    /* 此刻跑到哪：L 是真正跑的先后，j 是已经跑完几下，正从 a 行往 b 行走了 u */
    run(o, t) {
      const g = o.g,
        m = o.sim || {},
        L = g.order || m.L || g.seq,
        s = clamp(g.order ? V(o, "step", t) : m.L ? m.s(t) : V(o, "at", t), 0, L.length),
        j = Math.floor(s),
        u = s - j,
        a = L[Math.max(0, j - 1)],
        b = u > 0 ? L[j] : a;
      return { L, s, j, u, y: clamp(m.L ? V(o, "at", t) || a : lerp(a, b, j ? u : 1), 1, g.n), on: clamp(s * 1.8) };
    },
    /* 每一行此刻在多高：拉开的那一行，下面的让出地方 */
    geo(o, t) {
      const g = o.g,
        c = V(o, "cut", t),
        ex = i => (g.C[i] ? g.C[i].e1 * io(c * 1.5) + g.C[i].e2 * io((c - 1) * 2.6) : 0),
        y0 = -g.h / 2 + g.top + (g.more - Object.keys(g.C).reduce((a, k) => a + ex(k), 0)) / 2,
        Y = [];
      let y = y0 + 20;
      for (const i of g.seq) {
        Y[i] = y + g.lh / 2;
        y += g.lh + ex(i);
      }
      const at = v => lerp(Y[Math.floor(v)], Y[Math.ceil(v)], v % 1);
      return { c, Y, at, y0, y1: Math.max(y + 20, g.sw ? y0 + g.shown * g.cs * 1.45 + 78 : 0), x: -g.w / 2 + g.x0, r: g.w / 2 - (g.sw ? g.sw + 14 : 0) }; // r：代码那一块的右边
    },
    spots: o => o.g.seq.map(String).concat(o.g.phases.map(p => p.name), o.g.shown ? "屏幕" : []),
    lights: (o, p) => (/\.on$/.test(p) ? p.slice(0, -3) : null),
    hears(s) {
      const L = linesOf(s),
        where = {};
      L.forEach((x, i) => (x.match(/[A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*/g) || []).forEach(w => (where["$" + w] = where["$" + w] || new Set()).add(i + 1)));
      return [CN, i => ` ${i} `, i => i].flatMap(f => L.map((x, i) => [`第${f(i + 1)}行`, String(i + 1)])).concat(
        [["最后一行", String(L.length)]],
        Object.entries(where).flatMap(([w, at]) => (at.size === 1 ? [[w.slice(1), [...at][0] + "." + w.slice(1)]] : [])), // 只在一行里出现的名字，说到就亮
        Object.keys(s.phases || {}).map(p => [p, p]),
        s.out ? [["屏幕", "屏幕"]] : [],
      );
    },
    box(o, key, t) {
      const g = o.g,
        G = this.geo(o, t),
        [, k, frag] = String(key).match(/^(\d+)(?:\.(.+))?$/) || [],
        fs = g.cs,
        p = g.phases.find(p => bare(p.name) === bare(key));
      if (key === "屏幕" && g.sw) return { x: g.w / 2 - 4 - g.sw / 2, y: (G.y0 + G.y1) / 2, w: g.sw, h: G.y1 - G.y0 };
      if (key === "屏幕" && g.shown) return { x: 0, y: G.y1 + g.con / 2 + 8, w: g.w - 8, h: g.con - 20 };
      if (p) {
        const [a, b] = p.R[0];
        return { x: -g.w / 2 + 14 + g.pw / 2, y: (G.Y[a] + G.Y[b]) / 2, w: g.pw, h: G.Y[b] - G.Y[a] + g.lh };
      }
      if (!(k >= 1 && k <= g.n)) return null;
      const s = g.L[k - 1],
        r = frag ? seg(s, frag) : [s.search(/\S|$/), s.length],
        at = i => G.x + mlen(s.slice(0, i)) * fs;
      if (!r) return null;
      const i = (g.cuts[k] || []).findIndex(x => frag && r[0] >= x.i && r[1] <= x.i + x.w.length),
        it = i >= 0 && g.cuts[k][i],
        dx = it ? (g.C[k].X[i] - g.w / 2 - (at(it.i) + at(it.i + it.w.length)) / 2) * io(G.c) : 0; // 拉开以后，小段跟着自己那一块走
      return { x: (at(r[0]) + at(r[1])) / 2 + dx, y: G.Y[k], w: at(r[1]) - at(r[0]) + 14, h: frag ? fs * 1.35 : g.lh * 0.9 };
    },
    draw(q, o, t, a) {
      const g = o.g,
        G = this.geo(o, t),
        R = this.run(o, t),
        fs = g.cs,
        p = io(a * 1.6),
        f = clamp(a * 2 - 0.9),
        right = G.r - 14,
        near = i => R.on * clamp(1 - 2 * Math.abs(R.y - i));
      kit.title(q, o, 0, G.y0 - 32, t, a);
      q.solid(Pen.rect((G.r - g.w / 2) / 2, (G.y0 + G.y1) / 2, G.r + g.w / 2 - 8, G.y1 - G.y0, 18), { p, seed: 3 });
      /* 底色：跑过的留浅痕，正跑着的、说到的垫橙 */
      const cut = i => (g.cuts[i] ? 1 - clamp(G.c * 3) : 1), // 拉开以后每块有自己的框，底色让开
        band = (i, c, u) => wash(q, { x: (G.x - 12 + right) / 2, y: G.at(i), w: right - G.x + 12, h: g.lh * 0.86 }, { c, u: u * f * cut(Math.round(i)) });
      for (const i of new Set(R.L.slice(0, R.j))) if (g.L[i - 1].trim()) band(i, "ink", Math.min(0.75, Math.abs(i - R.y)));
      band(R.y, "key", R.on);
      for (const [k] of o.lamps || []) {
        const h = hot(o, t, k),
          b = h.u > 0 && /^\d/.test(k) && this.box(o, k, t);
        if (!b) continue;
        if (!k.includes(".")) band(+k, h.c, h.u);
        else {
          h.u *= cut(parseInt(k));
          wash(q, b, h);
          q.line(Pen.curve([b.x - b.w / 2 + 4, b.y + b.h / 2 - 2], [b.x + b.w / 2 - 4, b.y + b.h / 2 - 2]), { c: h.c, w: 4, a: h.u });
        }
      }
      /* 阶段：左边一根竖条，箭头进到哪一段，哪一段亮 */
      for (const ph of g.phases) {
        const u = Math.max(hot(o, t, ph.name).u, ...ph.R.map(([x, y]) => R.on * clamp(1 - 2 * Math.max(x - R.y, R.y - y)))),
          bx = -g.w / 2 + g.pw + 2,
          T = wrap(ph.name, 26, 134),
          tw = wide(T, 26);
        for (const [x, y] of ph.R) {
          const [y0, y1] = [G.Y[x] - g.lh * 0.36, G.Y[y] + g.lh * 0.36],
            m = (y0 + y1) / 2,
            bar = [[bx, y0], [bx, m], [bx, y1]];
          q.line(bar, { c: "mute", w: 6, p, rough: 0.7, seed: x });
          if (u > 0) q.line(bar, { c: "key", w: 8, a: u, rough: 0.7, seed: x });
          wash(q, { x: bx - 14 - tw / 2, y: m, w: tw + 14, h: T.length * 34 + 6 }, { c: "key", u });
          q.text(T.join("\n"), bx - 14 - tw / 2, m, { s: 26, c: u > 0.5 ? "key" : "mute", p: f, lh: 1.28 });
        }
      }
      /* 字：一行行敲出来 */
      let left = g.chars * f;
      g.L.forEach((s, i) => {
        const n = Math.min(s.length, left) * V(o, i + 1 + ".on", t);
        left -= s.length;
        q.text(String(i + 1), G.x - 20, G.Y[i + 1], { s: fs * 0.8, al: "right", c: Math.max(hot(o, t, String(i + 1)).u, near(i + 1)) > 0.5 ? "key" : "mute", p: f });
        if (g.cuts[i + 1] && G.c > 0) this.apart(q, o, t, i + 1, G);
        else mono(q, s, G.x, G.Y[i + 1], { s: fs, st: g.st[i], n });
      });
      if (R.on > 0) this.point(q, g, G, R);
      if (g.shown) this.screen(q, o, t, G, R, p, f);
    },
    ring: loop,
    /* 箭头。跳着跑的，留一道弧线说明从哪儿跳来 */
    point(q, g, G, R) {
      const x = G.x - 28 - LE.measure(String(g.n), g.cs * 0.8),
        y = G.at(R.y),
        j = R.u > 0 ? R.j : R.j - 1,
        [from, to] = [R.L[j - 1], R.L[j]];
      if (from && to !== from + 1) {
        const [a, b] = [G.Y[from], G.Y[to]],
          w = 26 + Math.min(18, Math.abs(b - a) * 0.06),
          arc = Array.from({ length: 17 }, (_, i) => [x - 40 - w * Math.sin((i / 16) * Math.PI), lerp(a, b, i / 16)]);
        q.line(arc, { c: "key", w: 4, dash: [9, 10], p: R.u || 1, a: 0.8, rough: 0.4 });
      }
      shoot(q, [[x - 40, y], [x - 20, y], [x, y]], { c: "key", w: 8, p: R.on, hs: 23, rough: 0.6 });
    },
    /* 一行拉开成几块，下面写它被当成什么；再往下掉，变成真正收到的几块 */
    apart(q, o, t, k, G) {
      const g = o.g,
        fs = g.cs,
        C = g.C[k],
        u = io(G.c),
        v = clamp(G.c - 1),
        y = G.Y[k],
        X0 = -g.w / 2,
        y2 = y + g.lh / 2 + C.e1 + 34 + fs * 0.75,
        chip = (w, x, y, c, p, st) => {
          q.solid(Pen.rect(x, y, mlen(w || " ") * fs + 24, fs * 1.5, 10), { p, w: 3.5, c, shade: 3, seed: w.length + 2 });
          mono(q, w, x - (mlen(w) * fs) / 2, y, { s: fs, st, c });
        };
      g.cuts[k].forEach((it, i) => {
        chip(it.w, lerp(G.x + (mlen(g.L[k - 1].slice(0, it.i)) + mlen(it.w) / 2) * fs, X0 + C.X[i], u), y, hot(o, t, `${k}.${it.w}`).u > 0.5 ? "key" : "ink", clamp(u * 1.8 - 0.5), g.st[k - 1].slice(it.i));
        q.text(C.as[i].join("\n"), X0 + C.X[i], y + g.lh / 2 + 8 + C.as[i].length * 16.5, { s: 26, c: it.turn ? "key" : "mute", p: clamp(u * 2 - 1), lh: 1.26 });
      });
      if (!C.turn || v <= 0) return;
      q.text(o.spec.cutName || "真正收到的", G.x - 10, y2 - fs * 0.75 - 22, { s: 26, al: "left", p: clamp(v * 2) });
      C.args.forEach((r, i) => {
        const w = io(v * 1.8 - 0.4 - (0.4 * i) / C.args.length); // 等纸先让出地方
        if (w <= 0) return;
        chip(r.t, X0 + lerp(C.X[r.i], C.Y[i], w), y2, g.cuts[k][r.i].turn ? "key" : "ink", clamp(w * 1.6));
        q.text(String(i), X0 + C.Y[i], y2 + fs * 0.75 + 20, { s: 24, c: "mute", p: clamp(v * 3 - 2) });
      });
    },
    /* 到此刻为止打印过什么。同一行跑第二遍，出第二个结果 */
    prints(o, R) {
      const nth = {};
      return R.L.slice(0, R.j + 1).flatMap((i, j) => {
        const v = clamp((R.s - j - 0.5) / 0.5),
          s = (o.g.out[i] || [])[(nth[i] = (nth[i] || 0) + 1) - 1];
        return !s || v <= 0 ? [] : { s, v, now: j >= R.s - 1 };
      });
    },
    screen(q, o, t, G, R, p, f) {
      const g = o.g,
        b = this.box(o, "屏幕", t),
        fs = g.cs * 0.94,
        T = wrap(g.say, 26, g.x0 - 40),
        y0 = b.y - b.h / 2 + (g.sw ? 58 : 13),
        x = g.sw ? b.x - b.w / 2 + 28 : G.x;
      q.solid(Pen.rect(b.x, b.y, b.w, b.h, 14), { fill: q.col("ink", "soft"), p, w: 4, shade: 0, seed: 8 });
      rim(q, b, hot(o, t, "屏幕"), 6, 14, 8);
      if (g.sw) q.text(g.say, x, y0 - 28, { s: 26, al: "left", c: "mute", p: f });
      else q.text(T.join("\n"), G.x - 24, y0 + Math.max(g.cs * 0.72, T.length * 17), { s: 26, al: "right", c: "mute", p: f, lh: 1.26 });
      this.prints(o, R).slice(0, g.shown).forEach((r, i) => {
        const y = y0 + g.cs * 1.45 * (i + 0.5),
          w = mlen(r.s) * fs;
        if (r.now) wash(q, { x: x + w / 2, y, w: w + 22, h: fs * 1.36 }, { c: "key", u: r.v });
        mono(q, r.s, x, y, { s: fs, n: r.s.length * r.v });
      });
    },
    tell(o, t) {
      const R = this.run(o, t),
        i = Math.round(R.y),
        P = this.prints(o, R).map(r => r.s);
      return (R.s < 0.5 ? "代码还没开始跑" : `代码跑到第 ${i} 行：${o.g.L[i - 1].trim()}`) + (P.length ? `；${o.g.say}有 ${P.join(" / ")}` : "") + (V(o, "cut", t) > 0.5 ? "；有一行已经拆成几块" : "");
    },
    check(o, say, film) {
      const g = o.g,
        id = o.id.split("@")[0],
        p = g.order ? "step" : "at";
      if (!g.L.join("").trim() || !o.spec.lines) say("error", '没写代码：写成 "lines": ["a = [1, 2]", "b = a"]，一行一个');
      g.bad.forEach(m => say("error", m));
      silent(o, say, film, [p, "cut"]);
      if (typeof o.spec.at === "number" && !o.sk) say("error", `在 stage 里 at 是“摆在哪”，不是第几行：去掉它，开口时写 ${id}.${p} ${o.spec.at}`);
      reach(o, say, film, p, g.order ? g.order.length : g.n, g.order ? "order 的步数只有" : "代码的行数只有", g.shown && `写了 out，可箭头一步都没走，${g.say}一直是空的`);
      reach(o, say, film, "cut", Object.values(g.C).some(c => c.turn) ? 2 : Object.keys(g.C).length ? 1 : 0, 'cut 最多拧到（写了 ["*.txt", "先被展开", ["a.txt", "b.txt"]] 这种第三样的才能到 2）', "写了 cut，可一直没拉开");
      if (g.w > g.W * 1.13) {
        const most = Math.floor((g.W - g.x0 - 34) / (24 * 0.6));
        say("warn", g.long * 24 + g.x0 + 34 > g.W ? `第 ${g.L.findIndex(x => mlen(x) === g.long) + 1} 行太长，字被挤小了：一行别超过 ${most} 个字符，拆成两行，或者去掉不讲的部分` : "cut 拉开的几块太宽，字被挤小了：块少分几个，或者一行拆成两行");
      }
      /* 先进函数、回来才打印的那一行，一走到就打印，先后就讲反了 */
      const L = this.run(o, film.total).L;
      for (const k of Object.keys(g.out).filter(k => g.out[k][0])) {
        const next = L[L.indexOf(+k) + 1],
          d = g.L.findIndex((x, i) => i !== k - 1 && /^\s*def /.test(x) && g.L[k - 1].includes(x.match(/def\s+([^\s(]+)/)?.[1] + "(")),
          deep = i => g.L[i].match(/^\s*/)[0].length;
        if (d >= 0 && next - 1 > d && g.L.slice(d + 1, next).every((x, i) => !x.trim() || deep(d + 1 + i) > deep(d))) say("warn", `第 ${k} 行要先进函数里跑，回来才打印得出来，现在一走到就打印了：order 里跑完函数再写一次 ${k}，out 写成 "${k}": ["", "${g.out[k][0]}"]`);
      }
      if (g.n > 14) say("warn", `有 ${g.n} 行，看不过来：只留要讲的几行，别的用一行 # …… 带过`);
      for (const k of g.order ? [] : drivers(film, o, "at")) {
        const S = Array.from({ length: 41 }, (_, i) => k.f(k.g.pills ? ((k.g.pills.length - 1) * i) / 40 : lerp(k.g.a, k.g.b, i / 40)));
        if (S.some((x, i) => i && x < S[i - 1] - 1e-6)) say("error", `旋钮 ${k.g.name} 带着 at 往回跳，分不清哪几行真的跑过：在代码里写 "order": [按真正跑的先后写行号]，旋钮改带 ${id}.step`);
      }
    },
  });

  /* ═════ 内存：谁指着谁 ═════
   * 先把每一步之后的样子全算好（S[0]、S[1]……），画的时候只在前后两步之间过渡。
   * 座位按所有步骤里出现过的东西一次排定，箭头改指别处时，别的都不挪窝 */
  const cell = v => (typeof v === "string" && v[0] === "@" ? { to: bare(v.slice(1)) } : { s: v === null ? "空" : typeof v === "object" ? "？" : String(v), odd: v !== null && typeof v === "object" });
  const same = (x, y) => (x ? !!y && x.s === y.s && x.to === y.to : !y);
  const ids = v => list(v).map(x => bare(x).replace(/^@/, ""));
  const known = new WeakMap();
  const model = s => {
    if (known.has(s)) return known.get(s);
    const bad = new Set(),
      info = new Map(),
      S = [],
      ever = new Set(),
      lost = new Set();
    let uid = 0,
      now = new Map(),
      at = "";
    const err = m => bad.add(at + m),
      nm = id => info.get(id).name;
    const born = (name, v, area) => {
      const id = bare(name),
        obj = v && typeof v === "object" && !Array.isArray(v),
        long = obj && ["has", "kind", "up"].some(k => k in v),
        body = long ? (v.has === undefined ? {} : v.has) : v,
        up = long && v.up ? (typeof v.up === "object" && !Array.isArray(v.up) ? Object.entries(v.up)[0] : ["上一级", v.up]) : ["", []];
      if (!info.has(id)) info.set(id, { id, name, t: (long && v.t) || name, kind: (long && v.kind) || "", area });
      if (up[0]) info.get(id).un = up[0];
      if (v === null) return; // 先占个位子，等哪一步写 "+名字" 才出现
      const arr = Array.isArray(body),
        text = typeof body !== "object";
      now.set(id, { id, arr, text, up: ids(up[1]), rows: text ? [{ c: "_", v: cell(body) }] : Object.entries(body || {}).map(([k, x]) => ({ c: arr ? ++uid : bare(k), k: arr ? null : k, v: cell(x) })) });
    };
    /* “卡片.格子”拆开：名字里可能有点，挨个试 */
    const ref = k => {
      k = bare(k);
      for (let i = k.indexOf("."); i > 0; i = k.indexOf(".", i + 1)) if (info.has(k.slice(0, i))) return [k.slice(0, i), k.slice(i + 1)];
      return [k];
    };
    const put = (n, rk, v, squeeze) => {
      if (rk === "up") return (n.up = ids(v));
      const i = n.arr ? +rk : n.text ? 0 : n.rows.findIndex(r => r.c === rk),
        len = n.rows.length;
      if (n.arr && !(Number.isInteger(i) && i >= 0 && i <= len)) return err(`${nm(n.id)} 现在有 ${len} 格，下标从 0 数起，要加在最后写 "${nm(n.id)}.${len}"，写的却是 ${rk}`);
      if (n.arr && (squeeze || i === len)) n.rows.splice(i, 0, { c: ++uid, k: null, v: cell(v) });
      else if (i < 0) n.rows.push({ c: rk, k: rk, v: cell(v) });
      else n.rows[i] = { ...n.rows[i], v: cell(v) };
    };
    const snap = () => {
      for (const n of now.values()) {
        for (const { v } of n.rows) {
          if (v.odd) err(`${nm(n.id)} 的格子里不能直接写数组或对象：另写一张卡片，格子里写 "@卡片名"`);
          if (v.to && !now.has(v.to)) err(`${nm(n.id)} 里有一格指着 @${v.to}，可这时候没有这张卡片：写进 cards，或者在这一步加上 "+${v.to}": [9]`);
        }
        for (const u of n.up) if (!now.has(u)) err(`${nm(n.id)} 的 up 写的是 ${u}，可这时候没有叫这个的`);
      }
      /* 有几处指着它。原来有人指、现在一处都没有的，就没人要了；它自己指着的，也跟着少一处 */
      const st = { nodes: now, refs: new Map(), dead: new Set() };
      for (let go = true; go; ) {
        go = false;
        st.refs.clear();
        for (const n of now.values()) if (!st.dead.has(n.id)) for (const x of n.rows.map(r => r.v.to).concat(n.up)) x && st.refs.set(x, (st.refs.get(x) || 0) + 1) && ever.add(x);
        for (const id of now.keys()) if (!info.get(id).area && ever.has(id) && !st.refs.get(id) && !st.dead.has(id)) go = !!st.dead.add(id);
      }
      /* 没人指着就收走了，名字也找不回来：后面又指着它，讲的就不是真的了 */
      const last = S[S.length - 1];
      for (const id of last ? last.dead : []) if (now.has(id) && !st.dead.has(id)) lost.add(`第 ${S.length - 1} 步以后已经没人指着 ${nm(id)}，它就被收走了，第 ${S.length} 步却又指着它：断开之前，先让一个名字指住它，像 "先记着": "@${nm(id)}"`);
      S.push(st);
    };
    for (const [k, v] of Object.entries(s.areas || {})) born(k, v, true);
    for (const [k, v] of Object.entries(s.cards || {})) born(k, v, false);
    snap();
    list(s.steps).forEach((ops, i) => {
      at = `第 ${i + 1} 步：`;
      now = new Map([...now].map(([k, n]) => [k, { ...n, rows: n.rows.slice() }]));
      for (const [key, v] of Object.entries(ops || {})) {
        const sign = /^[+-]/.test(key) ? key[0] : "",
          name = sign ? key.slice(1).trim() : key,
          [id, rk] = ref(name),
          n = now.get(id),
          i = n && rk ? (n.arr ? +rk : n.rows.findIndex(r => r.c === rk)) : -1;
        if (sign === "-") rk ? (n && n.rows[i] ? n.rows.splice(i, 1) : err(`要去掉 ${name}，可这时候没有这一格`)) : now.delete(id) || err(`要去掉 ${name}，可这时候没有它`);
        else if (rk) n ? put(n, rk, v, sign) : err(`写了 ${key}，可这时候 ${nm(id)} 还没出现：先写 "+${nm(id)}": {}`);
        else if (sign || info.has(id)) born(info.has(id) ? nm(id) : name, v, info.has(id) && info.get(id).area);
        else err(`没有叫 ${key} 的：要新长出一张卡片，写 "+${key}"；要改一格，写成 "名字表.格子"`);
      }
      snap();
    });
    const M = { S, info, bad: [...bad], lost: [...lost], rows: id => S.flatMap(st => (st.nodes.get(id) || { rows: [] }).rows) };
    known.set(s, M);
    return M;
  };
  /* 从 id 开始，该按什么次序往上找。上一级有好几个时，用 Python 那套排法（C3） */
  const climb = (st, id, seen = []) => {
    const n = st.nodes.get(id);
    if (!n || seen.includes(id)) return [];
    const ups = n.up.filter(x => st.nodes.has(x)),
      below = ups.map(x => climb(st, x, seen.concat(id))),
      out = [id];
    for (let L = below.concat([ups]).filter(l => l.length); L.length; ) {
      const h = L.map(l => l[0]).find(x => !L.some(l => l.indexOf(x) > 0));
      if (!h) return Object.assign(out, { odd: true });
      out.push(h);
      L = L.map(l => (l[0] === h ? l.slice(1) : l)).filter(l => l.length);
    }
    return Object.assign(out, { odd: below.some(l => l.odd) });
  };
  /* 一列东西各有各想待的高度，又不能压着：挤到一起的几个，整组让到平均处 */
  const settle = (L, gap) => {
    const B = [],
      mean = b => b.s / b.L.length;
    let off = 0;
    for (const q of L) {
      q.off = off + q.h / 2;
      off += q.h + gap;
      let b = { s: q.want - q.off, L: [q] };
      while (B.length && mean(B[B.length - 1]) > mean(b)) {
        const p = B.pop();
        b = { s: p.s + b.s, L: p.L.concat(b.L) };
      }
      B.push(b);
    }
    for (const b of B) for (const q of b.L) q.y = mean(b) + q.off;
  };
  /* 折线变成一样多的点：两条线之间才滑得过去，画到一半也匀 */
  const even = P => {
    const d = [0];
    for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    let j = 0;
    return Array.from({ length: 49 }, (_, i) => {
      const x = (d[d.length - 1] * i) / 48;
      while (j < P.length - 2 && d[j + 1] < x) j++;
      const u = clamp((x - d[j]) / (d[j + 1] - d[j] || 1));
      return [lerp(P[j][0], P[j + 1][0], u), lerp(P[j][1], P[j + 1][1], u)];
    });
  };
  const glide = (a, b) => Pen.drop([a[1], a[0]], [b[1], b[0]]).map(p => [p[1], p[0]]); // 横着出去、横着进来的弯
  const corners = P =>
    P.flatMap((p, i) => {
      if (!i || i === P.length - 1) return [p];
      const [a, b] = [P[i - 1], P[i + 1]].map(q => {
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
          k = Math.min(18, d / 2) / d;
        return [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
      });
      return [0, 0.25, 0.5, 0.75, 1].map(t => [0, 1].map(j => lerp(lerp(a[j], p[j], t), lerp(p[j], b[j], t), t)));
    });

  /* 排座：被指得越深，越靠右；要跨过一列的箭头，在那一列的卡片中间也占一个位子，就不会从卡片上压过去 */
  const seat = (M, fs, W, tag) => {
    const { S, info } = M,
      rowH = Math.round(fs * 1.62),
      headH = Math.round(fs * 1.5),
      ks = Math.max(24, fs * 0.8),
      pad = 14,
      N = new Map(),
      E = new Map();
    for (const f of info.values()) {
      const all = S.map(st => st.nodes.get(f.id)).filter(Boolean),
        R = M.rows(f.id),
        most = k => Math.max(0, ...all.map(n => n[k].length)),
        [n, ups] = [most("rows"), most("up")],
        arr = all.some(n => n.arr),
        text = all.some(n => n.text),
        points = ups || R.some(r => r.v.to),
        flat = arr && !points, // 一串数横着摆；里面有箭头的竖着摆，箭头才好出来
        big = text ? Math.max(...R.map(r => mlen(r.v.s))) * fs : wide(R.map(r => r.v.s || ""), fs),
        valW = Math.max(flat || points ? fs * 1.9 : 0, big + fs * 0.9),
        keyW = flat || text ? 0 : Math.max(arr ? ks * 0.7 : 0, ups ? LE.measure(f.un, ks) : 0, wide(R.map(r => r.k || ""), fs)) + 14,
        head = LE.measure(f.t, fs) + (f.kind ? LE.measure(f.kind, ks) + 16 : 0);
      N.set(f.id, { f, id: f.id, n, ups, flat, arr, text, valW, head, col: 0, w: Math.max(f.area ? 122 : 0, head, flat ? Math.max(1, n) * valW : keyW + valW) + pad * 2, h: headH + (flat ? 28 + rowH : Math.max(0.8, n + ups) * rowH) + 8 });
    }
    const col0 = [...N.values()].filter(b => b.f.area);
    for (const b of col0) b.w = Math.max(...col0.map(b => b.w)); // 名字表一样宽，看着是一摞
    /* 谁指过谁：先出现的先排，绕回去的单独走底下 */
    const D = new Map([...N.keys()].map(k => [k, new Set()])),
      leads = (a, b, seen = new Set()) => a === b || [...D.get(a)].some(x => !seen.has(x) && seen.add(x) && leads(x, b, seen));
    for (const st of S)
      for (const n of st.nodes.values())
        for (const [c, to] of n.rows.map(r => [r.c, r.v.to]).concat(n.up.map((x, i) => ["up" + i, x]))) {
          const key = `${n.id}|${c}|${to}`;
          if (!to || !N.has(to) || E.has(key)) continue;
          const i = String(c).startsWith("up") ? n.rows.length + +c.slice(2) : n.rows.findIndex(r => r.c === c),
            e = { from: N.get(n.id), to: N.get(to), c, dy: headH + (i + 0.5) * rowH, mid: [] };
          e.side = e.to.f.area;
          e.back = !e.side && leads(to, n.id);
          if (!e.back && !e.side) D.get(n.id).add(to);
          E.set(key, e);
        }
    const all = [...N.values()],
      links = [...E.values()],
      ahead = links.filter(e => !e.back && !e.side),
      backs = links.filter(e => e.back);
    if (all.some(b => b.f.area)) for (const b of all) b.col = +!b.f.area;
    for (const _ of all) for (const e of ahead) e.to.col = Math.max(e.to.col, e.from.col + 1);
    const cols = Math.max(0, ...all.map(b => b.col)) + 1,
      colW = Array.from({ length: cols }, (_, c) => Math.max(40, ...all.filter(b => b.col === c).map(b => b.w))),
      sides = links.some(e => e.side) ? 60 : 0,
      sum = colW.reduce((a, b) => a + b, 0) + sides + 12,
      gap = cols > 1 ? clamp((W - sum) / (cols - 1), 74, 150) : 0,
      out = e => (e.mid.length ? e.mid[e.mid.length - 1].y : e.from.y - e.from.h / 2 + e.dy); // 箭头出来时有多高
    for (let c = 0; c < cols; c++) {
      const L = all.filter(b => b.col === c);
      for (const b of L) {
        const src = c ? ahead.filter(e => e.to === b).map(out) : [];
        b.want = src.length ? src.reduce((x, y) => x + y, 0) / src.length - headH / 2 + b.h / 2 : 0;
        b.first = src.length ? Math.min(...src) : c * 1e6;
      }
      for (const e of ahead) {
        if (e.from.col >= c || e.to.col <= c) continue;
        const d = { want: out(e), first: out(e), h: 16, col: c };
        e.mid.push(d);
        L.push(d);
      }
      if (c) L.sort((a, b) => a.first - b.first);
      settle(L, 34 + fs * 0.4 + (tag ? 12 : 0)); // 卡片下面要写得下一行“几处指着它”
    }
    const y0 = Math.min(...all.map(b => b.y - b.h / 2)) - (tag ? fs * 1.9 : 6),
      y1 = Math.max(...all.map(b => b.y + b.h / 2)) + (all.every(b => b.f.area) ? 8 : 18 + fs * 0.6),
      h = y1 - y0 + backs.length * 20,
      w = sum + gap * (cols - 1),
      X = [],
      cy = y0 + h / 2;
    colW.reduce((x, v, i) => (X[i] = x) + v + gap, -w / 2 + sides + 6);
    for (const b of all) Object.assign(b, { x: X[b.col], y: b.y - cy - b.h / 2 });
    for (const e of ahead) for (const d of e.mid) Object.assign(d, { y: d.y - cy, a: X[d.col] - 8, b: X[d.col] + colW[d.col] + 8 });
    backs.forEach((e, i) => (e.lane = y1 - cy + 6 + i * 20));
    /* 几根箭头进同一张卡片，错开一点，看得出是几根 */
    for (const b of all) {
      const from = e => (e.back || e.side ? 1e6 : e.mid.length ? e.mid[e.mid.length - 1].y : e.from.y + e.dy),
        IN = links.filter(e => e.to === b).sort((p, q) => from(p) - from(q)),
        g = Math.min(20, (b.h - 26) / Math.max(1, IN.length - 1));
      IN.forEach((e, i) => (e.y = Math.max(b.y + 13, b.y + headH / 2 - (g * (IN.length - 1)) / 2) + i * g));
    }
    return { fs, ks, rowH, headH, pad, N, E, w, h, exit: X.map((x, i) => x + colW[i]) };
  };

  part("mem", {
    glow: true,
    quiet: true,
    z: 1,
    grow: 1.2,
    pace: { seek: 3 },
    inline: { w: 700, h: 500 },
    make(s) {
      const M = model(s),
        finds = !Array.isArray(s.find) ? [] : Array.isArray(s.find[0]) ? s.find : [s.find],
        T = s.t ? 58 : 0,
        [W, H] = [s.w || 1240, (s.h || 640) - T],
        lay = fit(36, W, H, fs => seat(M, fs, W, finds.length));
      return {
        w: Math.ceil(Math.max(lay.w, 200, T && LE.measure(s.t, 34) + 40)), h: Math.ceil(Math.max(lay.h, 90) + T), T, W, H, M, lay, finds,
        fs: lay.fs < 30 ? 24 : lay.ks,
        keep: ["step"],
        props: Object.assign({ step: 0, seek: 0, count: 0 }, Object.fromEntries([...M.info.keys()].map(k => [k + ".on", 1])), s.t ? { t: s.t } : null),
      };
    },
    /* 此刻夹在哪两步中间 */
    now(o, t) {
      const S = o.g.M.S,
        s = clamp(V(o, "step", t), 0, S.length - 1),
        k = Math.min(Math.floor(s), Math.max(0, S.length - 2)),
        [A, B] = [S[k], S[k + 1] || S[k]];
      return { s, k, u: s - k, A, B, st: s - k < 0.5 ? A : B };
    },
    /* 每样东西、每一格此刻的样子：在不在（p）、排第几（i）、从什么（v0）变成什么（v1） */
    look(o, t) {
      const g = o.g,
        { u, A, B, st } = this.now(o, t),
        out = new Map();
      for (const [id, b] of g.lay.N) {
        const a = A.nodes.get(id),
          z = B.nodes.get(id),
          any = a || z || { rows: [], up: [] },
          [R0, R1] = [(a || any).rows, (z || any).rows],
          p = (a && z ? 1 : z ? clamp(u / 0.55) : a ? 1 - clamp((u - 0.1) / 0.5) : 0) * V(o, id + ".on", t);
        const rows = [...R0, ...R1.filter(x => !R0.some(y => y.c === x.c))].map(r => {
          const [i, j] = [R0, R1].map(R => R.findIndex(x => x.c === r.c)),
            [v0, v1] = [i < 0 ? null : R0[i].v, j < 0 ? null : R1[j].v];
          return { c: r.c, k: r.k, v0, v1, i: i < 0 ? j : j < 0 ? i : lerp(i, j, io(u)), p: v0 && v1 ? 1 : v1 ? clamp((u - 0.3) / 0.5) : 1 - clamp(u / 0.6) };
        });
        const n = lerp(R0.length, R1.length, io(u / 0.4)),
          up = (m, i) => (m && m.up[i] ? { to: m.up[i] } : null);
        for (let i = 0; i < b.ups; i++) rows.push({ c: "up" + i, up: true, k: i ? "" : b.f.un, v0: up(a, i), v1: up(z, i), i: n + i, p: 1 });
        const w = b.flat ? Math.max(Math.max(1, n) * b.valW, b.head) + 28 : b.w,
          h = b.flat ? b.h : g.lay.headH + Math.max(b.text ? 1 : 0.8, n + b.ups) * g.lay.rowH + 8;
        out.set(id, { id, b, p, rows, n, x: b.x, y: b.y + g.T / 2, w, h, dead: lerp(+A.dead.has(id), +B.dead.has(id), u), refs: st.refs.get(id) || 0 });
      }
      return out;
    },
    /* 写值的那一格的盒子 */
    slot(o, { b, x, y, w }, i) {
      const { headH, rowH, pad } = o.g.lay;
      if (b.flat) return { x: x + pad + (i + 0.5) * b.valW, y: y + headH + 26 + rowH / 2, w: b.valW, h: rowH - 6 };
      return { x: b.text ? x + w / 2 : x + w - pad - b.valW / 2, y: y + headH + (i + 0.5) * rowH, w: b.valW, h: rowH - 10 };
    },
    line(n, s) {
      const r = s.x + s.w / 2 + 4;
      return n.b.flat || n.b.text ? s : { x: (n.x + 7 + r) / 2, y: s.y, w: r - n.x - 7, h: s.h + 4 };
    },
    /* 一根箭头怎么走 */
    road(o, n, r, to) {
      const g = o.g,
        L = g.lay,
        T = g.T / 2,
        e = L.E.get(`${n.id}|${r.c}|${to}`),
        s = this.slot(o, n, r.i),
        end = [e.to.x - 5, e.y + T],
        xr = L.exit[n.b.col];
      if (e.side) return even(corners([[n.x + 4, s.y], [n.x - 24, s.y], [n.x - 24, end[1]], end]));
      if (e.back) return even(corners([[s.x, s.y], [xr + 20, s.y], [xr + 20, e.lane + T], [end[0] - 24, e.lane + T], [end[0] - 24, end[1]], end]));
      let from = [xr + 2, s.y];
      const P = [[s.x, s.y]];
      for (const m of e.mid) {
        P.push(...glide(from, [m.a, m.y + T]));
        from = [m.b, m.y + T];
      }
      return even(P.concat(glide(from, end)));
    },
    /* “名字.b”“列表.2”“狗.up”指的是哪张卡的哪一格 */
    find(o, key) {
      const { N } = o.g.lay,
        k = bare(key);
      for (let i = k.length; i > 0; i = k.lastIndexOf(".", i - 1)) {
        const id = k.slice(0, i),
          r = k.slice(i + 1),
          b = N.get(id) || [...N.values()].find(b => bare(b.f.t) === id);
        if (b && (!r || (r === "up" ? b.ups : b.arr ? /^\d+$/.test(r) && +r < b.n : o.g.M.rows(b.id).some(x => x.c === r)))) return [b.id, r === "up" ? "up0" : r];
      }
      return null;
    },
    spots: o => [...o.g.lay.N.values()].flatMap(b => [b.id].concat(b.arr ? [] : [...new Set(o.g.M.rows(b.id).filter(r => r.k).map(r => b.id + "." + r.c))])),
    lights: (o, p) => (/\.on$/.test(p) ? p.slice(0, -3) : null),
    hears(s) {
      const M = model(s),
        out = [],
        full = [],
        by = {};
      for (const { id, name, t } of M.info.values()) {
        for (const w of new Set([name, t])) out.push([w, id]);
        for (const r of new Set(M.rows(id).map(r => r.k).filter(Boolean))) {
          (by["$" + r] = by["$" + r] || []).push(id + "." + bare(r));
          for (const j of ["的", "的 ", "里的", "里的 "]) full.push([name + j + r, id + "." + bare(r)]);
        }
      }
      return out.concat(Object.entries(by).flatMap(([r, L]) => (L.length === 1 ? [[r.slice(1), L[0]]] : [])), full); // 两处都有的名字，说全了才亮
    },
    box(o, key, t) {
      const [id, r] = this.find(o, key) || [];
      if (!id) return null;
      const n = this.look(o, t).get(id);
      if (!r) return { x: n.x + n.w / 2, y: n.y + n.h / 2, w: n.w, h: n.h };
      const c = n.b.arr && !/^up/.test(r) ? { i: +r } : n.rows.find(x => x.c === r) || { i: n.b.n - 1 };
      return this.line(n, this.slot(o, n, c.i));
    },
    draw(q, o, t, a) {
      const g = o.g,
        L = g.lay,
        { fs, ks, headH, rowH, pad } = L,
        { k, u } = this.now(o, t),
        look = this.look(o, t),
        lamps = [...(o.lamps || new Map()).keys()].filter(Boolean).map(k => [this.find(o, k) || [], hot(o, t, k)]),
        warm = (id, r) => lamps.reduce((m, [x, h]) => (x[0] === id && (x[1] || "") === r && h.u > m.u ? h : m), cool);
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
      /* 刚改过的格子留一会儿橙，停久了就淡下去 */
      const seg = o.tr.step.seg(t),
        glow = 1 - 0.55 * step(2, 4, t - seg.b),
        was = k > 0 && u < 0.5 ? g.M.S[k - 1].nodes : null,
        fresh = (n, r) => {
          if (!same(r.v0, r.v1)) return u >= 1 ? glow : clamp(u * 3);
          const w = was && (was.get(n.id) || { rows: [], up: [] }),
            old = w && (r.up ? w.up[r.c.slice(2)] && { to: w.up[r.c.slice(2)] } : (w.rows.find(x => x.c === r.c) || {}).v);
          return w && !same(old, r.v0) ? glow * clamp(1 - u * 3) : 0;
        };
      const arrows = [];
      for (const n of look.values()) {
        const p = io(a * 2.2) * n.p,
          b = n.b,
          gone = n.dead > 0.5;
        if (p <= 0) continue;
        const lit = warm(n.id, ""),
          c = gone ? "mute" : "ink",
          all = { x: n.x + n.w / 2, y: n.y + n.h / 2, w: n.w, h: n.h },
          sd = LE.hash(n.id) % 90,
          tp = clamp(p * 1.6 - 0.6),
          hy = n.y + headH / 2 + 2;
        q.c.save();
        q.c.globalAlpha *= 1 - 0.35 * n.dead;
        /* 名字表是浅底的一张纸，卡片是有厚度的一块：一眼分得出名字和东西 */
        q.solid(Pen.rect(all.x, all.y, n.w, n.h, 14), { p, seed: sd, w: b.f.area ? 3.5 : 5, shade: b.f.area ? 0 : 7, fill: b.f.area || gone ? q.col("ink", "soft") : "card", c, dash: gone ? [12, 11] : null });
        wash(q, { x: all.x, y: hy, w: n.w - 12, h: headH - 8 }, lit);
        rim(q, all, lit, 7, 14, sd);
        q.text(b.f.t, n.x + pad, hy, { s: fs, al: "left", wt: 800, c, p: tp });
        if (b.f.kind) q.text(b.f.kind, n.x + pad + LE.measure(b.f.t, fs) + 14, hy + 1, { s: ks, al: "left", wt: 600, c: "mute", p: tp });
        if (!b.flat) q.line([[n.x + 10, n.y + headH], [all.x, n.y + headH], [n.x + n.w - 10, n.y + headH]], { c: "mute", w: 2.5, p: tp, rough: 0.5 });
        if (n.n < 0.5 && !b.ups) q.text(b.f.area ? "还没有名字" : "空的", all.x, n.y + headH + rowH * 0.42, { s: 24, wt: 600, c: "mute", p: tp * clamp(1 - n.n * 3) });
        n.rows.forEach((r, i) => {
          if (r.p <= 0 || !(r.v0 || r.v1)) return;
          const s = this.slot(o, n, r.i),
            h = warm(n.id, b.arr && !r.up ? String(i) : b.text ? "_" : r.c),
            hi = fresh(n, r),
            on = hi > h.u ? { u: hi, c: "key" } : h,
            rp = tp * r.p,
            keep = same(r.v0, r.v1),
            v = (u > 0.5 ? r.v1 : r.v0) || r.v1 || r.v0,
            small = r.k == null || r.up;
          if (b.flat) q.text(String(i), s.x, n.y + headH + 11, { s: 24, wt: 600, c: "mute", p: rp });
          else if (!b.text) {
            wash(q, this.line(n, s), { u: h.u * rp, c: h.c });
            q.text(r.k == null ? String(i) : r.k, n.x + pad, s.y, { s: small ? ks : fs, al: "left", wt: small ? 600 : 700, c: small ? "mute" : c, p: rp });
          }
          if (!b.text && !r.up) {
            const w = { ...s, w: s.w * lerp(0.4, 1, rp) },
              sh = Pen.rect(w.x, w.y, w.w, w.h, 7);
            q.fill(sh, { c: b.f.area ? "card" : q.col("ink", "soft"), a: rp });
            wash(q, w, { u: on.u * rp, c: on.c }, 7);
            q.line(sh, { c, w: 3, close: true, p: rp, seed: sd + i, rough: 0.8 });
            rim(q, w, { u: clamp(hi * 2 - 1) * rp, c: "key" }, 4.5, 7, sd + i); // 半透的橙叠在墨线上会发脏，淡到一半就只留底色
          }
          const vp = keep || !r.v0 || !r.v1 ? rp : rp * clamp(Math.abs(u - 0.5) * 3); // 换字：旧的收回去，新的写出来
          if (v.s != null && b.text) mono(q, v.s, s.x - (mlen(v.s) * fs) / 2, s.y, { s: fs, c: hi > 0.6 ? "key" : c, n: v.s.length * vp });
          else if (v.s != null) q.text(v.s, s.x, s.y, { s: fs, c: hi > 0.6 ? "key" : c, p: vp });
          if ([r.v0, r.v1].some(v => v && v.to)) arrows.push({ n, r, on: { u: Math.max(h.u, hi * 2 - 1), c: on.c }, c });
        });
        q.c.restore();
        const cnt = V(o, "count", t),
          note = (s, c, p) => q.text(s, all.x, n.y + n.h + fs * 0.62, { s: 24, c, p: p * tp });
        if (!b.f.area) cnt > 0 ? note(`${n.refs} 处指着它`, n.refs ? "ink" : "bad", cnt) : n.dead > 0 && note("没人指着它了", "mute", n.dead);
      }
      for (const { n, r, on, c } of arrows) {
        const [x, y] = [r.v0, r.v1].map(v => v && v.to && L.E.has(`${n.id}|${r.c}|${v.to}`) && this.road(o, n, r, v.to)),
          w = io(u * 1.15);
        if (!x && !y) continue;
        const P = x && y ? x.map((m, i) => [lerp(m[0], y[i][0], w), lerp(m[1], y[i][1], w)]) : x || y, // 改指别处：箭头滑过去
          there = Math.max(...[r.v0, r.v1].map(v => (v && look.get(v.to) ? look.get(v.to).p : 0))),
          p = Math.min(clamp(a * 2.4 - 1.4), n.p * 1.4 - 0.4, there, x && y ? 1 : y ? clamp((u - 0.45) / 0.55) : 1 - clamp(u / 0.5)),
          st = { p, w: r.up ? 4 : 5, dash: r.up ? [13, 11] : null, hs: 20, rough: 0.8, seed: LE.hash(n.id + r.c) % 60 };
        if (p <= 0) continue;
        q.fill(Pen.oval(...P[0], 7.5), { c });
        shoot(q, P, { ...st, c, a: 1 - 0.7 * n.dead });
        if (on.u > 0) shoot(q, P, { ...st, c: on.c, w: st.w + 2, hs: 23, a: on.u }), q.fill(Pen.oval(...P[0], 9), { c: on.c, a: on.u });
      }
      if (V(o, "seek", t) > 0) this.hunt(q, o, t, look);
    },
    ring: loop,
    /* 找一样东西：依次看哪几张卡，在第几格找着（j，没有是 -1） */
    path(o, t) {
      const g = o.g,
        k = V(o, "seek", t),
        i = Math.ceil(k) - 1,
        F = g.finds[Math.min(i, g.finds.length - 1)],
        r = k > 0 && F && this.find(o, F[0]),
        { st } = this.now(o, t),
        stops = [];
      if (!r) return null;
      for (const id of climb(st, r[0])) {
        const j = st.nodes.get(id).rows.findIndex(x => x.c === bare(F[1]));
        stops.push({ id, j });
        if (j >= 0) break;
      }
      return stops.length ? { stops, key: String(F[1]), f: clamp(k - i), hit: stops[stops.length - 1].j >= 0 } : null;
    },
    hunt(q, o, t, look) {
      const S = this.path(o, t);
      if (!S) return;
      const { fs, headH, rowH } = o.g.lay,
        x = S.f * (S.stops.length * 1.6 - 0.35), // 每张卡看一遍算 1，走到下一张算 0.6
        top = n => [n.x + n.w / 2, n.y - fs * 0.86],
        say = (s, p, c, k = 1) => q.tag(s, ...p, { c, s: Math.max(24, fs * 0.86), p: k });
      S.stops.forEach((s, i) => {
        const n = look.get(s.id),
          v = x - i * 1.6,
          next = S.stops[i + 1] && look.get(S.stops[i + 1].id),
          row = (s.j >= 0 ? s.j : Math.max(0, n.rows.length - 1)) * io(v / 0.85);
        if (v <= 0) return;
        rim(q, { x: n.x + n.w / 2, y: n.y + headH + (0.5 + row) * rowH, w: n.w - 14, h: rowH - 4 }, { u: clamp(v * 4) * (s.j >= 0 ? 1 : clamp((1.3 - v) * 3)), c: "key" }, 7);
        if (next && v > 1.02) {
          const u = io((v - 1) / 0.6),
            r = n.rows.find(r => r.up && (r.v1 || r.v0 || {}).to === next.id),
            [x0, y1, y2] = [n.x - 26, n.y + n.h - 16, next.y + headH * 1.2],
            /* 排在下一个的不一定是它的上一级（多继承）：从左边的空当绕过去 */
            road = r ? this.road(o, n, r, next.id) : even(corners([[n.x, y1], [x0, y1], [x0, y2], [next.b.col < n.b.col ? next.x + next.w + 5 : next.x - 5, y2]])),
            way = even([top(n), ...road, top(next)]);
          shoot(q, road, { c: "key", w: 6, p: clamp(u * 1.4 - 0.2), dash: [13, 11], hs: 23, rough: 0.8 });
          say("✕ 没有", top(n), "bad", clamp((v - 1.02) * 4));
          return v < 1.6 && say(`找 ${S.key}`, way[Math.round(u * 48)], "key");
        }
        const done = v > 0.95;
        say(!done ? `找 ${S.key}` : S.hit ? `✓ 找到 ${S.key}` : `✕ 到头了，没有 ${S.key}`, top(n), done && !S.hit ? "bad" : "key");
      });
    },
    tell(o, t) {
      const { s, st } = this.now(o, t),
        nm = id => (o.g.M.info.get(id) || { name: id }).name, // 剧本写错名字时也别抛错
        P = this.path(o, t),
        one = n => `${nm(n.id)}{${n.rows.map((r, i) => (r.k == null ? i : r.k) + (r.v.to ? "→" + nm(r.v.to) : "=" + r.v.s)).join("，")}}${n.up.length ? "，找不到就问" + n.up.map(nm).join("、") : ""}${st.dead.has(n.id) ? "（没人指着了）" : ""}`;
      return `内存走到第 ${Math.round(s)} 步。${[...st.nodes.values()].map(one).join("；")}${P ? `。找 ${P.key}：依次看 ${P.stops.map(x => nm(x.id)).join("、")}，${P.hit ? "在最后这个里找到" : "都没有"}` : ""}`;
    },
    check(o, say, film) {
      const g = o.g,
        { S, info, bad, lost } = g.M,
        F = [...info.values()],
        cards = F.filter(f => !f.area).length;
      if (!F.length) say("error", '没写内容：写 "areas": { "名字": { "a": "@列表" } } 和 "cards": { "列表": [1, 2] }');
      if (o.spec.steps && !Array.isArray(o.spec.steps)) say("error", 'steps 要写成一串：[{ "名字.b": "@列表" }, { "列表.2": 3 }]，一步一个');
      bad.forEach(m => say("error", m));
      lost.forEach(m => say("warn", m));
      reach(o, say, film, "step", S.length - 1, "steps 的步数只有", "写了 steps，可一步都没走");
      silent(o, say, film, ["step", "seek", "count"]);
      reach(o, say, film, "seek", g.finds.length, "find 的个数只有", "写了 find，可一直没去找");
      for (const f of F) {
        if (g.lay.N.get(f.id).n > 7) say("warn", `${f.name} 的格子太多：留下要讲的六七格`);
        if (!f.area && cards < F.length && !S.some(st => st.refs.get(f.id))) say("warn", `卡片 ${f.name} 从头到尾没人指着：让哪一格写 "@${f.name}"，或者拿掉`);
        const r = g.M.rows(f.id).find(r => r.v.s && bare(r.v.s) !== f.id && info.has(bare(r.v.s)));
        if (r) say("warn", `${f.name} 里写着“${r.v.s}”两个字，没有箭头。要指着那张卡片，写成 "@${r.v.s}"`);
      }
      if (cards > 7) say("warn", `有 ${cards} 张卡片，看不过来：最多六七张，不讲的就不画`);
      if (g.lay.w > g.W * 1.13 || g.lay.h > g.H * 1.21) say("warn", "东西太多，字会挤小：少画几张卡片，或者让它自己占一张图");
      for (const f of g.finds) {
        const r = this.find(o, f[0]);
        if (!r || f.length !== 2) say("error", `find 写成 ["从哪张卡找起", "找什么"]${r ? "" : `，现在没有叫“${f[0]}”的`}`);
        else if (S.every(st => climb(st, r[0]).odd)) say("error", `${f[0]} 往上的几个排不出先后，Python 也会拒绝：检查 up 里的次序`);
      }
    },
  });

  /* ═════ 对话：谁先跟谁说 ═════
   * 整张先用铅笔印摆着，说到第几句，墨就上到第几句 */
  const SAID = /^\s*(\S.*?)\s*(->|\.\.>|-x(?=\s)|--)\s*(\S.*?)\s*(?:[:：]\s*(.*))?$/;
  part("seq", {
    glow: true,
    quiet: true,
    z: 1,
    grow: 1.1,
    inline: { w: 700, h: 500 },
    make(s) {
      const who = list(s.who).map(String),
        N = Math.max(2, who.length),
        bad = [],
        W = s.w || 1240,
        H = s.h || 640,
        T = s.t ? 58 : 0,
        idx = n => who.findIndex(w => bare(w) === bare(n)),
        says = list(s.says).flatMap((x, i) => {
          const m = String(x).match(SAID),
            [a, b] = m ? [idx(m[1]), idx(m[3])] : [];
          if (a >= 0 && b >= 0) return { a, b, kind: m[2], t: (m[4] || "").trim(), self: a === b, left: a === b && a === N - 1 }; // 最右边那位自言自语，往左边画
          bad.push(m ? `says 第 ${i + 1} 句里的“${a < 0 ? m[1] : m[3]}”不在 who 里：who 有 ${who.join("、")}` : `says 第 ${i + 1} 句看不懂：写成 "${who[0] || "甲"} -> ${who[1] || "乙"} : 说的话"`);
          return [];
        }),
        walls = Object.entries(s.walls || {}).flatMap(([t, L]) => {
          const I = list(L).map(idx).sort((a, b) => a - b),
            [a, b] = [I[0], I[I.length - 1]];
          if (!(a >= 0)) return bad.push(`walls 的“${t}”里有不在 who 里的名字`), [];
          if (b - a !== I.length - 1) bad.push(`“${t}”里的几个没挨着站，框会把外人也圈进去：调一调 who 的次序`);
          if (I.length === who.length) bad.push(`“${t}”把谁都圈进去了，看不出里外：外面至少留一个`);
          return { t, a, b };
        }),
        inn = (w, i) => i >= w.a && i <= w.b,
        apart = m => Math.max(1, Math.abs(m.a - m.b)),
        over = m => walls.some(w => inn(w, m.a) !== inn(w, m.b)), // 这句话要跨墙
        life = Object.fromEntries(Object.entries(s.life || {}).map(([k, v]) => [idx(k), list(v)]));
      if (life[-1]) bad.push("life 里有不在 who 里的名字");
      const g = fit(32, W, H, fs => {
        const hw = who.map(x => LE.measure(x, fs) + 40),
          edge = Math.max(60, ...hw) / 2 + (walls.length ? 26 : 10),
          most = Math.max(150, (W - edge * 2) / (N - 1)),
          D = clamp(Math.max(200, W > 900 ? Math.min(360, 880 / (N - 1)) : 0, ...hw.map(x => x + 26), ...says.map(m => (LE.measure(m.t, fs) + (over(m) ? edge + 30 : 76)) / apart(m))), 0, most),
          top = T + (walls.length ? 44 : 6),
          rows = says.map(m => {
            const L = wrap(m.t, fs, apart(m) * D - (m.self ? 84 : over(m) ? edge + 24 : 50)),
              th = L.length * fs * 1.26;
            return { L, th, tw: wide(L, fs), h: m.self ? Math.max(th, 50) + 24 : th + 32 };
          }),
          sum = rows.reduce((a, r) => a + r.h, 0),
          k = clamp((H - top - 118) / (sum || 1), 1, 1.22);
        return { fs, hw, edge, D, top, rows, k, w: Math.ceil(D * (N - 1) + edge * 2), h: Math.ceil(top + 118 + sum * k) };
      });
      let y = -g.h / 2 + g.top + 82;
      for (const r of g.rows) {
        r.y0 = y;
        y += r.h * g.k;
        r.y = y - 6;
      }
      const X = i => -g.w / 2 + g.edge + i * g.D;
      for (const w of walls) Object.assign(w, { x0: X(w.a) - g.edge + 8, x1: X(w.b) + g.edge - 8 });
      /* 字压在墙上、压在别人的竖线上都看不清：挪到最宽的那一段里 */
      says.forEach((m, i) => {
        const [a, b] = [X(m.a), X(m.b)].sort((p, q) => p - q),
          alive = k => !life[k] || (i + 1 > (life[k][0] || 0) && i + 1 <= (life[k][1] || Infinity)), // 还没出生、已经没了的，那儿没有竖线
          cut = [a, ...walls.flatMap(w => [w.x0, w.x1]).concat(who.map((w, k) => k).filter(alive).map(X)).filter(x => x > a + 1 && x < b - 1).sort((p, q) => p - q), b],
          j = cut.slice(1).reduce((k, x, i) => (x - cut[i] > cut[k + 1] - cut[k] + 1 ? i : k), 0);
        g.rows[i].x = g.rows[i].tw < cut[j + 1] - cut[j] - 20 ? (cut[j] + cut[j + 1]) / 2 : (a + b) / 2;
      });
      return Object.assign(g, { who, says, walls, life, bad, idx, X, keep: ["step"], props: Object.assign({ step: 0 }, s.t ? { t: s.t } : null) });
    },
    spots: o => o.g.who.concat(o.g.says.map((m, i) => String(i + 1))),
    hears(s) {
      const T = list(s.says).map(x => (String(x).match(SAID) || [])[4]);
      return list(s.who).map(w => [w, bare(w)]).concat(T.flatMap((x, i) => (T.indexOf(x) === T.lastIndexOf(x) ? [x] : []).concat(`第${CN(i + 1)}句`).map(w => [w, String(i + 1)]))); // 说过两遍的话分不清是哪句，要说“第几句”
    },
    box(o, key, t) {
      const g = o.g,
        i = g.idx(key),
        j = /^\d+$/.test(key) ? key - 1 : g.says.findIndex(m => m.t && bare(m.t) === bare(key)),
        m = g.says[j],
        r = g.rows[j];
      if (i >= 0) return { x: g.X(i), y: -g.h / 2 + g.top + 34, w: g.hw[i], h: 60 };
      if (!m) return null;
      const w = 62 + r.tw;
      if (m.self) return { x: g.X(m.a) + ((m.left ? -1 : 1) * w) / 2, y: r.y0 + (r.h * g.k) / 2, w, h: r.h };
      return { x: (g.X(m.a) + g.X(m.b)) / 2, y: r.y - r.th / 2 - 4, w: Math.abs(m.a - m.b) * g.D - 16, h: r.th + 26 };
    },
    draw(q, o, t, a) {
      const g = o.g,
        n = g.says.length,
        s = clamp(V(o, "step", t), 0, n),
        f = io(a * 1.5),
        fp = clamp(a * 2 - 1),
        cur = Math.ceil(s) - 1,
        top = -g.h / 2 + g.top + 64,
        end = g.h / 2 - 6,
        mark = [top, ...g.rows.map(r => r.y).slice(0, -1), end],
        yAt = v => lerp(mark[Math.floor(v)], mark[Math.min(n, Math.ceil(v))], v % 1);
      kit.title(q, o, 0, -g.h / 2 + 26, t, a);
      for (const w of g.walls) {
        const y0 = top - 104,
          R = Pen.rect((w.x0 + w.x1) / 2, (y0 + end + 3) / 2, w.x1 - w.x0, end + 3 - y0, 22);
        q.fill(R, { c: q.col("ink", "soft"), a: 0.75 * f });
        q.line(R, { c: "mute", w: 4, close: true, p: f, seed: 4 });
        q.text(w.t, w.x0 + 18, y0 + 24, { s: 26, al: "left", c: "mute", p: fp });
      }
      g.who.forEach((name, i) => {
        const x = g.X(i),
          [b0, b1] = g.life[i] || [], // 从第几句开始有它，到第几句没了
          here = b0 ? clamp(s - b0 + 1) : 1,
          gone = b1 ? clamp((s - b1) * 4) : 0,
          y0 = b0 ? g.rows[b0 - 1].y : top,
          y1 = b1 ? g.rows[b1 - 1].y + 14 : end,
          y2 = Math.min(y1, yAt(s)),
          m = g.says[cur],
          talk = { u: m && (m.a === i || m.b === i) ? clamp((s - cur) * 3) * f : 0, c: "key" },
          h = hot(o, t, bare(name)),
          b = { x, y: top - 30, w: g.hw[i], h: 58 },
          box = Pen.rect(x, b.y, b.w, b.h, 12),
          c = gone > 0.5 ? "mute" : "ink";
        q.line([[x, y0], [x, (y0 + y1) / 2], [x, y1]], { c: "lead", w: 3, dash: [10, 11], p: f, rough: 0.5 });
        if (y2 > y0 + 2) q.line([[x, y0], [x, (y0 + y2) / 2], [x, y2]], { c, w: 4.5, a: f, rough: 0.5 });
        if (gone > 0) q.line([[x - 15, y1], [x, y1], [x + 15, y1]], { c, w: 5, p: gone });
        if (here < 1) q.line(box, { c: "lead", w: 3, dash: [10, 11], close: true, p: f });
        q.solid(box, { p: f * here, seed: i + 2, w: 4.5, c, shade: 5 });
        wash(q, b, talk.u > h.u ? talk : h, 12);
        rim(q, b, h, 6, 12, i + 2);
        q.text(name, x, b.y, { s: g.fs, wt: 800, c: here < 0.5 ? "lead" : c, p: clamp(a * 2 - 0.6) });
      });
      g.says.forEach((m, i) => this.line(q, o, t, i, s, f, fp));
    },
    /* 一句话：先有铅笔印，墨从说的人那头长过去 */
    line(q, o, t, i, s, f, fp) {
      const g = o.g,
        m = g.says[i],
        r = g.rows[i],
        v = clamp(s - i),
        d = m.self ? (m.left ? -1 : 1) : Math.sign(m.b - m.a),
        xa = g.X(m.a) + d * 5,
        lost = m.kind === "-x",
        xb = lerp(xa, g.X(m.b) - d * 6, lost ? 0.6 : 1),
        mid = r.y0 + (r.h * g.k) / 2,
        P = Array.from({ length: 25 }, (_, i) => (m.self ? [xa + d * 46 * Math.sin((i / 24) * Math.PI), mid - 20 * Math.cos((i / 24) * Math.PI)] : [lerp(xa, xb, i / 24), r.y])),
        x = m.self ? xa + d * 62 : r.x,
        y = m.self ? mid : r.y - 11 - r.th / 2,
        text = (c, p) => q.text(r.L.join("\n"), x, y, { s: g.fs, c, p, al: m.self ? (d < 0 ? "right" : "left") : "center", lh: 1.26, halo: 7 }),
        h = hot(o, t, String(i + 1)),
        now = v > 0 ? clamp(s - i <= 1 ? 1 : 1 - (s - i - 1) * 3) : 0, // 下一句一开口，这一句就退回墨色
        st = { dash: m.kind === "..>" ? [14, 12] : null, head: !lost && (m.kind !== "--" || m.self), rough: 0.5, seed: i + 1 },
        key = Math.max(now, h.u);
      wash(q, { x: m.self ? x + (d * r.tw) / 2 : x, y, w: r.tw + 20, h: r.th + 6 }, h);
      if (v < 1) {
        q.arrow(P, { ...st, c: "lead", w: 3, dash: [9, 10], p: f, hs: 16 });
        text("lead", fp);
      }
      if (v > 0) {
        shoot(q, P, { ...st, w: 5, p: io(v), hs: 21, a: f });
        if (key > 0) shoot(q, P, { ...st, c: "key", w: 7, p: io(v), hs: 25, a: key * f });
        text(key > 0.5 ? "key" : lost && v >= 1 ? "bad" : "ink", clamp(v * 1.6) * fp);
      }
      if (lost) for (const z of [-1, 1]) q.line([[xb - 13, r.y - 13 * z], [xb + 13, r.y + 13 * z]], v > 0.8 ? { c: "bad", w: 7, p: clamp(v * 5 - 4) } : { c: "lead", w: 3, p: f });
      /* 跨过墙的那一下，墙上开一个口 */
      for (const xw of m.self ? [] : g.walls.flatMap(w => [w.x0, w.x1])) {
        const u = (xw - xa) / (xb - xa);
        if (u > 0 && u < 1) q.solid(Pen.oval(xw, r.y, 11), { c: v > u ? "flow" : "lead", w: v > u ? 6 : 3, p: f, shade: 0 });
      }
    },
    tell(o, t) {
      const { says, who } = o.g,
        n = Math.ceil(V(o, "step", t)),
        m = says[n - 1];
      return m ? `说到第 ${n} 句，一共 ${says.length} 句。${who[m.a]}${m.self ? "自己" : "对" + who[m.b]}：${m.t}${m.kind === "-x" ? "（半路丢了）" : ""}` : "还没开口";
    },
    check(o, say, film) {
      const { who, says, bad } = o.g;
      if (who.length < 2) say("error", '至少要两个：写成 "who": ["浏览器", "服务器"]');
      if (!says.length) say("error", '一句话都没有：写成 "says": ["浏览器 -> 服务器 : 我要网页"]');
      bad.forEach(m => say("error", m));
      silent(o, say, film, ["step"]);
      reach(o, say, film, "step", says.length, "说的话一共只有", "一句都没说出来，画面上全是铅笔印");
      if (says.length > 9) say("warn", `有 ${says.length} 句，看不过来：一来一回合成一句，或者分成两张`);
      if (who.length > 6) say("warn", `上面站了 ${who.length} 个，太挤：最多五六个`);
    },
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
