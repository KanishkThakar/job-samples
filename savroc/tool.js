/* Plating line monitoring test set (demo). Twelve synthetic two-week runs from two invented Cr(III) hard chrome lines
   (a continuous reference line and a converted open-tank line), one row per load: load area, set and measured current,
   bath temperature, Cr(III) and pH readings, plating time and measured chromium thickness over a nickel anchor layer.
   Thickness follows Faraday's law (d = j * eta * t * M / (n * F * rho)); traps are planted on purpose (slow chemistry
   drift, part geometry changes, restarts after a weekend shutdown, sensor calibration drift, new part types, a converted
   line, normal runs) and every real problem has a hand-marked start. Two monitoring versions run as code on the same
   readings and a scorer counts problems caught, loads to detection, false alarms and below-spec loads shipped, per line.
   Bath sensitivities, setpoints and thickness limits are simplified placeholders, not process data. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // ---------- Faraday's law (real constants) ----------
  const FARADAY = 96485.33, CR = { M: 51.996, n: 3, rho: 7.19 }, NI = { M: 58.693, n: 2, rho: 8.908 };
  // thickness in micrometres from current density j (A/dm2), minutes, current efficiency eff (0..1)
  const faradayUm = (j, min, eff, el) => (j / 100) * eff * (min * 60) * el.M / (el.n * FARADAY) / el.rho * 1e4;

  // ---------- invented parts, lines and bath (all setpoints and limits are simplified placeholders) ----------
  const PARTS = {
    rod50: { label: "Cylinder rods Ø50 × 800 mm", each: Math.PI * 0.5 * 8, per: 3, j: 25, min: 55, ni: 25, lim: 24 },
    rod80: { label: "Cylinder rods Ø80 × 1200 mm", each: Math.PI * 0.8 * 12, per: 2, j: 25, min: 55, ni: 25, lim: 24 },
    stem8: { label: "Valve stems Ø8 × 100 mm", each: Math.PI * 0.08 * 1.0, per: 120, j: 25, min: 14, ni: 8, lim: 5 },
    shock20: { label: "Shock absorber rods Ø20 × 300 mm", each: Math.PI * 0.2 * 3, per: 16, j: 25, min: 28, ni: 15, lim: 10 },
  };
  const LINES = {
    A: { name: "Line A", long: "Line A · reference, continuous (monitors tuned here)", eff: 0.14, tSd: 0.3, rodsPer: 3 },
    B: { name: "Line B", long: "Line B · converted open-tank (not tuned on)", eff: 0.133, tSd: 0.9, rodsPer: 2 },
  };
  const BATH = { C0: 20, pH0: 2.5, T0: 40, cSd: 0.25, pSd: 0.03, NI_J: 3, NI_EFF: 0.95 };
  const tempFactor = (T) => 1 - 0.04 * Math.max(0, BATH.T0 - T) - 0.02 * Math.max(0, T - BATH.T0);   // placeholder sensitivity
  const GAUGE_EVERY = 3;                                                      // the thickness gauge measures every 3rd load
  const LOAD_HOURS = [6, 8, 10, 12, 14, 16], DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

  // ---------- the 12 synthetic runs; fault.onset is the hand-marked load where the real problem starts ----------
  const RUNS = [
    { id: "R01", line: "A", trap: "Normal run, Ø50 rods", plan: [[1, "rod50"]] },
    { id: "R02", line: "A", trap: "Slow chemistry drift: Cr(III) dosing pump under-feeds", plan: [[1, "rod50"]], fault: { kind: "chem", onset: 14, rate: 0.1, ok: ["chem", "eff", "thick"], what: "Cr(III) falling 0.1 g/L per load" } },
    { id: "R03", line: "A", trap: "Part geometry change: Ø80 rods from load 25, current doubles at the same current density", plan: [[1, "rod50"], [25, "rod80"]] },
    { id: "R04", line: "A", trap: "Restart after a weekend shutdown, bath back at temperature before the first load", plan: [[1, "rod50"]], restart: "warm" },
    { id: "R05", line: "A", trap: "Restart after a weekend shutdown, first loads go in while the bath is still cold", plan: [[1, "rod50"]], restart: "cold", fault: { kind: "cold", onset: 31, ok: ["temp", "eff", "thick"], what: "loads 31 to 34 plated below 40 °C" } },
    { id: "R06", line: "A", trap: "Sensor calibration drift: pH probe reads high, bath unchanged", plan: [[1, "rod50"]], fault: { kind: "ph", onset: 16, rate: 0.006, ok: ["ph"], what: "pH probe offset growing 0.006 per load" } },
    { id: "R07", line: "A", trap: "New part type: valve stems from load 31, thinner target and shorter plating time", plan: [[1, "rod50"], [31, "stem8"]] },
    { id: "R08", line: "A", trap: "Rack contact wearing: delivered current falls 1 % per load", plan: [[1, "rod50"]], fault: { kind: "contact", onset: 22, rate: 0.01, ok: ["current", "eff", "thick"], what: "current 1 % lower each load" } },
    { id: "R09", line: "B", trap: "Normal run on the converted line", plan: [[1, "rod50"]] },
    { id: "R10", line: "B", trap: "Slow chemistry drift on the converted line", plan: [[1, "rod50"]], fault: { kind: "chem", onset: 12, rate: 0.1, ok: ["chem", "eff", "thick"], what: "Cr(III) falling 0.1 g/L per load" } },
    { id: "R11", line: "B", trap: "Sensor calibration drift: temperature probe reads high, controller lets the bath cool", plan: [[1, "rod50"]], fault: { kind: "tprobe", onset: 18, rate: 0.12, ok: ["eff", "thick"], what: "probe offset growing 0.12 °C per load" } },
    { id: "R12", line: "B", trap: "Weekend restart (bath warm in time) and a new part type: shock absorber rods", plan: [[1, "shock20"]], restart: "warm" },
  ];

  // ---------- generator: one row per load, plus warm-up readings on a restart morning ----------
  function partAt(run, load) { let p = run.plan[0][1]; for (const [from, k] of run.plan) if (load >= from) p = k; return p; }
  function build(run, ri) {
    const L = LINES[run.line], r = rng(5100 + ri * 101), rows = [], f = run.fault;
    let load = 0;
    for (let w = 0; w < 2; w++) for (let d = 0; d < 5; d++) {
      const day = w * 7 + d, mondayRestart = run.restart && w === 1 && d === 0;
      if (mondayRestart) {
        const warm = run.restart === "warm" ? [[4, 27], [5, 34]] : [[5, 25]];
        warm.forEach(([h, T], k) => rows.push({ id: "W" + (k + 1), warm: true, h: day * 24 + h, clock: `${DAYS[d]} ${String(h).padStart(2, "0")}:00`, tRead: T + gauss(r) * 0.3, tTrue: T, cRead: BATH.C0 + gauss(r) * BATH.cSd, phRead: BATH.pH0 + gauss(r) * BATH.pSd }));
      }
      LOAD_HOURS.forEach((h, k) => {
        load++;
        const pk = partAt(run, load), P = PARTS[pk], per = pk === "rod50" ? L.rodsPer : P.per;
        const area = P.each * per, m = f && load >= f.onset ? load - f.onset + 1 : 0;
        let C = BATH.C0, pH = BATH.pH0, Ttrue = BATH.T0 + gauss(r) * L.tSd, tOff = 0, phOff = 0, contact = 1;
        if (f && m > 0 && f.kind === "chem") C -= f.rate * m;
        if (f && m > 0 && f.kind === "ph") phOff = f.rate * m;
        if (f && m > 0 && f.kind === "contact") contact = 1 - f.rate * m;
        if (f && m > 0 && f.kind === "tprobe") { tOff = f.rate * m; Ttrue -= tOff; }   // controller holds the reading at 40, so the bath cools
        let tIdeal = BATH.T0 - tOff;
        if (mondayRestart && run.restart === "cold" && k < 4) { tIdeal = [31, 34.5, 37.5, 39.5][k]; Ttrue = tIdeal + gauss(r) * 0.2; }
        const eff = L.eff * (C / BATH.C0) * tempFactor(Ttrue);
        const iSet = P.j * area, iMeas = iSet * contact * (1 + gauss(r) * 0.004), j = iMeas / area;
        const dTrue = faradayUm(j, P.min, eff, CR), gaugeNoise = 1 + gauss(r) * 0.03, sampled = load % GAUGE_EVERY === 0, dMeas = sampled ? dTrue * gaugeNoise : null;
        rows.push({
          id: "L" + load, load, h: day * 24 + h, clock: `${DAYS[d]} ${String(h).padStart(2, "0")}:00`, part: pk, area, iSet, iMeas, jSet: P.j, j, min: P.min, lim: P.lim,
          tTrue: Ttrue, tRead: Ttrue + tOff + gauss(r) * 0.1, cTrue: C, cRead: C + gauss(r) * BATH.cSd, phTrue: pH, phRead: pH + phOff + gauss(r) * BATH.pSd,
          eff, dTrue, dMeas, tIdeal, tOff, phOff, contact, effMeas: sampled ? dMeas / faradayUm(j, P.min, 1, CR) : null, ni: faradayUm(BATH.NI_J, P.ni, BATH.NI_EFF, NI) * (1 + gauss(r) * 0.02),
        });
      });
    }
    return rows;
  }
  const DATA = RUNS.map(build);

  // ---------- noise-free check: re-derive each hand mark from the hidden physical state, without the noise ----------
  function oracle(ri) {
    const x = DATA[ri].find((r) => !r.warm && (r.cTrue < BATH.C0 || r.phOff > 0 || r.tOff > 0 || r.contact < 1 || tempFactor(r.tIdeal) < 1));
    return x ? x.load : null;
  }
  const MARK_AGREE = RUNS.filter((run, i) => (run.fault ? run.fault.onset : null) === oracle(i)).length;

  // ---------- monitoring versions (both tuned on Line A); each returns alarm events {row id, signal, text} ----------
  const VERSIONS = {
    "Monitor v1": { note: "fixed bands from Line A on every reading: current 800 to 1100 A, temperature 38 to 42 °C, Cr(III) at least 18 g/L, pH 2.3 to 2.7, chromium at least 24 µm; alarms when a reading leaves its band" },
    "Monitor v2": { note: "skips warm-up readings, checks current density against the set point (±5 %), each part's own thickness limit, temperature 38 to 42 °C on loads, and CUSUM charts on Cr(III), pH and Faraday efficiency against Line A's 14.0 % baseline" },
  };
  function runV1(rows) {
    const ev = [], out = {};
    const check = (x, sig, bad, txt) => { if (bad && !out[sig]) ev.push({ row: x.id, sig, txt }); out[sig] = bad; };
    for (const x of rows) {
      check(x, "temp", x.tRead < 38 || x.tRead > 42, `temperature ${x.tRead.toFixed(1)} °C`);
      check(x, "chem", x.cRead < 18, `Cr(III) ${x.cRead.toFixed(1)} g/L`);
      check(x, "ph", x.phRead < 2.3 || x.phRead > 2.7, `pH ${x.phRead.toFixed(2)}`);
      if (x.warm) continue;
      check(x, "current", x.iMeas < 800 || x.iMeas > 1100, `current ${Math.round(x.iMeas)} A`);
      if (x.dMeas != null) check(x, "thick", x.dMeas < 24, `chromium ${x.dMeas.toFixed(1)} µm`);
    }
    return ev;
  }
  function runV2(rows) {
    const ev = [], out = {}, S = { chem: 0, phU: 0, phL: 0, eff: 0 };
    const check = (x, sig, bad, txt) => { if (bad && !out[sig]) ev.push({ row: x.id, sig, txt }); out[sig] = bad; };
    for (const x of rows) {
      if (x.warm) continue;
      const jr = x.j / x.jSet;
      check(x, "current", jr < 0.95 || jr > 1.05, `current density ${x.j.toFixed(1)} A/dm² (${Math.round(jr * 100)} % of set point)`);
      check(x, "temp", x.tRead < 38 || x.tRead > 42, `temperature ${x.tRead.toFixed(1)} °C`);
      if (x.dMeas != null) check(x, "thick", x.dMeas < x.lim, `chromium ${x.dMeas.toFixed(1)} µm under the ${x.lim} µm limit`);
      S.chem = Math.max(0, S.chem - (x.cRead / BATH.C0 - 1) - 0.015);
      if (S.chem > 0.06) { ev.push({ row: x.id, sig: "chem", txt: `Cr(III) CUSUM, reading ${x.cRead.toFixed(1)} g/L` }); S.chem = 0; }
      S.phU = Math.max(0, S.phU + (x.phRead - BATH.pH0) - 0.03); S.phL = Math.max(0, S.phL - (x.phRead - BATH.pH0) - 0.03);
      if (S.phU > 0.12 || S.phL > 0.12) { ev.push({ row: x.id, sig: "ph", txt: `pH CUSUM, reading ${x.phRead.toFixed(2)}` }); S.phU = S.phL = 0; }
      if (x.effMeas != null) S.eff = Math.max(0, S.eff - (x.effMeas / 0.14 - 1) - 0.03);
      if (S.eff > 0.15) { ev.push({ row: x.id, sig: "eff", txt: `efficiency CUSUM, ${(x.effMeas * 100).toFixed(1)} % against 14.0 %` }); S.eff = 0; }
    }
    return ev;
  }
  const OUT = { "Monitor v1": DATA.map(runV1), "Monitor v2": DATA.map(runV2) };

  // ---------- scorer ----------
  const SIGNAL = { temp: "temperature", chem: "Cr(III)", ph: "pH", current: "current", thick: "thickness", eff: "efficiency" };
  function judge(ri, events) {
    const run = RUNS[ri], rows = DATA[ri], idx = Object.fromEntries(rows.map((x, i) => [x.id, i])), f = run.fault;
    const evs = (events || []).filter((e) => idx[e.row] !== undefined).sort((a, b) => idx[a.row] - idx[b.row]);
    const res = { fa: 0, faTxt: [], det: null, bad: 0, loads: rows.filter((x) => !x.warm).length };
    const onsetI = f ? rows.findIndex((x) => x.load === f.onset) : Infinity;
    for (const e of evs) {
      const i = idx[e.row];
      if (i < onsetI || res.det) { if (!res.det) { res.fa++; res.faTxt.push(`${e.row} ${SIGNAL[e.sig] || e.sig}`); } continue; }
      if (f.ok.includes(e.sig)) res.det = { e, i };
      else { res.fa++; res.faTxt.push(`${e.row} ${SIGNAL[e.sig] || e.sig}`); }
    }
    if (f) {
      const stop = res.det ? res.det.i : rows.length;
      for (let i = onsetI; i < stop; i++) if (!rows[i].warm && rows[i].dTrue < rows[i].lim) res.bad++;
      if (res.det) { const x = rows[res.det.i]; res.ttdLoads = (x.load || f.onset) - f.onset; res.ttdHours = x.h - rows[onsetI].h; }
    }
    return res;
  }
  function score(byRun) {
    const s = { per: [], lines: {} };
    for (const k of Object.keys(LINES)) s.lines[k] = { probs: 0, hit: 0, ttd: [], hrs: [], fa: 0, loads: 0, bad: 0 };
    RUNS.forEach((run, ri) => {
      const j = judge(ri, byRun[run.id]), l = s.lines[run.line];
      s.per.push(j); l.fa += j.fa; l.loads += j.loads; l.bad += j.bad;
      if (run.fault) { l.probs++; if (j.det) { l.hit++; l.ttd.push(j.ttdLoads); l.hrs.push(j.ttdHours); } }
    });
    const sum = (k) => Object.values(s.lines).reduce((a, l) => a + (Array.isArray(l[k]) ? l[k].length : l[k]), 0);
    const all = (k) => Object.values(s.lines).flatMap((l) => l[k]);
    const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
    Object.assign(s, { probs: sum("probs"), hit: sum("hit"), fa: sum("fa"), loads: sum("loads"), bad: sum("bad"), ttd: mean(all("ttd")), hrs: mean(all("hrs")) });
    for (const l of Object.values(s.lines)) { l.mttd = mean(l.ttd); l.fa100 = (100 * l.fa) / l.loads; }
    return s;
  }
  const byRunOf = (name) => Object.fromEntries(RUNS.map((run, i) => [run.id, OUT[name][i]]));

  // ---------- chart ----------
  const SERIES = {
    thick: { label: "Chromium thickness (µm)", get: (x) => x.dMeas, truth: (x) => x.dTrue, lim: (x) => x.lim },
    jdens: { label: "Current density (A/dm²)", get: (x) => x.j, lim: (x) => x.jSet * 0.95 },
    current: { label: "Current (A)", get: (x) => x.iMeas, band: [800, 1100] },
    temp: { label: "Temperature (°C)", get: (x) => x.tRead, truth: (x) => x.tTrue, band: [38, 42], warm: true },
    chem: { label: "Cr(III) (g/L)", get: (x) => x.cRead, truth: (x) => x.cTrue, band: [18, null], warm: true },
    ph: { label: "pH", get: (x) => x.phRead, truth: (x) => x.phTrue, band: [2.3, 2.7], warm: true },
    eff: { label: "Faraday efficiency (%)", get: (x) => (x.effMeas == null ? null : x.effMeas * 100), truth: (x) => x.eff * 100, band: [14, null] },
  };
  function chart(ri, sk, cursor, own) {
    const rows = DATA[ri], S = SERIES[sk], W = 640, H = 250, x0 = 46, x1 = W - 10, y0 = 46, y1 = H - 26, n = rows.length;
    const pts = rows.map((x, i) => ({ i, v: x.warm && !S.warm ? null : S.get(x), t: S.truth && !(x.warm && !S.warm) ? S.truth(x) : null, l: S.lim && !x.warm ? S.lim(x) : null }));
    const vals = pts.flatMap((p) => [p.v, p.t, p.l]).concat(S.band || []).filter((v) => v != null && isFinite(v));
    let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const X = (i) => x0 + (i / Math.max(1, n - 1)) * (x1 - x0), Y = (v) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);
    let g = "";
    for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4; g += `<line x1="${x0}" x2="${x1}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eeece6"/><text x="${x0 - 4}" y="${Y(v) + 3}" font-size="9" text-anchor="end" fill="#5d6170">${v.toFixed(Math.abs(hi - lo) < 3 ? 2 : Math.abs(hi - lo) < 30 ? 1 : 0)}</text>`; }
    const wk = rows.findIndex((x) => x.h >= 7 * 24);
    if (wk > 0) g += `<line x1="${(X(wk - 1) + X(wk)) / 2}" x2="${(X(wk - 1) + X(wk)) / 2}" y1="${y0}" y2="${y1}" stroke="#5d6170" stroke-dasharray="1 3"/><text x="${(X(wk - 1) + X(wk)) / 2 + 3}" y="${y1 - 4}" font-size="9" fill="#5d6170">weekend</text>`;
    if (S.band) for (const b of S.band) if (b != null) g += `<line x1="${x0}" x2="${x1}" y1="${Y(b)}" y2="${Y(b)}" stroke="#8a5a00" stroke-dasharray="4 3"/>`;
    const f = RUNS[ri].fault;
    if (f) { const oi = rows.findIndex((x) => x.load === f.onset); g += `<line x1="${X(oi)}" x2="${X(oi)}" y1="${y0 - 6}" y2="${y1}" stroke="#1f7a4d" stroke-width="1.5" stroke-dasharray="4 2"/><text x="${X(oi) + 3}" y="${y0 - 8}" font-size="9" fill="#1f7a4d">hand-marked start, load ${f.onset}</text>`; }
    const path = (key, col, dash, w) => { let d = "", on = false; pts.forEach((p) => { if (p[key] == null) { if (key !== "v" || rows[p.i].warm && S.warm) on = false; return; } d += `${on ? "L" : "M"}${X(p.i).toFixed(1)},${Y(p[key]).toFixed(1)} `; on = true; }); return d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ""}/>` : ""; };
    g += path("l", "#b3261e", "5 3", 1.2) + path("t", "#9aa3b5", "2 2", 1.2) + path("v", "#2f5bea", "", 1.6);
    pts.forEach((p) => { if (p.v != null) g += `<circle cx="${X(p.i)}" cy="${Y(p.v)}" r="${rows[p.i].warm ? 3 : 1.8}" fill="${rows[p.i].warm ? "#d49a1f" : "#2f5bea"}"/>`; });
    const lanes = Object.keys(OUT).map((nm) => [nm, OUT[nm][ri]]).concat(own ? [["Yours", own[RUNS[ri].id] || []]] : []), col = ["#2f5bea", "#b3261e", "#1f7a4d"];
    lanes.forEach(([nm, evs], li) => {
      const y = 12 + li * 11;
      g += `<text x="2" y="${y + 3}" font-size="8.5" fill="${col[li]}">${esc(nm.replace("Monitor ", ""))}</text>`;
      for (const e of evs) { const i = rows.findIndex((x) => x.id === e.row); if (i >= 0) g += `<path d="M${X(i) - 3.5},${y - 3} L${X(i) + 3.5},${y - 3} L${X(i)},${y + 3} Z" fill="${col[li]}"><title>${esc(nm)}: ${esc(e.row)} ${esc(SIGNAL[e.sig] || e.sig)}</title></path>`; }
    });
    g += `<line x1="${X(cursor)}" x2="${X(cursor)}" y1="${y0}" y2="${y1}" stroke="#17181c" stroke-width=".8"/>`;
    g += `<text x="${x0}" y="${H - 8}" font-size="9" fill="#5d6170">${esc(rows[0].clock)}</text><text x="${x1}" y="${H - 8}" font-size="9" text-anchor="end" fill="#5d6170">${esc(rows[n - 1].clock)} (week 2)</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(S.label)} per load">${g}</svg>`;
  }
  function inspector(ri, i) {
    const x = DATA[ri][i], f1 = (v, d) => (v == null ? "n/a" : v.toFixed(d));
    if (x.warm) return `<div class="small"><b class="mono">${esc(x.id)}</b> · ${esc(x.clock)} · warm-up reading, no load in the tank</div><div class="small" style="margin-top:6px">Temperature ${f1(x.tRead, 1)} °C · Cr(III) ${f1(x.cRead, 1)} g/L · pH ${f1(x.phRead, 2)}</div>`;
    const P = PARTS[x.part], tot = x.ni + x.dTrue, wNi = Math.max(8, (x.ni / tot) * 220), wCr = Math.max(8, (x.dTrue / tot) * 220);
    return `<div class="small"><b class="mono">${esc(x.id)}</b> · ${esc(x.clock)} · ${esc(P.label)}, ${x.area.toFixed(1)} dm² per load</div>
      <svg viewBox="0 0 330 34" width="100%" style="margin:8px 0 2px"><rect x="0" y="4" width="70" height="22" fill="#9aa3b5"/><text x="35" y="19" font-size="9" text-anchor="middle" fill="#fff">steel core</text><rect x="70" y="4" width="${wNi}" height="22" fill="#c9b27a"/><text x="${70 + wNi / 2}" y="19" font-size="9" text-anchor="middle">Ni ${f1(x.ni, 1)}</text><rect x="${70 + wNi}" y="4" width="${wCr}" height="22" fill="#2f5bea"/><text x="${70 + wNi + wCr / 2}" y="19" font-size="9" text-anchor="middle" fill="#fff">Cr(III) ${f1(x.dTrue, 1)} µm</text></svg>
      <table class="small"><tbody>
      <tr><td>Current</td><td>${Math.round(x.iMeas)} A measured, ${Math.round(x.iSet)} A set</td></tr>
      <tr><td>Current density</td><td>${f1(x.j, 2)} A/dm² (set ${x.jSet})</td></tr>
      <tr><td>Temperature</td><td>${f1(x.tRead, 1)} °C read, ${f1(x.tTrue, 1)} °C true</td></tr>
      <tr><td>Cr(III) · pH</td><td>${f1(x.cRead, 1)} g/L (true ${f1(x.cTrue, 1)}) · ${f1(x.phRead, 2)} (true ${f1(x.phTrue, 2)})</td></tr>
      <tr><td>Chromium</td><td>${x.dMeas == null ? "not measured (the gauge takes every 3rd load)" : f1(x.dMeas, 1) + " µm measured"}, ${f1(x.dTrue, 1)} µm true, limit ${x.lim} µm ${x.dTrue < x.lim ? '<span class="pill bad">below spec</span>' : ""}</td></tr>
      </tbody></table>
      <div class="small mono" style="margin-top:6px">d = j·η·t·M/(n·F·ρ) = ${f1(x.j / 100, 4)} A/cm² × ${f1(x.eff * 100, 1)} % × ${x.min * 60} s × ${CR.M} g/mol / (${CR.n} × ${FARADAY} C/mol × ${CR.rho} g/cm³) = ${f1(x.dTrue, 1)} µm</div>
      <div class="small note">${x.effMeas == null ? "No gauge reading, so no measured efficiency on this load." : `Measured efficiency from the gauge: ${f1(x.effMeas * 100, 1)} % (thickness over the Faraday thickness at 100 %).`} Values marked true are known only because the data is synthetic.</div>`;
  }

  // ---------- UI ----------
  let tab = "Monitor v1", sel = 1, sig = "thick", cur = 20, custom = null;
  const KP = { ok: "good", hit: "good", late: "warn", miss: "bad", fa: "bad" };
  function verdict(ri, j) {
    const f = RUNS[ri].fault;
    if (!f) return j.fa ? { k: "fa", t: `${j.fa} false alarm${j.fa > 1 ? "s" : ""}: ${j.faTxt.slice(0, 3).join(", ")}${j.fa > 3 ? ", ..." : ""}` } : { k: "ok", t: "no alarm" };
    const extra = j.fa ? `; ${j.fa} false alarm${j.fa > 1 ? "s" : ""} before` : "";
    if (!j.det) return { k: "miss", t: `missed${j.bad ? `, ${j.bad} below-spec loads shipped` : ""}${extra}` };
    return { k: j.bad ? "late" : "hit", t: `${SIGNAL[j.det.e.sig]} at ${j.det.e.row}, ${j.ttdLoads} loads after${j.bad ? `, ${j.bad} below-spec loads shipped first` : ""}${extra}` };
  }
  function render() {
    $("sav-tabs").innerHTML = Object.keys(OUT).concat(["Paste my own"]).map((n) => `<button class="${n === tab ? "on" : ""}" data-t="${esc(n)}">${esc(n)}</button>`).join("");
    $("sav-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = b.getAttribute("data-t"); render(); }));
    $("sav-paste").style.display = tab === "Paste my own" ? "" : "none";
    const own = tab === "Paste my own" ? custom || {} : null;
    const s = score(own || byRunOf(tab)), A = s.lines.A, B = s.lines.B, f1 = (v) => (isNaN(v) ? "n/a" : v.toFixed(1));
    $("sav-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Real problems caught</div><div class="stat">${s.hit} / ${s.probs}</div><div class="small note">${s.bad} below-spec loads shipped before an alarm</div></div>
      <div class="card"><div class="label">Time to detection</div><div class="stat">${f1(s.ttd)} <small>loads, mean</small></div><div class="small note">${f1(s.hrs)} hours from the hand-marked start, on catches</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat">${s.fa} <small>over ${s.loads} loads</small></div><div class="small note">alarms on normal runs, before a problem starts, or on the wrong signal</div></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Line</th><th>Caught</th><th>Mean loads to detect</th><th>False alarms per 100 loads</th><th>Below-spec loads shipped</th></tr></thead><tbody>
      <tr><td>${esc(LINES.A.long)}</td><td>${A.hit} / ${A.probs}</td><td>${f1(A.mttd)}</td><td>${f1(A.fa100)}</td><td>${A.bad}</td></tr>
      <tr><td>${esc(LINES.B.long)}</td><td>${B.hit} / ${B.probs}</td><td>${f1(B.mttd)}</td><td>${f1(B.fa100)}</td><td>${B.bad}</td></tr></tbody></table></div>
      <div class="small note" style="margin-top:8px">${own ? "Your pasted alarms." : `${esc(tab)}: ${esc(VERSIONS[tab].note)}.`} A version that alarms all the time also catches problems early: read caught together with false alarms.</div>`;
    const names = Object.keys(OUT), scores = names.map((n) => score(byRunOf(n))).concat(own ? [s] : []);
    $("sav-head").innerHTML = `<tr><th>Run</th><th>Line</th><th>Trap planted</th><th>Hand mark</th>${names.concat(own ? ["Yours"] : []).map((n) => `<th>${esc(n)}</th>`).join("")}</tr>`;
    $("sav-rows").innerHTML = RUNS.map((run, ri) => `<tr class="sav-row${ri === sel ? " sav-sel" : ""}" data-i="${ri}"><td class="mono">${run.id}</td><td>${LINES[run.line].name}</td><td>${esc(run.trap)}</td>
      <td>${run.fault ? `load ${run.fault.onset}: ${esc(run.fault.what)}` : "no problem"}</td>
      ${scores.map((sc) => { const v = verdict(ri, sc.per[ri]); return `<td><span class="pill ${KP[v.k]}">${v.k === "ok" ? "ok" : v.k}</span> <span class="small">${esc(v.t)}</span></td>`; }).join("")}</tr>`).join("");
    document.querySelectorAll(".sav-row").forEach((tr) => (tr.onclick = () => { sel = +tr.getAttribute("data-i"); const f = RUNS[sel].fault; cur = f ? DATA[sel].findIndex((x) => x.load === f.onset) : 20; render(); }));
    renderRun();
  }
  function renderRun() {
    const own = tab === "Paste my own" ? custom || {} : null, rows = DATA[sel];
    $("sav-sig").innerHTML = Object.entries(SERIES).map(([k, v]) => `<button class="${k === sig ? "on" : ""}" data-s="${k}">${esc(v.label.replace(/ \(.*\)/, ""))}</button>`).join("");
    $("sav-sig").querySelectorAll("button").forEach((b) => (b.onclick = () => { sig = b.getAttribute("data-s"); renderRun(); }));
    $("sav-title").innerHTML = `<b class="mono">${RUNS[sel].id}</b> · ${esc(LINES[RUNS[sel].line].long)} · ${esc(RUNS[sel].trap)}`;
    $("sav-cur").max = rows.length - 1; $("sav-cur").value = cur;
    $("sav-chart").innerHTML = chart(sel, sig, cur, own);
    $("sav-load").innerHTML = inspector(sel, cur);
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("sav-tabs")) return;
    custom = byRunOf("Monitor v2");
    $("sav-ta").value = "{\n" + Object.entries(custom).map(([k, v]) => ` "${k}": ${JSON.stringify(v.map((e) => [e.row, e.sig]))}`).join(",\n") + "\n}";
    $("sav-check").textContent = `Hand marks agree with the generator's noise-free check on ${MARK_AGREE} of ${RUNS.length} runs.`;
    $("sav-cur").oninput = () => { cur = +$("sav-cur").value; renderRun(); };
    $("sav-go").onclick = () => {
      try {
        const o = JSON.parse($("sav-ta").value);
        if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("bad");
        custom = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (Array.isArray(v) ? v : []).map((e) => ({ row: String(e[0]), sig: String(e[1]) }))]));
        $("sav-msg").textContent = ""; render();
      } catch (e) { $("sav-msg").innerHTML = '<span class="pill bad">Not valid JSON of the form {"R02": [["L22", "chem"]], "R01": []}</span>'; }
    };
    render();
  });
})();
