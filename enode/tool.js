/* Plug-in forecast benchmark (demo). Two years of synthetic hourly charger and vehicle state data for a growing fleet
   (each vehicle has its own plug-in habit, state of charge, cold-weather consumption and a summer trip), two naive
   baselines and two model releases forecasting the next day's plugged-in count for every hour, scored on 2026 with
   chronological month-by-month splits, and error reported by hour of day and by season. Every vehicle, date, holiday
   and temperature is generated. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 730, T0 = Date.UTC(2025, 0, 1), DAY = 86400000;
  const dateOf = (d) => new Date(T0 + d * DAY);
  const iso = (d) => dateOf(d).toISOString().slice(0, 10);
  const HOL = new Set(["01-01", "04-06", "05-25", "08-31", "12-25", "12-26"]); // synthetic public holidays, same dates both years
  const offDay = (d) => { const w = dateOf(d).getUTCDay(); return w === 0 || w === 6 || HOL.has(iso(d).slice(5)); };
  const season = (d) => ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"][dateOf(d).getUTCMonth()];

  function simulate() {
    const r = rng(2026);
    const temp = []; let e = 0;
    for (let d = 0; d < DAYS; d++) { e = 0.7 * e + 1.8 * gauss(r); const snap = iso(d) >= "2026-01-12" && iso(d) <= "2026-01-18" ? -9 : 0; temp.push(+(10 - 9 * Math.cos((2 * Math.PI * (d - 15)) / 365) + e + snap).toFixed(1)); }
    const vehicles = [];
    for (let i = 0; i < 300; i++) vehicles.push(0);
    for (let d = 1; d < DAYS; d++) if (r() < 0.22) vehicles.push(d);              // steady onboarding
    const batch = Math.round((Date.UTC(2026, 2, 2) - T0) / DAY); for (let i = 0; i < 60; i++) vehicles.push(batch); // a partner's fleet joins on 2 Mar 2026
    const plugged = new Float64Array(DAYS * 24), enrolled = new Float64Array(DAYS), socSum = new Float64Array(DAYS * 24);
    vehicles.forEach((start) => {
      const habitual = r() < 0.6, pPlug = habitual ? 0.75 + 0.2 * r() : 0.1 + 0.15 * r(), arrMu = 17.4 + 1.6 * r(), use = 0.07 + 0.08 * r();
      const tripYear = Math.floor(r() * 2), tripStart = 365 * tripYear + 182 + Math.floor(r() * 50), tripLen = 7 + Math.floor(r() * 8);
      let soc = 0.6 + 0.3 * r(), lastDep = -1;
      for (let d = start; d < DAYS; d++) {
        enrolled[d]++;
        if (d >= tripStart && d < tripStart + tripLen) { soc = Math.max(0.05, soc - 0.02); continue; } // away on a trip
        soc = Math.max(0.03, soc - use * (1 + 0.035 * Math.max(0, 14 - temp[d])) * (0.6 + 0.8 * r()));
        const off = offDay(d), p = soc < 0.2 ? 1 : soc < 0.45 ? Math.max(pPlug, 0.55) : off ? pPlug * 0.7 : pPlug;
        if (r() >= p) continue;
        const arr = Math.max(d * 24 + Math.min(23.5, Math.max(7, off ? 14 + 3 * gauss(r) : arrMu + 1.1 * gauss(r))), lastDep + 0.5);
        const dep = (d + 1) * 24 + Math.min(12, Math.max(5, (offDay(d + 1) ? 9.5 + 1.5 * gauss(r) : 7.4 + 0.7 * gauss(r))));
        if (arr >= dep) continue;
        for (let k = Math.ceil(arr); k < dep && k < DAYS * 24; k++) { plugged[k]++; socSum[k] += Math.min(0.9, soc + 0.11 * (k - arr)); }
        soc = Math.min(0.9, soc + 0.11 * (dep - arr)); lastDep = dep;
      }
    });
    return { temp, plugged, enrolled, socSum, nVeh: vehicles.length };
  }

  // Least squares with a tiny ridge, by Gaussian elimination.
  function lstsq(X, y) {
    const p = X[0].length, A = Array.from({ length: p }, () => Array(p + 1).fill(0));
    X.forEach((x, n) => { for (let i = 0; i < p; i++) { for (let j = 0; j < p; j++) A[i][j] += x[i] * x[j]; A[i][p] += x[i] * y[n]; } });
    for (let i = 0; i < p; i++) A[i][i] += 1e-6;
    for (let c = 0; c < p; c++) { let m = c; for (let i = c + 1; i < p; i++) if (Math.abs(A[i][c]) > Math.abs(A[m][c])) m = i; [A[c], A[m]] = [A[m], A[c]]; for (let i = 0; i < p; i++) if (i !== c) { const f = A[i][c] / A[c][c]; for (let j = c; j <= p; j++) A[i][j] -= f * A[c][j]; } }
    return A.map((row, i) => row[p] / row[i]);
  }
  function benchmark(S) {
    const at = (d, h) => S.plugged[d * 24 + h], rate = (d, h) => at(d, h) / S.enrolled[d];
    const tempFc = (() => { const r = rng(77); return S.temp.map((t) => t + 1.5 * gauss(r)); })(); // a day-ahead temperature forecast with error
    const feats = (d, h) => [1, rate(d - 1, h), rate(d - 7, h), offDay(d) ? 1 : 0, offDay(d - 1) ? 1 : 0, Math.max(0, 14 - tempFc[d])];
    const firstTest = Math.round((Date.UTC(2026, 0, 1) - T0) / DAY);
    const months = Array.from({ length: 12 }, (_, m) => [Math.round((Date.UTC(2026, m, 1) - T0) / DAY), Math.round((Date.UTC(2026, m + 1, 1) - T0) / DAY)]);
    const M = ["Same hour yesterday", "Same hour last week", "Model v1: 4-week weekday mean", "Model v2: rate regression"];
    const fc = Object.fromEntries(M.map((m) => [m, new Float64Array(DAYS * 24)]));
    for (const [a, b] of months) {
      // Model v2 is refitted per hour on all days before the month it forecasts (expanding window).
      const coef = Array.from({ length: 24 }, (_, h) => { const X = [], y = []; for (let d = 8; d < a; d++) { X.push(feats(d, h)); y.push(rate(d, h)); } return lstsq(X, y); });
      for (let d = a; d < b; d++) for (let h = 0; h < 24; h++) {
        const k = d * 24 + h;
        fc[M[0]][k] = at(d - 1, h); fc[M[1]][k] = at(d - 7, h);
        fc[M[2]][k] = (at(d - 7, h) + at(d - 14, h) + at(d - 21, h) + at(d - 28, h)) / 4;
        fc[M[3]][k] = Math.max(0, feats(d, h).reduce((s, x, i) => s + x * coef[h][i], 0)) * S.enrolled[d];
      }
    }
    return { M, fc, firstTest, at };
  }
  const S = simulate(), B = benchmark(S);
  const COLORS = ["#8b93a7", "#c08a2c", "#a15fb0", "#2f5bea"];
  function errs(m, days, h) { let ae = 0, b = 0, n = 0, act = 0; days.forEach((d) => { const k = d * 24 + h, e = B.fc[m][k] - S.plugged[k]; ae += Math.abs(e); b += e; act += S.plugged[k]; n++; }); return { mae: ae / n, bias: b / n, pct: ae / act }; }
  const testDays = Array.from({ length: DAYS - B.firstTest }, (_, i) => B.firstTest + i);
  function lineChart(series, labels, opts) {
    const W = 640, H = 240, L = 44, R = 10, T = 10, Bm = 30, n = series[0].length;
    const all = series.flat(), lo = opts.zero ? 0 : Math.min(...all) * 0.95, hi = Math.max(...all) * 1.06;
    const x = (i) => L + (i / (n - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - Bm);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(opts.aria)}">`;
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(0)}</text>`; }
    labels.forEach((l, i) => { if (l !== "") s += `<text x="${x(i)}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#5d6170">${l}</text>`; });
    if (opts.mark !== undefined) s += `<line x1="${x(opts.mark)}" x2="${x(opts.mark)}" y1="${T}" y2="${H - Bm}" stroke="#b3261e" stroke-dasharray="3 3"/>`;
    series.forEach((a, j) => (s += `<path d="${a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${opts.colors[j]}" stroke-width="${opts.widths ? opts.widths[j] : 2}"/>`));
    return s + "</svg>" + `<div class="row small" style="gap:14px">${opts.names.map((nm, j) => `<span><span style="display:inline-block;width:12px;height:3px;background:${opts.colors[j]};vertical-align:middle"></span> ${esc(nm)}</span>`).join("")}</div>`;
  }
  const WEEKS = [["2026-01-12", "cold week, 12-18 Jan"], ["2026-03-02", "partner fleet joins, 2-8 Mar"], ["2026-07-27", "summer trips, 27 Jul-2 Aug"], ["2026-12-21", "holidays, 21-27 Dec"]];
  function run() {
    const h = +document.getElementById("en-hour").value; document.getElementById("en-hour-v").textContent = String(h).padStart(2, "0") + ":00";
    const byHour = B.M.map((m) => Array.from({ length: 24 }, (_, hh) => errs(m, testDays, hh).mae));
    document.getElementById("en-chart").innerHTML = lineChart(byHour, Array.from({ length: 24 }, (_, i) => (i % 3 === 0 ? String(i).padStart(2, "0") : "")), { aria: "Mean absolute error by hour of day", zero: true, colors: COLORS, names: B.M, mark: h, widths: [1.6, 1.6, 2.2, 2.8] });
    const seasons = ["winter", "spring", "summer", "autumn"];
    const meanAct = testDays.reduce((s, d) => s + S.plugged[d * 24 + h], 0) / testDays.length;
    document.getElementById("en-table").innerHTML = `<table><tr><th>Test days</th>${B.M.map((m) => `<th>${esc(m)}</th>`).join("")}</tr>${seasons.concat(["all of 2026"]).map((sn) => {
      const days = sn === "all of 2026" ? testDays : testDays.filter((d) => season(d) === sn); const E = B.M.map((m) => errs(m, days, h)); const best = Math.min(...E.map((e) => e.mae));
      return `<tr${sn === "all of 2026" ? ' style="font-weight:650"' : ""}><td>${sn} <span class="note">(${days.length} days)</span></td>${E.map((e) => `<td class="mono"${e.mae === best ? ' style="background:var(--good-soft)"' : ""}>${e.mae.toFixed(1)} <span class="note">${(100 * e.pct).toFixed(1)}%, bias ${e.bias >= 0 ? "+" : ""}${e.bias.toFixed(1)}</span></td>`).join("")}</tr>`;
    }).join("")}</table>`;
    const all = B.M.map((m) => errs(m, testDays, h)), v1 = all[2], v2 = all[3];
    document.getElementById("en-stats").innerHTML = `<div class="card"><div class="label">Vehicles plugged in at ${String(h).padStart(2, "0")}:00</div><div class="stat">${meanAct.toFixed(0)} <small>on average in 2026, of ${S.enrolled[DAYS - 1]} enrolled by 31 Dec</small></div></div>
      <div class="card"><div class="label">Model v1 at this hour</div><div class="stat">${v1.mae.toFixed(1)} <small>vehicles off, bias ${v1.bias >= 0 ? "+" : ""}${v1.bias.toFixed(1)}</small></div></div>
      <div class="card"><div class="label">Model v2 at this hour</div><div class="stat">${v2.mae.toFixed(1)} <small>vehicles off, bias ${v2.bias >= 0 ? "+" : ""}${v2.bias.toFixed(1)}</small></div></div>`;
    const wk = document.getElementById("en-week").value, d0 = Math.round((Date.parse(wk) - T0) / DAY), ks = Array.from({ length: 7 * 24 }, (_, i) => d0 * 24 + i);
    document.getElementById("en-wchart").innerHTML = lineChart([ks.map((k) => S.plugged[k]), ks.map((k) => B.fc[B.M[2]][k]), ks.map((k) => B.fc[B.M[3]][k])], ks.map((k, i) => (i % 24 === 12 ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][(dateOf(d0 + Math.floor(i / 24)).getUTCDay() + 6) % 7] : "")), { aria: "Plugged-in vehicles and forecasts over one week", zero: true, colors: ["#17181c", COLORS[2], COLORS[3]], names: ["Actual", B.M[2], B.M[3]], widths: [2.4, 1.6, 1.6] })
      + `<div class="note" style="margin-top:6px">This week, all hours: ${B.M.map((m) => { const e = ks.map((k) => B.fc[m][k] - S.plugged[k]); return `${esc(m)} ${(e.reduce((a, v) => a + Math.abs(v), 0) / e.length).toFixed(1)} off (bias ${(e.reduce((a, v) => a + v, 0) / e.length).toFixed(1)})`; }).join(" · ")}. Enrolled ${S.enrolled[d0]} to ${S.enrolled[d0 + 6]}.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const wk = document.getElementById("en-week");
    wk.innerHTML = WEEKS.map(([d, l]) => `<option value="${d}">${esc(l)}</option>`).join(""); wk.value = WEEKS[0][0];
    document.getElementById("en-data").innerHTML = `<table><tr><th>Hour</th><th>Enrolled</th><th>Plugged in</th><th>Mean state of charge, plugged</th><th>Temperature (daily)</th></tr>${Array.from({ length: 8 }, (_, i) => { const d = Math.round((Date.UTC(2026, 0, 13) - T0) / DAY), k = d * 24 + 16 + i; return `<tr><td class="mono">${iso(d)} ${String(16 + i).padStart(2, "0")}:00</td><td class="mono">${S.enrolled[d]}</td><td class="mono">${S.plugged[k]}</td><td class="mono">${S.plugged[k] ? ((100 * S.socSum[k]) / S.plugged[k]).toFixed(0) + "%" : "-"}</td><td class="mono">${S.temp[d]} °C</td></tr>`; }).join("")}</table>`;
    ["en-hour", "en-week"].forEach((id) => (document.getElementById(id).oninput = run));
    run();
  });
})();
