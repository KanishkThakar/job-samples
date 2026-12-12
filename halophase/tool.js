/* Thermal anomaly benchmark (demo). Sixty days of hourly temperatures for sixteen synthetic assets of four types,
   driven by shared weather (with a heat wave) and each asset's own load (some with a step change), with slow
   resistive faults planted in half of them. Two simple baselines and two detector releases run on the same data;
   the report gives lead time before failure and false alarms per asset type. All data is generated here.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DAYS = 60, N = DAYS * 24, TRAIN = 10 * 24, TAU = 3;
  const TYPES = { "Transformer": { k: 38, tau: 4, noise: 0.5 }, "Switchgear joint": { k: 26, tau: 2, noise: 0.6 }, "Cable termination": { k: 20, tau: 2, noise: 0.5 }, "Motor": { k: 30, tau: 3, noise: 0.8 } };
  const HEAT = [30 * 24, 37 * 24]; // heat wave, days 31-37
  // Shared site weather: daily cycle, slow fronts, and a heat wave.
  const AMB = (() => { const r = rng(404), a = []; let front = 0; for (let t = 0; t < N; t++) { front = 0.985 * front + 0.35 * gauss(r); const hw = t >= HEAT[0] && t < HEAT[1] ? 9 * Math.sin(Math.PI * (t - HEAT[0]) / (HEAT[1] - HEAT[0])) : 0; a.push(18 + 6 * Math.sin(2 * Math.PI * ((t % 24) - 9) / 24) + front + hw); } return a; })();
  // Assets: load profile, an optional load step, an optional fault (start and failure hour).
  const ASSETS = (() => {
    const r = rng(1312), out = []; let i = 0;
    for (const [type, P] of Object.entries(TYPES)) for (let j = 0; j < 4; j++) {
      const faulty = j % 2 === 0, step = j === 1 || j === 2 ? 24 * (38 + Math.floor(8 * r())) : -1;
      const early = r() < 0.5, fs = faulty ? 24 * (early ? 12 + Math.floor(10 * r()) : 38 + Math.floor(6 * r())) : -1, ff = faulty ? fs + 24 * (10 + Math.floor(6 * r())) : -1; // faults avoid starting inside the heat wave
      const lr = rng(5000 + i * 7 + j), ys = [], load = [], base = 0.45 + 0.2 * r(); let T = AMB[0] + P.k * base * base, n = 0;
      for (let t = 0; t < N; t++) {
        const h = t % 24, wd = Math.floor(t / 24) % 7;
        let L = base * (0.75 + 0.35 * Math.max(0, Math.sin(Math.PI * (h - 6) / 14))) * (wd >= 5 ? 0.8 : 1) * (1 + 0.05 * gauss(lr));
        if (step >= 0 && t >= step) L *= 1.3;
        load.push(L);
        const fault = fs >= 0 && t >= fs ? 0.9 * Math.pow(Math.min(1.2, (t - fs) / (ff - fs)), 2) : 0;
        const cool = 1 + 0.025 * Math.max(0, AMB[t] - 25); // cooling gets worse in heat (the models below ignore this)
        const target = AMB[t] + P.k * Math.pow(L, 2.2) * cool * (1 + fault);
        T += (target - T) * (1 - Math.exp(-1 / P.tau)); n = 0.7 * n + P.noise * gauss(lr); ys.push(T + n);
      }
      out.push({ id: `${type.split(" ")[0].slice(0, 3).toUpperCase()}-9${String(i + 1).padStart(2, "0")}`, type, ys, load, step, fs, ff });
      i++;
    }
    return out;
  })();
  // Shared model: rise over thermal-lag filtered ambient, explained by filtered load squared, fitted by least squares
  // on the first 10 days. Both releases use this model; they differ in how they turn residuals into alarms.
  const lagf = (xs) => { const o = []; let v = xs[0]; for (const x of xs) { v += (x - v) * (1 - Math.exp(-1 / TAU)); o.push(v); } return o; };
  const LAMB = lagf(AMB);
  function fit(a) {
    const X = lagf(a.load.map((l) => l * l)), Y = a.ys.map((y, t) => y - LAMB[t]); let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let t = 24; t < TRAIN; t++) { n++; sx += X[t]; sy += Y[t]; sxx += X[t] * X[t]; sxy += X[t] * Y[t]; }
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a0 = (sy - b * sx) / n;
    const res = Y.map((y, t) => y - (a0 + b * X[t])), tr = res.slice(24, TRAIN), mu = tr.reduce((s, x) => s + x, 0) / tr.length;
    const sd = Math.sqrt(tr.reduce((s, x) => s + (x - mu) * (x - mu), 0) / tr.length); return { res, sd };
  }
  const FITS = ASSETS.map(fit);
  // Detectors return a boolean per hour; alarms are episodes separated by at least 24 quiet hours.
  const DET = {
    "Baseline: fixed limit": (a) => { const lim = Math.max(...a.ys.slice(0, TRAIN)) + 5; return a.ys.map((y) => y > lim); },
    "Baseline: rise over ambient": (a) => { const rise = a.ys.map((y, t) => y - AMB[t]), lim = 1.25 * Math.max(...rise.slice(0, TRAIN)); return rise.map((x) => x > lim); },
    "Model v1: daily residual": (a, f, z) => { const out = []; let s = 0; for (let t = 0; t < N; t++) { s += f.res[t] - (t >= 24 ? f.res[t - 24] : 0); out.push(t >= 24 && s / 24 > (z * f.sd) / Math.sqrt(6)); } return out; },
    "Model v2: CUSUM residual": (a, f, z) => { const out = []; let c = 0; for (let t = 0; t < N; t++) { c = Math.max(0, c + f.res[t] / f.sd - 0.75); const on = c > 5 * z; out.push(on); if (on) c = 0; } return out; },
  };
  function episodes(flags) { const ep = []; let last = -1e9; flags.forEach((v, t) => { if (v && t >= TRAIN) { if (t - last > 24) ep.push(t); last = t; } }); return ep; }
  function scoreAsset(a, eps) {
    // Time after failure is not scored; false alarms count only while the asset is healthy.
    const pre = eps.filter((t) => a.fs < 0 || t < a.fs), hits = a.fs >= 0 ? eps.filter((t) => t >= a.fs && t <= a.ff) : [];
    return { fa: pre.length, healthyDays: ((a.fs < 0 ? N : a.fs) - TRAIN) / 24, caught: hits.length > 0, lead: hits.length ? (a.ff - hits[0]) / 24 : null };
  }
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  const $ = (id) => document.getElementById(id);
  function chart(a, flags, eps) {
    const W = 660, H = 230, L = 38, B = 24, T = 10, R = 8, lo = Math.min(...AMB) - 2, hi = Math.max(...a.ys) + 2;
    const x = (t) => L + (t / (N - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const path = (xs) => xs.map((v, t) => (t % 2 ? "" : `${t ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`)).join("");
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Temperature of ${a.id} with ambient, fault window and alarms">`;
    s += `<rect x="${x(0)}" y="${T}" width="${x(TRAIN) - x(0)}" height="${H - T - B}" fill="#eef0f5"/><rect x="${x(HEAT[0])}" y="${T}" width="${x(HEAT[1]) - x(HEAT[0])}" height="${H - T - B}" fill="#fdf1d8"/>`;
    if (a.fs >= 0) s += `<rect x="${x(a.fs)}" y="${T}" width="${x(a.ff) - x(a.fs)}" height="${H - T - B}" fill="#fbe7e5"/><line x1="${x(a.ff)}" x2="${x(a.ff)}" y1="${T}" y2="${H - B}" stroke="#b3261e" stroke-width="2"/>`;
    if (a.step >= 0) s += `<line x1="${x(a.step)}" x2="${x(a.step)}" y1="${T}" y2="${H - B}" stroke="#5d6170" stroke-dasharray="4 3"/>`;
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; s += `<text x="${L - 5}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(0)}</text>`; }
    for (let d = 0; d < DAYS; d += 10) s += `<text x="${x(d * 24)}" y="${H - 6}" font-size="11" text-anchor="${d ? "middle" : "start"}" fill="#5d6170">day ${d + 1}</text>`;
    s += `<path d="${path(AMB)}" fill="none" stroke="#8b93a7" stroke-width="1"/><path d="${path(a.ys)}" fill="none" stroke="#2f5bea" stroke-width="1.3"/>`;
    eps.forEach((t) => { s += `<path d="M${x(t)},${T + 2} l-5,-0 l5,9 l5,-9 z" fill="${a.fs >= 0 && t >= a.fs && t <= a.ff ? "#1f7a4d" : "#b3261e"}"/>`; });
    void flags;
    return s + `</svg><div class="row small" style="gap:14px"><span style="color:#2f5bea">asset °C</span><span style="color:#8b93a7">ambient °C</span><span><span style="display:inline-block;width:10px;height:10px;background:#eef0f5"></span> fit period</span><span><span style="display:inline-block;width:10px;height:10px;background:#fdf1d8"></span> heat wave</span><span><span style="display:inline-block;width:10px;height:10px;background:#fbe7e5"></span> developing fault, red line = failure</span><span>dashed = load step</span><span>▼ alarm (green inside the fault window, red = false)</span></div>`;
  }
  function run() {
    const z = +$("hp-z").value; $("hp-z-v").textContent = z.toFixed(1);
    const names = Object.keys(DET), all = {};
    for (const n of names) all[n] = ASSETS.map((a, i) => { const fl = DET[n](a, FITS[i], z); const ep = episodes(fl); return { a, fl, ep, ...scoreAsset(a, ep) }; });
    const types = Object.keys(TYPES);
    const cellFor = (rows) => { const f = rows.filter((r) => r.a.fs >= 0), caught = f.filter((r) => r.caught), md = median(caught.map((r) => r.lead)), fa = rows.reduce((s, r) => s + r.fa, 0), hd = rows.reduce((s, r) => s + r.healthyDays, 0);
      return { txt: `<span class="mono">${caught.length}/${f.length}</span> caught · <span class="mono">${md == null ? "–" : md.toFixed(1) + " d"}</span> lead · <span class="mono" style="color:${fa ? "var(--bad)" : "var(--good)"}">${(30 * fa / hd).toFixed(2)}</span> FA`, caught: caught.length, n: f.length, md, fa }; };
    $("hp-table").innerHTML = `<div class="tablewrap"><table><tr><th>Detector</th>${types.map((t) => `<th>${t}</th>`).join("")}<th>All 16 assets</th></tr>${names.map((n) => `<tr><td><b>${esc(n)}</b></td>${types.map((t) => `<td class="small">${cellFor(all[n].filter((r) => r.a.type === t)).txt}</td>`).join("")}<td class="small">${cellFor(all[n]).txt}</td></tr>`).join("")}</table></div><div class="note" style="margin-top:6px">Caught = alarm between fault onset and failure. Lead = median days from that first alarm to failure. FA = false alarms per 30 healthy asset-days, scored from day 11 (days 1-10 fit the models) until a fault starts; time after a failure is not scored.</div>`;
    const sel = $("hp-asset").value, det = $("hp-det").value, ai = ASSETS.findIndex((a) => a.id === sel), r = all[det][ai], a = ASSETS[ai];
    const heatFA = (n) => all[n].reduce((s, x) => s + x.ep.filter((t) => t >= HEAT[0] && t < HEAT[1] + 24 && (x.a.fs < 0 || t < x.a.fs)).length, 0);
    const stepFA = (n) => all[n].reduce((s, x) => s + x.ep.filter((t) => x.a.step >= 0 && t >= x.a.step && t < x.a.step + 72 && (x.a.fs < 0 || t < x.a.fs)).length, 0);
    $("hp-chart").innerHTML = `<div class="card" style="margin-top:14px"><div class="label">${esc(a.id)} · ${esc(a.type)} · ${esc(det)}</div>${chart(a, r.fl, r.ep)}<div class="small" style="margin-top:6px">${a.fs >= 0 ? `Fault starts day ${(a.fs / 24 + 1).toFixed(0)}, fails day ${(a.ff / 24 + 1).toFixed(0)}. ${r.caught ? `First alarm in the window ${r.lead.toFixed(1)} days before failure.` : "No alarm before failure."}` : "Healthy asset."} ${r.fa ? `${r.fa} false alarm${r.fa > 1 ? "s" : ""}.` : "No false alarms."}${a.step >= 0 ? ` Load rises 30% on day ${(a.step / 24 + 1).toFixed(0)}.` : ""}</div></div>
      <div class="card" style="margin-top:14px"><div class="label">Where the false alarms come from</div><div class="tablewrap" style="border:0"><table><tr><th>Detector</th><th>During or right after the heat wave</th><th>Within 3 days of a load step</th><th>All false alarms</th></tr>${names.map((n) => `<tr><td>${esc(n)}</td><td class="mono">${heatFA(n)}</td><td class="mono">${stepFA(n)}</td><td class="mono">${all[n].reduce((s, x) => s + x.fa, 0)}</td></tr>`).join("")}</table></div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("hp-asset").innerHTML = ASSETS.map((a) => `<option value="${a.id}">${a.id} · ${a.type}${a.fs >= 0 ? " · fault" : ""}${a.step >= 0 ? " · load step" : ""}</option>`).join("");
    $("hp-det").innerHTML = Object.keys(DET).map((n) => `<option>${esc(n)}</option>`).join("");
    $("hp-asset").value = ASSETS[0].id; $("hp-det").value = "Model v2: CUSUM residual";
    ["hp-z", "hp-asset", "hp-det"].forEach((id) => ($(id).oninput = run)); $("hp-asset").onchange = run; $("hp-det").onchange = run;
    run();
  });
})();
