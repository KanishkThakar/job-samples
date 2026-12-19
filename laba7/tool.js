/* Damper dyno run test set (demo). Twelve synthetic Scotch-Yoke PVP runs with force, displacement and temperature
   channels, problems planted on purpose, a marked answer per run (curve, fault, repeat or not), and a scorer that
   runs analysis builds on the raw traces and scores faults found, false alarms, repeat calls, gas force and how far
   each curve lands from the marked one. Dampers, setups and numbers are invented; tolerances are simplified
   placeholders, not a standard. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const FS = 500;                                  // samples per second on every channel
  const SPEEDS = [50, 100, 200, 400, 600, 800];    // PVP plan, peak velocity in mm/s at the entered stroke
  const CHECK_OF = 2;                              // the 200 mm/s step is run again at the end as a check step
  const ALPHA = 0.005;                             // synthetic oil model: damping falls 0.5% per °C above 25 °C
  // Simplified placeholder limits, not taken from any standard.
  const TOL = { pct: 0.05, n: 20, gas: 10, tare: 25, stroke: 2, drop: 0.05, gap: 0.12, ratio: 0.7, spike: 0.5, hot: 60 };
  const LABELS = { none: "No fault", heat_fade: "Heat fade", air_cavitation: "Air / cavitation", loadcell_offset: "Load cell offset", stroke_setting: "Stroke setting wrong", sign_flip: "Sign flip", encoder_noise: "Encoder noise" };
  const ORDER = ["sign_flip", "loadcell_offset", "stroke_setting", "encoder_noise", "air_cavitation", "heat_fade"];
  const REPEAT = { heat_fade: true, air_cavitation: true };

  // Damper: compression low-speed slope cL (N per mm/s) up to knee vK, then cH; rebound rL, rK, rH; gas force P0 (N) at mid-stroke plus kg N/mm.
  const D = (cL, vK, cH, rL, rK, rH, P0) => ({ cL, vK, cH, rL, rK, rH, P0, kg: 0.15 });
  const RUNS = [
    { id: "9001", setup: "Rear shock, invented enduro bike ‘Varn E3’, after a service at the invented Kelbrook Suspension", fault: "none", plant: "Nothing planted. A plain digressive rear shock.", d: D(2.2, 120, 0.7, 5, 120, 1.6, 160) },
    { id: "9002", setup: "Front damper, invented GT car ‘Torvane T4’", fault: "none", plant: "Nothing planted. A stiffer race damper with a low knee.", d: D(4, 90, 1.1, 7.5, 90, 2, 220) },
    { id: "9003", setup: "Rear shock, same type as 9001, run 12 cycles per speed with no cooling pause", fault: "heat_fade", plant: "Long run with little thermal mass: the oil heats up and damping falls 0.5% per °C, so the repeat of 200 mm/s at the end reads lower than the first.", d: D(2.2, 120, 0.7, 5, 120, 1.6, 160), o: { cycles: 12, Cth: 70 } },
    { id: "9004", setup: "Rally damper, invented ‘Quellin R2’, refilled without a vacuum bleed", fault: "air_cavitation", plant: "Trapped air: after each reversal the force builds only after about 7 mm of travel, at every speed. Peak forces look normal.", d: D(3, 110, 0.9, 6, 110, 1.8, 190), o: { air: { d: 7, minV: 0 } } },
    { id: "9005", setup: "Front damper, invented ‘Torvane T4’, gas charge set too low", fault: "air_cavitation", plant: "Cavitation: gas force only 35 N, and force lags about 5 mm after reversal at 600 and 800 mm/s only.", d: D(4, 90, 1.1, 7.5, 90, 2, 35), o: { air: { d: 5, minV: 600 } } },
    { id: "9006", setup: "Rear shock, invented trail bike ‘Halse 29’", fault: "loadcell_offset", plant: "Load cell offset of +140 N left from the last setup: the tare reading before mounting is not zero.", d: D(1.8, 130, 0.6, 4.2, 130, 1.3, 140), o: { offset: 140 } },
    { id: "9007", setup: "Front damper, invented hillclimb car ‘Brask H1’", fault: "stroke_setting", plant: "Stroke entered as 50 mm but the yoke was set to 40 mm, so every real peak velocity is 20% below the plan.", d: D(3.5, 100, 1, 6.5, 100, 1.9, 200), o: { stroke: 40 } },
    { id: "9008", setup: "Rear damper, invented GT car ‘Torvane T4’", fault: "sign_flip", plant: "Force channel sign flipped: compression reads negative and rebound positive.", d: D(3.2, 100, 1, 6.8, 100, 1.9, 210), o: { sign: -1 } },
    { id: "9009", setup: "Front damper, invented rally car ‘Quellin R2’", fault: "encoder_noise", plant: "Encoder glitches: single-sample jumps of 1 to 2 mm, more likely the faster the shaft moves.", d: D(3, 110, 0.9, 6, 110, 1.8, 190), o: { glitch: true } },
    { id: "9010", setup: "Rear shock with a hydraulic bump stop, invented ‘Varn E3’", fault: "none", plant: "Unusual but correct: extra force in the last 6 mm before full bump. Peaks are normal; the loop has a spike near full bump.", d: D(2.2, 120, 0.7, 5, 120, 1.6, 160), o: { hbs: { xb: 0.75, c: 6 } } },
    { id: "9011", setup: "Heave damper, invented prototype ‘Brask P9’", fault: "none", plant: "Unusual but correct: valved compression-heavy, so compression force is higher than rebound at every speed.", d: D(9, 80, 2.2, 4, 80, 1, 250) },
    { id: "9012", setup: "Rear shock tested hot on purpose, invented Kelbrook Suspension procedure", fault: "none", plant: "Unusual but correct: pre-warmed to 70 °C and held there. Forces are lower than cold, and steady.", d: D(2.2, 120, 0.7, 5, 120, 1.6, 160), o: { T0: 70 } },
  ];

  const fd = (d, v) => {
    const a = Math.abs(v);
    if (v >= 0) return a <= d.vK ? d.cL * a : d.cL * d.vK + d.cH * (a - d.vK);
    return -(a <= d.rK ? d.rL * a : d.rL * d.rK + d.rH * (a - d.rK));
  };
  const heat = (T) => 1 - ALPHA * (T - 25);

  // Generate one run: tare (damper not mounted), static gas reading at mid-stroke, six PVP steps, then the check step.
  function gen(R) {
    const r = rng(Number(R.id) * 7919), o = R.o || {}, d = R.d;
    const entered = 50, S = o.stroke || 50, A = S / 2, sign = o.sign || 1, off = o.offset || 0, Cth = o.Cth || 2000, cycles = o.cycles || 3;
    let T = o.T0 || 25;
    const x = [], F = [], Tc = [], steps = [], gold = [];
    const push = (xm, f) => { x.push(Math.round(xm / 0.005) * 0.005); F.push(f + gauss(r) * 4); Tc.push(Math.round((T + gauss(r) * 0.05) * 10) / 10); };
    for (let i = 0; i < 250; i++) push(0, off);
    for (let i = 0; i < 250; i++) push(0, sign * d.P0 + off);
    const plan = SPEEDS.map((v, k) => ({ v, k, check: false })).concat([{ v: SPEEDS[CHECK_OF], k: CHECK_OF, check: true }]);
    for (const p of plan) {
      const f = p.v / (Math.PI * entered), w = 2 * Math.PI * f, n = Math.round(cycles * FS / f), i0 = x.length, vp = A * w;
      const dAir = o.air && p.v >= o.air.minV ? o.air.d : 0;
      const trueT = [];
      for (let i = 0; i < n; i++) {
        const th = w * i / FS, xt = A * Math.sin(th), v = vp * Math.cos(th);
        let fdmp = fd(d, v) * heat(T);
        if (dAir) { const s = v >= 0 ? xt + A : A - xt; if (s < dAir) fdmp *= (s / dAir) ** 2; }
        if (o.hbs && v > 0 && xt > o.hbs.xb * A) fdmp += o.hbs.c * v * (xt - o.hbs.xb * A) / (A - o.hbs.xb * A);
        let xm = xt;
        if (o.glitch && r() < 0.03 * Math.pow(Math.abs(v) / 800, 3)) xm += (r() < 0.5 ? -1 : 1) * (1 + r());
        trueT.push(T);
        push(xm, sign * (fdmp + d.P0 + d.kg * xt) + off);
        T += Math.abs(fdmp * v) / 1000 / FS / Cth;
      }
      steps.push({ i0, n, f, v: p.v, check: p.check });
      if (!p.check) {
        const at = (ph) => { const vals = []; for (let k = 1; Math.round((k + ph) / f * FS) < n; k++) vals.push(heat(trueT[Math.round((k + ph) / f * FS)])); return vals.reduce((a, b) => a + b, 0) / vals.length; };
        gold.push({ v: +vp.toFixed(1), comp: +(fd(d, vp) * at(0)).toFixed(1), reb: +(-fd(d, -vp) * at(0.5)).toFixed(1) });
      }
    }
    return { x, F, T: Tc, steps, entered, tare: [0, 250], gas: [250, 500], gold: { fault: R.fault, repeat: !!REPEAT[R.fault], gas_N: d.P0, curve: gold, scored: !REPEAT[R.fault] } };
  }

  // Least-squares fit x = a sin(wt) + b cos(wt) + c over one step; amplitude, phase and glitch count from the residual.
  function fitStep(run, st) {
    const w = 2 * Math.PI * st.f, M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], y = [0, 0, 0];
    for (let i = 0; i < st.n; i++) {
      const u = [Math.sin(w * i / FS), Math.cos(w * i / FS), 1], xv = run.x[st.i0 + i];
      for (let a = 0; a < 3; a++) { y[a] += u[a] * xv; for (let b = 0; b < 3; b++) M[a][b] += u[a] * u[b]; }
    }
    for (let c = 0; c < 3; c++) for (let r2 = c + 1; r2 < 3; r2++) { const k = M[r2][c] / M[c][c]; for (let j = c; j < 3; j++) M[r2][j] -= k * M[c][j]; y[r2] -= k * y[c]; }
    const s = [0, 0, 0];
    for (let c = 2; c >= 0; c--) { let t = y[c]; for (let j = c + 1; j < 3; j++) t -= M[c][j] * s[j]; s[c] = t / M[c][c]; }
    const amp = Math.hypot(s[0], s[1]), ph = Math.atan2(s[1], s[0]);
    let spikes = 0;
    for (let i = 0; i < st.n; i++) if (Math.abs(run.x[st.i0 + i] - (amp * Math.sin(w * i / FS + ph) + s[2])) > TOL.spike) spikes++;
    return { w, amp, ph, spikes };
  }

  const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
  function interp(pts, key, v) {
    const p = [{ v: 0, [key]: 0 }].concat(pts.slice().sort((a, b) => a.v - b.v));
    if (p.length < 2) return NaN;
    let j = 1; while (j < p.length - 1 && p[j].v < v) j++;
    const a = p[j - 1], b = p[j]; if (b.v === a.v) return b[key];
    return a[key] + (b[key] - a[key]) * (v - a.v) / (b.v - a.v);
  }

  // One analysis engine with switches; each build is a set of choices an analysis release could plausibly make.
  function analyze(run, opt) {
    const tare = opt.tare ? mean(run.F.slice(...run.tare)) : 0;
    const staticRaw = mean(run.F.slice(...run.gas));
    const fits = run.steps.map((st) => fitStep(run, st));
    let corr = 0;
    run.steps.forEach((st, j) => { const ft = fits[j]; for (let i = 0; i < st.n; i++) corr += (run.F[st.i0 + i] - staticRaw) * Math.cos(ft.w * i / FS + ft.ph); });
    let sgn = opt.signCorr && corr < 0 ? -1 : 1;
    const flags = {};
    if (opt.signCorr && corr < 0) flags.sign_flip = true;
    const extract = (sg) => {
      const gas = sg * (staticRaw - tare);
      const pts = run.steps.map((st, j) => {
        const ft = fits[j], win = Math.max(1, Math.round(0.02 * FS / st.f)), at = (phase) => {
          const vals = [];
          for (let k = 1; ; k++) { const c = st.i0 + Math.round((2 * Math.PI * k + phase - ft.ph) / ft.w * FS); if (c + win >= st.i0 + st.n) break; for (let i = c - win; i <= c + win; i++) vals.push(sg * (run.F[i] - tare) - gas); }
          return mean(vals);
        };
        let v;
        if (opt.velocity === "nominal") v = Math.PI * st.f * run.entered;
        else if (opt.velocity === "fit") v = ft.w * ft.amp;
        else { let vc = 0, vr = 0; for (let i = st.i0 + 3; i < st.i0 + st.n - 3; i++) { const dv = (run.x[i + 3] - run.x[i - 3]) * FS / 6; if (dv > vc) vc = dv; if (-dv > vr) vr = -dv; } v = (vc + vr) / 2; }
        return { v, comp: at(0), reb: -at(Math.PI), vfit: ft.w * ft.amp, check: st.check };
      });
      return { gas, pts };
    };
    let ex = extract(sgn);
    const main = () => ex.pts.filter((p) => !p.check);
    if (opt.signRebRule) { const top = main()[SPEEDS.length - 1]; if (top.comp > top.reb) { flags.sign_flip = true; sgn = -sgn; ex = extract(sgn); } }
    const diag = { tare_N: +tare.toFixed(1), static_N: +staticRaw.toFixed(1), corr_sign: corr < 0 ? "negative" : "positive" };
    if (opt.tare && Math.abs(tare) > TOL.tare) flags.loadcell_offset = true;
    const strokeM = 2 * fits.map((f) => f.amp).sort((a, b) => a - b)[Math.floor(fits.length / 2)];
    diag.stroke_measured_mm = +strokeM.toFixed(2);
    if (opt.strokeCheck && Math.abs(strokeM - run.entered) > TOL.stroke) flags.stroke_setting = true;
    const spikes = fits.reduce((a, f) => a + f.spikes, 0); diag.encoder_spikes = spikes;
    if (opt.noise && spikes > 3) flags.encoder_noise = true;
    // Air and cavitation: look at the half-cycle right after each reversal, banded at 20 to 60% of peak velocity.
    let maxGap = 0, minRatio = Infinity;
    const pvp = main().map((p) => ({ v: p.vfit, comp: p.comp, reb: p.reb }));
    run.steps.forEach((st, j) => {
      if (st.check) return;
      const ft = fits[j], P = ex.pts[j], b = { ca: [], cd: [], ra: [], rd: [], pca: [], pra: [] };
      for (let i = Math.round(FS / st.f); i < st.n; i++) {
        const th = ft.w * i / FS + ft.ph, c = Math.cos(th), s = Math.sin(th), rel = Math.abs(c);
        if (rel < 0.2 || rel > 0.6) continue;
        const f = Math.abs(sgn * (run.F[st.i0 + i] - tare) - ex.gas), accel = c * s < 0, vv = rel * P.vfit;
        if (c > 0) { if (accel) { b.ca.push(f); b.pca.push(Math.abs(interp(pvp, "comp", vv))); } else b.cd.push(f); }
        else { if (accel) { b.ra.push(f); b.pra.push(Math.abs(interp(pvp, "reb", vv))); } else b.rd.push(f); }
      }
      maxGap = Math.max(maxGap, (mean(b.cd) - mean(b.ca)) / Math.abs(P.comp), (mean(b.rd) - mean(b.ra)) / Math.abs(P.reb));
      minRatio = Math.min(minRatio, mean(b.ca) / mean(b.pca), mean(b.ra) / mean(b.pra));
    });
    diag.loop_gap_max = +maxGap.toFixed(3); diag.after_reversal_ratio_min = +minRatio.toFixed(3);
    if (opt.air === "gap" && maxGap > TOL.gap) flags.air_cavitation = true;
    if (opt.air === "pvp" && minRatio < TOL.ratio) flags.air_cavitation = true;
    const maxT = Math.max(...run.T); diag.max_temp_C = maxT;
    const chk = ex.pts.find((p) => p.check), ref = ex.pts[CHECK_OF];
    const drop = 1 - (Math.abs(chk.comp) + Math.abs(chk.reb)) / (Math.abs(ref.comp) + Math.abs(ref.reb)); diag.check_step_drop = +drop.toFixed(3);
    if (opt.heat === "abs" && maxT > TOL.hot) flags.heat_fade = true;
    if (opt.heat === "drop" && drop > TOL.drop) flags.heat_fade = true;
    const fault = ORDER.find((k) => flags[k]) || "none";
    return { fault, repeat: !!REPEAT[fault], gas_N: +ex.gas.toFixed(1), curve: main().map((p) => ({ v: +p.v.toFixed(1), comp: +p.comp.toFixed(1), reb: +p.reb.toFixed(1) })), diag };
  }

  const BUILDS = {
    "Build A (synthetic)": { velocity: "nominal", tare: false, signCorr: false, signRebRule: false, strokeCheck: false, noise: false, air: "gap", heat: "abs",
      about: "Peak velocity from the entered stroke and frequency. No tare. No sign check. Air check: force gap between the two branches of the loop. Heat check: temperature above 60 °C." },
    "Build B (synthetic)": { velocity: "derivative", tare: true, signCorr: true, signRebRule: true, strokeCheck: true, noise: false, air: "pvp", heat: "drop",
      about: "Fixes: tare, measured stroke, sign from force against velocity, air check against the peak-velocity curve, heat check from the repeat step. New: peak velocity is the largest differentiated speed, and a rule that a damper with more compression than rebound at top speed must have a reversed channel." },
    "Reference check (this page)": { velocity: "fit", tare: true, signCorr: true, signRebRule: false, strokeCheck: true, noise: true, air: "pvp", heat: "drop",
      about: "The checks this page uses to show each marked answer can be read from the trace: sine fit to displacement for stroke, phase and velocity, tare, sign from force against velocity, air check against the curve, repeat-step heat check, glitch count from the fit residual." },
  };

  // Scorer: works on any build's JSON output, built in or pasted.
  function scoreRun(g, out) {
    const res = { reasons: [], curveErr: null, curveOk: null };
    if (!out || typeof out !== "object") { res.reasons.push("no output for this run"); res.ok = false; res.faultOk = false; res.repeatOk = false; res.gasOk = false; res.fault = "missing"; if (g.scored) { res.curveErr = 100; res.curveOk = false; } return res; }
    res.fault = String(out.fault || "none");
    res.faultOk = res.fault === g.fault; if (!res.faultOk) res.reasons.push(`fault ‘${LABELS[res.fault] || res.fault}’, marked ‘${LABELS[g.fault]}’`);
    res.repeatOk = !!out.repeat === g.repeat; if (!res.repeatOk) res.reasons.push(`repeat ${out.repeat ? "yes" : "no"}, marked ${g.repeat ? "yes" : "no"}`);
    const ge = Math.abs(Number(out.gas_N) - g.gas_N); res.gasOk = ge <= TOL.gas; if (!res.gasOk) res.reasons.push(`gas force ${out.gas_N} N, marked ${g.gas_N} N`);
    if (g.scored) {
      const pts = Array.isArray(out.curve) ? out.curve.filter((p) => p && isFinite(p.v) && isFinite(p.comp) && isFinite(p.reb)) : [];
      let worst = null, sum = 0, n = 0, ok = pts.length > 0;
      for (const m of g.curve) for (const key of ["comp", "reb"]) {
        const e = pts.length ? Math.abs(interp(pts, key, m.v) - m[key]) : Math.abs(m[key]);
        sum += e / Math.abs(m[key]); n++;
        if (!(e <= Math.max(TOL.n, TOL.pct * Math.abs(m[key])))) { ok = false; if (!worst || e > worst.e) worst = { e, v: m.v, key }; }
      }
      res.curveErr = (100 * sum) / n; res.curveOk = ok;
      if (!ok) res.reasons.push(worst ? `curve off by ${worst.e.toFixed(0)} N in ${worst.key === "comp" ? "compression" : "rebound"} at ${worst.v} mm/s` : "no usable curve points");
    }
    res.ok = res.faultOk && res.repeatOk && res.gasOk && (res.curveOk !== false);
    return res;
  }
  function score(outs) {
    const rows = RUNS.map((R, i) => ({ R, g: DATA[i].gold, s: scoreRun(DATA[i].gold, outs[R.id]) }));
    const faulty = rows.filter((r) => r.g.fault !== "none"), clean = rows.filter((r) => r.g.fault === "none"), sc = rows.filter((r) => r.g.scored);
    return {
      rows,
      found: faulty.filter((r) => r.s.faultOk).length, faulty: faulty.length,
      wrongName: faulty.filter((r) => !r.s.faultOk && r.s.fault !== "none" && r.s.fault !== "missing").length,
      falseAlarms: clean.filter((r) => r.s.fault !== "none" && r.s.fault !== "missing").length, missing: rows.filter((r) => r.s.fault === "missing").length, clean: clean.length,
      repeatOk: rows.filter((r) => r.s.repeatOk).length, gasOk: rows.filter((r) => r.s.gasOk).length,
      curveOk: sc.filter((r) => r.s.curveOk).length, scored: sc.length,
      curveErr: mean(sc.map((r) => r.s.curveErr)), pass: rows.filter((r) => r.s.ok).length,
    };
  }

  let DATA = null, RELEASES = {}, BASE = null;
  const st = { rel: null, run: 0, chart: "pvp", step: SPEEDS.length - 1 };
  const $ = (id) => document.getElementById(id);

  // Small SVG line chart.
  function ticks(lo, hi) { const raw = (hi - lo) / 5, m = Math.pow(10, Math.floor(Math.log10(raw))), stp = [1, 2, 5, 10].map((k) => k * m).find((k) => raw <= k); const out = []; for (let t = Math.ceil(lo / stp) * stp; t <= hi + 1e-9; t += stp) out.push(+t.toFixed(6)); return out; }
  function svgChart(series, o) {
    const W = 600, H = 330, L = 60, Rr = 14, Tt = 14, B = 44;
    const all = series.flatMap((s) => s.pts).filter((p) => isFinite(p[0]) && isFinite(p[1]));
    let x0 = Math.min(...all.map((p) => p[0]), o.x0 ?? Infinity), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1]), o.y0 ?? Infinity), y1 = Math.max(...all.map((p) => p[1]), o.y0 ?? -Infinity);
    if (x1 === x0) x1 = x0 + 1; if (y1 === y0) y1 = y0 + 1;
    const py = (y1 - y0) * 0.06; y0 -= py; y1 += py;
    const X = (v) => L + (v - x0) / (x1 - x0) * (W - L - Rr), Y = (v) => Tt + (1 - (v - y0) / (y1 - y0)) * (H - Tt - B);
    let g = "";
    for (const t of ticks(y0, y1)) g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(t)}" y2="${Y(t)}" stroke="#ecebe5"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="#5d6170">${t}</text>`;
    for (const t of ticks(x0, x1)) g += `<line x1="${X(t)}" x2="${X(t)}" y1="${Tt}" y2="${H - B}" stroke="#f3f2ee"/><text x="${X(t)}" y="${H - B + 16}" text-anchor="middle" font-size="11" fill="#5d6170">${t}</text>`;
    if (y0 < 0 && y1 > 0) g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(0)}" y2="${Y(0)}" stroke="#b9b7ae"/>`;
    g += `<text x="${(L + W - Rr) / 2}" y="${H - 8}" text-anchor="middle" font-size="12" fill="#17181c">${esc(o.xl)}</text><text x="14" y="${(Tt + H - B) / 2}" text-anchor="middle" font-size="12" fill="#17181c" transform="rotate(-90 14 ${(Tt + H - B) / 2})">${esc(o.yl)}</text>`;
    for (const s of series) {
      const pts = s.pts.filter((p) => isFinite(p[0]) && isFinite(p[1]));
      if (s.line !== false && pts.length > 1) g += `<polyline fill="none" stroke="${s.color}" stroke-width="${s.w || 1.8}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""} points="${pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ")}"/>`;
      if (s.dots) for (const p of pts) g += `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.4" fill="${s.color}"/>`;
    }
    const leg = series.filter((s) => s.label).map((s) => `<span class="small" style="margin-right:14px"><span style="display:inline-block;width:14px;height:3px;background:${s.color};vertical-align:middle;margin-right:5px"></span>${esc(s.label)}</span>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.yl)} against ${esc(o.xl)}">${g}</svg><div>${leg}</div>`;
  }
  const thin = (arr, max) => { const k = Math.max(1, Math.ceil(arr.length / max)); return arr.filter((_, i) => i % k === 0); };

  function renderChart() {
    const run = DATA[st.run], out = RELEASES[st.rel][RUNS[st.run].id], s = run.steps[st.step];
    const lastCycle = () => { const per = Math.round(FS / s.f), a = s.i0 + s.n - per; return Array.from({ length: per }, (_, i) => a + i); };
    let html = "";
    if (st.chart === "pvp") {
      const g = run.gold.curve, ser = [
        { pts: g.map((p) => [p.v, p.comp]), color: "#5d6170", dots: true, label: "Marked curve" }, { pts: g.map((p) => [p.v, -p.reb]), color: "#5d6170", dots: true },
      ];
      if (out && Array.isArray(out.curve)) { const c = out.curve.slice().sort((a, b) => a.v - b.v); ser.push({ pts: c.map((p) => [p.v, p.comp]), color: "#2f5bea", dash: "5 4", dots: true, label: st.rel }, { pts: c.map((p) => [p.v, -p.reb]), color: "#2f5bea", dash: "5 4", dots: true }); }
      html = svgChart(ser, { xl: "Peak velocity (mm/s)", yl: "Force (N), compression up, rebound down", x0: 0, y0: 0 });
    } else if (st.chart === "fv") {
      const ft = fitStep(run, s), idx = thin(lastCycle(), 400);
      html = svgChart([{ pts: idx.map((i) => [ft.w * ft.amp * Math.cos(ft.w * (i - s.i0) / FS + ft.ph), run.F[i]]), color: "#2f5bea", w: 1.4, label: `Raw force, last cycle at ${s.v} mm/s${s.check ? " (check step)" : ""}` }], { xl: "Velocity from the fitted displacement (mm/s)", yl: "Force as logged (N)" });
    } else if (st.chart === "fx") {
      const idx = thin(lastCycle(), 400);
      html = svgChart([{ pts: idx.map((i) => [run.x[i], run.F[i]]), color: "#2f5bea", w: 1.4, label: `Raw force, last cycle at ${s.v} mm/s${s.check ? " (check step)" : ""}` }], { xl: "Displacement as logged (mm), compression positive", yl: "Force as logged (N)" });
    } else {
      const idx = thin(Array.from({ length: run.T.length }, (_, i) => i), 600);
      html = svgChart([{ pts: idx.map((i) => [i / FS, run.T[i]]), color: "#b3261e", w: 1.6, label: "Temperature channel" }], { xl: "Time (s)", yl: "Temperature (°C)" });
    }
    $("lba-chart").innerHTML = html;
  }

  function renderInfo() {
    const R = RUNS[st.run], g = DATA[st.run].gold, out = RELEASES[st.rel][R.id], s = scoreRun(g, out);
    const yn = (b) => (b ? "yes" : "no");
    let h = `<div class="label">Run ${esc(R.id)}</div><div class="small" style="margin-bottom:6px">${esc(R.setup)}</div>
      <div class="small note" style="margin-bottom:8px">Planted: ${esc(R.plant)}</div>
      <div class="small"><b>Marked:</b> ${esc(LABELS[g.fault])} · repeat ${yn(g.repeat)} · gas ${g.gas_N} N · curve ${g.scored ? "scored" : "not scored (run must be repeated)"}</div>`;
    if (out) h += `<div class="small"><b>${esc(st.rel)}:</b> ${esc(LABELS[out.fault] || out.fault)} · repeat ${yn(out.repeat)} · gas ${esc(out.gas_N)} N${s.curveErr !== null ? ` · curve error ${s.curveErr.toFixed(1)}%` : ""}</div>`;
    h += `<div style="margin:8px 0">${s.ok ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'} ${s.reasons.map((x) => `<span class="small">${esc(x)}</span>`).join("; ")}</div>`;
    if (out && out.diag) h += `<div class="label" style="margin-top:10px">What this build measured</div><pre style="margin:0;font-size:12px">${esc(JSON.stringify(out.diag, null, 1))}</pre>`;
    if (BUILDS[st.rel]) h += `<div class="small note" style="margin-top:8px">${esc(BUILDS[st.rel].about)}</div>`;
    $("lba-info").innerHTML = h;
  }

  function render() {
    $("lba-tabs").innerHTML = Object.keys(RELEASES).map((k) => `<button class="${k === st.rel ? "on" : ""}" data-rel="${esc(k)}">${esc(k)}</button>`).join("");
    const S = score(RELEASES[st.rel]);
    const stat = (v, l, n) => `<div class="card"><div class="stat">${v}</div><div class="small">${l}</div>${n ? `<div class="small note">${n}</div>` : ""}</div>`;
    $("lba-stats").innerHTML = [
      stat(`${S.found}<small> / ${S.faulty}</small>`, "faults found and named right", S.wrongName ? `${S.wrongName} flagged under the wrong name` : ""),
      stat(`${S.falseAlarms}<small> / ${S.clean}</small>`, "false alarms on runs with no fault", "includes the 3 unusual but correct runs"),
      stat(`${S.repeatOk}<small> / ${RUNS.length}</small>`, "repeat calls right"),
      stat(`${S.curveOk}<small> / ${S.scored}</small>`, "curves within tolerance", `mean error ${S.curveErr.toFixed(1)}% · 5% or 20 N per point (placeholder)`),
      stat(`${S.gasOk}<small> / ${RUNS.length}</small>`, "gas force within 10 N", "placeholder tolerance"),
      stat(`${S.pass}<small> / ${RUNS.length}</small>`, "runs fully right", "fault, repeat, gas and curve"),
    ].join("");
    const base = score(RELEASES[BASE]);
    const CHECKS = [["faultOk", "fault"], ["repeatOk", "repeat call"], ["gasOk", "gas force"], ["curveOk", "curve"]];
    const lost = (i) => st.rel === BASE ? [] : CHECKS.filter(([k]) => base.rows[i].s[k] === true && S.rows[i].s[k] === false).map(([, l]) => l);
    $("lba-table").innerHTML = `<thead><tr><th>Run</th><th>Marked</th><th>${esc(st.rel)}</th><th>Curve error</th><th>Gas</th><th>Result</th></tr></thead><tbody>` +
      S.rows.map((r, i) => {
        const o = RELEASES[st.rel][r.R.id] || {}, reg = lost(i).length > 0;
        return `<tr data-i="${i}" style="cursor:pointer${i === st.run ? ";background:#e8eefe" : ""}"><td class="mono">${r.R.id}</td><td class="small">${esc(LABELS[r.g.fault])}${r.g.repeat ? " · repeat" : ""}</td><td class="small">${esc(LABELS[o.fault] || o.fault || "missing")}${o.repeat ? " · repeat" : ""}</td>
          <td class="small">${r.s.curveErr === null ? '<span class="note">not scored</span>' : `${r.s.curveErr.toFixed(1)}% ${r.s.curveOk ? "" : '<span class="pill bad">off</span>'}`}</td><td class="small">${esc(o.gas_N ?? "")} N ${r.s.gasOk ? "" : '<span class="pill bad">off</span>'}</td>
          <td>${r.s.ok ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}${reg ? ' <span class="pill warn">regression</span>' : ""}</td></tr>`;
      }).join("") + "</tbody>";
    const regs = S.rows.map((r, i) => ({ r, l: lost(i) })).filter((x) => x.l.length), fixed = S.rows.filter((r, i) => st.rel !== BASE && !base.rows[i].s.ok && r.s.ok);
    $("lba-reg").innerHTML = st.rel === BASE ? `<span class="note">${esc(BASE)} is the baseline for regressions.</span>` :
      `Against ${esc(BASE)}: <b>${fixed.length}</b> run${fixed.length === 1 ? "" : "s"} fixed${fixed.length ? ` (${fixed.map((r) => r.R.id).join(", ")})` : ""}, <b>${regs.length}</b> run${regs.length === 1 ? "" : "s"} with a check that used to pass and now fails${regs.length ? ` (${regs.map((x) => `${x.r.R.id}: ${x.l.join(", ")} now wrong`).join(" · ")})` : ""}.${S.missing ? ` ${S.missing} run${S.missing === 1 ? " is" : "s are"} missing from this output and count as failed.` : ""}`;
    $("lba-run").value = String(st.run);
    $("lba-ctabs").innerHTML = [["pvp", "Force vs peak velocity"], ["fv", "Force vs velocity"], ["fx", "Force vs displacement"], ["temp", "Temperature vs time"]].map(([k, l]) => `<button class="${k === st.chart ? "on" : ""}" data-c="${k}">${l}</button>`).join("");
    $("lba-step").disabled = st.chart === "pvp" || st.chart === "temp";
    renderChart(); renderInfo();
  }

  function scorePasted() {
    $("lba-err").textContent = "";
    let j; try { j = JSON.parse($("lba-json").value); } catch (e) { $("lba-err").textContent = "Not valid JSON: " + e.message; return; }
    if (!j || typeof j !== "object" || Array.isArray(j)) { $("lba-err").textContent = "Expected an object keyed by run id, e.g. {\"9001\": {...}}."; return; }
    const known = RUNS.filter((R) => j[R.id]).length;
    if (!known) { $("lba-err").textContent = "No known run ids found (9001 to 9012)."; return; }
    RELEASES["My build"] = j; st.rel = "My build"; render();
  }

  function init() {
    DATA = RUNS.map(gen);
    for (const [name, opt] of Object.entries(BUILDS)) { RELEASES[name] = {}; RUNS.forEach((R, i) => (RELEASES[name][R.id] = analyze(DATA[i], opt))); }
    BASE = Object.keys(BUILDS)[0]; st.rel = BASE;
    $("lba-run").innerHTML = RUNS.map((R, i) => `<option value="${i}">${R.id} · ${esc(R.setup)}</option>`).join("");
    $("lba-step").innerHTML = DATA[0].steps.map((s, i) => `<option value="${i}">${s.v} mm/s${s.check ? " (check step)" : ""}</option>`).join("");
    $("lba-step").value = String(st.step);
    const strip = (o) => { const c = {}; for (const [k, v] of Object.entries(o)) { const { diag, ...rest } = v; c[k] = rest; } return c; };
    $("lba-json").value = JSON.stringify(strip(RELEASES[BASE]), null, 1);
    $("lba-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { st.rel = b.dataset.rel; render(); } };
    $("lba-ctabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { st.chart = b.dataset.c; render(); } };
    $("lba-table").onclick = (e) => { const tr = e.target.closest("tr[data-i]"); if (tr) { st.run = +tr.dataset.i; render(); } };
    $("lba-run").onchange = () => { st.run = +$("lba-run").value; render(); };
    $("lba-step").onchange = () => { st.step = +$("lba-step").value; render(); };
    $("lba-score").onclick = scorePasted;
    render();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
