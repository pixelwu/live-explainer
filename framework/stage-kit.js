/* ==========================================================================
 * Live Explainer — StageKit SVG Structural Primitives
 * --------------------------------------------------------------------------
 * Geometry & DOM construction. Colors / strokes / motion live in CSS
 * (tokens.css, motion.css, player.css). Font sizes live HERE in TYPE because
 * node auto-sizing, wrapping and label pills depend on them.
 * Coordinate space: 960 x 480 (overview: 960 x 440).
 * ========================================================================== */

(function (global) {
  const SVG_NS = "http://www.w3.org/2000/svg";
  let rendererSeq = 0;

  /* Typography scale in SVG user units (stage renders ~1.0–1.4x on laptops). */
  const TYPE = {
    title: 19, titleLH: 25, titleWeight: 600,
    sub: 14.5, subLH: 20, subGap: 5,
    padX: 20, padY: 15, nodeMinW: 120, nodeMaxW: 360, nodeMinH: 54, nodeRx: 12,
    bandLabel: 15, bandTag: 13, bandRx: 16,
    edgeLabel: 13.5, labelPadX: 10, labelH: 24,
    wallLabel: 13.5,
    meterLabel: 15.5, meterValue: 15, meterBarH: 12,
    note: { lg: 26, md: 17, sm: 14 },
    badge: 12, badgeH: 20,
  };

  const BG_TYPES = new Set(["band", "divider"]);

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  /** Estimate text width (CJK ≈ 1em, ASCII ≈ 0.58em) to avoid clipping */
  function estimateWidth(str, fontSize) {
    if (!str) return 0;
    let units = 0;
    for (const ch of String(str)) units += ch.charCodeAt(0) > 255 ? 1.0 : 0.58;
    return units * fontSize;
  }

  /** Wrap text into lines that fit maxWidth (hard breaks with \n respected) */
  function wrapText(str, fontSize, maxWidth) {
    const raw = String(str || "");
    if (!raw) return [];
    const out = [];
    for (const seg of raw.split("\n")) {
      if (!maxWidth || estimateWidth(seg, fontSize) <= maxWidth) {
        out.push(seg);
        continue;
      }
      let cur = "";
      for (const ch of seg) {
        if (cur && estimateWidth(cur + ch, fontSize) > maxWidth) {
          out.push(cur);
          cur = ch;
        } else cur += ch;
      }
      if (cur) out.push(cur);
    }
    return out;
  }

  /** Baseline offset that vertically centers a glyph inside a line box */
  const baselineIn = (lineH, font) => (lineH - font) / 2 + font * 0.84;

  function fillLines(textEl, lines, x, lineH) {
    textEl.textContent = "";
    lines.forEach((line, idx) => {
      const ts = el("tspan", { x, dy: idx === 0 ? 0 : lineH }, textEl);
      ts.textContent = line;
    });
  }

  /** Polyline with softly rounded corners (used by elbow routes) */
  function roundedPath(pts, r) {
    if (pts.length < 3) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
      const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const rr = Math.min(r, l1 / 2, l2 / 2);
      if (rr < 0.5) {
        d += ` L ${p1.x} ${p1.y}`;
        continue;
      }
      const a = { x: p1.x - ((p1.x - p0.x) / l1) * rr, y: p1.y - ((p1.y - p0.y) / l1) * rr };
      const b = { x: p1.x + ((p2.x - p1.x) / l2) * rr, y: p1.y + ((p2.y - p1.y) / l2) * rr };
      d += ` L ${a.x} ${a.y} Q ${p1.x} ${p1.y} ${b.x} ${b.y}`;
    }
    const last = pts[pts.length - 1];
    return d + ` L ${last.x} ${last.y}`;
  }

  function ensureDefs(svg, uid) {
    let defs = svg.querySelector("defs[data-stagekit]");
    if (defs) return defs;
    defs = el("defs", { "data-stagekit": "1" }, svg);

    const makeArrow = (id, cls) => {
      const marker = el(
        "marker",
        {
          id, viewBox: "0 0 12 12", refX: 9.5, refY: 6,
          markerWidth: 11, markerHeight: 11,
          markerUnits: "userSpaceOnUse", orient: "auto-start-reverse",
        },
        defs
      );
      // Sleek notched arrowhead
      el("path", { class: cls, d: "M 1.5 1.8 L 10.5 6 L 1.5 10.2 L 3.6 6 z" }, marker);
    };
    makeArrow(`sk-${uid}-arrow`, "sk-arrow-head");
    makeArrow(`sk-${uid}-arrow-accent`, "sk-arrow-head is-accent");

    // Soft spotlight pool (scaled onto the current focus region)
    const spot = el("radialGradient", { id: `sk-${uid}-spot`, cx: "50%", cy: "50%", r: "50%" }, defs);
    el("stop", { offset: "0%", class: "sk-spot-stop-0" }, spot);
    el("stop", { offset: "55%", class: "sk-spot-stop-1" }, spot);
    el("stop", { offset: "100%", class: "sk-spot-stop-2" }, spot);

    // Lift shadow for focused / accented elements (monochrome, no glow)
    const lift = el(
      "filter",
      { id: `sk-${uid}-lift`, x: "-30%", y: "-40%", width: "160%", height: "190%" },
      defs
    );
    el("feDropShadow", { dx: 0, dy: 6, stdDeviation: 9, "flood-color": "#000", "flood-opacity": 0.55 }, lift);

    // Faint halo behind flowing signal dots
    const halo = el("filter", { id: `sk-${uid}-halo`, x: "-200%", y: "-200%", width: "500%", height: "500%" }, defs);
    el("feGaussianBlur", { stdDeviation: 2.6 }, halo);

    svg.style.setProperty("--sk-lift", `url(#sk-${uid}-lift)`);
    return defs;
  }

  class StageRenderer {
    constructor(svg) {
      this.svg = svg;
      this.uid = ++rendererSeq;
      this.items = new Map(); // id -> { spec, g, bbox, parts }
      this.spotlight = null;
      this._needsFlush = false;
    }

    clear() {
      while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
      this.items.clear();
      ensureDefs(this.svg, this.uid);
    }

    render(elements) {
      this.clear();
      // Layer order: spotlight -> bands/dividers -> edges -> nodes/walls/meters/notes
      const layerSpot = el("g", { class: "sk-layer-spot" }, this.svg);
      const layerBg = el("g", { class: "sk-layer-bg" }, this.svg);
      const layerEdges = el("g", { class: "sk-layer-edges" }, this.svg);
      const layerFg = el("g", { class: "sk-layer-fg" }, this.svg);

      this.spotlight = el(
        "ellipse",
        { class: "sk-spotlight", cx: 0, cy: 0, rx: 1, ry: 1, fill: `url(#sk-${this.uid}-spot)` },
        layerSpot
      );

      const edges = [];
      for (const spec of elements || []) {
        if (spec.type === "edge") edges.push(spec);
        else this._renderElement(spec, BG_TYPES.has(spec.type) ? layerBg : layerFg);
      }
      // Edges last so node bounding boxes exist for smart anchors.
      // Labeled edges render after unlabeled ones so sibling paths never cross a label pill.
      edges.sort((a, b) => (a.label ? 1 : 0) - (b.label ? 1 : 0));
      for (const spec of edges) this._renderEdge(spec, layerEdges);

      // Start hidden so the first state application can animate entrances
      for (const item of this.items.values()) item.g.classList.add("is-hidden");
      this._needsFlush = true;
      this._spotPlaced = false;
    }

    _renderElement(spec, parent) {
      const g = el(
        "g",
        {
          class: `sk-el sk-${spec.type}`,
          "data-id": spec.id,
          "data-variant": spec.variant || "default",
          "data-shape": spec.shape || "rect",
          "data-size": spec.size || "md",
        },
        parent
      );

      let bbox = { x: spec.x || 0, y: spec.y || 0, w: spec.w || 0, h: spec.h || 0 };
      let parts = {};
      switch (spec.type) {
        case "band": ({ bbox, parts } = this._buildBand(spec, g)); break;
        case "node": ({ bbox, parts } = this._buildNode(spec, g)); break;
        case "wall": ({ bbox, parts } = this._buildWall(spec, g)); break;
        case "meter": ({ bbox, parts } = this._buildMeter(spec, g)); break;
        case "note": ({ bbox, parts } = this._buildNote(spec, g)); break;
        case "divider": ({ bbox, parts } = this._buildDivider(spec, g)); break;
        case "rawSvg": g.innerHTML = spec.svg || ""; break;
        default: break;
      }
      this.items.set(spec.id, { spec, g, bbox, parts });
    }

    _buildBand(spec, g) {
      const { x, y, w, h, label, tag, rx = TYPE.bandRx } = spec;
      el("rect", { class: "sk-band-box", x, y, width: w, height: h, rx }, g);
      const parts = {};
      if (label) {
        parts.label = el(
          "text",
          { class: "sk-band-label", x: x + 20, y: y + 29, "font-size": TYPE.bandLabel },
          g
        );
        parts.label.textContent = label;
      }
      if (tag) {
        parts.tag = el(
          "text",
          { class: "sk-band-tag", x: x + w - 20, y: y + 29, "text-anchor": "end", "font-size": TYPE.bandTag },
          g
        );
        parts.tag.textContent = tag;
      }
      return { bbox: { x, y, w, h }, parts };
    }

    _buildNode(spec, g) {
      const T = TYPE;
      const labelStr = spec.label || "";
      const subStr = spec.sub || "";

      const autoW = Math.max(
        T.nodeMinW,
        Math.min(T.nodeMaxW, Math.max(estimateWidth(labelStr, T.title), estimateWidth(subStr, T.sub)) + T.padX * 2)
      );
      const w = spec.w || Math.ceil(autoW);
      const innerW = w - T.padX * 2;

      const titleLines = wrapText(labelStr, T.title, innerW);
      const subLines = wrapText(subStr, T.sub, innerW);
      const titleH = titleLines.length * T.titleLH;
      const subH = subLines.length ? T.subGap + subLines.length * T.subLH : 0;
      const h = spec.h || Math.ceil(Math.max(T.nodeMinH, titleH + subH + T.padY * 2));

      const x = spec.center ? spec.x - w / 2 : spec.x;
      const y = spec.center ? spec.y - h / 2 : spec.y;
      const rx = spec.shape === "pill" ? h / 2 : T.nodeRx;
      const cx = x + w / 2;

      const box = el("rect", { class: "sk-node-box", x, y, width: w, height: h, rx }, g);

      const blockTop = y + (h - (titleH + subH)) / 2;
      const titleY = blockTop + baselineIn(T.titleLH, T.title);
      const titleEl = el(
        "text",
        { class: "sk-node-title", x: cx, y: titleY, "text-anchor": "middle", "font-size": T.title },
        g
      );
      fillLines(titleEl, titleLines, cx, T.titleLH);

      let subEl = null;
      const subY = blockTop + titleH + T.subGap + baselineIn(T.subLH, T.sub);
      if (subLines.length || spec.allowSub) {
        subEl = el(
          "text",
          { class: "sk-node-sub", x: cx, y: subY, "text-anchor": "middle", "font-size": T.sub },
          g
        );
        fillLines(subEl, subLines, cx, T.subLH);
      }

      // Diagonal strike revealed on `.is-strike`
      el("line", { class: "sk-strike-line", x1: x + 12, y1: y + h - 10, x2: x + w - 12, y2: y + 10 }, g);

      // Optional badge pill sitting on the top-right border
      let badgeGroup = null, badgeBg = null, badgeText = null;
      if (spec.badge || spec.allowBadge) {
        badgeGroup = el("g", { class: "sk-node-badge" }, g);
        badgeBg = el("rect", { class: "sk-node-badge-bg", rx: T.badgeH / 2, height: T.badgeH }, badgeGroup);
        badgeText = el(
          "text",
          { class: "sk-node-badge-text", "text-anchor": "middle", "font-size": T.badge },
          badgeGroup
        );
        this._positionBadge(badgeGroup, badgeBg, badgeText, spec.badge || "", x, y, w);
      }

      return {
        bbox: { x, y, w, h },
        parts: { box, titleEl, subEl, badgeGroup, badgeBg, badgeText, x, y, w, h },
      };
    }

    _positionBadge(group, bg, textEl, text, x, y, w) {
      if (!text) {
        group.setAttribute("visibility", "hidden");
        return;
      }
      group.setAttribute("visibility", "visible");
      const bw = Math.max(40, Math.ceil(estimateWidth(text, TYPE.badge) + 20));
      const bx = x + w - bw - 10;
      const by = y - TYPE.badgeH / 2;
      bg.setAttribute("x", bx);
      bg.setAttribute("y", by);
      bg.setAttribute("width", bw);
      textEl.setAttribute("x", bx + bw / 2);
      textEl.setAttribute("y", by + baselineIn(TYPE.badgeH, TYPE.badge));
      textEl.textContent = text;
    }

    _labelPill(g, cx, cy, text, font, cls) {
      const lw = Math.ceil(estimateWidth(text, font) + TYPE.labelPadX * 2);
      const lh = TYPE.labelH;
      el("rect", { class: `${cls}-bg`, x: cx - lw / 2, y: cy - lh / 2, width: lw, height: lh, rx: lh / 2 }, g);
      const t = el(
        "text",
        { class: cls, x: cx, y: cy - lh / 2 + baselineIn(lh, font), "text-anchor": "middle", "font-size": font },
        g
      );
      t.textContent = text;
      return t;
    }

    _buildWall(spec, g) {
      const { x, y, len = 64, orient = "v", label } = spec;
      const v = orient === "v";
      const x1 = v ? x : x - len / 2;
      const y1 = v ? y - len / 2 : y;
      const x2 = v ? x : x + len / 2;
      const y2 = v ? y + len / 2 : y;
      el("line", { class: "sk-wall-line", x1, y1, x2, y2 }, g);

      const parts = {};
      if (label) {
        // Pill sits ABOVE the wall (v) / to the right (h) so it never collides
        // with the edge the wall is blocking.
        const lw = Math.ceil(estimateWidth(label, TYPE.wallLabel) + TYPE.labelPadX * 2);
        const cx = v ? x : x2 + 10 + lw / 2;
        const cy = v ? y1 - 8 - TYPE.labelH / 2 : y;
        parts.label = this._labelPill(g, cx, cy, label, TYPE.wallLabel, "sk-wall-label");
      }
      return { bbox: { x: x1, y: y1, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }, parts };
    }

    _buildMeter(spec, g) {
      const { x, y, w = 240, label = "", value = 0, valueText } = spec;
      const barY = y + 12;
      const barH = TYPE.meterBarH;

      const labelEl = el("text", { class: "sk-meter-label", x, y, "font-size": TYPE.meterLabel }, g);
      labelEl.textContent = label;
      const valEl = el(
        "text",
        { class: "sk-meter-value", x: x + w, y, "text-anchor": "end", "font-size": TYPE.meterValue },
        g
      );
      valEl.textContent = valueText !== undefined ? valueText : `${Math.round(value)}%`;

      el("rect", { class: "sk-meter-track", x, y: barY, width: w, height: barH, rx: barH / 2 }, g);
      const fillW = (Math.max(0, Math.min(100, value)) / 100) * w;
      const fillEl = el(
        "rect",
        { class: "sk-meter-fill", x, y: barY, width: fillW > 0 ? Math.max(barH, fillW) : 0, height: barH, rx: barH / 2 },
        g
      );
      return {
        bbox: { x, y: y - 16, w, h: barH + 30 },
        parts: { labelEl, valEl, fillEl, trackW: w },
      };
    }

    _buildNote(spec, g) {
      const { x, y, text = "", align = "middle", maxWidth = 0 } = spec;
      const sizePx = TYPE.note[spec.size] || TYPE.note.md;
      const lh = sizePx * 1.45;
      const lines = wrapText(text, sizePx, maxWidth);
      const textEl = el("text", { class: "sk-note-text", x, y, "text-anchor": align, "font-size": sizePx }, g);
      fillLines(textEl, lines, x, lh);
      const estW = Math.max(...lines.map((l) => estimateWidth(l, sizePx)), 0);
      const bx = align === "middle" ? x - estW / 2 : align === "end" ? x - estW : x;
      return {
        bbox: { x: bx, y: y - sizePx, w: estW, h: lines.length * lh },
        parts: { textEl, x, sizePx, maxWidth },
      };
    }

    _buildDivider(spec, g) {
      const { x1, y1, x2, y2, label } = spec;
      el("line", { class: "sk-divider-line", x1, y1, x2, y2 }, g);
      if (label) this._labelPill(g, (x1 + x2) / 2, (y1 + y2) / 2, label, TYPE.edgeLabel, "sk-divider-label");
      return {
        bbox: { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) },
        parts: {},
      };
    }

    _resolveAnchor(endpoint, otherEndpoint, explicitSide) {
      if (Array.isArray(endpoint)) return { x: endpoint[0], y: endpoint[1] };
      const item = this.items.get(endpoint);
      if (!item) return { x: 0, y: 0 };
      const b = item.bbox;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;

      let side = explicitSide;
      if (!side) {
        let ox = cx, oy = cy;
        if (Array.isArray(otherEndpoint)) {
          [ox, oy] = otherEndpoint;
        } else {
          const other = this.items.get(otherEndpoint);
          if (other) {
            ox = other.bbox.x + other.bbox.w / 2;
            oy = other.bbox.y + other.bbox.h / 2;
          }
        }
        const dx = ox - cx, dy = oy - cy;
        side = Math.abs(dx) > Math.abs(dy) * 1.15 ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "bottom" : "top";
      }

      const gap = 4;
      switch (side) {
        case "top": return { x: cx, y: b.y - gap, side };
        case "bottom": return { x: cx, y: b.y + b.h + gap, side };
        case "left": return { x: b.x - gap, y: cy, side };
        case "right": return { x: b.x + b.w + gap, y: cy, side };
        default: return { x: cx, y: cy, side };
      }
    }

    _renderEdge(spec, parent) {
      const style = spec.style || "solid";
      const g = el("g", { class: "sk-el sk-edge", "data-id": spec.id, "data-style": style }, parent);

      const p1 = this._resolveAnchor(spec.from, spec.to, spec.fromSide);
      const p2 = this._resolveAnchor(spec.to, spec.from, spec.toSide);
      const route = spec.route || "straight";

      let d = "";
      let labelX = (p1.x + p2.x) / 2;
      let labelY = (p1.y + p2.y) / 2;

      if (route === "elbow") {
        const horizontalFirst =
          spec.elbowAxis === "x" || p1.side === "left" || p1.side === "right";
        if (horizontalFirst) {
          const mx = (p1.x + p2.x) / 2;
          d = roundedPath([p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2], 10);
          labelX = mx;
        } else {
          const my = (p1.y + p2.y) / 2;
          d = roundedPath([p1, { x: p1.x, y: my }, { x: p2.x, y: my }, p2], 10);
          labelY = my;
        }
      } else if (route === "curve") {
        const bend = spec.bend !== undefined ? spec.bend : 28;
        const dx = p2.x - p1.x, dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy) || 1;
        const qx = (p1.x + p2.x) / 2 + (-dy / len) * bend;
        const qy = (p1.y + p2.y) / 2 + (dx / len) * bend;
        d = `M ${p1.x} ${p1.y} Q ${qx} ${qy} ${p2.x} ${p2.y}`;
        labelX = 0.25 * p1.x + 0.5 * qx + 0.25 * p2.x;
        labelY = 0.25 * p1.y + 0.5 * qy + 0.25 * p2.y;
      } else {
        d = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
      }

      const pathAttrs = { class: "sk-edge-path", d };
      // Solid edges get normalized length so they can "draw in" on reveal
      if (style === "solid") pathAttrs.pathLength = 1;
      if (spec.arrow !== false) pathAttrs["marker-end"] = `url(#sk-${this.uid}-arrow)`;
      const pathEl = el("path", pathAttrs, g);

      // Two staggered signal dots travel the path while `.is-flowing`
      const dur = spec.flowDur || 1.6;
      const flow = el("g", { class: "sk-flow" }, g);
      [0, -dur / 2].forEach((begin) => {
        const dotG = el("g", {}, flow);
        el("circle", { class: "sk-flow-halo", r: 6, filter: `url(#sk-${this.uid}-halo)` }, dotG);
        el("circle", { class: "sk-flow-dot", r: 3.4 }, dotG);
        el("animateMotion", { dur: `${dur}s`, begin: `${begin}s`, repeatCount: "indefinite", path: d }, dotG);
      });

      let labelEl = null;
      if (spec.label) labelEl = this._labelPill(g, labelX, labelY, spec.label, TYPE.edgeLabel, "sk-edge-label");

      this.items.set(spec.id, {
        spec,
        g,
        bbox: {
          x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y),
          w: Math.abs(p2.x - p1.x), h: Math.abs(p2.y - p1.y),
        },
        parts: { pathEl, labelEl },
      });
    }

    /** Apply dynamic state mutations (deterministic: caller replays from base) */
    applyPatch(id, patch) {
      const item = this.items.get(id);
      if (!item || !patch) return;
      const { spec, parts } = item;

      if (spec.type === "meter") {
        if (patch.value !== undefined) {
          const pct = Math.max(0, Math.min(100, patch.value));
          const fw = (pct / 100) * parts.trackW;
          parts.fillEl.setAttribute("width", fw > 0 ? Math.max(TYPE.meterBarH, fw) : 0);
          if (patch.valueText === undefined) parts.valEl.textContent = `${Math.round(pct)}%`;
        }
        if (patch.valueText !== undefined) parts.valEl.textContent = patch.valueText;
        if (patch.label !== undefined) parts.labelEl.textContent = patch.label;
      } else if (spec.type === "node") {
        const cx = parts.x + parts.w / 2;
        const innerW = parts.w - TYPE.padX * 2;
        if (patch.label !== undefined && parts.titleEl) {
          fillLines(parts.titleEl, wrapText(patch.label, TYPE.title, innerW), cx, TYPE.titleLH);
        }
        if (patch.sub !== undefined && parts.subEl) {
          fillLines(parts.subEl, wrapText(patch.sub, TYPE.sub, innerW), cx, TYPE.subLH);
        }
        if (patch.badge !== undefined && parts.badgeGroup) {
          this._positionBadge(parts.badgeGroup, parts.badgeBg, parts.badgeText, patch.badge, parts.x, parts.y, parts.w);
        }
      } else if (spec.type === "note" && patch.text !== undefined && parts.textEl) {
        fillLines(parts.textEl, wrapText(patch.text, parts.sizePx, parts.maxWidth), parts.x, parts.sizePx * 1.45);
      }
    }

    /** Reset all mutable properties back to original spec values */
    resetPatches() {
      for (const [id, item] of this.items.entries()) {
        const s = item.spec;
        if (s.type === "meter") this.applyPatch(id, { value: s.value || 0, valueText: s.valueText, label: s.label || "" });
        else if (s.type === "node") this.applyPatch(id, { label: s.label || "", sub: s.sub || "", badge: s.badge || "" });
        else if (s.type === "note") this.applyPatch(id, { text: s.text || "" });
      }
    }

    /** Apply computed CSS state flags + choreograph entrances + move spotlight */
    applyStates(stateMap) {
      if (this._needsFlush) {
        this.svg.getBoundingClientRect(); // flush so first reveal transitions run
        this._needsFlush = false;
      }

      const appearing = [];
      const focusBoxes = [];
      const accentBoxes = [];
      let hasFocus = false;
      let hasAccent = false;

      for (const item of this.items.values()) {
        const st = stateMap.get(item.spec.id) || { visible: true };
        const cl = item.g.classList;
        const wasVisible = cl.contains("is-visible");

        cl.toggle("is-visible", !!st.visible);
        cl.toggle("is-hidden", !st.visible);
        cl.toggle("is-focus", !!st.focus);
        cl.toggle("is-dim", !!st.dim);
        cl.toggle("is-accent", !!st.accent);
        cl.toggle("is-strike", !!st.strike);
        cl.toggle("is-flowing", !!st.flow);

        if (st.visible && !wasVisible) appearing.push(item);
        else item.g.style.transitionDelay = "";

        if (st.visible && !BG_TYPES.has(item.spec.type)) {
          if (st.focus) focusBoxes.push(item.bbox);
          if (st.accent) accentBoxes.push(item.bbox);
        }
        if (st.visible && st.focus) hasFocus = true;
        if (st.visible && st.accent) hasAccent = true;

        if (item.spec.type === "edge" && item.spec.arrow !== false && item.parts.pathEl) {
          item.parts.pathEl.setAttribute(
            "marker-end",
            st.accent || st.flow ? `url(#sk-${this.uid}-arrow-accent)` : `url(#sk-${this.uid}-arrow)`
          );
        }
      }

      // Auto-dim quiet bands that neither are active nor enclose any active element
      const activeBoxes = focusBoxes.length ? focusBoxes : accentBoxes;
      for (const item of this.items.values()) {
        if (item.spec.type !== "band") continue;
        const st = stateMap.get(item.spec.id) || { visible: true };
        let bandDim = false;
        if (hasFocus && st.visible && !st.focus && !st.accent && activeBoxes.length) {
          const b = item.bbox;
          const enclosesActive = activeBoxes.some((ab) => {
            const acx = ab.x + ab.w / 2;
            const acy = ab.y + ab.h / 2;
            return acx >= b.x && acx <= b.x + b.w && acy >= b.y && acy <= b.y + b.h;
          });
          bandDim = !enclosesActive;
        }
        item.g.classList.toggle("is-band-dim", bandDim);
      }

      // Choreography: gentle stagger for 2–6 newly revealed beat elements;
      // instant (0ms delay) on big chapter jumps/scrubs so it never feels sluggish.
      if (appearing.length <= 6) {
        const rank = (t) => (BG_TYPES.has(t) ? 0 : t === "edge" ? 2 : 1);
        appearing
          .map((it, i) => ({ it, i }))
          .sort((a, b) => rank(a.it.spec.type) - rank(b.it.spec.type) || a.i - b.i)
          .forEach(({ it }, order) => {
            it.g.style.transitionDelay = `${Math.min(order * 45, 180)}ms`;
          });
      } else {
        appearing.forEach((it) => {
          it.g.style.transitionDelay = "";
        });
      }

      this.svg.classList.toggle("has-focus", hasFocus);
      this.svg.classList.toggle("has-accent", hasAccent);
      this._moveSpotlight(focusBoxes.length ? focusBoxes : accentBoxes);
    }

    _moveSpotlight(boxes) {
      if (!this.spotlight) return;
      if (!boxes.length) {
        this.spotlight.classList.remove("is-on");
        return;
      }
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const b of boxes) {
        x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y);
        x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h);
      }
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const rx = (x2 - x1) / 2 + 140;
      const ry = (y2 - y1) / 2 + 110;
      const transform = `translate(${cx}px, ${cy}px) scale(${rx}, ${ry})`;
      if (!this._spotPlaced) {
        // First placement after a chapter render: jump, don't glide from origin
        this.spotlight.style.transition = "none";
        this.spotlight.style.transform = transform;
        this.spotlight.getBoundingClientRect();
        this.spotlight.style.transition = "";
        this._spotPlaced = true;
      } else {
        this.spotlight.style.transform = transform;
      }
      this.spotlight.classList.add("is-on");
    }
  }

  global.StageKit = { StageRenderer, TYPE };
})(window);
