/* Shift replay harness (demo). Synthetic depot history (arrivals, state of charge, departures and the energy each
   next shift actually used), two versions of a charging planner and a minute-by-minute replay that applies each plan
   to what actually happened. Reports vehicles that would have left short, minutes over the site limit and cost
   against charging on arrival, per depot and per night. Depots, vehicles, tariff and every number are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const T = 1020, CAP = 75, RESERVE = 7.5; // minutes from 16:00 to 09:00; battery kWh; reserve kWh that must be left after the shift
  const clock = (t) => { const m = (960 + t) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  // Synthetic time-of-use tariff, £/kWh, by minute.
  const price = (t) => { const h = ((960 + t) % 1440) / 60; return h >= 16 && h < 19 ? 0.42 : h >= 23 || h < 5 ? 0.12 : 0.28; };
  const PRICE = Array.from({ length: T }, (_, t) => price(t));
  const DEPOTS = { "Depot North": { seed: 3, vans: 14, kw: 22, limit: 150 }, "Depot East": { seed: 8, vans: 10, kw: 11, limit: 70 } };
  const NIGHTS = ["Mon", "Tue", "Wed", "Thu", "Fri"]; const COLD = 3; // Thursday night is cold: shifts use more energy

  // History: per depot, per night, per van: planned vs actual arrival, forecast vs actual SoC, departure, shift energy.
  function history(name) {
    const D = DEPOTS[name], r = rng(D.seed), vans = [];
    for (let v = 0; v < D.vans; v++) vans.push({ id: name.split(" ")[1][0] + String(v + 1).padStart(2, "0"), arr: 30 + Math.floor(r() * 180), dep: 780 + Math.floor(r() * 150), route: 30 + 22 * r() });
    return NIGHTS.map((_, n) => vans.map((van) => {
      const late = r() < 0.12 ? 60 + Math.floor(r() * 90) : 0, arrA = Math.max(0, Math.round(van.arr + Math.max(-10, 20 * gauss(r)) + late));
      const soc = 0.15 + 0.4 * r(), socF = Math.min(0.95, soc + 0.03 + 0.04 * gauss(r)); // forecasts run a little optimistic
      const early = r() < 0.06 ? 45 + Math.floor(r() * 45) : 0;
      const planE = van.route * (0.97 + 0.06 * r()), useE = planE * (0.95 + 0.15 * r()) * (n === COLD ? 1.15 : 1);
      return { id: van.id, arrP: van.arr, arrA, depP: van.dep, depA: van.dep - early, socF, soc, planE, useE, late, early };
    }));
  }
  const HIST = Object.fromEntries(Object.keys(DEPOTS).map((d) => [d, history(d)]));
  const cheapest = (from, to) => { const ts = []; for (let t = Math.max(0, from); t < Math.min(T, to); t++) ts.push(t); return ts.sort((a, b) => PRICE[a] - PRICE[b] || a - b); };

  // Planner 1.4 (synthetic): plans each van alone from the roster and the SoC forecast; fills its cheapest minutes at full power.
  function plannerA(D, night, margin) {
    return night.map((x) => { const p = new Float64Array(T); let need = Math.min(CAP, x.planE * (1 + margin) + RESERVE) - x.socF * CAP;
      for (const t of cheapest(x.arrP, x.depP)) { if (need <= 1e-9) break; const kw = Math.min(D.kw, need * 60); p[t] = kw; need -= kw / 60; } return p; });
  }
  // Planner 1.5 (synthetic): re-plans each van when it plugs in (actual arrival and measured SoC), in plug-in order,
  // and only uses site capacity the vans before it left free. Still trusts the roster departure and planned shift energy.
  function plannerB(D, night, margin) {
    const free = new Float64Array(T).fill(D.limit), plans = night.map(() => new Float64Array(T));
    night.map((x, i) => i).sort((a, b) => night[a].arrA - night[b].arrA).forEach((i) => {
      const x = night[i]; let need = Math.min(CAP, x.planE * (1 + margin) + RESERVE) - x.soc * CAP;
      for (const t of cheapest(x.arrA, x.depP)) { if (need <= 1e-9) break; const kw = Math.min(D.kw, free[t], need * 60); if (kw <= 0) continue; plans[i][t] = kw; free[t] -= kw; need -= kw / 60; }
    });
    return plans;
  }
  // Charge on arrival with first-come load sharing: the reference cost.
  function onArrival(D, night) {
    const plans = night.map(() => new Float64Array(T)), E = night.map((x) => x.soc * CAP), order = night.map((x, i) => i).sort((a, b) => night[a].arrA - night[b].arrA);
    for (let t = 0; t < T; t++) { let free = D.limit; for (const i of order) { const x = night[i]; if (t < x.arrA || t >= x.depA || E[i] >= CAP - 1e-9) continue; const kw = Math.min(D.kw, free, (CAP - E[i]) * 60); if (kw <= 0) continue; plans[i][t] = kw; E[i] += kw / 60; free -= kw; } }
    return plans;
  }
  // Replay: apply a plan to what actually happened. Power only flows while the van is really plugged in and not full.
  function replay(D, night, plans) {
    const load = new Float64Array(T); let cost = 0, kwh = 0; const vans = [];
    night.forEach((x, i) => {
      let E = x.soc * CAP;
      for (let t = 0; t < T; t++) { if (t < x.arrA || t >= x.depA) continue; const kw = Math.min(plans[i][t], D.kw, (CAP - E) * 60); if (kw <= 0) continue; E += kw / 60; load[t] += kw; cost += (kw / 60) * PRICE[t]; kwh += kw / 60; }
      const need = x.useE + RESERVE; vans.push({ x, E, need, short: E < need - 1e-6 });
    });
    let over = 0; for (let t = 0; t < T; t++) if (load[t] > D.limit + 1e-6) over++;
    return { load, cost, kwh, over, peak: Math.max(...load), vans, short: vans.filter((v) => v.short) };
  }
  const PLANNERS = { "Planner 1.4 (synthetic)": plannerA, "Planner 1.5 (synthetic)": plannerB };
  function runAll(margin) {
    const out = {};
    for (const [dn, D] of Object.entries(DEPOTS)) out[dn] = HIST[dn].map((night) => {
      const base = replay(D, night, onArrival(D, night)), res = { base };
      for (const [pn, f] of Object.entries(PLANNERS)) res[pn] = replay(D, night, f(D, night, margin));
      return res;
    });
    return out;
  }

  function chart(D, base, res) {
    const W = 640, H = 230, L = 42, R = 10, Tp = 10, B = 28, hi = Math.max(D.limit, base.peak, res.peak) * 1.1;
    const x = (t) => L + (t / T) * (W - L - R), y = (v) => Tp + (1 - v / hi) * (H - Tp - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Depot load over the night">`;
    let t0 = 0; for (let t = 1; t <= T; t++) if (t === T || PRICE[t] !== PRICE[t0]) { s += `<rect x="${x(t0)}" y="${Tp}" width="${x(t) - x(t0)}" height="${H - Tp - B}" fill="${PRICE[t0] > 0.3 ? "#fbe7e5" : PRICE[t0] > 0.2 ? "#fdf1d8" : "#e3f4ea"}" opacity=".6"/><text x="${(x(t0) + x(t)) / 2}" y="${Tp + 12}" font-size="10" text-anchor="middle" fill="#5d6170">£${PRICE[t0].toFixed(2)}</text>`; t0 = t; }
    for (let v = 0; v <= hi; v += hi > 200 ? 100 : 50) s += `<text x="${L - 5}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    for (let t = 0; t <= T; t += 120) s += `<text x="${x(t)}" y="${H - 9}" font-size="11" text-anchor="middle" fill="#5d6170">${clock(t)}</text>`;
    const path = (load) => Array.from(load).map((v, t) => `${t ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join("");
    s += `<path d="${path(base.load)}" fill="none" stroke="#8b93a7" stroke-width="1.6"/><path d="${path(res.load)}" fill="none" stroke="#2f5bea" stroke-width="2.2"/>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(D.limit)}" y2="${y(D.limit)}" stroke="#b3261e" stroke-dasharray="5 4"/><text x="${W - R - 4}" y="${y(D.limit) - 5}" font-size="11" text-anchor="end" fill="#b3261e">site limit ${D.limit} kW</text>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#8b93a7;vertical-align:middle"></span> charge on arrival</span><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> planner, replayed</span><span>kW on the left axis</span></div>`;
  }

  function render() {
    const $ = (id) => document.getElementById(id);
    const margin = +$("tg-margin").value / 100, pn = $("tg-plan").value, dn = $("tg-depot").value, ni = +$("tg-night").value;
    $("tg-margin-v").textContent = Math.round(margin * 100) + "%";
    const all = runAll(margin);
    // Summary per planner across both depots and all nights.
    const sum = Object.keys(PLANNERS).map((p) => { let short = 0, over = 0, cost = 0, base = 0, vn = 0, kwh = 0, bkwh = 0; for (const d of Object.keys(DEPOTS)) all[d].forEach((r) => { short += r[p].short.length; over += r[p].over; cost += r[p].cost; base += r.base.cost; vn += r[p].vans.length; kwh += r[p].kwh; bkwh += r.base.kwh; });
      return `<tr${p === pn ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(p)}</td><td>${short ? `<span class="pill bad">${short}</span>` : '<span class="pill good">0</span>'} of ${vn}</td><td>${over ? `<span class="pill bad">${over}</span>` : '<span class="pill good">0</span>'}</td><td class="mono">£${cost.toFixed(2)}<div class="small note">${Math.round(kwh)} kWh, £${(cost / kwh).toFixed(3)}/kWh</div></td><td class="mono">${cost <= base ? `${(100 * (1 - cost / base)).toFixed(1)}% below` : `${(100 * (cost / base - 1)).toFixed(1)}% above`} £${base.toFixed(2)}<div class="small note">${Math.round(bkwh)} kWh, £${(base / bkwh).toFixed(3)}/kWh</div></td></tr>`; }).join("");
    $("tg-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Planner</th><th>Van-nights left short</th><th>Minutes over site limit</th><th>Energy cost</th><th>vs charging on arrival</th></tr>${sum}</table></div><p class="small note">Charging on arrival fills every van to 100%, so it buys more energy as well as dearer energy; the £/kWh lines separate the two.</p>`;
    const rows = Object.keys(DEPOTS).flatMap((d) => all[d].map((r, n) => { const p = r[pn]; return `<tr${d === dn && n === ni ? ' style="background:var(--accent-soft)"' : ""}><td>${d}</td><td>${NIGHTS[n]}${n === COLD ? ' <span class="pill info">cold</span>' : ""}</td><td>${p.short.length ? `<span class="pill bad">${p.short.length}</span> ${p.short.map((v) => v.x.id).join(", ")}` : '<span class="pill good">0</span>'}</td><td>${p.over ? `<span class="pill bad">${p.over}</span> peak ${Math.round(p.peak)} kW` : '<span class="pill good">0</span>'}</td><td class="mono">£${p.cost.toFixed(2)}</td><td class="mono">£${r.base.cost.toFixed(2)}</td><td class="mono">${p.cost <= r.base.cost ? "-" : "+"}£${Math.abs(r.base.cost - p.cost).toFixed(2)}</td></tr>`; })).join("");
    $("tg-table").innerHTML = `<div class="tablewrap"><table><tr><th>Depot</th><th>Night</th><th>Left short</th><th>Minutes over limit</th><th>Planner cost</th><th>On arrival</th><th>Planner minus on arrival</th></tr>${rows}</table></div>`;
    const D = DEPOTS[dn], r = all[dn][ni], p = r[pn];
    $("tg-chart").innerHTML = `<div class="label">${dn}, ${NIGHTS[ni]} night · ${esc(pn)}</div>` + chart(D, r.base, p);
    $("tg-vans").innerHTML = `<div class="tablewrap" style="max-height:330px;overflow:auto"><table><tr><th>Van</th><th>Arrived</th><th>SoC in (forecast)</th><th>Left</th><th>kWh at departure</th><th>Shift needed + reserve</th></tr>${p.vans.map((v) => `<tr${v.short ? ' style="background:var(--bad-soft)"' : ""}><td class="mono">${v.x.id}</td><td class="mono small">${clock(v.x.arrA)}${v.x.arrA - v.x.arrP > 30 ? ` <span class="pill warn">+${v.x.arrA - v.x.arrP} min</span>` : ""}</td><td class="mono small">${Math.round(v.x.soc * 100)}% (${Math.round(v.x.socF * 100)}%)</td><td class="mono small">${clock(v.x.depA)}${v.x.early ? ` <span class="pill warn">${v.x.early} min early</span>` : ""}</td><td class="mono small">${v.E.toFixed(1)}</td><td class="mono small">${v.need.toFixed(1)}${v.short ? ` <span class="pill bad">short ${(v.need - v.E).toFixed(1)}</span>` : ""}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("tg-plan").innerHTML = Object.keys(PLANNERS).map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
    $("tg-depot").innerHTML = Object.keys(DEPOTS).map((d) => `<option value="${d}">${d}</option>`).join("");
    $("tg-night").innerHTML = NIGHTS.map((n, i) => `<option value="${i}">${n} night</option>`).join("");
    ["tg-margin", "tg-plan", "tg-depot", "tg-night"].forEach((id) => ($(id).oninput = render));
    render();
  });
})();
