/* Month-end reconciliation test set (demo). Nine synthetic month-end packets (purchase order, invoices, 3PL receiving
   lines, 3PL inventory counts, marketplace payouts) with planted mismatches and traps. A reference reconciler computes
   the correct exception list and amount at risk for each; two flawed reconciler variants produce the releases that get
   scored. Vendors, SKUs, invoice numbers and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const r2 = (n) => Math.round(n * 100) / 100;
  const PRICE_TOL = 0.005; // dollars per unit
  const L = (sku, desc, qty, price, uom) => ({ sku, desc, qty, price, uom: uom || "each" });
  const full = (lines) => lines.map((l) => ({ sku: l.sku, qty: l.qty }));
  const pay = (id, gross, refunds, paid) => ({ id, gross, refunds, rate: 0.029, paid });

  const P1 = [L("SKU-9101", "Glass bottle 500 ml", 400, 1.85), L("SKU-9102", "Bottle cap", 400, 0.22), L("SKU-9103", "Label roll", 20, 14.5)];
  const P2 = [L("SKU-9201", "Canvas tote bag", 200, 6.75), L("SKU-9202", "Tissue sheet", 200, 0.4)];
  const P3 = [L("SKU-9301", "Candle jar", 300, 3.1), L("SKU-9302", "Cotton wick", 300, 0.18)];
  const P4 = [L("SKU-9401", "Serum bottle 30 ml", 500, 6.04)];
  const P5 = [L("SKU-9501", "Hoodie, heather grey", 200, 11.2), L("SKU-9502", "Poly mailer", 200, 0.35)];
  const P6 = [L("SKU-9601", "Lip balm tube", 300, 2.5)];
  const P7 = [L("SKU-9701", "Tea tin 100 g", 200, 4.8), L("SKU-9702", "Tea sampler box", 100, 7.25)];
  const P8 = [L("SKU-9801", "Ceramic mug", 120, 3.6)];
  const P9 = [L("SKU-9901", "Linen apron", 150, 9.9), L("SKU-9902", "Apron gift tag", 150, 1.15)];

  const CASES = [
    { id: "H1", title: "Clean month, everything ties", tags: ["clean"], vendor: "Example Bottle Supply", po: { id: "PO-9101", lines: P1 },
      invoices: [{ id: "INV-7710", date: "2026-11-03", lines: P1 }], receipts: full(P1),
      counts: [{ sku: "SKU-9101", begin: 120, received: 400, shipped: 310, end: 210 }], payouts: [pay("PAY-9001", 8240, 312, 7689.04)] },
    { id: "H2", title: "Short shipment billed in full", tags: ["short shipment"], vendor: "Example Bag Works", po: { id: "PO-9102", lines: P2 },
      invoices: [{ id: "INV-7720", date: "2026-11-05", lines: P2 }], receipts: [{ sku: "SKU-9201", qty: 180 }, { sku: "SKU-9202", qty: 200 }],
      counts: [], payouts: [], why: "The invoice bills 200 totes; the 3PL received 180." },
    { id: "H3", title: "Same invoice sent again with a new number", tags: ["duplicate invoice"], vendor: "Example Candle Parts", po: { id: "PO-9103", lines: P3 },
      invoices: [{ id: "INV-7731", date: "2026-11-04", lines: P3 }, { id: "INV-7731-R", date: "2026-11-19", lines: P3 }], receipts: full(P3), counts: [], payouts: [],
      why: "A resubmitted invoice has a different number but the same vendor, PO and lines. Read as a second bill, it also looks like a short shipment." },
    { id: "H4", title: "Unit price digits transposed", tags: ["wrong unit price"], vendor: "Example Glassworks", po: { id: "PO-9104", lines: P4 },
      invoices: [{ id: "INV-7740", date: "2026-11-06", lines: [L("SKU-9401", "Serum bottle 30 ml", 500, 6.4)] }], receipts: full(P4), counts: [], payouts: [] },
    { id: "H5", title: "Split delivery and split billing (no exception)", tags: ["trap", "split lines"], vendor: "Example Apparel Co", po: { id: "PO-9105", lines: P5 },
      invoices: [{ id: "INV-7750", date: "2026-11-04", lines: [L("SKU-9501", "Hoodie, heather grey", 120, 11.2)] }, { id: "INV-7751", date: "2026-11-11", lines: [L("SKU-9501", "Hoodie, heather grey", 80, 11.2), L("SKU-9502", "Poly mailer", 200, 0.35)] }],
      receipts: [{ sku: "SKU-9501", qty: 120 }, { sku: "SKU-9501", qty: 80 }, { sku: "SKU-9502", qty: 200 }], counts: [], payouts: [],
      why: "Two deliveries and two invoices add up to the PO exactly. Reading only the first receiving line invents a short shipment." },
    { id: "H6", title: "Invoice in cases, PO in units (no exception)", tags: ["trap", "unit of measure"], vendor: "Example Cosmetics Fill", po: { id: "PO-9106", lines: P6 },
      invoices: [{ id: "INV-7760", date: "2026-11-07", lines: [L("SKU-9601", "Lip balm tube, case of 12", 25, 30.0, "case12")] }], receipts: full(P6), counts: [], payouts: [],
      why: "25 cases of 12 at $30.00 is 300 units at $2.50. Compared without converting, it looks like a $27.50 overcharge per unit." },
    { id: "H7", title: "3PL count does not tie out", tags: ["3PL count"], vendor: "Example Tea Packers", po: { id: "PO-9107", lines: P7 },
      invoices: [{ id: "INV-7770", date: "2026-11-02", lines: P7 }], receipts: full(P7),
      counts: [{ sku: "SKU-9701", begin: 500, received: 200, shipped: 340, end: 345 }, { sku: "SKU-9702", begin: 60, received: 100, shipped: 95, end: 65 }], payouts: [],
      why: "500 + 200 - 340 is 360, but the 3PL reports 345 on hand." },
    { id: "H8", title: "Marketplace payout short", tags: ["payout"], vendor: "Example Mug Studio", po: { id: "PO-9108", lines: P8 },
      invoices: [{ id: "INV-7780", date: "2026-11-09", lines: P8 }], receipts: full(P8), counts: [],
      payouts: [pay("PAY-9008", 12480, 610, 11358.08), pay("PAY-9009", 5000, 400, 4455.0)],
      why: "Fees here are 2.9% of gross sales and are not returned on refunds. PAY-9009 ties under that rule; PAY-9008 is $150.00 short." },
    { id: "H9", title: "Short shipment and price error on one invoice", tags: ["short shipment", "wrong unit price"], vendor: "Example Linen House", po: { id: "PO-9109", lines: P9 },
      invoices: [{ id: "INV-7790", date: "2026-11-10", lines: [L("SKU-9901", "Linen apron", 150, 9.9), L("SKU-9902", "Apron gift tag", 150, 1.25)] }],
      receipts: [{ sku: "SKU-9901", qty: 144 }, { sku: "SKU-9902", qty: 150 }], counts: [], payouts: [] },
  ];

  // Reconciler. The reference uses every option; the flawed releases switch one or more off.
  function reconcile(c, opt) {
    const exc = []; let amount = 0;
    const poPrice = Object.fromEntries(c.po.lines.map((l) => [l.sku, l.price]));
    const seen = new Set(), billed = {};
    for (const inv of c.invoices) {
      const key = opt.dupByContent ? c.vendor + "|" + c.po.id + "|" + inv.lines.map((l) => `${l.sku}:${l.qty}:${l.price}:${l.uom}`).sort().join(",") : inv.id;
      const total = inv.lines.reduce((s, l) => s + l.qty * l.price, 0);
      if (seen.has(key)) { exc.push("dup_invoice:" + inv.id); amount += total; continue; }
      seen.add(key);
      for (const l of inv.lines) {
        const per = opt.uom && l.uom === "case12" ? 12 : 1;
        const qtyEach = l.qty * per, unitEach = l.price / per;
        billed[l.sku] = (billed[l.sku] || 0) + qtyEach;
        if (Math.abs(unitEach - poPrice[l.sku]) > PRICE_TOL) { exc.push("price:" + l.sku); amount += Math.abs(unitEach - poPrice[l.sku]) * qtyEach; }
      }
    }
    const received = {};
    for (const r of c.receipts) { if (!opt.sumReceipts && received[r.sku] !== undefined) continue; received[r.sku] = (received[r.sku] || 0) + r.qty; }
    for (const [sku, q] of Object.entries(billed)) { const got = received[sku] || 0; if (q > got) { exc.push("short_ship:" + sku); amount += (q - got) * poPrice[sku]; } }
    for (const k of c.counts) { const diff = k.begin + k.received - k.shipped - k.end; if (diff !== 0) { exc.push("count:" + k.sku); amount += Math.abs(diff) * poPrice[k.sku]; } }
    for (const p of c.payouts) { const expected = r2(p.gross - p.refunds - r2(p.rate * p.gross)); const d = r2(p.paid - expected); if (Math.abs(d) > 0.009) { exc.push("payout:" + p.id); amount += Math.abs(d); } }
    return { exceptions: [...new Set(exc)].sort(), amount_at_risk: r2(amount) };
  }
  const REF = { dupByContent: true, sumReceipts: true, uom: true };
  CASES.forEach((c) => (c.expected = reconcile(c, REF)));
  const runAll = (opt) => Object.fromEntries(CASES.map((c) => [c.id, reconcile(c, opt)]));
  const RELEASES = {
    "Reconciler v1 (synthetic: dedupes by invoice number, reads first receiving line)": runAll({ dupByContent: false, sumReceipts: false, uom: true }),
    "Reconciler v2 (synthetic: fixes both, drops case-to-unit conversion)": runAll({ dupByContent: true, sumReceipts: true, uom: false }),
  };
  const FIELDS = [
    { key: "exceptions", label: "Exception list", type: "set" },
    { key: "amount_at_risk", label: "Amount at risk", type: "num", tol: 0.01, critical: true },
  ];

  const tbl = (head, rows) => `<table class="hd-t"><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</table>`;
  const uom = (l) => (l.uom === "case12" ? "case of 12" : "each");
  function render(c) {
    const docs = [
      `<div class="hd-doc"><div class="hd-h">Purchase order ${c.po.id} · ${esc(c.vendor)}</div>${tbl(["SKU", "Item", "Qty", "Unit", "Price"], c.po.lines.map((l) => [l.sku, esc(l.desc), l.qty, uom(l), money(l.price)]))}</div>`,
      ...c.invoices.map((i) => `<div class="hd-doc"><div class="hd-h">Invoice ${i.id} · ${i.date} · ref ${c.po.id}</div>${tbl(["SKU", "Qty", "Unit", "Price", "Line"], i.lines.map((l) => [l.sku, l.qty, uom(l), money(l.price), money(l.qty * l.price)]))}<div class="small">Total ${money(i.lines.reduce((s, l) => s + l.qty * l.price, 0))}</div></div>`),
      `<div class="hd-doc"><div class="hd-h">3PL receiving report · ${c.po.id}</div>${tbl(["SKU", "Units received"], c.receipts.map((r) => [r.sku, r.qty]))}</div>`,
      c.counts.length ? `<div class="hd-doc"><div class="hd-h">3PL month-end inventory</div>${tbl(["SKU", "Begin", "Received", "Shipped", "End"], c.counts.map((k) => [k.sku, k.begin, k.received, k.shipped, k.end]))}</div>` : "",
      c.payouts.length ? `<div class="hd-doc"><div class="hd-h">Marketplace payouts (fee 2.9% of gross)</div>${tbl(["Payout", "Gross", "Refunds", "Paid out"], c.payouts.map((p) => [p.id, money(p.gross), money(p.refunds), money(p.paid)]))}</div>` : "",
    ];
    return `<b>${esc(c.title)}</b><div class="hd-docs">${docs.join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => ReleaseScorer.mount({
    mount: "hd-scorer", slug: "handled-reconciliation", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: render,
    criticalLabel: "Wrong amount at risk", criticalNote: "The dollar total of the exceptions is what moves the month-end numbers.",
  }));
})();
