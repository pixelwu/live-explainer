/* ==========================================================================
 * Live Explainer — Deterministic Audio-Driven Player Engine
 * --------------------------------------------------------------------------
 * Single continuous audio track + YouTube-style segmented chapter scrubber +
 * deterministic beat folding (100% scrub-safe forward & backward).
 * ========================================================================== */

(function () {
  const SPEEDS = [1.0, 1.25, 1.5, 0.85];

  const lesson = JSON.parse(document.getElementById("lesson-data").textContent.trim());
  const audioB64 = (document.getElementById("audio-data").textContent || "").trim();

  // DOM refs
  const app = document.getElementById("app");
  const titleEl = document.getElementById("lesson-title");
  const subEl = document.getElementById("lesson-sub");
  const stageSvg = document.getElementById("stage-svg");
  const startVeil = document.getElementById("start-veil");
  const startMeta = document.getElementById("start-meta");
  const subtitleEl = document.getElementById("subtitle-text");
  const chapterTrack = document.getElementById("chapter-track");
  const scrubberWrap = document.getElementById("scrubber-wrap");
  const tooltip = document.getElementById("scrubber-tooltip");
  const tooltipChapter = document.getElementById("tooltip-chapter");
  const tooltipTime = document.getElementById("tooltip-time");
  const btnPlay = document.getElementById("btn-play");
  const timeReadout = document.getElementById("time-readout");
  const currentChapterEl = document.getElementById("current-chapter");
  const btnSpeed = document.getElementById("btn-speed");
  const btnOverview = document.getElementById("btn-overview");
  const btnAsk = document.getElementById("btn-ask");
  const overviewOverlay = document.getElementById("overview-overlay");
  const btnCloseOverview = document.getElementById("btn-close-overview");
  const overviewCaption = document.getElementById("overview-caption");
  const overviewSvg = document.getElementById("overview-svg");
  const overviewTakeaways = document.getElementById("overview-takeaways");
  const reflectionBar = document.getElementById("reflection-bar");
  const reflectionText = document.getElementById("reflection-text");
  const btnContinue = document.getElementById("btn-continue");
  const stageSwitches = document.getElementById("stage-switches");
  const toastEl = document.getElementById("toast");
  const audioEl = document.getElementById("audio");

  const stage = new window.StageKit.StageRenderer(stageSvg);
  const overviewRenderer = new window.StageKit.StageRenderer(overviewSvg);

  // Flatten timeline beats for O(log N) / quick lookup
  const chapters = lesson.chapters || [];
  const flatBeats = [];
  chapters.forEach((ch, chIdx) => {
    (ch.beats || []).forEach((b, bIdx) => {
      flatBeats.push({
        chIdx,
        bIdx,
        startMs: b.startMs,
        endMs: b.endMs,
        beat: b,
        chapter: ch,
      });
    });
  });

  const totalMs = lesson.totalMs || (flatBeats.length ? flatBeats[flatBeats.length - 1].endMs : 1000);
  const hasAudio = audioB64.length > 0;

  // Player state
  let isPlaying = false;
  let speedIdx = 0;
  let currentMs = 0;
  let activeChIdx = -1;
  let activeBeatFlatIdx = -1;
  let isScrubbing = false;
  let lastRafTs = 0;
  let dismissedStart = false;
  let pausedCheckpoints = new Set();
  let activeSwitchIdx = -1;
  let toastTimer = null;

  // Helpers
  function fmtTime(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2200);
  }

  function initAudio() {
    if (!hasAudio) return;
    const raw = atob(audioB64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const blob = new Blob([bytes], { type: "audio/mpeg" });
    audioEl.src = URL.createObjectURL(blob);
    audioEl.addEventListener("ended", () => {
      isPlaying = false;
      currentMs = totalMs;
      syncUI();
      updatePlayState();
    });
  }

  // Build YouTube-style segmented chapter progress bar
  const segmentEls = [];
  function buildSegmentedTrack() {
    chapterTrack.innerHTML = "";
    chapters.forEach((ch, idx) => {
      const seg = document.createElement("div");
      seg.className = "chapter-segment";
      const dur = Math.max(1, (ch.endMs || 0) - (ch.startMs || 0));
      seg.style.flexGrow = String(dur);
      seg.style.flexBasis = "0";
      seg.dataset.chIdx = String(idx);

      const fill = document.createElement("div");
      fill.className = "chapter-segment-fill";
      seg.appendChild(fill);

      chapterTrack.appendChild(seg);
      segmentEls.push({ seg, fill, ch, idx });
    });
  }

  function locateTime(ms) {
    const clamped = Math.max(0, Math.min(totalMs, ms));
    let found = 0;
    for (let i = 0; i < flatBeats.length; i++) {
      if (clamped >= flatBeats[i].startMs) found = i;
      else break;
    }
    return { clamped, flatIdx: found, entry: flatBeats[found] };
  }

  function findChapterAt(ms) {
    for (let i = 0; i < chapters.length; i++) {
      if (ms <= chapters[i].endMs || i === chapters.length - 1) return i;
    }
    return 0;
  }

  /** Determine initial visibility of each element in a chapter */
  function getChapterInitialHiddenSet(ch) {
    const shownInBeats = new Set();
    for (const b of ch.beats || []) {
      for (const id of b.show || []) shownInBeats.add(id);
    }
    const hidden = new Set();
    for (const spec of ch.elements || []) {
      if (spec.initial === "hidden") hidden.add(spec.id);
      else if (spec.initial === "visible") hidden.delete(spec.id);
      else if (shownInBeats.has(spec.id)) hidden.add(spec.id);
    }
    return hidden;
  }

  /** Fold beats 0..bIdx deterministically to compute visual state */
  function computeBeatState(ch, bIdx, overridePatch = null) {
    const hiddenSet = getChapterInitialHiddenSet(ch);
    const visibleMap = new Map();
    const strikeSet = new Set();
    const patches = new Map();

    for (const spec of ch.elements || []) {
      visibleMap.set(spec.id, !hiddenSet.has(spec.id));
    }

    const beats = ch.beats || [];
    let prevVisibleCount = 0;
    for (let i = 0; i <= bIdx && i < beats.length; i++) {
      const b = beats[i];
      if (i === bIdx) {
        // How much non-container content was already on screen before this beat
        for (const spec of ch.elements || []) {
          if (visibleMap.get(spec.id) && spec.type !== "band" && spec.type !== "divider") prevVisibleCount++;
        }
      }
      for (const id of b.show || []) visibleMap.set(id, true);
      for (const id of b.hide || []) visibleMap.set(id, false);
      for (const id of b.strike || []) strikeSet.add(id);
      for (const id of b.unstrike || []) strikeSet.delete(id);
      if (b.update) {
        for (const [id, p] of Object.entries(b.update)) {
          patches.set(id, Object.assign({}, patches.get(id) || {}, p));
        }
      }
    }

    const curBeat = beats[bIdx] || {};
    let focusSet = new Set(curBeat.focus || []);
    let accentSet = new Set(curBeat.accent || []);
    let flowSet = new Set(curBeat.flow || []);

    // Auto-spotlight: if a beat reveals new content on top of existing content
    // and declares no `focus`, the newly shown (+ accented) elements become the
    // focus. Write `"focus": []` to opt out.
    if (!curBeat.focus && (curBeat.show || []).length && prevVisibleCount > 0) {
      focusSet = new Set([...(curBeat.show || []), ...accentSet]);
    }

    // Apply optional interactive scenario switch override
    if (overridePatch) {
      if (overridePatch.update) {
        for (const [id, p] of Object.entries(overridePatch.update)) {
          patches.set(id, Object.assign({}, patches.get(id) || {}, p));
        }
      }
      if (overridePatch.focus) focusSet = new Set(overridePatch.focus);
      if (overridePatch.accent) accentSet = new Set(overridePatch.accent);
      if (overridePatch.flow) flowSet = new Set(overridePatch.flow);
      for (const id of overridePatch.show || []) visibleMap.set(id, true);
      for (const id of overridePatch.hide || []) visibleMap.set(id, false);
    }

    const hasFocus = focusSet.size > 0;
    const stateMap = new Map();
    for (const spec of ch.elements || []) {
      const vis = !!visibleMap.get(spec.id);
      const isFocused = focusSet.has(spec.id);
      stateMap.set(spec.id, {
        visible: vis,
        focus: isFocused,
        dim:
          hasFocus &&
          vis &&
          !isFocused &&
          !accentSet.has(spec.id) &&
          spec.type !== "band" &&
          spec.type !== "divider",
        accent: accentSet.has(spec.id),
        strike: strikeSet.has(spec.id),
        flow: flowSet.has(spec.id),
      });
    }

    return { stateMap, patches };
  }

  function renderSwitches(ch) {
    const switches = ch.switches || [];
    activeSwitchIdx = -1;
    if (!switches.length) {
      stageSwitches.hidden = true;
      stageSwitches.innerHTML = "";
      return;
    }
    stageSwitches.hidden = false;
    stageSwitches.innerHTML = "";
    switches.forEach((sw, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stage-switch-btn";
      btn.textContent = sw.label;
      btn.addEventListener("click", () => {
        if (isPlaying) pause();
        activeSwitchIdx = idx;
        updateSwitchButtons();
        applyCurrentBeatVisual(sw.apply);
        if (sw.caption) setSubtitle(sw.caption);
      });
      stageSwitches.appendChild(btn);
    });
  }

  function updateSwitchButtons() {
    Array.from(stageSwitches.children).forEach((btn, idx) => {
      btn.classList.toggle("is-active", idx === activeSwitchIdx);
    });
  }

  function setSubtitle(text) {
    if (subtitleEl.textContent === text) return;
    subtitleEl.classList.add("is-swapping");
    setTimeout(() => {
      subtitleEl.textContent = text || "";
      subtitleEl.classList.remove("is-swapping");
    }, 60);
  }

  function applyCurrentBeatVisual(overridePatch = null) {
    if (activeBeatFlatIdx < 0 || activeBeatFlatIdx >= flatBeats.length) return;
    const entry = flatBeats[activeBeatFlatIdx];
    const ch = entry.chapter;
    const { stateMap, patches } = computeBeatState(ch, entry.bIdx, overridePatch);
    stage.resetPatches();
    for (const [id, p] of patches.entries()) stage.applyPatch(id, p);
    stage.applyStates(stateMap);
  }

  function syncUI() {
    const { clamped, flatIdx, entry } = locateTime(currentMs);
    currentMs = clamped;

    // Update chapter canvas if chapter changed
    if (entry && entry.chIdx !== activeChIdx) {
      activeChIdx = entry.chIdx;
      stage.render(entry.chapter.elements || []);
      renderSwitches(entry.chapter);
      activeBeatFlatIdx = -1;
    }

    // Update beat visual state & subtitle if beat changed
    if (entry && flatIdx !== activeBeatFlatIdx) {
      // Optional checkpoint pause when naturally crossing a pauseAfter beat
      if (
        isPlaying &&
        activeBeatFlatIdx >= 0 &&
        flatIdx === activeBeatFlatIdx + 1 &&
        !isScrubbing
      ) {
        const prevBeat = flatBeats[activeBeatFlatIdx].beat;
        if (prevBeat && prevBeat.pauseAfter && !pausedCheckpoints.has(activeBeatFlatIdx)) {
          pausedCheckpoints.add(activeBeatFlatIdx);
          pause();
          currentMs = prevBeat.endMs - 20;
          if (hasAudio) audioEl.currentTime = currentMs / 1000;
          reflectionText.textContent = prevBeat.question || "停一秒想想：接下来会怎么走？";
          reflectionBar.hidden = false;
          updateProgressBars();
          return;
        }
      }

      activeBeatFlatIdx = flatIdx;
      activeSwitchIdx = -1;
      updateSwitchButtons();
      applyCurrentBeatVisual(null);
      setSubtitle(entry.beat.subtitle || entry.beat.say || "");
      currentChapterEl.textContent = `${String(entry.chIdx + 1).padStart(2, "0")}/${String(
        chapters.length
      ).padStart(2, "0")} · ${entry.chapter.title}`;
    }

    updateProgressBars();
  }

  function updateProgressBars() {
    timeReadout.textContent = `${fmtTime(currentMs)} / ${fmtTime(totalMs)}`;
    chapterTrack.setAttribute("aria-valuenow", String(Math.round((currentMs / totalMs) * 100)));

    segmentEls.forEach(({ seg, fill, ch, idx }) => {
      const start = ch.startMs || 0;
      const end = ch.endMs || totalMs;
      const dur = Math.max(1, end - start);
      let pct = 0;
      if (currentMs >= end) pct = 100;
      else if (currentMs > start) pct = ((currentMs - start) / dur) * 100;
      fill.style.width = `${pct}%`;
      seg.classList.toggle("is-current", idx === activeChIdx);
    });
  }

  function updatePlayState() {
    app.dataset.state = isPlaying ? "playing" : "paused";
  }

  function dismissStartVeil() {
    if (dismissedStart) return;
    dismissedStart = true;
    startVeil.classList.add("is-dismissed");
  }

  function play() {
    dismissStartVeil();
    reflectionBar.hidden = true;
    if (currentMs >= totalMs - 80) {
      seekTo(0);
      pausedCheckpoints.clear();
    }
    isPlaying = true;
    if (hasAudio) {
      audioEl.playbackRate = SPEEDS[speedIdx];
      audioEl.currentTime = currentMs / 1000;
      audioEl.play().catch(() => {
        isPlaying = false;
        updatePlayState();
      });
    } else {
      lastRafTs = performance.now();
    }
    updatePlayState();
  }

  function pause() {
    isPlaying = false;
    if (hasAudio) audioEl.pause();
    updatePlayState();
  }

  function togglePlay() {
    if (isPlaying) pause();
    else play();
  }

  function seekTo(ms) {
    dismissStartVeil();
    reflectionBar.hidden = true;
    currentMs = Math.max(0, Math.min(totalMs, ms));
    if (hasAudio && Number.isFinite(audioEl.duration)) {
      audioEl.currentTime = currentMs / 1000;
    } else if (hasAudio) {
      audioEl.currentTime = currentMs / 1000;
    }
    syncUI();
  }

  function stepBeat(delta) {
    if (!flatBeats.length) return;
    const idx = Math.max(0, activeBeatFlatIdx);
    const cur = flatBeats[idx];
    // If stepping backward and >1.2s into current beat, jump to start of current beat first
    if (delta < 0 && cur && currentMs - cur.startMs > 1200) {
      seekTo(cur.startMs + 10);
      return;
    }
    const targetIdx = Math.max(0, Math.min(flatBeats.length - 1, idx + delta));
    seekTo(flatBeats[targetIdx].startMs + 10);
  }

  // Main animation/sync loop
  function tick(ts) {
    if (isPlaying && !isScrubbing) {
      if (hasAudio) {
        currentMs = audioEl.currentTime * 1000;
      } else {
        const dt = Math.min(100, ts - (lastRafTs || ts));
        lastRafTs = ts;
        currentMs += dt * SPEEDS[speedIdx];
        if (currentMs >= totalMs) {
          currentMs = totalMs;
          isPlaying = false;
          updatePlayState();
        }
      }
      syncUI();
    }
    requestAnimationFrame(tick);
  }

  // Segmented scrubber pointer & hover interactions
  function pointerToTime(clientX) {
    const rect = chapterTrack.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return { ratio, ms: ratio * totalMs, relX: clientX - rect.left, width: rect.width };
  }

  function updateScrubTooltip(clientX) {
    const { ms, relX, width } = pointerToTime(clientX);
    const chIdx = findChapterAt(ms);
    const ch = chapters[chIdx];
    segmentEls.forEach(({ seg, idx }) => seg.classList.toggle("is-hovered", idx === chIdx));
    if (ch) {
      tooltipChapter.textContent = `${String(chIdx + 1).padStart(2, "0")} · ${ch.title}`;
      tooltipTime.textContent = fmtTime(ms);
      tooltip.hidden = false;
      const half = Math.max(64, (tooltip.offsetWidth || 140) / 2);
      const clampedX = Math.max(half, Math.min(width - half, relX));
      tooltip.style.left = `${clampedX}px`;
    }
  }

  chapterTrack.addEventListener("pointermove", (e) => {
    updateScrubTooltip(e.clientX);
    if (isScrubbing) {
      const { ms } = pointerToTime(e.clientX);
      seekTo(ms);
    }
  });

  chapterTrack.addEventListener("pointerleave", () => {
    if (!isScrubbing) {
      tooltip.hidden = true;
      segmentEls.forEach(({ seg }) => seg.classList.remove("is-hovered"));
    }
  });

  chapterTrack.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    isScrubbing = true;
    chapterTrack.classList.add("is-scrubbing");
    chapterTrack.setPointerCapture(e.pointerId);
    const { ms } = pointerToTime(e.clientX);
    updateScrubTooltip(e.clientX);
    seekTo(ms);
  });

  chapterTrack.addEventListener("pointerup", (e) => {
    if (!isScrubbing) return;
    isScrubbing = false;
    chapterTrack.classList.remove("is-scrubbing");
    tooltip.hidden = true;
    segmentEls.forEach(({ seg }) => seg.classList.remove("is-hovered"));
    chapterTrack.releasePointerCapture(e.pointerId);
  });

  // Static Overview Modal
  function initOverview() {
    const ov = lesson.overview;
    if (!ov) {
      btnOverview.hidden = true;
      return;
    }
    overviewCaption.textContent = ov.caption || "";
    overviewRenderer.render(ov.elements || []);
    const allVis = new Map();
    (ov.elements || []).forEach((s) =>
      allVis.set(s.id, { visible: true, accent: !!s.accent, flow: !!s.flow })
    );
    overviewRenderer.applyStates(allVis);

    overviewTakeaways.innerHTML = "";
    (ov.takeaways || []).forEach((t) => {
      const li = document.createElement("li");
      li.textContent = t;
      overviewTakeaways.appendChild(li);
    });
  }

  function setOverview(open) {
    if (open && isPlaying) pause();
    overviewOverlay.hidden = !open;
    btnOverview.classList.toggle("is-active", open);
  }

  // "Ask AI" context builder & clipboard copy
  async function copyAskContext() {
    const entry = flatBeats[Math.max(0, activeBeatFlatIdx)];
    const chTitle = entry ? entry.chapter.title : "";
    const line = entry ? entry.beat.say || entry.beat.subtitle || "" : "";
    const prompt = [
      `我在看《${lesson.title}》动态讲解，停在「${chTitle}」这一幕（${fmtTime(currentMs)}）。`,
      `刚才讲到这句：“${line}”`,
      `我这里没完全听透，帮我换个更直白的例子拆一下：`,
    ].join("\n");

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(prompt);
      } else {
        throw new Error("fallback");
      }
    } catch {
      const ta = document.createElement("textarea");
      ta.value = prompt;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    showToast("已复制当前幕上下文，可直接贴回对话追问");
  }

  // Event bindings
  startVeil.addEventListener("click", play);
  btnPlay.addEventListener("click", togglePlay);
  btnContinue.addEventListener("click", play);
  btnOverview.addEventListener("click", () => setOverview(overviewOverlay.hidden));
  btnCloseOverview.addEventListener("click", () => setOverview(false));
  overviewOverlay.addEventListener("click", (e) => {
    if (e.target === overviewOverlay) setOverview(false);
  });
  btnAsk.addEventListener("click", copyAskContext);

  btnSpeed.addEventListener("click", () => {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    const rate = SPEEDS[speedIdx];
    btnSpeed.textContent = `${rate.toFixed(rate % 1 === 0 ? 1 : 2)}x`;
    if (hasAudio) audioEl.playbackRate = rate;
  });

  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.code === "Escape" && !overviewOverlay.hidden) {
      setOverview(false);
      return;
    }
    if (!overviewOverlay.hidden) return;

    if (e.code === "Space") {
      e.preventDefault();
      togglePlay();
    } else if (e.code === "ArrowLeft") {
      e.preventDefault();
      stepBeat(-1);
    } else if (e.code === "ArrowRight") {
      e.preventDefault();
      stepBeat(1);
    } else if (e.key === "o" || e.key === "O") {
      setOverview(true);
    } else if (e.key === "c" || e.key === "C") {
      copyAskContext();
    }
  });

  // Bootstrap
  titleEl.textContent = lesson.title || "动态讲解";
  subEl.textContent = lesson.subtitle || "";
  startMeta.textContent = `${chapters.length} 幕 · ${fmtTime(totalMs)}`;
  const startTitleEl = document.getElementById("start-title");
  if (startTitleEl) startTitleEl.textContent = lesson.title || "";
  const startSubEl = document.getElementById("start-sub");
  if (startSubEl) startSubEl.textContent = lesson.subtitle || "";
  initAudio();
  buildSegmentedTrack();
  initOverview();
  syncUI();

  // Deep links: #t=29.5 seeks (seconds), #overview opens the overview, &instant skips transitions
  if (/instant/.test(location.hash)) {
    document.documentElement.classList.add("is-instant");
  }
  const hashT = location.hash.match(/t=([\d.]+)/);
  if (hashT) {
    startVeil.style.transition = "none";
    seekTo(parseFloat(hashT[1]) * 1000);
  }
  if (/overview/.test(location.hash)) {
    startVeil.style.transition = "none";
    dismissStartVeil();
    setOverview(true);
  }

  requestAnimationFrame(tick);
})();
