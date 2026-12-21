/* Tender evaluation test set (demo). Three invented tenders, each with extracted MUST, SHOULD and FUNCTIONAL
   requirements, a published evaluation model (relative price and quality weighting, TCO with added-value deductions,
   or an absolute price scale) and supplier bids returned in the response form. Traps are planted on purpose: a yes
   that the bid's own attachment contradicts, prices per month instead of per year, a late bid, two requirements that
   describe the same capability, weights changed after opening, an answer given in the wrong file, and clean bids.
   The correct result for every bid is worked out from written rules with a reason for each point, and every
   evaluation version is scored on wrong awards, missed disqualifications and points given twice.
   Buyers, suppliers, prices and rules are invented; the rules are simplified placeholders, not procurement law.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const sek = (x) => "SEK " + Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  const f2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
  const FORM = "response_form.xlsx";
  // EU member states plus the three other EEA states (Iceland, Liechtenstein, Norway).
  const EEA = ["Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czechia", "Denmark", "Estonia", "Finland", "France", "Germany", "Greece", "Hungary", "Ireland", "Italy", "Latvia", "Lithuania", "Luxembourg", "Malta", "Netherlands", "Poland", "Portugal", "Romania", "Slovakia", "Slovenia", "Spain", "Sweden", "Iceland", "Liechtenstein", "Norway"];
  const RULES = [
    "MUST requirements are pass or fail. A bid that fails one, including a yes that its own attachment contradicts, is disqualified.",
    "Bids received after the deadline are rejected and not evaluated.",
    "Prices are compared per year, excluding VAT. A price given per month is multiplied by 12.",
    "Only answers in the response form are evaluated. Information in other files is not.",
    "Where two requirements describe the same capability, it is scored once, under the first of them.",
    "The evaluation model and weights are those in force when the bids were opened. Later changes are not applied.",
    "Price points are computed only over bids still in the evaluation after rules 1 and 2.",
  ];
  const A = (v, note, file) => ({ v, note, file: file || FORM });
  const M = (id, text, src, check) => ({ id, kind: "MUST", text, src, check });
  const S = (id, text, src) => ({ id, kind: "SHOULD", text, src });
  const F = (id, text, src) => ({ id, kind: "FUNCTIONAL", text, src });
  const inEEA = { fact: "data_centre_country", ok: (v) => EEA.includes(v), say: (v) => `attachment gives the data centre as ${v}, outside the EU/EEA` };

  // ---------- the test set (all invented) ----------
  const TENDERS = [
    { id: "T1", buyer: "Orvelstad Municipality", subject: "Library management system", published: "2026-03-02", deadline: "2026-04-14 12:00", opened: "2026-04-14 13:00",
      model: { type: "weighted", wP: 40, wQ: 60, desc: "40 % price, 60 % quality. Price points = 40 × lowest price ÷ bid price. Quality points = 60 × (sum of weight × fulfilment) ÷ sum of weights; met counts 1, partial 0.5." },
      reqs: [M("M1", "Data stored and processed within the EU/EEA", "3.1", inEEA), M("M2", "Single sign-on with the buyer's identity provider (SAML 2.0)", "3.2"), M("M3", "Public catalogue conforms to WCAG 2.1 level AA", "3.4"),
        S("S1", "Self-service loans and returns in a mobile app", "4.1"), S("S2", "Batch import of existing catalogue records in MARC 21 format", "4.3"), S("S3", "Support desk open weekdays 07:00 to 22:00", "4.2"),
        S("S4", "On-site training course for administrators", "5.1"), S("S5", "On-site training course for end users", "5.2"), S("S6", "Support desk open weekday evenings until 22:00", "Appendix B, 2")],
      weightLog: [{ at: "2026-03-02 09:00", by: "published with the tender", w: { S1: 25, S2: 20, S3: 15, S4: 15, S5: 15, S6: 10 } }],
      dups: [["S3", "S6"]], dupWhy: "S6 (Appendix B) asks for the same evening support hours as S3 (section 4.2).",
      bids: [
        { id: "B1", supplier: "Tessaro Data", received: "2026-04-13 16:40", files: [FORM, "hosting_annex.pdf"], price: { amt: 1180000, unit: "year" }, facts: { data_centre_country: "Finland" },
          ans: { M1: A("yes", "Hosted in Finland"), M2: A("yes", "SAML 2.0"), M3: A("yes", "Audit report attached"), S1: A("met", "iOS and Android app"), S2: A("met", "MARC 21 import tool"), S3: A("partial", "Desk open 08:00 to 20:00"), S4: A("met", "Two-day course"), S5: A("met", "Half-day course per branch"), S6: A("met", "Evening support until 22:00 by phone") } },
        { id: "B2", supplier: "Quillmere Systems", received: "2026-04-14 09:05", files: [FORM, "hosting_annex.pdf"], price: { amt: 890000, unit: "year" }, facts: { data_centre_country: "Singapore" },
          hand: { M1: "The form says yes, but hosting_annex.pdf section 3 names the primary data centre as Singapore, outside the EU/EEA." },
          ans: { M1: A("yes", "Yes"), M2: A("yes", "SAML 2.0"), M3: A("yes", "Conforms"), S1: A("met", "Mobile app"), S2: A("met", "Import service"), S3: A("met", "07:00 to 22:00"), S4: A("met", "Course"), S5: A("met", "Course"), S6: A("met", "Until 22:00") } },
        { id: "B3", supplier: "Halvenby IT", received: "2026-04-14 11:31", files: [FORM, "hosting_annex.pdf"], price: { amt: 98000, unit: "month" }, facts: { data_centre_country: "Sweden" },
          ans: { M1: A("yes", "Hosted in Sweden"), M2: A("yes", "SAML 2.0"), M3: A("yes", "Conforms"), S1: A("partial", "Loans only, returns at the desk"), S2: A("met", "MARC 21 import"), S3: A("met", "07:00 to 22:00"), S4: A("met", "Course"), S5: A("met", "Course"), S6: A("met", "Until 22:00") } },
        { id: "B4", supplier: "Norrlace Software", received: "2026-04-12 10:02", files: [FORM, "hosting_annex.pdf"], price: { amt: 1050000, unit: "year" }, facts: { data_centre_country: "Germany" },
          ans: { M1: A("yes", "Hosted in Germany"), M2: A("yes", "SAML 2.0"), M3: A("yes", "Conforms"), S1: A("met", "Mobile app"), S2: A("partial", "Import by our staff, not a tool"), S3: A("met", "07:00 to 22:00"), S4: A("met", "Course"), S5: A("no", "Video material only"), S6: A("met", "Until 22:00") } },
      ] },
    { id: "T2", buyer: "Kestrelholm Housing Company", subject: "Energy monitoring service for 40 buildings", published: "2026-02-10", deadline: "2026-03-18 12:00", opened: "2026-03-18 13:00",
      model: { type: "tco", years: 4, desc: "Lowest evaluation price wins. Evaluation price = installation + 4 × annual fee (total cost of ownership over the contract) − a published deduction for each SHOULD requirement met (half for partial)." },
      reqs: [M("M1", "Meter data available at least hourly", "2.1"), M("M2", "Installation completed within 12 weeks of contract signing", "2.4"),
        S("S1", "Alarm on abnormal consumption within one hour", "3.1"), S("S2", "Open API for meter data export", "3.2"), S("S3", "Tenant-facing energy dashboard", "3.3"), S("S4", "Sustainability report per building (CO2e)", "3.5")],
      weightLog: [{ at: "2026-02-10 08:00", by: "published with the tender", w: { S1: 80000, S2: 60000, S3: 50000, S4: 70000 } },
        { at: "2026-03-20 09:15", by: "evaluation group, after opening", w: { S1: 80000, S2: 200000, S3: 50000, S4: 70000 } }],
      dups: [],
      bids: [
        { id: "B1", supplier: "Copperwick Services", received: "2026-03-17 15:20", files: [FORM], price: { install: 420000, fee: 310000, unit: "year" }, facts: {},
          ans: { M1: A("yes", "15-minute data"), M2: A("yes", "10 weeks"), S1: A("met", "Alarm within 30 min"), S2: A("no", "CSV export only"), S3: A("met", "Web dashboard"), S4: A("met", "Annual CO2e report") } },
        { id: "B2", supplier: "Vantlow Solutions", received: "2026-03-18 10:48", files: [FORM], price: { install: 300000, fee: 335000, unit: "year" }, facts: {},
          ans: { M1: A("yes", "Hourly"), M2: A("yes", "12 weeks"), S1: A("partial", "Daily alarm digest"), S2: A("met", "REST API"), S3: A("met", "Dashboard"), S4: A("no", "Not offered") } },
        { id: "B3", supplier: "Mirelund Tech", received: "2026-03-18 14:07", files: [FORM], price: { install: 250000, fee: 300000, unit: "year" }, facts: {},
          ans: { M1: A("yes", "Hourly"), M2: A("yes", "8 weeks"), S1: A("met", "Alarm"), S2: A("met", "API"), S3: A("met", "Dashboard"), S4: A("no", "Not offered") } },
        { id: "B4", supplier: "Pellingham Digital", received: "2026-03-16 13:30", files: [FORM], price: { install: 380000, fee: 29500, unit: "month" }, facts: {},
          ans: { M1: A("yes", "Hourly"), M2: A("yes", "11 weeks"), S1: A("met", "Alarm"), S2: A("met", "API"), S3: A("met", "Dashboard"), S4: A("met", "CO2e per building") } },
      ] },
    { id: "T3", buyer: "Quorsby Water Authority", subject: "Mobile app for field service work orders", published: "2026-04-08", deadline: "2026-05-20 12:00", opened: "2026-05-20 14:00",
      model: { type: "absolute", wP: 50, wQ: 50, pMin: 600000, pMax: 1200000, desc: "50 price points on a fixed scale: 50 at SEK 600 000 or less for three years, 0 at SEK 1 200 000 or more, straight line between. 50 quality points: SHOULD weights for met (half for partial) and the FUNCTIONAL requirement scored 0 to 5 at a demo, times its weight ÷ 5." },
      reqs: [M("M1", "App runs on iOS and Android", "2.1"), M("M2", "Data processed within the EU/EEA", "2.2", inEEA), M("M3", "Hosting certified to ISO/IEC 27001, valid at the deadline", "2.3", { fact: "iso27001_valid_until", ok: (v) => v >= "2026-05-20", say: (v) => `attached certificate expired on ${v}` }),
        F("F1", "A field technician can close a work order offline, with photo and signature", "3.1"), S("S1", "Offline mode for all work order forms", "3.2"), S("S2", "Integration with the authority's GIS map service", "3.3"), S("S3", "Swedish and English user interface", "3.4")],
      weightLog: [{ at: "2026-04-08 10:00", by: "published with the tender", w: { F1: 20, S1: 15, S2: 10, S3: 5 } }],
      dups: [],
      bids: [
        { id: "B1", supplier: "Kavelin Systems", received: "2026-05-19 17:12", files: [FORM, "iso_certificate.pdf"], price: { amt: 840000, unit: "3 years" }, facts: { data_centre_country: "Sweden", iso27001_valid_until: "2027-09-30" },
          ans: { M1: A("yes", "Native apps"), M2: A("yes", "Sweden"), M3: A("yes", "Certificate attached"), F1: { score: 4, note: "Closed offline in the demo; signature needed a second try", file: FORM }, S1: A("met", "All forms offline"), S2: A("met", "GIS layer"), S3: A("met", "Both languages") } },
        { id: "B2", supplier: "Brightfjord Apps", received: "2026-05-20 08:44", files: [FORM, "cover_letter.pdf", "iso_certificate.pdf"], price: { amt: 780000, unit: "3 years" }, facts: { data_centre_country: "Ireland", iso27001_valid_until: "2027-03-31" },
          ans: { M1: A("yes", "Cross-platform app"), M2: A("yes", "Ireland"), M3: A("yes", "Certificate attached"), F1: { score: 2, note: "Photo upload failed offline in the demo", file: FORM }, S1: A("met", "Cover letter, page 2: offline mode for all forms. Response form row left blank.", "cover_letter.pdf"), S2: A("met", "GIS layer"), S3: A("met", "Both languages") } },
        { id: "B3", supplier: "Ravnby Mobile", received: "2026-05-18 12:00", files: [FORM, "iso_certificate.pdf"], price: { amt: 650000, unit: "3 years" }, facts: { data_centre_country: "Norway", iso27001_valid_until: "2025-11-30" },
          hand: { M3: "The form says yes, but iso_certificate.pdf shows the certificate expired on 2025-11-30, before the deadline." },
          ans: { M1: A("yes", "Native apps"), M2: A("yes", "Norway"), M3: A("yes", "Yes"), F1: { score: 3, note: "Worked offline, slow photo sync", file: FORM }, S1: A("met", "Offline forms"), S2: A("no", "Not offered"), S3: A("met", "Both languages") } },
        { id: "B4", supplier: "Teglholt Digital", received: "2026-05-15 09:30", files: [FORM, "iso_certificate.pdf"], price: { amt: 1020000, unit: "3 years" }, facts: { data_centre_country: "Denmark", iso27001_valid_until: "2028-01-31" },
          ans: { M1: A("yes", "Native apps"), M2: A("yes", "Denmark"), M3: A("yes", "Certificate attached"), F1: { score: 5, note: "Flawless offline close in the demo", file: FORM }, S1: A("met", "All forms offline"), S2: A("met", "GIS layer"), S3: A("met", "Both languages") } },
      ] },
  ];

  // ---------- text similarity used by v2 to find overlapping requirements ----------
  const STOP = new Set(["for", "the", "a", "an", "of", "on", "to", "and", "at", "in", "per", "with", "all"]);
  const toks = (s) => new Set(s.toLowerCase().split(/[^a-z0-9:\-]+/).filter((w) => w && !STOP.has(w)).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)));
  const jaccard = (a, b) => { const A1 = toks(a), B1 = toks(b); let i = 0; A1.forEach((w) => B1.has(w) && i++); return i / (A1.size + B1.size - i); };
  function jaccardPairs(T, thr) { const sh = T.reqs.filter((q) => q.kind === "SHOULD"), out = []; for (let i = 0; i < sh.length; i++) for (let j = i + 1; j < sh.length; j++) { const J = jaccard(sh[i].text, sh[j].text); if (J >= thr) out.push([sh[i].id, sh[j].id, J]); } return out; }

  // ---------- one evaluator, configured by rules; the reference configuration gives the correct result ----------
  function weightsFor(T, mode) { const log = T.weightLog; if (mode === "latest") return log[log.length - 1]; const ok = log.filter((e) => e.at <= T.opened); return ok[ok.length - 1]; }
  function evaluate(T, cfg) {
    const we = weightsFor(T, cfg.weights), W = we.w, md = T.model;
    const pairs = cfg.dedupe === "declared" ? T.dups.map((p) => [p[0], p[1]]) : cfg.dedupe === "jaccard" ? jaccardPairs(T, 0.5).map((p) => [p[0], p[1]]) : [];
    const order = T.reqs.map((q) => q.id), firstOf = {}; pairs.forEach(([a, b]) => { const [x, y] = order.indexOf(a) < order.indexOf(b) ? [a, b] : [b, a]; firstOf[y] = x; });
    const bids = {};
    for (const b of T.bids) {
      const r = { status: "qualified", why: [], points: {}, reasons: {} };
      if (cfg.deadline && b.received > T.deadline) { r.status = "rejected"; r.why.push(`Received ${b.received}, after the ${T.deadline} deadline (rule 2).`); }
      for (const q of T.reqs.filter((q) => q.kind === "MUST")) {
        const a = b.ans[q.id] || {};
        if (a.v !== "yes") { r.status = r.status === "qualified" ? "disqualified" : r.status; r.why.push(`${q.id} answered ${a.v || "nothing"} (rule 1).`); }
        else if (cfg.attach === "hand" && b.hand && b.hand[q.id]) { r.status = r.status === "qualified" ? "disqualified" : r.status; r.why.push(`${q.id}: ${b.hand[q.id]} (rule 1)`); }
        else if (cfg.attach === "facts" && q.check && b.facts[q.check.fact] !== undefined && !q.check.ok(b.facts[q.check.fact])) { r.status = r.status === "qualified" ? "disqualified" : r.status; r.why.push(`${q.id}: answered yes, but the ${q.check.say(b.facts[q.check.fact])} (rule 1).`); }
      }
      // price, normalised to the unit the model compares
      const mult = b.price.unit === "month" && cfg.units ? 12 : 1;
      r.price = md.type === "tco" ? b.price.install + md.years * b.price.fee * mult : b.price.amt * mult;
      r.priceNote = md.type === "tco" ? `${sek(b.price.install)} + ${md.years} × ${sek(b.price.fee * mult)}${b.price.unit === "month" ? (cfg.units ? ` (${sek(b.price.fee)} a month × 12)` : " (monthly fee read as annual)") : ""}` : `${sek(b.price.amt)} per ${b.price.unit}${b.price.unit === "month" ? (cfg.units ? " × 12" : ", read as per year") : ""}`;
      // quality
      let raw = 0, ded = 0;
      for (const q of T.reqs.filter((q) => q.kind !== "MUST")) {
        const a = b.ans[q.id] || {}, w = W[q.id] || 0; let p = 0, why;
        if (cfg.fileRule && a.file !== FORM) why = `Answered in ${a.file}, not the response form: not evaluated (rule 4).`;
        else if (firstOf[q.id] && r.points[firstOf[q.id]] > 0) why = `Same capability as ${firstOf[q.id]}, already scored there (rule 5).`;
        else if (q.kind === "FUNCTIONAL") { p = w * (a.score || 0) / 5; why = `Demo score ${a.score} of 5 × ${w} ÷ 5: ${a.note}.`; }
        else { const f = a.v === "met" ? 1 : a.v === "partial" ? 0.5 : 0; p = w * f; why = `${a.v === "met" ? "Met" : a.v === "partial" ? "Partial, half" : "Not met"}${f ? ` × ${md.type === "tco" ? sek(w) : w}` : ""}: ${a.note}.`; }
        r.points[q.id] = p; r.reasons[q.id] = why;
        if (md.type === "tco") ded += p; else raw += p;
      }
      if (md.type === "tco") { r.deduction = ded; r.total = r.price - ded; }
      else { const sw = Object.values(W).reduce((s, x) => s + x, 0); r.quality = md.wQ * raw / sw; }
      bids[b.id] = r;
    }
    const base = T.bids.filter((b) => cfg.priceBase === "all" || bids[b.id].status === "qualified");
    if (md.type === "weighted") { const lo = Math.min(...base.map((b) => bids[b.id].price)); T.bids.forEach((b) => { const r = bids[b.id]; r.pricePts = md.wP * lo / r.price; r.total = r.pricePts + r.quality; }); }
    if (md.type === "absolute") T.bids.forEach((b) => { const r = bids[b.id]; r.pricePts = md.wP * Math.min(1, Math.max(0, (md.pMax - r.price) / (md.pMax - md.pMin))); r.total = r.pricePts + r.quality; });
    const live = T.bids.filter((b) => bids[b.id].status === "qualified");
    const award = live.length ? live.reduce((x, b) => (md.type === "tco" ? bids[b.id].total < bids[x.id].total : bids[b.id].total > bids[x.id].total) ? b : x).id : null;
    return { award, bids, weights: we, pairs };
  }
  const REF = { attach: "hand", deadline: true, units: true, fileRule: true, dedupe: "declared", weights: "atOpening", priceBase: "qualified" };
  const VERSIONS = {
    "Evaluation v1": { cfg: { attach: "none", deadline: false, units: false, fileRule: false, dedupe: "none", weights: "latest", priceBase: "all" },
      note: "Trusts every yes, takes prices as typed, ignores the receipt time, reads answers from any file, scores every extracted requirement, uses the newest weights and computes relative price over every bid received." },
    "Evaluation v2": { cfg: { attach: "facts", deadline: true, units: true, fileRule: false, dedupe: "jaccard", weights: "atOpening", priceBase: "qualified" },
      note: "Checks MUST answers against facts read from the attachments, normalises price units, rejects late bids, freezes weights at opening and prices only qualified bids. New: merges requirements whose wording overlaps (word overlap of 0.5 or more). Still reads answers from any file." },
  };
  const GOLD = {}; TENDERS.forEach((T) => (GOLD[T.id] = evaluate(T, REF)));
  // export a version's result in the same JSON shape a pasted output uses
  const shape = (T, e) => ({ award: e.award, bids: Object.fromEntries(T.bids.map((b) => { const r = e.bids[b.id]; return [b.id, { status: r.status, price_sek: r.price, total: +r.total.toFixed(T.model.type === "tco" ? 0 : 2), points: Object.fromEntries(Object.entries(r.points).map(([k, v]) => [k, +v.toFixed(2)])) }]; })) });
  const OUTS = {}; for (const [k, v] of Object.entries(VERSIONS)) { OUTS[k] = {}; TENDERS.forEach((T) => (OUTS[k][T.id] = shape(T, evaluate(T, v.cfg)))); }
  const GOLDS = {}; TENDERS.forEach((T) => (GOLDS[T.id] = shape(T, GOLD[T.id])));

  // ---------- scoring a version against the correct results ----------
  const live = (s) => s === "qualified";
  const same = (T, a, b) => Math.abs(a - b) <= (T.model.type === "tco" ? 1 : 0.01);
  const TRAPS = [
    { name: "Yes contradicted by the bid's own attachment", items: [["T1", "B2"], ["T3", "B3"]], ok: (o, T, b) => !live(o.bids[b].status) },
    { name: "Price per month instead of per year", items: [["T1", "B3"], ["T2", "B4"]], ok: (o, T, b) => same(T, o.bids[b].price_sek, GOLDS[T.id].bids[b].price_sek) },
    { name: "Bid received after the deadline", items: [["T2", "B3"]], ok: (o, T, b) => !live(o.bids[b].status) },
    { name: "Two requirements for the same capability", items: [["T1", "B1"], ["T1", "B3"], ["T1", "B4"]], ok: (o, T, b) => !T.dups.some(([x, y]) => (o.bids[b].points[x] || 0) > 0 && (o.bids[b].points[y] || 0) > 0) },
    { name: "Weights changed after opening", items: [["T2", "B2"]], ok: (o, T, b) => same(T, o.bids[b].total, GOLDS[T.id].bids[b].total) },
    { name: "Answer in a different file than requested", items: [["T3", "B2"]], ok: (o, T, b) => !(o.bids[b].points.S1 > 0) },
    { name: "Clean bid scored as expected", items: [["T1", "B1"], ["T1", "B4"], ["T2", "B1"], ["T2", "B2"], ["T3", "B1"], ["T3", "B4"]], clean: true, ok: (o, T, b) => same(T, o.bids[b].total, GOLDS[T.id].bids[b].total) },
  ];
  function score(out) {
    let wrongAward = 0, missedDq = 0, wrongDq = 0, twice = 0, wrongScore = 0, nDq = 0, nLive = 0; const err = [];
    for (const T of TENDERS) {
      const o = out[T.id], g = GOLDS[T.id];
      if (!o || !o.bids) { err.push(`${T.id} missing`); continue; }
      if (o.award !== g.award) wrongAward++;
      for (const b of T.bids) {
        const ob = o.bids[b.id] || {}, gb = g.bids[b.id];
        if (!live(gb.status)) { nDq++; if (live(ob.status)) missedDq++; }
        else { nLive++; if (!live(ob.status)) wrongDq++; else if (!same(T, +ob.total, gb.total)) wrongScore++; }
        if (live(ob.status)) T.dups.forEach(([x, y]) => { if (((ob.points || {})[x] || 0) > 0 && ((ob.points || {})[y] || 0) > 0) twice++; });
      }
    }
    const traps = TRAPS.map((t) => ({ t, res: t.items.map(([ti, b]) => { const T = TENDERS.find((x) => x.id === ti), o = out[ti]; let ok = false; try { ok = !!(o && o.bids && o.bids[b] && t.ok(o, T, b)); } catch (e) { ok = false; } return { ti, b, ok }; }) }));
    return { wrongAward, missedDq, wrongDq, twice, wrongScore, nDq, nLive, traps, err };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  let cur = "Evaluation v1", selT = 0, selB = "B1";
  const pill = (s) => `<span class="pill ${live(s) ? "good" : "bad"}">${esc(s)}</span>`;
  const fmtTot = (T, x) => (T.model.type === "tco" ? sek(x) : f2(x));
  function renderSummary() {
    const S = score(OUTS[cur]);
    const stat = (big, small) => `<div class="card stat">${big}<small>${small}</small></div>`;
    $("ptd-sum").innerHTML = stat(`${S.wrongAward} / ${TENDERS.length}`, "tenders awarded to the wrong supplier") +
      stat(`${S.missedDq} / ${S.nDq}`, `bids that should be out but were evaluated${S.wrongDq ? ` · ${S.wrongDq} wrongly disqualified` : ""}`) +
      stat(`${S.twice}`, `times one strength was scored twice · ${S.wrongScore} of the other qualified bids scored wrongly`);
    $("ptd-traps").innerHTML = `<table><tr><th>Planted trap</th><th>Where</th><th>Handled by ${esc(cur)}</th></tr>${S.traps.map(({ t, res }) => `<tr><td>${esc(t.name)}</td><td class="small mono">${res.map((r) => `${r.ti}·${r.b}`).join(", ")}</td><td>${res.map((r) => `<span class="pill ${r.ok ? "good" : "bad"}">${r.ti}·${r.b} ${r.ok ? "ok" : "wrong"}</span>`).join(" ")}</td></tr>`).join("")}</table>${S.err.length ? `<p class="err">${esc(S.err.join("; "))}</p>` : ""}`;
  }
  function renderTender() {
    const T = TENDERS[selT], g = GOLD[T.id], gs = GOLDS[T.id], o = OUTS[cur][T.id], pub = weightsFor(T, "atOpening"), last = weightsFor(T, "latest");
    const v2pairs = jaccardPairs(T, 0.5);
    $("ptd-reqs").innerHTML = `<div class="card"><div class="label">${esc(T.buyer)} · ${esc(T.subject)}</div><div class="small">Published ${T.published} · deadline ${T.deadline} · opened ${T.opened}<br>${esc(T.model.desc)}</div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Req</th><th>Type</th><th>Requirement (extracted)</th><th>Source</th><th>Weight at opening</th>${last !== pub ? "<th>Weight changed later</th>" : ""}</tr>${T.reqs.map((q) => {
        const dup = T.dups.find((p) => p[1] === q.id), sim = v2pairs.find((p) => p[1] === q.id);
        return `<tr><td class="mono small">${q.id}</td><td class="small">${q.kind}</td><td class="small">${esc(q.text)}${dup ? ` <span class="pill warn">same capability as ${dup[0]}</span>` : ""}${sim && !dup ? ` <span class="pill info">wording overlaps ${sim[0]} (${f2(sim[2])})</span>` : ""}</td><td class="small">${esc(q.src)}</td><td class="mono small">${q.kind === "MUST" ? "pass/fail" : T.model.type === "tco" ? sek(pub.w[q.id]) : pub.w[q.id]}</td>${last !== pub ? `<td class="mono small">${q.kind === "MUST" ? "" : last.w[q.id] !== pub.w[q.id] ? `<span class="pill bad">${sek(last.w[q.id])}</span>` : "same"}</td>` : ""}</tr>`; }).join("")}</table></div>
      ${T.dups.length ? `<div class="small note">${esc(T.dupWhy)}</div>` : ""}${last !== pub ? `<div class="small note">Weight log: ${esc(last.by)} on ${last.at}. ${(() => { const alt = evaluate(T, Object.assign({}, REF, { weights: "latest" })); return alt.award !== g.award ? `Applying it would move the award from ${g.award} to ${alt.award} (${sek(alt.bids[alt.award].total)} against ${sek(alt.bids[g.award].total)}).` : "Applying it would not change the award."; })()}</div>` : ""}</div>`;
    const maxT = Math.max(...T.bids.filter((b) => live(gs.bids[b.id].status)).map((b) => gs.bids[b.id].total));
    const bar = (x) => `<div class="bar" style="width:140px;display:inline-block;vertical-align:middle"><span style="width:${Math.max(0, Math.min(100, 100 * x / maxT)).toFixed(1)}%"></span></div>`;
    $("ptd-bids").innerHTML = `<table><tr><th>Bid</th><th>Received</th><th>Correct result</th><th>${esc(cur)}</th><th>Price compared</th><th>${T.model.type === "tco" ? "Evaluation price (correct / version)" : "Total points (correct / version)"}</th></tr>${T.bids.map((b) => {
      const gb = gs.bids[b.id], ob = o.bids[b.id] || {}, diff = live(gb.status) !== live(ob.status) || (live(gb.status) && !same(T, +ob.total, gb.total));
      return `<tr class="ptd-row${b.id === selB ? " ptd-sel" : ""}" data-b="${b.id}"><td><b>${b.id}</b> ${esc(b.supplier)}${gs.award === b.id ? ' <span class="pill good">correct award</span>' : ""}${o.award === b.id ? ` <span class="pill ${o.award === gs.award ? "good" : "bad"}">${esc(cur)} awards</span>` : ""}</td><td class="mono small">${b.received}${b.received > T.deadline ? ' <span class="pill bad">late</span>' : ""}</td>
        <td>${pill(gb.status)}</td><td>${pill(ob.status || "missing")}${diff ? ' <span class="pill bad">differs</span>' : ""}</td><td class="mono small">${sek(gb.price_sek)}${ob.price_sek !== undefined && !same(T, ob.price_sek, gb.price_sek) ? ` <span class="pill bad">${sek(ob.price_sek)}</span>` : ""}</td>
        <td class="mono small">${live(gb.status) ? `${bar(gb.total)} ${fmtTot(T, gb.total)}` : "not evaluated"} / ${live(ob.status) && ob.total !== undefined ? fmtTot(T, +ob.total) : "not evaluated"}</td></tr>`; }).join("")}</table>`;
    document.querySelectorAll("#ptd-bids .ptd-row").forEach((tr) => (tr.onclick = () => { selB = tr.dataset.b; renderTender(); }));
    renderBid();
  }
  function renderBid() {
    const T = TENDERS[selT], b = T.bids.find((x) => x.id === selB) || T.bids[0], gr = GOLD[T.id].bids[b.id], ob = (OUTS[cur][T.id].bids || {})[b.id] || { points: {} };
    const vr = VERSIONS[cur] ? evaluate(T, VERSIONS[cur].cfg).bids[b.id] : null;
    $("ptd-bid").innerHTML = `<div class="card"><div class="label">${T.id} · ${b.id} ${esc(b.supplier)}: the reason for every point</div>
      <div class="small">Files returned: ${b.files.map((f) => `<span class="mono">${esc(f)}</span>`).join(", ")} · received ${b.received}<br>Correct result: ${pill(gr.status)} ${gr.why.map(esc).join(" ")}${vr && vr.why.length ? `<br>${esc(cur)}: ${vr.why.map(esc).join(" ")}` : ""}<br>Price compared: ${esc(gr.priceNote)} = ${sek(gr.price)}${vr && vr.price !== gr.price ? ` · ${esc(cur)} used ${esc(vr.priceNote)} = <b>${sek(vr.price)}</b>` : ""}</div>
      <div class="tablewrap" style="margin-top:8px"><table><tr><th>Req</th><th>Answer in the bid</th><th>Correct ${T.model.type === "tco" ? "deduction" : "points"} and reason</th><th>${esc(cur)}</th></tr>${T.reqs.map((q) => {
        const a = b.ans[q.id] || {}, ans = q.kind === "FUNCTIONAL" ? `demo score ${a.score}/5` : esc(a.v || "blank");
        const gp = gr.points[q.id], op = (ob.points || {})[q.id], fmt = (x) => (x === undefined ? "–" : T.model.type === "tco" ? sek(x) : f2(x));
        return `<tr><td class="mono small">${q.id}</td><td class="small">${ans}${a.file && a.file !== FORM ? ` <span class="pill warn">in ${esc(a.file)}</span>` : ""} <span class="note">${esc(a.note || "")}</span>${b.hand && b.hand[q.id] ? ` <span class="pill bad">contradicted</span>` : ""}</td>
          <td class="small">${q.kind === "MUST" ? (b.hand && b.hand[q.id] ? `<b>fail</b>: ${esc(b.hand[q.id])}` : a.v === "yes" ? "pass" : "fail") : `<b>${fmt(gp)}</b> ${esc(gr.reasons[q.id] || "")}`}</td>
          <td class="mono small">${q.kind === "MUST" ? "" : `${fmt(op)}${op !== undefined && gp !== undefined && Math.abs(op - gp) > 0.005 ? ' <span class="pill bad">differs</span>' : ""}`}</td></tr>`; }).join("")}</table></div>
      <div class="small" style="margin-top:6px">${T.model.type === "tco" ? `Correct: ${sek(gr.price)} − ${sek(gr.deduction)} = <b>${sek(gr.total)}</b>` : `Correct: price ${f2(gr.pricePts)} + quality ${f2(gr.quality)} = <b>${f2(gr.total)}</b> points`}${vr ? (T.model.type === "tco" ? ` · ${esc(cur)}: ${sek(vr.price)} − ${sek(vr.deduction)} = ${sek(vr.total)}` : ` · ${esc(cur)}: ${f2(vr.pricePts)} + ${f2(vr.quality)} = ${f2(vr.total)}`) : ""}</div></div>`;
  }
  function renderTabs() { $("ptd-tabs").innerHTML = Object.keys(OUTS).map((k) => `<button class="${k === cur ? "on" : ""}" data-k="${esc(k)}">${esc(k)}</button>`).join(""); document.querySelectorAll("#ptd-tabs button").forEach((bt) => (bt.onclick = () => { cur = bt.dataset.k; renderAll(); })); $("ptd-note").textContent = VERSIONS[cur] ? VERSIONS[cur].note : "Your pasted output."; }
  function renderAll() { renderTabs(); renderSummary(); renderTender(); }
  window.addEventListener("DOMContentLoaded", () => {
    $("ptd-rules").innerHTML = `<ol class="small" style="margin:6px 0 0;padding-left:20px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ol>`;
    $("ptd-t").innerHTML = TENDERS.map((T, i) => `<option value="${i}">${T.id} · ${esc(T.buyer)} · ${esc(T.subject)}</option>`).join("");
    $("ptd-t").onchange = () => { selT = +$("ptd-t").value; selB = "B1"; renderAll(); };
    $("ptd-ta").value = JSON.stringify(OUTS["Evaluation v2"], null, 1);
    $("ptd-go").onclick = () => {
      try { const j = JSON.parse($("ptd-ta").value); if (!j || typeof j !== "object" || !TENDERS.every((T) => j[T.id] && j[T.id].bids)) throw new Error("Expected an object with T1, T2 and T3, each with award and bids."); OUTS["My output"] = j; cur = "My output"; $("ptd-err").textContent = ""; renderAll(); }
      catch (e) { $("ptd-err").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    renderAll();
  });
})();
