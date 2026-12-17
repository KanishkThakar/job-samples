/* Property record checks (demo). Twelve invented site and building listings from three invented EDOs are compared
   with invented public layers (parcels, flood zones, rail lines, water, power, gas and fiber lines). The checks compute
   parcel acreage with the shoelace formula, the share of each site inside a mapped special flood hazard area by grid
   sampling, and distances from each site to rail and utility lines, then build a fix list per EDO and an RFI screen
   that compares the record with the layers. Everything is synthetic; parcel IDs start with 9. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SQFT_PER_ACRE = 43560;
  const AS_OF = "2026-12-01";
  const RAIL_R = 1000, UTIL_R = 1500; // feet
  const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const fmt = (n, d = 1) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const ft = (n) => Math.round(n).toLocaleString("en-US") + " ft";

  // ---------- invented public layers (county grid in feet) ----------
  const PARCELS = {
    "9-0101": R(1000, 3300, 2500, 4500), "9-0102": R(2500, 3300, 3500, 4200),
    "9-0110": [[1000, 6000], [2200, 6000], [2200, 7100], [1400, 7100], [1000, 6700]],
    "9-0120": R(3800, 5000, 4700, 5530), "9-0130": [[4900, 7000], [6400, 7000], [6400, 8300], [5300, 8300], [4900, 7900]],
    "9-0410": R(9000, 3400, 10200, 4300), "9-0420": R(9500, 5200, 10300, 5800), "9-0430": R(8500, 9000, 9800, 10400),
    "9-0501": R(11000, 5000, 13000, 7000), "9-0502": R(13000, 5000, 15000, 7000), "9-0503": R(11000, 7000, 13000, 9000), "9-0504": R(13000, 7000, 15000, 9000),
    "9-0710": R(17000, 3500, 18600, 4800), "9-0720": R(20000, 3300, 21500, 4400), "9-0810": R(22000, 6000, 22700, 6600), "9-0910": R(19000, 11000, 21000, 12100),
  };
  const FLOOD = [
    { zone: "AE", name: "Pell Creek corridor", poly: R(5000, 6000, 5600, 16000) },
    { zone: "AE", name: "Tarrow River floodplain", poly: R(8000, 12000, 24000, 12800) },
  ];
  const RAIL = [
    { id: "R1", name: "east-west mainline", status: "active", pts: [[0, 3000], [24000, 3000]] },
    { id: "R2", name: "north branch", status: "active", pts: [[15200, 3000], [15200, 16000]] },
    { id: "R3", name: "Cannery spur", status: "out of service", since: 2017, pts: [[4200, 3000], [4200, 4950]] },
  ];
  const U = (kind, attrs, pts) => ({ kind, ...attrs, pts });
  const UTIL = [
    // Pellwick
    U("water", { size: 12 }, [[0, 3200], [7000, 3200]]), U("electric", { phase: 3 }, [[0, 3250], [9000, 3250]]), U("gas", {}, [[0, 3250], [7000, 3250]]), U("fiber", {}, [[0, 3260], [7000, 3260]]),
    U("water", { size: 8 }, [[900, 3200], [900, 10000]]), U("electric", { phase: 3 }, [[950, 3250], [950, 10000]]), U("fiber", {}, [[960, 3260], [960, 10000]]),
    U("water", { size: 10 }, [[4200, 3200], [4200, 6000]]), U("electric", { phase: 3 }, [[4300, 3250], [4300, 6000]]), U("gas", {}, [[4350, 3250], [4350, 6000]]),
    U("water", { size: 12 }, [[4000, 6900], [7000, 6900]]), U("electric", { phase: 3 }, [[4000, 6950], [7000, 6950]]), U("gas", {}, [[4000, 6950], [7000, 6950]]), U("fiber", {}, [[4000, 6960], [7000, 6960]]),
    // Tarrow
    U("water", { size: 8 }, [[8000, 4400], [16000, 4400]]), U("electric", { phase: 3 }, [[8000, 4450], [16000, 4450]]), U("gas", {}, [[8000, 4450], [16000, 4450]]), U("fiber", {}, [[8000, 4460], [16000, 4460]]),
    U("water", { size: 16 }, [[15300, 3000], [15300, 12000]]), U("electric", { phase: 3 }, [[15300, 3000], [15300, 12000]]), U("gas", {}, [[15350, 3000], [15350, 12000]]), U("fiber", {}, [[15360, 3000], [15360, 12000]]),
    U("water", { size: 12 }, [[8400, 8000], [8400, 12000]]), U("electric", { phase: 3 }, [[8400, 8000], [8400, 12000]]), U("gas", {}, [[8350, 8000], [8350, 12000]]), U("fiber", {}, [[8360, 8000], [8360, 12000]]),
    // Dunmere
    U("water", { size: 12 }, [[16000, 4900], [24000, 4900]]), U("electric", { phase: 3 }, [[16000, 4950], [18000, 4950]]), U("electric", { phase: 1 }, [[18000, 4950], [24000, 4950]]), U("gas", {}, [[16000, 4950], [24000, 4950]]), U("fiber", {}, [[16000, 4960], [24000, 4960]]),
    U("water", { size: 8 }, [[22800, 5800], [22800, 7000]]), U("electric", { phase: 3 }, [[22850, 5800], [22850, 7000]]), U("gas", {}, [[22850, 5800], [22850, 7000]]), U("fiber", {}, [[22860, 5800], [22860, 7000]]),
    U("water", { size: 12 }, [[16000, 10900], [24000, 10900]]), U("electric", { phase: 3 }, [[16000, 10950], [24000, 10950]]), U("gas", {}, [[16000, 10950], [24000, 10950]]), U("fiber", {}, [[16000, 10960], [24000, 10960]]),
  ];

  // ---------- invented listings, as an EDO's property database would hold them ----------
  const u = (v, asOf, extra) => ({ v, asOf, ...(extra || {}) });
  const STD = (d) => ({ electric: u("3-phase, 12.47 kV", d, { phase: 3 }), water: u("12-inch main", d, { size: 12 }), sewer: u("10-inch gravity main", d), gas: u("4-inch main", d, { gas: true }), broadband: u("fiber", d, { fiber: true }) });
  const L = (id, edo, name, type, parcels, acres, flood, rail, util, updated, extra) => ({ id, edo, name, type, parcels, acres, flood, rail, util, updated, ...(extra || {}) });
  const LISTINGS = [
    L("S1", "Pellwick County EDC", "Pellwick Rail Park, Lot 3", "site", ["9-0101", "9-0102"], 62.0, "Zone X", "served", STD("2026-05-14"), "2026-10-02"),
    L("S2", "Pellwick County EDC", "Old Mill Road Site", "site", ["9-0110"], 48.0, "Zone X", "none",
      { electric: u("3-phase, 12.47 kV", "2026-02-20", { phase: 3 }), water: u("8-inch main", "2026-02-20", { size: 8 }), sewer: u("8-inch gravity main", "2026-02-20"), gas: u("not available", "2026-02-20", { gas: false }), broadband: u("fiber", "2026-02-20", { fiber: true }) }, "2026-08-19"),
    L("B1", "Pellwick County EDC", "Former Cannery Building", "building", ["9-0120"], 11.0, "Zone X", "served",
      { electric: u("3-phase, 12.47 kV", "2025-11-03", { phase: 3 }), water: u("10-inch main", "2025-11-03", { size: 10 }), sewer: u("8-inch gravity main", "2025-11-03"), gas: u("2-inch service", "2025-11-03", { gas: true }), broadband: u("DSL, 50 Mbps", "2025-11-03", { fiber: false }) }, "2026-07-30", { sqft: 120000 }),
    L("S3", "Pellwick County EDC", "Pellwick East Industrial Site", "site", ["9-0130"], 43.0, "Zone X", "none", STD("2026-04-08"), "2026-09-12"),
    L("S4", "Tarrow Valley Partnership", "Tarrow Commerce Center, Pad B", "site", ["9-0410"], 25.0, "Zone X", "served", STD("2025-01-22"), "2024-03-10"),
    L("S5", "Tarrow Valley Partnership", "Route 9 Megasite", "site", ["9-0501", "9-0502", "9-0503", "9-0504"], 367.0, "Zone X", "served",
      { electric: u("3-phase, 69 kV line along the east edge", "2022-05-17", { phase: 3 }), water: u("16-inch main", "2026-06-01", { size: 16 }), sewer: u("15-inch gravity main", "2026-06-01"), gas: u("6-inch main", "2026-06-01", { gas: true }), broadband: u("fiber", "2026-06-01", { fiber: true }) }, "2026-06-01"),
    L("B2", "Tarrow Valley Partnership", "Tarrow Spec Building", "building", ["9-0420"], 11.0, "Zone X", "none",
      { electric: u("3-phase, 12.47 kV", "2026-03-15", { phase: 3 }), water: u("8-inch main", "2026-03-15", { size: 8 }), sewer: u("8-inch gravity main", "2026-03-15") }, "2026-09-28", { sqft: 85000 }),
    L("S6", "Tarrow Valley Partnership", "Northfield Site", "site", ["9-0430"], 42.0, "Zone X", "none", STD("2026-07-21"), "2026-11-04"),
    L("S7", "Dunmere Regional Alliance", "Dunmere Logistics Site", "site", ["9-0710"], 48.0, "", "served", STD("2025-09-09"), "2023-01-15"),
    L("S8", "Dunmere Regional Alliance", "Quarry Road Site", "site", ["9-0720"], 38.0, "Zone X", "none", STD("2026-01-30"), "2026-08-05"),
    L("B3", "Dunmere Regional Alliance", "Dunmere Tech Flex Building", "building", ["9-0811"], 9.6, "Zone X", "none",
      { electric: u("3-phase, 12.47 kV", "2026-04-11", { phase: 3 }), water: u("8-inch main", "2026-04-11", { size: 8 }), sewer: u("8-inch gravity main", "2026-04-11"), gas: u("2-inch service", "2026-04-11", { gas: true }), broadband: u("fiber", "2026-04-11", { fiber: true }) }, "2026-10-20", { sqft: 64000 }),
    L("S9", "Dunmere Regional Alliance", "Riverside Site", "site", ["9-0910"], 50.5, "Zone AE (south edge, about 9%)", "none", STD("2026-08-26"), "2026-11-10"),
  ];
  const EDOS = [...new Set(LISTINGS.map((l) => l.edo))];
  // Problems planted on purpose, to test that the checks catch them (and nothing else on the three clean records).
  const PLANTED = [
    ["S2", "acreage", "brochure acreage includes a neighbouring parcel"], ["B1", "rail", "spur listed as rail service"], ["S3", "flood", "39% in Zone AE, listed as Zone X"],
    ["S4", "utility", "12-inch water listed, 8-inch main nearby"], ["S4", "update", "listing not touched since March 2024"], ["S5", "stale", "power data from May 2022"],
    ["B2", "missing", "gas and broadband fields empty"], ["S7", "flood", "flood field blank"], ["S7", "update", "listing not touched since January 2023"],
    ["S8", "rail", "active line next to the site, rail not listed"], ["S8", "utility", "3-phase listed, nearest 3-phase line is far"], ["B3", "parcel", "parcel ID typo"],
  ];

  // ---------- geometry ----------
  const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0)) / 2;
  function inPoly([x, y], p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
  function segDist([px, py], [ax, ay], [bx, by]) { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy; let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const segX = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
  function polyLineDist(poly, pts) {
    if (pts.some((q) => inPoly(q, poly))) return 0;
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length];
      for (let k = 0; k + 1 < pts.length; k++) { const c = pts[k], d = pts[k + 1]; if (segX(a, b, c, d)) return 0;
        best = Math.min(best, segDist(a, c, d), segDist(b, c, d), segDist(c, a, b), segDist(d, a, b)); } }
    return best;
  }
  const siteDist = (polys, pts) => Math.min(...polys.map((p) => polyLineDist(p, pts)));
  // Share of the site inside special flood hazard areas, by sampling a 20 ft grid.
  function floodShare(polys) {
    const STEP = 20; let n = 0, wet = 0; const hit = {};
    for (const p of polys) { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      for (let x = Math.min(...xs) + STEP / 2; x < Math.max(...xs); x += STEP) for (let y = Math.min(...ys) + STEP / 2; y < Math.max(...ys); y += STEP) {
        if (!inPoly([x, y], p)) continue; n++; const f = FLOOD.find((z) => inPoly([x, y], z.poly)); if (f) { wet++; hit[f.name] = 1; } } }
    return { share: n ? wet / n : 0, zones: Object.keys(hit) };
  }
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const idDiff = (a, b) => a.length !== b.length ? 99 : [...a].filter((c, i) => c !== b[i]).length;

  // ---------- facts from the layers, computed once per listing ----------
  const FACTS = {};
  for (const l of LISTINGS) {
    const known = l.parcels.filter((p) => PARCELS[p]), unknown = l.parcels.filter((p) => !PARCELS[p]);
    const polys = known.map((p) => PARCELS[p]);
    const f = { unknown, polys, parcelAcres: polys.reduce((s, p) => s + area(p), 0) / SQFT_PER_ACRE };
    if (polys.length && !unknown.length) {
      const fl = floodShare(polys); f.floodShare = fl.share; f.floodZones = fl.zones;
      f.rail = RAIL.map((r) => ({ ...r, d: siteDist(polys, r.pts) })).sort((a, b) => a.d - b.d);
      const near = (kind, ok) => UTIL.filter((x) => x.kind === kind && (!ok || ok(x))).map((x) => ({ ...x, d: siteDist(polys, x.pts) })).sort((a, b) => a.d - b.d);
      const w = near("water").filter((x) => x.d <= UTIL_R); f.maxWater = w.length ? Math.max(...w.map((x) => x.size)) : 0;
      const e3 = near("electric", (x) => x.phase === 3); f.near3ph = e3.length ? e3[0].d : Infinity;
      const g = near("gas"); f.nearGas = g.length ? g[0].d : Infinity;
      const fb = near("fiber"); f.nearFiber = fb.length ? fb[0].d : Infinity;
    }
    FACTS[l.id] = f;
  }
  const isSFHA = (s) => /\b(A|AE|AH|AO|V|VE)\b/.test(s || "");

  // ---------- the checks ----------
  function check(l, P) {
    const f = FACTS[l.id], out = []; const add = (sev, chk, field, msg, fix) => out.push({ sev, chk, field, msg, fix });
    if (f.unknown.length) {
      for (const id of f.unknown) { const guess = Object.keys(PARCELS).find((k) => idDiff(k, id) === 1);
        add("high", "parcel", "parcel ID", `Parcel ${id} is not in the county parcel layer, so acreage, flood, rail and utility checks cannot run.`, guess ? `Check the ID; ${guess} differs by one digit and is ${fmt(area(PARCELS[guess]) / SQFT_PER_ACRE)} ac.` : "Look up the parcel ID."); }
    } else {
      const diff = l.acres - f.parcelAcres, pct = (100 * diff) / f.parcelAcres;
      if (Math.abs(pct) > P.tol) add(Math.abs(pct) > 15 ? "high" : "medium", "acreage", "acreage", `Listed ${fmt(l.acres)} ac; parcel${l.parcels.length > 1 ? "s" : ""} ${l.parcels.join(", ")} measure${l.parcels.length > 1 ? "" : "s"} ${fmt(f.parcelAcres)} ac (${pct > 0 ? "+" : ""}${fmt(pct, 0)}%).`, `Use ${fmt(f.parcelAcres)} ac, or add the parcel that makes up the difference.`);
      const sf = f.floodShare > 0.001, listed = isSFHA(l.flood);
      if (!l.flood) add(sf ? "high" : "low", "flood", "flood zone", sf ? `Flood field is blank and ${fmt(100 * f.floodShare, 0)}% of the site is in Zone AE.` : "Flood field is blank; the layer puts the whole site outside the mapped special flood hazard area.", sf ? "Mark the site as partly in Zone AE." : "Fill in Zone X so the RFI answer does not leave a gap.");
      else if (sf && !listed) add("high", "flood", "flood zone", `${fmt(100 * f.floodShare, 0)}% of the site (${fmt(f.floodShare * f.parcelAcres)} ac) is in Zone AE (${f.floodZones.join(", ")}); the listing says ${l.flood}.`, "Mark it as partly in Zone AE and state the developable acreage outside it.");
      else if (!sf && listed) add("medium", "flood", "flood zone", `Listing says ${l.flood}; the layer shows no special flood hazard area on the site.`, "Check the panel date and correct the field.");
      const act = f.rail.filter((r) => r.status === "active" && r.d <= RAIL_R), dead = f.rail.filter((r) => r.status !== "active" && r.d <= RAIL_R);
      if (l.rail === "served" && !act.length) add("high", "rail", "rail", dead.length ? `Rail service is listed, but the only line within ${ft(RAIL_R)} is the ${dead[0].name}, ${dead[0].status} since ${dead[0].since}.` : `Rail service is listed, but no line runs within ${ft(RAIL_R)}.`, "Change rail to none, or note the distance to the nearest active line.");
      const close = f.rail.find((r) => r.status === "active");
      if (l.rail !== "served" && close && close.d <= 500) add("low", "rail", "rail", `Rail is not listed, but the active ${close.name} runs ${ft(close.d)} from the site.`, "Confirm with the railroad whether a spur is feasible and list it.");
      const wantW = (l.util.water || {}).size;
      if (wantW && f.maxWater < wantW) add("high", "utility", "water", `Listing says ${wantW}-inch water; the largest main within ${ft(UTIL_R)} is ${f.maxWater ? f.maxWater + "-inch" : "none"}.`, "Confirm with the water utility and correct the main size.");
      if ((l.util.electric || {}).phase === 3 && f.near3ph > UTIL_R) add("high", "utility", "electric", `Listing says 3-phase power; the nearest 3-phase line is ${ft(f.near3ph)} away.`, "Ask the electric utility for the extension distance and cost, and list single-phase until then.");
      const g = l.util.gas; if (g && g.gas && f.nearGas > UTIL_R) add("medium", "utility", "gas", `Gas is listed; no gas main within ${ft(UTIL_R)}.`, "Confirm with the gas utility.");
      if (g && g.gas === false && f.nearGas <= UTIL_R) add("low", "utility", "gas", `Gas is listed as not available; a gas main runs ${ft(f.nearGas)} away.`, "Ask the gas utility about a service line.");
      const b = l.util.broadband; if (b && b.fiber && f.nearFiber > UTIL_R) add("medium", "utility", "broadband", `Fiber is listed; no fiber line within ${ft(UTIL_R)}.`, "Confirm with the provider.");
    }
    for (const k of ["electric", "water", "sewer", "gas", "broadband"]) {
      const x = l.util[k];
      if (!x || !x.v) add("medium", "missing", k, `${k[0].toUpperCase() + k.slice(1)} field is empty.`, `Ask the ${k === "broadband" ? "provider" : k + " utility"} and fill it in with a source and date.`);
      else { const m = days(x.asOf, AS_OF) / 30.44; if (m > P.staleM) add("medium", "stale", k, `${k[0].toUpperCase() + k.slice(1)} data is ${fmt(m, 0)} months old (as of ${x.asOf}).`, "Re-confirm with the utility and update the date."); }
    }
    const age = days(l.updated, AS_OF); if (age > P.updD) add(age > 2 * P.updD ? "high" : "medium", "update", "last update", `Listing last updated ${l.updated}, ${age} days ago.`, "Review the whole record with the owner or broker and re-date it.");
    const order = { high: 0, medium: 1, low: 2 };
    return out.sort((a, b) => order[a.sev] - order[b.sev]);
  }

  // ---------- RFI screen: does the site qualify on the record, and on the layers? ----------
  function rfi(l, C) {
    const f = FACTS[l.id], w = (l.util.water || {}).size || 0, ph = (l.util.electric || {}).phase || 0;
    const rec = l.acres >= C.acres && (!C.rail || l.rail === "served") && (!C.dry || !isSFHA(l.flood)) && w >= C.water && (!C.p3 || ph === 3);
    let lay = null, why = [];
    if (!f.unknown.length) {
      const railOk = f.rail.some((r) => r.status === "active" && r.d <= RAIL_R);
      const parts = [[f.parcelAcres >= C.acres, `${fmt(f.parcelAcres)} ac`], [!C.rail || railOk, "no active rail"], [!C.dry || f.floodShare <= 0.001, "in Zone AE"], [f.maxWater >= C.water, f.maxWater ? `largest water main ${f.maxWater}-inch` : "no water main nearby"], [!C.p3 || (ph === 3 && f.near3ph <= UTIL_R), "no 3-phase nearby"]];
      lay = parts.every((p) => p[0]); why = parts.filter((p) => !p[0]).map((p) => p[1]);
    }
    return { rec, lay, why };
  }

  // ---------- rendering ----------
  const SEV = { high: "bad", medium: "warn", low: "info" };
  let sel = null, last = null;
  const $ = (id) => document.getElementById(id);
  const params = () => ({ tol: +$("sh-tol").value, staleM: +$("sh-stale").value, updD: +$("sh-upd").value });
  function map(results, edo) {
    const s = 1 / 40, P = (pts) => pts.map(([x, y]) => `${(x * s).toFixed(1)},${(400 - y * s).toFixed(1)}`).join(" ");
    let g = FLOOD.map((z) => `<polygon points="${P(z.poly)}" fill="#cfe3fb" stroke="#8fb6e8" stroke-width=".6"><title>Zone ${z.zone}: ${esc(z.name)}</title></polygon>`).join("");
    g += UTIL.map((x) => `<polyline points="${P(x.pts)}" fill="none" stroke="#c9c6bd" stroke-width=".7"/>`).join("");
    g += Object.entries(PARCELS).map(([id, p]) => `<polygon points="${P(p)}" fill="none" stroke="#b9b6ad" stroke-width=".6"><title>Parcel ${id}</title></polygon>`).join("");
    g += RAIL.map((r) => `<polyline points="${P(r.pts)}" fill="none" stroke="#3a3d46" stroke-width="2" ${r.status === "active" ? "" : 'stroke-dasharray="5 4" opacity=".6"'}><title>${esc(r.name)} (${r.status})</title></polyline>`).join("");
    for (const l of LISTINGS) {
      const iss = results[l.id], worst = iss.length ? iss[0].sev : "none", col = { high: "#b3261e", medium: "#c98a00", low: "#2f5bea", none: "#1f7a4d" }[worst];
      const polys = FACTS[l.id].polys.length ? FACTS[l.id].polys : [PARCELS["9-0810"]];
      const dim = edo !== "all" && l.edo !== edo ? ' opacity=".25"' : "";
      g += `<g data-id="${l.id}" style="cursor:pointer"${dim}>${polys.map((p) => `<polygon points="${P(p)}" fill="${col}" fill-opacity="${sel === l.id ? 0.7 : 0.35}" stroke="${col}" stroke-width="${sel === l.id ? 2 : 1}"/>`).join("")}`;
      const xs = polys.flat().map((q) => q[0]), ys = polys.flat().map((q) => q[1]);
      g += `<text x="${((Math.min(...xs) + Math.max(...xs)) / 2) * s}" y="${400 - Math.max(...ys) * s - 3}" font-size="10" font-weight="700" text-anchor="middle" fill="#17181c">${l.id}</text><title>${esc(l.name)}: ${iss.length} flag${iss.length === 1 ? "" : "s"}</title></g>`;
    }
    g += `<text x="6" y="392" font-size="9" fill="#5d6170">Pellwick</text><text x="206" y="392" font-size="9" fill="#5d6170">Tarrow</text><text x="406" y="392" font-size="9" fill="#5d6170">Dunmere</text><line x1="200" y1="0" x2="200" y2="400" stroke="#e3e1da" stroke-dasharray="2 3"/><line x1="400" y1="0" x2="400" y2="400" stroke="#e3e1da" stroke-dasharray="2 3"/>`;
    return `<svg viewBox="0 0 600 400" style="width:100%;background:#fbfaf7;border:1px solid var(--line);border-radius:10px">${g}</svg>
      <div class="small note" style="margin-top:6px"><span style="color:#8fb6e8">■</span> Zone AE · <b>━</b> active rail · <b>┅</b> out-of-service rail · grey lines: water, power, gas, fiber · site colour = worst flag (<span style="color:#b3261e">high</span>, <span style="color:#c98a00">medium</span>, <span style="color:#2f5bea">low</span>, <span style="color:#1f7a4d">none</span>). Click a site.</div>`;
  }
  function detail(l, iss) {
    const f = FACTS[l.id], ok = (b) => (b ? '<span class="pill good">agrees</span>' : '<span class="pill bad">check</span>');
    const has = (chk, field) => iss.some((i) => i.chk === chk && (!field || i.field === field));
    const rows = f.unknown.length ? [["Parcel", l.parcels.join(", "), "not in the parcel layer", false]] : [
      ["Acreage", `${fmt(l.acres)} ac`, `${fmt(f.parcelAcres)} ac from ${l.parcels.length} parcel${l.parcels.length > 1 ? "s" : ""}`, !has("acreage")],
      ["Flood zone", l.flood || "(blank)", f.floodShare > 0.001 ? `${fmt(100 * f.floodShare, 1)}% in Zone AE` : "outside Zone AE (Zone X)", !has("flood")],
      ["Rail", l.rail, f.rail.slice(0, 2).map((r) => `${r.name} (${r.status}) ${ft(r.d)}`).join("; "), !has("rail")],
      ["Water", (l.util.water || {}).v || "(blank)", f.maxWater ? `largest main within ${ft(UTIL_R)}: ${f.maxWater}-inch` : "no main nearby", !has("utility", "water") && !has("missing", "water") && !has("stale", "water")],
      ["Electric", (l.util.electric || {}).v || "(blank)", `nearest 3-phase line ${ft(f.near3ph)}`, !has("utility", "electric") && !has("missing", "electric") && !has("stale", "electric")],
      ["Gas", (l.util.gas || {}).v || "(blank)", f.nearGas < Infinity ? `nearest main ${ft(f.nearGas)}` : "none", !has("utility", "gas") && !has("missing", "gas") && !has("stale", "gas")],
      ["Broadband", (l.util.broadband || {}).v || "(blank)", f.nearFiber < Infinity ? `nearest fiber ${ft(f.nearFiber)}` : "none", !has("utility", "broadband") && !has("missing", "broadband") && !has("stale", "broadband")],
      ["Last update", l.updated, `${days(l.updated, AS_OF)} days before ${AS_OF}`, !has("update")],
    ];
    return `<div class="card"><div class="label">${esc(l.id)} · ${esc(l.name)} · ${esc(l.edo)}</div><div class="small note">${l.type}${l.sqft ? ", " + l.sqft.toLocaleString("en-US") + " sq ft building" : ""} · parcels ${esc(l.parcels.join(", "))}</div>
      <div class="tablewrap" style="margin-top:8px;border:0"><table><tr><th>Field</th><th>Listing says</th><th>Layers say</th><th></th></tr>${rows.map((r) => `<tr><td>${r[0]}</td><td>${esc(r[1])}</td><td class="small">${esc(r[2])}</td><td>${ok(r[3])}</td></tr>`).join("")}</table></div></div>`;
  }
  function render() {
    const P = params(); $("sh-tol-v").textContent = P.tol; $("sh-stale-v").textContent = P.staleM; $("sh-upd-v").textContent = P.updD;
    const edo = $("sh-edo").value, results = {}; LISTINGS.forEach((l) => (results[l.id] = check(l, P)));
    const shown = LISTINGS.filter((l) => edo === "all" || l.edo === edo);
    const all = shown.flatMap((l) => results[l.id]), ready = shown.filter((l) => !results[l.id].some((i) => i.sev === "high")).length;
    $("sh-map").innerHTML = map(results, edo);
    $("sh-map").querySelectorAll("[data-id]").forEach((n) => (n.onclick = () => { sel = n.getAttribute("data-id"); render(); }));
    const byChk = {}; all.forEach((i) => (byChk[i.chk] = (byChk[i.chk] || 0) + 1));
    $("sh-stats").innerHTML = `<div class="grid2"><div class="card"><div class="label">Listings checked</div><div class="stat">${shown.length}</div></div><div class="card"><div class="label">Ready for an RFI</div><div class="stat" style="color:${ready === shown.length ? "var(--good)" : "var(--bad)"}">${ready}<small> / ${shown.length} with no high flag</small></div></div></div>
      <div class="card" style="margin-top:12px"><div class="label">Flags by check</div>${["parcel", "acreage", "flood", "rail", "utility", "missing", "stale", "update"].map((k) => `<div class="row" style="justify-content:space-between"><span>${{ parcel: "parcel ID not found", acreage: "acreage vs parcel", flood: "flood zone", rail: "rail service", utility: "utility vs layer", missing: "missing utility field", stale: "stale utility field", update: "no recent update" }[k]}</span><span class="mono">${byChk[k] || 0}</span></div>`).join("")}
      <div class="row" style="justify-content:space-between;border-top:1px solid var(--line);margin-top:6px;padding-top:6px"><b>Total</b><span class="mono">${all.length} (${all.filter((i) => i.sev === "high").length} high)</span></div></div>
      <div style="margin-top:12px" id="sh-detail">${sel ? detail(LISTINGS.find((l) => l.id === sel), results[sel]) : '<div class="note">Click a site on the map to compare its record with the layers.</div>'}</div>`;
    $("sh-fix").innerHTML = EDOS.filter((e) => edo === "all" || e === edo).map((e) => {
      const ls = LISTINGS.filter((l) => l.edo === e);
      return `<div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><h3>${esc(e)}</h3><span class="small note">${ls.filter((l) => results[l.id].length).length} of ${ls.length} listings need a fix</span></div>
        ${ls.map((l) => { const iss = results[l.id]; return `<div class="case ${iss.some((i) => i.sev === "high") ? "fail" : "pass"}" data-pick="${l.id}" style="cursor:pointer"><div class="meta">${l.id} · ${l.type} · updated ${l.updated}</div><b>${esc(l.name)}</b>${iss.length ? iss.map((i) => `<div class="small" style="margin-top:4px"><span class="pill ${SEV[i.sev]}">${i.sev}</span> ${esc(i.msg)} <span class="note">Fix: ${esc(i.fix)}</span></div>`).join("") : ' <span class="pill good">record agrees with every layer</span>'}</div>`; }).join("")}</div>`;
    }).join("");
    $("sh-fix").querySelectorAll("[data-pick]").forEach((n) => (n.onclick = () => { sel = n.getAttribute("data-pick"); render(); }));
    // RFI screen
    const C = { acres: +$("sh-r-ac").value, rail: $("sh-r-rail").checked, dry: $("sh-r-dry").checked, water: +$("sh-r-w").value, p3: $("sh-r-p3").checked };
    $("sh-r-ac-v").textContent = C.acres;
    const rr = shown.map((l) => ({ l, ...rfi(l, C) }));
    const fake = rr.filter((x) => x.rec && x.lay !== true), missed = rr.filter((x) => !x.rec && x.lay === true);
    $("sh-rfi").innerHTML = `<div class="grid3" style="margin-top:10px"><div class="card"><div class="label">Qualify on the record</div><div class="stat">${rr.filter((x) => x.rec).length}</div></div><div class="card"><div class="label">Still qualify on the layers</div><div class="stat">${rr.filter((x) => x.rec && x.lay === true).length}</div></div><div class="card"><div class="label">Would be dropped when checked</div><div class="stat" style="color:${fake.length ? "var(--bad)" : "var(--good)"}">${fake.length}</div><div class="note">${missed.length} more qualify on the layers but not on the record</div></div></div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Listing</th><th>On the record</th><th>On the layers</th><th>What the layers show</th></tr>${rr.map((x) => `<tr><td>${x.l.id} · ${esc(x.l.name)}</td><td>${x.rec ? '<span class="pill good">qualifies</span>' : '<span class="pill">no</span>'}</td><td>${x.lay === null ? '<span class="pill warn">cannot check</span>' : x.lay ? '<span class="pill good">qualifies</span>' : '<span class="pill">no</span>'}</td><td class="small">${x.rec && x.lay === false ? '<span class="pill bad">dropped</span> ' : !x.rec && x.lay ? '<span class="pill info">missed</span> ' : ""}${esc(x.lay === null ? "parcel ID not found" : x.why.join(", "))}</td></tr>`).join("")}</table></div>`;
    // planted problems self-test
    const found = PLANTED.map(([id, chk, what]) => ({ id, chk, what, hit: results[id].some((i) => i.chk === chk) }));
    const extra = LISTINGS.flatMap((l) => results[l.id].filter((i) => !PLANTED.some(([id, chk]) => id === l.id && chk === i.chk)).map((i) => `${l.id}: ${i.msg}`));
    $("sh-test").innerHTML = `<p class="small">At these settings the checks find <b>${found.filter((x) => x.hit).length} of ${found.length}</b> planted problems and raise <b>${extra.length}</b> other flag${extra.length === 1 ? "" : "s"}.</p>${found.map((x) => `<div class="small"><span class="pill ${x.hit ? "good" : "bad"}">${x.hit ? "found" : "missed"}</span> ${x.id} · ${x.chk}: ${esc(x.what)}</div>`).join("")}${extra.length ? `<div class="small" style="margin-top:6px">Other flags: ${extra.map(esc).join(" · ")}</div>` : ""}`;
    last = { results, shown };
  }
  function csv() {
    const { results, shown } = last; const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [["edo", "listing", "name", "severity", "check", "field", "problem", "fix"].join(",")];
    shown.forEach((l) => results[l.id].forEach((i) => lines.push([l.edo, l.id, l.name, i.sev, i.chk, i.field, i.msg, i.fix].map(q).join(","))));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "sitehunt-fix-list.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("sh-edo").innerHTML = `<option value="all">All three EDOs</option>` + EDOS.map((e) => `<option>${esc(e)}</option>`).join("");
    ["sh-edo", "sh-tol", "sh-stale", "sh-upd", "sh-r-ac", "sh-r-rail", "sh-r-dry", "sh-r-w", "sh-r-p3"].forEach((id) => ($(id).oninput = $(id).onchange = render));
    $("sh-csv").onclick = csv;
    render();
  });
})();
