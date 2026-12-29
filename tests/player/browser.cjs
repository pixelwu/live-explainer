/* 管道驱动无头浏览器：不占端口，不用装任何包。找不到浏览器就返回 null */
const { spawn, execFileSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const find = () => {
  const has = f => f && fs.existsSync(f), which = n => { try { return execFileSync("which", [n], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return ""; } };
  const own = [".cache/ms-playwright", "Library/Caches/ms-playwright"].map(d => path.join(os.homedir(), d)).filter(has)
    .flatMap(d => fs.readdirSync(d).filter(x => x.startsWith("chromium")).sort().reverse().flatMap(x => fs.readdirSync(path.join(d, x)).filter(y => y.startsWith("chrome-")).flatMap(y => ["chrome-headless-shell", "headless_shell", "chrome"].map(z => path.join(d, x, y, z)))));
  return [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", ...["google-chrome", "chromium", "chromium-browser", "chrome"].map(which), ...own].find(has);
};
module.exports = async (url, { w = 1280, h = 720, dark = false } = {}) => {
  const bin = find();
  if (!bin) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "le-test-")), p = spawn(bin, ["--headless", "--no-sandbox", "--remote-debugging-pipe", "--hide-scrollbars", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required", "--mute-audio", `--user-data-dir=${dir}`, "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  let id = 0, buf = "";
  const wait = new Map(), logs = [];
  p.stdio[4].on("data", d => {
    buf += d;
    for (let i; (i = buf.indexOf("\0")) >= 0; ) {
      const m = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      if (wait.has(m.id)) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); }
      else if (m.method === "Runtime.exceptionThrown") logs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
  });
  const raw = (method, params = {}, sessionId) => new Promise((ok, no) => { wait.set(++id, [ok, no]); p.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0"); });
  const { targetInfos } = await raw("Target.getTargets"), { sessionId } = await raw("Target.attachToTarget", { targetId: targetInfos.find(t => t.type === "page").targetId, flatten: true }), send = (m, q) => raw(m, q, sessionId);
  await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }), send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] })]);
  const ev = async x => { const r = await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const until = async (x, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise(r => setTimeout(r, 60))) try { if (await ev(x)) return true; } catch (e) {} return false; };
  const open = async u => { await send("Page.navigate", { url: "about:blank" }); await send("Page.navigate", { url: u }); if (!(await until("document.querySelector('.le')?.dataset.ready==='1'"))) throw new Error("没跑起来：" + logs[0]); };
  await open(url);
  return { ev, until, open, logs, send, shot: async f => fs.writeFileSync(f, Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 85 })).data, "base64")), key: async (key, code = key) => { for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key, code }); }, click: async (x, y) => { for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); }, close: () => { p.kill(); setTimeout(() => fs.rmSync(dir, { recursive: true, force: true }), 200); } };
};
