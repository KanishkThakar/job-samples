/* Site weather benchmark (demo). Two years of synthetic hourly temperature and humidity for five invented
   candidate sites, the hours each site spends above limits you set (temperature, relative humidity, dew point),
   and a chronological forecast check of daily maximum temperature 1 to 14 days ahead against naive baselines.
   No real weather data is used. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const YEAR = 365, DAYS = 2 * YEAR, H = 14, TEST = 120;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], MLEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const monthOf = (doy) => { let d = doy; for (let m = 0; m < 12; m++) { if (d < MLEN[m]) return m; d -= MLEN[m]; } return 11; };
  // Dew point from temperature (°C) and relative humidity (%), Magnus form with b = 17.62, c = 243.12 °C.
  const dewPoint = (t, rh) => { const g = Math.log(Math.max(rh, 0.5) / 100) + (17.62 * t) / (243.12 + t); return (243.12 * g) / (17.62 - g); };

  // Invented sites: annual mean, seasonal swing, day-night swing, weather noise, humidity level and seasonal humidity swing.
  const SITES = [
    { id: "9A", name: "Site 9A · inland hot desert", mean: 25, season: 10, diurnal: 8, sd: 2.2, rh: 22, rhSeason: -6, seed: 11 },
    { id: "9B", name: "Site 9B · humid coast", mean: 27, season: 3, diurnal: 3.5, sd: 1.2, rh: 76, rhSeason: 6, seed: 12 },
    { id: "9C", name: "Site 9C · high plateau", mean: 12, season: 9, diurnal: 9, sd: 2.6, rh: 42, rhSeason: 10, seed: 13 },
    { id: "9D", name: "Site 9D · continental plain", mean: 13, season: 14, diurnal: 6, sd: 3.2, rh: 62, rhSeason: -4, seed: 14 },
    { id: "9E", name: "Site 9E · tropical inland", mean: 27.5, season: 2, diurnal: 6.5, sd: 1.0, rh: 70, rhSeason: 12, seed: 15 },
  ];
  // Hourly series: seasonal cycle (warmest near day 200) + day-night cycle (warmest 15:00) + a persistent daily
  // weather anomaly (AR(1), phi 0.8) + small hourly noise. Humidity falls as the day warms and rises with weather anomalies that cool.
  function makeSite(s) {
    const r = rng(s.seed), T = new Float32Array(DAYS * 24), RH = new Float32Array(DAYS * 24);
    let a = 0, hn = 0, rhA = 0;
    for (let d = 0; d < DAYS; d++) {
      a = 0.8 * a + gauss(r) * s.sd * 0.6; rhA = 0.7 * rhA + gauss(r) * 4;
      const seas = Math.cos((2 * Math.PI * ((d % YEAR) - 200)) / YEAR);
      for (let h = 0; h < 24; h++) {
        hn = 0.7 * hn + gauss(r) * 0.4;
        const di = Math.cos((2 * Math.PI * (h - 15)) / 24);
        const t = s.mean + s.season * seas + s.diurnal * di + a + hn;
        const rh = s.rh + s.rhSeason * seas - (s.rh > 50 ? 1.6 : 0.9) * s.diurnal * di - 1.2 * a + rhA;
        T[d * 24 + h] = t; RH[d * 24 + h] = Math.min(100, Math.max(3, rh));
      }
    }
    const dmax = Array.from({ length: DAYS }, (_, d) => { let m = -99; for (let h = 0; h < 24; h++) m = Math.max(m, T[d * 24 + h]); return m; });
    return { ...s, T, RH, dmax };
  }
  const DATA = SITES.map(makeSite);

  // Hours above limits in year 2 (the most recent full year).
  function exceed(site, lim) {
    const out = { t: 0, rh: 0, dp: 0, any: 0, longest: 0, month: Array(12).fill(0) }; let run = 0;
    for (let i = YEAR * 24; i < DAYS * 24; i++) {
      const t = site.T[i], rh = site.RH[i], dp = dewPoint(t, rh);
      const a = t > lim.t, b = rh > lim.rh, c = dp > lim.dp;
      if (a) out.t++; if (b) out.rh++; if (c) out.dp++;
      if (a || b || c) { out.any++; run++; out.month[monthOf(Math.floor(i / 24) - YEAR)]++; out.longest = Math.max(out.longest, run); } else run = 0;
    }
    return out;
  }

  // Forecasters of daily max temperature, given only days before the origin.
  // Climatology: least-squares fit of a mean plus two annual harmonics to the days before upto (year 1 here).
  function climatology(dm, upto) {
    const feats = (d) => { const w = (2 * Math.PI * (d % YEAR)) / YEAR; return [1, Math.cos(w), Math.sin(w), Math.cos(2 * w), Math.sin(2 * w)]; };
    const k = 5, A = Array.from({ length: k }, () => Array(k + 1).fill(0));
    for (let d = 0; d < upto; d++) { const f = feats(d); for (let i = 0; i < k; i++) { for (let j = 0; j < k; j++) A[i][j] += f[i] * f[j]; A[i][k] += f[i] * dm[d]; } }
    for (let i = 0; i < k; i++) { let p = i; for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]];
      for (let r = 0; r < k; r++) if (r !== i) { const m = A[r][i] / A[i][i]; for (let c = i; c <= k; c++) A[r][c] -= m * A[i][c]; } }
    const beta = A.map((row, i) => row[k] / row[i]);
    return Array.from({ length: YEAR }, (_, doy) => feats(doy).reduce((s, f, i) => s + f * beta[i], 0));
  }
  function phiFrom(dm, clim, upto) { let num = 0, den = 0; for (let d = 1; d < upto; d++) { const x = dm[d - 1] - clim[(d - 1) % YEAR], y = dm[d] - clim[d % YEAR]; num += x * y; den += x * x; } return den ? num / den : 0; }
  function evaluate(site) {
    const dm = site.dmax, clim = climatology(dm, YEAR), phi = phiFrom(dm, clim, YEAR); // fitted on year 1 only
    const M = {
      "Persistence (yesterday)": (o) => Array(H).fill(dm[o - 1]),
      "7-day mean": (o) => { let s = 0; for (let d = o - 7; d < o; d++) s += dm[d]; return Array(H).fill(s / 7); },
      "Climatology": (o) => Array.from({ length: H }, (_, h) => clim[(o + h) % YEAR]),
      "Damped anomaly": (o) => Array.from({ length: H }, (_, h) => clim[(o + h) % YEAR] + Math.pow(phi, h + 1) * (dm[o - 1] - clim[(o - 1) % YEAR])),
    };
    const res = {};
    for (const [name, f] of Object.entries(M)) {
      const abs = Array.from({ length: H }, () => []);
      for (let o = DAYS - TEST; o + H <= DAYS; o++) { const fc = f(o); for (let h = 0; h < H; h++) abs[h].push(Math.abs(fc[h] - dm[o + h])); }
      res[name] = abs.map((a) => a.reduce((x, y) => x + y, 0) / a.length);
    }
    return { res, phi, origins: TEST - H + 1 };
  }

  const COLORS = ["#8b93a7", "#c08a2c", "#5a9b78", "#2f5bea"];
  function chart(res) {
    const names = Object.keys(res), W = 640, Ht = 240, L = 44, B = 30, T = 12, R = 12, hi = Math.max(...names.flatMap((n) => res[n])) * 1.08;
    const x = (h) => L + (h / (H - 1)) * (W - L - R), y = (v) => T + (1 - v / hi) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Mean absolute error of daily maximum temperature by days ahead">`;
    for (let i = 0; i <= 4; i++) { const v = (hi * i) / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    for (let h = 0; h < H; h++) if (h % 2 === 0 || h === H - 1) s += `<text x="${x(h)}" y="${Ht - 12}" font-size="11" text-anchor="middle" fill="#5d6170">${h + 1}</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${Ht}" font-size="11" text-anchor="middle" fill="#5d6170">days ahead</text>`;
    names.forEach((n, i) => { s += `<path d="${res[n].map((v, h) => `${h ? "L" : "M"}${x(h).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[i]}" stroke-width="${i === names.length - 1 ? 3 : 1.8}"/>`; });
    return s + `</svg><div class="row small" style="gap:14px">${names.map((n, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }
  function heat(rows) {
    const max = Math.max(1, ...rows.flatMap((r) => r.ex.month));
    return `<div class="tablewrap"><table class="pc-heat"><tr><th>Site</th>${MONTHS.map((m) => `<th>${m}</th>`).join("")}</tr>${rows.map((r) => `<tr><td class="small">${esc(r.site.id)}</td>${r.ex.month.map((v, m) => `<td class="mono" title="${v} of ${MLEN[m] * 24} hours" style="background:rgba(179,38,30,${(0.85 * v) / max});color:${v / max > 0.55 ? "#fff" : "inherit"}">${v}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  const val = (id) => parseFloat(document.getElementById(id).value);
  function run() {
    const lim = { t: val("pc-t"), rh: val("pc-rh"), dp: val("pc-dp") };
    const rows = DATA.map((site) => ({ site, ex: exceed(site, lim) })), total = YEAR * 24;
    const best = rows.reduce((a, b) => (b.ex.any < a.ex.any ? b : a));
    document.getElementById("pc-sites").innerHTML = `<div class="tablewrap"><table><tr><th>Site (invented)</th><th>Hours above ${lim.t} °C</th><th>Hours above ${lim.rh}% RH</th><th>Hours above ${lim.dp} °C dew point</th><th>Above any limit</th><th>Longest run</th></tr>${rows.map((r) => `<tr${r === best ? ' style="background:var(--good-soft)"' : ""}><td>${esc(r.site.name)}</td><td class="mono">${r.ex.t}</td><td class="mono">${r.ex.rh}</td><td class="mono">${r.ex.dp}</td><td class="mono"><b>${r.ex.any}</b> <span class="note">${((100 * r.ex.any) / total).toFixed(1)}%</span></td><td class="mono">${r.ex.longest} h</td></tr>`).join("")}</table></div>
      <p class="small">Year 2 of the synthetic series, ${total.toLocaleString("en-US")} hours per site. Fewest hours above any limit: <b>${esc(best.site.name)}</b> (${best.ex.any} h).</p>
      <div class="label" style="margin-top:12px">Hours above any limit, by month</div>${heat(rows)}`;
    const site = DATA.find((s) => s.id === document.getElementById("pc-site").value);
    const ev = evaluate(site), names = Object.keys(ev.res), base = names.filter((n) => n !== "Damped anomaly");
    const line = (h) => { const b = base.reduce((a, n) => (ev.res[n][h] < ev.res[a][h] ? n : a), base[0]); const sk = 1 - ev.res["Damped anomaly"][h] / ev.res[b][h]; return `<tr><td>${h + 1} day${h ? "s" : ""}</td>${names.map((n) => `<td class="mono"${n === b ? ' style="background:var(--accent-soft)"' : ""}>${ev.res[n][h].toFixed(2)}</td>`).join("")}<td><span class="pill ${sk > 0 ? "good" : "bad"}">${sk > 0 ? "+" : ""}${(100 * sk).toFixed(1)}% vs ${esc(b)}</span></td></tr>`; };
    document.getElementById("pc-fc").innerHTML = `<div class="card"><div class="label">Mean absolute error of daily max temperature (°C), ${esc(site.name)}</div>${chart(ev.res)}
      <div class="note">Origins: each of the last ${ev.origins} days of year 2 that leave a full 14 days to score. Every forecast uses only days before its origin; climatology and the damping factor (φ = ${ev.phi.toFixed(2)}) are fitted on year 1 only.</div></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Horizon</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}<th>Damped anomaly vs best naive baseline</th></tr>${[0, 6, 13].map(line).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pc-site").innerHTML = SITES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("");
    ["pc-t", "pc-rh", "pc-dp", "pc-site"].forEach((id) => (document.getElementById(id).onchange = run));
    document.getElementById("pc-go").onclick = run; run();
  });
})();
