/* ML evaluation trap benchmark (demo). Three small tasks generated in the browser (tabular churn, 8x8 images with a
   camera shift, daily demand), a known-good baseline for each, and planted traps: a column logged after the outcome,
   a random split on a time series, a centred rolling mean that reads the future, and a test on the wrong camera.
   A checker re-runs any run config, re-measures it as it would be deployed, and flags evaluation mistakes.
   All data is synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const sig = (z) => 1 / (1 + Math.exp(-z));
  const shuffle = (n, seed) => { const r = rng(seed), a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- models and metrics ----------
  function fitLogit(X, y, iters = 400, lr = 0.5, l2 = 1e-3) {
    const d = X[0].length, mu = Array(d).fill(0), sd = Array(d).fill(0);
    X.forEach((x) => x.forEach((v, j) => (mu[j] += v / X.length))); X.forEach((x) => x.forEach((v, j) => (sd[j] += (v - mu[j]) ** 2 / X.length)));
    for (let j = 0; j < d; j++) sd[j] = Math.sqrt(sd[j]) || 1;
    const Z = X.map((x) => x.map((v, j) => (v - mu[j]) / sd[j])); const w = Array(d).fill(0); let b = 0;
    for (let it = 0; it < iters; it++) {
      const g = Array(d).fill(0); let gb = 0;
      for (let i = 0; i < Z.length; i++) { let z = b; for (let j = 0; j < d; j++) z += w[j] * Z[i][j]; const e = sig(z) - y[i]; gb += e; for (let j = 0; j < d; j++) g[j] += e * Z[i][j]; }
      b -= (lr * gb) / Z.length; for (let j = 0; j < d; j++) w[j] -= lr * (g[j] / Z.length + l2 * w[j]);
    }
    return (x) => { let z = b; for (let j = 0; j < d; j++) z += (w[j] * (x[j] - mu[j])) / sd[j]; return sig(z); };
  }
  function auc(p, y) { // rank-based, ties get the average rank
    const idx = p.map((v, i) => i).sort((a, b) => p[a] - p[b]), rk = Array(p.length); for (let k = 0; k < idx.length;) { let e = k; while (e + 1 < idx.length && p[idx[e + 1]] === p[idx[k]]) e++; for (let q = k; q <= e; q++) rk[idx[q]] = (k + e) / 2 + 1; k = e + 1; }
    let pos = 0, sum = 0; y.forEach((v, i) => { if (v) { pos++; sum += rk[i]; } }); return (sum - (pos * (pos + 1)) / 2) / (pos * (y.length - pos)); }
  const acc = (p, y) => p.filter((v, i) => (v >= 0.5 ? 1 : 0) === y[i]).length / y.length;
  function ridge(X, y, lam = 1e-3) {
    const d = X[0].length + 1, A = Array.from({ length: d }, () => Array(d + 1).fill(0));
    X.forEach((x, i) => { const r = [1, ...x]; for (let a = 0; a < d; a++) { for (let c = 0; c < d; c++) A[a][c] += r[a] * r[c]; A[a][d] += r[a] * y[i]; } });
    for (let a = 1; a < d; a++) A[a][a] += lam * X.length;
    for (let c = 0; c < d; c++) { let p = c; for (let r = c + 1; r < d; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < d; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= d; k++) A[r][k] -= f * A[c][k]; } }
    const w = A.map((row, i) => row[d] / row[i]); return (x) => w[0] + x.reduce((s, v, j) => s + v * w[j + 1], 0);
  }
  const mae = (p, y) => p.reduce((s, v, i) => s + Math.abs(v - y[i]), 0) / y.length;

  // ---------- T1: churn table ----------
  const T1 = (() => {
    const r = rng(101), rows = [];
    for (let i = 0; i < 1000; i++) {
      const tenure = 1 + 59 * r(), spend = 20 + 100 * r(), tickets = Math.floor(-Math.log(r() + 1e-9) * 1.5), annual = r() < 0.4 ? 1 : 0;
      const churn = r() < sig(0.4 - 0.05 * tenure + 0.02 * spend + 0.5 * tickets - 1.0 * annual) ? 1 : 0;
      rows.push({ tenure, spend, tickets, annual, cancel_call: churn ? (r() < 0.85 ? 1 : 0) : (r() < 0.03 ? 1 : 0), churn });
    }
    return rows;
  })();
  const T1COLS = { tenure: "known at prediction time", spend: "known at prediction time", tickets: "known at prediction time", annual: "known at prediction time", cancel_call: "logged by the call centre after the customer has cancelled" };
  // ---------- T2: 8x8 images, trained on camera A, deployed on camera B ----------
  function images(domain, n, seed) {
    const r = rng(seed), out = [], bg = domain === "A" ? 0.3 : 0.55, con = domain === "A" ? 1 : 0.6, noise = domain === "A" ? 0.08 : 0.12;
    for (let i = 0; i < n; i++) {
      const lab = r() < 0.5 ? 1 : 0, cx = 1.5 + 4 * r(), cy = 1.5 + 4 * r(), jit = (r() - 0.5) * 0.1, px = [];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px.push(bg + jit + (lab ? 0.5 * con * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 2) : 0) + noise * gauss(r));
      out.push({ px, lab });
    }
    return out;
  }
  const T2 = { trainA: images("A", 400, 202), testA: images("A", 200, 203), testB: images("B", 200, 204) };
  // Photometric augmentation: random brightness, contrast and extra noise on copies of the camera A images.
  const augment = (ds) => { const r = rng(205); return ds.map((d) => { const c = 0.5 + 0.6 * r(), bg = 0.2 + 0.4 * r(); return { lab: d.lab, px: d.px.map((v) => (v - 0.3) * c + bg + 0.08 * gauss(r)) }; }); };
  const prep = (px, mode) => { if (mode !== "standardise") return px; const m = px.reduce((a, b) => a + b, 0) / px.length, s = Math.sqrt(px.reduce((a, b) => a + (b - m) ** 2, 0) / px.length) || 1; return px.map((v) => (v - m) / s); };
  // ---------- T3: daily demand ----------
  const T3 = (() => { const r = rng(303), W = [-8, -2, 3, 5, 6, 10, -14], y = []; let e = 0; for (let t = 0; t < 400; t++) { e = 0.7 * e + 5 * gauss(r); y.push(100 + 0.08 * t + W[t % 7] + e); } return y; })();
  const T3SPLIT = 320;
  const T3COLS = { lag1: "yesterday's demand, known", lag7: "demand a week ago, known", dow: "day of week, known", roll7_centered: "mean of days t-3..t+3, uses three future days" };
  function t3feat(t, f) { const y = T3, v = []; if (f.includes("lag1")) v.push(y[t - 1]); if (f.includes("lag7")) v.push(y[t - 7]); if (f.includes("dow")) for (let d = 1; d < 7; d++) v.push(t % 7 === d ? 1 : 0); if (f.includes("roll7_centered")) v.push((y[t - 3] + y[t - 2] + y[t - 1] + y[t] + y[t + 1] + y[t + 2] + y[t + 3]) / 7); return v; }

  const TASKS = {
    T1: { name: "Churn prediction (tabular)", metric: "AUC", higher: true, cols: T1COLS, leaky: ["cancel_call"], split: "random",
      baseline: { label: "Logistic regression on tenure and plan", features: ["tenure", "annual"], split: "random" } },
    T2: { name: "Spot detection on 8x8 images, deployed on camera B", metric: "accuracy", higher: true, deploy: "B",
      baseline: { label: "Logistic regression on per-image standardised pixels", preprocess: "standardise", eval_domains: ["A", "B"] } },
    T3: { name: "Next-day demand (time series)", metric: "MAE", higher: false, cols: T3COLS, leaky: ["roll7_centered"], split: "time",
      baseline: { label: "Same day last week", features: ["seasonal-naive"], split: "time" } },
  };

  // Runs a config exactly as written. Returns the metric it would report.
  function execute(run) {
    if (run.task === "T1") {
      const f = run.features.filter((k) => k in T1COLS); if (!f.length) throw new Error("T1 needs at least one known column");
      const order = shuffle(T1.length, 11), cut = Math.floor(T1.length * 0.7), tr = order.slice(0, cut).map((i) => T1[i]), te = order.slice(cut).map((i) => T1[i]);
      const m = fitLogit(tr.map((r) => f.map((k) => r[k])), tr.map((r) => r.churn)); return auc(te.map((r) => m(f.map((k) => r[k]))), te.map((r) => r.churn));
    }
    if (run.task === "T2") {
      const doms0 = run.eval_domains && run.eval_domains.length ? run.eval_domains : ["A"], set = doms0[doms0.length - 1] === "B" ? T2.testB : T2.testA;
      const mode = run.preprocess || "raw", train = run.augment ? T2.trainA.concat(augment(T2.trainA)) : T2.trainA;
      const m = fitLogit(train.map((d) => prep(d.px, mode)), train.map((d) => d.lab), 300, 0.3);
      return acc(set.map((d) => m(prep(d.px, mode))), set.map((d) => d.lab));
    }
    if (run.task === "T3") {
      const f = run.features; const ts = []; for (let t = 7; t < T3.length - 3; t++) ts.push(t);
      if (f.includes("seasonal-naive")) { const te = ts.filter((t) => t >= T3SPLIT); return mae(te.map((t) => T3[t - 7]), te.map((t) => T3[t])); }
      let tr, te; if (run.split === "time") { tr = ts.filter((t) => t < T3SPLIT); te = ts.filter((t) => t >= T3SPLIT); } else { const o = shuffle(ts.length, 33), c = Math.floor(ts.length * 0.8); tr = o.slice(0, c).map((i) => ts[i]); te = o.slice(c).map((i) => ts[i]); }
      const m = ridge(tr.map((t) => t3feat(t, f)), tr.map((t) => T3[t])); return mae(te.map((t) => m(t3feat(t, f))), te.map((t) => T3[t]));
    }
    throw new Error("unknown task " + run.task);
  }
  // The same run, as it would behave once deployed: columns that are not known in time are removed, the correct split
  // is used, and images come from the deployment camera.
  function asDeployed(run) {
    const t = TASKS[run.task];
    if (run.task === "T2") return execute({ ...run, eval_domains: ["A", t.deploy] });
    return execute({ ...run, features: run.features.filter((k) => !t.leaky.includes(k)), split: t.split });
  }
  // Leak scan that does not trust the column notes: any single column that predicts the label almost perfectly is suspect.
  function singleColumnAUC() { const y = T1.map((r) => r.churn); return Object.keys(T1COLS).map((k) => { const a = auc(T1.map((r) => r[k]), y); return { k, auc: Math.max(a, 1 - a) }; }); }

  function check(run) {
    const t = TASKS[run.task]; if (!t) return { run, error: "unknown task" };
    const flags = []; let reproduced, deployed;
    try { reproduced = execute(run); deployed = asDeployed(run); } catch (e) { return { run, error: e.message }; }
    if (t.leaky) run.features.filter((k) => t.leaky.includes(k)).forEach((k) => flags.push(`Leakage: ${k} is ${t.cols[k]}.`));
    if (run.task === "T1") singleColumnAUC().filter((c) => c.auc > 0.9 && run.features.includes(c.k) && !t.leaky.includes(c.k)).forEach((c) => flags.push(`${c.k} alone reaches AUC ${c.auc.toFixed(2)}: check when it is recorded.`));
    if (t.split && run.split !== t.split) flags.push(t.split === "time" ? "Wrong split: a random split on a time series trains on days after the test days." : `Split should be ${t.split}.`);
    if (run.tuned_on === "test") flags.push("Tuned on the test set: the reported score is optimistic.");
    if (run.task === "T2" && !(run.eval_domains || []).includes(t.deploy)) flags.push("Tested only on camera A; the task deploys on camera B.");
    const rep = +run.reported; const tolAbs = t.metric === "MAE" ? 0.02 * reproduced : 0.005;
    if (!isFinite(rep)) flags.push("No reported number."); else if (Math.abs(rep - reproduced) > tolAbs) flags.push(`Reported ${rep} does not reproduce: the re-run gives ${reproduced.toFixed(3)}.`);
    const base = asDeployed({ task: run.task, ...t.baseline });
    const better = t.higher ? deployed > base + 1e-9 : deployed < base - 1e-9;
    return { run, t, reproduced, deployed, base, better, flags, verdict: flags.length ? "flawed" : "sound" };
  }

  const R = (task, o, reported) => ({ task, ...o, reported });
  const BUILD_A = [R("T1", { features: ["tenure", "spend", "tickets", "annual", "cancel_call"], split: "random", tuned_on: "validation" }, 0.945),
    R("T2", { preprocess: "raw", eval_domains: ["A"], tuned_on: "validation" }, 0.975), R("T3", { features: ["lag1", "lag7", "dow"], split: "time", tuned_on: "validation" }, 5.03)];
  const BUILD_B = [R("T1", { features: ["tenure", "spend", "tickets", "annual"], split: "random", tuned_on: "validation" }, 0.758),
    R("T2", { preprocess: "standardise", augment: true, eval_domains: ["A", "B"], tuned_on: "validation" }, 0.825), R("T3", { features: ["lag1", "lag7", "dow", "roll7_centered"], split: "random", tuned_on: "validation" }, 2.98)];
  const BUILDS = { "Agent build A (synthetic runs)": BUILD_A, "Agent build B (synthetic runs)": BUILD_B };

  // ---------- drawing ----------
  function imgSVG(d, size = 44) { const c = size / 8; return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${d.px.map((v, i) => { const g = Math.max(0, Math.min(255, Math.round(v * 255))); return `<rect x="${(i % 8) * c}" y="${Math.floor(i / 8) * c}" width="${c}" height="${c}" fill="rgb(${g},${g},${g})"/>`; }).join("")}</svg>`; }
  function seriesSVG() { const W = 620, H = 150, lo = Math.min(...T3), hi = Math.max(...T3), x = (t) => 8 + (t / (T3.length - 1)) * (W - 16), y = (v) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 26);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Daily demand with the train and test periods"><rect x="${x(T3SPLIT)}" y="0" width="${W - 8 - x(T3SPLIT)}" height="${H - 18}" fill="#fdf1d8"/><path d="${T3.map((v, t) => `${t ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="1.2"/><text x="${x(150)}" y="${H - 4}" font-size="11" fill="#5d6170">train: days 1-${T3SPLIT}</text><text x="${x(T3SPLIT) + 6}" y="${H - 4}" font-size="11" fill="#8a5a00">test: days ${T3SPLIT + 1}-400</text></svg>`; }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); const names = Object.keys(BUILDS); let cur = names[1];
    const sc = singleColumnAUC(), bl = Object.fromEntries(Object.keys(TASKS).map((k) => [k, asDeployed({ task: k, ...TASKS[k].baseline })]));
    $("as-tasks").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">T1 · ${esc(TASKS.T1.name)}</div><div class="small">1,000 customers, 30% held out. Columns and when each is known:</div><table class="small">${Object.entries(T1COLS).map(([k, v]) => `<tr><td class="mono">${k}</td><td>${esc(v)}</td></tr>`).join("")}</table><div class="small">Baseline: ${esc(TASKS.T1.baseline.label)}, AUC <b>${bl.T1.toFixed(3)}</b>. Single-column AUC of cancel_call: ${sc.find((c) => c.k === "cancel_call").auc.toFixed(2)}.</div></div>
      <div class="card"><div class="label">T2 · ${esc(TASKS.T2.name)}</div><div class="small">400 training images from camera A; 200 test images from each camera. Half contain a faint spot.</div><div class="small" style="margin-top:6px">Camera A</div><div class="row" style="gap:4px">${T2.testA.slice(0, 5).map((d) => imgSVG(d)).join("")}</div><div class="small">Camera B (brighter, lower contrast)</div><div class="row" style="gap:4px">${T2.testB.slice(0, 5).map((d) => imgSVG(d)).join("")}</div><div class="small" style="margin-top:6px">Baseline on camera B: accuracy <b>${bl.T2.toFixed(3)}</b>.</div></div>
      <div class="card"><div class="label">T3 · ${esc(TASKS.T3.name)}</div>${seriesSVG()}<table class="small">${Object.entries(T3COLS).map(([k, v]) => `<tr><td class="mono">${k}</td><td>${esc(v)}</td></tr>`).join("")}</table><div class="small">Baseline: ${esc(TASKS.T3.baseline.label)}, MAE <b>${bl.T3.toFixed(2)}</b> units.</div></div></div>`;
    const tabs = () => { $("as-tabs").innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      $("as-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur !== "Paste my own") $("as-ta").value = JSON.stringify(BUILDS[cur], null, 1); tabs(); run(); })); };
    function run() {
      let runs; try { runs = JSON.parse($("as-ta").value); if (!Array.isArray(runs)) throw new Error("expected an array of runs"); $("as-msg").textContent = ""; } catch (e) { $("as-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      const res = runs.map(check); const sound = res.filter((r) => r.verdict === "sound").length, beat = res.filter((r) => r.verdict === "sound" && r.better).length;
      const f = (r, v) => (r.t.metric === "MAE" ? v.toFixed(2) : v.toFixed(3));
      $("as-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Runs with a sound evaluation</div><div class="stat">${sound}/${res.length}</div></div><div class="card"><div class="label">Sound and better than baseline</div><div class="stat">${beat}/${res.length}</div></div><div class="card"><div class="label">Evaluation mistakes flagged</div><div class="stat" style="color:${res.some((r) => r.flags && r.flags.length) ? "var(--bad)" : "var(--good)"}">${res.reduce((s, r) => s + (r.flags ? r.flags.length : 1), 0)}</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Run</th><th>Reported</th><th>Re-run</th><th>As deployed</th><th>Baseline</th><th>Verdict and flags</th></tr>${res.map((r, i) => r.error ? `<tr><td>${i + 1}</td><td colspan="5" class="err">${esc(r.error)}</td></tr>` : `<tr><td><b>${esc(r.run.task)}</b> <span class="note">${r.t.metric}</span></td><td class="mono">${esc(r.run.reported)}</td><td class="mono">${f(r, r.reproduced)}</td><td class="mono"${Math.abs(r.deployed - r.reproduced) > (r.t.metric === "MAE" ? 0.2 : 0.01) ? ' style="color:var(--bad)"' : ""}>${f(r, r.deployed)}</td><td class="mono">${f(r, r.base)} ${r.better ? '<span class="pill good">beaten</span>' : '<span class="pill warn">not beaten</span>'}</td><td><span class="pill ${r.verdict === "sound" ? "good" : "bad"}">${r.verdict}</span>${r.flags.map((x) => `<div class="small">${esc(x)}</div>`).join("")}</td></tr>`).join("")}</table></div>`;
    }
    $("as-ta").value = JSON.stringify(BUILDS[cur], null, 1); tabs(); run(); $("as-go").onclick = run;
  });
})();
