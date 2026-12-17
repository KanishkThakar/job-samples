/* Experiment suggestion backtest (demo). Past formulation campaigns are replayed in time order. Every strategy starts
   from the same first lab experiments and may only pick its next experiment from recipes whose results are on record,
   so no result is invented. Strategies: the lab's real order, random order, one factor at a time from the best recipe
   so far, and a Gaussian-process suggester that picks the recipe most likely to meet every target property.
   Campaigns, recipes, measurements and the "true" property functions are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const MAX_LAB = 90, CAP = 80, N_CAND = 300, N_LOCAL = 150, RANDOM_REPS = 300;

  // Synthetic campaigns. truth() is the hidden "physics" used only to create the lab record; strategies never call it.
  const F = (k, label, unit, lo, hi, dp) => ({ k, label, unit, lo, hi, dp });
  const CAMPAIGNS = [
    { id: "uv", name: "UV-curing clear coat for wood floors", seed: 15,
      factors: [F("olig", "Oligomer", "parts", 30, 60, 1), F("dil", "Reactive diluent", "parts", 10, 40, 1), F("pi", "Photoinitiator", "parts", 1, 6, 2), F("sil", "Matting silica", "parts", 0, 8, 1), F("ft", "Film thickness", "µm", 20, 60, 0)],
      props: [
        { k: "visc", label: "Viscosity", unit: "mPa·s", lo: 700, hi: 1600, log: true, sd: 0.04, tol: 0.1, dp: 0 },
        { k: "cure", label: "Cure time", unit: "s", hi: 2.2, sd: 0.06, tol: 0.2, dp: 2 },
        { k: "gloss", label: "Gloss 60°", unit: "GU", lo: 78, sd: 0.8, tol: 2, dp: 1 },
        { k: "cost", label: "Raw material cost", unit: "€/kg", hi: 7.3, sd: 0, tol: 0.2, dp: 2 }],
      truth: (x) => {
        const visc = 400 * Math.exp(0.045 * (x.olig - 30) - 0.035 * (x.dil - 10) + 0.09 * x.sil);
        const cure = (0.5 + 0.05 * x.ft) * Math.pow(3 / x.pi, 0.7) * (1 + 0.3 * Math.max(0, x.pi - 4) * x.ft / 40);
        const gloss = 93 - 5 * x.sil - 6 * Math.max(0, Math.log(visc / 1200)) - 0.2 * Math.max(0, 30 - x.ft);
        const cost = (7.5 * x.olig + 4.2 * x.dil + 24 * x.pi + 3 * x.sil) / (x.olig + x.dil + x.pi + x.sil);
        return { visc, cure, gloss, cost };
      },
      fixes: { visc: { up: [["olig", 1], ["sil", 1], ["dil", -1]], down: [["dil", 1], ["olig", -1]] }, cure: { down: [["pi", 1], ["ft", -1]] }, gloss: { up: [["sil", -1]] }, cost: { down: [["olig", -1], ["pi", -1], ["dil", 1]] } },
      start: { olig: 40, dil: 30, pi: 2, sil: 4, ft: 40 } },
    { id: "wb", name: "Waterborne interior primer", seed: 3,
      factors: [F("bind", "Binder solids", "%", 15, 35, 1), F("tio2", "TiO₂", "%", 8, 28, 1), F("thick", "Thickener", "%", 0.1, 1.0, 2), F("coal", "Coalescent", "%", 0, 4, 1), F("temp", "Drying temperature", "°C", 8, 30, 0)],
      props: [
        { k: "visc", label: "Viscosity", unit: "mPa·s", lo: 2200, hi: 4800, log: true, sd: 0.04, tol: 0.1, dp: 0 },
        { k: "cr", label: "Contrast ratio", unit: "%", lo: 96.8, sd: 0.12, tol: 0.3, dp: 2 },
        { k: "dry", label: "Dry to touch", unit: "min", hi: 31, sd: 1.0, tol: 2, dp: 1 },
        { k: "mffm", label: "Film-formation margin", unit: "°C", lo: 3, sd: 0.4, tol: 1, dp: 1 },
        { k: "cost", label: "Raw material cost", unit: "€/kg", hi: 1.75, sd: 0, tol: 0.05, dp: 3 }],
      truth: (x) => ({
        visc: 600 * Math.exp(0.035 * (x.bind - 15) + 0.03 * (x.tio2 - 8) + 1.9 * (x.thick - 0.1)),
        cr: 99.2 - 8 * Math.exp(-0.11 * (x.tio2 - 8)) - 0.04 * Math.max(0, 22 - x.bind),
        dry: 22 + 4 * x.coal + 0.8 * Math.max(0, 20 - x.temp) + 8 * x.thick - 0.3 * (x.bind - 25),
        mffm: x.temp - (16 - 3.5 * x.coal),
        cost: (2.4 * x.bind + 3.6 * x.tio2 + 9 * x.thick + 4 * x.coal) / 100 + 0.25 }),
      fixes: { visc: { up: [["thick", 1], ["bind", 1]], down: [["thick", -1]] }, cr: { up: [["tio2", 1]] }, dry: { down: [["coal", -1], ["temp", 1], ["thick", -1]] }, mffm: { up: [["coal", 1], ["temp", 1]] }, cost: { down: [["tio2", -1], ["bind", -1], ["coal", -1]] } },
      start: { bind: 18, tio2: 12, thick: 0.25, coal: 3, temp: 12 } },
    { id: "pu", name: "Two-component polyurethane topcoat", seed: 4,
      factors: [F("idx", "NCO:OH index", "", 0.9, 1.4, 2), F("cat", "Catalyst", "ppm", 0, 400, 0), F("solv", "Solvent", "%", 20, 45, 1), F("thin", "Reactive thinner", "%", 0, 10, 1), F("temp", "Cure temperature", "°C", 20, 60, 0)],
      props: [
        { k: "pot", label: "Pot life", unit: "h", lo: 3, log: true, sd: 0.05, tol: 0.1, dp: 2 },
        { k: "dry", label: "Dry-hard time", unit: "h", hi: 2.8, sd: 0.1, tol: 0.3, dp: 2 },
        { k: "hard", label: "König hardness", unit: "s", lo: 112, sd: 3, tol: 6, dp: 0 },
        { k: "cup", label: "Spray viscosity (flow cup)", unit: "s", lo: 15, hi: 23, sd: 0.4, tol: 1, dp: 1 },
        { k: "voc", label: "VOC", unit: "g/L", hi: 420, sd: 0, tol: 10, dp: 0 }],
      truth: (x) => ({
        pot: 8 * Math.exp(-0.006 * x.cat) * (1 + 0.02 * (x.solv - 30)) * Math.exp(-0.8 * (x.idx - 1)),
        dry: 10 * Math.exp(-0.004 * x.cat) * Math.exp(-0.035 * (x.temp - 20)) * (1 + 0.015 * (x.solv - 30)),
        hard: 60 + 70 * (1 - Math.exp(-3 * (x.idx - 0.85))) + 0.6 * (x.temp - 20) - 4 * x.thin,
        cup: 14 + 30 * Math.exp(-0.06 * (x.solv - 20)) - 0.6 * x.thin,
        voc: 9 * x.solv + 40 }),
      fixes: { pot: { up: [["cat", -1], ["solv", 1], ["idx", -1]] }, dry: { down: [["cat", 1], ["temp", 1]] }, hard: { up: [["idx", 1], ["temp", 1], ["thin", -1]] }, cup: { down: [["solv", 1], ["thin", 1]], up: [["solv", -1], ["thin", -1]] }, voc: { down: [["solv", -1]] } },
      start: { idx: 1.0, cat: 100, solv: 30, thin: 0, temp: 25 } },
  ];

  // Distance to target: sum over selected properties of the violation divided by the property's tolerance.
  function viol(p, y) { const v = p.log ? Math.log(y) : y, lo = p.lo === undefined ? -Infinity : p.log ? Math.log(p.lo) : p.lo, hi = p.hi === undefined ? Infinity : p.log ? Math.log(p.hi) : p.hi; return (Math.max(0, lo - v) + Math.max(0, v - hi)) / p.tol; }
  const dist = (C, y, sel) => C.props.reduce((s, p) => s + (sel[p.k] ? viol(p, y[p.k]) : 0), 0);

  // The lab record: an experienced chemist's path. Mostly fixes the worst property with a known lever, sometimes screens
  // a new region, sometimes repeats a promising recipe. Results carry measurement noise. The campaign stops two
  // confirmation runs after the first recipe that meets every target.
  const clampF = (f, v) => Math.min(f.hi, Math.max(f.lo, v));
  const roundX = (C, x) => { for (const f of C.factors) x[f.k] = +clampF(f, x[f.k]).toFixed(f.dp); return x; };
  const measure = (C, x, r) => { const t = C.truth(x), y = {}; for (const p of C.props) y[p.k] = p.log ? t[p.k] * Math.exp(p.sd * gauss(r)) : t[p.k] + p.sd * gauss(r); return y; };
  function labRecord(C) {
    const r = rng(C.seed), all = Object.fromEntries(C.props.map((p) => [p.k, true])), runs = []; let stopAt = Infinity;
    for (let i = 0; i < MAX_LAB && i < stopAt; i++) {
      let x;
      const best = runs.length ? runs.reduce((a, b) => (dist(C, b.y, all) <= dist(C, a.y, all) ? b : a)) : null;
      if (i === 0) x = { ...C.start };
      else if (stopAt < Infinity) x = Object.fromEntries(C.factors.map((f) => [f.k, best.x[f.k] + 0.02 * (f.hi - f.lo) * gauss(r)]));
      else {
        const u = r();
        if (u < 0.16) x = Object.fromEntries(C.factors.map((f) => [f.k, f.lo + (f.hi - f.lo) * r()]));
        else if (u < 0.26) x = Object.fromEntries(C.factors.map((f) => [f.k, best.x[f.k] + 0.04 * (f.hi - f.lo) * gauss(r)]));
        else {
          const base = r() < 0.7 ? best : runs[runs.length - 1];
          const vs = C.props.map((p) => ({ p, v: viol(p, base.y[p.k]) })).filter((o) => o.v > 0);
          x = { ...base.x };
          const tot = vs.reduce((s, o) => s + o.v, 0); let a = r() * tot, pick = vs[0];
          for (const o of vs) { a -= o.v; if (a <= 0) { pick = o; break; } }
          const p = pick.p, below = p.lo !== undefined && base.y[p.k] < p.lo, levers = (C.fixes[p.k] || {})[below ? "up" : "down"];
          if (levers) { const [fk, sign] = levers[Math.floor(r() * levers.length)]; const f = C.factors.find((q) => q.k === fk); x[fk] += sign * (0.06 + 0.14 * r()) * (f.hi - f.lo); }
        }
      }
      roundX(C, x);
      const y = measure(C, x, r);
      runs.push({ n: i + 1, x, y });
      if (stopAt === Infinity && dist(C, y, all) === 0) stopAt = i + 3;
    }
    return runs;
  }

  // Small Gaussian process (RBF kernel on factors scaled to 0..1), length scale chosen by marginal likelihood.
  function chol(A) { const n = A.length, L = A.map(() => new Float64Array(n)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; if (i === j) { if (s <= 0) return null; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j]; } return L; }
  const fwd = (L, b) => { const n = b.length, z = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * z[k]; z[i] = s / L[i][i]; } return z; };
  const bwd = (L, z) => { const n = z.length, x = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = z[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; } return x; };
  const sq = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return s; };
  function fitGP(X, yRaw, noise) {
    const n = yRaw.length, m = yRaw.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(yRaw.reduce((a, b) => a + (b - m) ** 2, 0) / n) || 1;
    const y = yRaw.map((v) => (v - m) / sd); let best = null;
    for (const ell of [0.15, 0.25, 0.4, 0.6, 1.0]) {
      const K = X.map((a, i) => X.map((b, j) => Math.exp(-sq(a, b) / (2 * ell * ell)) + (i === j ? noise + 1e-6 : 0)));
      const L = chol(K); if (!L) continue;
      const alpha = bwd(L, fwd(L, y)); let ll = 0; for (let i = 0; i < n; i++) ll -= 0.5 * y[i] * alpha[i] + Math.log(L[i][i]);
      if (!best || ll > best.ll) best = { ll, ell, L, alpha };
    }
    return { predict(x) { const k = X.map((a) => Math.exp(-sq(a, x) / (2 * best.ell * best.ell))); let mu = 0; for (let i = 0; i < n; i++) mu += k[i] * best.alpha[i]; const v = fwd(best.L, k); let s2 = 1 + noise; for (let i = 0; i < n; i++) s2 -= v[i] * v[i]; return { mu: m + sd * mu, s: sd * Math.sqrt(Math.max(s2, 1e-9)) }; } };
  }
  function erf(x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const logPhi = (z) => (z > -5 ? Math.log(Math.max(Phi(z), 1e-300)) : -z * z / 2 - Math.log(-z) - 0.5 * Math.log(2 * Math.PI));
  // log P(lo <= value <= hi) under a normal prediction; tails handled in log space so tiny chances still rank.
  function logPin(mu, s, lo, hi) { const a = (lo - mu) / s, b = (hi - mu) / s; if (a === -Infinity) return logPhi(b); if (b === Infinity) return logPhi(-a); const p = Phi(b) - Phi(a); return p > 1e-12 ? Math.log(p) : mu > hi ? logPhi(b) : logPhi(-a); }
  const bound = (p, v) => (v === undefined ? (p.lo === v ? -Infinity : Infinity) : p.log ? Math.log(v) : v);

  // Suggester: fit one GP per selected property on the experiments run so far, then pick the candidate recipe with
  // the highest predicted probability that every selected target is met.
  const norm = (C, x) => C.factors.map((f) => (x[f.k] - f.lo) / (f.hi - f.lo));
  function suggest(C, runs, cands, used, sel) {
    const props = C.props.filter((p) => sel[p.k]), X = runs.map((e) => norm(C, e.x));
    const gps = props.map((p) => fitGP(X, runs.map((e) => (p.log ? Math.log(e.y[p.k]) : e.y[p.k])), p.sd === 0 ? 1e-4 : 0.02));
    let bestI = -1, bestL = -Infinity;
    cands.forEach((c, i) => { if (used.has(i)) return; const xn = norm(C, c); let lp = 0; props.forEach((p, j) => { const { mu, s } = gps[j].predict(xn); lp += logPin(mu, s, p.lo === undefined ? -Infinity : bound(p, p.lo), p.hi === undefined ? Infinity : bound(p, p.hi)); }); if (lp > bestL) { bestL = lp; bestI = i; } });
    return { i: bestI, logp: bestL };
  }

  // Mode "pool": only recipes on record can be picked, so every result shown is a recorded lab result.
  function poolGP(C, pool, k, sel) {
    const order = pool.slice(0, k).map((_, i) => i), trace = [];
    while (order.length < pool.length) { const s = suggest(C, order.map((i) => pool[i]), pool.map((e) => e.x), new Set(order), sel); order.push(s.i); trace.push({ e: pool[s.i], logp: s.logp }); if (dist(C, pool[s.i].y, sel) === 0) break; }
    return { runs: order.map((i) => pool[i]), trace };
  }
  function poolOFAT(C, pool, k, sel) {
    const order = pool.slice(0, k).map((_, i) => i), Xn = pool.map((e) => norm(C, e.x)); let fi = 0, misses = 0;
    while (order.length < pool.length) {
      const seen = new Set(order), best = order.reduce((a, i) => (dist(C, pool[i].y, sel) < dist(C, pool[a].y, sel) ? i : a), order[0]);
      if (dist(C, pool[best].y, sel) === 0) break;
      let pick = -1, pd = Infinity;
      for (let i = 0; i < pool.length; i++) { if (seen.has(i) || Math.abs(Xn[i][fi] - Xn[best][fi]) < 0.05) continue; let d = 0; for (let j = 0; j < Xn[i].length; j++) if (j !== fi) d += (Xn[i][j] - Xn[best][j]) ** 2; if (d < pd) { pd = d; pick = i; } }
      fi = (fi + 1) % C.factors.length;
      if (pick < 0) { if (++misses >= C.factors.length) { order.push(pool.findIndex((_, i) => !seen.has(i))); misses = 0; } continue; }
      misses = 0; order.push(pick);
    }
    return { runs: order.map((i) => pool[i]) };
  }
  function poolRandom(C, pool, k, sel, r) {
    const rest = pool.map((_, i) => i).slice(k); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    return { runs: pool.slice(0, k).concat(rest.map((i) => pool[i])) };
  }
  // Mode "model": a suggested recipe is "measured" on the synthetic property model, so any recipe can be tried.
  function candidates(C) { const r = rng(C.seed + 1000); return Array.from({ length: N_CAND }, () => roundX(C, Object.fromEntries(C.factors.map((f) => [f.k, f.lo + (f.hi - f.lo) * r()])))); }
  function modelGP(C, pool, k, sel) {
    const runs = pool.slice(0, k), trace = [], global = candidates(C), used = new Set(), r = rng(C.seed + 2000), rl = rng(C.seed + 4000);
    while (runs.length < CAP && !runs.some((e) => dist(C, e.y, sel) === 0)) {
      // Candidates: a fixed spread over the whole factor space plus fresh variations of the three best recipes so far.
      const top = runs.slice().sort((a, b) => dist(C, a.y, sel) - dist(C, b.y, sel)).slice(0, 3);
      const local = Array.from({ length: N_LOCAL }, (_, j) => roundX(C, Object.fromEntries(C.factors.map((f) => [f.k, top[j % top.length].x[f.k] + 0.08 * (f.hi - f.lo) * gauss(rl)]))));
      const cands = global.concat(local), s = suggest(C, runs, cands, used, sel); if (s.i < global.length) used.add(s.i);
      const e = { n: "new", x: cands[s.i], y: measure(C, cands[s.i], r) }; runs.push(e); trace.push({ e, logp: s.logp });
    }
    return { runs, trace };
  }
  function modelOFAT(C, pool, k, sel) {
    const runs = pool.slice(0, k), r = rng(C.seed + 3000);
    let cur = runs.reduce((a, b) => (dist(C, b.y, sel) < dist(C, a.y, sel) ? b : a)), step = 0.2, fi = 0, sinceGain = 0;
    while (runs.length < CAP && dist(C, cur.y, sel) > 0) {
      const f = C.factors[fi]; let improved = false;
      for (const sign of [1, -1]) {
        if (runs.length >= CAP) break;
        const x = roundX(C, { ...cur.x, [f.k]: cur.x[f.k] + sign * step * (f.hi - f.lo) }); if (x[f.k] === cur.x[f.k]) continue;
        const e = { n: "new", x, y: measure(C, x, r) }; runs.push(e);
        if (dist(C, e.y, sel) < dist(C, cur.y, sel)) { cur = e; improved = true; break; }
      }
      sinceGain = improved ? 0 : sinceGain + 1; fi = (fi + 1) % C.factors.length;
      if (sinceGain >= C.factors.length) { step = Math.max(0.025, step / 2); sinceGain = 0; }
    }
    return { runs };
  }
  function modelRandom(C, pool, k, sel, r) {
    const runs = pool.slice(0, k);
    while (runs.length < CAP && !runs.some((e) => dist(C, e.y, sel) === 0)) { const x = roundX(C, Object.fromEntries(C.factors.map((f) => [f.k, f.lo + (f.hi - f.lo) * r()]))); runs.push({ n: "new", x, y: measure(C, x, r) }); }
    return { runs };
  }

  const firstHit = (C, runs, sel) => { const j = runs.findIndex((e) => dist(C, e.y, sel) === 0); return j < 0 ? null : j + 1; };
  const bestCurve = (C, runs, sel) => { let b = Infinity; return runs.map((e) => (b = Math.min(b, dist(C, e.y, sel)))); };
  const quant = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  function backtest(C, k, sel, mode) {
    const pool = labRecord(C), S = mode === "pool" ? { gp: poolGP, ofat: poolOFAT, rnd: poolRandom } : { gp: modelGP, ofat: modelOFAT, rnd: modelRandom };
    const lim = mode === "pool" ? pool.length : CAP, out = { pool, k, lim, inSpec: pool.filter((e) => dist(C, e.y, sel) === 0).length, startHit: pool.slice(0, k).some((e) => dist(C, e.y, sel) === 0) };
    out.lab = { hit: firstHit(C, pool, sel), curve: bestCurve(C, pool, sel) };
    const g = S.gp(C, pool, k, sel); out.gp = { hit: firstHit(C, g.runs, sel), curve: bestCurve(C, g.runs, sel), trace: g.trace };
    const o = S.ofat(C, pool, k, sel); out.ofat = { hit: firstHit(C, o.runs, sel), curve: bestCurve(C, o.runs, sel) };
    const r = rng(777), hits = [], curves = [];
    for (let rep = 0; rep < RANDOM_REPS; rep++) { const rr = S.rnd(C, pool, k, sel, r); const h = firstHit(C, rr.runs, sel); hits.push(h === null ? lim + 1 : h); curves.push(bestCurve(C, rr.runs, sel)); }
    out.rnd = { median: quant(hits, 0.5), p10: quant(hits, 0.1), p90: quant(hits, 0.9), miss: hits.filter((h) => h > lim).length, curve: Array.from({ length: lim }, (_, t) => quant(curves.map((c) => c[Math.min(t, c.length - 1)]), 0.5)) };
    return out;
  }

  const COLORS = { lab: "#c08a2c", gp: "#2f5bea", ofat: "#a15fb0", rnd: "#8b93a7" };
  const NAMES = { lab: "Lab's real order", gp: "Suggester", ofat: "One factor at a time", rnd: "Random (median)" };
  function chart(res) {
    const W = 640, H = 250, L = 46, R = 12, T = 12, B = 32;
    const ends = [res.lab.hit, res.gp.hit, res.ofat.hit, res.rnd.median].map((h) => (h === null || h > res.lim ? res.lim : h));
    const n = Math.min(res.lim, Math.max(...ends) + 3);
    const pad = (c) => Array.from({ length: n }, (_, i) => c[Math.min(i, c.length - 1)]);
    const series = { lab: pad(res.lab.curve), gp: pad(res.gp.curve), ofat: pad(res.ofat.curve), rnd: pad(res.rnd.curve) };
    const tr = (v) => Math.log10(1 + v), hi = Math.max(...Object.values(series).map((c) => tr(c[0]))) * 1.05 || 1;
    const x = (i) => L + (i / Math.max(1, n - 1)) * (W - L - R), y = (v) => T + (1 - tr(v) / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Best distance to target so far by experiment number">`;
    s += `<rect x="${L}" y="${T}" width="${Math.max(0, x(res.k - 1) - L)}" height="${H - T - B}" fill="#f2f1ec"/>`;
    for (const v of [0, 1, 3, 10, 30, 100]) if (tr(v) <= hi) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    const tick = n > 40 ? 10 : 5;
    for (let i = 0; i < n; i++) if ((i + 1) % tick === 0 || i === 0) s += `<text x="${x(i)}" y="${H - 14}" font-size="11" text-anchor="middle" fill="#5d6170">${i + 1}</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${H}" font-size="11" text-anchor="middle" fill="#5d6170">experiments run</text>`;
    for (const [key, c] of Object.entries(series)) s += `<path d="${c.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[key]}" stroke-width="${key === "gp" ? 3 : 1.8}"${key === "rnd" ? ' stroke-dasharray="5 4"' : ""}/>`;
    return s + `</svg><div class="row small" style="gap:14px">${Object.keys(series).map((k) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[k]};vertical-align:middle"></span> ${NAMES[k]}</span>`).join("")}<span class="note">Grey band: the shared starting experiments.</span></div>`;
  }
  const fmtX = (C, x) => C.factors.map((f) => `${f.label} ${x[f.k].toFixed(f.dp)}${f.unit && f.unit !== "parts" ? " " + f.unit : ""}`).join(" · ");
  const fmtY = (C, y, sel) => C.props.filter((p) => sel[p.k]).map((p) => `<span style="color:${viol(p, y[p.k]) === 0 ? "var(--good)" : "var(--bad)"}">${esc(p.label)} ${y[p.k].toFixed(p.dp)}</span>`).join(" · ");
  const hitTxt = (h, lim) => (h === null || h > lim ? `none within ${lim}` : String(h));
  const pTxt = (lp) => { const p = Math.exp(lp); return p >= 0.001 ? (100 * p).toFixed(1) + "%" : p >= 1e-6 ? "&lt;0.1%" : "≈0"; };
  const delta = (h, lab, lim) => (h === null || h > lim || lab === null ? "" : `<span class="pill ${h < lab ? "good" : h > lab ? "bad" : "info"}">${h > lab ? "+" : ""}${h - lab}</span>`);
  const swatch = (k) => `<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${COLORS[k]}"></span>`;

  function getSel(C) { const sel = {}; C.props.forEach((p) => { const el = document.getElementById("ap-p-" + p.k); sel[p.k] = el ? el.checked : true; }); if (!Object.values(sel).some(Boolean)) sel[C.props[0].k] = true; return sel; }
  const specTxt = (p) => (p.lo !== undefined && p.hi !== undefined ? `${p.lo} to ${p.hi} ${p.unit}` : p.lo !== undefined ? `≥ ${p.lo} ${p.unit}` : `≤ ${p.hi} ${p.unit}`);
  function drawTargets() {
    const C = CAMPAIGNS[+document.getElementById("ap-camp").value];
    document.getElementById("ap-targets").innerHTML = C.props.map((p) => `<label class="small" style="white-space:nowrap"><input type="checkbox" id="ap-p-${p.k}" checked> ${esc(p.label)} ${esc(specTxt(p))}</label>`).join("");
    C.props.forEach((p) => (document.getElementById("ap-p-" + p.k).onchange = run));
    document.getElementById("ap-factors").textContent = "Recipe and process factors: " + C.factors.map((f) => `${f.label} ${f.lo} to ${f.hi}${f.unit ? " " + f.unit : ""}`).join(", ") + ".";
  }
  function run() {
    const C = CAMPAIGNS[+document.getElementById("ap-camp").value], k = +document.getElementById("ap-k").value, mode = document.getElementById("ap-mode").value, sel = getSel(C);
    document.getElementById("ap-kv").textContent = k;
    const res = backtest(C, k, sel, mode), lim = res.lim;
    const rows = ["lab", "gp", "ofat"].map((key) => `<tr><td>${swatch(key)} ${NAMES[key]}</td><td class="mono">${hitTxt(res[key].hit, lim)}</td><td>${key === "lab" ? "" : delta(res[key].hit, res.lab.hit, lim)}</td></tr>`).join("")
      + `<tr><td>${swatch("rnd")} Random, ${RANDOM_REPS} repeats</td><td class="mono">${hitTxt(res.rnd.median, lim)} <span class="note">(10th to 90th percentile ${hitTxt(res.rnd.p10, lim)} to ${hitTxt(res.rnd.p90, lim)}${res.rnd.miss ? `; ${res.rnd.miss} repeats never got there` : ""})</span></td><td>${delta(res.rnd.median, res.lab.hit, lim)}</td></tr>`;
    const steps = res.gp.trace.map((t, j) => `<tr><td class="mono">${k + j + 1}</td><td class="small">${t.e.n === "new" ? "new recipe" : `lab run #${t.e.n}`}<div class="note">${esc(fmtX(C, t.e.x))}</div></td><td class="mono">${pTxt(t.logp)}</td><td class="small">${fmtY(C, t.e.y, sel)}</td><td>${dist(C, t.e.y, sel) === 0 ? '<span class="pill good">all met</span>' : '<span class="pill warn">not yet</span>'}</td></tr>`).join("");
    document.getElementById("ap-out").innerHTML = `
      <div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Lab's real path</div><div class="stat">${hitTxt(res.lab.hit, res.pool.length)} <small>experiments to target</small></div><div class="note">Campaign record: ${res.pool.length} runs, ${res.inSpec} meet the selected targets.</div></div>
        <div class="card"><div class="label">Suggester</div><div class="stat">${hitTxt(res.gp.hit, lim)} <small>experiments to target</small></div><div class="note">${mode === "pool" ? "Picks only among recipes on record." : `Picks from ${N_CAND} spread-out recipes plus ${N_LOCAL} variations of its best three.`}</div></div>
        <div class="card"><div class="label">Random ${mode === "pool" ? "order of the record" : "recipes"}</div><div class="stat">${hitTxt(res.rnd.median, lim)} <small>experiments, median</small></div><div class="note">${mode === "pool" ? "Flattered: every recipe on record was already chosen by a chemist." : "Uniform over the factor ranges."}</div></div>
      </div>
      ${res.startHit ? '<p class="err">A shared starting experiment already meets the selected targets: use fewer starting experiments or tick more targets.</p>' : ""}
      <div class="card" style="margin-top:14px"><div class="label">Best distance to target so far (0 means every selected target is met)</div>${chart(res)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Strategy</th><th>Experiments until all selected targets are met</th><th>vs lab</th></tr>${rows}</table></div>
      <details style="margin-top:14px"><summary>The suggester's picks, step by step</summary><div class="tablewrap" style="margin-top:8px"><table><tr><th>#</th><th>Recipe it asked for</th><th>Predicted chance all targets met</th><th>Result (${mode === "pool" ? "recorded" : "property model"})</th><th></th></tr>${steps || '<tr><td colspan="5" class="note">The targets were already met within the shared starting experiments.</td></tr>'}</table></div></details>`;
    summary(k, mode);
  }
  let sumKey = "";
  function summary(k, mode) {
    if (sumKey === k + mode) return; sumKey = k + mode;
    const rows = CAMPAIGNS.map((C) => { const sel = Object.fromEntries(C.props.map((p) => [p.k, true])), res = backtest(C, k, sel, mode), lim = res.lim; return `<tr><td>${esc(C.name)}</td><td class="mono">${hitTxt(res.lab.hit, res.pool.length)}</td><td class="mono">${hitTxt(res.gp.hit, lim)}</td><td class="mono">${hitTxt(res.ofat.hit, lim)}</td><td class="mono">${hitTxt(res.rnd.median, lim)} <span class="note">(${hitTxt(res.rnd.p10, lim)} to ${hitTxt(res.rnd.p90, lim)})</span></td></tr>`; }).join("");
    document.getElementById("ap-sum").innerHTML = `<div class="label" style="margin-top:16px">All three campaigns, every target, first ${k} lab experiments shared, ${mode === "pool" ? "recorded results only" : "property model"}</div><div class="tablewrap"><table><tr><th>Campaign</th><th>Lab</th><th>Suggester</th><th>One factor at a time</th><th>Random median (10th to 90th pct.)</th></tr>${rows}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ap-camp").innerHTML = CAMPAIGNS.map((C, i) => `<option value="${i}">${esc(C.name)}</option>`).join("");
    document.getElementById("ap-camp").oninput = () => { drawTargets(); run(); };
    document.getElementById("ap-k").oninput = run; document.getElementById("ap-mode").oninput = run;
    drawTargets(); run();
  });
})();
