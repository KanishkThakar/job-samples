/* Battery revenue attribution report (demo). A synthetic 30-day month of hourly day-ahead, intraday, FCR and aFRR prices
   and aFRR activations for two invented battery assets. The realised schedule comes from a two-stage process (day-ahead
   bids on forecasts, then an intraday re-plan); a perfect-hindsight optimum and a simple rule-based schedule are rebuilt
   under the same power, energy, efficiency and reserve headroom limits. Revenue is attributed per market, net of a
   degradation cost, and the gap to the optimum is split into forecast error, rejected bids and the two-stage structure.
   All prices, assets and limits are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 30, ETA = 0.95, FEE = 1.5, SHADE = 0.85, STEPS = [-8, -6, -4, -2, 0, 2, 4, 6, 8];
  const ASSETS = [
    { id: "A", name: "Asset A: 20 MW / 40 MWh standalone", P: 20, E: 40, seed: 11 },
    { id: "B", name: "Asset B: 30 MW / 45 MWh standalone", P: 30, E: 45, seed: 23 },
  ];
  const MKT = [["da", "Day-ahead"], ["id", "Intraday"], ["fcr", "FCR capacity"], ["afrrC", "aFRR up capacity"], ["afrrA", "aFRR activation energy"]];

  function market(seed) {
    const r = rng(seed), H = DAYS * 24, m = { da: [], id: [], fcr: [], afrr: [], act: [], actP: [], fda: [], ffcr: [], fafrr: [], fid: [] };
    let lvl = 0, f1 = 0, f2 = 0;
    for (let d = 0; d < DAYS; d++) {
      lvl = 0.75 * lvl + 9 * gauss(r); const sun = r(), wk = d % 7 >= 5 ? -12 : 0, bias = 6 * gauss(r);
      for (let h = 0; h < 24; h++) {
        const shape = (h >= 1 && h <= 5 ? -25 : 0) + (h >= 7 && h <= 9 ? 22 : 0) + (h >= 17 && h <= 20 ? 40 : 0) + (h >= 11 && h <= 14 ? -30 * sun : 0);
        const spike = (h >= 7 && h <= 9) || (h >= 17 && h <= 20) ? (r() < 0.035 ? 140 + 260 * r() : 0) : 0;
        const base = 78 + lvl + wk + shape + 7 * gauss(r), da = +(base + spike).toFixed(2);
        m.da.push(da); m.fda.push(+(base + bias + 8 * gauss(r) + (r() < 0.3 ? spike : 0)).toFixed(2));
        const id = +(da + 7 * gauss(r) + (r() < 0.04 ? 50 * gauss(r) : 0)).toFixed(2); m.id.push(id); m.fid.push(+(id + 10 * gauss(r)).toFixed(2));
        f1 = 0.8 * f1 + 2.5 * gauss(r); f2 = 0.8 * f2 + 3 * gauss(r);
        const fcr = +Math.max(1, 14 + (h <= 5 ? 5 : 0) + f1).toFixed(2), afrr = +Math.max(1, 11 + (h >= 17 && h <= 20 ? 8 : 0) + f2).toFixed(2);
        m.fcr.push(fcr); m.afrr.push(afrr); m.ffcr.push(+(fcr * (1 + 0.15 * gauss(r))).toFixed(2)); m.fafrr.push(+(afrr * (1 + 0.2 * gauss(r))).toFixed(2));
        const u = r(); m.act.push(u < 0.55 ? 0 : u < 0.8 ? 1 : u < 0.95 ? 2 : 3); m.actP.push(+(Math.max(da, id) + 20 + 10 * gauss(r)).toFixed(2));
      }
    }
    return m;
  }

  // One day of dynamic programming over state of charge, in units of P/8 MWh. opts(t) lists actions with SoC change ds,
  // a feasibility test on the starting state, and a value. The day must end where it started (half full).
  function dp(N, S0, opts) {
    const V = Array.from({ length: 25 }, () => new Float64Array(N + 1).fill(-Infinity)), C = Array.from({ length: 24 }, () => new Array(N + 1));
    V[24][S0] = 0; const O = Array.from({ length: 24 }, (_, t) => opts(t));
    for (let t = 23; t >= 0; t--) for (let s = 0; s <= N; s++) for (const o of O[t]) { const n = s + o.ds; if (n < 0 || n > N || (o.ok && !o.ok(s))) continue; const v = o.val + V[t + 1][n]; if (v > V[t][s]) { V[t][s] = v; C[t][s] = o; } }
    if (V[0][S0] === -Infinity) throw new Error("no feasible schedule");
    const plan = []; let s = S0; for (let t = 0; t < 24; t++) { const o = C[t][s]; plan.push(o); s += o.ds; }
    return plan;
  }
  function setup(A) {
    const u = A.P / 8, N = Math.round(A.E / u), S0 = Math.round(N / 2);
    const g = (k) => (k > 0 ? k * u * ETA : (k * u) / ETA); // MWh at the grid connection, + = export
    return { u, N, S0, g };
  }
  const fcrOk = (N) => (s) => s >= 2 && s <= N - 2, afrrOk = (a) => (s) => s >= a + 2;

  function hindsight(A, m, d, deg) {
    const { u, N, S0, g } = setup(A);
    return dp(N, S0, (h) => { const t = d * 24 + h, a = m.act[t];
      return [...STEPS.map((k) => { const e = g(k); let best = null;
        for (const j of STEPS) { const q = g(j), v = q * m.da[t] + (e - q) * m.id[t] - FEE * Math.abs(e - q); if (!best || v > best.v) best = { q, v }; }
        return { kind: "E", k, ds: -k, val: best.v - deg * Math.max(k, 0) * u, q: best.q }; }),
        { kind: "FCR", ds: 0, ok: fcrOk(N), val: m.fcr[t] * A.P }, { kind: "AFRR", a, ds: -a, ok: afrrOk(a), val: m.afrr[t] * A.P + a * u * ETA * m.actP[t] - deg * a * u }]; });
  }
  // Realised: stage 1 on forecasts (which hours to bid into reserves, the day-ahead position), stage 2 intraday re-plan.
  function realised(A, m, d, deg, perfect, takeAll) {
    const { u, N, S0, g } = setup(A), F = (k, t) => (perfect ? m[k.slice(1)][t] : m[k][t]);
    const p1 = dp(N, S0, (h) => { const t = d * 24 + h;
      return [...STEPS.map((k) => ({ kind: "E", k, ds: -k, val: g(k) * F("fda", t) - deg * Math.max(k, 0) * u })), { kind: "FCR", ds: 0, ok: fcrOk(N), val: F("ffcr", t) * A.P }, { kind: "AFRR", a: 1, ds: -1, ok: afrrOk(1), val: F("fafrr", t) * A.P + u * ETA * (F("fda", t) + 20) - deg * u }]; });
    const bids = p1.map((o, h) => { const t = d * 24 + h; if (o.kind === "E") return null; const fc = o.kind === "FCR" ? F("ffcr", t) : F("fafrr", t), bid = takeAll ? 0 : +(SHADE * fc).toFixed(2), clear = o.kind === "FCR" ? m.fcr[t] : m.afrr[t]; return { kind: o.kind, bid, clear, ok: bid <= clear }; });
    const q = p1.map((o) => (o.kind === "E" ? g(o.k) : 0));
    const p2 = dp(N, S0, (h) => { const t = d * 24 + h, b = bids[h];
      if (b && b.ok) return b.kind === "FCR" ? [{ kind: "FCR", ds: 0, ok: fcrOk(N), val: 0 }] : [{ kind: "AFRR", a: m.act[t], ds: -m.act[t], ok: afrrOk(m.act[t]), val: 0 }, { kind: "AFRR", a: 0, nd: m.act[t] > 0, ds: 0, val: m.act[t] > 0 ? -1e6 : 0 }]; // non-delivery only as a last resort
      return STEPS.map((k) => { const dv = g(k) - q[h]; return { kind: "E", k, ds: -k, val: dv * (perfect ? m.id[t] : m.fid[t]) - FEE * Math.abs(dv) - deg * Math.max(k, 0) * u }; }); });
    return { plan: p2, q, bids };
  }
  // Rule-based benchmark: two charge/discharge pairs on day-ahead prices at full power, FCR in every other hour it can.
  function ruleBased(A, m, d) {
    const { N, S0 } = setup(A), da = m.da.slice(d * 24, d * 24 + 24), plan = Array(24).fill(null);
    const arg = (lo, hi, f) => { let b = lo; for (let h = lo; h <= hi; h++) if (f(da[h], da[b])) b = h; return b; };
    const c1 = arg(0, 9, (a, b) => a < b), d1 = arg(c1 + 1, 12, (a, b) => a > b), c2 = arg(d1 + 1, 16, (a, b) => a < b), d2 = arg(c2 + 1, 23, (a, b) => a > b);
    const k = Math.min(8, N - S0);
    [[c1, -k], [d1, k], [c2, -k], [d2, k]].forEach(([h, kk]) => (plan[h] = { kind: "E", k: kk, ds: -kk }));
    let s = S0; for (let h = 0; h < 24; h++) { if (!plan[h]) plan[h] = s >= 2 && s <= N - 2 ? { kind: "FCR", ds: 0 } : { kind: "E", k: 0, ds: 0 }; s += plan[h].ds; }
    return { plan, q: plan.map((o) => (o.kind === "E" ? setup(A).g(o.k) : 0)), bids: plan.map((o) => (o.kind === "FCR" ? { ok: true } : null)) };
  }
  // Settle any schedule at actual prices. q = day-ahead position per hour (MWh); the rest of the energy is intraday.
  function settle(A, m, d, deg, plan, q, bids) {
    const { u, g } = setup(A), R = { da: 0, id: 0, fcr: 0, afrrC: 0, afrrA: 0, deg: 0, mwh: 0, rejected: 0, rejectedVal: 0, nd: 0 };
    plan.forEach((o, h) => {
      const t = d * 24 + h, b = bids && bids[h];
      if (b && !b.ok) { R.rejected++; R.rejectedVal += b.clear * A.P; }
      if (o.kind === "E") {
        const e = g(o.k); R.mwh += Math.max(o.k, 0) * u;
        R.da += q[h] * m.da[t]; R.id += (e - q[h]) * m.id[t] - FEE * Math.abs(e - q[h]);
      } else if (o.kind === "FCR") R.fcr += m.fcr[t] * A.P;
      else if (o.nd) { R.afrrC -= m.afrr[t] * A.P; R.nd++; } // activation not delivered: capacity payment lost and an equal penalty (invented rule)
      else { R.afrrC += m.afrr[t] * A.P; R.afrrA += o.a * u * ETA * m.actP[t]; R.mwh += o.a * u; }
    });
    R.deg = -deg * R.mwh; R.net = R.da + R.id + R.fcr + R.afrrC + R.afrrA + R.deg;
    return R;
  }
  function month(A, deg) {
    const m = market(A.seed * 1000 + 7), days = [];
    for (let d = 0; d < DAYS; d++) {
      const H = hindsight(A, m, d, deg), Rz = realised(A, m, d, deg, false, false), Rp = realised(A, m, d, deg, true, false), Rb = realised(A, m, d, deg, false, true), Ru = ruleBased(A, m, d);
      const sl = (x) => settle(A, m, d, deg, x.plan, x.q, x.bids);
      const opt = sl({ plan: H, q: H.map((o) => (o.kind === "E" ? o.q : 0)) }), real = sl(Rz), perf = sl(Rp), allb = sl(Rb), rule = sl(Ru);
      let miss = { h: 0, v: -Infinity }; for (let h = 0; h < 24; h++) { const t = d * 24 + h, v = m.da[t] - m.fda[t]; if (v > miss.v) miss = { h, v, da: m.da[t], f: m.fda[t] }; }
      days.push({ d, opt, real, rule, fcLoss: perf.net - allb.net, bidLoss: allb.net - real.net, structural: opt.net - perf.net, miss, plan: Rz.plan });
    }
    const sum = (k, f) => days.reduce((a, x) => a + x[k][f], 0);
    const tot = (k) => Object.fromEntries(["da", "id", "fcr", "afrrC", "afrrA", "deg", "net", "mwh", "rejected", "rejectedVal", "nd"].map((f) => [f, sum(k, f)]));
    return { A, m, days, opt: tot("opt"), real: tot("real"), rule: tot("rule") };
  }

  const eu = (v) => (v < 0 ? "-" : "") + "€" + Math.round(Math.abs(v)).toLocaleString("en-GB");
  function chart(R) {
    const W = 680, Ht = 230, L = 54, Rr = 10, T = 12, B = 26, vals = R.days.flatMap((x) => [x.opt.net, x.real.net, x.rule.net]), lo = Math.min(0, ...vals), hi = Math.max(...vals) * 1.08;
    const bw = (W - L - Rr) / DAYS, x = (d) => L + d * bw, y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Daily net revenue">`;
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4; s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${eu(v)}</text>`; }
    R.days.forEach((x0, d) => { s += `<rect x="${x(d) + 2}" y="${y(Math.max(0, x0.real.net))}" width="${bw - 4}" height="${Math.abs(y(x0.real.net) - y(0))}" fill="#2f5bea" opacity=".8"><title>Day ${d + 1}: realised ${eu(x0.real.net)}, optimum ${eu(x0.opt.net)}, rule-based ${eu(x0.rule.net)}</title></rect><circle cx="${x(d) + bw / 2}" cy="${y(x0.rule.net)}" r="2.6" fill="#c08a2c"/>`; if (d % 5 === 0) s += `<text x="${x(d) + bw / 2}" y="${Ht - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${d + 1}</text>`; });
    s += `<path d="${R.days.map((x0, d) => `${d ? "L" : "M"}${(x(d) + bw / 2).toFixed(1)},${y(x0.opt.net).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="1.6"/>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:10px;height:10px;background:#2f5bea"></span> realised net per day</span><span><span style="display:inline-block;width:14px;height:2px;background:#17181c;vertical-align:middle"></span> perfect-hindsight optimum</span><span><span style="display:inline-block;width:7px;height:7px;border-radius:9px;background:#c08a2c"></span> rule-based</span></div>`;
  }

  let cur = 0, cache = {};
  function render() {
    const deg = +document.getElementById("cp-deg").value; document.getElementById("cp-degv").textContent = deg;
    document.getElementById("cp-tabs").innerHTML = ASSETS.map((A, i) => `<button class="${i === cur ? "on" : ""}" data-i="${i}">${esc(A.name)}</button>`).join("");
    document.querySelectorAll("#cp-tabs button").forEach((b) => (b.onclick = () => { cur = +b.dataset.i; render(); }));
    const key = cur + "|" + deg, R = cache[key] || (cache[key] = month(ASSETS[cur], deg)), A = R.A;
    const cap = R.real.net / R.opt.net, cyc = (x) => (x.mwh / A.E).toFixed(1);
    document.getElementById("cp-stats").innerHTML = `
      <div class="card"><div class="label">Realised net, 30 days</div><div class="stat">${eu(R.real.net)}</div><div class="note">${eu(R.real.net / A.P)} per MW · ${cyc(R.real)} equivalent full cycles</div></div>
      <div class="card"><div class="label">Captured share of the optimum</div><div class="stat">${(100 * cap).toFixed(1)}%</div><div class="note">Gap ${eu(R.opt.net - R.real.net)} to perfect hindsight (${cyc(R.opt)} cycles).</div></div>
      <div class="card"><div class="label">Against the rule-based schedule</div><div class="stat" style="color:${R.real.net >= R.rule.net ? "var(--good)" : "var(--bad)"}">${R.real.net >= R.rule.net ? "+" : ""}${eu(R.real.net - R.rule.net)}</div><div class="note">Rule-based nets ${eu(R.rule.net)} (${cyc(R.rule)} cycles).</div></div>`;
    const row = (lab, f, neg) => `<tr><td>${lab}</td>${["real", "opt", "rule"].map((k) => `<td class="mono"${neg ? ' style="color:var(--bad)"' : ""}>${eu(R[k][f])}</td>`).join("")}<td class="mono">${R.opt[f] && Math.sign(R.opt[f]) === Math.sign(R.real[f]) ? (100 * R.real[f] / R.opt[f]).toFixed(0) + "%" : "n/a"}</td></tr>`;
    document.getElementById("cp-table").innerHTML = `<table><tr><th>Market</th><th>Realised</th><th>Perfect hindsight</th><th>Rule-based</th><th>Realised / hindsight</th></tr>${MKT.map(([f, lab]) => row(lab, f)).join("")}<tr class="small"><td class="note">Energy, both venues</td>${["real", "opt", "rule"].map((k) => `<td class="mono note">${eu(R[k].da + R[k].id)}</td>`).join("")}<td class="mono note">${(100 * (R.real.da + R.real.id) / (R.opt.da + R.opt.id)).toFixed(0)}%</td></tr>${row("Degradation cost", "deg", true)}<tr style="font-weight:700"><td>Net</td>${["real", "opt", "rule"].map((k) => `<td class="mono">${eu(R[k].net)}</td>`).join("")}<td class="mono">${(100 * cap).toFixed(1)}%</td></tr></table><div class="note small" style="padding:8px 10px">Both the realised schedule and the hindsight optimum may sell day-ahead and buy back intraday in the same hour when intraday ends lower, so a day-ahead line can be small or negative; read the two energy lines with their subtotal.</div>`;
    const fc = R.days.reduce((a, x) => a + x.fcLoss, 0), bid = R.days.reduce((a, x) => a + x.bidLoss, 0), st = R.days.reduce((a, x) => a + x.structural, 0);
    document.getElementById("cp-gap").innerHTML = `<div class="label">Where the gap to the optimum went</div>${[["Price forecast error", fc, "same process with perfect forecasts, minus the same process with every bid accepted"], ["Reserve bids not accepted", bid, `${R.real.rejected} hourly bids priced above the clearing price; ${eu(R.real.rejectedVal)} of capacity revenue at clearing prices${R.real.nd ? `. ${R.real.nd} accepted aFRR hours could not deliver the activation within the state-of-charge limits (capacity payment lost plus an equal penalty, counted in the aFRR line)` : ""}`], ["Two-stage process and venue choice", st, "what perfect forecasts still leave on the table"]].map(([l, v, n]) => `<div style="margin:9px 0"><div class="row" style="justify-content:space-between"><span>${l}</span><span class="mono">${eu(v)}</span></div><div class="bar"><span style="width:${Math.max(0, (100 * v) / (fc + bid + st))}%"></span></div><div class="note small">${n}</div></div>`).join("")}`;
    document.getElementById("cp-chart").innerHTML = `<div class="label">Net revenue per day, after degradation</div>${chart(R)}`;
    const worst = [...R.days].sort((a, b) => (b.opt.net - b.real.net) - (a.opt.net - a.real.net)).slice(0, 5);
    document.getElementById("cp-worst").innerHTML = `<table><tr><th>Day</th><th>Gap to optimum</th><th>Forecast</th><th>Bids</th><th>Structure</th><th>What happened</th></tr>${worst.map((x) => {
      const why = []; if (x.miss.v > 60) why.push(`day-ahead price at ${String(x.miss.h).padStart(2, "0")}:00 cleared at €${x.miss.da.toFixed(0)}/MWh against a forecast of €${x.miss.f.toFixed(0)}`);
      if (x.real.rejected) why.push(`${x.real.rejected} reserve bid${x.real.rejected > 1 ? "s" : ""} not accepted (${eu(x.real.rejectedVal)} at clearing prices)`);
      if (!why.length) why.push("spread between hours smaller than forecast; the day-ahead position was traded back intraday");
      return `<tr><td>${x.d + 1}</td><td class="mono">${eu(x.opt.net - x.real.net)}</td><td class="mono">${eu(x.fcLoss)}</td><td class="mono">${eu(x.bidLoss)}</td><td class="mono">${eu(x.structural)}</td><td class="small">${esc(why.join("; "))}</td></tr>`; }).join("")}</table>`;
    document.getElementById("cp-csv").onclick = () => { const lines = [["asset", "market", "realised_eur", "hindsight_eur", "rule_based_eur"].join(","), ...[...MKT, ["deg", "Degradation cost"], ["net", "Net"]].map(([f, l]) => [A.id, l, R.real[f].toFixed(2), R.opt[f].toFixed(2), R.rule[f].toFixed(2)].join(",")), "", ["day", "realised_net", "hindsight_net", "rule_net", "forecast_loss", "bid_loss", "structural", "rejected_bids", "discharged_mwh"].join(","), ...R.days.map((x) => [x.d + 1, x.real.net.toFixed(2), x.opt.net.toFixed(2), x.rule.net.toFixed(2), x.fcLoss.toFixed(2), x.bidLoss.toFixed(2), x.structural.toFixed(2), x.real.rejected, x.real.mwh.toFixed(2)].join(","))]; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = `revenue-attribution-asset-${A.id}.csv`; a.click(); };
  }
  window.addEventListener("DOMContentLoaded", () => { document.getElementById("cp-deg").oninput = render; render(); });
})();
