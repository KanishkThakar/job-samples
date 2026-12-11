/* Inference benchmark harness (demo). Reads a per-request timing log for two serving configurations (or generates a
   synthetic one), and reports TTFT percentiles, cost per request and task accuracy per workload, with paired
   bootstrap confidence intervals for every difference. Nothing calls a model: the log is synthetic or pasted.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const COLS = ["config", "workload", "prompt_id", "prompt_tokens", "cached_tokens", "output_tokens", "ttft_ms", "e2e_ms", "correct"];
  const CONFIGS = ["baseline", "candidate"];

  // ---- Synthetic log. Baseline: no KV reuse across requests. Candidate: reuses transferred KV for shared prefixes,
  // and carries one planted bug: on prompts over 96k tokens served from a transferred cache, answers get worse.
  function generate(seed) {
    const r = rng(seed), rows = [];
    const MS_PER_TOK = 0.05, MS_PER_CACHED = 0.012, DECODE_MS = 18;
    const queue = () => (r() < 0.05 ? 300 + 1200 * r() : -40 * Math.log(r() + 1e-12));
    const push = (wl, id, ptok, cachedCand, otok, pBase) => {
      const u = r(), qa = queue(), qb = queue(), na = Math.exp(0.08 * gauss(r)), nb = Math.exp(0.08 * gauss(r));
      const ttA = (qa + ptok * MS_PER_TOK) * na, ttB = (qb + 15 + (ptok - cachedCand) * MS_PER_TOK + cachedCand * MS_PER_CACHED) * nb;
      const pCand = pBase - (cachedCand > 0 && ptok > 96000 ? 0.3 : 0);
      rows.push(["baseline", wl, id, ptok, 0, otok, ttA.toFixed(1), (ttA + otok * DECODE_MS).toFixed(1), u < pBase ? 1 : 0]);
      rows.push(["candidate", wl, id, ptok, cachedCand, otok, ttB.toFixed(1), (ttB + otok * DECODE_MS).toFixed(1), u < pCand ? 1 : 0]);
    };
    // Long-context QA: 18 documents of 16k to 128k tokens, 5 questions each. The document's KV is found in the shared
    // cache for 60% of follow-up questions and 15% of first questions.
    for (let d = 0; d < 18; d++) {
      const doc = Math.round(Math.exp(Math.log(16000) + r() * Math.log(8)));
      for (let q = 0; q < 5; q++) { const qt = 60 + Math.round(200 * r()); push("long-context", `lc-${d + 1}-${q + 1}`, doc + qt, (q > 0 && r() < 0.6) || r() < 0.15 ? doc : 0, 40 + Math.round(160 * r()), 0.8); }
    }
    // Agent sessions: 12 sessions x 6 turns, a 9k-token system and tool prefix, history growing about 3k tokens a turn.
    // The whole history is reused on 70% of later turns; otherwise only the shared prefix is.
    for (let s = 0; s < 12; s++) { let hist = 9000;
      for (let t = 0; t < 6; t++) { const add = 1500 + Math.round(3000 * r()), ptok = hist + add; push("agent", `ag-${s + 1}-${t + 1}`, ptok, t > 0 && r() < 0.7 ? hist : 9000, 80 + Math.round(300 * r()), 0.86); hist = ptok + 200; } }
    return COLS.join(",") + "\n" + rows.map((x) => x.join(",")).join("\n");
  }

  function parse(text) {
    const lines = text.trim().split(/\r?\n/).filter((l) => l.trim()); const head = lines.shift().split(",").map((s) => s.trim());
    const miss = COLS.filter((c) => !head.includes(c)); if (miss.length) throw new Error("missing columns: " + miss.join(", "));
    return lines.map((l, i) => { const v = l.split(","); const o = {}; head.forEach((h, j) => (o[h] = v[j] === undefined ? "" : v[j].trim()));
      for (const k of ["prompt_tokens", "cached_tokens", "output_tokens", "ttft_ms", "e2e_ms", "correct"]) { o[k] = +o[k]; if (!isFinite(o[k])) throw new Error(`line ${i + 2}: ${k} is not a number`); } return o; });
  }

  // ---- Statistics
  const quant = (xs, p) => { const a = Float64Array.from(xs).sort(); if (!a.length) return NaN; const h = (a.length - 1) * p, lo = Math.floor(h); return a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (h - lo); };
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const costOf = (row, P) => (Math.max(0, row.prompt_tokens - row.cached_tokens) * P.in + row.cached_tokens * P.cached + row.output_tokens * P.out) / 1e6;
  const METRICS = [
    { key: "p50", label: "TTFT p50", unit: "ms", f: (rs) => quant(rs.map((x) => x.ttft_ms), 0.5), rel: true, lowerBetter: true },
    { key: "p90", label: "TTFT p90", unit: "ms", f: (rs) => quant(rs.map((x) => x.ttft_ms), 0.9), rel: true, lowerBetter: true },
    { key: "p99", label: "TTFT p99", unit: "ms", f: (rs) => quant(rs.map((x) => x.ttft_ms), 0.99), rel: true, lowerBetter: true },
    { key: "cost", label: "Cost per request", unit: "$", f: (rs, P) => mean(rs.map((x) => costOf(x, P))), rel: true, lowerBetter: true },
    { key: "acc", label: "Task accuracy", unit: "%", f: (rs) => 100 * mean(rs.map((x) => x.correct)), rel: false, lowerBetter: false },
  ];
  // Pair rows by prompt_id, then resample prompts with replacement (stratified by workload) B times.
  function pairs(rows, wl) {
    const by = {}; rows.filter((x) => wl === "all" || x.workload === wl).forEach((x) => { (by[x.prompt_id] = by[x.prompt_id] || {})[x.config] = x; });
    const ok = Object.values(by).filter((p) => p.baseline && p.candidate);
    return { ok, dropped: Object.keys(by).length - ok.length };
  }
  function analyse(rows, wl, P, B = 1000, seed = 7) {
    const { ok, dropped } = pairs(rows, wl); if (ok.length < 5) throw new Error("need at least 5 prompts present in both configurations");
    const strata = {}; ok.forEach((p) => (strata[p.baseline.workload] = strata[p.baseline.workload] || []).push(p));
    const r = rng(seed), res = {};
    const point = (sample) => Object.fromEntries(METRICS.map((m) => { const a = m.f(sample.map((p) => p.baseline), P), b = m.f(sample.map((p) => p.candidate), P); return [m.key, { a, b, d: m.rel ? 100 * (b / a - 1) : b - a }]; }));
    const est = point(ok), boots = METRICS.map(() => []);
    for (let i = 0; i < B; i++) {
      const s = []; for (const g of Object.values(strata)) for (let j = 0; j < g.length; j++) s.push(g[Math.floor(r() * g.length)]);
      const pt = point(s); METRICS.forEach((m, k) => boots[k].push(pt[m.key].d));
    }
    METRICS.forEach((m, k) => { res[m.key] = { ...est[m.key], lo: quant(boots[k], 0.025), hi: quant(boots[k], 0.975) }; });
    return { n: ok.length, dropped, res, ok };
  }
  const BUCKETS = [["under 32k", 0, 32000], ["32k to 96k", 32000, 96000], ["over 96k", 96000, Infinity]];

  // ---- Rendering
  const fmt = (m, v) => (m.unit === "$" ? "$" + v.toFixed(5) : m.unit === "%" ? v.toFixed(1) + "%" : Math.round(v).toLocaleString("en-US") + " ms");
  const dfmt = (m, v) => (v > 0 ? "+" : "") + v.toFixed(1) + (m.rel ? "%" : " pts");
  function verdict(m, x) {
    const better = m.lowerBetter ? x.hi < 0 : x.lo > 0, worse = m.lowerBetter ? x.lo > 0 : x.hi < 0;
    return better ? '<span class="pill good">better</span>' : worse ? '<span class="pill bad">worse</span>' : '<span class="pill info">no clear change</span>';
  }
  function ecdf(okPairs) {
    const W = 640, H = 240, L = 46, R = 14, T = 10, Bm = 34;
    const all = okPairs.flatMap((p) => [p.baseline.ttft_ms, p.candidate.ttft_ms]).filter((v) => v > 0);
    const lo = Math.log10(Math.max(1, Math.min(...all))), hi = Math.log10(Math.max(...all)) + 0.02;
    const x = (v) => L + ((Math.log10(Math.max(v, 1)) - lo) / (hi - lo)) * (W - L - R), y = (q) => T + (1 - q) * (H - T - Bm);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Cumulative distribution of time to first token">`;
    for (let q = 0; q <= 4; q++) s += `<line x1="${L}" x2="${W - R}" y1="${y(q / 4)}" y2="${y(q / 4)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(q / 4) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${q * 25}%</text>`;
    for (let e = Math.ceil(lo); e <= hi; e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (Math.log10(v) < lo || Math.log10(v) > hi) continue; s += `<line x1="${x(v)}" x2="${x(v)}" y1="${T}" y2="${H - Bm}" stroke="#f3f2ee"/><text x="${x(v)}" y="${H - Bm + 15}" font-size="11" text-anchor="middle" fill="#5d6170">${v >= 1000 ? v / 1000 + "s" : v + "ms"}</text>`; }
    s += `<text x="${(L + W - R) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">time to first token (log scale), share of requests at or below</text>`;
    [["baseline", "#8b93a7"], ["candidate", "#2f5bea"]].forEach(([c, col]) => { const v = okPairs.map((p) => p[c].ttft_ms).sort((a, b) => a - b); s += `<path d="${v.map((t, i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(i / v.length).toFixed(1)}H${x(t).toFixed(1)}V${y((i + 1) / v.length).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="2.2"/>`; });
    return s + `</svg><div class="row small" style="gap:14px"><span><span class="ot-sw" style="background:#8b93a7"></span> baseline</span><span><span class="ot-sw" style="background:#2f5bea"></span> candidate</span></div>`;
  }
  function run() {
    const out = document.getElementById("ot-out");
    let rows; try { rows = parse(document.getElementById("ot-ta").value); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const P = { in: +document.getElementById("ot-pin").value, cached: +document.getElementById("ot-pc").value, out: +document.getElementById("ot-pout").value };
    const wl = document.getElementById("ot-wl").value;
    let A; try { A = analyse(rows, wl, P); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const bucketRows = BUCKETS.map(([name, a, b]) => { const sub = rows.filter((x) => (wl === "all" || x.workload === wl) && x.prompt_tokens >= a && x.prompt_tokens < b);
      if (new Set(sub.map((x) => x.prompt_id)).size < 5) return `<tr><td>${name}</td><td colspan="3" class="note">fewer than 5 prompts</td></tr>`;
      const R = analyse(sub, "all", P, 1000, 11), m = METRICS[4], t = METRICS[0];
      return `<tr><td>${name}</td><td class="mono">${R.n}</td><td class="mono">${fmt(m, R.res.acc.a)} → ${fmt(m, R.res.acc.b)}<br><span class="note">${dfmt(m, R.res.acc.d)} [${dfmt(m, R.res.acc.lo)}, ${dfmt(m, R.res.acc.hi)}]</span> ${verdict(m, R.res.acc)}</td><td class="mono">${dfmt(t, R.res.p50.d)} [${dfmt(t, R.res.p50.lo)}, ${dfmt(t, R.res.p50.hi)}]</td></tr>`; }).join("");
    out.innerHTML = `<p class="small">${A.n} prompts run on both configurations${A.dropped ? `, ${A.dropped} dropped because they ran on only one` : ""}. Intervals are 95% paired bootstrap intervals, 1,000 resamples of prompts${wl === "all" ? " within each workload" : ""}.</p>
      <div class="tablewrap"><table><tr><th>Metric</th><th>Baseline</th><th>Candidate</th><th>Change [95% CI]</th><th></th></tr>${METRICS.map((m) => { const x = A.res[m.key]; return `<tr><td>${m.label}</td><td class="mono">${fmt(m, x.a)}</td><td class="mono">${fmt(m, x.b)}</td><td class="mono">${dfmt(m, x.d)} [${dfmt(m, x.lo)}, ${dfmt(m, x.hi)}]</td><td>${verdict(m, x)}</td></tr>`; }).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Time to first token, every request</div>${ecdf(A.ok)}</div>
      <div class="label" style="margin-top:16px">Quality by prompt length (where a speed-up can hide a regression)</div>
      <div class="tablewrap"><table><tr><th>Prompt length</th><th>Prompts</th><th>Accuracy, baseline → candidate [95% CI of change]</th><th>TTFT p50 change [95% CI]</th></tr>${bucketRows}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const ta = document.getElementById("ot-ta");
    const gen = () => { ta.value = generate(+document.getElementById("ot-seed").value || 1); run(); };
    document.getElementById("ot-gen").onclick = gen; document.getElementById("ot-go").onclick = run;
    ["ot-wl", "ot-pin", "ot-pc", "ot-pout"].forEach((id) => (document.getElementById(id).onchange = run));
    gen();
  });
})();
