/* Candidate and job matching test set (demo). Six synthetic candidate profiles, thirteen Danish and English job ads
   from invented employers in invented towns, a small timetable for buses and a train, and reference rules that mark
   every candidate and job pair as suitable, not suitable or needs an advisor, with the reason. Two synthetic matching
   versions run their own (flawed) rules and are scored on good matches found, unsuitable jobs shown and advisor cases.
   No protected traits are modelled. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = (s) => { const [h, m] = s.split(":"); return +h * 60 + +m; };
  const hm = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
  const TODAY = "2026-12-14"; // a Monday
  const DAYN = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 0 };
  const dayList = (spec) => { const [a, b] = spec.split("-"); if (!b) return [DAYN[a]]; const o = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; return o.slice(o.indexOf(a), o.indexOf(b) + 1).map((d) => DAYN[d]); };
  const isWeekend = (d) => d === 0 || d === 6;

  // ---- Invented towns (km on a schematic plane) and a small timetable.
  const TOWNS = { Ravnsklev: [0, 0], "Kølvig": [8, 4], Tornhavn: [16, 6], "Bøgelund Øst": [22, 2], "Mølleris": [34, 12], Sandvra: [14, -8] };
  const LINES = [
    { id: "Bus 101", stops: [["Ravnsklev", 0], ["Kølvig", 12], ["Tornhavn", 25]], first: "05:45", every: 30, last: "22:45", back: "05:30", days: "all", color: "#2f5bea" },
    { id: "Bus 12", stops: [["Tornhavn", 0], ["Bøgelund Øst", 15]], first: "06:20", every: 30, last: "22:20", back: "06:00", days: "weekdays", color: "#c77d00" },
    { id: "Train R", stops: [["Tornhavn", 0], ["Mølleris", 25]], first: "05:15", every: 20, last: "23:15", back: "05:15", days: "all", color: "#7a4cc2" },
    { id: "Bus 340", stops: [["Sandvra", 0], ["Tornhavn", 25]], first: "06:05", every: 60, last: "21:05", back: "06:30", days: "weekdays", color: "#1f8a5b" },
  ];
  const WALK = 5, LOCAL = 10, TRANSFER = 2;
  const dist = (a, b) => Math.hypot(TOWNS[a][0] - TOWNS[b][0], TOWNS[a][1] - TOWNS[b][1]);
  function connections(weekend) { // every vehicle hop of one day, both directions
    const C = [];
    for (const L of LINES) {
      if (weekend && L.days === "weekdays") continue;
      const fwd = L.stops, span = fwd[fwd.length - 1][1], rev = fwd.slice().reverse().map(([s, t]) => [s, span - t]);
      [[fwd, L.first], [rev, L.back]].forEach(([st, first], dir) => {
        for (let d = T(first), k = 0; d <= T(L.last); d += L.every, k++) for (let i = 0; i + 1 < st.length; i++) C.push({ from: st[i][0], to: st[i + 1][0], dep: d + st[i][1], arr: d + st[i + 1][1], line: L.id, trip: `${L.id}/${dir}/${k}` });
      });
    }
    return C.sort((a, b) => a.dep - b.dep);
  }
  const CONN = { weekday: connections(false), weekend: connections(true) };
  function earliest(from, to, t, weekend) { // connection scan: be at `from` stop at time t
    const ea = { [from]: t }, tripOn = {}, via = {};
    for (const c of CONN[weekend ? "weekend" : "weekday"]) {
      const can = tripOn[c.trip] || (ea[c.from] !== undefined && ea[c.from] + (via[c.from] ? TRANSFER : 0) <= c.dep);
      if (!can) continue; tripOn[c.trip] = true;
      if (ea[c.to] === undefined || c.arr < ea[c.to]) { ea[c.to] = c.arr; via[c.to] = c; }
    }
    if (ea[to] === undefined) return null;
    const legs = []; let s = to; while (via[s]) { legs.unshift(via[s]); s = via[s].from; }
    const merged = []; legs.forEach((c) => { const l = merged[merged.length - 1]; if (l && l.trip === c.trip) { l.to = c.to; l.arr = c.arr; } else merged.push(Object.assign({}, c)); });
    return { arr: ea[to], legs: merged };
  }
  // Latest departure from home that still arrives by `start`; returns door-to-door minutes and the legs.
  function byTransit(home, town, start, weekend) {
    if (home === town) return { ok: true, minutes: LOCAL, leave: start - LOCAL, arrive: start, legs: [], how: "walk or bike in town" };
    for (let leave = start - 1; leave >= start - 240; leave--) {
      const e = earliest(home, town, leave + WALK, weekend); if (!e) continue;
      if (e.arr + WALK <= start) return { ok: true, minutes: e.arr + WALK - leave, leave, arrive: e.arr + WALK, legs: e.legs, how: "public transport" };
    }
    const e = earliest(home, town, start - 240 + WALK, weekend);
    return { ok: false, minutes: e ? e.arr + WALK - (start - 240) : null, arrive: e ? e.arr + WALK : null, legs: e ? e.legs : [], how: "public transport" };
  }
  const byCar = (home, town) => (home === town ? LOCAL : Math.round(dist(home, town) + 5)); // 60 km/h plus parking
  const byBike = (home, town) => (home === town ? LOCAL : Math.round((dist(home, town) / 15) * 60));

  // ---- Synthetic skills taxonomy: which skills a past job title implies.
  const TITLE_SKILLS = {
    Lagermedarbejder: ["picking", "packing", "goods receipt", "stock counting"], "Warehouse operative": ["picking", "packing", "goods receipt", "stock counting"],
    "Truckfører": ["forklift driving", "goods receipt"], "Køkkenmedhjælper": ["food prep", "dishwashing", "hygiene rules"],
    "Retail assistant": ["till", "customer service", "shelf filling"], Butiksassistent: ["till", "customer service", "shelf filling"],
  };
  const FORK = "forklift certificate", LIC_B = "driving licence B";
  const ALL_TYPES = ["Full-time", "Part-time", "Internship", "Apprenticeship", "Trainee position", "Student job"];

  // ---- Synthetic candidates (ids only; no names, ages or other personal traits).
  const CANDS = [
    { id: "K-901", town: "Ravnsklev", mode: "public transport", maxMin: 60, selfDriven: true, types: ["Full-time"], hoursMax: 37, avail: { wk: ["05:00", "23:00"], we: null }, certs: [], pending: [], titles: ["Lagermedarbejder"], extra: ["forklift driving"] },
    { id: "K-902", town: "Kølvig", mode: "car", maxMin: 45, selfDriven: true, types: ["Part-time"], hoursMax: 20, avail: { wk: ["07:00", "15:00"], we: null }, certs: [FORK], pending: [], titles: ["Warehouse operative"] },
    { id: "K-903", town: "Tornhavn", mode: "public transport", maxMin: 50, selfDriven: false, types: ["Full-time", "Part-time"], hoursMax: 30, avail: { wk: ["06:00", "22:00"], we: ["06:00", "22:00"] }, certs: [], pending: [], titles: ["Køkkenmedhjælper"] },
    { id: "K-904", town: "Sandvra", mode: "public transport or bike", maxMin: 60, selfDriven: false, types: ["Apprenticeship", "Trainee position", "Full-time"], hoursMax: 37, avail: { wk: ["06:00", "17:00"], we: null }, certs: [], pending: [{ cert: LIC_B, date: "2026-12-28" }], titles: ["Retail assistant"] },
    { id: "K-905", town: "Mølleris", mode: "car", maxMin: 40, selfDriven: true, types: ["Student job", "Part-time"], hoursMax: 15, avail: { wk: ["16:00", "22:00"], we: ["08:00", "22:00"] }, certs: [], pending: [], titles: ["Butiksassistent"] },
    { id: "K-906", town: "Tornhavn", mode: "public transport", maxMin: 45, selfDriven: false, types: ["Full-time"], hoursMax: 37, avail: { wk: ["06:00", "19:00"], we: null }, certs: [FORK], pending: [], titles: ["Truckfører"] },
  ];
  CANDS.forEach((c) => (c.skills = [...new Set(c.titles.flatMap((t) => TITLE_SKILLS[t] || []).concat(c.extra || []))]));

  // ---- Synthetic job ads. Employers are invented. `shiftMode` any = the candidate picks one of the shifts.
  const S = (days, a, b) => ({ days, start: a, end: b });
  const JOBS = [
    { id: "J-11", lang: "DA", title: "Lagermedarbejder til dagshold", employer: "Brimlo Logistik ApS", town: "Bøgelund Øst", type: "Full-time", hours: 37, shifts: [S("Mon-Fri", "06:00", "14:00")], skills: ["picking", "packing"], req: [], nice: [], deadline: "2027-01-08", start: "2027-01-11",
      text: "Brimlo Logistik søger en lagermedarbejder på fuldtid (37 timer) til plukning og pakning. Arbejdstid mandag til fredag kl. 06.00–14.00. Arbejdssted: Bøgelund Øst. Ansøgningsfrist 8. januar 2027, start 11. januar 2027." },
    { id: "J-12", lang: "EN", title: "Warehouse operative, afternoon shift", employer: "Kvellar Freight", town: "Bøgelund Øst", type: "Full-time", hours: 37, shifts: [S("Mon-Fri", "14:00", "22:00")], skills: ["picking", "packing", "goods receipt"], req: [], nice: [], deadline: "2027-01-15", start: "2027-01-18",
      text: "Kvellar Freight is hiring a full-time warehouse operative (37 hours) for picking, packing and goods receipt. Monday to Friday, 14:00–22:00, at Bøgelund Øst. Apply by 15 January 2027, start 18 January 2027." },
    { id: "J-13", lang: "DA", title: "Truckfører", employer: "Brimlo Logistik ApS", town: "Tornhavn", type: "Full-time", hours: 37, shifts: [S("Mon-Fri", "07:00", "15:00")], skills: ["forklift driving", "goods receipt"], req: [FORK], nice: [], deadline: "2027-01-05", start: "2027-01-11",
      text: "Brimlo Logistik søger en truckfører på fuldtid (37 timer) til varemodtagelse på havnen i Tornhavn. Truckcertifikat er påkrævet. Mandag til fredag kl. 07.00–15.00. Ansøgningsfrist 5. januar 2027." },
    { id: "J-14", lang: "DA", title: "Pakkerimedarbejder, deltid 20 timer", employer: "Pakkelyn ApS", town: "Kølvig", type: "Part-time", hours: 20, shifts: [S("Mon-Fri", "08:00", "12:00")], skills: ["packing"], req: [], nice: [], deadline: "2026-12-20", start: "2027-01-04",
      text: "Pakkelyn ApS i Kølvig søger en pakkerimedarbejder på deltid (20 timer) til pakning af ordrer. Mandag til fredag kl. 08.00–12.00. Ansøgningsfrist 20. december 2026, start 4. januar 2027." },
    { id: "J-15", lang: "EN", title: "Warehouse assistant, 25 hours", employer: "Pakkelyn ApS", town: "Kølvig", type: "Part-time", hours: 25, shifts: [S("Mon-Fri", "07:00", "12:00")], skills: ["picking", "packing"], req: [], nice: [], deadline: "2027-01-10", start: "2027-01-18",
      text: "Pakkelyn ApS in Kølvig needs a part-time warehouse assistant for picking and packing, 25 hours a week, Monday to Friday 07:00–12:00. Apply by 10 January 2027." },
    { id: "J-16", lang: "DA", title: "Lagermedarbejder, deltid", employer: "Brimlo Logistik ApS", town: "Kølvig", type: "Part-time", hours: 25, hoursMin: 15, shiftMode: "any", shifts: [S("Mon-Fri", "08:00", "13:00"), S("Mon-Fri", "13:00", "18:00")], skills: ["picking"], req: [], nice: [], deadline: "2027-01-12", start: "2027-01-18",
      text: "Brimlo Logistik i Kølvig søger en lagermedarbejder til plukning. Timetal efter aftale, 15–25 timer om ugen. Vælg mellem formiddag kl. 08.00–13.00 eller eftermiddag kl. 13.00–18.00, mandag til fredag." },
    { id: "J-17", lang: "EN", title: "Kitchen assistant, weekends and Friday evening", employer: "Kantine Halmø", town: "Tornhavn", type: "Part-time", hours: 28, shifts: [S("Fri", "17:00", "22:00"), S("Sat-Sun", "10:00", "21:30")], skills: ["food prep", "dishwashing"], req: [], nice: [], deadline: "2027-01-06", start: "2027-01-08",
      text: "Kantine Halmø in Tornhavn is looking for a part-time kitchen assistant (28 hours) for food prep and dishwashing. Friday 17:00–22:00, Saturday and Sunday 10:00–21:30. Apply by 6 January 2027." },
    { id: "J-18", lang: "DA", title: "Køkkenmedhjælper til café", employer: "Café Ostrel", town: "Mølleris", type: "Part-time", hours: 25, shifts: [S("Mon-Fri", "07:00", "12:00")], skills: ["food prep", "dishwashing"], req: [], nice: [], deadline: "2026-12-01", start: "2026-12-07",
      text: "Café Ostrel i Mølleris søger en køkkenmedhjælper på deltid (25 timer) til madlavning og opvask. Mandag til fredag kl. 07.00–12.00. Ansøgningsfrist 1. december 2026." },
    { id: "J-19", lang: "DA", title: "Butiksassistent, elev", employer: "Hjørnelund Købmand", town: "Sandvra", type: "Apprenticeship", hours: 37, shifts: [S("Mon-Fri", "08:00", "16:00")], skills: ["till", "customer service", "shelf filling"], req: [], nice: [], deadline: "2027-01-15", start: "2027-02-01",
      text: "Hjørnelund Købmand i Sandvra søger en detailelev (37 timer) til kasse, kundeservice og vareopfyldning. Mandag til fredag kl. 08.00–16.00. Ansøgningsfrist 15. januar 2027." },
    { id: "J-20", lang: "DA", title: "Chauffør, trainee", employer: "Brimlo Logistik ApS", town: "Tornhavn", type: "Trainee position", hours: 37, shifts: [S("Mon-Fri", "07:00", "15:00")], skills: ["customer service"], req: [LIC_B], nice: [], deadline: "2027-01-04", start: "2027-01-11",
      text: "Brimlo Logistik søger en trainee til varekørsel fra Tornhavn. Kørekort kategori B er påkrævet, og kundeservice er en del af jobbet. Mandag til fredag kl. 07.00–15.00, start 11. januar 2027." },
    { id: "J-21", lang: "EN", title: "Student assistant, weekend shop", employer: "Hjørnelund Købmand", town: "Mølleris", type: "Student job", hours: 12, shifts: [S("Sat-Sun", "09:00", "15:00")], skills: ["till", "customer service"], req: [], nice: [], deadline: "2027-01-08", start: "2027-01-09",
      text: "Hjørnelund Købmand in Mølleris needs a student assistant for till work and customer service, 12 hours a week, Saturday and Sunday 09:00–15:00. Apply by 8 January 2027." },
    { id: "J-22", lang: "EN", title: "Warehouse operative, weekend team", employer: "Kvellar Freight", town: "Tornhavn", type: "Full-time", hours: 36, shifts: [S("Thu-Sun", "07:00", "16:00")], skills: ["forklift driving", "goods receipt"], req: [FORK], nice: [], deadline: "2027-01-11", start: "2027-01-14",
      text: "Kvellar Freight in Tornhavn is hiring a full-time forklift operator for goods receipt, Thursday to Sunday 07:00–16:00 (36 hours). Forklift certificate required." },
    { id: "J-23", lang: "DA", title: "Logistikassistent", employer: "Pakkelyn ApS", town: "Kølvig", type: "Full-time", hours: 37, shifts: [S("Mon-Fri", "07:00", "15:00")], skills: ["picking", "goods receipt"], req: [], nice: [FORK], deadline: "2027-01-08", start: "2027-01-11",
      text: "Pakkelyn ApS i Kølvig søger en logistikassistent på fuldtid (37 timer) til plukning og varemodtagelse. Truckcertifikat er en fordel. Mandag til fredag kl. 07.00–15.00." },
  ];
  const JB = Object.fromEntries(JOBS.map((j) => [j.id, j]));

  // ---- Matching rules. A version is the same checks with some of them done differently.
  const REF = { skills: "taxonomy", deadline: true, commute: "exact", hours: "flex", certs: "required", pending: "advisor", shiftDays: true };
  const VERSIONS = {
    "Matcher v1 (synthetic)": { skills: "title", deadline: false, commute: "car", hours: "max", certs: "all", pending: "held", shiftDays: true },
    "Matcher v2 (synthetic)": { skills: "taxonomy", deadline: true, commute: "midday", hours: "flex", certs: "required", pending: "advisor", shiftDays: false },
  };
  const toks = (s) => s.toLowerCase().split(/[^a-zæøå]+/).filter((w) => w.length >= 4);
  function shiftFits(c, sh, F) {
    if (!F.shiftDays) { const w = [c.avail.wk, c.avail.we].filter(Boolean); const a = Math.min(...w.map((x) => T(x[0]))), b = Math.max(...w.map((x) => T(x[1]))); return T(sh.start) >= a && T(sh.end) <= b; }
    return dayList(sh.days).every((d) => { const w = isWeekend(d) ? c.avail.we : c.avail.wk; return w && T(sh.start) >= T(w[0]) && T(sh.end) <= T(w[1]); });
  }
  function commute(c, j, sh, F) {
    const days = dayList(sh.days), start = T(sh.start);
    if (F.commute === "car" || c.mode === "car") { const m = byCar(c.town, j.town); return { ok: m <= c.maxMin, minutes: m, how: "car" }; }
    const bike = c.mode.includes("bike") ? byBike(c.town, j.town) : Infinity;
    if (F.commute === "midday") { let best = Infinity; for (let L = T("11:00"); L <= T("13:00"); L++) { const e = c.town === j.town ? { arr: L + LOCAL - WALK } : earliest(c.town, j.town, L + WALK, false); if (e) best = Math.min(best, e.arr + WALK - L); } const m = Math.min(best, bike); return { ok: m <= c.maxMin, minutes: m, how: "typical midday journey" }; }
    const res = [...new Set(days.map(isWeekend))].map((we) => ({ we, r: byTransit(c.town, j.town, start, we) }));
    const worst = res.find((x) => !x.r.ok) || res.reduce((a, b) => (b.r.minutes > a.r.minutes ? b : a));
    if (bike <= c.maxMin && (!worst.r.ok || bike < worst.r.minutes)) return { ok: true, minutes: bike, how: "bike" };
    return { ok: worst.r.ok && worst.r.minutes <= c.maxMin, minutes: worst.r.minutes, how: "public transport", detail: worst.r, weekend: worst.we, late: !worst.r.ok };
  }
  function judge(c, j, F) {
    const no = [], adv = [];
    if (F.skills === "title") { const ct = new Set(c.titles.flatMap(toks)); if (!toks(j.title).some((t) => ct.has(t))) return { label: "not suitable", no: ["title does not match a CV title"], adv: [] }; }
    else { const miss = j.skills.filter((s) => !c.skills.includes(s)); if (miss.length) no.push(`missing skill: ${miss.join(", ")}`); }
    if (F.deadline && j.deadline < TODAY) no.push(`ad closed on ${j.deadline}`);
    if (!c.types.includes(j.type)) no.push(`${j.type} is not in the plan (${c.types.join(", ")})`);
    if (F.hours === "flex" && j.hoursMin) { if (j.hoursMin > c.hoursMax) no.push(`at least ${j.hoursMin} h a week, plan allows ${c.hoursMax}`); else if (j.hours > c.hoursMax) adv.push(`hours by agreement (${j.hoursMin} to ${j.hours} h), plan allows ${c.hoursMax}: agree the hours first`); }
    else if (j.hours > c.hoursMax) no.push(`${j.hours} h a week, plan allows ${c.hoursMax}`);
    for (const cert of F.certs === "all" ? j.req.concat(j.nice) : j.req) {
      if (c.certs.includes(cert)) continue;
      const p = c.pending.find((x) => x.cert === cert);
      if (p && F.pending === "held") continue;
      if (p && p.date <= j.start) adv.push(`${cert} expected ${p.date}, before the ${j.start} start: confirm first`);
      else no.push(`requires ${cert}`);
    }
    const fit = j.shifts.filter((sh) => shiftFits(c, sh, F));
    const okShifts = j.shiftMode === "any" ? fit.slice(0, 1) : fit.length === j.shifts.length ? fit : [];
    if (!okShifts.length) no.push(`shift ${j.shifts.filter((sh) => !shiftFits(c, sh, F)).map((sh) => `${sh.days} ${sh.start}–${sh.end}`).join(", ")} is outside the plan's availability`);
    const cm = (okShifts.length ? okShifts : j.shifts).map((sh) => commute(c, j, sh, F));
    const bad = cm.find((x) => !x.ok);
    if (bad) no.push(bad.late ? (bad.detail.arrive == null ? `no public transport connection${bad.weekend ? " on weekends" : ""} in time for the ${hm(T((okShifts[0] || j.shifts[0]).start))} start` : `by ${bad.how} the earliest arrival is ${hm(bad.detail.arrive)}, after the ${hm(T((okShifts[0] || j.shifts[0]).start))} start${bad.weekend ? " on weekends" : ""}`) : `commute ${bad.minutes} min by ${bad.how}, plan allows ${c.maxMin}`);
    return { label: no.length ? "not suitable" : adv.length ? "needs advisor" : "suitable", no, adv, commute: cm[0] };
  }
  const PAIRS = []; CANDS.forEach((c) => JOBS.forEach((j) => { const g = judge(c, j, REF); PAIRS.push({ c, j, g, tags: tagsOf(c, j, g) }); }));
  function tagsOf(c, j, g) {
    const t = [];
    if (g.no.some((r) => /^missing skill/.test(r))) return t; // plain non-matches carry no planted trap
    if (g.label === "suitable" && !toks(j.title).some((x) => c.titles.flatMap(toks).includes(x))) t.push("same skills, different title");
    if (j.nice.length && g.label !== "not suitable") t.push("certificate only an advantage");
    g.no.concat(g.adv).forEach((r) => {
      if (/^ad closed/.test(r)) t.push("closed ad"); else if (/^requires/.test(r)) t.push("required certificate"); else if (/expected/.test(r)) t.push("certificate pending");
      else if (/h a week|hours by/.test(r)) t.push("hours limit"); else if (/^shift/.test(r)) t.push("shift limit"); else if (/not in the plan/.test(r)) t.push("job type"); else if (/earliest arrival|commute|connection/.test(r)) t.push("commute");
    });
    if (g.label !== "not suitable" && c.mode !== "car" && c.town !== j.town) t.push("public transport");
    return [...new Set(t)];
  }
  const relevant = (p) => p.tags.length > 0 || p.g.label !== "not suitable";
  function runVersion(F) {
    const out = {}; CANDS.forEach((c) => (out[c.id] = { show: [], advisor: [] }));
    PAIRS.forEach((p) => { const r = judge(p.c, p.j, F); if (r.label === "suitable") out[p.c.id].show.push(p.j.id); else if (r.label === "needs advisor") out[p.c.id].advisor.push(p.j.id); });
    return out;
  }
  const RELEASES = Object.fromEntries(Object.entries(VERSIONS).map(([n, F]) => [n, runVersion(F)]));

  // ---- Scoring: every one of the 78 pairs gets a decision (shown, passed to an advisor, or not shown).
  const list = (v) => (Array.isArray(v) ? v : String(v || "").split(/[\s,;]+/)).map((x) => String(x).trim().toUpperCase()).filter(Boolean);
  function score(rel) {
    const rows = PAIRS.map((p) => {
      const o = rel[p.c.id] || {}, shown = list(o.show).includes(p.j.id), sent = list(o.advisor).includes(p.j.id);
      const dec = sent ? "advisor" : shown ? "shown" : "not shown", want = p.g.label === "suitable" ? "shown" : p.g.label === "needs advisor" ? "advisor" : "not shown";
      return { p, dec, want, ok: dec === want };
    });
    const c = (f) => rows.filter(f).length, tags = {};
    rows.filter((x) => relevant(x.p)).forEach((x) => x.p.tags.concat(x.p.j.lang === "DA" ? ["Danish ad"] : ["English ad"]).forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (x.ok) tags[t].ok++; }));
    return { rows, tags, n: rows.length, ok: c((x) => x.ok), good: c((x) => x.want === "shown" && x.dec === "shown"), goodN: c((x) => x.want === "shown"),
      badShown: c((x) => x.want === "not shown" && x.dec === "shown"), badSelf: c((x) => x.want === "not shown" && x.dec === "shown" && x.p.c.selfDriven),
      advMissed: c((x) => x.want === "advisor" && x.dec !== "advisor"), advN: c((x) => x.want === "advisor"), advNeedless: c((x) => x.want !== "advisor" && x.dec === "advisor") };
  }

  // ---- Rendering
  const LBL = { suitable: '<span class="pill good">suitable</span>', "not suitable": '<span class="pill bad">not suitable</span>', "needs advisor": '<span class="pill info">needs advisor</span>' };
  function mapSvg(c, j) {
    const X = (x) => 30 + x * 9, Y = (y) => 150 - y * 8; let s = "";
    for (const L of LINES) s += `<polyline fill="none" stroke="${L.color}" stroke-width="3" stroke-opacity=".35" points="${L.stops.map(([t]) => `${X(TOWNS[t][0])},${Y(TOWNS[t][1])}`).join(" ")}"/>`;
    const r = c && j ? judge(c, j, REF).commute : null;
    if (r && r.detail) r.detail.legs.forEach((l) => { const Lc = LINES.find((x) => x.id === l.line); s += `<line x1="${X(TOWNS[l.from][0])}" y1="${Y(TOWNS[l.from][1])}" x2="${X(TOWNS[l.to][0])}" y2="${Y(TOWNS[l.to][1])}" stroke="${Lc.color}" stroke-width="5"/>`; });
    if (r && (r.how === "car" || r.how === "bike") && c.town !== j.town) s += `<line x1="${X(TOWNS[c.town][0])}" y1="${Y(TOWNS[c.town][1])}" x2="${X(TOWNS[j.town][0])}" y2="${Y(TOWNS[j.town][1])}" stroke="#5d6170" stroke-width="2" stroke-dasharray="5 4"/>`;
    for (const [n, [x, y]] of Object.entries(TOWNS)) { const hi = c && (n === c.town || n === j.town); s += `<circle cx="${X(x)}" cy="${Y(y)}" r="${hi ? 7 : 5}" fill="${c && n === c.town ? "#10131a" : j && n === j.town ? "#b3261e" : "#fff"}" stroke="#10131a"/><text x="${X(x)}" y="${Y(y) - 10}" font-size="10.5" text-anchor="middle" fill="#2b2f3a">${esc(n)}</text>`; }
    s += LINES.map((L, i) => `<text x="${10 + i * 92}" y="232" font-size="10" fill="${L.color}">■ ${esc(L.id)}${L.days === "weekdays" ? " (Mon–Fri)" : ""}</text>`).join("");
    return `<svg viewBox="0 0 370 240" width="100%" role="img" aria-label="Invented towns and transit lines">${s}</svg><div class="note small">Invented towns on a schematic plane. ● home · <span style="color:#b3261e">●</span> workplace</div>`;
  }
  function commuteText(c, j, g) {
    const r = g.commute; if (!r) return "";
    if (r.how !== "public transport") return `${r.how === "car" ? "By car" : r.how === "bike" ? "By bike" : esc(r.how)}: ${r.minutes} min each way (limit ${c.maxMin}).`;
    const d = r.detail; const legs = d.legs.map((l) => `${esc(l.line)} ${hm(l.dep)} ${esc(l.from)} → ${hm(l.arr)} ${esc(l.to)}`).join(", then ");
    if (!d.ok) return `By public transport${r.weekend ? " on weekends" : ""} the earliest journey is ${legs || "none"}, arriving ${d.arrive != null ? hm(d.arrive) : "never"} at the door. The shift starts ${hm(T(j.shifts[0].start))}. By car it would be ${byCar(c.town, j.town)} min.`;
    return `By public transport${r.weekend ? " (weekend timetable)" : ""}: leave ${hm(d.leave)}${legs ? ", " + legs : " and walk or bike"}, at the door ${hm(d.arrive)}: ${d.minutes} min (limit ${c.maxMin}).`;
  }
  function candCard(c) {
    const av = (w) => (w ? `${w[0]}–${w[1]}` : "not available");
    return `<div class="label">${c.id} (synthetic) ${c.selfDriven ? '<span class="pill good">self-driven</span>' : '<span class="pill info">advisor-led</span>'}</div>
      <div class="small" style="margin-top:6px"><b>Lives in</b> ${esc(c.town)} · <b>travels by</b> ${esc(c.mode)}, at most ${c.maxMin} min each way</div>
      <div class="small"><b>Plan:</b> ${c.types.map(esc).join(", ")} · up to ${c.hoursMax} h a week · weekdays ${av(c.avail.wk)} · weekends ${av(c.avail.we)}</div>
      <div class="small"><b>CV titles:</b> ${c.titles.map(esc).join(", ")} · <b>skills:</b> ${c.skills.map(esc).join(", ")}</div>
      <div class="small"><b>Certificates:</b> ${c.certs.length ? c.certs.map(esc).join(", ") : "none"}${c.pending.length ? ` · <b>pending:</b> ${c.pending.map((p) => `${esc(p.cert)} (test ${p.date})`).join(", ")}` : ""}</div>`;
  }
  function adCard(c, j) {
    const p = PAIRS.find((x) => x.c === c && x.j === j), g = p.g;
    return `<div class="label">${j.id} · ${j.lang === "DA" ? "Danish" : "English"} ad · ${esc(j.type)}</div><div style="font-size:16px;margin:4px 0"><b>${esc(j.title)}</b> · ${esc(j.employer)} (invented) · ${esc(j.town)}</div>
      <div class="small" style="background:var(--accent-soft);padding:8px 10px;border-radius:8px">${esc(j.text)}</div>
      <div class="small" style="margin-top:8px"><b>Hand label for ${c.id}:</b> ${LBL[g.label]} ${p.tags.map((t) => `<span class="pill warn">${esc(t)}</span>`).join(" ")}</div>
      ${g.no.map((r) => `<div class="small">✗ ${esc(r)}</div>`).join("")}${g.adv.map((r) => `<div class="small">? ${esc(r)}</div>`).join("")}
      ${g.label === "suitable" ? `<div class="small">✓ skills ${j.skills.map(esc).join(", ")} covered by ${c.titles.map(esc).join(", ")}${j.nice.length ? `; ${j.nice.map(esc).join(", ")} is only an advantage` : ""}</div>` : ""}
      <div class="note small" style="margin-top:6px">${commuteText(c, j, g)}</div>`;
  }
  function matrix(selC, selJ) {
    const col = { suitable: "var(--good-soft)", "not suitable": "#f4f3ef", "needs advisor": "var(--accent-soft)" }, sym = { suitable: "✓", "not suitable": "·", "needs advisor": "?" };
    return `<div class="tablewrap"><table><tr><th></th>${JOBS.map((j) => `<th class="mono small" title="${esc(j.title)}">${j.id.slice(2)}<br><span class="note">${j.lang}</span></th>`).join("")}</tr>${CANDS.map((c) => `<tr><th class="mono small">${c.id}</th>${JOBS.map((j) => { const p = PAIRS.find((x) => x.c === c && x.j === j); const on = c === selC && j === selJ; return `<td data-c="${c.id}" data-j="${j.id}" style="cursor:pointer;text-align:center;background:${col[p.g.label]};${on ? "outline:2px solid var(--accent)" : ""}${p.g.label === "not suitable" && p.tags.length ? ";color:var(--bad);font-weight:600" : ""}" title="${esc(p.g.label)}">${p.g.label === "not suitable" && p.tags.length ? "✗" : sym[p.g.label]}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <div class="note small">✓ suitable · ? needs advisor · ✗ not suitable because of a planted trap · · not suitable, no skill or plan match. Click a cell.</div>`;
  }
  function renderScore(s, base) {
    const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
    const stat = (label, val, bad, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const reg = base ? s.rows.filter((x, i) => !x.ok && base.rows[i].ok) : [], fix = base ? s.rows.filter((x, i) => x.ok && !base.rows[i].ok) : [];
    let h = `<div class="grid3">
      ${stat("Good matches found", `${s.good}/${s.goodN}`, s.good < s.goodN, "suitable jobs shown to the candidate")}
      ${stat("Unsuitable jobs shown", `${s.badShown}`, s.badShown > 0, `${s.badSelf} of them to self-driven candidates`)}
      ${stat("Advisor cases missed", `${s.advMissed}/${s.advN}`, s.advMissed > 0, "decided alone where an advisor should look first")}
      ${stat("Needless advisor referrals", `${s.advNeedless}`, s.advNeedless > 0, "sent to an advisor with a clear answer available")}
      ${stat("Pairs decided right", `${s.ok}/${s.n} <small>${pct(s.ok, s.n)}%</small>`, s.ok < s.n, base ? `${fix.length} fixed · ${reg.length} newly broken against v1` : "show, hide or pass to an advisor")}
      <div class="card"><div class="label">Pairs right by trap</div>${Object.entries(s.tags).map(([t, v]) => `<div class="row small" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar" style="margin-bottom:5px"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div>`).join("")}</div>
    </div>`;
    const fails = s.rows.filter((x) => !x.ok);
    const what = { "shown|not shown": "unsuitable job shown", "not shown|shown": "good match missed", "shown|advisor": "shown without an advisor", "not shown|advisor": "hidden instead of going to an advisor", "advisor|shown": "needless advisor referral", "advisor|not shown": "needless advisor referral" };
    h += `<div style="margin-top:16px"><div class="label">${fails.length ? "Pairs this version decides wrong" : "Every pair is decided right"}</div>` + fails.map((x) => {
      const i = s.rows.indexOf(x), newly = base && base.rows[i].ok, g = x.p.g;
      return `<div class="case fail"><div class="meta">${x.p.c.id} × ${x.p.j.id} (${x.p.j.lang}) · ${x.p.tags.map(esc).join(" · ")} ${newly ? '<span class="pill bad">newly broken</span>' : ""} <span class="pill bad">${what[x.dec + "|" + x.want]}</span>${x.p.c.selfDriven && x.dec === "shown" ? ' <span class="pill warn">self-driven candidate</span>' : ""}</div>
        <div>${esc(x.p.j.title)} · ${esc(x.p.j.employer)} · ${esc(x.p.j.town)}</div>
        <div class="small">Hand label ${LBL[g.label]} ${esc(g.no.concat(g.adv).join("; ") || "all checks pass")}</div></div>`;
    }).join("") + `</div>`;
    return h;
  }
  const relJson = (rel) => "{\n" + Object.entries(rel).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n}";

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const selC = $("cdm-c"), selJ = $("cdm-j");
    selC.innerHTML = CANDS.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.titles[0])} · ${esc(c.town)} · ${esc(c.mode)}</option>`).join("");
    const fillJobs = () => { const c = CANDS.find((x) => x.id === selC.value) || CANDS[0]; const order = PAIRS.filter((p) => p.c === c).sort((a, b) => (relevant(b) - relevant(a))); selJ.innerHTML = order.map((p) => `<option value="${p.j.id}">${p.j.id} · ${p.g.label} · ${esc(p.j.title)}</option>`).join(""); };
    const pick = () => {
      const c = CANDS.find((x) => x.id === selC.value) || CANDS[0], j = JB[selJ.value] || JOBS[0];
      $("cdm-cand").innerHTML = candCard(c); $("cdm-ad").innerHTML = adCard(c, j); $("cdm-map").innerHTML = mapSvg(c, j); $("cdm-mx").innerHTML = matrix(c, j);
    };
    selC.onchange = () => { fillJobs(); pick(); }; selJ.onchange = pick;
    $("cdm-mx").onclick = (e) => { const td = e.target.closest && e.target.closest("td[data-c]"); if (td) { selC.value = td.dataset.c; fillJobs(); selJ.value = td.dataset.j; pick(); } };
    fillJobs(); pick();
    const names = Object.keys(RELEASES); let cur = names[0];
    const tabs = $("cdm-tabs"), ta = $("cdm-ta"), out = $("cdm-out"), msg = $("cdm-msg");
    const fill = () => { ta.value = relJson(cur === "__own" ? Object.fromEntries(CANDS.map((c) => [c.id, { show: [], advisor: [] }])) : RELEASES[cur]); };
    const show = () => {
      tabs.innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-i="own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
      [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.dataset.i === "own" ? "__own" : names[+b.dataset.i]; fill(); show(); run(); }));
    };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by candidate id"); msg.textContent = ""; }
      catch (e) { msg.innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      out.innerHTML = renderScore(score(rel), cur !== names[0] ? score(RELEASES[names[0]]) : null);
    };
    $("cdm-go").onclick = run; fill(); show(); run();
  });
})();
