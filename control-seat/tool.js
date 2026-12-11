/* Plant sensor fault benchmark (demo). A synthetic week of two production lines (12 sensors, one reading every
   5 minutes) with labelled sensor faults (drift, stuck, spikes) and normal events that should not alarm (a setpoint
   change, a planned shutdown). The true process value is kept, so the moment each fault starts to mislead is
   computed, not guessed. Detector releases are scored on precision, recall and lead time. All data is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const PER_H = 12, N = 7 * 24 * PER_H; // 5-minute samples, one week
  const at = (day, hour) => (day - 1) * 24 * PER_H + hour * PER_H; // day 1..7
  const hhmm = (t) => `day ${Math.floor(t / (24 * PER_H)) + 1} ${String(Math.floor((t % (24 * PER_H)) / PER_H)).padStart(2, "0")}:${String((t % PER_H) * 5).padStart(2, "0")}`;

  const SHUT = { line: 1, from: at(5, 20), to: at(6, 8) }; // planned shutdown of line 1
  const SETPT = { line: 2, at: at(3, 10), step: 15 };       // planned setpoint change on line 2
  // Faults. tol = how far the reading may stray from the true value before it misleads an operator.
  const FAULTS = [
    { id: "F1", sensor: "T1b", kind: "drift", from: at(2, 8), to: N, rate: 0.6, tol: 2, note: "Probe drifts up 0.6 °C per hour" },
    { id: "F2", sensor: "P1", kind: "stuck", from: at(3, 14), to: at(4, 0), tol: 0.15, note: "Transmitter freezes while a real pressure rise happens" },
    { id: "F3", sensor: "F1", kind: "spikes", from: at(4, 9), to: at(4, 11), tol: 10, note: "Six one-sample spikes of +40 m³/h" },
    { id: "F4", sensor: "T2c", kind: "drift", from: at(5, 6), to: N, rate: 0.25, tol: 2, note: "Slow drift, 0.25 °C per hour" },
    { id: "F5", sensor: "V2", kind: "stuck", from: at(6, 2), to: at(6, 10), tol: 0.3, note: "Vibration reading freezes while the bearing wears" },
    { id: "F6", sensor: "P2", kind: "spikes", from: at(2, 15), to: at(2, 16), tol: 0.5, note: "Four dropouts of -1.5 bar" },
  ];
  const BENIGN = [
    { id: "N1", sensors: ["T2a", "T2b", "T2c"], from: SETPT.at, to: SETPT.at + 4 * PER_H, note: "Planned setpoint change, +15 °C on line 2" },
    { id: "N2", sensors: ["T1a", "T1b", "T1c", "P1", "F1", "V1"], from: SHUT.from, to: SHUT.to + 3 * PER_H, note: "Planned shutdown of line 1, 20:00 to 08:00" },
  ];

  // What the plant's own work calendar says: the detector may read this, the scorer's labels are separate.
  const PLANNED = [{ line: SHUT.line, from: SHUT.from, to: SHUT.to + 2 * PER_H }, { line: SETPT.line, from: SETPT.at, to: SETPT.at + PER_H }];
  function makePlant(seed) {
    const r = rng(seed), S = {};
    for (const line of [1, 2]) {
      let aT = 0, aP = 0, aF = 0; const truth = { T: [], P: [], F: [], V: [] };
      for (let t = 0; t < N; t++) {
        const day = Math.sin((2 * Math.PI * t) / (24 * PER_H)); aT = 0.97 * aT + 0.08 * gauss(r); aP = 0.95 * aP + 0.01 * gauss(r); aF = 0.9 * aF + 0.4 * gauss(r);
        const off = line === SHUT.line && t >= SHUT.from && t < SHUT.to, sinceOff = t - SHUT.from, sinceOn = t - SHUT.to;
        const ramp = off ? Math.min(1, sinceOff / (2 * PER_H)) : line === SHUT.line && sinceOn >= 0 && sinceOn < 2 * PER_H ? 1 - sinceOn / (2 * PER_H) : 0; // 2 h ramp down and up
        let T = 180 + 3 * day + aT + (line === SETPT.line && t >= SETPT.at ? SETPT.step * (1 - Math.exp(-(t - SETPT.at) / 6)) : 0);
        if (line === SHUT.line && (off || (sinceOn >= 0 && sinceOn < 6 * PER_H))) { const cool = off ? 1 - Math.exp(-sinceOff / 36) : Math.exp(-sinceOn / 12) * (1 - Math.exp(-(SHUT.to - SHUT.from) / 36)); T = T - 140 * cool; }
        let P = 6 + 0.1 * day + aP; if (line === 1 && t >= at(3, 17) && t < at(4, 0)) P += 0.5 * Math.min(1, (t - at(3, 17)) / (2 * PER_H)); P = P - 5 * ramp;
        const F = (120 + 5 * day + aF) * (1 - ramp);
        let V = 2.5 + 0.05 * day; if (line === 2 && t >= at(6, 2) && t < at(6, 10)) V += 1.5 * ((t - at(6, 2)) / (8 * PER_H)); V = V * (1 - ramp) + 0.1 * ramp;
        truth.T.push(T); truth.P.push(P); truth.F.push(F); truth.V.push(V);
      }
      const meas = (arr, sd, name) => arr.map((v, t) => (name.startsWith("F") && v < 0.5 ? 0 : name.startsWith("V") && v < 0.15 ? +(v + 0.002 * gauss(r)).toFixed(3) : v + sd * gauss(r)));
      for (const k of ["a", "b", "c"]) S[`T${line}${k}`] = { line, unit: "°C", truth: truth.T, x: meas(truth.T, 0.25, "T"), group: `T${line}` };
      S[`P${line}`] = { line, unit: "bar", truth: truth.P, x: meas(truth.P, 0.02, "P") };
      S[`F${line}`] = { line, unit: "m³/h", truth: truth.F, x: meas(truth.F, 0.8, "F") };
      S[`V${line}`] = { line, unit: "mm/s", truth: truth.V, x: meas(truth.V, 0.04, "V") };
    }
    const r2 = rng(seed + 1);
    for (const f of FAULTS) {
      const s = S[f.sensor], x = s.x;
      if (f.kind === "drift") for (let t = f.from; t < f.to; t++) x[t] += (f.rate * (t - f.from)) / PER_H;
      if (f.kind === "stuck") { const v = x[f.from]; for (let t = f.from; t < f.to; t++) x[t] = v; }
      if (f.kind === "spikes") { const n = f.sensor === "F1" ? 6 : 4, amp = f.sensor === "F1" ? 40 : -1.5; for (let i = 0; i < n; i++) x[f.from + Math.floor((i * (f.to - f.from)) / n) + (i ? Math.floor(3 * r2()) : 0)] += amp; }
      // When does the reading first mislead? The first sample where it strays more than tol from the truth.
      let due = f.to; for (let t = f.from; t < f.to; t++) if (Math.abs(x[t] - s.truth[t]) > f.tol) { due = t; break; } f.due = due;
    }
    return S;
  }
  const PLANT = makePlant(42);

  // ---------- detectors (all causal: each uses only past and current samples) ----------
  function levelZ(x, k, win = 12 * PER_H) { const a = []; for (let t = win; t < x.length; t++) { let m = 0, v = 0; for (let i = t - win; i < t; i++) m += x[i]; m /= win; for (let i = t - win; i < t; i++) v += (x[i] - m) ** 2; const sd = Math.max(Math.sqrt(v / win), 1e-3); if (Math.abs(x[t] - m) > k * sd) a.push(t); } return a; }
  function diffZ(x, k, win = 12 * PER_H) { const a = [], d = x.map((v, t) => (t ? v - x[t - 1] : 0)); for (let t = win + 1; t < x.length; t++) { const w = d.slice(t - win, t).map(Math.abs).sort((p, q) => p - q); const mad = Math.max(w[w.length >> 1] * 1.4826, 1e-3); if (Math.abs(d[t]) > k * mad) a.push(t); } return a; }
  // Redundant probes: each probe's residual against the mean of the other two, two-sided CUSUM on it (bias and
  // scale learned on day 1). Only the probe with the largest statistic alarms, so one drifting probe is not blamed on its partners.
  const cusumCache = {};
  function cusumStats(group, k0 = 0.5) {
    const g = Object.keys(PLANT).filter((n) => PLANT[n].group === group), stats = {};
    for (const name of g) {
      const res = PLANT[name].x.map((v, t) => v - g.filter((n) => n !== name).reduce((p, n) => p + PLANT[n].x[t], 0) / (g.length - 1));
      const base = res.slice(0, 24 * PER_H), mu = base.reduce((p, q) => p + q, 0) / base.length, sd = Math.sqrt(base.reduce((p, q) => p + (q - mu) ** 2, 0) / base.length) || 1;
      let up = 0, dn = 0; stats[name] = res.map((r, t) => { if (t < 24 * PER_H) return 0; const z = (r - mu) / sd; up = Math.max(0, up + z - k0); dn = Math.max(0, dn - z - k0); return Math.max(up, dn); });
    }
    return stats;
  }
  function cusumGroup(name, h) {
    const grp = PLANT[name].group, st = cusumCache[grp] || (cusumCache[grp] = cusumStats(grp)), a = [];
    for (let t = 0; t < N; t++) if (st[name][t] > h && Object.values(st).every((o) => o[t] <= st[name][t])) a.push(t);
    return a;
  }
  function flatline(name, minutes) { const s = PLANT[name], w = Math.round(minutes / 5), a = [];
    for (let t = w; t < s.x.length; t++) { let lo = Infinity, hi = -Infinity; for (let i = t - w; i <= t; i++) { lo = Math.min(lo, s.x[i]); hi = Math.max(hi, s.x[i]); } if (hi - lo < 1e-6) a.push(t); } return a; }

  function alarmsFor(cfg) {
    if (cfg.alarms) return cfg.alarms;
    const out = {};
    for (const name of Object.keys(PLANT)) {
      const s = PLANT[name]; let a = [];
      if (cfg.level_z) a = a.concat(levelZ(s.x, cfg.level_z));
      if (cfg.diff_z) a = a.concat(diffZ(s.x, cfg.diff_z));
      if (cfg.cusum_h && s.group) a = a.concat(cusumGroup(name, cfg.cusum_h));
      if (cfg.flatline_min && !s.group) a = a.concat(flatline(name, cfg.flatline_min));
      if (cfg.use_plant_schedule) a = a.filter((t) => !PLANNED.some((w) => w.line === s.line && t >= w.from && t <= w.to));
      out[name] = [...new Set(a)].sort((p, q) => p - q);
    }
    return out;
  }
  // Alarm samples less than 30 minutes apart form one alarm event.
  const events = (ts) => { const ev = []; for (const t of ts) { const last = ev[ev.length - 1]; if (last && t - last.end <= 6) last.end = t; else ev.push({ start: t, end: t }); } return ev; };
  function score(cfg) {
    const A = alarmsFor(cfg), grace = PER_H; let tp = 0, fp = 0; const fpBy = {}, detail = [];
    for (const name of Object.keys(PLANT)) for (const e of events(A[name] || [])) {
      const f = FAULTS.find((x) => x.sensor === name && e.start >= x.from && e.start <= Math.min(N, x.to + grace));
      if (f) tp++; else { fp++; const b = BENIGN.find((x) => x.sensors.includes(name) && e.start >= x.from && e.start <= x.to); const why = b ? b.id + " " + b.note : "normal operation"; fpBy[why] = (fpBy[why] || 0) + 1; }
    }
    for (const f of FAULTS) { const first = (A[f.sensor] || []).find((t) => t >= f.from && t <= Math.min(N, f.to + grace)); detail.push({ f, first, lead: first == null ? null : (f.due - first) / PER_H }); }
    const det = detail.filter((d) => d.first != null), leads = det.map((d) => d.lead).sort((p, q) => p - q);
    return { A, tp, fp, precision: tp + fp ? tp / (tp + fp) : 0, recall: det.length / FAULTS.length, detected: det.length, medianLead: leads.length ? leads[Math.floor((leads.length - 1) / 2)] : null, fpBy, detail, fpPerDay: fp / 7 };
  }

  const RELEASES = {
    "Detector v1 (synthetic)": { level_z: 4 },
    "Detector v2 (synthetic)": { diff_z: 6, cusum_h: 8, flatline_min: 60, use_plant_schedule: false },
    "v2 + plant schedule": { diff_z: 6, cusum_h: 8, flatline_min: 60, use_plant_schedule: true },
  };

  function chart(name, A) {
    const s = PLANT[name], W = 700, H = 210, L = 44, B = 22, x = (t) => L + (t / (N - 1)) * (W - L - 8);
    const all = s.x.concat(s.truth), lo = Math.min(...all), hi = Math.max(...all), y = (v) => 8 + (1 - (v - lo) / (hi - lo || 1)) * (H - B - 8);
    const path = (arr, step = 2) => arr.map((v, t) => (t % step ? "" : `${t ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`)).join("");
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Sensor ${name} over the week">`;
    BENIGN.filter((b) => b.sensors.includes(name)).forEach((b) => (g += `<rect x="${x(b.from)}" y="0" width="${x(b.to) - x(b.from)}" height="${H - B}" fill="#ecebe5"/>`));
    FAULTS.filter((f) => f.sensor === name).forEach((f) => (g += `<rect x="${x(f.from)}" y="0" width="${Math.max(2, x(Math.min(f.to, N - 1)) - x(f.from))}" height="${H - B}" fill="#fbe7e5"/><line x1="${x(f.due)}" x2="${x(f.due)}" y1="0" y2="${H - B}" stroke="#b3261e" stroke-dasharray="3 3"/>`));
    for (let d = 0; d <= 7; d++) g += `<text x="${x(Math.min(N - 1, d * 24 * PER_H))}" y="${H - 6}" font-size="11" fill="#5d6170" text-anchor="middle">${d < 7 ? "day " + (d + 1) : ""}</text>`;
    g += `<text x="${L - 6}" y="14" font-size="11" fill="#5d6170" text-anchor="end">${hi.toFixed(1)}</text><text x="${L - 6}" y="${H - B}" font-size="11" fill="#5d6170" text-anchor="end">${lo.toFixed(1)}</text>`;
    g += `<path d="${path(s.truth)}" fill="none" stroke="#8b93a7" stroke-width="1" stroke-dasharray="2 2"/><path d="${path(s.x, 1)}" fill="none" stroke="#2f5bea" stroke-width="1"/>`;
    events((A[name] || [])).forEach((e) => (g += `<line x1="${x(e.start)}" x2="${x(e.start)}" y1="0" y2="10" stroke="#8a5a00" stroke-width="3"/>`));
    return g + `</svg><div class="row small" style="gap:14px"><span style="color:#2f5bea">— reading</span><span style="color:#8b93a7">-- true value</span><span><span style="background:#fbe7e5;padding:0 6px">fault</span> dashed red line: reading starts to mislead</span><span><span style="background:#ecebe5;padding:0 6px">planned event</span></span><span style="color:#8a5a00">▮ alarm</span></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); const names = Object.keys(RELEASES); let cur = names[1];
    $("cs-sensor").innerHTML = Object.keys(PLANT).map((n) => `<option value="${n}">${n} (${PLANT[n].unit}, line ${PLANT[n].line})${FAULTS.some((f) => f.sensor === n) ? " · fault" : ""}</option>`).join("");
    $("cs-sensor").value = "T1b";
    $("cs-labels").innerHTML = `<table><tr><th>Label</th><th>Sensor</th><th>Starts</th><th>Misleads from</th><th>What happens</th></tr>${FAULTS.map((f) => `<tr><td><span class="pill bad">${f.id} ${f.kind}</span></td><td>${f.sensor}</td><td class="mono">${hhmm(f.from)}</td><td class="mono">${hhmm(f.due)}</td><td class="small">${esc(f.note)}</td></tr>`).join("")}${BENIGN.map((b) => `<tr><td><span class="pill info">${b.id} normal</span></td><td>${b.sensors.join(", ")}</td><td class="mono">${hhmm(b.from)}</td><td>-</td><td class="small">${esc(b.note)}: should not alarm</td></tr>`).join("")}</table>`;
    const tabs = () => { $("cs-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      $("cs-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("cs-ta").value = JSON.stringify(RELEASES[cur], null, 1); tabs(); run(); })); };
    let last = null;
    function run() {
      let cfg; try { cfg = JSON.parse($("cs-ta").value); $("cs-msg").textContent = ""; } catch (e) { $("cs-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
      const s = score(cfg), base = cur !== names[0] ? score(RELEASES[names[0]]) : null; last = s;
      const lead = (v) => (v == null ? "missed" : `${v >= 0 ? "" : "late by "}${Math.abs(v).toFixed(1)} h${v >= 0 ? " early" : ""}`);
      $("cs-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Precision</div><div class="stat">${Math.round(100 * s.precision)}% <small>${s.tp} of ${s.tp + s.fp} alarm events</small></div><div class="note">${s.fp} false alarm event${s.fp === 1 ? "" : "s"} in the week${base ? ` (v1: ${base.fp})` : ""}.</div></div>
        <div class="card"><div class="label">Recall</div><div class="stat">${s.detected}/${FAULTS.length} <small>faults caught</small></div>${base ? `<div class="note">v1 caught ${base.detected}.</div>` : ""}</div>
        <div class="card"><div class="label">Median lead time</div><div class="stat">${s.medianLead == null ? "-" : (s.medianLead >= 0 ? "" : "−") + Math.abs(s.medianLead).toFixed(1) + " h"}</div><div class="note">Before the reading first strays past its tolerance. Negative means late.</div></div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Each fault</div>${s.detail.map((d) => `<div class="small" style="margin:5px 0"><span class="pill ${d.first == null ? "bad" : d.lead >= 0 ? "good" : "warn"}">${d.f.id} ${d.f.kind}</span> ${d.f.sensor}: ${d.first == null ? "missed" : "first alarm " + hhmm(d.first) + ", " + lead(d.lead)}</div>`).join("")}</div>
        <div class="card"><div class="label">Where the false alarms came from</div>${Object.keys(s.fpBy).length ? Object.entries(s.fpBy).map(([k, v]) => `<div class="small" style="margin:5px 0"><b>${v}</b> during ${esc(k)}</div>`).join("") : '<span class="pill good">none</span>'}</div></div>`;
      $("cs-chart").innerHTML = chart($("cs-sensor").value, s.A);
    }
    $("cs-sensor").onchange = () => last && ($("cs-chart").innerHTML = chart($("cs-sensor").value, last.A));
    $("cs-ta").value = JSON.stringify(RELEASES[cur], null, 1); tabs(); run(); $("cs-go").onclick = run;
  });
})();
