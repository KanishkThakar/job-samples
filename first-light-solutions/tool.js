/* Active learning backtest for adsorbent discovery (demo). A synthetic library of adsorbents in five material families,
   each measured for three gas separations. One family (or one gas pair) is hidden; a Gaussian process trained on the rest
   proposes candidates in silico, a simulated lab measures them round by round, and the selection strategy is compared with
   random and greedy picks on how many experiments it takes to find the top adsorbents. It also reports how calibrated the
   model's uncertainty is on the hidden family against a random split of familiar data.
   Every material, descriptor and selectivity here is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const sig = (x) => 1 / (1 + Math.exp(-x));

  // ---------- Synthetic library ----------
  const PER_FAMILY = 24, NOISE = 0.12;
  const FAMILIES = [
    { key: "zeo", name: "Zeolite", code: "ZE", d: [3.0, 7.5], q: [0.45, 1.0], h: [0.0, 0.4], off: 0.25 },
    { key: "mof", name: "MOF", code: "MF", d: [3.4, 12], q: [0.2, 0.9], h: [0.2, 0.8], off: 0.15 },
    { key: "carb", name: "Activated carbon", code: "AC", d: [4.0, 15], q: [0.0, 0.25], h: [0.7, 1.0], off: -0.35 },
    { key: "amine", name: "Amine-grafted silica", code: "AS", d: [6, 20], q: [0.3, 0.8], h: [0.1, 0.5], off: 0.0 },
    { key: "cof", name: "COF", code: "CF", d: [8, 25], q: [0.05, 0.6], h: [0.3, 0.9], off: -0.1 },
  ];
  // Kinetic diameters (Å) are rounded textbook values; "polar contrast" is a synthetic descriptor of this demo.
  const PAIRS = [
    { key: "co2n2", name: "CO2/N2", da: 3.3, db: 3.64, pol: 1.0 },
    { key: "co2ch4", name: "CO2/CH4", da: 3.3, db: 3.8, pol: 0.85 },
    { key: "c2", name: "C2H4/C2H6", da: 3.9, db: 4.4, pol: 0.45 },
  ];
  // Synthetic truth: ln(selectivity) at one fixed operating condition.
  function truth(m, p) {
    const f = FAMILIES[m.fam];
    const sieve = 2.0 * sig((p.db - m.d) / 0.12) * sig((m.d - p.da + 0.15) / 0.12);
    const confine = 0.8 * Math.exp(-((m.d - 1.35 * p.db) ** 2) / (2 * 1.1 ** 2));
    const affinity = 1.7 * p.pol * m.q - 0.5 * p.pol * m.h;
    const area = 0.35 * (1 - p.pol) * (m.sa - 2000) / 1500;
    // Family-by-gas chemistry the other families never show (the part a held-out family has to reveal in the lab).
    let special = 0;
    if (f.key === "amine") special = p.key === "c2" ? -0.3 : 2.2 * (m.q - 0.3) * (1 + 0.6 * Math.sin(3 * m.h));
    if (f.key === "mof" && p.key === "c2") special = 1.4 * m.q * m.q;
    return 1.0 + f.off + sieve + confine + affinity + area + special;
  }
  function makeLibrary() {
    const r = rng(20261218), mats = [];
    FAMILIES.forEach((f, fi) => {
      for (let i = 0; i < PER_FAMILY; i++) {
        const u = (a) => a[0] + (a[1] - a[0]) * r();
        mats.push({ id: `${f.code}-${901 + i}`, fam: fi, d: +u(f.d).toFixed(2), q: +u(f.q).toFixed(2), h: +u(f.h).toFixed(2), sa: Math.round(500 + 3000 * r()) });
      }
    });
    const rows = [];
    mats.forEach((m) => PAIRS.forEach((p, pi) => { const t = truth(m, p); rows.push({ m, pi, t, y: t + NOISE * gauss(r) }); }));
    return { mats, rows };
  }
  const LIB = makeLibrary();
  // Features for the model: pore diameter, site strength, hydrophobicity, surface area, family one-hot, gas descriptors.
  const CONT = [(x) => x.m.d, (x) => x.m.q, (x) => x.m.h, (x) => x.m.sa, (x) => PAIRS[x.pi].da, (x) => PAIRS[x.pi].db, (x) => PAIRS[x.pi].pol];
  const stats = CONT.map((f) => { const v = LIB.rows.map(f); const mu = v.reduce((a, b) => a + b, 0) / v.length; const sd = Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length) || 1; return [mu, sd]; });
  LIB.rows.forEach((x) => { x.f = CONT.map((f, i) => (f(x) - stats[i][0]) / stats[i][1]); x.oh = x.m.fam; });

  // ---------- Gaussian process ----------
  function kern(a, b, ell, ellFam) {
    let s = 0; for (let i = 0; i < a.f.length; i++) { const d = (a.f[i] - b.f[i]) / ell; s += d * d; }
    if (a.oh !== b.oh) s += 2 / (ellFam * ellFam);
    return Math.exp(-0.5 * s);
  }
  function chol(A, n) {
    const L = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
      if (i === j) { if (s <= 0) return null; L[i * n + i] = Math.sqrt(s); } else L[i * n + j] = s / L[j * n + j];
    }
    return L;
  }
  const fwd = (L, n, b) => { const x = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * x[k]; x[i] = s / L[i * n + i]; } return x; };
  const bwd = (L, n, b) => { const x = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k]; x[i] = s / L[i * n + i]; } return x; };
  function fitGP(train, hp) {
    const n = train.length, m0 = train.reduce((a, x) => a + x.y, 0) / n;
    const K = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { const k = hp.sf2 * kern(train[i], train[j], hp.ell, hp.ellFam) + (i === j ? hp.sn2 : 0); K[i * n + j] = K[j * n + i] = k; }
    const L = chol(K, n); if (!L) return null;
    const yc = train.map((x) => x.y - m0); const alpha = bwd(L, n, fwd(L, n, yc));
    let lml = -0.5 * yc.reduce((a, v, i) => a + v * alpha[i], 0) - 0.5 * n * Math.log(2 * Math.PI);
    for (let i = 0; i < n; i++) lml -= Math.log(L[i * n + i]);
    return { train, n, m0, L, alpha, hp, lml };
  }
  // Joint posterior over a pool: mean vector and full covariance (latent, without measurement noise).
  function posterior(gp, pool) {
    const P = pool.length, n = gp.n, V = [], mu = new Float64Array(P), S = new Float64Array(P * P);
    for (let j = 0; j < P; j++) {
      const k = new Float64Array(n); for (let i = 0; i < n; i++) k[i] = gp.hp.sf2 * kern(gp.train[i], pool[j], gp.hp.ell, gp.hp.ellFam);
      mu[j] = gp.m0 + k.reduce((a, v, i) => a + v * gp.alpha[i], 0); V.push(fwd(gp.L, n, k));
    }
    for (let a = 0; a < P; a++) for (let b = 0; b <= a; b++) {
      let s = gp.hp.sf2 * kern(pool[a], pool[b], gp.hp.ell, gp.hp.ellFam); const va = V[a], vb = V[b];
      for (let i = 0; i < n; i++) s -= va[i] * vb[i];
      S[a * P + b] = S[b * P + a] = s;
    }
    return { mu, S, P };
  }
  function bestHP(train) {
    const v = train.reduce((a, x) => a + x.y, 0) / train.length; const sf2 = train.reduce((a, x) => a + (x.y - v) ** 2, 0) / train.length;
    let best = null;
    for (const ell of [0.8, 1.2, 1.8, 2.7, 4]) for (const ellFam of [1.0, 2.0]) {
      const gp = fitGP(train, { ell, ellFam, sf2, sn2: NOISE * NOISE + 0.01 }); if (gp && (!best || gp.lml > best.lml)) best = gp;
    }
    return best;
  }

  // ---------- Calibration ----------
  const LEVELS = [[0.5, 0.6745], [0.8, 1.2816], [0.9, 1.6449], [0.95, 1.96]]; // central interval and its standard normal quantile
  function calib(mu, sd, ys) {
    const n = ys.length; const cover = LEVELS.map(([, z]) => ys.filter((y, i) => Math.abs(y - mu[i]) <= z * sd[i]).length / n);
    const rmse = Math.sqrt(ys.reduce((a, y, i) => a + (y - mu[i]) ** 2, 0) / n);
    const bias = ys.reduce((a, y, i) => a + (y - mu[i]), 0) / n;
    const msd = sd.reduce((a, b) => a + b, 0) / n;
    return { cover, rmse, bias, msd, n };
  }

  // ---------- Scenarios ----------
  const cache = {};
  function prepare(mode, which, pairIdx) {
    const key = mode + ":" + which + ":" + pairIdx; if (cache[key]) return cache[key];
    const hidden = (x) => (mode === "family" ? x.m.fam === which : x.pi === which);
    const train = LIB.rows.filter((x) => !hidden(x));
    const pool = LIB.rows.filter((x) => hidden(x) && (mode === "pair" || x.pi === pairIdx));
    const gp = bestHP(train);
    const post = posterior(gp, pool);
    const sdObs = Array.from(post.mu, (_, j) => Math.sqrt(Math.max(post.S[j * post.P + j], 0) + gp.hp.sn2));
    const held = calib(Array.from(post.mu), sdObs, pool.map((x) => x.y));
    // Reference: a random 20% of the familiar rows, predicted from the other 80% with the same settings.
    const r = rng(99 + which * 7 + (mode === "pair" ? 50 : 0)); const order = train.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
    const cut = Math.floor(train.length * 0.2), test = order.slice(0, cut), fit = fitGP(order.slice(cut), gp.hp), pr = posterior(fit, test);
    const ref = calib(Array.from(pr.mu), Array.from(pr.mu, (_, j) => Math.sqrt(Math.max(pr.S[j * pr.P + j], 0) + gp.hp.sn2)), test.map((x) => x.y));
    const rank = pool.map((x, j) => [x.t, j]).sort((a, b) => b[0] - a[0]).map((a) => a[1]);
    const out = { key, mode, which, pairIdx, train, pool, gp, post, held, ref, sdObs, top: rank.slice(0, 3), best: rank[0] };
    cache[key] = out; return out;
  }

  // ---------- Lab loop ----------
  const Phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const phi = (z) => 0.3989422804 * Math.exp(-z * z / 2);
  // log of expected improvement; the tail form keeps far-below-incumbent candidates ranked instead of all rounding to 0.
  const logEI = (z, s) => (z > -6 ? Math.log(Math.max(z * s * Phi(z) + s * phi(z), 1e-300)) : Math.log(s) - z * z / 2 - Math.log(Math.sqrt(2 * Math.PI)) - 2 * Math.log(-z));
  function observe(st, j, y, sn2) {
    const P = st.P, s = st.S[j * P + j] + sn2, kj = st.S.slice(j * P, j * P + P), d = (y - st.mu[j]) / s;
    for (let i = 0; i < P; i++) { st.mu[i] += kj[i] * d; const ki = kj[i] / s; for (let l = 0; l < P; l++) st.S[i * P + l] -= ki * kj[l]; }
  }
  // Runs the whole pool in rounds of B experiments. Within a round the batch is chosen with the "kriging believer" rule
  // (pretend each pick came back at its predicted mean), then the real measurements update the model.
  function campaign(sc, strategy, kappa, B) {
    const P = sc.pool.length, sn2 = sc.gp.hp.sn2, done = new Uint8Array(P), order = [];
    let st = { mu: Float64Array.from(sc.post.mu), S: Float64Array.from(sc.post.S), P }; let incumbent = -Infinity;
    while (order.length < P) {
      const tmp = { mu: Float64Array.from(st.mu), S: Float64Array.from(st.S), P }, batch = [];
      for (let b = 0; b < B && order.length + batch.length < P; b++) {
        let bi = -1, bs = -Infinity;
        for (let j = 0; j < P; j++) {
          if (done[j] || batch.includes(j)) continue;
          const m = tmp.mu[j], s = Math.sqrt(Math.max(tmp.S[j * P + j], 1e-12));
          let sc_ = m;
          if (strategy === "ucb") sc_ = m + kappa * s;
          if (strategy === "ei") { const inc = incumbent === -Infinity ? Math.max(...tmp.mu) : incumbent; const z = (m - inc) / s; sc_ = logEI(z, s); }
          if (sc_ > bs) { bs = sc_; bi = j; }
        }
        batch.push(bi); observe(tmp, bi, tmp.mu[bi], sn2);
      }
      for (const j of batch) { observe(st, j, sc.pool[j].y, sn2); done[j] = 1; order.push(j); incumbent = Math.max(incumbent, sc.pool[j].y); }
    }
    return order;
  }
  const roundUp = (pos, B) => Math.ceil((pos + 1) / B) * B;
  function metrics(sc, order, B) {
    const pos = (j) => order.indexOf(j);
    const firstTop = Math.min(...sc.top.map(pos)), best = pos(sc.best), allTop = Math.max(...sc.top.map(pos));
    let run = -Infinity; const curve = order.map((j) => (run = Math.max(run, sc.pool[j].t)));
    return { firstTop: roundUp(firstTop, B), best: roundUp(best, B), allTop: roundUp(allTop, B), curve };
  }
  function randomBaseline(sc, B, seeds) {
    const r = rng(4242 + sc.pool.length), P = sc.pool.length, acc = { firstTop: 0, best: 0, allTop: 0 }, curve = new Float64Array(P), bests = [];
    for (let s = 0; s < seeds; s++) {
      const order = [...Array(P).keys()]; for (let i = P - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
      const m = metrics(sc, order, B); acc.firstTop += m.firstTop; acc.best += m.best; acc.allTop += m.allTop; bests.push(m.best); m.curve.forEach((v, i) => (curve[i] += v));
    }
    bests.sort((a, b) => a - b);
    return { firstTop: acc.firstTop / seeds, best: acc.best / seeds, allTop: acc.allTop / seeds, median: bests[Math.floor(seeds / 2)], curve: Array.from(curve, (v) => v / seeds) };
  }
  function runAll(sc, strategy, kappa, B) {
    const greedy = metrics(sc, campaign(sc, "greedy", 0, B), B);
    const cand = metrics(sc, campaign(sc, strategy, kappa, B), B);
    const rand = randomBaseline(sc, B, 200);
    return { rand, greedy, cand };
  }

  // ---------- Rendering ----------
  const S = (lnS) => Math.exp(lnS);
  const COLORS = { rand: "#8b93a7", greedy: "#c08a2c", cand: "#2f5bea" };
  function curveChart(sc, res, B, label) {
    const P = sc.pool.length, W = 640, H = 240, L = 50, R = 12, T = 12, Bm = 32;
    const all = [res.rand.curve, res.greedy.curve, res.cand.curve].flat(); const lo = Math.min(...all), hi = S(sc.pool[sc.best].t);
    const loS = S(lo) * 0.95, hiS = hi * 1.05;
    const x = (i) => L + (i / Math.max(P - 1, 1)) * (W - L - R), y = (v) => T + (1 - (v - loS) / (hiS - loS)) * (H - T - Bm);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Best selectivity found against experiments run">`;
    for (let i = 0; i <= 4; i++) { const v = loS + (hiS - loS) * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(v < 10 ? 1 : 0)}</text>`; }
    for (let i = 0; i < P; i += Math.max(1, Math.round(P / 12))) s += `<text x="${x(i)}" y="${H - 14}" font-size="11" text-anchor="middle" fill="#5d6170">${i + 1}</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${H}" font-size="11" text-anchor="middle" fill="#5d6170">experiments run in the hidden ${esc(label)}</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(hi)}" y2="${y(hi)}" stroke="#1f7a4d" stroke-dasharray="4 4"/><text x="${W - R}" y="${y(hi) - 4}" font-size="11" text-anchor="end" fill="#1f7a4d">best in pool</text>`;
    for (const k of ["rand", "greedy", "cand"]) { const d = res[k].curve.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(S(v)).toFixed(1)}`).join(""); s += `<path d="${d}" fill="none" stroke="${COLORS[k]}" stroke-width="${k === "cand" ? 3 : 1.8}"/>`; }
    return s + "</svg>";
  }
  function scatter(sc) {
    const W = 640, H = 250, L = 46, R = 12, T = 12, Bm = 30, P = sc.pool.length, z = 1.6449;
    const mu = Array.from(sc.post.mu), ys = sc.pool.map((p) => p.y);
    const vals = mu.map((m, j) => [m - z * sc.sdObs[j], m + z * sc.sdObs[j]]).flat().concat(ys); const lo = Math.min(...vals) - 0.1, hi = Math.max(...vals) + 0.1;
    const order = [...Array(P).keys()].sort((a, b) => ys[a] - ys[b]);
    const x = (i) => L + ((i + 0.5) / P) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - Bm);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Predicted ln selectivity with 90% intervals against measured values on the hidden set">`;
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    order.forEach((j, i) => {
      const inside = Math.abs(ys[j] - mu[j]) <= z * sc.sdObs[j];
      s += `<line x1="${x(i)}" x2="${x(i)}" y1="${y(mu[j] - z * sc.sdObs[j])}" y2="${y(mu[j] + z * sc.sdObs[j])}" stroke="#b9c3e6" stroke-width="${P > 60 ? 2 : 4}"/><circle cx="${x(i)}" cy="${y(mu[j])}" r="2.4" fill="#2f5bea"/><circle cx="${x(i)}" cy="${y(ys[j])}" r="3" fill="${inside ? "#1f7a4d" : "#b3261e"}"/>`;
    });
    s += `<text x="${(L + W - R) / 2}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#5d6170">hidden candidates, sorted by measured ln selectivity (blue: prediction with 90% interval; dot: measurement, red if outside)</text>`;
    return s + "</svg>";
  }
  const pc = (v) => Math.round(100 * v) + "%";
  const f1 = (v) => (Math.round(v * 10) / 10).toString();

  function current() {
    const mode = document.getElementById("fl-mode").value, which = +document.getElementById("fl-which").value, pairIdx = +document.getElementById("fl-pair").value;
    return { mode, which, pairIdx, strategy: document.getElementById("fl-strat").value, kappa: +document.getElementById("fl-kappa").value, B: +document.getElementById("fl-batch").value };
  }
  function fillWhich() {
    const mode = document.getElementById("fl-mode").value, sel = document.getElementById("fl-which");
    sel.innerHTML = (mode === "family" ? FAMILIES.map((f, i) => `<option value="${i}">${esc(f.name)}</option>`) : PAIRS.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`)).join("");
    sel.value = "0";
    document.getElementById("fl-pair").disabled = mode !== "family";
  }
  function render() {
    const c = current(); document.getElementById("fl-kv").textContent = c.kappa.toFixed(2); document.getElementById("fl-bv").textContent = c.B;
    document.getElementById("fl-kwrap").style.opacity = c.strategy === "ucb" ? 1 : 0.45;
    const sc = prepare(c.mode, c.which, c.pairIdx), res = runAll(sc, c.strategy, c.kappa, c.B);
    const label = c.mode === "family" ? `${FAMILIES[c.which].name} family` : `${PAIRS[c.which].name} pair`;
    const sname = c.strategy === "ucb" ? `UCB, κ = ${c.kappa.toFixed(2)}` : "Expected improvement";
    const P = sc.pool.length, bestM = sc.pool[sc.best];
    const row = (name, k, m, extra) => `<tr><td><span style="display:inline-block;width:12px;height:3px;background:${COLORS[k]};vertical-align:middle"></span> ${esc(name)}</td><td class="mono">${f1(m.firstTop)}</td><td class="mono">${f1(m.best)}${extra || ""}</td><td class="mono">${f1(m.allTop)}</td></tr>`;
    const win = res.cand.best < res.rand.best && res.cand.best <= res.greedy.best;
    document.getElementById("fl-out").innerHTML = `
      <div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Hidden from the model</div><div class="stat">${P} <small>candidates</small></div><div class="note">${esc(label)}${c.mode === "family" ? ", screened for " + esc(PAIRS[c.pairIdx].name) : ", all five families"}. Trained on ${sc.train.length} measurements from the rest.</div></div>
        <div class="card"><div class="label">Top adsorbent in the hidden set</div><div class="stat">${esc(bestM.m.id)} <small>selectivity ${S(bestM.t).toFixed(1)}</small></div><div class="note">${esc(FAMILIES[bestM.m.fam].name)} · pore ${bestM.m.d} Å · site strength ${bestM.m.q} (synthetic)</div></div>
        <div class="card"><div class="label">Experiments to find it</div><div class="stat" style="color:${win ? "var(--good)" : "var(--bad)"}">${res.cand.best} <small>vs ${f1(res.rand.best)} random, ${res.greedy.best} greedy</small></div><div class="note">${esc(sname)}, ${c.B} experiment${c.B > 1 ? "s" : ""} per round. Counts whole rounds.</div></div>
      </div>
      <div class="card" style="margin-top:14px"><div class="label">Best selectivity found so far, round by round</div>${curveChart(sc, res, c.B, label)}
        <div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:${COLORS.rand}"></span> Random picks (mean of 200 runs)</span><span><span style="display:inline-block;width:12px;height:3px;background:${COLORS.greedy}"></span> Greedy (highest predicted)</span><span><span style="display:inline-block;width:12px;height:3px;background:${COLORS.cand}"></span> ${esc(sname)}</span></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Strategy</th><th>Experiments to first top-3 hit</th><th>To the top adsorbent</th><th>To all of the top 3</th></tr>
        ${row("Random picks (mean of 200)", "rand", res.rand, ` <span class="note">median ${res.rand.median}</span>`)}${row("Greedy", "greedy", res.greedy)}${row(sname, "cand", res.cand)}</table></div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">Is the uncertainty honest on the hidden set?</div>
          <div class="tablewrap" style="border:0"><table><tr><th>Interval</th><th>Hidden set</th><th>Familiar data (random 20%)</th></tr>
          ${LEVELS.map(([lvl], i) => { const h = sc.held.cover[i], gap = h - lvl; return `<tr><td>${pc(lvl)}</td><td class="mono"><span class="pill ${gap < -0.15 ? "bad" : gap < -0.05 ? "warn" : "good"}">${pc(h)}</span></td><td class="mono">${pc(sc.ref.cover[i])}</td></tr>`; }).join("")}
          <tr><td>RMSE (ln S)</td><td class="mono">${sc.held.rmse.toFixed(2)}</td><td class="mono">${sc.ref.rmse.toFixed(2)}</td></tr>
          <tr><td>Mean bias (measured minus predicted)</td><td class="mono">${sc.held.bias >= 0 ? "+" : ""}${sc.held.bias.toFixed(2)}</td><td class="mono">${sc.ref.bias >= 0 ? "+" : ""}${sc.ref.bias.toFixed(2)}</td></tr>
          <tr><td>Mean predicted σ</td><td class="mono">${sc.held.msd.toFixed(2)}</td><td class="mono">${sc.ref.msd.toFixed(2)}</td></tr></table></div>
          <div class="note">Share of measurements that fall inside the model's central interval before any lab data from the hidden set. A calibrated model matches the left column.</div></div>
        <div class="card"><div class="label">Predictions vs measurements before the first round</div>${scatter(sc)}</div>
      </div>`;
    renderSweep(c);
  }
  function renderSweep(c) {
    const scen = FAMILIES.map((f, i) => ({ mode: "family", which: i, pairIdx: c.pairIdx, label: `${f.name} (${PAIRS[c.pairIdx].name})` }))
      .concat(PAIRS.map((p, i) => ({ mode: "pair", which: i, pairIdx: c.pairIdx, label: `${p.name} pair (all families)` })));
    const rows = scen.map((s) => {
      const sc = prepare(s.mode, s.which, s.pairIdx), r = runAll(sc, c.strategy, c.kappa, c.B);
      const cov = sc.held.cover[2], on = s.mode === c.mode && s.which === c.which;
      return `<tr data-m="${s.mode}" data-w="${s.which}" style="cursor:pointer${on ? ";background:var(--accent-soft)" : ""}"><td>${esc(s.label)}</td><td class="mono">${sc.pool.length}</td><td class="mono">${f1(r.rand.best)}</td><td class="mono">${r.greedy.best}</td><td class="mono"><b>${r.cand.best}</b></td><td class="mono">${sc.held.rmse.toFixed(2)} <span class="note">vs ${sc.ref.rmse.toFixed(2)}</span></td><td><span class="pill ${cov < 0.75 ? "bad" : cov < 0.85 ? "warn" : "good"}">${pc(cov)}</span></td></tr>`;
    }).join("");
    const el = document.getElementById("fl-sweep");
    el.innerHTML = `<div class="label" style="margin-top:20px">Every hold-out, same strategy and round size (click a row to open it)</div><div class="tablewrap"><table><tr><th>Hidden</th><th>Pool</th><th>Random, to top</th><th>Greedy</th><th>Strategy</th><th>RMSE hidden</th><th>90% interval coverage</th></tr>${rows}</table></div>`;
    el.querySelectorAll("tr[data-m]").forEach((tr) => (tr.onclick = () => { document.getElementById("fl-mode").value = tr.dataset.m; fillWhich(); document.getElementById("fl-which").value = tr.dataset.w; render(); }));
  }
  window.FL_TEST = { LIB, FAMILIES, PAIRS, prepare, runAll, campaign, metrics };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("fl-pair").innerHTML = PAIRS.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join("");
    fillWhich(); document.getElementById("fl-which").value = 3;
    document.getElementById("fl-mode").onchange = () => { fillWhich(); render(); };
    ["fl-which", "fl-pair", "fl-strat", "fl-kappa", "fl-batch"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
