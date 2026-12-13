/* Consumption forecast benchmark (demo). Ten weeks of hourly load for three synthetic industrial sites with production
   schedules, temperature and day-ahead prices, a chronological split (eight weeks to fit, the last two to test), naive
   and seasonal baselines, two regression forecast versions, and scores per hour of day, per site and in tariff peak
   hours, with the imbalance volume and a sample imbalance cost for each. All data is generated in the browser; the
   tariff window and the penalty are sample assumptions. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 70, TRAIN = 56, MIX_DAY = 60, H = DAYS * 24;
  const PENALTY = 0.3; // sample imbalance penalty: 30% of the hour's day-ahead price per MWh of error
  const isPeak = (t) => { const d = Math.floor(t / 24), h = t % 24; return d % 7 < 5 && h >= 17 && h < 20; }; // sample tariff peak: weekdays 17:00-20:00
  const dow = (t) => Math.floor(t / 24) % 7; // day 0 is a Monday

  // ---------- Synthetic data ----------
  function weather(r) {
    const temp = [], fc = [];
    for (let t = 0; t < H; t++) { const d = t / 24, h = t % 24; const v = 8 + 10 * (d / DAYS) + 5 * Math.sin(((h - 9) / 24) * 2 * Math.PI) + 2.5 * Math.sin(d / 3.1) + 0.8 * gauss(r); temp.push(v); }
    for (let t = 0; t < H; t++) fc.push(temp[t] + 1.0 * gauss(r)); // the day-ahead weather forecast the models see
    return { temp, fc };
  }
  function prices(r) { const p = []; for (let t = 0; t < H; t++) { const h = t % 24, we = dow(t) >= 5; p.push(Math.max(5, 70 + (h >= 7 && h < 9 ? 25 : 0) + (h >= 17 && h < 20 ? 45 : 0) - (h < 5 ? 20 : 0) - (we ? 15 : 0) + 8 * gauss(r))); } return p; }
  function sites(W) {
    const r = rng(77), out = [];
    // Paper mill: heavy grades take more energy per tonne. The heavy share changes by campaign, and jumps on day 60.
    { const heavy = [], light = [], load = []; let share = 0.3, e = 0;
      for (let t = 0; t < H; t++) {
        const d = Math.floor(t / 24); if (t % (24 * 4) === 0) share = d >= MIX_DAY ? 0.7 : 0.2 + 0.3 * r(); if (d === MIX_DAY && t % 24 === 0) share = 0.7;
        const rate = dow(t) === 6 ? 0 : dow(t) === 5 ? 12 : 20, hv = rate * share, lt = rate - hv; heavy.push(hv); light.push(lt);
        e = 0.7 * e + 0.25 * gauss(r); load.push(2.0 + 0.45 * hv + 0.25 * lt + 0.03 * Math.max(0, 16 - W.temp[t]) + e);
      }
      out.push({ id: "mill", name: "Paper mill", heavy, light, load, unit: "t/h" }); }
    // Cold store: cooling follows the outside temperature; loading bays run 06:00-18:00 on weekdays.
    { const heavy = [], light = [], load = []; let e = 0;
      for (let t = 0; t < H; t++) { const h = t % 24, act = dow(t) < 5 && h >= 6 && h < 18 ? 40 : 4; heavy.push(0); light.push(act); e = 0.8 * e + 0.05 * gauss(r); load.push(1.2 + 0.01 * act + 0.08 * Math.max(0, W.temp[t] - 10) + e); }
      out.push({ id: "cold", name: "Cold store", heavy, light, load, unit: "pallets/h" }); }
    // Foundry: melting on two shifts, 06:00-22:00 on weekdays; holding power overnight.
    { const heavy = [], light = [], load = []; let e = 0;
      for (let t = 0; t < H; t++) { const h = t % 24, on = dow(t) < 5 && h >= 6 && h < 22, rate = on ? 4 + 2 * r() : 0; heavy.push(0); light.push(rate); e = 0.6 * e + 0.15 * gauss(r); load.push(0.8 + 0.6 * rate + e); }
      out.push({ id: "foundry", name: "Foundry", heavy, light, load, unit: "t/h" }); }
    return out;
  }

  // ---------- Forecasts (day-ahead: hour t uses only data up to the end of the previous day and the plan for day t) ----------
  function solve(A, b) { const n = b.length, M = A.map((row, i) => row.concat([b[i]])); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; } } const x = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; } return x; }
  function fitPredict(feat, y) {
    const k = feat(0).length, A = Array.from({ length: k }, () => Array(k).fill(0)), b = Array(k).fill(0);
    for (let t = 24; t < TRAIN * 24; t++) { const x = feat(t); for (let i = 0; i < k; i++) { b[i] += x[i] * y[t]; for (let j = 0; j < k; j++) A[i][j] += x[i] * x[j]; } }
    for (let i = 0; i < k; i++) A[i][i] += 1e-3; // a little ridge keeps unused columns solvable
    const w = solve(A, b); return (t) => feat(t).reduce((a, v, i) => a + v * w[i], 0);
  }
  function forecasts(s, W) {
    const hourly = (t) => { const h = (t % 24) / 24 * 2 * Math.PI; return [Math.sin(h), Math.cos(h), Math.sin(2 * h), Math.cos(2 * h)]; };
    const base = (t) => [1, Math.max(0, 16 - W.fc[t]), Math.max(0, W.fc[t] - 10), dow(t) >= 5 ? 1 : 0, ...hourly(t)];
    const v1 = fitPredict((t) => [...base(t), s.heavy[t] + s.light[t]], s.load);
    const v2 = fitPredict((t) => [...base(t), s.heavy[t], s.light[t]], s.load);
    return {
      "Naive (same hour yesterday)": (t) => s.load[t - 24],
      "Seasonal (same hour last week)": (t) => s.load[t - 168],
      "Forecast v1 (total production)": v1,
      "Forecast v2 (production by grade)": v2,
    };
  }
  const W = weather(rng(5)), PRICE = prices(rng(9)), SITES = sites(W);
  const RESULTS = SITES.map((s) => { const F = forecasts(s, W), out = {}; for (const [m, f] of Object.entries(F)) { const p = []; for (let t = TRAIN * 24; t < H; t++) p.push(f(t)); out[m] = p; } return { s, f: out }; });
  const METHODS = Object.keys(RESULTS[0].f);

  // ---------- Scoring on the test weeks only ----------
  function score(sitesSel, m) {
    let n = 0, abs = 0, bias = 0, vol = 0, cost = 0, pk = [0, 0], op = [0, 0]; const byHour = Array.from({ length: 24 }, () => [0, 0]);
    for (const R of sitesSel) for (let i = 0; i < R.f[m].length; i++) {
      const t = TRAIN * 24 + i, e = R.f[m][i] - R.s.load[t], a = Math.abs(e);
      n++; abs += a; bias += e; vol += a; cost += a * PENALTY * PRICE[t]; byHour[t % 24][0] += a; byHour[t % 24][1]++;
      if (isPeak(t)) { pk[0] += a; pk[1]++; } else { op[0] += a; op[1]++; }
    }
    return { mae: abs / n, bias: bias / n, vol, cost, peak: pk[0] / pk[1], off: op[0] / op[1], byHour: byHour.map(([a, c]) => a / c) };
  }
  const COLORS = ["#8b93a7", "#c08a2c", "#a15fb0", "#2f5bea"];
  function hourChart(sc) {
    const W0 = 640, Ht = 240, L = 46, B = 30, T = 12, Rr = 12, hi = Math.max(...METHODS.flatMap((m) => sc[m].byHour)) * 1.1;
    const x = (h) => L + (h / 23) * (W0 - L - Rr), y = (v) => T + (1 - v / hi) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W0} ${Ht}" width="100%" role="img" aria-label="Mean absolute error by hour of day">`;
    s += `<rect x="${x(17)}" y="${T}" width="${x(20) - x(17)}" height="${Ht - T - B}" fill="#fdf1d8"/><text x="${(x(17) + x(20)) / 2}" y="${T + 12}" font-size="10" text-anchor="middle" fill="#8a5a00">tariff peak</text>`;
    for (let i = 0; i <= 4; i++) { const v = (hi * i) / 4; s += `<line x1="${L}" x2="${W0 - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(2)}</text>`; }
    for (let h = 0; h < 24; h += 3) s += `<text x="${x(h)}" y="${Ht - 12}" font-size="11" text-anchor="middle" fill="#5d6170">${String(h).padStart(2, "0")}:00</text>`;
    METHODS.forEach((m, i) => { s += `<path d="${sc[m].byHour.map((v, h) => `${h ? "L" : "M"}${x(h).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[i]}" stroke-width="${i === 3 ? 3 : 1.8}"/>`; });
    return s + `</svg><div class="row small" style="gap:14px">${METHODS.map((m, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i]};vertical-align:middle"></span> ${esc(m)}</span>`).join("")}</div>`;
  }
  function lineChart(R, m) {
    const W0 = 640, Ht = 220, L = 46, B = 26, T = 10, Rr = 12, n = R.f[m].length, act = R.s.load.slice(TRAIN * 24), all = act.concat(R.f[m]);
    const lo = Math.min(...all) * 0.95, hi = Math.max(...all) * 1.05, x = (i) => L + (i / (n - 1)) * (W0 - L - Rr), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
    const path = (a) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    let s = `<svg viewBox="0 0 ${W0} ${Ht}" width="100%" role="img" aria-label="Actual load and forecast over the test weeks">`;
    for (let i = 0; i <= 3; i++) { const v = lo + ((hi - lo) * i) / 3; s += `<line x1="${L}" x2="${W0 - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    for (let d = 0; d <= DAYS - TRAIN; d += 2) s += `<text x="${x(Math.min(n - 1, d * 24))}" y="${Ht - 8}" font-size="11" text-anchor="middle" fill="#5d6170">day ${TRAIN + d + 1}</text>`;
    if (R.s.id === "mill") { const xm = x((MIX_DAY - TRAIN) * 24); s += `<line x1="${xm}" x2="${xm}" y1="${T}" y2="${Ht - B}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${xm + 4}" y="${T + 12}" font-size="10" fill="#b3261e">mix change</text>`; }
    return s + `<path d="${path(act)}" fill="none" stroke="#17181c" stroke-width="1.3"/><path d="${path(R.f[m])}" fill="none" stroke="#2f5bea" stroke-width="1.3" opacity=".85"/></svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#17181c;vertical-align:middle"></span> actual (MW)</span><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> ${esc(m)}</span></div>`;
  }
  function render() {
    const site = document.getElementById("sk-site").value, m = document.getElementById("sk-m").value;
    const sel = site === "all" ? RESULTS : RESULTS.filter((R) => R.s.id === site);
    const sc = Object.fromEntries(METHODS.map((k) => [k, score(sel, k)]));
    const best = METHODS.reduce((a, k) => (sc[k].mae < sc[a].mae ? k : a), METHODS[0]);
    document.getElementById("sk-out").innerHTML = `
      <div class="tablewrap"><table><tr><th>Forecast</th><th>MAE (MW)</th><th>Bias (MW)</th><th>MAE in tariff peak</th><th>MAE other hours</th><th>Imbalance volume (MWh)</th><th>Sample imbalance cost (€)</th></tr>${METHODS.map((k) => `<tr${k === best ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(k)}</td><td class="mono">${sc[k].mae.toFixed(3)}</td><td class="mono">${sc[k].bias >= 0 ? "+" : ""}${sc[k].bias.toFixed(3)}</td><td class="mono">${sc[k].peak.toFixed(3)}</td><td class="mono">${sc[k].off.toFixed(3)}</td><td class="mono">${sc[k].vol.toFixed(1)}</td><td class="mono">${Math.round(sc[k].cost).toLocaleString("en-US")}</td></tr>`).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Mean absolute error by hour of day, test days ${TRAIN + 1}-${DAYS}, ${site === "all" ? "all three sites" : esc(sel[0].s.name)}</div>${hourChart(sc)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>MAE (MW) per site</th>${METHODS.map((k) => `<th>${esc(k)}</th>`).join("")}</tr>${RESULTS.map((R) => { const row = METHODS.map((k) => score([R], k).mae); const b = Math.min(...row); return `<tr><td>${esc(R.s.name)}</td>${row.map((v) => `<td class="mono"${v === b ? ' style="background:var(--good-soft)"' : ""}>${v.toFixed(3)}</td>`).join("")}</tr>`; }).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Paper mill, before and after the mix change on day ${MIX_DAY + 1}</div>${(() => { const R = RESULTS[0], part = (k, a, b) => { let s = 0, c = 0; for (let t = a * 24; t < b * 24; t++) { s += Math.abs(R.f[k][t - TRAIN * 24] - R.s.load[t]); c++; } return s / c; }; return `<div class="tablewrap" style="border:0"><table><tr><th>Forecast</th><th>MAE days ${TRAIN + 1}-${MIX_DAY}</th><th>MAE days ${MIX_DAY + 1}-${DAYS}</th></tr>${METHODS.slice(2).map((k) => `<tr><td>${esc(k)}</td><td class="mono">${part(k, TRAIN, MIX_DAY).toFixed(3)}</td><td class="mono">${part(k, MIX_DAY, DAYS).toFixed(3)}</td></tr>`).join("")}</table></div>`; })()}</div>
      <div class="card" style="margin-top:14px"><div class="label">Actual load and ${esc(m)}, ${esc((site === "all" ? RESULTS[0] : sel[0]).s.name)}, test weeks</div>${lineChart(site === "all" ? RESULTS[0] : sel[0], m)}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("sk-site").innerHTML = `<option value="all">All three sites</option>` + SITES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("");
    document.getElementById("sk-m").innerHTML = METHODS.map((k) => `<option${k === METHODS[2] ? " selected" : ""}>${esc(k)}</option>`).join("");
    document.getElementById("sk-m").value = METHODS[2];
    ["sk-site", "sk-m"].forEach((id) => (document.getElementById(id).onchange = render));
    render();
  });
})();
