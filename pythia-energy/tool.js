/* Probabilistic solar forecast backtest (demo). Six invented Dutch PV sites, Feb to May, hourly. Day-ahead quantile
   forecasts from a climatology baseline, a persistence baseline and two stand-in model versions are scored in time order
   on pinball loss, coverage at each quantile and interval coverage by weather regime, with hard cases flagged on purpose
   (cloud fronts, snow and frost, curtailment, the daylight-saving change, a short-history site, sensor gaps).
   Weather, sites and power are synthetic; the clear-sky and sun-position formulas are standard textbook ones.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const clip = (v, a, b) => Math.max(a, Math.min(b, v));
  const qtl = (sorted, p) => { if (!sorted.length) return NaN; const i = p * (sorted.length - 1), lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };
  const median = (a) => qtl(a.slice().sort((x, y) => x - y), 0.5);
  const RAD = Math.PI / 180;

  const D0 = Date.UTC(2025, 1, 1), NDAYS = 120, WARM = 21, WIN = 21;
  const Q = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95], Z = [-1.645, -1.2816, -0.6745, 0, 0.6745, 1.2816, 1.645];
  const dateOf = (d) => new Date(D0 + d * 864e5).toISOString().slice(0, 10);
  const DST = Math.round((Date.UTC(2025, 2, 30) - D0) / 864e5); // last Sunday of March: CET (UTC+1) becomes CEST (UTC+2)
  const off = (d) => (d >= DST ? 2 : 1);
  const SITES = [
    { id: "NL-01", name: "polder roof, south-facing", lat: 52.0, lon: 4.4, cap: 1800, pr: 0.84, ew: false },
    { id: "NL-02", name: "barn roof, south-facing", lat: 53.1, lon: 5.8, cap: 900, pr: 0.82, ew: false, outage: [39, 41] },
    { id: "NL-03", name: "ground mount on a congested feeder", lat: 52.6, lon: 6.5, cap: 4800, pr: 0.86, ew: false, curtail: true },
    { id: "NL-04", name: "warehouse roof, south-facing", lat: 51.6, lon: 5.1, cap: 2600, pr: 0.83, ew: false },
    { id: "NL-05", name: "coastal carport", lat: 52.4, lon: 4.6, cap: 700, pr: 0.8, ew: false },
    { id: "NL-06", name: "new east-west roof", lat: 51.9, lon: 6.1, cap: 1500, pr: 0.7, ew: true, start: 86 },
  ];

  // Sun position (Cooper declination, standard equation of time) and Haurwitz clear-sky GHI, at the middle of each UTC hour.
  function sun(lat, lon, d, h) {
    const n = 32 + d, decl = 23.45 * Math.sin(RAD * (360 / 365) * (284 + n)), B = RAD * (360 * (n - 81)) / 364;
    const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    const st = h + 0.5 + lon / 15 + eot / 60, w = RAD * 15 * (st - 12);
    const cz = Math.sin(RAD * lat) * Math.sin(RAD * decl) + Math.cos(RAD * lat) * Math.cos(RAD * decl) * Math.cos(w);
    return { cz, ghi: cz > 0.01 ? 1098 * cz * Math.exp(-0.057 / cz) : 0 };
  }

  // ---- Weather: one regional day type, fronts that pass west to east, snow and frost planted on purpose ----
  const R = rng(20250201), REG = [], DAY = [];
  const FRONTS = [15, 29, 44, 54, 66, 75, 83, 92, 101, 110, 116], SNOWFALL = [22, 35], FROST = [9, 12, 17, 27, 31, 41, 46];
  let st = 1;
  for (let d = 0; d < NDAYS; d++) {
    const u = R(); st = u < 0.55 ? st : u < 0.8 ? (st + 1) % 3 : (st + 2) % 3;
    let reg = ["clear", "broken", "overcast"][st], cover = 1;
    if (FRONTS.includes(d)) reg = "front";
    if (SNOWFALL.includes(d)) reg = "overcast";
    if (SNOWFALL.includes(d - 1)) { reg = "snow"; cover = 0.05; }
    if (SNOWFALL.includes(d - 2)) { reg = "snow"; cover = 0.45; }
    if (FROST.includes(d)) reg = "frost";
    REG.push(reg);
    DAY.push({ m: reg === "broken" ? 0.45 + 0.3 * R() : 0.2 + 0.2 * R(), fh: 9 + Math.floor(6 * R()), clearing: R() < 0.4, ferr: (R() < 0.5 ? -1 : 1) * (1 + Math.floor(3 * R())), nwpErr: gauss(R), cover });
  }
  const REGLABEL = { clear: "Clear", broken: "Broken cloud", overcast: "Overcast", front: "Cloud front", snow: "Snow and frost", frost: "Snow and frost" };

  // ---- Sites: true power, a day-ahead cloud forecast (kN), observed irradiance index (kO), gaps and curtailment ----
  const DATA = SITES.map((S, si) => {
    const r = rng(77 + si), N = NDAYS * 24, drop = [0, 1, 2].map(() => WARM + Math.floor(r() * (NDAYS - WARM - 2)));
    const D = { cs: new Float64Array(N), el: new Float64Array(N), kO: new Float64Array(N), kN: new Float64Array(N), P: new Float64Array(N), curt: new Uint8Array(N) };
    for (let d = 0; d < NDAYS; d++) {
      const reg = REG[d], dd = DAY[d], pass = dd.fh + (S.lon - 5) * 0.8; let e = 0;
      for (let h = 0; h < 24; h++) {
        const i = d * 24 + h, s = sun(S.lat, S.lon, d, h); D.cs[i] = s.ghi; D.el[i] = Math.asin(clip(s.cz, -1, 1)) / RAD;
        e = 0.7 * e + gauss(r) * (reg === "broken" ? 0.14 : 0.03);
        const lo = 0.25, hi = 0.85, step = (x) => 1 / (1 + Math.exp(-2.5 * x)); let k, kn;
        if (reg === "front") { const f = step(h + 0.5 - pass); k = dd.clearing ? lo + (hi - lo) * f : hi - (hi - lo) * f; const fn = step(h + 0.5 - pass - dd.ferr); kn = dd.clearing ? lo + (hi - lo) * fn : hi - (hi - lo) * fn; }
        else if (reg === "broken") { k = dd.m + e; kn = dd.m + 0.08 * dd.nwpErr; }
        else if (reg === "overcast") { k = dd.m + e; kn = dd.m + 0.05 * dd.nwpErr; }
        else { k = 0.88 + e; kn = 0.88 + 0.03 * dd.nwpErr; }
        k = clip(k, 0.08, 1.05); D.kO[i] = k; D.kN[i] = clip(kn, 0.08, 1.0);
        // Mounting factor: south-facing panels gain relative to GHI as the sun climbs; east-west roofs are flatter.
        const sinel = Math.max(0, s.cz), shape = S.ew ? 0.85 + 0.2 * Math.sqrt(sinel) : 0.62 + 0.55 * Math.sqrt(sinel);
        const frost = reg === "frost" && h + off(d) < 10 ? 0.5 : 1;
        let p = (S.cap * S.pr * s.ghi / 1000) * k * shape * dd.cover * frost * (1 + 0.02 * gauss(r));
        p = clip(p, 0, S.cap);
        if (S.curtail && d >= 59 && p > 0.55 * S.cap) { p = 0.55 * S.cap; D.curt[i] = 1; }
        const gap = (S.outage && d >= S.outage[0] && d <= S.outage[1]) || (S.start !== undefined && d < S.start) || (drop.includes(d) && h >= 7 && h < 15) || r() < 0.008;
        D.P[i] = gap ? NaN : p;
      }
    }
    return D;
  });
  const coveredDay = (d) => REG[d] === "snow"; // what a snow-aware model can know from forecast snowfall and freezing temperatures
  const ownDays = (si, d) => { let n = 0; for (let e = Math.max(0, d - WIN); e < d; e++) { let ok = 0; for (let h = 6; h < 18; h++) if (!isNaN(DATA[si].P[e * 24 + h])) ok++; if (ok >= 6) n++; } return n; };

  // ---- Forecasters. Each returns 7 quantiles (kW) for site si, day d, UTC hour h using only data before day d. ----
  function scaleY(si, i) { const D = DATA[si]; return D.cs[i] > 20 ? D.P[i] / (SITES[si].cap * D.cs[i] / 1000) : NaN; }
  const HIST = SITES.map((_, si) => Array.from({ length: NDAYS }, (_, d) => ownDays(si, d)));
  function climatology(si, d, h) {
    const vals = [], pool = HIST[si][d] < 14 ? SITES.map((_, j) => j).filter((j) => j !== si && HIST[j][d] >= 14) : [si];
    for (const j of pool) for (let e = Math.max(0, d - 30); e < d; e++) { const y = scaleY(j, e * 24 + h); if (!isNaN(y)) vals.push(y); }
    vals.sort((a, b) => a - b); const sc = SITES[si].cap * DATA[si].cs[d * 24 + h] / 1000;
    return Q.map((p) => clip(qtl(vals, p) * sc, 0, SITES[si].cap));
  }
  const PERS_RES = {};
  function persistence(si, d, h) {
    const key = si + ":" + d;
    if (!PERS_RES[key]) {
      const pool = HIST[si][d] < 14 ? SITES.map((_, j) => j).filter((j) => j !== si && HIST[j][d] >= 14) : [si], r = [];
      for (const j of pool) for (let e = Math.max(1, d - 30); e < d; e++) for (let hh = 0; hh < 24; hh++) { const a = scaleY(j, e * 24 + hh), b = scaleY(j, (e - 1) * 24 + hh); if (!isNaN(a) && !isNaN(b) && DATA[j].cs[e * 24 + hh] > 50) r.push(a - b); }
      PERS_RES[key] = r.sort((a, b) => a - b);
    }
    let y = scaleY(si, (d - 1) * 24 + h); if (isNaN(y)) y = climatology(si, d, h)[3] / (SITES[si].cap * DATA[si].cs[d * 24 + h] / 1000 || 1);
    const sc = SITES[si].cap * DATA[si].cs[d * 24 + h] / 1000;
    return Q.map((p) => clip((y + qtl(PERS_RES[key], p)) * sc, 0, SITES[si].cap));
  }
  // Ratio of power to (capacity x clear-sky x observed cloud index) over the training window: a performance ratio estimate.
  const PRC = {};
  function prOwn(si, d) {
    const k = si + ":" + d; if (PRC[k] !== undefined) return PRC[k];
    const D = DATA[si], v = [];
    for (let e = Math.max(0, d - WIN); e < d; e++) for (let h = 0; h < 24; h++) { const i = e * 24 + h; if (D.cs[i] > 200 && !isNaN(D.P[i]) && !D.curt[i]) v.push(D.P[i] / (SITES[si].cap * D.cs[i] / 1000 * D.kO[i])); }
    return (PRC[k] = v.length >= 10 ? median(v) : NaN);
  }
  const prPool = (si, d) => median(SITES.map((_, j) => j).filter((j) => j !== si && HIST[j][d] >= 14).map((j) => prOwn(j, d)));
  function v1(si, d, h) {
    const S = SITES[si], D = DATA[si], i = d * 24 + h, pr = HIST[si][d] >= 14 ? prOwn(si, d) : prPool(si, d);
    const sc = S.cap * pr * D.cs[i] / 1000, med = sc * D.kN[i];
    return Z.map((z) => clip(med + z * 0.12 * sc, 0, S.cap));
  }
  // v2: shrinks a short history toward its neighbours instead of copying them, learns an hour-of-day correction, sizes
  // intervals from recent residuals in the same cloud-variability class, and knows when panels are likely snow-covered.
  // Its planted bug: training meter readings are stamped in local time and converted to UTC with the forecast day's offset.
  const V2 = {};
  const varClass = (D, i) => { let lo = 9, hi = -9; for (let k = -2; k <= 2; k++) { const v = D.kN[clip(i + k, 0, D.kN.length - 1)]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo >= 0.15 ? 3 : D.kN[i] > 0.7 ? 0 : D.kN[i] > 0.42 ? 1 : 2; };
  function v2prep(d) {
    if (V2[d]) return V2[d];
    const res = [[], [], [], []], per = SITES.map((S, si) => {
      const n = HIST[si][d], own = prOwn(si, d), pool = prPool(si, d);
      const pr = n >= 14 || isNaN(pool) ? own : isNaN(own) ? pool : (n * own + 5 * pool) / (n + 5);
      const D = DATA[si], num = Array(24).fill(0), den = Array(24).fill(0), rows = [];
      for (let e = Math.max(0, d - WIN); e < d; e++) {
        if (coveredDay(e)) continue;
        for (let h = 0; h < 24; h++) {
          const i = e * 24 + h, src = h + off(d) - off(e); if (D.cs[i] <= 50 || src < 0 || src > 23) continue;
          const a = D.P[e * 24 + src]; if (isNaN(a) || D.curt[e * 24 + src]) continue;
          const m0 = S.cap * pr * D.cs[i] / 1000 * D.kN[i]; num[h] += a; den[h] += m0; rows.push([h, i, a, m0]);
        }
      }
      const bias = num.map((x, h) => (den[h] > 0 ? clip(x / den[h], 0.5, 1.6) : 1));
      for (const [h, i, a, m0] of rows) res[varClass(D, i)].push((a - m0 * bias[h]) / (S.cap * pr * D.cs[i] / 1000));
      return { pr, bias };
    });
    res.forEach((r) => r.sort((a, b) => a - b));
    return (V2[d] = { per, res, all: res.flat().sort((a, b) => a - b) });
  }
  // Residuals are widened by 25% because they come from the same rows the hour-of-day correction was fitted on.
  function v2(si, d, h) {
    const S = SITES[si], D = DATA[si], i = d * 24 + h, P2 = v2prep(d), { pr, bias } = P2.per[si];
    const sc = S.cap * pr * D.cs[i] / 1000, med = sc * D.kN[i] * bias[h];
    if (coveredDay(d)) return [0, 0.01, 0.04, 0.12, 0.3, 0.55, 0.75].map((f) => clip(f * med, 0, S.cap));
    const c = P2.res[varClass(D, i)], r = c.length >= 30 ? c : P2.all;
    return Q.map((p) => clip(med + 1.25 * qtl(r, p) * sc, 0, S.cap)).map((v, k, a) => (k ? Math.max(v, a[k - 1]) : v));
  }
  const MODELS = { "Climatology": climatology, "Persistence": persistence, "Stand-in v1": v1, "Stand-in v2": v2 };

  // ---- Backtest rows: every daylight hour after the warm-up, forecasts made from data before that day ----
  const ROWS = [];
  for (let si = 0; si < SITES.length; si++) for (let d = WARM; d < NDAYS; d++) {
    const S = SITES[si]; if (S.start !== undefined && d <= S.start) continue;
    for (let h = 0; h < 24; h++) {
      const i = d * 24 + h, D = DATA[si]; if (D.cs[i] <= 50) continue;
      const prevGap = (() => { let g = 0; for (let hh = 0; hh < 24; hh++) if (isNaN(D.P[(d - 1) * 24 + hh]) && D.cs[(d - 1) * 24 + hh] > 50) g++; return g >= 6; })();
      const f = {}; for (const [n, fn] of Object.entries(MODELS)) f[n] = fn(si, d, h);
      ROWS.push({ si, d, h, y: D.P[i], curt: !!D.curt[i], reg: REGLABEL[REG[d]], dst: d >= DST && d < DST + WIN, short: S.start !== undefined && HIST[si][d] < WIN, afterGap: prevGap && !(S.outage && d >= S.outage[0] && d <= S.outage[1]), f });
    }
  }
  const pinball = (y, q) => Q.reduce((a, p, k) => a + (y >= q[k] ? p * (y - q[k]) : (1 - p) * (q[k] - y)), 0) / Q.length;
  function metrics(rows, name) {
    const m = { n: 0, pb: 0, below: Q.map(() => 0), c80: 0, c90: 0, w80: 0 };
    for (const r of rows) {
      if (isNaN(r.y)) continue; const q = r.f[name], cap = SITES[r.si].cap; m.n++;
      m.pb += pinball(r.y, q) / cap; Q.forEach((_, k) => { if (r.y <= q[k]) m.below[k]++; });
      if (r.y >= q[1] && r.y <= q[5]) m.c80++; if (r.y >= q[0] && r.y <= q[6]) m.c90++; m.w80 += (q[5] - q[1]) / cap;
    }
    const n = m.n || 1; return { n: m.n, pb: (100 * m.pb) / n, cov: m.below.map((b) => b / n), c80: m.c80 / n, c90: m.c90 / n, w80: (100 * m.w80) / n };
  }
  const REGIMES = [
    ["Clear", (r) => r.reg === "Clear" && !r.curt], ["Broken cloud", (r) => r.reg === "Broken cloud" && !r.curt], ["Overcast", (r) => r.reg === "Overcast"],
    ["Cloud front", (r) => r.reg === "Cloud front" && !r.curt], ["Snow and frost", (r) => r.reg === "Snow and frost"],
    ["Curtailed hours", (r) => r.curt], ["Three weeks after the clock change", (r) => r.dst && !r.curt], ["Short-history site (NL-06)", (r) => r.short],
    ["Day after a sensor gap", (r) => r.afterGap && !r.curt],
  ];

  // ---- Charts ----
  const COL = { "Climatology": "#8b93a7", "Persistence": "#c08a2c", "Stand-in v1": "#a15fb0", "Stand-in v2": "#2f5bea" };
  function reliability(res) {
    const W = 330, H = 260, L = 40, B = 34, T = 10, Rr = 10, x = (v) => L + v * (W - L - Rr), y = (v) => T + (1 - v) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Observed share below each quantile against nominal level">`;
    for (const v of [0, 0.25, 0.5, 0.75, 1]) s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text><text x="${x(v)}" y="${H - 20}" font-size="10" text-anchor="middle" fill="#5d6170">${v}</text>`;
    s += `<line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="#17181c" stroke-dasharray="3 3"/>`;
    for (const [n, m] of Object.entries(res)) s += `<path d="${Q.map((p, k) => `${k ? "L" : "M"}${x(p).toFixed(1)},${y(m.cov[k]).toFixed(1)}`).join("")}" fill="none" stroke="${COL[n]}" stroke-width="${n === "Stand-in v2" ? 2.6 : 1.6}"/>` + Q.map((p, k) => `<circle cx="${x(p)}" cy="${y(m.cov[k])}" r="2.5" fill="${COL[n]}"/>`).join("");
    return s + `<text x="${(L + W) / 2}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">quantile level (dashed line = perfectly calibrated)</text></svg>`;
  }
  function dayChart(si, d, A, Bn) {
    const rows = ROWS.filter((r) => r.si === si && r.d === d), S = SITES[si], W = 620, H = 250, L = 46, B = 34, T = 12, Rr = 10;
    if (!rows.length) return "";
    const h0 = rows[0].h, h1 = rows[rows.length - 1].h, x = (h) => L + ((h - h0) / Math.max(1, h1 - h0)) * (W - L - Rr);
    const top = Math.max(...rows.map((r) => Math.max(r.f[Bn][6], r.f[A][3], isNaN(r.y) ? 0 : r.y))) * 1.08 || 1, y = (v) => T + (1 - v / top) * (H - T - B);
    const band = (lo, hi, op) => `<path d="${rows.map((r, k) => `${k ? "L" : "M"}${x(r.h).toFixed(1)},${y(r.f[Bn][hi]).toFixed(1)}`).join("")}${rows.slice().reverse().map((r) => `L${x(r.h).toFixed(1)},${y(r.f[Bn][lo]).toFixed(1)}`).join("")}Z" fill="#2f5bea" opacity="${op}"/>`;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Actual power and forecast quantiles for one day">`;
    for (let k = 0; k <= 4; k++) { const v = (top * k) / 4; s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    for (const r of rows) { s += `<text x="${x(r.h)}" y="${H - 20}" font-size="10" text-anchor="middle" fill="#5d6170">${(r.h + off(d)) % 24}</text>`; if (r.curt) s += `<rect x="${x(r.h) - 4}" y="${T}" width="8" height="${H - T - B}" fill="#fdf1d8"/>`; }
    s += band(0, 6, 0.12) + band(1, 5, 0.2);
    s += `<path d="${rows.map((r, k) => `${k ? "L" : "M"}${x(r.h).toFixed(1)},${y(r.f[Bn][3]).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="2"/>`;
    s += `<path d="${rows.map((r, k) => `${k ? "L" : "M"}${x(r.h).toFixed(1)},${y(r.f[A][3]).toFixed(1)}`).join("")}" fill="none" stroke="#a15fb0" stroke-width="1.6" stroke-dasharray="5 4"/>`;
    let seg = ""; rows.forEach((r) => { if (isNaN(r.y)) { seg += " "; return; } seg += `${seg.endsWith(" ") || !seg ? "M" : "L"}${x(r.h).toFixed(1)},${y(r.y).toFixed(1)}`; });
    s += `<path d="${seg.trim().replace(/\s+/g, "")}" fill="none" stroke="#17181c" stroke-width="2.2"/>` + rows.filter((r) => !isNaN(r.y)).map((r) => `<circle cx="${x(r.h)}" cy="${y(r.y)}" r="2.6" fill="#17181c"/>`).join("");
    s += `<text x="${(L + W) / 2}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">local clock hour (Europe/Amsterdam), kW on the left axis, capacity ${S.cap} kWp</text></svg>`;
    return s + `<div class="row small" style="gap:14px"><span><b style="color:#17181c">━</b> measured</span><span><b style="color:#2f5bea">━</b> ${esc(Bn)} median, 80% and 90% bands</span><span><b style="color:#a15fb0">┅</b> ${esc(A)} median</span><span><span style="display:inline-block;width:10px;height:10px;background:#fdf1d8"></span> curtailed hour</span></div>`;
  }

  // ---- UI ----
  const pc = (v) => (100 * v).toFixed(1) + "%";
  const DAYS_OF_NOTE = (() => {
    const pick = [], seen = new Set(), add = (label, pred) => { const r = ROWS.find((x) => pred(x) && !seen.has(x.si + ":" + x.d)); if (r) { seen.add(r.si + ":" + r.d); pick.push({ label, si: r.si, d: r.d }); } };
    add("Cloud front, forecast passage hours off", (r) => r.reg === "Cloud front" && r.si === 3);
    add("Snow on the panels under a clear sky", (r) => r.reg === "Snow and frost" && REG[r.d] === "snow" && DAY[r.d].cover < 0.1 && r.si === 0);
    add("Frosty morning", (r) => REG[r.d] === "frost" && r.si === 4);
    add("First day after the clock change", (r) => r.d === DST && r.si === 3);
    add("Curtailed midday on the congested feeder", (r) => r.curt && r.si === 2);
    add("Short-history site borrowing from neighbours", (r) => r.short && r.si === 5);
    add("Day after a three-day sensor outage", (r) => r.afterGap && r.si === 1);
    add("Ordinary clear day", (r) => r.reg === "Clear" && r.si === 0 && r.d > 70);
    add("Broken cloud", (r) => r.reg === "Broken cloud" && r.si === 4 && r.d > 60);
    return pick;
  })();
  function run() {
    const A = document.getElementById("pye-a").value || "Stand-in v1", Bn = document.getElementById("pye-b").value || "Stand-in v2", inc = document.getElementById("pye-curt").checked;
    const scored = ROWS.filter((r) => inc || !r.curt), names = Object.keys(MODELS), res = {};
    for (const n of names) res[n] = metrics(scored, n);
    const zero = metrics(scored.map((r) => (isNaN(r.y) ? { ...r, y: 0 } : r)), Bn);
    const clim = res["Climatology"].pb, gaps = scored.filter((r) => isNaN(r.y)).length, curtN = ROWS.filter((r) => r.curt && !isNaN(r.y)).length;
    document.getElementById("pye-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Model</th><th>Pinball loss<br>(% of capacity)</th><th>Skill vs climatology</th><th>80% interval coverage</th><th>90% interval coverage</th><th>80% width<br>(% of capacity)</th></tr>${names.map((n) => { const m = res[n], sk = 1 - m.pb / clim; return `<tr${n === Bn ? ' style="background:var(--accent-soft)"' : ""}><td><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${COL[n]}"></span> ${n}</td><td class="mono">${m.pb.toFixed(2)}</td><td class="mono">${n === "Climatology" ? "" : (sk > 0 ? "+" : "") + (100 * sk).toFixed(1) + "%"}</td><td class="mono">${pc(m.c80)}</td><td class="mono">${pc(m.c90)}</td><td class="mono">${m.w80.toFixed(1)}</td></tr>`; }).join("")}</table></div>
      <div class="note" style="margin-top:6px">${res[Bn].n.toLocaleString("en-US")} scored daylight hours from ${dateOf(WARM)} to ${dateOf(NDAYS - 1)} at ${SITES.length} sites. ${gaps} hours with a missing reading are skipped; scored as zero output they would move ${esc(Bn)}'s pinball loss from ${res[Bn].pb.toFixed(2)} to ${zero.pb.toFixed(2)}. ${inc ? `Curtailed hours (${curtN}) are included, so the cap at the congested site counts as forecast error.` : `${curtN} curtailed hours are left out; tick the box to see how they would distort the score.`}</div>`;
    document.getElementById("pye-rel").innerHTML = `<div class="label">Share of hours below each quantile</div>${reliability(res)}<div class="row small" style="gap:12px">${names.map((n) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COL[n]};vertical-align:middle"></span> ${n}</span>`).join("")}</div>`;
    const cells = REGIMES.map(([lab, f]) => { const rows = ROWS.filter(f), a = metrics(rows, A), b = metrics(rows, Bn), dl = b.pb - a.pb, rel = a.pb ? dl / a.pb : 0;
      const tag = Math.abs(rel) < 0.03 ? '<span class="pill info">about the same</span>' : rel < 0 ? `<span class="pill good">helped ${(-100 * rel).toFixed(0)}%</span>` : `<span class="pill bad">hurt ${(100 * rel).toFixed(0)}%</span>`;
      const cv = (c) => `<span class="${Math.abs(c - 0.8) > 0.1 ? "err" : ""}">${pc(c)}</span>`;
      return `<tr><td>${lab}</td><td class="mono">${b.n}</td><td class="mono">${a.pb.toFixed(2)}</td><td class="mono">${b.pb.toFixed(2)}</td><td>${tag}</td><td class="mono">${cv(a.c80)}</td><td class="mono">${cv(b.c80)}</td></tr>`; }).join("");
    document.getElementById("pye-reg").innerHTML = `<table><tr><th>Flagged case</th><th>Hours</th><th>Pinball ${esc(A)}</th><th>Pinball ${esc(Bn)}</th><th>Change</th><th>80% cov. ${esc(A)}</th><th>80% cov. ${esc(Bn)}</th></tr>${cells}</table><div class="note" style="padding:8px 10px">Curtailed hours are scored against the capped output, so every model looks wrong there; the row is for checking the flag, not for ranking models. Coverage in red is more than 10 points away from the nominal 80%.</div>`;
    const pk = DAYS_OF_NOTE[+document.getElementById("pye-day").value] || DAYS_OF_NOTE[0];
    document.getElementById("pye-chart").innerHTML = `<div class="small note" style="margin-bottom:6px">${SITES[pk.si].id}, ${esc(SITES[pk.si].name)} · ${dateOf(pk.d)} · day type: ${esc(REGLABEL[REG[pk.d]])}</div>` + dayChart(pk.si, pk.d, A, Bn);
  }
  window.addEventListener("DOMContentLoaded", () => {
    const opts = (sel) => Object.keys(MODELS).map((n) => `<option${n === sel ? " selected" : ""}>${n}</option>`).join("");
    document.getElementById("pye-a").innerHTML = opts("Stand-in v1"); document.getElementById("pye-b").innerHTML = opts("Stand-in v2");
    document.getElementById("pye-day").innerHTML = DAYS_OF_NOTE.map((p, k) => `<option value="${k}">${esc(p.label)} (${SITES[p.si].id}, ${dateOf(p.d)})</option>`).join("");
    ["pye-a", "pye-b", "pye-day", "pye-curt"].forEach((id) => (document.getElementById(id).onchange = run));
    run();
  });
})();
