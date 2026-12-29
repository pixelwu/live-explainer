#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["edge-tts>=7.3.1"]
# ///
"""Live Explainer v2 命令行。不需要 ffmpeg；配音的拼接、对时都在浏览器引擎里做。

  uv run scripts/le.py check  课.lesson.json                  只体检，不配音不出文件；AI 改完剧本先跑它
  uv run scripts/le.py build  课.lesson.json [-s 原文.md] [-o 课.html] [--voice edge:zh-CN-YunyangNeural] [--rate -8%] [--silent] [--open]
                              不传 -o 时默认归档到 ~/Documents/live-explainer/YYYY-MM-DD_标题.html（可用 LE_OUT_DIR 覆盖），并备份剧本与原文到 _src/
  uv run scripts/le.py sheet  课.lesson.json [-o 课.png]      每句一格的总览图，一眼审完整课（要本机有 Chrome 系浏览器）
  uv run scripts/le.py thin   课.lesson.json [-o 课.web.html]  网页端用的薄壳：引擎从 CDN 取，只含剧本
  uv run scripts/le.py bundle                                  把 engine/ 合成 dist/live-explainer.js，把说明书和参考卡合成 dist/SKILL-all.md
  uv run scripts/le.py skill  [-o 技能包.zip]                  打成能上传到 Gemini 等处的技能包：只带说明书、引擎和剧本，不带成品网页

--voice 的写法：
  edge:<音色>          微软在线朗读，带逐词时刻（要联网）
  say:<音色>           macOS 自带，离线，没有逐词时刻，引擎拿标点对静音
  cmd:<命令>           任何别的配音程序。{txt} 是台词文件，{out} 是它该写出的音频文件
最后一行标准输出永远是一段 JSON：{"ok":…, "out":…, "seconds":…, "issues":[…]}，供别的程序读。"""
from __future__ import annotations
import argparse, asyncio, base64, glob, hashlib, json, math, os, re, shlex, shutil, subprocess, sys, tempfile, zipfile
from datetime import date
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = Path(os.environ.get("LE_CACHE") or Path.home() / ".cache" / "live-explainer" / "v2")
OUT_DIR = Path(os.environ.get("LE_OUT_DIR") or Path.home() / "Documents" / "live-explainer").expanduser()
log = lambda *a: print(*a, file=sys.stderr, flush=True)


def slug_title(lesson: dict, fallback: str) -> str:
    raw = str(lesson.get("title") or fallback or "讲解").strip()
    raw = re.sub(r"^\d{4}-\d{2}-\d{2}[_\-\s]+", "", raw)
    raw = re.sub(r'[\\/:*?"<>|？?！!。]+', "", raw)
    raw = re.sub(r"[,，、；;:\s]+", "-", raw).strip("-_ .")
    return raw[:60].rstrip("-_ .") or "讲解"


def archive_out(lesson: dict, lesson_path: Path, ext: str = ".html") -> Path:
    day = date.today().isoformat()
    fallback = re.sub(r"(\.lesson)?\.json$", "", lesson_path.name)
    stem = f"{day}_{slug_title(lesson, fallback)}"
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cand = OUT_DIR / f"{stem}{ext}"
    n = 2
    while cand.exists():
        cand = OUT_DIR / f"{stem}-{n}{ext}"
        n += 1
    return cand


def archive_sources(out: Path, lesson_path: Path, lesson: dict) -> Path:
    src_dir = out.parent / "_src"
    src_dir.mkdir(parents=True, exist_ok=True)
    dst_json = src_dir / f"{out.stem}.lesson.json"
    if lesson_path.resolve() != dst_json.resolve():
        shutil.copy2(lesson_path, dst_json)
    raw = lesson.get("source")
    if isinstance(raw, str) and raw.strip():
        (src_dir / f"{out.stem}.source.md").write_text(raw, encoding="utf-8")
    return src_dir


# ---------- 剧本 ----------
def load(p: Path) -> dict:
    s = p.read_text(encoding="utf-8")
    try:
        return json.loads(s)
    except json.JSONDecodeError:  # AI 常见的两种手误：写了注释、多了逗号
        t = re.sub(r'("(?:\\.|[^"\\])*")|//[^\n]*|/\*[\s\S]*?\*/', lambda m: m.group(1) or "", s)
        t = re.sub(r'("(?:\\.|[^"\\])*")|,(\s*[}\]])', lambda m: m.group(1) or m.group(2), t)
        try:
            return json.loads(t)
        except json.JSONDecodeError as e:
            sys.exit(f"剧本第 {e.lineno} 行第 {e.colno} 列附近读不懂：{e.msg}\n提示：台词里的引号用“”或「」，不要用英文双引号")


def says(lesson: dict) -> list[str]:
    out = []
    for sc in lesson.get("scenes", []):
        for b in sc.get("beats", []):
            t = (b if isinstance(b, str) else b.get("say") or "").strip()
            if t and t not in out:
                out.append(t)
    return out


# ---------- 配音：每家只要实现“给一句话，还我音频和（有的话）逐词时刻” ----------
async def tts_edge(text, voice, rate):
    import edge_tts
    audio, words = b"", []
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")  # edge-tts 不读代理环境变量，要显式传
    async for x in edge_tts.Communicate(text, voice or "zh-CN-YunyangNeural", rate=rate, boundary="WordBoundary", proxy=proxy).stream():
        if x["type"] == "audio":
            audio += x["data"]
        else:
            words.append([round(x["offset"] / 1e7, 3), round(x["duration"] / 1e7, 3), x["text"]])
    if not audio:
        raise RuntimeError("返回了空音频")
    return audio, words


async def _run(args):
    p = await asyncio.create_subprocess_exec(*args, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE)
    _, e = await p.communicate()
    if p.returncode:
        raise RuntimeError(e.decode(errors="ignore")[-300:])


async def tts_say(text, voice, rate):
    with tempfile.TemporaryDirectory() as d:
        f = Path(d) / "a.wav"
        wpm = str(int(190 * (1 + float(rate.strip("%")) / 100)))
        await _run(["say", *(["-v", voice] if voice else []), "-r", wpm, "--file-format=WAVE", "--data-format=LEI16@24000", "-o", str(f), text])
        return f.read_bytes(), None


async def tts_cmd(text, cmd, rate):
    with tempfile.TemporaryDirectory() as d:
        t, o = Path(d) / "t.txt", Path(d) / "a.wav"
        t.write_text(text, encoding="utf-8")
        await _run([a.replace("{txt}", str(t)).replace("{out}", str(o)) for a in shlex.split(cmd)])
        return o.read_bytes(), None


PROVIDERS = {"edge": tts_edge, "say": tts_say, "cmd": tts_cmd}


async def voice_pack(lines, spec, rate, jobs=6):
    kind, _, voice = spec.partition(":")
    if kind not in PROVIDERS:
        sys.exit(f"没有叫 {kind} 的配音，可用：{' '.join(PROVIDERS)}")
    CACHE.mkdir(parents=True, exist_ok=True)
    sem, items, bad, hit = asyncio.Semaphore(jobs), {}, [], 0

    async def one(t):
        nonlocal hit
        f = CACHE / (hashlib.sha256(f"{spec}|{rate}|{t}".encode()).hexdigest()[:24] + ".json")
        if f.exists():
            hit += 1
            items[t] = json.loads(f.read_text())
            return
        async with sem:
            for k in range(4):
                try:
                    a, w = await PROVIDERS[kind](t, voice, rate)
                    it = {"audio": base64.b64encode(a).decode()}
                    if w:
                        it["words"] = w
                    tmp = f.with_suffix(".tmp")
                    tmp.write_text(json.dumps(it, ensure_ascii=False))
                    tmp.replace(f)
                    items[t] = it
                    return
                except Exception as e:  # 一句配不上不拖垮整课：那句改用估时，照样能放
                    err = e
                    await asyncio.sleep(1.5 * (k + 1))
        bad.append((t, repr(err)[:160]))

    await asyncio.gather(*map(one, lines))
    log(f"[配音] {spec} {rate}：{len(items)} 句（缓存 {hit}），失败 {len(bad)}")
    for t, e in bad:
        log("  没配上：", t[:24], e)
    return ({"voice": spec, "rate": rate, "items": {t: items[t] for t in lines if t in items}} if items else None), bad


# ---------- 引擎与成品 ----------
def slim(code: str) -> str:
    """去掉注释和行首空白：要读的人去看 engine/，dist 只管小。一行一行地去，不碰语句，所以不会把程序改坏。"""
    out, inside = [], False
    for line in code.split("\n"):
        s = line.strip()
        if inside or s.startswith("/*"):
            inside = "*/" not in s
            s = "" if inside else s.split("*/", 1)[1].strip()
        if not s or s.startswith("//"):
            continue
        out.append(re.sub(r"\s+// [^\"'`]*$", "", s))  # 行尾注释；后面带引号的不动，免得误伤字符串
    return "\n".join(out) + "\n"


def engine() -> str:
    parts = sorted((ROOT / "engine").glob("[0-9]*.js"))
    if parts:
        code = "/* Live Explainer · https://github.com/pixelwu/live-explainer · 由 engine/ 拼成，要读要改去那里 */\n" + slim("\n".join(p.read_text(encoding="utf-8") for p in parts))
        (ROOT / "dist").mkdir(exist_ok=True)
        f = ROOT / "dist" / "live-explainer.js"
        if not f.exists() or f.read_text(encoding="utf-8") != code:
            f.write_text(code, encoding="utf-8")
        return code
    return (ROOT / "dist" / "live-explainer.js").read_text(encoding="utf-8")


def book() -> str:
    """说明书加全部参考卡，合成一本。给只有聊天窗口、打不开子文件的 AI 用。"""
    s = (ROOT / "SKILL.md").read_text(encoding="utf-8").rstrip()
    first = ["example.md", "sketch.md", "knobs.md"]
    cards = sorted((ROOT / "references").glob("*.md"), key=lambda p: (first.index(p.name) if p.name in first else 9, p.name))
    for p in cards:
        body = re.sub(r"^(#+ )", r"#\1", p.read_text(encoding="utf-8").strip(), flags=re.M) if p.name != "example.md" else p.read_text(encoding="utf-8").strip().replace("# ", "## ", 1)
        s += f"\n\n---\n\n<!-- references/{p.name} -->\n\n{body}"
    return s + "\n"


def skill_zip(out: Path) -> dict:
    """Gemini 等处收技能包：SKILL.md 要在最外层。成品网页一份就一两兆，不放进去。"""
    engine()
    names = ["SKILL.md", "README.md", "play.html", "dist/live-explainer.js", "scripts/le.py", "scripts/pack.rs", "templates/web.html"]
    names += sorted(str(p.relative_to(ROOT)) for d, g in (("references", "*.md"), ("examples", "*.lesson.json")) for p in (ROOT / d).glob(g) if not p.name.startswith("._"))
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for n in names:
            i = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0))  # 时间写死，同样的内容打出来一模一样
            i.compress_type, i.external_attr = zipfile.ZIP_DEFLATED, 0o644 << 16
            z.writestr(i, (ROOT / n).read_bytes())
    big = max((ROOT / n).stat().st_size for n in names)
    return {"ok": len(names) <= 100 and big <= 1 << 20, "out": str(out), "files": len(names), "biggest": big, "bytes": out.stat().st_size}


js = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;")


def html(lesson, pack):
    return (f'<!doctype html>\n<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{esc(lesson.get("title", "讲解"))}</title></head><body>\n<script>\n{engine().replace("</script", "<" + chr(92) + "/script")}\n</script>\n'
            f'<script>\nLE.play({js(lesson)},{{voice:{js(pack) if pack else "null"}}});\n</script>\n</body></html>\n')


def check(lesson, pack):
    """体检。有 Node 用 Node；没有就请本机的 Chrome 算一遍；都没有也不要紧，打开网页时控制台会打印同一份结果。"""
    node = shutil.which("node")
    if not node:
        if not chrome():
            return None
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a.html"
            p.write_text(html(lesson, None), encoding="utf-8")
            m = re.findall(r'<pre id="le-report">(\{.*?)</pre>', headless(p, "#report", "--dump-dom"), re.S)
            return json.loads(unescape(m[-1])) if m else None
    words = {t: {"dur": round(it["words"][-1][0] + it["words"][-1][1] - it["words"][0][0], 3), "words": [[w[0] - it["words"][0][0], w[1], w[2]] for w in it["words"]]} for t, it in (pack or {}).get("items", {}).items() if it.get("words")}
    engine()
    code = ('const fs=require("fs");require(process.argv[1]);const[L,V]=JSON.parse(fs.readFileSync(0,"utf8"));const f=LE.compile(L,new Map(Object.entries(V)));'
            'console.log(JSON.stringify(LE.digest(f)))')
    r = subprocess.run([node, "-e", code, str(ROOT / "dist" / "live-explainer.js")], input=json.dumps([lesson, words]), capture_output=True, text=True)
    if r.returncode:
        log(r.stderr[-1500:])
        return None
    return json.loads(r.stdout)


def chrome():
    for c in [os.environ.get("CHROME"), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", *(shutil.which(x) for x in ("google-chrome", "chromium", "chromium-browser", "chrome", "msedge")),
              *sorted(glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium_headless_shell-*/*/*headless-shell*")), reverse=True), *sorted(glob.glob(os.path.expanduser("~/Library/Caches/ms-playwright/chromium_headless_shell-*/*/*headless-shell*")), reverse=True)]:
        if c and Path(c).exists():
            return c
    return None


def headless(page: Path, frag: str, *flags) -> str:
    c = chrome()
    if not c:
        sys.exit("没找到 Chrome 系浏览器；可以用环境变量 CHROME 指定，或直接打开成品，在网址后面加 #sheet")
    with tempfile.TemporaryDirectory() as d:
        base = [c, "--headless", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={d}", "--virtual-time-budget=9000"]
        return subprocess.run([*base, *flags, page.resolve().as_uri() + frag], check=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=90).stdout.decode("utf-8", "ignore")


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("cmd", choices=["check", "build", "sheet", "thin", "bundle", "skill"])
    a.add_argument("lesson", nargs="?", type=Path)
    a.add_argument("-o", "--out", type=Path)
    a.add_argument("-s", "--source", type=Path, help="原始输入文字文件（Markdown/纯文本），注入总览页“原始资料”按钮")
    a.add_argument("--voice")
    a.add_argument("--rate")
    a.add_argument("--silent", action="store_true")
    a.add_argument("--strict", action="store_true", help="体检有错误就以 2 退出")
    a.add_argument("--open", action="store_true")
    o = a.parse_args()
    if o.cmd == "bundle":
        n = len(engine().encode())
        (ROOT / "dist" / "SKILL-all.md").write_text(book(), encoding="utf-8")
        return print(json.dumps({"ok": True, "out": str(ROOT / "dist" / "live-explainer.js"), "bytes": n}, ensure_ascii=False))
    if o.cmd == "skill":
        return print(json.dumps(skill_zip(o.out or Path("live-explainer-skill.zip")), ensure_ascii=False))
    if not o.lesson:
        a.error("要给一份剧本")
    lesson = load(o.lesson)
    base = o.lesson.with_name(re.sub(r"(\.lesson)?\.json$", "", o.lesson.name))
    if o.source:
        lesson["source"] = o.source.read_text(encoding="utf-8")
    elif not (isinstance(lesson.get("source"), str) and lesson["source"].strip()):
        auto_src = base.with_name(base.name + ".source.md")
        if auto_src.exists():
            lesson["source"] = auto_src.read_text(encoding="utf-8")
    if o.cmd == "thin":
        out = o.out or base.with_name(base.name + ".web.html")
        t = (ROOT / "templates" / "web.html").read_text(encoding="utf-8")
        i, j = t.index("/*剧本开始*/"), t.index("/*剧本结束*/")
        body = json.dumps(lesson, ensure_ascii=False, indent=1).replace("<", "\\u003c")
        out.write_text(re.sub(r"<title>.*?</title>", lambda _: f"<title>{esc(lesson.get('title', ''))}</title>", t[:i] + "/*剧本开始*/" + body + t[j:], count=1), encoding="utf-8")
        return print(json.dumps({"ok": True, "out": str(out), "bytes": out.stat().st_size}, ensure_ascii=False))
    v = lesson.get("voice") if isinstance(lesson.get("voice"), dict) else {}
    pack, bad = None, []
    if not o.silent and o.cmd == "build" and lesson.get("voice") != "none":
        pack, bad = asyncio.run(voice_pack(says(lesson), o.voice or ("edge:" + v["edge"] if v.get("edge") else "edge:zh-CN-YunyangNeural"), o.rate or v.get("rate") or "-8%"))
        if not pack:
            log("[配音] 一句都没配上，出无声版：打开后会用浏览器朗读，再不行就按字幕节奏放")
    info = check(lesson, pack) or {}
    if o.cmd == "check" and info.get("outline"):  # 连着念一遍：像一个人在一路追问，就对了
        log("一路问下来：")
        for n, s in enumerate(info["outline"], 1):
            k = s.get("sketch")
            log(f"  {n} {s['asks']}　{s['beats']} 句，镜头{s['camera']}" + (f"，图上 {k['nodes']} 样东西、{k['lines']} 条线" if k else "") + (f"，用 {' '.join(s['parts'])}" if s["parts"] else "") + (f"，给出名字：{'、'.join(s['terms'])}" if s["terms"] else ""))
    for i in info.get("issues", []):
        log(("✗ " if i["lv"] == "error" else "· ") + i["at"] + "：" + i["msg"])
    errs = [i for i in info.get("issues", []) if i["lv"] == "error"]
    if not info:
        log("[体检] 本机没有 Node，也没有 Chrome 系浏览器，没查；打开成品网页，控制台里有同一份结果")
    if o.cmd == "check":
        print(json.dumps({"ok": bool(info) and not errs, **info}, ensure_ascii=False))
        sys.exit(2 if o.strict and (errs or not info) else 0)
    if o.cmd == "sheet":
        out = o.out or base.with_name(base.name + ".sheet.png")
        n = info.get("beats") or sum(len(s.get("beats", [])) for s in lesson["scenes"])
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "a.html"
            p.write_text(html(lesson, None), encoding="utf-8")
            tall = 150 + math.ceil(n / 4) * 292 + len(info.get("issues", [])) * 26
            real = re.search(r'data-sheet="(\d+)"', headless(p, "#sheet", f"--window-size=1600,{tall}", "--dump-dom"))  # 先问一声实际多高，免得底下留白或者截掉
            headless(p, "#sheet", f"--window-size=1600,{real[1] if real else tall}", f"--screenshot={out.resolve()}")
    else:
        if o.out:
            out = o.out
            out.parent.mkdir(parents=True, exist_ok=True)
        else:
            out = archive_out(lesson, o.lesson)
            archive_sources(out, o.lesson, lesson)
        out.write_text(html(lesson, pack), encoding="utf-8")
        if o.open:
            subprocess.run(["open" if sys.platform == "darwin" else "xdg-open", str(out)], check=False)
    print(json.dumps({"ok": not errs, "out": str(out), "bytes": out.stat().st_size, "seconds": info.get("seconds"), "moves": info.get("moves"), "voiced": bool(pack), "unvoiced": len(bad), "checked": bool(info), "issues": info.get("issues", [])}, ensure_ascii=False))
    if o.strict and errs:
        sys.exit(2)


if __name__ == "__main__":
    main()
