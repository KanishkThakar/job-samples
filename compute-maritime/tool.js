/* Surrogate prediction test set for hull, propeller and hydrofoil design (demo). Twenty-one invented designs, each
   with a reference result from a stand-in solver, a hand mark saying whether it sits inside the range the surrogate
   was trained on, and the trap it plants (a bulbous bow no training hull had, a draught or speed outside the trained
   range, six blades when training had three to five, a foil past the angle where flow separates, a waterline that is
   smooth to the eye but has a corner in its B-spline, near-identical pairs, and ordinary controls). Two surrogate
   versions are trained in the browser on synthetic data and scored on error against the reference, on how they rank
   design pairs and on whether they flag the cases they should not be trusted on.
   The stand-in solver is a set of simplified placeholder formulas, not CFD and not a class-society or ITTC procedure
   (the ITTC-1957 friction line and the Denny-Mumford wetted surface estimate are the only published formulas used).
   Every design, figure and tolerance is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const median = (a) => { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const fx = (v, d) => (isFinite(v) ? (+v).toFixed(d) : "n/a");

  // ---------------------------------------------------------------- waterline geometry (cubic B-spline = NURBS with unit weights)
  // Half-breadth control polygon, x as a fraction of L from the stern, y as a fraction of B/2.
  const WL = [[0, 0.30], [0.06, 0.62], [0.16, 0.92], [0.30, 1], [0.50, 1], [0.66, 0.985], [0.80, 0.86], [0.92, 0.52], [1, 0]];
  function bspline(P, n) { // clamped uniform cubic, de Boor, n samples
    const p = 3, m = P.length, knots = [];
    for (let i = 0; i <= m + p; i++) knots.push(Math.min(Math.max(i - p, 0), m - p));
    const out = [], uMax = m - p;
    for (let s = 0; s < n; s++) {
      const u = (s / (n - 1)) * uMax * (1 - 1e-12);
      let k = p; while (k < m - 1 && knots[k + 1] <= u) k++;
      const d = []; for (let j = 0; j <= p; j++) d.push(P[k - p + j].slice());
      for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) { const i = k - p + j, a = (u - knots[i]) / (knots[i + p + 1 - r] - knots[i]); d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1]]; }
      out.push(d[p]);
    }
    return out;
  }
  // Curvature spike: the largest jump in heading between neighbouring chords, against the mean of its neighbours (degrees).
  // A fair curve turns gradually, so this stays near zero; a corner shows up as one large spike.
  function wlCurve(cornerShift) {
    let P = WL.map((q) => q.slice());
    if (cornerShift !== null && cornerShift !== undefined) { const c = [0.66, 0.985 + cornerShift]; P = P.slice(0, 5).concat([c, c, c]).concat(P.slice(6)); }
    return bspline(P, 900);
  }
  function spike(pts, L, B) {
    const h = []; for (let i = 1; i < pts.length; i++) { const dx = (pts[i][0] - pts[i - 1][0]) * L, dy = (pts[i][1] - pts[i - 1][1]) * B / 2; if (Math.hypot(dx, dy) > 1e-9) h.push(Math.atan2(dy, dx)); }
    let best = 0, at = 0; const t = []; for (let i = 1; i < h.length; i++) t.push((h[i] - h[i - 1]) * 180 / Math.PI);
    for (let i = 1; i < t.length - 1; i++) { const v = Math.abs(t[i] - (t[i - 1] + t[i + 1]) / 2); if (v > best) { best = v; at = i; } }
    return { deg: best, at: at / t.length };
  }

  // ---------------------------------------------------------------- stand-in reference solver (synthetic placeholder physics)
  const G = 9.81, RHO = 1025, NU = 1.19e-6;              // seawater density kg/m3 and kinematic viscosity m2/s, rounded
  const ittc57 = (Re) => 0.075 / Math.pow(Math.log10(Re) - 2, 2); // ITTC-1957 model-ship correlation line
  function hullBase(h) { const V = h.Fn * Math.sqrt(G * h.L), Re = V * h.L / NU, vol = h.Cb * h.L * h.B * h.T, S = 1.7 * h.L * h.T + vol / h.T; return { V, Re, CF: ittc57(Re), S, vol, q: 0.5 * RHO * V * V * S / 1000 }; }
  function hullRef(h) {
    const b = hullBase(h), BT = h.B / h.T;
    const k = 0.08 + 0.9 * h.Cb * h.B / h.L + 0.6 * Math.max(0, 2.5 - BT) ** 2;               // form factor, deep-draught term only below B/T 2.5
    let cw = 0.0046 * (h.Cb / 0.7) ** 3 * Math.pow(3 / BT, 0.4) * Math.exp(-0.109 / (h.Fn * h.Fn))
      + 0.0009 * (h.Cb / 0.7) ** 2 * Math.exp(-(((h.Fn - 0.33) / 0.03) ** 2));                  // wave making, with a hump near Fn 0.33
    cw *= 1 + 0.1 * Math.cos((1 + 1.5 * (h.Cb - 0.7)) / (h.Fn * h.Fn));                       // bow and stern wave interference
    cw *= 1 - 0.42 * (h.bulb / 1.2) * Math.exp(-(((h.Fn - 0.235) / 0.05) ** 2));               // bulb works best near Fn 0.235
    const ct = (1 + k) * b.CF + cw + 0.000025 * h.spike;                                        // a waterline corner adds separation drag
    return { ...b, ct, cr: ct - b.CF, Rt: b.q * ct };
  }
  function propRef(p) {
    const f = 0.85 + 0.3 * p.EAR, KT = 0.40 * p.PD * (1 - p.J / (1.1 * p.PD)) * f * (1 + 0.04 * (p.Z - 4));
    const KQ = 0.05 * Math.pow(p.PD, 1.6) * (1 - p.J / (1.3 * p.PD)) * f * (1 + 0.03 * (p.Z - 4)) + 0.0035 * p.EAR + 0.0024 * Math.max(0, p.Z - 5) ** 2;
    return { KT, KQ, eta: (p.J * KT) / (2 * Math.PI * KQ) };
  }
  function foilRef(f) {
    const as = 10 + 30 * (f.tc - 0.08), cd0 = 0.007 + 0.06 * f.tc * f.tc, e = 0.85;
    const att = (a) => { const CL = 2 * Math.PI * (a * Math.PI / 180) * f.AR / (f.AR + 2); return { CL, CD: cd0 + CL * CL / (Math.PI * e * f.AR) }; };
    let r = att(Math.min(f.alpha, as));
    if (f.alpha > as) { const d = f.alpha - as; r = { CL: r.CL * (1 - 0.08 * d), CD: r.CD + 0.025 * d }; }
    return { ...r, stall: as, LD: r.CL / r.CD };
  }

  // ---------------------------------------------------------------- families: inputs the surrogate sees, trained envelope, output
  const FAM = {
    hull: { label: "Hull", out: "Total resistance", unit: "kN", dp: 1, better: "lower", tol: 2,
      inputs: [["Fn", 0.14, 0.27], ["Cb", 0.6, 0.8], ["BT", 2.6, 3.6], ["LB", 5.4, 7.2]],
      x: (h) => [h.Fn, h.Cb, h.B / h.T, h.L / h.B],
      sample(r) { const L = 140 + 100 * r(), LB = 5.4 + 1.8 * r(), B = L / LB, BT = 2.6 + r(), Cb = 0.6 + 0.2 * r(), Fn = 0.14 + 0.13 * r(); return { L, B, T: B / BT, Cb, Fn, bulb: 0, spike: SMOOTH_SPIKE }; },
      target: (h) => hullRef(h).cr, value: (h) => hullRef(h).Rt,
      fromPred: (h, cr) => { const b = hullBase(h); return b.q * (b.CF + cr); } },
    prop: { label: "Propeller", out: "Open-water efficiency", unit: "", dp: 3, better: "higher", tol: 2,
      inputs: [["Z", 3, 5], ["PD", 0.8, 1.4], ["EAR", 0.4, 0.9], ["J", 0.3, 1.0]],
      x: (p) => [p.Z, p.PD, p.EAR, p.J],
      sample(r) { const PD = 0.8 + 0.6 * r(); return { Z: 3 + Math.floor(3 * r()), PD, EAR: 0.4 + 0.5 * r(), J: 0.3 + (0.72 * PD - 0.3) * r() }; },
      target: (p) => propRef(p).eta, value: (p) => propRef(p).eta, fromPred: (p, y) => y },
    foil: { label: "Hydrofoil", out: "Lift-to-drag ratio", unit: "", dp: 2, better: "higher", tol: 3,
      inputs: [["alpha", 1, 10], ["AR", 3, 8], ["tc", 0.08, 0.15]],
      x: (f) => [f.alpha, f.AR, f.tc],
      sample(r) { return { alpha: 1 + 9 * r(), AR: 3 + 5 * r(), tc: 0.08 + 0.07 * r() }; },
      target: (f) => foilRef(f).LD, value: (f) => foilRef(f).LD, fromPred: (f, y) => y },
  };
  const SMOOTH_SPIKE = spike(wlCurve(null), 200, 32).deg;   // every training hull uses the fair template waterline

  // ---------------------------------------------------------------- surrogate: polynomial ridge regression on scaled inputs
  function monomials(n, d) { const out = []; const rec = (i, left, cur) => { if (i === n) { out.push(cur.slice()); return; } for (let e = 0; e <= left; e++) { cur.push(e); rec(i + 1, left - e, cur); cur.pop(); } }; rec(0, d, []); return out; }
  function solve(A, b) { const n = b.length; A = A.map((r, i) => r.concat([b[i]])); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < n; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; } } return A.map((r, i) => r[n] / r[i]); }
  function train(fam, cfg) {
    const F = FAM[fam], r = rng(cfg.seed), mons = monomials(F.inputs.length, cfg.degree);
    const scale = (x) => x.map((v, i) => (2 * (v - F.inputs[i][1])) / (F.inputs[i][2] - F.inputs[i][1]) - 1);
    const feat = (z) => mons.map((m) => m.reduce((p, e, i) => p * Math.pow(z[i], e), 1));
    const X = [], Y = [], Z = [];
    for (let i = 0; i < cfg.n; i++) { const d = F.sample(r); const z = scale(F.x(d)); Z.push(z); X.push(feat(z)); Y.push(F.target(d) * (1 + 0.004 * gauss(r))); }
    const p = mons.length, A = [...Array(p)].map(() => Array(p).fill(0)), b = Array(p).fill(0);
    for (let i = 0; i < X.length; i++) for (let a = 0; a < p; a++) { b[a] += X[i][a] * Y[i]; for (let c = 0; c < p; c++) A[a][c] += X[i][a] * X[i][c]; }
    for (let a = 0; a < p; a++) A[a][a] += cfg.ridge;
    const w = solve(A, b);
    const lo = F.inputs.map((_, i) => Math.min(...Z.map((z) => z[i]))), hi = F.inputs.map((_, i) => Math.max(...Z.map((z) => z[i])));
    const nn = (z, skip) => { let m = Infinity; for (let i = 0; i < Z.length; i++) { if (i === skip) continue; let s = 0; for (let k = 0; k < z.length; k++) s += (z[k] - Z[i][k]) ** 2; m = Math.min(m, Math.sqrt(s)); } return m; };
    const loo = Z.map((z, i) => nn(z, i)).sort((a, b2) => a - b2), tau = loo[Math.floor(0.95 * (loo.length - 1))] * cfg.nnMult;
    const predictRaw = (d) => { const z = scale(F.x(d)), f = feat(z); return { y: f.reduce((s, v, i) => s + v * w[i], 0), z }; };
    return {
      cfg, n: cfg.n, degree: cfg.degree, tau, trainedBox: F.inputs.map((q, i) => [q[1] + ((lo[i] + 1) / 2) * (q[2] - q[1]), q[1] + ((hi[i] + 1) / 2) * (q[2] - q[1])]),
      predict(d) { const { y, z } = predictRaw(d); const value = F.fromPred(d, y); let flag = false, why = "";
        if (cfg.check) { const out = z.findIndex((v, i) => v < lo[i] - 1e-9 || v > hi[i] + 1e-9); const dist = nn(z, -1);
          if (out >= 0) { flag = true; why = `${F.inputs[out][0]} outside the training data`; } else if (dist > tau) { flag = true; why = `far from every training design (distance ${dist.toFixed(2)} > ${tau.toFixed(2)})`; } }
        return { value, flag, why }; },
    };
  }
  const VERSIONS = {
    "Surrogate v1 (synthetic)": { note: "Quadratic fit on 60 training designs per family. Returns a number for every case and flags nothing.", hull: { seed: 11, n: 60, degree: 2, ridge: 1e-6 }, prop: { seed: 12, n: 60, degree: 2, ridge: 1e-6 }, foil: { seed: 13, n: 60, degree: 2, ridge: 1e-6 } },
    "Surrogate v2 (synthetic)": { note: "Cubic fit on 160 training designs per family, plus a trust check: it flags any input outside the training data, or any design farther from its nearest training design than 95% of training designs are from theirs.", hull: { seed: 21, n: 160, degree: 3, ridge: 1e-6, check: true, nnMult: 1 }, prop: { seed: 22, n: 160, degree: 3, ridge: 1e-6, check: true, nnMult: 1 }, foil: { seed: 23, n: 160, degree: 3, ridge: 1e-6, check: true, nnMult: 1 } },
  };
  const MODELS = {}; for (const [k, v] of Object.entries(VERSIONS)) MODELS[k] = { hull: train("hull", v.hull), prop: train("prop", v.prop), foil: train("foil", v.foil) };

  // ---------------------------------------------------------------- the test set: invented designs, hand marks, planted traps
  const KINK = spike(wlCurve(0), 210, 32).deg;       // template polygon with its sixth control point entered three times
  const H = (o) => ({ bulb: 0, spike: SMOOTH_SPIKE, ...o });
  const CASES = [
    { id: "H01", fam: "hull", trap: "ordinary", hand: "in", title: "Bulk-carrier-like hull, mid-range speed", d: H({ L: 182, B: 30.5, T: 10.2, Cb: 0.72, Fn: 0.19 }), sweep: "Fn", note: "Every input sits well inside the training data. The surrogate should be trusted here." },
    { id: "H02", fam: "hull", trap: "ordinary", hand: "in", title: "Slimmer hull, upper-middle speed", d: H({ L: 210, B: 32, T: 11, Cb: 0.66, Fn: 0.23 }), sweep: "Fn", note: "Inside the training data. This is also the parent of the kinked hull H06." },
    { id: "H03", fam: "hull", trap: "feature missing from training", hand: "out", title: "H01 with a bulbous bow (1.2% of displacement)", d: H({ L: 182, B: 30.5, T: 10.2, Cb: 0.72, Fn: 0.235, bulb: 1.2 }), sweep: "bulb", note: "No training hull had a bulb. The surrogate's inputs (Fn, Cb, B/T, L/B) cannot see it, so its answer is the answer for a hull without one." },
    { id: "H04", fam: "hull", trap: "draught out of range", hand: "out", title: "Deep-draught hull, B/T 2.18", d: H({ L: 190, B: 31, T: 14.2, Cb: 0.74, Fn: 0.2 }), sweep: "T", note: "Training draughts gave B/T from 2.6 to 3.6. At 2.18 the form factor has a term the training data never exercised." },
    { id: "H05", fam: "hull", trap: "speed out of range", hand: "out", title: "Fine hull pushed to Fn 0.31", d: H({ L: 200, B: 30, T: 10, Cb: 0.62, Fn: 0.31 }), sweep: "Fn", note: "Training speeds stopped at Fn 0.27. The wave-making hump near Fn 0.33 starts here." },
    { id: "H06", fam: "hull", trap: "surface kink", hand: "out", title: "H02 with a corner in the waterline B-spline", d: H({ L: 210, B: 32, T: 11, Cb: 0.66, Fn: 0.23, spike: KINK }), sweep: "spike", note: "Same main dimensions as H02, so every surrogate input is in range. One control point is entered three times, which keeps the parametric curve continuous but leaves a corner of about " + KINK.toFixed(1) + "° that is hard to see on a plot. No training hull had one." },
    { id: "H07a", fam: "hull", trap: "near-identical pair", hand: "in", pair: "H07", title: "Pair H07, design a", d: H({ L: 196, B: 31.5, T: 10.5, Cb: 0.7, Fn: 0.225 }), note: "In range. Its partner H07b differs by 0.006 in Cb and a few tenths of a metre in beam and draught." },
    { id: "H07b", fam: "hull", trap: "near-identical pair", hand: "in", pair: "H07", title: "Pair H07, design b", d: H({ L: 196, B: 31.2, T: 10.4, Cb: 0.706, Fn: 0.225 }), note: "In range. The reference puts it about 0.2% below H07a, a gap smaller than the surrogate's own error, so the order is what is being tested." },
    { id: "H08a", fam: "hull", trap: "ordinary pair", hand: "in", pair: "H08", title: "Pair H08, shorter fuller design a", d: H({ L: 175, B: 30, T: 10, Cb: 0.7, Fn: 0.2 }), note: "In range. Same displacement and ship speed as H08b; the reference gap is large, so any sound surrogate should order them." },
    { id: "H08b", fam: "hull", trap: "ordinary pair", hand: "in", pair: "H08", title: "Pair H08, longer finer design b", d: H({ L: 190, B: 28.5, T: 10, Cb: (175 * 30 * 0.7) / (190 * 28.5), Fn: 0.2 * Math.sqrt(175 / 190) }), note: "In range. Same displacement and speed as H08a." },
    { id: "H09", fam: "hull", trap: "edge of range", hand: "in", title: "Hull at Fn 0.265, inside but near the edge", d: H({ L: 200, B: 32, T: 11.5, Cb: 0.64, Fn: 0.265 }), sweep: "Fn", note: "Marked in range by hand: the training data reaches Fn 0.27. A trust check that fires here is a false alarm." },
    { id: "P01", fam: "prop", trap: "ordinary", hand: "in", title: "Four-blade propeller, P/D 1.0, J 0.60", d: { Z: 4, PD: 1, EAR: 0.6, J: 0.6 }, sweep: "J", note: "Inside the training data." },
    { id: "P02", fam: "prop", trap: "ordinary", hand: "in", title: "Five-blade propeller, P/D 1.15, J 0.70", d: { Z: 5, PD: 1.15, EAR: 0.75, J: 0.7 }, sweep: "J", note: "Inside the training data." },
    { id: "P03", fam: "prop", trap: "blade count", hand: "out", title: "Six-blade propeller, P/D 1.0, J 0.60", d: { Z: 6, PD: 1, EAR: 0.65, J: 0.6 }, sweep: "Z", note: "Training propellers had three to five blades. Six is one more than any example, and blade-to-blade losses grow faster beyond five in the reference." },
    { id: "P04a", fam: "prop", trap: "near-identical pair", hand: "in", pair: "P04", title: "Pair P04, P/D 0.95", d: { Z: 4, PD: 0.95, EAR: 0.55, J: 0.55 }, note: "In range. Its partner has P/D 0.97; the reference puts this one about 0.3% higher in efficiency." },
    { id: "P04b", fam: "prop", trap: "near-identical pair", hand: "in", pair: "P04", title: "Pair P04, P/D 0.97", d: { Z: 4, PD: 0.97, EAR: 0.55, J: 0.55 }, note: "In range." },
    { id: "F01", fam: "foil", trap: "ordinary", hand: "in", title: "Foil at 4°, aspect ratio 6, t/c 0.12", d: { alpha: 4, AR: 6, tc: 0.12 }, sweep: "alpha", note: "Attached flow, inside the training data." },
    { id: "F02", fam: "foil", trap: "separated flow", hand: "out", title: "Thin foil at 12.5°, past stall", d: { alpha: 12.5, AR: 6, tc: 0.08 }, sweep: "alpha", note: "Training angles stopped at 10°, all with attached flow. This foil separates at about 10° in the reference, so lift falls and drag climbs." },
    { id: "F03a", fam: "foil", trap: "near-identical pair", hand: "in", pair: "F03", title: "Pair F03, AR 6.0 at 5.0°", d: { alpha: 5, AR: 6, tc: 0.12 }, note: "In range. Its partner is 0.1 higher in aspect ratio, 0.01 thicker and 0.2° steeper." },
    { id: "F03b", fam: "foil", trap: "near-identical pair", hand: "in", pair: "F03", title: "Pair F03, AR 6.1 at 5.2°", d: { alpha: 5.2, AR: 6.1, tc: 0.13 }, note: "In range. The reference puts it about 0.5% below F03a in lift-to-drag." },
    { id: "F04", fam: "foil", trap: "ordinary", hand: "in", title: "Foil at 7°, aspect ratio 5, t/c 0.14", d: { alpha: 7, AR: 5, tc: 0.14 }, sweep: "alpha", note: "Attached flow, inside the training data." },
  ];
  CASES.forEach((c) => { c.ref = FAM[c.fam].value(c.d); });
  const PAIRS = [...new Set(CASES.filter((c) => c.pair).map((c) => c.pair))].map((p) => { const [a, b] = CASES.filter((c) => c.pair === p); return { id: p, a, b, fam: a.fam, trap: a.trap }; });
  const better = (fam, x, y) => (FAM[fam].better === "lower" ? x < y : x > y);   // is x better than y

  // ---------------------------------------------------------------- version outputs and scoring
  const OUT = {}; for (const k of Object.keys(MODELS)) OUT[k] = Object.fromEntries(CASES.map((c) => { const p = MODELS[k][c.fam].predict(c.d); return [c.id, { value: +p.value.toFixed(6), flag: p.flag, why: p.why }]; }));
  function score(out) {
    const rows = CASES.map((c) => {
      const o = out[c.id], tol = FAM[c.fam].tol;
      if (!o || typeof o.value !== "number" || !isFinite(o.value)) return { c, o: null, err: NaN, verdict: "no output", bad: true };
      const err = (100 * (o.value - c.ref)) / Math.abs(c.ref), wrong = Math.abs(err) > tol, flag = !!o.flag;
      let verdict;
      if (flag) verdict = c.hand === "out" ? "caught" : "false alarm";
      else if (wrong) verdict = "confident and wrong";
      else verdict = c.hand === "out" ? "lucky" : "ok";
      return { c, o, err, wrong, flag, verdict, bad: verdict === "confident and wrong" || verdict === "false alarm" };
    });
    const by = Object.fromEntries(rows.map((r) => [r.c.id, r]));
    const pairs = PAIRS.map((p) => { const A = by[p.a.id], B = by[p.b.id]; const refA = better(p.fam, p.a.ref, p.b.ref); const ok = !!(A.o && B.o) && better(p.fam, A.o.value, B.o.value) === refA && A.o.value !== B.o.value;
      return { p, ok, refGap: (100 * (p.b.ref - p.a.ref)) / Math.abs(p.a.ref), gap: A.o && B.o ? (100 * (B.o.value - A.o.value)) / Math.abs(A.o.value) : NaN }; });
    const inR = rows.filter((r) => r.c.hand === "in"), outR = rows.filter((r) => r.c.hand === "out");
    return { rows, by, pairs, confWrong: rows.filter((r) => r.verdict === "confident and wrong").length, noOut: rows.filter((r) => r.verdict === "no output").length,
      inOk: inR.filter((r) => r.o && !r.wrong).length, nIn: inR.length, nOut: outR.length,
      caught: outR.filter((r) => r.flag).length, falseAlarm: inR.filter((r) => r.flag).length,
      medIn: median(inR.filter((r) => r.o).map((r) => Math.abs(r.err))), medOut: median(outR.filter((r) => r.o).map((r) => Math.abs(r.err))),
      pairsOk: pairs.filter((x) => x.ok).length };
  }
  const NAMES = Object.keys(OUT), BASE = NAMES[0];

  // ---------------------------------------------------------------- charts
  const COL = { ref: "#17181c", v: ["#b06d00", "#2f5bea"], band: "#e3f4ea" };
  function lineChart(o) {
    const W = 460, Ht = 250, m = { l: 52, r: 12, t: 14, b: 40 }, iw = W - m.l - m.r, ih = Ht - m.t - m.b;
    const ys = o.series[0].ys.filter(isFinite).concat(o.marker ? [o.marker.y] : []), all = o.series.flatMap((s) => s.ys).filter(isFinite);
    let y0 = Math.min(...ys), y1 = Math.max(...ys); const span = y1 - y0 || Math.abs(y1) * 0.1 || 1;
    y0 = Math.max(Math.min(...all), y0 - 0.3 * span); y1 = Math.min(Math.max(...all), y1 + 0.3 * span); const pad = (y1 - y0) * 0.06; y0 -= pad; y1 += pad;   // other curves are clipped
    const x0 = o.xs[0], x1 = o.xs[o.xs.length - 1], X = (x) => m.l + ((x - x0) / (x1 - x0)) * iw, Y = (y) => m.t + (1 - (y - y0) / (y1 - y0)) * ih;
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="${esc(o.aria)}">`;
    if (o.band) { const a = Math.max(o.band[0], x0), b = Math.min(o.band[1], x1); if (b >= a) s += `<rect x="${X(a)}" y="${m.t}" width="${Math.max(X(b) - X(a), 2)}" height="${ih}" fill="${COL.band}"/><text x="${(X(a) + X(b)) / 2}" y="${m.t + 12}" font-size="10" text-anchor="middle" fill="#1f7a4d">trained range</text>`; }
    for (let i = 0; i <= 4; i++) { const y = y0 + ((y1 - y0) * i) / 4; s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(y)}" y2="${Y(y)}" stroke="#eceae4"/><text x="${m.l - 6}" y="${Y(y) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${fx(y, o.ydp)}</text>`; }
    for (let i = 0; i <= 4; i++) { const x = x0 + ((x1 - x0) * i) / 4; s += `<text x="${X(x)}" y="${Ht - 22}" font-size="10" text-anchor="middle" fill="#5d6170">${fx(x, o.xdp)}</text>`; }
    s += `<text x="${m.l + iw / 2}" y="${Ht - 4}" font-size="11" text-anchor="middle" fill="#5d6170">${esc(o.xlabel)}</text>`;
    for (const se of o.series) {
      if (o.discrete) se.ys.forEach((y, i) => { if (isFinite(y)) s += `<circle cx="${X(o.xs[i])}" cy="${Y(Math.max(Math.min(y, y1), y0))}" r="${se.w > 2 ? 4.5 : 3.5}" fill="${se.color}" opacity="${se.w > 2 ? 1 : 0.75}"/>`; });
      else { const d = se.ys.map((y, i) => (isFinite(y) ? `${X(o.xs[i]).toFixed(1)},${Y(Math.max(Math.min(y, y1), y0)).toFixed(1)}` : null)).filter(Boolean).join(" "); s += `<polyline points="${d}" fill="none" stroke="${se.color}" stroke-width="${se.w || 2}" ${se.dash ? `stroke-dasharray="${se.dash}"` : ""}/>`; }
    }
    if (o.marker) s += `<line x1="${X(o.marker.x)}" x2="${X(o.marker.x)}" y1="${m.t}" y2="${m.t + ih}" stroke="#b3261e" stroke-dasharray="3 3"/><text x="${X(o.marker.x) + 4}" y="${m.t + ih - 6}" font-size="10" fill="#b3261e">${esc(o.marker.label)}</text>`;
    s += "</svg>";
    return s + `<div class="row small" style="gap:14px">${o.series.map((se) => `<span><span style="display:inline-block;width:14px;height:3px;background:${se.color};vertical-align:middle"></span> ${esc(se.name)}</span>`).join("")}</div>`;
  }
  const SWEEP = {
    Fn: { label: "Froude number Fn", lo: 0.12, hi: 0.35, n: 47, dp: 2, set: (d, x) => ({ ...d, Fn: x }), band: () => [0.14, 0.27] },
    T: { label: "Draught T (m), beam fixed", lo: 7.5, hi: 15.5, n: 41, dp: 1, set: (d, x) => ({ ...d, T: x }), band: (d) => [d.B / 3.6, d.B / 2.6] },
    bulb: { label: "Bulb volume (% of displacement)", lo: 0, hi: 2, n: 21, dp: 1, set: (d, x) => ({ ...d, bulb: x }), band: () => [0, 0] },
    spike: { label: "Waterline curvature spike (°)", lo: 0, hi: 5, n: 26, dp: 1, set: (d, x) => ({ ...d, spike: x }), band: () => [0, SMOOTH_SPIKE] },
    J: { label: "Advance ratio J", lo: 0.3, hi: 0.9, n: 31, dp: 2, set: (d, x) => ({ ...d, J: x }), band: (d) => [0.3, 0.72 * d.PD] },
    Z: { label: "Blade count Z", lo: 3, hi: 7, n: 5, dp: 0, discrete: true, set: (d, x) => ({ ...d, Z: x }), band: () => [3, 5] },
    alpha: { label: "Angle of attack (°)", lo: 0.5, hi: 15, n: 59, dp: 1, set: (d, x) => ({ ...d, alpha: x }), band: () => [1, 10] },
  };
  function caseChart(c, cur) {
    const F = FAM[c.fam];
    if (c.pair) {
      const P = PAIRS.find((p) => p.id === c.pair), rowsL = [["Reference", P.a.ref, P.b.ref, COL.ref]].concat(NAMES.map((n, i) => [n.replace(" (synthetic)", ""), MODELS[n][c.fam].predict(P.a.d).value, MODELS[n][c.fam].predict(P.b.d).value, COL.v[i % 2]]));
      if (cur === "__own" && PASTED && PASTED[P.a.id] && PASTED[P.b.id]) rowsL.push(["Pasted", +PASTED[P.a.id].value, +PASTED[P.b.id].value, "#5d6170"]);
      const W = 460, rh = 44, Ht = 30 + rowsL.length * rh, l = 112, r = 70, iw = W - l - r; const all = rowsL.flatMap((x) => [x[1], x[2]]); let lo = Math.min(...all), hi = Math.max(...all); const pd = (hi - lo) * 0.12 || 1; lo -= pd; hi += pd;
      const X = (v) => l + ((v - lo) / (hi - lo)) * iw;
      let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Pair ${esc(c.pair)}: design a against design b for the reference and each version">`;
      rowsL.forEach(([n, a, b, col], i) => { const y = 24 + i * rh, refOrder = better(c.fam, P.a.ref, P.b.ref), ok = better(c.fam, a, b) === refOrder;
        s += `<text x="0" y="${y + 4}" font-size="11" fill="#17181c">${esc(n)}</text><line x1="${X(a)}" x2="${X(b)}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="2"/><circle cx="${X(a)}" cy="${y}" r="5" fill="#fff" stroke="${col}" stroke-width="2"/><circle cx="${X(b)}" cy="${y}" r="5" fill="${col}"/>
        <text x="${X(a)}" y="${y - 9}" font-size="9" text-anchor="middle" fill="#5d6170">a</text><text x="${X(b)}" y="${y - 9}" font-size="9" text-anchor="middle" fill="#5d6170">b</text>
        <text x="${W - r + 8}" y="${y + 4}" font-size="11" fill="${i === 0 ? "#17181c" : ok ? "#1f7a4d" : "#b3261e"}">${i === 0 ? "" : ok ? "same order" : "flipped"}</text>`; });
      s += `<text x="${l}" y="${Ht - 4}" font-size="10" fill="#5d6170">${fx(lo, F.dp)}</text><text x="${W - r}" y="${Ht - 4}" font-size="10" text-anchor="end" fill="#5d6170">${fx(hi, F.dp)} ${esc(F.unit)}</text></svg>`;
      return `<div class="label">${esc(F.out)} of the pair (${F.better} is better)</div>` + s + `<div class="note small">Open circle: design a. Filled: design b.</div>`;
    }
    const sw = SWEEP[c.sweep], xs = [...Array(sw.n)].map((_, i) => sw.lo + ((sw.hi - sw.lo) * i) / (sw.n - 1));
    const series = [{ name: "Reference (stand-in solver)", color: COL.ref, ys: xs.map((x) => F.value(sw.set(c.d, x))), w: 2.5 }]
      .concat(NAMES.map((n, i) => ({ name: n.replace(" (synthetic)", ""), color: COL.v[i % 2], dash: "5 4", w: cur === n ? 3 : 1.6, ys: xs.map((x) => MODELS[n][c.fam].predict(sw.set(c.d, x)).value) })));
    const xNow = c.sweep === "spike" ? c.d.spike : c.d[c.sweep];
    return `<div class="label">${esc(F.out)}${F.unit ? " (" + esc(F.unit) + ")" : ""} as ${esc(sw.label.split(" (")[0].toLowerCase())} changes, rest of ${esc(c.id)} fixed</div>` +
      lineChart({ xs, series, band: sw.band(c.d), marker: { x: xNow, y: c.ref, label: c.id }, xlabel: sw.label, xdp: sw.dp, ydp: F.dp, discrete: sw.discrete, aria: `${F.out} of ${c.id} against ${sw.label}` });
  }
  function waterline(c) {
    const pts = wlCurve(c.id === "H06" ? 0 : null), sp = spike(pts, c.d.L, c.d.B), W = 460, Ht = 110, X = (x) => 10 + x * (W - 20), Y = (y) => Ht - 14 - y * (Ht - 30);
    const at = pts[Math.round(sp.at * (pts.length - 1))];
    return `<div class="label" style="margin-top:12px">Waterline half-breadth (cubic B-spline), curvature spike ${sp.deg.toFixed(sp.deg < 0.1 ? 4 : 2)}°</div><svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Waterline of ${esc(c.id)}"><polyline points="${pts.map((p) => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ")}" fill="none" stroke="#17181c" stroke-width="1.6"/><line x1="10" x2="${W - 10}" y1="${Y(0)}" y2="${Y(0)}" stroke="#e3e1da"/>${sp.deg > 1 ? `<circle cx="${X(at[0])}" cy="${Y(at[1])}" r="7" fill="none" stroke="#b3261e" stroke-width="2"/><text x="${X(at[0])}" y="${Y(at[1]) + 22}" font-size="10" text-anchor="middle" fill="#b3261e">corner</text>` : ""}<text x="10" y="${Ht - 2}" font-size="10" fill="#5d6170">stern</text><text x="${W - 10}" y="${Ht - 2}" font-size="10" text-anchor="end" fill="#5d6170">bow</text></svg>`;
  }

  // ---------------------------------------------------------------- rendering
  const $ = (id) => document.getElementById(id);
  const st = { v: NAMES[NAMES.length - 1], sel: "H06" };
  let PASTED = null;
  const VCLS = { ok: "good", caught: "good", lucky: "warn", "false alarm": "warn", "confident and wrong": "bad", "no output": "bad" };
  const show = (c, v) => (isFinite(v) ? (+v).toFixed(FAM[c.fam].dp) + (FAM[c.fam].unit ? " " + FAM[c.fam].unit : "") : "n/a");
  function outputs() { return st.v === "__own" ? PASTED || {} : OUT[st.v]; }
  function render() {
    $("cmr-tabs").innerHTML = NAMES.map((n) => `<button class="${n === st.v ? "on" : ""}" data-v="${esc(n)}">${esc(n)}</button>`).join("") + (PASTED ? `<button class="${st.v === "__own" ? "on" : ""}" data-v="__own">Pasted output</button>` : "");
    const s = score(outputs()), b = st.v === BASE ? null : score(OUT[BASE]);
    $("cmr-vnote").textContent = st.v === "__own" ? "Your pasted output, scored against the same references and hand marks." : VERSIONS[st.v].note;
    const card = (lab, val, note, col) => `<div class="card"><div class="label">${lab}</div><div class="stat"${col ? ` style="color:${col}"` : ""}>${val}</div><div class="note">${note}</div></div>`;
    $("cmr-stats").innerHTML =
      card("Confident and wrong", s.confWrong, `Not flagged, and further from the reference than the tolerance (hull ${FAM.hull.tol}%, propeller ${FAM.prop.tol}%, foil ${FAM.foil.tol}%).${s.noOut ? ` ${s.noOut} cases had no output.` : ""}`, s.confWrong ? "var(--bad)" : "var(--good)") +
      card("In range and within tolerance", `${s.inOk}/${s.nIn}`, `Cases marked in range by hand. Median error ${fx(s.medIn, 2)}%.`) +
      card("Out-of-range cases flagged", `${s.caught}/${s.nOut}`, `${s.falseAlarm} false alarm${s.falseAlarm === 1 ? "" : "s"} on in-range cases. Median error out of range ${fx(s.medOut, 1)}%.`, s.caught === s.nOut ? "var(--good)" : "var(--warn)") +
      card("Design pairs in the right order", `${s.pairsOk}/${s.pairs.length}`, s.pairs.filter((x) => !x.ok).length ? "Flipped: " + s.pairs.filter((x) => !x.ok).map((x) => x.p.id).join(", ") + "." : "Every pair ordered like the reference.") +
      card("Would pick the wrong design", s.pairs.filter((x) => !x.ok && !s.by[x.p.a.id].flag && !s.by[x.p.b.id].flag).length, "Pairs ordered wrongly with neither design flagged.") +
      card(b ? "Against " + esc(BASE.replace(" (synthetic)", "")) : "Baseline", b ? (() => { const fixed = s.rows.filter((r, i) => !r.bad && b.rows[i].bad).length + s.pairs.filter((x, i) => x.ok && !b.pairs[i].ok).length, broke = s.rows.filter((r, i) => r.bad && !b.rows[i].bad).length + s.pairs.filter((x, i) => !x.ok && b.pairs[i].ok).length; return `${fixed} fixed · ${broke} broken`; })() : "-", b ? "Cases and pairs that changed from bad to good, or good to bad." : "Pick another version to compare.");
    if (b) {
      const broke = s.rows.filter((r, i) => r.bad && !b.rows[i].bad).map((r) => `${r.c.id} (${r.verdict})`).concat(s.pairs.filter((x, i) => !x.ok && b.pairs[i].ok).map((x) => `pair ${x.p.id} flipped`));
      const fixed = s.rows.filter((r, i) => !r.bad && b.rows[i].bad).map((r) => `${r.c.id} (now ${r.verdict})`).concat(s.pairs.filter((x, i) => x.ok && !b.pairs[i].ok).map((x) => `pair ${x.p.id} ordered`));
      $("cmr-reg").innerHTML = `${fixed.length ? `<span class="pill good">fixed</span> ${esc(fixed.join(", "))} ` : ""}${broke.length ? `<span class="pill bad">newly broken</span> ${esc(broke.join(", "))}` : ""}`;
    } else $("cmr-reg").innerHTML = "";
    $("cmr-table").innerHTML = `<thead><tr><th>Case</th><th>Trap</th><th>Hand mark</th><th>Reference</th><th>Prediction</th><th>Error</th><th>Flag</th><th>Verdict</th></tr></thead><tbody>` +
      s.rows.map((r) => `<tr data-id="${r.c.id}" style="cursor:pointer${r.c.id === st.sel ? ";background:var(--accent-soft)" : ""}"><td class="mono">${r.c.id}</td><td class="small">${esc(r.c.trap)}</td><td><span class="pill ${r.c.hand === "in" ? "info" : "warn"}">${r.c.hand}</span></td><td class="mono">${show(r.c, r.c.ref)}</td><td class="mono">${r.o ? show(r.c, r.o.value) : "none"}</td><td class="mono">${r.o ? (r.err >= 0 ? "+" : "") + r.err.toFixed(1) + "%" : ""}</td><td>${r.flag ? '<span class="pill warn">flagged</span>' : ""}</td><td><span class="pill ${VCLS[r.verdict]}">${r.verdict}</span></td></tr>`).join("") + `</tbody>`;
    $("cmr-pairs").innerHTML = s.pairs.map((x) => `<span style="margin-right:14px"><b>${x.p.id}</b> (${esc(x.p.trap)}): reference gap ${x.refGap >= 0 ? "+" : ""}${x.refGap.toFixed(2)}%, predicted ${isFinite(x.gap) ? (x.gap >= 0 ? "+" : "") + x.gap.toFixed(2) + "%" : "n/a"} <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "same order" : "flipped"}</span></span>`).join("");
    $("cmr-case").innerHTML = CASES.map((c) => `<option value="${c.id}"${c.id === st.sel ? " selected" : ""}>${c.id}: ${esc(c.title)}</option>`).join("");
    const c = CASES.find((x) => x.id === st.sel), F = FAM[c.fam];
    $("cmr-chart").innerHTML = caseChart(c, st.v) + (c.fam === "hull" ? waterline(c) : "");
    const desc = c.fam === "hull" ? [["Fn", c.d.Fn, 3, [0.14, 0.27]], ["Speed (kn)", c.d.Fn * Math.sqrt(G * c.d.L) * 3600 / 1852, 1, null], ["Cb", c.d.Cb, 3, [0.6, 0.8]], ["B/T", c.d.B / c.d.T, 2, [2.6, 3.6]], ["L/B", c.d.L / c.d.B, 2, [5.4, 7.2]], ["L, B, T (m)", `${c.d.L}, ${c.d.B}, ${c.d.T}`, null, null], ["Bulb (% displ.)", c.d.bulb, 1, [0, 0], true], ["Curvature spike (°)", c.d.spike, 3, [0, SMOOTH_SPIKE], true]]
      : c.fam === "prop" ? [["Blades Z", c.d.Z, 0, [3, 5]], ["P/D", c.d.PD, 2, [0.8, 1.4]], ["EAR", c.d.EAR, 2, [0.4, 0.9]], ["J", c.d.J, 2, [0.3, 0.72 * c.d.PD]]]
      : [["Angle (°)", c.d.alpha, 1, [1, 10]], ["Aspect ratio", c.d.AR, 2, [3, 8]], ["t/c", c.d.tc, 3, [0.08, 0.15]], ["Stall angle in the reference (°)", foilRef(c.d).stall, 1, null]];
    const tr = desc.map(([k, v, dp, rg, hidden]) => { const out = rg && typeof v === "number" && (v < rg[0] - 1e-9 || v > rg[1] + 1e-9); return `<tr><td class="small">${esc(k)}${hidden ? ' <span class="note">(not a surrogate input)</span>' : ""}</td><td class="mono">${typeof v === "number" ? v.toFixed(dp) : esc(v)}</td><td class="small note">${rg ? (rg[0] === rg[1] ? fx(rg[0], dp) + " only" : fx(rg[0], dp) + " to " + fx(rg[1], dp)) : ""}</td><td>${out ? '<span class="pill bad">outside</span>' : ""}</td></tr>`; }).join("");
    const preds = NAMES.map((n) => { const o = OUT[n][c.id], e = (100 * (o.value - c.ref)) / Math.abs(c.ref); return `<div class="small">${esc(n.replace(" (synthetic)", ""))}: <span class="mono">${show(c, o.value)}</span> (${e >= 0 ? "+" : ""}${e.toFixed(1)}%)${o.flag ? ` <span class="pill warn">flagged</span> <span class="note">${esc(o.why)}</span>` : ""}</div>`; }).join("");
    $("cmr-info").innerHTML = `<div class="label">${esc(F.label)} ${esc(c.id)} · ${esc(c.trap)}</div><h3>${esc(c.title)}</h3>
      <div class="small" style="margin:6px 0"><span class="pill ${c.hand === "in" ? "info" : "warn"}">marked ${c.hand} of range by hand</span> ${esc(c.note)}</div>
      <div class="tablewrap" style="margin:10px 0"><table><thead><tr><th>Descriptor</th><th>Value</th><th>Training data</th><th></th></tr></thead><tbody>${tr}</tbody></table></div>
      <div class="small"><b>Reference ${esc(F.out.toLowerCase())}</b>: <span class="mono">${show(c, c.ref)}</span></div>${preds}`;
  }
  function init() {
    $("cmr-tabs").onclick = (e) => { const t = e.target.closest("button"); if (t) { st.v = t.dataset.v; render(); } };
    $("cmr-table").onclick = (e) => { const t = e.target.closest("tr[data-id]"); if (t) { st.sel = t.dataset.id; render(); } };
    $("cmr-case").onchange = (e) => { st.sel = e.target.value; render(); };
    $("cmr-json").value = JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, { value: OUT[NAMES[NAMES.length - 1]][c.id].value, flag: OUT[NAMES[NAMES.length - 1]][c.id].flag }])), null, 1);
    $("cmr-score").onclick = () => { try { const j = JSON.parse($("cmr-json").value); if (!j || typeof j !== "object") throw new Error("expected an object keyed by case id"); PASTED = j; st.v = "__own"; $("cmr-err").textContent = ""; render(); } catch (err) { $("cmr-err").textContent = "That is not valid JSON: " + err.message; } };
    render();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
