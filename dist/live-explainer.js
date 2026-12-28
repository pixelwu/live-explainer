/* Live Explainer v2 · 1/8 内核：剧本 → 影片
 * 这里不碰 DOM，浏览器和 Node 都能跑。
 * 全片只守一条规矩：画面 = f(t)。同一个 t 永远画出同一帧，所以拖到哪都对得上，也能随手截出任意一刻。 */
(function (G) {
  "use strict";
  const LE = (G.LE = G.LE || {});
  LE.version = "2.1.0";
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
    /* 排在 a 之后的都不要了：比如还没走到的那几站，灯就不再亮 */
    cut(a) {
      while (this.k.length > 1 && this.k[this.k.length - 1].a > a) this.k.pop();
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
  LE.Pos = Pos;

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

  /* ───────── 动作：一行字，说清“谁，变成什么” ─────────
   * 别的文件用 LE.verb(名字, 做法) 往里添新动词，这里不用改 */
  const VERBS = new Set(["show", "hide", "move", "morph", "mark", "shake", "write"]),
    LINES = new Set(["show", "hide", "mark"]); // 这些动词后面可以写“甲->乙”，指的是那条线
  LE.verbs = {};
  LE.verb = (name, fn) => {
    VERBS.add(name);
    LINES.add(name);
    LE.verbs[name] = fn;
  };
  /* 这几个动词自己会管那样东西亮不亮；别的（圈一下、抖一下、后加的动词）只是锦上添花，说到了照样亮 */
  const OWN = new Set(["set", "cut", "fix", "up", "down", "note", "write", "show", "hide", "move", "morph"]);
  const RETIRED = { cam: "light", focus: "light" }; // 旧剧本里的镜头和聚光，都改成点亮：镜头不归剧本管了
  LE.parseAct = function (src) {
    const a = { src: String(src), dur: null, till: null, after: 0 };
    let s = a.src.trim();
    const old = s.match(/^(cam|focus)(?=\s|$)/);
    if (old) {
      a.old = old[1];
      s = s.replace(old[1], RETIRED[old[1]]);
    }
    const head = s.split(/\s+/)[0];
    const says = head === "write" || head === "note"; // 这两个后面跟着要写的字，字里的符号原样留着
    if (says) s = s.replace(/^(\S+\s+\S+?)\s*(?:->|=>|~>|→|>)\s*(\S+)/, "$1>$2");
    else if (LINES.has(head)) s = s.replace(/\s*(?:->|=>|~>|→|>)\s*/g, ">");
    else s = s.replace(/\s*(?:=>|=|→|->)\s*/g, " ");
    for (let go = true; go; ) {
      go = false;
      s = s.replace(/\s+(?:(in|after|till|as)\s+(\S+)|[x×](\d+))\s*$/, (all, k, x, n) => {
        if ((k === "as" || n) && head !== "run") return all;
        go = true;
        if (n) a.times = +n;
        else if (k === "in") a.dur = parseFloat(x);
        else if (k === "after") a.after = parseFloat(x) || 0;
        else if (k === "as") a.as = x;
        else a.till = x;
        return "";
      });
    }
    const w = s.split(/\s+/);
    if (VERBS.has(w[0])) {
      a.verb = w[0];
      a.args = w
        .slice(1)
        .flatMap(x => (says ? [x] : x.split(w[0] === "run" ? /[+,，、>]/ : /[+,，、]/)))
        .filter(Boolean);
      if (says) {
        a.text = s.slice(w[0].length).trim().slice(w[1] ? w[1].length : 0).trim().replace(/^(["“])(.*)["”]$/, "$2");
        a.args = a.args.slice(0, 1);
      }
      if (a.old) {
        a.args = a.args.filter(x => !/^(wide|follow|x?[\d.]+x?)$/.test(x)); // 推近几倍、走几秒、跟着走，都不管了
        a.dur = null;
      }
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
  function castNames(scenes, P) {
    const decl = new Map(),
      at = new Map(); // 每张台子上用过的名字，回来时还认得
    let names = new Map();
    return scenes.map((sc, si) => {
      const p = P[si],
        own = new Map();
      names = new Map([...names, ...(at.get(p.home) || [])]);
      const declare = (id, s, fresh) => {
        const uid = names.get(id);
        if (!fresh && uid && decl.has(uid) && sameAs(decl.get(uid), s)) return own.set(id, uid);
        const u = decl.has(id) ? `${id}@${si + 1}` : id;
        if (fresh && uid && uid !== u) (p.twins = p.twins || new Map()).set(u, uid);
        own.set(id, u);
        decl.set(u, s);
      };
      for (const [id, s0] of Object.entries(sc.stage || {})) declare(id, norm(s0), false);
      if (p.own) {
        const k = p.sk;
        for (const [id, s] of k.nodes) declare(id, s, true);
        for (const f of k.frames) declare(f.id, f, true);
        for (const w of k.wires) declare(w.id, w, true);
        /* 线稿上写着的字，也能当名字用 */
        const also = (t, id) => t && !own.has(t) && own.set(t, own.get(id));
        for (const [id, s] of k.nodes) also(s.t, id);
        for (const f of k.frames) also(f.t, f.id);
        for (const w of k.wires) if (k.wires.filter(x => x.t === w.t).length === 1) also(w.t, w.id);
      }
      for (const [id, u] of own) names.set(id, u);
      at.set(p.home, new Map([...(at.get(p.home) || []), ...own]));
      return names;
    });
  }
  /* 每一幕站在哪张台子上。一张台子就是一块大结构，只有一个取景框：在上面讲多少幕，镜头都不动；换台子，镜头才走一次。
   *   不写 enter：带来新东西的，开一张新台子；没带新东西的，留在原地接着讲
   *   same 留在原地 · in 甲 钻进甲里面 · back 退回外面那张 · back 2 回第 2 幕那张 · down 往下开一张 */
  function plan(scenes, note) {
    const P = [],
      last = new Map(); // 台子 → 上面现在画着哪张线稿
    scenes.forEach((sc, i) => {
      const at = `第 ${i + 1} 幕`,
        prev = P[i - 1],
        e = String(sc.enter || "").trim(),
        own = sc.sketch ? LE.sketch.read(sc.sketch, (lv, m) => note(lv, at, m)) : null,
        fresh = own || Object.keys(sc.stage || {}).length > 0,
        p = { i, home: i, up: null, way: "right", own: !!own, sk: own },
        back = e.match(/^back(?:\s+(\d+))?$/),
        into = e.match(/^in\s+(.+)$/);
      const stay = home => {
        p.home = home;
        p.up = P[home].up;
        p.was = last.get(home);
        if (!own) p.sk = p.was || null;
      };
      if (!prev) p.way = "first";
      else if (e === "same" || (!e && !fresh)) {
        p.way = "same";
        stay(prev.home);
      } else if (back) {
        const to = back[1] ? P[+back[1] - 1] && P[+back[1] - 1].home : prev.up != null ? prev.up : P[0].home;
        if (to == null) note("error", at, `enter 写的是 ${e}，可没有第 ${back[1]} 幕`);
        p.way = "back";
        stay(to == null ? prev.home : to);
      } else if (into) {
        p.way = "in";
        p.into = into[1].trim();
        /* 在眼前这张找；没有，就到外面那张找；再没有，往前翻 */
        const tries = [];
        for (let h = prev.home; h != null; h = P[h].up) tries.push(h);
        for (let h = i - 1; h >= 0; h--) if (!tries.includes(P[h].home)) tries.push(P[h].home);
        const head = p.into.split(".")[0],
          h = tries.find(h => (last.get(h) && last.get(h).nodes.has(last.get(h).key(p.into))) || P.some(q => q.home === h && (scenes[q.i].stage || {})[head]));
        if (h == null) {
          note("error", at, `enter 写的是 ${e}，可前面没有 ${p.into}`);
          p.way = "right";
        } else {
          p.up = h;
          const k = last.get(h),
            n = k && k.nodes.get(k.key(p.into));
          if (n) {
            p.into = k.key(p.into);
            n.card = true;
          }
        }
      } else if (e === "down") p.way = "down";
      else if (e && e !== "right") note("warn", at, `enter 不认识“${e}”，按新开一张算`);
      if (p.way === "right" || p.way === "down") p.up = null;
      last.set(p.home, p.sk);
      P.push(p);
    });
    return P;
  }
  const called = (names, ref) => {
    const s = String(ref);
    if (names.has(s)) return names.get(s);
    const      i = s.indexOf("."),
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
  LE.find = function (film, ref) {
    if (!ref) return null;
    const s = String(ref);
    if (film.objs.has(s)) return { o: film.objs.get(s), key: null };
    const i = s.indexOf("."),
      id = i < 0 ? s : s.slice(0, i),
      o = film.objs.get(id);
    if (!o) return null;
    let key = i < 0 ? null : s.slice(i + 1);
    if (key && o.g.alias && o.g.alias[key]) key = o.g.alias[key]; // 可以用节点上的字来指它
    return { o, key };
  };

  /* 这一句里有东西要顺着线走一趟：话说完了，也得等它走到头 */
  const runsTo = (B, sk) =>
    Math.max(
      0,
      ...Object.entries(B.src.on || {}).flatMap(([ph, list]) =>
        [].concat(list).map(s => {
          if (!/^\s*run\s/.test(s)) return 0;
          const a = LE.parseAct(s),
            i = ph === "^" ? 0 : ph === "$" ? B.text.length : Math.max(0, B.text.indexOf(ph.replace(/#\d+$/, ""))),
            j = a.till ? B.text.indexOf(a.till) : -1;
          const end = j >= 0 ? B.at(j + a.till.length) : B.at(i) + a.after + (a.dur || 0.62 * (a.times || 1) * LE.sketch.trail(sk.wires, a.args.map(sk.key)).length);
          return end + 0.5; // 走到了，也得让人看见它到了
        }),
      ),
    );

  /* ───────── 编译 ───────── */
  /* tall：竖着的屏幕。线稿会改成从上往下摆 */
  LE.compile = function (src, voice, { tall = false } = {}) {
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
      tall,
      fw: tall ? 900 : W, // 一张线稿的取景框
      fh: tall ? 1400 : 852,
      hand: null, // 看的人自己点着看的时候，播放器往这里放东西
    };

    /* 1. 排时间：一句接一句。换台子要留出镜头走路的工夫；一张线稿讲完，整张停下来给人看全 */
    let cur = 0.1;
    const P = plan(src.scenes || [], note),
      cast = castNames(src.scenes || [], P),
      size = p => (p && p.sk ? p.sk.nodes.size : 0),
      /* 两张线稿之间换过去，中途先退到外面停一下，让人看见它们怎么接上 */
      stop = i => P[i].sk && P[i - 1].sk && P[i].up !== P[i - 1].home && P[i - 1].up !== P[i].home;
    (src.scenes || []).forEach((sc, si) => {
      const p = P[si],
        was = P[si - 1],
        moved = was && was.home !== p.home,
        ends = !P[si + 1] || P[si + 1].home !== p.home;
      const S = {
        i: si,
        title: sc.title || `第 ${si + 1} 幕`,
        asks: sc.asks || "",
        src: sc,
        t0: cur,
        beats: [],
        names: cast[si],
        plan: p,
        sk: p.sk,
        moved,
        stop: moved && stop(si),
      };
      /* 新图先让人把整张看一眼，再开口：镜头停稳、铅笔稿画齐，再等一口气。接着讲同一张，就不用等 */
      if (p.own) cur += LE.sketch.ready(S) + 0.6;
      else cur += moved ? (S.stop ? 3.3 : 1.8) : was ? 0.45 : 0.9;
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
        B.t2 = B.t1 + (b.hold != null ? +b.hold : 0.34) + B.think;
        B.at = i => B.t0 + B.ts[clamp(i, 0, text.length)];
        if (p.sk) B.t2 = Math.max(B.t2, runsTo(B, p.sk) + B.think);
        cur = B.t2;
        film.beats.push(B);
        S.beats.push(B);
      });
      /* 灯全放开，什么都不动，让人把整张看一遍。东西越多，停得越久；这张不再回来讲的，再多停一会儿 */
      S.rest = cur;
      const last = S.beats[S.beats.length - 1],
        held = last && last.src.hold != null ? +last.src.hold : 0;
      cur += Math.max(0.5, (ends ? 1.1 + 0.13 * size(p) : 0.5 + 0.05 * size(p)) - held * 0.6);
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
      /* 说到线稿上的哪个名字，哪个就亮。剧本自己写了 light 或 run 的，从那里起听剧本的 */
      const S = film.scenes[B.si],
        own = Math.min(...B.acts.filter(a => a.verb === "light" || a.verb === "run").map(a => a.t));
      if (S.sk) {
        const told = new Set(B.acts.filter(a => OWN.has(a.verb)).flatMap(a => (a.args || []).slice(0, a.verb === "note" || a.verb === "write" ? 1 : 99).concat(a.id || [])));
        for (const h of LE.sketch.hear(S.sk, B.text)) {
          const id = S.names.get(h.id);
          if (told.has(id)) continue;
          const t = Math.max(0, B.at(h.i) - LEAD);
          if (t > own - 0.05) continue;
          const a = { src: `说到“${B.text.substr(h.i, h.len)}”就亮`, verb: "light", args: [id], t, room: 1, beat: B, auto: true };
          acts.push(a);
          B.acts.push(a);
          B.cues.push({ a: h.i, b: h.i + h.len, t, acts: [a] });
        }
      }
      if (S.sk && B === S.beats[S.beats.length - 1]) acts.push({ src: "收灯", verb: "light", args: ["none"], t: B.t2 - 0.05, room: 1, beat: B, auto: true });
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

    /* 4. 搭台：所有台子都在同一个世界里，换台子只是镜头走过去 */
    film.spawn = (id, spec, xy, S, k, g) => {
      const part = LE.parts[spec.is];
      g = g || part.make(spec, id);
      const o = {
        id,
        _film: film,
        is: spec.is,
        spec,
        part,
        g,
        scene: S,
        z: spec.z || part.z || 0,
        k,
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
      if (film.ready) o.pos = new Pos(xy);
      film.objs.set(id, o);
      film.order.push(o);
      return o;
    };
    /* 后面要补的字、要改的字、专门要讲的线，先记下来：座位一开始就留够，不会讲到一半把别人挤走 */
    const later = new Map();
    for (const a of acts) {
      if (a.verb !== "note" && a.verb !== "write") continue;
      const m = later.get(a.args[0]) || { notes: [], texts: [] };
      m[a.verb === "note" ? "notes" : "texts"].push(a.text);
      later.set(a.args[0], m);
    }
    for (const S of film.scenes) {
      const prev = film.scenes[S.i - 1],
        p = S.plan;
      let pl;
      if (!prev) pl = { x: 0, y: 0, k: 1, deep: 0 };
      else if (p.home !== S.i) pl = film.scenes[p.home].place;
      else if (p.way === "in") {
        const out0 = film.scenes.slice(0, S.i).reverse().find(s => s.plan.home === p.up),
          ref = called(out0.names, p.into),
          r = LE.find(film, ref),
          b = r && LE.box(film, r.o.g.pic === "card" ? r.o.id + ".pic" : ref, -1),
          out = film.scenes[p.up].place;
        S.lid = r && r.o;
        pl = b ? { x: b.x, y: b.y, k: Math.min(b.w / film.fw, b.h / film.fh) * (r.o.g.pic === "card" ? 0.95 : 0.86), deep: out.deep + 1, up: out, name: r.o.spec.t || p.into, room: r.o.g.pic === "card" ? b : null } : { x: 0, y: H * 1.3 * (S.i + 1), k: 1, deep: 0 };
      } else if (p.way === "down") pl = { x: prev.place.x, y: prev.place.y + H * prev.place.k * 1.18, k: prev.place.k, deep: 0 };
      else {
        const top = film.scenes.slice(0, S.i).filter(s => s.place.deep === 0),
          far = Math.max(...top.map(s => s.place.x));
        pl = { x: far + W * 1.16, y: prev.place.deep ? 0 : prev.place.y, k: 1, deep: 0 };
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
        if (kind === "thing" && !LE.glyphs[spec.icon] && /^[\w-]+$/.test(spec.icon)) note("error", `第 ${S.i + 1} 幕`, `没有叫 ${spec.icon} 的图标。有的是：${Object.keys(LE.glyphs).join(" ")}；别的可以直接写一个 emoji`);
        for (const k of ["from", "to", "runner"]) if (typeof spec[k] === "string") spec[k] = called(S.names, spec[k]);
        const xy = where(spec.at, name, loose, pl, S);
        if (film.objs.has(id)) {
          acts.push({ verb: "move", args: [id], to: xy, t: S.t0, dur: 1.4, room: 1.4, beat: S.beats[0], n: -1 });
          continue;
        } // 老演员换场：走过来，不重画
        spec.is = kind;
        const o = film.spawn(id, spec, xy, S, pl.k * (+spec.size || 1));
        if (!enters.has(id)) {
          stay.set(id, [S.t0, stay.has(id) ? stay.get(id)[1] : 1e9]);
          o.auto = true;
        }
      }
      if (p.own && S.sk) LE.sketch.stage(film, S, later);
      settle(film, S, stay, note);
      if (prev && p.way === "right" && !S.sk && !prev.sk) nestle(film, S, acts);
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
    film.ready = true;
    for (const S of film.scenes) if (S.plan.own && S.sk) LE.sketch.pencil(film, S, enters, acts);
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
    /* 镜头只有一条规矩：换台子才动。取景框等所有东西都站好了再量，见第 7 步 */
    for (const S of film.scenes) {
      const prev = film.scenes[S.i - 1];
      if (!prev) camTo(0, S.place);
      else if (S.moved) {
        if (S.stop) {
          const [a, b] = [prev.place, S.place];
          camTo(S.t0 + 0.05, a.up && a.up === b.up ? a.up : [a, b], { dur: 1.15 });
          camTo(S.t0 + 1.8, S.place, { dur: 1.15 });
        } else camTo(S.t0 + 0.05, S.place, { dur: 1.35 });
      }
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
      if (a.old && !film.told) {
        film.told = true;
        note("info", w, `${a.old} 不用写了：一张线稿讲完之前镜头不动。这里当成 light，把点到的东西点亮`);
      }
      if (a.verb !== "set") seen(a);
      if (!OWN.has(a.verb) && a.verb !== "light" && a.verb !== "run")
        for (const id of a.args) {
          const r = T(id);
          if (r && r.o.sk && r.o.tr.ink) LE.sketch.wet(r.o, a.t); // 圈了它、抖了它，就算讲到了
        }
      if (LE.verbs[a.verb]) LE.verbs[a.verb](film, a, { T, miss, note });
      else if (a.verb === "show")
        a.args.forEach((id, i) => {
          const r = T(id);
          if (!r) return miss(id);
          const d = a.dur || r.o.part.grow || 0.7;
          r.o.tr.appear.put(a.t + i * 0.16, d, 1, ease.linear);
          if (r.o.sk && r.o.tr.lit) {
            LE.sketch.light(r.o, a.t + i * 0.16, a.beat);
            LE.sketch.spread(r.o.sk, a.t); // 新来的也许正好能顶上断了的
          }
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
      } else if (a.verb === "mark") {
        const style = ["ring", "under", "cross"].includes(a.args[a.args.length - 1]) ? a.args.pop() : "ring";
        for (const id of a.args) {
          const r = LE.find(film, id);
          if (r && r.o.sk && r.o.tr.lit) LE.sketch.light(r.o, a.t, a.beat);
        }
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
        const s = a.text,
          tr = r.o.tr.t || r.o.tr.word;
        tr ? tr.put(a.t, a.dur || clamp(s.length * 0.07, 0.4, 1.6), s, ease.linear) : note("error", w, `${a.args[0]} 上没有可改的字`);
        if (r.o.sk && r.o.tr.lit) LE.sketch.light(r.o, a.t, a.beat);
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
        if (o.sk && o.tr.lit) LE.sketch.light(o, a.t, a.beat); // 线稿上的数变了，人也得看见是谁变了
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
    if (!film.cam.length) camTo(0, { x: 0, y: 0, k: 1 });
    for (const c of film.cam) {
      const L = [].concat(c.box).map(pl => frameOf(film, pl)),
        u = union(L);
      c.at = Array.isArray(c.box) ? null : c.box;
      c.box = L.length > 1 ? { x: u.x, y: u.y, w: u.w * 1.04, h: u.h * 1.04 } : L[0];
    }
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
        const o = film.objs.get(B.tryId),
          free = (!o || !o.part.poke) && film.scenes[B.si].sk;
        B.hint = free ? String(B.src.try) : String(B.src.try).replace(/^\S+\s*/, "") || "点一点画面试试";
        if (free) B.tryId = null; // 线稿上每样东西都能点，不用指定
        else if (!o || !o.part.poke)
          tell(
            B.where,
            `try 后面先写一个能点的东西：tree、tank、flow、scale 都行；${o ? `${B.tryId} 是 ${o.is}，点不了` : `台上没有 ${B.tryId}`}`,
          );
      }
    /* 此刻讲到哪一句、在哪一幕。换图路上还没开口，句子是上一句，幕已经是新的一幕 */
    film.now = t => {
      const latest = L => {
        let i = L.length - 1;
        while (i > 0 && L[i].t0 > t) i--;
        return L[i];
      };
      return { beat: latest(film.beats), scene: latest(film.scenes) };
    };
    if (LE.review) LE.review(film, note);
    return film;
  };

  /* 一张台子的取景框：在上面讲的所有幕、所有东西、它们走到过的地方，全框进来，从头到尾就用这一个 */
  function frameOf(film, pl) {
    if (pl.room) return { x: pl.x, y: pl.y, w: pl.room.w * 1.03, h: pl.room.h * 1.05 }; // 钻进一格里：那一格的四条边也留在画面里
    if (film.scenes.some(S => S.place === pl && S.sk)) return { x: pl.x, y: pl.y, w: film.fw * pl.k, h: film.fh * pl.k };
    const list = film.order
      .filter(o => o.scene.place === pl && !o.part.loose)
      .flatMap(o => (o.pos ? o.pos.k.map(k => k.to || o.base) : [o.base]).map(p => ({ x: p[0], y: p[1], w: o.g.w * o.k, h: o.g.h * o.k })));
    if (!list.length) return { x: pl.x, y: pl.y, w: W * pl.k, h: H * pl.k };
    const u = union(list);
    return { x: u.x, y: u.y, w: Math.max(u.w * 1.1, W * 0.52 * pl.k), h: Math.max(u.h * 1.1, H * 0.52 * pl.k) };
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
    if (!dx) return;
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
          if (((a.pos || a.sk) && (b.pos || b.sk)) || !both(a, b)) continue;
          const p = box(a),
            q = box(b),
            ox = (p.w + q.w) / 2 + pad - Math.abs(p.x - q.x),
            oy = (p.h + q.h) / 2 + pad - Math.abs(p.y - q.y);
          if (ox <= 0 || oy <= 0) continue;
          left.push([a, b]);
          const ma = a.pos || a.sk ? 0 : b.pos || b.sk ? 1 : 0.5,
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
      bg0: "#1D2130",
      bg1: "#12151F",
      dot: "rgba(190,205,240,.13)",
      shade: "rgba(0,0,0,.35)",
      card: "#262B3C",
      ink: "#F0EBDF",
      mute: "#8F96AA",
      lead: "#5B6379",
      key: "#FFAA3B",
      flow: "#5DAEF2",
      bad: "#FF6F59",
      ok: "#4FD09A",
      soft: { ink: "#333A4F", mute: "#2A3042", key: "#4F3B1C", flow: "#20405C", bad: "#552A27", ok: "#1E4A3B" },
      word: { ink: "#F0EBDF", mute: "#A6ADC0", lead: "#8D95AB", key: "#FFBE66", flow: "#8AC6F8", bad: "#FF9380", ok: "#7BE0B6" },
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
    const link = (a, b, kind, t, more) => {
      if (kind === "back") [a, b, kind] = [b, a, "go"];
      [a, b] = [key(a), key(b)];
      put(a);
      put(b);
      let id = a + ">" + b;
      const n = (times.get(id) || 0) + 1;
      times.set(id, n);
      if (n > 1) id += "#" + n;
      wires.push(Object.assign({ id, from: a, to: b, kind, t: t || "" }, more));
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
    }));
    const inside = f => [...new Set(f.of.flatMap(k => (frames.some(x => x.id === k && x !== f) ? inside(frames.find(x => x.id === k)) : nodes.has(k) ? [k] : [])))];
    for (const f of frames) {
      f.all = inside(f);
      f.deep = 0;
      if (!f.all.length) bad("error", `框“${f.id}”里没有东西：写成 "${f.id}": ["甲", "乙"]`);
    }
    for (const f of frames) f.deep = frames.filter(x => x !== f && x.all.length < f.all.length && x.all.every(k => f.all.includes(k))).length;
    const sk = { nodes, wires, frames: frames.filter(f => f.all.length), key };
    const lost = rows.length ? [...nodes.keys()].filter(k => !rows.some(r => r.includes(k))) : [];
    if (lost.length) {
      bad("error", `rows 里没给 ${lost.join("、")} 留位置`);
      rows.push(lost);
    }
    sk.grid = seats(rows.length ? rows : arrange(nodes, wires, src.dir), bad);
    return sk;
  };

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
  function routes(sk, P, easy) {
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
        const k = w[end] + " " + sideOf(w, end);
        (doors.get(k) || doors.set(k, []).get(k)).push([w, end]);
      }
    const off = new Map();
    for (const [k, L] of doors) {
      const flat = /[LR]$/.test(k),
        b = P.get(k.slice(0, -2)),
        far = ([w, e]) => P.get(w[e === "from" ? "to" : "from"])[flat ? "y" : "x"];
      L.sort((a, b) => far(a) - far(b));
      const gap = Math.min(L.some(x => x[1] === "to") ? 26 : 12, ((flat ? b.h : b.w) * 0.62) / L.length);
      L.forEach(([w, e], i) => off.set(w.id + e, (i - (L.length - 1) / 2) * gap));
    }
    const done = [],
      tags = [],
      nodes = [...P].filter(([, b]) => !b.of);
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
      const A = P.get(w.from),
        B = P.get(w.to),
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
        num = s.n != null ? 62 : 0,
        bw = pic === "icon" ? 100 : pic === "card" ? pw[0] : Math.max(118, tw + 56, num ? 176 : 0),
        th = rows * fs * 1.28,
        bh = pic === "icon" ? 104 : pic === "card" ? pw[1] : th + num + (pic === "plain" ? 12 : 36),
        lab = pic === "icon" || pic === "card" ? th + 10 : 0,
        h = bh + lab + nh,
        w = Math.max(bw, lab ? tw : 0, nw),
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
          const y = -g.h / 2 + g.bh + g.lab / 2 + 2;
          swash(y, lit);
          words(y, clamp(p * 1.6 - 0.5), lit);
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
            const y = -g.h / 2 + g.bh + g.lab / 2 + 2,
              A = c.globalAlpha;
            c.globalAlpha = A * away;
            swash(y, lit);
            words(y, clamp(p * 1.6 - 0.5), lit);
            c.globalAlpha = A;
          } else words(g.ay + g.num / 2, clamp(p * 1.7 - 0.6), lit);
          if (g.num) {
            const m = o.tr.n.mix(t),
              dp = Math.max(...[m.from, m.to].map(x => (String(x).split(".")[1] || "").length)),
              v = V(o, "n", t);
            q.text(v.toFixed(dp) + (o.spec.unit || ""), 0, g.ay - g.th / 2 + 2, { s: 50, wt: 800, c: lit > 0.5 ? s.hue : "ink", a: clamp(p * 2 - 1) });
          }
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
    make: s => ({ w: 0, h: 0, props: Object.assign(PROPS(), { word: s.t || "", w: 1 }), keep: ["from", "to", "kind"] }),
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
    /* 从谁的底边出去、进来的，那边的小字还没写出来，线就先伸过去接上 */
    reaches(o, t) {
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
        pts = this.reaches(o, t).map(p => [p[0] / o.k, p[1] / o.k]),
        kind = o.spec.kind,
        fat = (kind === "main" ? 9 : 5) * Math.pow(Math.max(0.2, V(o, "w", t)), 0.8),
        dash = kind === "weak" ? [14, 13] : null,
        both = kind === "both";
      const one = (p, w, c, hs) => {
        const st = { c, w, dash, p, hs, head: kind !== "tie" && kind !== "stop" };
        if (both) {
          const m = pts.length >> 1; // 两头带箭头的，从中间往两边长
          q.arrow(pts.slice(m), st);
          q.arrow(pts.slice(0, m + 1).reverse(), st);
        } else q.arrow(pts, st);
        if (kind === "stop" && p > 0.9) {
          const e = pts[pts.length - 1],
            d = pts[pts.length - 4],
            l = Math.hypot(e[0] - d[0], e[1] - d[1]) || 1,
            [x, y] = [((e[1] - d[1]) / l) * 17, (-(e[0] - d[0]) / l) * 17];
          q.line([[e[0] - x, e[1] - y], [e[0] + x, e[1] + y]], { c: q.lead ? "lead" : "bad", w: Math.max(6, w), rough: 0.6 });
        }
      };
      const k = o.tr.lit.seg(t),
        rise = k.to > k.from && !(env.film.hand && env.film.hand.sk === o.sk);
      layers(q, s, a, (p, lit) => {
        one(p, fat, "ink", 20 + fat * 0.4);
        if (lit <= 0) return;
        const A = q.c.globalAlpha;
        if (!rise) q.c.globalAlpha = A * lit; // 亮起来是顺着箭头走过去，暗下去是整条一起退
        one(rise ? lit : 1, fat + 5, s.hue, 30);
        q.c.globalAlpha = A;
      });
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
        q.line(pts, { c: "ink", w: 3.6, close: true, seed: sd, p });
        if (lit > 0) q.line(pts, { c: s.hue, w: 6.5, close: true, seed: sd, a: lit });
        q.text(V(o, "t", t), -w / 2 + 24, -h / 2 + 30, { s: 29, al: "left", wt: 750, p: clamp(p * 1.6 - 0.5) });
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
        path = h.back ? h.w.path.slice().reverse() : h.w.path,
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
  function wet(o, t, dur) {
    if (o.wet != null || !o.tr.ink) return;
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
      if (a && a.is === "node" && !sk.on.has(a)) lamp(a, t, hue);
      lamp(o, t, hue, dur || 0.5);
      if (b && b.is === "node" && !sk.on.has(b)) lamp(b, t + 0.35, hue);
      return;
    }
    if (o.is === "node" && o.wet == null) {
      /* 头一回讲到它：从已经讲过的那头，线先过来，它再亮 */
      const come = sk.W.filter(w => w.spec.to === o.id && !(w.asked > t) && (obj(sk, w.spec.from) || {}).wet != null);
      for (const w of come) {
        wet(w, t, 0.45);
        lamp(w, t, hue, 0.45);
        late = 0.26;
      }
    }
    wet(o, t + late);
    lamp(o, t + late, hue, dur);
    for (const w of sk.W) {
      const a = obj(sk, w.spec.from),
        b = obj(sk, w.spec.to);
      if (sk.on.has(w) || !sk.on.has(a) || !sk.on.has(b) || w.asked > t) continue;
      wet(w, t, 0.45);
      lamp(w, t + 0.05, hue, 0.45);
    }
  }
  SK.light = light;
  SK.wet = wet;
  SK.dim = dim;

  /* 断了一处，谁跟着断。默认缺一个来源就断；写了 need: "any" 的，全没了才断 */
  const carries = w => ["go", "main", "need"].includes(w.spec.kind), // 虚线只是有关联，断了不牵连
    src = w => w.spec[w.spec.kind === "need" ? "to" : "from"],
    dst = w => w.spec[w.spec.kind === "need" ? "from" : "to"];
  SK.fall = function (sk, cuts, t = 1e9) {
    const here = o => o.enterAt == null || o.enterAt <= t + 0.01, // 还没上场的，顶不上用
      N = sk.N.filter(here),
      W = sk.W.filter(w => here(w) && [w.spec.from, w.spec.to].every(id => !obj(sk, id) || here(obj(sk, id))));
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
      film.focus.push({ t: a.t, refs: null });
      return;
    }
    const hue = tail(a),
      rest = [],
      here = film.scenes[a.beat.si].sk;
    for (const { o, key } of mine(film, a, api)) {
      if (!o.sk || !o.tr.lit || key) rest.push(key ? o.id + "." + key : o.id);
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
    const L = mine(film, a, api)
      .map(q => q.o)
      .filter(o => o.sk && o.is !== "wire");
    if (!L.length) return;
    const sk = L[0].sk,
      E = sk.W.map(w => ({ from: w.spec.from, to: w.spec.to, kind: w.spec.kind, w })),
      path = SK.trail(E, L.map(o => o.id));
    if (path.no) return api.note("error", a.beat.where, `run：没有从 ${path.no.join(" 走到 ")} 的线`);
    if (!path.length) return api.note("error", a.beat.where, `run ${a.args[0]}：从它出去的线不止一条，或者没有，把要经过的几站都写上`);
    const hops = path.map(h => ({ w: h.e.w, back: h.back, to: obj(sk, h.to) }));
    const n = hops.length,
      all = Array.from({ length: n * (a.times || 1) }, (_, i) => hops[i % n]),
      long = a.dur || clamp(a.beat.t1 - a.t, 0.62 * all.length, 1.5 * all.length),
      each = long / all.length;
    light(L[0], a.t, a.beat);
    hops.forEach((h, i) => {
      const t = a.t + i * each;
      wet(h.w, t, each * 0.85);
      lamp(h.w, t, "key", each * 0.85);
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
    if (!q.o.tr.sub) return api.note("error", a.beat.where, `note 只能记在线稿的东西上，${a.args[0]} 不行`);
    light(q.o, a.t, a.beat);
    q.o.tr.sub.put(a.t + 0.1, a.dur || clamp(s.length * 0.08, 0.4, 1.4), s, ease.linear);
  });

  /* 换一种摆法，或者搬到下一张上细讲：同一样东西从老座位走到新座位，看得出是它 */
  LE.verb("twin", (film, a) => {
    const [o, q] = a.args.map(id => film.objs.get(id)),
      p = q.pos.at(a.t),
      k = (q.k * q.tr.scale.at(a.t)) / o.k;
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
    for (const w of sk.W) w.asked = first(w.id, v => LE.verbs[v] || v === "show" || v === "mark");
    const twinOf = o => {
      const q = p.twins && film.objs.get(p.twins.get(o.id));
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
        const t = old ? S.t0 + 0.3 : S.t0 + 1.7;
        acts.push({ src: "搬过来", verb: "twin", args: [o.id, twin.id], t, dur: 1.1, room: 1, beat: S.beats[0], auto: true, moved: !!old, n: -1 });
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

  /* ═════ 五、和台词对上 ═════ */
  /* 说到线稿上的哪个名字，哪个就亮。长的名字先认，免得“小卖店”里的“店”抢了先 */
  const callings = (key, s) => [key, s.t, String(s.t || "").split(/[：:，,（(\n]/)[0], ...[].concat(s.aka || [])];
  SK.hear = function (sk, text) {
    const words = [],
      used = new Uint8Array(text.length),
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
    const lines = sk.W.filter(w => w.tr.appear.at(t) > 0.5).map(w => `${name(w.spec.from)} ${SIGN[w.spec.kind] || "→"} ${name(w.spec.to)}${V(w, "word", t) ? `（${V(w, "word", t)}）` : ""}`),
      alone = sk.N.filter(n => n.tr.appear.at(t) > 0.5 && !sk.W.some(w => w.spec.from === n.id || w.spec.to === n.id)).map(n => name(n.id)),
      gone = [...sk.N, ...sk.W].filter(o => o.tr.gone && V(o, "gone", t) > 0.5).map(o => (o.is === "wire" ? name(o.spec.from) + "到" + name(o.spec.to) + "的线" : name(o.id)));
    return lines.concat(alone.length ? [alone.join("、")] : [], sk.F.map(f => `${f.spec.t}：${f.spec.all.map(name).join("、")}`), gone.length ? ["被拿掉的：" + gone.join("、")] : []).join("；");
  };

  /* ═════ 六、自己动手：点一样东西，看它从哪来、通向哪；拿掉它，看谁跟着断 ═════ */
  SK.kin = function (sk, id) {
    const rel = new Map();
    const walk = (way, end, start) => {
      const q = [id];
      const seen = new Set(q);
      while (q.length) {
        const x = q.shift();
        for (const w of sk.W) {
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
      if (o.tr.appear.at(t) < 0.5) continue;
      const b = LE.box(film, o.id, t),
        p = 10 * o.k;
      if (Math.abs(x - b.x) < b.w / 2 + p && Math.abs(y - b.y) < b.h / 2 + p) best = o;
    }
    return best;
  };

  /* ═════ 七、上台 ═════ */
  SK.stage = function (film, S, seen) {
    const sk = S.sk,
      pl = S.place,
      size = new Map(),
      made = new Map();
    for (const [key, s0] of sk.nodes) {
      const uid = S.names.get(key),
        kind = LE.parts[s0.is] ? s0.is : "node",
        spec = Object.assign(kind === "flow" ? { w: 760, h: 320 } : {}, s0, { is: kind, _tall: film.tall }),
        more = seen.get(uid);
      if (more) Object.assign(spec, { _notes: more.notes, _texts: more.texts });
      const g = LE.parts[kind].make(spec, uid),
        z = +spec.size || (kind === "node" || kind === "flow" ? 1 : 0.62),
        port = g.port && Object.fromEntries(Object.entries(g.port).map(([k, p]) => [k, [p[0] * z, p[1] * z]]));
      size.set(key, { w: g.w * z, h: g.h * z, ay: (g.ay || 0) * z, port });
      made.set(key, { uid, spec, g, z });
    }
    for (const w of sk.wires) {
      const more = seen.get(S.names.get(w.id));
      w.tag = [w.t].concat(more ? more.texts : []).reduce((a, b) => (tagW(b) > tagW(a) ? b : a), "");
    }
    let L = SK.lay(sk, size, { x: 0, y: 0, w: film.fw - 60, h: film.fh - 52 });
    if (film.tall) {
      const g = sk.grid;
      sk.grid = { K: g.R, R: g.K, N: g.R, seat: new Map([...g.seat].map(([k, q]) => [k, { c0: q.r0, c1: q.r1, r0: q.c0, r1: q.c1 }])) };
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
        o = add(S.names.get(f.id), { is: "frame", t: f.t, tint: f.tint, all: f.all.map(x => S.names.get(x)) }, b.p, k);
      Object.assign(o.g, { w: b.w, h: b.h });
      return o;
    });
    sk.N = [...made].map(([key, m]) => add(m.uid, m.spec, L.at.get(key).p, k * m.z, m.g));
    sk.W = sk.wires.map(w => {
      const o = add(S.names.get(w.id), { is: "wire", from: S.names.get(w.from), to: S.names.get(w.to), kind: w.kind, t: w.t }, [0, 0], k),
        r = L.wires.get(w.id);
      if (r) {
        o.path = r.pts.map(to);
        o.tagAt = r.tag && to(r.tag);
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

/* Live Explainer v2 · 5/8 体检
 * 编译完顺手查一遍。写剧本的 AI 看不到画面，所以这里替它看：整张结构在不在，关系看不看得懂，停得够不够久。
 * 画面停着不算毛病：关系没变，就该停着让人看。乱动才是。 */
(function (G) {
  "use strict";
  const LE = G.LE;
  const PLAIN = new Set(["text", "thing", "link", "node", "wire", "frame", "token"]),
    ALIKE = new Set(["flow", "tank", "scale", "lanes", "dots"]), // 拿一种东西代表另一种东西的，要说清谁代表谁
    LONE = new Set(["flow", "tank", "scale"]); // 只演得了一处，单独摆着就看不见全局
  const MOVES = new Set(["run", "cut", "up", "down", "write", "set", "show", "morph"]); // 画面上真有东西变了的动作

  /* 镜头换过几次台子，每张台子待了多久 */
  LE.camera = function (film) {
    const stays = [];
    for (const s of film.scenes) {
      const last = stays[stays.length - 1];
      if (last && last.place === s.place) last.b = s.t1;
      else stays.push({ place: s.place, a: s.t0, b: s.t1, scene: s });
    }
    return { moves: stays.length - 1, stays: stays.map(x => ({ at: x.scene, sec: x.b - x.a })) };
  };

  LE.review = function (film, note) {
    const S = film.src;
    if (!S.one) note("warn", "开头", "没写 one：看完只记住一句话，是哪句？先想清楚再写后面");
    film.scenes.forEach((s, i) => {
      if (!s.asks) note("warn", `第 ${i + 1} 幕`, "没写 asks：这一幕开头，学生心里正想问什么？");
      else if (!/[？?]\s*$/.test(s.asks)) note("warn", `第 ${i + 1} 幕`, "asks 要写成学生会问出口的一句话，用问号结尾");
      if (!s.beats.length) note("error", `第 ${i + 1} 幕`, "一句台词都没有");
    });
    for (const w of S.terms || []) {
      const i = film.beats.findIndex(b => b.text.includes(w));
      if (i >= 0 && !film.beats.slice(0, i).some(b => b.acts.some(a => MOVES.has(a.verb)))) note("warn", film.beats[i].where, `名词“${w}”出场太早：先让人看见现象，再给名字`);
    }
    for (const b of film.beats) {
      if (b.text.length > 48) note("warn", b.where, `一句 ${b.text.length} 个字，一口气念不完，拆开`);
      const m = b.text.match(/首先|其次|再次|综上|总而言之|第[一二三四五]点|下面我们|接下来我们|本节|本章|众所周知/);
      if (m) note("warn", b.where, `“${m[0]}”是念稿子的话，换成当面说话`);
      if (/[（(\/|*#]/.test(b.text)) note("warn", b.where, "台词里有括号、斜杠或记号，念出来会怪");
    }
    whole(film, note);
    props(film, note);
    hasty(film, note);
    depth(film, note);
  };

  /* 一、整张结构：画了的都讲到，讲到的都在图上，关系说得清 */
  function whole(film, note) {
    const done = new Set();
    let worked = false;
    for (const s of film.scenes) {
      const at = `第 ${s.i + 1} 幕`,
        sk = s.sk;
      if (!sk) {
        const loose = film.order.filter(o => o.scene === s && ["text", "thing"].includes(o.is));
        if (loose.length > 2) note("warn", at, `台上散着 ${loose.length} 样东西，看不出谁和谁什么关系：用 sketch 画成一张线稿`);
        continue;
      }
      const on = film.scenes.filter(x => x.sk === sk).flatMap(x => x.beats);
      if (!done.has(sk)) {
        done.add(sk);
        const N = sk.N,
          W = sk.W,
          name = o => o.spec.t || o.id,
          few = L => L.slice(0, 5).map(name).join("、") + (L.length > 5 ? ` 等 ${L.length} 样` : "");
        if (N.length > 14) note("warn", at, `一张图上有 ${N.length} 样东西，看不过来：合成几块，细的另开一张（enter: "in 某一块"）`);
        else if (sk.font < 23) note("warn", at, `东西太多，名字被挤得只有 ${sk.font.toFixed(0)} 号：名字写短些，或者分成两张`);
        if (N.length > 2 && !W.length && !sk.F.length) note("error", at, `${N.length} 样东西之间一条线都没有：它们是什么关系？写进 lines`);
        else if (W.length > 2 && !W.some(w => w.spec.t || w.tr.word.k.length > 1)) note("warn", at, "线上一个字都没有：光看箭头，不知道是给钱、是发货还是先后");
        const lone = N.filter(n => n.is === "node" && !W.some(w => [w.spec.from, w.spec.to].includes(n.id)) && !sk.F.some(f => f.spec.all.includes(n.id)));
        if (W.length && lone.length) note("warn", at, `${few(lone)}没和谁连着：说清它跟别的什么关系，或者拿掉`);
        const mute = N.filter(n => n.tr.ink && n.wet == null && n.tr.out.k.length < 2);
        if (mute.length) {
          const tiny = mute.find(n => name(n).length < 2);
          note("warn", at, `画了没讲：${few(mute)}。讲到它，或者从图上拿掉${tiny ? `。“${name(tiny)}”只有一个字，怕认错，说到了也不会自己亮：写 light ${name(tiny)}，或者给它加 "aka": "${name(tiny)}"` : ""}`);
        }
        const long = N.filter(n => n.is === "node" && String(n.spec.t || "").replace(/\s/g, "").length > 12);
        if (long.length) note("warn", at, `名字太长：${few(long)}。图上写短名，细的用 note 补在下面`);
        const wordy = W.filter(w => String(w.spec.t || "").length > 9);
        if (wordy.length) note("warn", at, `线上的字太长：“${wordy[0].spec.t}”。留动词，别的交给嘴说`);
      }
      /* 一直在说，却没指着图上任何东西 */
      let run = 0;
      for (const b of s.beats) {
        run = b.acts.length || b.think ? 0 : run + 1;
        if (run === 3) note("warn", b.where, "连着三句没提到图上任何东西：看的人不知道该看哪");
      }
      if (on.some(b => b.src.try || b.acts.some(a => MOVES.has(a.verb) || a.verb === "note"))) worked = true;
    }
    if (done.size && !worked) note("warn", "全片", "从头到尾只是挨个点亮，关系没动过：让东西顺着线走一趟（run），或者拿掉一处看谁跟着断（cut）");
    const C = LE.camera(film);
    film.camera = C;
    for (const { at, sec } of C.stays)
      if (at.sk && C.moves && sec < 9) note("warn", `第 ${at.i + 1} 幕`, `这张图只待了 ${sec.toFixed(0)} 秒就走，来不及看清关系：并进别的图，或者在这里多讲几句`);
    if (C.moves / Math.max(0.5, film.total / 60) > 3) note("warn", "全片", `${(film.total / 60).toFixed(1)} 分钟换了 ${C.moves} 次图：相关的合到一张上讲`);
  }

  /* 二、台上的东西：字别太长；会自己演的，每样都得说得出代表什么 */
  function props(film, note) {
    for (const o of film.order) {
      const at = `第 ${o.scene.i + 1} 幕`;
      if (o.is === "text" && String(o.spec.t || "").length > 18) note("warn", at, `台上的字“${o.spec.t.slice(0, 10)}…”太长，留给嘴说`);
      if (ALIKE.has(o.is) && !o.spec.means)
        note("error", at, `${o.id} 用了 ${o.is}，没写 means：画面上的小人、门、水各代表什么？说不出来，就别用它，直接画成线稿`);
      if (LONE.has(o.is) && !o.sk)
        note("warn", at, `${o.id} 这台 ${o.is} 单独摆着，看不出它在整件事里管哪一块：放进线稿的一个节点里（nodes 里写 "is": "${o.is}"），左右连上线`);
    }
    /* 位置写到台子外面，就会撞上隔壁那一张 */
    const solid = film.order.filter(o => !PLAIN.has(o.is) || ["text", "thing"].includes(o.is)).filter(o => !o.sk && o.pos.k.length < 2 && o.scene.place.k === 1);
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
          note("warn", `第 ${b.scene.i + 1} 幕`, `${b.id} 和第 ${a.scene.i + 1} 幕的 ${a.id} 压在一起：at 的横坐标写在 0 到 100 之间，或者另开一幕`);
      }
    });
  }

  /* 三、刚变好就又变回去：看的人还没看清，画面已经收走了 */
  function hasty(film, note) {
    for (const o of film.order)
      for (const n in o.tr) {
        const k = o.tr[n].k;
        if (["lit", "hue", "ink", "scale"].includes(n) || (o.part.ease && o.part.ease[n.split(".").pop()])) continue; // 走路、走时间：退回起点再走一遍，是正常的
        for (let j = 1; j + 1 < k.length; j++) {
          const A = k[j],
            B = k[j + 1];
          if (A.from === A.to || B.to !== A.from || B.a - A.b > (n === "out" ? 1.6 : 0.5)) continue;
          const w = film.now(A.a + 0.2).beat;
          note("warn", w ? w.where : "", `${o.id}${n === "appear" || n === "out" ? "" : "." + n} 刚变好就又变回去，来不及看清：让它挂在更早的字上，或者这句后面多停一会儿（hold）`);
        }
      }
  }

  /* 四、长短不看时间，看知识：该拐的弯拐到了没有，有没有在原地打转。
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
      turned = b => b.acts.some(a => a.verb !== "show" && (MOVES.has(a.verb) || a.verb === "note"));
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
    for (const s of film.scenes) if (s.beats.length > 8) note("warn", `第 ${s.i + 1} 幕`, `有 ${s.beats.length} 句，多半装了两个弯：拆成两幕（同一张图接着讲，写 enter: "same"），各问各的`);
    /* 讲浅了：只报了名字，没演过它；只演了一面，没看少一个、多一点会怎样 */
    for (const w of film.src.terms || []) {
      const b = bs.find(b => b.text.includes(w)),
        s = b && film.scenes[b.si],
        drawn = s && s.sk && [...s.sk.N, ...s.sk.W, ...s.sk.F].some(o => String(o.spec.t || "").includes(w));
      if (b && !drawn && !s.beats.some(x => x.i <= b.i && turned(x))) note("warn", b.where, `“${w}”只是报了名字：图上还没有哪样东西、哪条线把它演出来`);
    }
    const knobs = new Map();
    for (const b of bs)
      for (const a of b.acts)
        if (a.verb === "set") {
          const k = a.id + "." + a.prop;
          knobs.set(k, (knobs.get(k) || new Set()).add(String(a.value)));
        }
    if (knobs.size && ![...knobs.values()].some(v => v.size > 1) && !bs.some(b => b.src.try)) note("warn", "全片", "每个旋钮都只拧过一次：少一个、多一点会怎样，还没让他看到");
    if (bs.length > 6 && !bs.some(b => b.src.ask || b.src.try)) note("warn", "全片", "从头到尾没让他停下来想过：最关键的那个弯前面，加一个 ask 或 try");
  }

  LE.outline = film =>
    film.scenes.map(s => ({
      asks: s.asks || s.title,
      beats: s.beats.length,
      camera: !s.i ? "整张" : !s.moved ? "不动" : s.place.name ? `进“${s.place.name}”` : s.plan.way === "back" ? "退回外面那张" : "换一张",
      sketch: s.sk ? { nodes: s.sk.N.length, lines: s.sk.W.length, font: Math.round(s.sk.font) } : null,
      parts: [...new Set(film.order.filter(o => o.scene === s && !PLAIN.has(o.is)).map(o => o.is))],
      terms: (film.src.terms || []).filter(w => (film.beats.find(b => b.text.includes(w)) || {}).si === s.i),
    }));
  /* 给程序读的一份小结：命令行、别的语言写的打包器都只看它 */
  LE.digest = film => ({
    seconds: +film.total.toFixed(1),
    beats: film.beats.length,
    moves: film.camera.moves,
    stays: film.camera.stays.map(x => +x.sec.toFixed(1)),
    issues: film.issues,
    outline: LE.outline(film),
  });
  LE.report = film => (film.issues.length ? film.issues.map(i => `${i.lv === "error" ? "✗" : "·"} ${i.at}：${i.msg}`).join("\n") : "没有发现问题");
})(typeof globalThis !== "undefined" ? globalThis : this);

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

/* Live Explainer v2 · 7/8 声音适配层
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

/* Live Explainer v2 · 8/8 播放器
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
.le-asks{position:absolute;left:clamp(14px,2.5vw,40px);right:clamp(14px,2.5vw,40px);top:0;height:var(--band);display:flex;align-items:center;gap:.6em;font-size:clamp(14px,1.45vw,21px);font-weight:700;white-space:nowrap;opacity:0;pointer-events:none}
.le-asks i{font-style:normal;font-size:.86em;padding:.14em .62em .18em;border-radius:7px;background:${th.soft.ink};color:${th.word.mute};flex:none}
.le-asks span{overflow:hidden;text-overflow:ellipsis}
.le-sub{position:absolute;left:6%;right:6%;bottom:72px;min-height:1.5em;display:flex;align-items:center;justify-content:center;text-align:center;font-size:clamp(18px,2.15vw,29px);font-weight:650;line-height:1.42;pointer-events:none;text-shadow:0 0 5px ${th.bg0},0 0 5px ${th.bg0},0 0 9px ${th.bg0},0 0 14px ${th.bg0}}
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
@media (min-width:900px){.le .le-sub.up{bottom:72px;left:2%;right:51%;min-height:1.5em;justify-content:flex-end;text-align:right}.le .le-ask.side{left:51%;right:2%;gap:10px;justify-content:flex-start;padding:0}.le .le-ask.side button{font-size:clamp(15px,1.4vw,21px);padding:.4em .9em .44em}}
.le.clean .le-sub{bottom:22px}.le.clean .le-sub.up{bottom:78px}.le.clean .le-ask{bottom:20px}
@media (min-width:900px){.le.clean .le-sub.up{bottom:22px}}
.le-ask{position:absolute;left:0;right:0;bottom:66px;display:flex;gap:14px;justify-content:center;align-items:center;flex-wrap:wrap;padding:0 20px}
.le-ask button{padding:.42em 1.15em .46em;border-radius:13px;background:${th.card};border:2.5px solid ${th.ink};font-size:clamp(16px,1.6vw,21px);font-weight:700;box-shadow:3px 4px 0 ${th.shade};transition:transform .12s}
.le-ask button:hover{transform:translateY(-3px)}
.le-ask button.yes{background:${th.soft.ok};border-color:${th.ok}}.le-ask button.no{background:${th.soft.bad};border-color:${th.bad}}
.le-ask em{font-style:normal;font-size:clamp(15px,1.5vw,20px);font-weight:650}.le-ask em i{display:inline-block;width:.8em;height:.8em;border-radius:50%;margin:0 .4em 0 1em;border:2px solid ${th.ink};vertical-align:-.05em}
.le-ask span{padding:.4em .9em;border-radius:12px;background:${th.soft.key};font-size:clamp(15px,1.6vw,20px);font-weight:700;color:${th.word.key}}
.le-ring{width:34px;height:34px;transform:rotate(-90deg)}
.le .le-veil{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:clamp(16px,2.4vw,28px);align-items:flex-start;text-align:left;width:100%;padding:0 50% 6vh clamp(24px,5.4vw,96px);transition:opacity .42s}
.le-veil h1{font-size:clamp(28px,3.9vw,58px);line-height:1.24;font-weight:850;letter-spacing:-.01em;text-wrap:balance}
@media (max-aspect-ratio:1/1){.le .le-veil{justify-content:flex-start;padding:11vh 7vw 0}.le-veil h1{font-size:clamp(28px,7.6vw,56px)}}
.le-veil p{font-size:clamp(14px,1.4vw,18px);color:${th.mute};font-weight:600}
.le-go{display:inline-flex;align-items:center;gap:14px;font-size:clamp(17px,1.7vw,22px)!important;font-weight:750!important}
.le-go i{width:66px;height:66px;border-radius:50%;background:${th.key};border:3px solid ${th.ink};box-shadow:3px 5px 0 ${th.shade};display:grid;place-items:center;transition:transform .15s}
.le-go:hover i{transform:scale(1.07)}.le-go i:after{content:"";border-left:20px solid ${th.ink};border-top:12px solid transparent;border-bottom:12px solid transparent;margin-left:5px}
.le-over{position:absolute;inset:0;overflow:auto;background:${th.bg0};padding:clamp(14px,2.4vw,30px) clamp(16px,3.2vw,44px)}
.le-ov-in{max-width:1380px;margin:0 auto}
.le-over h2{font-size:clamp(19px,2.2vw,30px);font-weight:850;margin-bottom:clamp(10px,1.5vh,18px);display:flex;justify-content:space-between;gap:16px;align-items:baseline}
.le-over h2 button{font-size:15px;font-weight:700;padding:6px 13px;border-radius:9px;border:2px solid ${th.ink};white-space:nowrap}
.le-over h2 button:hover{background:${th.ink}10}
.le-ov-stage{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:clamp(8px,1.2vw,18px)}
.le-ov-stage.one{grid-template-columns:minmax(0,1fr)}
.le .le-ov-nav{width:clamp(38px,3.5vw,48px);height:clamp(38px,3.5vw,48px);border-radius:50%;border:2px solid ${th.ink};background:${th.card};font-size:clamp(22px,2.2vw,28px);font-weight:700;line-height:1;display:grid;place-items:center;box-shadow:2px 3px 0 ${th.shade};transition:transform .12s,background .12s,opacity .15s}
.le .le-ov-nav:hover:not(:disabled){background:${th.soft.key};transform:translateY(-1px)}
.le .le-ov-nav:disabled{opacity:.25;cursor:default;box-shadow:none}
.le-ov-view{position:relative;width:100%;height:clamp(250px,51vh,540px);border:2.5px solid ${th.ink};border-radius:14px;background:${th.bg1};overflow:hidden;box-shadow:3px 5px 0 ${th.shade};touch-action:pan-y}
.le-ov-view canvas{width:100%;height:100%;display:block}
.le-ov-tabs{display:flex;align-items:center;gap:8px;overflow-x:auto;padding:12px 2px 4px;scrollbar-width:thin}
.le .le-ov-tab{flex:none;padding:5px 13px;border-radius:999px;border:1.8px solid ${th.ink}2e;background:${th.card};font-size:14px;font-weight:650;color:${th.word.mute};white-space:nowrap;transition:background .12s,border-color .12s,color .12s}
.le .le-ov-tab:hover{border-color:${th.ink}80;color:${th.ink}}
.le .le-ov-tab.on{border-color:${th.ink};background:${th.soft.key};color:${th.ink}}
.le-ov-tab b{font-weight:800;margin-right:5px}
.le-ov-meta{display:flex;align-items:baseline;justify-content:space-between;gap:12px 18px;flex-wrap:wrap;padding:6px 2px 0}
.le-ov-cap{flex:1;min-width:220px;line-height:1.5}
.le-ov-cap strong{font-size:16px;margin-right:10px}
.le-ov-cap span{font-size:14.5px;color:${th.word.mute}}
.le .le-ov-play{flex:none;font-size:14px;font-weight:700;padding:5px 13px;border-radius:9px;border:2px solid ${th.ink};background:${th.card};white-space:nowrap;transition:background .12s}
.le .le-ov-play:hover{background:${th.soft.key}}
.le-gr{display:grid;align-items:start;grid-template-columns:repeat(auto-fill,minmax(min(270px,46%),1fr));gap:clamp(10px,1.4vw,20px)}
.le-cd{text-align:left;padding:0!important}.le-cd canvas{width:100%;display:block;border:2.5px solid ${th.ink};border-radius:12px}
.le-cd:hover canvas{border-color:${th.key}}.le-cd strong{display:block;margin-top:8px;font-size:16px}.le-cd span{font-size:14px;color:${th.word.mute}}
.le-keep{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:16px clamp(20px,3vw,44px);margin-top:clamp(16px,2.2vh,24px);padding-top:clamp(14px,2vh,20px);border-top:2.5px solid ${th.ink}}
.le-keep h3{font-size:15px;color:${th.word.key};margin-bottom:7px}.le-keep p{font-size:16.5px;line-height:1.6;margin-bottom:5px}
.le-toast{position:absolute;left:50%;top:26px;transform:translateX(-50%);padding:10px 18px;border-radius:12px;background:${th.ink};color:${th.bg0};font-size:15px;font-weight:650;max-width:86vw;text-align:center}
.le [hidden]{display:none!important}
@media (max-width:1100px){.le-ask{gap:8px 10px;padding:0 10px}.le-ask button{padding:.3em .85em .34em}}
@media (max-aspect-ratio:1/1){.le-ov-view{height:clamp(280px,46vh,520px)}}
@media (max-width:640px){.le-sub{left:4%;right:4%;min-height:2.9em}.le-row .hide-s{display:none}.le-ov-stage{gap:6px}.le .le-ov-nav{width:32px;height:32px;font-size:20px}}
@media (prefers-reduced-motion:reduce){.le *{transition:none!important}}`;

  /* 这个词说的是画面里哪样东西，就用那样东西的颜色；墨色的东西不上色，免得满屏都是重点 */
  const tone = (film, a) => {
    if (a.verb === "hide" || a.args?.[0] === "none") return null;
    if (a.verb === "cut") return "bad";
    if (a.verb === "fix") return "ok";
    if (a.verb === "mark" || LE.verbs[a.verb]) return a.hue || "key";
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
    const upright = () => {
      if (has("sheet")) return false; // 审片图一格格都是横的，跟窗口高矮没关系
      const b = opt.mount ? opt.mount.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
      return b.height > b.width * 1.12;
    };
    let map = null,
      film = LE.compile(lesson, null, { tall: upright() }),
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
    /* 疑问一直写在最上面，字幕在最下面，中间整块都是画面：谁冒出来、谁收起来，画面都不挪 */
    const resize = () => {
      const w = root.clientWidth,
        h = root.clientHeight,
        two = w <= 640 ? 38 : 0, // 窄屏上字幕会折成两行
        foot = ui.hidden ? Math.min(74 + two, h * 0.17) : Math.min(122 + two, h * 0.26),
        band = clamp(h * 0.06, 34, 56),
        tall = h > w;
      if (film.tall !== upright()) return remap(map);
      root.style.setProperty("--band", band + "px");
      const safe =
        still == null
          ? { x: w * 0.02, y: band, w: w * 0.96, h: h - band - foot }
          : tall
            ? { x: w * 0.06, y: h * 0.5, w: w * 0.88, h: h * 0.36 }
            : { x: w * 0.5, y: h * 0.13, w: w * 0.46, h: h * 0.7 };
      room = safe;
      stage.size(w, h, Math.min(2, devicePixelRatio || 1), safe);
      draw();
      if (!over.hidden) drawOver();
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
      stage.render(film, t);
      const next = film.scenes[s.i + 1],
        line = q => (q ? (q.place.name || "") + "|" + (q.asks || q.title) : ""),
        show = veil.hidden ? Math.min(step(0, 0.5, d), line(next) === line(s) || !next ? 1 : 1 - step(s.t1 - 0.3, s.t1, t)) : 0;
      if (asks._s !== s) {
        asks._s = s;
        asks.innerHTML = (s.place.name ? `<i>${esc(s.place.name)}</i>` : "") + `<span>${esc(s.asks || s.title)}</span>`;
      }
      asks.style.opacity = show;
      const ln = LE.lines(b);
      let i = ln.length - 1;
      while (i > 0 && b.at(ln[i][0]) - 0.1 > t) i--;
      /* 讲完停着看整张的时候，字幕收起来 */
      const quiet = t > b.t2 + 0.12 || t < b.t0 - 0.2 || film.hand,
        key = veil.hidden && ln[i] && !quiet ? b.i + ":" + i : "";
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
      if (film.hand) return;
      const inside = veil.hidden && b.think && t >= b.t1 + 0.15 && t < b.t2 - 0.02;
      sub.classList.toggle("up", !!inside);
      ask.classList.toggle("side", !!inside);
      if (!inside) {
        sub.style.bottom = "";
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
          h.textContent = b.hint;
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
      sub.style.bottom = root.clientWidth < 900 ? 74 + ask.offsetHeight + "px" : ""; // 窄屏上，问题摞在选项上面
      const gone = tamper && tamper.held ? (performance.now() - tamper.last) / PATIENCE : (t - b.t1) / (b.t2 - b.t1);
      ask._r.setAttribute("stroke-dashoffset", 88 * clamp(gone));
    }
    /* —— 自己动手看关系：点哪样东西，从哪来、通向哪就亮起来；拿掉它，看谁跟着断 —— */
    const under = (x, y) => {
      const { scene: s } = film.now(t),
        V = stage.v;
      return s.sk && V && over.hidden && veil.hidden ? LE.sketch.pick(film, s.sk, V.x + (x - V.cx) / V.s, V.y + (y - V.cy) / V.s, t) : null;
    };
    function touch(x, y) {
      const o = under(x, y);
      if (!o) return false;
      if (on) pause();
      const sk = o.sk,
        was = film.hand && film.hand.sk === sk ? film.hand : null,
        gone = was ? was.gone : new Set([...sk.N, ...sk.W].filter(x => x.tr.gone && x.tr.gone.at(t) > 0.5).map(x => x.id));
      film.hand = { sk, id: o.id, rel: LE.sketch.kin(sk, o.id), gone, dead: LE.sketch.fall(sk, gone, t), u: was ? was.u : 0, to: 1 };
      board();
      return true;
    }
    function board() {
      const h = film.hand,
        name = id => film.objs.get(id).tr.t && film.objs.get(id).tr.t.at(t),
        cut = h.gone.has(h.id),
        hurt = h.sk.N.filter(o => h.dead.has(o.id) && !h.gone.has(o.id)).map(o => name(o.id)),
        has = way => [...h.rel.values()].includes(way),
        need = h.sk.W.some(w => w.spec.kind === "need"),
        few = L => L.slice(0, 4).join("、") + (L.length > 4 ? ` 等 ${L.length} 样` : "");
      ask._b = null;
      ask.hidden = false;
      ask.classList.remove("side");
      ask.innerHTML = cut
        ? `<em>拿掉“${esc(name(h.id))}”，${hurt.length ? "跟着断的有：" + esc(few(hurt)) : "别的都还在"}</em>`
        : `<em>${esc(name(h.id))}${has("up") ? `<i style="background:${th.flow}"></i>${need ? "它靠的" : "通到它的"}` : ""}${has("down") ? `<i style="background:${th.key}"></i>${need ? "靠它的" : "它通向的"}` : ""}</em>`;
      const btn = (s, fn) => {
        const k = document.createElement("button");
        k.textContent = s;
        k.onclick = fn;
        ask.append(k);
      };
      btn(cut ? "放回去" : "拿掉它", () => {
        cut ? h.gone.delete(h.id) : h.gone.add(h.id);
        h.dead = LE.sketch.fall(h.sk, h.gone, t);
        board();
        draw();
      });
      btn("继续讲", () => {
        const { beat: b } = film.now(t);
        b.src.try && t >= b.t1 && t < b.t2 ? go(b.t2 + 0.01, true) : play();
      });
    }
    const letGo = () => {
      if (!film.hand) return;
      film.hand = null;
      ask.hidden = true;
      lastSub = "";
    };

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
      letGo();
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
      letGo();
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
    /* 配音到了，或者屏幕横竖换了，整部重排一遍，停在原来那一句 */
    function remap(m) {
      const b = film.now(t).beat,
        u = b ? (t - b.t0) / (b.t2 - b.t0) : 0;
      letGo();
      if (on) pause();
      map = m;
      tune.blob = null;
      film = LE.compile(lesson, map, { tall: upright() });
      if (b && t > 0) t = clamp(film.beats[b.i].t0 + u * (film.beats[b.i].t2 - film.beats[b.i].t0), 0, film.total);
      if (still != null) still = posterAt();
      clock = null;
      layTrack();
      layVeil();
      lastSub = "";
      G.__LE__ = api();
      stage.w ? resize() : draw();
      if (!over.hidden) overview(true, ovIdx);
    }

    function loop() {
      requestAnimationFrame(loop);
      const H = film.hand;
      if (H && H.u < 1) {
        H.u = Math.min(1, H.u + 0.09);
        draw();
      }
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
      s.render(Object.assign({}, film, { focus: [{ t: -1, refs: null }], hand: null }), x);
    };
    /* 没指定剧照：线稿用第一句说完那一刻，整张刚摆出来；别的用第一幕收尾，问题摆出来了，答案还没给 */
    const posterAt = () => {
      const p = lesson.poster,
        b = typeof p === "string" && film.beats.find(b => b.text.includes(p));
      return b ? b.t1 : typeof p === "number" ? clamp(p, 0, film.total) : film.beats[0] && film.scenes[0].sk ? film.beats[0].t1 - 0.05 : film.scenes[0] ? film.scenes[0].t1 - 0.4 : 0;
    };
    const keyT = s => {
      if (s.sk) return s.t1 - 0.05; // 线稿：讲完停着的那一刻，整张都在
      const b = s.beats.find(b => b.src.key) || s.beats[s.beats.length - 1];
      return b ? LE.rest(film, b) : s.t1;
    };
    let ovIdx = 0,
      ovRef = null;
    function drawOver() {
      if (!ovRef || over.hidden) return;
      const s = film.scenes[ovIdx];
      if (!s) return;
      const { view, cv: k, prev, next, tabs, cap, playBtn } = ovRef,
        n = film.scenes.length,
        w = Math.max(240, Math.round(view.clientWidth || 960)),
        h = Math.max(180, Math.round(view.clientHeight || 480));
      thumb(k, w, h, keyT(s));
      prev.disabled = ovIdx <= 0;
      next.disabled = ovIdx >= n - 1;
      tabs.forEach((b, i) => {
        const cur = i === ovIdx;
        b.classList.toggle("on", cur);
        b.setAttribute("aria-selected", cur ? "true" : "false");
      });
      if (tabs[ovIdx]) tabs[ovIdx].scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      cap.innerHTML = `<strong>${ovIdx + 1} / ${n} · ${esc(s.title)}</strong><span>${esc(s.asks || "")}</span>`;
      playBtn.onclick = () => {
        overview(false);
        go(s.t0 + 0.02, true);
      };
    }
    function ovGo(i) {
      const n = film.scenes.length;
      if (!n) return;
      const next = clamp(i, 0, n - 1);
      if (next === ovIdx && ovRef) return;
      ovIdx = next;
      drawOver();
    }
    function overview(open, idx) {
      if (!open) {
        over.hidden = true;
        return;
      }
      if (on) pause();
      const n = film.scenes.length;
      ovIdx =
        idx != null
          ? clamp(idx, 0, Math.max(0, n - 1))
          : ended || t >= film.total - 0.05 || t < 0.05
            ? 0
            : film.now(t).scene.i;
      over.innerHTML = "";
      const wrap = el("le-ov-in");
      const hd = el("", "h2", `<span>${esc(film.one || film.title)}</span><button>回到画面</button>`);
      hd.querySelector("button").onclick = () => overview(false);
      wrap.append(hd);

      const st = el(n <= 1 ? "le-ov-stage one" : "le-ov-stage"),
        prev = el("le-ov-nav", "button", "‹"),
        next = el("le-ov-nav", "button", "›"),
        view = el("le-ov-view"),
        k = document.createElement("canvas");
      prev.setAttribute("aria-label", "上一幕");
      next.setAttribute("aria-label", "下一幕");
      prev.onclick = () => ovGo(ovIdx - 1);
      next.onclick = () => ovGo(ovIdx + 1);
      view.append(k);
      let sw = null;
      view.addEventListener("pointerdown", e => (sw = { x: e.clientX, y: e.clientY }));
      view.addEventListener("pointerup", e => {
        if (!sw) return;
        const dx = e.clientX - sw.x,
          dy = e.clientY - sw.y;
        sw = null;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) ovGo(ovIdx + (dx < 0 ? 1 : -1));
      });
      view.addEventListener("pointercancel", () => (sw = null));
      if (n <= 1) {
        prev.hidden = next.hidden = true;
        st.append(view);
      } else st.append(prev, view, next);
      wrap.append(st);

      const bar = el("le-ov-tabs");
      bar.setAttribute("role", "tablist");
      const tabs = film.scenes.map((s, i) => {
        const b = el("le-ov-tab", "button", `<b>${i + 1}</b>${esc(s.title)}`);
        b.setAttribute("role", "tab");
        b.onclick = () => ovGo(i);
        bar.append(b);
        return b;
      });
      if (n > 1) wrap.append(bar);

      const meta = el("le-ov-meta"),
        cap = el("le-ov-cap"),
        playBtn = el("le-ov-play", "button", "▶ 重听这幕");
      meta.append(cap, playBtn);
      wrap.append(meta);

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
        wrap.append(w);
      }
      over.append(wrap);
      ovRef = { view, cv: k, prev, next, tabs, cap, playBtn };
      over.hidden = false;
      over.scrollTop = 0;
      drawOver();
    }
    async function copy() {
      const { beat: b, scene: s } = film.now(t),
        said = film.beats
          .slice(Math.max(0, b.i - 2), b.i + 1)
          .map(x => x.text)
          .join(""),
        seen = film.order
          .filter(o => o.tr.appear.at(t) > 0.5 && o.scene.place === s.place && !(o.sk && o.tr.ink))
          .map(o => (o.part.tell ? o.part.tell(o, t) : o.spec.t || o.id))
          .concat(s.sk ? LE.sketch.words(s.sk, t) : [])
          .filter(Boolean)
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
      if (touch(e.clientX, e.clientY)) return;
      if (film.hand) {
        letGo();
        return draw();
      }
      on ? pause() : play();
      if (!on && film.now(t).scene.sk && !touch.told) {
        touch.told = true;
        say("停住了。点一样东西，看它从哪来、通向哪");
      }
    };
    root.addEventListener("pointermove", e => {
      wake();
      const knob = ask._b && ask._b.tryId && stage.hit(film, e.clientX, e.clientY, t, ask._b.tryId);
      cv.style.cursor = knob || (over.hidden && under(e.clientX, e.clientY)) ? "pointer" : "";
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
      if (!over.hidden) {
        if (k === "arrowleft") {
          e.preventDefault();
          ovGo(ovIdx - 1);
        } else if (k === "arrowright") {
          e.preventDefault();
          ovGo(ovIdx + 1);
        } else if (k === "o" || k === "escape") {
          e.preventDefault();
          overview(false);
        } else if (k === " ") {
          e.preventDefault();
          overview(false);
          play();
        }
        return;
      }
      if (k === " ") {
        e.preventDefault();
        on ? pause() : play();
      } else if (k === "arrowleft") hop(-1);
      else if (k === "arrowright") hop(1);
      else if (k === "o") overview(over.hidden);
      else if (k === "escape") {
        if (film.hand) {
          letGo();
          draw();
        }
        overview(false);
      }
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
      touch,
      seek: x => {
        letGo();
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

  /* 一句话说完、画面落定的那一刻 */
  LE.rest = (film, b) => Math.max(b.t0, b.t2 - b.think - 0.3);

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
    box.innerHTML = `<h2><span>${esc(film.title)}<br>${film.beats.length} 句，${mmss(film.total)}，镜头换了 ${film.camera.moves} 次图，${err} 条提醒</span></h2>`;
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
