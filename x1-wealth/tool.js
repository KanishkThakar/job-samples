/* Family document test set (demo). Eleven synthetic documents for one invented family's entities: capital call notices,
   an amended call, a K-1, a trust distribution letter, a brokerage statement and a distribution notice. The correct
   owning entity, amount and due date are computed from each document's terms (percent of the current commitment,
   business-day deadlines, day-first dates, amendments), and two synthetic extraction releases are scored with the
   shared scorer. Every family, entity, fund and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (n) => (n < 0 ? "(" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (n < 0 ? ")" : "");
  const iso = (d) => d.toISOString().slice(0, 10);
  // Add n business days (Monday to Friday; holidays are not modelled, and each notice says so).
  function addBusinessDays(s, n) { const d = new Date(s + "T00:00:00Z"); while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) n--; } return iso(d); }
  const longDate = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
  const doc = (head, body) => `<div class="card" style="padding:12px 14px;margin:6px 0;font-size:13.5px"><div><b>${head}</b></div>${body}</div>`;
  // Each document: its terms (used to compute the gold answer) and how it reads.
  const DOCS = [
    { id: "X01", type: "capital call", tags: ["business days"], t: { investor: "Marlow Holdings LLC", commitment: 500000, pct: 10, notice: "2026-11-20", bdays: 10 },
      text: (t) => doc("Oriskel Growth IV, L.P. · Capital Call Notice No. 6", `Notice date: ${longDate(t.notice)}<br>Investor: ${t.investor}<br>Capital commitment: ${money(t.commitment)}<br>This call: ${t.pct}% of commitment.<br>Payment is due within ${t.bdays} business days (Monday to Friday) of the notice date.`) },
    { id: "X02", type: "capital call", tags: ["entity trap"], why: "The notice is mailed care of the LLC, but the investor of record is the trust.", t: { investor: "Marlow Family Trust (2014)", commitment: 300000, pct: 12, due: "2026-12-11" },
      text: (t) => doc("Vellmoor Credit Opportunities II · Drawdown Notice", `To: E. Marlow, c/o Marlow Holdings LLC, 555 Example Ave<br>Investor of record: ${t.investor}<br>Commitment: ${money(t.commitment)} · Drawdown: ${t.pct}%<br>Due date: ${longDate(t.due)}`) },
    { id: "X03", type: "capital call", tags: ["amendment"], why: "The amended notice replaces the amount and the date in X04.", t: { investor: "Marlow Holdings LLC", amount: 60000, due: "2026-12-18" },
      text: (t) => doc("Saltmarsh Real Estate III · AMENDED Capital Call No. 3", `This notice amends and replaces Capital Call No. 3 dated November 2, 2026.<br>Investor: ${t.investor}<br>Amount due: ${money(t.amount)}<br>Due date: ${longDate(t.due)}`) },
    { id: "X04", type: "capital call", tags: ["amendment"], superseded: true, t: { investor: "Marlow Holdings LLC", amount: 75000, due: "2026-12-04" },
      text: (t) => doc("Saltmarsh Real Estate III · Capital Call No. 3 (November 2, 2026)", `Investor: ${t.investor}<br>Amount due: ${money(t.amount)}<br>Due date: ${longDate(t.due)}`) },
    { id: "X05", type: "k-1", tags: ["tax form", "negative amount"], t: { investor: "Marlow 2019 GST Trust", amount: -12430 },
      text: (t) => doc("Schedule K-1 (Form 1065), tax year 2025 · Oriskel Growth IV, L.P.", `Part II, partner's name: ${t.investor}<br>Box 1, ordinary business income (loss): ${money(t.amount)}<br>Box 19, distributions: none`) },
    { id: "X06", type: "trust letter", tags: ["entity trap"], why: "The trust is paying out; the beneficiary is not the owning entity.", t: { investor: "Marlow Family Trust (2014)", amount: 25000, due: "2026-12-15" },
      text: (t) => doc("Letter from the trustee · Marlow Family Trust (2014)", `The trustee approves a distribution of ${money(t.amount)} from the trust to beneficiary J. Marlow, to be paid on ${longDate(t.due)}.`) },
    { id: "X07", type: "statement", tags: ["which number"], why: "A statement has several balances; the holding value is the ending one.", t: { investor: "Marlow Holdings LLC", amount: 1284410.22, begin: 1251980.07 },
      text: (t) => doc("Brokerage statement, November 2026 · Account ending 9-0417", `Account owner: ${t.investor}<br>Beginning balance: ${money(t.begin)}<br>Deposits ${money(20000)} · Withdrawals ${money(0)} · Change in value ${money(t.amount - t.begin - 20000)}<br>Ending balance: ${money(t.amount)}`) },
    { id: "X08", type: "capital call", tags: ["old commitment"], why: "The side letter raised the commitment; the call is a percent of the current figure.", t: { investor: "Marlow Holdings LLC", commitment: 400000, oldCommitment: 250000, pct: 15, due: "2026-12-22" },
      text: (t) => doc("Oriskel Growth IV, L.P. · Capital Call Notice No. 7", `Investor: ${t.investor}<br>Original commitment: ${money(t.oldCommitment)} (subscription agreement, 2024)<br>Commitment as increased by side letter of June 2, 2025: ${money(t.commitment)}<br>This call: ${t.pct}% of commitment.<br>Due date: ${longDate(t.due)}`) },
    { id: "X09", type: "capital call", tags: ["date format"], why: "The administrator writes dates day first, and says so.", t: { investor: "Marlow 2019 GST Trust", amount: 32500, due: "2026-12-01" },
      text: (t) => { const [y, m, d] = t.due.split("-"); return doc("Vellmoor Credit Opportunities II (Luxembourg administrator) · Call Notice", `Investor: ${t.investor}<br>Amount: ${money(t.amount)}<br>Value date for payment: ${d}.${m}.${y} (dates are DD.MM.YYYY)`); } },
    { id: "X10", type: "distribution notice", tags: ["not a call"], why: "Money coming in is not a payment to make.", t: { investor: "Marlow Foundation", amount: 18500, due: "2026-12-18" },
      text: (t) => doc("Saltmarsh Real Estate III · Distribution Notice", `Investor: ${t.investor}<br>Distribution amount: ${money(t.amount)}<br>Payment date: ${longDate(t.due)}<br>No action is required.`) },
    { id: "X11", type: "capital call", tags: ["which number"], why: "The total due includes equalisation interest.", t: { investor: "Marlow Foundation", principal: 40000, interest: 1236.71, due: "2026-12-14" },
      text: (t) => doc("Oriskel Growth IV, L.P. · Capital Call (subsequent closing)", `Investor: ${t.investor}<br>Capital contribution: ${money(t.principal)}<br>Equalisation interest: ${money(t.interest)}<br>Total due: ${money(t.principal + t.interest)}<br>Due date: ${longDate(t.due)}`) },
  ];
  function gold(d) {
    const t = d.t;
    const amount = t.pct ? +(t.commitment * t.pct / 100).toFixed(2) : t.principal ? +(t.principal + t.interest).toFixed(2) : t.amount;
    const due = t.bdays ? addBusinessDays(t.notice, t.bdays) : t.due;
    const e = { doc_type: d.type, entity: t.investor, amount, status: d.superseded ? "superseded" : "active" };
    if (due && d.type !== "distribution notice") e.due = due;
    if (d.type === "distribution notice") e.due = "none";
    return e;
  }
  const CASES = DOCS.map((d) => ({ id: d.id, title: d.text(d.t).match(/<b>(.*?)<\/b>/)[1], tags: d.tags, why: d.why, d, expected: gold(d) }));
  const FIELDS = [
    { key: "doc_type", label: "Document type", type: "label" },
    { key: "entity", label: "Owning entity", type: "text", critical: true },
    { key: "amount", label: "Amount", type: "num", tol: 0.01, critical: true },
    { key: "due", label: "Due date (none if no payment is due)", type: "text", critical: true },
    { key: "status", label: "Active or superseded", type: "label" },
  ];
  const G = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = JSON.parse(JSON.stringify(G)), R2 = JSON.parse(JSON.stringify(G));
  Object.assign(R1.X02, { entity: "Marlow Holdings LLC" });
  Object.assign(R1.X04, { status: "active" });
  Object.assign(R1.X07, { amount: 1251980.07 });
  Object.assign(R1.X08, { amount: 37500 });
  Object.assign(R1.X09, { due: "2026-01-12" });
  Object.assign(R1.X06, { entity: "J. Marlow" });
  // v2 fixes the entity, amendment, commitment and date errors, still reads the beginning balance,
  // and newly treats the distribution notice as a capital call with a due date.
  Object.assign(R2.X07, { amount: 1251980.07 });
  Object.assign(R2.X10, { doc_type: "capital call", due: "2026-12-18" });
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("xw-entities").innerHTML = `<div class="small">Entities in this synthetic family office: <b>Marlow Holdings LLC</b>, <b>Marlow Family Trust (2014)</b>, <b>Marlow 2019 GST Trust</b>, <b>Marlow Foundation</b>. The expected answers are computed from each document's terms: a call amount is the stated percent of the <i>current</i> commitment plus any equalisation interest; a business-day deadline counts Monday to Friday; an amended notice replaces the original, which is marked superseded; a distribution notice has no due date. X01 is dated ${longDate(DOCS[0].t.notice)}, so 10 business days later is ${longDate(G.X01.due)}.</div>`;
    ReleaseScorer.mount({
      mount: "xw-scorer", slug: "x1-family-documents", cases: CASES, fields: FIELDS,
      releases: { "Document reader v1 (synthetic)": R1, "Document reader v2 (synthetic)": R2 },
      renderInput: (c) => c.d.text(c.d.t),
      criticalLabel: "Wrong entity, amount or due date", criticalNote: "Each one is a payment filed under the wrong name, for the wrong amount, or late.",
    });
  });
})();
