/* Battery and hydrogeneration log test set (demo). Ten invented voyage logs from 48 V electric sailing boats, each
   generated from a battery model (open-circuit voltage curve, internal resistance that rises in the cold, P = V·I with
   V = OCV − I·R, coulomb counting) and a propulsion model (power ∝ speed³ plus windage, hydrogeneration under sail).
   Faults are planted on purpose: charge estimate drift, regeneration logged as use, a stuck temperature sensor, a fouled
   propeller, a real motor fault, a clock reset and a display range that ignores current and wind; three logs are normal.
   Each log carries its true state, and every estimation or alert version is run on all logs and scored on faults
   caught, false alarms, range error, charge error and energy error. Boats, voyages and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1), f2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const median = (a) => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const std = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) * (x - m)))); };

  // ---------- 48 V pack model (synthetic: 13 lithium-ion cells in series) ----------
  const OCV_CELL = [3.30, 3.50, 3.58, 3.63, 3.68, 3.73, 3.80, 3.88, 3.96, 4.06, 4.15]; // cell open-circuit volts at 0, 10, ..., 100 % charge
  const CELLS = 13, V_CUT = 43.5, RESERVE = 0.10; // the drive stops at 43.5 V under load (about 3.35 V a cell) or at a 10 % charge reserve
  const ocv = (s) => { const x = Math.min(1, Math.max(0, s)) * 10, k = Math.min(9, Math.floor(x)); return CELLS * (OCV_CELL[k] + (OCV_CELL[k + 1] - OCV_CELL[k]) * (x - k)); };
  const socFromOcv = (v) => { const c = v / CELLS; if (c <= OCV_CELL[0]) return 0; if (c >= OCV_CELL[10]) return 1; let k = 0; while (c > OCV_CELL[k + 1]) k++; return (k + (c - OCV_CELL[k]) / (OCV_CELL[k + 1] - OCV_CELL[k])) / 10; };
  const rInt = (b, T) => b.r25 * (1 + 0.03 * Math.max(0, 25 - T)); // internal resistance rises 3 % per °C below 25 °C (synthetic)
  // Battery current for a battery power P: P = V·I and V = OCV − I·R, so R·I² − OCV·I + P = 0; take the smaller root. P < 0 (charging) gives I < 0.
  const current = (P, E, R) => { const d = E * E - 4 * R * P; return d < 0 ? NaN : (E - Math.sqrt(d)) / (2 * R); };
  const BOATS = {
    K36: { name: "Kelpwing 36", kind: "monohull, one motor", ah: 200, r25: 0.010, a: 24, b: 0.35, hg: 2.55, rpk: 250, motors: 1 },
    B42: { name: "Brisvola 42", kind: "catamaran, two motors", ah: 400, r25: 0.006, a: 40, b: 0.60, hg: 5.0, rpk: 240, motors: 2 },
    T9: { name: "Tidemoor 9", kind: "commercial work launch", ah: 300, r25: 0.008, a: 30, b: 0.40, hg: 3.0, rpk: 260, motors: 1 },
  };
  // Battery power to hold speed v (kn) through the water with a head wind component w (kn): hull term a·v³ plus windage b·(v+w)|v+w|·v. Watts.
  const propPower = (b, v, w) => b.a * v * v * v + b.b * (v + w) * Math.abs(v + w) * v;
  const regenPower = (b, v) => -b.hg * Math.max(0, v - 3) * v * v; // hydrogeneration under sail, negative = into the battery
  const packKwh = (b) => { let e = 0; for (let k = 0; k < 1000; k++) e += ocv((k + 0.5) / 1000) * b.ah / 1000; return e / 1000; };
  // Range at constant battery power P and speed over ground sog: step the charge down 0.1 % at a time, time = Ah / I, until the reserve or the voltage cut-off.
  function range(b, s0, T, P, sog) {
    if (!(P > 0) || !(sog > 0) || !(s0 > RESERVE)) return { nm: 0, h: 0, stop: "nothing usable" };
    const R = rInt(b, T), dS = 0.001, steps = Math.floor((s0 - RESERVE) / dS + 1e-9); let s = s0, h = 0, stop = "10 % reserve";
    for (let k = 0; k < steps; k++) {
      const E = ocv(s - dS / 2), I = current(P, E, R);
      if (!(I > 0) || E - I * R < V_CUT) { stop = "43.5 V cut-off under load"; break; }
      h += b.ah * dS / I; s -= dS;
    }
    return { nm: h * sog, h, stop, sEnd: s };
  }

  // ---------- log generator ----------
  const EPOCH = (y, mo, d, h, mi) => Date.UTC(y, mo - 1, d, h, mi) / 60000;
  const fmt = (m) => new Date(m * 60000).toISOString().slice(0, 16).replace("T", " ");
  const parseT = (s) => Date.parse(s.replace(" ", "T") + ":00Z") / 60000;
  const seg = (m, n, o) => Object.assign({ m, n, v: 0, c: 0, w: 0 }, o || {});
  function genLog(spec) {
    const b = BOATS[spec.boat], r = rng(spec.seed), rows = [], tru = [];
    let s = spec.s0, bms = spec.s0, T = spec.t0, M = spec.water, clock = spec.start, real = spec.start, k = 0;
    const amb = (m) => spec.amb ? spec.amb(m) : spec.water, dt = spec.dt, dh = dt / 60;
    let stuckVal = null, after = false, fault = null;
    for (const g of spec.segs) {
      if (g.m === "off") { real += g.n; clock = spec.resetAfterOff ? EPOCH(2000, 1, 1, 0, 0) : clock + g.n; T += (amb(real) - T) * (1 - Math.exp(-g.n / 120)); M += (amb(real) - M) * (1 - Math.exp(-g.n / 15)); after = true; continue; }
      for (let j = 0; j < g.n / dt; j++) {
        const A = amb(real); let P = 0, stw = 0, rpm = 0, extra = 0;
        if (g.m === "motor") { stw = g.foul ? 0.75 * g.v : g.v; P = propPower(b, g.v, g.w) * (g.foul ? 1.45 : g.fault ? 1.55 : 1); rpm = b.rpk * g.v; }
        else if (g.m === "regen") { stw = g.v + 0.25 * Math.sin(k / 9); P = regenPower(b, stw); rpm = 180 * stw; }
        else if (g.m === "sail") stw = g.v;
        else if (g.m === "shore") P = bms < g.target ? -1500 : 0;
        const E = ocv(s), R = rInt(b, T);
        let I = current(P, E, R) + (spec.parasitic || 0);
        if (g.fault) I += 10 * (j % 2 ? 1 : -1); // current ripple from the failing motor
        const V = E - I * R, Pt = V * I;
        const iLog0 = I - (spec.offset || 0) + gauss(r) * 0.2;
        const iLog = spec.unsigned ? Math.abs(iLog0) : iLog0;
        const sog = stw - g.c, stwLog = stw > 0 ? stw + gauss(r) * 0.05 : 0, sogLog = stw > 0 ? sog + gauss(r) * 0.05 : 0, vLog = V + gauss(r) * 0.02;
        if (spec.stuckAt === rows.length) stuckVal = f1(T);
        const btLog = stuckVal !== null ? stuckVal : f1(T);
        const row = { t: fmt(clock), mode: g.m, stw: +f2(stwLog), sog: +f2(sogLog), rpm: Math.round(rpm * (1 + (g.m === "motor" ? gauss(r) * 0.004 : 0))), i: +f1(iLog), v: +f2(vLog), soc: +f1(bms * 100), bt: +btLog, mt: +f1(M), rng: null };
        if (g.m === "motor") {
          const est = spec.dispStill ? range(b, bms, row.bt, propPower(b, row.stw, 0), row.stw) : range(b, bms, row.bt, row.v * row.i, row.sog);
          row.rng = +f1(est.nm);
        }
        if (g.flag && fault === null) fault = { type: g.flag, from: rows.length };
        if (after && spec.resetAfterOff && fault === null) fault = { type: "clock_reset", from: rows.length };
        rows.push(row);
        if (g.flag && fault && fault.type === g.flag) fault.to = rows.length - 1;
        tru.push({ s, T, I, V, P: Pt, stw, sog, c: g.c, w: g.w, mode: g.m });
        // advance the true state
        s -= I * dh / b.ah;
        bms -= (I - (spec.offset || 0)) * dh / b.ah; // the BMS counts coulombs with the same current sensor
        T += dt * ((A - T) / 120 + I * I * R * 0.00012 * 200 / b.ah);
        M += dt * (0.12 * Math.max(0, Pt) / 1000 / b.motors - (M - spec.water) / 15) + (g.fault ? 2.5 * dt : 0);
        clock += dt; real += dt; k++;
      }
    }
    if (spec.fault && !fault) fault = { type: spec.fault, from: 0 };
    if (spec.stuckAt != null) fault = { type: "stuck_temp", from: spec.stuckAt };
    return { rows, tru, fault, b };
  }

  const FAULTS = {
    soc_drift: "Charge estimate drifts after partial cycles",
    regen_as_use: "Regeneration logged as consumption",
    stuck_temp: "Battery temperature sensor stuck",
    fouling: "Fouled propeller (not a motor fault)",
    motor_fault: "Real motor fault",
    clock_reset: "Logger clock reset after battery disconnect",
    range_display: "Display range ignores current and wind",
  };
  // Three weeks of weekend trips, shore charging to 80 % by the BMS reading, never a full charge.
  function driftSegs() {
    const S = [];
    for (let d = 0; d < 21; d++) {
      const dow = d % 7;
      if (dow < 5) { S.push(seg("rest", 1440)); continue; }
      if (dow === 5) { S.push(seg("rest", 600), seg("motor", 50, { v: 4.5, c: 0.3, w: 5 }), seg("rest", 180), seg("motor", 50, { v: 4.5, c: -0.3, w: 3 }), seg("rest", 30), seg("shore", 300, { target: 0.8 }), seg("rest", 230)); continue; }
      if (d === 20) { S.push(seg("rest", 600), seg("motor", 40, { v: 4.5, c: 0.3, w: 4 }), seg("rest", 120), seg("motor", 40, { v: 4.5, c: -0.2, w: 4 })); continue; }
      S.push(seg("rest", 600), seg("motor", 40, { v: 4.5, c: 0.3, w: 4 }), seg("rest", 120), seg("motor", 40, { v: 4.5, c: -0.2, w: 4 }), seg("rest", 20), seg("shore", 300, { target: 0.8 }), seg("rest", 320));
    }
    return S;
  }
  const SPECS = [
    { id: "L1", boat: "K36", title: "Harbour run, calm", trap: "Normal voyage", seed: 11, start: EPOCH(2026, 6, 6, 9, 0), dt: 1, s0: 0.88, t0: 19, water: 17,
      segs: [seg("motor", 35, { v: 5, c: 0.2, w: 4 }), seg("sail", 80, { v: 3.5, c: 0.2 }), seg("motor", 30, { v: 4.5, c: -0.2, w: 2 })] },
    { id: "L2", boat: "B42", title: "Day passage with hydrogeneration", trap: "Normal voyage", seed: 12, start: EPOCH(2026, 6, 13, 8, 30), dt: 1, s0: 0.74, t0: 21.4, water: 21.4,
      segs: [seg("motor", 15, { v: 4.5, c: 0.3, w: 5 }), seg("regen", 200, { v: 7.4, c: -0.5 }), seg("motor", 25, { v: 5, c: 0.2, w: 6 })] },
    { id: "L3", boat: "K36", title: "Three weeks of weekend trips, no full charge", trap: "Charge drift", seed: 13, start: EPOCH(2026, 5, 4, 0, 0), dt: 10, s0: 0.86, t0: 15, water: 14,
      amb: (m) => 14 + 3 * Math.sin(2 * Math.PI * ((m / 60) % 24 - 9) / 24), offset: 0.05, parasitic: 0.05, fault: "soc_drift", segs: driftSegs() },
    { id: "L4", boat: "T9", title: "Sail home, current logged without its sign", trap: "Regeneration as use", seed: 14, start: EPOCH(2026, 7, 2, 13, 0), dt: 1, s0: 0.62, t0: 22, water: 19, unsigned: true,
      segs: [seg("motor", 15, { v: 5, c: 0, w: 6 }), seg("regen", 130, { v: 6.8, c: -0.4, flag: "regen_as_use" }), seg("motor", 20, { v: 5, c: 0, w: 8 })] },
    { id: "L5", boat: "K36", title: "Cold spring delivery out of a heated shed", trap: "Stuck sensor", seed: 15, start: EPOCH(2026, 4, 18, 7, 0), dt: 1, s0: 0.95, t0: 19, water: 4, stuckAt: 12,
      segs: [seg("motor", 150, { v: 4.5, c: 0.4, w: 8 })] },
    { id: "L6", boat: "B42", title: "Line caught on a propeller", trap: "Fouling spike", seed: 16, start: EPOCH(2026, 8, 9, 10, 0), dt: 1, s0: 0.9, t0: 23, water: 20,
      segs: [seg("motor", 30, { v: 5.5, c: 0.3, w: 5 }), seg("motor", 20, { v: 5.5, c: 0.3, w: 5, foul: true, flag: "fouling" }), seg("motor", 40, { v: 5.5, c: 0.3, w: 5 })] },
    { id: "L7", boat: "T9", title: "Motor overheating with current ripple", trap: "Real motor fault", seed: 17, start: EPOCH(2026, 8, 21, 15, 0), dt: 1, s0: 0.85, t0: 21, water: 18,
      segs: [seg("motor", 40, { v: 5, c: 0, w: 4 }), seg("motor", 15, { v: 5, c: 0, w: 4, fault: true, flag: "motor_fault" }), seg("motor", 35, { v: 3.5, c: 0, w: 4 })] },
    { id: "L8", boat: "K36", title: "Night at anchor, battery switch off", trap: "Clock reset", seed: 18, start: EPOCH(2026, 7, 17, 17, 0), dt: 1, s0: 0.7, t0: 20, water: 18, resetAfterOff: true,
      segs: [seg("motor", 45, { v: 5, c: 0.2, w: 6 }), seg("rest", 60), seg("off", 560), seg("rest", 30), seg("motor", 50, { v: 4.5, c: -0.3, w: 4 })] },
    { id: "L9", boat: "B42", title: "Against the tide and the wind", trap: "Range ignores conditions", seed: 19, start: EPOCH(2026, 9, 5, 6, 0), dt: 1, s0: 0.95, t0: 18, water: 17, dispStill: true,
      segs: [seg("motor", 10, { v: 5, c: 0.5, w: 6 }), seg("motor", 70, { v: 5.5, c: 2.0, w: 16, flag: "range_display" })] },
    { id: "L10", boat: "T9", title: "Commercial shuttle, four legs", trap: "Normal voyage", seed: 20, start: EPOCH(2026, 6, 24, 7, 30), dt: 1, s0: 0.9, t0: 18, water: 16,
      segs: [seg("motor", 18, { v: 6, c: 0.6, w: 5 }), seg("rest", 25), seg("motor", 20, { v: 5, c: -0.6, w: 3 }), seg("rest", 25), seg("motor", 15, { v: 4, c: 0.5, w: 4 }), seg("rest", 20), seg("motor", 22, { v: 6.2, c: -0.4, w: 6 })] },
  ];

  // Build every log and its true state at the check point (the last motoring sample).
  const LOGS = SPECS.map((sp) => {
    const g = genLog(sp), rows = g.rows, tru = g.tru;
    let chk = rows.length - 1; while (rows[chk].mode !== "motor") chk--;
    const t = tru[chk], dh = sp.dt / 60;
    let used = 0, regen = 0; tru.forEach((x) => { const e = x.P * dh / 1000; if (e > 0) used += e; else if (x.mode === "regen") regen -= e; else used += e; });
    const gold = { chk, s: t.s, T: t.T, P: t.P, sog: t.sog, c: t.c, w: t.w, stw: t.stw, cRate: t.I / g.b.ah, energy: used - regen, used, regen, rng: range(g.b, t.s, t.T, t.P, t.sog) };
    return Object.assign({}, sp, { rows, tru, fault: g.fault, gold, b: g.b });
  });

  // ---------- estimation and alert versions (they see only the logged columns) ----------
  const VERSIONS = {
    "Monitor v1": { clock: false, sign: false, drift: false, stuck: false, spike: "motor", rangeModel: "still", note: "Trusts the BMS charge, integrates logged current over logged time, calls any current spike at steady rpm a motor fault, range from the still-water power curve." },
    "Monitor v2": { clock: true, sign: true, drift: true, stuck: true, spike: "classify", rangeModel: "measured", note: "Adds a rest-voltage check on the charge estimate, a sign check on current, a stuck-sensor check (any 45 identical readings in a row), a clock check, tells fouling from a motor fault, and computes range from measured power and speed over ground." },
  };
  function runVersion(ver, L) {
    const b = L.b, R = L.rows, n = R.length, alerts = [];
    const add = (type, i, why) => { if (!alerts.some((a) => a.type === type)) alerts.push({ type, i, why }); };
    const mins = R.map((r) => parseT(r.t)), d = mins.map((m, i) => (i ? m - mins[i - 1] : NaN));
    const med = median(d.filter((x) => x > 0));
    if (ver.clock) for (let i = 1; i < n; i++) if (d[i] <= 0 || d[i] > 43200) { add("clock_reset", i, `Time stamp jumps from ${R[i - 1].t} to ${R[i].t}.`); break; }
    const charging = (r) => r.i > 0.5 && r.v > ocv(r.soc / 100) + 0.05; // discharge current with a voltage above open-circuit is impossible
    if (ver.sign) { const idx = R.map((r, i) => (charging(r) ? i : -1)).filter((i) => i >= 0); if (idx.length >= 5) add("regen_as_use", idx[0], `${idx.length} samples log positive (discharge) current while the pack voltage sits above its open-circuit value, which only happens while charging.`); }
    let anchor = null;
    if (ver.drift) {
      for (let i = 0; i < n;) {
        if (Math.abs(R[i].i) >= 0.5) { i++; continue; }
        let j = i; while (j + 1 < n && Math.abs(R[j + 1].i) < 0.5) j++;
        if ((j - i + 1) * med >= 60) {
          const sO = socFromOcv(R[j].v), diff = R[j].soc / 100 - sO;
          if (Math.abs(diff) > 0.05) { add("soc_drift", j, `After ${Math.round((j - i + 1) * med)} min at rest the pack reads ${f2(R[j].v)} V, which is ${f1(sO * 100)} % on the open-circuit curve, but the BMS says ${f1(R[j].soc)} %.`); anchor = { j, sO, bms: R[j].soc / 100 }; }
        }
        i = j + 1;
      }
    }
    if (ver.stuck) for (let i = 0, j; i < n; i = j + 1) { j = i; while (j + 1 < n && R[j + 1].bt === R[i].bt) j++; if (j - i + 1 >= 45) { add("stuck_temp", i, `Battery temperature reads ${f1(R[i].bt)} °C for ${j - i + 1} samples in a row.`); break; } }
    // current spikes at steady rpm, judged against the previous 15 motoring samples
    const mot = R.map((r, i) => (r.mode === "motor" ? i : -1)).filter((i) => i >= 0);
    const base = (p) => { const w = mot.slice(p - 15, p).map((i) => R[i]); return { I: median(w.map((r) => r.i)), rpm: median(w.map((r) => r.rpm)), stw: median(w.map((r) => r.stw)) }; };
    const spikeAt = (p) => { const q = base(p), r = R[mot[p]]; return r.i > 1.3 * q.I && Math.abs(r.rpm - q.rpm) < 0.05 * q.rpm; };
    for (let p = 15; p + 2 < mot.length; p++) {
      if (!(spikeAt(p) && spikeAt(p + 1) && spikeAt(p + 2))) continue;
      const q = base(p), i0 = mot[p], w = mot.slice(p, p + 5).map((i) => R[i]);
      if (ver.spike === "motor") add("motor_fault", i0, `Current ${f1(R[i0].i)} A against ${f1(q.I)} A at the same rpm.`);
      else {
        const ripple = std(w.map((r) => r.i)), slope = (w[w.length - 1].mt - w[0].mt) / ((w.length - 1) * med), ratio = mean(w.map((r) => r.stw)) / q.stw;
        if (ripple > 6 || slope > 1) add("motor_fault", i0, `Current ${f1(R[i0].i)} A against ${f1(q.I)} A at the same rpm, ripple ${f1(ripple)} A, motor temperature rising ${f1(slope)} °C/min.`);
        else if (ratio < 0.9) add("fouling", i0, `Current ${f1(R[i0].i)} A against ${f1(q.I)} A at the same rpm while speed through water fell to ${Math.round(ratio * 100)} %: extra drag on the propeller, motor temperature steady.`);
        else add("motor_fault", i0, `Current spike with no drop in speed and no ripple.`);
      }
      break;
    }
    // estimates at the check point
    const chk = L.gold.chk, rc = R[chk];
    const soc = anchor ? anchor.sO + (rc.soc / 100 - anchor.bms) : rc.soc / 100;
    const win = mot.filter((i) => i <= chk).slice(-10).map((i) => R[i]);
    let est;
    if (ver.rangeModel === "still") { const v = mean(win.map((r) => r.stw)); est = range(b, soc, rc.bt, propPower(b, v, 0), v); }
    else est = range(b, soc, rc.bt, mean(win.map((r) => r.v * r.i)), mean(win.map((r) => r.sog)));
    let e = 0;
    for (let i = 0; i < n; i++) {
      const r = R[i], cur = ver.sign && alerts.some((a) => a.type === "regen_as_use") && r.mode === "regen" ? -Math.abs(r.i) : r.i; // once flagged, current in hydrogeneration mode is charging
      const dt = ver.clock ? (d[i] > 0 && d[i] <= 3 * med ? d[i] : med) : (i ? d[i] : med);
      e += r.v * cur * dt / 60 / 1000;
    }
    return { alerts, soc_pct: +(soc * 100).toFixed(1), range_nm: +est.nm.toFixed(1), energy_kwh: +e.toFixed(2) };
  }

  // ---------- scoring ----------
  function score(out) {
    const per = LOGS.map((L) => {
      const o = out[L.id] || {}, g = L.fault ? L.fault.type : null, types = [...new Set((o.alerts || []).map((a) => (typeof a === "string" ? a : a.type)))];
      const caught = !!g && types.includes(g), fa = types.filter((t) => t !== g);
      const rErr = Math.abs((+o.range_nm || 0) - L.gold.rng.nm), sErr = Math.abs((+o.soc_pct || 0) - L.gold.s * 100), eErr = Math.abs((+o.energy_kwh || 0) - L.gold.energy);
      return { L, g, types, caught, fa, rErr, rPct: 100 * rErr / L.gold.rng.nm, sErr, eErr, o };
    });
    const nF = per.filter((p) => p.g).length;
    return { per, nF, caught: per.filter((p) => p.caught).length, fa: per.reduce((s, p) => s + p.fa.length, 0), faNormal: per.filter((p) => !p.g).reduce((s, p) => s + p.fa.length, 0),
      wrongType: per.filter((p) => p.g && !p.caught && p.fa.length).length, rMean: mean(per.map((p) => p.rErr)), rPct: mean(per.map((p) => p.rPct)), rWorst: per.reduce((a, p) => (p.rErr > a.rErr ? p : a)),
      sMean: mean(per.map((p) => p.sErr)), eBad: per.filter((p) => p.eErr > 0.25).length };
  }
  const OUTS = {}; for (const [k, v] of Object.entries(VERSIONS)) { OUTS[k] = {}; LOGS.forEach((L) => (OUTS[k][L.id] = runVersion(v, L))); }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  let cur = "Monitor v1", sel = 0;
  const label = (t) => FAULTS[t] || t;
  function renderSummary() {
    const S = score(OUTS[cur]);
    const stat = (big, small) => `<div class="card stat">${big}<small>${small}</small></div>`;
    $("ocv-sum").innerHTML = stat(`${S.caught} / ${S.nF}`, `planted faults caught${S.wrongType ? ` · ${S.wrongType} given the wrong fault type` : ""}`) +
      stat(`${S.fa}`, `false alarms (${S.faNormal} on the ${LOGS.filter((L) => !L.fault).length} normal voyages)`) +
      stat(`${f1(S.rMean)} nm`, `mean range error at the check point (${Math.round(S.rPct)} % of the true range on average) · worst ${S.rWorst.L.id} (${f1(S.rWorst.rErr)} nm) · charge error ${f1(S.sMean)} points · energy off by more than 0.25 kWh on ${S.eBad} of ${LOGS.length} logs`);
    $("ocv-tbl").innerHTML = `<table><tr><th>Log</th><th>Boat</th><th>Planted</th><th>Alerts raised</th><th>Verdict</th><th>Range nm (true)</th><th>Charge % (true)</th><th>Net kWh (true)</th></tr>${S.per.map((p, i) => {
      const verdict = p.g ? (p.caught ? '<span class="pill good">caught</span>' : p.fa.length ? '<span class="pill bad">wrong type</span>' : '<span class="pill bad">missed</span>') : (p.fa.length ? '<span class="pill bad">false alarm</span>' : '<span class="pill good">quiet</span>');
      return `<tr class="ocv-row${i === sel ? " ocv-sel" : ""}" data-i="${i}"><td><b>${p.L.id}</b> ${esc(p.L.title)}</td><td class="small">${p.L.b.name}</td><td class="small">${p.g ? esc(label(p.g)) : "nothing"}</td><td class="small">${p.types.length ? p.types.map((t) => `<span class="pill ${t === p.g ? "good" : "bad"}">${esc(t)}</span>`).join(" ") : "none"}</td><td>${verdict}${p.g && p.caught && p.fa.length ? ' <span class="pill bad">+false alarm</span>' : ""}</td>
        <td class="mono small">${f1(+p.o.range_nm || 0)} <span class="note">(${f1(p.L.gold.rng.nm)})</span></td><td class="mono small">${f1(+p.o.soc_pct || 0)} <span class="note">(${f1(p.L.gold.s * 100)})</span></td><td class="mono small">${Math.abs(+p.o.energy_kwh) > 999 ? (+p.o.energy_kwh).toExponential(1) : f2(+p.o.energy_kwh || 0)} <span class="note">(${f2(p.L.gold.energy)})</span></td></tr>`;
    }).join("")}</table>`;
    document.querySelectorAll("#ocv-tbl .ocv-row").forEach((tr) => (tr.onclick = () => { sel = +tr.dataset.i; $("ocv-log").value = sel; renderAll(); }));
  }
  function chart(L, alerts) {
    const R = L.rows, n = R.length, W = 900, H = 230, pl = 46, pr = 46, pt = 14, pb = 26;
    const iMin = Math.min(0, ...R.map((r) => r.i)), iMax = Math.max(...R.map((r) => r.i)) * 1.08;
    const x = (i) => pl + (W - pl - pr) * i / Math.max(1, n - 1), yI = (v) => pt + (H - pt - pb) * (1 - (v - iMin) / (iMax - iMin)), yS = (v) => pt + (H - pt - pb) * (1 - v / 100);
    const step = Math.max(1, Math.floor(n / 900)), pts = (f) => R.map((r, i) => (i % step ? "" : `${x(i).toFixed(1)},${f(r, i).toFixed(1)}`)).filter(Boolean).join(" ");
    const shade = L.fault ? `<rect x="${x(L.fault.from)}" y="${pt}" width="${Math.max(2, x(L.fault.to != null ? L.fault.to : n - 1) - x(L.fault.from))}" height="${H - pt - pb}" style="fill:var(--warn-soft)"/>` : "";
    const marks = alerts.map((a) => `<line x1="${x(a.i)}" x2="${x(a.i)}" y1="${pt}" y2="${H - pb}" style="stroke:var(--bad);stroke-width:1.5;stroke-dasharray:3 3"/><text x="${x(a.i) + 3}" y="${pt + 10}" font-size="11" style="fill:var(--bad)">${esc(a.type)}</text>`).join("");
    const ticks = [0, 25, 50, 75, 100].map((v) => `<text x="${W - pr + 4}" y="${yS(v) + 4}" font-size="10" style="fill:var(--muted)">${v}%</text>`).join("") + [iMin, 0, iMax / 2, iMax].map((v) => `<text x="4" y="${yI(v) + 4}" font-size="10" style="fill:var(--muted)">${Math.round(v)} A</text>`).join("");
    const tl = `<text x="${pl}" y="${H - 6}" font-size="10" style="fill:var(--muted)">${esc(R[0].t)}</text><text x="${W - pr}" y="${H - 6}" font-size="10" text-anchor="end" style="fill:var(--muted)">${esc(R[n - 1].t)} (logged clock)</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Current and state of charge over the log">${shade}<line x1="${pl}" x2="${W - pr}" y1="${yI(0)}" y2="${yI(0)}" style="stroke:var(--line)"/>
      <polyline fill="none" style="stroke:#9aa3b5;stroke-width:1" points="${pts((r) => yI(r.i))}"/>
      <polyline fill="none" style="stroke:var(--good);stroke-width:2" points="${pts((r, i) => yS(L.tru[i].s * 100))}"/>
      <polyline fill="none" style="stroke:var(--accent);stroke-width:2;stroke-dasharray:6 4" points="${pts((r) => yS(r.soc))}"/>${marks}${ticks}${tl}</svg>
      <div class="small note">Grey: logged current (A, discharge positive). Green: true state of charge. Blue dashed: BMS state of charge in the log. Amber: where the fault is planted. Red dashed: first alert from ${esc(cur)}.</div>`;
  }
  function rvs(L) {
    const g = L.gold, b = L.b, W = 900, H = 200, pl = 46, pr = 20, pt = 12, pb = 26, vs = [];
    for (let v = Math.max(2, g.c + 0.5); v <= 8.001; v += 0.1) vs.push(+v.toFixed(1));
    const tr = vs.map((v) => range(b, g.s, g.T, propPower(b, v, g.w), v - g.c).nm), still = vs.map((v) => range(b, g.s, g.T, propPower(b, v, 0), v).nm);
    const best = tr.reduce((bi, y, i) => (y > tr[bi] ? i : bi), 0), yMax = Math.max(...tr, ...still) * 1.1 || 1;
    const x = (v) => pl + (W - pl - pr) * (v - vs[0]) / (vs[vs.length - 1] - vs[0]), y = (r) => pt + (H - pt - pb) * (1 - r / yMax);
    const line = (a, st) => `<polyline fill="none" style="${st}" points="${vs.map((v, i) => `${x(v).toFixed(1)},${y(a[i]).toFixed(1)}`).join(" ")}"/>`;
    const now = range(b, g.s, g.T, propPower(b, g.stw, g.w), g.stw - g.c).nm, nowStill = range(b, g.s, g.T, propPower(b, g.stw, 0), g.stw).nm;
    return `<div class="card"><div class="label">Range against speed at ${L.id}'s check point (true charge ${f1(g.s * 100)} %, battery ${f1(g.T)} °C)</div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Range against speed through water">${line(still, "stroke:#9aa3b5;stroke-width:2;stroke-dasharray:6 4")}${line(tr, "stroke:var(--accent);stroke-width:2.5")}
      <line x1="${x(vs[best])}" x2="${x(vs[best])}" y1="${pt}" y2="${H - pb}" style="stroke:var(--good);stroke-dasharray:3 3"/>
      ${g.stw >= vs[0] ? `<circle cx="${x(g.stw)}" cy="${y(now)}" r="4.5" style="fill:var(--bad)"/>` : ""}
      ${[vs[0], 4, 5, 6, 7, 8].filter((v) => v >= vs[0]).map((v) => `<text x="${x(v)}" y="${H - 8}" font-size="10" text-anchor="middle" style="fill:var(--muted)">${v} kn</text>`).join("")}
      <text x="4" y="${pt + 10}" font-size="10" style="fill:var(--muted)">${Math.round(yMax)} nm</text></svg>
      <div class="small">${g.c >= 0 ? "Head" : "Fair"} current ${f1(Math.abs(g.c))} kn, ${g.w >= 0 ? "head" : "following"} wind ${f1(Math.abs(g.w))} kn. Blue: range over the ground with these conditions. Grey dashed: what a still-water estimate claims. At the logged ${f1(g.stw)} kn the boat can cover <b>${f1(now)} nm</b> (still water would say ${f1(nowStill)} nm); ${best === 0 ? `with no head current to fight, slower always goes further in this model (it has no house load), down to the ${f1(vs[0])} kn shown.` : `the best speed through water here is <b>${f1(vs[best])} kn</b> for ${f1(tr[best])} nm.`}</div></div>`;
  }
  function renderLog() {
    const L = LOGS[sel], o = OUTS[cur][L.id], g = L.gold, alerts = (o.alerts || []).map((a) => (typeof a === "string" ? { type: a, i: g.chk, why: "from pasted output" } : a));
    $("ocv-chart").innerHTML = `<div class="card">${chart(L, alerts)}</div>`;
    $("ocv-gold").innerHTML = `<div class="card"><div class="label">True state (from the generator)</div><div class="small">
      <b>${esc(L.b.name)}</b>, ${esc(L.b.kind)}, 48 V pack of ${L.b.ah} Ah (${f1(packKwh(L.b))} kWh). ${L.rows.length} samples every ${L.dt} min.<br>
      Planted: <b>${L.fault ? esc(label(L.fault.type)) : "nothing, this log should raise no alert"}</b>${L.fault ? ` from sample ${L.fault.from} (${esc(L.rows[L.fault.from].t)})` : ""}.<br>
      At the check point (${esc(L.rows[g.chk].t)}): true charge <b>${f1(g.s * 100)} %</b> (BMS says ${f1(L.rows[g.chk].soc)} %), battery ${f1(g.T)} °C (logged ${f1(L.rows[g.chk].bt)} °C), drawing ${f2(g.P / 1000)} kW at ${f2(g.cRate)} C, ${f1(g.sog)} kn over the ground.<br>
      True range to the ${esc(g.rng.stop)}: <b>${f1(g.rng.nm)} nm</b> (${f2(g.rng.h)} h). Display showed ${L.rows[g.chk].rng} nm.<br>
      Energy over the log: ${f2(g.used)} kWh drawn, ${f2(g.regen)} kWh regenerated, net <b>${f2(g.energy)} kWh</b>.</div></div>`;
    $("ocv-ver").innerHTML = `<div class="card"><div class="label">${esc(cur)} on ${L.id}</div><div class="small">${alerts.length ? alerts.map((a) => `<div style="margin:4px 0"><span class="pill ${L.fault && a.type === L.fault.type ? "good" : "bad"}">${esc(a.type)}</span> at sample ${a.i}: ${esc(a.why)}</div>`).join("") : '<div><span class="pill info">no alerts</span></div>'}
      <div style="margin-top:8px">Charge ${f1(+o.soc_pct || 0)} % (off by ${f1(Math.abs((+o.soc_pct || 0) - g.s * 100))} points) · range ${f1(+o.range_nm || 0)} nm (off by ${f1(Math.abs((+o.range_nm || 0) - g.rng.nm))} nm) · net energy ${Math.abs(+o.energy_kwh) > 999 ? (+o.energy_kwh).toExponential(2) : f2(+o.energy_kwh || 0)} kWh</div>
      ${VERSIONS[cur] ? `<div class="note" style="margin-top:6px">${esc(VERSIONS[cur].note)}</div>` : ""}</div></div>`;
    const local = L.fault && L.fault.from > 0, R = L.rows, c0 = local ? Math.max(0, L.fault.from - 4) : Math.max(0, g.chk - 9), idx = [];
    for (let i = c0; i < Math.min(R.length, c0 + 10); i++) idx.push(i);
    $("ocv-rows").innerHTML = `<div class="label">Logged rows ${local ? "around the planted fault" : "before the check point"}</div><table><tr><th>#</th><th>Time</th><th>Mode</th><th>STW kn</th><th>SOG kn</th><th>rpm</th><th>Current A</th><th>Pack V</th><th>BMS charge %</th><th>Battery °C</th><th>Motor °C</th><th>Range shown nm</th></tr>${idx.map((i) => { const r = R[i]; return `<tr${local && i >= L.fault.from && i <= (L.fault.to != null ? L.fault.to : R.length) ? ' class="ocv-hit"' : ""}><td class="mono small">${i}</td><td class="mono small">${esc(r.t)}</td><td class="small">${r.mode}</td><td class="mono small">${f2(r.stw)}</td><td class="mono small">${f2(r.sog)}</td><td class="mono small">${r.rpm}</td><td class="mono small">${f1(r.i)}</td><td class="mono small">${f2(r.v)}</td><td class="mono small">${f1(r.soc)}</td><td class="mono small">${f1(r.bt)}</td><td class="mono small">${f1(r.mt)}</td><td class="mono small">${r.rng === null ? "–" : r.rng}</td></tr>`; }).join("")}</table>`;
    $("ocv-rvs").innerHTML = rvs(L);
  }
  function renderTabs() { $("ocv-tabs").innerHTML = Object.keys(OUTS).map((k) => `<button class="${k === cur ? "on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join(""); document.querySelectorAll("#ocv-tabs button").forEach((bt) => (bt.onclick = () => { cur = bt.dataset.k; renderAll(); })); }
  function renderAll() { renderTabs(); renderSummary(); renderLog(); }
  window.addEventListener("DOMContentLoaded", () => {
    $("ocv-log").innerHTML = LOGS.map((L, i) => `<option value="${i}">${L.id} · ${esc(L.b.name)} · ${esc(L.title)}</option>`).join("");
    $("ocv-log").onchange = () => { sel = +$("ocv-log").value; renderAll(); };
    const sample = {}; LOGS.forEach((L) => { const o = OUTS["Monitor v2"][L.id]; sample[L.id] = { alerts: o.alerts.map((a) => a.type), soc_pct: o.soc_pct, range_nm: o.range_nm, energy_kwh: o.energy_kwh }; });
    $("ocv-ta").value = JSON.stringify(sample, null, 1);
    $("ocv-go").onclick = () => {
      try { const j = JSON.parse($("ocv-ta").value); if (!j || typeof j !== "object") throw new Error("Expected an object keyed by log id (L1 … L10)."); OUTS["My output"] = j; cur = "My output"; $("ocv-err").textContent = ""; renderAll(); }
      catch (e) { $("ocv-err").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    renderAll();
  });
})();
