/* node test.cjs   表格四样的测试。数都用另一种算法或手算核一遍 */
const fs = require("fs"), path = require("path"), vm = require("vm"), os = require("os");
const R = require("path").join(__dirname, "../..", "engine"), S = __dirname;
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "le-t-")), "e.cjs");
fs.writeFileSync(tmp, fs.readdirSync(R).filter(f => /^(0\d|12)-.*\.js$/.test(f)).sort().map(f => fs.readFileSync(R + "/" + f, "utf8")).join("\n") + "\nmodule.exports=globalThis.LE;");
const LE = require(tmp);
let ok = 0, no = 0;
const is = (name, a, b) => { const A = JSON.stringify(a), B = JSON.stringify(b); if (A === B) ok++; else { no++; console.log("✗", name, "\n   得到", A, "\n   该是", B); } };
const near = (name, a, b, e = 1e-6) => { if (Math.abs(a - b) <= e) ok++; else { no++; console.log("✗", name, "得到", a, "该是", b); } };
const film = (stage, beats, more) => LE.compile(Object.assign({ title: "试", one: "一", scenes: [Object.assign({ title: "一", asks: "怎么了？", stage, beats: beats || ["看一眼。"] }, more)] }));
const E = 1e9, errs = f => f.issues.filter(i => i.lv === "error").map(i => i.msg), says = (f, w) => f.issues.some(i => i.msg.includes(w));
const one = (spec, beats, more) => { const f = film({ 图: spec }, beats, more); return { f, o: f.objs.get("图"), p: LE.parts[spec.is] }; };

/* ── grid ── */
{
  const g = { is: "grid", cols: ["线上", "线下"], rows: { 华东: [30, -28], 华南: [-6, 5] }, sum: true };
  let { f, o, p } = one(g), s = p.sums(o, E);
  is("好剧本零 ✗", errs(f), []);
  is("行合计 30-28、-6+5", s.r, [2, -1]); is("列合计 30-6、-28+5", s.c, [24, -23]); is("总计两头一样", [s.t, s.r[0] + s.r[1], s.c[0] + s.c[1]], [1, 1, 1]);
  is("正负分开记", s.R[0], [30, -28]);
  is("没人拧 sum，一上来就有合计", o.tr.sum.at(0), 1);
  ({ f, o, p } = one(g, [{ say: "加起来。改一格。收起华南。", on: { 加起来: "图.sum 1", 改一格: "图.华东.线上 40", 收起: "hide 图.华南" } }]));
  is("有人拧 sum，开头是 0", [o.tr.sum.at(0), o.tr.sum.at(E)], [0, 1]);
  s = p.sums(o, E); is("改一格、折一行，合计跟着变", [s.r[0], s.c, s.t], [12, [40, -28], 12]);
  is("动作没报错", errs(f), []);
  ({ f, o } = one(g, [{ say: "加起来。", on: { 加起来: "图.sum 0" } }])); is("头一下就是拧到 0 的，开头是满的", o.tr.sum.at(0), 1);
  ({ f, o } = one(Object.assign({}, g, { sum: 1 }), [{ say: "加起来，再加。", on: { 加起来: "图.sum 0", 再加: "图.sum 1" } }])); is("自己写了初值的，听它的", o.tr.sum.at(0), 1);
  for (const k of ["华东", "线上", "华东.线上", "合计", "华东.合计", "线上.合计", "总计"]) if (!p.box(o, k, 0)) is("部位有盒子 " + k, null, "盒子");
  is("没有的部位返回 null", [p.box(o, "华西", 0), p.box(o, "华东.团购", 0), p.box(o, "卡方", 0)], [null, null, null]);
  is("写错名字会报", errs(one(g, [{ say: "看这里。", on: { 看: "light 图.华西" } }]).f).length, 1);
  is("写错旋钮会报", errs(one(g, [{ say: "看这里。", on: { 看: "图.合并 1" } }]).f).length, 1);
  is("行列都说到，交叉那格两盏灯都亮", (() => { const { f, o } = one(g, ["华东在线上最好。"]); const t = LE.rest(f, f.beats[0]) || f.beats[0].t2 - 0.4; return [LE.hot(o, t, "华东").u, LE.hot(o, t, "线上").u]; })(), [1, 1]);
  is("“华东的线上”直接认成那一格", (() => { const { f, o } = one(g, ["华东的线上最好。"]); return [...o.lamps.keys()]; })(), ["华东.线上"]);
  /* 占比：每行加起来是 1 */
  const c = { is: "grid", cols: ["好", "坏"], rows: { 甲组: [60, 40], 乙组: [40, 60] }, sum: true, expect: true };
  ({ f, o, p } = one(c)); s = p.sums(o, E);
  is("占比的分母", [p.base(s, "row", 0, 0), p.base(s, "col", 0, 1), p.base(s, "all", 0, 0), p.base(s, "row", -1, 0), p.base(s, "col", 0, -1)], [100, 100, 200, 200, 200]);
  const k = p.chi(o, s, E); near("卡方 4 格各 10²/50，加起来 8", k.x, 8); is("自由度", k.k, 1);
  /* 尾巴面积：和数值积分对 */
  const lg = z => { let x = z, y = z, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let q = 1.000000000190015; for (const c of [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953]) q += c / ++y; return -t + Math.log((2.5066282746310005 * q) / x); };
  const tail = (x, k) => { let s = 0; const n = 200000, h = 200 / n; for (let i = 0; i < n; i++) { const u = x + (i + 0.5) * h; s += Math.exp((k / 2 - 1) * Math.log(u) - u / 2 - (k / 2) * Math.LN2 - lg(k / 2)) * h; } return s; };
  for (const [x, C, Rn] of [[8, 2, 2], [5, 2, 3], [9.3, 3, 3], [7, 2, 4], [14, 3, 4]]) {
    const cols = Array.from({ length: C }, (_, i) => "列" + i), rows = Object.fromEntries(Array.from({ length: Rn }, (_, i) => ["行" + i, cols.map((_, j) => 10 + ((i * 7 + j * 5) % 9))]));
    const { o, p } = one({ is: "grid", cols, rows, expect: 1 }), q = p.chi(o, p.sums(o, E), E);
    /* 卡方值再按定义用总数式子算一遍：T·(Σ O²/(R·C) − 1) */
    const v = Object.values(rows), T = v.flat().reduce((a, b) => a + b), r = v.map(L => L.reduce((a, b) => a + b)), c = cols.map((_, j) => v.reduce((a, L) => a + L[j], 0));
    near(`卡方换个式子算 ${Rn}×${C}`, q.x, T * (v.reduce((a, L, i) => a + L.reduce((b, O, j) => b + (O * O) / (r[i] * c[j]), 0), 0) - 1), 1e-9);
    near(`p 值和数值积分对 k=${q.k}`, q.p, tail(q.x, q.k), 2e-4);
  }
  is("该是多少不到 5 会提醒", says(one({ is: "grid", cols: ["好", "坏"], rows: { 甲组: [3, 2], 乙组: [1, 4] }, expect: true }).f, "不到 5"), true);
  is("盖着的照算合计", (() => { const { o, p } = one(Object.assign({}, g, { cells: 0 })); return [o.tr.cells.at(E), p.sums(o, E).t, /盖着/.test(p.tell(o, E)), /30/.test(p.tell(o, E))]; })(), [0, 1, true, false]);
  /* 该报的 */
  const bad = (n, spec, w) => is(n, errs(one(Object.assign({ is: "grid" }, spec)).f).some(m => m.includes(w)), true);
  bad("行列对不齐", { cols: ["一月", "二月"], rows: { 甲组: [1] } }, "1 个数");
  bad("名字带点", { cols: ["1.5升", "二月"], rows: { 甲组: [1, 2] } }, "点号");
  bad("名字重了", { cols: ["甲组", "二月"], rows: { 甲组: [1, 2] } }, "两次");
  bad("自己写了合计", { cols: ["一月", "合计"], rows: { 甲组: [1, 2] } }, "引擎算");
  bad("负数算占比", { cols: ["一月", "二月"], rows: { 甲组: [1, -2] }, share: "row" }, "占比");
  bad("什么都没写", {}, "cols");
  bad("字加不出合计", { cols: ["一月", "二月"], rows: { 甲组: ["三万", "两万"] }, sum: true }, "单位");
  is("没留位子就去拧 sum", errs(one({ is: "grid", cols: ["一月", "二月"], rows: { 甲组: [1, 2] } }, [{ say: "加起来。", on: { 加起来: "图.sum 1" } }]).f).some(m => m.includes('"sum": true')), true);
}
/* ── 收益表 ── */
{
  const P = (rows, cols = ["他降价", "他不降"]) => ({ is: "grid", cols, rows, pair: ["我", "他"] });
  const war = P({ 我降价: [[2, 2], [8, 0]], 我不降: [[0, 8], [5, 5]] });
  let { f, o, p } = one(war); is("收益表零 ✗", errs(f), []); is("不误报合计、热力", f.issues.filter(i => /合计|占比/.test(i.msg)).length, 0);
  is("囚徒困境只有“都降价”", p.game(o, E).eq, [[0, 0]]); is("tell 写明是哪一格", p.tell(o, E).includes("我降价 × 他降价"), true);
  is("靠边走有两格", p.game(one(P({ 我左: [[1, 1], [-1, -1]], 我右: [[-1, -1], [1, 1]] })).o, E).eq, [[0, 0], [1, 1]]);
  { const { o } = one(P({ 我正: [[1, -1], [-1, 1]], 我反: [[-1, 1], [1, -1]] })); is("猜硬币没有", [p.game(o, E).eq.length, p.tell(o, E).includes("没有这样的格子")], [0, true]); }
  /* 随机表：按定义硬查——谁单独改都不会更好 */
  const r = LE.rng("博弈");
  for (let n = 0; n < 60; n++) {
    const v = [0, 1, 2].map(() => [0, 1, 2].map(() => [Math.floor(r() * 6), Math.floor(r() * 6)])), want = [];
    v.forEach((L, i) => L.forEach((x, j) => { if ([0, 1, 2].every(a => v[a][j][0] <= x[0] && v[i][a][1] <= x[1])) want.push([i, j]); }));
    is("随机收益表 " + n, p.game(one(P({ 甲一: v[0], 甲二: v[1], 甲三: v[2] }, ["乙一", "乙二", "乙三"])).o, E).eq, want);
  }
  ({ f, o } = one(war, [{ say: "改一格。", on: { 改: "图.我降价.他降价 1 1", 格: "图.我不降.他降价.我 3" } }])); is("一对数一起改", [errs(f), p.game(o, E).v[0][0], p.game(o, E).v[1][0]], [[], [1, 1], [3, 8]]);
  is("没写 pair 会报", errs(one({ is: "grid", cols: ["左边", "右边"], rows: { 上面: [[1, 1], [2, 2]] } }).f).some(m => m.includes('"pair"')), true);
  is("少一个数会报", errs(one(P({ 我降价: [[2, 2], 8], 我不降: [[0, 8], [5, 5]] })).f).some(m => m.includes("一对数")), true);
  is("收益表写 sum 会报", errs(one(Object.assign({ sum: true }, war)).f).some(m => m.includes("sum")), true);
}
/* ── truth ── */
{
  const js = s => s.replace(/<->/g, "===").replace(/(!?)([PQR])/g, "$1$2");
  const mk = (s, vars = ["P", "Q"]) => { const { o } = one({ is: "truth", vars, cols: [s] }); const g = o.g; return g.vals.map(v => v[v.length - 1]); };
  is("蕴涵：只有真推假是假", mk("P -> Q"), [true, false, true, true]);
  is("右结合：P->(Q->P) 永远真", mk("P -> Q -> P"), [true, true, true, true]);
  is("先且后或", mk("P | Q & !P"), [true, true, true, false]);
  is("当且仅当", mk("P <-> Q"), [true, false, false, true]);
  for (const [s, e] of [["!(P & Q) | R", (P, Q, R) => !(P && Q) || R], ["P & (Q | !R)", (P, Q, R) => P && (Q || !R)], ["!P <-> Q & R", (P, Q, R) => !P === (Q && R)], ["(P -> Q) & (Q -> R) -> (P -> R)", () => true]]) {
    const want = []; for (const P of [true, false]) for (const Q of [true, false]) for (const R of [true, false]) want.push(!!e(P, Q, R));
    is("和 JS 自己算的一样 " + s, mk(s, ["P", "Q", "R"]), want);
  }
  is("中文变量、中文记号", mk("非 下雨 或 带伞", ["下雨", "带伞"]), [true, false, true, true]);
  is("各种记号是一回事", [mk("P → Q"), mk("¬P ∨ Q"), mk("!(P ∧ ¬Q)")], [mk("P -> Q"), mk("P -> Q"), mk("P -> Q")]);
  let t = (given, so, vars = ["P", "Q"]) => { const { f, o, p } = one({ is: "truth", vars, given, so }); return [errs(f).length, p.verdict(o, E).t]; };
  is("肯定前件站得住", t(["P -> Q", "P"], "Q"), [0, "站得住：前提全真的只有第 1 行，结论也真"]);
  is("肯定后件站不住，反例是第 3 行", t(["P -> Q", "Q"], "P"), [0, "站不住：第 3 行前提全真，结论却是假"]);
  is("前提打架", t(["P", "!P"], "Q")[1].startsWith("没有一行"), true);
  const { f, o, p } = one({ is: "truth", vars: ["P", "Q"], cols: ["P -> Q", "!P | Q"] }, [{ say: "一行行算，再对一遍。", on: { 一行行: "图.row 4", 对一遍: "图.same 1" } }]);
  is("零 ✗", errs(f), []); is("开头没扫", o.tr.row.at(0), 0); is("两列一样", p.verdict(o, E).t, "每一行都一样：说的是同一件事");
  is("不一样的说出是哪行", p.verdict(one({ is: "truth", vars: ["P", "Q"], cols: ["P -> Q", "Q -> P"], same: 1 }).o, E).t, "第 2、3 行不一样：不是一回事");
  is("不管怎么写都点得到", ["P->Q", "P>Q", "P→Q", "¬P∨Q", "!P|Q", "第3行"].map(k => !!p.box(o, k, 0)), Array(6).fill(true)); is("点不到的", [p.box(o, "R", 0), p.box(o, "第9行", 0), p.box(o, "前提", 0) && 1], [null, null, null]);
  const bad = (n, s, w) => is(n, errs(one(Object.assign({ is: "truth" }, s)).f).some(m => m.includes(w)), true);
  bad("没列进 vars", { vars: ["P"], cols: ["P -> Q"] }, "“Q”不在 vars"); bad("括号没配对", { vars: ["P", "Q"], cols: ["(P -> Q"] }, "括号"); bad("记号挨着", { vars: ["P", "Q"], cols: ["P -> & Q"] }, "挨在一起"); bad("四个变量", { vars: ["P", "Q", "R", "S"], cols: ["P & Q & R & S"] }, "最多三个"); bad("没写前提就 so", { vars: ["P", "Q"], cols: ["P -> Q"], so: "Q" }, "given");
}
/* ── join ── */
{
  const J = { is: "join", left: { t: "订单", cols: ["单号", "客户", "金额"], rows: [[1, "甲", 100], [2, "乙", 50], [3, "丙", 30]] }, right: { t: "标签表", cols: ["客户", "标签"], rows: [["甲", "老客"], ["甲", "高价"], ["乙", "老客"]] }, on: "客户", add: "金额", by: "标签" };
  const brute = (L, R, li, ri, how) => { const out = []; for (const l of L) { let hit = 0; for (const r of R) if (String(l[li]) === String(r[ri])) { out.push([...l, ...r.filter((_, i) => i !== ri)]); hit++; } if (!hit && how === "left") out.push([...l, null]); } return out; };
  let { f, o, p } = one(J), N = p.now(o, E); is("零 ✗", errs(f), []);
  is("left 4 行，合计 280（100 算了两遍）", [N.n, N.sum], [4, 280]); is("和硬对一遍的一样", o.g.out.map(r => r.v), brute(J.left.rows, J.right.rows, 1, 0, "left"));
  ({ o } = one(Object.assign({ how: "inner" }, J))); N = p.now(o, E); is("inner 3 行，合计 250", [N.n, N.sum], [3, 250]); is("inner 硬对", N.L.filter(k => k.on > 0).map(k => k.r.v), brute(J.left.rows, J.right.rows, 1, 0, "inner"));
  ({ f, o } = one(J, [{ say: "第一行。第二行。全对完。折起来。", on: { 第一行: "图.step 1", 第二行: "图.step 2", 全对完: "图.step 3", 折起来: "图.fold 1" } }])); is("开头一行没对", [o.tr.step.at(0), p.now(o, 0).n], [0, 0]);
  N = p.now(o, E); is("按标签并：老客 150、高价 100、空 30", [o.g.groups, N.G.map(x => x[0])], [["老客", "高价", "空"], [150, 100, 30]]); is("并完总数不变", N.sum, 280);
  const mid = f.beats[0].t0; let prev = -1, mono = true; for (let t = 0; t < f.total; t += 0.05) { const n = p.now(o, t).n; if (n < prev - 1e-9) mono = false; prev = n; } is("行数一路只增不减、连续", mono, true);
  is("部位", ["订单", "标签表", "结果", "客户", "订单.金额", "标签", "订单.第1行", "结果.第4行", "合计", "甲"].map(k => !!p.box(o, k, 0)), Array(10).fill(true)); is("没有的部位", ["退货", "订单.第9行", "订单.标签"].map(k => p.box(o, k, 0)), [null, null, null]);
  is("两边列名不同也能对", p.now(one(Object.assign({}, J, { right: { t: "标签表", cols: ["名字", "标签"], rows: J.right.rows }, on: ["客户", "名字"] })).o, E).n, 4);
  const bad = (n, s, w) => is(n, errs(one(Object.assign({}, J, s)).f).some(m => m.includes(w)), true);
  bad("on 写错", { on: "名字" }, "没有叫“名字”"); bad("没写 on", { on: undefined }, '"on"'); bad("add 写错", { add: "钱" }, "add"); bad("一行也对不上", { right: { t: "标签表", cols: ["客户", "标签"], rows: [["A", "老客"]] } }, "一行也对不上"); bad("左表 7 行", { left: { t: "订单", cols: ["单号", "客户", "金额"], rows: Array.from({ length: 7 }, (_, i) => [i, "甲", 1]) } }, "最多放 6 行"); bad("结果超过 9 行", { left: { t: "订单", cols: ["单号", "客户", "金额"], rows: Array.from({ length: 5 }, (_, i) => [i, "甲", 1]) } }, "最多放 9 行"); bad("how 写错", { how: "outer" }, "how"); bad("行不齐", { right: { t: "标签表", cols: ["客户", "标签"], rows: [["甲"]] } }, "对齐");
}
/* ── slices ── */
{
  const S1 = { is: "slices", start: ["出厂价", 100], cuts: { 明扣: 8, 搭赠: 10, 返点: 5 }, left: "到手", unit: "元" };
  let { f, o, p } = one(S1), w = p.walk(o, E)[0]; is("零 ✗", errs(f), []); is("100-8-10-5", [w.end, w.now], [77, 77]);
  const end = c => p.walk(one({ is: "slices", start: ["标价", 200], cuts: c }).o, E)[0].end;
  near("八折再九折是 144，不是 140", end({ 头刀: "20%", 二刀: "10%" }), 144); near("都按最初的切才是 140", end({ 头刀: "20%", 二刀: "10% of 标价" }), 140);
  ({ f, o } = one({ is: "slices", start: ["标价", 200], cuts: { 头刀: "20%", 二刀: "10%" } }, [{ say: "改成一成五。改成五个点。", on: { 一成五: "图.二刀 15%", 五个点: "图.二刀 5" } }]));
  is("动作写 15% 和写 5 都认", [errs(f), +p.walk(o, f.beats[0].t0 + 1.6)[0].L[1].v.toFixed(3) <= 15, p.walk(o, E)[0].end], [[], true, 152]);
  is("从零垒", p.walk(one({ is: "slices", adds: { 老客: 40, 新客: 25, 退货: -18 } }).o, E)[0].end, 47);
  is("负数是加回来", p.walk(one({ is: "slices", start: ["原价", 50], cuts: { 折扣: 10, 补贴: -4 } }).o, E)[0].end, 44);
  const B = { is: "slices", left: "到手", bars: { 大店: { start: ["进货额", 200], cuts: { 明扣: 16, 搭赠: 30 } }, 小店: { start: ["进货额", 80], cuts: { 明扣: 4, 搭赠: "10%" } } } };
  ({ f, o } = one(B, [{ say: "搭赠加到五十。", on: { 五十: "图.大店.搭赠 50" } }])); is("几条各算各的", [errs(f), p.walk(o, 0).map(b => +b.end.toFixed(3)), p.walk(o, E)[0].end], [[], [154, 68.4], 134]);
  is("部位", ["大店", "明扣", "大店.搭赠", "到手"].map(k => !!p.box(o, k, 0)), Array(4).fill(true)); is("没有的部位", ["中店", "大店.返点"].map(k => p.box(o, k, 0)), [null, null]);
  ({ f, o } = one({ is: "slices", steps: { 出厂价: 60, 一批价: 68, 零售价: 100 } }, [{ say: "一批价砸到五十五。", on: { 砸: "图.一批价 55" } }])); is("价格阶梯零 ✗，倒贴说得出", [errs(f), p.tell(o, E).includes("倒贴 5"), p.tell(o, 0).includes("赚 8")], [[], true, true]);
  const bad = (n, s, w) => is(n, errs(one(Object.assign({ is: "slices" }, s)).f).some(m => m.includes(w)), true);
  bad("没有刀", { start: ["价", 1] }, "没写切哪几刀"); bad("刀写成字", { start: ["原价", 9], cuts: { 明扣: "八块" } }, "看不懂"); bad("of 写错", { start: ["原价", 9], cuts: { 明扣: "8% of 售价" } }, "of 原价"); bad("名字重", { start: ["原价", 9], cuts: { 原价: 1 } }, "两次"); bad("只有一层价", { steps: { 出厂价: 6 } }, "至少写两层");
  is("切过头会提醒", says(one({ is: "slices", start: ["原价", 9], cuts: { 明扣: 12 } }).f, "切过头"), true);
}
/* ── 画：所有草稿课，每 0.2 秒一帧，不许有 NaN、不许抛错、不许画到 w×h 外面 ── */
{
  let nan = 0, W = null, far = new Map();
  const ctx = () => {
    let m = [1, 0, 0], st = [], font = 20, al = "left";
    const at = (x, y, w = 0) => { if (!W) return; const X = m[1] + x * m[0], Y = m[2] + y * m[0]; const d = Math.max(-W.w / 2 - X, X + w * m[0] - W.w / 2, Math.abs(Y) - W.h / 2); if (d > (far.get(W.id) || [0])[0]) far.set(W.id, [d, W.t, W.s]); };
    const T = { save: () => st.push([m.slice(), font, al]), restore: () => ([m, font, al] = st.pop()), translate: (x, y) => (m = [m[0], m[1] + x * m[0], m[2] + y * m[0]]), scale: k => (m = [m[0] * k, m[1], m[2]]), moveTo: at, lineTo: at, fillText: (s, x, y) => { W && (W.s = s); const w = LE.measure(s, font) * 0.96; at(al === "center" ? x - w / 2 : al === "right" ? x - w : x, y, w); W && (W.s = ""); }, measureText: s => ({ width: LE.measure(s, font) }), createRadialGradient: () => ({ addColorStop() {} }) };
    const P = { globalAlpha: 1 };
    return new Proxy({}, { get: (_, k) => k in P ? P[k] : T[k] ? (...a) => { if (a.some(v => typeof v === "number" && !isFinite(v))) nan++; return T[k](...a); } : (...a) => { if (a.some(v => typeof v === "number" && !isFinite(v))) nan++; }, set: (_, k, v) => { if (k === "globalAlpha") P[k] = 1; if (k === "font") font = +v.match(/([\d.]+)px/)[1]; if (k === "textAlign") al = v; if (typeof v === "number" && !isFinite(v)) nan++; return true; } });
  };
  let frames = 0, slow = 0;
  for (const file of fs.readdirSync(S).filter(f => /\.json$/.test(f) && JSON.parse(fs.readFileSync(S + "/" + f)).scenes))
    for (const tall of [false, true]) {
      const f = LE.compile(JSON.parse(fs.readFileSync(S + "/" + file, "utf8")), null, { tall }), q = new LE.Pen(ctx(), LE.themes.paper);
      for (const o of f.order.filter(o => ["grid", "truth", "join", "slices"].includes(o.is))) {
        const a = performance.now(); o.part.prepare(o, f); slow = Math.max(slow, performance.now() - a);
        for (let t = 0; t < f.total; t += 0.2) { W = { id: file + " " + o.id, w: o.g.w, h: o.g.h, t: +t.toFixed(1), s: "" }; try { o.part.draw(q, o, t, o.tr.appear.at(t), {}); frames++; } catch (e) { no++; console.log("✗ 抛错", file, o.id, t, e.stack.split("\n").slice(0, 3).join(" ")); break; } if (!o.part.tell(o, t) || /NaN|undefined/.test(o.part.tell(o, t))) { no++; console.log("✗ tell", o.part.tell(o, t)); break; } }
      }
    }
  is(`画了 ${frames} 帧，没有 NaN`, nan, 0); is("prepare 不超过 20 毫秒", slow < 20, true);
  for (const [k, [d, t, s]] of far) if (d > 14) { no++; console.log(`✗ 画出去了 ${d.toFixed(0)}：${k} 第 ${t} 秒 ${s || ""}`); } else ok++;
  /* 坏数据不许抛错 */
  for (const bad of [{ is: "grid" }, { is: "grid", cols: "x", rows: 3 }, { is: "grid", cols: ["a"], rows: [[1], null] }, { is: "grid", cols: ["a", "b"], rows: { x: [[1, 2], 3] } }, { is: "truth" }, { is: "truth", vars: "P", cols: 3 }, { is: "truth", vars: ["P"], cols: ["P ->"] }, { is: "join" }, { is: "join", left: { cols: ["a"], rows: [1] }, right: {}, on: 3 }, { is: "slices" }, { is: "slices", start: 5, cuts: { a: null } }, { is: "slices", steps: { a: "x" } }, { is: "slices", bars: { a: null } }]) {
    try { const f = film({ 图: bad }), o = f.objs.get("图"); W = null; const q = new LE.Pen(ctx(), LE.themes.paper), n0 = nan; for (const a of [0.3, 1]) o.part.draw(q, o, 3, a, {}); is("坏数据报得出、画得出 " + JSON.stringify(bad), [f.issues.some(i => i.msg.startsWith("图")), nan - n0], [true, 0]); } catch (e) { no++; console.log("✗ 坏数据抛错", JSON.stringify(bad), e.stack.split("\n").slice(0, 4).join(" ")); }
  }
}
/* ── 参考卡：每个例子、每个动作都真的跑一遍 ── */
{
  const md = fs.readFileSync(path.join(R, "../references/table.md"), "utf8"), L = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
  /* 按样子认例子，不按第几个：卡里以后插一段，动作单不会对错位 */
  const pick = (name, ok) => { const x = L.find(ok); if (!x) is("参考卡里找不到例子：" + name, null, "例子"); return x || {}; },
    E1 = pick("正负归因", x => x.is === "grid" && x.sum && !x.rate), E2 = pick("收益表", x => x.is === "grid" && !x.sum), E3 = pick("推理", x => x.is === "truth"), E4 = pick("连表", x => x.is === "join"),
    E5 = pick("一刀刀切", x => x.is === "slices" && x.cuts && x.start), E6 = pick("几家店", x => x.is === "slices" && x.bars), E7 = pick("一层层加", x => x.is === "slices" && x.steps);
  L.forEach((x, i) => { const f = x.is ? film({ 图: x }) : LE.compile({ title: "试", one: "一", scenes: [x] }); is("参考卡例子 " + (i + 1), errs(f), []); });
  const on = (spec, name, acts) => { const f = film({ [name]: spec }, acts.map(a => ({ say: "看这里动一下。", on: { 看: a } }))); is("参考卡动作 " + acts[0], errs(f), []); };
  on(E1, "表", ["表.sum 1", "表.cells 0", "表.cells 1", "表.华东.线上 0", "hide 表.华南", "show 表.华南", "hide 表.线上", "light 表.华东.合计", "light 表.线上.合计", "light 表.总计", "light 表.华东.线下 bad"]);
  on({ is: "grid", cols: ["治好", "没好"], rows: { 甲组: [60, 40], 乙组: [40, 60] }, expect: true }, "表", ["表.share row", "表.share col", "表.share all", "表.share none", "表.expect 1", "mark 表.卡方"]);
  on(E2, "表", ["表.best 0.42", "表.best 0.84", "表.best 1", "表.我降价.他降价 3 3", "mark 表.平衡"]);
  on(E3, "表", ["表.row 2", "表.row 4", "表.keep 1", "light 表.第3行", "light 表.前提", "light 表.结论", "mark 表.反例"]);
  on({ is: "truth", vars: ["P", "Q"], cols: ["P -> Q", "!P | Q"] }, "表", ["表.row 4", "表.same 1", "light 表.P->Q"]);
  on(E4, "表", ["表.step 1", "表.step 2 in 6", "表.fold 1", "表.fold 0", "表.how inner", "light 表.订单.第1行", "light 表.结果.第2行", "light 表.合计"]);
  on(E5, "条", ["条.done 2", "条.搭赠 15%", "light 条.到手", "light 条.出厂价"]); on(E6, "条", ["条.share 1", "条.大店.搭赠 50"]); on(E7, "条", ["条.一批价 55"]);
}
/* ── 旋钮带着走：线稿里并排、舞台上单放都接得上，拖一下不出错 ── */
{
  const f = LE.compile({ title: "试", one: "一", scenes: [{ title: "一", asks: "拧？", stage: { 条: { is: "slices", start: ["标价", 200], cuts: { 头刀: "20%" } }, 表: { is: "grid", cols: ["左边", "右边"], rows: { 上面: [1, 2] }, sum: true } }, knobs: { 折扣: { from: 0, to: 50, at: 20, step: 5, unit: "%", drives: { "条.头刀": "x", "表.sum": "x/50" } } }, beats: [{ say: "拧到五十。", on: { 五十: "折扣 50" } }, { say: "你自己拧。", try: "折扣 拖一拖" }] }] });
  const o = f.objs.get("条"), p = LE.parts.slices; is("旋钮带着刀走", [errs(f), p.walk(o, 0)[0].end, p.walk(o, E)[0].end, f.objs.get("表").tr.sum.at(0)], [[], 160, 100, 0.4]);
  for (const [q, prop, v] of LE.twist(f.objs.get("折扣"), 35)) { q.tr[prop].put(5, 0, v); if (q.part.prepare) q.sim = q.part.prepare(q, f); } is("看的人拖到 35", p.walk(o, 5.5)[0].end, 130);
}
/* ── 只加一边的合计、真值表的列三种写法 ── */
{
  const g = { is: "grid", cols: ["旧版", "新版"], rows: { 老客: [30, 45], 新客: [10, 25] } }, side = sum => { const { f, o, p } = one(Object.assign({ sum }, g)); return { e: errs(f), at: [o.g.sr, o.g.sc], box: ["老客.合计", "旧版.合计", "总计"].map(k => !!p.box(o, k, 0)), tell: p.tell(o, E) }; };
  const A = side("rows"), B = side("cols"), C = side(true);
  is("两边都加", [C.e, C.at, C.box], [[], [true, true], [true, true, true]]);
  is("只加每一行：没有列合计，也没有总计", [A.e, A.at, A.box], [[], [true, false], [true, false, false]]);
  is("只加每一列：没有行合计，也没有总计", [B.e, B.at, B.box], [[], [false, true], [false, true, false]]);
  is("说给 AI 听的话里也不提没加的那边", [/列合计|总计/.test(A.tell), /总计/.test(B.tell), /总计/.test(C.tell)], [false, false, true]);
  is("sum 写错：说出三种写法", errs(one(Object.assign({ sum: "row" }, g)).f).concat(errs(one(Object.assign({ sum: "横着" }, g)).f)).some(m => /横着.*rows.*cols/.test(m)), true);
  const K = cols => { const { f, o } = one({ is: "truth", vars: ["P", "Q"], cols }); return [errs(f).length, o.g.K.map(k => k.t), o.g.vals.map(v => v.slice(2).map(Number).join(""))]; };
  is("列写成一串", K(["P -> Q", "!P | Q"])[2], ["11", "00", "11", "11"]); is("只有一列，不套方括号", K("P -> Q")[2], ["1", "0", "1", "1"]);
  is("整个写成名字对式子", K({ 承诺: "P -> Q" }), [0, ["P", "Q", "承诺"], ["1", "0", "1", "1"]]);
  is("一串里混着写", K(["P & Q", { 承诺: "P -> Q" }]), [0, ["P", "Q", K(["P & Q"])[1][2], "承诺"], ["11", "00", "01", "01"]]);
}
/* ── 自己算的列、拿掉右表一行 ── */
{
  const g = { is: "grid", cols: ["客流", "成交"], rows: { 市中心店: [40, 14], 郊区店: [160, 20] }, rate: { 成交率: "成交 / 客流" }, sum: true };
  let { f, o, p } = one(g, [{ say: "加到一起。", on: { 加到一起: "图.sum 1" }, hold: 3 }]);
  const v = p.reads(o, E); is("零 ✗", errs(f), []);
  is("率：14/40、20/160，合计 34/200", [v["市中心店.成交率"], v["郊区店.成交率"], v["合计.成交率"]], [0.35, 0.125, 0.17]);
  is("只留底下那一行合计", [o.g.sr, o.g.sc], [false, true]); is("写成百分数", [p.rated(o.g, 0.125), p.rated(o.g, 0.17)], ["12.5%", "17%"]);
  for (const k of ["成交率", "郊区店.成交率", "合计.成交率"]) if (!p.box(o, k, 0)) is("部位有盒子 " + k, null, "盒子");
  ({ f, o, p } = one(g, [{ say: "客流翻倍。", on: { 翻倍: "图.市中心店.客流 80" }, hold: 2 }])); is("改一格，率跟着变", [p.reads(o, E)["市中心店.成交率"], p.reads(o, E)["合计.成交率"]], [0.175, 34 / 240]);
  ({ f, o, p } = one({ is: "grid", cols: ["营业额", "单数"], rows: { 早上: [3000, 200] }, rate: { 客单价: "营业额 / 单数" } })); is("每单多少钱，不写百分号", p.rated(o.g, p.reads(o, 0)["早上.客单价"]), "15");
  is("列名写错：说出有哪些列", errs(one(Object.assign({}, g, { rate: { 成交率: "成交 / 来客" } })).f).some(m => /来客.*不是列名.*客流、成交/.test(m)), true);
  is("算式写坏", errs(one(Object.assign({}, g, { rate: { 成交率: "成交 / " } })).f).length > 0, true);
  is("rate 写成一句话", errs(one(Object.assign({}, g, { rate: "成交 / 客流" })).f).length > 0, true);
  is("率不能直接改", errs(one(g, [{ say: "改。", on: { 改: "图.郊区店.成交率 0.3" } }]).f).length > 0, true);
  const j = { is: "join", on: "客户", add: "金额", left: { t: "订单", cols: ["单号", "客户", "金额"], rows: [[1, "甲", 100], [2, "乙", 50]] }, right: { t: "标签表", cols: ["客户", "标签"], rows: [["甲", "老客"], ["甲", "高价"], ["乙", "新客"]] } };
  const at = (acts, t = E) => { const { f, o, p } = one(j, [{ say: "对上。再拿掉。", on: { 对上: "图.step 2", 再拿掉: acts }, hold: 4 }]); const N = p.now(o, t); return [errs(f).length, Math.round(N.n), N.sum, N.L.filter(k => k.on > 0.5 && k.dup).length]; };
  is("连表：裂成三行，多算一百", at([]), [0, 3, 250, 1]); is("拿掉第二条标签：合计退回一百五", at("hide 图.标签表.第2行"), [0, 2, 150, 0]); is("拿掉第一条：剩下那条不算多出来的", at("hide 图.标签表.第1行"), [0, 2, 150, 0]);
  is("唯一对得上的那条拿掉：报错", at("hide 图.标签表.第3行")[0], 1);
}
console.log(`${ok} 条过，${no} 条没过`); process.exit(no ? 1 : 0);
