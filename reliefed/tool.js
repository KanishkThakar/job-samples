/* Flow plate inspection test set (demo). Synthetic surface scans of three plate designs in two materials, with
   defects planted on purpose. Each inspection version aligns the scan to the design, levels it, optionally removes
   warpage, compares every point with the design and its tolerances, marks defect regions and is scored on defects
   found and false alarms, split by design and material. All designs, scans and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const PITCH = 0.5, NX = 160, NY = 80;           // 80 × 40 mm miniature plate, one scan point every 0.5 mm
  const LAND = 1.0, FLOOR = 0.5;                  // design heights, mm (channel depth 0.5 mm)
  const TOL = { floor: 0.04, land: 0.04, wall: 0.25, flat: 0.08 }; // mm
  const mm = (c) => (c + 0.5) * PITCH;

  // ---------- designs: 1 = channel, 0 = land ----------
  const DESIGNS = {
    parallel: { name: "Parallel flow field", ch: (x, y) => (x >= 6 && x < 74 && [...Array(8)].some((_, k) => Math.abs(y - (6 + 4 * k)) < 1)) || ((x >= 3 && x < 6) || (x >= 74 && x < 77)) && y >= 5 && y < 35 },
    serpentine: { name: "Serpentine cold plate", ch: (x, y) => (x >= 6 && x < 74 && [...Array(8)].some((_, k) => Math.abs(y - (6 + 4 * k)) < 1)) || [...Array(7)].some((_, k) => (k % 2 === 0 ? x >= 72 && x < 74 : x >= 6 && x < 8) && y >= 5 + 4 * k && y < 11 + 4 * k) },
    chevron: { name: "Chevron exchanger plate", ch: (x, y) => x >= 4 && x < 76 && y >= 4 && y < 36 && ((y + Math.abs(x - 40) * Math.tan(Math.PI / 6)) % 4) < 2 },
  };
  const DES = {};
  for (const [k, d] of Object.entries(DESIGNS)) {
    const t = new Uint8Array(NX * NY), wall = new Uint8Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) t[j * NX + i] = d.ch(mm(i), mm(j)) ? 1 : 0;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const v = t[j * NX + i]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < NX && jj < NY && t[jj * NX + ii] !== v) wall[j * NX + i] = 1; } }
    DES[k] = { t, wall, name: d.name };
  }

  // ---------- planted defects (design coordinates, mm) ----------
  const inBox = (x, y, b) => x >= b[0] && x < b[2] && y >= b[1] && y < b[3];
  const SCANS = [
    { id: "S-901", design: "parallel", mat: "polymer", shift: [0, 0], tilt: [0.002, -0.001], defects: [{ type: "shallow channel", box: [20, 17, 36, 19], dz: 0.10 }] },
    { id: "S-902", design: "parallel", mat: "graphite composite", shift: [0, 0], tilt: [-0.001, 0.003], defects: [{ type: "narrow channel", box: [40, 25, 58, 27], rows: 1 }, { type: "local thinning", c: [60, 2], r: 3, dz: 0.09 }] },
    { id: "S-903", design: "serpentine", mat: "polymer", shift: [2, -1], tilt: [0.001, 0.002], warp: ["x", 0.12], defects: [{ type: "rib springback", box: [30, 23, 55, 25], dz: 0.07 }] },
    { id: "S-904", design: "serpentine", mat: "graphite composite", shift: [-1, 2], tilt: [0.003, 0], defects: [{ type: "missing scan region", box: [50, 12, 58, 20] }, { type: "shallow channel", box: [10, 9, 24, 11], dz: 0.09 }] },
    { id: "S-905", design: "chevron", mat: "polymer", shift: [1, 1], tilt: [0.004, 0.001], defects: [{ type: "local thinning", c: [30, 38], r: 3, dz: 0.09 }] },
    { id: "S-906", design: "chevron", mat: "graphite composite", shift: [0, -2], tilt: [0, -0.002], warp: ["y", 0.10], defects: [{ type: "missing scan region", box: [8, 26, 14, 33] }, { type: "shallow channel", box: [46, 10, 58, 18], dz: 0.10 }] },
    { id: "S-907", design: "parallel", mat: "polymer", shift: [-2, 1], tilt: [0.002, 0.002], defects: [] },
    { id: "S-908", design: "chevron", mat: "graphite composite", shift: [2, 2], tilt: [-0.003, 0.001], defects: [] },
  ];
  const NOISE = { polymer: 0.006, "graphite composite": 0.010 };
  SCANS.forEach((s) => { const w = s.warp ? [{ type: "warpage", box: [0, 0, 80, 40], amp: s.warp[1] }] : []; s.gold = s.defects.map((d) => ({ type: d.type, box: d.box || [Math.max(0, d.c[0] - d.r), Math.max(0, d.c[1] - d.r), Math.min(80, d.c[0] + d.r), Math.min(40, d.c[1] + d.r)] })).concat(w); });

  function plateHeight(s, i, j) { // height of plate cell (i, j) in design coordinates, before table effects
    const D = DES[s.design], k = j * NX + i, x = mm(i), y = mm(j); let z = D.t[k] ? FLOOR : LAND;
    for (const d of s.defects) {
      if (d.type === "shallow channel" && D.t[k] && inBox(x, y, d.box)) z += d.dz;
      if (d.type === "rib springback" && !D.t[k] && inBox(x, y, d.box)) z -= d.dz;
      if (d.type === "local thinning") { const r = Math.hypot(x - d.c[0], y - d.c[1]); if (r <= d.r) z -= d.dz * Math.exp(-(r * r) / (2 * 1.5 * 1.5)); }
      if (d.type === "narrow channel" && D.t[k] && inBox(x, y, d.box)) { let edge = false; for (let q = 1; q <= d.rows; q++) if (j + q < NY && !D.t[(j + q) * NX + i]) edge = true; if (edge) z = LAND; }
    }
    return z;
  }
  function makeScan(s, seed) {
    const r = rng(seed), z = new Float64Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const pi = i - s.shift[0], pj = j - s.shift[1]; let v;
      if (pi < 0 || pj < 0 || pi >= NX || pj >= NY) v = NaN;                                              // off the plate
      else if (s.defects.some((d) => d.type === "missing scan region" && inBox(mm(pi), mm(pj), d.box))) v = NaN; // dropout
      else v = plateHeight(s, pi, pj);
      const x = mm(i), y = mm(j);
      v += 0.2 + s.tilt[0] * x + s.tilt[1] * y + NOISE[s.mat] * gauss(r);
      if (s.warp) v += s.warp[1] * (s.warp[0] === "x" ? ((x - 40) / 40) ** 2 : ((y - 20) / 20) ** 2);
      z[j * NX + i] = v;
    }
    return z;
  }

  // ---------- inspection ----------
  function solve(A, b) { // small dense Gaussian elimination
    const n = b.length; A = A.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; } }
    return A.map((r, i) => r[n] / r[i]);
  }
  function fitSurface(res, use, terms) { // least squares of res over cells where use() is true; terms(x, y) -> basis
    const nT = terms(0, 0).length, A = [...Array(nT)].map(() => Array(nT).fill(0)), b = Array(nT).fill(0);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (!use(k)) continue; const f = terms(mm(i) / 40 - 1, mm(j) / 20 - 1); for (let a = 0; a < nT; a++) { b[a] += f[a] * res[k]; for (let c = 0; c < nT; c++) A[a][c] += f[a] * f[c]; } }
    const w = solve(A, b); return (i, j) => { const f = terms(mm(i) / 40 - 1, mm(j) / 20 - 1); return f.reduce((s, v, a) => s + v * w[a], 0); };
  }
  const PLANE = (x, y) => [1, x, y], QUAD = (x, y) => [1, x, y, x * x, x * y, y * y];
  function residual(z, D, sx, sy) {
    const r = new Float64Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const ii = i + sx, jj = j + sy; const v = ii >= 0 && jj >= 0 && ii < NX && jj < NY ? z[jj * NX + ii] : NaN; r[j * NX + i] = v - (D.t[j * NX + i] ? FLOOR : LAND); }
    return r;
  }
  function level(r, D) { // plane fit, then refit without points far off the first plane
    let p = fitSurface(r, (k) => !isNaN(r[k]) && !D.wall[k], PLANE); const tmp = r.map((v, k) => v - p(k % NX, (k / NX) | 0));
    p = fitSurface(r, (k) => !isNaN(r[k]) && !D.wall[k] && Math.abs(tmp[k]) < 0.1, PLANE);
    return r.map((v, k) => v - p(k % NX, (k / NX) | 0));
  }
  function align(z, D) {
    let best = null;
    for (let sy = -3; sy <= 3; sy++) for (let sx = -3; sx <= 3; sx++) {
      const r = level(residual(z, D, sx, sy), D); let s = 0, n = 0;
      for (let k = 0; k < r.length; k++) if (!isNaN(r[k])) { s += Math.min(r[k] * r[k], 0.09); n++; }
      const m = s / n; if (!best || m < best.m) best = { sx, sy, m };
    }
    return best;
  }
  function median3(r) {
    const o = new Float64Array(r.length);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const w = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < NX && jj < NY && !isNaN(r[jj * NX + ii])) w.push(r[jj * NX + ii]); } const k = j * NX + i; o[k] = isNaN(r[k]) || !w.length ? r[k] : w.sort((a, b) => a - b)[w.length >> 1]; }
    return o;
  }
  function components(lab, cls, minArea) {
    const seen = new Uint8Array(lab.length), out = [];
    for (let k = 0; k < lab.length; k++) {
      if (lab[k] !== cls || seen[k]) continue; const st = [k]; seen[k] = 1; let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      while (st.length) { const c = st.pop(), i = c % NX, j = (c / NX) | 0; n++; x0 = Math.min(x0, i); y0 = Math.min(y0, j); x1 = Math.max(x1, i); y1 = Math.max(y1, j);
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b, q = jj * NX + ii; if (ii >= 0 && jj >= 0 && ii < NX && jj < NY && !seen[q] && lab[q] === cls) { seen[q] = 1; st.push(q); } } }
      if (n >= minArea) out.push({ n, box: [x0 * PITCH, y0 * PITCH, (x1 + 1) * PITCH, (y1 + 1) * PITCH] });
    }
    // merge pieces of one defect that a wall split apart (boxes within 2 mm)
    let merged = true;
    while (merged) { merged = false; for (let a = 0; a < out.length && !merged; a++) for (let b = a + 1; b < out.length && !merged; b++) { const A = out[a].box, B = out[b].box; if (A[0] - 2 <= B[2] && B[0] - 2 <= A[2] && A[1] - 2 <= B[3] && B[1] - 2 <= A[3]) { out[a] = { n: out[a].n + out[b].n, box: [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])] }; out.splice(b, 1); merged = true; } } }
    return out;
  }
  const CLS = { 1: "narrow channel", 2: "shallow channel", 3: "low land", 4: "raised land", 5: "deep channel", 6: "wide channel", 7: "missing scan region" };

  const ALIGN = {}; // alignment depends only on the scan and the dropout setting, so cache it
  function inspect(s, z, v) {
    const D = DES[s.design]; z = v.mask ? z : z.map((x) => (isNaN(x) ? 0 : x)); // 1.0 reads dropouts as height 0
    const key = s.id + (v.mask ? "m" : "z"); const al = v.align ? (ALIGN[key] = ALIGN[key] || align(z, D)) : { sx: 0, sy: 0 };
    let r = level(residual(z, D, al.sx, al.sy), D);
    const found = []; let warpPV = null;
    if (v.warp) {
      const q = fitSurface(r, (k) => !isNaN(r[k]) && !D.t[k] && !D.wall[k] && Math.abs(r[k]) < 0.15, QUAD);
      let lo = 1e9, hi = -1e9; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const v2 = q(i, j); lo = Math.min(lo, v2); hi = Math.max(hi, v2); }
      warpPV = hi - lo; if (warpPV > TOL.flat) found.push({ type: "warpage", box: [0, 0, 80, 40], peak: warpPV, n: NX * NY });
      r = r.map((x, k) => x - q(k % NX, (k / NX) | 0));
    }
    if (v.median) r = median3(r);
    const lab = new Uint8Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, x = r[k], ch = D.t[k], wall = D.wall[k];
      if (isNaN(x)) { const sxm = mm(i), sym = mm(j); if (v.mask && sxm > 2 && sxm < 78 && sym > 2 && sym < 38) lab[k] = 7; continue; }
      if (ch && x > TOL.wall) lab[k] = 1; else if (!ch && x < -TOL.wall) lab[k] = 6;
      else if (wall) continue;
      else if (ch && x > TOL.floor) lab[k] = 2; else if (ch && x < -TOL.floor) lab[k] = 5;
      else if (!ch && x < -TOL.land) lab[k] = 3; else if (!ch && x > TOL.land) lab[k] = 4;
    }
    for (const c of [1, 2, 3, 4, 5, 6, 7]) for (const b of components(lab, c, c === 7 ? 6 : v.minArea)) {
      let type = CLS[c];
      if (c === 3) { const w = b.box[2] - b.box[0], h = b.box[3] - b.box[1]; type = Math.max(w, h) / Math.max(0.5, Math.min(w, h)) >= 3 ? "rib springback" : "local thinning"; }
      let peak = 0; for (let j = Math.round(b.box[1] / PITCH); j < Math.round(b.box[3] / PITCH); j++) for (let i = Math.round(b.box[0] / PITCH); i < Math.round(b.box[2] / PITCH); i++) { const x = r[j * NX + i]; if (!isNaN(x) && Math.abs(x) > Math.abs(peak)) peak = x; }
      found.push({ type, box: b.box, n: b.n, peak });
    }
    return { al, r, found, warpPV };
  }

  const overlap = (A, B) => A[0] - 1 <= B[2] && B[0] - 1 <= A[2] && A[1] - 1 <= B[3] && B[1] - 1 <= A[3];
  function scoreScan(s, out) {
    const gold = s.gold.map((g) => ({ ...g, hit: out.found.some((f) => f.type === g.type && overlap(f.box, g.box)) }));
    const det = out.found.map((f) => { const ok = s.gold.some((g) => g.type === f.type && overlap(f.box, g.box)); const area = (b) => (b[2] - b[0]) * (b[3] - b[1]); const near = !ok && s.gold.find((g) => g.type !== "warpage" && overlap(f.box, g.box) && area(f.box) <= 3 * area(g.box)); return { ...f, ok, wrongType: near ? near.type : null }; });
    return { gold, det, tp: gold.filter((g) => g.hit).length, n: gold.length, fa: det.filter((d) => !d.ok).length };
  }

  const VERSIONS = {
    "Inspect 1.0": { align: false, mask: false, warp: false, median: false, minArea: 6 },
    "Inspect 1.1": { align: true, mask: true, warp: true, median: true, minArea: 6 },
    "Inspect 1.2": { align: true, mask: true, warp: true, median: false, minArea: 6 },
  };
  const OPTS = [["align", "Align scan to design (±1.5 mm search)"], ["mask", "Treat dropouts as missing, not as height 0"], ["warp", "Fit and remove warpage"], ["median", "3×3 median filter"]];

  const SCANDATA = SCANS.map((s, i) => makeScan(s, 4100 + i));
  function runAll(v) { return SCANS.map((s, i) => { const out = inspect(s, SCANDATA[i], v); return { s, out, sc: scoreScan(s, out) }; }); }

  // ---------- rendering ----------
  function colour(x) {
    if (isNaN(x)) return "#b9b6ad";
    const t = Math.max(-1, Math.min(1, x / 0.12));
    const mix = (a, b, f) => Math.round(a + (b - a) * f);
    return t >= 0 ? `rgb(${mix(247, 192, t)},${mix(246, 57, t)},${mix(242, 43, t)})` : `rgb(${mix(247, 47, -t)},${mix(246, 91, -t)},${mix(242, 234, -t)})`;
  }
  function map(res, view) {
    const { s, out } = res, D = DES[s.design], S = 7, W = 80 * S, H = 40 * S; const z = SCANDATA[SCANS.indexOf(s)];
    let g = `<svg viewBox="0 0 ${W} ${H + 4}" width="100%" role="img" aria-label="Plate map">`;
    for (let j = 0; j < NY; j += 2) for (let i = 0; i < NX; i += 2) {
      const ks = [j * NX + i, j * NX + i + 1, (j + 1) * NX + i, (j + 1) * NX + i + 1];
      let fill;
      if (view === "design") { const c = ks.reduce((a, k) => a + D.t[k], 0); fill = c >= 2 ? "#9fb3d9" : "#eef0f5"; }
      else if (view === "scan") { const vals = ks.map((k) => z[k]).filter((x) => !isNaN(x)); fill = vals.length ? (() => { const t = Math.max(0, Math.min(1, (vals.reduce((a, b) => a + b, 0) / vals.length - 0.6) / 0.8)); const c = Math.round(40 + 200 * t); return `rgb(${c},${c},${Math.min(255, c + 15)})`; })() : "#e7a8a0"; }
      else { const vals = ks.map((k) => out.r[k]); const ok = vals.filter((x) => !isNaN(x)); const m = ok.length ? ok.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0) : NaN; fill = colour(m); }
      g += `<rect x="${(i / 2) * S}" y="${(j / 2) * S}" width="${S + 0.3}" height="${S + 0.3}" fill="${fill}"/>`;
    }
    const R = (b, st) => `<rect x="${b[0] * S}" y="${b[1] * S}" width="${(b[2] - b[0]) * S}" height="${(b[3] - b[1]) * S}" fill="none" ${st}/>`;
    s.gold.filter((x) => x.type !== "warpage").forEach((x) => (g += R(x.box, 'stroke="#1f8a4c" stroke-width="2.5" stroke-dasharray="6 4"')));
    out.found.filter((x) => x.type !== "warpage").forEach((x) => (g += R(x.box, 'stroke="#d9822b" stroke-width="2"')));
    return g + `</svg><div class="row small" style="gap:14px"><span style="color:#1f8a4c">▭ planted (dashed)</span><span style="color:#d9822b">▭ marked by this version</span>${view === "resid" ? '<span><span style="display:inline-block;width:40px;height:9px;background:linear-gradient(90deg,#2f5bea,#f7f6f2,#c0392b);vertical-align:middle"></span> −0.12 … +0.12 mm vs design</span><span><span style="display:inline-block;width:10px;height:9px;background:#b9b6ad"></span> no data</span>' : ""}</div>`;
  }

  let V = Object.assign({}, VERSIONS["Inspect 1.2"]), cur = "Inspect 1.2", scanIdx = 2, view = "resid";
  const $ = (id) => document.getElementById(id);
  function controls() {
    $("rfp-ver").innerHTML = Object.keys(VERSIONS).map((n) => `<button class="${n === cur ? "on" : ""}" data-v="${n}">${n}</button>`).join("") + `<button class="${cur === "custom" ? "on" : ""}" data-v="custom">My settings</button>`;
    $("rfp-ver").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; if (cur !== "custom") V = Object.assign({}, VERSIONS[cur]); controls(); render(); }));
    $("rfp-opts").innerHTML = OPTS.map(([k, l]) => `<label class="small"><input type="checkbox" data-k="${k}" ${V[k] ? "checked" : ""}> ${l}</label>`).join("") + `<label class="small">Smallest region <input type="number" id="rfp-min" min="1" max="200" step="1" value="${V.minArea}" style="width:74px"> points</label>`;
    $("rfp-opts").querySelectorAll("input[data-k]").forEach((el) => (el.onchange = () => { V[el.dataset.k] = el.checked; cur = "custom"; controls(); render(); }));
    $("rfp-min").onchange = () => { V.minArea = Math.max(1, +$("rfp-min").value || 6); cur = "custom"; controls(); render(); };
    $("rfp-scans").innerHTML = SCANS.map((s, i) => `<button class="${i === scanIdx ? "on" : ""}" data-i="${i}">${s.id}</button>`).join("");
    $("rfp-scans").querySelectorAll("button").forEach((b) => (b.onclick = () => { scanIdx = +b.dataset.i; controls(); render(); }));
    $("rfp-view").innerHTML = [["resid", "Deviation from design"], ["scan", "Raw scan height"], ["design", "Design"]].map(([k, l]) => `<button class="${k === view ? "on" : ""}" data-w="${k}">${l}</button>`).join("");
    $("rfp-view").querySelectorAll("button").forEach((b) => (b.onclick = () => { view = b.dataset.w; controls(); render(); }));
  }
  function render() {
    const all = runAll(V);
    const tp = all.reduce((a, x) => a + x.sc.tp, 0), n = all.reduce((a, x) => a + x.sc.n, 0), fa = all.reduce((a, x) => a + x.sc.fa, 0), wt = all.reduce((a, x) => a + x.sc.det.filter((d) => d.wrongType).length, 0);
    $("rfp-stats").innerHTML = `<div class="card"><div class="label">Planted defects found</div><div class="stat">${tp}/${n}</div><div class="note">Right type, overlapping the planted region.</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat" style="color:${fa ? "var(--bad)" : "var(--good)"}">${fa}</div><div class="note">Marked regions with no planted defect of that type${wt ? `; ${wt} of them sit on a real defect but carry the wrong type` : ""}.</div></div>
      <div class="card"><div class="label">Clean scans passed</div><div class="stat">${all.filter((x) => !x.s.gold.length && !x.out.found.length).length}/${all.filter((x) => !x.s.gold.length).length}</div><div class="note">Scans with only tilt, placement offset and noise.</div></div>`;
    const x = all[scanIdx], D = DES[x.s.design];
    $("rfp-map").innerHTML = `<div class="label">${x.s.id} · ${esc(D.name)} · ${esc(x.s.mat)} · scan placed ${x.s.shift.map((v) => (v * PITCH).toFixed(1)).join(", ")} mm off · alignment found ${x.out.al.sx * PITCH}, ${x.out.al.sy * PITCH} mm</div>${map(x, view)}`;
    $("rfp-list").innerHTML = `<div class="label">Planted in ${x.s.id}</div>${x.sc.gold.length ? x.sc.gold.map((g) => `<div class="small"><span class="pill ${g.hit ? "good" : "bad"}">${g.hit ? "found" : "missed"}</span> ${esc(g.type)} <span class="mono note">x ${g.box[0]} to ${g.box[2]}, y ${g.box[1]} to ${g.box[3]} mm</span></div>`).join("") : '<div class="small note">Nothing: a clean scan.</div>'}
      <div class="label" style="margin-top:12px">Marked by this version${x.out.warpPV !== null ? ` <span class="note" style="text-transform:none;letter-spacing:0">(fitted bow ${x.out.warpPV.toFixed(3)} mm peak to valley, limit ${TOL.flat})</span>` : ""}</div>${x.sc.det.length ? x.sc.det.map((d) => `<div class="small"><span class="pill ${d.ok ? "good" : "bad"}">${d.ok ? "real" : d.wrongType ? "wrong type" : "false alarm"}</span> ${esc(d.type)} <span class="mono note">x ${d.box[0]} to ${d.box[2]}, y ${d.box[1]} to ${d.box[3]} mm, ${d.type === "warpage" ? "" : `${d.n} points, `}${d.type === "missing scan region" ? "not inspected" : `peak ${d.peak >= 0 ? "+" : ""}${d.peak.toFixed(3)} mm`}</span>${d.wrongType ? ` <span class="note">(planted: ${esc(d.wrongType)})</span>` : ""}</div>`).join("") : '<div class="small note">Nothing marked.</div>'}`;
    const group = (key, vals) => vals.map((val) => { const xs = all.filter((r) => r.s[key] === val); const t = xs.reduce((a, r) => a + r.sc.tp, 0), nn = xs.reduce((a, r) => a + r.sc.n, 0), f = xs.reduce((a, r) => a + r.sc.fa, 0); return `<tr><td>${esc(key === "design" ? DES[val].name : val)}</td><td class="mono">${xs.length}</td><td class="mono">${t}/${nn}</td><td class="mono" style="${f ? "color:var(--bad)" : ""}">${f}</td></tr>`; }).join("");
    $("rfp-split").innerHTML = `<table><tr><th>Split</th><th>Scans</th><th>Defects found</th><th>False alarms</th></tr><tr><td colspan="4" class="label" style="padding-top:12px">By design</td></tr>${group("design", Object.keys(DES))}<tr><td colspan="4" class="label" style="padding-top:12px">By material</td></tr>${group("mat", ["polymer", "graphite composite"])}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => { controls(); render(); });
})();
