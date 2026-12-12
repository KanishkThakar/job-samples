/* Dispatch replay benchmark (demo). Three synthetic order days for one pizza kitchen (a quiet Tuesday, a busy Friday,
   a rainy Saturday) with prep times, own drivers on shifts and on-demand third-party couriers. Each dispatch release
   is replayed minute by minute; a separate validator checks every trip against the plan constraints, and the report
   counts late deliveries, cold food, over-batching and idle drivers. Orders, drivers and timings are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clock = (m) => { const h = 17 + Math.floor(m / 60), mm = Math.round(m % 60); return `${h}:${String(mm).padStart(2, "0")}`; };
  // Plan constraints every release must meet, and the service targets it is judged on.
  const C = { maxBatch: 3, maxGap: 2, coldAfter: 30, handover: 2, surgeQueue: 6 };
  const BASE = [5, 8, 11, 14, 17, 20]; // minutes from the kitchen to zones 1-6 (zones sit on a line)
  const DAYS = [
    { id: "tue", name: "Quiet Tuesday", seed: 11, base: 0.11, peak: 0.3, travel: 1, prep: 0, lag: 12, promise: 45,
      drivers: [[0, 300], [0, 300], [0, 300], [60, 300], [90, 240]] },
    { id: "fri", name: "Busy Friday", seed: 23, base: 0.17, peak: 0.58, travel: 1, prep: 2, lag: 12, promise: 45, promise: 45,
      drivers: [[0, 300], [0, 300], [0, 300], [0, 300], [60, 300], [60, 300], [60, 300], [90, 270], [90, 270]] },
    { id: "sat", name: "Rainy Saturday", seed: 37, base: 0.15, peak: 0.42, travel: 1.25, prep: 3, lag: 15, promise: 55,
      drivers: [[0, 300], [0, 300], [0, 300], [0, 300], [60, 300], [60, 300], [90, 270], [90, 270]] },
  ];
  const isPeak = (t) => t >= 90 && t < 210; // 18:30 to 20:30
  function makeDay(d) {
    const r = rng(d.seed), orders = [];
    for (let t = 0; t < 300; t++) if (r() < (isPeak(t) ? d.peak : d.base)) {
      const prep = Math.round(10 + 8 * r() + d.prep + (isPeak(t) ? 6 * r() : 0));
      const zone = 1 + Math.min(5, Math.floor(6 * Math.pow(r(), 1.3)));
      orders.push({ id: `${d.id.toUpperCase()}-${String(orders.length + 1).padStart(3, "0")}`, placed: t, ready: t + prep, zone });
    }
    return { ...d, orders, drivers: d.drivers.map(([s, e], i) => ({ id: `D${i + 1}`, start: s, end: e })) };
  }
  const leg = (d, a, b) => Math.round((a === 0 ? BASE[b - 1] : b === 0 ? BASE[a - 1] : 3 + 3 * Math.abs(a - b)) * d.travel);
  // Drive a route from the kitchen: nearest zone first. Returns drop times and the time back at the kitchen.
  function route(d, batch, depart) {
    const stops = batch.slice().sort((a, b) => a.zone - b.zone || a.ready - b.ready); let t = depart, at = 0; const drops = [];
    for (const o of stops) { t += leg(d, at, o.zone) + C.handover; drops.push({ o, t }); at = o.zone; }
    return { drops, back: t + leg(d, at, 0) };
  }
  const RELEASES = {
    "Dispatch rules v1": { maxBatch: 3, surgeBatch: 4, hold: 6, gap: 2, third: 10, check: false },
    "Dispatch rules v2": { maxBatch: 3, surgeBatch: 3, hold: 4, gap: 2, third: 5, check: true },
  };
  // Minute-by-minute replay of one dispatch policy on one day. Produces a trip log only; scoring is separate.
  function replay(day, P) {
    const st = day.orders.map((o) => ({ ...o, done: false, third: null }));
    const drv = day.drivers.map((x) => ({ ...x, freeAt: x.start }));
    const trips = []; let idle = 0;
    for (let t = 0; st.some((o) => !o.done) && t < 600; t++) {
      const queue = st.filter((o) => !o.done && o.third === null && o.ready <= t).sort((a, b) => a.ready - b.ready);
      let avail = drv.filter((x) => x.freeAt <= t && t >= x.start && t < x.end);
      while (avail.length && queue.length) {
        const o = queue[0]; const cap = queue.length >= C.surgeQueue ? P.surgeBatch : P.maxBatch; const batch = [o];
        for (const c of queue.slice(1)) {
          if (batch.length >= cap) break;
          const zs = batch.map((b) => b.zone).concat(c.zone); if (Math.max(...zs) - Math.min(...zs) > P.gap) continue;
          if (P.check && route(day, batch.concat(c), t).drops.some((x) => x.t > x.o.placed + day.promise || x.t - x.o.ready > C.coldAfter)) continue;
          batch.push(c);
        }
        const soon = st.some((c) => !c.done && c.third === null && c.ready > t && c.ready <= o.ready + P.hold && Math.abs(c.zone - o.zone) <= P.gap);
        if (batch.length < cap && t - o.ready < P.hold && soon) break; // hold the food for a batch partner
        const x = avail.shift(), r = route(day, batch, t);
        batch.forEach((b) => { b.done = true; queue.splice(queue.indexOf(b), 1); });
        x.freeAt = r.back; trips.push({ driver: x.id, depart: t, orders: batch.map((b) => b.id), drops: r.drops.map((y) => [y.o.id, y.t]) });
      }
      for (const o of queue) if (!avail.length && t - o.ready >= P.third) { o.third = t; o.done = true; const d = t + day.lag + leg(day, 0, o.zone) + C.handover; trips.push({ driver: "3P", depart: t + day.lag, orders: [o.id], drops: [[o.id, d]] }); }
      const waiting = st.filter((o) => o.ready <= t && ((!o.done) || (o.third !== null && t < o.third + day.lag))).length;
      idle += Math.min(waiting, drv.filter((x) => x.freeAt <= t && t >= x.start && t < x.end).length);
    }
    return { trips, idle };
  }
  // Independent validator: re-reads the trip log against the day's orders and shifts.
  function validate(day, trips) {
    const errs = [], seen = {}, byId = Object.fromEntries(day.orders.map((o) => [o.id, o]));
    for (const tr of trips) {
      const os = tr.orders.map((i) => byId[i]);
      if (os.length > C.maxBatch) errs.push(`${clock(tr.depart)} ${tr.driver}: ${os.length} orders in one bag (limit ${C.maxBatch})`);
      const zs = os.map((o) => o.zone); if (Math.max(...zs) - Math.min(...zs) > C.maxGap) errs.push(`${clock(tr.depart)} ${tr.driver}: zones ${zs.join(", ")} are more than ${C.maxGap} apart`);
      os.forEach((o) => { if (tr.depart < o.ready) errs.push(`${o.id} leaves before it is ready`); if (seen[o.id]) errs.push(`${o.id} delivered twice`); seen[o.id] = 1; });
      const dv = day.drivers.find((x) => x.id === tr.driver); if (dv && (tr.depart < dv.start || tr.depart >= dv.end)) errs.push(`${tr.driver} dispatched at ${clock(tr.depart)}, outside the shift`);
    }
    day.orders.forEach((o) => { if (!seen[o.id]) errs.push(`${o.id} never delivered`); });
    return errs;
  }
  function report(day, res) {
    const byId = Object.fromEntries(day.orders.map((o) => [o.id, o])); let late = 0, cold = 0, over = 0, third = 0; const lateIds = new Set();
    for (const tr of res.trips) {
      if (tr.driver === "3P") third++;
      for (const [id, at] of tr.drops) {
        const o = byId[id], isLate = at > o.placed + day.promise, isCold = at - o.ready > C.coldAfter;
        if (isLate) { late++; lateIds.add(id); } if (isCold) cold++;
        const direct = tr.depart + leg(day, 0, o.zone) + C.handover;
        if (tr.orders.length > 1 && (isLate || isCold) && direct <= o.placed + day.promise && direct - o.ready <= C.coldAfter) over++;
      }
    }
    return { n: day.orders.length, late, cold, over, third, idle: res.idle, breaks: validate(day, res.trips), lateIds, trips: res.trips };
  }
  function chart(day, rep) {
    const W = 640, H = 200, L = 34, B = 26, T = 10, R = 8, slots = 20, buckets = Array.from({ length: slots }, () => [0, 0]);
    day.orders.forEach((o) => { buckets[Math.min(slots - 1, Math.floor(o.placed / 15))][rep.lateIds.has(o.id) ? 1 : 0]++; });
    const hi = Math.max(4, ...buckets.map((b) => b[0] + b[1])), bw = (W - L - R) / slots, y = (v) => T + (1 - v / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Orders placed per 15 minutes, on time and late">`;
    for (let i = 0; i <= 4; i++) { const v = Math.round(hi * i / 4); s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`; }
    s += `<rect x="${L + 6 * bw}" y="${T}" width="${8 * bw}" height="${H - T - B}" fill="#fdf1d8" opacity=".6"/>`;
    buckets.forEach(([ok, bad], i) => { const x = L + i * bw + 2; s += `<rect x="${x}" y="${y(ok)}" width="${bw - 4}" height="${y(0) - y(ok)}" fill="#8b93a7"/><rect x="${x}" y="${y(ok + bad)}" width="${bw - 4}" height="${y(ok) - y(ok + bad)}" fill="#b3261e"/>`; if (i % 4 === 0) s += `<text x="${x}" y="${H - 8}" font-size="11" fill="#5d6170">${clock(i * 15)}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:10px;height:10px;background:#8b93a7"></span> on time</span><span><span style="display:inline-block;width:10px;height:10px;background:#b3261e"></span> late (by time placed)</span><span><span style="display:inline-block;width:10px;height:10px;background:#fdf1d8;border:1px solid #e3e1da"></span> peak 18:30-20:30</span></div>`;
  }
  const DAYDATA = DAYS.map(makeDay);
  let pick = "Dispatch rules v2";
  const $ = (id) => document.getElementById(id);
  function custom() { return { maxBatch: +$("cp-batch").value, surgeBatch: +$("cp-batch").value, hold: +$("cp-hold").value, gap: +$("cp-gap").value, third: +$("cp-third").value, check: $("cp-check").checked }; }
  function run() {
    ["batch", "hold", "gap", "third"].forEach((k) => ($(`cp-${k}-v`).textContent = $(`cp-${k}`).value));
    const rels = { ...RELEASES, "Your rules": custom() }, names = Object.keys(rels);
    $("cp-tabs").innerHTML = names.map((n) => `<button class="${n === pick ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("cp-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { pick = b.dataset.n; run(); }));
    const all = DAYDATA.map((d) => ({ d, reps: names.map((n) => report(d, replay(d, rels[n]))) }));
    const cols = [["late", "Late (past the quoted time)"], ["cold", "Cold (>30 min from oven)"], ["over", "Made late or cold by batching"], ["idle", "Idle driver-min with food waiting"], ["third", "Third-party trips"]];
    $("cp-table").innerHTML = `<div class="tablewrap"><table><tr><th>Day</th><th>Release</th>${cols.map((c) => `<th>${c[1]}</th>`).join("")}<th>Constraint breaks</th></tr>${all.map(({ d, reps }) => reps.map((r, i) => `<tr${names[i] === pick ? ' style="background:var(--accent-soft)"' : ""}>${i ? "" : `<td rowspan="${reps.length}"><b>${esc(d.name)}</b><div class="note">${d.orders.length} orders · ${d.drivers.length} own drivers · quoted ${d.promise} min${d.travel > 1 ? ` · roads ${Math.round(100 * (d.travel - 1))}% slower` : ""}</div></td>`}<td>${esc(names[i])}</td>${cols.map(([k]) => { const best = Math.min(...reps.map((x) => x[k])); return `<td class="mono"${r[k] === best ? ' style="color:var(--good);font-weight:700"' : ""}>${r[k]}${k === "late" || k === "cold" ? ` <small class="note">${Math.round(100 * r[k] / r.n)}%</small>` : ""}</td>`; }).join("")}<td>${r.breaks.length ? `<span class="pill bad">${r.breaks.length}</span>` : '<span class="pill good">0</span>'}</td></tr>`).join("")).join("")}</table></div>`;
    const di = DAYS.findIndex((x) => x.id === $("cp-day").value), { d, reps } = all[di], rep = reps[names.indexOf(pick)];
    const big = rep.trips.filter((t) => t.orders.length > 1).length;
    $("cp-detail").innerHTML = `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">${esc(d.name)} · ${esc(pick)} · orders per 15 minutes</div>${chart(d, rep)}</div>
      <div class="card"><div class="label">Validator</div>${rep.breaks.length ? rep.breaks.slice(0, 8).map((e) => `<div class="small"><span class="pill bad">breaks</span> ${esc(e)}</div>`).join("") + (rep.breaks.length > 8 ? `<div class="note">and ${rep.breaks.length - 8} more</div>` : "") : '<span class="pill good">every trip meets the plan constraints</span>'}
      <div class="note" style="margin-top:10px">${rep.trips.length} trips, ${big} of them batched. Constraints: at most ${C.maxBatch} orders per bag, zones at most ${C.maxGap} apart, no departure before the food is ready, own drivers only inside their shift, every order delivered once.</div></div></div>
      <details style="margin-top:12px"><summary>Trip log (${rep.trips.length} trips)</summary><div class="tablewrap" style="margin-top:8px;max-height:320px"><table><tr><th>Leaves</th><th>Driver</th><th>Drops (order @ time, zone)</th></tr>${rep.trips.slice().sort((a, b) => a.depart - b.depart).map((t) => `<tr><td class="mono">${clock(t.depart)}</td><td>${t.driver}</td><td class="small">${t.drops.map(([id, at]) => { const o = d.orders.find((x) => x.id === id), late = at > o.placed + d.promise; return `<span class="pill ${late ? "bad" : "info"}">${id} @ ${clock(at)}, z${o.zone}</span>`; }).join(" ")}</td></tr>`).join("")}</table></div></details>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("cp-day").innerHTML = DAYS.map((d) => `<option value="${d.id}"${d.id === "fri" ? " selected" : ""}>${esc(d.name)}</option>`).join("");
    $("cp-day").value = "fri";
    ["cp-day", "cp-batch", "cp-hold", "cp-gap", "cp-third", "cp-check"].forEach((id) => ($(id).oninput = run));
    $("cp-check").onchange = run;
    run();
  });
})();
