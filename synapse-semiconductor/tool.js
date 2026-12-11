/* Relevance filter test set (demo). Four short synthetic clips (64x48 px, 90 frames) with the pixels of faces, hands
   and grasped objects labelled in every frame, plus distractors (a flickering TV, low light). Filters choose which
   8x8 tiles to send on; the scorer measures how much labelled content each keeps against how much data it saves,
   next to a standard camera sending every frame to a GPU. Clips, objects and filters are synthetic.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const W = 64, H = 48, T = 8, TX = W / T, TY = H / T, NT = TX * TY, F = 90;
  const TASKS = ["face", "hand", "grasped object"];
  const lerp = (a, b, u) => a + (b - a) * Math.max(0, Math.min(1, u));
  const path = (pts, f) => { for (let i = 1; i < pts.length; i++) if (f <= pts[i][0]) { const u = (f - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return [lerp(pts[i - 1][1], pts[i][1], u), lerp(pts[i - 1][2], pts[i][2], u)]; } const l = pts[pts.length - 1]; return [l[1], l[2]]; };

  // Each clip: objects with a position per frame. label = task name or null for distractors.
  const pick = (f) => path([[0, 6, 44], [30, 44, 34], [65, 18, 30], [90, -12, 44]], f);
  const CLIPS = [
    { id: "C1", name: "Video call at a desk", light: 1, noise: 2, objs: [
      { label: "face", shape: "face", rx: 7, ry: 9, pos: (f) => [22 + 0.3 * Math.sin(f / 9), 22] },
      { label: "hand", shape: "ellipse", rx: 4, ry: 3, v: 150, pos: (f) => path([[0, 44, 52], [25, 44, 52], [40, 36, 28], [60, 40, 36], [75, 44, 52], [90, 44, 52]], f) }] },
    { id: "C2", name: "Pick and place", light: 1, noise: 2, objs: [
      { label: "face", shape: "face", rx: 5, ry: 6, pos: () => [10, 12] },
      { label: "grasped object", shape: "rect", rx: 3, ry: 3, v: 215, pos: (f) => (f < 30 ? [44, 36] : f < 65 ? [pick(f)[0], pick(f)[1] + 2] : [18, 32]), on: (f) => f >= 30 && f < 65 },
      { label: "hand", shape: "ellipse", rx: 4, ry: 3, v: 150, pos: pick }] },
    { id: "C3", name: "Kitchen with a TV on", light: 1, noise: 2, objs: [
      { label: null, shape: "tv", pos: () => [52, 10] },
      { label: "face", shape: "face", rx: 6, ry: 8, pos: (f) => [12 + (18 * f) / F, 24] },
      { label: "hand", shape: "ellipse", rx: 3, ry: 3, v: 150, pos: (f) => [22 + (18 * f) / F + 3 * Math.sin(f / 5), 38] }] },
    { id: "C4", name: "Pick and place in low light", light: 0.35, noise: 5, objs: [
      { label: "face", shape: "face", rx: 5, ry: 6, pos: () => [10, 12] },
      { label: "grasped object", shape: "rect", rx: 3, ry: 3, v: 215, pos: (f) => (f < 30 ? [44, 36] : f < 65 ? [pick(f)[0], pick(f)[1] + 2] : [18, 32]), on: (f) => f >= 30 && f < 65 },
      { label: "hand", shape: "ellipse", rx: 4, ry: 3, v: 150, pos: pick }] },
  ];

  // Render a clip: frames (Float32 per pixel) and per-task label masks (Uint8 per pixel).
  function renderClip(clip, seed) {
    const r = rng(seed), bg = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bg[y * W + x] = 70 + 25 * Math.sin(x / 9) * Math.cos(y / 7) + ((Math.floor(x / 12) + Math.floor(y / 10)) % 2 ? 12 : 0);
    const frames = [], labels = [], empty = bg.map((v) => v * clip.light);
    for (let f = 0; f < F; f++) {
      const img = Float32Array.from(bg), lab = Object.fromEntries(TASKS.map((t) => [t, new Uint8Array(W * H)]));
      for (const o of clip.objs) {
        const [cx, cy] = o.pos(f);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = y * W + x; let v = null;
          if (o.shape === "tv") { if (x >= cx - 8 && x < cx + 8 && y >= cy - 6 && y < cy + 6) v = 60 + 140 * Math.abs(Math.sin(f * 1.7 + Math.floor(x / 4) * 0.9 + Math.floor(y / 4) * 1.3)); }
          else if (o.shape === "rect") { if (Math.abs(x - cx) <= o.rx && Math.abs(y - cy) <= o.ry) v = o.v; }
          else { const d = ((x - cx) / o.rx) ** 2 + ((y - cy) / o.ry) ** 2; if (d <= 1) { v = o.shape === "face" ? 170 - (Math.abs(y - (cy - o.ry * 0.25)) < 1 && Math.abs(Math.abs(x - cx) - o.rx * 0.4) < 1.2 ? 90 : 0) - (Math.abs(y - (cy + o.ry * 0.45)) < 0.8 && Math.abs(x - cx) < o.rx * 0.35 ? 60 : 0) : o.v; } }
          if (v != null) { img[i] = v; TASKS.forEach((t) => (lab[t][i] = 0)); if (o.label && (!o.on || o.on(f))) lab[o.label][i] = 1; }
        }
      }
      for (let i = 0; i < W * H; i++) img[i] = Math.max(0, Math.min(255, img[i] * clip.light + clip.noise * gauss(r)));
      frames.push(img); labels.push(lab);
    }
    return { frames, labels, empty };
  }
  const DATA = CLIPS.map((c, i) => renderClip(c, 900 + i));

  // ---------- filters: each returns, per frame, a Uint8Array of NT tiles (1 = sent) ----------
  const tileOf = (x, y) => Math.floor(y / T) * TX + Math.floor(x / T);
  function tileDiff(a, b) { const d = new Float32Array(NT); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[tileOf(x, y)] += Math.abs(a[y * W + x] - b[y * W + x]) / (T * T); return d; }
  const dilate = (m) => { const o = Uint8Array.from(m); for (let ty = 0; ty < TY; ty++) for (let tx = 0; tx < TX; tx++) if (m[ty * TX + tx]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = tx + dx, b = ty + dy; if (a >= 0 && b >= 0 && a < TX && b < TY) o[b * TX + a] = 1; } return o; };
  const FILTERS = {
    "Standard camera + GPU": () => () => Array.from({ length: F }, () => new Uint8Array(NT).fill(1)),
    "Camera at 10 fps": () => () => Array.from({ length: F }, (_, f) => new Uint8Array(NT).fill(f % 3 === 0 ? 1 : 0)),
    "Change filter": (th) => (d) => d.frames.map((fr, f) => { if (!f) return new Uint8Array(NT).fill(1); const df = tileDiff(fr, d.frames[f - 1]); return Uint8Array.from(df, (v) => (v > th ? 1 : 0)); }),
    "Change + hold 8 frames": (th) => (d) => { let last = new Int32Array(NT).fill(-99); return d.frames.map((fr, f) => { if (!f) { last.fill(0); return new Uint8Array(NT).fill(1); } const df = tileDiff(fr, d.frames[f - 1]); const ch = dilate(Uint8Array.from(df, (v) => (v > th ? 1 : 0))); ch.forEach((v, i) => v && (last[i] = f)); return Uint8Array.from(last, (l) => (f - l <= 8 ? 1 : 0)); }); },
    "Empty-scene reference": (th) => (d) => d.frames.map((fr) => dilate(Uint8Array.from(tileDiff(fr, d.empty), (v) => (v > th ? 1 : 0)))),
  };
  // A kept tile costs 64 bytes of pixels plus 1 byte of tile address; a full frame costs 48 x 64 bytes.
  const FULL = NT * T * T, cost = (m) => { const k = m.reduce((a, b) => a + b, 0); return k === NT ? FULL : k * (T * T + 1); };

  function evaluate(name, th) {
    const per = CLIPS.map((c, ci) => {
      const d = DATA[ci], masks = FILTERS[name](th)(d); let bytes = 0, wasted = 0; const t = Object.fromEntries(TASKS.map((k) => [k, { px: 0, kept: 0, objFrames: 0, objOk: 0 }]));
      masks.forEach((m, f) => {
        bytes += cost(m); const rel = new Uint8Array(NT);
        for (const k of TASKS) { const L = d.labels[f][k]; let px = 0, kept = 0; for (let i = 0; i < W * H; i++) if (L[i]) { px++; const ti = tileOf(i % W, Math.floor(i / W)); rel[ti] = 1; if (m[ti]) kept++; } if (px) { t[k].px += px; t[k].kept += kept; t[k].objFrames++; if (kept >= 0.8 * px) t[k].objOk++; } }
        m.forEach((v, i) => v && !rel[i] && wasted++);
      });
      const keptTiles = masks.reduce((s, m) => s + m.reduce((a, b) => a + b, 0), 0);
      return { clip: c, masks, saved: 1 - bytes / (FULL * F), wastedShare: keptTiles ? wasted / keptTiles : 0, t };
    });
    const tot = Object.fromEntries(TASKS.map((k) => { const a = per.reduce((s, p) => ({ px: s.px + p.t[k].px, kept: s.kept + p.t[k].kept, of: s.of + p.t[k].objFrames, ok: s.ok + p.t[k].objOk }), { px: 0, kept: 0, of: 0, ok: 0 }); return [k, { recall: a.kept / a.px, objRecall: a.ok / a.of }]; }));
    return { per, tot, saved: per.reduce((s, p) => s + p.saved, 0) / per.length };
  }

  const COL = { "Standard camera + GPU": "#17181c", "Camera at 10 fps": "#8b93a7", "Change filter": "#c08a2c", "Change + hold 8 frames": "#2f5bea", "Empty-scene reference": "#1f7a4d" };
  function scatter(res, task) {
    const Wd = 520, Hd = 300, L = 48, B = 36, x = (v) => L + v * (Wd - L - 14), y = (v) => 10 + (1 - v) * (Hd - B - 10);
    let s = `<svg viewBox="0 0 ${Wd} ${Hd}" width="100%" role="img" aria-label="Relevant content kept against data saved">`;
    for (let i = 0; i <= 4; i++) { const v = i / 4; s += `<line x1="${L}" x2="${Wd - 14}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${i * 25}%</text><text x="${x(v)}" y="${Hd - 18}" font-size="11" text-anchor="middle" fill="#5d6170">${i * 25}%</text>`; }
    s += `<text x="${(L + Wd) / 2}" y="${Hd - 2}" font-size="11" text-anchor="middle" fill="#5d6170">data saved against the standard camera</text><text x="12" y="${Hd / 2}" font-size="11" fill="#5d6170" transform="rotate(-90 12 ${Hd / 2})" text-anchor="middle">${esc(task)} frames kept (80%+ of pixels)</text>`;
    Object.entries(res).forEach(([n, r]) => { const v = r.tot[task].objRecall; s += `<circle cx="${x(r.saved)}" cy="${y(v)}" r="7" fill="${COL[n]}"/><text x="${x(r.saved) + (r.saved > 0.7 ? -10 : 10)}" y="${y(v) - 9}" font-size="11.5" fill="${COL[n]}" text-anchor="${r.saved > 0.7 ? "end" : "start"}">${esc(n)}</text>`; });
    return s + "</svg>";
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); let res = null;
    $("sy-clip").innerHTML = CLIPS.map((c, i) => `<option value="${i}">${c.id} ${esc(c.name)}</option>`).join("");
    $("sy-filter").innerHTML = Object.keys(FILTERS).map((n) => `<option>${esc(n)}</option>`).join(""); $("sy-filter").value = "Change + hold 8 frames";
    $("sy-task").innerHTML = TASKS.map((t) => `<option>${t}</option>`).join("");
    function run() {
      const th = +$("sy-th").value; $("sy-thv").textContent = th; res = Object.fromEntries(Object.keys(FILTERS).map((n) => [n, evaluate(n, th)])); const task = $("sy-task").value;
      $("sy-chart").innerHTML = scatter(res, task);
      $("sy-table").innerHTML = `<table><tr><th>Filter</th><th>Data saved</th>${TASKS.map((t) => `<th>${t}: pixels kept</th>`).join("")}<th>Sent tiles with nothing relevant</th></tr>${Object.entries(res).map(([n, r]) => `<tr><td><span style="color:${COL[n]}">●</span> ${esc(n)}</td><td class="mono">${(100 * r.saved).toFixed(0)}%</td>${TASKS.map((t) => `<td class="mono">${(100 * r.tot[t].recall).toFixed(0)}% <span class="note">(${(100 * r.tot[t].objRecall).toFixed(0)}% of frames)</span></td>`).join("")}<td class="mono">${(100 * r.per.reduce((s, p) => s + p.wastedShare, 0) / r.per.length).toFixed(0)}%</td></tr>`).join("")}</table>`;
      const f = res[$("sy-filter").value]; $("sy-clips").innerHTML = `<table><tr><th>Clip</th><th>Data saved</th>${TASKS.map((t) => `<th>${t}</th>`).join("")}</tr>${f.per.map((p) => `<tr><td>${p.clip.id} ${esc(p.clip.name)}</td><td class="mono">${(100 * p.saved).toFixed(0)}%</td>${TASKS.map((t) => `<td class="mono">${p.t[t].px ? (100 * p.t[t].kept / p.t[t].px).toFixed(0) + "%" : "-"}</td>`).join("")}</tr>`).join("")}</table>`;
      draw();
    }
    function draw() {
      const ci = +$("sy-clip").value, f = +$("sy-frame").value, d = DATA[ci], m = res[$("sy-filter").value].per[ci].masks[f], cv = $("sy-cv"), ctx = cv.getContext("2d"), img = ctx.createImageData(W, H);
      for (let i = 0; i < W * H; i++) { const ti = tileOf(i % W, Math.floor(i / W)), v = d.frames[f][i], kept = m[ti]; let rr = v, gg = v, bb = v; if (!kept) { rr = gg = bb = v * 0.25; } TASKS.forEach((t, k) => { if (d.labels[f][t][i]) { const c = [[255, 120, 120], [120, 200, 255], [255, 210, 80]][k]; rr = kept ? (rr + c[0]) / 2 : c[0] * 0.35; gg = kept ? (gg + c[1]) / 2 : c[1] * 0.35; bb = kept ? (bb + c[2]) / 2 : c[2] * 0.35; } }); img.data.set([rr, gg, bb, 255], i * 4); }
      ctx.putImageData(img, 0, 0); $("sy-fv").textContent = `frame ${f + 1}/${F} · ${m.reduce((a, b) => a + b, 0)}/${NT} tiles sent`;
    }
    ["sy-th", "sy-task", "sy-filter"].forEach((id) => ($(id).oninput = run)); ["sy-clip", "sy-frame"].forEach((id) => ($(id).oninput = draw));
    run();
  });
})();
