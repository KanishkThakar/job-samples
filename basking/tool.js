/* Lease extraction test set (demo). Nine synthetic leases, some with amendments, side letters or an unsigned draft.
   The key dates (expiry, break, last day to serve break notice, rent reviews) are computed from the lease terms with
   the signed amendments applied in date order, and two synthetic extraction releases are scored field by field with
   the shared scorer. Landlords, tenants, buildings and dates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const P = (s) => s.split("-").map(Number), iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  // Calendar arithmetic with month-end clamping: 31 August minus 6 months is 28 February, not 3 March.
  const addMonths = (s, n) => { const [y, m, d] = P(s); const t = (y * 12 + m - 1) + n, Y = Math.floor(t / 12), M = (t % 12) + 1; return iso(Y, M, Math.min(d, dim(Y, M))); };
  // The common bug: JavaScript Date rolls 31 February over into March.
  const addMonthsNaive = (s, n) => { const [y, m, d] = P(s); const x = new Date(Date.UTC(y, m - 1 + n, d)); return x.toISOString().slice(0, 10); };
  const addDays = (s, n) => { const [y, m, d] = P(s); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  const long = (s, ord) => { const [y, m, d] = P(s); const sfx = d % 10 === 1 && d !== 11 ? "st" : d % 10 === 2 && d !== 12 ? "nd" : d % 10 === 3 && d !== 13 ? "rd" : "th"; return ord ? `the ${d}${sfx} day of ${MON[m - 1]} ${y}` : `${d} ${MON[m - 1]} ${y}`; };
  const words = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  const nth = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

  // L(id, title, tags, parties, commencement, term years, break, renewal, reviews, amendments, why)
  // break: {anniv, months} or {date, months}; reviews: {every} or {dates}; amendment: {id, date, signed, text, ch}
  const L = (id, title, tags, who, start, years, brk, renew, rev, amends, why) => ({ id, title, tags, who, start, years, brk, renew, rev, amends: amends || [], why });
  const LEASES = [
    L("L1", "Office floor, single document", ["clean"], "Ashgrove Estates Ltd to Fennick Design Ltd · Unit 9, 14 Example Row", "2021-03-01", 10, { anniv: 5, months: 6 }, "none", { every: 5 }),
    L("L2", "Break notice counted back from 31 August", ["month-end date"], "Halden Property Co to Quarry Lane Analytics Ltd · 3rd floor, 90 Sample Street", "2020-08-31", 6, { anniv: 3, months: 6 }, "none", { every: 3 }, [], "Six months before 31 August is 28 February. Rolling the date over gives 3 March, after the window has closed."),
    L("L3", "Term extended by a deed of variation", ["amendment overrides"], "Ashgrove Estates Ltd to Brindle Foods Ltd · Warehouse 2, Test Park", "2019-06-24", 10, null, "none", { every: 5 },
      [{ id: "L3-A1", date: "2027-11-02", signed: true, ch: { extendYears: 5 }, text: "DEED OF VARIATION dated 2 November 2027. The term of the Lease is extended by five years. All other terms remain in full force." }]),
    L("L4", "Break removed in exchange for a rent-free period", ["amendment overrides"], "Orrin Holdings LLP to Pellow Health Ltd · Suite 4, 7 Placeholder Road", "2022-01-01", 10, { anniv: 5, months: 3 }, "none", { every: 5 },
      [{ id: "L4-A1", date: "2024-05-10", signed: true, ch: { removeBreak: true }, text: "SUPPLEMENTAL AGREEMENT dated 10 May 2024. In consideration of three months rent free, clause 8 (Tenant's break option) is deleted." }]),
    L("L5", "Unsigned draft extension in the folder", ["draft, not binding"], "Halden Property Co to Marlow Ridge Logistics Ltd · Unit 12, Example Trading Estate", "2020-10-15", 8, { anniv: 4, months: 6 }, "none", { every: 4 },
      [{ id: "L5-A1", date: "2025-02-01", signed: false, ch: { extendYears: 3, removeBreak: true }, text: "DRAFT 3 (for discussion, not signed). Proposed variation: term extended by three years; break option deleted." }],
      "A draft that was never signed changes nothing; the original break is still live."),
    L("L6", "Two amendments, applied in date order", ["amendment overrides", "several amendments"], "Orrin Holdings LLP to Kestrel Grid Software Ltd · 2nd floor, 1 Sample Square", "2018-04-01", 10, { anniv: 5, months: 6 }, "none", { every: 5 },
      [{ id: "L6-A1", date: "2022-09-15", signed: true, ch: { newBreak: { anniv: 7, months: 12 } }, text: "SIDE LETTER dated 15 September 2022, signed by both parties. The break date in clause 8 is moved from the fifth to the seventh anniversary of the Term Commencement Date, on not less than twelve months' written notice." },
       { id: "L6-A2", date: "2024-12-01", signed: true, ch: { extendYears: 3 }, text: "DEED OF VARIATION dated 1 December 2024. The term is extended by three years." }],
      "The side letter changes the break; the later deed changes the expiry. Both apply."),
    L("L7", "Rent reviews listed by date, with an option to renew", ["listed dates", "renewal option"], "Ashgrove Estates Ltd to Tamsin & Vale LLP · Ground floor, 22 Example Lane", "2022-09-29", 9, null, "1 x 5 years", { dates: ["2025-09-29", "2028-09-29"] }),
    L("L8", "Break on a fixed date, nine months' notice", ["fixed break date"], "Halden Property Co to Oakum Labs Ltd · Studio 5, 40 Placeholder Yard", "2023-03-25", 10, { date: "2027-09-29", months: 9 }, "2 x 3 years", { every: 5 }),
    L("L9", "Surrender of part: an amendment that changes no date", ["amendment, no date change"], "Orrin Holdings LLP to Wexford Bloom Retail Ltd · Units 1-3, Sample Arcade", "2021-07-01", 12, { anniv: 6, months: 6 }, "none", { every: 4 },
      [{ id: "L9-A1", date: "2023-03-20", signed: true, ch: {}, text: "DEED OF SURRENDER OF PART dated 20 March 2023. The tenant surrenders Unit 3; rent is reduced pro rata. All other terms remain in full force." }],
      "Not every amendment overrides a date. Flagging this one would send the portfolio team to re-check a lease that has not changed."),
  ];

  // The reference reading. bugs make it stand in for a faulty release.
  function read(l, bugs) {
    bugs = bugs || {};
    const am = (bugs.firstOnly ? l.amends.slice(0, 1) : l.amends).filter((a) => bugs.anyDraft || a.signed).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    let years = l.years, brk = l.brk ? { ...l.brk } : null; const over = [];
    for (const a of am) {
      let changed = false;
      if (a.ch.extendYears) { years += a.ch.extendYears; changed = true; }
      if (a.ch.removeBreak && brk) { brk = null; changed = true; }
      if (a.ch.newBreak) { brk = { ...a.ch.newBreak }; changed = true; }
      if (changed || bugs.flagAll) over.push(a.id);
    }
    const addM = bugs.naiveMonths ? addMonthsNaive : addMonths;
    const expiry = addDays(addM(l.start, 12 * years), -1);
    const brkDate = brk ? (brk.date || addM(l.start, 12 * brk.anniv)) : "none";
    const notice = brk ? addM(brkDate, -brk.months) : "none";
    const reviews = l.rev.dates ? l.rev.dates.slice() : [];
    if (l.rev.every) for (let k = 1; ; k++) { const d = addM(l.start, 12 * k * l.rev.every); if (d > expiry) break; reviews.push(d); }
    return { commencement: l.start, expiry, break_date: brkDate, notice_by: notice, renewal: bugs.noRenewal ? "none" : l.renew, reviews, overrides: over };
  }

  const leaseText = (l) => {
    const c = [`<b>LEASE</b> between ${esc(l.who.replace(" to ", " (Landlord) and ").replace(" · ", " (Tenant) · "))}.`, `<b>1. Term.</b> A term of ${words[l.years]} years from and including ${long(l.start, l.id === "L1" || l.id === "L6")} (the Term Commencement Date).`];
    c.push(l.rev.every ? `<b>5. Rent review.</b> The rent is reviewed upwards only on every ${nth[l.rev.every]} anniversary of the Term Commencement Date during the Term.` : `<b>5. Rent review.</b> Review Dates: ${l.rev.dates.map((d) => long(d)).join(" and ")}.`);
    if (l.brk) c.push(`<b>8. Break.</b> The Tenant may end this Lease on ${l.brk.date ? long(l.brk.date) : `the ${nth[l.brk.anniv]} anniversary of the Term Commencement Date`} by giving the Landlord not less than ${words[l.brk.months]} months' written notice.`);
    if (l.renew !== "none") { const [n, , y] = l.renew.split(" "); c.push(`<b>12. Option to renew.</b> The Tenant may renew this Lease ${n === "1" ? `once, for a further term of ${words[+y]} years` : `up to ${words[+n]} times, each for a further term of ${words[+y]} years`}, on the same terms.`); }
    return `<div class="bk-doc">${c.map((x) => `<p>${x}</p>`).join("")}</div>` + l.amends.map((a) => `<div class="bk-doc ${a.signed ? "" : "bk-draft"}"><p>${esc(a.text)}</p></div>`).join("");
  };
  const CASES = LEASES.map((l) => ({ id: l.id, title: l.title, tags: l.tags, why: l.why, lease: l, expected: read(l) }));
  const FIELDS = [
    { key: "commencement", label: "Commencement", type: "date" },
    { key: "expiry", label: "Expiry", type: "date", critical: true },
    { key: "break_date", label: "Break date", type: "date", critical: true },
    { key: "notice_by", label: "Last day to serve break notice", type: "date", critical: true },
    { key: "renewal", label: "Renewal option", type: "label" },
    { key: "reviews", label: "Rent review dates", type: "set" },
    { key: "overrides", label: "Amendments that override the lease", type: "set" },
  ];
  const rel = (bugs) => Object.fromEntries(LEASES.map((l) => [l.id, read(l, bugs)]));
  const RELEASES = {
    "Lease reader v1 (synthetic)": rel({ firstOnly: true, anyDraft: true, noRenewal: true, flagAll: true }),
    "Lease reader v2 (synthetic)": rel({ flagAll: true, naiveMonths: true }),
  };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bk-rules").innerHTML = `<ul class="small" style="margin:0;padding-left:18px">
      <li>A term of N years from and including a date ends the day before the Nth anniversary (1 March 2021 + 10 years ends 28 February 2031).</li>
      <li>A break on an anniversary falls on that anniversary. The last day to serve notice is that date minus the notice period in calendar months, clamped to the end of a shorter month.</li>
      <li>Rent reviews on every Nth anniversary are listed while they fall inside the term, including any extension.</li>
      <li>Only signed amendments count, applied in date order. An amendment is listed as overriding the lease only if it changes a date or option above.</li></ul>`;
    ReleaseScorer.mount({ mount: "bk-scorer", slug: "basking-leases", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b>${leaseText(c.lease)}`,
      criticalLabel: "Wrong expiry or break date", criticalNote: "A wrong expiry, break date or notice deadline is an alert that fires late or never." });
  });
})();
