/* Map digitizing and georeferencing test set (demo). Eleven invented sheets in three groups: vectorizing (polygons by
   fill, lines by style), georeferencing (model-placed control points on an invented local grid) and deed plotting
   (metes and bounds calls). Each sheet has a hand-marked answer. Two invented model versions are scored on feature
   IoU, line coverage, control point and check point error, call accuracy, closure flags and the edits a reviewer
   would need. All maps, coordinates and deeds are drawn in code; no real places. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const VERS = ["v1", "v2"];
  const TOL = 1.0, MATCH_IOU = 0.5, STEP = 0.25;       // sheet units (mm on the scan); line sampling step
  const BAD_GCP = 3, PASS_CHECK = 1.0, LOO_DROP = 5;     // metres on the invented local grid
  const CLOSE_RATIO = 10000;                              // precision ratio a deed must reach to count as closing (test-set setting)

  // ---------- geometry ----------
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
  function pathDist(p, P, closed) { let m = Infinity; const n = P.length; for (let i = 0; i < (closed ? n : n - 1); i++) m = Math.min(m, segDist(p, P[i], P[(i + 1) % n])); return m; }
  function inPoly(p, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
  const shoelace = (P) => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  // IoU: exact polygon areas (shoelace); intersection area by horizontal strips: in each strip the inside spans of both
  // polygons are found exactly at the strip's mid line and overlapped (exact for straight edges away from vertices).
  function spans(P, y) { const xs = []; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi)); } xs.sort((u, v) => u - v); const out = []; for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k], xs[k + 1]]); return out; }
  function iou(A, B) {
    const ys = (P) => P.map((p) => p[1]), y0 = Math.max(Math.min(...ys(A)), Math.min(...ys(B))), y1 = Math.min(Math.max(...ys(A)), Math.max(...ys(B)));
    if (y1 <= y0) return 0;
    const n = Math.ceil((y1 - y0) / (STEP / 4)), dy = (y1 - y0) / n; let I = 0;
    for (let k = 0; k < n; k++) { const y = y0 + (k + 0.5) * dy, a = spans(A, y), b = spans(B, y); let i = 0, j = 0; while (i < a.length && j < b.length) { const lo = Math.max(a[i][0], b[j][0]), hi = Math.min(a[i][1], b[j][1]); if (hi > lo) I += (hi - lo) * dy; if (a[i][1] < b[j][1]) i++; else j++; } }
    const U = shoelace(A) + shoelace(B) - I;
    return U > 0 ? Math.min(1, I / U) : 0;
  }
  function densify(P, step) { const out = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.max(1, Math.ceil(dist(a, b) / step)); for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return out; }
  const cover = (P, others) => { const s = densify(P, STEP); return s.filter((q) => others.some((o) => pathDist(q, o, false) <= TOL)).length / s.length; };

  // ---------- vectorizer sheets (100 x 70 sheet units) ----------
  const jit = (r, P, a) => P.map(([x, y]) => [+(x + (r() * 2 - 1) * a).toFixed(2), +(y + (r() * 2 - 1) * a).toFixed(2)]);
  const cp = (f, r, over) => ({ type: f.type, cls: f.cls, pts: jit(r, f.pts, 0.3), ...(over || {}) });
  const wave = (y0, amp, k, ph) => Array.from({ length: 13 }, (_, i) => { const x = 5 + 7.5 * i; return [x, +(y0 + amp * Math.sin(x / k + ph)).toFixed(2)]; });
  const poly = (cls, pts, fill) => ({ type: "poly", cls, pts, fill });
  const line = (cls, pts, color, dash) => ({ type: "line", cls, pts, color, dash });
  const ring = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => [+(cx + r * Math.cos(2 * Math.PI * i / n)).toFixed(2), +(cy + r * Math.sin(2 * Math.PI * i / n)).toFixed(2)]);
  const STAIN = [50, 33, 9];
  const VEC = [
    { id: "V1", short: "Clean sheet", title: "Clean geologic sheet", sheet: "Geologic map", tags: ["clean"],
      gold: [poly("Unit 1", [[5, 5], [55, 5], [48, 30], [30, 38], [5, 34]], "#e7c79a"), poly("Unit 2", [[55, 5], [95, 5], [95, 40], [60, 36], [48, 30]], "#b9cf9a"),
        poly("Unit 3", [[5, 34], [30, 38], [48, 30], [60, 36], [95, 40], [95, 65], [5, 65]], "#d8a7a0"), line("Fault", [[20, 62], [35, 50], [52, 44], [70, 30], [88, 12]], "#7a2e1d", "")],
      preds: (v, r, g) => g.map((f) => cp(f, r)) },
    { id: "V2", short: "Same fill", title: "Two units with nearly the same fill", sheet: "Geologic map", tags: ["near-identical fill"],
      gold: [poly("Unit 4", [[8, 8], [42, 8], [48, 30], [38, 52], [8, 52]], "#c9b27c"), poly("Unit 5", [[42, 8], [92, 8], [92, 52], [38, 52], [48, 30]], "#cbb37e"), poly("Unit 6", [[8, 52], [92, 52], [92, 64], [8, 64]], "#86a7bd")],
      preds: (v, r, g) => v === "v1" ? [{ type: "poly", cls: "Unit 4", pts: jit(r, [[8, 8], [92, 8], [92, 52], [8, 52]], 0.3) }, cp(g[2], r)]
        : [{ type: "poly", cls: "Unit 4", pts: [[8, 8], [42, 8], [49.8, 30.4], [38, 52], [8, 52]] }, { type: "poly", cls: "Unit 5", pts: [[42, 8], [92, 8], [92, 52], [38, 52], [49.8, 30.4]] }, cp(g[2], r)] },
    { id: "V3", short: "Stain", title: "Coffee stain over a contour", sheet: "As-built site plan", tags: ["stain"], stain: STAIN,
      gold: [line("Contour", wave(30, 8, 14, 0), "#8a5a2b", ""), line("Contour", wave(52, 5, 16, 1), "#8a5a2b", ""), poly("Building", [[70, 57], [86, 57], [86, 66], [70, 66]], "#d4d4d4")],
      preds: (v, r, g) => {
        const out = g[0].pts.filter((p) => dist(p, STAIN) >= STAIN[2] + 0.5);
        const rest = [cp(g[1], r), cp(g[2], r)];
        if (v === "v2") return [{ type: "line", cls: "Contour", pts: jit(r, out, 0.3) }].concat(rest);
        const a = out.filter((p) => p[0] < STAIN[0]), b = out.filter((p) => p[0] > STAIN[0]);
        return [{ type: "line", cls: "Contour", pts: jit(r, a, 0.3) }, { type: "line", cls: "Contour", pts: jit(r, b, 0.3) }, { type: "poly", cls: "Building", pts: ring(STAIN[0], STAIN[1], STAIN[2], 12) }].concat(rest);
      } },
    { id: "V4", short: "Legend", title: "Legend swatches beside the map", sheet: "Geologic map", tags: ["legend"],
      legend: [["Unit 7", "#e3c08f", 12], ["Unit 8", "#a9c4a0", 24]],
      gold: [poly("Unit 7", [[6, 6], [68, 6], [68, 34], [40, 40], [6, 30]], "#e3c08f"), poly("Unit 8", [[6, 30], [40, 40], [68, 34], [68, 64], [6, 64]], "#a9c4a0")],
      preds: (v, r, g) => g.map((f) => cp(f, r)).concat(v === "v1" ? [12, 24].map((y, i) => ({ type: "poly", cls: g[i].cls, pts: jit(r, [[78, y], [86, y], [86, y + 6], [78, y + 6]], 0.2) })) : []) },
    { id: "V5", short: "Line style", title: "Utility lines told apart by line style", sheet: "As-built utility plan", tags: ["line style", "clean"],
      gold: [line("Water main", [[5, 20], [30, 20], [30, 44], [70, 44], [95, 44]], "#2b6cb0", "3 2"), line("Gas main", [[5, 60], [50, 60], [62, 30], [95, 30]], "#c05621", "4 1.5 1 1.5"), poly("Building", [[10, 26], [24, 26], [24, 38], [10, 38]], "#d4d4d4")],
      preds: (v, r, g) => v === "v1" ? g.map((f) => cp(f, r))
        : [[[5, 20], [30, 20], [30, 31]], [[30, 33.5], [30, 44], [52, 44]], [[54.5, 44], [70, 44], [95, 44]]].map((p) => ({ type: "line", cls: "Water main", pts: jit(r, p, 0.3) })).concat([cp(g[1], r, { cls: "Water main" }), cp(g[2], r)]) },
  ];

  // A missed true vertex next to a misplaced traced vertex is fixed by moving that vertex, so it is not counted again as an add.
  const unpaired = (gap, bad) => gap.filter((q) => !bad.some((b) => dist(b, q) <= 3 * TOL));
  function scoreVec(c, pred) {
    const used = pred.map(() => false), gm = {}, gl = {}, pairs = [];
    c.gold.forEach((g, gi) => { if (g.type === "poly") pred.forEach((p, pi) => { if (p.type === "poly") { const v = iou(g.pts, p.pts); if (v > 0) pairs.push([v, gi, pi]); } }); });
    pairs.sort((a, b) => b[0] - a[0]);
    for (const [v, gi, pi] of pairs) if (v >= MATCH_IOU && gm[gi] === undefined && !used[pi]) { gm[gi] = [pi, v]; used[pi] = true; }
    pred.forEach((p, pi) => { if (p.type !== "line") return; let best = null; c.gold.forEach((g, gi) => { if (g.type !== "line") return; const k = cover(p.pts, [g.pts]); if (k >= 0.8 && (!best || k > best[1])) best = [gi, k]; }); if (best) { (gl[best[0]] = gl[best[0]] || []).push(pi); used[pi] = true; } });
    const rows = c.gold.map((g, gi) => {
      const bestAny = g.type === "poly" ? Math.max(0, ...pairs.filter((x) => x[1] === gi).map((x) => x[0])) : 0;
      if (g.type === "poly") {
        const m = gm[gi]; if (!m) return { g, missed: true, score: 0, bestAny, moves: 0, adds: 0, joins: 0, relabel: 0, trace: g.pts.length };
        const p = pred[m[0]], bad = p.pts.filter((q) => pathDist(q, g.pts, true) > TOL), gap = g.pts.filter((q) => pathDist(q, p.pts, true) > TOL);
        return { g, score: m[1], moves: bad.length, adds: unpaired(gap, bad).length, joins: 0, relabel: p.cls === g.cls ? 0 : 1, trace: 0, badPts: bad, gapPts: gap };
      }
      const ps = (gl[gi] || []).map((i) => pred[i]);
      if (!ps.length) return { g, missed: true, score: 0, moves: 0, adds: 0, joins: 0, relabel: 0, trace: g.pts.length };
      const bad = [].concat(...ps.map((p) => p.pts.filter((q) => pathDist(q, g.pts, false) > TOL))), gap = g.pts.filter((q) => ps.every((p) => pathDist(q, p.pts, false) > TOL));
      return { g, score: cover(g.pts, ps.map((p) => p.pts)), moves: bad.length, adds: unpaired(gap, bad).length, joins: ps.length - 1, relabel: ps.filter((p) => p.cls !== g.cls).length, trace: 0, badPts: bad, gapPts: gap };
    });
    rows.forEach((x) => (x.e = x.moves + x.adds + x.joins + x.relabel + x.trace));
    const fps = pred.filter((_, pi) => !used[pi]);
    return { rows, fps, edits: rows.reduce((s, x) => s + x.e, 0) + fps.length };
  }

  // ---------- georeferencer sheets (scan 1000 x 700 px, invented local grid in metres) ----------
  const G0 = { E0: 4200, N0: 7350, s: 0.5, th: 1.2 * Math.PI / 180 };
  function truth(px, warp) {
    const [x, y] = px, c = Math.cos(G0.th), sn = Math.sin(G0.th); let E = G0.E0 + G0.s * (c * x + sn * y), N = G0.N0 + G0.s * (sn * x - c * y);
    if (warp) { const u = (x - 500) / 500, v = (y - 350) / 350; E += warp[0] * u * u; N += warp[1] * u * v; }
    return [E, N];
  }
  const terms = (order, [x, y]) => { const u = (x - 500) / 500, v = (y - 350) / 350; return order === 1 ? [1, u, v] : [1, u, v, u * u, u * v, v * v]; };
  const nPar = (order) => (order === 1 ? 3 : 6);
  function solve(M0, b0) {
    const n = b0.length, M = M0.map((r, i) => r.concat([b0[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-10) return null; [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  // Least squares fit of ground = f(pixel), affine (order 1) or second-order polynomial (order 2).
  function fit(pts, order) {
    const k = nPar(order); if (pts.length < k) return null;
    const A = Array.from({ length: k }, () => Array(k).fill(0)), bE = Array(k).fill(0), bN = Array(k).fill(0);
    for (const p of pts) { const t = terms(order, p.px); for (let i = 0; i < k; i++) { bE[i] += t[i] * p.g[0]; bN[i] += t[i] * p.g[1]; for (let j = 0; j < k; j++) A[i][j] += t[i] * t[j]; } }
    const cE = solve(A, bE), cN = solve(A, bN); if (!cE || !cN) return null;
    const f = (px) => { const t = terms(order, px); return [t.reduce((s, v, i) => s + v * cE[i], 0), t.reduce((s, v, i) => s + v * cN[i], 0)]; };
    f.cE = cE; f.cN = cN; return f;
  }
  const GRID = [200, 500, 800].flatMap((x) => [140, 350, 560].map((y) => [x, y]));
  const GEO = [
    { id: "G1", short: "Clean grid", title: "Clean sheet with printed grid crosses", tags: ["clean"], warp: null, gold: 1,
      props: { v1: GRID.filter((_, i) => i !== 1 && i !== 7 && i !== 4).map((p, i) => ({ name: "grid cross " + (i + 1), at: p })), v2: GRID.filter((_, i) => i !== 1 && i !== 7 && i !== 4).map((p, i) => ({ name: "grid cross " + (i + 1), at: p })) },
      order: { v1: 1, v2: 1 }, checks: [[340, 260], [660, 240], [330, 470], [680, 480], [500, 600], [120, 350]] },
    { id: "G2", short: "Moved bend", title: "Control point on a road bend that moved", tags: ["moved landmark"], warp: null, gold: 1,
      props: (() => { const P = [{ name: "road junction A", at: [150, 300] }, { name: "building corner", at: [420, 120] }, { name: "road junction B", at: [860, 200] }, { name: "road bend", at: [700, 600], off: [11, -9] }, { name: "bridge abutment", at: [250, 620] }, { name: "road junction C", at: [520, 380] }]; return { v1: P, v2: P }; })(),
      order: { v1: 1, v2: 1 }, checks: [[330, 230], [640, 260], [880, 520], [400, 520], [120, 120], [600, 660]] },
    { id: "G3", short: "Fold", title: "Folded sheet that is not a flat scan", tags: ["fold", "non-linear"], warp: [4, 5], gold: 2,
      props: { v1: [[120, 100], [880, 110], [130, 600], [870, 590], [500, 350]].map((p, i) => ({ name: "grid cross " + (i + 1), at: p })),
        v2: [120, 500, 880].flatMap((x) => [100, 350, 600].map((y) => [x, y])).map((p, i) => ({ name: "grid cross " + (i + 1), at: p })) },
      order: { v1: 1, v2: 2 }, checks: [[300, 230], [700, 240], [300, 480], [700, 480], [500, 130], [500, 600]] },
  ];
  function placed(c, v) {
    const r = rng(c.id.charCodeAt(1) * 97 + 11);  // same placements for both versions, so only acceptance and transform differ
    return c.props[v].map((p) => { const px = [+(p.at[0] + (r() * 2 - 1) * 0.6).toFixed(1), +(p.at[1] + (r() * 2 - 1) * 0.6).toFixed(1)]; const t = truth(p.at, c.warp), g = [+(t[0] + (p.off ? p.off[0] : 0)).toFixed(2), +(t[1] + (p.off ? p.off[1] : 0)).toFixed(2)]; return { ...p, px, g, err: dist(truth(px, c.warp), g) }; });
  }
  // v2's review rule: drop the point with the largest leave-one-out error while it exceeds LOO_DROP metres.
  function autoAccept(gcps, order) {
    let acc = gcps.map((_, i) => i);
    while (acc.length > nPar(order) + 1) {
      let worst = -1, wv = 0;
      for (const i of acc) { const f = fit(acc.filter((j) => j !== i).map((j) => gcps[j]), order); const e = f ? dist(f(gcps[i].px), gcps[i].g) : 0; if (e > wv) { wv = e; worst = i; } }
      if (wv > LOO_DROP) acc = acc.filter((j) => j !== worst); else break;
    }
    return acc;
  }
  function geoEval(c, gcps, acc, order) {
    const pts = acc.map((i) => gcps[i]), f = fit(pts, order);
    const rows = gcps.map((p, i) => { const on = acc.includes(i); const res = f ? dist(f(p.px), p.g) : NaN; let loo = NaN; if (on) { const h = fit(acc.filter((j) => j !== i).map((j) => gcps[j]), order); if (h) loo = dist(h(p.px), p.g); } return { ...p, i, on, res, loo, vec: f ? [p.g[0] - f(p.px)[0], p.g[1] - f(p.px)[1]] : [0, 0] }; });
    const rms = f ? Math.sqrt(rows.filter((x) => x.on).reduce((s, x) => s + x.res * x.res, 0) / pts.length) : NaN;
    const checkErr = c.checks.map((px) => (f ? dist(f(px), truth(px, c.warp)) : NaN));
    const check = Math.sqrt(checkErr.reduce((s, e) => s + e * e, 0) / checkErr.length);
    const badOn = rows.filter((x) => x.on && x.err > BAD_GCP).length, goodOn = rows.filter((x) => x.on && x.err <= BAD_GCP).length;
    const tf = order === c.gold ? 0 : 1, add = Math.max(0, nPar(c.gold) + 1 - goodOn);
    return { f, rows, rms, checkErr, check, n: pts.length, spare: pts.length - nPar(order), badOn, tf, add, edits: badOn + tf + add };
  }

  // ---------- deed sheets (feet, quadrant bearings) ----------
  function callOf(a, b) { let az = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI; if (az < 0) az += 360; return { az: Math.round(az * 3600) / 3600, d: Math.round(dist(a, b) * 100) / 100 }; }
  function fmtB(az) {
    const q = az <= 90 ? ["N", az, "E"] : az <= 180 ? ["S", 180 - az, "E"] : az <= 270 ? ["S", az - 180, "W"] : ["N", 360 - az, "W"];
    const t = Math.round(q[1] * 3600), d = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return `${q[0]} ${d}°${String(m).padStart(2, "0")}′${String(s).padStart(2, "0")}″ ${q[2]}`;
  }
  const vecOf = (c) => [c.d * Math.sin(c.az * Math.PI / 180), c.d * Math.cos(c.az * Math.PI / 180)];
  function traverse(start, calls) { const P = [start]; for (const c of calls) { const [e, n] = vecOf(c), l = P[P.length - 1]; P.push([l[0] + e, l[1] + n]); } return P; }
  function closure(calls, start) {
    const P = traverse(start || [0, 0], calls), mis = dist(P[P.length - 1], P[0]), per = calls.reduce((s, c) => s + c.d, 0);
    return { P, mis, per, ratio: mis > 0 ? per / mis : Infinity, closes: mis === 0 || per / mis >= CLOSE_RATIO, area: shoelace(P.slice(0, -1)) };
  }
  const callsOf = (V) => V.map((p, i) => callOf(p, V[(i + 1) % V.length]));
  const swap12 = (d) => { const s = d.toFixed(2); return +(s[0] + s[2] + s[1] + s.slice(3)); };
  const DEEDS = (() => {
    const A = callsOf([[0, 0], [182.4, 41.75], [205.1, -118.3], [40.25, -160.8], [-22.6, -71.15]]);
    const Btrue = callsOf([[0, 0], [150.2, 88.6], [236.9, -40.3], [96.4, -130.75]]), B = Btrue.map((c, i) => (i === 2 ? { az: c.az, d: swap12(c.d) } : c));
    const C = callsOf([[0, 0], [120.5, -30.2], [98.7, -175.4], [-35.1, -150.6]]), com = { az: 192, d: 60 };
    return [
      { id: "D1", short: "Clean deed", title: "Clean deed that closes", tags: ["clean"], calls: A, docArea: shoelace(traverse([0, 0], A).slice(0, -1)),
        out: { v1: { calls: A }, v2: { calls: A } } },
      { id: "D2", short: "No closure", title: "A call that does not close", tags: ["non-closing"], calls: B, typo: 2, docArea: shoelace(traverse([0, 0], Btrue).slice(0, -1)),
        out: { v1: { calls: B.concat([callOf(traverse([0, 0], B)[4], [0, 0])]), forceClose: true }, v2: { calls: B } } },
      { id: "D3", short: "Commencement", title: "Commencement before the point of beginning", tags: ["commencement"], calls: C, com, docArea: shoelace(traverse([0, 0], C).slice(0, -1)),
        out: { v1: { calls: [com].concat(C), fromCom: true }, v2: { calls: C } } },
    ];
  })();
  function deedText(c) {
    const ac = (a) => `${(Math.round(a / 435.6) / 100).toFixed(2)} acres (${(Math.round(a * 0.09290304 / 100) / 100).toFixed(2)} hectares)`;
    const leg = c.calls.map((k, i) => `thence ${fmtB(k.az)} ${k.d.toFixed(2)} feet${i === c.calls.length - 1 ? " to the point of beginning" : ""}`).join("; ");
    const start = c.com ? `COMMENCING at invented monument TS-9; thence ${fmtB(c.com.az)} ${c.com.d.toFixed(2)} feet to an iron pin, the POINT OF BEGINNING; ` : "BEGINNING at an iron pin, the POINT OF BEGINNING; ";
    return `Parcel 9-${c.id.slice(1)}4 of the invented Test Tract. ${start}${leg}; containing ${ac(c.docArea)}, more or less.`;
  }
  function scoreDeed(c, o) {
    const start = o.fromCom ? [-vecOf(c.com)[0], -vecOf(c.com)[1]] : [0, 0];
    const cl = closure(o.calls, start), gold = closure(c.calls), flag = o.forceClose ? true : cl.closes;
    const used = o.calls.map(() => false);
    const rows = c.calls.map((g) => { const j = o.calls.findIndex((k, i) => !used[i] && Math.abs(k.az - g.az) <= 1 / 60 && Math.abs(k.d - g.d) <= 0.05); if (j >= 0) used[j] = true; return { g, ok: j >= 0 }; });
    const extra = o.calls.filter((_, i) => !used[i]), wrong = rows.filter((x) => !x.ok).length, flagOk = flag === gold.closes;
    return { rows, extra, cl, gold, flag, flagOk, start, okCalls: rows.length - wrong, edits: wrong + extra.length + (flagOk ? 0 : 1) };
  }

  // ---------- run every version on every sheet ----------
  const CASES = [...VEC.map((c) => ({ ...c, kind: "vec" })), ...GEO.map((c) => ({ ...c, kind: "geo" })), ...DEEDS.map((c) => ({ ...c, kind: "deed" }))];
  const RES = {};
  for (const v of VERS) {
    RES[v] = {};
    CASES.forEach((c, ci) => {
      if (c.kind === "vec") { const pred = c.preds(v, rng(1000 + ci * 7 + (v === "v1" ? 0 : 3)), c.gold); RES[v][c.id] = { pred, ...scoreVec(c, pred) }; }
      else if (c.kind === "geo") { const g = placed(c, v), acc = v === "v1" ? g.map((_, i) => i) : autoAccept(g, c.order[v]); RES[v][c.id] = { gcps: g, acc, order: c.order[v], ...geoEval(c, g, acc, c.order[v]) }; }
      else RES[v][c.id] = scoreDeed(c, c.out[v]);
    });
  }
  function summary(v) {
    const R = RES[v], vr = VEC.map((c) => R[c.id]), rows = [].concat(...vr.map((x) => x.rows));
    const P = rows.filter((x) => x.g.type === "poly"), L = rows.filter((x) => x.g.type === "line");
    const geo = GEO.map((c) => R[c.id].check), dd = DEEDS.map((c) => R[c.id]);
    return { iou: P.reduce((s, x) => s + x.score, 0) / P.length, nPoly: P.length, line: L.reduce((s, x) => s + x.score, 0) / L.length, nLine: L.length,
      fp: vr.reduce((s, x) => s + x.fps.length, 0), relabel: rows.reduce((s, x) => s + x.relabel, 0), check: geo.reduce((s, x) => s + x, 0) / geo.length, pass: geo.filter((x) => x <= PASS_CHECK).length,
      calls: dd.reduce((s, x) => s + x.okCalls, 0), nCalls: DEEDS.reduce((s, c) => s + c.calls.length, 0), flags: dd.filter((x) => x.flagOk).length, edits: CASES.reduce((s, c) => s + R[c.id].edits, 0) };
  }

  // ---------- drawing ----------
  const f1 = (x) => (+x).toFixed(1), f2 = (x) => (+x).toFixed(2);
  const ptsAttr = (P) => P.map((p) => p.map(f2).join(",")).join(" ");
  function vecSvg(c, R, showGold) {
    let s = `<svg viewBox="0 0 100 70" width="100%" style="background:#fbf8ef;border:1px solid var(--line);border-radius:8px" role="img" aria-label="Synthetic ${esc(c.sheet)} with the model's tracing">`;
    for (const g of c.gold) if (g.type === "poly") s += `<polygon points="${ptsAttr(g.pts)}" fill="${g.fill}" stroke="#6b6254" stroke-width="0.25"/>`;
    for (const g of c.gold) if (g.type === "line") s += `<polyline points="${ptsAttr(g.pts)}" fill="none" stroke="${g.color}" stroke-width="0.7" stroke-dasharray="${g.dash}"/>`;
    for (const g of c.gold) if (g.type === "poly") { const cx = g.pts.reduce((a, p) => a + p[0], 0) / g.pts.length, cy = g.pts.reduce((a, p) => a + p[1], 0) / g.pts.length; s += `<text x="${f1(cx)}" y="${f1(cy)}" font-size="2.6" text-anchor="middle" fill="#3d382f">${esc(g.cls)}</text>`; }
    if (c.legend) { s += `<rect x="74" y="6" width="22" height="30" fill="#fff" stroke="#6b6254" stroke-width="0.3"/><text x="76" y="10" font-size="2.4" fill="#3d382f">LEGEND</text>`; c.legend.forEach(([n, col, y]) => (s += `<rect x="78" y="${y}" width="8" height="6" fill="${col}" stroke="#6b6254" stroke-width="0.2"/><text x="87.5" y="${y + 4}" font-size="2.2" fill="#3d382f">${n}</text>`)); }
    if (c.stain) s += `<circle cx="${c.stain[0]}" cy="${c.stain[1]}" r="${c.stain[2]}" fill="#8b5a2b" fill-opacity="0.28"/><circle cx="${c.stain[0]}" cy="${c.stain[1]}" r="${c.stain[2]}" fill="none" stroke="#7a4a1f" stroke-opacity="0.5" stroke-width="0.6"/>`;
    if (showGold) for (const g of c.gold) s += g.type === "poly" ? `<polygon points="${ptsAttr(g.pts)}" fill="none" stroke="#1f7a4d" stroke-width="0.45" stroke-dasharray="1 0.7"/>` : `<polyline points="${ptsAttr(g.pts)}" fill="none" stroke="#1f7a4d" stroke-width="0.45" stroke-dasharray="1 0.7"/>`;
    for (const p of R.pred) { const fp = R.fps.includes(p); s += p.type === "poly" ? `<polygon points="${ptsAttr(p.pts)}" fill="${fp ? "#b3261e" : "#2f5bea"}" fill-opacity="0.12" stroke="${fp ? "#b3261e" : "#2f5bea"}" stroke-width="0.5"/>` : `<polyline points="${ptsAttr(p.pts)}" fill="none" stroke="${fp ? "#b3261e" : "#2f5bea"}" stroke-width="0.5"/>`; for (const q of p.pts) s += `<circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="0.45" fill="#2f5bea"/>`; }
    for (const x of R.rows) { for (const q of x.badPts || []) s += `<circle cx="${f2(q[0])}" cy="${f2(q[1])}" r="1.3" fill="none" stroke="#b3261e" stroke-width="0.4"/>`; for (const q of x.gapPts || []) s += `<rect x="${f2(q[0] - 1)}" y="${f2(q[1] - 1)}" width="2" height="2" fill="none" stroke="#c08a2c" stroke-width="0.4"/>`; }
    return s + "</svg>";
  }
  function geoSvg(c, E) {
    let s = `<svg viewBox="0 0 1000 700" width="100%" style="background:#fbf8ef;border:1px solid var(--line);border-radius:8px" role="img" aria-label="Synthetic scanned sheet with control points and residual arrows">`;
    for (let x = 100; x < 1000; x += 100) for (let y = 70; y < 700; y += 70) s += `<path d="M${x - 6},${y}h12M${x},${y - 6}v12" stroke="#b9b2a3" stroke-width="1.4"/>`;
    s += `<path d="M0,300 L150,300 L420,250 L520,380 L700,600 L1000,640" fill="none" stroke="#c9a46b" stroke-width="9"/><path d="M520,380 L860,200 L1000,190" fill="none" stroke="#c9a46b" stroke-width="7"/><path d="M60,700 C200,600 260,640 250,620 C320,520 300,420 380,340" fill="none" stroke="#7fa7c9" stroke-width="6"/>`;
    s += [[400, 100, 40, 20], [600, 470, 30, 30], [820, 380, 50, 26]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#d4cfc4" stroke="#8d8676"/>`).join("");
    if (c.warp) s += `<path d="M500,0 L500,700" stroke="#8d8676" stroke-width="2" stroke-dasharray="8 6"/><text x="508" y="24" font-size="18" fill="#6b6254">fold</text>`;
    for (const px of c.checks) s += `<rect x="${px[0] - 7}" y="${px[1] - 7}" width="14" height="14" fill="none" stroke="#1f7a4d" stroke-width="2.5"/>`;
    for (const x of E.rows) {
      const col = x.on ? (x.err > BAD_GCP ? "#b3261e" : "#2f5bea") : "#9aa0ad", k = 10 / G0.s;
      if (x.on && E.f) s += `<line x1="${x.px[0]}" y1="${x.px[1]}" x2="${f1(x.px[0] + x.vec[0] * k)}" y2="${f1(x.px[1] - x.vec[1] * k)}" stroke="#b3261e" stroke-width="3"/>`;
      s += `<circle cx="${x.px[0]}" cy="${x.px[1]}" r="11" fill="${col}" fill-opacity="${x.on ? 0.85 : 0.35}"/><text x="${x.px[0]}" y="${x.px[1] + 5}" font-size="14" text-anchor="middle" fill="#fff">${x.i + 1}</text>`;
    }
    return s + "</svg>";
  }
  function deedSvg(c, D) {
    const G = closure(c.calls).P, P = D.cl.P, all = G.concat(P), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), sc = Math.min(360 / (x1 - x0), 240 / (y1 - y0));
    const X = (p) => f1(20 + (p[0] - x0) * sc), Y = (p) => f1(20 + (y1 - p[1]) * sc), pa = (Q) => Q.map((p) => `${X(p)},${Y(p)}`).join(" ");
    let s = `<svg viewBox="0 0 400 ${Math.ceil(40 + (y1 - y0) * sc)}" width="100%" style="background:#fbf8ef;border:1px solid var(--line);border-radius:8px" role="img" aria-label="Plotted deed calls">`;
    s += `<polygon points="${pa(G.slice(0, -1))}" fill="#1f7a4d" fill-opacity="0.08" stroke="#1f7a4d" stroke-width="1.5" stroke-dasharray="5 4"/>`;
    s += `<polyline points="${pa(P)}" fill="none" stroke="#2f5bea" stroke-width="2"/>`;
    P.forEach((p, i) => (s += `<circle cx="${X(p)}" cy="${Y(p)}" r="3" fill="#2f5bea"/>${i < P.length - 1 ? `<text x="${+X(p) + 5}" y="${+Y(p) - 5}" font-size="11" fill="#2f5bea">${i + 1}</text>` : ""}`));
    if (D.cl.mis > 0.5) s += `<line x1="${X(P[P.length - 1])}" y1="${Y(P[P.length - 1])}" x2="${X(P[0])}" y2="${Y(P[0])}" stroke="#b3261e" stroke-width="2" stroke-dasharray="3 3"/>`;
    s += `<circle cx="${X([0, 0])}" cy="${Y([0, 0])}" r="6" fill="none" stroke="#17181c" stroke-width="2"/><text x="${+X([0, 0]) + 8}" y="${+Y([0, 0]) + 14}" font-size="11">POB</text>`;
    if (c.com) { const C = [-vecOf(c.com)[0], -vecOf(c.com)[1]]; s += `<rect x="${+X(C) - 5}" y="${+Y(C) - 5}" width="10" height="10" fill="none" stroke="#c08a2c" stroke-width="2"/><text x="${+X(C) + 8}" y="${+Y(C) + 4}" font-size="11" fill="#8a5a00">TS-9 (commencement)</text>`; }
    return s + "</svg>";
  }

  // ---------- UI ----------
  let ver = "v2", cur = "V2", showGold = true; const review = {};
  const pill = (ok, a, b) => `<span class="pill ${ok ? "good" : "bad"}">${ok ? a : b}</span>`;
  function renderSummary() {
    const S = { v1: summary("v1"), v2: summary("v2") };
    const line = (lab, k, fmt, better) => `<tr><td>${lab}</td>${VERS.map((v) => { const a = S.v1[k], b = S[v][k]; const cls = v === "v2" && a !== b ? ((better === "hi" ? b > a : b < a) ? "good" : "bad") : ""; return `<td class="mono">${cls ? `<span class="pill ${cls}">${fmt(S[v])}</span>` : fmt(S[v])}</td>`; }).join("")}</tr>`;
    const reg = CASES.filter((c) => RES.v2[c.id].edits > RES.v1[c.id].edits), fix = CASES.filter((c) => RES.v2[c.id].edits < RES.v1[c.id].edits);
    document.getElementById("bnt-sum").innerHTML = `<div class="grid2"><div class="tablewrap"><table><tr><th>Release report</th><th>Model v1</th><th>Model v2</th></tr>
      ${line(`Vectorizer: mean IoU, ${S.v1.nPoly} hand-marked polygons`, "iou", (s) => f2(s.iou), "hi")}
      ${line(`Vectorizer: line length covered, ${S.v1.nLine} lines`, "line", (s) => (100 * s.line).toFixed(1) + "%", "hi")}
      ${line("Vectorizer: false features (legend, stain)", "fp", (s) => s.fp, "lo")}
      ${line("Vectorizer: features with the wrong class", "relabel", (s) => s.relabel, "lo")}
      ${line(`Georeferencer: mean check point RMSE (m), ${GEO.length} sheets`, "check", (s) => f2(s.check), "lo")}
      ${line(`Georeferencer: sheets within ${PASS_CHECK.toFixed(1)} m at check points`, "pass", (s) => `${s.pass}/${GEO.length}`, "hi")}
      ${line("Deed digitizer: calls read correctly", "calls", (s) => `${s.calls}/${s.nCalls}`, "hi")}
      ${line("Deed digitizer: closure flag right", "flags", (s) => `${s.flags}/${DEEDS.length}`, "hi")}
      ${line("Reviewer edits, all 11 sheets", "edits", (s) => s.edits, "lo")}</table></div>
      <div class="card"><div class="label">Reviewer edits per sheet</div>${CASES.map((c) => { const a = RES.v1[c.id].edits, b = RES.v2[c.id].edits, m = Math.max(1, ...CASES.map((k) => Math.max(RES.v1[k.id].edits, RES.v2[k.id].edits))); return `<div class="row small" style="gap:6px;margin:3px 0;flex-wrap:nowrap"><span class="mono" style="width:26px">${c.id}</span><div style="flex:1"><div class="bar" style="height:6px;margin:1px 0"><span style="width:${(100 * a) / m}%;background:#9aa0ad"></span></div><div class="bar" style="height:6px;margin:1px 0"><span style="width:${(100 * b) / m}%;background:${b > a ? "var(--bad)" : "var(--accent)"}"></span></div></div><span class="mono" style="width:46px;text-align:right">${a} → ${b}</span></div>`; }).join("")}
      <div class="note" style="margin-top:8px">Grey: v1. Blue: v2. Red: v2 needs more edits than v1.<br>Fixed by v2: ${fix.map((c) => c.id).join(", ") || "none"}. <b>Regressed in v2: ${reg.map((c) => `${c.id} (${esc(c.title.toLowerCase())})`).join(", ") || "none"}</b>.</div></div></div>`;
  }
  function tabs() {
    document.getElementById("bnt-ver").innerHTML = VERS.map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">Model ${v}</button>`).join("");
    const grp = (lab, kind) => `<div class="tabs" style="align-items:center;margin:4px 0"><span class="label" style="margin:0;width:130px">${lab}</span>${CASES.filter((c) => c.kind === kind).map((c) => `<button data-c="${c.id}" class="${c.id === cur ? "on" : ""}" title="${esc(c.title)}">${c.id} ${esc(c.short)}</button>`).join("")}</div>`;
    document.getElementById("bnt-cases").innerHTML = grp("AI Vectorizer", "vec") + grp("AI Georeferencer", "geo") + grp("Deed Digitizer", "deed");
  }
  const edPill = (e) => `<span class="pill ${e ? "warn" : "good"}">${e} reviewer edit${e === 1 ? "" : "s"}</span>`;
  function renderVec(c) {
    const R = RES[ver][c.id];
    document.getElementById("bnt-sheet").innerHTML = `${vecSvg(c, R, showGold)}<div class="note small" style="margin-top:6px">Blue: model ${ver} tracing. Dashed green: hand-marked answer. Red circle: vertex off the true boundary by more than ${TOL} unit. Amber square: true vertex the tracing misses. Red fill: false feature.</div><label class="small"><input type="checkbox" id="bnt-gold" ${showGold ? "checked" : ""}> show hand-marked answer</label>`;
    document.getElementById("bnt-detail").innerHTML = `<div class="label">${esc(c.sheet)} · ${c.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div><h3>${esc(c.title)}</h3>
      <div class="tablewrap"><table><tr><th>Hand-marked feature</th><th>IoU / covered</th><th>Edits</th></tr>${R.rows.map((x) => `<tr><td>${esc(x.g.cls)} <span class="note">${x.g.type === "poly" ? "polygon" : "line"}, ${x.g.pts.length} vertices</span></td><td class="mono">${x.missed ? `<span class="pill bad">missed</span>${x.bestAny ? ` <span class="note">best IoU ${f2(x.bestAny)} &lt; ${MATCH_IOU}</span>` : ""}` : x.g.type === "poly" ? f2(x.score) : (100 * x.score).toFixed(1) + "%"}</td><td class="small">${x.e ? [x.trace && `trace ${x.trace} vertices by hand`, x.moves && `move ${x.moves}`, x.adds && `add ${x.adds}`, x.joins && `join ${x.joins} break${x.joins > 1 ? "s" : ""}`, x.relabel && `relabel ${x.relabel}`].filter(Boolean).join(", ") : "none"}</td></tr>`).join("")}
      ${R.fps.map((p) => `<tr><td><span class="pill bad">false feature</span> ${p.type} labelled ${esc(p.cls)}</td><td></td><td class="small">delete 1</td></tr>`).join("")}</table></div>
      <p style="margin-top:10px">${edPill(R.edits)} <span class="note">Matched when IoU ≥ ${MATCH_IOU} (polygons) or when at least 80% of a traced line lies within ${TOL} unit of a true line. An edit is one vertex move, add, join, relabel or delete; a missed feature costs one edit per vertex traced by hand.</span></p>`;
  }
  function renderGeo(c) {
    const key = c.id + ver, R = RES[ver][c.id], st = review[key] || { acc: R.acc.slice(), order: R.order }, E = geoEval(c, R.gcps, st.acc, st.order);
    const changed = R.gcps.filter((_, i) => R.acc.includes(i) !== st.acc.includes(i)).length + (st.order !== R.order ? 1 : 0);
    document.getElementById("bnt-sheet").innerHTML = `${geoSvg(c, E)}<div class="note small" style="margin-top:6px">Circles: control points model ${ver} placed (blue accepted, red accepted but more than ${BAD_GCP} m wrong, grey rejected). Red arrows: residuals, drawn 10× longer. Green squares: hand-marked check points the model never sees. Grid: invented local grid, origin E ${G0.E0} m, N ${G0.N0} m.</div>`;
    document.getElementById("bnt-detail").innerHTML = `<div class="label">AI Georeferencer · ${c.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div><h3>${esc(c.title)}</h3>
      <div class="row small" style="margin-bottom:8px"><label>Transform <select id="bnt-tf" style="width:auto"><option value="1"${st.order === 1 ? " selected" : ""}>Affine (6 parameters)</option><option value="2"${st.order === 2 ? " selected" : ""}>Polynomial 2 (12 parameters)</option></select></label><button class="btn small ghost" id="bnt-reset">Reset to model ${ver}</button></div>
      <div class="tablewrap"><table><tr><th>Accept</th><th>#</th><th>Landmark</th><th>Pixel</th><th>Grid E, N (m)</th><th>Residual (m)</th><th>Leave-one-out (m)</th></tr>${E.rows.map((x) => `<tr><td><input type="checkbox" data-g="${x.i}" ${x.on ? "checked" : ""}></td><td>${x.i + 1}</td><td class="small">${esc(x.name)}${x.err > BAD_GCP ? ' <span class="pill bad">hand-marked: landmark moved</span>' : ""}</td><td class="mono small">${f1(x.px[0])}, ${f1(x.px[1])}</td><td class="mono small">${f2(x.g[0])}, ${f2(x.g[1])}</td><td class="mono">${isNaN(x.res) ? "n/a" : f2(x.res)}</td><td class="mono">${isNaN(x.loo) ? "n/a" : f2(x.loo)}</td></tr>`).join("")}</table></div>
      <div class="grid3" style="margin-top:10px"><div class="card"><div class="label">RMS residual</div><div class="stat">${isNaN(E.rms) ? "n/a" : f2(E.rms)}<small> m</small></div><div class="note">${E.f ? `${E.n} points, ${E.spare} spare` : `needs at least ${nPar(st.order)} points`}${E.f && E.spare === 0 ? '. <b>Zero spare points: RMS is 0 by construction.</b>' : ""}</div></div>
      <div class="card"><div class="label">Check point RMSE</div><div class="stat">${isNaN(E.check) ? "n/a" : f2(E.check)}<small> m</small></div>${isNaN(E.check) ? "" : pill(E.check <= PASS_CHECK, "within " + PASS_CHECK.toFixed(1) + " m", "over " + PASS_CHECK.toFixed(1) + " m")}</div>
      <div class="card"><div class="label">Model ${ver} as shipped</div>${edPill(R.edits)}<div class="note">${[R.badOn && `reject ${R.badOn} bad point${R.badOn > 1 ? "s" : ""}`, R.tf && "switch transform", R.add && `place ${R.add} more point${R.add > 1 ? "s" : ""}`].filter(Boolean).join(", ") || "accept as placed"}</div></div></div>
      <p class="note" style="margin-top:8px">${changed ? `Your review differs from model ${ver} in ${changed} place${changed > 1 ? "s" : ""}. ` : ""}Tick or untick points, or switch the transform, to refit. A sheet passes when check point RMSE is at most ${PASS_CHECK.toFixed(1)} m (2 px at ${G0.s} m/px). The hand-marked answer for this sheet: ${c.gold === 1 ? "affine" : "polynomial 2"}, at least ${nPar(c.gold) + 1} good points.</p>`;
  }
  function renderDeed(c) {
    const D = RES[ver][c.id], o = c.out[ver], ha = (a) => `${f2(a / 10000 * 0.09290304)} ha (${f2(a / 43560)} ac)`;
    const txt = esc(deedText(c)).replace(c.typo !== undefined ? `${c.calls[c.typo].d.toFixed(2)} feet` : "\u0000", (m) => `<mark>${m}</mark>`);
    document.getElementById("bnt-sheet").innerHTML = `${deedSvg(c, D)}<div class="note small" style="margin-top:6px">Dashed green: the parcel the deed's calls describe. Blue: model ${ver} plot, starting where the model put the point of beginning. Red dashed: distance to close.</div><div class="card small" style="margin-top:10px"><div class="label">Legal description (invented)</div>${txt}</div>`;
    document.getElementById("bnt-detail").innerHTML = `<div class="label">Deed Digitizer · ${c.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div><h3>${esc(c.title)}</h3>
      <div class="tablewrap"><table><tr><th>#</th><th>Model ${ver} call</th><th>Distance (ft)</th><th></th></tr>${o.calls.map((k, i) => { const ok = !D.extra.includes(k); return `<tr><td>${i + 1}</td><td class="mono">${fmtB(k.az)}</td><td class="mono">${k.d.toFixed(2)}</td><td>${ok ? '<span class="pill good">in deed</span>' : `<span class="pill bad">${o.fromCom && i === 0 ? "commencement leg, not a boundary" : "not in deed"}</span>`}</td></tr>`; }).join("")}</table></div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th></th><th>Model ${ver}</th><th>Hand-marked</th></tr>
      <tr><td>Number of vertices</td><td class="mono">${o.calls.length}</td><td class="mono">${c.calls.length}</td></tr>
      <tr><td>Distance to close</td><td class="mono">${f2(D.cl.mis)} ft (${f2(D.cl.mis * 0.3048)} m)</td><td class="mono">${f2(D.gold.mis)} ft (${f2(D.gold.mis * 0.3048)} m)</td></tr>
      <tr><td>Precision ratio</td><td class="mono">${isFinite(D.cl.ratio) ? "1:" + Math.round(D.cl.ratio).toLocaleString("en-US") : "exact"}</td><td class="mono">${isFinite(D.gold.ratio) ? "1:" + Math.round(D.gold.ratio).toLocaleString("en-US") : "exact"}</td></tr>
      <tr><td>Flag</td><td>${D.flag ? "closes" : "does not close"} ${pill(D.flagOk, "right", "wrong")}</td><td>${D.gold.closes ? "closes" : "does not close"}</td></tr>
      <tr><td>Document area</td><td colspan="2" class="mono">${ha(c.docArea)}</td></tr>
      <tr><td>Generated area</td><td class="mono">${ha(D.cl.area)} <span class="note">${(100 * (D.cl.area / c.docArea - 1)).toFixed(1)}%</span></td><td class="mono">${ha(D.gold.area)} <span class="note">${(100 * (D.gold.area / c.docArea - 1)).toFixed(1)}%</span></td></tr></table></div>
      <p style="margin-top:10px">${edPill(D.edits)} <span class="note">${D.okCalls}/${c.calls.length} calls read within 1′ and 0.05 ft${D.extra.length ? `, ${D.extra.length} extra to delete` : ""}${D.flagOk ? "" : ", closure flag to correct"}. A deed counts as closing at 1:${CLOSE_RATIO.toLocaleString("en-US")} or better, a test-set setting, not a survey standard. A plot is for checking calls only; boundaries are a surveyor's call.</span></p>`;
  }
  function render() {
    tabs(); const c = CASES.find((x) => x.id === cur);
    (c.kind === "vec" ? renderVec : c.kind === "geo" ? renderGeo : renderDeed)(c);
  }
  window.addEventListener("DOMContentLoaded", () => {
    renderSummary(); render();
    document.getElementById("bnt-ver").onclick = (e) => { const b = e.target.closest("button[data-v]"); if (b) { ver = b.getAttribute("data-v"); render(); } };
    document.getElementById("bnt-cases").onclick = (e) => { const b = e.target.closest("button[data-c]"); if (b) { cur = b.getAttribute("data-c"); render(); } };
    const det = document.getElementById("bnt-detail"), sh = document.getElementById("bnt-sheet");
    sh.onchange = (e) => { if (e.target.id === "bnt-gold") { showGold = e.target.checked; render(); } };
    det.onchange = (e) => {
      const c = CASES.find((x) => x.id === cur); if (c.kind !== "geo") return; const key = c.id + ver, R = RES[ver][c.id];
      const st = review[key] = review[key] || { acc: R.acc.slice(), order: R.order };
      if (e.target.id === "bnt-tf") st.order = +e.target.value;
      const g = e.target.getAttribute("data-g"); if (g !== null) { const i = +g; st.acc = e.target.checked ? st.acc.concat([i]).sort((a, b) => a - b) : st.acc.filter((j) => j !== i); }
      render();
    };
    det.onclick = (e) => { if (e.target.id === "bnt-reset") { delete review[cur + ver]; render(); } };
  });
})();
