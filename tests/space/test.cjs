/* 位置组的测试：node test-space.cjs，从哪儿跑都行
 * 不开浏览器。画笔接一块假画布，记下每个数、每个字，这样连“画出来写的是什么”也能对 */
const fs = require("fs"), assert = require("assert"), ROOT = require("path").join(__dirname, "../..", "");
const LE = new Function("globalThis", fs.readdirSync(ROOT + "/engine").filter(f => /^(0\d|11).*\.js$/.test(f)).sort().map(f => fs.readFileSync(ROOT + "/engine/" + f, "utf8")).join("\n") + "\nreturn globalThis.LE;")({}), rad = Math.PI / 180;
let ok = 0, bad = 0;
const it = (name, f) => { try { f(); ok++; } catch (e) { bad++; console.log("✗", name, "\n   ", String(e.message).split("\n").slice(0, 6).join("\n    ")); } };
const near = (a, b, e = 1e-6, m = "") => assert(Math.abs(a - b) <= e, `${m} 得到 ${a}，应当是 ${b}`);
const lesson = (spec, beats, more) => Object.assign({ title: "试", one: "试", scenes: [{ title: "试", asks: "行吗？", stage: { 图: spec }, beats: beats || [{ say: "看这张图。" }] }] }, more);
const film = (spec, acts) => LE.compile(lesson(spec, acts ? [{ say: "看这张图，慢慢变过去，停一会儿再说。", on: { "看": acts }, hold: 6 }] : null));
const errs = f => f.issues.filter(i => i.lv === "error").map(i => i.msg);
/* 假画布：记字、记线，发现 NaN 就喊 */
function paper() {
  const R = { texts: [], lines: [], nan: null };
  let m = [1, 0, 0], st = [], cur = [], dash = false;
  const see = (...a) => { for (const v of a) if (typeof v === "number" && !isFinite(v)) R.nan = R.nan || new Error("画出了 " + v).stack.split("\n").slice(2, 6).join(" | "); };
  const P = (x, y) => [m[0] * x + m[1], m[0] * y + m[2]];
  const ctx = {
    globalAlpha: 1, save() { st.push([m, dash, this.globalAlpha]); }, restore() { [m, dash, this.globalAlpha] = st.pop(); }, translate(x, y) { see(x, y); m = [m[0], m[1] + m[0] * x, m[2] + m[0] * y]; }, scale(k) { see(k); m = [m[0] * k, m[1], m[2]]; },
    beginPath() { cur = []; }, moveTo(x, y) { see(x, y); cur.push(P(x, y)); }, lineTo(x, y) { see(x, y); cur.push(P(x, y)); }, quadraticCurveTo(a, b, x, y) { see(a, b, x, y); cur.push(P(a, b)); }, closePath() {}, rect(...a) { see(...a); }, clip() {}, setLineDash(d) { dash = d.length > 0; },
    fill() { R.lines.push({ fill: this.fillStyle, pts: cur, a: this.globalAlpha }); }, stroke() { R.lines.push({ c: this.strokeStyle, w: this.lineWidth, dash, pts: cur, a: this.globalAlpha }); }, arc() {}, strokeText() {},
    measureText: s => ({ width: LE.measure(s, +/(\d+)px/.exec(ctx.font)[1]) }),
    fillText(s, x, y) { see(x, y); const px = +/(\d+)px/.exec(this.font)[1] * m[0], w = LE.measure(s, px), [X, Y] = P(x, y); R.texts.push({ s, y: Y, h: px, px, a: this.globalAlpha, x0: X - (this.textAlign === "center" ? w / 2 : this.textAlign === "right" ? w : 0), x1: X + (this.textAlign === "center" ? w / 2 : this.textAlign === "right" ? 0 : w) }); },
  };
  R.q = new LE.Pen(ctx, LE.themes.paper);
  return R;
}
const shot = (f, t, id = "图") => { const o = f.objs.get(id), R = paper(); o.part.draw(R.q, o, t, 1, { film: f, t, z: 1, lit: () => 1 }); if (R.nan) throw new Error(R.nan); return Object.assign(R, { o, all: R.texts.map(x => x.s).join(" ｜ ") }); };
const END = 1e6, has = (R, s) => assert(R.all.includes(s), `画面上没写“${s}”，写的是：${R.all}`);

/* ── 平面 ── */
const pearson = (x, y) => { const n = x.length, a = x.reduce((p, q) => p + q) / n, b = y.reduce((p, q) => p + q) / n; let s = 0, u = 0, v = 0; for (let i = 0; i < n; i++) (s += (x[i] - a) * (y[i] - b)), (u += (x[i] - a) ** 2), (v += (y[i] - b) ** 2); return s / Math.sqrt(u * v); };
const AX = { x: ["横", 0, 100], y: ["竖", 0, 100] };
const dots = R => R.lines.filter(l => l.fill === LE.themes.paper.ink && Math.abs(l.a - 0.72) < 0.01).map(l => l.pts.reduce((a, p) => [a[0] + p[0] / l.pts.length, a[1] + p[1] / l.pts.length], [0, 0]));
it("点云：拧到多少，画出来的点真有那么相关（另写皮尔逊公式，从画出来的位置倒算）", () => {
  for (const r of [-1, -0.7, 0, 0.35, 0.9, 1]) { const D = dots(shot(film({ is: "space", ...AX, cloud: { n: 80, r } }), END)); assert.equal(D.length, 80); near(pearson(D.map(p => p[0]), D.map(p => -p[1])), r, 1e-6, "r=" + r); }
});
it("点云：r 一变，横着的位置一个都不动，是同一批点", () => { const f = film({ is: "space", ...AX, cloud: { n: 40, r: 0 } }, ["图.r 0.9"]), A = dots(shot(f, 0)), B = dots(shot(f, END)); A.forEach((p, i) => near(p[0], B[i][0], 1e-9)); });
const REAL = [[10, 2], [20, 3], [25, 6], [30, 5], [40, 9], [45, 7], [50, 12], [60, 11], [70, 15], [80, 14]];
it("真数据：r 和皮尔逊公式一样，也写在图上", () => { const f = film({ is: "space", x: ["练几分钟"], y: ["进步几分"], cloud: REAL }), r = pearson(REAL.map(p => p[0]), REAL.map(p => p[1])); near(f.objs.get("图").tr.r.at(0), r, 1e-9); has(shot(f, END), "r = " + r.toFixed(2)); assert.deepEqual(errs(f), []); });
it("压到斜线：best 和一度一度硬试出来的最大值一致", () => {
  const f = film({ is: "space", x: ["横", 0, 90], y: ["竖", 0, 18], cloud: REAL }, ["图.press.to best"]), o = f.objs.get("图"), best = o.tr["press.turn"].at(END), D = REAL.map(p => [o.g.X(p[0]), -o.g.Y(p[1])]), mx = D.reduce((a, p) => a + p[0], 0) / 10, my = D.reduce((a, p) => a + p[1], 0) / 10;
  const keep = d => { let s = 0, all = 0; for (const [x, y] of D) (s += ((x - mx) * Math.cos(d * rad) + (y - my) * Math.sin(d * rad)) ** 2), (all += (x - mx) ** 2 + (y - my) ** 2); return s / all; };
  let top = 0, at = 0; for (let d = -90; d < 90; d += 0.05) if (keep(d) > top) (top = keep(d)), (at = d);
  near(best, at, 0.06); near(keep(best), top, 1e-6); has(shot(f, END), `留住 ${Math.round(top * 100)}%`);
});
const MAP = { is: "space", x: ["价格", 0, 40, "元"], y: ["舒服", 0, 10], points: { 窗口店: [12, 2], 书吧: [14, 8.5], 咖啡馆: { at: [33, 9], r: 30 } }, quads: ["甲格子", "乙格子", "丙格子", "丁格子"] };
it("压到轴上：全落到轴线上，丢掉的差距写对（8.5-2=6.5）", () => { const f = film(MAP, ["图.press 1"]), o = f.objs.get("图"); for (const k of ["窗口店", "书吧", "咖啡馆"]) near(o.part.box(o, k, END).y, o.g.B.y0); has(shot(f, END), "舒服差 6.5"); });
it("一次给两个数：图.窗口店 20 7", () => { const f = film(MAP, ["图.窗口店 20 7"]), o = f.objs.get("图"); assert.deepEqual(errs(f), []); near(o.tr["窗口店.x"].at(END), 20); near(o.tr["窗口店.y"].at(END), 7); });

/* ── 区域 ── */
const ZONE = { is: "space", x: ["奶茶", 0, 8], y: ["果茶", 0, 8], regions: { 钱够: "3x + 2y <= 12", 人手够: "x + 2*y <= 8" }, goal: { 赚的钱: "5x+4y" } };
/* 另一条路：直线两两求交点，留下都满足的，挑最大 */
const corner = (L, c) => { let b = -1e9, at; const A = L.concat([[-1, 0, 0], [0, -1, 0], [1, 0, 8], [0, 1, 8]]); A.forEach((p, i) => A.slice(0, i).forEach(q => { const d = p[0] * q[1] - p[1] * q[0]; if (!d) return; const x = (p[2] * q[1] - p[1] * q[2]) / d, y = (p[0] * q[2] - p[2] * q[0]) / d; if (A.every(r => r[0] * x + r[1] * y <= r[2] + 1e-9) && c[0] * x + c[1] * y > b) (b = c[0] * x + c[1] * y), (at = [x, y]); })); return [b, at]; };
it("最优的角：和两两求交点的老办法一致，改了限制也一致", () => {
  for (const [m, h] of [[12, 8], [12, 11], [6, 8], [20, 9]]) { const f = film(ZONE, ["图.goal 1", "图.limit.钱够 " + m, "图.limit.人手够 " + h]), [b, at] = corner([[3, 2, m], [1, 2, h]], [5, 4]), R = shot(f, END), n = LE.kit.num; has(R, `赚的钱 ${n(b)}，到顶了`); has(R, `(${n(at[0])}, ${n(at[1])})`); }
});
it("弯的边界：圆里 x+y 最大是 2√2", () => { const f = film({ is: "space", x: ["横", -3, 3], y: ["竖", -3, 3], regions: { 圆里: "x^2+y^2<=4" }, goal: "x+y" }, ["图.goal 1"]); has(shot(f, END), "目标 2.83"); has(shot(f, END), "(1.41, 1.41)"); });
it("求最少：min 2x+3y，x+y>=4 时是 8", () => { const f = film({ is: "space", x: ["横", 0, 8], y: ["竖", 0, 8], regions: { 够数: "x + y >= 4" }, goal: { 花的钱: "min 2x+3y" } }, ["图.goal 1"]); has(shot(f, END), "花的钱 8，最少了"); });
it("互相打架的区域：说出没有一处能全满足", () => { const f = film({ is: "space", x: ["横", 0, 8], y: ["竖", 0, 8], regions: { 甲边: "x<=2", 乙边: "x>=5" } }); assert(f.issues.some(i => /没有一处/.test(i.msg))); has(shot(f, END), "没有一处能全满足"); });
it("区域 .on 从 0 到 1，边界是连着压过来的", () => { const f = film(ZONE, ["show 图.钱够 in 2"]), o = f.objs.get("图"), a = o.tr["钱够.on"].k[1]; const W = [0.2, 0.5, 0.8, 1].map(u => o.part.box(o, "钱够", a.a + 2 * u).w * o.part.box(o, "钱够", a.a + 2 * u).h); for (let i = 1; i < 4; i++) assert(W[i] <= W[i - 1] + 1); });

/* ── 向量和变换 ── */
const VEC = { is: "space", vectors: { 甲: [1, 0], 乙: [0, 1] }, to: [[2, 1], [0, 1]], eigen: true };
const area = P => Math.abs(P.reduce((a, p, i) => a + p[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * p[1], 0)) / 2;
it("行列式：写的数，和画出来那块正方形用鞋带公式量的一样", () => {
  for (const M of [[2, 1, 0, 1], [1, 2, 3, 1], [0.866, -0.5, 0.5, 0.866], [-1, 0, 0, 2]]) { const f = film({ is: "space", vectors: { 甲: [1, 0] }, to: [M.slice(0, 2), M.slice(2)] }, ["图.go 1"]), R = shot(f, END), k = R.o.g.R.k, d = M[0] * M[3] - M[1] * M[2], th = LE.themes.paper.soft; has(R, "行列式 " + LE.kit.num(d)); const S = R.lines.find(l => l.fill === (d < 0 ? th.bad : th.key)); near(area(S.pts) / k / k, Math.abs(d), 1e-6); }
});
it("转动走到一半，面积不缩水；带特征方向的，走到一半方向也不变", () => {
  const f = film({ is: "space", vectors: { 甲: [1, 0] }, to: [[0, -1], [1, 0]] }, ["图.go 1 in 2"]), s = f.objs.get("图").tr.go.k[1]; has(shot(f, (s.a + s.b) / 2), "行列式 1"); has(shot(f, (s.a + s.b) / 2), "甲 (0.71, 0.71)");
  const g = film({ is: "space", vectors: { 甲: [1, -1] }, to: [[2, 1], [0, 1]] }, ["图.go 1 in 2"]), z = g.objs.get("图").tr.go.k[1]; for (const u of [0.3, 0.5, 1]) has(shot(g, z.a + 2 * u), "甲 (1, -1)"); // (1,-1) 正好是 1 倍的那条
});
it("点动和轴动：读数一模一样，轴动时箭头真的没动", () => { const f = film({ is: "space", vectors: { 甲: [2, 0.5] }, to: [[0.866, -0.5], [0.5, 0.866]] }, ["图.go 1", "图.view 1 after 4"]), o = f.objs.get("图"), v = o.tr.view.k[1]; has(shot(f, v.a - 0.01), "甲 (1.48, 1.43)"); has(shot(f, END), "甲 (1.48, 1.43)"); const A = o.part.box(o, "甲", 0), B = o.part.box(o, "甲", END); near(A.x, B.x, 1e-6); near(A.w, B.w, 1e-6); });
it("方向不变的线：[[2,1],[1,2]] 是 3 倍和 1 倍；纯转动没有", () => { const R = shot(film({ is: "space", vectors: { 甲: [1, 0] }, to: [[2, 1], [1, 2]], eigen: true, go: 1 }), END); has(R, "×3"); has(R, "×1"); has(shot(film({ is: "space", vectors: { 甲: [1, 0] }, to: [[0, -1], [1, 0]], eigen: true, go: 1 }), END), "没有方向不变的线"); });
it("夹角和余弦：60 度是 0.5，拧到 180 是 -1", () => { const s = { is: "space", vectors: { 数学: [2, 0], 物理: [1, Math.sqrt(3)] }, angle: ["数学", "物理"] }; has(shot(film(s), END), "夹角 60°，余弦 0.50"); has(shot(film(s, ["图.物理.turn 180"]), END), "余弦 -1.00"); });
it("旋钮带着拧：余弦永远等于旋钮上的数", () => { const L = lesson({ is: "space", vectors: { 数学: [1, 0], 物理: [0, 1] }, angle: ["数学", "物理"] }, [{ say: "拧到零点八。", on: { 拧到: "相关 0.8" } }, { say: "停。", hold: 4 }]); L.scenes[0].knobs = { 相关: { from: -1, to: 1, at: 0, drives: { "图.物理.turn": "acos(x)*180/pi" } } }; const f = LE.compile(L), o = f.objs.get("图"), k = f.order.find(o => o.is === "knob"); assert.deepEqual(errs(f), []); for (let t = 0; t < f.total; t += 0.1) near(Math.cos(o.tr["物理.turn"].at(t) * rad), k.tr.v.at(t), 1e-9); });

/* ── 力 ── */
const RAMP = { is: "space", vectors: { 重力: [0, -10] }, split: { 重力: 30 }, slope: 30, grip: 0.5, unit: "牛" };
it("拆力：沿着斜面 G·sinθ，压着斜面 G·cosθ；箭头真的互相垂直、拼回去就是原来那根", () => { for (const d of [10, 30, 45]) { const R = shot(film(Object.assign({}, RAMP, { split: { 重力: d }, slope: d }), ["图.split 1"]), END); has(R, `沿着斜面 ${LE.kit.num(10 * Math.sin(d * rad), 1)} 牛`); has(R, `压着斜面 ${LE.kit.num(10 * Math.cos(d * rad), 1)} 牛`); } });
it("什么时候滑：摩擦系数 0.5，界线在 atan(0.5)=26.57 度", () => { has(shot(film(RAMP, ["图.split 1", "图.slope 26.5"]), END), "拉得住"); has(shot(film(RAMP, ["图.split 1", "图.slope 26.7"]), END), "拉不住，滑下去了"); });
it("合力：3 和 4 垂直是 5；一条线上 6 减 4 是 2；一样大就抵消", () => { const g = (a, b) => shot(film({ is: "space", vectors: { 甲力: a, 乙力: b }, add: ["甲力", "乙力"] }, ["图.add 1"]), END); has(g([3, 0], [0, 4]), "合力 5"); has(g([6, 0], [-4, 0]), "合力 2"); has(g([6, 0], [-6, 0]), "正好抵消"); });
/* 尖上写什么，写在哪儿 */
const TWO = { is: "space", vectors: { 降价: [3, -1], 加服务: [1, 2.5] }, add: ["降价", "加服务"] };
it("力的老写法不变：写大小，结果叫合力，角上有一格多大", () => { const R = shot(film(TWO, ["图.add 1"]), END); for (const w of ["降价 3.2", "加服务 2.7", "合力 4.3", "一格 0.5"]) has(R, w); });
it("label 写 xy：写坐标，画两根轴，不再写一格多大", () => { const R = shot(film(Object.assign({ label: "xy" }, TWO), ["图.add 1"]), END); for (const w of ["降价 (3, -1)", "加服务 (1, 2.5)", "合起来 (4, 1.5)"]) has(R, w); assert(!R.all.includes("一格") && !R.all.includes("合力"), R.all); });
it("轴有名字：自己就写坐标，轴名画出来，结果用起的名", () => { const f = film(Object.assign({}, TWO, { x: "客流", y: ["口碑"], add: { 两招一起: ["降价", "加服务"] } }), ["图.add 1"]), R = shot(f, END); assert.deepStrictEqual(errs(f), []); for (const w of ["客流", "口碑", "两招一起 (4, 1.5)"]) has(R, w); const d = R.o.part.reads(R.o, END); near(d["两招一起.x"], 4); near(d["两招一起.y"], 1.5); near(d.合力, Math.hypot(4, 1.5)); assert(R.o.part.tell(R.o, END).includes("两招一起 (4, 1.5)")); });
it("只写名字、只写大小", () => { const R = shot(film(Object.assign({ label: "name" }, TWO), ["图.add 1"]), END); assert(R.texts.some(x => x.s === "降价") && R.texts.some(x => x.s === "合起来"), R.all); has(shot(film({ is: "space", vectors: { 国王: [3, 4] }, label: "size" }), END), "国王 5"); });
it("名字不压点、不压箭尖、不互相压：先摆后看，一百种随手写的数", () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, r = (a, b) => Math.round((a + (b - a) * rnd()) * 10) / 10;
  let hits = 0, all = 0;
  for (let i = 0; i < 100; i++) {
    const v = () => { let p; do p = [r(-6, 6), r(-4, 5)]; while (Math.hypot(...p) < 2.5); return p; }, a = v(), b = v(), o = film({ is: "space", label: i % 2 ? "xy" : "size", vectors: { 小王: a, 小李: b }, add: ["小王", "小李"], points: { 目标: [a[0] + b[0], a[1] + b[1]], 出发: [0, 0] } }, ["图.add 1"]).objs.get("图"), K = o.g.pick;
    assert(K && Object.keys(K).length >= 4, "没有挑过位置");
    const R = shot(film(o.spec, ["图.add 1"]), END), T = R.texts.filter(x => /^(小王|小李|目标|出发|合力|合起来) /.test(x.s)).map(x => ({ s: x.s, x0: x.x0, x1: x.x1, y0: x.y - x.h * 0.4, y1: x.y + x.h * 0.4 }));
    const dots = [a, b, [0, 0], [a[0] + b[0], a[1] + b[1]]].map(p => [o.g.R.x(p[0]), o.g.R.y(p[1])]);
    for (const [k, t] of T.entries()) { all++; if (dots.some(([x, y]) => x > t.x0 - 3 && x < t.x1 + 3 && y > t.y0 - 3 && y < t.y1 + 3) || T.some((u, j) => j !== k && u.x0 < t.x1 && u.x1 > t.x0 && u.y0 < t.y1 && u.y1 > t.y0)) hits++; }
  }
  assert(all >= 480 && hits <= all * 0.02, `${all} 个名字里压着的有 ${hits} 个`);
});
it("一格多大那行小字，让开从左下角出发的箭头", () => { const R = shot(film({ is: "space", x: ["", 0, 12.8], y: ["", 0, 6], vectors: { 风力: [8, 0.3], 水流: [0.4, 5] }, add: ["风力", "水流"] }, ["图.add 1"]), END), u = R.texts.find(x => x.s.startsWith("一格")), [x, y] = [R.o.g.R.x(0), R.o.g.R.y(0)]; assert(u, R.all); assert(x < u.x1 - 40 || R.o.g.corner, "这个例子没压到，白测了"); assert(R.o.g.corner > 0 && !(x > u.x0 - 10 && x < u.x1 + 10 && Math.abs(y - u.y) < 20), "压在出发点上了"); });
it("斜坡抬到几度，拆出来的名字都不盖住度数，“沿着斜面”不压坡线，横竖屏都是", () => {
  for (const [w, h] of [[0, 0], [700, 780]]) {
    const f = film(Object.assign({}, RAMP, { split: { 重力: 15 }, slope: 15 }, w ? { w, h } : {}), ["图.split 1", "图.slope 35"]);
    for (let t = 0; t <= f.total; t += 0.2) {
      const R = shot(f, t), o = R.o, up = o.tr.split.at(t), z = LE.kit.num(o.tr.slope.at(t), 1) + "°", d = R.texts.find(x => x.s === z), box = x => [x.x0, x.x1, x.y - x.h * 0.4, x.y + x.h * 0.4];
      if (up < 0.9 || !d) continue;
      const [a0, a1, b0, b1] = box(d);
      for (const x of R.texts.filter(x => /^(沿着斜面|压着斜面|摩擦|重力) /.test(x.s))) { const [c0, c1, d0, d1] = box(x); assert(!(c0 < a1 && c1 > a0 && d0 < b1 && d1 > b0), `${w ? "竖" : "横"}屏 ${z}：“${x.s}”盖住了度数`); }
      const k = R.texts.find(x => x.s.startsWith("沿着斜面")), th = o.tr.slope.at(t) * rad, X = o.g.R.x(0) + 46 * Math.sin(th), Y = o.g.R.y(0) + 46 * Math.cos(th), line = x => Y - (x - X) * Math.tan(th); // 坡线：箱子中心往坡面退 46
      assert(k.y + k.h * 0.4 < line(k.x1) + 6, `${w ? "竖" : "横"}屏 ${z}：“沿着斜面”压在坡线上`);
    }
  }
});
it("讲到一半，名字不会跳", () => { const f = film(Object.assign({ points: { 目标: [4, 1.5] } }, TWO), ["图.add 1"]); let last = null; for (let t = 0; t < 8; t += 1 / 30) for (const w of ["降价", "加服务", "目标"]) { const x = shot(f, t).texts.find(x => x.s.startsWith(w)); if (last && last[w] && x) assert(Math.hypot(x.x0 - last[w][0], x.y - last[w][1]) < 4, `${w} 在 ${t.toFixed(2)} 秒跳了一下`); (last = last || {})[w] = x && [x.x0, x.y]; } });
it("不从原点出发：箭头从 from 开始", () => { const f = film({ is: "space", vectors: { 重力: { to: [0, -3], from: [1, 1] }, 拉力: { to: [2, 0], from: [1, 1] } } }), o = f.objs.get("图"), b = o.part.box(o, "重力", END); near(b.x, o.g.R.x(1), 1e-6); near(b.y - b.h / 2 + 12, o.g.R.y(1), 1e-6); });

/* ── 下山 ── */
const HILL = { is: "space", hill: "x^2 + 8*y^2", x: ["一", -5, 5], y: ["二", -3, 3], walk: { from: [4, 2], step: 0.1, times: 20 } };
it("梯度下山：和手推的公式一致 x=4(1-2s)^n，y=2(1-16s)^n", () => { for (const s of [0.02, 0.1, 0.12]) for (const n of [1, 5, 9]) { const f = film(HILL, ["图.step " + s, "图.done " + n]), o = f.objs.get("图"), x = 4 * (1 - 2 * s) ** n, y = 2 * (1 - 16 * s) ** n, b = o.part.box(o, "ball", END); near(b.x, o.g.X(x), 0.02); near(b.y, o.g.Y(y), 0.02); } });
it("步子过了 1/8 就飞出去", () => { has(shot(film(HILL, ["图.step 0.14", "图.done 12"]), END), "飞出去了"); const R = shot(film(HILL, ["图.step 0.12", "图.done 12"]), END); assert(!R.all.includes("飞出去了")); });
it("走到一半的步子，落在两步之间", () => { const o = film(HILL, ["图.done 1.5"]).objs.get("图"), b = o.part.box(o, "ball", END); near(b.x, o.g.X((3.2 + 2.56) / 2), 0.02); });
it("谷底：挪到 (1,-1) 也找得准；两个坑挑更深的", () => { const o = film(Object.assign({}, HILL, { hill: "(x-1)^2 + 3(y+1)^2" })).objs.get("图"); near(o.g.low.x, 1, 1e-3); near(o.g.low.y, -1, 1e-3); const p = film(Object.assign({}, HILL, { hill: "(x^2-4)^2/8 + 0.6x + y^2" })).objs.get("图"); assert(p.g.low.x < -2); });
it("等高线：x²+y² 的每一圈都是正圆，半径对", () => { const o = film(Object.assign({}, HILL, { hill: "x^2+y^2", y: ["二", -5, 5] })).objs.get("图"), k = o.g.X(1) - o.g.X(0); for (const L of o.g.L.slice(0, 5)) for (const c of L.C) { assert(c.close); for (const p of c.c) near(Math.hypot(p[0] - o.g.X(0), p[1] - o.g.Y(0)) / k, Math.sqrt(L.v), 0.02); } });
it("算式：漏写乘号、平方号、开头的负号都认", () => { const at = s => film(Object.assign({}, HILL, { hill: s })).objs.get("图").g.F(2, 3); near(at("x² + 8y^2"), 76); near(at("-x^2 + 2*x*y"), 8); near(at("2(x+y)"), 10); near(at("(x-1)(y-1)"), 2); });

/* ── 立体 ── */
const BOX = { is: "solid", vectors: { 甲: [2, 0, 0], 乙: [0.5, 1.5, 0], 丙: [0.3, 0.4, 1.6] }, box: ["甲", "乙", "丙"] };
it("体积：和沙路法则一致，反手时行列式是负的", () => { for (const [a, b, c] of [[[2, 0, 0], [0.5, 1.5, 0], [0.3, 0.4, 1.6]], [[1, 2, 0], [2, 1, 1], [0, 1, 3]], [[0, 1, 0], [1, 0, 0], [0, 0, 2]]]) { const d = a[0] * b[1] * c[2] + b[0] * c[1] * a[2] + c[0] * a[1] * b[2] - c[0] * b[1] * a[2] - b[0] * a[1] * c[2] - a[0] * c[1] * b[2], R = shot(film({ is: "solid", vectors: { 甲: a, 乙: b, 丙: c }, box: true }), END); has(R, "体积 " + LE.kit.num(Math.abs(d))); has(R, "行列式 " + LE.kit.num(d)); } });
it("压扁：体积归零；走到一半是一半", () => { const f = film(BOX, ["图.flat 1 in 2"]), k = f.objs.get("图").tr.flat.k[1]; has(shot(f, (k.a + k.b) / 2), "体积 2.4"); has(shot(f, END), "体积 0"); has(shot(f, END), "压扁了"); });
it("遮挡：每条边另用一招判断看不看得见（中点往眼睛走，一步步试撞没撞进箱子），画成虚线的正好就是那几条", () => {
  const A = [2, 0, 0], B = [0.5, 1.5, 0], C = [0.3, 0.4, 1.6], add = (...L) => [0, 1, 2].map(i => L.reduce((a, v) => a + v[i], 0)), mul = (v, k) => v.map(x => x * k);
  for (const a of [10, 28, 75, 130, 200, 290, 340]) {
    const R = shot(film(Object.assign({}, BOX, { look: a })), END), P = R.o.part.eye(R.o, END), d = [-Math.cos(25 * rad) * Math.sin(a * rad), -Math.cos(25 * rad) * Math.cos(a * rad), Math.sin(25 * rad)];
    near(Math.hypot(P(d)[0] - P([0, 0, 0])[0], P(d)[1] - P([0, 0, 0])[1]), 0, 1e-6, "看过去的方向应当缩成一个点");
    const into = p => { const w = p[2] / 1.6, v = (p[1] - 0.4 * w) / 1.5, u = (p[0] - 0.5 * v - 0.3 * w) / 2; return [u, v, w].every(k => k > 0.001 && k < 0.999); };
    const want = []; let hid = 0;
    for (const [i, j, k] of [[A, B, C], [B, C, A], [C, A, B]]) for (const u of [0, 1]) for (const w of [0, 1]) { const b = add(mul(j, u), mul(k, w)), m = add(b, mul(i, 0.5)); let back = false; for (let s = 0.01; s < 4; s += 0.01) if (into(add(m, mul(d, s)))) back = true; if (back) hid++; if (back && u + w) want.push([P(b), P(add(b, i))]); }
    const got = R.lines.filter(l => l.dash && l.w === 3); assert.equal(hid, 3, "看不见的边"); assert.equal(got.length, want.length, "转到 " + a + " 度");
    for (const [m, n] of want) assert(got.some(l => { const e = l.pts[l.pts.length - 1], q = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]) < 1; return (q(l.pts[0], m) && q(e, n)) || (q(l.pts[0], n) && q(e, m)); }), "虚线画错了边，转到 " + a);
  }
});
it("抬高一刀切开：2 分干净，4.2 混着；抬到一半高度也是一半", () => { const s = { is: "solid", rings: { 里圈: 0.8, 外圈: 2 }, lift: "x^2+y^2", cut: 2 }; has(shot(film(s, ["图.lift 1"]), END), "分干净了"); has(shot(film(s, ["图.lift 1", "图.cut 4.2"]), END), "还混着"); has(shot(film(s), END), "还混着"); });
it("三维的点压到地上", () => { const f = film({ is: "solid", points: { 小王: [80, 60, 70], 小李: [60, 90, 40], 小赵: [90, 85, 95] } }, ["图.flat 1"]), o = f.objs.get("图"); assert.deepEqual(errs(f), []); near(o.part.high(o, [80, 60, 70], END)[2], 0); });

/* ── 一根轴 ── */
const AXIS = { is: "axis", x: ["波长", 380, 750, "纳米"], cuts: { 黄绿的界: 570 }, names: ["绿", "黄"], items: { 柠檬: 575, 青柠: 545 } };
it("切口过了柠檬，柠檬换格子，钉子不动", () => { const f = film(AXIS, ["图.黄绿的界 590"]), o = f.objs.get("图"); has(shot(f, 0), "黄 · 1 个"); has(shot(f, END), "黄 · 0 个"); has(shot(f, END), "绿 · 2 个"); near(o.part.box(o, "柠檬", 0).x, o.part.box(o, "柠檬", END).x); });
it("换格子的路上：份量加起来总是 1，停下来非此即彼，真有走到半路的一刻", () => { const f = film(AXIS, ["图.黄绿的界 590 in 2"]), o = f.objs.get("图"); let half = 0; for (let t = 0; t < f.total; t += 0.02) for (const e of o.part.now(o, t).I) { near(e.w.reduce((a, b) => a + b), 1, 1e-9); if (e.w[0] > 0.1 && e.w[0] < 0.9) half++; } assert(half > 3); for (const e of o.part.now(o, END).I) assert(e.w.every(v => v === 0 || v === 1)); });
it("两刀拧过了头，段还是从左到右算", () => { const s = Object.assign({}, AXIS, { cuts: { 甲刀: 500, 乙刀: 600 }, names: ["左", "中", "右"] }), f = film(s, ["图.甲刀 650"]); assert.deepEqual(errs(f), []); has(shot(f, END), "左 · 2 个"); });

/* ── 传数、接线 ── */
const rd = (spec, acts) => { const f = film(spec, acts), o = f.objs.get("图"); return o.part.reads(o, END); };
it("传出去的数：和手算的一致", () => {
  near(rd({ is: "space", ...AX, cloud: { n: 40, r: 0.3 } }, ["图.r 0.9"]).相关系数, 0.9);
  const v = rd({ is: "space", vectors: { 数学: [3, 4], 物理: [4, 3] }, angle: ["数学", "物理"] }); near(v.点积, 24); near(v.余弦, 0.96); near(v.夹角, Math.acos(0.96) / rad, 1e-9); near(v["数学.x"], 3);
  const m = rd({ is: "space", vectors: { 横边: [1, 0] }, to: [[2, 1], [1, 3]] }, ["图.go 1"]); near(m.行列式, 5); near(m["横边.x"], 2); near(m["横边.y"], 1);
  const r = rd(RAMP, ["图.slope 40"]); near(r.沿斜面, 10 * Math.sin(40 * rad)); near(r.压斜面, 10 * Math.cos(40 * rad)); near(r.最大摩擦, 5 * Math.cos(40 * rad)); near(r.摩擦, r.最大摩擦);
  near(rd({ is: "space", vectors: { 甲力: [3, 0], 乙力: [0, 4] }, add: ["甲力", "乙力"] }).合力, 5);
  const z = rd(ZONE, ["图.goal 1"]); near(z.最优值, 22, 1e-4); near(z.赚的钱, 22, 1e-4); near(z.最优x, 2, 1e-3); near(z.最优y, 3, 1e-3);
  const h = rd(HILL, ["图.done 3"]); near(h.此刻高度, (4 * 0.8 ** 3) ** 2 + 8 * (2 * 0.6 ** 3) ** 2, 1e-3); near(h.谷底高度, 0, 1e-6); // y 每步乘 1-16×0.1=-0.6，平方后正负号没了
  const b = rd(BOX); near(b.体积, 4.8); near(b.底面积, 3); near(b.高, 1.6); near(rd(BOX, ["图.flat 1"]).体积, 0);
  assert.deepEqual(rd(AXIS, ["图.黄绿的界 590"]), { 绿: 2, 黄: 0 });
  assert.equal(rd({ is: "solid", rings: { 里圈: 0.8, 外圈: 2 }, lift: "x^2+y^2", cut: 2 }, ["图.lift 1"])["外圈.上面"], 26);
});
const pair = (nodes, lines, feeds, acts, more) => LE.compile({ title: "试", one: "试", scenes: [Object.assign({ title: "试", asks: "行吗？", sketch: { rows: [Object.keys(nodes).join(" ")], nodes, lines }, feeds, beats: [{ say: "看这张图，慢慢变过去，停一会儿再说。", on: { "看": acts }, hold: 6 }] }, more)] });
it("散点的 r 传给箭头：夹角一路跟着，差不过一丝", () => {
  const f = pair({ 散点: { is: "space", ...AX, cloud: { n: 40, r: 0 } }, 箭头: { is: "space", vectors: { 数学: [1, 0], 物理: [0, 1] }, angle: ["数学", "物理"] } }, ["散点.相关系数 -> 箭头.物理"], { "箭头.物理.turn": "acos(散点.相关系数)*180/pi" }, ["散点.r 0.8 in 2"]), [a, b] = ["散点", "箭头"].map(k => f.objs.get(k));
  assert.deepEqual(errs(f), []); let mid = 0;
  for (let t = 0; t < f.total; t += 0.05) { const r = a.tr.r.at(t); near(b.part.reads(b, t).余弦, r, 1e-9); if (r > 0.2 && r < 0.6) mid++; }
  assert(mid > 3);
});
it("传来的数会变大：取景早早留好地方，箭头不出框", () => { const f = pair({ 山坡: HILL, 箭头: { is: "space", vectors: { 高度: [1, 0] } } }, ["山坡 -> 箭头"], { "箭头.高度.len": "山坡.此刻高度" }, ["山坡.done 12"]), o = f.objs.get("箭头"); assert.deepEqual(errs(f), []); near(o.tr["高度.len"].at(0), 48, 1e-6); for (let t = 0; t < f.total; t += 0.2) { const b = o.part.box(o, "高度", t); assert(Math.abs(b.x) + b.w / 2 <= o.g.w / 2 + 14, "第 " + t + " 秒出了框"); } });
it("线接在里面的一格上：取景仍按整节课算，后来伸长的箭头不出框", () => { for (const [spec, k, act] of [[{ is: "space", vectors: { 推力: [1, 0] } }, "推力", "图一.推力 9 4"], [{ is: "solid", vectors: { 推力: [1, 0, 0] } }, "推力", "图一.推力 5 4 6"]]) { const f = pair({ 图一: spec, 原因: "为什么" }, [`图一.${k} -> 原因`], {}, [act]), o = f.objs.get("图一"), b = o.part.box(o, k, END); assert.deepEqual(errs(f), []); assert(Math.abs(b.x) + b.w / 2 <= o.g.w / 2 && Math.abs(b.y) + b.h / 2 <= o.g.h / 2, JSON.stringify(b)); } });
it("线接到箭尖：plug 和坐标换算出来的是同一点", () => { const o = film({ is: "space", vectors: { 推力: [2, 1] } }).objs.get("图"), p = o.part.plug(o, "推力", END); near(p.x, o.g.R.x(2)); near(p.y, o.g.R.y(1)); });
it("台词里叫得出的中文，动作和线也认", () => { assert.deepEqual(errs(film(HILL, ["mark 图.谷底", "show 图.最陡"])), []); assert.deepEqual(errs(film(ZONE, ["mark 图.最优"])), []); assert.deepEqual(errs(film(BOX, ["mark 图.体积"])), []); assert.deepEqual(errs(pair({ 山坡: HILL, 还剩: { t: "还剩" } }, ["山坡.此刻高度 -> 还剩", "山坡.谷底 -> 还剩"], { "还剩.n": "山坡.此刻高度" }, ["山坡.done 3"])), []); });

/* ── 写错了要说得出来 ── */
const wrong = (name, spec, re, acts) => it("报错：" + name, () => { const f = film(spec, acts), e = errs(f); assert(e.some(m => re.test(m)), "没报出来，报的是：" + e.join("；")); for (const t of [0, 1, END]) shot(f, t); });
wrong("平面没写轴名", { is: "space", points: { 甲: [1, 2] } }, /x 没写它量的是什么/);
wrong("点在轴外面", { is: "space", ...AX, points: { 甲: [130, 2] } }, /130.*外面/);
wrong("把点挪出去", MAP, /外面/, ["图.窗口店.x 90"]);
wrong("点写成一个数", { is: "space", ...AX, points: { 甲: 3 } }, /两个数/);
wrong("象限写了三个", Object.assign({}, MAP, { quads: ["一", "二", "三"] }), /四个名字/);
wrong("字段名写错", { is: "space", vector: { 甲: [1, 0] } }, /不认识“vector”/);
wrong("r 超过 1", { is: "space", ...AX, cloud: { n: 30, r: 1.5 } }, /-1 到 1/);
wrong("不等式没有 <=", { is: "space", ...AX, regions: { 钱够: "3x+2y" } }, /看不懂/);
wrong("goal 没有区域", { is: "space", ...AX, points: { 甲: [1, 1] }, goal: "x+y" }, /regions/);
wrong("矩阵写成一行", { is: "space", vectors: { 甲: [1, 0] }, to: [1, 0, 0, 1] }, /两行两列/);
wrong("零向量", { is: "space", vectors: { 甲: [0, 0] } }, /没有方向/);
wrong("angle 点错名", { is: "space", vectors: { 甲: [1, 0] }, angle: ["甲", "丙"] }, /有的是：甲/);
wrong("压扁的矩阵转不了轴", { is: "space", vectors: { 甲: [1, 0] }, to: [[1, 2], [1, 2]], view: "axes", go: 1 }, /转不过去/);
wrong("split 点错名", Object.assign({}, RAMP, { split: { 动力: 30 } }), /split 写成/);
wrong("label 写错", { is: "space", vectors: { 甲: [1, 0] }, label: "坐标" }, /"xy"/);
wrong("add 只写一个", { is: "space", vectors: { 甲: [1, 0] }, add: ["甲"] }, /两个以上/);
wrong("hill 算不出数", Object.assign({}, HILL, { hill: "a^2 + b" }), /算不出数/);
wrong("出发点在图外", Object.assign({}, HILL, { walk: { from: [9, 9] } }), /图外面/);
wrong("没写从哪走", Object.assign({}, HILL, { walk: { step: 0.1 } }), /从哪儿出发/);
wrong("立体的向量写成两个数", { is: "solid", vectors: { 甲: [1, 0] } }, /三个数/);
wrong("box 少一个", { is: "solid", vectors: { 甲: [1, 0, 0], 乙: [0, 1, 0] }, box: ["甲", "乙"] }, /三个向量/);
wrong("lift 的点写成三个数", { is: "solid", points: { 里圈: [[1, 0, 0]] }, lift: "x^2" }, /两个数/);
wrong("立体是空的", { is: "solid" }, /什么都没有/);
wrong("names 少一个", Object.assign({}, AXIS, { names: ["绿"] }), /2 段/);
wrong("切在轴外", Object.assign({}, AXIS, { cuts: { 界: 900 } }), /超出了/);
wrong("动作里部位写错", MAP, /没有叫 奶茶店/, ["mark 图.奶茶店"]);
wrong("旋钮写错", MAP, /没有 presss 旋钮/, ["图.presss 1"]);

/* ── 样课 ── */
const LESSONS = {
  map: {"title":"谁才是你的对手","one":"在一根轴上挨着的，换一根轴可能隔得最远","scenes":[{"title":"奶茶店","asks":"价格差不多的店，就是对手吗？","stage":{"图":{"is":"space","t":"学校门口的奶茶店","x":["一杯多少钱",0,40,"元"],"y":["坐着舒服不舒服",0,10],"points":{"窗口店":[12,2],"街角店":[15,3],"书吧":[14,8.5],"连锁店":{"at":[24,5],"r":40},"咖啡馆":[33,9]},"quads":["贵，能久坐","便宜，能久坐","便宜，拿了就走","贵，拿了就走"]}},"beats":[{"say":"五家店，按价格和舒服程度摆开。"},{"say":"只看一杯多少钱，全压到这根轴上。","on":{"只看":"图.press 1"}},{"say":"窗口店和书吧挤到了一起，像是死对头。","on":{"窗口店":"mark 图.书吧"}},{"say":"放回来，书吧其实在便宜，能久坐那一格。","on":{"放回来":"图.press 0"}},{"say":"窗口店要是装修一下，挪上去，才真的抢书吧的客人。","on":{"挪上去":"图.窗口店 13 8"}},{"say":"换一根轴压，看坐着舒服不舒服。","on":{"换一根":"图.press.y 1"}}]}]},
  cloud: {"title":"相关和主成分","one":"r 是这团点有多扁","scenes":[{"title":"r","asks":"相关系数到底在说什么？","stage":{"图":{"is":"space","x":["数学分",0,100],"y":["物理分",0,100],"cloud":{"n":80,"r":0}}},"beats":[{"say":"先看毫不相干的样子，这些点是一团圆。"},{"say":"相关系数往上拧到零点九，圆压扁了。","on":{"往上拧":"图.r 0.9"}},{"say":"拧到负的，就往另一边倒。","on":{"负的":"图.r -0.7"}},{"say":"回到零点八。压到一条横线上，丢了一半。","on":{"回到":"图.r 0.8","压到":"图.press.to 0"}},{"say":"把线转一转，转到散得最开的方向。","on":{"转一转":"图.press.turn 45"}},{"say":"再转过头，全挤成一团。","on":{"再转":"图.press.turn 135"}}]},{"title":"真数据","asks":"真数据也行吗？","stage":{"图二":{"is":"space","t":"十个同学","x":["每天练几分钟"],"y":["进步几分"],"cloud":[[10,2],[20,3],[25,6],[30,5],[40,9],[45,7],[50,12],[60,11],[70,15],[80,14]]}},"beats":[{"say":"十个同学，椭圆是引擎算的。"},{"say":"直接找散得最开的方向。","on":{"直接":"图二.press.to best"}}]}]},
  vec: {"title":"矩阵在干什么","one":"行列式就是面积变成几倍","scenes":[{"title":"剪切","asks":"矩阵四个数在干什么？","stage":{"图":{"is":"space","t":"一块布被扯斜了","vectors":{"甲":[1,0],"乙":[0,1]},"to":[[2,1],[0,1]],"eigen":true}},"beats":[{"say":"先看没动的样子，一格就是一格。"},{"say":"把网格扯过去，甲和乙都换了地方。","on":{"扯过去":"图.go 1"}},{"say":"行列式是二，面积变成两倍。"},{"say":"有两条线，方向不变，只是伸缩。"},{"say":"把右下角拧到负的，整张翻面。","on":{"拧到":"图.to.d -1"}},{"say":"拧到两列一个方向，压成一条线。","on":{"拧到":"图.to 2 1 2 1"}}]},{"title":"旋转","asks":"点动和轴动是一回事吗？","stage":{"图二":{"is":"space","vectors":{"甲":[2,0.5]},"to":[[0.866,-0.5],[0.5,0.866]]}},"beats":[{"say":"转三十度，东西在动。","on":{"转":"图二.go 1"}},{"say":"换个看法，东西没动，是轴往回转了三十度。读数一模一样。","on":{"换个":"图二.view 1"}}]},{"title":"夹角","asks":"余弦是什么？","stage":{"图三":{"is":"space","vectors":{"数学":[3,0],"物理":{"at":[2.6,1.5],"tint":"flow"}},"angle":["数学","物理"]}},"beats":[{"say":"夹角三十度。"},{"say":"夹角拧到零，余弦是一。","on":{"拧到":"图三.物理.turn 0"}},{"say":"夹角拧到一百二十度，余弦变负了。","on":{"拧到":"图三.物理.turn 120"}},{"say":"直接写坐标也行。","on":{"直接":"图三.物理 1 2"}}]}]},
  hill: {"title":"下山","one":"步子大了会来回撞墙","scenes":[{"title":"下山","asks":"照着最陡的方向走，怎么会走成之字？","stage":{"图":{"is":"space","t":"蒙着眼下山","hill":"x^2 + 8y^2","x":["参数一",-5,5],"y":["参数二",-3,3],"walk":{"from":[4,2],"step":0.02,"times":30}}},"beats":[{"say":"等高线一圈圈，越往里越低，谷底在正中间。"},{"say":"步子小，稳稳往下走，可是很慢。","on":{"稳稳":"图.done 20"}},{"say":"步子拧大到零点一一，左右来回撞，走成了之字。","on":{"拧大":"图.step 0.11"}},{"say":"脚下最陡的方向，不是谷底的方向。","on":{"最陡":["show 图.slope","图.done 1"]}},{"say":"再大一点，每一步都越过去，越走越高，飞出去了。","on":{"再大":["hide 图.slope","图.step 0.13"],"越过去":"图.done 9"}},{"say":"带上一点惯性呢。","on":{"带上":["图.step 0.06","图.momentum 0.6","图.done 20"]}}]},{"title":"两个坑","asks":"会不会掉进小坑里？","stage":{"图二":{"is":"space","hill":"(x^2-4)^2/8 + 0.6x + y^2","x":["往哪边走",-3.4,3.4],"y":["另一个方向",-2,2],"walk":{"from":[0.8,1.6],"step":0.08,"times":40}}},"beats":[{"say":"左右各有一个坑，左边更深。"},{"say":"从右边出发，就掉进右边的小坑。","on":{"出发":"图二.done 40"}}]}]},
  zone: {"title":"开奶茶店","one":"最好的那个点，总在角上","scenes":[{"title":"开店","asks":"钱和人手都有限，做几杯哪种最赚？","stage":{"图":{"is":"space","t":"今天做多少","x":["奶茶",0,8,"桶"],"y":["果茶",0,8,"桶"],"regions":{"钱够":"3*x + 2*y <= 12","人手够":"x + 2*y <= 8"},"goal":{"赚的钱":"5*x + 4*y"},"points":{"贪心":[6,5]}}},"beats":[{"say":"先只看钱够不够。","on":{"^":"hide 图.人手够"}},{"say":"人手够不够，又切掉一块。绿的才是两样都满足的。","on":{"又切掉":"show 图.人手够"}},{"say":"赚的钱一样多的点连成一条线，往外推。","on":{"往外推":"图.goal 0.5"}},{"say":"推到最后碰到的角，就是最优。","on":{"推到":"图.goal 1"}},{"say":"多请半个人，人手够的线往外挪，最优也跟着挪。","on":{"往外挪":"图.limit.人手够 11"}},{"say":"钱砍到一半。","on":{"砍到":"图.limit.钱够 6"}}]},{"title":"圆","asks":"圆和直线也能切吗？","stage":{"图二":{"is":"space","x":["横",-3,3],"y":["竖",-3,3],"regions":{"圆里":"x^2 + y^2 <= 4","右上边":"x + y >= 1","不太高":"y<=1.5"}}},"beats":[{"say":"圆里、右上边和不太高，三样都满足的是绿的那块。"}]}]},
  force: {"title":"箱子什么时候滑下去","one":"坡越陡，重力分给下滑的那截越长","scenes":[{"title":"斜坡","asks":"坡抬到多陡，箱子才会滑？","stage":{"图":{"is":"space","t":"木板上的箱子","vectors":{"重力":[0,-10]},"split":{"重力":15},"slope":15,"grip":0.5,"unit":"牛"}},"beats":[{"say":"箱子放在斜坡上，重力笔直往下。"},{"say":"把它拆成两截，一截沿着斜面，一截压着斜面。","on":{"拆成":"图.split 1"}},{"say":"坡抬高到二十五度，沿着斜面那截变长。","on":{"抬高":"图.slope 25"}},{"say":"抬到三十五度，摩擦拉不住了。","on":{"抬到":"图.slope 35"}}]},{"title":"合力","asks":"两个人斜着拉，力气去哪了？","stage":{"图二":{"is":"space","vectors":{"小王":[4,1],"小李":[2,3]},"add":["小王","小李"],"unit":"牛"}},"beats":[{"say":"小王往右拉，小李往上拉。"},{"say":"把小李那根搬到小王的尖上。","on":{"搬到":"图二.add 0.55"}},{"say":"从头连到尾，就是合力。","on":{"从头":"图二.add 1"}}]},{"title":"一条线","asks":"对着干呢？","stage":{"图三":{"is":"space","vectors":{"推力":[6,0],"摩擦":[-4,0]},"add":["推力","摩擦"]}},"beats":[{"say":"推力往右，摩擦往左。"},{"say":"拼起来只剩一小截。","on":{"拼起来":"图三.add 1"}},{"say":"摩擦要是一样大。","on":{"一样大":"图三.摩擦 -6 0"}}]}]},
  solid: {"title":"立体","one":"体积没了就是行列式为零","scenes":[{"title":"体积","asks":"三阶行列式算的是什么？","stage":{"图":{"is":"solid","t":"三根棍子撑起一个箱子","vectors":{"甲":[2,0,0],"乙":[0.5,1.5,0],"丙":[0.3,0.4,1.6]},"box":["甲","乙","丙"]}},"beats":[{"say":"三根棍子撑起一个斜箱子，体积四点八。"},{"say":"慢慢转过来看。","on":{"转过来":"图.look -40"}},{"say":"把丙压进底面，体积就没了。","on":{"压进":"图.flat 1"}},{"say":"放回来，再把丙拧到下面去。","on":{"放回来":"图.flat 0","拧到":"图.丙 0.3 0.4 -1"}}]},{"title":"升维","asks":"平面上分不开，怎么办？","stage":{"图二":{"is":"solid","rings":{"里圈":0.8,"外圈":2},"lift":"x^2 + y^2","cut":2}},"beats":[{"say":"里圈和外圈，在平面上画一条直线，怎么都分不开。"},{"say":"按离中心多远，把每个点抬高。","on":{"抬高":"图二.lift 1"}},{"say":"这时候切一刀就分开了。","on":{"切一刀":"show 图二.cut"}},{"say":"切高了，就混进来了。","on":{"切高了":"图二.cut 4.2"}},{"say":"转一圈看看。","on":{"转一圈":["图二.look 110","图二.cut 2"]}}]},{"title":"三个分数","asks":"三门课怎么看？","stage":{"图三":{"is":"solid","x":["语文"],"y":["数学"],"z":["英语"],"points":{"小王":[80,60,70],"小李":[60,90,40],"小赵":[90,85,95]}}},"beats":[{"say":"小王、小李、小赵，三门课的位置。"},{"say":"压到地上，英语就看不见了。","on":{"压到":"图三.flat 1"}}]}]},
  axis: {"title":"类是人切的","one":"东西没动，是切口动了","scenes":[{"title":"颜色","asks":"绿和黄的界线在哪？","stage":{"图":{"is":"axis","t":"可见光","x":["波长",380,750,"纳米"],"cuts":{"绿的起点":495,"黄绿的界":570},"names":["紫蓝","绿","黄红"],"items":{"蓝莓":450,"青柠":545,"柠檬":575,"橘子":600,"草莓":650}}},"beats":[{"say":"光的波长是连着的，本来没有格子。"},{"say":"把黄绿的界往右挪，柠檬就成了绿的。","on":{"往右挪":"图.黄绿的界 588"}},{"say":"柠檬自己一点没变。"}]},{"title":"及格线","asks":"差一分差在哪？","stage":{"图二":{"is":"axis","x":["分数",0,100,"分"],"cuts":{"及格线":60},"names":[{"t":"不及格","tint":"bad"},{"t":"及格","tint":"ok"}],"items":[32,41,48,55,57,58,59,59,60,61,63,66,70,71,75,78,82,88,93]}},"beats":[{"say":"一条及格线，切成两拨人。"},{"say":"及格线往下挪五分，一下子多了好几个及格。","on":{"往下挪":"图二.及格线 55"}}]}]},
  side: {"title":"相关系数，凭什么是夹角的余弦","one":"同一个数，两副面孔","scenes":[{"title":"两副面孔","asks":"相关系数怎么会是个余弦？","sketch":{"rows":["散点 箭头"],"nodes":{"散点":{"is":"space","x":["数学分",0,100],"y":["物理分",0,100],"cloud":{"n":60,"r":0}},"箭头":{"is":"space","vectors":{"数学":[1,0],"物理":[0,1]},"angle":["数学","物理"]}}},"knobs":{"相关程度":{"from":-1,"to":1,"at":0,"step":0.1,"drives":{"散点.r":"x","箭头.物理.turn":"acos(x)*180/pi"}}},"beats":[{"say":"左边是六十个学生的分数，右边是两根箭头。"},{"say":"相关系数拧到零点九，椭圆扁了，夹角也收小了。","on":{"拧到":"相关程度 0.9"}},{"say":"拧到负的零点八，箭头张得更开。","on":{"拧到":"相关程度 -0.8"}},{"say":"你自己拧拧看。","try":"相关程度 拖到最左边看看"}]},{"title":"别的","asks":"并排放得下吗？","sketch":{"rows":["变形 下山"],"nodes":{"变形":{"is":"space","vectors":{"a":[1,0],"b":[0,1]},"to":[[1,1],[0,2]],"go":1},"下山":{"is":"space","hill":"x^2 + 4*y^2","x":["左右",-5,5],"y":["前后",-3,3],"walk":{"from":[4,2],"step":0.2,"times":12},"done":12}}},"beats":[{"say":"矩阵和谷底，摆在一起。"}]},{"title":"再别的","asks":"立体呢？","sketch":{"rows":["箱子 分层"],"nodes":{"箱子":{"is":"solid","vectors":{"a":[2,0,0],"b":[0,2,0],"c":[1,0,2]},"box":["a","b","c"]},"分层":{"is":"axis","x":["花了多少",0,1000,"元"],"cuts":{"大客户线":500},"names":["小客户","大客户"],"items":{"老王":120,"老李":480,"老赵":520,"老孙":900}}}},"beats":[{"say":"体积和大客户线，摆在一起。"}]},{"title":"再再别的","asks":"力和区域呢？","sketch":{"rows":["斜坡 开店"],"nodes":{"斜坡":{"is":"space","vectors":{"重力":[0,-10]},"split":{"重力":30},"slope":30,"grip":0.8,"unit":"牛"},"开店":{"is":"space","x":["奶茶",0,8],"y":["果茶",0,8],"regions":{"钱够":"3x+2y<=12","人手够":"x+2y<=8"},"goal":{"赚的钱":"5x+4y"}}}},"beats":[{"say":"重力和钱够不够，摆在一起。","on":{"重力":"斜坡.split 1","钱够":"开店.goal 1"}},{"say":"停一会儿。"}]},{"title":"再再再别的","asks":"点图和升维呢？","sketch":{"rows":["店铺 两圈"],"nodes":{"店铺":{"is":"space","x":["一杯多少钱",0,40,"元"],"y":["坐着舒服",0,10],"points":{"窗口店":[12,2],"书吧":[14,8.5],"连锁店":[24,5]},"quads":["贵又舒服","便宜舒服","便宜凑合","贵还凑合"]},"两圈":{"is":"solid","rings":{"里圈":0.8,"外圈":2},"lift":"x^2+y^2","cut":2}}},"beats":[{"say":"书吧和里圈，摆在一起。","on":{"书吧":"店铺.press 1","里圈":"两圈.lift 1"}},{"say":"停一会儿。"}]}]},
  feed: {"title":"把数接出去","one":"前面一动，后面跟着动","scenes":[{"title":"散点接箭头","asks":"相关系数怎么变成夹角？","sketch":{"rows":["散点 箭头"],"nodes":{"散点":{"is":"space","x":["数学分",0,100],"y":["物理分",0,100],"cloud":{"n":60,"r":0}},"箭头":{"is":"space","vectors":{"数学":[1,0],"物理":[0,1]},"angle":["数学","物理"]}},"lines":["散点.相关系数 -> 箭头.物理 : 反余弦"]},"feeds":{"箭头.物理.turn":"acos(散点.相关系数)*180/pi"},"beats":[{"say":"左边一团散点，右边两根箭头垂直。"},{"say":"散点收紧，箭头也跟着靠拢。","on":{"收紧":"散点.r 0.9"},"hold":2}]},{"title":"开店","asks":"最多赚多少？","sketch":{"rows":["开店 赚到","_ 原因"],"nodes":{"开店":{"is":"space","x":["奶茶",0,8,"桶"],"y":["果茶",0,8,"桶"],"regions":{"钱够":"3x+2y<=12","人手够":"x+2y<=8"},"goal":{"赚的钱":"5x+4y"}},"赚到":{"t":"一天赚","unit":"百元"},"原因":"为什么卡在这儿"},"lines":["开店.最优 -> 赚到","开店.人手够 -> 原因"]},"feeds":{"赚到.n":"开店.最优值"},"beats":[{"say":"把线推到最远，最优的点就出来了。","on":{"推到最远":"开店.goal 1"},"hold":1},{"say":"钱多一点，一天赚的也跟着涨。","on":{"多一点":"开店.limit.钱够 15"},"hold":2},{"say":"卡住它的是人手够不够。","on":{"^":"mark 开店.最优"}}]},{"title":"斜坡","asks":"什么时候滑？","sketch":{"rows":["斜坡 往下拉","_ 摩擦力"],"nodes":{"斜坡":{"is":"space","vectors":{"重力":[0,-10]},"split":{"重力":15},"slope":15,"grip":0.5,"unit":"牛"},"往下拉":{"t":"往下拉","unit":"牛"},"摩擦力":{"t":"最多拉住","unit":"牛"}},"lines":["斜坡.沿着斜面 -> 往下拉","斜坡.摩擦 -> 摩擦力"]},"feeds":{"往下拉.n":"斜坡.沿斜面","摩擦力.n":"斜坡.最大摩擦"},"beats":[{"say":"先把重力拆成两截。","on":{"拆成":"斜坡.split 1"},"hold":1},{"say":"木板抬高，往下拉的越来越大。","on":{"抬高":"斜坡.slope 35"},"hold":2}]},{"title":"箱子","asks":"压扁了还剩多少？","sketch":{"rows":["箱子 分层","装多少 几个"],"nodes":{"箱子":{"is":"solid","vectors":{"长棍":[2,0,0],"宽棍":[0.5,1.5,0],"高棍":[0.3,0.4,1.6]},"box":true},"分层":{"is":"axis","x":["分数",0,100],"cuts":{"及格线":60},"names":["不及格","及格"],"items":[55,58,61,70,80]},"装多少":{"t":"装多少","unit":"升"},"几个":{"t":"过了几个","unit":"人"}},"lines":["箱子.体积 -> 装多少","分层.及格 -> 几个"]},"feeds":{"装多少.n":"箱子.体积","几个.n":"分层.及格"},"beats":[{"say":"箱子压扁，装的越来越少。","on":{"压扁":"箱子.flat 0.7"},"hold":1},{"say":"及格线往下挪，过的人多了。","on":{"往下挪":"分层.及格线 56"},"hold":2}]},{"title":"下山","asks":"还有多高？","sketch":{"rows":["山坡 还剩"],"nodes":{"山坡":{"is":"space","hill":"x^2 + 8*y^2","x":["参数一",-5,5],"y":["参数二",-3,3],"walk":{"from":[4,2],"step":0.02,"times":20}},"还剩":{"t":"还剩多高"}},"lines":["山坡.此刻高度 -> 还剩"]},"feeds":{"还剩.n":"山坡.此刻高度"},"beats":[{"say":"一步步往下走，越走越低。","on":{"往下走":"山坡.done 20"},"hold":2}]}]},
};
/* 参考卡里的每个例子抠出来，配上卡里写到的每一种动作，也得跑得通 */
{
  const md = fs.readFileSync(ROOT + "/references/space.md", "utf8"), J = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map(m => JSON.parse(m[1]));
  const beats = J.pop(), acts = [
    ["图.press 1", "图.press 0", "图.press.y 1", "图.press.y 0", "图.窗口店 13 8"],
    ["图.goal 1", "图.limit.钱够 7"],
    ["图.go 1", "图.to 1 1 0 1", "图.to.d 2", "图.view 1"],
    ["图.split 1", "图.slope 35"],
    ["图.add 1", "图.降价 2 -2"],
    ["图.done 20", "图.step 0.12", "图.momentum 0.5"],
    ["图.look 70", "图.flat 1", "图.flat 0", "图.高棍 0.3 0.4 -1"],
    ["图.lift 1", "图.cut 3", "图.look 70"],
    ["图.黄绿的界 588"],
  ];
  const S = (spec, acts, i) => ({ title: "例" + (i + 1), asks: "跑得通吗？", stage: { 图: spec }, beats: [{ say: "先看看这张图。" }, ...acts.map(a => ({ say: "现在往前走一步，看它怎么变。", on: { "往前": a }, hold: 2 }))] });
  const more = [
    [{ is: "space", x: ["练多久", 0, 90], y: ["进步", 0, 18], cloud: [[10, 2], [20, 3], [25, 6], [30, 5], [40, 9], [45, 7], [50, 12], [60, 11], [70, 15], [80, 14]] }, ["图.press.to best", "图.press.to 35"]],
    [{ is: "space", x: ["数学分", 0, 100], y: ["物理分", 0, 100], cloud: { n: 80, r: 0.2 } }, ["图.r 0.9"]],
    [Object.assign({}, J[1], { "人手够.on": 0, goal: "min 2*x + 3*y" }), ["show 图.人手够", "图.goal 1"]],
    [{ is: "space", vectors: { 数学: [2, 0], 物理: [1, 1.5] }, angle: ["数学", "物理"] }, ["图.物理.turn 30", "图.物理.len 1", "图.物理 1 2"]],
    [{ is: "space", vectors: { 小王: [4, 1], 小李: [2, 3], 重力: { to: [0, -3], from: [1, 1] } }, add: ["小王", "小李"] }, ["图.add 1"]],
    [Object.assign({}, J.find(s => s.hill), { "slope.on": 0 }), ["图.done 3", "show 图.slope"]],
    [{ is: "solid", points: { 小王: [80, 60, 70], 小李: [60, 90, 40] } }, ["图.flat 1"]],
    [{ is: "axis", x: ["分数", 0, 100], cuts: { 及格线: 60 }, names: ["不及格", { t: "及格", tint: "ok" }], items: [55, 58, 61, 70] }, ["图.及格线 55"]],
  ];
  const L = { title: "卡片里的例子", one: "都跑得通", scenes: [{ title: "示范", asks: "谁跟谁抢？", stage: { 图: J[0] }, beats }, ...J.map((s, i) => S(s, acts[i], i)), ...more.map(([s, a], i) => S(s, a, i + J.length))] };
  L.scenes.forEach((s, i) => { const k = "图" + (i + 1); s.stage = { [k]: s.stage.图 }; s.beats.forEach(b => { for (const w in b.on || {}) b.on[w] = b.on[w].replace("图.", k + "."); }); });
  LESSONS.参考卡 = L;
}
/* ── 每份样课：没有 ✗、没有 NaN、字都在框里、部位都点得到 ── */
for (const [n, L] of Object.entries(LESSONS))
  it("样课 " + n, () => {
    for (const tall of [false, true]) {
      const f = LE.compile(L, null, { tall });
      assert.deepEqual(errs(f), []);
      for (const o of f.order.filter(o => ["space", "solid", "axis"].includes(o.is))) {
        for (const k of o.part.spots(o)) { const b = o.part.box(o, k, 1); assert(b && [b.x, b.y, b.w, b.h].every(isFinite), `${o.id}.${k} 给不出盒子`); }
        assert.equal(o.part.box(o, "没这个", 1), null);
        for (let t = o.scene.t0; t < o.scene.t1; t += 0.23) {
          const R = paper();
          for (const a of t < o.scene.t0 + 3 ? [0.1, 0.5, 0.8, 1] : [1]) o.part.draw(R.q, o, t, a, { film: f, t, z: 1, lit: () => 1 });
          if (R.nan) throw new Error(`${o.id} 第 ${t.toFixed(1)} 秒 ${R.nan}`);
          for (const x of R.texts) { assert(x.x0 >= -o.g.w / 2 - 6 && x.x1 <= o.g.w / 2 + 6 && x.y - x.h * 0.55 >= -o.g.h / 2 - 4 && x.y + x.h * 0.55 <= o.g.h / 2 + 4, `${o.id} 第 ${t.toFixed(1)} 秒“${x.s}”画到框外了：横 ${x.x0.toFixed(0)}～${x.x1.toFixed(0)}（框 ${o.g.w / 2}），竖 ${x.y.toFixed(0)}（框 ${o.g.h / 2}）`); }
          for (const [k, v] of Object.entries(o.part.reads(o, t))) assert(isFinite(v), `${o.id} 第 ${t.toFixed(1)} 秒读不出 ${k}`);
          assert(String(o.part.tell(o, t)).length > 5 && !/NaN|undefined/.test(o.part.tell(o, t)), o.part.tell(o, t));
        }
      }
    }
  });
console.log(`${ok + bad} 条，过了 ${ok} 条${bad ? `，没过 ${bad} 条` : ""}`);
process.exit(bad ? 1 : 0);
