/* Live Explainer v2 · 5/8 体检
 * 编译完顺手查一遍。写剧本的 AI 看不到画面，所以这里替它看：整张结构在不在，关系看不看得懂，停得够不够久。
 * 画面停着不算毛病：关系没变，就该停着让人看。乱动才是。
 *
 * 两种记号分得很死：✗（error）是跑不动、缺了结构、写了也不会出现，必须改；
 * ·（warn、info）是字数、节奏、摆得挤不挤、还能讲得更好的提醒，不改也能放。拿不准该算哪种，就算 · */
(function (G) {
  "use strict";
  const LE = G.LE;
  const PLAIN = new Set(["text", "thing", "link", "node", "wire", "frame", "token"]),
    ALIKE = new Set(["flow", "tank", "scale", "lanes", "dots"]), // 拿一种东西代表另一种东西的，要说清谁代表谁
    LONE = new Set(["flow", "tank", "scale"]); // 只演得了一处，单独摆着就看不见全局
  const MOVES = new Set(["run", "open", "shut", "cut", "up", "down", "write", "set", "show", "morph"]); // 画面上真有东西变了的动作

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
    ending(film, note);
  };

  /* 收口四栏。栏名换个说法也认；真没有的不用硬凑，所以只提一句 */
  const FOUR = [
    [/道理|原理|规律/, "道理", "换个领域还成立的那一句"],
    [/词|术语/, "要记住的词", "光靠推理补不出来的行话，各带半句：漏了会错在哪"],
    [/前提|盲区|假设|条件/, "成立前提与盲区", "哪一条松了，这个结论就不灵"],
    [/例/, "看完就放下的例子", "只是借来讲明白的，别让他当成要背的"],
  ];
  function ending(film, note) {
    const R = film.src.recap;
    if (!R) return film.beats.length > 6 && note("warn", "收口", `没写 recap：最后用${FOUR.map(f => `“${f[1]}”`).join("")}四栏收一下，他才知道该记什么`);
    if (typeof R !== "object" || Array.isArray(R)) return;
    const has = Object.keys(R).filter(k => (Array.isArray(R[k]) ? R[k].length : String(R[k] || "").trim())),
      miss = FOUR.filter(f => !has.some(k => f[0].test(k)));
    if (miss.length) note("warn", "收口", `recap 里没有${miss.map(f => `“${f[1]}”（${f[2]}）`).join("、")}。真没有就不用管`);
  }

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
        const plain = N.filter(n => n.is === "node");
        if (plain.length > 2 && !W.length && !sk.F.length) note("error", at, `${plain.length} 样东西之间一条线都没有：它们是什么关系？写进 lines`);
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
        const stuck = W.filter(w => w.spec.halt && w.tr.pass.k.length < 2);
        if (stuck.length) note("info", at, `${stuck.map(w => w.id).join("、")} 被“${sk.F.find(f => f.id === s.names.get(stuck[0].spec.halt)).spec.t}”的墙挡住了，没开门。本来就该挡住的不用管；要能过去，写进 doors，或者讲到时用 open`);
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
      if (o.part.check) o.part.check(o, (lv, m) => note(lv, at, `${o.id}：${m}`), film);
      if (o.part.glow) LE.glow.check(o, (lv, m) => note(lv, at, `${o.id}：${m}`), film);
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
      if (b && !drawn && !s.beats.some(x => x.i <= b.i && turned(x))) note("warn", b.where, `“${w}”只是报了名字，这一幕到这儿图上什么都没变过：先让图动一下（改个数、走一趟、拿掉一处），再说这个词；或者在说它的字上挂 "note 图上那样东西 ${w}"`);
    }
    /* 图下面那几个共用旋钮（knobs），拧来拧去才看得出关系。图里自己的数只改一次很平常，不提 */
    const knobs = film.order.filter(o => o.is === "knob").map(o => ({ o, n: new Set(bs.flatMap(b => b.acts.filter(a => a.verb === "set" && film.objs.get(a.id) === o).map(a => String(a.value)))).size }));
    if (knobs.length && knobs.every(k => k.n < 2) && !bs.some(b => b.src.try)) {
      const { o, n } = knobs[0];
      note("warn", `第 ${o.scene.i + 1} 幕`, `knobs 里的“${o.g.name}”${n ? "只拧过一次" : "一次都没拧过"}：再拧到另一头给他看，或者让他自己拧（"try": "${o.g.name} 拖到最右边看看"）`);
    }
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
