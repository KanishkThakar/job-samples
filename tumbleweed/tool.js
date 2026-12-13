/* Payload telemetry checks (demo). Generates pod telemetry for three invented payloads on a synthetic short mission,
   plus each payload's ground test log and the customer's lab validation run. The checks read only the telemetry and
   the logs: they flag gaps, disagreement between redundant temperature sensors against the ground-tested offset,
   readings outside each payload's limits, and flight-versus-lab differences, then build a per-mission report.
   A self-test compares what the checks found with the faults the generator planted. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Synthetic mission timeline in seconds from launch (T0). Telemetry every 10 s.
  const DT = 10, T_START = -1800, T_END = 14100;
  const PHASES = [["pad hold", -1800, 0], ["ascent", 0, 600], ["microgravity", 600, 11400], ["reentry", 11400, 12300], ["recovery", 12300, 14100]];
  const EXP_ON = 900, EXP_OFF = 11100; // payload experiment window (inside microgravity)
  const phaseAt = (t) => (PHASES.find(([, a, b]) => t >= a && t < b) || PHASES[PHASES.length - 1])[0];
  const fmtT = (t) => { const s = Math.abs(Math.round(t)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return `T${t < 0 ? "-" : "+"}${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`; };
  const fmtDur = (s) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}` : `${s} s`);

  // Payloads: experiment profile (temperature vs experiment time), limits in and out of the experiment window, power.
  const PAYLOADS = [
    { id: "PL-901", name: "Cell culture incubator", profile: () => 37.0, expLim: [36.0, 38.0], survLim: [30.0, 40.0], idleW: 6.0, activeW: 6.5, maxW: 12 },
    { id: "PL-902", name: "Protein crystal chamber", profile: () => 20.0, expLim: [18.0, 22.0], survLim: [10.0, 30.0], idleW: 3.0, activeW: 5.0, maxW: 8 },
    { id: "PL-903", name: "Fluid physics cell", profile: (tau) => (tau < 0 ? 25 : tau < 3600 ? 25 + (5 * tau) / 3600 : 30), expLim: [15.0, 32.0], survLim: [5.0, 40.0], idleW: 4.0, activeW: 10.0, maxW: 20 },
  ];
  // Ground test log from pod integration: measured offset between the redundant sensors and power at idle and active.
  const GROUND = { "PL-901": { offsetAB: 0.08, idleW: 5.9, activeW: 6.4 }, "PL-902": { offsetAB: -0.05, idleW: 3.1, activeW: 5.1 }, "PL-903": { offsetAB: 0.12, idleW: 4.1, activeW: 9.8 } };

  // Planted faults per mission. The checks never see this list; only the self-test does.
  const MISSIONS = {
    "M-901": { seed: 901, note: "Mostly clean: a short telemetry dropout during ascent and one power spike.", faults: [
      { p: "PL-903", type: "gap", t0: 300, t1: 360 },
      { p: "PL-901", type: "spike", ch: "power", t0: 5000, t1: 5010, value: 13.4 }] },
    "M-902": { seed: 902, note: "A sensor that shifted during launch, a dropout in microgravity and a heater stuck on.", faults: [
      { p: "PL-901", type: "drift", ch: "tempB", t0: 0, t1: 600, value: 0.7 },
      { p: "PL-902", type: "gap", t0: 6000, t1: 6240 },
      { p: "PL-903", type: "excursion", ch: "power", t0: 7200, t1: 7500, value: 22.0 }] },
    "M-903": { seed: 903, note: "A thermal excursion, a chamber that ran warmer than the lab run, and a one-sample glitch.", faults: [
      { p: "PL-901", type: "excursion", ch: "temp", t0: 4200, t1: 4620, value: 38.6 },
      { p: "PL-902", type: "lab", ch: "temp", t0: EXP_ON, t1: EXP_OFF, value: 1.2 },
      { p: "PL-903", type: "spike", ch: "tempA", t0: 8000, t1: 8010, value: 35.0 }] },
  };

  function makeTelemetry(mid) {
    const M = MISSIONS[mid], r = rng(M.seed), out = {};
    for (const P of PAYLOADS) {
      const g = GROUND[P.id], rows = [], F = M.faults.filter((f) => f.p === P.id);
      for (let t = T_START; t <= T_END; t += DT) {
        if (F.some((f) => f.type === "gap" && t >= f.t0 && t < f.t1)) { r(); r(); r(); continue; }
        const tau = t - EXP_ON, on = t >= EXP_ON && t < EXP_OFF;
        let T = on ? P.profile(tau) : P.profile(-1);
        if (t >= 0 && t < 600) T += 0.4 * Math.sin((Math.PI * t) / 600);          // ascent heating, both sensors
        if (t >= 11400 && t < 12300) T -= 0.6 * Math.sin((Math.PI * (t - 11400)) / 900); // reentry
        for (const f of F) {
          if (f.type === "excursion" && f.ch === "temp" && t >= f.t0 && t < f.t1) T += (f.value - P.profile(tau)) * Math.sin((Math.PI * (t - f.t0)) / (f.t1 - f.t0)) ** 0.3;
          if (f.type === "lab" && on) T += f.value;
        }
        let a = T + g.offsetAB / 2 + gauss(r) * 0.04, b = T - g.offsetAB / 2 + gauss(r) * 0.04;
        let w = (on ? P.activeW : P.idleW) * (1 + gauss(r) * 0.02);
        if (P.id === "PL-903" && on && tau < 3600) w += 3; // heater works harder during the ramp
        for (const f of F) {
          if (f.type === "drift" && t >= f.t0) b += f.value * Math.min(1, (t - f.t0) / (f.t1 - f.t0));
          if (f.type === "excursion" && f.ch === "power" && t >= f.t0 && t < f.t1) w = f.value + gauss(r) * 0.1;
          if (f.type === "spike" && t >= f.t0 && t < f.t1) { if (f.ch === "power") w = f.value; if (f.ch === "tempA") a = f.value; }
        }
        rows.push({ t, tempA: +a.toFixed(2), tempB: +b.toFixed(2), power: +w.toFixed(2) });
      }
      out[P.id] = rows;
    }
    return out;
  }
  // The customer's lab validation run: same experiment on the ground, logged every 30 s in experiment time.
  function makeLab(mid) {
    const r = rng(MISSIONS[mid].seed * 7 + 1), out = {};
    for (const P of PAYLOADS) {
      const rows = [];
      for (let tau = 0; tau <= EXP_OFF - EXP_ON; tau += 30) {
        let w = P.activeW * (1 + gauss(r) * 0.02); if (P.id === "PL-903" && tau < 3600) w += 3;
        rows.push({ tau, temp: +(P.profile(tau) + gauss(r) * 0.05).toFixed(2), power: +w.toFixed(2) });
      }
      out[P.id] = rows;
    }
    return out;
  }
  const interp = (rows, key, tau) => { const i = Math.min(rows.length - 2, Math.max(0, Math.floor(tau / 30))); const a = rows[i], b = rows[i + 1]; const f = Math.min(1, Math.max(0, (tau - a.tau) / (b.tau - a.tau))); return a[key] + f * (b[key] - a[key]); };
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

  // The checks. Inputs: telemetry rows, ground log, lab run, payload limits, thresholds. No access to MISSIONS.
  function check(P, rows, ground, lab, th) {
    const F = [];
    // 1. Gaps: consecutive samples further apart than the gap threshold.
    for (let i = 1; i < rows.length; i++) {
      const d = rows[i].t - rows[i - 1].t;
      if (d > th.gap) { const t0 = rows[i - 1].t + DT; F.push({ type: "gap", t0, t1: rows[i].t, phase: phaseAt(t0), detail: `${fmtDur(d - DT)} with no samples (${(d - DT) / DT} missing)` }); }
    }
    // 2. Drift: median A minus B in 10-minute windows, against the offset measured in the ground test.
    let drift = null;
    for (let w0 = T_START; w0 < T_END; w0 += 600) {
      const xs = rows.filter((x) => x.t >= w0 && x.t < w0 + 600).map((x) => x.tempA - x.tempB); if (xs.length < 20) continue;
      const dev = median(xs) - ground.offsetAB;
      if (Math.abs(dev) > th.drift) { if (!drift) drift = { type: "drift", t0: w0, t1: w0 + 600, phase: phaseAt(w0), dev, n: 0 }; drift.n++; if (Math.abs(dev) > Math.abs(drift.dev)) drift.dev = dev; drift.t1 = w0 + 600; }
    }
    if (drift) F.push({ ...drift, detail: `sensors A and B disagree by up to ${Math.abs(drift.dev).toFixed(2)} °C beyond the ground-tested offset of ${ground.offsetAB.toFixed(2)} °C (${drift.n} of the 10-minute windows from ${fmtT(drift.t0)})` });
    // 3. Limits: runs of out-of-limit samples per channel. Runs shorter than the minimum duration are spikes.
    const lim = (ch, t) => (ch === "power" ? [-Infinity, P.maxW] : t >= EXP_ON && t < EXP_OFF ? P.expLim : P.survLim);
    for (const ch of ["tempA", "tempB", "power"]) {
      let run = null;
      const close = (endT) => {
        if (!run) return; const dur = endT - run.t0; const inExp = run.t0 >= EXP_ON && run.t0 < EXP_OFF;
        F.push({ type: dur >= th.minExc ? "excursion" : "spike", ch, t0: run.t0, t1: endT, phase: phaseAt(run.t0), inExp, peak: run.peak, lim: run.peak > run.hi ? run.hi : run.lo, dir: run.peak > run.hi ? "above" : "below",
          detail: `${ch === "power" ? "power" : "temperature sensor " + ch.slice(-1)} ${run.peak > run.hi ? "above" : "below"} ${run.peak > run.hi ? run.hi : run.lo}${ch === "power" ? " W" : " °C"} for ${fmtDur(dur)}, peak ${run.peak.toFixed(2)}${ch === "power" ? " W" : " °C"}${inExp ? " (during the experiment)" : ""}` });
        run = null;
      };
      for (let i = 0; i < rows.length; i++) {
        const x = rows[i], [lo, hi] = lim(ch, x.t), v = x[ch], out = v < lo || v > hi;
        if (run && (x.t - rows[i - 1].t > th.gap)) close(rows[i - 1].t + DT);
        if (out) { if (!run) run = { t0: x.t, lo, hi, peak: v }; if (Math.abs(v - (v > hi ? hi : lo)) > Math.abs(run.peak - (run.peak > hi ? hi : lo))) run.peak = v; }
        else close(x.t);
      }
      close(rows.length ? rows[rows.length - 1].t + DT : 0);
    }
    // Both temperature sensors seeing the same excursion is one event: merge overlapping runs of the same kind.
    const lt = F.filter((f) => f.ch === "tempA" || f.ch === "tempB"), keep = F.filter((f) => !lt.includes(f));
    lt.sort((a, b) => a.t0 - b.t0).forEach((f) => {
      const m = keep.find((g) => g.ch && g.ch.startsWith("temp") && g.type === f.type && g.t0 <= f.t1 && f.t0 <= g.t1 && g.ch !== f.ch);
      if (!m) { keep.push(f); return; }
      m.t0 = Math.min(m.t0, f.t0); m.t1 = Math.max(m.t1, f.t1); m.ch = "temp"; m.peak = Math.abs(f.peak - f.lim) > Math.abs(m.peak - m.lim) ? f.peak : m.peak;
      m.detail = `temperature sensors A and B ${m.dir} ${m.lim} °C for ${fmtDur(m.t1 - m.t0)}, peak ${m.peak.toFixed(2)} °C${m.inExp ? " (during the experiment)" : ""}`;
    });
    F.length = 0; F.push(...keep);
    // 4. Flight versus lab validation run over the experiment window, primary sensor A, aligned on experiment time.
    const win = rows.filter((x) => x.t >= EXP_ON && x.t < EXP_OFF);
    const dT = win.map((x) => x.tempA - interp(lab, "temp", x.t - EXP_ON)), dW = win.map((x) => x.power - interp(lab, "power", x.t - EXP_ON));
    const labW = win.reduce((a, x) => a + interp(lab, "power", x.t - EXP_ON), 0) / (win.length || 1);
    const cmp = { n: win.length, meanT: dT.reduce((a, b) => a + b, 0) / (dT.length || 1), maxT: Math.max(...dT.map(Math.abs)), meanWpct: (100 * dW.reduce((a, b) => a + b, 0) / (dW.length || 1)) / labW };
    if (Math.abs(cmp.meanT) > th.lab || Math.abs(cmp.meanWpct) > th.labW)
      F.push({ type: "lab", t0: EXP_ON, t1: EXP_OFF, phase: "microgravity", detail: `flight ${Math.abs(cmp.meanT) > th.lab ? `ran ${cmp.meanT > 0 ? "+" : ""}${cmp.meanT.toFixed(2)} °C ${cmp.meanT > 0 ? "warmer" : "cooler"} than` : `drew ${cmp.meanWpct.toFixed(1)}% more power than`} the lab run on average over the experiment` });
    F.sort((a, b) => a.t0 - b.t0);
    const fail = F.some((f) => f.type === "lab" || (f.type === "excursion" && f.inExp));
    const verdict = fail ? "FAIL" : F.length ? "REVIEW" : "PASS";
    return { findings: F, cmp, verdict, samples: rows.length };
  }

  // Self-test: does each planted fault have a matching finding, and does any finding lack a planted cause?
  function selfTest(mid, results) {
    const faults = MISSIONS[mid].faults; const used = new Set(); const rows = [];
    for (const f of faults) {
      const hit = results[f.p].findings.find((x) => x.type === f.type && x.t0 < f.t1 + 600 && x.t1 > f.t0 - 600 && !used.has(x));
      if (hit) used.add(hit); rows.push({ f, hit });
    }
    const extra = []; for (const P of PAYLOADS) results[P.id].findings.forEach((x) => { if (!used.has(x)) extra.push({ p: P.id, x }); });
    return { rows, extra, found: rows.filter((x) => x.hit).length, n: faults.length };
  }

  function runAll(mid, th) {
    const tel = makeTelemetry(mid), lab = makeLab(mid), res = {};
    for (const P of PAYLOADS) res[P.id] = check(P, tel[P.id], GROUND[P.id], lab[P.id], th);
    return { tel, lab, res, st: selfTest(mid, res) };
  }

  // Chart: one payload, temperature (A, B, lab) or power, with limits, phases and gaps.
  function chart(P, rows, lab, findings, ch) {
    const W = 760, H = 250, L = 46, R = 10, T = 16, B = 28;
    const x = (t) => L + ((t - T_START) / (T_END - T_START)) * (W - L - R);
    const series = ch === "temp" ? [["tempA", "#2f5bea"], ["tempB", "#c08a2c"]] : [["power", "#2f5bea"]];
    const labPts = lab.map((l) => ({ t: l.tau + EXP_ON, v: ch === "temp" ? l.temp : l.power }));
    const vals = rows.flatMap((r) => series.map(([k]) => r[k])).concat(labPts.map((p) => p.v));
    const lims = ch === "temp" ? [P.expLim[0], P.expLim[1]] : [P.maxW];
    let lo = Math.min(...vals, ...lims), hi = Math.max(...vals, ...lims); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(P.id)} ${ch} telemetry">`;
    PHASES.forEach(([n, a, b], i) => { s += `<rect x="${x(a)}" y="${T}" width="${x(b) - x(a)}" height="${H - T - B}" fill="${i % 2 ? "#f7f6f2" : "#fff"}"/><text x="${(x(a) + x(b)) / 2}" y="${T - 4}" font-size="10" text-anchor="middle" fill="#5d6170">${b - a > 1000 ? n : ""}</text>`; });
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    for (let t = 0; t <= T_END; t += 3600) s += `<text x="${x(t)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#5d6170">T+${t / 3600}h</text>`;
    if (ch === "temp") lims.forEach((v) => (s += `<line x1="${x(EXP_ON)}" x2="${x(EXP_OFF)}" y1="${y(v)}" y2="${y(v)}" stroke="#b3261e" stroke-dasharray="5 3"/>`));
    else s += `<line x1="${L}" x2="${W - R}" y1="${y(P.maxW)}" y2="${y(P.maxW)}" stroke="#b3261e" stroke-dasharray="5 3"/>`;
    findings.filter((f) => f.type === "gap").forEach((f) => (s += `<rect x="${x(f.t0)}" y="${T}" width="${Math.max(2, x(f.t1) - x(f.t0))}" height="${H - T - B}" fill="#b3261e" opacity="0.18"/>`));
    s += `<path d="${labPts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("")}" fill="none" stroke="#1f7a4d" stroke-width="1.6" stroke-dasharray="4 3"/>`;
    for (const [k, c] of series) {
      let d = "", prev = null;
      for (const r of rows) { d += `${prev === null || r.t - prev > DT ? "M" : "L"}${x(r.t).toFixed(1)},${y(r[k]).toFixed(1)}`; prev = r.t; }
      s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.3"/>`;
    }
    findings.filter((f) => f.type === "excursion" || f.type === "spike").forEach((f) => (s += `<circle cx="${x(f.t0)}" cy="${T + 6}" r="4" fill="${f.type === "excursion" ? "#b3261e" : "#8a5a00"}"/>`));
    s += "</svg>";
    const key = (c, label, dash) => `<span><span style="display:inline-block;width:14px;height:0;border-top:2px ${dash ? "dashed" : "solid"} ${c};vertical-align:middle"></span> ${label}</span>`;
    return s + `<div class="row small" style="gap:14px">${ch === "temp" ? key("#2f5bea", "sensor A") + key("#c08a2c", "sensor B") : key("#2f5bea", "power")}${key("#1f7a4d", "lab validation run", true)}${key("#b3261e", ch === "temp" ? "experiment limits" : "power limit", true)}<span><span style="display:inline-block;width:12px;height:10px;background:#b3261e;opacity:.25;vertical-align:middle"></span> gap</span></div>`;
  }

  const VPILL = { PASS: "good", REVIEW: "warn", FAIL: "bad" };
  const TLABEL = { gap: "gap", drift: "sensor drift", excursion: "out of limits", spike: "spike", lab: "differs from lab" };
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("tw-mission").innerHTML = Object.keys(MISSIONS).map((m) => `<option value="${m}">${m} (synthetic)</option>`).join("");
    $("tw-mission").value = "M-902";
    $("tw-payload").innerHTML = PAYLOADS.map((p) => `<option value="${p.id}">${p.id} ${esc(p.name)}</option>`).join("");
    $("tw-setup").innerHTML = `<div class="tablewrap"><table><tr><th>Payload</th><th>Experiment limits</th><th>Outside the experiment</th><th>Power limit</th><th>Ground test: A minus B</th><th>Ground test: idle / active</th></tr>${PAYLOADS.map((p) => `<tr><td><b>${p.id}</b> ${esc(p.name)}</td><td class="mono">${p.expLim[0]} to ${p.expLim[1]} °C</td><td class="mono">${p.survLim[0]} to ${p.survLim[1]} °C</td><td class="mono">${p.maxW} W</td><td class="mono">${GROUND[p.id].offsetAB.toFixed(2)} °C</td><td class="mono">${GROUND[p.id].idleW} / ${GROUND[p.id].activeW} W</td></tr>`).join("")}</table></div>
      <div class="note small" style="margin-top:6px">Timeline: ${PHASES.map(([n, a, b]) => `${n} ${fmtT(a)} to ${fmtT(b)}`).join(", ")}. Payload experiments run ${fmtT(EXP_ON)} to ${fmtT(EXP_OFF)}; the lab validation run covers the same ${(EXP_OFF - EXP_ON) / 60} minutes of experiment time. Telemetry every ${DT} s. Verdicts: FAIL for a limit excursion during the experiment or a flight-versus-lab difference; REVIEW for gaps, drift, spikes or excursions outside the experiment; otherwise PASS.</div>`;
    let last = null;
    const th = () => ({ gap: +$("tw-gap").value, drift: +$("tw-drift").value, minExc: +$("tw-exc").value, lab: +$("tw-lab").value, labW: 20 });
    const render = () => {
      const t = th(); $("tw-gap-v").textContent = t.gap; $("tw-drift-v").textContent = t.drift.toFixed(2); $("tw-exc-v").textContent = t.minExc; $("tw-lab-v").textContent = t.lab.toFixed(1);
      const mid = $("tw-mission").value, R = runAll(mid, t); last = { mid, t, R };
      const count = (v) => PAYLOADS.filter((p) => R.res[p.id].verdict === v).length;
      $("tw-sum").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Mission ${mid}</div><div class="stat">${count("FAIL")} <small>fail</small> ${count("REVIEW")} <small>review</small> ${count("PASS")} <small>pass</small></div><div class="note">${esc(MISSIONS[mid].note)}</div></div>
        <div class="card"><div class="label">Findings</div><div class="stat">${PAYLOADS.reduce((a, p) => a + R.res[p.id].findings.length, 0)}</div><div class="note">${PAYLOADS.reduce((a, p) => a + R.res[p.id].samples, 0).toLocaleString("en-US")} telemetry rows read across ${PAYLOADS.length} payloads.</div></div>
        <div class="card"><div class="label">Self-test against planted faults</div><div class="stat" style="color:${R.st.found === R.st.n && !R.st.extra.length ? "var(--good)" : "var(--bad)"}">${R.st.found}/${R.st.n} <small>found</small></div><div class="note">${R.st.extra.length} finding${R.st.extra.length === 1 ? "" : "s"} with no planted cause.${R.st.rows.filter((x) => !x.hit).map((x) => ` Missed: ${x.f.p} ${TLABEL[x.f.type]}.`).join("")}</div></div></div>`;
      $("tw-report").innerHTML = PAYLOADS.map((p) => { const r = R.res[p.id];
        return `<div class="case ${r.verdict === "PASS" ? "pass" : r.verdict === "FAIL" ? "fail" : ""}"><div class="row" style="justify-content:space-between"><b>${p.id} ${esc(p.name)}</b><span class="pill ${VPILL[r.verdict]}">${r.verdict}</span></div>
          <div class="meta">Flight vs lab over the experiment (sensor A): mean ${r.cmp.meanT >= 0 ? "+" : ""}${r.cmp.meanT.toFixed(2)} °C, largest ${r.cmp.maxT.toFixed(2)} °C, power ${r.cmp.meanWpct >= 0 ? "+" : ""}${r.cmp.meanWpct.toFixed(1)}%</div>
          ${r.findings.length ? `<div class="tablewrap" style="margin-top:6px"><table><tr><th>Check</th><th>Phase</th><th>From</th><th>Detail</th></tr>${r.findings.map((f) => `<tr><td><span class="pill ${f.type === "lab" || (f.type === "excursion" && f.inExp) ? "bad" : "warn"}">${TLABEL[f.type]}</span></td><td>${f.phase}</td><td class="mono">${fmtT(f.t0)}</td><td class="small">${esc(f.detail)}</td></tr>`).join("")}</table></div>` : `<div class="small" style="margin-top:4px">No gaps, drift, limit readings or lab differences.</div>`}</div>`; }).join("");
      drawChart();
    };
    const drawChart = () => { if (!last) return; const pid = $("tw-payload").value, ch = $("tw-ch").value, P = PAYLOADS.find((p) => p.id === pid);
      $("tw-chart").innerHTML = chart(P, last.R.tel[pid], last.R.lab[pid], last.R.res[pid].findings, ch);
      $("tw-csv").textContent = "t_s,phase,temp_a_c,temp_b_c,power_w\n" + last.R.tel[pid].filter((r, i) => i < 4 || (r.t >= EXP_ON && r.t < EXP_ON + 40)).map((r) => `${r.t},${phaseAt(r.t)},${r.tempA},${r.tempB},${r.power}`).join("\n") + "\n..."; };
    ["tw-mission", "tw-gap", "tw-drift", "tw-exc", "tw-lab"].forEach((id) => ($(id).oninput = render));
    ["tw-payload", "tw-ch"].forEach((id) => ($(id).oninput = drawChart));
    const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $("tw-dl-report").onclick = () => { const { mid, t, R } = last; dl(`${mid}-payload-report.json`, JSON.stringify({ mission: mid, synthetic: true, thresholds: t, payloads: PAYLOADS.map((p) => ({ id: p.id, name: p.name, verdict: R.res[p.id].verdict, flight_vs_lab: { mean_temp_diff_c: +R.res[p.id].cmp.meanT.toFixed(3), max_temp_diff_c: +R.res[p.id].cmp.maxT.toFixed(3), mean_power_diff_pct: +R.res[p.id].cmp.meanWpct.toFixed(2) }, findings: R.res[p.id].findings.map((f) => ({ check: f.type, phase: f.phase, from: fmtT(f.t0), to: fmtT(f.t1), detail: f.detail })) })) }, null, 2), "application/json"); };
    $("tw-dl-csv").onclick = () => { const pid = $("tw-payload").value; dl(`${last.mid}-${pid}-telemetry.csv`, "t_s,phase,temp_a_c,temp_b_c,power_w\n" + last.R.tel[pid].map((r) => `${r.t},${phaseAt(r.t)},${r.tempA},${r.tempB},${r.power}`).join("\n"), "text/csv"); };
    render();
  });
  window.TwTelemetryCheck = { runAll, PAYLOADS, MISSIONS };
})();
