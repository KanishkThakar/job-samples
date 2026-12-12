/* Case fact test set (demo). Eight synthetic case files (complaints, summonses, letters, orders), the correct parties,
   next response deadline and amount claimed with a page cite for each, and two synthetic extraction releases scored
   field by field. Deadlines are computed from the periods stated in the documents and a synthetic court-day rule;
   cites are found by locating the controlling sentence. Every court, party and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const COURT = "Superior Court of Westmarch County (fictional)";
  const HOLIDAYS = ["2026-05-25", "2026-07-03", "2026-09-07", "2026-11-26", "2026-11-27"]; // court closure days listed in the synthetic local rules
  const d = (s) => new Date(s + "T00:00:00Z"), iso = (t) => t.toISOString().slice(0, 10);
  const addDays = (s, n) => { const t = d(s); t.setUTCDate(t.getUTCDate() + n); return iso(t); };
  const courtDay = (s) => d(s).getUTCDay() % 6 !== 0 && !HOLIDAYS.includes(s);
  const roll = (s) => { while (!courtDay(s)) s = addDays(s, 1); return s; };
  const due = (from, days) => roll(addDays(from, days));          // count calendar days, then roll to the next court day
  const long = (s) => d(s).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
  const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2 });

  // Each case: documents with pages, plus pointers to the sentence that controls each answer.
  const CASES = [];
  const add = (id, title, tags, docs, ans, why) => CASES.push({ id, title, tags, docs, ans, why });
  { const served = "2026-03-09", dl = due(served, 21);
    add("K1", "Complaint and summons, clean", ["clean"], [
      ["Complaint", [`Harlan Okafor-Reyes, Plaintiff, v. Brightwell Storage Inc., Defendant.`, `Count I, breach of lease. Plaintiff demands judgment of ${money(48200)}.`]],
      ["Summons", [`To Brightwell Storage Inc.: you must serve a response within 21 days after service of this summons. Served on ${long(served)}.`]]],
      { parties: ["Harlan Okafor-Reyes", "Brightwell Storage Inc."], deadline: dl, dlAt: "within 21 days after service", amount: 48200, amAt: "demands judgment of" }); }
  { const served = "2026-04-13", dl = due(served, 26);
    add("K2", "Deadline lands on a Saturday", ["court-day rule"], [
      ["Complaint", [`Marisol Tan, Plaintiff, v. Quarry Lane Builders LLC, Defendant.`, `Plaintiff seeks damages of ${money(132750)} for defective work.`]],
      ["Summons", [`Respond within 26 days after service. Served on ${long(served)}. Local Rule 6 (synthetic): a deadline that falls on a weekend or court closure day moves to the next court day.`]]],
      { parties: ["Marisol Tan", "Quarry Lane Builders LLC"], deadline: dl, dlAt: "Respond within 26 days", amount: 132750, amAt: "seeks damages of", naive: addDays(served, 26) },
      "26 days after 13 April is a Saturday; the response is due the Monday after."); }
  { const served = "2026-05-04", orig = due(served, 21), ext = "2026-06-12";
    add("K3", "Stipulated extension in a later order", ["superseded deadline"], [
      ["Complaint", [`Teodor Lindqvist, Plaintiff, v. Pell & Arrow Freight Co., Defendant.`, `Plaintiff claims ${money(76000)} in unpaid invoices.`]],
      ["Summons", [`Respond within 21 days after service. Served on ${long(served)}.`]],
      ["Stipulation and Order", [`The parties stipulate, and the Court orders, that the time for Defendant to respond to the Complaint is extended to ${long(ext)}.`, `SO ORDERED.`]]],
      { parties: ["Teodor Lindqvist", "Pell & Arrow Freight Co."], deadline: ext, dlAt: "is extended to", amount: 76000, amAt: "claims", old: orig, oldAt: "Respond within 21 days" },
      "The summons deadline was replaced by a later order."); }
  { const served = "2026-06-01", dl = due(served, 21);
    add("K4", "Amended complaint changes the amount and adds a party", ["superseded amount", "parties"], [
      ["Complaint", [`Odile Brandt, Plaintiff, v. Corvane Medical Supply Inc., Defendant.`, `Plaintiff demands ${money(250000)}.`]],
      ["First Amended Complaint", [`Odile Brandt, Plaintiff, v. Corvane Medical Supply Inc. and Vessel Logistics LP, Defendants.`, `The First Amended Complaint supersedes the Complaint.`, `Plaintiff now demands ${money(410000)} from Defendants jointly.`]],
      ["Summons on Amended Complaint", [`Respond within 21 days after service of the First Amended Complaint. Served on ${long(served)}.`]]],
      { parties: ["Odile Brandt", "Corvane Medical Supply Inc.", "Vessel Logistics LP"], deadline: dl, dlAt: "Respond within 21 days after service of the First", amount: 410000, amAt: "now demands", oldAmount: 250000, oldAmAt: "Plaintiff demands" },
      "The amended pleading replaces the original amount and adds a defendant."); }
  { const served = "2026-06-22", dl = due(served, 21);
    add("K5", "Demand letter with a different number", ["amount trap"], [
      ["Letter", [`Re: Ingrid Moss / Halden Fitness Partners. Our client will accept ${money(95000)} to resolve this matter before suit.`]],
      ["Complaint", [`Ingrid Moss, Plaintiff, v. Halden Fitness Partners, Defendant.`, `Plaintiff demands judgment of ${money(180000)}, plus costs.`]],
      ["Summons", [`Respond within 21 days after service. Served on ${long(served)}.`]]],
      { parties: ["Ingrid Moss", "Halden Fitness Partners"], deadline: dl, dlAt: "Respond within 21 days", amount: 180000, amAt: "demands judgment of", letterAmount: 95000, letterAt: "will accept" },
      "A pre-suit settlement figure is not the amount claimed."); }
  { const served = "2026-07-06", dl = due(served, 21);
    add("K6", "Renamed defendant and a dismissed party", ["parties"], [
      ["Complaint", [`Bao Nguyen-Hart, Plaintiff, v. Ridgeline Holdings LLC (formerly known as Ridgeline Partners LLC) and Osprey Valet Services, Defendants.`, `Plaintiff demands ${money(64500)}.`]],
      ["Summons", [`Respond within 21 days after service. Served on ${long(served)}.`]],
      ["Order of Partial Dismissal", [`On Plaintiff's notice, all claims against Osprey Valet Services are dismissed without prejudice.`]]],
      { parties: ["Bao Nguyen-Hart", "Ridgeline Holdings LLC"], deadline: dl, dlAt: "Respond within 21 days", amount: 64500, amAt: "Plaintiff demands" },
      "The former name is not a second party, and a dismissed defendant is no longer in the case."); }
  { const signed = "2026-11-10", entered = "2026-11-12", dl = due(entered, 14);
    add("K7", "Deadline counted from entry, ending on a closure day", ["court-day rule", "order date"], [
      ["Complaint", [`Priya Castellanos, Plaintiff, v. Tidewater Kiln Works Inc., Defendant.`, `Plaintiff demands ${money(57300)}.`]],
      ["Order on Motion to Dismiss", [`The motion is denied. Defendant shall answer within 14 days of entry of this order.`, `Signed ${long(signed)}. Entered on the docket ${long(entered)}.`, `Local Rule 6 (synthetic): a deadline on a weekend or court closure day (closure days this year include ${long("2026-11-26")} and ${long("2026-11-27")}) moves to the next court day.`]]],
      { parties: ["Priya Castellanos", "Tidewater Kiln Works Inc."], deadline: dl, dlAt: "within 14 days of entry", amount: 57300, amAt: "Plaintiff demands", signedDl: due(signed, 14) },
      "The period runs from entry, not signature, and 14 days after entry is a court closure day."); }
  { const served = "2026-08-18", dl = due(served, 21);
    add("K8", "Amount split across counts", ["amount trap"], [
      ["Complaint", [`Lorne Abernathy, Plaintiff, v. Saltmarsh Printing Co., Defendant.`, `Count I, unpaid invoices: ${money(60000)}.`, `Count II, late fees under the contract: ${money(35500)}.`, `Plaintiff demands judgment on all counts.`]],
      ["Summons", [`Respond within 21 days after service. Served on ${long(served)}.`]]],
      { parties: ["Lorne Abernathy", "Saltmarsh Printing Co."], deadline: dl, dlAt: "Respond within 21 days", amount: 60000 + 35500, amAt: "Count I, unpaid invoices", count1: 60000 },
      "The claim is the sum of both counts; the cite points to where the counts start."); }

  // Cite = "Doc n p.m" of the page that holds the controlling sentence (one sentence per printed page here).
  const pages = (c) => c.docs.flatMap(([name, ps], i) => ps.map((t, j) => ({ cite: `Doc ${i + 1} p.${j + 1}`, name, t })));
  const cite = (c, phrase) => { const hit = pages(c).filter((p) => p.t.includes(phrase)); if (hit.length !== 1) throw new Error(`${c.id}: "${phrase}" found ${hit.length} times`); return hit[0].cite; };
  CASES.forEach((c) => { c.expected = { parties: c.ans.parties, deadline: c.ans.deadline, deadline_cite: cite(c, c.ans.dlAt), amount: c.ans.amount, amount_cite: cite(c, c.ans.amAt) }; });
  const FIELDS = [
    { key: "parties", label: "Current parties", type: "set" },
    { key: "deadline", label: "Next response deadline", type: "date", critical: true },
    { key: "deadline_cite", label: "Deadline cite", type: "text" },
    { key: "amount", label: "Amount claimed", type: "num", tol: 0.5, critical: true },
    { key: "amount_cite", label: "Amount cite", type: "text" },
  ];
  // Two synthetic releases, built from the gold answers with the mistakes an extractor plausibly makes.
  const K = Object.fromEntries(CASES.map((c) => [c.id, c]));
  const base = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected, parties: c.expected.parties.slice() }]));
  const R1 = base(), R2 = base();
  Object.assign(R1.K2, { deadline: K.K2.ans.naive });
  Object.assign(R1.K3, { deadline: K.K3.ans.old, deadline_cite: cite(K.K3, K.K3.ans.oldAt) });
  Object.assign(R1.K4, { amount: K.K4.ans.oldAmount, amount_cite: cite(K.K4, K.K4.ans.oldAmAt), parties: ["Odile Brandt", "Corvane Medical Supply Inc."] });
  Object.assign(R1.K5, { amount: K.K5.ans.letterAmount, amount_cite: cite(K.K5, K.K5.ans.letterAt) });
  Object.assign(R1.K6, { parties: ["Bao Nguyen-Hart", "Ridgeline Holdings LLC", "Ridgeline Partners LLC", "Osprey Valet Services"] });
  Object.assign(R1.K8, { amount: K.K8.ans.count1 });
  Object.assign(R2.K4, { amount_cite: cite(K.K4, K.K4.ans.oldAmAt) });
  Object.assign(R2.K7, { deadline: K.K7.ans.signedDl });
  Object.assign(R2.K6, { parties: ["Bao Nguyen-Hart", "Ridgeline Holdings LLC", "Osprey Valet Services"] });

  const renderInput = (c) => `<b>${esc(c.title)}</b><div class="small note">${COURT} · Case No. 9-CV-26-${c.id.slice(1).padStart(4, "0")}</div><div class="pf-docs">${pages(c).map((p) => `<div class="pf-page"><div class="meta">${p.cite} · ${esc(p.name)}</div>${esc(p.t)}</div>`).join("")}</div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pf-rule").innerHTML = `Deadlines here are computed, not typed: the period in the document, counted in calendar days from the trigger date, then moved past weekends and the synthetic closure days (${HOLIDAYS.map(long).join("; ")}). Computed deadlines: ${CASES.map((c) => `${c.id} ${c.expected.deadline}`).join(" · ")}.`;
    ReleaseScorer.mount({
      mount: "pf-scorer", slug: "parley-case-facts", cases: CASES.map(({ id, title, tags, why, expected, docs }) => ({ id, title, tags, why, expected, docs })), fields: FIELDS,
      releases: { "Extractor v1 (synthetic)": R1, "Extractor v2 (synthetic)": R2 },
      renderInput, criticalLabel: "Wrong deadline or amount", criticalNote: "A wrong deadline or amount changes what a lawyer files and when.",
    });
  });
})();
