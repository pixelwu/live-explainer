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
