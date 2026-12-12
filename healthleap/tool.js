/* Risk score validation set (demo). A synthetic inpatient cohort from three sites and two periods, where each site
   charts differently (missing weights, a template that pre-ticks poor intake, fewer albumin orders, a thin problem
   list). Two model releases are fitted in the browser by logistic regression on the development data, then scored
   per site, period and unit for ranking (AUROC) and calibration (observed/expected, calibration slope, ECE), with
   false flags at a chosen threshold and a reliability plot. Patients, sites and effects are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const sig = (z) => 1 / (1 + Math.exp(-z));
  const SITES = ["Site A", "Site B", "Site C"], PERIODS = ["2025 H1", "2026 H1"], UNITS = ["Medicine", "Surgery", "Oncology"];
  // How each site charts. Missing values are filled by the pipeline with a default, as many pipelines do.
  const CHART = {
    "Site A": { miss_wt: 0.05, miss_loss: 0.1, intake_default: 0, miss_alb: 0.1, dementia_recorded: 0.95, onc_protocol: 0 },
    "Site B": { miss_wt: 0.08, miss_loss: 0.15, intake_default: 0, miss_alb: 0.1, miss_alb_2026: 0.6, dementia_recorded: 0.5, onc_protocol: 0 },
    "Site C": { miss_wt: 0.4, miss_loss: 0.2, intake_default: 0.4, miss_alb: 0.15, dementia_recorded: 0.9, onc_protocol: 0.9 },
  };
  const CHART_NOTES = [
    "Site A charts weight, weight loss and albumin for most patients; it is the development site.",
    "Site B records dementia on the problem list for only half of the patients who have it, and in 2026 orders albumin far less often (60% missing).",
    "Site C has no weight for 40% of patients and no weight-loss history for 20%, its nursing template pre-ticks \"eats under 50%\" for 40% of patients, and its oncology unit orders an oral nutrition supplement for 90% of admissions by protocol. It does not run a delirium screen, so it has no delirium labels.",
    "Missing values are filled with a default: weight loss 0%, BMI 26, albumin 35 g/L, dementia no.",
  ];
  function cohort() {
    const r = rng(2026), out = [];
    for (const site of SITES) for (const period of PERIODS) for (let i = 0; i < 900; i++) {
      const unit = UNITS[r() < 0.5 ? 0 : r() < 0.6 ? 1 : 2], age = Math.round(Math.min(98, Math.max(18, 68 + 14 * gauss(r))));
      const bmi = Math.max(14, 26 + 5 * gauss(r)), loss = Math.max(0, (unit === "Oncology" ? 4 : 1.5) * -Math.log(r() + 1e-9) + gauss(r));
      const intake = r() < sig(-1.6 + 0.25 * loss + (unit === "Oncology" ? 0.8 : 0)) ? 1 : 0;
      const zM = -2.4 + 0.22 * loss + 1.1 * intake - 0.12 * (bmi - 24) + 0.015 * (age - 65) + 0.5 * (unit === "Oncology") + 0.4 * gauss(r);
      const malnut = r() < sig(zM) ? 1 : 0, alb = 38 - 5 * malnut - 0.3 * loss + 3 * gauss(r);
      const supp = r() < (malnut ? 0.6 : intake ? 0.25 : 0.04) ? 1 : 0;
      const dementia = r() < sig(-3 + 0.07 * (age - 70)) ? 1 : 0, sedative = r() < 0.18 ? 1 : 0;
      const zD = -3.6 + 0.06 * (age - 65) + 1.6 * dementia + 0.9 * sedative + 0.8 * (unit === "Surgery") + 0.5 * malnut;
      const delirium = r() < sig(zD) ? 1 : 0;
      const c = CHART[site], missAlb = period === "2026 H1" && c.miss_alb_2026 ? c.miss_alb_2026 : c.miss_alb;
      out.push({ site, period, unit, malnut, delirium: site === "Site C" ? null : delirium,
        x: { bmi: r() < c.miss_wt ? 26 : bmi, loss: r() < c.miss_loss ? 0 : loss, intake: intake || r() < c.intake_default ? 1 : 0, alb: r() < missAlb ? 35 : alb,
          age, onc: +(unit === "Oncology"), surg: +(unit === "Surgery"), dementia: dementia && r() < c.dementia_recorded ? 1 : 0, sedative, supp: supp || (unit === "Oncology" && r() < c.onc_protocol) ? 1 : 0 } });
    }
    return out;
  }
  const DATA = cohort();
  // Logistic regression by Newton's method with a small ridge penalty.
  function fit(rows, y, feats) {
    const X = rows.map((p) => [1, ...feats.map((f) => p.x[f])]), k = feats.length + 1; let w = Array(k).fill(0);
    const mu = feats.map((f) => rows.reduce((s, p) => s + p.x[f], 0) / rows.length), sd = feats.map((f, j) => Math.sqrt(rows.reduce((s, p) => s + (p.x[f] - mu[j]) ** 2, 0) / rows.length) || 1);
    const Z = X.map((row) => [1, ...row.slice(1).map((v, j) => (v - mu[j]) / sd[j])]);
    for (let it = 0; it < 25; it++) {
      const g = Array(k).fill(0), H = Array.from({ length: k }, () => Array(k).fill(0));
      Z.forEach((z, i) => { const p = sig(z.reduce((s, v, j) => s + v * w[j], 0)), e = p - y[i], q = p * (1 - p); for (let a = 0; a < k; a++) { g[a] += e * z[a]; for (let b = 0; b < k; b++) H[a][b] += q * z[a] * z[b]; } });
      for (let a = 1; a < k; a++) { g[a] += 1e-3 * w[a]; H[a][a] += 1e-3; }
      const M = H.map((row, a) => [...row, g[a]]);
      for (let c = 0; c < k; c++) { let pv = c; for (let rr = c + 1; rr < k; rr++) if (Math.abs(M[rr][c]) > Math.abs(M[pv][c])) pv = rr; [M[c], M[pv]] = [M[pv], M[c]]; for (let rr = 0; rr < k; rr++) if (rr !== c) { const f = M[rr][c] / M[c][c]; for (let q = c; q <= k; q++) M[rr][q] -= f * M[c][q]; } }
      w = w.map((v, a) => v - M[a][k] / M[a][a]);
    }
    return (p) => sig(w[0] + feats.reduce((s, f, j) => s + w[j + 1] * (p.x[f] - mu[j]) / sd[j], 0));
  }
  const TASKS = {
    malnut: { name: "Malnutrition", label: (p) => p.malnut, releases: {
      "Model v1 (synthetic)": { feats: ["bmi", "loss", "intake", "alb"], train: (p) => p.site === "Site A" && p.period === "2025 H1", note: "4 charted features, trained on Site A 2025 H1" },
      "Model v2 (synthetic)": { feats: ["bmi", "loss", "intake", "alb", "age", "onc", "supp"], train: (p) => p.site !== "Site C" && p.period === "2025 H1", note: "adds age, oncology unit and \"supplement ordered\", trained on Sites A and B 2025 H1" } } },
    delirium: { name: "Delirium", label: (p) => p.delirium, releases: {
      "Model v1 (synthetic)": { feats: ["age", "dementia", "sedative"], train: (p) => p.site === "Site A" && p.period === "2025 H1", note: "3 features, trained on Site A 2025 H1" },
      "Model v2 (synthetic)": { feats: ["age", "dementia", "sedative", "surg", "alb"], train: (p) => p.site !== "Site C" && p.period === "2025 H1", note: "adds surgical unit and albumin, trained on Sites A and B 2025 H1" } } },
  };
  const models = {};
  const scores = (task, rel) => { const key = task + "|" + rel; if (!models[key]) { const T = TASKS[task], R = T.releases[rel], tr = DATA.filter((p) => R.train(p) && T.label(p) !== null); const f = fit(tr, tr.map(T.label), R.feats); models[key] = DATA.map(f); } return models[key]; };
  // ---- metrics ----
  function auroc(ps, ys) {
    const idx = ps.map((p, i) => i).sort((a, b) => ps[a] - ps[b]); const rank = Array(ps.length); let i = 0;
    while (i < idx.length) { let j = i; while (j + 1 < idx.length && ps[idx[j + 1]] === ps[idx[i]]) j++; for (let k = i; k <= j; k++) rank[idx[k]] = (i + j) / 2 + 1; i = j + 1; }
    const n1 = ys.filter((y) => y).length, n0 = ys.length - n1; if (!n1 || !n0) return NaN;
    return (ys.reduce((s, y, k) => s + (y ? rank[k] : 0), 0) - (n1 * (n1 + 1)) / 2) / (n1 * n0);
  }
  function calSlope(ps, ys) { let a = 0, b = 1; const L = ps.map((p) => Math.log(Math.min(1 - 1e-6, Math.max(1e-6, p)) / (1 - Math.min(1 - 1e-6, Math.max(1e-6, p)))));
    for (let it = 0; it < 30; it++) { let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0; L.forEach((l, i) => { const p = sig(a + b * l), e = p - ys[i], q = p * (1 - p); g0 += e; g1 += e * l; h00 += q; h01 += q * l; h11 += q * l * l; });
      const det = h00 * h11 - h01 * h01; if (!det) break; a -= (h11 * g0 - h01 * g1) / det; b -= (h00 * g1 - h01 * g0) / det; } return b; }
  function bins(ps, ys, nb = 10) { const B = Array.from({ length: nb }, () => ({ n: 0, p: 0, y: 0 })); ps.forEach((p, i) => { const k = Math.min(nb - 1, Math.floor(p * nb)); B[k].n++; B[k].p += p; B[k].y += ys[i]; }); return B; }
  function metrics(ps, ys, thr) {
    const n = ys.length, pos = ys.reduce((a, b) => a + b, 0), exp = ps.reduce((a, b) => a + b, 0), B = bins(ps, ys);
    const flags = ps.filter((p) => p >= thr).length, tp = ps.filter((p, i) => p >= thr && ys[i]).length;
    return { n, prev: pos / n, mean: exp / n, oe: pos / exp, slope: calSlope(ps, ys), ece: B.reduce((s, b) => s + (b.n ? (b.n / n) * Math.abs(b.p / b.n - b.y / b.n) : 0), 0), auc: auroc(ps, ys), flags100: (100 * flags) / n, false100: (100 * (flags - tp)) / n, ppv: flags ? tp / flags : NaN, sens: pos ? tp / pos : NaN, B };
  }
  const status = (m) => { const s = []; if (m.auc < 0.7) s.push(["bad", "weak ranking"]); if (m.oe < 0.8 || m.oe > 1.25) s.push(["warn", m.oe < 1 ? "over-predicts" : "under-predicts"]); if (m.slope < 0.8 || m.slope > 1.2) s.push(["warn", "slope off"]); return s.length ? s : [["good", "holds"]]; };
  const $ = (id) => document.getElementById(id);
  function groups(task, by) {
    const T = TASKS[task], g = {}; DATA.forEach((p, i) => { if (T.label(p) === null) return; const k = by === "site" ? p.site : by === "unit" ? `${p.site} · ${p.unit}` : `${p.site} · ${p.period}`; (g[k] = g[k] || []).push(i); }); return g;
  }
  function plot(task, rel, thr) {
    const W = 330, H = 250, L = 38, B = 30, T = 10, R = 10, X = (v) => L + v * (W - L - R), Y = (v) => T + (1 - v) * (H - T - B), col = { "Site A": "#2f5bea", "Site B": "#1f7a4d", "Site C": "#b3261e" };
    const lab = TASKS[task].label, ps = scores(task, rel);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Reliability diagram by site"><line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="#ccc" stroke-dasharray="4 3"/><line x1="${X(thr)}" x2="${X(thr)}" y1="${Y(0)}" y2="${Y(1)}" stroke="#c08a2c" stroke-dasharray="2 3"/>`;
    for (let v = 0; v <= 1; v += 0.25) s += `<text x="${X(v)}" y="${H - 12}" font-size="10" text-anchor="middle" fill="#5d6170">${v}</text><text x="${L - 4}" y="${Y(v) + 3}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    s += `<text x="${(L + W) / 2}" y="${H}" font-size="10" text-anchor="middle" fill="#5d6170">predicted risk</text>`;
    for (const site of SITES) {
      const ix = DATA.map((p, i) => i).filter((i) => DATA[i].site === site && lab(DATA[i]) !== null); if (!ix.length) continue;
      const bb = bins(ix.map((i) => ps[i]), ix.map((i) => lab(DATA[i]))).filter((b) => b.n >= 15);
      s += `<path d="${bb.map((b, k) => `${k ? "L" : "M"}${X(b.p / b.n).toFixed(1)},${Y(b.y / b.n).toFixed(1)}`).join("")}" fill="none" stroke="${col[site]}" stroke-width="2"/>` + bb.map((b) => `<circle cx="${X(b.p / b.n).toFixed(1)}" cy="${Y(b.y / b.n).toFixed(1)}" r="3" fill="${col[site]}"/>`).join("");
    }
    return s + `</svg><div class="row small" style="gap:12px">${SITES.map((x) => `<span style="color:${col[x]}">● ${x}</span>`).join("")}<span class="note">observed rate per 0.1 bin (bins with 15+ patients); dashed amber line is the threshold</span></div>`;
  }
  function render() {
    const task = $("hl-task").value, rel = $("hl-rel").value, by = $("hl-group").value, thr = +$("hl-thr").value, T = TASKS[task];
    $("hl-thr-v").textContent = thr.toFixed(2);
    const other = Object.keys(T.releases).find((n) => n !== rel), ps = scores(task, rel), po = scores(task, other);
    const all = DATA.map((p, i) => i).filter((i) => T.label(DATA[i]) !== null), y = (ix) => ix.map((i) => T.label(DATA[i]));
    const tot = metrics(all.map((i) => ps[i]), y(all), thr), G = groups(task, by);
    const rows = Object.entries(G).map(([k, ix]) => ({ k, m: metrics(ix.map((i) => ps[i]), y(ix), thr), o: metrics(ix.map((i) => po[i]), y(ix), thr) }));
    const drift = rows.filter((r) => r.m.oe < 0.8 || r.m.oe > 1.25 || r.m.slope < 0.8 || r.m.slope > 1.2), worst = rows.reduce((a, r) => (r.m.auc < a.m.auc ? r : a), rows[0]), worstF = rows.reduce((a, r) => (r.m.false100 > a.m.false100 ? r : a), rows[0]);
    const f2 = (v) => (Number.isNaN(v) ? "n/a" : v.toFixed(2)), f3 = (v) => (Number.isNaN(v) ? "n/a" : v.toFixed(3));
    $("hl-out").innerHTML = `<p class="small">${esc(T.name)} · ${esc(rel)}: ${esc(T.releases[rel].note)}. ${all.length.toLocaleString()} labelled stays${task === "delirium" ? " (Site C has no delirium labels)" : ""}.</p>
      <div class="grid3"><div class="card"><div class="label">AUROC, all labelled stays</div><div class="stat">${f3(tot.auc)}</div><div class="note">Worst group: ${esc(worst.k)} at ${f3(worst.m.auc)}.</div></div>
      <div class="card"><div class="label">Groups with calibration drift</div><div class="stat" style="color:${drift.length ? "var(--warn)" : "var(--good)"}">${drift.length}/${rows.length}</div><div class="note">Observed/expected outside 0.8 to 1.25, or slope outside 0.8 to 1.2.</div></div>
      <div class="card"><div class="label">False flags per 100 stays</div><div class="stat">${f2(worstF.m.false100)}</div><div class="note">Highest group, ${esc(worstF.k)}, at threshold ${thr.toFixed(2)} (all stays: ${f2(tot.false100)}).</div></div></div>
      <div class="grid2" style="margin-top:14px;grid-template-columns:3fr 2fr"><div class="tablewrap"><table><tr><th>Group</th><th>n</th><th>Rate</th><th>Mean risk</th><th>O/E</th><th>Slope</th><th>ECE</th><th>AUROC</th><th>vs ${esc(other.replace(" (synthetic)", ""))}</th><th>False flags /100</th><th></th></tr>
      ${rows.map((r) => `<tr><td class="small"><b>${esc(r.k)}</b></td><td class="mono small">${r.m.n}</td><td class="mono small">${f3(r.m.prev)}</td><td class="mono small">${f3(r.m.mean)}</td><td class="mono small">${f2(r.m.oe)}</td><td class="mono small">${f2(r.m.slope)}</td><td class="mono small">${f3(r.m.ece)}</td><td class="mono small">${f3(r.m.auc)}</td><td class="mono small" style="color:${r.m.auc - r.o.auc < -0.01 ? "var(--bad)" : r.m.auc - r.o.auc > 0.01 ? "var(--good)" : "inherit"}">${(r.m.auc - r.o.auc >= 0 ? "+" : "") + f3(r.m.auc - r.o.auc)}</td><td class="mono small">${f2(r.m.false100)}</td><td>${status(r.m).map(([c, t]) => `<span class="pill ${c}">${t}</span>`).join(" ")}</td></tr>`).join("")}</table></div>
      <div class="card"><div class="label">Reliability by site</div>${plot(task, rel, thr)}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("hl-notes").innerHTML = `<ul class="small">${CHART_NOTES.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`;
    $("hl-rel").innerHTML = Object.keys(TASKS.malnut.releases).map((n) => `<option>${esc(n)}</option>`).join("");
    $("hl-rel").value = "Model v2 (synthetic)";
    ["hl-task", "hl-rel", "hl-group", "hl-thr"].forEach((id) => ($(id).oninput = $(id).onchange = render));
    render();
  });
})();
