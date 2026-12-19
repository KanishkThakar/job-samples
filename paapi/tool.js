/* Channel measurement backtest (demo). Three synthetic brands with three years of weekly spend and conversions, where
   the true incremental effect, carryover and saturation of every channel is set on purpose, plus planted traps
   (seasonal budgets, brand search that harvests TV demand, affiliates that claim search sales, tracking loss on social).
   Five measurement versions (platform-reported, last click, and three MMMs, one calibrated by lift tests) are refitted
   month by month and scored on channel effects and on the budget split they would recommend. All data is generated in
   the browser from a seeded random number generator. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const W = 156, MONTH = 4, START = 108, ORIGINS = 12, WARM = 8; // weeks; backtest = last 12 four-week months
  const CH = [["tv", "TV"], ["brand", "Brand search"], ["generic", "Generic search"], ["social", "Paid social"], ["aff", "Affiliates"], ["display", "Display"]];
  const KEYS = CH.map((c) => c[0]), NAME = Object.fromEntries(CH);
  const hill = (a, K, s) => (a <= 0 ? 0 : Math.pow(a, s) / (Math.pow(a, s) + Math.pow(K, s)));

  // True channel parameters: beta = most incremental conversions a week at full saturation, K = adstock at half
  // saturation (£k), lam = weekly carryover, s = curve shape, spend = typical weekly spend (£k) for planned channels.
  const BRANDS = [
    { name: "Larkfold Home (homeware, synthetic)", seed: 11, base: 1800, growth: 0.15, amp: 0.35, peak: 47, cpc: 0.012, comm: 0.018,
      p: { tv: { beta: 900, K: 160, s: 1.2, lam: 0.7, spend: 55 }, brand: { beta: 70, K: 12, s: 1, lam: 0 }, generic: { beta: 520, K: 14, s: 1, lam: 0.1, spend: 26 }, social: { beta: 700, K: 45, s: 1, lam: 0.4, spend: 14 }, aff: { beta: 45, K: 5, s: 1, lam: 0 }, display: { beta: 110, K: 22, s: 1, lam: 0.3, spend: 9 } } },
    { name: "Quillabee (pet food subscription, synthetic)", seed: 23, base: 1100, growth: 0.3, amp: 0.2, peak: 2, cpc: 0.010, comm: 0.022,
      p: { tv: { beta: 380, K: 110, s: 1.2, lam: 0.6, spend: 30 }, brand: { beta: 40, K: 8, s: 1, lam: 0 }, generic: { beta: 300, K: 12, s: 1, lam: 0.1, spend: 16 }, social: { beta: 950, K: 38, s: 1, lam: 0.4, spend: 30 }, aff: { beta: 35, K: 4, s: 1, lam: 0 }, display: { beta: 80, K: 14, s: 1, lam: 0.3, spend: 10 } } },
    { name: "Tessivo Travel (holidays, synthetic)", seed: 37, base: 950, growth: 0.05, amp: 0.5, peak: 3, cpc: 0.020, comm: 0.030,
      p: { tv: { beta: 650, K: 140, s: 1.2, lam: 0.75, spend: 70 }, brand: { beta: 55, K: 15, s: 1, lam: 0 }, generic: { beta: 420, K: 20, s: 1, lam: 0.1, spend: 34 }, social: { beta: 260, K: 18, s: 1, lam: 0.4, spend: 12 }, aff: { beta: 30, K: 6, s: 1, lam: 0 }, display: { beta: 60, K: 16, s: 1, lam: 0.3, spend: 12 } } },
  ];
  const TRAPS = [
    ["align", "Budgets rise in the seasonal peak"],
    ["harvest", "Brand search harvests demand TV created"],
    ["affclaim", "Affiliates claim sales paid search won"],
    ["track", "Tracking loss on paid social"],
  ];

  function adstock(xs, lam) { const a = []; let prev = 0; for (const x of xs) { prev = x + lam * prev; a.push(prev); } return a; }

  function generate(B, T) {
    const r = rng(B.seed); const P = B.p;
    const season = (t) => Math.cos((2 * Math.PI * (t - B.peak)) / 52), peakf = (t) => Math.pow(Math.max(0, season(t)), 2);
    const base = [], spend = Object.fromEntries(KEYS.map((k) => [k, []]));
    for (let t = 0; t < W; t++) {
      base.push(B.base * (1 + (B.growth * t) / W) * (1 + B.amp * (0.5 * season(t) + peakf(t))));
      const mult = T.align ? 1 + 0.9 * peakf(t) : 1 + 0.45 * (1 + Math.sin((2 * Math.PI * t) / 37)); // same spread, unrelated to season
      const flight = t % 13 < 5 || (T.align && peakf(t) > 0.55);
      spend.tv.push(flight ? P.tv.spend * (0.85 + 0.3 * r()) : 0);
      spend.generic.push(P.generic.spend * mult * (0.75 + 0.5 * r()));
      spend.social.push(r() < 0.06 ? 0 : P.social.spend * (T.align ? 1 + 0.7 * peakf(t) : 1 + 0.35 * (1 + Math.sin((2 * Math.PI * (t + 9)) / 29))) * (0.7 + 0.6 * r()));
      spend.display.push(P.display.spend * (0.5 + r()));
    }
    const inc = {}; const ad = {};
    for (const k of ["tv", "generic", "social", "display"]) { ad[k] = adstock(spend[k], P[k].lam); inc[k] = ad[k].map((a) => P[k].beta * hill(a, P[k].K, P[k].s)); }
    const harvestShare = T.harvest ? 0.6 : 0.1, affShare = T.affclaim ? 0.35 : 0.05, loss = T.track ? 0.45 : 0.05;
    for (let t = 0; t < W; t++) {
      spend.brand.push(B.cpc * (base[t] + (T.harvest ? 1 : 0.15) * inc.tv[t]) * (0.9 + 0.2 * r()));
      spend.aff.push(B.comm * (0.08 * base[t] + affShare * inc.generic[t]) * (0.9 + 0.2 * r()) + B.comm * 20);
    }
    for (const k of ["brand", "aff"]) { ad[k] = adstock(spend[k], P[k].lam); inc[k] = ad[k].map((a) => P[k].beta * hill(a, P[k].K, P[k].s)); }
    const y = [], reported = Object.fromEntries(KEYS.map((k) => [k, []])), lastClick = Object.fromEntries(KEYS.map((k) => [k, []])), direct = [];
    for (let t = 0; t < W; t++) {
      const b = base[t] * (1 + 0.025 * gauss(r)); const sumInc = KEYS.reduce((a, k) => a + inc[k][t], 0);
      y.push(b + sumInc);
      reported.tv.push(0);
      reported.brand.push(inc.brand[t] + 0.3 * base[t] + harvestShare * inc.tv[t]);
      reported.generic.push(inc.generic[t] + 0.1 * base[t]);
      reported.social.push((inc.social[t] + 0.15 * base[t]) * (1 - loss));
      reported.aff.push(inc.aff[t] + 0.08 * base[t] + affShare * inc.generic[t]);
      reported.display.push(inc.display[t] + 0.1 * base[t]);
      lastClick.tv.push(0);
      lastClick.brand.push(inc.brand[t] + harvestShare * inc.tv[t] + 0.22 * b);
      lastClick.generic.push(inc.generic[t] * (1 - affShare) + 0.05 * b);
      lastClick.social.push(inc.social[t] * (1 - loss));
      lastClick.aff.push(inc.aff[t] + affShare * inc.generic[t] + 0.06 * b);
      lastClick.display.push(0.25 * inc.display[t]);
      direct.push(y[t] - KEYS.reduce((a, k) => a + lastClick[k][t], 0));
    }
    const lifts = [["brand", 70], ["social", 84], ["aff", 96]].map(([k, w]) => ({ k, week: w, spend: spend[k][w], measured: inc[k][w] * (1 + 0.08 * gauss(r)), truth: inc[k][w] }));
    return { B, T, base, spend, inc, y, reported, lastClick, direct, lifts };
  }

  // ---------- least squares with non-negative channel coefficients ----------
  function solve(A, b) {
    const n = b.length; const M = A.map((row, i) => row.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c] || 1e-12;
      for (let i = 0; i < n; i++) if (i !== c) { const f = M[i][c] / d; if (f) for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j]; }
    }
    return M.map((row, i) => row[n] / (row[i] || 1e-12));
  }
  function nnls(X, y, chanCols) {
    let active = X[0].map((_, j) => j);
    for (let it = 0; it < 8; it++) {
      const p = active.length; const A = Array.from({ length: p }, () => Array(p).fill(0)), b = Array(p).fill(0);
      for (let i = 0; i < X.length; i++) { const row = X[i]; for (let a = 0; a < p; a++) { const xa = row[active[a]]; if (!xa) continue; b[a] += xa * y[i]; for (let c = a; c < p; c++) A[a][c] += xa * row[active[c]]; } }
      for (let a = 0; a < p; a++) { for (let c = 0; c < a; c++) A[a][c] = A[c][a]; A[a][a] += 1e-6 * (1 + A[a][a]); }
      const coef = solve(A, b); const full = Array(X[0].length).fill(0); active.forEach((j, a) => (full[j] = coef[a]));
      const neg = chanCols.filter((j) => full[j] < 0).sort((u, v) => full[u] - full[v]);
      if (!neg.length) return full; active = active.filter((j) => j !== neg[0]);
    }
    return Array(X[0].length).fill(0);
  }

  // ---------- measurement versions ----------
  const ASSUMED_LAM = { tv: 0.6, brand: 0, generic: 0, social: 0.3, aff: 0, display: 0.3 };
  function mmmFeatures(D, s) {
    const f = {}, K = {};
    for (const k of KEYS) {
      const a = adstock(D.spend[k], ASSUMED_LAM[k]); const pos = a.slice(WARM, s).filter((v) => v > 0);
      K[k] = pos.reduce((u, v) => u + v, 0) / Math.max(1, pos.length); f[k] = a.map((v) => hill(v, K[k], 1));
    }
    return { f, K };
  }
  function fitMMM(D, s, kind) {
    const rows = [], ys = [];
    let feats = null;
    if (kind === "linear") {
      for (let t = WARM; t < s; t++) { rows.push([1].concat(KEYS.map((k) => D.spend[k][t]))); ys.push(D.y[t]); }
      const coef = nnls(rows, ys, KEYS.map((_, i) => i + 1));
      const c = Object.fromEntries(KEYS.map((k, i) => [k, coef[i + 1]]));
      return { effect: (k, t) => c[k] * D.spend[k][t], resp: (k, x) => c[k] * x };
    }
    feats = mmmFeatures(D, s); const nCtl = 6;
    const ctl = (t) => [1, t / W, Math.sin((2 * Math.PI * t) / 52), Math.cos((2 * Math.PI * t) / 52), Math.sin((4 * Math.PI * t) / 52), Math.cos((4 * Math.PI * t) / 52)];
    for (let t = WARM; t < s; t++) { rows.push(ctl(t).concat(KEYS.map((k) => feats.f[k][t]))); ys.push(D.y[t]); }
    if (kind === "calibrated") {
      const w = Math.sqrt(30); // each lift test counts like 30 weeks of data
      for (const L of D.lifts) if (L.week < s) { const row = Array(nCtl + KEYS.length).fill(0); row[nCtl + KEYS.indexOf(L.k)] = feats.f[L.k][L.week] * w; rows.push(row); ys.push(L.measured * w); }
    }
    const coef = nnls(rows, ys, KEYS.map((_, i) => nCtl + i));
    const c = Object.fromEntries(KEYS.map((k, i) => [k, coef[nCtl + i]]));
    return { effect: (k, t) => c[k] * feats.f[k][t], resp: (k, x) => c[k] * hill(x / (1 - ASSUMED_LAM[k]), feats.K[k], 1) };
  }
  function attribution(D, src) {
    return (s) => {
      const avg = Object.fromEntries(KEYS.map((k) => { let e = 0, sp = 0; for (let t = s; t < s + MONTH; t++) { e += D[src][k][t]; sp += D.spend[k][t]; } return [k, sp ? e / sp : 0]; }));
      return { effect: (k, t) => D[src][k][t], resp: (k, x) => avg[k] * x };
    };
  }
  const METHODS = [
    ["platform", "Platform-reported conversions", (D) => attribution(D, "reported")],
    ["lastclick", "Last-click attribution", (D) => attribution(D, "lastClick")],
    ["linear", "MMM v1: linear, no seasonality", (D) => (s) => fitMMM(D, s, "linear")],
    ["mmm", "MMM v2: carryover, saturation, seasonality", (D) => (s) => fitMMM(D, s, "mmm")],
    ["calibrated", "MMM v3: v2 calibrated by lift tests", (D) => (s) => fitMMM(D, s, "calibrated")],
  ];

  // ---------- budget split ----------
  const trueResp = (B, k, x) => { const p = B.p[k]; return p.beta * hill(x / (1 - p.lam), p.K, p.s); };
  function allocate(cur, respFn) {
    const total = KEYS.reduce((a, k) => a + cur[k], 0), step = total / 400;
    const x = Object.fromEntries(KEYS.map((k) => [k, 0.5 * cur[k]])); let left = total - KEYS.reduce((a, k) => a + x[k], 0);
    while (left > 1e-9) {
      const st = Math.min(step, left); let best = null, gain = -Infinity;
      for (const k of KEYS) { if (x[k] + st > 1.5 * cur[k] + 1e-9) continue; const g = respFn(k, x[k] + st) - respFn(k, x[k]); if (g > gain + 1e-12) { gain = g; best = k; } }
      if (!best) break; x[best] += st; left -= st;
    }
    return x;
  }
  const totalTrue = (B, x) => KEYS.reduce((a, k) => a + trueResp(B, k, x[k]), 0);

  // ---------- backtest ----------
  function backtest(D) {
    const out = {}; const B = D.B;
    for (const [id, , make] of METHODS) {
      const m = make(D); const months = [];
      for (let o = 0; o < ORIGINS; o++) {
        const s = START + o * MONTH; const fit = m(s);
        const est = {}, tru = {};
        for (const k of KEYS) { est[k] = 0; tru[k] = 0; for (let t = s; t < s + MONTH; t++) { est[k] += fit.effect(k, t); tru[k] += D.inc[k][t]; } }
        const err = KEYS.reduce((a, k) => a + Math.abs(est[k] - tru[k]), 0) / KEYS.reduce((a, k) => a + tru[k], 0);
        const cur = Object.fromEntries(KEYS.map((k) => [k, D.spend[k].slice(s + MONTH - 13, s + MONTH).reduce((a, v) => a + v, 0) / 13]));
        const split = allocate(cur, fit.resp), best = allocate(cur, (k, x) => trueResp(B, k, x));
        const c0 = totalTrue(B, cur), cb = totalTrue(B, best), cm = totalTrue(B, split);
        months.push({ s, est, tru, err, cur, split, best, c0, cb, cm, gain: cb - c0 > 1e-9 ? (cm - c0) / (cb - c0) : 0 });
      }
      const sum = (k, f) => months.reduce((a, mo) => a + mo[f][k], 0);
      out[id] = { months, err: months.reduce((a, mo) => a + mo.err, 0) / ORIGINS, gain: months.reduce((a, mo) => a + mo.gain, 0) / ORIGINS,
        ratio: Object.fromEntries(KEYS.map((k) => [k, sum(k, "est") / sum(k, "tru")])), est: Object.fromEntries(KEYS.map((k) => [k, sum(k, "est")])), tru: Object.fromEntries(KEYS.map((k) => [k, sum(k, "tru")])) };
    }
    return out;
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const COLORS = ["#8b93a7", "#c08a2c", "#a15fb0", "#5a9b78", "#2f5bea"];
  const f0 = (v) => Math.round(v).toLocaleString("en-GB"), pctS = (v) => { const r = Math.round(100 * v); return `${r < 0 ? "-" : ""}${Math.abs(r)}%`; };
  const ratioS = (v) => (isFinite(v) ? `${v.toFixed(2)}×` : "n/a");
  let state = { brand: 0, method: "calibrated", traps: { align: true, harvest: true, affclaim: true, track: true } }, D = null, RES = null;

  function board() {
    const bestErr = Math.min(...METHODS.map((m) => RES[m[0]].err)), bestGain = Math.max(...METHODS.map((m) => RES[m[0]].gain));
    const hi = (on) => (on ? ' style="background:var(--good-soft)"' : "");
    return `<div class="tablewrap"><table><tr><th>Version</th><th>Channel effect error</th><th>TV credit</th><th>Brand search credit</th><th>Affiliates credit</th><th>Paid social credit</th><th>Budget gain captured</th></tr>${METHODS.map(([id, name]) => {
      const R = RES[id]; return `<tr${id === state.method ? ' style="outline:2px solid var(--accent)"' : ""}><td><a href="#" data-m="${id}">${esc(name)}</a></td><td class="mono"${hi(R.err === bestErr)}>${pctS(R.err)}</td>${["tv", "brand", "aff", "social"].map((k) => `<td class="mono">${ratioS(R.ratio[k])}</td>`).join("")}<td class="mono"${hi(R.gain === bestGain)}>${pctS(R.gain)}</td></tr>`; }).join("")}</table></div>
      <div class="note small" style="margin-top:6px">Error: sum over channels of |estimated − true incremental conversions| ÷ true total, averaged over ${ORIGINS} months. Credit: estimated ÷ true incremental conversions over the backtest (1.00× is right). Gain captured: of the extra conversions the best split would add over the current mix, the share this version's split adds, judged on the true curves (negative means it loses conversions).</div>`;
  }
  function bars() {
    const R = RES[state.method]; const max = Math.max(...KEYS.flatMap((k) => [R.est[k], R.tru[k]])) * 1.1 || 1;
    const Wd = 560, H = 230, L = 110, Rm = 12, rowH = (H - 20) / KEYS.length, x = (v) => L + (Math.max(0, v) / max) * (Wd - L - Rm);
    let s = `<svg viewBox="0 0 ${Wd} ${H}" width="100%" role="img" aria-label="True versus estimated incremental conversions by channel">`;
    KEYS.forEach((k, i) => { const y0 = 6 + i * rowH; s += `<text x="${L - 8}" y="${y0 + rowH / 2 + 4}" font-size="12" text-anchor="end" fill="#17181c">${NAME[k]}</text><rect x="${L}" y="${y0 + 3}" width="${x(R.tru[k]) - L}" height="${rowH / 2 - 4}" fill="#17181c" opacity="0.8"/><rect x="${L}" y="${y0 + rowH / 2}" width="${x(R.est[k]) - L}" height="${rowH / 2 - 4}" fill="#2f5bea"/><text x="${x(Math.max(R.tru[k], R.est[k])) + 4}" y="${y0 + rowH / 2 + 4}" font-size="11" fill="#5d6170">${ratioS(R.est[k] / R.tru[k])}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:8px;background:#17181c;opacity:.8"></span> true incremental</span><span><span style="display:inline-block;width:12px;height:8px;background:#2f5bea"></span> ${esc(METHODS.find((m) => m[0] === state.method)[1])}</span></div>`;
  }
  function roll() {
    const all = METHODS.map((m) => RES[m[0]].months.map((mo) => mo.err)); const hi = Math.min(3, Math.max(...all.flat())) * 1.08;
    const Wd = 560, H = 230, L = 40, B = 28, T = 10, R = 10, x = (i) => L + (i / (ORIGINS - 1)) * (Wd - L - R), y = (v) => T + (1 - Math.min(v, hi) / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${Wd} ${H}" width="100%" role="img" aria-label="Channel effect error by backtest month">`;
    for (let i = 0; i <= 4; i++) { const v = (hi * i) / 4; s += `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(100 * v)}%</text>`; }
    for (let i = 0; i < ORIGINS; i++) s += `<text x="${x(i)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#5d6170">${i + 1}</text>`;
    METHODS.forEach(([id], j) => { s += `<path d="${RES[id].months.map((mo, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(mo.err).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[j]}" stroke-width="${id === state.method ? 3 : 1.6}"/>`; });
    return s + `</svg><div class="row small" style="gap:12px">${METHODS.map(([, n], j) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[j]};vertical-align:middle"></span> ${esc(n.split(":")[0])}</span>`).join("")}</div><div class="note small">Backtest month (4 weeks each), refitted on all weeks before it. Values above ${Math.round(100 * hi)}% are drawn at the top.</div>`;
  }
  function budget() {
    const mo = RES[state.method].months[ORIGINS - 1], name = METHODS.find((m) => m[0] === state.method)[1];
    const cell = (v, c) => `<td class="mono">£${v.toFixed(1)}k <span class="note">${c ? `${v >= c ? "+" : ""}${Math.round((100 * (v - c)) / c)}%` : ""}</span></td>`;
    return `<div class="tablewrap"><table><tr><th>Channel (weekly spend)</th><th>Current mix</th><th>Best split on the true curves</th><th>${esc(name)}</th></tr>${KEYS.map((k) => `<tr><td>${NAME[k]}</td><td class="mono">£${mo.cur[k].toFixed(1)}k</td>${cell(mo.best[k], mo.cur[k])}${cell(mo.split[k], mo.cur[k])}</tr>`).join("")}
      <tr><th>True incremental conversions a week</th><th class="mono">${f0(mo.c0)}</th><th class="mono">${f0(mo.cb)}</th><th class="mono" style="color:${mo.cm < mo.c0 ? "var(--bad)" : "inherit"}">${f0(mo.cm)}</th></tr></table></div>
      <div class="note small" style="margin-top:6px">Last backtest month (weeks ${mo.s + 1} to ${mo.s + MONTH}). Same total budget; every channel kept between half and one and a half times its current spend; steady-state response, so carryover is included.</div>`;
  }
  function truth() {
    const P = D.B.p;
    const avgSpend = (k) => D.spend[k].reduce((a, v) => a + v, 0) / W, avgInc = (k) => D.inc[k].reduce((a, v) => a + v, 0) / W;
    const claimed = KEYS.reduce((a, k) => a + D.reported[k].reduce((u, v) => u + v, 0), 0), incSum = KEYS.reduce((a, k) => a + avgInc(k) * W, 0), ySum = D.y.reduce((a, v) => a + v, 0);
    return `<div class="tablewrap"><table><tr><th>Channel</th><th>Average spend a week</th><th>True incremental conversions a week</th><th>Carryover per week</th><th>Half-saturation (adstock, £k)</th><th>Most conversions a week at saturation</th></tr>${KEYS.map((k) => `<tr><td>${NAME[k]}</td><td class="mono">£${avgSpend(k).toFixed(1)}k</td><td class="mono">${f0(avgInc(k))}</td><td class="mono">${P[k].lam}</td><td class="mono">${P[k].K}</td><td class="mono">${P[k].beta}</td></tr>`).join("")}</table></div>
      <div class="small" style="margin-top:8px">Over the three years: ${f0(ySum)} conversions, ${f0(incSum)} of them caused by paid media, and platforms claim ${f0(claimed)} (${(claimed / incSum).toFixed(1)}× what paid media actually caused). Brand search and affiliate spend are not planned: they follow demand (cost per click on brand searches, commission on claimed sales).</div>
      <div class="label" style="margin-top:12px">Lift tests the calibrated MMM may use</div><div class="tablewrap"><table><tr><th>Channel</th><th>Week</th><th>Spend that week</th><th>Measured incremental conversions</th><th>True value</th></tr>${D.lifts.map((L) => `<tr><td>${NAME[L.k]}</td><td class="mono">${L.week + 1}</td><td class="mono">£${L.spend.toFixed(1)}k</td><td class="mono">${f0(L.measured)}</td><td class="mono">${f0(L.truth)}</td></tr>`).join("")}</table></div>`;
  }
  function scoreOwn() {
    let o; try { o = JSON.parse($("ppi-ta").value); } catch (e) { $("ppi-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const names = Object.fromEntries(CH.map(([k, n]) => [n.toLowerCase(), k]).concat(KEYS.map((k) => [k, k])));
    const pick = (obj) => { const r = {}; for (const [n, v] of Object.entries(obj || {})) { const k = names[String(n).toLowerCase()]; if (k && isFinite(+v)) r[k] = +v; } return r; };
    const eff = pick(o.effects), sp = pick(o.split); const mo = RES.calibrated.months[ORIGINS - 1];
    const missing = KEYS.filter((k) => eff[k] === undefined);
    if (missing.length) { $("ppi-msg").innerHTML = `<span class="err">effects needs a number for every channel; missing ${missing.map((k) => NAME[k]).join(", ")}.</span>`; return; }
    const tru = Object.fromEntries(KEYS.map((k) => [k, mo.tru[k] / MONTH]));
    const err = KEYS.reduce((a, k) => a + Math.abs(eff[k] - tru[k]), 0) / KEYS.reduce((a, k) => a + tru[k], 0);
    let line = `Channel effect error ${pctS(err)} (the built-in versions score ${METHODS.map(([id, n]) => `${n.split(":")[0]} ${pctS(RES[id].months[ORIGINS - 1].err)}`).join(", ")} on this month).`;
    if (KEYS.every((k) => sp[k] !== undefined)) {
      const tot = KEYS.reduce((a, k) => a + mo.cur[k], 0), given = KEYS.reduce((a, k) => a + sp[k], 0);
      const x = Object.fromEntries(KEYS.map((k) => [k, (sp[k] * tot) / (given || 1)]));
      const cm = totalTrue(D.B, x), g = (cm - mo.c0) / (mo.cb - mo.c0);
      line += ` Your split${Math.abs(given - tot) > 0.01 * tot ? ` (rescaled from £${given.toFixed(1)}k to the £${tot.toFixed(1)}k budget)` : ""} gives ${f0(cm)} true incremental conversions a week: ${pctS(g)} of the possible gain.`;
    } else line += " Add a split with weekly spend (£k) for every channel to score a budget move.";
    $("ppi-msg").textContent = line;
  }
  function template() {
    const mo = RES.calibrated.months[ORIGINS - 1];
    return JSON.stringify({ month: `weeks ${mo.s + 1} to ${mo.s + MONTH}`, effects: Object.fromEntries(KEYS.map((k) => [NAME[k], 0])), split: Object.fromEntries(KEYS.map((k) => [NAME[k], +mo.cur[k].toFixed(1)])) }, null, 1);
  }

  function compute() { D = generate(BRANDS[state.brand], state.traps); RES = backtest(D); }
  function render() {
    $("ppi-board").innerHTML = board(); $("ppi-bars").innerHTML = bars(); $("ppi-roll").innerHTML = roll(); $("ppi-budget").innerHTML = budget(); $("ppi-truth").innerHTML = truth();
    $("ppi-m").value = state.method;
  }
  function refresh() { compute(); render(); $("ppi-ta").value = template(); $("ppi-msg").textContent = ""; }
  window.addEventListener("DOMContentLoaded", () => {
    $("ppi-brand").innerHTML = BRANDS.map((b, i) => `<option value="${i}">${esc(b.name)}</option>`).join("");
    $("ppi-m").innerHTML = METHODS.map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join("");
    $("ppi-traps").innerHTML = TRAPS.map(([k, n]) => `<label class="small" style="margin-right:14px;white-space:nowrap"><input type="checkbox" id="ppi-t-${k}" checked> ${esc(n)}</label>`).join("");
    $("ppi-brand").onchange = () => { state.brand = +$("ppi-brand").value; refresh(); };
    $("ppi-m").onchange = () => { state.method = $("ppi-m").value; render(); };
    TRAPS.forEach(([k]) => ($(`ppi-t-${k}`).onchange = () => { state.traps[k] = $(`ppi-t-${k}`).checked; refresh(); }));
    $("ppi-board").onclick = (e) => { const a = e.target.closest("[data-m]"); if (a) { e.preventDefault(); state.method = a.getAttribute("data-m"); render(); } };
    $("ppi-go").onclick = scoreOwn;
    refresh();
  });
})();
