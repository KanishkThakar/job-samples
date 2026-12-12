/* Activity data test set (demo). Ten synthetic source documents (electricity and gas bills, diesel invoices, freight
   records; scanned and digital), the correct quantity, unit and period for each, and a scorer that converts whatever
   unit a release reports into one unit per kind of activity, scores quantity, unit and period, and names unit errors
   by the factor they are off by. Conversion factors are exact definitions (1 kWh = 3.6 MJ, 1 US gallon = 3.785411784 L,
   1 mile = 1.609344 km, 1 short ton = 907.18474 kg). Suppliers, accounts and amounts are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TONMI = 0.90718474 * 1.609344; // tonne-km in one short ton-mile
  // unit -> [kind, factor to the canonical unit of that kind]
  const UNITS = { kwh: ["energy", 1], mwh: ["energy", 1000], gj: ["energy", 1000 / 3.6], mj: ["energy", 1 / 3.6], m3: ["gas volume", 1], l: ["liquid fuel", 1], usgal: ["liquid fuel", 3.785411784], tkm: ["freight", 1], tonmi: ["freight", TONMI], kva: ["power demand", 1], kw: ["power demand", 1] };
  const CANON = { energy: "kWh", "gas volume": "m3", "liquid fuel": "L", freight: "tkm", "power demand": "kVA" };
  const ALIAS = { kilowatthour: "kwh", kilowatthours: "kwh", megawatthour: "mwh", "m³": "m3", cubicmetre: "m3", cubicmetres: "m3", litre: "l", litres: "l", liter: "l", liters: "l", ltr: "l", gal: "usgal", gallon: "usgal", gallons: "usgal", usgallon: "usgal", usgallons: "usgal", tonnekm: "tkm", tonnekilometre: "tkm", tonnekilometres: "tkm", tkms: "tkm", tonmile: "tonmi", tonmiles: "tonmi", shorttonmile: "tonmi", shorttonmiles: "tonmi" };
  const unitKey = (u) => { const k = String(u || "").toLowerCase().replace(/[\s.\-_]/g, ""); return UNITS[k] ? k : ALIAS[k] || null; };
  const toCanon = (q, u) => { const k = unitKey(u); if (!k || typeof q !== "number" || !isFinite(q)) return null; return { kind: UNITS[k][0], value: q * UNITS[k][1] }; };
  const KNOWN = [[1000, "a factor of 1,000 (kWh and MWh, or kilo and mega, confused)"], [1000 / 3.6, "GJ and kWh confused"], [3.785411784, "US gallons and litres confused"], [TONMI, "short ton-miles reported as tonne-km"], [1 / 3.6, "MJ and kWh confused"]];
  const D = (id, kind, src, title, lines, exp) => ({ id, kind, src, title, lines, exp });
  const DOCS = [
    D("U1", "electricity", "digital", "Brightwater Power, tax invoice 9-30117", ["Billing period 01 Sep 2026 to 30 Sep 2026", "Meter 9-778201: previous read 184,220, current read 196,700", "Energy charge 12,480 kWh at 0.14 = 1,747.20", "Supply charge 30 days"], { quantity: 12480, unit: "kWh", period_start: "2026-09-01", period_end: "2026-09-30" }),
    D("U2", "electricity", "scanned", "Northpoint Energy, account 9-55102", ["PERIOD 01/08/2026 - 31/08/2026 (DD/MM/YYYY)", "TOTAL CONSUMPTION 38.6 MWh", "Peak 21.2 MWh   Off-peak 17.4 MWh"], { quantity: 38.6, unit: "MWh", period_start: "2026-08-01", period_end: "2026-08-31" }),
    D("U3", "electricity", "digital", "Kessel Grid Services, HT bill 9-10442", ["Period 1 Jul 2026 to 31 Jul 2026", "Maximum demand 210 kVA (contract 250 kVA)", "Units consumed 54,300 kWh", "Power factor 0.93"], { quantity: 54300, unit: "kWh", period_start: "2026-07-01", period_end: "2026-07-31" }),
    D("U4", "natural gas", "digital", "Coastal Gas, invoice 9-88004", ["Billing period 01 Oct 2026 to 31 Oct 2026", "Gas used 131.4 GJ", "Daily supply charge 31 days"], { quantity: 131.4, unit: "GJ", period_start: "2026-10-01", period_end: "2026-10-31" }),
    D("U5", "natural gas", "scanned", "Harlow Gas, account 9-20931", ["Read dates 14/09/2026 to 13/10/2026 (DD/MM/YYYY)", "Previous reading 3,977 m3 (estimated)", "Current reading 4,812 m3 (actual)"], { quantity: 835, unit: "m3", period_start: "2026-09-14", period_end: "2026-10-13" }),
    D("U6", "diesel", "digital", "Ridgeway Fuels, invoice 9-4410 (invoice date 31 Oct 2026)", ["Delivery 04 Oct 2026: diesel 3,200 L", "Delivery 19 Oct 2026: diesel 1,850 L", "Total due 5,050 L x 1.12 = 5,656.00"], { quantity: 5050, unit: "L", period_start: "2026-10-04", period_end: "2026-10-19" }),
    D("U7", "diesel", "scanned", "Fuel ticket from a US supplier, ticket 9-7713", ["DATE (MM/DD/YYYY) 11/02/2026", "ULTRA LOW SULFUR DIESEL 920.0 GAL", "Truck 9-12"], { quantity: 920, unit: "US gal", period_start: "2026-11-02", period_end: "2026-11-02" }),
    D("U8", "road freight", "digital", "Carrier record, shipment 9-AX221", ["Ship date 12 Oct 2026", "Gross weight 18.0 t", "Distance, North depot to East depot, 640 km"], { quantity: 11520, unit: "tkm", period_start: "2026-10-12", period_end: "2026-10-12" }),
    D("U9", "road freight", "scanned", "US carrier bill of lading 9-55810", ["SHIP DATE (MM/DD/YYYY) 10/20/2026", "WEIGHT 22 SHORT TONS", "MILES 410"], { quantity: +(22 * 410 * TONMI).toFixed(1), unit: "tkm", period_start: "2026-10-20", period_end: "2026-10-20" }),
    D("U10", "electricity", "digital", "Brightwater Power, tax invoice 9-31502", ["Billing period 15 Sep 2026 to 14 Nov 2026", "Consumption this period 21,600 kWh", "Adjustment for prior estimate (July) -1,150 kWh", "Billed on 20,450 kWh"], { quantity: 21600, unit: "kWh", period_start: "2026-09-15", period_end: "2026-11-14" }),
  ];
  const WHY = { U2: "Reported in MWh with day-first dates.", U3: "A demand figure in kVA sits next to the energy figure.", U4: "Energy in GJ, not kWh.", U5: "Consumption is the difference of two readings.", U6: "Two deliveries; the invoice date is not the activity period.", U7: "US gallons and a month-first date.", U9: "Short tons and miles; freight is reported in tonne-km.", U10: "A prior-period adjustment is not this period's activity." };
  const rel = (o) => Object.fromEntries(DOCS.map((d) => [d.id, { ...d.exp, ...(o[d.id] || {}) }]));
  const RELEASES = {
    "Collection agent v1 (synthetic)": rel({ U2: { quantity: 38.6, unit: "kWh", period_start: "2026-01-08" }, U3: { quantity: 210, unit: "kVA" }, U4: { quantity: 131.4, unit: "kWh" }, U5: { quantity: 4812 }, U7: { quantity: 920, unit: "L" }, U9: { quantity: 9020, unit: "tkm" }, U10: { quantity: 20450 } }),
    "Collection agent v2 (synthetic)": rel({ U2: { quantity: 38600, unit: "kWh" }, U4: { quantity: 36500, unit: "kWh" }, U7: { quantity: 920, unit: "US gal" }, U6: { period_start: "2026-10-31", period_end: "2026-10-31" }, U9: { quantity: 9020, unit: "tkm" }, U10: { period_start: "2026-09-01", period_end: "2026-11-30" } }),
  };
  function scoreOne(d, o) {
    const g = toCanon(d.exp.quantity, d.exp.unit), r = o ? toCanon(+o.quantity, o.unit) : null;
    const res = { d, o, g, r, unitErr: null };
    if (!o) return { ...res, qty: false, unit: false, start: false, end: false, note: "no output" };
    if (!r) { res.unitErr = `unknown unit "${o.unit}"`; return { ...res, qty: false, unit: false, start: o.period_start === d.exp.period_start, end: o.period_end === d.exp.period_end }; }
    const qty = r.kind === g.kind && Math.abs(r.value - g.value) <= 0.005 * g.value;
    if (r.kind !== g.kind) res.unitErr = `${o.unit} measures ${r.kind}, this document needs ${g.kind}`;
    else if (!qty) { const ratio = r.value / g.value; const hit = KNOWN.find(([f]) => Math.abs(ratio / f - 1) < 0.01 || Math.abs(ratio * f - 1) < 0.01); if (hit) res.unitErr = hit[1]; }
    return { ...res, qty, unit: r.kind === g.kind && !res.unitErr, start: o.period_start === d.exp.period_start, end: o.period_end === d.exp.period_end };
  }
  const fmt = (v) => (+(+v).toFixed(2)).toLocaleString("en-US", { maximumFractionDigits: 2 });
  function score(out) {
    const rows = DOCS.map((d) => scoreOne(d, out[d.id]));
    rows.forEach((r) => (r.pass = r.qty && r.unit && r.start && r.end));
    return rows;
  }
  const bar = (label, ok, n, good) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${label}</span><span class="mono">${ok}/${n}</span></div><div class="bar"><span style="width:${n ? (100 * ok) / n : 0}%;background:${ok === n ? "var(--good)" : good}"></span></div></div>`;
  function render(rows) {
    const pass = rows.filter((r) => r.pass).length, unitErrs = rows.filter((r) => r.unitErr), qtyWrong = rows.filter((r) => !r.qty && !r.unitErr).length;
    const groups = (key) => { const m = {}; rows.forEach((r) => { const k = r.d[key]; m[k] = m[k] || [0, 0]; m[k][1]++; if (r.pass) m[k][0]++; }); return Object.entries(m).map(([k, [a, n]]) => bar(esc(k), a, n, "var(--warn)")).join(""); };
    let h = `<div class="grid3"><div class="card"><div class="label">Documents fully right</div><div class="stat">${pass}/${rows.length}</div></div>
      <div class="card"><div class="label">Unit errors flagged</div><div class="stat" style="color:${unitErrs.length ? "var(--bad)" : "var(--good)"}">${unitErrs.length}</div><div class="note">Wrong kind of unit, or a quantity off by a known conversion factor.</div></div>
      <div class="card"><div class="label">Other quantity errors</div><div class="stat">${qtyWrong}</div><div class="note">Right unit, wrong number: a misread or the wrong line.</div></div></div>
      <div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Accuracy by field</div>${bar("Quantity (converted)", rows.filter((r) => r.qty).length, rows.length, "var(--accent)")}${bar("Unit", rows.filter((r) => r.unit).length, rows.length, "var(--accent)")}${bar("Period start", rows.filter((r) => r.start).length, rows.length, "var(--accent)")}${bar("Period end", rows.filter((r) => r.end).length, rows.length, "var(--accent)")}</div>
      <div class="card"><div class="label">Pass rate by source</div>${groups("src")}</div><div class="card"><div class="label">Pass rate by activity</div>${groups("kind")}</div></div>`;
    h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Doc</th><th>Expected</th><th>Release</th><th>Converted</th><th>Result</th></tr>${rows.map((r) => {
      const e = r.d.exp, o = r.o || {};
      const probs = [r.unitErr ? `<span class="pill bad">unit error</span> ${esc(r.unitErr)}` : "", !r.qty && !r.unitErr ? `<span class="pill warn">quantity</span> off by ${r.r && r.r.kind === r.g.kind ? fmt(r.r.value - r.g.value) + " " + CANON[r.g.kind] : "?"}` : "", !r.start || !r.end ? `<span class="pill warn">period</span> ${esc(o.period_start)} to ${esc(o.period_end)}` : ""].filter(Boolean).join("<br>");
      return `<tr><td class="mono">${r.d.id}<div class="note">${r.d.src}</div></td><td class="small">${fmt(e.quantity)} ${esc(e.unit)}<br>${e.period_start} to ${e.period_end}</td><td class="small">${esc(o.quantity)} ${esc(o.unit)}</td><td class="mono small">${r.r ? fmt(r.r.value) + " " + CANON[r.r.kind] : "-"}<div class="note">gold ${fmt(r.g.value)} ${CANON[r.g.kind]}</div></td><td class="small">${r.pass ? '<span class="pill good">right</span>' : probs}</td></tr>`;
    }).join("")}</table></div>`;
    return h;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("uc-docs").innerHTML = DOCS.map((d) => `<div class="case ${d.src === "scanned" ? "uc-scan" : ""}"><div class="meta">${d.id} · ${esc(d.kind)} · ${d.src}${WHY[d.id] ? " · " + esc(WHY[d.id]) : ""}</div><b>${esc(d.title)}</b>${d.lines.map((l) => `<div class="small mono">${esc(l)}</div>`).join("")}</div>`).join("");
    const tabs = document.getElementById("uc-tabs"), ta = document.getElementById("uc-ta"), out = document.getElementById("uc-out"), msg = document.getElementById("uc-msg");
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const draw = () => { tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); };
    const run = () => { let o; try { o = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; } out.innerHTML = render(score(o)); };
    const pick = (n) => { cur = n; ta.value = JSON.stringify(RELEASES[n] || Object.fromEntries(DOCS.map((d) => [d.id, { quantity: null, unit: "", period_start: "", period_end: "" }])), null, 1); draw(); run(); };
    tabs.onclick = (e) => { const b = e.target.closest("button"); if (b) pick(b.dataset.n); };
    document.getElementById("uc-go").onclick = run;
    pick(cur);
  });
})();
