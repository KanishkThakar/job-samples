/* Charging plan check set (demo). Four synthetic depot days (14:00 to 10:00 in 15-minute slots) with a site limit,
   building load, solar, a stationary battery, spot prices, network fees and van arrivals, departures and energy needs.
   A checker reads any charging plan and flags site-limit breaches, vans short of charge at departure, power planned
   while a van is not plugged in, and the charging cost against a simple baseline schedule. Two synthetic optimizer
   releases are checked on every day. Vans, prices, tariffs and the depot are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const N = 80, DT = 0.25; let LIMIT = 80;                                  // 80 slots of 15 min from 14:00; site limit in kW
  const hourOf = (s) => (14 + s * DT) % 24;
  const clock = (s) => { const m = (14 * 60 + s * 15) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const slotOf = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); if (isNaN(h) || isNaN(m)) return NaN; return ((h * 60 + m - 14 * 60 + 1440) % 1440) / 15; };
  const interp = (pts, h) => { const x = (h - 14 + 24) % 24; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); } return pts[pts.length - 1][1]; };
  // Hours after 14:00 -> value.
  const SPOT = [[0, 90], [2, 110], [4, 160], [6, 130], [8, 95], [10, 75], [12, 60], [14, 62], [16, 95], [18, 140], [20, 105]];   // EUR/MWh
  const BASE = [[0, 35], [4, 34], [4.01, 25], [8, 25], [8.01, 15], [15, 15], [15.01, 30], [17, 30], [17.01, 35], [20, 35]];        // building kW
  const ROSTER = [
    ["V01", "CP01", 11, "15:45", "06:30", 48], ["V02", "CP02", 11, "16:30", "07:00", 55], ["V03", "CP03", 22, "17:15", "06:00", 62],
    ["V04", "CP04", 22, "18:00", "07:30", 70], ["V05", "CP05", 11, "16:00", "08:00", 40], ["V06", "CP06", 22, "19:30", "05:45", 66],
    ["V07", "CP07", 11, "17:45", "07:15", 35], ["V08", "CP08", 22, "18:30", "06:15", 58], ["V09", "CP09", 11, "15:15", "09:00", 30],
    ["V10", "CP10", 22, "20:15", "06:45", 52],
  ].map(([id, cp, pmax, arr, dep, need]) => ({ id, cp, pmax, arr: slotOf(arr), dep: slotOf(dep), rosterDep: slotOf(dep), need }));
  const flatFee = () => 0.10;                                                                       // EUR/kWh network fee
  const touFee = (h) => (h >= 1 && h < 5 ? 0.03 : h >= 17 && h < 23 ? 0.16 : 0.09);
  function makeDay(key, title, change, seed, o) {
    const r = rng(seed);
    const spot = Array.from({ length: N }, (_, s) => { const h = hourOf(s); let p = interp(SPOT, h) + 8 * (r() - 0.5); if (o.windy && h >= 19 && h < 23) p -= 70; return +p.toFixed(1); });
    const solarPeak = o.solar;
    const solar = Array.from({ length: N }, (_, s) => { const h = hourOf(s); const v = h >= 14 && h < 18 ? (18 - h) / 4 : h >= 7.5 && h < 12 ? (h - 7.5) / 2.5 : 0; return +(solarPeak * Math.min(1, v) * (0.9 + 0.2 * r())).toFixed(1); });
    const batt = Array.from({ length: N }, (_, s) => { const h = hourOf(s); return h >= 14 && h < 16 ? 30 : h >= 17 && h < 20 ? -40 : 0; });  // + charging, - discharging
    const base = Array.from({ length: N }, (_, s) => +(interp(BASE, hourOf(s)) + 3 * (r() - 0.5)).toFixed(1));
    const other = base.map((b, s) => +(b - solar[s] + batt[s]).toFixed(1));
    const vans = ROSTER.map((v) => ({ ...v, need: Math.round(v.need * (0.92 + 0.16 * r())) }));
    if (o.dep) Object.assign(vans.find((v) => v.id === o.dep[0]), { dep: slotOf(o.dep[1]) });
    if (o.extra) vans.push({ ...o.extra, arr: slotOf(o.extra.arr), dep: slotOf(o.extra.dep), rosterDep: slotOf(o.extra.dep) });
    return { key, title, change, spot, solar, batt, base, other, vans, fee: o.tou ? touFee : flatFee, oldFee: flatFee, knownCP: ROSTER.map((v) => v.cp) };
  }
  const DAYS = [
    makeDay("A", "Tuesday, normal roster", "No change.", 101, { solar: 55 }),
    makeDay("B", "New network tariff", "From today the network fee is 0.03 EUR/kWh from 01:00 to 05:00, 0.16 from 17:00 to 23:00 and 0.09 otherwise (it was a flat 0.10). A windy evening makes spot prices low from 19:00 to 23:00.", 102, { solar: 40, tou: true, windy: true }),
    makeDay("C", "Changed departure", "V04 leaves at 05:30 for an early delivery; the weekly roster still says 07:30.", 103, { solar: 25, dep: ["V04", "05:30"] }),
    makeDay("D", "Extra charge point", "CP11 went in this week; late-shift van V11 plugs in at 00:30 needing 14 kWh before 05:30.", 104, { solar: 50, extra: { id: "V11", cp: "CP11", pmax: 22, arr: "00:30", dep: "05:30", need: 14 } }),
  ];
  const price = (d, s, fee) => d.spot[s] / 1000 + (fee || d.fee)(hourOf(s));                      // EUR/kWh

  // Plan sources. A plan is {vanId: [kW per slot]}.
  const empty = (d) => Object.fromEntries(d.vans.map((v) => [v.id, Array(N).fill(0)]));
  function baseline(d) {      // charge on arrival at full power; share the headroom equally when the site limit binds
    const P = empty(d), left = Object.fromEntries(d.vans.map((v) => [v.id, v.need]));
    for (let s = 0; s < N; s++) {
      let act = d.vans.filter((v) => s >= v.arr && s < v.dep && left[v.id] > 1e-9), room = LIMIT - d.other[s];
      while (act.length && room > 1e-9) {
        const share = room / act.length, next = [];
        for (const v of act) { const want = Math.min(v.pmax - P[v.id][s], left[v.id] / DT); const g = Math.min(share, want); P[v.id][s] += g; left[v.id] -= g * DT; room -= g; if (want - g > 1e-9) next.push(v); }
        if (next.length === act.length) break; act = next;
      }
    }
    return P;
  }
  function optimizer(d, cfg) {  // earliest departure first; each van takes its cheapest slots up to the remaining headroom
    const P = empty(d), used = Array(N).fill(0);
    const ctl = d.vans.filter((v) => !cfg.onlyKnownCP || d.knownCP.includes(v.cp));
    for (const v of d.vans.filter((x) => !ctl.includes(x))) {        // not under control: the charger runs at full power from plug-in
      let left = v.need; for (let s = v.arr; s < v.dep && left > 1e-9; s++) { const g = Math.min(v.pmax, left / DT); P[v.id][s] = g; left -= g * DT; }
    }
    const dep = (v) => (cfg.rosterDeparture ? v.rosterDep : v.dep);
    for (const v of ctl.slice().sort((a, b) => dep(a) - dep(b))) {
      let left = v.need; const slots = []; for (let s = v.arr; s < dep(v); s++) slots.push(s);
      slots.sort((a, b) => price(d, a, cfg.oldTariff ? d.oldFee : null) - price(d, b, cfg.oldTariff ? d.oldFee : null) || a - b);
      for (const s of slots) { if (left <= 1e-9) break; const g = Math.max(0, Math.min(v.pmax, LIMIT - d.other[s] - used[s], left / DT)); P[v.id][s] = g; used[s] += g; left -= g * DT; }
    }
    return P;
  }
  const SOURCES = {
    "Optimizer v1 (synthetic)": (d) => optimizer(d, { rosterDeparture: true, oldTariff: true }),
    "Optimizer v2 (synthetic)": (d) => optimizer(d, { onlyKnownCP: true }),
    "Baseline: charge on arrival": baseline,
  };

  // Checker: shares nothing with the planners above except the day data.
  function check(d, P, th) {
    const issues = [], charge = Array(N).fill(0);
    for (const id of Object.keys(P)) if (!d.vans.some((v) => v.id === id)) issues.push({ kind: "unknown", text: `${id} is not a van on this site today` });
    const vans = d.vans.map((v) => {
      const p = P[v.id] || []; let got = 0, off = 0, over = 0;
      for (let s = 0; s < N; s++) { const kw = +p[s] || 0; if (kw < 0) over++; if (kw > v.pmax + 1e-6) over++; charge[s] += Math.max(0, kw); if (s >= v.arr && s < v.dep) got += Math.max(0, Math.min(kw, v.pmax)) * DT; else if (kw > 1e-6) off++; }
      const short = v.need - got > th.short;
      if (short) issues.push({ kind: "short", text: `${v.id} leaves at ${clock(v.dep)} with ${got.toFixed(1)} of ${v.need} kWh (${(v.need - got).toFixed(1)} kWh short)` });
      if (off) issues.push({ kind: "unplugged", text: `${v.id} has power planned in ${off} slot${off > 1 ? "s" : ""} while it is not plugged in` });
      if (over) issues.push({ kind: "power", text: `${v.id} has ${over} slot${over > 1 ? "s" : ""} above its ${v.pmax} kW charger or below zero` });
      return { ...v, got, short, off };
    });
    const imp = d.other.map((o, s) => o + charge[s]);
    const breach = []; imp.forEach((x, s) => { if (x > LIMIT + 1e-6) breach.push(s); });
    if (breach.length) issues.push({ kind: "breach", text: `site import above ${LIMIT} kW in ${breach.length} slot${breach.length > 1 ? "s" : ""} (${breach.length * 15} min), worst ${Math.max(...breach.map((s) => imp[s])).toFixed(1)} kW at ${clock(breach.reduce((a, s) => (imp[s] > imp[a] ? s : a), breach[0]))}` });
    const cost = (load) => load.reduce((c, x, s) => c + Math.max(0, x) * DT * price(d, s), 0);
    const chargeCost = cost(imp) - cost(d.other);
    return { issues, vans, imp, charge, breach, chargeCost, energy: charge.reduce((a, b) => a + b, 0) * DT };
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  const th = () => ({ short: +$("rg-short").value });
  const toSeg = (P) => Object.fromEntries(Object.entries(P).map(([id, p]) => { const out = []; let s = 0; while (s < N) { const kw = +p[s].toFixed(1); let e = s; while (e < N && +p[e].toFixed(1) === kw) e++; if (kw > 0) out.push([clock(s), clock(e), kw]); s = e; } return [id, out]; }));
  function fromSeg(seg) {
    const P = {}; for (const [id, list] of Object.entries(seg)) { P[id] = Array(N).fill(0); if (!Array.isArray(list)) throw new Error(`${id}: expected a list of [from, to, kW]`);
      for (const it of list) { const a = slotOf(String(it[0])), b = slotOf(String(it[1])); if (isNaN(a) || isNaN(b) || a % 1 || b % 1) throw new Error(`${id}: times must be HH:MM on a quarter hour`); for (let s = a; s !== b && s < N; s = s + 1) P[id][s] = +it[2]; } }
    return P;
  }
  let dayIx = 2, src = "Optimizer v1 (synthetic)";
  function summary() {
    const names = Object.keys(SOURCES), t = th();
    const res = DAYS.map((d) => { const b = check(d, baseline(d), t); return names.map((n) => ({ n, c: check(d, SOURCES[n](d), t), b })); });
    $("rg-sum").innerHTML = `<table><tr><th>Depot day</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${DAYS.map((d, i) => `<tr><td><b>${d.key}</b> ${esc(d.title)}</td>${res[i].map(({ n, c, b }) => {
      const sh = c.vans.filter((v) => v.short).length, save = 1 - c.chargeCost / b.chargeCost, on = i === dayIx && n === src;
      return `<td data-d="${i}" data-s="${esc(n)}" style="cursor:pointer;${on ? "outline:2px solid var(--accent);outline-offset:-2px" : ""}" class="small">${c.breach.length ? `<span class="pill bad">${c.breach.length * 15} min over limit</span> ` : ""}${sh ? `<span class="pill bad">${sh} van${sh > 1 ? "s" : ""} short</span> ` : ""}${!c.breach.length && !sh ? '<span class="pill good">no breach, all full</span> ' : ""}<div class="mono">${c.chargeCost.toFixed(2)} EUR${n.startsWith("Baseline") ? "" : ` · ${save >= 0 ? "" : "+"}${Math.abs(100 * save).toFixed(1)}% ${save >= 0 ? "below" : "above"} baseline`}</div></td>`; }).join("")}</tr>`).join("")}</table>`;
  }
  function chart(d, c) {
    const W = 680, H = 250, L = 40, R = 40, T = 10, B = 26, x = (s) => L + ((W - L - R) * s) / N;
    const lo = Math.min(-20, ...d.other), hi = Math.max(LIMIT + 20, ...c.imp), y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
    const pmax = Math.max(...d.spot.map((p, s) => p / 1000 + d.fee(hourOf(s)))), py = (v) => T + (1 - v / pmax) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Site load for day ${d.key}">`;
    c.breach.forEach((k) => (s += `<rect x="${x(k)}" y="${T}" width="${x(1) - x(0)}" height="${H - T - B}" fill="#fbe7e5"/>`));
    s += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#e3e1da"/>`;
    for (let k = 0; k < N; k++) if (c.charge[k] > 0) s += `<rect x="${x(k) + 0.5}" y="${y(Math.max(0, d.other[k]) + c.charge[k])}" width="${x(1) - x(0) - 1}" height="${y(0) - y(c.charge[k])}" fill="#c9d6fb"/>`;
    const path = (arr, f) => arr.map((v, k) => `${k ? "L" : "M"}${(x(k) + x(1) / 2 - x(0) / 2).toFixed(1)},${f(v).toFixed(1)}`).join("");
    s += `<path d="${path(d.other, y)}" fill="none" stroke="#8b93a7" stroke-width="1.5"/><path d="${path(c.imp, y)}" fill="none" stroke="#17181c" stroke-width="1.8"/>`;
    s += `<path d="${path(d.spot.map((p, k) => p / 1000 + d.fee(hourOf(k))), py)}" fill="none" stroke="#c08a2c" stroke-width="1.2" stroke-dasharray="3 2"/>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(LIMIT)}" y2="${y(LIMIT)}" stroke="#b3261e" stroke-dasharray="5 3"/><text x="${L + 4}" y="${y(LIMIT) - 4}" font-size="11" fill="#b3261e">site limit ${LIMIT} kW</text>`;
    for (const v of [0, 50, 100, 150]) if (v <= hi) s += `<text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    s += `<text x="${W - R + 4}" y="${py(pmax) + 8}" font-size="10" fill="#c08a2c">${pmax.toFixed(2)}</text><text x="${W - R + 4}" y="${py(0)}" font-size="10" fill="#c08a2c">0 EUR</text>`;
    for (let k = 0; k <= N; k += 8) s += `<text x="${x(k)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${clock(k % N)}</text>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:10px;background:#c9d6fb"></span> van charging</span><span><span style="display:inline-block;width:12px;height:2px;background:#8b93a7;vertical-align:middle"></span> building minus solar, plus battery (kW)</span><span><span style="display:inline-block;width:12px;height:2px;background:#17181c;vertical-align:middle"></span> site import (kW)</span><span><span style="display:inline-block;width:12px;height:2px;background:#c08a2c;vertical-align:middle"></span> energy price (EUR/kWh, right)</span></div>`;
  }
  function detail(P) {
    const d = DAYS[dayIx], t = th(), c = check(d, P, t), b = check(d, baseline(d), t), save = 1 - c.chargeCost / b.chargeCost;
    $("rg-day").innerHTML = `<b>Day ${d.key}: ${esc(d.title)}.</b> <span class="note">${esc(d.change)}</span>`;
    $("rg-out").innerHTML = `<div class="grid3" style="margin:12px 0"><div class="card"><div class="label">Site limit</div><div class="stat" style="color:${c.breach.length ? "var(--bad)" : "var(--good)"}">${c.breach.length * 15} <small>min over</small></div></div>
      <div class="card"><div class="label">Vans short at departure</div><div class="stat" style="color:${c.vans.some((v) => v.short) ? "var(--bad)" : "var(--good)"}">${c.vans.filter((v) => v.short).length}<small> of ${d.vans.length}</small></div></div>
      <div class="card"><div class="label">Charging cost</div><div class="stat">${c.chargeCost.toFixed(2)} <small>EUR, baseline ${b.chargeCost.toFixed(2)} (${save >= 0 ? "-" : "+"}${Math.abs(100 * save).toFixed(1)}%)</small></div></div></div>
      <div class="card">${chart(d, c)}</div>
      <div class="card" style="margin-top:12px"><div class="label">Checker findings</div>${c.issues.length ? c.issues.map((i) => `<div class="small"><span class="pill bad">${esc(i.kind)}</span> ${esc(i.text)}</div>`).join("") : '<span class="pill good">no breach, every van leaves with the energy it needs</span>'}</div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Van</th><th>Point</th><th>Charger</th><th>Plugged in</th><th>Leaves</th><th>Needs</th><th>Planned in window</th><th></th></tr>${c.vans.map((v) => `<tr><td><b>${v.id}</b></td><td>${v.cp}</td><td>${v.pmax} kW</td><td>${clock(v.arr)}</td><td>${clock(v.dep)}${v.dep !== v.rosterDep ? ` <span class="note">(roster ${clock(v.rosterDep)})</span>` : ""}</td><td>${v.need} kWh</td><td class="mono">${v.got.toFixed(1)} kWh</td><td>${v.short ? '<span class="pill bad">short</span>' : v.off ? '<span class="pill warn">power while unplugged</span>' : '<span class="pill good">ok</span>'}</td></tr>`).join("")}</table></div>`;
  }
  function show() { const d = DAYS[dayIx]; const P = SOURCES[src](d); $("rg-ta").value = JSON.stringify(toSeg(P)).replace(/\],"/g, '],\n"'); $("rg-msg").textContent = ""; summary(); detail(P); }
  window.addEventListener("DOMContentLoaded", () => {
    const sync = () => { LIMIT = +$("rg-limit").value; $("rg-limit-v").textContent = LIMIT; $("rg-short-v").textContent = $("rg-short").value; };
    $("rg-sum").onclick = (e) => { const td = e.target.closest("[data-d]"); if (!td) return; dayIx = +td.dataset.d; src = td.dataset.s; show(); };
    ["rg-limit", "rg-short"].forEach((id) => ($(id).oninput = () => { sync(); show(); }));
    $("rg-go").onclick = () => { try { const P = fromSeg(JSON.parse($("rg-ta").value)); $("rg-msg").textContent = `Checked your plan against day ${DAYS[dayIx].key}.`; summary(); detail(P); } catch (e) { $("rg-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    $("rg-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ site_limit_kW: LIMIT, slot_minutes: 15, first_slot: "14:00", days: DAYS.map((d) => ({ day: d.key, title: d.title, change: d.change, spot_eur_mwh: d.spot, network_fee_eur_kwh: d.spot.map((_, s) => d.fee(hourOf(s))), building_kW: d.base, solar_kW: d.solar, battery_kW: d.batt, vans: d.vans.map((v) => ({ id: v.id, point: v.cp, charger_kW: v.pmax, plug_in: clock(v.arr), leaves: clock(v.dep), need_kWh: v.need })) })) }, null, 1)], { type: "application/json" })); a.download = "ridergy-depot-days.json"; a.click(); };
    sync(); show();
  });
})();
