/* Construction site sensor test set (demo). Eighteen synthetic sensor-days from three invented building sites: two
   summer sites the alert rules were tuned on and one winter site they were not. Each series is one sensor unit over
   a 06:00 to 18:00 working day at 5-minute resolution: humidity, temperature, dust, noise, carbon monoxide, barometric
   pressure and battery, plus the median humidity of the other units on its registered floor. Traps are planted on
   purpose: a sensor next to fresh concrete, a single dusty cut, a truck idling by the door, a sensor moved between
   floors without being updated, low batteries that freeze the readings, winter fog, propane heaters and cold, and
   normal days. True events are derived from the true environment at the floor where the unit really is, using
   time-weighted criteria, plus the sensor faults themselves; each carries its cause. Alert versions run on what the
   sensor reported and are scored on real events caught, false alarms and per site. Real formulas: time-weighted
   averages, the 8-hour noise exposure level LEX,8h, and the hydrostatic pressure drop with height. Every limit is a
   simplified placeholder, not a value from Arbetsmiljöverket's regulations (AFS). By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / Math.sqrt(0.5); };
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
  const N = 144, DT = 5;                                   // 5-minute samples from 06:00 to 18:00
  const clock = (i) => { const m = 360 + i * DT; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const win = (a, b) => (i) => i >= a && i < b;            // sample window
  const at = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return (h * 60 + m - 360) / DT; };

  // ---------- Placeholder criteria (simplified, not AFS values) ----------
  const LIM = { dust15: 5, dustTwa: 2, co15: 100, coTwa: 20, lex: 85, rh: 80, rhHours: 4 };
  const FLOOR_H = 3.0, G = 9.81, RD = 287.05;              // m per storey, m/s², J/(kg·K) for dry air

  // Time-weighted average over an 8-hour reference period (480 min), from 5-minute values; s up to sample i.
  const twa = (xs, i) => xs.slice(0, i + 1).reduce((s, v) => s + v * DT, 0) / 480;
  const mean15 = (xs, i) => (xs[i] + xs[Math.max(0, i - 1)] + xs[Math.max(0, i - 2)]) / 3;
  // LEX,8h = 10·log10( (1/480) Σ t_i · 10^(L_i/10) ), t_i in minutes, L_i the 5-minute Leq in dB(A).
  const lex = (xs, i) => 10 * Math.log10(xs.slice(0, i + 1).reduce((s, v) => s + DT * 10 ** (v / 10), 0) / 480);
  // Hydrostatic pressure drop per metre for indoor air at temperature T (°C) and pressure p (hPa): ρg = p/(R·T)·g.
  const dpPerM = (p, T) => ((p * 100) / (RD * (T + 273.15))) * G / 100; // hPa per metre

  const SITES = {
    "K-901": { name: "Site K-901", season: "summer", what: "residential block, 6 storeys, frame and fit-out", T: 21, RH: 58, out: 19, tuned: true },
    "K-902": { name: "Site K-902", season: "summer", what: "office building, 7 storeys, fit-out", T: 22, RH: 60, out: 22, tuned: true },
    "K-903": { name: "Site K-903", season: "winter", what: "school extension, 5 storeys, heated and tented", T: 11, RH: 36, out: -12, tuned: false },
  };
  // Scenario: env(i) modifies the true environment at the floor where the unit actually is; art(i, v) adds sensor artefacts.
  const S = (site, id, floor, tag, title, extra) => Object.assign({ site, id, floor, real: floor, tag, title, env: () => ({}), art: null, batt: [92, 88] }, extra);
  const SERIES = [
    S("K-901", "U-9011", 1, "normal day", "Ground floor, framing and deliveries"),
    S("K-901", "U-9012", 2, "sensor next to fresh concrete", "Floor 2, slab poured beside the unit at 09:00", { art: (i, v) => (i >= at("09:00") ? { RH: Math.min(99, v.RH + 32 * Math.min(1, (i - at("09:00")) / 6)) } : {}), note: "Site diary: slab section 2B poured 09:00, unit mounted 0.5 m from the formwork" }),
    S("K-901", "U-9013", 3, "single dusty cut", "Floor 3, one disc-cutter cut at 10:20", { env: (i) => (i === at("10:20") ? { dust: 6.2 } : {}) }),
    S("K-901", "U-9014", 3, "real dust event", "Floor 3, dry grinding without extraction 13:00 to 16:30", { env: (i) => (win(at("13:00"), at("16:30"))(i) ? { dust: 4.8 } : {}) }),
    S("K-901", "U-9015", 1, "truck idling by the door", "Ground floor door, delivery truck idling at 07:10", { env: (i) => (i === at("07:10") ? { CO: 68 } : i === at("07:15") ? { CO: 44 } : {}) }),
    S("K-901", "U-9016", 4, "real noise event", "Floor 4, breaking out a wall with hammers 09:00 to 13:00", { env: (i) => (win(at("09:00"), at("13:00"))(i) ? { noise: 92 } : {}) }),
    S("K-902", "U-9021", 2, "normal day", "Floor 2, partition walls"),
    S("K-902", "U-9022", 2, "sensor moved between floors", "Registered on floor 2, carried to floor 5 yesterday; sanding there from 08:00", { real: 5, env: (i) => (win(at("08:00"), at("11:30"))(i) ? { dust: 5.4 } : {}), note: "Unit carried up with the plasterers' kit; the app still lists it on floor 2" }),
    S("K-902", "U-9023", 3, "low battery", "Floor 3, battery runs down; cutting all afternoon", { batt: [19, 4], env: (i) => (win(at("13:00"), at("17:00"))(i) ? { noise: 91 } : {}) }),
    S("K-902", "U-9024", 1, "real CO event", "Stairwell, petrol cut-off saw used indoors at 14:00", { env: (i) => (win(at("14:00"), at("15:20"))(i) ? { CO: Math.min(135, 20 + 15 * (i - at("14:00"))) } : {}) }),
    S("K-902", "U-9025", 3, "short loud burst", "Floor 3, ten minutes of anchor drilling into concrete at 11:00", { env: (i) => (win(at("11:00"), at("11:10"))(i) ? { noise: 100 } : {}) }),
    S("K-902", "U-9026", 4, "real humidity event", "Floor 4, rain through the open roof, wet insulation from 10:00", { env: (i) => (win(at("10:00"), at("16:00"))(i) ? { RH: 88 } : {}), floorWide: true }),
    S("K-903", "U-9031", 1, "winter fog at the door", "Loading bay, door open in freezing fog 06:30 to 07:30", { env: (i) => (win(at("06:30"), at("07:30"))(i) ? { RH: 96, T: 2 } : {}), fog: true }),
    S("K-903", "U-9032", 2, "real CO event", "Floor 2, propane heaters running all day", { env: (i) => ({ CO: 8 + 22 * Math.min(1, i / 18) }) }),
    S("K-903", "U-9033", 1, "truck idling by the door", "Ground floor door, truck warming up for 25 minutes at 06:40", { env: (i) => (win(at("06:40"), at("07:05"))(i) ? { CO: 60 + 6 * (i - at("06:40")) } : {}) }),
    S("K-903", "U-9034", 3, "low battery in the cold", "Floor 3, unit left in the unheated stairwell overnight", { batt: [31, 2], cold: true }),
    S("K-903", "U-9035", 3, "real humidity event", "Floor 3, heaters off overnight over fresh screed", { env: (i) => (i < at("11:00") ? { RH: i >= at("10:00") ? 81.5 : 83 } : {}), floorWide: true }),
    S("K-903", "U-9036", 4, "normal day", "Floor 4, grinding with on-tool extraction 13:00 to 16:00", { env: (i) => (win(at("13:00"), at("16:00"))(i) ? { dust: 1.2 } : {}) }),
  ];
  const STUCK_BELOW = 15; // the unit repeats its last reading when the battery is under 15 % (invented firmware behaviour)

  // ---------- Generate true environment, sensor readings and true events ----------
  function build(sc, k) {
    const site = SITES[sc.site], r = rng(9001 + k * 131), n = () => gauss(r);
    const truth = { T: [], RH: [], dust: [], noise: [], CO: [] }, seen = { T: [], RH: [], dust: [], noise: [], CO: [], p: [], batt: [], ref: [], pRef: [] };
    let last = null, stuckAt = -1;
    for (let i = 0; i < N; i++) {
      const day = Math.sin((Math.PI * i) / N);
      let v = { T: site.T + 2 * day + 0.2 * n(), RH: site.RH - 4 * day + 1.2 * n(), dust: Math.max(0.05, 0.22 + 0.05 * n()), noise: 74 + 2 * n(), CO: Math.max(0, 1.5 + 0.4 * n()) };
      Object.assign(v, sc.env(i));
      for (const c of Object.keys(truth)) truth[c].push(v[c]);
      // Sensor artefacts on top of the truth
      let s = { ...v };
      if (sc.art) Object.assign(s, sc.art(i, s));
      if (sc.fog && s.RH > 90) s.dust = v.dust * (1 + 1.2 * (s.RH - 85) ** 1.3); // optical dust counters over-read in fog (simplified)
      s.noise += 0.5 * n(); s.dust = Math.max(0, s.dust * (1 + 0.05 * n())); s.RH = Math.min(100, s.RH + 0.5 * n()); s.CO = Math.max(0, s.CO + 0.3 * n());
      const pRef = 1013 - 4 * (i / N) + 0.02 * n(), h = (sc.real - 1) * FLOOR_H;
      s.p = pRef - dpPerM(pRef, site.T) * h + 0.03 * n();
      const u = i / (N - 1), batt = sc.batt[0] + (sc.batt[1] - sc.batt[0]) * (sc.cold ? 1 - (1 - u) ** 4 : u); // cold drains a battery fast
      if (batt < STUCK_BELOW) { if (stuckAt < 0) stuckAt = i; s = { ...last }; } else last = { ...s };
      for (const c of ["T", "RH", "dust", "noise", "CO"]) seen[c].push(+s[c].toFixed(c === "dust" ? 2 : 1));
      seen.p.push(+s.p.toFixed(2)); seen.pRef.push(+pRef.toFixed(2)); seen.batt.push(+batt.toFixed(0));
      // Median RH of the other units on the registered floor: the room there (floor-wide events included), with their own noise.
      seen.ref.push(+((sc.floorWide ? v.RH : site.RH - 4 * day) + 0.8 * n()).toFixed(1));
    }
    // True events from the true environment (criteria above), then the sensor faults
    const ev = [], span = (xs, thr) => { const idx = xs.map((x, i) => (x > thr ? i : -1)).filter((i) => i >= 0); return idx.length ? [idx[0], idx[idx.length - 1]] : null; };
    const m15 = (xs) => Math.max(...xs.map((_, i) => mean15(xs, i)));
    const dTwa = twa(truth.dust, N - 1), d15 = m15(truth.dust), cTwa = twa(truth.CO, N - 1), c15 = m15(truth.CO), L = lex(truth.noise, N - 1);
    if (d15 > LIM.dust15 || dTwa > LIM.dustTwa) ev.push({ type: "dust", w: span(truth.dust, 1), floor: sc.real, metric: `15-min mean max ${f1(d15)} mg/m³, shift TWA ${f2(dTwa)} mg/m³` });
    if (c15 > LIM.co15 || cTwa > LIM.coTwa) ev.push({ type: "CO", w: span(truth.CO, 10), floor: sc.real, metric: `15-min mean max ${Math.round(c15)} ppm, TWA ${f1(cTwa)} ppm` });
    if (L > LIM.lex) ev.push({ type: "noise", w: span(truth.noise, 85), floor: sc.real, metric: `LEX,8h ${f1(L)} dB(A)` });
    let run = 0, best = null;
    truth.RH.forEach((x, i) => { run = x > LIM.rh ? run + 1 : 0; if (run * DT >= LIM.rhHours * 60) best = [i - run + 1, i]; });
    if (best) ev.push({ type: "humidity", w: best, floor: sc.real, metric: `room RH above ${LIM.rh} % for ${((best[1] - best[0] + 1) * DT / 60).toFixed(1)} h` });
    if (stuckAt >= 0) ev.push({ type: "sensor check", w: [stuckAt, N - 1], floor: sc.floor, metric: `readings frozen from ${clock(stuckAt)} (battery under ${STUCK_BELOW} %)` });
    if (sc.real !== sc.floor) ev.push({ type: "sensor check", w: [0, N - 1], floor: sc.floor, metric: `unit is on floor ${sc.real}, registered on floor ${sc.floor}` });
    const stats = { dTwa, d15, cTwa, c15, L, stuckAt };
    return { ...sc, siteObj: site, truth, seen, events: ev, stats, idx: k };
  }
  const ALL = SERIES.map(build);
  const CAUSE = {
    "U-9011": "No events: a normal day.", "U-9012": "No room humidity event: the floor stays near 60 %. The unit reads up to the 90s because it sits half a metre from wet concrete.",
    "U-9013": "No dust event: one 5-minute reading of 6.2 mg/m³ gives a 15-minute mean of about 2.2 and a tiny shift average.", "U-9014": "Dust event: three and a half hours of dry grinding near 4.8 mg/m³ push the shift TWA over the placeholder, though no 15-minute mean passes 5.",
    "U-9015": "No CO event: the truck peak lasts two readings, far under the 15-minute and TWA criteria.", "U-9016": "Noise event: four hours of breaking at about 92 dB(A) give an LEX,8h near 89 dB(A).",
    "U-9021": "No events: a normal day.", "U-9022": "Dust event on floor 5, where the unit really is, and a sensor check because the app lists it on floor 2. An alert routed to floor 2 sends people to the wrong place.",
    "U-9023": "Noise event that the unit never reports (its readings froze before the cutting started) and a sensor check for the frozen readings.", "U-9024": "CO event: the saw in a closed stairwell takes the 15-minute mean over 100 ppm.",
    "U-9025": "No noise event: ten minutes at 100 dB(A) adds up to an LEX,8h of about 84 dB(A).", "U-9026": "Humidity event across floor 4: the unit and the floor median both stay near 88 % for six hours.",
    "U-9031": "No events: the optical dust counter over-reads in fog while the real dust stays near background.", "U-9032": "CO event: heaters hold CO near 30 ppm all day, so the TWA passes 20 ppm without any reading above 35.",
    "U-9033": "No CO event: the warm-up peaks near 84 ppm but the 15-minute mean stays under 100 and the TWA is small.", "U-9034": "Sensor check: cold drains the battery and the readings freeze early in the shift.",
    "U-9035": "Humidity event across floor 3: about 83 % for five hours, never above 85 %.", "U-9036": "No events: grinding with extraction keeps dust near 1.2 mg/m³.",
  };

  // ---------- Alert versions: they see only s.seen ----------
  const VERSIONS = {
    v1: { dust: "instant", gate: false, co: "instant", noise: "instant", rh: "instant", fault: "battery", loc: false },
    v2: { dust: "twa", gate: false, co: "twa", noise: "lex", rh: "floor", fault: "flat", loc: true },
  };
  const NAMES = { v1: "Instant thresholds v1", v2: "Exposure rules v2", own: "Your alert rules" };
  const OPTS = [
    { k: "dust", label: "Dust", sel: [["instant", "any 5-min reading over 3 mg/m³"], ["twa", `15-min mean over ${LIM.dust15} or running TWA over ${LIM.dustTwa} mg/m³`]] },
    { k: "gate", label: "Ignore optical dust readings while the unit reads RH above 90 % (fog over-read)" },
    { k: "co", label: "Carbon monoxide", sel: [["instant", "any reading over 35 ppm"], ["twa", `15-min mean over ${LIM.co15} or running TWA over ${LIM.coTwa} ppm`]] },
    { k: "noise", label: "Noise", sel: [["instant", "any 5-min Leq over 85 dB(A)"], ["lex", `running LEX,8h over ${LIM.lex} dB(A)`]] },
    { k: "rh", label: "Humidity", sel: [["instant", "this unit over 85 % at any reading"], ["floor", `this unit and its floor median over ${LIM.rh} % for ${LIM.rhHours} h`]] },
    { k: "fault", label: "Sensor check", sel: [["battery", "battery under 10 %"], ["flat", "readings unchanged on every channel for 60 min"]] },
    { k: "loc", label: "Compare barometric pressure with the registered floor height (hydrostatic drop ρg per metre)" },
  ];
  function alerts(s, o) {
    const x = s.seen, out = [], first = (fn) => { for (let i = 0; i < N; i++) if (fn(i)) return i; return -1; };
    const add = (type, i, why) => { if (i >= 0) out.push({ type, i, why }); };
    const gate = (i) => o.gate && x.RH[i] > 90;
    if (o.dust === "instant") add("dust", first((i) => !gate(i) && x.dust[i] > 3), "reading over 3 mg/m³");
    else { const d = x.dust.map((v, i) => (gate(i) ? 0 : v)); add("dust", first((i) => mean15(d, i) > LIM.dust15 || twa(d, i) > LIM.dustTwa), "15-min mean or running TWA over the limit"); }
    if (o.co === "instant") add("CO", first((i) => x.CO[i] > 35), "reading over 35 ppm");
    else add("CO", first((i) => mean15(x.CO, i) > LIM.co15 || twa(x.CO, i) > LIM.coTwa), "15-min mean or running TWA over the limit");
    if (o.noise === "instant") add("noise", first((i) => x.noise[i] > 85), "5-min Leq over 85 dB(A)");
    else add("noise", first((i) => lex(x.noise, i) > LIM.lex), `running LEX,8h over ${LIM.lex} dB(A)`);
    if (o.rh === "instant") add("humidity", first((i) => x.RH[i] > 85), "unit over 85 %");
    else { let run = 0; add("humidity", first((i) => { run = x.RH[i] > LIM.rh && x.ref[i] > LIM.rh ? run + 1 : 0; return run * DT >= LIM.rhHours * 60; }), `unit and floor median over ${LIM.rh} % for ${LIM.rhHours} h`); }
    if (o.fault === "battery") add("sensor check", first((i) => x.batt[i] < 10), "battery under 10 %");
    else add("sensor check", first((i) => i >= 12 && ["T", "RH", "dust", "noise", "CO"].every((c) => new Set(x[c].slice(i - 12, i + 1)).size === 1)), "no channel changed for 60 min");
    let locFloor = s.floor;
    if (o.loc) {
      // Height above the ground floor from the pressure difference to the site barometer, using indoor air density.
      const hs = x.p.map((p, i) => (x.pRef[i] - p) / dpPerM(x.pRef[i], x.T[i])), h = hs.slice(0, 12).reduce((a, b) => a + b, 0) / 12;
      const est = Math.round(h / FLOOR_H) + 1;
      if (Math.abs(h - (s.floor - 1) * FLOOR_H) > 1.5) { locFloor = est; add("sensor check", 11, `pressure puts the unit ${f1(h)} m up (floor ${est}), registered on floor ${s.floor}`); }
    }
    return { list: out, locFloor };
  }
  function score(s, o) {
    const A = alerts(s, o), used = new Set(), res = [];
    for (const e of s.events) {
      const j = A.list.findIndex((a, k) => !used.has(k) && a.type === e.type && a.i >= e.w[0] - 1 && a.i <= e.w[1] + 12);
      const floorOk = e.type === "sensor check" || A.locFloor === e.floor;
      if (j >= 0 && floorOk) used.add(j);
      res.push({ e, caught: j >= 0 && floorOk, wrongFloor: j >= 0 && !floorOk, a: j >= 0 ? A.list[j] : null });
      if (j >= 0 && !floorOk) used.add(j);
    }
    const fa = A.list.filter((a, k) => !used.has(k) || res.some((r) => r.wrongFloor && r.a === a));
    return { A, res, fa };
  }
  function scoreAll(o) {
    const R = ALL.map((s) => ({ s, ...score(s, o) }));
    const by = (site) => { const xs = R.filter((r) => !site || r.s.site === site); const ev = xs.flatMap((r) => r.res); return { n: ev.length, caught: ev.filter((e) => e.caught).length, fa: xs.reduce((a, r) => a + r.fa.length, 0), series: xs.length, clean: xs.filter((r) => r.res.every((e) => e.caught) && !r.fa.length).length }; };
    return { R, all: by(null), K901: by("K-901"), K902: by("K-902"), K903: by("K-903") };
  }

  // ---------- Rendering ----------
  let current = "v1", own = { ...VERSIONS.v2 }, sel = 0;
  const $ = (id) => document.getElementById(id);
  const opts = () => (current === "own" ? own : VERSIONS[current]);
  const CH = [["dust", "Dust mg/m³", 7, "#8a5a00"], ["CO", "CO ppm", 140, "#b3261e"], ["noise", "Noise dB(A)", [60, 105], "#2f5bea"], ["RH", "Humidity %", 100, "#1f7a4d"]];
  function chart(r) {
    const s = r.s, W = 620, rowH = 62, H = CH.length * rowH + 40, X = (i) => 92 + (i * (W - 104)) / (N - 1);
    const rows = CH.map(([c, label, mx, col], k) => {
      const lo = Array.isArray(mx) ? mx[0] : 0, hi = Array.isArray(mx) ? mx[1] : mx, y0 = 10 + k * rowH, Y = (v) => y0 + rowH - 10 - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (rowH - 16);
      const line = (xs, style) => `<polyline fill="none" ${style} points="${xs.map((v, i) => `${X(i)},${Y(v)}`).join(" ")}"/>`;
      return `<text x="86" y="${y0 + rowH / 2}" font-size="10" text-anchor="end" fill="#5d6170">${label}</text><line x1="92" x2="${W - 12}" y1="${y0 + rowH - 10}" y2="${y0 + rowH - 10}" stroke="#ecebe5"/>
        ${line(s.truth[c], `stroke="#c9c6bd" stroke-width="3"`)}${line(s.seen[c], `stroke="${col}" stroke-width="1.4"`)}`;
    }).join("");
    const evs = r.res.map((x) => `<rect x="${X(x.e.w[0])}" y="${H - 26}" width="${Math.max(3, X(x.e.w[1]) - X(x.e.w[0]))}" height="7" fill="${x.caught ? "#1f7a4d" : "#b3261e"}"><title>${esc(x.e.type)}: ${esc(x.e.metric)}</title></rect>`).join("");
    const al = r.A.list.map((a) => `<line x1="${X(a.i)}" x2="${X(a.i)}" y1="8" y2="${H - 30}" stroke="${r.fa.includes(a) ? "#f2b84b" : "#1f7a4d"}" stroke-dasharray="3 3"/><text x="${X(a.i) + 2}" y="${H - 32}" font-size="9" fill="#5d6170">${esc(a.type)}</text>`).join("");
    const ticks = [0, 24, 48, 72, 96, 120, 143].map((i) => `<text x="${X(i)}" y="${H - 6}" font-size="9" text-anchor="middle" fill="#5d6170">${clock(i)}</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;background:#fff">${rows}${al}<text x="86" y="${H - 19}" font-size="10" text-anchor="end" fill="#5d6170">true events</text>${evs}${ticks}</svg>
      <div class="small note">Thick grey: true environment where the unit really is · thin colour: what the unit reported · dashed lines: alerts (<span style="color:#1f7a4d">matched</span>, <span style="color:#8a5a00">false alarm</span>) · bars: true events (<span style="color:#1f7a4d">caught</span>, <span style="color:#b3261e">missed</span>)</div>`;
  }
  function render() {
    const o = opts(), R = scoreAll(o);
    $("brj-tabs").innerHTML = ["v1", "v2", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${NAMES[k]}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("brj-opts").innerHTML = `<div class="label">What this version does ${current === "own" ? "(change it)" : "(pick ‘Your alert rules’ to change it)"}</div>` + OPTS.map((q) => q.sel
      ? `<label class="small" style="display:block;margin:5px 0">${esc(q.label)} <select data-o="${q.k}" style="width:auto;display:inline-block;max-width:100%" ${dis}>${q.sel.map(([v, l]) => `<option value="${v}" ${String(o[q.k]) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      : `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${q.k}" ${o[q.k] ? "checked" : ""} ${dis}> ${esc(q.label)}</label>`).join("") +
      `<div class="note small" style="margin-top:6px">True events use the same placeholder criteria on the true environment: dust 15-min mean over ${LIM.dust15} or shift TWA over ${LIM.dustTwa} mg/m³, CO 15-min mean over ${LIM.co15} or TWA over ${LIM.coTwa} ppm, LEX,8h over ${LIM.lex} dB(A), room RH over ${LIM.rh} % for ${LIM.rhHours} h. These are simplified placeholders, not Arbetsmiljöverket values. Both versions were tuned on the summer sites.</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const a = R.all;
    $("brj-stats").innerHTML = card("Real events caught", `${a.caught}/${a.n}`, "exposure events and sensor faults, alert on the right floor", a.caught < a.n) + card("False alarms", `${a.fa}`, `alerts with no true event behind them, over ${a.series} sensor-days`, a.fa > 0) +
      `<div class="card" style="grid-column:1/-1"><div class="label">By site: tuned on summer sites, never tuned on the winter site</div><table><tr><th>Site</th><th>Events caught</th><th>False alarms</th><th>Sensor-days fully right</th></tr>${[["K-901", R.K901], ["K-902", R.K902], ["K-903", R.K903]].map(([k, q]) => `<tr><td>${esc(SITES[k].name)} <span class="note">${SITES[k].season}, ${esc(SITES[k].what)}</span></td><td>${q.caught}/${q.n}</td><td>${q.fa}</td><td>${q.clean}/${q.series}</td></tr>`).join("")}</table></div>`;
    $("brj-table").innerHTML = `<tr><th>Unit</th><th>Site</th><th>Trap</th><th>True events</th><th>This version</th><th>Result</th></tr>` + R.R.map((r, i) => {
      const miss = r.res.filter((x) => !x.caught).length;
      return `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${r.s.id}</b><div class="small note">${esc(r.s.title)}</div></td><td class="small">${r.s.site}</td><td class="small">${esc(r.s.tag)}</td>
      <td class="small">${r.s.events.length ? r.s.events.map((e) => `<span class="pill ${e.type === "sensor check" ? "info" : "bad"}">${esc(e.type)}</span>`).join(" ") : '<span class="pill good">none</span>'}</td>
      <td class="small">${r.A.list.length ? r.A.list.map((x) => `${esc(x.type)} ${clock(x.i)}`).join("<br>") : "no alert"}</td>
      <td>${!miss && !r.fa.length ? '<span class="pill good">right</span>' : ""}${miss ? `<span class="pill bad">${miss} missed</span> ` : ""}${r.fa.length ? `<span class="pill warn">${r.fa.length} false alarm${r.fa.length > 1 ? "s" : ""}</span>` : ""}</td></tr>`; }).join("");
    const r = R.R[sel], s = r.s, st = s.stats;
    $("brj-find").innerHTML = `<div class="label">${s.id} · ${esc(s.siteObj.name)} · registered floor ${s.floor}${s.real !== s.floor ? `, really on floor ${s.real}` : ""} · hand mark</div><div class="small">${esc(CAUSE[s.id])}</div>
      ${s.note ? `<div class="small note" style="margin-top:4px">Site log: ${esc(s.note)}</div>` : ""}
      <div class="small" style="margin-top:8px">${r.res.length ? r.res.map((x) => `<div><span class="pill ${x.caught ? "good" : "bad"}">${x.caught ? "caught" : x.wrongFloor ? "alert sent to floor " + s.floor : "missed"}</span> ${esc(x.e.type)} ${clock(x.e.w[0])} to ${clock(x.e.w[1])}: ${esc(x.e.metric)}${x.a ? ` · alert at ${clock(x.a.i)}` : ""}</div>`).join("") : '<span class="pill good">no true events</span>'}
      ${r.fa.map((x) => `<div><span class="pill warn">false alarm</span> ${esc(x.type)} at ${clock(x.i)}: ${esc(x.why)}</div>`).join("")}</div>
      <div style="margin-top:12px">${chart(r)}</div>
      <div class="small note" style="margin-top:6px">True environment over the day: dust shift TWA ${f2(st.dTwa)} mg/m³ (15-min max ${f1(st.d15)}), CO TWA ${f1(st.cTwa)} ppm (15-min max ${Math.round(st.c15)}), noise LEX,8h ${f1(st.L)} dB(A).</div>`;
    const x = s.seen;
    $("brj-rec").innerHTML = `<div class="label">Sensor record ${s.id} (synthetic)</div><div class="tablewrap" style="border:0"><table>
      <tr><td>Site</td><td class="small">${esc(s.siteObj.name)} (invented): ${esc(s.siteObj.what)}, ${s.siteObj.season}, outdoor ${String(s.siteObj.out).replace("-", "−")} °C, indoor about ${s.siteObj.T} °C</td></tr>
      <tr><td>Unit</td><td class="small">${s.id}, registered on floor ${s.floor} (${(s.floor - 1) * FLOOR_H} m above the ground floor) · battery ${x.batt[0]} % at 06:00, ${x.batt[N - 1]} % at 18:00</td></tr>
      <tr><td>Pressure</td><td class="small">unit ${x.p[0].toFixed(2)} hPa, site barometer on the ground floor ${x.pRef[0].toFixed(2)} hPa at 06:00 · difference ${f2(x.pRef[0] - x.p[0])} hPa ≈ ${f1((x.pRef[0] - x.p[0]) / dpPerM(x.pRef[0], x.T[0]))} m at ${f2(dpPerM(x.pRef[0], x.T[0]) * 100)} Pa/m</td></tr>
      <tr><td>Readings</td><td class="small">every 5 min, ${clock(0)} to ${clock(N - 1)}: humidity, temperature, dust (optical), noise (5-min Leq), CO, pressure, battery · floor median humidity from the other units on floor ${s.floor}</td></tr></table></div>
      <div class="note small" style="margin-top:8px">Real formulas: TWA = Σ(value × 5 min) / 480 min; LEX,8h = 10·log10(Σ 5 min × 10^(L/10) / 480 min); pressure falls by ρg per metre, with air density from the ideal gas law at indoor temperature (about 0.12 hPa per metre). Invented: every site, unit and reading, the fog over-read of the optical dust counter, the frozen-readings firmware behaviour below ${STUCK_BELOW} % battery, and all limits.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("brj-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("brj-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; const sp = OPTS.find((q) => q.k === k); own[k] = sp && sp.sel ? ev.target.value : ev.target.checked; render(); };
    $("brj-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
