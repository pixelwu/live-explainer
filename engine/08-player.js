/* Live Explainer v2 · 8/8 播放器
 * 一句 LE.play(剧本, { voice }) 就能放。界面全由这里生成，所以网页端只要引擎加剧本，不需要别的 HTML。
 * 放的时候只剩画面、字幕和一条细进度；动一下鼠标，控件才出来。 */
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

  /* 离线极简 Markdown 渲染器：供总览页「原始资料」面板使用 */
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

  /* 底色深不深。自己配的一套颜色也照这个分：深的算黑夜，浅的算白天 */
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

  /* 这个词说的是画面里哪样东西，就用那样东西的颜色；墨色的东西不上色，免得满屏都是重点 */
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
  /* 字幕按标点断句，一次一小段，跟着嘴走 */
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
      if (has("sheet")) return false; // 审片图一格格都是横的，跟窗口高矮没关系
      const b = opt.mount ? opt.mount.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
      return b.height > b.width * 1.12;
    };
    let map = null,
      film = LE.compile(lesson, null, { tall: upright() }),
      clock = null,
      voice = null;
    /* 导出视频、出审片图时没有人在看：停下来没人点，颜色也只听剧本的 */
    const solo = has("clean") || has("frame") || has("sheet");
    /* 白天和黑夜是一对：剧本配的那套算其中一套，另一套用现成的。看的人自己挑过，以后都照他挑的 */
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
            return null; // 有的网页壳不让存，那就只管这一回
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
      twist = null, // 手正抓着的旋钮
      spin = null, // 点了旋钮的另一项，画面正变过去
      ended = false;
    const lamp = () => {
      const to = dark(th) ? "白天" : "黑夜";
      for (const k of root.querySelectorAll(".le-dn")) {
        k.innerHTML = `<svg viewBox="0 0 24 24">${dark(th) ? SUN : MOON}</svg><span class="hide-s">${to}</span>`;
        k.title = `换成${to} (N)`;
        k.setAttribute("aria-label", "换成" + to);
        k.onclick = flip; // 控制条和总览上各有一个
      }
    };
    /* 换一身颜色：讲到哪、停在哪、手上拧着什么，都不动 */
    function flip() {
      look.put(!dark(th));
      th = dress(!dark(th));
      st.textContent = CSS(th);
      for (const s of [stage, mini]) {
        s.th = th;
        s.pen = new LE.Pen(s.g, th);
        s.sp.clear(); // 小人是先画好再盖章的，旧颜色的章不能留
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
      still = null; // 开场剧照停在第几秒；开始播放后为空
    /* 疑问一直写在最上面，字幕在最下面，中间整块都是画面：谁冒出来、谁收起来，画面都不挪 */
    const resize = () => {
      const w = root.clientWidth,
        h = root.clientHeight,
        two = w <= 640 ? 38 : 0, // 窄屏上字幕会折成两行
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

    /* —— 一帧：t 决定一切，包括字幕、疑问、停下来猜的按钮 —— */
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
      /* 讲完停着看整张的时候，字幕收起来 */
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
    /* —— 停下来等人 ——
     * 说到 ask、try，等这句的动作都落定了就停住，不倒数，也不自己往下走：他选了、点了“继续”、按了空格，才接着讲。
     * 停没停只看此刻在第几秒，不另外记，拖进度条、按左右键跳过来，也一样停得住 */
    const calm = b => Math.max(b.t2 - b.think, b.t1 + 0.16),
      held = () => {
        if (on || solo || !veil.hidden) return null;
        const { beat: b } = film.now(t);
        return b && b.think && t >= calm(b) - 0.01 && t < b.t2 - 0.02 ? b : null;
      };
    /* 动手的时候，画面里的时间要接着走，漏水、排队这些才看得见后果。走到这一段的头就停住；再动一下，从头再演一遍 */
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
              if (!ok) sign(S.answer, "yes", "✓ "); // 选错了，把对的也指出来，多留一会儿看清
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
      sub.style.bottom = w < 900 ? 74 + ask.offsetHeight + "px" : ""; // 窄屏上，问题摞在选项上面
      sub.classList.toggle("tight", w >= 900 && LE.measure(sub.textContent, clamp(w * 0.0215, 18, 29)) > w * 0.46); // 宽屏上只剩半边宽，要折行的就小一号，不顶到画面上
    }
    /* —— 自己动手看关系：点哪样东西，从哪来、通向哪就亮起来；拿掉它，看谁跟着断 —— */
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

    /* 上手试：点一下就改模型的旋钮；接着讲的时候，剧本把一切放回原位 */
    function poke(x, y) {
      const { beat: b } = film.now(t);
      if (!b.src.try || t < b.t1 || t >= b.t2) return false;
      const id = b.tryId,
        key = stage.hit(film, x, y, t, id);
      if (!key) return false;
      const o = film.objs.get(id),
        /* 看的是旋钮要去哪，不是走到哪了：连着点两下，就是拧过去再拧回来 */
        r = o.part.poke && o.part.poke(o, key, Math.max(t, Math.min(t + 0.4, b.t2 - 0.01)));
      if (!r) return false;
      if (!tamper) tamper = { a: b.t1, b: b.t2, was: new Map(), sims: new Set() };
      fresh = true;
      stir();
      force(o, r.prop, r.to, on || run ? 0.35 : 0); // 暂停着也能试，点了当场就变
      LE.prepare(film, tamper.sims);
      return true;
    }
    /* 从此刻起，这个旋钮听看的人的；原来的样子先记着，讲下去时放回去 */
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
    /* —— 图上的旋钮：随时能伸手拖。讲到一半去拖，就先停住等你 —— */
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
      if (away) return draw(); // 题还没选，刚才是岔出去看图了：先回到题上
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
    /* 有配音用配音；没有就请浏览器念；再没有就按估时无声放。中途失声也接着放，不停在半路 */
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
    /* 配音到了，或者屏幕横竖换了，整部重排一遍，停在原来那一句 */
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
        run = !!(tamper && b.src.try); // 话没说完就已经动手了，别把他拧出来的变化冻住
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
      /* 回看用的总览不打聚光：聚光是讲到那句时提醒往哪儿看的，静下来看，要整张都清楚 */
      s.render(Object.assign({}, film, { focus: [{ t: -1, refs: null }], hand: null }), x);
    };
    /* 没指定剧照：线稿用第一句说完那一刻，整张刚摆出来；别的用第一幕收尾，问题摆出来了，答案还没给 */
    const posterAt = () => {
      const p = lesson.poster,
        b = typeof p === "string" && film.beats.find(b => b.text.includes(p));
      return b ? b.t1 : typeof p === "number" ? clamp(p, 0, film.total) : film.beats[0] && film.scenes[0].sk ? film.beats[0].t1 - 0.05 : film.scenes[0] ? film.scenes[0].t1 - 0.4 : 0;
    };
    const keyT = s => {
      if (s.sk) return s.t1 - 0.05; // 线稿：讲完停着的那一刻，整张都在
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

    /* —— 手 —— */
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
      if (cv._mine) return void (cv._mine = false); // 刚拧完旋钮，不算点播放
      if (poke(e.clientX, e.clientY)) return draw();
      if (touch(e.clientX, e.clientY)) return;
      if (film.hand) {
        letGo();
        return draw();
      }
      const w = held();
      if (w) return say(w.src.ask ? "选一个，或者点“先不选，继续”" : "试好了，点“继续”接着讲"); // 随手点一下空白，不算他要走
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

    /* —— 起步 —— */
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
    /* 声音按这个顺序找：配音包 → 现场请 Gemini 配 → 浏览器朗读 → 无声。前一种没有，自动落到后一种 */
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
            if (!veil.hidden) return remap(m); // 还没开始看，直接换上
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
    /* 导出视频用：去掉进度条和按钮，字幕、疑问、停下来猜的那几秒都留着 */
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

  /* 一句话说完、画面落定的那一刻 */
  LE.rest = (film, b) => Math.max(b.t0, b.t2 - b.think - 0.3);

  /* 一张图看完整课：每句一格，配上台词和体检结果。给人审片，也给能看图的 AI 自查。 */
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
    document.documentElement.dataset.sheet = Math.ceil(box.lastElementChild.getBoundingClientRect().bottom + scrollY + 32); // 这一页实际多高，截图的人要用
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
