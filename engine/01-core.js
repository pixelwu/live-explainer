/* Live Explainer v2 · 1/8 内核：剧本 → 影片
 * 这里不碰 DOM，浏览器和 Node 都能跑。
 * 全片只守一条规矩：画面 = f(t)。同一个 t 永远画出同一帧，所以拖到哪都对得上，也能随手截出任意一刻。 */
(function (G) {
  "use strict";
  const LE = (G.LE = G.LE || {});
  LE.version = "2.2.0";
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
      return t >= s.b ? s.to : s.fn ? s.fn(t) : mix(s.from, s.to, s.e((t - s.a) / (s.b - s.a)));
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
    /* 这一段照着别人的样子走：旋钮转到哪，它就算到哪 */
    follow(a, dur, fn, to) {
      this.put(a, dur, to, ease.linear);
      for (const s of this.k) if (s.a === a && s.to === to) s.fn = fn;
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
  const OWN = new Set(["set", "cut", "fix", "up", "down", "note", "write", "show", "hide", "move", "morph", "open", "shut"]);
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
      a.bare = v === "";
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
    const cap = (!key && o.cap && o.cap.h) || 0; // 记在图底下的那行字，也算它的
    return { x: p[0] + b.x * k, y: p[1] + (b.y + cap / 2) * k, w: b.w * k, h: (b.h + cap) * k };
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
          const end = j >= 0 ? B.at(j + a.till.length) : B.at(i) + a.after + (a.dur || 0.62 * (a.times || 1) * LE.sketch.trail(sk.wires, a.args.map(sk.head)).length);
          return end + 0.5; // 走到了，也得让人看见它到了
        }),
      ),
    );

  /* ───────── 编译 ───────── */
  /* tall：竖着的屏幕。线稿会改成从上往下摆 */
  LE.compile = function (src, voice, { tall = false } = {}) {
    const issues = [],
      note = (lv, at, msg) => issues.push({ lv, at, msg: String(msg).replace(/([^\s“”@.]+)@\d+(?=[：.”\s（]|$)/g, "$1") }); // 几幕里有同名的，内部叫“图@13”，写的人没见过这个名字
    const film = {
      src,
      title: src.title || "未命名",
      one: src.one || "",
      recap: src.recap || null,
      source: typeof src.source === "string" ? src.source : "",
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
    /* 写错的字段不能悄悄吞掉：写的人看不见画面，会以为已经有了 */
    const fields = (o, know, at) => {
      for (const k of Object.keys(o))
        if (!know.includes(k)) {
          const g = near(know, k);
          note("error", at, `没有 ${k} 这个字段，写了也不会出现在画面上${g ? "，是不是 " + g : ""}；这里能写：${know.join(" ")}`);
        }
    };
    const asked = (b, at) => {
      if (!String(b.say || "").trim() && (b.ask || b.try || !b.on)) note("error", at, "没写 say：要问的话、要让他动手的话，都写在 say 里");
      if (b.ask === undefined) return b.answer !== undefined ? note("error", at, "写了 answer，可没写 ask：选项写在 ask 里") : 0;
      if (!Array.isArray(b.ask) || b.ask.length < 2) return note("error", at, 'ask 是一串选项，至少两个：问题写在 say 里，"ask": ["选项一", "选项二"], "answer": 0');
      if (!Number.isInteger(b.answer) || b.answer < 0 || b.answer >= b.ask.length) note("error", at, `answer 写第几个选项是对的，从 0 数起，这里是 0 到 ${b.ask.length - 1}`);
    };
    const scenes = (src.scenes || []).map((sc, i) => LE.withKnobs(sc, (lv, m) => note(lv, `第 ${i + 1} 幕`, m)));
    const P = plan(scenes, note),
      cast = castNames(scenes, P),
      out = new Map(), // 退了场的，后来又写到，要请回来
      size = p => (p && p.sk ? p.sk.nodes.size : 0),
      /* 两张线稿之间换过去，中途先退到外面停一下，让人看见它们怎么接上 */
      stop = i => P[i].sk && P[i - 1].sk && P[i].up !== P[i - 1].home && P[i - 1].up !== P[i].home;
    LE.glow.leave(scenes, P, cast);
    scenes.forEach((sc, si) => {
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
      if (p.own) cur += LE.sketch.ready(S) + 0.6 + LE.glow.ready(sc);
      else cur += (moved ? (S.stop ? 3.3 : 1.8) : was ? 0.45 : 0.9) + LE.glow.ready(sc);
      S.cards = LE.glow.cards(scenes, P, si, cast[si]);
      const list = sc.beats || [];
      fields(sc, ["title", "asks", "enter", "sketch", "stage", "knobs", "feeds", "beats"], `第 ${si + 1} 幕`);
      list.forEach((b, bi) => {
        if (typeof b === "string") b = { say: b };
        fields(b, ["say", "on", "hold", "ask", "answer", "try", "for", "key"], `第 ${si + 1} 幕第 ${bi + 1} 句`);
        asked(b, `第 ${si + 1} 幕第 ${bi + 1} 句`);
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
            nm = film.scenes[B.si].names,
            bare = x => LE.glow.whose(film.scenes[B.si].cards, nm, x); // 只写了图里的一样东西，没写是哪张图上的
          if (a.id) {
            const one = nm.has(a.id) ? [] : bare(a.prop ? a.id + "." + a.prop : a.id);
            if (one.length === 1) [a.id, a.prop] = [one[0].slice(0, one[0].indexOf(".")), one[0].slice(one[0].indexOf(".") + 1)];
            else a.id = called(nm, a.id);
          }
          if (a.args)
            a.args = a.args.flatMap((x, i) => {
              if (nm.has(x) || ((a.verb === "note" || a.verb === "write") && i)) return [called(nm, x)];
              const L = bare(x);
              return L.length === 1 || (L.length && a.verb === "light") ? L : [called(nm, x)];
            });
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
      if (S.sk || S.cards.length) {
        const told = new Set(B.acts.filter(a => OWN.has(a.verb)).flatMap(a => (a.args || []).slice(0, a.verb === "note" || a.verb === "write" ? 1 : 99).concat(a.id || [], a.id && a.prop ? a.id + "." + a.prop : [])));
        const used = new Uint8Array(B.text.length),
          heard = (S.sk ? LE.sketch.hear(S.sk, B.text, used).map(h => Object.assign(h, { id: S.names.get(h.id) })) : []).concat(LE.glow.hear(S.cards, B.text, used));
        for (const h of heard) {
          const id = h.id;
          if (told.has(id)) continue;
          const t = Math.max(0, B.at(h.i) - LEAD);
          if (t > own - 0.05) continue;
          const a = { src: `说到“${B.text.substr(h.i, h.len)}”就亮`, verb: "light", args: [id], t, room: 1, beat: B, auto: true };
          acts.push(a);
          B.acts.push(a);
          B.cues.push({ a: h.i, b: h.i + h.len, t, acts: [a] });
        }
      }
      if ((S.sk || S.cards.length) && B === S.beats[S.beats.length - 1]) acts.push({ src: "收灯", verb: "light", args: ["none"], t: B.t2 - 0.05, room: 1, beat: B, auto: true });
      B.cues.sort((x, y) => x.a - y.a);
    }
    for (const S of film.scenes) {
      const B = S.beats[0],
        auto = (verb, args, t) => args.length && B && acts.push({ src: "换图", verb, args, t, room: 1, beat: B, auto: true });
      auto("show", Object.keys(S.src.stage || {}).map(n => S.names.get(n)).filter(id => out.get(id) === S.plan.home), S.t0 + 0.1);
      for (const id of S.plan.leave) out.set(id, S.plan.home);
      auto("hide", S.plan.leave, S.t0 + 0.42);
    }
    acts.forEach((a, i) => (a.n = i));
    acts.sort((a, b) => a.t - b.t || a.n - b.n);

    /* 3. 先扫一遍谁什么时候在台上，排版要用。第一次露面靠 show 或 morph 的，开幕时不在；
     * 先 hide 后 show 的是“走开又回来”，开幕时就在 */
    const stay = new Map(),
      enters = new Set(),
      leaves = new Map(),
      away = (stay.away = new Map()),
      early = new Map();
    const come = (id, t) => {
        if (!leaves.has(id) && !stay.has(id)) enters.add(id);
        if (leaves.has(id)) away.set(id, (away.get(id) || []).concat([[leaves.get(id), t]])); // 走开的这一段，它的座位是空的
        if (!stay.has(id)) stay.set(id, [t, 1e9]);
        else stay.get(id)[1] = 1e9;
        leaves.delete(id);
      },
      go = (id, t) => {
        leaves.set(id, t);
        if (stay.has(id)) stay.get(id)[1] = t;
        else (stay.set(id, [-1, t]), early.set(id, t));
      };
    /* 一开口就 hide、后面才 show 的，写的人是想让它晚点来：开场就别画，免得画好了又擦掉 */
    for (const a of acts) {
      if (a.verb !== "hide" || a.auto || !a.beat || a.t > a.beat.t0 + 0.35) continue;
      const S = film.scenes[a.beat.si],
        old = film.scenes[a.beat.si - 1];
      if (a.beat !== S.beats[0]) continue;
      const mine = new Set(S.names.values()),
        had = new Set(old ? old.names.values() : []);
      a.args = a.args.filter(id => !mine.has(id) || had.has(id) || !acts.some(x => x.verb === "show" && x.t > a.t && x.args.includes(id)));
    }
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
      const said = part.glow && later.get(id);
      if (said && said.notes.length) Object.assign(o, { cap: LE.sketch.caption(said.notes, g) }).tr.cap = new Track("");
      if (film.ready) o.pos = new Pos(xy);
      film.objs.set(id, o);
      film.order.push(o);
      return o;
    };
    /* 后面要补的字、要改的字、专门要讲的线，先记下来：座位一开始就留够，不会讲到一半把别人挤走 */
    const later = new Map();
    for (const a of acts) {
      if (a.verb !== "note" && a.verb !== "write") continue;
      for (const id of new Set([a.args[0], String(a.args[0]).split(".")[0]])) {
        const m = later.get(id) || { notes: [], texts: [] };
        m[a.verb === "note" ? "notes" : "texts"].push(a.text);
        later.set(id, m);
      }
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
        if (S.lid && S.lid.openAt == null) S.lid.openAt = S.t0; // 头一回钻进这一格是什么时候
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
        /* 竖着的屏幕窄，新画法改用小一号的版面，字才看得清 */
        const Q = LE.parts[kind],
          fit = film.tall && Q.glow && (Q.tall !== undefined ? Q.tall : Q.inline && Q.inline.w && { w: Q.inline.w, h: Math.round(Q.inline.h * 1.35) });
        if (fit && !spec.w) Object.assign(spec, fit);
        if (film.tall && kind === "knob") spec._tall = true;
        const o = film.spawn(id, spec, xy, S, pl.k * (+spec.size || 1));
        o.z += (pl.deep || 0) * 10; // 钻进一格里画的，要压在那一格的上头，不然被卡片盖住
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
    LE.glow.hold(film, acts);
    LE.wireFeeds(film, note);
    LE.wireKnobs(film, note);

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
      /* 图里的一个部位，管它在不在的是哪个旋钮。没有这种旋钮的要说出来，不能一声不吭把整张图藏了 */
      const part = (r, what) => {
        if (!r.key || !r.o.part.glow) return "";
        if (r.o.tr[r.key + ".on"]) return r.key + ".on";
        const g = (r.o.part.toggles && r.o.part.toggles(r.o)) || {};
        if (g[r.key]) return g[r.key];
        const can = [...new Set(Object.keys(r.o.tr).filter(k => /\.on$/.test(k)).map(k => k.slice(0, -3)).concat(Object.keys(g)))];
        note("error", w, `“${a.src || a.verb}”：${r.o.id}（${r.o.is}）里的 ${r.key} 不能${what}；${can.length ? "能这么写的有：" + can.join(" ") : "它没有能单独藏的部位"}`);
        return null;
      };
      if (LE.verbs[a.verb]) LE.verbs[a.verb](film, a, { T, miss, note });
      else if (a.verb === "show")
        a.args.forEach((id, i) => {
          const r = T(id);
          if (!r) return miss(id);
          const s = part(r, "单独出现");
          if (s === null) return;
          if (s) {
            r.o.tr[s].put(a.t + i * 0.16, a.dur || (r.o.part.pace && r.o.part.pace[s]) || 0.6, 1);
            return LE.glow.on(film, r.o, r.key, a.t + i * 0.16, a.beat);
          }
          const d = a.dur || r.o.part.grow || 0.7;
          r.o.tr.appear.put(a.t + i * 0.16, d, 1, ease.linear);
          if (r.o.sk && r.o.tr.lit) {
            LE.sketch.light(r.o, a.t + i * 0.16, a.beat);
            LE.sketch.spread(r.o.sk, a.t); // 新来的也许正好能顶上断了的
          }
          LE.sketch.tow(film, r.o, a.t + i * 0.16, true);
        });
      else if (a.verb === "hide")
        a.args.forEach(id => {
          const r = T(id);
          if (!r) return miss(id);
          const s = part(r, "单独藏起来");
          if (s === null) return;
          if (s) return r.o.tr[s].put(a.t, a.dur || 0.5, 0);
          r.o.tr.appear.put(a.t, a.dur || 0.4, 0, ease.io);
          LE.sketch.tow(film, r.o, a.t, false);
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
          else if (r && r.o.part.glow && r.key) LE.glow.on(film, r.o, r.key, a.t, a.beat);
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
        if (o.is === "knob") {
          LE.turnKnob(film, o, a, (lv, m) => note(lv, w, m));
          continue;
        }
        /* “图.甲 30 4” 这种一次给两个数的，积木自己拆开 */
        const many = !o.tr[prop] && o.part.split && o.part.split(o, prop, a.value);
        if (many) {
          const fed = many.map(([p]) => o.tr[p].fed).find(Boolean);
          if (fed) {
            note("error", w, `${a.id}.${prop} 是由“${fed}”算出来的，不能直接改：去拧前面那张图`);
            continue;
          }
          for (const [p, v] of many) o.tr[p].put(a.t, a.dur || clamp(a.room, 0.5, 1.5), v, ease.io);
          LE.glow.on(film, o, prop, a.t, a.beat);
          continue;
        }
        if (!o.tr[prop] && o.g.alias) {
          const [h, ...tl] = prop.split(".");
          prop = o.g.alias[prop] || [o.g.alias[h] || h, ...tl].join(".");
        }
        /* 只点了图里某一格的名字，没说改成几：那是要它亮，不是把它改成 1 */
        if (a.bare && o.part.glow && !/\.on$/.test(prop) && LE.innerBox(o, prop, a.t, film)) {
          LE.glow.on(film, o, prop, a.t, a.beat);
          continue;
        }
        if (!o.tr[prop]) {
          const g = near(Object.keys(o.tr), prop);
          note(
            "error",
            w,
            `${a.id}（${o.is}）没有 ${a.prop || "这个"} 旋钮${g ? "，是不是 " + g : ""}；它有：${Object.keys(o.tr)
              .filter(x => !["appear", "scale", "tint", "cap"].includes(x))
              .join(" ")}`,
          );
          continue;
        }
        if (o.tr[prop].fed) {
          note("error", w, `${a.id}.${a.prop} 是由“${o.tr[prop].fed}”算出来的，不能直接改：去拧前面那张图`);
          continue;
        }
        if (o.sk && prop === "n" && a.value && o.sk.dead && o.sk.dead.has(o.id))
          note("warn", w, `${o.spec.t || a.id} 这时候已经断了，画面上是虚的，又给它写了 ${a.value}，前后对不上：它还有别的来路，就把那条线也画出来`);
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
        else if (o.part.glow) LE.glow.set(film, o, prop, a);
        LE.lightFed(film, o, a);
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
    for (const o of film.order) for (const S of film.scenes) if (S.place === o.scene.place) o.last = Math.max(o.last, S.t1);
    LE.prepare(film);
    LE.checkFeeds(film);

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
      if (a.auto || (/^(show|hide)$/.test(a.verb) && o.tr[key + ".on"])) continue; // 灯是引擎自己加的，或者正要藏起来的，这会儿不在画面上也不算写错
      if (o.part.box && o.part.box(o, key, a.t)) continue;
      const has = spots(o);
      if (has.includes(key)) {
        tell(a.beat.where, `“${a.src || a.verb}”：${o.id}（${o.is}）的 ${key} 这时候不在画面上，点不亮它：先让它出现，或者换到它在的那一句`);
        continue;
      }
      const g = near(has.concat(Object.keys(o.g.alias || {})), key);
      tell(
        a.beat.where,
        `“${a.src || a.verb}”：${o.id}（${o.is}）${has.length ? `没有叫 ${key} 的部位${g ? "，是不是 " + g : ""}；它有：${has.join(" ")}` : "没有能单独指的部位，直接写它的名字"}`,
      );
    }
    for (const o of film.order) {
      const at = `第 ${o.scene.i + 1} 幕`;
      if (o.sk && o.tr.n && !o.tr.n.fed && o.tr.n.k.every(k => !+k.to)) note("warn", at, `${o.spec.t || o.id} 上一直写着 0，从没变过：填上真数，这一幕用不着数就别写 n`);
      for (const e of o.inner || [])
        if (e && !film.scenes.some(S => S.place === o.scene.place && S.beats.some(b => LE.innerBox(e.n, e.key, b.t2))))
          tell(at, `线 ${o.id}：${e.n.id} 里没有叫 ${e.key} 的一格；它有：${spots(e.n).concat(Object.keys(e.n.g.alias || {})).slice(0, 30).join(" ")}`);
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
          free = (!o || !(o.part.poke || o.part.grab)) && film.scenes[B.si].sk;
        B.hint = free ? String(B.src.try) : String(B.src.try).replace(/^\S+\s*/, "") || "点一点画面试试";
        if (free) B.tryId = null; // 线稿上每样东西都能点，不用指定
        else if (!o || !(o.part.poke || o.part.grab))
          tell(
            B.where,
            `try 后面先写一个能动手的东西：旋钮的名字，或者 tank、flow、scale、lanes；${o ? `${B.tryId} 是 ${o.is}，点不了，给它配一个旋钮（knobs）` : `台上没有 ${B.tryId}`}`,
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
  const roomy = (o, p) => {
    const cap = o.cap ? o.cap.h * o.k : 0; // 图底下记的那行字也要框进来
    return { x: p[0], y: p[1] + cap / 2, w: o.g.w * o.k, h: o.g.h * o.k + cap };
  };
  function frameOf(film, pl) {
    if (pl.room) return { x: pl.x, y: pl.y, w: pl.room.w * 1.03, h: pl.room.h * 1.05 }; // 钻进一格里：那一格的四条边也留在画面里
    const sk = film.scenes.some(S => S.place === pl && S.sk) && { x: pl.x, y: pl.y, w: film.fw * pl.k, h: film.fh * pl.k };
    const list = film.order
      .filter(o => o.scene.place === pl && !o.part.loose && !(sk && o.sk))
      .flatMap(o => (o.pos ? o.pos.k.map(k => k.to || o.base) : [o.base]).map(p => roomy(o, p)));
    if (sk) {
      const u = union([sk].concat(list));
      return list.some(b => Math.abs(b.y - pl.y) + b.h / 2 > sk.h / 2 || Math.abs(b.x - pl.x) + b.w / 2 > sk.w / 2) ? { x: u.x, y: u.y, w: u.w * 1.03, h: u.h * 1.03 } : sk; // 线稿自己留好了边；同一张台子上还摆过别的图，才往外让
    }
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
    S.place = Object.assign({}, S.place, { x: S.place.x + dx }); // 别的照旧：少抄一样，后面找空地时就看不见这张台子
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
      const from = Math.max(p[0], q[0]),
        to = Math.min(p[1], q[1]);
      if ([a, b].some(o => (stay.away.get(o.id) || []).some(g => g[0] < from + 0.6 && g[1] > to - 0.6))) return false;
      return to - from > 0.6;
    };
    const box = o => ({ x: o.base[0], y: o.base[1], w: o.g.w * o.k, h: (o.g.h + (o.cap ? 2 * o.cap.h : 0)) * o.k });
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
