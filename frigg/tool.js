/* Renewable project data checks (demo). 25 synthetic project submissions (solar PV, onshore wind, hydro in six
   countries) with problems planted on purpose: unit errors, P50 and P90 swapped, implausible yields for the location,
   dates out of order, capex outliers and missing documents. A script flags each with the reason, proposes the fixes it
   can make, shows how they move a simple indicative debt size, and scores itself against the planted labels.
   Every project, number and band is invented or rounded for the demo. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const AS_OF = "2026-11-30"; // the date the submissions are screened

  // ---- Bands used by the checks (rounded, indicative values for this demo, not sourced figures) ----
  const GHI = { Norway: [750, 1050], Denmark: [950, 1100], Poland: [950, 1200], Spain: [1500, 2050], Kenya: [1800, 2400], Burundi: [1750, 2150] }; // kWh/m2/yr
  const YIELD_K = [0.72, 1.05];                       // solar specific yield / GHI (performance ratio x in-plane gain)
  const CF_BAND = { wind: [18, 50], hydro: [25, 75] }; // capacity factor, %
  const CAPEX_BAND = { solar: [500, 1200], wind: [1000, 1900], hydro: [1500, 7000] }; // EUR per kW
  const TECH_NAME = { solar: "Solar PV", wind: "Onshore wind", hydro: "Hydro" };
  const TECH_LOW = { solar: "solar PV", wind: "onshore wind", hydro: "hydro" };
  const DEBT = { dscr: 1.3, rate: 0.06, years: 15, gearing: 0.75 };
  function solarBand(country) { return [GHI[country][0] * YIELD_K[0], GHI[country][1] * YIELD_K[1]]; }

  // Documents expected by status (Development only needs the site agreement; documents raise the chances later).
  function requiredDocs(p) {
    const req = ["Site / land agreement"];
    if (p.status !== "Development") {
      req.push("Permit", "Grid connection agreement", "Energy yield assessment");
      if (p.tech === "wind") req.push("Wind measurement report");
      if (p.tech === "hydro") req.push("Water use concession");
      if (p.revenue.type === "PPA") req.push("PPA (signed or draft)");
      if (p.revenue.type === "Feed-in tariff") req.push("Tariff decision");
    }
    if (p.status === "Ready-to-Build") req.push("EPC offer");
    if (p.status === "Operational") req.push("Production history (12 months)", "O&M contract");
    return req;
  }

  // ---- Synthetic submissions: [id, name, country, tech, status, MW, revenue type, planted problems] ----
  // Planted problems are applied after a clean, self-consistent project is generated.
  const SPEC = [
    ["FX-901", "Aurelin", "Norway", "hydro", "Operational", 2.4, "PPA", []],
    ["FX-902", "Brevamo", "Poland", "solar", "Ready-to-Build", 4.2, "PPA", [["swap"]]],
    ["FX-903", "Calditto", "Kenya", "solar", "Development", 6.5, "PPA", [["unit", "capacity_kw"]]],
    ["FX-904", "Dorvessa", "Denmark", "wind", "Ready-to-Build", 9.6, "PPA", [["dates", "grid_before_permit"]]],
    ["FX-905", "Elmarra", "Norway", "solar", "Ready-to-Build", 3.1, "PPA", [["cf", 1700]]],
    ["FX-906", "Fennolux", "Spain", "solar", "Ready-to-Build", 12, "PPA", [["docs", ["Permit", "Grid connection agreement"]]]],
    ["FX-907", "Gravento", "Spain", "solar", "Development", 8.4, "PPA", [["capex", 4300]]],
    ["FX-908", "Halvino", "Denmark", "solar", "Ready-to-Build", 1.8, "PPA", [["cf", 1320]]],
    ["FX-909", "Istrova", "Burundi", "solar", "Development", 2.2, "Feed-in tariff", [["unit", "energy_kwh"]]],
    ["FX-910", "Jorumba", "Kenya", "hydro", "Operational", 14, "Feed-in tariff", [["trap", "cf79"]]],
    ["FX-911", "Kelvana", "Poland", "wind", "Ready-to-Build", 18, "PPA", [["swap"], ["docs", ["Wind measurement report"]]]],
    ["FX-912", "Lumbrae", "Norway", "wind", "Ready-to-Build", 21, "Merchant", [["dates", "cod_before_grid"]]],
    ["FX-913", "Morvenna", "Denmark", "solar", "Operational", 0.9, "PPA", [["docs", ["Production history (12 months)"]]]],
    ["FX-914", "Nostrel", "Kenya", "wind", "Ready-to-Build", 30, "PPA", [["unit", "capacity_kw"]]],
    ["FX-915", "Ostrevel", "Spain", "wind", "Development", 15, "Merchant", [["capex", 420]]],
    ["FX-916", "Pellumo", "Burundi", "hydro", "Development", 4.8, "Feed-in tariff", [["cf", 92]]],
    ["FX-917", "Quintavo", "Poland", "wind", "Ready-to-Build", 7.2, "PPA", []],
    ["FX-918", "Rimbello", "Kenya", "solar", "Operational", 1.4, "PPA", [["dates", "operational_future_cod"]]],
    ["FX-919", "Sorvanne", "Poland", "solar", "Operational", 2.9, "PPA", [["unit", "price_kwh"]]],
    ["FX-920", "Tavelin", "Poland", "solar", "Ready-to-Build", 5.5, "PPA", [["capex", 1450]]],
    ["FX-921", "Umbrisa", "Burundi", "hydro", "Ready-to-Build", 3.3, "Feed-in tariff", [["swap"]]],
    ["FX-922", "Vantoro", "Norway", "hydro", "Development", 0.35, "Merchant", [["trap", "capex7400"]]],
    ["FX-923", "Wendemo", "Norway", "hydro", "Ready-to-Build", 1.2, "PPA", [["docs", ["Water use concession"]]]],
    ["FX-924", "Zelvanta", "Spain", "solar", "Operational", 9.8, "PPA", [["trap", "yield2250"]]],
    ["FX-925", "Ystravo", "Kenya", "solar", "Ready-to-Build", 5, "PPA", [["cf", 2350]]],
  ];
  const day = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  function build() {
    const r = rng(9204), U = (a, b) => a + (b - a) * r(), ri = (a, b) => Math.floor(U(a, b + 1));
    const projects = [], labels = [];
    for (const [id, name, country, tech, status, mw, rev, plants] of SPEC) {
      let yieldKwhKwp;
      if (tech === "solar") yieldKwhKwp = ((GHI[country][0] + GHI[country][1]) / 2) * 0.85 * U(0.95, 1.05);
      else yieldKwhKwp = 8760 * (tech === "wind" ? U(0.27, 0.4) : U(0.42, 0.62));
      const p50 = Math.round(mw * yieldKwhKwp);
      const p90 = Math.round(p50 * (tech === "solar" ? U(0.92, 0.95) : tech === "wind" ? U(0.84, 0.9) : U(0.82, 0.88)));
      const cpk = tech === "solar" ? U(700, 1000) : tech === "wind" ? U(1250, 1650) : mw < 1 ? U(5000, 6500) : U(2500, 4500);
      const price = rev === "Feed-in tariff" ? ri(85, 110) : rev === "PPA" ? ri(45, 75) : ri(50, 65);
      let dates;
      if (status === "Operational") { const y = ri(2019, 2022); dates = { permit: day(y, ri(1, 12), ri(1, 28)), grid_connection: day(y + 1, ri(3, 9), ri(1, 28)), cod: null }; const g = new Date(dates.grid_connection); g.setUTCDate(g.getUTCDate() + ri(10, 60)); dates.cod = g.toISOString().slice(0, 10); }
      else if (status === "Ready-to-Build") dates = { permit: day(ri(2025, 2026), ri(1, 10), ri(1, 28)), grid_connection: day(2027, ri(6, 12), ri(1, 28)), cod: day(2028, ri(1, 6), ri(1, 28)) };
      else dates = { permit: null, grid_connection: day(2028, ri(3, 12), ri(1, 28)), cod: day(2029, ri(1, 9), ri(1, 28)) };
      const p = { id, name, country, tech, status, capacity_mw: mw, p50_mwh: p50, p90_mwh: p90, capex_eur_m: +(cpk * mw / 1000).toFixed(2), opex_eur_k_per_year: Math.round(mw * (tech === "solar" ? 15 : tech === "wind" ? 42 : 55)), revenue: { type: rev, price_eur_mwh: price }, dates, documents: [] };
      p.documents = requiredDocs(p).slice(); if (r() < 0.5) p.documents.push("Technical due diligence report");
      for (const [type, arg] of plants) {
        if (type === "trap") {
          if (arg === "cf79") { p.p50_mwh = Math.round(mw * 8760 * 0.79); p.p90_mwh = Math.round(p.p50_mwh * 0.9); p.note = "Storage-backed scheme with a high but genuine capacity factor (a trap, not an error)."; }
          if (arg === "capex7400") { p.capex_eur_m = +(7400 * mw / 1000).toFixed(3); p.note = "Very small hydro scheme: high cost per kW is genuine (a trap, not an error)."; }
          if (arg === "yield2250") { p.p50_mwh = Math.round(mw * 2250); p.p90_mwh = Math.round(p.p50_mwh * 0.94); p.note = "Single-axis trackers: yield near the top of the range is genuine (a trap, not an error)."; }
          continue;
        }
        const L = { id, type, what: "" };
        if (type === "swap") { [p.p50_mwh, p.p90_mwh] = [p.p90_mwh, p.p50_mwh]; L.what = "P50 and P90 entered the wrong way round"; }
        if (type === "unit" && arg === "capacity_kw") { p.capacity_mw = mw * 1000; L.what = `capacity entered in kW (${mw * 1000}) in the MW field`; }
        if (type === "unit" && arg === "energy_kwh") { p.p50_mwh *= 1000; p.p90_mwh *= 1000; L.what = "P50 and P90 entered in kWh in the MWh fields"; }
        if (type === "unit" && arg === "price_kwh") { p.revenue.price_eur_mwh = +(p.revenue.price_eur_mwh / 1000).toFixed(3); L.what = "PPA price entered per kWh in the per-MWh field"; }
        if (type === "cf") { if (tech === "solar") { p.p50_mwh = Math.round(mw * arg); p.p90_mwh = Math.round(p.p50_mwh * 0.93); L.what = `optimistic yield: ${arg} kWh/kWp for solar in ${country}`; } else { p.p50_mwh = Math.round(mw * 8760 * arg / 100); p.p90_mwh = Math.round(p.p50_mwh * 0.86); L.what = `capacity factor of ${arg}% for ${TECH_LOW[tech]}`; } }
        if (type === "capex") { p.capex_eur_m = +(arg * mw / 1000).toFixed(2); L.what = `capex of ${arg} EUR/kW`; }
        if (type === "dates") {
          const d = p.dates;
          if (arg === "grid_before_permit") { d.grid_connection = day(2025, 2, 14); d.permit = day(2025, 9, 3); L.what = "grid connection dated before the permit"; }
          if (arg === "cod_before_grid") { d.cod = day(2027, 3, 1); d.grid_connection = day(2027, 10, 15); L.what = "COD dated before grid connection"; }
          if (arg === "operational_future_cod") { d.grid_connection = day(2027, 1, 20); d.cod = day(2027, 2, 28); L.what = "status Operational but COD in the future"; }
        }
        if (type === "docs") { p.documents = p.documents.filter((x) => !arg.includes(x)); L.what = `missing: ${arg.join(", ")}`; }
        labels.push(L);
      }
      projects.push(p);
    }
    return { projects, labels };
  }

  // ---- The checks. Each flag: {type, field, reason, fix?} ----
  function check(p, tol) {
    const flags = [], t = tol / 100, widen = ([lo, hi]) => [lo / (1 + t), hi * (1 + t)];
    let cap = +p.capacity_mw, p50 = +p.p50_mwh, p90 = +p.p90_mwh, price = +p.revenue.price_eur_mwh;
    const plausibleCF = p.tech === "solar" ? solarBand(p.country).map((y) => (y / 8760) * 100) : CF_BAND[p.tech];
    const inWide = (cf) => cf >= plausibleCF[0] / 3 && cf <= plausibleCF[1] * 1.5;
    // 1. Units: a capacity factor off by about 1000x points to kW vs MW, or kWh vs MWh; a price below 1 EUR/MWh is per kWh.
    let cf = (p50 / (cap * 8760)) * 100;
    if (cf < 0.5 && inWide(cf * 1000)) { flags.push({ type: "unit", field: "capacity_mw", reason: `P50 over capacity gives a capacity factor of ${cf.toFixed(3)}%. At ${cap / 1000} MW it would be ${(cf * 1000).toFixed(1)}%: the capacity looks like kW entered as MW.`, fix: { capacity_mw: cap / 1000 } }); cap /= 1000; cf *= 1000; }
    else if (cf > 100 && inWide(cf / 1000)) { flags.push({ type: "unit", field: "p50_mwh", reason: `P50 implies a capacity factor of ${Math.round(cf)}%, impossible above 100%. Divided by 1000 it is ${(cf / 1000).toFixed(1)}%: the yields look like kWh entered as MWh.`, fix: { p50_mwh: p50 / 1000, p90_mwh: p90 / 1000 } }); p50 /= 1000; p90 /= 1000; cf /= 1000; }
    if (price > 0 && price < 1) { flags.push({ type: "unit", field: "revenue.price_eur_mwh", reason: `A ${p.revenue.type} price of ${price} EUR/MWh is not plausible; ${(price * 1000).toFixed(0)} EUR/MWh is. It looks like a per-kWh price.`, fix: { price_eur_mwh: price * 1000 } }); price *= 1000; }
    // 2. P90 must not exceed P50.
    if (p90 > p50) { flags.push({ type: "swap", field: "p90_mwh", reason: `P90 (${Math.round(p90).toLocaleString("en-US")} MWh) is higher than P50 (${Math.round(p50).toLocaleString("en-US")} MWh). P90 is the yield exceeded in 90% of years, so it cannot be the larger one; they look swapped.`, fix: { p50_mwh: p90, p90_mwh: p50 } }); [p50, p90] = [p90, p50]; cf = (p50 / (cap * 8760)) * 100; }
    // 3. Yield / capacity factor against the location or technology band.
    let yieldNote;
    if (p.tech === "solar") {
      const sy = p50 / cap, [lo, hi] = widen(solarBand(p.country));
      yieldNote = `${Math.round(sy).toLocaleString("en-US")} kWh/kWp (capacity factor ${cf.toFixed(1)}%); band for ${p.country} ${Math.round(lo)} to ${Math.round(hi)} kWh/kWp`;
      if (sy < lo || sy > hi) flags.push({ type: "cf", field: "p50_mwh", reason: `Specific yield ${Math.round(sy).toLocaleString("en-US")} kWh/kWp is ${sy > hi ? "above" : "below"} the ${Math.round(lo).toLocaleString("en-US")} to ${Math.round(hi).toLocaleString("en-US")} kWh/kWp expected from annual irradiation of ${GHI[p.country][0].toLocaleString("en-US")} to ${GHI[p.country][1].toLocaleString("en-US")} kWh/m² (rounded demo band) in ${p.country} (capacity factor ${cf.toFixed(1)}%).`, cap: { p50_mwh: (sy > hi ? hi : lo) * cap } });
    } else {
      const [lo, hi] = widen(CF_BAND[p.tech]);
      yieldNote = `capacity factor ${cf.toFixed(1)}%; band for ${TECH_LOW[p.tech]} ${lo.toFixed(0)} to ${hi.toFixed(0)}%`;
      if (cf < lo || cf > hi) flags.push({ type: "cf", field: "p50_mwh", reason: `Capacity factor ${cf.toFixed(1)}% is ${cf > hi ? "above" : "below"} the ${lo.toFixed(0)} to ${hi.toFixed(0)}% band used for ${TECH_LOW[p.tech]}.`, cap: { p50_mwh: ((cf > hi ? hi : lo) / 100) * cap * 8760 } });
    }
    // 4. Dates: permit <= grid connection <= COD, and COD consistent with the status.
    const d = p.dates || {};
    if (d.permit && d.grid_connection && d.grid_connection < d.permit) flags.push({ type: "dates", field: "dates.grid_connection", reason: `Grid connection (${d.grid_connection}) is earlier than the permit (${d.permit}).` });
    if (d.grid_connection && d.cod && d.cod < d.grid_connection) flags.push({ type: "dates", field: "dates.cod", reason: `COD (${d.cod}) is earlier than grid connection (${d.grid_connection}).` });
    if (p.status === "Operational" && d.cod && d.cod > AS_OF) flags.push({ type: "dates", field: "dates.cod", reason: `Status is Operational but COD (${d.cod}) is after the screening date ${AS_OF}.` });
    if (p.status !== "Operational" && d.cod && d.cod <= AS_OF) flags.push({ type: "dates", field: "dates.cod", reason: `Status is ${p.status} but COD (${d.cod}) is already past.` });
    // 5. Capex per kW against the technology band (after any capacity fix).
    const cpk = (p.capex_eur_m * 1e6) / (cap * 1000), [clo, chi] = widen(CAPEX_BAND[p.tech]);
    if (cpk < clo || cpk > chi) flags.push({ type: "capex", field: "capex_eur_m", reason: `Capex of ${Math.round(cpk).toLocaleString("en-US")} EUR/kW is ${cpk > chi ? "above" : "below"} the ${Math.round(clo).toLocaleString("en-US")} to ${Math.round(chi).toLocaleString("en-US")} EUR/kW band for ${TECH_LOW[p.tech]}.` });
    // 6. Documents expected for the status.
    const missing = requiredDocs(p).filter((x) => !(p.documents || []).includes(x));
    if (missing.length) flags.push({ type: "docs", field: "documents", reason: `${/^[AEIOU]/.test(p.status) ? "An" : "A"} ${p.status} ${TECH_LOW[p.tech]} project should have: ${missing.join(", ")}.` });
    // For the indicative debt only: a yield above its band is capped at the band's top until a new assessment arrives.
    const yf = flags.find((f) => f.type === "cf"), scale = yf && yf.cap.p50_mwh < p50 ? yf.cap.p50_mwh / p50 : 1;
    return { flags, fixed: { cap, p50, p90, price, p90adj: p90 * scale }, cpk, cf, yieldNote };
  }

  // ---- Indicative debt: P90 revenue minus opex, sized at a DSCR, annuity over the tenor, capped by gearing ----
  function debt(capexM, opexK, p90, price) {
    const cfads = p90 * price - opexK * 1000;
    const ann = (1 - Math.pow(1 + DEBT.rate, -DEBT.years)) / DEBT.rate;
    const bySize = Math.max(0, (cfads / DEBT.dscr) * ann), byGear = DEBT.gearing * capexM * 1e6;
    return { cfads, debt: Math.min(bySize, byGear), bound: bySize < byGear ? "DSCR" : "gearing" };
  }

  // ---- Scoring: a flag matches a planted label of the same type on the same project ----
  const TYPES = ["unit", "swap", "cf", "dates", "capex", "docs"];
  const TYPE_NAME = { unit: "Unit errors", swap: "P50 / P90 swapped", cf: "Implausible yield or capacity factor", dates: "Dates out of order", capex: "Capex outlier", docs: "Missing documents" };
  function score(projects, labels, tol) {
    const res = projects.map((p) => ({ p, c: check(p, tol) }));
    const T = {}; for (const k of TYPES) T[k] = { n: 0, found: 0, fa: 0 };
    for (const L of labels) { T[L.type].n++; const r = res.find((x) => x.p.id === L.id); L.hit = r.c.flags.some((f) => f.type === L.type); if (L.hit) T[L.type].found++; }
    for (const r of res) { const seen = new Set(); for (const f of r.c.flags) { f.planted = labels.some((L) => L.id === r.p.id && L.type === f.type); if (!f.planted && !seen.has(f.type)) { T[f.type].fa++; seen.add(f.type); } } }
    return { res, T };
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  let DATA, ORIG, sel = 0;
  const fmtM = (x) => (x / 1e6).toFixed(2);
  function recompute() {
    const tol = +$("fgx-tol").value; $("fgx-tol-v").textContent = tol;
    const { res, T } = score(DATA.projects, DATA.labels, tol);
    const found = DATA.labels.filter((l) => l.hit).length, fa = TYPES.reduce((s, k) => s + T[k].fa, 0);
    let moved = 0, sumA = 0, sumB = 0;
    for (const r of res) { const a = debt(r.p.capex_eur_m, r.p.opex_eur_k_per_year, +r.p.p90_mwh, +r.p.revenue.price_eur_mwh).debt, b = debt(r.p.capex_eur_m, r.p.opex_eur_k_per_year, r.c.fixed.p90adj, r.c.fixed.price).debt; r.dA = a; r.dB = b; sumA += a; sumB += b; if (Math.abs(b - a) > 0.1 * Math.max(a, b, 1)) moved++; }
    $("fgx-stats").innerHTML = `<div class="card"><div class="label">Planted problems found</div><div class="stat">${found}<small> / ${DATA.labels.length}</small></div><div class="small note">across ${DATA.projects.length} submissions</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat">${fa}</div><div class="small note">flags on a project where nothing of that type was planted</div></div>
      <div class="card"><div class="label">Indicative debt, all projects</div><div class="stat">${fmtM(sumB)}<small> EUR m after checks</small></div><div class="small note">EUR ${fmtM(sumA)} m as submitted; ${moved} project${moved === 1 ? "" : "s"} move by more than 10%</div></div>`;
    $("fgx-bytype").innerHTML = `<table><tr><th>Problem</th><th>Planted</th><th>Found</th><th>Missed</th><th>False alarms</th></tr>${TYPES.map((k) => `<tr><td>${TYPE_NAME[k]}</td><td>${T[k].n}</td><td>${T[k].found}</td><td>${T[k].n - T[k].found ? `<span class="pill warn">${T[k].n - T[k].found}</span>` : 0}</td><td>${T[k].fa ? `<span class="pill bad">${T[k].fa}</span>` : 0}</td></tr>`).join("")}</table>`;
    $("fgx-list").innerHTML = `<table><tr><th>Project</th><th>Country</th><th>Technology</th><th>Status</th><th>Capacity (as entered)</th><th>Debt EUR m: entered → checked</th><th>Flags</th><th>Planted</th></tr>${res.map((r, i) => {
      const lab = DATA.labels.filter((l) => l.id === r.p.id), miss = lab.filter((l) => !l.hit).length, fa = r.c.flags.filter((f) => !f.planted).length;
      return `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${esc(r.p.name)}</b> <span class="mono small note">${r.p.id}</span></td><td>${esc(r.p.country)}</td><td>${TECH_NAME[r.p.tech] || esc(r.p.tech)}</td><td class="small">${esc(r.p.status)}</td><td class="mono">${esc(r.p.capacity_mw)} MW</td><td class="mono small">${fmtM(r.dA)} → ${Math.abs(r.dB - r.dA) > 0.1 * Math.max(r.dA, r.dB, 1) ? `<b>${fmtM(r.dB)}</b>` : fmtM(r.dB)}</td>
        <td>${r.c.flags.length ? r.c.flags.map((f) => `<span class="pill ${f.planted ? "warn" : "bad"}" title="${esc(TYPE_NAME[f.type])}">${f.type}</span>`).join(" ") : '<span class="pill good">clean</span>'}</td>
        <td class="small">${lab.length ? lab.map((l) => l.type).join(", ") : "none"}${miss ? ` <span class="pill warn">${miss} missed</span>` : ""}${fa ? ` <span class="pill bad">${fa} false</span>` : ""}</td></tr>`;
    }).join("")}</table>`;
    $("fgx-list").querySelectorAll("tr[data-i]").forEach((tr) => (tr.onclick = () => { sel = +tr.dataset.i; $("fgx-json").value = JSON.stringify(DATA.projects[sel], null, 1); recompute(); }));
    renderDetail(res[sel]);
  }
  function renderDetail(r) {
    const p = r.p, c = r.c, lab = DATA.labels.filter((l) => l.id === p.id);
    const row = (k, v) => `<tr><td class="small note">${k}</td><td class="mono">${v}</td></tr>`;
    $("fgx-card").innerHTML = `<div class="label">${esc(p.id)} · ${esc(p.status)}</div><h3 style="margin:0 0 8px">${esc(p.name)} · ${TECH_NAME[p.tech] || esc(p.tech)} · ${esc(p.country)}</h3>
      <table>${row("Capacity", `${esc(p.capacity_mw)} MW`)}${row("P50 / P90", `${Number(p.p50_mwh).toLocaleString("en-US")} / ${Number(p.p90_mwh).toLocaleString("en-US")} MWh/yr`)}${row("Yield check", esc(c.yieldNote))}${row("Capex", `EUR ${esc(p.capex_eur_m)} m (${Math.round(c.cpk).toLocaleString("en-US")} EUR/kW)`)}${row("Opex", `EUR ${esc(p.opex_eur_k_per_year)} k/yr`)}${row("Revenue", `${esc(p.revenue.type)} at ${esc(p.revenue.price_eur_mwh)} EUR/MWh`)}${row("Permit · grid · COD", `${esc(p.dates.permit || "n/a")} · ${esc(p.dates.grid_connection || "n/a")} · ${esc(p.dates.cod || "n/a")}`)}${row("Documents", esc((p.documents || []).join(", ") || "none"))}</table>
      ${p.note ? `<div class="small note" style="margin-top:8px">${esc(p.note)}</div>` : ""}`;
    const fixes = c.flags.filter((f) => f.fix).length;
    $("fgx-checks").innerHTML = `<div class="label">Checks</div>${c.flags.length ? c.flags.map((f) => `<div class="case ${f.planted ? "pass" : "fail"}"><span class="pill ${f.planted ? "warn" : "bad"}">${TYPE_NAME[f.type]}</span> <span class="mono small">${esc(f.field)}</span><div class="small" style="margin-top:4px">${esc(f.reason)}</div>${f.fix ? `<div class="small note">Proposed fix: ${esc(Object.entries(f.fix).map(([k, v]) => `${k} = ${+(+v).toFixed(3)}`).join(", "))}</div>` : ""}<div class="meta">${f.planted ? "matches a planted problem" : "nothing of this type was planted: false alarm"}</div></div>`).join("") : '<div class="case pass"><span class="pill good">no flags</span></div>'}
      ${lab.filter((l) => !l.hit).map((l) => `<div class="case fail"><span class="pill warn">missed</span> planted: ${esc(l.what)}</div>`).join("")}
      <div class="small note" style="margin-top:6px">Planted on this project: ${lab.length ? esc(lab.map((l) => l.what).join("; ")) : "nothing"}.</div>
      <div class="label" style="margin-top:14px">Indicative debt (simple sizing)</div>
      <table><tr><td class="small">As submitted</td><td class="mono">EUR ${fmtM(r.dA)} m</td></tr><tr><td class="small">After ${fixes} automatic fix${fixes === 1 ? "" : "es"}${c.fixed.p90adj < c.fixed.p90 ? " and the yield cap" : ""}</td><td class="mono">EUR ${fmtM(r.dB)} m</td></tr></table>
      <div class="small note">P90 revenue minus opex, divided by a DSCR of ${DEBT.dscr}, as a ${DEBT.years}-year annuity at ${DEBT.rate * 100}%, capped at ${DEBT.gearing * 100}% of capex. A yield above its band is capped at the band's top for this figure only. Yield, date, capex and document flags go back to the developer; only unit and P50 / P90 errors are fixed automatically.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("fgx-stats")) return;
    ORIG = build(); DATA = { projects: JSON.parse(JSON.stringify(ORIG.projects)), labels: ORIG.labels };
    $("fgx-json").value = JSON.stringify(DATA.projects[sel], null, 1);
    $("fgx-tol").oninput = recompute;
    $("fgx-run").onclick = () => {
      try { const o = JSON.parse($("fgx-json").value); if (!o.revenue || !o.dates || !(o.tech in CAPEX_BAND) || !(o.country in GHI)) throw new Error("needs revenue, dates, a tech of solar, wind or hydro, and one of the six countries"); o.id = DATA.projects[sel].id; o.note = undefined; DATA.projects[sel] = o; $("fgx-err").textContent = ""; recompute(); }
      catch (e) { $("fgx-err").textContent = "Could not read the JSON: " + e.message; }
    };
    $("fgx-reset").onclick = () => { DATA.projects[sel] = JSON.parse(JSON.stringify(ORIG.projects[sel])); $("fgx-json").value = JSON.stringify(DATA.projects[sel], null, 1); $("fgx-err").textContent = ""; recompute(); };
    recompute();
  });
})();
