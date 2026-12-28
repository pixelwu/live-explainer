/* Live Explainer v2 · 1/7 内核：剧本 → 影片
 * 这里不碰 DOM，浏览器和 Node 都能跑。
 * 全片只守一条规矩：画面 = f(t)。同一个 t 永远画出同一帧，所以拖到哪都对得上，也能随手截出任意一刻。 */
(function (G) {
  "use strict";
  const LE = (G.LE = G.LE || {});
  LE.version = "2.0.0-ref";
  const W = (LE.W = 1600),
    H = (LE.H = 900); // 一幕的取景框，世界单位
  const LEAD = 0.12; // 画面比说到那个词早一点点动，看着才像“说到就动”

  /* ───────── 小工具 ───────── */
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = {
    linear: u => u,
    io: u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    out: u => 1 - Math.pow(1 - u, 3),
    back: u => 1 + 2.4 * Math.pow(u - 1, 3) + 1.4 * Math.pow(u - 1, 2),
  };
  const step = (a, b, x) => {
    const u = clamp((x - a) / (b - a));
    return u * u * (3 - 2 * u);
  };
  const hash = s => {
    let h = 2166136261;
    for (const c of String(s)) {
      h ^= c.codePointAt(0);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  const rng = seed => {
    let a = typeof seed === "number" ? seed >>> 0 : hash(seed);
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const upper = (arr, t) => {
    let lo = 0,
      hi = arr.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (arr[m] <= t) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  Object.assign(LE, { clamp, lerp, ease, step, hash, rng, upper });

  /* 量字宽。浏览器里会换成画布实测，Node 里用估算。 */
  LE.measure = (s, px) => {
    let u = 0;
    for (const c of String(s)) u += c.charCodeAt(0) > 255 ? 1 : 0.56;
    return u * px;
  };
  LE.wrap = (s, px, max) => {
    const out = [];
    for (const seg of String(s).split("\n")) {
      let cur = "";
      for (const c of seg) {
        if (cur && LE.measure(cur + c, px) > max && !/[，。、；：！？”」）]/.test(c)) {
          out.push(cur);
          cur = c;
        } else cur += c;
      }
      out.push(cur);
    }
    return out;
  };

  /* ───────── 轨道：一个属性在整部片子里怎么变 ─────────
   * 出场、镜头、水位、闸口，全是同一种东西，所以只需要一套插值和一套打断规则。 */
  const mix = (a, b, u) => (typeof a === "number" && typeof b === "number" ? lerp(a, b, u) : u < 0.5 ? a : b);
  class Track {
    constructor(v) {
      this.k = [{ a: -1e9, b: -1e9, from: v, to: v, e: ease.linear }];
    }
    seg(t) {
      const k = this.k;
      let lo = 0,
        hi = k.length - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (k[m].a <= t) lo = m;
        else hi = m - 1;
      }
      return k[lo];
    }
    at(t) {
      const s = this.seg(t);
      return t >= s.b ? s.to : mix(s.from, s.to, s.e((t - s.a) / (s.b - s.a)));
    }
    /* 换插头、改文字这类“从甲到乙”的事，要知道甲、乙和走到哪了 */
    mix(t) {
      const s = this.seg(t);
      return { from: s.from, to: s.to, u: t >= s.b ? 1 : clamp((t - s.a) / (s.b - s.a)), a: s.a };
    }
    /* 从当下的值接着走，前一段没走完也不会跳。动作不一定按时间顺序写进来，插队时把后面几段的起点重算一遍 */
    put(a, dur, to, e) {
      const k = this.k;
      let i = k.length;
      while (i > 1 && k[i - 1].a > a) i--;
      k.splice(i, 0, { a, b: a + Math.max(0.001, dur), from: this.at(a), to, e: e || ease.io });
      for (let j = i + 1; j < k.length; j++) {
        const p = k[j - 1],
          t = k[j].a;
        k[j].from = t >= p.b ? p.to : mix(p.from, p.to, p.e((t - p.a) / (p.b - p.a)));
      }
    }
  }
  LE.Track = Track;
  class Pos {
    constructor(p) {
      this.k = [{ a: -1e9, b: -1e9, from: p, to: p, arc: 0 }];
    }
    at(t) {
      const k = this.k;
      let i = k.length - 1;
      while (i > 0 && k[i].a > t) i--;
      const s = k[i];
      if (s.fn) {
        const q = s.fn(Math.min(t, s.b)),
          u = ease.io(clamp((t - s.a) / 0.6));
        return [q[0] + s.off[0] * (1 - u), q[1] + s.off[1] * (1 - u) - 4 * u * (1 - u) * s.arc];
      } // 骑在别的东西上走；从远处来的先跳上去
      if (t >= s.b) return s.to;
      const u = ease.io((t - s.a) / (s.b - s.a)),
        dx = s.to[0] - s.from[0],
        dy = s.to[1] - s.from[1],
        h = 4 * u * (1 - u) * s.arc;
      return [s.from[0] + dx * u, s.from[1] + dy * u - h];
    }
    go(a, dur, to, arc) {
      this.k.push({ a, b: a + Math.max(0.001, dur), from: this.at(a), to, arc: arc || 0 });
    }
    ride(a, dur, fn) {
      const p = this.at(a),
        q = fn(a),
        off = [p[0] - q[0], p[1] - q[1]];
      this.k.push({ a, b: a + dur, fn, off, arc: Math.hypot(off[0], off[1]) * 0.16 });
    } // 动作先按时间排好才写进来，这里不会插队
  }

  /* ───────── 时刻表：每个字在第几秒 ─────────
   * 有真配音就用逐词时刻；没有就按每个字大约念多久来估。两者给出的是同一种东西，后面的代码分不出来，也不需要分。 */
  const cost = c =>
    /[，、,]/.test(c)
      ? 0.28
      : /[；：;:]/.test(c)
        ? 0.32
        : /[。！？!?]/.test(c)
          ? 0.44
          : /[…—]/.test(c)
            ? 0.24
            : /\s/.test(c)
              ? 0.04
              : /[「」“”‘’"'（）()《》]/.test(c)
                ? 0
                : /[0-9]/.test(c)
                  ? 0.24
                  : /[a-zA-Z]/.test(c)
                    ? 0.075
                    : 0.212;
  const isPunct = c => /[\s，、；：。！？…—,.;:!?「」“”‘’"'（）()《》]/.test(c);

  /* 没有逐词时刻时，拿“标点”去对“静音”：念到标点一定会停，停顿就是现成的路标。 */
  function pinSilences(text, ts, dur, gaps) {
    const P = [],
      total = ts[text.length] || 1;
    for (let i = 0; i < text.length; i++)
      if (/[，。；：！？、—]/.test(text[i]) && i < text.length - 1) P.push({ i, t: (ts[i] / total) * dur });
    const n = P.length,
      m = gaps.length;
    if (!n || !m) return [];
    const best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)),
      from = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
    for (let i = 1; i <= n; i++)
      for (let j = 1; j <= m; j++) {
        const g = gaps[j - 1],
          hit = best[i - 1][j - 1] + Math.max(0, 1 + (g[1] - g[0]) * 2 - Math.abs(P[i - 1].t - g[0]) * 1.4);
        if (hit > best[i - 1][j] && hit > best[i][j - 1]) {
          best[i][j] = hit;
          from[i][j] = 1;
        } else if (best[i - 1][j] >= best[i][j - 1]) {
          best[i][j] = best[i - 1][j];
          from[i][j] = 2;
        } else {
          best[i][j] = best[i][j - 1];
          from[i][j] = 3;
        }
      }
    const pins = [];
    for (let i = n, j = m; i > 0 && j > 0; ) {
      const f = from[i][j];
      if (f === 1) {
        pins.push([P[i - 1].i, gaps[j - 1][0]], [P[i - 1].i + 1, gaps[j - 1][1]]);
        i--;
        j--;
      } else if (f === 2) i--;
      else j--;
    }
    return pins.reverse().sort((a, b) => a[0] - b[0]);
  }
  LE.charTimes = function (text, v) {
    const n = text.length,
      ts = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) ts[i + 1] = ts[i] + cost(text[i]);
    let last = n;
    while (last > 0 && isPunct(text[last - 1])) last--; // 句末标点不算在说话里
    if (!v || !v.dur) return { ts, end: ts[last], real: false };
    let pins = [[0, 0]];
    if (v.words && v.words.length) {
      let pos = 0;
      for (const [t, d, w] of v.words) {
        const i = text.indexOf(w, pos);
        if (i < 0) continue;
        pins.push([i, t], [i + w.length, t + d]);
        pos = i + w.length;
      }
    } else if (v.gaps) pins = pins.concat(pinSilences(text, ts, v.dur, v.gaps));
    pins.push([last, v.dur]);
    const ok = [pins[0]];
    for (const p of pins.slice(1)) {
      const q = ok[ok.length - 1];
      if (p[0] > q[0] && p[1] >= q[1]) ok.push(p);
      else if (p[0] === q[0] && p[1] > q[1]) q[1] = p[1];
    }
    const out = new Float64Array(n + 1).fill(v.dur);
    for (let s = 0; s + 1 < ok.length; s++) {
      const [i0, t0] = ok[s],
        [i1, t1] = ok[s + 1],
        span = ts[i1] - ts[i0] || 1;
      for (let i = i0; i <= i1; i++) out[i] = t0 + ((ts[i] - ts[i0]) / span) * (t1 - t0);
    }
    return { ts: out, end: v.dur, real: true };
  };

  /* ───────── 动作：一行字，说清“谁，变成什么” ───────── */
  const VERBS = new Set(["show", "hide", "move", "morph", "cam", "focus", "mark", "shake", "write"]);
  LE.parseAct = function (src) {
    const a = { src: String(src), dur: null, till: null, after: 0 };
    let s = a.src.trim().replace(/\s*(?:=>|=|→|->)\s*/g, " ");
    for (let go = true; go; ) {
      go = false;
      s = s.replace(/\s+(in|after|till)\s+(\S+)\s*$/, (_, k, x) => {
        go = true;
        if (k === "in") a.dur = parseFloat(x);
        else if (k === "after") a.after = parseFloat(x) || 0;
        else a.till = x;
        return "";
      });
    }
    const w = s.split(/\s+/);
    if (VERBS.has(w[0])) {
      a.verb = w[0];
      a.args = w
        .slice(1)
        .flatMap(x => (w[0] === "write" ? [x] : x.split(/[+,，、]/)))
        .filter(Boolean);
      a.rest = s.slice(w[0].length).trim();
    } else {
      a.verb = "set";
      const i = w[0].indexOf(".");
      a.id = i < 0 ? w[0] : w[0].slice(0, i);
      a.prop = i < 0 ? "" : w[0].slice(i + 1);
      const v = w.slice(1).join(" ");
      a.value =
        v === "" ? 1 : /^-?[\d.]+%$/.test(v) ? parseFloat(v) / 100 : /^-?\d*\.?\d+$/.test(v) ? parseFloat(v) : v;
    }
    return a;
  };

  /* ───────── 积木登记处 ───────── */
  LE.parts = LE.parts || {};
  LE.part = (name, def) => (LE.parts[name] = def);

  const SLOTS = {
    center: [50, 50],
    left: [24, 50],
    right: [76, 50],
    top: [50, 18],
    bottom: [50, 82],
    "top-left": [24, 22],
    "top-right": [76, 22],
    "bottom-left": [24, 78],
    "bottom-right": [76, 78],
  };
  const near = (list, x) => {
    let b = null,
      bd = 9;
    for (const y of list) {
      const d = dist(String(x), String(y));
      if (d < bd) {
        bd = d;
        b = y;
      }
    }
    return bd <= 3 ? b : null;
  };
  function dist(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
    return d[a.length][b.length];
  }

  const union = bs => {
    let a = 1e9,
      b = 1e9,
      c = -1e9,
      d = -1e9;
    for (const q of bs) {
      a = Math.min(a, q.x - q.w / 2);
      b = Math.min(b, q.y - q.h / 2);
      c = Math.max(c, q.x + q.w / 2);
      d = Math.max(d, q.y + q.h / 2);
    }
    return { x: (a + c) / 2, y: (b + d) / 2, w: c - a, h: d - b };
  };
  LE.union = union;

  /* 后一幕又声明了同一个名字：内容一样，是老演员走过来；内容不同，是另一样东西，内部改名，不会串台。 */
  const LOOK = new Set(["at", "size", "z", "tint", "free"]);
  const norm = s => (typeof s === "string" ? { is: "text", t: s } : s || {});
  const sameAs = (old, now) =>
    Object.keys(now).every(k => LOOK.has(k) || JSON.stringify(now[k]) === JSON.stringify(old[k]));
  function castNames(scenes) {
    const decl = new Map();
    let names = new Map();
    return scenes.map((sc, si) => {
      names = new Map(names);
      for (const [id, s0] of Object.entries(sc.stage || {})) {
        const s = norm(s0),
          uid = names.get(id);
        if (uid && sameAs(decl.get(uid), s)) continue;
        const u = decl.has(id) ? `${id}@${si + 1}` : id;
        names.set(id, u);
        decl.set(u, s);
      }
      return names;
    });
  }
  const called = (names, ref) => {
    const s = String(ref),
      i = s.indexOf("."),
      h = i < 0 ? s : s.slice(0, i),
      u = names.get(h);
    return u && u !== h ? u + (i < 0 ? "" : s.slice(i)) : s;
  };

  /* 某样东西（或它的一个部位）此刻在世界里占多大一块。镜头、圈注、连线、变形都问它。 */
  LE.box = function (film, ref, t) {
    const r = LE.find(film, ref);
    if (!r) return null;
    const { o, key } = r,
      p = o.pos.at(t),
      k = o.k * o.tr.scale.at(t);
    const b =
      (key && o.part.box && o.part.box(o, key, t)) ||
      (o.part.span ? o.part.span(o, t) : { x: 0, y: 0, w: o.g.w, h: o.g.h });
    if (b.world) return b;
    return { x: p[0] + b.x * k, y: p[1] + b.y * k, w: b.w * k, h: b.h * k };
  };
  /* 镜头对着一样东西时，把正站在它身上的也框进来；人是慢慢进框的，镜头不会跳一下 */
  const ridden = (film, ref, t) => {
    let b = LE.box(film, ref, t);
    if (!b || ref.includes(".")) return b;
    for (const r of film.objs.get(ref).riders || []) {
      const u = LE.step(0, 0.9, t - r.a) * (1 - LE.step(0, 0.9, t - r.b)) * film.objs.get(r.id).tr.appear.at(t);
      if (u <= 0) continue;
      const q = union([b, LE.box(film, r.id, t)]);
      b = { x: lerp(b.x, q.x, u), y: lerp(b.y, q.y, u), w: lerp(b.w, q.w, u), h: lerp(b.h, q.h, u) };
    }
    return b;
  };
  LE.find = function (film, ref) {
    if (!ref) return null;
    const s = String(ref),
      i = s.indexOf("."),
      id = i < 0 ? s : s.slice(0, i),
      o = film.objs.get(id);
    if (!o) return null;
    let key = i < 0 ? null : s.slice(i + 1);
    if (key && o.g.alias && o.g.alias[key]) key = o.g.alias[key]; // 可以用节点上的字来指它
    return { o, key };
  };

  /* ───────── 编译 ───────── */
  LE.compile = function (src, voice) {
    const issues = [],
      note = (lv, at, msg) => issues.push({ lv, at, msg });
    const film = {
      src,
      title: src.title || "未命名",
      one: src.one || "",
      recap: src.recap || null,
      issues,
      scenes: [],
      beats: [],
      objs: new Map(),
      order: [],
      cam: [],
      focus: [{ t: -1e9, refs: null }],
      marks: [],
      total: 0,
      real: false,
    };

    /* 1. 排时间：一句接一句，换幕多喘一口气 */
    let cur = 0.6;
    const cast = castNames(src.scenes || []);
    (src.scenes || []).forEach((sc, si) => {
      const S = {
        i: si,
        title: sc.title || `第 ${si + 1} 幕`,
        asks: sc.asks || "",
        src: sc,
        t0: cur,
        beats: [],
        names: cast[si],
      };
      const list = sc.beats || [];
      list.forEach((b, bi) => {
        if (typeof b === "string") b = { say: b };
        const text = String(b.say || "").trim(),
          c = LE.charTimes(text, voice && voice.get(text));
        if (c.real) film.real = true;
        const B = {
          i: film.beats.length,
          si,
          bi,
          text,
          src: b,
          t0: cur,
          t1: cur + c.end,
          ts: c.ts,
          cues: [],
          acts: [],
          where: `第 ${si + 1} 幕第 ${bi + 1} 句`,
        };
        B.think = b.ask || b.try ? b.for || (b.try ? 9 : 5) : 0;
        if (b.try) B.tryId = called(S.names, String(b.try).trim().split(/\s+/)[0]);
        B.t2 = B.t1 + (b.hold != null ? +b.hold : bi === list.length - 1 ? 0.75 : 0.3) + B.think;
        B.at = i => B.t0 + B.ts[clamp(i, 0, text.length)];
        cur = B.t2;
        film.beats.push(B);
        S.beats.push(B);
      });
      S.t1 = cur;
      film.scenes.push(S);
    });
    film.total = cur + 0.6;

    /* 2. 词 → 时刻 → 动作 */
    const acts = [];
    for (const B of film.beats) {
      const on = B.src.on || {},
        keys = Object.keys(on),
        found = [];
      keys.forEach((ph, n) => {
        let i,
          len = 0,
          t;
        if (ph === "^") t = B.t0;
        else if (ph === "$") t = B.t1;
        else {
          const m = ph.match(/^(.*?)#(\d+)$/),
            word = m ? m[1] : ph;
          let nth = m ? +m[2] : 1;
          i = -1;
          while (nth-- > 0) i = B.text.indexOf(word, i + 1);
          len = word.length;
          if (i < 0) {
            // 台词改过、锚点没跟上：找最像的一段，别让整句哑掉
            for (let L = word.length - 1; L >= 2 && i < 0; L--)
              for (let s = 0; s + L <= word.length && i < 0; s++) {
                i = B.text.indexOf(word.slice(s, s + L));
                if (i >= 0) len = L;
              }
            if (i < 0) {
              i = Math.floor((B.text.length * (n + 0.5)) / keys.length);
              len = 0;
            }
            note("warn", B.where, `“${word}”在台词里找不到，先放在最接近的位置`);
          }
          t = B.at(i) - LEAD;
        }
        found.push({ i, len, t: Math.max(0, t), list: [].concat(on[ph]) });
      });
      const times = found
        .map(f => f.t)
        .concat(B.t2)
        .sort((a, b) => a - b);
      for (const f of found) {
        const room = (times.find(x => x > f.t + 0.05) || B.t2) - f.t,
          refs = [];
        for (const s of f.list) {
          const a = LE.parseAct(s),
            nm = film.scenes[B.si].names;
          if (a.id) a.id = called(nm, a.id);
          if (a.args) a.args = a.args.map(x => called(nm, x));
          a.t = f.t + a.after;
          a.room = Math.max(0.3, room - a.after);
          a.beat = B;
          if (a.till) {
            const j = B.text.indexOf(a.till);
            if (j >= 0) a.dur = Math.max(0.2, B.at(j + a.till.length) - a.t);
            else note("warn", B.where, `till 后面的“${a.till}”在台词里找不到`);
          }
          acts.push(a);
          B.acts.push(a);
          refs.push(a);
        }
        if (f.len) B.cues.push({ a: f.i, b: f.i + f.len, t: f.t, acts: refs });
      }
      B.cues.sort((x, y) => x.a - y.a);
    }
    acts.forEach((a, i) => (a.n = i));
    acts.sort((a, b) => a.t - b.t || a.n - b.n);

    /* 3. 先扫一遍谁什么时候在台上，排版要用。第一次露面靠 show 或 morph 的，开幕时不在；
     * 先 hide 后 show 的是“走开又回来”，开幕时就在 */
    const stay = new Map(),
      enters = new Set(),
      leaves = new Map(),
      early = new Map();
    const come = (id, t) => {
        if (!leaves.has(id) && !stay.has(id)) enters.add(id);
        if (!stay.has(id)) stay.set(id, [t, 1e9]);
        else stay.get(id)[1] = 1e9;
        leaves.delete(id);
      },
      go = (id, t) => {
        leaves.set(id, t);
        if (stay.has(id)) stay.get(id)[1] = t;
        else (stay.set(id, [-1, t]), early.set(id, t));
      };
    for (const a of acts) {
      if (a.verb === "show") for (const id of a.args) come(id, a.t);
      if (a.verb === "hide") for (const id of a.args) go(id, a.t);
      if (a.verb === "morph") {
        come(a.args[1], a.t);
        go(a.args[0], a.t);
      }
    }

    /* 4. 搭台：所有幕都在同一个世界里，换幕只是镜头走过去 */
    for (const S of film.scenes) {
      const prev = film.scenes[S.i - 1],
        e = String(S.src.enter || "right").trim();
      let pl;
      const back = e.match(/^back\s+(\d+)$/),
        inside = e.match(/^in\s+(\S+)$/);
      if (!prev) pl = { x: 0, y: 0, k: 1 };
      else if (e === "same") pl = prev.place;
      else if (back && film.scenes[+back[1] - 1]) pl = film.scenes[+back[1] - 1].place;
      else if (inside && LE.find(film, called(prev.names, inside[1]))) {
        const b = LE.box(film, called(prev.names, inside[1]), -1),
          k = Math.min(b.w / W, b.h / H) * 0.86;
        pl = { x: b.x, y: b.y, k };
      } else if (e === "down") pl = { x: prev.place.x, y: prev.place.y + H * prev.place.k * 1.18, k: prev.place.k };
      else {
        if (inside) note("warn", `第 ${S.i + 1} 幕`, `enter 里的 ${inside[1]} 还不存在，改成往右走`);
        const far = Math.max(
          ...film.scenes
            .slice(0, S.i)
            .filter(s => s.place.k === 1)
            .map(s => s.place.x),
        );
        pl = { x: far + W * 1.16, y: prev.place.k === 1 ? prev.place.y : 0, k: 1 };
      }
      S.place = pl;
      const specs = Object.entries(S.src.stage || {}),
        loose = specs.filter(([, s]) => !s.at && s.is !== "link");
      for (const [name, s0] of specs) {
        const id = S.names.get(name),
          spec = Object.assign({}, norm(s0)),
          kind = LE.parts[spec.is] ? spec.is : LE.parts[spec.icon] ? spec.icon : spec.icon ? "thing" : "text";
        if (!LE.parts[spec.is] && spec.is)
          note(
            "error",
            `第 ${S.i + 1} 幕`,
            `没有叫 ${spec.is} 的积木${near(Object.keys(LE.parts), spec.is) ? "，是不是 " + near(Object.keys(LE.parts), spec.is) : ""}`,
          );
        for (const k of ["from", "to", "runner"]) if (typeof spec[k] === "string") spec[k] = called(S.names, spec[k]);
        const xy = where(spec.at, name, loose, pl, S);
        if (film.objs.has(id)) {
          acts.push({ verb: "move", args: [id], to: xy, t: S.t0, dur: 1.4, room: 1.4, beat: S.beats[0], n: -1 });
          continue;
        } // 老演员换场：走过来，不重画
        const part = LE.parts[kind],
          g = part.make(spec, id),
          size = +spec.size || 1;
        const o = {
          id,
          _film: film,
          is: kind,
          spec,
          part,
          g,
          scene: S,
          z: spec.z || part.z || 0,
          k: pl.k * size,
          base: xy,
          tr: {},
          tint: spec.tint || part.tint || "ink",
          first: S.t0,
          last: S.t1,
        };
        const props = Object.assign({ appear: 0, scale: 1, tint: o.tint }, g.props);
        for (const p in props) o.tr[p] = new Track(props[p]);
        for (const p in spec)
          if (o.tr[p] && typeof spec[p] !== "object" && !(g.keep && g.keep.includes(p))) o.tr[p] = new Track(spec[p]);
        if (!enters.has(id)) {
          stay.set(id, [S.t0, stay.has(id) ? stay.get(id)[1] : 1e9]);
          o.auto = true;
        }
        film.objs.set(id, o);
        film.order.push(o);
      }
      settle(film, S, stay, note);
      if (prev && S.place.k === 1 && !back && e !== "same" && e !== "down") nestle(film, S, acts);
      for (const o of film.order)
        if (o.scene === S && o.part.ride && o.spec.runner) {
          const q = film.objs.get(o.spec.runner);
          if (q && !q.spec.at && q.scene === S) {
            const l = o.part.spot(o, 0);
            q.base = [o.base[0] + l[0] * o.k, o.base[1] + l[1] * o.k];
          }
        } // 走路的人没写位置，就站在起点
      for (const o of film.order) if (o.scene === S) o.pos = new Pos(o.base);
    }
    acts.sort((a, b) => a.t - b.t || a.n - b.n);

    function where(at, id, loose, pl, S) {
      let p = Array.isArray(at) ? at : SLOTS[at];
      if (typeof at === "string" && !p) {
        const m = at.match(/^(below|above|left of|right of)\s+(\S+)$/);
        if (m && S) m[2] = called(S.names, m[2]);
        const q = m && LE.find(film, m[2]);
        if (q) {
          const b = q.o.pos
              ? LE.box(film, m[2], -1)
              : { x: q.o.base[0], y: q.o.base[1], w: q.o.g.w * q.o.k, h: q.o.g.h * q.o.k },
            d = 34 * pl.k,
            sp = 90 * pl.k;
          return m[1] === "below"
            ? [b.x, b.y + b.h / 2 + d + sp / 2]
            : m[1] === "above"
              ? [b.x, b.y - b.h / 2 - d - sp / 2]
              : m[1] === "left of"
                ? [b.x - b.w / 2 - d - sp, b.y]
                : [b.x + b.w / 2 + d + sp, b.y];
        }
      }
      if (!p) {
        const i = loose.findIndex(([x]) => x === id);
        p = [((i + 0.5) / Math.max(1, loose.length)) * 100, 50];
      }
      return [pl.x + (p[0] / 100 - 0.5) * W * pl.k, pl.y + (p[1] / 100 - 0.5) * H * pl.k];
    }

    /* 5. 演员自动上场：剧本忘了写 show 的，开幕就在。一开口就 hide 的，是想先藏着，别让它闪一下 */
    let nAuto = 0;
    for (const o of film.order)
      if (o.auto && !(early.get(o.id) <= o.scene.t0 + 0.3))
        o.tr.appear.put(o.scene.t0 + 0.15 + (nAuto++ % 5) * 0.14, o.part.grow || 0.7, 1, ease.linear);

    /* 6. 动作 → 轨道 */
    let doing = null;
    const pointed = [];
    const T = ref => {
      const r = LE.find(film, ref);
      if (r && r.key && doing) pointed.push([doing, r]);
      return r;
    };
    const camTo = (t, box, x = {}) => film.cam.push(Object.assign({ a: t, box, zoom: 1, dur: null, k: 1 }, x));
    for (const S of film.scenes) {
      // 每幕开头，镜头自己走到新台子前
      const prev = film.scenes[S.i - 1],
        first = S.beats[0],
        own = first && first.acts.some(a => a.verb === "cam" && a.t < S.t0 + 0.7);
      if (!own && (!prev || prev.place !== S.place))
        camTo(Math.max(0, S.t0 - 0.35), frameOf(film, S), { k: S.place.k });
    }
    const seen = a => {
      for (const id of a.args || []) {
        const r = T(id);
        if (r) {
          r.o.first = Math.min(r.o.first, a.t);
          r.o.last = Math.max(r.o.last, a.beat.t2);
        }
      }
    };
    for (const a of acts) {
      doing = a;
      const w = a.beat.where,
        miss = id => {
          const base = String(id).split(".")[0],
            g = near([...film.objs.keys()], base);
          note("error", w, `“${a.src || a.verb}”里的 ${base} 不在台上${g ? "，是不是 " + g : ""}`);
        };
      if (a.verb !== "set") seen(a);
      if (a.verb === "show")
        a.args.forEach((id, i) => {
          const r = T(id);
          if (!r) return miss(id);
          const d = a.dur || r.o.part.grow || 0.7;
          r.o.tr.appear.put(a.t + i * 0.16, d, 1, ease.linear);
        });
      else if (a.verb === "hide")
        a.args.forEach(id => {
          const r = T(id);
          if (!r) return miss(id);
          r.o.tr.appear.put(a.t, a.dur || 0.4, 0, ease.io);
        });
      else if (a.verb === "move") {
        const r = T(a.args[0]);
        if (!r) {
          miss(a.args[0]);
          continue;
        }
        let to = a.to;
        const tg = a.args.slice(1);
        if (!to && tg.length >= 2 && tg.every(x => /^-?[\d.]+%?$/.test(x)))
          to = where(tg.map(parseFloat), null, [], r.o.scene.place);
        if (!to && SLOTS[tg[0]]) to = where(tg[0], null, [], a.beat ? film.scenes[a.beat.si].place : r.o.scene.place);
        if (!to) {
          const q = T(tg[0]);
          if (!q) {
            miss(tg[0]);
            continue;
          }
          const b = LE.box(film, tg[0], a.t),
            seat = q.o.part.seat;
          to = seat ? [b.x, b.y - b.h / 2 - r.o.g.h * r.o.k * 0.42] : [b.x, b.y];
          q.o.last = Math.max(q.o.last, a.beat.t2);
          a.onto = q.o;
        }
        if (r.o.on) r.o.on.b = a.t;
        r.o.on = null;
        if (a.onto && a.onto !== r.o)
          (a.onto.riders = a.onto.riders || []).push((r.o.on = { id: r.o.id, a: a.t, b: 1e9 }));
        const p = r.o.pos.at(a.t),
          d = Math.hypot(to[0] - p[0], to[1] - p[1]),
          dur = a.dur || clamp(d / 620, 0.45, 1.5);
        if (r.o.on) r.o.on.a = a.t + dur * 0.55; // 快落下来了，镜头才把它算进去，不去追半路上的
        r.o.pos.go(a.t, dur, to, a.to ? 0 : d * 0.16);
      } else if (a.verb === "morph") {
        const x = T(a.args[0]),
          y = T(a.args[1]);
        if (!x) {
          miss(a.args[0]);
          continue;
        }
        if (!y) {
          miss(a.args[1]);
          continue;
        }
        const dur = a.dur || 2;
        y.o.morph = { t: a.t, dur, from: x.o };
        x.o.tr.appear.put(a.t + dur * 0.55, 0.01, 0, ease.linear);
        y.o.tr.appear.put(a.t, 0.01, 1, ease.linear);
      } else if (a.verb === "cam") {
        let args = a.args.slice(),
          zoom = 1;
        const z = args.length && args[args.length - 1].match(/^x?([\d.]+)x?$/);
        if (z) {
          zoom = +z[1];
          args.pop();
        }
        if (args[0] === "follow") {
          const r = T(args[1]);
          if (!r) {
            miss(args[1]);
            continue;
          }
          const ww = (860 / zoom) * r.o.scene.place.k;
          camTo(
            a.t,
            tt => {
              const p = r.o.pos.at(tt);
              return { x: p[0], y: p[1], w: ww, h: ww * 0.5, raw: 1 };
            },
            { dur: a.dur, follow: 1, k: r.o.scene.place.k },
          );
        } else if (!args.length || args[0] === "wide") {
          const n = args[1] && film.scenes[+args[1] - 1],
            S = n || film.scenes[a.beat.si];
          camTo(a.t, frameOf(film, S), { zoom, dur: a.dur, k: S.place.k });
        } else {
          const ok = args.filter(x => T(x) || (miss(x), 0));
          if (ok.length)
            camTo(a.t, tt => union(ok.map(x => ridden(film, x, tt))), {
              zoom,
              dur: a.dur,
              refs: ok,
              k: T(ok[0]).o.scene.place.k,
            });
        }
      } else if (a.verb === "focus") {
        const refs = a.args.filter(x => x !== "none" && (T(x) || (miss(x), 0)));
        film.focus.push({
          t: a.t,
          refs: refs.length
            ? refs.map(x => {
                const r = T(x);
                return r.key ? r.o.id + "." + r.key : r.o.id;
              })
            : null,
          end: a.beat.t2,
        });
      } else if (a.verb === "mark") {
        const style = ["ring", "under", "cross"].includes(a.args[a.args.length - 1]) ? a.args.pop() : "ring";
        a.args.forEach((id, i) =>
          T(id)
            ? film.marks.push({
                t: a.t + i * 0.25,
                end: a.t + i * 0.25 + (a.dur || (style === "ring" ? 2.2 : Math.max(1.6, a.beat.t2 - a.t))),
                ref: id,
                style,
              })
            : miss(id),
        );
      } else if (a.verb === "shake")
        a.args.forEach(id => {
          if (id === "cam") return (film.jolts = film.jolts || []).push(a.t);
          const r = T(id);
          if (!r) return miss(id);
          (r.o.shakes = r.o.shakes || []).push(a.t);
        });
      else if (a.verb === "write") {
        const r = T(a.args[0]);
        if (!r) {
          miss(a.args[0]);
          continue;
        }
        const s = a.rest.slice(a.args[0].length).trim();
        r.o.tr.t
          ? r.o.tr.t.put(a.t, a.dur || clamp(s.length * 0.07, 0.4, 1.6), s, ease.linear)
          : note("error", w, `${a.args[0]} 上没有可改的字`);
      } else {
        const r = T(a.id);
        if (!r) {
          miss(a.id);
          continue;
        }
        const o = r.o;
        o.first = Math.min(o.first, a.t);
        o.last = Math.max(o.last, a.beat.t2);
        let prop = a.prop;
        if (!o.tr[prop] && o.g.alias) {
          const [h, ...tl] = prop.split(".");
          prop = o.g.alias[prop] || [o.g.alias[h] || h, ...tl].join(".");
        }
        if (!o.tr[prop]) {
          const g = near(Object.keys(o.tr), prop);
          note(
            "error",
            w,
            `${a.id}（${o.is}）没有 ${a.prop || "这个"} 旋钮${g ? "，是不是 " + g : ""}；它有：${Object.keys(o.tr)
              .filter(x => !["appear", "scale", "tint"].includes(x))
              .join(" ")}`,
          );
          continue;
        }
        const leaf = prop.split(".").pop(),
          nat = o.part.pace && (o.part.pace[prop] || o.part.pace[leaf]);
        const dur = a.dur || nat || clamp(a.room, 0.5, 1.5);
        if (o.is === "link" && (prop === "to" || prop === "from"))
          a.value = called(film.scenes[a.beat.si].names, a.value);
        if (typeof o.tr[prop].k[0].to === "number" && typeof a.value !== "number") {
          note("error", w, `${a.id}.${prop} 要一个数，写的是“${a.value}”`);
          continue;
        }
        o.tr[prop].put(a.t, dur, a.value, o.part.ease && o.part.ease[leaf] ? ease[o.part.ease[leaf]] : ease.io);
        if (o.part.ride && o.part.ride.prop === prop && o.spec.runner) {
          const q = T(o.spec.runner);
          if (q) {
            const f = o.part.ride.fn;
            if (q.o.on) {
              q.o.on.b = a.t;
              q.o.on = null;
            }
            q.o.pos.ride(a.t, dur, tt => {
              const p = o.pos.at(tt),
                l = f(o, tt),
                k = o.k * o.tr.scale.at(tt);
              return [p[0] + l[0] * k, p[1] + l[1] * k];
            });
            q.o.first = Math.min(q.o.first, a.t);
          }
        }
      }
    }
    film.cam.sort((a, b) => a.a - b.a);
    if (!film.cam.length) camTo(0, { x: 0, y: 0, w: W, h: H });
    /* 聚光只照这一句；下一句没接着照，就把灯打开 */
    film.focus.sort((a, b) => a.t - b.t);
    const off = film.focus.filter((f, i, all) => f.refs && !(all[i + 1] && all[i + 1].t <= f.end + 0.6));
    film.focus = film.focus.concat(off.map(f => ({ t: f.end, refs: null }))).sort((a, b) => a.t - b.t);
    /* 把同一层的全点了名，说的就是“这一层”，下面挂着的不跟着亮；只点一个，说的是“这一支” */
    for (const f of film.focus) {
      const by = new Map();
      for (const r of f.refs || []) {
        const j = r.indexOf(".");
        if (j > 0) by.set(r.slice(0, j), (by.get(r.slice(0, j)) || new Set()).add(r.slice(j + 1)));
      }
      for (const [id, ks] of by) {
        const o = film.objs.get(id),
          deep = k => k.split(".").length,
          d = deep([...ks][0]),
          all = o && (o.part.touch || o.part.keys) ? (o.part.touch || o.part.keys)(o) : [],
          same = all.filter(k => k !== "root" && deep(k) === d);
        if (same.length > 1 && same.every(k => ks.has(k))) (f.flat = f.flat || new Set()).add(id);
      }
    }

    /* 7. 会动的模型先整段算好，画的时候只查表 */
    for (const o of film.order) {
      for (const S of film.scenes) if (S.place === o.scene.place) o.last = Math.max(o.last, S.t1);
      if (o.part.prepare) o.sim = o.part.prepare(o, film);
    }

    /* 8. 指名道姓的东西，真有吗？没有的，画面会退一步指着整个东西，所以一定要说出来 */
    const told = new Set(),
      tell = (at, msg) => told.has(at + msg) || (told.add(at + msg), note("error", at, msg)),
      spots = (LE.spots = o => [
        ...new Set([
          ...(o.part.spots ? o.part.spots(o) : []),
          ...(o.part.keys ? o.part.keys(o) : []),
          ...Object.keys(o.tr)
            .filter(k => k.includes("."))
            .map(k => k.split(".")[0]),
        ]),
      ]);
    for (const [a, { o, key }] of pointed) {
      if (o.part.box && o.part.box(o, key, a.t)) continue;
      const has = spots(o),
        g = near(has.concat(Object.keys(o.g.alias || {})), key);
      tell(
        a.beat.where,
        `“${a.src || a.verb}”：${o.id}（${o.is}）${has.length ? `没有叫 ${key} 的部位${g ? "，是不是 " + g : ""}；它有：${has.join(" ")}` : "没有能单独指的部位，直接写它的名字"}`,
      );
    }
    for (const o of film.order) {
      const at = `第 ${o.scene.i + 1} 幕`;
      if (o.is === "link")
        for (const n of ["from", "to"]) {
          const r = o.spec[n],
            q = LE.find(film, r);
          if (!q) tell(at, `连线 ${o.id} 的 ${n} ${r ? `指着 ${r}，可台上没有它` : "没写"}`);
          else if (q.key && !(q.o.part.box && q.o.part.box(q.o, q.key, 0)))
            tell(at, `连线 ${o.id} 的 ${n}：${q.o.id} 没有叫 ${q.key} 的部位；它有：${spots(q.o).join(" ")}`);
        }
      if (o.spec.runner && !film.objs.has(o.spec.runner))
        tell(at, `${o.id} 的 runner 写的是 ${o.spec.runner}，可台上没有它`);
    }
    for (const B of film.beats)
      if (B.tryId) {
        const o = film.objs.get(B.tryId);
        if (!o || !o.part.poke)
          tell(
            B.where,
            `try 后面先写一个能点的东西：tree、tank、flow、scale 都行；${o ? `${B.tryId} 是 ${o.is}，点不了` : `台上没有 ${B.tryId}`}`,
          );
      }
    film.now = t => {
      const bs = film.beats;
      let i = bs.length - 1;
      while (i > 0 && bs[i].t0 > t) i--;
      return { beat: bs[i], scene: film.scenes[bs[i] ? bs[i].si : 0] };
    };
    if (LE.review) LE.review(film, note);
    return film;
  };

  /* 一幕的取景：把台上所有东西框进来，太小的台子也别贴脸 */
  function frameOf(film, S) {
    const os = film.order.filter(o => o.scene.place === S.place && o.scene.i <= S.i && !o.part.loose),
      pl = S.place;
    const own = film.order.filter(o => o.scene === S && !o.part.loose);
    const list = (own.length ? own : os).map(o => ({ x: o.base[0], y: o.base[1], w: o.g.w * o.k, h: o.g.h * o.k }));
    if (!list.length) return { x: pl.x, y: pl.y, w: W * pl.k, h: H * pl.k };
    const u = union(list);
    return { x: u.x, y: u.y, w: Math.max(u.w, W * 0.5 * pl.k), h: Math.max(u.h, H * 0.5 * pl.k) };
  }

  /* 新的一幕贴着前面的摆：近到能同框比较，远到各拍各的时候互相不露头 */
  function nestle(film, S, acts) {
    const box = o => ({ x: o.base[0], y: o.base[1], w: o.g.w * o.k, h: o.g.h * o.k }),
      solid = o => !o.part.loose;
    const own = film.order.filter(o => o.scene === S && solid(o)),
      old = film.order.filter(o => o.scene !== S && solid(o));
    if (!own.length || !old.length) return;
    const A = union(own.map(box)),
      half = u => (Math.max(u.w, u.h * 1.9, 640) * 1.13) / 2,
      prev = film.scenes[S.i - 1],
      P = union(
        film.order
          .filter(o => o.scene.place === prev.place && solid(o))
          .map(box)
          .concat({ x: prev.place.x, y: prev.place.y, w: 1, h: 1 }),
      );
    const right = Math.max(
        ...old.map(o => {
          const b = box(o);
          return b.x + b.w / 2;
        }),
      ),
      x = Math.max(right + 60 + half(A), P.x + half(P) + 60 + A.w / 2),
      dx = x - A.x;
    if (dx > 0) return; // 只往近处挪
    S.place = { x: S.place.x + dx, y: S.place.y, k: 1 };
    for (const o of film.order) if (o.scene === S) o.base[0] += dx;
    for (const a of acts) if (a.to && a.beat === S.beats[0] && a.n === -1) a.to = [a.to[0] + dx, a.to[1]];
  }

  /* 排版兜底：同时在台上的两样东西压到一起，就各让半步 */
  function settle(film, S, stay, note) {
    const os = film.order.filter(
        o =>
          o.scene.place === S.place && !o.part.loose && !o.spec.free && !film.order.some(w => w.spec.runner === o.id),
      ),
      pad = 14 * S.place.k;
    const both = (a, b) => {
      const p = stay.get(a.id) || [0, 1e9],
        q = stay.get(b.id) || [0, 1e9];
      return Math.min(p[1], q[1]) - Math.max(p[0], q[0]) > 0.6;
    };
    const box = o => ({ x: o.base[0], y: o.base[1], w: o.g.w * o.k, h: o.g.h * o.k });
    let left = [];
    for (let it = 0; it < 80; it++) {
      left = [];
      for (let i = 0; i < os.length; i++)
        for (let j = i + 1; j < os.length; j++) {
          const a = os[i],
            b = os[j];
          if ((a.pos && b.pos) || !both(a, b)) continue;
          const p = box(a),
            q = box(b),
            ox = (p.w + q.w) / 2 + pad - Math.abs(p.x - q.x),
            oy = (p.h + q.h) / 2 + pad - Math.abs(p.y - q.y);
          if (ox <= 0 || oy <= 0) continue;
          left.push([a, b]);
          const ma = a.pos ? 0 : b.pos ? 1 : 0.5,
            mb = 1 - ma,
            ax = ox < oy ? 0 : 1,
            d = Math.min(ox, oy) * 0.55,
            s = (ax ? p.y < q.y : p.x < q.x) ? -1 : 1;
          a.base[ax] += s * d * ma;
          b.base[ax] -= s * d * mb;
        }
      if (!left.length) break;
    }
    for (const [a, b] of left)
      note("warn", `第 ${S.i + 1} 幕`, `${a.id} 和 ${b.id} 挤在一起，挪不开；给它们换个位置或缩小 size`);
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

/* Live Explainer v2 · 2/7 画笔
 * 纸面、墨线、少量颜色。颜色按意思取名，不按色相取名：一种颜色在全片只说一件事。
 *   key  橙  现在该看的、正在走的      flow 蓝  在流动的东西（水、流量、钱）
 *   bad  红  出问题                    ok   绿  成立、堵住、通过
 *   ink  墨  其余一切                  mute 灰  退到后面的 */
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
      key: "#E8800C",
      flow: "#2F80C4",
      bad: "#D5402B",
      ok: "#1D8A60",
      soft: { ink: "#EFE8DA", mute: "#F1ECE1", key: "#FCE3BE", flow: "#CFE5F6", bad: "#F9D5CD", ok: "#CBEBDC" },
      word: { ink: "#2A251F", mute: "#786F60", key: "#A25400", flow: "#1D5C94", bad: "#B22E1B", ok: "#126846" },
    },
    night: {
      bg0: "#1D2130",
      bg1: "#12151F",
      dot: "rgba(190,205,240,.13)",
      shade: "rgba(0,0,0,.35)",
      card: "#262B3C",
      ink: "#F0EBDF",
      mute: "#8F96AA",
      key: "#FFAA3B",
      flow: "#5DAEF2",
      bad: "#FF6F59",
      ok: "#4FD09A",
      soft: { ink: "#333A4F", mute: "#2A3042", key: "#4F3B1C", flow: "#20405C", bad: "#552A27", ok: "#1E4A3B" },
      word: { ink: "#F0EBDF", mute: "#A6ADC0", key: "#FFBE66", flow: "#8AC6F8", bad: "#FF9380", ok: "#7BE0B6" },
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
      this.seed = 1;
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
    fill(pts, { c = "card", a = 1, dx = 0, dy = 0 } = {}) {
      if (a <= 0) return;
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
    solid(pts, { fill = "card", c = "ink", w = 5, p = 1, seed = 1, dash = null, shade = 7, a = 1 } = {}) {
      if (p <= 0) return;
      if (pts.length < 12) pts = Pen.poly(pts);
      const f = clamp((p - 0.45) / 0.45);
      if (shade && f > 0) this.fill(pts, { c: this.th.shade, a: f * a, dx: shade * 0.6, dy: shade });
      if (fill) this.fill(pts, { c: fill, a: f * a });
      this.line(pts, { c, w, p: clamp(p / 0.7), close: true, seed, dash, a });
    }
    text(
      s,
      x,
      y,
      { s: size = 36, c = "ink", al = "center", wt = 700, p = 1, halo = 0, max = 0, a = 1, lh = 1.32 } = {},
    ) {
      s = String(s == null ? "" : s);
      if (!s || p <= 0 || a <= 0) return;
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
      this.fill([b, f(0.46), [b[0] - s * 0.68 * Math.cos(an), b[1] - s * 0.68 * Math.sin(an)], f(-0.46)], { c, a });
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
        back = Math.min(l * 0.9, 9),
        tail = q.slice(0, -1).concat([[e[0] - ((e[0] - d[0]) / l) * back, e[1] - ((e[1] - d[1]) / l) * back]]);
      this.line(tail, Object.assign({}, o, { p: 1 }));
      if (o.head !== false) this.head(q, { c: o.c || "ink", s: o.hs || 20 });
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

/* Live Explainer v2 · 3/7 积木
 * 每块积木是一台可调的小机器：剧本只拧旋钮，水怎么漏、人怎么挤、灯为什么灭，由模型自己算。
 *
 * 写一块新积木 = LE.part("名字", { … })，必须有的只有两样：
 *   make(spec)             → { w, h, props:{旋钮:初值}, … }   尺寸和旋钮。本地坐标以 (0,0) 为中心
 *   draw(q, o, t, a, env)  纯函数，只许看 t。a 是出场进度 0→1，要画成“长出来”，不是淡入。q 是画笔，见 02-pen.js
 * 要模拟的：
 *   prepare(o, film)       整段过程先算好存进 o.sim，draw 只查表。这样拖到哪一秒都对
 *   moving(o, t)           此刻是不是真有事在发生。体检靠它判断画面停没停
 * 让别人够得着的：
 *   box(o, 部位, t)        某个部位此刻的盒子：镜头、圈注、连线、变形全问它
 *   span(o, t)             整体此刻的盒子（会变大变小的才需要）
 *   spots(o)               有哪些部位，写错名字时用来提示；旋钮里带点的（jam.leak）会自动算进去
 *   touch(o) + poke(o, 部位, t)  哪些部位能点，点了拧哪个旋钮，返回 { prop, to }
 *   tell(o, t)             用一句话说出此刻的样子，“问 AI”会带上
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
      for (const [x, y, bad, al] of near)
        env.sprite(q, bad ? "bot" : who, x, y, bad ? "bad" : o.tint === "ink" ? "ink" : o.tint, al);
      const cn = V(o, "count", t);
      if (cn > 0) {
        const n = S.outside(t) * (o.spec.each || 1),
          s = n >= 1e4 ? (n / 1e4).toFixed(1) + " 万" : String(Math.round(n));
        q.tag(`${o.spec.countName || "门外"} ${s} 人`, gs[0].x - 235, -h / 2 - 30, {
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
        c.globalAlpha *= env.lit(l.k);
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
      };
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
        let a = pw();
        while (s[i] === "*" || s[i] === "/") {
          const o = s[i++],
            b = pw(),
            c = a;
          a = o === "*" ? e => c(e) * b(e) : e => c(e) / b(e);
        }
        return a;
      },
      pw = () => {
        const a = un();
        if (s[i] === "^") {
          i++;
          const b = pw();
          return e => Math.pow(a(e), b(e));
        }
        return a;
      },
      un = () => {
        if (s[i] === "-") {
          i++;
          const a = un();
          return e => -a(e);
        }
        return at();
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
      return e => (w[0] in e ? e[w[0]] : NaN);
    };
    return sum();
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

/* Live Explainer v2 · 4/7 体检
 * 编译完顺手查一遍：写错的名字、压不住的排版，还有最要紧的“PPT 味”——嘴在讲，画面却停着。
 * 网页端的 AI 看不到画面，所以能自动补救的都已经在内核里补了；这里只管把问题说清楚。 */
(function (G) {
  "use strict";
  const LE = G.LE;
  /* t 这一刻，画面上有没有事情真的在发生。呼吸、发光这类装饰不算。 */
  LE.alive = function (film, t) {
    for (const c of film.cam) if (c.a <= t && t < c.a + (c.dur || 1.3) && c !== film.cam[0]) return true;
    for (const m of film.marks) if (m.t <= t && t < m.t + 0.5) return true;
    for (const f of film.focus) if (f.t <= t && t < f.t + 0.5) return true;
    for (const o of film.order) {
      if (o.morph && o.morph.t <= t && t < o.morph.t + o.morph.dur) return true;
      if (o.tr.appear.at(t) <= 0) continue;
      for (const n in o.tr) {
        const s = o.tr[n].seg(t);
        if (t < s.b && s.from !== s.to) return true;
      }
      const k = o.pos.k;
      for (let i = k.length - 1; i > 0; i--)
        if (k[i].a <= t) {
          if (t < k[i].b) return true;
          break;
        }
      if (o.shakes && o.shakes.some(x => x <= t && t < x + 0.8)) return true;
      if (o.part.moving && o.first <= t + 1 && t <= o.last + 1 && o.part.moving(o, t)) return true;
    }
    return false;
  };
  LE.stillness = function (film, dt = 0.2) {
    const runs = [];
    let from = null,
      still = 0;
    const wait = t => {
      const b = film.now(t).beat;
      return b && b.think && t >= b.t1;
    }; // 停下来让人想的那几秒不算
    let span = 0;
    for (let t = 0.6; t < film.total - 0.6; t += dt) {
      if (wait(t)) {
        if (from != null) runs.push([from, t]);
        from = null;
        continue;
      }
      span += dt;
      if (LE.alive(film, t)) {
        if (from != null) runs.push([from, t]);
        from = null;
      } else {
        still += dt;
        if (from == null) from = t;
      }
    }
    if (from != null) runs.push([from, film.total - 0.6]);
    return { ratio: still / Math.max(1, span), runs: runs.filter(r => r[1] - r[0] > 2.4) };
  };
  LE.review = function (film, note) {
    const S = film.src;
    if (!S.one) note("warn", "开头", "没写 one：看完只记住一句话，是哪句？先想清楚再写后面");
    film.scenes.forEach((s, i) => {
      if (!s.asks) note("warn", `第 ${i + 1} 幕`, "没写 asks：这一幕开头，学生心里正想问什么？");
      else if (!/[？?]\s*$/.test(s.asks)) note("warn", `第 ${i + 1} 幕`, "asks 要写成学生会问出口的一句话，用问号结尾");
      if (!s.beats.length) note("error", `第 ${i + 1} 幕`, "一句台词都没有");
    });
    const first = new Map();
    (S.terms || []).forEach(w =>
      first.set(
        w,
        film.beats.findIndex(b => b.text.includes(w)),
      ),
    );
    first.forEach((i, w) => {
      if (i >= 0 && i < 4) note("warn", film.beats[i].where, `名词“${w}”出场太早：先让人看见现象，再给名字`);
    });
    for (const b of film.beats) {
      if (!b.acts.length && !b.think && b.t2 - b.t0 > 2.4)
        note("warn", b.where, "这一句画面上什么都没发生：找出句子里的动词，让它动起来");
      if (b.text.length > 48) note("warn", b.where, `一句 ${b.text.length} 个字，一口气念不完，拆开`);
      const m = b.text.match(/首先|其次|再次|综上|总而言之|第[一二三四五]点|下面我们|接下来我们|本节|本章|众所周知/);
      if (m) note("warn", b.where, `“${m[0]}”是念稿子的话，换成当面说话`);
      if (/[（(\/|*#]/.test(b.text)) note("warn", b.where, "台词里有括号、斜杠或记号，念出来会怪");
    }
    for (const o of film.order)
      if (o.is === "text" && String(o.spec.t || "").length > 18)
        note("warn", `第 ${o.scene.i + 1} 幕`, `台上的字“${o.spec.t.slice(0, 10)}…”太长，留给嘴说`);
    const live = film.order.filter(o => !["text", "thing", "link"].includes(o.is)).length;
    if (film.order.length > 3 && !live) note("warn", "全片", "台上只有字、图标和箭头：至少有一处换成会自己运转的积木");
    for (const c of film.cam)
      if (c.refs) {
        const t = c.a + 1;
        if (
          c.refs.every(r => {
            const q = LE.find(film, r);
            return q && q.o.tr.appear.at(t) <= 0;
          })
        ) {
          const w = film.now(c.a).beat;
          note("warn", w ? w.where : "", `镜头对着 ${c.refs.join("、")}，可它还没上场`);
        }
      }
    /* 所有幕都在同一个世界里，位置写到台子外面，就会撞上隔壁那一幕 */
    const solid = film.order.filter(o => o.is !== "link" && o.pos.k.length < 2 && o.scene.place.k === 1);
    solid.forEach((b, j) => {
      for (const a of solid.slice(0, j)) {
        if (a.scene.place === b.scene.place) continue;
        const t = Math.max(a.scene.t1, b.scene.t1) - 0.1;
        if (a.tr.appear.at(t) < 0.5 || b.tr.appear.at(t) < 0.5) continue;
        const A = LE.box(film, a.id, t),
          B = LE.box(film, b.id, t),
          w = Math.min(A.x + A.w / 2, B.x + B.w / 2) - Math.max(A.x - A.w / 2, B.x - B.w / 2),
          h = Math.min(A.y + A.h / 2, B.y + B.h / 2) - Math.max(A.y - A.h / 2, B.y - B.h / 2);
        if (w > 0 && h > 0 && w * h > 0.06 * Math.min(A.w * A.h, B.w * B.h))
          note(
            "warn",
            `第 ${b.scene.i + 1} 幕`,
            `${b.id} 和第 ${a.scene.i + 1} 幕的 ${a.id} 压在一起：at 的横坐标写在 0 到 100 之间，或者另开一幕`,
          );
      }
    });
    /* 刚变好就又变回去：看的人还没看清，画面已经收走了 */
    for (const o of film.order)
      for (const n in o.tr) {
        const k = o.tr[n].k;
        if (o.part.ease && o.part.ease[n.split(".").pop()]) continue; // 走路、走时间：退回起点再走一遍，是正常的
        for (let j = 1; j + 1 < k.length; j++) {
          const A = k[j],
            B = k[j + 1];
          if (A.from === A.to || B.to !== A.from || B.a - A.b > 0.5) continue;
          const w = film.now(A.a + 0.2).beat;
          note(
            "warn",
            w ? w.where : "",
            `${o.id}${n === "appear" ? "" : "." + n} 刚变好就又变回去，来不及看清：让它挂在更早的字上，或者这句后面多停一会儿（hold）`,
          );
        }
      }
    film.still = LE.stillness(film);
    for (const [a, b] of film.still.runs)
      note("warn", film.now(a).beat.where, `有 ${(b - a).toFixed(1)} 秒画面停着：让镜头走，或者让哪样东西继续变`);
    depth(film, note);
  };

  /* 长短不看时间，看知识：该拐的弯拐到了没有，有没有在原地打转。
   * 真懂没懂机器判断不了，这里只抓几个确定的迹象，剩下的把“一路问下来”打印出来，让写的人自己对。 */
  const pairs = s => {
    const x = s.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, ""),
      g = new Set();
    for (let i = 0; i + 1 < x.length; i++) g.add(x.slice(i, i + 2));
    return g;
  };
  function depth(film, note) {
    const bs = film.beats,
      G = bs.map(b => pairs(b.text)),
      turned = b => b.acts.some(a => a.verb === "set" || a.verb === "morph");
    /* 讲长了：同一句话换个说法又说一遍 */
    for (let j = 1; j < bs.length; j++)
      for (let i = 0; i < j; i++) {
        const n = Math.min(G[i].size, G[j].size);
        if (n < 8) continue;
        let same = 0;
        for (const g of G[j]) if (G[i].has(g)) same++;
        if (same / n > 0.72) {
          note("warn", bs[j].where, `和${bs[i].where}说的差不多：留一句，或者让这一句再往前走一步`);
          break;
        }
      }
    for (const s of film.scenes)
      if (s.beats.length > 8)
        note("warn", `第 ${s.i + 1} 幕`, `有 ${s.beats.length} 句，多半装了两个弯：拆成两幕，各问各的`);
    /* 讲浅了：只报了名字，没演过它；只演了一面，没看少一个、多一点会怎样 */
    for (const w of film.src.terms || []) {
      const b = bs.find(b => b.text.includes(w));
      if (b && !film.scenes[b.si].beats.some(x => x.i <= b.i && turned(x)))
        note("warn", b.where, `“${w}”只是报了名字：这一幕里还没有哪样东西把它演出来`);
    }
    const knobs = new Map();
    for (const b of bs)
      for (const a of b.acts)
        if (a.verb === "set") {
          const k = a.id + "." + a.prop;
          knobs.set(k, (knobs.get(k) || new Set()).add(String(a.value)));
        }
    const stops = bs.some(b => b.src.ask || b.src.try);
    if (knobs.size && ![...knobs.values()].some(v => v.size > 1) && !bs.some(b => b.src.try))
      note("warn", "全片", "每个旋钮都只拧过一次：少一个、多一点会怎样，还没让他看到");
    if (bs.length > 6 && !stops)
      note("warn", "全片", "从头到尾没让他停下来想过：最关键的那个弯前面，加一个 ask 或 try");
  }
  LE.outline = film =>
    film.scenes.map(s => ({
      asks: s.asks || s.title,
      beats: s.beats.length,
      parts: [
        ...new Set(film.order.filter(o => o.scene === s && !["text", "thing", "link"].includes(o.is)).map(o => o.is)),
      ],
      terms: (film.src.terms || []).filter(w => (film.beats.find(b => b.text.includes(w)) || {}).si === s.i),
    }));
  /* 给程序读的一份小结：命令行、别的语言写的打包器都只看它 */
  LE.digest = film => ({
    seconds: +film.total.toFixed(1),
    beats: film.beats.length,
    still: +film.still.ratio.toFixed(3),
    issues: film.issues,
    outline: LE.outline(film),
  });
  LE.report = film =>
    film.issues.length
      ? film.issues.map(i => `${i.lv === "error" ? "✗" : "·"} ${i.at}：${i.msg}`).join("\n")
      : "没有发现问题";
})(typeof globalThis !== "undefined" ? globalThis : this);

/* Live Explainer v2 · 5/7 舞台和镜头
 * 一个世界、一台摄影机。换幕不清场，是镜头走过去；镜头看的是“东西”，不是坐标，所以换屏幕尺寸也不会拍歪。 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, step, Pen } = LE;

  /* ───────── 镜头 ───────── */
  const fit = (b, asp, c) => {
    const part = c.refs && c.refs.some(r => r.includes(".")),
      pad = part ? 1.34 : 1.13; // 拍一个部位，要留出周围，不然看不出它长在哪
    return [
      b.x,
      b.y,
      (b.raw ? Math.max(b.w, b.h * asp) : Math.max(b.w * pad, b.h * pad * asp, (part ? 780 : 640) * c.k)) / c.zoom,
    ];
  };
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
  /* 到位以后也不钉死，一点点往里推 */
  const creep = (v, dt, calm) => (calm ? v : [v[0], v[1], v[2] * (1 - 0.05 * (1 - Math.exp(-Math.max(0, dt) / 6)))]);
  LE.view = function (film, t, asp, calm) {
    const C = film.cam;
    let i = C.length - 1;
    while (i > 0 && C[i].a > t) i--;
    const see = (i, t) => {
      const c = C[i],
        b = typeof c.box === "function" ? c.box(t) : c.box;
      if (!b) return i ? see(i - 1, t) : [0, 0, LE.W];
      const goal = fit(b, asp, c);
      if (!i) return creep(goal, t - c.a, calm);
      if (t - c.a > 4) return creep(goal, t - c.a - 1.2, calm);
      const from = see(i - 1, c.a),
        f = fly(from, goal),
        dur = c.dur || clamp(f.S * 0.66, 0.7, 2.5),
        u = (t - c.a) / dur;
      return u >= 1 ? creep(goal, t - c.a - dur, calm) : f.at(ease.io(clamp(u)));
    };
    return see(i, t);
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
      return 0.2;
    };
    return lerp(i ? want(F[i - 1]) : 1, want(F[i]), step(0, 0.45, t - F[i].t));
  };

  /* 镜头没在拍、只从画面边上露出一角的东西，让它淡掉：一次只看一样 */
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
    aim(film, t) {
      const C = film.cam;
      let i = C.length - 1;
      while (i > 0 && C[i].a > t) i--;
      const s = new Set();
      for (const c of [C[i], t - C[i].a < 1.2 ? C[i - 1] : null])
        if (c && c.refs) c.refs.forEach(r => s.add(r.split(".")[0]));
      return s;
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
      const list = film.order.slice().sort((a, b) => a.z - b.z),
        aim = this.aim(film, t),
        fw = sf.w / s / 2,
        fh = sf.h / s / 2;
      for (const o of list) {
        const m = o.morph && t >= o.morph.t && t < o.morph.t + o.morph.dur ? o.morph : null;
        let a = o.tr.appear.at(t);
        if (a <= 0) continue;
        const p = o.pos.at(t),
          k = o.k * o.tr.scale.at(t),
          b = LE.box(film, o.id, t);
        if (
          b &&
          (Math.abs(b.x - v[0]) > halfW + b.w / 2 + 160 * o.k || Math.abs(b.y - v[1]) > halfH + b.h / 2 + 160 * o.k)
        )
          continue;
        let al = LE.lit(film, o.id, null, t);
        if (b && !aim.has(o.id)) al *= peek(b, v, fw, fh);
        const env = {
          film,
          t,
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
        o.part.draw(q, o, t, a, env);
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

/* Live Explainer v2 · 6/7 声音适配层
 * 声音只向内核交两样东西：
 *   ① 一张时刻表   Map<台词原文, { dur, words?:[[第几秒,多长,"词"]…], gaps?:[[静音起,静音止]…], pcm? }>
 *   ② 一个会走的钟 { kind, play(), pause(), seek(t), now(), rate(x) }
 * 谁家的配音、有没有配音，内核都不知道，也不需要知道。 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp } = LE,
    SR = 24000;
  const V = (LE.voice = {});

  /* ───────── 解码、掐头去尾、找停顿 ───────── */
  const b64 = s => {
    const r = atob(s),
      u = new Uint8Array(r.length);
    for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i);
    return u;
  };
  /* 全片统一成一种采样率，拼起来才不会变调 */
  const resample = (x, from) => {
    if (from === SR) return x;
    const n = Math.floor((x.length * SR) / from),
      out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = (i * from) / SR,
        j = Math.min(x.length - 2, p | 0);
      out[i] = lerp(x[j], x[j + 1], p - j);
    }
    return out;
  };
  const offline = () => {
    const C = G.OfflineAudioContext || G.webkitOfflineAudioContext;
    try {
      return new C(1, 1, SR);
    } catch (e) {
      return new C(1, 1, 44100); // 老一点的 Safari 不收 24000，先按 44100 解，再换算
    }
  };
  const decode = async bytes => {
    const ac = offline(),
      buf = await new Promise((ok, no) => {
        const p = ac.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), ok, no);
        if (p && p.then) p.then(ok, no);
      });
    return resample(buf.getChannelData(0), buf.sampleRate);
  };
  V.shape = function (x, words) {
    const win = 240,
      n = Math.floor(x.length / win),
      e = new Float32Array(n);
    let peak = 0;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < win; j++) {
        const v = x[i * win + j];
        s += v * v;
      }
      e[i] = Math.sqrt(s / win);
      peak = Math.max(peak, e[i]);
    }
    const th = Math.max(0.004, peak * 0.035);
    let a = 0,
      b = n - 1;
    while (a < n && e[a] < th) a++;
    while (b > a && e[b] < th) b--;
    const lead = words && words.length ? Math.min(words[0][0], (a * win) / SR + 0.02) : (a * win) / SR,
      stop = ((b + 1) * win) / SR,
      pre = Math.min(lead, 0.04),
      gaps = [];
    for (let i = a, s = -1; i <= b; i++) {
      if (e[i] < th) {
        if (s < 0) s = i;
      } else {
        if (s >= 0 && ((i - s) * win) / SR >= 0.11) gaps.push([(s * win) / SR - lead, (i * win) / SR - lead]);
        s = -1;
      }
    }
    const w = words && words.map(([t, d, s]) => [t - lead, d, s]);
    return {
      pcm: x.subarray(Math.floor((lead - pre) * SR), Math.min(x.length, Math.ceil((stop + 0.12) * SR))),
      pre,
      dur: Math.max(0.2, stop - lead),
      words: w,
      gaps,
      rms: Math.sqrt(e.slice(a, b + 1).reduce((s, v) => s + v * v, 0) / Math.max(1, b - a + 1)),
    };
  };

  /* ───────── 甲：离线配音包（本地 Agent 打包进来的） ─────────
   * { "items": { "<台词原文>": { "audio": "<base64 或网址，mp3/wav/ogg 都行>", "words": [[秒,时长,"词"]…] 可省 } } }
   * 整个包也可以只给一个网址，这就是“外挂音轨”。 */
  V.pack = async function (pack) {
    if (typeof pack === "string") pack = await (await fetch(pack)).json();
    const isUrl = a => a.length < 2000 && /^(https?|blob|data):|\.(mp3|wav|ogg|m4a|webm)(\?.*)?$/i.test(a); // base64 也可能以 / 开头，不能只看开头
    const bytes = async a => (isUrl(a) ? new Uint8Array(await (await fetch(a)).arrayBuffer()) : b64(a));
    const out = new Map();
    await Promise.all(
      Object.entries(pack.items || {}).map(async ([text, it]) => {
        try {
          out.set(text, V.shape(await decode(await bytes(it.audio)), it.words));
        } catch (e) {
          console.warn("这句解码失败，改用估时：", text.slice(0, 16), e);
        }
      }),
    );
    return out;
  };

  /* ───────── 乙：Gemini 语音（Gemini Canvas 里 key 留空，由宿主补上；别处填自己的 key） ─────────
   * 它不给逐词时刻，内核会拿标点去对静音。型号按顺序试，第一个能用的就用到底。 */
  V.gemini = async function (
    lines,
    {
      key = "",
      voice = "Charon",
      models = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-2.5-flash-preview-tts"],
      jobs = 3,
      onStep = () => {},
    } = {},
  ) {
    const out = new Map();
    let good = null,
      done = 0;
    const ask = async (text, model) => {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
            },
          }),
        },
      );
      if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
      const d = (((await r.json()).candidates || [])[0] || {}).content,
        p = d && d.parts && d.parts.find(x => x.inlineData);
      if (!p) throw new Error("没有返回音频");
      const u = b64(p.inlineData.data);
      if (u[0] === 82 && u[1] === 73 && u[2] === 70 && u[3] === 70) return decode(u); // RIFF 开头就是 WAV
      const rate = +((p.inlineData.mimeType || "").match(/rate=(\d+)/) || [])[1] || SR,
        i16 = new Int16Array(u.buffer, 0, u.length >> 1);
      return resample(
        Float32Array.from(i16, v => v / 32768),
        rate,
      );
    };
    const one = async text => {
      for (let k = 0; k < 4; k++) {
        for (const m of good ? [good] : models) {
          try {
            const x = await ask(text, m);
            good = m;
            out.set(text, V.shape(x));
            onStep(++done, lines.length);
            return;
          } catch (e) {
            if (e.status === 429) break;
            if (good) break;
          }
        }
        await new Promise(r => setTimeout(r, 700 * 2 ** k));
      }
      throw new Error("配音失败");
    };
    const q = [...new Set(lines)];
    await one(q.shift());
    await Promise.all(
      Array.from({ length: jobs }, async () => {
        while (q.length) await one(q.shift());
      }),
    );
    return out;
  };

  /* ───────── 拼成一条音轨 ─────────
   * 句子之间停多久由剧本说了算，不受配音自带的尾音影响；拼接在浏览器里做，所以打包时不需要 ffmpeg。 */
  V.track = function (film, map) {
    const n = Math.ceil(film.total * SR),
      out = new Int16Array(n),
      all = film.beats.map(b => map.get(b.text)).filter(Boolean);
    const rms = all.reduce((s, v) => s + v.rms, 0) / Math.max(1, all.length),
      gain = clamp(0.085 / (rms || 0.085), 0.4, 3.5);
    for (const b of film.beats) {
      const v = map.get(b.text);
      if (!v) continue;
      const at = Math.max(0, Math.round((b.t0 - v.pre) * SR)),
        m = v.pcm.length,
        f = 240;
      for (let i = 0; i < m && at + i < n; i++) {
        const e = Math.min(1, i / f, (m - i) / (f * 6));
        out[at + i] = clamp(v.pcm[i] * gain * e, -0.98, 0.98) * 32767;
      }
    }
    const h = new DataView(new ArrayBuffer(44)),
      w = (o, s) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF");
    h.setUint32(4, 36 + n * 2, true);
    w(8, "WAVEfmt ");
    h.setUint32(16, 16, true);
    h.setUint16(20, 1, true);
    h.setUint16(22, 1, true);
    h.setUint32(24, SR, true);
    h.setUint32(28, SR * 2, true);
    h.setUint16(32, 2, true);
    h.setUint16(34, 16, true);
    w(36, "data");
    h.setUint32(40, n * 2, true);
    return new Blob([h, out], { type: "audio/wav" });
  };

  /* ═════ 三种钟 ═════ */
  LE.clocks = {
    /* 没声音：自己走 */
    silent(film) {
      let t = 0,
        on = false,
        r = 1,
        last = 0;
      return {
        kind: "silent",
        play() {
          on = true;
          last = performance.now();
        },
        pause() {
          on = false;
        },
        seek(x) {
          t = x;
          last = performance.now();
        },
        rate(x) {
          r = x;
        },
        now() {
          const n = performance.now();
          if (on) t = Math.min(film.total, t + Math.min(0.25, (n - last) / 1000) * r);
          last = n;
          return t;
        },
      };
    },
    /* 真音轨：声音是主人。currentTime 一格一格地跳，用系统时钟补平，再慢慢往音频上靠，画面才不会一顿一顿 */
    audio(film, blob) {
      const el = new Audio();
      el.src = URL.createObjectURL(blob);
      el.preload = "auto";
      el.preservesPitch = true;
      let g = 0,
        at = 0,
        r = 1,
        on = false;
      return {
        kind: "audio",
        el,
        async play() {
          on = true;
          g = el.currentTime;
          at = performance.now();
          await el.play();
          at = performance.now();
          g = el.currentTime;
        },
        pause() {
          on = false;
          el.pause();
          g = el.currentTime;
        },
        seek(x) {
          el.currentTime = x;
          g = x;
          at = performance.now();
        },
        rate(x) {
          r = x;
          el.playbackRate = x;
        },
        now() {
          const n = performance.now();
          if (!on || el.paused) {
            at = n;
            return el.ended ? film.total : g;
          }
          g += ((n - at) / 1000) * r;
          at = n;
          const e = el.currentTime - g;
          g += Math.abs(e) > 0.15 ? e : e * 0.08;
          return g;
        },
      };
    },
    /* 浏览器自带朗读：它念它的，画面去凑它。
     *   给逐词事件的声音 → 每收到一次就校准；不给的（Chrome 的 Google 在线音色）→ 靠每句的起止时刻，边放边学它的语速。
     *   嘴还没说完，画面在句尾等；嘴先说完，画面快走两步赶上。 */
    speech(film, voice, onFail) {
      const sy = window.speechSynthesis;
      let t = 0,
        on = false,
        r = 1,
        last = 0,
        B = null,
        u = null,
        err = 0,
        pace = 1,
        live = false,
        done = null,
        t0 = 0,
        from = 0,
        dog = 0;
      const stop = () => {
        clearTimeout(dog);
        if (u) u.onstart = u.onend = u.onerror = u.onboundary = null;
        u = null;
        live = false;
        sy.cancel();
      };
      const clause = (b, x) => {
        let i = 0;
        for (let k = 1; k < b.text.length; k++) if (/[，。；：！？]/.test(b.text[k - 1]) && b.at(k) <= x + 0.05) i = k;
        return i;
      };
      const say = (b, c0) => {
        stop();
        B = b;
        from = c0;
        t = b.at(c0);
        err = 0;
        const me = (u = new SpeechSynthesisUtterance(b.text.slice(c0)));
        me.voice = voice;
        me.lang = voice.lang;
        me.rate = clamp(r, 0.6, 2);
        me.onstart = () => {
          clearTimeout(dog);
          live = true;
          t0 = performance.now();
          last = t0;
        };
        me.onboundary = e => {
          if (e.charIndex > 0) err = b.at(from + e.charIndex) - t;
        };
        me.onend = () => {
          if (u !== me) return;
          const real = ((performance.now() - t0) / 1000) * r,
            want = b.t1 - b.at(from);
          if (want > 0.8 && real > 0.4) pace = clamp(lerp(pace, want / real, 0.6), 0.5, 2);
          live = false;
          done = b;
          u = null;
        };
        me.onerror = e => {
          if (u === me && !/interrupted|canceled/.test(e.error)) {
            stop();
            onFail && onFail();
          }
        };
        dog = setTimeout(() => {
          stop();
          onFail && onFail();
        }, 3500);
        setTimeout(() => u === me && sy.speak(me), 30);
      };
      return {
        kind: "speech",
        play() {
          on = true;
          last = performance.now();
          done = null;
          B = null;
        },
        pause() {
          on = false;
          stop();
          B = null;
        },
        seek(x) {
          t = x;
          stop();
          B = null;
          done = null;
        },
        rate(x) {
          r = x;
        },
        now() {
          const n = performance.now(),
            dt = Math.min(0.25, (n - last) / 1000);
          last = n;
          if (!on) return t;
          const b = film.now(t).beat;
          if (b && b.text && b !== B && b !== done && t >= b.t0 && t < b.t1 - 0.05) {
            say(b, clause(b, t));
            return t;
          }
          if (u && !live) return t; // 还没开口，先等着
          if (live && B) {
            const fix = err * Math.min(1, dt * 5);
            err -= fix;
            t = Math.max(t, Math.min(t + dt * r * pace + fix, B.t1 - 0.02));
          } else if (done && t < done.t1) t = Math.min(done.t1, t + dt * 3.2);
          else t = Math.min(film.total, t + dt * r);
          return t;
        },
      };
    },
  };
  /* 找一个能念中文的声音：先要本机的（有逐词事件），再要名字好听的 */
  V.browser = () =>
    new Promise(ok => {
      const sy = window.speechSynthesis;
      if (!sy || !window.SpeechSynthesisUtterance) return ok(null);
      const pick = () => {
          const vs = sy.getVoices().filter(v => /^(zh|cmn)/i.test(v.lang) && !/HK|yue|TW/i.test(v.lang));
          return vs.sort((a, b) => score(b) - score(a))[0] || null;
        },
        score = v =>
          (/Natural|Premium|Enhanced|优化|高级/i.test(v.name) ? 4 : 0) +
          (v.localService ? 2 : 0) +
          (/Yunyang|Yunxi|云|Tingting|婷婷|Google/i.test(v.name) ? 1 : 0);
      const v = pick();
      if (v) return ok(v);
      let hit = false;
      const end = () => {
        if (!hit) {
          hit = true;
          ok(pick());
        }
      };
      sy.addEventListener && sy.addEventListener("voiceschanged", end, { once: true });
      setTimeout(end, 1200);
    });
})(typeof globalThis !== "undefined" ? globalThis : this);

/* Live Explainer v2 · 7/7 播放器
 * 一句 LE.play(剧本, { voice }) 就能放。界面全由这里生成，所以网页端只要引擎加剧本，不需要别的 HTML。
 * 放的时候只剩画面、字幕和一条细进度；动一下鼠标，控件才出来。 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, step } = LE;
  const mmss = s => {
    s = Math.max(0, Math.floor(s));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };
  const el = (cls, tag = "div", html = "") => {
    const d = document.createElement(tag);
    d.className = cls;
    if (html) d.innerHTML = html;
    return d;
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const CSS = th => `
.le,.le *{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}
.le{position:fixed;inset:0;overflow:hidden;background:${th.bg1};color:${th.ink};font-family:${LE.font};user-select:none;-webkit-user-select:none}
.le button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.le button:focus-visible,.le [tabindex]:focus-visible{outline:3px solid ${th.key};outline-offset:3px;border-radius:8px}
.le-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.le-asks{position:absolute;left:clamp(16px,3.4vw,52px);top:clamp(14px,3vw,38px);max-width:min(76vw,760px);font-size:clamp(17px,2vw,27px);font-weight:700;line-height:1.4;padding:.42em .8em .46em;border-radius:4px 18px 18px 18px;background:${th.card};border:2.5px solid ${th.ink};box-shadow:3px 5px 0 ${th.shade};opacity:0;pointer-events:none}
.le-sub{position:absolute;left:6%;right:6%;bottom:78px;min-height:2.9em;display:flex;align-items:center;justify-content:center;text-align:center;font-size:clamp(18px,2.15vw,29px);font-weight:650;line-height:1.42;pointer-events:none;text-shadow:0 0 5px ${th.bg0},0 0 5px ${th.bg0},0 0 9px ${th.bg0},0 0 14px ${th.bg0}}
.le-sub span{text-wrap:balance}
.le-sub b{font-weight:800;color:var(--c);background:linear-gradient(var(--c),var(--c)) 0 96%/0 3px no-repeat;transition:background-size .32s}
.le-sub b.on{background-size:100% 3px}
.le-ui{position:absolute;left:0;right:0;bottom:0;padding:0 clamp(12px,2.2vw,32px) 12px;transition:opacity .3s}
.le-tr{display:flex;gap:4px;height:22px;align-items:center;cursor:pointer;touch-action:none}
.le-sg{position:relative;height:5px;border-radius:3px;background:${th.ink}26;overflow:hidden;transition:height .15s}
.le-tr:hover .le-sg,.le-tr.drag .le-sg{height:9px}
.le-sg i{position:absolute;inset:0;transform-origin:0 50%;transform:scaleX(0);background:${th.ink}a6}
.le-sg.now i{background:${th.key}}
.le-row{display:flex;align-items:center;gap:clamp(8px,1.2vw,18px);height:36px;font-size:14px;font-variant-numeric:tabular-nums;transition:opacity .3s}
.le-row button{height:34px;padding:0 10px;border-radius:9px;font-weight:650;white-space:nowrap}
.le-row button:hover{background:${th.ink}14}
.le-pp{width:40px;font-size:19px;padding:0!important}
.le-ch{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.75;flex:1;min-width:0}
.le.quiet .le-row{opacity:0;pointer-events:none}.le.quiet{cursor:none}
.le-tip{position:absolute;bottom:64px;transform:translateX(-50%);padding:6px 6px 7px;border-radius:12px;background:${th.card};border:2px solid ${th.ink};text-align:center;font-size:13px;font-weight:650;pointer-events:none;box-shadow:3px 5px 0 ${th.shade}}
.le-tip canvas{display:block;border-radius:7px;margin-bottom:5px}
.le-sub.up{bottom:122px;min-height:0}
.le.clean .le-sub{bottom:22px}.le.clean .le-sub.up{bottom:78px}.le.clean .le-ask{bottom:20px}
.le-ask{position:absolute;left:0;right:0;bottom:66px;display:flex;gap:14px;justify-content:center;align-items:center;flex-wrap:wrap;padding:0 20px}
.le-ask button{padding:.42em 1.15em .46em;border-radius:13px;background:${th.card};border:2.5px solid ${th.ink};font-size:clamp(16px,1.6vw,21px);font-weight:700;box-shadow:3px 4px 0 ${th.shade};transition:transform .12s}
.le-ask button:hover{transform:translateY(-3px)}
.le-ask button.yes{background:${th.soft.ok};border-color:${th.ok}}.le-ask button.no{background:${th.soft.bad};border-color:${th.bad}}
.le-ask span{padding:.4em .9em;border-radius:12px;background:${th.soft.key};font-size:clamp(15px,1.6vw,20px);font-weight:700;color:${th.word.key}}
.le-ring{width:34px;height:34px;transform:rotate(-90deg)}
.le .le-veil{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:clamp(16px,2.4vw,28px);align-items:flex-start;text-align:left;width:100%;padding:0 50% 6vh clamp(24px,5.4vw,96px);transition:opacity .42s}
.le-veil h1{font-size:clamp(28px,3.9vw,58px);line-height:1.24;font-weight:850;letter-spacing:-.01em;text-wrap:balance}
@media (max-aspect-ratio:1/1){.le .le-veil{justify-content:flex-start;padding:11vh 7vw 0}.le-veil h1{font-size:clamp(28px,7.6vw,56px)}}
.le-veil p{font-size:clamp(14px,1.4vw,18px);color:${th.mute};font-weight:600}
.le-go{display:inline-flex;align-items:center;gap:14px;font-size:clamp(17px,1.7vw,22px)!important;font-weight:750!important}
.le-go i{width:66px;height:66px;border-radius:50%;background:${th.key};border:3px solid ${th.ink};box-shadow:3px 5px 0 ${th.shade};display:grid;place-items:center;transition:transform .15s}
.le-go:hover i{transform:scale(1.07)}.le-go i:after{content:"";border-left:20px solid ${th.ink};border-top:12px solid transparent;border-bottom:12px solid transparent;margin-left:5px}
.le-over{position:absolute;inset:0;overflow:auto;background:${th.bg0};padding:clamp(16px,3.2vw,48px)}
.le-over h2{font-size:clamp(20px,2.4vw,32px);font-weight:850;margin-bottom:.7em;display:flex;justify-content:space-between;gap:16px;align-items:baseline}
.le-over h2 button{font-size:16px;font-weight:700;padding:6px 12px;border-radius:9px;border:2px solid ${th.ink};white-space:nowrap}
.le-gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(270px,46%),1fr));gap:clamp(10px,1.4vw,20px)}
.le-cd{text-align:left;padding:0!important}.le-cd canvas{width:100%;display:block;border:2.5px solid ${th.ink};border-radius:12px}
.le-cd:hover canvas{border-color:${th.key}}.le-cd strong{display:block;margin-top:8px;font-size:16px}.le-cd span{font-size:14px;color:${th.word.mute}}
.le-keep{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:18px clamp(20px,3vw,44px);margin-top:28px;padding-top:22px;border-top:2.5px solid ${th.ink}}
.le-keep h3{font-size:15px;color:${th.word.key};margin-bottom:7px}.le-keep p{font-size:17px;line-height:1.62;margin-bottom:5px}
.le-toast{position:absolute;left:50%;top:26px;transform:translateX(-50%);padding:10px 18px;border-radius:12px;background:${th.ink};color:${th.bg0};font-size:15px;font-weight:650;max-width:86vw;text-align:center}
.le [hidden]{display:none!important}
@media (max-width:640px){.le-sub{bottom:72px;left:4%;right:4%}.le-row .hide-s{display:none}}
@media (prefers-reduced-motion:reduce){.le *{transition:none!important}}`;

  /* 这个词说的是画面里哪样东西，就用那样东西的颜色；墨色的东西不上色，免得满屏都是重点 */
  const tone = (film, a) => {
    if (a.verb === "cam" || a.verb === "focus" || a.verb === "hide") return null;
    if (a.verb === "mark") return "key";
    const r = LE.find(film, a.verb === "set" ? a.id : a.args[a.verb === "morph" ? 1 : 0]);
    if (!r) return null;
    if (a.verb === "set") {
      const l = a.prop.split(".").pop(),
        k = r.o.tr[a.prop],
        up = !k || a.value >= k.at(a.t - 0.01),
        by = {
          plug: a.value ? "ok" : "bad",
          leak: up ? "bad" : "ok",
          bad: up ? "bad" : "ok",
          catch: "ok",
          chain: "key",
        }[l];
      if (by) return by;
    }
    if (
      r.o.is === "tree" &&
      a.verb === "set" &&
      typeof a.value === "number" &&
      r.o.g.all.some(n => n.key === a.prop || r.o.g.alias[a.prop])
    )
      return a.value ? "ok" : "bad";
    const c = r.o.tint;
    return c === "ink" || c === "mute" ? null : c;
  };
  /* 字幕按标点断句，一次一小段，跟着嘴走 */
  LE.lines = b => {
    if (b._ln) return b._ln;
    const out = [],
      s = b.text,
      push = (x, y) => {
        if (s.slice(x, y).replace(/[\s，。；：、！？]/g, "")) out.push([x, y]);
      };
    let a = 0,
      p = 0;
    for (let i = 1; i <= s.length; i++) {
      const cut = i === s.length || (/[，。；：！？]/.test(s[i - 1]) && !/[”」]/.test(s[i] || ""));
      if (!cut) continue;
      if (i - a > 23 && p > a) {
        push(a, p);
        a = p;
      }
      if (/[。！？；]/.test(s[i - 1]) || i === s.length) {
        push(a, i);
        a = i;
      }
      p = i;
    }
    return (b._ln = out);
  };

  LE.play = async function (lesson, opt = {}) {
    LE.useCanvasMeasure();
    const themeName = opt.theme || lesson.theme || "paper",
      hash = location.hash,
      has = k => new RegExp("[#&]" + k + "\\b").test(hash),
      num = k => {
        const m = hash.match(new RegExp("[#&]" + k + "=([\\d.]+)"));
        return m ? +m[1] : null;
      };
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    let map = null,
      film = LE.compile(lesson, null),
      clock = null,
      voice = null;
    const th =
      (typeof themeName === "object" ? Object.assign({}, LE.themes.paper, themeName) : LE.themes[themeName]) ||
      LE.themes.paper;
    document.title = film.title;
    const st = document.createElement("style");
    st.textContent = CSS(th);
    document.head.appendChild(st);
    const root = el("le"),
      cv = el("le-cv", "canvas"),
      asks = el("le-asks"),
      sub = el("le-sub"),
      ask = el("le-ask"),
      ui = el("le-ui"),
      tr = el("le-tr"),
      row = el("le-row"),
      tip = el("le-tip"),
      veil = el("le-veil", "button"),
      over = el("le-over"),
      toast = el("le-toast");
    (opt.mount || document.body).appendChild(root);
    root.append(cv, asks, ask, sub, ui, tip, veil, over, toast);
    ui.append(tr, row);
    ask.hidden = tip.hidden = over.hidden = toast.hidden = true;
    if (!opt.mount) document.body.style.margin = "0";
    row.innerHTML = `<button class="le-pp" aria-label="播放或暂停">▶</button><span class="le-tm"></span><span class="le-ch"></span><button class="le-sd hide-s"></button><button class="le-sp" title="语速">1x</button><button class="le-ov" title="总览 (O)">总览</button><button class="le-ai hide-s" title="复制这一刻的上下文 (C)">问 AI</button>`;
    const $ = s => root.querySelector(s),
      stage = new LE.Stage(cv, th),
      mini = new LE.Stage(document.createElement("canvas"), th);
    stage.calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
    tip.append(mini.cv, el("", "span"));
    let t = 0,
      on = false,
      speed = 1,
      drag = false,
      lastSub = "",
      lastMove = 0,
      segs = [],
      picks = new Map(),
      tamper = null,
      ended = false;
    const say = (m, ms = 2600) => {
      toast.textContent = m;
      toast.hidden = false;
      clearTimeout(say.k);
      say.k = setTimeout(() => (toast.hidden = true), ms);
    };
    let room = null,
      still = null; // 开场剧照停在第几秒；开始播放后为空
    const resize = () => {
      const w = root.clientWidth,
        h = root.clientHeight,
        foot = ui.hidden ? Math.min(98, h * 0.17) : Math.min(150, h * 0.24),
        tall = h > w;
      const safe =
        still == null
          ? { x: w * 0.025, y: h * 0.03, w: w * 0.95, h: h * 0.97 - foot }
          : tall
            ? { x: w * 0.06, y: h * 0.5, w: w * 0.88, h: h * 0.36 }
            : { x: w * 0.5, y: h * 0.13, w: w * 0.46, h: h * 0.7 };
      room = safe;
      stage.size(w, h, Math.min(2, devicePixelRatio || 1), safe);
      draw();
    };
    const raise = () => {
      if (still != null) {
        still = null;
        resize();
      }
    };

    function layTrack() {
      tr.innerHTML = "";
      segs = film.scenes.map(s => {
        const d = el("le-sg");
        d.style.flex = `${Math.max(1, s.t1 - s.t0)} 0 0`;
        d.innerHTML = "<i></i>";
        tr.appendChild(d);
        return { d, i: d.firstChild, s };
      });
    }
    function layVeil() {
      const kind = map ? "有配音" : voice ? "用浏览器朗读" : "无声，看字幕";
      veil.innerHTML = `<h1>${esc(film.title)}</h1><span class="le-go"><i></i>开始</span><p>${film.scenes.length} 幕，${mmss(film.total)}，<span class="le-vs">${kind}</span></p>`;
    }

    /* —— 一帧：t 决定一切，包括字幕、疑问、停下来猜的按钮 —— */
    function draw() {
      if (!stage.w) return;
      if (still != null) return stage.render(film, still);
      if (tamper && (t < tamper.a || t > tamper.b)) restore();
      const { beat: b, scene: s } = film.now(t),
        d = t - s.t0;
      const show = veil.hidden && !asks.hidden && s.asks ? Math.min(step(0.1, 0.6, d), 1 - step(3.2, 3.9, d)) : 0,
        cut = show * Math.min(66, stage.h * 0.09);
      /* 疑问冒出来，画面往下让一让；停下来猜的按钮冒出来，画面往上让一让 */
      const pr = film.beats[b.i - 1],
        wait = Math.max(
          b.think ? step(b.t1 - 0.1, b.t1 + 0.5, t) : 0,
          pr && pr.think ? 1 - step(pr.t2, pr.t2 + 0.5, t) : 0,
        ),
        lift = wait * Math.min(54, stage.h * 0.075);
      stage.safe = Object.assign({}, room, { y: room.y + cut, h: room.h - cut - lift });
      stage.render(film, t);
      if (asks._s !== s) {
        asks._s = s;
        asks.textContent = s.asks;
      }
      asks.style.opacity = show;
      asks.style.transform = `translateY(${(1 - show) * -10}px)`;
      const ln = LE.lines(b);
      let i = ln.length - 1;
      while (i > 0 && b.at(ln[i][0]) - 0.1 > t) i--;
      const key = veil.hidden && ln[i] ? b.i + ":" + i : "";
      if (key !== lastSub) {
        lastSub = key;
        sub.innerHTML = "";
        if (key) {
          const [x, y] = ln[i],
            box = document.createElement("span");
          let p = x;
          for (const c of b.cues) {
            const col = c.acts.map(a => tone(film, a)).find(Boolean);
            if (!col || c.b <= x || c.a >= y || c.a < p) continue;
            box.append(b.text.slice(p, c.a));
            const m = document.createElement("b");
            m.textContent = b.text.slice(c.a, Math.min(c.b, y));
            m.style.setProperty("--c", th.word[col] || th.ink);
            m._t = c.t;
            box.append(m);
            p = Math.min(c.b, y);
          }
          box.append(b.text.slice(p, y).replace(/[，。；：、]\s*$/, ""));
          sub.append(box);
        }
      }
      sub.querySelectorAll("b").forEach(m => m.classList.toggle("on", t >= m._t));
      for (const g of segs) {
        g.i.style.transform = `scaleX(${clamp((t - g.s.t0) / (g.s.t1 - g.s.t0))})`;
        g.d.classList.toggle("now", g.s === s);
      }
      $(".le-tm").textContent = `${mmss(t)} / ${mmss(film.total)}`;
      $(".le-ch").textContent = s.title;
      prompt(b);
    }
    function prompt(b) {
      const inside = veil.hidden && b.think && t >= b.t1 + 0.15 && t < b.t2 - 0.02;
      sub.classList.toggle("up", !!inside);
      if (!inside) {
        if (!ask.hidden && ask._b) ask.hidden = true;
        ask._b = null;
        cv.style.cursor = "";
        return;
      }
      if (ask._b !== b) {
        ask._b = b;
        ask.hidden = false;
        ask.innerHTML = "";
        const S = b.src;
        if (S.ask)
          S.ask.forEach((o, i) => {
            const k = document.createElement("button");
            k.textContent = o;
            k.onclick = () => {
              if (picks.has(b.i)) return;
              picks.set(b.i, i);
              const ok = S.answer == null || i === S.answer;
              k.className = ok ? "yes" : "no";
              setTimeout(() => go(b.t2 + 0.01, true), 750);
            };
            ask.append(k);
          });
        else {
          const h = document.createElement("span");
          h.textContent = String(S.try).replace(/^\S+\s*/, "") || "点一点画面试试";
          const k = document.createElement("button");
          k.textContent = "继续";
          k.onclick = () => go(b.t2 + 0.01, true);
          ask.append(h, k);
        }
        picks.delete(b.i);
        const r = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        r.setAttribute("viewBox", "0 0 36 36");
        r.setAttribute("class", "le-ring");
        r.innerHTML = `<circle cx="18" cy="18" r="14" fill="none" stroke="${th.ink}33" stroke-width="5"/><circle cx="18" cy="18" r="14" fill="none" stroke="${th.key}" stroke-width="5" stroke-dasharray="88 88"/>`;
        ask.append(r);
        ask._r = r.lastChild;
      }
      const gone = tamper && tamper.held ? (performance.now() - tamper.last) / PATIENCE : (t - b.t1) / (b.t2 - b.t1);
      ask._r.setAttribute("stroke-dashoffset", 88 * clamp(gone));
    }
    /* 上手试：点一下就改模型的旋钮；这段时间一过，剧本把一切放回原位。
     * 正动着手的人不催：时间到了先停住等他，这么多毫秒没再点，或者他点了“继续”，才接着讲 */
    const PATIENCE = 6000;
    function poke(x, y) {
      const { beat: b } = film.now(t);
      if (!b.src.try || t < b.t1 || t >= b.t2) return false;
      const id = b.tryId,
        key = stage.hit(film, x, y, t, id);
      if (!key) return false;
      const o = film.objs.get(id),
        /* 看的是旋钮要去哪，不是走到哪了：连着点两下，就是拧过去再拧回来 */
        r = o.part.poke && o.part.poke(o, key, Math.max(t, Math.min(t + 0.4, b.t2 - 0.01)));
      if (!r) return false;
      if (!tamper) tamper = { a: b.t1, b: b.t2, o, was: new Map() };
      tamper.last = performance.now();
      const k = o.tr[r.prop];
      if (!tamper.was.has(r.prop)) tamper.was.set(r.prop, k.k.slice());
      k.k = k.k.filter(s => s.a <= t);
      on ? k.put(t, 0.35, r.to) : k.put(t - 0.002, 0, r.to); // 暂停着也能试，点了当场就变
      if (o.part.prepare) o.sim = o.part.prepare(o, film);
      return true;
    }
    function restore() {
      for (const [p, k] of tamper.was) tamper.o.tr[p].k = k;
      if (tamper.o.part.prepare) tamper.o.sim = tamper.o.part.prepare(tamper.o, film);
      tamper = null;
    }

    const mark = () => {
      $(".le-pp").textContent = on ? "❚❚" : "▶";
      wake();
    };
    async function play() {
      if (tamper && tamper.held) return go(tamper.b + 0.01, true);
      if (!clock) await tune();
      raise();
      if (!veil.hidden) {
        veil.style.opacity = 0;
        setTimeout(() => (veil.hidden = true), 420);
      }
      over.hidden = true;
      if (t >= film.total - 0.1) {
        t = 0;
        clock.seek(0);
      }
      ended = false;
      on = true;
      try {
        await clock.play();
      } catch (e) {
        on = false;
        say("浏览器没让声音播出来，再点一次播放");
      }
      mark();
    }
    function pause() {
      on = false;
      clock && clock.pause();
      mark();
    }
    function go(x, keep) {
      t = clamp(x, 0, film.total);
      if (clock) clock.seek(t);
      veil.hidden = true;
      raise();
      ended = false;
      draw();
      if (keep && !on) play();
    }
    const hop = d => {
      const b = film.now(t).beat,
        bs = film.beats;
      go(d < 0 && t - b.t0 > 1.2 ? b.t0 : bs[clamp(b.i + d, 0, bs.length - 1)].t0);
    };
    const wake = () => {
      lastMove = performance.now();
      root.classList.remove("quiet");
    };
    /* 有配音用配音；没有就请浏览器念；再没有就按估时无声放。中途失声也接着放，不停在半路 */
    async function tune() {
      const mute = tune.mute;
      if (clock) clock.pause();
      if (map && !mute) clock = LE.clocks.audio(film, tune.blob || (tune.blob = LE.voice.track(film, map)));
      else if (voice && !mute)
        clock = LE.clocks.speech(film, voice, () => {
          say("这里放不出语音，改成看字幕");
          voice = null;
          tune().then(() => on && clock.play());
        });
      else clock = LE.clocks.silent(film);
      clock.rate(speed);
      clock.seek(t);
      $(".le-sd").textContent = clock.kind === "silent" ? "无声" : "有声";
      $(".le-sd").hidden = !map && !voice && !mute;
      return clock;
    }
    const remap = m => {
      const r = t / film.total;
      map = m;
      tune.blob = null;
      film = LE.compile(lesson, map);
      t = r * film.total;
      clock = null;
      layTrack();
      layVeil();
      lastSub = "";
      G.__LE__ = api();
      draw();
    };

    function loop() {
      requestAnimationFrame(loop);
      const idle = tamper && performance.now() - tamper.last;
      if (tamper && tamper.held && !drag) return idle > PATIENCE ? go(tamper.b + 0.01, true) : prompt(film.now(t).beat);
      if (!on || drag) return;
      const n = clock.now();
      if (tamper && n >= tamper.b - 0.06 && idle < PATIENCE) {
        t = tamper.b - 0.06;
        tamper.held = true;
        pause();
        return draw();
      }
      if (n >= film.total - 0.02 && !ended) {
        ended = true;
        t = film.total;
        pause();
        draw();
        setTimeout(() => ended && overview(true), 700);
        return;
      }
      t = n;
      draw();
      if (performance.now() - lastMove > 2400) root.classList.add("quiet");
    }

    const thumb = (cv, w, h, x) => {
      const s = new LE.Stage(cv, th);
      s.calm = true;
      s.size(w, h, Math.min(2, devicePixelRatio || 1), { x: w * 0.03, y: h * 0.04, w: w * 0.94, h: h * 0.92 });
      /* 回看用的总览不打聚光：聚光是讲到那句时提醒往哪儿看的，静下来看，要整张都清楚 */
      s.render(Object.assign({}, film, { focus: [{ t: -1, refs: null }] }), x);
    };
    /* 没指定剧照，就用第一幕收尾那一刻：问题刚摆出来，答案还没给 */
    const posterAt = () => {
      const p = lesson.poster,
        b = typeof p === "string" && film.beats.find(b => b.text.includes(p));
      return b ? b.t1 : typeof p === "number" ? clamp(p, 0, film.total) : film.scenes[0] ? film.scenes[0].t1 - 0.4 : 0;
    };
    const keyT = s => {
      const b = s.beats.find(b => b.src.key) || s.beats[s.beats.length - 1];
      return b ? LE.rest(film, b) : s.t1;
    };
    function overview(open) {
      if (!open) {
        over.hidden = true;
        return;
      }
      if (on) pause();
      over.innerHTML = `<h2><span>${esc(film.one || film.title)}</span><button>回到画面</button></h2>`;
      over.querySelector("button").onclick = () => overview(false);
      const g = el("le-gr");
      film.scenes.forEach(s => {
        const c = el("le-cd", "button"),
          k = document.createElement("canvas");
        c.append(k, el("", "strong", esc(s.title)), el("", "span", esc(s.asks)));
        c.onclick = () => {
          overview(false);
          go(s.t0 + 0.02, true);
        };
        g.append(c);
        k.style.aspectRatio = "16/9";
        thumb(k, 420, 236, keyT(s));
        k.style.width = "100%";
        k.style.height = "auto";
      });
      over.append(g);
      const R = film.recap;
      if (R) {
        const w = el("le-keep");
        (Array.isArray(R) ? [["记住", R]] : Object.entries(R)).forEach(([h, v]) =>
          w.append(
            el(
              "",
              "div",
              `<h3>${esc(h)}</h3>${[]
                .concat(v)
                .map(x => `<p>${esc(x)}</p>`)
                .join("")}`,
            ),
          ),
        );
        over.append(w);
      }
      over.hidden = false;
      over.scrollTop = 0;
    }
    async function copy() {
      const { beat: b, scene: s } = film.now(t),
        said = film.beats
          .slice(Math.max(0, b.i - 2), b.i + 1)
          .map(x => x.text)
          .join(""),
        seen = film.order
          .filter(o => o.tr.appear.at(t) > 0.5 && o.scene.place === s.place)
          .map(o => (o.part.tell ? o.part.tell(o, t) : o.spec.t || o.id))
          .join("、");
      const m = `我在看《${film.title}》，停在 ${mmss(t)}，这一幕在回答“${s.asks || s.title}”。\n刚讲到：“${said}”\n画面上有：${seen}。\n我没想通的是：`;
      try {
        await navigator.clipboard.writeText(m);
      } catch (e) {
        const a = document.createElement("textarea");
        a.value = m;
        root.append(a);
        a.select();
        document.execCommand("copy");
        a.remove();
      }
      say("这一刻讲到哪、画面上有什么，都复制好了，贴给 AI 接着问");
    }

    /* —— 手 —— */
    veil.onclick = () => play();
    $(".le-pp").onclick = () => (on ? pause() : play());
    $(".le-ov").onclick = () => overview(over.hidden);
    $(".le-ai").onclick = copy;
    $(".le-sp").onclick = () => {
      const L = [1, 1.25, 1.5, 0.8];
      speed = L[(L.indexOf(speed) + 1) % L.length];
      $(".le-sp").textContent = speed + "x";
      clock && clock.rate(speed);
    };
    $(".le-sd").onclick = async () => {
      tune.mute = !tune.mute;
      const w = on;
      if (w) pause();
      await tune();
      if (w) play();
    };
    cv.onclick = e => {
      if (poke(e.clientX, e.clientY)) return draw();
      on ? pause() : play();
    };
    root.addEventListener("pointermove", e => {
      wake();
      if (ask._b && ask._b.src.try)
        cv.style.cursor = stage.hit(film, e.clientX, e.clientY, t, ask._b.tryId) ? "pointer" : "";
    });
    const at = e => {
      const r = tr.getBoundingClientRect();
      return clamp((e.clientX - r.left) / r.width) * film.total;
    };
    let tt = 0;
    tr.addEventListener("pointermove", e => {
      const x = at(e),
        r = root.getBoundingClientRect();
      if (drag) {
        t = x;
        draw();
      }
      tip.hidden = false;
      tip.style.left = clamp(e.clientX - r.left, 122, r.width - 122) + "px";
      tip.lastChild.textContent = `${film.now(x).scene.title}  ${mmss(x)}`;
      if (performance.now() - tt > 45) {
        tt = performance.now();
        mini.calm = true;
        if (!mini.w) mini.size(220, 124, 2, { x: 5, y: 4, w: 210, h: 116 });
        mini.cv.style.width = "220px";
        mini.render(film, x);
      }
    });
    tr.addEventListener("pointerdown", e => {
      drag = true;
      tr.classList.add("drag");
      tr.setPointerCapture(e.pointerId);
      veil.hidden = true;
      raise();
      t = at(e);
      draw();
    });
    const up = () => {
      if (!drag) return;
      drag = false;
      tr.classList.remove("drag");
      clock && clock.seek(t);
      ended = false;
    };
    tr.addEventListener("pointerup", up);
    tr.addEventListener("pointercancel", up);
    tr.addEventListener("pointerleave", () => {
      if (!drag) tip.hidden = true;
    });
    addEventListener("keydown", e => {
      const k = e.key.toLowerCase();
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === " ") {
        e.preventDefault();
        on ? pause() : play();
      } else if (k === "arrowleft") hop(-1);
      else if (k === "arrowright") hop(1);
      else if (k === "o") overview(over.hidden);
      else if (k === "escape") overview(false);
      else if (k === "c") copy();
      else if (k === "f")
        document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen && root.requestFullscreen();
      else return;
      wake();
    });
    addEventListener("resize", resize);

    /* —— 起步 —— */
    const api = () => ({
      film,
      seek: x => {
        t = clamp(+x || 0, 0, film.total);
        clock && clock.seek(t);
        veil.hidden = true;
        raise();
        draw();
        return true;
      },
      play,
      pause,
      go,
      get t() {
        return t;
      },
      get clock() {
        return clock;
      },
      report: () => LE.report(film),
      overview,
      stage,
    });
    layTrack();
    G.__LE__ = api();
    G.seek = x => G.__LE__.seek(x);
    const errs = film.issues.filter(i => i.lv === "error");
    if (film.issues.length) console[errs.length ? "warn" : "info"]("剧本体检\n" + LE.report(film));
    /* 声音按这个顺序找：配音包 → 现场请 Gemini 配 → 浏览器朗读 → 无声。前一种没有，自动落到后一种 */
    if (opt.voice)
      try {
        const m = await LE.voice.pack(opt.voice);
        if (m.size) remap(m);
      } catch (e) {
        console.warn("配音包没取到，换下一种办法：", e);
      }
    if (!map && lesson.voice !== "none") {
      voice = await LE.voice.browser();
      const g =
        lesson.voice === "gemini"
          ? {}
          : lesson.voice && lesson.voice.gemini != null
            ? { key: lesson.voice.gemini, voice: lesson.voice.name }
            : null;
      if (g) {
        const tell = (i, n) => {
          const v = $(".le-vs");
          if (v) v.textContent = i < n ? `正在配音 ${i}/${n}，也可以先看` : "有配音";
        };
        setTimeout(() => tell(0, film.beats.length));
        LE.voice
          .gemini(film.beats.map(b => b.text).filter(Boolean), Object.assign({ onStep: tell }, g))
          .then(m => {
            if (!veil.hidden) return remap(m); // 还没开始看，直接换上
            say("配音好了，下次点播放就有声音");
            const once = () => {
              if (on) return;
              root.removeEventListener("click", once, true);
              remap(m);
            };
            root.addEventListener("click", once, true);
          })
          .catch(e => {
            console.warn("Gemini 没配成，用浏览器朗读：", e);
            layVeil();
          });
      }
    }
    layVeil();
    t = num("t") || num("frame") || 0;
    if (num("t") != null || num("frame") != null) veil.hidden = true;
    else still = posterAt();
    /* 导出视频用：去掉进度条和按钮，字幕、疑问、停下来猜的那几秒都留着 */
    if (has("clean") || has("frame")) {
      ui.hidden = true;
      root.classList.add("clean");
    }
    resize();
    G.__LE__ = api();
    if (has("overview")) {
      veil.hidden = true;
      overview(true);
    }
    if (has("sheet")) LE.sheet(film, root, th);
    if (has("report")) root.outerHTML = `<pre id="le-report">${esc(JSON.stringify(LE.digest(film)))}</pre>`;
    requestAnimationFrame(loop);
    root.dataset.ready = "1";
    return G.__LE__;
  };

  /* 一句话说完、画面落定的那一刻。每幕最后一句要再早一点：镜头会提前动身去下一幕 */
  LE.rest = (film, b) => {
    const list = film.scenes[b.si].beats;
    return Math.max(b.t0, b.t2 - b.think - (b === list[list.length - 1] ? 0.4 : 0.12));
  };

  /* 一张图看完整课：每句一格，配上台词和体检结果。给人审片，也给能看图的 AI 自查。 */
  LE.sheet = function (film, root, th) {
    root.style.position = "static";
    root.style.height = "auto";
    [...root.children].forEach(c => (c.hidden = true));
    const box = el("le-over");
    box.style.cssText = "position:static;min-height:100vh";
    const g = el("le-gr");
    g.style.gridTemplateColumns = "repeat(4,1fr)";
    const err = film.issues.length;
    box.innerHTML = `<h2><span>${esc(film.title)}：${film.beats.length} 句，${mmss(film.total)}，画面停着的时间占 ${(film.still.ratio * 100).toFixed(0)}%，${err} 条提醒</span></h2>`;
    film.beats.forEach(b => {
      const c = el("le-cd"),
        k = document.createElement("canvas");
      c.append(k, el("", "span", `<b>${b.si + 1}.${b.bi + 1}</b> ${esc(b.text)}`));
      g.append(c);
      const s = new LE.Stage(k, th);
      s.calm = true;
      s.size(384, 216, 1, { x: 10, y: 8, w: 364, h: 200 });
      s.render(film, LE.rest(film, b));
    });
    box.append(g);
    if (err) {
      const p = el("", "pre", esc(LE.report(film)));
      p.style.cssText = "margin-top:20px;font:14px/1.7 " + LE.font + ";white-space:pre-wrap";
      box.append(p);
    }
    root.append(box);
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
