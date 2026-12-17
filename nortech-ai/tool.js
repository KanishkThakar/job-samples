/* Signal quality checks at the edge (demo). A day of 1 Hz controller signals from three invented maritime assets
   (a motion-compensated gangway, an offshore crane, an auxiliary engine) with known faults injected: connection gaps,
   stuck values, step changes, values outside physical limits, controller clock drift and jumps, and unit or scaling
   changes after a logged controller update. Six checks run over the raw rows and produce a daily quality report per
   asset; the injected faults are the answer key for recall and false flags. All data are synthetic.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAY = 86400, hms = (t) => { t = Math.max(0, Math.round(t)); return `${String(Math.floor(t / 3600) % 24).padStart(2, "0")}:${String(Math.floor(t / 60) % 60).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
  const H = (h, m = 0) => h * 3600 + m * 60;

  // Signal register: physical limits, quantum and the fastest physically plausible change per second.
  // gen(t, on, x) gives the clean target value; `lag` smooths it like a real process would.
  const S = (k, label, unit, min, max, q, rate, lag, gen) => ({ k, label, unit, min, max, q, rate, lag, gen });
  const ASSETS = [
    { id: "GW-901", name: "Motion-compensated gangway GW-901", proto: "CANopen", sessions: [[[6, 10], [9, 40]], [[12, 0], [17, 30]], [[20, 0], [23, 0]]],
      signals: [
        S("hyd_p", "Hydraulic pressure", "bar", 0, 350, 0.1, 80, 0.3, (t, on, r) => (on ? 170 + 25 * Math.sin((2 * Math.PI * t) / 9) + 2 * gauss(r) : 15 + 0.5 * gauss(r))),
        S("tele", "Telescope length", "m", 17.5, 32, 0.01, 1.5, 0.05, (t, on, r) => (on ? 24 + 1.2 * Math.sin((2 * Math.PI * t) / 9 + 1) + 0.01 * gauss(r) : 18)),
        S("slew", "Slew angle", "deg", -180, 180, 0.1, 5, 0.06, (t, on, r, st) => (on ? (st.sl = 0.999 * (st.sl || 40) + 0.04 + 0.3 * gauss(r)) : 0)),
        S("oil_t", "Hydraulic oil temperature", "°C", -10, 90, 0.1, 0.5, 0.002, (t, on, r) => (on ? 55 : 32) + 0.05 * gauss(r))] },
    { id: "CR-902", name: "Offshore crane CR-902", proto: "Modbus TCP", sessions: [[[7, 0], [11, 30]], [[13, 0], [18, 0]]],
      signals: [
        Object.assign(S("load", "Hook load", "t", -0.5, 30, 0.01, 2, 0.08, (t, on, r) => (on ? Math.max(0, ((t % 900) < 400 ? 6 + 10 * Math.abs(Math.sin(t / 3000)) : 0)) + 0.02 * gauss(r) : 0.02 * gauss(r))), { deadband: 0.05 }),
        S("boom", "Boom angle", "deg", 0, 82, 0.1, 3, 0.02, (t, on) => (on ? 45 + 20 * Math.sin((2 * Math.PI * t) / 900) : 2)),
        S("hpu_p", "HPU pressure", "bar", 0, 350, 0.1, 60, 0.1, (t, on, r) => (on ? 30 + ((t % 900) < 400 ? 12 * (6 + 10 * Math.abs(Math.sin(t / 3000))) : 0) + 1.5 * gauss(r) : 0)),
        S("oil_t", "Hydraulic oil temperature", "°C", -10, 90, 0.1, 0.5, 0.002, (t, on, r) => (on ? 58 : 30) + 0.05 * gauss(r))] },
    { id: "EN-903", name: "Auxiliary engine EN-903", proto: "J1939", sessions: [[[0, 0], [4, 30]], [[5, 15], [24, 0]]],
      signals: [
        S("rpm", "Engine speed", "rpm", 0, 1950, 1, 300, 0.15, (t, on, r) => (on ? 1500 + 3 * gauss(r) : 0)),
        S("lube_p", "Lube oil pressure", "bar", 0, 10, 0.01, 1.5, 0.2, (t, on, r) => (on ? 4.5 + 0.4 * Math.sin(t / 5000) + 0.03 * gauss(r) : 0)),
        S("cool_t", "Coolant temperature", "°C", -10, 110, 0.1, 0.5, 0.003, (t, on, r) => (on ? 82 + 1.5 * Math.sin(t / 4000) : 30) + 0.08 * gauss(r)),
        S("exh_t", "Exhaust gas temperature", "°C", 0, 650, 0.5, 20, 0.01, (t, on, r) => (on ? 320 + 60 * Math.sin(t / 7000) : 40) + 2 * gauss(r))] },
  ];

  // Injected faults per day: the answer key. Gaps and clock faults hit the whole controller (sig: "*").
  const F = (asset, sig, type, at, dur, p) => ({ asset, sig, type, at, dur, p });
  const PLAN = [
    { label: "Day 1", events: [["CR-902", H(10, 40) + 50, "Controller software update"]], faults: [
      F("GW-901", "hyd_p", "stuck", H(13, 5), 3600), F("GW-901", "*", "gap", H(7, 20), 720), F("GW-901", "*", "clock", H(18, 0), 0, { drift: 0.0006 }),
      F("CR-902", "hpu_p", "unit", H(10, 40) + 50, 0, { kind: "bar → psi" }), F("CR-902", "boom", "limits", H(15, 12), 3, { value: 32767 }),
      F("EN-903", "cool_t", "step", H(16, 40), 0, { delta: 6 }), F("EN-903", "*", "clock", H(3, 0), 0, { jump: -3600 }), F("EN-903", "exh_t", "stuck", H(2, 0), 2400)] },
    { label: "Day 2", events: [["EN-903", H(9, 10), "ECU parameter set changed"]], faults: [
      F("GW-901", "tele", "limits", H(8, 0), 600, { value: -12 }), F("GW-901", "oil_t", "step", H(14, 20), 0, { delta: -4.5 }),
      F("CR-902", "*", "gap", H(9, 0), 1500), F("CR-902", "load", "stuck", H(15, 0), 2700),
      F("EN-903", "exh_t", "unit", H(9, 10), 0, { kind: "°C → °F" }), F("EN-903", "lube_p", "step", H(19, 30), 0, { delta: -2.4 }), F("EN-903", "*", "gap", H(22, 0), 300)] },
    { label: "Day 3", events: [["GW-901", H(12, 30), "PLC firmware update"]], faults: [
      F("GW-901", "hyd_p", "unit", H(12, 30), 0, { kind: "×10 register scaling" }), F("GW-901", "slew", "stuck", H(15, 0), 1800),
      F("CR-902", "*", "clock", H(8, 0), 0, { drift: 0.0012 }), F("CR-902", "oil_t", "limits", H(16, 0), 5, { value: -3276.8 }),
      F("EN-903", "rpm", "stuck", H(11, 0), 4500), F("EN-903", "*", "gap", H(13, 10), 2400)] },
  ];

  const UNIT = { "bar → psi": (v) => v * 14.5038, "°C → °F": (v) => v * 1.8 + 32, "×10 register scaling": (v) => v * 10 };
  function generate(day, asset) {
    const A = ASSETS.find((a) => a.id === asset), r = rng(1000 * (day + 1) + ASSETS.indexOf(A) * 17), plan = PLAN[day];
    const on = new Uint8Array(DAY); for (const [[h0, m0], [h1, m1]] of A.sessions) for (let t = H(h0, m0); t < Math.min(DAY, H(h1, m1)); t++) on[t] = 1;
    const faults = plan.faults.filter((f) => f.asset === asset);
    const keep = new Uint8Array(DAY).fill(1); for (const f of faults) if (f.type === "gap" && f.sig === "*") for (let t = f.at; t < f.at + f.dur; t++) keep[t] = 0;
    // Network latency 0.05 to 0.3 s, plus 24 short hiccups where the edge buffers 2 to 5 s of rows and delivers them late.
    const lat = new Float64Array(DAY); for (let t = 0; t < DAY; t++) lat[t] = 0.05 + 0.25 * r();
    for (let h = 0; h < 24; h++) { const t0 = Math.floor(r() * (DAY - 10)), k = 2 + Math.floor(r() * 4), dl = 0.5 + 1.5 * r(); for (let t = t0; t <= t0 + k; t++) lat[t] = t0 + k - t + dl + 0.1; }
    const tdevBase = new Float64Array(DAY); for (let t = 0; t < DAY; t++) { let d = t + 0.002 * r(); for (const f of faults) if (f.type === "clock" && t >= f.at) d += f.p.drift ? f.p.drift * (t - f.at) : f.p.jump; tdevBase[t] = d; }
    const signals = A.signals.map((sg) => {
      const v = new Float64Array(DAY), st = {}; let y = null;
      for (let t = 0; t < DAY; t++) { const target = sg.gen(t, on[t], r, st); y = y === null ? target : y + sg.lag * (target - y); v[t] = y; }
      // The lag also smooths away sensor noise, so add a little back (an idle engine reads exactly 0 rpm).
      for (let t = 0; t < DAY; t++) if (on[t] || sg.k !== "rpm") v[t] = Math.min(sg.max, Math.max(sg.min, v[t] + sg.q * 0.8 * gauss(r)));
      if (sg.deadband) for (let t = 0; t < DAY; t++) if (Math.abs(v[t]) < sg.deadband) v[t] = 0; // the controller reports exactly 0 near zero
      for (const f of faults.filter((q) => q.sig === sg.k)) {
        if (f.type === "stuck") { const hold = v[f.at - 1]; for (let t = f.at; t < f.at + f.dur; t++) v[t] = hold; }
        if (f.type === "step") for (let t = f.at; t < DAY; t++) v[t] += f.p.delta;
        if (f.type === "limits") for (let t = f.at; t < f.at + f.dur; t++) v[t] = f.p.value;
        if (f.type === "unit") for (let t = f.at; t < DAY; t++) v[t] = UNIT[f.p.kind](v[t]);
      }
      const n = keep.reduce((a, b) => a + b, 0), out = { sg, trx: new Float64Array(n), tdev: new Float64Array(n), v: new Float64Array(n), op: new Uint8Array(n) };
      let i = 0; for (let t = 0; t < DAY; t++) { if (!keep[t]) continue; out.trx[i] = i ? Math.max(out.trx[i - 1], t + lat[t]) : t + lat[t]; out.tdev[i] = tdevBase[t]; out.v[i] = Math.round(v[t] / sg.q) * sg.q; out.op[i] = on[t]; i++; }
      return out;
    });
    return { A, signals, faults: plan.faults.filter((f) => f.asset === asset), events: plan.events.filter((e) => e[0] === asset) };
  }

  // The six checks. Each returns flags {check, t0, t1, note}.
  const FACTORS = [["bar → psi", (b) => b * 14.5038], ["psi → bar", (b) => b / 14.5038], ["°C → °F", (b) => b * 1.8 + 32], ["×10 register scaling", (b) => b * 10], ["÷10 register scaling", (b) => b / 10]];
  function check(s, cfg) {
    const { sg, trx, tdev, v, op } = s, n = v.length, flags = [];
    // 1. Gaps in the received rows (including the start and end of the day).
    if (trx[0] > cfg.gap) flags.push({ check: "gap", t0: 0, t1: trx[0], note: `${Math.round(trx[0])} s missing at start` });
    for (let i = 1; i < n; i++) { const dt = trx[i] - trx[i - 1]; if (dt > cfg.gap) flags.push({ check: "gap", t0: trx[i - 1], t1: trx[i], note: `${Math.round(dt)} s without data` }); }
    if (DAY - trx[n - 1] > cfg.gap) flags.push({ check: "gap", t0: trx[n - 1], t1: DAY, note: "missing at end" });
    // 2. Stuck: identical values for at least cfg.stuck minutes while the asset reports it is operating.
    for (let i = 0; i < n;) { let j = i; while (j + 1 < n && v[j + 1] === v[i] && trx[j + 1] - trx[j] <= cfg.gap) j++; const dur = trx[j] - trx[i]; if (dur >= cfg.stuck * 60) { let o = 0; for (let k = i; k <= j; k++) o += op[k]; if (o / (j - i + 1) >= 0.8) flags.push({ check: "stuck", t0: trx[i], t1: trx[j], note: `held at ${v[i]} ${sg.unit} for ${Math.round(dur / 60)} min while operating` }); } i = j + 1; }
    // 3. Physical limits.
    for (let i = 0; i < n; i++) if (v[i] < sg.min || v[i] > sg.max) { let j = i; while (j + 1 < n && (v[j + 1] < sg.min || v[j + 1] > sg.max) && trx[j + 1] - trx[j] < 5) j++; flags.push({ check: "limits", t0: trx[i], t1: trx[j], k: j - i + 1, eg: v[i] }); i = j; }
    // 4 and 6. Jumps faster than physically possible; a jump whose before/after levels match a unit factor is a unit change.
    const medAround = (i, dir) => { const a = []; for (let k = i + (dir > 0 ? 2 : -3); k >= 0 && k < n && Math.abs(trx[k] - trx[i]) < 240; k += dir) if (op[k]) a.push(v[k]); a.sort((x, y) => x - y); return a.length > 30 ? a[a.length >> 1] : null; };
    const out = (x) => x < sg.min || x > sg.max;
    for (let i = 1; i < n; i++) {
      const dt = Math.max(1, trx[i] - trx[i - 1]), dv = v[i] - v[i - 1];
      if (Math.abs(dv) <= sg.rate * dt + 8 * sg.q || out(v[i - 1])) continue; // plausible change (plus a noise allowance), or leaving an out-of-limits run
      const b = medAround(i - 1, -1), a = medAround(i, 1); let unit = null;
      if (b !== null && a !== null && Math.abs(b) > 1e-6) for (const [name, f] of FACTORS) if (Math.abs(a - f(b)) <= cfg.unitTol * Math.abs(f(b))) { unit = name; break; }
      if (unit) flags.push({ check: "unit", t0: trx[i], t1: trx[i], note: `level ${b.toFixed(1)} → ${a.toFixed(1)}: matches ${unit}` });
      else if (!out(v[i])) flags.push({ check: "step", t0: trx[i - 1], t1: trx[i], note: `${dv > 0 ? "+" : ""}${dv.toFixed(2)} ${sg.unit} in ${dt.toFixed(0)} s (plausible: ${sg.rate} ${sg.unit}/s plus ${+(8 * sg.q).toFixed(2)} for noise)` });
    }
    // 5. Controller clock against the edge receive time: drift beyond tolerance, or time going backwards.
    //    Network delay only ever adds time, so the smallest receive-minus-controller gap in each 60-row block tracks the
    //    clock offset without being fooled by late delivery.
    for (let i = 1; i < n; i++) if (tdev[i] < tdev[i - 1]) flags.push({ check: "clock", t0: trx[i], t1: trx[i], note: `controller time went back ${(tdev[i - 1] - tdev[i]).toFixed(0)} s` });
    const mins = []; for (let b = 0; b * 60 < n; b++) { let m = Infinity; for (let i = b * 60; i < Math.min(n, b * 60 + 60); i++) m = Math.min(m, trx[i] - tdev[i]); mins.push(m); }
    const base = mins.slice(0, 10).sort((x, y) => x - y)[5];
    for (let b = 0; b < mins.length; b++) { if (Math.abs(mins[b] - base) <= cfg.clock) continue; let e = b, worst = 0; while (e < mins.length && Math.abs(mins[e] - base) > cfg.clock) { worst = Math.max(worst, Math.abs(mins[e] - base)); e++; } flags.push({ check: "clock", t0: trx[b * 60], t1: trx[Math.min(n - 1, e * 60 - 1)], note: `controller clock off by up to ${worst.toFixed(1)} s` }); b = e; }
    // Merge flags of the same check closer than 60 s.
    flags.sort((a, b) => (a.check < b.check ? -1 : a.check > b.check ? 1 : a.t0 - b.t0));
    const merged = []; for (const f of flags) { const l = merged[merged.length - 1]; if (l && l.check === f.check && f.t0 - l.t1 < 60) { l.t1 = Math.max(l.t1, f.t1); l.k = (l.k || 0) + (f.k || 0); } else merged.push({ ...f }); }
    for (const f of merged) if (f.check === "limits") f.note = `${f.k} sample${f.k > 1 ? "s" : ""} outside ${sg.min} to ${sg.max} ${sg.unit} (first: ${f.eg})`;
    return merged;
  }

  const CHECKS = { gap: "Gap", stuck: "Stuck value", step: "Step change", limits: "Outside limits", clock: "Clock", unit: "Unit / scaling" };
  const CCOL = { gap: "#8b93a7", stuck: "#b3261e", step: "#c08a2c", limits: "#a15fb0", clock: "#2f5bea", unit: "#1f7a4d" };
  // Ground truth: a fault is detected if a flag of an accepted check overlaps its interval (±60 s).
  const ACCEPT = { gap: ["gap"], stuck: ["stuck"], step: ["step"], limits: ["limits"], clock: ["clock"], unit: ["unit"] };
  const faultSpan = (f) => { const end = f.type === "step" || f.type === "unit" || (f.type === "clock" && f.p.drift) ? DAY : f.at + Math.max(1, f.dur); return [f.at, end]; };
  function evaluate(day, cfg) {
    const out = [];
    for (const A of ASSETS) {
      const g = generate(day, A.id), perSig = g.signals.map((s) => ({ s, flags: check(s, cfg) }));
      out.push({ A, g, perSig });
    }
    const rows = [], falseFlags = [];
    for (const { A, g, perSig } of out) {
      for (const f of g.faults) {
        const [a, b] = faultSpan(f), sigs = f.sig === "*" ? perSig : perSig.filter((p) => p.s.sg.k === f.sig);
        const hits = sigs.flatMap((p) => p.flags.filter((x) => ACCEPT[f.type].includes(x.check) && x.t1 >= a - 60 && x.t0 <= b + 60));
        const first = hits.length ? Math.min(...hits.map((x) => x.t0)) : null;
        rows.push({ A, f, detected: hits.length > 0, delay: first === null ? null : Math.max(0, first - f.at) });
      }
      for (const p of perSig) for (const x of p.flags) {
        const explained = g.faults.some((f) => { const [a, b] = faultSpan(f); return (f.sig === "*" || f.sig === p.s.sg.k) && x.t1 >= a - 60 && x.t0 <= b + 60; });
        if (!explained) falseFlags.push({ A, s: p.s, x });
      }
    }
    return { out, rows, falseFlags };
  }

  function verdict(sg, flags, s) {
    const dur = (c) => flags.filter((f) => f.check === c).reduce((a, f) => a + (f.t1 - f.t0), 0);
    const completeness = (100 * s.v.length) / DAY, bad = [], warn = [];
    if (flags.some((f) => f.check === "unit")) bad.push("unit or scaling change: rescale before use");
    if (dur("stuck") >= 1800) bad.push(`stuck for ${Math.round(dur("stuck") / 60)} min`);
    if (flags.some((f) => f.check === "limits")) warn.push("values outside physical limits");
    if (flags.some((f) => f.check === "step")) warn.push("step change: check calibration");
    if (flags.some((f) => f.check === "clock")) warn.push("timestamps unreliable: align before joining signals");
    if (completeness < 99) warn.push(`only ${completeness.toFixed(1)}% of rows received`);
    else if (flags.some((f) => f.check === "gap")) warn.push("short gaps");
    return { completeness, level: bad.length ? "bad" : warn.length ? "warn" : "good", text: bad.concat(warn).join("; ") || "fit for maintenance models" };
  }

  function plot(s, flags, faults, w0, w1) {
    const { sg, trx, v } = s, W = 640, Hh = 230, L = 54, R = 12, T = 26, B = 28, cols = 300;
    const lo = sg.min - 0.05 * (sg.max - sg.min), hi = sg.max + 0.05 * (sg.max - sg.min);
    const mn = new Array(cols).fill(Infinity), mx = new Array(cols).fill(-Infinity); let vMin = Infinity, vMax = -Infinity, offScale = 0;
    for (let i = 0; i < v.length; i++) { if (trx[i] < w0 || trx[i] >= w1) continue; const c = Math.min(cols - 1, Math.floor(((trx[i] - w0) / (w1 - w0)) * cols)); const val = Math.max(lo, Math.min(hi, v[i])); if (val !== v[i]) offScale++; mn[c] = Math.min(mn[c], val); mx[c] = Math.max(mx[c], val); vMin = Math.min(vMin, val); vMax = Math.max(vMax, val); }
    const pad = (vMax - vMin) * 0.1 || 1, y0 = Math.max(lo, vMin - pad), y1 = Math.min(hi, vMax + pad);
    const x = (t) => L + ((t - w0) / (w1 - w0)) * (W - L - R), y = (val) => T + (1 - (val - y0) / (y1 - y0)) * (Hh - T - B);
    let svg = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="${esc(sg.label)} with quality flags">`;
    for (let i = 0; i <= 4; i++) { const val = y0 + ((y1 - y0) * i) / 4; svg += `<line x1="${L}" x2="${W - R}" y1="${y(val)}" y2="${y(val)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(val) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${val.toFixed(Math.abs(y1 - y0) < 5 ? 2 : 0)}</text>`; }
    for (const f of flags) { if (f.t1 < w0 || f.t0 > w1) continue; const a = x(Math.max(w0, f.t0)), b = Math.max(a + 2, x(Math.min(w1, f.t1))); svg += `<rect x="${a}" y="${T}" width="${b - a}" height="${Hh - T - B}" fill="${CCOL[f.check]}" opacity="0.16"/><rect x="${a}" y="${T - 8}" width="${b - a}" height="6" fill="${CCOL[f.check]}"/>`; }
    for (const f of faults) { const [a0, b0] = faultSpan(f); if (b0 < w0 || a0 > w1) continue; const a = x(Math.max(w0, a0)), b = Math.max(a + 2, x(Math.min(w1, f.type === "step" || f.type === "unit" ? a0 + (w1 - w0) / 60 : b0))); svg += `<rect x="${a}" y="${T - 18}" width="${b - a}" height="6" fill="none" stroke="#17181c"/>`; }
    let d = ""; for (let c = 0; c < cols; c++) if (mn[c] !== Infinity) { const xc = (L + ((c + 0.5) / cols) * (W - L - R)).toFixed(1); d += `M${xc},${y(mx[c]).toFixed(1)}L${xc},${(y(mn[c]) + 0.6).toFixed(1)}`; }
    svg += `<path d="${d}" stroke="#17181c" stroke-width="2.1" fill="none"/>`;
    const span = w1 - w0, step = span > 6 * 3600 ? 3 * 3600 : span > 3600 ? 1800 : 600;
    for (let t = Math.ceil(w0 / step) * step; t <= w1; t += step) svg += `<text x="${x(t)}" y="${Hh - 10}" font-size="11" text-anchor="middle" fill="#5d6170">${hms(t).slice(0, 5)}</text>`;
    return svg + `</svg><div class="row small" style="gap:12px">${Object.entries(CHECKS).map(([k, l]) => `<span><span style="display:inline-block;width:12px;height:6px;background:${CCOL[k]}"></span> ${l}</span>`).join("")}<span><span style="display:inline-block;width:12px;height:6px;border:1px solid #17181c"></span> injected fault (answer key)</span>${offScale ? `<span class="note">${offScale} samples beyond the plotted range were clipped to its edge.</span>` : ""}</div>`;
  }

  let cacheKey = "", cache = null;
  function run() {
    const day = +document.getElementById("nt-day").value, cfg = { gap: +document.getElementById("nt-gap").value, stuck: +document.getElementById("nt-stuck").value, clock: +document.getElementById("nt-clock").value, unitTol: 0.06 };
    document.getElementById("nt-gap-v").textContent = cfg.gap; document.getElementById("nt-stuck-v").textContent = cfg.stuck; document.getElementById("nt-clock-v").textContent = cfg.clock;
    const key = JSON.stringify([day, cfg]); if (key !== cacheKey) { cache = evaluate(day, cfg); cacheKey = key; }
    const ev = cache, ai = +document.getElementById("nt-asset").value, { A, g, perSig } = ev.out[ai];
    const sigRows = perSig.map((p) => { const vd = verdict(p.s.sg, p.flags, p.s), c = (k) => p.flags.filter((f) => f.check === k); const stuckMin = c("stuck").reduce((a, f) => a + (f.t1 - f.t0), 0) / 60;
      return `<tr><td>${esc(p.s.sg.label)}<div class="note mono">${esc(p.s.sg.k)} · ${esc(p.s.sg.unit)}</div></td><td class="mono">${vd.completeness.toFixed(2)}%</td><td class="mono">${c("gap").length ? Math.round(Math.max(...c("gap").map((f) => f.t1 - f.t0))) + " s" : "0"}</td><td class="mono">${stuckMin.toFixed(0)} min</td><td class="mono">${c("step").length}</td><td class="mono">${c("limits").length}</td><td class="mono">${c("clock").length}</td><td class="mono">${c("unit").length ? esc(c("unit")[0].note.split("matches ")[1]) + " at " + hms(c("unit")[0].t0) : "none"}</td><td><span class="pill ${vd.level}">${vd.level === "good" ? "OK" : vd.level === "warn" ? "use with care" : "do not use"}</span><div class="small">${esc(vd.text)}</div></td></tr>`; }).join("");
    const logs = g.events.map((e) => `${hms(e[1])} ${esc(e[2])}`).join("; ");
    document.getElementById("nt-report").innerHTML = `<div class="label">Daily quality report · ${esc(A.name)} · ${esc(PLAN[day].label)} · ${esc(A.proto)} · 1 Hz</div>
      <div class="tablewrap"><table><tr><th>Signal</th><th>Rows received</th><th>Longest gap</th><th>Stuck (operating)</th><th>Steps</th><th>Outside limits</th><th>Clock flags</th><th>Unit change</th><th>Verdict</th></tr>${sigRows}</table></div>
      <p class="note small">Controller event log: ${logs || "no entries"}.</p>`;
    // Plot one signal over the whole day or around a flag.
    const sigSel = document.getElementById("nt-signal"), si = Math.min(+sigSel.value || 0, perSig.length - 1);
    sigSel.innerHTML = perSig.map((p, i) => `<option value="${i}"${i === si ? " selected" : ""}>${esc(p.s.sg.label)}</option>`).join("");
    const p = perSig[si], winSel = document.getElementById("nt-win"), wv = winSel.value || "day";
    const wins = [["day", "Whole day", 0, DAY]].concat(p.flags.map((f, i) => [String(i), `${CHECKS[f.check]} at ${hms(f.t0)}`, Math.max(0, f.t0 - 1200), Math.min(DAY, Math.max(f.t1, f.t0) + 1200)]));
    const w = wins.find((q) => q[0] === wv) || wins[0];
    winSel.innerHTML = wins.map((q) => `<option value="${q[0]}"${q === w ? " selected" : ""}>${esc(q[1])}</option>`).join("");
    const sFaults = g.faults.filter((f) => f.sig === "*" || f.sig === p.s.sg.k);
    document.getElementById("nt-plot").innerHTML = plot(p.s, p.flags, sFaults, w[2], w[3]) + `<ul class="small" style="margin:8px 0 0">${p.flags.map((f) => `<li><span class="pill" style="background:${CCOL[f.check]}22;color:${CCOL[f.check]}">${CHECKS[f.check]}</span> ${hms(f.t0)}${f.t1 - f.t0 >= 1 ? " to " + hms(f.t1) : ""}: ${esc(f.note)}</li>`).join("") || "<li>No flags on this signal.</li>"}</ul>`;
    // Answer key across all three assets for the day.
    const byType = Object.keys(CHECKS).map((k) => { const r = ev.rows.filter((q) => q.f.type === k); return r.length ? `<span class="pill ${r.every((q) => q.detected) ? "good" : "warn"}">${CHECKS[k]} ${r.filter((q) => q.detected).length}/${r.length}</span>` : ""; }).join(" ");
    const det = ev.rows.filter((q) => q.detected).length;
    const fRows = ev.rows.map((q) => `<tr><td class="mono">${q.A.id}</td><td>${q.f.sig === "*" ? "all signals" : esc(q.A.signals.find((s) => s.k === q.f.sig).label)}</td><td>${CHECKS[q.f.type]}${q.f.p && q.f.p.kind ? ` (${esc(q.f.p.kind)})` : q.f.p && q.f.p.drift ? ` (drift ${(q.f.p.drift * 3600).toFixed(1)} s/h)` : q.f.p && q.f.p.jump ? ` (jump ${q.f.p.jump} s)` : q.f.p && q.f.p.delta ? ` (${q.f.p.delta > 0 ? "+" : ""}${q.f.p.delta})` : ""}</td><td class="mono">${hms(q.f.at)}${q.f.dur ? " for " + (q.f.dur >= 60 ? Math.round(q.f.dur / 60) + " min" : q.f.dur + " s") : ""}</td><td>${q.detected ? `<span class="pill good">found</span> <span class="note">after ${q.delay < 60 ? Math.round(q.delay) + " s" : Math.round(q.delay / 60) + " min"}</span>` : '<span class="pill bad">missed</span>'}</td></tr>`).join("");
    const ff = ev.falseFlags;
    document.getElementById("nt-key").innerHTML = `<div class="grid2" style="margin-top:6px"><div class="card"><div class="label">Injected faults found, all assets</div><div class="stat">${det}/${ev.rows.length}</div><div style="margin-top:6px">${byType}</div></div><div class="card"><div class="label">Flags with no injected fault behind them</div><div class="stat">${ff.length}</div><div class="note small">${ff.slice(0, 4).map((q) => `${q.A.id} ${esc(q.s.sg.label)}: ${CHECKS[q.x.check]} at ${hms(q.x.t0)} (${esc(q.x.note)})`).join("<br>") || "None at these settings."}</div></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Asset</th><th>Signal</th><th>Injected fault</th><th>When</th><th>Checks</th></tr>${fRows}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("nt-asset").innerHTML = ASSETS.map((a, i) => `<option value="${i}">${esc(a.name)}</option>`).join("");
    document.getElementById("nt-asset").oninput = () => { document.getElementById("nt-signal").value = "0"; document.getElementById("nt-win").value = "day"; run(); };
    document.getElementById("nt-signal").oninput = () => { document.getElementById("nt-win").value = "day"; run(); };
    ["nt-day", "nt-gap", "nt-stuck", "nt-clock", "nt-win"].forEach((id) => (document.getElementById(id).oninput = run));
    run();
  });
})();
