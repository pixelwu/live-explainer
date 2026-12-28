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
