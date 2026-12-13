/* Process run data checks (demo). Twelve synthetic furnace runs across three recipes: a minute-by-minute log from
   the control thermocouple and an independent check thermocouple, plus conductivity and tensile results for three
   samples per run. The checks flag missing readings, thermocouple drift, hold temperature out of band and results
   outside the limits you set, compare recipes, and write a per-run report for sign-off. Faults are planted in five
   runs so the page can show what the checks catch and whether they raise false flags. Recipes, setpoints, limits
   and results are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const RAMP = 15, HOLD = 90, COOL = 30, START = 25; // °C per minute, minutes, minutes, °C
  const RECIPES = {
    A: { sp: 850, cond: 99.0, uts: 266, color: "#2f5bea" },
    B: { sp: 900, cond: 97.9, uts: 291, color: "#c08a2c" },
    C: { sp: 875, cond: 98.5, uts: 279, color: "#5a9b78" },
  };
  const holdStart = (sp) => Math.ceil((sp - START) / RAMP);
  // Planted faults: what was injected into each run, so the checks can be scored against it.
  const PLANTED = { "RUN-9104": ["drift", "band"], "RUN-9106": ["result", "missing result"], "RUN-9107": ["missing reading"], "RUN-9109": ["result"], "RUN-9111": ["band"] };
  const RUNS = ["A", "B", "C", "A", "B", "C", "A", "B", "C", "A", "B", "C"].map((rec, i) => {
    const id = `RUN-${9101 + i}`, R = RECIPES[rec], r = rng(1000 + i), hs = holdStart(R.sp), end = hs + HOLD + COOL, log = [];
    const bias = 0.8 * (r() - 0.5);
    for (let t = 0; t < end; t++) {
      const inHold = t >= hs && t < hs + HOLD, k = t - hs;
      let setp = t < hs ? Math.min(R.sp, START + RAMP * t) : inHold ? R.sp : R.sp - 12 * (t - hs - HOLD);
      let drift = id === "RUN-9104" && t >= hs ? Math.min(HOLD, k) * 0.16 : 0; // control couple reads low, so the furnace runs hot
      let upset = id === "RUN-9111" && k >= 31 && k < 37 ? 15 : 0;           // controller overshoot both couples see
      const truth = setp + drift + upset;
      let tc1 = truth - drift + 0.6 * gauss(r), tc2 = truth + bias + 0.6 * gauss(r);
      if (id === "RUN-9107" && k >= 40 && k < 49) continue;                     // logger dropout: nine rows missing
      if (id === "RUN-9107" && k === 62) tc2 = null;                             // one blank cell
      log.push({ t, tc1: +tc1.toFixed(1), tc2: tc2 == null ? null : +tc2.toFixed(1) });
    }
    const ex = id === "RUN-9104" ? -4 : 0; // hotter hold softens the wire a little; still inside the limit
    const samples = [1, 2, 3].map((n) => ({ run: id, sample: n, cond: +(R.cond + 0.35 * gauss(r)).toFixed(2), uts: Math.round(R.uts + ex + 5 * gauss(r)) }));
    if (id === "RUN-9106") { samples[1].uts = 247; samples.pop(); }
    if (id === "RUN-9109") samples[2].cond = 96.4;
    return { id, rec, log, samples, hs };
  });
  const DEF = { condMin: 97.0, utsMin: 255, tol: 8, drift: 5, gap: 2 };
  const toCsv = () => "run,sample,conductivity_pct_iacs,uts_mpa\n" + RUNS.flatMap((r) => r.samples.map((s) => `${s.run},${s.sample},${s.cond},${s.uts}`)).join("\n");
  function parseCsv(txt) {
    const rows = txt.trim().split(/\r?\n/).slice(1).map((l) => l.split(",").map((x) => x.trim())).filter((x) => x.length >= 4 && x[0]);
    return rows.map(([run, sample, cond, uts]) => ({ run, sample: +sample, cond: cond === "" ? NaN : +cond, uts: uts === "" ? NaN : +uts }));
  }
  function fit(xs, ys) { const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; }); const b = sxx ? sxy / sxx : 0; return { b, a: my - b * mx }; }
  function check(run, results, L) {
    const sp = RECIPES[run.rec].sp, hs = run.hs, he = hs + HOLD, flags = [];
    let gaps = [], blanks = 0; for (let i = 1; i < run.log.length; i++) { const d = run.log[i].t - run.log[i - 1].t; if (d > L.gap) gaps.push([run.log[i - 1].t, run.log[i].t]); }
    run.log.forEach((x) => { if (x.tc1 == null || x.tc2 == null) blanks++; });
    if (gaps.length || blanks) flags.push({ type: "missing reading", sev: "review", text: `${gaps.map(([a, b]) => `no readings between minute ${a} and ${b}`).join("; ")}${gaps.length && blanks ? "; " : ""}${blanks ? `${blanks} blank reading${blanks > 1 ? "s" : ""}` : ""}` });
    const hold = run.log.filter((x) => x.t >= hs && x.t < he);
    const out1 = hold.filter((x) => x.tc1 != null && Math.abs(x.tc1 - sp) > L.tol).length, out2 = hold.filter((x) => x.tc2 != null && Math.abs(x.tc2 - sp) > L.tol).length;
    if (out1 || out2) { const peak = Math.max(...hold.map((x) => Math.max(Math.abs((x.tc1 ?? sp) - sp), Math.abs((x.tc2 ?? sp) - sp)))); flags.push({ type: "band", sev: "fail", text: `hold outside ${sp} ± ${L.tol} °C for ${out1} min on the control couple and ${out2} min on the check couple, worst ${peak.toFixed(1)} °C off` }); }
    const both = hold.filter((x) => x.tc1 != null && x.tc2 != null); const f = fit(both.map((x) => x.t), both.map((x) => x.tc2 - x.tc1)); const change = f.b * HOLD;
    if (Math.abs(change) > L.drift) flags.push({ type: "drift", sev: "review", text: `check minus control couple moved ${change > 0 ? "+" : ""}${change.toFixed(1)} °C across the hold (limit ${L.drift} °C): the control couple is probably drifting` });
    const mine = results.filter((s) => s.run === run.id);
    if (mine.length < 3) flags.push({ type: "missing result", sev: "review", text: `${mine.length} of 3 samples reported` });
    mine.forEach((s) => {
      if (isNaN(s.cond) || isNaN(s.uts)) flags.push({ type: "missing result", sev: "review", text: `sample ${s.sample} has a blank value` });
      if (s.cond < L.condMin) flags.push({ type: "result", sev: "fail", text: `sample ${s.sample} conductivity ${s.cond} %IACS is below ${L.condMin}` });
      if (s.uts < L.utsMin) flags.push({ type: "result", sev: "fail", text: `sample ${s.sample} tensile strength ${s.uts} MPa is below ${L.utsMin}` });
    });
    const status = flags.some((x) => x.sev === "fail") ? "fail" : flags.length ? "review" : "pass";
    return { run, flags, status, drift: change, mine };
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
  function profileSvg(run, L) {
    const sp = RECIPES[run.rec].sp, W = 640, H = 230, l = 44, b = 26, tp = 10, rr = 10, tmax = run.log[run.log.length - 1].t;
    const lo = 700, hi = sp + 30, x = (t) => l + (t / tmax) * (W - l - rr), y = (v) => tp + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (H - tp - b);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Temperature log for ${run.id}">`;
    for (let v = 700; v <= hi; v += 50) s += `<line x1="${l}" x2="${W - rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${l - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    s += `<rect x="${x(run.hs)}" y="${y(sp + L.tol)}" width="${x(run.hs + HOLD) - x(run.hs)}" height="${y(sp - L.tol) - y(sp + L.tol)}" fill="#e3f4ea"/>`;
    const path = (k, c) => { let d = "", prev = null; run.log.forEach((p) => { if (p[k] == null) { prev = null; return; } d += `${prev == null || p.t - prev > L.gap ? "M" : "L"}${x(p.t).toFixed(1)},${y(p[k]).toFixed(1)}`; prev = p.t; }); return `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.6"/>`; };
    s += path("tc1", "#2f5bea") + path("tc2", "#b3261e");
    s += `<text x="${(l + W) / 2}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">minutes (green band: hold ${sp} ± ${L.tol} °C; values below 700 °C clipped)</text></svg>`;
    return s + `<div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> control couple</span><span><span style="display:inline-block;width:12px;height:3px;background:#b3261e;vertical-align:middle"></span> check couple</span></div>`;
  }
  function scatterSvg(results, L) {
    const W = 640, H = 240, l = 46, b = 30, tp = 10, rr = 12, ok = results.filter((s) => !isNaN(s.cond) && !isNaN(s.uts));
    const xl = Math.min(96, ...ok.map((s) => s.cond)) - 0.3, xh = Math.max(100, ...ok.map((s) => s.cond)) + 0.2, yl = Math.min(240, ...ok.map((s) => s.uts)) - 5, yh = Math.max(310, ...ok.map((s) => s.uts)) + 5;
    const x = (v) => l + ((v - xl) / (xh - xl)) * (W - l - rr), y = (v) => tp + (1 - (v - yl) / (yh - yl)) * (H - tp - b);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Conductivity against tensile strength by recipe">`;
    for (let v = Math.ceil(xl); v <= xh; v++) s += `<line x1="${x(v)}" x2="${x(v)}" y1="${tp}" y2="${H - b}" stroke="#ecebe5"/><text x="${x(v)}" y="${H - b + 14}" font-size="10" text-anchor="middle" fill="#5d6170">${v}</text>`;
    for (let v = Math.ceil(yl / 20) * 20; v <= yh; v += 20) s += `<line x1="${l}" x2="${W - rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${l - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    s += `<line x1="${x(L.condMin)}" x2="${x(L.condMin)}" y1="${tp}" y2="${H - b}" stroke="#b3261e" stroke-dasharray="4 3"/><line x1="${l}" x2="${W - rr}" y1="${y(L.utsMin)}" y2="${y(L.utsMin)}" stroke="#b3261e" stroke-dasharray="4 3"/>`;
    ok.forEach((p) => { const run = RUNS.find((r) => r.id === p.run); const c = run ? RECIPES[run.rec].color : "#888"; const bad = p.cond < L.condMin || p.uts < L.utsMin; s += `<circle cx="${x(p.cond).toFixed(1)}" cy="${y(p.uts).toFixed(1)}" r="${bad ? 6 : 4.5}" fill="${c}" ${bad ? 'stroke="#b3261e" stroke-width="2.5"' : 'fill-opacity=".8"'}><title>${esc(p.run)} sample ${p.sample}: ${p.cond} %IACS, ${p.uts} MPa</title></circle>`; });
    s += `<text x="${(l + W) / 2}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d6170">conductivity, %IACS (dashed: your limits)</text><text x="12" y="${(tp + H - b) / 2}" font-size="10" text-anchor="middle" fill="#5d6170" transform="rotate(-90 12 ${(tp + H - b) / 2})">tensile strength, MPa</text></svg>`;
    return s + `<div class="row small" style="gap:14px">${Object.entries(RECIPES).map(([k, v]) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${v.color};vertical-align:middle"></span> Recipe ${k} (hold ${v.sp} °C)</span>`).join("")}</div>`;
  }
  const signed = {};
  function report(c, L) {
    const R = RECIPES[c.run.rec];
    return [`RUN REPORT ${c.run.id}`, `Recipe ${c.run.rec}: ramp ${RAMP} °C/min to ${R.sp} °C, hold ${HOLD} min (minutes ${c.run.hs} to ${c.run.hs + HOLD})`,
      `Limits: hold ± ${L.tol} °C, drift ${L.drift} °C, gap ${L.gap} min, conductivity >= ${L.condMin} %IACS, tensile >= ${L.utsMin} MPa`,
      `Readings: ${c.run.log.length} rows; check minus control couple change across hold ${c.drift.toFixed(1)} °C`,
      ...c.mine.map((s) => `Sample ${s.sample}: ${s.cond} %IACS, ${s.uts} MPa`), `Status: ${c.status.toUpperCase()}`,
      ...(c.flags.length ? c.flags.map((f) => `- [${f.sev}] ${f.type}: ${f.text}`) : ["- no flags"]),
      signed[c.run.id] ? `Signed off by ${signed[c.run.id].name}: ${signed[c.run.id].note || "no comment"}` : "Not signed off"].join("\n");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("ar-csv").value = toCsv();
    $("ar-run").innerHTML = RUNS.map((r) => `<option value="${r.id}">${r.id} · Recipe ${r.rec}</option>`).join("");
    const lim = () => ({ condMin: +$("ar-cmin").value, utsMin: +$("ar-umin").value, tol: +$("ar-tol").value, drift: +$("ar-drift").value, gap: +$("ar-gap").value });
    let last = null;
    const run = () => {
      const L = lim(), res = parseCsv($("ar-csv").value), checks = RUNS.map((r) => check(r, res, L)); last = { L, checks };
      let caught = 0, total = 0, falseFlags = [];
      checks.forEach((c) => { const want = PLANTED[c.run.id] || [], got = [...new Set(c.flags.map((f) => f.type))]; want.forEach((w) => { total++; if (got.includes(w)) caught++; }); got.filter((g) => !want.includes(g)).forEach((g) => falseFlags.push(`${c.run.id} ${g}`)); });
      const cnt = (st) => checks.filter((c) => c.status === st).length;
      const recRows = Object.keys(RECIPES).map((k) => { const ss = res.filter((s) => { const r = RUNS.find((x) => x.id === s.run); return r && r.rec === k && !isNaN(s.cond) && !isNaN(s.uts); }); const cs = checks.filter((c) => c.run.rec === k);
        return `<tr><td><b>Recipe ${k}</b> <span class="note">${RECIPES[k].sp} °C</span></td><td class="mono">${cs.length}</td><td class="mono">${ss.length ? mean(ss.map((s) => s.cond)).toFixed(2) + " ± " + sd(ss.map((s) => s.cond)).toFixed(2) : "n/a"}</td><td class="mono">${ss.length ? mean(ss.map((s) => s.uts)).toFixed(1) + " ± " + sd(ss.map((s) => s.uts)).toFixed(1) : "n/a"}</td><td class="mono">${cs.filter((c) => c.status === "pass").length}/${cs.length}</td></tr>`; }).join("");
      const pill = (st) => `<span class="pill ${st === "pass" ? "good" : st === "fail" ? "bad" : "warn"}">${st}</span>`;
      $("ar-out").innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Runs</div><div class="stat">${cnt("pass")} <small>pass</small> ${cnt("review")} <small>review</small> ${cnt("fail")} <small>fail</small></div></div>
        <div class="card"><div class="label">Planted faults caught</div><div class="stat" style="color:${caught === total ? "var(--good)" : "var(--bad)"}">${caught}/${total}</div><div class="note">Faults injected into 5 runs when the data was generated.</div></div>
        <div class="card"><div class="label">Flags on clean data</div><div class="stat" style="color:${falseFlags.length ? "var(--bad)" : "var(--good)"}">${falseFlags.length}</div><div class="note">${falseFlags.length ? esc(falseFlags.join(", ")) : "No flag fired where nothing was planted."}</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Run</th><th>Recipe</th><th>Status</th><th>Flags</th><th>Signed off</th></tr>${checks.map((c) => `<tr><td class="mono">${c.run.id}</td><td>${c.run.rec}</td><td>${pill(c.status)}</td><td class="small">${c.flags.map((f) => `<b>${esc(f.type)}</b>: ${esc(f.text)}`).join("<br>") || '<span class="note">none</span>'}</td><td class="small">${signed[c.run.id] ? esc(signed[c.run.id].name) : ""}</td></tr>`).join("")}</table></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Results by recipe (mean ± sd of reported samples)</div><div class="tablewrap" style="border:0"><table><tr><th>Recipe</th><th>Runs</th><th>%IACS</th><th>MPa</th><th>Runs passing</th></tr>${recRows}</table></div></div>
        <div class="card"><div class="label">Every sample against your limits</div>${scatterSvg(res, L)}</div></div>`;
      showRun();
    };
    const showRun = () => {
      if (!last) return; const c = last.checks.find((x) => x.run.id === $("ar-run").value) || last.checks[0];
      $("ar-report").innerHTML = `${profileSvg(c.run, last.L)}<pre id="ar-txt" style="white-space:pre-wrap">${esc(report(c, last.L))}</pre>`;
    };
    ["ar-cmin", "ar-umin", "ar-tol", "ar-drift", "ar-gap"].forEach((id) => ($(id).oninput = run));
    $("ar-go").onclick = run; $("ar-run").onchange = showRun;
    $("ar-sign").onclick = () => { const name = $("ar-name").value.trim(); if (!name) { $("ar-name").focus && $("ar-name").focus(); return; } signed[$("ar-run").value] = { name, note: $("ar-note").value.trim() }; run(); };
    $("ar-dl").onclick = () => { if (!last) return; const c = last.checks.find((x) => x.run.id === $("ar-run").value); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([report(c, last.L)], { type: "text/plain" })); a.download = c.run.id + "-report.txt"; a.click(); };
    run();
  });
})();
