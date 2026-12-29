/* node test.cjs：拼 engine/*.js，编译剧本，断言。每条都写明拿什么对的 */
const fs = require("fs"), path = require("path"), assert = require("assert");
const R = require("path").join(__dirname, "../..", "engine");
/* 假画布：不画，只盯着有没有 NaN 混进来。Node 里没有 document，正好验“只有 draw 时才碰画布” */
let odd = null;
const seen = (n, a) => a.forEach(x => typeof x === "number" && !isFinite(x) && !odd && (odd = n + "(" + a.map(String).join(",") + ")"));
const ctx = () => new Proxy({ globalAlpha: 1 }, {
  get: (o, k) => k in o ? o[k] : k === "measureText" ? s => ({ width: String(s).length * 20 }) : k === "getImageData" ? () => ({ data: [120, 90, 60, 255] }) : k === "createImageData" ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient$/.test(String(k)) ? (...a) => (seen(k, a), { addColorStop() {} }) : (...a) => seen(String(k), a),
  set: (o, k, v) => ((typeof v === "number" && !isFinite(v) && !odd && (odd = k + "=" + v)), (o[k] = v), true),
});
/* 只拼底座和自己这一个：别人的文件可能正写到一半 */
const code = fs.readdirSync(R).filter(f => /^(0\d|14).*\.js$/.test(f)).sort().map(f => fs.readFileSync(path.join(R, f), "utf8")).join("\n");
const tmp = path.join(fs.mkdtempSync(path.join(require("os").tmpdir(), "le-n-")), "e.cjs");
fs.writeFileSync(tmp, code + "\nmodule.exports = globalThis.LE;");
const LE = require(tmp);
fs.unlinkSync(tmp);
const one = (spec, on, extra = {}) => LE.compile({ title: "试", scenes: [Object.assign({ title: "一", asks: "？", stage: { 图: spec }, beats: [{ say: "这里先看一眼，然后开始动，动完了就停下来。", on: on ? { 开始动: on } : {} }] }, extra)] });
const errs = f => f.issues.filter(i => i.lv === "error").map(i => i.msg), warns = f => f.issues.filter(i => i.lv === "warn").map(i => i.msg);
const obj = (f, n = "图") => f.objs.get(n), end = f => f.total;
const need = (f, re) => assert(errs(f).some(m => re.test(m)), "该报没报 " + re + "，只有：" + errs(f).join(" / "));
const hint = (f, re) => assert(warns(f).some(m => re.test(m)), "该提醒没提醒 " + re + "，只有：" + warns(f).join(" / "));
const sweep = f => {
  global.document = { createElement: () => ({ getContext: () => ctx() }) };
  const q = new LE.Pen(ctx(), LE.themes.paper);
  odd = null;
  for (let t = 0; t < f.total; t += 0.09) for (const o of f.order) if (LE.parts[o.is].glow) {
    const a = o.tr.appear.at(t);
    if (a > 0) o.part.draw(q, o, t, a, { lit: () => 1, z: 1 });
    if (odd) throw new Error(`第 ${t.toFixed(2)} 秒 ${o.id}：${odd}`);
    const s = o.part.tell && o.part.tell(o, t);
    assert(!s || !/NaN|undefined/.test(s), s);
  }
  delete global.document;
};
let n = 0, bad = 0;
const test = (name, fn) => { n++; try { fn(); console.log("✓ " + name); } catch (e) { bad++; console.log("✗ " + name + "\n    " + (e.stack || e).split("\n").slice(0, 3).join("\n    ")); } };

/* ── nest ── */
const tea = { is: "nest", unit: "元", layers: [{ t: "赚的", n: 3 }, { t: "平台抽成", n: 4 }, { t: "房租", n: 5 }, { t: "杯子", n: 1 }], core: { t: "茶和奶", n: 5 } };
test("成本洋葱：累计手算 5、6、11、15、18", () => {
  const f = one(tea), o = obj(f), B = o.part.lay(o, end(f));
  assert.deepStrictEqual(B.map(b => b.cum), [18, 15, 11, 6, 5]);
  const w = B.map(b => b.x1 - b.x0); // 画出来的宽，也得是这个比例
  assert(Math.abs(w[0] / w[4] - 18 / 5) < 1e-9);
});
test("拿掉平台抽成：18 - 4 = 14；房租改成 8：再 +3 = 17", () => {
  const f = one(tea, ["图.平台抽成.on 0", "图.房租 8"]), o = obj(f);
  assert.strictEqual(o.part.lay(o, end(f))[0].cum, 17);
  assert.deepStrictEqual(errs(f), []);
});
const css = { is: "nest", unit: "px", layers: [{ t: "margin", n: 10 }, { t: "border", n: 5 }, { t: "padding", n: [10, 20, 10, 20] }], core: { t: "内容", n: [200, 100] } };
test("盒模型：宽 200+40+10+20=270，高 100+20+10+20=150；padding 全改 40 → 310、210", () => {
  let f = one(css), o = obj(f), b = o.part.lay(o, end(f))[0];
  assert.deepStrictEqual([b.vw, b.vh], [270, 150]);
  f = one(css, "图.padding 40"); o = obj(f); b = o.part.lay(o, end(f))[0];
  assert.deepStrictEqual([b.vw, b.vh], [310, 210]);
});
const scope = { is: "nest", layers: [{ t: "内建", has: ["print"] }, { t: "全局", has: ["x = 1", "y = 7"] }, { t: "外层函数", has: ["x = 3"] }, { t: "内层函数", has: ["z = 5"] }], core: "print(x)", find: "x" };
test("往外找：跟一个从里往外的笨循环对，x、y、print、w 四样，还有去掉外层函数以后", () => {
  for (const cut of [false, true]) for (const want of ["x", "y", "print", "z", "w"]) {
    const f = one(Object.assign({}, scope, { find: want }), ["图.seek 1"].concat(cut ? "图.外层函数.on 0" : [])), o = obj(f), t = end(f), W = o.part.walk(o, t, o.part.lay(o, t));
    let ans = null;
    for (const l of scope.layers.slice().reverse()) if (!(cut && l.t === "外层函数") && !ans && l.has.some(h => h.split(" = ")[0] === want)) ans = l.t;
    assert.strictEqual(W.at < 0 ? null : W.S[W.at].l.t, ans, want);
    assert(W.done);
  }
});
test("往外找：光标一层层走，seek 从 0 到 1 每一步都往外，不回头", () => {
  const f = one(scope, "图.seek 1 in 3"), o = obj(f), k = o.tr.seek.k[1];
  let y = 1e9;
  for (let t = k.a; t <= k.b; t += 0.05) { const p = o.part.walk(o, t, o.part.lay(o, t)).p; assert(p[1] <= y + 1e-6); y = p[1]; }
});
test("剥开：里面的始终装在外面里，open 拧到 1.37 也一样", () => {
  for (const open of [0, 0.4, 1.37, 2.9, 4]) {
    const f = one(Object.assign({}, scope, { open })), o = obj(f), B = o.part.lay(o, end(f));
    for (let i = 1; i < B.length; i++) { const [a, b] = [B[i - 1], B[i]]; assert(b.w < a.w && b.h < a.h && b.y - b.h / 2 >= a.y - a.h / 2 && b.y + b.h / 2 <= a.y + a.h / 2 + 1e-6); }
    assert(B[B.length - 1].h > 60);
  }
});

/* ── tensor ── */
test("tensor：值和次序，拿五层 for 循环从头数一遍对", () => {
  const S = [2, 3, 2, 3, 4], f = one({ is: "tensor", shape: S, names: ["甲维", "乙维", "丙维", "丁维", "戊维"], index: [1, 2, 0, 1, 3] }), g = obj(f).g, P = LE.parts.tensor;
  let k = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) for (let d = 0; d < 3; d++) for (let e = 0; e < 4; e++) assert.strictEqual(P.val(g, e, d, c, b, a), String(k++));
  assert.strictEqual(g.N, 144);
  assert.deepStrictEqual(errs(f), []);
});
test("tensor：给了 data，取 [1][0][2] 就是原数据里那个", () => {
  const data = [[[1, 2, 3], [4, 5, 6]], [[7, 8, 9.5], [10, 11, 12]]], f = one({ is: "tensor", data, names: ["句", "词", "特征"], index: [1, 0, 2] }, "图.pick 3"), o = obj(f);
  assert.deepStrictEqual(o.g.S, [2, 2, 3]);
  assert.strictEqual(o.part.val(o.g, 2, 0, 1), "9.5");
  assert.deepStrictEqual(errs(f), []);
});
test("tensor：dims 0→5 每一小步都不出画框、不倒着缩回去", () => {
  const f = one({ is: "tensor", shape: [3, 4, 2, 3, 4], names: ["甲维", "乙维", "丙维", "丁维", "戊维"], dims: 0 }, "图.dims 5 in 5"), o = obj(f), g = o.g, k = o.tr.dims.k[1];
  let F = 0;
  for (let t = k.a; t <= k.b; t += 0.04) {
    const L = o.part.lay(o, t);
    for (const v of [L.x0, L.y0, L.w, L.h, L.cw]) assert(isFinite(v));
    assert(L.x0 > -g.w / 2 && L.x0 + L.w + (L.n(2) - 1) * L.ox < g.w / 2 + 1 && L.y0 + L.h < g.h / 2 + 1);
    assert(L.e.reduce((a, b) => a + b) >= F - 1e-9); F = L.e.reduce((a, b) => a + b);
  }
});

/* ── stack ── */
const pic = { is: "stack", layers: { 天空: { pic: "sky" }, 人物: { pic: "person", mask: "circle", erase: "circle" }, 字: { pic: "text:你好", alpha: 0.6 } } };
test("stack：换次序，跟“抽出来再插进去”的笨办法对", () => {
  for (const [who, to] of [["人物", 0], ["天空", 2], ["字", 0], ["人物", 2], ["天空", 0]]) {
    const f = one(pic, `图.${who}.z ${to}`), o = obj(f), R = o.part.ranks(o, end(f)), L = ["天空", "人物", "字"].filter(x => x !== who);
    L.splice(to, 0, who);
    assert.deepStrictEqual(["天空", "人物", "字"].map((x, i) => R[i].r).map(Math.round), ["天空", "人物", "字"].map(x => L.indexOf(x)));
  }
});
test("stack：蒙版拧回 0 就还原，橡皮擦拧回 0 也回不来", () => {
  const f = LE.compile({ title: "试", scenes: [{ title: "一", stage: { 图: pic }, beats: [{ say: "先擦掉一圈看看。", on: { 擦掉: ["图.人物.erase 1", "图.人物.mask 1"] } }, { say: "再拧回来看看。", on: { 拧回来: ["图.人物.erase 0", "图.人物.mask 0"] } }] }] }), o = obj(f), s = o.part.state(o, end(f))[1];
  assert.strictEqual(s.m, 0); assert.strictEqual(s.e, 1);
});

/* ── sets ── */
const P = LE.parts.sets, items7 = m => { const N = ["甲圈", "乙圈", "丙圈"]; return N; };
const build = (n, regions, per = 1) => { // regions：哪几块里有东西
  const N = ["甲圈", "乙圈", "丙圈"].slice(0, n), sets = Object.fromEntries(N.map(x => [x, []]));
  for (const m of regions) for (let k = 0; k < per; k++) N.forEach((x, i) => m & (1 << i) && sets[x].push("东" + m + "号" + k));
  return { is: "sets", sets };
};
test("sets：两圈 7 种、三圈 127 种情形，每样东西都落在自己该在的那块里", () => {
  let miss = 0, all = 0, t0 = Date.now();
  for (const n of [2, 3]) for (let bits = 1; bits < 1 << ((1 << n) - 1); bits++) {
    const regions = [...Array((1 << n) - 1).keys()].filter(i => bits & (1 << i)).map(i => i + 1), f = one(build(n, regions)), o = obj(f), S = o.sim.S0;
    assert.deepStrictEqual(errs(f), []);
    all++;
    if (S.miss >= 1) { miss++; continue; }
    S.who.forEach((m, k) => {
      const [x, y] = S.at[k], got = S.C.reduce((r, c, i) => r | (((x - c.x) / c.s) ** 2 + (y - c.y) ** 2 < c.r ** 2 ? 1 << i : 0), 0); // 直接拿椭圆方程验，不用引擎自己的函数
      assert.strictEqual(got, m, JSON.stringify(regions));
    });
    for (let i = 0; i < S.at.length; i++) for (let j = 0; j < i; j++) assert(Math.abs(S.at[i][0] - S.at[j][0]) > 60 || Math.abs(S.at[i][1] - S.at[j][1]) > 36);
  }
  console.log(`    ${all} 种里有 ${miss} 种放不下（会提醒），平均 ${((Date.now() - t0) / all).toFixed(0)} 毫秒`);
  assert(miss <= 6);
});
test("sets：包着的画在里面，不沾边的分开", () => {
  const C = (n, r) => obj(one(build(n, r, 2))).sim.S0.C, d = (a, b) => Math.hypot((a.x - b.x) / a.s, a.y - b.y);
  let [a, b] = C(2, [3, 2]); assert(d(a, b) + a.r <= b.r + 1e-6);
  [a, b] = C(2, [1, 2]); assert(d(a, b) >= a.r + b.r);
  [a, b] = C(2, [1, 2, 3]); assert(d(a, b) < a.r + b.r && d(a, b) > Math.abs(a.r - b.r));
  const [p, q, r] = C(3, [7, 6, 4]); assert(d(p, q) + p.r <= q.r + 1e-6 && d(q, r) + q.r <= r.r + 1e-6);
});
test("sets：pick 的算式，八块全试，跟 JS 自己算的对", () => {
  const N = ["会飞", "鸟", "夜里出来"], S = { 会飞: ["a1"], 鸟: ["a1"], 夜里出来: ["a1"] };
  const cases = { "会飞 & 鸟": (a, b) => a && b, "会飞-鸟": (a, b) => a && !b, "会飞 | 鸟 & 夜里出来": (a, b, c) => a || (b && c), "(会飞 或 鸟) 且 非 夜里出来": (a, b, c) => (a || b) && !c, "!会飞": a => !a, "！（会飞｜鸟）": (a, b) => !(a || b), "会飞 - 鸟 - 夜里出来": (a, b, c) => a && !b && !c };
  for (const [src, fn] of Object.entries(cases)) for (let m = 0; m < 8; m++) {
    const who = N.filter((_, i) => m & (1 << i)), sets = Object.fromEntries(N.map(x => [x, ["垫底的"].concat(who.includes(x) ? ["那只"] : [])])), f = one({ is: "sets", sets, out: m ? [] : ["那只"], pick: src }), o = obj(f), say = o.part.tell(o, end(f));
    assert.deepStrictEqual(errs(f), [], src);
    assert.strictEqual(say.split("涂上的是")[1].includes("那只"), !!fn(m & 1, m & 2, m & 4), src + " " + m);
  }
});
test("sets：东西换圈，圈跟着变；滑到一半不跳", () => {
  const f = one({ is: "sets", sets: { 会飞: ["麻雀", "企鹅"], 鸟类: ["麻雀", "企鹅"] } }, "图.企鹅 鸟类 in 1"), o = obj(f), e = o.sim.ev[0];
  assert.strictEqual(o.sim.ev.length, 1);
  let last = null;
  for (let t = e.a - 0.2; t < e.b + 0.2; t += 0.02) { const N = o.part.now(o, t); if (last) assert(Math.hypot(N.at[1][0] - last.at[1][0], N.at[1][1] - last.at[1][1]) < 40 && Math.abs(N.C[0].r - last.C[0].r) < 20); last = N; }
  assert.strictEqual(o.part.rule(o.g, e.S), "在“会飞”里，就一定在“鸟类”里；反过来不一定，企鹅就是反例");
});

test("sets：换涂色的一路上，画面写的“几个里有几个”每一帧都对（自己按当时站在哪重数）", () => {
  const f = LE.compile(JSON.parse(fs.readFileSync(path.join(__dirname, "e1.json"), "utf8"))), o = [...f.objs.values()].find(o => o.is === "sets"), said = [];
  global.document = { createElement: () => ({ getContext: () => ctx() }) };
  const q = new LE.Pen(ctx(), LE.themes.paper), raw = q.text.bind(q);
  let now = 0;
  q.text = (s, ...r) => { if (/个里有/.test(s)) said.push([now, String(s)]); return raw(s, ...r); };
  for (now = 0; now < f.total; now += 0.03) { const a = o.tr.appear.at(now); if (a > 0) o.part.draw(q, o, now, a, { lit: () => 0, z: 1 }); }
  delete global.document;
  const where = (x, t) => { const k = o.tr[x].k.filter(k => k.a <= t).pop(); return String(k.to || "会飞+鸟"); };
  const rule = { "会飞 且 鸟": v => /会飞/.test(v) && /鸟/.test(v), "会飞 去掉 鸟": v => /会飞/.test(v) && !/鸟/.test(v), "会飞 或 鸟": v => /会飞|鸟/.test(v) };
  const kinds = new Set();
  for (const [t, s] of said) { const [, k, all, n] = s.match(/^(.*)：(\d+) 个里有 (\d+) 个$/); kinds.add(k); assert.strictEqual(+n, o.g.items.filter(x => rule[k](where(x, t))).length, t.toFixed(2) + " " + s); assert.strictEqual(+all, 4); }
  assert.strictEqual(kinds.size, 3);
});

/* ── 该报的要报，部位名写错要报 ── */
test("写错名字会报错，写对的不报", () => {
  need(one(tea, "图.房祖 8"), /没有 房祖/);
  need(one(tea, "mark 图.房祖"), /没有叫 房祖 的部位/);
  need(one(pic, "图.人勿.alpha 0.2"), /没有 人勿/);
  need(one({ is: "sets", sets: { 会飞: ["麻雀"], 鸟类: ["麻雀"] } }, "图.麻雀 会非"), /没有这个圈/);
  need(one({ is: "sets", sets: { 会飞: ["麻雀"], 鸟类: ["麻雀"] } }, "图.pick 会非&鸟类"), /不是圈的名字/);
  need(one({ is: "tensor", shape: [2, 3], names: ["第几行", "第几列"] }, "light 图.第几个"), /没有叫 第几个 的部位/);
  for (const [s, on] of [[tea, "mark 图.房租"], [scope, "light 图.全局"], [pic, "mark 图.结果"], [pic, "light 图.人物.mask"], [{ is: "sets", sets: { 会飞: ["麻雀"], 鸟类: ["麻雀"] } }, "light 图.会飞&鸟类"], [{ is: "tensor", shape: [2, 3], names: ["第几行", "第几列"] }, "mark 图.第几列"]]) assert.deepStrictEqual(errs(one(s, on)), [], on);
});
test("数据写坏了：不抛错，体检说得出怎么改", () => {
  for (const [s, re, on] of [
    [{ is: "nest" }, /没写有哪几层/], [{ is: "nest", layers: ["外 面", "里面"] }, /别带空格/], [{ is: "nest", layers: [{ t: "甲层", n: 3 }, "乙层"], core: { t: "芯子", n: 2 } }, /乙层”没写 n/],
    [{ is: "nest", layers: [{ t: "甲层", n: -3 }], core: { t: "芯子", n: 2 } }, /不小于 0/], [{ is: "nest", layers: [{ t: "甲层", n: [1, 2] }], core: "内容" }, /芯要写宽和高/], [{ is: "nest", layers: ["甲层", "甲层"] }, /都叫/],
    [{ is: "nest", layers: ["甲层"] }, /要找什么没写/, "图.seek 1"],
    [{ is: "tensor" }, /没写有几维/], [{ is: "tensor", shape: [2, 0] }, /正整数/], [{ is: "tensor", shape: [1, 2, 3, 4, 5, 6] }, /1 到 5 个/], [{ is: "tensor", shape: [2, 3], names: ["行"] }, /names 却写了 1 个/],
    [{ is: "tensor", shape: [2, 3], data: [[1, 2], [3, 4]] }, /对不上/], [{ is: "tensor", data: [[1, 2], [3]] }, /个数不一样多/], [{ is: "tensor", shape: [2, 3], index: [1, 3] }, /最大是 2/], [{ is: "tensor", shape: [2, 3], index: [1] }, /一维一个/],
    [{ is: "tensor", shape: [2, 3, 4], at: [1, 2, 0] }, /写 "index"/], [{ is: "tensor", shape: [2, 3] }, /要取哪个数没写/, "图.pick 1"],
    [{ is: "stack" }, /至少写两层/], [{ is: "stack", layers: { 甲层: { pic: "dog" }, 乙层: "sky" } }, /没有这种画/], [{ is: "stack", layers: { 甲层: { pic: "sky", mask: "star" }, 乙层: "sky" } }, /没有这种。有：none/], [{ is: "stack", layers: { 甲层: { pic: "sky" }, 乙层: "sun" } }, /0 到 1 之间/, "图.甲层.alpha 60"],
    [{ is: "sets" }, /没写有哪几个圈/], [{ is: "sets", sets: { 甲: ["a"], 乙: ["a"], 丙: ["a"], 丁: ["a"] } }, /最多画三个/], [{ is: "sets", sets: { 甲圈: "麻雀" } }, /要写它里面有谁/], [{ is: "sets", sets: { 甲圈: ["麻雀"] }, read: ["甲圈", "乙圈"] }, /read/],
  ]) { const f = one(s, on); need(f, re); sweep(f); }
});
test("能放可是看不清、讲不通的，提醒", () => {
  hint(one({ is: "nest", layers: ["一层", "二层", "三层", "四层", "五层", "六层", "七层"] }), /套了 7 层/);
  hint(one(scope), /没让它去找/);
  hint(one({ is: "nest", layers: [{ t: "全局", has: ["一个特别特别长的条目写在这里头", "又一个特别特别长的条目写在这里头", "再来一个特别特别长的条目写在这里"] }] }), /排不下/);
  hint(one({ is: "tensor", shape: [2, 3] }), /每一维是什么没写/);
  hint(one({ is: "sets", sets: { 甲圈: ["麻雀们都在这里", "老鹰们都在这里", "企鹅们都在这里", "蝙蝠们都在这里", "燕子们都在这里", "鸽子们都在这里"], 乙圈: ["麻雀们都在这里", "老鹰们都在这里", "企鹅们都在这里", "蝙蝠们都在这里", "燕子们都在这里", "鸽子们都在这里", "别的"], 丙圈: ["麻雀们都在这里", "老鹰们都在这里", "企鹅们都在这里", "蝙蝠们都在这里", "燕子们都在这里", "鸽子们都在这里", "另外的"] } }), /放不下/);
});
test("橡皮擦接旋钮要报错", () => need(one(pic, null, { knobs: { 擦多少: { from: 0, to: 1, drives: { "图.人物.erase": "x" } } } }), /橡皮擦别接旋钮/));
test("旋钮能带：每样挑几个连续的、挑一个字的", () => {
  for (const [s, d] of [[tea, { "图.房租.n": "x*8" }], [css, { "图.内容.w": "200-x*50", "图.margin.n": "x*20" }], [{ is: "tensor", shape: [2, 3, 4], names: ["句子", "词语", "特征"] }, { "图.dims": "x*3" }], [pic, { "图.人物.mask": "x", "图.spread": "x" }]]) { const f = one(s, "拧 0.63", { knobs: { 拧: { from: 0, to: 1, at: 0.1, drives: d } } }); assert.deepStrictEqual(errs(f), []); sweep(f); }
  const f = one({ is: "sets", sets: { 会飞: ["麻雀"], 鸟类: ["麻雀"] } }, "看法 其实是", { knobs: { 看法: { pick: ["原来以为", "其实是"], drives: { "图.麻雀": ["会飞+鸟类", "鸟类"], "图.pick": ["会飞&鸟类", "鸟类-会飞"] } } } });
  assert.deepStrictEqual(errs(f), []); sweep(f);
  assert(/涂上的是 鸟类 去掉 会飞：麻雀/.test(obj(f).part.tell(obj(f), f.total)));
});
test("样课零 ✗，从头扫到尾没有 NaN", () => {
  for (const x of fs.readdirSync(__dirname).filter(x => /^[a-z]+\d\.json$/.test(x))) for (const tall of [false, true]) { const f = LE.compile(JSON.parse(fs.readFileSync(path.join(__dirname, x), "utf8")), null, { tall }); assert.deepStrictEqual(errs(f), [], x); sweep(f); }
});
/* ── 参考卡：每段例子、每个写在行内的动作，都真跑一遍 ── */
const card = fs.readFileSync(path.join(R, "../references/nest.md"), "utf8"), secs = card.split(/^## /m).slice(1).map(x => ({ name: x.split(/[ \n]/)[0], js: [...x.matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1])), acts: [...x.replace(/```[\s\S]*?```/g, "").matchAll(/`((?:(?:show|hide|mark|light) )?图\.[^`]+)`/g)].map(m => m[1]) }));
test("参考卡：例子全能跑，零 ✗ 零提醒", () => {
  let k = 0;
  for (const s of secs) for (const j of s.js) { const f = j.is ? one(j, j.find ? "图.seek 1" : null) : LE.compile({ title: "试", scenes: [Object.assign({ title: "一" }, j)] }); assert.deepStrictEqual(errs(f), [], s.name); assert(!warns(f).some(m => /图/.test(m) && /看不清|放不下|排不下|挤/.test(m)), warns(f).join()); sweep(f); k++; }
  assert(k >= 7, "只跑了 " + k);
});
test("参考卡：行内动作全能用，拧完真的变了", () => {
  let k = 0;
  for (const s of secs.filter(s => LE.parts[s.name])) for (const act of s.acts) {
    const extra = /erase/.test(act) ? j => { j.layers.人物.erase = "circle"; } : /px|py/.test(act) ? j => { j.probe = [0.5, 0.4]; } : () => 0;
    const ok = s.js.some(j => { const c = JSON.parse(JSON.stringify(j)); extra(c); const f = one(c, act); if (errs(f).length) return false; sweep(f); const o = obj(f); return Object.values(o.tr).some(T => T.k.length > 1); });
    assert(ok, s.name + " 里的 " + act); k++;
  }
  console.log("    试了 " + k + " 个动作");
  assert(k >= 20);
});
test("参考卡：说会亮的词真的认得", () => {
  const has = (j, ...L) => { const f = one(j), W = obj(f).part.hears(obj(f).spec).map(x => [].concat(x)[0]); for (const w of L) assert(W.includes(w), w + " 不认得，只认 " + W.join(" ")); };
  const S = Object.fromEntries(secs.map(s => [s.name, s.js]));
  has(S.nest[1], "合计", "一共", "房租"); has(S.nest[2], "总宽", "总高", "padding"); has(S.tensor[0], "形状", "第几句"); has(S.stack[0], "蒙版", "结果", "人物"); has(S.sets[0], "交集", "并集", "会飞", "麻雀");
});
console.log(`${n} 条，过 ${n - bad} 条`);
process.exit(bad ? 1 : 0);
