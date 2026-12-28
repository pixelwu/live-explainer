/* Live Explainer v2 · 6/7 声音适配层
 * 声音只向内核交两样东西：
 *   ① 一张时刻表   Map<台词原文, { dur, words?:[[第几秒,多长,"词"]…], gaps?:[[静音起,静音止]…], pcm? }>
 *   ② 一个会走的钟 { kind, play(), pause(), seek(t), now(), rate(x) }
 * 谁家的配音、有没有配音，内核都不知道，也不需要知道。 */
(function (G) {
  "use strict";
  const LE = G.LE,
    { clamp, lerp } = LE,
    SR = 24000;
  const V = (LE.voice = {});

  /* ───────── 解码、掐头去尾、找停顿 ───────── */
  const b64 = s => {
    const r = atob(s),
      u = new Uint8Array(r.length);
    for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i);
    return u;
  };
  /* 全片统一成一种采样率，拼起来才不会变调 */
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
      return new C(1, 1, 44100); // 老一点的 Safari 不收 24000，先按 44100 解，再换算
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

  /* ───────── 甲：离线配音包（本地 Agent 打包进来的） ─────────
   * { "items": { "<台词原文>": { "audio": "<base64 或网址，mp3/wav/ogg 都行>", "words": [[秒,时长,"词"]…] 可省 } } }
   * 整个包也可以只给一个网址，这就是“外挂音轨”。 */
  V.pack = async function (pack) {
    if (typeof pack === "string") pack = await (await fetch(pack)).json();
    const isUrl = a => a.length < 2000 && /^(https?|blob|data):|\.(mp3|wav|ogg|m4a|webm)(\?.*)?$/i.test(a); // base64 也可能以 / 开头，不能只看开头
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

  /* ───────── 乙：Gemini 语音（Gemini Canvas 里 key 留空，由宿主补上；别处填自己的 key） ─────────
   * 它不给逐词时刻，内核会拿标点去对静音。型号按顺序试，第一个能用的就用到底。 */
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
      if (u[0] === 82 && u[1] === 73 && u[2] === 70 && u[3] === 70) return decode(u); // RIFF 开头就是 WAV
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

  /* ───────── 拼成一条音轨 ─────────
   * 句子之间停多久由剧本说了算，不受配音自带的尾音影响；拼接在浏览器里做，所以打包时不需要 ffmpeg。 */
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

  /* ═════ 三种钟 ═════ */
  LE.clocks = {
    /* 没声音：自己走 */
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
    /* 真音轨：声音是主人。currentTime 一格一格地跳，用系统时钟补平，再慢慢往音频上靠，画面才不会一顿一顿 */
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
    /* 浏览器自带朗读：它念它的，画面去凑它。
     *   给逐词事件的声音 → 每收到一次就校准；不给的（Chrome 的 Google 在线音色）→ 靠每句的起止时刻，边放边学它的语速。
     *   嘴还没说完，画面在句尾等；嘴先说完，画面快走两步赶上。 */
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
          if (u && !live) return t; // 还没开口，先等着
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
  /* 找一个能念中文的声音：先要本机的（有逐词事件），再要名字好听的 */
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
