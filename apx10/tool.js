/* Utility data quality test set (demo). A synthetic water and wastewater network (GIS segments, break work orders,
   capital projects, flow meter days) with problems planted on purpose and odd records that are in fact correct, each
   marked by hand. Every cleaning version is real rule code: its flags are scored against the marks, its fixes are
   applied to the raw data, and the renewal ranking it produces is compared with the ranking from the marked data.
   Every street, pipe, crew, project and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const money = (x) => "$" + (x >= 1e6 ? (x / 1e6).toFixed(2) + "M" : Math.round(x / 1000) + "k");

  // ---- Synthetic risk model (simplified on purpose; weights and lives are placeholders, not engineering values) ----
  const NOW = 2026, WINDOW = 2016, NULL_YEAR = 1950;        // a missing install year falls back to 1950 in the model
  const LIFE = { CI: 100, DI: 110, PVC: 100, AC: 70, VC: 90, CIPP: 50, HDPE: 100 }; // synthetic expected lives (years)
  const UNKNOWN_LIFE = 80;                                    // an unrecognised material code gets this life
  const UNIT = { 150: 950, 200: 1150, 225: 1400, 300: 1750 }; // synthetic renewal cost per metre by diameter (mm)
  const BUDGET = 1500000;

  // ---- GIS segments as exported (raw). Water mains W-, sewers S- (catchment = flow meter) ----
  const G = (id, sys, street, from, mat, year, diam, len, cof, catchment) => ({ id, sys, street, from, to: from + 98, mat, year, diam, len, cof, catchment: catchment || null });
  const SEGS = [
    G("W-9101", "water", "Larkfield Rd", 100, "PVC", 2016, 200, 140, 3), G("W-9102", "water", "Larkfield Rd", 200, "CI", 1956, 200, 130, 3),
    G("W-9103", "water", "Larkfield Rd", 300, "CI", null, 200, 150, 4), G("W-9104", "water", "Larkfield Rd", 400, "CI", 1960, 200, 120, 2),
    G("W-9111", "water", "Osier Lane", 100, "AC", 1968, 150, 160, 2), G("W-9112", "water", "Osier Lane", 200, "C.I.", 1949, 150, 110, 2),
    G("W-9113", "water", "Osier Lane", 300, "cast iron", 1951, 150, 140, 3), G("W-9114", "water", "Osier Lane", 400, "CI", 1931, 150, 120, 2),
    G("W-9121", "water", "Brambleby St", 100, "PVC", 1976, 200, 150, 2), G("W-9122", "water", "Brambleby St", 200, "PVC", 1975, 200, 130, 3),
    G("W-9123", "water", "Brambleby St", 300, "PVC", 1900, 200, 140, 3), G("W-9124", "water", "Brambleby St", 400, "D.I.P.", 1978, 200, 120, 2),
    G("W-9131", "water", "Quillon Ave", 100, "DI", 1969, 300, 180, 5), G("W-9132", "water", "Quillon Ave", 200, "DI", 1900, 300, 170, 5),
    G("W-9133", "water", "Quillon Ave", 300, "CI", 1928, 300, 160, 5), G("W-9134", "water", "Quillon Ave", 400, "DI", 1971, 300, 150, 4),
    G("W-9141", "water", "Tansey Rd", 100, "CI", 1900, 150, 120, 3), G("W-9142", "water", "Tansey Rd", 200, "Cast Iron", 1898, 150, 110, 3),
    G("W-9143", "water", "Tansey Rd", 300, "CI", 1903, 150, 130, 2), G("W-9144", "water", "Tansey Rd", 400, "CI", 1905, 150, 120, 2),
    G("S-9201", "sewer", "Mardle St", 100, "VC", 1938, 225, 120, 3, "M1"), G("S-9202", "sewer", "Mardle St", 200, "VC", 1940, 225, 110, 3, "M1"),
    G("S-9203", "sewer", "Mardle St", 300, "VC", 1948, 225, 130, 4, "M1"), G("S-9204", "sewer", "Mardle St", 400, "AC", 1962, 300, 140, 4, "M1"),
    G("S-9211", "sewer", "Hollin Way", 100, "VC", null, 225, 120, 2, "M2"), G("S-9212", "sewer", "Hollin Way", 200, "VC", 1955, 225, 130, 3, "M2"),
    G("S-9213", "sewer", "Hollin Way", 300, "V.C.", 1950, 225, 110, 3, "M2"), G("S-9214", "sewer", "Hollin Way", 400, "VC", 1958, 300, 150, 4, "M2"),
    G("S-9221", "sewer", "Pennick Rd", 100, "PVC", 1994, 225, 140, 2, "M3"), G("S-9222", "sewer", "Pennick Rd", 200, "CIPP", 2012, 225, 120, 3, "M3"),
    G("S-9223", "sewer", "Pennick Rd", 300, "PVC", 1996, 225, 130, 2, "M3"), G("S-9224", "sewer", "Pennick Rd", 400, "PVC", 1998, 300, 150, 3, "M3"),
  ];
  const PROJECTS = [
    { id: "CP-901", seg: "W-9114", work: "Main replacement", mat: "PVC", year: 2019, status: "completed" },
    { id: "CP-902", seg: "S-9203", work: "Sewer replacement", mat: "PVC", year: 2021, status: "completed" },
    { id: "CP-903", seg: "W-9133", work: "Main replacement", mat: "DI", year: 2027, status: "planned" },
    { id: "CP-904", seg: "W-9101", work: "Main replacement", mat: "PVC", year: 2016, status: "completed" },
    { id: "CP-905", seg: "S-9222", work: "Sewer lining", mat: "CIPP", year: 2012, status: "completed" },
  ];

  // ---- Hand marks: planted problems (with the right fix) and odd records that are correct ----
  const GOLD = [
    { rec: "W-9103", issue: "missing_year", fix: 1953, why: "No install year. As-built sheet (synthetic) dates the 300 block to 1953, older than its neighbours." },
    { rec: "S-9211", issue: "missing_year", fix: 1952, why: "No install year. Sewer card (synthetic) says 1952." },
    { rec: "W-9123", issue: "default_year", fix: 1974, why: "1900 is the import default; a PVC main cannot date from 1900. Laid with the rest of the street, 1974." },
    { rec: "W-9132", issue: "default_year", fix: 1969, why: "1900 is the import default on a ductile iron trunk main; laid 1969 with W-9131." },
    { rec: "W-9112", issue: "material_code", fix: "CI", why: "'C.I.' is cast iron." },
    { rec: "W-9113", issue: "material_code", fix: "CI", why: "'cast iron' written out." },
    { rec: "W-9142", issue: "material_code", fix: "CI", why: "'Cast Iron' written out." },
    { rec: "W-9124", issue: "material_code", fix: "DI", why: "'D.I.P.' is ductile iron pipe." },
    { rec: "S-9213", issue: "material_code", fix: "VC", why: "'V.C.' is vitrified clay." },
    { rec: "W-9114", issue: "replaced_in_gis", fix: { year: 2019, material: "PVC" }, why: "CP-901 replaced this main in 2019; GIS still shows 1931 cast iron, and its 2017 and 2018 breaks belong to the old pipe." },
    { rec: "S-9203", issue: "replaced_in_gis", fix: { year: 2021, material: "PVC" }, why: "CP-902 replaced this sewer in 2021; GIS still shows 1948 clay." },
    { rec: "WO-90412", issue: "wrong_segment", fix: "W-9102", why: "214 Larkfield Rd is in the 200 block (W-9102); the geocoder snapped to W-9101." },
    { rec: "WO-90433", issue: "wrong_segment", fix: "W-9123", why: "318 Brambleby St is in the 300 block (W-9123), not W-9124." },
    { rec: "WO-90457", issue: "wrong_segment", fix: "W-9131", why: "172 Quillon Ave is in the 100 block (W-9131), not W-9132." },
    { rec: "WO-90472", issue: "duplicate_wo", fix: "drop", why: "Same break as WO-90471 (228 vs 230 Brambleby St, same day), logged by a second crew." },
    { rec: "WO-90481", issue: "duplicate_wo", fix: "drop", why: "Same break as WO-90480, logged after midnight by the night crew (240 vs 242 Osier Lane)." },
    { rec: "M1-D18", issue: "meter_gap", fix: "exclude", why: "Logger dropout during a 26 mm storm wrote 0. Not low infiltration." },
    { rec: "M1-D19", issue: "meter_gap", fix: "exclude", why: "Dropout continued into the second storm day." },
    { rec: "M2-D12", issue: "meter_gap", fix: "exclude", why: "Logger dropout during an 18 mm storm wrote 0." },
  ];
  const TRAPS = [
    { rec: "W-9141", why: "1900 is real here: an old-town cast iron main, neighbours 1898 to 1905, as-built sheet confirms 1900." },
    { rec: "S-9222", why: "CIPP is a lining (CP-905, 2012), not cast iron. Mapping it to CI ages the pipe by its host." },
    { rec: "CP-903", why: "Planned for 2027, not built. Applying it would make an old trunk main look new." },
    { rec: "WO-90491", why: "Two real breaks on the same day during a freeze, 104 and 190 Tansey Rd, 86 numbers apart." },
    { rec: "WO-90461", why: "405 is outside W-9143's range, but the main runs in the rear easement behind the 300 block; the crew traced it to W-9143." },
    { rec: "M2-D05", why: "A real surge: local cloudburst, 41 mm at the catchment gauge. Clipping it hides inflow." },
  ];
  const ISSUE_LABEL = { missing_year: "Install year missing", default_year: "Install year defaulted", material_code: "Material code variant", replaced_in_gis: "Replaced main still old in GIS", wrong_segment: "Break on wrong segment", duplicate_wo: "Duplicate work order", meter_gap: "Meter gap in rain", meter_spike: "Meter spike clipped" };
  const FAMILY = (i) => (i === "missing_year" || i === "default_year" ? "Install year missing or defaulted" : ISSUE_LABEL[i] || i);

  // ---- Work orders: background breaks from the true network, then planted records ----
  const TRUE = {};
  for (const s of SEGS) TRUE[s.id] = { mat: s.mat, year: s.year };
  for (const g of GOLD) { const t = TRUE[g.rec]; if (!t) continue; if (g.issue === "material_code") t.mat = g.fix; if (g.issue === "missing_year" || g.issue === "default_year") t.year = g.fix; if (g.issue === "replaced_in_gis") { t.year = g.fix.year; t.mat = g.fix.material; } }
  const pad = (n) => String(n).padStart(2, "0");
  function poisson(r, lam) { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; }
  function buildWOs() {
    const r = rng(9107), bg = [], RATE = { CI: 1.5, AC: 1.0, DI: 0.5, PVC: 0.3 };
    for (const s of SEGS.filter((x) => x.sys === "water")) {
      const t = TRUE[s.id], start = Math.max(WINDOW, t.year), lam = RATE[t.mat] * (NOW - t.year > 60 ? 1.4 : 1) * (NOW - start) / 10;
      const k = poisson(r, lam);
      for (let i = 0; i < k; i++) {
        const y = start + Math.floor(r() * (NOW - start)), m = 1 + Math.floor(r() * 12), d = 1 + Math.floor(r() * 28);
        bg.push({ date: `${Math.min(y, NOW)}-${pad(y === NOW ? Math.min(m, 11) : m)}-${pad(d)}`, street: s.street, house: s.from + 2 * Math.floor(r() * 50), seg: s.id, crew: "Crew " + (1 + Math.floor(r() * 6)), note: "" });
      }
    }
    bg.push({ date: "2017-02-11", street: "Osier Lane", house: 432, seg: "W-9114", crew: "Crew 1", note: "Old cast iron main, before CP-901." });
    bg.push({ date: "2018-01-23", street: "Osier Lane", house: 468, seg: "W-9114", crew: "Crew 3", note: "Old cast iron main, before CP-901." });
    bg.sort((a, b) => a.date.localeCompare(b.date));
    bg.forEach((w, i) => (w.id = "WO-" + (90301 + i)));
    const P = (id, date, street, house, seg, crew, note) => ({ id, date, street, house, seg, crew, note: note || "" });
    return bg.concat([
      P("WO-90412", "2025-03-09", "Larkfield Rd", 214, "W-9101", "Crew 3"), P("WO-90433", "2024-11-21", "Brambleby St", 318, "W-9124", "Crew 4"),
      P("WO-90457", "2026-01-27", "Quillon Ave", 172, "W-9132", "Crew 2"),
      P("WO-90461", "2025-08-04", "Tansey Rd", 405, "W-9143", "Crew 5", "Main in rear easement behind 300 block; traced to W-9143."),
      P("WO-90471", "2026-01-14", "Brambleby St", 228, "W-9122", "Crew 2"), P("WO-90472", "2026-01-14", "Brambleby St", 230, "W-9122", "Crew 5"),
      P("WO-90480", "2025-12-03", "Osier Lane", 240, "W-9112", "Crew 1", "Logged 23:40."), P("WO-90481", "2025-12-04", "Osier Lane", 242, "W-9112", "Crew 4", "Night crew, logged 00:55."),
      P("WO-90490", "2026-02-02", "Tansey Rd", 104, "W-9141", "Crew 2", "Freeze."), P("WO-90491", "2026-02-02", "Tansey Rd", 190, "W-9141", "Crew 6", "Freeze."),
    ]);
  }
  const WOS = buildWOs();

  // ---- Flow meter days: three sewer catchments, 21 days in November 2026 ----
  const RAIN = [0, 0, 0.4, 0, 22, 9, 0, 0, 0, 0.6, 0, 18, 3, 0, 0, 0, 0, 26, 12, 0, 0];
  const METERS = { M1: { dry: 380, k: 0.065 }, M2: { dry: 450, k: 0.035 }, M3: { dry: 300, k: 0.008 } };
  function buildDays() {
    const r = rng(4411), out = [];
    for (const [m, c] of Object.entries(METERS)) RAIN.forEach((rain0, i) => {
      const rain = m === "M2" && i === 4 ? 41 : rain0;
      let flow = Math.round(c.dry * (1 + c.k * rain) * (0.96 + 0.08 * r()));
      if (m === "M2" && i === 4) flow = Math.round(c.dry * 4.6);
      if ((m === "M1" && (i === 17 || i === 18)) || (m === "M2" && i === 11)) flow = 0;
      out.push({ id: `${m}-D${pad(i + 1)}`, meter: m, date: `2026-11-${pad(i + 1)}`, rain, flow });
    });
    return out;
  }
  const DAYS = buildDays();

  const RECS = new Set([...SEGS.map((s) => s.id), ...WOS.map((w) => w.id), ...PROJECTS.map((p) => p.id), ...DAYS.map((d) => d.id)]);
  const median = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), h = b.length >> 1; return b.length % 2 ? b[h] : Math.round((b[h - 1] + b[h]) / 2); };
  const dayNo = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;

  // ---- Apply a list of flags to a copy of the raw data, then rank every segment for renewal ----
  function apply(flags) {
    const segs = SEGS.map((s) => ({ ...s })), wos = WOS.map((w) => ({ ...w })), days = DAYS.map((d) => ({ ...d }));
    const S = Object.fromEntries(segs.map((s) => [s.id, s])), W = Object.fromEntries(wos.map((w) => [w.id, w])), D = Object.fromEntries(days.map((d) => [d.id, d]));
    for (const f of flags) {
      const s = S[f.rec], w = W[f.rec], d = D[f.rec];
      if (s && (f.issue === "missing_year" || f.issue === "default_year") && Number.isFinite(+f.fix)) s.year = +f.fix;
      else if (s && f.issue === "material_code" && f.fix) s.mat = String(f.fix);
      else if (s && f.issue === "replaced_in_gis" && f.fix && Number.isFinite(+f.fix.year)) { s.year = +f.fix.year; if (f.fix.material) s.mat = String(f.fix.material); }
      else if (w && f.issue === "wrong_segment" && S[f.fix]) w.seg = f.fix;
      else if (w && f.issue === "duplicate_wo") w.drop = true;
      else if (d && f.issue === "meter_gap") d.excl = true;
      else if (d && f.issue === "meter_spike" && Number.isFinite(+f.fix)) d.flow = +f.fix;
    }
    return { segs, wos, days };
  }
  function iiRatio(days, m) {
    const ds = days.filter((d) => d.meter === m && !d.excl);
    const dry = ds.filter((d) => d.rain < 1).map((d) => d.flow), wet = ds.filter((d) => d.rain >= 5).map((d) => d.flow);
    const dm = dry.reduce((a, b) => a + b, 0) / dry.length, wm = wet.length ? wet.reduce((a, b) => a + b, 0) / wet.length : dm;
    return wm / dm;
  }
  function rank(flags) {
    const { segs, wos, days } = apply(flags);
    const ii = Object.fromEntries(Object.keys(METERS).map((m) => [m, iiRatio(days, m)]));
    const rows = segs.map((s) => {
      const year = s.year == null ? NULL_YEAR : s.year, life = LIFE[s.mat] || UNKNOWN_LIFE, age = Math.max(0, NOW - year);
      const ageScore = Math.min(age / life, 1.5) / 1.5;
      let other, breaks = null;
      if (s.sys === "water") { breaks = wos.filter((w) => !w.drop && w.seg === s.id && +w.date.slice(0, 4) >= Math.max(WINDOW, year)).length; other = Math.min(breaks / 3, 1); }
      else other = Math.max(0, Math.min((ii[s.catchment] - 1) / 1.5, 1));
      const lof = 0.55 * ageScore + 0.45 * other, prio = lof * s.cof, cost = s.len * UNIT[s.diam];
      return { id: s.id, street: s.street, sys: s.sys, year, mat: s.mat, life, breaks, ii: s.sys === "sewer" ? ii[s.catchment] : null, lof, cof: s.cof, prio, cost };
    }).sort((a, b) => b.prio - a.prio || a.id.localeCompare(b.id));
    let left = BUDGET; rows.forEach((r, i) => { r.rank = i + 1; r.funded = r.cost <= left; if (r.funded) left -= r.cost; });
    return { rows, ii };
  }

  // ---- Cleaning versions (synthetic, each is real rule code run on the raw export) ----
  const streetYears = (s, ok) => SEGS.filter((x) => x.street === s.street && x.id !== s.id && x.year != null && ok(x)).map((x) => x.year);
  const VERSIONS = {
    "No cleaning (raw export)": () => [],
    "Cleaning v1": () => {
      const F = [];
      for (const s of SEGS) {
        if (s.year == null) F.push({ rec: s.id, issue: "missing_year", fix: median(streetYears(s, (x) => x.year !== 1900)) });
        else if (s.year === 1900) F.push({ rec: s.id, issue: "default_year", fix: median(streetYears(s, (x) => x.year !== 1900)) });
        const m = s.mat.trim(); let c = null;                       // prefix rules: "C.I." and "CIPP" both start like CI
        if (/^c\.?\s?i/i.test(m)) c = "CI"; else if (/^d\.?\s?i/i.test(m)) c = "DI"; else if (/^v\.?\s?c/i.test(m)) c = "VC";
        if (c && c !== m) F.push({ rec: s.id, issue: "material_code", fix: c });
      }
      const seen = {};                                              // duplicates: same segment and same date
      for (const w of WOS.slice().sort((a, b) => a.id.localeCompare(b.id))) { const k = w.seg + "|" + w.date; if (seen[k]) F.push({ rec: w.id, issue: "duplicate_wo", fix: "drop" }); else seen[k] = 1; }
      return F;
    },
    "Cleaning v2": () => {
      const F = [], NORM = { ci: "CI", "c.i.": "CI", "cast iron": "CI", di: "DI", dip: "DI", "d.i.p.": "DI", "ductile iron": "DI", pvc: "PVC", vc: "VC", "v.c.": "VC", "vitrified clay": "VC", ac: "AC", "a.c.": "AC", hdpe: "HDPE", cipp: "CIPP" };
      const canon = {};
      for (const s of SEGS) {
        const m = s.mat.trim(), c = NORM[m.toLowerCase()] || m; canon[s.id] = c;
        if (c !== m) F.push({ rec: s.id, issue: "material_code", fix: c });
        const med = median(streetYears(s, (x) => x.year !== 1900));
        if (s.year == null) F.push({ rec: s.id, issue: "missing_year", fix: med });
        else if (s.year === 1900 && (["PVC", "DI", "HDPE"].includes(c) || Math.abs(1900 - med) > 40)) F.push({ rec: s.id, issue: "default_year", fix: med });
      }
      for (const p of PROJECTS) { const s = SEGS.find((x) => x.id === p.seg); if (p.status === "completed" && (s.year == null || s.year < p.year || canon[s.id] !== p.mat)) F.push({ rec: s.id, issue: "replaced_in_gis", fix: { year: p.year, material: p.mat } }); }
      const seg = {};                                               // address range check, then duplicates within a day and 10 numbers
      for (const w of WOS) {
        const s = SEGS.find((x) => x.id === w.seg); seg[w.id] = w.seg;
        if (w.house < s.from || w.house > s.to) { const t = SEGS.find((x) => x.street === w.street && x.sys === s.sys && w.house >= x.from && w.house <= x.to); if (t) { seg[w.id] = t.id; F.push({ rec: w.id, issue: "wrong_segment", fix: t.id }); } }
      }
      const ws = WOS.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)), dropped = new Set();
      ws.forEach((a, i) => ws.slice(i + 1).forEach((b) => { if (dropped.has(a.id) || dropped.has(b.id)) return; if (seg[a.id] === seg[b.id] && a.crew !== b.crew && dayNo(b.date) - dayNo(a.date) <= 1 && Math.abs(a.house - b.house) <= 10) { dropped.add(b.id); F.push({ rec: b.id, issue: "duplicate_wo", fix: "drop" }); } }));
      for (const m of Object.keys(METERS)) {                        // meter: zero in rain is a gap; above 3x dry median is clipped
        const ds = DAYS.filter((d) => d.meter === m), dm = median(ds.filter((d) => d.rain < 1).map((d) => d.flow));
        for (const d of ds) { if (d.rain >= 5 && d.flow < 0.2 * dm) F.push({ rec: d.id, issue: "meter_gap", fix: "exclude" }); else if (d.flow > 3 * dm) F.push({ rec: d.id, issue: "meter_spike", fix: Math.round(3 * dm) }); }
      }
      return F;
    },
  };

  // ---- Scoring ----
  const GOLD_BY = Object.fromEntries(GOLD.map((g) => [g.rec, g])), TRAP_BY = Object.fromEntries(TRAPS.map((t) => [t.rec, t]));
  function fixRight(g, f) {
    if (g.issue === "missing_year" || g.issue === "default_year") return (f.issue === "missing_year" || f.issue === "default_year") && Math.abs(+f.fix - g.fix) <= 3;
    if (g.issue === "replaced_in_gis") return f.issue === g.issue && f.fix && +f.fix.year === g.fix.year && f.fix.material === g.fix.material;
    return f.issue === g.issue && f.fix === g.fix;
  }
  const GOLD_RANK = rank(GOLD).rows;
  function score(flags) {
    const byRec = {}; for (const f of flags) (byRec[f.rec] = byRec[f.rec] || []).push(f);
    const caught = [], missed = [], alarms = [], fam = {};
    const F = (k) => (fam[k] = fam[k] || { planted: 0, caught: 0, right: 0, alarms: 0 });
    for (const g of GOLD) {
      const r = F(FAMILY(g.issue)); r.planted++;
      const fs = byRec[g.rec];
      if (!fs) { missed.push(g); continue; }
      const ok = fs.some((f) => fixRight(g, f)); r.caught++; if (ok) r.right++;
      caught.push({ g, f: fs[0], ok });
    }
    for (const [rec, fs] of Object.entries(byRec)) if (!GOLD_BY[rec]) { alarms.push({ rec, f: fs[0], trap: TRAP_BY[rec], known: RECS.has(rec) }); F(FAMILY(fs[0].issue)).alarms++; }
    const R = rank(flags).rows, gr = Object.fromEntries(GOLD_RANK.map((r) => [r.id, r])), n = R.length;
    let d2 = 0, shift = 0; for (const r of R) { const d = r.rank - gr[r.id].rank; d2 += d * d; shift += Math.abs(d); }
    const top = (rows) => new Set(rows.filter((r) => r.rank <= 10).map((r) => r.id)), gt = top(GOLD_RANK), vt = top(R);
    const wrongMoney = R.filter((r) => r.funded && !gr[r.id].funded).reduce((a, r) => a + r.cost, 0);
    const leftOut = GOLD_RANK.filter((r) => r.funded && !R.find((x) => x.id === r.id).funded);
    return { caught, missed, alarms, fam, rows: R, rho: 1 - (6 * d2) / (n * (n * n - 1)), shift: shift / n, top10: [...vt].filter((x) => gt.has(x)).length, wrongMoney, leftOut, right: caught.filter((c) => c.ok).length };
  }

  // ---- Rendering ----
  const $ = (id) => document.getElementById(id);
  const fixTxt = (f) => (f == null ? "" : typeof f === "object" ? `${f.year} ${f.material}` : String(f));
  let current = "Cleaning v1", tab = "Segments", lastFlags = [];
  function slope(R) {
    const gr = Object.fromEntries(GOLD_RANK.map((r) => [r.id, r])), n = R.length, H = 17, top = 34, W = 480, xl = 168, xr = 312;
    const y = (k) => top + (k - 1) * H;
    let s = `<svg viewBox="0 0 ${W} ${top + n * H}" width="100%" role="img" aria-label="Renewal rank from the marked data against rank from this version">`;
    s += `<text x="${xl}" y="18" text-anchor="end" font-size="12" fill="#5d6170">Marked data</text><text x="${xr}" y="18" font-size="12" fill="#5d6170">This version</text>`;
    for (const r of R) {
      const g = gr[r.id], d = Math.abs(r.rank - g.rank), col = r.funded !== g.funded ? "#b3261e" : d >= 3 ? "#8a5a00" : "#c9c7bf";
      s += `<line x1="${xl + 8}" y1="${y(g.rank) - 4}" x2="${xr - 8}" y2="${y(r.rank) - 4}" stroke="${col}" stroke-width="${col === "#c9c7bf" ? 1 : 2}"/>`;
    }
    for (const g of GOLD_RANK) s += `<circle cx="${xl + 8}" cy="${y(g.rank) - 4}" r="3.5" fill="${g.funded ? "#2f5bea" : "#fff"}" stroke="#2f5bea"/><text x="${xl}" y="${y(g.rank)}" text-anchor="end" font-size="12" font-family="ui-monospace,Menlo,monospace">${g.rank}. ${g.id} ${esc(g.street)}</text>`;
    for (const r of R) s += `<circle cx="${xr - 8}" cy="${y(r.rank) - 4}" r="3.5" fill="${r.funded ? "#2f5bea" : "#fff"}" stroke="#2f5bea"/><text x="${xr}" y="${y(r.rank)}" font-size="12" font-family="ui-monospace,Menlo,monospace">${r.rank}. ${r.id} ${esc(r.street)}</text>`;
    return s + `</svg><div class="small note">Filled dot: funded within the ${money(BUDGET)} renewal budget. Red line: funding decision changes. Amber: moves 3 or more places.</div>`;
  }
  function dataTable(flags) {
    const fl = {}; for (const f of flags) (fl[f.rec] = fl[f.rec] || []).push(f);
    const mark = (id) => GOLD_BY[id] ? `<span class="pill bad">${esc(ISSUE_LABEL[GOLD_BY[id].issue])}</span> <span class="mono small">→ ${esc(fixTxt(GOLD_BY[id].fix))}</span><div class="small note">${esc(GOLD_BY[id].why)}</div>` : TRAP_BY[id] ? `<span class="pill info">correct, odd</span><div class="small note">${esc(TRAP_BY[id].why)}</div>` : "";
    const ver = (id) => (fl[id] || []).map((f) => `<span class="pill ${GOLD_BY[id] ? (fixRight(GOLD_BY[id], f) ? "good" : "warn") : "bad"}">${esc(ISSUE_LABEL[f.issue] || f.issue)}</span> <span class="mono small">→ ${esc(fixTxt(f.fix))}</span>`).join("<br>");
    const T = {
      Segments: [["Segment", "Street", "Block", "Material", "Year", "mm", "m", "Criticality"], SEGS, (s) => [s.id, s.street, `${s.from}-${s.to}`, s.mat, s.year == null ? "(blank)" : s.year, s.diam, s.len, s.cof]],
      "Work orders": [["Work order", "Date", "Address", "Geocoded to", "Crew", "Note"], WOS, (w) => [w.id, w.date, `${w.house} ${w.street}`, w.seg, w.crew, w.note]],
      "Capital projects": [["Project", "Segment", "Work", "Material", "Year", "Status"], PROJECTS, (p) => [p.id, p.seg, p.work, p.mat, p.year, p.status]],
      "Flow meter days": [["Reading", "Date", "Rain mm", "Flow m³/d"], DAYS, (d) => [d.id, d.date, d.rain, d.flow]],
    }[tab];
    return `<div class="tabs">${["Segments", "Work orders", "Capital projects", "Flow meter days"].map((t) => `<button data-t="${t}" class="${t === tab ? "on" : ""}">${t}</button>`).join("")}</div>
      <div class="tablewrap" style="max-height:420px;overflow:auto"><table><tr>${T[0].map((h) => `<th>${h}</th>`).join("")}<th>Marked by hand</th><th>This version</th></tr>
      ${T[1].map((r) => `<tr>${T[2](r).map((c, i) => `<td class="${i === 0 ? "mono" : ""}">${esc(c)}</td>`).join("")}<td>${mark(r.id)}</td><td>${ver(r.id)}</td></tr>`).join("")}</table></div>`;
  }
  function render() {
    const flags = current === "Paste my own" ? lastFlags : VERSIONS[current]();
    if (current !== "Paste my own") lastFlags = flags;
    $("apx-tabs").innerHTML = [...Object.keys(VERSIONS), "Paste my own"].map((k) => `<button data-v="${k}" class="${k === current ? "on" : ""}">${k}</button>`).join("");
    $("apx-own").style.display = current === "Paste my own" ? "" : "none";
    const sc = score(flags), trapsHit = sc.alarms.filter((a) => a.trap).length;
    $("apx-stats").innerHTML = [
      ["Errors caught", `${sc.caught.length}<small> / ${GOLD.length}</small>`, `${sc.right} with the right fix`],
      ["False alarms", `${sc.alarms.length}`, `${trapsHit} on odd records that are correct`],
      ["Ranking vs marked", `${sc.rho.toFixed(2)}`, `Spearman ρ · mean move ${sc.shift.toFixed(1)} places · ${sc.top10}/10 of the top 10 kept`],
      ["Budget to the wrong pipes", `${money(sc.wrongMoney)}`, `of ${money(BUDGET)}; ${sc.leftOut.length} marked priorit${sc.leftOut.length === 1 ? "y" : "ies"} left unfunded`],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="small note">${n}</div></div>`).join("");
    const fams = Object.entries(sc.fam);
    $("apx-types").innerHTML = `<table><tr><th>Problem</th><th>Planted</th><th>Caught</th><th>Right fix</th><th>False alarms</th></tr>${fams.map(([k, r]) => `<tr><td>${esc(k)}</td><td>${r.planted}</td><td>${r.caught}</td><td>${r.right}</td><td>${r.alarms ? `<span class="pill bad">${r.alarms}</span>` : 0}</td></tr>`).join("")}</table>`;
    const items = sc.missed.map((g) => `<div class="case fail"><span class="pill warn">missed</span> <b class="mono">${g.rec}</b> ${esc(ISSUE_LABEL[g.issue])}<div class="meta">${esc(g.why)}</div></div>`)
      .concat(sc.caught.filter((c) => !c.ok).map((c) => `<div class="case fail"><span class="pill warn">wrong fix</span> <b class="mono">${c.g.rec}</b> set to ${esc(fixTxt(c.f.fix))}, marked ${esc(fixTxt(c.g.fix))}<div class="meta">${esc(c.g.why)}</div></div>`))
      .concat(sc.alarms.map((a) => `<div class="case fail"><span class="pill bad">false alarm</span> <b class="mono">${esc(a.rec)}</b> ${esc(ISSUE_LABEL[a.f.issue] || a.f.issue)} → ${esc(fixTxt(a.f.fix))}<div class="meta">${a.trap ? esc(a.trap.why) : a.known ? "No problem was planted on this record." : "No such record in the export."}</div></div>`));
    $("apx-fails").innerHTML = items.length ? items.join("") : '<div class="case pass"><span class="pill good">clean</span> Every planted problem caught with the right fix and no false alarms.</div>';
    $("apx-chart").innerHTML = slope(sc.rows);
    const gr = Object.fromEntries(GOLD_RANK.map((r) => [r.id, r]));
    $("apx-rank").innerHTML = `<table><tr><th>#</th><th>Segment</th><th>Year · material</th><th>Breaks / I&amp;I</th><th>Score</th><th>Marked #</th></tr>${sc.rows.slice(0, 12).map((r) => `<tr><td>${r.rank}</td><td class="mono">${r.id}<div class="small note">${esc(r.street)}</div></td><td>${r.year} · ${esc(r.mat)}</td><td>${r.sys === "water" ? r.breaks + " breaks" : "I&amp;I ×" + r.ii.toFixed(2)}</td><td>${r.prio.toFixed(2)}${r.funded ? ' <span class="pill info">funded</span>' : ""}</td><td>${gr[r.id].rank}${gr[r.id].funded ? "" : ' <span class="small note">(not funded)</span>'}</td></tr>`).join("")}</table>`;
    $("apx-data").innerHTML = dataTable(flags);
    $("apx-ii").innerHTML = Object.keys(METERS).map((m) => { const v = rank(flags).ii[m], g = rank(GOLD).ii[m]; return `<span class="pill ${Math.abs(v - g) > 0.05 ? "warn" : "good"}">${m} wet/dry ×${v.toFixed(2)} (marked ×${g.toFixed(2)})</span>`; }).join(" ");
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("apx-tabs").addEventListener("click", (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (!v) return; if (v === "Paste my own") $("apx-json").value = JSON.stringify(lastFlags, null, 1); current = v; render(); });
    $("apx-data").addEventListener("click", (e) => { const t = e.target.getAttribute && e.target.getAttribute("data-t"); if (t) { tab = t; $("apx-data").innerHTML = dataTable(lastFlags); } });
    $("apx-run").addEventListener("click", () => {
      try { const j = JSON.parse($("apx-json").value); if (!Array.isArray(j) || !j.every((f) => f && typeof f.rec === "string" && typeof f.issue === "string")) throw new Error("Expected an array of {rec, issue, fix}."); lastFlags = j; $("apx-err").textContent = ""; render(); }
      catch (err) { $("apx-err").textContent = "Could not read the flags: " + err.message; }
    });
    render();
  });
})();
