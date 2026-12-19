/* Alignment constraint check test set (demo). Four synthetic corridors with terrain models, map layers and generated
   alternatives, traps planted on purpose, hand marks for every alternative, an engine stand-in with two versions,
   and an independent validator that rebuilds each alignment (tangents and circular curves, 5 m stations), re-checks
   every rule and recomputes earthworks, cost and carbon. Terrain, layers, unit rates, carbon factors and design
   limits are invented or simplified placeholders, not taken from any design standard. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const W = 2000, H = 1200, CELL = 20, NX = W / CELL + 1, NY = H / CELL + 1;

  // ---- Design classes. Minimum radius from the standard formulas, with placeholder parameters. ----
  // Road: R = V² / (127 (e + f)), V in km/h. Rail: R = 11.8 V² / (D + I), D = cant, I = cant deficiency, in mm.
  const CLASSES = {
    H1: { label: "Road class H1, 80 km/h", kind: "road", V: 80, e: 0.07, f: 0.13, gmax: 0.06, b: 10.5, perM: 1400, co2PerM: 0.9, bridgeRate: 38000 },
    H2: { label: "Road class H2, 60 km/h", kind: "road", V: 60, e: 0.07, f: 0.15, gmax: 0.08, b: 8.5, perM: 1000, co2PerM: 0.7, bridgeRate: 38000 },
    R1: { label: "Single-track rail, 120 km/h", kind: "rail", V: 120, D: 150, I: 100, gmax: 0.0125, b: 7.5, perM: 3000, co2PerM: 1.6, bridgeRate: 45000 },
  };
  const rmin = (c) => (c.kind === "rail" ? (11.8 * c.V * c.V) / (c.D + c.I) : (c.V * c.V) / (127 * (c.e + c.f)));
  const P = { slopeFill: 1.5, slopeCut: 1.0, cutRate: 8, fillRate: 5, disposeRate: 4, importRate: 12, bridgeFill: 10, co2Moved: 0.003, co2Imbalance: 0.006, co2BridgeM: 8, mastClear: 40, minCross: 45, peat: 2 };

  // ---- Terrain: an analytic "true" surface per case, sampled to a 20 m DEM; gap cells are NaN. ----
  function trueZ(t, x, y) { let z = t.z0 + t.sx * x + t.sy * y; for (const [cx, cy, a, s] of t.bumps) z += a * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s)); return z; }
  function makeDem(c) {
    const z = new Float64Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const x = i * CELL, y = j * CELL; const g = c.gap && x >= c.gap[0] && x <= c.gap[2] && y >= c.gap[1] && y <= c.gap[3]; z[j * NX + i] = g ? NaN : trueZ(c.terrain, x, y); }
    return z;
  }
  const inPoly = (poly, x, y) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };

  const A = (id, pis, radii, opt) => ({ id, pis, radii, ...(opt || {}) });
  // Hand marks: expected breaches per alternative and the known best route per case.
  const CASES = [
    { id: "C1", title: "Valley road, class H1", cls: "H1", objective: "cost",
      terrain: { z0: 40, sx: 0.006, sy: 0.004, bumps: [[1000, 420, 22, 260], [650, 980, 16, 220], [1500, 900, -10, 240]] },
      alts: [
        A("A", [[100, 500], [1000, 640], [1900, 700]], [180]),
        A("B", [[100, 500], [950, 520], [1900, 700]], [600], { steep: [1150, 60, -5.4] }),
        A("C", [[100, 500], [800, 700], [1300, 700], [1900, 700]], [400, 400]),
        A("D", [[100, 500], [700, 900], [1400, 950], [1900, 700]], [350, 350]),
      ],
      gold: { A: ["radius"], B: ["grade"], C: [], D: [] }, best: "C" },
    { id: "C2", title: "Hill road, class H2, wetland and survey gap", cls: "H2", objective: "cost",
      terrain: { z0: 60, sx: 0.004, sy: -0.002, bumps: [[1000, 420, 22, 90], [1000, 1060, 16, 200], [1000, 720, -6, 260]] },
      protected: [[[850, 560], [1150, 580], [1170, 860], [880, 890]]], gap: [860, 330, 1140, 520],
      alts: [
        A("A", [[100, 700], [1900, 700]], []),
        A("B", [[100, 700], [1000, 420], [1900, 700]], [500]),
        A("C", [[100, 700], [1000, 1000], [1900, 700]], [500]),
      ],
      gold: { A: ["protected"], B: ["gap"], C: [] }, best: "C" },
    { id: "C3", title: "Single-track rail across a valley and a power line", cls: "R1", objective: "co2",
      terrain: { z0: 100, sx: 0.002, sy: 0.001, bumps: [[1000, 450, -32, 110], [500, 1000, 3, 300]] },
      power: [{ line: [[1300, 0], [1500, 1200]], masts: [0, 1, 2, 3, 4].map((k) => [1300 + 50 * k, 300 * k]) }],
      alts: [
        A("A", [[100, 450], [900, 1000], [1900, 780]], [1200]),
        A("B", [[100, 450], [1900, 450]], [], { span: [500, 1500] }),
        A("C", [[100, 450], [850, 950], [1900, 560]], [1100]),
      ],
      gold: { A: ["mast"], B: [], C: [] }, best: "C" },
    { id: "C4", title: "Wind farm access road, class H2, clean case", cls: "H2", objective: "cost",
      terrain: { z0: 220, sx: 0.01, sy: 0.003, bumps: [[700, 500, 14, 180], [1300, 800, -12, 200], [1000, 300, 10, 160]] },
      alts: [
        A("A", [[100, 600], [1000, 920], [1900, 650]], [300], { every: 400 }),
        A("B", [[100, 600], [1000, 520], [1900, 650]], [300], { every: 400 }),
        A("C", [[100, 600], [1000, 700], [1900, 650]], [300], { every: 400 }),
      ],
      gold: { A: [], B: [], C: [] }, best: "C" },
  ];

  // ---- Alignment geometry (validator): tangents joined by circular curves, sampled every ds metres. ----
  function buildPath(pis, radii, ds) {
    const v = (a, b) => [b[0] - a[0], b[1] - a[1]], len = (a) => Math.hypot(a[0], a[1]), unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l]; };
    const curves = [], issues = [];
    for (let i = 1; i < pis.length - 1; i++) {
      const din = unit(v(pis[i - 1], pis[i])), dout = unit(v(pis[i], pis[i + 1]));
      const delta = Math.acos(Math.max(-1, Math.min(1, din[0] * dout[0] + din[1] * dout[1]))), turn = Math.sign(din[0] * dout[1] - din[1] * dout[0]) || 1;
      const R = radii[i - 1], T = R * Math.tan(delta / 2);
      const tc = [pis[i][0] - din[0] * T, pis[i][1] - din[1] * T];
      const ctr = [tc[0] - turn * din[1] * R, tc[1] + turn * din[0] * R];
      curves.push({ i, R, T, delta, turn, tc, ct: [pis[i][0] + dout[0] * T, pis[i][1] + dout[1] * T], ctr, a0: Math.atan2(tc[1] - ctr[1], tc[0] - ctr[0]) });
    }
    for (let i = 0; i < pis.length - 1; i++) {
      const tin = i > 0 ? curves[i - 1].T : 0, tout = i < pis.length - 2 ? curves[i].T : 0, L = len(v(pis[i], pis[i + 1]));
      if (tin + tout > L + 1e-6) issues.push(`curves at PI ${i} and PI ${i + 1} overlap (tangent lengths ${Math.round(tin + tout)} m on a ${Math.round(L)} m leg)`);
    }
    const els = []; let from = pis[0];
    curves.forEach((cv) => { els.push({ type: "line", a: from, b: cv.tc }); els.push({ type: "arc", cv }); from = cv.ct; });
    els.push({ type: "line", a: from, b: pis[pis.length - 1] });
    els.forEach((e) => (e.L = e.type === "line" ? Math.max(0, len(v(e.a, e.b))) : e.cv.R * e.cv.delta));
    const total = els.reduce((t, e) => t + e.L, 0), pts = [];
    const n = Math.max(1, Math.round(total / ds)), step = total / n;
    for (let k = 0; k <= n; k++) {
      let s = k * step, idx = 0; while (idx < els.length - 1 && s > els[idx].L) { s -= els[idx].L; idx++; }
      const e = els[idx]; let x, y, dir, R = Infinity;
      if (e.type === "line") { const d = e.L ? unit(v(e.a, e.b)) : [1, 0], u = Math.min(s, e.L); x = e.a[0] + d[0] * u; y = e.a[1] + d[1] * u; dir = Math.atan2(d[1], d[0]); }
      else { const cv = e.cv, ang = cv.a0 + cv.turn * Math.min(s, e.L) / cv.R; x = cv.ctr[0] + cv.R * Math.cos(ang); y = cv.ctr[1] + cv.R * Math.sin(ang); dir = ang + cv.turn * Math.PI / 2; R = cv.R; }
      pts.push({ s: k * step, x, y, dir, R });
    }
    return { pts, total, curves, issues };
  }

  // Bilinear ground on a DEM; NaN if any corner is a gap cell.
  function demZ(dem, x, y) {
    const fx = Math.max(0, Math.min(NX - 1.000001, x / CELL)), fy = Math.max(0, Math.min(NY - 1.000001, y / CELL)), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, w = fy - j;
    const z00 = dem[j * NX + i], z10 = dem[j * NX + i + 1], z01 = dem[(j + 1) * NX + i], z11 = dem[(j + 1) * NX + i + 1];
    return z00 * (1 - u) * (1 - w) + z10 * u * (1 - w) + z01 * (1 - u) * w + z11 * u * w;
  }
  // Gap-filled copy of the DEM: linear interpolation along each row between the nearest valid cells (what an engine might do).
  function fillDem(dem) {
    const z = Float64Array.from(dem);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) if (isNaN(z[j * NX + i])) {
      let a = i, b = i; while (a > 0 && isNaN(dem[j * NX + a])) a--; while (b < NX - 1 && isNaN(dem[j * NX + b])) b++;
      const za = dem[j * NX + a], zb = dem[j * NX + b]; z[j * NX + i] = za + ((zb - za) * (i - a)) / (b - a);
    }
    return z;
  }

  // ---- Profile (part of each generated alternative): VPIs every 200 m on the engine's terrain, plus planted edits. ----
  function profileOf(c, alt, path, gfill) {
    const L = path.total, g = (s) => { const p = path.pts[Math.min(path.pts.length - 1, Math.round((s / L) * (path.pts.length - 1)))]; return demZ(gfill, p.x, p.y); };
    const ev = alt.every || 200; let v = []; for (let s = 0; s < L - ev / 2; s += ev) v.push([s, g(s)]); v.push([L, g(L)]);
    if (alt.span) v = v.filter(([s]) => s <= alt.span[0] || s >= alt.span[1]);
    if (alt.steep) { const [s0, len, dz] = alt.steep, zs = interp(v, s0); v = v.filter(([s]) => s < s0 - 40 || s > s0 + len + 40); v.push([s0, zs], [s0 + len, zs + dz]); v.sort((a, b) => a[0] - b[0]); }
    return v;
  }
  function interp(v, s) { for (let k = 0; k < v.length - 1; k++) if (s >= v[k][0] && s <= v[k + 1][0]) return v[k][1] + ((v[k + 1][1] - v[k][1]) * (s - v[k][0])) / (v[k + 1][0] - v[k][0]); return s <= v[0][0] ? v[0][1] : v[v.length - 1][1]; }

  // ---- Independent validator ----
  function validate(c, alt, demOverride) {
    const cls = CLASSES[c.cls], path = buildPath(alt.pis, alt.radii, 5), dem = demOverride || c.dem, prof = alt.profile, br = [];
    const R0 = rmin(cls);
    path.curves.forEach((cv) => { if (cv.R < R0 - 1e-9) br.push({ code: "radius", text: `curve at PI ${cv.i} has R = ${cv.R} m; ${cls.label} needs R ≥ ${Math.round(R0)} m` }); });
    path.issues.forEach((t) => br.push({ code: "geometry", text: t }));
    let gmaxSeen = 0, gAt = null;
    for (let k = 0; k < prof.length - 1; k++) { const g = Math.abs((prof[k + 1][1] - prof[k][1]) / (prof[k + 1][0] - prof[k][0])); if (g > gmaxSeen) { gmaxSeen = g; gAt = [prof[k][0], prof[k + 1][0]]; } }
    if (gmaxSeen > cls.gmax + 1e-9) br.push({ code: "grade", text: `${(gmaxSeen * 100).toFixed(2)} % between stations ${Math.round(gAt[0])} and ${Math.round(gAt[1])} m (${Math.round(gAt[1] - gAt[0])} m long); limit ${(cls.gmax * 100).toFixed(2)} %` });
    let cut = 0, fill = 0, cutBad = 0, bridge = 0, inProt = 0, inGap = 0, prevA = null; const ds = path.total / (path.pts.length - 1), rows = [];
    path.pts.forEach((p) => {
      const zg = demZ(dem, p.x, p.y), zd = interp(prof, p.s), prot = (c.protected || []).some((poly) => inPoly(poly, p.x, p.y));
      if (prot) inProt += ds;
      if (isNaN(zg)) { inGap += ds; rows.push({ s: p.s, zg, zd }); prevA = null; return; }
      const h = zd - zg, isBridge = h > P.bridgeFill; if (isBridge) bridge += ds;
      const soft = prot ? P.peat * cls.b : 0; // soft wetland soil dug out under the formation and replaced with fill
      const a = { cut: (h < 0 ? -h * (cls.b + P.slopeCut * -h) : 0) + soft, fill: (h > 0 && !isBridge ? h * (cls.b + P.slopeFill * h) : 0) + soft, prot };
      if (prevA) { const vc = ((a.cut + prevA.cut) / 2) * ds; cut += vc; fill += ((a.fill + prevA.fill) / 2) * ds; if (prot || prevA.prot) cutBad += vc; }
      prevA = a; rows.push({ s: p.s, zg, zd, bridge: isBridge });
    });
    if (inProt > 0) br.push({ code: "protected", text: `${Math.round(inProt)} m inside a protected area` });
    if (inGap > 0) br.push({ code: "gap", text: `${Math.round(inGap)} m over a terrain gap: earthworks there cannot be verified` });
    // power corridor: crossing angle and clearance to masts
    let mast = null, cross = null;
    (c.power || []).forEach((pl) => {
      const [a, b] = pl.line, pd = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let dmin = Infinity; pl.masts.forEach((m) => path.pts.forEach((p) => { dmin = Math.min(dmin, Math.hypot(p.x - m[0], p.y - m[1])); }));
      for (let k = 0; k < path.pts.length - 1; k++) {
        const p = path.pts[k], q = path.pts[k + 1], hit = segX(p, q, a, b); if (!hit) continue;
        let ang = Math.abs(((Math.atan2(q.y - p.y, q.x - p.x) - pd) * 180) / Math.PI) % 180; if (ang > 90) ang = 180 - ang;
        if (ang < P.minCross) br.push({ code: "crossing", text: `crosses the power line at ${ang.toFixed(0)}°, below ${P.minCross}°` });
        cross = ang;
      }
      if (dmin < P.mastClear) br.push({ code: "mast", text: `passes ${dmin.toFixed(0)} m from a mast; clearance ${P.mastClear} m` });
      mast = dmin;
    });
    const k = kpis(cls, path.total, cut, fill, cutBad, bridge);
    return { br, path, rows, cut, fill, cutBad, bridge, inProt, inGap, gmaxSeen, gAt, mast, cross, ...k };
  }
  function segX(p, q, a, b) { const d = (q.x - p.x) * (b[1] - a[1]) - (q.y - p.y) * (b[0] - a[0]); if (!d) return false; const t = ((a[0] - p.x) * (b[1] - a[1]) - (a[1] - p.y) * (b[0] - a[0])) / d, u = ((a[0] - p.x) * (q.y - p.y) - (a[1] - p.y) * (q.x - p.x)) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1; }
  function kpis(cls, L, cut, fill, cutBad, bridge, noBridgeCo2) {
    const reuse = cut - cutBad, surplus = Math.max(0, reuse - fill) + cutBad, deficit = Math.max(0, fill - reuse);
    const cost = cut * P.cutRate + fill * P.fillRate + surplus * P.disposeRate + deficit * P.importRate + L * cls.perM + bridge * cls.bridgeRate;
    const co2 = (cut + fill) * P.co2Moved + (surplus + deficit) * P.co2Imbalance + L * cls.co2PerM + (noBridgeCo2 ? 0 : bridge * P.co2BridgeM);
    return { L, cost, co2, balance: reuse - fill, surplus, deficit };
  }


  // ---- Engine stand-in (what generated the alternatives and their KPIs). Written separately from the validator:
  // it walks the PI polyline in 20 m steps, reads the gap-filled DEM, and each version has its own shortcuts. ----
  const ENGINES = {
    "Engine v1 (synthetic)": { radiusClass: "H2", gradeWindow: 400, protectedOn: false, bridgeCo2: false, swapSlopes: false, mastCheck: false },
    "Engine v2 (synthetic)": { radiusClass: null, gradeWindow: 0, protectedOn: true, bridgeCo2: true, swapSlopes: true, mastCheck: true },
  };
  function engineRun(c, alt, f) {
    const cls = CLASSES[c.cls], step = 20, chord = [];
    for (let i = 0; i < alt.pis.length - 1; i++) { const [x0, y0] = alt.pis[i], [x1, y1] = alt.pis[i + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / step));
      for (let k = i ? 1 : 0; k <= n; k++) chord.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]); }
    let Lc = 0; const st = [0]; for (let k = 1; k < chord.length; k++) { Lc += Math.hypot(chord[k][0] - chord[k - 1][0], chord[k][1] - chord[k - 1][1]); st.push(Lc); }
    const prof = alt.profile, Lp = prof[prof.length - 1][0], zAt = (s) => { const t = (s * Lp) / Lc; let k = 0; while (k < prof.length - 2 && t > prof[k + 1][0]) k++; return prof[k][1] + ((prof[k + 1][1] - prof[k][1]) * (t - prof[k][0])) / (prof[k + 1][0] - prof[k][0]); };
    const breaches = [], rc = CLASSES[f.radiusClass || c.cls], R0 = rc.kind === "rail" ? (11.8 * rc.V * rc.V) / (rc.D + rc.I) : (rc.V * rc.V) / (127 * (rc.e + rc.f));
    if (alt.radii.some((r) => r < R0)) breaches.push("radius");
    if (f.gradeWindow) { for (let s = 0; s + f.gradeWindow <= Lc; s += step) if (Math.abs(zAt(s + f.gradeWindow) - zAt(s)) / f.gradeWindow > cls.gmax) { breaches.push("grade"); break; } }
    else if (prof.some((p, k) => k && Math.abs((p[1] - prof[k - 1][1]) / (p[0] - prof[k - 1][0])) > cls.gmax)) breaches.push("grade");
    const sc = f.swapSlopes ? P.slopeFill : P.slopeCut, sf = f.swapSlopes ? P.slopeCut : P.slopeFill;
    let cut = 0, fill = 0, bad = 0, bridge = 0, prot = false, last = null;
    chord.forEach(([x, y], k) => {
      const h = zAt(st[k]) - demZ(c.demFill, x, y), inP = f.protectedOn && (c.protected || []).some((poly) => inPoly(poly, x, y)); if (inP) prot = true;
      const br = h > P.bridgeFill, soft = inP ? P.peat * cls.b : 0, a = { c: (h < 0 ? -h * (cls.b + sc * -h) : 0) + soft, f: (h > 0 && !br ? h * (cls.b + sf * h) : 0) + soft, p: inP };
      if (last) { const d = st[k] - st[k - 1]; cut += ((a.c + last.c) / 2) * d; fill += ((a.f + last.f) / 2) * d; if (a.p || last.p) bad += ((a.c + last.c) / 2) * d; if (br) bridge += d; }
      last = a;
    });
    if (prot) breaches.push("protected");
    for (const pl of c.power || []) for (let k = 0; k < chord.length - 1; k++) {
      const p = { x: chord[k][0], y: chord[k][1] }, q = { x: chord[k + 1][0], y: chord[k + 1][1] }; if (!segX(p, q, pl.line[0], pl.line[1])) continue;
      let ang = (Math.abs(Math.atan2(q.y - p.y, q.x - p.x) - Math.atan2(pl.line[1][1] - pl.line[0][1], pl.line[1][0] - pl.line[0][0])) * 180) / Math.PI % 180; if (ang > 90) ang = 180 - ang;
      if (ang < P.minCross) breaches.push("crossing");
    }
    if (f.mastCheck) for (const pl of c.power || []) if (pl.masts.some(([mx, my]) => chord.some(([x, y]) => Math.hypot(x - mx, y - my) < P.mastClear))) breaches.push("mast");
    const k = kpis(cls, Lc, cut, fill, bad, bridge, !f.bridgeCo2);
    return { compliant: breaches.length === 0, breaches, cost: Math.round(k.cost), co2: Math.round(k.co2) };
  }
  const engineOut = (f) => Object.fromEntries(CASES.map((c) => [c.id, Object.fromEntries(c.alts.map((a) => [a.id, engineRun(c, a, f)]))]));

  function prepare() {
    CASES.forEach((c) => { c.dem = makeDem(c); c.demTrue = makeDem({ terrain: c.terrain }); c.demFill = fillDem(c.dem); c.alts.forEach((a) => { const p = buildPath(a.pis, a.radii, 5); a.profile = profileOf(c, a, p, c.demFill); }); });
  }
  prepare();

  // ---- Scoring an engine version against the validator and the hand marks ----
  const RULES = { radius: "curve radius for the road class", grade: "gradient, including short stretches", geometry: "curves fit their tangents", protected: "protected areas", gap: "terrain coverage", mast: "clearance to masts", crossing: "power line crossing angle" };
  const VAL = {}; const val = (c, a) => (VAL[c.id + a.id] = VAL[c.id + a.id] || validate(c, a));
  const objective = (c, k) => (c.objective === "co2" ? k.co2 : k.cost);
  const pick = (c, ids, get) => ids.reduce((b, id) => (b === null || objective(c, get(id)) < objective(c, get(b)) ? id : b), null);
  function scoreRelease(rel) {
    const rows = [], cases = [];
    CASES.forEach((c) => {
      const out = rel[c.id] || {};
      c.alts.forEach((a) => { const v = val(c, a), e = out[a.id] || {}, vb = v.br.length > 0, ec = e.compliant === true || e.compliant === "true";
        const meas = !v.inGap; const ce = meas && isFinite(+e.cost) ? (+e.cost - v.cost) / v.cost : null, ke = meas && isFinite(+e.co2) ? (+e.co2 - v.co2) / v.co2 : null;
        rows.push({ c, a, v, e, passed: vb && ec, falseRej: !vb && !ec, ce, ke }); });
      const vOk = c.alts.filter((a) => !val(c, a).br.length).map((a) => a.id), eOk = c.alts.filter((a) => (out[a.id] || {}).compliant === true || (out[a.id] || {}).compliant === "true").map((a) => a.id);
      const vBest = pick(c, vOk, (id) => val(c, c.alts.find((a) => a.id === id))), eBest = pick(c, eOk, (id) => ({ cost: +out[id].cost, co2: +out[id].co2 }));
      cases.push({ c, vBest, eBest, ok: eBest === c.best });
    });
    const byRule = {}; rows.forEach((r) => r.v.br.forEach((b) => { byRule[b.code] = byRule[b.code] || { n: 0, passed: 0 }; byRule[b.code].n++; if (r.passed) byRule[b.code].passed++; }));
    const errs = (k) => rows.filter((r) => r[k] !== null);
    return { rows, cases, byRule, breaching: rows.filter((r) => r.v.br.length).length, passed: rows.filter((r) => r.passed).length, falseRej: rows.filter((r) => r.falseRej).length,
      costOk: errs("ce").filter((r) => Math.abs(r.ce) <= 0.05).length, co2Ok: errs("ke").filter((r) => Math.abs(r.ke) <= 0.05).length, measured: errs("ce").length,
      maxCe: Math.max(0, ...errs("ce").map((r) => Math.abs(r.ce))), maxKe: Math.max(0, ...errs("ke").map((r) => Math.abs(r.ke))), top: cases.filter((x) => x.ok).length };
  }
  const handAgree = () => CASES.reduce((t, c) => t + c.alts.filter((a) => { const got = val(c, a).br.map((b) => b.code).sort().join(","); return got === c.gold[a.id].slice().sort().join(","); }).length, 0);
  const bestAgree = () => CASES.filter((c) => pick(c, c.alts.filter((a) => !val(c, a).br.length).map((a) => a.id), (id) => val(c, c.alts.find((a) => a.id === id))) === c.best).length;
  const RELEASES = Object.fromEntries(Object.entries(ENGINES).map(([n, f]) => [n, engineOut(f)]));

  // ---- Drawing ----
  const eur = (n) => "€" + (n / 1e6).toFixed(2) + "M", pc = (x) => (x === null ? "n/a" : (x > 0 ? "+" : "") + (x * 100).toFixed(1) + " %");
  function planSvg(c, sel) {
    const S = 0.36, w = W * S, h = H * S, cs = 50, zs = []; for (let y = 0; y < H; y += cs) for (let x = 0; x < W; x += cs) zs.push(trueZ(c.terrain, x + cs / 2, y + cs / 2));
    const lo = Math.min(...zs), hi = Math.max(...zs); let cells = "", k = 0;
    for (let y = 0; y < H; y += cs) for (let x = 0; x < W; x += cs) { const t = (zs[k++] - lo) / (hi - lo || 1), gap = isNaN(demZ(c.dem, x + cs / 2, y + cs / 2));
      cells += `<rect x="${(x * S).toFixed(1)}" y="${((H - y - cs) * S).toFixed(1)}" width="${(cs * S + 0.6).toFixed(1)}" height="${(cs * S + 0.6).toFixed(1)}" fill="${gap ? "url(#ifr-hatch)" : `hsl(${95 - 60 * t},${28 + 10 * t}%,${88 - 30 * t}%)`}"/>`; }
    const X = (x) => (x * S).toFixed(1), Y = (y) => ((H - y) * S).toFixed(1);
    const prot = (c.protected || []).map((p) => `<polygon points="${p.map(([x, y]) => X(x) + "," + Y(y)).join(" ")}" fill="rgba(31,122,77,.28)" stroke="#1f7a4d" stroke-dasharray="4 3"/>`).join("");
    const pow = (c.power || []).map((pl) => `<line x1="${X(pl.line[0][0])}" y1="${Y(pl.line[0][1])}" x2="${X(pl.line[1][0])}" y2="${Y(pl.line[1][1])}" stroke="#6b4fa3" stroke-width="1.5" stroke-dasharray="6 3"/>${pl.masts.map(([x, y]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="${(P.mastClear * S).toFixed(1)}" fill="rgba(107,79,163,.12)" stroke="#6b4fa3" stroke-width=".6"/><rect x="${+X(x) - 2.5}" y="${+Y(y) - 2.5}" width="5" height="5" fill="#6b4fa3"/>`).join("")}`).join("");
    const lines = c.alts.map((a) => { const v = val(c, a), on = a.id === sel, col = v.br.length ? "#b3261e" : a.id === c.best ? "#1f7a4d" : "#2f5bea";
      const pts = v.path.pts.filter((_, i) => i % 4 === 0 || i === v.path.pts.length - 1).map((p) => X(p.x) + "," + Y(p.y)).join(" "), m = v.path.pts[Math.floor(v.path.pts.length * 0.62)];
      return `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${on ? 4 : 2}" opacity="${on ? 1 : 0.7}" data-a="${a.id}" style="cursor:pointer"/><text x="${+X(m.x) + 5}" y="${+Y(m.y) - 5}" font-size="13" font-weight="700" fill="${col}">${a.id}</text>`; }).join("");
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;border-radius:10px;border:1px solid var(--line)"><defs><pattern id="ifr-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#999" stroke-width="2"/></pattern></defs>${cells}${prot}${pow}${lines}
      <text x="8" y="16" font-size="11" fill="#333">${esc(CLASSES[c.cls].label)} · ground ${lo.toFixed(0)} to ${hi.toFixed(0)} m · grid 2.0 × 1.2 km</text></svg>`;
  }
  function profSvg(c, a) {
    const v = val(c, a), rows = v.rows, w = 700, h = 190, pad = 34, zs = rows.flatMap((r) => [r.zg, r.zd]).filter((z) => !isNaN(z)), lo = Math.min(...zs) - 2, hi = Math.max(...zs) + 2;
    const X = (s) => (pad + (s / v.L) * (w - pad - 8)).toFixed(1), Y = (z) => (h - 22 - ((z - lo) / (hi - lo)) * (h - 34)).toFixed(1);
    let ground = "", seg = []; rows.forEach((r) => { if (isNaN(r.zg)) { if (seg.length) ground += `<polyline points="${seg.join(" ")}" fill="none" stroke="#8a5a00" stroke-width="1.5"/>`; seg = []; } else seg.push(X(r.s) + "," + Y(r.zg)); });
    if (seg.length) ground += `<polyline points="${seg.join(" ")}" fill="none" stroke="#8a5a00" stroke-width="1.5"/>`;
    const gaps = rows.filter((r) => isNaN(r.zg)).map((r) => `<rect x="${X(r.s)}" y="10" width="${((5 / v.L) * (w - pad - 8) + 0.5).toFixed(1)}" height="${h - 32}" fill="url(#ifr-hatch)" opacity=".7"/>`).join("");
    const brs = rows.filter((r) => r.bridge).map((r) => `<rect x="${X(r.s)}" y="${Y(r.zd)}" width="${((5 / v.L) * (w - pad - 8) + 0.5).toFixed(1)}" height="4" fill="#6b4fa3"/>`).join("");
    const design = `<polyline points="${a.profile.map(([s, z]) => X(s) + "," + Y(z)).join(" ")}" fill="none" stroke="#17181c" stroke-width="1.8"/>`;
    const bad = v.gmaxSeen > CLASSES[c.cls].gmax ? `<line x1="${X(v.gAt[0])}" y1="${Y(interp(a.profile, v.gAt[0]))}" x2="${X(v.gAt[1])}" y2="${Y(interp(a.profile, v.gAt[1]))}" stroke="#b3261e" stroke-width="5" opacity=".75"/>` : "";
    const ticks = [0, 500, 1000, 1500].filter((s) => s < v.L).map((s) => `<text x="${X(s)}" y="${h - 6}" font-size="10" fill="#666">${s} m</text>`).join("");
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block;background:#fff;border:1px solid var(--line);border-radius:10px">${gaps}${ground}${design}${brs}${bad}${ticks}
      <text x="${pad}" y="14" font-size="10.5" fill="#666">${lo.toFixed(0)} to ${hi.toFixed(0)} m · brown: ground · black: design · purple: bridge · red: too steep · hatched: no terrain data</text></svg>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[0], cc = CASES[0].id, ca = CASES[0].best, rel = RELEASES[cur];
    $("ifr-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.title)}</option>`).join("");
    const R0 = (k) => Math.round(rmin(CLASSES[k]));
    $("ifr-rules").innerHTML = `<div class="tablewrap"><table><tr><th>Class</th><th>Min radius</th><th>Max gradient</th><th>Formation width</th></tr>${Object.entries(CLASSES).map(([k, c]) => `<tr><td>${esc(c.label)}</td><td class="mono">${R0(k)} m <span class="note">${c.kind === "rail" ? `11.8 × ${c.V}² / (${c.D} + ${c.I})` : `${c.V}² / (127 × (${c.e} + ${c.f}))`}</span></td><td class="mono">${(c.gmax * 100).toFixed(2)} %</td><td class="mono">${c.b} m</td></tr>`).join("")}</table></div>
      <p class="note small">Also checked: no length inside protected areas, no length over terrain gaps, ${P.mastClear} m clearance to masts, crossing angle at least ${P.minCross}°. Fill over ${P.bridgeFill} m becomes a bridge. Side slopes 1:${P.slopeCut} in cut, 1:${P.slopeFill} in fill. In the protected wetland, ${P.peat} m of soft soil under the formation is dug out, disposed of and replaced with imported fill. All values are placeholders. Validator against hand marks: ${handAgree()}/${CASES.reduce((t, c) => t + c.alts.length, 0)} alternatives, best route ${bestAgree()}/${CASES.length} corridors.</p>`;
    const tabs = () => { $("ifr-tabs").innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      [...$("ifr-tabs").querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("ifr-ta").value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(CASES.map((c) => [c.id, Object.fromEntries(c.alts.map((a) => [a.id, { compliant: true, cost: 0, co2: 0 }]))])) : RELEASES[cur], null, 1); tabs(); run(); })); };
    function drawCase(s) {
      const c = CASES.find((x) => x.id === cc), a = c.alts.find((x) => x.id === ca) || c.alts[0], v = val(c, a), cs = s.cases.find((x) => x.c === c);
      const truth = v.inGap ? validate(c, a, c.demTrue) : null;
      $("ifr-plan").innerHTML = planSvg(c, a.id);
      [...$("ifr-plan").querySelectorAll("polyline[data-a]")].forEach((p) => (p.onclick = () => { ca = p.getAttribute("data-a"); run(); }));
      $("ifr-prof").innerHTML = `<div class="label" style="margin-top:12px">Alternative ${c.id}-${a.id} · ${Math.round(v.L)} m · validator</div>${profSvg(c, a)}
        <div class="small" style="margin-top:8px">${v.br.length ? v.br.map((b) => `<div><span class="pill bad">${esc(b.code)}</span> ${esc(b.text)}</div>`).join("") : '<span class="pill good">every rule holds</span>'}</div>
        <div class="small" style="margin-top:6px">Cut ${Math.round(v.cut).toLocaleString("en-GB")} m³ · fill ${Math.round(v.fill).toLocaleString("en-GB")} m³${v.cutBad ? ` (${Math.round(v.cutBad).toLocaleString("en-GB")} m³ of it unusable wetland soil, replaced with imported fill)` : ""} · mass balance ${v.balance >= 0 ? "+" : ""}${Math.round(v.balance).toLocaleString("en-GB")} m³ · bridge ${Math.round(v.bridge)} m · cost ${eur(v.cost)} · ${Math.round(v.co2).toLocaleString("en-GB")} t CO₂e${v.mast !== null ? ` · nearest mast ${v.mast.toFixed(0)} m, crossing ${v.cross === null ? "none" : v.cross.toFixed(0) + "°"}` : ""}</div>
        ${truth ? `<div class="callout warn small" style="margin-top:8px">Behind the gap: on the full synthetic terrain this alternative needs ${Math.round(truth.cut).toLocaleString("en-GB")} m³ of cut instead of ${Math.round(v.cut).toLocaleString("en-GB")} m³ and costs ${eur(truth.cost)}, not ${eur(v.cost)}. The engine never saw the ridge.</div>` : ""}`;
      $("ifr-rank").innerHTML = `<div class="small">Objective: lowest ${c.objective === "co2" ? "CO₂e" : "cost"} among alternatives that meet every rule. Known best: <b>${c.best}</b>. ${esc(cur)} picks <b>${cs.eBest || "none"}</b> ${cs.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</div>`;
    }
    function run() {
      let r; try { r = JSON.parse($("ifr-ta").value); if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("expected an object keyed by corridor (C1 … C4), then alternative"); $("ifr-msg").textContent = ""; }
      catch (e) { $("ifr-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      rel = r; const s = scoreRelease(r);
      $("ifr-stats").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Rule breaches passed as compliant</div><div class="stat" style="color:${s.passed ? "var(--bad)" : "var(--good)"}">${s.passed}/${s.breaching}</div><div class="note">${Object.entries(s.byRule).map(([k, x]) => `${esc(RULES[k] || k)} ${x.passed}/${x.n}`).join(" · ")}${s.falseRej ? ` · ${s.falseRej} sound alternatives rejected` : ""}</div></div>
        <div class="card"><div class="label">Cost and carbon within 5 %</div><div class="stat">${s.costOk + s.co2Ok}/${2 * s.measured}</div><div class="note">Worst cost error ${(s.maxCe * 100).toFixed(1)} %, worst carbon error ${(s.maxKe * 100).toFixed(1)} %. Alternatives over a terrain gap are not measured.</div></div>
        <div class="card"><div class="label">Top pick is the known best</div><div class="stat" style="color:${s.top === CASES.length ? "var(--good)" : "var(--bad)"}">${s.top}/${CASES.length}</div><div class="note">${s.cases.map((x) => `${x.c.id}: ${x.eBest || "none"}${x.ok ? "" : ` (best ${x.c.best})`}`).join(" · ")}</div></div></div>
        <div class="tablewrap" style="margin-top:12px"><table><tr><th>Alternative</th><th>Validator</th><th>Engine says</th><th>Cost: engine vs validator</th><th>CO₂e: engine vs validator</th></tr>${s.rows.map((x) => `<tr data-c="${x.c.id}" data-a="${x.a.id}" style="cursor:pointer${x.c.id === cc && x.a.id === ca ? ";background:var(--accent-soft)" : ""}"><td><b>${x.c.id}-${x.a.id}</b>${x.a.id === x.c.best ? ' <span class="pill good">best</span>' : ""}</td><td>${x.v.br.length ? x.v.br.map((b) => `<span class="pill bad">${esc(b.code)}</span>`).join(" ") : '<span class="pill good">meets rules</span>'}</td><td>${x.e.compliant === true || x.e.compliant === "true" ? (x.passed ? '<span class="pill bad">compliant (wrong)</span>' : '<span class="pill good">compliant</span>') : `<span class="pill ${x.falseRej ? "warn" : "good"}">rejects ${esc((x.e.breaches || []).join(", "))}</span>`}</td>
          <td class="mono small">${eur(+x.e.cost || 0)} / ${x.v.inGap ? "n/a" : eur(x.v.cost)} <span style="color:${x.ce !== null && Math.abs(x.ce) > 0.05 ? "var(--bad)" : "var(--muted)"}">${pc(x.ce)}</span></td><td class="mono small">${Math.round(+x.e.co2 || 0).toLocaleString("en-GB")} / ${x.v.inGap ? "n/a" : Math.round(x.v.co2).toLocaleString("en-GB")} t <span style="color:${x.ke !== null && Math.abs(x.ke) > 0.05 ? "var(--bad)" : "var(--muted)"}">${pc(x.ke)}</span></td></tr>`).join("")}</table></div>`;
      [...$("ifr-stats").querySelectorAll("tr[data-c]")].forEach((t) => (t.onclick = () => { cc = t.dataset.c; ca = t.dataset.a; $("ifr-case").value = cc; run(); }));
      drawCase(s);
    }
    $("ifr-case").onchange = () => { cc = $("ifr-case").value; ca = CASES.find((c) => c.id === cc).best; run(); };
    $("ifr-go").onclick = run;
    $("ifr-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    tabs(); run();
  });
})();
