/* Stock Connect sync test set (demo). Synthetic dealer feeds from three invented stock systems over one weekend,
   with traps planted on purpose, the listing each car should produce and when it should go live or come down,
   and a sync engine whose rule choices make up each "version". Every version is replayed over the same feeds and
   scored on correct listings, wrong prices and units, duplicates, sold cars still live and time to update.
   Dealers, systems, cars, plates and VINs are invented (the VINs contain the letter I, which real VINs never use).
   VAT handling is a simplified placeholder, not tax advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  // Time is minutes from Friday 12:00. Window: Friday 12:00 to Monday 12:00.
  const DAY = ["Fri", "Sat", "Sun", "Mon"];
  const T = (d, hh, mm) => d * 1440 - 720 + hh * 60 + mm;
  const END = T(3, 12, 0);
  const dayOf = (t) => Math.floor((t + 720) / 1440);
  const fmt = (t) => { const m = (((t + 720) % 1440) + 1440) % 1440; return `${DAY[Math.min(3, dayOf(t))]} ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`);
  const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const vin = (n) => "FAKEVIN9" + String(n).padStart(9, "0");

  // Branches and the stock system each one uses (all invented).
  const BRANCH = {
    VRN: { name: "Vrennholt Bil", sys: "Lagrix DMS", group: "Vrennholt" },
    QBN: { name: "Quellby Bilgrupp, north branch", sys: "Bilqo XML", group: "Quellby" },
    QBS: { name: "Quellby Bilgrupp, south branch", sys: "Bilqo XML", group: "Quellby" },
    TRN: { name: "Tarnebo Automobile (DE)", sys: "Stokvarn API", group: "Tarnebo" },
    KSM: { name: "Kessmark Imports", sys: "Stokvarn API", group: "Kessmark" },
  };
  // Raw records in each system's own shape.
  const L = (regno, n, make_model, trim_code, odo, odo_unit, price_incl_vat, vat_type, status = "for_sale") => ({ regno, vin: vin(n), make_model, trim_code, odo, odo_unit, price_incl_vat, currency: "SEK", vat_type, status });
  const B = (plate, n, model, variant, mileage, mileage_unit, price, vat_deductible, status = "for_sale") => ({ plate, vin: vin(n), model, variant, mileage, mileage_unit, price, price_basis: "incl_vat", vat_deductible, status });
  const S = (registration, n, model, trim, value, unit, gross_price, currency, tax_scheme, vat_rate, first_reg_country, state = "active") => ({ registration, vin: vin(n), model, trim, odometer: { value, unit }, gross_price, currency, tax_scheme, vat_rate, first_reg_country, state });
  const ADAPT = {
    "Lagrix DMS": (r) => ({ plate: r.regno, vin: r.vin, model: r.make_model, trimRaw: r.trim_code, odo: r.odo, unit: r.odo_unit, gross: r.price_incl_vat, cur: r.currency, rate: 0.25, scheme: r.vat_type === "MARGIN" ? "margin" : "vat", firstReg: "SE", sold: r.status === "sold" }),
    "Bilqo XML": (r) => ({ plate: r.plate, vin: r.vin, model: r.model, trimRaw: r.variant, odo: r.mileage, unit: r.mileage_unit, gross: r.price, cur: "SEK", rate: 0.25, scheme: r.vat_deductible ? "vat" : "margin", firstReg: "SE", sold: r.status === "sold" }),
    "Stokvarn API": (r) => ({ plate: r.registration, vin: r.vin, model: r.model, trimRaw: r.trim, odo: r.odometer.value, unit: r.odometer.unit, gross: r.gross_price, cur: r.currency, rate: r.vat_rate, scheme: r.tax_scheme === "margin" ? "margin" : "vat", firstReg: r.first_reg_country, sold: r.state === "sold" }),
  };

  // Feed events: [time the change is visible in the dealer system, branch, raw record].
  const EV = [
    [0, "VRN", L("ZZA 901", 1, "Valdra Ostra", "Core", 61200, "km", 289000, "VAT")],
    [0, "QBN", B("ZZB 902", 2, "Kometa Lynx", "Sport Line", 98400, "km", 214900, true)],
    [0, "TRN", S("ZZ-TB 903", 3, "Orsel T4", "Touring", 45000, "km", 32130, "EUR", "standard", 0.19, "DE")],
    [0, "QBS", B("ZZC 904", 4, "Valdra Kvint", "Core", 74300, "km", 179000, true)],
    [0, "VRN", L("ZZD 905", 5, "Kometa Lynx", "Touring", 33900, "km", 259000, "VAT")],
    [0, "QBS", B("ZZE 906", 6, "Valdra Ostra", "Sport Line", 41700, "km", 199900, true)],
    [0, "VRN", L("ZZF 907", 7, "Orsel T4", "Core", 118000, "km", 189900, "MARGIN")],
    [0, "QBN", B("ZZG 908", 8, "Kometa Lynx", "Signum Plus", 22800, "km", 249000, true)],
    [0, "KSM", S("ZZH 909", 9, "Valdra Kvint", "Touring", 23400, "mi", 239000, "SEK", "standard", 0.25, "GB")],
    [0, "KSM", S("ZZJ 910", 10, "Orsel T4", "Sport Line", 52000, "km", 209000, "SEK", "standard", 0.25, "GB")],
    [0, "VRN", L("ZZK 911", 11, "Valdra Ostra", "Core", 4850, "mil", 154000, "VAT")],
    [0, "VRN", L("ZZL 912", 12, "Valdra Ostra", "SGN+ AWD", 29500, "km", 334000, "VAT")],
    [0, "QBN", B("ZZM 913", 13, "Kometa Lynx", "Sig.Plus", 57100, "km", 228000, true)],
    [0, "KSM", S("ZZ-KS 914", 14, "Kometa Lynx", "Core", 61000, "km", 174000, "SEK", "standard", 0.25, "DE")],
    [0, "TRN", S("ZZ-TB 915", 15, "Valdra Kvint", "Signum Plus", 38200, "km", 29750, "EUR", "standard", 0.19, "DE")],
    [T(0, 19, 34), "QBS", B("ZZC 904", 4, "Valdra Kvint", "Core", 74300, "km", 179000, true, "sold")],
    [T(1, 9, 2), "KSM", S("ZZN 914", 14, "Kometa Lynx", "Core", 61000, "km", 174000, "SEK", "standard", 0.25, "DE")],
    [T(1, 9, 31), "QBN", B("ZZE 906", 6, "Valdra Ostra", "Sport Line", 41700, "km", 199900, true)],
    [T(1, 11, 23), "VRN", L("ZZD 905", 5, "Kometa Lynx", "Touring", 33900, "km", 259000, "VAT", "sold")],
    [T(1, 15, 7), "TRN", S("ZZ-TB 915", 15, "Valdra Kvint", "Signum Plus", 38200, "km", 28560, "EUR", "standard", 0.19, "DE")],
    [T(2, 14, 5), "VRN", L("ZZQ 916", 16, "Orsel T4", "Touring", 15400, "km", 279000, "VAT")],
  ].map(([t, br, rec], i) => ({ i, t, br, sys: BRANCH[br].sys, rec }));

  // Hand-marked gold: the listing each car should produce, and the changes buyers must see in time.
  const G = (n, title, tags, exp, changes = [], why = "") => ({ id: "C" + String(n).padStart(2, "0"), vin: vin(n), title, tags, exp, changes, why });
  const X = (plate, trim, km, price, cur, scheme, from = 0, to = null) => ({ plate, trim, km, price, cur, scheme, from, to });
  const CARS = [
    G(1, "Valdra Ostra, Lagrix feed", ["clean"], X("ZZA 901", "Core", 61200, 231200, "SEK", "vat")),
    G(2, "Kometa Lynx, Bilqo feed", ["clean"], X("ZZB 902", "Sport Line", 98400, 171920, "SEK", "vat")),
    G(3, "Orsel T4 from a German dealer", ["VAT rate"], X("ZZ-TB 903", "Touring", 45000, 27000, "EUR", "vat"), [], "German VAT is 19 percent, not the Swedish 25."),
    G(4, "Valdra Kvint sold Friday evening", ["late sold flag"], X("ZZC 904", "Core", 74300, 143200, "SEK", "vat", 0, T(0, 19, 34)), [{ kind: "down", t: T(0, 19, 34) }], "Sold after office hours on a Friday; must not stay live all weekend."),
    G(5, "Kometa Lynx sold Saturday", ["late sold flag"], X("ZZD 905", "Touring", 33900, 207200, "SEK", "vat", 0, T(1, 11, 23)), [{ kind: "down", t: T(1, 11, 23) }]),
    G(6, "Valdra Ostra sent by both Quellby branches", ["duplicate VIN"], X("ZZE 906", "Sport Line", 41700, 159920, "SEK", "vat"), [], "Same VIN from two branches of one group is one car."),
    G(7, "Orsel T4 under the margin scheme", ["VAT vs margin"], X("ZZF 907", "Core", 118000, 189900, "SEK", "margin"), [], "No deductible VAT: the full price stands."),
    G(8, "Kometa Lynx with deductible VAT", ["VAT vs margin"], X("ZZG 908", "Signum Plus", 22800, 199200, "SEK", "vat")),
    G(9, "Valdra Kvint, UK import in miles", ["miles vs km"], X("ZZH 909", "Touring", 37659, 191200, "SEK", "vat"), [], "23 400 mi is 37 659 km."),
    G(10, "Orsel T4, UK import already in km", ["miles vs km"], X("ZZJ 910", "Sport Line", 52000, 167200, "SEK", "vat"), [], "First registered in the UK, but the dealer system already stores km."),
    G(11, "Valdra Ostra in Swedish mil", ["miles vs km"], X("ZZK 911", "Core", 48500, 123200, "SEK", "vat"), [], "1 Swedish mil is 10 km."),
    G(12, "Valdra Ostra, trim code SGN+ AWD", ["trim name"], X("ZZL 912", "Signum Plus AWD", 29500, 267200, "SEK", "vat")),
    G(13, "Kometa Lynx, trim typed Sig.Plus", ["trim name"], X("ZZM 913", "Signum Plus", 57100, 182400, "SEK", "vat")),
    G(14, "Kometa Lynx re-registered with a Swedish plate", ["re-registered"], X("ZZN 914", "Core", 61000, 139200, "SEK", "vat"), [{ kind: "plate", t: T(1, 9, 2), ev: 16 }], "Export plate ZZ-KS 914 becomes ZZN 914; same VIN, same listing."),
    G(15, "Valdra Kvint price drop on Saturday", ["price change", "VAT rate"], X("ZZ-TB 915", "Signum Plus", 38200, 24000, "EUR", "vat"), [{ kind: "price", t: T(1, 15, 7), ev: 19 }]),
    G(16, "Orsel T4 taken into stock on Sunday", ["new car", "clean"], X("ZZQ 916", "Touring", 15400, 223200, "SEK", "vat", T(2, 14, 5)), [{ kind: "live", t: T(2, 14, 5) }]),
  ];

  const TRIM_FULL = { SGNAWD: "Signum Plus AWD", "SGN+AWD": "Signum Plus AWD", "SGN+": "Signum Plus", SIGPLUS: "Signum Plus", SIGNUMPLUS: "Signum Plus", SPL: "Sport Line", SPORTLINE: "Sport Line", TRG: "Touring", TOURING: "Touring", CORE: "Core" };
  const TRIM_PARTIAL = Object.fromEntries(Object.entries(TRIM_FULL).filter(([k]) => k !== "SIGPLUS"));
  const trimKey = (s) => String(s).toUpperCase().replace(/[^A-Z0-9+]/g, "");

  // A sync "version" is a set of rule choices.
  const VERSIONS = {
    "Sync v1 (synthetic)": { every: 60, weekdaysOnly: true, office: true, key: "branch_plate", units: "ignore", vat: "assume_se", trim: "none" },
    "Sync v2 (synthetic)": { every: 10, weekdaysOnly: false, office: false, key: "group_vin", units: "field_uk", vat: "per_car", trim: "partial" },
  };
  const DEFAULT_BUILD = { every: 10, weekdaysOnly: false, office: false, key: "group_vin", units: "field", vat: "per_car", trim: "full" };

  function pollTimes(c) {
    const out = [];
    for (let t = 0; t <= END; t += c.every) {
      const d = dayOf(t), h = ((t + 720) % 1440) / 60;
      if (c.weekdaysOnly && (d === 1 || d === 2)) continue;
      if (c.office && (h < 7 || h > 19)) continue;
      out.push(t);
    }
    return out;
  }
  function toListing(n, c) {
    const km = c.units === "ignore" ? n.odo : Math.round(n.odo * (n.unit === "mi" || (c.units === "field_uk" && n.firstReg === "GB" && n.unit === "km") ? 1.609344 : n.unit === "mil" ? 10 : 1));
    const scheme = c.vat === "assume_se" ? "vat" : n.scheme;
    const price = c.vat === "assume_se" ? Math.round(n.gross / 1.25) : n.scheme === "vat" ? Math.round(n.gross / (1 + n.rate)) : n.gross;
    const table = c.trim === "full" ? TRIM_FULL : c.trim === "partial" ? TRIM_PARTIAL : {};
    return { plate: n.plate, trim: table[trimKey(n.trimRaw)] || n.trimRaw, km, price, cur: n.cur, scheme };
  }
  // Replay all feed events through one version.
  function replay(c) {
    const listings = [], byKey = {}, appliedAt = {}; let next = 0;
    const polls = pollTimes(c);
    let pi = 0;
    for (const T0 of polls) {
      while (pi < EV.length && EV[pi].t <= T0) {
        const e = EV[pi++]; const n = ADAPT[e.sys](e.rec);
        const key = c.key === "group_vin" ? n.vin : `${e.br}|${c.key === "branch_vin" ? n.vin : n.plate}`;
        let Lst = byKey[key]; appliedAt[e.i] = T0;
        if (n.sold) { if (Lst && Lst.live) { Lst.live = false; Lst.iv[Lst.iv.length - 1][1] = T0; } continue; }
        if (!Lst) { Lst = byKey[key] = { id: "L" + ++next, vin: n.vin, branch: e.br, live: false, iv: [], updated: T0 }; listings.push(Lst); }
        if (!Lst.live) { Lst.live = true; Lst.iv.push([T0, null]); }
        Object.assign(Lst, toListing(n, c), { branch: e.br, updated: T0 });
      }
    }
    listings.forEach((l) => l.iv.forEach((iv) => { if (iv[1] === null) iv[1] = END; }));
    return { listings, appliedAt, polls: polls.length };
  }
  const liveAt = (ls, t) => ls.some((l) => l.iv.some(([a, b]) => a <= t && t < b));
  function firstTime(ls, from, wantLive) {
    const pts = [from]; ls.forEach((l) => l.iv.forEach(([a, b]) => { pts.push(a, b); }));
    const cand = pts.filter((p) => p >= from).sort((a, b) => a - b);
    for (const p of cand) if (liveAt(ls, p) === wantLive) return p;
    return null;
  }
  function score(c, sla) {
    const R = replay(c); const rows = [];
    for (const car of CARS) {
      const ls = R.listings.filter((l) => l.vin === car.vin);
      const main = ls.slice().sort((a, b) => b.updated - a.updated)[0];
      const got = main ? { plate: main.plate, trim: main.trim, km: main.km, price: main.price, cur: main.cur, scheme: main.scheme } : null;
      const errs = [];
      if (!got) errs.push(["missing", "no listing at all"]);
      else {
        if (got.price !== car.exp.price || got.scheme !== car.exp.scheme || got.cur !== car.exp.cur) errs.push(["price", `price ${num(got.price)} ${got.cur} ${got.scheme === "vat" ? "ex VAT" : "margin"}, expected ${num(car.exp.price)} ${car.exp.cur} ${car.exp.scheme === "vat" ? "ex VAT" : "margin"}`]);
        if (got.km !== car.exp.km) errs.push(["units", `${num(got.km)} km, expected ${num(car.exp.km)} km`]);
        if (got.trim !== car.exp.trim) errs.push(["trim", `trim "${got.trim}", expected "${car.exp.trim}"`]);
        if (got.plate !== car.exp.plate) errs.push(["plate", `plate ${got.plate}, expected ${car.exp.plate}`]);
      }
      const extra = Math.max(0, ls.length - 1);
      if (extra) errs.push(["dup", `${ls.length} listings for one VIN${car.tags.includes("re-registered") ? " (shown as a new vehicle)" : ""}`]);
      const lat = car.changes.map((ch) => {
        let at;
        if (ch.kind === "live") at = firstTime(ls, ch.t, true);
        else if (ch.kind === "down") at = firstTime(ls, ch.t, false);
        else at = R.appliedAt[ch.ev];
        const censored = at === null || at === undefined;
        const m = censored ? END - ch.t : at - ch.t;
        return { kind: ch.kind, t: ch.t, m, censored, late: censored || m > sla };
      });
      lat.filter((x) => x.late).forEach((x) => errs.push(["late", `${x.kind === "down" ? "still live" : x.kind === "live" ? "not live" : x.kind + " not updated"} ${x.censored ? "at end of window, over " : "for "}${dur(x.m)} after ${fmt(x.t)}`]));
      rows.push({ car, ls, got, errs, lat, content: !errs.some((e) => e[0] !== "late"), pass: !errs.length });
    }
    const allLat = rows.flatMap((r) => r.lat);
    const sorted = allLat.map((x) => x.m).sort((a, b) => a - b);
    const soldRows = rows.flatMap((r) => r.lat.filter((x) => x.kind === "down"));
    return {
      R, rows,
      right: rows.filter((r) => r.content).length,
      pass: rows.filter((r) => r.pass).length,
      wrongPrice: rows.filter((r) => r.errs.some((e) => e[0] === "price")).length,
      wrongUnits: rows.filter((r) => r.errs.some((e) => e[0] === "units")).length,
      wrongTrim: rows.filter((r) => r.errs.some((e) => e[0] === "trim")).length,
      extraListings: rows.reduce((a, r) => a + Math.max(0, r.ls.length - 1), 0),
      soldLate: soldRows.filter((x) => x.late).length, soldN: soldRows.length,
      soldHours: +(soldRows.reduce((a, x) => a + Math.max(0, x.m), 0) / 60).toFixed(1),
      latN: allLat.length, latOver: allLat.filter((x) => x.late).length,
      latMedian: sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0, latMax: sorted.length ? sorted[sorted.length - 1] : 0,
    };
  }

  // ---------- rendering ----------
  let current = Object.keys(VERSIONS)[0], build = { ...DEFAULT_BUILD };
  const cfgNow = () => (current === "__build" ? build : VERSIONS[current]);
  function gantt(s) {
    const W = 900, x0 = 210, x1 = 890, rowH = 22, top = 24, H = top + CARS.length * rowH + 8;
    const X = (t) => x0 + (t / END) * (x1 - x0);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Expected and actual live periods per car" style="font:11px var(--sans)">`;
    for (let d = 0; d <= 3; d++) { const t = Math.max(0, T(d, 0, 0)); g += `<line x1="${X(t)}" x2="${X(t)}" y1="14" y2="${H - 6}" stroke="#d9d6cc" stroke-dasharray="${d ? "3 3" : "0"}"/><text x="${X(t) + 3}" y="12" fill="#5d6170">${d ? DAY[d] + " 00:00" : "Fri 12:00"}</text>`; }
    s.rows.forEach((r, i) => {
      const y = top + i * rowH;
      g += `<text x="4" y="${y + 14}" fill="${r.pass ? "#1f7a4d" : "#b3261e"}">${esc(r.car.id)} ${esc(r.car.title.slice(0, 30))}</text>`;
      const to = r.car.exp.to === null ? END : r.car.exp.to;
      g += `<rect x="${X(r.car.exp.from)}" y="${y + 3}" width="${Math.max(1, X(to) - X(r.car.exp.from))}" height="6" rx="2" fill="#cfd3dc"><title>should be live ${fmt(r.car.exp.from)} to ${r.car.exp.to === null ? "end" : fmt(to)}</title></rect>`;
      r.ls.forEach((l, k) => l.iv.forEach(([a, b]) => {
        g += `<rect x="${X(a)}" y="${y + 11 + k * 4}" width="${Math.max(1.5, X(b) - X(a))}" height="${k ? 3 : 6}" rx="1.5" fill="${k ? "#b3261e" : "#2f5bea"}"><title>${esc(l.id)} live ${fmt(a)} to ${b >= END ? "end" : fmt(b)}</title></rect>`;
      }));
      r.car.changes.forEach((ch) => { g += `<line x1="${X(ch.t)}" x2="${X(ch.t)}" y1="${y + 1}" y2="${y + 20}" stroke="#8a5a00" stroke-width="1.5"/>`; });
    });
    return g + `</svg><div class="small note">Grey: when the car should be live. Blue: the listing this version keeps live. Red: an extra listing for the same VIN. Brown tick: a change in the dealer system.</div>`;
  }
  function render() {
    const sla = +$("csw-sla").value; $("csw-sla-v").textContent = sla;
    const c = cfgNow(); const s = score(c, sla);
    $("csw-build").style.display = current === "__build" ? "" : "none";
    const stat = (label, v, sub, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${sub}</div></div>`;
    $("csw-stats").innerHTML =
      stat("Listings right", `${s.right}/${CARS.length}`, `content and one listing per car; ${s.pass}/${CARS.length} also on time`, s.right < CARS.length) +
      stat("Wrong prices / units / trims", `${s.wrongPrice} / ${s.wrongUnits} / ${s.wrongTrim}`, "price or VAT basis, mileage, trim name", s.wrongPrice + s.wrongUnits + s.wrongTrim > 0) +
      stat("Duplicate or split listings", s.extraListings, "extra listings for a VIN already listed", s.extraListings > 0) +
      stat("Sold cars still live", `${s.soldLate}/${s.soldN}`, `live past ${sla} min after the sale; ${s.soldHours} car-hours in total`, s.soldLate > 0) +
      stat("Time to update", `${dur(s.latMedian)}`, `median over ${s.latN} changes; worst ${dur(s.latMax)}`, s.latOver > 0) +
      stat("Updates over the limit", `${s.latOver}/${s.latN}`, `${s.R.polls} sync runs in the window`, s.latOver > 0);
    $("csw-gantt").innerHTML = gantt(s);
    $("csw-table").innerHTML = `<table><tr><th>Car</th><th>Trap</th><th>Should produce</th><th>This version</th></tr>${s.rows.map((r) => `<tr><td class="small"><b>${esc(r.car.id)}</b> ${esc(r.car.title)}<div class="note small">${esc(BRANCH[EV.find((e) => e.rec.vin === r.car.vin).br].sys)}</div></td><td>${r.car.tags.map((t) => `<span class="pill ${t === "clean" ? "good" : "info"}">${esc(t)}</span>`).join(" ")}</td><td class="small mono">${esc(r.car.exp.plate)} · ${esc(r.car.exp.trim)}<br>${num(r.car.exp.km)} km · ${num(r.car.exp.price)} ${r.car.exp.cur} ${r.car.exp.scheme === "vat" ? "ex VAT" : "margin"}${r.car.exp.to !== null ? `<br>down by ${fmt(r.car.exp.to)}` : r.car.exp.from ? `<br>live from ${fmt(r.car.exp.from)}` : ""}</td><td class="small">${r.pass ? '<span class="pill good">right</span>' : r.errs.map((e) => `<div><span class="pill ${e[0] === "late" ? "warn" : "bad"}">${esc(e[0])}</span> ${esc(e[1])}</div>`).join("")}</td></tr>`).join("")}</table>`;
    const car = CARS[+$("csw-car").value] || CARS[0];
    $("csw-feed").textContent = EV.filter((e) => e.rec.vin === car.vin).map((e) => `// ${fmt(e.t)}${e.t === 0 ? " (in stock)" : ""} · ${BRANCH[e.br].name} · ${e.sys}\n${JSON.stringify(e.rec, null, 1)}`).join("\n\n");
    const r = s.rows.find((x) => x.car === car);
    $("csw-cmp").innerHTML = `<div class="label">Should produce</div><pre style="margin:4px 0 10px">${esc(JSON.stringify({ vin: car.vin, ...car.exp, from: fmt(car.exp.from), to: car.exp.to === null ? "still live" : fmt(car.exp.to) }, null, 1))}</pre><div class="label">This version produced ${r.ls.length} listing${r.ls.length === 1 ? "" : "s"}</div><pre style="margin:4px 0">${esc(JSON.stringify(r.ls.map((l) => ({ id: l.id, branch: l.branch, plate: l.plate, trim: l.trim, km: l.km, price: l.price, cur: l.cur, scheme: l.scheme, live: l.iv.map(([a, b]) => `${fmt(a)} to ${b >= END ? "end" : fmt(b)}`) })), null, 1))}</pre>${r.car.why ? `<div class="note small">Why this car is here: ${esc(r.car.why)}</div>` : ""}`;
  }
  function drawTabs() {
    const names = Object.keys(VERSIONS);
    $("csw-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__build" ? "on" : ""}" data-n="__build">Build a version</button>`;
    $("csw-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; drawTabs(); render(); }));
  }
  function readBuild() {
    build = { every: +$("csw-b-every").value, weekdaysOnly: !$("csw-b-wknd").checked, office: !$("csw-b-wknd").checked, key: $("csw-b-key").value, units: $("csw-b-units").value, vat: $("csw-b-vat").value, trim: $("csw-b-trim").value };
    render();
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("csw-car").innerHTML = CARS.map((c, i) => `<option value="${i}">${esc(c.id + " " + c.title)}</option>`).join("");
    $("csw-car").value = "13";
    ["csw-b-every", "csw-b-wknd", "csw-b-key", "csw-b-units", "csw-b-vat", "csw-b-trim"].forEach((id) => ($(id).onchange = readBuild));
    $("csw-sla").oninput = render; $("csw-car").onchange = render;
    drawTabs(); render();
  });
  void { score, replay, CARS, EV, VERSIONS, DEFAULT_BUILD };
})();
