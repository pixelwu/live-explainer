/* 代码、内存、对话三样的测试。node test.cjs
 * 能算的数怎么核的：Python 的行为用本机 python3 真跑一遍对（别名、浅拷贝、MRO、属性查找、引用计数、行号先后）；
 * bash 的拆词用本机 bash 真跑一遍对；画面上的位置用几何条件查（箭头不穿过卡片） */
const fs = require("fs"), path = require("path"), vm = require("vm"), { execFileSync } = require("child_process");
const R = path.resolve(__dirname, "../engine") + "/";
const read = f => fs.readFileSync(R + f, "utf8"), all = fs.readdirSync(R).filter(f => /^\d.*\.js$/.test(f)).sort();
const sound = all.filter(f => { try { new vm.Script(read(f)); return true; } catch (e) { console.log("（跳过没写完的 " + f + "）"); return false; } });
fs.writeFileSync(path.join(__dirname, "eng.cjs"), sound.map(read).join("\n") + "\nmodule.exports = globalThis.LE;");
const LE = require("./eng.cjs");
let n = 0, bad = 0;
const ok = (name, x, more = "") => { n++; if (!x) bad++; console.log((x ? "✓ " : "✗ ") + name + (x ? "" : "  " + more)); };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) + " ≠ " + JSON.stringify(b));
const py = src => execFileSync("python3", ["-c", src], { encoding: "utf8" }).trim();
const film = (stage, beats, extra = {}, top = {}) => LE.compile({ title: "试", one: "试", voice: "none", scenes: [Object.assign({ title: "试", asks: "行吗？", stage, beats }, extra)], ...top });
const errs = f => f.issues.filter(i => i.lv === "error").map(i => i.msg), has = (f, re) => f.issues.some(i => re.test(i.msg));
const end = f => f.total - 0.01;
/* 假画布：把所有数都收下来，有 NaN 就记一笔 */
const fake = () => { let nan = 0, calls = 0; const g = new Proxy({ canvas: { width: 1600, height: 900 }, globalAlpha: 1, lineWidth: 1 }, { get: (o, k) => k in o ? o[k] : k === "measureText" ? s => ({ width: String(s).length * 10 }) : k === "createRadialGradient" || k === "createLinearGradient" ? () => ({ addColorStop() {} }) : (...a) => { calls++; if (a.some(x => typeof x === "number" && !isFinite(x))) nan++; }, set: (o, k, v) => { if (typeof v === "number" && !isFinite(v)) nan++; o[k] = v; return true; } }); return { g, get nan() { return nan; }, get calls() { return calls; } }; };
const paint = (f, step = 0.13) => { const c = fake(), q = new LE.Pen(c.g, LE.themes.paper); let threw = ""; for (let t = 0; t < f.total; t += step) for (const o of f.order) try { o.part.draw(q, o, t, o.tr.appear.at(t), { film: f, t, z: 1, lit: () => 1 }); if (o.part.tell) o.part.tell(o, t); } catch (e) { threw = threw || e.stack.split("\n").slice(0, 3).join(" | "); } return { nan: c.nan, calls: c.calls, threw }; };
const clean = (name, f) => { const r = paint(f); ok(name + "：一路画下来没有 NaN、没有抛错", !r.nan && !r.threw && r.calls > 100, `NaN ${r.nan} ${r.threw}`); };

/* —— 自己的几份剧本：零 ✗，一帧帧画得出来 —— */
for (const f of ["A", "B", "C", "D", "c1", "c4", "m1", "m2", "m3", "m4", "s1", "s2", "s3", "mix"]) {
  if (!fs.existsSync(path.join(__dirname, f + ".json"))) continue;
  const L = JSON.parse(fs.readFileSync(path.join(__dirname, f + ".json"), "utf8")); L.voice = "none";
  for (const tall of [false, true]) { const F = LE.compile(L, null, { tall }); eq(`${f}${tall ? "（竖）" : ""} 零 ✗`, errs(F), []); clean(f + (tall ? "（竖）" : ""), F); }
}

/* —— 代码 —— */
{
  const f = film({ 码: { is: "code", lines: ["a = [1, 2]", "b = a", "b.append(3)", "print(a)"], out: { 4: "[1, 2, 3]" } } }, [{ say: "第一行先跑，再跑到第三行。", on: { 先跑: "码.at 1", 跑到: "码.at 3" } }, { say: "最后打印出来。", on: { 打印: "码.at 4" } }]),
    o = f.objs.get("码");
  eq("print(a) 真的打印 " + o.g.out[4], o.g.out[4][0], py("a=[1,2]\nb=a\nb.append(3)\nprint(a)"));
  const r = o.part.run(o, end(f));
  eq("at 一路往下：经过的都算跑过", [r.y, r.L.slice(0, r.j)], [4, [1, 2, 3, 4]]);
  eq("走到第 4 行，屏幕上有一条", o.part.prints(o, r).map(x => x.s), ["[1, 2, 3]"]);
  o.tr.at = new LE.Track(1.37);
  const h = o.part.run(o, 0), g = o.part.geo(o, 0);
  ok("at 停在 1.37：箭头在一二行之间 37% 的地方", Math.abs(h.y - 1.37) < 1e-9 && Math.abs(g.at(h.y) - (g.Y[1] * 0.63 + g.Y[2] * 0.37)) < 1e-6);
  ok("部位：第三行、第三行里的一小段都有盒子", o.part.box(o, "3", 0) && o.part.box(o, "3.append(3)", 0).w < o.part.box(o, "3", 0).w);
  ok("部位写错返回 null", o.part.box(o, "9", 0) === null && o.part.box(o, "3.appendd", 0) === null && o.part.box(o, "没有", 0) === null);
}
{
  /* 执行先后：拿 python3 的 settrace 记下来的真行号对 */
  const L = ["def 计时(f):", "    def 包一层():", '        print("开始")', "        f()", '        print("结束")', "    return 包一层", "", "@计时", "def 煮面():", '    print("面好了")', "", "煮面()"];
  const real = JSON.parse(py(`import sys,json,io
S=${JSON.stringify(L.join("\n"))}
R=[]
def tr(f,e,a):
    if f.f_code.co_filename!="<x>": return
    if e=="line": R.append(f.f_lineno)
    return tr
o=sys.stdout; sys.stdout=io.StringIO(); sys.settrace(tr); exec(compile(S,"<x>","exec"),{}); sys.settrace(None); P=sys.stdout.getvalue().split(); sys.stdout=o
print(json.dumps([R,P]))`));
  const order = [1, 8, 2, 6, 12, 3, 4, 10, 5];
  /* Python 报的行号里，装饰器那几行会来回报（8 9 8），讲的时候合成一下；别的次序要一模一样 */
  eq("装饰器：order 跟 Python 真跑的先后一致", real[0].filter((x, i, a) => x !== 9 && a.indexOf(x) === i), order);
  const f = film({ 码: { is: "code", lines: L, order, out: { 3: "开始", 10: "面好了", 5: "结束" } } }, [{ say: "一路跑完整段代码。", on: { 一路: "码.step 9" } }]), o = f.objs.get("码");
  eq("装饰器：屏幕上的次序跟真跑的一致", o.part.prints(o, o.part.run(o, end(f))).map(x => x.s), real[1]);
}
{
  const f = film({ 码: { is: "code", lines: ["for i in range(3):", "    print(i)", 'print("完")'], order: [1, 2, 1, 2, 1, 2, 1, 3], out: { 2: ["0", "1", "2"], 3: "完" } } }, [{ say: "循环一圈圈地跑。", on: { 循环: "码.step 4" } }, { say: "跑到最后。", on: { 最后: "码.step 8" } }]), o = f.objs.get("码");
  eq("循环走到第 4 下：打印了 0 1", o.part.prints(o, o.part.run(o, f.beats[0].t2 - 0.01)).map(x => x.s), ["0", "1"]);
  eq("循环走完：跟 python3 打印的一样", o.part.prints(o, o.part.run(o, end(f))).map(x => x.s), py('for i in range(3):\n    print(i)\nprint("完")').split("\n"));
}
{
  const f = film({ 码: { is: "code", lines: ["a", "b", "c", "d", "e"] } }, [{ say: "先到五，再跳回二，然后三。", on: { 先到: "码.at 5", 跳回: "码.at 2", 然后: "码.at 3" } }]), o = f.objs.get("码"), r = o.part.run(o, end(f));
  eq("直接写 at 往回跳：落到哪行才算跑过哪行", r.L.slice(0, r.j), [5, 2, 3]);
}
{
  const f = film({ 令: { is: "code", lines: ['grep -r "a b" *.txt'], cut: { 1: true } } }, [{ say: "把这一行拆开看。", on: { 拆开: "令.cut 1" } }]), o = f.objs.get("令");
  eq("自动拆词：跟 bash 一样，引号里的不拆", o.g.cuts[1].map(x => x.w), ["grep", "-r", '"a b"', "*.txt"]);
  const d = fs.mkdtempSync(path.join(require("os").tmpdir(), "cut-")); for (const x of ["a.txt", "b.txt"]) fs.writeFileSync(path.join(d, x), "");
  const got = execFileSync("bash", ["-c", 'printf "%s\\n" grep a b *.txt; echo --; printf "%s\\n" grep "a b" *.txt'], { cwd: d, encoding: "utf8" }).trim().split("\n--\n").map(x => x.split("\n"));
  const C = JSON.parse(fs.readFileSync(path.join(__dirname, "C.json"), "utf8")), g = LE.compile(C).objs.get("命令").g;
  eq("C 剧本里“真正收到的几块”，跟 bash 展开的一样", [1, 2].map(k => g.C[k].args.map(a => a.t)), got);
  const a = o.part.box(o, '1.*.txt', 0).x, b = o.part.box(o, '1.*.txt', end(f)).x;
  ok("拉开以后，小段的盒子跟着走", b > a + 10, `${a} ${b}`);
}

/* —— 内存 —— */
const mem = (spec, step = 0) => { const f = film({ 内存: { is: "mem", ...spec } }, [{ say: "一步步走给你看。", on: { 一步步: `内存.step ${step}` } }]); return { f, o: f.objs.get("内存"), S: f.objs.get("内存").g.M.S }; };
const val = (st, id) => st.nodes.get(id) && st.nodes.get(id).rows.map(r => (r.v.to ? "@" + r.v.to : r.v.s));
{
  const { f, o, S } = mem({ areas: { 名字: {} }, steps: [{ "+列表": [1, 2], "名字.a": "@列表" }, { "名字.b": "@列表" }, { "列表.2": 3 }, { "+新列表": [9], "名字.b": "@新列表" }, { "-名字.b": true }] }, 5);
  eq("零 ✗", errs(f), []);
  eq("别名：第三步之后 a、b 指着同一张，里面跟 Python 一样", [val(S[3], "名字"), val(S[3], "列表").map(Number)], [["@列表", "@列表"], JSON.parse(py("a=[1,2]\nb=a\nb.append(3)\nprint(a)"))]);
  eq("改指：列表没动，b 去了新的", [val(S[4], "名字"), val(S[4], "列表")], [["@列表", "@新列表"], ["1", "2", "3"]]);
  ok("去掉 b 以后，新列表没人指着了，列表还有人", S[5].dead.has("新列表") && !S[5].dead.has("列表"));
  eq("没走到的那几步，原来的样子没被改坏", val(S[1], "列表"), ["1", "2"]);
  o.tr.step = new LE.Track(3.5);
  const q = o.part.look(o, 0).get("名字").rows[1], [a, b] = ["列表", "新列表"].map(x => o.part.road(o, o.part.look(o, 0).get("名字"), q, x));
  ok("走到 3.5 步：b 的箭头夹在两张卡片中间，两条路一样多的点", a.length === b.length && q.v0.to === "列表" && q.v1.to === "新列表");
}
{
  const real = JSON.parse(py(`import sys,json
class O: pass
a=O(); b=O(); a.f=b; b.f=a
z=O(); base=sys.getrefcount(z)-1 # 只有一个名字指着的，拿来当“1 处”
print(json.dumps([sys.getrefcount(a)-base,sys.getrefcount(b)-base]))`));
  const { S } = mem({ areas: { 名字: { a: "@甲", b: "@乙" } }, cards: { 甲: { has: { f: "@乙" } }, 乙: { has: { f: "@甲" } } }, steps: [{ "-名字.a": true, "-名字.b": true }] }, 1);
  eq("互相指着：各有 2 处（跟 sys.getrefcount 对得上）", ["甲", "乙"].map(x => S[0].refs.get(x)), real);
  ok("名字都删了，互相还指着，数不到零", S[1].refs.get("甲") === 1 && !S[1].dead.size);
  const k = mem({ areas: { 名字: { a: "@外" } }, cards: { 外: ["@里"], 里: { has: { x: 1 } } }, steps: [{ "名字.a": null }] }, 1).S[1];
  ok("外面那张没人要了，只被它指着的也跟着没人要", k.dead.has("外") && k.dead.has("里"));
}
{
  const cards = { 小明: { up: "助教" }, 助教: { has: {}, up: ["学生", "老师"] }, 学生: { has: { 交作业: 1 }, up: "人" }, 老师: { has: { 打招呼: 2 }, up: "人" }, 人: { has: { 打招呼: 3, 吃饭: 4 } } };
  const real = JSON.parse(py(`import json
class 人: 打招呼=3; 吃饭=4
class 老师(人): 打招呼=2
class 学生(人): 交作业=1
class 助教(学生,老师): pass
print(json.dumps([[k.__name__ for k in 助教.__mro__ if k is not object], 助教().打招呼]))`));
  const go = (find, seek = 1) => { const f = film({ 类: { is: "mem", cards, find } }, [{ say: "一级级找上去。", on: { 找上去: `类.seek ${seek}` } }]), o = f.objs.get("类"); return { f, p: o.part.path(o, end(f)), o }; };
  const { p } = go(["小明", "没有这个"]);
  eq("找的次序跟 Python 的 __mro__ 一样", p.stops.map(x => x.id).slice(1), real[0]);
  ok("到头也没有", !p.hit);
  const q = go(["小明", "打招呼"]).p;
  eq("找到就停，停在老师", [q.stops[q.stops.length - 1].id, q.hit, real[1]], ["老师", true, 2]);
  const two = go([["小明", "打招呼"], ["小明", "吃饭"]], 2).p;
  eq("写了两个 find：seek 2 演的是第二个", [two.key, two.stops[two.stops.length - 1].id], ["吃饭", "人"]);
  const x = film({ 类: { is: "mem", cards: { 甲: { has: {} }, 乙: { has: {}, up: "甲" }, 丙: { has: {}, up: ["甲", "乙"] } }, find: ["丙", "x"] } }, [{ say: "找找看。", on: { 找找: "类.seek 1" } }]);
  let refuse = false; try { py("class A: pass\nclass B(A): pass\nclass C(A,B): pass"); } catch (e) { refuse = true; }
  ok("排不出次序的多继承：Python 拒绝，体检也报错", refuse && errs(x).some(m => /排不出/.test(m)));
}
{
  /* 箭头不穿过卡片：把每根箭头上的点拿去跟别的卡片的盒子比 */
  const through = f => { const out = []; for (const o of f.order.filter(o => o.is === "mem")) for (let s = 0; s < o.g.M.S.length; s++) { o.tr.step = new LE.Track(s); const L = o.part.look(o, 0); for (const n of L.values()) if (n.p > 0) for (const r of n.rows) { const to = (r.v1 || r.v0 || {}).to; if (!to) continue; for (const [x, y] of o.part.road(o, n, r, to)) for (const c of L.values()) if (c !== n && c.p > 0 && x > c.x + 2 && x < c.x + c.w - 2 && y > c.y + 2 && y < c.y + c.h - 2) out.push(`${n.id}.${r.c}→${to} 压过 ${c.id}`); } } return [...new Set(out)]; };
  for (const x of ["A", "m1", "m2", "m3", "m4", "mix"]) eq(`${x}：箭头不穿过卡片`, through(LE.compile(JSON.parse(fs.readFileSync(path.join(__dirname, x + ".json"), "utf8")))), []);
  const r = LE.rng("内存"), pick = k => Math.floor(r() * k);
  let bad = 0; const out = [];
  for (let i = 0; i < 60; i++) {
    const n = 3 + pick(4), id = k => "卡" + k, cards = {}, areas = { 名字: {} };
    for (let k = 0; k < n; k++) cards[id(k)] = r() < 0.4 ? [pick(9), pick(9)] : { has: Object.fromEntries(Array.from({ length: 1 + pick(3) }, (_, j) => ["格" + j, r() < 0.6 ? "@" + id(pick(n)) : pick(99)])) };
    for (let k = 0; k < 1 + pick(4); k++) areas.名字["n" + k] = "@" + id(pick(n));
    const f = film({ 内存: { is: "mem", areas, cards } }, [{ say: "看名字。" }]), T = through(f), o = f.objs.get("内存"), B = [...o.g.lay.N.values()];
    if (T.length) (bad++, out.push(T[0]));
    for (const a of B) { if (a.x < -o.g.w / 2 - 1 || a.x + a.w > o.g.w / 2 + 1 || a.y + o.g.T / 2 < -o.g.h / 2 - 1 || a.y + a.h > o.g.h / 2 + 1) (bad++, out.push(a.id + " 出界")); for (const b of B) if (a !== b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) (bad++, out.push(a.id + " 压着 " + b.id)); }
  }
  ok("随机 60 张图：箭头不穿卡片，卡片不相压，都在框里", !bad, out.slice(0, 3).join("；"));
}

/* —— 对话 —— */
{
  const f = film({ 话: { is: "seq", who: ["浏览器", "代理", "服务器"], says: ["浏览器 -> 代理 : 我要首页", "代理->服务器：替它要", "服务器 -x 代理 : 丢了", "服务器 ..> 浏览器 : 直接给", "浏览器 -- 浏览器 : 拼好"], walls: { 内网: ["浏览器", "代理"] } } }, [{ say: "一句句说过去。", on: { 一句句: "话.step 5" } }]), o = f.objs.get("话");
  eq("零 ✗", errs(f), []);
  eq("五句都认对了：谁对谁、哪种箭头", o.g.says.map(m => m.a + m.kind + m.b), ["0->1", "1->2", "2-x1", "2..>0", "0--0"]);
  ok("时间往下走", o.g.rows.every((r, i) => !i || r.y > o.g.rows[i - 1].y));
  ok("部位：说的人、第几句、那句话本身", ["浏览器", "3", "替它要"].every(k => o.part.box(o, k, 0)) && !o.part.box(o, "没有", 0) && !o.part.box(o, "6", 0));
  ok("都画在框里", o.g.says.every((m, i) => { const b = o.part.box(o, String(i + 1), 0); return Math.abs(b.x) + b.w / 2 <= o.g.w / 2 + 1 && b.y + b.h / 2 <= o.g.h / 2 + 1; }));
}

/* —— 一个旋钮带两样 —— */
{
  const sk = { sketch: { rows: ["代码 内存"], nodes: { 代码: { is: "code", lines: ["a = [1]", "b = a"] }, 内存: { is: "mem", areas: { 名字: {} }, steps: [{ "+表": [1], "名字.a": "@表" }, { "名字.b": "@表" }] } } }, knobs: { 第几行: { from: 0, to: 2, step: 1, drives: ["代码.at", "内存.step"] } } };
  const f = film(undefined, [{ say: "拧到第二行去。", on: { 拧到: "第几行 2" } }], sk), B = f.beats[0];
  eq("零 ✗", errs(f), []);
  let same = true; for (let t = B.t0; t < B.t2; t += 0.05) same = same && Math.abs(f.objs.get("代码").tr.at.at(t) - f.objs.get("内存").tr.step.at(t)) < 1e-9;
  ok("拧的一路上，代码和内存步步对齐", same && f.objs.get("内存").tr.step.at(end(f)) === 2);
  clean("拧到一半", f);
}

/* —— 说到就亮 —— */
{
  const f = film({ 码: { is: "code", lines: ["a = 1", "b = a", "b.append(3)"], phases: { 准备: [1, 1] } }, 内存: { is: "mem", areas: { 全局: { x: 3 }, 局部: { x: 9, y: 1 } }, cards: {} } }, [{ say: "准备的时候，先看第三行的 append，再看第 2 行，全局的 x，还有 y。" }]);
  const on = id => [...(f.objs.get(id).lamps || new Map()).keys()];
  eq("代码：第三行、第 2 行、只出现一次的名字、阶段都亮", on("码").sort(), ["2", "3", "3.append", "准备"].sort());
  eq("内存：重名的 x 说全了才亮，独一份的 y 直接亮", on("内存").sort(), ["全局.x", "局部.y"].sort().concat(on("内存").includes("全局") ? ["全局"] : []).sort());
}

/* —— 写坏了要说得出来 —— */
const say = "看一看再说。";
const wrong = (name, stage, re, on = {}) => { const f = film(stage, [{ say, on }]); ok("报错：" + name, errs(f).some(m => re.test(m)), errs(f).join(" / ") || "没报"); const r = paint(f, 0.5); ok("  写坏了也画得出来", !r.threw && !r.nan, r.threw); };
wrong("没写代码", { 码: { is: "code" } }, /没写代码/);
wrong("at 超过行数", { 码: { is: "code", lines: ["a"] } }, /行数只有 1/, { 看: "码.at 5" });
wrong("phases 行号不对", { 码: { is: "code", lines: ["a"], phases: { 定义: [1, 9] } } }, /phases 里“定义”/);
wrong("cut 抄错字", { 码: { is: "code", lines: ["ls -l"], cut: { 1: ["ls", "-a"] } } }, /“-a”在第 1 行找不到/);
wrong("order 里有不存在的行", { 码: { is: "code", lines: ["a", "b"], order: [1, 7] } }, /order 里要全是行号/);
wrong("out 写错行", { 码: { is: "code", lines: ["a"], out: { 3: "x" } } }, /out 写了第 3 行/);
wrong("stage 里拿 at 当行号", { 码: { is: "code", lines: ["a", "b"], at: 2 } }, /摆在哪/);
wrong("点名点错", { 码: { is: "code", lines: ["a", "b"] } }, /没有叫 9 的部位/, { 看: "mark 码.9" });
wrong("指着没有的卡片", { 存: { is: "mem", areas: { 名: { a: "@没有" } } } }, /没有这张卡片/);
wrong("改没有的卡片", { 存: { is: "mem", areas: { 名: { a: 1 } }, steps: [{ 表: [1] }] } }, /要新长出一张卡片/, { 看: "存.step 1" });
wrong("下标跳着加", { 存: { is: "mem", areas: { 名: { a: "@表" } }, cards: { 表: [1] }, steps: [{ "表.5": 1 }] } }, /现在有 1 格/, { 看: "存.step 1" });
wrong("格子里直接写数组", { 存: { is: "mem", areas: { 名: { a: [1, 2] } } } }, /不能直接写数组/);
wrong("step 超过步数", { 存: { is: "mem", areas: { 名: { a: 1 } }, steps: [{ "名.a": 2 }] } }, /步数只有 1/, { 看: "存.step 4" });
wrong("去掉没有的格子", { 存: { is: "mem", areas: { 名: { a: 1 } }, steps: [{ "-名.b": true }] } }, /要去掉 名.b/, { 看: "存.step 1" });
wrong("find 找不着起点", { 存: { is: "mem", areas: { 名: { a: 1 } }, find: ["没有", "a"] } }, /没有叫“没有”的/, { 看: "存.seek 1" });
wrong("seek 没配 find", { 存: { is: "mem", areas: { 名: { a: 1 } } } }, /find 的个数只有 0/, { 看: "存.seek 1" });
wrong("内存里什么都没写", { 存: { is: "mem" } }, /没写内容/);
wrong("说话的人不在上面", { 话: { is: "seq", who: ["甲", "乙"], says: ["甲 -> 丙 : 喂"] } }, /“丙”不在 who 里/);
wrong("一句话看不懂", { 话: { is: "seq", who: ["甲", "乙"], says: ["甲对乙说喂"] } }, /看不懂/);
wrong("墙里的没挨着站", { 话: { is: "seq", who: ["甲", "乙", "丙"], says: ["甲 -> 乙 : 喂"], walls: { 里: ["甲", "丙"] } } }, /没挨着站/, { 看: "话.step 1" });
{
  const f = film(undefined, [{ say, on: { 看: "第几下 3" } }], { sketch: { rows: ["码"], nodes: { 码: { is: "code", lines: ["a", "b", "c"] } } }, knobs: { 第几下: { from: 0, to: 3, drives: { "码.at": [0, 1, 3, 2] } } } });
  ok("报错：旋钮带着 at 往回跳，教它改写 order", errs(f).some(m => /order/.test(m)));
  ok("提醒：指着卡片却忘了写 @", has(film({ 存: { is: "mem", areas: { 名: { a: "表" } }, cards: { 表: [1] } } }, [{ say }]), /写成 "@表"/));
  ok("提醒：写了 out 却没跑", has(film({ 码: { is: "code", lines: ["a"], out: { 1: "x" } } }, [{ say }]), /一直是空的/));
  ok("提醒：对话一句没说", has(film({ 话: { is: "seq", who: ["甲", "乙"], says: ["甲 -> 乙 : 喂"] } }, [{ say }]), /全是铅笔印/));
  ok("提醒：行太长", has(film({ 码: { is: "code", lines: ["x".repeat(120)] } }, [{ say, on: { 看: "码.at 1" } }]), /第 1 行太长/));
}
/* 讲反了、讲假了的，也要拦 */
{
  const fn = ["def 乘(n):", "    if n == 0: return 1", "    return n * 乘(n - 1)", "", "print(乘(2))"], go = (order, out) => film({ 码: { is: "code", lines: fn, order, out } }, [{ say: "一路跑完。", on: { 一路: `码.step ${order.length}` } }]);
  const real = JSON.parse(py(`import sys,json,io
S=${JSON.stringify(fn.join("\n"))}
R=[];P=[]
def tr(f,e,a):
    if f.f_code.co_filename!="<x>": return
    if e=="line": R.append(f.f_lineno)
    return tr
o=sys.stdout; sys.stdout=io.StringIO(); sys.settrace(tr); exec(compile(S,"<x>","exec"),{}); sys.settrace(None); P=sys.stdout.getvalue().split(); sys.stdout=o
print(json.dumps([R,P]))`)), good = go([1, 5, 2, 3, 2, 3, 2, 5], { 5: ["", "2"] }), o = good.objs.get("码");
  eq("递归：进去的先后跟 Python 真跑的一样（最后多写一次第 5 行，表示回来打印）", [1, 5, 2, 3, 2, 3, 2], real[0]);
  eq("递归：第一次走到第 5 行，什么都还没打印", o.part.prints(o, { L: o.part.run(o, end(good)).L, j: 1, s: 2 }).length, 0);
  eq("递归：回来以后才打印，跟真跑的一样", o.part.prints(o, o.part.run(o, end(good))).map(x => x.s), real[1]);
  ok("递归：写对了不提醒", !has(good, /先进函数里/));
  ok("提醒：还没进函数就打印了", has(go([1, 5, 2, 3, 2, 3, 2], { 5: "2" }), /第 5 行要先进函数里跑.*\["", "2"\]/));
  const L = steps => mem({ areas: { 名字: { 头: "@甲" } }, cards: { 甲: { has: { 下一个: "@乙" } }, 乙: { has: { 下一个: null } } }, steps }, steps.length).f;
  ok("提醒：没人指着、收走了的，又被指回来", has(L([{ "甲.下一个": null }, { "乙.下一个": "@甲", "名字.头": "@乙" }]), /第 1 步以后已经没人指着 乙.*第 2 步却又指着它/));
  ok("先记着再断开，就不提醒", !has(L([{ "名字.后面": "@乙" }, { "甲.下一个": null }, { "乙.下一个": "@甲", "名字.头": "@乙" }]), /已经没人指着/));
  const M = LE.compile(JSON.parse(fs.readFileSync(path.join(__dirname, "m4.json"), "utf8"))), k = M.order.filter(o => o.is === "mem").pop().g.M.S, z = k[k.length - 1], chain = []; for (let id = z.nodes.get("名字").rows[0].v.to; id; id = z.nodes.get(id).rows[0].v.to) chain.push(id);
  eq("链表掉头：从“前面”走一遍，跟 Python 掉完头一样", chain, JSON.parse(py(`import json
N={"甲":"乙","乙":"丙","丙":None}
a,b=None,"甲"
while b: c=N[b]; N[b]=a; a=b; b=c
r=[]
while a: r.append(a); a=N[a]
print(json.dumps(r))`)));
}
/* prepare 要快：看的人拖旋钮时每一下都重算 */
{ const f = LE.compile(JSON.parse(fs.readFileSync(path.join(__dirname, "A.json"), "utf8"))), t0 = process.hrtime.bigint(); for (let i = 0; i < 100; i++) for (const o of f.order) if (o.is === "code") o.part.prepare(o, f); const ms = Number(process.hrtime.bigint() - t0) / 1e8; ok(`prepare 一次 ${ms.toFixed(3)} 毫秒，不到 20`, ms < 20); }
console.log(`\n${n} 条，过 ${n - bad}，不过 ${bad}`);
process.exit(bad ? 1 : 0);
