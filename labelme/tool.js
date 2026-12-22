/* AI draft shape correction-cost test set (demo). Seven synthetic 240 x 160 canvases drawn as SVG shapes (no real
   images), each with hand-made true polygons and hard cases planted on purpose: two touching chips, a thin cable, an
   object above its reflection, an object with a shadow, a round bearing, a very small screw and a plain single leaf.
   Each release is a set of draft behaviours that turns the true shapes into AI draft polygons. The tool scores every
   draft by overlap (IoU on a pixel grid) and by the edits an annotator needs to reach the true shape (vertex checks,
   moves, added vertices, merges, deleted shapes, shapes drawn from nothing), priced in seconds against drawing from
   scratch, and reports where a draft saves work, where it costs work and which cases got worse.
   All shapes and the cost model are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const W = 240, H = 160, TOL = 3;
  const COST = { review: 0.1, move: 2, add: 2.5, merge: 3, del: 1, drawVertex: 1.5, drawShape: 2 };
  const PASS_IOU = 0.9;
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const ngon = (cx, cy, r, n, wob) => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n, rr = r * (1 + (wob ? wob * Math.sin(3 * a) : 0)); return [+(cx + rr * Math.cos(a)).toFixed(2), +(cy + rr * Math.sin(a)).toFixed(2)]; });
  // cable: thin slanted band from (20,78)-(20,82) to (220,70)-(220,74)
  const cableAt = (t, top) => [20 + 200 * t, (top ? 78 : 82) - 8 * t];
  const cablePiece = (t0, t1) => [cableAt(t0, true), cableAt(t1, true), cableAt(t1, false), cableAt(t0, false)];
  const BOTTLE = [[110, 20], [130, 20], [130, 34], [140, 44], [140, 88], [100, 88], [100, 44], [110, 34]];
  const mirror = (p, y) => p.map(([x, yy]) => [x, 2 * y - yy]);

  // scene: decorative shapes for the synthetic canvas [fill, polygon]; gold: true shapes; drafts(opt) by behaviour
  const CASES = [
    { id: "S1", label: "leaf", tag: "plain single object", jit: 0.8, key: null,
      scene: [["#6b9a52", ngon(120, 80, 45, 12, 0.18)]], gold: [ngon(120, 80, 45, 12, 0.18)] },
    { id: "S2", label: "chip", tag: "touching objects", jit: 0.8, key: "touch",
      scene: [["#59606b", rect(60, 50, 118, 110)], ["#4c535d", rect(118, 50, 176, 110)]], gold: [rect(60, 50, 118, 110), rect(118, 50, 176, 110)],
      bad: () => [rect(60, 50, 176, 110)] },
    { id: "S3", label: "cable", tag: "thin structure", jit: 0.25, key: "thin",
      scene: [["#2f3440", cablePiece(0, 1)]], gold: [cablePiece(0, 1)],
      bad: () => [0, 1, 2, 3, 4].map((i) => cablePiece(i * 0.2 + (i ? 0.015 : 0), (i + 1) * 0.2 - (i < 4 ? 0.015 : 0))) },
    { id: "S4", label: "bottle", tag: "reflection, word prompt", jit: 0.8, key: "reflect",
      scene: [["#9fc3d9", rect(0, 92, 240, 160)], ["#3d7a5c", BOTTLE], ["#8fb5a3", mirror(BOTTLE, 92)]], gold: [BOTTLE],
      bad: (g) => [g[0], mirror(BOTTLE, 92)] },
    { id: "S5", label: "box", tag: "shadow", jit: 0.8, key: "shadow",
      scene: [["#565656", [[130, 60], [165, 110], [130, 110]]], ["#c48a4a", rect(70, 40, 130, 110)]], gold: [rect(70, 40, 130, 110)],
      bad: () => [[[70, 40], [130, 40], [130, 60], [165, 110], [70, 110]]] },
    { id: "S6", label: "bearing", tag: "round outline", jit: 0.8, key: "density",
      scene: [["#8c8f96", ngon(120, 80, 40, 20, 0)]], gold: [ngon(120, 80, 40, 20, 0)],
      bad: (g) => [resample(g[0], 400)] },
    { id: "S7", label: "screw", tag: "very small item", jit: 0.3, key: "small",
      scene: [["#e2ddd0", rect(20, 20, 220, 140)], ["#7b7f88", rect(196, 30, 204, 38)]], gold: [rect(196, 30, 204, 38)],
      bad: () => [] }
  ];
  function resample(p, n) {
    const seg = p.map((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
    const per = seg.reduce((s, x) => s + x, 0), out = [];
    for (let k = 0; k < n; k++) {
      let d = (per * k) / n, i = 0;
      while (d > seg[i]) { d -= seg[i]; i++; }
      const a = p[i], b = p[(i + 1) % p.length], t = d / seg[i];
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return out;
  }

  const OPTIONS = {
    touch: [["split", "split touching objects"], ["join", "join touching objects into one"]],
    thin: [["whole", "keep thin structures whole"], ["broken", "break thin structures at weak edges"]],
    reflect: [["skip", "skip reflections of the prompted word"], ["include", "also draft reflections"]],
    shadow: [["tight", "stop at the object edge"], ["leak", "let the mask leak into shadow"]],
    density: [["simplify", "simplify outlines to few points"], ["dense", "keep every contour point"]],
    small: [["found", "draft very small items"], ["missed", "drop very small items"]]
  };
  const LABEL = { touch: "Touching objects", thin: "Thin structures", reflect: "Reflections", shadow: "Shadows", density: "Outline points", small: "Small items" };
  const BAD = { touch: "join", thin: "broken", reflect: "include", shadow: "leak", density: "dense", small: "missed" };
  const RELEASES = {
    "Release A": { touch: "join", thin: "whole", reflect: "skip", shadow: "leak", density: "dense", small: "found" },
    "Release B": { touch: "split", thin: "broken", reflect: "skip", shadow: "tight", density: "simplify", small: "found" }
  };
  const custom = { touch: "split", thin: "whole", reflect: "skip", shadow: "tight", density: "simplify", small: "found" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function drafts(c, o, ci) {
    const base = c.key && o[c.key] === BAD[c.key] ? c.bad(c.gold) : c.gold;
    const r = rng(9100 + ci * 31);
    return base.map((p) => p.map(([x, y]) => [+(x + (r() * 2 - 1) * c.jit).toFixed(2), +(y + (r() * 2 - 1) * c.jit).toFixed(2)]));
  }
  function inside(p, x, y) {
    let inn = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inn = !inn;
    }
    return inn;
  }
  const mask = (p) => { const m = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside(p, x + 0.5, y + 0.5)) m[y * W + x] = 1; return m; };
  function segDist(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L)) : 0;
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
  }
  const edgeDist = (p, [x, y]) => Math.min(...p.map((a, i) => segDist(x, y, a, p[(i + 1) % p.length])));
  const drawCost = (p) => COST.drawVertex * p.length + COST.drawShape;

  function score(c, D) {
    const G = c.gold.map(mask), M = D.map(mask);
    let inter = 0, uni = 0;
    for (let k = 0; k < W * H; k++) { const g = G.some((m) => m[k]), d = M.some((m) => m[k]); if (g && d) inter++; if (g || d) uni++; }
    const iou = uni ? inter / uni : 1;
    const owner = M.map((m) => { let best = -1, bo = 0; G.forEach((g, gi) => { let o = 0; for (let k = 0; k < W * H; k++) if (m[k] && g[k]) o++; if (o > bo) { bo = o; best = gi; } }); return best; });
    const e = { review: 0, move: 0, add: 0, merge: 0, del: 0, redraw: 0 };
    let redrawSec = 0;
    D.forEach((d) => (e.review += d.length));
    owner.forEach((g) => { if (g < 0) e.del++; });
    c.gold.forEach((gp, gi) => {
      const mine = D.filter((_, di) => owner[di] === gi);
      if (!mine.length) { e.redraw++; redrawSec += drawCost(gp); return; }
      e.merge += mine.length - 1;
      mine.forEach((d) => d.forEach((v) => { if (edgeDist(gp, v) > TOL) e.move++; }));
      const verts = mine.flat();
      gp.forEach(([x, y]) => { if (!verts.some(([a, b]) => Math.hypot(a - x, b - y) <= TOL)) e.add++; });
    });
    const fix = e.review * COST.review + e.move * COST.move + e.add * COST.add + e.merge * COST.merge + e.del * COST.del + redrawSec;
    const draw = c.gold.reduce((s, p) => s + drawCost(p), 0);
    const issues = [];
    if (fix >= draw) issues.push({ cat: "cost", why: `fixing takes ${fix.toFixed(1)} s, drawing ${draw.toFixed(1)} s` });
    if (iou < PASS_IOU) issues.push({ cat: "iou", why: `overlap ${iou.toFixed(3)} is under ${PASS_IOU.toFixed(2)}` });
    return { iou, e, fix: +fix.toFixed(2), draw, issues };
  }
  const runAll = (o) => CASES.map((c, ci) => { const D = drafts(c, o, ci); const s = score(c, D); return { c, D, s, issues: s.issues }; });
  const API = { CASES, RELEASES, custom, optsFor, drafts, score, runAll, mask, inside, COST, TOL, W, H };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "S1";
  const pts = (p) => p.map(([x, y]) => x.toFixed(1) + "," + y.toFixed(1)).join(" ");
  function svg(r) {
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:480px;height:auto;display:block;background:#efece4;border-radius:6px" role="img" aria-label="Synthetic canvas with true and drafted shapes">
      ${r.c.scene.map(([f, p]) => `<polygon points="${pts(p)}" fill="${f}"/>`).join("")}
      ${r.c.gold.map((p) => `<polygon points="${pts(p)}" fill="none" stroke="#1d8a4a" stroke-width="1.2" stroke-dasharray="3 2"/>`).join("")}
      ${r.D.map((p) => `<polygon points="${pts(p)}" fill="rgba(214,60,60,.25)" stroke="#c0392b" stroke-width="0.8"/>${p.length <= 40 ? p.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1" fill="#c0392b"/>`).join("") : ""}`).join("")}
    </svg>`;
  }
  function render() {
    $("lmz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("lmz-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const ok = R.filter((r) => !r.issues.length).length, n = (k) => R.filter((r) => r.issues.some((i) => i.cat === k)).length;
    const fix = R.reduce((s, r) => s + r.s.fix, 0), draw = R.reduce((s, r) => s + r.s.draw, 0);
    const meanIou = R.reduce((s, r) => s + r.s.iou, 0) / R.length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("lmz-stats").innerHTML = st("Drafts that save work", ok, ok === R.length ? "good" : "warn", "of " + R.length + " cases, overlap at least " + PASS_IOU.toFixed(2)) + st("Drafts that cost more than drawing", n("cost"), n("cost") ? "bad" : "good", "cases") + st("Low overlap", n("iou"), n("iou") ? "bad" : "good", "mean IoU " + meanIou.toFixed(3)) + st("Annotator seconds", fix.toFixed(1), fix < draw ? "good" : "bad", "fixing drafts, vs " + draw.toFixed(1) + " drawing from nothing");
    const worse = R.filter((r, i) => r.issues.length && !A[i].issues.length).map((r) => r.c.id), better = R.filter((r, i) => !r.issues.length && A[i].issues.length).map((r) => r.c.id);
    $("lmz-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: better on ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("lmz-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.label)}</b><div class="meta">${esc(r.c.tag)}; IoU ${r.s.iou.toFixed(3)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.s.fix < r.s.draw ? "saves " + (r.s.draw - r.s.fix).toFixed(1) + " s" : "costs " + (r.s.fix - r.s.draw).toFixed(1) + " s"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel), e = r.s.e;
    const rows = [["Draft vertices to check", e.review, COST.review], ["Vertices to move (over " + TOL + " px off)", e.move, COST.move], ["Vertices to add", e.add, COST.add], ["Pieces to merge", e.merge, COST.merge], ["Extra shapes to delete", e.del, COST.del]];
    $("lmz-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.label)}: ${esc(r.c.tag)}</div>${svg(r)}
      <p class="small">Dashed green: true shape. Red: this release's draft (${r.D.length} shape${r.D.length === 1 ? "" : "s"}, ${e.review} points).</p>
      <div style="min-width:0;overflow-x:auto"><table style="min-width:420px"><thead><tr><th>Edit</th><th>Count</th><th>Seconds each</th><th>Seconds</th></tr></thead><tbody>
      ${rows.map(([l, k, s]) => `<tr><td>${l}</td><td>${k}</td><td>${s}</td><td>${(k * s).toFixed(1)}</td></tr>`).join("")}
      <tr><td>Shapes missed, drawn from nothing</td><td>${e.redraw}</td><td>by points</td><td>${(r.s.fix - rows.reduce((s, x) => s + x[1] * x[2], 0)).toFixed(1)}</td></tr>
      <tr><td><b>Fixing the draft</b></td><td></td><td></td><td><b>${r.s.fix.toFixed(1)}</b></td></tr><tr><td>Drawing from nothing</td><td></td><td></td><td>${r.s.draw.toFixed(1)}</td></tr></tbody></table></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.why)}</span>`).join(" ")}</p>` : `<p class="note">The draft saves ${(r.s.draw - r.s.fix).toFixed(1)} s with overlap ${r.s.iou.toFixed(3)}.</p>`}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("lmz-custom").innerHTML = `<div class="label">Build your own draft behaviour</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="lmz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("lmz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("lmz-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("lmz-c-" + k).onchange = () => { custom[k] = $("lmz-c-" + k).value; render(); }));
    render();
  });
})();
