/* Live Explainer v2 · 9 底座：新画法共用的四样东西
 *   一、部位灯   说到表里的“华东”，那一行就亮；下一句说别的，它自己放开。跟线稿一个规矩
 *   二、旋钮     画在图上的一根滑杆。一拧，几张图一起变；看的人随时能伸手拖
 *   三、传数     上一张图算出来的数，直接给下一张用（feeds）
 *   四、画图的零件  坐标轴、标题、数字
 *
 * 用上部位灯的积木写 glow: true，另外还能写：
 *   inline {w,h}         放进线稿时用多大（写了它，线稿里就按原大小摆，名字自动当标题）
 *   tall {w,h}           竖屏上单独占一张时用多大；不写就照 inline 的宽、再高一点；写 null 就跟横屏一样大
 *   hears(spec)          → [[台词里的说法, 部位], …]   说到就亮
 *   box(o, 部位, t)       每个能点名的部位都要给得出盒子，“部位没写错”也靠它判断
 *   split(o, 旋钮, 值)    → [[旋钮, 值], …] 或 null    “图.甲 30 4” 这种一次给几个数的，拆开
 *   lights(o, 旋钮)       拧这个旋钮时该亮哪个部位；返回 null 就不亮。不写就按名字找
 *   check(o, 说, film)    体检：说("error"|"warn", 话)
 *   reads(o, t)           → { 名字: 数, … }  此刻算出来的数，别的图可以拿去用（feeds）；旋钮本身不用写，自动能读
 *   plug(o, 部位, t)       线接在这个部位上时，从哪儿接；不写就用 box。宽写 0，就只接线、不圈
 *   quiet                 不用提醒“画了没讲”
 *   sink(o, 旋钮)        别处要往这个旋钮里灌数，可平时没有它（箭头平时记的是方向和长短，不是横竖）：现造一个
 * 旋钮名带 .on 的（华东.on），剧本里可以直接写 show 表.华东 / hide 表.华东；写了 show 的，之前先藏着 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp, ease, Pen, Track, part } = LE;
  const V = (o, n, t) => o.tr[n].at(t);

  /* ═════ 一、部位灯 ═════ */
  const Glow = (LE.glow = {});
  const bulbs = pl => (pl.bulbs = pl.bulbs || { beat: null, on: new Set() });
  Glow.dim = (pl, t) => {
    for (const L of bulbs(pl).on) {
      L.lit.cut(t);
      L.lit.put(t, 0.35, 0, ease.linear);
    }
    bulbs(pl).on.clear();
  };
  /* 换了一句话，上一句的灯先放开 */
  Glow.fresh = (pl, t, B) => {
    const b = bulbs(pl);
    if (b.beat === B) return;
    Glow.dim(pl, t);
    b.beat = B;
  };
  Glow.on = function (film, o, key, t, B, hue, dur) {
    const pl = o.scene.place;
    Glow.fresh(pl, t, B);
    if (o.sk && o.sk.beat !== B) {
      LE.sketch.dim(o.sk, t);
      o.sk.beat = B;
    }
    o.lamps = o.lamps || new Map();
    if (!o.lamps.has(key)) o.lamps.set(key, { lit: new Track(0), hue: new Track("key") });
    const L = o.lamps.get(key);
    L.hue.put(t, 0.001, hue || "key", ease.linear);
    L.lit.put(t, dur || 0.38, 1, ease.linear);
    bulbs(pl).on.add(L);
    if (o.sk) LE.sketch.bridge(o.sk, t, hue);
  };
  /* 这样东西（或它的那一格）这会儿亮着吗 */
  Glow.lit = (o, key) => [...(o.lamps || [])].some(([k, L]) => bulbs(o.scene.place).on.has(L) && (!key || k === key || k === ((o.g.alias || {})[key] || key)));
  Glow.set = function (film, o, prop, a) {
    let key = o.part.lights ? o.part.lights(o, prop) : undefined;
    if (key === undefined) {
      key = prop;
      while (key && !(o.part.box && o.part.box(o, key, a.t))) key = key.includes(".") ? key.slice(0, key.lastIndexOf(".")) : "";
      if (!key) return;
    }
    if (key != null) Glow.on(film, o, key, a.t, a.beat);
    else Glow.fresh(o.scene.place, a.t, a.beat); // 这一句不点名哪一块，上一句亮着的也该退下去
  };
  /* 这几个部位里，此刻最亮的那个有多亮、什么颜色：{ u: 0→1, c: "key" } */
  LE.hot = (o, t, ...keys) => {
    let u = 0,
      c = "key";
    if (o.lamps)
      for (const k of keys) {
        const L = o.lamps.get(k);
        if (!L) continue;
        const v = L.lit.at(t);
        if (v > u) [u, c] = [v, L.hue.at(t)];
      }
    return { u, c };
  };
  /* 有没有哪个部位正亮着：别的可以跟着退后一点 */
  LE.anyHot = (o, t) => (o.lamps ? Math.max(0, ...[...o.lamps].map(([k, L]) => (k ? L.lit.at(t) : 0))) : 0);

  /* 这一幕眼前有哪些新画法 */
  Glow.cards = function (scenes, P, si, names) {
    const out = new Map(),
      add = (name, s, own) => {
        const part = s && LE.parts[s.is];
        if (part && part.glow) out.set(names.get(name) || name, { uid: names.get(name) || name, name, spec: s, part, own });
      };
    for (let j = 0; j <= si; j++) if (P[j].home === P[si].home) for (const [n, s] of Object.entries(scenes[j].stage || {})) add(n, s, true);
    if (P[si].sk) for (const [n, s] of P[si].sk.nodes) add(n, s, false); // 名字本身由线稿去认
    for (let j = 0; j <= si; j++) if (P[j].home === P[si].home) for (const id of P[j].leave) for (const [k, c] of out) if (c.uid === id) out.delete(k);
    return [...out.values()];
  };
  /* 留在原地却换了新图：没再提到的旧图退场，不然两张叠在一起。想留着的，在这一幕的 stage 里再写一遍它的名字 */
  Glow.leave = function (scenes, P, cast) {
    P.forEach((p, i) => {
      p.leave = [];
      if (p.home === i) return;
      const mine = Object.entries(scenes[i].stage || {}),
        kept = new Set(mine.map(([n]) => cast[i].get(n))),
        before = P.slice(0, i).filter(q => q.home === p.home),
        stood = new Map(),
        pic = s => s && LE.parts[s.is] && LE.parts[s.is].glow && s.is !== "knob" && !s.at;
      for (const q of before) {
        for (const [n, s] of Object.entries(scenes[q.i].stage || {})) stood.set(cast[q.i].get(n), s);
        for (const id of q.leave) stood.delete(id); // 早就退场的，不用再退一回
      }
      const fresh = mine.some(([n, s]) => pic(s) && !stood.has(cast[i].get(n)));
      if (!fresh && !(p.own && !p.was)) return;
      const go = [...stood].filter(([id, s]) => !kept.has(id) && (p.own || (s && s.is !== "knob" && LE.parts[s.is] && LE.parts[s.is].glow))).map(x => x[0]),
        left = new Set(go);
      for (const [id, s] of stood) {
        const to = s && s.is === "knob" ? Object.keys(s.drives || {}).map(k => k.split(".")[0]) : [];
        if (!kept.has(id) && !left.has(id) && to.length && to.every(n => before.some(q => left.has(cast[q.i].get(n))))) go.push(id);
      }
      if (fresh && !p.own && p.sk) {
        const q = before.filter(q => q.own).pop();
        if (q) for (const L of [q.sk.nodes.keys(), q.sk.wires.map(w => w.id), q.sk.frames.map(f => f.id)]) for (const n of L) go.push(cast[q.i].get(n));
        p.sk = null;
        for (const r of P.slice(i + 1)) if (r.home === p.home && !r.own) r.sk = null; else if (r.home === p.home) break;
      }
      p.leave = go.filter((id, k) => id && go.indexOf(id) === k);
    });
  };
  const latin = /^[A-Za-z_][\w]*$/;
  const spot = (text, w, used) => {
    for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) {
      if (used.subarray(i, i + w.length).some(Boolean)) continue;
      if (latin.test(w) && (/\w/.test(text[i - 1] || "") || /\w/.test(text[i + w.length] || ""))) continue; // “a”不能认到 “max” 里去
      return i;
    }
    return -1;
  };
  Glow.hear = function (cards, text, used) {
    const words = new Map(),
      add = (w, id) => {
        w = String(w == null ? "" : w).trim();
        if (w.length > 1 || latin.test(w)) words.set(w, (words.get(w) || new Set()).add(id));
      };
    for (const c of cards) {
      if (c.own) for (const w of [c.name, c.spec.t]) if (!latin.test(w || "")) add(w, c.uid);
      if (c.part.hears) for (const [w, k] of c.part.hears(c.spec)) add(w, c.uid + "." + k);
    }
    const out = [];
    for (const [w, ids] of [...words].sort((a, b) => b[0].length - a[0].length)) {
      const i = spot(text, w, used);
      if (i < 0) continue;
      used.fill(1, i, i + w.length);
      for (const id of ids) out.push({ id, i, len: w.length }); // 两张图上都有它，就两边一起亮
    }
    return out;
  };
  /* 动作里只写了“郊区店”，没写是哪张图上的：只要图上认得这个名字，就替他补上 */
  Glow.whose = function (cards, names, ref) {
    const s = String(ref),
      i = s.indexOf("."),
      head = i < 0 ? s : s.slice(0, i);
    if (names.has(head) || cards.some(c => c.uid === head)) return [];
    const get = w => [...new Set(cards.flatMap(c => (c.part.hears ? c.part.hears(c.spec) : []).filter(x => String(x[0]) === w).map(x => c.uid + "." + x[1])))];
    const all = get(s);
    return all.length || i < 0 ? all : get(head).map(x => x + s.slice(i));
  };
  /* 新画法比一个方框复杂，开口前多留一会儿给人看 */
  Glow.ready = sc => {
    const L = [...Object.values(sc.stage || {}), ...Object.values((sc.sketch && sc.sketch.nodes) || {})].filter(s => s && LE.parts[s.is] && LE.parts[s.is].glow && s.is !== "knob");
    return L.length ? 0.7 + 0.3 * Math.min(3, L.length - 1) : 0;
  };
  /* 剧本里头一回提到某个部位是 show 的，之前先藏着 */
  Glow.hold = function (film, acts) {
    const met = new Set();
    for (const a of acts) {
      if (a.verb !== "show" && a.verb !== "hide") continue;
      for (const id of a.args) {
        if (met.has(id)) continue;
        met.add(id);
        const r = a.verb === "show" && LE.find(film, id),
          tr = r && r.key && r.o.tr[r.key + ".on"];
        if (tr) tr.k[0].from = tr.k[0].to = 0;
      }
    }
  };
  Glow.check = function (o, say, film) {
    if (o.is === "knob") return;
    const fs = o.g.fs || 28,
      cam = film.cam.find(c => c.at === o.scene.place),
      px = !cam ? 99 : film.tall ? (fs * o.k * 690) / Math.max(cam.box.w, cam.box.h * (9 / 16)) : (fs * o.k * 1230) / Math.max(cam.box.w, cam.box.h * (16 / 9));
    if (px < 13.5) say("warn", `画面上最小的字只有 ${px.toFixed(0)} 号，看不清：里面少放几样，或者让它自己占一张图`);
    if (!o.part.quiet && o.part.hears && ![...(o.lamps || new Map()).keys()].some(Boolean) && !(film.src.scenes || []).some(sc => Object.values(sc.knobs || {}).some(k => JSON.stringify(k.drives || "").includes(o.id.split("@")[0])))) {
      const L = o.part.hears(o.spec).map(x => x[0]);
      if (L.length > 1) say("warn", `画了没讲：台词里一次都没点到里面的东西（${L.slice(0, 4).join("、")}${L.length > 4 ? "……" : ""}）`);
    }
  };

  /* ═════ 二、旋钮 ═════
   * 写在一幕里，跟它带的图写在同一幕：
   *   "knobs": { "相关程度": { "from": -1, "to": 1, "at": 0, "step": 0.1, "unit": "", "drives": { "散点.r": "x", "箭头.turn": "acos(x)*180/pi" } } }
   *   "knobs": { "看法": { "pick": ["原来以为", "其实是"], "drives": { "内存.step": [0, 3] } } }
   * drives 写成 ["散点.r", "箭头.r"] 就是原样传过去；写成 [小, 大] 就按比例。动作：相关程度 0.8 · 看法 其实是 */
  LE.withKnobs = function (sc, bad) {
    sc = seated(sc);
    const K = Object.entries(sc.knobs || {});
    if (!K.length) return sc;
    const specs = {};
    for (const [k, v] of K) {
      if (/[\s.]/.test(k)) bad("error", `旋钮的名字“${k}”里不能有空格和点`);
      specs[k] = Object.assign({}, v, { is: "knob" });
    }
    if (K.length > 3) bad("warn", `一张图上有 ${K.length} 个旋钮，看的人不知道先拧哪个：最多留三个`);
    if (sc.sketch) {
      const rows = Array.isArray(sc.sketch.rows) ? sc.sketch.rows : sc.sketch.rows ? String(sc.sketch.rows).split("\n") : null,
        put = rows && !K.some(([k]) => rows.some(r => (Array.isArray(r) ? r : String(r).split(/\s+/)).includes(k)));
      return Object.assign({}, sc, {
        sketch: Object.assign({}, sc.sketch, { nodes: Object.assign({}, sc.sketch.nodes, specs) }, rows ? { rows: put ? rows.concat(K.map(([k]) => k).join(" ")) : rows } : null),
      });
    }
    const has = Object.values(sc.stage || {}).length;
    if (!has) {
      bad("error", "knobs 要和它带的那张图写在同一幕里：这一幕没有 stage，也没有 sketch");
      return sc;
    }
    K.forEach(([k], i) => (specs[k].at = specs[k].at2 || [((i + 0.5) / K.length) * 100, 97]));
    for (const [k, v] of K) specs[k].v0 = v.at;
    return Object.assign({}, sc, { stage: Object.assign({}, sc.stage, specs) });
  };
  const start = s => {
    const v = s.v0 !== undefined ? s.v0 : Array.isArray(s.at) ? undefined : s.at;
    if (s.pick) return Math.max(0, typeof v === "string" ? s.pick.indexOf(v) : v || 0);
    return v != null && isFinite(v) ? +v : s.from != null ? +s.from : 0;
  };
  const KW = 560;
  part("knob", {
    glow: true,
    quiet: true,
    inline: {},
    z: 5,
    grow: 0.7,
    make(s, id) {
      const name = s.t || String(id).split("@")[0],
        fs = 30,
        nw = LE.measure(name, fs) + (s.pick ? 26 : 58); // 圆钮在最左边时，别贴着名字
      const end = v => LE.measure(this.text({ spec: s, g: { a: +s.from || 0, b: s.to != null ? +s.to : 1 } }, v), 32);
      let pills = null,
        kw = KW,
        x = nw;
      if (s.pick) {
        pills = s.pick.map(p => {
          const w = LE.measure(p, fs) + 44,
            q = { t: p, x: x + w / 2, w };
          x += w + 10;
          return q;
        });
      } else {
        const tail = 34 + Math.max(70, end(+s.from || 0), end(s.to != null ? +s.to : 1));
        if (s._tall) kw = clamp(860 - nw - tail, 300, KW); // 竖屏：名字长的，滑槽短一点，别戳出卡片
        x = nw + kw + tail;
      }
      return { w: x, h: 84, fs, name, nw, kw, pills, tail: x - nw - kw, a: s.from != null ? +s.from : 0, b: s.to != null ? +s.to : 1, props: { v: start(s) } };
    },
    text(o, v) {
      if (o.spec.unit === "%" && Math.max(Math.abs(o.g.a), Math.abs(o.g.b)) <= 1) return kit.num(v * 100, 1) + "%"; // 0.08 写成 8%
      if (o.spec.unit === "%" && !o.spec.step) return kit.num(v, 1) + "%";
      const st = o.spec.step || (o.g.b - o.g.a) / 100,
        d = Math.min(3, o.spec.step ? (String(+st).split(".")[1] || "").length : Math.max(0, -Math.floor(Math.log10(st) + 1e-9))); // 一格 0.25 的，要写到两位小数
      return (o.spec.step ? Math.round(v / st) * st : v).toFixed(d).replace(/^-(0(\.0+)?)$/, "$1") + (o.spec.unit || "");
    },
    span: o => ({ x: 0, y: 0, w: o.g.w, h: o.g.h }),
    /* 手指落在哪，旋钮转到几。free：已经抓住了，滑出去也跟着 */
    grab(o, x, y, free) {
      const g = o.g,
        l = x + g.w / 2;
      if (!free && (Math.abs(y) > g.h / 2 + 10 || l < g.nw - 30 || l > g.w + 10)) return null;
      if (g.pills) {
        const i = g.pills.findIndex(p => Math.abs(l - p.x) < p.w / 2 + 6);
        return i < 0 ? null : i;
      }
      const v = lerp(g.a, g.b, clamp((l - g.nw) / g.kw)),
        s = o.spec.step;
      return s ? clamp(Math.round(v / s) * s, Math.min(g.a, g.b), Math.max(g.a, g.b)) : v;
    },
    draw(q, o, t, a) {
      const g = o.g,
        v = V(o, "v", t),
        h = LE.hot(o, t, ""),
        x0 = -g.w / 2,
        p = ease.io(a);
      q.solid(Pen.rect(0, 0, g.w + 30, g.h, 42), { fill: "card", p, w: 4, seed: 5, shade: 6 });
      if (h.u > 0) q.line(Pen.rect(0, 0, g.w + 30, g.h, 42), { c: h.c, w: 6, close: true, seed: 5, a: h.u });
      q.text(g.name, x0 + 6, 0, { s: g.fs, al: "left", p: clamp(a * 2 - 0.8) });
      if (g.pills) {
        g.pills.forEach((k, i) => {
          const on = clamp(1 - Math.abs(v - i)),
            pts = Pen.rect(x0 + k.x, 0, k.w, 54, 27);
          if (on > 0) q.fill(pts, { c: q.col("key", "soft"), a: on * p });
          q.line(pts, { c: on > 0.5 ? "key" : "mute", w: on > 0.5 ? 4.5 : 3, close: true, p, seed: i + 3 });
          q.text(k.t, x0 + k.x, 0, { s: g.fs, c: on > 0.5 ? "key" : "ink", p: clamp(a * 2 - 1) });
        });
        return;
      }
      const X = u => x0 + g.nw + g.kw * u,
        u = clamp((v - g.a) / (g.b - g.a || 1)),
        z = g.a < 0 && g.b > 0 ? clamp(-g.a / (g.b - g.a)) : 0;
      q.line([[X(0), 0], [X(0.5), 0], [X(1), 0]], { c: "mute", w: 5, p, rough: 0.6 });
      if (z) q.line([[X(z), -13], [X(z), 13]], { c: "mute", w: 4, p, rough: 0.4 });
      if (Math.abs(u - z) > 0.004) q.line([[X(z), 0], [X((z + u) / 2), 0], [X(u), 0]], { c: "key", w: 9, a: p, rough: 0.6 });
      q.solid(Pen.oval(X(u), 0, 21), { fill: "key", p: clamp(a * 2 - 1), shade: 4 });
      q.text(this.text(o, v), X(1) + 34 + (g.tail - 34) / 2, 0, { s: 32, wt: 800, c: "key", p: clamp(a * 2 - 1) });
    },
    tell: (o, t) => `旋钮“${o.g.name}”在 ${o.g.pills ? o.g.pills[Math.round(V(o, "v", t))].t : o.part.text(o, V(o, "v", t))}`,
    check(o, say, film) {
      const s = o.spec,
        fed = (film.feeds || []).some(x => x.from === o); // 有 feeds 在用它的数，也算带动了
      if (!fed && (!s.drives || !Object.keys(s.drives).length)) say("error", `旋钮什么都没带动：写上 "drives": { "图的名字.旋钮": "x" }，或者在 feeds 的算式里用“${o.g.name}”`);
      if (s.pick && (!Array.isArray(s.pick) || s.pick.length < 2)) say("error", 'pick 要写两个以上的选项，像 ["原来以为", "其实是"]');
      if (!s.pick && !(o.g.b > o.g.a || o.g.b < o.g.a)) say("error", "from 和 to 要写成两个不一样的数");
      if (s.pick && s.pick.length > 4) say("warn", "选项超过四个，挤不下也记不住");
    },
  });

  /* 把 drives 里的每一行，接到真的旋钮上 */
  LE.wireKnobs = function (film, note) {
    for (const o of film.order) {
      if (o.is !== "knob") continue;
      const at = `第 ${o.scene.i + 1} 幕`,
        g = o.g,
        D = o.spec.drives || {};
      o.drives = [];
      for (const [ref, how] of Array.isArray(D) ? D.map(r => [r, "x"]) : Object.entries(D)) {
        const names = o.scene.names,
          i = ref.indexOf("."),
          head = i < 0 ? ref : ref.slice(0, i),
          q = film.objs.get(names.get(head) || head);
        if (!q || i < 0) {
          note("error", at, `旋钮 ${g.name} 要带动 ${ref}，${q ? "可没写是它的哪个旋钮，写成 " + head + ".旋钮" : "可图上没有 " + head}`);
          continue;
        }
        let prop = ref.slice(i + 1);
        if (!q.tr[prop] && q.g.alias && q.g.alias[prop]) prop = q.g.alias[prop];
        if (!q.tr[prop] && q.part.sink) q.part.sink(q, prop);
        if (!q.tr[prop]) {
          note("error", at, `旋钮 ${g.name} 要带动 ${ref}，可 ${head}（${q.is}）没有这个旋钮；它有：${Object.keys(q.tr).filter(x => !["appear", "scale", "tint"].includes(x)).slice(0, 24).join(" ")}`);
          continue;
        }
        let f;
        if (Array.isArray(how)) {
          if (g.pills && how.length !== g.pills.length) note("error", at, `旋钮 ${g.name} 有 ${g.pills.length} 个选项，${ref} 却写了 ${how.length} 个值`);
          f = v => {
            const u = g.pills ? clamp(v, 0, how.length - 1) : clamp((v - g.a) / (g.b - g.a || 1)) * (how.length - 1),
              k = Math.min(how.length - 1, Math.floor(u)),
              [a, b] = [how[k], how[Math.min(how.length - 1, k + 1)]];
            return typeof a === "number" && typeof b === "number" ? lerp(a, b, u - k) : u - k < 0.5 ? a : b;
          };
        } else
          try {
            const e = LE.parseExpr(how);
            f = v => e({ x: v });
          } catch (err) {
            note("error", at, `旋钮 ${g.name}：${ref} 后面的算式“${how}”看不懂。用 x 代表旋钮的数，像 "x*2"`);
            continue;
          }
        const v0 = f(V(o, "v", -1));
        if (typeof v0 === "number" && !isFinite(v0)) {
          note("error", at, `旋钮 ${g.name}：${ref} 后面的算式“${how}”算不出数`);
          continue;
        }
        const tr = q.tr[prop];
        if (tr.fed) {
          note("error", at, `旋钮 ${g.name} 要带动 ${ref}，可它已经由 feeds 里的“${tr.fed}”算出来了：两样留一样`);
          continue;
        }
        if (typeof tr.k[0].to !== typeof v0) {
          note("error", at, `旋钮 ${g.name}：${ref} 要的是${typeof tr.k[0].to === "number" ? "数" : "字"}，给的不是`);
          continue;
        }
        tr.k[0].from = tr.k[0].to = v0;
        o.drives.push({ o: q, prop, f });
      }
    }
  };
  LE.turnKnob = function (film, o, a, note) {
    const g = o.g;
    let v = a.value;
    if (g.pills && typeof v === "string") {
      const i = g.pills.findIndex(p => p.t === v);
      if (i < 0) return note("error", `旋钮 ${g.name} 没有“${v}”这一项；它有：${g.pills.map(p => p.t).join("、")}`);
      v = i;
    }
    if (o.spec.unit === "%" && Math.max(Math.abs(g.a), Math.abs(g.b)) > 1 && /%/.test(a.src)) v *= 100; // 刻度写的是 4 到 12，动作写 8%
    if (typeof v !== "number") return note("error", `旋钮 ${g.name} 要一个数，写的是“${v}”`);
    const [lo, hi] = g.pills ? [0, g.pills.length - 1] : [Math.min(g.a, g.b), Math.max(g.a, g.b)];
    if (v < lo - 1e-9 || v > hi + 1e-9) note("warn", `旋钮 ${g.name} 只能从 ${lo} 拧到 ${hi}，写的是 ${v}`);
    v = clamp(v, lo, hi);
    const dur = a.dur || clamp(a.room, 0.7, 2.4);
    o.tr.v.put(a.t, dur, v, ease.io);
    for (const d of o.drives || []) d.o.tr[d.prop].follow(a.t, dur, t => d.f(o.tr.v.at(t)), d.f(v));
    Glow.on(film, o, "", a.t, a.beat);
  };
  /* ═════ 三、传数：一张图算出来的，直接给另一张用 ═════
   * 写在后一张图那一幕：
   *   "feeds": { "账.卖价": "需求.成交价", "收入.n": "用户.水位 * 5" }
   * 左边从头到尾等于右边，所以前面一动，后面当场跟着动，看的人自己拧也一样。右边能读：图.算出来的数、图.旋钮、共用旋钮的名字、写了 n 的东西 */
  class Fed extends Track {
    constructor(tr, fn, src) {
      super(tr.k[0].to);
      Object.assign(this, { fn, fed: src });
    }
    at(t) {
      const v = this.fn(t);
      return isFinite(v) ? v : 0;
    }
    mix(t) {
      const v = this.at(t);
      return { from: v, to: v, u: 1, a: -1e9 };
    }
  }
  LE.Fed = Fed;
  /* 线稿上的东西要接一个数，先给它留出写数的地方 */
  const seated = sc => {
    const want = Object.keys(sc.feeds || {}).filter(r => /\.n$/.test(r)).map(r => r.slice(0, -2));
    if (!want.length || !sc.sketch) return sc;
    const nodes = Object.assign({}, sc.sketch.nodes);
    for (const k of want) {
      const s = typeof nodes[k] === "string" ? { t: nodes[k] } : nodes[k] || {};
      if (!s.is) nodes[k] = Object.assign({ n: 0 }, s, { _fed: true });
    }
    return Object.assign({}, sc, { sketch: Object.assign({}, sc.sketch, { nodes }) });
  };
  const OPER = /[\s+\-*/^(),]/,
    hidden = new Set(["appear", "scale", "tint", "ink", "lit", "out", "gone", "hue", "badge"]);
  /* 一样东西此刻能读出哪些数 */
  LE.readable = (o, t = 0) => {
    let R = {};
    try {
      R = (o.part.reads && o.part.reads(o, t)) || {};
    } catch (e) {}
    return [...new Set(Object.keys(R).concat(Object.keys(o.tr).filter(k => !hidden.has(k) && !/\.on$/.test(k) && typeof o.tr[k].k[0].to === "number")))];
  };
  const reader = (o, key) => {
    if (o.is === "knob") return t => V(o, "v", t);
    if (!key) return o.tr.n && !o.part.glow ? t => V(o, "n", t) : null;
    const k = (o.g.alias && !o.tr[key] && o.g.alias[key]) || key;
    if (o.tr[k] && typeof o.tr[k].k[0].to === "number") return t => V(o, k, t);
    return o.part.reads ? t => o.part.reads(o, t)[key] : null;
  };
  LE.wireFeeds = function (film, note) {
    const E = (film.feeds = []),
      late = []; // 名字对不对，要等前面的图都算完了才查得出来
    for (const S of film.scenes)
      for (const [ref, src] of Object.entries(S.src.feeds || {})) {
        const at = `第 ${S.i + 1} 幕`,
          say = m => note("error", at, `feeds 里的 ${ref}：${m}`),
          i = ref.indexOf("."),
          head = i < 0 ? ref : ref.slice(0, i),
          q = film.objs.get(S.names.get(head) || head);
        if (!q || i < 0) {
          say(q ? `没写给它的哪个旋钮，写成 ${head}.旋钮` : `图上没有 ${head}`);
          continue;
        }
        let prop = ref.slice(i + 1);
        if (!q.tr[prop] && q.g.alias && q.g.alias[prop]) prop = q.g.alias[prop];
        if (!q.tr[prop] && q.part.sink) q.part.sink(q, prop);
        if (!q.tr[prop] || typeof q.tr[prop].k[0].to !== "number") {
          say(`${head}（${q.is}）没有这个能接数的旋钮；它有：${LE.readable(q).join(" ")}`);
          continue;
        }
        /* 把右边的名字一个个换成代号，剩下的就是普通算式 */
        const names = [...S.names.keys()].filter(n => film.objs.has(S.names.get(n))).sort((a, b) => b.length - a.length),
          from = [],
          s = String(src);
        let out = "",
          wrong = "";
        for (let j = 0; j < s.length; ) {
          const free = !j || OPER.test(s[j - 1]),
            n = free && names.find(n => s.startsWith(n, j) && (j + n.length === s.length || OPER.test(s[j + n.length]) || s[j + n.length] === "."));
          if (!n) {
            out += s[j++];
            continue;
          }
          j += n.length;
          let key = "";
          if (s[j] === ".") for (j++; j < s.length && !OPER.test(s[j]); ) key += s[j++];
          const o = film.objs.get(S.names.get(n)),
            get = reader(o, key);
          if (!get) wrong = `${n} 没有单独的一个数，写成 ${n}.名字；它有：${LE.readable(o).join(" ")}`;
          else from.push({ o, get, key, n });
          out += `v${from.length - 1}_`;
        }
        let f = null;
        if (!wrong && !from.length) wrong = `“${src}”里没有哪张图的名字。写成 图.算出来的数，像 "用户.水位 * 5"`;
        if (!wrong)
          try {
            const e = LE.parseExpr(out);
            f = t => e(Object.fromEntries(from.map((x, i) => [`v${i}_`, x.get(t)])));
            if (/[^\x00-\x7f]/.test(out)) throw 0;
          } catch (err) {
            wrong = `“${src}”看不懂。名字要和图上的一模一样，只能用 + - * / ^ ( ) 和 sqrt、min、max 这些`;
          }
        if (wrong) {
          say(wrong);
          continue;
        }
        const reach = (a, b, seen = new Set()) => a === b || (!seen.has(a) && !!seen.add(a) && E.some(x => x.from === a && reach(x.to, b, seen)));
        if (from.some(x => reach(q, x.o))) {
          say("绕成圈了：它的数最后又传回给自己，谁也算不出来");
          continue;
        }
        for (const x of from) {
          E.push({ from: x.o, to: q, prop });
          late.push({ x, say });
        }
        q.tr[prop] = new Fed(q.tr[prop], f, s);
      }
    film.lateFeeds = late;
  };
  /* 前面的图算完，后面的才能算。给了 set，就只重算它们和它们下游的 */
  LE.prepare = function (film, set) {
    const E = film.feeds || [],
      need = new Set(set || film.order);
    for (let go = true; go; ) {
      go = false;
      for (const x of E) if (need.has(x.from) && !need.has(x.to)) go = !!need.add(x.to);
    }
    const done = new Set(),
      run = o => {
        if (done.has(o)) return;
        done.add(o);
        for (const x of E) if (x.to === o && need.has(x.from)) run(x.from);
        if (o.part.prepare) o.sim = o.part.prepare(o, film);
      };
    for (const o of film.order) if (need.has(o)) run(o);
  };
  LE.checkFeeds = function (film) {
    for (const { x, say } of film.lateFeeds || []) {
      const v = x.get(x.o.scene.t1);
      if (typeof v !== "number") say(`${x.n} 算不出“${x.key}”；它有：${LE.readable(x.o, x.o.scene.t1).join(" ")}`);
    }
  };
  /* 前面那张动了，接着它的数也变了，一起亮 */
  LE.lightFed = function (film, o, a) {
    for (const x of film.feeds || []) {
      if (x.from !== o || x.to.scene.place !== o.scene.place) continue;
      if (x.to.sk && x.to.tr.appear.k[x.to.tr.appear.k.length - 1].to <= 0) continue; // 还没出场的，数先在后台变着
      if (x.to.sk && x.to.tr.lit) LE.sketch.light(x.to, a.t + 0.15, a.beat);
      else if (x.to.part.glow) LE.glow.set(film, x.to, x.prop, Object.assign({}, a, { t: a.t + 0.15 }));
    }
  };

  /* 看的人自己拧：每条轨道该停在多少 */
  LE.twist = (o, v) => [[o, "v", v], ...(o.drives || []).map(d => [d.o, d.prop, d.f(v)])];

  /* ═════ 四、画图的零件 ═════ */
  const kit = (LE.kit = {});
  /* 好看的数：最多两位小数，去掉多余的零 */
  kit.num = (v, d = 2) => {
    if (!isFinite(v)) return "—";
    const a = Math.abs(v),
      s = v.toFixed(a >= 100 ? 0 : a >= 10 ? Math.min(d, 1) : d);
    return s.includes(".") ? s.replace(/\.?0+$/, "").replace(/^-0$/, "0") : s.replace(/^-0$/, "0");
  };
  kit.pct = v => (v >= 0.0995 || v === 0 ? Math.round(v * 100) : +(v * 100).toFixed(v >= 0.01 ? 1 : 2)) + "%";
  kit.ticks = (a, b, n = 5) => {
    const raw = (b - a) / n,
      m = Math.pow(10, Math.floor(Math.log10(Math.abs(raw) || 1))),
      s = [1, 2, 2.5, 5, 10].map(x => x * m).find(x => x >= raw - 1e-12) || raw,
      out = [];
    for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-6; v += s) out.push(Math.abs(v) < s * 1e-9 ? 0 : v);
    return out;
  };
  /* 刻度上的数要几位小数，看刻度本身：0.025 不能写成 0.03 */
  kit.digits = L => {
    const near = Math.abs((L[1] || 1) - (L[0] || 0)) * 1e-3;
    let d = 0;
    while (d < 6 && L.some(v => Math.abs(+v.toFixed(d) - v) > near)) d++;
    return d;
  };
  /* 标题写在最上面；整样东西被点亮时，标题底下垫一道荧光笔 */
  kit.title = (q, o, x, y, t, a, { s = 34, al = "center" } = {}) => {
    const T = o.tr.t ? o.tr.t.at(t) : o.spec.t;
    if (!T) return;
    const h = LE.hot(o, t, ""),
      w = LE.measure(T, s);
    if (h.u > 0) q.fill(Pen.rect(al === "left" ? x + w / 2 : x, y + 3, w + 24, s * 1.36, 10), { c: q.col(h.c, "soft"), a: h.u });
    q.text(T, x, y, { s, al, wt: 800, p: clamp(a * 2 - 0.4), halo: 6 });
  };
  /* 荧光笔垫底：点亮一行、一格、一个名字 */
  kit.swash = (q, x, y, w, h, hot, r = 10) => hot.u > 0 && q.fill(Pen.rect(x, y, w, h, r), { c: q.col(hot.c, "soft"), a: hot.u });
  /* 一对坐标轴。B = { x0, x1, y0, y1 } 是画图区在本地坐标里的四边（y0 是底边）。x、y = [名字, 从, 到, 单位]；y 可以不给 */
  kit.axes = (q, B, x, y, a, { ticks = 5, s = 24, grid = false, name = 28 } = {}) => {
    const p = ease.io(clamp(a * 1.4)),
      f = clamp(a * 2 - 0.9),
      X = v => lerp(B.x0, B.x1, (v - x[1]) / (x[2] - x[1])),
      Y = v => lerp(B.y0, B.y1, (v - y[1]) / (y[2] - y[1]));
    if (x) {
      const L = ticks ? kit.ticks(x[1], x[2], ticks) : [],
        d = kit.digits(L);
      for (const v of L) {
        if (grid) q.line([[X(v), B.y0], [X(v), B.y1]], { c: "lead", w: 1.6, a: 0.5 * p, rough: 0 });
        q.line([[X(v), B.y0], [X(v), B.y0 + 9]], { w: 3, a: p, rough: 0 });
        q.text(v.toFixed(d), X(v), B.y0 + 28, { s, wt: 600, c: "mute", a: f });
      }
      q.arrow([[B.x0 - 4, B.y0], [(B.x0 + B.x1) / 2, B.y0], [B.x1 + 24, B.y0]], { p, w: 4.5, rough: 0.6, hs: 17 });
      if (x[0]) q.text(x[0] + (x[3] ? `（${x[3]}）` : ""), (B.x0 + B.x1) / 2, B.y0 + (ticks ? 66 : 36), { s: name, wt: 700, p: f });
    }
    if (y) {
      const L = ticks ? kit.ticks(y[1], y[2], ticks) : [],
        d = kit.digits(L);
      for (const v of L) {
        if (grid) q.line([[B.x0, Y(v)], [B.x1, Y(v)]], { c: "lead", w: 1.6, a: 0.5 * p, rough: 0 });
        q.line([[B.x0 - 9, Y(v)], [B.x0, Y(v)]], { w: 3, a: p, rough: 0 });
        q.text(v.toFixed(d), B.x0 - 16, Y(v), { s, wt: 600, c: "mute", al: "right", a: f });
      }
      q.arrow([[B.x0, B.y0 + 4], [B.x0, (B.y0 + B.y1) / 2], [B.x0, B.y1 - 24]], { p, w: 4.5, rough: 0.6, hs: 17 });
      if (y[0]) q.text(y[0] + (y[3] ? `（${y[3]}）` : ""), B.x0 - 6, B.y1 - 44, { s: name, wt: 700, al: "left", p: f });
    }
    return { X, Y };
  };
  /* 一根轴写得对不对：["名字", 从, 到, "单位"] */
  kit.axisOk = (v, say, which) => {
    if (!Array.isArray(v) || !v[0] || typeof v[0] !== "string") return say("error", `${which} 没写它量的是什么：写成 ["名字", 从, 到, "单位"]`), false;
    if (!(+v[2] > +v[1])) return say("error", `${which} 的范围不对：写成 ["${v[0]}", 从, 到]，到要比从大`), false;
    return true;
  };
  LE.pretty = kit.num;
})(typeof globalThis !== "undefined" ? globalThis : this);
