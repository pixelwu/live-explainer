/* Live Explainer · https://github.com/pixelwu/live-explainer · 由 engine/ 拼成，要读要改去那里 */
(function (G) {
"use strict";
const LE = (G.LE = G.LE || {});
LE.version = "2.2.0";
const W = (LE.W = 1600),
H = (LE.H = 900);
const LEAD = 0.12;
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
mix(t) {
const s = this.seg(t);
return { from: s.from, to: s.to, u: t >= s.b ? 1 : clamp((t - s.a) / (s.b - s.a)), a: s.a };
}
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
follow(a, dur, fn, to) {
this.put(a, dur, to, ease.linear);
for (const s of this.k) if (s.a === a && s.to === to) s.fn = fn;
}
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
}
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
}
}
LE.Pos = Pos;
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
while (last > 0 && isPunct(text[last - 1])) last--;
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
const VERBS = new Set(["show", "hide", "move", "morph", "mark", "shake", "write"]),
LINES = new Set(["show", "hide", "mark"]);
LE.verbs = {};
LE.verb = (name, fn) => {
VERBS.add(name);
LINES.add(name);
LE.verbs[name] = fn;
};
const OWN = new Set(["set", "cut", "fix", "up", "down", "note", "write", "show", "hide", "move", "morph", "open", "shut"]);
const RETIRED = { cam: "light", focus: "light" };
LE.parseAct = function (src) {
const a = { src: String(src), dur: null, till: null, after: 0 };
let s = a.src.trim();
const old = s.match(/^(cam|focus)(?=\s|$)/);
if (old) {
a.old = old[1];
s = s.replace(old[1], RETIRED[old[1]]);
}
const head = s.split(/\s+/)[0];
const says = head === "write" || head === "note";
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
a.args = a.args.filter(x => !/^(wide|follow|x?[\d.]+x?)$/.test(x));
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
const LOOK = new Set(["at", "size", "z", "tint", "free"]);
const norm = s => (typeof s === "string" ? { is: "text", t: s } : s || {});
const sameAs = (old, now) =>
Object.keys(now).every(k => LOOK.has(k) || JSON.stringify(now[k]) === JSON.stringify(old[k]));
function castNames(scenes, P) {
const decl = new Map(),
at = new Map();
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
function plan(scenes, note) {
const P = [],
last = new Map();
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
const cap = (!key && o.cap && o.cap.h) || 0;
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
if (key && o.g.alias && o.g.alias[key]) key = o.g.alias[key];
return { o, key };
};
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
return end + 0.5;
}),
),
);
LE.compile = function (src, voice, { tall = false } = {}) {
const issues = [],
note = (lv, at, msg) => issues.push({ lv, at, msg: String(msg).replace(/([^\s“”@.]+)@\d+(?=[：.”\s（]|$)/g, "$1") });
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
fw: tall ? 900 : W,
fh: tall ? 1400 : 852,
hand: null,
};
let cur = 0.1;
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
out = new Map(),
size = p => (p && p.sk ? p.sk.nodes.size : 0),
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
S.rest = cur;
const last = S.beats[S.beats.length - 1],
held = last && last.src.hold != null ? +last.src.hold : 0;
cur += Math.max(0.5, (ends ? 1.1 + 0.13 * size(p) : 0.5 + 0.05 * size(p)) - held * 0.6);
S.t1 = cur;
film.scenes.push(S);
});
film.total = cur + 0.6;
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
bare = x => LE.glow.whose(film.scenes[B.si].cards, nm, x);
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
const stay = new Map(),
enters = new Set(),
leaves = new Map(),
away = (stay.away = new Map()),
early = new Map();
const come = (id, t) => {
if (!leaves.has(id) && !stay.has(id)) enters.add(id);
if (leaves.has(id)) away.set(id, (away.get(id) || []).concat([[leaves.get(id), t]]));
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
if (S.lid && S.lid.openAt == null) S.lid.openAt = S.t0;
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
}
spec.is = kind;
const Q = LE.parts[kind],
fit = film.tall && Q.glow && (Q.tall !== undefined ? Q.tall : Q.inline && Q.inline.w && { w: Q.inline.w, h: Math.round(Q.inline.h * 1.35) });
if (fit && !spec.w) Object.assign(spec, fit);
if (film.tall && kind === "knob") spec._tall = true;
const o = film.spawn(id, spec, xy, S, pl.k * (+spec.size || 1));
o.z += (pl.deep || 0) * 10;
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
}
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
let nAuto = 0;
for (const o of film.order)
if (o.auto && !(early.get(o.id) <= o.scene.t0 + 0.3))
o.tr.appear.put(o.scene.t0 + 0.15 + (nAuto++ % 5) * 0.14, o.part.grow || 0.7, 1, ease.linear);
let doing = null;
const pointed = [];
const T = ref => {
const r = LE.find(film, ref);
if (r && r.key && doing) pointed.push([doing, r]);
return r;
};
const camTo = (t, box, x = {}) => film.cam.push(Object.assign({ a: t, box, zoom: 1, dur: null, k: 1 }, x));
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
if (r && r.o.sk && r.o.tr.ink) LE.sketch.wet(r.o, a.t);
}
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
LE.sketch.spread(r.o.sk, a.t);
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
if (r.o.on) r.o.on.a = a.t + dur * 0.55;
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
if (o.sk && o.tr.lit) LE.sketch.light(o, a.t, a.beat);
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
film.focus.sort((a, b) => a.t - b.t);
const off = film.focus.filter((f, i, all) => f.refs && !(all[i + 1] && all[i + 1].t <= f.end + 0.6));
film.focus = film.focus.concat(off.map(f => ({ t: f.end, refs: null }))).sort((a, b) => a.t - b.t);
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
for (const o of film.order) for (const S of film.scenes) if (S.place === o.scene.place) o.last = Math.max(o.last, S.t1);
LE.prepare(film);
LE.checkFeeds(film);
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
if (a.auto || (/^(show|hide)$/.test(a.verb) && o.tr[key + ".on"])) continue;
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
if (free) B.tryId = null;
else if (!o || !(o.part.poke || o.part.grab))
tell(
B.where,
`try 后面先写一个能动手的东西：旋钮的名字，或者 tank、flow、scale、lanes；${o ? `${B.tryId} 是 ${o.is}，点不了，给它配一个旋钮（knobs）` : `台上没有 ${B.tryId}`}`,
);
}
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
const roomy = (o, p) => {
const cap = o.cap ? o.cap.h * o.k : 0;
return { x: p[0], y: p[1] + cap / 2, w: o.g.w * o.k, h: o.g.h * o.k + cap };
};
function frameOf(film, pl) {
if (pl.room) return { x: pl.x, y: pl.y, w: pl.room.w * 1.03, h: pl.room.h * 1.05 };
const sk = film.scenes.some(S => S.place === pl && S.sk) && { x: pl.x, y: pl.y, w: film.fw * pl.k, h: film.fh * pl.k };
const list = film.order
.filter(o => o.scene.place === pl && !o.part.loose && !(sk && o.sk))
.flatMap(o => (o.pos ? o.pos.k.map(k => k.to || o.base) : [o.base]).map(p => roomy(o, p)));
if (sk) {
const u = union([sk].concat(list));
return list.some(b => Math.abs(b.y - pl.y) + b.h / 2 > sk.h / 2 || Math.abs(b.x - pl.x) + b.w / 2 > sk.w / 2) ? { x: u.x, y: u.y, w: u.w * 1.03, h: u.h * 1.03 } : sk;
}
if (!list.length) return { x: pl.x, y: pl.y, w: W * pl.k, h: H * pl.k };
const u = union(list);
return { x: u.x, y: u.y, w: Math.max(u.w * 1.1, W * 0.52 * pl.k), h: Math.max(u.h * 1.1, H * 0.52 * pl.k) };
}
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
S.place = Object.assign({}, S.place, { x: S.place.x + dx });
for (const o of film.order) if (o.scene === S) o.base[0] += dx;
for (const a of acts) if (a.to && a.beat === S.beats[0] && a.n === -1) a.to = [a.to[0] + dx, a.to[1]];
}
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
bg0: "#18181A",
bg1: "#111113",
dot: "rgba(255,255,255,.08)",
shade: "rgba(0,0,0,.45)",
card: "#222225",
ink: "#ECEAE4",
mute: "#96969C",
lead: "#606066",
key: "#F2A649",
flow: "#63A9E8",
bad: "#F26D5B",
ok: "#4DC492",
soft: { ink: "#2C2C30", mute: "#252528", key: "#40321E", flow: "#1E3347", bad: "#472522", ok: "#1C3B2F" },
word: { ink: "#ECEAE4", mute: "#A8A8AE", lead: "#82828A", key: "#F7BA6B", flow: "#8BC2F2", bad: "#F78E80", ok: "#78D6AE" },
},
};
LE.font = '"PingFang SC","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei","Hiragino Sans GB",system-ui,sans-serif';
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
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step, rng, upper, Pen, part } = LE;
const V = (o, n, t) => o.tr[n].at(t);
const list = x => (!x ? [] : Array.isArray(x) ? x.map((v, i) => [String(i + 1), v]) : Object.entries(x));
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
poke(o, key, t) {
const g = o.g.gs.find(x => x.k === key);
return g && { prop: key + ".cap", to: V(o, key + ".cap", t) >= g.cap ? g.cap / 4 : g.cap * 2 };
},
moving(o, t) {
const S = o.sim;
return V(o, "rate", t) > 0.3 || t < S.lastMove;
},
});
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
mouth = Pen.oval(0, top, x + tilt, ry, Math.PI);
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
line = env.mf ? all.slice().sort((a, b) => trip(a) - trip(b)) : all;
for (const n of line) {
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
RH = clamp((296 - 52 * (lanes.length - 1)) / Math.max(1, rows), 78, 108);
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
const back = l.bars.filter(b => Math.abs(at[b.k][1] - end) < 1e-6);
for (const b of back) {
chain.add(b.k);
back.push(
...l.bars.filter(x => b.after.includes(x.k) && !chain.has(x.k) && Math.abs(at[x.k][1] - at[b.k][0]) < 1e-6),
);
}
return { at, end, chain };
},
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
used = o.tr.now.k.length > 1,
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
c.globalAlpha *= Math.max(env.lit(l.k), ...l.bars.map(b => env.lit(l.k + "." + b.k)));
q.text(l.t, g.x0 - 26, g.top + l.y + (l.rows * g.RH) / 2, { s: 34, al: "right", p });
for (const b of l.bars) {
const [s, z] = P.at[b.k];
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
poke(o, key, t) {
const b = o.g.lanes.flatMap(l => l.bars.map(b => ({ k: l.k + "." + b.k, n: b.n }))).find(x => x.k === key);
return b && { prop: key, to: V(o, key, t) < b.n * 0.75 ? b.n : b.n / 2 };
},
tell(o, t) {
return o.g.lanes.map(l => `${l.t}（共 ${+this.plan(o, l, t).end.toFixed(1)} ${o.g.unit}）`).join("、");
},
});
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
poke: (o, key, t) => ({ prop: key, to: V(o, key, t) > 4.5 ? 0 : Math.round(V(o, key, t)) + 1 }),
moving(o, t) {
return Math.abs(o.sim.a(t + 0.1) - o.sim.a(t)) > 0.002;
},
});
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
acos: x => Math.acos(clamp(x, -1, 1)),
asin: x => Math.asin(clamp(x, -1, 1)),
atan: Math.atan,
tan: Math.tan,
tanh: Math.tanh,
round: Math.round,
floor: Math.floor,
sign: Math.sign,
},
NUM = { pi: Math.PI, e: Math.E };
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
let a = un();
while (s[i] === "*" || s[i] === "/" || (i < s.length && /[a-zA-Z_(]/.test(s[i]))) {
const o = s[i] === "*" || s[i] === "/" ? s[i++] : "*",
b = un(),
c = a;
a = o === "*" ? e => c(e) * b(e) : e => c(e) / b(e);
}
return a;
},
pw = () => {
const a = at();
if (s[i] === "^") {
i++;
const b = un();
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
return pw();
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
return e => (w[0] in e ? e[w[0]] : w[0] in NUM ? NUM[w[0]] : NaN);
};
const all = sum();
if (i < s.length) throw new Error("算式看不懂：" + src);
return all;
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
const g = o.g.gs.find(x => x.k === key);
if (!g) return null;
const sp = V(o, "split", t),
P = o.g.ds.filter(d => d.g === g).map(d => this.spot(d, sp)),
xs = P.map(p => p[0]),
ys = P.map(p => p[1]),
m = o.g.z,
u = step(0.4, 0.9, sp),
a = lerp(Math.min(...xs), Math.min(...xs, g.cx - g.gw / 2), u),
b = lerp(Math.max(...xs), Math.max(...xs, g.cx + g.gw / 2), u),
c = Math.min(...ys),
e = Math.max(...ys) + 62 * u;
return { x: (a + b) / 2, y: (c + e) / 2, w: b - a + m, h: e - c + m };
},
span(o, t) {
const u = step(0, 1, V(o, "split", t));
return { x: 0, y: 0, w: lerp(o.g.tight, o.g.w, u), h: lerp(o.g.R * o.g.z + 40, o.g.h, u) };
},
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
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step, Pen, part } = LE;
const V = (o, n, t) => o.tr[n].at(t);
const SK = (LE.sketch = {});
const OPS = /\s*(<-->|<->|-\.->|\.\.>|-->|==>|=>|~>|->|→|⇒|<--|<-|←|---|--|\s-x(?=\s))\s*(?:\|([^|]*)\|\s*)?/g,
KIND = {
"~>": "need",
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
said = new Map(),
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
const part = x => {
const i = x.indexOf("."),
h = i > 0 && !known(x) ? key(x.slice(0, i)) : "",
s = h && (nodes.get(h) || given[h]);
return s && typeof s === "object" && s.is && s.is !== "node" ? [h, x.slice(i + 1)] : [key(x), ""];
};
const link = (a, b, kind, t, more) => {
if (kind === "back") [a, b, kind] = [b, a, "go"];
const [[A, pa], [B, pb]] = [part(String(a)), part(String(b))];
[a, b] = [A, B];
put(a);
put(b);
let id = a + (pa && "." + pa) + ">" + b + (pb && "." + pb);
const n = (times.get(id) || 0) + 1;
times.set(id, n);
if (n > 1) id += "#" + n;
wires.push(Object.assign({ id, from: a, to: b, kind, t: t || "" }, pa ? { fromPart: pa } : null, pb ? { toPart: pb } : null, more));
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
wall: b && b.wall,
doors: b && b.doors,
}));
const inside = f => [...new Set(f.of.flatMap(k => (frames.some(x => x.id === k && x !== f) ? inside(frames.find(x => x.id === k)) : nodes.has(k) ? [k] : [])))];
for (const f of frames) {
f.all = inside(f);
f.deep = 0;
if (!f.all.length) bad("error", `框“${f.id}”里没有东西：写成 "${f.id}": ["甲", "乙"]`);
}
for (const f of frames) f.deep = frames.filter(x => x !== f && x.all.length < f.all.length && x.all.every(k => f.all.includes(k))).length;
walls(frames, wires, key, bad);
for (const [k, s] of nodes) {
if (!s.gate) continue;
if (s.gate === "or") s.need = "any";
else if (s.gate !== "and") bad("error", `“${k}”的 gate 只有两种：and 是缺一不可，or 是有一个就行；写的是 ${s.gate}`);
if (wires.filter(w => w.to === k).length < 2) bad("warn", `“${k}”写了 gate，可通进来的线不到两条，说不上“都要”还是“有一个就行”`);
}
const sk = { nodes, wires, frames: frames.filter(f => f.all.length), key, head: x => part(x)[0] };
const lost = rows.length ? [...nodes.keys()].filter(k => !rows.some(r => r.includes(k))) : [];
if (lost.length) {
bad("error", `rows 里没给 ${lost.join("、")} 留位置`);
rows.push(lost);
}
sk.grid = seats(rows.length ? rows : arrange(nodes, wires, src.dir), bad);
return sk;
};
function walls(frames, wires, key, bad) {
for (const f of frames) {
if (f.wall && !["solid", "dashed"].includes(f.wall)) bad("error", `框“${f.id}”的 wall 只有两种：solid 实墙，dashed 看得见但拦不住；写的是 ${f.wall}`);
const doors = new Map(
(Array.isArray(f.doors) ? f.doors.map(d => [d, ""]) : Object.entries(f.doors || {})).map(([d, t]) => {
const [a, b] = String(d).split(/\s*(?:<->|->|→|>)\s*/);
return [`${key(a)}>${key(b || "")}`, String(t === true ? "" : t)];
}),
);
if (f.wall === "solid")
for (const w of wires) {
const [a, b] = [f.all.includes(w.from) || w.from === f.id, f.all.includes(w.to) || w.to === f.id];
if (a === b) continue;
const d = [w.id, `${w.from}>${w.to}`, `${w.to}>${w.from}`].find(x => doors.has(x));
if (d == null) w.halt = f.id;
else {
w.door = { f: f.id, t: doors.get(d) };
doors.delete(d);
}
}
if (f.wall === "solid" || f.doors) for (const d of doors.keys()) bad("error", `框“${f.id}”的门开在 ${d}，可没有一条穿过它的线叫这个名字：lines 里先写 ${d.replace(">", " -> ")}${f.wall === "solid" ? "" : "，再给框写 \"wall\": \"solid\""}`);
}
}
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
if (seen.get(c) === 1) continue;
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
if (roots.length === 1 && ids.length > 5 && ids.every(k => kids.get(k).length < 2)) return bend(ids.slice().sort((a, b) => deep.get(a) - deep.get(b)));
const sit = k => {
const r0 = rows.length;
if (!kids.get(k).length) rows.push(Array(cols).fill(null));
else kids.get(k).forEach(sit);
for (let r = r0; r < rows.length; r++) rows[r][deep.get(k)] = k;
};
roots.forEach(sit);
return dir === "down" ? rows[0].map((_, c) => rows.map(r => r[c])) : rows;
}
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
const GX = 84,
GY = 44,
TAG = 28;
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
const portOf = (b, r) => {
const near = (gap, all) => gap < all * 0.1;
const y = near(b.w / 2 - Math.abs(r.x) - r.w / 2, b.w) || r.w > b.w * 0.55 ? r.y : r.y + r.h / 2,
x = near(b.h / 2 - Math.abs(r.y) - r.h / 2, b.h) || r.h > b.h * 0.55 ? r.x : r.x + r.w / 2;
return { L: [-b.w / 2, y], R: [b.w / 2, y], T: [x, -b.h / 2], B: [x, b.h / 2] };
};
function routes(sk, P0, easy) {
const ends = new Map(),
P = {
has: k => P0.has(k),
get: k => P0.get(k),
end(w, e) {
const b = P0.get(w[e]),
r = w[e + "Box"];
if (!r) return b;
const id = w.id + e;
if (!ends.has(id)) ends.set(id, Object.assign({}, b, { port: portOf(b, r) }));
return ends.get(id);
},
};
const list = sk.wires.filter(w => P.has(w.from) && P.has(w.to) && w.from !== w.to);
const sep = w => {
const A = P.get(w.from),
B = P.get(w.to);
return [Math.abs(B.x - A.x) - (A.w + B.w) / 2, Math.abs(B.y - A.y) - (A.h + B.h) / 2];
};
let hor = 0;
for (const w of list) {
const [x, y] = sep(w);
hor += (x > 0) - (y > 0) + (x > 0 && y > 0 ? (x > y ? 0.1 : -0.1) : 0);
}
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
const k = w[end] + (w[end + "Part"] ? "." + w[end + "Part"] : "") + " " + sideOf(w, end);
(doors.get(k) || doors.set(k, []).get(k)).push([w, end]);
}
const off = new Map();
for (const [k, L] of doors) {
const flat = /[LR]$/.test(k),
b = P.get(L[0][0][L[0][1]]),
far = ([w, e]) => P.get(w[e === "from" ? "to" : "from"])[flat ? "y" : "x"];
L.sort((a, b) => far(a) - far(b));
const gap = Math.min(L.some(x => x[1] === "to") ? 26 : 12, ((flat ? b.h : b.w) * 0.62) / L.length);
L.forEach(([w, e], i) => off.set(w.id + e, (i - (L.length - 1) / 2) * gap));
}
const done = [],
tags = [],
nodes = [...P0].filter(([, b]) => !b.of);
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
for (const w of list.slice().sort((a, b) => Math.max(...sep(a)) - Math.max(...sep(b)))) {
const A = P.end(w, "from"),
B = P.end(w, "to"),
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
for (const r of done) {
if (!r.w.tag || easy) continue;
const b = tagSpot(r.w, r.pts);
r.tag = b.p;
Object.assign(tags.find(x => x.id === r.w.id), b.box);
}
return done;
}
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
s.hue = r === "up" ? "flow" : r === "me" ? "ink" : "key";
s.ink = Math.max(s.ink, u);
}
} else s.lit *= 1 - u;
s.out = lerp(s.out, h.dead.has(o.id) ? 1 : 0, u);
s.gone = lerp(s.gone, h.gone.has(o.id) ? 1 : 0, u);
if (s.out > 0.01) s.ink = Math.max(s.ink, u);
}
return s;
};
const bump = (tr, t) => {
const k = tr.seg(t);
return k.to > k.from && t < k.a + 0.5 ? Math.sin(Math.PI * clamp((t - k.a) / 0.5)) : 0;
};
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
const fold = (s, fs, max) => {
const L = LE.wrap(s, fs, max);
if (L.length < 2 || String(s).includes("\n")) return L;
const E = LE.wrap(s, fs, LE.measure(s, fs) / L.length + fs * 0.7);
return E.length === L.length ? E : L;
};
const NOTE = 26,
PIC = tall => (tall ? [196, 322] : [330, 186]);
SK.caption = function (notes, g) {
const fs = Math.max(NOTE, Math.round((g.fs || NOTE) * 0.95)),
jot = memoFold(fs, Math.max(320, g.w - 40));
return { fs, jot, h: Math.max(...notes.map(x => jot(x).length)) * fs * 1.3 + 16 };
};
const memoFold = (fs, max) => {
const memo = new Map();
return x => memo.get(x) || (memo.set(x, fold(String(x), fs, max)), memo.get(x));
};
SK.drawCaption = function (q, o, t) {
const m = o.tr.cap.mix(t),
{ fs, jot, h } = o.cap,
st = { s: fs, wt: 600, c: "ink", halo: 7 },
y = o.g.h / 2 + h / 2 + 2;
if (m.from !== m.to && m.u < 0.25 && m.from) q.text(jot(m.from), 0, y, { ...st, a: 1 - m.u * 4 });
else if (m.to) q.text(jot(m.to), 0, y, { ...st, p: m.from !== m.to ? clamp((m.u - 0.1) / 0.8) : 1 });
};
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
num = s.n != null && pic !== "plain" ? 62 : 0,
nn = num ? LE.measure((s._fed ? "88888" : String(s.n)) + (s.unit || ""), 44) + 12 : 0,
bw = pic === "icon" ? 100 : pic === "card" ? pw[0] : Math.max(118, tw + 56, num ? 176 : 0, num ? LE.measure((s._fed ? "88888" : String(s.n)) + (s.unit || ""), 50) + 48 : 0),
th = rows * fs * 1.28,
bh = pic === "icon" ? 104 : pic === "card" ? pw[1] : th + num + (pic === "plain" ? 12 : 36),
lab = pic === "icon" || pic === "card" ? th + 10 + num * 0.8 : 0,
h = bh + lab + nh,
w = Math.max(bw, lab ? tw : 0, lab ? nn : 0, nw),
ay = -h / 2 + bh / 2,
dx = pic === "icon" ? 56 : bw / 2;
return {
w,
h,
ay,
port: { L: [-dx, ay], R: [dx, ay], T: [0, -h / 2], B: [0, h / 2] },
slack: nh && !s.note ? nh : 0,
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
near = g.pic === "card" ? env.z || 1 : 1,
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
const count = (y, size, p, lit, room) => {
const m = o.tr.n.mix(t),
dp = Math.max(...[m.from, m.to].map(x => (String(x).split(".")[1] || "").length)),
v = V(o, "n", t),
T = (o.tr.n.fed ? LE.kit.num(v, 1) : v.toFixed(dp)) + (o.spec.unit || "");
q.text(T, 0, y, { s: room ? Math.min(size, (size * room) / LE.measure(T, size)) : size, wt: 800, c: lit > 0.5 ? s.hue : "ink", a: clamp(p * 2 - 1), halo: room ? 0 : 8 });
};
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
const y = -g.h / 2 + g.bh + g.lab / 2 + 2 + g.num * 0.4;
swash(y, lit);
words(y, clamp(p * 1.6 - 0.5), lit);
if (g.num) count(-g.h / 2 + g.bh + g.num * 0.4 + 4, 44, p, lit);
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
const y = -g.h / 2 + g.bh + g.lab / 2 + 2 + g.num * 0.4,
A = c.globalAlpha,
shut = o.openAt == null ? 0 : clamp((o.openAt - t) / 0.5 + 1);
if (shut > 0 && !q.lead) {
const r = Math.min(g.bw, g.bh) * 0.13;
q.line(Pen.oval(-r * 0.3, g.ay - r * 0.3, r), { c: "mute", w: 5, close: true, p, a: 0.6 * shut });
q.line([[r * 0.45, g.ay + r * 0.45], [r * 0.9, g.ay + r * 0.9], [r * 1.35, g.ay + r * 1.35]], { c: "mute", w: 8, p, a: 0.6 * shut });
}
c.globalAlpha = A * away;
swash(y, lit);
words(y, clamp(p * 1.6 - 0.5), lit);
if (g.num) count(-g.h / 2 + g.bh + g.num * 0.4 + 4, 44, p, lit);
c.globalAlpha = A;
} else words(g.ay + g.num / 2, clamp(p * 1.7 - 0.6), lit);
if (g.num && g.pic === "box") count(g.ay - g.th / 2 + 2, 50, p, lit, g.bw - 24);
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
if (o.spec.gate) {
const T = o.spec.gate === "or" ? "有一个就行" : "缺一不可",
w = LE.measure(T, 24) + 26,
x = -(g.pic === "icon" ? 62 : g.bw / 2) + w / 2 - 22,
y = -g.h / 2 - 8,
pts = Pen.rect(x, y, w, 38, 19);
q.solid(pts, { fill: q.col(s.lit > 0.5 ? s.hue : "ink", "soft"), c: s.out > 0.5 ? "mute" : "ink", w: 3, shade: 3, seed: 7, p: clamp(a * 2 - 1) });
q.text(T, x, y, { s: 24, c: s.out > 0.5 ? "mute" : "ink", p: clamp(a * 2 - 1) });
}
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
make: s => ({ w: 0, h: 0, props: Object.assign(PROPS(), { word: s.t || "", w: 1, pass: s.halt ? 0 : 1 }), keep: ["from", "to", "kind"] }),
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
spot(o, end, t) {
const e = o.inner && o.inner[end];
if (!e) return null;
const b = LE.innerBox(e.n, e.key, t);
if (!b) return null;
const p = end ? o.path[o.path.length - 1] : o.path[0],
n = e.n.base,
[w, h] = [(e.n.g.w * e.n.k) / 2, (e.n.g.h * e.n.k) / 2],
pad = 5 * o.k,
flat = Math.abs(p[0] - n[0]) >= w - 1,
s = flat ? Math.sign(p[0] - n[0]) : Math.sign(p[1] - n[1]),
far = flat ? p[1] : p[0],
[c, r] = flat ? [b.y, b.h / 2 + pad] : [b.x, b.w / 2 + pad],
at = clamp(far, c - r, c + r);
return { b, pad, flat, p: flat ? [b.x + s * (b.w / 2 + pad), at] : [at, b.y + s * (b.h / 2 + pad)] };
},
reaches(o, t) {
const pts = this.outer(o, t);
if (!o.inner) return pts;
const [a, b] = [this.spot(o, 0, t), this.spot(o, 1, t)],
go = (u, v) => [0, 0.25, 0.5, 0.75].map(k => [lerp(u[0], v[0], k), lerp(u[1], v[1], k)]);
let P = a ? this.lean(pts, a) : pts;
if (b) P = this.lean(P.slice().reverse(), b).reverse();
return [...(a ? go(a.p, P[0]) : []), ...P, ...(b ? go(b.p, P[P.length - 1]).reverse() : [])];
},
lean(P, s) {
const i = s.flat ? 1 : 0,
d = s.p[i] - P[0][i];
if (Math.abs(d) < 1) return P;
const far = [0];
for (let k = 1; k < P.length; k++) far.push(far[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
const L = Math.min(far[far.length - 1] * 0.45, Math.max(120, Math.abs(d) * 2.2));
return P.map((p, k) => {
const u = clamp(1 - far[k] / L),
w = u * u * (3 - 2 * u) * d;
return i ? [p[0], p[1] + w] : [p[0] + w, p[1]];
});
},
outer(o, t) {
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
whole = this.reaches(o, t).map(p => [p[0] / o.k, p[1] / o.k]),
pass = V(o, "pass", t),
at = o.wallAt && whole.length - o.path.length + o.wallAt,
pts = pass >= 1 || !at ? whole : whole.slice(0, Math.max(2, Math.round(lerp(at, whole.length, pass)))),
shut = pass < 1 && !!at,
kind = o.spec.kind,
fat = (kind === "main" ? 9 : 5) * Math.pow(Math.max(0.2, V(o, "w", t)), 0.8),
dash = kind === "weak" ? [14, 13] : null,
both = kind === "both";
const one = (p, w, c, hs) => {
const st = { c, w, dash, p, hs, head: kind !== "tie" && kind !== "stop" && !shut };
if (both) {
const m = pts.length >> 1;
q.arrow(pts.slice(m), st);
q.arrow(pts.slice(0, m + 1).reverse(), st);
} else q.arrow(pts, st);
if ((kind === "stop" || shut) && p > 0.9) {
const e = pts[pts.length - 1],
d = pts[Math.max(0, pts.length - 4)],
l = Math.hypot(e[0] - d[0], e[1] - d[1]) || 1,
[x, y] = [((e[1] - d[1]) / l) * 17, (-(e[0] - d[0]) / l) * 17];
q.line([[e[0] - x, e[1] - y], [e[0] + x, e[1] + y]], { c: q.lead ? "lead" : "bad", w: Math.max(6, w), rough: 0.6 });
}
};
if (at) this.door(q, o, whole, at, pass, a, t);
if (shut) q.line(whole.slice(pts.length - 1), { c: "lead", w: 3, dash: [4, 14], p: a, rough: 0 });
const k = o.tr.lit.seg(t),
rise = k.to > k.from && !(env.film.hand && env.film.hand.sk === o.sk);
const rings = o.inner
? [0, 1].map(e => this.spot(o, e, t)).filter(s => s && s.b.w > 1).map(({ b, pad }) => Pen.rect(b.x / o.k, b.y / o.k, (b.w + pad * 2) / o.k, (b.h + pad * 2) / o.k, 12))
: [];
layers(q, s, a, (p, lit) => {
for (const r of rings) q.line(r, { c: "ink", w: 4, close: true, p, seed: 9 });
if (lit > 0) for (const r of rings) q.line(r, { c: s.hue, w: 6, close: true, seed: 9, a: lit });
one(p, fat, "ink", 20 + fat * 0.4);
if (lit <= 0) return;
const A = q.c.globalAlpha;
if (!rise) q.c.globalAlpha = A * lit;
one(rise ? lit : 1, fat + 5, s.hue, 30);
q.c.globalAlpha = A;
});
},
door(q, o, P, i, pass, a, t) {
if (pass <= 0) return;
const m = P[i],
up = o.wallUp,
g = 25 * pass,
f = o.sk.by.get(o.scene.names.get(o.spec.door || o.spec.halt)),
[w, h] = up ? [30, g * 2] : [g * 2, 30],
A = q.c.globalAlpha;
q.c.globalAlpha = A * a;
q.fill(Pen.rect(m[0], m[1], w, h, 2), { c: "bg0", any: true });
for (const s of [-1, 1]) q.line(up ? [[m[0] - 13, m[1] + g * s], [m[0] + 13, m[1] + g * s]] : [[m[0] + g * s, m[1] - 13], [m[0] + g * s, m[1] + 13]], { w: 6, rough: 0.6, c: f && V(f, "out", t) > 0.5 ? "mute" : "ink" });
const T = o.spec.doorT;
if (T && up && f && f.pos) {
const F = [(f.pos.at(t)[0] - (f.g.w * f.k) / 2) / o.k, (f.pos.at(t)[1] - (f.g.h * f.k) / 2) / o.k, f.k / o.k],
tw = LE.measure(V(f, "t", t) || "", 29) * F[2],
hit = V(f, "t", t) && m[0] + LE.measure(T, 24) / 2 > F[0] + 24 * F[2] && m[0] - LE.measure(T, 24) / 2 < F[0] + 36 * F[2] + tw && Math.abs(m[1] - 48 - F[1] - 38 * F[2]) < 34;
if (hit) q.text(T, m[0] - 20, m[1] + 46, { s: 24, al: "right", halo: 7, p: pass });
else q.text(T, m[0], m[1] - 48, { s: 24, al: "center", halo: 7, p: pass });
} else if (T) q.text(T, up ? m[0] : m[0] + 40, up ? m[1] - 48 : m[1] - 26, { s: 24, al: up ? "center" : "left", halo: 7, p: pass });
q.c.globalAlpha = A;
},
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
const v = clamp(p * 2 - 0.9) * (w.from === w.to || w.from ? 1 : clamp(w.u * 1.4));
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
const wall = o.spec.wall;
q.line(pts, { c: "ink", w: wall === "solid" ? 5 : 3.6, close: true, seed: sd, p, dash: wall === "dashed" ? [20, 15] : null });
if (wall === "solid" && !q.lead) {
const inn = Pen.rect(0, 0, w - 22, h - 22, 18);
q.line(inn, { c: "ink", w: 2.6, close: true, seed: sd + 2, p });
const n = Math.min(pts.length, inn.length);
for (let i = 0; i < n * p; i += 2) q.line([pts[i], inn[(i + 1) % n]], { w: 2, c: "mute", rough: 0.3, a: 0.7 });
}
if (lit > 0) q.line(pts, { c: s.hue, w: 6.5, close: true, seed: sd, a: lit });
q.text(V(o, "t", t), -w / 2 + (wall ? 30 : 24), -h / 2 + (wall === "solid" ? 38 : 30), { s: 29, al: "left", wt: 750, p: clamp(p * 1.6 - 0.5) });
});
cross(q, w / 2 - 6, -h / 2 + 6, 15, s.gone);
},
tell: () => "",
});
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
all = h.back ? h.w.path.slice().reverse() : h.w.path,
path = h.stop ? all.slice(0, Math.max(2, h.back ? all.length - h.w.wallAt : h.w.wallAt)) : all,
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
const HUES = new Set(["key", "flow", "bad", "ok"]);
const obj = (sk, id) => sk.by.get(id);
const there = o => !o || o.is === "frame" || o.tr.appear.k[o.tr.appear.k.length - 1].to > 0;
function wet(o, t, dur) {
if (o.wet != null || !o.tr.ink) return;
if (o.is === "wire" && !(there(obj(o.sk, o.spec.from)) && there(obj(o.sk, o.spec.to)))) return;
o.wet = t;
if (o.tr.appear.at(t + 0.05) < 1) o.tr.appear.put(t, 0.2, 1, ease.linear);
o.tr.ink.put(t, dur || 0.5, 1, ease.linear);
if (o.is !== "node") return;
for (const f of o.sk.F) if (f.wet == null && f.spec.all.every(id => (obj(o.sk, id) || {}).wet != null || !obj(o.sk, id).tr.ink)) wet(f, t + 0.1);
for (const w of o.sk.W) {
if (w.wet != null || (w.asked != null && w.asked > t)) continue;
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
function light(o, t, B, hue, dur) {
const sk = o.sk;
LE.glow.fresh(o.scene.place, t, B);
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
for (const e of o.inner || []) if (e) LE.glow.on(null, e.n, e.key, t, B, hue);
if (a && a.is === "node" && !sk.on.has(a)) lamp(a, t, hue);
lamp(o, t, hue, dur || 0.5);
if (b && b.is === "node" && !sk.on.has(b) && passes(o, t)) lamp(b, t + 0.35, hue);
return;
}
if (o.is === "node" && o.wet == null) {
const come = sk.W.filter(w => w.spec.to === o.id && passes(w, t) && !(w.asked > t) && (obj(sk, w.spec.from) || {}).wet != null);
for (const w of come) {
wet(w, t, 0.45);
lamp(w, t, hue, 0.45);
late = 0.26;
}
}
wet(o, t + late);
lamp(o, t + late, hue, dur);
SK.bridge(sk, t, hue);
}
SK.bridge = function (sk, t, hue) {
const on = (w, e) => {
const o = obj(sk, w.spec[e ? "to" : "from"]);
return sk.on.has(o) || (o && o.part.glow && LE.glow.lit(o, w.inner && w.inner[e] && w.inner[e].key));
};
for (const w of sk.W) {
if (sk.on.has(w) || !on(w, 0) || !on(w, 1) || w.asked > t) continue;
wet(w, t, 0.45);
lamp(w, t + 0.05, hue, 0.45);
}
};
SK.light = light;
SK.wet = wet;
SK.dim = dim;
const passes = (w, t) => !w.tr.pass || V(w, "pass", t) > 0.5;
const carries = w => ["go", "main", "need"].includes(w.spec.kind),
src = w => w.spec[w.spec.kind === "need" ? "to" : "from"],
dst = w => w.spec[w.spec.kind === "need" ? "from" : "to"];
SK.fall = function (sk, cuts, t = 1e9) {
const here = o => o.enterAt == null || o.enterAt <= t + 0.01,
N = sk.N.filter(here),
W = sk.W.filter(w => here(w) && passes(w, t + 0.7) && [w.spec.from, w.spec.to].every(id => !obj(sk, id) || here(obj(sk, id))));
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
LE.glow.dim(film.scenes[a.beat.si].place, a.t);
film.focus.push({ t: a.t, refs: null });
return;
}
const hue = tail(a),
rest = [],
here = film.scenes[a.beat.si].sk;
for (const { o, key } of mine(film, a, api)) {
if (o.part.glow) LE.glow.on(film, o, key || "", a.t, a.beat, hue);
else if (!o.sk || !o.tr.lit || key) rest.push(key ? o.id + "." + key : o.id);
else if (a.auto && o.enterAt > a.t) continue;
else if (a.auto && o.sk.dead.has(o.id)) a.hue = "bad";
else {
if (o.sk !== here) api.note("warn", a.beat.where, `${o.id} 在另一张线稿上，这时候看不见它`);
light(o, a.t, a.beat, hue, a.dur);
}
}
if (rest.length) film.focus.push({ t: a.t, refs: rest, end: a.beat.t2 });
});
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
const M = mine(film, a, api),
L = M.map(q => q.o).filter(o => o.sk && o.is !== "wire");
if (!L.length) return;
const cells = new Set(M.filter(q => q.key).map(q => q.o.id + "." + q.key)),
fits = w => (w.inner || []).some(e => e && cells.has(e.n.id + "." + e.key)),
sk = L[0].sk,
E = sk.W.map(w => ({ from: w.spec.from, to: w.spec.to, kind: w.spec.kind, w })).sort((a, b) => fits(b.w) - fits(a.w)),
path = SK.trail(E, L.map(o => o.id));
if (path.no) return api.note("error", a.beat.where, `run：没有从 ${path.no.join(" 走到 ")} 的线`);
const wall = path.findIndex(h => !passes(h.e.w, a.t));
if (wall >= 0) path.length = wall + 1;
if (!path.length) return api.note("error", a.beat.where, `run ${a.args[0]}：从它出去的线不止一条，或者没有，把要经过的几站都写上`);
const hops = path.map((h, i) => ({ w: h.e.w, back: h.back, to: obj(sk, h.to), stop: i === wall }));
const n = hops.length,
all = Array.from({ length: n * (a.times || 1) }, (_, i) => hops[i % n]),
long = a.dur || clamp(a.beat.t1 - a.t, 0.62 * all.length, 1.5 * all.length),
each = long / all.length;
light(L[0], a.t, a.beat);
hops.forEach((h, i) => {
const t = a.t + i * each;
wet(h.w, t, each * 0.85);
lamp(h.w, t, h.stop ? "bad" : "key", each * 0.85);
(h.w.inner || []).forEach((e, j) => e && LE.glow.on(film, e.n, e.key, t + (!!j === !h.back ? each * 0.85 : 0), a.beat));
if (h.stop) return void (h.w.shakes = h.w.shakes || []).push(t + each * 0.9);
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
for (const [name, to] of [["open", 1], ["shut", 0]])
each(name, (o, a, hue, api) => {
if (o.is !== "wire" || !o.wallAt) return api.note("error", a.beat.where, `${name} 后面写一根穿过实墙的线，像 ${name} 外面>里面；${o.id} 不是`);
light(o, a.t, a.beat, to ? "ok" : "bad");
o.tr.pass.put(a.t, a.dur || 0.7, to);
spread(o.sk, a.t);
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
const to = q.o.tr.sub || q.o.tr.cap;
if (!to) return api.note("error", a.beat.where, `note 只能记在线稿的东西和图上，${a.args[0]} 不行`);
if (q.o.tr.sub) light(q.o, a.t, a.beat);
else if (q.key) LE.glow.on(film, q.o, q.key, a.t, a.beat);
to.put(a.t + 0.1, a.dur || clamp(s.length * 0.08, 0.4, 1.4), s, ease.linear);
});
LE.verb("twin", (film, a) => {
const [o, q] = a.args.map(id => film.objs.get(id)),
p = q.pos.at(a.t),
k = (q.k * q.tr.scale.at(a.t) * (q.sk ? 1 : q.g.w / o.g.w)) / o.k;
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
const before = S => (S.plan.was && S.plan.was !== S.sk ? S.plan.was : null),
lift = S => (S.stop ? 1 : S.moved ? 0.5 : before(S) ? 0.4 : 0.1),
pace = n => Math.min(0.11, 1.1 / Math.max(1, n));
SK.ready = S => {
const n = S.sk.nodes.size,
halt = S.stop ? 2.95 : S.moved ? 1.4 : 0,
moved = S.plan.twins && S.plan.twins.size ? (S.stop ? 3.3 : before(S) ? 1.9 : 0) : 0;
return Math.max(halt, moved, S.plan.way === "in" ? 0 : lift(S) + (n - 1) * pace(n) + 0.82);
};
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
if (p.way === "in" && S.lid) t0 = Math.min(t0, (S.lid.enterAt != null ? S.lid.enterAt : S.lid.tr.appear.k[S.lid.tr.appear.k.length - 1].a) + 0.7);
for (const w of sk.W) {
const a = w.tr.pass && acts.find(a => (a.verb === "open" || a.verb === "shut") && (a.args || []).includes(w.id));
if (a && a.verb === "open") w.tr.pass.k[0].from = w.tr.pass.k[0].to = 0;
}
for (const w of sk.W) w.asked = first(w.id, v => LE.verbs[v] || v === "show" || v === "mark");
const twinOf = o => {
const q = p.twins && film.objs.get(p.twins.get(o.id));
if (q && !q.sk && q.is === o.is && o.part.glow && p.leave.includes(q.id) && !enters.has(o.id)) return q;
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
const t = old || !twin.sk ? S.t0 + 0.3 : S.t0 + 1.7;
acts.push({ src: "搬过来", verb: "twin", args: [o.id, twin.id], t, dur: 1.1, room: 1, beat: S.beats[0], auto: true, moved: !!old || !twin.sk, n: -1 });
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
SK.tow = function (film, o, t, back) {
if (!o.sk || o.is === "wire") return;
for (const w of o.sk.W) {
if (w.spec.from !== o.id && w.spec.to !== o.id) continue;
if (!back && there(w)) {
w.tr.appear.put(t, 0.4, 0, ease.io);
w.towed = true;
} else if (back && w.towed && there(film.objs.get(w.spec.from)) && there(film.objs.get(w.spec.to))) {
w.tr.appear.put(t + 0.3, 0.5, 1, ease.linear);
w.towed = false;
}
if (back && !o.tr.ink && [w.spec.from, w.spec.to].map(id => obj(o.sk, id)).every(x => x && there(x) && (x.wet != null || !x.tr.ink))) wet(w, t + 0.3);
}
};
const callings = (key, s) => [key, s.t, String(s.t || "").split(/[：:，,（(\n]/)[0], ...[].concat(s.aka || [])];
SK.hear = function (sk, text, used = new Uint8Array(text.length)) {
const words = [],
out = [];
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
const SIGN = { go: "→", main: "⇒", weak: "⇢", both: "↔", tie: "—", stop: "⊣" };
SK.words = (sk, t) => {
const name = id => {
const o = obj(sk, id);
return o ? (o.tr.t ? V(o, "t", t) : o.spec.t || id) : id;
};
const full = (w, e) => name(w.spec[e ? "to" : "from"]) + (w.inner && w.inner[e] ? "里的" + w.inner[e].key : ""),
lines = sk.W.filter(w => w.tr.appear.at(t) > 0.5).map(w => `${full(w, 0)} ${SIGN[w.spec.kind] || "→"} ${full(w, 1)}${V(w, "word", t) ? `（${V(w, "word", t)}）` : ""}`),
alone = sk.N.filter(n => n.tr.appear.at(t) > 0.5 && !sk.W.some(w => w.spec.from === n.id || w.spec.to === n.id)).map(n => name(n.id)),
gone = [...sk.N, ...sk.W].filter(o => o.tr.gone && V(o, "gone", t) > 0.5).map(o => (o.is === "wire" ? name(o.spec.from) + "到" + name(o.spec.to) + "的线" : name(o.id)));
return lines.concat(alone.length ? [alone.join("、")] : [], sk.F.map(f => `${f.spec.t}：${f.spec.all.map(name).join("、")}`), gone.length ? ["被拿掉的：" + gone.join("、")] : []).join("；");
};
SK.kin = function (sk, id, t = 1e9) {
const rel = new Map();
const walk = (way, end, start) => {
const q = [id];
const seen = new Set(q);
while (q.length) {
const x = q.shift();
for (const w of sk.W) {
if (!passes(w, t)) continue;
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
if (o.tr.appear.at(t) < 0.5 || (o.part.glow && !sk.W.some(w => [w.spec.from, w.spec.to].includes(o.id)))) continue;
const b = LE.box(film, o.id, t),
p = 10 * o.k;
if (Math.abs(x - b.x) < b.w / 2 + p && Math.abs(y - b.y) < b.h / 2 + p) best = o;
}
return best;
};
LE.innerBox = function (o, key, t, film) {
let b = null;
try {
if (film && o.part.prepare) o.sim = o.part.prepare(o, film);
const k = (o.g.alias && o.g.alias[key]) || key;
b = (o.part.plug && o.part.plug(o, k, t)) || (o.part.box && o.part.box(o, k, t));
} catch (e) {}
if (!b || film) return b;
const p = o.pos.at(t),
z = o.k * o.tr.scale.at(t);
return b.world ? b : { x: p[0] + b.x * z, y: p[1] + b.y * z, w: b.w * z, h: b.h * z };
};
SK.stage = function (film, S, seen) {
const sk = S.sk,
pl = S.place,
size = new Map(),
made = new Map(),
rest = [...sk.grid.seat].filter(([k]) => sk.nodes.get(k).is !== "knob"),
lone = !film.tall && rest.every(([, q]) => q.r0 === 0);
for (const [key, s0] of sk.nodes) {
const uid = S.names.get(key),
kind = LE.parts[s0.is] ? s0.is : "node",
roomy = lone && LE.parts[kind].lines,
fits = roomy ? Object.assign({}, LE.parts[kind].inline, { w: rest.length < 3 ? 860 : 700, h: rest.length < sk.nodes.size ? 580 : 700 }) : LE.parts[kind].inline,
spec = Object.assign(kind === "flow" ? { w: 760, h: 320 } : {}, fits, fits && kind !== "knob" ? { t: key } : null, s0, { is: kind, _tall: film.tall }),
more = seen.get(uid);
if (more) Object.assign(spec, { _notes: more.notes, _texts: more.texts });
const g = LE.parts[kind].make(spec, uid),
z = +spec.size || (kind === "node" || kind === "flow" || fits ? 1 : 0.62),
port = g.port && Object.fromEntries(Object.entries(g.port).map(([k, p]) => [k, [p[0] * z, p[1] * z]]));
const cap = more && more.notes.length && LE.parts[kind].glow ? SK.caption(more.notes, g).h : 0;
size.set(key, { w: g.w * z, h: (g.h + 2 * cap) * z, ay: (g.ay || 0) * z, port });
made.set(key, { uid, spec, g, z });
}
for (const w of sk.wires) {
const more = seen.get(S.names.get(w.id));
w.tag = [w.t].concat(more ? more.texts : []).reduce((a, b) => (tagW(b) > tagW(a) ? b : a), "");
}
for (const w of sk.wires)
for (const e of ["from", "to"]) {
const m = w[e + "Part"] && made.get(w[e]);
if (!m) continue;
const o = { id: m.uid, is: m.spec.is, spec: m.spec, part: LE.parts[m.spec.is], g: m.g, scene: S, tr: {} },
props = Object.assign({ appear: 1, scale: 1 }, m.g.props);
for (const p in props) o.tr[p] = new LE.Track(props[p]);
const b = LE.innerBox(o, w[e + "Part"], 0, film);
if (b) w[e + "Box"] = { x: b.x * m.z, y: b.y * m.z, w: b.w * m.z, h: b.h * m.z };
}
let L = SK.lay(sk, size, { x: 0, y: 0, w: film.fw - 60, h: film.fh - 52 });
if (film.tall) {
const g = sk.grid,
dial = [...g.seat.keys()].filter(k => made.get(k).spec.is === "knob"),
rest = [...g.seat].filter(([k]) => !dial.includes(k)),
K = Math.max(1, ...rest.map(([, q]) => q.r1)),
seat = new Map(rest.map(([k, q]) => [k, { c0: q.r0, c1: q.r1, r0: q.c0, r1: q.c1 }]));
const cuts = [...new Set([...seat.values()].flatMap(q => [q.r0, q.r1]))].sort((a, b) => a - b);
for (const q of seat.values()) Object.assign(q, { r0: cuts.indexOf(q.r0), r1: cuts.indexOf(q.r1) });
const R = Math.max(1, cuts.length - 1);
dial.forEach((k, i) => seat.set(k, { c0: 0, c1: K, r0: R + i, r1: R + i + 1 }));
sk.grid = { K, R: R + dial.length, N: K, seat };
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
o.z += pl.deep * 10;
sk.by.set(uid, o);
return o;
};
sk.F = sk.frames.map(f => {
const b = L.at.get(f.id),
o = add(S.names.get(f.id), { is: "frame", t: f.t, tint: f.tint, wall: f.wall, all: f.all.map(x => S.names.get(x)) }, b.p, k);
Object.assign(o.g, { w: b.w, h: b.h });
return o;
});
sk.N = [...made].map(([key, m]) => add(m.uid, m.spec, L.at.get(key).p, k * m.z, m.g));
sk.W = sk.wires.map(w => {
const o = add(S.names.get(w.id), { is: "wire", from: S.names.get(w.from), to: S.names.get(w.to), kind: w.kind, t: w.t, halt: w.halt, door: w.door && w.door.f, doorT: w.door && w.door.t }, [0, 0], k),
r = L.wires.get(w.id);
if (w.fromPart || w.toPart) o.inner = [["from", w.fromPart], ["to", w.toPart]].map(([e, p]) => (p ? { n: sk.by.get(S.names.get(w[e])), key: p } : null));
if (r) {
o.path = r.pts.map(to);
o.tagAt = r.tag && to(r.tag);
const F = (w.halt || w.door) && L.at.get(w.halt || w.door.f);
if (F) {
const inside = p => Math.abs(p[0] - F.p[0]) < (F.w * L.s) / 2 && Math.abs(p[1] - F.p[1]) < (F.h * L.s) / 2,
i = r.pts.findIndex((p, j) => j && inside(p) !== inside(r.pts[j - 1]));
if (i > 0) {
const dx = Math.abs(Math.abs(r.pts[i][0] - F.p[0]) - (F.w * L.s) / 2),
dy = Math.abs(Math.abs(r.pts[i][1] - F.p[1]) - (F.h * L.s) / 2);
Object.assign(o, { wallAt: i, wallUp: dx < dy });
}
}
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
sk.font = 38 * L.s;
return sk;
};
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE;
const PLAIN = new Set(["text", "thing", "link", "node", "wire", "frame", "token"]),
ALIKE = new Set(["flow", "tank", "scale", "lanes", "dots"]),
LONE = new Set(["flow", "tank", "scale"]);
const MOVES = new Set(["run", "open", "shut", "cut", "up", "down", "write", "set", "show", "morph"]);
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
function hasty(film, note) {
for (const o of film.order)
for (const n in o.tr) {
const k = o.tr[n].k;
if (["lit", "hue", "ink", "scale"].includes(n) || (o.part.ease && o.part.ease[n.split(".").pop()])) continue;
for (let j = 1; j + 1 < k.length; j++) {
const A = k[j],
B = k[j + 1];
if (A.from === A.to || B.to !== A.from || B.a - A.b > (n === "out" ? 1.6 : 0.5)) continue;
const w = film.now(A.a + 0.2).beat;
note("warn", w ? w.where : "", `${o.id}${n === "appear" || n === "out" ? "" : "." + n} 刚变好就又变回去，来不及看清：让它挂在更早的字上，或者这句后面多停一会儿（hold）`);
}
}
}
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
for (const w of film.src.terms || []) {
const b = bs.find(b => b.text.includes(w)),
s = b && film.scenes[b.si],
drawn = s && s.sk && [...s.sk.N, ...s.sk.W, ...s.sk.F].some(o => String(o.spec.t || "").includes(w));
if (b && !drawn && !s.beats.some(x => x.i <= b.i && turned(x))) note("warn", b.where, `“${w}”只是报了名字，这一幕到这儿图上什么都没变过：先让图动一下（改个数、走一趟、拿掉一处），再说这个词；或者在说它的字上挂 "note 图上那样东西 ${w}"`);
}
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
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step, Pen } = LE;
const fit = (b, asp) => [b.x, b.y, Math.max(b.w, b.h * asp)];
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
LE.where = function (film, t) {
const C = film.cam;
let i = C.length - 1;
while (i > 0 && C[i].a > t) i--;
let go = 0;
for (const c of C) if (c.dur) go = Math.max(go, Math.min(step(c.a - 0.05, c.a + 0.25, t), 1 - step(c.a + c.dur, c.a + c.dur + 0.35, t)));
return { place: C[i].at, go: C[i].at ? go : 1 };
};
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
return 0.4;
};
return lerp(i ? want(F[i - 1]) : 1, want(F[i]), step(0, 0.45, t - F[i].t));
};
const peek = (b, v, fw, fh) => {
const ox = Math.min(b.x + b.w / 2, v[0] + fw) - Math.max(b.x - b.w / 2, v[0] - fw),
oy = Math.min(b.y + b.h / 2, v[1] + fh) - Math.max(b.y - b.h / 2, v[1] - fh);
if (ox <= 0 || oy <= 0) return 0;
const see = Math.max((ox * oy) / (b.w * b.h || 1), (ox * oy) / (4 * fw * fh));
return step(0.5, 0.86, see);
};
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
if (b && o.scene.place !== now.place && now.go < 1) al *= lerp(o.is === "wire" && o.scene.place.deep <= now.place.deep ? 0 : peek(b, v, fw, fh), 1, now.go);
if (al <= 0.004) continue;
const env = {
film,
t,
z: (k * film.fw) / v[2],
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
if (o.cap && !over) LE.sketch.drawCaption(q, o, t);
g.restore();
}
g.save();
g.translate(cx - v[0] * s, cy - v[1] * s);
g.scale(s, s);
for (const m of film.marks) {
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
const bare = r.o.is === "thing" && !r.o.g.lab;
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
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp } = LE,
SR = 24000;
const V = (LE.voice = {});
const b64 = s => {
const r = atob(s),
u = new Uint8Array(r.length);
for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i);
return u;
};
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
return new C(1, 1, 44100);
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
V.pack = async function (pack) {
if (typeof pack === "string") pack = await (await fetch(pack)).json();
const isUrl = a => a.length < 2000 && /^(https?|blob|data):|\.(mp3|wav|ogg|m4a|webm)(\?.*)?$/i.test(a);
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
if (u[0] === 82 && u[1] === 73 && u[2] === 70 && u[3] === 70) return decode(u);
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
LE.clocks = {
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
if (u && !live) return t;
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
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step } = LE;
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
const renderMd = src => {
const inline = s => {
const codes = [];
let t = String(s).replace(/`([^`\n]+)`/g, (_, c) => {
codes.push(`<code>${esc(c)}</code>`);
return `\x00C${codes.length - 1}\x00`;
});
t = esc(t);
t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) =>
/^(?:https?:|mailto:|#)/i.test(url) ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>` : `${label} (${url})`
);
t = t.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
t = t.replace(/__([^_]+)__/g, "<strong>$1</strong>");
t = t.replace(/~~([^~]+)~~/g, "<del>$1</del>");
t = t.replace(/(^|[^\w*])\*([^\s*][^*]*?[^\s*]|[^\s*])\*(?!\*)/g, "$1<em>$2</em>");
return t.replace(/\x00C(\d+)\x00/g, (_, i) => codes[+i]);
};
const splitRow = ln => ln.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
const isSep = ln => /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(ln) && ln.includes("-");
const isBlockStart = (ls, i) => {
const ln = ls[i];
if (!ln || !ln.trim()) return true;
if (/^\s*(?:```|~~~)/.test(ln)) return true;
if (/^\s*#{1,6}\s+/.test(ln)) return true;
if (/^\s*(?:[-*_]\s*){3,}$/.test(ln)) return true;
if (/^\s*>/.test(ln)) return true;
if (/^\s*(?:[-*+]|\d+\.)\s+/.test(ln)) return true;
if (ln.includes("|") && i + 1 < ls.length && isSep(ls[i + 1])) return true;
return false;
};
const blocks = text => {
const ls = String(text || "").replace(/\r\n?/g, "\n").split("\n"),
out = [];
let i = 0;
while (i < ls.length) {
const ln = ls[i];
if (!ln.trim()) {
i++;
continue;
}
const fm = ln.match(/^\s*(```|~~~)(.*)$/);
if (fm) {
const fence = fm[1],
buf = [];
i++;
while (i < ls.length && !new RegExp("^\\s*" + fence + "\\s*$").test(ls[i])) buf.push(ls[i++]);
if (i < ls.length) i++;
out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`);
continue;
}
const hm = ln.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
if (hm) {
const lv = hm[1].length;
out.push(`<h${lv}>${inline(hm[2])}</h${lv}>`);
i++;
continue;
}
if (/^\s*(?:[-*_]\s*){3,}$/.test(ln)) {
out.push("<hr>");
i++;
continue;
}
if (/^\s*>/.test(ln)) {
const buf = [];
while (i < ls.length && /^\s*>/.test(ls[i])) buf.push(ls[i++].replace(/^\s*>\s?/, ""));
out.push(`<blockquote>${blocks(buf.join("\n"))}</blockquote>`);
continue;
}
if (ln.includes("|") && i + 1 < ls.length && isSep(ls[i + 1])) {
const head = splitRow(ln),
aligns = splitRow(ls[i + 1]).map(c => (/^:-+:$/.test(c) ? "center" : /^-+:$/.test(c) ? "right" : "left"));
i += 2;
const rows = [];
while (i < ls.length && ls[i].trim() && ls[i].includes("|")) rows.push(splitRow(ls[i++]));
const ths = head.map((c, j) => `<th style="text-align:${aligns[j] || "left"}">${inline(c)}</th>`).join(""),
trs = rows.map(r => `<tr>${head.map((_, j) => `<td style="text-align:${aligns[j] || "left"}">${inline(r[j] || "")}</td>`).join("")}</tr>`).join("");
out.push(`<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`);
continue;
}
if (/^\s*(?:[-*+]|\d+\.)\s+/.test(ln)) {
const stack = [];
let html = "";
const closeTo = ind => {
while (stack.length && stack[stack.length - 1].ind > ind) {
html += `</li></${stack.pop().tag}>`;
}
};
while (i < ls.length) {
const lm = ls[i].match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
if (!lm) break;
const ind = lm[1].replace(/\t/g, "  ").length,
tag = /\d+\./.test(lm[2]) ? "ol" : "ul",
body = lm[3].replace(/^\[ \]\s+/, "☐ ").replace(/^\[[xX]\]\s+/, "☑ ");
if (!stack.length || ind > stack[stack.length - 1].ind) {
stack.push({ ind, tag });
html += `<${tag}><li>${inline(body)}`;
} else {
closeTo(ind);
if (stack.length && stack[stack.length - 1].tag !== tag) {
html += `</li></${stack.pop().tag}><${tag}><li>${inline(body)}`;
stack.push({ ind, tag });
} else {
html += `</li><li>${inline(body)}`;
}
}
i++;
}
while (stack.length) html += `</li></${stack.pop().tag}>`;
out.push(html);
continue;
}
const p = [ln];
i++;
while (i < ls.length && !isBlockStart(ls, i)) p.push(ls[i++]);
out.push(`<p>${p.map(inline).join("<br>")}</p>`);
}
return out.join("\n");
};
return blocks(src);
};
const dark = th => {
const m = /^#(..)(..)(..)$/.exec(th.bg0);
return !!m && parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16) < 384;
};
const MOON = '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" fill="currentColor"/>',
SUN = '<circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>';
const CSS = th => `
.le,.le *{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}
.le{position:fixed;inset:0;overflow:hidden;background:${th.bg1};color:${th.ink};color-scheme:${dark(th) ? "dark" : "light"};font-family:${LE.font};user-select:none;-webkit-user-select:none}
.le button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
.le button:focus-visible,.le [tabindex]:focus-visible{outline:3px solid ${th.key};outline-offset:3px;border-radius:8px}
.le-cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y}
.le-asks{position:absolute;left:clamp(14px,2.5vw,40px);right:clamp(14px,2.5vw,40px);top:0;height:var(--band);display:flex;align-items:center;gap:.6em;font-size:clamp(14px,1.45vw,21px);font-weight:700;white-space:nowrap;opacity:0;pointer-events:none}
.le-asks i{font-style:normal;font-size:.86em;padding:.14em .62em .18em;border-radius:7px;background:${th.soft.ink};color:${th.word.mute};flex:none}
.le-asks span{overflow:hidden;text-overflow:ellipsis}
.le-sub{position:absolute;left:6%;right:6%;bottom:72px;min-height:1.5em;display:flex;align-items:center;justify-content:center;text-align:center;font-size:clamp(18px,2.15vw,29px);font-weight:650;line-height:1.42;pointer-events:none;text-shadow:0 0 5px ${th.bg0},0 0 5px ${th.bg0},0 0 9px ${th.bg0},0 0 14px ${th.bg0}}
.le-sub span{text-wrap:balance}
.le-sub b{font-weight:800;color:var(--c);background:linear-gradient(var(--c),var(--c)) 0 96%/0 3px no-repeat;transition:background-size .32s}
.le-sub b.on{background-size:100% 3px}
.le-ui{position:absolute;left:0;right:0;bottom:0;padding:0 clamp(12px,2.2vw,32px) 12px;transition:opacity .3s;z-index:1}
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
@media (min-width:900px){.le.clean .le-sub.up{bottom:22px}.le .le-sub.up.tight{bottom:66px;font-size:clamp(15px,1.55vw,20px);line-height:1.3}.le.clean .le-sub.up.tight{bottom:18px}}
.le-ask{position:absolute;left:0;right:0;bottom:66px;display:flex;gap:14px;justify-content:center;align-items:center;flex-wrap:wrap;padding:0 20px}
.le-ask button{padding:.42em 1.15em .46em;border-radius:13px;background:${th.card};border:2.5px solid ${th.ink};font-size:clamp(16px,1.6vw,21px);font-weight:700;box-shadow:3px 4px 0 ${th.shade};transition:transform .12s}
.le-ask button:hover{transform:translateY(-3px)}
.le-ask button.yes{background:${th.soft.ok};border-color:${th.ok}}.le-ask button.no{background:${th.soft.bad};border-color:${th.bad}}
.le-ask em{font-style:normal;font-size:clamp(15px,1.5vw,20px);font-weight:650}.le-ask em i{display:inline-block;width:.8em;height:.8em;border-radius:50%;margin:0 .4em 0 1em;border:2px solid ${th.ink};vertical-align:-.05em}
.le-ask span{padding:.4em .9em;border-radius:12px;background:${th.soft.key};font-size:clamp(15px,1.6vw,20px);font-weight:700;color:${th.word.key}}
.le .le-ask button.go{background:none;border-color:transparent;box-shadow:none;color:${th.word.mute}}.le .le-ask button.go:hover{color:${th.ink}}
.le.solo .le-ask button.go{display:none}
.le-over h2 i{display:inline-flex;gap:8px;flex:none;font-style:normal}.le .le-dn{padding:0 9px;display:inline-flex;align-items:center;gap:6px;flex:none}.le-dn svg{width:18px;height:18px;display:block}
.le .le-veil{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:clamp(16px,2.4vw,28px);align-items:flex-start;text-align:left;width:100%;padding:0 50% 6vh clamp(24px,5.4vw,96px);transition:opacity .42s}
.le-veil h1{font-size:clamp(28px,3.9vw,58px);line-height:1.24;font-weight:850;letter-spacing:-.01em;text-wrap:balance}
@media (max-aspect-ratio:1/1){.le .le-veil{justify-content:flex-start;padding:11vh 7vw 0}.le-veil h1{font-size:clamp(28px,7.6vw,56px)}}
.le-veil p{font-size:clamp(14px,1.4vw,18px);color:${th.mute};font-weight:600}
.le-go{display:inline-flex;align-items:center;gap:14px;font-size:clamp(17px,1.7vw,22px)!important;font-weight:750!important}
.le-go i{width:66px;height:66px;border-radius:50%;background:${th.key};border:3px solid ${th.ink};box-shadow:3px 5px 0 ${th.shade};display:grid;place-items:center;transition:transform .15s}
.le-go:hover i{transform:scale(1.07)}.le-go i:after{content:"";border-left:20px solid ${th.ink};border-top:12px solid transparent;border-bottom:12px solid transparent;margin-left:5px}
.le-over{position:absolute;inset:0;z-index:2;overflow:auto;background:${th.bg0};padding:clamp(14px,2.4vw,30px) clamp(16px,3.2vw,44px)}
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
.le-keep{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:16px clamp(18px,2.4vw,40px);margin-top:clamp(16px,2.2vh,24px);padding-top:clamp(14px,2vh,20px);border-top:2.5px solid ${th.ink}}
.le-keep h3{font-size:15px;color:${th.word.key};margin-bottom:7px}.le-keep p{font-size:16.5px;line-height:1.6;margin-bottom:5px}
.le-md-mask{position:absolute;inset:0;z-index:4;display:grid;place-items:center;padding:clamp(12px,2.5vw,28px);background:${dark(th) ? "rgba(0,0,0,.62)" : "rgba(0,0,0,.38)"}}
.le-md-dlg{width:min(840px,100%);max-height:min(86vh,900px);display:flex;flex-direction:column;border-radius:14px;background:${th.bg0};border:2px solid ${th.ink};box-shadow:0 18px 48px rgba(0,0,0,.34);overflow:hidden}
.le-md-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px;border-bottom:1.5px solid ${th.ink}24;flex:none}
.le-md-hd strong{font-size:16px;font-weight:750;letter-spacing:.01em}
.le-md-acts{display:inline-flex;align-items:center;gap:8px;flex:none}
.le-md-acts button{font-size:14px;font-weight:650;padding:5px 12px;border-radius:8px;border:1.5px solid ${th.ink}40;background:${th.ink}0a;color:${th.ink}}
.le-md-acts button:hover{background:${th.ink}1a;border-color:${th.ink}88}
.le-md-body{flex:1;overflow:auto;padding:clamp(16px,2.4vw,28px);font-size:15.5px;line-height:1.78;color:${th.ink};user-select:text;-webkit-user-select:text;word-break:break-word}
.le-md-body>*:first-child{margin-top:0}.le-md-body>*:last-child{margin-bottom:0}
.le-md-body h1,.le-md-body h2,.le-md-body h3,.le-md-body h4,.le-md-body h5,.le-md-body h6{margin:1.25em 0 .5em;line-height:1.35;font-weight:800}
.le-md-body h1{font-size:1.5em;padding-bottom:.3em;border-bottom:1.5px solid ${th.ink}24}
.le-md-body h2{font-size:1.28em;padding-bottom:.22em;border-bottom:1px solid ${th.ink}1c}
.le-md-body h3{font-size:1.12em}
.le-md-body p{margin:.72em 0}
.le-md-body ul,.le-md-body ol{margin:.65em 0;padding-left:1.55em}
.le-md-body li{margin:.28em 0}
.le-md-body blockquote{margin:.85em 0;padding:.4em 0 .4em 14px;border-left:3px solid ${th.ink}55;color:${th.word.mute}}
.le-md-body blockquote p{margin:.35em 0}
.le-md-body hr{border:0;border-top:1.5px solid ${th.ink}24;margin:1.2em 0}
.le-md-body code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.88em;padding:.14em .4em;border-radius:5px;background:${th.ink}10}
.le-md-body pre{margin:.85em 0;padding:12px 14px;border-radius:10px;background:${th.ink}0c;border:1px solid ${th.ink}1e;overflow:auto;line-height:1.55}
.le-md-body pre code{padding:0;background:none;font-size:13.5px}
.le-md-body table{width:100%;border-collapse:collapse;margin:.9em 0;font-size:.94em}
.le-md-body th,.le-md-body td{padding:7px 11px;border:1px solid ${th.ink}26;text-align:left;vertical-align:top}
.le-md-body th{background:${th.ink}0e;font-weight:750}
.le-md-body a{color:${th.ink};text-decoration:underline;text-underline-offset:3px}
.le-md-body del{opacity:.65}
.le-toast{position:absolute;z-index:5;left:50%;top:26px;transform:translateX(-50%);padding:10px 18px;border-radius:12px;background:${th.ink};color:${th.bg0};font-size:15px;font-weight:650;max-width:86vw;text-align:center}
.le [hidden]{display:none!important}
@media (max-width:1100px){.le-ask{gap:8px 10px;padding:0 10px}.le-ask button{padding:.3em .85em .34em}}
@media (max-aspect-ratio:1/1){.le-ov-view{height:clamp(280px,46vh,520px)}}
@media (max-width:640px){.le-sub{left:4%;right:4%;min-height:2.9em}.le-row .hide-s{display:none}.le-ov-stage{gap:6px}.le .le-ov-nav{width:32px;height:32px;font-size:20px}}
@media (prefers-reduced-motion:reduce){.le *{transition:none!important}}`;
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
if (has("sheet")) return false;
const b = opt.mount ? opt.mount.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
return b.height > b.width * 1.12;
};
let map = null,
film = LE.compile(lesson, null, { tall: upright() }),
clock = null,
voice = null;
const solo = has("clean") || has("frame") || has("sheet");
const own =
(typeof themeName === "object" ? Object.assign({}, LE.themes.paper, themeName) : LE.themes[themeName]) ||
LE.themes[themeName === "auto" && matchMedia("(prefers-color-scheme:dark)").matches ? "night" : "paper"],
look = {
get: () => {
if (has("night")) return true;
if (has("day") || solo) return has("day") ? false : null;
try {
const v = localStorage.getItem("le-look");
return v ? v === "night" : null;
} catch (e) {
return null;
}
},
put: v => {
try {
localStorage.setItem("le-look", v ? "night" : "day");
} catch (e) {}
},
},
dress = v => (v == null || v === dark(own) ? own : LE.themes[v ? "night" : "paper"]);
let th = dress(look.get());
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
mdMask = el("le-md-mask"),
toast = el("le-toast");
(opt.mount || document.body).appendChild(root);
root.append(cv, asks, ask, sub, ui, tip, veil, over, mdMask, toast);
ui.append(tr, row);
ask.hidden = tip.hidden = over.hidden = mdMask.hidden = toast.hidden = true;
if (!opt.mount) document.body.style.margin = "0";
row.innerHTML = `<button class="le-pp" aria-label="播放或暂停">▶</button><span class="le-tm"></span><span class="le-ch"></span><button class="le-sd hide-s"></button><button class="le-sp" title="语速">1x</button><button class="le-dn"></button><button class="le-ov" title="总览 (O)">总览</button><button class="le-ai hide-s" title="复制这一刻的上下文 (C)">问 AI</button>`;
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
twist = null,
spin = null,
ended = false;
const lamp = () => {
const to = dark(th) ? "白天" : "黑夜";
for (const k of root.querySelectorAll(".le-dn")) {
k.innerHTML = `<svg viewBox="0 0 24 24">${dark(th) ? SUN : MOON}</svg><span class="hide-s">${to}</span>`;
k.title = `换成${to} (N)`;
k.setAttribute("aria-label", "换成" + to);
k.onclick = flip;
}
};
function flip() {
look.put(!dark(th));
th = dress(!dark(th));
st.textContent = CSS(th);
for (const s of [stage, mini]) {
s.th = th;
s.pen = new LE.Pen(s.g, th);
s.sp.clear();
}
lamp();
lastSub = "";
if (film.hand) board();
draw();
if (!over.hidden) drawOver();
}
const say = (m, ms = 2600) => {
toast.textContent = m;
toast.hidden = false;
clearTimeout(say.k);
say.k = setTimeout(() => (toast.hidden = true), ms);
};
let room = null,
still = null;
const resize = () => {
const w = root.clientWidth,
h = root.clientHeight,
two = w <= 640 ? 38 : 0,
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
const calm = b => Math.max(b.t2 - b.think, b.t1 + 0.16),
held = () => {
if (on || solo || !veil.hidden) return null;
const { beat: b } = film.now(t);
return b && b.think && t >= calm(b) - 0.01 && t < b.t2 - 0.02 ? b : null;
};
let run = false,
fresh = false,
beatAt = 0;
function stir() {
const w = held();
if (!w || !w.src.try) return;
if (fresh && t > w.t2 - 0.3) {
const z = calm(w);
for (const [k, old] of tamper.was) {
const v = k.at(t);
k.k = old.filter(s => s.a <= z);
k.put(z - 0.002, 0, v);
}
t = z;
}
fresh = false;
run = true;
}
function prompt(b) {
if (film.hand || (tamper && tamper.free)) return;
const inside = veil.hidden && b.think && t >= b.t1 + 0.15 && t < b.t2 - 0.02;
sub.classList.toggle("up", !!inside);
ask.classList.toggle("side", !!inside);
if (!inside) {
sub.style.bottom = "";
sub.classList.remove("tight");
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
const ok = S.answer == null || i === S.answer,
L = ask.querySelectorAll("button"),
sign = (n, c, m) => L[n] && ((L[n].className = c), S.answer != null && (L[n].textContent = m + L[n].textContent));
sign(i, ok ? "yes" : "no", ok ? "✓ " : "✗ ");
if (!ok) sign(S.answer, "yes", "✓ ");
setTimeout(() => film.now(t).beat === b && go(b.t2 + 0.01, true), ok ? 800 : 1600);
};
ask.append(k);
});
else {
const h = document.createElement("span");
h.textContent = b.hint;
ask.append(h);
}
const k = document.createElement("button");
k.className = S.ask ? "go" : "";
k.textContent = S.ask ? "先不选，继续" : "继续";
k.onclick = () => go(b.t2 + 0.01, true);
ask.append(k);
picks.delete(b.i);
}
const w = root.clientWidth;
sub.style.bottom = w < 900 ? 74 + ask.offsetHeight + "px" : "";
sub.classList.toggle("tight", w >= 900 && LE.measure(sub.textContent, clamp(w * 0.0215, 18, 29)) > w * 0.46);
}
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
film.hand = { sk, id: o.id, rel: LE.sketch.kin(sk, o.id, t), gone, dead: LE.sketch.fall(sk, gone, t), u: was ? was.u : 0, to: 1 };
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
btn(asking() ? "接着选" : "继续讲", play);
}
const asking = () => (held() || { src: {} }).src.ask;
const letGo = () => {
spin = null;
run = false;
if (tamper && tamper.free) {
restore();
ask.hidden = true;
lastSub = "";
}
if (!film.hand) return;
film.hand = null;
ask.hidden = true;
lastSub = "";
};
function poke(x, y) {
const { beat: b } = film.now(t);
if (!b.src.try || t < b.t1 || t >= b.t2) return false;
const id = b.tryId,
key = stage.hit(film, x, y, t, id);
if (!key) return false;
const o = film.objs.get(id),
r = o.part.poke && o.part.poke(o, key, Math.max(t, Math.min(t + 0.4, b.t2 - 0.01)));
if (!r) return false;
if (!tamper) tamper = { a: b.t1, b: b.t2, was: new Map(), sims: new Set() };
fresh = true;
stir();
force(o, r.prop, r.to, on || run ? 0.35 : 0);
LE.prepare(film, tamper.sims);
return true;
}
function force(o, prop, to, dur) {
const k = o.tr[prop];
if (!tamper.was.has(k)) tamper.was.set(k, k.k.slice());
k.k = tamper.was.get(k).filter(s => s.a <= t);
dur ? k.put(t, dur, to) : k.put(t - 0.002, 0, to);
tamper.sims.add(o);
}
function restore() {
for (const [k, old] of tamper.was) k.k = old;
LE.prepare(film, tamper.sims);
tamper = null;
}
const local = (o, x, y) => {
const V = stage.v,
p = o.pos.at(t),
k = o.k * o.tr.scale.at(t);
return [(V.x + (x - V.cx) / V.s - p[0]) / k, (V.y + (y - V.cy) / V.s - p[1]) / k];
};
function knobAt(x, y) {
if (!stage.v || !over.hidden || !veil.hidden) return null;
const pl = film.now(t).scene.place;
for (const o of film.order) {
if (!o.part.grab || o.scene.place !== pl || o.tr.appear.at(t) < 0.5) continue;
const v = o.part.grab(o, ...local(o, x, y), false);
if (v != null) return { o, v };
}
return null;
}
function turn(o, v) {
const { beat: b } = film.now(t),
trying = b.src.try && t >= b.t1 && t < b.t2;
if (film.hand) letGo();
if (!trying && on) pause();
if (!tamper) {
tamper = trying ? { a: b.t1, b: b.t2, was: new Map(), sims: new Set() } : { a: t, b: t, free: true, was: new Map(), sims: new Set() };
if (tamper.free) {
ask._b = null;
ask.hidden = false;
ask.classList.remove("side");
ask.innerHTML = "<em>拧着看，别处会跟着变</em>";
const k = document.createElement("button");
k.textContent = asking() ? "放回去，接着选" : "放回去，继续讲";
k.onclick = play;
ask.append(k);
}
}
stir();
for (const [q, prop, to] of LE.twist(o, v)) force(q, prop, to, 0);
LE.prepare(film, tamper.sims);
draw();
}
const mark = () => {
$(".le-pp").textContent = on ? "❚❚" : "▶";
wake();
};
async function play() {
const w = held(),
away = w && w.src.ask && (film.hand || (tamper && tamper.free));
letGo();
if (away) return draw();
if (w) return go(w.t2 + 0.01, true);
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
if (spin) {
const u = clamp((performance.now() - spin.at) / 650);
turn(spin.o, lerp(spin.from, spin.to, ease.io(u)));
if (u >= 1) spin = null;
}
const H = film.hand;
if (H && H.u < 1) {
H.u = Math.min(1, H.u + 0.09);
draw();
}
const last = beatAt,
w = run && !drag && held();
beatAt = performance.now();
if (w) {
t = Math.min(w.t2 - 0.06, t + Math.min(0.1, (beatAt - last) / 1000) * speed);
run = t < w.t2 - 0.06;
return draw();
}
if (!on || drag) return;
const n = clock.now(),
{ beat: b } = film.now(n);
if (!solo && b && b.think && n >= calm(b) && n < b.t2 - 0.02) {
t = n;
pause();
run = !!(tamper && b.src.try);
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
s.render(Object.assign({}, film, { focus: [{ t: -1, refs: null }], hand: null }), x);
};
const posterAt = () => {
const p = lesson.poster,
b = typeof p === "string" && film.beats.find(b => b.text.includes(p));
return b ? b.t1 : typeof p === "number" ? clamp(p, 0, film.total) : film.beats[0] && film.scenes[0].sk ? film.beats[0].t1 - 0.05 : film.scenes[0] ? film.scenes[0].t1 - 0.4 : 0;
};
const keyT = s => {
if (s.sk) return s.t1 - 0.05;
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
function showSource(open) {
if (!open) {
mdMask.hidden = true;
return;
}
const raw = String(film.source || "").trim();
if (!raw) return;
mdMask.innerHTML = "";
const dlg = el("le-md-dlg"),
hd = el("le-md-hd", "div", `<strong>原始资料</strong><span class="le-md-acts"><button class="le-md-cp">复制原文</button><button class="le-md-x">关闭</button></span>`),
body = el("le-md-body", "div", renderMd(raw));
hd.querySelector(".le-md-x").onclick = () => showSource(false);
hd.querySelector(".le-md-cp").onclick = async () => {
try {
await navigator.clipboard.writeText(raw);
} catch (e) {
const a = document.createElement("textarea");
a.value = raw;
root.append(a);
a.select();
document.execCommand("copy");
a.remove();
}
say("原始资料已复制");
};
dlg.append(hd, body);
mdMask.append(dlg);
mdMask.onclick = e => {
if (e.target === mdMask) showSource(false);
};
mdMask.hidden = false;
body.scrollTop = 0;
}
function overview(open, idx) {
if (!open) {
showSource(false);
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
const hasSrc = !!String(film.source || "").trim();
const hd = el("", "h2", `<span>${esc(film.one || film.title)}</span><i>${hasSrc ? '<button class="le-src">原始资料</button>' : ""}<button class="le-dn"></button><button class="le-bk">回到画面</button></i>`);
if (hasSrc) hd.querySelector(".le-src").onclick = () => showSource(true);
hd.querySelector(".le-bk").onclick = () => overview(false);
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
lamp();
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
veil.onclick = () => play();
$(".le-pp").onclick = () => (on ? pause() : play());
$(".le-ov").onclick = () => overview(over.hidden);
lamp();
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
cv.addEventListener("pointerdown", e => {
const K = knobAt(e.clientX, e.clientY);
cv._mine = !!K;
if (!K) return;
cv.setPointerCapture(e.pointerId);
fresh = true;
if (K.o.g.pills) spin = { o: K.o, from: K.o.tr.v.at(t), to: K.v, at: performance.now() };
else {
twist = K.o;
turn(K.o, K.v);
}
});
cv.addEventListener("pointermove", e => {
if (twist) turn(twist, twist.part.grab(twist, ...local(twist, e.clientX, e.clientY), true));
});
for (const n of ["pointerup", "pointercancel"]) cv.addEventListener(n, () => (twist = null));
cv.onclick = e => {
if (cv._mine) return void (cv._mine = false);
if (poke(e.clientX, e.clientY)) return draw();
if (touch(e.clientX, e.clientY)) return;
if (film.hand) {
letGo();
return draw();
}
const w = held();
if (w) return say(w.src.ask ? "选一个，或者点“先不选，继续”" : "试好了，点“继续”接着讲");
on ? pause() : play();
if (!on && !touch.told) {
const { scene: s } = film.now(t),
knobs = film.order.some(o => o.part.grab && o.scene.place === s.place),
wires = s.sk && s.sk.W.length;
if (!knobs && !wires) return;
touch.told = true;
say(knobs ? "停住了。图上的旋钮可以自己拖" : "停住了。点一样东西，看它从哪来、通向哪");
}
};
root.addEventListener("pointermove", e => {
wake();
const knob = ask._b && ask._b.tryId && stage.hit(film, e.clientX, e.clientY, t, ask._b.tryId);
cv.style.cursor = twist ? "grabbing" : knobAt(e.clientX, e.clientY) ? "grab" : knob || (over.hidden && under(e.clientX, e.clientY)) ? "pointer" : "";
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
if (!mdMask.hidden) {
if (k === "escape") {
e.preventDefault();
showSource(false);
} else if (k === "n" || k === "t") flip();
return;
}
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
} else if (k === "n" || k === "t") flip();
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
else if (k === "n" || k === "t") flip();
else if (k === "f")
document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen && root.requestFullscreen();
else return;
wake();
});
addEventListener("resize", resize);
const api = () => ({
film,
touch,
flip,
held,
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
if (!veil.hidden) return remap(m);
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
if (has("clean") || has("frame")) {
ui.hidden = true;
root.classList.add("clean", "solo");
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
LE.rest = (film, b) => Math.max(b.t0, b.t2 - b.think - 0.3);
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
document.documentElement.dataset.sheet = Math.ceil(box.lastElementChild.getBoundingClientRect().bottom + scrollY + 32);
};
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, Pen, Track, part } = LE;
const V = (o, n, t) => o.tr[n].at(t);
const Glow = (LE.glow = {});
const bulbs = pl => (pl.bulbs = pl.bulbs || { beat: null, on: new Set() });
Glow.dim = (pl, t) => {
for (const L of bulbs(pl).on) {
L.lit.cut(t);
L.lit.put(t, 0.35, 0, ease.linear);
}
bulbs(pl).on.clear();
};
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
Glow.lit = (o, key) => [...(o.lamps || [])].some(([k, L]) => bulbs(o.scene.place).on.has(L) && (!key || k === key || k === ((o.g.alias || {})[key] || key)));
Glow.set = function (film, o, prop, a) {
let key = o.part.lights ? o.part.lights(o, prop) : undefined;
if (key === undefined) {
key = prop;
while (key && !(o.part.box && o.part.box(o, key, a.t))) key = key.includes(".") ? key.slice(0, key.lastIndexOf(".")) : "";
if (!key) return;
}
if (key != null) Glow.on(film, o, key, a.t, a.beat);
else Glow.fresh(o.scene.place, a.t, a.beat);
};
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
LE.anyHot = (o, t) => (o.lamps ? Math.max(0, ...[...o.lamps].map(([k, L]) => (k ? L.lit.at(t) : 0))) : 0);
Glow.cards = function (scenes, P, si, names) {
const out = new Map(),
add = (name, s, own) => {
const part = s && LE.parts[s.is];
if (part && part.glow) out.set(names.get(name) || name, { uid: names.get(name) || name, name, spec: s, part, own });
};
for (let j = 0; j <= si; j++) if (P[j].home === P[si].home) for (const [n, s] of Object.entries(scenes[j].stage || {})) add(n, s, true);
if (P[si].sk) for (const [n, s] of P[si].sk.nodes) add(n, s, false);
for (let j = 0; j <= si; j++) if (P[j].home === P[si].home) for (const id of P[j].leave) for (const [k, c] of out) if (c.uid === id) out.delete(k);
return [...out.values()];
};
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
for (const id of q.leave) stood.delete(id);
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
if (latin.test(w) && (/\w/.test(text[i - 1] || "") || /\w/.test(text[i + w.length] || ""))) continue;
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
for (const id of ids) out.push({ id, i, len: w.length });
}
return out;
};
Glow.whose = function (cards, names, ref) {
const s = String(ref),
i = s.indexOf("."),
head = i < 0 ? s : s.slice(0, i);
if (names.has(head) || cards.some(c => c.uid === head)) return [];
const get = w => [...new Set(cards.flatMap(c => (c.part.hears ? c.part.hears(c.spec) : []).filter(x => String(x[0]) === w).map(x => c.uid + "." + x[1])))];
const all = get(s);
return all.length || i < 0 ? all : get(head).map(x => x + s.slice(i));
};
Glow.ready = sc => {
const L = [...Object.values(sc.stage || {}), ...Object.values((sc.sketch && sc.sketch.nodes) || {})].filter(s => s && LE.parts[s.is] && LE.parts[s.is].glow && s.is !== "knob");
return L.length ? 0.7 + 0.3 * Math.min(3, L.length - 1) : 0;
};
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
nw = LE.measure(name, fs) + (s.pick ? 26 : 58);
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
if (s._tall) kw = clamp(860 - nw - tail, 300, KW);
x = nw + kw + tail;
}
return { w: x, h: 84, fs, name, nw, kw, pills, tail: x - nw - kw, a: s.from != null ? +s.from : 0, b: s.to != null ? +s.to : 1, props: { v: start(s) } };
},
text(o, v) {
if (o.spec.unit === "%" && Math.max(Math.abs(o.g.a), Math.abs(o.g.b)) <= 1) return kit.num(v * 100, 1) + "%";
if (o.spec.unit === "%" && !o.spec.step) return kit.num(v, 1) + "%";
const st = o.spec.step || (o.g.b - o.g.a) / 100,
d = Math.min(3, o.spec.step ? (String(+st).split(".")[1] || "").length : Math.max(0, -Math.floor(Math.log10(st) + 1e-9)));
return (o.spec.step ? Math.round(v / st) * st : v).toFixed(d).replace(/^-(0(\.0+)?)$/, "$1") + (o.spec.unit || "");
},
span: o => ({ x: 0, y: 0, w: o.g.w, h: o.g.h }),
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
fed = (film.feeds || []).some(x => x.from === o);
if (!fed && (!s.drives || !Object.keys(s.drives).length)) say("error", `旋钮什么都没带动：写上 "drives": { "图的名字.旋钮": "x" }，或者在 feeds 的算式里用“${o.g.name}”`);
if (s.pick && (!Array.isArray(s.pick) || s.pick.length < 2)) say("error", 'pick 要写两个以上的选项，像 ["原来以为", "其实是"]');
if (!s.pick && !(o.g.b > o.g.a || o.g.b < o.g.a)) say("error", "from 和 to 要写成两个不一样的数");
if (s.pick && s.pick.length > 4) say("warn", "选项超过四个，挤不下也记不住");
},
});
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
if (o.spec.unit === "%" && Math.max(Math.abs(g.a), Math.abs(g.b)) > 1 && /%/.test(a.src)) v *= 100;
if (typeof v !== "number") return note("error", `旋钮 ${g.name} 要一个数，写的是“${v}”`);
const [lo, hi] = g.pills ? [0, g.pills.length - 1] : [Math.min(g.a, g.b), Math.max(g.a, g.b)];
if (v < lo - 1e-9 || v > hi + 1e-9) note("warn", `旋钮 ${g.name} 只能从 ${lo} 拧到 ${hi}，写的是 ${v}`);
v = clamp(v, lo, hi);
const dur = a.dur || clamp(a.room, 0.7, 2.4);
o.tr.v.put(a.t, dur, v, ease.io);
for (const d of o.drives || []) d.o.tr[d.prop].follow(a.t, dur, t => d.f(o.tr.v.at(t)), d.f(v));
Glow.on(film, o, "", a.t, a.beat);
};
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
late = [];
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
LE.lightFed = function (film, o, a) {
for (const x of film.feeds || []) {
if (x.from !== o || x.to.scene.place !== o.scene.place) continue;
if (x.to.sk && x.to.tr.appear.k[x.to.tr.appear.k.length - 1].to <= 0) continue;
if (x.to.sk && x.to.tr.lit) LE.sketch.light(x.to, a.t + 0.15, a.beat);
else if (x.to.part.glow) LE.glow.set(film, x.to, x.prop, Object.assign({}, a, { t: a.t + 0.15 }));
}
};
LE.twist = (o, v) => [[o, "v", v], ...(o.drives || []).map(d => [d.o, d.prop, d.f(v)])];
const kit = (LE.kit = {});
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
kit.digits = L => {
const near = Math.abs((L[1] || 1) - (L[0] || 0)) * 1e-3;
let d = 0;
while (d < 6 && L.some(v => Math.abs(+v.toFixed(d) - v) > near)) d++;
return d;
};
kit.title = (q, o, x, y, t, a, { s = 34, al = "center" } = {}) => {
const T = o.tr.t ? o.tr.t.at(t) : o.spec.t;
if (!T) return;
const h = LE.hot(o, t, ""),
w = LE.measure(T, s);
if (h.u > 0) q.fill(Pen.rect(al === "left" ? x + w / 2 : x, y + 3, w + 24, s * 1.36, 10), { c: q.col(h.c, "soft"), a: h.u });
q.text(T, x, y, { s, al, wt: 800, p: clamp(a * 2 - 0.4), halo: 6 });
};
kit.swash = (q, x, y, w, h, hot, r = 10) => hot.u > 0 && q.fill(Pen.rect(x, y, w, h, r), { c: q.col(hot.c, "soft"), a: hot.u });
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
kit.axisOk = (v, say, which) => {
if (!Array.isArray(v) || !v[0] || typeof v[0] !== "string") return say("error", `${which} 没写它量的是什么：写成 ["名字", 从, 到, "单位"]`), false;
if (!(+v[2] > +v[1])) return say("error", `${which} 的范围不对：写成 ["${v[0]}", 从, 到]，到要比从大`), false;
return true;
};
LE.pretty = kit.num;
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, rng, Pen, part, kit } = LE;
const V = (o, n, t) => o.tr[n].at(t);
const seg = (a, x, y) => clamp((a - x) / (y - x));
const sum = L => L.reduce((a, b) => a + b, 0);
const isNum = v => typeof v === "number" && isFinite(v);
const HUE = ["ink", "flow", "mute", "ok", "bad"];
const hueOf = (s, name, i) => (s.colors || {})[name] || HUE[i % HUE.length];
const once = (o, k, f) => ((o.memo = o.memo || {})[k] = o.memo[k] || f());
const lg = z => {
if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - lg(1 - z);
const c = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
let x = 0.9999999999998099;
z -= 1;
c.forEach((v, i) => (x += v / (z + i + 1)));
const t = z + 7.5;
return 0.9189385332046727 + (z + 0.5) * Math.log(t) - t + Math.log(x);
};
const gamP = (a, x) => {
if (x <= 0) return 0;
const k = Math.exp(a * Math.log(x) - x - lg(a));
if (x < a + 1) {
let s = 1 / a,
d = s;
for (let n = 1; n < 400 && Math.abs(d) > s * 1e-13; n++) s += d *= x / (a + n);
return s * k;
}
let b = x + 1 - a,
c = 1e300,
d = 1 / b,
h = d;
for (let i = 1; i < 400; i++) {
const n = -i * (i - a);
b += 2;
d = 1 / (n * d + b || 1e-300);
c = b + n / c || 1e-300;
h *= d * c;
if (Math.abs(d * c - 1) < 1e-13) break;
}
return 1 - k * h;
};
const betI = (a, b, x) => {
if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
if (x > (a + 1) / (a + b + 2)) return 1 - betI(b, a, 1 - x);
let c = 1,
d = 1 / (1 - ((a + b) * x) / (a + 1) || 1e-300),
h = d;
for (let m = 1; m < 400; m++) {
const up = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)),
dn = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
d = 1 / (1 + up * d || 1e-300);
c = 1 + up / c || 1e-300;
h *= d * c;
d = 1 / (1 + dn * d || 1e-300);
c = 1 + dn / c || 1e-300;
h *= d * c;
if (Math.abs(d * c - 1) < 1e-13) break;
}
return (Math.exp(a * Math.log(x) + b * Math.log(1 - x) + lg(a + b) - lg(a) - lg(b)) / a) * h;
};
const phi = z => 0.5 + (z < 0 ? -0.5 : 0.5) * gamP(0.5, (z * z) / 2);
const bell = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * 2.5066282746310002);
const binom = (k, n, p) => {
const f = m => (k < 0 || k > m ? 0 : Math.exp(lg(m + 1) - lg(k + 1) - lg(m - k + 1) + k * Math.log(p) + (m - k) * Math.log(1 - p)));
const m = Math.floor(n);
return n === m ? f(m) : lerp(f(m), f(m + 1), n - m);
};
const adds = f => (x, ...a) => {
let s = 0;
for (let k = 0; k <= Math.floor(x + 1e-9); k++) s += f(k, ...a);
return Math.min(1, s);
};
const poi = (k, m) => (k < 0 ? 0 : Math.exp(k * Math.log(m) - m - lg(k + 1)));
const E = 1e-6,
I = -1e9;
const KIN = {
normal: { how: "normal(均值, 标准差)", p: ["mean", "sd"], lo: [I, E], f: bell, F: (x, m, s) => phi((x - m) / s), m: m => m, v: (m, s) => s * s },
t: {
how: "t(自由度)", p: ["df"], lo: [0.2],
f: (x, n) => (Math.exp(lg((n + 1) / 2) - lg(n / 2)) / Math.sqrt(n * Math.PI)) * Math.pow(1 + (x * x) / n, -(n + 1) / 2),
F: (x, n) => (x < 0 ? 0.5 : 1 - 0.5) + (x < 0 ? -0.5 : 0.5) * (1 - betI(n / 2, 0.5, n / (n + x * x))),
m: n => (n > 1 ? 0 : NaN), v: n => (n > 2 ? n / (n - 2) : NaN),
},
chi2: {
how: "chi2(自由度)", p: ["df"], lo: [0.2], also: ["k"],
f: (x, k) => (x <= 0 ? 0 : Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.LN2 - lg(k / 2))),
F: (x, k) => gamP(k / 2, x / 2), m: k => k, v: k => 2 * k,
},
f: {
how: "f(组间自由度, 组内自由度)", p: ["df1", "df2"], lo: [0.2, 0.2], also: ["d1", "d2"],
f: (x, a, b) => (x <= 0 ? 0 : Math.exp((a / 2) * Math.log(a / b) + (a / 2 - 1) * Math.log(x) - ((a + b) / 2) * Math.log(1 + (a * x) / b) + lg((a + b) / 2) - lg(a / 2) - lg(b / 2))),
F: (x, a, b) => (x <= 0 ? 0 : betI(a / 2, b / 2, (a * x) / (a * x + b))),
m: (a, b) => (b > 2 ? b / (b - 2) : NaN), v: (a, b) => (b > 4 ? (2 * b * b * (a + b - 2)) / (a * (b - 2) ** 2 * (b - 4)) : NaN),
},
exp: { how: "exp(率)，平均是 1 除以率", p: ["rate"], lo: [E], also: ["lam"], cut: () => [0], f: (x, r) => (x < 0 ? 0 : r * Math.exp(-r * x)), F: (x, r) => (x < 0 ? 0 : 1 - Math.exp(-r * x)), m: r => 1 / r, v: r => 1 / r / r },
poisson: { how: "poisson(平均次数)", p: ["mean"], lo: [E], also: ["lam"], disc: true, f: poi, F: adds(poi), m: m => m, v: m => m },
binom: { how: "binom(次数, 每次的概率)", p: ["n", "p"], lo: [0, E], disc: true, f: binom, F: adds(binom), m: (n, p) => n * p, v: (n, p) => n * p * (1 - p) },
uniform: { how: "uniform(从, 到)", p: ["a", "b"], lo: [I, I], cut: (a, b) => [a, b], f: (x, a, b) => (x < a || x > b ? 0 : 1 / Math.max(E, b - a)), F: (x, a, b) => clamp((x - a) / Math.max(E, b - a)), m: (a, b) => (a + b) / 2, v: (a, b) => (b - a) ** 2 / 12 },
lognormal: { how: "lognormal(mu, sigma)，中位数是 e 的 mu 次方", p: ["mu", "sigma"], lo: [I, E], f: (x, m, s) => (x <= 0 ? 0 : bell(Math.log(x), m, s) / x), F: (x, m, s) => (x <= 0 ? 0 : phi((Math.log(x) - m) / s)), m: (m, s) => Math.exp(m + (s * s) / 2), v: (m, s) => (Math.exp(s * s) - 1) * Math.exp(2 * m + s * s) },
beta: { how: "beta(a, b)", p: ["a", "b"], lo: [0.05, 0.05], f: (x, a, b) => (x <= 0 || x >= 1 ? 0 : Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) + lg(a + b) - lg(a) - lg(b))), F: (x, a, b) => betI(a, b, x), m: (a, b) => a / (a + b), v: (a, b) => (a * b) / ((a + b) ** 2 * (a + b + 1)) },
};
const ZH = { mean: "平均", sd: "标准差", df: "自由度", df1: "组间自由度", df2: "组内自由度", rate: "率", mu: "μ =", sigma: "σ =" };
const read = (src, name) => {
const out = { name, items: [], props: {}, alias: {}, bad: null },
bits = [];
let deep = 0,
cur = "";
for (const c of String(src).replace(/\s+/g, "")) {
if (c === "+" && !deep) {
bits.push(cur);
cur = "";
continue;
}
deep += c === "(" ? 1 : c === ")" ? -1 : 0;
cur += c;
}
bits.push(cur);
const many = bits.length > 1;
bits.forEach((b, i) => {
const m = b.match(/^(?:([\d.]+)\*)?([a-z]\w*)\((.*)\)$/i),
K = m && KIN[m[2].toLowerCase()];
if (!K) return (out.bad = `“${b}”看不懂。能写的有：${Object.values(KIN).map(k => k.how.split("，")[0]).join("、")}；两种混在一起写 "0.6*normal(160,5) + 0.4*normal(175,5)"`);
let a = [];
try {
a = m[3].split(",").map(x => LE.parseExpr(x)({}));
} catch (e) {}
if (a.length !== K.p.length || !a.every(isNum)) return (out.bad = `${b} 括号里的数不对，要写成 ${K.how}`);
if (a.some((v, j) => v < K.lo[j]) || (K.how[0] === "u" && a[1] <= a[0]) || (K === KIN.binom && a[1] >= 1)) return (out.bad = `${b} 里的数不合理：${K.how}，标准差、自由度、率要大于 0，概率在 0 和 1 之间`);
const tail = many ? i + 1 : "",
it = { K, id: K.p.map(n => `${name}.${n}${tail}`), w: `${name}.w${tail}` };
it.id.forEach((id, j) => {
out.props[id] = a[j];
if (K.also) out.alias[`${name}.${K.also[j]}${tail}`] = id;
});
if (m[1] || many) out.props[it.w] = m[1] ? +m[1] : 1;
out.items.push(it);
});
const w = out.items.map(it => out.props[it.w]);
if (!out.bad && many && Math.abs(sum(w) - 1) > 0.011) out.bad = `几份加起来是 ${kit.num(sum(w))}，要正好是 1，像 "0.6*… + 0.4*…"`;
if (!out.bad && out.items.some(x => !x.K.disc !== !out.items[0].K.disc)) out.bad = "一格一格的（binom、poisson）和连续的不能混在一条里";
if (out.bad) Object.assign(out, { items: [{ K: KIN.normal, id: [0, 0], fix: [0, 1] }], props: {}, alias: {} });
return out;
};
const bind = (c, val) => {
const L = c.items.map(it => ({ K: it.K, w: it.w in c.props ? Math.max(0, val(it.w)) : 1, a: it.fix || it.id.map((id, j) => Math.max(it.K.lo[j], val(id))) }));
for (const x of L) if (x.K === KIN.binom) x.a[1] = Math.min(1 - E, x.a[1]);
if (L.length > 1) {
const W = sum(L.map(x => x.w)) || 1;
L.forEach(x => (x.w /= W));
}
const all = sum(L.map(x => x.w)) || 1,
mean = sum(L.map(x => x.w * x.K.m(...x.a))) / all,
disc = !!L[0].K.disc;
return {
disc, all, mean,
sd: Math.sqrt(sum(L.map(x => x.w * (x.K.v(...x.a) + x.K.m(...x.a) ** 2))) / all - mean * mean),
cut: L.flatMap(x => (x.K.cut ? x.K.cut(...x.a) : [])),
f: x => sum(L.map(l => l.w * l.K.f(disc ? Math.round(x) : x, ...l.a))),
F: x => sum(L.map(l => l.w * l.K.F(x, ...l.a))),
};
};
const quant = (F, p, lo, hi) => {
for (let i = 0; i < 60; i++) {
const m = (lo + hi) / 2;
F(m) < p ? (lo = m) : (hi = m);
}
return (lo + hi) / 2;
};
const drawer = c => {
let w = 1;
const m = isNum(c.mean) ? c.mean : 0;
while (w < 1e7 && (c.F(m + w) < c.all * 0.99999 || c.F(m - w) > c.all * 1e-5)) w *= 1.6;
const xs = [],
Fs = [];
if (c.disc) for (let k = 0, s = 0; k <= m + w; k++) (xs.push(k), Fs.push((s += c.f(k)) / c.all));
else {
const a = quant(c.F, c.all * 1e-5, m - w, m + w),
b = quant(c.F, c.all * 0.99999, m - w, m + w);
for (let i = 0; i <= 900; i++) (xs.push(lerp(a, b, i / 900)), Fs.push(c.F(xs[i]) / c.all));
}
return u => {
const i = Math.min(xs.length - 1, LE.upper(Fs, u));
return c.disc || !i ? xs[i] : lerp(xs[i - 1], xs[i], clamp((u - Fs[i - 1]) / (Fs[i] - Fs[i - 1] || 1)));
};
};
LE.stats = { lg, gamP, betI, phi, KIN, read, bind, quant, drawer, fTail: (F, a, b) => 1 - KIN.f.F(F, a, b) };
const states = (o, film) => {
const T = new Set([-1]);
for (const n in o.tr) for (const s of o.tr[n].k) if (s.b > 0) T.add(s.b);
const out = [...T].map(t => p => V(o, p, t));
for (const k of film.order) {
const ds = (k.drives || []).filter(d => d.o === o);
if (ds.length)
for (const v of k.g.pills ? k.g.pills.map((_, i) => i) : [0, 0.25, 0.5, 0.75, 1].map(u => lerp(k.g.a, k.g.b, u)))
out.push(p => ((ds.find(d => d.prop === p) || {}).f || (() => V(o, p, -1)))(v));
}
return out;
};
const alive = (o, film, n) => o.tr[n].k.length > 1 || film.order.some(k => (k.drives || []).some(d => d.o === o && d.prop === n));
const glide = (o, t, lay) => {
const keys = new Map(),
at = t => {
const k = Object.keys(o.tr).map(n => V(o, n, t)).join();
if (!keys.has(k)) keys.set(k, lay(n => V(o, n, t)));
return keys.get(k);
},
now = at(t),
L = [0, 1, 2, 3, 4, 5].map(i => at(t - i * 0.05));
const mean = f => sum(L.map(f)) / 6;
if (keys.size > 1)
now.tags = now.tags.map((g, i) => Object.assign({}, g, { x: g.home + mean(l => l.tags[i].x - l.tags[i].home), y: mean(l => l.tags[i].y), px: mean(l => l.tags[i].ax), py: mean(l => l.tags[i].ay) }));
return now;
};
const strange = (o, say, ok) => {
const L = ok.split(" ").concat("is t at at2 size z w h free colors tint".split(" "));
for (const k in o.spec) if (k[0] !== "_" && !L.includes(k) && !o.tr[k]) say("error", `没有 ${k} 这个字段。能写的有：${ok}`);
};
const names = (say, ...lists) => {
const L = lists.flat();
for (const n of L) if (/[\s.,，、+]/.test(n)) say("error", `名字“${n}”里不能有空格、点和逗号，不然动作里点不到它`);
L.forEach((n, i) => L.indexOf(n) < i && say("error", `“${n}”用了两次，换一个名字`));
};
const span = (x, d = ["", 0, 10]) => (Array.isArray(x) && +x[2] > +x[1] ? [x[0], +x[1], +x[2], x[3]] : d);
const head = s => (s.t ? 52 : 6);
const slab = (l, r, y, y0) => [[l, y0], [l, y], [l, y], [r, y], [r, y], [r, y0]];
const wave = (p, u) => ease.out(clamp(p * 1.6 - 0.6 * u));
const halo = (q, pts, h, p = 1, dash) => h.u > 0 && q.line(pts, { c: h.c, w: 20, p, rough: 0, a: 0.36 * h.u, dash });
const ASK = { mean: "mean", 平均: "mean", 均值: "mean", median: "median", 中位数: "median", mode: "mode", 众数: "mode" };
const N = 150;
const histo = (data, bins, x0, x1) => {
const one = b => {
const w = (x1 - x0) / b,
h = new Array(b).fill(0);
for (const v of data) if (v >= x0 && v <= x1) h[Math.min(b - 1, Math.floor((v - x0) / w))] += 1 / (data.length * w);
return { w, h, at: x => (x < x0 || x > x1 ? 0 : h[Math.min(b - 1, Math.floor((x - x0) / w))]) };
};
const b = Math.max(1, Math.floor(bins)),
u = Math.max(0, bins - b),
A = one(b),
Z = u > 0.001 ? one(b + 1) : A,
cuts = [...new Set([...A.h.keys(), b].map(i => x0 + i * A.w).concat(u > 0.001 ? [...Z.h.keys()].map(i => x0 + i * Z.w) : []))].sort((p, q) => p - q);
const f = x => lerp(A.at(x), Z.at(x), u);
return { cuts, f, w: (x1 - x0) / bins, u, F: x => sum(cuts.slice(1).map((c, i) => f((c + cuts[i]) / 2) * Math.max(0, Math.min(c, x) - cuts[i]))) };
};
part("dist", {
glow: true,
inline: { w: 700, h: 500 },
z: 1,
grow: 1.6,
pace: { sides: 1.4 },
make(s) {
const w = s.w || 1160,
h = s.h || 640,
ent = v => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : []),
C = ent(s.curves).map(([n, src], i) => Object.assign(read(src, n), { hue: hueOf(s, n, i) })),
x = span(s.x).slice(),
pad = C.some(c => c.items[0].K.disc) ? 0.6 : 0,
props = {},
alias = {};
const bars = ent(s.bars).map(([n, v], i) => {
let data = Array.isArray(v) ? v.filter(isNum) : [];
if (v && v.from) {
const c = read(v.from, n),
r = rng("样本" + n + (v.seed || "")),
f = drawer(bind(c, p => c.props[p]));
data = Array.from({ length: Math.round(clamp(v.n || 100, 1, 3000)) }, () => f(r()));
if (c.bad) data.bad = c.bad;
}
return { name: n, data, hue: hueOf(s, n, i + C.length) };
});
const sh = s.shade && typeof s.shade === "object" ? s.shade : {},
S = (["of", "from", "to", "beyond"].some(k => k in sh) ? [["shade", sh]] : ent(sh)).map(([id, v]) => Object.assign({ id, t: id === "shade" ? "" : id }, v));
for (const c of [...C, ...bars]) props[c.name + ".on"] = 1;
for (const c of C) (Object.assign(props, c.props), Object.assign(alias, c.alias));
if (bars.length) props.bins = s.bins || 12;
const M = ent(s.marks).map(([name, v]) => {
if (isNum(v)) props[name] = v;
props[name + ".on"] = 1;
const m = String(v).match(/^(\S+?)(?:\s+(.+))?$/) || [];
return { name, v, ask: ASK[m[1]] || (/^p\d+(\.\d+)?$/.test(m[1]) ? m[1] : null), of: m[2] || (C[0] || bars[0] || {}).name };
});
for (const q of S) {
props[q.id + ".on"] = 1;
for (const k of ["from", "to", "beyond"]) {
if (isNum(q[k])) props[`${q.id}.${k}`] = q[k];
else if (typeof q[k] === "string") alias[`${q.id}.${k}`] = q[k];
}
if (q.beyond != null) props[q.id + ".sides"] = q.sides || 2;
q.of = q.of || (C[0] || bars[0] || {}).name;
}
x[1] -= pad;
x[2] += pad;
const B = { x0: -w / 2 + (bars.length ? 92 : 34), x1: w / 2 - 36, y0: h / 2 - 90, y1: -h / 2 + head(s) + 62 };
return { w, h, x, C, bars, S, M, B, fs: 24, props, alias };
},
forms(o, val) {
const g = o.g,
[, x0, x1] = g.x;
return [...g.C.map(c => Object.assign(bind(c, val), { c })), ...g.bars.map(c => Object.assign(histo(c.data, Math.max(1, val("bins")), x0, x1), { c, data: c.data, all: 1 }))].map(d => {
const ys = Array.from({ length: N + 1 }, (_, i) => d.f(lerp(x0, x1, i / N)));
return Object.assign(d, { ys, solid: !!(d.disc || d.data), on: val(d.c.name + ".on"), peak: Math.max(...ys.slice(1, -1)) });
});
},
prepare(o, film) {
return once(o, "sim", () => {
const S = states(o, film).map(v => this.forms(o, v));
return { M: Math.max(1e-9, ...S.map(L => Math.max(0, ...L.map(d => d.peak)))), S, live: new Set(Object.keys(o.g.props).filter(n => n.includes(".") && alive(o, film, n))) };
});
},
ask(o, d, what) {
const [, a, b] = o.g.x,
w = b - a;
if (!d) return NaN;
if (what === "mode") return lerp(a, b, d.ys.indexOf(Math.max(...d.ys)) / N);
const p = what === "median" ? 0.5 : what === "mean" ? 0 : parseFloat(what.slice(1)) / 100;
if (d.data) {
const L = d.data.slice().sort((x, y) => x - y),
i = p * (L.length - 1);
return !p ? sum(L) / L.length : lerp(L[Math.floor(i)], L[Math.ceil(i)], i % 1);
}
return !p ? d.mean : d.disc ? Math.ceil(quant(d.F, p * d.all, a - 3 * w, b + 3 * w) - 1e-6) : quant(d.F, p * d.all, a - 3 * w, b + 3 * w);
},
pieces(o, D, q, val) {
const d = D.find(x => x.c.name === q.of);
if (!d) return null;
const g = o.g,
[, x0, x1] = g.x,
half = d.disc ? 0.5 : 0,
num = k => (q[k] == null ? null : typeof q[k] === "string" ? (g.props[q[k]] == null ? this.at(o, D, g.M.find(m => m.name === q[k]), val) : val(q[k])) : val(`${q.id}.${k}`)),
u = val(q.id + ".on"),
[from, to, bey] = [num("from"), num("to"), num("beyond")],
F = x => (d.disc ? sum(Array.from({ length: Math.max(0, Math.min(2000, Math.ceil(x + 0.5))) }, (_, k) => d.f(k) * clamp(x - k + 0.5))) : d.F(x)),
L = [],
put = (a, b, far) => far !== 0 && b > a && L.push([a, b]);
const right = (c, u) => put(c, u >= 0.999 ? 1e6 : lerp(c, Math.max(c, x1), u), u),
left = (c, u) => put(u >= 0.999 ? -1e6 : lerp(c, Math.min(c, x0), u), c, u);
let edges;
if (bey != null) {
const m = this.ask(o, d, d.data || isNum(d.mean) ? "mean" : "median"),
r = Math.abs(bey - m);
right(m + r - half, u);
left(m - r + half, u * clamp(val(q.id + ".sides") - 1));
edges = [m + r - half, m - r + half];
} else if (from != null && to != null) put((edges = [from - half, to + half])[0], lerp(edges[0], edges[1], u), u);
else if (to != null) left((edges = [to + half])[0], u);
else right((edges = [(from == null ? x0 : from) - half])[0], u);
return { d, L, edges, side: bey != null || to == null ? 1 : from == null ? -1 : 0, area: sum(L.map(([a, b]) => (d.disc ? F(Math.min(b, d.mean + 60 * (d.sd || 1) + 60)) - F(a) : F(Math.min(b, 1e6)) - F(a)))) };
},
at(o, D, m, val) {
return !m ? NaN : isNum(m.v) ? val(m.name) : m.ask ? this.ask(o, D.find(d => d.c.name === m.of), m.ask) : NaN;
},
lay(o, val) {
const g = o.g,
{ B } = g,
[, x0, x1] = g.x,
D = this.forms(o, val),
now = Math.max(1e-9, ...D.filter(d => d.on > 0.02).map(d => d.peak)),
top = Math.min(Math.max(now, (o.sim || o.memo || {}).M || now), now / 0.42),
X = v => lerp(B.x0, B.x1, (v - x0) / (x1 - x0)),
Y = v => B.y0 - (clamp(v / top, 0, 1.12)) * (B.y0 - B.y1 - 58),
boxes = [],
tags = [];
const M = g.M.map(m => ({ m, v: this.at(o, D, m, val), on: val(m.name + ".on") })).map(q => Object.assign(q, { t: `${q.m.name} ${kit.num(q.v)}`, x: X(clamp(isNum(q.v) ? q.v : x0, x0, x1)) })),
shown = D.filter(d => d.on > 0.5).map(d => ({ solid: d.solid, ys: d.ys.map(Y) })),
col = v => Math.round(clamp((v - B.x0) / (B.x1 - B.x0)) * N);
if (!g.bars.length) boxes.push({ x: B.x0 + 70, y: B.y1 - 44, w: 160, h: 34 });
const put = (id, t, at, xs, fs, on, { more = "", inside = 400, lift = 12, hue } = {}) => {
const w = LE.measure(t, fs) + 14,
h = fs * 1.3 + (more ? 32 : 0);
let best = null;
for (const [ax, ay, bias] of at)
for (const x0 of xs(w, ax)) {
const x = clamp(x0, -g.w / 2 + w / 2 + 6, g.w / 2 - w / 2 - 6),
[i, j] = [col(x - w / 2), col(x + w / 2)],
side = Math.hypot((x - ax) * 0.8, 0) + (bias || 0);
if (best && side >= best.c) continue;
const span = shown.map(c => {
const L = c.ys.slice(i, j + 1);
return [Math.min(...L), c.solid ? 1e9 : Math.max(...L)];
}),
line = M.some(m => m.on > 0.5 && m.m.name !== id && Math.abs(m.x - x) < w / 2 + 4) ? 90 : 0,
y0 = ay - h / 2 - lift;
for (let y = y0; y > -g.h / 2 + head(o.spec) + h / 2; y -= 13) {
let c = Math.hypot((x - ax) * 0.8, y0 - y) + line + (bias || 0) + (x - w / 2 < B.x0 + 4 ? 70 : 0);
if (best && c >= best.c) break;
for (const [a, b] of span) c += a < y + h / 2 + 6 && b > y - h / 2 - 6 ? 900 : a < y ? inside : 0;
for (const b of boxes) {
if (Math.abs(x - b.x) < (w + b.w) / 2 + 4 && Math.abs(y - b.y) < (h + b.h) / 2 - 1) c += 2000;
for (const u of [0.25, 0.5, 0.75]) if (Math.abs(lerp(x, ax, u) - b.x) < b.w / 2 && Math.abs(lerp(y + h / 2, ay, u) - b.y) < b.h / 2) c += 200;
}
if (!best || c < best.c) best = { x, y, c, ax, ay };
}
}
best = best || { ax: at[0][0], ay: at[0][1], x: at[0][0], y: at[0][1] - h };
const tag = { id, t, w, h, fs, on, more, hue, home: at[0][0], ...best };
if (on > 0.3) boxes.push(tag);
tags.push(tag);
};
const big = g.w < 900 ? 28 : 32;
const fan = (c, k) => Array.from({ length: 2 * k + 1 }, (_, i) => c + (i - k) * 30);
M.forEach(q => ((q.c = q.x), (q.w = LE.measure(q.t, 28) + 18)));
const near = M.filter(q => q.on > 0.3 && isNum(q.v)).sort((p, q) => p.x - q.x);
for (let n = 0; n < 12; n++)
for (let i = 1; i < near.length; i++) {
const [p, q] = [near[i - 1], near[i]],
lap = (p.w + q.w) / 2 - (q.c - p.c);
if (lap > 0) ((p.c -= lap / 2), (q.c += lap / 2));
p.c = Math.max(p.c, B.x0 + p.w / 2 + 8);
q.c = Math.min(q.c, g.w / 2 - q.w / 2 - 8);
}
for (const q of M) put(q.m.name, q.t, [[q.x, Math.min(B.y0, ...shown.map(c => c.ys[col(q.x)]))]], () => [q.c], 28, isNum(q.v) ? q.on : 0, { lift: Math.abs(q.c - q.x) > 20 ? 34 : 14 });
const P = g.S.map(q => this.pieces(o, D, q, val));
g.S.forEach((q, i) => {
const p = P[i];
if (!p) return;
const e = X(clamp(p.edges[0], x0, x1)),
far = p.side ? clamp(e + p.side * 60, B.x0, B.x1) : (e + X(clamp(p.edges[1], x0, x1))) / 2,
both = q.beyond != null && val(q.id + ".sides") > 1.5;
put(q.id, `${q.t || (both ? "两边一共占" : "这一块占")} ${kit.pct(p.area)}`, [[far, Y(p.d.f(lerp(x0, x1, (far - B.x0) / (B.x1 - B.x0))))]], w => fan(p.side ? e + p.side * (w / 2 + 12) : far, 12), big, val(q.id + ".on"), { inside: 45 });
});
const live = (o.sim || {}).live;
D.forEach((d, k) => {
const rest = D.filter((e, j) => j !== k && e.on > 0.5),
gap = d.ys.map((v, i) => (i < 3 || i > N - 3 ? -1 : v - Math.max(0, ...rest.map(e => e.ys[i])) * (1 + 1e-7 * (k % 2 ? -i : i)))),
most = Math.max(...gap),
px = i => lerp(B.x0, B.x1, i / N),
low = L => Math.max(...L) < top * 0.03,
cover = low(gap) && rest.some(e => !low(e.ys.map((v, i) => v - d.ys[i]))),
twin = low(gap) && !cover,
i1 = d.ys.indexOf(Math.max(...d.ys)),
i0 = twin ? (k % 2 ? N - d.ys.slice().reverse().findIndex(v => v > d.ys[i1] * 0.6) : d.ys.findIndex(v => v > d.ys[i1] * 0.6)) : cover ? i1 : gap.indexOf(most),
at = twin || cover ? [[px(i0), Y(d.ys[i0] * (cover ? 0.4 : 1)), 0]] : [[px(i0), Y(d.ys[i0]), 0]].concat(gap.map((v, i) => (i % 5 || v < most * 0.15 ? null : [px(i), Y(d.ys[i]), 90 * (1 - v / most) + 6])).filter(Boolean)),
read = live && d.c.items ? d.c.items.flatMap((it, j) => it.id.map((id, m) => (live.has(id) ? `${ZH[it.K.p[m]] || it.K.p[m] + " ="} ${kit.num(val(id), /df|^n$/.test(it.K.p[m]) ? 0 : 2)}` : null))).filter(Boolean).join(" · ") : "";
put(d.c.name, d.c.name, at, (w, x) => fan(x, 5), big, d.on, { more: read, hue: d.c.hue, inside: cover ? 0 : 400 });
});
return { D, P, X, Y, top, tags, M };
},
hears(s) {
const g = this.make(s);
return [...g.C, ...g.bars, ...g.M].map(c => [c.name, c.name]).concat(g.S.flatMap(q => (q.t ? [[q.t, q.id]] : [["尾巴", q.id], ["这一块", q.id], ["面积", q.id]])));
},
spots: o => Object.keys(o.g.props).filter(k => k.endsWith(".on")).map(k => k.slice(0, -3)),
lights: (o, p) => (p === "bins" ? o.g.bars[0].name : undefined),
box(o, key, t) {
const g = o.g;
if (!((key + ".on") in g.props)) return null;
const L = this.lay(o, n => V(o, n, t)),
k = L.tags.find(x => x.id === key),
{ B } = g,
own = (a, b, y) => LE.union([{ x: (a + b) / 2, y: (B.y0 + y) / 2, w: Math.max(30, b - a), h: B.y0 - y }].concat(k ? { x: k.x, y: k.y, w: k.w, h: k.h } : []));
const d = L.D.find(x => x.c.name === key);
if (d) {
const on = d.ys.map((v, i) => (v > d.peak * 0.03 ? i : -1)).filter(i => i >= 0);
return own(lerp(B.x0, B.x1, (on[0] || 0) / N), lerp(B.x0, B.x1, (on[on.length - 1] || N) / N), L.Y(d.peak));
}
const m = L.M.find(x => x.m.name === key);
if (m) return own(m.x - 12, m.x + 12, k.y);
const p = L.P[g.S.findIndex(q => q.id === key)];
if (!p || !p.L.length) return k ? { x: k.x, y: k.y, w: k.w, h: k.h } : { x: 0, y: B.y0, w: 60, h: 40 };
const a = L.X(clamp(p.L[0][0], g.x[1], g.x[2])),
b = L.X(clamp(p.L[0][1], g.x[1], g.x[2]));
return own(a, b, Math.min(...[0, 0.5, 1].map(u => L.Y(p.d.f(lerp(clamp(p.L[0][0], g.x[1], g.x[2]), clamp(p.L[0][1], g.x[1], g.x[2]), u))))));
},
run(L, d, a, b) {
const xs = [a, b];
for (let i = 0; i <= N; i++) {
const x = lerp(L.x0, L.x1, i / N);
if (x > a && x < b) xs.push(x);
}
for (const c of d.cut || []) for (const e of [-1e-7, 1e-7]) if (c + e > a && c + e < b) xs.push(c + e * (L.x1 - L.x0));
return xs.sort((p, q) => p - q).map(x => [L.X(x), L.Y(d.f(x))]);
},
draw(q, o, t, a) {
const g = o.g,
{ B } = g,
[, x0, x1] = g.x,
L = Object.assign(glide(o, t, v => this.lay(o, v)), { x0, x1 }),
{ X, Y } = L,
u = X(x0 + 1) - X(x0),
lit = seg(a, 0.65, 1);
kit.axes(q, B, g.x, null, a, { ticks: 6 });
q.arrow([[B.x0, B.y0 + 4], [B.x0, (B.y0 + B.y1) / 2], [B.x0, B.y1 - 24]], { p: ease.io(seg(a, 0, 0.7)), w: 4.5, rough: 0.6, hs: 17 });
q.text(typeof o.spec.y === "string" ? o.spec.y : g.bars.length ? "密度" : "越高越常见", B.x0 - 6, B.y1 - 44, { s: 26, wt: 600, al: "left", c: "mute", p: seg(a, 0.4, 0.8) });
if (g.bars.length)
for (const v of kit.ticks(0, L.top, 4)) {
q.line([[B.x0 - 9, Y(v)], [B.x0, Y(v)]], { w: 3, a: seg(a, 0, 0.7), rough: 0 });
q.text(String(+v.toPrecision(3)), B.x0 - 16, Y(v), { s: 24, wt: 600, c: "mute", al: "right", a: seg(a, 0.4, 0.9) });
}
const cols = d => {
if (!d.disc) return d.cuts.slice(1).map((r, i) => [d.cuts[i], r, d.f((r + d.cuts[i]) / 2)]);
const hw = Math.max(0.42, 1.5 / u),
out = [];
for (let k = Math.ceil(x0); k <= x1; k++) if (d.f(k) > L.top * 2e-4) out.push([k - hw, k + hw, d.f(k)]);
return out;
};
const area = pts => [[pts[0][0], B.y0], ...pts, [pts[pts.length - 1][0], B.y0]];
for (const d of L.D) {
d.p = ease.io(seg(a, 0.2, 0.85)) * d.on;
d.hot = LE.hot(o, t, d.c.name);
const c = q.col(d.c.hue, "soft");
d.cols = d.solid ? cols(d).map(([l, r, v], i, all) => slab(X(l), X(r), lerp(B.y0, Y(v), wave(d.p, i / all.length)), B.y0)) : [];
for (const pts of d.cols) q.fill(pts, { c });
if (!d.solid && d.p > 0) q.fill(area(this.run(L, d, x0, lerp(x0, x1, d.p))), { c, a: 0.6 });
}
const on = seg(a, 0.6, 1);
L.P.forEach((p, i) => {
if (!p) return;
const s = g.S[i],
c = s.tint || "key",
h = LE.hot(o, t, s.id),
st = { c, a: ((p.d.disc ? 0.62 : 0.5) + 0.2 * h.u) * on };
for (const [l, r] of p.L) {
const [A, Z] = [Math.max(l, x0), Math.min(r, x1)];
if (Z - A < 1e-9) continue;
if (!p.d.solid) q.fill(area(this.run(L, p.d, A, Z)), st);
else for (const [m, n, v] of cols(p.d)) if (Math.min(n, Z) > Math.max(m, A)) q.fill(slab(X(Math.max(m, A)), X(Math.min(n, Z)), Y(v), B.y0), st);
}
if ([s.from, s.to, s.beyond].some(v => typeof v === "string")) return;
p.edges.forEach((e, j) => {
const f = j && s.beyond != null ? clamp(V(o, s.id + ".sides", t) - 1) : 1;
if (e > x0 && e < x1) q.line([[X(e), B.y0], [X(e), Y(p.d.f(p.d.disc ? e + 0.5 : e)) - 14]], { c, w: 5, a: on * f * V(o, s.id + ".on", t), rough: 0 });
});
});
for (const d of L.D) {
for (const pts of d.cols) {
q.fill(pts, { c: d.hot.c, a: 0.2 * d.hot.u });
if (B.y0 - pts[1][1] > 0.5 && (d.data || u > 7)) q.line(pts, { c: d.c.hue, w: 3 + 2 * d.hot.u, rough: 0 });
}
if (d.solid || d.p <= 0) continue;
const pts = this.run(L, d, x0, x1);
halo(q, pts, d.hot, d.p);
q.line(pts, { c: d.c.hue, w: 6, p: d.p, rough: 0 });
}
for (const m of L.M) {
const k = L.tags.find(x => x.id === m.m.name),
h = LE.hot(o, t, m.m.name),
p = seg(a, 0.7, 1) * m.on;
if (p <= 0 || !isNum(m.v) || m.v < x0 || m.v > x1) continue;
const foot = [k.x + clamp(m.x - k.x, -k.w / 2 + 16, k.w / 2 - 16), k.y + k.h / 2 - 2],
neck = Math.min(B.y0, k.ay - 8),
pts = [[m.x, B.y0], [m.x, Math.abs(foot[0] - m.x) > 3 ? neck : foot[1]]],
st = { p, rough: 0, dash: isNum(m.m.v) ? null : [12, 9] };
q.line(pts, { ...st, w: 4 });
if (Math.abs(foot[0] - m.x) > 3) q.line([pts[1], foot], { c: "mute", w: 2.6, p, rough: 0 });
if (h.u > 0) q.line(pts, { ...st, w: 6, c: h.c, a: h.u });
}
for (const k of L.tags) {
const p = lit * k.on;
if (p <= 0) continue;
const h = LE.hot(o, t, k.id),
s = g.S.find(x => x.id === k.id),
c = s ? s.tint || "key" : k.hue || "ink",
y = k.more ? k.y - 15 : k.y;
const [ax, ay] = k.px == null ? [k.ax, k.ay] : [k.px, k.py];
if (ay - k.y > 52 + k.h / 2 && !g.M.some(m => m.name === k.id)) q.line([[k.x + clamp(ax - k.x, -k.w / 2 + 8, k.w / 2 - 8), k.y + k.h / 2 + 2], [ax, ay - 5]], { c: "mute", w: 2.6, p, rough: 0 });
kit.swash(q, k.x, y + 1, k.w + 6, k.fs * 1.32, h);
q.text(k.t, k.x, y, { s: k.fs, c, p, halo: 7, wt: 800 });
if (k.more) q.text(k.more, k.x, k.y + 19, { s: 26, c: "mute", p, halo: 6 });
}
const D0 = L.D.find(d => d.data);
if (D0) q.text(`每格宽 ${kit.num((x1 - x0) / V(o, "bins", t))} ${g.x[3] || ""}，面积加起来 = ${kit.num(D0.F(1e9))}`, g.w / 2 - 10, B.y1 - 44, { s: 26, al: "right", c: "mute", p: lit * D0.on });
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
},
reads(o, t) {
const L = this.lay(o, n => V(o, n, t));
return Object.fromEntries(L.P.map((p, i) => [o.g.S[i].id === "shade" ? "占比" : o.g.S[i].id, p.area]));
},
tell(o, t) {
const L = this.lay(o, n => V(o, n, t));
return L.tags.filter(k => k.on > 0.5).map(k => k.t + (k.more ? `（${k.more}）` : "")).join("；");
},
check(o, say, film) {
const s = o.spec,
g = o.g,
all = [...g.C, ...g.bars],
has = all.map(c => c.name).join("、");
strange(o, say, "x y curves bars bins shade marks");
names(say, all.map(c => c.name), g.M.map(m => m.name), g.S.map(q => q.id));
const ok = kit.axisOk(s.x, say, "横轴 x");
if (!all.length) return say("error", '没有分布可画：写 "curves": { "男生": "normal(172, 6)" }，或者给原始数据 "bars": { "样本": [数, 数, …] }');
for (const c of g.C) if (c.bad) say("error", `${c.name}：${c.bad}`);
for (const b of g.bars) {
const n = b.data.filter(v => v < s.x[1] || v > s.x[2]).length;
if (b.data.bad) say("error", `${b.name}：${b.data.bad}`);
else if (b.data.length < 5) say("error", `${b.name} 要写原始数据，至少 5 个数：[12, 15, …]；懒得写就让引擎抽 { "from": "normal(170, 6)", "n": 200 }`);
else if (ok && n) say("warn", `${b.name} 有 ${n} 个数落在横轴外面，没画进去，面积就不到 1：把 x 的范围写宽`);
}
if (all.length > 4) say("warn", `${all.length} 条分布叠在一起分不清，最多留四条`);
const M = new Set(g.M.map(m => m.name));
for (const m of g.M) {
if (!isNum(m.v) && !m.ask) say("error", `marks 里的 ${m.name} 写的是“${m.v}”，看不懂。写一个数，或者 "mean ${all[0].name}"、"median …"、"mode …"、"p95 …"`);
else if (!isNum(m.v) && !all.some(c => c.name === m.of)) say("error", `marks 里的 ${m.name} 指着 ${m.of}，图上没有它；有的是：${has}`);
}
for (const q of g.S) {
const who = q.t || "shade";
if (!all.some(c => c.name === q.of)) say("error", `${who} 的 of 写的是 ${q.of}，图上没有它；有的是：${has}`);
if (q.from == null && q.to == null && q.beyond == null) say("error", `${who} 没写从哪涂到哪："from": 数（往右涂到底）、"to": 数（往左涂到底）、两个都写（中间一段）、"beyond": 数（两边都涂）`);
for (const k of ["from", "to", "beyond"]) if (typeof q[k] === "string" && !M.has(q[k])) say("error", `${who} 的 ${k} 写的是“${q[k]}”：要么写一个数，要么写 marks 里的一个名字${M.size ? `（${[...M].join("、")}）` : ""}`);
}
if (all.length > 1 && g.S.length === 1 && !(s.shade || {}).of && "from to beyond".split(" ").some(k => k in (s.shade || {}))) say("warn", `有好几条，shade 没写 of，涂的是 ${g.S[0].of}`);
if (!ok || !o.sim) return;
const out = new Map();
for (const L of o.sim.S)
for (const d of L)
if (!d.data && !d.c.bad) {
const lost = 1 - (d.F(g.x[2]) - d.F(g.x[1])) / d.all;
if (lost > (out.get(d.c.name) || (d.c.items[0].K === KIN.t ? 0.25 : 0.06))) out.set(d.c.name, lost);
}
for (const [n, v] of out) say("warn", `${n} 有时候有 ${kit.pct(v)} 落在横轴外面，看的人以为它就这么大：把 x 的范围写宽`);
for (const m of g.M) if (m.ask && !m.bad && o.sim.S.some(L => !isNum(this.ask(o, L.find(d => d.c.name === m.of), m.ask)))) say("warn", `${m.name}：这条分布算不出平均（自由度太小），那时它不会画出来`);
},
});
const LAYER = ["总体", "这一回", "平均数"];
const cost = n => (n <= 1 ? n : 1 + 0.9 * Math.log(n)),
uncost = c => (c <= 1 ? c : Math.exp((c - 1) / 0.9));
part("sample", {
glow: true,
inline: { w: 780, h: 690 },
z: 1,
grow: 1.6,
pace: { done: 9, n: 2.6 },
make(s) {
const w = s.w || 1200,
h = s.h || 680,
x = span(s.x),
raw = Array.isArray(s.pop) ? s.pop.filter(isNum) : null,
C = read(raw ? "normal(0,1)" : s.pop || "", "总体"),
given = Array.isArray(s.names) && s.names.length === 3 ? s.names : ["总体", "这一回抽到的", "每一回的平均数"],
top = -h / 2 + head(s) + 34,
H = h / 2 - 90 - top,
alias = {};
given.forEach((n, i) => n !== LAYER[i] && (alias[n] = LAYER[i]));
const props = { n: 30, done: 0, "正态.on": 0, "真平均.on": 1 };
LAYER.forEach(k => (props[k + ".on"] = 1));
return { w, h, x, raw, C, given, times: Math.round(clamp(+s.times || 300, 1, 2000)), x0: -w / 2 + (w < 900 ? 226 : 250), x1: w / 2 - 36, base: [top + H * 0.3, top + H * 0.55, h / 2 - 90], top, fs: 24, props, alias };
},
prepare(o, film) {
const g = o.g,
S = once(o, "sim", () => {
const m = Math.ceil(clamp(Math.max(...states(o, film).map(v => v("n"))), 1, 500)),
c = g.raw && g.raw.length ? null : bind(g.C, p => g.C.props[p]),
pick = c ? drawer(c) : u => g.raw[Math.floor(u * g.raw.length)],
r = rng(JSON.stringify([o.spec.pop, o.spec.seed])),
xs = new Float64Array(g.times * m),
pre = new Float64Array(g.times * (m + 1)),
mu = c ? c.mean : sum(g.raw) / g.raw.length,
sd = c ? c.sd : Math.sqrt(sum(g.raw.map(v => (v - mu) ** 2)) / g.raw.length);
for (let i = 0; i < g.times; i++)
for (let j = 0, s = 0; j < m; j++) {
xs[i * m + j] = pick(r());
pre[i * (m + 1) + j + 1] = s += xs[i * m + j];
}
const tk = kit.ticks(0, g.x[2] - g.x[1], 88);
return { m, xs, pre, mu, sd, c, bw: tk[1] - tk[0], jit: Array.from({ length: m }, (_, j) => [(j * 0.618 + 0.2) % 1, r()]), D: new Map() };
});
const K = o.tr.done.k;
for (const s of K.slice(1)) {
const B = film.beats.filter(b => b.t0 <= s.a + 0.2).pop(),
need = Math.abs(cost(s.to) - cost(s.from)) * 2.4,
room = B ? B.t2 - B.think - 0.4 - s.a : 9;
s.short = !s.fn && s.b - s.a === 9 && need > 6 && room < need * 0.35 ? [B.where, need * 0.35 - room] : null;
S.D.set(s, s.fn || s.b - s.a !== 9 ? s.b - s.a : Math.min(9, need, Math.max(room, need * 0.35)));
}
return S;
},
turns(o, t) {
const K = o.tr.done.k;
let v = K[0].to;
for (let i = 1; i < K.length && K[i].a <= t; i++) {
const s = K[i],
e = Math.min(t, i + 1 < K.length ? K[i + 1].a : 1e9),
u = clamp((e - s.a) / ((o.sim && o.sim.D.get(s)) || s.b - s.a));
v = u >= 1 ? s.to : s.fn ? s.fn(e) : uncost(lerp(cost(v), cost(s.to), u));
}
return clamp(v, 0, o.g.times);
},
avg(S, i, n) {
const k = Math.floor(n),
f = m => S.pre[i * (S.m + 1) + m] / m;
return n - k < 1e-6 || k >= S.m ? f(Math.min(k, S.m)) : lerp(f(k), f(k + 1), n - k);
},
heap(o, n, r) {
const S = o.sim,
at = (r, n) => {
const H = new Map();
for (let i = 0; i < r; i++) {
const b = Math.floor((this.avg(S, i, n) - o.g.x[1]) / S.bw + 1e-9);
H.set(b, (H.get(b) || 0) + 1);
}
return H;
},
k = Math.floor(n),
u = n - k,
A = at(r, k);
if (u < 1e-6) return A;
const Z = at(r, k + 1),
out = new Map();
for (const b of new Set([...A.keys(), ...Z.keys()])) out.set(b, lerp(A.get(b) || 0, Z.get(b) || 0, u));
return out;
},
now(o, t) {
const S = o.sim,
d = this.turns(o, t),
r = Math.floor(d + 1e-6),
n = clamp(V(o, "n", t), 1, S.m),
ms = Array.from({ length: r }, (_, i) => this.avg(S, i, n)),
mm = sum(ms) / (r || 1);
return { d, r, f: Math.max(0, d - r), n, ms, se: r > 1 ? Math.sqrt(sum(ms.map(v => (v - mm) ** 2)) / (r - 1)) : NaN };
},
hears: s => {
const g = LE.parts.sample.make(s);
return g.given.map((n, i) => [n, LAYER[i]]).concat([["总体", "总体"], ["这一回", "这一回"], ["平均数", "平均数"], ["标准误", "平均数"], ["真平均", "真平均"], ["真正的平均", "真平均"], ["正态", "正态"], ["钟形", "正态"]]);
},
spots: () => [...LAYER, "真平均", "正态"],
lights: (o, p) => (p === "done" ? null : p === "n" ? "平均数" : undefined),
box(o, key, t) {
const { x0, x1, base, top, w } = o.g,
i = LAYER.indexOf(key === "正态" ? "平均数" : key),
X = v => lerp(x0, x1, (v - o.g.x[1]) / (o.g.x[2] - o.g.x[1]));
if (key === "真平均") return { x: o.sim ? X(o.sim.mu) : 0, y: (top + base[2]) / 2, w: 40, h: base[2] - top };
if (i < 0) return null;
const a = i ? base[i - 1] + 12 : top - 24;
return { x: 0, y: (a + base[i]) / 2, w: w - 20, h: base[i] - a };
},
draw(q, o, t, a) {
const g = o.g,
S = o.sim,
{ x0, x1, base, top } = g,
[, lo, hi] = g.x,
X = v => lerp(x0, x1, clamp((v - lo) / (hi - lo), -0.012, 1.012)),
N0 = this.now(o, t),
{ d, r, n } = N0,
on = k => V(o, k + ".on", t),
W = x0 + g.w / 2,
fast = clamp(((d - this.turns(o, t - 0.1)) / 0.1 - 2.5) / 3),
p1 = ease.io(seg(a, 0.15, 0.7));
LAYER.forEach((k, i) => {
const h = LE.hot(o, t, k),
b = this.box(o, k, t);
if (h.u > 0) q.fill(Pen.rect((x0 + x1) / 2, b.y + 4, x1 - x0 + 40, b.h - 4, 14), { c: q.col(h.c, "soft"), a: h.u * 0.42 });
if (i < 2) q.line([[-g.w / 2, base[i]], [0, base[i]], [x1 + 16, base[i]]], { c: "mute", w: 3, p: p1, rough: 0.5 });
});
kit.axes(q, { x0, x1, y0: base[2], y1: top }, g.x, null, a, { ticks: 7 });
const tall = base[0] - top - 14,
P = [],
V0 = g.raw && [...new Set(g.raw)].sort((p, q) => p - q);
let up;
if (S.c && !S.c.disc) {
for (let i = 0; i <= 150; i++) P.push([lerp(lo, hi, i / 150), S.c.f(lerp(lo, hi, i / 150))]);
for (const c of S.c.cut) if (c >= lo && c <= hi) P.push([c - 1e-9, S.c.f(c - 1e-7)], [c, S.c.f(c + 1e-7)]);
P.sort((p, q) => p[0] - q[0]);
const M = Math.max(...P.map(p => p[1]));
up = v => (Math.min(S.c.f(v), M) / M) * tall;
const pts = P.map(p => [X(p[0]), base[0] - (p[1] / M) * tall * on("总体")]);
q.fill([[x0, base[0]], ...pts, [x1, base[0]]], { c: q.col("ink", "soft"), a: p1 * on("总体") });
q.line(pts, { w: 5.5, p: p1 * on("总体"), rough: 0 });
} else {
const L = V0 || Array.from({ length: Math.min(400, Math.ceil(hi - lo) + 1) }, (_, i) => Math.ceil(lo) + i),
f = v => (g.raw ? g.raw.filter(x => x === v).length : S.c.f(v)),
M = Math.max(...L.map(f)),
bw = clamp(((x1 - x0) / (hi - lo)) * Math.min(...L.slice(1).map((v, i) => v - L[i]), hi - lo) * 0.7, 3, 60);
up = v => (f(v) / M) * tall;
L.forEach((v, i) => {
const y = up(v) * wave(p1, i / L.length) * on("总体"),
pts = slab(X(v) - bw / 2, X(v) + bw / 2, base[0] - y, base[0]);
if (y < 0.5) return;
q.fill(pts, { c: q.col("ink", "soft") });
q.line(pts, { w: 4, rough: 0 });
});
}
const mid = V(o, "真平均.on", t) * seg(a, 0.6, 1),
hm = LE.hot(o, t, "真平均");
if (mid > 0) {
q.line([[X(S.mu), top - 14], [X(S.mu), base[2]]], { c: hm.u > 0.5 ? "key" : "mute", w: 3 + 2 * hm.u, dash: [11, 9], p: mid, rough: 0 });
kit.swash(q, X(S.mu) + 14 + 84, top - 8, 180, 36, hm);
q.text(`真正的平均 ${kit.num(S.mu)}`, X(S.mu) + 14, top - 8, { s: 26, al: "left", c: hm.u > 0.5 ? "key" : "mute", p: mid, halo: 6 });
}
const f = N0.f,
hold = fast > 0.5 ? Math.floor(uncost(Math.floor(cost(d) * 14) / 14)) : r,
cur = f > 1e-4 && fast <= 0.5 ? r : clamp(hold - (fast > 0.5 ? 0 : 1), -1, g.times - 1),
go = f > 1e-4 && fast <= 0.5,
k = Math.min(S.m, Math.ceil(n - 1e-6)),
rad = clamp(12.5 - n / 14, 4.5, 11),
cy = base[1] - Math.min(40, (base[1] - base[0]) * 0.4),
vis = on("这一回") * seg(a, 0.8, 1);
const meet = go ? ease.io(seg(f, 0.5, 0.66)) : 1;
if (cur >= 0 && vis > 0) {
const m = this.avg(S, cur, n);
if (go && k <= 40) for (let j = 0; j < k; j++) q.line([[X(S.xs[cur * S.m + j]), cy + (S.jit[j][0] - 0.5) * 46], [X(m), base[1]]], { c: "key", w: 2, rough: 0, a: 0.7 * vis * (meet < 1 ? 1 : 1 - seg(f, 0.66, 0.74)), p: meet });
for (let j = 0; j < k; j++) {
const v = S.xs[cur * S.m + j],
u = go ? clamp((f - (j / k) * 0.22) / 0.22) : 1,
y0 = base[0] - up(v) * S.jit[j][1] * 0.92 - 4,
y1 = cy + (S.jit[j][0] - 0.5) * 46;
q.fill(Pen.oval(X(v), lerp(y0, y1, u * u), rad * ease.back(clamp(go ? (f - (j / k) * 0.22) * 14 + 0.3 : 1))), { c: "ink", a: 0.72 * vis * Math.min(1, n - j) });
}
if (meet > 0.6) {
const g1 = clamp((meet - 0.6) / 0.4);
q.solid(Pen.oval(X(m), base[1], 13), { fill: "key", p: g1 * vis, shade: 0, w: 3.5 });
const left = X(m) > x1 - 170;
q.text(`平均 ${kit.num(m)}`, X(m) + (left ? -24 : 24), base[1] + 24, { s: 28, al: left ? "right" : "left", c: "key", wt: 800, p: g1 * vis, halo: 7 });
}
}
const H = this.heap(o, n, r),
next = this.heap(o, n, Math.min(g.times, r + 1)),
most = lerp(Math.max(0, ...H.values()), Math.max(0, ...next.values()), f),
full = base[2] - base[1] - 56,
unit = Math.min(26, (full * clamp(0.5 + 0.055 * Math.sqrt(n), 0.5, 1)) / Math.max(1, most)),
bx = ((x1 - x0) / (hi - lo)) * S.bw,
show = on("平均数") * seg(a, 0.8, 1);
const spot = v => Math.floor((v - lo) / S.bw + 1e-9),
lx = b => x0 + b * bx;
for (const [b, c] of H) {
const l = lx(b),
pts = slab(l, l + bx, base[2] - c * unit * show, base[2]);
if (b < 0 || l > x1) continue;
q.fill(pts, { c: q.col("flow", "soft") });
q.line(pts, { c: "flow", w: 2.6, rough: 0, a: show });
if (unit > 9) for (let i = 1; i < c; i++) q.line([[l, base[2] - i * unit], [l + bx, base[2] - i * unit]], { c: "flow", w: 2, rough: 0, a: show });
}
if (go && f > 0.66) {
const m = this.avg(S, r, n),
b = spot(m),
u = seg(f, 0.66, 0.97);
q.solid(Pen.oval(lerp(X(m), lx(b) + bx / 2, u), lerp(base[1], base[2] - ((H.get(b) || 0) + 0.5) * unit, u * u), lerp(13, Math.max(5, Math.min(bx, unit) / 2), u ** 4)), { fill: "key", shade: 0, w: 3 });
} else if (r > 0 && show > 0.9) {
const b = spot(this.avg(S, r - 1, n)),
y = base[2] - (H.get(b) || 0) * unit;
if (fast < 0.5 && unit > 9) q.fill(slab(lx(b), lx(b) + bx, y, y + unit), { c: "key" });
}
const nor = V(o, "正态.on", t),
se = S.sd / Math.sqrt(n);
if (nor > 0 && r > 0) {
const hb = LE.hot(o, t, "正态"),
pts = Array.from({ length: 121 }, (_, i) => S.mu + (i / 15 - 4) * se).filter(v => v >= lo && v <= hi).map(v => [X(v), base[2] - r * S.bw * bell(v, S.mu, se) * unit]);
q.line(pts, { c: hb.u > 0.4 ? "key" : "ink", w: 5, dash: [14, 10], p: nor, rough: 0 });
}
const lab = (i, lines) => {
const h = LE.hot(o, t, LAYER[i]),
fs = W < 240 ? 27 : 30,
x = -g.w / 2 + 6,
L = LE.wrap(g.given[i], fs, W - 22),
y = (i ? base[i - 1] : top - 26) + (i === 1 ? 34 : 42);
L.forEach((s, j) => {
kit.swash(q, x + LE.measure(s, fs) / 2, y + j * fs * 1.25 + 1, LE.measure(s, fs) + 12, fs * 1.3, h, 8);
q.text(s, x, y + j * fs * 1.25, { s: fs, al: "left", wt: 800, p: seg(a, 0.2 + i * 0.15, 0.6 + i * 0.15) });
});
lines.filter(Boolean).forEach(([s, c], j) => q.text(s, x, y + (L.length - 1) * fs * 1.25 + 36 + j * 33, { s: 25, al: "left", wt: c ? 800 : 600, c: c || "mute", a: seg(a, 0.6, 1) }));
};
const mine = cur >= 0 && (!go || f > 0.5) ? S.xs.subarray(cur * S.m, cur * S.m + Math.round(n)) : [],
mm = mine.length ? mine.reduce((p, c) => p + c, 0) / mine.length : 0;
lab(0, [[`标准差 ${kit.num(S.sd)}`, "ink"]]);
lab(1, [[`抽 ${Math.round(n)} 个`], mine.length > 1 && [`标准差 ${kit.num(Math.sqrt(mine.reduce((p, c) => p + (c - mm) ** 2, 0) / (mine.length - 1)))}`, "ink"]]);
lab(2, [[`做了 ${r} 回`], r > 9 && [`标准误 ${kit.num(N0.se)}`, "flow"], r > 9 && [`${kit.num(S.sd)} ÷ √${Math.round(n)} = ${kit.num(S.sd / Math.sqrt(Math.round(n)))}`]]);
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
},
moving: (o, t) => Math.abs(LE.parts.sample.turns(o, t) - LE.parts.sample.turns(o, t - 0.1)) > 1e-6,
reads(o, t) {
const L = this.now(o, t),
S = o.sim;
return { 总体平均: S.mu, 总体标准差: S.sd, 标准误: S.sd / Math.sqrt(L.n), 实测标准误: L.se };
},
tell(o, t) {
const L = this.now(o, t),
S = o.sim;
return `总体平均 ${kit.num(S.mu)}、标准差 ${kit.num(S.sd)}；一回抽 ${Math.round(L.n)} 个，做了 ${L.r} 回${L.r > 1 ? `，这些平均数的标准差（标准误）实测 ${kit.num(L.se)}，按 σ÷√n 算是 ${kit.num(S.sd / Math.sqrt(L.n))}` : ""}`;
},
check(o, say, film) {
const s = o.spec,
g = o.g,
S = o.sim;
strange(o, say, "x pop n times names seed done");
const ok = kit.axisOk(s.x, say, "横轴 x");
if (!s.pop) return say("error", '没写 pop（总体长什么样）：写 "exp(0.1)"、"normal(170, 6)"，或者一串数 [1, 2, 3, 4, 5, 6]（每次从里面随便抽一个）');
if (g.raw ? g.raw.length < 2 : g.C.bad) return say("error", `pop：${g.raw ? "一串数至少要两个" : g.C.bad}`);
if (s.names && !(Array.isArray(s.names) && s.names.length === 3)) say("error", 'names 要正好三个，从上到下：["全城的等待", "今天抽到的", "每天的平均"]');
const ns = states(o, film).map(v => v("n"));
if (Math.min(...ns) < 1 || Math.max(...ns) > 500) say("error", "n（一回抽几个）要在 1 到 500 之间");
const seen = states(o, film).map(v => v("done"));
if (Math.max(...seen) <= 0) say("warn", `一回都没抽过，中间和下面两层一直空着：让它动起来，先 "图.done 1" 看清一回，再 "图.done ${g.times}"`);
if (Math.max(...seen) > g.times) say("warn", `done 拧到了 ${Math.max(...seen)}，可 times 只有 ${g.times}：把 times 写大`);
for (const k of o.tr.done.k) if (k.short) say("warn", `${k.short[0]}太短，来不及做到第 ${k.to} 回：给这句加 "hold": ${Math.ceil(k.short[1] + 0.4)}`);
if (!ok || !S.c || g.C.items[0].K === KIN.t) return;
const lost = 1 - S.c.F(g.x[2]) + S.c.F(g.x[1] - 0.01);
if (lost > 0.04) say("warn", `总体有 ${kit.pct(lost)} 落在横轴外面：把 x 的范围写宽`);
},
});
part("groups", {
glow: true,
inline: { w: 820, h: 540 },
z: 1,
grow: 1.5,
pace: { split: 2.4, spread: 1.6, shift: 1.4 },
make(s) {
const w = s.w || 1200,
h = s.h || 640,
y = span(s.y),
src = s.groups && typeof s.groups === "object" && !Array.isArray(s.groups) ? Object.entries(s.groups) : [],
P = w < 900 ? 190 : 290,
B = { x0: -w / 2 + 78, x1: w / 2 - P - 112, y0: h / 2 - 52, y1: -h / 2 + head(s) + 62 },
cw = (B.x1 - B.x0) / Math.max(1, src.length),
props = { split: 0, spread: 1, "距离.on": 0, "F.on": 1, "总平均.on": 1 };
const L = src.map(([name, v], i) => {
const d = Array.isArray(v) ? v.filter(isNum) : [],
r = rng("组" + name),
seat = d.map((_, j) => j).map(j => [r(), j]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
props[name + ".shift"] = 0;
const step = Math.min(38, (cw - 78) / Math.max(1, d.length));
return { name, d, m: d.length ? sum(d) / d.length : 0, cx: B.x0 + cw * (i + 0.5) - 16, xs: d.map((_, j) => (seat[j] - (d.length - 1) / 2) * step), half: (Math.max(0, d.length - 1) * step) / 2 + 16, step };
}).filter(g => g.d.length);
return { w, h, y, L, P, B, cw, fs: 24, props, alias: { 离差: "距离" } };
},
calc(o, val) {
const L = o.g.L.map(g => ({ g, m: g.m + val(g.name + ".shift"), v: g.d.map(x => g.m + val(g.name + ".shift") + (x - g.m) * val("spread")) })),
n = sum(L.map(g => g.v.length)),
all = sum(L.map(g => sum(g.v))) / (n || 1),
a = Math.max(1, L.length - 1),
b = Math.max(1, n - L.length),
msb = sum(L.map(g => g.v.length * (g.m - all) ** 2)) / a,
msw = sum(L.map(g => sum(g.v.map(x => (x - g.m) ** 2)))) / b,
F = msw > 1e-12 ? msb / msw : Infinity;
return { L, n, all, a, b, msb, msw, F, p: F === Infinity ? 0 : 1 - KIN.f.F(F, a, b) };
},
hears: s => LE.parts.groups.make(s).L.map(g => [g.name, g.name]).concat([["总平均", "总平均"], ["组间", "组间"], ["组和组之间", "组间"], ["组内", "组内"], ["组里面", "组内"], ["F值", "F"], ["F 值", "F"], ["P值", "F"], ["P 值", "F"]]),
spots: o => [...o.g.L.map(g => g.name), "总平均", "组间", "组内", "距离", "F"],
lights: (o, p) => (p === "split" ? null : p === "spread" ? "组内" : p.startsWith("距离") ? null : undefined),
Y: (o, v) => {
const { B, y } = o.g;
return lerp(B.y0, B.y1, clamp((v - y[1]) / (y[2] - y[1]), -0.03, 1.05));
},
bars(o, S) {
const { w, h, P } = o.g,
cx = w / 2 - P / 2 - 6,
y0 = h / 2 - 176,
H = h - 176 - head(o.spec) - 60,
M = Math.max(S.msb, S.msw, 1e-9),
bw = P * 0.3;
return [["组间", S.msb, cx - P * 0.23], ["组内", S.msw, cx + P * 0.23]].map(([k, v, x]) => ({ k, v, x, y0, bw, h: (v / M) * H }));
},
box(o, key, t) {
const S = this.calc(o, n => V(o, n, t)),
{ B, w, h, P, cw } = o.g,
g = S.L.find(x => x.g.name === key);
if (g) {
const ys = g.v.map(v => this.Y(o, v)),
a = Math.min(...ys) - 22;
return { x: g.g.cx + 14, y: (a + Math.max(...ys) + 22) / 2, w: Math.min(cw, 2 * g.g.half + 90), h: Math.max(...ys) + 22 - a };
}
if (key === "总平均") return { x: (B.x0 + B.x1) / 2 + 50, y: this.Y(o, S.all), w: B.x1 - B.x0 + 100, h: 50 };
if (key === "距离") return { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, w: B.x1 - B.x0, h: B.y0 - B.y1 };
if (key === "F") return { x: w / 2 - P / 2 - 6, y: h / 2 - 70, w: P, h: 130 };
const b = this.bars(o, S).find(b => b.k === key);
return b ? { x: b.x, y: b.y0 - b.h / 2, w: b.bw + 24, h: Math.max(30, b.h) + 80 } : null;
},
draw(q, o, t, a) {
const g = o.g,
{ B, P } = g,
S = this.calc(o, n => V(o, n, t)),
Y = v => this.Y(o, v),
sp = clamp(V(o, "split", t)),
far = Math.max(V(o, "距离.on", t), clamp(sp * 4)),
cut = ease.io(clamp((sp - 0.25) / 0.75)),
hb = LE.hot(o, t, "组间"),
hw = LE.hot(o, t, "组内"),
ha = LE.hot(o, t, "总平均"),
one = Math.abs(hb.u - hw.u) > 0.4,
ga = V(o, "总平均.on", t) * seg(a, 0.6, 1),
yA = Y(S.all);
kit.axes(q, B, null, g.y, a, {});
q.line([[B.x0, B.y0], [(B.x0 + B.x1) / 2, B.y0], [B.x1, B.y0]], { w: 4.5, p: ease.io(seg(a, 0, 0.6)), rough: 0.6 });
if (ga > 0) {
q.line([[B.x0, yA], [B.x1 + 14, yA]], { c: ha.u > 0.4 ? "key" : "mute", w: 4 + 2 * ha.u, dash: [14, 10], p: ga, rough: 0 });
kit.swash(q, B.x1 + 66, yA, 104, 72, ha);
q.text("总平均", B.x1 + 66, yA - 16, { s: 26, c: ha.u > 0.4 ? "key" : "mute", p: ga });
q.text(kit.num(S.all), B.x1 + 66, yA + 16, { s: 28, wt: 800, c: ha.u > 0.4 ? "key" : "ink", p: ga });
}
S.L.forEach((G, i) => {
const k = G.g,
h = LE.hot(o, t, k.name),
p = seg(a, 0.2 + (0.4 * i) / S.L.length, 0.65 + (0.35 * i) / S.L.length),
yM = Y(G.m),
off = cut * Math.min(7, k.step * 0.24);
kit.swash(q, k.cx, B.y0 + 30, LE.measure(k.name, 30) + 20, 40, h);
q.text(k.name, k.cx, B.y0 + 30, { s: 30, wt: 800, p: seg(a, 0.1, 0.5) });
G.v.forEach((v, j) => {
const x = k.cx + k.xs[j],
y = Y(v),
at = lerp(y, yM, cut),
f = clamp(far * 1.6 - (0.6 * j) / G.v.length) * p;
if (f <= 0) return;
q.line([[x - off, yA], [x - off, lerp(yA, at, f)]], { c: one && hb.u > 0.4 ? "key" : cut > 0.05 ? "flow" : "mute", w: Math.min(5, k.step * 0.3) + 3 * hb.u, rough: 0 });
if (cut > 0.02) q.line([[x + off, at], [x + off, y]], { c: one && hw.u > 0.4 ? "key" : "ink", w: Math.min(5, k.step * 0.3) + 3 * hw.u, rough: 0, a: 0.85 });
});
const c = h.u > 0.4 ? h.c : "ink",
u = ease.io(seg(p, 0.6, 1));
q.line([[k.cx - k.half, yM], [k.cx, yM], [k.cx + k.half, yM]], { w: 7, c, p: u, rough: 0.4 });
q.text(kit.num(G.m), k.cx + k.half + 10, yM, { s: 28, wt: 800, al: "left", c, p: u, halo: 7 });
G.v.forEach((v, j) => {
const f = ease.back(clamp(p * 2 - (0.9 * j) / G.v.length));
if (f > 0) q.solid(Pen.oval(k.cx + k.xs[j], Y(v), Math.max(0.5, Math.min(11, Math.max(5, k.step * 0.36)) * f)), { fill: h.u > 0.4 ? "key" : "card", w: 3.5, shade: 0, rough: 0.5 });
});
});
const on = V(o, "F.on", t) * seg(a, 0.6, 1);
if (on > 0) {
const hf = LE.hot(o, t, "F"),
cx = g.w / 2 - P / 2 - 6,
fs = P < 250 ? 24 : 26;
for (const b of this.bars(o, S)) {
const h = b.k === "组间" ? hb : hw,
c = b.k === "组间" ? "flow" : "ink",
y = b.h * ease.out(on);
kit.swash(q, b.x, b.y0 + 24, 76, 38, h);
if (y > 1) q.solid(Pen.rect(b.x, b.y0 - y / 2, b.bw, y, 4), { fill: q.col(one && h.u > 0.4 ? "key" : c, "soft"), c: one && h.u > 0.4 ? "key" : c, w: 4, shade: 0 });
q.text(b.k, b.x, b.y0 + 24, { s: 28, wt: 800, c, p: on });
q.text(kit.num(b.v, 1), b.x, b.y0 - y - 20, { s: 26, c, p: on });
}
q.line([[cx - P / 2 + 6, B.y0 - 124], [cx + P / 2 - 6, B.y0 - 124]], { w: 4, p: on });
kit.swash(q, cx, g.h / 2 - 78, P - 6, 58, hf);
q.text(`F = ${S.F > 9999 ? "极大" : kit.num(S.F)}`, cx, g.h / 2 - 78, { s: P < 250 ? 36 : 42, wt: 800, c: hf.u > 0.4 ? "key" : "ink", p: on });
q.text(`P 值 ${S.p < 1e-4 ? "不到 0.01%" : kit.pct(S.p)}`, cx, g.h / 2 - 34, { s: fs, c: "mute", p: on });
}
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
},
reads(o, t) {
const S = this.calc(o, n => V(o, n, t));
return Object.assign({ 总平均: S.all, 组间: S.msb, 组内: S.msw, F: S.F, P值: S.p }, Object.fromEntries(S.L.map(g => [g.g.name + ".平均", g.m])));
},
tell(o, t) {
const S = this.calc(o, n => V(o, n, t));
return `${S.L.map(g => `${g.g.name}平均 ${kit.num(g.m)}`).join("，")}；总平均 ${kit.num(S.all)}；组间均方 ${kit.num(S.msb)}，组内均方 ${kit.num(S.msw)}，F = ${kit.num(S.F)}（自由度 ${S.a} 和 ${S.b}），P 值 ${kit.pct(S.p)}`;
},
check(o, say, film) {
const s = o.spec,
g = o.g;
strange(o, say, "y groups");
const ok = kit.axisOk(s.y, say, "纵轴 y"),
src = s.groups && !Array.isArray(s.groups) ? Object.entries(s.groups) : [];
if (src.length < 2) return say("error", '至少要两组才比得了：写 "groups": { "甲班": [62, 70, 75], "乙班": [80, 84, 91] }');
names(say, src.map(x => x[0]));
for (const [n, v] of src) {
if (!Array.isArray(v) || !v.length || v.some(x => !isNum(x))) say("error", `${n} 要写成一串原始的数，像 [62, 70, 75]。平均和 F 值由引擎算，不用给`);
else if (v.length < 2) say("error", `${n} 只有一个数，看不出组里面散多开：至少两个`);
else if (v.length > 24) say("warn", `${n} 有 ${v.length} 个点，挤在一起看不清：每组 5 到 15 个就够`);
}
if (src.length > 5) say("warn", `${src.length} 组太挤，最多五组`);
if (!ok) return;
let lo = 1e9,
hi = -1e9;
for (const val of states(o, film)) for (const G of this.calc(o, val).L) for (const v of G.v) ((lo = Math.min(lo, v)), (hi = Math.max(hi, v)));
if (lo < g.y[1] || hi > g.y[2]) say("warn", `点会跑出纵轴（最低 ${kit.num(lo)}，最高 ${kit.num(hi)}）：把 y 写成 ["${s.y[0]}", ${Math.floor(Math.min(lo, g.y[1]))}, ${Math.ceil(Math.max(hi, g.y[2]))}]`);
},
});
part("series", {
glow: true,
inline: { w: 760, h: 520 },
z: 1,
grow: 1.6,
pace: { split: 2.2, win: 1.8 },
make(s) {
const w = s.w || 1240,
axis = Array.isArray(s.x) && s.x.length >= 3 && isNum(s.x[1]) && isNum(s.x[2]),
X = axis ? Array.from({ length: clamp(Math.round(s.x[2] - s.x[1]) + 1, 2, 400) }, (_, i) => String(s.x[1] + i)) : Array.isArray(s.x) ? s.x.map(String) : ["1", "2"],
src = s.lines && typeof s.lines === "object" && !Array.isArray(s.lines) ? Object.entries(s.lines) : [],
n = X.length,
where = v => (isNum(v) ? v : X.indexOf(String(v)) + 1),
props = { upto: n, split: 0 };
let hue = 0;
const L = src.map(([name, v]) => {
const d = Array.isArray(v) ? { data: v } : v && typeof v === "object" ? v : { data: [] },
kind = d.avg ? "avg" : d.like ? "like" : d.sum ? "sum" : "raw",
q = Object.assign({ name, kind }, d);
props[name + ".on"] = 1;
if (kind === "avg") Object.assign(props, { [name + ".win"]: isNum(d.win) ? d.win : 3, [name + ".late"]: 0 });
if (kind === "like") q.at = where(d.at);
q.hue = (s.colors || {})[name] || (kind === "avg" ? "flow" : kind === "like" ? null : HUE[hue++ % HUE.length]);
return q;
});
const by = new Map(L.map(l => [l.name, l]));
for (const l of L) if (!l.hue) l.hue = (by.get(l.of) || {}).hue || "mute";
const merged = new Set(L.filter(l => l.kind === "sum" && !l.show).flatMap(l => [].concat(l.sum)));
for (const l of L) if (merged.has(l.name) && !(s.colors || {})[l.name]) l.hue = "flow";
const own = [...L.filter(l => l.kind === "sum"), ...L.filter(l => l.kind === "raw")],
h = s.h || (merged.size > 2 ? 720 : 640),
lane = new Map(own.map((l, i) => [l.name, i])),
base = (l, deep = 0) => (!l || deep > 9 ? 0 : lane.has(l.name) ? lane.get(l.name) : base(by.get(l.avg || l.of), deep + 1));
for (const l of L) l.lane = base(l);
const y = span(s.y),
tag = Math.max(...L.map(l => LE.measure(l.name + " 0000", 28)), 60) + 26,
M = Object.entries(s.marks || {}).map(([name, v]) => ((props[name + ".on"] = 1), { name, at: where(v) })),
B = { x0: -w / 2 + 84, x1: w / 2 - Math.min(tag, w * 0.34), y0: h / 2 - (axis ? 92 : 56), y1: -h / 2 + head(s) + (M.length ? 104 : 62) };
return { w, h, X, n, L, by, y, M, B, lanes: own, merged, axis, fs: 24, props };
},
table(o, val) {
const g = o.g,
T = new Map(),
get = (name, deep = 0) => {
if (T.has(name)) return T.get(name);
const l = g.by.get(name);
let A = new Array(g.n).fill(NaN);
if (l && deep < 9) {
if (l.kind === "raw") A = A.map((_, i) => (isNum((l.data || [])[i]) ? l.data[i] : NaN));
else if (l.kind === "sum") A = [].concat(l.sum).map(n => get(n, deep + 1)).reduce((p, c) => p.map((v, i) => v + c[i]), A.map(() => 0));
else if (l.kind === "like") {
const [P, Q] = [get(l.like, deep + 1), get(l.of, deep + 1)];
A = A.map((_, i) => (i + 1 >= l.at ? Q[l.at - 1] + P[i] - P[l.at - 1] : NaN));
} else {
const S = get(l.avg, deep + 1),
w = Math.max(1, val(l.name + ".win"));
A = A.map((_, i) => {
if (i + 1 < w - 1e-9) return NaN;
let s = 0;
for (let k = 0; k < w; k++) s += (S[i - k] || 0) * Math.min(1, w - k);
return s / w;
});
}
}
T.set(name, A);
return A;
};
g.L.forEach(l => get(l.name));
return T;
},
lay(o, val) {
const g = o.g,
{ B, y, n } = g,
T = this.table(o, val),
s = ease.io(clamp(val("split"))),
K = g.lanes.length || 1,
X = i => lerp(B.x0 + 26, B.x1 - 14, (i - 1) / Math.max(1, n - 1)),
Y0 = v => lerp(B.y0, B.y1, (v - y[1]) / (y[2] - y[1])),
lim = g.lanes.map(l => {
const A = T.get(l.name).filter(isNum);
return A.length ? [Math.min(...A), Math.max(...A)] : [0, 1];
}),
all = B.y0 - B.y1 + 24,
gap = Math.min(54, (all / K) * 0.6),
k = Math.min((B.y0 - B.y1) / (y[2] - y[1]), (all - gap * K) / Math.max(1e-9, sum(lim.map(([a, b]) => b - a)))),
air = (all - sum(lim.map(([a, b]) => (b - a) * k))) / K,
top = lim.map((_, i) => B.y1 - 24 + i * air + sum(lim.slice(0, i).map(([a, b]) => (b - a) * k))),
Yk = (i, v) => top[i] + air / 2 + (lim[i][1] - v) * k;
const upto = clamp(val("upto"), 0, n),
at = (A, u) => {
const i = Math.floor(u);
return u - i < 1e-6 ? A[i - 1] : lerp(A[i - 1], A[i], u - i);
};
const sumOf = l => g.L.find(x => x.kind === "sum" && [].concat(x.sum).includes(l.name));
const L = g.L.map(l => {
const A = T.get(l.name),
hid = g.merged.has(l.name),
up = hid && sumOf(l) ? T.get(sumOf(l).name) : A,
pt = u => [X(u), lerp(Y0(at(up, u)), Yk(l.lane, at(A, u)), s)],
from = A.findIndex(isNum) + 1,
last = n - A.slice().reverse().findIndex(isNum),
to = Math.min(upto, last),
P = [];
if (from && to >= from) {
for (let i = from; i <= to + 1e-9; i++) P.push(pt(i));
if (to % 1 > 1e-6) P.push(pt(to));
}
const P2 = [];
if (l.kind === "raw" || l.kind === "sum") for (let i = Math.max(from, Math.floor(to)); from && i <= last; i++) P2.push(pt(Math.max(i, Math.min(to, last), from)));
const whole = L => L.filter(p => isNum(p[1]));
return { l, A, P: whole(P), P2: to < last ? whole(P2) : [], from, to, v: whole(P).length ? at(A, to) : NaN, on: val(l.name + ".on"), fade: hid ? clamp(s * 4) : 1 };
});
const tags = L.map(d => {
const e = d.P[d.P.length - 1] || [X(1), Y0(y[1])];
return { id: d.l.name, x: e[0] + 16, y: e[1], home: e[0] + 16, on: d.on * d.fade * (d.P.length ? 1 : 0) };
}),
O = tags.filter(q => q.on > 0.3).sort((p, q) => p.y - q.y);
for (let r = 0; r < 20; r++)
for (let i = 1; i < O.length; i++) {
const lap = 46 - (O[i].y - O[i - 1].y);
if (lap > 0 && Math.abs(O[i].x - O[i - 1].x) < 150) ((O[i].y += lap / 2), (O[i - 1].y -= lap / 2));
}
return { T, L, X, Y0, Yk, s, k, lim, top, tags, upto, at };
},
hears(s) {
const g = LE.parts.series.make(s);
return [...g.L.map(l => l.name), ...g.M.map(m => m.name)].map(n => [n, n]).concat(g.axis ? [] : g.X.map((x, i) => [x, "格" + (i + 1)]));
},
spots: o => [...o.g.L, ...o.g.M].map(l => l.name),
lights: (o, p) => (p === "upto" || p === "split" ? null : undefined),
box(o, key, t) {
const g = o.g,
{ B } = g,
m = g.M.find(m => m.name === key),
c = String(key).match(/^格(\d+)$/),
x = i => lerp(B.x0 + 26, B.x1 - 14, (i - 1) / Math.max(1, g.n - 1));
if (m || c) return { x: x(m ? m.at : +c[1]), y: (B.y0 + B.y1) / 2 + (m ? -20 : 20), w: 56, h: B.y0 - B.y1 + 50 };
const S = this.lay(o, n => V(o, n, t)),
i = S.L.findIndex(d => d.l.name === key);
if (i < 0) return null;
const P = S.L[i].P.concat([[S.tags[i].x + 60, S.tags[i].y]]);
return LE.union(P.map(p => ({ x: p[0], y: p[1], w: 30, h: 30 })));
},
draw(q, o, t, a) {
const g = o.g,
{ B, n } = g,
S = glide(o, t, v => this.lay(o, v)),
{ X, Y0, s } = S,
grow = ease.io(seg(a, 0.25, 0.9)),
lit = seg(a, 0.75, 1),
every = Math.max(1, Math.ceil((Math.max(...g.X.map(x => LE.measure(x, 26))) + 18) / ((X(n) - X(1)) / Math.max(1, n - 1))));
g.X.forEach((x, i) => {
const h = LE.hot(o, t, "格" + (i + 1));
if (h.u > 0) q.fill(Pen.rect(X(i + 1), (B.y0 + B.y1) / 2 + 22, Math.min(80, (X(2) - X(1)) * 0.92), B.y0 - B.y1 + 60, 12), { c: q.col(h.c, "soft"), a: h.u * 0.7 });
if (i % every && h.u < 0.3) return;
q.text(x, X(i + 1), B.y0 + 28, { s: 26, wt: h.u > 0.4 ? 800 : 600, c: h.u > 0.4 ? h.c : "mute", p: seg(a, 0.3, 0.7) });
});
q.arrow([[B.x0 - 4, B.y0], [(B.x0 + B.x1) / 2, B.y0], [B.x1 + 10, B.y0]], { p: ease.io(seg(a, 0, 0.6)), w: 4.5, rough: 0.6, hs: 17 });
if (g.axis) q.text(o.spec.x[0], (B.x0 + B.x1) / 2, B.y0 + 66, { s: 28, p: seg(a, 0.4, 0.8) });
q.c.save();
q.c.globalAlpha *= 1 - s;
if (s < 1) kit.axes(q, B, null, g.y, a, {});
q.c.restore();
if (s > 0.02)
g.lanes.forEach((l, i) => {
const on = s * V(o, l.name + ".on", t),
[lo, hi] = S.lim[i],
zero = lo < 0 && hi > 0,
px = (hi - lo) * S.k,
two = v => q.text((zero && v > 0 ? "+" : "") + kit.num(v), B.x0 - 14, S.Yk(i, v), { s: 24, wt: 600, al: "right", c: "mute", a: on });
if (i) q.line([[B.x0 - 70, S.top[i]], [B.x1, S.top[i]]], { c: "lead", w: 2, a: 0.7 * on, rough: 0 });
if (zero) q.line([[B.x0, S.Yk(i, 0)], [B.x1 - 14, S.Yk(i, 0)]], { c: "mute", w: 2.4, dash: [7, 9], a: on, rough: 0 });
(zero ? (px > 62 ? [hi, 0, lo] : [0]) : px > 30 ? [hi, lo] : [hi]).forEach(two);
});
for (const m of g.M) {
const h = LE.hot(o, t, m.name),
p = V(o, m.name + ".on", t) * lit;
if (!(m.at >= 1)) continue;
q.line([[X(m.at), B.y0], [X(m.at), B.y1 - 34]], { c: h.u > 0.4 ? h.c : "ink", w: 3.5 + 2 * h.u, dash: [12, 9], p, rough: 0 });
kit.swash(q, X(m.at), B.y1 - 56, LE.measure(m.name, 28) + 16, 38, h);
q.text(m.name, X(m.at), B.y1 - 56, { s: 28, p, c: h.u > 0.4 ? h.c : "ink" });
}
const inked = L => {
let c = 0;
return L.map((p, i) => (c += i ? Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0));
};
const base0 = q.c.globalAlpha;
for (const d of S.L) {
d.hot = LE.hot(o, t, d.l.name);
d.p = grow * d.on;
if (d.p > 0 && d.P2.length > 1) q.line(d.P2.flatMap(p => [p, p]), { c: "lead", w: 3, p: d.p, rough: 0, a: 0.75 });
if (d.l.kind === "avg" && d.p > 0) this.pane(q, o, S, d, t, lit);
}
S.L.forEach(d => {
const { l, P } = d;
q.c.globalAlpha = base0 * d.fade;
if (d.p <= 0 || !P.length) return;
const dash = l.kind === "like" ? [13, 11] : null,
back = g.L.some(x => x.kind === "avg" && x.avg === l.name) && l.kind === "raw",
Q = P.flatMap(p => [p, p]);
if (P.length > 1) {
halo(q, Q, d.hot, d.p);
q.line(Q, { c: l.hue, w: back ? 3.5 : 6.5, p: d.p, dash, rough: 0, a: l.kind === "like" ? 0.85 : 1 });
}
if (n <= 26 && l.kind === "raw") {
const D = inked(P),
all = D[D.length - 1] || 1;
P.forEach((p, j) => {
if (j === P.length - 1 && d.to % 1 > 1e-6) return;
const f = clamp((d.p * all - D[j]) / 30 + (d.p >= 1 ? 1 : 0));
q.fill(Pen.oval(p[0], p[1], (back ? 7 : 8) * ease.back(f || 0.001)), { c: l.hue });
});
}
if (S.upto < n && d.to === S.upto) q.solid(Pen.oval(...P[P.length - 1], 10), { fill: "key", shade: 0, w: 3.5, p: lit });
});
const lie = (d, i) => {
const k = S.tags[i],
far = d.P.length && Math.abs(k.y - d.P[d.P.length - 1][1]) > 30;
return { k, far, x: k.x + (far ? 10 : 4), nw: LE.measure(d.l.name, 28) };
};
S.L.forEach((d, i) => {
const { k, x, nw } = lie(d, i);
if (d.P.length && lit * d.on > 0) kit.swash(q, x + nw / 2, k.y + 1, nw + 14, 37, d.hot, 8);
});
S.L.forEach((d, i) => {
const { k, far, x, nw } = lie(d, i),
p = lit * d.on;
if (!d.P.length || p <= 0) return;
q.c.globalAlpha = base0 * d.fade;
const e = d.P[d.P.length - 1];
if (d.l.kind === "like" && d.to > d.l.at) this.gap(q, S, d, S.L.find(x => x.l.name === d.l.of), seg(p, 0.7, 1));
if (far) q.line([[e[0] + 8, e[1]], [k.x + 2, k.y]], { c: "mute", w: 2.6, p, rough: 0 });
q.text(d.l.name, x, k.y, { s: 28, al: "left", wt: 800, c: d.l.hue, p, halo: 7 });
q.text(kit.num(d.v, 1), x + nw + 10, k.y, { s: 27, al: "left", wt: 600, c: d.l.hue, p: seg(p, 0.5, 1), halo: 7 });
if (d.l.kind === "avg") this.late(q, o, S, d, t);
});
q.c.globalAlpha = base0;
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
},
pane(q, o, S, d, t, lit) {
const w = Math.max(1, V(o, d.l.name + ".win", t)),
on = d.on * lit * Math.max(clamp((o.g.n - S.upto) / 0.4), d.hot.u);
if (on <= 0 || !d.P.length || d.to < w) return;
const e = d.P[d.P.length - 1],
half = (S.X(2) - S.X(1)) / 2,
x0 = S.X(d.to - w + 1) - half * 0.8,
x1 = S.X(d.to) + half * 0.8,
src = S.L.find(x => x.l.name === d.l.avg),
ys = src ? src.P.filter(p => p[0] > x0 && p[0] < x1).map(p => p[1]) : [],
near = src ? src.P.filter(p => p[0] > x0 && p[0] < x1) : [],
a = Math.min(e[1], ...ys) - 24,
b = Math.max(e[1], ...ys) + 24;
q.fill(Pen.rect((x0 + x1) / 2, (a + b) / 2, x1 - x0, b - a, 12), { c: q.col("key", "soft"), a: 0.75 * on });
q.line(Pen.rect((x0 + x1) / 2, (a + b) / 2, x1 - x0, b - a, 12), { c: "key", w: 3, close: true, a: on, rough: 0.4 });
q.line([[x0 + 4, e[1]], [e[0], e[1]]], { c: "key", w: 4, dash: [9, 8], a: on, rough: 0 });
for (const p of near) q.fill(Pen.oval(p[0], p[1], 15), { c: "key", a: 0.5 * on });
},
late(q, o, S, d, t) {
const p = V(o, d.l.name + ".late", t),
src = S.L.find(x => x.l.name === d.l.avg),
top = x => x.A.reduce((b, v, i) => (i + 1 <= S.upto + 1e-6 && isNum(v) && (b < 0 || v > x.A[b]) ? i : b), -1);
if (p <= 0 || !src) return;
const [i, j] = [top(src), top(d)],
[a, b] = [S.X(i + 1), S.X(j + 1)],
y = Math.min(S.Y0(src.A[i]), S.Y0(d.A[j])) - 46;
if (i < 0 || j <= i) return;
q.line([[a, S.Y0(src.A[i]) - 10], [a, y]], { c: "key", w: 3.5, p, rough: 0 });
q.line([[b, S.Y0(d.A[j]) - 10], [b, y]], { c: "key", w: 3.5, p, rough: 0 });
q.arrow([[a, y + 8], [(a + b) / 2, y + 8], [b, y + 8]], { c: "key", w: 5, p, rough: 0 });
q.text(`晚 ${j - i} 格`, (a + b) / 2, y - 18, { s: 28, c: "key", wt: 800, p, halo: 7 });
},
gap(q, S, d, of, p) {
if (!of || !of.P.length || d.to < d.l.at) return;
const x = S.X(Math.min(d.to, of.to)),
v = S.at(of.A, Math.min(d.to, of.to)) - S.at(d.A, Math.min(d.to, of.to)),
[a, b] = [of.P[of.P.length - 1][1], d.P[d.P.length - 1][1]];
if (Math.abs(a - b) < 6) return;
q.line([[x, a], [x, b]], { c: "key", w: 7, p, rough: 0 });
for (const y of [a, b]) q.line([[x - 11, y], [x + 11, y]], { c: "key", w: 5, p, rough: 0 });
q.tag(`差 ${kit.num(Math.abs(v), 1)}`, x - 30, Math.min(a, b) - 36, { c: "key", s: 28, p });
},
reads(o, t) {
return Object.fromEntries(this.lay(o, n => V(o, n, t)).L.map(d => [d.l.name, d.v]));
},
tell(o, t) {
const S = this.lay(o, n => V(o, n, t));
return `画到${o.g.X[Math.max(0, Math.round(S.upto) - 1)]}：` + S.L.filter(d => d.on > 0.5 && d.P.length).map(d => `${d.l.name} ${kit.num(d.v, 1)}${d.l.kind === "avg" ? `（最近 ${kit.num(V(o, d.l.name + ".win", t))} 格的平均）` : ""}`).join("，");
},
check(o, say, film) {
const s = o.spec,
g = o.g,
has = g.L.map(l => l.name).join("、");
strange(o, say, "x y lines marks upto split");
if (!Array.isArray(s.x) || s.x.length < 2) say("error", 'x 要写每一格叫什么：["一月", "二月", "三月"]；格子多就写 ["周", 1, 52]');
const ok = kit.axisOk(s.y, say, "纵轴 y");
if (!g.L.length) return say("error", '没有线：写 "lines": { "销量": [90, 100, 160, 110] }，每格一个数');
names(say, g.L.map(l => l.name), g.M.map(m => m.name));
const need = (l, n, k) => g.by.has(n) || (say("error", `${l.name} 的 ${k} 写的是 ${n}，图上没有这条线；有的是：${has}`), false);
let good = true;
for (const l of g.L) {
if (l.kind === "raw") {
const D = l.data || [];
if (!Array.isArray(l.data) || !D.length || D.some(v => v !== null && !isNum(v))) (good = false), say("error", `${l.name} 要写成一串数，每格一个；还没有的格写 null。算出来的线写 { "avg": "另一条", "win": 3 }、{ "like": "对照", "of": "它", "at": 4 } 或 { "sum": ["甲", "乙"] }`);
else if (D.length !== g.n) say(D.length > g.n ? "error" : "warn", `${l.name} 有 ${D.length} 个数，x 有 ${g.n} 格，对不上`);
} else if (l.kind === "sum") good = [].concat(l.sum).map(n => need(l, n, "sum")).every(Boolean) && good;
else if (l.kind === "avg") {
good = need(l, l.avg, "avg") && good;
if (!(l.win >= 2) || l.win > g.n) say("error", `${l.name} 的 win 是往前数几格一起平均，要在 2 到 ${g.n} 之间`);
} else {
good = need(l, l.like, "like") && need(l, l.of, "of") && good;
if (!(l.at >= 1 && l.at < g.n)) (good = false), say("error", `${l.name} 的 at 是从第几格开始分道，写 1 到 ${g.n - 1} 的数，或者 x 里的一个名字`);
}
}
for (const m of g.M) if (!(m.at >= 1 && m.at <= g.n)) say("error", `marks 里的 ${m.name} 要写第几格（1 到 ${g.n}），或者 x 里的一个名字`);
if (g.L.length > 5) say("warn", `${g.L.length} 条线分不清，最多五条`);
if (!good || !ok) return;
const T = this.table(o, n => V(o, n, -1));
for (const l of g.L) {
const A = T.get(l.name).filter(isNum),
[a, b] = [Math.min(...A), Math.max(...A)];
if (!g.merged.has(l.name) && (a < g.y[1] || b > g.y[2])) say("warn", `${l.name} 有数跑出纵轴（${kit.num(a)} 到 ${kit.num(b)}）：把 y 写宽`);
if (l.kind === "like" && l.at > 1) {
const [P, Q] = [T.get(l.like), T.get(l.of)],
D = Q.slice(0, l.at).map((v, i) => v - P[i]).filter(isNum),
end = Math.abs(Q[g.n - 1] - T.get(l.name)[g.n - 1]);
if (D.length > 1 && Math.max(...D) - Math.min(...D) > 0.4 * end) say("warn", `第 ${l.at} 格以前，${l.of} 和 ${l.like} 就不平行，拿它推“本来会怎样”站不住：换个走势一样的对照，或者就讲这个坑`);
}
}
if (g.merged.size && !states(o, film).some(v => v("split") > 0.2)) say("warn", `${[...g.merged].join("、")}一直藏在总线里没露面：拧 split 到 1 拉开，或者在 sum 那条里写 "show": true`);
},
});
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step, rng, Pen, part, kit } = LE;
const V = (o, n, t) => o.tr[n].at(t),
num = kit.num,
RAD = Math.PI / 180,
keys = x => Object.keys(x && typeof x === "object" ? x : {}),
mean = L => L.reduce((a, b) => a + b, 0) / (L.length || 1),
fin = (L, n) => Array.isArray(L) && L.every(v => typeof v === "number" && isFinite(v)) && (!n || L.length === n),
nums = v => (String(v).match(/-?\d*\.?\d+/g) || []).map(Number),
wide = (s, z) => LE.measure(s, z),
late = a => clamp(a * 2 - 1);
const formula = src => {
const s = String(src).replace(/\s+/g, "").replace(/\*\*/g, "^").replace(/²/g, "^2").replace(/³/g, "^3").replace(/([\d)])(?=[a-zA-Z(])/g, "$1*").replace(/(^|[(,])-/g, "$10-");
try {
const f = LE.parseExpr(s),
g = (x, y) => f({ x, y });
return /^[\w.+\-*/^(),]+$/.test(s) && [[0.3, 0.7], [2.3, 1.9]].some(p => isFinite(g(...p))) ? g : null;
} catch (e) {
return null;
}
};
const spotOf = (v, n = 2) => {
const s = Array.isArray(v) ? { at: v } : Object.assign({}, v);
if (!s.at) s.at = s.to || [s.x, s.y, s.z].slice(0, n);
s.ok = fin(s.at, n);
if (!s.ok) s.at = [1, 1, 1].slice(0, n);
return s;
};
const room = (s, W, H, { left = 14, foot = 14, side = 0, right = 14 } = {}) => {
const w = +s.w || W,
h = +s.h || H,
low = side && h > w * 0.9 ? 210 : 0;
return { w, h, fs: 24, ty: 25 - h / 2, side, low, B: { x0: left - w / 2, x1: w / 2 - right - (low ? 0 : side), y0: h / 2 - foot - low, y1: (s.t ? 116 : 68) - h / 2 } };
};
const read = (q, B, L, a) => {
let x = B.x1;
for (const [s, c, hot] of L.filter(Boolean).reverse()) {
const w = wide(s, 30);
if (hot) kit.swash(q, x - w / 2, B.y1 - 43, w + 20, 44, hot);
q.text(s, x, B.y1 - 44, { s: 30, wt: 800, c: c || "ink", al: "right", p: late(a) });
x -= w + 28;
}
};
const outlet = (g, x = g.w / 2 - 30) => ({ x, y: g.B.y1 - 44, w: 0, h: 0 });
const inside = (q, B, f) => {
q.c.save();
q.c.beginPath();
q.c.rect(B.x0, B.y1, B.x1 - B.x0, B.y0 - B.y1);
q.c.clip();
f();
q.c.restore();
};
const loop = (q, P, o) => q.line(P.concat(P.slice(0, 2)), Object.assign({ rough: 0.8 }, o));
const disc = (q, x, y, r, fill, p = 1, c = "ink", w = 4) => {
const P = Pen.oval(x, y, r * lerp(0.5, 1, ease.back(clamp(p))));
q.fill(P, { c: fill, a: clamp(p * 2 - 0.6) });
if (w) loop(q, P, { c, w, p });
};
const over = (a, b) => Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) * Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y));
const least = (L, cost) => L.reduce((a, b) => (cost(b) < cost(a) - 1e-6 ? b : a));
const moments = (o, film) => {
const T = new Set([-1]);
for (const n in o.tr) {
for (const s of o.tr[n].k) if (s.b > 0) T.add(s.b).add((s.a + s.b) / 2);
if (o.tr[n].fed) for (let i = 0; i <= 24; i++) T.add(((film.total || 60) * i) / 24);
}
return [...T];
};
const called = L => Object.fromEntries(L.filter(([w, k]) => w !== k && !L.some(p => p[0] === w && p[1] === w)).reverse());
const looks = (o, film) => {
const via = f => n => {
const m = /^(.*)\.(turn|len)$/.exec(n);
if (!m || !o.tr[m[1] + ".x"]) return f(n);
const [x, y] = [f(m[1] + ".x"), f(m[1] + ".y")];
return m[2] === "len" ? Math.hypot(x, y) : Math.atan2(y, x) / RAD;
};
const out = moments(o, film).map(t => n => V(o, n, t));
for (const k of film.order) {
const D = (k.is === "knob" && k.drives) || [];
if (D.some(d => d.o === o))
for (const u of [0, 0.25, 0.5, 0.75, 1]) {
const v = k.g.pills ? Math.round(u * (k.g.pills.length - 1)) : lerp(k.g.a, k.g.b, u),
set = Object.fromEntries(D.filter(d => d.o === o).map(d => [d.prop, d.f(v)]));
for (const t of [-1, 1e9]) out.push(via(n => (n in set ? set[n] : V(o, n, t))));
}
}
return out;
};
const mat = (q, x, y, M, heads, p) => {
const cw = M.length > 2 ? 74 : 84,
w = M[0].length * cw,
h = M.length * 46,
X = j => x + (j + 0.5) * cw - w / 2;
M.forEach((r, i) => r.forEach((v, j) => q.text(num(v), X(j), y + (i + 0.5) * 46 - h / 2, { s: 30, p })));
for (const d of [-1, 1]) q.line([[w / 2 - 6, -h / 2], [w / 2 + 6, -h / 2], [w / 2 + 6, 0], [w / 2 + 6, h / 2], [w / 2 - 6, h / 2]].map(v => [x + d * v[0], y + v[1]]), { w: 4, p, rough: 0.4 });
heads.forEach((s, j) => q.text(s, X(j), y - h / 2 - 22, { s: 26, c: "mute", p }));
};
const column = (o, L) => {
const { B, w, h, side, low } = o.g,
put = (L, x, mid) => {
let y = mid - L.reduce((a, b) => a + b[0], 0) / 2;
for (const [h, f] of L) {
f(x, y + h / 2);
y += h;
}
};
L = L.filter(Boolean);
if (!low) return put(L, w / 2 - side / 2 - 2, (B.y0 + B.y1) / 2 - 18);
const n = L.findIndex(e => e[0] > 100) + 1;
put(L.slice(0, n), -w / 4, (h - low) / 2);
put(L.slice(n), w / 4, (h - low) / 2);
};
const even = (g, x, y) => {
const { B } = g,
[w, h, dx, dy] = [B.x1 - B.x0, B.y0 - B.y1, x[2] - x[1], y[2] - y[1]],
k = Math.min(w / dx, h / dy),
gap = h - k * dy;
if (k * dx <= w * 0.4 || k * dy <= h * 0.4) return B;
g.h -= gap;
g.ty += gap / 2;
return Object.assign(B, { x0: B.x0 + (w - k * dx) / 2, x1: B.x1 - (w - k * dx) / 2, y0: B.y0 - gap / 2, y1: B.y1 + gap / 2 });
};
const contour = (Z, L, at) => {
const P = new Map(),
near = new Map(),
seen = new Set(),
out = [];
const cut = (i, j, k, l) => {
const a = Z[j][i] - L,
b = Z[l][k] - L,
id = [i, j, k, l].join();
if (a < 0 === b < 0) return null;
if (!P.has(id)) {
P.set(id, at(lerp(i, k, a / (a - b)), lerp(j, l, a / (a - b))));
near.set(id, []);
}
return id;
};
for (let j = 0; j + 1 < Z.length; j++)
for (let i = 0; i + 1 < Z[0].length; i++) {
const E = [cut(i, j, i + 1, j), cut(i + 1, j, i + 1, j + 1), cut(i, j + 1, i + 1, j + 1), cut(i, j, i, j + 1)].filter(Boolean);
for (let m = 0; m + 1 < E.length; m += 2) {
near.get(E[m]).push(E[m + 1]);
near.get(E[m + 1]).push(E[m]);
}
}
const walk = (id, close) => {
const c = [];
for (let p = id; p; p = near.get(p).find(x => !seen.has(x))) {
seen.add(p);
c.push(P.get(p));
}
if (c.length > 2) out.push({ c, close });
};
for (const [id, L] of near) if (L.length < 2 && !seen.has(id)) walk(id, false);
for (const id of near.keys()) if (!seen.has(id)) walk(id, true);
return out;
};
const heights = (f, x, y, n, m) => Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => f(lerp(x[0], x[1], i / n), lerp(y[0], y[1], j / m))));
const COMMON = new Set("is t w h at size z tint free aka means".split(" "));
const proof = (o, say, list, names) => {
for (const k of keys(o.spec)) if (k[0] !== "_" && !COMMON.has(k) && !list.includes(k) && !o.tr[k]) say("error", `不认识“${k}”。这里能写的是：${list.join("、")}`);
for (const k of names) if (/[\s.]/.test(k)) say("error", `名字“${k}”里不能有空格和点`);
};
const unit = L => {
const m = mean(L),
d = Math.sqrt(mean(L.map(v => (v - m) ** 2)));
return { m, d, z: L.map(v => (d > 1e-9 ? (v - m) / d : 0)) };
};
const axisOf = (v, L) => {
const s = Array.isArray(v) ? v : [typeof v === "string" ? v : ""],
{ m, d: e } = unit(L),
a = L.length ? Math.min(m - 2.1 * e, ...L) : 0,
b = L.length ? Math.max(m + 2.1 * e, ...L) : 1,
d = (b - a || 1) * 0.06;
return +s[2] > +s[1] ? s : [s[0], a - d, b + d, s[3]];
};
const cloudOf = c => {
const real = Array.isArray(c),
n = real ? 0 : clamp(Math.round(+c.n || 80), 8, 400),
R = rng("点云" + (c.seed || n)),
one = () => clamp(Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(2 * Math.PI * R()), -2.5, 2.5),
L = real ? c.filter(p => fin(p, 2)) : Array.from({ length: n }, () => [one(), one()]),
x = unit(L.map(p => p[0])),
y = unit(L.map(p => p[1])),
r = clamp(mean(x.z.map((v, i) => v * y.z[i])), -1, 1);
return { real, L, x, y, e: unit(y.z.map((v, i) => v - r * x.z[i])).z, r: real ? r : clamp(+c.r || 0, -1, 1) };
};
const Flat = {
make(s) {
const P = keys(s.points).map(k => Object.assign({ k }, spotOf(s.points[k]))),
C = s.cloud ? cloudOf(s.cloud) : null,
raw = i => P.map(p => p.at[i]).concat(C && C.real ? C.L.map(p => p[i]) : []),
x = axisOf(s.x, raw(0)),
y = axisOf(s.y, raw(1)),
N = keys(s.regions).map(k => ({ k, r: rule(s.regions[k]) })),
g = room(s, C && !P.length ? 860 : 1120, 640, { left: 34 + Math.max(...kit.ticks(y[1], y[2]).map(v => wide(num(v), 24))), foot: 88, right: 34 }),
B = N.some(n => n.r && /\^|\*\*|²|sqrt/.test(s.regions[n.k])) ? even(g, x, y) : g.B,
X = v => lerp(B.x0, B.x1, (v - x[1]) / (x[2] - x[1])),
Y = v => lerp(B.y0, B.y1, (v - y[1]) / (y[2] - y[1])),
mid = Array.isArray(s.mid) ? s.mid : [(x[1] + x[2]) / 2, (y[1] + y[2]) / 2],
pr = s.press && typeof s.press === "object" ? s.press.to : null,
props = { press: 0, "press.y": 0, "press.line": pr != null ? 1 : 0, "press.turn": +pr || 0 };
if (C) {
const cut = Math.max(0, B.x1 - B.x0 - (B.y0 - B.y1) * 1.12) / 2,
d = (B.y0 - B.y1) / 6;
if (!P.length) (B.x0 += cut), (B.x1 -= cut);
if (!C.real) {
Object.assign(C.x, { m: (x[1] + x[2]) / 2, d: (d / (B.x1 - B.x0)) * (x[2] - x[1]) });
Object.assign(C.y, { m: (y[1] + y[2]) / 2, d: (y[2] - y[1]) / 6 });
}
Object.assign(props, { r: C.r, "cloud.on": 1, "oval.on": 1 });
}
for (const p of P) Object.assign(props, { [p.k + ".x"]: p.at[0], [p.k + ".y"]: p.at[1], [p.k + ".on"]: 1 });
const Q = (Array.isArray(s.quads) ? s.quads : []).slice(0, 4).map((n, i) => {
const l = i === 1 || i === 2,
[a, b] = l ? [B.x0, X(mid[0])] : [X(mid[0]), B.x1],
[c, d] = i < 2 ? [B.y1, Y(mid[1])] : [Y(mid[1]), B.y0];
return { k: String(n), l, up: i < 2, x: (a + b) / 2, y: (c + d) / 2, w: b - a, h: d - c };
});
g.zones = [];
if (N.length) Zone.make(g, s, N, x, y, props);
return Object.assign(g, { P, C, Q, N, x, y, X, Y, mid: [X(mid[0]), Y(mid[1])], side: {}, keep: ["goal"], props });
},
all(o, t) {
const g = o.g,
L = g.P.map(p => ({ p, h: [g.X(V(o, p.k + ".x", t)), g.Y(V(o, p.k + ".y", t))], r: clamp(+p.r || 17, 9, 90), on: V(o, p.k + ".on", t) }));
if (g.C) {
const { x, y, e } = g.C,
r = clamp(V(o, "r", t), -1, 1);
x.z.forEach((v, i) => L.push({ h: [g.X(x.m + x.d * v), g.Y(y.m + y.d * (r * v + Math.sqrt(1 - r * r) * e[i]))], r: 8, on: V(o, "cloud.on", t) }));
}
const [px, py, pl] = ["press", "press.y", "press.line"].map(n => clamp(V(o, n, t))),
th = V(o, "press.turn", t) * RAD,
u = [Math.cos(th), -Math.sin(th)],
c = [0, 1].map(i => mean(L.map(d => d.h[i])));
for (const d of L) {
d.s = (d.h[0] - c[0]) * u[0] + (d.h[1] - c[1]) * u[1];
d.at = [[[d.h[0], g.B.y0], px], [[g.B.x0, d.h[1]], py], [[c[0] + d.s * u[0], c[1] + d.s * u[1]], pl]].reduce((a, [b, w]) => [lerp(a[0], b[0], w), lerp(a[1], b[1], w)], d.h);
}
const all = mean(L.map(d => (d.h[0] - c[0]) ** 2 + (d.h[1] - c[1]) ** 2));
return { L, px, py, pl, u, c, sunk: Math.max(px, py, pl), keep: all ? Math.round((mean(L.map(d => d.s ** 2)) / all) * 100) : 100 };
},
best(o, t) {
const { L, c } = Flat.all(o, t),
m = f => mean(L.map(d => f(d.h[0] - c[0], c[1] - d.h[1])));
return Math.atan2(2 * m((x, y) => x * y), m((x, y) => x * x - y * y)) / 2 / RAD;
},
prepare(o, film) {
const g = o.g,
B = g.B;
if (g.set) return;
g.set = !!film.ready;
const S = moments(o, film).map(t => Flat.all(o, t).L.filter(d => d.p)),
done = S.map(L => L.map(d => ({ x: d.h[0], y: d.h[1], w: d.r * 2 + 8, h: d.r * 2 + 8 }))),
cost = (R, j) => done[j].reduce((a, b) => a + over(R, b), 0) + 60 * (Math.max(0, R.x + R.w / 2 - B.x1) + Math.max(0, B.x0 + 6 - R.x + R.w / 2) + Math.max(0, R.y + 18 - B.y0) + Math.max(0, B.y1 + 14 - R.y));
g.P.forEach((p, i) => {
g.side[p.k] = least([0, 1, 2, 3], d => d + S.reduce((a, L, j) => a + cost(Flat.name(L[i], d), j), 0));
S.forEach((L, j) => done[j].push(Flat.name(L[i], g.side[p.k])));
});
for (const z of g.Q) {
const w = wide(z.k, 28),
put = ([l, up]) => ({ x: z.x + (l ? -1 : 1) * (z.w / 2 - 22 - w / 2), y: z.y + (up ? -1 : 1) * (z.h / 2 - (up ? 28 : 42)), w: w + 24, h: 44 });
z.at = put(least([[z.l, z.up], [!z.l, z.up], [z.l, !z.up], [!z.l, !z.up]], c => S.reduce((a, _, j) => a + cost(put(c), j), 0)));
}
},
name(d, side) {
const w = wide(d.p.t || d.p.k, 30),
[x, y] = d.h;
return Object.assign({ w: w + 6, h: 36 }, side < 2 ? { x: x + (side ? -1 : 1) * (d.r + 9 + w / 2), y } : { x, y: y + (side > 2 ? 1 : -1) * (d.r + 22) });
},
box(o, key, t) {
const g = o.g,
B = g.B,
d = g.P.some(p => p.k === key) && Flat.all(o, t).L.find(d => d.p && d.p.k === key),
mx = (B.x0 + B.x1) / 2,
my = (B.y0 + B.y1) / 2;
if (d) return { x: d.at[0], y: d.at[1], w: d.r * 2 + 10, h: d.r * 2 + 10 };
if (key && key === g.x[0]) return { x: mx, y: B.y0 + 44, w: B.x1 - B.x0, h: 84 };
if (key && key === g.y[0]) return { x: B.x0 - 20, y: my, w: 90, h: B.y0 - B.y1 };
if (key === "line" || (g.C && (key === "cloud" || key === "oval"))) return { x: mx, y: my, w: (B.y0 - B.y1) * 0.75, h: (B.y0 - B.y1) * 0.75 };
return g.Q.find(z => z.k === key) || (g.N.length ? Zone.box(o, key, t) : null);
},
plug: (o, key) => (key === "cloud" ? outlet(o.g) : null),
reads(o, t) {
const g = o.g,
R = g.C ? { 相关系数: clamp(V(o, "r", t), -1, 1) } : {};
if (g.P.length + (g.C ? 3 : 0) > 2) R.留住 = Flat.all(o, t).keep;
return Object.assign(R, g.goal ? Zone.reads(o, t) : {});
},
spots: o => o.g.P.concat(o.g.Q).map(p => p.k).concat(o.g.x[0] || [], o.g.y[0] || [], o.g.C ? ["cloud", "oval"] : [], o.g.N.map(n => n.k), o.g.N.length ? "all" : [], o.g.goal ? "best" : [], "line"),
hears: s => keys(s.points).map(k => [(s.points[k] && s.points[k].t) || k, k]).concat([].concat(s.quads || [], [s.x, s.y].filter(Array.isArray).map(v => v[0])).map(k => [k, String(k)]), s.cloud ? [["椭圆", "oval"], ["相关系数", "cloud"], ["这些点", "cloud"]] : [], s.regions ? keys(s.regions).map(k => [k, k]).concat([["都满足", "all"], ["可行", "all"], ["最优", "best"]], s.goal && typeof s.goal === "object" ? keys(s.goal).map(k => [k, "best"]) : []) : []),
lights: (o, p) => ({ press: o.g.x[0], "press.y": o.g.y[0], "press.line": "line", "press.turn": "line", r: "cloud", goal: "best" })[p] || (p.startsWith("limit.") ? p.slice(6) : undefined),
split: (o, p, v) => (p === "press.to" ? [["press.line", 1], ["press.turn", v === "best" ? Flat.best(o, 1e9) : +v || 0]] : o.tr[p + ".x"] && nums(v).length === 2 ? nums(v).map((n, i) => [p + (i ? ".y" : ".x"), n]) : null),
draw(q, o, t, a) {
const g = o.g,
B = g.B,
F = Flat.all(o, t),
U = F.sunk,
live = F.L.filter(d => d.on > 0.02),
hot = (...k) => LE.hot(o, t, ...k);
for (const z of g.Q) {
const h = hot(z.k);
if (h.u > 0) q.fill(Pen.rect(z.x, z.y, z.w - 6, z.h - 6, 14), { c: q.col(h.c, "soft"), a: h.u * 0.75 });
q.text(z.k, z.at.x, z.at.y, { s: 28, c: h.u > 0.5 ? h.c : "mute", halo: 6, p: late(a) });
}
if (g.Q.length) for (const L of [[[g.mid[0], B.y0], [g.mid[0], B.y1]], [[B.x0, g.mid[1]], [B.x1, g.mid[1]]]]) q.line(L, { c: "mute", w: 3, dash: [10, 11], p: clamp(a * 1.6 - 0.4), rough: 0 });
for (const v of [g.x, g.y]) {
const w = wide(v[0] + (v[3] ? `（${v[3]}）` : ""), 28);
kit.swash(q, v === g.y ? B.x0 - 6 + w / 2 : (B.x0 + B.x1) / 2, v === g.y ? B.y1 - 43 : B.y0 + 67, w + 18, 40, hot(v[0]));
}
const Z = g.N.length ? Zone.draw(q, o, t, a) : null;
kit.axes(q, B, g.x, g.y, a);
for (const [u, e] of [[F.px, [B.x1, B.y0]], [F.py, [B.x0, B.y1]]]) if (u > 0) q.line([[B.x0, B.y0], e], { c: "key", w: 7, a: u, rough: 0.6 });
if (F.pl > 0) {
const at = s => [F.c[0] + s * F.u[0], F.c[1] + s * F.u[1]],
S = live.map(d => d.s);
inside(q, B, () => q.line([at(-2000), at(2000)], { w: 4, a: F.pl, rough: 0 }));
q.line([at(Math.min(...S)), at(0), at(Math.max(...S))], { c: "key", w: 13, a: 0.55 * F.pl, rough: 0.5 });
}
if (g.C) {
const { x, y } = g.C,
r = clamp(V(o, "r", t), -1, 1),
on = V(o, "oval.on", t),
h = hot("oval", "cloud"),
E = Array.from({ length: 90 }, (_, i) => i * 4 * RAD).map(z => [g.X(x.m + x.d * 2 * Math.cos(z)), g.Y(y.m + y.d * 2 * (r * Math.cos(z) + Math.sqrt(1 - r * r) * Math.sin(z)))]);
q.fill(E, { c: q.col("flow", "soft"), a: 0.55 * on * late(a) * (1 - 0.6 * U) });
loop(q, E, { c: h.u > 0.5 ? "key" : "flow", w: 4 + 2 * h.u, p: clamp(a * 1.7 - 0.7) * on, a: 1 - 0.6 * U });
}
if (U > 0)
for (const d of live) {
q.line([d.h, d.at], { c: "mute", w: d.p ? 3 : 1.8, a: (d.p ? 0.75 : 0.32) * d.on, dash: d.p ? [7, 9] : null, rough: 0 });
if (d.p) loop(q, Pen.oval(d.h[0], d.h[1], d.r), { c: "mute", w: 3, dash: [7, 8], a: clamp(U * 3) * d.on });
else q.fill(Pen.oval(d.h[0], d.h[1], 6), { c: "mute", a: 0.35 * d.on });
}
live.forEach((d, i) => {
const p = clamp(a * 2.2 - 0.7 - (0.5 * i) / live.length) * d.on;
if (!d.p) return q.fill(Pen.oval(d.at[0], d.at[1], d.r * ease.back(p)), { c: "ink", a: 0.72 * clamp(p * 3) });
const h = hot(d.p.k),
c = h.u > 0.5 ? h.c : d.p.tint || (Z && Zone.fits(Z, [V(o, d.p.k + ".x", t), V(o, d.p.k + ".y", t)]) ? "ok" : "ink");
disc(q, d.at[0], d.at[1], lerp(d.r, 13, U), q.col(c, U > 0.5 ? "" : "soft"), p, c, 4.5 + 2 * h.u);
});
const names = live.filter(d => d.p).map(d => Object.assign(Flat.name(d, g.side[d.p.k] || 0), { d }));
Flat.lost(q, o, t, F, names);
for (const n of names) {
const h = hot(n.d.p.k);
q.text(n.d.p.t || n.d.p.k, n.x, n.y, { s: 30, c: h.u > 0.5 ? h.c : n.d.p.tint || "ink", halo: 7, p: late(a) * n.d.on });
}
read(q, { x1: g.w / 2 - 34, y1: B.y1 }, [Z && Z.say, g.C && [`r = ${V(o, "r", t).toFixed(2).replace("-0.00", "0.00")}`, "ink", hot("cloud")], F.pl > 0.5 && [`留住 ${F.keep}%，丢掉 ${100 - F.keep}%`, "key"]], a);
},
lost(q, o, t, F, names) {
const g = o.g,
B = g.B,
y = F.py > F.px,
i = y ? 1 : 0,
u = clamp((Math.max(F.px, F.py) - 0.8) * 5) * (1 - F.pl),
want = Array.isArray(o.spec.pair) ? o.spec.pair : null,
gap = (m, n, i) => Math.abs(m.d.h[i] - n.d.h[i]) / (i ? B.y0 - B.y1 : B.x1 - B.x0),
L = u > 0 ? names.flatMap((m, j) => names.slice(0, j).map(n => [m, n])).filter(([m, n]) => (want ? want.includes(m.d.p.k) && want.includes(n.d.p.k) : gap(m, n, i) < 0.14 && gap(m, n, 1 - i) > 0.3)) : [];
if (!L.length) return;
const [m, n] = least(L, ([m, n]) => 2 * gap(m, n, i) - gap(m, n, 1 - i)),
ax = y ? g.x : g.y,
v = e => V(o, e.d.p.k + (y ? ".x" : ".y"), t),
s = `${ax[0]}差 ${num(Math.abs(v(m) - v(n)))} ${ax[3] || ""}`.trim(),
w = wide(s, 28) + 36,
on = (f, d = 0) => ({ x: clamp(lerp(m.d.h[0], n.d.h[0], f), B.x0 + w / 2 + 8, B.x1 - w / 2), y: lerp(m.d.h[1], n.d.h[1], f) + d, w, h: 50 }),
at = least([on(0.5), on(0.38), on(0.62), on(0.5, -46), on(0.5, 46), on(0.26), on(0.74)], c => names.reduce((a, b) => a + over(c, b) + over(c, { x: b.d.h[0], y: b.d.h[1], w: b.d.r * 2, h: b.d.r * 2 }), 0) + g.Q.reduce((a, z) => a + over(c, z.at), 0)),
f = (m.d.r + 8) / Math.hypot(m.d.h[0] - n.d.h[0], m.d.h[1] - n.d.h[1]);
q.line([f, 0.5, 1 - f].map(z => [0, 1].map(i => lerp(m.d.h[i], n.d.h[i], z))), { c: "bad", w: 5, p: u, rough: 0.6 });
q.tag(s, at.x, at.y, { c: "bad", p: u });
},
tell(o, t) {
const g = o.g,
F = Flat.all(o, t);
return `横轴${g.x[0]}，纵轴${g.y[0]}。${g.P.map(p => `${p.k}(${num(V(o, p.k + ".x", t))}, ${num(V(o, p.k + ".y", t))})`).join(" ")}${g.C ? ` ${g.C.L.length} 个点，相关系数 ${V(o, "r", t).toFixed(2)}` : ""}${F.pl > 0.5 ? `；压到一条 ${num(V(o, "press.turn", t))} 度的斜线上，留住 ${F.keep}% 的散开` : F.sunk > 0.5 ? `；都压到了“${(F.px > F.py ? g.x : g.y)[0]}”这根轴上` : ""}${g.N.length ? Zone.tell(o, t) : ""}`;
},
check(o, say) {
const g = o.g,
s = o.spec;
proof(o, say, ["x", "y", "points", "quads", "mid", "pair", "cloud", "press", "regions", "goal"], g.P.concat(g.N).map(p => p.k));
if (g.N.length || s.goal) Zone.check(o, say);
for (const n of ["x", "y"]) if (!((g.P.length || (g.C && g.C.real)) && Array.isArray(s[n]) && s[n].length === 1 && s[n][0])) kit.axisOk(s[n], say, n);
if (!g.P.length && !g.C && !g.N.length) say("error", '平面上什么都没有：写 "points": { "甲": [30, 4] }，或 "cloud": { "n": 80, "r": 0.8 }，或 regions、vectors、hill');
for (const p of g.P) {
if (!p.ok) say("error", `${p.k} 要写成两个数：[横着多少, 竖着多少]`);
else for (const n of ["x", "y"]) for (const k of o.tr[`${p.k}.${n}`].k) if (k.to < g[n][1] || k.to > g[n][2]) say("error", `${p.k} 的 ${n} 是 ${k.to}，在轴的范围 ${g[n][1]} 到 ${g[n][2]} 外面，画不出来`);
if (p.r > 90) say("warn", `${p.k} 的 r 是圆画多大，写 10 到 90 之间`);
}
if (s.quads && (!Array.isArray(s.quads) || s.quads.length !== 4)) say("error", 'quads 要写四个名字，顺序是 ["右上", "左上", "左下", "右下"]');
if (s.pair && !(Array.isArray(s.pair) && s.pair.length === 2 && s.pair.every(k => g.P.some(p => p.k === k)))) say("error", `pair 要写两个点的名字；有的是：${g.P.map(p => p.k).join("、")}`);
if (g.P.length > 12) say("warn", `有名字的点 ${g.P.length} 个，名字会互相盖：留要讲的，别的放进 cloud`);
if (Array.isArray(s.cloud) && g.C.L.length < Math.max(3, s.cloud.length)) say("error", "cloud 写成一串点：[[1, 2], [2, 3], [4, 5]]，每个点两个数，至少三个点");
if (g.C && !g.C.real && Math.abs(+s.cloud.r) > 1) say("error", "cloud 的 r 是相关系数，只能在 -1 到 1 之间");
},
};
const rule = src => {
const m = String(src).replace(/≤/g, "<=").replace(/≥/g, ">=").match(/^([^<>=]+)(<=|>=|<|>)([^<>=]+)$/),
l = m && formula(m[1]),
r = m && formula(m[3]),
fix = m && m[3].trim() !== "" && isFinite(+m[3]);
return l && r ? { f: fix ? l : (x, y) => l(x, y) - r(x, y), lim: fix ? +m[3] : 0, fix, s: m[2][0] === "<" ? 1 : -1 } : null;
};
const Zone = {
make(g, s, N, x, y, props) {
const go = s.goal && typeof s.goal === "object" ? s.goal : s.goal ? { 目标: s.goal } : {},
name = keys(go)[0],
low = /^\s*min\s/.test(go[name]),
f = name && formula(String(go[name]).replace(/^\s*(min|max)\s/, "")),
grid = f => heights(f, [x[1], x[2]], [y[1], y[2]], 56, 38);
for (const n of N) {
Object.assign(props, { [n.k + ".on"]: 1 }, n.r && n.r.fix ? { ["limit." + n.k]: n.r.lim } : {});
if (n.r) n.Z = grid(n.r.f);
}
if (f) Object.assign(g, { goal: { name, f, Z: grid(f), low } }), (props.goal = 0);
g.zones = N.filter(n => n.r);
},
now(o, t) {
const g = o.g,
{ x, y, B } = g,
S = g.zones.map(n => ({ n, on: clamp(V(o, n.k + ".on", t)), lim: n.r.fix ? V(o, "limit." + n.k, t) : 0 })),
key = S.map(z => z.on + "," + z.lim).join();
if (o.memo && o.memo.key === key) return o.memo;
const at = (i, j) => [lerp(B.x0, B.x1, clamp(i / 56)), lerp(B.y0, B.y1, clamp(j / 38))];
for (const z of S) {
const H = z.n.Z.map(r => r.map(v => z.n.r.s * (z.lim - v)));
z.far = (1 - z.on) * Math.max(0, ...H.flat().map(v => -v)) * 1.01;
const K = H.map(r => r.map(v => v + z.far)),
out = Array(59).fill(-1);
z.edge = contour(K, 0, at);
z.area = contour([out, ...K.map(r => [-1, ...r, -1]), out], 0, (i, j) => at(i - 1, j - 1)).map(c => c.c);
z.h = p => z.n.r.s * (z.lim - z.n.r.f(...p)) + z.far;
}
const G = g.goal,
val = p => (G ? (G.low ? -1 : 1) * G.f(...p) : 0),
tol = S.map(z => 1e-7 * (Math.abs(z.lim) + 1));
let c = [(x[1] + x[2]) / 2, (y[1] + y[2]) / 2],
w = [(x[2] - x[1]) / 2, (y[2] - y[1]) / 2],
best = null,
worst = 1e99;
const all = [];
for (let k = 0; k < (G ? 12 : 1); k++) {
const c0 = c,
m = k ? 7 : 24;
for (let i = -m; i <= m; i++)
for (let j = -m; j <= m; j++) {
const p = [clamp(c0[0] + (i / m) * w[0], x[1], x[2]), clamp(c0[1] + (j / m) * w[1], y[1], y[2])];
if (S.some((z, i) => z.h(p) < -tol[i])) continue;
const v = val(p);
if (!k) all.push(p), (worst = Math.min(worst, v));
if (!best || v > best.v) best = { v, p };
}
if (!best) break;
c = best.p;
w = w.map(v => v * (k ? 0.62 : 0.15));
}
const mid = all.length > 30 ? [0, 1].map(i => mean(all.map(p => p[i]))) : null,
fit = p => p[0] >= x[1] && p[0] <= x[2] && p[1] >= y[1] && p[1] <= y[2] && S.every((z, i) => z.h(p) >= -tol[i]);
if (G && mid && fit(mid)) {
const L = [x[2] - x[1], y[2] - y[1]];
for (let k = 0, a0 = 0, wa = Math.PI; k < 10; k++, wa *= 0.2)
for (let i = -12, c = a0; i <= 12; i++) {
const a = c + (i / 12) * wa,
at = r => [mid[0] + r * L[0] * Math.cos(a), mid[1] + r * L[1] * Math.sin(a)];
let [lo, hi] = [0, 1.5];
for (let n = 0; n < 28; n++) fit(at((lo + hi) / 2)) ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
const p = at(lo), v = val(p);
if (!k && i === -12) L.top = -1e99;
if (v > L.top) (L.top = v), (a0 = a);
if (v > best.v) best = { v, p };
}
}
return (o.memo = { key, S, best, worst, mid, sign: G && G.low ? -1 : 1 });
},
reads(o, t) {
const { best: b, worst, sign } = Zone.now(o, t),
v = b ? b.v : NaN;
return { [o.g.goal.name]: sign * lerp(worst, v, clamp(V(o, "goal", t))), 最优值: sign * v, 最优x: b ? b.p[0] : NaN, 最优y: b ? b.p[1] : NaN };
},
fits: (Z, p) => Z.S.every(z => z.h(p) >= -1e-9),
box(o, key, t) {
const g = o.g,
Z = Zone.now(o, t),
z = Z.S.find(z => z.n.k === key),
around = P => P.length && LE.union(P.map(p => ({ x: p[0], y: p[1], w: 4, h: 4 })));
if (z) return around(z.area.flat()) || { x: 0, y: 0, w: 60, h: 60 };
if (key === "best" && g.goal) return Z.best ? { x: g.X(Z.best.p[0]), y: g.Y(Z.best.p[1]), w: 40, h: 40 } : { x: 0, y: 0, w: 60, h: 60 };
return key === "all" ? { x: Z.mid ? g.X(Z.mid[0]) : 0, y: Z.mid ? g.Y(Z.mid[1]) : 0, w: 150, h: 110 } : null;
},
draw(q, o, t, a) {
const g = o.g,
{ B, goal: G, X, Y } = g,
Z = Zone.now(o, t),
ctx = q.c,
p = late(a),
ha = LE.hot(o, t, "all"),
road = A => {
ctx.beginPath();
for (const c of A) c.forEach((v, i) => (i ? ctx.lineTo(...v) : ctx.moveTo(...v)));
},
tags = [];
for (const z of Z.S) {
const h = LE.hot(o, t, z.n.k);
for (const c of z.area) q.fill(c, { c: h.u > 0.5 ? q.col("key", "soft") : q.col("ink", "soft"), a: (0.42 + 0.3 * h.u) * p * clamp(z.on * 4) });
}
if (Z.best) {
ctx.save();
for (const z of Z.S) road(z.area), ctx.clip("evenodd");
q.fill([[B.x0, B.y1], [B.x1, B.y1], [B.x1, B.y0], [B.x0, B.y0]], { c: q.col("ok", "soft"), a: p });
for (const z of Z.S) for (const c of z.area) q.line(c.concat(c.slice(0, 2)), { c: "ok", w: 11 + 5 * ha.u, a: p, rough: 0 });
ctx.restore();
}
for (const z of Z.S) {
const h = LE.hot(o, t, z.n.k),
c = h.u > 0.5 ? h.c : "ink";
for (const e of z.edge) q.line(e.close ? e.c.concat(e.c.slice(0, 2)) : e.c, { c, w: 3.5 + 2 * h.u, p: clamp(a * 1.6 - 0.4), a: clamp(z.on * 3), rough: 0.3 });
}
const k = G ? clamp(V(o, "goal", t)) : 0;
if (!Z.best) Z.say = ["没有一处能全满足", "bad"];
else if (Z.mid && !(k > 0)) q.text("都满足", X(Z.mid[0]), Y(Z.mid[1]), { s: 28, c: "ok", p });
if (G && Z.best) {
const v = lerp(Z.worst, Z.best.v, k),
hb = LE.hot(o, t, "best"),
[bx, by] = [X(Z.best.p[0]), Y(Z.best.p[1])],
end = clamp(k * 8 - 7) * p;
if (k > 0) for (const e of contour(G.Z, Z.sign * v, (i, j) => [lerp(B.x0, B.x1, i / 56), lerp(B.y0, B.y1, j / 38)])) q.line(e.c, { c: "flow", w: 6 + 2 * hb.u, a: clamp(k * 6) * p, rough: 0 });
if (end > 0) {
const s = `(${num(Z.best.p[0])}, ${num(Z.best.p[1])})`,
w = wide(s, 28) / 2 + 26;
disc(q, bx, by, 13, "key", end);
q.tag(s, clamp(bx + w * 0.8, B.x0 + w, B.x1 - w), Math.max(B.y1 + 26, by - 44), { c: "key", p: end });
}
Z.say = k > 0 && [`${G.name} ${num(Z.sign * v)}${k > 0.99 ? (G.low ? "，最少了" : "，到顶了") : ""}`, "flow", hb];
}
for (const z of Z.S) {
const L = z.edge.flatMap(e => e.c);
if (!L.length || z.on < 0.3) continue;
const h = LE.hot(o, t, z.n.k),
w = wide(z.n.k, 28);
const spots = [0.12, 0.3, 0.5, 0.7, 0.88].flatMap(f => {
const i = clamp(Math.round(f * (L.length - 1)), 1, L.length - 2),
[m, n] = [L[i - 1], L[i + 1] || L[i]],
d = Math.hypot(n[0] - m[0], n[1] - m[1]) || 1,
u = [-(n[1] - m[1]) / d, (n[0] - m[0]) / d];
return [1, -1].map(s => ({ x: L[i][0] + s * u[0] * (w / 2 + 14), y: L[i][1] + s * u[1] * 30, w: w + 10, h: 40 }));
});
const inB = r => 80 * (Math.max(0, r.x + r.w / 2 - B.x1) + Math.max(0, B.x0 + 8 - r.x + r.w / 2) + Math.max(0, r.y + 22 - B.y0) + Math.max(0, B.y1 + 16 - r.y)),
back = r => [(r.x - B.x0) / (B.x1 - B.x0), (r.y - B.y0) / (B.y1 - B.y0)].map((u, i) => lerp((i ? g.y : g.x)[1], (i ? g.y : g.x)[2], u)),
at = least(spots, r => inB(r) + tags.reduce((a, b) => a + over(r, b), 0) + (z.h(back(r)) > 0 ? 1500 : 0));
tags.push(at);
q.text(z.n.k, at.x, at.y, { s: 28, c: h.u > 0.5 ? h.c : "ink", halo: 7, p, a: clamp(z.on * 2 - 0.6) });
}
return Z;
},
tell(o, t) {
const Z = Zone.now(o, t),
G = o.g.goal;
return `；要满足 ${Z.S.filter(z => z.on > 0.5).map(z => `${z.n.k}（${o.spec.regions[z.n.k]}${z.n.r.fix && z.lim !== z.n.r.lim ? `，右边改成了 ${num(z.lim)}` : ""}）`).join("、")}${!Z.best ? "，没有一处能全满足" : G ? `；${G.name}最${G.low ? "少" : "多"} ${num(Z.sign * Z.best.v)}，在 (${Z.best.p.map(v => num(v)).join(", ")})` : ""}`;
},
check(o, say) {
const s = o.spec,
g = o.g;
for (const n of g.N) if (!n.r) say("error", `区域“${n.k}”的不等式“${s.regions[n.k]}”看不懂：用 x 和 y 写，中间一个 <= 或 >=，像 "3*x + 2*y <= 12"`);
else if (!Zone.box(o, n.k, -1).w || !Zone.now(o, 1e9).S.some(z => z.n === n && (z.edge.length || z.far))) say("warn", `“${n.k}”的边界不在图里：x、y 的范围要把它框进来`);
if (s.goal && !g.goal) say("error", `goal 的算式看不懂：写成 "5*x + 4*y"，或者 { "赚的钱": "5*x + 4*y" }`);
if (s.goal && !g.N.length) say("error", "goal 要配着 regions 用：没有限制，就没有最好的那个角");
if (g.zones.length && !Zone.now(o, -1).best) say("warn", "这几条不等式没有一处能同时满足：要是故意的就留着，不是就改数");
if (g.N.length > 4) say("warn", `${g.N.length} 片区域叠在一起看不清：留四片以内`);
},
};
const ONE = [1, 0, 0, 1],
mul = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]],
app = (M, v) => [M[0] * v[0] + M[1] * v[1], M[2] * v[0] + M[3] * v[1]],
det = M => M[0] * M[3] - M[1] * M[2],
inv = M => {
const d = Math.abs(det(M)) < 1e-3 ? 1e-3 : det(M);
return [M[3] / d, -M[1] / d, -M[2] / d, M[0] / d];
};
const bend = (M, u) => {
if (u >= 1) return M;
const tr = M[0] + M[3],
turn = det(M) > 1e-9 && (tr < 0 || tr * tr < 4 * det(M) - 1e-9),
th = turn ? Math.atan2(M[2] - M[1], tr) : 0,
rot = a => [Math.cos(a), -Math.sin(a), Math.sin(a), Math.cos(a)];
return mul(rot(th * u), mul(rot(-th), M).map((v, i) => lerp(ONE[i], v, u)));
};
const eigen = ([a, b, c, d]) => {
const h = (a + d) / 2,
s = h * h - (a * d - b * c);
if (s < -1e-9 || (Math.abs(b) + Math.abs(c) < 1e-9 && Math.abs(a - d) < 1e-9)) return [];
return (s < 1e-9 ? [h] : [h + Math.sqrt(s), h - Math.sqrt(s)]).map(l => {
const v = Math.abs(b) > 1e-9 ? [b, l - a] : Math.abs(c) > 1e-9 ? [l - d, c] : Math.abs(l - a) < 1e-9 ? [1, 0] : [0, 1],
n = Math.hypot(...v) * (v[0] < -1e-9 || (v[0] < 1e-9 && v[1] < 0) ? -1 : 1);
return [l, [v[0] / n, v[1] / n]];
});
};
const fit = (B, x0, x1, y0, y1) => {
const [W, H, cx, cy] = [B.x1 - B.x0, B.y0 - B.y1, (x0 + x1) / 2, (y0 + y1) / 2],
k = Math.min(W / (x1 - x0), H / (y1 - y0));
return { k, x: v => (B.x0 + B.x1) / 2 + (v - cx) * k, y: v => (B.y0 + B.y1) / 2 - (v - cy) * k, far: Math.max(Math.abs(cx) + W / 2 / k, Math.abs(cy) + H / 2 / k) };
};
const Force = {
now(o, g) {
const { L, one } = o.g,
s = o.spec,
val = p => [Math.cos(g(p.k + ".turn") * RAD) * g(p.k + ".len"), Math.sin(g(p.k + ".turn") * RAD) * g(p.k + ".len")],
th = g("slope") * RAD,
u = [Math.cos(th), Math.sin(th)],
n = [-u[1], u[0]],
F = one ? val(one) : [0, 0],
A = F[0] * u[0] + F[1] * u[1],
N = F[0] * n[0] + F[1] * n[1],
size = Math.hypot(...F),
hold = Math.max(0, -N) * g("grip"),
go = one && s.grip != null ? step(0, 0.3 * size, Math.abs(A) - hold) : 0,
slid = u.map(v => v * Math.sign(A) * go * size * 0.45),
add = o.g.add.map(k => L.find(p => p.k === k)).filter(Boolean),
sum = [0, 0],
chain = add.map(p => {
const v = val(p),
at = sum.slice();
sum[0] += v[0];
sum[1] += v[1];
return { p, v, at };
}),
c = one && fin(one.from, 2) ? one.from : [0, 0],
z0 = add[0] && fin(add[0].from, 2) ? add[0].from : [0, 0],
reach = chain.map(e => e.at).concat([sum]).map(v => [v[0] + z0[0], v[1] + z0[1]]);
if (s.slope != null || one) reach.push([c[0] - 0.8 * size, c[1] - 1.1 * size], [c[0] + 0.8 * size, c[1] + 0.6 * size]);
return { u, n, F, A, N, hold, go, slid, add, chain, sum, z0, c, reach, size };
},
parts: o => (o.g.one ? ["along", "into"] : []).concat(o.spec.add ? "sum" : [], o.spec.grip != null ? "hold" : [], o.spec.slope != null ? ["body", "ramp"] : []),
size: (o, v) => `${num(typeof v === "number" ? Math.abs(v) : Math.hypot(...v), 1)}${o.spec.unit ? " " + o.spec.unit : ""}`,
box(o, key, S) {
const F = S.F,
at = key === "sum" ? F.z0.map((v, i) => v + F.sum[i] / 2) : [0, 1].map(i => F.c[i] + F.slid[i] + (key === "along" ? F.A * F.u[i] : key === "into" ? F.N * F.n[i] : 0) / 2),
r = key === "ramp" ? 300 : key === "body" ? 110 : 90,
[x, y] = Vec.px(o, at);
return { x, y: y + (key === "ramp" ? 80 : 0), w: r, h: r };
},
ruler(o, i = o.g.corner || 0) {
const { B, R } = o.g,
st = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(v => v * R.k > 54) || 1000,
s = `一格 ${st}${o.spec.unit ? " " + o.spec.unit : ""}`,
w = wide(s, 24);
return { st, s, w: w + 16, h: 30, x: i % 2 ? B.x1 - 10 - w / 2 : B.x0 + 10 + w / 2, y: i > 1 ? B.y1 + 18 : B.y0 - 18 };
},
ramp(o, F) {
const { B } = o.g,
[x, y] = Vec.px(o, F.c),
u = [F.u[0], -F.u[1]],
n = [F.n[0], -F.n[1]],
on = (d, h) => [x + u[0] * d + n[0] * h, y + u[1] * d + n[1] * h],
W = Math.min(B.x1 - B.x0, (B.y0 - B.y1) * 1.7) * 0.36,
lo = on(-W * 1.05, -46),
hi = on(W * 0.9, -46),
yb = Math.max(lo[1], hi[1]),
up = F.u[1] >= 0,
foot = up ? lo : hi,
gap = Math.abs(Vec.px(o, F.c.map((v, i) => v + F.slid[i]))[0] - foot[0]),
r = clamp(gap * 0.36, 34, 84),
at = clamp(gap * 0.56, 62, 128);
return { on, lo, hi, yb, foot, r, deg: { x: foot[0] + (up ? at : -at), y: yb - 20, w: 64, h: 30 } };
},
marks(o, S, g) {
const F = S.F,
X = v => Vec.px(o, v),
plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k],
su = o.g.one ? clamp(g("split")) : 0,
au = F.add.length ? clamp(g("add")) : 0,
L = [],
put = (id, s, z, c, side, tint, on) => Math.hypot(...c) * o.g.R.k < 6 || L.push({ id, s, z: X(z), x: X(plus(z, c)), ang: Math.atan2(c[1], c[0]), side, tint, on });
if (su > 0) {
const z = plus(F.c, F.slid),
real = Math.min(F.hold, Math.abs(F.A)),
c1 = F.u.map(v => v * F.A),
c2 = F.n.map(v => v * F.N);
put("along", `沿着斜面 ${Force.size(o, c1)}`, z, c1, F.A < 0 ? -0.6 : 0.6, "bad", late(su));
put("into", `压着斜面 ${Force.size(o, c2)}`, z, c2, 0.6, "flow", late(su));
if (o.spec.grip != null) put("hold", `摩擦 ${Force.size(o, real)}`, plus(z, F.n, -46 / o.g.R.k), F.u.map(v => -Math.sign(F.A) * real * v), F.A < 0 ? -0.7 : 0.7, "ok", late(su));
}
if (au > 0) {
const m = Math.max(...F.chain.map(e => Math.hypot(...e.v)), 1e-9),
v0 = F.chain[0].v,
l0 = Math.hypot(...v0) || 1,
thin = F.chain.every(e => Math.abs(e.v[0] * v0[1] - e.v[1] * v0[0]) < 0.02 * m * m),
lane = (pt, d) => (thin ? [pt[0] + (v0[1] / l0) * d, pt[1] + (v0[0] / l0) * d] : pt),
mid = X(plus(F.z0, F.sum, 0.5)),
word = Vec.word(o, o.g.sum, F.sum),
off = 80 + (Math.abs(v0[1]) / l0) * (wide(word, 28) / 2 - 18);
S.thin = { thin, lane };
if (Math.hypot(...F.sum) > 1e-3 * m)
L.push({ id: "sum", s: word, z: lane(X(F.z0), 40), x: lane(X(plus(F.z0, F.sum)), 40), ang: Math.atan2(F.sum[1], F.sum[0]), side: 0.5, tint: "key", on: late(ease.io(clamp((au - 0.5) / 0.5))), fix: thin && { x: lane(mid, off)[0], y: lane(mid, off)[1] } });
}
return L;
},
under(q, o, t, a, S) {
const { B, R } = o.g,
F = S.F,
p = ease.io(clamp(a * 1.4));
if (o.spec.slope == null) {
const u = Force.ruler(o),
[x0, y0] = Vec.px(o, F.z0),
G = u.st * R.k;
for (let x = x0 - Math.floor((x0 - B.x0) / G) * G; x <= B.x1; x += G) q.line([[x, B.y0], [x, B.y1]], { c: "lead", w: 1.6, a: 0.7, p, rough: 0 });
for (let y = y0 - Math.floor((y0 - B.y1) / G) * G; y <= B.y0; y += G) q.line([[B.x0, y], [B.x1, y]], { c: "lead", w: 1.6, a: 0.7, p, rough: 0 });
return q.text(u.s, u.x, u.y, { s: 24, c: "mute", halo: 6, p: late(a) });
}
const { on, lo, hi, yb, foot, r: bow, deg: tag } = Force.ramp(o, F),
r = 46,
h = LE.hot(o, t, "ramp"),
deg = V(o, "slope", t);
const E = Pen.poly([[lo[0], yb + 5], lo, hi, [hi[0], yb + 5]].filter((v, i, L) => !i || Math.hypot(v[0] - L[i - 1][0], v[1] - L[i - 1][1]) > 6));
q.fill(E, { c: q.col(h.u > 0.5 ? "key" : "ink", "soft"), a: late(a) });
loop(q, E, { w: 5, p, rough: 0.5 });
if (Math.abs(deg) > 2) {
const arc = Array.from({ length: 13 }, (_, i) => ((deg > 0 ? 0 : Math.PI) + (deg * RAD * i) / 12)).map(k => [foot[0] + bow * Math.cos(k), foot[1] - bow * Math.sin(k)]);
q.line(arc, { c: "mute", w: 4, p: late(a), rough: 0 });
}
q.text(`${num(deg, 1)}°`, tag.x, tag.y, { s: 28, c: h.u > 0.5 ? "key" : "ink", p: late(a), halo: 6 });
const d = (F.slid[0] * F.u[0] + F.slid[1] * F.u[1]) * R.k,
hb = LE.hot(o, t, "body"),
K = Pen.poly([on(d - r, r), on(d + r, r), on(d + r, -r), on(d - r, -r)], 12);
q.fill(K, { c: hb.u > 0.5 ? q.col("key", "soft") : "card", a: late(a) });
loop(q, K, { c: hb.u > 0.5 ? "key" : "ink", w: 5, p, rough: 0.5 });
},
over(q, o, t, a, S) {
const { one } = o.g,
F = S.F,
s = o.spec,
X = v => Vec.px(o, v),
hot = k => LE.hot(o, t, k),
su = one ? clamp(V(o, "split", t)) : 0,
au = F.add.length ? clamp(V(o, "add", t)) : 0,
L = [],
plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
if (su > 0) {
const z = plus(F.c, F.slid),
tip = plus(z, F.F),
c1 = [F.u[0] * F.A, F.u[1] * F.A],
c2 = [F.n[0] * F.N, F.n[1] * F.N];
for (const [c, k] of [[c1, "along"], [c2, "into"]]) {
const h = hot(k),
e = plus(z, c),
col = k === "along" ? "bad" : "flow";
q.line([X(tip), X(e)], { c: "mute", w: 3, dash: [8, 9], p: clamp(su * 2), rough: 0 });
if (Math.hypot(...c) * o.g.R.k < 6) continue;
q.arrow([X(z), X(plus(z, c, 0.5)), X(e)], { c: col, w: 8 + 3 * h.u, p: clamp(su * 2 - 0.7), hs: 26, rough: 0 });
}
if (s.grip != null) {
const real = Math.min(F.hold, Math.abs(F.A)),
c = plus([0, 0], F.u, -Math.sign(F.A) * real),
b = plus(z, F.n, -46 / o.g.R.k);
if (real * o.g.R.k > 6) q.arrow([X(b), X(plus(b, c, 0.5)), X(plus(b, c))], { c: "ok", w: 8 + 3 * hot("hold").u, p: late(su), hs: 26, rough: 0 });
L.push([`摩擦最多 ${Force.size(o, F.hold)}，${Math.abs(F.A) > F.hold + 1e-9 ? "拉不住，滑下去了" : "拉得住"}`, Math.abs(F.A) > F.hold + 1e-9 ? "bad" : "ok", hot("hold")]);
}
}
if (au > 0) {
const m = Math.max(...F.chain.map(e => Math.hypot(...e.v)), 1e-9),
{ thin, lane } = S.thin,
slide = ease.io(clamp(au / 0.6)),
grow = ease.io(clamp((au - 0.5) / 0.5)),
h = hot("sum");
F.chain.forEach((e, i) => {
if (!i) return;
const from = S.org(e.p),
z = from.map((v, k) => lerp(v, F.z0[k] + e.at[k], slide));
q.arrow([z, plus(z, e.v, 0.5), plus(z, e.v)].map(v => lane(X(v), 16 * slide)), { c: "mute", w: 5, p: clamp(slide * 5), dash: [12, 9], hs: 22, rough: 0 });
});
if (!thin && F.chain.length === 2) q.line([X(plus(F.z0, F.chain[1].v)), X(plus(F.z0, F.sum))], { c: "mute", w: 3, dash: [8, 9], p: clamp(slide * 2 - 1), rough: 0 });
const big = Math.hypot(...F.sum),
E = [0, 0.5, 1].map(k => lane(X(plus(F.z0, F.sum, k)), thin ? 40 : 0));
if (big * o.g.R.k > 12 && grow > 0.03) q.arrow(E, { c: "key", w: 10 + 3 * h.u, p: grow, hs: 30, rough: 0 });
if (big <= 1e-3 * m && grow > 0.5) L.push([`正好抵消，${o.g.sum} 0`, "key", h]);
}
return L;
},
reads: (o, F) => Object.assign(
o.g.one ? { 沿斜面: Math.abs(F.A), 压斜面: Math.abs(F.N) } : {},
o.g.one && o.spec.grip != null ? { 摩擦: Math.min(F.hold, Math.abs(F.A)), 最大摩擦: F.hold } : {},
F.add.length ? { 合力: Math.hypot(...F.sum), [o.g.sum]: Math.hypot(...F.sum), [o.g.sum + ".x"]: F.sum[0], [o.g.sum + ".y"]: F.sum[1] } : {},
),
tell: (o, S) => `${o.g.one ? `；斜面 ${num(Math.atan2(S.F.u[1], S.F.u[0]) / RAD, 1)} 度，${o.g.one.k}沿着斜面 ${Force.size(o, S.F.A)}，压着斜面 ${Force.size(o, S.F.N)}` : ""}${o.g.one && o.spec.grip != null ? `，摩擦最多 ${Force.size(o, S.F.hold)}` : ""}${S.F.add.length ? `；${S.F.add.map(p => p.k).join("加")}${o.g.sum === "合力" ? "的" : "，"}${Vec.word(o, o.g.sum, S.F.sum)}` : ""}`,
check(o, say) {
const s = o.spec,
g = o.g,
has = `有的是：${g.L.map(p => p.k).join("、")}`;
for (const p of g.L) if (p.from && !fin(p.from, 2)) say("error", `${p.k} 的 from 要写成两个数：{ "to": [0, -3], "from": [1, 1] }`);
if (s.add && !(g.add.length > 1 && g.add.every(k => g.L.some(p => p.k === k && !p.dot)))) say("error", `add 要写两个以上向量的名字：["降价", "加服务"]，要给结果起名就写 { "两招一起": ["降价", "加服务"] }；${has}`);
if (s.split && (!g.one || !fin([s.split[g.one.k]]) || keys(s.split).length > 1)) say("error", `split 写成 { "重力": 30 }：把哪一根，按几度的斜面拆，一次拆一根；${has}`);
if (s.slope != null && !g.one) say("error", 'slope 画斜坡，要配着 split 用："split": { "重力": 30 }');
if (s.slope != null && g.one && s.split[g.one.k] !== s.slope) say("warn", `slope 写的是 ${s.slope} 度，split 里是 ${s.split[g.one.k]} 度：按 slope 的算，两处写成一样`);
if (s.grip != null && !g.one) say("error", "grip 是斜面的摩擦系数，要配着 split 用");
},
};
const Vec = {
make(s) {
const L = keys(s.vectors).map(k => Object.assign({ k }, spotOf(s.vectors[k]))).concat(keys(s.points).map(k => Object.assign({ k, dot: true }, spotOf(s.points[k])))),
M = Array.isArray(s.to) && s.to.length === 2 && s.to.every(r => fin(r, 2)) ? s.to.flat() : null,
one = keys(s.split)[0],
named = [s.x, s.y].some(v => { const n = Array.isArray(v) ? v[0] : v; return typeof n === "string" && n; }),
[sum, add] = Array.isArray(s.add) ? ["", s.add] : keys(s.add).length ? [keys(s.add)[0], [].concat(s.add[keys(s.add)[0]])] : ["", []],
force = !s.to && (s.slope != null || !!s.add || !!s.split || L.some(p => p.from)),
how = ["xy", "size", "name"].includes(s.label) ? s.label : force && (!named || s.split || s.slope != null) ? "size" : "xy",
g = room(s, s.to ? 1240 : 1060, 640, { side: s.to ? 250 : 0 }),
props = force ? { add: 0, split: 0, slope: +(s.slope != null ? s.slope : one && s.split[one]) || 0, grip: +s.grip || 0 } : {};
if (s.to) g.B.y1 -= 46;
for (const p of L) Object.assign(props, p.dot ? { [p.k + ".x"]: p.at[0], [p.k + ".y"]: p.at[1] } : { [p.k + ".turn"]: Math.atan2(p.at[1], p.at[0]) / RAD, [p.k + ".len"]: Math.hypot(...p.at) }, { [p.k + ".on"]: 1 });
if (s.to) Object.assign(props, { go: 0, view: s.view === "axes" ? 1 : 0, "square.on": 1, "circle.on": 1, "eigen.on": s.eigen ? 1 : 0 }, Object.fromEntries("abcd".split("").map((n, i) => ["to." + n, (M || ONE)[i]])));
return Object.assign(g, { L, M, force, how, add, sum: sum || (how === "size" ? "合力" : "合起来"), axes: !force || (s.slope == null && (named || how === "xy")), pick: {}, one: L.find(p => p.k === one), R: fit(g.B, -3, 3, -2, 2), keep: ["view"], props });
},
now(o, g) {
const go = o.spec.to ? clamp(g("go")) : 0,
T = o.spec.to ? ["a", "b", "c", "d"].map(n => g("to." + n)) : ONE,
M = go ? bend(T, go) : ONE,
view = o.spec.to ? clamp(g("view")) : 0,
D = view && go ? bend(inv(M), view) : ONE,
F = o.g.force ? Force.now(o, g) : null;
return { F, org: p => [0, 1].map(i => (F && fin(p.from, 2) ? p.from[i] : 0) + (F ? F.slid[i] : 0)), T, M, D, A: mul(D, M), go, view, at: Object.fromEntries(o.g.L.map(p => [p.k, p.dot ? [g(p.k + ".x"), g(p.k + ".y")] : [Math.cos(g(p.k + ".turn") * RAD) * g(p.k + ".len"), Math.sin(g(p.k + ".turn") * RAD) * g(p.k + ".len")]])) };
},
prepare(o, film) {
if (o.g.set) return;
o.g.set = !!film.ready;
const P = [[0, 0]],
range = v => (Array.isArray(v) && v[2] > v[1] ? [v[1], v[2]] : null);
for (const g of looks(o, film)) {
const S = Vec.now(o, g);
for (const p of o.g.L) for (const f of [0, 1]) P.push(app(S.A, S.at[p.k]).map((v, i) => v * f + S.org(p)[i]));
if (S.F) P.push(...S.F.reach);
if (o.spec.to) for (const a of [[1, 1], [1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) P.push(app(S.A, a));
}
const [x, y] = [0, 1].map(i => {
const L = P.map(p => p[i]),
a = Math.min(...L),
b = Math.max(...L),
d = Math.max(0.4, (b - a) * (i || o.g.w > 800 ? 0.14 : 0.26));
return range(i ? o.spec.y : o.spec.x) || [a - d, b + d];
});
o.g.R = fit(o.g.B, ...x, ...y);
Vec.settle(o, looks(o, film));
},
word: (o, w, v, dot) => w + (o.g.how === "name" ? "" : o.g.how === "size" && !dot ? " " + Force.size(o, v) : ` (${num(v[0])}, ${num(v[1])})`),
marks(o, S, g) {
const X = v => Vec.px(o, v),
A = o.g.L.map(p => ({ id: p.k, p, dot: p.dot, v: app(S.A, S.at[p.k]), n: app(S.M, S.at[p.k]), z: X(S.org(p)), on: g(p.k + ".on") }));
A.forEach((e, i) => {
const { p, v, z } = e,
near = A.filter(b => b !== e && b.on > 0.5 && !(b.z[0] - z[0]) && !(b.z[1] - z[1])).map(b => Math.atan2(b.v[0] * v[1] - b.v[1] * v[0], b.v[0] * v[0] + b.v[1] * v[1])).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
e.side = S.F && p === o.g.one ? Math.sign(S.F.A || -1) * 0.5 : near == null ? 0.5 : near === 0 ? (i ? -1 : 1) : Math.sign(near) * lerp(1, 0.5, step(0.5, 1.4, Math.abs(near)));
e.x = X(v.map((n, i) => n + S.org(p)[i]));
e.ang = Math.atan2(v[1], v[0]);
e.s = Vec.word(o, p.t || p.k, e.n, p.dot);
});
return A.concat(S.F ? Force.marks(o, S, g) : []).map(e => Object.assign(e, { r: Vec.spot(o.g.B, e, o.g.pick[e.id]) }));
},
names(o, S) {
const { B } = o.g,
z = Vec.px(o, [0, 0]);
return [o.spec.x, o.spec.y].map((v, d) => {
const s = Array.isArray(v) ? v[0] : v,
w = s ? wide(s, 28) : 0;
return s && { s, d, x: d ? z[0] + 14 + w / 2 : B.x1 - 8 - w / 2, y: d ? B.y1 + 20 : z[1] - 24, w: w + 12, h: 32, v: 4 };
}).filter(Boolean);
},
settle(o, L) {
const g = o.g;
g.pick = {};
g.corner = 0;
const views = L.filter((_, i) => !(i % Math.ceil(L.length / 48))).map(f => {
const S = Vec.now(o, f),
K = Vec.marks(o, S, f).filter(e => e.on >= 0.5),
bars = g.axes ? Vec.names(o, S) : [],
run = (a, b, v) => {
const n = Math.min(60, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 13));
for (let i = 0; i < n; i++) bars.push({ x: lerp(a[0], b[0], i / n), y: lerp(a[1], b[1], i / n), w: 14, h: 14, v });
};
for (const e of K) {
bars.push({ x: e.x[0], y: e.x[1], w: e.dot ? 34 : 26, h: e.dot ? 34 : 26, v: 4 });
if (!e.dot) run(e.z, e.x, e.id === "sum" ? 2 : 1);
}
if (S.F && S.F.chain.length > 1 && f("add") > 0.5) {
const at = v => Vec.px(o, v.map((n, i) => n + S.F.z0[i]));
for (const e of S.F.chain.slice(1)) run(at(e.at), at(e.at.map((n, i) => n + e.v[i])), 0.6);
if (S.F.chain.length === 2) run(at(S.F.chain[1].v), at(S.F.sum), 0.6);
}
if (S.F && g.one && o.spec.slope != null) {
const [x, y] = Vec.px(o, S.org(g.one)),
z = Force.ramp(o, S.F);
bars.push({ x, y, w: 92, h: 92, v: 1 }, Object.assign({ v: 3 }, z.deg));
run(z.lo, z.hi, 1);
run([z.lo[0], z.yb], [z.hi[0], z.yb], 0.6);
}
return { K, bars };
}),
hit = (r, M, id) => M.bars.reduce((a, b) => a + over(r, b) * b.v, 0) + M.K.reduce((a, b) => (b.id === id ? a : a + 3 * over(r, Vec.spot(g.B, b, g.pick[b.id]))), 0),
cost = (id, c) => views.reduce((a, M) => (M.K.some(e => e.id === id) ? a + hit(Vec.spot(g.B, M.K.find(e => e.id === id), c), M, id) : a), c ? 300 + c[1] * 12 : 0),
ids = [...new Set(views.flatMap(M => M.K.filter(e => !e.fix).map(e => e.id)))];
for (let k = 0; k < 2; k++)
for (const id of ids) {
const sides = g.L.some(p => p.k === id && p.dot) ? [0, 0.65, 1.3, 1.95, 2.6, -0.65, -1.3, -1.95] : [0.5, -0.5, 1, -1, 1.5, -1.5, 0];
g.pick[id] = least([null, ...[0, 26].flatMap(far => sides.map(v => [v, far]))], c => cost(id, c));
}
if (g.force && !g.axes) g.corner = least([0, 1, 2, 3], i => views.reduce((a, M) => a + hit(Force.ruler(o, i), M), i * 10));
},
px: (o, v) => [o.g.R.x(v[0]), o.g.R.y(v[1])],
box(o, key, t) {
const g = o.g,
S = Vec.now(o, n => V(o, n, t)),
around = P => LE.union(P.map(v => Object.assign({ w: 24, h: 24 }, { x: g.R.x(v[0]), y: g.R.y(v[1]) }))),
p = g.L.find(p => p.k === key);
if (p) return around([1, 0].slice(p.dot ? 1 : 0).map(f => app(S.A, S.at[key]).map((v, i) => v * (p.dot ? 1 : f) + S.org(p)[i])));
if (g.force && Force.parts(o).includes(key)) return Force.box(o, key, S);
if (key === "angle" && Vec.pair(o)) return Object.assign(around([[0, 0]]), { w: 200, h: 200 });
const name = g.axes && Vec.names(o, S).find(e => e.s === key);
if (name) return { x: name.x, y: name.y, w: name.w, h: name.h };
if (!o.spec.to) return null;
if (key === "square") return around([[0, 0], [1, 0], [1, 1], [0, 1]].map(v => app(S.A, v)));
if (key === "mat") return Object.assign(g.low ? { x: -g.w / 4, y: (g.h - g.low) / 2 + 27 } : { x: g.w / 2 - g.side / 2, y: (g.B.y0 + g.B.y1) / 2 - 80 }, { w: 200, h: 130 });
return ["circle", "grid", "eigen"].includes(key) ? around([[1, 0], [-1, 0], [0, 1], [0, -1]].map(v => app(S.A, v))) : null;
},
plug(o, key, t) {
const S = Vec.now(o, n => V(o, n, t)),
F = S.F,
p = o.g.L.find(p => p.k === key && !p.dot),
at = (v, z) => Vec.px(o, [0, 1].map(i => z[i] + v[i]));
if (p) {
const [x, y] = at(app(S.A, S.at[key]), S.org(p));
return { x, y, w: 30, h: 30 };
}
if ((key === "angle" && !o.spec.to) || (key === "hold" && F)) return outlet(o.g, o.g.B.x1 + 4);
if (!F || !["along", "into", "sum"].includes(key)) return null;
const [x, y] = key === "sum" ? at(F.sum, F.z0) : at(key === "along" ? F.u.map(v => v * F.A) : F.n.map(v => v * F.N), [0, 1].map(i => F.c[i] + F.slid[i]));
return { x, y, w: 0, h: 0 };
},
reads(o, t) {
const S = Vec.now(o, n => V(o, n, t)),
L = Vec.pair(o),
R = {};
for (const p of o.g.L) app(S.M, S.at[p.k]).forEach((v, i) => (R[p.k + "." + "xy"[i]] = v));
if (L) {
const [u, v] = L.map(p => app(S.A, S.at[p.k])),
d = u[0] * v[0] + u[1] * v[1],
c = clamp(d / (Math.hypot(...u) * Math.hypot(...v) || 1), -1, 1);
Object.assign(R, { 夹角: Math.acos(c) / RAD, 余弦: c, 点积: d });
}
if (o.spec.to) R.行列式 = det(S.M);
return S.F ? Object.assign(R, Force.reads(o, S.F)) : R;
},
spots: o => o.g.L.map(p => p.k).concat(o.g.force ? Force.parts(o) : [], Vec.pair(o) ? "angle" : [], o.spec.to ? ["mat", "grid", "square", "circle", "eigen"] : [], o.g.axes ? [o.spec.x, o.spec.y].map(v => (Array.isArray(v) ? v[0] : v)).filter(v => typeof v === "string" && v) : []),
hears: s => keys(s.vectors).concat(keys(s.points), [s.x, s.y].map(v => (Array.isArray(v) ? v[0] : v)).filter(v => typeof v === "string" && v)).map(k => [k, k]).concat(s.angle ? [["夹角", "angle"], ["余弦", "angle"]] : [], s.to ? [["矩阵", "mat"], ["网格", "grid"], ["行列式", "square"], ["面积", "square"], ["单位圆", "circle"]] : [], s.eigen ? [["方向不变", "eigen"], ["特征", "eigen"]] : [], s.add ? [["合力", "sum"], ["合起来", "sum"]].concat(Array.isArray(s.add) ? [] : keys(s.add).slice(0, 1).map(k => [k, "sum"])) : [], s.split ? [["沿着斜面", "along"], ["压着斜面", "into"]] : [], s.grip != null ? [["摩擦", "hold"]] : [], s.slope != null ? [[s.body || "箱子", "body"], ["斜坡", "ramp"]] : []),
lights: (o, p) => ({ go: "grid", view: "grid", add: "sum", split: "along", slope: "ramp", grip: "hold" })[p] || (p.startsWith("to.") ? "mat" : undefined),
split(o, p, v) {
const n = nums(v),
q = o.g.L.find(q => q.k === p);
if (p === "to" && o.spec.to && n.length === 4) return n.map((v, i) => ["to." + "abcd"[i], v]);
const m = /^(.*)\.([xy])$/.exec(p),
r = m && o.g.L.find(q => q.k === m[1] && !q.dot);
if (r && n.length === 1) {
const at = [Math.cos, Math.sin].map(f => f(V(o, r.k + ".turn", 1e9) * RAD) * V(o, r.k + ".len", 1e9));
at[m[2] === "x" ? 0 : 1] = n[0];
return [[r.k + ".turn", Math.atan2(at[1], at[0]) / RAD], [r.k + ".len", Math.hypot(...at)]];
}
return q && n.length === 2 ? (q.dot || o.tr[p + ".x"] ? [[p + ".x", n[0]], [p + ".y", n[1]]] : [[p + ".turn", Math.atan2(n[1], n[0]) / RAD], [p + ".len", Math.hypot(...n)]]) : null;
},
sink(o, prop) {
const m = /^(.*)\.([xy])$/.exec(prop),
p = m && o.g.L.find(q => q.k === m[1] && !q.dot);
if (!p) return;
const [x, y, turn, len] = [".x", ".y", ".turn", ".len"].map(e => p.k + e);
o.tr[x] = new LE.Track(p.at[0]);
o.tr[y] = new LE.Track(p.at[1]);
o.tr[turn] = new LE.Fed(o.tr[turn], t => Math.atan2(V(o, y, t), V(o, x, t)) / RAD, `${x}、${y}`);
o.tr[len] = new LE.Fed(o.tr[len], t => Math.hypot(V(o, x, t), V(o, y, t)), `${x}、${y}`);
},
pair(o) {
const L = Array.isArray(o.spec.angle) ? o.spec.angle.map(k => o.g.L.find(p => p.k === k)) : [];
return L.length === 2 && L.every(Boolean) ? L : null;
},
spot(B, e, pick) {
const w = wide(e.s, 28) / 2 + 8,
[side, far] = pick || [e.side, 0],
d = e.ang + (side * Math.PI) / 2.6;
if (e.fix) return Object.assign({ w: 2 * w, h: 30 }, e.fix);
return { x: clamp(e.x[0] + Math.cos(d) * (w + 14 + far), B.x0 + w, B.x1 - w), y: clamp(e.x[1] - Math.sin(d) * (34 + far), B.y1 + 18, B.y0 - 18), w: 2 * w, h: 30 };
},
draw(q, o, t, a) {
const g = o.g,
{ B, R } = g,
s = o.spec,
S = Vec.now(o, n => V(o, n, t)),
X = v => Vec.px(o, v),
hot = (...k) => LE.hot(o, t, ...k),
p = ease.io(clamp(a * 1.4)),
st = [-1, 0, 1, 2, 3, 4, 5].flatMap(e => [1, 2, 5].map(m => +(m * 10 ** e).toFixed(1))).find(v => v * R.k >= Math.max(46, wide(num(Math.ceil(R.far / v) * v), 24) + 16)) || 1e6,
N = Math.min(26, Math.ceil(R.far / st) + 1),
cell = (T, c, w, al) => {
if (al > 0.01) for (let i = -N; i <= N; i++) for (const d of [0, 1]) q.line([-N, N].map(j => X(app(T, d ? [i * st, j * st] : [j * st, i * st]))), { c, w: i ? w : w * 1.9, a: al, p, rough: 0 });
};
const K = Vec.marks(o, S, n => V(o, n, t)),
A = K.filter(e => e.p);
const tw = Vec.pair(o);
let deg = 0,
tag = null;
if (tw) {
const [u, v] = tw.map(p => app(S.A, S.at[p.k])),
a0 = Math.atan2(u[1], u[0]),
turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]),
z = X([0, 0]),
on = (r, k) => [z[0] + r * Math.cos(a0 + k), z[1] - r * Math.sin(a0 + k)],
[x, y] = on(104, lerp(turn + (turn < 0 ? -0.34 : 0.34), turn / 2, step(0.62, 0.74, Math.abs(turn))));
deg = Math.abs(turn) / RAD;
tag = { x, y, w: 60, h: 30, z, arc: Array.from({ length: 25 }, (_, i) => on(64, (turn * i) / 24)) };
}
if (!g.axes) Force.under(q, o, t, a, S);
else inside(q, B, () => {
const h = hot("grid"),
D = det(S.M),
on = s.to ? 1 - S.view : 0;
cell(S.view > 0.5 ? S.A : S.D, "lead", 1.6, 0.8);
if (s.to) cell(S.view > 0.5 ? S.D : S.A, "flow", 2.4 + h.u, 0.55 + 0.3 * h.u);
for (const L of [[[-N * st, 0], [N * st, 0]], [[0, -N * st], [0, N * st]]]) q.line(L.map(v => X(app(S.D, v))), { w: 4, p, rough: 0 });
if (on > 0) {
const h = hot("square"),
E = Pen.poly([[0, 0], [1, 0], [1, 1], [0, 1]].map(v => X(app(S.A, v))), 3),
c = D < -1e-6 ? "bad" : "key",
v = V(o, "square.on", t) * on * late(a);
q.fill(E, { c: q.col(c, "soft"), a: 0.9 * v });
loop(q, E, { c: h.u > 0.5 ? c : "ink", w: 3 + 2 * h.u, a: v, rough: 0 });
loop(q, Array.from({ length: 60 }, (_, i) => X(app(S.A, [Math.cos(i * 6 * RAD), Math.sin(i * 6 * RAD)]))), { c: hot("circle").u > 0.5 ? "key" : "ink", w: 3.5, p: late(a) * V(o, "circle.on", t), a: on, rough: 0 });
}
for (let i = -N; i <= N; i++)
for (const d of [0, 1]) {
const [x, y] = X(app(S.D, d ? [0, i * st] : [i * st, 0]));
const free = 1 - clamp(Math.max(0, ...K.concat(tag ? { r: tag, on: 1 } : []).map(e => over(e.r, { x: d ? x - 30 : x, y: d ? y : y + 21, w: 40, h: 24 }) * e.on)) / 150);
if (i && free > 0 && Math.min(x - B.x0 - (d ? 12 + wide(num(i * st), 24) - 14 : 0), B.x1 - x, B.y0 - y - 24, y - B.y1) > 16) q.text(num(i * st), d ? x - 12 : x, d ? y : y + 21, { s: 24, wt: 600, c: "mute", al: d ? "right" : "center", halo: 5, a: late(a) * free });
}
for (const e of Vec.names(o, S)) {
const h = hot(e.s),
z = X([0, 0]);
if (h.u > 0) q.line([z, e.d ? [z[0], B.y1] : [B.x1, z[1]]], { c: h.c, w: 8, a: 0.8 * h.u, rough: 0 });
q.text(e.s, e.x, e.y, { s: 28, halo: 6, p: late(a), c: h.u > 0.5 ? h.c : "ink" });
}
});
const E = s.to ? eigen(S.T) : [],
eo = s.to ? V(o, "eigen.on", t) : 0;
if (eo > 0)
for (const [l, e] of E) {
const h = hot("eigen"),
v = X(app(S.D, e)),
z = X([0, 0]),
dx = v[0] - z[0],
dy = v[1] - z[1],
m = Math.min(dx > 0 ? (B.x1 - 44 - z[0]) / dx : dx < 0 ? (B.x0 + 44 - z[0]) / dx : 1e9, dy > 0 ? (B.y0 - 28 - z[1]) / dy : dy < 0 ? (B.y1 + 24 - z[1]) / dy : 1e9);
inside(q, B, () => q.line([-60, 60].map(u => X(app(S.D, [e[0] * u, e[1] * u]))), { c: "ok", w: 4 + 2 * h.u, dash: [14, 10], p: eo * late(a), rough: 0 }));
q.arrow([z, X(app(S.A, e))], { c: "ok", w: 6, p: eo * late(a), hs: 20, rough: 0 });
q.tag("×" + num(l), z[0] + dx * m, z[1] + dy * m, { c: "ok", s: 26, p: eo * late(a) });
}
if (tag) {
q.fill([tag.z].concat(tag.arc), { c: q.col("key", "soft"), a: late(a) });
q.line(tag.arc, { c: "key", w: 5 + 2 * hot("angle").u, p: late(a), rough: 0 });
q.text(Math.round(deg) + "°", tag.x, tag.y, { s: 28, c: "key", halo: 7, p: late(a) });
}
A.forEach((e, i) => {
const { p: it, x, z } = e,
h = hot(it.k),
c = (e.tint = h.u > 0.5 ? h.c : it.tint || "ink"),
f = clamp(a * 2.2 - 0.9 - 0.15 * i) * e.on;
if (it.dot) disc(q, ...x, 12, q.col(c), f);
else if (Math.hypot(x[0] - z[0], x[1] - z[1]) > 3) q.arrow([z, [(z[0] + x[0]) / 2, (z[1] + x[1]) / 2], x], { c, w: 7 + 2 * h.u, p: f, hs: 26, rough: 0 });
});
const more = S.F ? Force.over(q, o, t, a, S) : [];
for (const e of K) q.text(e.s, e.r.x, e.r.y, { s: 28, c: e.tint, halo: 8, p: (e.p ? late(a) : 1) * e.on });
if (!s.to) return read(q, B, [...more, tw && [`夹角 ${Math.round(deg)}°，余弦 ${Math.cos(deg * RAD).toFixed(2).replace("-0.00", "0.00")}`, "key", hot("angle")]], a);
const D = det(S.M),
flat = Math.abs(D) < 0.005,
c = flat || D < 0 ? "bad" : "key",
say = (h, str, z, c) => [h, (x, y) => q.text(str, x, y, { s: z, wt: z > 28 ? 800 : 600, c, p: late(a) })];
column(o, [
say(54, S.view > 0.5 ? "东西没动，轴在动" : "轴没动，东西在动", 26, "mute"),
[124, (x, y) => (kit.swash(q, x, y, 190, 110, hot("mat")), mat(q, x, y, [S.M.slice(0, 2), S.M.slice(2)], [], late(a)))],
[52, (x, y) => (kit.swash(q, x, y, 220, 46, hot("square")), q.text(`行列式 ${num(D)}`, x, y, { s: 32, wt: 800, c, p: late(a) }))],
say(48, flat ? "压扁了，面积没了" : D < 0 ? `翻面，面积 ${num(-D)} 倍` : Math.abs(D - 1) < 0.005 ? "面积没变" : `面积变成 ${num(D)} 倍`, 26, flat || D < 0 ? "bad" : "mute"),
tw && say(44, `夹角 ${Math.round(deg)}°，余弦 ${Math.cos(deg * RAD).toFixed(2)}`, 26, "key"),
eo > 0.5 && say(44, E.length ? "绿线上只伸缩，不拐弯" : "没有方向不变的线", 26, "ok"),
]);
},
tell(o, t) {
const S = Vec.now(o, n => V(o, n, t)),
L = Vec.pair(o);
return `${o.g.L.map(p => `${p.k} 的坐标 (${app(S.M, S.at[p.k]).map(v => num(v)).join(", ")})`).join("，")}${L ? `；${L[0].k}和${L[1].k}成一个夹角` : ""}${S.F ? Force.tell(o, S) : ""}${o.spec.to ? `；${S.view > 0.5 ? "转的是坐标轴" : "变的是图形"}，矩阵走到 [[${num(S.M[0])}, ${num(S.M[1])}], [${num(S.M[2])}, ${num(S.M[3])}]]，行列式 ${num(det(S.M))}` : ""}`;
},
check(o, say) {
const g = o.g,
s = o.spec;
proof(o, say, ["vectors", "points", "to", "view", "angle", "eigen", "x", "y", "add", "split", "slope", "grip", "body", "unit", "label"], g.L.map(p => p.k));
if (g.force) Force.check(o, say);
if (s.label != null && !["xy", "size", "name"].includes(s.label)) say("error", `label 写 "xy"（尖上写坐标）、"size"（写大小）或 "name"（只写名字），现在是“${s.label}”`);
for (const p of g.L) if (!p.ok) say("error", `${p.k} 要写成两个数：[1, 0]`);
else if (!p.dot && !Math.hypot(...p.at)) say("error", `${p.k} 是 [0, 0]，没有方向，画不出箭头`);
if (s.to && !g.M) say("error", "to 要写成两行两列：[[2, 1], [0, 1]]。第一列是 [1, 0] 要去的地方，第二列是 [0, 1] 要去的地方");
if (s.view && !["axes", "points"].includes(s.view)) say("error", 'view 写 "axes"（东西不动，转坐标轴）或 "points"（轴不动，东西动）');
if (s.angle && !Vec.pair(o)) say("error", `angle 要写两个向量的名字；有的是：${g.L.map(p => p.k).join("、")}`);
if (!s.to && (s.eigen || s.view)) say("error", 'eigen 和 view 要配着 to 用：先写 "to": [[2, 1], [0, 1]]');
if (g.M && o.tr.view.k.some(k => k.to > 0.5) && det(g.M) < 1e-6) say("error", `这个矩阵的行列式是 ${num(det(g.M))}，转坐标轴转不过去：换一个行列式大于 0 的`);
if (s.to && !o.tr.go.k.some(k => k.to > 0) && !(o._film.order || []).some(k => (k.drives || []).some(d => d.o === o && d.prop === "go"))) say("warn", '从头到尾没变过：写动作 "图.go 1"，或者一开始就写 "go": 1');
if (g.L.length > 5) say("warn", `${g.L.length} 个箭头挤在一个原点上，看不过来：留三个以内`);
},
};
const Hill = {
make(s) {
const f = formula(s.hill),
F = f || ((x, y) => x * x + y * y),
W = Object.assign({}, s.walk),
x = axisOf(s.x && s.x.length > 2 ? s.x : ["", -5, 5], []),
y = axisOf(s.y && s.y.length > 2 ? s.y : ["", -3, 3], []),
g = room(s, 1060, 660, { left: 34 + Math.max(...kit.ticks(y[1], y[2]).map(v => wide(num(v), 24))), foot: 88, right: 34 }),
B = even(g, x, y),
dx = x[2] - x[1],
dy = y[2] - y[1],
X = v => lerp(B.x0, B.x1, (v - x[1]) / dx),
Y = v => lerp(B.y0, B.y1, (v - y[1]) / dy),
n = 72,
m = Math.max(16, Math.round((n * (B.y0 - B.y1)) / (B.x1 - B.x0))),
Z = heights(F, [x[1], x[2]], [y[1], y[2]], n, m),
all = Z.flat().filter(isFinite),
lo = Math.min(...all),
hi = Math.max(...all),
j = Z.findIndex(r => r.includes(lo)),
low = { x: lerp(x[1], x[2], Z[j].indexOf(lo) / n), y: lerp(y[1], y[2], j / m) };
for (let d = dx / n; d > dx * 1e-6; d /= 2) for (const [a, b] of [[d, 0], [-d, 0], [0, d], [0, -d]]) while (F(low.x + a, low.y + b) < F(low.x, low.y) - 1e-12 && Math.abs(low.x + a - x[1] - dx / 2) < dx / 2 && Math.abs(low.y + b - y[1] - dy / 2) < dy / 2) (low.x += a), (low.y += b);
const from = fin(W.from, 2) ? W.from : null,
L = Array.from({ length: 8 }, (_, i) => lo + (hi - lo) * ((i + 0.6) / 8) ** 2).map(v => ({ v, C: contour(Z, v, (i, j) => [lerp(B.x0, B.x1, i / n), lerp(B.y0, B.y1, j / m)]) }));
return Object.assign(g, { f, F, W, x, y, X, Y, low, from, L, keep: ["x", "y"], props: Object.assign({ "slope.on": 0 }, from ? { done: 0, step: +W.step || 0.1, momentum: +(W.momentum || s.momentum) || 0 } : {}) });
},
slope: (F, p, d) => [(F(p[0] + d, p[1]) - F(p[0] - d, p[1])) / 2 / d, (F(p[0], p[1] + d) - F(p[0], p[1] - d)) / 2 / d],
trail(o, t) {
const { F, W, from, x } = o.g,
[r, m] = [V(o, "step", t), V(o, "momentum", t)],
key = r + "," + m;
if (o.memo && o.memo.key === key) return o.memo.P;
const P = [from];
let v = [0, 0];
for (let i = 0; i < clamp(+W.times || 20, 1, 300); i++) {
const s = Hill.slope(F, P[i], (x[2] - x[1]) * 1e-5);
v = [0, 1].map(k => m * v[k] - r * s[k]);
const z = [P[i][0] + v[0], P[i][1] + v[1]];
P.push(z.every(c => isFinite(c) && Math.abs(c) < 1e7) ? z : P[i]);
}
o.memo = { key, P };
return P;
},
now(o, t) {
if (!o.g.from) return null;
const P = Hill.trail(o, t),
n = clamp(V(o, "done", t), 0, P.length - 1),
i = Math.min(P.length - 2, Math.floor(n)),
at = [0, 1].map(k => lerp(P[i][k], P[i + 1][k], n - i));
return { P, n, i, at, h: o.g.F(...at), px: [o.g.X(at[0]), o.g.Y(at[1])], up: o.g.F(...at) > o.g.F(...o.g.from) * 1.02 + 1e-9 };
},
plug: (o, key) => (key === "ball" ? outlet(o.g) : null),
reads(o, t) {
const { F, low } = o.g,
S = Hill.now(o, t);
return Object.assign({ 谷底高度: F(low.x, low.y) }, S ? { 此刻高度: S.h, 此刻x: S.at[0], 此刻y: S.at[1] } : {});
},
box(o, key, t) {
const { B, low, X, Y, x, y } = o.g,
S = Hill.now(o, t),
dot = (a, b) => ({ x: clamp(a, B.x0, B.x1), y: clamp(b, B.y1, B.y0), w: 40, h: 40 }),
mid = { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, w: B.x1 - B.x0, h: B.y0 - B.y1 };
if (key === "low") return dot(X(low.x), Y(low.y));
if (S && (key === "ball" || key === "slope")) return dot(...S.px);
if (S && key === "start") return dot(X(S.P[0][0]), Y(S.P[0][1]));
if (key && key === x[0]) return Object.assign(mid, { y: B.y0 + 44, h: 84 });
if (key && key === y[0]) return Object.assign(mid, { x: B.x0 - 20, w: 90 });
return key === "lines" ? mid : null;
},
spots: o => ["low", "lines"].concat(o.g.from ? ["ball", "start", "slope"] : [], o.g.x[0] || [], o.g.y[0] || []),
hears: s => [["谷底", "low"], ["最低点", "low"], ["等高线", "lines"]].concat(s.walk ? [["起点", "start"], ["最陡", "slope"], ["此刻高度", "ball"]] : [], [s.x, s.y].filter(v => Array.isArray(v) && v[0]).map(v => [v[0], v[0]])),
lights: (o, p) => (/^(done|step|momentum)$/.test(p) ? "ball" : undefined),
draw(q, o, t, a) {
const g = o.g,
{ B, X, Y, low } = g,
hot = (...k) => LE.hot(o, t, ...k),
S = Hill.now(o, t),
hl = hot("lines"),
h = hot("low"),
z = [X(low.x), Y(low.y)],
c = h.u > 0.5 ? h.c : "ok",
left = g.from && g.from[0] > low.x;
inside(q, B, () =>
g.L.map((L, i) => [L, i]).reverse().forEach(([{ C }, i]) =>
C.forEach(({ c, close }) => {
const p = clamp(a * 2 - 0.2 - (7 - i) * 0.08);
if (close) q.fill(c, { c: q.col("mute", "soft"), a: 0.55 * p });
q.line(close ? c.concat(c.slice(0, 2)) : c, { c: hl.u > 0.5 ? "key" : "mute", w: lerp(4, 2.2, i / 7) + hl.u, p, rough: 0.5 });
}),
),
);
kit.axes(q, B, g.x, g.y, a);
for (const i of [2, 4, 6]) {
const L = g.L[i].C.flatMap(c => c.c).filter(p => p[0] > B.x0 + 46 && p[0] < B.x1 - 40),
p = L.length && least(L, p => 3 * Math.abs(p[1] - z[1]) + (left ? 1 : -1) * p[0]);
if (p && Math.abs(p[0] - z[0]) > 90) q.text(num(g.L[i].v), p[0], p[1], { s: 24, wt: 600, c: "mute", halo: 9, a: late(a) });
}
for (const d of [-1, 1]) q.line([[z[0] - 10, z[1] - 10 * d], [z[0] + 10, z[1] + 10 * d]], { c, w: 6 + 2 * h.u, p: late(a), rough: 0.4 });
q.text("谷底", z[0], z[1] + 34, { s: 28, c, halo: 8, p: late(a) });
if (S) {
const px = p => [X(clamp(p[0], -1e5, 1e5)), Y(clamp(p[1], -1e5, 1e5))],
far = S.px[0] < B.x0 || S.px[0] > B.x1 || S.px[1] < B.y1 || S.px[1] > B.y0,
s = px(g.from);
inside(q, B, () => {
for (let i = 0; i <= S.i && i < S.n; i++) {
q.line([px(S.P[i]), S.n < i + 1 ? S.px : px(S.P[i + 1])], { c: "key", w: 5, rough: 0 });
q.fill(Pen.oval(...px(S.P[i]), 6), { c: "ink" });
}
});
disc(q, ...s, 9, "card", late(a));
q.text("起点", s[0], s[1] + (s[1] - B.y1 > 60 ? -30 : 34), { s: 28, c: hot("start").u > 0.5 ? "key" : "ink", halo: 8, p: late(a) });
if (!far) {
const so = V(o, "slope.on", t),
G = Hill.slope(g.F, S.at, 1e-4),
v = [-G[0] * (X(1) - X(0)), G[1] * (Y(0) - Y(1))],
l = Math.hypot(...v);
if (so > 0 && l > 1e-6) {
q.line([S.px, z], { c: "ok", w: 4, dash: [9, 11], p: so, rough: 0 });
q.arrow([S.px, [S.px[0] + (v[0] / l) * 110, S.px[1] + (v[1] / l) * 110]], { c: "flow", w: 7, p: so, hs: 24, rough: 0 });
}
disc(q, ...S.px, 15 + 3 * hot("ball").u, "key", late(a));
} else q.tag(S.up ? "飞出去了" : "出了图", clamp(S.px[0], B.x0 + 90, B.x1 - 90), clamp(S.px[1], B.y1 + 34, B.y0 - 34), { c: "bad", p: late(a) });
}
read(q, { x1: g.w / 2 - 34, y1: B.y1 }, S ? [[`步子 ${num(V(o, "step", t), 3)}`], [`第 ${Math.round(S.n)} 步`], [`高 ${Math.abs(S.h) > 9999 ? "没边了" : num(S.h)}`, S.up ? "bad" : "key"]] : [], a);
},
tell(o, t) {
const S = Hill.now(o, t);
return `等高线图，高度是 ${o.spec.hill}，谷底在 (${num(o.g.low.x)}, ${num(o.g.low.y)})。${S ? `步子 ${num(V(o, "step", t), 3)}，走了 ${num(S.n, 1)} 步，到 (${num(S.at[0])}, ${num(S.at[1])})，高 ${num(S.h)}` : ""}`;
},
check(o, say) {
const g = o.g,
s = o.spec,
n = +g.W.times || 20;
proof(o, say, ["hill", "x", "y", "walk", "momentum"], []);
if (!g.f) say("error", `hill 的算式“${s.hill}”算不出数。用 x 和 y 写，像 "x^2 + 8*y^2"`);
for (const n of ["x", "y"]) kit.axisOk(s[n], say, n);
if (s.walk && !g.from) say("error", 'walk 要写从哪儿出发：{ "from": [4, 2], "step": 0.1, "times": 20 }');
if (!g.from) return;
if (g.from[0] < g.x[1] || g.from[0] > g.x[2] || g.from[1] < g.y[1] || g.from[1] > g.y[2]) say("error", `出发的地方 [${g.from}] 在图外面：x 从 ${g.x[1]} 到 ${g.x[2]}，y 从 ${g.y[1]} 到 ${g.y[2]}`);
if (o.tr.step.k.some(k => k.to <= 0)) say("error", "step 是步子多大，要大于 0");
if (o.tr.done.k.some(k => k.to > n)) say("warn", `done 拧到了 ${Math.max(...o.tr.done.k.map(k => k.to))}，可 walk 里 times 只有 ${n} 步：把 times 写大些`);
},
};
const MODES = { flat: Flat, vec: Vec, hill: Hill },
kind = s => (s.hill != null ? "hill" : s.vectors || s.to ? "vec" : "flat");
part("space", {
glow: true,
z: 1,
grow: 1.6,
inline: { w: 700, h: 500 },
tall: { w: 700, h: 780 },
pace: { press: 2.2, y: 2.2, line: 2, turn: 2.2, r: 2.2, go: 2.4, view: 2.4, done: 4.5, step: 2.2, goal: 2.4, add: 2.4, split: 2 },
make: s => Object.assign(MODES[kind(s)].make(s), { mode: kind(s), alias: called(MODES[kind(s)].hears(s)) }),
hears: s => MODES[kind(s)].hears(s),
draw: (q, o, t, a) => (MODES[o.g.mode].draw(q, o, t, a), kit.title(q, o, 0, o.g.ty, t, a)),
...Object.fromEntries(["prepare", "box", "spots", "lights", "split", "tell", "check", "reads", "plug", "sink"].map(n => [n, (o, ...a) => (MODES[o.g.mode][n] ? MODES[o.g.mode][n](o, ...a) : undefined)])),
});
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
add3 = (...L) => [0, 1, 2].map(i => L.reduce((a, v) => a + v[i], 0)),
sc = (v, k) => v.map(x => x * k),
TILT = 25 * RAD;
part("solid", {
glow: true,
z: 1,
grow: 1.6,
inline: { w: 700, h: 500 },
tall: { w: 700, h: 780 },
pace: { look: 3.2, flat: 2.6, lift: 2.8, cut: 2.2 },
make(s) {
const L = keys(s.vectors).map(k => Object.assign({ k }, spotOf(s.vectors[k], 3))),
G = [],
f = s.lift != null ? formula(s.lift) : null,
lone = v => fin(v) || (v && fin(v.at));
for (const k of keys(s.points)) {
const v = s.points[k],
P = lone(v) ? [fin(v) ? v : v.at] : (Array.isArray(v) ? v : (v && v.points) || []).filter(p => fin(p));
G.push({ k, one: lone(v), tint: v && v.tint, P: P.map(p => [p[0] || 0, p[1] || 0, p[2] || 0]), ok: P.length > 0 && P.every(p => p.length === (f ? 2 : 3)) });
}
for (const k of keys(s.rings)) {
const R = rng(k + s.rings[k]),
r = +s.rings[k];
G.push({ k, ok: r > 0, P: Array.from({ length: 26 }, (_, i) => { const a = ((i + R() * 0.7) / 26) * 2 * Math.PI, d = (r || 1) * (0.86 + 0.28 * R()); return [d * Math.cos(a), d * Math.sin(a), 0]; }) });
}
G.forEach((g, i) => (g.tint = g.tint || (g.one ? "ink" : ["flow", "ink", "ok", "bad"][i % 4])));
const want = s.box === true ? L.slice(0, 3).map(p => p.k) : Array.isArray(s.box) ? s.box : [],
box = want.map(k => L.find(p => p.k === k)).filter(Boolean),
g = room(s, box.length === 3 ? 1160 : 1040, 640, { side: box.length === 3 ? 270 : 0 }),
props = { look: 28 };
for (const p of L) Object.assign(props, { [p.k + ".x"]: p.at[0], [p.k + ".y"]: p.at[1], [p.k + ".z"]: p.at[2], [p.k + ".on"]: 1 });
if (box.length === 3 || (G.length && !f)) props.flat = 0;
for (const p of G) props[p.k + ".on"] = 1;
if (f) Object.assign(props, { lift: 0 });
if (s.cut != null) Object.assign(props, { cut: 0, "cut.on": 1 });
if (L.length) g.B.y1 -= 40;
return Object.assign(g, { L, G, f, alias: called(this.hears(s)), box: box.length === 3 ? box : null, keep: ["lift", "x", "y", "z"], C: [0, 0, 0], k: 60, zk: 1, F: [[-1, 1], [-1, 1]], top: 1, props });
},
eye(o, t) {
const { C, k, B, zk } = o.g,
a = V(o, "look", t) * RAD,
[ca, sa, cp, sp] = [Math.cos(a), Math.sin(a), Math.cos(TILT), Math.sin(TILT)];
return Object.assign(
p => {
const [x, y, z] = [p[0] - C[0], p[1] - C[1], (p[2] - C[2]) * zk],
u = x * sa + y * ca;
return [(B.x0 + B.x1) / 2 + (x * ca - y * sa) * k, (B.y0 + B.y1) / 2 - (z * cp + u * sp) * k, z * sp - u * cp];
},
{ d: [-cp * sa, -cp * ca, sp] },
);
},
vec: (o, g) => {
const v = Object.fromEntries(o.g.L.map(p => [p.k, ["x", "y", "z"].map(n => g(p.k + "." + n))]));
if (o.g.box) {
const [a, b, c] = o.g.box.map(p => v[p.k]),
n = cross(a, b),
l = Math.hypot(...n);
if (l > 1e-9) v[o.g.box[2].k] = add3(c, sc(n, (-clamp(g("flat")) * dot(c, n)) / l / l));
}
return v;
},
prepare(o, film) {
const g = o.g;
if (g.set) return;
g.set = !!film.ready;
const P = [],
f = g.f,
W = looks(o, film);
if (g.L.length) P.push([0, 0, 0], [1, 1, 1]);
for (const w of W) {
const v = this.vec(o, w);
for (const p of g.L) P.push(v[p.k]);
if (g.box) {
const [a, b, c] = g.box.map(p => v[p.k]);
P.push(add3(a, b), add3(a, c), add3(b, c), add3(a, b, c));
}
}
for (const c of g.G) for (const p of c.P) P.push(f ? [p[0], p[1], Math.max(0, f(p[0], p[1]) || 0)] : p);
if (!P.length) P.push([0, 0, 0], [1, 1, 1]);
const span = i => {
const L = P.map(p => p[i]);
return [Math.min(...L), Math.max(...L)];
},
pad = ([a, b]) => (g.L.length ? [Math.floor(Math.min(0, a) + 1e-9), Math.ceil(b - 1e-9)] : [a - (b - a || 1) * 0.12, b + (b - a || 1) * 0.12]),
[x, y, z] = [pad(span(0)), pad(span(1)), span(2)],
cut = o.tr.cut ? Math.max(...W.map(w => w("cut"))) : 0,
lo = Math.min(0, z[0]),
hi = Math.max(z[1], cut) * (g.L.length ? 1 : 1.08) || 1,
r = Math.hypot(x[1] - x[0], y[1] - y[0]) / 2,
{ B } = g;
g.F = [x, y];
g.top = hi;
g.zk = g.L.length ? 1 : (r * 1.15) / (hi - lo);
g.C = [mean(x), mean(y), (hi + lo) / 2];
g.k = Math.min((B.x1 - B.x0 - 150) / 2 / r, (B.y0 - B.y1 - 36) / ((hi - lo) * g.zk * Math.cos(TILT) + 2 * r * Math.sin(TILT)));
if (f) {
g.Z = heights(f, x, y, 36, 36);
const at = (i, j) => [lerp(x[0], x[1], i / 36), lerp(y[0], y[1], j / 36)];
g.H = [0.3, 1, 2, 3, 4, 5, 6].map(i => lerp(Math.min(...g.Z.flat()), hi / 1.08, i / 6)).flatMap(v => contour(g.Z, v, at).map(e => ({ v, c: e.close ? e.c.concat(e.c.slice(0, 2)) : e.c })));
}
},
box(o, key, t) {
const g = o.g,
P = this.eye(o, t),
around = L => LE.union(L.map(v => { const p = P(v); return { x: p[0], y: p[1], w: 26, h: 26 }; })),
v = this.vec(o, n => V(o, n, t)),
c = g.G.find(c => c.k === key);
if (v[key]) return around([[0, 0, 0], v[key]]);
if (c && c.P.length) return around(c.P.map(p => this.high(o, p, t)));
if (key === "box" && g.box) { const [a, b, c] = g.box.map(p => v[p.k]); return around([[0, 0, 0], a, b, c, add3(a, b), add3(a, c), add3(b, c), add3(a, b, c)]); }
const [[x0, x1], [y0, y1]] = g.F;
return key === "cut" && o.tr.cut ? around([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => [...p, V(o, "cut", t)])) : null;
},
plug(o, key, t) {
const { w, h, low, B } = o.g;
if (key === "box") return low ? { x: w / 4 + 122, y: (h - low) / 2 + 22, w: 0, h: 0 } : { x: w / 2 - 14, y: (B.y0 + B.y1) / 2 + 99, w: 0, h: 0 };
const v = this.vec(o, n => V(o, n, t))[key];
if (!v) return null;
const [x, y] = this.eye(o, t)(v);
return { x, y, w: 30, h: 30 };
},
reads(o, t) {
const v = this.vec(o, n => V(o, n, t)),
S = this.sides(o, t),
R = Object.fromEntries((S ? S.N : []).map(n => [n.k + ".上面", n.up]));
if (!o.g.box) return R;
const [a, b, c] = o.g.box.map(p => v[p.k]),
D = dot(cross(a, b), c),
area = Math.hypot(...cross(a, b));
return Object.assign(R, { 体积: Math.abs(D), 行列式: D, 底面积: area, 高: area ? Math.abs(D) / area : 0 });
},
spots: o => o.g.L.concat(o.g.G).map(p => p.k).concat(o.g.box ? "box" : [], o.tr.cut ? "cut" : []),
hears: s => keys(s.vectors).concat(keys(s.points), keys(s.rings)).map(k => [k, k]).concat(s.box ? [["体积", "box"], ["行列式", "box"]] : [], s.cut != null ? [["切一刀", "cut"], ["这一刀", "cut"], ["这张面", "cut"]] : []),
lights: (o, p) => (p === "flat" ? (o.g.box ? "box" : null) : p === "look" || p === "lift" ? null : undefined),
split(o, p, v) {
const n = nums(v);
return o.g.L.some(q => q.k === p) && n.length === 3 ? n.map((v, i) => [p + "." + "xyz"[i], v]) : null;
},
high: (o, p, t) => [p[0], p[1], o.g.f ? (o.g.f(p[0], p[1]) || 0) * V(o, "lift", t) : p[2] * (1 - clamp(V(o, "flat", t)))],
draw(q, o, t, a) {
const g = o.g,
s = o.spec,
P = this.eye(o, t),
[[x0, x1], [y0, y1]] = g.F,
p = ease.io(clamp(a * 1.4)),
seg = (a, b, o) => q.line([P(a), P(b)], Object.assign({ rough: 0, p }, o)),
st = kit.ticks(0, Math.max(x1 - x0, y1 - y0), 6)[1] || 1,
r3 = i => Math.round(i * 1e6) / 1e6;
const lines = (a, b) => [a, ...Array.from({ length: 60 }, (_, i) => r3(Math.ceil(a / st + i + 1e-6) * st)).filter(v => v < b - 1e-6), b];
for (const x of lines(x0, x1)) seg([x, y0, 0], [x, y1, 0], { c: "lead", w: 1.8 });
for (const y of lines(y0, y1)) seg([x0, y, 0], [x1, y, 0], { c: "lead", w: 1.8 });
g.L.length ? this.vectors(q, o, t, a, P, seg) : this.cloud(q, o, t, a, P, seg);
kit.title(q, o, 0, g.ty, t, a);
},
axisName(q, P, v, w, s, p, far = 0) {
const [b, c] = [P(v), P(w)],
l = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1;
q.text(s, b[0] + ((b[0] - c[0]) / l) * (far + 16 + wide(s, 28) / 2), b[1] + ((b[1] - c[1]) / l) * (far + 24), { s: 28, c: "mute", halo: 6, p });
},
vectors(q, o, t, a, P, seg) {
const g = o.g,
s = o.spec,
get = n => V(o, n, t),
v = this.vec(o, get),
O = [0, 0, 0],
{ d } = P,
M = g.box && g.box.map(p => v[p.k]),
n3 = M && cross(M[0], M[1]),
base = M ? Math.hypot(...n3) : 0,
D = M ? dot(n3, M[2]) : 0,
size = [g.F[0][1], g.F[1][1], g.top].map(v => v + 0.35),
hot = (...k) => LE.hot(o, t, ...k);
const veil = c => {
if (!M || Math.abs(D) < 1e-6) return false;
const uvw = x => [dot(cross(M[1], M[2]), x) / D, dot(cross(M[2], M[0]), x) / D, dot(n3, x) / D],
[u, k] = [uvw(c), uvw(d)];
let [lo, hi] = [1e-3, 1e9];
for (let i = 0; i < 3; i++) {
if (Math.abs(k[i]) < 1e-9) {
if (u[i] < 0 || u[i] > 1) return false;
continue;
}
const [m, n] = [-u[i] / k[i], (1 - u[i]) / k[i]];
lo = Math.max(lo, Math.min(m, n));
hi = Math.min(hi, Math.max(m, n));
}
return hi > lo + 1e-3;
};
const axes = back => {
for (let i = 0; i < 3; i++)
for (let j = 0; j < 14; j++) {
const [m, n] = [j / 14, (j + 1) / 14].map(u => { const e = [0, 0, 0]; e[i] = size[i] * u; return e; });
if (veil(sc(add3(m, n), 0.5)) === back && a * 20 > j) seg(m, n, { w: 3.5, c: "mute", p: 1 });
}
};
axes(true);
const F = [];
if (M) {
const on = late(a),
h = hot("box"),
tone = D < -1e-6 ? "bad" : "key";
const flip = D < 0 ? -1 : 1;
for (const [i, j, k] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]])
for (const side of [0, 1]) {
const b = side ? M[k] : O,
nn = sc(cross(M[i], M[j]), (side ? 1 : -1) * flip);
F.push({ id: k + "" + side, P: [b, add3(b, M[i]), add3(b, M[i], M[j]), add3(b, M[j])], front: dot(nn, d) > 1e-9, lit: Math.abs(nn[2]) / (Math.hypot(...nn) || 1) });
}
const face = id => F.find(f => f.id === id).front,
edges = front => {
for (const [i, j, k] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]])
for (const u of [0, 1])
for (const w of [0, 1]) {
const b = add3(u ? M[j] : O, w ? M[k] : O),
seen = face(j + "" + u) || face(k + "" + w);
if (seen === front && u + w) seg(b, add3(b, M[i]), { c: front ? (h.u > 0.5 ? "key" : "ink") : "mute", w: front ? 4 + h.u : 3, dash: front ? null : [8, 9], p: on });
}
};
for (const f of F) if (!f.front) q.fill(f.P.map(P), { c: q.col(tone, "soft"), a: 0.35 * on });
edges(false);
F.edges = edges;
F.show = () => {
for (const f of F) if (f.front) q.fill(f.P.map(P), { c: q.col(tone, "soft"), a: (0.42 + 0.3 * f.lit) * on });
edges(true);
};
}
const L = g.L.map((e, i) => ({ e, i, v: v[e.k], on: get(e.k + ".on") })),
arrow = ({ e, i, v, on }) => {
const h = hot(e.k);
if (Math.hypot(...v) > 1e-6) q.arrow([P(O), P(sc(v, 0.5)), P(v)], { c: h.u > 0.5 ? h.c : e.tint || "ink", w: 7 + 2 * h.u, p: clamp(a * 2.2 - 0.9 - i * 0.15) * on, hs: 26, rough: 0 });
},
hid = ({ v }) => M && veil(sc(v, 0.5));
for (const x of L) if (hid(x)) arrow(x);
if (F.show) F.show();
axes(false);
for (const x of L) if (!hid(x)) arrow(x);
if (!M) for (const x of L) if (Math.abs(x.v[2]) > 0.05) seg(x.v, [x.v[0], x.v[1], 0], { c: "mute", w: 3, dash: [7, 9], p: late(a) * x.on });
const tip = L.map(x => {
const [b, c] = [P(x.v), P(O)],
l = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1,
str = (x.e.t || x.e.k) + (M ? "" : ` (${x.v.map(v => num(v)).join(", ")})`),
w = wide(str, 30) / 2;
return { x, str, w, at: [clamp(b[0] + ((b[0] - c[0]) / l) * 24, g.B.x0 + w, g.B.x1 - w), b[1] + (b[1] > c[1] + 30 ? 32 : -30)] };
});
tip.forEach((p, i) => tip.slice(0, i).forEach(q => {
const [ox, oy] = [p.w + q.w + 8 - Math.abs(p.at[0] - q.at[0]), 34 - Math.abs(p.at[1] - q.at[1])];
if (ox > 0 && oy > 0) p.at[1] += (p.at[1] > q.at[1] ? 1 : -1) * oy * clamp(ox / 30);
}));
["x", "y", "z"].forEach((n, i) => {
const e = [0, 0, 0];
e[i] = size[i];
const b = P(e);
this.axisName(q, P, e, O, (Array.isArray(s[n]) && s[n][0]) || n, late(a), 40 * Math.max(0, ...tip.map(p => step(p.w + 50, p.w + 15, Math.hypot(b[0] - p.at[0], b[1] - p.at[1])))));
});
for (const { x, str, at } of tip) {
const h = hot(x.e.k);
q.text(str, ...at, { s: 30, c: h.u > 0.5 ? h.c : x.e.tint || "ink", halo: 8, p: late(a) * x.on });
}
if (!M) return;
const vol = Math.abs(D),
tall = base ? vol / base : 0,
gone = vol < 0.005,
line = (h, str, z, c) => [h, (x, y) => q.text(str, x, y, { s: z, wt: z > 28 ? 800 : 600, c, p: late(a) })];
column(o, [
[190, (x, y) => mat(q, x, y + 18, [0, 1, 2].map(i => M.map(v => v[i])), g.box.map(p => p.t || p.k), late(a))],
line(46, `底面积 ${num(base)}`, 28, "mute"),
line(42, `高 ${num(tall)}`, 28, "mute"),
[56, (x, y) => (kit.swash(q, x, y, 230, 48, hot("box")), q.text(`体积 ${num(vol)}`, x, y, { s: 34, wt: 800, c: gone || D < 0 ? "bad" : "key", p: late(a) }))],
line(44, gone ? "压扁了，行列式是 0" : `行列式 ${num(D)}`, 26, gone || D < 0 ? "bad" : "mute"),
]);
},
cloud(q, o, t, a, P, seg) {
const g = o.g,
s = o.spec,
[[x0, x1], [y0, y1]] = g.F,
lift = g.f ? V(o, "lift", t) : 0,
cut = o.tr.cut ? V(o, "cut", t) : null,
co = cut == null ? 0 : V(o, "cut.on", t),
hot = (...k) => LE.hot(o, t, ...k),
nm = (n, d) => (Array.isArray(s[n]) && s[n][0]) || d,
E = { w: 4, c: "ink" };
seg([x0, y0, 0], [x1, y0, 0], E);
seg([x0, y0, 0], [x0, y1, 0], E);
q.arrow([P([x0, y1, 0]), P([x0, y1, g.top])], { w: 4, p: ease.io(clamp(a * 1.4)), hs: 18, rough: 0 });
const mid = P([(x0 + x1) / 2, (y0 + y1) / 2, 0]);
for (const [n, v] of [["x", [(x0 + x1) / 2, y0, 0]], ["y", [x0, (y0 + y1) / 2, 0]]]) {
const b = P(v),
l = Math.hypot(b[0] - mid[0], b[1] - mid[1]) || 1,
str = nm(n, n);
q.text(str, b[0] + ((b[0] - mid[0]) / l) * (22 + wide(str, 28) / 2), b[1] + ((b[1] - mid[1]) / l) * 30, { s: 28, halo: 6, p: late(a) });
}
const zt = P([x0, y1, g.top]);
q.text(nm("z", g.f ? "抬高" : "z"), zt[0], zt[1] - 24, { s: 28, halo: 6, p: late(a) });
const dots = g.G.flatMap(c => c.P.map((v, i) => ({ c, i, f: v, v: this.high(o, v, t), on: V(o, c.k + ".on", t) }))).map(e => Object.assign(e, { p: P(e.v) })),
under = e => cut != null && co > 0 && e.v[2] < cut,
bowl = low => {
if (g.f && lift > 0.02) for (const e of g.H) if ((cut == null || !co ? low : e.v * lift < cut === low)) q.line(e.c.map(v => P([...v, e.v * lift])), { c: "mute", w: 2.4, a: 0.55 * clamp(lift * 3), rough: 0 });
},
put = L => {
for (const e of L.sort((m, n) => m.p[2] - n.p[2])) {
const h = hot(e.c.k),
p = clamp(a * 2.2 - 0.8 - (0.4 * e.i) / e.c.P.length) * e.on;
disc(q, e.p[0], e.p[1], (e.c.one ? 13 : 9) + 2 * h.u, e.c.tint, p, h.u > 0.5 ? "key" : q.th.card, h.u > 0.5 ? 4 : 2);
}
};
for (const e of dots) if (Math.abs(e.v[2]) > 1e-3 * g.top) {
const b = P([e.f[0], e.f[1], 0]);
q.line([e.p, b], { c: "mute", w: 1.8, a: 0.3 * e.on, rough: 0 });
q.fill(Pen.oval(b[0], b[1], 4), { c: e.c.tint, a: 0.4 * e.on * late(a) });
}
bowl(true);
put(dots.filter(under));
if (co > 0) {
const h = hot("cut"),
Q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(v => P([...v, cut]));
q.fill(Q, { c: q.col("key", "soft"), a: 0.72 * co * late(a) });
loop(q, Pen.poly(Q, 4), { c: "key", w: 4 + 2 * h.u, p: co * late(a), rough: 0.4 });
const side = Q.reduce((a, b) => (b[0] > a[0] ? b : a));
q.text(`切在 ${num(cut)}`, Math.min(side[0] + 12, g.w / 2 - 134), side[1], { s: 26, al: "left", c: "key", halo: 7, p: co * late(a) });
if (g.f && lift > 0.05)
for (const e of contour(g.Z, cut / lift, (i, j) => [lerp(x0, x1, i / 36), lerp(y0, y1, j / 36)]))
for (const [z, k] of [[cut, 0], [0, 1]]) { const L = e.c.map(v => P([v[0], v[1], z])); q.line(e.close ? L.concat(L.slice(0, 2)) : L, { c: "key", w: 5, dash: k ? [10, 9] : null, a: co * clamp(lift * 2 - 0.6), rough: 0 }); }
}
bowl(false);
put(dots.filter(e => !under(e)));
for (const e of dots) if (e.c.one) q.text(e.c.k, e.p[0], e.p[1] - 32, { s: 30, c: hot(e.c.k).u > 0.5 ? "key" : "ink", halo: 8, p: late(a) * e.on });
let x = g.B.x0 + 14;
for (const c of g.G) {
if (c.one) continue;
const w = wide(c.k, 28);
kit.swash(q, x + w / 2 + 12, g.B.y1 - 43, w + 48, 42, hot(c.k));
disc(q, x, g.B.y1 - 44, 9, c.tint, late(a), q.th.card, 2);
q.text(c.k, x + 20, g.B.y1 - 44, { s: 28, al: "left", p: late(a) });
x += w + 60;
}
const L = this.sides(o, t);
if (L && co > 0.5) read(q, g.B, [[L.clean ? "分干净了" : "还混着", L.clean ? "ok" : "bad"]], a);
},
sides(o, t) {
if (!o.tr.cut) return null;
const cut = V(o, "cut", t),
N = o.g.G.map(c => ({ k: c.k, up: c.P.filter(p => this.high(o, p, t)[2] >= cut).length, all: c.P.length }));
return { N, clean: N.length > 1 && N.every(n => n.up === 0 || n.up === n.all) && N.some(n => n.up) && N.some(n => !n.up) };
},
tell(o, t) {
const g = o.g,
v = this.vec(o, n => V(o, n, t)),
S = this.sides(o, t);
if (g.L.length) return g.L.map(p => `${p.k}(${v[p.k].map(n => num(n)).join(", ")})`).join(" ") + (g.box ? `；${g.box.map(p => p.k).join("、")}撑起的体积 ${num(Math.abs(dot(cross(v[g.box[0].k], v[g.box[1].k]), v[g.box[2].k])))}` : "");
return `${g.G.map(c => `${c.k} ${c.P.length} 个点`).join("，")}${g.f ? `；按 ${o.spec.lift} 抬高了 ${Math.round(V(o, "lift", t) * 100)}%` : ""}${S ? `；在 ${num(V(o, "cut", t))} 的高度切一刀，上面有 ${S.N.map(n => `${n.k} ${n.up} 个`).join("、")}` : ""}`;
},
check(o, say) {
const s = o.spec,
g = o.g;
proof(o, say, ["vectors", "box", "points", "rings", "lift", "cut", "x", "y", "z", "look"], g.L.concat(g.G).map(p => p.k));
if (!g.L.length && !g.G.length) say("error", '里面什么都没有：写 "vectors": { "甲": [2, 0, 0] }，或 "rings": { "里圈": 0.8, "外圈": 2 }');
if (g.L.length && g.G.length) say("error", "vectors 和 points、rings 只能画一样，另一样放到另一张图里");
for (const p of g.L) if (!p.ok) say("error", `${p.k} 要写成三个数：[2, 0, 0]`);
if (s.box && !g.box) say("error", `box 要写三个向量的名字；有的是：${g.L.map(p => p.k).join("、") || "还没有 vectors"}`);
for (const c of g.G) if (!c.ok) say("error", s.rings && c.k in s.rings ? `${c.k} 要写圈有多大，一个大于 0 的数` : `${c.k} 的点要写成 ${g.f ? "[[1, 0], [0, 1]]，每个点两个数，高度由 lift 算" : "[[1, 0, 2], [0, 1, 1]]，每个点三个数"}`);
if (s.lift != null && !g.f) say("error", `lift 的算式“${s.lift}”算不出数。用 x 和 y 写，像 "x^2 + y^2"`);
if (s.lift != null && !g.G.length) say("error", "lift 是把平面上的点抬高，要先有 points 或 rings");
if (s.cut != null && !g.G.length) say("error", "cut 是切开点的一张水平面，要先有 points 或 rings");
if (g.f && !o.tr.lift.k.some(k => k.to > 0) && !(o._film.order || []).some(k => (k.drives || []).some(d => d.o === o && d.prop === "lift"))) say("warn", '点一直没抬起来：写动作 "图.lift 1"');
for (const [n, v] of [["x", s.x], ["y", s.y], ["z", s.z]]) if (v != null && !(Array.isArray(v) && typeof v[0] === "string")) say("error", `${n} 写成 ["名字"]，立体图里范围由引擎定`);
},
});
part("axis", {
glow: true,
z: 1,
grow: 1.4,
inline: { w: 760, h: 440 },
make(s) {
const cuts = keys(s.cuts).filter(k => isFinite(+s.cuts[k])).map(k => ({ k, v: +s.cuts[k] })),
list = Array.isArray(s.items),
items = (list ? s.items.map((v, i) => ["", v, i]) : Object.entries(s.items || {})).filter(e => isFinite(+e[1])).map(([k, v], i) => ({ k, id: k || "#" + i, v: +v })).sort((a, b) => a.v - b.v),
x = axisOf(s.x, items.map(e => e.v).concat(cuts.map(c => c.v))),
N = cuts.length + 1,
segs = Array.from({ length: N }, (_, i) => { const n = (s.names || [])[i]; return n && typeof n === "object" ? { t: String(n.t), tint: n.tint } : { t: String(n == null ? "第 " + (i + 1) + " 段" : n), tint: null }; }),
w = +s.w || 1180,
[x0, x1] = [34 - w / 2, w / 2 - 34],
tint = segs.map((e, i) => e.tint || ["mute", "ink"][i % 2]),
bw = (x1 - x0 - 16 * (N - 1)) / N,
cw = Math.max(26, ...items.map(e => (e.k ? wide(e.k, 28) + 30 : 26))),
per = Math.max(1, Math.floor((bw - 24) / (cw + 8))),
rows = Math.max(1, Math.ceil(items.length / per)),
H = 306 + (s.t ? 54 : 8) + rows * (list ? 30 : 52),
g = room({ t: s.t, w, h: Math.min(+s.h || H, H) }, w, H),
T = (s.t ? 54 : 8) - g.h / 2,
top = T + 236,
ch = list ? 30 : 52;
return Object.assign(g, { cuts, items, x, segs, tint, list, x0, x1, bw, top, cw, per, ch, bar: T + 96, X: v => lerp(x0, x1, (v - x[1]) / (x[2] - x[1])), keep: ["x"], props: Object.assign({}, ...cuts.map(c => ({ [c.k]: c.v })), ...items.filter(e => e.k).map(e => ({ [e.k + ".v"]: e.v, [e.k + ".on"]: 1 }))) });
},
prepare(o, film) {
const g = o.g;
if (g.set) return;
g.set = !!film.ready;
const most = Math.max(1, ...looks(o, film).map(w => {
const L = g.cuts.map(c => w(c.k)).sort((a, b) => a - b),
n = Array(L.length + 1).fill(0);
for (const e of g.items) n[L.filter(c => (e.k ? w(e.k + ".v") : e.v) >= c).length]++;
return Math.max(...n);
}));
g.ch = Math.min(g.list ? 30 : 52, Math.max(g.list ? 20 : 34, (g.h / 2 - g.top - 60) / Math.ceil(most / g.per)));
},
now(o, t) {
const { cuts, items, x } = o.g,
L = cuts.map(c => {
const s = o.tr[c.k].seg(t),
go = t < s.b ? Math.min(1, (t - s.a) / 0.3, (s.b - t) / 0.3) : 0;
return { c, v: V(o, c.k, t), soft: Math.max(1e-9, 0.035 * go * (x[2] - x[1])) };
}).sort((a, b) => a.v - b.v),
val = e => (e.k ? V(o, e.k + ".v", t) : e.v),
I = items.map(e => {
const past = L.map(c => (c.soft < 1e-6 ? +(val(e) >= c.v) : step(-c.soft, c.soft, val(e) - c.v)));
return { e, v: val(e), on: e.k ? V(o, e.k + ".on", t) : 1, w: [...past.map((_, i) => (i ? past[i - 1] : 1) - past[i]), past.length ? past[past.length - 1] : 1].map(v => Math.max(0, v)) };
});
return { L, I, N: o.g.segs.map((_, j) => I.reduce((a, e) => a + (e.w[j] > 0.5 && e.on > 0.5 ? 1 : 0), 0)) };
},
reads(o, t) {
const { N } = this.now(o, t);
return Object.fromEntries(o.g.segs.map((s, j) => [s.t, N[j]]));
},
slot(g, j, n) {
const cx = g.x0 + (j + 0.5) * g.bw + 16 * j,
at = n => [cx + ((n % g.per) - (g.per - 1) / 2) * (g.cw + 8), g.top + 52 + (Math.floor(n / g.per) + 0.5) * g.ch],
[a, b] = [at(Math.floor(n + 1e-6)), at(Math.floor(n + 1e-6) + 1)],
u = Math.max(0, n - Math.floor(n + 1e-6));
return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
},
box(o, key, t) {
const g = o.g,
c = g.cuts.find(c => c.k === key),
e = g.items.find(e => e.k && e.k === key),
j = g.segs.findIndex(s => s.t === key);
if (c) return { x: g.X(V(o, key, t)), y: g.bar + 4, w: 60, h: 150 };
if (e) return { x: g.X(V(o, key + ".v", t)), y: g.bar + 46, w: 40, h: 40 };
if (j >= 0) return { x: g.x0 + (j + 0.5) * g.bw + 16 * j, y: (g.top + g.h / 2) / 2 - 4, w: g.bw, h: g.h / 2 - g.top - 8 };
return key && key === g.x[0] ? { x: 0, y: g.bar + 40, w: g.x1 - g.x0, h: 160 } : null;
},
spots: o => o.g.cuts.concat(o.g.items.filter(e => e.k)).map(e => e.k).concat(o.g.segs.map(s => s.t), o.g.x[0] || []),
hears: s => keys(s.cuts).concat(Array.isArray(s.items) ? [] : keys(s.items), (s.names || []).map(n => String((n && n.t) || n)), Array.isArray(s.x) ? [s.x[0]] : []).map(k => [k, k]),
draw(q, o, t, a) {
const g = o.g,
{ X, x, x0, x1, bar, top } = g,
{ L, I, N } = this.now(o, t),
hot = k => LE.hot(o, t, k),
p = ease.io(clamp(a * 1.5)),
H = 84,
edge = [x0, ...L.map(c => clamp(X(c.v), x0, x1)), x1],
soft = (j, h) => q.col(h.u > 0.5 && !g.segs[j].tint ? "key" : g.tint[j], "soft");
const heads = [];
kit.title(q, o, 0, g.ty, t, a);
g.segs.forEach((s, j) => {
const [m, n] = [edge[j], edge[j + 1]],
h = hot(s.t);
if (n - m > 1) q.fill(Pen.rect((m + n) / 2, bar, n - m, H, 2), { c: soft(j, h), a: late(a) });
if (n - m > wide(s.t, 32) + 12) q.text(s.t, (m + n) / 2, bar - 8, { s: 32, wt: 800, c: h.u > 0.5 ? "key" : s.tint || "ink", p: late(a) });
});
q.line(Pen.rect(0, bar, x1 - x0, H, 8), { w: 4.5, close: true, p, rough: 0.6 });
const nm = (x[0] || "") + (x[3] ? `（${x[3]}）` : ""),
nw = wide(nm, 28);
for (const v of kit.ticks(x[1], x[2], 7)) {
q.line([[X(v), bar + H / 2], [X(v), bar + H / 2 + 9]], { w: 3, a: p, rough: 0 });
if (X(v) < x1 - nw - 34) q.text(num(v), clamp(X(v), x0 + 14, x1), bar + H / 2 + 28, { s: 24, wt: 600, c: "mute", a: late(a) });
}
kit.swash(q, x1 - nw / 2, bar + H / 2 + 31, nw + 18, 40, hot(x[0]));
q.text(nm, x1, bar + H / 2 + 30, { s: 28, al: "right", p: late(a) });
g.segs.forEach((s, j) => {
const h = hot(s.t),
cx = x0 + (j + 0.5) * g.bw + 16 * j,
bh = g.h / 2 - top - 10;
q.solid(Pen.rect(cx, top + bh / 2, g.bw, bh, 14), { fill: soft(j, h), c: h.u > 0.5 ? "key" : s.tint || "ink", w: 4 + 2 * h.u, p, shade: 4, seed: j + 3 });
heads.push(() => q.text(I.length ? `${s.t} · ${N[j]} 个` : s.t, cx, top + 28, { s: 28, wt: 800, c: h.u > 0.5 ? "key" : s.tint || "ink", halo: 8, p: late(a) }));
});
for (const f of ["line", "card"]) {
if (f === "card") heads.forEach(f => f());
I.forEach((e, i) => this.item(q, o, f, e, i, I, t, a));
}
let last = -1e9;
L.forEach(c => {
const h = hot(c.c.k),
cx = clamp(X(c.v), x0, x1),
s = `${c.c.k} ${num(c.v)}`,
w = wide(s, 28) / 2 + 18,
at = clamp(Math.max(cx, last + w + 6), x0 + w, x1 - w);
last = at + w;
q.line([[cx, bar - H / 2 - 12], [cx, bar + H / 2 + 6]], { c: "key", w: 7 + 2 * h.u, p, rough: 0.4 });
q.tag(s, at, bar - H / 2 - 32, { c: "key", p: late(a) });
});
},
item(q, o, layer, e, i, I, t, a) {
const g = o.g,
at = e.w.map((_, j) => this.slot(g, j, I.slice(0, i).reduce((a, b) => a + b.w[j] * b.on, 0))),
pos = [0, 1].map(k => e.w.reduce((a, w, j) => a + w * at[j][k], 0)),
j = e.w.indexOf(Math.max(...e.w)),
h = e.e.k ? LE.hot(o, t, e.e.k) : { u: 0 },
c = h.u > 0.5 ? h.c : g.segs[j].tint || "ink",
f = clamp(a * 2.4 - 1 - (0.4 * i) / I.length) * e.on,
d = [g.X(e.v), g.bar + 42];
if (f <= 0) return;
if (layer === "line") {
q.line(Pen.drop([d[0], d[1] + 10], [pos[0], pos[1] - g.ch * 0.4]), { c: h.u > 0.5 ? h.c : "mute", w: e.e.k ? 2.6 + 2 * h.u : 1.4, a: e.e.k ? 0.7 : 0.3, p: f, rough: 0 });
return disc(q, ...d, e.e.k ? 11 : 7, h.u > 0.5 ? q.col(h.c) : "ink", f, q.th.card, 2.5);
}
if (!e.e.k) return disc(q, ...pos, 9, q.col(c), f, "ink", 2.5);
q.solid(Pen.rect(...pos, g.cw, g.ch - 9, 9), { fill: "card", c, w: 3.5 + 1.5 * h.u, p: f, shade: 3, seed: i + 9 });
q.text(e.e.k, ...pos, { s: 28, c, p: clamp(f * 2 - 1) });
},
tell(o, t) {
const { L, I } = this.now(o, t);
return `一根轴：${o.g.x[0]}，切在 ${L.map(c => `${c.c.k} ${num(c.v)}`).join("、")}。${o.g.segs.map((s, j) => `${s.t}：${I.filter(e => e.w[j] > 0.5).map(e => e.e.k || num(e.v)).join("、") || "空"}`).join("；")}`;
},
check(o, say) {
const s = o.spec,
g = o.g,
n = g.items.filter(e => e.k);
proof(o, say, ["x", "cuts", "names", "items"], g.cuts.concat(n).map(e => e.k));
kit.axisOk(s.x, say, "x");
if (!g.cuts.length || g.cuts.length < keys(s.cuts).length) say("error", 'cuts 写切在哪儿：{ "及格线": 60 }，每个名字后面一个数');
if (!Array.isArray(s.names) || s.names.length !== g.cuts.length + 1) say("error", `切了 ${g.cuts.length} 刀就有 ${g.cuts.length + 1} 段，names 要从左到右写 ${g.cuts.length + 1} 个名字，现在是 ${(s.names || []).length} 个`);
for (const e of g.cuts.flatMap(c => o.tr[c.k].k.map(k => ({ k: c.k, v: k.to }))).concat(g.items)) if (e.v < g.x[1] || e.v > g.x[2]) say("error", `${e.k || "有一个数"} 在 ${num(e.v)}，超出了轴的范围 ${g.x[1]} 到 ${g.x[2]}`);
if (g.cuts.length > 4) say("warn", `切了 ${g.cuts.length} 刀，格子太窄：四刀以内`);
if (n.length > 12) say("warn", `名牌有 ${n.length} 个，挤不下：留要讲的，或者 items 只写一串数 [62, 75, 80]`);
},
});
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, Pen, part, kit } = LE;
const V = (o, n, t) => o.tr[n].at(t);
const isNum = v => typeof v === "number" && isFinite(v),
ramp = (a, b, u) => ease.io(clamp((u - a) / (b - a))),
cell = v => (v == null || v === "" ? "" : isNum(v) ? v : /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? +v : String(v)),
dec = L => Math.min(2, Math.max(0, ...L.filter(isNum).map(v => (String(+v.toFixed(4)).split(".")[1] || "").length))),
num = (v, d = 0, plus) => {
if (!isFinite(v)) return "—";
const s = Math.abs(v).toFixed(d).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
return (+s ? (v < 0 ? "−" : plus ? "+" : "") : "") + s;
},
pct = v => (isFinite(v) ? kit.pct(v) : "—"),
fit = (L, w, h, max) => Math.max(12, Math.min(max, h / 1.3, ...L.map(s => w / (LE.measure(String(s), 1) || 1)))),
wide = (L, s) => Math.max(0, ...L.map(x => LE.measure(String(x), s))),
oddWords = (say, L) => {
for (const n of new Set(L.map(String)))
if (/[\s.,，、+>]/.test(n)) say("error", `名字“${n}”里有点号、空格或逗号，动作里就点不到它：换个写法，像“${n.replace(/[\s.,，、+>]+/g, "")}”`);
},
hatch = (q, x, y, w, h, { c = "mute", gap = 16, a = 0.5, lw = 2 } = {}) => {
if (w < 2 || h < 2 || a <= 0) return;
for (let s = gap / 2; s < w + h; s += gap)
q.line([[x + Math.min(s, w), y + Math.max(0, s - w)], [x + Math.max(0, s - h), y + Math.min(s, h)]], { c, w: lw, a, rough: 0 });
},
swap = (q, A, B, u, x, y, o) => {
if (A === B || u >= 1) return q.text(B, x, y, o);
q.text(u < 0.5 ? A : B, x, y, Object.assign({}, o, { a: (o.a == null ? 1 : o.a) * Math.abs(1 - 2 * u) }));
},
box = (x0, y0, x1, y1) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }),
frame = (q, b, hot, { w = 6, r = 12, pad = 2 } = {}) =>
hot.u > 0.01 && q.line(Pen.rect(b.x, b.y, b.w + pad * 2, b.h + pad * 2, r), { c: hot.c, w, close: true, a: hot.u, rough: 0.7 }),
seg = (q, x0, y0, x1, y1, o) => q.line([[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]], Object.assign({ rough: 0.4 }, o)),
ruled = (q, X, Y, a, { seed = 3, ix = [], iy = [1] } = {}) => {
const b = box(X[0], Y[0], X[X.length - 1], Y[Y.length - 1]),
p = clamp(a * 2 - 0.7),
look = k => ({ c: k ? "ink" : "lead", w: k ? 3.4 : 1.8, p, a: k ? 1 : 0.7 });
q.solid(Pen.rect(b.x, b.y, b.w, b.h, 14), { fill: "card", p: a, w: 4.5, seed });
X.slice(1, -1).forEach((x, i) => seg(q, x, Y[0] + 6, x, Y[Y.length - 1] - 6, look(ix.includes(i + 1))));
Y.slice(1, -1).forEach((y, i) => seg(q, X[0] + 6, y, X[X.length - 1] - 6, y, look(iy.includes(i + 1))));
},
arr = x => (Array.isArray(x) ? x : []),
steps = (x, L) => L.reduce((o, w) => o.concat(o[o.length - 1] + w), [x]),
dash = (q, b, a, r = 12) => a > 0 && q.line(Pen.rect(b.x, b.y, b.w, b.h, r), { c: "lead", w: 2.6, close: true, a, dash: [12, 11], rough: 0.5 }),
driven = (film, o, p) => film.order.some(k => (k.drives || []).some(d => d.o === o && d.prop === p)),
used = (film, o, p) => o.tr[p].k.length > 1 || driven(film, o, p),
wait = (film, o, ...props) => {
for (const p of props) {
const tr = o.tr[p];
if (isNum(o.spec[p]) || tr.k.length < 2 || tr.k[0].to === 0 || tr.k[1].to === 0 || driven(film, o, p)) continue;
const rest = tr.k.splice(1);
tr.k[0].from = tr.k[0].to = 0;
for (const s of rest) tr.put(s.a, s.b - s.a, s.to, s.e);
}
},
start = (v, full) => (v == null || v === true || side(v) ? full : +v || 0),
side = v => ({ rows: "r", row: "r", 行: "r", cols: "c", col: "c", 列: "c" })[v] || "";
const rowsOf = s =>
(Array.isArray(s.rows)
? s.rows.map((r, i) => (Array.isArray(r) && typeof r[0] === "string" ? [r[0], r.slice(1)] : [`第${i + 1}行`, r]))
: Object.entries(s.rows || {})
).map(([k, v]) => [String(k), [].concat(v)]),
colsOf = s => arr(s.cols).map(String),
twoOf = s => (s.pair || rowsOf(s).some(r => r[1].some(Array.isArray)) ? (Array.isArray(s.pair) && s.pair.length === 2 ? s.pair.map(String) : ["行方", "列方"]) : null),
ratesOf = s =>
twoOf(s) || !s.rate || typeof s.rate !== "object" ? [] : Object.entries(s.rate).map(([k, src]) => {
const o = { k: String(k), src: String(src), f: () => NaN },
C = colsOf(s),
code = C.map((c, j) => [c, j]).sort((a, b) => b[0].length - a[0].length).reduce((t, [c, j]) => (c ? t.split(c).join(` c${j}_ `) : t), o.src),
odd = code.match(/[\u4e00-\u9fff]+/);
if (odd) o.bad = `里的“${odd[0]}”不是列名，有的列是 ${C.join("、")}`;
else
try {
o.f = LE.parseExpr(code);
} catch (e) {
o.bad = `算不出来：写成 "成交 / 客流" 这样，只用列名、数和 + - * / ( )`;
}
return o;
}),
rate = (f, C, v) => f.f(Object.fromEntries(C.map((c, j) => [`c${j}_`, isNum(v[j]) ? v[j] : NaN]))),
MODE = { row: "row", col: "col", all: "all", 行: "row", 列: "col", 全: "all" },
mode = v => MODE[v] || "",
chiTail = (x, k) => {
if (!(x > 0) || k < 1) return 1;
const h = x / 2;
let p, c;
if (k % 2) {
const z = Math.sqrt(h),
u = 1 / (1 + 0.3275911 * z);
p = u * (0.254829592 + u * (-0.284496736 + u * (1.421413741 + u * (-1.453152027 + u * 1.061405429)))) * Math.exp(-h);
c = Math.sqrt((2 * x) / Math.PI) * Math.exp(-h);
for (let j = 3; j <= k; j += 2) (p += c), (c *= x / j);
} else {
p = c = Math.exp(-h);
for (let j = 4; j <= k; j += 2) (c *= x / (j - 2)), (p += c);
}
return clamp(p);
};
part("grid", {
glow: true,
z: 1,
grow: 1.1,
inline: { w: 700, h: 500 },
pace: { sum: 3.4, share: 1.2, expect: 2.4, on: 0.9, cells: 1.6, best: 4 },
make(s) {
const C = colsOf(s).length ? colsOf(s) : ["？"],
R = rowsOf(s).length ? rowsOf(s) : [["？", []]],
two = twoOf(s),
F = ratesOf(s),
W = s.w || 1180,
H = s.h || 640,
more = !two && (s.sum != null || s.expect != null),
X = !two && s.expect != null,
only = X ? "" : F.length ? "c" : side(s.sum),
sr = more && only !== "c",
sc = more && only !== "r",
big = X || !F.length ? [] : F.flatMap(f => R.map(r => Math.abs(rate(f, C, C.map((_, j) => cell(r[1][j]))))).filter(isFinite)),
th = s.t ? 60 : 0,
fh = X ? 92 : two ? 74 : 0,
hh = two ? 74 : 58,
gx = sr || F.length ? 14 : 0,
gy = sc ? 14 : 0,
names = R.map(r => r[0]),
rw = Math.max(two ? 150 : 0, Math.min(wide(names.concat(more ? "合计" : [], s.unit ? `单位：${s.unit}` : []), 30) + 34, W * 0.32)),
n = C.length + (sr ? 1 : 0) + F.length,
m = R.length + (sc ? 1 : 0),
cw = clamp((W - rw - gx) / n, 40, two ? 300 : 250),
ch = clamp((H - th - fh - hh - gy) / m, 34, two ? 170 : X ? 132 : 112),
vals = R.map(r => C.map((_, j) => (two ? [0, 1].map(k => +[].concat(r[1][j])[k] || 0) : cell(r[1][j])))),
flat = vals.flat(two ? 2 : 1),
neg = flat.some(v => v < 0),
d = dec(flat),
tot = flat.filter(isNum).reduce((a, v) => a + Math.abs(v), 0),
body = flat.map(v => (isNum(v) ? num(-Math.abs(v), d) : v)).concat(more ? num(neg ? -tot : tot, d) : []),
fs = fit(body, two ? cw * 0.3 : cw - 22, ch * (X || two ? 0.46 : 0.72), 44),
hs = Math.min(fit(C.concat(F.map(f => f.k)), cw - 12, hh, 32), fit(names, rw - 20, ch, 32)),
props = {
sum: start(s.sum, 1),
cells: start(s.cells, 1),
share: mode(s.share),
expect: X ? start(s.expect, 1) : 0,
heat: s.heat === false ? 0 : isNum(s.heat) ? s.heat : 1,
best: two ? start(s.best, 1) : 0,
};
if (s.t) props.t = s.t;
for (const c of C.concat(F.map(f => f.k))) props[c + ".on"] = 1;
R.forEach(([r], i) => {
props[r + ".on"] = 1;
C.forEach((c, j) => {
if (two) two.forEach((w, k) => (props[`${r}.${c}.${w}`] = vals[i][j][k]));
else props[`${r}.${c}`] = vals[i][j];
props[`${r}.${c}.on`] = 1;
});
});
return {
w: rw + n * cw + gx,
h: th + hh + m * ch + gy + fh,
fs: Math.min(fs, hs, X || s.unit ? 24 : 99),
C, R: names, two, more, sr, sc, X, th, fh, hh, gx, gy, rw, cw, ch, num: fs, hs, props, F,
asPct: big.length > 0 && Math.max(...big) <= 1.5 && F.every(f => f.src.includes("/")),
keep: ["sum", "cells", "share", "expect", "heat", "best", "t"],
alias: Object.fromEntries([...names, ...C].map(k => ["合计." + k, k + ".合计"]).concat(names.flatMap(r => [...C, ...F.map(f => f.k)].map(c => [`${c}.${r}`, `${r}.${c}`])))),
};
},
prepare(o, film) {
wait(film, o, "sum", "expect", "cells", "best");
const L = [];
for (const r of o.g.R) for (const c of o.g.C) for (const w of o.g.two || [""]) for (const k of o.tr[`${r}.${c}${w && "." + w}`].k) if (isNum(k.to)) L.push(k.to);
return { d: dec(L), neg: L.some(v => v < 0), max: Math.max(1e-9, ...L.map(Math.abs)) };
},
at(o, t) {
const g = o.g,
x = [-g.w / 2 + g.rw],
y = [-g.h / 2 + g.th + g.hh],
put = (P, k, full, slim) => P.push(P[P.length - 1] + lerp(Math.min(slim, full), full, V(o, k + ".on", t)));
g.C.forEach(c => put(x, c, g.cw, 26));
g.R.forEach(r => put(y, r, g.ch, 38));
const X = x[x.length - 1],
Y = y[y.length - 1];
return { x, y, X, Y, sx: X + g.gx, sy: Y + g.gy, x0: x[0] - g.rw, y0: y[0] - g.hh };
},
sums(o, t) {
const g = o.g,
on = k => V(o, k + ".on", t),
co = g.C.map(on),
R = g.R.map(() => [0, 0]),
C = g.C.map(() => [0, 0]),
T = [0, 0],
v = g.R.map((r, i) => {
const ro = on(r);
return g.C.map((c, j) => {
const raw = V(o, `${r}.${c}`, t),
k = isNum(raw) ? raw * ro * co[j] * on(`${r}.${c}`) : 0,
w = k < 0 ? 1 : 0;
R[i][w] += k;
C[j][w] += k;
T[w] += k;
return { raw, k };
});
});
return { v, R, C, T, r: R.map(p => p[0] + p[1]), c: C.map(p => p[0] + p[1]), t: T[0] + T[1] };
},
split(o, p, v) {
const g = o.g,
n = String(v).trim().split(/[\s,，]+/).map(Number);
return g.two && n.length === 2 && n.every(isNum) && o.tr[`${p}.${g.two[0]}`] ? g.two.map((w, k) => [`${p}.${w}`, n[k]]) : null;
},
game(o, t) {
const { R, C, two } = o.g,
v = R.map(r => C.map(c => two.map(w => V(o, `${r}.${c}.${w}`, t)))),
top = (k, L) => Math.max(...L.map(x => x[k])) - 1e-9,
ok = v.map((L, i) => L.map((x, j) => [x[0] >= top(0, v.map(M => M[j])), x[1] >= top(1, L)])),
eq = ok.flatMap((L, i) => L.map((x, j) => x[0] && x[1] && [i, j])).filter(Boolean),
name = ([i, j]) => `${R[i]} × ${C[j]}`;
return { v, ok, eq, say: !eq.length ? "没有这样的格子：不管停在哪，总有一方想改" : eq.length === 1 ? `谁都不想单方面改的：${name(eq[0])}` : `有 ${eq.length} 格，谁都不想单方面改：${eq.map(name).join("，")}` };
},
base: (S, m, i, j) => (m === "row" ? (i < 0 ? S.t : S.r[i]) : m === "col" ? (j < 0 ? S.t : S.c[j]) : S.t),
chi(o, S, t) {
const g = o.g,
open = k => V(o, k + ".on", t) > 0.5;
let x = 0,
low = 1e9;
S.v.forEach((L, i) =>
L.forEach((q, j) => {
const e = (S.r[i] * S.c[j]) / S.t;
if (e > 0) x += ((q.k - e) * (q.k - e)) / e;
if (open(g.R[i]) && open(g.C[j])) low = Math.min(low, e);
}),
);
const k = (g.R.filter(open).length - 1) * (g.C.filter(open).length - 1);
return { x, k, low, p: chiTail(x, k) };
},
hears(s) {
const R = rowsOf(s).map(r => r[0]),
C = colsOf(s),
L = [...R, ...C].map(k => [k, k]),
both = (a, b, k) => L.push([a + b, k], [`${a}的${b}`, k], [`${a}里${b}`, k]);
for (const r of R)
for (const c of C) {
both(r, c, `${r}.${c}`);
both(c, r, `${r}.${c}`);
}
for (const f of ratesOf(s)) {
L.push([f.k, f.k]);
for (const r of R) both(r, f.k, `${r}.${f.k}`);
}
if (s.sum != null || s.expect != null) {
const only = s.expect != null ? "" : ratesOf(s).length ? "c" : side(s.sum);
for (const k of [...(only === "c" ? [] : R), ...(only === "r" ? [] : C)]) both(k, "合计", k + ".合计");
L.push(["合计", "合计"]);
for (const f of ratesOf(s)) both("合计", f.k, "合计." + f.k);
if (!only) L.push(["总计", "总计"], ["总数", "总计"]);
}
if (s.expect != null) L.push(["卡方", "卡方"]);
if (twoOf(s)) L.push(["平衡", "平衡"], ["均衡", "平衡"]);
return L;
},
toggles: o => (o.g.more ? { 合计: "sum" } : {}),
spots: o => [...o.g.R, ...o.g.C, ...o.g.F.map(f => f.k)].concat(o.g.more ? ["合计", (o.g.sr ? o.g.R : o.g.C)[0] + ".合计"].concat(o.g.sr && o.g.sc ? "总计" : []) : [], o.g.X ? "卡方" : [], o.g.two ? "平衡" : []),
lights: (o, p) => (p === "sum" ? (o.g.more ? "合计" : null) : p === "expect" ? (o.g.X ? "卡方" : null) : ["share", "heat", "t", "cells", "best"].includes(p) ? null : undefined),
box(o, key, t) {
const g = o.g,
P = this.at(o, t),
i = g.R.indexOf(key),
j = g.C.indexOf(key);
if (i >= 0) return box(P.x0, P.y[i], P.X, P.y[i + 1]);
if (j >= 0) return box(P.x[j], P.y0, P.x[j + 1], P.Y);
for (let k = 0; k < g.F.length; k++) {
const n = g.F[k].k,
x = P.sx + k * g.cw,
i = key === n ? -2 : key === "合计." + n && g.sc ? -1 : g.R.findIndex(r => key === `${r}.${n}`);
if (i !== -1 || key === "合计." + n) return i === -2 ? box(x, P.y0, x + g.cw, P.Y) : i === -1 ? (g.sc ? box(x, P.sy, x + g.cw, P.sy + g.ch) : null) : box(x, P.y[i], x + g.cw, P.y[i + 1]);
}
if (g.two && key === "平衡") {
const [e] = this.game(o, t).eq;
return e ? box(P.x[e[1]], P.y[e[0]], P.x[e[1] + 1], P.y[e[0] + 1]) : box(-g.w / 2, g.h / 2 - g.fh, g.w / 2, g.h / 2);
}
if (g.X && key === "卡方") return box(-g.w / 2, g.h / 2 - g.fh, g.w / 2, g.h / 2);
if (g.more) {
if (key === "合计") return !g.sc ? box(P.sx, P.y0, P.sx + g.cw, P.Y) : !g.sr ? box(P.x0, P.sy, P.X, P.sy + g.ch) : box(P.x0, P.y0, P.sx + g.cw, P.sy + g.ch);
if (key === "总计") return !(g.sr && g.sc) ? null : box(P.sx, P.sy, P.sx + g.cw, P.sy + g.ch);
if (key.endsWith(".合计")) {
const k = key.slice(0, -3),
r = g.R.indexOf(k),
c = g.C.indexOf(k);
if (r >= 0 && g.sr) return box(P.sx, P.y[r], P.sx + g.cw, P.y[r + 1]);
if (c >= 0 && g.sc) return box(P.x[c], P.sy, P.x[c + 1], P.sy + g.ch);
}
}
for (let r = 0; r < g.R.length; r++)
for (let c = 0; c < g.C.length; c++) if (key === `${g.R[r]}.${g.C[c]}`) return box(P.x[c], P.y[r], P.x[c + 1], P.y[r + 1]);
return null;
},
draw(q, o, t, a) {
const g = o.g,
[nR, nC] = [g.R.length, g.C.length],
P = this.at(o, t),
S = g.two ? { v: g.R.map(() => g.C.map(() => ({ raw: "" }))) } : this.sums(o, t),
{ d, neg, max } = o.sim,
sum = g.more ? V(o, "sum", t) : 0,
X = g.X ? V(o, "expect", t) : 0,
open = V(o, "cells", t),
sh = o.tr.share.mix(t),
[mA, mB] = [mode(sh.from), mode(sh.to)],
su = mA === mB ? 1 : ease.io(sh.u),
heat = V(o, "heat", t),
on = k => V(o, k + ".on", t),
hot = k => LE.hot(o, t, k),
hR = g.R.map(hot),
hC = g.C.map(hot),
turn = (i, j) => (i + j) / (nR + nC),
soft = clamp(a * 2 - 0.9),
say = (m, k, i, j) => (m ? pct(k / this.base(S, m, i, j)) : num(k, d, neg));
kit.title(q, o, 0, -g.h / 2 + 24, t, a);
ruled(q, [P.x0, ...P.x], [P.y0, ...P.y], a, { ix: [1] });
const each = f =>
g.R.forEach((r, i) =>
g.C.forEach((c, j) => {
const b = box(P.x[j], P.y[i], P.x[j + 1], P.y[i + 1]),
vis = on(r) * on(c);
b.w -= 6;
b.h -= 6;
if (vis > 0.01) f(b, S.v[i][j], vis, clamp(open * 1.8 - 0.8 * turn(i, j)), i, j, `${r}.${c}`);
}),
);
each((b, v, vis, up, i, j, key) => {
const k0 = vis * up * on(key) * clamp(a * 2.4 - 1 - 0.3 * turn(i, j));
if (!isNum(v.raw) || k0 <= 0) return;
const flat = heat * (1 - X) * (1 - lerp(mA ? 1 : 0, mB ? 1 : 0, su)),
pts = Pen.rect(b.x, b.y, b.w, b.h, 7);
if (v.raw) q.fill(pts, { c: neg ? (v.raw < 0 ? "bad" : "ok") : "flow", a: k0 * flat * (0.06 + (0.34 * Math.abs(v.raw)) / max) });
for (const [m, k] of [[mA, 1 - su], [mB, su]]) {
const f = clamp(v.k / (this.base(S, m, i, j) || 1e9)) * k;
if (!m || f <= 0) continue;
const r = m === "col" ? Pen.rect(b.x, b.y + (b.h * (1 - f)) / 2, b.w, b.h * f, 4) : Pen.rect(b.x - (b.w * (1 - f)) / 2, b.y, b.w * f, b.h, 4);
q.fill(r, { c: "flow", a: 0.26 * k0 * (1 - X) });
}
if (X > 0 && S.t) {
const e = (S.r[i] * S.c[j]) / S.t;
q.fill(pts, { c: v.k < e ? "bad" : "ok", a: X * k0 * 0.45 * clamp(Math.abs(v.k - e) / (e || 1)) });
}
});
g.C.forEach((c, j) => {
const w = P.x[j + 1] - P.x[j],
x = P.x[j] + w / 2,
y = P.y0 + g.hh / 2;
kit.swash(q, x, y, w - 10, g.hh - 12, hC[j]);
if (on(c) < 1) hatch(q, P.x[j] + 3, P.y0 + 5, w - 6, P.Y - P.y0 - 10, { a: 0.45 * (1 - on(c)) * a });
q.text(c, x, y, { s: g.hs, c: g.two ? "flow" : "ink", a: on(c) * soft });
});
g.R.forEach((r, i) => {
const h = P.y[i + 1] - P.y[i],
y = P.y[i] + h / 2,
k = on(r);
kit.swash(q, P.x0 + g.rw / 2, y, g.rw - 12, h - 10, hR[i]);
if (k < 1) hatch(q, P.x[0] + 4, P.y[i] + 4, P.X - P.x[0] - 8, h - 8, { a: 0.45 * (1 - k) * a });
q.text(r, P.x0 + g.rw / 2, y, { s: lerp(Math.min(24, g.hs), g.hs, k), c: k < 0.5 ? "mute" : g.two ? "key" : "ink", p: clamp(a * 2.4 - 0.8 - i * 0.1) });
});
if (g.two) {
const w = Math.min(28, g.rw * 0.2);
seg(q, P.x0 + 8, P.y0 + 8, P.x[0] - 6, P.y[0] - 6, { c: "lead", w: 2, p: soft });
q.text(g.two[0], P.x0 + g.rw * 0.27, P.y0 + g.hh * 0.72, { s: w, c: "key", a: soft });
q.text(g.two[1], P.x0 + g.rw * 0.73, P.y0 + g.hh * 0.28, { s: w, c: "flow", a: soft });
} else if (o.spec.unit) q.text(`单位：${o.spec.unit}`, P.x0 + g.rw / 2, P.y0 + g.hh / 2, { s: 24, c: "mute", wt: 600, a: soft });
const roomy = g.ch >= 112;
each((b, v, vis, up, i, j, key) => {
const x = Math.min(hR[i].u, hC[j].u),
z = x > 0 ? { u: x, c: hR[i].c } : hot(key),
k0 = vis * on(key) * up * clamp(a * 2.6 - 1.2 - 0.4 * turn(i, j));
kit.swash(q, b.x, b.y, b.w, b.h, { u: z.u * vis, c: z.c }, 8);
if (up < 1) this.lid(q, b, up, vis * a);
frame(q, b, { u: z.u * vis, c: z.c }, { w: 7, r: 8, pad: 0 });
if (g.two) this.duel(q, o, t, b, i, j, k0);
if (v.raw === "" || k0 <= 0) return;
const y = b.y - X * g.ch * (roomy ? 0.27 : 0.2),
st = { s: g.num * (1 - 0.12 * X), a: k0, c: neg && v.raw < 0 ? "bad" : neg && v.raw > 0 ? "ok" : "ink", wt: 750 };
if (!isNum(v.raw)) return q.text(v.raw, b.x, b.y, st);
const word = m => (m ? say(m, v.k, i, j) : num(v.raw, d, neg));
swap(q, word(mA), word(mB), su, b.x, y, st);
if (!X || !S.t) return;
const e = (S.r[i] * S.c[j]) / S.t,
f = k => (mB ? pct(k / this.base(S, mB, i, j)) : num(k, Math.max(1, d))),
u = clamp(X * 2.2 - 0.8 - 0.4 * turn(i, j));
q.text(`该是 ${f(e)}`, b.x, b.y + g.ch * (roomy ? 0.03 : 0.22), { s: 24, c: "mute", p: u * k0, wt: 650 });
if (roomy) q.text(`${v.k < e ? "少" : "多"} ${f(Math.abs(v.k - e))}`, b.x, b.y + g.ch * 0.3, { s: 26, c: v.k < e ? "bad" : "ok", p: clamp(u * 2 - 1) });
});
const both = Math.max(...hR.map(h => h.u)) > 0 && Math.max(...hC.map(h => h.u)) > 0 ? { w: 3 } : {};
g.R.forEach((r, i) => frame(q, box(P.x0, P.y[i], P.X, P.y[i + 1]), hR[i], both));
g.C.forEach((c, j) => frame(q, box(P.x[j], P.y0, P.x[j + 1], P.Y), hC[j], both));
if (g.two) {
const p = clamp(V(o, "best", t) * 8 - 7),
s = this.game(o, t),
z = fit([s.say], g.w - 80, 48, 32);
q.tag(s.say, 0, g.h / 2 - 30, { s: z, c: s.eq.length ? "ink" : "bad", p });
}
if (g.F.length) this.rates(q, o, t, a, { P, S, sum, open, hot, on, hR });
if (g.more) this.total(q, o, t, a, { P, S, sum, mA, mB, su, d, neg, hot, say, on });
if (X > 0) {
const k = this.chi(o, S, t),
y = g.h / 2 - g.fh + 26,
B = `每格 差×差÷该是，加起来：卡方 ${num(k.x, 1)}。要是真没关系，碰巧差成这样的机会 ${k.p < 1e-4 ? "不到万分之一" : pct(k.p)}`,
s = fit([B], g.w, 40, 28);
q.text("该是多少 ＝ 行合计 × 列合计 ÷ 总计", 0, y, { s: 24, c: "mute", p: clamp(X * 2.5) });
kit.swash(q, 0, y + 42, LE.measure(B, s) + 20, 42, hot("卡方"));
q.text(B, 0, y + 42, { s, p: clamp(X * 3 - 2) });
}
},
rated: (g, v) => (!isFinite(v) ? "—" : g.asPct ? +(v * 100).toFixed(1) + "%" : num(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)),
rates(q, o, t, a, { P, S, sum, open, hot, on, hR }) {
const g = o.g,
{ cw, ch } = g;
g.F.forEach((f, k) => {
const x0 = P.sx + k * cw,
b = box(x0 + (k ? 3 : 0), P.y0, x0 + cw - 3, P.Y),
u = on(f.k),
h = hot(f.k),
p = clamp(a * 2 - 0.6) * u;
dash(q, b, (1 - u) * a * 0.9);
if (u <= 0) return;
q.solid(Pen.rect(b.x, b.y, b.w, b.h, 12), { fill: "card", p: Math.min(a, u), w: 4, seed: 11 + k });
kit.swash(q, b.x, P.y0 + g.hh / 2, b.w - 10, g.hh - 12, h);
q.text(f.k, b.x, P.y0 + g.hh / 2, { s: g.hs, a: p });
seg(q, b.x - b.w / 2 + 6, P.y[0], b.x + b.w / 2 - 6, P.y[0], { c: "ink", w: 3.4, a: p });
const put = (y, hh, v, key, vis, extra) => {
const m = hot(key),
z = m.u > 0 ? m : extra && h.u > 0 && extra.u > 0 ? extra : { u: 0 };
kit.swash(q, b.x, y, b.w - 8, hh - 8, z.u ? { u: z.u * vis, c: z.c } : z, 8);
q.text(this.rated(g, v), b.x, y, { s: g.num, wt: 800, a: vis });
if (z.u) frame(q, { x: b.x, y, w: b.w - 6, h: hh - 6 }, { u: z.u * vis, c: z.c }, { w: 6, r: 8, pad: 0 });
};
g.R.forEach((r, i) => put((P.y[i] + P.y[i + 1]) / 2, P.y[i + 1] - P.y[i], rate(f, g.C, S.v[i].map(v => v.raw)), `${r}.${f.k}`, p * on(r) * ramp(0.2, 1, open), hR[i]));
frame(q, b, h);
if (!g.sc) return;
const e = box(b.x - b.w / 2, P.sy, b.x + b.w / 2, P.sy + ch),
up = ramp(0.8, 1, sum);
dash(q, e, (1 - up) * a * 0.9 * u);
if (up > 0) {
q.solid(Pen.rect(e.x, e.y, e.w, e.h, 12), { fill: "card", p: Math.min(a, up), w: 4, seed: 15 + k });
put(e.y, ch, rate(f, g.C, S.c), "合计." + f.k, up * u);
}
});
},
duel(q, o, t, b, i, j, a) {
if (a <= 0) return;
const g = o.g,
{ v, ok, eq } = this.game(o, t),
u = V(o, "best", t),
won = eq.some(e => e[0] === i && e[1] === j) ? ramp(0.86, 1, u) : 0;
if (won > 0) {
kit.swash(q, b.x, b.y, b.w, b.h, { u: 0.9 * won, c: "ink" }, 8);
q.line(Pen.rect(b.x, b.y, b.w - 2, b.h - 2, 10), { c: "ink", w: 8, close: true, p: won, seed: 4 });
}
[["key", -1, j / g.C.length, 1 / g.C.length], ["flow", 1, 1 + i / g.R.length, 1 / g.R.length]].forEach(([c, d, from, len], k) => {
const x = b.x + d * b.w * 0.24,
y = b.y - d * b.h * 0.2,
turn = u * 2.36 - from,
look = clamp(turn / len / 0.35) * (1 - ramp(0.85, 1, turn / len)),
s = num(v[i][j][k], o.sim.d);
if (look > 0 && turn < len) q.fill(Pen.oval(x, y, g.num * 0.95), { c: q.col(c, "soft"), a: look * a });
q.text(s, x, y, { s: g.num, c, wt: 800, a });
if (ok[i][j][k]) q.line(Pen.oval(x, y, Math.max(LE.measure(s, g.num) / 2 + 14, g.num * 0.82), g.num * 0.78, -2, 1.06), { c, w: 6, p: ramp(0.45, 0.95, turn / len), seed: i * 3 + j + k });
});
},
lid(q, b, up, a) {
const h = b.h * (1 - ease.io(up)),
c = { x: b.x, y: b.y - (b.h - h) / 2 };
if (h < 3) return;
kit.swash(q, c.x, c.y, b.w, h, { u: a, c: "mute" }, 8);
hatch(q, c.x - b.w / 2 + 4, c.y - h / 2 + 4, b.w - 8, h - 8, { a: 0.28 * a, gap: 20 });
q.line(Pen.rect(c.x, c.y, b.w, h, 8), { c: "lead", w: 2.6, close: true, a, rough: 0.5 });
},
total(q, o, t, a, { P, S, sum, mA, mB, su, d, neg, hot, say, on }) {
const g = o.g,
{ cw, ch, sr, sc } = g,
both = sr && sc,
[nR, nC] = [g.R.length, g.C.length],
all = hot("合计"),
col = box(P.sx, P.y0, P.sx + cw, P.Y),
row = box(P.x0, P.sy, P.X, P.sy + ch),
end = box(P.sx, P.sy, P.sx + cw, P.sy + ch),
uR = i => (both ? ramp(0.02 + (0.12 * i) / nR, 0.36 + (0.12 * i) / nR, sum) : ramp(0.04 + (0.3 * i) / nR, 0.66 + (0.3 * i) / nR, sum)),
uC = j => (both ? ramp(0.42 + (0.12 * j) / nC, 0.74 + (0.12 * j) / nC, sum) : ramp(0.04 + (0.3 * j) / nC, 0.66 + (0.3 * j) / nC, sum)),
uT = ramp(0.8, 1, sum),
top = L => Math.max(1e-9, ...L.map(p => Math.max(p[0], -p[1])));
[sr && [col, ramp(0, 0.3, sum), 5], sc && [row, both ? ramp(0.4, 0.7, sum) : ramp(0, 0.3, sum), 7], both && [end, ramp(0.76, 0.96, sum), 9]].filter(Boolean).forEach(([b, p, seed]) => {
dash(q, b, (1 - p) * a * 0.9);
if (p > 0) q.solid(Pen.rect(b.x, b.y, b.w, b.h, 12), { fill: "card", p: Math.min(a, p), w: 4, seed });
if (b !== end) frame(q, b, all);
});
for (const [x, y, p] of [sr && [col.x, P.y0 + g.hh / 2, uR(0)], sc && [P.x0 + g.rw / 2, row.y, uC(0)]].filter(Boolean)) {
kit.swash(q, x, y, LE.measure("合计", g.hs) + 24, g.hs * 1.5, all);
q.text("合计", x, y, { s: g.hs, c: p > 0.4 ? "ink" : "lead", a: clamp(a * 2 - 0.9) });
}
const lanes = (b, pn, m, k) => {
if (!neg || k <= 0 || b.h < 58) return;
const x = b.x - b.w * 0.37,
y = b.y + Math.min(b.h / 2 - 18, g.num * 0.62 + 2);
[["ok", pn[0], 0], ["bad", -pn[1], 9]].forEach(([c, v, dy]) => {
const l = (v / m) * b.w * 0.74;
if (l > 0.5) seg(q, x, y + dy, x + l, y + dy, { c, w: 6, a: k, rough: 0 });
});
};
const trip = (vals, pts, u, dir, b, i, j, two, m, h, vis) => {
if (u <= 0 || vis <= 0) return;
const e = pts[pts.length - 1],
s = lerp(pts[0][dir], e[dir], u),
pn = [0, 0];
vals.forEach((v, k) => (pn[v < 0 ? 1 : 0] += v * (u >= 1 ? 1 : clamp((s - pts[k][dir]) / (pts[k + 1][dir] - pts[k][dir] || 1) + 0.55))));
const k = pn[0] + pn[1],
rest = ramp(0.86, 1, u),
up = neg && b.h >= 58 ? -7 : 0;
kit.swash(q, b.x, b.y, b.w - 10, b.h - 10, h);
if (rest < 1) q.tag(num(k, d, neg), dir ? e[0] : s, (dir ? s : e[1]) + up * rest, { s: Math.min(34, g.num), c: "key", p: Math.min(1, u * 8) * (1 - rest) });
if (rest > 0) swap(q, say(mA, k, i, j), say(mB, k, i, j), su, b.x, b.y + up, { s: g.num, c: neg && Math.abs(k) > 1e-9 ? (k < 0 ? "bad" : "ok") : "ink", wt: 800, a: rest * vis });
lanes(b, two, m, rest * vis);
frame(q, b, h, { pad: -2 });
};
const cx = g.C.map((c, j) => (P.x[j] + P.x[j + 1]) / 2),
cy = g.R.map((r, i) => (P.y[i] + P.y[i + 1]) / 2),
T = top([S.T]);
if (sr) g.R.forEach((r, i) => trip(S.v[i].map(v => v.k), [...cx, col.x].map(x => [x, cy[i]]), uR(i), 0, box(P.sx, P.y[i], P.sx + cw, P.y[i + 1]), i, -1, S.R[i], top(S.R), hot(r + ".合计"), on(r)));
if (sc) g.C.forEach((c, j) => trip(S.v.map(L => L[j].k), [...cy, row.y].map(y => [cx[j], y]), uC(j), 1, box(P.x[j], P.sy, P.x[j + 1], P.sy + ch), -1, j, S.C[j], top(S.C), hot(c + ".合计"), on(c)));
if (both && uT < 1) trip(S.r, [...cy, end.y].map(y => [end.x, y]), Math.min(uT, 0.86), 1, end, -1, -1, S.T, T, { u: 0 }, 1);
if (both) trip(S.c, [...cx, end.x].map(x => [x, end.y]), uT, 0, end, -1, -1, S.T, T, hot("总计"), 1);
if (sum >= 1 && !mB)
g.R.forEach((r, i) =>
g.C.forEach((c, j) => {
const m = o.tr[`${r}.${c}`].mix(t);
if (m.u <= 0 || m.u >= 1 || !isNum(m.from) || !isNum(m.to) || m.from === m.to) return;
const e = ease.io(m.u),
z = { s: 26, c: "key", p: (1 - ramp(0.75, 1, m.u)) * clamp(m.u * 6) };
if (sr) q.tag(num(m.to - m.from, d, true), lerp(cx[j], P.X, e), cy[i] - ch * 0.3, z);
if (sc) q.tag(num(m.to - m.from, d, true), cx[j] + cw * 0.28, lerp(cy[i], P.Y, e), z);
}),
);
},
reads(o, t) {
const g = o.g;
if (g.two) return {};
const S = this.sums(o, t),
k = g.X ? this.chi(o, S, t) : null;
const own = Object.fromEntries(g.F.flatMap(f => g.R.map((r, i) => [`${r}.${f.k}`, rate(f, g.C, S.v[i].map(v => v.raw))]).concat([["合计." + f.k, rate(f, g.C, S.c)]])).filter(x => isFinite(x[1])));
return Object.assign(own, { 总计: S.t }, Object.fromEntries(g.R.map((r, i) => [r + ".合计", S.r[i]]).concat(g.C.map((c, j) => [c + ".合计", S.c[j]]))), k ? { 卡方: k.x, P值: k.p } : null);
},
tell(o, t) {
const g = o.g,
S = g.two ? null : this.sums(o, t),
d = o.sim.d,
open = k => V(o, k + ".on", t) > 0.5,
m = mode(V(o, "share", t));
if (g.two) {
const s = this.game(o, t);
return `收益表，格子里前一个是${g.two[0]}得的，后一个是${g.two[1]}得的：${g.R.map((r, i) => g.C.map((c, j) => `${r}、${c} 得 ${s.v[i][j].map(x => num(x, d)).join(" 和 ")}`).join("；")).join("；")}${V(o, "best", t) > 0.9 ? "。" + s.say : ""}`;
}
const seen = V(o, "cells", t) > 0.5,
one = (i, j) => (isNum(S.v[i][j].raw) ? (m ? pct(S.v[i][j].k / this.base(S, m, i, j)) : num(S.v[i][j].raw, d)) : S.v[i][j].raw || "空"),
L = g.R.map((r, i) =>
open(r)
? `${r}：${[...(seen ? g.C.map((c, j) => open(c) && `${c} ${one(i, j)}`) : ["格子盖着"]), ...g.F.map(f => open(f.k) && `${f.k} ${this.rated(g, rate(f, g.C, S.v[i].map(v => v.raw)))}`), g.sr && V(o, "sum", t) > 0.5 && `合计 ${num(S.r[i], d)}`].filter(Boolean).join("、")}`
: `${r} 折起来了，没算`,
);
if (g.sc && V(o, "sum", t) > 0.9) L.push(`列合计 ${g.C.map((c, j) => `${c} ${num(S.c[j], d)}`).concat(g.F.map(f => `${f.k} ${this.rated(g, rate(f, g.C, S.c))}`)).join("、")}${g.sr ? `，总计 ${num(S.t, d)}` : ""}`);
if (g.X && V(o, "expect", t) > 0.5) {
const k = this.chi(o, S, t);
L.push(`卡方 ${num(k.x, 2)}，自由度 ${k.k}，碰巧差成这样的机会 ${pct(k.p)}`);
}
return `表“${o.spec.t || o.id}”${m ? `（${{ row: "每行", col: "每列", all: "整张" }[m]}算 100%）` : ""}：${L.join("；")}`;
},
check(o, say, film) {
const s = o.spec,
g = o.g,
C = colsOf(s),
R = rowsOf(s),
flat = g.two ? [] : R.flatMap(r => r[1].map(cell)),
words = flat.filter(v => v !== "" && !isNum(v)),
all = [...C, ...R.map(r => r[0]), ...g.F.map(f => f.k)],
twin = all.find((n, i) => all.indexOf(n) !== i),
ask = used(film, o, "expect") ? "expect" : "sum";
if (!C.length || !R.length) return say("error", '要写列名和每一行的数：{ "is": "grid", "cols": ["线上", "线下"], "rows": { "华东": [30, -28], "华南": [-6, 5] } }');
oddWords(say, all);
for (const [r, v] of R) if (v.length !== C.length) say("error", `“${r}”这一行有 ${v.length} 个数，cols 有 ${C.length} 列：对齐，空着的写 null`);
if (twin) say("error", `“${twin}”出现了两次：行名和列名都不能重，不然点名点不清`);
if (g.two) {
const bad = R.flatMap(([r, v]) => v.map((x, j) => (Array.isArray(x) && x.length === 2 && x.every(isNum) ? "" : `${r}.${C[j]}`))).find(Boolean);
if (bad) say("error", `“${bad}”不是一对数：收益表每一格都写成 [${g.two[0]}得的, ${g.two[1]}得的]，像 [5, 5]`);
if (!Array.isArray(s.pair) || s.pair.length !== 2 || s.pair[0] === s.pair[1]) say("error", '格子里是一对数，要写明是谁和谁：加上 "pair": ["我", "他"]，前一个是行这一方，后一个是列那一方');
oddWords(say, g.two);
for (const k of ["sum", "share", "expect", "heat"]) if (s[k] != null || used(film, o, k)) say("error", `一对数的格子没有 ${k}：两方得的不能加在一起。去掉它，要看结局用 best`);
if (R.length > 4 || C.length > 4) say("warn", "收益表超过四行四列就看不过来，合成两三种选择");
return;
}
if (used(film, o, "best")) say("error", 'best 是给一对数的收益表用的：格子写成 [2, 2]，再加上 "pair": ["我", "他"]');
if (all.some(n => /^(合计|总计)$/.test(n))) say("error", '合计由引擎算，别自己写一行、写一列：删掉它，加上 "sum": true');
if (!g[{ sum: "more", expect: "X" }[ask]] && used(film, o, ask)) say("error", `要让${ask === "expect" ? "“该是多少”" : "合计"}长出来，先在表里写上 "${ask}": true，把位子留好`);
if (s.rate && !g.F.length) say("error", 'rate 写成 "rate": { "成交率": "成交 / 客流" }：左边是新一列的名字，右边用列名写算式');
for (const f of g.F) if (f.bad) say("error", `rate 的“${f.k}”${f.bad}`);
if (g.F.length && (g.X || o.tr.share.k.some(k => mode(k.to)))) say("error", "写了 rate 的表，几列单位不一样，expect 和 share 用不上：去掉一样");
if (g.F.length && side(s.sum) === "r") say("error", 'rate 那几列已经在每一行的右边了：要总的那一行写 "sum": true，不要就别写 sum');
if (typeof s.sum === "string" && !side(s.sum)) say("error", `sum 不认识“${s.sum}”：两边都要写 true，只要每一行的写 "rows"，只要每一列的写 "cols"`);
if (g.more && words.length) say(words.length === flat.length ? "error" : "warn", `格子里写的是字（“${words[0]}”），加不进合计：写成光秃秃的数，单位放进 "unit"`);
if (!g.more && o.tr.cells.k[0].to < 1) say("warn", '格子盖着，又没有合计，什么都看不到：加上 "sum": true');
if ((g.X || o.tr.share.k.some(k => mode(k.to))) && flat.some(v => v < 0)) say("error", `有正有负，算${g.X ? "“该是多少”" : "占比"}没有意思：这两样只给“各有多少个”的表用`);
for (const v of new Set([s.share, ...o.tr.share.k.map(k => k.to)])) if (v && !mode(v) && v !== "none") say("error", `share 不认识“${v}”：row 是一行算 100%，col 是一列，all 是整张，none 变回原来的数`);
if (g.X && !flat.some(v => v < 0)) {
const k = this.chi(o, this.sums(o, 1e9), 1e9);
if (k.low < 5) say("warn", `有的格子“该是多少”只有 ${num(k.low, 1)}，不到 5，卡方不准：数再多一些，或者把小的几行并起来`);
}
if (R.length > 8 || C.length > 7) say("warn", `${R.length} 行 ${C.length} 列，看不过来：留最说明问题的几行，别的并成“其他”`);
},
});
const SIGN = [
["=", "↔", /^(<->|<=>|<>|↔|当且仅当)/],
[">", "→", /^(->|=>|>|→|推出)/],
["&", "∧", /^(&&?|∧|并且|而且|且)/],
["|", "∨", /^(\|\|?|∨|或者|或)/],
["!", "¬", /^(!|¬|~|并非|不是|非)/],
["(", "(", /^[(（]/],
[")", ")", /^[)）]/],
],
logic = (src, vars) => {
const s = String(src),
L = [],
names = vars.map((v, i) => [v, i]).sort((a, b) => b[0].length - a[0].length);
for (let i = 0; i < s.length; ) {
if (/\s/.test(s[i])) {
i++;
continue;
}
const rest = s.slice(i),
v = names.find(([n]) => n && rest.startsWith(n) && !(/^\w+$/.test(n) && /\w/.test(rest[n.length] || ""))),
k = !v && SIGN.find(x => x[2].test(rest));
if (!v && !k) throw new Error(`“${rest.split(/[\s!&|()<\->]/)[0] || rest[0]}”不在 vars 里，也不是认得的记号`);
const raw = v ? v[0] : rest.match(k[2])[0];
L.push(v ? { v: v[1], t: v[0], key: v[0] } : { op: k[0], t: /[\u4e00-\u9fa5]/.test(raw) ? raw : k[1], key: k[0] === "=" ? "<>" : k[0] });
i += raw.length;
}
let i = 0;
const is = op => L[i] && L[i].op === op && ++i,
level = (op, next, f, right) => () => {
let a = next();
while (is(op)) {
const x = a,
b = right ? level(op, next, f, right)() : next();
a = e => f(x(e), b(e));
}
return a;
},
atom = () => {
if (is("!")) {
const a = atom();
return e => !a(e);
}
if (is("(")) {
const a = iff();
if (!is(")")) throw new Error("括号没有配对");
return a;
}
const q = L[i++];
if (!q || q.v == null) throw new Error("少了一个变量，或者两个记号挨在一起");
return e => e[q.v];
},
and = level("&", atom, (a, b) => a && b),
or = level("|", and, (a, b) => a || b),
imp = level(">", or, (a, b) => !a || b, true),
iff = level("=", imp, (a, b) => a === b);
const f = iff();
if (i < L.length) throw new Error(`“${L[i].t}”多出来了，它前面少一个 -> 或 & 之类的记号`);
return { f, t: L.map(x => (x.op && !"!()".includes(x.op) ? ` ${x.t} ` : x.t)).join(""), key: L.map(x => x.key).join("") };
},
beam = (o, t, same) => LE.hot(o, t, ...[...(o.lamps || new Map()).keys()].filter(k => k && same(k))),
CN = "零一二三四五六七八九";
part("truth", {
glow: true,
z: 1,
grow: 1,
tall: { w: 880, h: 720 },
inline: { w: 700, h: 500 },
pace: { row: 1.6, keep: 2.8, same: 1.8 },
read(s) {
const vars = arr(s.vars).map(String).slice(0, 4),
K = vars.map((v, i) => ({ t: v, key: v, v: i, f: e => e[i] })),
bad = [],
add = (src, name) => {
let q;
try {
q = logic(src, vars);
} catch (e) {
bad.push(`式子“${src}”看不懂：${e.message}。写成 "P -> Q"、"!P | Q" 这样，变量先列进 vars`);
return null;
}
const old = K.find(k => k.key === q.key);
if (old) return old;
if (name) Object.assign(q, { sub: q.t, t: name });
K.push(q);
return q;
},
L = x => (x == null ? [] : Array.isArray(x) ? x.flatMap(v => (v && typeof v === "object" ? L(v) : [[v]])) : typeof x === "object" ? Object.entries(x).map(([n, v]) => [v, n]) : [[x]]);
const cols = L(s.cols).map(x => add(...x)).filter(Boolean),
given = L(s.given).map(x => add(...x)).filter(Boolean),
so = L(s.so).map(x => add(...x))[0] || null;
return { vars, K, cols: cols.filter(k => k.v == null), given, so, bad };
},
make(s) {
const R = this.read(s),
{ vars, K, given, so } = R,
n = vars.length || 1,
N = 2 ** n,
W = s.w || 1120,
H = s.h || 620,
th = s.t ? 60 : 0,
bh = given.length || so ? 40 : 0,
hh = K.some(k => k.sub) ? 84 : 60,
fh = bh || R.cols.length > 1 ? 66 : 0,
ch = clamp((H - th - bh - hh - fh) / N, 32, 78),
no = 84,
room = (W - no) / Math.max(1, K.length);
const need = x => K.map(k => Math.max(110, wide([k.t], x) + 40, k.sub ? wide([k.sub], x * 0.76) + 30 : 0));
let size = 34,
ws = need(size);
const sum = L => L.reduce((a, b) => a + b, 0);
while (sum(ws) > W - no && size > 16) ws = need(--size);
const more = Math.max(0, Math.min(200 * K.length, W - no) - sum(ws)) / K.length;
ws = ws.map(w => w + more);
const x = [0];
for (const w of ws) x.push(x[x.length - 1] + w);
const w = no + sum(ws),
vals = Array.from({ length: N }, (_, r) => {
const e = Array.from({ length: n }, (_, i) => !((r >> (n - 1 - i)) & 1));
return K.map(k => !!k.f(e));
}),
at = k => K.indexOf(k),
live = given.length ? vals.map(v => given.findIndex(g => !v[at(g)])) : vals.map(() => -1),
stay = live.map((v, r) => (v < 0 ? r : -1)).filter(r => r >= 0),
broke = so ? stay.filter(r => !vals[r][at(so)]) : [];
const props = { row: start(s.row, N), keep: given.length ? start(s.keep, 1) : 0, same: s.same == null ? 0 : start(s.same, 1) };
if (s.t) props.t = s.t;
return Object.assign(R, { w, h: th + bh + hh + N * ch + fh, fs: Math.min(24, size, K.some(k => k.sub) ? size * 0.76 : 99), hs: size, N, th, bh, hh, fh, ch, no, x: x.map(v => v - w / 2 + no), vals, live, stay, broke, props, keep: ["row", "keep", "same", "t"] });
},
prepare(o, film) {
wait(film, o, "row", "keep");
},
row: k => {
const m = String(k).match(/^第?([\d零一二三四五六七八九十]+)行$/);
return m ? (/\d/.test(m[1]) ? +m[1] : m[1] === "十" ? 10 : CN.indexOf(m[1])) - 1 : -1;
},
cols(o, key) {
const g = o.g,
c = String(key).replace(/\s/g, "").replace(/<->|<=>|↔/g, "<>").replace(/->|=>|→/g, ">").replace(/¬|~/g, "!").replace(/∧|&&/g, "&").replace(/∨|\|\|/g, "|");
if (key === "前提") return g.given.map(k => g.K.indexOf(k));
if (key === "结论") return g.so ? [g.K.indexOf(g.so)] : [];
return g.K.map((k, i) => (k.t === key || k.key === c ? i : -1)).filter(i => i >= 0);
},
hears(s) {
const R = this.read(s),
L = R.K.map(k => [k.t, k.key]);
for (let i = 1; i <= 2 ** R.vars.length; i++) L.push([`第${CN[i]}行`, `第${i}行`], [`第 ${i} 行`, `第${i}行`], [`第${i}行`, `第${i}行`]);
if (R.given.length) L.push(["前提", "前提"]);
if (R.so) L.push(["结论", "结论"], ["反例", "反例"]);
return L;
},
spots: o => [...o.g.K.map(k => k.t.replace(/\s/g, "")), "第1行"].concat(o.g.given.length ? "前提" : [], o.g.so ? ["结论", "反例"] : [], o.g.fh ? "结果" : []),
lights: (o, p) => (p === "keep" ? "前提" : null),
box(o, key, t) {
const g = o.g,
y0 = -g.h / 2 + g.th,
y1 = y0 + g.bh + g.hh,
L = this.cols(o, key),
r = key === "反例" ? (g.broke.length ? g.broke[0] : -1) : this.row(key);
if (L.length) return LE.union(L.map(c => box(g.x[c], y0, g.x[c + 1], y1 + g.N * g.ch)));
if (r >= 0 && r < g.N) return box(-g.w / 2, y1 + r * g.ch, g.w / 2, y1 + (r + 1) * g.ch);
if (key === "反例" && g.so) return box(-g.w / 2, g.h / 2 - g.fh, g.w / 2, g.h / 2);
return key === "结果" && g.fh ? box(-g.w / 2, g.h / 2 - g.fh, g.w / 2, g.h / 2) : null;
},
verdict(o, t) {
const g = o.g,
done = clamp((V(o, "row", t) - g.N + 0.1) * 10),
list = L => L.map(r => r + 1).join("、"),
keep = clamp((V(o, "keep", t) - 0.84) / 0.16) * done,
same = clamp((V(o, "same", t) - 0.8) / 0.2) * done;
if (g.given.length && keep > 0) {
if (!g.stay.length) return { t: "没有一行能让前提全真：前提自己打架了", c: "bad", p: keep };
if (!g.so) return { t: `前提全真的，只剩第 ${list(g.stay)} 行`, c: "ink", p: keep };
if (g.broke.length) return { t: `站不住：第 ${list(g.broke)} 行前提全真，结论却是假`, c: "bad", p: keep };
return { t: `站得住：前提全真的只有第 ${list(g.stay)} 行，结论也${g.stay.length > 1 ? "都" : ""}真`, c: "ok", p: keep };
}
if (g.cols.length > 1 && same > 0) {
const D = this.differ(o);
return D.length ? { t: `第 ${list(D)} 行不一样：不是一回事`, c: "bad", p: same } : { t: "每一行都一样：说的是同一件事", c: "ok", p: same };
}
return null;
},
differ: ({ g }) => g.vals.map((v, r) => (g.cols.some(k => v[g.K.indexOf(k)] !== v[g.K.indexOf(g.cols[0])]) ? r : -1)).filter(r => r >= 0),
draw(q, o, t, a) {
const g = o.g,
{ N, K, x } = g,
y0 = -g.h / 2 + g.th,
yh = y0 + g.bh,
y1 = yh + g.hh,
L = -g.w / 2,
s = clamp(V(o, "row", t), 0, N),
keep = V(o, "keep", t),
same = V(o, "same", t),
nv = g.vars.length,
m = K.length - nv || 1,
mid = r => y1 + (r + 0.5) * g.ch,
cx = c => (x[c] + x[c + 1]) / 2,
fs = Math.min(36, g.ch * 0.62),
ready = clamp(a * 2 - 0.9);
kit.title(q, o, 0, -g.h / 2 + 24, t, a);
ruled(q, [L, ...x], [yh, ...Array.from({ length: N + 1 }, (_, r) => y1 + r * g.ch)], a, { ix: [1, nv + 1] });
K.forEach((k, c) => {
const h = beam(o, t, w => this.cols(o, w).includes(c)),
w = x[c + 1] - x[c],
role = g.given.includes(k) ? "前提" : g.so === k ? "结论" : "";
kit.swash(q, cx(c), yh + g.hh / 2, w - 12, g.hh - 12, h);
q.text(k.t, cx(c), yh + g.hh / 2 - (k.sub ? 15 : 0), { s: g.hs, p: clamp(a * 2.2 - 0.7 - c * 0.1) });
if (k.sub) q.text(k.sub, cx(c), yh + g.hh / 2 + 21, { s: g.hs * 0.76, c: "mute", p: ready });
if (role) q.tag(role, cx(c), y0 + 17, { s: 24, c: role === "结论" ? "flow" : "ink", p: ready, w: 3 });
});
const i = Math.min(N - 1, Math.floor(s)),
u = s - i,
ry = mid(i ? i - 1 + ramp(0, 0.18, u) : 0),
band = { u: Math.min(clamp(s * 8), s >= N ? 0 : 1 - ramp(0.94, 1, i === N - 1 ? u : 0)), c: "key" };
kit.swash(q, 0, ry, g.w - 8, g.ch - 5, { u: 0.75 * band.u, c: "key" }, 8);
for (let r = 0; r < N; r++) {
const v = g.vals[r],
y = mid(r),
kill = g.live[r],
done = clamp((s - r - 0.9) * 10),
n = Math.max(1, g.given.length),
cut = kill < 0 ? 0 : ramp((0.8 * kill) / n, (0.8 * (kill + 1)) / n, keep) * done,
won = kill < 0 && g.given.length ? ramp(0.8, 1, keep) * done : 0,
hr = beam(o, t, w => (w === "反例" ? g.broke.includes(r) : this.row(w) === r)),
dim = 1 - 0.62 * cut;
kit.swash(q, 0, y, g.w - 8, g.ch - 5, { u: 0.7 * won, c: g.so && !v[K.indexOf(g.so)] ? "bad" : "ok" }, 8);
kit.swash(q, 0, y, g.w - 8, g.ch - 5, hr, 8);
q.text(r + 1, L + g.no / 2, y, { s: Math.min(26, fs), c: "mute", wt: 600, a: ready * dim });
K.forEach((k, c) => {
const p = k.v != null ? clamp(a * 2.6 - 1.2 - 0.6 * (r / N)) : clamp((s - r - 0.2 - (0.62 * (c - nv)) / m) * 6) * ready;
if (p <= 0) return;
const guilty = kill >= 0 && k === g.given[kill] && cut > 0,
z = LE.ease.back(p);
q.text(v[c] ? "真" : "假", cx(c), y, { s: fs * (k.v != null ? 1 : z), c: guilty ? "bad" : v[c] ? "ok" : "mute", wt: v[c] || guilty ? 800 : 600, a: Math.min(1, p * 2) * (guilty ? 1 : dim) });
if (won > 0 && k === g.so) q.line(Pen.oval(cx(c), y, fs * 0.86, Math.min(fs * 0.78, g.ch * 0.46), -2, 1.05), { c: v[c] ? "ok" : "bad", w: 5.5, p: won });
});
if (cut > 0) q.line([[L + g.no * 0.3, y + 3], [0, y - 2], [g.w / 2 - 26, y + 2]], { c: "mute", w: 4, p: cut, seed: r + 2, a: 0.8 });
frame(q, box(L, y - g.ch / 2, g.w / 2, y + g.ch / 2), hr, { pad: -3, r: 8 });
}
frame(q, { x: 0, y: ry, w: g.w - 6, h: g.ch - 4 }, band, { pad: 0, r: 8, w: 5 });
K.forEach((k, c) => frame(q, box(x[c], yh, x[c + 1], y1 + N * g.ch), beam(o, t, w => this.cols(o, w).includes(c))));
if (same > 0)
g.cols.slice(1).forEach((k, j) => {
const c = K.indexOf(k),
d = K.indexOf(g.cols[j]);
for (let r = 0; r < N; r++) {
const eq = g.vals[r][c] === g.vals[r][d],
p = clamp(same * 2.4 - 1.4 * (r / N)) * clamp((s - r - 0.9) * 10);
q.text(eq ? "＝" : "≠", (cx(c) + cx(d)) / 2, mid(r), { s: fs, c: eq ? "ok" : "bad", wt: 800, a: p, halo: 8 });
}
});
const w = this.verdict(o, t);
if (w) {
const z = fit([w.t], g.w - 50, 48, 32);
q.tag(w.t, 0, g.h / 2 - g.fh / 2 + 6, { s: z, c: w.c, p: w.p });
frame(q, { x: 0, y: g.h / 2 - g.fh / 2 + 6, w: LE.measure(w.t, z) + 48, h: 58 }, beam(o, t, k => k === "结果"), { r: 28 });
}
},
tell(o, t) {
const g = o.g,
s = Math.floor(V(o, "row", t) + 1e-6),
w = this.verdict(o, t),
L = g.vals.slice(0, s).map((v, r) => `第 ${r + 1} 行 ${g.K.map((k, c) => `${k.t} ${v[c] ? "真" : "假"}`).join("、")}`);
return `真值表，共 ${g.N} 种情况，算到第 ${s} 行。${L.join("；")}${w && w.p > 0.5 ? "。" + w.t : ""}`;
},
check(o, say, film) {
const s = o.spec,
g = o.g;
if (!g.vars.length) return say("error", '要写有哪几个变量、算哪几列：{ "is": "truth", "vars": ["P", "Q"], "cols": ["P -> Q", "!P | Q"] }');
for (const m of g.bad) say("error", m);
oddWords(say, g.vars);
if (g.vars.length > 3) say("error", `${s.vars.length} 个变量要排 ${2 ** s.vars.length} 行，看不过来：最多三个，把确定的那个先定下来`);
if (g.K.length === g.vars.length && !g.bad.length) say("error", '只有变量，没有要算的列：在 cols 里写上式子，像 "P -> Q"');
if (s.so && !g.given.length) say("error", '写了结论 so，没写前提 given：像 "given": ["P -> Q", "P"], "so": "Q"');
if (!g.given.length && used(film, o, "keep")) say("error", 'keep 要留下“前提全真”的行，可没写前提：加上 "given": ["P -> Q", "P"]');
if (g.cols.length < 2 && used(film, o, "same")) say("error", "same 是拿几列逐行对，cols 里至少要有两条式子");
const top = Math.max(...o.tr.row.k.map(k => +k.to || 0));
if (top > g.N) say("warn", `一共只有 ${g.N} 行，row 拧到了 ${top}`);
if (used(film, o, "keep") && o.tr.row.at(film.total) < g.N) say("warn", `还没扫完就去挑行了：先 row ${g.N}，再 keep 1`);
const odd = g.vars.find((_, i) => g.K.length > g.vars.length && g.vals.every((v, r) => {
const twin = g.vals[r ^ (1 << (g.vars.length - 1 - i))];
return g.K.every((k, c) => k.v != null || v[c] === twin[c]);
}));
if (odd) say("warn", `变量“${odd}”是真是假，哪一列都不受影响：是不是漏写进式子了，不需要就从 vars 里拿掉`);
},
});
part("join", {
glow: true,
z: 1,
grow: 1,
inline: { w: 760, h: 520 },
pace: { step: 2.6, fold: 2, how: 1 },
read(s) {
const tb = (t, d) => ({ t: String((t && t.t) || d), cols: arr(t && t.cols).map(String), rows: arr(t && t.rows).map(r => [].concat(r).map(cell)) }),
L = tb(s.left, "左表"),
R = tb(s.right, "右表"),
[lk, rk] = [].concat(s.on || "", s.on || "").map(String),
[li, ri] = [L.cols.indexOf(lk), R.cols.indexOf(rk)],
rest = r => r.filter((_, j) => j !== ri),
out = L.rows.flatMap((l, i) => {
const m = R.rows.map((r, j) => (li >= 0 && ri >= 0 && l[li] !== "" && String(r[ri]) === String(l[li]) ? j : -1)).filter(j => j >= 0);
return (m.length ? m : [-1]).map((j, n) => ({ i, j, n, v: l.concat(j < 0 ? rest(R.cols).map(() => null) : rest(R.rows[j])) }));
}),
O = { t: "结果", cols: L.cols.concat(rest(R.cols)), rows: out.map(r => r.v) };
return { T: [L, R, O], li, ri, out, lk, rk };
},
make(s) {
const D = this.read(s),
{ T, out } = D,
[L, R, O] = T,
W = s.w || 1200,
H = s.h || 640,
th = s.t ? 56 : 0,
add = s.add != null ? O.cols.indexOf(String(s.add)) : -1,
by = s.by != null ? O.cols.indexOf(String(s.by)) : -1,
sum = add >= 0 ? 1.15 : 0,
nl = 2 + L.rows.length + sum + 0.7 + 2 + R.rows.length,
no = 2 + out.length + sum + (sum ? 1.1 : 0),
rh = clamp((H - th) / Math.max(nl, no), 26, 58),
gap = clamp(W * 0.12, 80, 140),
pad = 30,
need = T.map(t => t.cols.map((c, j) => wide([c, ...t.rows.map(r => (r[j] == null ? "空" : r[j]))], 1))),
all = L => L.reduce((a, b) => a + b, 0),
[a, b, c] = need.map(all),
fs = Math.max(12, Math.min(32, rh * 0.66, (W - gap - pad * L.cols.length - pad * O.cols.length) / (a + c || 1), (W - gap - pad * R.cols.length - pad * O.cols.length) / (b + c || 1))),
ws = need.map(n => n.map(w => w * fs + pad)),
k = clamp((W - gap) / (Math.max(all(ws[0]), all(ws[1])) + all(ws[2]) || 1), 1, 1.45);
const [wl, wr, wo] = ws.map(w => all(w) * k),
left = Math.max(wl, wr),
w = left + gap + wo,
h = th + rh * Math.max(nl, no),
y = -h / 2 + th;
T.forEach((t, i) => {
t.x = steps([-w / 2 + (left - wl) / 2, -w / 2 + (left - wr) / 2, w / 2 - wo][i], ws[i].map(w => w * k));
t.y = i === 1 ? y + rh * (2 + L.rows.length + sum + 0.7) : y;
});
const groups = [];
if (by >= 0)
for (const r of out) {
const v = r.v[by] == null ? "空" : String(r.v[by]);
r.g = groups.indexOf(v) < 0 ? groups.push(v) - 1 : groups.indexOf(v);
}
const props = { step: start(s.step, L.rows.length), how: s.how === "inner" ? "inner" : "left", fold: start(s.fold, 0) };
if (s.t) props.t = s.t;
R.rows.forEach((_, j) => (props[`${R.t}.第${j + 1}行.on`] = 1));
return Object.assign(D, { w, h, th, rh, fs, d: dec(T.flatMap(t => t.rows.flat())), add, by, groups, props, keep: ["step", "how", "fold", "t"] });
},
prepare(o, film) {
wait(film, o, "step");
},
now(o, t) {
const g = o.g,
s = clamp(V(o, "step", t), 0, g.T[0].rows.length),
m = o.tr.how.mix(t),
inn = lerp(m.from === "inner" ? 1 : 0, m.to === "inner" ? 1 : 0, ease.io(m.u)),
f = g.by >= 0 ? ease.io(clamp(V(o, "fold", t))) : 0,
n = g.out.map(r => g.out.filter(x => x.i === r.i).length),
has = j => (j < 0 ? 1 : V(o, `${g.T[1].t}.第${j + 1}行.on`, t));
let y = 0,
sum = 0;
const seen = g.groups.map(() => 0),
G = g.groups.map(() => [0, 0]),
L = g.out.map((r, k) => {
const u = clamp(s - r.i),
born = ramp(0.42 + (0.3 * r.n) / n[k], 0.7 + (0.3 * r.n) / n[k], u),
on = born * (r.j < 0 ? 1 - inn : 1) * has(r.j),
v = isNum(r.v[g.add]) ? r.v[g.add] : 0,
q = { r, u, born, on, y, dup: g.out.some(x => x.i === r.i && x.n < r.n && has(x.j) > 0.5), v };
y += on;
sum += on * v;
if (g.by >= 0) {
seen[r.g] = Math.max(seen[r.g], on);
G[r.g][0] += on * v;
G[r.g][1] += on;
}
return q;
});
const top = steps(0, seen);
if (f) for (const q of L) q.y = lerp(q.y, top[q.r.g], f);
const nl = g.T[0].rows.length,
rows = lerp(y, top[top.length - 1] || 0, f),
wait = 1 - ramp(nl - 0.4, nl, s);
return { s, inn, f, L, G, seen, top, sum, n: y, rows, done: s > nl - 0.012, wait, foot: Math.max(rows, nl * wait) };
},
who(o, key) {
const g = o.g,
n = g.T.findIndex(t => t.t === key || (t !== g.T[2] && key === ["左表", "右表"][g.T.indexOf(t)])),
i = key.indexOf("."),
head = i < 0 ? -1 : g.T.findIndex(t => t.t === key.slice(0, i)),
tail = head < 0 ? key : key.slice(i + 1),
row = (tail.match(/^第?(\d+)行?$/) || [])[1];
if (n >= 0) return { n };
if (key === "合计") return g.add >= 0 ? { sum: true } : null;
if (row && head >= 0 && row >= 1 && row <= g.T[head].rows.length) return { n: head, row: row - 1 };
if (g.T.some((t, k) => (head < 0 || k === head) && t.cols.includes(tail))) return { n: head < 0 ? null : head, col: tail };
return head < 0 && [...g.T[0].rows.map(r => r[g.li]), ...g.T[1].rows.map(r => r[g.ri])].some(v => v != null && String(v) === key) ? { val: key } : null;
},
hears(s) {
const { T, li, ri } = this.read(s),
L = [...T[0].rows.map(r => r[li]), ...T[1].rows.map(r => r[ri])].filter(v => v != null && v !== "").map(v => [v, String(v)]);
for (const t of T) for (const c of t.cols) L.push([c, c], [`${t.t}的${c}`, `${t.t}.${c}`]);
for (const [i, t] of T.entries()) L.push([t.t, t.t], [["左表", "右表", "结果"][i], t.t]);
if (s.add != null) L.push(["合计", "合计"]);
return L;
},
spots: o => [...new Set(o.g.T.flatMap(t => [t.t, ...t.cols]))].concat(`${o.g.T[1].t}.第1行`, "结果.第1行", o.g.add >= 0 ? "合计" : []),
lights: () => null,
box(o, key, t) {
const g = o.g,
k = this.who(o, key),
{ rh } = g;
if (!k) return null;
const N = this.now(o, t),
tall = i => (i < 2 ? g.T[i].rows.length : N.rows),
full = i => box(g.T[i].x[0], g.T[i].y, g.T[i].x[g.T[i].cols.length], g.T[i].y + rh * (2 + tall(i)));
if (k.sum) return box(g.T[2].x[0], g.T[2].y + rh * (2.15 + N.foot), g.T[2].x[g.T[2].cols.length], g.T[2].y + rh * (3.15 + N.foot));
if (k.val != null) {
const i = g.T[0].rows.findIndex(r => String(r[g.li]) === k.val),
T = i < 0 ? g.T[1] : g.T[0],
j = i < 0 ? T.rows.findIndex(r => String(r[g.ri]) === k.val) : i;
return box(T.x[0], T.y + rh * (2 + j), T.x[T.cols.length], T.y + rh * (3 + j));
}
const i = k.n != null ? k.n : g.T.findIndex(x => x.cols.includes(k.col)),
T = g.T[i];
if (k.row != null) {
const y = i < 2 ? k.row : N.L[k.row].y;
return box(T.x[0], T.y + rh * (2 + y), T.x[T.cols.length], T.y + rh * (3 + y));
}
if (!k.col) return full(i);
const c = T.cols.indexOf(k.col);
return box(T.x[c], T.y + rh, T.x[c + 1], T.y + rh * (2 + tall(i)));
},
draw(q, o, t, a) {
const g = o.g,
{ T, rh, fs, li, ri } = g,
[L, R, O] = T,
N = this.now(o, t),
nl = L.rows.length,
ready = clamp(a * 2 - 0.9),
i = Math.min(nl - 1, Math.floor(N.s)),
u = N.s - i,
busy = N.s >= nl || N.s <= 0 ? 0 : 1,
cur = u > 0 ? i : i - 1,
word = v => (v == null ? "空" : isNum(v) ? num(v, 2) : v),
cx = (T, c) => (T.x[c] + T.x[c + 1]) / 2,
yo = (T, r) => T.y + rh * (2.5 + r);
kit.title(q, o, 0, -g.h / 2 + 22, t, a);
const lamp = f => beam(o, t, k => {
const w = this.who(o, k);
return w && f(w);
});
for (const k of N.L) {
if (k.on <= 0) continue;
const A = [L.x[L.cols.length] + 5, yo(L, k.r.i)],
B = [O.x[0] - 5, yo(O, k.y)],
m = (A[0] + B[0]) / 2,
hot = busy && k.r.i === cur;
const pts = Array.from({ length: 15 }, (_, j) => {
const v = j / 14,
e = 1 - v;
return [e * e * e * A[0] + 3 * e * v * m + v * v * v * B[0], (e * e * e + 3 * e * e * v) * A[1] + (3 * e * v * v + v * v * v) * B[1]];
});
q.line(pts, { c: k.dup ? "bad" : hot ? "key" : "mute", w: hot || k.dup ? 5 : 3, p: k.on, rough: 0.4, a: (k.r.j < 0 ? 0.6 : 1) * (1 - 0.6 * N.f), dash: k.r.j < 0 ? [10, 10] : null });
}
const kept = R.rows.map((_, j) => V(o, `${R.t}.第${j + 1}行.on`, t));
const count = [nl, kept.filter(v => v > 0.5).length, N.f > 0.5 ? g.groups.length : Math.round(N.n)],
odd = N.done && N.f < 0.5 && Math.round(N.n) !== nl;
if (N.wait > 0) dash(q, box(O.x[0], O.y + rh * 2, O.x[O.cols.length], O.y + rh * (2 + nl)), a * N.wait);
T.forEach((T, k) => {
const n = k < 2 ? T.rows.length : 0,
rows = k < 2 ? steps(T.y + rh, Array(n + 1).fill(rh)) : [T.y + rh, T.y + rh * 2, T.y + rh * (2 + N.rows)],
h = lamp(w => w.n === k && w.col == null && w.row == null),
s = `${T.t}　${count[k]} 行`,
mid = (T.x[0] + T.x[T.cols.length]) / 2;
kit.swash(q, mid, T.y + rh / 2, LE.measure(s, fs) + 24, rh * 0.8, h);
q.text(s, mid, T.y + rh / 2, { s: fs, wt: 800, c: k === 2 && odd ? "bad" : "ink", p: ready });
ruled(q, T.x, k === 2 && N.rows < 0.02 ? rows.slice(0, 2) : rows, a, { seed: k + 3 });
T.cols.forEach((c, j) => {
const h = lamp(w => w.col === c && (w.n == null || w.n === k)),
key = (k === 0 && j === li) || (k === 1 && j === ri);
kit.swash(q, cx(T, j), T.y + rh * 1.5, T.x[j + 1] - T.x[j] - 8, rh - 8, h);
q.text(c, cx(T, j), T.y + rh * 1.5, { s: fs, wt: 750, c: key ? "flow" : "ink", p: ready });
frame(q, box(T.x[j], T.y + rh, T.x[j + 1], rows[rows.length - 1]), h, { w: 5 });
});
frame(q, box(T.x[0], T.y + rh, T.x[T.cols.length], rows[rows.length - 1]), h);
});
const val = busy ? String(L.rows[cur][li]) : null,
kc = [cx(R, ri), yo(R, -1)],
look = clamp(u / 0.42),
ky = lerp(kc[1], yo(R, R.rows.length - 1), ramp(0.35, 0.95, look)),
fade = 1 - ramp(0.9, 1, u);
[L, R].forEach((T, k) =>
T.rows.forEach((r, j) => {
const mine = String(r[k ? ri : li]),
on = !busy ? 0 : k ? (mine === val ? (u > 0 ? clamp((ky - yo(T, j)) / rh + 1) * clamp(look * 3 - 1) : 1) : 0) : j === cur ? (u > 0 ? Math.min(1, u * 8) : 1) : 0,
h = lamp(w => (w.n === k && w.row === j) || w.val === mine),
lost = k ? 0 : clamp(N.s - j - 0.8) * 5 * N.inn * (g.out.find(x => x.i === j).j < 0 ? 1 : 0),
b = box(T.x[0], yo(T, j) - rh / 2, T.x[T.cols.length], yo(T, j) + rh / 2),
off = k ? 1 - kept[j] : 0;
if (off > 0) hatch(q, b.x - b.w / 2 + 6, b.y - b.h / 2 + 4, b.w - 12, b.h - 8, { a: 0.4 * off });
kit.swash(q, b.x, b.y, b.w - 8, b.h - 6, { u: Math.max(on, h.u), c: "key" }, 8);
T.cols.forEach((c, m) => q.text(word(r[m] === "" ? null : r[m]), cx(T, m), yo(T, j), { s: fs, wt: 650, c: r[m] == null || r[m] === "" ? "mute" : "ink", p: clamp(a * 2.4 - 1 - j * 0.1), a: 1 - 0.55 * clamp(lost + off) }));
if (lost > 0) q.line([[b.x - b.w / 2 + 12, b.y + 2], [b.x, b.y - 2], [b.x + b.w / 2 - 12, b.y + 1]], { c: "bad", w: 4, p: clamp(lost) });
frame(q, b, h, { w: 5, pad: -2, r: 8 });
}),
);
const gone = 1 - clamp(N.f * 2),
merged = clamp(N.f * 2 - 1);
N.L.forEach((k, x) => {
if (k.on <= 0) return;
const y = yo(O, k.y),
e = k.born,
h = lamp(w => (w.n === 2 && w.row === x) || w.val === String(L.rows[k.r.i][li])),
mid = (O.x[0] + O.x[O.cols.length]) / 2,
w = O.x[O.cols.length] - O.x[0];
if (busy && k.r.i === cur) kit.swash(q, mid, y, w - 8, rh - 6, { u: e * fade, c: "key" }, 8);
kit.swash(q, mid, y, w - 8, rh - 6, h, 8);
const nc = L.cols.length,
rx = [ri === 0 ? 1 : 0, ri === R.cols.length - 1 ? ri : R.cols.length];
if (e < 1)
for (const [T, i, j, c0, c1, r] of [[L, 0, nc, 0, nc, k.r.i], [R, nc, O.cols.length, ...rx, k.r.j]]) {
if (r < 0 || i === j) continue;
const b = box(lerp(T.x[c0], O.x[i], e), 0, lerp(T.x[c1], O.x[j], e), 0);
q.solid(Pen.rect(b.x, lerp(yo(T, r), y, e), b.w - 8, rh - 8, 8), { fill: q.col("key", "soft"), c: "key", w: 3, shade: 4, a: Math.min(1, e * 6) * (1 - ramp(0.9, 1, e)) });
}
O.cols.forEach((c, j) => {
const mineL = j < L.cols.length,
from = mineL ? [cx(L, j), yo(L, k.r.i)] : k.r.j < 0 ? [cx(O, j), y] : [cx(R, j - L.cols.length + (j - L.cols.length >= ri ? 1 : 0)), yo(R, k.r.j)],
v = k.r.v[j],
blank = v == null || v === "";
if (blank && v == null) hatch(q, O.x[j] + 5, y - rh / 2 + 5, O.x[j + 1] - O.x[j] - 10, rh - 10, { a: 0.35 * k.on * gone });
q.text(word(blank ? null : v), lerp(from[0], cx(O, j), e), lerp(from[1], y, e), {
s: fs,
wt: k.dup && j === g.add ? 800 : 650,
c: blank ? "mute" : k.dup && j === g.add ? "bad" : "ink",
a: Math.min(1, e * 5) * (k.r.j < 0 ? 1 - N.inn : clamp(kept[k.r.j] * 2 - 1)) * (j !== g.by ? gone : N.L.findIndex(z => z.r.g === k.r.g && z.on > 0.5) === x ? 1 : 1 - N.f),
halo: e < 1 ? 8 : 0,
});
});
seg(q, O.x[0] + 6, y + rh / 2, O.x[O.cols.length] - 6, y + rh / 2, { c: "lead", w: 1.8, a: x < N.L.length - 1 ? 0.6 * k.on : 0 });
});
if (merged > 0)
g.groups.forEach((v, j) => {
const y = yo(O, N.top[j]);
if (g.add >= 0) q.text(num(N.G[j][0], g.d), cx(O, g.add), y, { s: fs, wt: 800, a: merged * N.seen[j] });
const c = O.cols.findIndex((_, j) => j !== g.by && j !== g.add);
if (c >= 0) q.text(`${Math.round(N.G[j][1])} 行并的`, cx(O, c), y, { s: Math.min(fs, 24), c: "mute", wt: 600, a: merged * N.seen[j] });
});
if (busy && u > 0 && val) {
const go = ramp(0, 0.35, look),
x = lerp(cx(L, li), kc[0], go),
y = look < 0.35 ? lerp(yo(L, cur), kc[1], go) : ky,
none = g.out.find(r => r.i === cur).j < 0;
q.tag(val, x, y, { s: fs, c: none && look >= 1 ? "bad" : "key", p: Math.min(1, u * 10) * (none ? fade : 1 - ramp(0.4, 0.55, u)) });
if (none && look >= 1) q.text("找不到", R.x[R.cols.length] + 8, y, { s: Math.min(28, fs), c: "bad", al: "left", p: clamp(u * 6 - 2.6), a: fade });
}
if (g.add >= 0) {
const was = L.cols.length > g.add ? L.rows.reduce((s, r) => s + (isNum(r[g.add]) ? r[g.add] : 0), 0) : null,
off = was == null ? 0 : N.sum - was,
bad = N.done && Math.abs(off) > 1e-9,
h = lamp(w => w.sum),
line = (T, y, v, c) => {
const b = box(T.x[0], y - rh * 0.46, T.x[T.cols.length], y + rh * 0.46);
q.solid(Pen.rect(b.x, b.y, b.w, b.h, 10), { fill: bad && T === O ? q.col("bad", "soft") : "card", p: a, w: 3.5, shade: 4, c: bad && T === O ? "bad" : "ink", seed: 8 });
q.text(num(v, g.d), cx(T, g.add), y, { s: fs, wt: 800, c, p: ready });
const free = [0, T.cols.length - 1].find(c => c !== g.add);
q.text("合计", free == null ? b.x - b.w / 2 - 34 : cx(T, free), y, { s: fs, c: "mute", p: ready });
frame(q, b, h, { w: 5 });
};
if (was != null) line(L, L.y + rh * (2.65 + nl), was, "ink");
const y = O.y + rh * (2.65 + N.foot);
line(O, y, N.sum, bad ? "bad" : "ink");
if (bad) q.text(`比${L.t}${off > 0 ? "多算了" : "少了"} ${num(Math.abs(off), g.d)}`, (O.x[0] + O.x[O.cols.length]) / 2, y + rh, { s: fs, c: "bad", wt: 800, p: ramp(L.rows.length - 0.012, L.rows.length - 0.002, N.s) });
}
},
reads(o, t) {
const N = this.now(o, t);
return Object.assign({ 结果行数: N.n }, o.g.add >= 0 ? { 合计: N.sum } : null);
},
tell(o, t) {
const g = o.g,
N = this.now(o, t);
return `${g.T[0].t} ${g.T[0].rows.length} 行、${g.T[1].t} ${g.T[1].rows.length} 行，按“${g.lk}”对，${N.inn > 0.5 ? "找不到的丢掉" : "找不到的留空"}，对到第 ${Math.floor(N.s)} 行，结果 ${Math.round(N.n)} 行${g.add >= 0 ? `，${g.T[2].cols[g.add]}合计 ${num(N.sum, 2)}` : ""}${N.f > 0.5 ? `，又按“${g.T[2].cols[g.by]}”并成 ${g.groups.map((v, i) => `${v} ${num(N.G[i][0], 2)}`).join("、")}` : ""}`;
},
check(o, say, film) {
const s = o.spec,
g = o.g,
[L, R, O] = g.T,
eg = '"left": { "t": "订单", "cols": ["单号", "客户"], "rows": [[1, "甲"], [2, "乙"]] }';
for (const [k, T] of [["left", L], ["right", R]]) {
if (!T.cols.length || !T.rows.length) return say("error", `${k} 要写表名、列名和每一行：${eg}`);
const bad = T.rows.findIndex(r => r.length !== T.cols.length);
if (bad >= 0) say("error", `“${T.t}”第 ${bad + 1} 行有 ${T.rows[bad].length} 个值，列有 ${T.cols.length} 个：对齐，空着的写 null`);
if (T.rows.length > 6) say("error", `“${T.t}”有 ${T.rows.length} 行，最多放 6 行：挑能说明问题的几行`);
}
if (!s.on) say("error", '没写拿哪一列去对：加上 "on": "客户"；两边列名不一样，写 "on": ["客户", "客户名"]');
else if (g.li < 0) say("error", `“${L.t}”里没有叫“${g.lk}”的列，它有：${L.cols.join("、")}`);
else if (g.ri < 0) say("error", `“${R.t}”里没有叫“${g.rk}”的列，它有：${R.cols.join("、")}；两边列名不一样，写 "on": ["${g.lk}", "右边的列名"]`);
else if (g.out.every(r => r.j < 0)) say("error", `“${g.lk}”一行也对不上：左边是 ${L.rows.map(r => r[g.li]).slice(0, 3).join("、")}，右边是 ${R.rows.map(r => r[g.ri]).slice(0, 3).join("、")}，看看是不是写法不一样`);
if (L.t === R.t) say("error", `两张表都叫“${L.t}”，点名点不清：给它们各起一个 "t"`);
oddWords(say, [L.t, R.t, ...O.cols]);
if (g.out.length > 9) say("error", `对出来有 ${g.out.length} 行，最多放 9 行：减掉几行，道理一样看得清`);
if (s.how && !["left", "inner"].includes(s.how)) say("error", `how 只有两种：left 找不到的留空，inner 找不到的丢掉。写的是“${s.how}”`);
if (s.add != null && g.add < 0) say("error", `add 要加的“${s.add}”不在结果里，它有：${O.cols.join("、")}`);
if (s.by != null && g.by < 0) say("error", `by 写的“${s.by}”不在结果里，它有：${O.cols.join("、")}`);
R.rows.forEach((_, j) => {
const tr = o.tr[`${R.t}.第${j + 1}行.on`],
i = tr.k.some(k => k.to === 0) ? L.rows.findIndex((l, i) => g.out.some(r => r.i === i && r.j === j) && !g.out.some(r => r.i === i && r.j >= 0 && r.j !== j)) : -1;
if (i >= 0) say("error", `拿掉“${R.t}”第 ${j + 1} 行，“${L.t}”第 ${i + 1} 行就一条也对不上了，这里画不出来：另起一幕，用少了这一行的表再对一遍`);
});
if (used(film, o, "fold") && s.by == null) say("error", 'fold 要知道按哪一列并：加上 "by": "标签"');
const top = Math.max(...o.tr.step.k.map(k => +k.to || 0));
if (top > L.rows.length) say("warn", `左表只有 ${L.rows.length} 行，step 拧到了 ${top}`);
},
});
part("slices", {
glow: true,
z: 1,
grow: 1,
inline: { w: 760, h: 480 },
tall: { w: 880, h: 760 },
pace: { done: 1.5, share: 1.4 },
read(s) {
const one = (d, n) => {
const st = Array.isArray(d.start) ? d.start : d.start == null ? ["", 0] : ["一共", d.start],
cut = (k, sg) =>
Object.entries(d[k] || {}).map(([n, v]) => {
const m = String(v).match(/^\s*(-?\d+(?:\.\d+)?)\s*(%?)\s*(?:of\s*(.+?))?\s*$/) || [];
return { n, sg, v: +m[1] || 0, pct: !!m[2], of: m[3], src: m[1] == null ? v : null };
});
return { n, sn: String(st[0]), sv: +st[1] || 0, C: cut("cuts", 1).concat(cut("adds", -1)), left: String(d.left || s.left || (d.start == null ? "一共" : "剩下")) };
};
const mode = s.steps ? "steps" : s.bars ? "bars" : "one";
return { mode, B: mode === "bars" ? Object.entries(s.bars).map(([n, d]) => one(d || {}, n)) : mode === "one" ? [one(s, "")] : [], S: Object.entries(s.steps || {}).map(([n, v]) => ({ n, v: +v || 0 })) };
},
make(s) {
const D = this.read(s),
{ mode, B, S } = D,
names = [...new Set(B.flatMap(b => b.C.map(c => c.n)))],
n = Math.max(1, mode === "steps" ? S.length : mode === "bars" ? B.length : names.length),
W = s.w || 1160,
H = s.h || 620,
th = s.t ? 60 : 0,
hd = mode === "bars" ? 56 : mode === "one" && B[0].sv ? 60 : 0,
bh = mode === "one" ? 96 : 0,
rh = clamp((H - th - hd - bh) / n, 44, mode === "one" ? 88 : mode === "bars" ? 170 : 116),
rw = mode === "one" ? 0 : wide((mode === "bars" ? B : S).map(b => b.n), 32) + 30,
props = { done: start(s.done, mode === "steps" ? S.length : names.length), share: start(s.share, 1) * (s.share == null ? 0 : 1) };
for (const b of B) {
const p = b.n ? b.n + "." : "";
if (b.sn) props[p + b.sn] = b.sv;
for (const c of b.C) props[(c.id = p + c.n)] = c.v;
}
for (const c of S) props[c.n] = c.v;
if (s.t) props.t = s.t;
return Object.assign(D, { hi: 1, lo: 0, k: 1, w: W, h: th + hd + bh + rh * n + (mode === "one" ? 10 : 0), fs: Math.min(28, rh * 0.5), names, n, th, hd, bh, rh, rw, unit: s.unit ? " " + s.unit : "", ts: Math.min(34, rh * 0.5), props, keep: ["done", "share", "t"] });
},
prepare(o, film) {
wait(film, o, "done");
for (const c of o.g.B.flatMap(b => b.C))
if (c.pct)
for (const b of film.beats)
for (const a of b.acts)
if (!a.fixed && a.verb === "set" && a.id === o.id && a.prop === c.id && /%/.test(a.src)) {
a.fixed = true;
for (const k of o.tr[c.id].k) for (const e of ["from", "to"]) if (k[e] === a.value) k[e] *= 100;
}
const T = [-1, ...new Set(Object.values(o.tr).flatMap(tr => tr.k.slice(1).map(k => k.b + 0.001)))],
g = o.g;
let hi = 1e-9,
lo = 0;
for (const t of T) {
const L = g.mode === "steps" ? g.S.map(c => V(o, c.n, t)) : this.walk(o, t).flatMap(b => [b.v0, ...b.L.flatMap(c => [c.from, c.to])]);
hi = Math.max(hi, ...L);
lo = Math.min(lo, ...L);
}
Object.assign(g, { hi, lo, k: 1 });
for (let i = 0; g.mode === "bars" && i < 60 && T.some(t => this.cols(o, t).w > g.w - g.rw); i++) g.k *= 0.96;
},
walk(o, t) {
const g = o.g,
d = V(o, "done", t);
return g.B.map(b => {
const v0 = b.sn ? V(o, (b.n ? b.n + "." : "") + b.sn, t) : 0;
let cur = v0,
now = v0;
const L = b.C.map(c => {
const v = V(o, c.id, t),
amt = c.sg * (c.pct ? ((c.of ? v0 : cur) * v) / 100 : v),
u = clamp(d - g.names.indexOf(c.n)),
q = { c, v, amt, from: cur, to: cur - amt, u };
cur = q.to;
now -= amt * ramp(0.2, 0.85, u);
return q;
});
return { b, v0, L, end: cur, now };
});
},
word(o, q) {
const s = `${q.amt < 0 ? "+" : "−"}${num(Math.abs(q.amt), 1)}${o.g.unit}`;
return q.c.pct ? `${num(Math.abs(q.v), 1)}%，${s}` : s;
},
cols(o, t) {
const g = o.g,
{ hi, k } = g,
sh = V(o, "share", t),
W = this.walk(o, t),
z = W.map(b => ((g.w - g.rw) * k * lerp(1, hi / (b.v0 || hi), sh)) / hi),
fs = 28,
need = f => Math.max(...W.map((b, i) => f(b, z[i]))),
ks = g.names.slice().reverse(),
x = [0, need((b, z) => Math.max(b.end * z, LE.measure(`${b.b.left} ${num(b.end, 1)}${g.unit}`, fs))) + 34];
for (const n of ks)
x.push(
x[x.length - 1] +
34 +
need((b, z) => {
const q = b.L.find(q => q.c.n === n);
return q ? Math.max(Math.abs(q.amt) * z, LE.measure(this.word(o, q), fs), LE.measure(n, 30)) : 0;
}),
);
return { W, z, x, ks, w: Math.max(x[x.length - 1] - 34, ...W.map((b, i) => b.v0 * z[i])) + 4 };
},
hears(s) {
const { B, S } = this.read(s),
L = S.map(c => [c.n, c.n]);
for (const b of B) {
if (b.n) L.push([b.n, b.n]);
if (b.sn) L.push([b.sn, b.sn]);
L.push([b.left, b.left]);
for (const c of b.C) L.push([c.n, c.n], ...(b.n ? [[`${b.n}的${c.n}`, `${b.n}.${c.n}`], [b.n + c.n, `${b.n}.${c.n}`]] : []));
}
return L;
},
spots: o => [...o.g.S.map(c => c.n), ...o.g.names, ...new Set(o.g.B.flatMap(b => [b.n, b.sn, b.left]).filter(Boolean))],
lights: (o, p) => (p === "done" || p === "share" || p === "t" ? null : undefined),
X(o, v) {
const g = o.g;
return -g.w / 2 + g.rw + 8 + ((v - g.lo) / (g.hi - g.lo)) * (g.w - g.rw - 16);
},
top: o => -o.g.h / 2 + o.g.th + o.g.hd,
piece(o, q, k) {
const g = o.g,
y0 = this.top(o) + g.bh / 2,
y1 = this.top(o) + g.bh + 18 + g.rh * (k + 0.5),
[a, b] = [this.X(o, q.from), this.X(o, q.to)];
return { x: (a + b) / 2, w: Math.abs(a - b), y0, y1, h1: g.rh * 0.72 };
},
box(o, key, t) {
const g = o.g,
y = this.top(o),
i = g.S.findIndex(c => c.n === key);
if (i >= 0) return box(-g.w / 2, y + g.rh * i, g.w / 2, y + g.rh * (i + 1));
if (g.mode === "one") {
const b = this.walk(o, t)[0],
k = b.L.findIndex(q => q.c.n === key);
if (k >= 0) {
const p = this.piece(o, b.L[k], k),
e = b.L[k].u > 0 ? 1 : 0;
return { x: p.x, y: e ? p.y1 : p.y0, w: Math.max(p.w, 30), h: e ? p.h1 : g.bh - 16 };
}
if (key === b.b.sn) return box(this.X(o, 0), y - g.hd, this.X(o, b.v0), y + g.bh);
return key === b.b.left ? box(this.X(o, 0), y, this.X(o, b.now), y + g.bh) : null;
}
if (g.mode !== "bars") return null;
const C = this.cols(o, t),
x0 = -g.w / 2 + g.rw,
row = g.B.findIndex(b => b.n === key);
if (row >= 0) return box(-g.w / 2, y + g.rh * row, g.w / 2, y + g.rh * (row + 1));
const c = C.ks.indexOf(key);
if (c >= 0) return box(x0 + C.x[c + 1] - 8, y - g.hd, x0 + C.x[c + 2] - 26, g.h / 2);
if (g.B.some(b => b.left === key || b.sn === key)) return box(x0 - 8, y - g.hd, x0 + C.x[1] - 20, g.h / 2);
const r = g.B.findIndex(b => key.startsWith(b.n + ".")),
j = r < 0 ? -1 : C.ks.indexOf(key.slice(g.B[r].n.length + 1));
return j >= 0 && C.W[r].L.some(q => q.c.n === C.ks[j]) ? box(x0 + C.x[j + 1] - 8, y + g.rh * r, x0 + C.x[j + 2] - 26, y + g.rh * (r + 1)) : null;
},
draw(q, o, t, a) {
kit.title(q, o, 0, -o.g.h / 2 + 24, t, a);
this[o.g.mode](q, o, t, a);
},
chunk(q, o, x, y, w, h, amt, k, p, hot, seed) {
if (w < 0.5 || p <= 0) return;
const pts = Pen.rect(x, y, w, h, 6);
q.solid(pts, { fill: "card", p, w: 4, seed, shade: 5 });
q.fill(pts, { c: amt < 0 ? "ok" : "bad", a: (0.16 + 0.13 * (k % 4)) * p });
if (hot.u > 0) q.fill(pts, { c: q.col(hot.c, "soft"), a: hot.u });
frame(q, { x, y, w, h }, hot, { pad: 2, r: 8 });
},
one(q, o, t, a) {
const g = o.g,
b = this.walk(o, t)[0],
X = v => this.X(o, v),
y = this.top(o),
ym = y + g.bh / 2,
hot = k => LE.hot(o, t, k),
ready = clamp(a * 2 - 0.9),
did = b.L.filter(c => c.u > 0),
end = did.length ? did[did.length - 1] : null,
solid = end ? (end.amt < 0 && end.u < 1 ? end.from : end.to) : b.v0,
over = b.L.length && b.L.every(c => c.u >= 1);
if (b.v0) {
const s = `${b.b.sn} ${num(b.v0, 1)}${g.unit}`,
h = hot(b.b.sn),
m = (X(0) + X(b.v0)) / 2,
w = LE.measure(s, 32) / 2 + 18;
for (const e of [0, b.v0]) seg(q, X(e), y - 40, X(e), y - 14, { c: "mute", w: 3.5, p: ready });
seg(q, m - w, y - 27, X(0) + 4, y - 27, { c: "mute", w: 3, p: ready });
seg(q, m + w, y - 27, X(b.v0) - 4, y - 27, { c: "mute", w: 3, p: ready });
kit.swash(q, m, y - 27, w * 2 - 14, 42, h);
q.text(s, m, y - 27, { s: 32, wt: 800, p: ready });
dash(q, box(X(0), y + 4, X(b.v0), y + g.bh - 4), a, 8);
hatch(q, X(Math.min(solid, b.v0)) + 6, y + 10, X(b.v0) - X(Math.min(solid, b.v0)) - 12, g.bh - 20, { a: 0.35 * a });
} else seg(q, X(0), y, X(0), g.h / 2, { c: "mute", w: 3.5, p: ready });
const h = hot(b.b.left),
w = Math.abs(X(solid) - X(0)) * (b.v0 ? ease.io(a) : 1),
x = X(0) + ((solid < 0 ? -1 : 1) * w) / 2;
if (w > 1) {
q.solid(Pen.rect(x, ym, w, g.bh - 8, 8), { fill: q.col(solid < 0 ? "bad" : "flow", "soft"), p: b.v0 ? a : 1, w: 5, seed: 6 });
kit.swash(q, x, ym, w, g.bh - 8, h, 8);
frame(q, { x, y: ym, w, h: g.bh - 8 }, h);
}
b.L.forEach((c, k) => {
for (const v of [c.from, c.to]) q.line([[X(v), y + g.bh], [X(v), this.piece(o, c, k).y1]], { c: "lead", w: 2.2, dash: [6, 9], a: clamp(c.u * 2 - 1), rough: 0 });
});
b.L.forEach((c, k) => {
const p = this.piece(o, c, k),
up = c.amt < 0,
h = hot(c.c.n),
fall = up ? 1 : ramp(0.25, 0.9, c.u),
py = lerp(p.y0, p.y1, fall),
ph = lerp(g.bh - 8, p.h1, fall);
if (c.u <= 0 && !up && c.to < solid && c.to > 0) seg(q, X(c.to), y + g.bh - 30, X(c.to), y + g.bh - 8, { c: "mute", w: 3.5, a: ready });
if (c.u > 0) this.chunk(q, o, p.x, py, p.w * (up ? ramp(0, 0.35, c.u) : 1), ph, c.amt, k, 1, h, k + 2);
else {
dash(q, { x: p.x, y: p.y1, w: Math.max(p.w, 8), h: p.h1 }, 0.8 * ready, 6);
frame(q, { x: p.x, y: p.y1, w: Math.max(p.w, 30), h: p.h1 }, h, { r: 8 });
}
if (up && c.u > 0.35 && c.u < 1) this.chunk(q, o, p.x, lerp(p.y1, p.y0, ramp(0.35, 1, c.u)), p.w, lerp(p.h1, g.bh - 8, ramp(0.35, 1, c.u)), c.amt, k, 1, { u: 0 }, k + 2);
const s = Math.min(g.ts, 34),
v = this.word(o, c),
nw = LE.measure(c.c.n, s),
vw = LE.measure(v, s) + 16,
L = p.x - p.w / 2 - 18,
rt = p.x + p.w / 2 + 18,
x = L - nw - vw > -g.w / 2 ? L - vw - nw : rt + nw + vw < g.w / 2 ? rt : p.x - (nw + vw) / 2;
kit.swash(q, x + nw / 2, p.y1, nw + 18, s * 1.5, h);
q.text(c.c.n, x, p.y1, { s, al: "left", c: c.u > 0 ? "ink" : "lead", p: ready, halo: h.u > 0 ? 0 : 9 });
q.text(v, x + nw + 16, p.y1, { s, al: "left", halo: 9, c: up ? "ok" : "bad", p: clamp(c.u * 3 - 1.8) });
});
const v = `${over ? b.b.left : "还剩"} ${num(b.now, 1)}${g.unit}`,
say = !b.v0 && !did.length ? "" : (!b.v0 && !over ? v.replace("还剩", "加到") : v) + (b.v0 && did.length ? `（${pct(b.now / b.v0)}）` : ""),
fit1 = LE.measure(say, 38) < w - 20;
q.text(say, fit1 ? x : X(Math.max(solid, 0)) + 16, ym, { s: 38, wt: 800, al: fit1 ? "center" : "left", p: ready, halo: fit1 ? 0 : 10 });
},
bars(q, o, t, a) {
const g = o.g,
C = this.cols(o, t),
x0 = -g.w / 2 + g.rw,
y = this.top(o),
h = Math.min(g.rh * 0.5, 78),
hot = (...k) => LE.hot(o, t, ...k),
ready = clamp(a * 2 - 0.9),
d = V(o, "done", t),
go = n => ramp(0, 0.8, clamp(d - g.names.indexOf(n)));
C.ks.forEach((n, c) => {
const x = x0 + C.x[c + 1],
w = LE.measure(n, 30);
kit.swash(q, x + w / 2, y - g.hd / 2, w + 18, 44, hot(n));
q.text(n, x, y - g.hd / 2, { s: 30, al: "left", c: go(n) > 0.5 ? "ink" : "lead", a: ready });
seg(q, x - 14, y - g.hd + 12, x - 14, g.h / 2 - 8, { c: "lead", w: 2, a: 0.7 * go(n), dash: [6, 10] });
});
C.W.forEach((b, r) => {
const z = C.z[r],
ym = y + g.rh * r + h / 2 + 8,
yt = ym + h / 2 + 24,
R = hot(b.b.n),
open = b.L.map(c => go(c.c.n)),
sofar = Math.max(0, ...open);
kit.swash(q, -g.w / 2 + (g.rw - 16) / 2, ym, g.rw - 16, 54, R);
q.text(b.b.n, -g.w / 2 + 8, ym, { s: 32, al: "left", p: ready });
const L = hot(b.b.left),
all0 = hot(b.b.sn),
w = b.end * z * ease.io(a);
q.solid(Pen.rect(x0 + w / 2, ym, w, h, 7), { fill: q.col(L.u > 0.5 ? L.c : "flow", "soft"), p: a, w: 4.5, seed: r + 3, shade: 5 });
if (L.u > 0 || R.u > 0) frame(q, { x: x0 + w / 2, y: ym, w, h }, L.u > R.u ? L : R);
b.L.forEach((c, k) => {
const e = open[k],
col = C.ks.indexOf(c.c.n),
pw = Math.abs(c.amt) * z,
x = lerp(x0 + Math.min(c.from, c.to) * z * ease.io(a), x0 + C.x[col + 1], e) + pw / 2,
H = hot(c.c.n, `${b.b.n}.${c.c.n}`);
this.chunk(q, o, x, ym, pw, h, c.amt, g.names.indexOf(c.c.n), a, H.u > R.u ? H : R, r + k + 5);
q.text(this.word(o, c), x0 + C.x[col + 1], yt, { s: 28, al: "left", c: c.amt < 0 ? "ok" : "bad", p: clamp(e * 3 - 2) });
});
frame(q, box(x0, ym - h / 2, x0 + b.v0 * z, ym + h / 2), { u: all0.u * (1 - sofar), c: all0.c }, { r: 8 });
const all = `${b.b.sn} ${num(b.v0, 1)}${g.unit}`,
rest = `${b.b.left} ${num(b.end, 1)}${g.unit}（${pct(b.end / (b.v0 || 1))}）`;
q.text(sofar < 0.5 ? all : rest, x0, yt, { s: 28, al: "left", wt: 750, p: ready, a: Math.abs(1 - 2 * sofar) });
});
},
steps(q, o, t, a) {
const g = o.g,
X = v => this.X(o, v),
d = V(o, "done", t),
vs = g.S.map(c => V(o, c.n, t)),
last = vs[vs.length - 1] || 1,
ready = clamp(a * 2 - 0.9),
h = Math.min(g.rh * 0.66, 72);
g.S.forEach((c, i) => {
const y = this.top(o) + g.rh * (i + 0.5),
u = ramp(0, 0.7, clamp(d - i)) * ease.io(a),
was = i ? vs[i - 1] : 0,
v = vs[i],
gain = v - was,
H = LE.hot(o, t, c.n),
x1 = X(lerp(was, v, u)),
base = Math.min(was, v);
kit.swash(q, -g.w / 2 + (g.rw - 16) / 2, y, g.rw - 16, 50, H);
q.text(c.n, -g.w / 2 + 6, y, { s: 32, al: "left", c: u > 0.3 ? "ink" : "lead", p: ready });
dash(q, box(X(0), y - h / 2, X(v), y + h / 2), (1 - u) * ready * 0.8, 7);
if (u <= 0) return;
if (i) q.solid(Pen.rect((X(0) + X(base)) / 2, y, X(base) - X(0), h, 7), { fill: q.col("mute", "soft"), c: "mute", p: Math.min(1, u * 3), w: 3, shade: 0, seed: i });
const pw = Math.abs(x1 - X(was));
q.solid(Pen.rect((x1 + X(was)) / 2, y, Math.max(2, pw), h, 7), { fill: q.col(gain < 0 ? "bad" : i ? "ok" : "flow", "soft"), p: Math.min(1, u * 3), w: 4.5, seed: i + 4, shade: 5 });
if (gain < 0) hatch(q, x1 + 4, y - h / 2 + 4, pw - 8, h - 8, { c: "bad", a: 0.6 });
if (i < g.S.length - 1) q.line([[X(v), y + h / 2], [X(v), y + g.rh - h / 2]], { c: "lead", w: 2.6, dash: [7, 8], a: clamp(u * 2 - 1), rough: 0 });
frame(q, box(X(0), y - h / 2, X(Math.max(was, v)), y + h / 2), H, { r: 9 });
const s = i ? `${gain < 0 ? "倒贴" : "这层赚"} ${num(Math.abs(gain), 1)}${gain < 0 ? "" : `，占 ${pct(gain / last)}`}` : `占${g.S[g.S.length - 1].n} ${pct(gain / last)}`,
sw = LE.measure(s, 28),
price = `${num(v, 1)}${g.unit}`,
pwid = LE.measure(price, 32) + 20,
p = clamp(u * 3 - 2);
q.text(price, X(0) + 16, y, { s: 32, al: "left", wt: 800, p });
const inside = pw > sw + 24 && i,
roomL = X(base) - X(0) - pwid - 20 > sw;
q.text(s, inside ? (x1 + X(was)) / 2 : !i ? X(v) - 16 : roomL ? X(base) - 16 : X(Math.max(was, v)) + 16, y, { s: 28, al: inside ? "center" : !i || roomL ? "right" : "left", c: gain < 0 ? "bad" : i ? "ok" : "mute", p });
});
},
reads(o, t) {
if (o.g.mode === "steps") return {};
return Object.fromEntries(this.walk(o, t).flatMap(b => {
const p = b.b.n ? b.b.n + "." : "";
return [[p + b.b.left, b.now], ...b.L.map(c => [p + c.c.n + ".切掉", Math.abs(c.amt)])];
}));
},
tell(o, t) {
const g = o.g,
d = V(o, "done", t);
if (g.mode === "steps") {
const v = g.S.map(c => V(o, c.n, t));
return `一层层的价：${g.S.map((c, i) => `${c.n} ${num(v[i], 1)}${g.unit}${i ? `（${v[i] < v[i - 1] ? "倒贴" : "赚"} ${num(Math.abs(v[i] - v[i - 1]), 1)}）` : ""}`).slice(0, Math.ceil(d)).join(" → ")}`;
}
return this.walk(o, t)
.map(b => `${b.b.n ? b.b.n + "：" : ""}${b.b.sn} ${num(b.v0, 1)}${g.unit}，${b.L.filter(c => c.u > 0.5).map(c => `${c.c.n} ${this.word(o, c)}`).join("，") || "还没切"}，${b.b.left} ${num(b.now, 1)}${g.unit}`)
.join("；");
},
check(o, say, film) {
const s = o.spec,
g = o.g,
{ B, S, mode } = g,
eg = '{ "is": "slices", "start": ["出厂价", 100], "cuts": { "明扣": 8, "搭赠": "10%" }, "left": "到手", "unit": "元" }';
if (mode === "steps") {
if (S.length < 2) return say("error", 'steps 至少写两层价：{ "出厂价": 60, "一批价": 68, "零售价": 100 }');
for (const [n, v] of Object.entries(s.steps)) if (!isNum(cell(v))) say("error", `“${n}”要写成一个数，写的是“${v}”`);
if (S.length > 6) say("warn", `${S.length} 层价太挤，留最要紧的五六层`);
} else if (!B.length || B.some(b => !b.C.length)) return say("error", `没写切哪几刀：${eg}`);
for (const b of B) {
const at = b.n ? `“${b.n}”` : "";
for (const c of b.C) {
if (c.src != null) say("error", `${at}“${c.n}”看不懂：“${c.src}”。写成 8、"8%"（切当时剩下的）或 "8% of ${b.sn || "起点名"}"（切最初的）`);
if (c.of && c.of !== b.sn) say("error", `${at}“${c.n}”写的是 of ${c.of}，只能写起点的名字：of ${b.sn || "（先写上 start）"}`);
}
const all = [b.sn, b.left, ...b.C.map(c => c.n)],
twin = all.find((n, i) => n && all.indexOf(n) !== i);
if (twin) say("error", `${at}“${twin}”出现了两次，点名点不清：换个叫法`);
}
if (mode === "bars" && B.length > 4) say("warn", `${B.length} 条并排太挤，留三四条最说明问题的`);
if (mode === "one" && g.names.length > 7) say("warn", `${g.names.length} 刀太碎，小的并成“其他”`);
oddWords(say, [...S.map(c => c.n), ...B.flatMap(b => [b.n, b.sn, b.left]), ...g.names].filter(Boolean));
if (["done", "share", "t"].some(k => [...S.map(c => c.n), ...g.names].includes(k))) say("error", "名字不能叫 done、share、t，这几个是旋钮");
const low = mode === "steps" ? 0 : Math.min(...this.walk(o, 1e9).flatMap(b => b.L.map(c => c.to)));
if (low < 0 && !B.some(b => b.C.some(c => c.sg < 0))) say("warn", `切过头了，剩下是 ${num(low, 1)}：数写对了吗？按百分比切的要带 %`);
const top = Math.max(...o.tr.done.k.map(k => +k.to || 0));
if (top > (mode === "steps" ? S.length : g.names.length)) say("warn", `一共只有 ${mode === "steps" ? S.length : g.names.length} 刀，done 拧到了 ${top}`);
if (used(film, o, "share") && mode !== "bars") say("warn", "share 只在几条并排（bars）时有用");
},
});
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step, Pen, part, kit, hot } = LE;
const V = (o, n, t) => o.tr[n].at(t);
const io = x => ease.io(clamp(x));
const bare = s => String(s).replace(/\s/g, "");
const list = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
const CN = n => (n <= 10 ? "" : n < 20 ? "十" : "二十") + (n === 20 ? "" : "一二三四五六七八九十"[(n - 1) % 10]);
const wide = (L, fs) => Math.max(0, ...L.map(s => LE.measure(s, fs)));
const cool = { u: 0, c: "key" };
const wash = (q, b, h, r = 9) => kit.swash(q, b.x, b.y, b.w, b.h, h, r);
const rim = (q, b, h, w, r = 9, seed = 6) => h.u > 0 && q.line(Pen.rect(b.x, b.y, b.w, b.h, r), { c: h.c, w, close: true, seed, a: h.u });
const wrap = (s, fs, max) => {
let L = LE.wrap(s, fs, max);
for (let m = max - fs / 2; m > fs; m -= fs / 2) {
const K = LE.wrap(s, fs, m);
if (K.length > L.length) break;
L = K;
}
return L;
};
const loop = function (q, o, key, t, p) {
const b = this.box(o, key, t);
if (!b || b.h > 90) return false;
q.line(Pen.rect(b.x, b.y, b.w + 18, b.h + 10, b.h / 2), { c: "key", w: 6, p, close: true, rough: 2, seed: 3 });
return true;
};
const shoot = (q, P, st) => st.p > 0 && q.arrow(P, { ...st, hs: st.hs * clamp(st.p * 3) });
const fit = (fs, W, H, lay) => {
const over = g => g.w > W || g.h > H;
let g;
do g = lay(fs);
while (over(g) && --fs >= 30);
if (!over(g)) return g;
[W, H, fs] = [W * 1.12, H * 1.2, 30];
do g = lay(fs);
while (over(g) && --fs >= 24);
return g;
};
const far = (o, p) => Math.max(...o.tr[p].k.map(k => (typeof k.to === "number" ? k.to : 0)));
const drivers = (film, o, p) => film.order.flatMap(k => (k.drives || []).filter(d => d.o === o && d.prop === p).map(d => ({ g: k.g, f: d.f })));
const reach = (o, say, film, p, n, what, idle) => {
if (far(o, p) > n + 1e-9) say("error", `${what} ${n}，${p} 却拧到了 ${far(o, p)}`);
else if (n && idle && far(o, p) < 0.5 && !drivers(film, o, p).length) say("warn", `${idle}：讲到时写 ${o.id.split("@")[0]}.${p} 1`);
};
const silent = (o, say, film, props) => {
if ([...(o.lamps || new Map()).keys()].some(Boolean) || props.some(p => o.tr[p] && (far(o, p) > 0.5 || drivers(film, o, p).length))) return;
say("warn", `画了没讲：台词里一次都没点到里面的东西（${o.part.hears(o.spec).slice(0, 4).map(x => x[0]).join("、")}……），也没有一步步走`);
};
const MONO = `Menlo,Consolas,"DejaVu Sans Mono","Noto Sans Mono",monospace,${LE.font}`;
const mlen = s => [...String(s)].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 1 : 0.6), 0);
const mono = (q, s, x, y, { s: fs, c = "ink", st = null, n = 1e9 }) => {
const g = q.c;
let kind = -1,
i = 0;
g.save();
g.textAlign = "center";
g.textBaseline = "middle";
for (const ch of s) {
if (i >= n) break;
const k = st ? st[i] : 0,
w = mlen(ch) * fs;
if (k !== kind) {
g.font = `${k === 1 ? 800 : 600} ${fs}px ${MONO}`;
g.fillStyle = q.col(["", "", "ok", "mute"][k] || c, "word");
kind = k;
}
if (ch !== " ") g.fillText(ch, x + w / 2, y + fs * 0.04);
x += w;
i += ch.length;
}
g.restore();
};
const KEYS = new Set(
("def class return if elif else for while in not and or is import from as with try except finally raise yield lambda None True False pass break continue global nonlocal async await del " +
"function var let const new this void public private static virtual struct then fi do done case esac export local null true false SELECT FROM WHERE GROUP BY ORDER HAVING JOIN LEFT INNER ON AS").split(" "),
);
const paint = s => {
const st = new Uint8Array(s.length);
for (const m of s.matchAll(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`)|((?:^|\s)(?:#|\/\/).*$)|([A-Za-z_$][\w$]*)/g))
st.fill(m[1] ? 2 : m[2] ? 3 : +KEYS.has(m[3]), m.index, m.index + m[0].length);
return st;
};
const words = s => s.match(/(?:"[^"]*"|'[^']*'|[^\s|<>;&"'])+|\|\||&&|>>|[|<>;&]/g) || [];
const seg = (s, w) => {
const i = s.indexOf(w),
at = Array.from(s, (c, k) => k).filter(k => s[k] !== " "),
j = bare(s).indexOf(bare(w));
return i >= 0 ? [i, i + w.length] : j < 0 ? null : [at[j], at[j + bare(w).length - 1] + 1];
};
const linesOf = s => (Array.isArray(s.lines) ? s.lines : String(s.lines || "（还没写代码）").split("\n")).map(x => String(x).replace(/\t/g, "    "));
part("code", {
glow: true,
quiet: true,
z: 1,
grow: 1.1,
pace: { cut: 1.5 },
inline: { w: 700, h: 500 },
lines: true,
make(s) {
const L = linesOf(s),
n = L.length,
bad = [],
cuts = {},
phases = [],
out = {},
ok = k => Number.isInteger(+k) && k >= 1 && k <= n,
off = (k, what, like) => ok(k) || (bad.push(`${what} 写了第 ${k} 行，可代码只有 ${n} 行：写成 ${like}`), false);
for (const [k, v] of Object.entries(s.cut || {})) {
if (!off(k, "cut", '"cut": { "1": ["第一块", "第二块"] }')) continue;
let from = 0;
cuts[k] = (Array.isArray(v) ? v : words(L[k - 1])).flatMap(it => {
const [w, as, to] = list(it),
i = L[k - 1].indexOf(w, from);
if (!w || i < 0) return bad.push(`cut 里的“${w}”在第 ${k} 行找不到：照抄行里的字，从左到右写`), [];
from = i + w.length;
return { w, i, as: as || "", to: to === undefined ? [w] : list(to).map(String), turn: to !== undefined };
});
}
for (const [name, r] of Object.entries(s.phases || {})) {
const R = (Array.isArray(r) && Array.isArray(r[0]) ? r : [r]).filter(x => Array.isArray(x) && ok(x[0]) && ok(x[1]) && x[1] >= x[0]);
R.length ? phases.push({ name, R }) : bad.push(`phases 里“${name}”的行号不对：写成 "${name}": [从第几行, 到第几行]，代码一共 ${n} 行`);
}
for (const [k, v] of Object.entries(s.out || {})) if (off(k, "out", `"out": { "${n}": "打印出来的字" }`)) out[k] = list(v).map(x => (x == null ? "" : String(x)));
const order = Array.isArray(s.order) ? s.order.filter(ok) : null,
shown = Object.values(out).flat().filter(Boolean).length,
say = s.outName || "屏幕上",
W = s.w || 1240,
H = s.h || 660,
back = order ? 30 : 0,
top = s.t ? 58 : 0,
long = Math.max(...L.map(mlen)),
pw = phases.length ? Math.min(132, wide(phases.map(p => p.name), 26)) + 34 : 0;
if (order && order.length < s.order.length) bad.push(`order 里要全是行号，1 到 ${n}：像 "order": [1, 4, 2, 3]，按真正跑的先后写`);
const wideOut = Math.max(0, ...Object.values(out).flat().map(mlen));
const lay = side => fs => {
const x0 = Math.max(20 + pw + 72 + back + LE.measure(String(n), fs * 0.8), shown && !side ? Math.min(LE.measure(say, 26), 140) + 46 : 0),
C = {},
con = shown && !side ? shown * fs * 1.45 + 48 : 0,
sw = side ? Math.max(wideOut * fs * 0.94 + 56, LE.measure(say, 26) + 56, 190) : 0;
let w = Math.max(x0 + long * fs + 34, 460, s.t ? LE.measure(s.t, 34) + 60 : 0),
more = 0;
for (const [k, I] of Object.entries(cuts)) {
const slot = I.map(x => Math.max(mlen(x.w) * fs + 26, Math.min(LE.measure(x.as, 26), 136))),
args = I.flatMap((x, i) => x.to.map(t => ({ t, i, w: mlen(t || " ") * fs + 26 }))),
turn = I.some(x => x.turn);
const put = ws => {
let x = x0 - 10;
const X = ws.map(v => ((x += v + 16), x - 16 - v / 2));
w = Math.max(w, x + 8);
return X;
};
const as = I.map((x, i) => (x.as ? wrap(x.as, 26, slot[i] + 2) : []));
C[k] = { as, args, turn, X: put(slot), Y: turn ? put(args.map(q => q.w)) : [], e1: 20 + 33 * Math.max(0, ...as.map(a => a.length)), e2: turn ? fs * 1.6 + 78 : 0 };
more += C[k].e1 + C[k].e2;
}
const lh = clamp((H - top - con - more - 40) / n, fs * 1.42, fs * 1.72),
tall = Math.max(40 + n * lh + more + con, side ? shown * fs * 1.45 + 78 : 0);
return { cs: fs, x0, C, w: Math.ceil(w + (side ? sw + 14 : 0)), h: Math.ceil(top + tall), con, lh, more, sw };
};
const size = g => g.cs * Math.min(1, W / g.w, H / g.h),
under = fit(38, W, H, lay(false)),
beside = shown > 2 ? fit(38, W, H, lay(true)) : null,
g = beside && size(beside) > size(under) * 1.12 ? beside : under;
const seq = L.map((x, i) => i + 1);
return Object.assign(g, {
L, n, st: L.map(paint), bad, cuts, phases, out, order, seq, shown, say, pw, back, top, W, long,
fs: Math.min(g.cs, phases.length || Object.keys(cuts).length ? 26 : 99),
chars: L.join("").length,
keep: ["at", "step"],
alias: Object.assign(order ? {} : { step: "at" }, Object.fromEntries(phases.map(p => [bare(p.name), p.name]))),
props: Object.assign({ [order ? "step" : "at"]: typeof s.at === "number" ? s.at : 0, cut: 0 }, Object.fromEntries(seq.map(i => [i + ".on", 1])), s.t ? { t: s.t } : null),
});
},
prepare(o, film) {
if (o.g.order) return {};
const k = o.tr.at.k.slice(1),
L = k.map(x => x.to);
if (drivers(film, o, "at").length || !L.some((x, i) => i && x > 0 && x < L[i - 1])) return {};
return { L, s: t => k.reduce((s, x, i) => (t >= x.a ? i + clamp((t - x.a) / (x.b - x.a)) : s), 0) };
},
run(o, t) {
const g = o.g,
m = o.sim || {},
L = g.order || m.L || g.seq,
s = clamp(g.order ? V(o, "step", t) : m.L ? m.s(t) : V(o, "at", t), 0, L.length),
j = Math.floor(s),
u = s - j,
a = L[Math.max(0, j - 1)],
b = u > 0 ? L[j] : a;
return { L, s, j, u, y: clamp(m.L ? V(o, "at", t) || a : lerp(a, b, j ? u : 1), 1, g.n), on: clamp(s * 1.8) };
},
geo(o, t) {
const g = o.g,
c = V(o, "cut", t),
ex = i => (g.C[i] ? g.C[i].e1 * io(c * 1.5) + g.C[i].e2 * io((c - 1) * 2.6) : 0),
y0 = -g.h / 2 + g.top + (g.more - Object.keys(g.C).reduce((a, k) => a + ex(k), 0)) / 2,
Y = [];
let y = y0 + 20;
for (const i of g.seq) {
Y[i] = y + g.lh / 2;
y += g.lh + ex(i);
}
const at = v => lerp(Y[Math.floor(v)], Y[Math.ceil(v)], v % 1);
return { c, Y, at, y0, y1: Math.max(y + 20, g.sw ? y0 + g.shown * g.cs * 1.45 + 78 : 0), x: -g.w / 2 + g.x0, r: g.w / 2 - (g.sw ? g.sw + 14 : 0) };
},
spots: o => o.g.seq.map(String).concat(o.g.phases.map(p => p.name), o.g.shown ? "屏幕" : []),
lights: (o, p) => (/\.on$/.test(p) ? p.slice(0, -3) : null),
hears(s) {
const L = linesOf(s),
where = {};
L.forEach((x, i) => (x.match(/[A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*/g) || []).forEach(w => (where["$" + w] = where["$" + w] || new Set()).add(i + 1)));
return [CN, i => ` ${i} `, i => i].flatMap(f => L.map((x, i) => [`第${f(i + 1)}行`, String(i + 1)])).concat(
[["最后一行", String(L.length)]],
Object.entries(where).flatMap(([w, at]) => (at.size === 1 ? [[w.slice(1), [...at][0] + "." + w.slice(1)]] : [])),
Object.keys(s.phases || {}).map(p => [p, p]),
s.out ? [["屏幕", "屏幕"]] : [],
);
},
box(o, key, t) {
const g = o.g,
G = this.geo(o, t),
[, k, frag] = String(key).match(/^(\d+)(?:\.(.+))?$/) || [],
fs = g.cs,
p = g.phases.find(p => bare(p.name) === bare(key));
if (key === "屏幕" && g.sw) return { x: g.w / 2 - 4 - g.sw / 2, y: (G.y0 + G.y1) / 2, w: g.sw, h: G.y1 - G.y0 };
if (key === "屏幕" && g.shown) return { x: 0, y: G.y1 + g.con / 2 + 8, w: g.w - 8, h: g.con - 20 };
if (p) {
const [a, b] = p.R[0];
return { x: -g.w / 2 + 14 + g.pw / 2, y: (G.Y[a] + G.Y[b]) / 2, w: g.pw, h: G.Y[b] - G.Y[a] + g.lh };
}
if (!(k >= 1 && k <= g.n)) return null;
const s = g.L[k - 1],
r = frag ? seg(s, frag) : [s.search(/\S|$/), s.length],
at = i => G.x + mlen(s.slice(0, i)) * fs;
if (!r) return null;
const i = (g.cuts[k] || []).findIndex(x => frag && r[0] >= x.i && r[1] <= x.i + x.w.length),
it = i >= 0 && g.cuts[k][i],
dx = it ? (g.C[k].X[i] - g.w / 2 - (at(it.i) + at(it.i + it.w.length)) / 2) * io(G.c) : 0;
return { x: (at(r[0]) + at(r[1])) / 2 + dx, y: G.Y[k], w: at(r[1]) - at(r[0]) + 14, h: frag ? fs * 1.35 : g.lh * 0.9 };
},
draw(q, o, t, a) {
const g = o.g,
G = this.geo(o, t),
R = this.run(o, t),
fs = g.cs,
p = io(a * 1.6),
f = clamp(a * 2 - 0.9),
right = G.r - 14,
near = i => R.on * clamp(1 - 2 * Math.abs(R.y - i));
kit.title(q, o, 0, G.y0 - 32, t, a);
q.solid(Pen.rect((G.r - g.w / 2) / 2, (G.y0 + G.y1) / 2, G.r + g.w / 2 - 8, G.y1 - G.y0, 18), { p, seed: 3 });
const cut = i => (g.cuts[i] ? 1 - clamp(G.c * 3) : 1),
band = (i, c, u) => wash(q, { x: (G.x - 12 + right) / 2, y: G.at(i), w: right - G.x + 12, h: g.lh * 0.86 }, { c, u: u * f * cut(Math.round(i)) });
for (const i of new Set(R.L.slice(0, R.j))) if (g.L[i - 1].trim()) band(i, "ink", Math.min(0.75, Math.abs(i - R.y)));
band(R.y, "key", R.on);
for (const [k] of o.lamps || []) {
const h = hot(o, t, k),
b = h.u > 0 && /^\d/.test(k) && this.box(o, k, t);
if (!b) continue;
if (!k.includes(".")) band(+k, h.c, h.u);
else {
h.u *= cut(parseInt(k));
wash(q, b, h);
q.line(Pen.curve([b.x - b.w / 2 + 4, b.y + b.h / 2 - 2], [b.x + b.w / 2 - 4, b.y + b.h / 2 - 2]), { c: h.c, w: 4, a: h.u });
}
}
for (const ph of g.phases) {
const u = Math.max(hot(o, t, ph.name).u, ...ph.R.map(([x, y]) => R.on * clamp(1 - 2 * Math.max(x - R.y, R.y - y)))),
bx = -g.w / 2 + g.pw + 2,
T = wrap(ph.name, 26, 134),
tw = wide(T, 26);
for (const [x, y] of ph.R) {
const [y0, y1] = [G.Y[x] - g.lh * 0.36, G.Y[y] + g.lh * 0.36],
m = (y0 + y1) / 2,
bar = [[bx, y0], [bx, m], [bx, y1]];
q.line(bar, { c: "mute", w: 6, p, rough: 0.7, seed: x });
if (u > 0) q.line(bar, { c: "key", w: 8, a: u, rough: 0.7, seed: x });
wash(q, { x: bx - 14 - tw / 2, y: m, w: tw + 14, h: T.length * 34 + 6 }, { c: "key", u });
q.text(T.join("\n"), bx - 14 - tw / 2, m, { s: 26, c: u > 0.5 ? "key" : "mute", p: f, lh: 1.28 });
}
}
let left = g.chars * f;
g.L.forEach((s, i) => {
const n = Math.min(s.length, left) * V(o, i + 1 + ".on", t);
left -= s.length;
q.text(String(i + 1), G.x - 20, G.Y[i + 1], { s: fs * 0.8, al: "right", c: Math.max(hot(o, t, String(i + 1)).u, near(i + 1)) > 0.5 ? "key" : "mute", p: f });
if (g.cuts[i + 1] && G.c > 0) this.apart(q, o, t, i + 1, G);
else mono(q, s, G.x, G.Y[i + 1], { s: fs, st: g.st[i], n });
});
if (R.on > 0) this.point(q, g, G, R);
if (g.shown) this.screen(q, o, t, G, R, p, f);
},
ring: loop,
point(q, g, G, R) {
const x = G.x - 28 - LE.measure(String(g.n), g.cs * 0.8),
y = G.at(R.y),
j = R.u > 0 ? R.j : R.j - 1,
[from, to] = [R.L[j - 1], R.L[j]];
if (from && to !== from + 1) {
const [a, b] = [G.Y[from], G.Y[to]],
w = 26 + Math.min(18, Math.abs(b - a) * 0.06),
arc = Array.from({ length: 17 }, (_, i) => [x - 40 - w * Math.sin((i / 16) * Math.PI), lerp(a, b, i / 16)]);
q.line(arc, { c: "key", w: 4, dash: [9, 10], p: R.u || 1, a: 0.8, rough: 0.4 });
}
shoot(q, [[x - 40, y], [x - 20, y], [x, y]], { c: "key", w: 8, p: R.on, hs: 23, rough: 0.6 });
},
apart(q, o, t, k, G) {
const g = o.g,
fs = g.cs,
C = g.C[k],
u = io(G.c),
v = clamp(G.c - 1),
y = G.Y[k],
X0 = -g.w / 2,
y2 = y + g.lh / 2 + C.e1 + 34 + fs * 0.75,
chip = (w, x, y, c, p, st) => {
q.solid(Pen.rect(x, y, mlen(w || " ") * fs + 24, fs * 1.5, 10), { p, w: 3.5, c, shade: 3, seed: w.length + 2 });
mono(q, w, x - (mlen(w) * fs) / 2, y, { s: fs, st, c });
};
g.cuts[k].forEach((it, i) => {
chip(it.w, lerp(G.x + (mlen(g.L[k - 1].slice(0, it.i)) + mlen(it.w) / 2) * fs, X0 + C.X[i], u), y, hot(o, t, `${k}.${it.w}`).u > 0.5 ? "key" : "ink", clamp(u * 1.8 - 0.5), g.st[k - 1].slice(it.i));
q.text(C.as[i].join("\n"), X0 + C.X[i], y + g.lh / 2 + 8 + C.as[i].length * 16.5, { s: 26, c: it.turn ? "key" : "mute", p: clamp(u * 2 - 1), lh: 1.26 });
});
if (!C.turn || v <= 0) return;
q.text(o.spec.cutName || "真正收到的", G.x - 10, y2 - fs * 0.75 - 22, { s: 26, al: "left", p: clamp(v * 2) });
C.args.forEach((r, i) => {
const w = io(v * 1.8 - 0.4 - (0.4 * i) / C.args.length);
if (w <= 0) return;
chip(r.t, X0 + lerp(C.X[r.i], C.Y[i], w), y2, g.cuts[k][r.i].turn ? "key" : "ink", clamp(w * 1.6));
q.text(String(i), X0 + C.Y[i], y2 + fs * 0.75 + 20, { s: 24, c: "mute", p: clamp(v * 3 - 2) });
});
},
prints(o, R) {
const nth = {};
return R.L.slice(0, R.j + 1).flatMap((i, j) => {
const v = clamp((R.s - j - 0.5) / 0.5),
s = (o.g.out[i] || [])[(nth[i] = (nth[i] || 0) + 1) - 1];
return !s || v <= 0 ? [] : { s, v, now: j >= R.s - 1 };
});
},
screen(q, o, t, G, R, p, f) {
const g = o.g,
b = this.box(o, "屏幕", t),
fs = g.cs * 0.94,
T = wrap(g.say, 26, g.x0 - 40),
y0 = b.y - b.h / 2 + (g.sw ? 58 : 13),
x = g.sw ? b.x - b.w / 2 + 28 : G.x;
q.solid(Pen.rect(b.x, b.y, b.w, b.h, 14), { fill: q.col("ink", "soft"), p, w: 4, shade: 0, seed: 8 });
rim(q, b, hot(o, t, "屏幕"), 6, 14, 8);
if (g.sw) q.text(g.say, x, y0 - 28, { s: 26, al: "left", c: "mute", p: f });
else q.text(T.join("\n"), G.x - 24, y0 + Math.max(g.cs * 0.72, T.length * 17), { s: 26, al: "right", c: "mute", p: f, lh: 1.26 });
this.prints(o, R).slice(0, g.shown).forEach((r, i) => {
const y = y0 + g.cs * 1.45 * (i + 0.5),
w = mlen(r.s) * fs;
if (r.now) wash(q, { x: x + w / 2, y, w: w + 22, h: fs * 1.36 }, { c: "key", u: r.v });
mono(q, r.s, x, y, { s: fs, n: r.s.length * r.v });
});
},
tell(o, t) {
const R = this.run(o, t),
i = Math.round(R.y),
P = this.prints(o, R).map(r => r.s);
return (R.s < 0.5 ? "代码还没开始跑" : `代码跑到第 ${i} 行：${o.g.L[i - 1].trim()}`) + (P.length ? `；${o.g.say}有 ${P.join(" / ")}` : "") + (V(o, "cut", t) > 0.5 ? "；有一行已经拆成几块" : "");
},
check(o, say, film) {
const g = o.g,
id = o.id.split("@")[0],
p = g.order ? "step" : "at";
if (!g.L.join("").trim() || !o.spec.lines) say("error", '没写代码：写成 "lines": ["a = [1, 2]", "b = a"]，一行一个');
g.bad.forEach(m => say("error", m));
silent(o, say, film, [p, "cut"]);
if (typeof o.spec.at === "number" && !o.sk) say("error", `在 stage 里 at 是“摆在哪”，不是第几行：去掉它，开口时写 ${id}.${p} ${o.spec.at}`);
reach(o, say, film, p, g.order ? g.order.length : g.n, g.order ? "order 的步数只有" : "代码的行数只有", g.shown && `写了 out，可箭头一步都没走，${g.say}一直是空的`);
reach(o, say, film, "cut", Object.values(g.C).some(c => c.turn) ? 2 : Object.keys(g.C).length ? 1 : 0, 'cut 最多拧到（写了 ["*.txt", "先被展开", ["a.txt", "b.txt"]] 这种第三样的才能到 2）', "写了 cut，可一直没拉开");
if (g.w > g.W * 1.13) {
const most = Math.floor((g.W - g.x0 - 34) / (24 * 0.6));
say("warn", g.long * 24 + g.x0 + 34 > g.W ? `第 ${g.L.findIndex(x => mlen(x) === g.long) + 1} 行太长，字被挤小了：一行别超过 ${most} 个字符，拆成两行，或者去掉不讲的部分` : "cut 拉开的几块太宽，字被挤小了：块少分几个，或者一行拆成两行");
}
const L = this.run(o, film.total).L;
for (const k of Object.keys(g.out).filter(k => g.out[k][0])) {
const next = L[L.indexOf(+k) + 1],
d = g.L.findIndex((x, i) => i !== k - 1 && /^\s*def /.test(x) && g.L[k - 1].includes(x.match(/def\s+([^\s(]+)/)?.[1] + "(")),
deep = i => g.L[i].match(/^\s*/)[0].length;
if (d >= 0 && next - 1 > d && g.L.slice(d + 1, next).every((x, i) => !x.trim() || deep(d + 1 + i) > deep(d))) say("warn", `第 ${k} 行要先进函数里跑，回来才打印得出来，现在一走到就打印了：order 里跑完函数再写一次 ${k}，out 写成 "${k}": ["", "${g.out[k][0]}"]`);
}
if (g.n > 14) say("warn", `有 ${g.n} 行，看不过来：只留要讲的几行，别的用一行 # …… 带过`);
for (const k of g.order ? [] : drivers(film, o, "at")) {
const S = Array.from({ length: 41 }, (_, i) => k.f(k.g.pills ? ((k.g.pills.length - 1) * i) / 40 : lerp(k.g.a, k.g.b, i / 40)));
if (S.some((x, i) => i && x < S[i - 1] - 1e-6)) say("error", `旋钮 ${k.g.name} 带着 at 往回跳，分不清哪几行真的跑过：在代码里写 "order": [按真正跑的先后写行号]，旋钮改带 ${id}.step`);
}
},
});
const cell = v => (typeof v === "string" && v[0] === "@" ? { to: bare(v.slice(1)) } : { s: v === null ? "空" : typeof v === "object" ? "？" : String(v), odd: v !== null && typeof v === "object" });
const same = (x, y) => (x ? !!y && x.s === y.s && x.to === y.to : !y);
const ids = v => list(v).map(x => bare(x).replace(/^@/, ""));
const known = new WeakMap();
const model = s => {
if (known.has(s)) return known.get(s);
const bad = new Set(),
info = new Map(),
S = [],
ever = new Set(),
lost = new Set();
let uid = 0,
now = new Map(),
at = "";
const err = m => bad.add(at + m),
nm = id => info.get(id).name;
const born = (name, v, area) => {
const id = bare(name),
obj = v && typeof v === "object" && !Array.isArray(v),
long = obj && ["has", "kind", "up"].some(k => k in v),
body = long ? (v.has === undefined ? {} : v.has) : v,
up = long && v.up ? (typeof v.up === "object" && !Array.isArray(v.up) ? Object.entries(v.up)[0] : ["上一级", v.up]) : ["", []];
if (!info.has(id)) info.set(id, { id, name, t: (long && v.t) || name, kind: (long && v.kind) || "", area });
if (up[0]) info.get(id).un = up[0];
if (v === null) return; // 先占个位子，等哪一步写 "+名字" 才出现
const arr = Array.isArray(body),
text = typeof body !== "object";
now.set(id, { id, arr, text, up: ids(up[1]), rows: text ? [{ c: "_", v: cell(body) }] : Object.entries(body || {}).map(([k, x]) => ({ c: arr ? ++uid : bare(k), k: arr ? null : k, v: cell(x) })) });
};
const ref = k => {
k = bare(k);
for (let i = k.indexOf("."); i > 0; i = k.indexOf(".", i + 1)) if (info.has(k.slice(0, i))) return [k.slice(0, i), k.slice(i + 1)];
return [k];
};
const put = (n, rk, v, squeeze) => {
if (rk === "up") return (n.up = ids(v));
const i = n.arr ? +rk : n.text ? 0 : n.rows.findIndex(r => r.c === rk),
len = n.rows.length;
if (n.arr && !(Number.isInteger(i) && i >= 0 && i <= len)) return err(`${nm(n.id)} 现在有 ${len} 格，下标从 0 数起，要加在最后写 "${nm(n.id)}.${len}"，写的却是 ${rk}`);
if (n.arr && (squeeze || i === len)) n.rows.splice(i, 0, { c: ++uid, k: null, v: cell(v) });
else if (i < 0) n.rows.push({ c: rk, k: rk, v: cell(v) });
else n.rows[i] = { ...n.rows[i], v: cell(v) };
};
const snap = () => {
for (const n of now.values()) {
for (const { v } of n.rows) {
if (v.odd) err(`${nm(n.id)} 的格子里不能直接写数组或对象：另写一张卡片，格子里写 "@卡片名"`);
if (v.to && !now.has(v.to)) err(`${nm(n.id)} 里有一格指着 @${v.to}，可这时候没有这张卡片：写进 cards，或者在这一步加上 "+${v.to}": [9]`);
}
for (const u of n.up) if (!now.has(u)) err(`${nm(n.id)} 的 up 写的是 ${u}，可这时候没有叫这个的`);
}
const st = { nodes: now, refs: new Map(), dead: new Set() };
for (let go = true; go; ) {
go = false;
st.refs.clear();
for (const n of now.values()) if (!st.dead.has(n.id)) for (const x of n.rows.map(r => r.v.to).concat(n.up)) x && st.refs.set(x, (st.refs.get(x) || 0) + 1) && ever.add(x);
for (const id of now.keys()) if (!info.get(id).area && ever.has(id) && !st.refs.get(id) && !st.dead.has(id)) go = !!st.dead.add(id);
}
const last = S[S.length - 1];
for (const id of last ? last.dead : []) if (now.has(id) && !st.dead.has(id)) lost.add(`第 ${S.length - 1} 步以后已经没人指着 ${nm(id)}，它就被收走了，第 ${S.length} 步却又指着它：断开之前，先让一个名字指住它，像 "先记着": "@${nm(id)}"`);
S.push(st);
};
for (const [k, v] of Object.entries(s.areas || {})) born(k, v, true);
for (const [k, v] of Object.entries(s.cards || {})) born(k, v, false);
snap();
list(s.steps).forEach((ops, i) => {
at = `第 ${i + 1} 步：`;
now = new Map([...now].map(([k, n]) => [k, { ...n, rows: n.rows.slice() }]));
for (const [key, v] of Object.entries(ops || {})) {
const sign = /^[+-]/.test(key) ? key[0] : "",
name = sign ? key.slice(1).trim() : key,
[id, rk] = ref(name),
n = now.get(id),
i = n && rk ? (n.arr ? +rk : n.rows.findIndex(r => r.c === rk)) : -1;
if (sign === "-") rk ? (n && n.rows[i] ? n.rows.splice(i, 1) : err(`要去掉 ${name}，可这时候没有这一格`)) : now.delete(id) || err(`要去掉 ${name}，可这时候没有它`);
else if (rk) n ? put(n, rk, v, sign) : err(`写了 ${key}，可这时候 ${nm(id)} 还没出现：先写 "+${nm(id)}": {}`);
else if (sign || info.has(id)) born(info.has(id) ? nm(id) : name, v, info.has(id) && info.get(id).area);
else err(`没有叫 ${key} 的：要新长出一张卡片，写 "+${key}"；要改一格，写成 "名字表.格子"`);
}
snap();
});
const M = { S, info, bad: [...bad], lost: [...lost], rows: id => S.flatMap(st => (st.nodes.get(id) || { rows: [] }).rows) };
known.set(s, M);
return M;
};
const climb = (st, id, seen = []) => {
const n = st.nodes.get(id);
if (!n || seen.includes(id)) return [];
const ups = n.up.filter(x => st.nodes.has(x)),
below = ups.map(x => climb(st, x, seen.concat(id))),
out = [id];
for (let L = below.concat([ups]).filter(l => l.length); L.length; ) {
const h = L.map(l => l[0]).find(x => !L.some(l => l.indexOf(x) > 0));
if (!h) return Object.assign(out, { odd: true });
out.push(h);
L = L.map(l => (l[0] === h ? l.slice(1) : l)).filter(l => l.length);
}
return Object.assign(out, { odd: below.some(l => l.odd) });
};
const settle = (L, gap) => {
const B = [],
mean = b => b.s / b.L.length;
let off = 0;
for (const q of L) {
q.off = off + q.h / 2;
off += q.h + gap;
let b = { s: q.want - q.off, L: [q] };
while (B.length && mean(B[B.length - 1]) > mean(b)) {
const p = B.pop();
b = { s: p.s + b.s, L: p.L.concat(b.L) };
}
B.push(b);
}
for (const b of B) for (const q of b.L) q.y = mean(b) + q.off;
};
const even = P => {
const d = [0];
for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
let j = 0;
return Array.from({ length: 49 }, (_, i) => {
const x = (d[d.length - 1] * i) / 48;
while (j < P.length - 2 && d[j + 1] < x) j++;
const u = clamp((x - d[j]) / (d[j + 1] - d[j] || 1));
return [lerp(P[j][0], P[j + 1][0], u), lerp(P[j][1], P[j + 1][1], u)];
});
};
const glide = (a, b) => Pen.drop([a[1], a[0]], [b[1], b[0]]).map(p => [p[1], p[0]]);
const corners = P =>
P.flatMap((p, i) => {
if (!i || i === P.length - 1) return [p];
const [a, b] = [P[i - 1], P[i + 1]].map(q => {
const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
k = Math.min(18, d / 2) / d;
return [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
});
return [0, 0.25, 0.5, 0.75, 1].map(t => [0, 1].map(j => lerp(lerp(a[j], p[j], t), lerp(p[j], b[j], t), t)));
});
const seat = (M, fs, W, tag) => {
const { S, info } = M,
rowH = Math.round(fs * 1.62),
headH = Math.round(fs * 1.5),
ks = Math.max(24, fs * 0.8),
pad = 14,
N = new Map(),
E = new Map();
for (const f of info.values()) {
const all = S.map(st => st.nodes.get(f.id)).filter(Boolean),
R = M.rows(f.id),
most = k => Math.max(0, ...all.map(n => n[k].length)),
[n, ups] = [most("rows"), most("up")],
arr = all.some(n => n.arr),
text = all.some(n => n.text),
points = ups || R.some(r => r.v.to),
flat = arr && !points,
big = text ? Math.max(...R.map(r => mlen(r.v.s))) * fs : wide(R.map(r => r.v.s || ""), fs),
valW = Math.max(flat || points ? fs * 1.9 : 0, big + fs * 0.9),
keyW = flat || text ? 0 : Math.max(arr ? ks * 0.7 : 0, ups ? LE.measure(f.un, ks) : 0, wide(R.map(r => r.k || ""), fs)) + 14,
head = LE.measure(f.t, fs) + (f.kind ? LE.measure(f.kind, ks) + 16 : 0);
N.set(f.id, { f, id: f.id, n, ups, flat, arr, text, valW, head, col: 0, w: Math.max(f.area ? 122 : 0, head, flat ? Math.max(1, n) * valW : keyW + valW) + pad * 2, h: headH + (flat ? 28 + rowH : Math.max(0.8, n + ups) * rowH) + 8 });
}
const col0 = [...N.values()].filter(b => b.f.area);
for (const b of col0) b.w = Math.max(...col0.map(b => b.w));
const D = new Map([...N.keys()].map(k => [k, new Set()])),
leads = (a, b, seen = new Set()) => a === b || [...D.get(a)].some(x => !seen.has(x) && seen.add(x) && leads(x, b, seen));
for (const st of S)
for (const n of st.nodes.values())
for (const [c, to] of n.rows.map(r => [r.c, r.v.to]).concat(n.up.map((x, i) => ["up" + i, x]))) {
const key = `${n.id}|${c}|${to}`;
if (!to || !N.has(to) || E.has(key)) continue;
const i = String(c).startsWith("up") ? n.rows.length + +c.slice(2) : n.rows.findIndex(r => r.c === c),
e = { from: N.get(n.id), to: N.get(to), c, dy: headH + (i + 0.5) * rowH, mid: [] };
e.side = e.to.f.area;
e.back = !e.side && leads(to, n.id);
if (!e.back && !e.side) D.get(n.id).add(to);
E.set(key, e);
}
const all = [...N.values()],
links = [...E.values()],
ahead = links.filter(e => !e.back && !e.side),
backs = links.filter(e => e.back);
if (all.some(b => b.f.area)) for (const b of all) b.col = +!b.f.area;
for (const _ of all) for (const e of ahead) e.to.col = Math.max(e.to.col, e.from.col + 1);
const cols = Math.max(0, ...all.map(b => b.col)) + 1,
colW = Array.from({ length: cols }, (_, c) => Math.max(40, ...all.filter(b => b.col === c).map(b => b.w))),
sides = links.some(e => e.side) ? 60 : 0,
sum = colW.reduce((a, b) => a + b, 0) + sides + 12,
gap = cols > 1 ? clamp((W - sum) / (cols - 1), 74, 150) : 0,
out = e => (e.mid.length ? e.mid[e.mid.length - 1].y : e.from.y - e.from.h / 2 + e.dy);
for (let c = 0; c < cols; c++) {
const L = all.filter(b => b.col === c);
for (const b of L) {
const src = c ? ahead.filter(e => e.to === b).map(out) : [];
b.want = src.length ? src.reduce((x, y) => x + y, 0) / src.length - headH / 2 + b.h / 2 : 0;
b.first = src.length ? Math.min(...src) : c * 1e6;
}
for (const e of ahead) {
if (e.from.col >= c || e.to.col <= c) continue;
const d = { want: out(e), first: out(e), h: 16, col: c };
e.mid.push(d);
L.push(d);
}
if (c) L.sort((a, b) => a.first - b.first);
settle(L, 34 + fs * 0.4 + (tag ? 12 : 0));
}
const y0 = Math.min(...all.map(b => b.y - b.h / 2)) - (tag ? fs * 1.9 : 6),
y1 = Math.max(...all.map(b => b.y + b.h / 2)) + (all.every(b => b.f.area) ? 8 : 18 + fs * 0.6),
h = y1 - y0 + backs.length * 20,
w = sum + gap * (cols - 1),
X = [],
cy = y0 + h / 2;
colW.reduce((x, v, i) => (X[i] = x) + v + gap, -w / 2 + sides + 6);
for (const b of all) Object.assign(b, { x: X[b.col], y: b.y - cy - b.h / 2 });
for (const e of ahead) for (const d of e.mid) Object.assign(d, { y: d.y - cy, a: X[d.col] - 8, b: X[d.col] + colW[d.col] + 8 });
backs.forEach((e, i) => (e.lane = y1 - cy + 6 + i * 20));
for (const b of all) {
const from = e => (e.back || e.side ? 1e6 : e.mid.length ? e.mid[e.mid.length - 1].y : e.from.y + e.dy),
IN = links.filter(e => e.to === b).sort((p, q) => from(p) - from(q)),
g = Math.min(20, (b.h - 26) / Math.max(1, IN.length - 1));
IN.forEach((e, i) => (e.y = Math.max(b.y + 13, b.y + headH / 2 - (g * (IN.length - 1)) / 2) + i * g));
}
return { fs, ks, rowH, headH, pad, N, E, w, h, exit: X.map((x, i) => x + colW[i]) };
};
part("mem", {
glow: true,
quiet: true,
z: 1,
grow: 1.2,
pace: { seek: 3 },
inline: { w: 700, h: 500 },
make(s) {
const M = model(s),
finds = !Array.isArray(s.find) ? [] : Array.isArray(s.find[0]) ? s.find : [s.find],
T = s.t ? 58 : 0,
[W, H] = [s.w || 1240, (s.h || 640) - T],
lay = fit(36, W, H, fs => seat(M, fs, W, finds.length));
return {
w: Math.ceil(Math.max(lay.w, 200, T && LE.measure(s.t, 34) + 40)), h: Math.ceil(Math.max(lay.h, 90) + T), T, W, H, M, lay, finds,
fs: lay.fs < 30 ? 24 : lay.ks,
keep: ["step"],
props: Object.assign({ step: 0, seek: 0, count: 0 }, Object.fromEntries([...M.info.keys()].map(k => [k + ".on", 1])), s.t ? { t: s.t } : null),
};
},
now(o, t) {
const S = o.g.M.S,
s = clamp(V(o, "step", t), 0, S.length - 1),
k = Math.min(Math.floor(s), Math.max(0, S.length - 2)),
[A, B] = [S[k], S[k + 1] || S[k]];
return { s, k, u: s - k, A, B, st: s - k < 0.5 ? A : B };
},
look(o, t) {
const g = o.g,
{ u, A, B, st } = this.now(o, t),
out = new Map();
for (const [id, b] of g.lay.N) {
const a = A.nodes.get(id),
z = B.nodes.get(id),
any = a || z || { rows: [], up: [] },
[R0, R1] = [(a || any).rows, (z || any).rows],
p = (a && z ? 1 : z ? clamp(u / 0.55) : a ? 1 - clamp((u - 0.1) / 0.5) : 0) * V(o, id + ".on", t);
const rows = [...R0, ...R1.filter(x => !R0.some(y => y.c === x.c))].map(r => {
const [i, j] = [R0, R1].map(R => R.findIndex(x => x.c === r.c)),
[v0, v1] = [i < 0 ? null : R0[i].v, j < 0 ? null : R1[j].v];
return { c: r.c, k: r.k, v0, v1, i: i < 0 ? j : j < 0 ? i : lerp(i, j, io(u)), p: v0 && v1 ? 1 : v1 ? clamp((u - 0.3) / 0.5) : 1 - clamp(u / 0.6) };
});
const n = lerp(R0.length, R1.length, io(u / 0.4)),
up = (m, i) => (m && m.up[i] ? { to: m.up[i] } : null);
for (let i = 0; i < b.ups; i++) rows.push({ c: "up" + i, up: true, k: i ? "" : b.f.un, v0: up(a, i), v1: up(z, i), i: n + i, p: 1 });
const w = b.flat ? Math.max(Math.max(1, n) * b.valW, b.head) + 28 : b.w,
h = b.flat ? b.h : g.lay.headH + Math.max(b.text ? 1 : 0.8, n + b.ups) * g.lay.rowH + 8;
out.set(id, { id, b, p, rows, n, x: b.x, y: b.y + g.T / 2, w, h, dead: lerp(+A.dead.has(id), +B.dead.has(id), u), refs: st.refs.get(id) || 0 });
}
return out;
},
slot(o, { b, x, y, w }, i) {
const { headH, rowH, pad } = o.g.lay;
if (b.flat) return { x: x + pad + (i + 0.5) * b.valW, y: y + headH + 26 + rowH / 2, w: b.valW, h: rowH - 6 };
return { x: b.text ? x + w / 2 : x + w - pad - b.valW / 2, y: y + headH + (i + 0.5) * rowH, w: b.valW, h: rowH - 10 };
},
line(n, s) {
const r = s.x + s.w / 2 + 4;
return n.b.flat || n.b.text ? s : { x: (n.x + 7 + r) / 2, y: s.y, w: r - n.x - 7, h: s.h + 4 };
},
road(o, n, r, to) {
const g = o.g,
L = g.lay,
T = g.T / 2,
e = L.E.get(`${n.id}|${r.c}|${to}`),
s = this.slot(o, n, r.i),
end = [e.to.x - 5, e.y + T],
xr = L.exit[n.b.col];
if (e.side) return even(corners([[n.x + 4, s.y], [n.x - 24, s.y], [n.x - 24, end[1]], end]));
if (e.back) return even(corners([[s.x, s.y], [xr + 20, s.y], [xr + 20, e.lane + T], [end[0] - 24, e.lane + T], [end[0] - 24, end[1]], end]));
let from = [xr + 2, s.y];
const P = [[s.x, s.y]];
for (const m of e.mid) {
P.push(...glide(from, [m.a, m.y + T]));
from = [m.b, m.y + T];
}
return even(P.concat(glide(from, end)));
},
find(o, key) {
const { N } = o.g.lay,
k = bare(key);
for (let i = k.length; i > 0; i = k.lastIndexOf(".", i - 1)) {
const id = k.slice(0, i),
r = k.slice(i + 1),
b = N.get(id) || [...N.values()].find(b => bare(b.f.t) === id);
if (b && (!r || (r === "up" ? b.ups : b.arr ? /^\d+$/.test(r) && +r < b.n : o.g.M.rows(b.id).some(x => x.c === r)))) return [b.id, r === "up" ? "up0" : r];
}
return null;
},
spots: o => [...o.g.lay.N.values()].flatMap(b => [b.id].concat(b.arr ? [] : [...new Set(o.g.M.rows(b.id).filter(r => r.k).map(r => b.id + "." + r.c))])),
lights: (o, p) => (/\.on$/.test(p) ? p.slice(0, -3) : null),
hears(s) {
const M = model(s),
out = [],
full = [],
by = {};
for (const { id, name, t } of M.info.values()) {
for (const w of new Set([name, t])) out.push([w, id]);
for (const r of new Set(M.rows(id).map(r => r.k).filter(Boolean))) {
(by["$" + r] = by["$" + r] || []).push(id + "." + bare(r));
for (const j of ["的", "的 ", "里的", "里的 "]) full.push([name + j + r, id + "." + bare(r)]);
}
}
return out.concat(Object.entries(by).flatMap(([r, L]) => (L.length === 1 ? [[r.slice(1), L[0]]] : [])), full);
},
box(o, key, t) {
const [id, r] = this.find(o, key) || [];
if (!id) return null;
const n = this.look(o, t).get(id);
if (!r) return { x: n.x + n.w / 2, y: n.y + n.h / 2, w: n.w, h: n.h };
const c = n.b.arr && !/^up/.test(r) ? { i: +r } : n.rows.find(x => x.c === r) || { i: n.b.n - 1 };
return this.line(n, this.slot(o, n, c.i));
},
draw(q, o, t, a) {
const g = o.g,
L = g.lay,
{ fs, ks, headH, rowH, pad } = L,
{ k, u } = this.now(o, t),
look = this.look(o, t),
lamps = [...(o.lamps || new Map()).keys()].filter(Boolean).map(k => [this.find(o, k) || [], hot(o, t, k)]),
warm = (id, r) => lamps.reduce((m, [x, h]) => (x[0] === id && (x[1] || "") === r && h.u > m.u ? h : m), cool);
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
const seg = o.tr.step.seg(t),
glow = 1 - 0.55 * step(2, 4, t - seg.b),
was = k > 0 && u < 0.5 ? g.M.S[k - 1].nodes : null,
fresh = (n, r) => {
if (!same(r.v0, r.v1)) return u >= 1 ? glow : clamp(u * 3);
const w = was && (was.get(n.id) || { rows: [], up: [] }),
old = w && (r.up ? w.up[r.c.slice(2)] && { to: w.up[r.c.slice(2)] } : (w.rows.find(x => x.c === r.c) || {}).v);
return w && !same(old, r.v0) ? glow * clamp(1 - u * 3) : 0;
};
const arrows = [];
for (const n of look.values()) {
const p = io(a * 2.2) * n.p,
b = n.b,
gone = n.dead > 0.5;
if (p <= 0) continue;
const lit = warm(n.id, ""),
c = gone ? "mute" : "ink",
all = { x: n.x + n.w / 2, y: n.y + n.h / 2, w: n.w, h: n.h },
sd = LE.hash(n.id) % 90,
tp = clamp(p * 1.6 - 0.6),
hy = n.y + headH / 2 + 2;
q.c.save();
q.c.globalAlpha *= 1 - 0.35 * n.dead;
q.solid(Pen.rect(all.x, all.y, n.w, n.h, 14), { p, seed: sd, w: b.f.area ? 3.5 : 5, shade: b.f.area ? 0 : 7, fill: b.f.area || gone ? q.col("ink", "soft") : "card", c, dash: gone ? [12, 11] : null });
wash(q, { x: all.x, y: hy, w: n.w - 12, h: headH - 8 }, lit);
rim(q, all, lit, 7, 14, sd);
q.text(b.f.t, n.x + pad, hy, { s: fs, al: "left", wt: 800, c, p: tp });
if (b.f.kind) q.text(b.f.kind, n.x + pad + LE.measure(b.f.t, fs) + 14, hy + 1, { s: ks, al: "left", wt: 600, c: "mute", p: tp });
if (!b.flat) q.line([[n.x + 10, n.y + headH], [all.x, n.y + headH], [n.x + n.w - 10, n.y + headH]], { c: "mute", w: 2.5, p: tp, rough: 0.5 });
if (n.n < 0.5 && !b.ups) q.text(b.f.area ? "还没有名字" : "空的", all.x, n.y + headH + rowH * 0.42, { s: 24, wt: 600, c: "mute", p: tp * clamp(1 - n.n * 3) });
n.rows.forEach((r, i) => {
if (r.p <= 0 || !(r.v0 || r.v1)) return;
const s = this.slot(o, n, r.i),
h = warm(n.id, b.arr && !r.up ? String(i) : b.text ? "_" : r.c),
hi = fresh(n, r),
on = hi > h.u ? { u: hi, c: "key" } : h,
rp = tp * r.p,
keep = same(r.v0, r.v1),
v = (u > 0.5 ? r.v1 : r.v0) || r.v1 || r.v0,
small = r.k == null || r.up;
if (b.flat) q.text(String(i), s.x, n.y + headH + 11, { s: 24, wt: 600, c: "mute", p: rp });
else if (!b.text) {
wash(q, this.line(n, s), { u: h.u * rp, c: h.c });
q.text(r.k == null ? String(i) : r.k, n.x + pad, s.y, { s: small ? ks : fs, al: "left", wt: small ? 600 : 700, c: small ? "mute" : c, p: rp });
}
if (!b.text && !r.up) {
const w = { ...s, w: s.w * lerp(0.4, 1, rp) },
sh = Pen.rect(w.x, w.y, w.w, w.h, 7);
q.fill(sh, { c: b.f.area ? "card" : q.col("ink", "soft"), a: rp });
wash(q, w, { u: on.u * rp, c: on.c }, 7);
q.line(sh, { c, w: 3, close: true, p: rp, seed: sd + i, rough: 0.8 });
rim(q, w, { u: clamp(hi * 2 - 1) * rp, c: "key" }, 4.5, 7, sd + i);
}
const vp = keep || !r.v0 || !r.v1 ? rp : rp * clamp(Math.abs(u - 0.5) * 3);
if (v.s != null && b.text) mono(q, v.s, s.x - (mlen(v.s) * fs) / 2, s.y, { s: fs, c: hi > 0.6 ? "key" : c, n: v.s.length * vp });
else if (v.s != null) q.text(v.s, s.x, s.y, { s: fs, c: hi > 0.6 ? "key" : c, p: vp });
if ([r.v0, r.v1].some(v => v && v.to)) arrows.push({ n, r, on: { u: Math.max(h.u, hi * 2 - 1), c: on.c }, c });
});
q.c.restore();
const cnt = V(o, "count", t),
note = (s, c, p) => q.text(s, all.x, n.y + n.h + fs * 0.62, { s: 24, c, p: p * tp });
if (!b.f.area) cnt > 0 ? note(`${n.refs} 处指着它`, n.refs ? "ink" : "bad", cnt) : n.dead > 0 && note("没人指着它了", "mute", n.dead);
}
for (const { n, r, on, c } of arrows) {
const [x, y] = [r.v0, r.v1].map(v => v && v.to && L.E.has(`${n.id}|${r.c}|${v.to}`) && this.road(o, n, r, v.to)),
w = io(u * 1.15);
if (!x && !y) continue;
const P = x && y ? x.map((m, i) => [lerp(m[0], y[i][0], w), lerp(m[1], y[i][1], w)]) : x || y,
there = Math.max(...[r.v0, r.v1].map(v => (v && look.get(v.to) ? look.get(v.to).p : 0))),
p = Math.min(clamp(a * 2.4 - 1.4), n.p * 1.4 - 0.4, there, x && y ? 1 : y ? clamp((u - 0.45) / 0.55) : 1 - clamp(u / 0.5)),
st = { p, w: r.up ? 4 : 5, dash: r.up ? [13, 11] : null, hs: 20, rough: 0.8, seed: LE.hash(n.id + r.c) % 60 };
if (p <= 0) continue;
q.fill(Pen.oval(...P[0], 7.5), { c });
shoot(q, P, { ...st, c, a: 1 - 0.7 * n.dead });
if (on.u > 0) shoot(q, P, { ...st, c: on.c, w: st.w + 2, hs: 23, a: on.u }), q.fill(Pen.oval(...P[0], 9), { c: on.c, a: on.u });
}
if (V(o, "seek", t) > 0) this.hunt(q, o, t, look);
},
ring: loop,
path(o, t) {
const g = o.g,
k = V(o, "seek", t),
i = Math.ceil(k) - 1,
F = g.finds[Math.min(i, g.finds.length - 1)],
r = k > 0 && F && this.find(o, F[0]),
{ st } = this.now(o, t),
stops = [];
if (!r) return null;
for (const id of climb(st, r[0])) {
const j = st.nodes.get(id).rows.findIndex(x => x.c === bare(F[1]));
stops.push({ id, j });
if (j >= 0) break;
}
return stops.length ? { stops, key: String(F[1]), f: clamp(k - i), hit: stops[stops.length - 1].j >= 0 } : null;
},
hunt(q, o, t, look) {
const S = this.path(o, t);
if (!S) return;
const { fs, headH, rowH } = o.g.lay,
x = S.f * (S.stops.length * 1.6 - 0.35),
top = n => [n.x + n.w / 2, n.y - fs * 0.86],
say = (s, p, c, k = 1) => q.tag(s, ...p, { c, s: Math.max(24, fs * 0.86), p: k });
S.stops.forEach((s, i) => {
const n = look.get(s.id),
v = x - i * 1.6,
next = S.stops[i + 1] && look.get(S.stops[i + 1].id),
row = (s.j >= 0 ? s.j : Math.max(0, n.rows.length - 1)) * io(v / 0.85);
if (v <= 0) return;
rim(q, { x: n.x + n.w / 2, y: n.y + headH + (0.5 + row) * rowH, w: n.w - 14, h: rowH - 4 }, { u: clamp(v * 4) * (s.j >= 0 ? 1 : clamp((1.3 - v) * 3)), c: "key" }, 7);
if (next && v > 1.02) {
const u = io((v - 1) / 0.6),
r = n.rows.find(r => r.up && (r.v1 || r.v0 || {}).to === next.id),
[x0, y1, y2] = [n.x - 26, n.y + n.h - 16, next.y + headH * 1.2],
road = r ? this.road(o, n, r, next.id) : even(corners([[n.x, y1], [x0, y1], [x0, y2], [next.b.col < n.b.col ? next.x + next.w + 5 : next.x - 5, y2]])),
way = even([top(n), ...road, top(next)]);
shoot(q, road, { c: "key", w: 6, p: clamp(u * 1.4 - 0.2), dash: [13, 11], hs: 23, rough: 0.8 });
say("✕ 没有", top(n), "bad", clamp((v - 1.02) * 4));
return v < 1.6 && say(`找 ${S.key}`, way[Math.round(u * 48)], "key");
}
const done = v > 0.95;
say(!done ? `找 ${S.key}` : S.hit ? `✓ 找到 ${S.key}` : `✕ 到头了，没有 ${S.key}`, top(n), done && !S.hit ? "bad" : "key");
});
},
tell(o, t) {
const { s, st } = this.now(o, t),
nm = id => (o.g.M.info.get(id) || { name: id }).name,
P = this.path(o, t),
one = n => `${nm(n.id)}{${n.rows.map((r, i) => (r.k == null ? i : r.k) + (r.v.to ? "→" + nm(r.v.to) : "=" + r.v.s)).join("，")}}${n.up.length ? "，找不到就问" + n.up.map(nm).join("、") : ""}${st.dead.has(n.id) ? "（没人指着了）" : ""}`;
return `内存走到第 ${Math.round(s)} 步。${[...st.nodes.values()].map(one).join("；")}${P ? `。找 ${P.key}：依次看 ${P.stops.map(x => nm(x.id)).join("、")}，${P.hit ? "在最后这个里找到" : "都没有"}` : ""}`;
},
check(o, say, film) {
const g = o.g,
{ S, info, bad, lost } = g.M,
F = [...info.values()],
cards = F.filter(f => !f.area).length;
if (!F.length) say("error", '没写内容：写 "areas": { "名字": { "a": "@列表" } } 和 "cards": { "列表": [1, 2] }');
if (o.spec.steps && !Array.isArray(o.spec.steps)) say("error", 'steps 要写成一串：[{ "名字.b": "@列表" }, { "列表.2": 3 }]，一步一个');
bad.forEach(m => say("error", m));
lost.forEach(m => say("warn", m));
reach(o, say, film, "step", S.length - 1, "steps 的步数只有", "写了 steps，可一步都没走");
silent(o, say, film, ["step", "seek", "count"]);
reach(o, say, film, "seek", g.finds.length, "find 的个数只有", "写了 find，可一直没去找");
for (const f of F) {
if (g.lay.N.get(f.id).n > 7) say("warn", `${f.name} 的格子太多：留下要讲的六七格`);
if (!f.area && cards < F.length && !S.some(st => st.refs.get(f.id))) say("warn", `卡片 ${f.name} 从头到尾没人指着：让哪一格写 "@${f.name}"，或者拿掉`);
const r = g.M.rows(f.id).find(r => r.v.s && bare(r.v.s) !== f.id && info.has(bare(r.v.s)));
if (r) say("warn", `${f.name} 里写着“${r.v.s}”两个字，没有箭头。要指着那张卡片，写成 "@${r.v.s}"`);
}
if (cards > 7) say("warn", `有 ${cards} 张卡片，看不过来：最多六七张，不讲的就不画`);
if (g.lay.w > g.W * 1.13 || g.lay.h > g.H * 1.21) say("warn", "东西太多，字会挤小：少画几张卡片，或者让它自己占一张图");
for (const f of g.finds) {
const r = this.find(o, f[0]);
if (!r || f.length !== 2) say("error", `find 写成 ["从哪张卡找起", "找什么"]${r ? "" : `，现在没有叫“${f[0]}”的`}`);
else if (S.every(st => climb(st, r[0]).odd)) say("error", `${f[0]} 往上的几个排不出先后，Python 也会拒绝：检查 up 里的次序`);
}
},
});
const SAID = /^\s*(\S.*?)\s*(->|\.\.>|-x(?=\s)|--)\s*(\S.*?)\s*(?:[:：]\s*(.*))?$/;
part("seq", {
glow: true,
quiet: true,
z: 1,
grow: 1.1,
inline: { w: 700, h: 500 },
make(s) {
const who = list(s.who).map(String),
N = Math.max(2, who.length),
bad = [],
W = s.w || 1240,
H = s.h || 640,
T = s.t ? 58 : 0,
idx = n => who.findIndex(w => bare(w) === bare(n)),
says = list(s.says).flatMap((x, i) => {
const m = String(x).match(SAID),
[a, b] = m ? [idx(m[1]), idx(m[3])] : [];
if (a >= 0 && b >= 0) return { a, b, kind: m[2], t: (m[4] || "").trim(), self: a === b, left: a === b && a === N - 1 };
bad.push(m ? `says 第 ${i + 1} 句里的“${a < 0 ? m[1] : m[3]}”不在 who 里：who 有 ${who.join("、")}` : `says 第 ${i + 1} 句看不懂：写成 "${who[0] || "甲"} -> ${who[1] || "乙"} : 说的话"`);
return [];
}),
walls = Object.entries(s.walls || {}).flatMap(([t, L]) => {
const I = list(L).map(idx).sort((a, b) => a - b),
[a, b] = [I[0], I[I.length - 1]];
if (!(a >= 0)) return bad.push(`walls 的“${t}”里有不在 who 里的名字`), [];
if (b - a !== I.length - 1) bad.push(`“${t}”里的几个没挨着站，框会把外人也圈进去：调一调 who 的次序`);
if (I.length === who.length) bad.push(`“${t}”把谁都圈进去了，看不出里外：外面至少留一个`);
return { t, a, b };
}),
inn = (w, i) => i >= w.a && i <= w.b,
apart = m => Math.max(1, Math.abs(m.a - m.b)),
over = m => walls.some(w => inn(w, m.a) !== inn(w, m.b)),
life = Object.fromEntries(Object.entries(s.life || {}).map(([k, v]) => [idx(k), list(v)]));
if (life[-1]) bad.push("life 里有不在 who 里的名字");
const g = fit(32, W, H, fs => {
const hw = who.map(x => LE.measure(x, fs) + 40),
edge = Math.max(60, ...hw) / 2 + (walls.length ? 26 : 10),
most = Math.max(150, (W - edge * 2) / (N - 1)),
D = clamp(Math.max(200, W > 900 ? Math.min(360, 880 / (N - 1)) : 0, ...hw.map(x => x + 26), ...says.map(m => (LE.measure(m.t, fs) + (over(m) ? edge + 30 : 76)) / apart(m))), 0, most),
top = T + (walls.length ? 44 : 6),
rows = says.map(m => {
const L = wrap(m.t, fs, apart(m) * D - (m.self ? 84 : over(m) ? edge + 24 : 50)),
th = L.length * fs * 1.26;
return { L, th, tw: wide(L, fs), h: m.self ? Math.max(th, 50) + 24 : th + 32 };
}),
sum = rows.reduce((a, r) => a + r.h, 0),
k = clamp((H - top - 118) / (sum || 1), 1, 1.22);
return { fs, hw, edge, D, top, rows, k, w: Math.ceil(D * (N - 1) + edge * 2), h: Math.ceil(top + 118 + sum * k) };
});
let y = -g.h / 2 + g.top + 82;
for (const r of g.rows) {
r.y0 = y;
y += r.h * g.k;
r.y = y - 6;
}
const X = i => -g.w / 2 + g.edge + i * g.D;
for (const w of walls) Object.assign(w, { x0: X(w.a) - g.edge + 8, x1: X(w.b) + g.edge - 8 });
says.forEach((m, i) => {
const [a, b] = [X(m.a), X(m.b)].sort((p, q) => p - q),
alive = k => !life[k] || (i + 1 > (life[k][0] || 0) && i + 1 <= (life[k][1] || Infinity)),
cut = [a, ...walls.flatMap(w => [w.x0, w.x1]).concat(who.map((w, k) => k).filter(alive).map(X)).filter(x => x > a + 1 && x < b - 1).sort((p, q) => p - q), b],
j = cut.slice(1).reduce((k, x, i) => (x - cut[i] > cut[k + 1] - cut[k] + 1 ? i : k), 0);
g.rows[i].x = g.rows[i].tw < cut[j + 1] - cut[j] - 20 ? (cut[j] + cut[j + 1]) / 2 : (a + b) / 2;
});
return Object.assign(g, { who, says, walls, life, bad, idx, X, keep: ["step"], props: Object.assign({ step: 0 }, s.t ? { t: s.t } : null) });
},
spots: o => o.g.who.concat(o.g.says.map((m, i) => String(i + 1))),
hears(s) {
const T = list(s.says).map(x => (String(x).match(SAID) || [])[4]);
return list(s.who).map(w => [w, bare(w)]).concat(T.flatMap((x, i) => (T.indexOf(x) === T.lastIndexOf(x) ? [x] : []).concat(`第${CN(i + 1)}句`).map(w => [w, String(i + 1)])));
},
box(o, key, t) {
const g = o.g,
i = g.idx(key),
j = /^\d+$/.test(key) ? key - 1 : g.says.findIndex(m => m.t && bare(m.t) === bare(key)),
m = g.says[j],
r = g.rows[j];
if (i >= 0) return { x: g.X(i), y: -g.h / 2 + g.top + 34, w: g.hw[i], h: 60 };
if (!m) return null;
const w = 62 + r.tw;
if (m.self) return { x: g.X(m.a) + ((m.left ? -1 : 1) * w) / 2, y: r.y0 + (r.h * g.k) / 2, w, h: r.h };
return { x: (g.X(m.a) + g.X(m.b)) / 2, y: r.y - r.th / 2 - 4, w: Math.abs(m.a - m.b) * g.D - 16, h: r.th + 26 };
},
draw(q, o, t, a) {
const g = o.g,
n = g.says.length,
s = clamp(V(o, "step", t), 0, n),
f = io(a * 1.5),
fp = clamp(a * 2 - 1),
cur = Math.ceil(s) - 1,
top = -g.h / 2 + g.top + 64,
end = g.h / 2 - 6,
mark = [top, ...g.rows.map(r => r.y).slice(0, -1), end],
yAt = v => lerp(mark[Math.floor(v)], mark[Math.min(n, Math.ceil(v))], v % 1);
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
for (const w of g.walls) {
const y0 = top - 104,
R = Pen.rect((w.x0 + w.x1) / 2, (y0 + end + 3) / 2, w.x1 - w.x0, end + 3 - y0, 22);
q.fill(R, { c: q.col("ink", "soft"), a: 0.75 * f });
q.line(R, { c: "mute", w: 4, close: true, p: f, seed: 4 });
q.text(w.t, w.x0 + 18, y0 + 24, { s: 26, al: "left", c: "mute", p: fp });
}
g.who.forEach((name, i) => {
const x = g.X(i),
[b0, b1] = g.life[i] || [],
here = b0 ? clamp(s - b0 + 1) : 1,
gone = b1 ? clamp((s - b1) * 4) : 0,
y0 = b0 ? g.rows[b0 - 1].y : top,
y1 = b1 ? g.rows[b1 - 1].y + 14 : end,
y2 = Math.min(y1, yAt(s)),
m = g.says[cur],
talk = { u: m && (m.a === i || m.b === i) ? clamp((s - cur) * 3) * f : 0, c: "key" },
h = hot(o, t, bare(name)),
b = { x, y: top - 30, w: g.hw[i], h: 58 },
box = Pen.rect(x, b.y, b.w, b.h, 12),
c = gone > 0.5 ? "mute" : "ink";
q.line([[x, y0], [x, (y0 + y1) / 2], [x, y1]], { c: "lead", w: 3, dash: [10, 11], p: f, rough: 0.5 });
if (y2 > y0 + 2) q.line([[x, y0], [x, (y0 + y2) / 2], [x, y2]], { c, w: 4.5, a: f, rough: 0.5 });
if (gone > 0) q.line([[x - 15, y1], [x, y1], [x + 15, y1]], { c, w: 5, p: gone });
if (here < 1) q.line(box, { c: "lead", w: 3, dash: [10, 11], close: true, p: f });
q.solid(box, { p: f * here, seed: i + 2, w: 4.5, c, shade: 5 });
wash(q, b, talk.u > h.u ? talk : h, 12);
rim(q, b, h, 6, 12, i + 2);
q.text(name, x, b.y, { s: g.fs, wt: 800, c: here < 0.5 ? "lead" : c, p: clamp(a * 2 - 0.6) });
});
g.says.forEach((m, i) => this.line(q, o, t, i, s, f, fp));
},
line(q, o, t, i, s, f, fp) {
const g = o.g,
m = g.says[i],
r = g.rows[i],
v = clamp(s - i),
d = m.self ? (m.left ? -1 : 1) : Math.sign(m.b - m.a),
xa = g.X(m.a) + d * 5,
lost = m.kind === "-x",
xb = lerp(xa, g.X(m.b) - d * 6, lost ? 0.6 : 1),
mid = r.y0 + (r.h * g.k) / 2,
P = Array.from({ length: 25 }, (_, i) => (m.self ? [xa + d * 46 * Math.sin((i / 24) * Math.PI), mid - 20 * Math.cos((i / 24) * Math.PI)] : [lerp(xa, xb, i / 24), r.y])),
x = m.self ? xa + d * 62 : r.x,
y = m.self ? mid : r.y - 11 - r.th / 2,
text = (c, p) => q.text(r.L.join("\n"), x, y, { s: g.fs, c, p, al: m.self ? (d < 0 ? "right" : "left") : "center", lh: 1.26, halo: 7 }),
h = hot(o, t, String(i + 1)),
now = v > 0 ? clamp(s - i <= 1 ? 1 : 1 - (s - i - 1) * 3) : 0,
st = { dash: m.kind === "..>" ? [14, 12] : null, head: !lost && (m.kind !== "--" || m.self), rough: 0.5, seed: i + 1 },
key = Math.max(now, h.u);
wash(q, { x: m.self ? x + (d * r.tw) / 2 : x, y, w: r.tw + 20, h: r.th + 6 }, h);
if (v < 1) {
q.arrow(P, { ...st, c: "lead", w: 3, dash: [9, 10], p: f, hs: 16 });
text("lead", fp);
}
if (v > 0) {
shoot(q, P, { ...st, w: 5, p: io(v), hs: 21, a: f });
if (key > 0) shoot(q, P, { ...st, c: "key", w: 7, p: io(v), hs: 25, a: key * f });
text(key > 0.5 ? "key" : lost && v >= 1 ? "bad" : "ink", clamp(v * 1.6) * fp);
}
if (lost) for (const z of [-1, 1]) q.line([[xb - 13, r.y - 13 * z], [xb + 13, r.y + 13 * z]], v > 0.8 ? { c: "bad", w: 7, p: clamp(v * 5 - 4) } : { c: "lead", w: 3, p: f });
for (const xw of m.self ? [] : g.walls.flatMap(w => [w.x0, w.x1])) {
const u = (xw - xa) / (xb - xa);
if (u > 0 && u < 1) q.solid(Pen.oval(xw, r.y, 11), { c: v > u ? "flow" : "lead", w: v > u ? 6 : 3, p: f, shade: 0 });
}
},
tell(o, t) {
const { says, who } = o.g,
n = Math.ceil(V(o, "step", t)),
m = says[n - 1];
return m ? `说到第 ${n} 句，一共 ${says.length} 句。${who[m.a]}${m.self ? "自己" : "对" + who[m.b]}：${m.t}${m.kind === "-x" ? "（半路丢了）" : ""}` : "还没开口";
},
check(o, say, film) {
const { who, says, bad } = o.g;
if (who.length < 2) say("error", '至少要两个：写成 "who": ["浏览器", "服务器"]');
if (!says.length) say("error", '一句话都没有：写成 "says": ["浏览器 -> 服务器 : 我要网页"]');
bad.forEach(m => say("error", m));
silent(o, say, film, ["step"]);
reach(o, say, film, "step", says.length, "说的话一共只有", "一句都没说出来，画面上全是铅笔印");
if (says.length > 9) say("warn", `有 ${says.length} 句，看不过来：一来一回合成一句，或者分成两张`);
if (who.length > 6) say("warn", `上面站了 ${who.length} 个，太挤：最多五六个`);
},
});
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step, Pen, part, kit } = LE,
num = kit.num,
V = (o, n, t) => o.tr[n].at(t),
sm = u => ease.io(clamp(u)),
sum = L => L.reduce((a, b) => a + b, 0),
tone = (h, off = "ink") => (h.u > 0.4 ? h.c : off),
wide = (s, f) => LE.measure(s, f),
fit = (s, f, max, min = 24) => Math.max(min, Math.min(f, (f * max) / (wide(s, f) || 1)));
const named = (names, say, what, bad = /[\s.+、,，]/) => {
names.forEach((n, i) => {
if (bad.test(n)) say("error", `${what}“${n}”的名字里别带空格、点、加号和顿号，不然动作里点不到它`);
if (names.indexOf(n) < i) say("error", `有两个${what}都叫“${n}”，换个名字才分得开`);
});
};
const turns = (o, n) => (o.tr[n] ? o.tr[n].k.map(k => k.to) : []),
used = (o, n) => o.tr[n] && o.tr[n].k.length > 1,
driven = (o, film, n) => film.order.some(q => (q.drives || []).some(d => d.o === o && d.prop === n)),
share = (o, say, L) => {
for (const n of L) if (turns(o, n).some(v => v < 0 || v > 1)) say("error", `${n} 要写 0 到 1 之间的数，六成就写 0.6`);
};
const most = (o, film, n) => {
const L = o.tr[n].k.flatMap(k => [k.from, k.to]);
for (const q of film.order)
for (const d of q.drives || [])
if (d.o === o && d.prop === n) for (let i = 0; i <= 10; i++) L.push(d.f(q.g.pills ? (i / 10) * (q.g.pills.length - 1) : lerp(q.g.a, q.g.b, i / 10)));
return Math.max(...L.filter(isFinite), 0);
};
const SIDES = ["top", "right", "bottom", "left"],
four = v => {
const a = [].concat(v).map(x => +x || 0);
return [a[0], a[1] ?? a[0], a[2] ?? a[0], a[3] ?? a[1] ?? a[0]];
},
shells = x =>
(Array.isArray(x) ? x : Object.entries(x || {}).map(([t, v]) => Object.assign({ t }, v && typeof v === "object" && !Array.isArray(v) ? v : { n: v })))
.map(l => (l && typeof l === "object" && !Array.isArray(l) ? l : { t: l }))
.map(l => ({ t: String(l.t || "没名字"), has: [].concat(l.has || []).map(String), n: l.n })),
keyOf = h => h.split(/[=:：＝]/)[0].trim();
part("nest", {
glow: true,
z: 1,
grow: 1.3,
pace: { open: 1.4, seek: 3.2 },
inline: { w: 700, h: 500 },
make(s) {
const L = shells(s.layers),
core = shells([s.core || "最里面"])[0],
ns = L.concat(core).map(l => l.n),
kind = ns.some(Array.isArray) ? "cube" : ns.some(n => n != null) ? "sum" : "wrap",
N = L.length,
hunt = kind === "wrap" && !!s.find,
top = (s.t ? 58 : 8) + (hunt ? 34 : 0),
props = { open: 0, seek: 0, find: s.find || "" };
if (kind === "cube" && !Array.isArray(core.n)) core.n = [200, 100];
for (const l of L) {
props[l.t + ".on"] = 1;
l.each = kind === "cube" && Array.isArray(l.n);
if (l.each) four(l.n).forEach((v, i) => (props[l.t + "." + SIDES[i]] = v));
else if (kind !== "wrap") props[l.t + ".n"] = +l.n || 0;
}
if (kind === "sum") props[core.t + ".n"] = +core.n || 0;
if (kind === "cube") [props[core.t + ".w"], props[core.t + ".h"]] = [+core.n[0] || 0, +core.n[1] || 0];
const h = kind === "wrap" ? clamp(top + 96 * N + 170, 420, 690) : kind === "sum" ? clamp(top + 76 * (N + 1) + 130, 420, 690) : 620;
return { w: s.w || (kind === "sum" ? 1100 : 1200), h: s.h || h, fs: 24, L, core, kind, top, hunt, unit: s.unit || "", props };
},
thick(o, l, t) {
const on = V(o, l.t + ".on", t);
return l.each ? SIDES.map(k => V(o, l.t + "." + k, t) * on) : Array(4).fill(V(o, l.t + ".n", t) * on);
},
prepare(o, film) {
const g = o.g,
m = n => most(o, film, n);
if (o.far || g.kind === "wrap") return o.far;
if (g.kind === "sum") return (o.far = { x: sum(g.L.concat(g.core).map(l => m(l.t + ".n"))) || 1 });
const side = (l, k) => m(l.t + (l.each ? "." + k : ".n"));
return (o.far = {
x: m(g.core.t + ".w") + sum(g.L.map(l => side(l, "left") + side(l, "right"))) || 1,
y: m(g.core.t + ".h") + sum(g.L.map(l => side(l, "top") + side(l, "bottom"))) || 1,
});
},
lay(o, t) {
const g = o.g,
{ L, core } = g,
N = L.length,
open = V(o, "open", t),
c = L.map((l, i) => clamp(open - i)),
on = L.map(l => V(o, l.t + ".on", t)),
y0 = -g.h / 2 + g.top;
if (g.kind === "wrap") {
const H = g.h / 2 - 8 - y0,
low = L.map((l, i) => on[i] * lerp(24, 10, c[i])),
want = L.map(l => (l.has.length ? 1.05 : 0.8)),
free = H - sum(low) - sum(L.map((l, i) => on[i] * c[i] * 42)),
u = free / (sum(L.map((l, i) => on[i] * (1 - c[i]) * want[i])) + (core.has.length ? 2 : 1.4)),
head = L.map((l, i) => on[i] * (c[i] * 42 + (1 - c[i]) * Math.min(116, u * want[i])));
let b = { y: y0, w: g.w - 12, h: H };
const B = L.map((l, i) => {
const me = { l, x: 0, y: b.y + b.h / 2, w: b.w, h: b.h, top: b.y, head: head[i], c: c[i], on: on[i], fs: lerp(clamp(head[i] * 0.4, 26, 38), 24, c[i]) };
b = { y: b.y + head[i], w: b.w - 2 * on[i] * lerp(26, 11, c[i]), h: b.h - head[i] - low[i] };
return me;
});
return B.concat({ l: core, x: 0, y: b.y + b.h / 2, w: b.w, h: b.h, top: b.y, head: b.h, c: 0, on: 1, core: true, fs: clamp(b.h * 0.3, 30, 56) });
}
const far = o.far || { x: 1e9, y: 1e9 };
if (g.kind === "sum") {
const yb = g.h / 2 - 112,
x0 = -g.w / 2 + 16,
hh = (yb - y0) / (N + 1),
B = [];
let cum = V(o, core.t + ".n", t),
y = yb - hh;
const add = (l, i, n) => {
const x1 = x0 + (Math.max(0, cum) / far.x) * (g.w - 60);
B.unshift({ l, x: (x0 + x1) / 2, y: (y + yb) / 2, w: x1 - x0, h: yb - y, top: y, x0, x1, yb, n, cum, c: c[i] || 0, on: i < N ? on[i] : 1, core: i === N });
};
add(core, N, cum);
for (let i = N - 1; i >= 0; i--) {
const n = V(o, L[i].t + ".n", t) * on[i];
cum += n;
y -= hh * on[i];
add(L[i], i, n);
}
return B;
}
const T = L.map(l => this.thick(o, l, t)),
left = Math.max(...L.map(l => Math.max(wide(l.t, 30), l.each ? wide("上00 右00", 24) : 0))) + 74,
k = Math.min((g.w - left - 150) / far.x, (g.h - g.top - 100) / far.y),
cw = V(o, core.t + ".w", t),
ch = V(o, core.t + ".h", t);
let b = { x: (left - 130) / 2, y: (g.top - 84) / 2, w: cw * k, h: ch * k, vw: cw, vh: ch };
const B = [Object.assign({ l: core, c: 0, on: 1, core: true }, b)];
for (let i = N - 1; i >= 0; i--) {
const [a, r, d, e] = T[i];
b = { x: b.x + ((r - e) * k) / 2, y: b.y + ((d - a) * k) / 2, w: b.w + (r + e) * k, h: b.h + (a + d) * k, vw: b.vw + r + e, vh: b.vh + a + d };
B.unshift(Object.assign({ l: L[i], c: c[i], on: on[i], th: T[i] }, b));
}
return B;
},
chips(o, m) {
const { l, core } = m,
room = m.w - 40 - (o.g.hunt ? 150 : 0),
small = f => Math.max(24, f * 0.86),
need = f => (core ? 0 : wide(l.t, f) + 22) + sum(l.has.map(h => wide(h, small(f)) + 36));
let f = core ? Math.min(m.fs, 36) : m.fs;
while (f > 24 && need(f) > room) f--;
const s = small(f),
y = core ? m.top + m.h * 0.7 : m.top + m.head / 2 + 2;
let x = core ? -(need(f) - 10) / 2 : -m.w / 2 + 20 + wide(l.t, f) + 22;
return {
f,
s,
over: need(f) > room + 2,
list: l.has.map(h => {
const w = wide(h, s) + 26,
q = { t: h, x: x + w / 2, y, w, h: s * 1.56 };
x += w + 10;
return q;
}),
};
},
walk(o, t, B) {
const want = V(o, "find", t),
S = B.slice().reverse().filter(m => m.on > 0.5 && (!m.core || m.l.has.length)),
core = B[B.length - 1],
hit = m => m.l.has.findIndex(h => keyOf(h) === want || h === want),
at = S.findIndex(m => hit(m) >= 0),
x = core.w / 2 - 74,
P = [[x, core.y]].concat(S.filter(m => !m.core).map(m => [x, m.top + m.head / 2 + 2])),
off = S[0] && S[0].core ? 0 : 1,
end = at < 0 ? P.length : at + off;
if (at < 0) P.push([x, B[0].top - 24]);
const s = V(o, "seek", t) * Math.max(end, 0.001),
k = Math.min(Math.floor(s), Math.max(0, end - 1)),
u = end ? sm((s - k) / 0.62) : 1,
p = end ? [x, lerp(P[k][1], P[k + 1][1], u)] : P[0],
done = V(o, "seek", t) > 0.995 || (end && k === end - 1 && u >= 1);
return { want, S, at, off, P, p, k: k + (u >= 1 ? 1 : 0), done, hit, none: S.filter((m, i) => i !== at && (at < 0 || i < at) && s > i + off - 0.2) };
},
hears: s => {
const L = shells(s.layers).concat(shells([s.core || ""]));
const all = L.flatMap(l => [[l.t, l.t]].concat(l.has.map(h => [h, l.t + "." + h])));
return L.some(l => l.n != null) ? all.concat(["合计", "一共", "加起来", "总宽", "总高"].map(w => [w, "合计"])) : all;
},
spots: o => o.g.L.concat(o.g.core).map(l => l.t),
box(o, key, t) {
const B = this.lay(o, t),
m = B.find(m => m.l.t === key);
if (m) return { x: m.x, y: m.y, w: m.w, h: m.h };
if (key === "合计" && o.g.kind !== "wrap") return { x: 0, y: o.g.h / 2 - 40, w: o.g.w * 0.6, h: 70 };
for (const m of B)
if (o.g.kind === "wrap" && key.startsWith(m.l.t + ".")) {
const q = this.chips(o, m).list.find(q => q.t === key.slice(m.l.t.length + 1));
if (q) return q;
}
return null;
},
lights: (o, p) => (p === "open" && o.g.kind !== "wrap" ? "合计" : /^(open|seek|find)$/.test(p) ? null : undefined),
split(o, prop, v) {
const l = o.g.L.concat(o.g.core).find(l => l.t === prop || l.t + ".n" === prop),
a = String(v).trim().split(/[\s,，]+/).map(Number);
if (!l || o.g.kind === "wrap" || !a.every(isFinite)) return null;
if (l.each) return four(a).map((x, i) => [l.t + "." + SIDES[i], x]);
if (l === o.g.core && o.g.kind === "cube") return [[l.t + ".w", a[0]], [l.t + ".h", a[1] ?? a[0]]];
return a.length === 1 ? [[l.t + ".n", a[0]]] : null;
},
draw(q, o, t, a) {
kit.title(q, o, 0, -o.g.h / 2 + 24, t, a);
this[o.g.kind](q, o, t, a, this.lay(o, t));
},
wrap(q, o, t, a, B) {
const n = B.length,
W = o.g.hunt ? this.walk(o, t, B) : null,
seek = W ? V(o, "seek", t) : 0;
B.forEach((m, i) => {
const p = sm(a * 1.7 - (i / n) * 0.8),
h = LE.hot(o, t, m.l.t),
pts = Pen.rect(m.x, m.y, m.w, m.h, 20 - Math.min(10, i * 2)),
f = clamp(a * 2.4 - 0.9 - (i / n) * 0.6),
txt = m.core ? 1 : step(0.55, 1, m.on);
if (p <= 0 || m.on <= 0.01) return;
q.solid(pts, { fill: "card", p, w: lerp(5, 2.4, m.c), shade: m.c > 0.5 || i ? 0 : 6, seed: i + 3, a: m.on * lerp(1, 0.55, m.c) });
if (!m.core && p > 0.5) q.fill(pts, { c: q.col("ink", "soft"), a: m.on * (1 - m.c) * 0.75 * (1 - i / n) * f });
if (h.u > 0) {
q.fill(pts, { c: q.col(h.c, "soft"), a: h.u * 0.85 * m.on });
q.line(pts, { c: h.c, w: 6, close: true, seed: i + 3, a: h.u * m.on });
}
const C = this.chips(o, m);
if (m.core) q.text(m.l.t, 0, m.l.has.length ? m.top + m.h * 0.3 : m.y, { s: fit(m.l.t, m.fs, m.w - 40), wt: 800, c: tone(h), p: f });
else q.text(m.l.t, -m.w / 2 + 20, m.top + m.head / 2 + 2, { s: C.f, al: "left", wt: 800, c: h.u > 0.5 ? h.c : m.c > 0.6 ? "mute" : "ink", p: f, a: txt });
C.list.forEach((k, j) => {
const r = Pen.rect(k.x, k.y, k.w, k.h, 10),
e = LE.hot(o, t, m.l.t + "." + k.t),
si = W ? W.S.indexOf(m) : -1,
mine = W && W.want && W.hit(m) === j,
got = mine && si === W.at && W.done,
late = mine && W.at >= 0 && si > W.at && W.done;
const col = got ? "ok" : tone(e, null);
q.fill(r, { c: col ? q.col(col, "soft") : "card", a: f * txt * (1 - m.c * (col ? 0 : 1)) });
q.line(r, { c: col || "mute", w: col ? 4.5 : 2.6, close: true, p: f, seed: j + 7, a: txt * (1 - m.c * (col ? 0 : 1)) });
q.text(k.t, k.x, k.y, { s: C.s, wt: 600, c: col || (late || m.c > 0.6 ? "mute" : "ink"), p: f, a: txt });
if (late) q.line([[k.x - k.w / 2 + 6, k.y], [k.x, k.y - 1], [k.x + k.w / 2 - 6, k.y]], { c: "mute", w: 3.5, seed: j });
if (got) k.got = W.got = k;
});
});
if (!W || !W.want || seek <= 0.001) return;
const col = W.done ? (W.at < 0 ? "bad" : "ok") : "key";
for (const m of W.none) if (!m.core) q.text("没有", W.P[0][0] - 14, m.top + m.head / 2 + 2, { s: 24, al: "right", wt: 600, c: "mute" });
q.line([W.P[0], [W.P[0][0], (W.P[0][1] + W.p[1]) / 2], W.p], { c: col, w: 4, dash: [3, 11], rough: 0.4, a: 0.8 });
if (W.got) {
const k = W.got,
from = [W.p[0] - 60, W.p[1]],
to = [k.x + k.w / 2 + 10, k.y];
if (from[0] - to[0] > 26) q.arrow(Pen.curve(from, to, Math.min(0.1, 26 / (from[0] - to[0]))), { c: "ok", w: 4, hs: 16 });
}
q.tag(W.done ? (W.at < 0 ? `没有 ${W.want}` : `找到 ${W.want}`) : `找 ${W.want}`, W.p[0], W.p[1], { c: col, s: 26, p: clamp(seek * 12), pad: 14 });
},
sum(q, o, t, a, B) {
const g = o.g,
n = B.length,
open = V(o, "open", t),
{ x0, yb } = B[n - 1];
B.forEach((m, i) => {
const p = sm(a * 1.8 - ((n - 1 - i) / n) * 0.8),
h = LE.hot(o, t, m.l.t),
inn = B[i + 1],
f = clamp(p * 2 - 1),
al = m.core ? 1 : step(0.3, 0.9, m.on);
if (p <= 0) return;
const shape = m.core ? [[x0, m.top], [m.x1, m.top], [m.x1, yb], [x0, yb]] : [[x0, m.top], [m.x1, m.top], [m.x1, yb], [inn.x1, yb], [inn.x1, inn.top], [x0, inn.top]];
q.fill(shape, { c: m.core ? "card" : q.col("ink", "soft"), a: f * m.on * (1 - m.c) * (m.core ? 1 : i % 2 ? 0.95 : 0.5) });
if (h.u > 0) q.fill(shape, { c: q.col(h.c, "soft"), a: h.u * f * m.on });
q.line([[x0, m.top], [(x0 + m.x1) / 2, m.top], [m.x1 - 12, m.top], [m.x1 - 5, m.top], [m.x1, m.top + 5], [m.x1, m.top + 12], [m.x1, (m.top + yb) / 2], [m.x1, yb]], {
c: m.c > 0.5 ? "mute" : "ink", w: lerp(4.5, 2.6, m.c), dash: m.c > 0.5 ? [9, 9] : null, p, seed: i + 2, rough: 0.8, a: al,
});
const s = `${m.l.t}  ${m.core ? "" : "+"}${num(m.n)}`,
fs = 30,
w = wide(s, fs),
room = m.x1 - x0 - 26,
y = m.top + ((m.core ? yb : inn.top) - m.top) / 2 + 1,
c2 = h.u > 0.5 ? h.c : m.c > 0.5 ? "mute" : "ink";
q.text(s, w < room ? m.x1 - 16 : x0 + 14, y, { s: fs, al: w < room ? "right" : "left", c: c2, wt: 750, p: f, a: al, halo: w < room ? 0 : 7 });
});
const p = sm(a * 1.5),
f = clamp(a * 3 - 2);
q.line([[x0, B[0].top], [x0, (B[0].top + yb) / 2], [x0, yb]], { p, w: 5, rough: 0.6 });
q.line([[x0, yb], [0, yb], [g.w / 2 - 20, yb]], { p, w: 5, rough: 0.6 });
const k = clamp(Math.floor(open), 0, n - 1),
[b0, b1] = [B[k], B[Math.min(n - 1, k + 1)]],
x = lerp(b0.x1, b1.x1, open - k),
word = `${open > 0.02 ? "剥到这儿" : "一共"} ${num(lerp(b0.cum, b1.cum, open - k))}${g.unit ? " " + g.unit : ""}`,
tw = wide(word, 30) / 2 + 22,
hot = LE.hot(o, t, "合计");
let last = [-1e9, -1e9];
for (const m of B.slice().reverse()) {
if (!m.core && m.on < 0.5) continue;
const w = wide(num(m.cum), 24) / 2 + 6,
r = m.x1 - w > last[0] ? 0 : 1;
last[r] = m.x1 + w;
q.line([[m.x1, yb], [m.x1, yb + 9 + r * 24]], { w: 3, a: f, rough: 0, c: r ? "mute" : "ink" });
q.text(num(m.cum), m.x1, yb + 25 + r * 24, { s: 24, wt: 600, c: "mute", a: f * step(12, 34, Math.abs(x - m.x1)) });
}
const c = tone(hot);
q.line([[x, yb - 14], [x, yb + 66]], { c, w: 5, p: f, rough: 0 });
q.tag(word, clamp(x, x0 + tw, g.w / 2 - tw), yb + 82, { c, s: 30, p: f });
},
cube(q, o, t, a, B) {
const g = o.g,
n = B.length,
open = V(o, "open", t),
u = g.unit ? " " + g.unit : "",
top = -g.h / 2 + g.top + 10,
gap = Math.min(104, (g.h - g.top - 90) / (n - 1 || 1));
B.forEach((m, i) => {
const p = sm(a * 1.8 - ((n - 1 - i) / n) * 0.8),
h = LE.hot(o, t, m.l.t),
pts = Pen.rect(m.x, m.y, m.w, m.h, 5),
f = clamp(p * 2 - 1),
c = h.u > 0.5 ? h.c : m.c > 0.5 ? "mute" : "ink";
if (p <= 0) return;
q.fill(pts, { c: "card", a: f * (1 - m.c) });
if (!m.core) q.fill(pts, { c: q.col("ink", "soft"), a: f * (1 - m.c) * (i % 2 ? 0.95 : 0.45) });
if (h.u > 0) q.fill(pts, { c: q.col(h.c, "soft"), a: h.u * f });
q.line(pts, { c, w: lerp(4.5, 2.6, m.c), close: true, dash: m.c > 0.5 ? [9, 9] : null, p, seed: i + 2, rough: 0.7, a: m.on });
const y = top + gap * (i + 0.5),
x = -g.w / 2 + 14,
T = (m.th || []).map((v, j) => (o.tr[m.l.t + "." + (m.l.each ? SIDES[j] : "n")].mix(t).u < 1 ? Math.round(v) : num(v)));
if (m.core) {
q.text(m.l.t, m.x, m.y - 18, { s: fit(m.l.t, 34, m.w - 20), wt: 800, c, p: f });
return q.text(`${num(m.vw)} × ${num(m.vh)}`, m.x, m.y + 22, { s: 26, wt: 600, c: tone(h, "mute"), p: f });
}
const v = T.every(k => k === T[0]) ? `四面各 ${T[0]}` : `上${T[0]} 右${T[1]}\n下${T[2]} 左${T[3]}`,
e = x + Math.max(wide(m.l.t, 30), ...v.split("\n").map(x => wide(x, 24))) + 14,
to = [m.x - m.w / 2 + Math.max(2, (B[i + 1].x - B[i + 1].w / 2 - m.x + m.w / 2) / 2), clamp(y, m.y - m.h / 2 + 12, m.y + m.h / 2 - 12)];
q.text(m.l.t, x, y - 16, { s: 30, al: "left", wt: 800, c, p: f, a: m.on });
q.text(v, x, y + (v.includes("\n") ? 33 : 18), { s: 24, al: "left", wt: 600, c: tone(h, "mute"), p: f, a: m.on });
q.line([[e, y], [lerp(e, to[0], 0.5), lerp(y, to[1], 0.5)], to], { c: tone(h, "mute"), w: 2.6, p: f, rough: 0.4, a: m.on });
q.fill(Pen.oval(to[0], to[1], 5.5), { c: tone(h, "mute"), a: f * m.on });
});
const k = clamp(Math.floor(open), 0, n - 1),
[b, d] = [B[k], B[Math.min(n - 1, k + 1)]],
L = f => lerp(f(b), f(d), open - k),
[x0, x1, y0, y1] = [L(m => m.x - m.w / 2), L(m => m.x + m.w / 2), L(m => m.y - m.h / 2), L(m => m.y + m.h / 2)],
yb = B[0].y + B[0].h / 2 + 28,
xr = B[0].x + B[0].w / 2 + 28,
f = clamp(a * 3 - 2),
hot = LE.hot(o, t, "合计"),
c = tone(hot),
bar = p => q.line(p, { c, w: 4, p: f, rough: 0 }),
parts = B.slice(Math.round(open), n - 1).reverse().filter(m => m.on > 0.5).map(m => num(m.th[1] + m.th[3]));
bar([[x0, yb], [x1, yb]]);
bar([[xr, y0], [xr, y1]]);
for (const x of [x0, x1]) bar([[x, yb - 9], [x, yb + 9]]);
for (const y of [y0, y1]) bar([[xr - 9, y], [xr + 9, y]]);
const say = `总宽 ${num(L(m => m.vw))}${u}`,
why = parts.length ? ` = ${num(B[n - 1].vw)} + ${parts.join(" + ")}` : "",
w = wide(say, 30) + wide(why, 26),
mx = clamp((x0 + x1) / 2, w / 2 - g.w / 2, g.w / 2 - w / 2);
q.text(say, mx - w / 2, yb + 36, { s: 30, al: "left", wt: 800, c, p: f });
q.text(why, mx - w / 2 + wide(say, 30), yb + 36, { s: 26, al: "left", wt: 600, c: "mute", p: f });
q.text("总高", xr + 18, (y0 + y1) / 2 - 18, { s: 28, al: "left", wt: 800, c, p: f });
q.text(num(L(m => m.vh)) + u, xr + 18, (y0 + y1) / 2 + 18, { s: 28, al: "left", wt: 800, c, p: f });
},
check(o, say, film) {
const { L, core, kind } = o.g,
all = L.concat(core);
if (!L.length) return say("error", '没写有哪几层：写成 "layers": ["整台电脑", "虚拟环境"], "core": "你的代码"，从外到里');
named(all.map(l => l.t), say, "层");
if (L.length > 6) say("warn", `套了 ${L.length} 层，里面挤得看不清：留最要紧的五六层`);
if (kind !== "wrap") {
for (const l of all) {
if (l.n == null) say("error", `“${l.t}”没写 n：一层写了厚度，每一层都要写，芯也要写`);
else if (![].concat(l.n).every(x => typeof x === "number" && x >= 0)) say("error", `“${l.t}”的 n 要写不小于 0 的数，像 "n": 12`);
if (l.has.length) say("warn", `“${l.t}”写了 n，就不画 has 里的条目了：两样分成两张图`);
}
if (kind === "cube" && shells([o.spec.core || ""])[0].n?.length !== 2) say("error", '四面各写厚度的，芯要写宽和高："core": { "t": "内容", "n": [200, 100] }');
} else for (const m of this.lay(o, film.total)) if (this.chips(o, m).over) say("warn", `“${m.l.t}”这层的条目排不下：写短些，或者少写几个`);
if (o.g.hunt && !used(o, "seek") && !driven(o, film, "seek")) say("warn", '写了 find，却没让它去找：在“往外找”那个词上写 "图.seek 1"');
if (!o.g.hunt && used(o, "seek")) say("error", '要找什么没写：加上 "find": "x"，各层的 has 里写 "x = 3"');
if (Math.max(...turns(o, "open")) > L.length) say("warn", `open 最多到 ${L.length}，一共就 ${L.length} 层`);
},
reads(o, t) {
const B = this.lay(o, t);
return !B.length ? {} : o.g.kind === "sum" ? Object.fromEntries([["一共", B[0].cum], ...B.map(m => [m.l.t + ".累计", m.cum])]) : o.g.kind === "cube" ? { 总宽: B[0].vw, 总高: B[0].vh } : {};
},
tell(o, t) {
const g = o.g,
B = this.lay(o, t).filter(m => m.on > 0.5),
k = Math.round(V(o, "open", t)),
way = B.map(m => m.l.t).join(" ⊃ ");
if (g.kind === "sum") return `从里往外累加：${B.slice().reverse().map(m => `${m.l.t} ${num(m.n)}，到这层 ${num(m.cum)}`).join("；")}${g.unit}`;
if (g.kind === "cube") return `从外到里：${way}；总宽 ${num(B[0].vw)}，总高 ${num(B[0].vh)}${g.unit}`;
const W = V(o, "find", t) && this.walk(o, t, B);
return `从外到里：${way}${k ? `；外面 ${k} 层已经剥开` : ""}${W && V(o, "seek", t) > 0 ? `；从里往外找 ${W.want}，${W.done ? (W.at < 0 ? "一直到最外面都没有" : `在“${W.S[W.at].l.t}”找到`) : "还在找"}` : ""}`;
},
});
const CAP = [8, 6, 4, 5, 4];
const seen = (n, cap, i) => {
if (n <= cap) return [...Array(n).keys()];
const L = new Set([0, 1, n - 1, i].filter(x => x >= 0));
for (let k = 2; L.size < cap - 1; k++) L.add(k);
return [...L].sort((a, b) => a - b).flatMap((x, k, A) => (k && x - A[k - 1] > 1 ? [-1, x] : [x]));
};
const deep = d => (Array.isArray(d) ? [d.length, ...deep(d[0])] : []);
part("tensor", {
glow: true,
z: 1,
grow: 1.2,
pace: { dims: 1.8, pick: 1.4 },
inline: { w: 700, h: 520 },
make(s) {
const own = Array.isArray(s.data) && Array.isArray(s.data[0]) ? deep(s.data) : null,
S = (Array.isArray(s.shape) && s.shape.length ? s.shape : own || [Array.isArray(s.data) ? s.data.length : 3]).slice(0, 5).map(x => Math.max(1, Math.round(+x) || 1)),
n = S.length,
at = (s.index || (Array.isArray(s.at) && s.at.length === n && n > 2 ? s.at : [])).map(x => +x || 0),
names = S.map((x, i) => String((s.names || [])[i] || ["第几个", "第几行", "第几张", "第几摞", "第几排"][n - 1 - i])),
flat = Array.isArray(s.data) ? s.data.flat(9) : null,
N = S.reduce((a, b) => a * b, 1);
const ax = S.map((_, i) => ({ n: S[n - 1 - i], t: names[n - 1 - i], i: at[n - 1 - i] ?? -1, see: seen(S[n - 1 - i], CAP[i], at[n - 1 - i] ?? -1) }));
const long = (flat || [N - 1]).reduce((m, v) => ((v = typeof v === "number" ? num(v) : String(v)).length > m.length ? v : m), "0");
return { w: s.w || (n > 3 ? 1280 : 1100), h: s.h || 640, fs: 24, S, n, N, at, ax, names, flat, long, name: s.var || "x", props: { dims: n, pick: 0 } };
},
val(g, ...I) {
let k = 0;
for (let i = g.n - 1; i >= 0; i--) k = k * g.ax[i].n + (I[i] || 0);
const v = g.flat ? g.flat[k] : k;
return typeof v === "number" ? num(v) : v == null ? "?" : String(v);
},
size(g, L) {
const z = fit(g.long, clamp(L.ch * 0.46, 24, 40), L.cw - 10, 1);
return z < 19 ? 0 : z;
},
sel(o, t) {
const p = V(o, "pick", t);
return o.g.ax.map((x, i) => (x.i < 0 ? 0 : sm(p - (o.g.n - 1 - i))));
},
lay(o, t) {
const g = o.g,
d = clamp(V(o, "dims", t), 0, g.n),
e = [0, 1, 2, 3, 4].map(i => sm(i === 3 ? (d - 3.4) / 0.6 : d - i)),
go = g.n > 3 ? sm((d - 3) / 0.6) : 0,
n = i => (g.ax[i] ? 1 + (g.ax[i].see.length - 1) * e[i] : 1),
y0 = -g.h / 2 + (o.spec.t ? 172 : 124),
y1 = g.h / 2 - (g.at.length ? 62 : 6),
M = { x: lerp(0, g.w * 0.27, go), w: lerp(g.w, g.w * 0.46, go), y: (y0 + y1) / 2, h: y1 - y0 };
const ml = lerp(0, g.ax[1] ? Math.min(170, wide(g.ax[1].t, 26) + 40) : 0, e[1]),
ox = 34 * (g.ax[2] ? 1 : 0),
nx = (n(2) - 1) * ox,
ny = nx * 0.72,
mr = lerp(0, g.ax[2] ? Math.min(170, wide(g.ax[2].t, 26) + 24) : 0, e[2]),
mb = 62 * e[0],
cw = Math.min(150, (M.w - 30 - ml - mr - nx) / n(0), (M.h - 20 - mb - ny) / n(1) / 0.62),
ch = Math.min(cw * 0.8, (M.h - 20 - mb - ny) / n(1), 104),
w = cw * n(0),
h = ch * n(1),
x = M.x + (ml - mr - nx) / 2,
y = M.y + (ny - mb) / 2;
return { d, e, go, n, M, cw, ch, x0: x - w / 2, y0: y - h / 2, w, h, ox, ml, F: { x: -g.w / 2 + 8, w: g.w * 0.48, y0, y1 } };
},
hears: s => {
const g = LE.parts.tensor.make(s);
return g.names.map(n => [n, n]).concat([["形状", "shape"], ["shape", "shape"]]);
},
spots: o => ["shape", ...o.g.names],
lights: (o, p) => (p === "dims" ? "shape" : null),
box(o, key, t) {
const g = o.g;
if (key === "shape") return { x: 0, y: -g.h / 2 + (o.spec.t ? 104 : 56), w: Math.min(g.w, 150 * g.n + 160), h: 104 };
const i = g.ax.findIndex(a => a.t === key);
if (i < 0) return null;
const A = this.ways(o, this.lay(o, t))[i],
[p, q] = A.line,
w = wide(key, 26) + 30;
return A.lab[2] === "center" ? { x: (p[0] + q[0]) / 2, y: A.lab[1], w: Math.max(w, 90), h: 44 } : { x: A.lab[0] + (A.lab[2] === "right" ? -w / 2 : w / 2) * 0.9, y: A.lab[1], w, h: 76 };
},
ways(o, L) {
const { x0, y0, w, h, ox, n, F } = L,
xb = x0 + w,
yb = y0 + h,
k = n(2) - 1,
f = this.frames(o, L);
return [
{ line: [[x0, yb + 20], [xb, yb + 20]], lab: [(x0 + xb) / 2, yb + 46, "center"] },
{ line: [[x0 - 20, y0], [x0 - 20, yb]], lab: [x0 - 34, (y0 + yb) / 2, "right"] },
{ line: [[xb + 16, yb], [xb + 16 + k * ox, yb - k * ox * 0.72]], lab: [xb + 30 + (k * ox) / 2, yb - (k * ox) * 0.36 + 26, "left"] },
{ line: [[f.x, f.y + f.H + 18], [f.x + f.W, f.y + f.H + 18]], lab: [f.x + f.W / 2, f.y + f.H + 44, "center"] },
{ line: [[f.x - 18, f.y], [f.x - 18, f.y + f.H]], lab: [F.x + 6, f.y - 26, "left"] },
];
},
frames(o, L) {
const { F, n } = L,
five = o.g.ax[4] ? 1 : 0,
w = Math.min(250, (F.w - 40) / n(3) - 14),
h = Math.min(w * 0.86, (F.y1 - F.y0 - 70 - 30 * five) / n(4) - 14),
W = n(3) * (w + 14) - 14,
H = n(4) * (h + 14) - 14;
return { w, h, W, H, x: F.x + 34 + (F.w - 40 - W) / 2, y: F.y0 + 14 + 26 * five + (F.y1 - F.y0 - 70 - 30 * five - H) / 2 };
},
draw(q, o, t, a) {
const g = o.g,
L = this.lay(o, t),
{ e, x0, y0, cw, ch, w, h, ox, d } = L,
S = this.sel(o, t),
p = ease.io(clamp(a * 1.4)),
f = clamp(a * 2.2 - 1),
top = -g.h / 2 + (o.spec.t ? 78 : 30);
kit.title(q, o, 0, -g.h / 2 + 24, t, a);
this.bar(q, o, t, f, L, S, top);
if (L.go > 0) this.cells(q, o, t, p, L, S);
const fz = this.size(g, L);
const see = i => (g.ax[i] ? g.ax[i].see : [0]),
[cols, rows, sheets] = [0, 1, 2].map(see),
s2 = S[2] || 0,
blk = [3, 4].map(i => (S[i] > 0.5 ? g.ax[i].i : 0)),
turn = Math.min(...[3, 4].map(i => (g.ax[i] && g.ax[i].i > 0 ? Math.abs(2 * S[i] - 1) : 1))),
thin = { c: "mute", w: 2.4, rough: 0.5 };
const sheet = (k, up) => {
const z = sheets[k],
u = (k ? e[2] : 1) * up,
x = x0 + k * ox * e[2],
y = y0 - k * ox * 0.72 * e[2],
mine = s2 === 0 || z === g.ax[2].i,
off = mine ? 0 : s2,
face = (k ? (mine ? s2 : 0) : 1 - off) * u;
if (u <= 0.01) return;
const R = Pen.rect(x + w / 2, y + h / 2, w, h, 6);
if (z < 0) return q.line(R, { c: "mute", w: 2.5, close: true, dash: [3, 8], p, a: u, seed: k });
q.fill(R, { c: "card", a: p * u * (1 - off) });
const j = S[1] > 0 && mine ? rows.indexOf(g.ax[1].i) : -1;
if (j >= 0) q.fill(Pen.rect(x + w / 2, y + (j + 0.5) * ch, w - 4, ch - 4, 4), { c: q.col("key", "soft"), a: S[1] * u * (1 - S[0] * 0.5) });
for (let i = 1; i < cols.length; i++) {
const X = x + i * cw * e[0];
q.line([[X, y], [X, y + h / 2], [X, y + h]], Object.assign(thin, { seed: i, p, a: u * (1 - off) * e[0] }));
}
for (let i = 1; i < rows.length; i++) {
const Y = y + i * ch * e[1];
q.line([[x, Y], [x + w / 2, Y], [x + w, Y]], Object.assign(thin, { seed: i + 9, p, a: u * (1 - off) * e[1] }));
}
q.line(R, { c: mine && s2 > 0.5 ? "key" : off > 0.5 ? "mute" : "ink", w: lerp(4.5, 2.4, off), close: true, p, seed: k + 3, a: u, dash: off > 0.6 ? [8, 9] : null });
if (face > 0.02)
rows.forEach((r, j) =>
cols.forEach((c, i) => {
const al = (i ? step(0.5, 1, e[0]) : 1) * (j ? step(0.5, 1, e[1]) : 1) * face * turn,
X = x + (i * e[0] + 0.5) * cw,
Y = y + (j * e[1] + 0.5) * ch,
inR = !S[1] || r === g.ax[1].i,
inC = c === g.ax[0].i;
if (al <= 0.02) return;
if (inR && inC && S[0] > 0 && mine) q.solid(Pen.rect(X, Y, cw - 6, ch - 6, 8), { fill: "key", w: 4, p: S[0], shade: 0 });
const v = r < 0 || c < 0 ? "…" : fz ? this.val(g, c, r, z, ...blk) : "·";
q.text(v, X, Y, { s: fz || 26, wt: 650, p: f, c: inR && inC && mine && S[0] > 0.5 ? "#2A251F" : "ink", a: al * (1 - 0.65 * Math.max(inR ? 0 : S[1], inC ? 0 : S[0])) });
}),
);
};
for (let k = sheets.length - 1; k >= 0; k--) sheet(k, 1);
if (s2 > 0) sheet(sheets.indexOf(g.ax[2].i), s2);
this.ways(o, L).forEach((A, i) => {
const x = g.ax[i];
if (!x || e[i] <= 0.02) return;
const H = LE.hot(o, t, x.t),
on = S[i] > 0.5,
c = H.u > 0.4 ? H.c : on ? "key" : "ink",
[P, Q] = A.line,
u = f * step(0.3, 1, e[i]);
q.arrow([P, [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], Q], { c, w: 4, p, rough: 0.3, hs: 15 });
const [X, Y, al] = A.lab,
size = on ? `= ${x.i}` : `共 ${x.n}`;
if (al === "center" || i === 4) q.text(`${x.t}  ${size}`, X, Y, { s: 26, al, c, p: u, halo: 7 });
else {
q.text(x.t, X, Y - 16, { s: 26, al, c, p: u });
q.text(size, X, Y + 16, { s: 28, al, wt: 800, c, p: u });
}
});
this.read(q, o, t, f, L, S);
},
bar(q, o, t, f, L, S, y) {
const g = o.g,
H = LE.hot(o, t, "shape"),
W = g.S.map((n, j) => Math.max(wide(g.names[j], 24), wide(n, 38)) + 34),
live = g.S.map((_, j) => sm(L.d - (g.n - 1 - j))),
i = Math.min(g.n - 1, Math.floor(L.d)),
prod = k => g.S.slice(g.n - k).reduce((a, b) => a * b, 1),
N = Math.round(lerp(prod(i), prod(i + 1), sm(L.d - i))),
head = "shape = (",
tot = N === 1 ? "就一个数" : `一共 ${N > 9999 ? N.toLocaleString("en-US") : N} 个数`,
hw = wide(head, 34),
full = hw + sum(W.map((w, j) => w * live[j])) + 20 + 50 + wide(tot, 34),
z = Math.min(1, (g.w - 12) / full);
let x = -full / 2;
q.c.save();
q.c.translate(0, y);
q.c.scale(z, z);
q.c.translate(0, -y);
if (H.u > 0) q.fill(Pen.rect(x + (full - 50 - wide(tot, 34)) / 2, y + 14, full - 40 - wide(tot, 34), 92, 14), { c: q.col(H.c, "soft"), a: H.u * f });
q.text(head, x, y, { s: 34, al: "left", wt: 700, c: "mute", p: f });
x += hw;
g.S.forEach((n, j) => {
const w = W[j] * live[j],
h = LE.hot(o, t, g.names[j]),
c = h.u > 0.4 ? h.c : S[g.n - 1 - j] > 0.5 ? "key" : "ink";
if (live[j] > 0.02) {
q.text(n + (j < g.n - 1 ? " ," : ""), x + w / 2, y, { s: 38, wt: 800, c, p: f, a: live[j] });
q.text(g.names[j], x + w / 2, y + 40, { s: 24, wt: 600, c: c === "ink" ? "mute" : c, p: f, a: step(0.5, 1, live[j]) });
}
x += w;
});
q.text(")", x + 8, y, { s: 34, c: "mute", p: f });
q.text(tot, x + 60, y, { s: 34, al: "left", wt: 800, p: f });
q.c.restore();
},
cells(q, o, t, p, L, S) {
const g = o.g,
{ e, go, M } = L,
F = this.frames(o, L),
[K, J] = [3, 4].map(i => (g.ax[i] ? g.ax[i].see : [0])),
at = (i, j) => ({ x: F.x + F.w / 2 + i * e[3] * (F.w + 14), y: F.y + F.h / 2 + j * e[4] * (F.h + 14), w: F.w, h: F.h }),
mid = (a, b, u) => Object.fromEntries(["x", "y", "w", "h"].map(s => [s, lerp(a[s], b[s], u)])),
big = { x: M.x, y: M.y, w: M.w - 10, h: M.h - 6 },
[ki, li] = [3, 4].map(i => (g.ax[i] ? g.ax[i].see.indexOf(g.ax[i].i) : 0)),
home = at(Math.max(0, ki) * S[3], Math.max(0, li) * (S[4] || 0)),
near = S[3] > 0.5 && (!g.ax[4] || S[4] > 0.5) ? "key" : "mute",
[cn, rn, sn] = [0, 1, 2].map(i => g.ax[i].see.length),
off = Math.min(9, 40 / sn),
deep = off * (sn - 1);
q.line(Pen.rect(big.x, big.y, big.w, big.h, 16), { c: near, w: 3, close: true, dash: [8, 10], a: go });
q.line([[home.x, home.y], [(home.x + big.x) / 2, (home.y + big.y) / 2], [big.x - big.w / 2, big.y]], { c: near, w: 3, dash: [8, 10], a: e[3], rough: 0 });
J.forEach((l, j) =>
K.forEach((k, i) => {
const u = (i ? e[3] : 1) * (j ? e[4] : 1),
z = at(i, j),
b = i || j ? z : mid(big, z, go),
out = Math.max(i === ki ? 0 : S[3], j === li ? 0 : S[4] || 0),
al = p * u * lerp(1, 0.35, out) * (i || j ? step(0, 0.3, e[3]) : step(0, 0.3, go)),
c = i === ki && j === li && near === "key" ? near : "ink";
if (u < 0.02) return;
if (k < 0 || l < 0) return q.text("…", b.x, b.y, { s: 40, a: al });
const r = Pen.rect(b.x, b.y, b.w, b.h, 10),
iw = Math.min(b.w - 24 - deep, ((b.h - 20 - deep) / (rn * 0.7)) * cn),
ih = Math.min((iw / cn) * 0.7 * rn, b.h - 20 - deep);
q.fill(r, { c: "card", a: al });
q.fill(r, { c: q.col(c, "soft"), a: al * 0.8 });
q.line(r, { c, w: 4, close: true, a: al, seed: i + j * 7 + 2 });
for (let s = sn - 1; s >= 0; s--) {
const X = b.x - deep / 2 + s * off,
Y = b.y + deep / 2 - s * off,
R = Pen.rect(X, Y, iw, ih, 2);
q.fill(R, { c: "card", a: al });
q.line(R, { close: true, w: 2.2, rough: 0, a: al });
if (s) continue;
for (let m = 1; m < cn; m++) q.line([[X + iw * (m / cn - 0.5), Y - ih / 2], [X + iw * (m / cn - 0.5), Y + ih / 2]], { c: "mute", w: 1.4, rough: 0, a: al });
for (let m = 1; m < rn; m++) q.line([[X - iw / 2, Y + ih * (m / rn - 0.5)], [X + iw / 2, Y + ih * (m / rn - 0.5)]], { c: "mute", w: 1.4, rough: 0, a: al });
}
}),
);
},
read(q, o, t, f, L, S) {
const g = o.g,
pk = clamp(V(o, "pick", t), 0, g.n),
k = Math.floor(pk + 0.35);
if (!g.at.length || !k || L.d < g.n - 0.01) return;
const rest = g.S.slice(k),
code = g.name + g.at.slice(0, k).map(i => `[${i}]`).join(""),
done = k === g.n,
v = done && this.val(g, ...g.ax.map(x => x.i)),
flat = done && g.n > 1 && g.w > 1000 && !g.flat ? `从头数，前面有 ${g.at.map((i, j) => (j < g.n - 1 ? `${i}×${g.S.slice(j + 1).reduce((a, b) => a * b, 1)}` : i)).join(" + ")} = ${v} 个` : "",
a = done && (g.flat || this.size(g, L)) ? `${code} = ${v}` : code,
b = done ? flat : `还剩 ${rest.join(" × ")}${rest.length > 1 ? " = " + rest.reduce((x, y) => x * y, 1) : ""} 个数`,
w = wide(a, 34) + (b ? 36 + wide(b, 28) : 0),
y = g.h / 2 - 28;
q.text(a, -w / 2, y, { s: 34, al: "left", wt: 800, c: "key", p: f });
if (b) q.text(b, -w / 2 + wide(a, 34) + 36, y, { s: 28, al: "left", wt: 600, p: f });
},
check(o, say, film) {
const s = o.spec,
g = o.g,
D = Array.isArray(s.data) ? s.data : null,
S = s.shape;
if (!Array.isArray(S) && !D) return say("error", '没写有几维、每维多大：写成 "shape": [2, 3, 4]，最外面那一维写在最前');
if (Array.isArray(S) && (S.length > 5 || !S.every(x => Number.isInteger(x) && x > 0))) say("error", "shape 要写 1 到 5 个正整数，像 [2, 3, 4]");
if (s.names && s.names.length !== g.n) say("error", `shape 有 ${g.n} 维，names 却写了 ${s.names.length} 个：一维一个名字，次序跟 shape 一样`);
if (!s.names) say("warn", '每一维是什么没写：加上 "names": ["第几句", "第几个词", "第几个特征"]，不然只剩一堆格子');
named(g.names, say, "维");
if (D) {
const own = deep(D),
even = (d, i) => (i === own.length ? !Array.isArray(d) : Array.isArray(d) && d.length === own[i] && d.every(x => even(x, i + 1)));
if (own.length > 1 && !even(D, 0)) say("error", "data 每一排的个数不一样多，排不成整齐的格子");
else if (g.flat.length !== g.N || (own.length > 1 && own.join() !== g.S.join())) say("error", `data 是 ${own.join("×")}，共 ${g.flat.length} 个，跟 shape 的 ${g.S.join("×")} = ${g.N} 个对不上`);
}
if (!s.index && Array.isArray(s.at) && s.at.length === g.n && !o.sk) say("error", `at 是摆在台子上哪儿；要取哪一个数，写 "index": [${s.at.join(", ")}]`);
if (used(o, "pick") && !g.at.length) say("error", '要取哪个数没写：加上 "index": [1, 2, 0]，一维一个，从 0 数');
if (g.at.length && g.at.length !== g.n) say("error", `index 写了 ${g.at.length} 个，shape 有 ${g.n} 维：一维一个`);
g.at.forEach((x, i) => i < g.n && (x < 0 || x >= g.S[i] || x % 1) && say("error", `index 里“${g.names[i]}”写的是 ${x}，可它只有 ${g.S[i]} 个，从 0 数，最大是 ${g.S[i] - 1}`));
const p = used(o, "pick") && o.tr.pick.k.find(k => k.to > 0 && k.a > 0);
if (p && o.tr.dims.k.filter(k => k.a <= p.a).pop().to < g.n) say("warn", `还没长到 ${g.n} 维就开始选（pick）：先写 dims ${g.n}`);
if (Math.max(...turns(o, "dims")) > g.n) say("warn", `shape 只有 ${g.n} 个数，dims 最多到 ${g.n}`);
if (D && !this.size(g, this.lay(o, film.total))) say("warn", "格子太小，data 的数写不下，只能画成点：最后一维留 3 到 6 个，小数留一两位");
},
reads: (o, t) => ({ 一共几个数: o.g.S.slice(o.g.n - Math.round(V(o, "dims", t))).reduce((a, b) => a * b, 1) }),
tell(o, t) {
const g = o.g,
d = Math.round(V(o, "dims", t)),
k = Math.round(V(o, "pick", t)),
S = g.S.slice(g.n - d);
return `${d} 维，shape = (${S.join(", ")})，一共 ${S.reduce((a, b) => a * b, 1)} 个数${k && g.at.length ? `；选到 ${g.name}${g.at.slice(0, k).map(i => `[${i}]`).join("")}` : ""}`;
},
});
const PW = 400,
PH = 300,
HUE = { red: "#D8604D", orange: "#EBA04A", yellow: "#F3CF63", green: "#7DB377", blue: "#6FA6D6", purple: "#8E7BB8", white: "#FFFFFF", gray: "#9B9B9B", black: "#2B2B2B" },
flat0 = { shade: 0 };
const man = q => {
q.solid([[104, 300], [112, 236], [150, 206], [250, 206], [288, 236], [296, 300]], { fill: "#8E7BB8", ...flat0 });
q.solid(Pen.rect(200, 194, 44, 40, 8), { fill: "#F2CDA6", ...flat0 });
q.solid(Pen.oval(200, 130, 56, 64), { fill: "#F2CDA6", ...flat0 });
q.solid([[142, 128], [146, 78], [176, 54], [230, 54], [256, 80], [258, 128], [238, 96], [186, 90], [158, 104]], { fill: "#54443A", ...flat0 });
for (const x of [178, 222]) q.fill(Pen.oval(x, 134, 5.5), { c: "ink" });
q.line([[182, 160], [200, 168], [218, 160]], { w: 4 });
};
const PICS = {
sky(q) {
const g = q.c.createLinearGradient(0, 0, 0, PH);
g.addColorStop(0, "#9CCBEA");
g.addColorStop(1, "#E6F3FA");
q.c.fillStyle = g;
q.c.fillRect(0, 0, PW, PH);
for (const [x, y, k] of [[84, 74, 1], [318, 108, 0.8]]) for (const [a, b, r] of [[-30, 6, 22], [0, -6, 30], [32, 6, 22]]) q.fill(Pen.oval(x + a * k, y + b * k, r * k * 1.3, r * k), { c: "#FFFFFF" });
},
grass(q) {
q.solid([[-8, 226], [70, 206], [160, 222], [250, 204], [340, 222], [408, 208], [408, 310], [-8, 310]], { fill: "#9CC67C", ...flat0 });
for (let i = 0; i < 11; i++) q.line([[22 + i * 36, 262 + (i % 3) * 12], [28 + i * 36, 244 + (i % 3) * 12]], { c: "#4F7F45", w: 4 });
},
sun(q) {
q.solid(Pen.oval(312, 78, 40), { fill: "#F6C64B", ...flat0 });
for (let i = 0; i < 8; i++) q.line([54, 70].map(r => [312 + r * Math.cos((i * Math.PI) / 4), 78 + r * Math.sin((i * Math.PI) / 4)]), { c: "#E79A2B", w: 6 });
},
person: man,
photo(q) {
q.c.fillStyle = "#EADBC0";
q.c.fillRect(0, 0, PW, PH);
q.solid(Pen.rect(74, 84, 88, 104, 4), { fill: "#CFE3EE", w: 4, ...flat0 });
q.line([[74, 32], [74, 136]], { w: 3.5 });
q.solid([[322, 210], [372, 210], [364, 268], [330, 268]], { fill: "#C98B62", w: 4, ...flat0 });
for (const a of [-0.7, 0, 0.7]) q.solid(Pen.oval(347 + a * 34, 172 + Math.abs(a) * 16, 12, 36), { fill: "#83B077", w: 3.5, ...flat0 });
man(q);
},
};
const all0 = g => g.fillRect(0, 0, PW, PH);
const MASKS = {
none: all0,
circle: g => (g.beginPath(), g.arc(200, 138, 104, 0, 7), g.fill()),
left(g) {
const k = g.createLinearGradient(50, 0, 350, 0);
k.addColorStop(0, "rgba(255,255,255,0)");
k.addColorStop(1, "#fff");
g.fillStyle = k;
all0(g);
},
edge(g) {
const c = document.createElement("canvas"),
im = c.getContext("2d").createImageData((c.width = 100), (c.height = 75));
for (let i = 0; i < 7500; i++) {
const x = i % 100,
y = (i / 100) | 0;
im.data.set([255, 255, 255, 255 * step(0.02, 0.3, Math.min(x, 99 - x) / 100) * step(0.02, 0.36, Math.min(y, 74 - y) / 75)], i * 4);
}
c.getContext("2d").putImageData(im, 0, 0);
g.drawImage(c, 0, 0, PW, PH);
},
};
const okPic = n => PICS[n] || /^text:./.test(n) || (/^color:/.test(n) && (HUE[n.slice(6)] || /^#[0-9a-f]{6}$/i.test(n.slice(6)))),
okMask = n => MASKS[n] || PICS[n] || /^text:./.test(n);
const sheet = () => {
const c = document.createElement("canvas");
c.width = PW * 2;
c.height = PH * 2;
c.g = c.getContext("2d");
c.g.scale(2, 2);
return c;
};
const shelf = new Map(),
pots = new WeakMap(),
once = (key, fn) => {
if (!shelf.has(key)) {
const c = sheet();
c.g.fillStyle = "#fff";
fn(c.g);
shelf.set(key, c);
}
return shelf.get(key);
},
put = (g, c, how, a = 1) => {
g.globalCompositeOperation = how || "source-over";
g.globalAlpha = a;
g.drawImage(c, 0, 0, PW, PH);
g.globalCompositeOperation = "source-over";
g.globalAlpha = 1;
},
picOf = n =>
once("画" + n, g => {
const q = new Pen(g, LE.themes.paper);
if (PICS[n]) return PICS[n](q);
if (n.startsWith("text:")) return q.text(n.slice(5), PW / 2, PH * 0.74, { s: Math.min(110, (PW - 30) / (wide(n.slice(5), 1) || 1)), wt: 900 });
g.fillStyle = HUE[n.slice(6)] || n.slice(6);
all0(g);
}),
maskOf = n =>
once("蒙" + n, g => {
if (MASKS[n]) return MASKS[n](g);
put(g, picOf(n));
g.globalCompositeOperation = "source-in";
all0(g);
}),
some = (n, k) => {
const c = once("半", () => 0);
c.g.clearRect(0, 0, PW, PH);
c.g.fillStyle = `rgba(255,255,255,${1 - k})`;
all0(c.g);
put(c.g, maskOf(n), "lighter", k);
return c;
},
ringOf = n =>
once("边" + n, g => {
for (let i = 0; i < 24; i++) g.drawImage(picOf(n), 7 * Math.cos((i * Math.PI) / 12), 7 * Math.sin((i * Math.PI) / 12), PW, PH);
g.globalCompositeOperation = "source-in";
g.fillStyle = HUE.red;
all0(g);
put(g, picOf(n), "destination-out");
}),
checks = () =>
once("格", g => {
const th = LE.themes.paper;
g.fillStyle = th.card;
all0(g);
g.fillStyle = th.soft.ink;
for (let i = 0; i < 192; i++) if ((i + ((i / 16) | 0)) % 2) g.fillRect((i % 16) * 25, ((i / 16) | 0) * 25, 25, 25);
});
const SK = 0.38,
SQ = 0.47;
part("stack", {
glow: true,
z: 1,
grow: 1.4,
pace: { spread: 1.4, z: 1.6, mask: 1.4, erase: 1.4 },
inline: { w: 1040, h: 560 },
tall: { w: 860, h: 1120 },
make(s) {
const L = Object.entries(s.layers || {}).map(([k, v]) => Object.assign({ k }, typeof v === "string" ? { pic: v } : v)),
props = { spread: 1 };
L.forEach((l, i) => {
l.pic = okPic(String(l.pic)) ? String(l.pic) : "color:gray";
l.mask = l.mask && l.mask !== "none" && okMask(l.mask) ? l.mask : null;
l.erase = l.erase && okMask(l.erase) ? l.erase : null;
Object.assign(props, { [l.k + ".alpha"]: l.alpha ?? 1, [l.k + ".on"]: 1, [l.k + ".z"]: i, [l.k + ".fill"]: l.fill ?? 1 });
if (l.mask) props[l.k + ".mask"] = 1;
if (l.erase) props[l.k + ".erase"] = 0;
});
const P = Array.isArray(s.probe) ? s.probe : null;
if (P) Object.assign(props, { probe: 1, px: clamp(+P[0] || 0), py: clamp(+P[1] || 0) });
return { w: s.w || 1300, h: s.h || (s.t ? 660 : 610), fs: 24, L, P, props };
},
ranks(o, t) {
const L = o.g.L,
N = L.length,
ev = L.flatMap((l, i) => {
const k = o.tr[l.k + ".z"].k;
return (k[0].to === i ? [] : [{ i, a: -1e9, b: -1e9, to: k[0].to }]).concat(k.slice(1).map(s => ({ i, a: s.a, b: s.b, to: s.to })));
}).sort((p, q) => p.a - q.a);
let order = L.map((_, i) => i),
R = order.map(i => ({ r: i, dx: 0 }));
for (const e of ev) {
if (e.a > t) break;
const next = order.filter(i => i !== e.i);
next.splice(clamp(Math.round(e.to), 0, N - 1), 0, e.i);
if (next.join() === order.join()) continue;
order = next;
const u = sm((t - e.a) / (e.b - e.a || 1e-3));
R = R.map((x, i) => ({ r: lerp(x.r, order.indexOf(i), u), dx: x.dx * (1 - u) + (i === e.i ? Math.sin(Math.PI * u) : 0) }));
}
return R;
},
state(o, t) {
const R = this.ranks(o, t);
return o.g.L.map((l, i) => {
const v = n => (o.tr[l.k + "." + n] ? clamp(V(o, l.k + "." + n, t)) : 0),
e = l.erase ? o.tr[l.k + ".erase"].k.filter(k => k.a <= t).map(k => (t >= k.b ? k.to : v("erase"))) : [0];
return { l, i, r: R[i].r, dx: R[i].dx, on: v("on"), alpha: v("alpha"), fill: v("fill"), m: v("mask"), e: clamp(Math.max(...e)) };
});
},
cook(o, S, pt) {
if (!pots.has(o)) pots.set(o, { each: o.g.L.map(sheet), all: sheet(), one: null });
const P = pots.get(o),
f = x => x.toFixed(3);
for (const s of S) {
const c = P.each[s.i],
key = [s.l.pic, s.l.stroke, f(s.fill), f(s.m), f(s.e)].join("|");
if (c.key === key) continue;
c.key = key;
c.g.clearRect(0, 0, PW, PH);
put(c.g, picOf(s.l.pic), null, s.fill);
if (s.l.stroke) put(c.g, ringOf(s.l.pic));
if (s.e > 0) put(c.g, some(s.l.erase, s.e), "destination-in");
if (s.m > 0) put(c.g, some(s.l.mask, s.m), "destination-in");
}
const up = S.slice().sort((a, b) => a.r - b.r),
key = up.map(s => [s.i, f(s.alpha * s.on), P.each[s.i].key].join()).join(";") + (pt ? pt.map(f) : "");
if (P.all.key === key) return P;
P.all.key = key;
P.all.g.clearRect(0, 0, PW, PH);
for (const s of up) put(P.all.g, P.each[s.i], null, s.alpha * s.on);
if (!pt) return P;
P.see = [];
const c = (P.one = P.one || Object.assign(document.createElement("canvas"), { width: 1, height: 1 })),
g = c.getContext("2d", { willReadFrequently: true }),
read = im => {
g.clearRect(0, 0, 1, 1);
g.drawImage(im, -Math.round(pt[0] * 0.998 * PW * 2), -Math.round(pt[1] * 0.998 * PH * 2));
return g.getImageData(0, 0, 1, 1).data;
};
let left = 1;
for (const s of up.reverse()) {
const d = read(P.each[s.i]),
a = (d[3] / 255) * s.alpha * s.on;
P.see[s.i] = { w: left * a, c: `rgb(${d[0]},${d[1]},${d[2]})` };
left *= 1 - a;
}
const d = read(P.all);
P.mix = `rgba(${d[0]},${d[1]},${d[2]},${d[3] / 255})`;
return P;
},
lay(o, t) {
const g = o.g,
N = g.L.length,
up = g.h > g.w,
z = up ? g.w / 850 : Math.min(g.w / 1300, g.h / 560),
y0 = -g.h / 2 + (o.spec.t ? 60 : 10),
rw = up ? g.w * 0.6 : 404 * z,
ry = g.h / 2 - rw * 0.375 - (g.P ? 80 : 10),
H = (up ? ry - rw * 0.375 - 130 : g.h / 2 - 8) - y0,
gap = lerp(7, Math.min(150 * z, (H - PH * SQ * z - 10) / Math.max(1, N - 1)), V(o, "spread", t)),
row = Math.min((H - 40) / N, 84),
mid = y0 + H / 2,
S = this.state(o, t);
for (const s of S) {
const k = s.r - (N - 1) / 2;
s.x = -g.w / 2 + 442 * z + s.dx * 70 * z;
s.y = mid - k * gap;
s.ly = mid - k * Math.max(gap, row);
}
if (up) return { S, z, up: y0 + H, xl: -g.w / 2 + 4, xm: -g.w / 2 + 774 * z, res: { x: 0, y: ry, w: rw, h: rw * 0.75 } };
return { S, z, xl: -g.w / 2 + 4, xm: -g.w / 2 + 774 * z, res: { x: g.w / 2 - rw / 2 - 6, y: mid + (g.P ? -30 : 10), w: rw, h: rw * 0.75 } };
},
hears: s => [
...Object.entries(s.layers || {}).flatMap(([k, v]) => [[k, k], ...(v && v.mask && v.mask !== "none" ? [["蒙版", k + ".mask"]] : [])]),
...["合起来", "合成", "结果", "看到的"].map(w => [w, "结果"]),
],
spots: o => ["结果", ...o.g.L.map(l => l.k)],
lights: (o, p) => (p === "spread" ? null : undefined),
box(o, key, t) {
const L = this.lay(o, t);
if (key === "结果") return L.res;
const s = L.S.find(s => s.l.k === key.replace(/\.mask$/, ""));
if (!s) return null;
if (key !== s.l.k) return s.l.mask ? { x: L.xm, y: s.ly, w: 112 * L.z, h: 84 * L.z } : null;
return { x: s.x, y: s.y, w: (PW + PH * SK) * L.z, h: PH * SQ * L.z };
},
draw(q, o, t, a) {
const g = o.g,
c = q.c,
sp = V(o, "spread", t),
{ S, z, res, xl, xm, up } = this.lay(o, t),
show = g.P ? clamp(V(o, "probe", t)) : 0,
pt = show > 0 ? [clamp(V(o, "px", t)), clamp(V(o, "py", t))] : null,
P = this.cook(o, S, pt),
N = S.length,
f = clamp(a * 2 - 1),
at = (s, u, v) => [s.x + ((u - 0.5) * PW - (v - 0.5) * PH * SK) * z, s.y + (v - 0.5) * PH * SQ * z];
kit.title(q, o, 0, -g.h / 2 + 24, t, a);
const lay = (im, al) => {
if (al <= 0.004) return;
c.save();
c.globalAlpha *= al;
c.drawImage(im, -PW / 2, -PH / 2, PW, PH);
c.restore();
};
const top = S.filter(s => s.l.mask).sort((x, y) => y.r - x.r)[0];
for (const s of S.slice().sort((x, y) => x.r - y.r)) {
const p = ease.io(clamp(a * 1.9 - (s.r / N) * 0.9)),
name = s.l.k,
h = LE.hot(o, t, name),
drop = (1 - p) * -60;
if (p <= 0) continue;
c.save();
c.transform(z, 0, -SK * z, SQ * z, s.x, s.y + drop);
lay(checks(), 0.8 * p * clamp(sp * 1.5) * s.on);
if (s.m > 0) lay(picOf(s.l.pic), 0.16 * p * sp * s.on * s.m);
lay(P.each[s.i], p * s.alpha * s.on);
c.restore();
const C = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => at(s, u, v)).map(p => [p[0], p[1] + drop]),
e = h.u > 0.4 ? h.c : s.on < 0.5 ? "mute" : "ink";
q.line(Pen.poly(C, 6), { c: e, w: h.u > 0.4 ? 6 : 3.6, close: true, p, seed: s.i + 3, rough: 0.8, dash: s.on < 0.5 ? [9, 10] : null });
const share = show > 0.5 && s.on > 0.5,
more = s.on < 0.5 ? "关着" : [s.fill < 0.995 && `填充 ${kit.pct(s.fill)}`, s.alpha < 0.995 && `不透明 ${kit.pct(s.alpha)}`, share && `占 ${kit.pct(P.see[s.i].w)}`].filter(Boolean).slice(-2).join(" "),
fs = fit(name, 30, 150 * z),
ny = s.ly - (more ? 15 : 0),
nx = xl + wide(name, fs) + 12,
[ex, ey] = at(s, 0, 0.5);
q.text(name, xl, ny, { s: fs, al: "left", wt: 800, c: e, p: f });
if (more) q.text(more, xl, s.ly + 17, { s: 24, al: "left", wt: 600, c: share ? "key" : "mute", p: f, halo: 6 });
if (ex - nx > 14) q.line([[nx, ny], [(nx + ex) / 2, (ny + ey) / 2], [ex - 6, ey]], { c: tone(h, "mute"), w: 2.4, p: f, rough: 0.3 });
if (!s.l.mask) continue;
const hm = LE.hot(o, t, name + ".mask"),
[w, hh] = [100 * z, 75 * z],
rx = at(s, 1, 0.5)[0] + 6,
mc = hm.u > 0.4 ? hm.c : tone(h);
q.line([[rx, s.y], [(rx + xm - w / 2) / 2, (s.y + s.ly) / 2], [xm - w / 2 - 6, s.ly]], { c: "mute", w: 2.4, p: f, rough: 0.3 });
c.save();
c.globalAlpha *= f * lerp(0.35, 1, s.on);
c.fillStyle = "#1B1B1B";
c.fillRect(xm - w / 2, s.ly - hh / 2, w, hh);
c.drawImage(some(s.l.mask, s.m), xm - w / 2, s.ly - hh / 2, w, hh);
c.restore();
q.line(Pen.rect(xm, s.ly, w, hh, 4), { c: mc, w: hm.u > 0.4 ? 6 : 3.6, close: true, p, seed: s.i, rough: 0.6 });
if (s === top) q.text("蒙版", xm, s.ly - hh / 2 - 22, { s: 26, c: mc === "ink" ? "mute" : mc, p: f });
}
const h = LE.hot(o, t, "结果"),
hc = tone(h),
p = ease.io(clamp(a * 2.2 - 1.1)),
x0 = res.x - res.w / 2;
if (p > 0) {
c.save();
c.globalAlpha *= clamp(p * 1.5 - 0.5);
for (const im of [checks(), P.all]) c.drawImage(im, x0, res.y - res.h / 2, res.w, res.h);
c.restore();
q.line(Pen.rect(res.x, res.y, res.w, res.h, 5), { w: h.u > 0.4 ? 7 : 5, c: hc, close: true, p, seed: 4, rough: 0.8 });
q.text("从正上方看下去", res.x, res.y - res.h / 2 - 30, { s: 30, wt: 800, c: hc, p: f });
const ax = xm + (top ? 62 : -60) * z,
ay = res.y - res.h / 2 - 58;
if (up != null) q.arrow([[res.x, up + 8], [res.x, (up + 8 + ay) / 2], [res.x, ay]], { p, w: 5, hs: 20 });
else q.arrow([[ax, res.y], [(ax + x0) / 2, res.y], [x0 - 14, res.y]], { p, w: 5, hs: 20 });
}
if (!pt) return;
const T = S.map(s => at(s, ...pt)),
x = Math.min(...S.map((s, i) => T[i][0] - s.dx * 70 * z)),
ys = T.map(k => k[1]),
w = show * f,
by = res.y + res.h / 2 + 46,
bw = res.w - 160;
q.line([[x, Math.min(...ys) - 58 * z], [x, (Math.min(...ys) + Math.max(...ys)) / 2], [x, Math.max(...ys) + 6]], { c: "key", w: 4.5, a: w, rough: 0 });
S.forEach((s, i) => q.solid(Pen.oval(...T[i], 8), { fill: P.see[i].w > 0.02 ? P.see[i].c : "card", c: "key", w: 3.5, p: w, shade: 0 }));
q.line(Pen.oval(res.x + (pt[0] - 0.5) * res.w, res.y + (pt[1] - 0.5) * res.h, 15), { c: "key", w: 5, close: true, p: w });
q.text("这一点", x0, by, { s: 26, al: "left", c: "key", p: w });
let bx = x0 + 96;
for (const s of S.slice().sort((x, y) => y.r - x.r)) {
const k = P.see[s.i].w * bw;
if (k > 1) q.fill([[bx, by - 15], [bx + k, by - 15], [bx + k, by + 15], [bx, by + 15]], { c: P.see[s.i].c, a: w });
bx += k;
}
q.line(Pen.rect(x0 + 96 + bw / 2, by, bw, 30, 4), { close: true, w: 3, p: w, rough: 0.5 });
q.solid(Pen.rect(x0 + res.w - 24, by, 40, 40, 6), { fill: P.mix, w: 4, p: w, shade: 0 });
},
check(o, say, film) {
const S = o.spec.layers;
if (!S || typeof S !== "object" || Array.isArray(S) || Object.keys(S).length < 2) return say("error", '至少写两层，从下往上："layers": { "天空": { "pic": "sky" }, "人物": { "pic": "person", "mask": "circle" } }');
const K = Object.keys(S);
named(K, say, "图层");
if (K.length > 5) say("warn", `叠了 ${K.length} 层，摊开也分不清：留三四层`);
for (const [k, v] of Object.entries(S)) {
const l = typeof v === "string" ? { pic: v } : v || {};
if (!okPic(String(l.pic))) say("error", `“${k}”的 pic 写的是 ${l.pic}，没有这种画。有：${Object.keys(PICS).join(" ")}，还有 text:你好、color:red（${Object.keys(HUE).join(" ")} 或 #RRGGBB）`);
for (const n of ["mask", "erase"]) if (l[n] && !okMask(l[n])) say("error", `“${k}”的 ${n} 写的是 ${l[n]}，没有这种。有：${Object.keys(MASKS).join(" ")}，也能用 person、text:夏天 的形状`);
if (l.erase && driven(o, film, k + ".erase")) say("error", `“${k}”的橡皮擦别接旋钮：擦掉就回不来，来回拧会骗人。用动作 "图.${k}.erase 1"`);
share(o, say, ["alpha", "fill", "mask", "erase"].map(n => k + "." + n));
if (turns(o, k + ".z").some(z => z < 0 || z > K.length - 1)) say("warn", `“${k}”.z 是从下往上第几层，从 0 数到 ${K.length - 1}`);
}
share(o, say, ["spread", "px", "py"]);
if (o.spec.probe && !(o.g.P && o.g.P.length === 2)) say("error", 'probe 要写画面上的一点，横竖都是 0 到 1："probe": [0.5, 0.4]');
},
tell(o, t) {
const say = s => s.l.k + (s.on < 0.5 ? "（关着）" : "") + (s.alpha < 0.995 ? `（不透明度 ${kit.pct(s.alpha)}）` : "") + (s.l.mask ? `（蒙版 ${s.l.mask} 起 ${kit.pct(s.m)} 作用）` : "") + (s.e > 0 ? "（被擦掉一部分，回不来）" : "");
return "图层从下到上：" + this.state(o, t).sort((a, b) => a.r - b.r).map(say).join("、");
},
});
const nest1 = (r, x, y, R) => [x - (R - r) * 0.6, y + (R - r) * 0.48, r],
MAPS = [
null,
[[[0, 0, 1]]],
[
...[0.62, 0.52, 0.74].map(d => [[-d, 0, 1], [d, 0, 1]]),
...[0.62, 0.5, 0.74].map(r => [nest1(r, 0, 0, 1), [0, 0, 1]]),
[[-1.1, 0, 1], [1.1, 0, 1]],
[[0, 0, 0.93], [0, 0, 1]],
],
[
...[0.62, 0.54].map(d => [[-d, -0.42, 1], [d, -0.42, 1], [0, 0.55, 1]]),
...[1.25, 1.4].map(d => [[-d, 0, 1], [0, 0, 1], [d, 0, 1]]),
[[-2.14, 0, 1], [0, 0, 1], [2.14, 0, 1]],
[[-1.75, 0, 1], [-0.5, 0, 1], [1.62, 0, 1]],
...[[0.72, 0.42], [0.78, 0.52]].map(([b, a]) => {
const B = nest1(b, 0, 0, 1);
return [nest1(a, B[0], B[1], b), B, [0, 0, 1]];
}),
...[0.44, 0.4].map(r => [[-0.48, 0.12, r], [0.48, 0.12, r], [0, 0, 1]]),
...[0.24, 0.3].map(d => [[-d, 0.12, 0.58], [d, 0.12, 0.58], [0, 0, 1]]),
[nest1(0.62, -1.1, 0, 1), [-1.1, 0, 1], [1.1, 0, 1]],
[[-1.02, 0.14, 0.54], [-0.66, 0, 1], [0.66, 0, 1]],
[[-0.42, 0.16, 0.62], [-0.6, 0, 1], [0.64, 0, 1]],
[[0, 0.06, 0.48], [-0.44, 0, 1], [0.44, 0, 1]],
],
],
TURN = [null, [[0]], [[0, 1], [1, 0]], [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 1, 0], [1, 2, 0], [2, 0, 1]]],
into = (c, x, y) => c.r - Math.sqrt(((x - c.x) / c.s) ** 2 + (y - c.y) ** 2),
maskAt = (C, x, y) => C.reduce((m, c, i) => m | (into(c, x, y) > 0 ? 1 << i : 0), 0),
fits = (C, m, x, y, w, h, pad = 7) =>
C.every((c, i) =>
m & (1 << i)
? [-1, 1].every(a => [-1, 1].every(b => into(c, x + (a * w) / 2, y + (b * h) / 2) > pad))
: into(c, clamp(c.x, x - w / 2, x + w / 2), clamp(c.y, y - h / 2, y + h / 2)) < -pad,
),
solved = new Map();
const solve = (g, who, prev) => {
const key = JSON.stringify([g.names, g.items, who, g.w, g.h, g.count, prev && prev.key]);
if (solved.has(key)) return solved.get(key);
const n = g.names.length,
[W, H, cy] = [g.w - 16, g.h - g.top - g.foot - 50, (g.top - g.foot) / 2],
size = (k, f) => [wide(g.items[k], f) + 26, f * 1.55],
num0 = Array(1 << n).fill(0),
need = Array(1 << n).fill(0);
who.forEach((m, k) => {
const [w, h] = size(k, 30);
num0[m]++;
need[m] += (w + 16) * (h + 14) * 1.7;
});
const rows = (m, f, j) => {
const cols = num0[m] > 6 ? 3 : num0[m] > 3 ? 2 : 1,
w = Math.max(...who.map((x, k) => (x === m ? size(k, f)[0] : 0))) + 12,
deep = Math.ceil(num0[m] / cols) + (g.count && m ? 0.7 : 0);
return [((j % cols) - (cols - 1) / 2) * w, (Math.floor(j / cols) - (deep - 1) / 2) * (f * 1.55 + 10)];
};
const spare = num0[0] ? 2 * Math.max(...who.map((m, k) => (m ? 0 : size(k, 28)[0] + 20))) : 0;
const tries = [];
MAPS[n].forEach((T, ti) =>
TURN[n].forEach((turn, pi) => {
const L = turn.map(i => T[i]),
x0 = Math.min(...L.map(c => c[0] - c[2])),
x1 = Math.max(...L.map(c => c[0] + c[2])),
y0 = Math.min(...L.map(c => c[1] - c[2])),
y1 = Math.max(...L.map(c => c[1] + c[2])),
k = Math.min((W - spare) / (x1 - x0) / 1.15, H / (y1 - y0), 270),
s = clamp((W - spare) / (x1 - x0) / k, 1.15, n > 2 ? 1.55 : 1.25),
C = L.map(c => ({ x: (c[0] - (x0 + x1) / 2) * k * s, y: cy + (c[1] - (y0 + y1) / 2) * k, r: c[2] * k, s })),
area = Array(1 << n).fill(0),
st = 22;
for (let x = -W / 2; x < W / 2; x += st) for (let y = cy - H / 2; y < cy + H / 2; y += st) area[maskAt(C, x, y)] += st * st;
let cost = ti * 0.004 + pi * 0.001;
for (let m = 1; m < 1 << n; m++) cost += num0[m] ? 2 * Math.max(0, 1 - area[m] / need[m]) + (area[m] ? 0 : 6) : (4 * area[m]) / (W * H);
if (prev) cost += C.reduce((s, c, i) => s + Math.hypot(c.x - prev.C[i].x, c.y - prev.C[i].y), 0) / n / 1500;
tries.push({ C, cost });
}),
);
let best = null;
for (const T of tries.sort((a, b) => a.cost - b.cost).slice(0, 5)) {
const { C } = T,
spots = Array.from({ length: 1 << n }, () => []),
pole = [];
for (let x = -W / 2 + 8; x < W / 2; x += 14)
for (let y = cy - H / 2 - 8; y < cy + H / 2 + 8; y += 12) {
const m = maskAt(C, x, y),
d = Math.min(...C.map(c => Math.abs(into(c, x, y))), m ? 1e9 : W / 2 - Math.abs(x) + 40, m ? 1e9 : H / 2 - Math.abs(y - cy) + 40);
spots[m].push([x, y]);
if (!pole[m] || d > pole[m][2]) pole[m] = [x, y, d];
}
const busy = [],
hit = (b, w, h, gap) => busy.some(p => Math.abs(p[0] - b[0]) < (p[2] + w) / 2 + gap && Math.abs(p[1] - b[1]) < (p[3] + h) / 2 + gap);
const lab = C.map((c, i) => {
const w = wide(g.names[i], 32) + 20;
let b = null;
[-90, -115, -65, -140, -40, -155, -25, 90, 120, 60].forEach((d, j) => {
const x = c.x + c.r * c.s * Math.cos((d * Math.PI) / 180),
y = c.y + c.r * Math.sin((d * Math.PI) / 180);
let s = j + (Math.abs(x) + w / 2 > g.w / 2 ? 30 : 0) + (hit([x, y], w, 40, 8) ? 50 : 0);
C.forEach((o, k) => {
if (k === i) return;
const near = into(o, clamp(o.x, x - w / 2, x + w / 2), clamp(o.y, y - 20, y + 20)),
far = Math.min(...[-1, 1].flatMap(a => [-1, 1].map(e => into(o, x + (a * w) / 2, y + e * 20))));
if (near > -6 && far < 6) s += 20;
else if (near > 0 && who.some(m => m & (1 << i) && !(m & (1 << k)))) s += 14;
});
if (!b || s < b[4]) b = [x, y, w, 40, s];
});
busy.push(b);
return b;
});
const held = busy.slice();
let left = 1e9,
fs,
at,
tags;
for (const [f, ge] of [[30, " 个"], [27, " 个"], [24, " 个"], [27, ""], [24, ""]]) {
busy.splice(0, busy.length, ...held);
let miss = 0;
const nth = num0.map(() => 0),
seat = (m, w, h, ox, oy, pad, gap) => {
let b = null;
for (const [x, y] of spots[m]) {
const s = Math.hypot((x - ox) / 1.3, y - oy);
if ((!b || s < b[2]) && fits(C, m, x, y, w, h, pad) && Math.abs(x) + w / 2 < g.w / 2 - 4 && !hit([x, y], w, h, gap)) b = [x, y, s];
}
if (b) busy.push([b[0], b[1], w, h]);
return b;
};
const P = who.map((m, k) => {
const [w, h] = size(k, f),
p = pole[m] || [C[0].x, C[0].y],
d = rows(m, f, nth[m]++),
b = seat(m, w, h, p[0] + d[0], p[1] + d[1], 7, 9);
if (!b) miss++;
return b ? b.slice(0, 2) : [p[0] + d[0], p[1] + d[1]];
});
const T = pole.map((p, m) => {
if (!p || !m || (num0[m] && !g.count) || (!num0[m] && p[2] < 20)) return null;
const b = seat(m, num0[m] && ge ? 58 : 34, 30, p[0], p[1] - (num0[m] ? rows(m, f, 0)[1] - 8 : 0), 4, 3);
if (!b && num0[m]) miss += 0.1;
return b && { x: b[0], y: b[1], t: num0[m] ? num0[m] + ge : "空", n: num0[m] };
});
if (miss < left) [left, fs, at, tags] = [miss, f, P, T];
if (!miss) break;
}
const S = { key, who, C, at, fs, lab, tags, pole, num: num0, miss: left, cost: T.cost + left * 5 };
if (!best || S.cost < best.cost - 0.02) best = S;
if (!left) break;
}
solved.set(key, best);
return best;
};
const choose = (src, names) => {
const OP = { "&": "&", "＆": "&", "∩": "&", 且: "&", "|": "|", "｜": "|", "∪": "|", 或: "|", "-": "-", "－": "-", "!": "!", "！": "!", 非: "!", "(": "(", "（": "(", ")": ")", "）": ")" },
long = names.map((n, i) => [n, i]).sort((a, b) => b[0].length - a[0].length),
L = [];
let s = String(src || "").trim();
if (!s || s === "无") return null;
while (s) {
const nm = long.find(([n]) => s.startsWith(n));
if (nm) L.push(nm[1]);
else if (OP[s[0]]) L.push(OP[s[0]]);
else return { bad: s.split(/[\s&|!()（）]/)[0] || s[0] };
s = s.slice(nm ? nm[0].length : 1).trim();
}
let i = 0;
const one = () => {
const x = L[i++];
if (x === "!") {
const a = one();
return m => !a(m);
}
if (x === "(") {
const a = or();
if (L[i++] !== ")") throw 0;
return a;
}
if (typeof x !== "number") throw 0;
return m => !!(m & (1 << x));
},
and = () => {
let a = one();
while (L[i] === "&" || L[i] === "-") {
const minus = L[i++] === "-",
b = one(),
c = a;
a = m => c(m) && b(m) !== minus;
}
return a;
},
or = () => {
let a = and();
while (L[i] === "|") {
i++;
const b = and(),
c = a;
a = m => c(m) || b(m);
}
return a;
};
try {
const f = or();
if (i < L.length) throw 0;
const word = { "&": "且", "|": "或", "-": "去掉", "!": "非", "(": "（", ")": "）" };
return { on: [...Array(1 << names.length).keys()].filter(f), say: L.map(x => (typeof x === "number" ? names[x] : word[x])).join(" ").replace(/ ?（ ?| ）/g, x => x.trim()) };
} catch (e) {
return { bad: String(src) };
}
};
const OUT = "外面",
bitsOf = (v, names) => {
const L = String(v).split(/[+、,，]/).map(x => x.trim()).filter(x => x && x !== OUT && x !== "无");
return { m: L.reduce((m, x) => m | (names.includes(x) ? 1 << names.indexOf(x) : 0), 0), bad: L.find(x => !names.includes(x)) };
};
part("sets", {
glow: true,
z: 1,
grow: 1.2,
pace: { pick: 1.1 },
inline: { w: 700, h: 500 },
make(s) {
const src = s.sets && typeof s.sets === "object" ? s.sets : {},
names = Object.keys(src).slice(0, 3),
lists = names.map(n => [].concat(src[n] || []).map(String)),
items = [...new Set(lists.flat().concat([].concat(s.out || []).map(String)))],
props = { pick: s.pick || "" };
if (!names.length) names.push("还没写圈");
for (const n of names) props[n + ".on"] = 1;
for (const x of items) props[x] = names.filter((_, i) => (lists[i] || []).includes(x)).join("+") || OUT;
return { w: s.w || 1160, h: s.h || 640, fs: 24, names, items, count: !!s.count, top: s.t ? 60 : 8, foot: 62, read: (() => {
const R = (Array.isArray(s.read) ? s.read : names.length === 2 ? names : []).map(x => names.indexOf(x));
return R.length === 2 && R.every(i => i >= 0) ? R : null;
})(), props };
},
prepare(o) {
const g = o.g,
K = g.items.map(x => o.tr[x].k),
who = K.map(k => bitsOf(k[0].to, g.names).m),
S0 = solve(g, who.slice(), null),
all = K.flatMap((k, i) => k.slice(1).map(s => ({ i, a: s.a, b: s.b, m: bitsOf(s.to, g.names).m }))).sort((p, q) => p.a - q.a),
ev = [];
let S = S0;
all.forEach((e, j) => {
const same = ev.length && e.a - ev[ev.length - 1].a < 0.02 ? ev[ev.length - 1] : null;
if (who[e.i] === e.m && !same) return;
who[e.i] = e.m;
const last = same || { a: e.a, b: e.b, was: S };
S = last.S = solve(g, who.slice(), last.was);
last.b = Math.max(last.b, e.b);
if (!same) ev.push(last);
});
return { S0, ev };
},
now(o, t) {
const M = o.sim || (o.pre = o.pre || { S0: solve(o.g, o.g.items.map(x => bitsOf(o.tr[x].k[0].to, o.g.names).m), null), ev: [] });
let { C, at, lab } = M.S0,
fs = M.S0.fs,
S = M.S0,
was = S,
u = 1;
const mix = (a, b, u) => a.map((p, i) => (Array.isArray(p) ? [lerp(p[0], b[i][0], u), lerp(p[1], b[i][1], u), b[i][2]] : { x: lerp(p.x, b[i].x, u), y: lerp(p.y, b[i].y, u), r: lerp(p.r, b[i].r, u), s: lerp(p.s, b[i].s, u) }));
for (const e of M.ev) {
if (e.a > t) break;
u = sm((t - e.a) / (e.b - e.a || 1e-3));
was = S;
C = mix(C, e.S.C, u);
lab = mix(lab, e.S.lab, u);
at = mix(at, e.S.at, u).map((p, i) => (was.who[i] === e.S.who[i] ? p : [p[0], p[1] - Math.sin(Math.PI * u) * 34]));
fs = lerp(fs, e.S.fs, u);
S = e.S;
}
return { C, at, lab, fs, S, was, u };
},
hears: s => {
const g = LE.parts.sets.make(s),
[a, b] = g.names;
return g.names.concat(g.items).map(x => [x, x]).concat(g.names.length === 2 ? [["交集", `${a}&${b}`], ["重叠", `${a}&${b}`], ["并集", `${a}|${b}`]] : []);
},
spots: o => o.g.names.concat(o.g.items),
lights: (o, p) => (p === "pick" ? null : undefined),
box(o, key, t) {
const g = o.g,
i = g.names.indexOf(key),
j = g.items.indexOf(key),
N = this.now(o, t);
if (i >= 0) return { x: N.C[i].x, y: N.C[i].y, w: N.C[i].r * 2 * N.C[i].s, h: N.C[i].r * 2 };
if (j >= 0) return { x: N.at[j][0], y: N.at[j][1], w: wide(key, N.fs) + 26, h: N.fs * 1.55 };
const K = /[&|!（(\-且或非]/.test(key) && choose(key, g.names);
if (!K || K.bad) return null;
const P = K.on.filter(m => m && N.S.pole[m] && N.S.pole[m][2] > 8).map(m => ({ x: N.S.pole[m][0], y: N.S.pole[m][1], w: 150, h: 120 }));
return P.length ? LE.union(P) : { x: 0, y: 0, w: g.w, h: g.h };
},
paint(q, g, C, m, col, al, k = 1, out = false) {
const c = q.c,
big = [-g.w / 2 + 4, -g.h / 2 + g.top - 2, g.w - 8, g.h - g.top - g.foot + 4],
ins = C.filter((_, i) => m & (1 << i)),
x0 = ins.length ? Math.max(...ins.map(c => c.x - c.r * c.s)) : big[0],
x1 = ins.length ? Math.min(...ins.map(c => c.x + c.r * c.s)) : big[0] + big[2],
x = lerp(x0, x1, k);
if (al <= 0 || x1 <= x0) return;
c.save();
C.forEach((e, i) => {
c.beginPath();
if (!(m & (1 << i))) c.rect(...big);
c.ellipse(e.x, e.y, Math.max(0, e.r * e.s), Math.max(0, e.r), 0, 0, Math.PI * 2);
c.clip("evenodd");
});
c.globalAlpha *= al;
c.fillStyle = col;
out ? c.fillRect(x, big[1], x1 - x, big[3]) : c.fillRect(x0, big[1], x - x0, big[3]);
c.restore();
},
rule(g, S) {
const R = g.read;
if (!R) return "";
const [a, b] = R,
[A, B] = [1 << a, 1 << b],
has = f => S.who.findIndex(f),
both = has(m => m & A && m & B),
[oa, ob] = [has(m => m & A && !(m & B)), has(m => m & B && !(m & A))],
[x, y] = [`“${g.names[a]}”`, `“${g.names[b]}”`],
sub = (x, y, i) => `在${x}里，就一定在${y}里；反过来不一定，${g.items[i]}就是反例`;
if (both < 0) return oa < 0 || ob < 0 ? "" : `在${x}里，就一定不在${y}里`;
if (oa < 0 && ob < 0) return "两个圈一模一样：在一个里，就一定在另一个里";
if (oa < 0) return sub(x, y, ob);
if (ob < 0) return sub(y, x, oa);
return `谁也推不出谁：${g.items[oa]}只在${x}里，${g.items[ob]}只在${y}里`;
},
draw(q, o, t, a) {
const g = o.g,
{ C, at, lab, fs, S, was, u } = this.now(o, t),
n = C.length,
on = g.names.map(k => V(o, k + ".on", t)),
pk = o.tr.pick.mix(t),
pu = sm(pk.u),
[K0, K1] = [choose(pk.from, g.names), choose(pk.to, g.names)].map(k => (k && !k.bad ? k : null)),
picked = m => Math.max(K0 && K0.on.includes(m) ? 1 - pu : 0, K1 && K1.on.includes(m) ? pu : 0, K0 && K1 && K0.on.includes(m) && K1.on.includes(m) ? 1 : 0),
any = Math.max(K0 ? 1 - pu : 0, K1 ? pu : 0),
f = clamp(a * 2.4 - 1.2),
wash = q.col("key"),
uni = Math.max(S.num[0] ? 0.7 : 0, picked(0));
kit.title(q, o, 0, -g.h / 2 + 24, t, a);
if (uni > 0) q.line(Pen.rect(0, (g.top - g.foot) / 2, g.w - 6, g.h - g.top - g.foot + 6, 5), { c: "mute", w: 3, close: true, p: ease.io(a), a: uni, seed: 4 });
C.forEach((c, i) => {
const h = LE.hot(o, t, g.names[i]),
pts = Pen.oval(c.x, c.y, c.r * c.s, c.r),
p = ease.io(clamp(a * 1.7 - i * 0.2));
q.fill(pts, { c: "card", a: clamp(p * 2 - 1) * on[i] * 0.55 });
q.fill(pts, { c: q.col("ink", "soft"), a: clamp(p * 2 - 1) * on[i] * 0.45 });
if (h.u > 0) q.fill(pts, { c: q.col(h.c, "soft"), a: h.u * on[i] * 0.8 * (1 - any) });
});
for (let m = 0; m < 1 << n; m++) {
const [x, y] = [K0 && K0.on.includes(m), K1 && K1.on.includes(m)];
if (x && y) this.paint(q, g, C, m, wash, 0.42 * f);
else if (y) this.paint(q, g, C, m, wash, 0.42 * f, pu);
else if (x && pu < 1) this.paint(q, g, C, m, wash, 0.42 * f, pu, true);
}
for (const [k, L] of o.lamps || []) {
const v = L.lit.at(t),
K = v > 0 && !g.names.includes(k) && !g.items.includes(k) && choose(k, g.names);
if (K && K.on) for (const m of K.on) if (m) this.paint(q, g, C, m, q.col(L.hue.at(t)), 0.4 * v * f);
}
C.forEach((c, i) => {
const h = LE.hot(o, t, g.names[i]);
q.line(Pen.oval(c.x, c.y, c.r * c.s, c.r), { c: tone(h), w: h.u > 0.4 ? 6.5 : 5, close: true, p: ease.io(clamp(a * 1.7 - i * 0.2)), seed: i + 2, a: on[i], rough: 0.9 });
});
for (const [M, al] of u < 1 ? [[was, 1 - 2 * u], [S, 2 * u - 1]] : [[S, 1]])
for (const k of M.tags) if (k && al > 0) q.text(k.t, k.x, k.y, { s: 24, wt: k.n ? 800 : 600, c: "mute", a: al * f });
g.items.forEach((x, i) => {
const [X, Y] = at[i],
h = LE.hot(o, t, x),
v = lerp(picked(was.who[i]), picked(S.who[i]), u),
c = h.u > 0.4 ? h.c : v > 0.5 ? "key" : null,
al = lerp(1, 0.45, any * (1 - v) * (1 - h.u)),
p = clamp(a * 2.6 - 1.1 - (i / g.items.length) * 0.5),
r = Pen.rect(X, Y, wide(x, fs) + 26, fs * 1.55, 11);
if (p <= 0) return;
q.fill(r, { c: "card", a: p * al });
if (c) q.fill(r, { c: q.col(c, "soft"), a: Math.max(h.u, v) * p });
q.line(r, { c: c || "mute", w: c ? 4.5 : 2.6, close: true, p, seed: i + 5, a: al });
q.text(x, X, Y, { s: fs, wt: 650, c: c || "ink", p, a: al });
});
lab.forEach((b, i) => {
const h = LE.hot(o, t, g.names[i]),
w = wide(g.names[i], 32) + 20;
q.fill(Pen.rect(b[0], b[1], w, 40, 8), { c: q.th.bg0, a: f * on[i] });
q.text(g.names[i], b[0], b[1], { s: 32, wt: 850, c: tone(h), p: f, a: on[i] });
});
const line = (K, M) => {
if (!K) return this.rule(g, M);
const L = g.items.filter((_, i) => K.on.includes(M.who[i]));
return `${K.say}：${g.items.length} 个里有 ${L.length} 个`;
},
put = (s, al, c) => s && al > 0 && q.text(s, 0, g.h / 2 - 28, { s: fit(s, 30, g.w - 20, 24), wt: 750, c, a: al * f, max: g.w - 10, lh: 1.15 }),
[s0, s1] = [line(K0, u < 1 ? was : S), line(K1, S)],
both = Math.min(pk.u < 1 ? pu : 1, u);
if (s0 === s1 || both >= 1) put(s1, 1, K1 ? "key" : "ink");
else both < 0.5 ? put(s0, 1 - 2 * both, K0 ? "key" : "ink") : put(s1, 2 * both - 1, K1 ? "key" : "ink");
},
check(o, say) {
const g = o.g,
src = o.spec.sets,
N = src && typeof src === "object" && !Array.isArray(src) ? Object.keys(src) : [];
if (!N.length) return say("error", '没写有哪几个圈：写成 "sets": { "会飞": ["麻雀", "蝙蝠"], "鸟": ["麻雀", "企鹅"] }');
if (N.length > 3) say("error", `写了 ${N.length} 个圈，最多画三个：再多就看不出谁和谁有重叠`);
for (const n of N) if (!Array.isArray(src[n])) say("error", `“${n}”后面要写它里面有谁："${n}": ["麻雀", "老鹰"]`);
named(N, say, "圈");
named(g.items.concat(g.names), say, "东西或圈", /[\s.]/);
for (const x of g.items)
for (const v of turns(o, x)) {
const b = bitsOf(v, g.names).bad;
if (b != null) say("error", `“${x}”要去“${b}”，可没有这个圈：写 图.${x} ${g.names.slice(0, 2).join("+")}，或者 图.${x} ${OUT}`);
}
for (const v of turns(o, "pick")) {
const K = choose(v, g.names);
if (K && K.bad) say("error", `pick 写的“${v}”看不懂${g.names.includes(K.bad) || K.bad === v ? "" : `，“${K.bad}”不是圈的名字`}：用圈的名字加 & | - ! ( )，像 ${g.names.slice(0, 2).join(" & ")}`);
}
if (o.spec.read && !g.read) say("error", `read 要写两个圈的名字：["${g.names.slice(0, 2).join('", "')}"]`);
if ([o.sim.S0, ...o.sim.ev.map(e => e.S)].some(S => S.miss >= 1)) say("warn", "东西太多或者名字太长，有一块放不下、叠在一起了：每块留一两个有代表的，名字写短");
},
reads(o, t) {
const g = o.g,
{ S } = this.now(o, t),
K = choose(o.tr.pick.at(t), g.names);
return Object.assign({ 涂了几个: K && K.on ? g.items.filter((_, j) => K.on.includes(S.who[j])).length : 0 }, Object.fromEntries(g.names.map((k, i) => [k + ".几个", g.items.filter((_, j) => S.who[j] & (1 << i)).length])));
},
tell(o, t) {
const g = o.g,
{ S } = this.now(o, t),
K = choose(o.tr.pick.at(t), g.names);
return g.names.map((k, i) => `“${k}”里有 ${g.items.filter((_, j) => S.who[j] & (1 << i)).join("、") || "空的"}`).join("；") + (K && K.on ? `。涂上的是 ${K.say}：${g.items.filter((_, j) => K.on.includes(S.who[j])).join("、") || "一个都没有"}` : "");
},
});
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step, Pen, part, kit } = LE;
const V = (o, n, t) => o.tr[n].at(t);
const isNum = v => typeof v === "number" && isFinite(v);
const sum = L => L.reduce((a, b) => a + b, 0);
const ent = v => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : []);
const HUES = ["ink", "flow", "mute", "ok", "bad", "key"];
const once = (o, k, f) => ((o.memo = o.memo || {})[k] = o.memo[k] || f());
const topOf = s => (s.t ? 52 : 6);
const spread = (want, sep, lo = -1e9, hi = 1e9) => {
const off = [0],
L = [];
sep.forEach((d, i) => off.push(off[i] + d));
want.forEach((w, i) => {
let b = { v: w - off[i], n: 1 };
while (L.length && L[L.length - 1].v > b.v) {
const c = L.pop();
b = { v: (c.v * c.n + b.v * b.n) / (c.n + b.n), n: c.n + b.n };
}
L.push(b);
});
const top = Math.max(lo, hi - off[off.length - 1]);
return L.flatMap(b => Array(b.n).fill(clamp(b.v, lo, top))).map((v, i) => v + off[i]);
};
const queue = (L, gap, lo, hi) => {
L.forEach((p, i) => p.k == null && (p.a = Math.min(p.a, ...L.slice(0, i).map(q => (q.a > 0.05 ? step(0.5, 5, Math.abs(p.v - q.v)) : 1)))));
const S = L.filter(p => p.a > 0.01).sort((p, q) => (p.k == null ? p.v - q.v : p.k - q.k)),
at = spread(S.map(p => p.v), S.slice(1).map((p, i) => gap(S[i], p) * Math.min(p.a, S[i].a)), lo, hi);
S.forEach((p, i) => (p.at = at[i]));
return S;
};
const states = (o, film, max = 16) => {
const T = new Set([-1]),
out = [],
seen = new Set(),
add = f => {
const k = Object.keys(o.tr).filter(n => !["appear", "tint", "t"].includes(n)).map(n => f(n)).join();
if (!seen.has(k) && out.length < max) (seen.add(k), out.push(f));
};
const up = [o];
for (const q of up) {
for (const n in q.tr) for (const s of q.tr[n].k) if (s.b > 0 && (q === o || !/^(appear|lit|ink|hue|out)$/.test(n))) T.add(s.b);
for (const f of film.feeds || []) if (f.to === q && !up.includes(f.from)) up.push(f.from);
}
[...T].sort((a, b) => a - b).forEach(t => add(n => V(o, n, t)));
for (const k of film.order) {
const ds = (k.drives || []).filter(d => d.o === o);
if (ds.length)
for (const v of k.g.pills ? k.g.pills.map((_, i) => i) : [k.g.a, (k.g.a + k.g.b) / 2, k.g.b])
add(n => ((ds.find(d => d.prop === n) || {}).f || (() => V(o, n, -1)))(v));
}
return out;
};
const driven = (o, film, n) => !!o.tr[n].fed || film.order.some(k => (k.drives || []).some(d => d.o === o && d.prop === n));
const rewind = (o, film, n, from) => {
const k = o.tr[n].k;
if (k.length < 2 || isNum(o.spec[n]) || driven(o, film, n)) return;
k[0].from = k[0].to = k[1].from = from;
};
const names = (say, L, no) => {
L.forEach((n, i) => {
if (/[\s.,，、+@>]/.test(n)) say("error", `名字“${n}”里不能有空格、点、逗号、加号和 @，不然动作和算式里点不到它`);
else if (no.test(n)) say("error", `名字“${n}”引擎自己要用，换一个`);
if (L.indexOf(n) < i) say("error", `“${n}”用了两次，换一个名字`);
});
};
const strange = (o, say, ok) => {
const L = ok.split(" ").concat("is t at at2 size z w h free tint colors".split(" "));
for (const k in o.spec) if (k[0] !== "_" && !L.includes(k) && !o.tr[k]) say("error", `没有 ${k} 这个字段。能写的有：${ok}`);
for (const [n, c] of ent(o.spec.colors)) if (!HUES.includes(c)) say("error", `colors 里 ${n} 写的是 ${c}：颜色只有 ${HUES.join(" ")}`);
};
const near = (n, L) => L.map(m => [m, [...m].filter(c => n.includes(c)).length / Math.max(m.length, n.length)]).sort((a, b) => b[1] - a[1]).filter(x => x[1] >= 0.5).map(x => x[0])[0];
const hatch = (q, pts, c, a, gap = 17) => {
if (a <= 0 || pts.length < 3) return;
q.fill(pts, { c: q.col(c, "soft"), a: 0.8 * a });
const g = q.c,
xs = pts.map(p => p[0]),
ys = pts.map(p => p[1]),
[l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
g.save();
g.beginPath();
pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
g.closePath();
g.clip();
for (let x = Math.floor((l - (b - t)) / gap) * gap; x < r; x += gap) q.line([[x, b], [x + (b - t) / 2, (b + t) / 2], [x + b - t, t]], { c, w: 2, a: 0.32 * a, rough: 1, seed: (Math.round(x / gap) & 31) + 3 });
g.restore();
};
const FN = "sqrt|exp|log|sin|cos|abs|min|max|pow|acos|asin|atan|tan|tanh|round|floor|sign",
KEPT = new RegExp(`^(x|y|w|h|z|t|e|pi|at|is|draw|scan|sweep|read|unit|ticks|appear|scale|tint|size|free|${FN})$`),
latin = /^\w+$/;
const read = (src, who, side = "y") => {
const out = { uses: new Set(), bad: null, spot: null, f: () => NaN };
if (isNum(src)) return Object.assign(out, { f: () => src });
const s = String(src == null ? "" : src).replace(/×/g, "*").replace(/÷/g, "/").replace(/[−－]/g, "-").replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, ""),
list = [...who.keys()].sort((a, b) => b.length - a.length),
get = [],
put = f => (code += `_${get.push(f) - 1}_`),
fail = m => (out.bad = out.bad || m),
all = () => `能用的名字有：${["x", ...who.keys()].join("、")}`;
let code = "",
i = 0;
if (!s) fail("是空的");
while (i < s.length && !out.bad) {
const rest = s.slice(i),
n = list.find(n => rest.startsWith(n) && !(latin.test(n) && (/\w/.test(s[i - 1] || "") || /\w/.test(rest[n.length] || ""))));
if (!n) {
const w = (rest.match(/^[A-Za-z_]\w*|^[\u4e00-\u9fa5]+/) || [])[0];
if (w && !(latin.test(w) && (w === "x" || w === "e" || w === "pi" || new RegExp(`^(${FN})$`).test(w)))) fail(`里的“${w}”引擎不认识。${all()}`);
code += w || s[i];
i += w ? w.length : 1;
continue;
}
const K = who.get(n);
i += n.length;
out.uses.add(n);
if (K.kind === "param") put(E => E.p[n]);
else if (K.kind === "level") put(E => K.r.f(E, E.scan));
else if (K.kind === "point") {
const m = s.slice(i).match(/^([2-9])?(?:\.([xy])(?!\w))?/),
k = m[1] ? +m[1] - 1 : 0,
at = (E, d) => (spotsOf(E, K)[k] || {})[d];
i += m[0].length;
out.spot = out.spot || (E => at(E, "x"));
put(E => at(E, m[2] || side));
} else {
const m = s.slice(i).match(/^@(max|min|\d*\.?\d+|[A-Za-z_]\w*|[\u4e00-\u9fa5]+)/);
if (!m) {
if (s[i] === "@" || s[i] === ".") fail(`里“${n}”后面写错了：要么只写 ${n}，要么写 ${n}@max、${n}@min、${n}@横轴上的数`);
if (side === "x") fail(`里的“${n}”是一整条线，说不出在横轴哪一处：写 ${n}@max 这样的一点，或者写交点的名字`);
put((E, x) => K.f(E, x));
continue;
}
i += m[0].length;
const w = m[1],
P = who.get(w);
if (/^max|min$/.test(w)) {
out.spot = out.spot || (E => peak(E, K, w).x);
put(E => peak(E, K, w)[side]);
continue;
}
if (w !== "x" && !isNum(+w) && !(P && P.kind === "param")) fail(`里“${n}@${w}”的 ${w} 要是一个数、x，或者 params 里的字母`);
const v = E => (w === "x" ? E.scan : isNum(+w) ? +w : E.p[w]);
out.spot = out.spot || v;
put(E => (side === "x" ? v(E) : K.f(E, v(E))));
}
}
const bare = code.replace(new RegExp(`(^|[^\\w])(${FN})\\(`, "g"), "$1(");
if (!out.bad && /[\w)]\(|\)[\w]|__|(^|[^\w.])[\d.]+[A-Za-z_]/.test(bare)) fail("少了乘号：2x 要写成 2*x，3(x+1) 要写成 3*(x+1)");
if (!out.bad && code.split("(").length !== code.split(")").length) fail("左右括号对不上");
if (!out.bad)
try {
const g = LE.parseExpr(code.replace(/(^|[(,*+])-(?=[\w(.])/g, "$1-1*")),
env = {};
out.f = (E, x) => {
const L = get.map(f => f(E, x));
env.x = x;
for (let k = 0; k < L.length; k++) env[`_${k}_`] = L[k];
return g(env);
};
} catch (e) {
fail("看不懂。能用 + - * / ^ ( ) 和 sqrt exp log sin cos abs min max pi");
}
return out;
};
const smooth = P => {
const n = P.length,
d = P.slice(1).map((p, i) => (p[1] - P[i][1]) / (p[0] - P[i][0])),
m = P.map((_, i) => (!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
return x => {
if (n < 2 || x < P[0][0] - 1e-9 || x > P[n - 1][0] + 1e-9) return NaN;
let i = 0;
while (i < n - 2 && x > P[i + 1][0]) i++;
const h = P[i + 1][0] - P[i][0],
u = (x - P[i][0]) / h,
v = 1 - u;
return v * v * (1 + 2 * u) * P[i][1] + u * v * v * h * m[i] + u * u * (3 - 2 * u) * P[i + 1][1] - u * u * v * h * m[i + 1];
};
};
const world = (g, val) => {
const E = { x0: g.x[1], x1: g.x[2], h: g.y[2] - g.y[1], p: {}, scan: val("x"), memo: new Map() };
for (const n of g.params) E.p[n] = val(n);
E.p.sweep = val("x.on");
return E;
};
const peak = (E, L, how) => {
const k = L.name + "@" + how;
if (E.memo.has(k)) return E.memo.get(k);
const s = how === "max" ? 1 : -1,
f = x => (isNum(L.f(E, x)) ? s * L.f(E, x) : -Infinity),
dx = (E.x1 - E.x0) / 200;
let b = E.x0;
for (let i = 1; i <= 200; i++) if (f(E.x0 + i * dx) > f(b) + 1e-12) b = E.x0 + i * dx;
let [l, r] = [Math.max(E.x0, b - dx), Math.min(E.x1, b + dx)];
for (let i = 0; i < 40; i++) {
const [p, q] = [lerp(l, r, 0.4), lerp(l, r, 0.6)];
f(p) < f(q) ? (l = p) : (r = q);
}
const x = f((l + r) / 2) > f(b) ? (l + r) / 2 : b;
E.memo.set(k, { x, y: L.f(E, x) });
return E.memo.get(k);
};
const spotsOf = (E, P) => {
if (E.memo.has(P.name)) return E.memo.get(P.name);
E.memo.set(P.name, []);
let out = [];
if (P.at) out = [{ x: P.at[0].f(E, E.scan), y: P.at[1].f(E, E.scan) }].filter(p => isNum(p.x) && isNum(p.y));
else {
const d = x => P.of[0].f(E, x) - P.of[1].f(E, x),
N = 240;
let a = E.x0,
u = d(a),
was = 1;
const add = x => out.length < 9 && isNum(P.of[0].f(E, x)) && out.push({ x, y: P.of[0].f(E, x) });
for (let i = 1; i <= N; i++) {
const b = lerp(E.x0, E.x1, i / N),
v = d(b);
if (u === 0 && v !== 0 && was !== 0) add(a);
else if (u * v < 0) {
let [l, r] = [a, b];
for (let k = 0; k < 44; k++) {
const m = (l + r) / 2;
d(m) * u > 0 ? (l = m) : (r = m);
}
if (Math.abs(d((l + r) / 2)) < E.h * 0.01) add((l + r) / 2);
}
[a, u, was] = [b, v, u];
}
if (u === 0 && was !== 0) add(a);
}
E.memo.set(P.name, out);
return out;
};
const area = (E, F, n = 240, p = 1) => {
let [a, b] = [F.from.f(E, E.scan), F.to.f(E, E.scan)];
if (!isNum(a) || !isNum(b)) return null;
if (a > b) [a, b] = [b, a];
a = clamp(a, E.x0, E.x1);
b = lerp(a, clamp(b, E.x0, E.x1), p);
const up = [],
dn = [];
let A = 0,
mx = 0,
my = 0;
for (let i = 0; i <= n; i++) {
const x = lerp(a, b, i / n),
d = F.above.f(E, x),
u0 = F.under.f(E, x),
u = u0 > d ? u0 : isNum(d) ? d : 0,
h = u0 > d ? u0 - d : 0,
w = ((b - a) / n) * (i && i < n ? 1 : 0.5);
up.push([x, u]);
dn.push([x, isNum(d) ? d : u]);
A += h * w;
mx += h * w * x;
my += h * w * (u + d) * 0.5;
}
return { up, dn, A, a, b, c: A > 0 ? [mx / A, my / A] : [(a + b) / 2, up[n >> 1][1]] };
};
const SIZE = 28;
const box4 = (x, y, w, h) => ({ x, y, w, h });
const around = P => {
const xs = P.map(p => p[0]),
ys = P.map(p => p[1]),
[l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
return box4((l + r) / 2, (t + b) / 2, Math.max(24, r - l), Math.max(24, b - t));
};
part("curves", {
glow: true,
inline: { w: 700, h: 500 },
z: 1,
grow: 1.6,
pace: { draw: 2, x: 1.8 },
make(s) {
const w = s.w || 1200,
h = s.h || 640,
ax = v => (Array.isArray(v) && +v[2] > +v[1] ? [v[0], +v[1], +v[2], v[3]] : ["", 0, 10]),
[x, y] = [ax(s.x), ax(s.y)],
who = new Map(),
P = Object.fromEntries(ent(s.params).map(([n, v]) => [n, isNum(+v) ? +v : 0])),
pair = v => Array.isArray(v) && v.length === 2 && !Array.isArray(v[0]);
for (const n in P) who.set(n, { kind: "param" });
const raw = typeof s.lines === "string" ? [["", s.lines]] : s.lines ? ent(s.lines) : s.curve ? [["", s.curve]] : [];
const lines = raw.map(([name, v]) => {
const L = { kind: "line", name, src: v && v.sum ? v.sum.join("+") : v };
if (name) who.set(name, L);
return L;
});
const cross = Array.isArray(s.cross) ? (pair(s.cross) ? [["cross", s.cross]] : s.cross.map((c, i) => ["cross" + (i ? i + 1 : ""), c])) : ent(s.cross),
spots = [...cross.map(([name, v]) => ({ name, v, cross: true })), ...ent(s.points).map(([name, v]) => ({ name, v }))].map(p => Object.assign(p, { kind: "point", quiet: /^cross\d?$/.test(p.name) }));
for (const p of spots) who.set(p.name, p);
const levels = ent(s.levels).map(([name, src]) => ({ name, src, kind: "level" }));
for (const l of levels) who.set(l.name, l);
const bad = [],
R = (where, src, side) => {
const r = read(src, who, side);
if (r.bad) bad.push(`${where}“${src}”${r.bad}`);
return r;
};
for (const L of lines) {
if (Array.isArray(L.src)) {
L.pts = L.src.filter(p => Array.isArray(p) && isNum(p[0]) && isNum(p[1])).sort((a, b) => a[0] - b[0]).filter((p, i, A) => !i || p[0] > A[i - 1][0]);
if (L.pts.length < 2 || L.pts.length < L.src.length) bad.push(`线“${L.name}”的折点写错了：写成 [[横, 竖], [横, 竖], …]，横的从小到大，不能重复`);
const f = smooth(L.pts);
L.f = (E, v) => f(v);
L.uses = new Set();
} else {
const r = R(L.name ? `线“${L.name}”的算式` : "算式", L.src);
L.f = r.f;
L.uses = r.uses;
}
L.from = [...L.uses].filter(n => who.get(n).kind === "line");
}
const loops = (L, seen) => L.from.some(n => seen.includes(n) || loops(who.get(n), seen.concat(n)));
for (const L of lines) if (loops(L, [L.name])) (bad.push(`线“${L.name}”绕了一圈又用到它自己，算不出来`), (L.f = () => NaN), (L.from = []));
for (const p of spots) {
if (p.cross) {
if (!pair(p.v)) bad.push(`交点“${p.name}”要写两条线的名字，像 ["${(lines[0] || {}).name || "甲"}", "${(lines[1] || {}).name || "乙"}"]`);
p.of = (pair(p.v) ? p.v : [NaN, NaN]).map(v => R(`交点“${p.name}”里的`, v));
} else p.at = pair(p.v) ? [R(`点“${p.name}”的`, p.v[0], "x"), R(`点“${p.name}”的`, p.v[1])] : [R(`点“${p.name}”的`, p.v, "x"), R(`点“${p.name}”的`, p.v)];
}
for (const l of levels) l.r = R(`横线“${l.name}”的`, l.src);
const fills = ent(s.fill).map(([name, v]) => {
v = v || {};
if (v.under == null) bad.push(`“${name}”没写 under：涂的是哪条线底下？写成 { "under": "线名", "above": 0, "from": 0, "to": "交点名" }`);
const F = { name, v, unit: v.unit || "" };
for (const [k, side, or] of [["under", "y", 0], ["above", "y", y[1] < 0 ? 0 : y[1]], ["from", "x", x[1]], ["to", "x", x[2]]]) F[k] = R(`“${name}”的 ${k} `, v[k] == null ? or : v[k], side);
const own = ["under", "above"].filter(k => who.has(v[k]) && who.get(v[k]).kind === "line").map(k => v[k]);
F.own = own.length === 1 ? own[0] : null;
return F;
});
const gaps = ent(s.gap).map(([name, v]) => {
const [a, b] = Array.isArray(v) ? v : [(v || {}).from, (v || {}).to];
if (a == null || b == null) bad.push(`落差“${name}”要写从哪到哪，像 ["${(lines[0] || {}).name || "甲"}@0", "${(lines[0] || {}).name || "甲"}@max"]`);
const D = { name, a: R(`落差“${name}”的`, a == null ? 0 : a), b: R(`落差“${name}”的`, b == null ? 0 : b), x: v && !Array.isArray(v) && v.x != null ? R(`落差“${name}”的 x `, v.x, "x") : null };
if (!D.x && !D.a.spot && !D.b.spot && a != null && b != null) bad.push(`落差“${name}”说不出画在横轴哪一处：写成 { "from": …, "to": …, "x": 横轴上的数 }`);
return D;
});
const says = [],
tpl = typeof s.read === "string" ? s.read.replace(/\{([^{}]+?)(%?)\}/g, (_, e, pc) => `{${says.push({ r: e === "y" && lines[0] ? { f: (E, v) => lines[0].f(E, v) } : R("read 里的", e), pc }) - 1}}`) : null;
const main = lines.filter(L => L.from.length !== 1),
total = lines.find(L => L.from.length > 1),
rank = HUES.slice(total ? 1 : 0, 5);
main.filter(L => L !== total).forEach((L, i) => (L.hue = rank[i % rank.length]));
if (total) total.hue = "ink";
const C = s.colors || {},
hue = L => C[L.name] || L.hue || (L.from.length ? hue(who.get(L.from[0])) : "ink");
for (const L of lines) Object.assign(L, { hue: hue(L), dash: L.from.length === 1 && !L.pts ? [18, 12] : null });
for (const F of fills) F.hue = F.v.color || C[F.name] || (F.own ? who.get(F.own).hue : "mute");
const props = Object.assign({ draw: 1, x: isNum(s.scan) ? s.scan : x[1], "x.on": isNum(s.scan) ? 1 : 0 }, P);
for (const n of [...lines, ...spots, ...levels, ...fills, ...gaps]) if (n.name) props[n.name + ".on"] = 1;
const tick = s.ticks === false ? "" : s.ticks || "xy",
side = [...lines, ...levels].map(L => LE.measure(L.name, SIZE)),
num = tick.includes("y") ? Math.max(56, ...kit.ticks(y[1], y[2], 5).map(v => LE.measure(kit.num(v), 24))) : 10,
B = { x0: -w / 2 + num + 34, x1: w / 2 - Math.max(44, Math.min(w * 0.32, Math.max(0, ...side) + 24)), y0: h / 2 - (tick.includes("x") ? 90 : 60), y1: -h / 2 + topOf(s) + 62 };
const X = v => lerp(B.x0, B.x1, (v - x[1]) / (x[2] - x[1])),
Y = v => lerp(B.y0, B.y1, (v - y[1]) / (y[2] - y[1]));
return { w, h, fs: 24, x, y, B, X, Y, who, lines, spots, levels, fills, gaps, tpl, says, tick, bad, params: Object.keys(P), props };
},
path(g, E, L, u = 1, n = 150) {
const [lo, hi] = L.pts && L.pts.length > 1 ? [L.pts[0][0], L.pts[L.pts.length - 1][0]] : [E.x0, E.x1],
[, y0, y1] = g.y,
sd = LE.hash(L.name) % 97,
out = [],
px = (x, y) => [g.X(x), g.Y(y) + LE.wob(g.X(x) / 110, sd) * 2.4 * (x > lo && x < hi ? 1 : 0)],
ok = v => isNum(v) && v >= y0 - 1e-9 && v <= y1 + 1e-9;
let seg = null,
a = lo,
va = L.f(E, lo);
if (ok(va)) out.push((seg = [px(a, va)]));
for (let i = 1; i <= n && u > 0; i++) {
const b = lerp(lo, hi, (i / n) * u),
vb = L.f(E, b),
cut = (y0, x0, y, x) => {
const e = y > y1 ? y1 : g.y[1],
k = isNum(y) ? (e - y0) / (y - y0) : 0;
return px(lerp(x0, x, k), e);
};
if (ok(vb)) {
if (!seg) out.push((seg = isNum(va) ? [cut(vb, b, va, a)] : []));
seg.push(px(b, vb));
} else if (seg) {
if (!isNaN(vb)) seg.push(cut(va, a, vb, b));
seg = null;
}
[a, va] = [b, vb];
}
return out.filter(s => s.length > 1);
},
tailOf(g, E, L) {
const P = L.r ? [] : this.path(g, E, L, 1, 60).flat();
return L.r ? [g.B.x1, g.Y(L.r.f(E, E.scan)) || 0] : P[P.length - 1] || [g.B.x1, 0];
},
nameAt(g, E, L) {
const w = LE.measure(L.name, SIZE),
[x, y] = this.tailOf(g, E, L);
return { x: Math.min(x + 14, g.w / 2 - w - 2) + w / 2, y: clamp(y, g.B.y1 + 6, g.B.y0 - 14), w, h: 36 };
},
alone(g, E, on, L) {
const M = L.dash && g.who.get(L.from[0]),
d = i => Math.abs(g.Y(M.f(E, lerp(E.x0, E.x1, i / 8.3))) - g.Y(L.f(E, lerp(E.x0, E.x1, i / 8.3)))) || 0;
return M && on(M.name) > 0.05 ? step(3, 22, Math.max(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(d))) : 1;
},
poly(g, R) {
const y = v => g.Y(clamp(v, g.y[1], g.y[2]));
return R.up.map(p => [g.X(p[0]), y(p[1])]).concat(R.dn.map(p => [g.X(p[0]), y(p[1])]).reverse());
},
gapAt(g, E, D) {
const at = D => (D.x ? D.x.f(E, E.scan) : D.b.spot ? D.b.spot(E) : D.a.spot ? D.a.spot(E) : NaN),
y = v => g.Y(clamp(v, g.y[1], g.y[2])),
[a, b, x] = [D.a.f(E, E.scan), D.b.f(E, E.scan), at(D)];
if (![a, b, x].every(isNum)) return null;
const X = g.X(x),
busy = [...g.gaps.slice(0, g.gaps.indexOf(D)).map(at), ...(E.p.sweep > 0 ? [E.scan] : [])],
sa = D.a.spot ? g.X(D.a.spot(E)) : X;
return { x: X - 38 * sum(busy.map(v => 1 - step(10, 40, Math.abs(g.X(v) - X) || 0))), sa, sb: X, ya: y(a), yb: y(b), d: Math.abs(b - a) };
},
tags(o, E, val) {
const g = o.g,
L = [],
big = (g.x[2] - g.x[1]) * (g.y[2] - g.y[1]),
form = (...t) => t.map(t => ({ t, w: Math.max(...t.split("\n").map(x => LE.measure(x, SIZE))) + 14, h: t.split("\n").length * SIZE * 1.32 + 4 }));
for (const p of g.spots) {
const S = spotsOf(E, p);
if (!p.quiet) S.forEach((c, i) => L.push({ id: p.name + "#" + i, key: p.name, kind: "point", at: [g.X(c.x), g.Y(c.y)], forms: form(p.name + (S.length > 1 ? i + 1 : "")), a: val(p.name + ".on") * this.seen(g, c, S, i) * this.apart(g, E, val, p, c) }));
}
for (const D of g.gaps) {
const c = this.gapAt(g, E, D);
if (c) L.push({ id: D.name, key: D.name, kind: "gap", at: [c.x, (c.ya + c.yb) / 2], len: c.yb - c.ya, forms: form(`${D.name} ${kit.num(c.d)}${g.y[3] || ""}`, `${D.name}\n${kit.num(c.d)}${g.y[3] || ""}`), a: val(D.name + ".on") * step(8, 26, Math.abs(c.ya - c.yb)), hue: D.hue });
}
for (const F of g.fills) {
const R = area(E, F);
if (!R) continue;
const n = F.v.area === false ? "" : kit.num(R.A) + F.unit;
L.push({ id: F.name, key: F.name, kind: "fill", R, at: [g.X(R.c[0]), g.Y(clamp(R.c[1], g.y[1], g.y[2]))], forms: n ? form(`${F.name} ${n}`, `${F.name}\n${n}`) : form(F.name), a: val(F.name + ".on") * step(0.0008, 0.006, R.A / big), hue: F.hue });
}
return L;
},
seen(g, c, S, i) {
const u = (c.x - g.x[1]) / (g.x[2] - g.x[1]),
v = (c.y - g.y[1]) / (g.y[2] - g.y[1]);
return step(-0.01, 0.004, Math.min(u, 1 - u, v, 1 - v)) * Math.min(1, ...S.map((q, j) => (j === i ? 1 : step(0, 0.03, Math.abs(q.x - c.x) / (g.x[2] - g.x[1])))));
},
apart(g, E, val, p, c) {
let u = 1;
for (const q of g.spots) {
if (q === p) break;
for (const d of spotsOf(E, q)) if (val(q.name + ".on") > 0.05) u = Math.min(u, step(6, 34, Math.hypot(g.X(d.x) - g.X(c.x), g.Y(d.y) - g.Y(c.y))));
}
return u;
},
prepare(o, film) {
return once(o, "sim", () => {
const g = o.g,
B = g.B;
rewind(o, film, "draw", 0);
const X = o.tr.x,
On = o.tr["x.on"];
if (On.k.length === 1 && !isNum(o.spec.scan)) {
if (driven(o, film, "x")) On.k[0].from = On.k[0].to = 1;
else if (X.k.length > 1) On.put(X.k[1].a, 0.4, 1);
}
const S = states(o, film).map(val => {
const E = world(g, val),
pts = [];
for (const L of g.lines) if (val((L.name || "x") + ".on") > 0.5 || !L.name) for (const s of this.path(g, E, L, 1, 90)) pts.push(...s.map(p => [p[0], p[1], 1.4]));
for (const l of g.levels) if (val(l.name + ".on") > 0.5) for (let i = 0; i <= 40; i++) pts.push([lerp(B.x0, B.x1, i / 40), g.Y(l.r.f(E, E.scan)), 0.8]);
for (const p of g.spots)
if (val(p.name + ".on") > 0.5)
for (const c of spotsOf(E, p)) {
pts.push([g.X(c.x), g.Y(c.y), 9]);
for (let i = 1; i < 14; i++) pts.push([g.X(c.x), lerp(g.Y(c.y), B.y0, i / 14), 0.5], [lerp(g.X(c.x), B.x0, i / 14), g.Y(c.y), 0.5]);
}
for (const D of g.gaps) {
const c = val(D.name + ".on") > 0.5 && this.gapAt(g, E, D);
for (let i = 0; c && i <= 12; i++) pts.push([c.x, lerp(c.ya, c.yb, i / 12), 3]);
}
if (E.p.sweep > 0.5) for (const L of g.lines) for (let i = 0; i < 5; i++) pts.push([g.X(E.scan) + 4 + i * 16, g.Y(L.f(E, E.scan)), i ? 2 : 9]);
const tags = this.tags(o, E, val).filter(t => t.a > 0.4);
const put = [...g.lines, ...g.levels].filter(L => L.name && val(L.name + ".on") > 0.5).map(L => this.nameAt(g, E, L));
return { pts, tags, end: L => this.tailOf(g, E, L)[1], put, poly: tags.filter(t => t.R).map(t => [t.id, this.poly(g, t.R)]) };
});
const within = (P, x, y) => {
let c = false;
for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
return c;
};
const pick = {},
ids = ["point", "gap", "fill"].flatMap(k => [...new Set(S.flatMap(s => s.tags.filter(t => t.kind === k).map(t => t.id)))]),
turn = [0, 180, -90, 90, -35, 35, -145, 145].map(d => (d * Math.PI) / 180);
for (const id of ids) {
let best = null;
const kind = S.flatMap(s => s.tags).find(t => t.id === id).kind,
rs = { point: [20, 40, 70], gap: [12, 24, 44], fill: [50, 90, 140, 200, 260] }[kind],
ways = kind === "gap" ? rs.flatMap(r => [0, 0.2, -0.2, 0.34, -0.34].flatMap(v => [[0, r, v], [Math.PI, r, v]])) : (kind === "fill" ? [[0, 0, 0]] : []).concat(rs.flatMap(r => turn.map(d => [d, r, 0])));
for (const f of [0, 1])
for (const [d, r, v] of ways) {
let c = f * 0.4;
for (const s of S) {
const T = s.tags.find(t => t.id === id),
F = T && T.forms[Math.min(f, T.forms.length - 1)];
if (!T) continue;
const { x, y } = this.where(T, { d, r, f, v }),
[hw, hh] = [F.w / 2 + 4, F.h / 2 + 2];
c += (Math.max(0, B.x0 + 6 - x + hw) + Math.max(0, x + hw - B.x1 - 6) + Math.max(0, B.y1 - 6 - y + hh) + Math.max(0, y + hh - B.y0 + 4)) * 0.6;
for (const p of s.pts) if (Math.abs(p[0] - x) < hw && Math.abs(p[1] - y) < hh) c += p[2];
for (const b of s.put) {
const ox = hw + b.w / 2 - Math.abs(b.x - x),
oy = hh + b.h / 2 - Math.abs(b.y - y);
if (ox > 0 && oy > 0) c += 12;
}
for (const [n, P] of s.poly) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) if (within(P, x + i * hw * 0.92, y + j * hh * 0.85) === (n === id ? r > 0 : n !== id)) c += n === id ? 0.5 : 1.1;
if (kind === "fill" && !r) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c += within((s.poly.find(p => p[0] === id) || [])[1] || [], x + i * hw * 0.92, y + j * hh * 0.85) ? 0 : 1.3;
c += kind === "fill" && r ? 2.5 + r / 90 : r / 60 + Math.abs(v);
if (kind === "fill" && r) for (const b of s.put) for (let i = 1; i < 7; i++) if (Math.abs(lerp(T.at[0], x, i / 9) - b.x) < b.w / 2 && Math.abs(lerp(T.at[1], y, i / 9) - b.y) < b.h / 2) c += 2;
if (kind === "fill" && r) for (const p of s.pts) if (p[2] > 5 || p[2] === 3) for (let i = 1; i < 9; i++) if (Math.hypot(lerp(T.at[0], x, i / 9) - p[0], lerp(T.at[1], y, i / 9) - p[1]) < 20) c += 1.5;
}
if (!best || c < best.c - 1e-6) best = { c, d, r, f, v };
}
pick[id] = best;
for (const s of S) {
const T = s.tags.find(t => t.id === id);
if (T) s.put.push(this.where(T, best));
}
}
pick.rank = Object.fromEntries([...g.lines, ...g.levels].map(L => [L.name, sum(S.map(s => s.end(L)))]));
return pick;
});
},
where(T, k) {
const { d, r, f, v } = k || { d: 0, r: 20, f: 0, v: 0 },
F = T.forms[Math.min(f, T.forms.length - 1)];
return { x: T.at[0] + (r && Math.cos(d) * (r + F.w / 2)), y: T.at[1] + v * (T.len || 0) + (r && Math.sin(d) * (r + F.h / 2)), w: F.w, h: F.h, t: F.t, r };
},
reads(o, t) {
const g = o.g,
E = world(g, n => V(o, n, t)),
R = {};
for (const L of g.lines) R[L.name || g.y[0]] = L.f(E, E.scan);
for (const l of g.levels) R[l.name] = l.r.f(E, E.scan);
for (const F of g.fills) R[F.name] = (area(E, F) || { A: 0 }).A;
for (const D of g.gaps) R[D.name] = (this.gapAt(g, E, D) || { d: NaN }).d;
for (const p of g.spots) {
const S = spotsOf(E, p);
for (let i = 0; i < Math.max(1, S.length); i++) {
const n = (p.quiet ? "" : p.name) + (i ? i + 1 : ""),
c = S[i] || { x: NaN, y: NaN };
R[n + g.x[0]] = c.x;
R[n + g.y[0]] = c.y;
}
}
return R;
},
plug(o, key, t) {
const g = o.g,
val = n => V(o, n, t),
E = world(g, val),
L = [...g.lines, ...g.levels].find(L => L.name && L.name === key),
T = !L && this.tags(o, E, val).find(T => T.key === key && T.kind !== "point"),
b = L ? this.nameAt(g, E, L) : T && this.where(T, (o.sim || {})[T.id]);
return b ? { x: b.x + b.w / 2 + 4, y: b.y, w: 0, h: 0 } : null;
},
hears: s => [s.lines, s.points, s.levels, s.fill, s.gap, Array.isArray(s.cross) ? null : s.cross].flatMap(v => ent(v).map(([n]) => [n, n])),
lights(o, prop) {
if (o.g.params.includes(prop)) return (o.g.lines.find(L => L.uses.has(prop)) || { name: null }).name || null;
return prop === "x" || prop === "draw" ? null : undefined;
},
box(o, key, t) {
const g = o.g,
B = g.B,
K = [...g.lines, ...g.spots, ...g.levels, ...g.fills, ...g.gaps].find(k => k.name === key);
if (key === "x") return box4(g.X(V(o, "x", t)), (B.y0 + B.y1) / 2, 30, B.y0 - B.y1);
if (!K || !key) return null;
const E = world(g, n => V(o, n, t));
if (K.kind === "line") return around(this.path(g, E, K, 1, 60).flat().concat(this.path(g, E, K, 1, 60).length ? [] : [[B.x1, B.y1]]));
if (K.kind === "level") return box4((B.x0 + B.x1) / 2, clamp(g.Y(K.r.f(E, E.scan)) || 0, B.y1, B.y0), B.x1 - B.x0, 24);
if (K.kind === "point") {
const P = spotsOf(E, K).map(c => [g.X(c.x), g.Y(c.y)]);
return P.length ? around(P) : box4((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 24, 24);
}
if (K.under) {
const R = area(E, K, 60);
return R ? around(this.poly(g, R)) : box4((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 24, 24);
}
const c = this.gapAt(g, E, K);
return c ? around([[c.x, c.ya], [c.x, c.yb]]) : box4((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 24, 24);
},
draw(q, o, t, a) {
const g = o.g,
B = g.B,
val = n => V(o, n, t),
E = world(g, val),
at = (x, y) => ease.io(clamp((a - x) / (y - x))),
on = n => (n ? clamp(val(n + ".on")) : 1),
hot = n => LE.hot(o, t, n),
late = at(0.7, 1),
dash = [8, 9];
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
for (const F of g.fills) {
const p = on(F.name) * at(0.55, 1),
R = p > 0 && area(E, F, 70, p),
P = R && R.A > 0 && this.poly(g, R),
u = hot(F.name);
if (!P) continue;
hatch(q, P, F.hue, 1);
if (u.u > 0) (hatch(q, P, u.c, u.u), q.line(P, { c: u.c, w: 5, close: true, rough: 0, a: u.u }));
}
if (g.y[1] < 0 && g.y[2] > 0) q.line([[B.x0, g.Y(0)], [0, g.Y(0)], [B.x1, g.Y(0)]], { c: "mute", w: 3, p: at(0, 0.5), rough: 0.5 });
kit.axes(q, B, ["", g.x[1], g.x[2]], ["", g.y[1], g.y[2]], a, { ticks: 0 });
q.text(g.x[0] + (g.x[3] ? `（${g.x[3]}）` : ""), (B.x0 + B.x1) / 2, B.y0 + (g.tick.includes("x") ? 66 : 36), { s: SIZE, p: at(0.3, 0.7) });
q.text(g.y[0] + (g.y[3] ? `（${g.y[3]}）` : ""), Math.max(-g.w / 2 + 4, B.x0 - 40), B.y1 - 44, { s: SIZE, al: "left", p: at(0.3, 0.7) });
const RX = [],
RY = [],
name = [],
rank = (o.sim || {}).rank || {};
for (const l of g.levels) {
const v = l.r.f(E, E.scan),
y = g.Y(v),
p = on(l.name),
u = hot(l.name);
if (!isNum(v) || v < g.y[1] || v > g.y[2] || p <= 0) continue;
q.line([[B.x0, y], [(B.x0 + B.x1) / 2, y], [B.x1, y]], { c: u.u > 0.5 ? u.c : "ink", w: 3.5 + 2 * u.u, dash: [4, 11], p: p * at(0.4, 0.9), rough: 0.4 });
RY.push({ v: y, t: kit.num(v), a: p, u });
name.push({ v: y, k: rank[l.name], x: B.x1 + 14, t: l.name, a: p * late, c: "ink", u });
}
for (const p of g.spots) {
const S = spotsOf(E, p),
u = hot(p.name);
S.forEach((c, i) => {
const k = on(p.name) * this.seen(g, c, S, i) * late,
[x, y] = [g.X(c.x), g.Y(c.y)];
if (k <= 0) return;
for (const e of [[x, B.y0], [B.x0, y]]) q.line([[x, y], e], { c: u.u > 0.5 ? u.c : "mute", w: 3 + 1.5 * u.u, dash, p: k, rough: 0 });
RX.push({ v: x, t: kit.num(c.x), a: k, u });
RY.push({ v: y, t: kit.num(c.y), a: k, u });
});
}
for (const L of g.lines) {
const p = on(L.name) * clamp(val("draw")),
u = L.name ? hot(L.name) : { u: 0 },
full = this.path(g, E, L),
w = L.from.length > 1 ? 11 : 8;
if (p <= 0 || !full.length) continue;
const S = p * at(0.2, 0.8) < 1 ? this.path(g, E, L, p * at(0.2, 0.8)) : full;
for (const s of S) {
if (u.u > 0) q.line(s, { c: q.col(u.c, "soft"), w: 26, rough: 0, a: u.u });
q.line(s, { c: L.hue, w, rough: 0, dash: L.dash });
}
const [x, y] = full[full.length - 1][full[full.length - 1].length - 1];
if (L.name) name.push({ v: clamp(y, B.y1 + 6, B.y0 - 14), k: rank[L.name], x: Math.min(x + 14, g.w / 2 - LE.measure(L.name, SIZE) - 2), t: L.name, a: clamp(p * at(0.2, 1) * 4 - 3) * this.alone(g, E, on, L), c: L.hue, u });
}
for (const D of g.gaps) {
const c = this.gapAt(g, E, D),
p = on(D.name) * late,
u = hot(D.name),
C = u.u > 0.5 ? u.c : (o.spec.colors || {})[D.name] || "ink";
if (!c || p <= 0 || Math.abs(c.ya - c.yb) < 6) continue;
const fade = step(6, 30, Math.abs(c.ya - c.yb));
q.line([[c.x - 16, c.ya], [c.x + 16, c.ya]], { c: C, w: 4, p, rough: 0, a: fade });
for (const [x, y] of [[c.sa, c.ya], [c.sb, c.yb]]) if (Math.abs(x - c.x) > 8) q.line([[x, y], [c.x + (x < c.x ? 16 : -16), y]], { c: "mute", w: 3, dash, p, rough: 0, a: fade });
q.arrow([0, 0.25, 0.5, 0.75, 1].map(k => [c.x, lerp(c.ya, c.yb, k)]), { c: C, w: 6 + 2 * u.u, p, rough: 0.5, hs: Math.min(24, Math.abs(c.ya - c.yb) * 0.6), a: fade });
}
for (const p of g.spots) {
const S = spotsOf(E, p),
u = hot(p.name);
S.forEach((c, i) => q.solid(Pen.oval(g.X(c.x), g.Y(c.y), 12 + 4 * u.u), { fill: u.u > 0.5 ? u.c : "ink", p: clamp(on(p.name) * this.seen(g, c, S, i) * late), shade: 0, w: 4 }));
}
queue(name, (p, r) => 36 * clamp((Math.min(p.x + LE.measure(p.t, SIZE), r.x + LE.measure(r.t, SIZE)) - Math.max(p.x, r.x)) / 20), B.y1 - 4, B.y0 - 10).forEach(n => {
kit.swash(q, n.x + LE.measure(n.t, SIZE) / 2, n.at, LE.measure(n.t, SIZE) + 16, 40, n.u);
q.text(n.t, n.x, n.at, { s: SIZE, wt: 800, al: "left", c: n.c, a: n.a, halo: 8 });
});
const pick = o.sim || {};
for (const T of this.tags(o, E, val)) {
const k = T.a * late,
b = this.where(T, pick[T.id]),
u = hot(T.key);
if (k <= 0) continue;
if (T.kind === "fill" && b.r) {
const [dx, dy] = [T.at[0] - b.x, T.at[1] - b.y],
z = Math.max(Math.abs(dx) / (b.w / 2 + 2), Math.abs(dy) / (b.h / 2 + 2), 1);
q.line([[b.x + dx / z, b.y + dy / z], T.at], { c: u.u > 0.5 ? u.c : "ink", w: 3, a: k, rough: 0.5 });
q.fill(Pen.oval(T.at[0], T.at[1], 6), { c: u.u > 0.5 ? u.c : "ink", a: k });
}
kit.swash(q, b.x, b.y, b.w, b.h, { u: u.u * k, c: u.c });
q.text(b.t, b.x, b.y, { s: SIZE, wt: 800, c: T.kind === "fill" && T.hue !== "mute" ? T.hue : "ink", a: k, halo: 9 });
}
this.scan(q, o, t, E, RX, RY, val("x.on") * late);
this.ticks(q, g, RX, RY, at(0.3, 0.8));
},
scan(q, o, t, E, RX, RY, a) {
const g = o.g,
B = g.B,
x = g.X(E.scan);
if (a <= 0) return;
const say = g.tpl && g.tpl.replace(/\{(\d+)\}/g, (_, i) => (g.says[i].pc ? Math.round(g.says[i].r.f(E, E.scan) * 100) + "%" : kit.num(g.says[i].r.f(E, E.scan))));
const L = g.lines.filter(l => !l.name || V(o, l.name + ".on", t) > 0.5).map(l => ({ l, y: l.f(E, E.scan) })).filter(p => isNum(p.y) && p.y >= g.y[1] && p.y <= g.y[2]);
q.line([[x, B.y0], [x, lerp(B.y0, B.y1, a / 2)], [x, lerp(B.y0, B.y1, a)]], { c: "key", w: 4, rough: 0 });
RX.push({ v: x, t: kit.num(E.scan), a, u: { u: 1, c: "key" } });
const flip = step(0.8, 0.86, (x - B.x0) / (B.x1 - B.x0));
const T = L.map(p => ({ v: g.Y(p.y), t: kit.num(p.y), a, l: p.l }));
if (L.length === 1 && !g.spots.length) {
q.line([[x, T[0].v], [B.x0, T[0].v]], { c: "key", w: 3, dash: [8, 9], rough: 0, a });
RY.push({ v: T[0].v, t: T[0].t, a, u: { u: 1, c: "key" } });
} else
queue(T.map(p => Object.assign({}, p)), () => 34, B.y1 + 12, B.y0 - 16).forEach(p => {
const w = LE.measure(p.t, SIZE);
q.text(p.t, lerp(x + 20, x - (g.gaps.length ? 58 : 20) - w, flip), p.at - 4, { s: SIZE, wt: 800, al: "left", c: p.l.hue, a: p.a, halo: 9 });
});
for (const p of T) q.solid(Pen.oval(x, p.v, 12), { fill: "key", p: a, shade: 0, w: 4 });
if (say) {
const w = LE.measure(say, SIZE) / 2 + 18;
q.tag(say, clamp(x, B.x0 + w, g.w / 2 - w), B.y1 - 2, { c: "key", s: SIZE, p: a });
}
},
ticks(q, g, RX, RY, a) {
const B = g.B,
put = (R, side) => {
const [, v0, v1] = side === "x" ? g.x : g.y,
len = side === "x" ? B.x1 - B.x0 : B.y0 - B.y1,
wide = p => (side === "x" ? LE.measure(p.t, 26) / 2 + 8 : 17),
S = queue(R, (p, r) => wide(p) + wide(r), side === "x" ? B.x0 - 20 : B.y1 - 10, side === "x" ? g.w / 2 - 30 : B.y0);
for (const v of kit.ticks(v0, v1, Math.max(2, Math.min(5, Math.round(len / 80))))) {
const p = side === "x" ? g.X(v) : g.Y(v),
T = { t: kit.num(v) },
free = Math.min(1, ...S.map(r => 1 - r.a * (1 - step(0, 5, Math.abs(r.at - p) - (side === "x" ? wide(r) + LE.measure(T.t, 24) / 2 : 30)))));
q.line(side === "x" ? [[p, B.y0], [p, B.y0 + 9]] : [[B.x0 - 9, p], [B.x0, p]], { w: 3, a, rough: 0 });
q.text(T.t, side === "x" ? p : B.x0 - 16, side === "x" ? B.y0 + 28 : p, { s: 24, wt: 600, c: "mute", al: side === "x" ? "center" : "right", a: a * free });
}
for (const r of S) {
const [x, y] = side === "x" ? [r.at, B.y0 + 28] : [B.x0 - 14 - LE.measure(r.t, 26) / 2, r.at];
kit.swash(q, x, y, LE.measure(r.t, 26) + 12, 34, r.u);
q.text(r.t, x, y, { s: 26, wt: 800, a: a * r.a, c: r.u.u > 0.5 ? r.u.c : "ink" });
}
};
if (g.tick.includes("x")) put(RX, "x");
if (g.tick.includes("y")) put(RY, "y");
},
tell(o, t) {
const g = o.g,
val = n => V(o, n, t),
E = world(g, val),
on = n => val(n + ".on") > 0.5,
out = [`横轴 ${g.x[0]}，竖轴 ${g.y[0]}`];
if (g.params.length) out.push(g.params.map(n => `${n}=${kit.num(E.p[n])}`).join("，"));
if (val("x.on") > 0.5) out.push(`竖线在 ${kit.num(E.scan)}：${g.lines.map(L => `${L.name || g.y[0]} ${kit.num(L.f(E, E.scan))}`).join("，")}`);
for (const p of g.spots) if (on(p.name)) out.push(`${p.quiet ? "交点" : p.name} ${spotsOf(E, p).map(c => `(${kit.num(c.x)}, ${kit.num(c.y)})`).join(" ") || "没有"}`);
for (const F of g.fills) if (on(F.name)) out.push(`${F.name} ${kit.num((area(E, F) || { A: 0 }).A)}${F.unit}`);
for (const D of g.gaps) if (on(D.name)) out.push(`${D.name} ${kit.num((this.gapAt(g, E, D) || { d: NaN }).d)}`);
return out.join("；");
},
check(o, say, film) {
const g = o.g,
s = o.spec;
strange(o, say, "x y lines params cross points levels fill gap scan read ticks draw curve");
kit.axisOk(s.x, say, "x");
kit.axisOk(s.y, say, "y");
if (!g.lines.length) return say("error", '没有线：写 "lines": { "名字": "算式" }，算式像 "9 - 0.8*x"；有现成数据就写折点 [[0, 1], [2, 5]]');
names(say, [...g.params, ...[...g.lines, ...g.spots, ...g.levels, ...g.fills, ...g.gaps].map(k => k.name).filter(Boolean)], KEPT);
for (const m of g.bad) say("error", m);
if (g.bad.length) return;
const S = states(o, film).map(v => world(g, v)),
rng = f => S.flatMap(E => Array.from({ length: 41 }, (_, i) => f(E, lerp(E.x0, E.x1, i / 40)))).filter(isNum);
for (const L of g.lines) {
const v = rng(L.f),
[lo, hi] = [Math.min(...v), Math.max(...v)];
if (!v.length) say("error", `线“${L.name}”在横轴 ${g.x[1]} 到 ${g.x[2]} 这一段算不出数`);
else if (hi < g.y[1] || lo > g.y[2]) say("error", `线“${L.name}”整条都在图外面：它的值从 ${kit.num(lo)} 到 ${kit.num(hi)}，y 写的是 ${g.y[1]} 到 ${g.y[2]}`);
if (L.name.length > 8) say("warn", `线的名字“${L.name}”太长，图右边挤不下：八个字以内`);
}
for (const p of g.spots) if (!S.some(E => spotsOf(E, p).length)) say("error", p.cross ? `“${p.v.join("”和“")}”在图里没有交点：把 x、y 的范围放宽，或者改算式` : `点“${p.name}”算不出位置`);
for (const F of g.fills) if (!S.some(E => (area(E, F) || { A: 0 }).A > 1e-9)) say("error", `“${F.name}”涂不出来：${g.lines.length && F.v.above != null ? `under 要写上面那条，above 写下面那条，现在是不是写反了？` : "这一段里没有地方"}也看看 from 和 to`);
for (const n of g.params) if (![...g.lines.flatMap(L => [...L.uses]), ...[...g.levels.map(l => l.r), ...g.fills.flatMap(F => [F.under, F.above, F.from, F.to]), ...g.gaps.flatMap(D => [D.a, D.b, D.x].filter(Boolean)), ...g.spots.flatMap(p => p.of || p.at)].flatMap(r => [...r.uses])].includes(n)) say("warn", `params 里的 ${n} 哪条算式都没用上，拧它图不会变`);
if (g.lines.length > 5) say("warn", `${g.lines.length} 条线，分不清谁是谁：最多五条`);
if (g.fills.length > 4) say("warn", `涂了 ${g.fills.length} 块，颜色会打架：最多四块，或者用 show、hide 换着出`);
},
});
const FLOW = /^\s*(.+?)\s*(?:->|→|=>)\s*(.+?)\s*[:：]\s*(-?[\d.]+)\s*(%?)/;
part("sankey", {
glow: true,
inline: { w: 760, h: 500 },
z: 1,
grow: 1.6,
pace: { run: 2.4 },
make(s) {
const bad = [],
list = (Array.isArray(s.flows) ? s.flows : []).map(x => {
const m = String(x).match(FLOW);
if (!m) bad.push(`“${x}”看不懂：写成 "从哪 -> 到哪 : 多少"，像 "营收 -> 成本 : 60"；占来源几成就写 "访客 -> 下单 : 3%"`);
return m && { from: m[1], to: m[2], v0: m[4] ? m[3] / 100 : +m[3], pc: !!m[4], key: m[1] + ">" + m[2] };
}).filter(Boolean),
F = list.filter((f, i) => list.findIndex(x => x.key === f.key) === i),
N = new Map(),
node = n => N.get(n) || (N.set(n, { name: n, in: [], out: [], col: 0 }), N.get(n));
if (F.length < list.length) bad.push("同一支写了两遍，合成一行");
for (const f of F) (node(f.from).out.push(f), node(f.to).in.push(f));
const all = [...N.values()],
rest = [].concat(s.rest || []);
for (let k = 0; k <= all.length; k++)
for (const f of F) if (N.get(f.to).col <= N.get(f.from).col) k === all.length ? bad.push(`“${f.key}”绕回去了：分流只能往前走，转圈的事用线稿画`) : (N.get(f.to).col = Math.min(all.length, N.get(f.from).col + 1));
if (bad.length && F.some(f => N.get(f.to).col <= N.get(f.from).col)) all.forEach((n, i) => (n.col = i));
const props = { run: 1, share: s.share ? 1 : 0 };
for (const n of all) {
props[n.name + ".on"] = 1;
if (!n.in.length) props[n.name] = n.sum = +s.total || sum(n.out.filter(f => !f.pc).map(f => f.v0)) || 100;
}
for (const f of F) props[f.key] = f.v0;
const w = s.w || 1240,
h = s.h || 640,
g = { w, h, fs: 24, F, N, all, rest, bad, props, cols: Math.max(1, ...all.map(n => n.col + 1)) };
const base = this.solve(g, n => props[n]);
if (s.loss) props[s.loss + ".on"] = 1;
if (s.loss)
for (const n of [...all])
if (n.in.length + n.out.length && n.out.length && base.get(n).in - base.get(n).out > 1e-6) {
const f = { from: n.name, leak: true, key: n.name + ">" + s.loss, to: s.loss + n.name },
l = { name: s.loss, leak: true, in: [f], out: [], col: n.col + 1 };
n.out.push((n.leak = f));
N.set(f.to, l);
all.push(l);
F.push(f);
g.cols = Math.max(g.cols, l.col + 1);
}
g.at = Array.from({ length: g.cols }, () => []);
for (const n of all) g.at[n.col].push(n);
for (const f of F) {
f.way = [N.get(f.from)];
for (let c = f.way[0].col + 1; c < N.get(f.to).col; c++) {
const v = { ghost: f, col: c, name: "" };
g.at[c].push(v);
f.way.push(v);
}
f.way.push(N.get(f.to));
}
const seat = new Map();
g.at.forEach(L => {
const want = n => {
if (n.leak === true) return 1e6;
const I = n.ghost ? [n.ghost] : n.in;
return I.length ? sum(I.map(f => seat.get(f.way[f.way.indexOf(n) - 1]) * 100 + N.get(f.from).out.indexOf(f))) / I.length : 0;
};
L.map((n, i) => [n, want(n), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).forEach(([n], i) => ((L[i] = n), seat.set(n, i)));
});
for (const n of all) {
n.out.sort((a, b) => seat.get(a.way[1]) - seat.get(b.way[1]) || (a.leak ? 1 : 0) - (b.leak ? 1 : 0));
n.in.sort((a, b) => seat.get(a.way[a.way.length - 2]) - seat.get(b.way[b.way.length - 2]));
}
g.base = this.solve(g, n => props[n]);
return g;
},
solve(g, val) {
const R = new Map();
for (const n of [...g.all].sort((a, b) => a.col - b.col)) {
const got = n.in.length ? sum(n.in.map(f => R.get(f) || 0)) : val(n.name),
O = n.out.filter(f => !f.leak),
soak = O.filter(f => g.rest.includes(f.to) && !f.pc),
v = new Map(O.map(f => [f, f.pc ? val(f.key) * got : val(f.key)]));
if (soak.length) {
const left = got - sum(O.filter(f => !soak.includes(f)).map(f => v.get(f))),
w = sum(soak.map(f => f.v0)) || 1;
for (const f of soak) v.set(f, (left * f.v0) / w);
} else if (g.base && !n.leak) {
const same = O.filter(f => !f.pc && Math.abs(val(f.key) - f.v0) < 1e-9),
free = same.length ? same : O.filter(f => !f.pc),
k = (got - sum(O.filter(f => !free.includes(f)).map(f => v.get(f)))) / (sum(free.map(f => v.get(f))) || 1);
for (const f of free) v.set(f, v.get(f) * Math.max(0, k));
}
for (const f of O) R.set(f, v.get(f));
const out = sum([...v.values()].map(x => Math.max(0, x)));
if (n.leak && n.leak !== true) R.set(n.leak, Math.max(0, got - out));
R.set(n, { in: got, out });
}
return R;
},
lay(o, val) {
const g = o.g,
sim = o.sim || this.fit(o, [n => g.props[n]]),
R = this.solve(g, val),
k = Math.min(sim.k, this.fit(o, [val]).k),
top = -g.h / 2 + topOf(o.spec) + 46,
bot = g.h / 2 - 12,
X = c => (g.cols < 2 ? 0 : lerp(-g.w / 2 + 34, g.w / 2 - sim.right, c / (g.cols - 1))),
high = n => Math.max(3, k * Math.max(0, n.ghost ? R.get(n.ghost) : n.leak === true ? R.get(n.in[0]) : Math.max(R.get(n).in, n.out.length ? R.get(n).out : 0))),
P = new Map(),
A = new Map(g.F.map(f => [f, []]));
g.at.forEach((L, c) => {
const H = L.map(high),
want = L.map((n, i) => {
const I = n.ghost ? [n.ghost] : n.in || [];
if (!I.length) return (top + bot) / 2;
return sum(I.map(f => A.get(f)[f.way.indexOf(n) - 1] + Math.max(0, R.get(f) * k) / 2)) / I.length;
}),
Y = spread(want, L.slice(1).map((n, i) => (H[i] + H[i + 1]) / 2 + this.gap(g, L[i], n, H[i], H[i + 1])), top + H[0] / 2, bot - H[H.length - 1] / 2);
L.forEach((n, i) => {
const y = Y[i] - H[i] / 2;
P.set(n, { x: X(c), y, h: H[i] });
if (n.ghost) return A.get(n.ghost).push(y);
let u = y;
for (const f of n.in) (A.get(f).push(u), (u += Math.max(0, R.get(f)) * k));
u = y;
for (const f of n.out) (A.get(f).push(u), (u += Math.max(0, R.get(f)) * k));
});
});
return { R, P, A, k, X };
},
gap(g, a, b, ha, hb) {
const side = n => n.ghost || !n.out.length;
return a.ghost && b.ghost ? 10 : side(b) ? Math.max(18, 44 - (ha + hb) / 2) : 52;
},
fit(o, S) {
const g = o.g,
room = g.h - topOf(o.spec) - 58;
let k = 1e9;
for (const val of S) {
const R = this.solve(g, val);
for (const L of g.at) {
const v = L.map(n => Math.max(0, n.ghost ? R.get(n.ghost) : n.leak === true ? R.get(n.in[0]) : Math.max(R.get(n).in, R.get(n).out)));
for (let i = 0; i < 6; i++) k = Math.min(k, Math.max(room * 0.3, room - sum(L.slice(1).map((n, i) => this.gap(g, L[i], n, v[i] * k, v[i + 1] * k)))) / (sum(v) || 1));
}
}
const last = g.all.filter(n => n.col === g.cols - 1),
long = S.flatMap(val => last.map(n => LE.measure(this.label(o, n, this.solve(g, val), val).map(x => x[0]).join(""), 28)));
return { k, right: 48 + Math.min(g.w * 0.4, Math.max(60, ...long)) };
},
prepare(o, film) {
return once(o, "sim", () => {
rewind(o, film, "run", 0);
const S = states(o, film);
return Object.assign(this.fit(o, S), { base: this.solve(o.g, S[0]) });
});
},
band(f, G, a, b, lim = 1e9) {
const up = [],
dn = [],
W = 13;
f.way.slice(1).forEach((n, i) => {
const [x0, x1] = [G.P.get(f.way[i]).x + W, G.P.get(n).x - W],
A = G.A.get(f);
for (let j = 0; j <= 26; j++) {
const u = j / 26,
x = lerp(x0, x1, u);
if (x > lim && up.length && up[up.length - 1][0] >= lim) return;
const y = lerp(A[i], A[i + 1], step(0, 1, (Math.min(x, lim) - x0) / (x1 - x0)));
if (Math.min(x, lim) < x0) return;
up.push([Math.min(x, lim), y + a * G.k]);
dn.push([Math.min(x, lim), y + b * G.k]);
}
});
return up.length > 1 ? { up, dn, all: up.concat(dn.slice().reverse()) } : null;
},
trace(g, G, n) {
const out = [],
go = (n, a, b, dir) => {
let u = 0;
for (const f of dir < 0 ? n.in : n.out) {
const v = Math.max(0, G.R.get(f)),
[p, q] = [Math.max(a, u), Math.min(b, u + v)];
if (q - p > 1e-9) {
out.push([f, p - u, q - u]);
const m = g.N.get(dir < 0 ? f.from : f.to);
let w = 0;
for (const e of dir < 0 ? m.out : m.in) {
if (e === f) break;
w += Math.max(0, G.R.get(e));
}
go(m, w + p - u, w + q - u, dir);
}
u += v;
}
};
go(n, 0, 1e12, -1);
go(n, 0, 1e12, 1);
return out;
},
label(o, n, R, val) {
const g = o.g,
of = R => (n.leak === true ? R.get(n.in[0]) : R.get(n).in),
[v, v0] = [of(R), of((o.sim || {}).base || g.base)],
off = Math.abs(v - v0) / (Math.abs(v0) || 1),
all = sum(g.all.filter(m => !m.in.length).map(m => R.get(m).in)),
T = [[n.name + " ", "ink", 1]];
if (val(n.name + ".on") < 0.5) return T.concat([["？", "ink", 1]]);
T.push([kit.num(v) + (o.spec.unit || ""), v < -1e-9 ? "bad" : "ink", 1, true]);
if (val("share") > 0 && n.in.length) T.push([`，占 ${kit.pct(v / all)}`, "mute", val("share")]);
if (n.out.length && R.get(n).out - v > 1e-6 && v >= 0) T.push([`，还差 ${kit.num(R.get(n).out - v)}`, "bad", 1]);
if (off > 0.004 && !(n.out.length && n.col && o.sim && (g.w - o.sim.right) / g.cols < 200)) T.push([` 原来 ${kit.num(v0)}`, "mute", clamp(off / 0.02)]);
return T;
},
hears: s => {
const L = (Array.isArray(s.flows) ? s.flows : []).map(x => String(x).match(FLOW)).filter(Boolean).flatMap(m => [m[1], m[2]]);
return [...new Set(L.concat(s.loss || []))].map(n => [n, n]);
},
lights: (o, p) => (["run", "share"].includes(p) ? null : p.includes(">") ? p.split(">")[1] : undefined),
reads(o, t) {
const R = this.solve(o.g, n => V(o, n, t)),
out = {};
for (const n of o.g.all) out[n.name] = (n.leak === true ? out[n.name] || 0 : 0) + (n.leak === true ? R.get(n.in[0]) : R.get(n).in);
return out;
},
plug(o, key, t) {
const n = o.g.all.find(n => n.name === key && n.leak !== true);
if (!n || n.out.length || n.col < o.g.cols - 1) return null;
const p = this.lay(o, n => V(o, n, t)).P.get(n);
return { x: o.g.w / 2 - 2, y: p.y + p.h / 2, w: 0, h: 0 };
},
split(o, prop, v) {
const m = String(v).match(/^(.+?)\s+(-?[\d.]+)$/),
k = m && prop + ">" + m[1];
if (k && o.tr[k]) return [[k, +m[2]]];
const n = o.g.N.get(prop),
I = n && !n.leak ? n.in.filter(f => !f.leak) : [];
return typeof v === "number" && I.length === 1 && !(I[0].pc && v > 1) ? [[I[0].key, v]] : null;
},
box(o, key, t) {
const g = o.g,
L = g.all.filter(n => n.name === key),
G = (L.length || o.tr[key]) && this.lay(o, n => V(o, n, t));
if (L.length) return LE.union(L.map(n => ((p = G.P.get(n)) => ({ x: p.x, y: p.y + p.h / 2, w: 34, h: Math.max(30, p.h) }))()));
const f = g.F.find(f => f.key === key);
return f ? around(this.band(f, G, 0, Math.max(0, G.R.get(f))).all) : null;
},
draw(q, o, t, a) {
const g = o.g,
s = o.spec,
val = n => V(o, n, t),
G = this.lay(o, val),
{ R, P } = G,
C = s.colors || {},
hue = n => (n.leak === true ? "bad" : C[n.name] || "flow"),
grow = clamp(a * 1.25),
xs = u => lerp(G.X(0) - 24, G.X(g.cols - 1) + 24, u),
now = xs(clamp(val("run")) * ease.io(clamp(a * 1.6 - 0.6))),
pen = xs(ease.io(grow));
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
const edge = (B, st) => B && [B.up, B.dn].forEach((L, i) => q.line(L, Object.assign({ seed: i + 3, rough: 0.9 }, st)));
for (const f of g.F) {
const v = Math.max(0, R.get(f)),
B = v > 0 && this.band(f, G, 0, v, now);
if (now < pen) {
q.lead = 1;
edge(this.band(f, G, 0, v, pen), { w: 4 });
q.lead = 0;
}
if (!B) continue;
const c = f.leak ? "bad" : hue(g.N.get(f.to));
q.fill(B.all, { c: q.col(c, "soft"), a: 0.92 });
edge(B, { c, w: 3, a: 0.75 });
}
for (const n of g.all) {
const u = LE.hot(o, t, n.name);
if (u.u <= 0) continue;
for (const [f, x, y] of this.trace(g, G, n)) {
const B = this.band(f, G, x, y, now);
if (!B) continue;
q.fill(B.all, { c: q.col(u.c, "soft"), a: u.u });
edge(B, { c: u.c, w: 3.5, a: u.u });
}
}
for (const f of g.F) {
const u = LE.hot(o, t, f.key),
B = u.u > 0 && this.band(f, G, 0, Math.max(0, R.get(f)), now);
if (B) (q.fill(B.all, { c: q.col(u.c, "soft"), a: u.u }), edge(B, { c: u.c, w: 4, a: u.u }));
}
for (const n of g.all) {
const p = P.get(n),
u = LE.hot(o, t, n.name),
ink = clamp((now - p.x + 24) / 20),
k = clamp((pen - p.x + 30) / 60),
c = hue(n),
mid = p.y + p.h / 2,
end = !n.out.length;
if (k <= 0) continue;
q.lead = ink < 0.5 ? 1 : 0;
const pts = Pen.rect(p.x, mid, 26, Math.max(8, p.h + 4), 5);
if (n.leak === true) {
const m = clamp(Math.round(p.h / 70), 1, 4);
for (let i = 0; i < m; i++) {
const y = p.y + (p.h * (i + 0.5)) / m - 8;
q.arrow([[p.x - 10, y], [p.x + 4, y + 3], [p.x + 11, y + 13], [p.x + 13, y + 28]], { c: "bad", w: 4, p: k, hs: 15, rough: 0.4 });
}
} else q.solid(pts, { fill: u.u > 0.5 ? u.c : c, p: k, w: 4, shade: 4, seed: LE.hash(n.name) % 50 });
const over = R.get(n) && R.get(n).out - R.get(n).in;
if (n.leak !== true && n.out.length && over > 1e-6) hatch(q, Pen.rect(p.x, p.y + p.h - (over * G.k) / 2, 26, over * G.k, 2), "bad", 1, 9);
const T = this.label(o, n, R, val),
W = sum(T.map(x => LE.measure(x[0], 28))),
x0 = end ? p.x + 26 : clamp(p.x - W / 2, -g.w / 2 + 6, g.w / 2 - W - 4),
y = end ? mid : p.y - 26;
kit.swash(q, x0 + W / 2, y, W + 16, 40, u);
let x = x0;
for (const [w, c, al, num] of T) {
q.text(w, x, y, { s: 28, wt: c === "mute" ? 600 : 800, al: "left", c: num && u.u > 0.5 ? u.c : c, a: k * al, halo: 8 });
x += LE.measure(w, 28);
}
q.lead = 0;
}
},
tell(o, t) {
const g = o.g,
R = this.solve(g, n => V(o, n, t));
return g.all.map(n => `${n.leak === true ? n.in[0].from + " " : ""}${n.name} ${kit.num(n.leak === true ? R.get(n.in[0]) : R.get(n).in)}${o.spec.unit || ""}`).join("，") + (V(o, "run", t) < 0.99 ? `；正流到 ${Math.round(V(o, "run", t) * 100)}%` : "");
},
check(o, say, film) {
const g = o.g,
s = o.spec;
strange(o, say, "flows unit rest loss share total run");
if (!g.F.length && !g.bad.length) return say("error", '没有分流：写 "flows": ["营收 -> 成本 : 60", "营收 -> 毛利 : 40"]');
for (const m of g.bad) say("error", m);
const real = g.all.filter(n => n.leak !== true);
names(say, real.map(n => n.name), /^(run|share|appear|scale|tint|total)$/);
for (const n of [].concat(s.rest || [])) if (!real.some(m => m.name === n && m.in.length)) say("error", `rest 写的是“${n}”，可没有哪一支流到它。它是“别的改了，由它去吸收”的那一支，比如净利`);
if (g.bad.length) return;
const raw = n => sum(n.in.map(f => (f.pc ? f.v0 * raw(g.N.get(f.from)) : f.leak ? 0 : f.v0))) || n.sum || 0;
for (const n of real) {
const O = n.out.filter(f => !f.leak);
if (!n.in.length || !O.length) {
if (O.length && O.every(f => f.pc) && sum(O.map(f => f.v0)) < 0.995 && !s.loss) say("error", `“${n.name}”只交代了 ${kit.pct(sum(O.map(f => f.v0)))}：剩下的去哪了？补上一支，或者写 "loss": "漏掉的"`);
continue;
}
const a = raw(n),
b = sum(O.map(f => (f.pc ? f.v0 * a : f.v0))),
d = kit.num(Math.abs(a - b));
if (b - a > 0.005 * a) say("error", `“${n.name}”进来 ${kit.num(a)}，出去 ${kit.num(b)}：多出来 ${d}，对不上。看看是哪一支写错了：${O.map(f => f.to + " " + kit.num(f.pc ? f.v0 * a : f.v0)).join("、")}`);
else if (a - b > 0.005 * a && !s.loss) say("error", `“${n.name}”进来 ${kit.num(a)}，只出去 ${kit.num(b)}：还差 ${d} 没交代。补一支 "${n.name} -> 哪里 : ${d}"，或者写 "loss": "漏掉的"，差的自动画成漏掉的一股`);
}
const big = Math.max(...real.filter(n => !n.in.length).map(n => g.base.get(n).in)),
thin = g.F.filter(f => !f.leak && f.v0 > 0 && g.base.get(f) / big < 0.004);
if (thin.length) say("warn", `${thin.map(f => f.to).join("、")} 不到总数的千分之四，带子细得看不见：从中间那一层起另画一张`);
if (real.length > 12) say("warn", `有 ${real.length} 个站，看不过来：小的几支合成“别的”`);
if (g.cols > 5) say("warn", `一共分了 ${g.cols - 1} 道，太长：最多四道`);
for (const f of g.F) if (o.tr[f.key] && f.pc && o.tr[f.key].k.some(k => k.to > 1)) say("error", `${f.key} 写的是占几成，拧它也要用百分数：图.${f.key} 20%`);
const turned = g.F.find(f => o.tr[f.key] && o.tr[f.key].k.length > 1 && !f.pc);
if (turned && !s.loss && !g.N.get(turned.from).out.some(f => g.rest.includes(f.to) || f.pc)) say("warn", `改了 ${turned.key}，没写 rest：现在是别的几支按比例让。要是由某一支来吸收，写 "rest": "${g.N.get(turned.from).out.slice(-1)[0].to}"`);
},
});
const LINK = /^\s*(.+?)\s*(?:->|→|=>)\s*(.+?)\s*(?:[:：]\s*(.+?)\s*)?$/;
const yearly = u => {
const back = /前$/.test(u);
return v => {
const n = Math.abs(v) < 1 ? +Math.abs(v).toPrecision(2) : +Math.abs(v).toFixed(2);
return back ? (n ? n + u : "今天") : u === "年" ? (v < 0 ? "公元前" + n : n ? String(n) : "公元元年") : n + u;
};
};
part("timeline", {
glow: true,
inline: { w: 780, h: 600 },
z: 1,
grow: 1.6,
pace: { now: 2.2, links: 2 },
make(s) {
const bad = [],
ok = isNum(+s.from) && isNum(+s.to) && +s.to > +s.from,
[t0, t1] = ok ? [+s.from, +s.to] : [0, 100],
w = s.w || 1260,
h = s.h || 660,
fmt = yearly(s.unit || "年"),
T = ent(s.tracks).map(([name, ev]) => ({ name, L: [] , ev })),
E = [];
for (const T1 of T) {
const put = (n, a, b) => {
const e = { name: String(n), at: a, b, T: T1 };
if (!isNum(a) || !isNum(b)) return bad.push(`“${n}”的年份写错了：年份要写成数字，像 "1769": "蒸汽机改良"，公元前写负数 "-221"`);
if (a < t0 || b > t1) bad.push(`“${n}”在 ${a === b ? a : a + " 到 " + b}，跑到 ${t0} 到 ${t1} 外面去了：改 from、to，或者改年份`);
if (b < a) bad.push(`“${n}”结束比开始还早：写成 [开始, 结束]`);
T1.L.push(e);
E.push(e);
};
for (const [y, n] of ent(T1.ev)) for (const x of [].concat(n)) put(x, y.trim() === "" ? NaN : +y, +y);
for (const [n, r] of ent((s.spans || {})[T1.name])) put(n, ...(Array.isArray(r) && r.length === 2 ? r.map(Number) : [NaN, NaN]));
for (const e of T1.L.slice(ent(T1.ev).flatMap(x => x[1]).length)) e.span = true;
}
for (const n of Object.keys(s.spans || {})) if (!T.some(x => x.name === n)) bad.push(`spans 里的“${n}”不是一条轨。轨有：${T.map(x => x.name).join("、")}`);
const cut = [].concat(s.breaks || []).map(Number).sort((a, b) => a - b);
for (const c of cut) if (!(c > t0 && c < t1)) bad.push(`breaks 里的 ${c} 不在 ${t0} 和 ${t1} 中间`);
const C = [t0, ...cut.filter(c => c > t0 && c < t1), t1],
fat = C.slice(1).map((c, i) => 2 + E.filter(e => e.at >= C[i] && e.at < c + (i === C.length - 2 ? 1 : 0)).length),
left = -w / 2 + Math.max(60, ...T.map(x => Math.min(180, LE.measure(x.name, 30)))) + 34,
B = { x0: left, x1: w / 2 - 46, y0: h / 2 - (cut.length ? 84 : 52), y1: -h / 2 + topOf(s) + 50 };
let acc = 0;
const seg = fat.map((f, i) => ({ a: C[i], b: C[i + 1], x0: lerp(B.x0, B.x1, acc / sum(fat)), x1: lerp(B.x0, B.x1, (acc += f) / sum(fat)) }));
const X = v => {
const g = seg.find(g => v <= g.b) || seg[seg.length - 1];
return lerp(g.x0, g.x1, clamp((v - g.a) / (g.b - g.a)));
};
for (const g of seg) {
const T = kit.ticks(g.a, g.b, clamp(Math.round((g.x1 - g.x0) / 130), 2, 8));
g.step = T.length > 1 ? T[1] - T[0] : g.b - g.a;
g.ticks = T;
}
const tall = (B.y0 - B.y1) / Math.max(1, T.length),
two = tall >= 150,
lh = two ? 62 : 34,
stem = clamp((tall - 2 * lh) / 2 - 3, 12, 34),
links = (Array.isArray(s.links) ? s.links : []).map(l => {
const m = String(l).match(LINK),
[a, b] = m ? [1, 2].map(i => E.find(e => e.name === m[i])) : [];
if (!m) bad.push(`links 里的“${l}”看不懂：写成 "蒸汽机改良 -> 铁路 : 有了动力"`);
else if (!a || !b) {
const n = m[a ? 2 : 1],
g = near(n, E.map(e => e.name));
bad.push(`links 里的“${n}”不在图上${g ? "，是不是“" + g + "”" : ""}：两头都要写事件的名字，一字不差`);
} else if (b.b < a.at) bad.push(`links 里“${m[1]} -> ${m[2]}”：${m[2]}（${fmt(b.at)}）比 ${m[1]}（${fmt(a.at)}）还早，果不能在因前头`);
return a && b ? { a, b, t: m[3] || "", key: a.name + ">" + b.name } : null;
}).filter(Boolean);
T.forEach((K, i) => {
K.y = lerp(B.y1, B.y0, (i + 0.5) / T.length);
const L = K.L.sort((p, q) => p.at + p.b - q.at - q.b);
for (const e of L) {
e.x = (X(e.at) + X(e.b)) / 2;
e.y = K.y;
e.when = e.span ? `${fmt(e.at)} 到 ${fmt(e.b)}` : fmt(e.at);
e.w = two ? Math.max(LE.measure(e.name, 28), LE.measure(e.when, 24)) + 8 : LE.measure(e.name, 28) + LE.measure(e.when, 24) + 18;
}
const doors = links.flatMap(l => [[l.a, l.b, l.a.span ? l.a.b : l.a.at], [l.b, l.a, l.b.at]].filter(([e]) => e.T === K).map(([, m, v]) => ({ x: X(v), d: Math.sign(T.indexOf(m.T) - i) || 1 })));
const row = R => spread(R.map(e => e.x), R.slice(1).map((e, i) => (e.w + R[i].w) / 2 + 12), B.x0 - 14 + (R[0] ? R[0].w / 2 : 0), w / 2 - 6 - (R.length ? R[R.length - 1].w / 2 : 0));
const n = Math.min(L.length, 10);
let best = null;
for (let m = 0; m < 1 << n; m++) {
const R = [L.filter((_, j) => !((m >> Math.min(j, n - 1)) & 1)), L.filter((_, j) => (m >> Math.min(j, n - 1)) & 1)];
let c = R[1].length * 1.5;
const at = R.map((r, d) => row(r).map((x, j) => ((c += Math.abs(x - r[j].x) ** 1.3 + 420 * doors.filter(p => p.d === (d ? 1 : -1) && Math.abs(p.x - x) < r[j].w / 2 + 6).length + (x + r[j].w / 2 > w / 2 ? 900 : 0)), x)));
if (!best || c < best.c) best = { c, R, at };
}
if (best) best.R.forEach((r, d) => r.forEach((e, j) => Object.assign(e, { lx: best.at[d][j], up: !d, ly: K.y + (d ? 1 : -1) * (stem + lh / 2) })));
K.far = Math.max(0, ...L.map(e => Math.abs(e.lx - e.x) - e.w / 2));
});
const boxes = E.map(e => ({ x: e.lx, y: e.ly, w: e.w + 8, h: lh + 4 })),
hit = (x, y, w = 6, h = 6) => sum(boxes.map(b => (Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < (b.h + h) / 2 ? 1 : 0)));
for (const l of links) {
const [p, q] = [l.a, l.b],
d = Math.sign(q.y - p.y),
px = p.span ? X(p.b) - 8 : p.x,
qx = q.span ? X(q.at) + 8 : q.x;
let best = null;
for (const [u, v] of d ? [[0.5, 0.5], [0.25, 0.75], [0.75, 0.25], [0.12, 0.6], [0.6, 0.12], [0.9, 0.1], [0.1, 0.9]] : [[0.5, -1], [0.5, 1]]) {
const y0 = p.y + (d || v) * 15,
y1 = q.y - (d || -v) * 19,
ya = d ? lerp(y0, y1, u + 0.1) : y0 + v * (stem + lh) * 0.8,
yb = d ? lerp(y0, y1, v - 0.1) : ya,
P = Array.from({ length: 25 }, (_, i) => {
const t = i / 24,
k = 1 - t;
return [k * k * k * px + 3 * k * k * t * lerp(px, qx, d ? 0.05 : 0.2) + 3 * k * t * t * lerp(px, qx, d ? 0.95 : 0.8) + t * t * t * qx, k * k * k * y0 + 3 * k * k * t * ya + 3 * k * t * t * yb + t * t * t * y1];
}),
c = sum(P.map(z => hit(z[0], z[1]))) + Math.abs(u - 0.5);
if (!best || c < best.c) best = { c, P };
}
l.P = best.P;
const tw = LE.measure(l.t, 26) + 8,
at = [12, 10, 14, 8, 16, 6, 18].flatMap(i => [0, -1, 1].map(k => [clamp(l.P[i][0] + k * (tw / 2 + 12), B.x0 + tw / 2, w / 2 - tw / 2 - 4), l.P[i][1], Math.abs(k) * 0.3 + Math.abs(i - 12) * 0.05]));
const c = at.map(z => 3 * hit(z[0], z[1], tw, 34) + z[2] + sum(T.map(K => (Math.abs(K.y - z[1]) < 24 ? 1.5 : 0))) + sum(E.map(e => (Math.abs(e.y - z[1]) < 30 && Math.abs(e.x - z[0]) < tw / 2 + 14 ? 2 : 0))));
l.at = at[c.indexOf(Math.min(...c))];
if (l.t) boxes.push({ x: l.at[0], y: l.at[1], w: tw, h: 36 });
}
const props = { now: isNum(s.now) ? s.now : t1, links: 1 };
for (const e of E) props[e.name + ".on"] = 1;
for (const l of links) props[l.key + ".on"] = 1;
return { w, h, fs: 24, B, T, E, seg, X, fmt, links, two, lh, stem, tall, bad, ok, t0, t1, props };
},
prepare(o, film) {
return once(o, "sim", () => {
rewind(o, film, "now", o.g.t0);
rewind(o, film, "links", 0);
return {};
});
},
hears: s => [...ent(s.tracks).flatMap(([n, ev]) => [n, ...ent(ev).flatMap(x => x[1])]), ...ent(s.spans).flatMap(([, v]) => ent(v).map(x => x[0]))].map(n => [n, n]),
lights: (o, p) => (p === "now" || p === "links" ? null : undefined),
reads: (o, t) => ({ 年份: V(o, "now", t) }),
box(o, key) {
const g = o.g,
e = g.E.find(e => e.name === key),
K = g.T.find(K => K.name === key),
l = g.links.find(l => l.key === key);
if (e) return LE.union([{ x: e.x, y: e.y, w: 30, h: 30 }, { x: e.lx, y: e.ly, w: e.w, h: g.lh }]);
if (K) return { x: (g.B.x0 + g.B.x1) / 2, y: K.y, w: g.B.x1 - g.B.x0, h: g.tall };
return l ? around(l.P) : null;
},
draw(q, o, t, a) {
const g = o.g,
B = g.B,
val = n => V(o, n, t),
now = g.X(clamp(val("now"), g.t0, g.t1)),
p = ease.io(clamp(a * 1.5)),
late = clamp(a * 2 - 0.9),
full = val("now") >= g.t1 - 1e-9,
trail = [0, 1, 2, 3, 4, 5, 6, 7].map(i => g.X(clamp(V(o, "now", t - i * 0.05), g.t0, g.t1))),
been = x => (sum(trail.map(n => clamp((n - x) / 6 + 1))) / 8) * late,
both = (u, f) => {
if (u < 1) ((q.lead = 1), f(1), (q.lead = 0));
if (u > 0) f(u);
};
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
for (const K of g.T) {
const u = LE.hot(o, t, K.name);
if (u.u > 0) q.line([[B.x0, K.y], [(B.x0 + B.x1) / 2, K.y], [B.x1, K.y]], { c: q.col(u.c, "soft"), w: 30, a: u.u, rough: 0 });
q.lead = 1;
q.line([[B.x0, K.y], [(B.x0 + B.x1) / 2, K.y], [B.x1, K.y]], { w: 5, p, rough: 0.6 });
q.lead = 0;
if (now > B.x0 + 1) q.line([[B.x0, K.y], [(B.x0 + now) / 2, K.y], [now, K.y]], { w: 5, p, rough: 0.6 });
const nw = LE.measure(K.name, 30);
kit.swash(q, B.x0 - 22 - nw / 2, K.y, nw + 14, 42, u);
q.text(K.name, B.x0 - 22, K.y, { s: 30, wt: 800, al: "right", p: clamp(a * 2) });
for (const e of K.L)
if (e.span) {
const [x0, x1] = [g.X(e.at), g.X(e.b)],
u = LE.hot(o, t, e.name),
bar = (x1, st) => q.solid(Pen.rect((x0 + x1) / 2, K.y, x1 - x0, 24, 11), Object.assign({ shade: 0, w: 4, p: late * clamp(val(e.name + ".on")), seed: 4 }, st));
q.lead = 1;
bar(x1, {});
q.lead = 0;
if (Math.min(now, x1) - x0 > 4) bar(Math.min(now, x1), { fill: q.col(u.u > 0.5 ? u.c : "ink", "soft"), c: u.u > 0.5 ? u.c : "ink" });
}
}
this.axis(q, g, p, late);
if (!full) {
q.line([[now, B.y0], [now, (B.y0 + B.y1) / 2], [now, B.y1 - 20]], { c: "key", w: 4.5, p, rough: 0.4 });
const s = g.fmt(Math.round(val("now"))) + (g.fmt(1) === "1" ? "年" : ""),
w = LE.measure(s, 28) / 2 + 20;
q.tag(s, clamp(now, -g.w / 2 + w, g.w / 2 - w), B.y1 - 24, { c: "key", s: 28, p: late });
}
const many = val("links") * g.links.length;
g.links.forEach((l, i) => {
const on = clamp(many - i) * clamp(val(l.key + ".on")),
u = LE.hot(o, t, l.key),
both2 = Math.min(LE.hot(o, t, l.a.name).u, LE.hot(o, t, l.b.name).u),
hot = Math.max(u.u, both2),
c = hot > 0.5 ? "key" : "flow";
if (on <= 0) return;
both(been(l.b.span ? g.X(l.b.at) : l.b.x) * on, k => {
const z = q.lead ? on * late : k;
q.arrow(l.P, { c, w: 5 + 2 * hot, p: z, rough: 0.5, hs: 20 });
q.text(l.t, l.at[0], l.at[1], { s: 26, c, p: clamp(z * 2 - 0.8), halo: 10 });
});
});
for (const e of g.E) {
const u = LE.hot(o, t, e.name),
on = clamp(val(e.name + ".on")),
x = e.span ? g.X(e.at) : e.x,
d = e.up ? -1 : 1,
foot = [clamp(e.x, e.lx - e.w / 2 + 12, e.lx + e.w / 2 - 12), e.ly - (d * g.lh) / 2 + d * 3];
if (on <= 0) continue;
if (u.u > 0 && been(x) > 0) kit.swash(q, e.lx, e.ly, e.w + 8, g.lh + 4, u);
both(been(x) * on, k => {
const z = q.lead ? on * late : k;
q.line([[e.x, e.y + d * (e.span ? 12 : 10)], foot], { c: "ink", w: 3, p: z, rough: 0.3 });
if (!e.span) q.solid(Pen.oval(e.x, e.y, 11 + 3 * u.u), { fill: u.u > 0.5 ? u.c : q.lead ? "card" : "ink", p: z, w: 4, shade: 0 });
if (g.two) {
q.text(e.name, e.lx, e.ly + (e.up ? 15 : -13), { s: 28, wt: 800, p: z, halo: 8, c: u.u > 0.5 ? u.c : "ink" });
q.text(e.when, e.lx, e.ly + (e.up ? -16 : 17), { s: 24, wt: 600, c: "mute", p: z, halo: 8 });
} else {
const w = LE.measure(e.when, 24);
q.text(e.when, e.lx - e.w / 2 + 4, e.ly, { s: 24, wt: 600, c: "mute", al: "left", p: z, halo: 8 });
q.text(e.name, e.lx - e.w / 2 + w + 12, e.ly, { s: 28, wt: 800, al: "left", p: z, halo: 8, c: u.u > 0.5 ? u.c : "ink" });
}
});
}
},
axis(q, g, p, late) {
const B = g.B,
put = [];
q.arrow([[B.x0 - 6, B.y0], [(B.x0 + B.x1) / 2, B.y0], [B.x1 + 26, B.y0]], { w: 4.5, p, rough: 0.6, hs: 17 });
const label = (v, must) => {
const x = g.X(v),
t = g.fmt(v),
w = LE.measure(t, 24) + 14;
if (!must && put.some(r => Math.abs(r[0] - x) < (r[1] + w) / 2)) return;
put.push([x, w]);
q.text(t, clamp(x, -g.w / 2 + w / 2, g.w / 2 - w / 2), B.y0 + 28, { s: 24, wt: must ? 800 : 600, c: must ? "ink" : "mute", p: late });
};
g.seg.slice(1).forEach(k => label(k.a, true));
for (const k of g.seg) {
for (const v of k.ticks) (q.line([[g.X(v), B.y0], [g.X(v), B.y0 + 10]], { w: 3, p: late, rough: 0 }), label(v));
if (g.seg.length > 1) {
const t = `一格 ${kit.num(k.step)}${g.fmt(1) === "1" ? "年" : g.fmt(1).slice(1).replace(/前$/, "")}`;
q.text(t, (k.x0 + k.x1) / 2, B.y0 + 64, { s: 24, wt: 700, c: "mute", p: LE.measure(t, 24) < k.x1 - k.x0 - 10 ? late : 0 });
}
}
g.seg.slice(1).forEach(k => {
const side = d => Array.from({ length: 23 }, (_, i) => [k.x0 + d * 8 + (i % 2 ? 5 : -5), lerp(B.y1 + 4, B.y0 + 12, i / 22)]);
q.fill(side(-1).concat(side(1).reverse()), { c: "bg0", a: late, any: true });
for (const d of [-1, 1]) q.line(side(d), { c: "mute", w: 2.6, p: late, rough: 0 });
});
},
tell(o, t) {
const g = o.g,
y = V(o, "now", t),
L = [...g.E].sort((a, b) => a.at - b.at),
was = L.filter(e => e.at <= y);
return `走到 ${g.fmt(Math.round(y))}；已经发生：${was.slice(-4).map(e => `${e.name}（${e.when}）`).join("、") || "还没有"}；还没到：${L.slice(was.length, was.length + 3).map(e => e.name).join("、") || "没有了"}`;
},
check(o, say) {
const g = o.g,
s = o.spec;
strange(o, say, "from to tracks spans links breaks unit now");
if (!g.ok) say("error", '写上从哪年到哪年："from": 1750, "to": 1950，公元前写负数');
if (!g.E.length) return say("error", '没有事件：写 "tracks": { "技术": { "1769": "蒸汽机改良" } }，前面是年份，后面是短名');
for (const m of g.bad) say("error", m);
names(say, [...g.T, ...g.E].map(e => e.name), /^(now|links|from|to|appear|scale|tint)$/);
if (g.T.length > 5) say("warn", `${g.T.length} 条轨，挤得字都叠上了：最多五条`);
if (g.T.length < 2) say("warn", "只有一条轨，看不出谁和谁并着走：把另一条线也写上，或者改画成线稿");
for (const K of g.T) {
if (K.L.length > 7) say("warn", `“${K.name}”这条轨上有 ${K.L.length} 件事，看不过来：留下六七件最要紧的`);
else if (K.far > 70) say("warn", `“${K.name}”上有几件事挤在一起，名字被推得老远：名字写短些，或者写 "breaks": [年份]，把空着的那段折起来`);
}
const long = g.E.filter(e => e.name.length > 9);
if (long.length) say("warn", `名字太长：“${long[0].name}”。九个字以内，细的交给嘴说`);
if (g.T.length > 1 && !g.links.length) say("warn", '几条轨之间一根箭头都没有，看不出谁引出了谁：写 "links": ["甲 -> 乙 : 为什么"]');
if (g.links.length > 6) say("warn", `${g.links.length} 根因果箭头，缠在一起了：留最要紧的四五根`);
},
});
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, step, rng, Pen, part, kit } = LE,
V = (o, n, t) => o.tr[n].at(t),
sm = u => ease.io(clamp(u)),
wide = (s, f) => LE.measure(String(s), f),
sum = L => L.reduce((a, b) => a + b, 0),
obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : null),
HUES = ["ink", "mute", "key", "flow", "bad", "ok"];
const named = (names, say, what) => {
for (const n of names) if (/[\s.+,，、>#]/.test(n)) say("error", `${what}的名字“${n}”里别带空格、点、逗号和 + > #，不然动作里点不到它`);
};
const tinted = (v, say, k) => {
if (v && !HUES.includes(v)) say("error", `${k} 的 tint 写的是“${v}”，只有这几种：${HUES.filter(h => h !== "key").join(" ")}`);
if (v === "key") say("warn", `${k} 用了橙色 key，可橙色是“正在讲到”的意思，会分不清：换成 flow、ok、bad、ink 或 mute`);
};
const used = (o, film, p) => o.tr[p] && (o.tr[p].k.length > 1 || !!o.tr[p].fed || film.order.some(k => (k.drives || []).some(d => d.o === o && d.prop === p)));
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const blend = (q, a, b, u, kind) => {
const [x, y] = [q.col(a, kind), q.col(b, kind)];
if (u <= 0 || x === y) return x;
if (u >= 1) return y;
const [m, n] = [rgb(x), rgb(y)];
return `rgb(${m.map((v, i) => Math.round(lerp(v, n[i], u))).join(",")})`;
};
const cubic = (a, b, c, d, n = 24) =>
Array.from({ length: n + 1 }, (_, i) => {
const t = i / n,
u = 1 - t,
k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
return [0, 1].map(j => k[0] * a[j] + k[1] * b[j] + k[2] * c[j] + k[3] * d[j]);
});
const swing = (a, b) => cubic(a, [lerp(a[0], b[0], 0.5), a[1]], [lerp(a[0], b[0], 0.5), b[1]], b);
const evenly = (V, d = 13) => {
const P = [V[0]],
off = (a, b) => {
const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
u = Math.min(17, l / 2) / l;
return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
};
for (let i = 1; i < V.length - 1; i++) P.push(...Pen.curve(off(V[i], V[i - 1]), off(V[i], V[i + 1]), 0, 4).map((p, j) => (j % 4 ? [lerp(p[0], V[i][0], 0.5 - Math.abs(j - 2) * 0.12), lerp(p[1], V[i][1], 0.5 - Math.abs(j - 2) * 0.12)] : p)));
P.push(V[V.length - 1]);
const out = [P[0]];
for (let i = 1; i < P.length; i++) {
const [a, b] = [P[i - 1], P[i]],
n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / d));
for (let j = 1; j <= n; j++) out.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n)]);
}
return out;
};
const apart = (L, a, b, gap) => {
for (let it = 0; it < 40; it++) {
let moved = false;
for (let i = 1; i < L.length; i++) {
const d = (L[i].w + L[i - 1].w) / 2 + gap - (L[i].x - L[i - 1].x);
if (d > 0.5) {
L[i - 1].x -= d / 2;
L[i].x += d / 2;
moved = true;
}
}
for (const l of L) l.x = clamp(l.x, a + l.w / 2, Math.max(a + l.w / 2, b - l.w / 2));
if (!moved) break;
}
};
const around = L => {
const a = Math.min(...L.map(b => b[0])),
b = Math.min(...L.map(b => b[1])),
c = Math.max(...L.map(b => b[2])),
d = Math.max(...L.map(b => b[3]));
return { x: (a + c) / 2, y: (b + d) / 2, w: c - a, h: d - b };
};
const OPEN = /^[（《「『“‘(\[{【]+$/,
SHUT = /^[，。、；：！？）》」』”’…—,.;:!?)\]}】%]+$/,
LAST = /[。！？!?.；;]$/;
const seek = (text, want, k, bad) => {
const [, w0, nth] = String(want == null ? "" : want).match(/^([\s\S]*?)(?:#(\d+))?$/),
w = w0.trim();
if (!w) return bad.push(["error", `“${k}”后面没写原文里的哪一段`]), null;
const cut = (a, b) => /\w/.test(a || "") && /\w/.test(b || ""),
hits = [],
loose = [];
for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) (cut(text[i - 1], w[0]) || cut(w[w.length - 1], text[i + w.length]) ? loose : hits).push(i);
const L = hits.length ? hits : loose,
n = +nth || 1;
if (L.length >= n) return [L[n - 1], L[n - 1] + w.length];
if (L.length) bad.push(["error", `“${k}”要的是第 ${n} 个“${w}”，原文里只有 ${L.length} 个`]);
else {
let p = w.length;
while (p && !text.includes(w.slice(0, p))) p--;
bad.push(["error", `原文里找不到“${k}”写的“${w}”。${p > 1 ? `抄到“${w.slice(0, p)}”还对得上，后面就不一样了；` : ""}要从 text 里一字不差地抄，标点和大小写也算`]);
}
return null;
};
const line = s => {
const m = String(s).match(/^\s*(.+?)\s*(?:->|→|=>)\s*(.+?)\s*(?:[:：]\s*(.*?)\s*)?$/);
return m && { from: m[1], to: m[2], t: m[3] || "" };
};
const names = v => (Array.isArray(v) ? v.map(String) : v ? String(v).split(/[\s,，、]+/) : []);
const read = s => {
const text = String(s.text || "").trim(),
bad = [],
zh = /[\u3400-\u9fff]/.test(text),
solo = c => c.charCodeAt(0) > 0x2e80 || (zh && /[“”‘’—…·]/.test(c)),
M = obj(s.means) || {},
C = Object.entries(obj(s.chunks) || {})
.map(([k, v]) => {
const o = obj(v) || { of: v };
return { k, spans: [].concat(o.of).map(p => seek(text, p, k, bad)).filter(Boolean), tint: o.tint, means: String(o.means || M[k] || "") };
})
.filter(c => c.spans.length);
for (const c of C) c.n = sum(c.spans.map(p => p[1] - p[0]));
const has = (c, i) => c.spans.some(p => p[0] <= i && i < p[1]),
edge = new Set(C.flatMap(c => c.spans.flat())),
T = [];
for (let i = 0, sp = false, nl = false; i < text.length; ) {
if (/\s/.test(text[i])) {
sp = true;
nl = nl || text[i++] === "\n";
continue;
}
let j = i + 1;
if (!solo(text[i])) while (j < text.length && !/\s/.test(text[j]) && !solo(text[j]) && !edge.has(j)) j++;
const w = text.slice(i, j),
own = C.filter(c => has(c, i)).sort((a, b) => a.n - b.n || C.indexOf(b) - C.indexOf(a))[0] || null;
T.push({ s: w, i: T.length, w: wide(w, 1), sp, nl, own, zh: solo(w[0]), shut: SHUT.test(w), open: OPEN.test(w), a: i });
sp = nl = false;
i = j;
}
for (const c of C) {
c.all = T.filter(t => has(c, t.a)).map(t => t.i);
c.own = T.filter(t => t.own === c).map(t => t.i);
c.up = C.filter(d => d !== c && (d.n > c.n || (d.n === c.n && C.indexOf(d) < C.indexOf(c))) && has(d, c.spans[0][0])).sort((a, b) => a.n - b.n)[0] || null;
for (const d of C) if (C.indexOf(d) > C.indexOf(c)) {
const both = T.filter(t => has(c, t.a) && has(d, t.a)).length,
size = x => T.filter(t => has(x, t.a)).length;
if (both && both < size(c) && both < size(d)) bad.push(["error", `“${c.k}”和“${d.k}”叠了一截，谁也没包住谁：两块要么分开，要么一块整个在另一块里面`]);
}
}
const main = names(s.main);
for (const c of C) {
c.main = main.includes(c.k);
for (let u = c.up; u; u = u.up) c.deep = (c.deep || 0) + 1;
}
const near = (i, d) => {
for (let j = i + d; T[j]; j += d) if (!T[j].shut && !T[j].open) return T[j];
return null;
};
for (const t of T) t.leaf = main.length > 0 && !(t.own && t.own.main);
for (const t of T)
if (t.leaf && !t.own && (t.shut || t.open)) {
const [a, b] = [near(t.i, -1), near(t.i, 1)];
t.loose = true;
t.leaf = !((!b && LAST.test(t.s)) || (a && b && !a.leaf && !b.leaf && T.slice(a.i, b.i).every(x => !x.leaf || x.shut || x.open)));
}
const arcs = [].concat(s.arcs || []).map(x => Object.assign(line(x) || {}, { src: String(x) }));
return { text, bad, C, T, zh, main, arcs, by: k => C.find(c => c.k === k), ifs: names(s.if), then: s.then ? String(s.then) : "" };
};
const spine = R => {
let out = "";
for (const t of R.T) if (!t.leaf) out += (out && !t.shut && (t.sp || (!t.zh && /\w$/.test(out))) ? " " : "") + t.s;
return out;
};
const flow = (T, ids, fs, W, hole = []) => {
const at = new Map(),
ends = [0];
let x = 0,
l = 0,
over = false;
const gap = (j, i) => (j == null ? 0 : T[i].sp || (i !== j + 1 && !T[i].zh && !T[j].zh && !T[i].shut) ? 0.28 : T[i].own !== T[j].own && !T[i].shut && !T[j].open ? 0.24 : 0) * fs + (hole.includes(j) ? fs : 0);
for (let n = 0; n < ids.length; ) {
let m = n + 1;
while (m < ids.length && (T[ids[m]].shut || T[ids[m - 1]].open || (ids[m] === ids[m - 1] + 1 && !T[ids[m]].sp && !T[ids[m]].zh && !T[ids[m - 1]].zh))) m++;
const G = ids.slice(n, m),
w = sum(G.map((i, k) => T[i].w * fs + (k ? gap(G[k - 1], i) : 0))),
d = x ? gap(ids[n - 1], ids[n]) : 0;
if (x && (x + d + w > W || T[ids[n]].nl)) {
l++;
x = 0;
} else x += d;
over = over || w > W;
G.forEach((i, k) => {
if (k) x += gap(G[k - 1], i);
at.set(i, { x, l });
x += T[i].w * fs;
});
ends[l] = x;
n = m;
}
return { at, n: ends.length, ends, over };
};
const runs = (T, ids, P) => {
const out = [];
for (const i of ids) {
const p = P[i],
w = T[i].w * p.s,
r = out[out.length - 1];
if (r && Math.abs(r.y - p.y) < 3 && p.x - r.x1 < p.s * 0.75 && p.x - r.x1 > -p.s * 0.3) {
r.x1 = p.x + w;
r.b = i;
} else out.push({ x0: p.x, x1: p.x + w, y: p.y, s: p.s, a: i, b: i });
}
return out;
};
const LAB = 28,
ROW = 47;
const seat = (R, ids, C, fs, x0, W, arcs) => {
const F = flow(R.T, ids, fs, W),
in0 = x0 + Math.max(0, W - Math.max(...F.ends)) / 2,
set = new Set(ids),
lv = new Map(),
roof = Array(F.n).fill(6),
foot = Array(F.n).fill(14),
P = {},
L = new Map(),
A = [];
for (const i of ids) P[i] = { x: in0 + F.at.get(i).x, y: F.at.get(i).l * 1e4, s: fs };
for (const c of C.slice().sort((a, b) => (b.deep || 0) - (a.deep || 0))) {
const rs = runs(R.T, c.all.filter(i => set.has(i)), P);
if (!rs.length) continue;
const r = rs.reduce((a, b) => (b.x1 - b.x0 > a.x1 - a.x0 + 1 ? b : a)),
l = r.y / 1e4;
for (const q of rs) {
const n = q.y / 1e4,
v = Math.max(-1, ...C.filter(d => d.up === c).map(d => (lv.get(d) || [])[n] ?? -1)) + 1;
lv.set(c, Object.assign(lv.get(c) || [], { [n]: Math.max(v, (lv.get(c) || [])[n] || 0) }));
}
for (const q of rs) foot[q.y / 1e4] = Math.max(foot[q.y / 1e4], lv.get(c)[q.y / 1e4] * ROW + (q === r ? ROW + 14 : 18));
L.set(c, { l, x: (r.x0 + r.x1) / 2, w: wide(c.k, LAB), lv: lv.get(c)[l], s: LAB });
}
for (let l = 0; l < F.n; l++)
for (let v = 0; v < 6; v++) {
const same = [...L.values()].filter(q => q.l === l && q.lv === v).sort((a, b) => a.x - b.x);
if (same.length > 1) apart(same, x0 - 10, x0 + W + 10, 16);
}
const own = c => runs(R.T, c.own.filter(i => set.has(i)), P);
for (const a of arcs) {
const [c, d] = [R.by(a.from), R.by(a.to)];
if (!c || !d || c === d) continue;
let best = null;
for (const u of own(c))
for (const v of own(d)) {
const far = Math.max(u.a - v.b, v.a - u.b);
if (!best || far < best.far) best = { far, u, v };
}
if (!best) continue;
const mid = r => (r.x0 + r.x1) / 2,
lean = (r, to) => mid(r) + Math.sign(to - mid(r)) * Math.min(36, (r.x1 - r.x0) / 4),
[l0, l1] = [best.u.y / 1e4, best.v.y / 1e4],
side = mid(best.u) + mid(best.v) < 2 * x0 + W ? x0 - 26 : x0 + W + 26,
[xa, xb] = [lean(best.u, l0 === l1 ? mid(best.v) : side), lean(best.v, l0 === l1 ? mid(best.u) : side)],
lw = wide(a.t, 26),
g = { a, l0, l1, xa, xb, side, lw };
if (l0 === l1) g.spans = [[l0, Math.min(xa, xb, (xa + xb - lw) / 2) - 8, Math.max(xa, xb, (xa + xb + lw) / 2) + 8]];
else g.spans = [[l0, Math.min(xa, side), Math.max(xa, side)], [l1, Math.min(xb, side), Math.max(xb, side)]];
A.push(g);
}
A.sort((a, b) => sum(a.spans.map(p => p[2] - p[1])) - sum(b.spans.map(p => p[2] - p[1])));
A.forEach((g, n) => {
g.lane = 0;
for (let ok = false; !ok; ) {
ok = !A.slice(0, n).some(h => h.lane === g.lane && h.spans.some(p => g.spans.some(r => r[0] === p[0] && r[1] < p[2] && p[1] < r[2])));
if (!ok) g.lane++;
}
for (const p of g.spans) roof[p[0]] = Math.max(roof[p[0]], g.lane * 58 + 24 + (g.a.t ? 40 : 10));
});
let y = 0;
const cy = roof.map((r, l) => {
const c = y + r + fs * 0.6;
y = c + fs * 0.6 + foot[l] + 8;
return c;
});
for (const i of ids) P[i].y = cy[F.at.get(i).l];
for (const q of L.values()) q.y = cy[q.l] + fs * 0.62 + q.lv * ROW + 9 + LAB * 0.6;
for (const g of A) {
const up = l => cy[l] - fs * 0.6 - 24 - g.lane * 58,
top = l => cy[l] - fs * 0.6;
if (g.l0 === g.l1) {
const H = (top(g.l0) - up(g.l0)) * 1.33;
g.P = cubic([g.xa, top(g.l0)], [g.xa, top(g.l0) - H], [g.xb, top(g.l0) - H], [g.xb, top(g.l0)], 30);
g.at = [(g.xa + g.xb) / 2, up(g.l0) - 20];
} else {
g.P = evenly([[g.xa, top(g.l0)], [g.xa, up(g.l0)], [g.side, up(g.l0)], [g.side, up(g.l1)], [g.xb, up(g.l1)], [g.xb, top(g.l1)]]);
const at0 = Math.abs(g.xa - g.side) > Math.abs(g.xb - g.side),
m = ((at0 ? g.xa : g.xb) + g.side) / 2;
g.at = [clamp(m, x0 + g.lw / 2 - 20, x0 + W - g.lw / 2 + 20), up(at0 ? g.l0 : g.l1) - 20];
}
}
return { P, L, A, h: y, over: F.over, lone: F.n > 1 && F.ends[F.n - 1] < fs * 2.7, cy, lv, l: i => (F.at.get(i) || { l: 0 }).l };
};
const bare = (R, C, fs, x0, W) => {
const main = R.T.filter(t => !t.leaf).map(t => t.i),
M = seat(R, main, C.filter(c => c.main), fs, x0, W, []),
G = [];
let last = null;
for (const t of R.T) {
if (!t.leaf || t.loose) continue;
let c = t.own;
while (c && c.up && !c.up.main) c = c.up;
if (last && last.c === c && (c || last.ids[last.ids.length - 1] === t.i - 1)) last.ids.push(t.i);
else G.push((last = { c, ids: [t.i] }));
}
const small = Math.max(24, Math.min(30, fs * 0.56)),
many = G.length > 6,
per = many ? W * 0.45 : (W - 30 * (G.length - 1)) / Math.max(1, G.length),
P = Object.assign({}, M.P),
L = new Map(M.L);
for (const g of G) {
g.F = flow(R.T, g.ids, small, Math.max(110, per));
g.w = Math.max(...g.F.ends, g.c ? wide(g.c.k, 24) : 0);
g.h = g.F.n * small * 1.25 + (g.c ? 36 : 6);
const pre = main.filter(i => i < g.ids[0]).pop(),
nxt = main.find(i => i > g.ids[0]),
q = P[pre != null ? pre : nxt];
if (q) g.pin = [pre != null ? q.x + R.T[pre].w * fs + fs * 0.13 : q.x - 8, q.y];
g.x = g.pin && q.y === M.cy[0] ? g.pin[0] : x0 + W / 2;
}
let h = 0;
for (let n = 0, rows = many ? Math.ceil(G.length / 6) : 1; n < rows; n++) {
const row = many ? G.slice(n * 6, n * 6 + 6) : G,
tall = Math.max(0, ...row.map(g => g.h));
if (!many) apart(row, x0, x0 + W, 30);
else row.reduce((x, g) => ((g.x = x + g.w / 2), x + g.w + 34), x0);
for (const g of row) {
const y = h + tall - g.h;
for (const i of g.ids) P[i] = { x: g.x - g.F.ends[g.F.at.get(i).l] / 2 + g.F.at.get(i).x, y: y + small * (0.62 + g.F.at.get(i).l * 1.25), s: small };
if (g.c) L.set(g.c, { x: g.x, y: h + tall - 16, s: 24, lv: 0 });
g.from = [g.x, h + tall + 4];
}
h += tall + 16;
}
const d = G.length ? h + 34 : 0;
for (const i of main) P[i] = { x: P[i].x, y: P[i].y + d, s: fs };
for (const c of M.L.keys()) L.set(c, Object.assign({}, M.L.get(c), { y: M.L.get(c).y + d }));
const hang = many ? [] : G.filter(g => g.pin && g.pin[1] === M.cy[0]).map(g => ({ g, P: cubic(g.from, [g.from[0], g.from[1] + 22], [g.pin[0], g.pin[1] + d - fs * 0.6 - 30], [g.pin[0], g.pin[1] + d - fs * 0.52], 14) }));
return { P, L, hang, h: d + M.h, lv: M.lv, l: M.l };
};
const rows = (R, x0, W, Rw, most) => {
const lw = Math.min(W * 0.26, Math.max(0, ...R.C.map(c => wide(c.k, LAB) + 24))),
T = R.T,
list = [],
walk = (up, a) => {
for (const c of R.C.filter(c => c.up === up).sort((p, q) => p.spans[0][0] - q.spans[0][0])) {
list.push({ c, ids: c.own.slice(), at: c.spans[0][0] });
walk(c);
}
};
walk(null);
for (const t of T)
if (!t.own) {
const r = list.find(r => r.ids.includes(t.i - 1)) || list[0];
if (r) r.ids.splice(r.ids.indexOf(t.i - 1) + 1, 0, t.i);
}
let out;
for (let fs = 42; fs >= 26; fs -= 2) {
const P = {},
L = new Map(),
dots = [];
let y = 0;
for (const r of list) {
const cut = r.c ? R.C.filter(c => c.up === r.c).map(c => r.ids.filter(i => i < c.all[0]).pop()).filter(p => p != null) : [],
x = x0 + lw + (r.c ? r.c.deep || 0 : 0) * 34,
F = flow(T, r.ids, fs, x0 + W - x - (cut.length ? fs : 0), cut),
m = r.c && r.c.means && Rw ? LE.wrap(r.c.means, 28, Rw) : [],
h = Math.max(F.n * fs * 1.32, m.length * 37) + 20,
t0 = y + (h - F.n * fs * 1.32) / 2;
for (const i of r.ids) P[i] = { x: x + F.at.get(i).x, y: t0 + fs * (0.64 + F.at.get(i).l * 1.32), s: fs };
if (r.c) L.set(r.c, { x: x - 14 - wide(r.c.k, LAB) / 2, y: t0 + fs * 0.66, s: LAB, lv: 0 });
dots.push(...cut);
Object.assign(r, { y: y + h / 2, x1: x + Math.max(...F.ends.map((e, l) => e + (l === F.n - 1 && cut.includes(r.ids[r.ids.length - 1]) ? fs : 0))) });
y += h;
}
out = { P, L, h: y, dots, list: list.map(r => Object.assign({}, r)), fs, lw };
if (y <= most) break;
}
return out;
};
const panel = (R, s, x0, W) => {
const fs = W < 330 ? 27 : 30,
cell = (k, sub, hid) => {
const L = sub ? LE.wrap(sub, 24, W - 112).slice(0, 2) : [];
if (L.join("").length < (sub || "").length) L[L.length - 1] = L[L.length - 1].slice(0, -1) + "…";
const n = LE.wrap(k, fs, W - 104);
return { k, n, L, hid, h: n.length * fs * 1.25 + L.length * 32 + 26 };
},
say = k => (R.by(k) ? R.by(k).means || R.by(k).spans.map(p => R.text.slice(p[0], p[1])).join(" … ") : ""),
B = R.ifs.map(k => cell(k, say(k)));
if (s.hidden) B.push(Object.assign(cell(String(s.hidden), "", true), { k: "hidden" }));
let y = 0;
for (const b of B) {
b.y = y + b.h / 2;
y += b.h + 16;
}
const end = cell(R.then || "结果", R.then ? say(R.then) : "");
return { x: x0 + W / 2, W, fs, B, end, y, bus: x0 + W - 12, h: y + 118 + end.h };
};
part("passage", {
glow: true,
z: 1,
grow: 1.7,
pace: { strip: 1.9, split: 1.9, ok: 0.8 },
inline: { w: 700, h: 500 },
make(s) {
const R = read(s),
law = R.ifs.length > 0,
W = s.w || (law ? 1280 : 1200),
most = (s.h || 640) - (s.t ? 56 : 0),
pw = law ? Math.min(430, W * 0.38) : 0,
cross = R.arcs.length ? 40 : 12,
tw = W - (law ? pw + 60 : 0) - cross * 2,
x0 = -W / 2 + cross,
ids = R.T.map(t => t.i),
right = !law && R.C.some(c => c.means),
Rw = right ? W * 0.34 : 0,
pan = law ? panel(R, s, W / 2 - pw, pw) : null;
let A, B, fs,
spare = null;
for (fs = s.fs || (W < 900 ? 46 : 58); ; fs -= 2) {
A = seat(R, ids, R.C, fs, x0, tw, R.arcs);
B = bare(R, R.C, fs, x0, tw);
const ok = !A.over && Math.max(A.h, B.h) <= most;
if (ok && !A.lone) break;
if (ok && !spare) spare = [A, B, fs];
if (fs <= 28 || (spare && spare[2] - fs > 7)) {
if (spare) [A, B, fs] = spare;
break;
}
}
const C = rows(R, -W / 2 + 6, W - 12 - (law ? pw + 60 : right ? Rw + 74 : 0), Rw, most),
tall = Math.max(A.h, B.h, C.h, pan ? pan.h : 0, 60),
h = tall + (s.t ? 56 : 0),
top = -h / 2 + (s.t ? 56 : 0);
for (const S of [A, B, C]) S.dy = top + (tall - S.h) / 2;
if (pan) pan.dy = top + (tall - pan.h) / 2;
const props = { strip: 0, split: 0 },
ok = obj(s.ok) || {};
for (const c of R.C) props[c.k + ".on"] = 1;
const sure = v => (v == null ? 1 : v === "?" ? 0.5 : +v);
for (const k of R.ifs) props[k + ".ok"] = sure(ok[k]);
if (s.hidden) Object.assign(props, { "hidden.on": 0, "hidden.ok": sure(ok.hidden) });
return { w: W, h, fs: 24, big: fs, R, A, B, C, pan, props, right: W / 2 - Rw, Rw, top };
},
hears(s) {
const out = [];
for (const [k, v] of Object.entries(obj(s.chunks) || {})) {
out.push([k, k]);
for (const x of [].concat(obj(v) ? v.of : v)) if (typeof x === "string" && !x.includes("#")) out.push([x, k]);
}
if (s.hidden) out.push([String(s.hidden), "hidden"]);
for (const a of [].concat(s.arcs || []).map(line)) if (a && a.t) out.push([a.t, a.from + ">" + a.to]);
return out;
},
lights: (o, p) => p.replace(/^(strip|split)$|\.(ok|on)$/, ""),
spots: o => o.g.R.C.map(c => c.k).concat(o.g.R.arcs.map(a => a.from + ">" + a.to), o.g.pan ? ["闸", "结果"] : [], o.spec.hidden ? ["hidden"] : []),
now(o, t) {
const { A, B, C, R } = o.g,
u = V(o, "strip", t),
v = V(o, "split", t);
const vy = step(0, 0.62, v),
vx = step(0.38, 1, v),
at = (a, b, c, leaf) => {
const w = leaf ? step(0, 0.65, u) : step(0.3, 1, u);
return { x: lerp(lerp(a.x, b.x, w), c.x, vx), y: lerp(lerp(a.y + A.dy, b.y + B.dy, w), c.y + C.dy, vy), s: lerp(lerp(a.s, b.s, w), c.s, vx) };
};
const P = R.T.map(q => {
const a = A.P[q.i],
b = B.P[q.i];
return at(a, b || Object.assign({}, a, { s: a.s * 0.6 }), C.P[q.i] || a, q.leaf);
});
const L = new Map(
R.C.map(c => {
const a = A.L.get(c),
b = B.L.get(c) || a,
d = C.L.get(c);
return [c, Object.assign(at(a, b, d, !c.main), { w: wide(c.k, LAB) })];
}),
);
return { P, L, u, v };
},
law(o, t) {
const { R, pan } = o.g,
k = o.spec.hidden ? V(o, "hidden.on", t) : 0,
ok = b => V(o, b.k + ".ok", t),
L = R.ifs.map(x => clamp(V(o, x + ".ok", t))),
any = o.spec.join === "or",
base = any ? Math.max(...L) : Math.min(...L),
out = o.spec.hidden ? lerp(base, Math.min(base, clamp(ok({ k: "hidden" }))), k) : base,
hb = pan.B.find(b => b.hid),
gate = pan.dy + pan.y + 30 - (hb ? (hb.h + 16) * (1 - k) : 0);
return { out, any, k, ok, gate, end: gate + 88 + pan.end.h / 2 };
},
box(o, key, t) {
const { R, A, pan } = o.g;
if (pan && (key === "闸" || key === "gate")) return { x: pan.x, y: this.law(o, t).gate, w: 260, h: 60 };
if (pan && (key === "结果" || (key === R.then && !R.by(key)))) return { x: pan.x, y: this.law(o, t).end, w: pan.W, h: pan.end.h };
if (o.spec.hidden && (key === "hidden" || key === o.spec.hidden)) {
const b = pan && pan.B.find(b => b.hid);
return b ? { x: pan.x, y: pan.dy + b.y, w: pan.W, h: b.h } : null;
}
const g = A.A.find(g => key === g.a.from + ">" + g.a.to);
if (g) return around([...g.P.map(p => [p[0], p[1] + A.dy, p[0], p[1] + A.dy]), [g.at[0] - g.lw / 2, g.at[1] + A.dy - 16, g.at[0] + g.lw / 2, g.at[1] + A.dy + 16]]);
const c = R.by(key);
if (!c) return null;
const { P, L, v } = this.now(o, t),
q = L.get(c),
r = runs(R.T, v > 0.5 ? c.own : c.all, P).map(r => [r.x0 - 4, r.y - r.s * 0.6, r.x1 + 4, r.y + r.s * 0.66]);
return around(r.concat([[q.x - q.w / 2, q.y - 18, q.x + q.w / 2, q.y + 18]]));
},
plug(o, key, t) {
const { R, pan } = o.g,
b = pan && pan.B.find(b => b.k === key);
return b || (pan && key === R.then) ? { x: pan.x - 17, y: b ? pan.dy + b.y : this.law(o, t).end, w: pan.W - 34, h: (b || pan.end).h } : null;
},
reads(o, t) {
if (!o.g.pan) return {};
const w = this.law(o, t);
return { 成立: w.out, 满足几条: sum(o.g.pan.B.map(b => clamp(w.ok(b)) * (b.hid ? w.k : 1))) };
},
draw(q, o, t, a) {
const g = o.g,
{ R, A, B, C, pan } = g,
{ P, L, u, v } = this.now(o, t),
N = R.T.length,
any = LE.anyHot(o, t),
on = c => V(o, c.k + ".on", t) * clamp(a * 3.2 - 1.5),
hot = c => LE.hot(o, t, c.k),
hue = c => c.tint || (c.main || !R.main.length ? "ink" : "mute"),
bold = c => c.main || !R.main.length;
kit.title(q, o, 0, -g.h / 2 + 24, t, a);
const order = R.C.slice().sort((x, y) => (x.deep || 0) - (y.deep || 0));
for (const c of order) {
const k = on(c),
h = hot(c);
if (k <= 0) continue;
for (const r of runs(R.T, h.u > 0 && v < 0.5 ? c.all : c.own, P)) {
const pts = Pen.rect((r.x0 + r.x1) / 2, r.y, (r.x1 - r.x0 + 10) * sm(k), r.s * 1.14, 8);
q.fill(pts, { c: q.col(c.tint || (bold(c) ? "ink" : "mute"), "soft"), a: 0.85 });
q.fill(pts, { c: q.col(h.c, "soft"), a: h.u });
}
}
for (const c of order) {
const k = on(c),
h = hot(c),
kid = c.all.filter(i => !c.own.includes(i)),
w = bold(c) ? 5.5 : 3.4;
if (k <= 0) continue;
const under = (ids, al) => {
if (al <= 0) return;
for (const r of runs(R.T, ids, P)) {
const lv = S => (S.lv.get(c) || [])[S.l(r.a)] || 0,
y = r.y + r.s * 0.62 + lerp(lerp(lv(A), lv(B), u), 0, v) * ROW,
pts = evenly([[r.x0, y], [Math.max(r.x0 + 6, r.x1), y]], 40);
q.line(pts, { c: hue(c), w, p: sm(k), a: al * (1 - h.u), seed: c.n + 3, rough: 0.8 });
q.line(pts, { c: h.c, w: w + 1.5, p: sm(k), a: al * h.u, seed: c.n + 3, rough: 0.8 });
}
};
if (v <= 0) under(c.all, 1);
else {
under(c.own, 1);
under(kid, 1 - v * 4);
}
const l = L.get(c),
lost = c.main ? 0 : R.main.length && c.up && !c.up.main ? u * (1 - v) : 0;
q.text(c.k, l.x, l.y, { s: l.s, c: h.u > 0.5 ? h.c : c.tint || (bold(c) ? "ink" : "mute"), wt: bold(c) ? 800 : 700, p: clamp(k * 1.6 - 0.5), a: (1 - lost) * clamp(Math.abs(1 - 2 * v) * 2 - 1) });
}
const lit = new Map(R.C.map(c => [c, hot(c).u]));
for (const k of R.T) {
const p = P[k.i],
pa = clamp((a * 2.1 - k.i / N) * 7);
let near = 0;
for (let c = k.own; c; c = c.up) near = Math.max(near, lit.get(c));
q.text(k.s, p.x, p.y, { s: p.s, al: "left", c: blend(q, "ink", "mute", Math.max(k.leaf ? u * 0.8 : 0, k.own ? 0 : v, any * (1 - near) * 0.45), "word"), p: pa, a: k.leaf && k.loose ? 1 - u * (1 - v) : 1 });
}
const hg = clamp(u * 2 - 1) * (1 - clamp(v * 3));
if (hg > 0) for (const h of B.hang) q.line(h.P.map(p => [p[0], p[1] + B.dy]), { c: "lead", w: 3, p: hg, rough: 0.6, seed: h.g.ids[0] + 2 });
const bend = clamp(a * 4 - 3) * (1 - clamp(Math.max(u, v) * 3));
if (bend > 0)
for (const e of A.A) {
const k = Math.min(on(R.by(e.a.from)), on(R.by(e.a.to))) * bend,
h = LE.hot(o, t, e.a.from + ">" + e.a.to, e.a.from),
c = h.u > 0.4 ? h.c : "ink";
q.arrow(e.P.map(p => [p[0], p[1] + A.dy]), { c, w: h.u > 0.4 ? 5.5 : 4, p: sm(k), hs: 17, rough: 1, seed: 5 + e.lane });
q.text(e.a.t, e.at[0], e.at[1] + A.dy, { s: 26, c, p: clamp(k * 2 - 1), halo: 7 });
}
const w = clamp(v * 4 - 3);
if (w > 0.1) {
for (const i of C.dots) q.text("…", C.P[i].x + R.T[i].w * C.fs + C.fs * 0.55, P[i].y - C.fs * 0.1, { s: C.fs, c: "mute", a: w });
for (const r of C.list) {
if (!r.c) continue;
const h = hot(r.c),
c = h.u > 0.4 ? h.c : "ink",
y = r.y + C.dy,
b = pan && pan.B.find(b => b.k === r.c.k),
sub = pan && (b ? pan.dy + b.y : r.c.k === R.then ? this.law(o, t).end : null),
to = pan ? [pan.x - pan.W / 2 - 10, sub] : r.c.means ? [g.right - 10, r.y + C.dy] : null;
if (to && to[1] != null) q.arrow(swing([r.x1 + 14, y], to), { c: h.u > 0.4 ? h.c : "mute", w: h.u > 0.4 ? 5 : 3.2, p: sm(w), hs: 15, rough: 0.7, seed: 9 });
if (!pan) q.text(r.c.means, g.right, r.y + C.dy, { s: 28, al: "left", max: g.Rw, c, wt: 600, p: clamp(w * 2 - 1) });
}
}
if (pan) this.court(q, o, t, clamp(a * 2 - 0.8));
},
court(q, o, t, a) {
if (a <= 0) return;
const { R, pan } = o.g,
w = this.law(o, t),
x0 = pan.x - pan.W / 2,
bw = pan.W - 34,
bx = x0 + bw / 2;
const face = (b, y, key, v, p, hid) => {
const h = LE.hot(o, t, key),
n = b.n.length * pan.fs * 1.25,
y0 = y - (n + b.L.length * 32) / 2;
q.solid(Pen.rect(bx, y, bw, b.h, 12), { fill: h.u > 0.4 ? q.col(h.c, "soft") : "card", c: h.u > 0.4 ? h.c : "ink", w: 4.5, p, dash: hid ? [13, 11] : null, seed: b.h | 0, shade: 5 });
q.text(b.n.join("\n"), x0 + 18, y0 + n / 2, { s: pan.fs, al: "left", lh: 1.25, wt: 800, c: h.u > 0.4 ? h.c : "ink", p: clamp(p * 2 - 1) });
if (b.L.length) q.text(b.L.join("\n"), x0 + 18, y0 + n + b.L.length * 16, { s: 24, al: "left", wt: 600, c: "mute", p: clamp(p * 2 - 1) });
const x = x0 + bw - 36,
e = clamp(p * 3 - 2);
q.line([[x - 14, y], [x - 4, y + 11], [x + 15, y - 14]], { c: "ok", w: 7, p: clamp(v * 2 - 1) * e, rough: 0.6 });
q.line([[x - 12, y - 12], [x + 12, y + 12]], { c: "bad", w: 7, p: clamp(1 - v * 2) * e, rough: 0.6 });
q.line([[x + 12, y - 12], [x - 12, y + 12]], { c: "bad", w: 7, p: clamp(1 - v * 3) * e, rough: 0.6 });
};
const gw = 236,
down = y => evenly([[x0 + bw, y], [pan.bus, y], [pan.bus, w.gate], [pan.x - 17 + gw / 2, w.gate]], 16);
const order = pan.B.map((b, i) => [b, i]).sort((x, y) => w.ok(x[0]) - w.ok(y[0]));
order.forEach(([b, i]) => {
const p = clamp(a * 2 - i * 0.18) * (b.hid ? w.k : 1),
v = clamp(w.ok(b)),
y = pan.dy + b.y;
if (p <= 0) return;
q.line(down(y), { c: v > 0.5 ? "ink" : "lead", w: v > 0.5 ? 4.5 : 3, p: clamp(p * 2 - 1), dash: v > 0.5 ? null : [10, 10], rough: 0.5, seed: i + 2 });
face(b, y, b.k, v, clamp(p * 1.5), b.hid);
});
const p = clamp(a * 2 - 0.7),
pass = w.out > 0.5,
gx = pan.x - 17,
gh = LE.hot(o, t, "闸", "gate");
q.solid(Pen.rect(gx, w.gate, gw, 54, 27), { fill: gh.u > 0.4 ? q.col("key", "soft") : "card", p, w: 4.5, shade: 4, seed: 8 });
const say = w.any ? "有一条就够" : "缺一条都不行",
one = R.ifs.length < 2 ? 1 - w.k : 0;
q.text("所以", gx, w.gate, { s: 28, p: clamp(p * 2 - 1), a: clamp(one * 2 - 1) });
q.text(say, gx, w.gate, { s: 28, p: clamp(p * 2 - 1), a: clamp(1 - one * 2) });
q.arrow(evenly([[gx, w.gate + 29], [gx, w.end - pan.end.h / 2 - 5]], 8), { c: pass ? "ink" : "lead", w: pass ? 5.5 : 3.5, p: clamp(p * 2 - 1), hs: 17, rough: 0.5 });
face(pan.end, w.end, R.then || "结果", w.out, clamp(a * 2 - 0.9) || 0);
},
tell(o, t) {
const { R, pan } = o.g,
L = [];
if (V(o, "strip", t) > 0.5) L.push(`枝叶收起来了，只剩主干：${spine(R)}`);
else L.push(`原文“${R.text}”，标出了${R.C.map(c => c.k).join("、")}`);
if (V(o, "split", t) > 0.5) L.push("散开成一块一行");
if (pan) {
const w = this.law(o, t);
L.push(`${w.any ? "有一条就够" : "缺一条都不行"}：${pan.B.filter(b => !b.hid || w.k > 0.5).map(b => `${b.hid ? "没说出口的“" + o.spec.hidden + "”" : b.k}${w.ok(b) > 0.5 ? "满足" : "没满足"}`).join("，")}，所以${R.then || "结果"}${w.out > 0.5 ? "成立" : "不成立"}`);
}
return L.join("；");
},
check(o, say, film) {
const s = o.spec,
{ R, big } = o.g,
have = R.C.map(c => c.k).join("、");
if (!R.text) return say("error", '没写原文：写成 "text": "The book that you lent me is on the desk."');
if (!Object.keys(obj(s.chunks) || {}).length) return say("error", '没写怎么拆：写成 "chunks": { "主语": "The book", "谓语": "is" }，后面照抄原文里的一段');
R.bad.forEach(b => say(...b));
named(Object.keys(s.chunks), say, "一块");
for (const c of R.C) tinted(c.tint, say, c.k);
const miss = (L, what) => L.filter(k => !(k in s.chunks)).forEach(k => say("error", `${what}里的“${k}”不在 chunks 里；有的是：${have}`));
miss(R.main, "main ");
miss(R.ifs, "if ");
miss(Object.keys(obj(s.means) || {}), "means ");
for (const a of R.arcs) a.from ? miss([a.from, a.to], `arcs“${a.src}”`) : say("error", `arcs 里的“${a.src}”看不懂：写成 "定语 -> 主语 : 说的是哪本"`);
if (!R.main.length && used(o, film, "strip")) say("error", 'strip 要收起枝叶，可没写哪几块是主干：加上 "main": ["主语", "谓语", "宾语"]');
if (used(o, film, "split") && !R.ifs.length && !R.C.some(c => c.means)) say("warn", '散开以后右边是空的：加上 "means": { "定语": "它管什么" }，一块写一句');
if (R.main.length) {
const words = R.T.filter(t => !t.leaf && !t.shut && !t.open).length;
if (!words) say("error", "main 里的几块在原文里一个字都没找到，主干是空的");
say("info", `主干连起来念是“${spine(R)}”，自己念一遍通不通`);
}
if (R.ifs.length && !s.then) say("error", '写了 if 没写 then：条件凑齐了会怎样？写成 "then": "后果"');
if (R.then && !R.by(R.then)) say("warn", `then 写的“${R.then}”不在 chunks 里，散开时它和原文连不上线；最好写成 chunks 里的一块`);
if (s.join && !["and", "or"].includes(s.join)) say("error", `join 只有两种："and" 缺一条都不行，"or" 有一条就够；写的是“${s.join}”`);
if (R.ifs.length > 1 && !s.join) say("warn", '几个条件是缺一不可，还是有一个就行？写明 "join": "and" 或者 "or"');
if (s.hidden && !R.ifs.length) say("error", "hidden 是藏在论证里的前提，要和 if、then 写在一起");
else if (s.hidden && !used(o, film, "hidden.on")) say("warn", `hidden 一直藏着没露面：讲到它时写 show 图.hidden`);
if (big <= 28) say("warn", `原文有 ${R.text.length} 个字，字只能排到 ${big} 号：只留要讲的那一句，或者拆成两幕`);
if (R.C.length > 8) say("warn", `一下子拆成 ${R.C.length} 块，记不住：先拆成四五块，细的下一幕再拆`);
},
});
const rule = (src, name) => {
const s = String(src).trim(),
m = s.match(/^(?:(.+?)\s*(?:\+\s*(.+?)\s*)?(?:->|→)\s*(.+?)|(跟着?多数))\s*[:：]\s*(\d*\.?\d+)(%?)$/);
return m ? { name, src: s, a: m[1], b: m[2], c: m[3], most: !!m[4], p: m[6] ? +m[5] / 100 : +m[5] } : { name, src: s, bad: true, p: 0 };
};
const SLOW = 0.16;
const dice = (o, name) => {
const { n, steps, C } = o.g;
o.dice = o.dice || {};
if (o.dice[name]) return o.dice[name];
const r = rng(`骰子${name}`),
who = new Uint16Array(n * steps),
u = new Float32Array(n * steps),
P = Array.from({ length: n }, (_, i) => i),
mix = () => {
for (let i = n - 1; i > 0; i--) {
const j = (r() * (i + 1)) | 0;
[P[i], P[j]] = [P[j], P[i]];
}
};
for (let s = 0; s < steps; s++) {
mix();
for (let i = 0; i < n; i++) u[s * n + i] = (P[i] + r()) / n;
if (name[0] === "邻")
for (let i = 0; i < n; i++) {
let j = -1;
for (let k = 0; k < 9 && (j < 0 || j >= n); k++) {
const a = (r() * 8) | 0,
d = a + (a > 3),
x = (i % C) + (d % 3) - 1,
y = ((i / C) | 0) + ((d / 3) | 0) - 1;
j = x < 0 || x >= C || y < 0 ? -1 : y * C + x;
}
who[s * n + i] = j < 0 || j >= n ? i : j;
}
else {
mix();
for (let i = 0; i < n; i++) who[s * n + i] = P[i];
}
}
return (o.dice[name] = { who, u });
};
const live = (o, P) => {
const key = P.join(),
{ n, steps, S, R, order } = o.g;
if (o.runs.has(key)) return o.runs.get(key);
const [meet, near] = P,
ps = P.slice(2, 2 + R.length),
st = P.slice(2 + R.length),
at = new Uint8Array(n * (steps + 1)).fill(o.g.base),
N = S.map(() => new Float32Array(steps + 1)),
hit = R.map(() => new Float32Array(steps + 2)),
M = Math.ceil(meet - 1e-9),
slot = Array.from({ length: M }, (_, m) => [dice(o, "碰" + m), near > 0 ? dice(o, "邻" + m) : null]),
own = R.map((r, i) => (r.b == null ? dice(o, "己" + i).u : null)),
free = new Uint8Array(n).fill(1);
S.forEach((s, k) => {
let left = k === o.g.base ? 0 : Math.round(st[k]);
for (const i of order[k]) if (left > 0 && free[i]) (at[i] = k), (free[i] = 0), left--;
});
for (let s = 0; s <= steps; s++) {
const z = s * n;
for (let i = 0; i < n; i++) N[at[z + i]][s]++;
if (s === steps) break;
for (let i = 0; i < n; i++) {
const me = at[z + i],
meets = m => at[z + (slot[m][1] && slot[m][1].u[z + i] < near ? slot[m][1].who[z + i] : slot[m][0].who[z + i])];
let to = me;
for (let k = 0; k < R.length && to === me; k++) {
const r = R[k];
if (r.most) {
if (own[k][z + i] >= ps[k]) continue;
const T = S.map(() => 0);
for (let m = 0; m < M; m++) T[meets(m)]++;
const top = Math.max(...T);
if (top > T[me]) to = T.indexOf(top);
} else if (r.ia !== me) continue;
else if (r.b == null) to = own[k][z + i] < ps[k] ? r.ic : me;
else for (let m = 0; m < M && to === me; m++) if (slot[m][0].u[z + i] < ps[k] * Math.min(1, meet - m) && meets(m) === r.ib) to = r.ic;
if (to !== me) hit[k][s + 1]++;
}
at[z + n + i] = to;
}
}
const out = { key, at, N, hit };
if (o.runs.size > 300) o.runs.clear();
o.runs.set(key, out);
return out;
};
part("crowd", {
glow: true,
z: 1,
grow: 1.5,
pace: { now: 4, apart: 1.8, meet: 1.5, near: 1.5, start: 1.5 },
inline: { w: 700, h: 500 },
make(s) {
const W = s.w || 1240,
H = s.h || 620,
n = clamp(Math.round(+s.n || 200), 10, 600),
steps = clamp(Math.round(+s.steps || 60), 5, 300),
tone = ["mute", "bad", "ok", "flow", "ink"],
S = Object.entries(obj(s.states) || { 没变: {}, 变了: { start: 3 } }).map(([k, v], i) => Object.assign({ k, tint: tone[i % 5] }, obj(v))),
idx = k => S.findIndex(x => x.k === k),
base = Math.max(0, S.findIndex(x => x.start == null)),
R = (Array.isArray(s.rules) ? s.rules.map((r, i) => rule(r, "规矩" + (i + 1))) : Object.entries(obj(s.rules) || {}).map(([k, r]) => rule(r, k))).map(r => Object.assign(r, { ia: idx(r.a), ib: idx(r.b), ic: idx(r.c) })),
ok = R.filter(r => !r.bad && (r.most || (r.ia >= 0 && r.ic >= 0 && (r.b == null || r.ib >= 0)))),
small = W < 900,
rh = 44,
unit = s.stepName || "步",
long = (r, fs) => wide(r.name + (r.most ? "每三三看 99 个，99% 会跟着多数" : r.b != null ? "碰每三三碰 99 个，每次 99%" : "每三三 99%") + "刚变 99 个", fs) + (r.most ? 50 : r.b != null ? 180 : 130),
far = f => Math.max(0, ...ok.map(r => long(r, f))),
rf = small || far(26) > W / 2 - 10 ? 24 : 26,
cols = ok.length > 1 && far(rf) < W / 2 - 10 ? 2 : 1,
top = -H / 2 + (s.t ? 52 : 4) + 50,
bot = H / 2 - Math.ceil(ok.length / cols) * rh - 12,
LW = W * (small ? 0.4 : 0.42),
LH = bot - top - 84,
C = Math.max(2, Math.round(Math.sqrt((n * LW) / LH))),
tail = n % C ? (C - (n % C)) / 2 : 0,
z = Math.min(LW / C, LH / Math.ceil(n / C)),
K = S.length,
rc = Math.max(1, Math.ceil(Math.sqrt((n * LW) / K / LH))),
rz = Math.min((LW / K - 14) / rc, (LH - 10) / Math.ceil(n / rc)),
r = rng("座位" + n),
shuffle = () => {
const P = Array.from({ length: n }, (_, i) => [r(), i]);
return P.sort((a, b) => a[0] - b[0]).map(p => p[1]);
},
seat = shuffle(),
X0 = -W / 2 + 8;
const dots = seat.map((q, i) => ({
x: X0 + LW / 2 + ((i % C) + (i >= n - (n % C) ? tail : 0) - (C - 1) / 2) * z + (r() - 0.5) * z * 0.16,
y: top + LH / 2 + (((i / C) | 0) - (Math.ceil(n / C) - 1) / 2) * z + (r() - 0.5) * z * 0.16,
rx: ((q % rc) - (rc - 1) / 2) * rz + (r() - 0.5) * rz * 0.2,
ry: top + LH / 2 + (((q / rc) | 0) - (Math.ceil(n / rc) - 1) / 2) * rz + (r() - 0.5) * rz * 0.2,
d: r(),
}));
const props = { now: 0, meet: s.meet == null ? 1 : +s.meet, near: 0, apart: 0 };
for (const r of ok) props[r.name] = clamp(r.p);
const many = v => (/%$/.test(v) ? (parseFloat(v) / 100) * n : +v || 0);
for (const x of S) Object.assign(props, { [x.k + ".start"]: many(x.start), [x.k + ".peak"]: 0 });
const one = S.filter(x => x.start != null);
return {
w: W, h: H, fs: 24, small, n, steps, S, R: ok, all: R, base, C, z, rz, K, LW, LH, X0, top, bot, dots, props, rh, cols,
order: S.map(shuffle),
alias: one.length ? { start: one[0].k + ".start", peak: one[0].k + ".peak" } : {},
unit, rf, long: far(rf),
B: { x0: X0 + LW + (small ? 72 : 96), x1: W / 2 - 34, y0: bot - 84, y1: top + 62 },
};
},
hears: s => Object.keys(obj(s.states) || {}).concat(Object.keys(obj(s.rules) || {})).map(k => [k, k]),
lights: (o, p) => (/^(now|meet|near|apart)$/.test(p) ? "" : p.split(".")[0]),
spots: o => o.g.S.concat(o.g.R.map(r => ({ k: r.name }))).map(x => x.k).concat("点", "曲线"),
prepare(o, film) {
o.runs = o.runs || new Map();
if (!used(o, film, "now") && o.spec.now == null) o.tr.now.k[0].from = o.tr.now.k[0].to = o.g.steps;
return { was: live(o, this.set(o, -1)) };
},
set: (o, t) => ["meet", "near", ...o.g.R.map(r => r.name), ...o.g.S.map(s => s.k + ".start")].map((k, i) => +V(o, k, t).toFixed(i && i < 2 + o.g.R.length ? 4 : 2)),
life(o, t) {
let a = -1e9,
b = 1e9;
for (const k in o.tr) {
const s = o.tr[k].seg(t);
if (t < s.b && k !== "now" && k !== "appear" && k !== "apart") (a = Math.max(a, s.a)), (b = Math.min(b, s.b));
}
if (b > 1e8) {
const A = live(o, this.set(o, t));
return { A, B: A, f: 0 };
}
const t0 = a + Math.floor((t - a) / SLOW) * SLOW,
t1 = Math.min(b, t0 + SLOW);
return { A: live(o, this.set(o, t0)), B: live(o, this.set(o, t1)), f: clamp((t - t0) / (t1 - t0 || 1)) };
},
count(L, k, s) {
const i = Math.floor(s),
v = X => lerp(X.N[k][i], X.N[k][Math.min(i + 1, X.N[k].length - 1)], s - i);
return lerp(v(L.A), v(L.B), L.f);
},
at: (o, t) => clamp(V(o, "now", t), 0, o.g.steps),
reads(o, t) {
const L = this.life(o, t),
s = this.at(o, t),
{ S, R, n } = o.g,
out = { 第几步: s };
S.forEach((x, i) => {
const v = this.count(L, i, s);
let m = v;
for (let j = 0; j <= s; j++) m = Math.max(m, this.count(L, i, j));
Object.assign(out, { [x.k]: v, [x.k + "占比"]: (v / n) * 100, [x.k + "最多"]: m });
});
const st = Math.ceil(s);
R.forEach((r, k) => (out[r.name + "刚变"] = lerp(L.A.hit[k][st], L.B.hit[k][st], L.f)));
return out;
},
chip(o, i) {
const { S, small, top } = o.g,
fs = small ? 26 : 30,
ws = S.map(s => wide(s.k + " 100%", fs) + 74),
x = -sum(ws) / 2 + sum(ws.slice(0, i));
return { x, y: top - 26, w: ws[i], fs, h: 42 };
},
line(o, k) {
const { X0, w, cols, bot, rh, long } = o.g;
return { x: X0 + (k % cols) * (w / cols), y: bot + 12 + (Math.floor(k / cols) + 0.5) * rh, w: Math.min(w / cols - 24, long), h: rh - 4 };
},
box(o, key) {
const { S, R, X0, LW, LH, top, B } = o.g,
i = S.findIndex(s => s.k === key),
k = R.findIndex(r => r.name === key);
if (key === "点") return { x: X0 + LW / 2, y: top + LH / 2, w: LW, h: LH };
if (key === "曲线") return { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, w: B.x1 - B.x0 + 40, h: B.y0 - B.y1 + 40 };
const c = i >= 0 ? this.chip(o, i) : k >= 0 ? this.line(o, k) : null;
return c && { x: c.x + c.w / 2 - (i >= 0 ? 16 : 0), y: c.y, w: c.w - (i >= 0 ? 22 : 0), h: c.h };
},
draw(q, o, t, a) {
const g = o.g,
{ S, R, n, z, dots, B, K, LW, LH, X0, top, unit } = g,
L = this.life(o, t),
now = this.at(o, t),
s0 = Math.min(Math.floor(now), g.steps - 1),
go = now - s0,
ap = V(o, "apart", t),
hs = S.map(s => LE.hot(o, t, s.k)),
any = Math.max(...hs.map(h => h.u)),
dim = i => 1 - 0.72 * any * (1 - hs[i].u),
part = S.map((s, i) => (this.count(L, i, now) / n) * 100),
up = part.map((v, i) => [v % 1, i]).sort((x, y) => y[0] - x[0]).slice(0, Math.round(100 - sum(part.map(Math.floor)))).map(x => x[1]);
kit.title(q, o, 0, -g.h / 2 + 24, t, a);
S.forEach((s, i) => {
const c = this.chip(o, i),
p = clamp(a * 3 - 0.5 - i * 0.2);
kit.swash(q, c.x + c.w / 2 - 16, c.y, c.w - 22, c.h, hs[i]);
q.solid(Pen.oval(c.x + 14, c.y, 12), { fill: s.tint, w: 3, p, shade: 0, seed: i, rough: 0.5 });
q.text(s.k, c.x + 36, c.y, { s: c.fs, al: "left", c: hs[i].u > 0.4 ? hs[i].c : "ink", p });
q.text(Math.floor(part[i]) + up.includes(i) + "%", c.x + 44 + wide(s.k, c.fs), c.y, { s: c.fs, al: "left", wt: 800, c: s.tint, a: p });
});
const rw = LW / K,
room = i => X0 + rw * (i + 0.5),
wall = sm(ap) * a;
if (wall > 0) {
q.line(Pen.rect(X0 + LW / 2, top + LH / 2, LW, LH + 8, 10), { w: 4.5, close: true, p: wall, seed: 4 });
for (let i = 0; i < K; i++) {
if (i) q.line(evenly([[X0 + rw * i, top - 4], [X0 + rw * i, top + LH + 4]], 50), { c: "mute", w: 3, p: wall, dash: [14, 12], rough: 0.6 });
q.text(S[i].k, room(i), top + LH + 32, { s: 26, c: S[i].tint, p: clamp(wall * 2 - 1) });
}
}
const rad = lerp(z, g.rz, sm(ap)) * 0.37,
look = (X, i) => {
const d = dots[i],
m = X.at[s0 * n + i],
e = X.at[(s0 + 1) * n + i],
u = m === e ? 0 : clamp(go * 1.7 - d.d * 0.7);
return { m, e, u, x: lerp(d.x, lerp(room(m), room(e), sm(u)) + d.rx, ap), y: lerp(d.y, d.ry, ap) };
};
for (let i = 0; i < n; i++) {
const p = ease.back(clamp(a * 2.4 - dots[i].d * 1.2)),
A = look(L.A, i),
E = L.f ? look(L.B, i) : A,
x = lerp(A.x, E.x, L.f),
y = lerp(A.y, E.y, L.f),
ink = (l, al) => {
if (p <= 0 || al <= 0) return;
q.fill(Pen.oval(x, y, rad * p), { c: S[l.m].tint, a: al * dim(l.m) });
if (l.u > 0) q.fill(Pen.oval(x, y, rad * p * l.u), { c: S[l.e].tint, a: al * dim(l.e) });
};
ink(A, 1);
if (E !== A && (E.m !== A.m || E.e !== A.e)) ink(E, L.f);
}
const ax = kit.axes(q, B, [`第几${unit}`, 0, g.steps], ["占多少", 0, 100, "%"], clamp(a * 1.6 - 0.4), { ticks: g.small ? 3 : 5, name: 26 }),
f = clamp(a * 3 - 2),
path = (get, to) => {
const P = [];
for (let s = 0; s < to; s++) P.push([ax.X(s), ax.Y(get(s))]);
P.push([ax.X(to), ax.Y(get(to))]);
return P;
};
const was = o.sim.was,
old = { A: was, B: was, f: 0 },
far = L.A === was && !L.f ? 0 : L.A === was ? L.f : L.B === was ? 1 - L.f : 1,
end = now * f;
if (far > 0 && end > 0.05) {
S.forEach((s, i) => s.tint !== "mute" && q.line(path(x => (this.count(old, i, x) / n) * 100, end), { c: s.tint, w: 3, a: 0.6 * far, dash: [9, 10], rough: 0 }));
q.line([[B.x1 - 150, B.y1 - 34], [B.x1 - 108, B.y1 - 34]], { c: "mute", w: 3, a: far, dash: [9, 10], rough: 0 });
q.text("拧之前", B.x1 - 98, B.y1 - 34, { s: 24, al: "left", c: "mute", a: far });
}
S.forEach((s, i) => {
if (end <= 0.01) return;
const v = x => (this.count(L, i, x) / n) * 100,
P = path(v, end),
e = P[P.length - 1];
q.line(P, { c: s.tint, w: lerp(s.tint === "mute" ? 5 : 6.5, 9, hs[i].u), a: dim(i), rough: 0 });
q.fill(Pen.oval(e[0], e[1], 9), { c: s.tint, a: dim(i) });
const pk = V(o, s.k + ".peak", t) * f;
if (pk > 0) {
let m = 0;
for (let x = 1; x <= end; x++) if (v(x) > v(m)) m = x;
const y = ax.Y(v(m));
q.line([[B.x0, y], [ax.X(m), y]], { c: s.tint, w: 3, p: pk, dash: [6, 9], rough: 0 });
q.tag(`最多 ${Math.round(v(m))}%`, clamp(ax.X(m), B.x0 + 80, B.x1 - 70), Math.max(y - 34, B.y1 - 6), { s: 26, c: s.tint, p: pk });
}
});
R.forEach((r, k) => {
const c = this.line(o, k),
h = LE.hot(o, t, r.name),
p = clamp(a * 3 - 1.4 - k * 0.2),
v = V(o, r.name, t),
meet = kit.num(V(o, "meet", t), 1),
fs = g.rf,
col = h.u > 0.4 ? h.c : "ink";
if (p <= 0) return;
kit.swash(q, c.x + c.w / 2 - 6, c.y, c.w + 8, c.h, h);
let x = c.x + 4;
const word = (s, o) => (q.text(s, x, c.y, Object.assign({ s: fs, al: "left", c: col, p }, o)), (x += wide(s, fs) + 12)),
blob = i => (q.solid(Pen.oval(x + 11, c.y, 11), { fill: S[i].tint, w: 3, p, shade: 0, seed: i, rough: 0.5 }), (x += 34));
if (!/^规矩\d+$/.test(r.name)) word(r.name, { wt: 800 });
if (!r.most) {
blob(r.ia);
if (r.b != null) word("碰", { c: "mute" }), blob(r.ib);
q.arrow([[x - 2, c.y], [x + 14, c.y], [x + 30, c.y]], { p, w: 3.5, hs: 13, rough: 0.3 });
x += 42;
blob(r.ic);
}
word(r.most ? `每${unit}看 ${meet} 个，${kit.pct(v)} 会跟着多数` : r.b != null ? `每${unit}碰 ${meet} 个${V(o, "near", t) > 0.5 ? "邻居" : ""}，每次 ${kit.pct(v)}` : `每${unit} ${kit.pct(v)}`, { wt: 600 });
const st = Math.ceil(now),
hit = lerp(L.A.hit[k][st], L.B.hit[k][st], L.f);
if (st > 0) q.text(`刚变 ${Math.round(hit)} 个`, x + 12, c.y, { s: 24, al: "left", c: "mute", a: p });
});
},
tell(o, t) {
const L = this.life(o, t),
s = this.at(o, t),
{ S, R, n, unit } = o.g;
return `第 ${Math.round(s)} ${unit}，${n} 个里：${S.map((x, i) => `${x.k} ${Math.round(this.count(L, i, s))} 个`).join("，")}。规矩：${R.map(r => `${r.src.replace(/[:：][^:：]*$/, "")}${kit.pct(V(o, r.name, t))}`).join("；")}，每${unit}碰 ${kit.num(V(o, "meet", t), 1)} 个`;
},
check(o, say) {
const s = o.spec,
{ S, all, n } = o.g,
have = S.map(x => x.k).join("、");
if (!obj(s.states) || S.length < 2) return say("error", '至少要两种状态：写成 "states": { "没得过": {}, "正病着": { "start": 3 } }');
if (!all.length) return say("error", '没写规矩：写成 "rules": { "传染": "没得过 + 正病着 -> 正病着 : 0.4", "好转": "正病着 -> 好了 : 0.15" }');
named(S.map(x => x.k).concat(all.map(r => r.name)), say, "状态和规矩");
for (const r of all) {
if (r.bad) say("error", `规矩“${r.src}”看不懂。三种写法："甲 + 乙 -> 丙 : 0.4"（甲碰上乙就变丙）、"甲 -> 乙 : 0.1"（自己变）、"跟多数 : 0.3"`);
else if (!r.most) {
for (const k of [r.a, r.b, r.c]) if (k != null && !S.some(x => x.k === k)) say("error", `规矩“${r.src}”里的“${k}”不在 states 里；有的是：${have}`);
if (r.a === r.c) say("error", `规矩“${r.src}”谁也没变：头一个写会变的那个，像“没得过 + 正病着 -> 正病着”`);
}
if (r.p > 1) say("error", `规矩“${r.src}”最后是几成的可能，写 0 到 1 之间的数，像 0.4`);
if (r.name in { now: 1, meet: 1, near: 1, apart: 1 } || S.some(x => x.k === r.name)) say("error", `规矩的名字“${r.name}”和别的旋钮重了，换一个`);
}
const T = S.map(x => x.tint),
st = sum(S.map(x => V(o, x.k + ".start", -1)));
S.forEach(x => tinted(x.tint, say, x.k));
const dup = T.find((c, i) => T.indexOf(c) < i);
if (dup) say("warn", `有两种状态都是 ${dup} 色，分不出谁是谁：各给一个不同的 tint`);
if (st > n) say("error", `start 加起来有 ${st} 个，可一共才 ${n} 个`);
if (S.every(x => x.start == null)) say("warn", '没写谁一开始就在：给一种状态加 "start": 3');
if (o.g.small ? n > 250 : n > 400) say("warn", `${n} 个点太密，看不清单个的：200 个左右正好`);
if (S.length > 5) say("warn", "状态超过五种，颜色分不开：合并几种");
const was = o.sim && o.sim.was;
if (was && all.every(r => !r.bad) && was.N.every(N => N.every(v => v === N[0])) && was.hit.every(h => h.every(v => !v))) say("warn", "从头走到尾，一个点都没变过：看看 start 是不是 0，规矩的头一个写对没有");
},
});
const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const trace = src => {
const d = String(src == null ? "" : src),
subs = [];
let i = 0,
cmd = "",
x = 0,
y = 0,
cur = null,
ctl = null;
const skip = () => {
while (i < d.length && /[\s,]/.test(d[i])) i++;
},
num = flag => {
skip();
const re = flag ? /[01]/y : /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy;
re.lastIndex = i;
const m = re.exec(d);
if (!m) throw i;
i = re.lastIndex;
return +m[0];
},
to = (a, b) => cur.p.push([(x = a), (y = b)]),
bez = (a, b, c) => {
const n = clamp(Math.ceil((Math.hypot(a[0] - x, a[1] - y) + Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 5), 8, 36);
cur.p.push(...cubic([x, y], a, b, c, n).slice(1));
[x, y] = c;
},
arc = (rx, ry, rot, big, way, a, b) => {
const f = (rot * Math.PI) / 180,
[cs, sn] = [Math.cos(f), Math.sin(f)],
[hx, hy] = [(x - a) / 2, (y - b) / 2],
[px, py] = [cs * hx + sn * hy, cs * hy - sn * hx];
(rx = Math.abs(rx)), (ry = Math.abs(ry));
if (!rx || !ry || (x === a && y === b)) return to(a, b);
const l = Math.max(1, Math.sqrt((px / rx) ** 2 + (py / ry) ** 2));
(rx *= l), (ry *= l);
const k = (big === way ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 / ((rx * py) ** 2 + (ry * px) ** 2) - 1)),
[ux, uy] = [(k * rx * py) / ry, (-k * ry * px) / rx],
[cx, cy] = [cs * ux - sn * uy + (x + a) / 2, sn * ux + cs * uy + (y + b) / 2],
t0 = Math.atan2((py - uy) / ry, (px - ux) / rx);
let dt = Math.atan2((-py - uy) / ry, (-px - ux) / rx) - t0;
if (way && dt < 0) dt += 2 * Math.PI;
if (!way && dt > 0) dt -= 2 * Math.PI;
const n = Math.max(3, Math.ceil(Math.abs(dt) / 0.16));
for (let j = 1; j < n; j++) {
const [u, v] = [rx * Math.cos(t0 + (dt * j) / n), ry * Math.sin(t0 + (dt * j) / n)];
cur.p.push([cx + cs * u - sn * v, cy + sn * u + cs * v]);
}
to(a, b);
};
try {
for (skip(); i < d.length; skip()) {
const at = i;
if (/[a-z]/i.test(d[i])) cmd = d[i++];
else if (!cmd || /z/i.test(cmd)) throw at;
const C = cmd.toUpperCase(),
rel = cmd !== C;
if (!(C in ARGS) || (!cur && C !== "M")) throw at;
if (C === "Z") {
cur.close = true;
[x, y] = cur.p[0];
ctl = null;
continue;
}
const v = Array.from({ length: ARGS[C] }, (_, n) => num(C === "A" && (n === 3 || n === 4))),
[ox, oy] = rel ? [x, y] : [0, 0],
P = [];
for (let n = C === "A" ? 5 : 0; n + 1 < v.length; n += 2) P.push([v[n] + ox, v[n + 1] + oy]);
if (cur && cur.close && C !== "M") subs.push((cur = { p: [[x, y]] }));
if (C === "M") {
subs.push((cur = { p: [] }));
to(...P[0]);
cmd = rel ? "l" : "L";
} else if (C === "L") to(...P[0]);
else if (C === "H") to(v[0] + ox, y);
else if (C === "V") to(x, v[0] + oy);
else if (C === "A") arc(...v.slice(0, 5), ...P[0]);
else {
const cube = C === "C" || C === "S",
back = ctl && ctl.cube === cube ? [2 * x - ctl.p[0], 2 * y - ctl.p[1]] : [x, y];
if (C === "S" || C === "T") P.unshift(back);
const p = P[P.length - 2],
e = P[P.length - 1],
pull = z => [z[0] + ((p[0] - z[0]) * 2) / 3, z[1] + ((p[1] - z[1]) * 2) / 3];
cube ? bez(P[0], p, e) : bez(pull([x, y]), pull(e), e);
ctl = { cube, p };
continue;
}
ctl = null;
}
} catch (e) {
if (typeof e !== "number") throw e;
return { subs: subs.filter(s => s.p.length > 1), bad: e, near: d.slice(Math.max(0, e - 12), e + 6) };
}
return { subs: subs.filter(s => s.p.length > 1), bad: d.trim() ? null : 0, near: "" };
};
const crisp = (s, k, dx, dy) => {
const P = s.p.map(p => [p[0] * k + dx, p[1] * k + dy]),
out = [],
n = P.length,
same = s.close && Math.hypot(P[0][0] - P[n - 1][0], P[0][1] - P[n - 1][1]) < 0.5;
if (same) P.pop();
P.forEach((a, i) => {
const b = P[i + 1] || (s.close ? P[0] : null);
out.push(a);
const l = b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
if (l < 22) return;
const m = Math.min(7 / l, 0.3),
c = Math.max(1, Math.round(l / 42));
for (let j = 0; j <= c; j++) out.push([0, 1].map(z => lerp(a[z], b[z], lerp(m, 1 - m, j / c))));
});
return { p: out, close: s.close };
};
const inside = (subs, x, y) => {
let odd = false;
for (const { p } of subs)
for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd;
return odd;
};
part("picture", {
glow: true,
z: 1,
grow: 1.8,
pace: { run: 3, turn: 2 },
inline: { w: 700, h: 500 },
make(s) {
const W = s.w || 1200,
H = s.h || 620,
top = s.t ? 56 : 6,
low = s.credit ? 40 : 6,
put = (o, kind) => Object.entries(obj(o) || {}).map(([k, v]) => Object.assign({ k, kind, name: k }, obj(v) || { d: v })),
shapes = put(s.shapes, "shape"),
paths = put(s.paths, "path"),
lines = [].concat(s.lines || []).map((d, i) => ({ k: `lines 第 ${i + 1} 条`, d })),
all = shapes.concat(paths, lines);
for (const x of all) x.raw = trace(x.d);
const pts = all.flatMap(x => x.raw.subs.flatMap(z => z.p)),
view = Array.isArray(s.view) && s.view.length === 4 && s.view.every(isFinite) && s.view[2] > 0 && s.view[3] > 0 ? s.view.map(Number) : pts.length ? (b => [b.x - b.w / 2 - 4, b.y - b.h / 2 - 4, b.w + 8, b.h + 8])(around(pts.map(p => [...p, ...p]))) : [0, 0, 400, 300],
fs = W < 900 ? 26 : 30,
pins = Object.entries(obj(s.pins) || {}).filter(([, p]) => Array.isArray(p) && p.length > 1 && p.every(isFinite)).map(([k, p]) => ({ k, kind: "pin", name: k, p: p.map(Number) }));
const lab = shapes.concat(paths, pins).filter(x => x.label !== false);
let k,
side = 0,
row = 0;
const lay = () => {
k = Math.min((W - side * 2 - 12) / view[2], (H - top - low - row * 2) / view[3]);
const dx = -(view[0] + view[2] / 2) * k,
dy = (top - low) / 2 - (view[1] + view[3] / 2) * k;
for (const x of all) {
x.subs = x.raw.subs.map(z => crisp(z, k, dx, dy));
const L = x.subs.flatMap(z => z.p);
x.box = L.length ? around(L.map(p => [...p, ...p])) : null;
}
for (const x of pins) x.at = [x.p[0] * k + dx, x.p[1] * k + dy];
for (const x of shapes) x.hub = Array.isArray(x.pivot) ? [x.pivot[0] * k + dx, x.pivot[1] * k + dy] : x.box ? [x.box.x, x.box.y] : [0, 0];
const ink = all.flatMap(x => x.subs.flatMap(z => z.p)).concat(pins.map(x => x.at));
for (const x of lab) {
x.in = null;
if (x.kind !== "shape" || !x.box) continue;
const hw = wide(x.name, fs) / 2 + 9,
hh = fs * 0.6 + 6,
above = shapes.slice(shapes.indexOf(x) + 1);
let best = -1,
dot = -1;
for (let i = 1; i < 16; i++)
for (let j = 1; j < 16; j++) {
const a = x.box.x + (i / 16 - 0.5) * x.box.w,
b = x.box.y + (j / 16 - 0.5) * x.box.h;
if (!inside(x.subs, a, b) || above.some(z => inside(z.subs, a, b))) continue;
let far = 1e9,
room = 1e9;
for (const p of ink) {
const [u, v] = [Math.abs(p[0] - a), Math.abs(p[1] - b)];
far = Math.min(far, u + v);
room = Math.min(room, Math.max(u - hw, v - hh));
}
const mid = 1 - Math.hypot(a - x.box.x, b - x.box.y) / 1e4;
if (far * mid > dot) (dot = far * mid), (x.at = [a, b]);
if (room > 0 && Math.min(room, 14) * mid > best) (best = Math.min(room, 14) * mid), (x.in = [a, b]);
}
if (dot < 0) x.at = x.subs[0].p[0];
}
for (const x of paths) if (x.subs[0]) x.at = x.subs[0].p[Math.floor(x.subs[0].p.length * 0.5)];
};
const out = () => lab.filter(x => !x.in && x.at),
long = L => L.map(x => wide(x.name, fs));
const aim = ax => {
const segs = all.flatMap(x => x.subs.flatMap(z => z.p.slice(1).map((p, i) => [z.p[i], p]))),
mid = ax ? (top - low) / 2 : 0,
o = 1 - ax;
for (const x of out()) {
const n = [0, 0];
for (const [p, q] of segs) if (p[o] > x.at[o] !== q[o] > x.at[o]) n[+(p[ax] + ((q[ax] - p[ax]) * (x.at[o] - p[o])) / (q[o] - p[o]) > x.at[ax])]++;
for (const z of lab) if (z.in && Math.abs(z.in[o] - x.at[o]) < (o ? fs * 0.8 : wide(z.name, fs) / 2 + 8)) n[+(z.in[ax] > x.at[ax])] += 9;
x.way = n[0] === n[1] ? (x.at[ax] < mid ? -1 : 1) : n[0] < n[1] ? -1 : 1;
}
};
const full = L => sum(long(L)) + 26 * (L.length - 1) > W - 10;
const sides = () => {
side = row = 0;
lay();
for (let i = 0; i < 2 && out().length; i++) {
const need = Math.max(...long(out())) + 56;
if (need > side) (side = need), lay();
}
aim(0);
return k;
};
const ups = () => {
side = 0;
row = fs * 1.4 + 22;
lay();
aim(1);
const split = () => [-1, 1].map(g => out().filter(x => x.way === g));
if (split().some(full)) for (const x of out()) x.way = x.at[1] < (top - low) / 2 ? -1 : 1;
return split().some(full) ? 0 : k;
};
const wideK = sides(),
flat = W < 900 && out().length > 0 && ups() > wideK * 1.08;
if (!flat && (W < 900 && out().length > 0)) sides();
if (!flat && !out().length) row = 0;
const half = (view[2] * k) / 2,
h = view[3] * k + top + low + row * 2,
w = flat ? W : view[2] * k + side * 2 + 12,
y0 = -h / 2 + top;
for (const g of [-1, 1]) {
const o = flat ? 0 : 1,
L = out().filter(x => x.way === g).sort((a, b) => a.at[o] - b.at[o]),
slot = L.map((x, i) => ({ x: x.at[o], w: flat ? long(L)[i] : fs * 1.3 }));
apart(slot, flat ? -W / 2 + 6 : y0, flat ? W / 2 - 6 : h / 2 - low, flat ? 26 : 8);
L.forEach((x, i) => Object.assign(x, { side: g, tag: flat ? [slot[i].x, g < 0 ? y0 + fs * 0.7 : h / 2 - low - fs * 0.7] : [g * (half + 30), slot[i].x] }));
}
const props = {};
for (const x of shapes) Object.assign(props, { [x.k + ".on"]: 1, [x.k + ".turn"]: 0, [x.k + ".x"]: 0, [x.k + ".y"]: 0 });
for (const x of pins) props[x.k + ".on"] = 1;
if (paths.length) props.run = 0;
for (const x of paths) Object.assign(props, { [x.k + ".on"]: 1, [x.k + ".run"]: 0 });
for (const x of paths)
if (x.subs[0]) {
const z = x.subs[0],
P = z.close ? z.p.concat([z.p[0]]) : z.p,
L = [0];
for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
Object.assign(x, { P, L, len: L[L.length - 1], loop: !!z.close || Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 2 });
}
return { w: Math.max(w, s.t ? wide(s.t, 34) + 30 : 0), h, fs, k, flat, view, shapes, paths, lines, pins, lab, all, props, top };
},
hears: s => [s.shapes, s.pins, s.paths].flatMap(x => Object.keys(obj(x) || {})).map(k => [k, k]),
lights: (o, p) => (p === "run" ? "" : p.split(".")[0]),
spots: o => o.g.shapes.concat(o.g.pins, o.g.paths).map(x => x.k),
pose(o, x, t) {
if (x.kind !== "shape") return p => p;
const [u, dx, dy] = ["turn", "x", "y"].map(n => V(o, `${x.k}.${n}`, t)),
[c, s] = [Math.cos((u * Math.PI) / 180), Math.sin((u * Math.PI) / 180)],
[px, py] = x.hub,
k = o.g.k;
return u || dx || dy ? p => [px + (p[0] - px) * c - (p[1] - py) * s + dx * k, py + (p[0] - px) * s + (p[1] - py) * c + dy * k] : p => p;
},
box(o, key, t) {
const x = o.g.shapes.concat(o.g.paths, o.g.pins).find(x => x.k === key);
if (!x) return null;
if (x.kind === "pin") return { x: x.at[0], y: x.at[1], w: 56, h: 56 };
const f = this.pose(o, x, t);
return x.box ? around(x.subs.flatMap(z => z.p.map(p => (([a, b]) => [a, b, a, b])(f(p))))) : null;
},
plug(o, key, t) {
const x = o.g.lab.find(x => x.k === key && !x.in && x.tag);
return x ? this.sign(o, x) : null;
},
sign(o, x) {
const { fs, flat } = o.g,
w = wide(x.name, fs);
return { x: x.tag[0] + (flat ? 0 : (x.side * w) / 2), y: x.tag[1], w: w + 14, h: fs * 1.4 };
},
along(x, s) {
let i = 1;
while (i < x.L.length - 1 && x.L[i] < s) i++;
const u = clamp((s - x.L[i - 1]) / (x.L[i] - x.L[i - 1] || 1));
return [lerp(x.P[i - 1][0], x.P[i][0], u), lerp(x.P[i - 1][1], x.P[i][1], u)];
},
draw(q, o, t, a) {
const g = o.g,
any = LE.anyHot(o, t),
N = g.all.length;
kit.title(q, o, 0, -g.h / 2 + 24, t, a);
const flood = (subs, c, al) => {
if (al <= 0) return;
const z = q.c;
z.save();
z.globalAlpha *= al;
z.fillStyle = q.col(c);
z.beginPath();
for (const { p } of subs) p.forEach((v, i) => (i ? z.lineTo(v[0], v[1]) : z.moveTo(v[0], v[1]))), z.closePath();
z.fill("evenodd");
z.restore();
};
const trail = (x, i, w, c, al = 1) => {
const on = x.kind ? V(o, x.k + ".on", t) : 1,
p = clamp(a * 2.2 - (i / N) * 0.9) * on,
h = x.kind ? LE.hot(o, t, x.k) : { u: 0, c: "key" },
f = this.pose(o, x, t),
S = x.subs.map(z => ({ p: z.p.map(f), close: z.close }));
if (p <= 0) return;
const shut = S.filter(z => z.close);
if (x.kind === "shape" && shut.length && x.fill !== false) {
flood(shut, x.tint ? q.col(x.tint, "soft") : "card", clamp(p * 2 - 1));
flood(shut, q.col(h.c, "soft"), h.u * on);
}
S.forEach((z, j) => {
q.line(z.p, { c: blend(q, c, "mute", any * (1 - h.u) * 0.6), w, p: sm(p), close: z.close, seed: i * 7 + j + 2, rough: 0.8, a: al * (1 - h.u) });
q.line(z.p, { c: h.c, w: w + 1.6, p: sm(p), close: z.close, seed: i * 7 + j + 2, rough: 0.8, a: h.u });
});
};
g.shapes.forEach((x, i) => trail(x, i, 5, x.tint || "ink"));
g.lines.forEach((x, i) => trail(x, g.shapes.length + i, 3.4, "ink"));
g.paths.forEach((x, i) => {
if (!x.P) return;
const u = Math.max(V(o, "run", t), V(o, x.k + ".run", t)),
p = clamp(a * 2.2 - 1.1) * V(o, x.k + ".on", t),
h = LE.hot(o, t, x.k),
c = x.tint || "flow",
gap = x.loop ? x.len / Math.max(3, Math.round(x.len / 44)) : 44;
if (p <= 0) return;
q.line(x.P, { c: h.u > 0.4 ? h.c : c, w: lerp(3, 5, h.u), p: sm(p), a: 0.55 + 0.45 * h.u, dash: [4, 11], rough: 0.4, seed: i + 3 });
const far = u * x.len,
put = (s, e) => {
const v = this.along(x, s);
q.fill(Pen.oval(v[0], v[1], 8.5 * e), { c, a: p });
},
round = s => ((s % x.len) + x.len) % x.len;
if (x.loop)
for (let s = 0, n = 0; s < x.len - 1; s += gap, n++)
n % 5 ? put(round(s + far), 1) : q.head([this.along(x, round(s + far - 9)), this.along(x, round(s + far + 11))], { c, s: 27, a: p });
else for (let s = far; s >= 0; s -= gap) if (s <= x.len + 1) put(s, clamp(s / 14) * clamp((x.len - s - 12) / 14));
if (!x.loop) q.head([this.along(x, x.len - 16), this.along(x, x.len)], { c: h.u > 0.4 ? h.c : c, s: 22, a: p });
});
for (const x of g.lab) {
const h = LE.hot(o, t, x.k),
p = clamp(a * 3 - 2) * V(o, x.k + ".on", t),
f = this.pose(o, x, t),
c = h.u > 0.4 ? h.c : x.kind === "path" ? x.tint || "flow" : "ink";
if (p <= 0 || !x.at) continue;
if (x.in) {
const v = f(x.in);
q.text(x.name, v[0], v[1], { s: g.fs, c, p, wt: 700 });
continue;
}
if (!x.tag) continue;
const v = f(x.at),
S = this.sign(o, x),
b = g.flat ? [S.x, S.y - x.side * S.h * 0.5] : [x.tag[0] - x.side * 6, S.y],
e = g.flat ? [b[0], b[1] - x.side * 12] : [b[0] - x.side * 14, b[1]];
q.line(evenly([b, e, v], 30), { c: h.u > 0.4 ? h.c : "mute", w: lerp(3, 4.5, h.u), p, rough: 0.4 });
q.fill(Pen.oval(v[0], v[1], 6 + 3 * h.u), { c, a: p });
kit.swash(q, S.x, S.y, S.w, S.h, h);
q.text(x.name, S.x, S.y, { s: g.fs, c, p });
}
if (o.spec.credit) q.text(`底图：${o.spec.credit}`, 0, g.h / 2 - 18, { s: 24, c: "mute", wt: 500, a });
},
tell(o, t) {
const { shapes, pins, paths } = o.g,
on = L => L.filter(x => V(o, x.k + ".on", t) > 0.5).map(x => x.k).join("、"),
go = paths.filter(x => Math.max(V(o, "run", t), V(o, x.k + ".run", t)) > 0.02).map(x => x.k);
return `图上看得见：${on(shapes) || "没有"}${pins.length ? "；标着：" + on(pins) : ""}${go.length ? "；正在流：" + go.join("、") : ""}`;
},
check(o, say, film) {
const s = o.spec,
{ all, shapes, pins, paths, view, w, h } = o.g;
if (!shapes.length) return say("error", '没有底图：写成 "shapes": { "壶身": "M100 80 L100 220 L300 220 L300 80 Z" }，后面是 SVG 的路径');
for (const x of all) {
const { bad, near, subs } = x.raw;
if (bad != null) say("error", d(x, bad, near));
else if (!subs.length) say("error", `“${x.k}”的路径画不出东西：至少要两个点`);
tinted(x.tint, say, x.k);
}
function d(x, i, near) {
const src = String(x.d == null ? "" : x.d);
if (!src.trim()) return `“${x.k}”没写路径：写成 "M10 10 L90 10 L90 60 Z" 或 { "d": "M…", "tint": "bad" }`;
return `“${x.k}”的路径从第 ${i + 1} 个字符起看不懂（“${near.trim()}”附近${i >= src.length ? "，后面少了数" : `，读到的是“${src[i]}”`}）：路径以 M 开头，只认 M L H V C S Q T A Z 和数`;
}
named(shapes.concat(pins, paths).map(x => x.k), say, "部位");
const twice = shapes.concat(pins, paths).map(x => x.k).find((k, i, L) => L.indexOf(k) < i);
if (twice) say("error", `“${twice}”写了两次（shapes、pins、paths 里不能重名），点它的时候分不清是哪个`);
for (const [k, p] of Object.entries(obj(s.pins) || {})) if (!pins.some(x => x.k === k)) say("error", `pins 里的“${k}”要写成底图上的位置 [x, y]，写的是 ${JSON.stringify(p)}`);
if (s.view && !(Array.isArray(s.view) && s.view.length === 4 && s.view[2] > 0 && s.view[3] > 0)) say("error", "view 要写四个数：[左上角 x, 左上角 y, 宽, 高]，照抄 SVG 里的 viewBox");
const off = (x, y) => x < view[0] - view[2] * 0.02 || y < view[1] - view[3] * 0.02 || x > view[0] + view[2] * 1.02 || y > view[1] + view[3] * 1.02;
for (const x of all) if (x.raw.subs.some(z => z.p.some(p => off(...p)))) say("warn", `“${x.k}”画到 view [${view.join(", ")}] 外面去了：把 view 放大，或者核对坐标`);
for (const x of shapes)
if (x.box && used(o, film, x.k + ".turn")) {
const R = Math.max(...x.subs.flatMap(z => z.p.map(p => Math.hypot(p[0] - x.hub[0], p[1] - x.hub[1]))));
if (Math.abs(x.hub[0]) + R > w / 2 + 6 || Math.abs(x.hub[1]) + R > h / 2 + 6) say("warn", `“${x.k}”转起来会转到画面外：把 view 四边放大一点`);
}
for (const x of pins) if (off(...x.p)) say("warn", `“${x.k}”标在 view 外面：[${x.p.join(", ")}]`);
if (o.g.lab.length > 12) say("warn", `一张图上标了 ${o.g.lab.length} 个名字，太挤：不讲的写成 lines，或者加 "label": false`);
},
});
})(typeof globalThis !== "undefined" ? globalThis : this);
(function (G) {
"use strict";
const LE = G.LE,
{ clamp, lerp, ease, Pen, part, kit } = LE;
const V = (o, n, t) => o.tr[n].at(t);
const HZ = 30;
const flows = (src, dir) =>
Object.entries(src && typeof src === "object" && !Array.isArray(src) ? src : {}).map(([k, v]) => {
const s = String(v).trim(),
pct = /%$/.test(s),
n = parseFloat(s);
return { k, dir, pct, n: isFinite(n) ? (pct ? n / 100 : n) : 0, bad: !isFinite(n) || n < 0 };
});
const rates = (o, t) => {
const r = { cin: 0, pin: 0, cout: 0, pout: 0 };
for (const f of o.g.fs_) r[(f.pct ? "p" : "c") + f.dir] += Math.max(0, V(o, f.k, t)) * V(o, f.k + ".on", t);
return r;
};
const goal = (o, t) => {
const r = { cin: 0, pin: 0, cout: 0, pout: 0 };
for (const f of o.g.fs_) {
const now = n => (o.tr[n].fed ? o.tr[n].at(t) : o.tr[n].seg(t).to);
r[(f.pct ? "p" : "c") + f.dir] += Math.max(0, now(f.k)) * now(f.k + ".on");
}
return r;
};
const net = (r, base) => r.cin + r.pin * base - r.cout - r.pout * base;
const balance = r => {
const c = r.cin - r.cout,
p = r.pout - r.pin;
if (Math.abs(p) < 1e-9) return null;
const v = c / p;
return v > 0 && isFinite(v) ? { v, stable: p > 0 } : null;
};
const walk = (s, b, r) => {
while (s.at < b - 1e-9) {
const k = Math.floor(s.at + 1e-9);
if (s.at - k < 1e-9) s.base = s.v;
const e = Math.min(b, k + 1);
s.v = Math.max(0, s.v + net(r, s.base) * (e - s.at));
s.at = e;
s.pts.push([e, s.v]);
}
};
const readAt = (pts, x) => {
let i = pts.length - 1;
while (i > 0 && pts[i][0] > x) i--;
const p = pts[i],
q = pts[i + 1];
return q && q[0] > p[0] ? lerp(p[1], q[1], clamp((x - p[0]) / (q[0] - p[0]))) : p[1];
};
const nice = v => {
const m = Math.pow(10, Math.floor(Math.log10(v || 1)));
return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(x => x * m).find(x => x >= v) || v;
};
const amount = (o, v) => kit.num(v, v < 10 ? 1 : 0) + (o.spec.unit ? " " + o.spec.unit : "");
part("stock", {
glow: true,
z: 1,
grow: 1.4,
inline: { w: 860, h: 600 },
make(s) {
const ins = flows(s.in, "in"),
outs = flows(s.out, "out"),
w = s.w || 1280,
h = s.h || 740,
small = w < 1000,
head = s.t ? 56 : 14,
up = ins.length ? 150 : 30,
dn = outs.length ? 150 : 96,
y1 = -h / 2 + head + up,
y0 = h / 2 - dn,
n = Math.max(ins.length, outs.length, 1),
tw = Math.max(small ? 240 : 340, n * 176),
x = -w / 2 + tw / 2 + 24,
col = L => L.forEach((f, i) => (f.x = x + (i - (L.length - 1) / 2) * (tw / Math.max(L.length, 1.4))));
col(ins);
col(outs);
const props = { now: 0, "balance.on": 1, "ahead.on": 1, t: s.t || "" };
for (const f of [...ins, ...outs]) Object.assign(props, { [f.k]: f.n, [f.k + ".on"]: 1 });
return {
w,
h,
fs: 24,
ins,
outs,
fs_: [...ins, ...outs],
x,
tw,
y0,
y1,
X0: x + tw / 2 + 118,
X1: w / 2 - 40,
span: Math.max(1, +s.for || 12),
start: Math.max(0, +s.start || 0),
keep: ["in", "out", "start", "for", "max", "unit", "per"],
alias: { 水位: "level", 平衡: "balance", 停住: "balance" },
props,
};
},
prepare(o, film) {
const n = Math.ceil(film.total * HZ) + 2,
L = new Float64Array(n),
R = new Int32Array(n),
runs = [],
fresh = pts => (runs.push(pts), pts);
let s = { at: 0, v: o.g.start, base: o.g.start, pts: fresh([[0, o.g.start]]) },
back = false,
peak = o.g.start,
most = 0;
const see = r => {
const b = balance(r);
if (b && b.v < o.g.start * 6 + 40 * (r.cin + r.cout + 1)) peak = Math.max(peak, b.v);
};
walk(s, V(o, "now", 0), goal(o, 0));
for (let i = 0; i < n; i++) {
const t = i / HZ,
now = V(o, "now", t),
r = rates(o, t);
if (now < s.at - 1e-9) {
s.at = now;
s.v = readAt(s.pts, now);
back = true;
} else if (now > s.at + 1e-9) {
if (back) {
const pts = s.pts.filter(p => p[0] < s.at).concat([[s.at, s.v]]);
s.base = readAt(pts, Math.floor(s.at + 1e-9));
s.pts = fresh(pts);
back = false;
}
walk(s, now, goal(o, t));
}
L[i] = s.v;
R[i] = runs.length - 1;
if (s.v > peak) peak = s.v;
if (i % 6 === 0) see(r);
most = Math.max(most, r.cin + r.pin * s.v, r.cout + r.pout * s.v);
}
if (!o.top) {
const f = { at: 0, v: o.g.start, base: o.g.start, pts: [] };
walk(f, Math.min(400, o.g.span), goal(o, 0));
const far = Math.max(peak, ...f.pts.map(p => p[1]).filter(v => v < peak * 8 + 1e-9 || peak === 0));
o.top = +o.spec.max || nice(far * 1.12) || 1;
o.most = most || 1;
}
const at = t => clamp(Math.round(t * HZ), 0, n - 1);
return {
peak,
level: t => {
const u = clamp(t * HZ, 0, n - 1.001),
i = u | 0;
return R[i] === R[i + 1] || Math.abs(L[i] - L[i + 1]) < o.top * 0.2 ? lerp(L[i], L[i + 1], u - i) : L[i];
},
pts: t => runs[R[at(t)]],
};
},
flow(o, f, t) {
return Math.max(0, V(o, f.k, t)) * V(o, f.k + ".on", t) * (f.pct ? o.sim.level(t) : 1);
},
reads(o, t) {
const r = rates(o, t),
v = o.sim.level(t),
b = balance(r);
return { 水位: v, 平衡: b ? b.v : NaN, 进: r.cin + r.pin * v, 出: r.cout + r.pout * v, 净: net(r, v) };
},
hears: s => [...flows(s.in), ...flows(s.out)].map(f => [f.k, f.k]).concat([["水位", "level"], ["水面", "level"], ["停住", "balance"], ["停在", "balance"]]),
lights: (o, p) => (p === "now" ? null : p.replace(/\.on$/, "")),
spots: o => [...o.g.fs_.map(f => f.k), "水位", "平衡"],
Y: (o, v) => lerp(o.g.y0 - 5, o.g.y1 + 16, v / (o.top || 1)),
box(o, key, t) {
const g = o.g,
f = g.fs_.find(f => f.k === key);
if (f) return f.dir === "in" ? { x: f.x, y: g.y1 - 84, w: 170, h: 116 } : { x: f.x, y: g.y0 + 96, w: 170, h: 96 };
if (key === "level") {
const y = o.top ? this.Y(o, Math.min(o.top, o.sim.level(t))) : g.y1;
return { x: g.x, y: (y + g.y0) / 2, w: g.tw, h: Math.max(40, g.y0 - y) };
}
if (key === "balance") {
const b = o.sim && balance(rates(o, t));
return b && b.v <= o.top ? { x: (g.x - g.tw / 2 + g.X1) / 2, y: this.Y(o, b.v) - 14, w: g.X1 - g.x + g.tw / 2, h: 56 } : null;
}
return key === "ahead" ? { x: (g.X0 + g.X1) / 2, y: (g.y0 + g.y1) / 2, w: g.X1 - g.X0, h: g.y0 - g.y1 } : null;
},
plug: (o, key) => (key === "level" ? { x: o.g.X1 + 22, y: (o.g.y0 + o.g.y1) / 2, w: 0, h: 0 } : null),
draw(q, o, t, a) {
const g = o.g,
c = q.c,
p = ease.io(clamp(a * 1.4)),
late = clamp(a * 2 - 1),
now = V(o, "now", t),
lev = o.sim.level(t),
Y = v => this.Y(o, clamp(v, 0, o.top * 1.02)),
[l, r] = [g.x - g.tw / 2, g.x + g.tw / 2],
surf = lerp(g.y0 - 5, Y(lev), clamp(a * 1.6 - 0.6)),
per = o.spec.per || "格";
kit.title(q, o, 0, -g.h / 2 + 26, t, a);
const wide = f => 5 + 24 * Math.sqrt(clamp(this.flow(o, f, t) / o.most));
const stream = (x, y, z, w, lit) => {
const L = [],
R = [];
for (let i = 0; i <= 8; i++) {
const u = i / 8,
b = w / 2 + Math.sin(now * 9 + i * 1.7 + x) * 1.1;
L.push([x - b * (1 - 0.15 * u), lerp(y, z, u)]);
R.push([x + b * (1 - 0.15 * u), lerp(y, z, u)]);
}
q.fill(L.concat(R.reverse()), { c: lit > 0.5 ? "key" : "flow", a: 0.85 * late });
};
const word = (f, y) => {
const h = LE.hot(o, t, f.k),
v = V(o, f.k, t),
rate = `每${per} ${f.pct ? kit.num(v * 100, 1) + "%" : amount(o, v)}`;
kit.swash(q, f.x, y, LE.measure(f.k, 30) + 24, 42, h);
q.text(f.k, f.x, y, { s: 30, wt: 800, c: h.u > 0.5 ? h.c : "ink", p: late, halo: 6 });
q.text(rate, f.x, y + 34, { s: 25, wt: 600, a: late, halo: 6 });
if (f.pct) q.text("现在 " + amount(o, this.flow(o, f, t)), f.x, y + 66, { s: 25, wt: 800, c: "flow", a: late, halo: 6 });
return h.u;
};
q.fill([[l, g.y1], [l, g.y0], [r, g.y0], [r, g.y1]], { c: "card", a: p * 0.9 });
if (g.y0 - 5 - surf > 0.5) {
const top = [];
for (let i = 0; i <= 20; i++) top.push([lerp(l + 5, r - 5, i / 20), surf + 2.2 * Math.sin(i * 0.9 + now * 5)]);
q.fill(top.concat([[r - 5, g.y0 - 4], [l + 5, g.y0 - 4]]), { c: "flow", a: 0.62 });
}
const seen = (f, draw) => {
const on = V(o, f.k + ".on", t);
if (on <= 0.01) return;
c.save();
c.globalAlpha *= on;
draw();
c.restore();
};
for (const f of g.ins) seen(f, () => {
const pct = f.pct ? 32 : 0,
lit = word(f, g.y1 - 130 - pct * 0.6),
y = g.y1 - 46;
if (this.flow(o, f, t) > 0) stream(f.x, y + 12, surf, wide(f), lit);
q.solid(Pen.rect(f.x, y, 54, 30, 9), { fill: q.col("flow", "soft"), p, w: 5, shade: 3, seed: 4 });
});
for (const f of g.outs) seen(f, () => {
const lit = word(f, g.y0 + 66);
if (this.flow(o, f, t) > 0 && lev > 0) stream(f.x, g.y0 - 2, g.y0 + 42, wide(f), lit);
});
const line = pts => q.line(pts, { w: 9, p, rough: 0.7, seed: 2 });
line([[l, g.y1 - 6], [l, g.y0]]);
line([[r, g.y1 - 6], [r, g.y0]]);
let from = l;
for (const f of g.outs) {
const e = (wide(f) / 2 + 7) * V(o, f.k + ".on", t);
line([[from, g.y0], [f.x - e, g.y0]]);
from = f.x + e;
}
line([[from, g.y0], [r, g.y0]]);
const B = { x0: g.X0, x1: g.X1, y0: g.y0 - 5, y1: g.y1 + 16 },
X = v => lerp(B.x0, B.x1, v / g.span);
kit.axes(q, B, [`第几${per}`, 0, g.span], ["", 0, o.top], a, { ticks: 4, name: 26 });
const pts = o.sim.pts(t).filter(k => k[0] < now).concat([[now, lev]]),
ahead = V(o, "ahead.on", t),
R = rates(o, t);
let soon = [];
if (ahead > 0 && now < g.span) {
const s = { at: now, v: lev, base: readAt(pts, Math.floor(now + 1e-9)), pts: [[now, lev]] };
walk(s, g.span, R);
soon = s.pts;
const end = s.pts.findIndex(k => k[1] > o.top),
L = (end < 0 ? s.pts : s.pts.slice(0, end + 1)).map(k => [X(k[0]), Y(k[1])]);
if (L.length > 1) q.line(L, { c: "mute", w: 4, dash: [12, 12], a: ahead * late, rough: 0 });
}
if (pts.length > 1 && now > 0) q.line(pts.map(k => [X(Math.min(k[0], g.span)), Y(k[1])]), { c: "flow", w: 7, a: late, rough: 0.3 });
const b = balance(R),
on = V(o, "balance.on", t) * late;
if (b && b.v <= o.top && on > 0) {
const h = LE.hot(o, t, "balance"),
y = Y(b.v),
col = h.u > 0.5 ? h.c : b.stable ? "ok" : "bad",
T = b.stable ? `到 ${amount(o, b.v)}，进出一样多` : `高过 ${amount(o, b.v)}，就越滚越大`,
W = LE.measure(T, 26) + 22,
run = o.sim.pts(t).concat(ahead > 0 ? soon : []),
hit = (xe, yc) => run.filter(k => Math.abs(X(k[0]) - xe + W / 2) < W / 2 + 14 && Math.abs(Y(k[1]) - yc) < 26).length,
[xe, yc] = [[B.x1, y - 25], [B.x1, y + 25], [B.x0 + W + 16, y - 25], [B.x0 + W + 16, y + 25]]
.filter(p => p[1] - 20 > g.y1 - 24 && p[1] + 20 < B.y0)
.reduce((m, p) => (!m || hit(...p) < hit(...m) ? p : m), null) || [B.x1, y - 25];
q.line([[l + 8, y], [r - 8, y]], { c: col, w: 4 + 2 * h.u, dash: [16, 10], a: on, rough: 0 });
q.line([[B.x0, y], [B.x1, y]], { c: col, w: 4 + 2 * h.u, dash: [16, 10], a: on, rough: 0 });
q.fill(Pen.rect(xe - W / 2, yc, W, 36, 10), { c: h.u > 0.3 ? q.col(h.c, "soft") : "bg0", a: 0.92 * on });
q.text(T, xe - 10, yc, { s: 26, wt: 800, c: col, al: "right", a: on });
}
const x = X(Math.min(now, g.span)),
y = Y(lev),
h = LE.hot(o, t, "level");
if (late > 0) {
q.line([[r + 8, y], [B.x0, y]], { c: "lead", w: 2.5, a: late, rough: 0 });
q.solid(Pen.oval(x, y, 13), { fill: h.u > 0.5 ? h.c : "flow", w: 4, shade: 3, p: late });
}
const N = amount(o, lev),
s = Math.min(46, (46 * (g.tw - 36)) / LE.measure(N, 46)),
deep = g.y0 - surf > 74,
ty = deep ? Math.min(g.y0 - 40, surf + 46) : surf - 36;
c.save();
if (!deep) q.fill(Pen.rect(g.x, ty, LE.measure(N, s) + 26, s * 1.2, 10), { c: "card", a: 0.9 * late });
kit.swash(q, g.x, ty, LE.measure(N, s) + 26, s * 1.25, h);
q.text(N, g.x, ty, { s, wt: 800, c: h.u > 0.5 ? h.c : "ink", a: late, halo: 9 });
c.restore();
if (lev > o.top * 1.02 && late > 0) q.text("还在往上", g.x, g.y1 + 20, { s: 26, wt: 800, c: "bad", halo: 8 });
},
moving: (o, t) => Math.abs(V(o, "now", t + 0.05) - V(o, "now", t)) > 1e-6,
tell(o, t) {
const r = this.reads(o, t),
b = balance(rates(o, t));
return `第 ${kit.num(V(o, "now", t), 1)} ${o.spec.per || "格"}：现有 ${amount(o, r.水位)}，每${o.spec.per || "格"}进 ${amount(o, r.进)}、出 ${amount(o, r.出)}${b ? (b.stable ? `，照这样会停在 ${amount(o, b.v)}` : `，高过 ${amount(o, b.v)} 就越滚越大`) : ""}`;
},
check(o, say) {
const g = o.g,
s = o.spec;
if (!g.fs_.length) return say("error", '进、出都没写：像 "in": { "新来的": 1000 }, "out": { "走掉的": "10%" }');
const bad = g.fs_.find(f => f.bad);
if (bad) say("error", `“${bad.k}”后面要一个数，或者一个百分比：1000 或 "10%"`);
const same = g.ins.find(f => g.outs.some(x => x.k === f.k));
if (same) say("error", `进和出不能同名：两边都有“${same.k}”`);
if (!s.unit) say("warn", '没写 unit：桶里装的是什么，按什么数？像 "unit": "人"');
if (!s.per) say("warn", '没写 per：每一格时间是多久？像 "per": "月"');
if (g.ins.length > 3 || g.outs.length > 3) say("warn", "进或出超过三股，字会挤在一起：把小的并成一股");
for (const f of g.fs_) if (f.pct && o.tr[f.k].k.some(k => k.to > 1)) say("error", `“${f.k}”是按比例算的，写成 5%，不要写 5`);
if (o.tr.now.k.length < 2 && !o.tr.now.fed && !(o._film.order || []).some(k => (k.drives || []).some(d => d.o === o && d.prop === "now"))) say("warn", `时间一直没走：在 on 里写 "${o.id.split("@")[0]}.now ${g.span}"`);
if (Math.max(...o.tr.now.k.map(k => +k.to || 0)) > g.span) say("warn", `now 走过了头：时间轴只到 ${g.span}，把 "for" 写大些`);
if (o.sim && o.sim.peak > o.top * 1.02) say("warn", `最高到过 ${kit.num(o.sim.peak, 0)}，冲出了刻度：把 "max" 写大些`);
},
});
})(typeof globalThis !== "undefined" ? globalThis : this);
