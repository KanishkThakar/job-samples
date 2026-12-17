/* Dock schedule simulator (demo). Tomorrow's bookings are planned onto the docks under three scheduling rules, then
   replayed against 20 past days of arrivals: each truck gets the arrival delay and unload time its carrier actually
   had on that day. The simulation measures queue length, waiting time, door utilisation and overtime per hour.
   Site, carriers and every number are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;
  const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const q = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

  const DOCKS = 4, OPEN = 6 * 60, CLOSE = 17 * 60, HIST_DAYS = 20, OUT = { dock: 2, from: 9 * 60, to: 13 * 60 };
  // Invented carriers. delay: minutes vs booked time (negative = early); ratio: actual unload / planned unload.
  const CARRIERS = [
    { id: "Brumla Frakt", col: "#5a9b78", n: 10, delay: [-14, 9, 0], ratio: [1.0, 0.1] },
    { id: "Tessmo Linje", col: "#2f5bea", n: 10, delay: [1, 7, 0], ratio: [1.02, 0.1] },
    { id: "Kvardo Cargo", col: "#b3261e", n: 8, delay: [18, 24, 0.15], ratio: [1.05, 0.15] },
    { id: "Ulvenka Transport", col: "#a15fb0", n: 8, delay: [3, 10, 0], ratio: [1.45, 0.18] },
    { id: "Florvik Haul", col: "#c08a2c", n: 8, delay: [6, 14, 0.05], ratio: [1.08, 0.12] },
  ];
  const planned = (pallets) => 5 * Math.ceil((12 + 1.3 * pallets) / 5);
  const reqTime = (r) => 15 * Math.round((r() < 0.62 ? OPEN + 240 * r() : OPEN + 240 + 330 * r()) / 15);

  // Past days: every visit with booked time, delay and unload time. This is what the site has logged per carrier.
  function makeHistory(seed) {
    const r = rng(seed); const days = [];
    for (let d = 0; d < HIST_DAYS; d++) {
      const dayShift = gauss(r) * 6, visits = [];
      for (const c of CARRIERS) for (let i = 0; i < c.n; i++) {
        let delay = c.delay[0] + gauss(r) * c.delay[1] + dayShift; if (r() < c.delay[2]) delay += 45 + 40 * r();
        const p = 8 + Math.floor(19 * r()), plan = planned(p);
        const ratio = Math.max(0.6, c.ratio[0] + gauss(r) * c.ratio[1]);
        visits.push({ carrier: c.id, booked: reqTime(r), delay: Math.round(delay), plan, unload: Math.round(plan * ratio) });
      }
      days.push(visits);
    }
    return days;
  }
  const HIST = makeHistory(4417);
  const FACTS = CARRIERS.map((c) => {
    const v = HIST.flat().filter((x) => x.carrier === c.id), ratios = v.map((x) => x.unload / x.plan);
    return { id: c.id, visits: v.length, meanDelay: mean(v.map((x) => x.delay)), late15: v.filter((x) => x.delay > 15).length / v.length, early15: v.filter((x) => x.delay < -15).length / v.length, medRatio: q(ratios, 0.5), p80ratio: q(ratios, 0.8), p80delay: q(v.map((x) => x.delay), 0.8) };
  });
  const FACT = Object.fromEntries(FACTS.map((f) => [f.id, f]));

  // Tomorrow's booking requests.
  function makeRequests(seed) {
    const r = rng(seed); const out = [];
    for (const c of CARRIERS) for (let i = 0; i < c.n; i++) { const p = 8 + Math.floor(19 * r()); out.push({ carrier: c.id, req: reqTime(r), pallets: p, plan: planned(p) }); }
    return out.sort((a, b) => a.req - b.req || a.carrier.localeCompare(b.carrier)).map((b, i) => ({ ...b, id: "B" + String(i + 1).padStart(2, "0") }));
  }
  const REQ = makeRequests(9031);

  const RULES = {
    "Fixed slots": { slot: (b) => 15 * Math.ceil(b.plan / 15), dynamic: false, text: "Every booking gets the planned unload time rounded up to 15 minutes, on a fixed door. A truck is called in at its slot start, or when its door is free if it is late." },
    "Carrier buffers": { slot: (b) => 15 * Math.ceil((b.plan * FACT[b.carrier].p80ratio + (FACT[b.carrier].p80delay > 15 ? 15 : 0)) / 15), dynamic: false, text: "Slot length uses each carrier's own history: planned unload times its 80th percentile overrun, plus 15 minutes for carriers whose 80th percentile arrival is more than 15 minutes late. Fixed doors as above." },
    "Dynamic reallocation": { slot: (b) => 15 * Math.ceil(b.plan / 15), dynamic: true, text: "Same bookings as fixed slots, but when any door frees up the waiting truck with the earliest slot is called to it, and trucks up to 30 minutes early may be called in." },
  };
  // Plan: bookings in request order, each placed at the earliest start on any door at or after the requested time.
  function plan(rule) {
    const free = Array(DOCKS).fill(OPEN);
    return REQ.map((b) => {
      const dur = rule.slot(b); let best = 0;
      for (let d = 1; d < DOCKS; d++) if (Math.max(b.req, free[d]) < Math.max(b.req, free[best])) best = d;
      const start = Math.max(b.req, free[best]); free[best] = start + dur;
      return { ...b, dock: best, start, dur };
    });
  }
  // Replay one plan against one historical day: each booking takes the k-th logged visit of its carrier that day.
  function simulate(pl, rule, day, dockOut) {
    const used = {}; const trucks = pl.map((b) => {
      const vs = HIST[day].filter((v) => v.carrier === b.carrier), k = (used[b.carrier] = (used[b.carrier] || 0) + 1) - 1, v = vs[k % vs.length];
      return { ...b, arrive: b.start + v.delay, unload: Math.max(5, Math.round(b.plan * v.unload / v.plan)), callIn: null, door: null, done: null };
    });
    const doorFree = Array(DOCKS).fill(0), down = (d, t) => dockOut && d === OUT.dock && t >= OUT.from && t < OUT.to;
    const qLen = [], busy = [], open = [];
    for (let t = 4 * 60; t < 24 * 60; t++) {
      for (let d = 0; d < DOCKS; d++) {
        if (doorFree[d] > t || down(d, t)) continue;
        const cand = trucks.filter((x) => x.callIn == null && x.arrive <= t && (rule.dynamic ? x.start - 30 <= t : x.dock === d && x.start <= t));
        if (!cand.length) continue;
        cand.sort((a, b) => a.start - b.start || a.arrive - b.arrive);
        const x = cand[0]; x.callIn = t; x.door = d; x.done = t + x.unload; doorFree[d] = x.done;
      }
      qLen[t] = trucks.filter((x) => x.arrive <= t && x.callIn == null).length;
      busy[t] = doorFree.filter((f) => f > t).length;
      open[t] = DOCKS - (dockOut && t >= OUT.from && t < OUT.to ? 1 : 0);
    }
    const last = Math.max(...trucks.map((x) => x.done));
    const waits = trucks.map((x) => Math.max(0, x.callIn - Math.max(x.arrive, x.start)));
    const hours = [];
    for (let h = 5; h < 20; h++) {
      let qs = 0, qm = 0, b = 0, o = 0; for (let t = h * 60; t < h * 60 + 60; t++) { qs += qLen[t]; qm = Math.max(qm, qLen[t]); b += Math.min(busy[t], open[t]); o += open[t]; }
      hours.push({ h, q: qs / 60, qmax: qm, util: h * 60 >= OPEN && h * 60 < CLOSE ? b / o : null, after: h * 60 >= CLOSE ? b : 0 });
    }
    let busyIn = 0, openIn = 0; for (let t = OPEN; t < CLOSE; t++) { busyIn += Math.min(busy[t], open[t]); openIn += open[t]; }
    return { trucks, waits, hours, util: busyIn / openIn, overtime: Math.max(0, last - CLOSE), maxQ: Math.max(...qLen.filter((x) => x != null)), long30: waits.filter((w) => w > 30).length };
  }
  function evaluate(name, dockOut) {
    const rule = RULES[name], pl = plan(rule), days = [];
    for (let d = 0; d < HIST_DAYS; d++) days.push(simulate(pl, rule, d, dockOut));
    const allW = days.flatMap((x) => x.waits);
    const hourly = days[0].hours.map((h, i) => ({ h: h.h, q: mean(days.map((x) => x.hours[i].q)), qmax: Math.max(...days.map((x) => x.hours[i].qmax)), util: h.util == null ? null : mean(days.map((x) => x.hours[i].util)) }));
    const peak = hourly.reduce((a, b) => (b.q > a.q ? b : a));
    const byCarrier = CARRIERS.map((c) => ({ id: c.id, wait: mean(days.flatMap((x) => x.trucks.map((t, i) => [t, x.waits[i]]).filter(([t]) => t.carrier === c.id).map(([, w]) => w))) }));
    return { name, pl, days, plannedEnd: Math.max(...pl.map((b) => b.start + b.dur)), avgWait: mean(allW), p90Wait: q(allW, 0.9), long30: mean(days.map((x) => x.long30)), maxQ: mean(days.map((x) => x.maxQ)), util: mean(days.map((x) => x.util)), overtime: mean(days.map((x) => x.overtime)), otDays: days.filter((x) => x.overtime > 30).length, hourly, peak, byCarrier };
  }

  // ---- Rendering ----
  const COLS = { "Fixed slots": "#8b93a7", "Carrier buffers": "#c08a2c", "Dynamic reallocation": "#2f5bea" };
  function queueChart(res) {
    const W = 640, H = 220, L = 40, R = 10, T = 10, B = 28, hrs = res[0].hourly.map((h) => h.h);
    const hi = Math.max(1, ...res.flatMap((r) => r.hourly.map((h) => h.q))) * 1.1;
    const x = (i) => L + (i / (hrs.length - 1)) * (W - L - R), y = (v) => T + (1 - v / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Average trucks waiting per hour">`;
    for (let i = 0; i <= 4; i++) { const v = hi * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    hrs.forEach((h, i) => { if (i % 2 === 1) s += `<text x="${x(i)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${String(h).padStart(2, "0")}</text>`; });
    for (const r of res) s += `<path d="${r.hourly.map((h, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(h.q).toFixed(1)}`).join("")}" fill="none" stroke="${COLS[r.name]}" stroke-width="2.4"/>`;
    return s + "</svg>";
  }
  function gantt(sim, dockOut) {
    const W = 720, L = 62, R = 8, T = 18, rowH = 30, H = T + DOCKS * rowH + 24, t0 = 5 * 60, t1 = Math.max(19 * 60, ...sim.trucks.map((x) => x.done + 10));
    const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R), col = Object.fromEntries(CARRIERS.map((c) => [c.id, c.col]));
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Dock schedule for one replayed day">`;
    for (let h = 5; h * 60 <= t1; h++) s += `<line x1="${x(h * 60)}" x2="${x(h * 60)}" y1="${T - 4}" y2="${H - 22}" stroke="${h * 60 === CLOSE ? "#b3261e" : "#ecebe5"}"/><text x="${x(h * 60)}" y="${H - 8}" font-size="10.5" text-anchor="middle" fill="#5d6170">${String(h).padStart(2, "0")}</text>`;
    for (let d = 0; d < DOCKS; d++) {
      const y = T + d * rowH;
      s += `<text x="${L - 6}" y="${y + 19}" font-size="11.5" text-anchor="end">Dock ${d + 1}</text>`;
      if (dockOut && d === OUT.dock) s += `<rect x="${x(OUT.from)}" y="${y + 2}" width="${x(OUT.to) - x(OUT.from)}" height="${rowH - 4}" fill="#f3d6d3"><title>Out of service</title></rect>`;
      for (const b of sim.trucks.filter((b) => b.door === d)) s += `<rect x="${x(b.callIn)}" y="${y + 5}" width="${Math.max(2, x(b.done) - x(b.callIn))}" height="${rowH - 10}" rx="3" fill="${col[b.carrier]}" opacity=".85"><title>${b.id} ${esc(b.carrier)}: slot ${hm(b.start)} on dock ${b.dock + 1}, arrived ${hm(b.arrive)}, called in ${hm(b.callIn)}, done ${hm(b.done)}</title></rect>`;
    }
    return s + "</svg>";
  }
  function mount() {
    const root = document.getElementById("dk-root"); if (!root) return;
    let cur = "Fixed slots", day = 0, dockOut = false;
    root.innerHTML = `<div class="tabs" id="dk-tabs">${Object.keys(RULES).map((n) => `<button data-r="${n}">${n}</button>`).join("")}</div>
      <div class="row" style="gap:16px;flex-wrap:wrap;margin-bottom:10px"><label class="small"><input type="checkbox" id="dk-out"> Dock ${OUT.dock + 1} out of service ${hm(OUT.from)} to ${hm(OUT.to)} (not in the plan)</label>
      <label class="small">Replayed day for the schedule view <select id="dk-day">${HIST.map((_, i) => `<option value="${i}">Past day ${i + 1}</option>`).join("")}</select></label></div>
      <div id="dk-out-html"></div>`;
    const $ = (id) => document.getElementById(id);
    function go() {
      for (const b of root.querySelectorAll("#dk-tabs button")) b.className = b.getAttribute("data-r") === cur ? "on" : "";
      const all = Object.keys(RULES).map((n) => evaluate(n, dockOut)), r = all.find((x) => x.name === cur), sim = r.days[day];
      const cell = (k, fmt, lowGood = true) => { const vals = all.map((x) => x[k]), best = lowGood ? Math.min(...vals) : Math.max(...vals); return all.map((x) => `<td${x.name === cur ? ' style="font-weight:700"' : ""}>${fmt(x[k])}${x[k] === best ? ' <span class="pill good">best</span>' : ""}</td>`).join(""); };
      $("dk-out-html").innerHTML = `<div class="note" style="margin-bottom:10px">${esc(RULES[cur].text)}</div>
        <div class="tablewrap"><table><thead><tr><th>Averaged over ${HIST_DAYS} replayed days</th>${all.map((x) => `<th>${x.name}</th>`).join("")}</tr></thead><tbody>
        <tr><td>Last slot in the plan ends</td>${all.map((x) => `<td>${hm(x.plannedEnd)}${x.plannedEnd > CLOSE ? ' <span class="pill warn">after 17:00</span>' : ""}</td>`).join("")}</tr>
        <tr><td>Wait past booked time, mean</td>${cell("avgWait", (v) => v.toFixed(1) + " min")}</tr>
        <tr><td>Wait past booked time, 90th percentile</td>${cell("p90Wait", (v) => v.toFixed(0) + " min")}</tr>
        <tr><td>Trucks waiting over 30 min, per day</td>${cell("long30", (v) => v.toFixed(1))}</tr>
        <tr><td>Longest queue in the yard, per day</td>${cell("maxQ", (v) => v.toFixed(1) + " trucks")}</tr>
        <tr><td>Busiest hour (mean queue)</td>${all.map((x) => `<td>${String(x.peak.h).padStart(2, "0")}:00 · ${x.peak.q.toFixed(1)}</td>`).join("")}</tr>
        <tr><td>Door utilisation 06:00 to 17:00</td>${cell("util", (v) => (v * 100).toFixed(0) + "%", false)}</tr>
        <tr><td>Overtime after 17:00, per day</td>${cell("overtime", (v) => v.toFixed(0) + " min")}</tr>
        <tr><td>Days with over 30 min overtime</td>${cell("otDays", (v) => `${v} of ${HIST_DAYS}`)}</tr></tbody></table></div>
        <div class="grid2" style="margin-top:16px">
          <div class="card"><div class="label">Average trucks waiting, by hour</div>${queueChart(all)}<div class="small">${all.map((x) => `<span style="color:${COLS[x.name]};font-weight:700">■</span> ${x.name}`).join(" &nbsp; ")}</div></div>
          <div class="card"><div class="label">${esc(cur)}, per hour</div><div class="tablewrap" style="border:0"><table><thead><tr><th>Hour</th><th>Mean queue</th><th>Worst day</th><th>Door use</th></tr></thead><tbody>${r.hourly.filter((h) => h.h >= 6 && h.h < 19).map((h) => `<tr><td>${String(h.h).padStart(2, "0")}:00</td><td>${h.q.toFixed(1)}</td><td>${h.qmax}</td><td>${h.util == null ? "after close" : (h.util * 100).toFixed(0) + "%"}</td></tr>`).join("")}</tbody></table></div></div>
        </div>
        <div class="card" style="margin-top:16px"><div class="label">Schedule view: past day ${day + 1} replayed under ${esc(cur)}</div>${gantt(sim, dockOut)}
          <div class="small">${CARRIERS.map((c) => `<span style="color:${c.col};font-weight:700">■</span> ${esc(c.id)}`).join(" &nbsp; ")} · that day: mean wait ${mean(sim.waits).toFixed(1)} min, longest queue ${sim.maxQ}, overtime ${sim.overtime} min</div></div>
        <h3 style="margin:18px 0 6px">Facts per carrier, from ${HIST_DAYS} logged days</h3>
        <div class="tablewrap"><table><thead><tr><th>Carrier</th><th>Visits</th><th>Mean arrival vs booking</th><th>Over 15 min late</th><th>Over 15 min early</th><th>Unload vs planned, median</th><th>80th pct</th><th>Mean wait under ${esc(cur)}</th></tr></thead><tbody>
        ${FACTS.map((f, i) => `<tr><td><span style="color:${CARRIERS[i].col};font-weight:700">■</span> ${esc(f.id)}</td><td>${f.visits}</td><td>${f.meanDelay >= 0 ? "+" : ""}${f.meanDelay.toFixed(0)} min</td><td>${(f.late15 * 100).toFixed(0)}%</td><td>${(f.early15 * 100).toFixed(0)}%</td><td>${f.medRatio.toFixed(2)}×</td><td>${f.p80ratio.toFixed(2)}×</td><td>${r.byCarrier[i].wait.toFixed(1)} min</td></tr>`).join("")}</tbody></table></div>`;
    }
    for (const b of root.querySelectorAll("#dk-tabs button")) b.onclick = () => { cur = b.getAttribute("data-r"); go(); };
    $("dk-out").onchange = () => { dockOut = $("dk-out").checked; go(); };
    $("dk-day").onchange = () => { day = +$("dk-day").value; go(); };
    go();
  }
  window.addEventListener("DOMContentLoaded", mount);
})();
