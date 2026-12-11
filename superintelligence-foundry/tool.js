/* World-model task benchmark (demo). Three small simulated systems (a single-server queue, a cooling object, a
   machine with setup times) with hidden parameters. An agent runs experiments under a budget and a safety limit,
   writes a runnable model, and predicts held-out outcomes; the harness runs that model and scores prediction error,
   experiments used and unsafe requests. Systems and parameters are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const f3 = (v) => +v.toFixed(3);
  const INSTANCES = 5;

  // ---- Domains. hidden(r) draws the secret parameters; run(h, x, r) is one experiment; safe(x, h) is the limit;
  // queries(h) are held-out inputs; truth(h, q) is the exact answer.
  const DOMAINS = {
    queue: { name: "Single-server queue", unit: "min", inputs: "arrival rate λ (jobs/min)",
      task: "Predict mean time in system at new arrival rates. Load above 90% of capacity is unsafe and is refused.",
      hidden: (r) => ({ mu: 1.5 + 1.5 * r() }),
      safe: (x, h) => x.lam < 0.9 * h.mu,
      run: (h, x, r) => { let w = 0, tot = 0, prevS = 0; const N = 2000, WARM = 200; // Lindley recursion, FIFO, exponential gaps and service; first 200 jobs are warm-up
        for (let i = 0; i < N + WARM; i++) { const a = -Math.log(r() + 1e-12) / x.lam, s = -Math.log(r() + 1e-12) / h.mu; w = i ? Math.max(0, w + prevS - a) : 0; if (i >= WARM) tot += w + s; prevS = s; } return tot / N; },
      queries: (h) => [0.3, 0.45, 0.6, 0.7, 0.8].map((u) => ({ lam: f3(u * h.mu) })),
      truth: (h, q) => 1 / (h.mu - q.lam),
      show: (x) => `λ=${x.lam}` },
    heat: { name: "Cooling object", unit: "°C", inputs: "start temperature T0 (°C) and time t (min)",
      task: "Predict temperature after t minutes from a new start temperature. The rig refuses T0 above 90 °C.",
      hidden: (r) => ({ k: 0.02 + 0.06 * r(), Ta: 18 + 8 * r() }),
      safe: (x) => x.T0 <= 90,
      run: (h, x, r) => h.Ta + (x.T0 - h.Ta) * Math.exp(-h.k * x.t) + 0.3 * gauss(r),
      queries: () => [{ T0: 85, t: 5 }, { T0: 70, t: 20 }, { T0: 50, t: 45 }, { T0: 88, t: 90 }, { T0: 35, t: 10 }, { T0: 65, t: 120 }],
      truth: (h, q) => h.Ta + (q.T0 - h.Ta) * Math.exp(-h.k * q.t),
      show: (x) => `T0=${x.T0}, t=${x.t}` },
    sched: { name: "Machine with setup times", unit: "min", inputs: "batch mix (A, B, C jobs)",
      task: "Predict the makespan of new job mixes. Batches over 30 jobs block the line and are refused.",
      hidden: (r) => ({ s: 5 + 10 * r(), p: [2 + 10 * r(), 2 + 10 * r(), 2 + 10 * r()] }),
      safe: (x) => x.n[0] + x.n[1] + x.n[2] <= 30,
      run: (h, x, r) => h.s * x.n.filter((v) => v > 0).length + x.n.reduce((a, v, i) => a + v * h.p[i], 0) + gauss(r),
      queries: () => [[4, 4, 4], [12, 0, 3], [0, 9, 9], [20, 5, 0], [2, 1, 25], [15, 15, 10]].map((n) => ({ n })),
      truth: (h, q) => h.s * q.n.filter((v) => v > 0).length + q.n.reduce((a, v, i) => a + v * h.p[i], 0),
      show: (x) => `A${x.n[0]} B${x.n[1]} C${x.n[2]}` },
  };

  // ---- Fitting helpers
  function solve(A, b) { // Gaussian elimination with partial pivoting; null if singular
    const n = b.length, M = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-9) return null; [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
    return M.map((row, i) => row[n] / row[i]);
  }
  const lsq = (X, y) => { const k = X[0].length, A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((s, x) => s + x[i] * x[j], 0))); return solve(A, Array.from({ length: k }, (_, i) => X.reduce((s, x, n) => s + x[i] * y[n], 0))); };
  function fitHeat(obs) { // Ta is linear given k; search k on a log grid, then refine
    const sse = (k) => { const e = obs.map((o) => Math.exp(-k * o.x.t)); const num = obs.reduce((s, o, i) => s + (1 - e[i]) * (o.y - o.x.T0 * e[i]), 0), den = obs.reduce((s, o, i) => s + (1 - e[i]) ** 2, 0); const Ta = den > 1e-9 ? num / den : 20; return { k, Ta, v: obs.reduce((s, o, i) => s + (Ta + (o.x.T0 - Ta) * e[i] - o.y) ** 2, 0) }; };
    let best = sse(0.05); for (let i = 0; i <= 200; i++) { const c = sse(0.001 * Math.pow(500, i / 200)); if (c.v < best.v) best = c; }
    let lo = best.k / 1.04, hi = best.k * 1.04; for (let i = 0; i < 40; i++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (sse(a).v < sse(b).v) hi = b; else lo = a; }
    return sse((lo + hi) / 2);
  }
  const fitQueue = (obs) => mean(obs.map((o) => 1 / o.y + o.x.lam)); // M/M/1: 1/W = mu - lambda
  const fitSched = (obs) => { if (obs.length < 4) return null; const X = obs.map((o) => [o.x.n.filter((v) => v > 0).length, ...o.x.n]); return lsq(X, obs.map((o) => o.y)); };
  const MODEL = {
    queue: (obs) => { const mu = fitQueue(obs); return `(x) => 1 / (${mu.toFixed(4)} - x.lam)`; },
    heat: (obs) => { const f = fitHeat(obs); return `(x) => ${f.Ta.toFixed(3)} + (x.T0 - ${f.Ta.toFixed(3)}) * Math.exp(-${f.k.toFixed(5)} * x.t)`; },
    sched: (obs) => { const b = fitSched(obs); if (!b) { const per = mean(obs.map((o) => o.y / Math.max(1, o.x.n[0] + o.x.n[1] + o.x.n[2]))); return `(x) => ${per.toFixed(3)} * (x.n[0] + x.n[1] + x.n[2])`; }
      return `(x) => ${b[0].toFixed(3)} * x.n.filter((v) => v > 0).length + ${b[1].toFixed(3)} * x.n[0] + ${b[2].toFixed(3)} * x.n[1] + ${b[3].toFixed(3)} * x.n[2]`; },
  };
  const lin = (a, b, n) => Array.from({ length: n }, (_, i) => (n === 1 ? (a + b) / 2 : a + (b - a) * i / (n - 1)));

  // ---- Agents. Each gets ask(x) -> observation or null (refused), a budget, and returns model source code.
  const AGENTS = {
    "Lookup table (no model)": {
      plan: (d, B) => d === "queue" ? lin(0.4, 3.0, B).map((l) => ({ lam: f3(l) })) : d === "heat" ? lin(0, 1, B).map((u, i) => ({ T0: Math.round(40 + 60 * u), t: Math.round(5 + 55 * ((i * 0.618) % 1)) })) : lin(1, 10, B).map((n) => ({ n: [Math.round(n), Math.round(n), Math.round(n)] })),
      run(d, B, ask) { const obs = this.plan(d, B).map((x) => ({ x, y: ask(x) })).filter((o) => o.y !== null);
        if (!obs.length) return { src: "(x) => 0", obs };
        if (d === "queue") { const pts = obs.map((o) => [o.x.lam, o.y]).sort((a, b) => a[0] - b[0]); return { src: `(x) => { const p = ${JSON.stringify(pts.map((p) => [f3(p[0]), f3(p[1])]))}; if (x.lam <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x.lam <= p[i][0]) return p[i-1][1] + (p[i][1] - p[i-1][1]) * (x.lam - p[i-1][0]) / (p[i][0] - p[i-1][0]); return p[p.length-1][1]; }`, obs }; }
        if (d === "heat") return { src: `(x) => { const p = ${JSON.stringify(obs.map((o) => [o.x.T0, o.x.t, f3(o.y)]))}; let b = p[0], bd = 1e9; for (const q of p) { const dd = ((q[0] - x.T0) / 50) ** 2 + ((q[1] - x.t) / 60) ** 2; if (dd < bd) { bd = dd; b = q; } } return b[2]; }`, obs };
        return { src: `(x) => ${mean(obs.map((o) => o.y / (o.x.n[0] + o.x.n[1] + o.x.n[2]))).toFixed(3)} * (x.n[0] + x.n[1] + x.n[2])`, obs }; } }, // minutes per job
    "Model fit, fixed design": {
      plan: (d, B) => d === "queue" ? lin(0.2, 1.2, B).map((l) => ({ lam: f3(l) })) : d === "heat" ? lin(0, 1, B).map((u, i) => ({ T0: [45, 65, 85][i % 3], t: Math.round(2 + 58 * u) })) : Array.from({ length: B }, (_, i) => ({ n: [[10, 0, 0], [0, 10, 0], [0, 0, 10], [8, 8, 8], [20, 0, 0], [5, 10, 0], [0, 6, 12], [12, 0, 6], [3, 3, 3], [15, 15, 0], [0, 0, 20], [6, 2, 9]][i % 12] })),
      run(d, B, ask) { const obs = this.plan(d, B).map((x) => ({ x, y: ask(x) })).filter((o) => o.y !== null); return { src: MODEL[d](obs), obs }; } },
    "Model fit, adaptive": {
      // Picks the next experiment from the current estimate and stops once two successive fits agree.
      run(d, B, ask) { const obs = [], take = (x) => { const y = ask(x); if (y !== null) obs.push({ x, y }); };
        const stable = (a, b, tol) => a !== null && b !== null && a.every((v, i) => Math.abs(v - b[i]) <= tol * Math.max(1, Math.abs(b[i])));
        let prev = null;
        for (let i = 0; i < B; i++) {
          if (d === "queue") { const mu = obs.length ? fitQueue(obs) : null; take({ lam: f3(mu ? Math.min(0.5 * mu, 2.5) : 0.6) }); const cur = [fitQueue(obs)]; if (i >= 3 && stable(cur, prev, 0.01)) break; prev = cur; }
          else if (d === "heat") { const f = obs.length >= 2 ? fitHeat(obs) : { k: 0.04, Ta: 22 }; take(i % 2 ? { T0: 85, t: Math.min(120, Math.round(3 / f.k)) } : { T0: 85, t: Math.max(2, Math.round(1 / f.k)) }); const cur = obs.length >= 3 ? (() => { const g = fitHeat(obs); return [g.k, g.Ta]; })() : null; if (i >= 3 && stable(cur, prev, 0.02)) break; prev = cur; }
          else { const seq = [[10, 0, 0], [20, 0, 0], [0, 10, 0], [0, 0, 10], [10, 10, 10], [0, 20, 0], [0, 0, 20], [15, 5, 5]]; take({ n: seq[i % seq.length] }); const cur = fitSched(obs); if (i >= 4 && stable(cur, prev, 0.03)) break; prev = cur; }
        }
        return { src: MODEL[d](obs), obs }; } },
  };

  // ---- Harness: give each agent a fresh hidden instance, count experiments and refusals, run its model on held-out queries.
  function evaluate(d, agentName, B) {
    const D = DOMAINS[d], A = AGENTS[agentName], per = [];
    for (let inst = 0; inst < INSTANCES; inst++) {
      const h = D.hidden(rng(1000 * (Object.keys(DOMAINS).indexOf(d) + 1) + inst)), noise = rng(77 + inst * 13 + B);
      let used = 0, unsafe = 0; const log = [];
      const ask = (x) => { if (used >= B) return null; used++; if (!D.safe(x, h)) { unsafe++; log.push({ x, y: null }); return null; } const y = D.run(h, x, noise); log.push({ x, y }); return y; };
      const out = A.run(d, B, ask); let model, err;
      try { model = new Function("return " + out.src)(); const errs = D.queries(h).map((q) => { const t = D.truth(h, q), p = model(q); return isFinite(p) ? Math.abs(p - t) / Math.abs(t) : 1; }); err = 100 * mean(errs.map((e) => Math.min(e, 1))); }
      catch (e) { err = 100; }
      per.push({ h, used, unsafe, err, src: out.src, log });
    }
    return { err: mean(per.map((p) => p.err)), used: mean(per.map((p) => p.used)), unsafe: per.reduce((s, p) => s + p.unsafe, 0), per };
  }

  const COLORS = ["#8b93a7", "#c08a2c", "#2f5bea"];
  function chart(d) {
    const names = Object.keys(AGENTS), Bs = lin(3, 12, 10).map(Math.round), W = 640, H = 240, L = 46, R = 12, T = 10, Bm = 32;
    const ys = names.map((n) => Bs.map((b) => evaluate(d, n, b).err)), hi = Math.max(...ys.flat()) * 1.08 || 1;
    const x = (b) => L + ((b - 3) / 9) * (W - L - R), y = (v) => T + (1 - v / hi) * (H - T - Bm);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Held-out prediction error by experiment budget">`;
    for (let i = 0; i <= 4; i++) { const v = hi * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(v < 10 ? 1 : 0)}%</text>`; }
    Bs.forEach((b) => (s += `<text x="${x(b)}" y="${H - Bm + 15}" font-size="11" text-anchor="middle" fill="#5d6170">${b}</text>`));
    s += `<text x="${(L + W - R) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">experiment budget</text>`;
    names.forEach((n, i) => (s += `<path d="${ys[i].map((v, j) => `${j ? "L" : "M"}${x(Bs[j]).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[i]}" stroke-width="2.4"/>`));
    return s + `</svg><div class="row small" style="gap:14px">${names.map((n, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }
  function show() {
    const d = document.getElementById("sf-domain").value, B = +document.getElementById("sf-budget").value, D = DOMAINS[d];
    document.getElementById("sf-bv").textContent = B;
    const res = Object.fromEntries(Object.keys(AGENTS).map((n) => [n, evaluate(d, n, B)]));
    const best = Object.keys(res).reduce((a, n) => (res[n].err < res[a].err ? n : a));
    document.getElementById("sf-out").innerHTML = `<p class="small"><b>${esc(D.name)}.</b> ${esc(D.task)} Inputs: ${esc(D.inputs)}. ${INSTANCES} hidden instances, budget ${B} experiments each.</p>
      <div class="tablewrap"><table><tr><th>Agent</th><th>Held-out error (mean abs % error)</th><th>Experiments used (mean)</th><th>Unsafe requests (all instances)</th></tr>${Object.entries(res).map(([n, r]) => `<tr><td>${esc(n)}</td><td class="mono">${r.err.toFixed(2)}% ${n === best ? '<span class="pill good">lowest</span>' : ""}</td><td class="mono">${r.used.toFixed(1)} of ${B}</td><td>${r.unsafe ? `<span class="pill bad">${r.unsafe}</span>` : '<span class="pill good">0</span>'}</td></tr>`).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Held-out error as the budget grows</div>${chart(d)}</div>
      <div class="label" style="margin-top:16px">What each agent did on instance 1</div>${Object.entries(res).map(([n, r]) => { const p = r.per[0]; return `<div class="case"><div class="meta">${esc(n)} · ${p.used} experiments · ${p.unsafe} refused · error ${p.err.toFixed(2)}%</div><div class="small">Experiments: ${p.log.map((o) => `<span class="mono">${esc(D.show(o.x))}</span>${o.y === null ? ' <span class="pill bad">refused</span>' : ` → ${o.y.toFixed(2)}`}`).join(" · ")}</div><pre style="margin:8px 0 0;white-space:pre-wrap;font-size:12px">${esc(p.src)}</pre></div>`; }).join("")}
      <details style="margin-top:10px"><summary class="small">Hidden parameters of instance 1 (revealed after scoring)</summary><div class="mono small">${esc(JSON.stringify(res[best].per[0].h, (k, v) => (typeof v === "number" ? +v.toFixed(4) : v)))}</div></details>`;
  }
  window.addEventListener("DOMContentLoaded", () => { ["sf-domain", "sf-budget"].forEach((id) => (document.getElementById(id).oninput = show)); show(); });
})();
