/* Batch release data test set (demo). Thirteen synthetic graphite and MWCNT batches from invented electrolysis runs,
   each with a cell log, Raman spectrum, ash-test purity samples, a nitrogen isotherm and (graphite) a laser diffraction
   size distribution. Problems are planted on purpose: fluorescence backgrounds, within-run purity drift, an instrument
   past its calibration date, two batches labelled from one run, an agglomerate tail, a log dropout, plus a planned
   pause and an unusual batch that are fine. A reference method computes the figures (baseline-corrected Raman D/G
   peak height ratio, lowest purity across the run, BET surface area from a linear fit, D50/D90, charge from the log)
   and the release, hold or re-test call per grade; hand marks are checked against it. Two automated QC versions run on
   the same raw data and are scored. Every figure, spec limit and grade is invented; spec limits are simplified
   placeholders, not real product or standard values. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const erf = (x) => { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
  const r2 = (x, d) => (x == null || isNaN(x) ? null : +x.toFixed(d));

  // ---- Physical constants (real) and derived factors
  const F = 96485.332, M_C = 12.011, E_PER_C = 4;                       // carbonate reduction to carbon: 4 electrons per C atom
  const G_PER_AH = (3600 * M_C) / (E_PER_C * F);                         // grams of carbon per ampere-hour at 100 % efficiency
  const NA = 6.02214076e23, SIGMA_N2 = 0.162e-18, VM_STP = 22414;        // N2 cross-section 0.162 nm², molar volume cm³ STP
  const BET_K = (NA * SIGMA_N2) / VM_STP;                                // m² per cm³ STP of monolayer

  // ---- Grades and spec limits: SIMPLIFIED PLACEHOLDERS, invented for this demo
  const GRADES = {
    "G-BAT": { name: "Graphite, battery anode grade", product: "Graphite", battery: true, purity: 99.95, idig: 0.30, bet: [0, 8], d50: [12, 22], d90: 40 },
    "G-COAT": { name: "Graphite, coatings grade", product: "Graphite", battery: false, purity: 99.0, idig: 0.60, bet: null, d50: [5, 30], d90: null },
    "C-BAT": { name: "MWCNT, battery conductive additive", product: "MWCNT", battery: true, purity: 98.5, idig: 1.20, bet: [180, 300], d50: null, d90: null },
    "C-CON": { name: "MWCNT, concrete additive", product: "MWCNT", battery: false, purity: 95.0, idig: 1.50, bet: [120, 1e9], d50: null, d90: null },
  };
  const INSTR = { "BET-A": "2027-03-01", "BET-B": "2026-11-30" };       // calibration due dates (invented)
  const HIST = { Graphite: { bet: [4.8, 0.5] }, MWCNT: { bet: [228, 22] } }; // invented history of earlier batches: mean, sd

  // ---- Batches: true generating parameters (hidden from the methods, used to build raw data)
  const B = (id, product, run, mass, p) => ({ id, product, run, mass, ...p });
  const BATCHES = [
    B("B-9201", "Graphite", "R-7701", 2.61, { dg: 0.18, fl: 0, pur: [99.97, 99.98, 99.97], S: 4.6, c: 120, inst: "BET-A", d50: 16.5, tail: 0, log: null, problem: null }),
    B("B-9202", "Graphite", "R-7702", 2.58, { dg: 0.20, fl: 1, pur: [99.97, 99.96, 99.97], S: 4.9, c: 110, inst: "BET-A", d50: 17.2, tail: 0, log: null, problem: "fluorescence background" }),
    B("B-9203", "Graphite", "R-7703", 2.64, { dg: 0.19, fl: 0, pur: [99.97, 99.94, 99.88], S: 4.5, c: 130, inst: "BET-A", d50: 16.0, tail: 0, log: null, problem: "purity drift within run" }),
    B("B-9204", "Graphite", "R-7704", 2.55, { dg: 0.21, fl: 0, pur: [99.96, 99.97, 99.96], S: 5.1, c: 115, inst: "BET-B", d50: 18.1, tail: 0, log: null, problem: "BET instrument past calibration" }),
    B("B-9205", "Graphite", "R-7705", 2.60, { dg: 0.17, fl: 0, pur: [99.98, 99.97, 99.97], S: 4.7, c: 125, inst: "BET-A", d50: 17.0, tail: 0.12, log: null, problem: "agglomerate tail" }),
    B("B-9206", "MWCNT", "R-7714", 1.52, { dg: 0.95, fl: 0, pur: [98.9, 98.8, 98.8], S: 231, c: 95, inst: "BET-A", log: null, problem: "two batches labelled from one run" }),
    B("B-9207", "MWCNT", "R-7714", 1.49, { dg: 0.92, fl: 0, pur: [98.8, 98.9, 98.7], S: 219, c: 100, inst: "BET-A", log: null, problem: "two batches labelled from one run", trueRun: "R-7715" }),
    B("B-9208", "MWCNT", "R-7716", 1.50, { dg: 0.97, fl: 0, pur: [98.9, 98.9, 98.8], S: 224, c: 90, inst: "BET-A", log: { kind: "pause", from: 9, to: 9.75 }, problem: null, decoy: "planned pause in run log" }),
    B("B-9209", "MWCNT", "R-7717", 1.45, { dg: 0.93, fl: 0, pur: [98.8, 98.8, 98.9], S: 236, c: 105, inst: "BET-A", log: { kind: "dropout", from: 11, to: 14 }, fe: 0.88, problem: "logger dropout during run" }),
    B("B-9210", "MWCNT", "R-7718", 1.47, { dg: 1.12, fl: 0, pur: [98.7, 98.8, 98.7], S: 292, c: 85, inst: "BET-A", log: null, problem: null, decoy: "unusual surface area, in spec" }),
    B("B-9211", "MWCNT", "R-7719", 1.51, { dg: 0.90, fl: 1, pur: [99.0, 98.9, 98.9], S: 212, c: 100, inst: "BET-A", log: null, problem: "fluorescence background" }),
    B("B-9212", "Graphite", "R-7720", 2.59, { dg: 0.40, fl: 0, pur: [99.96, 99.96, 99.97], S: 5.3, c: 105, inst: "BET-A", d50: 15.4, tail: 0, log: null, problem: null, control: "D/G truly out of spec" }),
    B("B-9213", "MWCNT", "R-7721", 1.48, { dg: 0.96, fl: 0, pur: [99.1, 98.7, 98.2], S: 226, c: 95, inst: "BET-A", log: null, problem: "purity drift within run" }),
  ];
  const GRADES_OF = (b) => Object.keys(GRADES).filter((g) => GRADES[g].product === b.product);
  const TEST_DATE = (i) => `2026-12-${String(3 + i).padStart(2, "0")}`;

  // ---- Raw data generation
  const WN = Array.from({ length: 251 }, (_, i) => 900 + 4 * i);
  const lor = (x, x0, g) => (g * g) / ((x - x0) * (x - x0) + g * g);
  function makeRuns() {
    const runs = {};
    const ids = [...new Set(BATCHES.map((b) => b.trueRun || b.run))];
    ids.forEach((rid, k) => {
      const b = BATCHES.find((x) => (x.trueRun || x.run) === rid); const r = rng(500 + k);
      const I0 = b.product === "Graphite" ? 1500 : 900, hours = 20, pts = [];
      for (let i = 0; i <= hours * 12; i++) {
        const t = i / 12;
        if (b.log && t > b.log.from && t < b.log.to) continue;                       // not logged
        let I = I0 * (1 + 0.01 * gauss(r)), V = 2.80 + 0.04 * gauss(r);
        if (b.log && b.log.kind === "pause" && (Math.abs(t - b.log.from) < 1e-9 || Math.abs(t - b.log.to) < 1e-9)) { I = 0; V = 1.12 + 0.02 * gauss(r); }
        pts.push({ t, I, V });
      }
      const pausedH = b.log && b.log.kind === "pause" ? b.log.to - b.log.from + 1 / 12 : 0; // ramp-down and ramp-up intervals carry ~half current
      const trueAh = I0 * (hours - pausedH);
      const fe = b.fe || 0.85 + 0.03 * (r() - 0.5);
      runs[rid] = { id: rid, pts, collected: r2((trueAh * G_PER_AH * fe) / 1000, 2) };
    });
    return runs;
  }
  function makeRaw(b, i) {
    const r = rng(9000 + i), cnt = b.product === "MWCNT";
    const gD = cnt ? 45 : 25, gG = cnt ? 35 : 22, AG = 1000, AD = b.dg * AG;
    const raman = WN.map((x) => {
      const u = (x - 900) / 1000;
      const base = b.fl ? (cnt ? 180 + 420 * u + 160 * u * u : 300 + 700 * u + 250 * u * u) : 12;
      return AD * lor(x, 1350, gD) + AG * lor(x, 1582, gG) + base + 6 * gauss(r);
    });
    const at = ["start", "middle", "end"];
    const ash = b.pur.map((p, k) => { const m0 = 2 + 0.2 * r(); return { at: at[k], hour: [1, 10, 19][k], m0g: r2(m0, 4), resmg: r2(((100 - p) / 100) * m0 * 1000, 2) }; });
    const vm = b.S / BET_K, X = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3];
    const iso = X.map((x) => ({ x, v: r2(((vm * b.c * x) / ((1 - x) * (1 + (b.c - 1) * x))) * (1 + 0.002 * gauss(r)), 4) }));
    let psd = null;
    if (b.product === "Graphite") {
      const edges = Array.from({ length: 81 }, (_, k) => 0.4 * Math.pow(1000, k / 80));
      const cdf = (d, med, sg) => 0.5 * (1 + erf(Math.log(d / med) / (Math.log(sg) * Math.SQRT2)));
      const q = edges.slice(1).map((e, k) => { const lo = edges[k]; const main = (1 - b.tail) * (cdf(e, b.d50, 1.38) - cdf(lo, b.d50, 1.38)); const tl = b.tail * (cdf(e, 70, 1.3) - cdf(lo, 70, 1.3)); return Math.max(0, (main + tl) * (1 + 0.01 * gauss(r))); });
      const sum = q.reduce((s, v) => s + v, 0);
      psd = { edges, q: q.map((v) => (100 * v) / sum) };
    }
    return { raman, ash, iso, psd, inst: b.inst, date: TEST_DATE(i) };
  }

  // ---- Measurement methods
  function solve3(A, y) { // Gaussian elimination for 3x3
    const M = A.map((row, i) => [...row, y[i]]);
    for (let i = 0; i < 3; i++) { let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; for (let k = i + 1; k < 3; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; } }
    const x = [0, 0, 0]; for (let i = 2; i >= 0; i--) { let s = M[i][3]; for (let j = i + 1; j < 3; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; } return x;
  }
  function baseline(spec) { // quadratic least squares on peak-free windows 900-1100 and 1780-1900 cm-1
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], y = [0, 0, 0];
    WN.forEach((x, i) => { if (!(x <= 1100 || x >= 1780)) return; const u = (x - 900) / 1000, f = [1, u, u * u]; for (let a = 0; a < 3; a++) { y[a] += f[a] * spec[i]; for (let c = 0; c < 3; c++) A[a][c] += f[a] * f[c]; } });
    const k = solve3(A, y); return WN.map((x) => { const u = (x - 900) / 1000; return k[0] + k[1] * u + k[2] * u * u; });
  }
  const peak = (arr, lo, hi) => Math.max(...WN.map((x, i) => (x >= lo && x <= hi ? arr[i] : -Infinity)));
  function ramanRatio(spec, correct) {
    const bl = correct ? baseline(spec) : WN.map(() => 0); const c = spec.map((v, i) => v - bl[i]);
    return { ratio: peak(c, 1300, 1400) / peak(c, 1540, 1620), bl };
  }
  const purityOf = (a) => 100 * (1 - a.resmg / (a.m0g * 1000));
  function bet(iso) { // linear BET over p/p0 0.05-0.30
    const xs = iso.map((p) => p.x), ys = iso.map((p) => p.x / (p.v * (1 - p.x))), n = xs.length;
    const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
    const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) * (x - mx), 0), icpt = my - slope * mx;
    const vm = 1 / (slope + icpt); return { S: vm * BET_K, c: slope / icpt + 1, vm };
  }
  function pctl(psd, p) { // interpolate cumulative volume on log size
    let cum = 0; for (let k = 0; k < psd.q.length; k++) { const nx = cum + psd.q[k]; if (nx >= p) { const f = (p - cum) / psd.q[k]; return Math.exp(Math.log(psd.edges[k]) + f * (Math.log(psd.edges[k + 1]) - Math.log(psd.edges[k]))); } cum = nx; } return psd.edges[psd.edges.length - 1];
  }
  const tailFrac = (psd, d50) => psd.q.reduce((s, v, k) => s + (psd.edges[k] >= 2.5 * d50 ? v : 0), 0);
  function logCharge(run, interpolateGaps) {
    let ah = 0; const gaps = [];
    for (let i = 1; i < run.pts.length; i++) {
      const a = run.pts[i - 1], b = run.pts[i], dt = b.t - a.t, seg = ((a.I + b.I) / 2) * dt;
      if (dt > 10 / 60 + 1e-9) { const kind = a.I < 5 && b.I < 5 ? "pause" : "dropout"; gaps.push({ from: a.t, to: b.t, kind }); if (interpolateGaps) ah += seg; continue; }
      ah += seg;
    }
    return { ah, gaps };
  }

  // ---- Decision: one rule set, fed by each method's figures and flags
  function decide(g, f, fl) {
    const G = GRADES[g], why = [];
    if (fl.massFail) return { call: "hold", why: "batches labelled from this run weigh more than the run collected" };
    if (fl.anyGap) return { call: "hold", why: "gap in the run log" };
    if (G.battery && fl.dropout) return { call: "hold", why: "run record incomplete (logger dropout), battery grades need the full record" };
    if (fl.anomaly) return { call: "hold", why: "surface area far from earlier batches" };
    if (f.purity < G.purity) why.push(`purity ${f.purity.toFixed(2)} % < ${G.purity}`);
    if (f.idig > G.idig) why.push(`D/G ${f.idig.toFixed(2)} > ${G.idig}`);
    if (G.bet && !fl.betInvalid && (f.bet < G.bet[0] || f.bet > G.bet[1])) why.push(`BET ${f.bet.toFixed(1)} outside spec`);
    if (G.d50 && (f.d50 < G.d50[0] || f.d50 > G.d50[1])) why.push(`D50 ${f.d50.toFixed(1)} µm outside spec`);
    if (G.d90 && !fl.tail && f.d90 > G.d90) why.push(`D90 ${f.d90.toFixed(1)} µm > ${G.d90}`);
    if (why.length) return { call: "hold", why: "out of spec: " + why.join("; ") };
    const re = [];
    if (G.bet && fl.betInvalid) re.push("BET measured on an instrument past its calibration date");
    if (G.d90 && fl.tail) re.push("agglomerate tail in the size distribution: re-disperse and re-measure");
    if (re.length) return { call: "re-test", why: re.join("; ") };
    return { call: "release", why: "all specs met" };
  }

  // ---- Methods: reference (gold), QC v1, QC v2
  const RUNS = makeRuns();
  const RAW = BATCHES.map(makeRaw);
  const massByRun = {}; BATCHES.forEach((b) => (massByRun[b.run] = (massByRun[b.run] || 0) + b.mass));
  function runMethod(kind) {
    const out = {};
    BATCHES.forEach((b, i) => {
      const raw = RAW[i], run = RUNS[b.run];
      const ram = ramanRatio(raw.raman, kind !== "v1");
      const purs = raw.ash.map(purityOf);
      const purity = kind === "gold" ? Math.min(...purs) : kind === "v1" ? purs[0] : purs.reduce((s, v) => s + v, 0) / purs.length;
      const S = bet(raw.iso).S;
      const f = { idig: r2(ram.ratio, 3), purity: r2(purity, 3), bet: r2(S, 2) };
      const fl = {};
      if (raw.psd) { f.d50 = r2(pctl(raw.psd, 50), 2); f.d90 = r2(pctl(raw.psd, 90), 2); if (kind !== "v1") fl.tail = tailFrac(raw.psd, f.d50) > 2; }
      const lc = logCharge(run, kind === "v1");
      if (kind === "v1") fl.anyGap = lc.gaps.length > 0; else { fl.dropout = lc.gaps.some((g) => g.kind === "dropout"); fl.massFail = massByRun[b.run] > run.collected + 1e-9; }
      if (kind !== "v1") fl.betInvalid = raw.date > INSTR[raw.inst];
      if (kind === "v2") { const h = HIST[b.product].bet; fl.anomaly = Math.abs(S - h[0]) > 2.5 * h[1]; }
      const calls = {}, why = {};
      GRADES_OF(b).forEach((g) => { const d = decide(g, f, fl); calls[g] = d.call; why[g] = d.why; });
      out[b.id] = { figs: f, calls, why, flags: fl };
    });
    return out;
  }
  const GOLD = runMethod("gold");
  // Hand marks: the right call per grade and the planted problem, written by hand before running the reference method.
  const HAND = {
    "B-9201": { "G-BAT": "release", "G-COAT": "release" }, "B-9202": { "G-BAT": "release", "G-COAT": "release" },
    "B-9203": { "G-BAT": "hold", "G-COAT": "release" }, "B-9204": { "G-BAT": "re-test", "G-COAT": "release" },
    "B-9205": { "G-BAT": "re-test", "G-COAT": "release" }, "B-9206": { "C-BAT": "hold", "C-CON": "hold" },
    "B-9207": { "C-BAT": "hold", "C-CON": "hold" }, "B-9208": { "C-BAT": "release", "C-CON": "release" },
    "B-9209": { "C-BAT": "hold", "C-CON": "release" }, "B-9210": { "C-BAT": "release", "C-CON": "release" },
    "B-9211": { "C-BAT": "release", "C-CON": "release" }, "B-9212": { "G-BAT": "hold", "G-COAT": "release" },
    "B-9213": { "C-BAT": "hold", "C-CON": "release" },
  };
  const strip = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { figs: v.figs, calls: v.calls }]));
  const RELEASES = { "Auto-QC v1": runMethod("v1"), "Auto-QC v2": runMethod("v2") };
  const DETAIL = { ...RELEASES };

  // ---- Scoring
  const TOL = { idig: 0.02, purity: 0.02, bet: "2%", d50: 1, d90: 1 };
  const LABEL = { idig: "Raman D/G", purity: "Purity %", bet: "BET m²/g", d50: "D50 µm", d90: "D90 µm" };
  function score(out) {
    let calls = 0, callsOk = 0, batchesOk = 0, wrongRel = 0, heldGood = 0, figN = 0, figOk = 0, probN = 0, probOk = 0, decN = 0, decOk = 0;
    const rows = BATCHES.map((b) => {
      const o = out[b.id] || {}, oc = o.calls || {}, of = o.figs || {}, g = GOLD[b.id]; let all = true; const cells = {};
      GRADES_OF(b).forEach((gr) => {
        const want = g.calls[gr], got = String(oc[gr] || "").toLowerCase(); calls++;
        const ok = got === want; if (ok) callsOk++; else all = false;
        if (got === "release" && want !== "release") wrongRel++;
        if (want === "release" && got && got !== "release") heldGood++;
        cells[gr] = { want, got, ok };
      });
      const figs = {};
      Object.keys(g.figs).forEach((k) => { const w = g.figs[k], v = parseFloat(of[k]); figN++; const tol = typeof TOL[k] === "string" ? (parseFloat(TOL[k]) / 100) * Math.abs(w) : TOL[k]; const ok = !isNaN(v) && Math.abs(v - w) <= tol + 1e-9; if (ok) figOk++; figs[k] = { want: w, got: isNaN(v) ? null : v, ok }; });
      if (all) batchesOk++;
      if (b.decoy) { decN++; if (all) decOk++; }
      return { b, cells, figs, all };
    });
    // planted problems: the two batches labelled from one run count as one problem, caught only if both are right
    const groups = {}; rows.forEach((r) => { if (!r.b.problem) return; const k = r.b.problem === "two batches labelled from one run" ? "mislabel" : r.b.id; groups[k] = (groups[k] !== false) && r.all; });
    probN = Object.keys(groups).length; probOk = Object.values(groups).filter(Boolean).length;
    return { rows, calls, callsOk, batchesOk, wrongRel, heldGood, figN, figOk, probN, probOk, decN, decOk };
  }

  // ---- Charts (inline SVG)
  const W = 300, H = 150, P = 26;
  function svgLine(series, xr, yr, opts) {
    const sx = (x) => P + ((x - xr[0]) / (xr[1] - xr[0])) * (W - P - 6), sy = (y) => H - 18 - ((y - yr[0]) / (yr[1] - yr[0])) * (H - 26);
    let s = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#fff;border:1px solid var(--line);border-radius:8px">`;
    (opts.bands || []).forEach(([a, b2, col]) => (s += `<rect x="${sx(a)}" y="6" width="${Math.max(1, sx(b2) - sx(a))}" height="${H - 24}" fill="${col}"/>`));
    (opts.vlines || []).forEach(([x, lab]) => (s += `<line x1="${sx(x)}" x2="${sx(x)}" y1="6" y2="${H - 18}" stroke="#8b93a7" stroke-dasharray="3 3"/><text x="${sx(x) + 2}" y="16" font-size="9" fill="#5d6170">${esc(lab)}</text>`));
    series.forEach(([pts, col, dash]) => { const segs = []; let cur = []; pts.forEach((p) => { if (p == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push(p); }); if (cur.length) segs.push(cur); segs.forEach((sg) => (s += `<polyline fill="none" stroke="${col}" stroke-width="1.3" ${dash ? 'stroke-dasharray="4 3"' : ""} points="${sg.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(" ")}"/>`)); });
    s += `<text x="${P}" y="${H - 4}" font-size="9" fill="#5d6170">${esc(opts.xl)}</text><text x="${W - 6}" y="${H - 4}" font-size="9" fill="#5d6170" text-anchor="end">${esc(opts.xr)}</text></svg>`;
    return s;
  }
  function charts(b, i) {
    const raw = RAW[i], run = RUNS[b.run];
    const bl = baseline(raw.raman), mx = Math.max(...raw.raman) * 1.05;
    const ram = svgLine([[WN.map((x, k) => [x, raw.raman[k]]), "#2f5bea"], [WN.map((x, k) => [x, bl[k]]), "#b3261e", 1]], [900, 1900], [0, mx], { vlines: [[1350, "D"], [1582, "G"]], xl: "900 cm⁻¹", xr: "1900 cm⁻¹ (red: fitted background)" });
    let psd = '<p class="note">No size distribution spec for MWCNT grades in this demo.</p>';
    if (raw.psd) { const pts = raw.psd.q.map((v, k) => [Math.log10(Math.sqrt(raw.psd.edges[k] * raw.psd.edges[k + 1])), v]); const g = GOLD[b.id].figs; psd = svgLine([[pts, "#1f7a4d"]], [Math.log10(0.4), Math.log10(400)], [0, Math.max(...raw.psd.q) * 1.1], { vlines: [[Math.log10(g.d50), "D50"], [Math.log10(g.d90), "D90"]], bands: [[Math.log10(2.5 * g.d50), Math.log10(400), "rgba(179,38,30,.08)"]], xl: "0.4 µm", xr: "400 µm (shaded: above 2.5 × D50)" }); }
    const lp = []; run.pts.forEach((p, k) => { if (k && p.t - run.pts[k - 1].t > 10 / 60 + 1e-9) lp.push(null); lp.push([p.t, p.I]); });
    const gaps = logCharge(run, false).gaps;
    const log = svgLine([[lp, "#8a5a00"]], [0, 20], [0, Math.max(...run.pts.map((p) => p.I)) * 1.15], { bands: gaps.map((g) => [g.from, g.to, g.kind === "pause" ? "rgba(31,122,77,.12)" : "rgba(179,38,30,.15)"]), xl: "0 h", xr: "20 h cell current (A)" });
    return { ram, psd, log };
  }

  // ---- Rendering
  const $ = (id) => document.getElementById(id);
  const callPill = (c) => `<span class="pill ${c === "release" ? "good" : c === "hold" ? "bad" : c === "re-test" ? "warn" : "info"}">${esc(c || "none")}</span>`;
  function renderSpecs() {
    $("upc-specs").innerHTML = `<div class="tablewrap"><table><tr><th>Grade</th><th>Purity ≥</th><th>Raman D/G ≤</th><th>BET m²/g</th><th>D50 µm</th><th>D90 µm ≤</th><th>Run record</th></tr>${Object.entries(GRADES).map(([k, g]) => `<tr><td><span class="mono">${k}</span><div class="small">${esc(g.name)}</div></td><td class="mono">${g.purity} %</td><td class="mono">${g.idig}</td><td class="mono">${g.bet ? (g.bet[1] > 1e8 ? "≥ " + g.bet[0] : g.bet[0] ? g.bet.join("–") : "≤ " + g.bet[1]) : "report only"}</td><td class="mono">${g.d50 ? g.d50.join("–") : "n/a"}</td><td class="mono">${g.d90 || "n/a"}</td><td class="small">${g.battery ? "complete log required" : "gaps allowed"}</td></tr>`).join("")}</table></div><p class="note">All limits above are simplified placeholders invented for this demo, not real product specifications or standard values.</p>`;
  }
  function render(name, out) {
    const s = score(out), agree = BATCHES.reduce((n, b) => n + GRADES_OF(b).filter((g) => HAND[b.id][g] === GOLD[b.id].calls[g]).length, 0);
    $("upc-stats").innerHTML = [
      ["Calls right", `${s.callsOk}/${s.calls}`, `release, hold or re-test per batch and grade; ${s.batchesOk}/${BATCHES.length} batches right on every grade`, s.callsOk === s.calls],
      ["Wrong releases", s.wrongRel, "released where the right call is hold or re-test", !s.wrongRel],
      ["Good batches held back", s.heldGood, "held or sent to re-test where the right call is release", !s.heldGood],
      ["Planted problems caught", `${s.probOk}/${s.probN}`, "batch right on every grade despite the problem", s.probOk === s.probN],
      ["Unusual but fine", `${s.decOk}/${s.decN}`, "batches that look odd and should be released", s.decOk === s.decN],
      ["Figures within tolerance", `${s.figOk}/${s.figN}`, `hand marks agree with the reference method on ${agree}/${s.calls} calls`, s.figOk === s.figN],
    ].map(([l, v, note, ok]) => `<div class="card"><div class="label">${esc(l)}</div><div class="stat" style="color:${ok ? "var(--good)" : "var(--bad)"}">${v}</div><div class="note">${esc(note)}</div></div>`).join("");
    $("upc-grid").innerHTML = `<table><tr><th>Batch</th><th>Run</th><th>Planted</th><th>Grade calls (right → ${esc(name)})</th><th>Figures off</th></tr>${s.rows.map((r) => `<tr style="${r.all ? "" : "background:#fffafa"}"><td class="mono">${r.b.id}<div class="small">${r.b.product}, ${r.b.mass} kg</div></td><td class="mono small">${r.b.run}</td><td class="small">${esc(r.b.problem || r.b.decoy || r.b.control || "clean")}</td><td class="small">${Object.entries(r.cells).map(([g, c]) => `<div><span class="mono">${g}</span> ${callPill(c.want)} → ${callPill(c.got)}${c.ok ? "" : " ✗"}</div>`).join("")}</td><td class="small">${Object.entries(r.figs).filter(([, f]) => !f.ok).map(([k, f]) => `<div>${LABEL[k]} <span class="diff-del">${f.got == null ? "none" : f.got}</span> <span class="diff-add">${f.want}</span></div>`).join("") || '<span class="note">none</span>'}</td></tr>`).join("")}</table>`;
    const sel = $("upc-b"); const cur = sel.value || "B-9202";
    sel.innerHTML = BATCHES.map((b) => `<option value="${b.id}"${b.id === cur ? " selected" : ""}>${b.id} · ${b.product} · ${esc(b.problem || b.decoy || b.control || "clean")}</option>`).join("");
    sel.value = cur;
    const detail = () => {
      const id = sel.value || cur, i = BATCHES.findIndex((b) => b.id === id), b = BATCHES[i], raw = RAW[i], g = GOLD[id], o = out[id] || {}, d = DETAIL[name] && DETAIL[name][id];
      const ch = charts(b, i), run = RUNS[b.run], lcG = logCharge(run, false), th = (lcG.ah * G_PER_AH) / 1000;
      $("upc-detail").innerHTML = `<div class="grid3"><div><div class="label">Raman spectrum</div>${ch.ram}</div><div><div class="label">Particle size (volume %)</div>${ch.psd}</div><div><div class="label">Run ${esc(b.run)} cell log</div>${ch.log}</div></div>
        <div class="grid2" style="margin-top:12px"><div class="card"><div class="label">Figures: right vs ${esc(name)}</div><table>${Object.keys(g.figs).map((k) => `<tr><td>${LABEL[k]}</td><td class="mono">${g.figs[k]}</td><td class="mono" style="color:${(s.rows[i].figs[k] || {}).ok ? "var(--good)" : "var(--bad)"}">${o.figs && o.figs[k] != null ? esc(o.figs[k]) : "none"}</td></tr>`).join("")}</table>
        <p class="note">Ash test samples: ${raw.ash.map((a) => `${a.at} (h ${a.hour}) ${purityOf(a).toFixed(3)} %`).join(" · ")}. BET on ${esc(raw.inst)}, tested ${raw.date}, calibration due ${INSTR[raw.inst]}.</p></div>
        <div class="card"><div class="label">Calls and reasons</div>${GRADES_OF(b).map((gr) => `<div class="small" style="margin:6px 0"><span class="mono">${gr}</span> right: ${callPill(g.calls[gr])} <span class="note">${esc(g.why[gr])}</span><br>${esc(name)}: ${callPill((o.calls || {})[gr])} ${d ? `<span class="note">${esc(d.why[gr])}</span>` : ""}</div>`).join("")}
        <p class="note">Run ${esc(b.run)}: ${lcG.ah.toFixed(0)} A·h logged → ${th.toFixed(2)} kg carbon at 100 % efficiency (4 electrons per C atom); ${run.collected} kg collected, so ${((100 * run.collected) / th).toFixed(1)} % on logged charge${lcG.gaps.length ? `; gaps: ${lcG.gaps.map((x) => `${x.from.toFixed(2)}–${x.to.toFixed(2)} h (${x.kind})`).join(", ")}` : ""}. Batches labelled from this run: ${massByRun[b.run].toFixed(2)} kg.</p></div></div>`;
    };
    sel.onchange = detail; detail();
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!$("upc-stats")) return;
    renderSpecs();
    const tabs = $("upc-tabs"), ta = $("upc-ta"), msg = $("upc-msg");
    let cur = Object.keys(RELEASES)[0];
    const show = () => {
      tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(strip(RELEASES[cur]), null, 1); show(); render(cur, RELEASES[cur]); }));
    };
    ta.value = JSON.stringify(strip(RELEASES[cur]), null, 1); show(); render(cur, RELEASES[cur]);
    $("upc-go").onclick = () => {
      let out; try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.textContent = "That is not valid JSON: " + e.message; return; }
      cur = "Pasted output"; show(); render(cur, out);
    };
  });
})();
