/* Fleet telemetry data checks (demo). A synthetic 28-day e-moped fleet (trip log, daily heartbeat snapshots with
   odometer and battery state, a payments ledger and a vehicle registry) with six problems planted on purpose. The
   checks flag each problem, recompute utilisation, revenue and battery health with and without the bad data, compare
   both with the true values the generator knows, and list the vehicles whose figures a lender should not rely on.
   Operator, vehicles, frame numbers and money are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const poisson = (r, l) => { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; };
  const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;

  const DAYS = 28, NOM_WH = 2000, WH_PER_KM = 35, WEAK = 0.75; // WEAK: synthetic watch level for battery health // synthetic battery size and consumption for this made-up fleet
  const OPERATOR = "Velomarr Rides (synthetic operator)";

  // ---- Generator: the truth, then the data as the operator's systems would report it ----
  function generate() {
    const r = rng(9031);
    const phys = [], reg = [], trips = [], beats = [], ledger = [], truth = { trips: 0, km: 0, odoKm: 0 };
    for (let p = 0; p < 29; p++) {
      const id = "ZV-" + (9001 + p);
      const v = { pid: "P" + (p + 1), frame: "FR9-" + String(40000 + Math.floor(r() * 59999)).padStart(5, "0"), lambda: 3 + 6 * r(), soh: p === 18 ? 0.74 : 0.79 + 0.19 * r(), odo0: Math.round(900 + 5100 * r()), id };
      phys.push(v);
    }
    // Planted: the vehicle P26 was re-registered as ZV-9030 on day 14 after a telematics unit swap (same frame number).
    phys.forEach((v) => reg.push({ id: v.id, frame: v.frame, model: "e-moped", pid: v.pid }));
    reg.push({ id: "ZV-9030", frame: phys[25].frame, model: "e-moped", pid: phys[25].pid });
    let tn = 0;
    for (const v of phys) {
      let odo = v.odo0, resetOffset = 0;
      for (let d = 1; d <= DAYS; d++) {
        const idToday = v.pid === "P26" && d >= 14 ? "ZV-9030" : v.id;
        if (v.id === "ZV-9007" && d === 12) resetOffset = odo - 3.2; // planted: firmware update on day 12 restarts the odometer near zero
        const wk = d % 7 === 6 || d % 7 === 0 ? 1.25 : 1;
        const n = poisson(r, v.lambda * wk);
        let soc = 100, fares = 0, paid = 0, minute = 420 + Math.floor(r() * 60);
        const hidden = v.id === "ZV-9023" && d >= 18 && d <= 24; // planted: telematics offline, trips not logged
        const stuck = v.id === "ZV-9019" && d >= 15 && d <= 21; // planted: battery reading frozen at 100 while offline
        for (let k = 0; k < n; k++) {
          const km = r1(Math.min(14, Math.max(0.6, Math.exp(1.15 + 0.55 * gauss(r)))));
          const speed = 14 + 10 * r(); const dur = Math.round((km / speed) * 60 + 1 + 3 * r());
          const fare = r2(1 + 0.22 * dur);
          const odoKm = km * (1 + 0.03 * gauss(r));
          const drop = ((km * WH_PER_KM) / (NOM_WH * v.soh)) * 100 * (1 + 0.05 * gauss(r));
          const t = { trip: "T9" + String(++tn).padStart(5, "0"), vehicle: idToday, day: d, start_min: minute, dur_min: dur, gps_km: km,
            odo_start: r1(odo - resetOffset), odo_end: r1(odo + odoKm - resetOffset), soc_start: stuck ? 100 : Math.round(soc), soc_end: stuck ? 100 : Math.round(Math.max(3, soc - drop)), fare };
          odo += odoKm; soc = Math.max(3, soc - drop); if (soc < 20) soc = 100; /* battery swapped when low */ minute += dur + 20 + Math.floor(r() * 90);
          truth.trips++; truth.km += km; truth.odoKm += odoKm; fares += fare;
          // planted: about 45% of ZV-9004 trips are staff rebalancing rides logged with a fare that is never paid
          const unpaid = v.id === "ZV-9004" && r() < 0.45;
          if (!unpaid) paid += fare;
          if (!hidden) trips.push(t);
        }
        if (v.id === "ZV-9012" && d === 9) trips.push({ trip: "T9" + String(++tn).padStart(5, "0"), vehicle: idToday, day: d, start_min: minute, dur_min: 3, gps_km: 41.7, odo_start: r1(odo - resetOffset), odo_end: r1(odo - resetOffset), soc_start: Math.round(soc), soc_end: Math.round(soc), fare: 0 }); // planted GPS jump
        const refund = paid * (0.04 * r());
        ledger.push({ vehicle: idToday, day: d, revenue: r2(paid - refund) });
        if (!hidden && !stuck) beats.push({ vehicle: idToday, day: d, online_h: r1(22 + 2 * r()), odo: r1(odo - resetOffset), soc: Math.round(soc) });
        if (stuck) beats.push({ vehicle: idToday, day: d, online_h: 0, odo: null, soc: 100 });
      }
    }
    const trueSoh = Object.fromEntries(phys.map((v) => [v.pid, v.soh]));
    return { phys, reg, trips, beats, ledger, truth, trueSoh };
  }
  const D = generate();
  const PLANTED = [
    { check: "odo", vehicles: ["P7"], what: "ZV-9007: odometer restarts near zero after a firmware update on day 12" },
    { check: "trip", vehicles: ["P12"], what: "ZV-9012: GPS jump on day 9 logs a 41.7 km trip in 3 minutes with no fare" },
    { check: "stuck", vehicles: ["P19"], what: "ZV-9019: battery reads 100% on days 15 to 21 while the unit is offline" },
    { check: "gap", vehicles: ["P23", "P19"], what: "ZV-9023 sends nothing on days 18 to 24 while the ledger still takes revenue; ZV-9019 is offline on days 15 to 21" },
    { check: "dup", vehicles: ["P26"], what: "Same frame number registered as ZV-9026 and ZV-9030" },
    { check: "rev", vehicles: ["P4"], what: "ZV-9004: about 45% of trips are unpaid staff rides logged with a fare" },
  ];

  // ---- Metrics and checks ----
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  // Battery health from trips: km driven per % of charge used, against the nominal battery and consumption.
  // Raw mileage for one registered ID: last odometer reading of the month minus the first (trips and heartbeats).
  const rawOdoOf = (id) => { const rd = []; D.trips.forEach((t) => { if (t.vehicle === id) { rd.push([t.day * 1e4 + t.start_min, t.odo_start]); rd.push([t.day * 1e4 + t.start_min + 0.5, t.odo_end]); } }); D.beats.forEach((b) => { if (b.vehicle === id && b.odo != null) rd.push([b.day * 1e4 + 9999, b.odo]); }); rd.sort((a, b) => a[0] - b[0]); return rd.length ? rd[rd.length - 1][1] - rd[0][1] : 0; };
  const sohOf = (ts) => { const used = sum(ts, (t) => t.soc_start - t.soc_end); return used > 0 ? (sum(ts, (t) => t.gps_km) * WH_PER_KM) / ((used / 100) * NOM_WH) : null; };

  function analyse(opt) {
    const byId = {}; D.reg.forEach((x) => (byId[x.id] = x));
    // Raw: what a monthly report built straight from the operator's exports would say, one row per registered ID.
    const raw = { vehicles: D.reg.length };
    raw.vdays = raw.vehicles * DAYS; raw.trips = D.trips.length; raw.km = sum(D.trips, (t) => t.gps_km); raw.rev = sum(D.trips, (t) => t.fare);
    raw.odo = sum(D.reg, (x) => rawOdoOf(x.id));
    const rawSoh = D.reg.map((x) => sohOf(D.trips.filter((t) => t.vehicle === x.id))).filter((x) => x != null);
    raw.soh = sum(rawSoh, (x) => x) / rawSoh.length; raw.weak = rawSoh.filter((x) => x < WEAK).length;

    // Check 1: duplicate registrations share a frame number. Merge them before running anything else.
    const frames = {}; D.reg.forEach((x) => (frames[x.frame] = (frames[x.frame] || []).concat(x.id)));
    const flags = [];
    const groups = Object.entries(frames).map(([frame, ids]) => ({ frame, ids }));
    groups.filter((g) => g.ids.length > 1).forEach((g) => flags.push({ check: "dup", key: g.ids.join("+"), ids: g.ids, fig: "Vehicle count and per-vehicle utilisation", why: `${g.ids.join(" and ")} share frame ${g.frame}. Counting both adds a vehicle that does not exist and splits one vehicle's trips across two half-idle rows.` }));
    const label = (g) => g.ids.join("+");
    const veh = groups.map((g) => {
      const ts = D.trips.filter((t) => g.ids.includes(t.vehicle)).sort((a, b) => a.day - b.day || a.start_min - b.start_min);
      const bs = D.beats.filter((b) => g.ids.includes(b.vehicle)).sort((a, b) => a.day - b.day);
      const lg = D.ledger.filter((l) => g.ids.includes(l.vehicle));
      return { g, key: label(g), pid: byId[g.ids[0]].pid, ts, bs, lg };
    });
    const stats = { odoKm: 0, unknownDays: 0, phantom: [], stuckTrips: [] };
    const sohClean = [];
    for (const v of veh) {
      // Check 2: odometer goes backwards between consecutive readings. Repair by stitching.
      const reads = []; v.ts.forEach((t) => { reads.push([t.day * 1e4 + t.start_min, t.odo_start]); reads.push([t.day * 1e4 + t.start_min + 0.5, t.odo_end]); }); v.bs.forEach((b) => b.odo != null && reads.push([b.day * 1e4 + 9999, b.odo]));
      reads.sort((a, b) => a[0] - b[0]);
      let km = 0, drops = [];
      for (let i = 1; i < reads.length; i++) { const dlt = reads[i][1] - reads[i - 1][1]; if (dlt < -1) drops.push({ day: Math.floor(reads[i][0] / 1e4), from: reads[i - 1][1], to: reads[i][1] }); else if (dlt > 0) km += dlt; }
      stats.odoKm += km;
      const rawOdo = sum(v.g.ids, rawOdoOf);
      if (drops.length) flags.push({ check: "odo", key: v.key, ids: v.g.ids, fig: "Odometer mileage", why: `Odometer falls from ${drops[0].from.toLocaleString("en-GB")} to ${drops[0].to} km on day ${drops[0].day}. Last minus first reading gives ${Math.round(rawOdo).toLocaleString("en-GB")} km for the month; stitched across the drop it is ${Math.round(km).toLocaleString("en-GB")} km.` });
      // Check 3: trips no vehicle could make (speed above the cap) or whose GPS distance disagrees with the odometer.
      const bad = v.ts.filter((t) => { const sp = t.gps_km / (t.dur_min / 60), od = t.odo_end - t.odo_start; return sp > opt.speed || Math.abs(t.gps_km - od) > Math.max(2, 0.5 * od); });
      bad.forEach((t) => stats.phantom.push(t));
      if (bad.length) flags.push({ check: "trip", key: v.key, ids: v.g.ids, fig: "Trip count and distance", why: bad.slice(0, 3).map((t) => `${t.trip} on day ${t.day}: ${t.gps_km} km in ${t.dur_min} min (${Math.round(t.gps_km / (t.dur_min / 60))} km/h), odometer moved ${r1(t.odo_end - t.odo_start)} km, fare ${t.fare.toFixed(2)}`).join("; ") + (bad.length > 3 ? `; and ${bad.length - 3} more` : "") + "." });
      // Check 4: battery reading that does not move: 3 or more consecutive trips of 1 km or more with no change in charge.
      let run = [], stuck = [];
      for (const t of v.ts) { if (bad.includes(t)) continue; if (t.soc_start === t.soc_end) { if (t.gps_km >= 1) run.push(t); } else { if (run.length >= 3) stuck = stuck.concat(run); run = []; } }
      if (run.length >= 3) stuck = stuck.concat(run);
      const okTrips = v.ts.filter((t) => !bad.includes(t) && !stuck.includes(t));
      const sohAll = sohOf(v.ts), sohOk = sohOf(okTrips);
      if (sohOk != null) sohClean.push({ key: v.key, pid: v.pid, soh: sohOk });
      v.sohAll = sohAll; v.sohOk = sohOk;
      if (stuck.length) { stats.stuckTrips = stats.stuckTrips.concat(stuck); const ds = [...new Set(stuck.map((t) => t.day))]; flags.push({ check: "stuck", key: v.key, ids: v.g.ids, fig: "Battery health", why: `${stuck.length} trips on days ${ds[0]} to ${ds[ds.length - 1]} read 100% at start and end. With them the battery looks ${Math.round(100 * sohAll)}% healthy; from the other trips it is ${Math.round(100 * sohOk)}%.` }); }
      // Check 5: offline gaps: 2 or more consecutive days with no heartbeat, or a zero-hour heartbeat.
      const online = new Set(v.bs.filter((b) => b.online_h > 0).map((b) => b.day)), tripDays = new Set(v.ts.map((t) => t.day));
      let gaps = [], cur = [];
      for (let d = 1; d <= DAYS + 1; d++) { if (d <= DAYS && !online.has(d)) cur.push(d); else { if (cur.length >= 2) gaps.push(cur); cur = []; } }
      const gapDays = gaps.flat(); const blind = gapDays.filter((d) => !tripDays.has(d));
      stats.unknownDays += blind.length;
      if (gaps.length) {
        const revBlind = sum(v.lg.filter((l) => blind.includes(l.day)), (l) => l.revenue), withTrips = gapDays.length - blind.length;
        let why = "No heartbeat on " + gaps.map((g) => `days ${g[0]} to ${g[g.length - 1]}`).join(" and ") + ".";
        if (withTrips) why += ` Trips were still uploaded for ${withTrips} of those days, so use is known, but position, alerts and battery readings were not live.`;
        if (blind.length) why += revBlind > 0 ? ` On ${blind.length} day${blind.length === 1 ? "" : "s"} with no trips logged the ledger still took ${revBlind.toFixed(2)}, so the vehicle was working; counting those days as idle understates use.` : ` ${blind.length} day${blind.length === 1 ? " has" : "s have"} no trips and no revenue, so ${blind.length === 1 ? "it is" : "they are"} left out as unknown rather than counted as idle.`;
        flags.push({ check: "gap", key: v.key, ids: v.g.ids, fig: revBlind > 0 ? "Utilisation" : "Live monitoring", why });
      }
      // Check 6: trip fares against the payments ledger, on days with logged trips.
      const fareDays = {}; v.ts.forEach((t) => (fareDays[t.day] = (fareDays[t.day] || 0) + t.fare));
      const f = sum(Object.values(fareDays), (x) => x), l = sum(v.lg.filter((x) => fareDays[x.day] !== undefined), (x) => x.revenue);
      const gapPct = f > 0 ? (100 * (f - l)) / f : 0;
      if (Math.abs(gapPct) > opt.tol) flags.push({ check: "rev", key: v.key, ids: v.g.ids, fig: "Revenue", why: `Trip fares add up to ${f.toFixed(2)} but the ledger shows ${l.toFixed(2)} on the same days (${gapPct.toFixed(1)}% less). Revenue per trip from the trip log overstates what was paid.` });
      v.fareGap = gapPct;
    }
    const clean = { vehicles: veh.length };
    clean.vdays = clean.vehicles * DAYS - stats.unknownDays;
    clean.trips = D.trips.length - stats.phantom.length; clean.km = raw.km - sum(stats.phantom, (t) => t.gps_km);
    clean.rev = sum(D.ledger, (l) => l.revenue); clean.revDays = clean.vehicles * DAYS; clean.odo = stats.odoKm;
    clean.soh = sum(sohClean, (x) => x.soh) / sohClean.length; clean.weak = sohClean.filter((x) => x.soh < WEAK).length;
    const ts = Object.values(D.trueSoh);
    const truth = { vehicles: 29, vdays: 29 * DAYS, trips: D.truth.trips, km: D.truth.km, rev: clean.rev, odo: D.truth.odoKm, soh: sum(ts, (x) => x) / ts.length, weak: ts.filter((x) => x < WEAK).length };
    // Score the checks against what was planted (known only because the data is synthetic).
    const pidOf = (ids) => byId[ids[0]].pid;
    const checks = ["dup", "odo", "trip", "stuck", "gap", "rev"].map((c) => { const pl = PLANTED.find((p) => p.check === c); const got = [...new Set(flags.filter((x) => x.check === c).map((x) => pidOf(x.ids)))]; return { c, pl, hit: got.filter((p) => pl.vehicles.includes(p)).length, miss: pl.vehicles.filter((p) => !got.includes(p)).length, extra: got.filter((p) => !pl.vehicles.includes(p)) }; });
    return { raw, clean, truth, flags, veh, checks, sohClean, stats };
  }

  // ---- Rendering ----
  const NAMES = { dup: "Duplicate vehicle IDs", odo: "Odometer reset", trip: "Impossible or phantom trip", stuck: "Stuck battery reading", gap: "Offline gap", rev: "Trips that do not match revenue" };
  const fmt = (x, k) => (k === "pct" ? (100 * x).toFixed(1) + "%" : k === 2 ? x.toFixed(2) : k === 1 ? x.toFixed(1) : Math.round(x).toLocaleString("en-GB"));
  function heat(A) {
    const rows = D.reg.map((x) => x.id), cw = 22, ch = 15, lw = 62, W = lw + DAYS * cw, H = 18 + rows.length * ch;
    const kmDay = {}; D.trips.forEach((t) => { const k = t.vehicle + "|" + t.day; kmDay[k] = (kmDay[k] || 0) + t.gps_km; });
    const online = new Set(D.beats.filter((b) => b.online_h > 0).map((b) => b.vehicle + "|" + b.day));
    const flagged = {}; A.flags.forEach((f) => f.ids.forEach((id) => (flagged[id] = (flagged[id] || []).concat(f.check))));
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Logged kilometres per vehicle per day">`;
    for (let d = 1; d <= DAYS; d++) if (d % 7 === 1) s += `<text x="${lw + (d - 1) * cw + 2}" y="11" font-size="9" fill="#5d6170">day ${d}</text>`;
    rows.forEach((id, i) => {
      const y = 16 + i * ch;
      s += `<text x="0" y="${y + 11}" font-size="9.5" font-family="ui-monospace,Menlo,monospace" fill="${flagged[id] ? "#b3261e" : "#17181c"}">${id}</text>`;
      for (let d = 1; d <= DAYS; d++) {
        const k = kmDay[id + "|" + d] || 0, on = online.has(id + "|" + d), x = lw + (d - 1) * cw;
        const fill = !on && !k ? "#ecebe5" : k ? `rgba(47,91,234,${Math.min(1, 0.12 + k / 45).toFixed(2)})` : "#ffffff";
        const odd = (!on && k > 0) || (id === "ZV-9012" && d === 9);
        s += `<rect x="${x}" y="${y}" width="${cw - 2}" height="${ch - 2}" rx="2" fill="${fill}" stroke="${odd ? "#b3261e" : "#e3e1da"}" stroke-width="${odd ? 1.6 : 0.6}"><title>${id} day ${d}: ${r1(k)} km logged${on ? "" : ", no heartbeat"}</title></rect>`;
      }
    });
    return s + "</svg>";
  }

  function render() {
    const opt = { speed: +$("ayf-speed").value || 45, tol: +$("ayf-tol").value || 15 };
    $("ayf-speed-v").textContent = opt.speed; $("ayf-tol-v").textContent = opt.tol;
    const A = analyse(opt), R = A.raw, C = A.clean, T = A.truth;
    const rows = [
      ["Vehicles in the portfolio", R.vehicles, C.vehicles, T.vehicles, 0],
      ["Trips per vehicle-day", R.trips / R.vdays, C.trips / C.vdays, T.trips / T.vdays, 2],
      ["Km per vehicle-day (trip log)", R.km / R.vdays, C.km / C.vdays, T.km / T.vdays, 1],
      ["Odometer km in the month, fleet", R.odo, C.odo, T.odo, 0],
      ["Revenue per vehicle-day", R.rev / R.vdays, C.rev / C.revDays, T.rev / T.vdays, 2],
      ["Revenue per trip", R.rev / R.trips, C.rev / C.trips, T.rev / T.trips, 2],
      ["Mean battery state of health", R.soh, C.soh, T.soh, "pct"],
      ["Vehicles below 75% health", R.weak, C.weak, T.weak, 0],
    ];
    $("ayf-metrics").innerHTML = `<table><tr><th>Figure for the month</th><th>Raw export</th><th>After checks</th><th>True value</th></tr>${rows.map(([n, a, b, t, k]) => { const off = (x) => Math.abs(x - t) > Math.abs(t) * 0.02 + (k === 0 ? 0.5 : 0); return `<tr><td>${n}</td><td class="mono" style="${off(a) ? "color:var(--bad)" : ""}">${fmt(a, k)}</td><td class="mono" style="${off(b) ? "color:var(--warn)" : "color:var(--good)"}">${fmt(b, k)}</td><td class="mono">${fmt(t, k)}</td></tr>`; }).join("")}</table><div class="note small" style="margin:6px 10px">Red: raw figure more than 2% off the truth. The true column exists only because the data is synthetic. Revenue after checks comes from the payments ledger, not trip fares. Days with no heartbeat and no trips are left out of the vehicle-day count.</div>`;
    const order = ["dup", "odo", "trip", "stuck", "gap", "rev"];
    const byV = {}; A.flags.forEach((f) => (byV[f.key] = (byV[f.key] || []).concat(f)));
    const keys = Object.keys(byV).sort((a, b) => a.localeCompare(b));
    $("ayf-list").innerHTML = keys.length ? keys.map((k) => `<div class="case fail"><div class="meta"><b class="mono">${esc(k)}</b> · do not rely on: ${[...new Set(byV[k].map((f) => f.fig))].map((x) => `<span class="pill bad">${esc(x)}</span>`).join(" ")}</div>${byV[k].sort((a, b) => order.indexOf(a.check) - order.indexOf(b.check)).map((f) => `<div class="small" style="margin-top:4px"><b>${NAMES[f.check]}.</b> ${esc(f.why)}</div>`).join("")}</div>`).join("") : '<div class="note">No vehicle flagged.</div>';
    $("ayf-checks").innerHTML = `<table><tr><th>Check</th><th>Planted problem</th><th>Caught</th><th>False alarms</th></tr>${A.checks.map((c) => `<tr><td>${NAMES[c.c]}</td><td class="small">${esc(c.pl.what)}</td><td>${c.miss ? '<span class="pill bad">missed</span>' : '<span class="pill good">yes</span>'}</td><td>${c.extra.length ? `<span class="pill warn">${c.extra.length}</span>` : "0"}</td></tr>`).join("")}</table>`;
    const nVeh = new Set(A.flags.map((f) => f.key)).size, fa = sum(A.checks, (c) => c.extra.length), caught = A.checks.filter((c) => !c.miss).length;
    $("ayf-sum").innerHTML = `<div class="grid3"><div class="card"><div class="label">Vehicles to hold back</div><div class="stat">${nVeh}<small> of ${C.vehicles}</small></div><div class="note">Registered IDs ${R.vehicles}, physical vehicles ${C.vehicles}.</div></div><div class="card"><div class="label">Planted problems caught</div><div class="stat">${caught}/6</div><div class="note">${fa ? `<span style="color:var(--warn)">${fa} false alarm${fa === 1 ? "" : "s"}</span> at these settings.` : "No false alarms at these settings."}</div></div>${(() => { const w = A.veh.filter((v) => v.sohAll != null && v.sohOk != null).sort((a, b) => (b.sohAll - b.sohOk) - (a.sohAll - a.sohOk))[0]; if (!w) return `<div class="card"><div class="label">Battery health</div><div class="note">Not enough trips left to estimate.</div></div>`; return `<div class="card"><div class="label">Battery health, ${esc(w.key)}</div><div class="stat">${fmt(w.sohAll, "pct")} <small>→ ${fmt(w.sohOk, "pct")}</small></div><div class="note">Raw trips vs trips with a moving battery reading; true ${fmt(D.trueSoh[w.pid], "pct")}. Fleet below 75%: raw ${R.weak}, checked ${C.weak}, true ${T.weak}.</div></div>`; })()}</div>`;
    $("ayf-heat").innerHTML = heat(A) + `<div class="note small">Each cell is one registered ID on one day; darker blue means more logged kilometres. Grey: no heartbeat and no trips. Red outline: trips logged on a day with no heartbeat, or the phantom trip.</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("ayf-src").innerHTML = `<div class="note small">${esc(OPERATOR)}: ${D.reg.length} registered IDs, ${D.trips.length.toLocaleString("en-GB")} logged trips, ${D.beats.length} daily heartbeats and ${D.ledger.length} ledger rows over ${DAYS} days. All invented; money is in an unnamed made-up unit.</div><pre style="max-height:220px">${esc("trip log (first 3 rows)\n" + D.trips.slice(0, 3).map((t) => JSON.stringify(t)).join("\n") + "\n\nheartbeat (first 2 rows)\n" + D.beats.slice(0, 2).map((t) => JSON.stringify(t)).join("\n") + "\n\nledger (first 2 rows)\n" + D.ledger.slice(0, 2).map((t) => JSON.stringify(t)).join("\n") + "\n\nregistry (last 2 rows)\n" + D.reg.slice(-2).map((t) => JSON.stringify({ id: t.id, frame: t.frame, model: t.model })).join("\n"))}</pre>`;
    ["ayf-speed", "ayf-tol"].forEach((id) => ($(id).oninput = render));
    $("ayf-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ operator: OPERATOR, registry: D.reg.map((x) => ({ id: x.id, frame: x.frame, model: x.model })), trips: D.trips, heartbeats: D.beats, ledger: D.ledger }, null, 1)], { type: "application/json" })); a.download = "synthetic-fleet-telemetry.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    render();
  });
})();
