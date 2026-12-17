/* Simulation accuracy report (demo). Path loss measurement routes across five environment types and three frequency
   bands, scored against two engine releases and a standard empirical model: bias, RMSE, how often the measurement
   falls inside the predicted range, and coverage error at a fixed link budget. Re-scoring a new release flags every
   cell that got worse. Measurements and engine outputs are synthetic stand-ins. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const lg = Math.log10, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const fspl1m = (f) => 32.4 + 20 * lg(f);                     // free-space path loss at 1 m, f in GHz (from 20log10(d km) + 20log10(f MHz) + 32.44)

  // Synthetic "physics" for each environment: path loss exponents (LOS / NLOS), shadowing spread, how fast LOS is lost.
  const ENVS = [
    { id: "Mine tunnel", src: "own campaign", d: [10, 800], nL: 1.8, nN: 2.4, sL: 2.5, sN: 4, los: 600 },
    { id: "Open pit", src: "own campaign", d: [40, 1500], nL: 2.0, nN: 2.7, sL: 3, sN: 5, los: 900 },
    { id: "Factory floor", src: "own campaign", d: [3, 120], nL: 1.9, nN: 2.6, sL: 3, sN: 5.5, los: 40 },
    { id: "Warehouse racking", src: "open dataset", d: [3, 150], nL: 2.0, nN: 2.9, sL: 3, sN: 6, los: 30 },
    { id: "Dense city block", src: "open dataset", d: [20, 600], nL: 2.1, nN: 3.3, sL: 4, sN: 7, los: 80 },
  ];
  const BANDS = [{ f: 0.7, maxPL: 118 }, { f: 3.5, maxPL: 122 }, { f: 28, maxPL: 112 }];   // maxPL: illustrative link budget per band
  // Baseline: close-in free-space reference model, PL = FSPL(1 m) + 10 n log10(d), one exponent for LOS and one for NLOS per environment, fixed in advance.
  const BASE_N = { "Mine tunnel": [2.0, 2.6], "Open pit": [2.0, 2.9], "Factory floor": [2.0, 2.9], "Warehouse racking": [2.0, 3.1], "Dense city block": [2.0, 3.5] };
  const N_PTS = 60;
  const deterministic = (e, f, d, los) => fspl1m(f) + 10 * (los ? e.nL : e.nN) * lg(d) + (los ? 0 : 2 + 3 * lg(f));

  // Measurement routes: points ordered by distance, LOS/NLOS labelled, shadowing correlated along the route.
  function makeCampaigns(seed) {
    const r = rng(seed); const out = [];
    for (const e of ENVS) for (const b of BANDS) {
      let sh = 0; const pts = [];
      for (let i = 0; i < N_PTS; i++) {
        const d = e.d[0] * Math.pow(e.d[1] / e.d[0], (i + 0.5 * r()) / N_PTS), los = r() < Math.exp(-d / e.los);
        sh = 0.8 * sh + Math.sqrt(1 - 0.64) * gauss(r);
        const det = deterministic(e, b.f, d, los), shd = sh * (los ? e.sL : e.sN), meas = det + shd + gauss(r);
        pts.push({ d, los, det, shd, meas });
      }
      out.push({ env: e.id, f: b.f, maxPL: b.maxPL, src: e.src, pts });
    }
    return out;
  }
  const CAMPAIGNS = makeCampaigns(31337);

  // Engine releases (synthetic stand-ins for API responses): a median per point plus a 10th to 90th percentile range.
  // A geometry-aware engine is assumed to capture half of the site-specific shadowing; an empirical model captures none.
  // bias: systematic dB offset per cell; sd: point-level model error; conf: range width relative to the true spread (1 = calibrated).
  const RELEASES = {
    "Engine 2026.10 (synthetic)": (env, f) => ({ bias: env === "Warehouse racking" ? 4.5 : 0, sd: 1.5, conf: env === "Factory floor" ? 0.55 : 1 }),
    "Engine 2026.11 (synthetic)": (env, f) => ({ bias: env === "Warehouse racking" ? 0.5 : env === "Mine tunnel" && f === 28 ? -6 : 0, sd: 1.5, conf: 1 }),
  };
  function predict(name, seed) {
    const r = rng(seed); const spec = RELEASES[name];
    return CAMPAIGNS.map((c, ci) => {
      const e = ENVS.find((x) => x.id === c.env), p = spec(c.env, c.f), cellOff = (r() - 0.5) * 1.2;
      return c.pts.map((pt) => {
        const med = pt.det + 0.5 * pt.shd + p.bias + cellOff + gauss(r) * p.sd, spread = Math.sqrt((0.5 * (pt.los ? e.sL : e.sN)) ** 2 + p.sd ** 2 + 1) * p.conf;
        return { med, lo: med - 1.2816 * spread, hi: med + 1.2816 * spread };
      });
    });
  }
  const PRED = Object.fromEntries(Object.keys(RELEASES).map((n) => [n, predict(n, 777)]));   // same noise for both, so only the release changes differ
  const baseline = (c) => c.pts.map((pt) => fspl1m(c.f) + 10 * BASE_N[c.env][pt.los ? 0 : 1] * lg(pt.d));

  // ---- Metrics per cell ----
  function cellMetrics(c, pred) {
    const err = c.pts.map((pt, i) => pred[i].med - pt.meas), base = baseline(c), berr = c.pts.map((pt, i) => base[i] - pt.meas);
    const rmse = (a) => Math.sqrt(mean(a.map((x) => x * x)));
    const inRange = c.pts.filter((pt, i) => pt.meas >= pred[i].lo && pt.meas <= pred[i].hi).length / c.pts.length;
    const covM = c.pts.map((pt) => pt.meas <= c.maxPL), covP = pred.map((p) => p.med <= c.maxPL), covB = base.map((v) => v <= c.maxPL);
    const falseCov = covP.filter((v, i) => v && !covM[i]).length / c.pts.length, missCov = covP.filter((v, i) => !v && covM[i]).length / c.pts.length;
    return { bias: mean(err), rmse: rmse(err), baseRmse: rmse(berr), baseBias: mean(berr), inRange, falseCov, missCov, agree: covP.filter((v, i) => v === covM[i]).length / c.pts.length,
      baseAgree: covB.filter((v, i) => v === covM[i]).length / c.pts.length, measCov: covM.filter(Boolean).length / c.pts.length };
  }
  const REPORT = Object.fromEntries(Object.keys(RELEASES).map((n) => [n, CAMPAIGNS.map((c, i) => cellMetrics(c, PRED[n][i]))]));
  // Release gate: a cell regresses if RMSE rises by more than 1 dB, range coverage drops by more than 10 points, or false coverage rises by more than 5 points.
  function regressions(cur, prev) {
    return CAMPAIGNS.map((c, i) => {
      const a = REPORT[prev][i], b = REPORT[cur][i], why = [];
      if (b.rmse - a.rmse > 1) why.push(`RMSE ${a.rmse.toFixed(1)} → ${b.rmse.toFixed(1)} dB`);
      if (a.inRange - b.inRange > 0.1) why.push(`in range ${(a.inRange * 100).toFixed(0)}% → ${(b.inRange * 100).toFixed(0)}%`);
      if (b.falseCov - a.falseCov > 0.05) why.push(`false coverage ${(a.falseCov * 100).toFixed(0)}% → ${(b.falseCov * 100).toFixed(0)}%`);
      return { i, c, why };
    }).filter((x) => x.why.length);
  }

  // ---- Rendering ----
  const METRICS = {
    rmse: { label: "RMSE vs measurement (dB)", fmt: (m) => m.rmse.toFixed(1), sub: (m) => `model ${m.baseRmse.toFixed(1)}`, bad: (m) => m.rmse > m.baseRmse ? 2 : m.rmse > 5 ? 1 : 0 },
    bias: { label: "Mean error (dB, + means pessimistic)", fmt: (m) => (m.bias >= 0 ? "+" : "") + m.bias.toFixed(1), sub: (m) => `model ${(m.baseBias >= 0 ? "+" : "") + m.baseBias.toFixed(1)}`, bad: (m) => Math.abs(m.bias) > 3 ? 2 : Math.abs(m.bias) > 1.5 ? 1 : 0 },
    inRange: { label: "Measurements inside the predicted 10 to 90% range (target 80%)", fmt: (m) => (m.inRange * 100).toFixed(0) + "%", sub: () => "", bad: (m) => Math.abs(m.inRange - 0.8) > 0.15 ? 2 : Math.abs(m.inRange - 0.8) > 0.08 ? 1 : 0 },
    falseCov: { label: "False coverage: predicted covered, measured not", fmt: (m) => (m.falseCov * 100).toFixed(0) + "%", sub: (m) => `agree ${(m.agree * 100).toFixed(0)}%`, bad: (m) => m.falseCov > 0.1 ? 2 : m.falseCov > 0.05 ? 1 : 0 },
  };
  const TONE = ["#e6f2ea", "#fbefd6", "#f6dcd9"];
  function routeChart(ci, name) {
    const c = CAMPAIGNS[ci], p = PRED[name][ci], base = baseline(c);
    const W = 660, H = 260, L = 46, R = 10, T = 10, B = 30;
    const ys = c.pts.map((x) => x.meas).concat(p.map((x) => x.lo), p.map((x) => x.hi), base), lo = Math.floor(Math.min(...ys) / 10) * 10, hi = Math.ceil(Math.max(...ys) / 10) * 10;
    const x = (d) => L + (lg(d / c.pts[0].d) / lg(c.pts[c.pts.length - 1].d / c.pts[0].d)) * (W - L - R), y = (v) => T + ((v - lo) / (hi - lo)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Path loss along the measurement route">`;
    for (let v = lo; v <= hi; v += 10) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(c.maxPL)}" y2="${y(c.maxPL)}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${W - R}" y="${y(c.maxPL) - 4}" font-size="10.5" text-anchor="end" fill="#b3261e">link budget ${c.maxPL} dB</text>`;
    s += `<path d="${p.map((q, i) => `${i ? "L" : "M"}${x(c.pts[i].d).toFixed(1)},${y(q.hi).toFixed(1)}`).join("")}${p.map((q, i) => i).reverse().map((i) => `L${x(c.pts[i].d).toFixed(1)},${y(p[i].lo).toFixed(1)}`).join("")}Z" fill="#2f5bea" opacity=".12"/>`;
    s += `<path d="${p.map((q, i) => `${i ? "L" : "M"}${x(c.pts[i].d).toFixed(1)},${y(q.med).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="1.6"/>`;
    s += `<path d="${base.map((v, i) => `${i ? "L" : "M"}${x(c.pts[i].d).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="#c08a2c" stroke-width="1.6" stroke-dasharray="5 3"/>`;
    c.pts.forEach((pt) => (s += `<circle cx="${x(pt.d).toFixed(1)}" cy="${y(pt.meas).toFixed(1)}" r="2.8" fill="${pt.los ? "#17181c" : "#fff"}" stroke="#17181c"/>`));
    [c.pts[0].d, Math.sqrt(c.pts[0].d * c.pts[c.pts.length - 1].d), c.pts[c.pts.length - 1].d].forEach((d) => (s += `<text x="${x(d)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${d.toFixed(0)} m</text>`));
    return s + `<text x="${L + 4}" y="${H - B + 14}" font-size="10.5" fill="#5d6170">path loss (dB, down = more loss)</text></svg>`;
  }
  function mount() {
    const root = document.getElementById("wv-root"); if (!root) return;
    const names = Object.keys(RELEASES); let cur = names[1], metric = "rmse", cell = 2;
    root.innerHTML = `<div class="tabs" id="wv-tabs">${names.map((n) => `<button data-r="${n}">${n}</button>`).join("")}</div>
      <div class="row" style="gap:14px;flex-wrap:wrap;margin-bottom:10px"><label class="small">Show <select id="wv-metric">${Object.entries(METRICS).map(([k, m]) => `<option value="${k}">${esc(m.label)}</option>`).join("")}</select></label></div>
      <div id="wv-body"></div>`;
    const $ = (id) => document.getElementById(id);
    function go() {
      for (const b of root.querySelectorAll("#wv-tabs button")) b.className = b.getAttribute("data-r") === cur ? "on" : "";
      const rep = REPORT[cur], M = METRICS[metric], prev = names[names.indexOf(cur) - 1], regs = prev ? regressions(cur, prev) : [];
      const beats = rep.filter((m) => m.rmse < m.baseRmse).length, all = (k) => mean(rep.map((m) => m[k]));
      let grid = `<div class="tablewrap"><table><thead><tr><th>Environment</th>${BANDS.map((b) => `<th>${b.f} GHz</th>`).join("")}</tr></thead><tbody>`;
      ENVS.forEach((e, ei) => {
        grid += `<tr><td>${e.id}<div class="small note">${e.src}, ${N_PTS} points per band</div></td>`;
        BANDS.forEach((b, bi) => { const i = ei * BANDS.length + bi, m = rep[i], reg = regs.find((x) => x.i === i);
          grid += `<td style="background:${TONE[M.bad(m)]};${i === cell ? "outline:2px solid #17181c;" : ""}"><button data-c="${i}" class="btn ghost small" style="border:0;padding:2px 4px;background:transparent"><b>${M.fmt(m)}</b></button>${reg ? ' <span class="pill bad">worse</span>' : ""}<div class="small note">${M.sub(m)}</div></td>`; });
        grid += "</tr>";
      });
      grid += "</tbody></table></div>";
      const c = CAMPAIGNS[cell], m = rep[cell];
      $("wv-body").innerHTML = `
        <div class="grid3" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px">
          <div class="card"><div class="stat">${all("rmse").toFixed(1)}<small> dB</small></div><div class="small note">mean RMSE over 15 cells (empirical model ${all("baseRmse").toFixed(1)} dB)</div></div>
          <div class="card"><div class="stat">${beats}<small>/15</small></div><div class="small note">cells where the engine beats the empirical model</div></div>
          <div class="card"><div class="stat">${(all("inRange") * 100).toFixed(0)}%</div><div class="small note">measurements inside the predicted range (target 80%)</div></div>
          <div class="card"><div class="stat">${prev ? regs.length : "-"}</div><div class="small note">${prev ? "cells that got worse since " + esc(prev.split(" ")[1]) : "first release, nothing to compare"}</div></div></div>
        <div class="label">${esc(M.label)}. Click a cell to see its route.</div>${grid}
        ${regs.length ? `<div class="card" style="margin-top:12px"><div class="label">Release check against ${esc(prev)}</div>${regs.map((x) => `<div class="small" style="margin:4px 0"><span class="pill bad">worse</span> ${x.c.env}, ${x.c.f} GHz: ${x.why.map(esc).join("; ")}</div>`).join("")}</div>` : prev ? '<div class="small" style="margin-top:10px"><span class="pill good">no cell got worse</span></div>' : ""}
        <div class="card" style="margin-top:14px"><div class="label">${c.env}, ${c.f} GHz, ${esc(cur)}: bias ${(m.bias >= 0 ? "+" : "") + m.bias.toFixed(1)} dB, RMSE ${m.rmse.toFixed(1)} dB (empirical model ${m.baseRmse.toFixed(1)}), ${(m.inRange * 100).toFixed(0)}% inside the range, coverage agreement ${(m.agree * 100).toFixed(0)}% (model ${(m.baseAgree * 100).toFixed(0)}%), false coverage ${(m.falseCov * 100).toFixed(0)}%</div>
          ${routeChart(cell, cur)}
          <div class="small"><span style="color:#17181c">●</span> measured, line of sight &nbsp; <span>○</span> measured, no line of sight &nbsp; <span style="color:#2f5bea;font-weight:700">▬</span> engine median and 10 to 90% range &nbsp; <span style="color:#c08a2c;font-weight:700">- -</span> close-in empirical model</div></div>`;
      for (const b of root.querySelectorAll("#wv-body button")) b.onclick = () => { cell = +b.getAttribute("data-c"); go(); };
    }
    for (const b of root.querySelectorAll("#wv-tabs button")) b.onclick = () => { cur = b.getAttribute("data-r"); go(); };
    $("wv-metric").onchange = () => { metric = $("wv-metric").value; go(); };
    go();
  }
  window.addEventListener("DOMContentLoaded", mount);
})();
