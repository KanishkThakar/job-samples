/* Weighbridge record reconciliation test set (demo). One synthetic day at a grain terminal, a quarry with a loader
   scale and a waste transfer station: truck scale tickets, loader scale tickets, e-waybills and a fleet tare register,
   with problems planted on purpose and odd records that are in fact correct. Each waybill is marked with the right
   tickets and net tonnage. Every matcher version is real code: it pairs tickets to waybills, computes net tonnage,
   raises alerts, and is scored on matches, tonnage, errors caught, false alarms and the money it would put on invoices.
   Every site, firm, truck, plate, price and weight is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const q = (w) => Math.round(w * 50) / 50;                 // truck scale resolution 20 kg
  const r2 = (w) => Math.round(w * 100) / 100;
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const T = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
  const eur = (x) => "€" + (Math.round(x) || 0).toLocaleString("en-US");

  // Simplified placeholder rules (synthetic contract terms, not legal or trade values)
  const BASE_M = 14.0;                                       // grain base moisture %, shrink = net * (100 - m) / (100 - base)
  const TOL = 0.02;                                          // tonnage counted right within 20 kg
  const SITES = {
    VGT: { name: "Varnelle Grain Terminal", flow: "Grain", truck: true },
    OSQ: { name: "Ostrik Quarry", flow: "Aggregates", truck: true },
    OSN: { name: "Ostrik Quarry north pit", flow: "Aggregates", truck: false },
    BWS: { name: "Brenmoor Waste Transfer Station", flow: "Waste", truck: true },
  };
  const PRICE = { "Feed wheat": 198, "Malting barley": 226, "Crushed limestone 0/32": 11.4, "Gravel 16/32": 13.8, "Mixed construction waste": 96, "Garden waste": 44 };
  const REG = [
    ["904 OKR", "Tarnvik Haulage", 13.42, "2026-04-02"], ["911 PLE", "Tarnvik Haulage", 14.0, "2026-05-19"], ["913 ARV", "Lumora Freight", 13.76, "2026-03-08"],
    ["935 TMB", "Lumora Freight", 14.3, "2026-06-11"], ["940 GUD", "Peltvara Transport", 13.1, "2026-02-27"],
    ["915 BKT", "Peltvara Transport", 14.6, "2026-01-15"], ["916 BKT", "Peltvara Transport", 14.62, "2026-01-15"], ["921 RVA", "Tarnvik Haulage", 14.2, "2024-03-11"],
    ["927 HSN", "Lumora Freight", 14.06, "2026-07-30"], ["931 KLO", "Lumora Freight", 14.78, "2026-05-02"],
    ["938 LXE", "Peltvara Transport", 12.48, "2026-03-21"], ["944 NRA", "Tarnvik Haulage", 11.94, "2026-08-14"], ["952 DMS", "Lumora Freight", 11.2, "2025-01-20"], ["957 WLT", "Peltvara Transport", 11.72, "2026-06-02"],
  ].map(([plate, haulier, tare, date]) => ({ plate, haulier, tare, date }));
  const REGP = Object.fromEntries(REG.map((x) => [x.plate, x]));

  // ---- Build the day: tickets, loader tickets, waybills, and the hand marks ----
  function build() {
    const r = rng(20260915), tickets = [], loaders = [], wbs = [];
    const tk = (site, time, plate, kind, w, extra) => { const t = { site, time: T(time), plate, kind, w: q(w), ...(extra || {}) }; tickets.push(t); return t; };
    const ld = (time, buckets, total) => { const l = { site: "OSQ", time: T(time), buckets, w: r2(total) }; loaders.push(l); return l; };
    const wb = (site, created, plate, sender, receiver, assortment, declared, gold, note) => { const w = { site, created: T(created), plate, sender, receiver, carrier: (REGP[plate] || { haulier: "Sarvik Hire" }).haulier, assortment, declared: r2(declared), note: note || "", gold }; wbs.push(w); return w; };
    const shrink = (m) => (m > BASE_M ? (100 - m) / (100 - BASE_M) : 1);
    const dev = (a) => 1 + (r() * 2 - 1) * a;
    // Grain: weighed in loaded (gross) and out empty (tare); lab moisture on the in-ticket
    const grain = (plate, inTime, sender, assortment, o) => {
      o = o || {}; const net0 = o.net0 || 19 + 5 * r(), tareW = q(o.tare || REGP[plate].tare + (r() - 0.5) * 0.2), m = o.m || +(14 + 3 * r()).toFixed(1);
      const g = tk("VGT", inTime, plate, "gross", tareW + net0, { m });
      const t = tk("VGT", hm(T(inTime) + 13 + Math.floor(6 * r())), plate, "tare", tareW);
      const n0 = g.w - t.w, net = r2(n0 * shrink(m));
      return wb("VGT", hm(T(inTime) - 40 - Math.floor(30 * r())), plate, sender, "Varnelle Grain Terminal", assortment, n0 * dev(0.03), { tickets: [g, t], net }, o.note);
    };
    for (const a of [["911 PLE", "07:40", "Mirrow Farm", "Feed wheat"], ["935 TMB", "08:30", "Tolvane Farm", "Malting barley"], ["904 OKR", "09:20", "Essby Farm", "Feed wheat"],
      ["911 PLE", "09:55", "Mirrow Farm", "Feed wheat"], ["940 GUD", "12:40", "Kallow Farm", "Malting barley"], ["913 ARV", "15:00", "Essby Farm", "Feed wheat"]]) grain(...a);
    { // planted: weighed twice on the way in; the first reading was taken with the rear axle still on the ramp
      const g0 = tk("VGT", "10:02", "940 GUD", "gross", 31.48, { m: 15.2 }), g = tk("VGT", "10:04", "940 GUD", "gross", 33.92, { m: 15.2 }), t = tk("VGT", "10:21", "940 GUD", "tare", 13.1);
      wb("VGT", "09:05", "940 GUD", "Kallow Farm", "Varnelle Grain Terminal", "Malting barley", 21.1, { tickets: [g, t], net: r2((g.w - t.w) * shrink(15.2)), issue: "duplicate_weighing", why: "Two in-weighings two minutes apart: the 10:02 reading caught the truck half on the ramp. Keep the 10:04 reading." }); void g0;
    }
    { // planted: moisture shrink already entered as a ticket deduction; applying the moisture rule again deducts twice
      const g = tk("VGT", "11:48", "911 PLE", "gross", 34.6, { m: 18.5, ded: 1.08 }), t = tk("VGT", "12:05", "911 PLE", "tare", 14.02);
      wb("VGT", "11:00", "911 PLE", "Mirrow Farm", "Varnelle Grain Terminal", "Feed wheat", 20.9, { tickets: [g, t], net: r2(g.w - t.w - 1.08), issue: "moisture_double", why: "At 18.5% moisture the operator already deducted 1.08 t on the ticket. Net is gross - tare - 1.08, with no second shrink." });
    }
    { // planted: camera read the letter O for the digit 0 on the in-weighing
      const g = tk("VGT", "13:16", "9O4 OKR", "gross", 32.86, { m: 14.6 }), t = tk("VGT", "13:30", "904 OKR", "tare", 13.44);
      wb("VGT", "12:30", "904 OKR", "Essby Farm", "Varnelle Grain Terminal", "Feed wheat", 19.7, { tickets: [g, t], net: r2((g.w - t.w) * shrink(14.6)), issue: "plate_misread", why: "In-weighing plate read as 9O4 OKR (letter O). Same truck as the 13:30 out-weighing." });
    }
    { // trap: two real short-haul trips by the same truck within an hour
      const g1 = tk("VGT", "08:10", "913 ARV", "gross", 34.3, { m: 15.8 }), t1 = tk("VGT", "08:24", "913 ARV", "tare", 13.8);
      const g2 = tk("VGT", "08:52", "913 ARV", "gross", 33.62, { m: 15.6 }), t2 = tk("VGT", "09:05", "913 ARV", "tare", 13.78);
      wb("VGT", "07:20", "913 ARV", "Tolvane Farm", "Varnelle Grain Terminal", "Feed wheat", 20.2, { tickets: [g1, t1], net: r2((g1.w - t1.w) * shrink(15.8)), trap: "Two real trips 42 minutes apart from a field 6 km away; each has its own in and out weighing." });
      wb("VGT", "08:30", "913 ARV", "Tolvane Farm", "Varnelle Grain Terminal", "Feed wheat", 19.9, { tickets: [g2, t2], net: r2((g2.w - t2.w) * shrink(15.6)), trap: "Second real trip of 913 ARV, not a duplicate of the 08:10 weighing." }, "Second load from the same field.");
    }
    { // trap: moisture below base, so no deduction (and no bonus weight)
      const g = tk("VGT", "11:10", "935 TMB", "gross", 36.72, { m: 13.2 }), t = tk("VGT", "11:26", "935 TMB", "tare", 14.32);
      wb("VGT", "10:20", "935 TMB", "Tolvane Farm", "Varnelle Grain Terminal", "Malting barley", 22.6, { tickets: [g, t], net: r2(g.w - t.w), trap: "13.2% is below the 14% base: no shrink. Applying the formula anyway adds weight the farm never delivered." });
    }
    // Aggregates: loader scale ticket per waybill, then the loaded truck crosses the truck scale (gross); tare from a same-day tare weighing or the register
    const morning = { "921 RVA": tk("OSQ", "06:58", "921 RVA", "tare", 14.86), "918 BKT": tk("OSQ", "07:05", "918 BKT", "tare", 14.52) };
    const quarry = (plate, gTime, receiver, assortment, o) => {
      o = o || {}; const tareT = morning[plate], tareW = tareT ? tareT.w : REGP[plate].tare, net = o.net || 24 + 3 * r();
      const g = tk("OSQ", gTime, plate, "gross", tareW + net), n = r2(g.w - tareW), lt = o.loader || n * dev(0.012);
      const L = ld(hm(T(gTime) - 8 - Math.floor(5 * r())), 5 + Math.floor(3 * r()), lt);
      const w = wb("OSQ", hm(L.time - 2), plate, "Ostrik Quarry", receiver, assortment, L.w, { tickets: [g, tareT || "stored:" + plate, L], net: n, issue: o.issue, why: o.why, trap: o.trap }, o.note);
      L.wb = w; return w;
    };
    for (const a of [["915 BKT", "07:20", "Quorrin Roads", "Crushed limestone 0/32"], ["916 BKT", "08:15", "Brisdon Civils", "Gravel 16/32"], ["931 KLO", "08:40", "Quorrin Roads", "Crushed limestone 0/32"],
      ["915 BKT", "09:05", "Brisdon Civils", "Crushed limestone 0/32"], ["927 HSN", "11:30", "Quorrin Roads", "Gravel 16/32"]]) quarry(...a);
    const stale = "Register tare 14.20 t dates from March 2024; the truck was tared at 06:58 today at 14.86 t (crane fitted since). Use today's tare.";
    quarry("921 RVA", "07:30", "Quorrin Roads", "Crushed limestone 0/32", { issue: "stale_tare", why: stale });
    quarry("921 RVA", "09:50", "Brisdon Civils", "Gravel 16/32", { issue: "stale_tare", why: stale });
    quarry("931 KLO", "10:55", "Brisdon Civils", "Crushed limestone 0/32", { net: 25.1, loader: 27.4, issue: "loader_gap", why: "Loader scale 27.40 t against 25.10 t on the truck scale (9.2%): one bucket counted twice. The truck scale governs." });
    quarry("915 BKT", "11:40", "Quorrin Roads", "Gravel 16/32", { net: 25.42, loader: 25.83, trap: "Loader 25.83 t against truck 25.42 t is a 1.6% gap, inside the 2% site tolerance (synthetic). Nothing to fix." });
    quarry("918 BKT", "08:05", "Brisdon Civils", "Crushed limestone 0/32", { trap: "Hired truck, not yet in the fleet register. It was tared at 07:05 today, so the net is sound." , note: "Hired truck." });
    { // planted: one load, two waybills (two customer orders on one truck)
      const tareT = "stored:927 HSN", g = tk("OSQ", "10:12", "927 HSN", "gross", 40.46), La = ld("10:01", 4, 14.1), Lb = ld("10:03", 4, 12.25), n = r2(g.w - REGP["927 HSN"].tare);
      const why = `One crossing of the truck scale (net ${n.toFixed(2)} t) carries two orders. Split it by the loader shares, 14.10 and 12.25 t.`;
      La.wb = wb("OSQ", "10:00", "927 HSN", "Ostrik Quarry", "Quorrin Roads", "Crushed limestone 0/32", 14.1, { tickets: [g, tareT, La], net: r2(n * 14.1 / 26.35), issue: "split_load", why });
      Lb.wb = wb("OSQ", "10:02", "927 HSN", "Ostrik Quarry", "Brisdon Civils", "Crushed limestone 0/32", 12.25, { tickets: [g, tareT, Lb], net: r2(n * 12.25 / 26.35), issue: "split_load", why });
    }
    { // trap: satellite pit with a loader scale only
      const L = ld("10:30", 6, 24.6); L.site = "OSN";
      L.wb = wb("OSN", "10:28", "916 BKT", "Ostrik Quarry", "Quorrin Roads", "Gravel 16/32", 24.6, { tickets: [L], net: 24.6, trap: "Loaded at the north pit, which has a loader scale and no truck scale (synthetic). The loader total is the weight of record." }, "Loaded at north pit.");
    }
    // Waste: weighed in loaded (gross), out empty (tare)
    const waste = (plate, inTime, sender, assortment, o) => {
      o = o || {}; const tareW = q(o.tare || REGP[plate].tare + (r() - 0.5) * 0.1), net = o.net || 5 + 5 * r();
      const g = tk("BWS", inTime, o.read || plate, "gross", tareW + net), t = o.noOut ? null : tk("BWS", hm(T(inTime) + 14 + Math.floor(6 * r())), plate, "tare", tareW);
      return wb("BWS", hm(T(inTime) - 30 - Math.floor(50 * r())), plate, sender, "Brenmoor Waste Transfer Station", assortment, o.declared || (g.w - tareW) * dev(0.08), { tickets: [g, t], net: r2(g.w - tareW) }, o.note);
    };
    for (const a of [["938 LXE", "07:50", "Kelvik Demolition", "Mixed construction waste"], ["944 NRA", "08:45", "Sarnby Skips", "Mixed construction waste"], ["957 WLT", "09:10", "Orrel Grounds Care", "Garden waste"],
      ["938 LXE", "14:05", "Kelvik Demolition", "Mixed construction waste"]]) waste(...a);
    const dms1 = waste("952 DMS", "08:20", "Kelvik Demolition", "Mixed construction waste", { tare: 11.86 });
    { // planted: second trip left by the other gate, no out-weighing; the register tare is old
      const g = tk("BWS", "13:20", "952 DMS", "gross", 20.14), t = dms1.gold.tickets[1];
      wb("BWS", "12:35", "952 DMS", "Kelvik Demolition", "Brenmoor Waste Transfer Station", "Mixed construction waste", 8.6, { tickets: [g, t], net: r2(g.w - t.w), issue: "stale_tare", why: "No out-weighing on the second trip. Register tare 11.20 t is from January 2025; the same truck weighed out empty at 11.86 t this morning. Use that." });
    }
    { // planted: re-weigh on the way in after the barrier did not open
      const g0 = tk("BWS", "11:31", "944 NRA", "gross", 18.64), g = tk("BWS", "11:37", "944 NRA", "gross", 18.62), t = tk("BWS", "11:52", "944 NRA", "tare", 11.94);
      wb("BWS", "10:50", "944 NRA", "Sarnby Skips", "Brenmoor Waste Transfer Station", "Mixed construction waste", 6.9, { tickets: [g, t], net: r2(g.w - t.w), issue: "duplicate_weighing", why: "Barrier stayed shut; the driver reversed out of the queue and drove on again six minutes later. One load: keep the second reading." }); void g0;
    }
    { // planted: B read for 8
      const g = tk("BWS", "09:40", "93B LXE", "gross", 22.36), t = tk("BWS", "09:58", "938 LXE", "tare", 12.48);
      wb("BWS", "08:55", "938 LXE", "Kelvik Demolition", "Brenmoor Waste Transfer Station", "Mixed construction waste", 10.2, { tickets: [g, t], net: r2(g.w - t.w), issue: "plate_misread", why: "In-weighing plate read as 93B LXE (letter B for 8). Same truck as the 09:58 out-weighing." });
    }
    { // trap: driver's estimate far from the scale; the scale is right
      const g = tk("BWS", "15:10", "957 WLT", "gross", 17.84), t = tk("BWS", "15:24", "957 WLT", "tare", 11.72);
      wb("BWS", "14:20", "957 WLT", "Orrel Grounds Care", "Brenmoor Waste Transfer Station", "Garden waste", 8.0, { tickets: [g, t], net: r2(g.w - t.w), trap: "Declared 8.00 t was the driver's guess; light garden waste nets 6.12 t. The weighing is right, nothing to fix." }, "Driver estimate.");
    }
    tickets.sort((a, b) => a.time - b.time || a.site.localeCompare(b.site)).forEach((t, i) => (t.id = "T-" + (91001 + i)));
    loaders.sort((a, b) => a.time - b.time).forEach((l, i) => (l.id = "L-" + (95001 + i)));
    wbs.sort((a, b) => a.created - b.created || a.plate.localeCompare(b.plate)).forEach((w, i) => (w.id = "WB-" + (93101 + i)));
    const ref = (x) => (typeof x === "string" ? x : x.id);
    for (const w of wbs) { w.gold.tickets = w.gold.tickets.map(ref).sort(); }
    for (const l of loaders) l.wbId = l.wb.id;
    return { tickets, loaders, wbs };
  }
  const DAY = build(), TK = DAY.tickets, LD = DAY.loaders, WB = DAY.wbs;
  const GOLD = Object.fromEntries(WB.map((w) => [w.id, w.gold]));

  // ---- Matcher versions (synthetic; each runs on the raw tickets and waybills) ----
  const loadersOf = (w) => LD.filter((l) => l.wbId === w.id);
  const factor = (m, floor) => (floor && m <= BASE_M ? 1 : (100 - m) / (100 - BASE_M));
  const VERSIONS = {
    "Declared quantity only": () => Object.fromEntries(WB.map((w) => [w.id, { tickets: [], net: w.declared, alerts: [] }])),
    "Matcher v1": () => {
      const out = {}, dupOf = {}, dropped = new Set(), last = {};
      for (const t of TK) { const k = t.site + t.plate + t.kind; if (last[k] && t.time - last[k].time <= 60) { dropped.add(t.id); dupOf[last[k].id] = t.id; } else last[k] = t; }
      for (const w of WB) {
        const A = [], L = loadersOf(w), res = { tickets: L.map((l) => l.id), net: null, alerts: A }; out[w.id] = res;
        if (!SITES[w.site].truck) { res.net = r2(L.reduce((a, l) => a + l.w, 0)); A.push("missing_weighing"); continue; }
        const mine = TK.filter((t) => t.site === w.site && t.plate === w.plate && !dropped.has(t.id));
        const g = mine.find((t) => t.kind === "gross" && t.time > w.created);
        if (!g) { A.push("missing_weighing"); continue; }
        const t = mine.find((x) => x.kind === "tare" && x.time > g.time), stored = REGP[w.plate];
        if (!t && !stored) { res.tickets.push(g.id); A.push("no_tare"); continue; }
        res.tickets.push(g.id, t ? t.id : "stored:" + w.plate);
        let net = g.w - (t ? t.w : stored.tare);
        if (g.m != null) net = (net - (g.ded || 0)) * factor(g.m, false);
        res.net = r2(net);
        if (dupOf[g.id]) A.push("duplicate_weighing");
        if (Math.abs(w.declared - res.net) / res.net > 0.1) A.push("declared_gap");
      }
      for (const r of Object.values(out)) r.tickets.sort();
      return out;
    },
    "Matcher v2": () => {
      const out = {}, known = new Set([...REG.map((x) => x.plate), ...WB.map((w) => w.plate)]), plate = {}, repaired = new Set(), voided = new Set(), reweigh = new Set();
      const SW = { O: "0", 0: "O", B: "8", 8: "B", I: "1", 1: "I", S: "5", 5: "S" };
      for (const t of TK) {                                                    // 1. plate repair: one confusable character, one known candidate
        plate[t.id] = t.plate; if (known.has(t.plate)) continue;
        const c = new Set(); [...t.plate].forEach((ch, i) => { if (SW[ch] !== undefined) { const p = t.plate.slice(0, i) + SW[ch] + t.plate.slice(i + 1); if (known.has(p)) c.add(p); } });
        if (c.size === 1) { plate[t.id] = [...c][0]; repaired.add(t.id); }
      }
      const by = {}; for (const t of TK) (by[t.site + plate[t.id]] = by[t.site + plate[t.id]] || []).push(t);
      for (const ts of Object.values(by)) ts.forEach((t, i) => { const n = ts[i + 1]; if (n && n.kind === t.kind && n.time - t.time <= 5) { voided.add(t.id); reweigh.add(n.id); } }); // 2. re-weigh: keep the last reading
      const claims = {};
      for (const w of WB) {
        const A = [], L = loadersOf(w), res = { tickets: L.map((l) => l.id), net: null, alerts: A }; out[w.id] = res;
        if (!SITES[w.site].truck) { res.net = r2(L.reduce((a, l) => a + l.w, 0)); continue; }
        const mine = (by[w.site + w.plate] || []).filter((t) => !voided.has(t.id));
        const g = mine.find((t) => t.kind === "gross" && t.time > w.created && t.time - w.created <= 240);
        if (!g) { A.push("missing_weighing"); continue; }
        const next = mine.find((t) => t.kind === "gross" && t.time > g.time), after = mine.find((t) => t.kind === "tare" && t.time > g.time && t.time - g.time <= 60 && (!next || t.time < next.time));
        const before = mine.filter((t) => t.kind === "tare" && t.time < g.time).pop(), stored = REGP[w.plate];
        let tare = null, tid;
        if (after) { tare = after.w; tid = after.id; }
        else if (before) { tare = before.w; tid = before.id; if (stored && Math.abs(stored.tare - before.w) > 0.2) A.push("stale_tare"); }
        else if (stored) { tare = stored.tare; tid = "stored:" + w.plate; }
        if (tare == null) { res.tickets.push(g.id); A.push("no_tare"); continue; }
        res.tickets.push(g.id, tid);
        if (repaired.has(g.id) || repaired.has(tid)) A.push("plate_misread");
        if (reweigh.has(g.id)) A.push("duplicate_weighing");
        let net = g.w - tare;
        if (g.m != null) {
          const sh = net - net * factor(g.m, true);
          if (g.ded) { if (Math.abs(g.ded - sh) <= 0.05) { A.push("moisture_double"); net -= g.ded; } else net = (net - g.ded) * factor(g.m, true); }
          else net *= factor(g.m, true);
        }
        res.net = r2(net); res.gross = g.id;
        (claims[g.id] = claims[g.id] || []).push(w);
        const lt = L.reduce((a, l) => a + l.w, 0);
        if (lt && Math.abs(lt - net) / net > 0.015) res.gapCheck = lt;           // checked after splits below
      }
      for (const ws of Object.values(claims)) {                                 // 3. one gross ticket claimed by several waybills: split by loader shares
        if (ws.length > 1) {
          const sh = ws.map((w) => loadersOf(w).reduce((a, l) => a + l.w, 0) || w.declared), tot = sh.reduce((a, b) => a + b, 0), net = out[ws[0].id].net;
          ws.forEach((w, i) => { const r = out[w.id]; r.net = r2(net * sh[i] / tot); r.alerts.push("split_load"); delete r.gapCheck; });
        }
      }
      for (const r of Object.values(out)) { if (r.gapCheck) r.alerts.push("loader_gap"); delete r.gapCheck; delete r.gross; r.tickets.sort(); }
      return out;
    },
  };

  // ---- Scoring ----
  const ISSUE = { duplicate_weighing: "Weighed twice", stale_tare: "Stale tare", loader_gap: "Loader vs truck scale gap", moisture_double: "Moisture deducted twice", plate_misread: "Misread plate", split_load: "Split load", missing_weighing: "No weighing found", no_tare: "No tare", declared_gap: "Declared vs weighed gap" };
  function score(res) {
    const rows = WB.map((w) => {
      const g = w.gold, v = res[w.id] || { tickets: [], net: null, alerts: [] }, alerts = Array.isArray(v.alerts) ? v.alerts : [];
      const match = JSON.stringify((v.tickets || []).slice().sort()) === JSON.stringify(g.tickets);
      const net = v.net == null || !Number.isFinite(+v.net) ? null : +v.net, ton = net != null && Math.abs(net - g.net) <= TOL + 1e-9;
      const diff = net == null ? null : net - g.net, eurDiff = net == null ? 0 : diff * PRICE[w.assortment];
      return { w, g, v, alerts, match, net, ton, diff, eurDiff, caught: !!g.issue && alerts.includes(g.issue), alarm: !g.issue && alerts.length > 0 };
    });
    const planted = rows.filter((r) => r.g.issue);
    const fam = {}; for (const r of planted) { const f = (fam[r.g.issue] = fam[r.g.issue] || { planted: 0, caught: 0, match: 0, ton: 0 }); f.planted++; f.caught += r.caught; f.match += r.match; f.ton += r.ton; }
    const over = rows.filter((r) => r.eurDiff > 0).reduce((a, r) => a + r.eurDiff, 0), under = -rows.filter((r) => r.eurDiff < 0).reduce((a, r) => a + r.eurDiff, 0);
    return { rows, planted, fam, matched: rows.filter((r) => r.match).length, tonRight: rows.filter((r) => r.ton).length, caught: planted.filter((r) => r.caught).length, alarms: rows.filter((r) => r.alarm), held: rows.filter((r) => r.net == null), over, under };
  }

  // ---- Rendering ----
  const $ = (id) => document.getElementById(id);
  let current = "Matcher v1", tab = "Waybills", lastRes = {};
  const site = (s) => SITES[s].name;
  function chart(S) {
    const rows = S.rows.filter((r) => r.net == null || Math.abs(r.diff) > TOL + 1e-9);
    if (!rows.length) return '<div class="case pass"><span class="pill good">no money moved</span> Every waybill carries the marked net tonnage.</div>';
    const mx = Math.max(50, ...rows.map((r) => Math.abs(r.eurDiff))), W = 480, mid = 300, half = 170, H = 22;
    let s = `<svg viewBox="0 0 ${W} ${rows.length * H + 24}" width="100%" role="img" aria-label="Invoice difference per waybill against the marked tonnage">`;
    s += `<line x1="${mid}" y1="0" x2="${mid}" y2="${rows.length * H + 6}" stroke="#c9c7bf"/><text x="${mid - 6}" y="${rows.length * H + 20}" text-anchor="end" font-size="11" fill="#5d6170">under-billed</text><text x="${mid + 6}" y="${rows.length * H + 20}" font-size="11" fill="#5d6170">over-billed</text>`;
    rows.forEach((r, i) => {
      const y = i * H + 4;
      s += `<text x="0" y="${y + 13}" font-size="11.5" font-family="ui-monospace,Menlo,monospace">${r.w.id} ${esc(r.w.plate)}</text>`;
      if (r.net == null) s += `<rect x="${mid - 30}" y="${y + 2}" width="60" height="14" rx="3" fill="#ecebe5"/><text x="${mid}" y="${y + 13}" text-anchor="middle" font-size="11" fill="#5d6170">held</text>`;
      else { const len = Math.max(2, (Math.abs(r.eurDiff) / mx) * half), x = r.eurDiff >= 0 ? mid : mid - len;
        s += `<rect x="${x}" y="${y + 2}" width="${len}" height="14" rx="3" fill="${r.eurDiff >= 0 ? "#b3261e" : "#8a5a00"}"/><text x="${r.eurDiff >= 0 ? mid - 6 : mid + 6}" y="${y + 13}" font-size="11" text-anchor="${r.eurDiff >= 0 ? "end" : "start"}">${r.diff > 0 ? "+" : ""}${r.diff.toFixed(2)} t · ${r.eurDiff < 0 ? "-" : "+"}${eur(Math.abs(r.eurDiff))}</text>`; }
    });
    return s + "</svg>";
  }
  const pill = (r) => (r.g.issue ? `<span class="pill bad">${esc(ISSUE[r.g.issue])}</span>` : r.g.trap ? '<span class="pill info">correct, odd</span>' : "");
  const alertPills = (r) => r.alerts.map((a) => `<span class="pill ${r.g.issue ? (a === r.g.issue ? "good" : "warn") : "bad"}">${esc(ISSUE[a] || a)}</span>`).join(" ");
  function dataView(S) {
    const tabs = `<div class="tabs">${["Waybills", "Weighing tickets", "Loader tickets", "Fleet tare register", "Invoice lines"].map((t) => `<button data-t="${t}" class="${t === tab ? "on" : ""}">${t}</button>`).join("")}</div>`;
    const used = {}; for (const r of S.rows) for (const t of r.v.tickets || []) (used[t] = used[t] || []).push(r.w.id);
    const gused = {}; for (const w of WB) for (const t of w.gold.tickets) (gused[t] = gused[t] || []).push(w.id);
    let head, body;
    if (tab === "Waybills") { head = ["Waybill", "Site", "Created", "Plate", "Sender → receiver", "Assortment", "Declared t", "Marked", "This version"];
      body = S.rows.map((r) => [r.w.id, site(r.w.site), hm(r.w.created), r.w.plate, `${esc(r.w.sender)} → ${esc(r.w.receiver)}<div class="small note">carrier ${esc(r.w.carrier)}${r.w.note ? " · " + esc(r.w.note) : ""}</div>`, esc(r.w.assortment), r.w.declared.toFixed(2),
        `${pill(r)} <b>${r.g.net.toFixed(2)} t</b><div class="small note mono">${r.g.tickets.join(" ")}</div>${r.g.why || r.g.trap ? `<div class="small note">${esc(r.g.why || r.g.trap)}</div>` : ""}`,
        `${r.net == null ? '<span class="pill warn">held</span>' : `<b>${r.net.toFixed(2)} t</b> ${r.ton ? "" : '<span class="pill bad">tonnage</span>'}`} ${r.match ? "" : '<span class="pill warn">match</span>'}<div class="small note mono">${esc((r.v.tickets || []).join(" "))}</div>${alertPills(r)}`]); }
    else if (tab === "Weighing tickets") { head = ["Ticket", "Site", "Time", "Plate as read", "Kind", "Weight t", "Moisture %", "Deduction t", "Marked to", "This version"];
      body = TK.map((t) => [t.id, site(t.site), hm(t.time), esc(t.plate), t.kind, t.w.toFixed(2), t.m != null ? t.m.toFixed(1) : "", t.ded ? t.ded.toFixed(2) : "", (gused[t.id] || []).join(" ") || '<span class="small note">none (void or unused)</span>', (used[t.id] || []).join(" ") || '<span class="small note">unmatched</span>']); }
    else if (tab === "Loader tickets") { head = ["Loader ticket", "Site", "Time", "Buckets", "Total t", "Linked waybill"];
      body = LD.map((l) => [l.id, site(l.site), hm(l.time), l.buckets, l.w.toFixed(2), l.wbId]); }
    else if (tab === "Fleet tare register") { head = ["Plate", "Haulier", "Stored tare t", "Tared on"]; body = REG.map((x) => [x.plate, esc(x.haulier), x.tare.toFixed(2), x.date]); }
    else { head = ["Waybill", "Assortment", "€/t", "Invoiced t", "Marked t", "Difference"];
      body = S.rows.map((r) => [r.w.id, esc(r.w.assortment), PRICE[r.w.assortment].toFixed(2), r.net == null ? "held" : r.net.toFixed(2), r.g.net.toFixed(2), r.net == null ? `<span class="pill warn">${eur(r.g.net * PRICE[r.w.assortment])} held</span>` : Math.abs(r.diff) <= TOL + 1e-9 ? "" : `<span class="pill ${r.eurDiff > 0 ? "bad" : "warn"}">${r.eurDiff > 0 ? "+" : "-"}${eur(Math.abs(r.eurDiff))}</span>`]); }
    return tabs + `<div class="tablewrap" style="max-height:440px;overflow:auto"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${body.map((c) => `<tr>${c.map((x, i) => `<td class="${i === 0 ? "mono" : ""}">${x}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  function render() {
    const res = current === "Paste my own" ? lastRes : VERSIONS[current]();
    if (current !== "Paste my own") lastRes = res;
    $("wbl-tabs").innerHTML = [...Object.keys(VERSIONS), "Paste my own"].map((k) => `<button data-v="${k}" class="${k === current ? "on" : ""}">${k}</button>`).join("");
    $("wbl-own").style.display = current === "Paste my own" ? "" : "none";
    const S = score(res), n = WB.length, traps = S.alarms.filter((r) => r.g.trap).length;
    $("wbl-stats").innerHTML = [
      ["Matched correctly", `${S.matched}<small> / ${n}</small>`, `waybills whose tickets equal the marked set`],
      ["Net tonnage right", `${S.tonRight}<small> / ${n}</small>`, `within ${TOL * 1000} kg · ${S.held.length} held with no tonnage`],
      ["Errors caught", `${S.caught}<small> / ${S.planted.length}</small>`, `planted problems with the right alert`],
      ["False alarms", `${S.alarms.length}`, `${traps} on odd records that are correct`],
      ["Over-billed", eur(S.over), "tonnage above the marked net, at synthetic prices"],
      ["Under-billed", eur(S.under), `plus ${eur(S.held.reduce((a, r) => a + r.g.net * PRICE[r.w.assortment], 0))} held`],
    ].map(([l, v, d]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="small note">${d}</div></div>`).join("");
    $("wbl-types").innerHTML = `<table><tr><th>Planted problem</th><th>Planted</th><th>Alerted</th><th>Matched</th><th>Tonnage right</th></tr>${Object.entries(S.fam).map(([k, f]) => `<tr><td>${esc(ISSUE[k])}</td><td>${f.planted}</td><td>${f.caught}</td><td>${f.match}</td><td>${f.ton}</td></tr>`).join("")}</table>`;
    const fails = S.rows.filter((r) => !r.match || !r.ton || (r.g.issue && !r.caught) || r.alarm).map((r) => {
      const bits = [];
      if (r.g.issue && !r.caught) bits.push(`<span class="pill warn">missed: ${esc(ISSUE[r.g.issue])}</span>`);
      if (r.alarm) bits.push(`<span class="pill bad">false alarm</span>`);
      if (!r.match) bits.push('<span class="pill warn">wrong tickets</span>'); if (!r.ton) bits.push(`<span class="pill bad">${r.net == null ? "held" : (r.diff > 0 ? "+" : "") + r.diff.toFixed(2) + " t"}</span>`);
      return `<div class="case fail">${bits.join(" ")} <b class="mono">${r.w.id}</b> ${esc(r.w.plate)} · ${esc(site(r.w.site))}${r.alerts.length ? `<div class="small">Alerts: ${alertPills(r)}</div>` : ""}<div class="meta">${esc(r.g.why || r.g.trap || "Clean record.")} Marked: ${r.g.net.toFixed(2)} t from ${esc(r.g.tickets.join(", "))}.</div></div>`;
    });
    $("wbl-fails").innerHTML = fails.length ? fails.join("") : '<div class="case pass"><span class="pill good">clean</span> Every waybill matched, every tonnage right, every planted problem alerted and no false alarms.</div>';
    $("wbl-chart").innerHTML = chart(S);
    $("wbl-data").innerHTML = dataView(S);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("wbl-tabs").addEventListener("click", (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (!v) return; if (v === "Paste my own") $("wbl-json").value = JSON.stringify(lastRes, null, 1); current = v; render(); });
    $("wbl-data").addEventListener("click", (e) => { const t = e.target.getAttribute && e.target.getAttribute("data-t"); if (t) { tab = t; $("wbl-data").innerHTML = dataView(score(lastRes)); } });
    $("wbl-run").addEventListener("click", () => {
      try { const j = JSON.parse($("wbl-json").value); if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("Expected an object keyed by waybill id."); lastRes = j; $("wbl-err").textContent = ""; render(); }
      catch (err) { $("wbl-err").textContent = "Could not read the results: " + err.message; }
    });
    render();
  });
})();
