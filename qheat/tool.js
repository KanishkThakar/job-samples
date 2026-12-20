/* Geothermal well performance test set (demo). Two years of daily data from five invented deep coaxial wells,
   simulated with an infinite line-source model (daily load superposition) and a heat pump at a fixed fraction of
   Carnot COP. Traps are planted on purpose; each deviation carries its true cause. A naive baseline and two
   monitoring versions run on the measured data and are scored on outlet-temperature error, false alarms, missed
   faults and wrong-cause alarms, at the site they were tuned on and at one they were not.
   All sites, wells, loads and figures are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // ---------- physics ----------
  const CP = 4186, RHOC = 2.3e6, RB = 0.108, DAY = 86400, EULER = 0.5772156649, ETA = 0.5, N = 730, EVAL0 = 365;
  function E1(x) { // exponential integral: series for x < 1, continued fraction otherwise
    if (x < 1) { let s = -EULER - Math.log(x), term = 1; for (let k = 1; k < 40; k++) { term *= -x / k; s -= term / k; } return s; }
    let f = 0; for (let k = 40; k >= 1; k--) f = k / (1 + k / (x + f)); return Math.exp(-x) / (x + f);
  }
  // Rock temperature drop at the borehole wall per W/m of extraction, t seconds after the load starts (infinite line source).
  const gfun = (t, lam) => E1((RB * RB * RHOC) / (4 * lam * t)) / (4 * Math.PI * lam);
  // Heat pump COP: ETA x Carnot, evaporating 3 K below the well outlet, condensing 2 K above the network supply setpoint.
  const cop = (tOut, tSup) => ETA * (tSup + 2 + 273.15) / Math.max(5, (tSup + 2) - (tOut - 3));
  const rbOf = (m) => 0.05 + 0.18 / Math.sqrt(m); // effective borehole resistance falls with flow (synthetic form)
  function makeG(lam) { const g = new Float64Array(N + 2); for (let k = 1; k <= N + 1; k++) g[k] = gfun(k * DAY, lam); return g; }
  // Borehole wall temperature history from a load series q (W/m, + = extraction), via temporal superposition.
  function wallDrop(q, g, n) { let h = 0; for (let i = 0; i <= n; i++) h += (q[i] - (i ? q[i - 1] : 0)) * g[n - i + 1]; return h; }

  // ---------- sites and wells ----------
  const SITES = {
    North: { label: "Site North (tuning site)", tSurf: 6, grad: 21, lam: 3.1, tuned: true },
    East: { label: "Site East (not tuned on)", tSurf: 5, grad: 17, lam: 2.3, tuned: false },
  };
  const WELLS = [
    { id: "N1", site: "North", depth: 2000, flow: "constant", seed: 11, cap: 230, events: [
      { type: "cold spell", start: 395, end: 404, expect: "none", note: "Ten days, up to 14 K colder than normal; demand peaks and the outlet cools. Physics as expected, no fault." },
      { type: "setpoint change", start: 500, end: 520, expect: "none", note: "Operator raised the network supply setpoint from 60 to 68 °C. COP falls, the well gives a little less heat, the outlet runs warmer. No fault." }] },
    { id: "N2", site: "North", depth: 2000, flow: "constant", seed: 23, cap: 230, storage: true, events: [
      { type: "seasonal storage", start: 515, end: 660, expect: "none", note: "Summer surplus heat injected (days 150 to 240 and 515 to 605), then recovered. The well runs warmer than an extraction-only model expects. No fault." },
      { type: "meter gap zero-filled", start: 430, end: 436, expect: "data", note: "Flow meter offline for 7 days and the gap was filled with zeros, so computed well heat reads 0 while the heat pump runs. Data fault, not a well fault." },
      { type: "sensor drift", start: 665, end: 729, expect: "data", note: "Outlet temperature sensor drifts upward by 0.03 K a day. The well is fine; the data is not." }] },
    { id: "E1", site: "East", depth: 2000, flow: "variable", seed: 37, cap: 140, events: [
      { type: "cold spell", start: 380, end: 391, expect: "none", note: "Twelve days, up to 14 K colder than normal. No fault." },
      { type: "well fault", start: 640, end: 729, expect: "well", note: "Real underperformance: effective borehole resistance rises by 0.08 m·K/W over 30 days (a synthetic stand-in for heat short-circuiting through damaged inner-pipe insulation). The outlet runs colder than the rock allows." }] },
    { id: "E2", site: "East", depth: 2000, flow: "variable", seed: 41, cap: 140, storage: true, events: [
      { type: "seasonal storage", start: 515, end: 660, expect: "none", note: "Summer injection and recovery, as at N2. No fault." },
      { type: "meter gap zero-filled", start: 455, end: 461, expect: "data", note: "Flow meter gap filled with zeros for 7 days. Data fault." },
      { type: "setpoint change", start: 680, end: 700, expect: "none", note: "Supply setpoint raised from 60 to 66 °C. No fault." }] },
    { id: "E3", site: "East", depth: 2000, flow: "variable", seed: 53, cap: 140, events: [] },
  ];

  function simulate(w) {
    const S = SITES[w.site], r = rng(w.seed), L = w.depth, tg = S.tSurf + (S.grad * L) / 2000; // mean undisturbed rock temperature over the well
    const g = makeG(S.lam), q = new Float64Array(N);
    const ev = (t) => w.events.find((e) => e.type === t);
    const cold = ev("cold spell"), sp = ev("setpoint change"), gap = ev("meter gap zero-filled"), drift = ev("sensor drift"), fault = ev("well fault");
    const T = { air: [], demand: [], hp: [], elec: [], cop: [], qWell: [], inj: [], m: [], tOut: [], tIn: [], tOutHealthy: [], sup: [] };
    const M = { tOut: [], tIn: [], flow: [], hp: [], elec: [], inj: [] };
    let ar = 0;
    for (let n = 0; n < N; n++) {
      ar = 0.75 * ar + gauss(r) * 2.2;
      let air = 4.5 - 11 * Math.cos((2 * Math.PI * (n - 18)) / 365) + ar;
      if (cold && n >= cold.start && n <= cold.end) air -= 14 * Math.sin((Math.PI * (n - cold.start + 0.5)) / (cold.end - cold.start + 1));
      const doy = n % 365, injecting = w.storage && doy >= 150 && doy <= 240;
      const sup = sp && n >= sp.start ? (w.id === "E2" ? 66 : 68) : 60;
      const demand = 7 * Math.max(0, 17 - air) + 20;
      let base = 0; for (let i = 0; i < n; i++) base += (q[i] - (i ? q[i - 1] : 0)) * g[n - i + 1]; // earlier load steps, seen at the end of today
      let hp = 0, c = 0, Q = 0, m = 6, tOut = 12, tIn = 12, tF = 12, tOutH = 12;
      const rbFault = fault && n >= fault.start ? 0.08 * Math.min(1, (n - fault.start) / 30) : 0;
      for (let it = 0; it < 6; it++) {
        if (injecting) { hp = 0; c = 0; Q = -(90 + 20 * Math.sin((Math.PI * (doy - 150)) / 90)); m = 6; }
        else { hp = Math.min(demand, w.cap); c = cop(tOut, sup); Q = hp * (1 - 1 / c); m = w.flow === "constant" ? 6 : Math.min(8, Math.max(2.5, (Q * 1000) / (CP * 3))); }
        const qn = (Q * 1000) / L;
        // wall temperature at the end of today = earlier steps plus today's step (temporal superposition)
        const h = base + (qn - (n ? q[n - 1] : 0)) * g[1];
        const tB = tg - h, dT = (Q * 1000) / (m * CP);
        tF = tB - qn * (rbOf(m) + rbFault);
        tOut = tF + dT / 2; tIn = tF - dT / 2; tOutH = tB - qn * rbOf(m) + dT / 2;
      }
      q[n] = (Q * 1000) / L;
      Object.entries({ air, demand, hp, elec: c ? hp / c : 0, cop: c, qWell: Q, inj: injecting ? -Q : 0, m, tOut, tIn, tOutHealthy: tOutH, sup }).forEach(([k, v]) => T[k].push(v));
      const flowNoise = w.flow === "constant" ? 0.01 : 0.025;
      M.tOut.push(tOut + gauss(r) * 0.08 + (drift && n >= drift.start ? 0.03 * (n - drift.start) : 0));
      M.tIn.push(tIn + gauss(r) * 0.08);
      M.flow.push(gap && n >= gap.start && n <= gap.end ? 0 : m * (1 + gauss(r) * flowNoise));
      M.hp.push(hp * (1 + gauss(r) * 0.01)); M.elec.push((c ? hp / c : 0) * (1 + gauss(r) * 0.01)); M.inj.push(injecting ? -Q : 0);
    }
    return { w, tg, T, M };
  }

  // ---------- monitoring versions (they see only M, the well depth and the site's surface data) ----------
  function runs(flag, minLen) { const out = new Array(flag.length).fill(false); let s = -1; for (let i = 0; i <= flag.length; i++) { if (i < flag.length && flag[i]) { if (s < 0) s = i; } else if (s >= 0) { if (i - s >= minLen) for (let k = s; k < i; k++) out[k] = true; s = -1; } } return out; }
  function physicsPredict(qSeries, lam, tg, rb, L) {
    const g = makeG(lam), pred = new Float64Array(N);
    for (let n = 0; n < N; n++) pred[n] = tg - wallDrop(qSeries, g, n) - qSeries[n] * rb;
    return pred; // mean fluid temperature
  }
  const VERSIONS = {
    base: { name: "Baseline · same week last year", desc: "Predicts the outlet temperature as the 7-day mean of the measured outlet one year earlier. Alarms on a gap over the threshold." , th: 2.5, persist: 3 },
    v1: { name: "v1 · physics model tuned at North", desc: "Line-source model with Site North rock values, driven by heat computed from the flow meter and the two well temperatures. Extraction only.", th: 1.5, persist: 3 },
    v2: { name: "v2 · physics + data checks + refit per well", desc: "Heat from the heat-pump meters (heat minus electricity, minus injection), signed so storage counts. Flags flow-meter gaps and sensor disagreement as data faults. Refits rock conductivity, ground temperature and borehole resistance on each well's first year.", th: 1.2, persist: 3 },
  };
  function runVersion(vk, sim, th, persist) {
    const { M, w } = sim, L = w.depth, pred = new Float64Array(N), dataFlag = new Array(N).fill(false), why = new Array(N).fill("");
    if (vk === "base") {
      for (let n = EVAL0; n < N; n++) { let s = 0, k = 0; for (let j = n - 368; j <= n - 362; j++) if (j >= 0) { s += M.tOut[j]; k++; } pred[n] = s / k; }
    } else if (vk === "v1") {
      const S = SITES.North, tg = S.tSurf + (S.grad * L) / 2000;
      const q = new Float64Array(N); for (let n = 0; n < N; n++) q[n] = Math.max(0, M.flow[n] * CP * (M.tOut[n] - M.tIn[n])) / L;
      const tf = physicsPredict(q, S.lam, tg, 0.123, L);
      for (let n = 0; n < N; n++) pred[n] = tf[n] + (M.tOut[n] - M.tIn[n]) / 2;
    } else {
      const medFlow = [...M.flow].sort((a, b) => a - b)[N >> 1];
      const qkw = M.hp.map((h, n) => h - M.elec[n] - M.inj[n]);
      const q = new Float64Array(N); for (let n = 0; n < N; n++) q[n] = (qkw[n] * 1000) / L;
      const flowOk = M.flow.map((f, n) => !(f < 0.2 * medFlow && (M.elec[n] > 1 || M.inj[n] > 0)));
      const mis = M.flow.map((f, n) => (flowOk[n] ? (M.tOut[n] - M.tIn[n]) - (qkw[n] * 1000) / (f * CP) : 0));
      for (let n = 0; n < N; n++) {
        if (!flowOk[n]) { dataFlag[n] = true; why[n] = "flow reads 0 while the heat pump runs"; continue; }
        let s = 0, k = 0; for (let j = Math.max(0, n - 4); j <= n; j++) if (flowOk[j]) { s += mis[j]; k++; }
        if (k >= 3 && Math.abs(s / k) > 0.5) { dataFlag[n] = true; why[n] = `well temperatures disagree with the heat-pump energy balance by ${(s / k).toFixed(2)} K`; }
      }
      // refit on days 30..364: mean fluid temperature = tg - wallDrop(lam) - rb * q, linear in (tg, rb) for each lam
      let best = null;
      for (let lam = 1.8; lam <= 3.81; lam += 0.1) {
        const g = makeG(lam); let n0 = 0, sy = 0, sx = 0, sxx = 0, sxy = 0;
        for (let n = 30; n < EVAL0; n++) { if (!flowOk[n] || dataFlag[n]) continue; const y = (M.tOut[n] + M.tIn[n]) / 2 + wallDrop(q, g, n), x = -q[n]; n0++; sy += y; sx += x; sxx += x * x; sxy += x * y; }
        const rb = (n0 * sxy - sx * sy) / (n0 * sxx - sx * sx), tg = (sy - rb * sx) / n0;
        let sse = 0; for (let n = 30; n < EVAL0; n++) { if (!flowOk[n] || dataFlag[n]) continue; const e = (M.tOut[n] + M.tIn[n]) / 2 - (tg - wallDrop(q, g, n) - rb * q[n]); sse += e * e; }
        if (!best || sse < best.sse) best = { lam: +lam.toFixed(1), rb, tg, sse, rmse: Math.sqrt(sse / n0) };
      }
      const tf = physicsPredict(q, best.lam, best.tg, best.rb, L);
      for (let n = 0; n < N; n++) { const f = flowOk[n] ? M.flow[n] : medFlow; pred[n] = tf[n] + (qkw[n] * 1000) / (f * CP) / 2; }
      sim.fit = best;
    }
    const res = new Array(N).fill(0); for (let n = EVAL0; n < N; n++) res[n] = M.tOut[n] - pred[n];
    const wellFlag = runs(res.map((x, n) => n >= EVAL0 && !dataFlag[n] && Math.abs(x) > th), persist);
    const dataRun = vk === "v2" ? runs(dataFlag.map((x, n) => n >= EVAL0 && x), 1) : new Array(N).fill(false);
    const alarm = new Array(N).fill(null);
    for (let n = EVAL0; n < N; n++) alarm[n] = dataRun[n] ? "data" : wellFlag[n] ? "well" : null;
    return { pred, res, alarm, why };
  }

  // ---------- scoring against the hand-marked causes ----------
  function episodes(alarm) { const eps = []; let cur = null; for (let n = EVAL0; n < N; n++) { const a = alarm[n]; if (a && cur && cur.cls === a && cur.end === n - 1) cur.end = n; else if (a) { cur = { cls: a, start: n, end: n }; eps.push(cur); } else cur = null; } return eps; }
  function scoreWell(sim, out) {
    const evs = sim.w.events, eps = episodes(out.alarm), hits = {}, list = [];
    let fa = 0, wrong = 0;
    for (const ep of eps) {
      const inWin = evs.filter((e) => ep.start >= e.start && ep.start <= e.end);
      const ev = inWin.find((e) => e.expect === ep.cls) || inWin.find((e) => e.expect !== "none") || inWin[0];
      if (ev && ev.expect === ep.cls) { if (!hits[ev.type]) hits[ev.type] = ep.start - ev.start; list.push({ ep, kind: "hit", ev }); }
      else if (ev && ev.expect !== "none") { wrong++; list.push({ ep, kind: "wrong cause", ev }); }
      else { fa++; list.push({ ep, kind: "false alarm", ev }); }
    }
    const faults = evs.filter((e) => e.expect !== "none" && e.start >= EVAL0);
    const missed = faults.filter((e) => hits[e.type] === undefined);
    let ae = 0, k = 0, alarmDays = 0;
    for (let n = EVAL0; n < N; n++) { if (out.alarm[n]) alarmDays++; if (evs.some((e) => e.expect === "well" && n >= e.start && n <= e.end)) continue; ae += Math.abs(out.pred[n] - sim.T.tOut[n]); k++; }
    return { mae: ae / k, maeN: k, aeSum: ae, fa, wrong, missed: missed.length, faults: faults.length, hits, list, alarmDays };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  let SIMS = null, selWell = 1, selVer = "v2";
  const TH = { base: VERSIONS.base.th, v1: VERSIONS.v1.th, v2: VERSIONS.v2.th }, PERSIST = { base: 3, v1: 3, v2: 3 };
  function evaluateAll() {
    const R = {};
    for (const vk of Object.keys(VERSIONS)) R[vk] = SIMS.map((s) => { const out = runVersion(vk, s, TH[vk], PERSIST[vk]); return { s, out, sc: scoreWell(s, out) }; });
    return R;
  }
  function group(rows, site) {
    const rs = rows.filter((r) => r.s.w.site === site); const a = { ae: 0, k: 0, fa: 0, wrong: 0, missed: 0, faults: 0, alarmDays: 0, days: 0 };
    rs.forEach((r) => { a.ae += r.sc.aeSum; a.k += r.sc.maeN; a.fa += r.sc.fa; a.wrong += r.sc.wrong; a.missed += r.sc.missed; a.faults += r.sc.faults; a.alarmDays += r.sc.alarmDays; a.days += N - EVAL0; });
    a.mae = a.ae / a.k; return a;
  }
  let R = null;
  function renderScores() {
    R = evaluateAll();
    const row = (vk, site) => { const a = group(R[vk], site); return `<tr><td><b>${esc(VERSIONS[vk].name)}</b></td><td>${esc(SITES[site].label)}</td><td class="mono">${a.mae.toFixed(2)} K</td><td class="mono" style="color:${a.fa ? "var(--bad)" : "inherit"}">${a.fa}</td><td class="mono" style="color:${a.wrong ? "var(--bad)" : "inherit"}">${a.wrong}</td><td class="mono" style="color:${a.missed ? "var(--bad)" : "inherit"}">${a.missed}/${a.faults}</td><td class="mono">${Math.round((100 * a.alarmDays) / a.days)}%</td></tr>`; };
    $("qht-score").innerHTML = `<table><tr><th>Version</th><th>Site</th><th>Outlet temp error (MAE, healthy days)</th><th>False alarms</th><th>Wrong-cause alarms</th><th>Faults missed</th><th>Days in alarm</th></tr>${["North", "East"].map((site) => Object.keys(VERSIONS).map((vk) => row(vk, site)).join("")).join("")}</table>`;
    const b = group(R.base, "East"), v = group(R.v1, "East"), v2n = group(R.v2, "North"), v2e = group(R.v2, "East"), v1n = group(R.v1, "North");
    $("qht-note").innerHTML = `Scored on the second year only (days 365 to 729). v1 is ${v1n.mae.toFixed(2)} K off at North and ${v.mae.toFixed(2)} K at East, where the rock and the flow control differ from what it was tuned on; the baseline is ${b.mae.toFixed(2)} K at East. v2 is ${v2n.mae.toFixed(2)} K at North and ${v2e.mae.toFixed(2)} K at East.`;
    renderWell();
  }
  function renderWell() {
    const rr = R[selVer][selWell], s = rr.s, out = rr.out, sc = rr.sc, w = s.w;
    $("qht-wells").querySelectorAll("button").forEach((b) => b.classList.toggle("on", +b.dataset.w === selWell));
    $("qht-vers").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === selVer));
    const W = 760, H = 250, Lm = 38, Rm = 8, Tm = 12, Bm = 26;
    const vals = [], from = 0; for (let n = from; n < N; n++) { vals.push(s.M.tOut[n], s.T.tOut[n]); if (n >= EVAL0) vals.push(out.pred[n]); }
    const lo = Math.floor(Math.min(...vals)) - 1, hi = Math.ceil(Math.max(...vals)) + 1;
    const X = (n) => Lm + ((n - from) / (N - 1 - from)) * (W - Lm - Rm), Y = (v) => Tm + ((hi - v) / (hi - lo)) * (H - Tm - Bm);
    const poly = (arr, a, b, col, wid, dash) => `<polyline fill="none" stroke="${col}" stroke-width="${wid}" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${Array.from({ length: b - a }, (_, i) => `${X(a + i).toFixed(1)},${Y(arr[a + i]).toFixed(1)}`).join(" ")}"/>`;
    const bands = w.events.map((e) => `<rect x="${X(e.start)}" y="${Tm}" width="${Math.max(2, X(e.end) - X(e.start))}" height="${H - Tm - Bm}" fill="${e.expect === "none" ? "#e8efff" : e.expect === "data" ? "#fff1d6" : "#fde2df"}"/><text x="${X(e.start) + 2}" y="${Tm + 10}" font-size="9" fill="#555">${esc(e.type)}</text>`).join("");
    const stor = w.storage ? [150, 515].map((d) => `<rect x="${X(d)}" y="${H - Bm - 6}" width="${X(d + 90) - X(d)}" height="6" fill="#9ec1ff"/>`).join("") : "";
    const ticks = []; for (let n = EVAL0; n < N; n++) if (out.alarm[n]) ticks.push(`<rect x="${X(n)}" y="${H - Bm + 2}" width="${Math.max(1.2, X(n + 1) - X(n))}" height="7" fill="${out.alarm[n] === "data" ? "#c98a00" : "#c0392b"}"/>`);
    const yt = []; for (let v = Math.ceil(lo); v <= hi; v += Math.max(1, Math.round((hi - lo) / 6))) yt.push(`<line x1="${Lm}" x2="${W - Rm}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eee"/><text x="${Lm - 5}" y="${Y(v) + 3}" font-size="9" text-anchor="end" fill="#777">${v}</text>`);
    $("qht-chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Outlet temperature for well ${w.id}">${bands}${yt.join("")}
      <line x1="${X(EVAL0)}" x2="${X(EVAL0)}" y1="${Tm}" y2="${H - Bm}" stroke="#15171d" stroke-dasharray="3 3"/><text x="${X(EVAL0) + 3}" y="${H - Bm - 10}" font-size="9" fill="#15171d">scored year starts</text>
      ${poly(s.M.tOut, 0, N, "#b9bcc5", 1.2)}${poly(s.T.tOut, 0, N, "#15171d", 1)}${poly(out.pred, EVAL0, N, "#2f5bd3", 1.6)}${stor}${ticks.join("")}
      <text x="${Lm}" y="${H - 4}" font-size="9" fill="#777">day 0</text><text x="${W - Rm}" y="${H - 4}" font-size="9" text-anchor="end" fill="#777">day 729</text></svg>
      <div class="small note"><span style="color:#b9bcc5">━</span> measured outlet (°C) · <span style="color:#15171d">━</span> true outlet · <span style="color:#2f5bd3">━</span> ${esc(VERSIONS[selVer].name.split(" · ")[0])} prediction · bands: hand-marked events (blue: no fault, amber: data fault, red: well fault)${w.storage ? " · light blue strip: injection days" : ""} · ticks under the axis: alarms (red well, amber data)</div>`;
    const fit = selVer === "v2" && s.fit ? ` Refit on year 1: rock conductivity ${s.fit.lam} W/(m·K), mean ground temperature ${s.fit.tg.toFixed(1)} °C, borehole resistance ${s.fit.rb.toFixed(3)} m·K/W (fit error ${s.fit.rmse.toFixed(2)} K). Simulated truth: ${SITES[w.site].lam} W/(m·K), ${s.tg.toFixed(1)} °C.` : "";
    $("qht-well-info").innerHTML = `<div class="label">Well ${w.id} · ${esc(SITES[w.site].label)} · ${w.depth} m · ${w.flow} flow${w.storage ? " · seasonal storage" : ""}</div><div class="small">${esc(VERSIONS[selVer].desc)}${fit}</div>
      <div class="row small" style="margin-top:8px"><span class="pill info">MAE ${sc.mae.toFixed(2)} K</span><span class="pill ${sc.fa ? "bad" : "good"}">${sc.fa} false alarm${sc.fa === 1 ? "" : "s"}</span><span class="pill ${sc.wrong ? "bad" : "good"}">${sc.wrong} wrong cause</span><span class="pill ${sc.missed ? "bad" : "good"}">${sc.missed}/${sc.faults} faults missed</span></div>`;
    const evRows = w.events.map((e) => { const hit = sc.list.filter((x) => x.ev === e); const verdict = e.expect === "none" ? (hit.length ? `<span class="pill bad">${hit.length} false alarm${hit.length > 1 ? "s" : ""}</span>` : '<span class="pill good">quiet, correct</span>') : sc.hits[e.type] !== undefined ? `<span class="pill good">caught as ${e.expect} fault after ${sc.hits[e.type]} d</span>` : hit.some((x) => x.kind === "wrong cause") ? '<span class="pill bad">alarm with the wrong cause</span>' : '<span class="pill bad">missed</span>'; return `<div class="case"><div class="row" style="justify-content:space-between"><b>${esc(e.type)}</b><span class="meta">days ${e.start} to ${e.end} · expected: ${e.expect === "none" ? "no alarm" : e.expect + " alarm"}</span></div><div class="small">${esc(e.note)}</div><div style="margin-top:4px">${verdict}</div></div>`; }).join("");
    const stray = sc.list.filter((x) => !x.ev).map((x) => `<div class="small"><span class="pill bad">false alarm</span> days ${x.ep.start} to ${x.ep.end}: ${x.ep.cls} alarm during normal operation${x.ep.cls === "data" ? ` (${esc(out.why[x.ep.start])})` : ` (residual ${out.res[x.ep.start].toFixed(2)} K)`}</div>`).join("");
    $("qht-events").innerHTML = (evRows || '<div class="case"><b>Normal run</b><div class="small">No events at all: any alarm here is false.</div></div>') + (stray ? `<div class="case fail">${stray}</div>` : "");
  }
  function calc() {
    const v = (id) => +$(id).value;
    const L = v("qht-c-depth"), ts = v("qht-c-ts"), gr = v("qht-c-grad"), lam = v("qht-c-lam"), Qk = v("qht-c-q"), m = v("qht-c-m"), yrs = v("qht-c-yrs"), sup = v("qht-c-sup");
    const tBot = ts + (gr * L) / 1000, tg = ts + (gr * L) / 2000, qn = (Qk * 1000) / L, rg = gfun(yrs * 365.25 * DAY, lam), rb = rbOf(m);
    const tB = tg - qn * rg, tF = tB - qn * rb, dT = (Qk * 1000) / (m * CP), tOut = tF + dT / 2, tIn = tF - dT / 2;
    const c = cop(tOut, sup), hp = Qk / (1 - 1 / c), el = hp / c, carnot = (sup + 273.15) / (sup - tOut);
    $("qht-c-out").innerHTML = `<table>
      <tr><td>Rock at the bottom / mean along the well</td><td class="mono">${tBot.toFixed(1)} °C / ${tg.toFixed(1)} °C</td></tr>
      <tr><td>Extraction per metre</td><td class="mono">${qn.toFixed(1)} W/m</td></tr>
      <tr><td>Rock cooling at the wall after ${yrs} yr (line source)</td><td class="mono">${(qn * rg).toFixed(2)} K</td></tr>
      <tr><td>Fluid in / out of the well</td><td class="mono">${tIn.toFixed(1)} °C / ${tOut.toFixed(1)} °C</td></tr>
      <tr><td>Heat pump COP (${ETA} × Carnot, ${sup} °C supply)</td><td class="mono">${c.toFixed(2)} <span class="note">(ideal ${carnot.toFixed(2)})</span></td></tr>
      <tr><td>Heat to the network / electricity</td><td class="mono">${hp.toFixed(0)} kW / ${el.toFixed(0)} kW</td></tr>
      <tr><td>Heat over a year at this constant load</td><td class="mono">${((hp * 8760) / 1e6).toFixed(2)} GWh</td></tr></table>
      ${tOut < 2 ? '<div class="small" style="color:var(--bad);margin-top:6px">Outlet below 2 °C: this load is too high for this well and rock.</div>' : ""}`;
  }
  function init() {
    SIMS = WELLS.map(simulate);
    $("qht-wells").innerHTML = WELLS.map((w, i) => `<button data-w="${i}">${w.id} · ${w.site}</button>`).join("");
    $("qht-vers").innerHTML = Object.entries(VERSIONS).map(([k, v]) => `<button data-v="${k}">${esc(v.name)}</button>`).join("");
    $("qht-wells").querySelectorAll("button").forEach((b) => (b.onclick = () => { selWell = +b.dataset.w; renderWell(); }));
    $("qht-vers").querySelectorAll("button").forEach((b) => (b.onclick = () => { selVer = b.dataset.v; syncSliders(); renderWell(); }));
    const syncSliders = () => { $("qht-th").value = TH[selVer]; $("qht-th-v").textContent = (+TH[selVer]).toFixed(1); $("qht-p").value = PERSIST[selVer]; $("qht-p-v").textContent = PERSIST[selVer]; };
    $("qht-th").oninput = (e) => { TH[selVer] = +e.target.value; $("qht-th-v").textContent = TH[selVer].toFixed(1); renderScores(); };
    $("qht-p").oninput = (e) => { PERSIST[selVer] = +e.target.value; $("qht-p-v").textContent = PERSIST[selVer]; renderScores(); };
    ["qht-c-depth", "qht-c-ts", "qht-c-grad", "qht-c-lam", "qht-c-q", "qht-c-m", "qht-c-yrs", "qht-c-sup"].forEach((id) => ($(id).oninput = calc));
    syncSliders(); renderScores(); calc();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
