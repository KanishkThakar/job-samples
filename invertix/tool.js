/* Asset incident test set (demo). Three days of synthetic 5-minute telemetry from a small solar site (eight
   inverters, one irradiance sensor, two loggers) with six planted faults: an inverter trip, a tripped DC breaker,
   a stuck irradiance sensor, a logger data gap, an open string and an export curtailment. Two rule-based agent
   releases diagnose the same telemetry; a checker matches their alerts to the planted incidents and reports wrong
   causes, missed alerts, false alerts and crews sent to the wrong place. Site, ratings and faults are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const SPD = 288, DAYS = 3, N = SPD * DAYS, CAP = 250; // 5-minute steps; kW AC per inverter
  const INV = Array.from({ length: 8 }, (_, i) => `INV-0${i + 1}`);
  const LOGGER = (inv) => (INV.indexOf(inv) < 4 ? "LOGGER-A" : "LOGGER-B");
  const T = (s) => { const m = /^D(\d)\s+(\d{1,2}):(\d{2})$/.exec(String(s).trim()); return m ? (m[1] - 1) * SPD + (m[2] * 60 + +m[3]) / 5 : NaN; };
  const fmt = (i) => `D${Math.floor(i / SPD) + 1} ${String(Math.floor(((i % SPD) * 5) / 60)).padStart(2, "0")}:${String(((i % SPD) * 5) % 60).padStart(2, "0")}`;
  const STEP = {
    inverter_trip: ["Remote reset; send a crew to the inverter if it trips again", true],
    dc_breaker_trip: ["Send a crew to the combiner box feeding the inverter", true],
    string_fault: ["Send a crew for an IV-curve test on the inverter's strings", true],
    stuck_sensor: ["Switch to the backup irradiance reference; book a recalibration", false],
    data_gap: ["Check the logger and its comms link; do not dispatch", false],
    curtailment: ["No action; the export limit was active", false],
  };
  // ---- planted incidents (the gold answers) ----
  const INC = [
    { id: "I1", cause: "inverter_trip", assets: ["INV-03"], from: T("D1 11:10"), to: T("D1 13:40"), what: "INV-03 trips on a grid fault; DC voltage stays up" },
    { id: "I2", cause: "dc_breaker_trip", assets: ["INV-06", "CB-06"], from: T("D2 09:30"), to: T("D2 15:00"), what: "The breaker in combiner box CB-06 trips; INV-06 sees no DC input" },
    { id: "I3", cause: "stuck_sensor", assets: ["IRR-1", ...INV], from: T("D2 12:00"), to: T("D3 07:00"), what: "The irradiance sensor freezes at its noon reading until a reboot next morning" },
    { id: "I4", cause: "data_gap", assets: ["LOGGER-A", ...INV.slice(0, 4)], from: T("D3 10:00"), to: T("D3 11:30"), what: "LOGGER-A drops offline; no rows for INV-01 to INV-04" },
    { id: "I5", cause: "string_fault", assets: ["INV-08"], from: 0, to: N, what: "One of eight strings on INV-08 is open for the whole period" },
    { id: "I6", cause: "curtailment", assets: ["SITE", ...INV], from: T("D3 13:00"), to: T("D3 14:30"), what: "The grid operator caps export at 60% of rating" },
  ];
  const inc = (id) => INC.find((x) => x.id === id);
  const within = (id, i) => i >= inc(id).from && i < inc(id).to;

  // ---- telemetry ----
  function build() {
    const r = rng(5150), irrTrue = [], irr = [], rows = {}, exp = {};
    let cloud = 1;
    for (let i = 0; i < N; i++) {
      const h = ((i % SPD) * 5) / 60, day = Math.floor(i / SPD);
      if (day === 1) cloud = Math.min(1, Math.max(0.45, cloud + 0.08 * gauss(r) + 0.04 * (0.8 - cloud))); else cloud = 1;
      const g = h > 6 && h < 18 ? 950 * Math.sin((Math.PI * (h - 6)) / 12) * cloud : 0;
      irrTrue.push(g); irr.push(within("I3", i) ? null : +(g * (1 + 0.01 * gauss(r))).toFixed(1));
    }
    const stuckAt = irr[inc("I3").from - 1]; for (let i = inc("I3").from; i < inc("I3").to; i++) irr[i] = stuckAt;
    INV.forEach((v, k) => {
      const eff = 0.94 + 0.03 * r(); rows[v] = []; exp[v] = [];
      for (let i = 0; i < N; i++) {
        const e = Math.min(CAP, (CAP * eff * irrTrue[i]) / 1000); exp[v].push(e);
        let p = e > 0 ? e * (1 + 0.01 * gauss(r)) : 0, vdc = irrTrue[i] > 20 ? 620 + 0.35 * irrTrue[i] + 5 * gauss(r) : 0, st = irrTrue[i] > 20 ? "OK" : "SLEEP";
        if (v === "INV-03" && within("I1", i)) { p = 0; st = "TRIP"; }
        if (v === "INV-06" && within("I2", i)) { p = 0; vdc = 0; st = "NO_DC"; }
        if (v === "INV-08") p *= 0.88;
        if (within("I6", i) && p > 0.6 * CAP) { p = 0.6 * CAP; st = "CURTAIL"; }
        rows[v].push(within("I4", i) && k < 4 ? null : { p: +p.toFixed(1), vdc: +vdc.toFixed(0), st });
      }
    });
    return { irr, irrTrue, rows, exp };
  }
  // Energy not produced during an incident: expected minus actual, over its assets and window (MWh).
  function lostMWh(D, x) {
    if (x.cause === "data_gap") return null;
    let s = 0; for (const v of x.assets.filter((a) => INV.includes(a))) for (let i = x.from; i < x.to; i++) { const row = D.rows[v][i]; if (row) s += Math.max(0, D.exp[v][i] - row.p) / 12; }
    return x.cause === "stuck_sensor" ? 0 : s / 1000;
  }

  // ---- agent releases: rules over the telemetry, as an agent would see it ----
  function episodes(flags, minLen, gap) {
    const out = []; let s = -1, last = -1;
    for (let i = 0; i <= flags.length; i++) {
      if (i < flags.length && flags[i]) { if (s < 0) s = i; last = i; }
      else if (s >= 0 && i - last > gap) { if (last - s + 1 >= minLen) out.push([s, last + 1]); s = -1; }
    }
    return out;
  }
  function agent(D, v) {
    const alerts = [], push = (asset, cause, [a, b]) => alerts.push({ asset, start: fmt(a), end: fmt(b), cause, step: STEP[cause][0] });
    const light = (i) => D.irr[i] > 150;
    // v2 only: stuck sensor, logger gaps and curtailment are recognised first and mask the inverter checks
    const stuck = Array(N).fill(false), gapL = { "LOGGER-A": Array(N).fill(false), "LOGGER-B": Array(N).fill(false) }, curt = Array(N).fill(false);
    if (v === 2) {
      let run = 0; for (let i = 1; i < N; i++) { run = D.irr[i] > 50 && D.irr[i] === D.irr[i - 1] ? run + 1 : 0; if (run >= 6) for (let j = i - run; j <= i; j++) stuck[j] = true; }
      for (let i = 0; i < N; i++) if (stuck[i - 1] && D.irr[i] === D.irr[i - 1]) stuck[i] = true;
      episodes(stuck, 6, 0).forEach((w) => push("IRR-1", "stuck_sensor", w));
      for (const L of Object.keys(gapL)) { const mine = INV.filter((x) => LOGGER(x) === L); for (let i = 0; i < N; i++) gapL[L][i] = mine.every((x) => !D.rows[x][i]); episodes(gapL[L], 2, 0).forEach((w) => push(L, "data_gap", w)); }
      for (let i = 0; i < N; i++) curt[i] = INV.filter((x) => D.rows[x][i] && D.rows[x][i].st === "CURTAIL").length >= 4;
      episodes(curt, 2, 0).forEach((w) => push("SITE", "curtailment", w));
    }
    const thr = v === 1 ? 0.9 : 0.85;
    for (const x of INV) {
      const R = D.rows[x], zeroInv = [], zeroDC = [], low = [];
      for (let i = 0; i < N; i++) {
        const row = R[i], masked = v === 2 && (stuck[i] || curt[i] || gapL[LOGGER(x)][i]);
        const dead = light(i) && (!row || row.p < 1);
        if (v === 1) { zeroInv.push(dead); zeroDC.push(false); }
        else { zeroInv.push(dead && !masked && !!row && row.vdc >= 50); zeroDC.push(dead && !masked && !!row && row.vdc < 50); }
        low.push(light(i) && !dead && !masked && row.p / ((CAP * 0.955 * D.irr[i]) / 1000) < thr);
      }
      episodes(zeroInv, 2, 1).forEach((w) => push(x, "inverter_trip", w));
      episodes(zeroDC, 2, 1).forEach((w) => push(x, "dc_breaker_trip", w));
      episodes(low, 12, 3).forEach((w) => push(x, "string_fault", w));
    }
    return alerts;
  }

  // ---- checker for any list of alerts ----
  function check(D, alerts) {
    const res = INC.map((x) => ({ x, right: 0, wrong: [] })), extra = [];
    const rowsA = alerts.map((a) => {
      const s = T(a.start), e = T(a.end), cause = String(a.cause || "").toLowerCase();
      const hits = res.filter((r) => r.x.assets.includes(a.asset) && s < r.x.to && e > r.x.from);
      const good = hits.find((r) => r.x.cause === cause);
      let verdict;
      if (good) { good.right++; verdict = "right"; }
      else if (hits.length) { hits.sort((p, q) => p.x.to - p.x.from - (q.x.to - q.x.from) || p.x.assets.length - q.x.assets.length)[0].wrong.push(cause); verdict = "wrong cause"; }
      else { extra.push(a); verdict = "false alert"; }
      return { a, verdict, dispatch: !!(STEP[cause] && STEP[cause][1]), inc: (good || hits[0] || {}).x };
    });
    res.forEach((r) => { r.status = r.right ? "caught" : r.wrong.length ? "wrong cause" : "missed"; r.lost = lostMWh(D, r.x); });
    return { res, rowsA, wrongCrews: rowsA.filter((r) => r.dispatch && r.verdict !== "right").length };
  }

  const COL = { right: "good", "wrong cause": "bad", "false alert": "warn" };
  function chart(D, inv, alerts) {
    const W = 680, H = 210, L = 40, B = 24, Tp = 8, R = 8, x = (i) => L + (i / N) * (W - L - R), y = (p) => Tp + (1 - p / 1000) * (H - Tp - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Telemetry for ${inv}">`;
    INC.filter((k) => k.assets.includes(inv) && k.to - k.from < N).forEach((k) => { s += `<rect x="${x(k.from)}" y="${Tp}" width="${x(k.to) - x(k.from)}" height="${H - Tp - B}" fill="#fbe7e5"/><text x="${x(k.from) + 3}" y="${Tp + 11}" font-size="10" fill="#b3261e">${k.id}</text>`; });
    for (let d = 0; d <= DAYS; d++) s += `<line x1="${x(d * SPD)}" x2="${x(d * SPD)}" y1="${Tp}" y2="${H - B}" stroke="#e3e1da"/>${d < DAYS ? `<text x="${x(d * SPD + SPD / 2)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">Day ${d + 1}</text>` : ""}`;
    const path = (f) => { let d = "", pen = false; for (let i = 0; i < N; i++) { const v = f(i); if (v === null) { pen = false; continue; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; } return d; };
    s += `<path d="${path((i) => D.irr[i])}" fill="none" stroke="#c08a2c" stroke-width="1.2"/>`;
    s += `<path d="${path((i) => (D.rows[inv][i] ? D.rows[inv][i].p * 4 : null))}" fill="none" stroke="#2f5bea" stroke-width="1.4"/>`;
    alerts.filter((a) => a.a.asset === inv).forEach((a) => { const s0 = T(a.a.start), e0 = T(a.a.end); s += `<rect x="${x(s0)}" y="${H - B - 6}" width="${Math.max(2, x(e0) - x(s0))}" height="6" fill="${a.verdict === "right" ? "#1f7a4d" : a.verdict === "wrong cause" ? "#b3261e" : "#8a5a00"}"><title>${esc(a.a.cause)} ${a.a.start} to ${a.a.end}</title></rect>`; });
    s += `<text x="${L - 4}" y="${y(1000) + 8}" font-size="10" text-anchor="end" fill="#5d6170">1000</text><text x="${L - 4}" y="${y(0)}" font-size="10" text-anchor="end" fill="#5d6170">0</text>`;
    return s + `</svg><div class="note">Blue: ${inv} AC power (kW × 4, so 250 kW reaches the top). Amber: irradiance sensor (W/m²). Gaps are missing rows. Red bands: planted incidents on this asset. Bars along the bottom: this release's alerts (green right, red wrong cause, amber false).</div>`;
  }

  let D = null;
  function render() {
    let alerts; const msg = document.getElementById("ix-msg");
    try { alerts = JSON.parse(document.getElementById("ix-ta").value); if (!Array.isArray(alerts)) throw new Error("expected a list of alerts"); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
    const c = check(D, alerts), caught = c.res.filter((r) => r.status === "caught").length, wrong = c.res.filter((r) => r.status === "wrong cause").length, missed = c.res.filter((r) => r.status === "missed").length;
    const falseA = c.rowsA.filter((r) => r.verdict === "false alert").length;
    document.getElementById("ix-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Incidents with the right cause</div><div class="stat">${caught}/${INC.length}</div><div class="note">${wrong} with a wrong cause, ${missed} missed.</div></div>
      <div class="card"><div class="label">Alerts</div><div class="stat">${alerts.length}</div><div class="note">${c.rowsA.filter((r) => r.verdict === "wrong cause").length} name the wrong cause, ${falseA} match no incident.</div></div>
      <div class="card"><div class="label">Crews sent to the wrong place</div><div class="stat" style="color:${c.wrongCrews ? "var(--bad)" : "var(--good)"}">${c.wrongCrews}</div><div class="note">Alerts whose next step is a site visit but whose cause is wrong or not real.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Incident</th><th>When</th><th>Correct cause and next step</th><th>Energy not produced</th><th>This release</th></tr>${c.res.map((r) => `<tr><td><b>${r.x.id}</b> <span class="small">${esc(r.x.what)}</span></td><td class="mono small">${r.x.to - r.x.from >= N ? "all 3 days" : fmt(r.x.from) + " to " + fmt(r.x.to)}</td><td class="small"><span class="mono">${r.x.cause}</span><br>${esc(STEP[r.x.cause][0])}</td><td class="mono">${r.lost === null ? "unknown (not recorded)" : r.lost.toFixed(2) + " MWh"}</td><td><span class="pill ${r.status === "caught" ? "good" : "bad"}">${r.status}</span>${r.wrong.length ? `<div class="small">said: ${[...new Set(r.wrong)].map(esc).join(", ")} (${r.wrong.length} alert${r.wrong.length > 1 ? "s" : ""})</div>` : ""}</td></tr>`).join("")}</table></div>
      <details style="margin-top:12px"><summary>Every alert and how it was judged</summary><div class="tablewrap" style="margin-top:8px;max-height:300px;overflow:auto"><table><tr><th>Asset</th><th>From</th><th>To</th><th>Cause given</th><th>Judged</th></tr>${c.rowsA.map((r) => `<tr><td class="mono">${esc(r.a.asset)}</td><td class="mono">${esc(r.a.start)}</td><td class="mono">${esc(r.a.end)}</td><td class="mono">${esc(r.a.cause)}</td><td><span class="pill ${COL[r.verdict]}">${r.verdict}</span>${r.inc ? ` <span class="note">${r.inc.id}</span>` : ""}</td></tr>`).join("")}</table></div></details>`;
    document.getElementById("ix-chart").innerHTML = chart(D, document.getElementById("ix-inv").value || INV[0], c.rowsA);
  }
  window.addEventListener("DOMContentLoaded", () => {
    D = build();
    const sel = document.getElementById("ix-rel"); sel.innerHTML = '<option value="1">Agent v1 (synthetic)</option><option value="2">Agent v2 (synthetic)</option><option value="own">Paste my own alerts</option>'; sel.value = "2";
    const inv = document.getElementById("ix-inv"); inv.innerHTML = INV.map((x) => `<option value="${x}">${x}</option>`).join(""); inv.value = "INV-06"; inv.onchange = render;
    const load = () => { document.getElementById("ix-ta").value = JSON.stringify(sel.value === "own" ? [{ asset: "INV-03", start: "D1 11:10", end: "D1 13:40", cause: "inverter_trip", step: "" }] : agent(D, +sel.value), null, 1); render(); };
    sel.onchange = load; document.getElementById("ix-go").onclick = render; load();
  });
})();
