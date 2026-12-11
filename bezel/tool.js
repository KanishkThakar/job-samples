/* Bank reconciliation test set (demo). One invented company's invoices, ledger export and bank statement with
   planted problems (a payment covering two invoices, a split payment, FX differences, a duplicated statement line,
   a typo in a reference, a late payment, a customer paying twice, a bank fee), the correct match for every bank
   line, a rule-based matcher that runs on the page as a baseline, and two synthetic releases scored line by line.
   Companies, references and amounts are invented. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const INV = [
    ["INV-9001", "Alder & Pike Hardware", "2026-09-28", "USD", 4200, 1], ["INV-9002", "Brookvale Supply", "2026-10-01", "USD", 1150, 1],
    ["INV-9003", "Brookvale Supply", "2026-10-03", "USD", 2300, 1], ["INV-9004", "Calder Marine GmbH", "2026-10-05", "EUR", 3000, 1.085],
    ["INV-9005", "Dunmore Fixtures", "2026-10-06", "USD", 7800, 1], ["INV-9006", "Elmstead Builders", "2026-10-08", "USD", 980, 1],
    ["INV-9007", "Foxglove Interiors", "2026-10-09", "USD", 640, 1], ["INV-9008", "Foxglove Interiors", "2026-10-16", "USD", 640, 1],
    ["INV-9009", "Greyhaven Ltd", "2026-10-12", "GBP", 1500, 1.27], ["INV-9010", "Hollin Works", "2026-09-15", "USD", 5000, 1],
    ["INV-9011", "Alder & Pike Hardware", "2026-10-20", "USD", 1320, 1],
  ].map(([id, customer, date, cur, amount, rate]) => ({ id, customer, date, cur, amount, rate, usd: +(amount * rate).toFixed(2) }));
  const B = (id, date, txn, desc, amount, expected, tags, why) => ({ id, date, txn, desc, amount, expected, tags, why, title: `${date} · ${desc}` });
  const CASES = [
    B("B01", "2026-10-09", "9TRX-55101", "ALDER PIKE HARDWARE INV-9001", 4200, { invoices: ["INV-9001"], status: "full" }, ["clean"]),
    B("B02", "2026-10-14", "9TRX-55134", "BROOKVALE SUPPLY REF 9002 9003", 3450, { invoices: ["INV-9002", "INV-9003"], status: "full" }, ["one payment, two invoices"]),
    B("B03", "2026-10-20", "9TRX-55188", "CALDER MARINE GMBH INV9004", 3231.6, { invoices: ["INV-9004"], status: "fx difference", fx_diff: -23.4 }, ["currency"],
      "EUR 3,000 was booked at 1.0850 (USD 3,255.00). The bank converted at a lower rate."),
    B("B04", "2026-10-22", "9TRX-55203", "DUNMORE FIXTURES PART PAYMENT", 3900, { invoices: ["INV-9005"], status: "partial", open_after: 3900 }, ["partial payment"]),
    B("B05", "2026-11-05", "9TRX-55420", "DUNMORE FIXTURES BAL INV-9005", 3900, { invoices: ["INV-9005"], status: "full", open_after: 0 }, ["partial payment"],
      "The second half closes the invoice. It is only “full” if the first half was applied."),
    B("B06", "2026-10-23", "9TRX-55210", "ELMSTEAD BUILDERS", 980, { invoices: ["INV-9006"], status: "full" }, ["no reference"]),
    B("B07", "2026-10-23", "9TRX-55210", "ELMSTEAD BUILDERS", 980, { invoices: [], status: "duplicate" }, ["duplicate"],
      "Same bank transaction id as B06: the statement import repeated the line."),
    B("B08", "2026-10-28", "9TRX-55277", "FOXGLOVE INTERIORS INV-9O08", 640, { invoices: ["INV-9008"], status: "full" }, ["reference typo"],
      "The reference has a letter O for a zero, and INV-9007 has the same amount."),
    B("B09", "2026-10-30", "9TRX-55301", "GREYHAVEN LTD 9009", 1893.75, { invoices: ["INV-9009"], status: "fx difference", fx_diff: -11.25 }, ["currency"],
      "GBP 1,500 booked at 1.2700 (USD 1,905.00), received at 1.2625."),
    B("B10", "2026-10-31", "9TRX-55330", "MONTHLY SERVICE FEE", -35, { invoices: [], status: "no invoice" }, ["bank fee"]),
    B("B11", "2026-11-03", "9TRX-55390", "HOLLIN WORKS", 5000, { invoices: ["INV-9010"], status: "full" }, ["timing gap"],
      "Invoiced 15 Sep, paid 3 Nov: 49 days later, across a month-end."),
    B("B12", "2026-11-04", "9TRX-55402", "ALDER PIKE HARDWARE", 1320, { invoices: ["INV-9011"], status: "full" }, ["no reference"]),
    B("B13", "2026-11-06", "9TRX-55431", "FOXGLOVE INTERIORS INV-9007", 640, { invoices: ["INV-9007"], status: "full" }, ["clean"]),
    B("B14", "2026-11-07", "9TRX-55455", "BROOKVALE SUPPLY", 1150, { invoices: [], status: "no invoice" }, ["paid twice"],
      "INV-9002 was already paid in B02. This is a credit on the customer's account, not a match."),
  ];
  const FIELDS = [
    { key: "invoices", label: "Matched invoices", type: "set", critical: true },
    { key: "status", label: "Status", type: "label" },
    { key: "fx_diff", label: "FX difference (USD)", type: "num", tol: 0.01 },
    { key: "open_after", label: "Left open on the invoice (USD)", type: "num", tol: 0.01 },
  ];
  // ---- rule-based baseline matcher ----
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
  const words = (s) => new Set(s.toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["LTD", "GMBH", "INV", "REF"].includes(w)));
  function baseline(windowDays = 45, fxTol = 0.01) {
    const open = Object.fromEntries(INV.map((i) => [i.id, i.usd])), out = {}, seen = new Set();
    const lines = CASES.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    const apply = (c, ids) => { const due = ids.reduce((s, id) => s + open[id], 0), inv = ids.map((id) => INV.find((i) => i.id === id)), foreign = inv.some((i) => i.cur !== "USD");
      if (Math.abs(c.amount - due) < 0.005) { ids.forEach((id) => (open[id] = 0)); return { invoices: ids, status: "full" }; }
      if (foreign && Math.abs(c.amount - due) <= fxTol * due) { ids.forEach((id) => (open[id] = 0)); return { invoices: ids, status: "fx difference", fx_diff: +(c.amount - due).toFixed(2) }; }
      if (ids.length === 1 && c.amount < due) { open[ids[0]] = +(due - c.amount).toFixed(2); return { invoices: ids, status: "partial", open_after: open[ids[0]] }; }
      return null; };
    // pass 0: repeated bank transaction ids; pass 1: invoice numbers in the description
    for (const c of lines) { if (seen.has(c.txn)) { out[c.id] = { invoices: [], status: "duplicate" }; continue; } seen.add(c.txn);
      const ids = [...c.desc.matchAll(/(?:INV-?)?\b(9\d{3})\b|INV-?(9\d{3})/g)].map((m) => "INV-" + (m[1] || m[2])).filter((id) => open[id] > 0);
      if (ids.length) { const r = apply(c, [...new Set(ids)]); if (r) out[c.id] = r; } }
    // pass 2: same customer, exact amount (or within FX tolerance), invoice dated within the window
    for (const c of lines) { if (out[c.id]) continue; if (c.amount <= 0) { out[c.id] = { invoices: [], status: "no invoice" }; continue; }
      const w = words(c.desc), cand = INV.filter((i) => open[i.id] > 0 && [...words(i.customer)].some((x) => w.has(x)) && days(i.date, c.date) >= 0 && days(i.date, c.date) <= windowDays)
        .filter((i) => Math.abs(open[i.id] - c.amount) < 0.005 || (i.cur !== "USD" && Math.abs(open[i.id] - c.amount) <= fxTol * open[i.id])).sort((a, b) => a.date.localeCompare(b.date));
      out[c.id] = cand.length ? apply(c, [cand[0].id]) : { invoices: [], status: "no invoice" }; }
    return out;
  }
  const R = () => Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))]));
  const R1 = R(), R2 = R();
  R1.B02 = { invoices: ["INV-9002"], status: "partial" }; R1.B03 = { invoices: ["INV-9004"], status: "full" }; R1.B07 = { invoices: ["INV-9006"], status: "full" };
  R1.B08 = { invoices: ["INV-9007"], status: "full" }; R1.B11 = { invoices: [], status: "no invoice" }; R1.B14 = { invoices: ["INV-9002"], status: "full" };
  R2.B09 = { invoices: ["INV-9009"], status: "partial", open_after: 11.25 }; R2.B11 = { invoices: [], status: "no invoice" };
  const money = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bz-data").innerHTML = `<div class="grid2"><div><div class="label">Invoices and ledger export (receivables)</div><div class="tablewrap"><table><tr><th>Invoice</th><th>Customer</th><th>Date</th><th>Amount</th><th>Booked USD</th></tr>${INV.map((i) => `<tr><td class="mono">${i.id}</td><td class="small">${esc(i.customer)}</td><td class="mono small">${i.date}</td><td class="mono small">${i.cur} ${money(i.amount)}</td><td class="mono small">${money(i.usd)}${i.cur !== "USD" ? ` <span class="note">@${i.rate.toFixed(4)}</span>` : ""}</td></tr>`).join("")}</table></div></div>
      <div><div class="label">Bank statement (USD account)</div><div class="tablewrap"><table><tr><th>Line</th><th>Date</th><th>Bank txn</th><th>Description</th><th>Amount</th></tr>${CASES.map((c) => `<tr><td class="mono">${c.id}</td><td class="mono small">${c.date}</td><td class="mono small">${c.txn}</td><td class="small">${esc(c.desc)}</td><td class="mono small" style="text-align:right">${money(c.amount)}</td></tr>`).join("")}</table></div></div></div>`;
    ReleaseScorer.mount({
      mount: "bz-scorer", slug: "bezel-reconciliation", cases: CASES, fields: FIELDS,
      releases: { "Matcher v1 (synthetic)": R1, "Rule baseline (computed on this page)": baseline(), "Matcher v2 (synthetic)": R2 },
      renderInput: (c) => `<b class="mono">${c.id}</b> ${c.date} · <span class="mono">${c.txn}</span> · ${esc(c.desc)} · <b class="mono">USD ${money(c.amount)}</b>`,
      criticalLabel: "Wrong or missed matches", criticalNote: "Bank lines applied to the wrong invoice, or left unmatched when an invoice was paid.",
      confusion: { field: "status", labels: ["full", "partial", "fx difference", "duplicate", "no invoice"] },
    });
  });
})();
