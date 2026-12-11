/* Accounts payable test set (demo). Synthetic vendor invoices in mixed layouts (typed, scanned, handwritten,
   multi-page), the correct vendor, invoice number, dates, total and GL code for each, and payment-matching cases
   whose correct answers are computed by a subset search over the vendor's open invoices. Two synthetic releases
   are scored per field. Every vendor, number and GL code is invented; ids start with 9. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const us = (iso) => { const [y, m, d] = iso.split("-"); return `${m}/${d}/${y}`; };
  const money = (x) => (x < 0 ? "-" : "") + "$" + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const GL = { "5110": "Food and dietary", "5120": "Medical supplies", "5210": "Utilities", "5310": "Repairs and maintenance", "5410": "Agency nursing", "5510": "Linen and laundry" };

  // Each invoice: lines are [description, qty, unit price, taxable?]. Totals are computed, never typed in by hand.
  const INV = [
    { id: "M1", title: "Clean typed invoice that gives terms, not a due date", tags: ["clean", "due date from terms"], layout: "typed",
      vendor: "Brightway Food Service Co.", inv: "9-40211", po: "90311", date: "2026-10-02", terms: "Net 30", net: 30, gl: "5110",
      lines: [["Frozen entrees, case of 24", 12, 86.4], ["Thickened beverages, case", 9, 41.75], ["Nutrition shakes, case", 6, 63.1]],
      why: "The due date is not printed: it is the invoice date plus 30 days." },
    { id: "M2", title: "Skewed scan with tax and freight", tags: ["scanned"], layout: "scan",
      vendor: "Harborline Medical Supply", inv: "9-58830", po: "90318", date: "2026-10-05", terms: "Net 45", net: 45, tax: 0.0725, ship: 18.5, gl: "5120", showDue: true,
      lines: [["Nitrile gloves, box of 100", 40, 7.85, 1], ["Wound dressing 4x4, box", 15, 22.4, 1], ["Incontinence briefs, case", 10, 48.9, 1]] },
    { id: "M3", title: "Two pages with a carried-forward subtotal", tags: ["multi-page"], layout: "multi", split: 3,
      vendor: "CleanPath Linen & Laundry", inv: "9-61007", date: "2026-10-31", terms: "Net 30", net: 30, gl: "5510", showDue: true,
      lines: [["Bed linen service, Wing A, lbs", 1840, 0.62], ["Bed linen service, Wing B, lbs", 1615, 0.62], ["Towels, lbs", 920, 0.58], ["Resident personal laundry, bags", 64, 9.5], ["Replacement sheets", 12, 14.25], ["Delivery fee, weekly", 4, 35]],
      why: "The page 1 subtotal looks like a total." },
    { id: "M4", title: "Agency staffing invoice paid to a factoring company", tags: ["remit-to trap"], layout: "typed",
      vendor: "Summit Agency Nursing", remit: "Ninefold Receivables Funding LLC", inv: "9-73302", date: "2026-11-02", terms: "Net 15", net: 15, gl: "5410", showDue: true,
      lines: [["RN shifts, hours", 72, 68], ["CNA shifts, hours", 160, 31.5], ["CNA overtime, hours", 12, 47.25]],
      why: "The remit-to company is not the vendor. Booking the factor as the vendor splits the vendor's history." },
    { id: "M5", title: "Credit memo for returned supplies", tags: ["credit memo"], layout: "typed", credit: true,
      vendor: "Harborline Medical Supply", inv: "9-58901", date: "2026-10-20", terms: "Apply to account", gl: "5120", tax: 0.0725,
      lines: [["Returned: incontinence briefs, case", 4, 48.9, 1]],
      why: "A credit memo is a negative amount. Reading it as positive pays the vendor instead of reducing what is owed." },
    { id: "M6", title: "Utility statement with an unpaid previous balance", tags: ["scanned", "balance trap"], layout: "scan",
      vendor: "Valley Electric Cooperative", inv: "9-80412", account: "Account 9-221-0047", date: "2026-11-04", terms: "Due by date shown", due: "2026-11-24", gl: "5210", prev: 1204.33, showDue: true,
      lines: [["Energy charge, kWh", 38420, 0.1135], ["Demand charge, kW", 212, 14.2], ["Customer charge", 1, 45]],
      why: "Amount due includes last month's bill, which is a separate invoice. This invoice is the current charges." },
    { id: "M7", title: "Handwritten contractor invoice, tax on parts only", tags: ["handwritten"], layout: "hand",
      vendor: "Northfield Plumbing & Repair", inv: "9-1188", date: "2026-11-06", terms: "Net 10", net: 10, tax: 0.0725, gl: "5310",
      lines: [["Labor, hours", 5.5, 95, 0], ["Mixing valve", 2, 148, 1], ["Supply lines, pair", 2, 21.5, 1]] },
    { id: "M8", title: "Invoice, PO and customer numbers on one header", tags: ["id trap", "due date from terms"], layout: "typed", idFirst: true,
      vendor: "Brightway Food Service Co.", inv: "9-40388", po: "90377", account: "Customer 9-1407", date: "2026-11-09", terms: "2/10 Net 30", net: 30, disc: [0.02, 10], gl: "5110",
      lines: [["Fresh produce, weekly order", 1, 1388.6], ["Dairy, weekly order", 1, 612.45]],
      why: "Three numbers look like an invoice number. Only one is." },
  ];
  for (const m of INV) {
    m.sub = r2(m.lines.reduce((s, l) => s + l[1] * l[2], 0));
    m.taxAmt = r2(m.lines.reduce((s, l) => s + (l[3] ? l[1] * l[2] : 0), 0) * (m.tax || 0));
    m.total = r2((m.sub + m.taxAmt + (m.ship || 0)) * (m.credit ? -1 : 1));
    m.dueIso = m.due || (m.net ? addDays(m.date, m.net) : undefined);
  }

  function renderInvoice(m) {
    const cls = { typed: "mk-typed", scan: "mk-scan", hand: "mk-hand", multi: "mk-typed" }[m.layout];
    const ids = [m.po ? `PO ${m.po}` : "", m.account || "", `${m.credit ? "Credit memo" : "Invoice"} ${m.inv}`].filter(Boolean);
    const head = `<div class="mk-h"><b>${esc(m.vendor)}</b>${m.remit ? `<div class="small">Remit payment to: <b>${esc(m.remit)}</b>, PO Box 9071</div>` : ""}<div class="small">${(m.idFirst ? ids : ids.reverse()).map(esc).join(" · ")}</div><div class="small">Date ${us(m.date)} · Terms: ${esc(m.terms)}${m.showDue && m.dueIso ? ` · Due ${us(m.dueIso)}` : ""}</div></div>`;
    const row = (l) => `<tr><td>${esc(l[0])}</td><td>${l[1]}</td><td>${Math.abs(Math.round(l[2] * 100) - l[2] * 100) > 1e-6 ? "$" + l[2].toFixed(4) : money(l[2])}</td><td>${money(r2(l[1] * l[2]))}</td></tr>`;
    const th = "<tr><th>Item</th><th>Qty</th><th>Unit</th><th>Amount</th></tr>";
    const foot = [`Subtotal ${money(m.sub)}`, m.taxAmt ? `Sales tax ${money(m.taxAmt)}${m.lines.some((l) => l[3] === 0) ? " (parts only)" : ""}` : "", m.ship ? `Freight ${money(m.ship)}` : ""].filter(Boolean);
    if (m.layout === "multi") {
      const p1 = m.lines.slice(0, m.split), p2 = m.lines.slice(m.split), s1 = r2(p1.reduce((s, l) => s + l[1] * l[2], 0));
      return `<div class="mk-doc ${cls}">${head}<table>${th}${p1.map(row).join("")}</table><div class="mk-f">Page 1 of 2 · Subtotal this page ${money(s1)} · continued</div></div>
        <div class="mk-doc ${cls}"><div class="small">${esc(m.vendor)} · Invoice ${m.inv} · Page 2 of 2 · Brought forward ${money(s1)}</div><table>${th}${p2.map(row).join("")}</table><div class="mk-f">Invoice total ${money(m.total)}</div></div>`;
    }
    const totalLine = m.prev ? `Current charges ${money(m.total)} · Previous balance (unpaid) ${money(m.prev)} · <b>Total amount due ${money(r2(m.total + m.prev))}</b>`
      : `<b>${m.credit ? "Credit total" : "Total"} ${money(m.total)}</b>`;
    return `<div class="mk-doc ${cls}">${head}<table>${th}${m.lines.map(row).join("")}</table><div class="mk-f">${foot.join(" · ")} · ${totalLine}</div></div>`;
  }

  // Open items ledger: the invoices above (other than the utility, paid elsewhere) plus older open invoices.
  const OPEN = INV.filter((m) => m.id !== "M6").map((m) => ({ inv: m.inv, vendor: m.vendor, date: m.date, amount: m.total, terms: m.terms, disc: m.disc }))
    .concat([
      { inv: "9-40275", vendor: "Brightway Food Service Co.", date: "2026-10-16", amount: 2215.8, terms: "Net 30" },
      { inv: "9-40301", vendor: "Brightway Food Service Co.", date: "2026-10-23", amount: 2215.8, terms: "Net 30" },
      { inv: "9-58772", vendor: "Harborline Medical Supply", date: "2026-09-28", amount: 964.35, terms: "Net 45" },
      { inv: "9-58810", vendor: "Harborline Medical Supply", date: "2026-10-01", amount: 1531.2, terms: "Net 45" },
      { inv: "9-73255", vendor: "Summit Agency Nursing", date: "2026-10-19", amount: 9874.5, terms: "Net 15" },
      { inv: "9-1161", vendor: "Northfield Plumbing & Repair", date: "2026-10-22", amount: 486.0, terms: "Net 10" },
    ]);
  const byInv = Object.fromEntries(OPEN.map((o) => [o.inv, o]));
  const M = Object.fromEntries(INV.map((m) => [m.id, m]));
  const PAY = [
    { id: "P1", title: "One payment, one invoice, no reference", tags: ["matching"], vendor: "Summit Agency Nursing", date: "2026-11-14", amount: M.M4.total, memo: "ACH SUMMIT AGENCY NURS" },
    { id: "P2", title: "One cheque paying two invoices", tags: ["matching"], vendor: "Harborline Medical Supply", date: "2026-11-12", amount: r2(964.35 + 1531.2), memo: "CHK 90412" },
    { id: "P3", title: "Early-payment discount taken", tags: ["matching", "discount"], vendor: "Brightway Food Service Co.", date: "2026-11-17", amount: r2(M.M8.total * 0.98), memo: "EFT BRIGHTWAY" },
    { id: "P4", title: "Payment net of a credit memo", tags: ["matching", "credit memo"], vendor: "Harborline Medical Supply", date: "2026-11-19", amount: r2(M.M2.total + M.M5.total), memo: "CHK 90433" },
    { id: "P5", title: "Two open invoices with the same amount", tags: ["matching"], vendor: "Brightway Food Service Co.", date: "2026-11-20", amount: 2215.8, memo: "EFT REF INV 9-40301",
      why: "The amount alone fits two invoices. The memo names one of them." },
  ];
  // Correct answer = every set of up to 3 open invoices whose payable amounts add up to the payment, restricted to
  // sets that include any invoice the memo names. Discount terms allow the discounted amount inside the window.
  function matchPayment(p) {
    const items = OPEN.filter((o) => o.vendor === p.vendor);
    const refs = (p.memo.match(/9-\d+/g) || []).filter((r) => byInv[r]);
    const opts = items.map((o) => { const v = [o.amount]; if (o.disc && p.date <= addDays(o.date, o.disc[1])) v.push(r2(o.amount * (1 - o.disc[0]))); return v; });
    const sols = [];
    const n = items.length;
    for (let mask = 1; mask < 1 << n; mask++) {
      const idx = [...Array(n).keys()].filter((i) => mask & (1 << i)); if (idx.length > 3) continue;
      if (refs.some((r) => !idx.some((i) => items[i].inv === r))) continue;
      const walk = (k, sum) => { if (k === idx.length) { if (Math.abs(sum - p.amount) < 0.005) sols.push(idx.map((i) => items[i].inv)); return; } opts[idx[k]].forEach((v) => walk(k + 1, sum + v)); };
      walk(0, 0);
    }
    const uniq = [...new Map(sols.map((s) => [s.slice().sort().join(","), s])).values()];
    return { items, refs, sols: uniq };
  }
  for (const p of PAY) { p.m = matchPayment(p); p.gold = p.m.sols.length === 1 ? p.m.sols[0] : null; }
  const renderPay = (p) => `<div class="mk-doc mk-typed"><div class="mk-h"><b>Bank line</b> · ${us(p.date)} · ${money(p.amount)} · <span class="mono">${esc(p.memo)}</span> · payee ${esc(p.vendor)}</div>
    <table><tr><th>Open invoice</th><th>Date</th><th>Terms</th><th>Amount</th></tr>${p.m.items.map((o) => `<tr><td>${o.inv}</td><td>${us(o.date)}</td><td>${esc(o.terms)}</td><td>${money(o.amount)}</td></tr>`).join("")}</table>
    <div class="mk-f">Correct match computed by subset search: ${p.gold ? `<b>${p.gold.join(" + ")}</b> (the only set that fits${p.m.refs.length ? " and includes the invoice the memo names" : ""})` : `<span class="err">${p.m.sols.length} sets fit</span>`}</div></div>`;

  const CASES = INV.map((m) => ({ id: m.id, title: m.title, tags: m.tags, why: m.why, doc: renderInvoice(m),
    expected: { vendor: m.vendor, invoice_no: m.inv, invoice_date: m.date, ...(m.dueIso ? { due_date: m.dueIso } : {}), total: m.total, gl: m.gl } }))
    .concat(PAY.map((p) => ({ id: p.id, title: p.title, tags: p.tags, why: p.why, doc: renderPay(p), expected: { matched: p.gold || [] } })));
  const FIELDS = [
    { key: "vendor", label: "Vendor", type: "text" },
    { key: "invoice_no", label: "Invoice number", type: "text" },
    { key: "invoice_date", label: "Invoice date", type: "date" },
    { key: "due_date", label: "Due date", type: "date" },
    { key: "total", label: "Invoice total", type: "num", tol: 0.01, critical: true },
    { key: "gl", label: "GL code", type: "label" },
    { key: "matched", label: "Invoices a payment settles", type: "set", critical: true },
  ];
  const copy = () => Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))]));
  const R1 = copy(), R2 = copy();
  // Release 1: reads the page subtotal, books the factor, keeps the previous balance, loses the credit sign,
  // misses the second invoice on a cheque, ignores discount terms and credit memos, and trusts amount over memo.
  Object.assign(R1.M1, { due_date: "2026-10-02" });
  Object.assign(R1.M3, { total: r2(M.M3.lines.slice(0, M.M3.split).reduce((s, l) => s + l[1] * l[2], 0)) });
  Object.assign(R1.M4, { vendor: "Ninefold Receivables Funding LLC" });
  Object.assign(R1.M5, { total: -M.M5.total });
  Object.assign(R1.M6, { total: r2(M.M6.total + M.M6.prev) });
  Object.assign(R1.M7, { gl: "5120" });
  R1.P2.matched = ["9-58810"]; R1.P3.matched = []; R1.P4.matched = ["9-58830"]; R1.P5.matched = ["9-40275"];
  // Release 2: fixes most of that, still loses the credit sign, and newly takes the PO number as the invoice number.
  Object.assign(R2.M5, { total: -M.M5.total });
  Object.assign(R2.M8, { invoice_no: "90377" });
  R2.P5.matched = ["9-40275"];
  window.addEventListener("DOMContentLoaded", () => {
    ReleaseScorer.mount({
      mount: "mk-scorer", slug: "morphik-ap", cases: CASES, fields: FIELDS,
      releases: { "AP agent v1 (synthetic)": R1, "AP agent v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b>${c.doc}`,
      criticalLabel: "Wrong amount or wrong match", criticalNote: "A wrong total or a payment applied to the wrong invoice becomes a wrong payment or a wrong open balance.",
    });
    document.getElementById("mk-gl").innerHTML = Object.entries(GL).map(([k, v]) => `<span class="pill info">${k} ${esc(v)}</span>`).join(" ");
  });
})();
