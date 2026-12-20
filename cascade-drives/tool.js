/* Actuator fault detection test set (demo). Fifteen synthetic runs from four invented installations: truck steering
   gears (electric power steering, a linear drive on the steering linkage) and marine loading arm actuators. Each run is
   80 operating cycles (a steering manoeuvre or an arm move) sampled 40 times: commanded and measured position, output
   force, motor current and winding temperature. Current follows the ball-screw relation I = F*p/(2*pi*eta*i*Kt) + I0,
   temperature a first-order I^2*R thermal model. Traps are planted on purpose (load profile changes, cold starts, slow
   wear, a badly placed temperature sensor, different drivers, new installations with different mechanics, normal runs)
   and every real fault has a hand-marked start cycle. Two detection versions run as code on the same signals and a
   scorer counts faults caught, cycles to detection, false alarms and cycles run past a service limit, per installation.
   Every parameter is an invented placeholder, not product data. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const U = (r, a, b) => a + (b - a) * r();
  const N = 40, CYCLES = 80, CAL = 15;                                  // samples per cycle, cycles per run, commissioning window

  // ---------- actuator physics (real relations, invented parameters) ----------
  // motor current per motor for a linear force F on a ball screw: torque at the screw F*p/(2*pi*eta), divided by the gear ratio i and Kt
  const ampsFor = (F, P) => (F * P.p) / (2 * Math.PI * P.eta * P.i * P.Kt * P.motors);
  const forceFor = (I, P) => (I * 2 * Math.PI * P.eta * P.i * P.Kt * P.motors) / P.p;
  const fricC = (P, T) => P.Fc * (1 + 0.015 * Math.max(0, 20 - T));    // grease stiffens below 20 °C (placeholder)
  const fricB = (P, T) => P.b * (1 + 0.25 * Math.max(0, 20 - T));

  const INST = {
    T1: { name: "Truck T1", long: "Truck T1 steering gear · reference, detectors tuned here", fam: "steer", p: 0.01, eta: 0.9, i: 3, Kt: 0.15, motors: 1, R: 0.05, I0: 3, m: 1800, Fc: 900, b: 8000, Rth: 0.5, Cth: 3000, unit: "steering gear" },
    T2: { name: "Truck T2", long: "Truck T2 steering gear · new installation, dual motor, longer steering arm", fam: "steer", p: 0.01, eta: 0.9, i: 3, Kt: 0.15, motors: 2, R: 0.05, I0: 3, m: 2400, Fc: 1100, b: 9000, Rth: 0.5, Cth: 3000, unit: "steering gear", stroke: 0.85, force: 1.18 },
    M1: { name: "Arm M1", long: "Loading arm M1 actuator · reference, detectors tuned here", fam: "arm", p: 0.01, eta: 0.9, i: 4, Kt: 0.2, motors: 1, R: 0.08, I0: 2, m: 3000, Fc: 1200, b: 15000, Rth: 0.6, Cth: 1500, unit: "arm actuator" },
    M2: { name: "Arm M2", long: "Loading arm M2 actuator · new installation, heavier arm, gear ratio 5", fam: "arm", p: 0.01, eta: 0.9, i: 5, Kt: 0.2, motors: 1, R: 0.08, I0: 2, m: 3600, Fc: 1500, b: 15000, Rth: 0.6, Cth: 1500, unit: "arm actuator" },
  };
  const REF = { steer: INST.T1, arm: INST.M1 };
  const DRIVERS = {
    A: { label: "driver A", mix: [0.15, 0.45, 0.4], speed: 1, scrubTurn: 0.35, park: [60, 90], xlim: 0.1 },
    B: { label: "driver B", mix: [0.4, 0.4, 0.2], speed: 0.5, scrubTurn: 0.7, park: [80, 110], xlim: 0.12 },  // parks more, steers faster, turns while nearly stationary
  };

  // ---------- the 15 synthetic runs; fault.onset is the hand-marked cycle where the real fault starts ----------
  const RUNS = [
    { id: "S01", inst: "T1", trap: "Normal shift, unladen, driver A", axle: 6.5, driver: "A", amb: 18 },
    { id: "S02", inst: "T1", trap: "Load profile change: truck laden from cycle 41, front axle 6.5 t to 9 t", axle: 6.5, axle2: [41, 9], driver: "A", amb: 18 },
    { id: "S03", inst: "T1", trap: "Cold start at −15 °C, grease stiff until the gear warms up", axle: 6.5, driver: "A", amb: 5, start: -15 },
    { id: "S04", inst: "T1", trap: "Different driver: parks more, steers faster, turns while nearly stationary", axle: 6.5, driver: "B", amb: 18 },
    { id: "S05", inst: "T1", trap: "Slow wear: ball-screw friction rising 2.5 % per cycle", axle: 6.5, driver: "A", amb: 18, fault: { kind: "wear", onset: 30, rate: 0.025, ok: ["fric", "current"], what: "friction +2.5 % per cycle" } },
    { id: "S06", inst: "T1", trap: "Ball nut damage: friction steps up 80 %", axle: 6.5, driver: "B", amb: 18, fault: { kind: "nut", onset: 52, rate: 0.8, ok: ["fric", "current"], what: "friction ×1.8 from this cycle" } },
    { id: "S07", inst: "T1", trap: "Badly placed sensor: temperature probe next to a heat source, gear itself fine", axle: 6.5, driver: "A", amb: 18, sensorHeat: 70 },
    { id: "S08", inst: "T2", trap: "Normal shift on a new installation with different mechanics", axle: 7.5, driver: "A", amb: 18 },
    { id: "S09", inst: "T2", trap: "Slow wear on the new installation", axle: 7.5, driver: "B", amb: 18, fault: { kind: "wear", onset: 35, rate: 0.025, ok: ["fric", "current"], what: "friction +2.5 % per cycle" } },
    { id: "M01", inst: "M1", trap: "Normal transfer, vessel class A", vessel: 18000, amb: 15 },
    { id: "M02", inst: "M1", trap: "Load profile change: larger vessel, arm more extended, higher holding force", vessel: 24000, amb: 15 },
    { id: "M03", inst: "M1", trap: "Loose mounting: backlash growing, position error rises", vessel: 18000, amb: 15, fault: { kind: "backlash", onset: 34, rate: 0.03, ok: ["pos"], what: "backlash +0.03 mm per cycle" } },
    { id: "M04", inst: "M1", trap: "Cooling loss in 24/7 duty: thermal resistance rising 8 % per cycle", vessel: 18000, amb: 25, hot: 55, fault: { kind: "cooling", onset: 25, rate: 0.08, ok: ["temp", "therm"], what: "thermal resistance +8 % per cycle" } },
    { id: "M05", inst: "M2", trap: "Normal transfer on a new installation with different mechanics", vessel: 21000, amb: 15 },
    { id: "M06", inst: "M2", trap: "Slow wear starting during commissioning on the new installation", vessel: 21000, amb: 15, fault: { kind: "wear", onset: 8, rate: 0.025, ok: ["fric", "current"], what: "friction +2.5 % per cycle" } },
  ];
  const LIMIT = { wear: "friction above 1.5 × new", nut: "any cycle with the damaged nut", backlash: "backlash above 1.2 mm", cooling: "winding above 90 °C" };

  // ---------- generator ----------
  function build(run, ri) {
    const P = INST[run.inst], r = rng(7300 + ri * 131), f = run.fault, cyc = [];
    let t = 0, T = run.start != null ? run.start : run.hot != null ? run.hot : run.amb, x = 0, sensorOff = 0;
    const env = (tt) => (run.start != null ? run.amb + (run.start - run.amb) * Math.exp(-tt / 900) : run.amb);
    for (let c = 1; c <= CYCLES; c++) {
      const m = f && c >= f.onset ? c - f.onset + 1 : 0;
      const fcMul = f && m && f.kind === "wear" ? 1 + f.rate * m : f && m && f.kind === "nut" ? 1 + f.rate : 1;
      const rth = P.Rth * (f && m && f.kind === "cooling" ? 1 + f.rate * m : 1), back = 0.15 + (f && m && f.kind === "backlash" ? f.rate * m : 0);
      // idle gap: exact first-order cooling towards the environment
      const gap = P.fam === "steer" ? U(r, 15, 45) : U(r, 15, 30);
      const Te = env(t + gap / 2); T = Te + (T - Te) * Math.exp(-gap / (rth * P.Cth)); t += gap;
      // the move
      let dx, Td, scrub, type;
      if (P.fam === "steer") {
        const D = DRIVERS[run.driver], u = r();
        type = u < D.mix[0] ? "park" : u < D.mix[0] + D.mix[1] ? "turn" : "correction";
        const [a, b2, ta, tb, sc] = type === "park" ? [D.park[0], D.park[1], 2.5, 3.5, 1] : type === "turn" ? [25, 50, 1.5, 2.5, D.scrubTurn] : [3, 10, 0.6, 1.0, 0.05];
        dx = U(r, a, b2) * (P.stroke || 1) / 1000; Td = U(r, ta, tb) * D.speed; scrub = sc;
      } else {
        type = r() < 0.7 ? "follow drift" : "reposition";
        dx = (type === "reposition" ? U(r, 60, 150) : U(r, 5, 25)) / 1000; Td = type === "reposition" ? U(r, 10, 20) : U(r, 8, 20); scrub = 0;
      }
      let dir = r() < 0.5 ? -1 : 1; if (Math.abs(x + dir * dx) > (P.fam === "steer" ? DRIVERS[run.driver].xlim : 0.4)) dir = -dir;
      const axle = run.axle2 && c >= run.axle2[0] ? run.axle2[1] : run.axle, x0 = x, s = [];
      const dt = Td / N;
      for (let k = 0; k < N; k++) {
        const tt = (k + 0.5) * dt, ph = Math.PI * tt / Td;
        const xc = x0 + dir * dx * (1 - Math.cos(ph)) / 2, v = dir * dx * Math.PI / (2 * Td) * Math.sin(ph), a = dir * dx * Math.PI * Math.PI / (2 * Td * Td) * Math.cos(ph);
        const sg = Math.sign(v) || dir;
        const Fext = P.fam === "steer" ? (sg * 2400 * axle * scrub * Math.tanh(Math.abs(v) / 0.005) + 60000 * xc) * (P.force || 1) : run.vessel + 8000 * xc + 900 * Math.sin(2 * Math.PI * (t + tt) / 9);
        const Ff = sg * (fricC(P, T) * fcMul + fricB(P, T) * Math.abs(v));
        const Ftot = Fext + Ff + P.m * a;
        const I = ampsFor(Ftot, P) + P.I0 * sg;
        const Te2 = env(t + tt); T += ((P.motors * I * I * P.R) - (T - Te2) / rth) / P.Cth * dt;
        if (run.sensorHeat) sensorOff = run.sensorHeat * (1 - Math.exp(-(t + tt) / 1500));
        const xm = xc - sg * back / 1000 * Math.tanh(Math.abs(Ftot) / 2000) + gauss(r) * 0.00002;
        s.push({ xc, xm, v, a, Fext, Ftot, Fm: Fext * (1 + gauss(r) * 0.01), I, Im: I + gauss(r) * 0.4, T, Tm: T + sensorOff + gauss(r) * 0.3 });
      }
      x = x0 + dir * dx; t += Td;
      // per-cycle features, all from measured signals
      const mov = s.filter((q) => Math.abs(q.v) > 0.2 * dx * Math.PI / (2 * Td));
      const R0 = REF[P.fam], kRef = forceFor(1, R0);
      const sgn = (q) => Math.sign(q.v);
      const y = mov.reduce((A, q) => A + sgn(q) * (q.Im - R0.I0 * sgn(q)) * kRef, 0) / mov.length;
      const xl = mov.reduce((A, q) => A + sgn(q) * (q.Fm + R0.m * q.a), 0) / mov.length;
      const vbar = mov.reduce((A, q) => A + Math.abs(q.v), 0) / mov.length;
      const Ipk = Math.max(...s.map((q) => Math.abs(q.Im))), Irms = Math.sqrt(s.reduce((A, q) => A + q.Im * q.Im, 0) / N);
      cyc.push({
        c, t, type, axle, Td, gap, dx, s, Ipk, Irms, Fpk: Math.max(...s.map((q) => Math.abs(q.Fm))), Tm: s[N - 1].Tm, Ttrue: s[N - 1].T, Tenv: env(t),
        perr: Math.max(...s.map((q) => Math.abs(q.xc - q.xm))) * 1000, y, xl, vbar, fricRef: y - xl,
        trueFc: fricC(P, T) * fcMul, fcMul, back, rth,
      });
    }
    return cyc;
  }
  const DATA = RUNS.map(build);

  // ---------- noise-free check: re-derive each hand mark from the hidden physical state ----------
  function oracle(ri) { const x = DATA[ri].find((q) => q.fcMul > 1 || q.back > 0.15 + 1e-9 || q.rth > INST[RUNS[ri].inst].Rth + 1e-9); return x ? x.c : null; }
  const MARK_AGREE = RUNS.filter((run, i) => (run.fault ? run.fault.onset : null) === oracle(i)).length;
  function pastLimit(run, q) {
    const f = run.fault; if (!f || q.c < f.onset) return false;
    if (f.kind === "wear") return q.fcMul > 1.5;
    if (f.kind === "nut") return true;
    if (f.kind === "backlash") return q.back > 1.2;
    return q.Ttrue > 90;
  }

  // ---------- detection versions (tuned on T1 and M1); each returns alarm events {c, sig, txt} ----------
  const V1 = { steer: { Ipk: 93, T: 75, perr: 1.0 }, arm: { Ipk: 57, T: 75, perr: 1.0 } };          // about 5 % above the highest value on normal reference runs
  const VERSIONS = {
    "Detector v1": { note: "fixed limits from the reference installations: peak motor current (93 A on steering gears, 57 A on arm actuators, about 5 % above normal reference runs), measured temperature 75 °C, position error 1.0 mm; alarms when a cycle crosses a limit and re-arms after 5 cycles back inside it" },
    "Detector v2": { note: `learns each installation in its first ${CAL} cycles (motor force against measured force and speed, and a thermal model of I²R heating), then runs CUSUM charts on the friction residual and the temperature residual, and alarms on position error above 0.6 mm for 3 cycles` },
  };
  function runV1(run, cyc) {
    const L = V1[INST[run.inst].fam], ev = [], out = {}, okRun = {};
    const chk = (q, sig, bad, txt) => {                                  // raises on crossing, re-arms after 5 cycles back inside the limit
      if (bad && !out[sig]) { ev.push({ c: q.c, sig, txt }); out[sig] = true; }
      okRun[sig] = bad ? 0 : (okRun[sig] || 0) + 1; if (okRun[sig] >= 5) out[sig] = false;
    };
    for (const q of cyc) {
      chk(q, "current", q.Ipk > L.Ipk, `peak current ${q.Ipk.toFixed(0)} A`);
      chk(q, "temp", q.Tm > L.T, `temperature ${q.Tm.toFixed(1)} °C`);
      chk(q, "pos", q.perr > L.perr, `position error ${q.perr.toFixed(2)} mm`);
    }
    return ev;
  }
  function solve3(A, b) {                                                // Gaussian elimination for the 3x3 least-squares system
    const M = A.map((row, i) => row.concat([b[i]]));
    for (let i = 0; i < 3; i++) {
      let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
      [M[i], M[p]] = [M[p], M[i]];
      for (let k = 0; k < 3; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; }
    }
    return M.map((row, i) => row[3] / row[i]);
  }
  function fitFriction(cal) {                                            // y = a*xl + d*vbar + c over the commissioning cycles
    const X = cal.map((q) => [q.xl, q.vbar, 1]), A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => X.reduce((s, x) => s + x[i] * x[j], 0)));
    const b = [0, 1, 2].map((i) => X.reduce((s, x, k) => s + x[i] * cal[k].y, 0));
    return solve3(A, b);
  }
  function runV2(run, cyc) {
    const P0 = REF[INST[run.inst].fam], ev = [], cal = cyc.slice(0, CAL);
    const [a, d, c0] = fitFriction(cal), res = (q) => q.y - (a * q.xl + d * q.vbar + c0);
    const sdF = Math.max(30, Math.sqrt(cal.reduce((s, q) => s + res(q) ** 2, 0) / (CAL - 3)));
    // thermal model with the reference parameters, driven by measured RMS current and environment temperature
    let Tp = cyc[0].Tm; const tr = [];
    cyc.forEach((q, i) => {
      if (i > 0) {
        const tau = P0.Rth * P0.Cth, Tss = q.Tenv + INST[run.inst].motors * q.Irms * q.Irms * P0.R * P0.Rth;
        Tp = q.Tenv + (Tp - q.Tenv) * Math.exp(-q.gap / tau); Tp = Tss + (Tp - Tss) * Math.exp(-q.Td / tau);
      }
      tr.push(q.Tm - Tp);
    });
    const bias = tr.slice(0, CAL).reduce((s, v) => s + v, 0) / CAL, sdT = Math.max(0.5, Math.sqrt(tr.slice(0, CAL).reduce((s, v) => s + (v - bias) ** 2, 0) / (CAL - 1)));
    let SF = 0, ST = 0, pe = 0, peOut = false, holdF = 0, holdT = 0;     // after an alarm the same chart stays quiet for 10 cycles
    cyc.forEach((q, i) => {
      pe = q.perr > 0.6 ? pe + 1 : 0;
      if (pe >= 3 && !peOut) ev.push({ c: q.c, sig: "pos", txt: `position error ${q.perr.toFixed(2)} mm for 3 cycles` });
      peOut = pe >= 3;
      if (i < CAL) return;
      SF = Math.max(0, SF + res(q) / sdF - 0.5);
      if (SF > 5 && q.c >= holdF) { holdF = q.c + 10; ev.push({ c: q.c, sig: "fric", txt: `friction residual +${res(q).toFixed(0)} N (CUSUM)` }); SF = 0; }
      ST = Math.max(0, ST + (tr[i] - bias) / sdT - 0.5);
      if (ST > 5 && q.c >= holdT) { holdT = q.c + 10; ev.push({ c: q.c, sig: "therm", txt: `temperature ${(tr[i] - bias).toFixed(1)} K above the thermal model (CUSUM)` }); ST = 0; }
    });
    q2fit[run.id] = { a, d, c0, sdF, sdT, res: cyc.map(res), tr: tr.map((v) => v - bias) };
    return ev;
  }
  const q2fit = {};
  const OUT = { "Detector v1": RUNS.map((run, i) => runV1(run, DATA[i])), "Detector v2": RUNS.map((run, i) => runV2(run, DATA[i])) };

  // ---------- scorer ----------
  const SIGNAL = { current: "current", temp: "temperature", pos: "position", fric: "friction", therm: "thermal" };
  function judge(ri, events) {
    const run = RUNS[ri], f = run.fault, cyc = DATA[ri];
    const evs = (events || []).filter((e) => e.c >= 1 && e.c <= CYCLES).sort((p, q) => p.c - q.c);
    const res = { fa: 0, faTxt: [], det: null, past: 0 };
    for (const e of evs) {
      if (res.det) break;
      if (!f || e.c < f.onset || !f.ok.includes(e.sig)) { res.fa++; res.faTxt.push(`c${e.c} ${SIGNAL[e.sig] || e.sig}`); continue; }
      res.det = e;
    }
    if (f) {
      const stop = res.det ? res.det.c : CYCLES + 1;
      res.past = cyc.filter((q) => q.c < stop && pastLimit(run, q)).length;
      if (res.det) { res.ttd = res.det.c - f.onset; res.ttdMin = (cyc[res.det.c - 1].t - cyc[f.onset - 1].t) / 60; }
    }
    return res;
  }
  function score(byRun) {
    const s = { per: [], inst: {} };
    for (const k of Object.keys(INST)) s.inst[k] = { probs: 0, hit: 0, ttd: [], min: [], fa: 0, cyc: 0, past: 0, runs: 0 };
    RUNS.forEach((run, ri) => {
      const j = judge(ri, byRun[run.id]), l = s.inst[run.inst];
      s.per.push(j); l.fa += j.fa; l.cyc += CYCLES; l.past += j.past; l.runs++;
      if (run.fault) { l.probs++; if (j.det) { l.hit++; l.ttd.push(j.ttd); l.min.push(j.ttdMin); } }
    });
    const L = Object.values(s.inst), mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
    const grp = (keys) => { const g = keys.map((k) => s.inst[k]); return { probs: g.reduce((a, l) => a + l.probs, 0), hit: g.reduce((a, l) => a + l.hit, 0), ttd: mean(g.flatMap((l) => l.ttd)), fa: g.reduce((a, l) => a + l.fa, 0), cyc: g.reduce((a, l) => a + l.cyc, 0), past: g.reduce((a, l) => a + l.past, 0) }; };
    Object.assign(s, { probs: L.reduce((a, l) => a + l.probs, 0), hit: L.reduce((a, l) => a + l.hit, 0), fa: L.reduce((a, l) => a + l.fa, 0), past: L.reduce((a, l) => a + l.past, 0), cyc: L.reduce((a, l) => a + l.cyc, 0), ttd: mean(L.flatMap((l) => l.ttd)), min: mean(L.flatMap((l) => l.min)) });
    s.tuned = grp(["T1", "M1"]); s.fresh = grp(["T2", "M2"]);
    return s;
  }
  const byRunOf = (name) => Object.fromEntries(RUNS.map((run, i) => [run.id, OUT[name][i]]));

  // ---------- charts ----------
  const SERIES = {
    Ipk: { label: "Peak motor current (A)", get: (q) => q.Ipk, lim: (run) => V1[INST[run.inst].fam].Ipk },
    T: { label: "Temperature (°C)", get: (q) => q.Tm, truth: (q) => q.Ttrue, lim: () => 75 },
    fric: { label: "Friction residual, v2 (N)", get: (q, run) => q2fit[run.id].res[q.c - 1] },
    therm: { label: "Thermal residual, v2 (K)", get: (q, run) => q2fit[run.id].tr[q.c - 1] },
    perr: { label: "Position error (mm)", get: (q) => q.perr, lim: () => 1.0 },
    F: { label: "Peak output force (kN)", get: (q) => q.Fpk / 1000 },
  };
  function runChart(ri, sk, cur, own) {
    const run = RUNS[ri], cyc = DATA[ri], S = SERIES[sk], W = 640, H = 240, x0 = 46, x1 = W - 10, y0 = 44, y1 = H - 24;
    const v = cyc.map((q) => S.get(q, run)), tv = S.truth ? cyc.map(S.truth) : [], lim = S.lim ? S.lim(run) : null;
    let lo = Math.min(...v, ...tv, lim == null ? Infinity : lim), hi = Math.max(...v, ...tv, lim == null ? -Infinity : lim); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const X = (c) => x0 + ((c - 1) / (CYCLES - 1)) * (x1 - x0), Y = (val) => y1 - ((val - lo) / (hi - lo)) * (y1 - y0);
    let g = "";
    for (let k = 0; k <= 4; k++) { const val = lo + ((hi - lo) * k) / 4; g += `<line x1="${x0}" x2="${x1}" y1="${Y(val)}" y2="${Y(val)}" stroke="#eeece6"/><text x="${x0 - 4}" y="${Y(val) + 3}" font-size="9" text-anchor="end" fill="#5d6170">${val.toFixed(hi - lo < 4 ? 2 : hi - lo < 40 ? 1 : 0)}</text>`; }
    g += `<rect x="${x0}" y="${y0}" width="${X(CAL + 0.5) - x0}" height="${y1 - y0}" fill="#f4f3ee"/><text x="${x0 + 3}" y="${y1 - 4}" font-size="9" fill="#5d6170">v2 commissioning</text>`;
    if (lim != null) g += `<line x1="${x0}" x2="${x1}" y1="${Y(lim)}" y2="${Y(lim)}" stroke="#8a5a00" stroke-dasharray="4 3"/>`;
    if (run.fault) g += `<line x1="${X(run.fault.onset)}" x2="${X(run.fault.onset)}" y1="${y0 - 6}" y2="${y1}" stroke="#1f7a4d" stroke-width="1.5" stroke-dasharray="4 2"/><text x="${X(run.fault.onset) + 3}" y="${y0 - 8}" font-size="9" fill="#1f7a4d">hand-marked start, cycle ${run.fault.onset}</text>`;
    if (tv.length) g += `<path d="${tv.map((val, i) => `${i ? "L" : "M"}${X(i + 1).toFixed(1)},${Y(val).toFixed(1)}`).join(" ")}" fill="none" stroke="#9aa3b5" stroke-dasharray="2 2"/>`;
    g += `<path d="${v.map((val, i) => `${i ? "L" : "M"}${X(i + 1).toFixed(1)},${Y(val).toFixed(1)}`).join(" ")}" fill="none" stroke="#2f5bea" stroke-width="1.5"/>`;
    const lanes = Object.keys(OUT).map((nm) => [nm, OUT[nm][ri]]).concat(own ? [["Yours", own[run.id] || []]] : []), col = ["#2f5bea", "#b3261e", "#1f7a4d"];
    lanes.forEach(([nm, evs], li) => {
      const y = 10 + li * 11;
      g += `<text x="2" y="${y + 3}" font-size="8.5" fill="${col[li]}">${esc(nm.replace("Detector ", ""))}</text>`;
      for (const e of evs) if (e.c >= 1 && e.c <= CYCLES) g += `<path d="M${X(e.c) - 3.5},${y - 3} L${X(e.c) + 3.5},${y - 3} L${X(e.c)},${y + 3} Z" fill="${col[li]}"><title>${esc(nm)}: cycle ${e.c} ${esc(SIGNAL[e.sig] || e.sig)}</title></path>`;
    });
    g += `<line x1="${X(cur)}" x2="${X(cur)}" y1="${y0}" y2="${y1}" stroke="#17181c" stroke-width=".8"/>`;
    g += `<text x="${x0}" y="${H - 6}" font-size="9" fill="#5d6170">cycle 1</text><text x="${x1}" y="${H - 6}" font-size="9" text-anchor="end" fill="#5d6170">cycle ${CYCLES} · ${(cyc[CYCLES - 1].t / 60).toFixed(0)} min</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(S.label)} per cycle">${g}</svg>`;
  }
  function cycleChart(ri, c) {
    const q = DATA[ri][c - 1], W = 320, H = 150, x0 = 8, x1 = W - 8, rows = [["Position (mm)", (s) => s.xm * 1000, (s) => s.xc * 1000, "#2f5bea"], ["Force (kN)", (s) => s.Fm / 1000, null, "#8a5a00"], ["Current (A)", (s) => s.Im, null, "#b3261e"]];
    let g = "";
    rows.forEach(([lab, f, fc, col], k) => {
      const yt = 6 + k * 48, yb = yt + 38, vals = q.s.map(f).concat(fc ? q.s.map(fc) : []), lo = Math.min(...vals), hi = Math.max(...vals) + 1e-9;
      const X = (i) => x0 + (i / (N - 1)) * (x1 - x0), Y = (v) => yb - ((v - lo) / (hi - lo)) * (yb - yt);
      if (fc) g += `<path d="${q.s.map((s, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(fc(s)).toFixed(1)}`).join(" ")}" fill="none" stroke="#9aa3b5" stroke-dasharray="2 2"/>`;
      g += `<path d="${q.s.map((s, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(f(s)).toFixed(1)}`).join(" ")}" fill="none" stroke="${col}" stroke-width="1.4"/>`;
      g += `<text x="${x0}" y="${yt + 8}" font-size="9" fill="#5d6170">${lab}: ${lo.toFixed(1)} to ${hi.toFixed(1)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Signals within cycle ${c}">${g}</svg>`;
  }
  function working(ri, c) {
    const run = RUNS[ri], P = INST[run.inst], q = DATA[ri][c - 1];
    const k = q.s.reduce((b, s, i) => (Math.abs(s.Ftot) > Math.abs(q.s[b].Ftot) ? i : b), 0), s = q.s[k];
    const Ts = (s.Ftot * P.p) / (2 * Math.PI * P.eta), Tm = Ts / P.i, I = Tm / (P.Kt * P.motors);
    const duty = q.Td / (q.Td + q.gap), Pcu = P.motors * q.Irms * q.Irms * P.R;
    return `<div class="small"><b>Cycle ${c}</b> · ${esc(q.type)}${P.fam === "steer" ? `, front axle ${q.axle} t` : ""} · stroke ${(q.dx * 1000).toFixed(0)} mm in ${q.Td.toFixed(1)} s after ${q.gap.toFixed(0)} s idle</div>
      <div class="small mono" style="margin-top:6px">peak force F = ${(s.Ftot / 1000).toFixed(2)} kN (load + friction + inertia)<br>screw torque F·p/(2π·η) = ${(s.Ftot).toFixed(0)} N × ${P.p * 1000} mm / (2π × ${P.eta}) = ${Ts.toFixed(1)} N·m<br>motor torque /i = ${Ts.toFixed(1)} / ${P.i} = ${Tm.toFixed(2)} N·m${P.motors > 1 ? `, shared by ${P.motors} motors` : ""}<br>current /Kt = ${Tm.toFixed(2)} / (${P.Kt} N·m/A${P.motors > 1 ? ` × ${P.motors}` : ""}) = ${I.toFixed(1)} A, plus ${P.I0} A no-load = ${(Math.abs(I) + P.I0).toFixed(1)} A per motor</div>
      <div class="small" style="margin-top:6px">RMS current ${q.Irms.toFixed(1)} A · copper loss I²R = ${Pcu.toFixed(0)} W while moving · duty cycle this cycle ${(duty * 100).toFixed(0)} % · winding ${q.Ttrue.toFixed(1)} °C true, ${q.Tm.toFixed(1)} °C measured</div>`;
  }

  // ---------- UI ----------
  let tab = "Detector v1", sel = 4, sig = "fric", cur = 30, custom = null;
  const KP = { ok: "good", hit: "good", late: "warn", miss: "bad", fa: "bad" };
  function verdict(ri, j) {
    const f = RUNS[ri].fault;
    if (!f) return j.fa ? { k: "fa", t: `${j.fa} false alarm${j.fa > 1 ? "s" : ""}: ${j.faTxt.slice(0, 3).join(", ")}${j.fa > 3 ? ", ..." : ""}` } : { k: "ok", t: "no alarm" };
    const extra = j.fa ? `; ${j.fa} false alarm${j.fa > 1 ? "s" : ""} before` : "";
    if (!j.det) return { k: "miss", t: `missed${j.past ? `, ${j.past} cycles past the service limit` : ""}${extra}` };
    return { k: j.past ? "late" : "hit", t: `${SIGNAL[j.det.sig]} at cycle ${j.det.c}, ${j.ttd} cycles after${j.past ? `, ${j.past} cycles past the service limit first` : ""}${extra}` };
  }
  function render() {
    $("cas-tabs").innerHTML = Object.keys(OUT).concat(["Paste my own"]).map((n) => `<button class="${n === tab ? "on" : ""}" data-t="${esc(n)}">${esc(n)}</button>`).join("");
    $("cas-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = b.getAttribute("data-t"); render(); }));
    $("cas-paste").style.display = tab === "Paste my own" ? "" : "none";
    const own = tab === "Paste my own" ? custom || {} : null, s = score(own || byRunOf(tab)), f1 = (v) => (isNaN(v) ? "n/a" : v.toFixed(1));
    const per100 = (g) => f1((100 * g.fa) / g.cyc);
    $("cas-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Real faults caught</div><div class="stat">${s.hit} / ${s.probs}</div><div class="small note">${s.past} cycles run past a service limit before an alarm</div></div>
      <div class="card"><div class="label">Time to detection</div><div class="stat">${f1(s.ttd)} <small>cycles, mean</small></div><div class="small note">${f1(s.min)} minutes from the hand-marked start, on catches</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat">${s.fa} <small>over ${s.cyc} cycles</small></div><div class="small note">on normal runs, before a fault starts, or on the wrong signal</div></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><thead><tr><th>Installations</th><th>Caught</th><th>Mean cycles to detect</th><th>False alarms per 100 cycles</th><th>Cycles past a service limit</th></tr></thead><tbody>
      <tr><td>Tuned on: Truck T1, Arm M1</td><td>${s.tuned.hit} / ${s.tuned.probs}</td><td>${f1(s.tuned.ttd)}</td><td>${per100(s.tuned)}</td><td>${s.tuned.past}</td></tr>
      <tr><td>Not tuned on: Truck T2, Arm M2</td><td>${s.fresh.hit} / ${s.fresh.probs}</td><td>${f1(s.fresh.ttd)}</td><td>${per100(s.fresh)}</td><td>${s.fresh.past}</td></tr></tbody></table></div>
      <div class="small note" style="margin-top:8px">${own ? "Your pasted alarms." : `${esc(tab)}: ${esc(VERSIONS[tab].note)}.`}</div>`;
    const names = Object.keys(OUT), scores = names.map((n) => score(byRunOf(n))).concat(own ? [s] : []);
    $("cas-head").innerHTML = `<tr><th>Run</th><th>Installation</th><th>Trap planted</th><th>Hand mark</th>${names.concat(own ? ["Yours"] : []).map((n) => `<th>${esc(n)}</th>`).join("")}</tr>`;
    $("cas-rows").innerHTML = RUNS.map((run, ri) => `<tr class="cas-row${ri === sel ? " cas-sel" : ""}" data-i="${ri}"><td class="mono">${run.id}</td><td>${INST[run.inst].name}</td><td>${esc(run.trap)}</td>
      <td>${run.fault ? `cycle ${run.fault.onset}: ${esc(run.fault.what)}` : "no fault"}</td>
      ${scores.map((sc) => { const v = verdict(ri, sc.per[ri]); return `<td><span class="pill ${KP[v.k]}">${v.k}</span> <span class="small">${esc(v.t)}</span></td>`; }).join("")}</tr>`).join("");
    document.querySelectorAll(".cas-row").forEach((tr) => (tr.onclick = () => { sel = +tr.getAttribute("data-i"); cur = RUNS[sel].fault ? Math.min(CYCLES, RUNS[sel].fault.onset + 10) : 30; render(); }));
    renderRun();
  }
  function renderRun() {
    const own = tab === "Paste my own" ? custom || {} : null, run = RUNS[sel];
    $("cas-sig").innerHTML = Object.entries(SERIES).map(([k, v]) => `<button class="${k === sig ? "on" : ""}" data-s="${k}">${esc(v.label.replace(/ \(.*\)/, ""))}</button>`).join("");
    $("cas-sig").querySelectorAll("button").forEach((b) => (b.onclick = () => { sig = b.getAttribute("data-s"); renderRun(); }));
    $("cas-title").innerHTML = `<b class="mono">${run.id}</b> · ${esc(INST[run.inst].long)} · ${esc(run.trap)}`;
    $("cas-cur").value = cur;
    $("cas-chart").innerHTML = runChart(sel, sig, cur, own);
    $("cas-cyc").innerHTML = cycleChart(sel, cur);
    $("cas-work").innerHTML = working(sel, cur);
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("cas-tabs")) return;
    custom = byRunOf("Detector v2");
    $("cas-ta").value = "{\n" + Object.entries(custom).map(([k, v]) => ` "${k}": ${JSON.stringify(v.map((e) => [e.c, e.sig]))}`).join(",\n") + "\n}";
    $("cas-check").textContent = `Hand marks agree with the generator's noise-free check on ${MARK_AGREE} of ${RUNS.length} runs.`;
    $("cas-cur").max = CYCLES; $("cas-cur").oninput = () => { cur = +$("cas-cur").value; renderRun(); };
    $("cas-go").onclick = () => {
      try {
        const o = JSON.parse($("cas-ta").value);
        if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("bad");
        custom = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (Array.isArray(v) ? v : []).map((e) => ({ c: +e[0], sig: String(e[1]) }))]));
        $("cas-msg").textContent = ""; render();
      } catch (e) { $("cas-msg").innerHTML = '<span class="pill bad">Not valid JSON of the form {"S05": [[41, "fric"]], "S01": []}</span>'; }
    };
    render();
  });
})();
