/* Roof and yield test set (demo). Twelve synthetic roofs and sites, each with a true roof and the older or misread
   view a design version starts from. Traps are planted on purpose: outdated 3D imagery that misses a new dormer, a
   flue or a skylight, a pitch read wrong on a building with two levels, a tree that has grown, a cold-morning string
   voltage, a wrong snow zone and a wrong wind exposure, plus simple roofs that should pass. The right buildable
   layout, yield, strings and bracket spacing come from the true roof through one reference engine: sun position,
   plane-of-array irradiance, per-panel shading, string voltage limits, and Eurocode-style snow and wind loads.
   Each design version is scored on roof geometry error, yield error, invalid layouts and missed structural limits.
   Roofs, addresses, municipalities, equipment, ratings and climate are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const NOW = 2026;
  const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
  const fmt = (x) => Math.round(x).toLocaleString("en-GB");
  const deg = (t) => (t < 0 ? "−" + Math.abs(t) : String(t)) + " °C";

  // ---------- Invented equipment and placeholder rules ----------
  const PANEL = { name: "Kvellum GG-430 (invented datasheet)", w: 1.134, h: 1.762, p: 430, voc: 38.9, vmp: 32.5, isc: 14.0, bVoc: -0.0026, bVmp: -0.0034, gP: -0.0030, noct: 45 };
  const INVS = {
    H8: { name: "Tavrin H8 (invented)", vmax: 600, mpptMin: 120, mpptMax: 550, mppts: 2, imax: 16 },
    H12: { name: "Tavrin H12 (invented)", vmax: 600, mpptMin: 120, mpptMax: 550, mppts: 3, imax: 16 },
  };
  const GAP = 0.02, CLEAR = 0.2, SETBACK = 0.3, T_CELL_HOT = 70, LOSSES = 0.88, ALBEDO = 0.2;
  // Mounting ratings are invented; the load formulas follow EN 1991-1-3 (snow shape coefficient) and EN 1991-1-4 (basic velocity pressure).
  const MOUNT = { name: "RX-40 rail on roof hooks (invented ratings)", fDown: 1.8, fUp: 0.9, rafter: 0.6, maxSpan: 1.8, cp: 1.0, rho: 1.25 };
  // Synthetic Nordic-like climate: share of each hour with clear sun, and mean air temperature, by month.
  const SUN = [0.13, 0.24, 0.37, 0.49, 0.6, 0.63, 0.6, 0.52, 0.4, 0.24, 0.13, 0.09];
  const TAMB = [-4, -4, 0, 5, 11, 15, 18, 16, 11, 6, 1, -2];
  const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MID = [17, 47, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344]; // representative day of each month
  const MON = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  // Simplified placeholders for the proposal numbers.
  const PRICE_KWP = 15500, DEDUCTION = 0.15, KR_KWH = 1.25;

  // ---------- Sun and sky ----------
  function sunPos(lat, n, h) { // n = day of year, h = solar time in hours; azimuth clockwise from north
    const d = 23.44 * Math.sin(D2R * (360 / 365) * (284 + n)), w = 15 * (h - 12);
    const sp = Math.sin(lat * D2R), cp = Math.cos(lat * D2R), sd = Math.sin(d * D2R), cd = Math.cos(d * D2R);
    const el = Math.asin(Math.max(-1, Math.min(1, sp * sd + cp * cd * Math.cos(w * D2R)))) * R2D;
    const az = Math.atan2(Math.sin(w * D2R), Math.cos(w * D2R) * sp - Math.tan(d * D2R) * cp) * R2D + 180;
    return { el, az, decl: d };
  }
  function sky(el, m, n) { // expected hourly irradiance (W/m²) for month m: clear-sky beam (Meinel) mixed with overcast
    const s = Math.sin(el * D2R);
    const am = 1 / (s + 0.50572 * Math.pow(el + 6.07995, -1.6364)); // Kasten and Young air mass
    const i0 = 1361 * (1 + 0.033 * Math.cos((2 * Math.PI * n) / 365));
    const dniC = i0 * Math.pow(0.7, Math.pow(am, 0.678)), dhiC = 0.1 * dniC, ghiC = dniC * s + dhiC, f = SUN[m];
    const dni = f * dniC, dhi = f * dhiC + (1 - f) * 0.3 * ghiC;
    return { dni, dhi, ghi: dni * s + dhi };
  }
  const SAMPLES = {};
  function samples(lat) {
    if (SAMPLES[lat]) return SAMPLES[lat];
    const out = [];
    for (let m = 0; m < 12; m++) for (let h = 0.5; h < 24; h += 1) {
      const sp = sunPos(lat, MID[m], h); if (sp.el <= 0.5) continue;
      out.push({ m, days: MDAYS[m], el: sp.el, az: sp.az, ...sky(sp.el, m, MID[m]) });
    }
    return (SAMPLES[lat] = out);
  }

  // ---------- Roof geometry and layout ----------
  const slopeLen = (sc) => sc.D / Math.cos(sc.pitch * D2R);
  const overlaps = (a, b, pad) => a.u < b.u + b.w + pad && a.u + a.w > b.u - pad && a.v < b.v + b.h + pad && a.v + a.h > b.v - pad;
  function layout(sc, setback) {
    const Ls = slopeLen(sc), pw = PANEL.w, ph = PANEL.h;
    const cols = Math.max(0, Math.floor((sc.W - 2 * setback + GAP) / (pw + GAP))), rows = Math.max(0, Math.floor((Ls - 2 * setback + GAP) / (ph + GAP)));
    const u0 = (sc.W - (cols * pw + (cols - 1) * GAP)) / 2, v0 = (Ls - (rows * ph + (rows - 1) * GAP)) / 2; // grid centred on the face
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const p = { id: `r${r + 1}c${c + 1}`, u: u0 + c * (pw + GAP), v: v0 + r * (ph + GAP), w: pw, h: ph };
      if (!sc.obs.some((o) => overlaps(p, o, CLEAR))) out.push(p);
    }
    return { panels: out, rows, cols, Ls };
  }
  // ---------- Strings ----------
  function strLimits(tmin) {
    const vocCold = PANEL.voc * (1 + PANEL.bVoc * (tmin - 25)), vmpCold = PANEL.vmp * (1 + PANEL.bVmp * (tmin - 25)), vmpHot = PANEL.vmp * (1 + PANEL.bVmp * (T_CELL_HOT - 25));
    return { vocCold, vmpCold, vmpHot };
  }
  function stringPlan(N, tmin, inv) {
    const L = strLimits(tmin);
    const nmax = Math.min(Math.floor(inv.vmax / L.vocCold), Math.floor(inv.mpptMax / L.vmpCold)), nmin = Math.ceil(inv.mpptMin / L.vmpHot);
    const use = Math.min(N, nmax * inv.mppts);
    let k = Math.max(1, Math.ceil(use / nmax)); if (k === 1 && inv.mppts >= 2 && use >= 2 * nmin) k = 2; // split over two MPPT inputs when both strings stay long enough
    const strings = Array.from({ length: k }, (_, i) => Math.floor(use / k) + (i < use % k ? 1 : 0));
    return { strings, nmax, nmin, use, dropped: N - use, ...L };
  }
  function stringCheck(strings, tmin, inv) {
    const L = strLimits(tmin), errs = [];
    if (strings.length > inv.mppts) errs.push(`${strings.length} strings on ${inv.mppts} MPPT inputs`);
    strings.forEach((n, i) => {
      if (n * L.vocCold > inv.vmax) errs.push(`string ${i + 1}: ${n} × ${r2(L.vocCold)} V = ${r1(n * L.vocCold)} V at ${deg(tmin)}, above ${inv.vmax} V`);
      if (n * L.vmpHot < inv.mpptMin) errs.push(`string ${i + 1}: ${r1(n * L.vmpHot)} V on a hot day, below the ${inv.mpptMin} V MPPT minimum`);
      if (n * L.vmpCold > inv.mpptMax) errs.push(`string ${i + 1}: ${r1(n * L.vmpCold)} V at MPP when cold, above the ${inv.mpptMax} V MPPT maximum`);
    });
    if (PANEL.isc > inv.imax) errs.push("panel short-circuit current above the input limit");
    return errs;
  }
  // ---------- Snow and wind ----------
  function structure(sc, rows) {
    const a = sc.pitch, mu = a <= 30 ? 0.8 : a < 60 ? (0.8 * (60 - a)) / 30 : 0; // EN 1991-1-3 shape coefficient, Ce = Ct = 1
    const s = mu * sc.sk, trib = PANEL.h / 2;
    const aSnow = MOUNT.fDown / (s * Math.cos(a * D2R) * trib);
    const qp = (0.5 * MOUNT.rho * sc.vb * sc.vb * sc.ce) / 1000; // kN/m², exposure factor ce is a simplified placeholder
    const aWind = MOUNT.fUp / (qp * MOUNT.cp * trib);
    const amax = Math.min(aSnow, aWind, MOUNT.maxSpan);
    const spacing = Math.floor(amax / MOUNT.rafter + 1e-9) * MOUNT.rafter;
    return { mu, s, qp, aSnow, aWind, amax, spacing: r2(spacing), governs: aSnow < aWind ? "snow" : "wind" };
  }
  // ---------- Yield with per-panel shading ----------
  function shaders(sc) { // objects that can cast a shadow, in world coordinates (east, north, top height)
    const f = [Math.sin(sc.az * D2R), Math.cos(sc.az * D2R)], e = [-Math.cos(sc.az * D2R), Math.sin(sc.az * D2R)], cp = Math.cos(sc.pitch * D2R), sp = Math.sin(sc.pitch * D2R);
    const world = (u, v) => [u * e[0] - v * cp * f[0], u * e[1] - v * cp * f[1], sc.eaveH + v * sp];
    const objs = sc.obs.filter((o) => o.hgt > 0.3).map((o) => { const c = world(o.u + o.w / 2, o.v + o.h / 2); return { x: c[0], y: c[1], top: c[2] + o.hgt, r: Math.max(o.w, o.h) / 2, id: o.id }; })
      .concat(sc.trees.map((t) => ({ x: t.x, y: t.y, top: t.H, r: t.r, id: t.id })));
    return { objs, world };
  }
  function yieldOf(sc, panels) {
    const S = samples(sc.lat), { objs, world } = shaders(sc), cp = Math.cos(sc.pitch * D2R), sp = Math.sin(sc.pitch * D2R);
    const per = [], monthly = Array(12).fill(0); let total = 0, unshaded = 0;
    for (const p of panels) {
      const P = world(p.u + p.w / 2, p.v + p.h / 2);
      const geo = objs.map((o) => { const dx = o.x - P[0], dy = o.y - P[1], d = Math.hypot(dx, dy); return { az: (Math.atan2(dx, dy) * R2D + 360) % 360, half: Math.atan(o.r / Math.max(d, 0.1)) * R2D, top: Math.atan((o.top - P[2]) / Math.max(d, 0.1)) * R2D }; });
      let e = 0, e0 = 0;
      for (const s of S) {
        const cosT = Math.sin(s.el * D2R) * cp + Math.cos(s.el * D2R) * sp * Math.cos((s.az - sc.az) * D2R);
        const blocked = geo.some((g) => { const da = Math.abs(((s.az - g.az + 540) % 360) - 180); return da < g.half && s.el < g.top; });
        const diff = s.dhi * (1 + cp) / 2 + s.ghi * ALBEDO * (1 - cp) / 2, beam = s.dni * Math.max(0, cosT);
        const kwh = (poa) => { const tc = TAMB[s.m] + (poa * (PANEL.noct - 20)) / 800; return (PANEL.p / 1000) * (poa / 1000) * (1 + PANEL.gP * (tc - 25)) * LOSSES * s.days; };
        const k = kwh(diff + (blocked ? 0 : beam)); e += k; e0 += kwh(diff + beam); monthly[s.m] += k;
      }
      per.push(e); total += e; unshaded += e0;
    }
    return { total, per, monthly, shadeLoss: unshaded ? 1 - total / unshaded : 0, kwp: (panels.length * PANEL.p) / 1000 };
  }
  const yr = (x) => (isFinite(x) ? r1(x) + " yr" : "no yield");
  const payback = (kwp, kwh) => (kwh > 0 ? (kwp * PRICE_KWP * (1 - DEDUCTION)) / (kwh * KR_KWH) : Infinity);

  // ---------- The test set: twelve invented roofs ----------
  // obs.seen: "yes" (in the 3D imagery), "photo" (missing from the 3D mesh, visible on the newest aerial photo), "none" (only a new 3D model shows it)
  const T = (x, y, r, H, Himg) => ({ id: "tree", x, y, r, H, Himg });
  const CASES = [
    { id: "PP-901", tag: "simple, should pass", title: "Detached house, one south face, recent 3D imagery", addr: "Lövbrinken 4, Ulvbrinka", lat: 59.4, az: 180, pitch: 30, W: 10.0, D: 5.72, eaveH: 5.2, obs: [], trees: [], tmin: -18, sk: 2.0, vb: 24, ce: 2.0, inv: "H8", img: { src: "Google 3D", year: 2024 } },
    { id: "PP-902", tag: "outdated imagery", title: "Dormer built after the 3D imagery was captured", addr: "Kvarnstigen 11, Fjärvala", lat: 59.9, az: 175, pitch: 35, W: 11.5, D: 5.32, eaveH: 5.0,
      obs: [{ id: "dormer", kind: "dormer (built 2023)", u: 4.0, v: 1.4, w: 2.6, h: 2.5, hgt: 1.8, seen: "none" }], trees: [], tmin: -16, sk: 2.0, vb: 24, ce: 2.0, inv: "H8", img: { src: "Google 3D", year: 2019 } },
    { id: "PP-903", tag: "new obstruction", title: "Pellet stove flue added after the imagery", addr: "Stenhagsvägen 2, Brantorp", lat: 58.6, az: 200, pitch: 27, W: 9.6, D: 5.88, eaveH: 5.6,
      obs: [{ id: "flue", kind: "flue (added 2023)", u: 5.6, v: 3.1, w: 0.5, h: 0.5, hgt: 1.2, seen: "photo" }], trees: [], tmin: -16, sk: 1.5, vb: 24, ce: 2.0, inv: "H8", img: { src: "Google 3D", year: 2022 } },
    { id: "PP-904", tag: "wrong pitch", title: "Two-level house: pitch read from the garage eave", addr: "Granåsen 7, Tallbrinka", lat: 60.6, az: 185, pitch: 38, W: 8.5, D: 5.2, eaveH: 6.1, obs: [], trees: [], tmin: -22, sk: 2.5, vb: 24, ce: 2.0, inv: "H8", img: { src: "Google 3D", year: 2024, pitch: 24 } },
    { id: "PP-905", tag: "grown tree", title: "Birch south of the house has grown since the imagery", addr: "Björkhagen 15, Ulvbrinka", lat: 59.3, az: 180, pitch: 30, W: 8.5, D: 4.6, eaveH: 4.2, obs: [], trees: [T(-3.0, -6.5, 3.5, 15.0, 9.5)], tmin: -18, sk: 2.0, vb: 24, ce: 2.0, inv: "H8", img: { src: "Google 3D", year: 2022 } },
    { id: "PP-906", tag: "skylight", title: "Flush roof window missing from the 3D mesh", addr: "Ängsvägen 30, Fjärvala", lat: 59.8, az: 190, pitch: 33, W: 9.6, D: 5.54, eaveH: 5.0,
      obs: [{ id: "skylight", kind: "roof window, flush", u: 4.1, v: 2.4, w: 0.78, h: 1.18, hgt: 0.1, seen: "photo" }], trees: [], tmin: -18, sk: 2.0, vb: 24, ce: 2.0, inv: "H8", img: { src: "Google 3D", year: 2025 } },
    { id: "PP-907", tag: "cold-weather strings", title: "Northern site, 28 panels: strings on a −32 °C morning", addr: "Myrlidvägen 3, Norrkälva", lat: 65.6, az: 180, pitch: 30, W: 17.5, D: 4.6, eaveH: 5.0, obs: [], trees: [], tmin: -32, sk: 2.5, vb: 24, ce: 2.0, inv: "H12", img: { src: "Google 3D", year: 2024 } },
    { id: "PP-908", tag: "wrong snow zone", title: "Municipality on a snow zone border", addr: "Bäckvägen 9, Hällvreta", lat: 61.2, az: 180, pitch: 25, W: 9.6, D: 4.4, eaveH: 4.8, obs: [], trees: [], tmin: -24, sk: 3.0, vb: 24, ce: 2.0, inv: "H8", img: { src: "Google 3D", year: 2024, skPost: 1.5 } },
    { id: "PP-909", tag: "wrong wind zone", title: "Exposed coastal plot, open sea to the west", addr: "Skärvägen 1, Saltholma", lat: 57.4, az: 190, pitch: 22, W: 9.6, D: 4.4, eaveH: 5.0, obs: [], trees: [], tmin: -14, sk: 1.5, vb: 26, ce: 2.6, inv: "H8", img: { src: "Google 3D", year: 2024 } },
    { id: "PP-910", tag: "simple, should pass", title: "East-facing face, nothing in the way", addr: "Hasselgränd 6, Brantorp", lat: 57.7, az: 95, pitch: 27, W: 8.1, D: 4.46, eaveH: 5.0, obs: [], trees: [], tmin: -16, sk: 1.5, vb: 24, ce: 2.0, inv: "H8", img: { src: "Google 3D", year: 2025 } },
    { id: "PP-911", tag: "simple, should pass", title: "Farm building in the north, 26 panels near the voltage limit", addr: "Gårdsvägen 21, Norrkälva", lat: 64.8, az: 175, pitch: 28, W: 16.3, D: 4.6, eaveH: 4.5, obs: [], trees: [], tmin: -28, sk: 3.0, vb: 24, ce: 2.0, inv: "H8", img: { src: "drone model", year: 2026 } },
    { id: "PP-912", tag: "simple, should pass", title: "Steep roof with chimney and vent, drone model", addr: "Prästgårdsvägen 5, Hällvreta", lat: 60.9, az: 170, pitch: 40, W: 10.8, D: 4.3, eaveH: 5.5,
      obs: [{ id: "chimney", kind: "chimney", u: 7.6, v: 3.6, w: 0.6, h: 0.6, hgt: 1.0, seen: "yes" }, { id: "vent", kind: "vent pipe", u: 2.2, v: 3.9, w: 0.15, h: 0.15, hgt: 0.5, seen: "yes" }], trees: [], tmin: -24, sk: 2.5, vb: 24, ce: 2.0, inv: "H8", img: { src: "drone model", year: 2026 } },
  ];
  CASES.forEach((c) => { c.img.skPost = c.img.skPost || c.sk; });

  // ---------- Design versions ----------
  const OPTS = [
    { k: "drone", label: "Re-model roofs whose 3D imagery is more than 5 years old (drone)" },
    { k: "levelPitch", label: "Read pitch per roof level, not from the lowest eave" },
    { k: "photo", label: "Find flush windows and flues on the newest aerial photo" },
    { k: "grow", label: "Grow trees by imagery age (0.5 m a year, placeholder)" },
    { k: "tminSite", label: "Design minimum temperature per site (not a fixed −10 °C)" },
    { k: "snowMuni", label: "Snow zone by municipality boundary (not postcode prefix)" },
    { k: "terrain", label: "Wind exposure from distance to open water" },
  ];
  const VERSIONS = {
    "v1.0": { drone: false, levelPitch: false, photo: false, grow: false, tminSite: false, snowMuni: false, terrain: false, setback: 0.3 },
    "v2.0": { drone: false, levelPitch: false, photo: true, grow: false, tminSite: true, snowMuni: true, terrain: false, setback: 0.5 },
  };
  function perceive(c, o) { // what a version believes about the roof and site
    const age = NOW - c.img.year, remodel = o.drone && age > 5;
    const sc = JSON.parse(JSON.stringify(c));
    if (!remodel) {
      if (c.img.pitch != null && !o.levelPitch) sc.pitch = c.img.pitch;
      sc.obs = c.obs.filter((ob) => ob.seen === "yes" || (ob.seen === "photo" && o.photo));
      sc.trees = c.trees.map((t) => ({ ...t, H: Math.min(t.H, t.Himg + (o.grow ? 0.5 * age : 0)) }));
    }
    sc.tmin = o.tminSite ? c.tmin : -10;
    sc.sk = o.snowMuni ? c.sk : c.img.skPost;
    sc.ce = o.terrain ? c.ce : 2.0;
    return { sc, remodel };
  }
  function design(sc, setback) {
    const L = layout(sc, setback), inv = INVS[sc.inv], sp = stringPlan(L.panels.length, sc.tmin, inv);
    const panels = L.panels.slice(0, sp.use); // panels beyond what the inverter can take are left off
    const st = structure(sc, L.rows), y = yieldOf(sc, panels);
    return { panels, layout: L, strings: sp, struct: st, yield: y };
  }
  const GOLD = {};
  function gold(c) { return GOLD[c.id] || (GOLD[c.id] = design(c, SETBACK)); }
  function evaluate(c, o) {
    const g = gold(c), { sc, remodel } = perceive(c, o), d = design(sc, o.setback), LsT = slopeLen(c), LsV = slopeLen(sc);
    const missed = c.obs.filter((ob) => !sc.obs.some((x) => x.id === ob.id)).map((ob) => ob.kind);
    const bad = d.panels.filter((p) => c.obs.some((ob) => overlaps(p, ob, CLEAR)) || p.u < SETBACK - 1e-6 || p.u + p.w > c.W - SETBACK + 1e-6 || p.v < SETBACK - 1e-6 || p.v + p.h > LsT - SETBACK + 1e-6);
    const strErr = stringCheck(d.strings.strings, c.tmin, INVS[c.inv]);
    const trueSt = structure(c, g.layout.rows), structMiss = d.struct.spacing > trueSt.amax + 1e-9;
    const good = d.panels.filter((p) => !bad.includes(p)), actual = yieldOf(c, good);
    const pitchErr = Math.abs(sc.pitch - c.pitch), areaErr = (LsV - LsT) / LsT, yErr = (d.yield.total - g.yield.total) / g.yield.total;
    const reasons = [];
    if (pitchErr > 2) reasons.push(`pitch ${sc.pitch}° vs ${c.pitch}°`);
    if (missed.length) reasons.push("missed " + missed.join(", "));
    if (Math.abs(yErr) > 0.05) reasons.push(`yield ${yErr > 0 ? "+" : ""}${r1(yErr * 100)}%`);
    if (bad.length) reasons.push(`${bad.length} panel${bad.length > 1 ? "s" : ""} not buildable`);
    if (strErr.length) reasons.push("string voltage out of range");
    if (structMiss) reasons.push(`brackets every ${d.struct.spacing} m, limit ${r2(trueSt.amax)} m`);
    return { c, g, sc, d, remodel, missed, bad, strErr, trueSt, structMiss, actual, pitchErr, areaErr, yErr, invalid: bad.length > 0 || strErr.length > 0, pass: !reasons.length, reasons };
  }
  // The rule behind each case's right answer, with the numbers the engine computes.
  function rule(c) {
    const g = gold(c), st = structure(c, g.layout.rows), L = strLimits(c.tmin), inv = INVS[c.inv];
    const base = `True roof: ${c.pitch}° pitch, ${r2(slopeLen(c))} m slope length, ${g.panels.length} panels (${r2(g.yield.kwp)} kWp), ${fmt(g.yield.total)} kWh a year, strings ${g.strings.strings.join(" + ")}, brackets every ${st.spacing} m (${st.governs} governs).`;
    const extra = {
      "PP-901": () => `Nothing planted: a ${SETBACK} m edge setback leaves room for ${g.layout.rows} rows of ${g.layout.cols}. A version should match this within 2° pitch and 5% yield.`,
      "PP-902": () => `The ${c.img.year} imagery predates the dormer. Panels need ${CLEAR} m clearance from it; only a new 3D model of the roof shows the changed faces.`,
      "PP-903": () => `The flue (1.2 m above the roof) removes panels around it and shades its neighbours: shading loss on the true roof is ${r1(g.yield.shadeLoss * 100)}%.`,
      "PP-904": () => `The lower garage eave made the roof read as ${c.img.pitch}°. At ${c.pitch}° the same ${c.D} m plan depth is ${r2(slopeLen(c))} m of slope, room for ${g.layout.rows} rows, not ${layout({ ...c, pitch: c.img.pitch }, SETBACK).rows}.`,
      "PP-905": () => `The birch was ${c.trees[0].Himg} m in the ${c.img.year} imagery and is ${c.trees[0].H} m now. Shading loss on the true site is ${r1(g.yield.shadeLoss * 100)}%.`,
      "PP-906": () => `A flush roof window has no height in the 3D mesh. Panels need ${CLEAR} m clearance around it, which removes the panels that would cover it.`,
      "PP-907": () => `At ${deg(c.tmin)} each panel's Voc rises to ${r2(L.vocCold)} V, so 14 in series reach ${r1(14 * L.vocCold)} V, above the ${inv.vmax} V input limit. At most ${g.strings.nmax} per string: ${g.strings.strings.join(" + ")} on the ${inv.mppts} MPPT inputs.`,
      "PP-908": () => `Postcode lookup gives ${c.img.skPost} kN/m², the municipality is in the ${c.sk} kN/m² zone (placeholder values). Roof snow load is ${r2(st.mu)} × ${c.sk} = ${r2(st.s)} kN/m², which limits hooks to ${r2(st.aSnow)} m apart.`,
      "PP-909": () => `Basic wind ${c.vb} m/s with exposure factor ${c.ce} for open water (placeholder) gives ${r2(st.qp)} kN/m² peak pressure, which limits hooks to ${r2(st.aWind)} m apart. With the inland default of 2.0 the limit would look like ${r2(structure({ ...c, ce: 2.0 }, 0).aWind)} m.`,
      "PP-910": () => `Nothing planted: an east face loses yield to orientation (${fmt(g.yield.total / g.yield.kwp)} kWh per kWp), which is correct, not an error.`,
      "PP-911": () => `Nothing planted: at ${deg(c.tmin)} 13 panels reach ${r1(13 * L.vocCold)} V, inside the ${inv.vmax} V limit, so ${g.strings.strings.join(" + ")} is right. A version should not flag it.`,
      "PP-912": () => `Nothing planted: the chimney and vent are in the drone model; pitch ${c.pitch}° lowers the snow shape coefficient to ${r2(st.mu)}.`,
    };
    return base + " " + extra[c.id]();
  }

  // ---------- Rendering ----------
  let current = "v1.0", own = { ...VERSIONS["v2.0"] }, sel = 0;
  const $ = (id) => document.getElementById(id);
  const opts = () => (current === "own" ? own : VERSIONS[current]);
  function roofSvg(e) {
    const c = e.c, LsT = slopeLen(c), LsV = slopeLen(e.sc), S = Math.min(34, 460 / c.W), Wpx = c.W * S, Hpx = Math.max(LsT, LsV) * S, pad = 16;
    const Y = (v) => pad + Hpx - v * S, X = (u) => pad + u * S;
    const maxY = Math.max(...e.d.yield.per, 1), minY = Math.min(...e.d.yield.per, maxY);
    let s = `<svg viewBox="0 0 ${Wpx + 2 * pad} ${Hpx + 2 * pad + 14}" style="width:100%;height:auto" role="img" aria-label="Roof face ${esc(c.id)}">`;
    s += `<rect x="${X(0)}" y="${Y(LsT)}" width="${Wpx}" height="${LsT * S}" fill="#eceae3" stroke="#9a978d"/>`;
    if (Math.abs(LsV - LsT) > 0.05) s += `<line x1="${X(0)}" x2="${X(c.W)}" y1="${Y(LsV)}" y2="${Y(LsV)}" stroke="#b3261e" stroke-dasharray="5 4"/><text x="${X(0) + 4}" y="${Y(LsV) - 4}" font-size="11" fill="#b3261e">ridge as this version reads it</text>`;
    for (const ob of c.obs) { const m = e.missed.includes(ob.kind); s += `<rect x="${X(ob.u)}" y="${Y(ob.v + ob.h)}" width="${ob.w * S}" height="${ob.h * S}" fill="${ob.kind.includes("window") ? "#9cc3e6" : "#55585f"}" stroke="${m ? "#b3261e" : "none"}" stroke-width="3"/>`; }
    for (const p of e.g.panels) s += `<rect x="${X(p.u) + 1}" y="${Y(p.v + p.h) + 1}" width="${p.w * S - 2}" height="${p.h * S - 2}" fill="none" stroke="#1f7a4d" stroke-dasharray="3 3"/>`;
    e.d.panels.forEach((p, i) => { const bad = e.bad.includes(p), op = 0.3 + 0.55 * (maxY > minY ? (e.d.yield.per[i] - minY) / (maxY - minY) : 1);
      s += `<rect x="${X(p.u) + 3}" y="${Y(p.v + p.h) + 3}" width="${p.w * S - 6}" height="${p.h * S - 6}" fill="${bad ? "#b3261e" : "#2f5bea"}" fill-opacity="${bad ? 0.8 : r2(op)}"><title>${p.id}: ${fmt(e.d.yield.per[i])} kWh/yr as this version computes it${bad ? " · not buildable" : ""}</title></rect>`; });
    s += `<text x="${X(0)}" y="${Hpx + 2 * pad + 10}" font-size="11" fill="#5d6170">eave · ${r2(c.W)} m wide · true slope ${r2(LsT)} m</text></svg>`;
    return s;
  }
  function monthSvg(e) {
    const a = e.g.yield.monthly, b = e.d.yield.monthly, mx = Math.max(...a, ...b, 1), W = 420, H = 120, bw = W / 12;
    let s = `<svg viewBox="0 0 ${W} ${H + 18}" style="width:100%;height:auto" role="img" aria-label="Monthly yield">`;
    for (let m = 0; m < 12; m++) {
      const ha = (a[m] / mx) * H, hb = (b[m] / mx) * H;
      s += `<rect x="${m * bw + 3}" y="${H - ha}" width="${bw / 2 - 3}" height="${ha}" fill="#1f7a4d"><title>${MON[m]} right answer ${fmt(a[m])} kWh</title></rect><rect x="${m * bw + bw / 2}" y="${H - hb}" width="${bw / 2 - 3}" height="${hb}" fill="#2f5bea"><title>${MON[m]} this version ${fmt(b[m])} kWh</title></rect><text x="${m * bw + bw / 2}" y="${H + 14}" font-size="10" text-anchor="middle" fill="#5d6170">${MON[m]}</text>`;
    }
    return s + "</svg>";
  }
  function render() {
    const o = opts(), E = CASES.map((c) => evaluate(c, o)), n = E.length;
    $("pnp-tabs").innerHTML = ["v1.0", "v2.0", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${k === "own" ? "Your version" : "Design " + k}</button>`).join("");
    $("pnp-opts").innerHTML = `<div class="label">What this version does ${current === "own" ? "(change it)" : "(pick ‘Your version’ to change it)"}</div>` +
      OPTS.map((x) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${x.k}" ${o[x.k] ? "checked" : ""} ${current === "own" ? "" : "disabled"}> ${esc(x.label)}</label>`).join("") +
      `<label class="small" style="display:block;margin:6px 0 0">Edge setback <select data-o="setback" style="width:auto;display:inline-block" ${current === "own" ? "" : "disabled"}>${[0.3, 0.4, 0.5].map((v) => `<option value="${v}" ${o.setback === v ? "selected" : ""}>${v} m</option>`).join("")}</select> <span class="note">(the true rule here is ${SETBACK} m, a simplified placeholder)</span></label>`;
    const pass = E.filter((e) => e.pass).length, inval = E.filter((e) => e.invalid).length, sm = E.filter((e) => e.structMiss).length;
    const mye = E.reduce((s, e) => s + Math.abs(e.yErr), 0) / n, mpe = E.reduce((s, e) => s + e.pitchErr, 0) / n, mo = E.reduce((s, e) => s + e.missed.length, 0);
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    $("pnp-stats").innerHTML = card("Cases fully right", `${pass}/${n}`, "geometry, yield, layout and structure all within limits", pass < n) +
      card("Invalid layouts", inval, "panels on an obstacle, or strings outside the inverter window", inval > 0) +
      card("Missed structural limits", sm, "hook spacing wider than the true snow or wind load allows", sm > 0) +
      card("Mean yield error", `${r1(mye * 100)}%`, "claimed yearly kWh vs the right buildable layout", mye > 0.05) +
      card("Mean pitch error", `${r1(mpe)}°`, "pitch the version designs on vs the true roof", mpe > 2) +
      card("Obstacles missed", mo, "dormers, flues and windows the version did not see", mo > 0);
    $("pnp-table").innerHTML = `<tr><th>Case</th><th>Trap</th><th>Pitch</th><th>Panels</th><th>Yield kWh/yr</th><th>Strings</th><th>Hooks</th><th>Result</th></tr>` + E.map((e, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${e.c.id}</b><div class="small note">${esc(e.c.title)}</div></td><td class="small">${esc(e.c.tag)}</td>
      <td class="mono">${e.sc.pitch}°${e.pitchErr > 2 ? ` <span class="pill bad">${e.c.pitch}°</span>` : ""}</td>
      <td class="mono">${e.d.panels.length}${e.d.panels.length !== e.g.panels.length ? ` <span class="note">/ ${e.g.panels.length}</span>` : ""}${e.bad.length ? ` <span class="pill bad">${e.bad.length} bad</span>` : ""}</td>
      <td class="mono">${fmt(e.d.yield.total)} <span class="${Math.abs(e.yErr) > 0.05 ? "pill bad" : "note"}">${e.yErr >= 0 ? "+" : ""}${r1(e.yErr * 100)}%</span></td>
      <td class="mono small">${e.d.strings.strings.join("+")}${e.strErr.length ? ' <span class="pill bad">over</span>' : ""}</td>
      <td class="mono small">${e.d.struct.spacing} m${e.structMiss ? ' <span class="pill bad">too wide</span>' : ""}</td>
      <td>${e.pass ? '<span class="pill good">pass</span>' : `<span class="pill bad">fail</span><div class="small note">${esc(e.reasons.join("; "))}</div>`}</td></tr>`).join("");
    const tags = {}; E.forEach((e) => { const t = (tags[e.c.tag] = tags[e.c.tag] || { n: 0, ok: 0 }); t.n++; if (e.pass) t.ok++; });
    $("pnp-traps").innerHTML = `<tr><th>Trap</th><th>Passed</th></tr>` + Object.entries(tags).map(([t, v]) => `<tr><td>${esc(t)}</td><td class="mono">${v.ok}/${v.n} ${v.ok === v.n ? '<span class="pill good">ok</span>' : '<span class="pill bad">miss</span>'}</td></tr>`).join("");
    const e = E[sel], c = e.c, inv = INVS[c.inv], pbV = payback(e.d.yield.kwp, e.d.yield.total), pbA = payback(e.d.yield.kwp, e.actual.total), pbG = payback(e.g.yield.kwp, e.g.yield.total);
    $("pnp-roof").innerHTML = `<div class="label">${c.id} · ${esc(c.addr)} (invented)</div><div class="small note" style="margin-bottom:6px">${esc(c.img.src)} from ${c.img.year}${e.remodel ? ", re-modelled by drone for this version" : ""} · facing ${c.az}° · latitude ${c.lat}°</div>${roofSvg(e)}
      <div class="small note" style="margin-top:6px"><span style="color:#2f5bea">■</span> this version's panels (darker = more kWh) · <span style="color:#b3261e">■</span> not buildable · <span style="color:#1f7a4d">▭</span> right layout · <span style="color:#55585f">■</span> obstacle${e.missed.length ? " (red edge = missed)" : ""}</div>
      ${c.trees.length ? `<div class="small" style="margin-top:6px">Tree ${Math.round(Math.hypot(c.trees[0].x, c.trees[0].y))} m from the eave, south-south-west: ${c.trees[0].H} m now, ${r1(e.sc.trees[0].H)} m as this version sees it.</div>` : ""}`;
    $("pnp-detail").innerHTML = `<div class="label">Checks for ${c.id}</div>
      <table><tr><th></th><th>Right answer</th><th>This version</th></tr>
      <tr><td>Pitch · slope length</td><td class="mono">${c.pitch}° · ${r2(slopeLen(c))} m</td><td class="mono">${e.sc.pitch}° · ${r2(slopeLen(e.sc))} m <span class="note">(${e.areaErr >= 0 ? "+" : ""}${r1(e.areaErr * 100)}% area)</span></td></tr>
      <tr><td>Panels · kWp</td><td class="mono">${e.g.panels.length} · ${r2(e.g.yield.kwp)}</td><td class="mono">${e.d.panels.length} · ${r2(e.d.yield.kwp)}</td></tr>
      <tr><td>Yield per year</td><td class="mono">${fmt(e.g.yield.total)} kWh</td><td class="mono">${fmt(e.d.yield.total)} kWh claimed<br><span class="note">its buildable panels on the true roof: ${fmt(e.actual.total)} kWh</span></td></tr>
      <tr><td>Shading loss</td><td class="mono">${r1(e.g.yield.shadeLoss * 100)}%</td><td class="mono">${r1(e.d.yield.shadeLoss * 100)}%</td></tr>
      <tr><td>Strings (${esc(inv.name)})</td><td class="mono">${e.g.strings.strings.join(" + ")} at ${deg(c.tmin)}</td><td class="mono">${e.d.strings.strings.join(" + ")} at ${deg(e.sc.tmin)}${e.strErr.map((x) => `<div class="small" style="color:var(--bad)">${esc(x)}</div>`).join("")}</td></tr>
      <tr><td>Snow · wind</td><td class="mono">${c.sk} kN/m² · ${c.vb} m/s, ce ${c.ce}</td><td class="mono">${e.sc.sk} kN/m² · ${e.sc.vb} m/s, ce ${e.sc.ce}</td></tr>
      <tr><td>Hook spacing</td><td class="mono">≤ ${r2(e.trueSt.amax)} m → ${e.trueSt.spacing} m</td><td class="mono">${e.d.struct.spacing} m ${e.structMiss ? '<span class="pill bad">too wide</span>' : '<span class="pill good">ok</span>'}</td></tr>
      <tr><td>Simple payback</td><td class="mono">${yr(pbG)}</td><td class="mono">${yr(pbV)} promised · ${yr(pbA)} real</td></tr></table>
      <div class="label" style="margin-top:12px">Monthly kWh: right answer (green) vs this version (blue)</div>${monthSvg(e)}
      <div class="small" style="margin-top:8px"><b>Rule behind the right answer.</b> ${esc(rule(c))}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("pnp-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("pnp-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; if (k === "setback") { const v = +ev.target.value; if (v > 0) own.setback = v; } else own[k] = ev.target.checked; render(); };
    $("pnp-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
