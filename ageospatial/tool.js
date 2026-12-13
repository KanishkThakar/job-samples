/* Regional change detection test set (demo). 32 synthetic before/after tile pairs (32x32 pixels, one band) from four
   invented regions and two image sources, with labelled change objects (new buildings, cleared fields, new roads)
   and nuisances that are not change (seasonal brightness, clouds, blur, a 1-pixel misregistration). Two simple
   change detectors stand in for model releases; the script reports pixel accuracy, missed change objects and false
   alarms per region and per source. Everything here is generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const N = 32, clamp = (v) => Math.max(0, Math.min(1, v));
  const REGIONS = [
    { id: "home", name: "Home region (temperate, like the training data)", bg: 0.35, tex: 0.05, field: [0.25, 0.55], road: 0.62, bld: 0.82, gain: 1, off: 0, clouds: 0, small: false },
    { id: "arid", name: "Arid region (bright soil, dry-season sun)", bg: 0.62, tex: 0.03, field: [0.55, 0.7], road: 0.86, bld: 0.92, gain: 1.08, off: 0.09, clouds: 0, small: false },
    { id: "tropic", name: "Tropical region (dense vegetation, clouds)", bg: 0.22, tex: 0.04, field: [0.15, 0.3], road: 0.55, bld: 0.75, gain: 1, off: -0.05, clouds: 2, small: false },
    { id: "urban", name: "Dense urban region (small roofs)", bg: 0.45, tex: 0.06, field: [0.4, 0.5], road: 0.66, bld: 0.85, gain: 1, off: 0.02, clouds: 0, small: true },
  ];
  const SOURCES = [{ id: "aerial", name: "Aerial, sharp, co-registered", blur: false, shift: 0 }, { id: "sat", name: "Satellite, blurred, 1 px misregistration", blur: true, shift: 1 }];
  const PER = 4;
  const grid = (v) => Array.from({ length: N }, () => Array(N).fill(v));
  const blur = (A) => A.map((row, y) => row.map((_, x) => { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < N && xx >= 0 && xx < N) { s += A[yy][xx]; n++; } } return s / n; }));
  const shiftX = (A, k) => A.map((row) => row.map((_, x) => row[Math.min(N - 1, Math.max(0, x - k))]));

  function makeTile(reg, src, idx) {
    const r = rng(7000 + idx * 97), before = grid(0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) before[y][x] = reg.bg + reg.tex * gauss(r);
    const rect = (A, x0, y0, w, h, f) => { for (let y = y0; y < Math.min(N, y0 + h); y++) for (let x = x0; x < Math.min(N, x0 + w); x++) A[y][x] = f(A[y][x], x, y); };
    for (let k = 0; k < 3; k++) { const v = reg.field[0] + r() * (reg.field[1] - reg.field[0]); rect(before, Math.floor(r() * 24), Math.floor(r() * 24), 6 + Math.floor(r() * 6), 5 + Math.floor(r() * 5), () => v + 0.02 * gauss(r)); }
    const ry = 4 + Math.floor(r() * 24); rect(before, 0, ry, N, 1, () => reg.road);
    for (let k = 0; k < (reg.small ? 14 : 4); k++) { const s = reg.small ? 2 : 3; rect(before, Math.floor(r() * (N - s)), Math.floor(r() * (N - s)), s, s, () => reg.bld); }
    const after = before.map((row) => row.slice()), truth = grid(0), objects = [];
    const kinds = reg.small ? ["building", "building", "building"] : ["building", "field", "road"];
    kinds.forEach((kind, oi) => {
      let x0, y0, w, h, f;
      if (kind === "building") { w = h = reg.small ? 2 : 3; x0 = 2 + Math.floor(r() * (N - 6)); y0 = 2 + Math.floor(r() * (N - 6)); f = () => reg.bld; }
      else if (kind === "field") { w = 7; h = 5; x0 = 2 + Math.floor(r() * 20); y0 = 2 + Math.floor(r() * 22); const d = r() < 0.5 ? 0.25 : -0.2; f = (v) => clamp(v + d); }
      else { const vert = r() < 0.5; w = vert ? 1 : 14; h = vert ? 14 : 1; x0 = 2 + Math.floor(r() * 16); y0 = 2 + Math.floor(r() * 16); f = () => reg.road; }
      const px = []; rect(after, x0, y0, w, h, (v, x, y) => { if (!truth[y][x]) { truth[y][x] = oi + 1; px.push(y * N + x); } return f(v); });
      objects.push({ kind, px });
    });
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) after[y][x] = reg.gain * after[y][x] + reg.off;
    for (let c = 0; c < reg.clouds; c++) { const cx = r() * N, cy = r() * N, rad = 3 + 2 * r(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - cx, y - cy); if (d < rad + 1) after[y][x] = after[y][x] + (0.95 - after[y][x]) * Math.min(1, rad + 1 - d); } }
    let B = before, A = after; if (src.blur) { B = blur(B); A = blur(A); } if (src.shift) A = shiftX(A, src.shift);
    const noisy = (M) => M.map((row) => row.map((v) => clamp(v + 0.02 * gauss(r))));
    return { id: `${reg.id}-${src.id}-${idx % PER + 1}`, reg, src, before: noisy(B), after: noisy(A), truth, objects };
  }
  const TILES = []; let ti = 0;
  for (const reg of REGIONS) for (const src of SOURCES) for (let k = 0; k < PER; k++) TILES.push(makeTile(reg, src, ti++));

  // ---- two detector "releases" ----
  function components(M) { const lab = grid(0), comps = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (M[y][x] && !lab[y][x]) { const st = [[y, x]], px = []; lab[y][x] = comps.length + 1; while (st.length) { const [cy, cx] = st.pop(); px.push(cy * N + cx); for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const yy = cy + dy, xx = cx + dx; if (yy >= 0 && yy < N && xx >= 0 && xx < N && M[yy][xx] && !lab[yy][xx]) { lab[yy][xx] = comps.length + 1; st.push([yy, xx]); } } } comps.push(px); } return comps; }
  const minArea = (M, k) => { const out = grid(0); components(M).forEach((px) => { if (px.length >= k) px.forEach((p) => (out[Math.floor(p / N)][p % N] = 1)); }); return out; };
  const MODELS = {
    "Detector v1: absolute difference": (t, tau) => minArea(t.after.map((row, y) => row.map((v, x) => (Math.abs(v - t.before[y][x]) > tau ? 1 : 0))), 3),
    "Detector v2: normalised and co-registered": (t, tau) => {
      // 1) match brightness with median and interquartile range, so a few changed pixels do not skew it
      const q = (M) => { const a = M.flat().sort((x, y) => x - y); return [a[Math.floor(a.length * 0.25)], a[Math.floor(a.length * 0.5)], a[Math.floor(a.length * 0.75)]]; };
      const [b1, bm, b3] = q(t.before), [a1, am, a3] = q(t.after), k = (b3 - b1) / (a3 - a1 || 1);
      const A = t.after.map((row) => row.map((v) => (v - am) * k + bm));
      // 2) co-register: pick the whole-pixel shift (up to 2 px) with the smallest median difference
      let best = [0, 0], bestErr = Infinity;
      for (let sy = -2; sy <= 2; sy++) for (let sx = -2; sx <= 2; sx++) { const d = []; for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) d.push(Math.abs(A[y][x] - t.before[y + sy][x + sx])); d.sort((p, r) => p - r); const e = d[d.length >> 1]; if (e < bestErr) { bestErr = e; best = [sy, sx]; } }
      const D = A.map((row, y) => row.map((v, x) => { const yy = y + best[0], xx = x + best[1]; return yy >= 0 && yy < N && xx >= 0 && xx < N && Math.abs(v - t.before[yy][xx]) > tau ? 1 : 0; }));
      return minArea(D, 6); // 3) drop blobs under 6 pixels as noise
    },
  };
  function evalTile(t, P) {
    let tp = 0, fp = 0, fn = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = t.truth[y][x] > 0, p = P[y][x] === 1; if (g && p) tp++; else if (p) fp++; else if (g) fn++; }
    const missed = t.objects.filter((o) => o.px.filter((q) => P[Math.floor(q / N)][q % N]).length < 0.3 * o.px.length);
    const falseAlarms = components(P).filter((px) => !px.some((q) => t.truth[Math.floor(q / N)][q % N])).length;
    return { tp, fp, fn, missed, falseAlarms, objs: t.objects.length };
  }
  function evaluate(model, tau) {
    const per = {}, add = (k, e) => { const s = (per[k] = per[k] || { tp: 0, fp: 0, fn: 0, missed: 0, objs: 0, fa: 0, kinds: {} }); s.tp += e.tp; s.fp += e.fp; s.fn += e.fn; s.missed += e.missed.length; s.objs += e.objs; s.fa += e.falseAlarms; s.px = (s.px || 0) + N * N; e.missed.forEach((o) => (s.kinds[o.kind] = (s.kinds[o.kind] || 0) + 1)); };
    const tiles = TILES.map((t) => { const P = MODELS[model](t, tau), e = evalTile(t, P); add(t.reg.id + "|" + t.src.id, e); add("region|" + t.reg.id, e); add("source|" + t.src.id, e); add("all", e); return { t, P, e }; });
    for (const s of Object.values(per)) { s.faArea = s.fp / s.px; s.prec = s.tp / (s.tp + s.fp || 1); s.rec = s.tp / (s.tp + s.fn || 1); s.f1 = s.prec + s.rec ? 2 * s.prec * s.rec / (s.prec + s.rec) : 0; }
    return { per, tiles };
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pc = (v) => (100 * v).toFixed(0) + "%";
  const f1pill = (v) => `<span class="pill ${v >= 0.75 ? "good" : v >= 0.5 ? "warn" : "bad"}">${v.toFixed(2)}</span>`;
  function panel(M, color, title) { const c = 5; let s = `<svg viewBox="0 0 ${N * c} ${N * c}" width="150" height="150" shape-rendering="crispEdges">`; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) s += `<rect x="${x * c}" y="${y * c}" width="${c}" height="${c}" fill="${color(M[y][x], x, y)}"/>`; return `<div style="text-align:center"><div class="small note">${title}</div>${s}</svg></div>`; }
  const grey = (v) => { const g = Math.round(255 * clamp(v)); return `rgb(${g},${g},${g})`; };
  let LAST = null;
  function run() {
    const model = document.getElementById("ag-model").value || Object.keys(MODELS)[0], tau = +(document.getElementById("ag-tau").value || 0.12);
    document.getElementById("ag-tau-v").textContent = tau.toFixed(2);
    const R = evaluate(model, tau), O = evaluate(Object.keys(MODELS).find((m) => m !== model), tau); LAST = R;
    const home = R.per["region|home"];
    const rowsHtml = REGIONS.map((reg) => SOURCES.map((src, si) => { const s = R.per[reg.id + "|" + src.id], o = O.per[reg.id + "|" + src.id];
      return `<tr>${si === 0 ? `<td rowspan="2"><b>${esc(reg.name)}</b></td>` : ""}<td class="small">${esc(src.name)}</td><td>${f1pill(s.f1)} <span class="note small">other release ${o.f1.toFixed(2)}</span></td><td class="mono">${pc(s.prec)}</td><td class="mono">${pc(s.rec)}</td><td class="mono">${s.missed}/${s.objs}${s.missed ? ` <span class="note">(${Object.entries(s.kinds).map(([k, v]) => `${v} ${k}${v > 1 ? "s" : ""}`).join(", ")})</span>` : ""}</td><td class="mono">${pc(s.faArea)}</td></tr>`; }).join("")).join("");
    const regBars = REGIONS.map((reg) => { const s = R.per["region|" + reg.id]; return `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(reg.name.split(" (")[0])}</span><span class="mono">F1 ${s.f1.toFixed(2)} · missed ${s.missed}/${s.objs}</span></div><div class="bar"><span style="width:${Math.round(100 * s.f1)}%;background:${s.f1 >= 0.75 ? "var(--good)" : s.f1 >= 0.5 ? "var(--warn)" : "var(--bad)"}"></span></div></div>`; }).join("");
    const srcBars = SOURCES.map((src) => { const s = R.per["source|" + src.id]; return `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(src.name)}</span><span class="mono">F1 ${s.f1.toFixed(2)} · missed ${s.missed}/${s.objs}</span></div><div class="bar"><span style="width:${Math.round(100 * s.f1)}%"></span></div></div>`; }).join("");
    const worst = REGIONS.filter((g) => g.id !== "home").map((g) => ({ g, s: R.per["region|" + g.id] })).sort((a, b) => a.s.f1 - b.s.f1)[0];
    document.getElementById("ag-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Home region F1</div><div class="stat">${home.f1.toFixed(2)}</div><div class="note">missed ${home.missed}/${home.objs} changes</div></div>
      <div class="card"><div class="label">Weakest other region</div><div class="stat">${worst.s.f1.toFixed(2)} <small>${esc(worst.g.name.split(" (")[0])}</small></div><div class="note">missed ${worst.s.missed}/${worst.s.objs} changes, ${pc(worst.s.faArea)} of area falsely flagged</div></div>
      <div class="card"><div class="label">All ${TILES.length} tiles</div><div class="stat">${R.per.all.f1.toFixed(2)} <small>F1</small></div><div class="note">missed ${R.per.all.missed}/${R.per.all.objs} changes, ${pc(R.per.all.faArea)} of area falsely flagged</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">By region</div>${regBars}</div><div class="card"><div class="label">By image source</div>${srcBars}</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Region</th><th>Source</th><th>Pixel F1</th><th>Precision</th><th>Recall</th><th>Missed changes</th><th>Area falsely flagged</th></tr>${rowsHtml}</table></div>`;
    showTile();
  }
  function showTile() {
    const id = document.getElementById("ag-tile").value || TILES[0].id, x = LAST.tiles.find((z) => z.t.id === id), t = x.t, P = x.P;
    document.getElementById("ag-view").innerHTML = `<div class="row" style="gap:12px;justify-content:flex-start">${panel(t.before, grey, "Before")}${panel(t.after, grey, "After")}${panel(t.truth, (v) => (v ? "#2f5bea" : "#f1f0ea"), "Labelled change")}${panel(P, (v, xx, yy) => (v && t.truth[yy][xx] ? "#1f7a4d" : v ? "#b3261e" : t.truth[yy][xx] ? "#e0a526" : "#f1f0ea"), "Detected")}</div>
      <div class="small" style="margin-top:6px"><span class="pill good">found</span> <span class="pill bad">false alarm</span> <span class="pill warn">missed</span> · Labelled: ${t.objects.map((o) => `${o.kind} (${o.px.length} px)`).join(", ")} · This tile: ${x.e.missed.length} missed, ${x.e.fp} pixels falsely flagged</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ag-model").innerHTML = Object.keys(MODELS).map((m) => `<option>${esc(m)}</option>`).join("");
    document.getElementById("ag-tile").innerHTML = TILES.map((t) => `<option value="${t.id}">${t.id}</option>`).join("");
    document.getElementById("ag-model").onchange = run; document.getElementById("ag-tau").oninput = run; document.getElementById("ag-tile").onchange = showTile;
    run();
  });
})();
