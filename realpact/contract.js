/* Contract fill test set (demo). Synthetic deals with property records and deal facts, reference rules for the
   contract fields and deadlines, and two synthetic filler releases scored per field. The counting rules are this
   test set's own, written out below; real forms differ by state and must be checked. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // US federal holidays (observed) that fall inside the test deals.
  const HOLIDAYS = { "2026-05-25": "Memorial Day", "2026-06-19": "Juneteenth", "2026-07-03": "Independence Day (observed)", "2026-09-07": "Labor Day", "2026-10-12": "Columbus Day", "2026-11-11": "Veterans Day", "2026-11-26": "Thanksgiving", "2026-12-25": "Christmas", "2027-01-01": "New Year's Day", "2027-01-18": "Martin Luther King Jr. Day" };
  const D = (s) => new Date(s + "T00:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  const add = (d, n) => new Date(d.getTime() + n * 86400000);
  const dow = (d) => d.getUTCDay();
  const isBiz = (d, holidays = true) => dow(d) !== 0 && dow(d) !== 6 && !(holidays && HOLIDAYS[iso(d)]);
  // Rule 1: "N days after acceptance" counts the day after acceptance as day 1.
  // Rule 2: a deadline on a Saturday, Sunday or holiday moves to the next business day.
  // Rule 3: earnest money is due within 3 business days.
  function deadline(acc, n, o = {}) { let d = add(D(acc), o.countAcceptanceDay ? n - 1 : n); const why = []; if (o.noRoll) return { d: iso(d), why }; while (!isBiz(d, !o.noHolidays)) { why.push(`${iso(d)} is ${HOLIDAYS[iso(d)] && !o.noHolidays ? HOLIDAYS[iso(d)] : ["Sunday", "", "", "", "", "", "Saturday"][dow(d)] || "a holiday"}`); d = add(d, 1); } return { d: iso(d), why }; }
  function bizDays(acc, n, o = {}) { let d = D(acc), k = 0; while (k < n) { d = add(d, 1); if (isBiz(d, !o.noHolidays)) k++; } return iso(d); }

  const DEALS = [
    { id: "K1", tags: ["clean"], acc: "2026-06-02", price: 412000, insp: 10, fin: 21, close: 30,
      tax: { parcel: "123-456-789", owners: ["Grace Holloway"] }, mls: { parcel: "123-456-789", price: 415000 } },
    { id: "K2", tags: ["record conflict"], acc: "2026-08-04", price: 655500, insp: 7, fin: 21, close: 35,
      tax: { parcel: "204-118-033", owners: ["Ravi Menon", "Asha Menon"] }, mls: { parcel: "204-181-033", price: 659000 },
      why: "The MLS copy of the parcel number has two digits swapped, and the deed has two owners." },
    { id: "K3", tags: ["holiday"], acc: "2026-11-16", price: 289900, insp: 10, fin: 17, close: 39,
      tax: { parcel: "88-0912-4410", owners: ["Lakeside Holdings LLC"] }, mls: { parcel: "88-0912-4410", price: 289900 },
      why: "Inspection lands on Thanksgiving; closing lands on Christmas." },
    { id: "K4", tags: ["weekend"], acc: "2026-07-01", price: 530000, insp: 10, fin: 25, close: 31,
      tax: { parcel: "301-77-1200", owners: ["The Ortiz Family Trust"] }, mls: { parcel: "301-77-1200", price: 530000 },
      why: "Earnest money crosses the Independence Day holiday (observed on Friday 3 July)." },
    { id: "K5", tags: ["year end", "holiday"], acc: "2026-12-22", price: 1180000, insp: 10, fin: 21, close: 27,
      tax: { parcel: "450-002-019", owners: ["Daniel Price", "Mara Price"] }, mls: { parcel: "450-002-019", price: 1195000 },
      why: "Christmas falls inside the earnest money window, the inspection deadline lands on New Year's Day and closing on Martin Luther King Jr. Day." },
    { id: "K6", tags: ["weekend"], acc: "2026-09-04", price: 374250, insp: 8, fin: 21, close: 30,
      tax: { parcel: "019-331-500", owners: ["Helen Brooks"] }, mls: { parcel: "019-331-500", price: 379000 },
      why: "Accepted on a Friday, and the Monday after is Labor Day." },
  ];
  function fill(k, o = {}) {
    return { parcel: (o.useMls ? k.mls : k.tax).parcel, sellers: o.firstOwnerOnly ? [k.tax.owners[0]] : k.tax.owners, price: o.useListPrice ? k.mls.price : k.price,
      emd_due: bizDays(k.acc, 3, o), inspection_deadline: deadline(k.acc, k.insp, o).d, financing_deadline: deadline(k.acc, k.fin, o).d, closing_date: deadline(k.acc, k.close, o).d };
  }
  const CASES = DEALS.map((k) => ({ id: k.id, tags: k.tags, why: k.why, k, title: `Accepted ${k.acc} (${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow(D(k.acc))]}) · $${k.price.toLocaleString()} · inspection ${k.insp} d · financing ${k.fin} d · closing ${k.close} d`, expected: fill(k) }));
  const FIELDS = [
    { key: "parcel", label: "Parcel number (from tax record)", type: "text", critical: true },
    { key: "sellers", label: "Sellers (from deed)", type: "set" },
    { key: "price", label: "Purchase price", type: "num", tol: 0 },
    { key: "emd_due", label: "Earnest money due", type: "date" },
    { key: "inspection_deadline", label: "Inspection deadline", type: "date", critical: true },
    { key: "financing_deadline", label: "Financing deadline", type: "date" },
    { key: "closing_date", label: "Closing date", type: "date", critical: true },
  ];
  const RELEASES = {
    "Filler v1 (synthetic)": Object.fromEntries(DEALS.map((k) => [k.id, fill(k, { useMls: true, countAcceptanceDay: true, noRoll: true })])),
    "Filler v2 (synthetic)": Object.fromEntries(DEALS.map((k) => [k.id, fill(k, { firstOwnerOnly: true, noHolidays: true })])),
  };
  const render = (c) => `<b>${esc(c.title)}</b><div class="small">Tax record: parcel <span class="mono">${c.k.tax.parcel}</span>, owners ${c.k.tax.owners.map(esc).join(" and ")} · MLS: parcel <span class="mono">${c.k.mls.parcel}</span>, list price $${c.k.mls.price.toLocaleString()}</div>`;
  window.addEventListener("DOMContentLoaded", () => {
    const calc = () => {
      const acc = document.getElementById("rp-acc").value, n = +document.getElementById("rp-n").value;
      if (!acc || !n) return;
      const r = deadline(acc, n), raw = iso(add(D(acc), n));
      document.getElementById("rp-calc").innerHTML = `<div class="stat">${r.d}</div><div class="small">Day ${n} after ${acc} is ${raw}${r.why.length ? "; " + r.why.map(esc).join(", then ") + ", so it moves to " + r.d : ", a business day"}. Earnest money (3 business days): <b>${bizDays(acc, 3)}</b>.</div>`;
    };
    ["rp-acc", "rp-n"].forEach((id) => (document.getElementById(id).oninput = calc)); calc();
    ReleaseScorer.mount({ mount: "rp-scorer", slug: "realpact-contract", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: render,
      criticalLabel: "Wrong parcel or key date", criticalNote: "Parcel number, inspection deadline or closing date: the fields that are expensive to amend after signing." });
  });
})();
