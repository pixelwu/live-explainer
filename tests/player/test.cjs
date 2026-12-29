/* 播放器：停下来等人、白天黑夜。要真浏览器（本机的 Chrome，或者用 CHROME 指定）；没有就跳过，不算过。
 * node test.cjs [出图的文件夹] */
const fs = require("fs"), os = require("os"), path = require("path"), open = require("./browser.cjs"), root = path.join(__dirname, "../..");
const eng = fs.readdirSync(path.join(root, "engine")).filter(f => /^\d.*\.js$/.test(f)).sort().map(f => fs.readFileSync(path.join(root, "engine", f), "utf8")).join("\n");
let n = 0, bad = 0;
const T = (name, x, more = "") => { n++; if (!x) bad++; console.log((x ? "✓ " : "失败 ") + name + (x ? "" : "  " + more)); };
const wait = ms => new Promise(r => setTimeout(r, ms)), pics = process.argv[2];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "le-play-")), page = (name, L) => { const f = path.join(dir, name + ".html"); fs.writeFileSync(f, `<!doctype html><meta charset=utf-8><body><script>${eng.replace(/<\/script/g, "<\\/script")}</script><script>LE.play(${JSON.stringify(L).replace(/</g, "\\u003c")})</script>`); return "file://" + f; };
/* 一幕线稿出题，一幕带旋钮动手，一幕会漏的桶；最后一句也是题，看完不能卡死 */
const L = {
  title: "试", one: "试", voice: "none", recap: { 道理: "一", 要记住的词: ["二"], 成立前提与盲区: "三", 看完就放下的例子: "四" },
  scenes: [
    { title: "出题", asks: "先猜哪个？", sketch: { rows: ["甲 乙 丙"], lines: ["甲 -> 乙 -> 丙"] }, beats: [{ say: "甲推着乙。", ask: ["会断", "不会断"], answer: 0 }, { say: "接着往下讲。" }] },
    { title: "动手", asks: "拧一拧会怎样？", sketch: { rows: ["代码 内存"], nodes: { 代码: { is: "code", lines: ["a = 1", "b = a", "b = 2"] }, 内存: { is: "mem", areas: { 名字: {} }, steps: [{ "名字.a": 1 }, { "名字.b": 1 }, { "名字.b": 2 }] } } }, knobs: { 第几行: { from: 0, to: 3, step: 1, drives: ["代码.at", "内存.step"] } }, beats: [{ say: "先走到第一行。", on: { 走到: "第几行 1" } }, { say: "你来拖。", try: "第几行 拖到最右边", for: 2 }, { say: "放回来了。" }] },
    { title: "漏水", asks: "堵上会怎样？", stage: { 桶: { is: "tank", means: "水是存款，洞是花销", holes: { a: { t: "房租", leak: 0.7, plugs: ["搬家"] }, b: { t: "外卖", leak: 0.5, plugs: ["做饭"] } } } }, beats: [{ say: "看着这只桶。" }, { say: "堵上一个洞看看。", try: "桶 点一下要堵的洞", for: 3 }, { say: "最后一题。", ask: ["懂了", "没懂"] }] }
  ]
};
(async () => {
  const b = await open(page("a", L));
  if (!b) return console.log("跳过：本机没找到 Chrome 系浏览器，播放器这组一条都没跑"), process.exit(0);
  const t = () => b.ev("__LE__.t"), pp = () => b.ev("document.querySelector('.le-pp').textContent"), ask = () => b.ev("(a=>a.hidden?'':a.innerText.replace(/\\s+/g,' '))(document.querySelector('.le-ask'))"), press = s => b.ev(`[...document.querySelectorAll('.le-ask button')].find(k=>k.textContent.includes(${JSON.stringify(s)})).click()`), beat = () => b.ev("__LE__.film.now(__LE__.t).beat.i"), track = (id, p) => b.ev(`__LE__.film.objs.get(${JSON.stringify(id)}).tr[${JSON.stringify(p)}].at(__LE__.t)`), shot = async f => pics && b.shot(path.join(pics, f + ".jpg"));
  const near = i => b.ev(`__LE__.go((b=>b.t2-b.think-.5)(__LE__.film.beats[${i}]),true)`), held = () => b.ev("!!__LE__.held()"), stopped = () => b.until("!!__LE__.held()", 6000);

  /* —— 题 —— */
  await b.ev("__LE__.play()");
  T("说完带题的那句，自己停住", await stopped());
  const t0 = await t();
  T("停住时，按钮变成“播放”", (await pp()) === "▶");
  T("选项和“先不选，继续”都在，没有倒计时的圈", /会断 不会断 先不选，继续/.test(await ask()) && !(await b.ev("!!document.querySelector('.le-ask svg')")), await ask());
  await shot("ask-day");
  await wait(7000);
  T("放着七秒不管，一步也没往下走（以前五秒就走）", (await t()) === t0 && (await beat()) === 0, `${t0} → ${await t()}`);
  await b.click(640, 60); await wait(300);
  T("随手点一下空白，不算要走", (await held()) && (await beat()) === 0);
  await press("不会断"); await wait(250);
  T("选错了：错的打叉，对的也指出来", /✓ 会断 ✗ 不会断/.test(await ask()), await ask());
  await shot("ask-wrong");
  T("看清以后自己接着讲", await b.until("__LE__.film.now(__LE__.t).beat.i===1 && document.querySelector('.le-pp').textContent==='❚❚'", 5000));
  await near(0); await stopped(); await b.key(" ", "Space"); await wait(300);
  T("按空格：接着讲", (await beat()) === 1 && (await pp()) === "❚❚", `${await beat()} ${await pp()}`);
  await near(0); await stopped(); await press("先不选"); await wait(300);
  T("点“先不选，继续”：接着讲", (await beat()) === 1);
  await near(0); await stopped(); await b.ev("document.querySelector('.le-pp').click()"); await wait(300);
  T("点播放键：接着讲", (await beat()) === 1);
  await near(0); await stopped();
  await b.ev("(()=>{const f=__LE__.film,x=LE.box(f,'乙',__LE__.t),V=__LE__.stage.v;__LE__.touch(V.cx+(x.x-V.x)*V.s,V.cy+(x.y-V.y)*V.s)})()"); await wait(200);
  T("停在题上，也能点图看关系", /拿掉它/.test(await ask()), await ask());
  await press("接着选"); await wait(200);
  T("看完图，题还等在那儿", /会断 不会断/.test(await ask()) && (await held()), await ask());
  await b.ev("__LE__.pause();__LE__.seek((b=>b.t2-b.think+.5)(__LE__.film.beats[0]))"); await wait(100);
  T("直接跳到题上，一样在等", await held());

  /* —— 动手 —— */
  await near(3); T("动手的那句，说完也停住", await stopped());
  const h0 = await t(); await wait(2600);
  T("比留的时间还久，也不走", (await t()) === h0 && (await beat()) === 3);
  const drag = async u => { const [x, y] = JSON.parse(await b.ev(`(()=>{const o=__LE__.film.objs.get("第几行"),V=__LE__.stage.v,p=o.pos.at(__LE__.t),g=o.g;return JSON.stringify([V.cx+(p[0]+(-g.w/2+g.nw+g.kw*${u})*o.k-V.x)*V.s,V.cy+(p[1]-V.y)*V.s])})()`)); await b.click(x, y); };
  await drag(1); await wait(300);
  T("拖旋钮：代码和内存一起到第三行", (await track("代码", "at")) === 3 && (await track("内存", "step")) === 3, `${await track("代码", "at")}`);
  await shot("try-day");
  await wait(2600);
  T("拖完不催，还停在这一句", (await beat()) === 3 && (await pp()) === "▶" && (await track("代码", "at")) === 3);
  await press("继续"); await wait(500);
  T("点继续：旋钮放回原位，接着讲", (await beat()) === 4 && (await track("代码", "at")) === 1 && (await pp()) === "❚❚", `${await beat()} ${await track("代码", "at")}`);

  /* —— 动手看过程：时间要真的往前走 —— */
  await near(6); await stopped();
  const poke = () => b.ev("(()=>{const f=__LE__.film,k=document.querySelector('.le-cv');for(let y=60;y<600;y+=6)for(let x=200;x<1080;x+=6)if(__LE__.stage.hit(f,x,y,__LE__.t,'桶')){k.dispatchEvent(new MouseEvent('click',{clientX:x,clientY:y,bubbles:true}));return true}return false})()");
  const p0 = await t(); T("桶上找得到能点的地方", await poke()); await wait(1200);
  T("一动手，画面里的时间接着走，看得见后果", (await t()) > p0 + 0.6 && (await beat()) === 6, `${p0} → ${await t()}`);
  await wait(3000); const pe = await t(); await wait(900);
  T("演到头又停住，还是不自己走", (await t()) === pe && (await beat()) === 6);
  await poke(); await wait(250); const pr = await t();
  T("停住以后再点一下，从头再演", pr < pe - 1 && (await beat()) === 6, `${pe} → ${pr}`);
  await near(7); await stopped(); await press("懂了");
  T("最后一句是题，选完能放到片尾，不会从头再来", await b.until("!document.querySelector('.le-over').hidden", 9000));
  await wait(200);
  T("片尾四栏都在", JSON.stringify(await b.ev("[...document.querySelectorAll('.le-keep h3')].map(x=>x.textContent)")) === JSON.stringify(Object.keys(L.recap)));
  await shot("recap-day");

  /* —— 白天黑夜 —— */
  const PX = "(c=>[...c.getContext('2d').getImageData(6,6,1,1).data].slice(0,3).reduce((a,x)=>a+x,0))(document.querySelector('.le-cv'))";
  const bg = () => b.ev("getComputedStyle(document.querySelector('.le')).backgroundColor"), px = () => b.ev(PX), name = () => b.ev("document.querySelector('.le-dn').getAttribute('aria-label')");
  await b.ev("localStorage.clear()"); await b.open(page("a", L));
  await b.ev("__LE__.seek(1.2)");
  const day = [await bg(), await px(), await name()], at = await t();
  await b.ev("document.querySelector('.le-dn').click()"); await wait(150);
  T("点一下变黑夜：外框和画布都变深，停在原处不动", day[1] > 600 && (await px()) < 200 && (await bg()) !== day[0] && day[2] === "换成黑夜" && (await name()) === "换成白天" && (await t()) === at, `${day} → ${await bg()} ${await px()}`);
  await near(0); await stopped(); await wait(100); await shot("ask-night"); await b.key("n", "KeyN"); await wait(150);
  T("按 N 变回白天，题还等在那儿", (await px()) > 600 && /会断/.test(await ask()) && (await held()));
  await b.key("t", "KeyT"); await wait(100);
  T("按 T 也一样换", (await px()) < 200);
  await b.key("o", "KeyO"); await wait(200); await b.ev("document.querySelector('.le-over .le-dn').click()"); await wait(150);
  T("总览页上也有一颗，点了不关总览", (await bg()) === day[0] && (await b.ev("!document.querySelector('.le-over').hidden")));
  await b.ev("document.querySelector('.le-bk').click()"); await wait(150);
  T("“回到画面”还管用", await b.ev("document.querySelector('.le-over').hidden"));
  await b.key("n", "KeyN"); await b.open(page("b", L));
  T("记得上回挑的：再开一课还是黑夜", (await px()) < 200, String(await px()));
  await b.open(page("b", L) + "#clean");
  T("导出时只听剧本的，不管上回挑了什么", (await px()) > 600);
  await b.ev("localStorage.clear()"); await b.open(page("c", { ...L, theme: "night" })); const nt = await px(); await b.key("n", "KeyN"); await wait(100);
  T("剧本写了黑夜，开场就是黑夜，也能换成白天", nt < 200 && (await px()) > 600);
  await b.ev("localStorage.clear()"); await b.open(page("d", { ...L, theme: { bg0: "#0A2A1E", bg1: "#06180F", ink: "#EEF5EE" } })); const own = await px(); await b.key("n", "KeyN"); await wait(100); const lit = await px(); await b.key("n", "KeyN"); await wait(100);
  T("自己配的深色：算黑夜，换走再换回来还是那一套", own < 200 && lit > 600 && (await px()) === own, `${own} ${lit} ${await px()}`);

  /* —— 导出：没人在看，不等 —— */
  await b.ev("localStorage.clear()"); await b.open(page("e", L) + "#clean"); await near(0); await wait(900);
  T("导出时题照样显示，没有“继续”这种按钮", /会断/.test(await ask()) && !/继续/.test(await ask()), await ask());
  T("导出时放得过去，不停在题上", await b.until("__LE__.film.now(__LE__.t).beat.i===1", 8000));
  T("从头到尾没有报错", !b.logs.length, b.logs[0]);
  b.close();

  /* —— 跟着系统走 —— */
  const d = await open(page("f", { ...L, theme: "auto" }), { dark: true });
  T("theme 写 auto：系统是黑夜，开场就是黑夜", (await d.ev(PX)) < 200);
  await d.open(page("g", L));
  T("没写 theme：还是白天，不跟系统", (await d.ev(PX)) > 600);
  d.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\n${n} 条，过 ${n - bad}，不过 ${bad}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log("Error " + e.stack); process.exit(1); });
