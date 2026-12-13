/* Imbalance forecast backtest (demo). A synthetic year of 15-minute Nordic-style market and production data for four
   Swedish bidding zones, arranged for walk-forward testing: day-ahead, intraday and imbalance prices, system imbalance,
   wind and solar output. Each forecast version is backtested against naive baselines and the previous version, with
   error and imbalance cost per bidding zone, season and asset type. All data is generated. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const Q = 96, WARM = 28, TEST = 364, ND = WARM + TEST, WIN = 28;
  // Synthetic zone parameters. lat is used only for the sun's path; losses, icing and snow rates are invented.
  const ZONES = [
    { id: "SE1", lat: 66, wind: 90, solar: 15, price: 32, wake: 0.97, ice: 0.35, snow: true, tw: -12, ts: 13, sloss: 0.9 },
    { id: "SE2", lat: 63, wind: 140, solar: 40, price: 34, wake: 0.93, ice: 0.25, snow: true, tw: -7, ts: 15, sloss: 0.93 },
    { id: "SE3", lat: 59, wind: 110, solar: 150, price: 52, wake: 0.88, ice: 0.08, snow: false, tw: -2, ts: 17, sloss: 0.95 },
    { id: "SE4", lat: 56, wind: 70, solar: 120, price: 66, wake: 0.9, ice: 0.0, snow: false, tw: 1, ts: 18, sloss: 0.97 },
  ];
  const SEASONS = ["Winter", "Spring", "Summer", "Autumn"];
  const ASSETS = [{ id: "wind", label: "Wind" }, { id: "solar", label: "Solar" }, { id: "wbat", label: "Wind + battery" }];
  const MONTH_END = [31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
  const doyOf = (d) => (d - WARM + 365) % 365;
  const monthOf = (doy) => MONTH_END.findIndex((e) => doy < e);
  const seasonOf = (d) => { const m = monthOf(doyOf(d)); return m === 11 || m <= 1 ? 0 : m <= 4 ? 1 : m <= 7 ? 2 : 3; };
  const curve = (w) => (w < 3 || w > 25 ? 0 : w >= 12 ? 1 : (w ** 3 - 27) / (1728 - 27)); // generic turbine power curve, capacity factor

  function generate(seed) {
    const r = rng(seed), N = ND * Q, Z = ZONES.length;
    const D = ZONES.map(() => ({ windAct: new Float32Array(N), windPhys: new Float32Array(N), solAct: new Float32Array(N), solPhys: new Float32Array(N), da: new Float32Array(N), id: new Float32Array(N), imb: new Float32Array(N), sys: new Float32Array(N), ice: new Uint8Array(ND), snow: new Uint8Array(ND), temp: new Float32Array(ND) }));
    let R = 0, eR = 0; const Zl = Array(Z).fill(0), eZ = Array(Z).fill(0), pn = Array(Z).fill(0), sn = Array(Z).fill(0);
    let cR = 0; const cZ = Array(Z).fill(0), cE = Array(Z).fill(0); const phi = 0.99, pe = 0.97;
    for (let d = 0; d < ND; d++) {
      const doy = doyOf(d), sea = Math.cos((2 * Math.PI * (doy - 15)) / 365);
      cR = 0.8 * cR + 0.6 * gauss(r);
      const dec = (23.44 * Math.PI / 180) * Math.sin((2 * Math.PI * (284 + doy + 1)) / 365);
      ZONES.forEach((z, zi) => {
        const tDay = z.tw + (z.ts - z.tw) * (1 - sea) / 2 + 3 * gauss(r);
        D[zi].temp[d] = tDay;
        D[zi].ice[d] = tDay >= -10 && tDay <= 0.5 && r() < z.ice ? 1 : 0;
        D[zi].snow[d] = z.snow && tDay < -3 ? 1 : 0;
        cZ[zi] = 0.7 * cZ[zi] + 0.7 * gauss(r);
      });
      for (let s = 0; s < Q; s++) {
        const i = d * Q + s, h = (s + 0.5) / 4;
        R = phi * R + Math.sqrt(1 - phi * phi) * gauss(r); eR = pe * eR + Math.sqrt(1 - pe * pe) * gauss(r);
        let devSum = 0; const dev = [];
        ZONES.forEach((z, zi) => {
          Zl[zi] = phi * Zl[zi] + Math.sqrt(1 - phi * phi) * gauss(r); eZ[zi] = pe * eZ[zi] + Math.sqrt(1 - pe * pe) * gauss(r);
          const fc = Math.max(0, 7.5 + 1.8 * sea + 3.2 * (0.7 * R + 0.71 * Zl[zi]));
          const act = Math.max(0, fc + 1.2 * (0.6 * eR + 0.8 * eZ[zi]));
          const X = D[zi];
          X.windPhys[i] = z.wind * curve(fc);
          X.windAct[i] = z.wind * curve(act) * z.wake * (X.ice[d] ? 0.45 : 1);
          const lat = z.lat * Math.PI / 180, ha = (15 * (h - 12)) * Math.PI / 180;
          const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha);
          const clear = sinEl > 0 ? 0.82 * sinEl ** 1.15 : 0;
          const cloudF = Math.min(1, Math.max(0, 0.55 + 0.12 * sea + 0.22 * (0.6 * cR + 0.8 * cZ[zi])));
          cE[zi] = 0.97 * cE[zi] + 0.243 * 0.18 * gauss(r);
          const cloudA = Math.min(1, Math.max(0, cloudF + cE[zi] + 0.05 * gauss(r)));
          X.solPhys[i] = z.solar * clear * (1 - 0.72 * cloudF);
          X.solAct[i] = z.solar * clear * (1 - 0.72 * cloudA) * z.sloss * (X.snow[d] ? 0.25 : 1);
          pn[zi] = 0.95 * pn[zi] + 0.31 * 6 * gauss(r);
          const shape = Math.exp(-(((h - 8) / 2) ** 2)) + Math.exp(-(((h - 18) / 2.5) ** 2));
          X.da[i] = Math.max(-5, z.price * (1 + 0.18 * shape) + 10 * sea - 18 * curve(fc) + pn[zi]);
          dev.push(X.windAct[i] - z.wind * curve(fc) * z.wake + X.solAct[i] - X.solPhys[i] * z.sloss); devSum += dev[zi];
        });
        ZONES.forEach((z, zi) => {
          const X = D[zi]; sn[zi] = 0.9 * sn[zi] + 0.436 * 25 * gauss(r);
          X.sys[i] = -(0.5 * devSum + dev[zi]) + sn[zi];               // MW, positive = system short
          X.imb[i] = X.da[i] + 0.12 * X.sys[i] + 3 * gauss(r);         // single imbalance price, simplified
          X.id[i] = X.da[i] + 0.55 * (X.imb[i] - X.da[i]) + 2 * gauss(r);
        });
      }
    }
    return D;
  }

  // Walk-forward recalibration factors: refit every 7 test days on the 28 days that end two days before delivery.
  // "Risk" days come from the temperature forecast alone: the icing band for wind, hard frost (snow on panels) for solar.
  const risky = (key, t) => (key === "wind" ? t >= -10 && t <= 0.5 : t < -3);
  const ratio = (a, f) => (f > 1 ? Math.min(1.5, Math.max(0.3, a / f)) : 1);
  function refit(D, key) {
    const W = Math.ceil(TEST / 7), pooled = [], zone = ZONES.map(() => []), zoneSplit = ZONES.map(() => []);
    for (let w = 0; w < W; w++) {
      const d0 = WARM + 7 * w; let pa = 0, pf = 0;
      ZONES.forEach((z, zi) => {
        const t = { a: 0, f: 0, ra: 0, rf: 0, rn: 0, oa: 0, of: 0 };
        for (let d = d0 - WIN - 1; d <= d0 - 2; d++) { let a = 0, f = 0; for (let s = 0; s < Q; s++) { a += D[zi][key + "Act"][d * Q + s]; f += D[zi][key + "Phys"][d * Q + s]; }
          t.a += a; t.f += f; if (risky(key, D[zi].temp[d])) { t.ra += a; t.rf += f; t.rn++; } else { t.oa += a; t.of += f; } }
        const all = ratio(t.a, t.f);
        zone[zi].push(all); zoneSplit[zi].push({ risk: t.rn >= 3 ? ratio(t.ra, t.rf) : all, other: t.rn <= WIN - 3 ? ratio(t.oa, t.of) : all });
        pa += t.a; pf += t.f; });
      pooled.push(ratio(pa, pf));
    }
    return { pooled, zone, zoneSplit };
  }

  const MODELS = [
    { id: "d2", label: "Naive: same quarter-hour, D-2", naive: true },
    { id: "p7", label: "Naive: 7-day profile", naive: true },
    { id: "v1", label: "v1: weather forecast + power curve" },
    { id: "v2", label: "v2: + pooled weekly recalibration" },
    { id: "v3", label: "v3: per-zone recalibration, icing and frost days apart" },
  ];
  function forecast(m, D, K, zi, key, d, s) {
    const X = D[zi], i = d * Q + s;
    if (m === "d2") return X[key + "Act"][(d - 2) * Q + s];
    if (m === "p7") { let t = 0; for (let k = 2; k <= 8; k++) t += X[key + "Act"][(d - k) * Q + s]; return t / 7; }
    const phys = X[key + "Phys"][i]; if (m === "v1") return phys;
    const w = Math.floor((d - WARM) / 7);
    if (m === "v2") return phys * K[key].pooled[w];
    const k = K[key].zoneSplit[zi][w]; return phys * (risky(key, X.temp[d]) ? k.risk : k.other);
  }

  function backtest(D) {
    const K = { wind: refit(D, "wind"), sol: refit(D, "sol") };
    const res = {};
    for (const m of MODELS) {
      res[m.id] = {};
      for (const a of ASSETS) {
        res[m.id][a.id] = ZONES.map((z, zi) => {
          const key = a.id === "solar" ? "sol" : "wind", cap = a.id === "solar" ? z.solar : z.wind;
          const P = 0.25 * cap, E = 0.25 * cap; let soc = E / 2; // battery: 25% of wind capacity, one hour
          const cells = SEASONS.map(() => ({ abs: 0, cost: 0, n: 0, mwh: 0 }));
          for (let d = WARM; d < ND; d++) {
            const c = cells[seasonOf(d)];
            for (let s = 0; s < Q; s++) {
              const i = d * Q + s, X = D[zi];
              const pos = forecast(m.id, D, K, zi, key, d, s), act = X[key + "Act"][i];
              let dev = act - pos;
              if (a.id === "wbat") {
                if (dev > 0) { const ch = Math.min(dev, P, (E - soc) / (0.25 * 0.9)); soc += ch * 0.25 * 0.9; dev -= ch; }
                else if (dev < 0) { const dc = Math.min(-dev, P, soc / 0.25); soc -= dc * 0.25; dev += dc; }
              }
              c.abs += Math.abs(dev); c.cost += Math.max(0, (X.da[i] - X.imb[i]) * dev) * 0.25; c.n++; c.mwh += act * 0.25; // pays the spread only when it adds to the system imbalance
            }
          }
          return { cap, cells };
        });
      }
    }
    return { res, K };
  }

  let DATA = null, BT = null;
  const fmtK = (v) => (v / 1000).toFixed(1);
  const val = (cell, cap, metric) => (metric === "cost" ? cell.cost : (100 * cell.abs) / cell.n / cap);
  const total = (zr, metric) => { const c = zr.cells.reduce((a, x) => ({ abs: a.abs + x.abs, cost: a.cost + x.cost, n: a.n + x.n }), { abs: 0, cost: 0, n: 0 }); return val(c, zr.cap, metric); };

  function render() {
    const [cand, prev] = document.getElementById("ex-cand").value.split("-");
    const metric = document.getElementById("ex-metric").value, tol = +document.getElementById("ex-tol").value, mat = +document.getElementById("ex-mat").value;
    document.getElementById("ex-tol-v").textContent = tol; document.getElementById("ex-mat-v").textContent = mat.toFixed(1);
    const R = BT.res, unit = metric === "cost" ? "kEUR" : "% of capacity";
    const fmt = (v) => (metric === "cost" ? fmtK(v) : v.toFixed(2));
    const cells = [];
    for (const a of ASSETS) ZONES.forEach((z, zi) => SEASONS.forEach((sn, si) => {
      const cap = R.v1[a.id][zi].cap, g = (m) => R[m][a.id][zi].cells[si];
      const p = val(g(prev), cap, metric), c = val(g(cand), cap, metric);
      const naive = Math.min(val(g("d2"), cap, metric), val(g("p7"), cap, metric));
      const small = (g(prev).abs * 0.25) / 1000 < mat; // GWh of imbalance in the cell
      const worse = c > p + (tol / 100) * Math.abs(p), loseNaive = c > naive;
      cells.push({ a, z, zi, si, sn, p, c, naive, small, worse, loseNaive, ch: p ? (c - p) / Math.abs(p) : 0, fail: !small && (worse || loseNaive) });
    }));
    const judged = cells.filter((x) => !x.small), fails = judged.filter((x) => x.fail);
    const sumOf = (m) => ASSETS.reduce((t, a) => t + ZONES.reduce((u, z, zi) => u + R[m][a.id][zi].cells.reduce((v, c) => v + c.cost, 0), 0), 0);
    const totP = sumOf(prev), totC = sumOf(cand);
    const worst = judged.slice().sort((x, y) => y.ch - x.ch)[0];
    document.getElementById("ex-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Total imbalance cost, all cells</div><div class="stat">${fmtK(totC)} <small>kEUR vs ${fmtK(totP)} for ${prev}</small></div><div class="note">${totC < totP ? `${(100 * (1 - totC / totP)).toFixed(1)}% lower on average` : `${(100 * (totC / totP - 1)).toFixed(1)}% higher on average`}.</div></div>
      <div class="card"><div class="label">Cells where ${cand} fails the gate</div><div class="stat" style="color:${fails.length ? "var(--bad)" : "var(--good)"}">${fails.length} <small>of ${judged.length} judged</small></div><div class="note">${cells.length - judged.length} cells below the materiality limit are not judged.</div></div>
      <div class="card"><div class="label">Release decision</div><div class="stat">${fails.length ? '<span class="pill bad" style="font-size:20px">hold</span>' : '<span class="pill good" style="font-size:20px">ship</span>'}</div><div class="note">${worst ? `Worst cell: ${worst.a.label}, ${worst.z.id}, ${worst.sn.toLowerCase()} (${worst.ch > 0 ? "+" : ""}${(100 * worst.ch).toFixed(1)}% ${metric === "cost" ? "cost" : "error"}).` : ""}</div></div></div>`;
    const color = (x) => x.small ? "background:#f2f1ec;color:#8b93a7" : x.fail ? "background:var(--bad-soft)" : x.ch < -0.02 ? "background:var(--good-soft)" : "";
    document.getElementById("ex-heat").innerHTML = `<div class="grid3">${ASSETS.map((a) => `<div class="card" style="padding:12px"><div class="label">${a.label}: ${cand} vs ${prev}</div><table class="ex-h"><tr><th></th>${SEASONS.map((s) => `<th>${s.slice(0, 3)}</th>`).join("")}</tr>${ZONES.map((z, zi) => `<tr><th>${z.id}</th>${SEASONS.map((s, si) => { const x = cells.find((c) => c.a === a && c.zi === zi && c.si === si); return `<td class="mono" style="${color(x)}" title="${esc(`${prev} ${fmt(x.p)} · ${cand} ${fmt(x.c)} · best naive ${fmt(x.naive)} ${unit}`)}">${x.small ? "n/a" : (x.ch > 0 ? "+" : "") + (100 * x.ch).toFixed(0) + "%"}${!x.small && x.loseNaive ? "*" : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>`).join("")}</div>
      <div class="note small" style="margin-top:6px">Change in ${metric === "cost" ? "imbalance cost" : "mean absolute imbalance"} against ${prev}. Red: worse by more than ${tol}% or (*) worse than the best naive baseline. Grey: the previous version's cost in that cell is under ${mat.toFixed(1)} kEUR, too small to judge.</div>`;
    document.getElementById("ex-fail").innerHTML = fails.length ? `<div class="label">Why ${cand} is held</div>${fails.map((x) => `<div class="small"><span class="pill bad">fail</span> ${x.a.label}, ${x.z.id}, ${x.sn.toLowerCase()}: ${prev} ${fmt(x.p)}, ${cand} ${fmt(x.c)}, best naive ${fmt(x.naive)} ${unit}${x.worse ? ` (${(100 * x.ch).toFixed(1)}% worse than ${prev})` : ""}${x.loseNaive ? " (loses to a naive baseline)" : ""}</div>`).join("")}` : `<div class="small"><span class="pill good">pass</span> ${cand} is within ${tol}% of ${prev} and beats both naive baselines in every judged cell.</div>`;
    const asset = document.getElementById("ex-asset").value, A = ASSETS.find((a) => a.id === asset);
    document.getElementById("ex-table").innerHTML = `<div class="tablewrap"><table><tr><th>${A.label}: ${metric === "cost" ? "imbalance cost, kEUR, full test year" : "mean absolute imbalance, % of capacity"}</th>${ZONES.map((z) => `<th>${z.id}</th>`).join("")}<th>All zones</th></tr>${MODELS.map((m) => {
      const vs = ZONES.map((z, zi) => total(R[m.id][asset][zi], metric));
      const all = metric === "cost" ? vs.reduce((a, b) => a + b, 0) : ZONES.reduce((t, z, zi) => t + vs[zi] * R[m.id][asset][zi].cap, 0) / ZONES.reduce((t, z, zi) => t + R[m.id][asset][zi].cap, 0);
      return `<tr${m.id === cand ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(m.label)}${m.naive ? ' <span class="pill info">baseline</span>' : ""}</td>${vs.map((v) => `<td class="mono">${fmt(v)}</td>`).join("")}<td class="mono"><b>${fmt(all)}</b></td></tr>`; }).join("")}</table></div>`;
  }

  function sample() {
    const zi = 2, d = WARM + 40, X = DATA[zi];
    const rows = []; for (let s = 32; s < 40; s++) { const i = d * Q + s, hh = String(Math.floor(s / 4)).padStart(2, "0") + ":" + String((s % 4) * 15).padStart(2, "0");
      rows.push(`<tr><td class="mono">${hh}</td>${[X.da[i], X.id[i], X.imb[i], X.sys[i], X.windPhys[i], X.windAct[i], X.solAct[i]].map((v) => `<td class="mono">${v.toFixed(1)}</td>`).join("")}</tr>`); }
    document.getElementById("ex-data").innerHTML = `<div class="tablewrap"><table><tr><th>SE3, day ${d - WARM + 1}</th><th>Day-ahead EUR/MWh</th><th>Intraday EUR/MWh</th><th>Imbalance EUR/MWh</th><th>System imbalance MW (+ short)</th><th>Wind forecast MW (v1)</th><th>Wind actual MW</th><th>Solar actual MW</th></tr>${rows.join("")}</table></div>
      <div class="note small" style="margin-top:6px">${ND} days x 96 quarter-hours x 4 zones. The first ${WARM} days are history only. Every model version is refitted each 7 days on the ${WIN} days that end two days before delivery (the data a day-ahead bid can see) and scored only on the following week, across ${TEST} test days.</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    DATA = generate(20261213); BT = backtest(DATA); sample();
    ["ex-cand", "ex-metric", "ex-tol", "ex-mat", "ex-asset"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
