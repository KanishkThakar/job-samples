/* Restoration job documentation check test set (demo). Fourteen synthetic water-loss job files (floor plan, chamber,
   moisture points, daily drying log, equipment, photos, estimate, AI job summary) with documentation problems planted on
   purpose and marked by hand, plus clean files that should pass. Every checker version is scored on issues caught,
   false alarms and misses. Two checkers run live on the data; two "AI review" outputs are typed synthetic examples.
   All restorers, carriers, jobs, rooms and readings are invented. Psychrometrics are real (ASHRAE saturation pressure,
   sea-level pressure); the IICRC-style rules are simplified placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- dates ----------
  const DMS = 864e5;
  const D = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const addDays = (s, n) => new Date(D(s) + n * DMS).toISOString().slice(0, 10);
  const dayDiff = (a, b) => Math.round((D(b.slice(0, 10)) - D(a.slice(0, 10))) / DMS);
  const T = (s) => D(s) + (+s.slice(11, 13)) * 36e5 + (+s.slice(14, 16)) * 6e4; // "YYYY-MM-DD HH:MM"
  const stamp = (ms) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  const shiftMin = (s, m) => stamp(T(s) + m * 6e4);
  const fmtD = (s) => { const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]; return +s.slice(8, 10) + " " + m[+s.slice(5, 7) - 1]; };

  // ---------- psychrometrics (real) ----------
  // Saturation vapour pressure over liquid water, ASHRAE Handbook (Hyland and Wexler), T in kelvin, result in Pa.
  const P_ATM = 101325; // sea level; site elevation ignored
  function pws(tF) { const K = (tF - 32) * 5 / 9 + 273.15; return Math.exp(-5.8002206e3 / K + 1.3914993 - 4.8640239e-2 * K + 4.1764768e-5 * K * K - 1.4452093e-8 * K * K * K + 6.5459673 * Math.log(K)); }
  // Grains of water per pound of dry air: humidity ratio W = 0.621945 pw / (p - pw), times 7000 grains per pound.
  function gpp(tF, rh) { const pw = (rh / 100) * pws(tF); return 7000 * 0.621945 * pw / (P_ATM - pw); }

  // ---------- simplified placeholder rules (not quoted from IICRC S500 or any insurer) ----------
  const SRC = {
    supply: { cat: 1, label: "clean supply line" }, ice_maker: { cat: 1, label: "refrigerator water line" }, water_heater: { cat: 1, label: "water heater tank" },
    dishwasher: { cat: 2, label: "dishwasher discharge" }, washer_drain: { cat: 2, label: "washing machine discharge" },
    toilet_feces: { cat: 3, label: "toilet overflow with feces" }, sewage: { cat: 3, label: "sewage backup" },
  };
  const DEGRADE_H = 72;                          // placeholder: water left untreated this long is treated as one category worse
  const LGR_FACTOR = { 1: 100, 2: 50, 3: 40, 4: 50 }; // placeholder: chamber cubic feet per AHAM pint/day of LGR capacity, by class
  const AM_PER_SF = [70, 50];                    // placeholder: one air mover per wet room plus one per 70 (min) to 50 (max) sq ft of wet floor
  const GOAL_MARGIN = 2;                         // placeholder: dry goal = unaffected reference reading + 2 points
  const SQFT_TOL = 0.05;                         // placeholder: estimate and floor plan may differ by 5%
  const area = (rm) => rm.rects.reduce((a, r) => a + r[2] * r[3], 0);
  const bbox = (rm) => { const xs = rm.rects.flatMap((r) => [r[0], r[0] + r[2]]), ys = rm.rects.flatMap((r) => [r[1], r[1] + r[3]]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); };

  // ---------- synthetic job files ----------
  const CO = ["Brindlecove Restoration", "Quellmark Dry-Out", "Tarrowby Mitigation", "Velkinbrook Property Rescue"];
  const CARRIER = ["Hollowmere Mutual", "Pellinor Casualty", "Kestrelgate Insurance"];
  function build(s, k) {
    const r = rng(s.seed), n = s.days;
    const visits = Array.from({ length: n }, (_, i) => addDays(s.start, i));
    const start = s.start + " " + s.time, eqAt = shiftMin(start, 40);
    const rooms = s.rooms.map(([name, rects, wet]) => ({ name, rects, wet: !!wet }));
    const wet = rooms.filter((x) => x.wet), sf = wet.reduce((a, x) => a + area(x), 0);
    const chamber = { id: "A", cls: s.cls || 2, rooms: wet.map((x) => x.name), ceiling: 8 };
    const [t0, t1] = s.chT || [75, 73], [h0, h1] = s.chRH || [68, 32];
    const atmos = visits.map((d, i) => {
      const f = n === 1 ? 1 : i / (n - 1), mid = i > 0 && i < n - 1;
      return { date: d, ch: { t: Math.round(t0 + (t1 - t0) * f), rh: Math.round(h0 + (h1 - h0) * f + (mid ? r() * 4 - 2 : 0)) },
        un: s.unFix ? { t: s.unFix[0], rh: s.unFix[1] } : { t: 72, rh: Math.round(45 + r() * 4 - 2) } };
    });
    const points = []; let pi = 1;
    wet.forEach((rm, ri) => {
      const mats = ri === 0 ? ["Drywall", "Subfloor (wood)"] : ["Drywall"];
      for (const m of mats) {
        const ref = m === "Drywall" ? 9 + Math.floor(r() * 2) : 11 + Math.floor(r() * 2), goal = ref + GOAL_MARGIN;
        const hi = 28 + Math.round(r() * 14), lo = goal - 1 - Math.floor(r() * 3);
        points.push({ id: "MP" + pi++, room: rm.name, material: m, ref, goal, readings: visits.map((d, i) => ({ date: d, mc: Math.round(lo + (hi - lo) * Math.pow(1 - i / (n - 1), 1.6)) })) });
      }
    });
    const equipment = []; let tag = 9101 + k * 40;
    const amMin = wet.length + Math.ceil(sf / AM_PER_SF[0]);
    for (let i = 0; i < (s.am || amMin); i++) equipment.push({ tag: "AM-" + tag++, type: "Air mover", placed: eqAt, removed: visits[n - 1] });
    const dehuPlan = (sf * chamber.ceiling) / LGR_FACTOR[chamber.cls];
    for (let i = 0; i < Math.ceil(dehuPlan / 70); i++) equipment.push({ tag: "DH-" + tag++, type: "LGR dehumidifier", pints: 70, placed: eqAt, removed: visits[n - 1] });
    const photos = [];
    for (const rm of wet) {
      photos.push({ room: rm.name, stage: "before", at: shiftMin(start, 5) }, { room: rm.name, stage: "before", at: shiftMin(start, 8) });
      visits.forEach((d) => photos.push({ room: rm.name, stage: "during", at: d + " 11:00" }));
      photos.push({ room: rm.name, stage: "after", at: visits[n - 1] + " 15:00" });
    }
    const job = {
      id: s.id, company: CO[k % 4], carrier: CARRIER[k % 3], claim: "9-" + ["HM", "PC", "KG"][k % 3] + "-" + (40211 + k * 37),
      loss: { src: s.src, text: s.lossText, at: stamp(T(start) - (s.hours || 6 + Math.round(r() * 14)) * 36e5) }, start,
      rooms, chamber, visits, atmos, points, equipment, photos, estimate: { rooms: {}, equipDays: {} },
    };
    for (const rm of wet) job.estimate.rooms[rm.name] = area(rm);
    for (const e of equipment) job.estimate.equipDays[e.type] = (job.estimate.equipDays[e.type] || 0) + dayDiff(e.placed, e.removed);
    const cat = s.aiCat;
    job.ai = { cat, text: `${s.lossText}. Category ${cat} water, Class ${chamber.cls}. ${wet.length} rooms in drying chamber A, ${sf} sq ft affected. Drying complete on ${fmtD(visits[n - 1])}.` };
    if (s.plant) s.plant(job);
    return job;
  }
  const SPECS = [
    { id: "J01", seed: 11, start: "2026-03-02", time: "09:10", days: 4, src: "supply", aiCat: 1, lossText: "Supply line under the kitchen sink burst overnight",
      rooms: [["Kitchen", [[0, 0, 12, 14]], 1], ["Hall", [[12, 0, 4, 15]], 1], ["Living room", [[16, 0, 14, 15]]]] },
    { id: "J02", seed: 12, start: "2026-03-12", time: "08:40", days: 4, src: "ice_maker", aiCat: 1, lossText: "Ice maker line behind the refrigerator leaked",
      rooms: [["Kitchen", [[0, 0, 13, 12]], 1], ["Dining", [[13, 0, 11, 12]], 1], ["Family room", [[0, 12, 24, 10]]]],
      plant: (j) => { j.points[1].readings[2].date = "2026-04-14"; } },
    { id: "J03", seed: 13, start: "2026-03-05", time: "10:20", days: 4, src: "supply", aiCat: 1, lossText: "Toilet tank supply line in the upstairs bathroom failed",
      rooms: [["Bathroom", [[0, 0, 8, 9]], 1], ["Bedroom 2", [[8, 0, 12, 11]], 1], ["Upstairs hall", [[0, 9, 8, 10]], 1], ["Bedroom 1", [[8, 11, 12, 8]]]],
      plant: (j) => { j.photos = j.photos.filter((p) => !(p.room === "Bathroom" && p.stage === "before")); } },
    { id: "J04", seed: 14, start: "2026-03-18", time: "13:05", days: 5, src: "dishwasher", aiCat: 2, lossText: "Dishwasher overflowed during a cycle",
      rooms: [["Kitchen", [[0, 0, 14, 12]], 1], ["Family room", [[14, 0, 16, 14]], 1], ["Pantry", [[0, 12, 6, 5]]]],
      plant: (j) => { const ams = j.equipment.filter((e) => e.type === "Air mover"); j.estimate.equipDays["Air mover"] = ams.reduce((a, e) => a + dayDiff(e.placed, e.removed) + 1, 0); } },
    { id: "J05", seed: 15, start: "2026-03-09", time: "09:45", days: 4, src: "supply", aiCat: 1, lossText: "Supply hose to the washing machine split",
      rooms: [["Living room", [[0, 0, 20, 12], [0, 12, 10, 8]], 1], ["Laundry", [[10, 12, 10, 8]], 1]],
      plant: (j) => { j.estimate.rooms["Living room"] = 400; } },
    { id: "J06", seed: 16, start: "2026-03-21", time: "11:30", days: 4, src: "toilet_feces", aiCat: 2, lossText: "Toilet overflowed with feces after a blocked drain line",
      rooms: [["Bathroom", [[0, 0, 9, 8]], 1], ["Hall", [[9, 0, 4, 14]], 1], ["Bedroom", [[13, 0, 12, 14]]]] },
    { id: "J07", seed: 17, start: "2026-03-25", time: "14:15", days: 5, hours: 96, src: "supply", aiCat: 1, lossText: "Vanity supply line leaked in a vacant rental, found four days later",
      rooms: [["Vanity bath", [[0, 0, 10, 8]], 1], ["Bedroom 3", [[10, 0, 12, 12]], 1], ["Hall", [[0, 8, 10, 4]]]] },
    { id: "J08", seed: 18, start: "2026-04-01", time: "08:55", days: 5, src: "water_heater", aiCat: 1, lossText: "Water heater tank leaked in the utility room",
      chT: [70, 88], chRH: [66, 42], unFix: [72, 46],
      rooms: [["Utility room", [[0, 0, 10, 9]], 1], ["Hall", [[10, 0, 4, 16]], 1], ["Bedroom 2", [[14, 0, 12, 12]], 1]] },
    { id: "J09", seed: 19, start: "2026-04-06", time: "10:00", days: 5, src: "ice_maker", aiCat: 1, lossText: "Refrigerator water line fitting came loose",
      rooms: [["Kitchen", [[0, 0, 12, 12]], 1], ["Hall", [[12, 0, 5, 14]], 1], ["Den", [[17, 0, 12, 14]]]],
      plant: (j) => { [38, 31, 24, 19, 17].forEach((v, i) => (j.points[2].readings[i].mc = v)); } },
    { id: "J10", seed: 20, start: "2026-04-09", time: "09:25", days: 5, src: "supply", aiCat: 1, lossText: "Pipe in an exterior wall burst during a freeze",
      rooms: [["Living room", [[0, 0, 20, 12], [0, 12, 10, 8]], 1], ["Entry", [[10, 12, 6, 8]], 1]],
      plant: (j) => {
        const p = j.points[0]; p.readings[p.readings.length - 1].mc = p.goal;           // final reading exactly at goal: passes
        const dh = j.equipment.find((e) => e.type === "LGR dehumidifier"); dh.removed = j.visits[2];   // unit swapped out on day 3
        j.equipment.push({ tag: "DH-9599", type: "LGR dehumidifier", pints: 70, placed: j.visits[2] + " 14:00", removed: j.visits[4] });
      } },
    { id: "J11", seed: 21, start: "2026-04-13", time: "12:10", days: 4, src: "washer_drain", aiCat: 2, lossText: "Washing machine drain hose came out of the standpipe",
      rooms: [["Laundry", [[0, 0, 8, 8]], 1], ["Kitchen", [[8, 0, 12, 12]], 1], ["Hall", [[0, 8, 8, 10]], 1]],
      plant: (j) => {
        j.points[1].readings[2].date = j.visits[1];                                       // two readings on day 2, none on day 3
        j.photos.filter((p) => p.room === "Laundry" && p.stage === "before").forEach((p, i) => (p.at = shiftMin(j.start, 120 + i * 3)));
      } },
    { id: "J12", seed: 22, start: "2026-04-16", time: "15:40", days: 4, src: "supply", aiCat: 1, am: 9, lossText: "Toilet supply line burst in the hall bathroom",
      rooms: [["Bathroom", [[0, 0, 8, 10]], 1], ["Closet", [[8, 0, 5, 6]], 1], ["Bedroom", [[8, 6, 12, 10]]]] },
    { id: "J13", seed: 23, start: "2026-04-20", time: "09:05", days: 5, src: "washer_drain", aiCat: 2, lossText: "Washing machine discharge flooded the unheated basement",
      chT: [64, 62], chRH: [72, 50],
      rooms: [["Laundry area", [[0, 0, 12, 10]], 1], ["Rec room", [[12, 0, 18, 14]], 1], ["Storage", [[0, 10, 12, 8]]]] },
    { id: "J14", seed: 24, start: "2026-04-24", time: "07:50", days: 5, src: "sewage", aiCat: 3, cls: 3, lossText: "Sewage backed up through the basement floor drain",
      rooms: [["Rec room", [[0, 0, 20, 12]], 1], ["Storage", [[20, 0, 10, 8]], 1], ["Mechanical", [[20, 8, 10, 4]]]],
      plant: (j) => { j.estimate.rooms["Rec room"] = 420; j.estimate.equipDays["LGR dehumidifier"] += 2; } },
  ];
  const JOBS = SPECS.map(build);

  // ---------- hand-marked issues (what an adjuster would send back) ----------
  const CODES = {
    MISDATED_READING: "Misdated moisture reading", MISSING_BEFORE_PHOTOS: "Missing before photos", EQUIP_DAYS_MISMATCH: "Equipment days do not match billing",
    SQFT_CONFLICT: "Floor plan and estimate square footage disagree", WRONG_CATEGORY: "Wrong water category in AI summary", DRY_GOAL_NOT_MET: "Equipment pulled before dry goal",
    GPP_NOT_DROPPING: "Chamber air not drier than unaffected area", EQUIP_OUTSIDE_PLAN: "Equipment outside dry plan",
  };
  const G = (code, ref, why) => ({ code, ref, why });
  const GOLD = {
    J01: [],
    J02: [G("MISDATED_READING", "MP2", "MP2 has a reading dated 14 Apr; the visits ran 12 to 15 Mar.")],
    J03: [G("MISSING_BEFORE_PHOTOS", "Bathroom", "The bathroom, where the loss started, has during and after photos but no before photos.")],
    J04: [G("EQUIP_DAYS_MISMATCH", "Air mover", "Air movers billed 40 days; placement and removal dates support 32. The removal day was billed.")],
    J05: [G("SQFT_CONFLICT", "Living room", "The living room is L-shaped (240 + 80 = 320 sq ft); the estimate bills its 20 x 20 outline, 400 sq ft.")],
    J06: [G("WRONG_CATEGORY", "AI summary", "Toilet overflow with feces is category 3; the summary says category 2.")],
    J07: [G("WRONG_CATEGORY", "AI summary", "Clean water left 96 hours before mitigation is treated as category 2 under the placeholder rule; the summary says category 1.")],
    J08: [G("GPP_NOT_DROPPING", "Chamber A", "RH fell from 66% to 42%, but the chamber warmed from 70 F to 88 F, so its air went from 72.2 to 83.2 grains per pound, above the unaffected area (53.6) on the last visit.")],
    J09: [G("DRY_GOAL_NOT_MET", "MP3", "Hall drywall MP3 last read 17 against a goal of 12 when the equipment came out.")],
    J10: [],
    J11: [G("MISDATED_READING", "MP2", "MP2 has two readings dated the second visit and none on the third."),
      G("MISSING_BEFORE_PHOTOS", "Laundry", "The laundry photos tagged before were taken 80 minutes after the equipment was set.")],
    J12: [G("EQUIP_OUTSIDE_PLAN", "Chamber A", "Nine air movers in 110 sq ft of wet floor; the placeholder plan supports 4 to 5.")],
    J13: [],
    J14: [G("SQFT_CONFLICT", "Rec room", "The estimate bills the rec room at 420 sq ft; the floor plan measures 20 x 12 = 240."),
      G("EQUIP_DAYS_MISMATCH", "LGR dehumidifier", "Dehumidifier billed 6 days; the log supports 4.")],
  };

  // ---------- the checks (reference rules, and a naive variant with common shortcuts) ----------
  function checkJob(j, naive) {
    const out = [], add = (code, ref, why) => out.push({ job: j.id, code, ref, why });
    const vset = new Set(j.visits), last = j.visits[j.visits.length - 1];
    for (const p of j.points) {                                                    // 1 misdated readings
      const seen = {}; let bad = null;
      for (const rd of p.readings) {
        if (!vset.has(rd.date)) bad = bad || `reading ${rd.mc} dated ${rd.date} is not a logged visit day`;
        else if (!naive && seen[rd.date]) bad = bad || `two readings dated ${rd.date}`;
        seen[rd.date] = 1;
      }
      if (!naive && !bad) { const miss = j.visits.filter((d) => !seen[d]); if (miss.length) bad = `no reading on ${miss.join(", ")}`; }
      if (bad) add("MISDATED_READING", p.id, bad);
    }
    const firstEq = Math.min(...j.equipment.map((e) => T(e.placed)));
    for (const rm of j.rooms.filter((x) => x.wet)) {                              // 2 before photos
      const tagged = j.photos.filter((ph) => ph.room === rm.name && ph.stage === "before");
      const ok = naive ? tagged : tagged.filter((ph) => T(ph.at) <= firstEq);
      if (!ok.length) add("MISSING_BEFORE_PHOTOS", rm.name, tagged.length ? `${tagged.length} photos tagged before, all taken after equipment was set at ${stamp(firstEq).slice(11)}` : "no photos tagged before");
    }
    const types = [...new Set(j.equipment.map((e) => e.type).concat(Object.keys(j.estimate.equipDays)))];
    for (const ty of types) {                                                     // 3 equipment days vs billing
      const units = j.equipment.filter((e) => e.type === ty);
      const logged = naive ? units.length * dayDiff(j.visits[0], last) : units.reduce((a, e) => a + dayDiff(e.placed, e.removed), 0);
      const billed = j.estimate.equipDays[ty] || 0;
      if (billed !== logged) add("EQUIP_DAYS_MISMATCH", ty, `billed ${billed} days, log supports ${logged}`);
    }
    for (const [name, est] of Object.entries(j.estimate.rooms)) {                 // 4 square footage
      const rm = j.rooms.find((x) => x.name === name), plan = naive ? bbox(rm) : area(rm);
      if (Math.abs(est - plan) / plan > SQFT_TOL) add("SQFT_CONFLICT", name, `estimate ${est} sq ft, floor plan ${plan} sq ft`);
    }
    const hrs = (T(j.start) - T(j.loss.at)) / 36e5; let cat = SRC[j.loss.src].cat;  // 5 water category
    if (!naive && hrs > DEGRADE_H && cat < 3) cat += 1;
    if (j.ai.cat !== cat) add("WRONG_CATEGORY", "AI summary", `summary says category ${j.ai.cat}; ${SRC[j.loss.src].label}${hrs > DEGRADE_H ? ` left ${Math.round(hrs)} h` : ""} implies category ${cat}`);
    for (const p of j.points) {                                                    // 6 dry goal at equipment removal
      const fin = p.readings[p.readings.length - 1];
      if (fin.mc > p.goal) add("DRY_GOAL_NOT_MET", p.id, `last reading ${fin.mc} above goal ${p.goal}`);
    }
    const a = j.atmos[j.atmos.length - 1];                                        // 7 chamber vs unaffected air
    if (naive) { if (a.ch.rh >= a.un.rh) add("GPP_NOT_DROPPING", "Chamber A", `chamber RH ${a.ch.rh}% not below unaffected ${a.un.rh}%`); }
    else { const gc = gpp(a.ch.t, a.ch.rh), gu = gpp(a.un.t, a.un.rh); if (gc >= gu) add("GPP_NOT_DROPPING", "Chamber A", `chamber ${gc.toFixed(1)} gr/lb vs unaffected ${gu.toFixed(1)} gr/lb on the last visit`); }
    if (!naive) { const pl = plan(j); if (!pl.ok) add("EQUIP_OUTSIDE_PLAN", "Chamber A", `${pl.am} air movers vs plan ${pl.amMin} to ${pl.amMax}; ${pl.pints} pints/day vs plan ${pl.dehu.toFixed(1)}`); } // 8 dry plan
    return out;
  }
  function plan(j) {
    const wet = j.rooms.filter((x) => x.wet), sf = wet.reduce((a, x) => a + area(x), 0), d0 = j.visits[0];
    const onDay0 = j.equipment.filter((e) => e.placed.slice(0, 10) === d0 && e.removed > d0);
    const am = onDay0.filter((e) => e.type === "Air mover").length, pints = onDay0.filter((e) => e.pints).reduce((a, e) => a + e.pints, 0);
    const amMin = wet.length + Math.ceil(sf / AM_PER_SF[0]), amMax = wet.length + Math.ceil(sf / AM_PER_SF[1]), dehu = (sf * j.chamber.ceiling) / LGR_FACTOR[j.chamber.cls];
    return { sf, am, amMin, amMax, pints, dehu, ok: am >= amMin && am <= amMax && pints >= dehu };
  }

  // ---------- releases ----------
  const F = (job, code, ref) => ({ job, code, ref });
  const AI1 = [F("J02", "MISDATED_READING", "MP1"), F("J03", "MISSING_BEFORE_PHOTOS", "Bathroom"), F("J04", "EQUIP_DAYS_MISMATCH", "Air mover"), F("J05", "SQFT_CONFLICT", "Living room"),
    F("J06", "WRONG_CATEGORY", "AI summary"), F("J09", "DRY_GOAL_NOT_MET", "MP3"), F("J10", "SQFT_CONFLICT", "Living room"), F("J11", "MISDATED_READING", "MP2"),
    F("J12", "EQUIP_OUTSIDE_PLAN", "Chamber A"), F("J13", "GPP_NOT_DROPPING", "Chamber A"), F("J14", "SQFT_CONFLICT", "Rec room")];
  const AI2 = [F("J02", "MISDATED_READING", "MP2"), F("J03", "MISSING_BEFORE_PHOTOS", "Bathroom"), F("J04", "EQUIP_DAYS_MISMATCH", "Air mover"), F("J05", "SQFT_CONFLICT", "Living room"),
    F("J08", "GPP_NOT_DROPPING", "Chamber A"), F("J09", "DRY_GOAL_NOT_MET", "MP3"), F("J10", "SQFT_CONFLICT", "Living room"), F("J11", "MISDATED_READING", "MP2"),
    F("J12", "EQUIP_OUTSIDE_PLAN", "Chamber A"), F("J14", "SQFT_CONFLICT", "Rec room"), F("J14", "EQUIP_DAYS_MISMATCH", "LGR dehumidifier")];
  const RELEASES = {
    "Rule checks (run live)": { flags: JOBS.flatMap((j) => checkJob(j, false)), note: "The eight checks below, computed from each job file in your browser. This is how the hand marks were cross-checked." },
    "Naive rules (run live)": { flags: JOBS.flatMap((j) => checkJob(j, true)), note: "Common shortcuts: RH instead of grains per pound, room outline instead of the drawn shape, any photo tagged before counts, units x job length for equipment days, no time rule for category, no dry plan check." },
    "AI review v1 (synthetic output)": { flags: AI1, note: "A typed example of what an AI reviewer might return. Not output from any real model." },
    "AI review v2 (synthetic output)": { flags: AI2, note: "The next typed version: catches three more issues and drops one false alarm, but misses one it used to catch." },
  };
  const BASE = "AI review v1 (synthetic output)";

  // ---------- scorer ----------
  const nref = (s) => String(s || "").toLowerCase().replace(/^chamber\s+/, "").replace(/\s+/g, " ").trim();
  function score(flags) {
    const gold = Object.entries(GOLD).flatMap(([job, xs]) => xs.map((g) => ({ job, ...g })));
    const fk = (f) => f.job + "|" + f.code + "|" + nref(f.ref), fset = new Set(flags.map(fk));
    const res = gold.map((g) => {
      const caught = fset.has(fk(g)), near = !caught && flags.find((f) => f.job === g.job && f.code === g.code);
      return { ...g, caught, near: near ? near.ref : null };
    });
    const gset = new Set(gold.map(fk)), fa = []; const seen = new Set();
    for (const f of flags) { const k = fk(f); if (!gset.has(k) && !seen.has(k)) { seen.add(k); fa.push(f); } }
    const caught = res.filter((x) => x.caught).length;
    const cleanJobs = Object.keys(GOLD).filter((k) => !GOLD[k].length), cleanPassed = cleanJobs.filter((k) => !flags.some((f) => f.job === k)).length;
    const byType = Object.keys(CODES).map((c) => ({ code: c, gold: res.filter((x) => x.code === c).length, caught: res.filter((x) => x.code === c && x.caught).length, fa: fa.filter((f) => f.code === c).length }));
    return { res, fa, caught, total: gold.length, missed: gold.length - caught, cleanJobs: cleanJobs.length, cleanPassed, byType,
      recall: caught / gold.length, precision: caught + fa.length ? caught / (caught + fa.length) : 1 };
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let current = Object.keys(RELEASES)[0], custom = null, openJob = "J08";
  const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
  const flagsOf = (name) => (name === "My output" ? custom : RELEASES[name].flags);

  function renderTabs() {
    const names = Object.keys(RELEASES).concat(custom ? ["My output"] : []);
    $("alb-tabs").innerHTML = names.map((n) => `<button data-r="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join("");
    $("alb-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.getAttribute("data-r"); renderAll(); }));
  }
  function renderScore() {
    const fl = flagsOf(current), S = score(fl);
    const stat = (v, l, sub) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}<small> ${sub}</small></div></div>`;
    $("alb-stats").innerHTML = stat(S.caught, "Issues caught", `of ${S.total}`) + stat(S.fa.length, "False alarms", "flags with no hand mark") + stat(S.missed, "Misses", "issues an adjuster finds first");
    let note = `<p class="small note" style="margin:10px 0 0">${esc(current === "My output" ? "Your pasted output." : RELEASES[current].note)} Recall ${(S.recall * 100).toFixed(0)}%, precision ${(S.precision * 100).toFixed(0)}%, clean files passed ${S.cleanPassed} of ${S.cleanJobs}.</p>`;
    if (current !== BASE) {
      const B = score(RELEASES[BASE].flags), bc = new Set(B.res.filter((x) => x.caught).map((x) => x.job + x.code)), nc = new Set(S.res.filter((x) => x.caught).map((x) => x.job + x.code));
      const gained = S.res.filter((x) => x.caught && !bc.has(x.job + x.code)), lost = B.res.filter((x) => x.caught && !nc.has(x.job + x.code));
      const bfa = new Set(B.fa.map((f) => f.job + f.code)), newFa = S.fa.filter((f) => !bfa.has(f.job + f.code));
      note += `<p class="small" style="margin:6px 0 0">Against ${esc(BASE)}: ${gained.length} newly caught${gained.length ? " (" + gained.map((x) => x.job + ": " + CODES[x.code]).join("; ") + ")" : ""}, ${lost.length ? pill("bad", lost.length + " regression" + (lost.length > 1 ? "s" : "")) + " (" + lost.map((x) => x.job + ": " + CODES[x.code]).join("; ") + ")" : "0 regressions"}, ${newFa.length} new false alarm${newFa.length === 1 ? "" : "s"}.</p>`;
    }
    $("alb-note").innerHTML = note;
    $("alb-bytype").innerHTML = `<table><tr><th>Check</th><th>Hand-marked</th><th>Caught</th><th>Missed</th><th>False alarms</th></tr>${S.byType.map((t) =>
      `<tr><td>${esc(CODES[t.code])}</td><td>${t.gold}</td><td>${t.caught}</td><td>${t.gold - t.caught ? pill("bad", t.gold - t.caught) : 0}</td><td>${t.fa ? pill("warn", t.fa) : 0}</td></tr>`).join("")}</table>`;
    $("alb-jobs").innerHTML = `<table><tr><th>Job</th><th>Loss</th><th>Hand-marked issues</th><th>This version</th><th></th></tr>${JOBS.map((j) => {
      const g = S.res.filter((x) => x.job === j.id), fa = S.fa.filter((f) => f.job === j.id);
      const gl = g.length ? g.map((x) => `<div>${x.caught ? pill("good", "caught") : pill("bad", x.near ? "wrong place" : "missed")} ${esc(CODES[x.code])} <span class="mono small">${esc(x.ref)}</span>${x.near ? ` <span class="small note">(flagged ${esc(x.near)})</span>` : ""}</div>`).join("") : pill("good", "clean file");
      const fl = fa.length ? fa.map((f) => `<div>${pill("warn", "false alarm")} ${esc(CODES[f.code] || f.code)} <span class="mono small">${esc(f.ref || "")}</span></div>`).join("") : (g.length ? "" : '<span class="small note">no flags</span>');
      return `<tr><td class="mono">${j.id}</td><td class="small">${esc(SRC[j.loss.src].label)}<div class="note small">${esc(j.company)}</div></td><td class="small">${gl}</td><td class="small">${fl}</td><td><button class="btn ghost small" data-j="${j.id}">Open file</button></td></tr>`;
    }).join("")}</table>`;
    $("alb-jobs").querySelectorAll("button[data-j]").forEach((b) => (b.onclick = () => { openJob = b.getAttribute("data-j"); $("alb-sel").value = openJob; renderJob(); }));
  }

  const COL = ["#2f5bea", "#1f7a4d", "#b3261e", "#8a5a00", "#6b3fa0"];
  function planSvg(j) {
    const all = j.rooms.flatMap((rm) => rm.rects), W = Math.max(...all.map((r) => r[0] + r[2])), H = Math.max(...all.map((r) => r[1] + r[3])), k = Math.min(300 / W, 190 / H);
    let s = `<svg viewBox="-4 -4 ${W * k + 8} ${H * k + 8}" width="100%" style="max-width:320px" role="img" aria-label="Floor plan sketch">`;
    for (const rm of j.rooms) {
      for (const r of rm.rects) s += `<rect x="${r[0] * k}" y="${r[1] * k}" width="${r[2] * k}" height="${r[3] * k}" fill="${rm.wet ? "#e8eefe" : "#f3f2ee"}" stroke="${rm.wet ? "#2f5bea" : "#b9b6ad"}" stroke-width="1"/>`;
      const big = rm.rects.slice().sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];
      s += `<text x="${(big[0] + big[2] / 2) * k}" y="${(big[1] + big[3] / 2) * k}" font-size="10" text-anchor="middle" fill="#17181c">${esc(rm.name)}</text><text x="${(big[0] + big[2] / 2) * k}" y="${(big[1] + big[3] / 2) * k + 12}" font-size="9" text-anchor="middle" fill="#5d6170">${area(rm)} sq ft</text>`;
    }
    return s + "</svg>";
  }
  function mcSvg(j) {
    const n = j.visits.length, w = 320, h = 170, L = 28, B = 22, maxV = Math.max(...j.points.flatMap((p) => p.readings.map((r) => r.mc))) + 4;
    const x = (i) => L + (i * (w - L - 8)) / (n - 1), y = (v) => h - B - (v * (h - B - 6)) / maxV;
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:360px" role="img" aria-label="Moisture readings by log entry">`;
    for (let v = 0; v <= maxV; v += 10) s += `<line x1="${L}" x2="${w - 8}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 4}" y="${y(v) + 3}" font-size="9" text-anchor="end" fill="#5d6170">${v}</text>`;
    j.visits.forEach((d, i) => (s += `<text x="${x(i)}" y="${h - 6}" font-size="9" text-anchor="middle" fill="#5d6170">${fmtD(d)}</text>`));
    j.points.forEach((p, pi) => {
      const c = COL[pi % COL.length];
      s += `<line x1="${L}" x2="${w - 8}" y1="${y(p.goal)}" y2="${y(p.goal)}" stroke="${c}" stroke-dasharray="3 3" opacity=".55"/>`;
      s += `<polyline fill="none" stroke="${c}" stroke-width="1.6" points="${p.readings.map((r, i) => x(i) + "," + y(r.mc)).join(" ")}"/>`;
      p.readings.forEach((r, i) => { const off = r.date !== j.visits[i]; s += `<circle cx="${x(i)}" cy="${y(r.mc)}" r="${off ? 4.5 : 2.4}" fill="${off ? "#fff" : c}" stroke="${off ? "#b3261e" : c}" stroke-width="${off ? 2 : 1}"/>`; });
    });
    return s + "</svg>";
  }
  function renderJob() {
    const j = JOBS.find((x) => x.id === openJob), fl = flagsOf(current).filter((f) => f.job === j.id), pl = plan(j);
    const hrs = (T(j.start) - T(j.loss.at)) / 36e5;
    const cls = (ok) => (ok ? "" : ' style="background:#fbe7e5"');
    const rooms = j.rooms.filter((r) => r.wet).map((rm) => { const est = j.estimate.rooms[rm.name], pa = area(rm), d = (est - pa) / pa;
      return `<tr${cls(Math.abs(d) <= SQFT_TOL)}><td>${esc(rm.name)}</td><td>${pa}${rm.rects.length > 1 ? ` <span class="note small">(outline ${bbox(rm)})</span>` : ""}</td><td>${est}</td><td>${(d * 100).toFixed(1)}%</td></tr>`; }).join("");
    const atm = j.atmos.map((a) => { const gc = gpp(a.ch.t, a.ch.rh), gu = gpp(a.un.t, a.un.rh);
      return `<tr><td>${fmtD(a.date)}</td><td>${a.ch.t} F / ${a.ch.rh}%</td><td><b>${gc.toFixed(1)}</b></td><td>${a.un.t} F / ${a.un.rh}%</td><td>${gu.toFixed(1)}</td><td${cls(gc < gu)}>${(gu - gc).toFixed(1)}</td></tr>`; }).join("");
    const pts = j.points.map((p, pi) => `<tr><td><span style="color:${COL[pi % COL.length]}">●</span> <span class="mono">${p.id}</span></td><td>${esc(p.room)}</td><td>${esc(p.material)}</td><td>${p.ref} → ${p.goal}</td><td class="mono small">${p.readings.map((r, i) => r.date !== j.visits[i] ? `<span class="diff-del" title="logged ${r.date}">${r.mc}@${fmtD(r.date)}</span>` : r.mc).join(" · ")}</td></tr>`).join("");
    const types = [...new Set(j.equipment.map((e) => e.type))];
    const eq = types.map((ty) => { const u = j.equipment.filter((e) => e.type === ty), lg = u.reduce((a, e) => a + dayDiff(e.placed, e.removed), 0), bl = j.estimate.equipDays[ty] || 0;
      return `<tr${cls(lg === bl)}><td>${esc(ty)}</td><td>${u.length}</td><td class="small">${u.map((e) => `${e.tag} ${fmtD(e.placed)} ${e.placed.slice(11)} to ${fmtD(e.removed)}`).join("<br>")}</td><td>${lg}</td><td>${bl}</td></tr>`; }).join("");
    const firstEq = Math.min(...j.equipment.map((e) => T(e.placed)));
    const ph = j.rooms.filter((r) => r.wet).map((rm) => { const p = j.photos.filter((x) => x.room === rm.name), bt = p.filter((x) => x.stage === "before"), bv = bt.filter((x) => T(x.at) <= firstEq);
      return `<tr${cls(bv.length > 0)}><td>${esc(rm.name)}</td><td>${bv.length}${bt.length > bv.length ? ` <span class="note small">(${bt.length - bv.length} tagged before, taken ${bt.map((x) => x.at.slice(11)).join(", ")})</span>` : ""}</td><td>${p.filter((x) => x.stage === "during").length}</td><td>${p.filter((x) => x.stage === "after").length}</td></tr>`; }).join("");
    let implied = SRC[j.loss.src].cat; if (hrs > DEGRADE_H && implied < 3) implied += 1;
    const gold = GOLD[j.id];
    $("alb-job").innerHTML = `
      <div class="row" style="justify-content:space-between"><div><b class="mono">${j.id}</b> · ${esc(j.company)} · carrier ${esc(j.carrier)} · claim <span class="mono">${j.claim}</span></div>
      <div>${gold.length ? pill("bad", gold.length + " hand-marked issue" + (gold.length > 1 ? "s" : "")) : pill("good", "clean file")}</div></div>
      <p class="small" style="margin:8px 0">Loss ${esc(j.loss.at)} · mitigation started ${esc(j.start)} (${Math.round(hrs)} h later) · source: ${esc(SRC[j.loss.src].label)}, implied category ${implied}</p>
      <div class="case"><div class="meta">AI job summary (synthetic)</div>${esc(j.ai.text)} ${j.ai.cat === implied ? pill("good", "category matches") : pill("bad", "category " + j.ai.cat + " vs " + implied)}</div>
      <div class="grid2" style="margin-top:12px">
        <div><div class="label">Floor plan · chamber A, class ${j.chamber.cls}</div>${planSvg(j)}
          <div class="tablewrap" style="margin-top:8px"><table><tr><th>Wet room</th><th>Plan sq ft</th><th>Estimate</th><th>Diff</th></tr>${rooms}</table></div></div>
        <div><div class="label">Moisture points (red ring = entry not on its visit day)</div>${mcSvg(j)}
          <div class="tablewrap" style="margin-top:8px"><table><tr><th>Point</th><th>Room</th><th>Material</th><th>Ref → goal</th><th>Readings in log order</th></tr>${pts}</table></div></div>
      </div>
      <div class="label" style="margin-top:14px">Daily drying log (grains per pound computed from temperature and RH)</div>
      <div class="tablewrap"><table><tr><th>Visit</th><th>Chamber</th><th>GPP</th><th>Unaffected</th><th>GPP</th><th>Depression</th></tr>${atm}</table></div>
      <div class="grid2" style="margin-top:14px">
        <div><div class="label">Equipment vs billing</div><div class="tablewrap"><table><tr><th>Type</th><th>Units</th><th>Placed to removed</th><th>Logged days</th><th>Billed</th></tr>${eq}</table></div>
          <p class="small${pl.ok ? "" : " err"}" style="margin:6px 0 0">Dry plan (placeholder rule): ${pl.sf} sq ft wet floor → ${pl.amMin} to ${pl.amMax} air movers, ${pl.dehu.toFixed(1)} pints/day LGR. Set on day 1: ${pl.am} air movers, ${pl.pints} pints/day.</p></div>
        <div><div class="label">Photos by room</div><div class="tablewrap"><table><tr><th>Wet room</th><th>Before (valid)</th><th>During</th><th>After</th></tr>${ph}</table></div></div>
      </div>
      <div class="grid2" style="margin-top:14px">
        <div><div class="label">Marked by hand</div>${gold.length ? gold.map((g) => `<div class="small" style="margin:4px 0">${pill("bad", CODES[g.code])} ${esc(g.why)}</div>`).join("") : '<div class="small note">Nothing to raise. Every check should pass.</div>'}</div>
        <div><div class="label">${esc(current)} flagged</div>${fl.length ? fl.map((f) => `<div class="small" style="margin:4px 0">${pill(gold.some((g) => g.code === f.code && nref(g.ref) === nref(f.ref)) ? "good" : "warn", CODES[f.code] || f.code)} <span class="mono">${esc(f.ref || "")}</span>${f.why ? " · " + esc(f.why) : ""}</div>`).join("") : '<div class="small note">No flags on this file.</div>'}</div>
      </div>`;
  }
  function renderAll() { renderTabs(); renderScore(); renderJob(); }

  function init() {
    $("alb-sel").innerHTML = JOBS.map((j) => `<option value="${j.id}">${j.id} · ${esc(SRC[j.loss.src].label)}${GOLD[j.id].length ? "" : " (clean)"}</option>`).join("");
    $("alb-sel").value = openJob;
    $("alb-sel").onchange = () => { openJob = $("alb-sel").value; renderJob(); };
    $("alb-paste").value = JSON.stringify(AI1.slice(0, 3), null, 1);
    $("alb-codes").textContent = Object.keys(CODES).join(", ");
    $("alb-go").onclick = () => {
      $("alb-err").textContent = "";
      try {
        const arr = JSON.parse($("alb-paste").value);
        if (!Array.isArray(arr)) throw new Error("Expected a JSON array of {job, code, ref}.");
        arr.forEach((f, i) => { if (!f || !GOLD[f.job]) throw new Error(`Item ${i + 1}: unknown job "${f && f.job}".`); if (!CODES[f.code]) throw new Error(`Item ${i + 1}: unknown code "${f.code}".`); });
        custom = arr; current = "My output"; renderAll();
      } catch (e) { $("alb-err").textContent = e.message; }
    };
    renderAll();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
