/* Rooftop assessment test set (demo). Ten invented commercial roofs with dimensions, exclusions, orientation, shading,
   roof life, lease clauses and tariffs. The correct assessment (usable area, specific yield, annual energy, lease term,
   break year, bankability flags and decision) is computed from the data, and two synthetic releases are scored against
   it with the shared release scorer. Every building, clause, tariff, yield and rule threshold is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SETBACK = 1.0, M2_PER_KWP = 6.0;                       // edge strip kept clear (m); layout density (synthetic)
  const ORIENT = { "flat, east-west racking": 0.93, south: 1.0, "south-west": 0.96, east: 0.85, north: 0.62 }; // synthetic factors
  const RULES = { minKwp: 50, maxShade: 0.25, minLease: 20, minRoofLife: 10, earlyBreak: 15, lowYield: 800 };
  const S = (id, name, L, W, excl, orient, shade, base, roofLife, tariff, lease) => ({ id, name, L, W, excl, orient, shade, base, roofLife, tariff, lease });
  const SITES = [
    S("S1", "Unit 3, Vexmoor Trade Park", 60, 40, [["rooflights", 120]], "flat, east-west racking", 0.03, 1000, 30, 95,
      { term: 25, brk: null, text: ["3.1 The Term is 25 years from the Commencement Date.", "8.2 The Tenant shall keep the panels in good repair."] }),
    S("S2", "Qorbin cold store", 70, 45, [["plant deck", 90], ["rooflights", 150]], "flat, east-west racking", 0.04, 1000, 28, 92,
      { term: 25, brk: 10, text: ["3.1 The Term is 25 years from the Commencement Date.", "9.4 The Landlord may end this Lease on the 10th anniversary of the Commencement Date by giving 12 months' notice."] }),
    S("S3", "Zelvara print works", 55, 38, [["rooflights", 100]], "south", 0.05, 1000, 26, 98,
      { term: 15, brk: null, text: ["2.1 The Term is 15 years from the Commencement Date.", "14.3 The Tenant may ask to renew for a further 10 years; the Landlord may refuse."] }),
    S("S4", "Brannoch distribution hub", 80, 50, [["plant room", 120], ["six HVAC units", 36], ["rooflights", 300]], "flat, east-west racking", 0.02, 1000, 32, 90,
      { term: 25, brk: null, text: ["3.1 The Term is 25 years.", "Schedule 2: the plant room and HVAC units are excluded from the Licensed Area."] }),
    S("S5", "Quellstead depot", 50, 30, [["rooflights", 60]], "south", 0.31, 1000, 25, 96,
      { term: 25, brk: null, text: ["3.1 The Term is 25 years.", "Survey note: a neighbouring tower shades the west half after 14:00."] }),
    S("S6", "Tavrin workshop", 18, 12, [], "south", 0.0, 1000, 30, 105,
      { term: 25, brk: null, text: ["3.1 The Term is 25 years."] }),
    S("S7", "Morvane retail shed", 48, 30, [["rooflights", 40]], "east", 0.05, 900, 27, 94,
      { term: 25, brk: null, text: ["3.1 The Term is 25 years."] }),
    S("S8", "Drexholm warehouse", 65, 42, [["rooflights", 130]], "flat, east-west racking", 0.03, 1000, 8, 93,
      { term: 25, brk: null, text: ["3.1 The Term is 25 years.", "Survey: membrane 22 years old, about 8 years of life left. Membrane warranty 15 years from the 2004 refit (expired)."] }),
    S("S9", "Pelgrove food plant", 75, 40, [["plant room", 80], ["rooflights", 200]], "flat, east-west racking", 0.04, 1000, 18, 91,
      { term: 25, brk: null, text: ["3.1 The Term is 25 years.", "Survey: roof covering has about 18 years of life left."] }),
    S("S10", "Ostrava Lane school annex", 40, 28, [["rooflights", 30]], "south-west", 0.06, 1100, 30, 100,
      { term: 25, brk: 20, text: ["3.1 The Term is 25 years.", "9.1 Either party may end this Lease on the 20th anniversary."] }),
  ];
  const r1 = (x) => Math.round(x * 10) / 10;
  // The assessment, computed from the site data. `o` overrides inputs to simulate a release that misread something.
  function assess(s, o = {}) {
    const x = { ...s, ...o, lease: { ...s.lease, ...(o.lease || {}) } };
    const gross = x.L * x.W, strip = 2 * (x.L + x.W) * SETBACK - 4 * SETBACK * SETBACK, excl = x.excl.reduce((a, e) => a + e[1], 0);
    const area = gross - strip - excl, kwp = area / M2_PER_KWP, sy = x.base * ORIENT[x.orient] * (1 - x.shade), mwh = (kwp * sy) / 1000;
    const flags = [];
    if (kwp < RULES.minKwp) flags.push("too_small");
    if (x.shade > RULES.maxShade) flags.push("heavy_shade");
    if (x.lease.term < RULES.minLease) flags.push("lease_short");
    if (x.roofLife < RULES.minRoofLife) flags.push("roof_end_of_life");
    const reject = flags.length > 0;
    if (x.lease.brk != null && x.lease.brk < RULES.earlyBreak) flags.push("early_break");
    if (x.roofLife >= RULES.minRoofLife && x.roofLife < x.lease.term) flags.push("reroof_needed");
    if (sy < RULES.lowYield) flags.push("low_yield");
    return { usable_area_m2: r1(area), lease_term_years: x.lease.term, break_year: x.lease.brk, specific_yield: Math.round(sy), annual_mwh: r1(mwh),
      decision: reject ? "reject" : flags.length ? "flag" : "accept", flags, _kwp: r1(kwp), _rev: Math.round(mwh * x.tariff) };
  }
  const pub = (a) => Object.fromEntries(Object.entries(a).filter(([k]) => k[0] !== "_"));
  const GOLD = Object.fromEntries(SITES.map((s) => [s.id, assess(s)]));
  const CASES = SITES.map((s) => ({ id: s.id, title: s.name, s, tags: [{ S1: "clean", S2: "lease clause", S3: "lease clause", S4: "roof area", S5: "shading", S6: "size", S7: "yield", S8: "roof condition", S9: "roof condition", S10: "clean" }[s.id]],
    why: { S2: "The break option sits in clause 9.4, far from the term in clause 3.1.", S3: "A renewal the landlord may refuse is not part of the term.", S4: "Plant, HVAC units and rooflights are not usable area.", S7: "An east-facing roof yields less than a south-facing one.", S8: "The expired membrane warranty is not the remaining roof life." }[s.id],
    expected: pub(GOLD[s.id]) }));
  const FIELDS = [
    { key: "usable_area_m2", label: "Usable roof area (m²)", type: "num", tolPct: 2 },
    { key: "lease_term_years", label: "Lease term (years)", type: "num" },
    { key: "break_year", label: "First break year", type: "num" },
    { key: "specific_yield", label: "Specific yield (kWh/kWp/yr)", type: "num", tolPct: 3 },
    { key: "annual_mwh", label: "Annual energy (MWh)", type: "num", tolPct: 3 },
    { key: "decision", label: "Decision", type: "label", critical: true },
    { key: "flags", label: "Bankability flags", type: "set" },
  ];
  // Synthetic releases: assessments computed from misread inputs, with small rounding noise on clean sites.
  const misreads = {
    "Assessor v1 (synthetic)": { S2: { lease: { brk: null } }, S3: { lease: { term: 25 } }, S4: { excl: [] }, S7: { orient: "south" } },
    "Assessor v2 (synthetic)": { S7: { orient: "south" }, S8: { roofLife: 15 } },
  };
  const FULL = {}; const RELEASES = {};
  for (const [name, mis] of Object.entries(misreads)) {
    FULL[name] = Object.fromEntries(SITES.map((s) => [s.id, assess(s, mis[s.id] || {})]));
    RELEASES[name] = Object.fromEntries(SITES.map((s, i) => { const a = pub(FULL[name][s.id]); if (!mis[s.id]) a.usable_area_m2 = r1(a.usable_area_m2 * (1 + ((i % 3) - 1) * 0.004)); return [s.id, a]; }));
  }
  function portfolio(as) {
    const pool = SITES.filter((s) => as[s.id].decision !== "reject");
    return { n: pool.length, kwp: pool.reduce((a, s) => a + as[s.id]._kwp, 0), mwh: pool.reduce((a, s) => a + as[s.id].annual_mwh, 0), rev: pool.reduce((a, s) => a + as[s.id]._rev, 0), ids: pool.map((s) => s.id) };
  }
  const site = (c) => { const s = c.s; return `<b>${esc(s.name)}</b><div class="small">Roof ${s.L} m × ${s.W} m · exclusions: ${s.excl.length ? s.excl.map((e) => `${esc(e[0])} ${e[1]} m²`).join(", ") : "none"} · ${esc(s.orient)} · shading ${Math.round(s.shade * 100)}% · zone base yield ${s.base} kWh/kWp · roof life left ${s.roofLife} yrs · tariff $${s.tariff}/MWh</div><div class="small mono" style="margin-top:4px">${s.lease.text.map(esc).join("<br>")}</div>`; };
  window.addEventListener("DOMContentLoaded", () => {
    const g = portfolio(GOLD);
    const row = (name, p) => `<tr><td>${esc(name)}</td><td class="mono">${p.n} (${p.ids.join(", ")})</td><td class="mono">${Math.round(p.kwp).toLocaleString()}</td><td class="mono">${Math.round(p.mwh).toLocaleString()}</td><td class="mono">$${p.rev.toLocaleString()}</td><td>${name === "Correct assessment" ? "" : `<span class="pill ${p.mwh > g.mwh ? "bad" : "warn"}">${p.mwh >= g.mwh ? "+" : ""}${(100 * (p.mwh / g.mwh - 1)).toFixed(1)}% energy</span>`}</td></tr>`;
    document.getElementById("lo-rules").innerHTML = `<p class="small">Usable area = roof − a ${SETBACK} m edge strip − exclusions. Size = area ÷ ${M2_PER_KWP} m² per kWp. Specific yield = zone base yield × orientation factor (${Object.entries(ORIENT).map(([k, v]) => `${esc(k)} ${v}`).join(", ")}) × (1 − shading). <b>Reject</b> if under ${RULES.minKwp} kWp, shading over ${RULES.maxShade * 100}%, lease under ${RULES.minLease} years or roof life under ${RULES.minRoofLife} years. <b>Flag</b> a break option before year ${RULES.earlyBreak}, roof life shorter than the lease, or specific yield under ${RULES.lowYield}.</p>`;
    document.getElementById("lo-pool").innerHTML = `<div class="label">Pooled portfolio: sites not rejected</div><div class="tablewrap"><table><tr><th>Assessment</th><th>Sites in the pool</th><th>kWp</th><th>MWh/yr</th><th>Revenue/yr</th><th></th></tr>${row("Correct assessment", g)}${Object.keys(FULL).map((n) => row(n, portfolio(FULL[n]))).join("")}</table></div>`;
    ReleaseScorer.mount({ mount: "lo-scorer", slug: "lorica-rooftops", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: site,
      criticalLabel: "Wrong decision", criticalNote: "Accept, flag or reject. A site accepted or flagged when it should be rejected goes into the pool.",
      confusion: { field: "decision", labels: ["accept", "flag", "reject"], note: "Rows: correct decision. Columns: the release. Above the diagonal is too cautious; below it lets a site through." } });
  });
})();
