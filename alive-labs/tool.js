/* Pilot wall monitoring data checks (demo). One synthetic year of hourly logger data for three invented moss walls,
   each next to a bare control wall, with faults planted on purpose. The checks flag range errors, logger gaps,
   swapped channels, probe drift and sustained dry-outs, then report wall against control per season using only
   the hours they can trust. All sites, readings and effects are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 365, N = DAYS * 24, TAU = 2 * Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const median = (a) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // Day 0 is 1 March of a synthetic year. Meteorological seasons.
  const MONTHS = [["Mar", 31], ["Apr", 30], ["May", 31], ["Jun", 30], ["Jul", 31], ["Aug", 31], ["Sep", 30], ["Oct", 31], ["Nov", 30], ["Dec", 31], ["Jan", 31], ["Feb", 28]];
  function fmtDay(d) { for (const [m, n] of MONTHS) { if (d < n) return `${d + 1} ${m}`; d -= n; } return "?"; }
  const fmtHour = (t) => `${fmtDay(Math.floor(t / 24))} ${String(t % 24).padStart(2, "0")}:00`;
  const SEASONS = [{ name: "Spring", s: 0, e: 92 }, { name: "Summer", s: 92, e: 184 }, { name: "Autumn", s: 184, e: 275 }, { name: "Winter", s: 275, e: 365 }];
  const seasonOf = (d) => SEASONS.findIndex((x) => d >= x.s && d < x.e);

  const CH = {
    aSurf: { label: "Alive wall surface temp", unit: "°C", lo: -25, hi: 65 },
    cSurf: { label: "Control wall surface temp", unit: "°C", lo: -25, hi: 65 },
    moist: { label: "Alive wall surface moisture", unit: "%", lo: 0, hi: 100 },
    aPM: { label: "PM2.5 next to Alive wall", unit: "µg/m³", lo: 0, hi: 500 },
    cPM: { label: "PM2.5 next to control wall", unit: "µg/m³", lo: 0, hi: 500 },
    rain: { label: "Rain gauge", unit: "mm", lo: 0, hi: 50 },
    air: { label: "Air temperature", unit: "°C", lo: -25, hi: 45 },
  };

  // Shared synthetic weather for one invented city: cloud, air temperature, sun on a wall, rain.
  function makeWeather(seed) {
    const r = rng(seed), air = new Float64Array(N), sol = new Float64Array(N), rain = new Float64Array(N), pmBg = new Float64Array(N);
    let c = 0.5, ta = 0, lp = 0;
    for (let d = 0; d < DAYS; d++) {
      c = clamp(0.7 * c + 0.3 * (0.55 + 0.5 * gauss(r) * 0.6), 0, 1); ta = 0.8 * ta + 1.2 * gauss(r);
      const sea = Math.cos(TAU * (d - 112) / 365), Tm = 11 + 6.5 * Math.cos(TAU * (d - 145) / 365);
      const dayLen = 12.2 + 4.2 * sea, rise = 13 - dayLen / 2, smax = 0.55 + 0.45 * sea;
      const pmBase = 9 + 5 * Math.cos(TAU * (d - 320) / 365);
      for (let h = 0; h < 24; h++) {
        const t = d * 24 + h, x = (h + 0.5 - rise) / dayLen;
        sol[t] = x > 0 && x < 1 ? Math.sin(Math.PI * x) * smax * (1 - 0.7 * c) : 0;
        air[t] = Tm + ta + (2.5 + 2 * sea) * (1 - 0.5 * c) * Math.sin(TAU * (h - 9) / 24) + 0.3 * gauss(r);
        rain[t] = c > 0.62 && r() < 0.5 * (c - 0.55) ? +(-0.9 * Math.log(r() + 1e-9)).toFixed(1) : 0;
        lp = 0.92 * lp + 0.12 * gauss(r);
        pmBg[t] = pmBase * (1 + 0.35 * (Math.exp(-((h - 8) ** 2) / 4) + Math.exp(-((h - 18) ** 2) / 4))) * Math.exp(lp);
      }
    }
    return { air, sol, rain, pmBg };
  }

  // Three invented walls. aspect: how much sun warms the wall; et: base drying per hour; pmEff: synthetic PM effect.
  const WALLS = [
    { id: "A", name: "Wall A · Fernquay Yard", facing: "south", install: 0, k: 9, west: false, et: 0.3, pmEff: 0.05, seed: 11 },
    { id: "B", name: "Wall B · Mossgate Lane", facing: "north", install: 0, k: 2, west: false, et: 0.55, pmEff: 0.03, seed: 12, outage: [148, 158] },
    { id: "C", name: "Wall C · Lintwick Court", facing: "west", install: 200, k: 6, west: true, et: 0.35, pmEff: 0.04, seed: 13 },
  ];
  // Planted problems: what the checks should find. Hours are [s, e).
  const PLANTED = [
    { wall: "A", type: "range", ch: "moist", s: 95 * 24 + 11, e: 95 * 24 + 14, what: "moisture reads 127.5 %" },
    { wall: "A", type: "range", ch: "aSurf", s: 40 * 24 + 2, e: 40 * 24 + 7, what: "surface probe reports a -40.0 sentinel" },
    { wall: "A", type: "drift", ch: "aSurf", s: 200 * 24, e: N, what: "Alive surface probe drifts warm by 0.025 °C a day" },
    { wall: "B", type: "gap", ch: "*", s: 60 * 24, e: 69 * 24, what: "logger records nothing for 9 days" },
    { wall: "B", type: "dryout", ch: "moist", s: 148 * 24, e: 158 * 24, what: "irrigation stops for 10 days (a real event to keep, not a sensor fault)" },
    { wall: "B", type: "range", ch: "cPM", s: 300 * 24, e: 301 * 24, what: "control PM2.5 logs 999 all day" },
    { wall: "B", type: "range", ch: "aPM", s: 301 * 24 + 4, e: 301 * 24 + 10, what: "Alive PM2.5 goes negative" },
    { wall: "C", type: "swap", ch: "aSurf", s: 236 * 24, e: 266 * 24, what: "after a maintenance visit the two surface temp channels are swapped for 30 days" },
  ];

  function makeWall(W, wx) {
    const r = rng(W.seed), o = {}; for (const k of ["aSurf", "cSurf", "moist", "aPM", "cPM", "rain", "air", "irr"]) o[k] = new Float64Array(N).fill(NaN);
    let m = 60;
    for (let t = W.install * 24; t < N; t++) {
      const d = Math.floor(t / 24), h = t % 24;
      const solA = wx.sol[t] * (W.west ? (h < 13 ? 0.35 : 1.15) : 1), heat = W.k * solA;
      const off = W.outage && d >= W.outage[0] && d < W.outage[1];
      const irr = !off && (h === 5 || h === 19) ? 0.25 : 0;
      const rainIn = wx.rain[t] * 8, et = W.et + 12 * Math.min(1, heat / 9) * (m / 60), drain = m > 70 ? (m - 70) * 0.15 : 0;
      m = clamp(m + rainIn + irr * 88 - et - drain, 3, 95);
      const cool = (0.4 + 3.2 * Math.min(1, heat / 6)) * clamp(m / 60, 0, 1.2);
      const night = wx.sol[t] === 0;
      o.air[t] = +(wx.air[t] + 0.2 * gauss(r)).toFixed(2);
      o.cSurf[t] = +(wx.air[t] + heat + (night ? -0.5 : 0) + 0.25 * gauss(r)).toFixed(2);
      o.aSurf[t] = +(wx.air[t] + 0.6 * heat + (night ? -0.3 : 0) - cool * (night ? 0.05 : 1) + 0.25 * gauss(r)).toFixed(2);
      o.moist[t] = +Math.max(0.5, m + 1.2 * gauss(r)).toFixed(1);
      o.cPM[t] = +(wx.pmBg[t] * (1 + 0.06 * gauss(r))).toFixed(1);
      o.aPM[t] = +(wx.pmBg[t] * (1 - W.pmEff * clamp(m / 60, 0, 1.2)) * (1 + 0.06 * gauss(r))).toFixed(1);
      o.rain[t] = wx.rain[t]; o.irr[t] = irr;
    }
    // Plant the faults on the recorded data (the irrigation outage above is real behaviour, not a fault).
    if (W.id === "A") {
      for (let t = 200 * 24; t < N; t++) o.aSurf[t] = +(o.aSurf[t] + 0.025 * (t / 24 - 200)).toFixed(2);
      for (let t = 95 * 24 + 11; t < 95 * 24 + 14; t++) o.moist[t] = 127.5;
      for (let t = 40 * 24 + 2; t < 40 * 24 + 7; t++) o.aSurf[t] = -40;
    }
    if (W.id === "B") {
      for (let t = 60 * 24; t < 69 * 24; t++) for (const k in o) o[k][t] = NaN;
      for (let i = 0; i < 14; i++) { const s = Math.floor(r() * (N - 10)), L = 1 + Math.floor(r() * 3); if (s >= 55 * 24 && s < 75 * 24) continue; for (let t = s; t < s + L; t++) for (const k in o) o[k][t] = NaN; }
      for (let t = 300 * 24; t < 301 * 24; t++) if (!isNaN(o.cPM[t])) o.cPM[t] = 999;
      for (let t = 301 * 24 + 4; t < 301 * 24 + 10; t++) if (!isNaN(o.aPM[t])) o.aPM[t] = -3.2;
    }
    if (W.id === "C") for (let t = 236 * 24; t < 266 * 24; t++) { const x = o.aSurf[t]; o.aSurf[t] = o.cSurf[t]; o.cSurf[t] = x; }
    return o;
  }

  const WX = makeWeather(7);
  const DATA = {}; WALLS.forEach((W) => (DATA[W.id] = makeWall(W, WX)));

  // ---------- Checks: these see only the recorded data, never the planted list ----------
  function runs(flagFn, s, e, join = 0) {
    const out = []; let cur = null;
    for (let t = s; t < e; t++) { if (flagFn(t)) { if (cur && t - cur.e <= join) cur.e = t + 1; else { cur = { s: t, e: t + 1 }; out.push(cur); } } }
    return out;
  }
  function analyse(W, P) {
    const o = DATA[W.id], s0 = W.install * 24, issues = [];
    const bad = {}; for (const k of Object.keys(CH)) bad[k] = new Uint8Array(N);
    const row = (t) => !isNaN(o.air[t]);
    // 1. Logger gaps.
    let missing = 0; for (let t = s0; t < N; t++) if (!row(t)) missing++;
    const gaps = runs((t) => !row(t), s0, N);
    const short = gaps.filter((g) => g.e - g.s < P.minGap);
    gaps.filter((g) => g.e - g.s >= P.minGap).forEach((g) => issues.push({ wall: W.id, type: "gap", ch: "*", s: g.s, e: g.e, verdict: "excluded", what: `No rows logged for ${g.e - g.s} h (all channels).` }));
    // 2. Physical range.
    for (const [k, c] of Object.entries(CH)) {
      const isBad = (t) => { const v = o[k][t]; return !isNaN(v) && (v < c.lo || v > c.hi); };
      for (let t = s0; t < N; t++) if (isBad(t)) bad[k][t] = 1;
      runs(isBad, s0, N, 3).forEach((g) => { const vals = []; for (let t = g.s; t < g.e; t++) if (isBad(t)) vals.push(o[k][t]); issues.push({ wall: W.id, type: "range", ch: k, s: g.s, e: g.e, verdict: "excluded", what: `${c.label} reads ${[...new Set(vals)].slice(0, 3).join(", ")} ${c.unit}, outside ${c.lo} to ${c.hi}.` }); });
    }
    // 3. Swapped surface channels: a wet moss face swings less over a sunny day than bare wall, so if the "Alive"
    //    channel swings more than the control on several sunny days in a row, the channels are probably swapped.
    const day = [];
    for (let d = W.install; d < DAYS; d++) {
      let aMx = -1e9, aMn = 1e9, cMx = -1e9, cMn = 1e9, xMx = -1e9, xMn = 1e9, n = 0;
      for (let t = d * 24; t < d * 24 + 24; t++) { if (!row(t) || bad.aSurf[t] || bad.cSurf[t]) continue; n++; aMx = Math.max(aMx, o.aSurf[t]); aMn = Math.min(aMn, o.aSurf[t]); cMx = Math.max(cMx, o.cSurf[t]); cMn = Math.min(cMn, o.cSurf[t]); xMx = Math.max(xMx, o.air[t]); xMn = Math.min(xMn, o.air[t]); }
      const decided = n >= 20 && Math.max(cMx - cMn, aMx - aMn) - (xMx - xMn) > 0.8;
      day.push({ d, decided, sig: decided && aMx - aMn > cMx - cMn + 0.3 });
    }
    const swapped = new Uint8Array(N); let i = 0;
    while (i < day.length) {
      if (!day[i].sig) { i++; continue; }
      let j = i, sigs = 0, lastSig = i; while (j < day.length && !(day[j].decided && !day[j].sig)) { if (day[j].sig) { sigs++; lastSig = j; } j++; }
      if (sigs >= 3) {
        let a = i; while (a > 0 && !day[a - 1].decided) a--; let b = lastSig; while (b + 1 < day.length && !day[b + 1].decided) b++;
        const s = day[a].d * 24, e = (day[b].d + 1) * 24; for (let t = s; t < e; t++) swapped[t] = 1;
        issues.push({ wall: W.id, type: "swap", ch: "aSurf", s, e, verdict: "corrected", what: `On ${sigs} sunny days the "Alive" channel swings more than the bare control. Channels swapped back for the analysis; edges are uncertain on cloudy days.` });
      }
      i = j;
    }
    const aS = (t) => (swapped[t] ? o.cSurf[t] : o.aSurf[t]), cS = (t) => (swapped[t] ? o.aSurf[t] : o.cSurf[t]);
    // 4. Probe drift: pre-dawn surface minus air should be steady. Centred 15-day median against the first 30 days.
    for (const [k, get] of [["aSurf", aS], ["cSurf", cS]]) {
      const res = [];
      for (let d = W.install; d < DAYS; d++) { const v = []; for (let h = 2; h <= 5; h++) { const t = d * 24 + h; if (row(t) && !bad[k][t] && !bad.air[t]) v.push(get(t) - o.air[t]); } res.push(v.length >= 2 ? median(v) : NaN); }
      const base = median(res.filter((x) => !isNaN(x)).slice(0, 30));
      const dev = res.map((_, i) => { const w = res.slice(Math.max(0, i - 7), i + 8).filter((x) => !isNaN(x)); return w.length >= 5 ? median(w) - base : NaN; });
      let d = 0;
      while (d < dev.length) {
        if (!(Math.abs(dev[d]) > P.driftTol)) { d++; continue; }
        let e = d; while (e < dev.length && (isNaN(dev[e]) || Math.abs(dev[e]) > P.driftTol)) e++;
        if (e - d >= 5) {
          let on = d; while (on > 0 && !(Math.abs(dev[on - 1]) < P.driftTol / 4)) on--;
          const s = (W.install + on) * 24, en = (W.install + e) * 24; for (let t = s; t < en; t++) bad[k][t] = 1;
          const endDev = dev.slice(d, e).filter((x) => !isNaN(x)).pop();
          issues.push({ wall: W.id, type: "drift", ch: k, s, e: en, verdict: "excluded", detect: (W.install + d) * 24, what: `Pre-dawn probe minus air moves ${endDev > 0 ? "up" : "down"} by ${Math.abs(endDev).toFixed(1)} °C against the first 30 days, about ${(30 * Math.abs(endDev) / Math.max(1, e - on)).toFixed(2)} °C a month. Crosses ±${P.driftTol.toFixed(1)} °C on ${fmtDay(W.install + d)}; excluded back to the estimated start.` });
        }
        d = e;
      }
    }
    // 5. Moisture below 20 %: a short afternoon dip is normal drying; a long one is checked against the irrigation log.
    //    Short rewetting (rain, a gap) under 12 h does not end an episode.
    const dips = []; runs((t) => row(t) && !bad.moist[t] && o.moist[t] < 20, s0, N, 12).forEach((g) => {
      const L = g.e - g.s;
      if (L < P.dryHours) { dips.push(g); return; }
      let water = 0, next = -1; for (let t = Math.max(s0, g.s - 24); t < Math.min(N, g.s + 24); t++) if (o.irr[t] > 0) water += o.irr[t];
      for (let t = g.s; t < N; t++) if (o.irr[t] > 0) { next = t; break; }
      issues.push({ wall: W.id, type: "dryout", ch: "moist", s: g.s, e: g.e, verdict: water === 0 ? "kept" : "check", what: water === 0 ? `Moisture under 20 % for ${L} h. The irrigation log shows no water in the 24 h before it or its first 24 h${next >= 0 ? `; water is next logged ${fmtHour(next)}` : ""}. A real dry-out: kept in the data and reported as an event.` : `Moisture under 20 % for ${L} h while irrigation logs ${water.toFixed(2)} L/m² around its start. Sensor or water distribution fault: inspect on site.` });
    });
    return { W, o, bad, swapped, issues, dips, missing, shortGaps: short.length, aS, cS, row };
  }

  // ---------- Season report: wall against control, raw versus trusted ----------
  function seasonStats(A, P) {
    const { W, o, bad, row, aS, cS } = A;
    return SEASONS.map((S) => {
      const raw = [], cl = [], pmRawD = [], pmClD = [], dayHours = []; let rain = 0, water = 0, possible = 0;
      for (let d = Math.max(S.s, W.install); d < S.e; d++) {
        let pr = [], pc = [], cr = [], cc = [];
        for (let h = 0; h < 24; h++) {
          const t = d * 24 + h; if (!row(t)) continue;
          rain += o.rain[t] > 0 && !bad.rain[t] ? o.rain[t] : 0; water += o.irr[t] || 0;
          if (h >= 10 && h <= 16) { raw.push(o.cSurf[t] - o.aSurf[t]); if (!bad.aSurf[t] && !bad.cSurf[t]) cl.push(cS(t) - aS(t)); }
          pr.push(o.cPM[t] - o.aPM[t]); pc.push(o.cPM[t]);
          if (!bad.aPM[t] && !bad.cPM[t]) { cr.push(o.cPM[t] - o.aPM[t]); cc.push(o.cPM[t]); }
        }
        if (pr.length) pmRawD.push(100 * mean(pr) / mean(pc));
        if (cr.length >= 12) pmClD.push(100 * mean(cr) / mean(cc));
      }
      for (let d = S.s; d < S.e; d++) possible += 7;
      const ci = (a) => (a.length > 1 ? 1.96 * Math.sqrt(a.reduce((s, x) => s + (x - mean(a)) ** 2, 0) / (a.length - 1) / a.length) : NaN);
      const cover = cl.length / possible;
      return { season: S.name, cover, ok: cover >= P.minCover, coolRaw: mean(raw), coolClean: mean(cl), pmRaw: mean(pmRawD), pmClean: mean(pmClD), pmCI: ci(pmClD), rain, water, hours: cl.length };
    });
  }

  // ---------- Score the checks against what was planted ----------
  function scoreChecks(all) {
    const found = all.flatMap((A) => A.issues);
    const rows = PLANTED.map((p) => {
      const hits = found.filter((f) => f.wall === p.wall && f.type === p.type && (p.ch === "*" || f.ch === p.ch) && f.s < p.e && f.e > p.s);
      let cov = 0; for (let t = p.s; t < p.e; t++) if (hits.some((f) => t >= f.s && t < f.e)) cov++;
      const extra = hits.reduce((s, f) => s + (f.e - f.s), 0) - cov;
      return { p, caught: hits.length > 0, cov: cov / (p.e - p.s), extra, hits };
    });
    const unmatched = found.filter((f) => !PLANTED.some((p) => f.wall === p.wall && f.type === p.type && f.s < p.e && f.e > p.s) && f.type !== "gap");
    return { rows, unmatched };
  }

  // ---------- Rendering ----------
  const TYPE = { gap: ["Logger gap", "#8b93a7"], range: ["Out of range", "#b3261e"], swap: ["Swapped channels", "#2f5bea"], drift: ["Probe drift", "#c08a2c"], dryout: ["Sustained dry-out", "#1f7a4d"] };
  const VERD = { excluded: ["excluded", "bad"], corrected: ["corrected", "info"], kept: ["kept, real event", "warn"], check: ["inspect on site", "warn"], normal: ["normal behaviour", "good"] };
  const VIEWS = { surf: "Surface temperature, Alive vs control", drift: "Pre-dawn probe minus air (drift check)", moist: "Surface moisture and irrigation", pm: "PM2.5, Alive vs control", rain: "Rain and irrigation" };
  const state = { wall: "A", view: "surf", zoom: null };
  const P = () => ({ driftTol: +document.getElementById("alw-drift").value, minGap: +document.getElementById("alw-gap").value, dryHours: +document.getElementById("alw-dry").value, minCover: 0.6 });
  const fmt = (v, n = 2) => (isNaN(v) ? "n/a" : (v > 0 ? "+" : "") + v.toFixed(n));

  function seriesFor(A, view, s, e, hourly) {
    const { o, bad, row, aS, cS } = A, out = [];
    const agg = (fn) => { const v = []; if (hourly) { for (let t = s; t < e; t++) v.push(row(t) ? fn(t) : NaN); return v; } for (let d = s / 24; d < e / 24; d++) { const xs = []; for (let t = d * 24; t < d * 24 + 24; t++) { if (!row(t)) continue; const y = fn(t); if (!isNaN(y)) xs.push(y); } v.push(xs.length ? mean(xs) : NaN); } return v; };
    const raw = (k) => (t) => { const v = o[k][t]; return v < CH[k].lo || v > CH[k].hi ? NaN : v; };
    if (view === "surf") { out.push({ name: "Alive wall (as logged)", color: "#1f7a4d", v: agg(raw("aSurf")) }, { name: "Control wall (as logged)", color: "#8b93a7", v: agg(raw("cSurf")) }); }
    if (view === "drift") {
      const pre = (k, get) => (t) => (t % 24 >= 2 && t % 24 <= 5 && !(o[k][t] < CH[k].lo || o[k][t] > CH[k].hi) ? get(t) - o.air[t] : NaN);
      const v1 = agg(pre("aSurf", aS)), v2 = agg(pre("cSurf", cS));
      out.push({ name: "Alive probe minus air", color: "#1f7a4d", v: v1 }, { name: "Control probe minus air", color: "#8b93a7", v: v2 });
    }
    if (view === "moist") { out.push({ name: "Moisture %", color: "#2f5bea", v: agg(raw("moist")) }); out.push({ name: "Irrigation (L/m² × 100)", color: "#5a9b78", v: agg((t) => (o.irr[t] || 0) * 100), bars: true }); }
    if (view === "pm") { out.push({ name: "Next to Alive wall", color: "#1f7a4d", v: agg(raw("aPM")) }, { name: "Next to control", color: "#8b93a7", v: agg(raw("cPM")) }); }
    if (view === "rain") { out.push({ name: hourly ? "Rain mm/h" : "Rain mm/day (mean per hour × 24)", color: "#2f5bea", v: agg((t) => o.rain[t] * (hourly ? 1 : 24)), bars: true }, { name: hourly ? "Irrigation L/m²" : "Irrigation L/m²/day", color: "#5a9b78", v: agg((t) => (o.irr[t] || 0) * (hourly ? 1 : 24)) }); }
    return out;
  }

  function chart(A) {
    const hourly = !!state.zoom, s = hourly ? state.zoom.s : 0, e = hourly ? state.zoom.e : N;
    const ser = seriesFor(A, state.view, s, e, hourly), n = ser[0].v.length;
    const vals = ser.flatMap((x) => x.v).filter((x) => !isNaN(x)); let lo = Math.min(...vals), hi = Math.max(...vals);
    if (state.view === "drift") { lo = Math.min(lo, -1.5); hi = Math.max(hi, 1.5); } if (ser.some((x) => x.bars)) lo = Math.min(lo, 0); if (hi - lo < 1) hi = lo + 1;
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const Wd = 680, Ht = 250, L = 44, R = 10, T = 18, B = 28, x = (i) => L + (i / Math.max(1, n - 1)) * (Wd - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
    const step = hourly ? 1 : 24, tx = (t) => x((t - s) / step);
    let g = `<svg viewBox="0 0 ${Wd} ${Ht}" width="100%" role="img" aria-label="${esc(VIEWS[state.view])}">`;
    if (A.W.install * 24 > s) g += `<rect x="${L}" y="${T}" width="${Math.max(0, tx(Math.min(e, A.W.install * 24)) - L)}" height="${Ht - T - B}" fill="#f1f0eb"/><text x="${L + 6}" y="${T + 14}" font-size="11" fill="#5d6170">not installed yet</text>`;
    for (const f of A.issues.concat(A.dips.map((d) => ({ ...d, type: "dip" })))) {
      if (f.e <= s || f.s >= e) continue; const col = f.type === "dip" ? "#9ccfb2" : TYPE[f.type][1];
      g += `<rect x="${tx(Math.max(s, f.s))}" y="${T}" width="${Math.max(2, tx(Math.min(e, f.e)) - tx(Math.max(s, f.s)))}" height="${Ht - T - B}" fill="${col}" opacity="${f.type === "dip" ? 0.35 : 0.16}"/>`;
    }
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; g += `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10.5" text-anchor="end" fill="#5d6170">${v.toFixed(Math.abs(hi - lo) < 10 ? 1 : 0)}</text>`; }
    if (state.view === "drift") g += `<line x1="${L}" x2="${Wd - R}" y1="${y(0)}" y2="${y(0)}" stroke="#5d6170" stroke-dasharray="2 3"/>`;
    if (state.view === "moist") g += `<line x1="${L}" x2="${Wd - R}" y1="${y(20)}" y2="${y(20)}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${Wd - R - 4}" y="${y(20) - 4}" font-size="10.5" text-anchor="end" fill="#b3261e">20 %</text>`;
    if (!hourly) SEASONS.forEach((S) => { g += `<line x1="${x(S.s)}" x2="${x(S.s)}" y1="${T}" y2="${Ht - B}" stroke="#c9c7bf"/><text x="${x(S.s) + 4}" y="${T - 5}" font-size="11" fill="#5d6170">${S.name}</text>`; });
    const ticks = hourly ? Array.from({ length: Math.ceil(n / 24) }, (_, i) => i * 24) : [0, 61, 122, 184, 245, 306];
    ticks.forEach((i) => { if (i < n) g += `<text x="${x(i)}" y="${Ht - 9}" font-size="10.5" text-anchor="middle" fill="#5d6170">${fmtDay(Math.floor((s + i * step) / 24))}</text>`; });
    for (const se of ser) {
      if (se.bars) { const bw = Math.max(1, (Wd - L - R) / n * 0.8); se.v.forEach((v, i) => { if (v > 0) g += `<rect x="${x(i) - bw / 2}" y="${y(v)}" width="${bw}" height="${y(Math.max(lo, 0)) - y(v)}" fill="${se.color}" opacity="0.55"/>`; }); continue; }
      let d = "", pen = false; se.v.forEach((v, i) => { if (isNaN(v)) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
      g += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="1.5"/>`;
    }
    // Out-of-range readings are not drawn as values; a red tick marks where they are.
    for (const f of A.issues) if (f.type === "range" && f.e > s && f.s < e && (state.view === "surf" && /Surf/.test(f.ch) || state.view === "moist" && f.ch === "moist" || state.view === "pm" && /PM/.test(f.ch))) g += `<path d="M${tx(Math.max(s, f.s))},${T} l-5,-8 h10 z" fill="#b3261e"/>`;
    g += "</svg>";
    const legend = ser.map((se) => `<span><span style="display:inline-block;width:12px;height:${se.bars ? 8 : 3}px;background:${se.color};vertical-align:middle"></span> ${esc(se.name)}</span>`).join("")
      + Object.entries(TYPE).map(([k, [lab, c]]) => (A.issues.some((f) => f.type === k) ? `<span><span style="display:inline-block;width:12px;height:10px;background:${c};opacity:.35;vertical-align:middle"></span> ${lab}</span>` : "")).join("")
      + (A.dips.length ? `<span><span style="display:inline-block;width:12px;height:10px;background:#9ccfb2;vertical-align:middle"></span> Afternoon dip under 20 % (normal)</span>` : "");
    return g + `<div class="row small" style="gap:12px;margin-top:4px">${legend}</div>`;
  }

  function render() {
    const p = P(); document.getElementById("alw-drift-v").textContent = p.driftTol.toFixed(1); document.getElementById("alw-gap-v").textContent = p.minGap; document.getElementById("alw-dry-v").textContent = p.dryHours;
    const all = WALLS.map((W) => analyse(W, p)), A = all.find((x) => x.W.id === state.wall);
    document.getElementById("alw-walls").innerHTML = WALLS.map((W) => `<button data-wall="${W.id}" class="${W.id === state.wall ? "on" : ""}">${esc(W.name)} (${W.facing}-facing)</button>`).join("");
    const span = state.zoom ? `${fmtHour(state.zoom.s)} to ${fmtHour(state.zoom.e - 1)}, hourly` : `whole record, daily means`;
    document.getElementById("alw-chart").innerHTML = `<div class="row" style="justify-content:space-between"><div class="label" style="margin:0">${esc(A.W.name)} · ${esc(VIEWS[state.view])} · ${span}</div>${state.zoom ? `<button class="btn small ghost" data-zoom="off">Show whole record</button>` : ""}</div>${chart(A)}`;
    // Issues for the selected wall (click a row to zoom).
    const recorded = N - A.W.install * 24;
    const dipLens = A.dips.map((d) => d.e - d.s);
    const rows = A.issues.slice().sort((a, b) => a.s - b.s).map((f, i) => `<tr data-s="${f.s}" data-e="${f.e}" data-v="${f.type === "dryout" ? "moist" : f.type === "range" ? (/PM/.test(f.ch) ? "pm" : f.ch === "moist" ? "moist" : "surf") : f.type === "drift" ? "drift" : "surf"}" style="cursor:pointer"><td><span class="pill" style="background:${TYPE[f.type][1]}22;color:${TYPE[f.type][1]}">${TYPE[f.type][0]}</span></td><td class="small">${f.ch === "*" ? "all channels" : esc(CH[f.ch].label)}</td><td class="mono small">${fmtHour(f.s)}<br>${fmtHour(f.e - 1)}</td><td class="mono">${f.e - f.s}</td><td class="small">${esc(f.what)}</td><td><span class="pill ${VERD[f.verdict][1]}">${VERD[f.verdict][0]}</span></td></tr>`).join("");
    const mid = A.dips[Math.floor(A.dips.length / 2)] || { s: 0, e: 0 }, dipHrs = A.dips.map((d) => d.s % 24);
    const dipRow = A.dips.length ? `<tr data-s="${mid.s}" data-e="${mid.e}" data-v="moist" style="cursor:pointer"><td><span class="pill good">Short dips</span></td><td class="small">${CH.moist.label}</td><td class="mono small">${fmtDay(Math.floor(A.dips[0].s / 24))} to ${fmtDay(Math.floor(A.dips[A.dips.length - 1].s / 24))}</td><td class="mono">${dipLens.reduce((a, b) => a + b, 0)}</td><td class="small">${A.dips.length} dips under 20 %, longest ${Math.max(...dipLens)} h, starting between ${String(Math.min(...dipHrs)).padStart(2, "0")}:00 and ${String(Math.max(...dipHrs)).padStart(2, "0")}:00; each recovers by itself. Shorter than ${p.dryHours} h, so not a failure.</td><td><span class="pill good">normal behaviour</span></td></tr>` : "";
    document.getElementById("alw-issues").innerHTML = `<div class="label" style="margin-top:16px">What the checks found on ${esc(A.W.name)} (click a row to zoom the chart)</div>
      <div class="tablewrap"><table><tr><th>Check</th><th>Channel</th><th>From / to</th><th>Hours</th><th>What the data shows</th><th>Verdict</th></tr>${rows}${dipRow}${!rows && !dipRow ? `<tr><td colspan="6" class="note">Nothing flagged.</td></tr>` : ""}</table></div>
      <p class="note">${recorded - A.missing} of ${recorded} expected hourly rows present since install${A.shortGaps ? `; ${A.shortGaps} short gaps under ${p.minGap} h are counted in coverage but not listed` : ""}.</p>`;
    // Season table for all walls.
    const st = all.map((X) => ({ X, s: seasonStats(X, p) }));
    const srows = st.map(({ X, s }) => s.map((r, i) => `<tr>${i === 0 ? `<td rowspan="4"><b>${esc(X.W.name)}</b><div class="note">${X.W.facing}-facing</div></td>` : ""}<td>${r.season}</td><td class="mono">${(100 * r.cover).toFixed(0)}%</td><td class="mono">${fmt(r.coolRaw)}</td><td class="mono"><b>${r.ok ? fmt(r.coolClean) : "n/a"}</b></td><td class="mono">${isNaN(r.pmRaw) ? "n/a" : fmt(r.pmRaw, 1) + "%"}</td><td class="mono">${r.ok && !isNaN(r.pmClean) ? `${fmt(r.pmClean, 1)}% ± ${r.pmCI.toFixed(1)}` : "n/a"}</td><td class="mono">${r.hours || r.rain ? r.rain.toFixed(0) : "n/a"}</td><td class="mono">${r.hours || r.water ? r.water.toFixed(1) : "n/a"}</td><td>${r.ok ? `<span class="pill good">trusted</span>` : r.hours ? `<span class="pill warn">too little trusted data</span>` : X.W.install < SEASONS[i].e ? `<span class="pill bad">all hours excluded</span>` : `<span class="pill">not installed</span>`}</td></tr>`).join("")).join("");
    // Fair and unfair comparisons between walls.
    const whole = st.map(({ X, s }) => { const h = s.reduce((a, r) => a + r.hours, 0); return { id: X.W.id, raw: s.reduce((a, r) => a + (isNaN(r.coolRaw) ? 0 : r.coolRaw * r.hours), 0) / Math.max(1, h), clean: s.filter((r) => r.hours).reduce((a, r) => a + r.coolClean * r.hours, 0) / Math.max(1, h), seasons: s.filter((r) => r.ok).map((r) => r.season) }; });
    const matched = SEASONS.map((S, i) => { const ok = st.filter(({ s }) => s[i].ok); return ok.length >= 2 ? `<li><b>${S.name}</b>: ${ok.map(({ X, s }) => `${X.W.id} ${fmt(s[i].coolClean)} °C`).join(", ")}</li>` : `<li><b>${S.name}</b>: ${ok.length ? `only Wall ${ok[0].X.W.id} has trusted data, nothing to compare` : "no wall has trusted data"}</li>`; }).join("");
    document.getElementById("alw-season").innerHTML = `<div class="label" style="margin-top:20px">Wall against control per season (all three walls)</div>
      <div class="tablewrap"><table><tr><th>Wall</th><th>Season</th><th>Trusted daytime hours</th><th>Cooling raw °C</th><th>Cooling trusted °C</th><th>PM2.5 lower raw</th><th>PM2.5 lower trusted</th><th>Rain mm</th><th>Irrigation L/m²</th><th>Status</th></tr>${srows}</table></div>
      <p class="note">Cooling = control surface minus Alive surface, 10:00 to 16:00. PM2.5 lower = how much lower the reading next to the Alive wall is than next to the control, daily, with a 95% interval over days. "Raw" uses every logged value as it is; "trusted" drops excluded hours and swaps corrected channels back. A season needs at least 60% of its daytime hours trusted.</p>
      <div class="grid2" style="margin-top:12px"><div class="card"><div class="label">Unfair: whole-record average cooling</div>${whole.map((w) => `<div>Wall ${w.id}: <b class="mono">${fmt(w.raw)} °C</b> raw, <span class="mono">${fmt(w.clean)} °C</span> trusted <span class="note">(${w.seasons.join(", ") || "no trusted season"})</span></div>`).join("")}<p class="note">Wall C was installed on ${fmtDay(WALLS[2].install)}, so its average holds only autumn and winter while A and B include summer. Ranking walls on this number compares seasons, not walls.</p></div>
      <div class="card"><div class="label">Fair: same season, trusted hours only</div><ul style="margin:0;padding-left:18px">${matched}</ul></div></div>`;
    // Did the checks find what was planted?
    const sc = scoreChecks(all), caught = sc.rows.filter((r) => r.caught).length;
    document.getElementById("alw-truth").innerHTML = `<div class="label" style="margin-top:20px">Checks against the planted problems: ${caught} of ${PLANTED.length} found, ${sc.unmatched.length} flag${sc.unmatched.length === 1 ? "" : "s"} with nothing planted</div>
      <div class="tablewrap"><table><tr><th>Wall</th><th>Planted</th><th>Hours</th><th>Found?</th><th>Planted hours covered</th><th>Extra hours flagged</th></tr>${sc.rows.map((r) => `<tr><td>${r.p.wall}</td><td class="small">${TYPE[r.p.type][0]}: ${esc(r.p.what)}</td><td class="mono">${r.p.e - r.p.s}</td><td><span class="pill ${r.caught ? "good" : "bad"}">${r.caught ? "found" : "missed"}</span></td><td class="mono">${(100 * r.cov).toFixed(0)}%</td><td class="mono">${r.extra}</td></tr>`).join("")}</table></div>
      ${sc.unmatched.length ? `<p class="err">Flags with nothing planted: ${sc.unmatched.map((f) => `${f.wall} ${TYPE[f.type][0]} ${fmtHour(f.s)}`).join("; ")}</p>` : `<p class="note">No check fired where nothing was planted (logger gaps are always real, so they are not counted here). Afternoon dips on south-facing Wall A: ${all[0].dips.length}, none reported as a failure.</p>`}`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    ["alw-drift", "alw-gap", "alw-dry"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("alw-view").innerHTML = Object.entries(VIEWS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    document.getElementById("alw-view").onchange = (e) => { state.view = e.target.value; render(); };
    document.getElementById("alw-tool").onclick = (e) => {
      const b = e.target.closest("[data-wall]"), z = e.target.closest("[data-zoom]"), tr = e.target.closest("tr[data-s]");
      if (b) { state.wall = b.dataset.wall; state.zoom = null; }
      else if (z) state.zoom = null;
      else if (tr) { const s = +tr.dataset.s, en = +tr.dataset.e; state.view = tr.dataset.v; document.getElementById("alw-view").value = state.view;
        if (en - s > 14 * 24) state.zoom = null; else { let a = Math.floor(s / 24) - 2, b = Math.ceil(en / 24) + 2; if (b - a < 6) { a -= 1; b = a + 6; } state.zoom = { s: Math.max(0, a) * 24, e: Math.min(DAYS, b) * 24 }; } }
      else return;
      render();
    };
    render();
  });
})();
