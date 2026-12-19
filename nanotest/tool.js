/* TIM measurement analysis test set (demo). Synthetic steady-state meter-bar runs in the style of ASTM D5470:
   three invented materials, three pressure/temperature conditions, a four-step thickness series each, and a
   reliability series. Problems are planted on purpose. Every analysis version is run on the raw sensor readings,
   fitted into bulk conductivity and contact resistance, and scored against the generating values.
   All materials, runs and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Test stand assumed for this miniature (not any real instrument's specification).
  const K_BAR = 390;                 // W/(m·K), copper meter bars
  const XS = [5, 15, 25, 35];        // sensor distance from the sample face, mm, in each bar
  const Q = 80000;                   // heat flux, W/m²
  const NREAD = 40, DT = 30;         // 40 readings, every 30 s (20 min per run)
  const NOISE = 0.0015;              // K, per sensor reading
  const TOL_K = 5, TOL_RC = 1.5;     // pass bands: k within ±5 %, Rc within ±1.5 mm²K/W

  const MATS = [
    { id: "ZP-4", name: "Zorvane ZP-4 paste", k60: 3.4, rc: { 0.3: 9.0, 1.0: 6.0 } },
    { id: "KG-2", name: "Kelmrix KG-2 gel", k60: 3.1, rc: { 0.3: 7.5, 1.0: 5.0 } },
    { id: "PC-6", name: "Ostrel PC-6 phase-change pad", k60: 2.7, rc: { 0.3: 4.0, 1.0: 2.8 } },
  ];
  const CONDS = [{ id: "C1", p: 0.3, T: 60 }, { id: "C2", p: 1.0, T: 60 }, { id: "C3", p: 1.0, T: 120 }];
  const BLTS = [50, 100, 150, 200];
  const kAt = (m, T) => m.k60 * (1 - 0.0008 * (T - 60));
  const rcAt = (m, c) => m.rc[c.p] * (c.T > 100 ? 0.9 : 1);
  const condLabel = (c) => `${c.p} MPa · ${c.T} °C`;

  // Planted problems, keyed "material|condition|BLT". Gold flags come from this list only.
  const PLANT = {
    "PC-6|C1|200": { type: "not steady", tau: 480, note: "run stopped about 2.4 time constants in" },
    "KG-2|C1|100": { type: "sensor offset", sensor: ["hot", 1, +0.35], note: "hot-bar sensor 2 reads 0.35 K high" },
    "PC-6|C3|50": { type: "sensor offset", sensor: ["cold", 3, -0.30], note: "cold-bar sensor 4 reads 0.30 K low" },
    "KG-2|C2|200": { type: "BLT at wrong load", bltFactor: 1.12, bltLoad: 0.1, note: "BLT entered from a 0.1 MPa measurement" },
    "ZP-4|C1|150": { type: "BLT at wrong load", bltFactor: 1.10, bltLoad: 0.1, note: "BLT entered from a 0.1 MPa measurement" },
    "ZP-4|C2|100": { type: "outlier sample", extraR: 6, note: "sample with a trapped void, +6 mm²K/W" },
    "KG-2|C3|150": { type: "outlier sample", extraR: 5, note: "sample with a trapped void, +5 mm²K/W" },
  };
  // Not a problem: a slow run that has settled. Gold says keep it; a too-strict steady-state rule flags it.
  const SLOW_OK = { "ZP-4|C3|200": 240 };

  // Reliability series: one ZP-4 sample at 1.0 MPa, 60 °C, measured after thermal cycling. Real pump-out growth
  // of +3.2 mm²K/W by 2000 cycles; from 1000 cycles on, cold-bar sensor 1 drifts low.
  const CYCLES = [0, 250, 500, 750, 1000, 1500, 2000];
  const DRIFT = { 1000: -0.05, 1500: -0.15, 2000: -0.30 };
  const REL_R0 = 100 / kAt(MATS[0], 60) + MATS[0].rc[1.0];
  const relGold = (c) => REL_R0 + 0.0016 * c;

  function makeRun(r, id, R, blt, cond, opts) {
    const tau = opts.tau || 150, reads = [];
    for (let i = 1; i <= NREAD; i++) {
      const e = Math.exp(-(i * DT) / tau), qh = Q * (1 + 0.4 * e), qc = Q * (1 - 0.4 * e), dT = R * 1e-6 * Q * (1 - e);
      const Ths = cond.T + dT / 2, Tcs = cond.T - dT / 2;
      const hot = XS.map((x) => Ths + (qh / K_BAR) * x / 1000 + NOISE * gauss(r));
      const cold = XS.map((x) => Tcs - (qc / K_BAR) * x / 1000 + NOISE * gauss(r));
      if (opts.sensor) (opts.sensor[0] === "hot" ? hot : cold)[opts.sensor[1]] += opts.sensor[2];
      if (opts.drift) cold[0] += opts.drift;
      reads.push({ t: i * DT, hot, cold });
    }
    return { id, reads };
  }

  function build() {
    const r = rng(5470); const runs = []; let n = 901;
    for (const c of CONDS) for (const m of MATS) for (const b of BLTS) {
      const key = `${m.id}|${c.id}|${b}`, pl = PLANT[key] || {};
      const bltTrue = +(b + 6 * (r() - 0.5)).toFixed(1);
      const Rsample = bltTrue / kAt(m, c.T) + rcAt(m, c) + 0.4 * gauss(r) + (pl.extraR || 0);
      const run = makeRun(r, `R-${n++}`, Rsample, bltTrue, c, { tau: pl.tau || SLOW_OK[key], sensor: pl.sensor });
      Object.assign(run, { key, mat: m.id, cond: c.id, p: c.p, T: c.T, bltTrue, blt: +(bltTrue * (pl.bltFactor || 1)).toFixed(1), bltLoad: pl.bltLoad || c.p, Rtrue: Rsample, plant: pl.type || null, plantNote: pl.note || "" });
      runs.push(run);
    }
    const rel = CYCLES.map((cy) => {
      const run = makeRun(r, `R-${n++}`, relGold(cy), 100, CONDS[1], { drift: DRIFT[cy] || 0 });
      return Object.assign(run, { cycles: cy, mat: "ZP-4", blt: 100, bltLoad: 1.0, p: 1.0, T: 60, Rtrue: relGold(cy), plant: DRIFT[cy] ? "sensor drift" : null, plantNote: DRIFT[cy] ? `cold-bar sensor 1 has drifted ${DRIFT[cy]} K` : "" });
    });
    return { runs, rel };
  }

  // ---------- analysis ----------
  function line(xs, ys) {
    const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
    const b = sxy / sxx, a = my - b * mx; const res = ys.map((y, i) => y - (a + b * xs[i]));
    return { a, b, rms: Math.sqrt(res.reduce((s, v) => s + v * v, 0) / n), res };
  }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  function windowAvg(run, from, to) { // readings [from, to), returns averaged hot and cold arrays
    const w = run.reads.slice(from, to);
    return { hot: XS.map((_, j) => mean(w.map((x) => x.hot[j]))), cold: XS.map((_, j) => mean(w.map((x) => x.cold[j]))) };
  }
  // Fit both bars, optionally without one sensor, extrapolate to the faces, return R in mm²K/W.
  function rFrom(av, drop) {
    const sel = (bar) => XS.map((x, j) => [x, av[bar][j], j]).filter((p) => !(drop && drop[0] === bar && drop[1] === p[2]));
    const h = sel("hot"), c = sel("cold");
    const fh = line(h.map((p) => p[0]), h.map((p) => p[1])), fc = line(c.map((p) => p[0]), c.map((p) => p[1]));
    const qh = fh.b * 1000 * K_BAR, qc = -fc.b * 1000 * K_BAR, q = (qh + qc) / 2;
    return { R: ((fh.a - fc.a) / q) * 1e6, qh, qc, imb: Math.abs(qh - qc) / q, rmsH: fh.rms, rmsC: fc.rms };
  }
  // Leave-one-out residual of each sensor: reading minus the line through the other three in the same bar.
  function loo(av) {
    const out = [];
    for (const bar of ["hot", "cold"]) XS.forEach((x, j) => { const o = XS.map((xx, k) => [xx, av[bar][k]]).filter((_, k) => k !== j); const f = line(o.map((p) => p[0]), o.map((p) => p[1])); out.push({ bar, j, r: av[bar][j] - (f.a + f.b * x) }); });
    return out;
  }
  // Sensor check: if a bar's fit is poor, find the single sensor whose removal makes the rest collinear.
  function sensorCheck(av) {
    for (const bar of ["hot", "cold"]) {
      const full = line(XS, av[bar]); if (full.rms < 0.02) continue;
      let best = null;
      XS.forEach((_, j) => { const xs = XS.filter((_, k) => k !== j), ys = av[bar].filter((_, k) => k !== j); const f = line(xs, ys); if (!best || f.rms < best.rms) best = { j, rms: f.rms }; });
      if (best.rms < 0.01) return [bar, best.j];
    }
    return null;
  }

  function analyseRun(run, v, forcedDrop) {
    const last = v.window === 1 ? windowAvg(run, NREAD - 1, NREAD) : windowAvg(run, NREAD - 5, NREAD);
    const flags = []; let drop = forcedDrop || null;
    if (!drop && v.sensor) { drop = sensorCheck(last); if (drop) flags.push(`sensor offset (${drop[0]} bar sensor ${drop[1] + 1} dropped)`); }
    const fin = rFrom(last, drop);
    let settledChange = null, excluded = false;
    if (v.steady) {
      const early = rFrom(windowAvg(run, NREAD - 10, NREAD - 5), drop);
      settledChange = Math.abs(fin.R - early.R) / fin.R;
      if (settledChange * 100 > v.tol || fin.imb > 0.03) { flags.push(`not steady (R moved ${(settledChange * 100).toFixed(2)} % in the last 5 min, hot/cold flux differ ${(fin.imb * 100).toFixed(1)} %)`); excluded = true; }
    }
    if (v.blt && run.bltLoad !== undefined && Math.abs(run.bltLoad - run.p) > 0.05) { flags.push(`BLT measured at ${run.bltLoad} MPa, test at ${run.p} MPa`); excluded = true; }
    return { R: fin.R, imb: fin.imb, settledChange, flags, excluded, drop };
  }

  function fitSeries(pts, v) {
    let use = pts.filter((p) => !p.a.excluded);
    if (v.outlier && use.length >= 4) {
      // If the series does not sit on a line, try leaving out each sample; drop the one that leaves the others collinear.
      const full = line(use.map((p) => p.run.blt), use.map((p) => p.a.R));
      if (full.rms > 1.5) {
        let best = null;
        use.forEach((p, i) => { const o = use.filter((_, k) => k !== i); const f = line(o.map((q) => q.run.blt), o.map((q) => q.a.R)); if (!best || f.rms < best.f.rms) best = { i, f }; });
        if (best.f.rms < 0.8) { const p = use[best.i]; const off = p.a.R - (best.f.a + best.f.b * p.run.blt); p.a.flags.push(`outlier sample (${off >= 0 ? "+" : ""}${off.toFixed(1)} mm²K/W off the line through the others)`); p.a.excluded = true; use = use.filter((_, k) => k !== best.i); }
      }
    }
    if (use.length < 2) return { k: NaN, rc: NaN, used: use.length };
    const f = line(use.map((p) => p.run.blt), use.map((p) => p.a.R));
    return { k: 1 / f.b, rc: f.a, used: use.length, slope: f.b };
  }

  function analyse(data, v) {
    const series = [];
    for (const c of CONDS) for (const m of MATS) {
      const pts = data.runs.filter((x) => x.cond === c.id && x.mat === m.id).map((run) => ({ run, a: analyseRun(run, v) }));
      const fit = fitSeries(pts, v);
      const gk = kAt(m, c.T), grc = rcAt(m, c);
      const okK = Math.abs(fit.k - gk) / gk * 100 <= TOL_K, okRc = Math.abs(fit.rc - grc) <= TOL_RC;
      series.push({ c, m, pts, fit, gk, grc, okK, okRc });
    }
    // Reliability: optional drift check on the leave-one-out residuals across the series.
    const relA = data.rel.map((run) => ({ run, av: windowAvg(run, v.window === 1 ? NREAD - 1 : NREAD - 5, NREAD) }));
    let driftFrom = -1, driftSensor = null;
    if (v.drift) {
      const L = relA.map((x) => loo(x.av)); const base = L[0].map((_, s) => mean(L.slice(0, 3).map((l) => l[s].r)));
      for (let i = 3; i < L.length && driftFrom < 0; i++) {
        const dev = L[i].map((l, s) => l.r - base[s]); const s = dev.reduce((b, d, k) => (Math.abs(d) > Math.abs(dev[b]) ? k : b), 0);
        const growing = L.slice(i).every((l, k, arr) => Math.abs(l[s].r - base[s]) > 0.03 && (k === 0 || Math.abs(l[s].r - base[s]) >= Math.abs(arr[k - 1][s].r - base[s])));
        if (Math.abs(dev[s]) > 0.03 && growing) { driftFrom = i; driftSensor = [L[i][s].bar, L[i][s].j]; }
      }
    }
    const rel = relA.map((x, i) => {
      const forced = driftFrom >= 0 && i >= driftFrom ? driftSensor : null;
      const a = analyseRun(x.run, v, forced);
      if (forced) a.flags.unshift(`sensor drift across the cycling series (${forced[0]} bar sensor ${forced[1] + 1} dropped from ${CYCLES[driftFrom]} cycles on)`);
      return { run: x.run, a };
    });
    return { series, rel };
  }

  function score(res) {
    const all = res.series.flatMap((s) => s.pts).concat(res.rel);
    const rows = all.map((p) => ({ p, gold: p.run.plant, got: p.a.flags.length > 0 }));
    const tp = rows.filter((x) => x.gold && x.got).length, fn = rows.filter((x) => x.gold && !x.got).length, fp = rows.filter((x) => !x.gold && x.got).length;
    const okSeries = res.series.filter((s) => s.okK && s.okRc).length;
    let rankOk = 0; const ranks = CONDS.map((c) => {
      const ss = res.series.filter((s) => s.c.id === c.id);
      const gold = ss.slice().sort((a, b) => b.gk - a.gk).map((s) => s.m.id), got = ss.slice().sort((a, b) => b.fit.k - a.fit.k).map((s) => s.m.id);
      const ok = gold.join() === got.join(); if (ok) rankOk++; return { c, gold, got, ok };
    });
    const r0 = res.rel[0].a.R, rEnd = res.rel[res.rel.length - 1].a.R;
    const relChange = (rEnd / r0 - 1) * 100, goldChange = (relGold(2000) / relGold(0) - 1) * 100;
    const relGap = res.rel.reduce((g, x) => { const d = x.a.R - relGold(x.run.cycles); return Math.abs(d) > Math.abs(g.d) ? { d, c: x.run.cycles } : g; }, { d: 0, c: 0 });
    return { rows, tp, fn, fp, okSeries, rankOk, ranks, relChange, goldChange, relGap };
  }

  const VERSIONS = {
    "Analysis 1.0": { window: 1, steady: false, tol: 1.5, sensor: false, blt: false, outlier: false, drift: false },
    "Analysis 1.1": { window: 5, steady: true, tol: 0.3, sensor: true, blt: false, outlier: false, drift: false },
    "Analysis 1.2": { window: 5, steady: true, tol: 1.5, sensor: true, blt: true, outlier: true, drift: true },
  };
  const CHECKS = [["steady", "Steady-state check"], ["sensor", "Sensor consistency check"], ["blt", "BLT load check"], ["outlier", "Outlier sample rejection"], ["drift", "Drift check over cycling"]];

  function seriesChart(s) {
    const W = 520, H = 250, L = 48, B = 34, T = 10, Rr = 12;
    const xs = s.pts.map((p) => p.run.blt), ys = s.pts.map((p) => p.a.R).concat(s.pts.map((p) => p.run.Rtrue));
    const x0 = 0, x1 = Math.max(...xs) * 1.1, y0 = 0, y1 = Math.max(...ys) * 1.12;
    const X = (v) => L + (v - x0) / (x1 - x0) * (W - L - Rr), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Thermal impedance against bond line thickness">`;
    for (let i = 0; i <= 4; i++) { const v = y0 + (y1 - y0) * i / 4; g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(0)}</text>`; }
    for (let v = 0; v <= x1; v += 50) g += `<text x="${X(v)}" y="${H - 16}" font-size="11" text-anchor="middle" fill="#5d6170">${v}</text>`;
    g += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">BLT entered, µm (y: R, mm²K/W)</text>`;
    g += `<line x1="${X(0)}" y1="${Y(s.grc)}" x2="${X(x1)}" y2="${Y(s.grc + x1 / s.gk)}" stroke="#5a9b78" stroke-width="2" stroke-dasharray="5 4"/>`;
    if (isFinite(s.fit.k)) g += `<line x1="${X(0)}" y1="${Y(s.fit.rc)}" x2="${X(x1)}" y2="${Y(s.fit.rc + x1 / s.fit.k)}" stroke="#2f5bea" stroke-width="2"/>`;
    s.pts.forEach((p) => { const cx = X(p.run.blt), cy = Y(p.a.R); g += p.a.excluded ? `<path d="M${cx - 5},${cy - 5}L${cx + 5},${cy + 5}M${cx - 5},${cy + 5}L${cx + 5},${cy - 5}" stroke="#c0392b" stroke-width="2"/>` : `<circle cx="${cx}" cy="${cy}" r="4.5" fill="#2f5bea"/>`; });
    return g + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;border-top:2px dashed #5a9b78;vertical-align:middle"></span> gold line (generating k and Rc)</span><span><span style="display:inline-block;width:14px;height:2px;background:#2f5bea;vertical-align:middle"></span> this version's fit</span><span style="color:#c0392b">✕ excluded by this version</span></div>`;
  }
  function relChart(res) {
    const W = 520, H = 220, L = 48, B = 34, T = 10, Rr = 12;
    const vals = res.rel.map((x) => x.a.R).concat(CYCLES.map(relGold)); const y0 = Math.min(...vals) * 0.97, y1 = Math.max(...vals) * 1.03;
    const X = (c) => L + c / 2000 * (W - L - Rr), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Thermal impedance over thermal cycles">`;
    for (let i = 0; i <= 4; i++) { const v = y0 + (y1 - y0) * i / 4; g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    CYCLES.forEach((c) => (g += `<text x="${X(c)}" y="${H - 16}" font-size="11" text-anchor="middle" fill="#5d6170">${c}</text>`));
    g += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">thermal cycles (y: R, mm²K/W)</text>`;
    const path = (pts, st) => `<path d="${pts.map(([c, v], i) => `${i ? "L" : "M"}${X(c).toFixed(1)},${Y(v).toFixed(1)}`).join("")}" fill="none" ${st}/>`;
    g += path(CYCLES.map((c) => [c, relGold(c)]), 'stroke="#5a9b78" stroke-width="2" stroke-dasharray="5 4"');
    g += path(res.rel.map((x) => [x.run.cycles, x.a.R]), 'stroke="#2f5bea" stroke-width="2"');
    res.rel.forEach((x) => (g += `<circle cx="${X(x.run.cycles)}" cy="${Y(x.a.R)}" r="4" fill="${x.a.flags.length ? "#c08a2c" : "#2f5bea"}"/>`));
    return g + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;border-top:2px dashed #5a9b78;vertical-align:middle"></span> gold</span><span><span style="display:inline-block;width:14px;height:2px;background:#2f5bea;vertical-align:middle"></span> this version</span><span style="color:#c08a2c">● flagged</span></div>`;
  }

  let DATA = null, cur = "Analysis 1.2", V = Object.assign({}, VERSIONS[cur]);
  const $ = (id) => document.getElementById(id);
  function drawControls() {
    $("ntq-ver").innerHTML = Object.keys(VERSIONS).map((n) => `<button class="${n === cur ? "on" : ""}" data-v="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "custom" ? "on" : ""}" data-v="custom">My settings</button>`;
    $("ntq-ver").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; if (cur !== "custom") V = Object.assign({}, VERSIONS[cur]); drawControls(); render(); }));
    $("ntq-checks").innerHTML = CHECKS.map(([k, l]) => `<label class="small"><input type="checkbox" data-k="${k}" ${V[k] ? "checked" : ""}> ${l}</label>`).join("") + `<label class="small">Steady if R moves under <input type="number" id="ntq-tol" min="0.05" max="10" step="0.05" value="${V.tol}" style="width:80px"> % in 5 min</label><label class="small"><input type="checkbox" id="ntq-win" ${V.window === 5 ? "checked" : ""}> Average the last 5 readings</label>`;
    $("ntq-checks").querySelectorAll("input[data-k]").forEach((el) => (el.onchange = () => { V[el.dataset.k] = el.checked; cur = "custom"; drawControls(); render(); }));
    $("ntq-tol").onchange = () => { V.tol = +$("ntq-tol").value || 1.5; cur = "custom"; drawControls(); render(); };
    $("ntq-win").onchange = () => { V.window = $("ntq-win").checked ? 5 : 1; cur = "custom"; drawControls(); render(); };
  }
  function render() {
    const res = analyse(DATA, V), sc = score(res);
    const sel = +$("ntq-series").value || 0; const s = res.series[sel];
    const nGold = sc.rows.filter((x) => x.gold).length;
    $("ntq-stats").innerHTML = `
      <div class="card"><div class="label">Series within tolerance</div><div class="stat">${sc.okSeries}/${res.series.length}</div><div class="note">k within ±${TOL_K} % and Rc within ±${TOL_RC} mm²K/W of the generating values.</div></div>
      <div class="card"><div class="label">Material ranking by k</div><div class="stat" style="color:${sc.rankOk === 3 ? "var(--good)" : "var(--bad)"}">${sc.rankOk}/3 <small>conditions right</small></div><div class="note">${sc.ranks.filter((r) => !r.ok).map((r) => `${condLabel(r.c)}: ${r.got.join(" > ")}`).join("<br>") || "Same order as the gold values everywhere."}</div></div>
      <div class="card"><div class="label">Runs flagged</div><div class="stat">${sc.tp}/${nGold} <small>planted problems caught</small></div><div class="note">${sc.fp} false alarm${sc.fp === 1 ? "" : "s"} · ${sc.fn} missed</div></div>`;
    $("ntq-table").innerHTML = `<table><tr><th>Condition</th><th>Material</th><th>k gold → this version (W/m·K)</th><th>Rc gold → this version (mm²K/W)</th><th>Points used</th><th></th></tr>${res.series.map((x, i) => `<tr${i === sel ? ' style="background:var(--accent-soft)"' : ""}><td>${condLabel(x.c)}</td><td>${esc(x.m.name)}</td><td class="mono">${x.gk.toFixed(2)} → <b>${x.fit.k.toFixed(2)}</b> <span class="note">${((x.fit.k / x.gk - 1) * 100).toFixed(1)} %</span></td><td class="mono">${x.grc.toFixed(2)} → <b>${x.fit.rc.toFixed(2)}</b></td><td class="mono">${x.fit.used}/4</td><td><span class="pill ${x.okK && x.okRc ? "good" : "bad"}">${x.okK && x.okRc ? "within" : !x.okK && !x.okRc ? "k and Rc off" : !x.okK ? "k off" : "Rc off"}</span></td></tr>`).join("")}</table>`;
    $("ntq-chart").innerHTML = `<div class="label">${esc(s.m.name)}, ${condLabel(s.c)}: R against BLT</div>${seriesChart(s)}<div class="small" style="margin-top:6px">${s.pts.map((p) => `<div><span class="mono">${p.run.id}</span> BLT ${p.run.blt} µm, R ${p.a.R.toFixed(2)} ${p.a.flags.length ? `<span class="pill warn">${esc(p.a.flags.join("; "))}</span>` : ""}${p.run.plant ? ` <span class="note">planted: ${esc(p.run.plantNote)}</span>` : ""}</div>`).join("")}</div>`;
    const verdict = (x) => (x.gold && x.got ? '<span class="pill good">caught</span>' : x.gold ? '<span class="pill bad">missed</span>' : '<span class="pill warn">false alarm</span>');
    const shown = sc.rows.filter((x) => x.gold || x.got);
    $("ntq-flags").innerHTML = `<table><tr><th>Run</th><th>Where</th><th>Planted problem</th><th>What this version said</th><th></th></tr>${shown.map((x) => { const r = x.p.run; return `<tr><td class="mono">${r.id}</td><td class="small">${r.cycles !== undefined ? `reliability, ${r.cycles} cycles` : `${esc(r.mat)}, ${r.p} MPa · ${r.T} °C, ${r.blt} µm`}</td><td class="small">${r.plant ? `<b>${esc(r.plant)}</b>: ${esc(r.plantNote)}` : '<span class="note">none (clean run)</span>'}</td><td class="small">${x.got ? esc(x.p.a.flags.join("; ")) : '<span class="note">no flag</span>'}</td><td>${verdict(x)}</td></tr>`; }).join("")}</table>`;
    $("ntq-rel").innerHTML = `<div class="label">Reliability series: ZP-4, 100 µm, 1.0 MPa · 60 °C</div>${relChart(res)}<p class="small">R change from 0 to 2000 cycles: gold <b>+${sc.goldChange.toFixed(1)} %</b>, this version <b style="color:${Math.abs(sc.relChange - sc.goldChange) > 2 ? "var(--bad)" : "var(--good)"}">${sc.relChange >= 0 ? "+" : ""}${sc.relChange.toFixed(1)} %</b>. Largest gap to gold at any checkpoint: <b style="color:${Math.abs(sc.relGap.d) > 0.3 ? "var(--bad)" : "var(--good)"}">${sc.relGap.d >= 0 ? "+" : ""}${sc.relGap.d.toFixed(2)} mm²K/W</b> at ${sc.relGap.c} cycles.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    DATA = build();
    $("ntq-series").innerHTML = CONDS.flatMap((c) => MATS.map((m) => `<option>${esc(m.name)}, ${condLabel(c)}</option>`)).map((o, i) => o.replace("<option>", `<option value="${i}"${i === 4 ? " selected" : ""}>`)).join("");
    $("ntq-series").onchange = render;
    drawControls(); render();
  });
})();
