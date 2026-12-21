/* GPU burn-in and failure detection test set (demo). Twelve synthetic 8-GPU servers with burn-in results, 14 days of
   ECC counts, 48 hours of soak telemetry, repair history and 72 hours of usage records, with faults planted on
   purpose. Three detection versions decide an action per server; the page scores faults caught, healthy servers
   wrongly pulled, right actions and over-billed GPU-hours. All servers, telemetry and thresholds are invented; the
   thresholds are simplified placeholders, not vendor values. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const NG = 8, DAYS = 14, HOURS = 48, WINDOW_H = 72, AR_BYTES = 8 * 2 ** 30;
  // Simplified placeholders, not vendor values.
  const TH = { throttleC: 87, meanTempC: 83, eccSlope: 0.8, busbwExpected: 360, busbwRatio: 0.75, p2pExpected: 380, p2pRatio: 0.8, gemmRatio: 0.9, corrR: 0.6, corrDeltaC: 6, repeatDays: 30, watchdogSlackS: 30 };

  // ---- Server specs: truth and the planted fault. Names, racks and IDs are invented.
  const S = (name, nb, truth, action, fault, note) => ({ name, nb, truth, action, fault, note });
  const SPECS = [
    S("qx2-r1-n01", "qx2-r1-n02", "healthy", "deliver", null, "Healthy."),
    S("qx2-r1-n02", "qx2-r1-n01", "healthy", "deliver", "oldrepair", "Healthy. Came back from a fan repair 40 days ago."),
    S("qx2-r1-n03", "qx2-r1-n04", "faulty", "drain-rma", "eccrise", "Passes burn-in, but GPU 5's correctable ECC count rises every day."),
    S("qx2-r1-n04", "qx2-r1-n05", "faulty", "hold-cooling", "nbheat", "Runs hot only when its neighbour qx2-r1-n05 is busy; burn-in ran while the neighbour was idle."),
    S("qx2-r1-n05", "qx2-r1-n06", "healthy", "deliver", "busy", "Healthy. A busy training node during the soak window."),
    S("qx2-r1-n06", "qx2-r1-n05", "faulty", "drain-rma", "link", "One GPU-to-GPU link runs at half speed; all-reduce is bound by it, point-to-point averages hide it."),
    S("qx2-r2-n01", "qx2-r2-n02", "healthy", "retest", "timeout", "The burn-in harness watchdog fired at 1,800 s; every device metric up to that point is normal."),
    S("qx2-r2-n02", "qx2-r2-n03", "healthy", "deliver", "warmcorr", "Healthy. Warms a few degrees with its neighbour but stays well under the limit."),
    S("qx2-r2-n03", "qx2-r2-n04", "faulty", "reopen-rma", "repeat", "Back from repair 9 days ago for an uncorrectable ECC error on GPU 2; the same error came back."),
    S("qx2-r2-n04", "qx2-r2-n05", "healthy", "fix-billing", "billing", "Hardware healthy. GPU 7 was drained for 36 h but the usage records billed all 72 h."),
    S("qx2-r2-n05", "qx2-r2-n06", "healthy", "deliver", "burst", "Healthy. One day with a burst of correctable errors on GPU 3, flat before and after."),
    S("qx2-r2-n06", "qx2-r2-n05", "faulty", "drain-rma", "failed", "Fails burn-in: uncorrectable ECC on GPU 4 during the memory test."),
  ];
  const ACTIONS = { "deliver": "deliver", "retest": "re-run burn-in", "hold-cooling": "hold: inspect cooling", "drain-rma": "drain + new RMA", "reopen-rma": "drain + reopen last RMA", "fix-billing": "deliver + fix usage records" };
  const PULLS = ["hold-cooling", "drain-rma", "reopen-rma"];

  // ---- Synthetic data generation (seeded).
  const UTIL = {}; // hourly utilisation per server during the 48 h soak window
  function utilSeries(name, r) {
    if (name === "qx2-r1-n05") return Array.from({ length: HOURS }, (_, h) => (h % 12 < 5 ? 0.96 : 0.05) + 0.02 * gauss(r));
    return Array.from({ length: HOURS }, () => (r() < 0.35 ? 0.9 : 0.1) + 0.03 * gauss(r));
  }
  function build() {
    const r = rng(42027);
    SPECS.forEach((s) => (UTIL[s.name] = utilSeries(s.name, r)));
    return SPECS.map((s, si) => {
      const f = s.fault;
      const gemm = Array.from({ length: NG }, () => +(612 + 9 * gauss(r)).toFixed(1));
      const busbwTrue = f === "link" ? 178 + 4 * gauss(r) : 356 + 6 * gauss(r);
      const arTime = AR_BYTES / (busbwTrue * 1e9 * NG / (2 * (NG - 1))); // seconds, from the ring all-reduce relation below
      const p2p = []; for (let a = 0; a < NG; a++) for (let b = a + 1; b < NG; b++) p2p.push({ a, b, gbs: +((f === "link" && a === 2 && b === 3 ? 0.5 : 1) * (372 + 5 * gauss(r))).toFixed(1) });
      const burnTemps = Array.from({ length: NG }, () => +(74 + 3 * r()).toFixed(1));
      const burn = { status: f === "timeout" ? "timeout" : f === "failed" ? "fail" : "pass", elapsedS: f === "timeout" ? 1800 : 1520 + Math.round(60 * r()), watchdogS: 1800, lastHeartbeatS: f === "timeout" ? 1796 : null, uncorrectable: f === "failed" ? [{ gpu: 4, count: 3 }] : [], driverErrors: f === "failed" ? 2 : 0, gemm, arTime: +arTime.toFixed(5), p2p, burnTemps };
      // 14 days of correctable ECC counts per GPU.
      const ecc = Array.from({ length: NG }, () => Array.from({ length: DAYS }, () => Math.max(0, Math.round(1 + 0.9 * gauss(r)))));
      if (f === "eccrise") ecc[5] = Array.from({ length: DAYS }, (_, d) => Math.max(0, Math.round(2 + 1.6 * d + 1.2 * gauss(r))));
      if (f === "burst") ecc[3][11] = 60;
      const unc = f === "repeat" ? [{ gpu: 2, day: 12, count: 1 }] : [];
      // 48 h soak telemetry: hottest GPU temperature per hour against the neighbour's utilisation.
      const nb = UTIL[s.nb]; const k = f === "nbheat" ? 22 : f === "warmcorr" ? 8.5 : 2.5, base = f === "nbheat" ? 70 : f === "warmcorr" ? 66 : 68;
      const temp = nb.map((u) => +(base + k * u + 1.2 * gauss(r)).toFixed(1));
      const repairs = f === "repeat" ? [{ rma: "RMA-90417", daysAgo: 9, gpu: 2, signature: "uncorrectable ECC" }] : f === "oldrepair" ? [{ rma: "RMA-90122", daysAgo: 40, gpu: null, signature: "fan failure" }] : [];
      const usage = Array.from({ length: NG }, (_, g) => ({ gpu: g, billedH: WINDOW_H, drains: f === "billing" && g === 7 ? [[20, 56]] : [] }));
      return { ...s, idx: si, burn, ecc, unc, temp, repairs, usage };
    });
  }
  const FLEET = build();
  const byName = Object.fromEntries(FLEET.map((x) => [x.name, x]));

  // ---- Maths.
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const median = (a) => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  function ols(y) { const x = y.map((_, i) => i), mx = mean(x), my = mean(y); let sxy = 0, sxx = 0; x.forEach((xi, i) => { sxy += (xi - mx) * (y[i] - my); sxx += (xi - mx) ** 2; }); const b = sxy / sxx; return { slope: b, icept: my - b * mx }; }
  function theilSen(y) { const sl = []; for (let i = 0; i < y.length; i++) for (let j = i + 1; j < y.length; j++) sl.push((y[j] - y[i]) / (j - i)); const b = median(sl); return { slope: b, icept: median(y.map((v, i) => v - b * i)) }; }
  function pearson(a, b) { const ma = mean(a), mb = mean(b); let n = 0, da = 0, db = 0; a.forEach((x, i) => { n += (x - ma) * (b[i] - mb); da += (x - ma) ** 2; db += (b[i] - mb) ** 2; }); return n / Math.sqrt(da * db); }
  // Ring all-reduce: algorithm bandwidth = bytes / time; bus bandwidth = algbw x 2(n-1)/n.
  const algbw = (bytes, t) => bytes / t / 1e9, busbw = (bytes, t, n) => algbw(bytes, t) * 2 * (n - 1) / n;
  const FLEET_GEMM_MEDIAN = median(FLEET.flatMap((x) => x.burn.gemm));
  function features(x) {
    const nbU = UTIL[x.nb], busy = x.temp.filter((_, i) => nbU[i] > 0.5), idle = x.temp.filter((_, i) => nbU[i] <= 0.5);
    const eccFit = x.ecc.map((y, g) => ({ g, ols: ols(y), ts: theilSen(y) }));
    const billable = x.usage.map((u) => WINDOW_H - u.drains.reduce((s, [a, b]) => s + Math.max(0, Math.min(b, WINDOW_H) - Math.max(a, 0)), 0));
    return {
      busbw: busbw(AR_BYTES, x.burn.arTime, NG), algbw: algbw(AR_BYTES, x.burn.arTime), p2pMean: mean(x.burn.p2p.map((p) => p.gbs)), p2pMin: Math.min(...x.burn.p2p.map((p) => p.gbs)),
      gemmMin: Math.min(...x.burn.gemm), burnMax: Math.max(...x.burn.burnTemps), tempMean: mean(x.temp), tempMax: Math.max(...x.temp),
      r: pearson(x.temp, nbU), delta: mean(busy) - mean(idle), eccFit, worstOls: eccFit.reduce((a, b) => (b.ols.slope > a.ols.slope ? b : a)), worstTs: eccFit.reduce((a, b) => (b.ts.slope > a.ts.slope ? b : a)),
      overBilled: x.usage.reduce((s, u, g) => s + Math.max(0, u.billedH - billable[g]), 0), billable,
      timeoutClean: x.burn.status === "timeout" && x.burn.driverErrors === 0 && !x.burn.uncorrectable.length && x.burn.lastHeartbeatS >= x.burn.watchdogS - TH.watchdogSlackS,
    };
  }
  const FEAT = Object.fromEntries(FLEET.map((x) => [x.name, features(x)]));

  // ---- Detection versions: ordered rules, first hit wins. Each returns { action, why }.
  const f1 = (v, d = 1) => v.toFixed(d);
  const burnRules = (x, F) => {
    if (x.burn.status === "fail" || x.burn.uncorrectable.length) return { action: "drain-rma", why: `burn-in failed: uncorrectable ECC on GPU ${x.burn.uncorrectable.map((u) => u.gpu).join(", ")}` };
    if (F.gemmMin < TH.gemmRatio * FLEET_GEMM_MEDIAN) return { action: "drain-rma", why: `GEMM ${f1(F.gemmMin)} TFLOPS < ${TH.gemmRatio} x fleet median` };
    if (F.burnMax > TH.throttleC) return { action: "hold-cooling", why: `burn-in peak ${f1(F.burnMax)} °C > ${TH.throttleC} °C` };
    if (F.p2pMean < TH.p2pRatio * TH.p2pExpected) return { action: "drain-rma", why: `mean P2P ${f1(F.p2pMean)} GB/s < ${TH.p2pRatio} x ${TH.p2pExpected}` };
    return null;
  };
  const VERSIONS = {
    "D1 burn-in pass/fail": { note: "Reads the burn-in report only: test status, uncorrectable ECC, GEMM throughput, peak temperature and mean point-to-point bandwidth. A timed-out test counts as a failure.",
      run(x, F) { if (x.burn.status === "timeout") return { action: "drain-rma", why: "burn-in did not finish (timeout)" }; return burnRules(x, F) || { action: "deliver", why: "burn-in passed" }; } },
    "D2 thresholds + trends": { note: "D1, plus 14 days of telemetry: an ordinary least-squares slope on each GPU's daily correctable ECC count, any uncorrectable ECC event, and mean soak temperature. Re-runs a timed-out test when the harness, not a device, stopped it.",
      run(x, F) {
        if (F.timeoutClean) return { action: "retest", why: `harness watchdog at ${x.burn.watchdogS} s, last heartbeat ${x.burn.lastHeartbeatS} s, no device errors` };
        const b = burnRules(x, F); if (b) return b;
        if (x.unc.length) return { action: "drain-rma", why: `uncorrectable ECC on GPU ${x.unc[0].gpu} on day ${x.unc[0].day + 1}` };
        if (F.worstOls.ols.slope > TH.eccSlope) return { action: "drain-rma", why: `GPU ${F.worstOls.g} correctable ECC rising ${f1(F.worstOls.ols.slope, 2)}/day (least squares) > ${TH.eccSlope}` };
        if (F.tempMean > TH.meanTempC) return { action: "hold-cooling", why: `mean soak temperature ${f1(F.tempMean)} °C > ${TH.meanTempC} °C` };
        return { action: "deliver", why: "no rule fired" };
      } },
    "D3 fleet-correlated": { note: "D2 with a robust Theil-Sen slope for ECC trends, ring all-reduce bus bandwidth against the expected value, temperature correlated with the neighbour's load, repair history matched by GPU and fault, and usage records reconciled against drain windows.",
      run(x, F) {
        if (F.timeoutClean) return { action: "retest", why: `harness watchdog at ${x.burn.watchdogS} s, last heartbeat ${x.burn.lastHeartbeatS} s, no device errors` };
        const b = burnRules(x, F); if (b) return b;
        if (x.unc.length) { const u = x.unc[0], rep = x.repairs.find((p) => p.gpu === u.gpu && p.signature === "uncorrectable ECC" && p.daysAgo <= TH.repeatDays);
          return rep ? { action: "reopen-rma", why: `uncorrectable ECC on GPU ${u.gpu} matches ${rep.rma}, returned ${rep.daysAgo} days ago` } : { action: "drain-rma", why: `uncorrectable ECC on GPU ${u.gpu}` }; }
        if (F.worstTs.ts.slope > TH.eccSlope) return { action: "drain-rma", why: `GPU ${F.worstTs.g} correctable ECC rising ${f1(F.worstTs.ts.slope, 2)}/day (Theil-Sen) > ${TH.eccSlope}` };
        if (F.busbw < TH.busbwRatio * TH.busbwExpected) return { action: "drain-rma", why: `all-reduce bus bandwidth ${f1(F.busbw)} GB/s < ${TH.busbwRatio} x ${TH.busbwExpected} GB/s` };
        if (F.r > TH.corrR && F.delta > TH.corrDeltaC) return { action: "hold-cooling", why: `temperature follows ${x.nb} load: r = ${f1(F.r, 2)}, +${f1(F.delta)} °C when it is busy` };
        if (F.tempMean > TH.meanTempC) return { action: "hold-cooling", why: `mean soak temperature ${f1(F.tempMean)} °C > ${TH.meanTempC} °C` };
        if (F.overBilled > 0) return { action: "fix-billing", why: `${F.overBilled} GPU-hours billed while drained` };
        return { action: "deliver", why: "no rule fired" };
      } },
  };
  function evaluate(name) {
    const rows = FLEET.map((x) => { const F = FEAT[x.name], d = VERSIONS[name].run(x, F); const pulled = PULLS.includes(d.action);
      return { x, F, d, pulled, ok: d.action === x.action, caught: x.truth === "faulty" && pulled, wrongPull: x.truth === "healthy" && pulled, shipped: x.truth === "faulty" && !pulled, billLeft: d.action === "fix-billing" ? 0 : F.overBilled }; });
    const n = (k) => rows.filter((r) => r[k]).length;
    return { rows, caught: n("caught"), faulty: FLEET.filter((x) => x.truth === "faulty").length, wrongPull: n("wrongPull"), right: n("ok"), shipped: n("shipped"), billLeft: rows.reduce((s, r) => s + r.billLeft, 0), billServers: rows.filter((r) => r.billLeft > 0).length };
  }

  // ---- Charts (inline SVG).
  function eccChart(x, F) {
    const g = x.fault === "burst" ? 3 : F.worstOls.g, y = x.ecc[g], fit = F.eccFit[g], W = 300, H = 140, L = 30, B = 20, T = 10, R = 8;
    const hi = Math.max(5, ...y) * 1.1, px = (i) => L + i * (W - L - R) / (DAYS - 1), py = (v) => T + (1 - Math.max(0, v) / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Correctable ECC per day">`;
    [0, hi / 2, hi].forEach((v) => (s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="#ecebe5"/><text x="${L - 4}" y="${py(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`));
    y.forEach((v, i) => (s += `<rect x="${px(i) - 5}" y="${py(v)}" width="10" height="${py(0) - py(v)}" fill="#c9d4fb"/>`));
    const line = (m, c, dash) => `<line x1="${px(0)}" y1="${py(m.icept)}" x2="${px(DAYS - 1)}" y2="${py(m.icept + m.slope * (DAYS - 1))}" stroke="${c}" stroke-width="2"${dash ? ' stroke-dasharray="5 4"' : ""}/>`;
    s += line(fit.ols, "#b3261e", true) + line(fit.ts, "#1f7a4d", false) + `<text x="${(L + W) / 2}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">day 1 to ${DAYS}, GPU ${g}</text></svg>`;
    return s + `<div class="small"><span style="color:#b3261e">dashed: least squares ${f1(fit.ols.slope, 2)}/day</span> · <span style="color:#1f7a4d">solid: Theil-Sen ${f1(fit.ts.slope, 2)}/day</span> · limit ${TH.eccSlope}/day</div>`;
  }
  function tempChart(x, F) {
    const nbU = UTIL[x.nb], W = 300, H = 140, L = 30, B = 20, T = 10, R = 8, lo = 60, hi = 96, px = (i) => L + i * (W - L - R) / (HOURS - 1), py = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Temperature against neighbour load">`;
    nbU.forEach((u, i) => { if (u > 0.5) s += `<rect x="${px(i) - 2.5}" y="${T}" width="5" height="${H - T - B}" fill="#fdf1d8"/>`; });
    [60, 72, 84, 96].forEach((v) => (s += `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" stroke="#ecebe5"/><text x="${L - 4}" y="${py(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`));
    s += `<line x1="${L}" x2="${W - R}" y1="${py(TH.throttleC)}" y2="${py(TH.throttleC)}" stroke="#b3261e" stroke-dasharray="4 3"/>`;
    s += `<path d="${x.temp.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="1.8"/>`;
    s += `<text x="${(L + W) / 2}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">48 h soak, hottest GPU °C</text></svg>`;
    return s + `<div class="small">Shaded: hours when ${x.nb} was busy. r = ${f1(F.r, 2)}, busy minus idle ${f1(F.delta)} °C, peak ${f1(F.tempMax)} °C, dashed limit ${TH.throttleC} °C.</div>`;
  }
  function bwBars(F) {
    const bar = (label, v, exp, ratio) => { const pct = Math.min(100, 100 * v / exp); return `<div class="small" style="margin-top:6px">${label}: <b>${f1(v)} GB/s</b> of ${exp} expected</div><div class="bar"><span style="width:${pct}%;background:${v < ratio * exp ? "var(--bad)" : "var(--accent)"}"></span></div>`; };
    return bar("All-reduce bus bandwidth", F.busbw, TH.busbwExpected, TH.busbwRatio) + bar("Mean point-to-point bandwidth (28 GPU pairs)", F.p2pMean, TH.p2pExpected, TH.p2pRatio) + bar("Slowest GPU pair", F.p2pMin, TH.p2pExpected, TH.p2pRatio)
      + `<div class="small note" style="margin-top:6px">algbw = 8 GiB / time = ${f1(F.algbw)} GB/s; busbw = algbw x 2(n-1)/n with n = 8.</div>`;
  }

  // ---- UI
  const $ = (id) => document.getElementById(id);
  const state = { ver: "D1 burn-in pass/fail", srv: "qx2-r1-n06" };
  const pill = (cls, t) => `<span class="pill ${cls}">${t}</span>`;
  const actPill = (a) => pill(a === "deliver" ? "good" : a === "retest" || a === "fix-billing" ? "info" : a === "hold-cooling" ? "warn" : "bad", esc(ACTIONS[a]));
  function render() {
    const names = Object.keys(VERSIONS), all = Object.fromEntries(names.map((n) => [n, evaluate(n)])), E = all[state.ver];
    $("lil-tabs").innerHTML = names.map((n) => `<button data-v="${esc(n)}" class="${n === state.ver ? "on" : ""}">${esc(n)}</button>`).join("");
    $("lil-note").textContent = VERSIONS[state.ver].note;
    $("lil-stats").innerHTML = [
      ["Faults caught", `${E.caught}/${E.faulty}`, "Faulty servers this version drained or held before delivery."],
      ["Healthy servers wrongly pulled", E.wrongPull, "Healthy hardware drained or held: lost capacity and a needless RMA or inspection."],
      ["Right action", `${E.right}/${FLEET.length}`, "Exact match with the hand-marked action, including re-run, reopen RMA and fix usage records."],
      ["Faulty servers delivered", E.shipped, "These reach a customer, who finds the fault first."],
      ["Over-billed GPU-hours left", E.billLeft, `GPU-hours billed while drained that this version did not correct (${E.billServers} server${E.billServers === 1 ? "" : "s"}).`],
      ["Fleet GEMM median", `${f1(FLEET_GEMM_MEDIAN)}<small> TFLOPS</small>`, "Per-GPU burn-in GEMM results, all 96 GPUs. Used for the throughput rule."],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${n}</div></div>`).join("");
    $("lil-table").innerHTML = `<table><tr><th>Server</th><th>True state</th><th>Right action</th><th>${esc(state.ver)}</th><th>Rule that fired</th></tr>${E.rows.map((r) => `<tr${r.x.name === state.srv ? ' style="background:var(--accent-soft)"' : ""}><td><a href="#" data-srv="${r.x.name}" class="mono">${r.x.name}</a></td><td>${pill(r.x.truth === "healthy" ? "good" : "bad", r.x.truth)}</td><td>${actPill(r.x.action)}</td><td>${actPill(r.d.action)} ${r.ok ? "" : pill("bad", "wrong")}</td><td class="small">${esc(r.d.why)}</td></tr>`).join("")}</table>`;
    const kinds = [["eccrise", "Rising correctable ECC"], ["nbheat", "Neighbour-driven heat"], ["link", "Half-speed link"], ["timeout", "Harness timeout"], ["repeat", "Repeat fault after repair"], ["billing", "Drained GPU still billed"], ["failed", "Plain burn-in failure"], ["healthy", "Healthy, deliver as is (5)"]];
    $("lil-kinds").innerHTML = `<table><tr><th>Planted case</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${kinds.map(([k, label]) => `<tr><td>${label}</td>${names.map((n) => { const rs = all[n].rows.filter((r) => (k === "healthy" ? r.x.action === "deliver" : r.x.fault === k)); const ok = rs.filter((r) => r.ok).length; return `<td${n === state.ver ? ' style="background:var(--accent-soft)"' : ""}>${pill(ok === rs.length ? "good" : ok ? "warn" : "bad", `${ok}/${rs.length} right`)}${rs.length === 1 && !rs[0].ok ? ` <span class="small note">${esc(ACTIONS[rs[0].d.action])}</span>` : ""}</td>`; }).join("")}</tr>`).join("")}</table>`;
    renderServer(E.rows.find((r) => r.x.name === state.srv));
  }
  function renderServer(r) {
    const x = r.x, F = r.F;
    const usage = x.usage.filter((u) => u.drains.length).map((u, i) => `GPU ${u.gpu}: billed ${u.billedH} h, drained ${u.drains.map(([a, b]) => `h${a}-h${b}`).join(", ")}, billable ${F.billable[u.gpu]} h`).join("; ");
    $("lil-detail").innerHTML = `<div class="card"><div class="label"><span class="mono">${x.name}</span> · neighbour ${x.nb} · ${pill(x.truth === "healthy" ? "good" : "bad", x.truth)}</div><p class="small" style="margin:4px 0 10px">${esc(x.note)}</p>
      <div class="grid3"><div><div class="label">Correctable ECC per day</div>${eccChart(x, F)}</div><div><div class="label">Soak temperature</div>${tempChart(x, F)}</div><div><div class="label">Interconnect (burn-in)</div>${bwBars(F)}</div></div>
      <div class="small" style="margin-top:10px"><b>Burn-in:</b> ${x.burn.status}, ${x.burn.elapsedS} s of a ${x.burn.watchdogS} s watchdog${x.burn.lastHeartbeatS ? `, last heartbeat ${x.burn.lastHeartbeatS} s` : ""}, driver errors ${x.burn.driverErrors}, GEMM min ${f1(F.gemmMin)} TFLOPS, peak ${f1(F.burnMax)} °C.
      <br><b>Uncorrectable ECC since burn-in:</b> ${x.unc.length ? x.unc.map((u) => `GPU ${u.gpu}, day ${u.day + 1}`).join("; ") : "none"}. <b>Repairs:</b> ${x.repairs.length ? x.repairs.map((p) => `${p.rma}, ${p.signature}${p.gpu !== null ? ` on GPU ${p.gpu}` : ""}, returned ${p.daysAgo} days ago`).join("; ") : "none"}.
      <br><b>Usage records (72 h window):</b> ${usage || "every GPU billed 72 h, no drains"}.</div>
      <div class="row small" style="margin-top:10px;gap:8px">Right action ${actPill(x.action)} · ${esc(state.ver)} chose ${actPill(r.d.action)} ${pill(r.ok ? "good" : "bad", r.ok ? "right" : "wrong")}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("lil-tabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.ver = b.getAttribute("data-v"); render(); };
    $("lil-table").onclick = (e) => { const a = e.target.closest("a[data-srv]"); if (!a) return; e.preventDefault(); state.srv = a.getAttribute("data-srv"); render(); };
    render();
  });
})();
