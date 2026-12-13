/* Bench test log checks (demo). Reads test rig logs (CSV: t, two O2 sensors, outlet pressure, flow, temperature),
   flags data gaps, disagreement between the two O2 sensors and readings outside the limits set for each test,
   compares runs across hardware revisions and writes a per-test report for sign-off. The unit, the logs and every
   limit are synthetic; nothing here is a real specification. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const span = (s) => (s.from === s.to ? `at t = ${s.from} s` : `t = ${s.from} to ${s.to} s`);

  // Tests and their limits (synthetic, editable on the page). o2Min applies to the lower of the two sensors.
  const TESTS = [
    { id: "T1", name: "Cold start at 5 L/min", dur: 240, flow: () => 5,
      lim: { warmup: 90, o2Min: 90, pMin: 40, pMax: 60, flowMin: 4, flowMax: 6, tMax: 45, maxGap: 2, disTol: 1.5, disSec: 10, persist: 3 } },
    { id: "T2", name: "Steady flow 10 L/min for 10 min", dur: 600, flow: () => 10,
      lim: { warmup: 120, o2Min: 90, pMin: 42, pMax: 58, flowMin: 9, flowMax: 11, tMax: 45, maxGap: 2, disTol: 1.5, disSec: 10, persist: 3 } },
    { id: "T3", name: "Demand step 5 to 15 L/min at t = 150 s", dur: 300, flow: (t) => (t < 150 ? 5 : 15), step: 150,
      lim: { warmup: 90, o2Min: 88, pMin: 35, pMax: 60, flowMin: 4, flowMax: 16, tMax: 48, maxGap: 2, disTol: 1.5, disSec: 10, persist: 3 } },
  ];
  const LIMKEYS = [["warmup", "Limits apply from t (s)"], ["o2Min", "O2 min, lower sensor (%)"], ["pMin", "Pressure min (kPa)"], ["pMax", "Pressure max (kPa)"], ["flowMin", "Flow min (L/min)"], ["flowMax", "Flow max (L/min)"],
    ["tMax", "Temperature max (°C)"], ["maxGap", "Longest allowed gap (s)"], ["disTol", "Sensor disagreement (pp)"], ["disSec", "...for at least (s)"], ["persist", "Excursion must last (s)"]];
  const REV = { "Rev B": { tau: 28, o2: 93.6, dip: 9.5, tss: 39 }, "Rev C": { tau: 20, o2: 93.9, dip: 11, tss: 43 } };

  // Synthetic rig: first-order O2 rise towards a flow-dependent level, pressure that comes up in ~10 s and dips on a
  // demand step, slow temperature rise. Faults are injected per run.
  function genRun(test, rev, n, fault, seed) {
    const r = rng(seed), R = REV[rev], tau = fault.tau || R.tau, rows = [];
    let o2 = 20.9, p = 0, eA = 0, eB = 0, eP = 0;
    for (let t = 0; t < test.dur; t++) {
      const flow = test.flow(t) + 0.08 * gauss(r);
      o2 += (R.o2 - 0.25 * (test.flow(t) - 5) - o2) / tau;
      let pt = 50 - 0.3 * (test.flow(t) - 5);
      if (test.step && t >= test.step) { const x = t - test.step, D = fault.dip || R.dip, hold = fault.hold || 2; pt -= x < 3 ? D * (x + 1) / 3 : x < 3 + hold ? D : D * Math.exp(-(x - 3 - hold) / 6); }
      if (fault.hidden && t >= fault.hidden[0] && t <= fault.hidden[1]) pt -= fault.hidden[2] * Math.sin(Math.PI * (t - fault.hidden[0] + 1) / (fault.hidden[1] - fault.hidden[0] + 2));
      p += (pt - p) / (t < 60 ? 10 : 1.5);
      const temp = 22 + (R.tss + 0.25 * (test.flow(t) - 5) - 22) * (1 - Math.exp(-t / 180)) + 0.08 * gauss(r);
      eA = 0.7 * eA + 0.08 * gauss(r); eB = 0.7 * eB + 0.08 * gauss(r); eP = 0.6 * eP + 0.25 * gauss(r);
      let b = o2 + 0.1 + eB; if (fault.drift && t > fault.drift[0]) b += fault.drift[1] * (t - fault.drift[0]);
      let pv = p + eP; if (fault.spike && t === fault.spike[0]) pv += fault.spike[1];
      if (fault.gap && t >= fault.gap[0] && t <= fault.gap[1]) continue;
      rows.push({ t, a: +(o2 + eA).toFixed(2), b: +b.toFixed(2), p: +pv.toFixed(2), flow: +flow.toFixed(2), temp: +temp.toFixed(2) });
    }
    return { id: `${test.id}-${rev.slice(-1)}${n}`, test: test.id, rev, rows, label: `Run ${n}, ${rev}` };
  }
  const RUNS = [];
  TESTS.forEach((T, ti) => ["Rev B", "Rev C"].forEach((rev, ri) => [1, 2].forEach((n) => {
    const f = {};
    if (T.id === "T1" && rev === "Rev B" && n === 2) f.tau = 40;                          // slow to reach spec
    if (T.id === "T1" && rev === "Rev C" && n === 2) f.spike = [150, 14];                 // one-sample pressure spike
    if (T.id === "T2" && rev === "Rev B" && n === 2) f.drift = [200, 0.01];              // sensor B drifts high
    if (T.id === "T2" && rev === "Rev C" && n === 1) { f.gap = [372, 378]; f.hidden = [372, 378, 14]; } // logger drops 7 s during a pressure dip
    if (T.id === "T3" && rev === "Rev C" && n === 1) { f.dip = 16.5; f.hold = 6; }        // deeper, longer pressure dip on the step
    RUNS.push(genRun(T, rev, n, f, 900 + ti * 37 + ri * 11 + n));
  })));

  // ---- Checks ----
  function segments(rows, bad, maxGap) { // consecutive flagged samples, broken at gaps
    const segs = []; let cur = null;
    rows.forEach((row, i) => { const prev = rows[i - 1]; const cont = cur && prev && row.t - prev.t <= maxGap;
      if (bad(row)) { if (cont && cur.last === i - 1) { cur.to = row.t; cur.last = i; cur.rows.push(row); } else { cur = { from: row.t, to: row.t, last: i, rows: [row] }; segs.push(cur); } } });
    return segs.map((s) => ({ from: s.from, to: s.to, dur: s.to - s.from + 1, rows: s.rows }));
  }
  function check(run, L, dur) {
    const rows = run.rows, F = [];
    const add = (sev, kind, from, to, msg) => F.push({ sev, kind, from, to, msg });
    if (run.dropped) add("review", "parse", 0, 0, `${run.dropped} row${run.dropped === 1 ? "" : "s"} had a missing or non-numeric value and were left out.`);
    if (!rows.length) { add("fail", "gap", 0, dur, "The log has no readable rows."); return { F, status: "fail", metrics: {} }; }
    // 1. Gaps
    if (rows[0].t > L.maxGap) add("fail", "gap", 0, rows[0].t, `Log starts late, at t = ${rows[0].t} s.`);
    for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], b = rows[i], dt = b.t - a.t;
      if (dt > L.maxGap) add("fail", "gap", a.t, b.t, `Gap of ${f1(dt)} s between readings at t = ${a.t} and ${b.t} s. Pressure ${f1(a.p)} → ${f1(b.p)} kPa, O2 ${f1(Math.min(a.a, a.b))} → ${f1(Math.min(b.a, b.b))} % across the gap; nothing shows what happened inside it.`); }
    if (dur && rows[rows.length - 1].t < dur - 1 - L.maxGap) add("fail", "gap", rows[rows.length - 1].t, dur, `Log ends at t = ${rows[rows.length - 1].t} s; the test runs ${dur} s.`);
    // 2. Sensor disagreement, plus drift of A minus B over the run (least squares slope)
    const post = rows.filter((x) => x.t >= L.warmup);
    post.forEach((x, i) => { const w = post.slice(Math.max(0, i - 4), i + 1).filter((y) => x.t - y.t < 5); x.dis = w.reduce((s, y) => s + Math.abs(y.a - y.b), 0) / w.length; }); // 5 s rolling mean
    for (const s of segments(post, (x) => x.dis > L.disTol, L.maxGap)) {
      const worst = s.rows.reduce((m, x) => Math.max(m, x.dis), 0);
      add(s.dur >= L.disSec ? "fail" : "review", "disagree", s.from, s.to, `O2 sensors A and B differ by more than ${L.disTol} pp (5 s mean) for ${s.dur} s (${span(s)}, worst ${f1(worst)} pp)${s.dur >= L.disSec ? "" : `, shorter than the ${L.disSec} s that fails a run`}.`);
    }
    let drift = 0;
    if (post.length > 10) { const n = post.length, mt = post.reduce((s, x) => s + x.t, 0) / n, md = post.reduce((s, x) => s + (x.b - x.a), 0) / n;
      const slope = post.reduce((s, x) => s + (x.t - mt) * (x.b - x.a - md), 0) / post.reduce((s, x) => s + (x.t - mt) ** 2, 0);
      drift = slope * (post[n - 1].t - post[0].t);
      if (Math.abs(drift) >= 1) add("review", "drift", post[0].t, post[n - 1].t, `B minus A moves by ${drift > 0 ? "+" : ""}${f1(drift)} pp over the run: one sensor is drifting. The O2 limit uses the lower sensor, so a sensor drifting high would not trip it on its own.`); }
    // 3. Limits, after warm-up; excursions shorter than "persist" are listed for review, not failed
    const CH = [["O2 (lower sensor)", (x) => Math.min(x.a, x.b), L.o2Min, null, "%"], ["Pressure", (x) => x.p, L.pMin, L.pMax, "kPa"], ["Flow", (x) => x.flow, L.flowMin, L.flowMax, "L/min"], ["Temperature", (x) => x.temp, null, L.tMax, "°C"]];
    for (const [nm, get, lo, hi, u] of CH) for (const s of segments(post, (x) => (lo != null && get(x) < lo) || (hi != null && get(x) > hi), L.maxGap)) {
      const vals = s.rows.map(get), low = lo != null && vals.some((v) => v < lo), ext = low ? Math.min(...vals) : Math.max(...vals);
      add(s.dur >= L.persist ? "fail" : "review", "limit", s.from, s.to, `${nm} ${low ? "below" : "above"} ${low ? lo : hi} ${u} for ${s.dur} s (${span(s)}, ${low ? "lowest" : "highest"} ${f1(ext)} ${u})${s.dur >= L.persist ? "" : ", a transient shorter than " + L.persist + " s"}.`);
    }
    // Metrics for the revision comparison
    let tSpec = null; for (let i = 0; i < rows.length; i++) { const ok = rows.slice(i).filter((x) => x.t < rows[i].t + 10); if (ok.length >= 10 && ok.every((x) => Math.min(x.a, x.b) >= L.o2Min)) { tSpec = rows[i].t; break; } }
    const m = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
    const metrics = { tSpec, o2: m(post.map((x) => (x.a + x.b) / 2)), pMin: post.length ? Math.min(...post.map((x) => x.p)) : NaN, tMax: Math.max(...rows.map((x) => x.temp)), drift };
    F.sort((p, q) => (p.sev === "fail" ? 0 : 1) - (q.sev === "fail" ? 0 : 1) || p.from - q.from);
    const status = F.some((f) => f.sev === "fail") ? "fail" : F.length ? "review" : "pass";
    return { F, status, metrics };
  }

  // ---- CSV in and out ----
  const toCSV = (run) => "t_s,o2_a_pct,o2_b_pct,pressure_kpa,flow_lpm,temp_c\n" + run.rows.map((x) => [x.t, x.a, x.b, x.p, x.flow, x.temp].join(",")).join("\n");
  function parseCSV(text) {
    const lines = text.trim().split(/\r?\n/); const head = lines.shift().split(",").map((h) => h.trim().toLowerCase());
    const want = { t: /^t(_s|ime)?/, a: /o2_?a/, b: /o2_?b/, p: /press/, flow: /flow/, temp: /temp/ }, idx = {};
    for (const [k, re] of Object.entries(want)) { idx[k] = head.findIndex((h) => re.test(h)); if (idx[k] < 0) throw new Error(`No column for ${k} in the header (need t, o2_a, o2_b, pressure, flow, temp).`); }
    const rows = []; let dropped = 0;
    for (const ln of lines) { if (!ln.trim()) continue; const c = ln.split(","); const row = {}; let ok = true; for (const k in idx) { const v = parseFloat(c[idx[k]]); if (!isFinite(v)) ok = false; row[k] = v; } if (ok) rows.push(row); else dropped++; }
    rows.sort((x, y) => x.t - y.t); return { rows, dropped };
  }

  // ---- Chart: four panels sharing a time axis ----
  function chart(run, res, test, L) {
    const W = 680, PH = 82, G = 14, Lm = 46, Rm = 10, rows = run.rows, tmax = Math.max(test.dur, rows.length ? rows[rows.length - 1].t + 1 : 1);
    const x = (t) => Lm + (t / tmax) * (W - Lm - Rm);
    const P = [["O2 %", [["a", "#2f5bea"], ["b", "#c08a2c"]], [L.o2Min, null], L.o2Min - 6], ["Pressure kPa", [["p", "#17181c"]], [L.pMin, L.pMax], 0], ["Flow L/min", [["flow", "#5a9b78"]], [L.flowMin, L.flowMax], 0], ["Temp °C", [["temp", "#a15fb0"]], [null, L.tMax], 15]];
    const H = P.length * (PH + G) + 22; let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Run ${esc(run.id)} channels with limits, gaps and findings">`;
    P.forEach(([nm, ser, [lo, hi], floor], k) => {
      const top = k * (PH + G) + 4, vals = rows.flatMap((r) => ser.map(([key]) => r[key]));
      const vlo = Math.min(floor, ...(lo != null ? [lo - 1] : [])), vhi = Math.max(...vals, hi != null ? hi + 1 : -Infinity) + 0.5;
      const y = (v) => top + (1 - (Math.max(vlo, Math.min(vhi, v)) - vlo) / (vhi - vlo)) * PH;
      s += `<rect x="${Lm}" y="${top}" width="${x(L.warmup) - Lm}" height="${PH}" fill="#f1f0eb"/>`;
      res.F.filter((f) => f.kind === "gap").forEach((f) => (s += `<rect x="${x(f.from)}" y="${top}" width="${Math.max(2, x(f.to) - x(f.from))}" height="${PH}" fill="#5d6170" opacity=".28"/>`));
      res.F.filter((f) => (f.kind === "limit" && f.msg.startsWith(nm.split(" ")[0])) || (f.kind === "disagree" && k === 0)).forEach((f) => (s += `<rect x="${x(f.from)}" y="${top}" width="${Math.max(2, x(f.to + 1) - x(f.from))}" height="${PH}" fill="${f.sev === "fail" ? "#b3261e" : "#8a5a00"}" opacity=".16"/>`));
      [lo, hi].forEach((v) => v != null && (s += `<line x1="${Lm}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}" stroke="#b3261e" stroke-dasharray="4 3"/>`));
      s += `<text x="${Lm - 6}" y="${top + 10}" font-size="10" text-anchor="end" fill="#5d6170">${f1(vhi)}</text><text x="${Lm - 6}" y="${top + PH}" font-size="10" text-anchor="end" fill="#5d6170">${f1(vlo)}</text><text x="${Lm + 4}" y="${top + 11}" font-size="11" fill="#17181c" font-weight="600">${nm}${k === 0 ? " (A blue, B amber; axis floor clips start-up)" : ""}</text>`;
      ser.forEach(([key, c]) => { let d = ""; rows.forEach((r, i) => { const jump = i === 0 || r.t - rows[i - 1].t > L.maxGap; d += `${jump ? "M" : "L"}${x(r.t).toFixed(1)},${y(r[key]).toFixed(1)}`; }); s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.4"/>`; });
    });
    for (let t = 0; t <= tmax; t += tmax > 400 ? 100 : 50) s += `<text x="${x(t)}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">${t} s</text>`;
    return s + `</svg><div class="row small note" style="gap:14px"><span><span style="display:inline-block;width:12px;height:10px;background:#f1f0eb;border:1px solid #e3e1da"></span> warm-up, limits not applied</span><span><span style="display:inline-block;width:12px;height:10px;background:#5d6170;opacity:.4"></span> no data</span><span><span style="display:inline-block;width:12px;height:10px;background:#b3261e;opacity:.3"></span> finding</span><span style="color:#b3261e">- - limit</span></div>`;
  }

  // ---- Report ----
  function report(test, L, results) {
    const pad = (s, n) => String(s).padEnd(n);
    const fails = results.filter((r) => r.res.status === "fail").length, reviews = results.filter((r) => r.res.status === "review").length;
    let s = `BENCH TEST REPORT (synthetic demo data)\nTest ${test.id}: ${test.name}, ${test.dur} s\n`;
    s += `Limits from t = ${L.warmup} s: O2 (lower of A and B) >= ${L.o2Min} %, pressure ${L.pMin} to ${L.pMax} kPa, flow ${L.flowMin} to ${L.flowMax} L/min, temperature <= ${L.tMax} °C.\n`;
    s += `Data: longest allowed gap ${L.maxGap} s. Sensors: A and B may differ by up to ${L.disTol} pp; longer than ${L.disSec} s fails. Limit excursions shorter than ${L.persist} s are listed for review.\n\n`;
    s += `${pad("Run", 9)}${pad("Revision", 10)}${pad("Result", 9)}Findings\n`;
    for (const { run, res } of results) { s += `${pad(run.id, 9)}${pad(run.rev, 10)}${pad(res.status.toUpperCase(), 9)}${res.F.length ? res.F[0].msg : "none"}\n`; res.F.slice(1).forEach((f) => (s += `${pad("", 28)}${f.msg}\n`)); }
    s += `\nRevision comparison (mean of runs)\n`;
    for (const row of compare(results)) s += `  ${pad(row[0], 38)}${row.slice(1).map((v) => pad(v, 12)).join("")}\n`;
    s += `\nResult: ${fails ? `NOT READY FOR SIGN-OFF. ${fails} of ${results.length} runs fail` : reviews ? `READY AFTER REVIEW. ${reviews} run${reviews === 1 ? "" : "s"} need a note from the engineer` : "READY FOR SIGN-OFF. All runs pass"}.\n\n`;
    return s + `Checked by: ____________________   Date: ____________\nApproved by: ___________________   Date: ____________\n`;
  }
  function compare(results) {
    const revs = [...new Set(results.map((r) => r.run.rev))];
    const mean = (rev, k) => { const v = results.filter((r) => r.run.rev === rev).map((r) => r.res.metrics[k]).filter((v) => v != null && isFinite(v)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
    const M = [["Time to O2 limit, held 10 s (s)", "tSpec", 0], ["Mean O2 after warm-up (%)", "o2", 2], ["Lowest pressure after warm-up (kPa)", "pMin", 1], ["Highest temperature (°C)", "tMax", 1], ["Drift of B minus A (pp)", "drift", 2]];
    const head = ["Metric", ...revs, ...(revs.length === 2 ? [`${revs[1]} minus ${revs[0]}`] : [])];
    return [head].concat(M.map(([nm, k, d]) => { const v = revs.map((r) => mean(r, k)); return [nm, ...v.map((x) => (isFinite(x) ? x.toFixed(d) : "n/a")), ...(revs.length === 2 ? [isFinite(v[1] - v[0]) ? (v[1] - v[0] > 0 ? "+" : "") + (v[1] - v[0]).toFixed(d) : "n/a"] : [])]; }));
  }

  // ---- Page ----
  const state = { test: "T1", run: null, lims: Object.fromEntries(TESTS.map((t) => [t.id, { ...t.lim }])), pasted: [] };
  const PILL = { pass: "good", review: "warn", fail: "bad" };
  function render() {
    const test = TESTS.find((t) => t.id === state.test), L = state.lims[test.id];
    const runs = RUNS.filter((r) => r.test === test.id).concat(state.pasted.filter((r) => r.test === test.id));
    const results = runs.map((run) => ({ run, res: check(run, L, run.pasted ? 0 : test.dur) }));
    if (!runs.some((r) => r.id === state.run)) state.run = runs[0].id;
    document.getElementById("dv-runs").innerHTML = `<div class="tablewrap"><table><tr><th>Run</th><th>Revision</th><th>Result</th><th>Findings</th><th></th></tr>${results.map(({ run, res }) => `<tr${run.id === state.run ? ' style="background:var(--accent-soft)"' : ""}><td class="mono">${esc(run.id)}</td><td>${esc(run.rev)}</td><td><span class="pill ${PILL[res.status]}">${res.status}</span></td><td class="small">${res.F.length ? `${res.F.filter((f) => f.sev === "fail").length} fail, ${res.F.filter((f) => f.sev === "review").length} review` : "none"}</td><td><button class="btn ghost small" data-run="${esc(run.id)}">View</button></td></tr>`).join("")}</table></div>`;
    document.querySelectorAll("#dv-runs button").forEach((b) => (b.onclick = () => { state.run = b.dataset.run; render(); }));
    const cur = results.find((r) => r.run.id === state.run);
    document.getElementById("dv-chart").innerHTML = `<div class="card" style="margin-top:14px"><div class="label">${esc(cur.run.id)} · ${esc(cur.run.rev)} · ${cur.run.rows.length} rows</div>${chart(cur.run, cur.res, test, L)}</div>`;
    document.getElementById("dv-find").innerHTML = `<div class="label" style="margin-top:14px">Findings for ${esc(cur.run.id)}</div>${cur.res.F.length ? cur.res.F.map((f) => `<div class="case ${f.sev === "fail" ? "fail" : ""}"><span class="pill ${PILL[f.sev]}">${f.sev}</span> <span class="pill info">${f.kind}</span> <span class="small">${esc(f.msg)}</span></div>`).join("") : '<p class="small"><span class="pill good">pass</span> No gaps, no sensor disagreement, every channel inside its limits after warm-up.</p>'}`;
    const cmp = compare(results);
    document.getElementById("dv-cmp").innerHTML = `<div class="label" style="margin-top:14px">Hardware revisions on ${test.id}</div><div class="tablewrap"><table><tr>${cmp[0].map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${cmp.slice(1).map((r) => `<tr>${r.map((v, i) => `<td class="${i ? "mono" : ""}">${esc(v)}</td>`).join("")}</tr>`).join("")}</table></div>`;
    document.getElementById("dv-report").textContent = report(test, L, results);
    state.results = results;
  }
  function limitsForm() {
    const L = state.lims[state.test];
    document.getElementById("dv-limits").innerHTML = LIMKEYS.map(([k, nm]) => `<label class="small" style="flex:1 1 150px">${esc(nm)}<input type="number" step="any" data-k="${k}" value="${L[k]}"></label>`).join("");
    document.querySelectorAll("#dv-limits input").forEach((inp) => (inp.oninput = () => { const v = parseFloat(inp.value); if (isFinite(v)) { state.lims[state.test][inp.dataset.k] = v; render(); } }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("dv-test");
    sel.innerHTML = TESTS.map((t) => `<option value="${t.id}">${t.id}: ${esc(t.name)}</option>`).join("");
    sel.oninput = () => { state.test = sel.value; state.run = null; limitsForm(); render(); };
    document.getElementById("dv-reset").onclick = () => { state.lims[state.test] = { ...TESTS.find((t) => t.id === state.test).lim }; limitsForm(); render(); };
    document.getElementById("dv-load").onclick = () => { document.getElementById("dv-csv").value = toCSV(state.results.find((r) => r.run.id === state.run).run); };
    document.getElementById("dv-check").onclick = () => {
      const msg = document.getElementById("dv-err"); msg.textContent = "";
      try { const { rows, dropped } = parseCSV(document.getElementById("dv-csv").value); const id = `${state.test}-P${state.pasted.filter((r) => r.test === state.test).length + 1}`;
        state.pasted.push({ id, test: state.test, rev: "Pasted", rows, dropped, pasted: true }); state.run = id; render(); msg.textContent = `Checked as ${id}: ${rows.length} rows.`; } catch (e) { msg.textContent = e.message; }
    };
    document.getElementById("dv-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([document.getElementById("dv-report").textContent], { type: "text/plain" })); a.download = `bench-report-${state.test}.txt`; a.click(); };
    limitsForm(); render();
  });
})();
