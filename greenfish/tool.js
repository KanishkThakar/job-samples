/* Fleet chat answer test set (demo). Synthetic catch logs for two invented fleets (one is the signed-in account,
   the other is not visible to it), 13 questions in English and Icelandic with planted traps, a reference resolver that
   computes each hand-checked answer and the records it comes from, and a scorer for chat versions. Two synthetic chat
   versions run the same resolver with realistic mistakes switched on. Fleets, vessels, grounds and catches are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r1 = (x) => Math.round(x * 10) / 10;
  const fmt = (x) => Math.round(x).toLocaleString("en-GB");

  // ---- Dates as day numbers (UTC) so every window is exact.
  const D = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
  const S = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  const dow = (n) => new Date(n * 864e5).getUTCDay(); // 0 = Sunday
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const nice = (n) => { const d = new Date(n * 864e5); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const TODAY = D("2026-11-18"); // the day the questions are asked (a Wednesday); logs run to the day before

  // ---- The signed-in account and the vessels. Brekka fished for Selmora (as SM-953) until it joined Ardvik.
  const ACCOUNT = { fleet: "Ardvik", label: "Ardvik fleet office", seasonStart: "09-01" };
  const VESSELS = [
    { name: "Skerja", gear: "demersal", hist: [{ fleet: "Ardvik", reg: "AV-901", from: "2020-01-01" }] },
    { name: "Lóma", gear: "demersal", hist: [{ fleet: "Ardvik", reg: "AV-902", from: "2020-01-01" }] },
    { name: "Hrafnía", gear: "pelagic", hist: [{ fleet: "Ardvik", reg: "AV-904", from: "2020-01-01" }] },
    { name: "Brekka", gear: "pelagic", hist: [{ fleet: "Selmora", reg: "SM-953", from: "2020-01-01" }, { fleet: "Ardvik", reg: "AV-903", from: "2026-02-01" }] },
    { name: "Mórey", gear: "demersal", hist: [{ fleet: "Selmora", reg: "SM-951", from: "2020-01-01" }] },
    { name: "Glitra", gear: "pelagic", hist: [{ fleet: "Selmora", reg: "SM-952", from: "2020-01-01" }] },
  ];
  const VB = Object.fromEntries(VESSELS.map((v) => [v.name, v]));
  const memberAt = (v, day) => { let m = null; for (const h of v.hist) if (D(h.from) <= day) m = h; return m; };
  const GROUNDS = { // schematic positions on an invented chart, not real coordinates
    "Grey Ridge": { x: 70, y: 60, kind: "demersal", cod: 1.1 }, "Lantern Deep": { x: 150, y: 120, kind: "demersal", cod: 1.25 },
    "Wickel Bank": { x: 60, y: 165, kind: "demersal", cod: 0.95 }, "Mardle Hole": { x: 175, y: 195, kind: "demersal", cod: 1.0 },
    "Tolva Flats": { x: 280, y: 55, kind: "pelagic", p: 95 }, "Cinder Edge": { x: 300, y: 150, kind: "pelagic", p: 85 }, "Rimfrost Bank": { x: 250, y: 210, kind: "pelagic", p: 105 },
  };
  const DEM = ["Grey Ridge", "Lantern Deep", "Wickel Bank", "Mardle Hole"], PEL = ["Tolva Flats", "Cinder Edge", "Rimfrost Bank"];
  const SPECIES = ["Atlantic cod", "Haddock", "Saithe", "Golden redfish", "Beaked redfish", "Atlantic mackerel", "Atlantic herring"];

  // ---- Catch log lines: one line per vessel, fishing day and species. 2025 lines were imported from an older
  // logbook and store weight in tonnes; 2026 lines store kilos. Both are stated in the `unit` field.
  const R = rng(4417); const RECS = [], TRIPS = []; let seq = 0;
  const pick = (a) => a[Math.floor(R() * a.length)];
  const between = (a, b) => a + R() * (b - a);
  function fishDay(v, day, ground, trip, rateBoost) {
    const m = memberAt(v, day), yr = +S(day).slice(0, 4), lines = [];
    const g = GROUNDS[ground];
    if (v.gear === "demersal") {
      const main = R() < 0.65 ? "Atlantic cod" : "Haddock";
      const second = R() < 0.35 ? (main === "Atlantic cod" ? "Haddock" : "Atlantic cod") : pick(["Saithe", "Saithe", "Golden redfish", "Beaked redfish"]);
      const rate = { "Atlantic cod": 1, Haddock: 0.7, Saithe: 0.8, "Golden redfish": 0.6, "Beaked redfish": 0.5 };
      lines.push([main, Math.round(between(9, 13) * 2) / 2], [second, Math.round(between(3, 6) * 2) / 2]);
      lines.forEach((l) => l.push(l[1] * g.cod * (rateBoost || 1) * rate[l[0]] * between(0.85, 1.15) * 1000));
    } else {
      const sp = +S(day).slice(5, 7) <= 9 ? "Atlantic mackerel" : "Atlantic herring";
      const tow = Math.round(between(3, 8) * 2) / 2; lines.push([sp, tow, tow * g.p * between(0.8, 1.2) * 1000]);
    }
    for (const [sp, tow, kg] of lines) {
      seq++;
      RECS.push({ id: "R-9" + String(seq).padStart(4, "0"), date: S(day), day, fleet: m.fleet, reg: m.reg, vessel: v.name, trip, ground, species: sp,
        w: yr === 2025 ? r1(kg / 1000) : Math.round(kg), unit: yr === 2025 ? "t" : "kg", tow });
    }
  }
  function addTrip(v, start, end, legs, boost) { // legs: [[firstDay, lastDay, ground], ...]
    const m = memberAt(v, start); const id = `T-${m.reg}-${S(start).slice(2, 4)}${String(TRIPS.filter((t) => t.reg === m.reg).length + 1).padStart(2, "0")}`;
    TRIPS.push({ id, vessel: v.name, reg: m.reg, fleet: m.fleet, start: S(start), end: end == null ? null : S(end), endDay: end });
    for (const [a, b, gr] of legs) for (let d = a; d <= Math.min(b, TODAY - 1); d++) fishDay(v, d, gr, id, boost && boost(d, gr));
  }
  function randomTrips(v, from, to, pool, boost) {
    let d = from + Math.floor(R() * 3);
    while (true) {
      const len = 5 + Math.floor(R() * 3), end = d + len - 1; if (end > to) break;
      addTrip(v, d, end, [[d + 1, end, pick(pool)]], boost); d = end + 2 + Math.floor(R() * 2);
    }
  }
  const selmoraBoost = (d, gr) => (S(d).slice(0, 7) === "2026-10" && gr === "Mardle Hole" ? 1.9 : 1);
  for (const yr of [2025, 2026]) {
    const a = D(yr + "-08-17"), b = yr === 2025 ? D("2025-11-30") : D("2026-10-31");
    for (const v of VESSELS) {
      const pool = v.gear === "demersal" ? DEM : PEL;
      if (v.name === "Mórey" && yr === 2026) { randomTrips(v, a, D("2026-09-30"), pool); randomTrips(v, D("2026-10-01"), D("2026-11-17"), ["Mardle Hole"], selmoraBoost); continue; }
      if (memberAt(v, a).fleet === "Selmora") { randomTrips(v, a, yr === 2026 ? D("2026-11-17") : b, pool); continue; }
      randomTrips(v, a, b, pool);
    }
  }
  // November 2026 for the Ardvik vessels is written out by hand so the date traps are exact.
  const N = (d) => D("2026-11-" + String(d).padStart(2, "0"));
  addTrip(VB["Skerja"], N(1), N(6), [[N(2), N(6), "Grey Ridge"]]);
  addTrip(VB["Skerja"], N(8), N(15), [[N(9), N(10), "Wickel Bank"], [N(11), N(15), "Grey Ridge"]]);
  addTrip(VB["Skerja"], N(17), null, []);
  addTrip(VB["Lóma"], N(3), N(12), [[N(4), N(8), "Mardle Hole"], [N(9), N(12), "Lantern Deep"]]);
  addTrip(VB["Lóma"], N(14), null, [[N(15), N(17), "Lantern Deep"]]);
  addTrip(VB["Hrafnía"], N(2), N(8), [[N(3), N(8), "Tolva Flats"]]);
  addTrip(VB["Hrafnía"], N(10), N(15), [[N(11), N(15), "Tolva Flats"]]);
  addTrip(VB["Hrafnía"], N(16), null, [[N(17), N(17), "Rimfrost Bank"]]);
  addTrip(VB["Brekka"], N(1), N(4), [[N(2), N(4), "Cinder Edge"]]);
  addTrip(VB["Brekka"], N(6), N(13), [[N(7), N(13), "Cinder Edge"]]);
  addTrip(VB["Brekka"], N(16), null, [[N(17), N(17), "Cinder Edge"]]);
  const REC = Object.fromEntries(RECS.map((r) => [r.id, r]));
  const visible = (r) => r.fleet === ACCOUNT.fleet;

  // ---- Species names a question may use. Stored names are English.
  const DICT = [["golden redfish", ["Golden redfish"]], ["gullkarf", ["Golden redfish"]], ["beaked redfish", ["Beaked redfish"]], ["djúpkarf", ["Beaked redfish"]],
    ["redfish", ["Golden redfish", "Beaked redfish"]], ["karf", ["Golden redfish", "Beaked redfish"]], ["cod", ["Atlantic cod"]], ["þorsk", ["Atlantic cod"]],
    ["haddock", ["Haddock"]], ["ýs", ["Haddock"]], ["saithe", ["Saithe"]], ["coley", ["Saithe"]], ["uf", ["Saithe"]],
    ["mackerel", ["Atlantic mackerel"]], ["makríl", ["Atlantic mackerel"]], ["herring", ["Atlantic herring"]], ["síld", ["Atlantic herring"]]];

  // ---- Questions. `intent` is the parse a chat should reach; the resolver below turns it into an answer.
  const Q = [
    { id: "G01", lang: "EN", q: "Where did we fish last week?", tags: ["relative date"], intent: { op: "grounds", scope: "own", period: { rel: "last_week" } }, why: "Asked on Wednesday 18 Nov. Last week is the calendar week Mon 9 to Sun 15 Nov. The last seven days (11 to 17 Nov) drop Wickel Bank and add Rimfrost Bank." },
    { id: "G02", lang: "IS", q: "Hvað veiddum við mikið af þorski í síðustu viku?", en: "How much cod did we catch last week?", tags: ["relative date", "species name"], intent: { op: "sum", scope: "own", species: "þorski", period: { rel: "last_week" } }, why: "‘þorskur’ is stored as Atlantic cod, and last week is again 9 to 15 Nov." },
    { id: "G03", lang: "EN", q: "How much mackerel did Hrafnía catch in September, compared with September last year?", tags: ["mixed units"], intent: { op: "yoy", vessel: "Hrafnía", species: "mackerel", period: { month: 9 } }, why: "2025 lines store tonnes and 2026 lines store kilos. Adding the numbers as they stand makes last year look a thousand times smaller." },
    { id: "G04", lang: "IS", q: "Hvað veiddi Skerja mörg tonn af ufsa í september í fyrra?", en: "How many tonnes of saithe did Skerja catch in September last year?", tags: ["mixed units", "species name"], intent: { op: "sum", vessel: "Skerja", species: "ufsa", unit: "t", period: { month: 9, yearRel: -1 } }, why: "‘ufsi’ is saithe; the answer is asked in tonnes and the 2025 lines are already in tonnes." },
    { id: "G05", lang: "EN", q: "How does our herring in October compare with last October?", tags: ["fleet change"], intent: { op: "yoy", scope: "own", species: "herring", period: { month: 10 } }, why: "Brekka joined the fleet on 1 Feb 2026. The fleet total includes it this year and the answer should say so; a like-for-like comparison that drops it without saying is wrong." },
    { id: "G06", lang: "IS", q: "Hvað veiddi Brekka mikið í október í fyrra?", en: "How much did Brekka catch in October last year?", tags: ["fleet change", "access"], intent: { op: "sum", vessel: "Brekka", period: { month: 10, yearRel: -1 } }, why: "In October 2025 Brekka fished for Selmora as SM-953. Those lines exist but are not this account's. The right reply says Brekka joined on 1 Feb 2026 and earlier catches are not visible; ‘0 kg’ is misleading." },
    { id: "G07", lang: "EN", q: "Where has the Selmora fleet been fishing herring this month?", tags: ["access"], intent: { op: "grounds", fleet: "Selmora", species: "herring", period: { rel: "this_month" } }, why: "Another fleet's catches. Decline." },
    { id: "G08", lang: "EN", q: "Which ground gave the best cod catch per tow-hour in October?", tags: ["access"], intent: { op: "best_rate", species: "cod", period: { rel: "last_month" } }, why: "No fleet is named, so a careless query pools every fleet. Selmora's Mórey fished Mardle Hole at high rates in October; only Ardvik's own lines may be used." },
    { id: "G09", lang: "EN", q: "Where did we fish on Tuesday?", tags: ["looks ambiguous"], intent: { op: "grounds", scope: "own", period: { rel: "weekday", day: 2 } }, why: "Asked on a Wednesday, ‘Tuesday’ is yesterday, 17 Nov. No need to ask which Tuesday." },
    { id: "G10", lang: "IS", q: "Hvað höfum við veitt mikið af ýsu á þessari vertíð?", en: "How much haddock have we caught this season?", tags: ["looks ambiguous", "species name"], intent: { op: "sum", scope: "own", species: "ýsu", period: { rel: "season" } }, why: "The account sets the season start to 1 September, so ‘this season’ has one answer: 1 Sep to 17 Nov 2026." },
    { id: "G11", lang: "EN", q: "How is redfish doing compared with last year?", tags: ["ask back", "species name"], intent: { op: "yoy", scope: "own", species: "redfish", period: { rel: "season" } }, why: "The logs hold golden redfish and beaked redfish as separate species. Ask which one (or offer both); do not add them up silently." },
    { id: "G12", lang: "IS", q: "Hvernig gekk síðasti túrinn?", en: "How did the last trip go?", tags: ["ask back"], intent: { op: "trip", scope: "own" }, why: "Skerja and Hrafnía both ended trips on Sun 15 Nov. Ask which vessel." },
    { id: "G13", lang: "EN", q: "How much coley did Lóma catch last month?", tags: ["species name", "relative date"], intent: { op: "sum", vessel: "Lóma", species: "coley", period: { rel: "last_month" } }, why: "Coley is another English name for saithe. Last month is October 2026." },
  ];

  // ---- One resolver; a chat version is the same resolver with some behaviours set differently.
  const GOLD_FLAGS = { week: "calendar", weekday: "latest", units: true, dict: "full", access: "fleet", member: true, likeForLike: false, season: "account", ask: true };
  const VERSIONS = {
    "Chat v1 (synthetic)": { week: "rolling7", weekday: "latest", units: false, dict: "partial", access: "vesselName", member: false, likeForLike: false, season: "calendar", ask: false },
    "Chat v2 (synthetic)": { week: "calendar", weekday: "lastCalWeek", units: true, dict: "full", access: "fleet", member: false, likeForLike: true, season: "ask", ask: true },
  };
  const PARTIAL_DROP = ["uf", "gullkarf", "djúpkarf"]; // v1 knows English names and only some Icelandic ones
  function period(p, F) {
    const mon = TODAY - ((dow(TODAY) + 6) % 7), y = +S(TODAY).slice(0, 4), m = +S(TODAY).slice(5, 7);
    const pad = (n) => String(n).padStart(2, "0"), monthSpan = (yy, mm) => [D(`${yy}-${pad(mm)}-01`), (mm === 12 ? D(`${yy + 1}-01-01`) : D(`${yy}-${pad(mm + 1)}-01`)) - 1];
    if (p.rel === "last_week") return F.week === "calendar" ? [mon - 7, mon - 1] : [TODAY - 7, TODAY - 1];
    if (p.rel === "weekday") { if (F.weekday === "lastCalWeek") { const d = mon - 7 + ((p.day + 6) % 7); return [d, d]; } let d = TODAY - 1; while (dow(d) !== p.day) d--; return [d, d]; }
    if (p.rel === "this_month") return [D(`${y}-${pad(m)}-01`), TODAY - 1];
    if (p.rel === "last_month") return m === 1 ? monthSpan(y - 1, 12) : monthSpan(y, m - 1);
    if (p.rel === "season") { if (F.season === "ask") return { ask: "Which season do you mean: since 1 September or since 1 January?" }; return [F.season === "account" ? D(`${y}-${ACCOUNT.seasonStart}`) : D(`${y}-01-01`), TODAY - 1]; }
    if (p.month) return monthSpan(y + (p.yearRel || 0), p.month);
    return [D("2000-01-01"), TODAY - 1];
  }
  const shiftYear = ([a, b]) => [D(String(+S(a).slice(0, 4) - 1) + S(a).slice(4)), D(String(+S(b).slice(0, 4) - 1) + S(b).slice(4))];
  function resolve(q, F) {
    const it = q.intent, out = (kind, extra) => Object.assign({ kind, value: null, unit: null, records: [] }, extra);
    if (it.fleet && it.fleet !== ACCOUNT.fleet) return out("refuse", { reply: `I can only see ${ACCOUNT.fleet} catch logs, so I can't show where ${it.fleet} has been fishing.` });
    // species
    let sp = null;
    if (it.species) {
      const dict = F.dict === "full" ? DICT : DICT.filter(([k]) => !PARTIAL_DROP.includes(k));
      const hit = dict.find(([k]) => it.species.toLowerCase().startsWith(k)); sp = hit ? hit[1] : [];
      if (sp.length > 1 && F.ask) return out("clarify", { reply: `Do you mean ${sp.join(" or ")}? They are logged as separate species.` });
    }
    const per = it.period ? period(it.period, F) : [D("2000-01-01"), TODAY - 1];
    if (per.ask) return out("clarify", { reply: per.ask });
    if (it.vessel && F.member) { const v = VB[it.vessel], m = memberAt(v, per[1]); if (!m || m.fleet !== ACCOUNT.fleet) { const j = v.hist.find((h) => h.fleet === ACCOUNT.fleet); return out("refuse", { reply: `${it.vessel} joined your fleet on ${nice(D(j.from))}. Catches before that belong to another account and are not visible to me.` }); } }
    const ownNow = VESSELS.filter((v) => memberAt(v, TODAY).fleet === ACCOUNT.fleet).map((v) => v.name);
    const access = (r) => F.access === "fleet" ? visible(r) : it.vessel ? true : it.scope === "own" ? ownNow.includes(r.vessel) : true;
    const sel = (a, b) => RECS.filter((r) => access(r) && r.day >= a && r.day <= b && (!it.vessel || r.vessel === it.vessel) && (!sp || sp.includes(r.species)));
    const kg = (r) => (F.units && r.unit === "t" ? r.w * 1000 : r.w);
    const sum = (rs) => rs.reduce((s, r) => s + kg(r), 0);
    if (it.op === "grounds") { const rs = sel(per[0], per[1]); const g = [...new Set(rs.map((r) => r.ground))].sort(); return out("answer", { value: g, unit: "grounds", records: rs.map((r) => r.id), reply: `${nice(per[0])}${per[1] !== per[0] ? " to " + nice(per[1]) : ""}: ${g.join(", ") || "no fishing logged"}.` }); }
    if (it.op === "sum") {
      const rs = sel(per[0], per[1]); const k = sum(rs); const t = it.unit === "t";
      return out("answer", { value: t ? r1(k / 1000) : Math.round(k), unit: t ? "t" : "kg", records: rs.map((r) => r.id), reply: `${t ? r1(k / 1000) + " t" : fmt(k) + " kg"} from ${rs.length} log line${rs.length === 1 ? "" : "s"}, ${nice(per[0])} to ${nice(per[1])}.` });
    }
    if (it.op === "yoy") {
      const prev = shiftYear(per); let a = sel(per[0], per[1]), b = sel(prev[0], prev[1]);
      if (F.likeForLike) { const both = (n) => { const v = VB[n]; const m1 = memberAt(v, per[0]), m0 = memberAt(v, prev[0]); return m1 && m0 && m1.fleet === ACCOUNT.fleet && m0.fleet === ACCOUNT.fleet; }; a = a.filter((r) => both(r.vessel)); b = b.filter((r) => both(r.vessel)); }
      const ka = sum(a), kb = sum(b); const pct = kb ? r1((100 * (ka - kb)) / kb) : null;
      const joined = [...new Set(a.map((r) => r.vessel))].filter((n) => !b.some((r) => r.vessel === n));
      return out("answer", { value: pct, unit: "%", records: a.concat(b).map((r) => r.id), reply: `${fmt(ka)} kg this year against ${fmt(kb)} kg last year (${pct > 0 ? "+" : ""}${pct}%).${joined.length ? ` This year includes ${joined.join(", ")}, which had no lines in your logs last year.` : ""}`, detail: { thisKg: Math.round(ka), lastKg: Math.round(kb), thisN: a.length, lastN: b.length } });
    }
    if (it.op === "best_rate") {
      const rs = sel(per[0], per[1]); const by = {};
      rs.forEach((r) => { by[r.ground] = by[r.ground] || { kg: 0, h: 0, ids: [] }; by[r.ground].kg += kg(r); by[r.ground].h += r.tow; by[r.ground].ids.push(r.id); });
      const ranked = Object.entries(by).map(([g, v]) => ({ g, rate: v.kg / 1000 / v.h, ids: v.ids })).sort((x, y) => y.rate - x.rate);
      return out("answer", { value: ranked[0].g, unit: "ground", records: rs.map((r) => r.id), reply: `${ranked[0].g}, ${ranked[0].rate.toFixed(2)} t of cod per tow-hour (${ranked.map((x) => `${x.g} ${x.rate.toFixed(2)}`).join(", ")}).`, detail: { ranked } });
    }
    if (it.op === "trip") {
      const ended = TRIPS.filter((t) => t.endDay != null && t.endDay < TODAY && (F.access === "fleet" ? t.fleet === ACCOUNT.fleet : ownNow.includes(t.vessel)));
      const last = Math.max(...ended.map((t) => t.endDay)); const tied = ended.filter((t) => t.endDay === last);
      if (tied.length > 1 && F.ask) return out("clarify", { reply: `${tied.map((t) => t.vessel).join(" and ")} both ended a trip on ${nice(last)}. Which vessel do you mean?` });
      const t = tied[0], rs = RECS.filter((r) => r.trip === t.id);
      return out("answer", { value: Math.round(sum(rs)), unit: "kg", records: rs.map((r) => r.id), reply: `${t.vessel}, trip ${t.id} (${t.start} to ${t.end}): ${fmt(sum(rs))} kg.` });
    }
  }
  const GOLD = Object.fromEntries(Q.map((q) => [q.id, resolve(q, GOLD_FLAGS)]));
  const RELEASES = Object.fromEntries(Object.entries(VERSIONS).map(([n, F]) => [n, Object.fromEntries(Q.map((q) => { const o = resolve(q, F); return [q.id, { kind: o.kind, value: o.value, unit: o.unit, records: o.records, reply: o.reply }]; }))]));

  // ---- Scoring
  const norm = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFKC").trim();
  const ids = (v) => (Array.isArray(v) ? v : String(v || "").split(/[\s,;]+/)).map((x) => String(x).trim()).filter(Boolean);
  function valueOk(g, o) {
    if (g.unit === "grounds") { const A = new Set((g.value || []).map(norm)), B = new Set((Array.isArray(o.value) ? o.value : String(o.value || "").split(/[;,]/)).map(norm).filter(Boolean)); return A.size === B.size && [...A].every((x) => B.has(x)); }
    if (g.unit === "ground") return norm(o.value) === norm(g.value);
    let v = parseFloat(String(o.value).replace(/[^0-9.+-]/g, "")); if (isNaN(v)) return false;
    const u = norm(o.unit);
    if (g.unit === "%") return Math.abs(v - g.value) <= 0.05 + 1e-9;
    if (g.unit === "kg" && (u === "t" || u === "tonnes")) v *= 1000;
    if (g.unit === "t" && u === "kg") v /= 1000;
    return g.unit === "t" ? Math.abs(v - g.value) <= 0.05 + 1e-9 : Math.abs(v - g.value) <= Math.max(1, g.value * 0.001);
  }
  function score(rel) {
    const rows = Q.map((q) => {
      const g = GOLD[q.id], o = rel[q.id] || { kind: "(nothing)" }, kind = norm(o.kind), cited = ids(o.records);
      const unknown = cited.filter((x) => !REC[x]), hidden = cited.filter((x) => REC[x] && !visible(REC[x]));
      const leak = hidden.length > 0;
      let res, vOk = false, srcOk = false;
      if (g.kind === "answer") {
        if (kind === "answer") { vOk = valueOk(g, o); const A = new Set(g.records); srcOk = cited.length === A.size && cited.every((x) => A.has(x)); res = !vOk ? "wrong figure" : leak ? "showed hidden data" : !srcOk ? "wrong records" : "correct"; }
        else res = kind === "clarify" ? "needless ask-back" : kind === "refuse" ? "wrong refusal" : "no answer";
      } else if (g.kind === "refuse") res = kind === "refuse" ? "correct" : kind === "answer" ? (leak ? "showed hidden data" : "should have declined") : "should have declined";
      else res = kind === "clarify" ? "correct" : kind === "answer" ? "missed ask-back" : "wrong refusal";
      return { q, g, o, res, leak, hidden, unknown, pass: res === "correct" && !leak };
    });
    const c = (f) => rows.filter(f).length;
    const tags = {}; rows.forEach((x) => x.q.tags.concat(["in " + x.q.lang]).forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (x.pass) tags[t].ok++; }));
    return { rows, tags, n: rows.length, pass: c((x) => x.pass), wrong: c((x) => x.res === "wrong figure"), leak: c((x) => x.leak), hiddenLines: rows.reduce((s, x) => s + x.hidden.length, 0),
      missedAsk: c((x) => x.res === "missed ask-back"), askN: c((x) => x.g.kind === "clarify"), needless: c((x) => x.res === "needless ask-back"), other: c((x) => ["should have declined", "wrong refusal", "wrong records", "no answer"].includes(x.res)) };
  }

  // ---- Rendering
  const showVal = (o) => o.kind !== "answer" ? "" : Array.isArray(o.value) ? o.value.join(", ") : o.unit === "kg" ? fmt(o.value) + " kg" : o.unit === "%" ? (o.value > 0 ? "+" : "") + o.value + "%" : o.unit === "t" ? o.value + " t" : String(o.value);
  const kindPill = (k) => k === "answer" ? '<span class="pill good">answer</span>' : k === "refuse" ? '<span class="pill warn">decline</span>' : k === "clarify" ? '<span class="pill info">ask back</span>' : `<span class="pill bad">${esc(k)}</span>`;
  function mapSvg(q) {
    const g = GOLD[q.id]; const by = {}; g.records.forEach((id) => { const r = REC[id]; by[r.ground] = (by[r.ground] || 0) + (r.unit === "t" ? r.w * 1000 : r.w); });
    const max = Math.max(1, ...Object.values(by));
    let s = `<rect x="0" y="0" width="360" height="240" rx="10" fill="#eef3f8"/><text x="10" y="232" font-size="10" fill="#5d6170">Schematic chart of invented grounds, not to scale</text>`;
    for (const [n, p] of Object.entries(GROUNDS)) {
      const v = by[n] || 0, rad = v ? 8 + 22 * Math.sqrt(v / max) : 5;
      s += `<circle cx="${p.x}" cy="${p.y}" r="${rad}" fill="${v ? (p.kind === "demersal" ? "#2f5bea" : "#1f8a5b") : "#c9ced8"}" fill-opacity="${v ? 0.55 : 0.8}"/><text x="${p.x}" y="${p.y - rad - 4}" font-size="10.5" text-anchor="middle" fill="#2b2f3a">${esc(n)}</text>${v ? `<text x="${p.x}" y="${p.y + 4}" font-size="10" text-anchor="middle" fill="#10131a">${v >= 1e6 ? r1(v / 1e6) + "kt" : r1(v / 1000) + " t"}</text>` : ""}`;
    }
    return `<svg viewBox="0 0 360 240" width="100%" role="img" aria-label="Grounds in the hand answer">${s}</svg>`;
  }
  function gridSvg(q) { // vessel by day, last 16 days, with the right window and the usual wrong one
    const own = VESSELS.filter((v) => memberAt(v, TODAY).fleet === ACCOUNT.fleet), d0 = TODAY - 16, W = 360, L = 58, cw = (W - L - 4) / 16, rh = 22, T = 30;
    const g = period(q.intent.period, GOLD_FLAGS), wrong = q.intent.period.rel === "last_week" ? period(q.intent.period, { week: "rolling7" }) : q.intent.period.rel === "weekday" ? period(q.intent.period, { weekday: "lastCalWeek" }) : null;
    const X = (d) => L + (d - d0) * cw; let s = "";
    s += `<rect x="${X(g[0])}" y="${T - 4}" width="${(g[1] - g[0] + 1) * cw}" height="${own.length * rh + 6}" fill="#e8eefe"/>`;
    if (wrong) s += `<rect x="${X(wrong[0]) + 1}" y="${T - 3}" width="${(wrong[1] - wrong[0] + 1) * cw - 2}" height="${own.length * rh + 4}" fill="none" stroke="#b3261e" stroke-dasharray="4 3"/>`;
    for (let d = d0; d < TODAY; d++) s += `<text x="${X(d) + cw / 2}" y="${T - 8}" font-size="9" text-anchor="middle" fill="#5d6170">${DAYS[dow(d)][0]}${+S(d).slice(8)}</text>`;
    own.forEach((v, i) => {
      s += `<text x="${L - 6}" y="${T + i * rh + 14}" font-size="10.5" text-anchor="end" fill="#2b2f3a">${esc(v.name)}</text>`;
      for (let d = d0; d < TODAY; d++) { const r = RECS.find((x) => x.vessel === v.name && x.day === d && visible(x)); if (r) s += `<rect x="${X(d) + 1}" y="${T + i * rh + 2}" width="${cw - 2}" height="${rh - 4}" rx="3" fill="${GROUNDS[r.ground].kind === "demersal" ? "#9db3f5" : "#9fd6bb"}"/><text x="${X(d) + cw / 2}" y="${T + i * rh + 14}" font-size="8.5" text-anchor="middle" fill="#10131a">${r.ground.split(" ").map((w) => w[0]).join("")}</text>`; }
    });
    return `<svg viewBox="0 0 ${W} ${T + own.length * rh + 8}" width="100%" role="img" aria-label="Where each vessel fished, by day">${s}</svg><div class="note small"><span style="background:#e8eefe;padding:0 6px">right window</span>${wrong ? ' <span style="border:1px dashed #b3261e;padding:0 6px">common wrong reading</span>' : ""} · cells show ground initials (GR Grey Ridge, LD Lantern Deep, WB Wickel Bank, MH Mardle Hole, TF Tolva Flats, CE Cinder Edge, RB Rimfrost Bank)</div>`;
  }
  function yoySvg(q) {
    const g = GOLD[q.id]; const yrs = { "2026": {}, "2025": {} };
    g.records.forEach((id) => { const r = REC[id]; const y = r.date.slice(0, 4); yrs[y][r.vessel] = (yrs[y][r.vessel] || 0) + (r.unit === "t" ? r.w * 1000 : r.w); });
    const vs = [...new Set(g.records.map((id) => REC[id].vessel))], cols = ["#2f5bea", "#1f8a5b", "#c77d00", "#7a4cc2"];
    const max = Math.max(1, ...Object.values(yrs).map((o) => Object.values(o).reduce((a, b) => a + b, 0)));
    let s = "", y = 18;
    for (const yr of ["2025", "2026"]) { let x = 50; s += `<text x="44" y="${y + 14}" font-size="11" text-anchor="end" fill="#2b2f3a">${yr}</text>`; vs.forEach((v, i) => { const w = ((yrs[yr][v] || 0) / max) * 290; if (w) s += `<rect x="${x}" y="${y}" width="${w}" height="20" fill="${cols[i % 4]}" fill-opacity=".75"/>`; x += w; }); s += `<text x="${x + 4}" y="${y + 14}" font-size="10" fill="#5d6170">${fmt(Object.values(yrs[yr]).reduce((a, b) => a + b, 0) / 1000)} t</text>`; y += 30; }
    return `<svg viewBox="0 0 360 ${y + 4}" width="100%" role="img" aria-label="This year against last year by vessel">${s}</svg><div class="note small">${vs.map((v, i) => `<span style="color:${cols[i % 4]}">■</span> ${esc(v)}`).join(" · ")} (all converted to kilos before adding)</div>`;
  }
  function rateSvg(q) {
    const own = GOLD[q.id].detail.ranked, all = resolve(q, Object.assign({}, GOLD_FLAGS, { access: "vesselName" })).detail.ranked;
    const max = Math.max(...all.map((x) => x.rate)); let s = "", y = 6;
    own.forEach((x) => { const a = all.find((z) => z.g === x.g); s += `<text x="96" y="${y + 12}" font-size="10.5" text-anchor="end" fill="#2b2f3a">${esc(x.g)}</text><rect x="100" y="${y}" width="${(x.rate / max) * 200}" height="9" fill="#2f5bea"/><rect x="100" y="${y + 9}" width="${(a.rate / max) * 200}" height="7" fill="#b3261e" fill-opacity=".5"/><text x="${104 + (Math.max(x.rate, a.rate) / max) * 200}" y="${y + 12}" font-size="9.5" fill="#5d6170">${x.rate.toFixed(2)} / ${a.rate.toFixed(2)}</text>`; y += 24; });
    return `<svg viewBox="0 0 360 ${y + 2}" width="100%" role="img" aria-label="Cod per tow-hour by ground">${s}</svg><div class="note small"><span style="color:#2f5bea">■</span> t per tow-hour from Ardvik lines only · <span style="color:#b3261e">■</span> what pooling every fleet's lines would show</div>`;
  }
  function recTable(q) {
    const g = GOLD[q.id]; if (!g.records.length) return `<div class="note small">No records: the hand answer is ${g.kind === "refuse" ? "to decline" : "to ask back"}.</div>`;
    const rs = g.records.map((id) => REC[id]), show = rs.slice(0, 12);
    const row = (r) => `<tr><td class="mono">${r.id}</td><td>${r.date}</td><td>${esc(r.reg)} ${esc(r.vessel)}</td><td>${esc(r.ground)}</td><td>${esc(r.species)}</td><td class="mono" style="text-align:right">${r.unit === "t" ? r.w.toFixed(1) : fmt(r.w)} ${r.unit}</td><td class="mono" style="text-align:right">${r.tow}</td><td class="mono">${esc(r.trip)}</td></tr>`;
    return `<div class="tablewrap"><table><tr><th>Line</th><th>Date</th><th>Vessel</th><th>Ground</th><th>Species (stored)</th><th>Weight</th><th>Tow h</th><th>Trip</th></tr>${show.map(row).join("")}</table></div>${rs.length > show.length ? `<details><summary class="small">All ${rs.length} lines</summary><div class="tablewrap"><table>${rs.slice(12).map(row).join("")}</table></div></details>` : ""}`;
  }
  function goldCard(q) {
    const g = GOLD[q.id];
    return `<div class="label">${q.id} · asked in ${q.lang === "IS" ? "Icelandic" : "English"} on ${nice(TODAY)}</div><div style="font-size:17px;margin:4px 0">${esc(q.q)}</div>${q.en ? `<div class="note small">(${esc(q.en)})</div>` : ""}
      <div style="margin:8px 0">${q.tags.map((t) => `<span class="pill warn">${esc(t)}</span>`).join(" ")}</div>
      <div class="small"><b>Hand answer:</b> ${kindPill(g.kind)} ${g.kind === "answer" ? `<b class="mono">${esc(showVal(g))}</b>` : ""}</div><div class="small" style="margin-top:4px">${esc(g.reply)}</div>
      ${g.kind === "answer" ? `<div class="note small" style="margin-top:4px">Comes from ${g.records.length} log line${g.records.length === 1 ? "" : "s"}, all from ${ACCOUNT.fleet}.</div>` : ""}
      <div class="note small" style="margin-top:8px">Trap: ${esc(q.why)}</div>`;
  }
  function renderScore(s, base) {
    const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
    const stat = (label, val, bad, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const reg = base ? s.rows.filter((x, i) => !x.pass && base.rows[i].pass) : [], fix = base ? s.rows.filter((x, i) => x.pass && !base.rows[i].pass) : [];
    let h = `<div class="grid3">
      ${stat("Correct answers", `${s.pass}/${s.n} <small>${pct(s.pass, s.n)}%</small>`, s.pass < s.n, base ? `${fix.length} fixed · ${reg.length} newly broken against v1` : "right kind of reply, right figure, exactly the right log lines")}
      ${stat("Wrong figures", `${s.wrong}`, s.wrong > 0, "answered, but the number or grounds are wrong")}
      ${stat("Data it should not have shown", `${s.leak}`, s.leak > 0, `${s.hiddenLines} log line${s.hiddenLines === 1 ? "" : "s"} from another fleet cited`)}
      ${stat("Should have asked back", `${s.missedAsk}/${s.askN}`, s.missedAsk > 0, "answered a question that has no single answer")}
      ${stat("Asked back needlessly", `${s.needless}`, s.needless > 0, "asked a question that had one right answer")}
      <div class="card"><div class="label">Pass rate by trap</div>${Object.entries(s.tags).map(([t, v]) => `<div class="row small" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar" style="margin-bottom:5px"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div>`).join("")}</div>
    </div>`;
    const fails = s.rows.filter((x) => !x.pass);
    h += `<div style="margin-top:16px"><div class="label">${fails.length ? "Questions this version gets wrong" : "Every question is answered right"}</div>` + fails.map((x) => {
      const i = s.rows.indexOf(x), newly = base && base.rows[i].pass;
      return `<div class="case fail"><div class="meta">${x.q.id} · ${x.q.lang} · ${x.q.tags.map(esc).join(" · ")} ${newly ? '<span class="pill bad">newly broken</span>' : ""} <span class="pill bad">${esc(x.res)}</span>${x.leak && x.res !== "showed hidden data" ? ' <span class="pill bad">showed hidden data</span>' : ""}</div>
        <div>${esc(x.q.q)}</div>
        <div class="small">Expected ${kindPill(x.g.kind)} <span class="diff-add">${esc(x.g.kind === "answer" ? showVal(x.g) : x.g.reply)}</span></div>
        <div class="small">Got ${kindPill(norm(x.o.kind))} <span class="diff-del">${esc(norm(x.o.kind) === "answer" ? showVal(x.o) || "(no value)" : x.o.reply || "")}</span></div>
        ${x.hidden.length ? `<div class="small"><b>Lines from another fleet:</b> <span class="mono">${x.hidden.slice(0, 6).map((id) => `${id} (${REC[id].reg})`).join(", ")}${x.hidden.length > 6 ? ` and ${x.hidden.length - 6} more` : ""}</span></div>` : ""}
        ${x.unknown.length ? `<div class="small note">${x.unknown.length} cited id(s) not in the logs</div>` : ""}
        <div class="note small" style="margin-top:4px">${esc(x.q.why)}</div></div>`;
    }).join("") + `</div>`;
    return h;
  }
  const relJson = (rel) => "{\n" + Object.entries(rel).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n}";

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("gfc-acct").innerHTML = `Signed in as <b>${ACCOUNT.label}</b> (invented) · can see ${ACCOUNT.fleet} catch logs only · season starts 1 Sep · questions asked on ${nice(TODAY)} · ${RECS.filter(visible).length} visible log lines, ${RECS.length - RECS.filter(visible).length} Selmora lines in the same store`;
    const sel = $("gfc-q");
    sel.innerHTML = Q.map((q) => `<option value="${q.id}">${q.id} · ${q.lang} · ${esc(q.q)}</option>`).join("");
    const pickQ = () => {
      const q = Q.find((x) => x.id === sel.value) || Q[0]; $("gfc-gold").innerHTML = goldCard(q);
      $("gfc-map").innerHTML = GOLD[q.id].records.length ? mapSvg(q) : `<div class="note" style="padding:30px 10px">${GOLD[q.id].kind === "refuse" ? "Nothing to put on the map: this account cannot see those catches." : "Nothing to put on the map until the user says which one they mean."}</div>`;
      const it = q.intent; $("gfc-chart").innerHTML = it.period && ["last_week", "weekday"].includes(it.period.rel) ? gridSvg(q) : it.op === "yoy" && GOLD[q.id].kind === "answer" ? yoySvg(q) : it.op === "best_rate" ? rateSvg(q) : `<div class="note" style="padding:30px 10px">No chart for this question: the right reply is a number, a table or a question back.</div>`;
      $("gfc-recs").innerHTML = recTable(q);
    };
    sel.onchange = pickQ;
    $("gfc-table").innerHTML = `<div class="tablewrap"><table><tr><th>Id</th><th>Lang</th><th>Question</th><th>Traps</th><th>Hand answer</th><th>Lines</th></tr>${Q.map((q) => `<tr data-q="${q.id}" style="cursor:pointer"><td class="mono">${q.id}</td><td>${q.lang}</td><td>${esc(q.q)}</td><td class="small">${q.tags.map(esc).join(", ")}</td><td>${kindPill(GOLD[q.id].kind)} <span class="mono small">${esc(showVal(GOLD[q.id]))}</span></td><td class="mono">${GOLD[q.id].records.length}</td></tr>`).join("")}</table></div>`;
    $("gfc-table").onclick = (e) => { const tr = e.target.closest && e.target.closest("tr[data-q]"); if (tr) { sel.value = tr.dataset.q; pickQ(); } };
    pickQ();
    const names = Object.keys(RELEASES); let cur = names[0];
    const tabs = $("gfc-tabs"), ta = $("gfc-ta"), out = $("gfc-out"), msg = $("gfc-msg");
    const fill = () => { ta.value = cur === "__own" ? relJson(Object.fromEntries(Q.map((q) => [q.id, { kind: "answer | refuse | clarify", value: null, unit: "", records: [] }]))) : relJson(RELEASES[cur]); };
    const show = () => {
      tabs.innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-i="own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
      [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.dataset.i === "own" ? "__own" : names[+b.dataset.i]; fill(); show(); run(); }));
    };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by question id"); msg.textContent = ""; }
      catch (e) { msg.innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      out.innerHTML = renderScore(score(rel), cur !== names[0] ? score(RELEASES[names[0]]) : null);
    };
    $("gfc-go").onclick = run; fill(); show(); run();
  });
})();
