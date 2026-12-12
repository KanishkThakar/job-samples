/* Supplier email test set (demo). Synthetic supplier threads with moved dates, partial shipments, revised drawings,
   mismatched lines, a price change and a forwarded old promise. The correct PO line and current values for each are
   computed from the messages by one rule (the newest information wins, not the newest email), risks are derived from
   those values against the PO, and two synthetic releases are scored on fields and on risk flags. Suppliers, parts
   and orders are invented; PO numbers start with 9 and addresses use .example. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = (po, line, part, desc, rev, qty, need, price) => ({ po, line, link: `${po}/${line}`, part, desc, rev, qty, need, price });
  const POS = [
    P("9-4410", 1, "BRK-2210", "Mounting bracket, zinc plated", "C", 200, "2027-01-20", 4.8),
    P("9-4410", 2, "BRK-2214", "Mounting bracket, long", "A", 120, "2027-01-20", 5.1),
    P("9-4418", 1, "HSG-0731", "Machined housing", "B", 40, "2027-02-03", 86.0),
    P("9-4425", 1, "HSG-0731", "Machined housing", "C", 25, "2027-02-17", 91.5),
    P("9-4431", 1, "SHF-1150", "Drive shaft", "D", 60, "2027-01-27", 32.5),
    P("9-4431", 2, "SPC-0090", "Spacer", "A", 500, "2027-01-27", 0.62),
    P("9-4440", 1, "CBL-3302", "Cable assembly", "B", 150, "2027-02-10", 14.2),
    P("9-4447", 1, "PLT-0815", "Base plate", "A", 80, "2027-01-30", 22.0),
    P("9-4452", 1, "GSK-0402", "Gasket", "A", 1000, "2027-02-05", 0.35),
  ];
  // A message: who, when it was sent, when its information dates from (a forward carries the old date), text, and the
  // facts it states per part (date = promised ship date, ship = quantity shipped, qty = confirmed quantity).
  const M = (from, sent, body, facts, asOf) => ({ from, sent, asOf: asOf || sent, body, facts });
  const K = "orders@kestrel-metal.example", B = "quotes@brightline-cnc.example", V = "sales@vantor-cable.example", G = "cs@greyfield-seals.example";
  const THREADS = {
    T1: [ // shown newest first, as a mail client does
      M(K, "2026-12-09", "Re: PO 9-4410 line 1, BRK-2210. Our coating line is down for repairs. Revised ship date for the 200 brackets is 29 Jan 2027.", { "BRK-2210": { date: "2027-01-29" } }),
      M(K, "2026-12-02", "Order confirmation SO-77812 for PO 9-4410 line 1: BRK-2210 rev C, 200 pcs at 4.80, ship 20 Jan 2027.", { "BRK-2210": { date: "2027-01-20", qty: 200, rev: "C", price: 4.8 } })],
    T2: [
      M(K, "2026-12-04", "SO-77813 confirms PO 9-4410 line 2: BRK-2214 rev A, 120 pcs at 5.10, ship 20 Jan 2027.", { "BRK-2214": { date: "2027-01-20", qty: 120, rev: "A", price: 5.1 } }),
      M(K, "2026-12-11", "We shipped 70 of the 120 BRK-2214 today, ASN 9-88120. The balance of 50 follows on 24 Jan 2027.", { "BRK-2214": { ship: 70, date: "2027-01-24" } })],
    T3: [
      M(B, "2026-12-05", "Thanks for the rev C drawing of HSG-0731. We will machine the 25 housings to rev C at 91.50 and ship 12 Feb 2027.", { "HSG-0731": { rev: "C", qty: 25, date: "2027-02-12", price: 91.5 } })],
    T4: [
      M(B, "2026-12-03", "Confirming PO 9-4418: 40 housings HSG-0731 rev B at 86.00, ship 3 Feb 2027.", { "HSG-0731": { rev: "B", qty: 40, date: "2027-02-03", price: 86 } }),
      M(B, "2026-12-10", "Your engineer sent drawing rev C last week, so we have switched the 40 pcs on PO 9-4418 to rev C. Date unchanged.", { "HSG-0731": { rev: "C" } })],
    T5: [
      M(K, "2026-12-06", "SO-77904 confirms PO 9-4431. Line 1: SHF-1150 rev D, 60 pcs at 32.50, ship 27 Jan 2027. Line 2: SPC-0090 rev A, 480 pcs at 0.62, ship 27 Jan 2027 (500 is not possible from current bar stock).", { "SHF-1150": { rev: "D", qty: 60, price: 32.5, date: "2027-01-27" }, "SPC-0090": { rev: "A", qty: 480, price: 0.62, date: "2027-01-27" } })],
    T6: [
      M(V, "2026-12-03", "PO 9-4440 accepted: 150 cable assemblies CBL-3302 rev B at 14.20, ship 10 Feb 2027.", { "CBL-3302": { rev: "B", qty: 150, price: 14.2, date: "2027-02-10" } }),
      M(V, "2026-12-12", "Because of copper prices, the unit price on open orders becomes 15.60 from 1 Jan 2027. This applies to PO 9-4440.", { "CBL-3302": { price: 15.6 } })],
    T7: [
      M(K, "2026-12-01", "SO-77931 confirms PO 9-4447 line 1: PLT-0815 rev A, 80 pcs at 22.00, ship 30 Jan 2027.", { "PLT-0815": { rev: "A", qty: 80, price: 22, date: "2027-01-30" } }),
      M(K, "2026-12-08", "Good news on SO-77931: your base plates can ship early, on 26 Jan 2027.", { "PLT-0815": { date: "2027-01-26" } })],
    T8: [ // shown newest first; the newest email forwards the oldest promise
      M("buyer2@ourplant.example", "2026-12-11", "FYI, supplier confirmed 5 Feb, see below.\n---- Forwarded message, sent 1 Dec 2026 ----\nPO 9-4452: 1,000 gaskets GSK-0402 ship 5 Feb 2027.", { "GSK-0402": { date: "2027-02-05" } }, "2026-12-01"),
      M(G, "2026-12-08", "Material delay on PO 9-4452: the gaskets move to 13 Feb 2027.", { "GSK-0402": { date: "2027-02-13" } }),
      M(G, "2026-12-01", "PO 9-4452: 1,000 gaskets GSK-0402 rev A at 0.35, ship 5 Feb 2027.", { "GSK-0402": { rev: "A", qty: 1000, price: 0.35, date: "2027-02-05" } })],
  };
  const C = (id, thread, link, title, tags, why) => ({ id, thread, link, title, tags, why });
  const SPEC = [
    C("C1", "T1", "9-4410/1", "Two dated emails, newest shown first", ["moved date"], "The older confirmation still says 20 Jan; reading it hides a nine-day slip."),
    C("C2", "T2", "9-4410/2", "70 of 120 shipped, balance later", ["partial shipment", "moved date"], "The open quantity and the date now refer to the balance only."),
    C("C3", "T3", "9-4425/1", "Same part on two open PO lines", ["order link"], "Only the revision and quantity tell 9-4425 from 9-4418."),
    C("C4", "T4", "9-4418/1", "Supplier switched to a newer drawing", ["revised drawing"], "The supplier now builds to a revision this PO line does not cover."),
    C("C5", "T5", "9-4431/1", "Two PO lines in one email (line 1)", ["mismatched line"], ""),
    C("C6", "T5", "9-4431/2", "Two PO lines in one email (line 2)", ["mismatched line"], "480 confirmed against 500 ordered, mentioned only in brackets."),
    C("C7", "T6", "9-4440/1", "Price change on open orders", ["price change"], ""),
    C("C8", "T7", "9-4447/1", "Supplier pulls the date in", ["moved date"], "An earlier date is a change but not a slip."),
    C("C9", "T8", "9-4452/1", "Newest email forwards the oldest promise", ["moved date", "forwarded"], "The newest email in the thread quotes a promise from 1 Dec; the 8 Dec email is the current one."),
  ];
  const RISKS = ["date slip", "partial shipment", "revision mismatch", "quantity mismatch", "price change"];
  // Gold rule: for each value take the fact with the latest information date (asOf), not the latest sent email.
  function gold(spec) {
    const po = POS.find((p) => p.link === spec.link);
    const facts = THREADS[spec.thread].filter((m) => m.facts[po.part]).map((m) => ({ asOf: m.asOf, ...m.facts[po.part] })).sort((a, b) => a.asOf.localeCompare(b.asOf));
    const last = (k, dflt) => facts.reduce((v, f) => (f[k] !== undefined ? f[k] : v), dflt);
    const delivery = last("date", po.need), rev = last("rev", po.rev), price = last("price", po.price), qty = last("qty", po.qty);
    const shipped = facts.reduce((s, f) => s + (f.ship || 0), 0), due = qty - shipped;
    const risks = [];
    if (delivery > po.need) risks.push("date slip");
    if (shipped > 0 && due > 0) risks.push("partial shipment");
    if (rev !== po.rev) risks.push("revision mismatch");
    if (qty !== po.qty) risks.push("quantity mismatch");
    if (Math.abs(price - po.price) > 1e-9) risks.push("price change");
    return { link: spec.link, rev, delivery, qty_due: due, price, risks };
  }
  const CASES = SPEC.map((s) => ({ id: s.id, title: s.title, tags: s.tags, why: s.why || undefined, thread: s.thread, expected: gold(s) }));
  const FIELDS = [
    { key: "link", label: "PO line (order link)", type: "text", critical: true },
    { key: "delivery", label: "Current ship date", type: "date", critical: true },
    { key: "qty_due", label: "Quantity still to come", type: "num" },
    { key: "rev", label: "Drawing revision", type: "label" },
    { key: "price", label: "Unit price", type: "num", tol: 0.001 },
    { key: "risks", label: "Risks flagged", type: "set" },
  ];
  // Two synthetic releases with different, realistic mistakes.
  const base = () => Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))]));
  const R1 = base(); // reads the order confirmation and misses later changes
  Object.assign(R1.C1, { delivery: "2027-01-20", risks: [] });
  Object.assign(R1.C2, { qty_due: 120, risks: ["date slip"] });
  Object.assign(R1.C3, { link: "9-4418/1", risks: ["date slip", "revision mismatch"] });
  Object.assign(R1.C4, { rev: "B", risks: [] });
  Object.assign(R1.C6, { qty_due: 500, risks: [] });
  Object.assign(R1.C9, { delivery: "2027-02-05", risks: [] });
  const R2 = base(); // reads the newest email, so the forward wins; treats any date change as a slip
  Object.assign(R2.C8, { risks: ["date slip"] });
  Object.assign(R2.C9, { delivery: "2027-02-05", risks: [] });
  const RELEASES = { "Extractor v1 (synthetic)": R1, "Extractor v2 (synthetic)": R2 };

  function riskTable() {
    const rows = RISKS.map((r) => {
      const cells = Object.values(RELEASES).map((rel) => {
        let tp = 0, fn = 0, fp = 0;
        CASES.forEach((c) => { const want = c.expected.risks.includes(r), got = ((rel[c.id] || {}).risks || []).includes(r); if (want && got) tp++; else if (want) fn++; else if (got) fp++; });
        const n = tp + fn;
        return `<td class="mono">${n ? `${tp}/${n} caught` : "none expected"}${fn ? ` <span class="pill bad">${fn} missed</span>` : ""}${fp ? ` <span class="pill warn">${fp} false</span>` : ""}</td>`;
      });
      return `<tr><td>${r}</td><td class="mono">${CASES.filter((c) => c.expected.risks.includes(r)).map((c) => c.id).join(", ") || "-"}</td>${cells.join("")}</tr>`;
    }).join("");
    return `<div class="tablewrap"><table><tr><th>Risk</th><th>Cases that have it</th>${Object.keys(RELEASES).map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${rows}</table></div>`;
  }
  const thread = (c) => `<b>${esc(c.title)}</b>${THREADS[c.thread].map((m) => `<div class="case" style="margin:6px 0"><div class="meta">${esc(m.from)} · sent ${m.sent}</div><div class="small" style="white-space:pre-wrap">${esc(m.body)}</div></div>`).join("")}`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ce-pos").innerHTML = `<div class="tablewrap"><table><tr><th>PO line</th><th>Part</th><th>Description</th><th>Rev</th><th>Qty</th><th>Need by</th><th>Unit price</th></tr>${POS.map((p) => `<tr><td class="mono">${p.link}</td><td class="mono">${p.part}</td><td>${esc(p.desc)}</td><td>${p.rev}</td><td class="mono">${p.qty}</td><td class="mono">${p.need}</td><td class="mono">${p.price.toFixed(2)}</td></tr>`).join("")}</table></div>`;
    document.getElementById("ce-risks").innerHTML = riskTable();
    ReleaseScorer.mount({
      mount: "ce-scorer", slug: "cereal-supplier-emails", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: thread, criticalLabel: "Wrong PO line or ship date", criticalNote: "A wrong link or an old date means the slip is not seen until the parts are late.",
    });
  });
})();
