/* Departure readiness replay (demo). Recorded depot nights (arrivals, state of charge, departures, spot prices, site
   power limit, building load, outdoor temperature, charger faults) replayed against each planner version in 15-minute
   steps. Reports vehicles that would have left short, minutes over the site limit, and what the energy cost against
   plain charge-on-arrival, per depot and per night. Depots, vehicles, prices and nights are synthetic.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const SLOTS = 64, H = 0.25;                                            // 16:00 to 08:00 in 15-minute slots
  const hhmm = (t) => { const m = (16 * 60 + 15 * t) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const slotOf = (h, m = 0) => ((h < 16 ? h + 24 : h) - 16) * 4 + Math.round(m / 15);
  const RESERVE = 0.10;                                                  // battery share that must remain after the route
  const coldFactor = (T) => 1 + 0.010 * Math.max(0, 10 - T);             // synthetic: route energy rises 1% per degree below 10 °C

  const DEPOTS = [
    { id: "D1", name: "Brakkemoor bus depot", limit: 520, base: 55, coldBase: 45, fleet: [{ n: 10, kind: "bus", cap: 400, pmax: 150, route: [210, 290], arr: [18, 21.5], dep: [5, 7], soc: [0.28, 0.42] }] },
    { id: "D2", name: "Esk-Varn van depot", limit: 230, base: 30, coldBase: 25, fleet: [{ n: 16, kind: "van", cap: 75, pmax: 22, route: [38, 52], arr: [17, 19.5], dep: [6, 8], soc: [0.25, 0.4] }] },
    { id: "D3", name: "Tallowin Yard", limit: 400, base: 40, coldBase: 35, fleet: [{ n: 5, kind: "bus", cap: 300, pmax: 120, route: [160, 220], arr: [18.5, 21], dep: [5, 6.5], soc: [0.3, 0.45] }, { n: 6, kind: "van", cap: 75, pmax: 22, route: [38, 52], arr: [17, 19], dep: [6.5, 8], soc: [0.25, 0.4] }] },
  ];
  const NIGHTS = [
    { label: "Night 1", T: 8, late: 0, outage: false, note: "mild, on schedule" },
    { label: "Night 2", T: 7, late: 3, outage: false, note: "three late arrivals" },
    { label: "Night 3", T: -7, late: 0, outage: false, note: "cold morning, -7 °C" },
    { label: "Night 4", T: 6, late: 0, outage: true, note: "a charger drops out at 01:00" },
    { label: "Night 5", T: -4, late: 1, outage: false, note: "cold, -4 °C, one late arrival" },
  ];
  // Spot prices per night (EUR/MWh, synthetic): evening peak, night trough, morning ramp; colder nights cost more.
  const PRICES = NIGHTS.map((N, k) => { const r = rng(500 + k); return Array.from({ length: SLOTS }, (_, t) => { const h = (16 + t / 4) % 24; const shape = h >= 16 && h < 20 ? 70 : h >= 20 || h < 1 ? 25 : h < 5 ? -35 : 20 + 10 * (h - 5); return Math.max(5, Math.round(95 + shape + (N.T < 0 ? 30 : 0) + 12 * (r() - 0.5))); }); });

  // ---------- Recorded nights ----------
  function makeNight(D, di, k) {
    const N = NIGHTS[k], rf = rng(1000 + di), r = rng(2000 + 31 * di + k); const veh = [];
    let num = 1;
    for (const f of D.fleet) for (let i = 0; i < f.n; i++) {
      const lerp = (a, b, u) => a + (b - a) * u, arrH = lerp(f.arr[0], f.arr[1], rf()), depH = lerp(f.dep[0], f.dep[1], rf()), route = Math.round(lerp(f.route[0], f.route[1], rf()));
      const sched = slotOf(Math.floor(arrH), (arrH % 1) * 60), dep = slotOf(Math.floor(depH), (depH % 1) * 60), expSoc = lerp(f.soc[0], f.soc[1], rf());
      veh.push({ id: `${f.kind === "bus" ? "B" : "V"}-${di + 1}${String(num++).padStart(2, "0")}`, kind: f.kind, cap: f.cap, pmax: f.pmax, route, sched, arr: sched + Math.round((r() - 0.5) * 2), dep, expSoc, soc: Math.min(0.9, Math.max(0.08, expSoc + (r() - 0.5) * 0.06)) });
    }
    // Late arrivals: the ones with the most energy to put back, in after midnight and 12 points lower than expected.
    const byNeed = veh.slice().sort((a, b) => b.route - a.route || a.id.localeCompare(b.id));
    for (let i = 0; i < N.late; i++) { const v = byNeed[i * 2]; v.arr = slotOf(0, 30) + 4 * i + Math.floor(r() * 3); v.soc = Math.max(0.08, v.soc - 0.12); v.late = true; }
    const outage = N.outage ? { veh: byNeed[1].id, from: slotOf(1) } : null;
    const base = Array.from({ length: SLOTS }, (_, t) => { const h = (16 + t / 4) % 24; return Math.round(D.base * (h >= 16 && h < 22 ? 1.3 : h >= 5 && h < 8 ? 1.4 : 1) + (N.T < 0 ? D.coldBase : 0)); });
    const baseForecast = Array.from({ length: SLOTS }, (_, t) => { const h = (16 + t / 4) % 24; return Math.round(D.base * (h >= 16 && h < 22 ? 1.3 : h >= 5 && h < 8 ? 1.4 : 1)); }); // a mild-night profile
    veh.forEach((v) => (v.need = +(v.route * coldFactor(N.T) + RESERVE * v.cap).toFixed(1)));                                 // what the morning actually took
    return { D, N, k, veh, outage, base, baseForecast, price: PRICES[k] };
  }
  const NIGHT_DATA = DEPOTS.map((D, di) => NIGHTS.map((_, k) => makeNight(D, di, k)));

  // ---------- Planners ----------
  // Shared allocator: least slack first, each vehicle takes its cheapest slots within its window and the capacity left.
  function allocate(jobs, cap, price) {
    const plan = {}; const room = cap.slice();
    jobs.slice().sort((a, b) => ((a.to - a.from) * a.pmax * H - a.need) - ((b.to - b.from) * b.pmax * H - b.need) || a.id.localeCompare(b.id)).forEach((j) => {
      plan[j.id] = {}; let need = j.need;
      const slots = []; for (let t = Math.max(0, j.from); t < Math.min(SLOTS, j.to); t++) slots.push(t);
      slots.sort((a, b) => price[a] - price[b] || a - b);
      for (const t of slots) { if (need <= 1e-6) break; const p = Math.min(j.pmax, need / H, Math.max(0, room[t])); if (p <= 0) continue; plan[j.id][t] = p; room[t] -= p; need -= p * H; }
    });
    return plan;
  }
  const PLANNERS = {
    "Charge on arrival": { kind: "coa" },
    "Planner v1": { kind: "static", buffer: 0.20, note: "plans once at 16:00 from the timetable, 20% energy buffer" },
    "Planner v2": { kind: "rolling", buffer: 0.05, note: "replans every 15 minutes from live data, moves a car off a dead charger, 5% buffer" },
  };
  const targetOf = (v, buffer) => Math.min(v.cap, v.route * (1 + buffer) + RESERVE * v.cap);

  // ---------- Replay ----------
  function replay(night, P) {
    const { veh, base, price, outage, D } = night; const E = {}, load = Array(SLOTS).fill(0), onSpare = {}; let spareUsedBy = null;
    veh.forEach((v) => (E[v.id] = v.soc * v.cap));
    let plan = null;
    if (P.kind === "static") plan = allocate(veh.map((v) => ({ id: v.id, from: v.sched, to: v.dep, pmax: v.pmax, need: Math.max(0, targetOf(v, P.buffer) - v.expSoc * v.cap) })), night.baseForecast.map((b) => D.limit - b), price);
    for (let t = 0; t < SLOTS; t++) {
      const present = veh.filter((v) => t >= v.arr && t < v.dep);
      const dead = (v) => outage && outage.veh === v.id && t >= outage.from && !onSpare[v.id];
      if (P.kind === "rolling" && outage && t > outage.from && !onSpare[outage.veh] && spareUsedBy === null) { onSpare[outage.veh] = true; spareUsedBy = outage.veh; } // fault seen one slot later
      let power = {};
      if (P.kind === "coa") present.forEach((v) => (power[v.id] = dead(v) ? 0 : Math.min(v.pmax, (v.cap - E[v.id]) / H)));
      else if (P.kind === "static") present.forEach((v) => (power[v.id] = dead(v) ? 0 : Math.min(plan[v.id][t] || 0, v.pmax, (v.cap - E[v.id]) / H)));
      else {
        const cap = Array(SLOTS).fill(0).map((_, s) => (s >= t ? D.limit - base[t] : 0));           // live building load, held flat ahead
        const jobs = present.filter((v) => !dead(v)).map((v) => ({ id: v.id, from: t, to: v.dep, pmax: v.pmax, need: Math.max(0, targetOf(v, P.buffer) - E[v.id]) }));
        const pl = allocate(jobs, cap, price); jobs.forEach((j) => (power[j.id] = Math.min(pl[j.id][t] || 0, (veh.find((v) => v.id === j.id).cap - E[j.id]) / H)));
      }
      for (const [id, p] of Object.entries(power)) { E[id] += p * H; load[t] += p; }
    }
    const short = veh.map((v) => ({ v, at: E[v.id], gap: v.need - E[v.id] })).filter((x) => x.gap > 0.05);
    const over = load.reduce((n, l, t) => n + (l + base[t] > D.limit + 1e-6 ? 15 : 0), 0);
    const kwh = load.reduce((s, l) => s + l * H, 0), cost = load.reduce((s, l, t) => s + (l * H / 1000) * price[t], 0);
    return { E, load, short, over, kwh, cost, avg: kwh ? (cost / kwh) * 1000 : 0, peak: Math.max(...load.map((l, t) => l + base[t])) };
  }
  const RESULTS = NIGHT_DATA.map((row) => row.map((night) => Object.fromEntries(Object.keys(PLANNERS).map((n) => [n, replay(night, PLANNERS[n])]))));

  // ---------- UI ----------
  const COLORS = { "Charge on arrival": "#8b93a7", "Planner v1": "#c08a2c", "Planner v2": "#2f5bea" };
  function chart(night, res) {
    const W = 660, Hh = 250, L = 46, R = 46, T = 12, B = 30; const { D, base, price } = night;
    const tot = (n) => res[n].load.map((l, t) => l + base[t]); const hi = Math.max(D.limit * 1.15, ...Object.keys(res).flatMap(tot)) * 1.05;
    const x = (t) => L + (t / SLOTS) * (W - L - R), y = (v) => T + (1 - v / hi) * (Hh - T - B);
    const pmax = Math.max(...price), yp = (p) => T + (1 - p / (pmax * 1.1)) * (Hh - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Site load by planner across the night">`;
    for (let i = 0; i <= 4; i++) { const v = (hi * i) / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    for (let t = 0; t <= SLOTS; t += 8) s += `<text x="${x(t)}" y="${Hh - 10}" font-size="11" text-anchor="middle" fill="#5d6170">${hhmm(t % SLOTS === 0 && t ? 0 : t).replace(/^16:00$/, t ? "08:00" : "16:00")}</text>`;
    s += `<path d="${price.map((p, t) => `${t ? "L" : "M"}${x(t).toFixed(1)},${yp(p).toFixed(1)}L${x(t + 1).toFixed(1)},${yp(p).toFixed(1)}`).join("")}" fill="none" stroke="#5a9b78" stroke-width="1.2" stroke-dasharray="3 3"/>`;
    s += `<text x="${W - R + 4}" y="${yp(pmax) + 4}" font-size="10.5" fill="#5a9b78">${pmax} €/MWh</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(D.limit)}" y2="${y(D.limit)}" stroke="#b3261e" stroke-width="1.5"/><text x="${W - R + 4}" y="${y(D.limit) + 4}" font-size="10.5" fill="#b3261e">limit</text>`;
    for (const n of Object.keys(res)) { const v = tot(n); s += `<path d="${v.map((l, t) => `${t ? "L" : "M"}${x(t).toFixed(1)},${y(l).toFixed(1)}L${x(t + 1).toFixed(1)},${y(l).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[n]}" stroke-width="${n === "Planner v2" ? 2.4 : 1.6}"/>`; }
    return s + `</svg><div class="row small" style="gap:14px">${Object.keys(res).map((n) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[n]};vertical-align:middle"></span> ${n} (site kW)</span>`).join("")}<span><span style="display:inline-block;width:12px;height:0;border-top:2px dashed #5a9b78;vertical-align:middle"></span> spot price</span></div>`;
  }
  function renderNight() {
    const di = +document.getElementById("fo-depot").value, k = +document.getElementById("fo-night").value;
    const night = NIGHT_DATA[di][k], res = RESULTS[di][k], names = Object.keys(res);
    document.getElementById("fo-night-out").innerHTML = `<div class="card"><div class="label">${esc(night.D.name)} · ${night.N.label}: ${esc(night.N.note)} · site limit ${night.D.limit} kW including building load</div>${chart(night, res)}</div>
      <div class="tablewrap" style="margin-top:12px;max-height:380px;overflow:auto"><table><tr><th>Vehicle</th><th>Arrives (timetable)</th><th>Leaves</th><th>SoC in</th><th>Needs at departure</th>${names.map((n) => `<th>${n}</th>`).join("")}</tr>
      ${night.veh.map((v) => `<tr><td><b>${v.id}</b> <span class="note">${v.cap} kWh</span>${night.outage && night.outage.veh === v.id ? ' <span class="pill warn">charger fault 01:00</span>' : ""}</td><td class="mono">${hhmm(v.arr)}${v.arr !== v.sched ? ` <span class="note">(${hhmm(v.sched)})</span>` : ""}${v.late ? ' <span class="pill warn">late</span>' : ""}</td><td class="mono">${hhmm(v.dep)}</td><td class="mono">${Math.round(100 * v.soc)}%</td><td class="mono">${v.need} kWh</td>${names.map((n) => { const e = res[n].E[v.id]; return `<td class="mono"><span class="pill ${e + 0.05 >= v.need ? "good" : "bad"}">${e.toFixed(0)}</span></td>`; }).join("")}</tr>`).join("")}</table></div>
      <p class="note small">Kilowatt-hours in the battery at departure. Red means the vehicle would have left with less than the route took that morning plus a ${100 * RESERVE}% reserve.</p>`;
  }
  function renderTable() {
    const names = Object.keys(PLANNERS); const tot = Object.fromEntries(names.map((n) => [n, { short: 0, over: 0, cost: 0, kwh: 0 }]));
    let rows = "";
    DEPOTS.forEach((D, di) => NIGHTS.forEach((N, k) => {
      const res = RESULTS[di][k]; names.forEach((n) => { tot[n].short += res[n].short.length; tot[n].over += res[n].over; tot[n].cost += res[n].cost; tot[n].kwh += res[n].kwh; });
      const coa = res["Charge on arrival"].avg;
      rows += `<tr><td>${esc(D.name)}<div class="note small">${N.label}: ${esc(N.note)}</div></td>${names.map((n) => { const x = res[n]; return `<td class="mono small"><span class="pill ${x.short.length ? "bad" : "good"}">${x.short.length} short</span> <span class="pill ${x.over ? "bad" : "good"}">${x.over} min over</span><br>€${x.cost.toFixed(0)} · ${x.avg.toFixed(0)} €/MWh${n !== "Charge on arrival" ? ` <span class="note">(${(100 * (x.avg / coa - 1)).toFixed(0)}%)</span>` : ""}</td>`; }).join("")}</tr>`;
    }));
    const coaAvg = (tot["Charge on arrival"].cost / tot["Charge on arrival"].kwh) * 1000;
    document.getElementById("fo-cards").innerHTML = `<div class="grid3">${names.map((n) => { const t = tot[n], avg = (t.cost / t.kwh) * 1000; return `<div class="card"><div class="label">${n}</div><div class="stat" style="color:${t.short ? "var(--bad)" : "var(--good)"}">${t.short} <small>vehicle departures short</small></div><div class="small">${t.over} minutes over the site limit<br>${avg.toFixed(1)} €/MWh on average${n !== "Charge on arrival" ? `, ${(100 * (1 - avg / coaAvg)).toFixed(0)}% below charge-on-arrival` : ""}<br><span class="note">${PLANNERS[n].note || "plugs in and charges at full power until full"}</span></div></div>`; }).join("")}</div>`;
    document.getElementById("fo-table").innerHTML = `<div class="label">Every recorded night</div><div class="tablewrap"><table><tr><th>Depot and night</th>${names.map((n) => `<th>${n}</th>`).join("")}</tr>${rows}</table></div><p class="note small">Percentages compare the average price paid per MWh with charge-on-arrival on the same night; charge-on-arrival also buys more energy, because it fills every battery.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("fo-depot").innerHTML = DEPOTS.map((D, i) => `<option value="${i}">${esc(D.name)} (${D.fleet.map((f) => `${f.n} ${f.kind}${f.n > 1 ? (f.kind === "bus" ? "es" : "s") : ""}`).join(" + ")})</option>`).join("");
    document.getElementById("fo-night").innerHTML = NIGHTS.map((N, k) => `<option value="${k}">${N.label}: ${esc(N.note)}</option>`).join("");
    document.getElementById("fo-depot").oninput = renderNight; document.getElementById("fo-night").oninput = renderNight;
    document.getElementById("fo-sum").textContent = `${DEPOTS.length} depots × ${NIGHTS.length} recorded nights, ${NIGHT_DATA.reduce((s, row) => s + row[0].veh.length, 0)} vehicles, replayed in 15-minute steps from 16:00 to 08:00.`;
    renderTable(); renderNight();
  });
})();
