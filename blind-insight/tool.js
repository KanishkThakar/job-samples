/* Query parity test set for encrypted analytics (demo). Two synthetic datasets (card transactions and a study
   cohort), a list of aggregate, filter and model queries, and a runner that answers each query twice: in plain
   floating point, and through an emulated encrypted engine with the error sources that matter in practice
   (fixed-point scale, plaintext modulus wrap, polynomial sign for comparisons, polynomial sigmoid for model
   scores). It reports every mismatch and a modelled latency per query, for each engine release.
   Data, engines and costs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const sig = (z) => 1 / (1 + Math.exp(-z));
  const SLOTS = 4096, INT = new Set(["hour", "age", "smoker"]); // integer columns compare at the half-way point, so they have no ties

  // ---------- datasets ----------
  function cards() {
    const r = rng(41), rows = [], REG = ["North", "South", "East", "West", "Online-only"];
    for (let i = 0; i < 6000; i++) {
      const amount = +Math.min(20000, Math.max(0.5, Math.exp(4.2 + 1.0 * gauss(r)))).toFixed(2);
      const hour = Math.floor(24 * r()), region = REG[Math.floor(r() * 5)], channel = r() < 0.38 ? "online" : "in-store";
      const acct_age = Math.floor(3650 * Math.pow(r(), 1.6));
      const z = -6.0 + 0.5 * Math.log(amount) + 1.4 * (hour < 6) + 1.0 * (channel === "online") + 1.7 * (acct_age < 30) + 0.4 * (region === "Online-only") + 0.6 * gauss(r);
      rows.push({ amount, hour, region, channel, acct_age, is_fraud: r() < sig(z) ? 1 : 0 });
    }
    const model = { name: "fraud score", w: { bias: -6.2, "ln(amount)": 0.55, "hour<6": 1.3, online: 0.9, "acct_age<30": 1.6 },
      x: (d) => ({ bias: 1, "ln(amount)": Math.log(d.amount), "hour<6": +(d.hour < 6), online: +(d.channel === "online"), "acct_age<30": +(d.acct_age < 30) }) };
    const Q = [
      { id: "C1", sql: "SELECT COUNT(*) WHERE is_fraud = 1", kind: "count", where: [["is_fraud", "=", 1]], tol: 0.5 },
      { id: "C2", sql: "SELECT SUM(amount)", kind: "sum", col: "amount", tol: 0.005, unit: "money" },
      { id: "C3", sql: "SELECT AVG(amount) WHERE channel = 'online'", kind: "avg", col: "amount", where: [["channel", "=", "online"]], tol: 0.005 },
      { id: "C4", sql: "SELECT STDDEV(amount)", kind: "std", col: "amount", tol: 0.01 },
      { id: "C5", sql: "SELECT COUNT(*) WHERE amount > 500", kind: "count", where: [["amount", ">", 500]], tol: 0.5 },
      { id: "C6", sql: "SELECT COUNT(*) WHERE hour < 6 AND amount > 200", kind: "count", where: [["hour", "<", 6], ["amount", ">", 200]], tol: 0.5 },
      { id: "C7", sql: "SELECT region, AVG(is_fraud) GROUP BY region", kind: "group", col: "is_fraud", by: "region", tol: 0.0005 },
      { id: "C8", sql: "SELECT AVG(fraud_score)", kind: "score_mean", tol: 0.001 },
      { id: "C9", sql: "SELECT COUNT(*) WHERE fraud_score >= 0.5", kind: "score_count", thr: 0.5, tol: 0.5 },
      { id: "C10", sql: "SELECT AVG(is_fraud) WHERE fraud_score >= 0.5", kind: "score_rate", thr: 0.5, col: "is_fraud", tol: 0.0005 },
    ];
    return { name: "Card transactions (fraud demo shape)", rows, model, Q, bounds: { amount: [0, 20000], hour: [0, 23], acct_age: [0, 3650] } };
  }
  function cohort() {
    const r = rng(77), rows = [];
    for (let i = 0; i < 2400; i++) {
      const age = Math.min(90, Math.max(18, Math.round(55 + 15 * gauss(r)))), smoker = r() < 0.22 ? 1 : 0, arm = r() < 0.5 ? "A" : "B";
      const bmi = +Math.min(50, Math.max(15, 27 + 5 * gauss(r))).toFixed(1), sbp = Math.min(200, Math.max(90, Math.round(118 + 0.45 * (age - 55) + 0.6 * (bmi - 27) + 14 * gauss(r))));
      const z = -4.6 + 0.05 * (age - 40) + 0.03 * (sbp - 120) + 0.7 * smoker - 0.35 * (arm === "B") + 0.5 * gauss(r);
      rows.push({ age, bmi, sbp, smoker, arm, event: r() < sig(z) ? 1 : 0 });
    }
    const model = { name: "risk score", w: { bias: -4.4, "age-40": 0.048, "sbp-120": 0.028, smoker: 0.75 },
      x: (d) => ({ bias: 1, "age-40": d.age - 40, "sbp-120": d.sbp - 120, smoker: d.smoker }) };
    const Q = [
      { id: "R1", sql: "SELECT COUNT(*) WHERE arm = 'B'", kind: "count", where: [["arm", "=", "B"]], tol: 0.5 },
      { id: "R2", sql: "SELECT AVG(age)", kind: "avg", col: "age", tol: 0.01 },
      { id: "R3", sql: "SELECT STDDEV(sbp)", kind: "std", col: "sbp", tol: 0.01 },
      { id: "R4", sql: "SELECT COUNT(*) WHERE bmi > 30", kind: "count", where: [["bmi", ">", 30]], tol: 0.5 },
      { id: "R5", sql: "SELECT arm, AVG(event) GROUP BY arm", kind: "group", col: "event", by: "arm", tol: 0.0005 },
      { id: "R6", sql: "SELECT AVG(sbp) WHERE age >= 65 AND smoker = 1", kind: "avg", col: "sbp", where: [["age", ">=", 65], ["smoker", "=", 1]], tol: 0.01 },
      { id: "R7", sql: "SELECT AVG(risk_score)", kind: "score_mean", tol: 0.001 },
      { id: "R8", sql: "SELECT COUNT(*) WHERE risk_score >= 0.2", kind: "score_count", thr: 0.2, tol: 0.5 },
      { id: "R9", sql: "SELECT AVG(event) WHERE risk_score >= 0.2", kind: "score_rate", thr: 0.2, col: "event", tol: 0.0005 },
    ];
    return { name: "Study cohort (research demo shape)", rows, model, Q, bounds: { age: [18, 90], bmi: [15, 50], sbp: [90, 200] } };
  }
  const DATA = { cards: cards(), cohort: cohort() };

  // ---------- the two backends ----------
  const SIG_B = 8; // sigmoid is approximated on [-8, 8]
  const fitCache = {};
  function sigPoly(deg) { // least-squares polynomial fit of the sigmoid on [-B, B], in t = z / B
    if (fitCache[deg]) return fitCache[deg];
    const n = deg + 1, M = Array.from({ length: n }, () => Array(n + 1).fill(0));
    for (let i = 0; i <= 400; i++) { const t = -1 + i / 200, y = sig(t * SIG_B), p = Array.from({ length: n }, (_, k) => t ** k); for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) M[a][b] += p[a] * p[b]; M[a][n] += p[a] * y; } }
    for (let c = 0; c < n; c++) { let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r; [M[c], M[piv]] = [M[piv], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
    const coef = M.map((row, i) => row[n] / row[i]);
    return (fitCache[deg] = (z) => { const t = z / SIG_B; let v = 0; for (let k = deg; k >= 0; k--) v = v * t + coef[k]; return v; });
  }
  const f3 = (u) => (35 * u - 35 * u ** 3 + 21 * u ** 5 - 5 * u ** 7) / 16; // composite sign polynomial, keeps [-1, 1] in [-1, 1]
  function softSign(d, k) { let u = Math.max(-1, Math.min(1, d)); for (let i = 0; i < k; i++) u = f3(u); return u; }

  function makeBackend(cfg) { // cfg null = plaintext
    const S = cfg ? 10 ** cfg.digits : 1;
    const q = (x) => (cfg ? Math.round(x * S) / S : x);
    const wrap = (v) => { if (!cfg || cfg.modBits >= 53) return v; const M = 2 ** cfg.modBits; let r = ((Math.round(v * S) % M) + M) % M; if (r >= M / 2) r -= M; return r / S; };
    return {
      ind(row, [col, op, v], D) {
        const x = row[col];
        if (op === "=") return x === v ? 1 : 0;                       // equality on a one-hot encoded column is exact
        const gt = op === ">" || op === ">=";
        const t = Number.isInteger(v) && INT.has(col) ? v + (op === ">=" || op === "<" ? -0.5 : 0.5) : v;
        if (!cfg) return (gt ? x > t : x < t) ? 1 : 0;
        const [lo, hi] = D.bounds[col]; const s = softSign((q(x) - t) / (hi - lo), cfg.signIter); // compare by polynomial sign
        return (1 + (gt ? s : -s)) / 2;
      },
      score(row, m) { const x = m.x(row); let z = 0; for (const k in m.w) z += q(m.w[k]) * q(x[k]); return cfg ? sigPoly(cfg.sigDeg)(z) : sig(z); },
      ge(score, thr) { return cfg ? (1 + softSign(score - thr, cfg.signIter)) / 2 : score >= thr ? 1 : 0; },
      val: q, wrap,
    };
  }
  function runQuery(D, Qy, be) {
    const W = (row) => (Qy.where || []).reduce((p, w) => p * be.ind(row, w, D), 1);
    let cnt = 0, s = 0, s2 = 0;
    if (Qy.kind === "group") {
      const g = {}; for (const row of D.rows) { const k = row[Qy.by]; g[k] = g[k] || [0, 0]; g[k][0] += 1; g[k][1] += be.val(row[Qy.col]); }
      return Object.keys(g).sort().map((k) => [k, be.wrap(g[k][1]) / be.wrap(g[k][0])]);
    }
    for (const row of D.rows) {
      let w = W(row), x = 0;
      if (Qy.kind.startsWith("score")) { const sc = be.score(row, D.model); if (Qy.kind === "score_mean") x = sc; else w *= be.ge(sc, Qy.thr); if (Qy.kind === "score_rate") x = row[Qy.col]; }
      else if (Qy.col) x = be.val(row[Qy.col]);
      cnt += w; s += w * x; s2 += w * x * x;
    }
    cnt = be.wrap(cnt); s = be.wrap(s); s2 = be.wrap(s2);
    if (Qy.kind === "count" || Qy.kind === "score_count") return cnt;
    if (Qy.kind === "sum") return s;
    if (Qy.kind === "avg" || Qy.kind === "score_mean" || Qy.kind === "score_rate") return s / cnt;
    if (Qy.kind === "std") { const m = s / cnt, v = s2 / cnt - m * m; return v >= 0 ? Math.sqrt(v) : NaN; }
  }
  // Latency is modelled, not measured: ciphertexts x (multiplications, rotations, additions) with per-op costs that
  // grow with the modulus size, plus one bootstrap per 12 levels of multiplicative depth.
  function cost(D, Qy, cfg) {
    const nCt = Math.ceil(D.rows.length / SLOTS), cmp = (Qy.where || []).filter((w) => w[1] !== "=").length + (Qy.kind === "score_count" || Qy.kind === "score_rate" ? 1 : 0);
    const preds = (Qy.where || []).length;
    let mults = cmp * 4 * cfg.signIter + Math.max(0, preds - 1) + (Qy.kind === "std" ? 1 : 0) + (Qy.kind === "score_rate" ? 1 : 0);
    let depth = cmp * 3 * cfg.signIter + Math.ceil(Math.log2(preds + 1)) + (Qy.kind === "std" ? 1 : 0);
    if (Qy.kind.startsWith("score")) { const nW = Object.keys(D.model.w).length; mults += nW + cfg.sigDeg; depth += 1 + Math.ceil(Math.log2(cfg.sigDeg + 1)); }
    const groups = Qy.kind === "group" ? new Set(D.rows.map((r) => r[Qy.by])).size : 1;
    const sums = (Qy.kind === "std" ? 3 : 2) * groups, rots = sums * Math.log2(SLOTS);
    const cMul = 0.03 * cfg.modBits, cAdd = 0.002 * cfg.modBits, boots = Math.floor(depth / 12);
    const ms = nCt * (mults * cMul + rots * cMul + (sums + mults) * cAdd) + boots * nCt * 6 * cfg.modBits;
    return { ms: Math.round(ms), depth, boots };
  }
  const PRESETS = {
    "Engine v1 (synthetic)": { digits: 1, modBits: 60, signIter: 4, sigDeg: 3, note: "1 decimal digit of scale, 4 sign iterations, degree-3 sigmoid" },
    "Engine v2 (synthetic)": { digits: 2, modBits: 32, signIter: 10, sigDeg: 7, note: "2 decimal digits, 10 sign iterations, degree-7 sigmoid, and a 32-bit modulus to save time" },
  };
  function evaluate(D, cfg, budget) {
    const plain = makeBackend(null), enc = makeBackend(cfg);
    return D.Q.map((Qy) => {
      const p = runQuery(D, Qy, plain), e = runQuery(D, Qy, enc);
      let diff, worst = null;
      if (Array.isArray(p)) { diff = 0; p.forEach(([k, v], i) => { const d = Math.abs(e[i][1] - v); if (!(d <= diff)) { diff = d; worst = k; } }); }
      else diff = Math.abs(e - p);
      const c = cost(D, Qy, cfg);
      return { Qy, p, e, diff, worst, ok: diff <= Qy.tol, slow: c.ms > budget, ...c };
    });
  }
  const fmt = (v) => (Array.isArray(v) ? v.map(([k, x]) => `${k}: ${fmt(x)}`).join(", ") : Number.isNaN(v) ? "no result (negative variance)" : Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 3 }) : (+v.toFixed(5)).toString());
  function why(x, cfg, D) {
    if (x.ok) return "";
    const ties = (x.Qy.where || []).filter((w) => (w[1] === ">" || w[1] === "<") && !INT.has(w[0])).reduce((n, [c, , v]) => n + D.rows.filter((r) => r[c] === v).length, 0);
    if (ties && !x.Qy.kind.startsWith("score")) return `${ties} rows sit exactly on the cut-off and count as about half each`;
    if (Number.isNaN(x.e) || (x.Qy.kind === "std" && x.diff > 1)) return `sum of squares passed 2^${cfg.modBits - 1} and wrapped`;
    if (x.Qy.kind.startsWith("score")) return x.Qy.kind === "score_mean" ? `degree-${cfg.sigDeg} sigmoid is off in the tails` : "rows near the threshold get fractional flags";
    if ((x.Qy.where || []).some((w) => w[1] !== "=")) return "values near the cut-off get fractional weights";
    if (x.Qy.kind === "sum" || x.Qy.kind === "avg") return `amounts rounded to ${cfg.digits} decimal${cfg.digits === 1 ? "" : "s"} before summing`;
    return "outside tolerance";
  }
  function chart(D, rs, budget) {
    const names = Object.keys(rs), W = 640, H = 34 + D.Q.length * 26, L = 48, max = Math.max(budget, ...names.flatMap((n) => rs[n].map((x) => x.ms))) * 1.05;
    const X = (v) => L + (v / max) * (W - L - 70); const col = ["#8b93a7", "#2f5bea", "#c08a2c"];
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Modelled latency per query"><line x1="${X(budget)}" x2="${X(budget)}" y1="4" y2="${H - 22}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${X(budget) + 4}" y="14" font-size="11" fill="#b3261e">budget ${budget} ms</text>`;
    D.Q.forEach((Qy, i) => { const y = 22 + i * 26; s += `<text x="${L - 6}" y="${y + 12}" font-size="11" text-anchor="end" fill="#5d6170">${Qy.id}</text>`;
      names.forEach((n, j) => { const x = rs[n][i]; s += `<rect x="${L}" y="${y + j * 9}" width="${Math.max(1, X(x.ms) - L)}" height="8" fill="${x.ok ? col[j] : "#b3261e"}" opacity="${x.ok ? 1 : 0.75}"/>`; });
      s += `<text x="${X(Math.max(...names.map((n) => rs[n][i].ms))) + 4}" y="${y + 12}" font-size="10.5" fill="#5d6170">${names.map((n) => rs[n][i].ms).join(" / ")} ms</text>`; });
    return s + `</svg><div class="row small" style="gap:14px">${names.map((n, j) => `<span><span style="display:inline-block;width:12px;height:8px;background:${col[j]}"></span> ${esc(n)}</span>`).join("")}<span><span style="display:inline-block;width:12px;height:8px;background:#b3261e;opacity:.75"></span> result mismatch</span></div>`;
  }
  const $ = (id) => document.getElementById(id);
  const KN = ["digits", "modBits", "signIter", "sigDeg"];
  function readCfg() { const rel = $("bi-rel").value; if (rel !== "custom") return { name: rel, ...PRESETS[rel] }; const c = { name: "Custom engine" }; KN.forEach((k) => (c[k] = +$("bi-" + k).value)); c.note = "your settings"; return c; }
  function render() {
    const D = DATA[$("bi-ds").value], budget = +$("bi-budget").value, cfg = readCfg();
    $("bi-budget-v").textContent = budget;
    KN.forEach((k) => ($("bi-" + k + "-v").textContent = $("bi-" + k).value));
    const rs = {}; Object.keys(PRESETS).forEach((n) => (rs[n] = evaluate(D, PRESETS[n], budget)));
    const cur = cfg.name in rs ? rs[cfg.name] : evaluate(D, cfg, budget), base = rs["Engine v1 (synthetic)"];
    const isV1 = cfg.name === "Engine v1 (synthetic)";
    const mism = cur.filter((x) => !x.ok), slow = cur.filter((x) => x.slow), total = cur.reduce((a, x) => a + x.ms, 0);
    const fixed = isV1 ? 0 : cur.filter((x, i) => x.ok && !base[i].ok).length, broke = isV1 ? 0 : cur.filter((x, i) => !x.ok && base[i].ok).length;
    const shown = cfg.name in rs ? rs : { ...rs, [cfg.name]: cur };
    $("bi-out").innerHTML = `<p class="small">${esc(D.name)}: ${D.rows.length.toLocaleString()} rows, ${D.Q.length} queries. ${esc(cfg.name)}: ${esc(cfg.note)}.</p>
      <div class="grid3"><div class="card"><div class="label">Queries matching plaintext</div><div class="stat">${cur.length - mism.length}/${cur.length}</div><div class="note">Within each query's tolerance.</div></div>
      <div class="card"><div class="label">Over the ${budget} ms budget</div><div class="stat" style="color:${slow.length ? "var(--bad)" : "var(--good)"}">${slow.length}</div><div class="note">Modelled total ${total.toLocaleString()} ms for the whole list.</div></div>
      <div class="card"><div class="label">Against Engine v1</div>${isV1 ? '<div class="note">Pick another release to compare.</div>' : `<div class="stat">${broke ? `<span style="color:var(--bad)">${broke} worse</span>` : "0 worse"}</div><div class="note">${fixed} fixed · ${broke} newly broken</div>`}</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Query</th><th>Plaintext</th><th>Encrypted</th><th>Difference</th><th>Latency</th><th>Result</th></tr>${cur.map((x, i) => `<tr><td><b>${x.Qy.id}</b> <span class="mono small">${esc(x.Qy.sql)}</span></td><td class="mono small">${esc(fmt(x.p))}</td><td class="mono small">${esc(fmt(x.e))}</td><td class="mono small">${Number.isNaN(x.diff) ? "n/a" : fmt(x.diff)}${x.worst ? ` <span class="note">(${esc(x.worst)})</span>` : ""}<div class="note">tol ${x.Qy.tol}</div></td><td class="mono small">${x.ms.toLocaleString()} ms<div class="note">depth ${x.depth}${x.boots ? `, ${x.boots} bootstrap${x.boots > 1 ? "s" : ""}` : ""}</div></td><td>${x.ok ? '<span class="pill good">match</span>' : '<span class="pill bad">mismatch</span>'}${x.slow ? ' <span class="pill warn">slow</span>' : ""}${!isV1 && !x.ok && base[i].ok ? ' <span class="pill bad">newly broken</span>' : ""}<div class="note small">${esc(why(x, cfg, D))}</div></td></tr>`).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Modelled latency per query</div>${chart(D, shown, budget)}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("bi-rel").innerHTML = Object.keys(PRESETS).map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("") + '<option value="custom">Custom settings</option>';
    $("bi-rel").value = "Engine v2 (synthetic)";
    const load = () => { const c = PRESETS[$("bi-rel").value]; if (c) KN.forEach((k) => ($("bi-" + k).value = c[k])); render(); };
    $("bi-rel").onchange = load; $("bi-ds").onchange = render; $("bi-budget").oninput = render;
    KN.forEach((k) => ($("bi-" + k).oninput = () => { $("bi-rel").value = "custom"; render(); }));
    load();
  });
})();
