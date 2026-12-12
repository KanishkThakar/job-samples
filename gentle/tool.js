/* Pattern finding test set (demo). Synthetic daily diaries (sleep, medication taken, stress, exercise, caffeine,
   screen time, mood) for ten people, with planted true effects on mood at known lags, people with no effect at all,
   and one person whose stress also cuts their sleep. Two pattern finders run on the diaries and every pattern they
   report is checked against what was planted: found, found at the wrong lag, missed, or not there.
   Everything is generated here; nothing is real data and nothing here is medical advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MAXDAYS = 84, LAGS = [0, 1, 2, 3];
  const VARS = ["sleep", "medication", "stress", "exercise", "caffeine", "screen"];
  const UNITS = { sleep: "hours", medication: "1 taken, 0 missed", stress: "1 to 5", exercise: "minutes", caffeine: "cups", screen: "hours" };
  // Planted effects on mood: [variable, lag in days, effect per unit]. Empty = pure noise.
  const PLANT = {
    P01: [["sleep", 1, 0.9]], P02: [["stress", 0, -0.8]], P03: [["medication", 2, 1.6]], P04: [], P05: [["sleep", 1, 0.7], ["stress", 0, -0.6]],
    P06: [["exercise", 1, 0.025]], P07: [], P08: [["medication", 1, 1.4]], P09: [], P10: [["stress", 1, -0.7]],
  };
  const NOTE = { P02: "Stress also shortens this person's sleep the same night, so sleep and mood move together without sleep causing anything." };
  function diaries() {
    const r = rng(4242), out = {};
    for (const [id, effects] of Object.entries(PLANT)) {
      const d = Object.fromEntries(VARS.concat("mood").map((v) => [v, []]));
      let sl = 0, st = 0, m = 0; const base = 5.5 + r();
      for (let t = 0; t < MAXDAYS; t++) {
        st = 0.5 * st + 0.9 * gauss(r); const stress = Math.min(5, Math.max(1, Math.round(2.8 + st)));
        sl = 0.4 * sl + 0.7 * gauss(r); let sleep = 7 + sl - (id === "P02" ? 0.7 * (stress - 2.8) : 0);
        d.stress.push(stress); d.sleep.push(+sleep.toFixed(1)); d.medication.push(r() < 0.85 ? 1 : 0);
        d.exercise.push(r() < 0.45 ? Math.round(20 + 40 * r()) : 0); d.caffeine.push(Math.min(5, Math.floor(-Math.log(r() + 1e-9) * 1.8))); d.screen.push(+(3 + 1.1 * gauss(r)).toFixed(1));
        let eff = 0; const mean = { sleep: 7, medication: 0.85, stress: 2.8, exercise: 18, caffeine: 1.8, screen: 3 };
        for (const [v, lag, b] of effects) if (t - lag >= 0) eff += b * (d[v][t - lag] - mean[v]);
        m = 0.35 * m + 0.9 * gauss(r);
        d.mood.push(+Math.min(10, Math.max(1, base + eff + m)).toFixed(1));
      }
      out[id] = d;
    }
    return out;
  }
  // ---- statistics ----
  function corr(x, y) { const n = x.length, mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; } return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0; }
  const ac1 = (x) => corr(x.slice(0, -1), x.slice(1));
  function lgamma(z) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let x = z, y = z, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const c of g) s += c / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
  function betacf(a, b, x) { let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - (qab * x) / qap; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); let h = d; for (let m = 1; m <= 200; m++) { const m2 = 2 * m; let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; c = Math.abs(c) < 1e-30 ? 1e-30 : c; h *= d * c; aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; c = Math.abs(c) < 1e-30 ? 1e-30 : c; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-12) break; } return h; }
  function ibeta(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b; }
  const pT = (t, df) => ibeta(df / 2, 0.5, df / (df + t * t)); // two-sided p for Student's t
  // Every variable at every lag against mood, for one person and the first n days.
  function tests(d, n) {
    const out = [];
    for (const v of VARS) for (const lag of LAGS) {
      const x = d[v].slice(0, n - lag), y = d.mood.slice(lag, n), r = corr(x, y);
      const a = ac1(x), b = ac1(y), neff = Math.max(4, Math.min(x.length, (x.length * (1 - a * b)) / (1 + a * b)));   // Bartlett's effective sample size
      const df = neff - 2, t = r * Math.sqrt(df / Math.max(1e-9, 1 - r * r));
      out.push({ variable: v, lag, r, p: pT(t, df) });
    }
    return out;
  }
  // Release 1: report every variable and lag with |r| >= 0.3.
  const finder1 = (T) => T.filter((x) => Math.abs(x.r) >= 0.3).map((x) => ({ variable: x.variable, lag: x.lag, sign: x.r > 0 ? "+" : "-" }));
  // Release 2: autocorrelation-adjusted p values, Benjamini-Hochberg at q = 0.05 across this person's 24 tests, best lag per variable.
  function finder2(T) {
    const s = T.slice().sort((a, b) => a.p - b.p), m = s.length; let k = 0; s.forEach((x, i) => { if (x.p <= (0.05 * (i + 1)) / m) k = i + 1; });
    const keep = s.slice(0, k), best = {}; keep.forEach((x) => { if (!best[x.variable] || Math.abs(x.r) > Math.abs(best[x.variable].r)) best[x.variable] = x; });
    return Object.values(best).map((x) => ({ variable: x.variable, lag: x.lag, sign: x.r > 0 ? "+" : "-" }));
  }
  // ---- the check ----
  function check(findings) {
    const rows = [], per = {};
    for (const [id, effects] of Object.entries(PLANT)) {
      const got = (findings[id] || []).map((f) => ({ ...f, lag: +f.lag })), gold = effects.map(([v, lag, b]) => ({ variable: v, lag, sign: b > 0 ? "+" : "-" }));
      const res = got.map((f) => { const g = gold.find((g) => g.variable === f.variable && g.sign === f.sign); return { ...f, verdict: !g ? "not there" : g.lag === f.lag ? "found" : "wrong lag" }; });
      const missed = gold.filter((g) => !got.some((f) => f.variable === g.variable && f.sign === g.sign && f.lag === g.lag));
      per[id] = { res, missed, gold };
    }
    const all = Object.values(per), c = (v) => all.reduce((a, p) => a + p.res.filter((x) => x.verdict === v).length, 0);
    const planted = all.reduce((a, p) => a + p.gold.length, 0), noise = Object.keys(PLANT).filter((k) => !PLANT[k].length);
    return { per, planted, found: c("found"), wrongLag: c("wrong lag"), notThere: c("not there"), missed: all.reduce((a, p) => a + p.missed.length, 0), noiseFalse: noise.reduce((a, k) => a + per[k].res.length, 0), noise: noise.length };
  }
  // ---- UI ----
  const D = diaries(); let cur = "Release 2: adjusted, FDR-controlled";
  const $ = (id) => document.getElementById(id);
  const run = (n) => { const T = Object.fromEntries(Object.keys(PLANT).map((k) => [k, tests(D[k], n)])); return { T, rel: { "Release 1: correlation screen": Object.fromEntries(Object.entries(T).map(([k, t]) => [k, finder1(t)])), "Release 2: adjusted, FDR-controlled": Object.fromEntries(Object.entries(T).map(([k, t]) => [k, finder2(t)])) } }; };
  let state = null;
  function refresh() {
    const n = +$("gn-days").value; state = run(n);
    $("gn-tabs").innerHTML = Object.keys(state.rel).concat("Paste my own").map((k) => `<button class="${k === cur ? "on" : ""}" data-k="${k}">${k}</button>`).join("");
    $("gn-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.k; refresh(); }));
    if (cur !== "Paste my own") $("gn-json").value = JSON.stringify(state.rel[cur], null, 1);
    $("gn-matrix").innerHTML = `<div class="tablewrap"><table><tr><th>Finder, ${n} days</th><th>Planted found</th><th>Wrong lag</th><th>Missed</th><th>Not there</th><th>On the ${Object.keys(PLANT).filter((k) => !PLANT[k].length).length} noise-only people</th></tr>${Object.entries(state.rel).map(([k, f]) => { const s = check(f); return `<tr><td>${k}</td><td class="mono">${s.found}/${s.planted}</td><td class="mono">${s.wrongLag}</td><td class="mono">${s.missed}</td><td class="mono">${s.notThere}</td><td class="mono">${s.noiseFalse}</td></tr>`; }).join("")}</table></div>`;
    score();
  }
  function score() {
    let f; try { f = JSON.parse($("gn-json").value); $("gn-msg").textContent = ""; } catch (e) { $("gn-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = check(f), n = +$("gn-days").value, V = { found: "good", "wrong lag": "warn", "not there": "bad" };
    const heat = (id) => { const T = state.T[id], cell = (v, lag) => { const x = T.find((t) => t.variable === v && t.lag === lag), planted = PLANT[id].some(([pv, pl]) => pv === v && pl === lag), a = Math.min(1, Math.abs(x.r) / 0.7); return `<td class="mono" style="font-size:11.5px;text-align:center;background:${x.r > 0 ? `rgba(47,91,234,${a * 0.55})` : `rgba(179,38,30,${a * 0.45})`};${planted ? "outline:2px solid #17181c;outline-offset:-2px" : ""}">${x.r.toFixed(2)}</td>`; }; return `<table style="font-size:12px"><tr><th></th>${LAGS.map((l) => `<th>lag ${l}</th>`).join("")}</tr>${VARS.map((v) => `<tr><td class="small">${v}</td>${LAGS.map((l) => cell(v, l)).join("")}</tr>`).join("")}</table>`; };
    $("gn-out").innerHTML = `<div class="grid3" style="margin-top:12px"><div class="card"><div class="label">Planted patterns found</div><div class="stat">${s.found}/${s.planted}</div><div class="note">${s.wrongLag} more at the wrong lag · ${s.missed} missed</div></div>
      <div class="card"><div class="label">Patterns that are not there</div><div class="stat" style="color:${s.notThere ? "var(--bad)" : "var(--good)"}">${s.notThere}</div><div class="note">${s.noiseFalse} of them on the ${s.noise} people with no planted effect</div></div>
      <div class="card"><div class="label">Share of reported patterns that are real</div><div class="stat">${s.found + s.wrongLag + s.notThere ? Math.round((100 * s.found) / (s.found + s.wrongLag + s.notThere)) : 0}%</div><div class="note">Exact variable, direction and lag, over all ${n} days.</div></div></div>
      <div class="grid2" style="margin-top:12px">${Object.entries(s.per).map(([id, p]) => `<div class="case ${p.missed.length || p.res.some((x) => x.verdict !== "found") ? "fail" : "pass"}"><div class="meta"><b>${id}</b> · planted: ${p.gold.length ? p.gold.map((g) => `${g.variable} ${g.sign} lag ${g.lag}`).join(", ") : "nothing (noise only)"}</div>
        <div class="small" style="margin:4px 0">${p.res.length ? p.res.map((x) => `<span class="pill ${V[x.verdict]}">${esc(x.variable)} ${esc(x.sign)} lag ${x.lag}: ${x.verdict}</span>`).join(" ") : '<span class="note">no patterns reported</span>'} ${p.missed.map((g) => `<span class="pill bad">missed ${g.variable} lag ${g.lag}</span>`).join(" ")}</div>
        ${NOTE[id] ? `<div class="note small">${NOTE[id]}</div>` : ""}<details><summary class="small">Correlation with mood by lag (planted cell outlined)</summary>${heat(id)}</details></div>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("gn-days").oninput = refresh; $("gn-go").onclick = score;
    $("gn-vars").textContent = VARS.map((v) => `${v} (${UNITS[v]})`).join(", ") + ", mood (1 to 10)";
    refresh();
  });
})();
