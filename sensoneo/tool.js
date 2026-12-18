/* Fill-level forecast backtest (demo). Sixteen weeks of synthetic 4-hourly fill-level readings for twelve containers at
   an invented plant, with sensor faults planted on purpose (stuck values, impossible jumps, pickups logged in the
   driver log with no drop in the curve). A readings check flags them; a closed-loop replay lets each forecast version
   decide pickups day by day from a copy of the data cut at decision time, and counts overflow days and wasted pickups
   against a naive baseline. All data is generated in the browser from fixed seeds. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Time: day 0 is a Monday; six readings a day (00, 04, 08, 12, 16, 20 h). Pickups happen Mon to Sat right after the 04:00 reading.
  const SPD = 6, DAYS = 112, N = DAYS * SPD, DEC = 1;
  const HIST = 28, TEST_END = 84; // weeks 1-4 = history on the fixed route, weeks 5-12 = backtest, weeks 13-16 = fresh weeks
  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const SHARE = [0.03, 0.12, 0.26, 0.25, 0.22, 0.12]; // share of a day's waste per 4-hour slot (two production shifts)
  const service = (d) => d % 7 !== 6;
  const nextService = (d) => (service(d + 1) ? d + 1 : d + 2);

  // Synthetic containers. rate = typical fill added on a production weekday, in % of capacity.
  const CONT = [
    { id: "C01", stream: "Cardboard", vessel: "30 m³ press container", sensor: "radar", rate: 22 },
    { id: "C02", stream: "Plastic film", vessel: "7 m³ skip", sensor: "ultrasonic", rate: 30 },
    { id: "C03", stream: "Metal scrap", vessel: "10 m³ open-top", sensor: "radar", rate: 14 },
    { id: "C04", stream: "Wood pallets", vessel: "20 m³ roll-off", sensor: "radar", rate: 18, surge: true },
    { id: "C05", stream: "Mixed waste, assembly hall", vessel: "1,100 L bin", sensor: "ultrasonic", rate: 36 },
    { id: "C06", stream: "Mixed waste, warehouse", vessel: "1,100 L bin", sensor: "ultrasonic", rate: 26 },
    { id: "C07", stream: "Oily rags", vessel: "240 L bin", sensor: "ultrasonic", rate: 12 },
    { id: "C08", stream: "Used cooking oil, canteen", vessel: "1,000 L IBC", sensor: "ultrasonic", rate: 9, canteen: true },
    { id: "C09", stream: "Office paper", vessel: "660 L bin", sensor: "ultrasonic", rate: 16 },
    { id: "C10", stream: "Aluminium chips", vessel: "5 m³ skip", sensor: "radar", rate: 27 },
    { id: "C11", stream: "Glass, canteen", vessel: "240 L bin", sensor: "ultrasonic", rate: 11, canteen: true },
    { id: "C12", stream: "PET regrind", vessel: "1,100 L bin", sensor: "ultrasonic", rate: 20, surge: true },
  ];
  // Planted faults (ground truth for the readings check).
  const STUCK = [{ c: "C02", from: 33 * SPD + 2, len: 9 * SPD }, { c: "C08", from: 60 * SPD + 3, len: 7 * SPD }, { c: "C05", from: 90 * SPD + 2, len: 5 * SPD }, { c: "C10", from: 12 * SPD + 4, len: 4 * SPD }];
  const SPIKES = [["C01", 40 * SPD + 1], ["C06", 31 * SPD + 1], ["C06", 71 * SPD + 3], ["C09", 52 * SPD + 1], ["C12", 45 * SPD + 1], ["C12", 79 * SPD + 2], ["C03", 66 * SPD + 1], ["C07", 9 * SPD + 2], ["C11", 100 * SPD + 1], ["C04", 37 * SPD + 1]];
  const MISSED = { C01: [47], C05: [54, 99], C09: [75], C03: [36], C06: [19] }; // the first pickup on or after this day is logged but not done

  // Waste arrivals per slot, fixed per container so every policy faces the same waste.
  const site = rng(4242); const WEEK = Array.from({ length: 16 }, () => 0.8 + 0.45 * site());
  const DEP = CONT.map((c, i) => {
    const r = rng(100 + i); const surge = new Set(); if (c.surge) while (surge.size < 7) surge.add(Math.floor(r() * DAYS));
    const out = new Float64Array(N);
    for (let d = 0; d < DAYS; d++) {
      const dw = d % 7; const dayF = dw < 5 ? 1 : dw === 5 ? (c.canteen ? 0.1 : 0.25) : 0.05;
      const f = c.rate * dayF * WEEK[Math.floor(d / 7)] * (0.85 + 0.3 * r()) * (surge.has(d) ? 2.2 : 1);
      for (let k = 0; k < SPD; k++) out[d * SPD + k] = Math.max(0, f * SHARE[k] * (1 + 0.25 * gauss(r)));
    }
    return out;
  });

  function fixedRoute(c, d) {
    const dw = d % 7, r = c.rate;
    if (r >= 30) return dw < 6; if (r >= 20) return dw === 0 || dw === 2 || dw === 4; if (r >= 12) return dw === 0 || dw === 3; return dw === 0;
  }

  // Closed-loop replay for one container. Days before policyFrom follow the fixed route; after that the policy decides.
  // The policy only ever sees a copy of the readings and the pickup log up to the decision time.
  function simulate(ci, policy, policyFrom) {
    const c = CONT[ci], noise = rng(900 + ci), sd = c.sensor === "radar" ? 1.2 : 2.5;
    const F = new Float64Array(N), R = new Int16Array(N), log = [], over = new Uint8Array(DAYS);
    const stuck = STUCK.filter((s) => s.c === c.id), spikes = new Set(SPIKES.filter((s) => s[0] === c.id).map((s) => s[1]));
    const missed = (MISSED[c.id] || []).slice(); let f = 15 + 30 * rng(50 + ci)();
    for (let s = 0; s < N; s++) {
      const d = Math.floor(s / SPD); F[s] = f;
      let v = Math.round(Math.min(100, Math.max(0, f + sd * gauss(noise))));
      const st = stuck.find((w) => s > w.from && s < w.from + w.len); if (st) v = R[st.from];
      if (spikes.has(s)) v = f < 50 ? 96 + (s % 5) : s % 4;
      R[s] = v;
      if (s % SPD === DEC && service(d)) {
        const go = d < policyFrom ? fixedRoute(c, d) : policy({ R: Array.from(R.subarray(0, s + 1)), log: log.map((e) => ({ ...e })), now: s, h: (nextService(d) - d) * SPD, ci });
        if (go) { const miss = missed.length && d >= missed[0]; if (miss) missed.shift(); log.push({ s, day: d, missed: !!miss, fill: f }); if (!miss) f = 1 + 2 * noise(); }
      }
      f += DEP[ci][s]; if (f > 100) { over[d] = 1; f = 100; }
    }
    return { F, R, log, over };
  }

  // Readings check: flags stuck runs, impossible jumps, and logged pickups with no drop in the curve.
  const JUMP = 35, RUN = 8;
  function check(R, log) {
    const flags = [], pick = new Set(log.map((e) => e.s)), bad = new Uint8Array(R.length);
    let i = 1;
    while (i < R.length) {
      let j = i; while (j + 1 < R.length && R[j + 1] === R[i]) j++;
      if (j - i + 1 >= RUN && R[i] > 2 && R[i] < 98) { flags.push({ type: "stuck", from: i, to: j }); for (let k = i; k <= j; k++) bad[k] = 1; }
      i = j + 1;
    }
    // A rise of more than 35 points in 4 h cannot happen here, and a drop that big needs a logged pickup. Skip the reading where a stuck run ends.
    for (let s = 1; s < R.length; s++) {
      if (bad[s - 1] || bad[s]) continue; const d = R[s] - R[s - 1];
      if (d > JUMP || (-d > JUMP && !pick.has(s - 1))) { flags.push({ type: "jump", from: s, to: s }); bad[s] = 2; s++; }
    }
    // A logged pickup should show a drop; compare the readings either side, stepping over a flagged jump, and skip it if the sensor is stuck.
    for (const e of log) {
      let a = e.s, b = e.s + 1; if (bad[a] === 2) a--; if (bad[b] === 2) b++;
      if (a < 0 || b >= R.length || bad[a] || bad[b]) continue;
      if (R[a] >= 25 && R[b] >= R[a] - 15) flags.push({ type: "nodrop", from: e.s, to: e.s + 1 });
    }
    return flags;
  }
  function checkScore(sims) {
    const T = { stuck: [0, 0, 0], jump: [0, 0, 0], nodrop: [0, 0, 0] }; // planted, flagged, flagged and matching a planted fault
    sims.forEach((sim, ci) => {
      const id = CONT[ci].id; const fl = check(sim.R, sim.log);
      const planted = [
        ...STUCK.filter((w) => w.c === id).map((w) => ({ type: "stuck", from: w.from, to: w.from + w.len - 1 })),
        ...SPIKES.filter((p) => p[0] === id).map((p) => ({ type: "jump", from: p[1], to: p[1] })),
        ...sim.log.filter((e) => e.missed).map((e) => ({ type: "nodrop", from: e.s, to: e.s + 1 })),
      ];
      planted.forEach((p) => T[p.type][0]++);
      fl.forEach((f) => { T[f.type][1]++; if (planted.some((p) => p.type === f.type && f.from <= p.to && f.to >= p.from)) T[f.type][2]++; });
      planted.forEach((p) => { p.found = fl.some((f) => f.type === p.type && f.from <= p.to && f.to >= p.from); });
      T.found = (T.found || 0) + planted.filter((p) => p.found).length;
    });
    return T;
  }

  // Forecast versions. Each returns the expected fill (%) h slots ahead; the policy collects if that reaches the threshold.
  function rateV1(v) { // v1: straight-line fill rate over the last 24 h of raw readings
    const { R, log, now, h } = v; const lp = log.length ? log[log.length - 1].s : -99;
    let rate;
    if (now - lp >= SPD) rate = (R[now] - R[now - SPD]) / SPD;
    else if (now - lp >= 3) rate = (R[now] - R[lp + 1]) / (now - lp - 1);
    else rate = lp - SPD >= 0 ? (R[lp] - R[lp - SPD]) / SPD : 0;
    return R[now] + Math.max(0, rate) * h;
  }
  const cls = (s) => { const dw = Math.floor(s / SPD) % 7; return (dw < 5 ? 0 : dw === 5 ? 1 : 2) * SPD + (s % SPD); };
  function trustV2(R, log, now) { // which readings v2 believes
    const ok = new Uint8Array(now + 1).fill(1), from = Math.max(1, now - HIST * SPD), pick = new Set(log.map((e) => e.s));
    let i = from;
    while (i <= now) { let j = i; while (j + 1 <= now && R[j + 1] === R[i]) j++; if (j - i + 1 >= RUN && R[i] > 2 && R[i] < 98) for (let k = i + 1; k <= j; k++) ok[k] = 0; i = j + 1; }
    let last = from - 1;
    for (let s = from; s <= now; s++) {
      if (!ok[s]) continue;
      const jump = Math.abs(R[s] - R[last]) > JUMP && !log.some((e) => e.s >= last && e.s < s);
      if (jump && (s === now || Math.abs(R[s + 1] - R[last]) < 20)) ok[s] = 0; else last = s;
    }
    // v2 trusts the driver log over the sensor: if the curve does not drop after a logged pickup, it treats the next 24 h of readings as sensor lag.
    for (const e of log) if (e.s + 1 <= now && R[e.s + 1] >= R[e.s] - 15) for (let s = e.s + 1; s <= Math.min(now, e.s + SPD); s++) ok[s] = 0;
    return { ok, pick, from };
  }
  function profileV2(R, ok, pick, from, now) {
    const cells = Array.from({ length: 3 * SPD }, () => []);
    for (let s = from; s < now; s++) if (ok[s] && ok[s + 1] && !pick.has(s) && R[s + 1] < 98) cells[cls(s)].push(R[s + 1] - R[s]);
    return cells.map((a) => { if (a.length < 3) return 0; const b = a.slice().sort((x, y) => x - y); return Math.max(0, b[Math.floor(b.length / 2)]); });
  }
  function fcV2(v) { // v2: weekday-and-hour fill profile from the last 4 weeks of trusted readings, plus a level that skips untrusted readings
    const { R, log, now, h } = v; const { ok, pick, from } = trustV2(R, log, now); const prof = profileV2(R, ok, pick, from, now);
    let k = now; while (k > 0 && !ok[k]) k--;
    const lp = log.length ? log[log.length - 1].s : -1;
    let level, t0; if (lp >= k) { level = 0; t0 = lp; } else { level = R[k]; t0 = k; }
    for (let s = t0; s < now; s++) level += prof[cls(s)];
    let out = level; for (let s = now; s < now + h; s++) out += prof[cls(s)];
    return out;
  }
  const VERSIONS = {
    "Fixed route": null,
    "Last reading (naive)": (T) => (v) => v.R[v.now] >= T,
    "Fill-rate v1": (T) => (v) => rateV1(v) >= T,
    "Weekday profile v2": (T) => (v) => fcV2(v) >= T,
  };
  const NAIVE = "Last reading (naive)";

  function score(sim, d0, d1, W) {
    const p = sim.log.filter((e) => e.day >= d0 && e.day < d1);
    let over = 0; for (let d = d0; d < d1; d++) over += sim.over[d];
    const done = p.filter((e) => !e.missed);
    return { pickups: p.length, over, wasted: done.filter((e) => e.fill < W).length, meanFill: done.length ? done.reduce((a, e) => a + e.fill, 0) / done.length : 0 };
  }
  function runVersion(name, T) {
    const pol = VERSIONS[name]; return CONT.map((c, ci) => simulate(ci, pol ? pol(T) : (v) => fixedRoute(c, Math.floor(v.now / SPD)), pol ? HIST : DAYS));
  }
  function total(sims, d0, d1, W) {
    let t = { pickups: 0, over: 0, wasted: 0 }; let fs = 0, n = 0;
    sims.forEach((sim) => { const s = score(sim, d0, d1, W); t = { pickups: t.pickups + s.pickups, over: t.over + s.over, wasted: t.wasted + s.wasted }; const done = sim.log.filter((e) => e.day >= d0 && e.day < d1 && !e.missed); fs += done.reduce((a, e) => a + e.fill, 0); n += done.length; });
    t.meanFill = n ? fs / n : 0; return t;
  }
  function cause(sims, ci, d) { // why did this container overflow on this day?
    const id = CONT[ci].id, sim = sims[ci];
    if (STUCK.some((w) => w.c === id && d * SPD + SPD > w.from && d * SPD <= w.from + w.len + SPD)) return "stuck sensor";
    if (sim.log.some((e) => e.missed && d - e.day >= 0 && d - e.day <= 2)) return "pickup logged, not done";
    if (SPIKES.some((p) => p[0] === id && d - Math.floor(p[1] / SPD) >= 0 && d - Math.floor(p[1] / SPD) <= 1)) return "jump in readings";
    return "forecast or rule";
  }

  // Tuning leak check for v2: one site-wide threshold picked on weeks 3-4 (data that existed before the backtest), against a
  // threshold per container picked on weeks 5-12 (the weeks it is then scored on). Both are then replayed on fresh weeks 13-16.
  const GRID = [60, 65, 70, 75, 80, 85, 90, 95];
  const cost = (s) => 4 * s.over + s.wasted;
  function leakCheck(W) {
    const v2 = VERSIONS["Weekday profile v2"];
    const tune = GRID.map((T) => CONT.reduce((a, c, ci) => a + cost(score(simulate(ci, v2(T), 14), 14, HIST, W)), 0));
    const g = tune.indexOf(Math.min(...tune));
    const res = { siteT: GRID[g], honest: { in: 0, out: 0 }, leaky: { in: 0, out: 0 }, per: [] };
    CONT.forEach((c, ci) => {
      const full = GRID.map((T) => simulate(ci, v2(T), HIST)), inS = full.map((s) => cost(score(s, HIST, TEST_END, W)));
      const l = inS.indexOf(Math.min(...inS));
      res.honest.in += inS[g]; res.leaky.in += inS[l];
      res.honest.out += cost(score(full[g], TEST_END, DAYS, W)); res.leaky.out += cost(score(full[l], TEST_END, DAYS, W)); res.per.push(GRID[l]);
    });
    return res;
  }

  function chart(sim, ci, d0, d1) {
    const W = 900, H = 230, L = 34, Rm = 8, T = 10, B = 26, s0 = d0 * SPD, s1 = d1 * SPD;
    const x = (s) => L + ((s - s0) / (s1 - s0)) * (W - L - Rm), y = (v) => T + (1 - v / 100) * (H - T - B);
    const flags = check(sim.R, sim.log); let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Fill level and sensor readings">`;
    for (let d = d0; d <= d1; d += 7) g += `<line x1="${x(d * SPD)}" x2="${x(d * SPD)}" y1="${T}" y2="${H - B}" stroke="#ecebe5"/><text x="${x(d * SPD) + 3}" y="${H - 8}" font-size="11" fill="#5d6170">wk ${d / 7 + 1}</text>`;
    [0, 50, 100].forEach((v) => (g += `<text x="${L - 5}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}%</text><line x1="${L}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}" stroke="#f0efe9"/>`));
    for (let d = d0; d < d1; d++) if (sim.over[d]) g += `<rect x="${x(d * SPD)}" y="${T}" width="${x(SPD) - x(0)}" height="6" fill="#b3261e"/>`;
    flags.forEach((f) => { if (f.to < s0 || f.from > s1) return; g += `<rect x="${x(Math.max(s0, f.from)) - 2}" y="${T}" width="${Math.max(4, x(Math.min(s1, f.to + 1)) - x(Math.max(s0, f.from)))}" height="${H - T - B}" fill="#fdf1d8" opacity="0.85"/>`; });
    const line = (arr, col, wd) => `<path d="${Array.from({ length: s1 - s0 }, (_, i) => `${i ? "L" : "M"}${x(s0 + i).toFixed(1)},${y(arr[s0 + i]).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="${wd}"/>`;
    g += line(sim.F, "#b9bcc6", 3) + line(sim.R, "#2f5bea", 1.3);
    sim.log.forEach((e) => { if (e.s < s0 || e.s >= s1) return; g += e.missed ? `<text x="${x(e.s)}" y="${H - B + 2}" font-size="13" text-anchor="middle" fill="#b3261e">×</text>` : `<line x1="${x(e.s)}" x2="${x(e.s)}" y1="${H - B - 8}" y2="${H - B}" stroke="#1f7a4d" stroke-width="2"/>`; });
    return g + `</svg><div class="row small note" style="gap:14px"><span><span style="display:inline-block;width:14px;height:3px;background:#b9bcc6;vertical-align:middle"></span> true fill (hidden from forecasts)</span><span><span style="display:inline-block;width:14px;height:2px;background:#2f5bea;vertical-align:middle"></span> sensor reading</span><span style="color:#1f7a4d">| pickup</span><span style="color:#b3261e">× pickup logged, not done</span><span><span style="display:inline-block;width:12px;height:6px;background:#b3261e;vertical-align:middle"></span> overflow day</span><span><span style="display:inline-block;width:12px;height:10px;background:#fdf1d8;vertical-align:middle"></span> flagged by the readings check</span></div>`;
  }

  let cache = {};
  function render() {
    const T = +document.getElementById("sn-t").value, W = +document.getElementById("sn-w").value, ci = +document.getElementById("sn-c").value, vName = document.getElementById("sn-v").value;
    document.getElementById("sn-tv").textContent = T; document.getElementById("sn-wv").textContent = W;
    const key = T; if (cache.key !== key) cache = { key, runs: Object.fromEntries(Object.keys(VERSIONS).map((n) => [n, runVersion(n, T)])) };
    const runs = cache.runs, tot = Object.fromEntries(Object.keys(runs).map((n) => [n, total(runs[n], HIST, TEST_END, W)])), nv = tot[NAIVE];
    const delta = (a, b) => (a === b ? '<span class="pill info">same</span>' : `<span class="pill ${a < b ? "good" : "bad"}">${a < b ? "" : "+"}${a - b}</span>`);
    document.getElementById("sn-table").innerHTML = `<table><tr><th>Version</th><th>Pickups</th><th>Overflow days</th><th>Wasted pickups (&lt; ${W}%)</th><th>Mean fill at pickup</th><th>Overflow vs naive</th><th>Wasted vs naive</th></tr>${Object.keys(tot).map((n) => `<tr${n === vName ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(n)}</td><td class="mono">${tot[n].pickups}</td><td class="mono">${tot[n].over}</td><td class="mono">${tot[n].wasted}</td><td class="mono">${tot[n].meanFill.toFixed(0)}%</td><td>${n === NAIVE ? "baseline" : delta(tot[n].over, nv.over)}</td><td>${n === NAIVE ? "baseline" : delta(tot[n].wasted, nv.wasted)}</td></tr>`).join("")}</table>`;
    // week by week for the chosen version vs the naive baseline
    const wk = (n) => Array.from({ length: 8 }, (_, w) => total(runs[n], HIST + 7 * w, HIST + 7 * w + 7, W));
    const a = wk(vName), b = wk(NAIVE);
    document.getElementById("sn-weeks").innerHTML = `<table><tr><th>Week</th>${a.map((_, w) => `<th>${w + 5}</th>`).join("")}</tr><tr><td>${esc(vName)}: overflow / wasted</td>${a.map((s) => `<td class="mono">${s.over} / ${s.wasted}</td>`).join("")}</tr><tr><td>${NAIVE}: overflow / wasted</td>${b.map((s) => `<td class="mono">${s.over} / ${s.wasted}</td>`).join("")}</tr></table>`;
    const causes = {}; runs[vName].forEach((sim, i) => { for (let d = HIST; d < TEST_END; d++) if (sim.over[d]) { const k = cause(runs[vName], i, d); causes[k] = (causes[k] || 0) + 1; } });
    document.getElementById("sn-cause").innerHTML = `<div class="label">Where ${esc(vName)}'s overflow days came from (weeks 5-12)</div>` + (Object.keys(causes).length ? Object.entries(causes).sort((p, q) => q[1] - p[1]).map(([k, n]) => `<div class="row small" style="margin:4px 0"><span class="pill ${k === "forecast or rule" ? "info" : "warn"}">${n}</span> ${esc(k)}</div>`).join("") : '<div class="small"><span class="pill good">none</span></div>') + `<div class="note" style="margin-top:6px">A day counts as a fault day if it falls in a planted stuck window, within 2 days after a pickup that was logged but not done, or within a day of a planted jump.</div>`;
    const c = CONT[ci]; const sim = runs[vName][ci];
    document.getElementById("sn-chart").innerHTML = `<div class="label">${esc(c.id)} · ${esc(c.stream)} · ${esc(c.vessel)} · ${c.sensor} sensor · ${esc(vName)}, weeks 4-12</div>` + chart(sim, ci, 21, TEST_END);
  }
  function renderStatic() {
    const W = +document.getElementById("sn-w").value;
    const T = checkScore(runVersion("Fixed route", 90));
    const row = (k, label) => `<tr><td>${label}</td><td class="mono">${T[k][0]}</td><td class="mono">${T[k][1]}</td><td class="mono">${T[k][2]}</td><td class="mono">${T[k][1] - T[k][2]}</td></tr>`;
    document.getElementById("sn-check").innerHTML = `<table><tr><th>Fault</th><th>Planted</th><th>Flagged</th><th>Flags on a planted fault</th><th>False flags</th></tr>${row("stuck", "Stuck value (8+ identical readings)")}${row("jump", "Impossible jump (over 35 points in 4 h, no pickup)")}${row("nodrop", "Pickup logged, no drop in the curve")}</table><div class="note" style="margin:6px 10px">The fixed-route record, all 16 weeks, 12 containers, ${N * CONT.length} readings. ${T.found} of ${T.stuck[0] + T.jump[0] + T.nodrop[0]} planted faults found.</div>`;
    const L = leakCheck(W), wk = (v, n) => (v / n).toFixed(2);
    document.getElementById("sn-leak").innerHTML = `<div class="label">Tuning leak check · Weekday profile v2</div><div class="tablewrap"><table><tr><th>Collect threshold</th><th>Cost per week, weeks 5-12 (backtest)</th><th>Cost per week, fresh weeks 13-16</th></tr><tr><td>One site-wide threshold (${L.siteT}%), picked on weeks 3-4</td><td class="mono">${wk(L.honest.in, 8)}</td><td class="mono">${wk(L.honest.out, 4)}</td></tr><tr><td>One threshold per container, picked on weeks 5-12</td><td class="mono">${wk(L.leaky.in, 8)}</td><td class="mono">${wk(L.leaky.out, 4)}</td></tr></table></div><div class="note" style="margin-top:6px">Cost = 4 × overflow days + wasted pickups, summed over the 12 containers. Thresholds tried: ${GRID.join(", ")}%. The per-container thresholds (${L.per.join(", ")}%) were chosen by looking at the weeks they are scored on, so their backtest number says little about the weeks after.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("sn-c").innerHTML = CONT.map((c, i) => `<option value="${i}">${esc(c.id)} · ${esc(c.stream)} (${c.sensor})</option>`).join("");
    document.getElementById("sn-v").innerHTML = Object.keys(VERSIONS).map((n) => `<option${n === "Weekday profile v2" ? " selected" : ""}>${esc(n)}</option>`).join("");
    ["sn-c", "sn-v", "sn-t"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("sn-w").oninput = () => { render(); renderStatic(); };
    render(); renderStatic();
  });
})();
