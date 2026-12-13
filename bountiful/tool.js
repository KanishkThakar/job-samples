/* Yield forecast backtest harness (demo). Season-by-season replays for almonds and grapes in three invented regions.
   Every input is stored with the week it was published (and revised), models read it through an accessor that only
   returns what was available on the forecast date, and the harness logs any read of later data. Scored against final
   yields and two naive baselines, by week of season, crop and region. All data is synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const CROPS = { almonds: { unit: "lb/acre", base: { "Region A": 2300, "Region B": 2050, "Region C": 1800 } }, grapes: { unit: "t/acre", base: { "Region A": 8.2, "Region B": 6.9, "Region C": 5.6 } } };
  const REGIONS = ["Region A", "Region B", "Region C"];
  const SEASONS = Array.from({ length: 12 }, (_, i) => 2014 + i), TEST = SEASONS.filter((y) => y >= 2019);
  const WEEKS = [4, 8, 12, 16, 20, 24], LAG = 2, SURVEY1 = 10, SURVEY2 = 22, FINAL = 30;

  // ---- Synthetic warehouse: every value carries the week it was published. Final yields publish after the season. ----
  const STORE = []; const FINALS = {};
  const r = rng(2026);
  for (const crop of Object.keys(CROPS)) for (const reg of REGIONS) for (const y of SEASONS) {
    const k = `${crop}|${reg}|${y}`;
    const shock = 0.13 * gauss(r) + (r() < 0.15 ? -0.2 : 0); // weather, with an occasional bad bloom
    const Y = CROPS[crop].base[reg] * (1 + 0.012 * (y - 2014)) * Math.exp(shock);
    FINALS[k] = Y;
    STORE.push({ k, v: "weather_index", ref: 0, pub: 1, val: 0.5 * shock + 0.08 * gauss(r) });
    for (let t = 1; t <= 26; t++) STORE.push({ k, v: "canopy", ref: t, pub: t + LAG, val: shock * Math.min(1, t / 18) + 0.09 * gauss(r) * (1.2 - t / 30) });
    STORE.push({ k, v: "survey", ref: 0, pub: SURVEY1, val: Y * Math.exp(0.09 * gauss(r)) });   // first estimate
    STORE.push({ k, v: "survey", ref: 0, pub: SURVEY2, val: Y * Math.exp(0.025 * gauss(r)) });  // revised estimate
  }
  const IDX = {}; STORE.forEach((s) => ((IDX[s.k + "|" + s.v] = IDX[s.k + "|" + s.v] || []).push(s)));

  // Accessor handed to a model. `asOf` respects publication weeks. `latest` is what a plain table join gives you: the
  // newest row whatever its publication week. In strict replay `latest` is clamped to `asOf`; every read is logged.
  function accessor(week, strict, log, where) {
    const pick = (k, v, ref, limit) => { const rows = (IDX[k + "|" + v] || []).filter((s) => s.ref === ref && s.pub <= limit); return rows.length ? rows.reduce((a, b) => (b.pub > a.pub ? b : a)) : null; };
    return {
      asOf: (k, v, ref) => { const s = pick(k, v, ref, week); return s ? s.val : null; },
      latest: (k, v, ref) => { const s = pick(k, v, ref, Infinity); if (s && s.pub > week) log.push({ ...where, v, ref, pub: s.pub, week, k }); if (strict) { const a = pick(k, v, ref, week); return a ? a.val : null; } return s ? s.val : null; },
      final: (k) => FINALS[k], // only ever called for earlier seasons
    };
  }
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const prior = (crop, reg, y, n) => SEASONS.filter((s) => s < y).slice(-n).map((s) => FINALS[`${crop}|${reg}|${s}`]);
  // Ordinary least squares with a tiny ridge term.
  function ols(X, y) {
    const p = X[0].length, A = Array.from({ length: p }, () => Array(p + 1).fill(0));
    X.forEach((x, i) => { for (let a = 0; a < p; a++) { for (let b = 0; b < p; b++) A[a][b] += x[a] * x[b]; A[a][p] += x[a] * y[i]; } });
    for (let a = 0; a < p; a++) A[a][a] += 1e-6;
    for (let c = 0; c < p; c++) { let m = c; for (let i = c + 1; i < p; i++) if (Math.abs(A[i][c]) > Math.abs(A[m][c])) m = i; [A[c], A[m]] = [A[m], A[c]]; for (let i = 0; i < p; i++) if (i !== c) { const f = A[i][c] / A[c][c]; for (let j = c; j <= p; j++) A[i][j] -= f * A[c][j]; } }
    return A.map((row, i) => row[p] / row[i]);
  }

  // ---- Forecasters. Each returns a function (crop, region, season, week, data) -> forecast. ----
  // Releases r1 and r2 forecast log(yield / five-season mean) from features, refit each test season on earlier seasons only.
  function features(release, crop, reg, y, week, D) {
    const k = `${crop}|${reg}|${y}`, M = mean(prior(crop, reg, y, 5));
    const read = release === "r1" ? D.latest : D.asOf;
    // r1 reads canopy for the forecast week itself and the survey from a table join; r2 asks for what was published.
    let canopy = null; for (let t = week; t >= 1 && canopy === null; t--) canopy = read(k, "canopy", t);
    const f = [1, canopy === null ? 0 : canopy];
    if (release === "r2") f.push(D.asOf(k, "weather_index", 0) || 0);
    if (week >= SURVEY1) { const sv = read(k, "survey", 0); f.push(sv ? Math.log(sv / M) : 0); }
    return { f, M };
  }
  function releaseModel(release) {
    return (crop, reg, y, week, strict, log) => {
      const X = [], T = [];
      for (const s of SEASONS.filter((s) => s < y && s >= 2016)) for (const rg of REGIONS) {
        const D = accessor(week, strict, log, { release, crop, reg: rg, season: s, train: true });
        const { f, M } = features(release, crop, rg, s, week, D); X.push(f); T.push(Math.log(FINALS[`${crop}|${rg}|${s}`] / M));
      }
      const b = ols(X, T);
      const D = accessor(week, strict, log, { release, crop, reg, season: y, train: false });
      const { f, M } = features(release, crop, reg, y, week, D);
      return M * Math.exp(f.reduce((a, v, i) => a + v * b[i], 0));
    };
  }
  const MODELS = {
    "Last season": { kind: "baseline", f: (crop, reg, y) => prior(crop, reg, y, 1)[0] },
    "5-season mean": { kind: "baseline", f: (crop, reg, y) => mean(prior(crop, reg, y, 5)) },
    "Release r1": { kind: "release", f: releaseModel("r1") },
    "Release r2": { kind: "release", f: releaseModel("r2") },
  };

  // ---- Backtest: every test season, crop, region and forecast week ----
  function backtest(strict) {
    const rows = [], log = [];
    for (const [name, m] of Object.entries(MODELS)) for (const crop of Object.keys(CROPS)) for (const reg of REGIONS) for (const y of TEST) for (const w of WEEKS) {
      const fc = m.f(crop, reg, y, w, strict, log), act = FINALS[`${crop}|${reg}|${y}`];
      rows.push({ model: name, crop, reg, y, w, fc, act, ape: Math.abs(fc - act) / act });
    }
    return { rows, log };
  }
  const STRICT = backtest(true), LOOSE = backtest(false);
  const mape = (rows) => (rows.length ? 100 * mean(rows.map((r) => r.ape)) : NaN);
  const COLORS = { "Last season": "#9aa0ad", "5-season mean": "#5d6170", "Release r1": "#b3261e", "Release r2": "#2f5bea" };

  function chart(crop, reg) {
    const W = 560, H = 260, L = 44, B = 30, T = 12, R = 120;
    const sel = (rows, m) => rows.filter((r) => r.model === m && (crop === "all" || r.crop === crop) && (reg === "all" || r.reg === reg));
    const lines = Object.keys(MODELS).map((m) => ({ m, pts: WEEKS.map((w) => mape(sel(STRICT.rows, m).filter((r) => r.w === w))), dash: "" }));
    lines.push({ m: "Release r1 as its own backtest ran", pts: WEEKS.map((w) => mape(sel(LOOSE.rows, "Release r1").filter((r) => r.w === w))), dash: "5 4", color: "#b3261e" });
    const ymax = Math.ceil(Math.max(...lines.flatMap((l) => l.pts)) / 5) * 5;
    const X = (i) => L + (i * (W - L - R)) / (WEEKS.length - 1), Y = (v) => T + (H - T - B) * (1 - v / ymax);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Error by week of season">`;
    for (let v = 0; v <= ymax; v += 5) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}%</text>`;
    WEEKS.forEach((w, i) => (s += `<text x="${X(i)}" y="${H - 10}" font-size="11" text-anchor="middle" fill="#5d6170">wk ${w}</text>`));
    lines.forEach((l, j) => {
      const c = l.color || COLORS[l.m];
      s += `<polyline fill="none" stroke="${c}" stroke-width="2" ${l.dash ? `stroke-dasharray="${l.dash}"` : ""} points="${l.pts.map((v, i) => `${X(i)},${Y(v)}`).join(" ")}"/>`;
      s += `<text x="${W - R + 6}" y="${T + 14 + j * 16}" font-size="11" fill="${c}">${esc(l.m.replace(" as its own backtest ran", " (leaky)"))}</text>`;
    });
    return s + "</svg>";
  }

  function render() {
    const crop = document.getElementById("bf-crop").value, reg = document.getElementById("bf-reg").value, wk = +document.getElementById("bf-week").value;
    document.getElementById("bf-week-v").textContent = wk;
    const f = (rows) => rows.filter((r) => (crop === "all" || r.crop === crop) && (reg === "all" || r.reg === reg));
    document.getElementById("bf-chart").innerHTML = chart(crop, reg);
    // Summary at the chosen week
    const at = (rows, m) => mape(f(rows).filter((r) => r.model === m && r.w === wk));
    const leaks = (rel) => STRICT.log.filter((l) => l.release === rel && l.week === wk && (crop === "all" || l.crop === crop) && (reg === "all" || l.reg === reg));
    const uniq = (xs) => new Set(xs.map((l) => [l.crop, l.reg, l.season].join("|"))).size;
    const nFc = f(STRICT.rows).filter((r) => r.model === "Release r1" && r.w === wk).length;
    document.getElementById("bf-sum").innerHTML = `<table><tr><th>Forecaster</th><th>MAPE at week ${wk}, strict replay</th><th>As the release's own backtest ran</th><th>Forecasts that read data published later</th></tr>${Object.keys(MODELS).map((m) => {
      const n = MODELS[m].kind === "release" ? uniq(leaks(m.slice(-2)).filter((l) => !l.train)) : 0;
      return `<tr><td>${esc(m)}</td><td class="mono">${at(STRICT.rows, m).toFixed(1)}%</td><td class="mono">${MODELS[m].kind === "release" ? at(LOOSE.rows, m).toFixed(1) + "%" : "same"}</td><td>${n ? `<span class="pill bad">${n} of ${nFc}</span>` : '<span class="pill good">none</span>'}</td></tr>`; }).join("")}</table>`;
    // Error by region x crop for each release at the chosen week
    const cell = (m, c, g) => { const v = mape(STRICT.rows.filter((r) => r.model === m && r.crop === c && r.reg === g && r.w === wk)); const base = mape(STRICT.rows.filter((r) => r.model === "5-season mean" && r.crop === c && r.reg === g && r.w === wk)); return `<td class="mono" style="background:${v < base ? "var(--good-soft)" : "var(--bad-soft)"}">${v.toFixed(1)}%</td>`; };
    document.getElementById("bf-grid").innerHTML = `<table><tr><th>Week ${wk}, strict replay</th>${Object.keys(CROPS).flatMap((c) => REGIONS.map((g) => `<th>${c} · ${g.slice(-1)}</th>`)).join("")}</tr>${Object.keys(MODELS).map((m) => `<tr><td>${esc(m)}</td>${Object.keys(CROPS).flatMap((c) => REGIONS.map((g) => cell(m, c, g))).join("")}</tr>`).join("")}</table><div class="note small" style="margin-top:6px">Green: lower error than the 5-season mean for that crop and region. Each cell averages ${TEST.length} test seasons.</div>`;
    // Leak examples
    const test = leaks("r1").filter((l) => !l.train);
    const ex = ["canopy", "survey"].map((v) => test.find((l) => l.v === v)).filter(Boolean);
    const vs = { survey: "survey estimate", canopy: "canopy index" };
    document.getElementById("bf-leak").innerHTML = ex.length ? ex.map((l) => `<div class="small" style="margin:4px 0"><span class="pill bad">r1</span> season ${l.season}, ${esc(l.crop)}, ${esc(l.reg)}, forecast at week ${l.week}: read the ${vs[l.v]}${l.v === "canopy" ? ` for week ${l.ref}` : ""} published in week ${l.pub}${l.v === "survey" ? " (the revision)" : ""}.</div>`).join("") + `<div class="note small" style="margin-top:6px">${test.length} reads of later data in the forecasts shown and ${leaks("r1").length - test.length} more in the earlier seasons r1 was fitted on, where it used revised values that a forecast made at week ${wk} of those seasons would not have seen. Release r2 reads through the as-of accessor and has none.</div>` : '<div class="small"><span class="pill good">no reads after the forecast date at this week</span></div>';
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bf-crop").innerHTML = `<option value="all">Both crops</option>` + Object.keys(CROPS).map((c) => `<option value="${c}">${c} (${CROPS[c].unit})</option>`).join("");
    document.getElementById("bf-reg").innerHTML = `<option value="all">All regions</option>` + REGIONS.map((g) => `<option>${g}</option>`).join("");
    document.getElementById("bf-crop").value = "all"; document.getElementById("bf-reg").value = "all";
    ["bf-crop", "bf-reg", "bf-week"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
