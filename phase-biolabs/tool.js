/* Fermentation run data checks (demo). Eight synthetic 48-hour gas fermentation run logs (pH probe, offline pH grab
   samples, temperature, CO2 in and off-gas CO2 flows, product titer). The checks flag gaps, pH probe drift against
   the grab samples and runs whose logged temperature does not match the conditions they were filed under, then
   compute product yield per gram of CO2 consumed the same way for every run and compare catalysts per experiment,
   before and after the checks. Runs, catalysts and every number are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const HOURS = 48, STEP = 10, V = 10;                 // 10-minute log, 10 L working volume
  const MOLAR_VOL = 22.414, M_CO2 = 44.01;             // standard litres per mole at 0 °C and 1 atm; g/mol
  const CAT = { "Catalyst A": { umax: 0.34, Y: 0.41 }, "Catalyst B": { umax: 0.36, Y: 0.44 } };   // invented "true" behaviour
  const EXPS = { E1: { label: "E1: A vs B at 37 °C, pH 6.0", T: 37 }, E2: { label: "E2: B at 32 °C, pH 6.0", T: 32 } };
  // filed = what the run sheet says; actual = how the run really went (the checks never read `actual`).
  const RUN = (id, cat, exp, actual, seed) => ({ id, cat, exp, filedT: EXPS[exp].T, actual: { T: EXPS[exp].T, drift: 0, gap: null, ...actual }, seed });
  const RUNS = [
    RUN("R01", "Catalyst A", "E1", {}, 11), RUN("R02", "Catalyst A", "E1", { drift: 0.3 }, 12), RUN("R03", "Catalyst A", "E1", {}, 13),
    RUN("R04", "Catalyst B", "E1", { gap: [20, 23] }, 14), RUN("R05", "Catalyst B", "E1", {}, 15), RUN("R06", "Catalyst B", "E1", { T: 32 }, 16),
    RUN("R07", "Catalyst B", "E2", {}, 17), RUN("R08", "Catalyst B", "E2", {}, 18),
  ];
  // Simulated logs. The pH controller holds the probe at 6.00, so a drifting probe means the broth is really off.
  function simulate(run) {
    const r = rng(run.seed), a = run.actual, c = CAT[run.cat], tF = a.T === 32 ? 0.8 : 1, rows = [], offline = [], titer = [];
    let co2 = 0, P = 0.3;
    for (let i = 0; i <= (HOURS * 60) / STEP; i++) {
      const h = (i * STEP) / 60, drift = (a.drift * h) / HOURS, truePH = 6.0 - drift;
      const act = 1 / (1 + Math.exp(-(h - 10) / 3)), u = c.umax * act * tF * (1 - 1.2 * drift);
      const fin = 0.2 + 0.002 * gauss(r), fout = fin * (1 - u) + 0.002 * gauss(r);
      if (i > 0) { const dC = (((rows[i - 1].trueUp + fin - fout) / 2) * STEP) / MOLAR_VOL * M_CO2; co2 += dC; P += (c.Y * tF * (1 - 0.8 * drift) * dC) / V; }
      const inGap = a.gap && h >= a.gap[0] && h < a.gap[1];
      rows.push({ h, temp: +(a.T + 0.08 * gauss(r)).toFixed(2), ph: +(6.0 + 0.015 * gauss(r)).toFixed(3), fin: +fin.toFixed(4), fout: inGap ? null : +fout.toFixed(4), trueUp: fin - fout, P });
      if (i % 48 === 0) offline.push({ h, ph: +(truePH + 0.01 * gauss(r)).toFixed(2) });
      if (i % 36 === 0) titer.push({ h, gL: +(P * (1 + 0.01 * gauss(r))).toFixed(2) });
    }
    return { rows: rows.map(({ trueUp, P, ...x }) => x), offline, titer };
  }
  const LOGS = Object.fromEntries(RUNS.map((r) => [r.id, simulate(r)]));

  // ---- The checks: they read only the log and the run sheet. ----
  function gaps(rows, key) {
    const out = []; let s = null;
    rows.forEach((x, i) => { if (x[key] === null && s === null) s = i; if (x[key] !== null && s !== null) { out.push([rows[s - 1].h, x.h]); s = null; } });
    return out;
  }
  function drift(log) {
    const res = log.offline.map((o) => { const row = log.rows.reduce((b, x) => (Math.abs(x.h - o.h) < Math.abs(b.h - o.h) ? x : b)); return { h: o.h, d: row.ph - o.ph }; });
    const n = res.length, mx = res.reduce((s, x) => s + x.h, 0) / n, my = res.reduce((s, x) => s + x.d, 0) / n;
    const slope = res.reduce((s, x) => s + (x.h - mx) * (x.d - my), 0) / res.reduce((s, x) => s + (x.h - mx) ** 2, 0);
    return { res, slope, max: Math.max(...res.map((x) => Math.abs(x.d))) };
  }
  // CO2 consumed in grams. fill = "interp" (linear across a gap) or "zero" (a missing off-gas reading read as 0).
  function co2(rows, fill) {
    const out = rows.map((x) => x.fout); const idx = out.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
    const f = out.map((v, i) => { if (v !== null) return v; if (fill === "zero") return 0; const a = idx.filter((j) => j < i).pop(), b = idx.find((j) => j > i); return out[a] + ((out[b] - out[a]) * (rows[i].h - rows[a].h)) / (rows[b].h - rows[a].h); });
    let L = 0; for (let i = 1; i < rows.length; i++) L += (((rows[i - 1].fin - f[i - 1]) + (rows[i].fin - f[i])) / 2) * STEP;
    return (L / MOLAR_VOL) * M_CO2;
  }
  const productG = (log) => (log.titer[log.titer.length - 1].gL - log.titer[0].gL) * V;
  function analyse(run) {
    const log = LOGS[run.id], flags = [];
    const g = gaps(log.rows, "fout").concat(gaps(log.rows, "fin"));
    g.forEach(([a, b]) => flags.push({ kind: "gap", text: `no off-gas CO2 reading between ${a.toFixed(1)} h and ${b.toFixed(1)} h (${(b - a).toFixed(1)} h); filled by linear interpolation` }));
    const dr = drift(log);
    if (dr.max > 0.1) flags.push({ kind: "drift", text: `pH probe reads ${dr.max.toFixed(2)} above the grab samples by the end (${(dr.slope * 24).toFixed(2)} pH per day); the broth was not at the filed pH` });
    const medT = log.rows.map((x) => x.temp).sort((a, b) => a - b)[Math.floor(log.rows.length / 2)];
    const home = Object.keys(EXPS).find((k) => Math.abs(EXPS[k].T - medT) <= 1);
    if (Math.abs(medT - run.filedT) > 1) flags.push({ kind: "label", text: `logged at ${medT.toFixed(1)} °C but filed under ${run.filedT} °C${home ? `; matches ${home} conditions` : ""}`, moveTo: home });
    const p = productG(log), cI = co2(log.rows, "interp"), cZ = co2(log.rows, "zero");
    return { run, log, flags, dr, medT, product: p, co2: cI, co2Naive: cZ, y: p / cI, yNaive: p / cZ, exp: flags.find((f) => f.moveTo) ? flags.find((f) => f.moveTo).moveTo : run.exp, exclude: flags.some((f) => f.kind === "drift") };
  }
  const A = RUNS.map(analyse);
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length, sd = (xs) => { const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
  function compare(exp) {
    const cats = Object.keys(CAT);
    const naive = cats.map((c) => { const xs = A.filter((a) => a.run.exp === exp && a.run.cat === c).map((a) => a.yNaive); return { c, xs }; }).filter((x) => x.xs.length);
    const checked = cats.map((c) => { const xs = A.filter((a) => a.exp === exp && a.run.cat === c && !a.exclude).map((a) => a.y); return { c, xs }; }).filter((x) => x.xs.length);
    return { naive, checked };
  }
  // ---- Rendering ----
  function chart(a) {
    const W = 640, H = 92, L = 44, R = 10, x = (h) => L + (h / HOURS) * (W - L - R);
    const panel = (title, series, pts, lo, hi, shade) => {
      const y = (v) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 22);
      let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(title)}"><text x="${L}" y="${H - 2}" font-size="10" fill="#5d6170">${esc(title)}</text>`;
      s += `<text x="${L - 4}" y="${y(hi) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${hi}</text><text x="${L - 4}" y="${y(lo)}" font-size="10" text-anchor="end" fill="#5d6170">${lo}</text>`;
      (shade || []).forEach(([a0, b0]) => (s += `<rect x="${x(a0)}" y="6" width="${x(b0) - x(a0)}" height="${H - 18}" fill="#fbe7e5"/>`));
      series.forEach(([vals, col]) => { let d = "", pen = false; vals.forEach(([h, v]) => { if (v === null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(h).toFixed(1)},${y(Math.min(hi, Math.max(lo, v))).toFixed(1)}`; pen = true; }); s += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.5"/>`; });
      (pts || []).forEach(([vals, col]) => vals.forEach(([h, v]) => (s += `<circle cx="${x(h)}" cy="${y(v)}" r="3.2" fill="${col}"/>`)));
      return s + "</svg>";
    };
    const R0 = a.log.rows, gp = gaps(R0, "fout");
    return panel("pH: probe (line) and grab samples (dots)", [[R0.map((r) => [r.h, r.ph]), "#2f5bea"]], [[a.log.offline.map((o) => [o.h, o.ph]), "#b3261e"]], 5.6, 6.2)
      + panel("Temperature, °C", [[R0.map((r) => [r.h, r.temp]), "#8a5a00"]], [], 30, 39)
      + panel("CO2 uptake (in minus off-gas), standard L/min; red band = off-gas gap", [[R0.map((r) => [r.h, r.fout === null ? null : +(r.fin - r.fout).toFixed(4)]), "#1f7a4d"]], [], 0, 0.08, gp)
      + panel("Product titer, g/L (offline samples)", [[a.log.titer.map((t) => [t.h, t.gL]), "#a15fb0"]], [[a.log.titer.map((t) => [t.h, t.gL]), "#a15fb0"]], 0, 16);
  }
  const f3 = (v) => v.toFixed(3);
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); let cur = "R04";
    const tabs = $("pb-tabs");
    $("pb-table").innerHTML = `<div class="tablewrap"><table><tr><th>Run</th><th>Filed under</th><th>Catalyst</th><th>Flags</th><th>CO2 consumed, g</th><th>Product, g</th><th>Yield, g/g CO2 (checked)</th><th>Same run, naive script</th></tr>${A.map((a) => `<tr><td class="mono">${a.run.id}</td><td class="small">${a.run.exp} (${a.run.filedT} °C)${a.exp !== a.run.exp ? ` <span class="pill warn">belongs in ${a.exp}</span>` : ""}</td><td class="small">${a.run.cat}</td><td>${a.flags.map((f) => `<span class="pill ${f.kind === "gap" ? "warn" : "bad"}">${f.kind === "gap" ? "gap" : f.kind === "drift" ? "pH drift" : "mislabelled"}</span>`).join(" ") || '<span class="pill good">clean</span>'}</td><td class="mono">${a.co2.toFixed(1)}</td><td class="mono">${a.product.toFixed(1)}</td><td class="mono">${f3(a.y)}${a.exclude ? ' <span class="note">(excluded)</span>' : ""}</td><td class="mono">${f3(a.yNaive)}</td></tr>`).join("")}</table></div>`;
    $("pb-report").innerHTML = Object.keys(EXPS).map((e) => {
      const c = compare(e), mx = 0.5;
      const bars = (set, key) => set.map((g) => `<div class="row" style="gap:8px;margin:4px 0"><span class="small" style="width:86px">${g.c}</span><div class="bar" style="flex:1"><span style="width:${(100 * mean(g.xs)) / mx}%;background:${key === "checked" ? "var(--good)" : "#8b93a7"}"></span></div><span class="mono small" style="width:150px">${f3(mean(g.xs))}${g.xs.length > 1 ? ` ± ${f3(sd(g.xs))}` : ""} (n=${g.xs.length})</span></div>`).join("");
      const verdict = (set) => (set.length === 2 ? `${mean(set[1].xs) > mean(set[0].xs) ? "B" : "A"} ahead by ${(100 * Math.abs(mean(set[1].xs) / mean(set[0].xs) - 1)).toFixed(1)}%` : "one catalyst only");
      return `<div class="card" style="margin-top:12px"><div class="label">${EXPS[e].label}</div><div class="grid2"><div><div class="small"><b>Naive script, runs as filed:</b> ${verdict(c.naive)}</div>${bars(c.naive, "naive")}</div><div><div class="small"><b>After the checks:</b> ${verdict(c.checked)}</div>${bars(c.checked, "checked")}</div></div></div>`;
    }).join("");
    const draw = () => {
      tabs.innerHTML = RUNS.map((r) => `<button class="${r.id === cur ? "on" : ""}" data-n="${r.id}">${r.id}</button>`).join("");
      const a = A.find((x) => x.run.id === cur);
      $("pb-run").innerHTML = `<div class="small" style="margin-bottom:6px"><b>${a.run.id}</b> · ${a.run.cat} · filed under ${EXPS[a.run.exp].label} · median logged temperature ${a.medT.toFixed(1)} °C · probe minus grab sample: ${a.dr.res.map((x) => (Math.abs(x.d) < 0.005 ? "0.00" : (x.d > 0 ? "+" : "") + x.d.toFixed(2))).join(", ")}</div>
        ${a.flags.length ? a.flags.map((f) => `<div class="small"><span class="pill ${f.kind === "gap" ? "warn" : "bad"}">${f.kind === "gap" ? "gap" : f.kind === "drift" ? "pH drift" : "mislabelled"}</span> ${esc(f.text)}</div>`).join("") : '<div class="small"><span class="pill good">no flags</span> no gaps, probe within 0.10 of the grab samples, temperature matches the run sheet</div>'}
        <div class="small" style="margin:6px 0">Yield = product formed / CO2 consumed = ${a.product.toFixed(1)} g / ${a.co2.toFixed(1)} g = <b>${f3(a.y)} g/g</b>${Math.abs(a.y - a.yNaive) > 0.0005 ? `; a script that reads the missing off-gas values as 0 gets ${a.co2Naive.toFixed(1)} g of CO2 and ${f3(a.yNaive)} g/g` : ""}</div>${chart(a)}`;
    };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; draw(); };
    draw();
  });
})();
