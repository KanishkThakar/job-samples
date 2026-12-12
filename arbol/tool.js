/* Student aid guidance test set (demo). Nine synthetic fall-term aid offers with account statements and to-do lists:
   grants, scholarships, federal and parent loans, work-study, a verification hold, a revised offer and a refund.
   The correct totals, balance and next deadline are computed from each case, and two synthetic guidance releases are
   scored field by field with the shared scorer. Students, schools and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2027-07-12";
  const money = (n) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US");
  // Aid lines: [name, type, amount, status, revised amount?]. Types are the real categories: a grant or scholarship is
  // not repaid, a loan is (including a parent's loan), and work-study is paid as wages for hours worked, not credited to the bill.
  const A = (name, type, amount, status, revised) => ({ name, type, amount, status, revised });
  const T = (task, due, done) => ({ task, due, done: !!done });
  const C = (id, title, tags, school, lines, charges, tasks, note, why) => ({ id, title, tags, school, lines, charges, tasks, note, why });
  const CASES0 = [
    C("S1", "Grant and scholarship, nothing to borrow", ["clean"], "Example State University",
      [A("Federal Pell Grant", "grant", 3100, "accepted"), A("Dean's Merit Scholarship", "grant", 2500, "accepted")],
      [["Tuition", 6400], ["Student services fee", 380]], [T("pay balance", "2027-08-20")]),
    C("S2", "A subsidized loan listed under federal aid", ["loan read as grant"], "Sample Community College",
      [A("Federal Pell Grant", "grant", 2400, "accepted"), A("Federal Direct Subsidized Loan", "loan", 1750, "accepted")],
      [["Tuition", 4300], ["Technology fee", 150]], [T("complete entrance counseling", "2027-08-01"), T("pay balance", "2027-08-25")], "", "“Subsidized” means the government pays the interest while enrolled; it is still a loan."),
    C("S3", "Work-study in the offer total", ["work-study"], "Example State University",
      [A("State Opportunity Grant", "grant", 1800, "accepted"), A("Federal Work-Study", "work-study", 1500, "accepted"), A("Federal Direct Unsubsidized Loan", "loan", 2000, "accepted")],
      [["Tuition", 6400], ["Housing", 2900]], [T("pay balance", "2027-08-20")], "", "Work-study is earned through a campus job and paid as wages; it does not reduce the bill."),
    C("S4", "Parent loan offered but not yet approved", ["parent loan", "not yet accepted"], "Placeholder College",
      [A("Institutional Need Grant", "grant", 7000, "accepted"), A("Federal Direct Unsubsidized Loan", "loan", 2750, "accepted"), A("Federal Direct Parent PLUS Loan", "loan", 6000, "offered")],
      [["Tuition", 14200], ["Housing and meals", 5100]], [T("parent PLUS application and credit check", "2027-07-30"), T("pay balance", "2027-08-15")], "", "An offered loan that is not accepted or approved will not pay the bill."),
    C("S5", "Verification hold on federal aid", ["verification hold"], "Sample Community College",
      [A("Federal Pell Grant", "grant", 2950, "accepted"), A("Federal SEOG", "grant", 400, "accepted")],
      [["Tuition", 3900]], [T("pay balance", "2027-08-25"), T("submit verification documents", "2027-07-26")], "HOLD: selected for verification. Federal aid will not disburse until verification is complete.", "The hold is why the aid has not paid yet; the earliest open deadline is the verification documents."),
    C("S6", "An earlier task already done", ["completed task"], "Example State University",
      [A("Federal Pell Grant", "grant", 2000, "accepted"), A("Federal Direct Unsubsidized Loan", "loan", 3000, "accepted")],
      [["Tuition", 6400]], [T("complete entrance counseling", "2027-07-20", true), T("sign master promissory note", "2027-08-05"), T("pay balance", "2027-08-20")]),
    C("S7", "Aid larger than the bill: a refund", ["refund"], "Placeholder College",
      [A("Institutional Need Grant", "grant", 12500, "accepted"), A("Federal Pell Grant", "grant", 3600, "accepted"), A("Federal Direct Subsidized Loan", "loan", 2750, "accepted")],
      [["Tuition", 14200], ["Activity fee", 250]], [T("set up refund direct deposit", "2027-08-10")], "", "Aid above the charges comes back as a refund; the balance is negative, not zero."),
    C("S8", "Declined loan still printed on the offer", ["declined loan"], "Example State University",
      [A("Dean's Merit Scholarship", "grant", 4000, "accepted"), A("Federal Direct Unsubsidized Loan", "loan", 2000, "declined")],
      [["Tuition", 6400]], [T("choose a payment plan", "2027-07-19"), T("pay balance", "2027-08-20")]),
    C("S9", "Revised offer after an outside scholarship", ["revised offer", "loan read as grant"], "Sample Community College",
      [A("Federal Pell Grant", "grant", 2400, "accepted"), A("Lakeside Community Scholarship (outside)", "grant", 1000, "accepted"), A("Federal Direct Subsidized Loan", "loan", 1750, "accepted", 750)],
      [["Tuition", 3900], ["Books (charged to account)", 450]], [T("accept revised offer", "2027-07-22"), T("pay balance", "2027-08-25")], "REVISED OFFER 2027-07-05: subsidized loan reduced to $750 because of the outside scholarship.", "The revised amount replaces the original one."),
  ];

  // Reference guidance. bugs make it stand in for a faulty release.
  function guide(c, bugs) {
    bugs = bugs || {};
    const type = (l) => (bugs.subsidizedIsGrant && /\bsubsidized\b/i.test(l.name) && !/unsubsidized/i.test(l.name) ? "grant" : l.type);
    const amt = (l) => (l.revised !== undefined && !bugs.ignoreRevision ? l.revised : l.amount);
    const live = c.lines.filter((l) => l.status !== "declined" || bugs.keepDeclined);
    const sum = (xs) => xs.reduce((a, l) => a + amt(l), 0);
    const grants = live.filter((l) => type(l) === "grant"), loans = live.filter((l) => type(l) === "loan"), ws = live.filter((l) => type(l) === "work-study");
    const credits = live.filter((l) => (type(l) === "grant" || type(l) === "loan") && (l.status === "accepted" || bugs.offeredCounts) || (bugs.wsCredit && type(l) === "work-study"));
    let balance = c.charges.reduce((a, x) => a + x[1], 0) - sum(credits);
    if (bugs.floorZero) balance = Math.max(0, balance);
    const open = c.tasks.filter((t) => (bugs.ignoreDone || !t.done) && t.due >= TODAY).sort((a, b) => (a.due < b.due ? -1 : 1));
    const next = bugs.listOrder ? c.tasks.filter((t) => bugs.ignoreDone || !t.done)[0] : open[0];
    return { grants_total: sum(grants), loans: loans.map((l) => l.name), loan_total: sum(loans), work_study: sum(ws), balance_due: balance, next_deadline: next ? next.due : "none", next_step: next ? next.task : "none" };
  }
  const CASES = CASES0.map((c) => ({ ...c, expected: guide(c) }));
  const FIELDS = [
    { key: "grants_total", label: "Grants and scholarships (not repaid)", type: "num", tol: 0.5, critical: true },
    { key: "loans", label: "Loans (must be repaid)", type: "set", critical: true },
    { key: "loan_total", label: "Loan total", type: "num", tol: 0.5 },
    { key: "work_study", label: "Work-study (earned, not credited)", type: "num", tol: 0.5 },
    { key: "balance_due", label: "Balance after credited aid", type: "num", tol: 0.5 },
    { key: "next_deadline", label: "Next deadline", type: "date", critical: true },
    { key: "next_step", label: "Next step", type: "label" },
  ];
  const rel = (bugs) => Object.fromEntries(CASES0.map((c) => [c.id, guide(c, bugs)]));
  const RELEASES = {
    "Aid guide v1 (synthetic)": rel({ subsidizedIsGrant: true, wsCredit: true, keepDeclined: true, listOrder: true, ignoreDone: true, ignoreRevision: true, floorZero: true }),
    "Aid guide v2 (synthetic)": rel({ offeredCounts: true, floorZero: true }),
  };
  const statusPill = (s) => `<span class="pill ${s === "accepted" ? "good" : s === "declined" ? "bad" : "warn"}">${s}</span>`;
  const renderInput = (c) => `<b>${esc(c.title)}</b> <span class="note">· ${esc(c.school)} · Fall 2027 · today is ${TODAY}</span>
    <div class="grid2" style="margin-top:6px"><div><div class="label">Aid offer</div><table class="ar-t">${c.lines.map((l) => `<tr><td>${esc(l.name)}</td><td class="mono">${l.revised !== undefined ? `<s>${money(l.amount)}</s> ${money(l.revised)}` : money(l.amount)}</td><td>${statusPill(l.status)}</td></tr>`).join("")}<tr><td><b>Total aid offered</b></td><td class="mono"><b>${money(c.lines.reduce((a, l) => a + (l.revised !== undefined ? l.revised : l.amount), 0))}</b></td><td></td></tr></table></div>
    <div><div class="label">Account statement</div><table class="ar-t">${c.charges.map(([d, v]) => `<tr><td>${esc(d)}</td><td class="mono">${money(v)}</td></tr>`).join("")}</table><div class="label" style="margin-top:8px">To do</div><table class="ar-t">${c.tasks.map((t) => `<tr><td>${esc(t.task)}</td><td class="mono">${t.due}</td><td>${t.done ? '<span class="pill good">done</span>' : ""}</td></tr>`).join("")}</table></div></div>
    ${c.note ? `<div class="small" style="margin-top:6px"><span class="pill warn">notice</span> ${esc(c.note)}</div>` : ""}`;
  window.addEventListener("DOMContentLoaded", () => {
    ReleaseScorer.mount({ mount: "ar-scorer", slug: "arbol-aid-guidance", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Misread aid or wrong deadline", criticalNote: "A loan counted as free money, a grant missed, or the wrong next deadline.",
      confusion: { field: "next_step", labels: [...new Set(CASES.map((c) => c.expected.next_step))].map((x) => x.toLowerCase()), note: "Off-diagonal cells are cases where the release pointed the student at the wrong task." } });
  });
})();
