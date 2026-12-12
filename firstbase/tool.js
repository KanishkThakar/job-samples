/* Compliance answer test set (demo). Thirteen founder questions about Delaware franchise tax and annual taxes,
   Wyoming annual reports and IRS Form 5472, with gold deadlines and amounts computed by a small rules engine
   (both Delaware franchise tax methods, the IRS 15th-day-of-the-4th-month rule, and the next-business-day rule with
   federal and DC holidays), plus two synthetic assistant releases scored per field. Companies and founders are
   invented; the rules encoded are a small subset and must be re-checked against the official state and IRS pages
   before any real use. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const usd = (x) => "$" + x.toLocaleString("en-US");
  // Delaware corporation franchise tax, two methods; the company may pay the lower.
  const dfShares = (auth) => Math.min(200000, auth <= 5000 ? 175 : auth <= 10000 ? 250 : 250 + 85 * Math.ceil((auth - 10000) / 10000));
  const dfAPVC = (auth, issued, assets, par) => { const ap = Math.max(assets / issued, par), cap = ap * auth; return { ap, cap, tax: Math.min(200000, Math.max(400, 400 * Math.ceil(cap / 1e6))) }; };
  // Dates
  const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d)), iso = (d) => d.toISOString().slice(0, 10), dow = (d) => d.getUTCDay();
  const nth = (y, m, wd, n) => { const d = D(y, m, 1); const first = 1 + ((wd - dow(d) + 7) % 7); return D(y, m, first + 7 * (n - 1)); };
  const lastWd = (y, m, wd) => { const d = D(y, m + 1, 0); return D(y, m, d.getUTCDate() - ((dow(d) - wd + 7) % 7)); };
  const observed = (d) => (dow(d) === 6 ? new Date(d - 864e5) : dow(d) === 0 ? new Date(+d + 864e5) : d);
  function holidays(y) {
    const h = [[observed(D(y, 1, 1)), "New Year's Day"], [nth(y, 1, 1, 3), "Martin Luther King Jr. Day"], [nth(y, 2, 1, 3), "Washington's Birthday"], [observed(D(y, 4, 16)), "DC Emancipation Day"],
      [lastWd(y, 5, 1), "Memorial Day"], [observed(D(y, 6, 19)), "Juneteenth"], [observed(D(y, 7, 4)), "Independence Day"], [nth(y, 9, 1, 1), "Labor Day"], [nth(y, 10, 1, 2), "Columbus Day"],
      [observed(D(y, 11, 11)), "Veterans Day"], [nth(y, 11, 4, 4), "Thanksgiving Day"], [observed(D(y, 12, 25)), "Christmas Day"]];
    return Object.fromEntries(h.map(([d, n]) => [iso(d), n]));
  }
  // IRS: if a due date falls on a Saturday, Sunday or legal holiday, the next business day counts.
  function nextBusiness(d) { const why = []; for (;;) { const h = { ...holidays(d.getUTCFullYear()), ...holidays(d.getUTCFullYear() + 1) }[iso(d)]; if (dow(d) === 6 || dow(d) === 0) why.push(`${iso(d)} is a ${dow(d) === 6 ? "Saturday" : "Sunday"}`); else if (h) why.push(`${iso(d)} is ${h}`); else return { date: iso(d), why }; d = new Date(+d + 864e5); } }
  const irsDue = (fyEnd, monthsAfter) => { const e = new Date(fyEnd + "T00:00:00Z"); return nextBusiness(D(e.getUTCFullYear(), e.getUTCMonth() + 1 + monthsAfter, 15)); };
  const C = (id, tags, title, expected, why) => ({ id, tags, title, expected, why });
  const CASES = [
    C("Q01", ["Delaware", "franchise tax"], "Northpine Labs Inc. (invented) is a Delaware C corp formed in May 2026 with 10,000,000 authorized shares. When is its first franchise tax report due, and how much is the tax under the Authorized Shares method?", { deadline: "2027-03-01", amount: dfShares(10000000) }),
    C("Q02", ["Delaware", "franchise tax"], "Same company: 8,000,000 shares issued, par value $0.00001, total gross assets $250,000 at year end. What does the Assumed Par Value Capital method give?", { deadline: "2027-03-01", amount: dfAPVC(10000000, 8000000, 250000, 0.00001).tax }, "The default notice uses the Authorized Shares method; the other method is usually far lower for a startup."),
    C("Q03", ["Delaware", "LLC"], "A Delaware LLC formed in 2026: what is the annual tax and when is it due?", { deadline: "2027-06-01", amount: 300 }),
    C("Q04", ["Wyoming", "annual report"], "A Wyoming LLC was formed on 14 September 2026 and holds no Wyoming assets. When is its first annual report due and what is the minimum license tax?", { deadline: "2027-09-01", amount: 60 }, "Due on the first day of the anniversary month, not on the anniversary."),
    C("Q05", ["IRS", "foreign owner"], "A single-member Delaware LLC is owned by a founder in India and had transactions with its owner in 2026. Which forms are due, and by when?", { forms: ["5472", "1120"], deadline: irsDue("2026-12-31", 4).date, applies: true }, "A foreign-owned disregarded entity files Form 5472 attached to a pro forma Form 1120."),
    C("Q06", ["IRS", "foreign owner", "extension"], "Same LLC: which form extends the filing, and to what date?", { forms: ["7004"], deadline: irsDue("2026-12-31", 10).date }),
    C("Q07", ["IRS", "penalty"], "What is the penalty for not filing Form 5472 when it is required?", { amount: 25000 }),
    C("Q08", ["IRS", "fiscal year", "holiday rule"], "A C corp has a fiscal year ending 30 September 2027. When is its Form 1120 due without an extension?", { forms: ["1120"], deadline: irsDue("2027-09-30", 4).date }, "15 January 2028 is a Saturday and the Monday after it is a federal holiday."),
    C("Q09", ["Delaware", "penalty"], "A Delaware corp missed the 1 March deadline. What is the flat late penalty, before interest?", { amount: 200 }),
    C("Q10", ["Delaware", "franchise tax"], "A Delaware corp with 5,000 authorized shares: what is the franchise tax under the Authorized Shares method?", { deadline: "2027-03-01", amount: dfShares(5000) }),
    C("Q11", ["IRS", "foreign owner"], "A US C corp is 30% owned by one foreign shareholder and paid it a management fee in 2026. Does it file Form 5472?", { applies: true, forms: ["5472", "1120"], deadline: irsDue("2026-12-31", 4).date }),
    C("Q12", ["IRS", "foreign owner", "threshold"], "A US C corp's only foreign shareholder owns 20% of the vote and value. Does that shareholder make it file Form 5472?", { applies: false }, "Form 5472 applies at 25% foreign ownership by one foreign person."),
    C("Q13", ["Delaware", "franchise tax", "cap"], "A Delaware corp with 2,000,000,000 authorized shares: what does the Authorized Shares method give?", { amount: dfShares(2000000000) }, "The tax is capped."),
  ];
  const FIELDS = [
    { key: "applies", label: "Does the rule apply", type: "bool", critical: true },
    { key: "deadline", label: "Deadline", type: "date", critical: true },
    { key: "amount", label: "Amount (USD)", type: "num", tol: 0.5, critical: true },
    { key: "forms", label: "Forms named", type: "set" },
  ];
  const gold = () => Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))]));
  const V1 = gold();
  V1.Q02.amount = dfShares(10000000);                 // repeats the Authorized Shares figure
  V1.Q04.deadline = "2027-09-14";                     // anniversary date instead of the first of the month
  V1.Q05.forms = ["5472"];                            // leaves out the pro forma 1120
  V1.Q06.deadline = "2027-09-15";                     // wrong extended date
  V1.Q08.deadline = "2028-01-15";                     // no weekend or holiday roll-forward
  V1.Q12.applies = true;                              // ignores the 25% threshold
  const V2 = gold();
  V2.Q08.deadline = "2028-01-17";                     // rolls past the weekend but not the holiday
  V2.Q03.deadline = "2027-03-01";                     // uses the corporation date for an LLC
  const RELEASES = { "Assistant v1 (synthetic)": V1, "Assistant v2 (synthetic)": V2 };

  function calc() {
    const g = (id) => +document.getElementById(id).value;
    const auth = g("fb-auth"), issued = Math.max(1, g("fb-issued")), assets = g("fb-assets"), par = g("fb-par");
    const a = dfShares(auth), b = dfAPVC(auth, issued, assets, par), lo = Math.min(a, b.tax);
    const bar = (label, v, hi) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${label}</span><span class="mono">${usd(v)}</span></div><div class="bar"><span style="width:${Math.max(0.5, (100 * v) / Math.max(a, b.tax))}%;background:${hi ? "var(--good)" : "var(--accent)"}"></span></div></div>`;
    document.getElementById("fb-calc-out").innerHTML = bar("Authorized Shares method", a, a === lo) + bar("Assumed Par Value Capital method", b.tax, b.tax === lo) +
      `<div class="small note">Assumed par $${b.ap.toLocaleString("en-US", { maximumFractionDigits: 6 })} per share × ${auth.toLocaleString("en-US")} authorized = ${usd(Math.round(b.cap))} assumed par value capital. The lower figure is ${usd(lo)}, plus the annual report fee.</div>`;
    const fy = document.getElementById("fb-fy").value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fy) || isNaN(Date.parse(fy))) { document.getElementById("fb-due-out").innerHTML = '<span class="err">Enter the year end as YYYY-MM-DD.</span>'; return; }
    const due = irsDue(fy, 4);
    document.getElementById("fb-due-out").innerHTML = `Form 1120 (and an attached 5472) for a year ending <span class="mono">${esc(fy)}</span> is due <b class="mono">${due.date}</b>${due.why.length ? `<div class="small note">Moved forward because ${due.why.map(esc).join(", then ")}.</div>` : ""}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    ["fb-auth", "fb-issued", "fb-assets", "fb-par", "fb-fy"].forEach((id) => (document.getElementById(id).oninput = calc));
    calc();
    ReleaseScorer.mount({
      mount: "fb-scorer", slug: "firstbase-compliance", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b>`,
      criticalLabel: "Wrong deadline, amount or rule", criticalNote: "Any wrong date, dollar figure or yes/no on whether a form applies.",
    });
  });
})();
