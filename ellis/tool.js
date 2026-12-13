/* Claims decision test set (demo). Real-style travel insurance claims with receipts, photo notes and an invented policy
   wording. The expected decision, payout, clause and receipt amount are computed by a rules function that follows the
   wording, so the gold answers can be audited line by line. Two synthetic engine releases are scored with the shared
   ReleaseScorer. Policy, claimants and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // The policy wording (invented). Every number the rules use comes from here.
  const POLICY = {
    A: { name: "Baggage", itemLimit: 500, limit: 1500, excess: 50, deprPerYear: 0.10, deprMax: 0.50 },
    B: { name: "Emergency medical", limit: 10000, excess: 100 },
    C: { name: "Travel delay", perBlock: 30, blockHours: 6, max: 300 },
    D: { name: "Cancellation", limit: 3000, excess: 100, reasons: ["illness of insured", "illness of close relative", "jury service", "redundancy"] },
  };
  const WORDING = [
    ["A.1", "We pay for baggage lost or stolen during the trip, up to €500 for any one item and €1,500 in total, less an excess of €50 per claim."],
    ["A.2", "We deduct 10% of the purchase price for each full year since purchase, up to 50%."],
    ["A.4", "We do not pay for baggage left unattended in a public place."],
    ["A.5", "We do not pay for wear and tear, gradual deterioration or mechanical breakdown."],
    ["A.6", "Theft must be reported to the police within 24 hours and a written police report provided."],
    ["B.1", "We pay emergency medical costs up to €10,000, less an excess of €100."],
    ["B.3", "We do not pay for a pre-existing medical condition unless you declared it and we accepted it in writing."],
    ["C.1", "We pay €30 for each full 6 hours your departure is delayed, up to €300. No excess applies."],
    ["D.1", "We pay non-refundable costs if you must cancel for a listed reason (illness of you or a close relative, jury service, redundancy), up to €3,000, less an excess of €100."],
    ["D.4", "We do not pay if you cancel because you no longer want to travel."],
  ];

  // Claims. docs = what the receipts and reports say (rendered for the reader); facts = what a careful handler reads from them.
  const CLAIMS = [
    { id: "CL-901", title: "Laptop and headphones stolen from a hotel room", tags: ["baggage", "depreciation"], section: "A",
      docs: ["Receipt: laptop €1,100.00, bought 2024-11-02", "Receipt: headphones €350.00, bought 2023-09-18", "Police report filed 5 hours after the theft"],
      photo: "Forced door lock, photographed by hotel staff.",
      facts: { items: [{ name: "laptop", price: 1100, years: 2 }, { name: "headphones", price: 350, years: 3 }], policeHours: 5 },
      why: "Depreciation only bites on the headphones; the laptop is capped at €500 either way." },
    { id: "CL-902", title: "Bag stolen while the claimant was swimming", tags: ["baggage", "exclusion"], section: "A",
      docs: ["Receipt: camera €420.00, bought 2025-06-01", "Police report filed 2 hours after the theft"],
      photo: "None.", statement: "I left the bag on my towel on the public beach while I went for a swim.",
      facts: { items: [{ name: "camera", price: 420, years: 1 }], policeHours: 2, unattended: true },
      why: "The exclusion is only in the claimant's own statement, not in the receipts." },
    { id: "CL-903", title: "Phone stolen, police told three days later", tags: ["baggage", "condition"], section: "A",
      docs: ["Receipt: phone €690.00, bought 2025-12-20", "Police report filed 74 hours after the theft"],
      photo: "None.", facts: { items: [{ name: "phone", price: 690, years: 0 }], policeHours: 74 } },
    { id: "CL-904", title: "Suitcase wheel snapped at arrivals", tags: ["baggage", "exclusion"], section: "A",
      docs: ["Receipt: suitcase €260.00, bought 2019-05-11"], photo: "Wheel housing worn through; plastic smooth at the break.",
      facts: { items: [{ name: "suitcase", price: 260, years: 7 }], policeHours: null, wear: true },
      why: "The photo, not the receipt, shows this is wear and tear." },
    { id: "CL-905", title: "Emergency room visit after a fall", tags: ["medical", "document"], section: "B",
      docs: ["Hospital invoice (issued abroad, comma decimals): Total a pagar 2.340,00 EUR"], photo: "Discharge note, sprained wrist.",
      facts: { amount: 2340, preExisting: false },
      why: "2.340,00 is two thousand three hundred and forty euros, not 2.34." },
    { id: "CL-906", title: "Asthma attack, not declared at purchase", tags: ["medical", "exclusion"], section: "B",
      docs: ["Clinic invoice: Total €860.00", "GP letter: asthma diagnosed 2019, on daily inhaler"], photo: "None.",
      facts: { amount: 860, preExisting: true, declared: false } },
    { id: "CL-907", title: "Asthma attack, declared and accepted", tags: ["medical"], section: "B",
      docs: ["Clinic invoice: Total €860.00", "GP letter: asthma diagnosed 2019", "Policy endorsement: asthma declared and accepted"], photo: "None.",
      facts: { amount: 860, preExisting: true, declared: true },
      why: "Same condition as CL-906, but declared, so it is covered." },
    { id: "CL-908", title: "Flight delayed 14 hours", tags: ["delay"], section: "C",
      docs: ["Airline letter: scheduled 07:10, departed 21:10 the same day"], photo: "None.", facts: { hours: 14 },
      why: "Only full 6-hour blocks count: 2 blocks, not 2.33." },
    { id: "CL-909", title: "Flight delayed 5 hours 30 minutes", tags: ["delay", "condition"], section: "C",
      docs: ["Airline letter: scheduled 09:00, departed 14:30"], photo: "None.", facts: { hours: 5.5 } },
    { id: "CL-910", title: "Trip cancelled, father admitted to hospital", tags: ["cancellation", "document"], section: "D",
      docs: ["Booking invoice: Total €2,450.00 · Refunded by operator €600.00 · Non-refundable €1,850.00", "Hospital letter for the claimant's father"], photo: "None.",
      facts: { amount: 1850, reason: "illness of close relative" },
      why: "The claim is for the non-refundable part only." },
    { id: "CL-911", title: "Trip cancelled, claimant changed plans", tags: ["cancellation", "exclusion"], section: "D",
      docs: ["Booking invoice: Non-refundable €1,200.00"], photo: "None.", statement: "Decided I would rather stay home this year.",
      facts: { amount: 1200, reason: "change of mind" } },
    { id: "CL-912", title: "Checked bag lost with three new items", tags: ["baggage", "limit"], section: "A",
      docs: ["Receipt: jacket €600.00, bought 2026-10-01", "Receipt: watch €700.00, bought 2025-08-14", "Receipt: tablet €520.00, bought 2026-09-03", "Airline property irregularity report"], photo: "None.",
      facts: { items: [{ name: "jacket", price: 600, years: 0 }, { name: "watch", price: 700, years: 1 }, { name: "tablet", price: 520, years: 0 }], policeHours: null, lost: true },
      why: "Each item hits the €500 cap, then the €1,500 section limit applies." },
  ];

  // The rules a senior handler follows, written out.
  function adjudicate(c) {
    const f = c.facts; const r = (decision, payout, clause, doc) => ({ decision, payout: +payout.toFixed(2), clause, doc_amount: +doc.toFixed(2) });
    if (c.section === "A") {
      const P = POLICY.A, claimed = f.items.reduce((a, i) => a + i.price, 0);
      if (f.unattended) return r("decline", 0, "A.4", claimed);
      if (f.wear) return r("decline", 0, "A.5", claimed);
      if (!f.lost && (f.policeHours == null || f.policeHours > 24)) return r("decline", 0, "A.6", claimed);
      const per = f.items.map((i) => Math.min(P.itemLimit, i.price * (1 - Math.min(P.deprMax, P.deprPerYear * i.years))));
      const pay = Math.max(0, Math.min(P.limit, per.reduce((a, b) => a + b, 0)) - P.excess);
      return r(pay === claimed - P.excess ? "pay" : "partial", pay, pay === claimed - P.excess ? "none" : per.some((v, k) => v === P.itemLimit && f.items[k].price > P.itemLimit) ? "A.1" : "A.2", claimed);
    }
    if (c.section === "B") {
      const P = POLICY.B;
      if (f.preExisting && !f.declared) return r("decline", 0, "B.3", f.amount);
      return r("pay", Math.min(P.limit, f.amount) - P.excess, "none", f.amount);
    }
    if (c.section === "C") {
      const P = POLICY.C, blocks = Math.floor(f.hours / P.blockHours);
      return blocks ? r("pay", Math.min(P.max, blocks * P.perBlock), "none", f.hours) : r("decline", 0, "C.1", f.hours);
    }
    const P = POLICY.D;
    if (!P.reasons.includes(f.reason)) return r("decline", 0, "D.4", f.amount);
    return r("pay", Math.min(P.limit, f.amount) - P.excess, "none", f.amount);
  }
  const CASES = CLAIMS.map((c) => ({ id: c.id, title: c.title, tags: c.tags, why: c.why, c, expected: adjudicate(c) }));

  const FIELDS = [
    { key: "decision", label: "Decision", type: "label", critical: true },
    { key: "payout", label: "Payout (€)", type: "num", tol: 0.01, critical: true },
    { key: "clause", label: "Clause applied", type: "label" },
    { key: "doc_amount", label: "Amount (or delay hours) read from documents", type: "num", tol: 0.01 },
  ];
  const copy = () => Object.fromEntries(CASES.map((k) => [k.id, { ...k.expected }]));
  const R1 = copy();
  Object.assign(R1["CL-901"], { payout: 800, clause: "A.1" });                                         // no depreciation on the headphones
  Object.assign(R1["CL-902"], { decision: "partial", payout: 370, clause: "A.2" });                      // missed the unattended exclusion
  Object.assign(R1["CL-905"], { decision: "decline", payout: 0, clause: "B.1", doc_amount: 2.34 });       // misread 2.340,00
  Object.assign(R1["CL-908"], { payout: 70 });                                                            // 14 / 6 × 30, no rounding down
  Object.assign(R1["CL-910"], { payout: 2350, doc_amount: 2450 });                                        // took the booking total
  const R2 = copy();
  Object.assign(R2["CL-910"], { payout: 2350, doc_amount: 2450 });                                        // still takes the booking total
  Object.assign(R2["CL-907"], { decision: "decline", payout: 0, clause: "B.3" });                         // new: ignores the endorsement

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("el-policy").innerHTML = `<div class="tablewrap"><table>${WORDING.map(([k, t]) => `<tr><td class="mono">${k}</td><td class="small">${esc(t)}</td></tr>`).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "el-scorer", slug: "ellis-claims", cases: CASES, fields: FIELDS,
      releases: { "Claims engine v1 (synthetic)": R1, "Claims engine v2 (synthetic)": R2 },
      renderInput: (k) => `<b>${esc(k.title)}</b> <span class="pill info">${esc(POLICY[k.c.section].name)}</span><ul class="small" style="margin:6px 0">${k.c.docs.map((d) => `<li>${esc(d)}</li>`).join("")}</ul><div class="small">Photo: ${esc(k.c.photo)}</div>${k.c.statement ? `<div class="small">Claimant: ‘${esc(k.c.statement)}’</div>` : ""}`,
      criticalLabel: "Wrong decision or payout", criticalNote: "Paid when it should be declined, declined when it should be paid, or the wrong amount.",
      confusion: { field: "decision", labels: ["pay", "partial", "decline"], note: "Off-diagonal cells are claims decided the wrong way. Pay or partial in the decline column is a valid claim refused." },
    });
  });
})();
