/* Fertiliser advice backtest (demo). Replays three synthetic seasons on six invented fields day by day. Each morning a
   nitrogen recommendation sees only what a soil station, weather feed and satellite would have reported up to the
   previous day, plus that morning's 3-day rain forecast. Its plan and the farm's recorded plan run through the same
   simple soil and crop model, and are compared on rate, timing, yield, residual nitrogen and money. A look-ahead test
   reruns the advice with the weather after a cut day replaced. All data and model constants are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const ND = 140, MON = ["Apr", "May", "Jun", "Jul", "Aug"], ML = [30, 31, 30, 31, 31];
  const dateOf = (d) => { let m = 0; while (d >= ML[m]) { d -= ML[m]; m++; } return `${d + 1} ${MON[m]}`; };
  const r5 = (x) => Math.round(x / 5) * 5, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Invented crop constants: N the crop takes up at full yield (kg/ha), yield potential (t/ha), thermal time to maturity (°C days, base 0).
  const CROPS = { barley: { label: "Spring barley", Nreq: 115, Ymax: 7.0, TT: 1450 }, wheat: { label: "Spring wheat", Nreq: 140, Ymax: 6.4, TT: 1600 }, rape: { label: "Spring oilseed rape", Nreq: 130, Ymax: 3.2, TT: 1500 } };
  const SOILS = { sandy: { label: "sandy loam", Wmax: 60, leach: 1.3 }, clay: { label: "clay loam", Wmax: 110, leach: 0.6 } };
  const FIELDS = [
    { id: "F1", name: "Brackfold 2", crop: "barley", soil: "sandy", plan: [[2, 50], [34, 40], [58, 20]] },
    { id: "F2", name: "Hensmoor 5", crop: "wheat", soil: "clay", plan: [[3, 60], [36, 50], [62, 30]] },
    { id: "F3", name: "Tallow Rise", crop: "rape", soil: "sandy", plan: [[2, 70], [30, 50]] },
    { id: "F4", name: "Quarry Strip", crop: "barley", soil: "clay", plan: [[2, 40], [35, 50]] },
    { id: "F5", name: "Oxlease 1", crop: "wheat", soil: "sandy", plan: [[3, 50], [33, 50], [55, 30]] },
    { id: "F6", name: "Mill Ground", crop: "rape", soil: "clay", plan: [[2, 60], [32, 50]] },
  ];
  const SEASONS = [{ id: 1, label: "Season 1: average", pr: 0.32, amt: 5.5 }, { id: 2, label: "Season 2: dry May and June", pr: 0.3, amt: 5, dry: [28, 82] }, { id: 3, label: "Season 3: wet, heavy storms", pr: 0.36, amt: 6, storm: true }];

  function weather(S, seed) {
    const r = rng(seed), T = [], R = [], FC = []; let e = 0;
    for (let d = 0; d < ND; d++) {
      e = 0.7 * e + 1.6 * gauss(r);
      T.push(+(6 + 11 * Math.sin((Math.PI * Math.min(d, 110)) / 220) + e).toFixed(1));
      const p = S.dry && d >= S.dry[0] && d <= S.dry[1] ? 0.06 : S.pr;
      let rain = r() < p ? S.amt * -Math.log(r() + 1e-9) : 0;
      if (S.storm && r() < 0.025) rain += 25 + 20 * r();
      R.push(+rain.toFixed(1));
    }
    // 3-day rain forecast issued each morning: the true total with multiplicative error, some misses and false alarms.
    for (let d = 0; d < ND; d++) { const tr = R[d] + (R[d + 1] || 0) + (R[d + 2] || 0); const u = r(); FC.push(+(u < 0.2 ? 0 : u > 0.9 ? tr + 6 * r() : tr * Math.exp(0.5 * gauss(r))).toFixed(1)); }
    return { T, R, FC };
  }
  const target = (C, tt) => C.Nreq / (1 + Math.exp(-(tt - 0.42 * C.TT) / (0.1 * C.TT)));

  // Soil and crop model shared by both plans. decide(t, obs) returns kg N/ha to apply on the morning of day t.
  function simulate(F, W, noise, decide) {
    const C = CROPS[F.crop], So = SOILS[F.soil];
    const st = { A: F.A0, U: 0, W: 0.7 * So.Wmax, TT: 0, up: 0, wsS: 0, wsN: 0, nsS: 0, nsN: 0, leached: 0, done: false };
    const obs = { N: [], moist: [], soilT: [], rain: [], ndvi: [], T: [] }, A = [], apps = [];
    let soilT = W.T[0];
    for (let t = 0; t < ND; t++) {
      if (!st.done) { const k = decide(t, obs, apps); if (k > 0) { apps.push([t, k]); st.U += k; } }
      const rain = W.R[t], T = W.T[t];
      st.W += rain; const drain = Math.max(0, st.W - So.Wmax); st.W = Math.min(st.W, So.Wmax); st.W -= Math.min(st.W, 0.12 * Math.max(T, 0) + 0.5);
      const m = st.W / So.Wmax, kd = rain >= 5 ? 0.3 : rain >= 2 ? 0.12 : m > 0.55 ? 0.04 : 0.005;
      const dis = st.U * kd; st.U -= dis; st.A += dis + (0.2 * Math.max(T, 0)) / 12;
      if (drain > 0) { const L = st.A * Math.min(0.5, (So.leach * drain) / So.Wmax); st.A -= L; st.leached += L; }
      if (!st.done) {
        st.TT += Math.max(0, T); const ws = Math.min(1, m / 0.35);
        const u = Math.min(Math.max(0, target(C, st.TT) - st.up) * 0.25 * ws, st.A * 0.4); st.A -= u; st.up += u;
        if (st.TT > 0.25 * C.TT && st.TT < 0.8 * C.TT) { st.wsS += ws; st.wsN++; }
        if (st.TT > 0.3 * C.TT && st.TT < 0.7 * C.TT) { st.nsS += Math.min(1, st.up / target(C, st.TT)); st.nsN++; } // N sufficiency during stem extension
        if (st.TT >= C.TT) { st.done = true; st.harvest = t; }
      }
      soilT = 0.7 * soilT + 0.3 * T;
      obs.N.push(+Math.max(0, st.A + noise[t]).toFixed(1)); obs.moist.push(Math.round(100 * m)); obs.soilT.push(+soilT.toFixed(1)); obs.rain.push(rain); obs.T.push(T);
      obs.ndvi.push(t % 5 === 4 && noise[t] > -3 ? +(0.18 + 0.7 * Math.min(1, st.up / C.Nreq) * Math.min(1, st.TT / (0.5 * C.TT))).toFixed(2) : null);
      A.push(st.A);
    }
    const wsm = st.wsN ? st.wsS / st.wsN : 1, nsm = st.nsN ? st.nsS / st.nsN : 1, f = Math.min(1, (1 - Math.exp(-3 * st.up / C.Nreq)) / (1 - Math.exp(-3)));
    return { apps, A, obs, yield: +(C.Ymax * Math.pow(wsm, 0.6) * f * (0.4 + 0.6 * nsm)).toFixed(2), ns: +nsm.toFixed(3), residual: +(st.A + st.U).toFixed(1), leached: +st.leached.toFixed(1), uptake: +st.up.toFixed(1), harvest: st.harvest === undefined ? ND - 1 : st.harvest, total: apps.reduce((s, a) => s + a[1], 0) };
  }

  // The recommendation being backtested. It gets copies of the observations up to yesterday and today's forecast only.
  function makeAdvice(F, fc) {
    const C = CROPS[F.crop];
    return (t, obs, apps) => {
      if (obs.N.length !== t) throw new Error("observation window is not 'up to yesterday'");
      if (t < 2) return 0;
      const N = obs.N[t - 1], moist = obs.moist[t - 1];
      if (t === 2) { const k = r5(0.35 * C.Nreq - N); return k >= 20 ? Math.min(k, 60) : 0; }
      let tt = 0; for (let i = 0; i < t; i++) tt += Math.max(0, obs.T[i]);
      if (tt < 0.2 * C.TT || tt > 0.6 * C.TT) return 0;
      const last = apps.length ? apps[apps.length - 1][0] : -99; if (t - last < 10) return 0;
      const avgT = obs.T.slice(t - 7, t).reduce((a, b) => a + Math.max(0, b), 0) / 7;
      const demand = target(C, tt + 21 * avgT) - target(C, tt);
      let pending = 0; for (const [d, k] of apps) { if (t - d > 28) continue; const rs = obs.rain.slice(d, t).reduce((a, b) => a + b, 0); pending += k * (rs < 10 ? 0.8 : 0.25); }
      const need = demand + 10 - N - pending;
      if (need < 20) return 0;
      if (fc[t] < 4 && moist <= 55 && N > 12) return 0; // wait until the fertiliser can dissolve
      return clamp(r5(need), 20, 70);
    };
  }
  const farmPlan = (F) => (t) => { const p = F.plan.find((x) => x[0] === t); return p ? p[1] : 0; };

  function runAll() {
    const out = [];
    SEASONS.forEach((S) => FIELDS.forEach((F0, fi) => {
      const W = weather(S, 1000 * S.id + 7), r = rng(100 * S.id + fi + 1), F = { ...F0, A0: Math.round(15 + 25 * r()) };
      const noise = Array.from({ length: ND }, () => 2.5 * gauss(r));
      const farm = simulate(F, W, noise, farmPlan(F)), adv = simulate(F, W, noise, makeAdvice(F, W.FC));
      out.push({ S, F, W, noise, farm, adv });
    }));
    return out;
  }
  // Look-ahead test: for 3 cut days per field-season, replace all weather after the cut and rerun; earlier decisions must not change.
  function lookAhead(rows) {
    let runs = 0, changed = 0;
    for (const x of rows) for (const cut of [25, 45, 65]) {
      const r = rng(cut * 31 + x.S.id * 7 + +x.F.id.slice(1)), W2 = { T: x.W.T.slice(), R: x.W.R.slice(), FC: x.W.FC.slice() };
      for (let d = cut + 1; d < ND; d++) { W2.T[d] = +(W2.T[d] + 4 * gauss(r)).toFixed(1); W2.R[d] = r() < 0.4 ? +(15 * r()).toFixed(1) : 0; }
      for (let d = cut + 1; d < ND; d++) W2.FC[d] = +(20 * r()).toFixed(1); // forecasts issued on or before the cut day stay as issued
      const a2 = simulate(x.F, W2, x.noise, makeAdvice(x.F, W2.FC)).apps.filter((a) => a[0] <= cut), a1 = x.adv.apps.filter((a) => a[0] <= cut);
      runs++; if (JSON.stringify(a1) !== JSON.stringify(a2)) changed++;
    }
    return { runs, changed };
  }
  function metrics(x, pN, pC, pO) {
    const pG = x.F.crop === "rape" ? pO : pC;
    const timing = x.farm.apps.map(([d]) => Math.min(...x.adv.apps.map(([e]) => Math.abs(e - d)), 99));
    const money = (x.farm.total - x.adv.total) * pN + (x.adv.yield - x.farm.yield) * pG;
    return { rateErr: x.adv.total - x.farm.total, timing: timing.reduce((a, b) => a + b, 0) / timing.length, dY: +(x.adv.yield - x.farm.yield).toFixed(2), dRes: +(x.adv.residual - x.farm.residual).toFixed(1), money, costYield: x.adv.yield < x.farm.yield - 0.1 };
  }

  function chart(x) {
    const W = 680, H = 250, L = 40, Rr = 12, T = 12, B = 30, maxN = Math.max(...x.farm.A, ...x.adv.A, 60) * 1.1, maxR = 50;
    const px = (d) => L + (d / (ND - 1)) * (W - L - Rr), py = (v) => T + (1 - v / maxN) * (H - T - B), pr = (v) => H - B - (Math.min(v, maxR) / maxR) * 60;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Available nitrogen under both plans">`;
    for (let i = 0; i <= 4; i++) { const v = (maxN * i) / 4; s += `<line x1="${L}" x2="${W - Rr}" y1="${py(v)}" y2="${py(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${py(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    for (let m = 0, d = 0; m < 5; d += ML[m], m++) s += `<text x="${px(d)}" y="${H - 10}" font-size="10" fill="#5d6170">1 ${MON[m]}</text>`;
    x.W.R.forEach((v, d) => { if (v > 0) s += `<rect x="${px(d) - 1.5}" y="${pr(v)}" width="3" height="${H - B - pr(v)}" fill="#9fb4f5" opacity=".7"><title>${dateOf(d)}: ${v} mm</title></rect>`; });
    const line = (a, c, w) => `<path d="${a.map((v, d) => `${d ? "L" : "M"}${px(d).toFixed(1)},${py(v).toFixed(1)}`).join("")}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
    s += line(x.farm.A, "#c08a2c", 1.8) + line(x.adv.A, "#1f7a4d", 2.4);
    x.farm.apps.forEach(([d, k]) => (s += `<path d="M${px(d)},${T + 4} l-5,-8 h10z" fill="#c08a2c"><title>Farm: ${k} kg N/ha on ${dateOf(d)}</title></path><text x="${px(d) + 7}" y="${T + 2}" font-size="10" fill="#c08a2c">${k}</text>`));
    x.adv.apps.forEach(([d, k]) => (s += `<circle cx="${px(d)}" cy="${T + 18}" r="5" fill="#1f7a4d"><title>Advice: ${k} kg N/ha on ${dateOf(d)}</title></circle><text x="${px(d) + 7}" y="${T + 22}" font-size="10" fill="#1f7a4d">${k}</text>`));
    s += `<line x1="${px(x.farm.harvest)}" x2="${px(x.farm.harvest)}" y1="${T}" y2="${H - B}" stroke="#5d6170" stroke-dasharray="3 3"/><text x="${px(x.farm.harvest) - 4}" y="${H - B - 4}" font-size="10" text-anchor="end" fill="#5d6170">maturity</text>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;height:3px;background:#c08a2c;vertical-align:middle"></span> available N, farm plan (▼ applications)</span><span><span style="display:inline-block;width:14px;height:3px;background:#1f7a4d;vertical-align:middle"></span> available N, advice (● applications)</span><span><span style="display:inline-block;width:8px;height:10px;background:#9fb4f5;vertical-align:middle"></span> rain, mm</span></div>`;
  }

  let ROWS = null, LA = null, season = 1, pick = 0;
  function render() {
    const pN = +document.getElementById("pt-pn").value || 0, pC = +document.getElementById("pt-pc").value || 0, pO = +document.getElementById("pt-po").value || 0;
    document.getElementById("pt-seasons").innerHTML = SEASONS.map((S, i) => `<button class="${i === season ? "on" : ""}" data-s="${i}">${esc(S.label)}</button>`).join("") + `<button class="${season === -1 ? "on" : ""}" data-s="-1">All 18 field-seasons</button>`;
    document.querySelectorAll("#pt-seasons button").forEach((b) => (b.onclick = () => { season = +b.dataset.s; pick = 0; render(); }));
    const rows = ROWS.filter((x) => season === -1 || x.S === SEASONS[season]), M = rows.map((x) => metrics(x, pN, pC, pO));
    const n = rows.length, avg = (f) => M.reduce((a, m) => a + f(m), 0) / n, cost = M.filter((m) => m.costYield).length;
    document.getElementById("pt-stats").innerHTML = `
      <div class="card"><div class="label">Nitrogen, advice vs farm</div><div class="stat">${avg((m) => m.rateErr) > 0 ? "+" : ""}${avg((m) => m.rateErr).toFixed(0)} <small>kg N/ha on average</small></div><div class="note">Mean timing gap ${avg((m) => m.timing).toFixed(1)} days from each farm application to the nearest advised one.</div></div>
      <div class="card"><div class="label">Money, advice vs farm</div><div class="stat" style="color:${avg((m) => m.money) >= 0 ? "var(--good)" : "var(--bad)"}">€${avg((m) => m.money).toFixed(0)} <small>per ha</small></div><div class="note">Fertiliser saved plus yield change, at the prices above. Residual N at harvest ${avg((m) => m.dRes) > 0 ? "+" : ""}${avg((m) => m.dRes).toFixed(1)} kg/ha.</div></div>
      <div class="card"><div class="label">Advice would have cost yield</div><div class="stat" style="color:${cost ? "var(--bad)" : "var(--good)"}">${cost}/${n} <small>field-seasons</small></div><div class="note">Yield more than 0.1 t/ha below the farm plan. Look-ahead test: ${LA.changed} of ${LA.runs} reruns changed an earlier decision.</div></div>`;
    const ap = (a) => a.map(([d, k]) => `${k} on ${dateOf(d)}`).join("<br>") || "none";
    document.getElementById("pt-table").innerHTML = `<table><tr><th>Field</th><th>Farm applied (kg N/ha)</th><th>Advice</th><th>Rate</th><th>Timing</th><th>Yield t/ha<br>farm → advice</th><th>Residual N<br>farm → advice</th><th>€/ha</th></tr>${rows.map((x, i) => { const m = M[i]; return `<tr style="cursor:pointer;${i === pick ? "background:var(--accent-soft)" : ""}" data-i="${i}">
      <td><b>${esc(x.F.name)}</b><div class="note small">${esc(CROPS[x.F.crop].label)} · ${SOILS[x.F.soil].label}${season === -1 ? " · season " + x.S.id : ""}</div></td><td class="small">${ap(x.farm.apps)}</td><td class="small">${ap(x.adv.apps)}</td>
      <td class="mono">${m.rateErr > 0 ? "+" : ""}${m.rateErr}</td><td class="mono">${m.timing.toFixed(1)} d</td>
      <td class="mono">${x.farm.yield.toFixed(2)} → ${x.adv.yield.toFixed(2)} ${m.costYield ? '<span class="pill bad">cost yield</span>' : ""}</td><td class="mono">${x.farm.residual.toFixed(0)} → ${x.adv.residual.toFixed(0)}</td>
      <td class="mono" style="color:${m.money >= 0 ? "var(--good)" : "var(--bad)"}">${m.money >= 0 ? "+" : ""}${m.money.toFixed(0)}</td></tr>`; }).join("")}</table>`;
    document.querySelectorAll("#pt-table tr[data-i]").forEach((tr) => (tr.onclick = () => { pick = +tr.dataset.i; render(); }));
    const x = rows[pick], m = M[pick];
    document.getElementById("pt-chart").innerHTML = `<div class="label">${esc(x.F.name)}, ${esc(x.S.label.toLowerCase())}: available nitrogen in the soil (kg/ha) under each plan</div>${chart(x)}
      <div class="note small" style="margin-top:6px">Farm plan: ${x.farm.total} kg N/ha, uptake ${x.farm.uptake}, leached ${x.farm.leached}, yield ${x.farm.yield} t/ha. Advice: ${x.adv.total} kg N/ha, uptake ${x.adv.uptake}, leached ${x.adv.leached}, yield ${x.adv.yield} t/ha.${m.costYield ? " The advice cost yield here: open the day-by-day log to see what it saw." : ""}</div>`;
    const o = x.adv.obs, nd = (d) => { for (let i = d - 1; i >= 0; i--) if (o.ndvi[i] !== null) return o.ndvi[i]; return "-"; };
    document.getElementById("pt-log").textContent = ["morning  avail.N  moist%  rain mm  NDVI  fc3 mm  advice", "         (station readings, rain and latest NDVI up to yesterday; 3-day forecast issued today)", ...o.N.map((v, d) => { const a = x.adv.apps.find((q) => q[0] === d); return d <= x.adv.harvest && (a || d % 7 === 0) ? `${dateOf(d).padEnd(8)} ${String(d ? o.N[d - 1] : "-").padStart(7)}  ${String(d ? o.moist[d - 1] : "-").padStart(6)}  ${String(d ? o.rain[d - 1] : "-").padStart(7)}  ${String(nd(d)).padStart(4)}  ${String(x.W.FC[d]).padStart(6)}  ${a ? "APPLY " + a[1] + " kg N/ha" : ""}` : null; }).filter(Boolean)].join("\n");
  }
  window.addEventListener("DOMContentLoaded", () => {
    ROWS = runAll(); LA = lookAhead(ROWS);
    pick = Math.max(0, ROWS.filter((x) => x.S === SEASONS[season]).findIndex((x) => metrics(x, 1, 1, 1).costYield));
    ["pt-pn", "pt-pc", "pt-po"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
