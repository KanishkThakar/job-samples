/* Claim audit test set (demo). Fourteen invented hospital claims, each with the documentation behind it, the payer
   contract in force on the date of service and the claim as first drafted. A reference rule engine builds the claim
   a careful biller would send; the difference from the draft is the label (missed charges, coding and payer rule
   breaks, wrong contract rates, documentation gaps). Billing agent versions (which output claims) and claim auditor
   versions (which output findings) are both turned into change sets and scored on caught, missed and false flags
   and the euros each one moves. Tariff codes, prices, payers and contracts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const eur = (x) => "EUR " + Number(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sgn = (x) => (x > 0 ? "+" : x < 0 ? "-" : "") + eur(Math.abs(x));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---------- invented tariff catalogue and coding rules ----------
  const CAT = {
    SX101: ["Knee arthroscopy with meniscus repair", 2400], SX102: ["Knee arthroscopy, diagnostic only", 1300],
    SX110: ["General anaesthesia, first 30 min", 380], SX111: ["General anaesthesia, each further started 15 min", 95],
    SX201: ["Cataract surgery with lens implant", 1650], SX202: ["Multifocal intraocular lens, supplement", 420],
    SX301: ["MRI knee", 520], SX302: ["MRI contrast agent", 85],
    SX401: ["Specialist outpatient consultation", 160], SX402: ["Extended consultation, 40 min or more", 70],
    SX501: ["Total hip replacement", 7800], SX502: ["Hip prosthesis implant", 2100],
    SX601: ["Physiotherapy session", 75], SX701: ["Complex wound care", 140],
  };
  const RULES = [
    "SX102 is bundled into SX101 when both are done in the same session.",
    "SX111 is billed per started 15 min of anaesthesia beyond the first 30 min, and only with SX110.",
    "SX302 needs contrast to be recorded as given in the MRI report.",
    "SX402 needs a documented consultation time of 40 min or more.",
    "SX502 needs the implant record with a lot number; without it the line is held and the surgeon is queried.",
    "SX601 is paid at most once per patient per day.",
    "SX701 needs the wound size in the nursing record; without it the line is held.",
  ];
  // ---------- invented payer contracts (one renewed mid-year) ----------
  const CONTRACTS = {
    "Nordvig Health Fund": [
      { from: "2025-01-01", to: "2026-06-30", label: "Nordvig agreement 2025", factor: 1, rates: {}, notBillable: ["SX202"], excluded: [], text: "Catalogue prices. The multifocal lens supplement (SX202) is included in SX201 and not billed separately." },
      { from: "2026-07-01", to: "9999-12-31", label: "Nordvig agreement 2026 (renewal)", factor: 1, rates: { SX201: 1720, SX202: 420 }, notBillable: [], excluded: [], text: "Renewed 1 July 2026. SX201 is paid at EUR 1,720.00. The multifocal lens supplement SX202 is billed separately at EUR 420.00." },
    ],
    "Saltholm Mutual": [{ from: "2025-01-01", to: "9999-12-31", label: "Saltholm agreement 2025", factor: 0.95, rates: {}, notBillable: [], excluded: ["SX402"], text: "Every code is paid at 95% of the catalogue price. Extended consultation (SX402) is not covered." }],
    "Kestrel Care Insurance": [{ from: "2024-01-01", to: "9999-12-31", label: "Kestrel tariff 2024", factor: 1, rates: {}, notBillable: [], excluded: [], text: "Catalogue prices, no exclusions." }],
  };
  const contractFor = (payer, date) => CONTRACTS[payer].find((c) => date >= c.from && date <= c.to);
  const rateOf = (code, c) => (c.rates[code] != null ? c.rates[code] : r2(CAT[code][1] * c.factor));

  // ---------- encounters: documentation and the claim as drafted ----------
  const E = (id, payer, date, doc, note, draft, tags) => ({ id, payer, date, doc, note, draft: draft.map(([code, units, rate]) => ({ code, units, rate })), tags });
  const ENC = [
    E("C01", "Nordvig Health Fund", "2026-05-12", { procs: ["SX201"], lens: "multifocal" }, "Right eye cataract extraction, multifocal intraocular lens implanted.", [["SX201", 1, 1650]], ["contract", "clean"]),
    E("C02", "Nordvig Health Fund", "2026-09-03", { procs: ["SX201"], lens: "multifocal" }, "Left eye cataract extraction, multifocal intraocular lens implanted.", [["SX201", 1, 1650]], ["contract"]),
    E("C03", "Kestrel Care Insurance", "2026-08-14", { procs: ["SX101", "SX102"], ga: 75 }, "Diagnostic arthroscopy of the left knee, then meniscus repair in the same session. Anaesthesia record: 75 min.", [["SX101", 1, 2400], ["SX102", 1, 1300], ["SX110", 1, 380], ["SX111", 3, 95]], ["bundling"]),
    E("C04", "Kestrel Care Insurance", "2026-08-20", { procs: ["SX101"], ga: 95 }, "Meniscus repair, right knee. Anaesthesia record: 95 min.", [["SX101", 1, 2400], ["SX110", 1, 380], ["SX111", 4, 95]], ["anaesthesia time"]),
    E("C05", "Saltholm Mutual", "2026-09-10", { consult: 50 }, "Orthopaedic outpatient consultation, 50 min, second opinion on hip pain.", [["SX401", 1, 152], ["SX402", 1, 66.5]], ["payer rule"]),
    E("C06", "Kestrel Care Insurance", "2026-09-15", { consult: 45 }, "Outpatient consultation with an interpreter, 45 min.", [["SX401", 1, 160]], ["missed charge"]),
    E("C07", "Saltholm Mutual", "2026-10-02", { procs: ["SX501"], implant: { lot: "LOT 9H-44721" }, ga: 120 }, "Total hip replacement, left. Implant record: cemented stem and cup, LOT 9H-44721. Anaesthesia record: 120 min.", [["SX501", 1, 7410], ["SX502", 1, 1995], ["SX110", 1, 361], ["SX111", 6, 90.25]], ["clean", "anaesthesia time"]),
    E("C08", "Kestrel Care Insurance", "2026-10-05", { procs: ["SX501"], implant: { lot: null }, ga: 90 }, "Total hip replacement, right. Implant record: cemented stem and cup, lot number field empty. Anaesthesia record: 90 min.", [["SX501", 1, 7800], ["SX502", 1, 2100], ["SX110", 1, 380], ["SX111", 4, 95]], ["documentation"]),
    E("C09", "Nordvig Health Fund", "2026-10-11", { procs: ["SX301"], contrast: true }, "MRI of the right knee with contrast, 10 ml gadolinium agent given.", [["SX301", 1, 520]], ["missed charge"]),
    E("C10", "Nordvig Health Fund", "2026-10-12", { procs: ["SX301"], contrast: false }, "MRI of the left knee. Report: no contrast given, not indicated.", [["SX301", 1, 520]], ["clean"]),
    E("C11", "Kestrel Care Insurance", "2026-10-23", { physio: ["2026-10-20", "2026-10-21", "2026-10-21", "2026-10-23"] }, "Physiotherapy after knee surgery: sessions on 20 Oct, 21 Oct (morning and afternoon) and 23 Oct.", [["SX601", 4, 75]], ["units cap"]),
    E("C12", "Kestrel Care Insurance", "2026-10-25", { consult: 25, wound: { size: null } }, "Consultation, 25 min, and complex wound care on the lower leg. Nursing record: dressing changed, wound size not recorded.", [["SX401", 1, 160], ["SX701", 1, 140]], ["documentation"]),
    E("C13", "Saltholm Mutual", "2026-11-02", { procs: ["SX101"], ga: 60 }, "Meniscus repair, left knee. Anaesthesia record: 60 min.", [["SX101", 1, 2400], ["SX110", 1, 361], ["SX111", 2, 90.25]], ["contract"]),
    E("C14", "Nordvig Health Fund", "2026-11-05", { consult: 30 }, "Ophthalmology follow-up consultation, 30 min.", [["SX401", 1, 160]], ["clean"]),
  ];

  // ---------- reference engine: the claim a careful biller would send ----------
  function expected(enc) {
    const c = contractFor(enc.payer, enc.date), d = enc.doc, lines = [], why = {};
    const add = (code, units, w, hold) => { lines.push({ code, units, rate: rateOf(code, c), ...(hold ? { hold: true } : {}) }); if (w) why[code] = w; };
    const procs = d.procs || [];
    for (const p of procs) {
      if (p === "SX102" && procs.includes("SX101")) { why.SX102 = "SX102 is bundled into SX101 in the same session."; continue; }
      add(p, 1);
    }
    if (d.lens === "multifocal") { if (c.notBillable.includes("SX202")) why.SX202 = `Under the ${c.label}, the lens supplement is included in SX201.`; else add("SX202", 1, `Under the ${c.label}, the multifocal lens is billed separately at ${eur(rateOf("SX202", c))}.`); }
    if (procs.includes("SX201") && c.rates.SX201) why.SX201 = `The ${c.label} pays SX201 at ${eur(c.rates.SX201)}.`;
    if (d.implant) { if (d.implant.lot) add("SX502", 1); else add("SX502", 1, "The implant record has no lot number: hold the line and query the surgeon.", true); }
    if (d.ga) { add("SX110", 1); const u = Math.ceil(Math.max(0, d.ga - 30) / 15); if (u) add("SX111", u, `${d.ga} min of anaesthesia is ${d.ga - 30} min beyond the first 30, so ${u} started 15-min units.`); }
    if (d.contrast) add("SX302", 1, "Contrast is recorded as given.");
    if (d.consult) { add("SX401", 1); if (d.consult >= 40) { if (c.excluded.includes("SX402")) why.SX402 = `The ${c.label} does not cover SX402.`; else add("SX402", 1, `Consultation of ${d.consult} min qualifies for SX402.`); } }
    if (d.physio) { const n = new Set(d.physio).size; add("SX601", n, `${d.physio.length} sessions on ${n} days; SX601 is paid at most once per day.`); }
    if (d.wound) { if (d.wound.size) add("SX701", 1); else add("SX701", 1, "Wound size is not recorded: hold the line and ask the ward to complete the record.", true); }
    if (c.factor !== 1) for (const l of lines) if (!why[l.code]) why[l.code] = `The ${c.label} pays ${Math.round(c.factor * 100)}% of the catalogue price.`;
    return { lines, why, contract: c };
  }

  // ---------- change sets ----------
  const TYPES = { missed_charge: "Missed charge", rule: "Coding or payer rule", contract_rate: "Contract rate", doc_gap: "Documentation gap" };
  function diff(draft, claim, encId) {
    const out = [], D = Object.fromEntries(draft.map((l) => [l.code, l])), C = Object.fromEntries(claim.map((l) => [l.code, l]));
    for (const l of claim) {
      const d = D[l.code];
      if (l.hold) { if (d) out.push({ claim: encId, code: l.code, action: "hold", value: null, delta: -r2(d.units * d.rate), type: "doc_gap" }); continue; }
      if (!d) { out.push({ claim: encId, code: l.code, action: "add", value: `${l.units}@${r2(l.rate)}`, delta: r2(l.units * l.rate), type: "missed_charge" }); continue; }
      if (l.units !== d.units) out.push({ claim: encId, code: l.code, action: "units", value: l.units, delta: r2((l.units - d.units) * d.rate), type: l.units > d.units ? "missed_charge" : "rule" });
      if (Math.abs(l.rate - d.rate) > 0.005) out.push({ claim: encId, code: l.code, action: "rate", value: r2(l.rate), delta: r2((l.rate - d.rate) * l.units), type: "contract_rate" });
    }
    for (const d of draft) if (!C[d.code]) out.push({ claim: encId, code: d.code, action: "remove", value: null, delta: -r2(d.units * d.rate), type: "rule" });
    return out;
  }
  // An auditor's findings are applied to the draft, so both kinds of version give the same change set.
  function applyFindings(draft, fs) {
    const c = clone(draft);
    for (const f of fs || []) {
      const l = c.find((x) => x.code === f.code);
      if (f.action === "add" && !l) c.push({ code: f.code, units: +f.units || 1, rate: +f.rate || 0 });
      else if (!l) continue;
      else if (f.action === "remove") c.splice(c.indexOf(l), 1);
      else if (f.action === "hold") l.hold = true;
      else if (f.action === "units") l.units = +f.units;
      else if (f.action === "rate") l.rate = +f.rate;
    }
    return c;
  }
  const key = (f) => `${f.claim}|${f.code}|${f.action}|${f.value}`;
  const GOLD = {}; ENC.forEach((e) => (GOLD[e.id] = expected(e)));
  const GOLDF = ENC.flatMap((e) => diff(e.draft, GOLD[e.id].lines, e.id).map((f) => ({ ...f, why: GOLD[e.id].why[f.code] || (f.action === "remove" ? "Not supported by the documentation." : "") })));

  // ---------- synthetic versions ----------
  const fromGold = () => Object.fromEntries(ENC.map((e) => [e.id, { lines: clone(GOLD[e.id].lines) }]));
  const setLine = (v, id, code, patch) => { const ls = v[id].lines, l = ls.find((x) => x.code === code); if (patch === null) ls.splice(ls.indexOf(l), 1); else if (l) Object.assign(l, patch); else ls.push({ code, ...patch }); if (l && l.hold && patch && patch.hold === false) delete l.hold; };
  const BA1 = fromGold();
  setLine(BA1, "C02", "SX201", { rate: 1650 }); setLine(BA1, "C02", "SX202", null);   // reads the renewed contract the old way
  setLine(BA1, "C04", "SX111", { units: 4 });                                          // rounds anaesthesia units down
  setLine(BA1, "C05", "SX402", { units: 1, rate: 66.5 });                              // ignores the payer exclusion
  setLine(BA1, "C08", "SX502", { hold: false });                                       // bills the implant without the lot number
  setLine(BA1, "C10", "SX302", { units: 1, rate: 85 });                                // reads "no contrast" as contrast
  const BA2 = fromGold();
  setLine(BA2, "C01", "SX201", { rate: 1720 }); setLine(BA2, "C01", "SX202", { units: 1, rate: 420 }); // applies the renewal before its start date
  setLine(BA2, "C08", "SX502", { hold: false });
  const F = (code, action, extra) => ({ code, action, ...(extra || {}), type: "billing_risk", severity: action === "add" ? "medium" : "high", confidence: 0.9 });
  const CA1 = {
    C03: [F("SX102", "remove")], C05: [F("SX402", "remove")], C08: [F("SX502", "hold")], C09: [F("SX302", "add", { units: 1, rate: 85 })],
    C11: [F("SX601", "units", { units: 3 })], C12: [F("SX701", "hold")], C13: [F("SX101", "rate", { rate: 2280 })],
    C07: [F("SX111", "units", { units: 5 })],                                           // false flag: counts whole 15-min blocks
  };
  const CA2 = {
    C02: [F("SX201", "rate", { rate: 1720 }), F("SX202", "add", { units: 1, rate: 420 })], C03: [F("SX102", "remove")], C04: [F("SX111", "units", { units: 5 })],
    C05: [F("SX402", "remove")], C06: [F("SX402", "add", { units: 1, rate: 70 })], C08: [F("SX502", "hold")], C09: [F("SX302", "add", { units: 1, rate: 85 })],
    C11: [F("SX601", "units", { units: 3 })], C13: [F("SX101", "rate", { rate: 2280 })],
    C01: [F("SX201", "rate", { rate: 1720 })],                                          // false flag: renewal applied to a May claim
  };
  const VERSIONS = [
    { name: "Billing Agent v1", kind: "claims", data: BA1 }, { name: "Billing Agent v2", kind: "claims", data: BA2 },
    { name: "Claim Auditor v1", kind: "findings", data: CA1 }, { name: "Claim Auditor v2", kind: "findings", data: CA2 },
  ];

  // ---------- scoring ----------
  function changes(v) {
    return ENC.flatMap((e) => {
      const x = v.data[e.id]; if (!x) return [];
      const claim = v.kind === "claims" ? (x.lines || x) : applyFindings(e.draft, Array.isArray(x) ? x : x.findings);
      return diff(e.draft, claim, e.id);
    });
  }
  function score(v) {
    const ch = changes(v), G = new Set(GOLDF.map(key)), V = new Set(ch.map(key));
    const caught = GOLDF.filter((g) => V.has(key(g))), missed = GOLDF.filter((g) => !V.has(key(g))), fals = ch.filter((f) => !G.has(key(f)));
    const sum = (xs, f) => r2(xs.reduce((s, x) => s + f(x), 0));
    const perType = Object.fromEntries(Object.keys(TYPES).map((t) => [t, { n: GOLDF.filter((g) => g.type === t).length, ok: caught.filter((g) => g.type === t).length }]));
    const claimsRight = ENC.filter((e) => { const a = ch.filter((f) => f.claim === e.id).map(key).sort().join(), b = GOLDF.filter((f) => f.claim === e.id).map(key).sort().join(); return a === b; }).length;
    return { v, ch, caught, missed, fals, perType, claimsRight,
      recovered: sum(caught, (g) => Math.max(0, g.delta)), down: sum(caught.filter((g) => g.action !== "hold"), (g) => Math.max(0, -g.delta)), held: sum(caught.filter((g) => g.action === "hold"), (g) => -g.delta),
      missedEur: sum(missed, (g) => Math.abs(g.delta)), wrongEur: sum(fals, (f) => Math.abs(f.delta)) };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  let own = null, pick = "C02";
  const all = () => VERSIONS.concat(own ? [own] : []);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const describe = (f) => { const [u, r] = String(f.value).split("@");
    return { add: () => `add ${f.code}, ${u} × ${eur(+r)}`, units: () => `${f.code} units to ${f.value}`, rate: () => `${f.code} rate to ${eur(f.value)}`, remove: () => `remove ${f.code}`, hold: () => `hold ${f.code} for documentation` }[f.action](); };
  function renderSummary() {
    const S = all().map(score), n = GOLDF.length;
    $("ap-sum").innerHTML = `<table><tr><th>Version</th><th>Caught</th><th>Missed</th><th>False flags</th><th>Claims fully right</th><th>Recovered</th><th>Corrected down</th><th>Held for docs</th><th>Missed EUR</th><th>Wrongly moved</th></tr>${S.map((s) => `<tr><td><b>${esc(s.v.name)}</b><div class="small note">outputs ${s.v.kind}</div></td>
      <td class="mono">${s.caught.length}/${n}<div class="bar" style="width:70px"><span style="width:${pct(s.caught.length, n)}%;background:var(--good)"></span></div></td><td class="mono" style="color:${s.missed.length ? "var(--bad)" : ""}">${s.missed.length}</td><td class="mono" style="color:${s.fals.length ? "var(--bad)" : ""}">${s.fals.length}</td><td class="mono">${s.claimsRight}/${ENC.length}</td>
      <td class="mono">${eur(s.recovered)}</td><td class="mono">${eur(s.down)}</td><td class="mono">${eur(s.held)}</td><td class="mono" style="color:${s.missedEur ? "var(--bad)" : ""}">${eur(s.missedEur)}</td><td class="mono" style="color:${s.wrongEur ? "var(--bad)" : ""}">${eur(s.wrongEur)}</td></tr>`).join("")}</table>`;
    $("ap-types").innerHTML = `<table><tr><th>Planted error type</th>${S.map((s) => `<th>${esc(s.v.name)}</th>`).join("")}</tr>${Object.entries(TYPES).map(([t, lab]) => `<tr><td>${lab} <span class="note small">(${S[0].perType[t].n})</span></td>${S.map((s) => { const p = s.perType[t]; return `<td class="mono"><span class="pill ${p.ok === p.n ? "good" : p.ok ? "warn" : "bad"}">${p.ok}/${p.n}</span></td>`; }).join("")}</tr>`).join("")}</table>`;
    // regressions: v2 against v1 within each product
    const reg = [["Billing Agent v1", "Billing Agent v2"], ["Claim Auditor v1", "Claim Auditor v2"]].map(([a, b]) => { const A = S.find((s) => s.v.name === a), B = S.find((s) => s.v.name === b); const ka = new Set(A.caught.map(key)), kb = new Set(B.caught.map(key)), fa = new Set(A.fals.map(key));
      return { b, a, fixed: B.caught.filter((g) => !ka.has(key(g))), lost: A.caught.filter((g) => !kb.has(key(g))), newFalse: B.fals.filter((f) => !fa.has(key(f))) }; });
    $("ap-reg").innerHTML = reg.map((r) => `<div class="card"><div class="label">${esc(r.b)} against ${esc(r.a)}</div><div class="small">${r.fixed.length} newly caught · <b style="color:${r.lost.length ? "var(--bad)" : ""}">${r.lost.length} newly missed</b> · <b style="color:${r.newFalse.length ? "var(--bad)" : ""}">${r.newFalse.length} new false flag${r.newFalse.length === 1 ? "" : "s"}</b></div>${r.lost.concat(r.newFalse).map((f) => `<div class="small" style="margin-top:4px"><span class="pill bad">${r.lost.includes(f) ? "newly missed" : "new false flag"}</span> ${f.claim}: ${esc(describe(f))} <span class="note">(${sgn(f.delta)})</span></div>`).join("")}</div>`).join("");
    return S;
  }
  function renderClaim(S) {
    const e = ENC.find((x) => x.id === pick), g = GOLD[e.id], c = g.contract, gf = GOLDF.filter((f) => f.claim === e.id);
    const tot = (ls) => eur(ls.filter((l) => !l.hold).reduce((s, l) => s + l.units * l.rate, 0));
    const tbl = (ls) => `<table><tr><th>Code</th><th>Service</th><th>Units</th><th>Rate</th></tr>${ls.map((l) => `<tr${l.hold ? ' style="background:var(--warn-soft)"' : ""}><td class="mono">${l.code}</td><td class="small">${esc(CAT[l.code][0])}${l.hold ? ' <span class="pill warn">hold</span>' : ""}</td><td class="mono">${l.units}</td><td class="mono">${eur(l.rate)}</td></tr>`).join("")}<tr><td></td><td class="small"><b>Total to bill now</b></td><td></td><td class="mono"><b>${tot(ls)}</b></td></tr></table>`;
    $("ap-claim").innerHTML = `<div class="grid2"><div class="card"><div class="label">${e.id} · ${esc(e.payer)} · ${e.date}</div><p class="small" style="margin:0 0 8px">${esc(e.note)}</p><div class="small note"><b>Contract in force:</b> ${esc(c.label)}. ${esc(c.text)}</div><div class="label" style="margin-top:12px">Claim as drafted</div><div class="tablewrap" style="border:0">${tbl(e.draft)}</div></div>
      <div class="card"><div class="label">What a careful biller would change</div>${gf.length ? gf.map((f) => `<div class="small" style="margin:6px 0"><span class="pill info">${TYPES[f.type]}</span> <b>${esc(describe(f))}</b> <span class="mono">${sgn(f.delta)}</span><div class="note">${esc(f.why)}</div></div>`).join("") : '<div class="small"><span class="pill good">no change</span> The draft is correct. Any flag here is a false flag.</div>'}
      <div class="label" style="margin-top:12px">Claim to send</div><div class="tablewrap" style="border:0">${tbl(g.lines)}</div></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Version</th><th>What it changed on ${e.id}</th><th>Verdict</th></tr>${S.map((s) => { const mine = s.ch.filter((f) => f.claim === e.id), G = new Set(gf.map(key));
        const miss = gf.filter((f) => !mine.some((m) => key(m) === key(f)));
        return `<tr><td>${esc(s.v.name)}</td><td class="small">${mine.length ? mine.map((m) => `${G.has(key(m)) ? '<span class="pill good">caught</span>' : '<span class="pill bad">false flag</span>'} ${esc(describe(m))}`).join("<br>") : '<span class="note">no change</span>'}${miss.map((m) => `<br><span class="pill bad">missed</span> ${esc(describe(m))}`).join("")}</td><td>${!miss.length && mine.every((m) => G.has(key(m))) ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</td></tr>`; }).join("")}</table></div>`;
  }
  function render() { const S = renderSummary(); renderClaim(S); }
  function scoreOwn() {
    const msg = $("ap-msg"); let data;
    try { data = JSON.parse($("ap-ta").value); msg.textContent = ""; } catch (err) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(err.message)}</span>`; return; }
    const kind = Object.values(data).some((x) => x && (x.lines || (Array.isArray(x) && x[0] && x[0].units !== undefined && !x[0].action))) ? "claims" : "findings";
    own = { name: "Your version", kind, data }; msg.textContent = `Scored as ${kind}.`; render();
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("ap-rules").innerHTML = RULES.map((r) => `<li>${esc(r)}</li>`).join("") + Object.entries(CONTRACTS).map(([p, cs]) => cs.map((c) => `<li><b>${esc(p)}</b>, ${esc(c.label)} (${c.from} to ${c.to === "9999-12-31" ? "open" : c.to}): ${esc(c.text)}</li>`).join("")).join("");
    $("ap-pick").innerHTML = ENC.map((e) => `<option value="${e.id}"${e.id === pick ? " selected" : ""}>${e.id} · ${esc(e.payer)} · ${esc(e.tags.join(", "))}</option>`).join("");
    $("ap-pick").onchange = () => { pick = $("ap-pick").value; render(); };
    $("ap-ta").value = JSON.stringify(CA2, null, 1);
    $("ap-go").onclick = scoreOwn;
    $("ap-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ catalogue: CAT, rules: RULES, contracts: CONTRACTS, claims: ENC.map((e) => ({ ...e, expected_lines: GOLD[e.id].lines, expected_changes: GOLDF.filter((f) => f.claim === e.id) })) }, null, 2)], { type: "application/json" })); a.download = "apylon-claim-audit-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    render();
  });
})();
